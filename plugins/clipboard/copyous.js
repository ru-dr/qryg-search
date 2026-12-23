// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.

export const COPYOUS_UUID = 'copyous@boerdereinar.dev';
export const COPYOUS_URL = 'https://github.com/boerdereinar/copyous';
export const ISSUES_URL = 'https://github.com/ru-dr/qryg-search/issues';

export const Problem = Object.freeze({MISSING: 'missing', OFF: 'off', CHANGED: 'changed'});

function isEntry(entry) {
    return Boolean(entry) && typeof entry === 'object' && typeof entry.content === 'string' &&
        (entry.type === undefined || typeof entry.type === 'string');
}

// Copyous has no public way to list its history, so this reads its private entry map, and says when the map is
// not there or holds something else, instead of showing an empty list. `extension` is what GNOME's extension
// manager has for Copyous, or null.
export function readHistory(extension) {
    if (!extension)
        return {entries: [], problem: Problem.MISSING};
    const state = extension.stateObj;
    if (!state)
        return {entries: [], problem: Problem.OFF};
    const map = state.entryTracker?._entries;
    if (!map || typeof map.values !== 'function')
        return {entries: [], problem: Problem.CHANGED};
    const all = [...map.values()];
    const entries = all.filter(isEntry);
    if (all.length > 0 && entries.length === 0)
        return {entries: [], problem: Problem.CHANGED};
    return {entries, problem: null};
}

export function canCopyEntries(state) {
    return typeof state?.clipboardManager?.copyEntry === 'function';
}
