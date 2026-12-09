// SPDX-License-Identifier: GPL-3.0-or-later
import Shell from 'gi://Shell';
import {
    TargetKind, describeTarget, findAlias, formatTarget, parseAliasCommand, parseAliases, validAliasName,
    withAlias, withoutAlias,
} from '../../lib/core/commands.js';

const KEY = 'aliases';
const ICONS = {
    [TargetKind.BOOKMARK]: 'user-bookmarks-symbolic',
    [TargetKind.QUERY]: 'edit-find-symbolic',
    [TargetKind.RUN]: 'system-run-symbolic',
};
const TARGET_HELP = [
    ['app:ID', 'An app, by its desktop file: app:org.gnome.Terminal.desktop'],
    ['bookmark:NAME', 'One of your bookmarks'],
    ['query:TEXT', 'Opens QryG with this text, such as query:clip'],
    ['run:TEXT', 'Runs the first result of a prefix search, such as run:wm left'],
];

function appOf(target) {
    return target.kind === TargetKind.APP ? Shell.AppSystem.get_default().lookup_app(target.value) : null;
}

export default class AliasesPlugin {
    constructor(api) {
        this.api = api;
        this._settings = api.qrygSearchSettings;
    }

    _entries() {
        return this._settings.get_strv(KEY);
    }

    _aliases() {
        return parseAliases(this._entries());
    }

    _row(alias, score) {
        const app = appOf(alias.target);
        const title = app?.get_name() ?? describeTarget(alias.target);
        return {
            id: alias.name,
            title,
            subtitle: `Alias ${alias.name} · ${formatTarget(alias.target)}`,
            icon: app ? {app: alias.target.value} : ICONS[alias.target.kind] ?? 'insert-link-symbolic',
            kind: 'Alias',
            score,
            keepOpen: alias.target.kind === TargetKind.QUERY,
            run: () => this.api.services.runTarget?.(alias.target),
            actions: [{
                id: 'remove', label: 'Remove the alias', icon: 'user-trash-symbolic',
                run: () => this._settings.set_strv(KEY, withoutAlias(this._entries(), alias.name)),
            }],
            preview: {
                title, kind: 'Alias', icon: app ? {app: alias.target.value} : undefined,
                details: [['Alias', alias.name], ['Target', formatTarget(alias.target)]],
            },
        };
    }

    _addRow(name, target) {
        if (!validAliasName(name)) {
            return {
                id: 'bad-name', title: name ? `"${name}" cannot be an alias` : 'Type a name before =',
                subtitle: 'Use letters, digits, dots, dashes and underscores, without spaces',
                icon: 'dialog-warning-symbolic',
            };
        }
        if (!target) {
            return {
                id: 'bad-target', title: 'Type a target after =', subtitle: 'app:, bookmark:, query: or run:',
                icon: 'dialog-information-symbolic', preview: {kind: 'Targets', details: TARGET_HELP},
            };
        }
        const exists = findAlias(this._aliases(), name);
        return {
            id: 'add',
            title: `${exists ? 'Replace' : 'Add'} the alias ${name}`,
            subtitle: describeTarget(target),
            icon: 'list-add-symbolic',
            run: () => {
                this._settings.set_strv(KEY, withAlias(this._entries(), name, target));
                this.api.notify('QryG', `Typing ${name} now does this: ${describeTarget(target)}`);
            },
            preview: {kind: exists ? 'Replace alias' : 'New alias', details: [['Alias', name], ['Target', formatTarget(target)]]},
        };
    }

    query({query, forced}) {
        const aliases = this._aliases();
        if (!forced) {
            const alias = findAlias(aliases, query);
            return alias ? [this._row(alias, 100)] : [];
        }
        const command = parseAliasCommand(query);
        if (command?.target || query.includes('='))
            return [this._addRow(command.name, command.target)];
        const typed = command?.name.toLowerCase() ?? '';
        const rows = aliases.filter(a => a.name.toLowerCase().startsWith(typed)).map(a => this._row(a));
        if (rows.length === 0 && typed)
            rows.push(this._addRow(command.name, null));
        return rows;
    }
}
