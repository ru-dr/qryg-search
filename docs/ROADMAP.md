# Roadmap

Features planned for QryG Search, in the order we plan to build them. Each one says what it does, why it matters, where it fits in the code, how big it is, and what it needs first.

Size: **S** about half a day · **M** one to two days · **L** several days.

## Tier 1: make it feel fast

### 1. Learned ranking (frecency)

- **What:** results you pick often, and recently, move up for the same query. Typing `te` and picking Terminal a few times makes Terminal the Top Hit for `te`.
- **Why:** the biggest difference between a launcher that matches and one that knows you.
- **How:** record `(query prefix, result id, count, last used)` when a row is activated, in a small JSON file, `~/.local/state/qryg-search/history.json`. Add a frecency boost in `lib/results/ranking.js` on top of `BaseScore`. Old entries decay; cap the file size.
- **Settings:** on/off, and `qryg history clear`.
- **Size:** M · **Needs:** nothing

### 2. Paste into the app behind

- **What:** a new `paste` effect: copy the text, close the launcher, then send `Ctrl + V` to the window that was focused.
- **Why:** emoji, clipboard history, generators, calc results and snippets land where you were typing, with one key.
- **How:** add `paste` to `EFFECT_KEYS` and `applyEffects` in `lib/plugins/host.js`. Send the keys with a Clutter virtual keyboard device, which works on Wayland because the extension runs inside GNOME Shell. Wait for focus to return before sending. Use `Ctrl + Shift + V` for terminals.
- **Settings:** "Enter pastes" per plugin (emoji, clipboard, generators, calc); `Shift + Enter` copies only.
- **Size:** M · **Needs:** nothing

### 3. Snippets

- **What:** saved text you insert by name: `;sig` pastes your email signature. Placeholders: `{date}`, `{time}`, `{clipboard}`, `{cursor}`, and `{input:Name}` to ask for a value.
- **Why:** one of the most used features in other launchers, and it shows off paste.
- **How:** a bundled `snippets` plugin with prefix `;`, stored as one file per snippet under `~/.config/qryg-search/snippets/`. Add from the bar (`;+`); edit the files in any editor.
- **Size:** M · **Needs:** 2

## Tier 2: shortcuts and control

### 4. Aliases and command hotkeys

- **What:** give any app, bookmark or plugin command an alias (`tm` → Terminal) or its own global shortcut (`Super + Alt + C` → clipboard history).
- **Why:** frequent actions skip typing altogether.
- **How:** aliases match exactly before ranking and win Top Hit. Hotkeys reuse `GlobalShortcut` in `lib/core/shortcut.js`, one per binding, and open the launcher with the prefix filled in or run the row directly. Aliases are added from a row action ("Add an alias"), Preferences → Keyboard or `qryg alias`; shortcuts from Preferences → Keyboard or `qryg hotkey`.
- **Size:** M · **Needs:** nothing

### 5. System toggles

- **What:** `sys` lists switches with their current state: dark mode, Do Not Disturb, Wi-Fi, Bluetooth, night light, sound output device, mic mute, screen brightness.
- **Why:** faster than opening Quick Settings, and searchable.
- **How:** a bundled plugin using gsettings and the D-Bus services GNOME Shell already talks to. The current state shows in each row's subtitle.
- **Size:** M · **Needs:** nothing

### 6. Window management

- **What:** `wm` acts on the window that was focused: left or right half, maximize, center, almost maximize, move to the next monitor, move to workspace N.
- **Why:** tiling without another extension.
- **How:** a bundled plugin using `Meta.Window` (`move_resize_frame`, `move_to_monitor`, `change_workspace_by_index`). Remember the focused window when the launcher opens.
- **Size:** M · **Needs:** nothing (works better with 4 for hotkeys)

### 7. Commands that ask for input

