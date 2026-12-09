// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mode, joinPath, modeQuery, parseMode, validFileName} from '../plugins/files/modes.js';
import {Problem, canCopyEntries, readHistory} from '../plugins/clipboard/copyous.js';

test('file action modes parse from the query', () => {
    assert.deepEqual(parseMode('> ~/My Files/a b.pdf'), {mode: Mode.ACTIONS, path: '~/My Files/a b.pdf'});
    assert.deepEqual(parseMode('>with /tmp/x'), {mode: Mode.OPEN_WITH, path: '/tmp/x'});
    assert.equal(parseMode('report'), null);
    assert.equal(parseMode('>'), null);
    assert.equal(modeQuery('f', Mode.ACTIONS, '~/a.pdf'), 'f > ~/a.pdf');
    assert.equal(modeQuery('/', Mode.OPEN_WITH, '~/a.pdf'), '/ >with ~/a.pdf');
});

test('renamed file names stay in their folder', () => {
    assert.ok(validFileName('report 2.pdf'));
    for (const bad of ['', ' ', '.', '..', 'a/b', 'x'.repeat(256)])
        assert.ok(!validFileName(bad), bad);
    assert.equal(joinPath('/home/me/Docs/', 'a.pdf'), '/home/me/Docs/a.pdf');
});

test('Copyous history is read, or the problem is named', () => {
    assert.equal(readHistory(null).problem, Problem.MISSING);
    assert.equal(readHistory({stateObj: null}).problem, Problem.OFF);
    assert.equal(readHistory({stateObj: {entryTracker: {}}}).problem, Problem.CHANGED);
    assert.equal(readHistory({stateObj: {entryTracker: {_entries: new Map([[1, {text: 'x'}]])}}}).problem, Problem.CHANGED);
    const ok = readHistory({stateObj: {entryTracker: {_entries: new Map([[1, {content: 'hi', type: 'Text'}], [2, null]])}}});
    assert.deepEqual(ok, {entries: [{content: 'hi', type: 'Text'}], problem: null});
    assert.deepEqual(readHistory({stateObj: {entryTracker: {_entries: new Map()}}}), {entries: [], problem: null});
    assert.ok(canCopyEntries({clipboardManager: {copyEntry() {}}}));
    assert.ok(!canCopyEntries({}));
});
