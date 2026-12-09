// SPDX-License-Identifier: GPL-3.0-or-later
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {URL} from 'node:url';
import {allowedArgv, unsafeCommand} from '../plugins/shell/allow.js';

const schema = readFileSync(new URL('../schemas/org.gnome.shell.extensions.qryg-search.gschema.xml', import.meta.url), 'utf8');
const DEFAULTS = [...schema.match(/name="shell-preview-commands"[\s\S]*?<default>\[(.*?)\]<\/default>/)[1]
    .matchAll(/'([^']*)'/g)].map(m => m[1]);
// Splitting on spaces is enough here: these cases have no quotes.
const allowed = (command, list = DEFAULTS) => !unsafeCommand(command) && allowedArgv(command.split(' '), list);

test('default allowlist runs read-only commands', () => {
    for (const command of ['ls', 'ls -la ~/Documents', 'ls -ct', 'pwd', 'git status', 'git log -5 --oneline',
        'which python3', 'echo hello', 'ps aux', 'df -h', 'ip addr', 'ip addr show dev eth0', 'ip route get 1.1.1.1',
        'ip route list', 'date', 'date -u', 'date -d tomorrow', 'date --iso-8601', 'hostname', 'hostname -f',
        'hostname --all-ip-addresses'])
        assert.ok(allowed(command), command);
});

test('commands outside the allowlist never run', () => {
    for (const command of ['rm -rf foo', 'git push', 'git commit', 'gitk', 'lsof', 'ipython', ''])
        assert.ok(!allowed(command), command);
});

test('shell syntax, globs, assignments and sudo never run', () => {
    for (const command of ['ls; rm x', 'ls | sh', 'ls && x', 'echo $HOME', 'echo `id`', 'ls *', 'ls > out',
        'echo a=b', 'sudo ls', 'ls $(id)', 'echo !!'])
        assert.ok(!allowed(command), command);
});

test('options that write files or run commands never run', () => {
    const list = [...DEFAULTS, 'find', 'sort', 'git'];
    for (const command of ['find . -exec rm x', 'find . -execdir rm x', 'find . -delete', 'find . -ok rm x',
        'find . -fprint out', 'find . -fls out', 'sort -o out x', 'sort -oout x', 'sort --output out x',
        'git -c core.pager x', 'ls --config x'])
        assert.ok(!allowed(command, list), command);
});

test('allowlisted commands with changing subcommands only run their read-only forms', () => {
    for (const command of ['ip addr add 10.0.0.1/24 dev eth0', 'ip addr del 10.0.0.1/24 dev eth0', 'ip addr flush dev eth0',
        'ip route add default via 10.0.0.1', 'ip route del default', 'ip route replace default via 10.0.0.1',
        'date -s tomorrow', 'date --set tomorrow', 'date -us tomorrow', 'date 010112002030', 'date -d',
        'hostname newname', 'hostname -F file', 'hostname --file file', 'hostname -b newname', 'hostname -fb'])
        assert.ok(!allowed(command), command);
});

test('read-only rules apply to user entries too', () => {
    assert.ok(allowed('ip link show', ['ip link']));
    assert.ok(!allowed('ip link set eth0 down', ['ip link']));
    assert.ok(!allowed('ip -force addr add x', ['ip']));
    assert.ok(allowed('ip -br addr', ['ip']));
    assert.ok(!allowed('ip -b cmds', ['ip']));
    assert.ok(!allowed('ip -batch cmds', ['ip']));
    assert.ok(!allowed('ip -ba cmds', ['ip']));
    assert.ok(!allowed('ip netns exec ns sh', ['ip']));
    assert.ok(!allowed('date -s x', ['date -s']));
});

test('entry names that are object properties match nothing special', () => {
    assert.ok(allowed('constructor', ['constructor']));
    assert.ok(!allowed('toString', ['constructor']));
});
