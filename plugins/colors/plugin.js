// SPDX-License-Identifier: GPL-3.0-or-later
import * as Color from './color.js';
import {copyRow} from '../../lib/plugins/rows.js';

function grade(x) {
    return x >= 7 ? 'AAA' : x >= 4.5 ? 'AA' : x >= 3 ? 'AA large' : 'fail';
}

// Lets the launcher fade out before the picker takes the pointer.
const PICK_DELAY_MS = 300;
const PICK_WORDS = ['pick', 'picker', 'pick color', 'pick colour', 'eyedropper'];

function channel(value) {
    return Math.round(value).toString(16).padStart(2, '0');
}

export default class ColorsPlugin {
    constructor(api) {
        this.api = api;
    }

    // GNOME Shell's own picker, the one Settings and the Screenshot portal use. Escape cancels it.
    async _pick() {
        const [{default: Shell}, Screenshot] = await Promise.all([
            import('gi://Shell'), import('resource:///org/gnome/shell/ui/screenshot.js'),
        ]);
        const color = await new Screenshot.PickPixel(new Shell.Screenshot()).pickAsync();
        if (!color)
            return;
        const hex = `#${channel(color.red)}${channel(color.green)}${channel(color.blue)}`;
        this.api.copy(hex);
        const keyword = this.api.keyword;
        if (keyword)
            this.api.services.runTarget?.({kind: 'query', value: `${keyword} ${hex}`});
        else
            this.api.notify('QryG', `Copied ${hex}`);
    }

    _pickRow() {
        return {
            id: 'pick',
            title: 'Pick a colour from the screen',
            subtitle: 'Click anywhere; the colour is copied and shown here. Esc cancels',
            icon: 'color-select-symbolic',
            kind: 'Colour picker',
            score: 90,
            run: () => this.api.timeout(PICK_DELAY_MS, () => {
                this._pick().catch(e => this.api.log('colour picker failed:', e.message));
            }),
        };
    }

    query({query, forced}) {
        if (forced && PICK_WORDS.some(word => word.startsWith(query.toLowerCase()) && query.length >= 2))
            return [this._pickRow()];
        const text = forced && Color.HEX_DIGITS.test(query) ? `#${query}` : query;
        if (!/^(#|rgba?\(|hsla?\()/i.test(text))
            return [];
        const c = Color.parseColor(text);
        if (!c)
            return [];
        const hex = Color.toHex({...c, a: 1});
        const formats = Color.colorFormats(c);
        const white = Color.contrast(c, {r: 255, g: 255, b: 255});
        const black = Color.contrast(c, {r: 0, g: 0, b: 0});
        const preview = {
            kind: 'Color',
            title: Color.toHex(c),
            swatches: Color.spectrum(c).map((s, i) => ({color: Color.toHex(s), base: i === 2})),
            details: [
                ...formats,
                ['On white', `${white.toFixed(2)}:1 · ${grade(white)}`],
                ['On black', `${black.toFixed(2)}:1 · ${grade(black)}`],
                ['Luminance', Color.luminance(c).toFixed(3)],
            ],
        };
        return formats.map(([kind, value]) => copyRow(value, kind, {color: hex}, {preview}));
    }
}
