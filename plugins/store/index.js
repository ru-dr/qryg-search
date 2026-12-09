// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.
import {PLUGIN_ID} from '../../lib/plugins/rules.js';

const MAX_PLUGINS = 500;

function text(value, max = 300) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

// The plugins of an index file that have an id, a name and a source. Anything else in an entry is ignored.
export function parseIndex(data) {
    const list = Array.isArray(data?.plugins) ? data.plugins : [];
    const seen = new Set();
    const plugins = [];
    for (const entry of list.slice(0, MAX_PLUGINS)) {
        const id = text(entry?.id, 41);
        const name = text(entry?.name, 80);
        const source = text(entry?.source, 500);
        if (!PLUGIN_ID.test(id) || !name || !source || seen.has(id))
            continue;
        seen.add(id);
        plugins.push({
            id, name, source,
            description: text(entry.description),
            author: text(entry.author, 80),
            version: text(entry.version, 20),
            type: entry.type === 'script' ? 'script' : 'js',
        });
    }
    return plugins;
}

function parts(version) {
    return String(version ?? '').split(/[.+-]/).slice(0, 3).map(n => Number.parseInt(n, 10) || 0);
}

// True when `available` is a later version than `installed`.
export function isNewer(available, installed) {
    const a = parts(available);
    const b = parts(installed);
    for (let i = 0; i < 3; i++) {
        if ((a[i] ?? 0) !== (b[i] ?? 0))
            return (a[i] ?? 0) > (b[i] ?? 0);
    }
    return false;
}
