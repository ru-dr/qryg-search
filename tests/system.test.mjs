// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLevel, stateText, wordsFor} from '../plugins/system/match.js';
import {ACTIONS, nextIndex, parseWorkspace} from '../plugins/wm/layout.js';

test('system levels parse a slider and a percent', () => {
    assert.deepEqual(parseLevel('volume 40'), {slider: 'volume', percent: 40});
    assert.deepEqual(parseLevel('vol 40%'), {slider: 'volume', percent: 40});
    assert.deepEqual(parseLevel('brightness to 70'), {slider: 'brightness', percent: 70});
    assert.deepEqual(parseLevel('Screen brightness 5'), {slider: 'brightness', percent: 5});
    for (const bad of ['volume', 'volume 140', 'dark 40', '40', ''])
        assert.equal(parseLevel(bad), null, bad);
});

test('system switches have other words and a state', () => {
    assert.ok(wordsFor('Dark Style').includes('dark mode'));
    assert.ok(wordsFor('Wi-Fi').includes('wifi'));
    assert.deepEqual(wordsFor('Something New'), ['something new']);
    assert.match(stateText(true), /^On/);
    assert.match(stateText(false), /^Off/);
});

test('window layouts fill the work area', () => {
    const area = {x: 0, y: 32, width: 1920, height: 1048};
    const rect = id => ACTIONS.find(a => a.id === id).rect(area);
    assert.deepEqual(rect('left'), {x: 0, y: 32, width: 960, height: 1048});
    assert.deepEqual(rect('right'), {x: 960, y: 32, width: 960, height: 1048});
    assert.deepEqual(rect('bottom-right'), {x: 960, y: 556, width: 960, height: 524});
    assert.deepEqual(rect('center-third'), {x: 640, y: 32, width: 640, height: 1048});
    const almost = rect('almost');
    assert.equal(almost.width, 1728);
    assert.equal(almost.x, 96);
    assert.equal(new Set(ACTIONS.map(a => a.id)).size, ACTIONS.length);
});

test('window workspaces and monitors', () => {
    assert.equal(parseWorkspace('ws 3'), 3);
    assert.equal(parseWorkspace('workspace 12'), 12);
    assert.equal(parseWorkspace('move to 2'), 2);
    assert.equal(parseWorkspace('ws 0'), null);
    assert.equal(parseWorkspace('left'), null);
    assert.equal(nextIndex(1, 2, 1), 0);
    assert.equal(nextIndex(0, 3, -1), 2);
    assert.equal(nextIndex(0, 0, 1), 0);
});
