// SPDX-License-Identifier: GPL-3.0-or-later
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import {missing} from '../plugins/arguments.js';

const ERROR_CLASS = 'qryg-search-argument-missing';

// Input fields in the bar for a result that asks for values, such as a bookmark to github.com/{repo}.
// `Tab` moves between them, `Enter` runs the result once the required ones are filled, `Esc` leaves them.
export class ArgumentForm {
    // `onSubmit(row, values)` runs the result; `onLeave()` gives the keys back to the search entry.
    constructor(bar, {onSubmit, onLeave}) {
        this._bar = bar;
        this._onSubmit = onSubmit;
        this._onLeave = onLeave;
        this._box = null;
        this._fields = [];
        this._row = null;
        this._args = [];
    }

    get isOpen() {
        return this._box !== null;
    }

    hasFocus() {
        const focus = global.stage.get_key_focus();
        return this._fields.some(field => field.clutter_text === focus);
    }

    open(row, args) {
        this.close();
        this._row = row;
        this._args = args;
        this._box = new St.BoxLayout({style_class: 'qryg-search-arguments', y_align: Clutter.ActorAlign.CENTER});
        this._fields = args.map(arg => {
            const field = new St.Entry({
                style_class: 'qryg-search-argument',
                hint_text: arg.optional ? `${arg.placeholder} (optional)` : arg.placeholder,
                can_focus: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            field.clutter_text.connect('text-changed', () => field.remove_style_class_name(ERROR_CLASS));
            this._box.add_child(field);
            return field;
        });
        this._bar.showArguments(this._box);
        this._fields[0]?.grab_key_focus();
    }

    close() {
        if (!this._box)
            return;
        const hadFocus = this.hasFocus();
        this._bar.hideArguments(this._box);
        this._box.destroy();
        this._box = null;
        this._fields = [];
        this._row = null;
        this._args = [];
        if (hadFocus)
            this._onLeave();
    }

    // Moves focus by `step` fields; past either end it goes back to the search entry.
    move(step) {
        const index = this._fields.findIndex(field => field.clutter_text === global.stage.get_key_focus());
        const next = index + step;
        if (next >= 0 && next < this._fields.length) {
            this._fields[next].grab_key_focus();
            return;
        }
        if (index < 0)
            this._fields[step > 0 ? 0 : this._fields.length - 1]?.grab_key_focus();
        else
            this._onLeave();
    }

    submit() {
        if (!this._row)
            return false;
        const values = Object.fromEntries(this._args.map((arg, i) => [arg.name, this._fields[i].get_text()]));
        const empty = missing(this._args, values);
        if (empty.length > 0) {
            const first = this._args.findIndex(arg => arg.name === empty[0]);
            this._fields[first].add_style_class_name(ERROR_CLASS);
            this._fields[first].grab_key_focus();
            return true;
        }
        const row = this._row;
        this.close();
        this._onSubmit(row, values);
        return true;
    }
}
