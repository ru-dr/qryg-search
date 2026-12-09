// SPDX-License-Identifier: GPL-3.0-or-later
// Results that ask for input: a bookmark like https://github.com/{repo}, or a plugin result with `arguments`.
// No GNOME imports, so node can test it.

export const MAX_ARGUMENTS = 3;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,23}$/u;
const PLACEHOLDER = /\{([^{}:]{1,24})\}/g;

export function validName(name) {
    return typeof name === 'string' && NAME.test(name.trim());
}

// The {name} placeholders of a text, in order and without repeats. {cursor}-like names that a plugin fills by
// itself can be left out with `reserved`.
export function placeholders(text, reserved = []) {
    const names = [];
    for (const m of String(text ?? '').matchAll(PLACEHOLDER)) {
        const name = m[1].trim();
        if (validName(name) && !reserved.includes(name.toLowerCase()) && !names.includes(name))
            names.push(name);
    }
    return names.slice(0, MAX_ARGUMENTS);
}

// A result's `arguments`: names, or {name, placeholder, optional} objects. Bad entries are dropped.
export function normalizeArguments(list) {
    if (!Array.isArray(list))
        return [];
    const found = [];
    for (const entry of list) {
        const arg = typeof entry === 'string' ? {name: entry} : entry;
        if (!arg || !validName(arg.name) || found.some(a => a.name === arg.name.trim()))
            continue;
        found.push({
            name: arg.name.trim(),
            placeholder: typeof arg.placeholder === 'string' && arg.placeholder ? arg.placeholder : arg.name.trim(),
            optional: arg.optional === true,
        });
    }
    return found.slice(0, MAX_ARGUMENTS);
}

// The names of required arguments that are still empty.
export function missing(args, values) {
    return args.filter(a => !a.optional && !String(values?.[a.name] ?? '').trim()).map(a => a.name);
}

export function shellQuote(text) {
    return `'${String(text).replace(/'/g, "'\\''")}'`;
}

// `encode(value, offset, text)` gets where the placeholder is, for URLs that encode the path and query apart.
export function fillTemplate(text, values, encode = v => v) {
    const source = String(text);
    return source.replace(PLACEHOLDER, (whole, name, offset) => {
        const key = name.trim();
        return Object.hasOwn(values ?? {}, key) ? encode(String(values[key]), offset, source) : whole;
    });
}

// In the query or fragment of a URL a value is encoded whole; in the path its slashes are kept, so
// github.com/{repo} takes "gnome/gnome-shell".
function encodeUrlPart(value, offset, url) {
    const query = url.search(/[?#]/);
    if (query >= 0 && offset > query)
        return encodeURIComponent(value);
    return value.split('/').map(encodeURIComponent).join('/');
}

// Fills the effects of a result: values go into a URL encoded, into a shell command quoted, and anywhere else
// as typed. Each `exec` element gets the value as is, as it is never parsed by a shell.
export function fillEffects(effects, values) {
    if (!effects || typeof effects !== 'object')
        return effects;
    const out = {...effects};
    if (typeof out.open === 'string')
        out.open = fillTemplate(out.open, values, /^[a-z][a-z0-9+.-]*:\/\//i.test(out.open) ? encodeUrlPart : v => v);
    if (typeof out.terminal === 'string')
        out.terminal = fillTemplate(out.terminal, values, shellQuote);
    if (Array.isArray(out.exec))
        out.exec = out.exec.map(arg => fillTemplate(arg, values));
    for (const key of ['copy', 'paste', 'notify']) {
        if (typeof out[key] === 'string')
            out[key] = fillTemplate(out[key], values);
    }
    return out;
}
