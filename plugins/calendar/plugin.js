// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {isAllDay, meetingLink, upcoming, whenText} from './events.js';

const DAYS = 7;
const MAX_RESULTS = 20;

// GNOME Shell's own event source, the one its calendar menu reads from gnome-shell-calendar-server. Only the
// summary and times of an event are shared through it.
function eventSource() {
    return Main.panel.statusArea.dateMenu?._eventSource ?? null;
}

function isoDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default class CalendarPlugin {
    constructor(api) {
        this.api = api;
        this._watching = null;
    }

    disable() {
        this._watching = null;
    }

    _range() {
        const begin = new Date();
        begin.setHours(0, 0, 0, 0);
        const end = new Date(begin);
        end.setDate(end.getDate() + DAYS);
        return [begin, end];
    }

    // Events arrive from another process, so the first search after start asks for them and searches again when
    // they come.
    _events(source) {
        const [begin, end] = this._range();
        if (this._watching !== source) {
            this._watching = source;
            this.api.connect(source, 'changed', () => this.api.refresh());
        }
        source.requestRange(begin, end);
        return upcoming(source.getEvents(begin, end));
    }

    _open(date) {
        const calendar = GLib.find_program_in_path('gnome-calendar');
        if (calendar)
            this.api.spawn([calendar, '--date', isoDate(date)]);
        else
            this.api.notify('QryG', 'Install GNOME Calendar to open events');
    }

    _row(event) {
        const link = meetingLink(event.summary);
        const title = (event.summary ?? '').replace(/\s+/g, ' ').trim() || '(No title)';
        const when = whenText(event.date, event.end);
        return {
            id: event.id,
            title,
            subtitle: link ? `${when} · Enter joins the meeting` : when,
            icon: isAllDay(event.date, event.end) ? 'x-office-calendar-symbolic' : 'appointment-soon-symbolic',
            kind: 'Event',
            run: () => (link ? this.api.open(link) : this._open(event.date)),
            actions: link ? [{id: 'calendar', label: 'Open in Calendar', icon: 'x-office-calendar-symbolic', run: () => this._open(event.date)}] : undefined,
            preview: {title, kind: 'Event', details: [['When', when], ...link ? [['Meeting', link]] : []]},
        };
    }

    query({query}) {
        const source = eventSource();
        if (!source)
            return [this.api.warningRow('No calendar', 'GNOME Shell has no calendar source in this session')];
        if (!source.hasCalendars)
            return [{id: 'none', title: 'No calendars', subtitle: 'Add one in Settings → Online Accounts, or in GNOME Calendar', icon: 'x-office-calendar-symbolic'}];
        const events = this._events(source)
            .filter(e => !query || this.api.matchWords(e.summary ?? '', query) !== null)
            .slice(0, MAX_RESULTS);
        if (events.length === 0) {
            return [{
                id: 'empty', title: query ? 'No events match' : 'Nothing this week',
                subtitle: source.isLoading ? 'Still loading events' : `The next ${DAYS} days are free`,
                icon: 'x-office-calendar-symbolic',
            }];
        }
        return events.map(e => this._row(e));
    }
}
