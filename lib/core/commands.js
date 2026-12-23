// SPDX-License-Identifier: GPL-3.0-or-later
// Aliases and command shortcuts, stored as "name|target" and "accelerator|target" in the aliases and
// command-hotkeys settings. No GNOME imports, so node can test it. cli/qryg_search/commands.py checks the same
// rules: keep them in step.

// app:org.gnome.Terminal.desktop opens an app, bookmark:docs opens a bookmark, query:clip fills the bar, and
// run:wm left runs the first result of that prefix search.
export const TargetKind = Object.freeze({APP: 'app', BOOKMARK: 'bookmark', QUERY: 'query', RUN: 'run'});

const KINDS = Object.values(TargetKind);
const ALIAS_NAME = /^[\p{L}\p{N}._+-]{1,24}$/u;
const MAX_TARGET = 300;

export function parseTarget(text) {
    if (typeof text !== 'string')
        return null;
    const colon = text.indexOf(':');
    if (colon <= 0)
        return null;
    const kind = text.slice(0, colon).trim().toLowerCase();
    // A query keeps its spaces: "query:clip " opens the clipboard prefix ready for a search.
    const raw = text.slice(colon + 1);
    const value = kind === TargetKind.QUERY ? raw.trimStart() : raw.trim();
    if (!KINDS.includes(kind) || !value.trim() || value.length > MAX_TARGET || value.includes('|'))
        return null;
    return {kind, value};
}

export function formatTarget(target) {
    return `${target.kind}:${target.value}`;
}

export function describeTarget(target) {
    switch (target.kind) {
    case TargetKind.APP:
        return `Open ${target.value.replace(/\.desktop$/, '')}`;
    case TargetKind.BOOKMARK:
        return `Open the bookmark "${target.value}"`;
    case TargetKind.QUERY:
        return `Search "${target.value.trim()}"`;
    default:
        return `Run "${target.value}"`;
    }
}

export function validAliasName(name) {
    return typeof name === 'string' && ALIAS_NAME.test(name);
}

function splitEntry(entry) {
    if (typeof entry !== 'string')
        return null;
    const bar = entry.indexOf('|');
    if (bar <= 0)
        return null;
    const target = parseTarget(entry.slice(bar + 1));
    return target ? {key: entry.slice(0, bar).trim(), target} : null;
}

// Invalid entries are skipped; a later entry for the same name replaces an earlier one.
export function parseAliases(entries) {
    const found = new Map();
    for (const entry of entries ?? []) {
        const parsed = splitEntry(entry);
        if (parsed && validAliasName(parsed.key))
            found.set(parsed.key.toLowerCase(), {name: parsed.key, target: parsed.target});
    }
    return [...found.values()];
}

export function findAlias(aliases, text) {
    const typed = String(text ?? '').trim().toLowerCase();
    return typed ? aliases.find(a => a.name.toLowerCase() === typed) ?? null : null;
}

export function aliasEntry(name, target) {
    return `${name}|${formatTarget(target)}`;
}

// Returns the new list of entries, with any old alias of that name replaced.
export function withAlias(entries, name, target) {
    const lower = name.toLowerCase();
    const kept = (entries ?? []).filter(entry => splitEntry(entry)?.key.toLowerCase() !== lower);
    return [...kept, aliasEntry(name, target)];
}

export function withoutAlias(entries, name) {
    const lower = name.toLowerCase();
    return (entries ?? []).filter(entry => splitEntry(entry)?.key.toLowerCase() !== lower);
}

// An accelerator needs Super, Ctrl or Alt, as in "<Super><Alt>c".
export function validAccelerator(accelerator) {
    return typeof accelerator === 'string' && /^(<[A-Za-z0-9_]+>)+[^<>|\s]+$/.test(accelerator) &&
        /<(Super|Control|Primary|Ctrl|Alt|Mod4)>/i.test(accelerator);
}

export function parseHotkeys(entries) {
    const found = new Map();
    for (const entry of entries ?? []) {
        const parsed = splitEntry(entry);
        if (parsed && validAccelerator(parsed.key))
            found.set(parsed.key, {accelerator: parsed.key, target: parsed.target});
    }
    return [...found.values()];
}

export function hotkeyEntry(accelerator, target) {
    return `${accelerator}|${formatTarget(target)}`;
}

// "alias tm = app:org.gnome.Terminal.desktop" in the bar. Returns {name, target}, {name} when only a name is
// typed, or null.
export function parseAliasCommand(text) {
    const q = String(text ?? '').trim();
    if (!q)
        return null;
    const eq = q.indexOf('=');
    if (eq < 0)
        return {name: q, target: null};
    return {name: q.slice(0, eq).trim(), target: parseTarget(q.slice(eq + 1).trim())};
}
