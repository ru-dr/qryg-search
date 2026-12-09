// SPDX-License-Identifier: GPL-3.0-or-later
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import Pango from 'gi://Pango';
import {FILTERS, filterShortcut} from './filters.js';

const SEARCH_ICON = 'edit-find-symbolic';
const RESULT_ICON_CLASS = 'qryg-search-bar-result-icon';
const MIN_GHOST_WIDTH = 40;
const GHOST_END_GAP = 8;
const GHOST_CLEAR_ICON_GAP = 12;

function describe(actor, text) {
    actor?.get_accessible?.()?.set_description?.(text);
}

export class SearchBar {
    constructor({onFilterClicked, onFilterHovered}) {
        this.actor = new St.Widget({style_class: 'qryg-search-bar', layout_manager: new Clutter.BinLayout(), x_expand: true});
        this._row = new St.BoxLayout({x_expand: true});
        this._filters = new St.BoxLayout({style_class: 'qryg-search-filters', y_align: Clutter.ActorAlign.CENTER});
        this._buttons = new Map(FILTERS.map(filter => [filter.mode, this._filterButton(filter, onFilterClicked, onFilterHovered)]));
        for (const button of this._buttons.values())
            this._filters.add_child(button);
        this._ghost = new St.Label({style_class: 'qryg-search-ghost', x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.START, visible: false});
        this._ghost.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._icon = new St.Icon({style_class: 'search-entry-icon', icon_name: SEARCH_ICON});
        this._originalIcon = null;
        this._entry = null;
        this.actor.add_child(this._row);
        this.actor.add_child(this._ghost);
    }

    _filterButton(filter, onClicked, onHovered) {
        const button = new St.Button({
            style_class: 'qryg-search-filter-button',
            can_focus: false,
            track_hover: true,
            accessible_name: `${filter.hint} (${filterShortcut(filter.mode)}, Ctrl+Tab to cycle)`,
            child: new St.Icon({icon_name: filter.icon, style_class: 'qryg-search-filter-icon'}),
        });
        button.connect('clicked', () => onClicked(filter.mode));
        button.connect('notify::hover', () => onHovered?.(button.hover ? filter.mode : null));
        return button;
    }

    takeIcon(entry) {
        this._originalIcon = entry.get_primary_icon();
        entry.set_primary_icon(this._icon);
    }

    returnIcon(entry) {
        entry.set_primary_icon(this._originalIcon);
        this._originalIcon = null;
    }

    attach(entry) {
        this._entry = entry;
        entry.x_expand = true;
        this._row.add_child(entry);
        this._row.add_child(this._filters);
    }

    detach(entry) {
        this.hideGhost();
        this._entry = null;
        if (entry.get_parent() === this._row)
            this._row.remove_child(entry);
        if (this._filters.get_parent() === this._row)
            this._row.remove_child(this._filters);
    }

    // The input fields of a result that asks for values sit between the text and the filter buttons.
    showArguments(box) {
        this.hideGhost();
        this._row.insert_child_above(box, this._entry);
    }

    hideArguments(box) {
        if (box.get_parent() === this._row)
            this._row.remove_child(box);
    }

    configureFilters({visible, available}) {
        this._filters.visible = visible;
        for (const [mode, button] of this._buttons)
            button.visible = available(mode);
    }

    isFilterAvailable(mode) {
        return this._filters.visible && this._buttons.get(mode)?.visible;
    }

    availableFilters() {
        return FILTERS.map(f => f.mode).filter(mode => this.isFilterAvailable(mode));
    }

    markActiveFilter(mode) {
        for (const [m, button] of this._buttons) {
            if (m === mode)
                button.add_style_pseudo_class('checked');
            else
                button.remove_style_pseudo_class('checked');
        }
    }

    setResultIcon(gicon) {
        if (gicon) {
            this._icon.gicon = gicon;
            this._icon.add_style_class_name(RESULT_ICON_CLASS);
        } else {
            this._icon.icon_name = SEARCH_ICON;
            this._icon.remove_style_class_name(RESULT_ICON_CLASS);
        }
    }

    showGhost(entry, text, description = text) {
        const clutterText = entry.clutter_text;
        const [ok, x] = clutterText.position_to_coords(-1);
        if (!ok || !text) {
            this.hideGhost();
            return;
        }
        const origin = clutterText.apply_relative_transform_to_point(this.actor, new Graphene.Point3D({x, y: 0, z: 0}));
        const clear = entry.get_secondary_icon();
        const right = this._row.x + entry.x + entry.width - (clear?.visible ? clear.width + GHOST_CLEAR_ICON_GAP : GHOST_END_GAP);
        const width = right - origin.x;
        if (width < MIN_GHOST_WIDTH) {
            this.hideGhost();
            return;
        }
        this._ghost.text = text;
        this._ghost.set_position(Math.round(origin.x), Math.round(origin.y));
        this._ghost.width = width;
        this._ghost.show();
        describe(entry, description);
    }

    hideGhost() {
        this._ghost.hide();
        describe(this._entry, '');
    }

    destroy() {
        this._filters.destroy();
        this._icon.destroy();
        this.actor.destroy();
    }
}
