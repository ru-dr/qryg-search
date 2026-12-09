// SPDX-License-Identifier: GPL-3.0-or-later
// Learned ranking: what was picked for which query, and how often and how recently. No GLib, so node can test it.

export const MAX_QUERIES = 300;
export const MAX_PICKS_PER_QUERY = 8;
const MAX_QUERY_CHARS = 40;
// Below this a pick is too old or too loosely related to move anything.
export const MIN_BOOST = 0.5;

const DAY = 24 * 60 * 60;
const AGE_WEIGHTS = [[4 * DAY, 1], [14 * DAY, 0.7], [31 * DAY, 0.5], [90 * DAY, 0.3]];
const OLD_WEIGHT = 0.1;
// Typing less than last time ("t" after picking with "te") is a closer match than typing more.
const SHORTER_QUERY = 0.7;
const LONGER_QUERY = 0.5;

export function emptyStore() {
    return {version: 1, queries: {}};
}

export function validStore(data) {
    if (!data || typeof data !== 'object' || data.version !== 1 || !data.queries || typeof data.queries !== 'object')
        return emptyStore();
    return data;
}

export function normalizeQuery(text) {
    return String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_CHARS);
}

function ageWeight(ageSeconds) {
    return AGE_WEIGHTS.find(([limit]) => ageSeconds < limit)?.[1] ?? OLD_WEIGHT;
}

function pickScore({count, last}, now) {
    return count * ageWeight(Math.max(0, now - last));
}

export function record(store, query, key, now) {
    const q = normalizeQuery(query);
    if (!q || !key)
        return store;
    const picks = store.queries[q] ?? {};
    const pick = picks[key] ?? {count: 0, last: now};
    picks[key] = {count: pick.count + 1, last: now};
    store.queries[q] = picks;
    prune(store, now, {query: q, key});
    return store;
}

// The weakest picks go first. `keep` is the pick just made, which always stays, or nothing new could get in.
export function prune(store, now, keep = {}) {
    const rank = (score, isKept) => (a, b) => Number(isKept(b)) - Number(isKept(a)) || score(b) - score(a);
    for (const [q, picks] of Object.entries(store.queries)) {
        const keys = Object.keys(picks);
        if (keys.length > MAX_PICKS_PER_QUERY) {
            keys.sort(rank(key => pickScore(picks[key], now), key => q === keep.query && key === keep.key))
                .slice(MAX_PICKS_PER_QUERY)
                .forEach(key => delete picks[key]);
        }
        if (Object.keys(picks).length === 0)
            delete store.queries[q];
    }
    const queries = Object.keys(store.queries);
    if (queries.length <= MAX_QUERIES)
        return store;
    const best = q => Math.max(...Object.values(store.queries[q]).map(pick => pickScore(pick, now)));
    queries.sort(rank(best, q => q === keep.query)).slice(MAX_QUERIES).forEach(q => delete store.queries[q]);
    return store;
}

// Every key picked for this query or a related one, with its boost. Boosts below MIN_BOOST are left out.
export function boosts(store, query, now) {
    const q = normalizeQuery(query);
    const result = new Map();
    if (!q)
        return result;
    for (const [stored, picks] of Object.entries(store.queries)) {
        let factor = 0;
        if (stored === q)
            factor = 1;
        else if (stored.startsWith(q))
            factor = SHORTER_QUERY;
        else if (q.startsWith(stored))
            factor = LONGER_QUERY;
        if (!factor)
            continue;
        for (const [key, pick] of Object.entries(picks))
            result.set(key, (result.get(key) ?? 0) + factor * pickScore(pick, now));
    }
    for (const [key, boost] of result) {
        if (boost < MIN_BOOST)
            result.delete(key);
    }
    return result;
}

// Learned ids move to the front, the most learned first. The rest keep their order.
export function reorder(ids, keyOf, learned) {
    if (learned.size === 0)
        return ids;
    const boostOf = id => learned.get(keyOf(id)) ?? 0;
    const lifted = ids.filter(id => boostOf(id) > 0);
    if (lifted.length === 0)
        return ids;
    lifted.sort((a, b) => boostOf(b) - boostOf(a));
    return [...lifted, ...ids.filter(id => boostOf(id) === 0)];
}
