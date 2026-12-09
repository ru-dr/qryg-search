// SPDX-License-Identifier: GPL-3.0-or-later
import {matchWords} from '../../lib/plugins/text.js';
import {notesFile, readFile, writeFile} from './file.js';
import {appendLine, clean, noteLine, parseNotes, replaceLine} from './lines.js';

const FILE = notesFile('notes.md');

export default class NotesPlugin {
    constructor(api) {
        this.api = api;
    }

    _add(text) {
        writeFile(FILE, appendLine(readFile(FILE), noteLine(text, new Date())));
        this.api.notify('QryG', 'Note saved');
    }

    _remove(note) {
        const text = readFile(FILE);
        // Only a line that still holds this note is removed, in case the file was edited meanwhile.
        if (parseNotes(text).some(n => n.line === note.line && n.text === note.text))
            writeFile(FILE, replaceLine(text, note.line, null));
    }

    _row(note, score) {
        return {
            id: `${note.when}:${note.text}`,
            title: note.text,
            subtitle: note.when ? `Note · ${note.when}` : 'Note',
            icon: 'text-editor-symbolic',
            kind: 'Note',
            score,
            copy: note.text,
            activate: {copy: note.text},
            actions: [
                {id: 'delete', label: 'Delete the note', icon: 'user-trash-symbolic', run: () => this._remove(note)},
                {id: 'open', label: 'Open the notes file', icon: 'document-edit-symbolic', open: FILE},
            ],
            preview: {title: 'Note', kind: note.when, body: note.text},
        };
    }

    query({query}) {
        const notes = parseNotes(readFile(FILE));
        const typed = clean(query);
        const rows = notes
            .map(note => ({note, score: typed ? matchWords(note.text, typed) : 50}))
            .filter(({score}) => score !== null)
            .map(({note, score}) => this._row(note, typed ? score : undefined));
        if (typed) {
            rows.unshift({
                id: 'add', title: `Add a note: ${typed}`, subtitle: 'Saved in notes.md', icon: 'list-add-symbolic',
                score: 100, run: () => this._add(typed),
            });
        } else if (rows.length === 0) {
            rows.push({id: 'empty', title: 'No notes yet', subtitle: 'Type a note after the prefix', icon: 'text-editor-symbolic'});
        }
        return rows;
    }
}
