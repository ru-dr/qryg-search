// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import {Mode, joinPath, modeQuery, validFileName} from './modes.js';

Gio._promisify(Gio.File.prototype, 'trash_async');
Gio._promisify(Gio.File.prototype, 'set_display_name_async');
Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

const MAX_APPS = 5;

function exists(path) {
    return GLib.file_test(path, GLib.FileTest.EXISTS);
}

// mv and cp handle folders and other file systems; -n and the check before keep anything from being replaced.
async function runTool(argv) {
    const proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDERR_PIPE);
    const [, stderr] = await proc.communicate_utf8_async(null, null);
    if (!proc.get_successful())
        throw new Error(stderr?.trim().split('\n').at(-1) || `${argv[0]} failed`);
}

function contentType(path) {
    try {
        return Gio.File.new_for_path(path).query_info('standard::content-type', Gio.FileQueryInfoFlags.NONE, null)
            .get_content_type();
    } catch {
        return null;
    }
}

// Moving, copying, renaming and trashing a file result, from "f > PATH".
export class FileActions {
    constructor(api) {
        this.api = api;
    }

    _done(message) {
        this.api.notify('QryG', message);
    }

    _failed(what, e) {
        this.api.log(`${what} failed:`, e.message);
        this.api.notify(`Could not ${what}`, e.message);
    }

    // Moves or copies into a folder typed in the bar.
    async _transfer(path, folder, move) {
        const what = move ? 'move the file' : 'copy the file';
        try {
            const dir = this.api.expandPath(String(folder ?? '').trim());
            if (!GLib.file_test(dir, GLib.FileTest.IS_DIR))
                throw new Error(`${this.api.tildify(dir)} is not a folder`);
            const target = joinPath(dir, GLib.path_get_basename(path));
            if (exists(target))
                throw new Error(`${this.api.tildify(target)} already exists`);
            await runTool(move ? ['mv', '-n', '--', path, `${dir}/`] : ['cp', '-rn', '--', path, `${dir}/`]);
            this._done(`${move ? 'Moved' : 'Copied'} ${GLib.path_get_basename(path)} to ${this.api.tildify(dir)}`);
        } catch (e) {
            this._failed(what, e);
        }
    }

    async _rename(path, name) {
        try {
            const clean = String(name ?? '').trim();
            if (!validFileName(clean))
                throw new Error(`"${clean}" cannot be a file name`);
            if (exists(joinPath(GLib.path_get_dirname(path), clean)))
                throw new Error(`${clean} already exists`);
            await Gio.File.new_for_path(path).set_display_name_async(clean, GLib.PRIORITY_DEFAULT, null);
            this._done(`Renamed ${GLib.path_get_basename(path)} to ${clean}`);
        } catch (e) {
            this._failed('rename the file', e);
        }
    }

    async _trash(path) {
        try {
            await Gio.File.new_for_path(path).trash_async(GLib.PRIORITY_DEFAULT, null);
            this._done(`Moved ${GLib.path_get_basename(path)} to the trash`);
        } catch (e) {
            this._failed('move the file to the trash', e);
        }
    }

    actionRows(path) {
        const name = GLib.path_get_basename(path);
        const where = this.api.tildify(GLib.path_get_dirname(path));
        const keyword = this.api.keyword;
        const rows = [];
        if (keyword) {
            rows.push({
                id: 'open-with', title: 'Open with…', subtitle: name, icon: 'system-run-symbolic', keepOpen: true,
                run: () => this.api.setQuery(modeQuery(keyword, Mode.OPEN_WITH, this.api.tildify(path))),
            });
        }
        rows.push(
            {
                id: 'move', title: 'Move to…', subtitle: `${name}, now in ${where}`, icon: 'folder-download-symbolic',
                arguments: [{name: 'folder', placeholder: 'Folder, like ~/Documents'}],
                run: ({folder}) => this._transfer(path, folder, true),
            },
            {
                id: 'copy', title: 'Copy to…', subtitle: name, icon: 'edit-copy-symbolic',
                arguments: [{name: 'folder', placeholder: 'Folder, like ~/Documents'}],
                run: ({folder}) => this._transfer(path, folder, false),
            },
            {
                id: 'rename', title: 'Rename…', subtitle: name, icon: 'document-edit-symbolic',
                arguments: [{name: 'name', placeholder: name}],
                run: values => this._rename(path, values.name),
            },
            {
                id: 'trash', title: 'Move to the trash', subtitle: name, icon: 'user-trash-symbolic',
                run: () => this._trash(path),
            },
        );
        return rows.map(row => ({...row, kind: 'File action'}));
    }

    openWithRows(path) {
        const type = contentType(path);
        if (!type)
            return [];
        const preferred = Gio.AppInfo.get_default_for_type(type, false);
        const apps = [preferred, ...Gio.AppInfo.get_recommended_for_type(type)]
            .filter((app, i, all) => app && all.findIndex(other => other?.get_id() === app.get_id()) === i)
            .slice(0, MAX_APPS);
        const file = Gio.File.new_for_path(path);
        return apps.map(app => ({
            id: `with:${app.get_id()}`,
            title: app.get_display_name(),
            subtitle: app === preferred ? `Opens ${GLib.path_get_basename(path)} by default` : `Open ${GLib.path_get_basename(path)}`,
            icon: app.get_icon() ? {gicon: app.get_icon()} : 'application-x-executable-symbolic',
            kind: 'Open with',
            run: () => app.launch([file], global.create_app_launch_context(0, -1)),
        }));
    }
}
