// SPDX-License-Identifier: GPL-3.0-or-later
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {
    TargetKind, describeTarget, formatTarget, hotkeyEntry, parseAliasCommand, parseAliases, parseHotkeys, parseTarget,
    validAliasName, withAlias, withoutAlias,
} from '../lib/core/commands.js';
import {page, group, buttonRow, escape, watchSetting} from './widgets.js';

const MODIFIER_KEYS = [
    Gdk.KEY_Control_L, Gdk.KEY_Control_R, Gdk.KEY_Shift_L, Gdk.KEY_Shift_R,
    Gdk.KEY_Alt_L, Gdk.KEY_Alt_R, Gdk.KEY_Super_L, Gdk.KEY_Super_R, Gdk.KEY_Caps_Lock,
];
const REQUIRED_MODIFIERS = Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.ALT_MASK | Gdk.ModifierType.SUPER_MASK;

function formatShortcut(accelerator) {
    if (!accelerator)
        return 'Not set';
    return accelerator
        .replace(/<Super>/g, 'Super+')
        .replace(/<Control>/g, 'Ctrl+')
        .replace(/<Shift>/g, 'Shift+')
        .replace(/<Alt>/g, 'Alt+');
}

// Listens on `row` for the next key combination with Super, Ctrl or Alt. `onKeys(accelerator)` gets it;
// `show(text)` shows progress, and null once capture ends.
function keyCapture(row, show, onKeys) {
    let capturing = false;
    const controller = new Gtk.EventControllerKey();
    controller.connect('key-pressed', (_controller, keyval, keycode, state) => {
        if (!capturing || MODIFIER_KEYS.includes(keyval))
            return capturing;
        if (keyval === Gdk.KEY_Escape) {
            capturing = false;
            show(null);
            return true;
        }
        const mask = state & Gtk.accelerator_get_default_mod_mask();
        if (!(mask & REQUIRED_MODIFIERS)) {
            show('Needs Super, Ctrl or Alt');
            return true;
        }
        const accelerator = Gtk.accelerator_name_with_keycode(null, keyval, keycode, mask);
        if (accelerator) {
            capturing = false;
            onKeys(accelerator);
            show(null);
        }
        return true;
    });
    row.add_controller(controller);
    return () => {
        capturing = true;
        show('Press a key combination');
        row.grab_focus();
    };
}

function shortcutRow(settings) {
    const row = new Adw.ActionRow({title: 'Open and close QryG', subtitle: 'Click, then press a key combination', activatable: true});
    const label = new Gtk.Label({valign: Gtk.Align.CENTER});
    const current = () => formatShortcut(settings.get_strv('toggle-shortcut')[0]);
    const start = keyCapture(row, text => (label.label = text ?? current()),
        accelerator => settings.set_strv('toggle-shortcut', [accelerator]));
    row.connect('activated', start);
    row.add_suffix(label);
    watchSetting(settings, 'toggle-shortcut', () => (label.label = current()));
    label.label = current();
    return row;
}

// Rows of a group that are rebuilt from a setting, kept apart from the group's fixed rows.
function listRows(settings, key, groupWidget, build) {
    let rows = [];
    const sync = () => {
        rows.forEach(row => groupWidget.remove(row));
        rows = build();
        rows.forEach(row => groupWidget.add(row));
    };
    watchSetting(settings, key, sync);
    sync();
}

function removeButton(onClicked) {
    const button = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER, tooltip_text: 'Remove'});
    button.add_css_class('flat');
    button.connect('clicked', onClicked);
    return button;
}

function hotkeysGroup(settings) {
    const result = group('Command shortcuts', [],
        'Global shortcuts for an app, a bookmark or a search. Targets: app:ID, bookmark:NAME, query:TEXT, run:TEXT');
    const target = new Adw.EntryRow({title: 'Target, such as query:clip or run:wm left'});
    const keys = new Gtk.Button({label: 'Set keys', valign: Gtk.Align.CENTER});
    keys.add_css_class('suggested-action');
    const start = keyCapture(target, text => (keys.label = text ?? 'Set keys'), accelerator => {
        const parsed = parseTarget(target.text.trim());
        const kept = settings.get_strv('command-hotkeys').filter(e => !e.startsWith(`${accelerator}|`));
        settings.set_strv('command-hotkeys', [...kept, hotkeyEntry(accelerator, parsed)]);
        target.text = '';
    });
    const valid = () => parseTarget(target.text.trim()) !== null;
    target.connect('changed', () => {
        keys.sensitive = valid();
        if (target.text.trim() && !valid())
            target.add_css_class('error');
        else
            target.remove_css_class('error');
    });
    keys.sensitive = false;
    keys.connect('clicked', start);
    target.add_suffix(keys);
    result.add(target);
    listRows(settings, 'command-hotkeys', result, () => parseHotkeys(settings.get_strv('command-hotkeys')).map(h => {
        const row = new Adw.ActionRow({
            title: escape(describeTarget(h.target)),
            subtitle: escape(`${formatShortcut(h.accelerator)} · ${formatTarget(h.target)}`),
        });
        row.add_suffix(removeButton(() => settings.set_strv('command-hotkeys',
            settings.get_strv('command-hotkeys').filter(e => !e.startsWith(`${h.accelerator}|`)))));
        return row;
    }));
    return result;
}

function aliasesGroup(settings) {
    const result = group('Aliases', [],
        'Type an alias exactly and its target is the Top Hit. The Add an alias button on a result fills one in.');
    const add = new Adw.EntryRow({title: 'name = target, such as tm = app:org.gnome.Terminal.desktop', show_apply_button: true});
    add.connect('apply', () => {
        const command = parseAliasCommand(add.text);
        if (!command?.target || !validAliasName(command.name)) {
            add.add_css_class('error');
            return;
        }
        add.remove_css_class('error');
        settings.set_strv('aliases', withAlias(settings.get_strv('aliases'), command.name, command.target));
        add.text = '';
    });
    result.add(add);
    listRows(settings, 'aliases', result, () => parseAliases(settings.get_strv('aliases')).map(a => {
        const row = new Adw.ActionRow({
            title: escape(a.name),
            subtitle: escape(a.target.kind === TargetKind.APP ? formatTarget(a.target) : describeTarget(a.target)),
        });
        row.add_suffix(removeButton(() => settings.set_strv('aliases', withoutAlias(settings.get_strv('aliases'), a.name))));
        return row;
    }));
    return result;
}

export function buildKeyboardPage({settings}) {
    return page('Keyboard', 'input-keyboard-symbolic', [
        group('Shortcut', [
            shortcutRow(settings),
            buttonRow('Reset', 'Back to Super+Space', [{label: 'Reset', onClicked: () => settings.reset('toggle-shortcut')}]),
        ]),
        hotkeysGroup(settings),
        aliasesGroup(settings),
    ]);
}
