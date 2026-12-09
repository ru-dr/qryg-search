// SPDX-License-Identifier: GPL-3.0-or-later
import Meta from 'gi://Meta';
import {ACTIONS, nextIndex, parseWorkspace} from './layout.js';

// Lets the launcher close and focus go back to the window first.
const DELAY_MS = 150;
const ICONS = {
    'maximize': 'view-fullscreen-symbolic', 'fullscreen': 'view-fullscreen-symbolic', 'restore': 'view-restore-symbolic',
    'minimize': 'go-down-symbolic', 'close': 'window-close-symbolic', 'on-top': 'view-pin-symbolic',
    'next-monitor': 'video-display-symbolic', 'previous-monitor': 'video-display-symbolic',
};

function isMaximized(win) {
    return win.is_maximized?.() ?? win.get_maximized?.() === Meta.MaximizeFlags.BOTH;
}

// GNOME 49 added is_maximized and dropped the flags argument of maximize and unmaximize.
function maximize(win) {
    if (typeof win.is_maximized === 'function')
        win.maximize();
    else
        win.maximize(Meta.MaximizeFlags.BOTH);
}

function unmaximize(win) {
    if (typeof win.is_maximized === 'function')
        win.unmaximize();
    else
        win.unmaximize(Meta.MaximizeFlags.BOTH);
}

function usable(win) {
    return win && !win.is_override_redirect?.() && win.get_window_type() === Meta.WindowType.NORMAL &&
        win.get_compositor_private?.() !== null;
}

function placeOn(win, rect) {
    if (win.is_fullscreen())
        win.unmake_fullscreen();
    if (isMaximized(win))
        unmaximize(win);
    win.move_resize_frame(true, rect.x, rect.y, rect.width, rect.height);
}

export default class WindowsPlugin {
    constructor(api) {
        this.api = api;
    }

    _window() {
        const win = this.api.services.previousWindow?.() ?? null;
        return usable(win) ? win : null;
    }

    _run(win, action) {
        // Out of an event, the current event time is 0, which GNOME treats as stale.
        const time = global.display.get_current_time_roundtrip();
        switch (action.id) {
        case 'maximize':
            maximize(win);
            break;
        case 'restore':
            if (win.is_fullscreen())
                win.unmake_fullscreen();
            if (isMaximized(win))
                unmaximize(win);
            break;
        case 'next-monitor':
        case 'previous-monitor':
            win.move_to_monitor(nextIndex(win.get_monitor(), global.display.get_n_monitors(),
                action.id === 'next-monitor' ? 1 : -1));
            break;
        case 'fullscreen':
            if (win.is_fullscreen())
                win.unmake_fullscreen();
            else
                win.make_fullscreen();
            break;
        case 'on-top':
            if (win.is_above())
                win.unmake_above();
            else
                win.make_above();
            break;
        case 'minimize':
            win.minimize();
            return;
        case 'close':
            win.delete(time);
            return;
        case 'workspace': {
            const manager = global.workspace_manager;
            const index = Math.min(action.workspace - 1, manager.get_n_workspaces() - 1);
            win.change_workspace_by_index(index, false);
            manager.get_workspace_by_index(index).activate_with_focus(win, time);
            return;
        }
        default:
            placeOn(win, action.rect(win.get_work_area_current_monitor()));
        }
        win.activate(time);
    }

    _later(win, action) {
        this.api.timeout(DELAY_MS, () => {
            try {
                this._run(win, action);
            } catch (e) {
                this.api.log(`${action.id} failed:`, e.message);
                this.api.notify('Could not move the window', e.message);
            }
        });
    }

    _row(win, action, score) {
        return {
            id: action.id,
            title: action.title,
            subtitle: win.get_title() || win.get_wm_class() || 'The window you were using',
            icon: ICONS[action.id] ?? 'view-dual-symbolic',
            kind: 'Window',
            score,
            run: () => this._later(win, action),
        };
    }

    query({query, forced}) {
        const win = this._window();
        const workspace = forced ? parseWorkspace(query) : null;
        if (!win)
            return forced && (query || workspace) ? [this.api.warningRow('No window to act on', 'Focus a window, then open QryG')] : [];
        if (workspace) {
            const count = global.workspace_manager.get_n_workspaces();
            const n = Math.min(workspace, count);
            return [this._row(win, {id: 'workspace', workspace: n, title: `Move to workspace ${n}`}, 95)];
        }
        if (forced && !query)
            return ACTIONS.map(action => this._row(win, action));
        return ACTIONS
            .map(action => ({action, score: this.api.matchWords(action.words, query)}))
            .filter(({score}) => score !== null && (forced || score >= 80))
            .sort((a, b) => b.score - a.score)
            .map(({action, score}) => this._row(win, action, score));
    }
}
