// SPDX-License-Identifier: GPL-3.0-or-later
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {scan, providerId, isValidKeyword, USER_PLUGIN_DIR} from '../lib/plugins/manifest.js';
import {exampleText} from '../lib/plugins/guide.js';
import {isPluginEnabled, resolveKeyword} from '../lib/plugins/rules.js';
import {PluginSettings} from '../lib/plugins/settings.js';
import {page, group, buttonRow, escape, watchSetting} from './widgets.js';
import {installGroup} from './installRow.js';

function readKeywords(settings) {
    try {
        return JSON.parse(settings.get_string('keywords')) ?? {};
    } catch {
        return {};
    }
}

function readStatus(settings) {
    try {
        const status = JSON.parse(settings.get_string('plugin-status'));
        return status && typeof status === 'object' ? status : {};
    } catch {
        return {};
    }
}

function errorRow(status) {
    const when = status.at ? GLib.DateTime.new_from_unix_local(status.at).format('%e %b %H:%M').trim() : '';
    const counts = [status.errors > 1 ? `${status.errors} errors` : '', status.timeouts > 0 ? `${status.timeouts} timed out` : '']
        .filter(Boolean).join(', ');
    const row = new Adw.ActionRow({
        title: escape(`Last error${when ? ` at ${when}` : ''}${counts ? ` (${counts})` : ''}`),
        subtitle: escape(status.lastError),
    });
    row.add_prefix(new Gtk.Image({icon_name: 'dialog-warning-symbolic'}));
    return row;
}

function isEnabled(settings, manifest) {
    return isPluginEnabled(manifest, settings.get_strv('disabled-providers'), key => settings.get_boolean(key));
}

function setEnabled(settings, manifest, enabled) {
    const off = new Set(settings.get_strv('disabled-providers'));
    if (enabled) {
        off.delete(providerId(manifest.id));
        if (manifest.toggle) {
            try {
                settings.set_boolean(manifest.toggle, true);
            } catch (e) {
                logError(e, `qryg-search: ${manifest.id} has a bad toggle`);
            }
        }
    } else {
        off.add(providerId(manifest.id));
    }
    settings.set_strv('disabled-providers', [...off].sort());
}

function keywordRow(settings, manifest, onChanged) {
    const row = new Adw.EntryRow({
        title: escape(`Prefix (default: ${manifest.keyword ?? 'none'}; empty for none)`),
        text: resolveKeyword(readKeywords(settings)[manifest.id], manifest) ?? '',
        show_apply_button: true,
    });
    row.connect('apply', () => {
        const value = row.text.trim();
        if (value && !isValidKeyword(value)) {
            row.add_css_class('error');
            return;
        }
        row.remove_css_class('error');
        const keywords = readKeywords(settings);
        if (value === (manifest.keyword ?? ''))
            delete keywords[manifest.id];
        else
            keywords[manifest.id] = value;
        settings.set_string('keywords', JSON.stringify(keywords));
        onChanged();
    });
    return row;
}

function pasteRow(settings, manifest) {
    const row = new Adw.SwitchRow({
        title: 'Enter pastes into the app you were using',
        subtitle: 'Instead of only copying. Shift+Enter still only copies. Needs "Paste into the app behind" in Features',
        active: settings.get_strv('paste-plugins').includes(manifest.id),
    });
    row.connect('notify::active', () => {
        const others = settings.get_strv('paste-plugins').filter(id => id !== manifest.id);
        settings.set_strv('paste-plugins', row.active ? [...others, manifest.id] : others);
    });
    return row;
}

function exampleRows(manifest) {
    return manifest.examples.map(example => {
        const row = new Adw.ActionRow({subtitle: escape(example.description)});
        row.add_prefix(new Gtk.Image({icon_name: 'input-keyboard-symbolic'}));
        return {row, example};
    });
}

function settingRow(store, def) {
    const title = escape(def.title ?? def.key);
    const subtitle = escape(def.description ?? '');
    switch (def.type) {
    case 'bool': {
        const row = new Adw.SwitchRow({title, subtitle, active: Boolean(store.get(def.key))});
        row.connect('notify::active', () => store.set(def.key, row.active));
        return row;
    }
    case 'int': {
        const adjustment = new Gtk.Adjustment({lower: def.min ?? -1e9, upper: def.max ?? 1e9, step_increment: 1});
        const row = new Adw.SpinRow({title, subtitle, adjustment});
        row.value = store.get(def.key);
        row.connect('notify::value', () => store.set(def.key, Math.round(row.value)));
        return row;
    }
    case 'choice': {
        const choices = def.choices ?? [];
        const row = new Adw.ComboRow({title, subtitle, model: Gtk.StringList.new(choices)});
        row.selected = Math.max(0, choices.indexOf(store.get(def.key)));
        row.connect('notify::selected', () => store.set(def.key, choices[row.selected]));
        return row;
    }
    default: {
        const isList = def.type === 'strings';
        const value = store.get(def.key);
        const row = new Adw.EntryRow({
            title: isList ? `${title} (comma separated)` : title,
            text: isList ? (value ?? []).join(', ') : String(value ?? ''),
            show_apply_button: true,
        });
        row.connect('apply', () => store.set(def.key, isList ? row.text.split(',').map(x => x.trim()).filter(Boolean) : row.text));
        return row;
    }
    }
}

