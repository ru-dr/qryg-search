// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PasteMode, hasEffects, pasteMode, withPasteMode} from '../lib/plugins/effects.js';
import {expand, isSnippetFile, nameFromFile, parseAdd, usesClipboard, validName} from '../plugins/snippets/expand.js';

test('paste mode follows the setting, the plugin list and Shift', () => {
    assert.equal(pasteMode({enabled: true, listed: true, copyOnly: false}), PasteMode.PASTE);
    assert.equal(pasteMode({enabled: true, listed: false, copyOnly: false}), PasteMode.AS_IS);
    assert.equal(pasteMode({enabled: true, listed: true, copyOnly: true}), PasteMode.COPY);
    assert.equal(pasteMode({enabled: false, listed: true, copyOnly: false}), PasteMode.COPY);
});

test('a copy becomes a paste only when nothing else opens or runs', () => {
    assert.deepEqual(withPasteMode({copy: 'x'}, PasteMode.PASTE), {paste: 'x'});
    assert.deepEqual(withPasteMode({copy: 'x', notify: 'n'}, PasteMode.PASTE), {paste: 'x', notify: 'n'});
    assert.deepEqual(withPasteMode({copy: 'x', open: '~/a'}, PasteMode.PASTE), {copy: 'x', open: '~/a'});
    assert.deepEqual(withPasteMode({copy: 'x', terminal: 'ls'}, PasteMode.PASTE), {copy: 'x', terminal: 'ls'});
    assert.deepEqual(withPasteMode({copy: 'x'}, PasteMode.AS_IS), {copy: 'x'});
    assert.deepEqual(withPasteMode({open: 'a'}, PasteMode.PASTE), {open: 'a'});
});

test('Shift or a turned-off setting turns a paste back into a copy', () => {
    assert.deepEqual(withPasteMode({paste: 'x'}, PasteMode.COPY), {copy: 'x'});
    assert.deepEqual(withPasteMode({paste: 'x', copy: 'y'}, PasteMode.COPY), {copy: 'y'});
    assert.deepEqual(withPasteMode({paste: 'x'}, PasteMode.AS_IS), {paste: 'x'});
    assert.deepEqual(withPasteMode({paste: 'x'}, PasteMode.PASTE), {paste: 'x'});
    assert.equal(withPasteMode(null, PasteMode.PASTE), null);
});

test('paste is an effect', () => {
    assert.ok(hasEffects({paste: 'x'}));
    assert.ok(!hasEffects({paste: null}));
});

const NOW = new Date(2026, 11, 8, 9, 5);

test('snippets fill in the date, time and clipboard', () => {
    assert.deepEqual(expand('On {date} at {time}', {now: NOW}), {text: 'On 2026-12-08 at 09:05', back: 0});
    assert.equal(expand('{datetime}', {now: NOW}).text, '2026-12-08 09:05');
    assert.equal(expand('Re: {clipboard}', {now: NOW, clipboard: 'hello'}).text, 'Re: hello');
    assert.equal(expand('{unknown} and {Date}', {now: NOW}).text, '{unknown} and {Date}');
    assert.ok(usesClipboard('a {clipboard}'));
    assert.ok(!usesClipboard('a {date}'));
});

test('{cursor} leaves the cursor in place', () => {
    assert.deepEqual(expand('<b>{cursor}</b>', {now: NOW}), {text: '<b></b>', back: 4});
    assert.deepEqual(expand('a{cursor}\nbc', {now: NOW}), {text: 'a\nbc', back: 3});
    assert.deepEqual(expand('{cursor} on {date}', {now: NOW}), {text: ' on 2026-12-08', back: 14});
    assert.deepEqual(expand('x{cursor}y{cursor}z', {now: NOW}), {text: 'xyz', back: 2});
    assert.deepEqual(expand('{cursor}👍🏽!', {now: NOW}), {text: '👍🏽!', back: 2}, 'an emoji is one Left');
    assert.deepEqual(expand('{clipboard}{cursor}', {now: NOW, clipboard: 'a{cursor}b'}), {text: 'a{cursor}b', back: 0},
        'a {cursor} on the clipboard is pasted as it is');
});

test('adding a snippet from the bar', () => {
    assert.deepEqual(parseAdd(' sig Best wishes,\\nAda '), {name: 'sig', text: 'Best wishes,\nAda'});
    assert.equal(parseAdd('sig'), null);
    assert.equal(parseAdd(''), null);
    assert.ok(validName('sig'));
    assert.ok(validName('my-email.work'));
    assert.ok(!validName('../evil'));
    assert.ok(!validName('a/b'));
    assert.ok(!validName('.hidden'));
    assert.ok(!validName('dot.'));
    assert.ok(!validName(''));
});

test('snippet files', () => {
    assert.equal(nameFromFile('sig.txt'), 'sig');
    assert.equal(nameFromFile('notes.MD'), 'notes');
    assert.ok(isSnippetFile('sig.txt'));
    assert.ok(!isSnippetFile('.sig.txt.swp'));
    assert.ok(!isSnippetFile('.hidden.txt'));
    assert.ok(!isSnippetFile('image.png'));
});
