# SPDX-License-Identifier: GPL-3.0-or-later
"""Aliases and command shortcuts. lib/core/commands.js checks the same rules: keep them in step."""
import re

KINDS = ("app", "bookmark", "query", "run")
ALIAS_NAME = re.compile(r"^[\w.+-]{1,24}$")
ACCELERATOR = re.compile(r"^(<[A-Za-z0-9_]+>)+[^<>|\s]+$")
NEEDED_MODIFIER = re.compile(r"<(Super|Control|Primary|Ctrl|Alt|Mod4)>", re.IGNORECASE)
MAX_TARGET = 300


def parse_target(text):
    """`app:ID`, `bookmark:NAME`, `query:TEXT` or `run:TEXT` as (kind, value), or None."""
    if not isinstance(text, str) or ":" not in text or text.index(":") == 0:
        return None
    kind, raw = text.split(":", 1)
    kind = kind.strip().lower()
    value = raw.lstrip() if kind == "query" else raw.strip()
    if kind not in KINDS or not value.strip() or len(value) > MAX_TARGET or "|" in value:
        return None
    return kind, value


def valid_alias(name):
    return isinstance(name, str) and bool(ALIAS_NAME.match(name))


def valid_accelerator(accelerator):
    return bool(ACCELERATOR.match(accelerator or "")) and bool(NEEDED_MODIFIER.search(accelerator))


def split_entry(entry):
    if not isinstance(entry, str) or "|" not in entry or entry.index("|") == 0:
        return None
    key, target = entry.split("|", 1)
    parsed = parse_target(target)
    return (key.strip(), parsed) if parsed else None


def entries_without(entries, key, fold=True):
    def same(entry):
        parsed = split_entry(entry)
        return parsed is not None and (parsed[0].lower() == key.lower() if fold else parsed[0] == key)
    return [e for e in entries if not same(e)]


def entry(key, target):
    return f"{key}|{target[0]}:{target[1]}"
