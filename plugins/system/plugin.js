// SPDX-License-Identifier: GPL-3.0-or-later
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Ornament} from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {QuickMenuToggle, QuickToggle} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {parseLevel, stateText, wordsFor} from './match.js';

// Lets the launcher close first: dark style fades the whole screen, which would catch the launcher in it.
const DELAY_MS = 150;
const SLIDER_ICONS = {volume: 'audio-volume-high-symbolic', brightness: 'display-brightness-symbolic'};
const SLIDER_NAMES = {volume: 'volume', brightness: 'brightness'};

function quickSettings() {
    return Main.panel.statusArea.quickSettings ?? null;
}

// The Quick Settings items are GNOME Shell internals, read the same way GNOME's own panel builds them. Anything
// that is missing is left out rather than failing.
function toggles() {
    const grid = quickSettings()?.menu?._grid;
    if (!grid)
        return [];
    return grid.get_children().filter(item =>
        (item instanceof QuickToggle || item instanceof QuickMenuToggle) && item.visible && item.title);
}

function firstItem(indicator) {
    return indicator?.quickSettingsItems?.[0] ?? null;
}

function sliders() {
    const qs = quickSettings();
    return {volume: firstItem(qs?._volumeOutput), brightness: firstItem(qs?._brightness), microphone: firstItem(qs?._volumeInput)};
}

function flip(item) {
    if (item.toggleMode)
        item.checked = !item.checked;
    else
        item.emit('clicked', Clutter.BUTTON_PRIMARY);
}

export default class SystemPlugin {
    constructor(api) {
        this.api = api;
    }

    _later(fn) {
        this.api.timeout(DELAY_MS, () => {
            try {
                fn();
            } catch (e) {
                this.api.log(e.message);
                this.api.notify('Could not change the setting', e.message);
            }
        });
    }

    _toggleRows() {
        return toggles().map(item => {
            const title = item.title;
            const state = stateText(item.checked);
            const detail = item.subtitle && item.subtitle !== title ? item.subtitle : '';
            return {
                key: `toggle:${title}`,
                words: wordsFor(title),
                row: {
                    id: `toggle:${title}`,
                    title,
                    subtitle: [detail, state].filter(Boolean).join(' · '),
                    icon: item.gicon ? {gicon: item.gicon} : item.iconName || 'emblem-system-symbolic',
                    kind: 'Quick Settings',
                    run: () => this._later(() => flip(item)),
                    preview: {title, kind: 'Quick Settings', body: item.checked ? 'On' : 'Off', details: detail ? [['Now', detail]] : []},
                },
            };
        });
    }

    _muteRows({volume, microphone}) {
        const rows = [];
        for (const [item, name, icon] of [[volume, 'sound', 'audio-volume-muted-symbolic'], [microphone, 'microphone', 'microphone-disabled-symbolic']]) {
            const stream = item?._stream;
            if (!stream)
                continue;
            const muted = stream.is_muted;
            rows.push({
                key: `mute:${name}`,
                words: [`mute ${name}`, `unmute ${name}`, name === 'sound' ? 'mute' : 'mic', 'silence'],
                row: {
                    id: `mute:${name}`,
                    title: `${muted ? 'Unmute' : 'Mute'} the ${name}`,
                    subtitle: muted ? `The ${name} is muted` : `The ${name} is on`,
                    icon,
                    kind: 'Sound',
                    run: () => this._later(() => stream.change_is_muted(!stream.is_muted)),
                },
            });
        }
        return rows;
    }

    _outputRows({volume}) {
        const devices = volume?._deviceItems;
        if (!(devices instanceof Map) || devices.size < 2)
            return [];
        return [...devices.values()].filter(item => item.label?.text).map(item => {
            const name = item.label.text;
            const active = item._ornament === Ornament.CHECK;
            return {
                key: `output:${name}`,
                words: [`output ${name.toLowerCase()}`, 'sound output', 'speakers', 'headphones', name.toLowerCase()],
                row: {
                    id: `output:${name}`,
                    title: `Sound output: ${name}`,
                    subtitle: active ? 'In use' : 'Enter switches to it',
                    icon: 'audio-speakers-symbolic',
                    kind: 'Sound',
                    run: () => this._later(() => item.activate(Clutter.get_current_event())),
                },
            };
        });
    }

    _levelRow(level, items) {
        const item = items[level.slider];
        if (!item?.slider || !item.visible)
            return null;
        const name = SLIDER_NAMES[level.slider];
        const now = Math.round(item.slider.value * 100);
        return {
            id: `level:${level.slider}`,
            title: `Set the ${name} to ${level.percent}%`,
            subtitle: `Now ${now}%`,
            icon: SLIDER_ICONS[level.slider],
            kind: 'Quick Settings',
            score: 95,
            run: () => this._later(() => (item.slider.value = Math.min(item.slider.maximumValue ?? 1, level.percent / 100))),
        };
    }

    query({query, forced}) {
        const items = sliders();
        const level = parseLevel(query);
        if (level) {
            const row = this._levelRow(level, items);
            return row ? [row] : [];
        }
        const all = [...this._toggleRows(), ...this._muteRows(items), ...this._outputRows(items)];
        if (forced && !query)
            return all.map(entry => entry.row);
        return all
            .map(entry => ({entry, score: this.api.matchWords(entry.words, query)}))
            .filter(({score}) => score !== null && (forced || score >= 60))
            .sort((a, b) => b.score - a.score)
            .map(({entry, score}) => ({...entry.row, score}));
    }
}
