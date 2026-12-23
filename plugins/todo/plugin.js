// SPDX-License-Identifier: GPL-3.0-or-later
import {matchWords} from '../../lib/plugins/text.js';
import {notesFile, readFile, writeFile} from '../notes/file.js';
import {appendLine, clean, parseTodos, replaceLine, todoLine} from '../notes/lines.js';

const FILE = notesFile('todo.md');

export default class TodoPlugin {
    constructor(api) {
        this.api = api;
    }

    // Only a line that still holds this to-do is changed, in case the file was edited meanwhile.
    _change(todo, replacement) {
        const text = readFile(FILE);
        if (parseTodos(text).some(t => t.line === todo.line && t.text === todo.text && t.done === todo.done))
            writeFile(FILE, replaceLine(text, todo.line, replacement));
    }

    _clearDone() {
        const text = readFile(FILE);
        const done = new Set(parseTodos(text).filter(t => t.done).map(t => t.line));
        writeFile(FILE, text.split('\n').filter((_line, i) => !done.has(i)).join('\n'));
    }

    _row(todo, score) {
        return {
            id: `${todo.line}:${todo.text}`,
            title: todo.text,
            subtitle: todo.done ? 'Done · Enter opens it again' : 'To do · Enter ticks it off',
            icon: todo.done ? 'checkbox-checked-symbolic' : 'checkbox-symbolic',
            kind: 'To-do',
            score,
            copy: todo.text,
            run: () => this._change(todo, todoLine(todo.text, !todo.done)),
            actions: [
                {id: 'delete', label: 'Delete the to-do', icon: 'user-trash-symbolic', run: () => this._change(todo, null)},
                {id: 'open', label: 'Open the to-do file', icon: 'document-edit-symbolic', open: FILE},
            ],
        };
    }

    query({query}) {
        const todos = parseTodos(readFile(FILE)).sort((a, b) => Number(a.done) - Number(b.done) || a.line - b.line);
        const typed = clean(query);
        const rows = todos
            .map(todo => ({todo, score: typed ? matchWords(todo.text, typed) : null}))
            .filter(({score}) => !typed || score !== null)
            .map(({todo, score}) => this._row(todo, score ?? undefined));
        if (typed) {
            rows.unshift({
                id: 'add', title: `Add a to-do: ${typed}`, subtitle: 'Saved in todo.md', icon: 'list-add-symbolic',
                score: 100, run: () => {
                    writeFile(FILE, appendLine(readFile(FILE), todoLine(typed)));
                    this.api.notify('QryG', 'To-do added');
                },
            });
        } else if (todos.some(t => t.done)) {
            rows.push({id: 'clear', title: 'Clear the done to-dos', icon: 'edit-clear-all-symbolic', run: () => this._clearDone()});
        } else if (todos.length === 0) {
            rows.push({id: 'empty', title: 'Nothing to do', subtitle: 'Type a to-do after the prefix', icon: 'checkbox-checked-symbolic'});
        }
        return rows;
    }
}
