// SPDX-License-Identifier: GPL-3.0-or-later
import GLib from 'gi://GLib';

export const NOTES_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), 'qryg-search', 'notes']);

export function notesFile(name) {
    return GLib.build_filenamev([NOTES_DIR, name]);
}

export function readFile(path) {
    try {
        return new TextDecoder().decode(GLib.file_get_contents(path)[1]);
    } catch {
        return '';
    }
}

export function writeFile(path, text) {
    GLib.mkdir_with_parents(NOTES_DIR, 0o700);
    GLib.file_set_contents(path, text);
}
