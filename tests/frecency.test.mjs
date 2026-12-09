// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../lib/results/frecency.js';

const DAY = 24 * 60 * 60;
const NOW = 1_800_000_000;
const pick = (store, query, key, times = 1, at = NOW) => {
    for (let i = 0; i < times; i++)
        F.record(store, query, key, at);
    return store;
};

test('normalizes queries', () => {
    assert.equal(F.normalizeQuery('  Te   rm '), 'te rm');
    assert.equal(F.normalizeQuery(null), '');
    assert.equal(F.normalizeQuery('x'.repeat(100)).length, 40);
});

test('a pick boosts its key for the same query', () => {
    const store = pick(F.emptyStore(), 'te', 'app:terminal');
    assert.deepEqual([...F.boosts(store, 'TE', NOW)], [['app:terminal', 1]]);
    assert.equal(F.boosts(store, '', NOW).size, 0);
    assert.equal(F.boosts(store, 'x', NOW).size, 0);
});

test('shorter and longer queries share the boost, less of it', () => {
    const store = pick(F.emptyStore(), 'ter', 'app:terminal', 2);
    assert.equal(F.boosts(store, 't', NOW).get('app:terminal'), 2 * 0.7);
    assert.equal(F.boosts(store, 'term', NOW).get('app:terminal'), 2 * 0.5);
});

test('older picks count less, and very old single picks not at all', () => {
    const store = F.emptyStore();
    pick(store, 'fi', 'app:files', 1, NOW - 20 * DAY);
    pick(store, 'fi', 'app:firefox', 1, NOW - DAY);
    const boosts = F.boosts(store, 'fi', NOW);
    assert.ok(boosts.get('app:firefox') > boosts.get('app:files'));
    pick(store, 'old', 'app:old', 1, NOW - 400 * DAY);
    assert.equal(F.boosts(store, 'old', NOW).has('app:old'), false);
});

test('frequency beats a single recent pick', () => {
    const store = F.emptyStore();
    pick(store, 'co', 'app:code', 5, NOW - 10 * DAY);
    pick(store, 'co', 'app:console', 1, NOW);
    const boosts = F.boosts(store, 'co', NOW);
    assert.ok(boosts.get('app:code') > boosts.get('app:console'));
});

test('keeps the store small', () => {
    const store = F.emptyStore();
    for (let i = 0; i < 20; i++)
        pick(store, 'q', `key${i}`, i + 1);
    assert.equal(Object.keys(store.queries.q).length, F.MAX_PICKS_PER_QUERY);
    assert.ok('key19' in store.queries.q);
    assert.ok(!('key0' in store.queries.q));
    for (let i = 0; i < F.MAX_QUERIES + 50; i++)
        pick(store, `query ${i}`, 'k', i === 0 ? 10 : 1);
    assert.equal(Object.keys(store.queries).length, F.MAX_QUERIES);
    assert.ok('query 0' in store.queries, 'the most picked query stays');
    assert.ok(`query ${F.MAX_QUERIES + 49}` in store.queries, 'the query just picked stays');
});

test('a new pick gets in when a query is full of stronger ones', () => {
    const store = F.emptyStore();
    for (let i = 0; i < F.MAX_PICKS_PER_QUERY; i++)
        pick(store, 'q', `old${i}`, 5);
    pick(store, 'q', 'new');
    assert.equal(store.queries.q.new.count, 1);
    assert.equal(Object.keys(store.queries.q).length, F.MAX_PICKS_PER_QUERY);
    pick(store, 'q', 'new');
    assert.equal(store.queries.q.new.count, 2, 'and it can keep growing');
});

test('ignores empty queries and keys', () => {
    const store = F.emptyStore();
    pick(store, '   ', 'k');
    pick(store, 'q', null);
    assert.deepEqual(store.queries, {});
});

test('reorder lifts learned ids and keeps the rest in place', () => {
    const learned = new Map([['k:c', 1], ['k:e', 3]]);
    assert.deepEqual(F.reorder(['a', 'b', 'c', 'd', 'e'], id => `k:${id}`, learned), ['e', 'c', 'a', 'b', 'd']);
    assert.deepEqual(F.reorder(['a', 'b'], id => `k:${id}`, new Map()), ['a', 'b']);
    assert.deepEqual(F.reorder(['a', 'b'], () => null, learned), ['a', 'b']);
});

test('a broken or old file starts over', () => {
    assert.deepEqual(F.validStore(null), F.emptyStore());
    assert.deepEqual(F.validStore({version: 2, queries: {}}), F.emptyStore());
    assert.deepEqual(F.validStore([]), F.emptyStore());
    const good = pick(F.emptyStore(), 'a', 'b');
    assert.equal(F.validStore(JSON.parse(JSON.stringify(good))).queries.a.b.count, 1);
});