function pluginRow(settings, manifest, status) {
    const row = new Adw.ExpanderRow({
        title: escape(manifest.name),
        show_enable_switch: true,
        enable_expansion: isEnabled(settings, manifest),
    });
    row.add_prefix(new Gtk.Image({icon_name: manifest.icon}));
    row.connect('notify::enable-expansion', () => setEnabled(settings, manifest, row.enable_expansion));
    row.add_row(new Adw.ActionRow({
        title: escape(`${manifest.type === 'js' ? 'JavaScript' : 'Script'} plugin · v${manifest.version}`),
        subtitle: escape(manifest.dir),
    }));
    if (status?.lastError) {
        row.add_suffix(new Gtk.Image({icon_name: 'dialog-warning-symbolic', tooltip_text: status.lastError}));
        row.add_row(errorRow(status));
    }
    const examples = exampleRows(manifest);
    const showKeyword = () => {
        const keyword = resolveKeyword(readKeywords(settings)[manifest.id], manifest);
        row.subtitle = escape(`${manifest.description}  ·  ${keyword ? `prefix ${keyword}` : 'no prefix'}`);
        for (const {row: exampleRow, example} of examples)
            exampleRow.title = `<tt>${escape(exampleText(keyword, example.query) || '(prefix only)')}</tt>`;
    };
    showKeyword();
    row.add_row(keywordRow(settings, manifest, showKeyword));
    row.add_row(pasteRow(settings, manifest));
    if (examples.length > 0) {
        const heading = new Adw.ActionRow({title: 'How to use', subtitle: 'Type these in the search bar'});
        row.add_row(heading);
        examples.forEach(e => row.add_row(e.row));
    }
    const store = new PluginSettings(settings, manifest);
    for (const def of manifest.settings)
        row.add_row(settingRow(store, def));
    return row;
}

function openUserFolder() {
    GLib.mkdir_with_parents(USER_PLUGIN_DIR, 0o755);
    Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(USER_PLUGIN_DIR, null), null);
}

function pluginGroups(settings, path) {
    const scanned = scan(GLib.build_filenamev([path, 'plugins']));
    const status = readStatus(settings);
    const failed = scanned.plugins.filter(m => status[m.id]?.problems);
    const plugins = scanned.plugins.filter(m => !failed.includes(m));
    const broken = [...scanned.broken, ...failed.map(m => ({dir: m.dir, id: m.id, problems: status[m.id].problems}))];
    const byName = (a, b) => a.name.localeCompare(b.name);
    const groups = [];
    for (const [title, list] of [['Bundled', plugins.filter(p => p.bundled)], ['Installed', plugins.filter(p => !p.bundled)]]) {
        if (list.length > 0)
            groups.push(group(title, list.sort(byName).map(m => pluginRow(settings, m, status[m.id]))));
    }
    if (broken.length > 0) {
        groups.push(group('Not loaded', broken.map(b => new Adw.ActionRow({
            title: escape(b.id ?? GLib.path_get_basename(b.dir)),
            subtitle: escape(b.problems.join('; ')),
        })), 'Fix these plugins, then press Reload'));
    }
    return groups;
}

export function buildPluginsPage(context) {
    const {settings, path} = context;
    let shown = [];
    const refresh = () => {
        shown.forEach(g => result.remove(g));
        shown = pluginGroups(settings, path);
        shown.forEach(g => result.add(g));
    };
    const reload = () => {
        settings.set_int('plugins-reload', settings.get_int('plugins-reload') + 1);
        refresh();
    };
    const result = page('Plugins', 'application-x-addon-symbolic', [group('Plugins', [
        buttonRow('Your plugins folder', USER_PLUGIN_DIR, [
            {label: 'Open', onClicked: openUserFolder},
            {label: 'Reload', onClicked: reload},
        ]),
    ], 'Turn plugins on or off, change their prefix and settings. Create one with `qryg plugin new`.'),
    installGroup(context, refresh)]);
    refresh();
    // GNOME Shell writes plugin-status a few seconds after it loads plugins, so errors show up once it has.
    watchSetting(settings, 'plugin-status', refresh);
    return result;
}