- **What:** a bookmark or plugin command with arguments shows input fields in the bar: `gh {repo}`, `jira {ticket}`, or a script asking for two values.
- **Why:** turns bookmarks into small tools without writing a plugin.
- **How:** `{name}` placeholders in bookmarks and an `arguments` list in `manifest.json`. `Tab` moves between fields; `Enter` runs once all required fields are filled. Document in `docs/PLUGINS.md`.
- **Size:** L · **Needs:** nothing

## Tier 3: new plugins and reach

### 8. File actions

- **What:** more actions on file results: Move to, Copy to, Move to trash, Open with…, Copy path, Rename.
- **How:** a ⋯ row action in the `files` plugin opens `f > PATH`, which lists the actions. Move to, Copy to and Rename ask for the folder or name in the bar, through commands that ask for input (7).
- **Size:** M · **Needs:** nothing

### 9. Sturdier Copyous link

- **What:** keep Copyous as the clipboard history source, but stop depending on its private fields.
- **Why:** `plugins/clipboard/plugin.js` reads Copyous's private `entryTracker._entries` map, so a Copyous update can break `clip` without any error.
- **How:** ask Copyous upstream for a public way to list and copy entries (a method or D-Bus call) and use it when it exists. Until then, check the shape of what we read and show "Copyous changed, update QryG" instead of an empty list. When Copyous is missing, the guide row offers to install it. A built-in history only if Copyous stops being maintained.
- **Size:** S · **Needs:** 2 makes it much more useful

### 10. Timers and reminders

- **What:** `timer 25m tea`, `remind 3pm call mum`. A notification when it is time; running timers show a countdown in the preview and can be cancelled.
- **How:** a bundled plugin with GLib timeouts; reminders kept in a file so they survive a restart of the shell.
- **Size:** S

### 11. Quick notes and todos

- **What:** `note buy milk` adds a note; `note` lists and searches them; `todo` keeps a checklist.
- **How:** markdown files under `~/.config/qryg-search/notes/`, with an Open in editor action.
- **Size:** S

### 12. Screen colour picker

- **What:** `col pick` picks a colour from anywhere on screen and shows it in the colours preview.
- **How:** GNOME Shell's screenshot colour picker, then the existing `colors` plugin.
- **Size:** S

### 13. Calendar

- **What:** `cal` shows today's and upcoming events from GNOME Online Accounts, with a Join meeting action for video links.
- **How:** read events through Evolution Data Server, like the shell's own calendar menu.
- **Size:** M

### 14. Plugin store

- **What:** browse and install community plugins from Preferences and with an `ext` prefix.
- **How:** a static JSON index in a GitHub repository, no server. Installing reuses `qryg plugin install` and its risk card. Update checks use the same index.
- **Size:** L · **Needs:** nothing

## Later

Postponed, not dropped.

### File conversion

- **What:** `convert ~/a.png to webp`, and a **Convert to…** row action on any file result. Images, audio and video, documents, office files and PDFs.
- **Why:** a common chore, done offline: files never leave the computer.
- **How:** run local tools: `vips` or ImageMagick, `ffmpeg`, `pandoc`, `libreoffice --headless`, `qpdf` or `ghostscript`. Only offer conversions whose tool is installed; the guide lists what to install for the rest. Output goes next to the source; progress shows in the preview; a notification offers Open and Show in folder. Cancellable.
- **Size:** L · **Needs:** nothing

## Order

| Step | Features | Status |
|---|---|---|
| 1 | Learned ranking, paste, snippets | Built |
| 2 | Aliases and hotkeys | Built |
| 3 | System toggles, window management | Built |
| 4 | Commands that ask for input | Built |
| 5 | File actions, sturdier Copyous link | Built; asking Copyous upstream for a public API is still to do |
| 6 | Timers, notes, colour picker, calendar, store | Built. The calendar shows only titles and times, as GNOME Shell's event source shares nothing more, so meetings are joined from links in the title. The store installs from the launcher; Preferences has no store page yet |
