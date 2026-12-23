// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Frecency from '../results/frecency.js';

// cli/qryg_search/paths.py names the same file for `qryg history clear`.
export const HISTORY_FILE = GLib.build_filenamev([GLib.get_user_state_dir(), 'qryg-search', 'history.json']);
const SAVE_DELAY_MS = 2000;

const nowSeconds = () => Math.floor(Date.now() / 1000);

// The key a pick is remembered by: apps and GNOME results by their id, plugin results by the plugin's own id.
export function resultKey(provider, id) {
    if (provider.isQrygSearchPlugin)
        return provider.learnKey?.(id) ?? null;
    return `${provider.id}:${id}`;
}

export class UsageHistory {
    constructor(isEnabled) {
        this._isEnabled = isEnabled;
        this._store = null;
        this._saveId = 0;
        this._monitor = null;
        this._cache = {query: null, at: 0, boosts: new Map()};
    }

    enable() {
        this._monitor = Gio.File.new_for_path(HISTORY_FILE).monitor_file(Gio.FileMonitorFlags.NONE, null);
        // `qryg history clear` deletes the file: forget what is in memory too. Saving replaces the file by a
        // rename, which can also be reported as a delete, so only a file that is really gone counts.
        this._monitor.connect('changed', (_monitor, _file, _other, event) => {
            if (event === Gio.FileMonitorEvent.DELETED && !GLib.file_test(HISTORY_FILE, GLib.FileTest.EXISTS))
                this._forget();
        });
    }

    disable() {
        this._flush();
        this._monitor?.cancel();
        this._monitor = null;
        this._store = null;
    }

    get enabled() {
        return this._isEnabled();
    }

    record(terms, provider, id) {
        const key = this.enabled ? resultKey(provider, id) : null;
        if (!key)
            return;
        Frecency.record(this._load(), terms.join(' '), key, nowSeconds());
        this._cache.query = null;
        this._queueSave();
    }

    boosts(terms) {
        if (!this.enabled)
            return new Map();
        const query = Frecency.normalizeQuery(terms.join(' '));
        const now = nowSeconds();
        if (this._cache.query !== query || now - this._cache.at > 60)
            this._cache = {query, at: now, boosts: Frecency.boosts(this._load(), query, now)};
        return this._cache.boosts;
    }

    // Plugin and GNOME results in learned order. Ids without a key keep their place.
    reorder(provider, ids, terms) {
        const learned = this.boosts(terms);
        return Frecency.reorder(ids, id => resultKey(provider, id), learned);
    }

    bestBoost(provider, ids, terms) {
        const learned = this.boosts(terms);
        if (learned.size === 0)
            return 0;
        return Math.max(0, ...ids.map(id => learned.get(resultKey(provider, id)) ?? 0));
    }

    _forget() {
        if (this._saveId)
            GLib.source_remove(this._saveId);
        this._saveId = 0;
        this._store = Frecency.emptyStore();
        this._cache.query = null;
    }

    _load() {
        if (this._store)
            return this._store;
        try {
            const [, bytes] = GLib.file_get_contents(HISTORY_FILE);
            this._store = Frecency.validStore(JSON.parse(new TextDecoder().decode(bytes)));
        } catch (e) {
            if (!e.matches?.(GLib.FileError, GLib.FileError.NOENT))
                console.debug('qryg-search: starting a new usage history:', e.message ?? e);
            this._store = Frecency.emptyStore();
        }
        return this._store;
    }

    _queueSave() {
        if (this._saveId)
            return;
        this._saveId = GLib.timeout_add(GLib.PRIORITY_LOW, SAVE_DELAY_MS, () => {
            this._saveId = 0;
            this._save();
            return GLib.SOURCE_REMOVE;
        });
    }

    _flush() {
        if (!this._saveId)
            return;
        GLib.source_remove(this._saveId);
        this._saveId = 0;
        this._save();
    }

    _save() {
        if (!this._store)
            return;
        try {
            GLib.mkdir_with_parents(GLib.path_get_dirname(HISTORY_FILE), 0o700);
            // What you search for stays readable only by you.
            GLib.file_set_contents_full(HISTORY_FILE, JSON.stringify(this._store),
                GLib.FileSetContentsFlags.CONSISTENT, 0o600);
        } catch (e) {
            console.warn('qryg-search: could not save usage history:', e.message ?? e);
        }
    }
}
