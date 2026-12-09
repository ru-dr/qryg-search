// SPDX-License-Identifier: GPL-3.0-or-later
import Shell from 'gi://Shell';
import * as Bookmarks from '../core/bookmarks.js';
import {TargetKind} from '../core/commands.js';
import {placeholders} from '../plugins/arguments.js';
import * as Host from '../plugins/host.js';

// Runs what an alias or a command shortcut points at.
export class TargetRunner {
    // `search(text)` opens QryG with that text; `runQuery(text)` runs the first result of a prefix search.
    constructor({gsettings, search, runQuery}) {
        this._gsettings = gsettings;
        this._search = search;
        this._runQuery = runQuery;
    }

    async run(target) {
        try {
            await this._run(target);
        } catch (e) {
            Host.notify('QryG', e.message ?? String(e));
        }
    }

    _run({kind, value}) {
        switch (kind) {
        case TargetKind.APP: {
            const app = Shell.AppSystem.get_default().lookup_app(value);
            if (!app)
                throw new Error(`${value} is not installed`);
            app.activate();
            return null;
        }
        case TargetKind.BOOKMARK: {
            const bookmark = Bookmarks.byName(value);
            if (!bookmark)
                throw new Error(`There is no bookmark named "${value}"`);
            // One that asks for values is opened in QryG, where Tab shows its fields.
            if (placeholders(bookmark.target).length > 0) {
                this._search(value);
                return null;
            }
            Host.applyEffects(this._gsettings, Bookmarks.bookmarkEffects(bookmark), null);
            return null;
        }
        case TargetKind.QUERY:
            this._search(/\s$/.test(value) ? value : `${value} `);
            return null;
        case TargetKind.RUN:
            return this._runQuery(value);
        default:
            throw new Error(`Unknown target ${kind}`);
        }
    }
}
