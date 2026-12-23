// SPDX-License-Identifier: GPL-3.0-or-later
import * as E from './engine.js';
import {evaluate, formatNumber} from '../../lib/plugins/math.js';
import {copyRow, warningRow} from '../../lib/plugins/rows.js';

const ICON = 'accessories-calculator-symbolic';
const DEV_ICON = 'utilities-terminal-symbolic';

const PASTE_HINT = 'Enter pastes the result into the app you were using, Shift + Enter only copies it';
const COPY_HINT = 'Enter copies the result';

function row(title, subtitle, copy, icon = ICON, hint = COPY_HINT) {
    return copyRow(title, subtitle, icon, {copy, preview: {kind: subtitle, body: hint}});
}

export default class CalculatorPlugin {
    constructor(api) {
        this.api = api;
    }

    query({query, forced}) {
        if (!query)
            return [];
        const hint = this.api.pasteWanted() ? PASTE_HINT : COPY_HINT;
        const base = E.BASE_CONVERSION.exec(query);
        if (base) {
            try {
                const {text, copy} = E.toBase(evaluate(base[1]).value, E.baseOf(base[2]));
                return [row(text, `${base[1]} in ${base[2]}`, copy, DEV_ICON, hint)];
            } catch {
                return [];
            }
        }
        if (!forced && !E.canCalculate(query))
            return [];
        let result;
        try {
            result = evaluate(query);
        } catch (e) {
            return forced ? [warningRow('Invalid expression', e.message)] : [];
        }
        const {value, usedBase, usedBitwise} = result;
        const text = formatNumber(value);
        const rows = [row(text, `${query} =`, text, ICON, hint)];
        if ((usedBase || usedBitwise) && Number.isInteger(value) && Number.isFinite(value)) {
            for (const [radix, label] of [[16, 'Hex'], [2, 'Binary'], [8, 'Octal']]) {
                const {text: digits, copy} = E.toBase(value, radix);
                rows.push(row(digits, label, copy, DEV_ICON, hint));
            }
        }
        return rows;
    }
}
