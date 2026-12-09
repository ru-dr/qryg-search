// SPDX-License-Identifier: GPL-3.0-or-later
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import {SourceTracker} from '../core/sources.js';

// Terminals paste with Ctrl + Shift + V, because Ctrl + V is a key the shell inside them may want.
const TERMINAL = /ptyxis|kgx|console|terminal|kitty|alacritty|foot|wezterm|konsole|xterm|ghostty|tilix|terminator|blackbox/i;
const SETTLE_MS = 60;
const FOCUS_POLL_MS = 30;
const FOCUS_TIMEOUT_MS = 800;
const MAX_BACK = 500;
// Apps paste asynchronously, so Left presses sent at once would arrive before the pasted text.
const BACK_DELAY_MS = 150;

function isTerminal(window) {
    return TERMINAL.test(`${window.get_wm_class() ?? ''} ${window.get_gtk_application_id?.() ?? ''}`);
}

// GNOME 51 dropped Clutter.get_default_backend(); the stage's context has the backend since GNOME 47.
function seat() {
    const backend = global.stage.context?.get_backend?.() ?? Clutter.get_default_backend();
    return backend.get_default_seat();
}

function launcherHasFocus() {
    const focus = global.stage.get_key_focus();
    return focus !== null && focus !== global.stage;
}

// Pastes into the window that was focused before QryG opened. GNOME Shell may send keys through a virtual
// keyboard on Wayland too, because the extension runs inside the compositor.
export class Paster {
    constructor() {
        this._target = null;
        this._sources = new SourceTracker();
        this._device = null;
    }

    // The keyboard is made here, when QryG opens: the first keys a brand new virtual keyboard sends are lost.
    remember() {
        this._target = global.display.focus_window;
        this._device ??= seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    }

    // The window that was focused before QryG opened, or when a command shortcut ran.
    get target() {
        return this._target;
    }

    disable() {
        this._sources.clear();
        this._target = null;
        this._device = null;
    }

    // With no window to paste into, the text stays on the clipboard.
    paste({back = 0} = {}) {
        const target = this._target;
        if (!target)
            return;
        const started = GLib.get_monotonic_time();
        this._sources.timeout('paste', SETTLE_MS, () => this._waitForFocus(target, back, started));
    }

    _waitForFocus(target, back, started) {
        if (target.get_compositor_private() === null)
            return;
        if (global.display.focus_window === target && !launcherHasFocus()) {
            this._sources.timeout('paste', SETTLE_MS, () => this._sendKeys(target, back));
            return;
        }
        if (GLib.get_monotonic_time() - started > FOCUS_TIMEOUT_MS * 1000) {
            console.debug('qryg-search: the window did not take focus back, so nothing was pasted');
            return;
        }
        if (!launcherHasFocus() && global.display.focus_window !== target)
            target.activate(global.get_current_time());
        this._sources.timeout('paste', FOCUS_POLL_MS, () => this._waitForFocus(target, back, started));
    }

    _sendKeys(target, back) {
        if (global.display.focus_window !== target)
            return;
        if (!this._device)
            return;
        const key = (keyval, state) => this._device.notify_keyval(GLib.get_monotonic_time(), keyval, state);
        const tap = keyval => {
            key(keyval, Clutter.KeyState.PRESSED);
            key(keyval, Clutter.KeyState.RELEASED);
        };
        const modifiers = isTerminal(target) ? [Clutter.KEY_Control_L, Clutter.KEY_Shift_L] : [Clutter.KEY_Control_L];
        modifiers.forEach(m => key(m, Clutter.KeyState.PRESSED));
        tap(Clutter.KEY_v);
        [...modifiers].reverse().forEach(m => key(m, Clutter.KeyState.RELEASED));
        const presses = Math.min(Math.max(0, Math.floor(back)), MAX_BACK);
        if (presses === 0)
            return;
        this._sources.timeout('back', BACK_DELAY_MS, () => {
            if (global.display.focus_window !== target)
                return;
            for (let i = 0; i < presses; i++)
                tap(Clutter.KEY_Left);
        });
    }
}
