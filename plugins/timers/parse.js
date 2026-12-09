// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.

const UNITS = {h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, m: 60, min: 60, mins: 60, minute: 60, minutes: 60,
    s: 1, sec: 1, secs: 1, second: 1, seconds: 1};
const DURATION = /^(?:in\s+)?((?:\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s*)+)(?:\s+(.*))?$/i;
const PART = /(\d+(?:\.\d+)?)\s*([a-z]+)/gi;
const TIME = /^(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s+(.*))?$/i;
const MAX_SECONDS = 30 * 24 * 3600;

export const Kind = Object.freeze({TIMER: 'timer', REMINDER: 'reminder'});

function parseDuration(text) {
    let seconds = 0;
    for (const [, amount, unit] of text.matchAll(PART)) {
        const scale = UNITS[unit.toLowerCase()];
        if (!scale)
            return null;
        seconds += Number(amount) * scale;
    }
    return seconds;
}

// "25m tea", "in 1h 30m", "90s" give a timer; "3pm call mum", "at 15:30" or "9:05 standup" a reminder at the
// next such time. Returns {kind, at, label} with `at` in milliseconds, or null.
export function parseTimer(query, now = Date.now()) {
    const text = String(query ?? '').trim();
    const duration = DURATION.exec(text);
    if (duration) {
        const seconds = parseDuration(duration[1]);
        if (!seconds || seconds > MAX_SECONDS)
            return null;
        return {kind: Kind.TIMER, at: now + Math.round(seconds * 1000), seconds: Math.round(seconds), label: duration[2]?.trim() ?? ''};
    }
    const time = TIME.exec(text);
    if (!time || (!time[2] && !time[3]))
        return null;
    let hours = Number(time[1]);
    const minutes = Number(time[2] ?? 0);
    const meridiem = time[3]?.toLowerCase();
    if (minutes > 59 || hours > (meridiem ? 12 : 23) || (meridiem && hours === 0))
        return null;
    if (meridiem === 'pm' && hours < 12)
        hours += 12;
    if (meridiem === 'am' && hours === 12)
        hours = 0;
    const at = new Date(now);
    at.setHours(hours, minutes, 0, 0);
    if (at.getTime() <= now)
        at.setDate(at.getDate() + 1);
    return {kind: Kind.REMINDER, at: at.getTime(), label: time[4]?.trim() ?? ''};
}

// 1500 → "25 minutes", 5400 → "1 hour 30 minutes".
export function durationText(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const parts = [[Math.floor(s / 3600), 'hour'], [Math.floor(s % 3600 / 60), 'minute'], [s % 60, 'second']]
        .filter(([n]) => n > 0)
        .map(([n, unit]) => `${n} ${unit}${n === 1 ? '' : 's'}`);
    return parts.length > 0 ? parts.slice(0, 2).join(' ') : '0 seconds';
}

// A countdown like "4:05" or "1:02:03".
export function countdown(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const rest = `${String(Math.floor(s % 3600 / 60)).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
    return h ? `${h}:${rest}` : rest;
}

export function clockText(ms) {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Keeps well-formed entries only: {id, kind, at, label}.
export function validTimers(list) {
    return (Array.isArray(list) ? list : []).filter(t => t && typeof t.id === 'string' && Number.isFinite(t.at) &&
        Object.values(Kind).includes(t.kind) && typeof t.label === 'string');
}
