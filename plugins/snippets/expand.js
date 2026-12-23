// SPDX-License-Identifier: GPL-3.0-or-later
// No GLib, so node can test it.

export const PLACEHOLDERS = [
    ['{date}', 'Today, like 2026-12-08'],
    ['{time}', 'The time, like 14:05'],
    ['{datetime}', 'Both, like 2026-12-08 14:05'],
    ['{clipboard}', 'What is on the clipboard'],
    ['{cursor}', 'Where the cursor ends up after pasting'],
];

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

// `back` is how many times to press Left after pasting to reach {cursor}. Only the first {cursor} counts.
export function expand(text, {now = new Date(), clipboard = ''} = {}) {
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const values = {date, time, datetime: `${date} ${time}`, clipboard, cursor: ''};
    // Each part is filled on its own, so a "{cursor}" inside the clipboard text stays as it is.
    const fill = part => part.replace(/\{(date|time|datetime|clipboard|cursor)\}/g, (_match, name) => values[name]);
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
