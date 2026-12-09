// SPDX-License-Identifier: GPL-3.0-or-later
// No GNOME imports, so node can test it.

// Other words for Quick Settings switches, by their English titles.
const SYNONYMS = {
    'dark style': ['dark mode', 'dark theme', 'light mode', 'theme'],
    'do not disturb': ['dnd', 'notifications', 'focus', 'silence'],
    'night light': ['blue light', 'warm screen'],
    'wi-fi': ['wifi', 'wireless', 'wlan', 'internet'],
    'bluetooth': ['bt'],
    'airplane mode': ['flight mode', 'aeroplane mode'],
    'power mode': ['power profile', 'performance', 'power saver', 'battery'],
    'auto rotate': ['rotation', 'screen rotation'],
    'keyboard': ['input source', 'layout'],
};

const LEVELS = {
    volume: ['volume', 'vol', 'sound'],
    brightness: ['brightness', 'bright', 'screen brightness'],
};

export function wordsFor(title) {
    const lower = String(title ?? '').toLowerCase();
    return [lower, ...SYNONYMS[lower] ?? []];
}

// "volume 40", "vol 40%" or "brightness 70" as {slider, percent}, or null.
export function parseLevel(query) {
    const m = /^([a-z ]+?)\s+(?:to\s+)?(\d{1,3})\s*%?$/i.exec(String(query ?? '').trim());
    if (!m)
        return null;
    const word = m[1].toLowerCase();
    const slider = Object.keys(LEVELS).find(key => LEVELS[key].includes(word));
    const percent = Number(m[2]);
    return slider && percent <= 100 ? {slider, percent} : null;
}

export function stateText(checked) {
    return checked ? 'On, Enter turns it off' : 'Off, Enter turns it on';
}
