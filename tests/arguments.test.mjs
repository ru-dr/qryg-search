// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../lib/plugins/arguments.js';
import {expand, inputs} from '../plugins/snippets/expand.js';

test('placeholders are found once, in order, and at most three', () => {
    assert.deepEqual(A.placeholders('https://github.com/{repo}/issues/{number}?q={repo}'), ['repo', 'number']);
    assert.deepEqual(A.placeholders('{a}{b}{c}{d}'), ['a', 'b', 'c']);
    assert.deepEqual(A.placeholders('{} { } {input:x} {%bad}'), []);
    assert.deepEqual(A.placeholders('{cursor} {name}', ['cursor']), ['name']);
});

test('arguments normalize from names or objects', () => {
    assert.deepEqual(A.normalizeArguments(['repo', {name: 'branch', placeholder: 'main', optional: true}, {name: ''}, 'repo']), [
        {name: 'repo', placeholder: 'repo', optional: false},
        {name: 'branch', placeholder: 'main', optional: true},
    ]);
    assert.deepEqual(A.normalizeArguments(null), []);
    const args = A.normalizeArguments(['a', {name: 'b', optional: true}]);
    assert.deepEqual(A.missing(args, {a: ' ', b: ''}), ['a']);
    assert.deepEqual(A.missing(args, {a: 'x'}), []);
});

test('effects are filled for where they go', () => {
    const values = {repo: 'gnome/gnome-shell', q: 'a b&c', file: "it's here"};
    assert.equal(A.fillEffects({open: 'https://github.com/{repo}'}, values).open, 'https://github.com/gnome/gnome-shell');
    assert.equal(A.fillEffects({open: 'https://x.org/search?q={q}'}, values).open, 'https://x.org/search?q=a%20b%26c');
    assert.equal(A.fillEffects({open: 'https://x.org/{q}'}, values).open, 'https://x.org/a%20b%26c');
    assert.equal(A.fillEffects({open: '~/notes/{q}'}, values).open, '~/notes/a b&c');
    assert.equal(A.fillEffects({terminal: 'cat {file}'}, values).terminal, "cat 'it'\\''s here'");
    assert.deepEqual(A.fillEffects({exec: ['echo', '{file}']}, values).exec, ['echo', "it's here"]);
    assert.equal(A.fillEffects({copy: '{q}!', open: 'x'}, values).copy, 'a b&c!');
    assert.equal(A.fillEffects({open: 'https://x/{missing}'}, values).open, 'https://x/{missing}');
});

test('snippets ask for {input:Name} values', () => {
    assert.deepEqual(inputs('Hi {input:Name}, about {input:Topic}. {input:Name}'), ['Name', 'Topic']);
    const now = new Date(2026, 11, 8, 9, 5);
    assert.equal(expand('Hi {input:Name}, {date}', {now, answers: {Name: 'Ada'}}).text, 'Hi Ada, 2026-12-08');
    assert.equal(expand('Hi {input:Name}', {now}).text, 'Hi {input:Name}');
    assert.deepEqual(expand('{input:X} {cursor}!', {now, answers: {X: '{date}'}}), {text: '{date} !', back: 1});
});
