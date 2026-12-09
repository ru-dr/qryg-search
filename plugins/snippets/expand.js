// SPDX-License-Identifier: GPL-3.0-or-later
// No GLib, so node can test it.

export const PLACEHOLDERS = [
    ['{date}', 'Today, like 2026-12-08'],
    ['{time}', 'The time, like 14:05'],
    ['{datetime}', 'Both, like 2026-12-08 14:05'],
    ['{clipboard}', 'What is on the clipboard'],
    ['{cursor}', 'Where the cursor ends up after pasting'],
    ['{input:Name}', 'Asks for a value in the bar before pasting'],
];

const INPUT = /\{input:([^{}]{1,24})\}/g;
const MAX_INPUTS = 3;

const NAME = /^[\w][\w .-]{0,63}$/u;
const pad = n => String(n).padStart(2, '0');

export function usesClipboard(text) {
    return text.includes('{clipboard}');
}

function characters(text) {
    if (typeof Intl.Segmenter === 'function')
        return [...new Intl.Segmenter().segment(text)].length;
    return [...text].length;
}

// The names of {input:Name} placeholders, in order and without repeats.
export function inputs(text) {
    const names = [];
    for (const m of text.matchAll(INPUT)) {
        const name = m[1].trim();
        if (name && !names.includes(name))
            names.push(name);
    }
    return names.slice(0, MAX_INPUTS);
}

// `back` is how many times to press Left after pasting to reach {cursor}. Only the first {cursor} counts.
// `answers` holds what was typed for each {input:Name}.
export function expand(text, {now = new Date(), clipboard = '', answers = {}} = {}) {
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const values = {date, time, datetime: `${date} ${time}`, clipboard, cursor: ''};
    // Each part is filled on its own, so a "{cursor}" inside the clipboard text stays as it is.
    // One pass, so typed answers and the clipboard are pasted as they are, never filled in themselves.
    const fill = part => part.replace(/\{input:([^{}]{1,24})\}|\{(date|time|datetime|clipboard|cursor)\}/g,
        (match, input, name) => {
            if (name)
                return values[name];
            return Object.hasOwn(answers, input.trim()) ? String(answers[input.trim()]) : match;
        });
    const at = text.indexOf('{cursor}');
    if (at < 0)
        return {text: fill(text), back: 0};
    const after = fill(text.slice(at + '{cursor}'.length));
    return {text: fill(text.slice(0, at)) + after, back: characters(after)};
}

export function validName(name) {
    return NAME.test(name) && !name.endsWith('.') && !name.endsWith(' ');
}

// ";+ sig Best wishes, Ada" → {name: 'sig', text: 'Best wishes, Ada'}. A literal "\n" in the text becomes a new line.
export function parseAdd(input) {
    const match = input.trim().match(/^(\S+)\s+([\s\S]+)$/);
    if (!match)
        return null;
    return {name: match[1], text: match[2].replace(/\\n/g, '\n')};
}

export function nameFromFile(file) {
    return file.replace(/\.(txt|md)$/i, '');
}

export function isSnippetFile(file) {
    return /\.(txt|md)$/i.test(file) && !file.startsWith('.');
}
