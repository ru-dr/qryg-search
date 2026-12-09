// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import {USER_PLUGIN_DIR, scan} from '../../lib/plugins/manifest.js';
import {installWarning} from '../../lib/plugins/remote.js';
import {isNewer, parseIndex} from './index.js';

const TTL_S = 6 * 3600;
const CONFIRM = '+';

function installed() {
    const found = new Map();
    for (const manifest of scan(null).plugins)
        found.set(manifest.id, manifest);
    return found;
}

// Installs plugins inside GNOME Shell with the same checks as `qryg plugin install`: the plugin is fetched and
// checked first, its risk card is shown, and only Enter on "Install" puts it in place.
export default class StorePlugin {
    constructor(api) {
        this.api = api;
        this._index = null;
        this._error = null;
        this._loading = null;
        this._pending = new Map();
        this._installer = null;
    }

    disable() {
        for (const state of this._pending.values()) {
            if (state.fetched)
                this._installer?.discard(state.fetched);
        }
        this._pending.clear();
    }

    // A file:// index is read from disk, for testing an index before publishing it.
    _fetchIndex() {
        const url = this.api.settings.get('index-url');
        if (url.startsWith('file://'))
            return this.api.readText(GLib.filename_from_uri(url)[0]).then(text => JSON.parse(text));
        return this.api.fetchJson(url, {ttl: TTL_S});
    }

    _loadIndex() {
        this._loading ??= this._fetchIndex()
            .then(data => {
                this._index = parseIndex(data);
                this._error = null;
            })
            .catch(e => {
                this._error = e.message ?? String(e);
            })
            .finally(() => {
                this._loading = null;
                this.api.refresh();
            });
        return this._loading;
    }

    async _module() {
        this._installer ??= await import('../../lib/plugins/installer.js');
        return this._installer;
    }

    // Fetching downloads or clones the plugin into a staging folder; nothing is installed yet.
    _fetch(plugin) {
        const state = {plugin, fetched: null, error: null, done: false};
        this._pending.set(plugin.id, state);
        this._module()
            .then(installer => installer.fetchPlugin(plugin.source))
            .then(fetched => {
                if (fetched.manifest.id !== plugin.id)
                    throw new Error(`the source holds ${fetched.manifest.id}, not ${plugin.id}`);
                state.fetched = fetched;
            })
            .catch(e => {
                state.error = e.message ?? String(e);
            })
            .finally(() => {
                state.done = true;
                this.api.refresh();
            });
        return state;
    }

    async _install(state) {
        const installer = await this._module();
        try {
            await installer.install(state.fetched);
            this.api.qrygSearchSettings.set_string('plugins-reload-id', `${state.plugin.id}#${Date.now()}`);
            this.api.notify('QryG', `Installed ${state.plugin.name}. Turn it off or remove it in Preferences → Plugins`);
        } catch (e) {
            this.api.notify(`Could not install ${state.plugin.name}`, e.message ?? String(e));
        } finally {
            await installer.discard(state.fetched);
            this._pending.delete(state.plugin.id);
        }
    }

    _confirmRows(id) {
        const plugin = this._index?.find(p => p.id === id);
        if (!plugin)
            return this._index ? [this.api.warningRow(`${id} is not in the index`, 'Type ext to see every plugin')] : [];
        const state = this._pending.get(id) ?? this._fetch(plugin);
        if (!state.done)
            return [{id: 'fetching', title: `Checking ${plugin.name}…`, subtitle: plugin.source, icon: 'content-loading-symbolic'}];
        if (state.error) {
            this._pending.delete(id);
            return [this.api.warningRow(`Could not fetch ${plugin.name}`, state.error)];
        }
        const {fetched} = state;
        return [{
            id: 'install',
            title: `${fetched.existing ? 'Update' : 'Install'} ${fetched.manifest.name} ${fetched.manifest.version ?? ''}`.trim(),
            subtitle: 'Read the details first: plugins run code on your computer',
            icon: 'dialog-warning-symbolic',
            run: () => this._install(state),
            preview: {title: fetched.manifest.name, kind: 'Install plugin', body: installWarning(plugin.source), details: fetched.card},
        }];
    }

    _row(plugin, have) {
        const update = have && isNewer(plugin.version, have.version);
        const state = have ? (update ? `Update to ${plugin.version}` : 'Installed') : 'Not installed';
        return {
            id: plugin.id,
            title: plugin.name,
            subtitle: [state, plugin.description].filter(Boolean).join(' · '),
            icon: have ? 'emblem-ok-symbolic' : 'system-software-install-symbolic',
            kind: 'Plugin',
            keepOpen: true,
            run: () => {
                if (have && !update)
                    this.api.notify('QryG', `${plugin.name} is installed. Manage it in Preferences → Plugins`);
                else
                    this.api.setQuery(`${this.api.keyword ?? 'ext'} ${CONFIRM}${plugin.id}`);
            },
            preview: {
                title: plugin.name, kind: plugin.type === 'script' ? 'Script plugin' : 'JavaScript plugin', body: plugin.description,
                details: [['Author', plugin.author || 'unknown'], ['Version', plugin.version || 'unknown'], ['Source', plugin.source],
                    ['Folder', GLib.build_filenamev([USER_PLUGIN_DIR, plugin.id])]],
            },
        };
    }

    query({query}) {
        if (!this._index && !this._error) {
            this._loadIndex();
            return [{id: 'loading', title: 'Loading the plugin index…', icon: 'content-loading-symbolic'}];
        }
        if (query.startsWith(CONFIRM))
            return this._confirmRows(query.slice(CONFIRM.length).trim());
        if (!this._index)
            return [this.api.warningRow('Could not load the plugin index', this._error)];
        const have = installed();
        return this._index
            .map(plugin => ({plugin, score: query ? this.api.matchWords([plugin.name, plugin.id, plugin.description], query) : 50}))
            .filter(({score}) => score !== null)
            .map(({plugin, score}) => ({...this._row(plugin, have.get(plugin.id)), score: query ? score : undefined}));
    }
}
