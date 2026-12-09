// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Kind, countdown, durationText, parseTimer, validTimers} from '../plugins/timers/parse.js';
import * as Lines from '../plugins/notes/lines.js';
import {dayName, isAllDay, meetingLink, upcoming, whenText} from '../plugins/calendar/events.js';
import {isNewer, parseIndex} from '../plugins/store/index.js';

const NOW = new Date(2026, 11, 8, 14, 0, 0).getTime();

test('timers parse durations with a label', () => {
    assert.deepEqual(parseTimer('25m tea', NOW), {kind: Kind.TIMER, at: NOW + 1500000, seconds: 1500, label: 'tea'});
    assert.equal(parseTimer('1h30m', NOW).seconds, 5400);
    assert.equal(parseTimer('in 1 hour 5 minutes stretch', NOW).label, 'stretch');
    assert.equal(parseTimer('90s', NOW).seconds, 90);
    assert.equal(parseTimer('1.5h', NOW).seconds, 5400);
    for (const bad of ['', 'tea', '0m', '40d', '999h'])
        assert.equal(parseTimer(bad, NOW), null, bad);
});

test('reminders go to the next such time', () => {
    const at = r => new Date(r.at);
    let r = parseTimer('3pm call mum', NOW);
    assert.equal(r.kind, Kind.REMINDER);
    assert.equal(r.label, 'call mum');
    assert.equal(at(r).getHours(), 15);
    assert.equal(at(r).getDate(), 8);
    r = parseTimer('at 9:05 standup', NOW);
    assert.equal(at(r).getDate(), 9);
    assert.equal(at(r).getMinutes(), 5);
    assert.equal(at(parseTimer('12am', NOW)).getHours(), 0);
    assert.equal(at(parseTimer('12pm', NOW)).getHours(), 12);
    for (const bad of ['3 call', '25:00', '13pm', '9:75'])
        assert.equal(parseTimer(bad, NOW), null, bad);
});

test('timer text', () => {
    assert.equal(durationText(1500), '25 minutes');
    assert.equal(durationText(5401), '1 hour 30 minutes');
    assert.equal(countdown(245000), '4:05');
    assert.equal(countdown(3723000), '1:02:03');
    assert.equal(countdown(-5), '0:00');
    assert.equal(validTimers([{id: 'a', kind: 'timer', at: 1, label: ''}, {id: 'b', kind: 'x', at: 1, label: ''}, null]).length, 1);
});

test('notes and to-dos are Markdown lines', () => {
    const when = new Date(2026, 11, 8, 9, 5);
    const notes = Lines.appendLine(Lines.appendLine('', Lines.noteLine('buy\nmilk', when)), '- plain note');
    assert.equal(notes, '- 2026-12-08 09:05 · buy milk\n- plain note\n');
    assert.deepEqual(Lines.parseNotes(notes), [
        {line: 1, when: '', text: 'plain note'},
        {line: 0, when: '2026-12-08 09:05', text: 'buy milk'},
    ]);
    const todo = `# Mine\n${Lines.todoLine('a')}\n${Lines.todoLine('b', true)}\n- [X] c\n`;
    assert.deepEqual(Lines.parseTodos(todo).map(t => [t.line, t.done, t.text]), [[1, false, 'a'], [2, true, 'b'], [3, true, 'c']]);
    assert.equal(Lines.replaceLine(todo, 1, Lines.todoLine('a', true)).split('\n')[1], '- [x] a');
    assert.equal(Lines.replaceLine(todo, 2, null).split('\n').length, 4);
    assert.equal(Lines.replaceLine('x', 5, null), 'x');
});

test('calendar events', () => {
    const now = new Date(NOW);
    const at = (d, h, m = 0) => new Date(2026, 11, d, h, m);
    assert.equal(dayName(at(8, 18), now), 'Today');
    assert.equal(dayName(at(9, 1), now), 'Tomorrow');
    assert.match(dayName(at(10, 1), now), /Thu/);
    assert.ok(isAllDay(at(9, 0), at(10, 0)));
    assert.ok(!isAllDay(at(9, 9), at(9, 10)));
    assert.equal(whenText(at(8, 15), at(8, 15, 30), now), 'Today 15:00–15:30');
    assert.equal(whenText(at(9, 0), at(10, 0), now), 'Tomorrow, all day');
    const events = [{date: at(8, 9), end: at(8, 10)}, {date: at(9, 9), end: at(9, 10)}, {date: at(8, 13), end: at(8, 15)}];
    assert.deepEqual(upcoming(events, now).map(e => e.date.getHours()), [13, 9]);
    assert.equal(meetingLink('Standup https://meet.google.com/abc-defg-hij.'), 'https://meet.google.com/abc-defg-hij.');
    assert.equal(meetingLink('Sync on https://us02web.zoom.us/j/123?pwd=x'), 'https://us02web.zoom.us/j/123?pwd=x');
    assert.equal(meetingLink('Lunch'), null);
});

test('the plugin index keeps well-formed entries', () => {
    const plugins = parseIndex({plugins: [
        {id: 'hello', name: 'Hello', source: 'https://x/y', version: '1.2.0', type: 'script'},
        {id: 'Bad Id', name: 'x', source: 'y'},
        {id: 'hello', name: 'Again', source: 'z'},
        {id: 'nosource', name: 'x'},
        null,
    ]});
    assert.deepEqual(plugins.map(p => [p.id, p.type]), [['hello', 'script']]);
    assert.deepEqual(parseIndex({}), []);
    assert.ok(isNewer('1.2.0', '1.1.9'));
    assert.ok(isNewer('2.0', '1.9.9'));
    assert.ok(!isNewer('1.0.0', '1.0.0'));
    assert.ok(!isNewer('', '1.0.0'));
});
