// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {PREVIEW_CODE_CHARS, matchWords, relativeTime, truncate} from '../../lib/plugins/text.js';
import {COPYOUS_URL, COPYOUS_UUID, ISSUES_URL, Problem, canCopyEntries, readHistory} from './copyous.js';

const MAX_RESULTS = 20;
const MAX_TITLE_CHARS = 90;
const TYPE_ICONS = {
    Text: 'edit-paste-symbolic', Code: 'text-x-script-symbolic', Image: 'image-x-generic-symbolic',
    File: 'text-x-generic-symbolic', Files: 'folder-symbolic', Link: 'web-browser-symbolic',
    Character: 'insert-text-symbolic', Color: 'color-select-symbolic',
};

function copyous() {
    return Main.extensionManager.lookup(COPYOUS_UUID) ?? null;
}

function copiedWhen(datetime) {
    return datetime ? relativeTime(Math.min(0, datetime.difference(GLib.DateTime.new_now_utc()) / 1e6)) : '';
}

export default class ClipboardPlugin {
    constructor(api) {
        this.api = api;
    }

    available() {
        return readHistory(copyous()).problem === null;
    }

    _problemRow(problem) {
        switch (problem) {
        case Problem.MISSING:
            return {
                id: 'install', title: 'Install Copyous for clipboard history', icon: 'edit-paste-symbolic',
                subtitle: 'QryG searches the history that the Copyous extension keeps',
                activate: {open: COPYOUS_URL},
            };
        case Problem.OFF:
            return {
                id: 'enable', title: 'Turn on Copyous for clipboard history', icon: 'edit-paste-symbolic',
                subtitle: 'Copyous is installed but turned off',
                run: () => Main.extensionManager.enableExtension(COPYOUS_UUID),
            };
        default:
            return {
                id: 'changed', title: 'Copyous changed, update QryG', icon: 'dialog-warning-symbolic',
                subtitle: 'This version of QryG cannot read the history of this Copyous version. Enter reports it',
                activate: {open: ISSUES_URL},
            };
        }
    }

    // Copyous copies images and files too; without its copy method, only the text is copied.
    _copy(state, entry, paste) {
        const copied = canCopyEntries(state)
            ? state.clipboardManager.copyEntry(entry)
            : Promise.resolve(this.api.copy(entry.content));
        copied.then(() => paste && this.api.paste()).catch(err => this.api.log(err.message));
    }

    query({query, forced}) {
        const extension = copyous();
        const {entries, problem} = readHistory(extension);
        if (problem)
            return forced ? [this._problemRow(problem)] : [];
        const state = extension.stateObj;
        return entries
            .map(e => ({e, score: matchWords([e.title ?? '', e.content], query)}))
            .filter(({score}) => score !== null)
            .sort((a, b) => (b.e.datetime?.to_unix?.() ?? 0) - (a.e.datetime?.to_unix?.() ?? 0))
            .slice(0, MAX_RESULTS)
            .map(({e, score}) => {
                const text = (e.title || e.content || '').replace(/\s+/g, ' ').trim();
                const when = copiedWhen(e.datetime);
                return {
                    id: String(e.id),
                    title: truncate(text, MAX_TITLE_CHARS) || '(empty)',
                    subtitle: [e.type, when].filter(Boolean).join(' · '),
                    icon: TYPE_ICONS[e.type] ?? 'edit-paste-symbolic',
                    kind: e.type ?? 'Clipboard',
                    score: query ? score : undefined,
                    copy: e.content ?? '',
                    run: () => this._copy(state, e, this.api.pasteWanted()),
                    preview: {kind: e.type ?? 'Clipboard', code: truncate(e.content ?? '', PREVIEW_CODE_CHARS), details: [['Copied', when]]},
                };
            });
    }
}
