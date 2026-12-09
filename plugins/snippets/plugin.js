// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import {PREVIEW_CODE_CHARS, matchWords, truncate} from '../../lib/plugins/text.js';
import {PLACEHOLDERS, expand, inputs, isSnippetFile, nameFromFile, parseAdd, usesClipboard, validName} from './expand.js';

const DIR = GLib.build_filenamev([GLib.get_user_config_dir(), 'qryg-search', 'snippets']);
const ICON = 'insert-text-symbolic';
const MAX_FILES = 500;
const MAX_BYTES = 64 * 1024;
const MAX_SUBTITLE_CHARS = 80;

// St is only loaded when a snippet needs the clipboard, so `qryg plugin test` can run this outside GNOME Shell.
async function readClipboard() {
    const {default: St} = await import('gi://St');
    return new Promise(resolve => {
        St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_clipboard, text) => resolve(text ?? ''));
    });
}

function loadSnippets() {
    const snippets = [];
    let children;
    try {
        children = Gio.File.new_for_path(DIR).enumerate_children('standard::name,standard::size,standard::type',
            Gio.FileQueryInfoFlags.NONE, null);
    } catch (e) {
        if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            console.debug('qryg-search snippets: could not list the folder:', e.message);
        return snippets;
    }
    for (let info; (info = children.next_file(null)) && snippets.length < MAX_FILES;) {
        const file = info.get_name();
        if (info.get_file_type() !== Gio.FileType.REGULAR || !isSnippetFile(file) || info.get_size() > MAX_BYTES)
            continue;
        const path = GLib.build_filenamev([DIR, file]);
        try {
            const [, bytes] = GLib.file_get_contents(path);
            snippets.push({name: nameFromFile(file), path, text: new TextDecoder().decode(bytes).replace(/\r?\n$/, '')});
        } catch (e) {
            console.debug(`qryg-search snippets: could not read ${file}:`, e.message);
        }
    }
    children.close(null);
    return snippets.sort((a, b) => a.name.localeCompare(b.name));
}

export default class SnippetsPlugin {
    constructor(api) {
        this.api = api;
    }

    async _fill(text, answers = {}) {
        return expand(text, {now: new Date(), clipboard: usesClipboard(text) ? await readClipboard() : '', answers});
    }

    // Read pasteWanted before awaiting the clipboard, while QryG still knows whether Shift was held.
    _insert(text, answers) {
        const paste = this.api.pasteWanted();
        this._fill(text, answers).then(filled => {
            if (paste)
                this.api.paste(filled.text, {back: filled.back});
            else
                this.api.copy(filled.text);
        }).catch(e => this.api.log('could not insert the snippet:', e.message ?? e));
    }

    _row(snippet, score) {
        const firstLine = snippet.text.split('\n').find(line => line.trim()) ?? '';
        return {
            id: snippet.name,
            title: snippet.name,
            subtitle: truncate(firstLine, MAX_SUBTITLE_CHARS) || '(empty)',
            icon: ICON,
            kind: 'Snippet',
            score,
            arguments: inputs(snippet.text),
            run: answers => this._insert(snippet.text, answers),
            actions: [
                {
                    id: 'copy', label: 'Copy', icon: 'edit-copy-symbolic',
                    run: () => this._fill(snippet.text).then(filled => this.api.copy(filled.text))
                        .catch(e => this.api.log('could not copy the snippet:', e.message ?? e)),
                },
                {id: 'edit', label: 'Edit', icon: 'document-edit-symbolic', open: snippet.path},
            ],
            preview: {
                kind: 'Snippet',
                title: snippet.name,
                code: truncate(snippet.text, PREVIEW_CODE_CHARS),
                details: [['File', this.api.tildify(snippet.path)]],
            },
        };
    }

    _addRow(input) {
        const parsed = parseAdd(input);
        if (!parsed) {
            return [{
                id: 'add-help', title: 'Add a snippet', icon: 'list-add-symbolic',
                subtitle: 'Type a name, then the text. \\n starts a new line',
                preview: {kind: 'Placeholders', details: PLACEHOLDERS},
            }];
        }
        if (!validName(parsed.name)) {
            return [{
                id: 'add-bad-name', title: `"${parsed.name}" cannot be a snippet name`, icon: 'dialog-warning-symbolic',
                subtitle: 'Use letters, digits, spaces, dots, dashes and underscores',
            }];
        }
        const path = GLib.build_filenamev([DIR, `${parsed.name}.txt`]);
        const exists = GLib.file_test(path, GLib.FileTest.EXISTS);
        return [{
            id: 'add',
            title: `${exists ? 'Replace' : 'Add'} "${parsed.name}"`,
            subtitle: truncate(parsed.text.replace(/\n/g, ' ⏎ '), MAX_SUBTITLE_CHARS),
            icon: 'list-add-symbolic',
            run: () => {
                GLib.mkdir_with_parents(DIR, 0o700);
                GLib.file_set_contents(path, `${parsed.text}\n`);
                this.api.notify('QryG', `Saved the snippet "${parsed.name}". Type ;${parsed.name} to use it`);
            },
            preview: {kind: exists ? 'Replace snippet' : 'New snippet', title: parsed.name, code: parsed.text,
                details: [['File', this.api.tildify(path)]]},
        }];
    }

    _folderRow() {
        return {
            id: 'folder',
            title: 'Open the snippets folder',
            subtitle: 'One .txt or .md file per snippet, named after it',
            icon: 'folder-open-symbolic',
            run: () => {
                GLib.mkdir_with_parents(DIR, 0o700);
                this.api.open(DIR);
            },
            preview: {kind: 'Placeholders', body: 'Snippets can use these placeholders:', details: PLACEHOLDERS},
        };
    }

    query({query, forced}) {
        if (!forced)
            return [];
        if (query.startsWith('+'))
            return this._addRow(query.slice(1));
        const rows = [];
        for (const snippet of loadSnippets()) {
            const score = query ? matchWords([snippet.name, snippet.text], query) : null;
            if (query && score === null)
                continue;
            rows.push(this._row(snippet, score ?? undefined));
        }
        if (!query)
            rows.push(this._folderRow());
        return rows;
    }
}
