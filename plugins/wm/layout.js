// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.

const ALMOST = 0.9;
const CENTER = 0.6;

// `rect(area)` gives the frame within the monitor's work area; other actions are done by plugin.js.
export const ACTIONS = [
    {id: 'left', title: 'Left half', words: ['left', 'left half', 'snap left'], rect: a => part(a, 0, 0, 1 / 2, 1)},
    {id: 'right', title: 'Right half', words: ['right', 'right half', 'snap right'], rect: a => part(a, 1 / 2, 0, 1 / 2, 1)},
    {id: 'top', title: 'Top half', words: ['top', 'top half', 'up'], rect: a => part(a, 0, 0, 1, 1 / 2)},
    {id: 'bottom', title: 'Bottom half', words: ['bottom', 'bottom half', 'down'], rect: a => part(a, 0, 1 / 2, 1, 1 / 2)},
    {id: 'top-left', title: 'Top left quarter', words: ['top left', 'quarter'], rect: a => part(a, 0, 0, 1 / 2, 1 / 2)},
    {id: 'top-right', title: 'Top right quarter', words: ['top right', 'quarter'], rect: a => part(a, 1 / 2, 0, 1 / 2, 1 / 2)},
    {id: 'bottom-left', title: 'Bottom left quarter', words: ['bottom left', 'quarter'], rect: a => part(a, 0, 1 / 2, 1 / 2, 1 / 2)},
    {id: 'bottom-right', title: 'Bottom right quarter', words: ['bottom right', 'quarter'], rect: a => part(a, 1 / 2, 1 / 2, 1 / 2, 1 / 2)},
    {id: 'left-third', title: 'Left third', words: ['left third', 'third'], rect: a => part(a, 0, 0, 1 / 3, 1)},
    {id: 'center-third', title: 'Center third', words: ['center third', 'middle third', 'third'], rect: a => part(a, 1 / 3, 0, 1 / 3, 1)},
    {id: 'right-third', title: 'Right third', words: ['right third', 'third'], rect: a => part(a, 2 / 3, 0, 1 / 3, 1)},
    {id: 'left-two-thirds', title: 'Left two thirds', words: ['left two thirds', 'two thirds'], rect: a => part(a, 0, 0, 2 / 3, 1)},
    {id: 'right-two-thirds', title: 'Right two thirds', words: ['right two thirds', 'two thirds'], rect: a => part(a, 1 / 3, 0, 2 / 3, 1)},
    {id: 'maximize', title: 'Maximize', words: ['maximize', 'maximise', 'max', 'full', 'big']},
    {id: 'almost', title: 'Almost maximize', words: ['almost maximize', 'almost', 'max', 'big'], rect: a => centered(a, ALMOST)},
    {id: 'center', title: 'Center', words: ['center', 'centre', 'middle'], rect: a => centered(a, CENTER)},
    {id: 'restore', title: 'Restore', words: ['restore', 'unmaximize', 'normal']},
    {id: 'next-monitor', title: 'Move to the next monitor', words: ['next monitor', 'next display', 'next screen', 'monitor']},
    {id: 'previous-monitor', title: 'Move to the previous monitor', words: ['previous monitor', 'prev monitor', 'previous display', 'monitor']},
    {id: 'fullscreen', title: 'Fullscreen', words: ['fullscreen', 'full screen']},
    {id: 'on-top', title: 'Always on top', words: ['always on top', 'on top', 'pin', 'above']},
    {id: 'minimize', title: 'Minimize', words: ['minimize', 'minimise', 'hide']},
    {id: 'close', title: 'Close', words: ['close', 'quit window']},
];

function part(area, x, y, width, height) {
    return {
        x: area.x + Math.round(area.width * x),
        y: area.y + Math.round(area.height * y),
        width: Math.round(area.width * width),
        height: Math.round(area.height * height),
    };
}

function centered(area, share) {
    const width = Math.round(area.width * share);
    const height = Math.round(area.height * share);
    return {x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2), width, height};
}

// "ws 3", "workspace 3" or "move to 3" as a workspace number from 1, or null.
export function parseWorkspace(query) {
    const m = /^(?:ws|workspace|desktop|move to|to)\s*(\d{1,2})$/i.exec(String(query ?? '').trim());
    const n = m ? Number(m[1]) : 0;
    return n >= 1 ? n : null;
}

export function nextIndex(current, count, step) {
    return count > 0 ? ((current + step) % count + count) % count : 0;
}
