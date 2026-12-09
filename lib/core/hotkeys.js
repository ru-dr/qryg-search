// SPDX-License-Identifier: GPL-3.0-or-later
import {parseHotkeys} from './commands.js';
import {GlobalShortcut} from './shortcut.js';

// One global shortcut per entry of command-hotkeys, rebound whenever the list changes.
export class CommandHotkeys {
    constructor(config, run) {
        this._config = config;
        this._run = run;
        this._shortcuts = [];
    }

    enable() {
        this._sync();
        this._config.onChanged(['command-hotkeys'], () => this._sync(), this);
    }

    disable() {
        this._config.disconnect(this);
        this._release();
    }

    _release() {
        for (const shortcut of this._shortcuts)
            shortcut.disable();
        this._shortcuts = [];
    }

    _sync() {
        this._release();
        for (const {accelerator, target} of parseHotkeys(this._config.commandHotkeys)) {
            const shortcut = new GlobalShortcut(() => this._run(target));
            shortcut.enable(accelerator);
            this._shortcuts.push(shortcut);
        }
    }
}
