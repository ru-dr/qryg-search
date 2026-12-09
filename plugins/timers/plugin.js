// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import {Kind, clockText, countdown, durationText, parseTimer, validTimers} from './parse.js';

const FILE = GLib.build_filenamev([GLib.get_user_state_dir(), 'qryg-search', 'timers.json']);
// GLib timeouts are kept short; a long reminder is checked again every hour until it is due.
const MAX_WAIT_MS = 3600 * 1000;
const ICONS = {[Kind.TIMER]: 'alarm-symbolic', [Kind.REMINDER]: 'appointment-soon-symbolic'};

function load() {
    try {
        const [, bytes] = GLib.file_get_contents(FILE);
        return validTimers(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
        return [];
    }
}

function describe(timer) {
    if (timer.kind === Kind.TIMER)
        return timer.label || 'Timer';
    return timer.label || 'Reminder';
}

export default class TimersPlugin {
    constructor(api) {
        this.api = api;
        this._timers = [];
        this._stop = null;
    }

    enable() {
        this._timers = load();
        this._schedule();
    }

    disable() {
        this._stop?.();
        this._stop = null;
    }

    _save() {
        try {
            GLib.mkdir_with_parents(GLib.path_get_dirname(FILE), 0o700);
            GLib.file_set_contents(FILE, JSON.stringify(this._timers));
        } catch (e) {
            this.api.log('could not save timers:', e.message);
        }
    }

    // One timeout for the next timer due. Timers that came due while GNOME Shell was off fire at once.
    _schedule() {
        this._stop?.();
        this._stop = null;
        if (this._timers.length === 0)
            return;
        const next = Math.min(...this._timers.map(t => t.at));
        const wait = Math.min(MAX_WAIT_MS, Math.max(0, next - Date.now()));
        this._stop = this.api.timeout(wait, () => {
            this._stop = null;
            this._fire();
        });
    }

    _fire() {
        const now = Date.now();
        const due = this._timers.filter(t => t.at <= now);
        if (due.length > 0) {
            this._timers = this._timers.filter(t => t.at > now);
            this._save();
        }
        for (const timer of due) {
            const late = now - timer.at > 60 * 1000 ? ` (due at ${clockText(timer.at)})` : '';
            this.api.notify(timer.kind === Kind.TIMER ? `⏰ ${describe(timer)}` : `🔔 ${describe(timer)}`,
                `${timer.kind === Kind.TIMER ? 'Time is up' : 'Reminder'}${late}`);
            try {
                global.display.get_sound_player().play_from_theme('alarm-clock-elapsed', describe(timer), null);
            } catch {}
        }
        this._schedule();
    }

    _add(parsed) {
        this._timers.push({id: GLib.uuid_string_random(), kind: parsed.kind, at: parsed.at, label: parsed.label});
        this._save();
        this._schedule();
    }

    _cancel(id) {
        this._timers = this._timers.filter(t => t.id !== id);
        this._save();
        this._schedule();
    }

    _newRow(parsed) {
        const title = parsed.kind === Kind.TIMER
            ? `Start a ${durationText(parsed.seconds)} timer`
            : `Remind me at ${clockText(parsed.at)}`;
        const day = new Date(parsed.at).toDateString() === new Date().toDateString() ? 'today' : 'tomorrow';
        return {
            id: 'new',
            title: parsed.label ? `${title}: ${parsed.label}` : title,
            subtitle: parsed.kind === Kind.TIMER ? `Ends at ${clockText(parsed.at)}` : `${day[0].toUpperCase()}${day.slice(1)}, in ${durationText((parsed.at - Date.now()) / 1000)}`,
            icon: ICONS[parsed.kind],
            kind: parsed.kind === Kind.TIMER ? 'Timer' : 'Reminder',
            score: 95,
            run: () => this._add(parsed),
        };
    }

    _runningRow(timer) {
        const left = timer.at - Date.now();
        return {
            id: timer.id,
            title: describe(timer),
            subtitle: `${countdown(left)} left · ends at ${clockText(timer.at)} · Enter cancels it`,
            icon: ICONS[timer.kind],
            kind: timer.kind === Kind.TIMER ? 'Timer' : 'Reminder',
            run: () => this._cancel(timer.id),
            preview: () => ({title: describe(timer), kind: 'Running', body: `${countdown(timer.at - Date.now())} left`,
                details: [['Ends', clockText(timer.at)]]}),
        };
    }

    query({query}) {
        const parsed = query ? parseTimer(query) : null;
        const running = [...this._timers].sort((a, b) => a.at - b.at)
            .filter(t => !query || parsed || t.label.toLowerCase().includes(query.toLowerCase()))
            .map(t => this._runningRow(t));
        return parsed ? [this._newRow(parsed), ...running] : running;
    }
}
