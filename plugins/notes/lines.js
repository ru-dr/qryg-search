// SPDX-License-Identifier: GPL-3.0-or-later
// The notes and to-do files are plain Markdown lists, so they read well in any editor. No GNOME imports, so node
// can test it.

const NOTE = /^- (?:(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) · )?(.*)$/;
const TODO = /^- \[( |x|X)\] (.*)$/;

export function stamp(date) {
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// One line per entry: new lines in what was typed become spaces.
export function clean(text) {
    return String(text ?? '').replace(/\s+/g, ' ').trim();
}

// Notes newest first, each with the line it came from so it can be removed.
export function parseNotes(text) {
    const notes = [];
    String(text ?? '').split('\n').forEach((line, index) => {
        const m = NOTE.exec(line);
        if (m && m[2].trim())
            notes.push({line: index, when: m[1] ?? '', text: m[2].trim()});
    });
    return notes.reverse();
}

export function noteLine(text, date) {
    return `- ${stamp(date)} · ${clean(text)}`;
}

export function parseTodos(text) {
    const todos = [];
    String(text ?? '').split('\n').forEach((line, index) => {
        const m = TODO.exec(line);
        if (m && m[2].trim())
            todos.push({line: index, done: m[1] !== ' ', text: m[2].trim()});
    });
    return todos;
}

export function todoLine(text, done = false) {
    return `- [${done ? 'x' : ' '}] ${clean(text)}`;
}

// The file text with line `index` replaced, or removed when `replacement` is null.
export function replaceLine(text, index, replacement) {
    const lines = String(text ?? '').split('\n');
    if (index < 0 || index >= lines.length)
        return text;
    if (replacement === null)
        lines.splice(index, 1);
    else
        lines[index] = replacement;
    return lines.join('\n');
}

export function appendLine(text, line) {
    const body = String(text ?? '');
    return `${body}${body && !body.endsWith('\n') ? '\n' : ''}${line}\n`;
}
