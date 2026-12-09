// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.

const MEETING = /https?:\/\/(?:[\w-]+\.)*(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|meet\.jit\.si)\/[^\s<>"')]+/i;
const DAY_MS = 24 * 3600 * 1000;

export function meetingLink(text) {
    return MEETING.exec(String(text ?? ''))?.[0] ?? null;
}

function startOfDay(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

function clock(date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// "Today", "Tomorrow" or "Wed 10 Dec".
export function dayName(date, now = new Date()) {
    const days = Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS);
    if (days === 0)
        return 'Today';
    if (days === 1)
        return 'Tomorrow';
    return date.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
}

// An all-day event starts at midnight and lasts whole days.
export function isAllDay(start, end) {
    return start.getHours() === 0 && start.getMinutes() === 0 && (end - start) % DAY_MS === 0 && end > start;
}

export function whenText(start, end, now = new Date()) {
    if (isAllDay(start, end))
        return `${dayName(start, now)}, all day`;
    return `${dayName(start, now)} ${clock(start)}–${clock(end)}`;
}

// Events that have not ended, soonest first.
export function upcoming(events, now = new Date()) {
    return events.filter(e => e.end > now).sort((a, b) => a.date - b.date);
}
