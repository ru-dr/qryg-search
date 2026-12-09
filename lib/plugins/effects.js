// SPDX-License-Identifier: GPL-3.0-or-later
// No GLib, so node can test it.
// cli/qryg_search/runner.py lists the same keys: keep them in step.

export const EFFECT_KEYS = ['copy', 'paste', 'open', 'exec', 'terminal', 'notify'];

export const PasteMode = Object.freeze({
    // Enter pastes for this plugin: a result that only copies pastes instead.
    PASTE: 'paste',
    // Shift + Enter, or pasting is off: a result that pastes only copies.
    COPY: 'copy',
    // Results do what they say.
    AS_IS: 'as-is',
});

const present = value => value !== undefined && value !== null;

export function hasEffects(effects) {
    return Boolean(effects) && typeof effects === 'object' && EFFECT_KEYS.some(key => present(effects[key]));
}

export function pasteMode({enabled, listed, copyOnly}) {
    if (!enabled || copyOnly)
        return PasteMode.COPY;
    return listed ? PasteMode.PASTE : PasteMode.AS_IS;
}

// A result that also opens or runs something keeps its copy: pasting would land in whatever it opened.
export function withPasteMode(effects, mode) {
    if (!effects || typeof effects !== 'object')
        return effects;
    if (mode === PasteMode.COPY && present(effects.paste)) {
        const {paste, ...rest} = effects;
        return {...rest, copy: present(rest.copy) ? rest.copy : paste};
    }
    if (mode === PasteMode.PASTE && present(effects.copy) && !present(effects.paste) &&
        !['open', 'exec', 'terminal'].some(key => present(effects[key]))) {
        const {copy, ...rest} = effects;
        return {...rest, paste: copy};
    }
    return effects;
}
