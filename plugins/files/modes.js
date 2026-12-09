// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.

// "> ~/a.pdf" lists what can be done with a file, and ">with ~/a.pdf" the apps that open it.
export const Mode = Object.freeze({ACTIONS: 'actions', OPEN_WITH: 'with'});

export function parseMode(query) {
    const m = /^>(with)?\s+(\S.*)$/.exec(String(query ?? '').trim());
    return m ? {mode: m[1] ? Mode.OPEN_WITH : Mode.ACTIONS, path: m[2].trim()} : null;
}

export function modeQuery(keyword, mode, path) {
    return `${keyword} >${mode === Mode.OPEN_WITH ? 'with' : ''} ${path}`;
}

// A file name typed for Rename: no slashes, not "." or "..", and not empty.
export function validFileName(name) {
    const n = String(name ?? '').trim();
    return n !== '' && n !== '.' && n !== '..' && !n.includes('/') && !n.includes('\0') && n.length <= 255;
}

export function joinPath(dir, name) {
    return `${dir.replace(/\/+$/, '')}/${name}`;
}
