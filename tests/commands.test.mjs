// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../lib/core/commands.js';

test('targets parse by kind and keep a query\'s trailing space', () => {
    assert.deepEqual(C.parseTarget('app:org.gnome.Terminal.desktop'), {kind: 'app', value: 'org.gnome.Terminal.desktop'});
    assert.deepEqual(C.parseTarget('run: wm left '), {kind: 'run', value: 'wm left'});
    assert.deepEqual(C.parseTarget('query:clip '), {kind: 'query', value: 'clip '});
    assert.deepEqual(C.parseTarget('Bookmark:docs'), {kind: 'bookmark', value: 'docs'});
    for (const bad of ['', 'app:', 'nope:x', ':x', 'run:a|b', 'query:   ', null, `run:${'x'.repeat(301)}`])
        assert.equal(C.parseTarget(bad), null, String(bad));
});

test('aliases parse, skip bad entries, and match exactly without case', () => {
    const list = C.parseAliases(['tm|app:org.gnome.Terminal.desktop', 'bad name|app:x', 'cl|query:clip', 'x|nope', 'TM|run:wm left']);
    assert.deepEqual(list.map(a => a.name), ['TM', 'cl']);
    assert.equal(C.findAlias(list, ' tm ').target.kind, 'run');
    assert.equal(C.findAlias(list, 't'), null);
    assert.equal(C.findAlias(list, ''), null);
});

test('adding an alias replaces one of the same name', () => {
    const entries = C.withAlias(['tm|app:a.desktop', 'cl|query:clip'], 'TM', {kind: 'app', value: 'b.desktop'});
    assert.deepEqual(entries, ['cl|query:clip', 'TM|app:b.desktop']);
    assert.deepEqual(C.withoutAlias(entries, 'tm'), ['cl|query:clip']);
    assert.ok(C.validAliasName('my-alias.2'));
    assert.ok(!C.validAliasName('two words'));
    assert.ok(!C.validAliasName('x'.repeat(25)));
});

test('alias commands typed in the bar', () => {
    assert.deepEqual(C.parseAliasCommand('tm = app:t.desktop'), {name: 'tm', target: {kind: 'app', value: 't.desktop'}});
    assert.deepEqual(C.parseAliasCommand('tm'), {name: 'tm', target: null});
    assert.deepEqual(C.parseAliasCommand('tm = nonsense'), {name: 'tm', target: null});
    assert.equal(C.parseAliasCommand('  '), null);
});

test('command shortcuts need a modifier', () => {
    assert.ok(C.validAccelerator('<Super><Alt>c'));
    assert.ok(C.validAccelerator('<Control><Shift>Left'));
    assert.ok(!C.validAccelerator('<Shift>a'));
    assert.ok(!C.validAccelerator('c'));
    const list = C.parseHotkeys(['<Super><Alt>c|query:clip', 'c|query:x', '<Super><Alt>c|run:wm left']);
    assert.deepEqual(list, [{accelerator: '<Super><Alt>c', target: {kind: 'run', value: 'wm left'}}]);
    assert.equal(C.hotkeyEntry('<Super>w', {kind: 'run', value: 'wm max'}), '<Super>w|run:wm max');
});

test('targets describe themselves', () => {
    assert.equal(C.describeTarget({kind: 'app', value: 'org.gnome.Terminal.desktop'}), 'Open org.gnome.Terminal');
    assert.equal(C.describeTarget({kind: 'query', value: 'clip '}), 'Search "clip"');
    assert.equal(C.formatTarget({kind: 'run', value: 'wm left'}), 'run:wm left');
});
