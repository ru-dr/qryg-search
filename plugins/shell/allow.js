// SPDX-License-Identifier: GPL-3.0-or-later
// Decides which commands the live preview may run. No GLib, so node can test it.

const UNSAFE_CHARS = /[;|&<>`$\\(){}[\]*?=!#%^]/;
const UNSAFE_ARG = /^(-o|--output$|--files0-from$|--exec$|-exec|-ok|-delete$|-fprint|-fls$|--config$|-c$)/;

const IP_READ_VERBS = new Set(['show', 'sh', 'list', 'lst', 'ls', 'get']);
const DATE_FLAGS = new Set(['-u', '--utc', '--universal', '-R', '--rfc-email', '-I', '--iso-8601']);
const DATE_VALUE_FLAGS = new Set(['-d', '--date']);
const HOSTNAME_LONG = new Set(['--short', '--fqdn', '--long', '--domain', '--ip-address', '--all-ip-addresses',
    '--alias', '--all-fqdns', '--nis', '--yp']);

// An allowlist entry matches the first words of a command, so "ip addr" would also let "ip addr add" through.
// These commands change the system with some arguments: only their read-only forms may run.
const READ_ONLY = {
    // ip OBJECT [VERB ...]; ip accepts any prefix of -batch, which reads commands from a file.
    ip(args) {
        if (args.some(a => /^--?b(a|$)/.test(a)))
            return false;
        const verb = args.filter(a => !a.startsWith('-'))[1];
        return verb === undefined || IP_READ_VERBS.has(verb);
    },
    date(args) {
        for (let i = 0; i < args.length; i++) {
            if (DATE_VALUE_FLAGS.has(args[i]) && i + 1 < args.length)
                i++;
            else if (!DATE_FLAGS.has(args[i]))
                return false;
        }
        return true;
    },
    hostname(args) {
        return args.every(a => /^-[sfdiIaAyv]+$/.test(a) || HOSTNAME_LONG.has(a));
    },
};

export function unsafeCommand(command) {
    return UNSAFE_CHARS.test(command) || /\bsudo\b/.test(command);
}

export function allowedArgv(argv, allowed) {
    if (argv.length === 0 || argv.slice(1).some(a => UNSAFE_ARG.test(a)))
        return false;
    const listed = allowed.some(entry => {
        const parts = entry.split(/\s+/).filter(Boolean);
        return parts.length > 0 && parts.every((p, i) => argv[i] === p);
    });
    return listed && (!Object.hasOwn(READ_ONLY, argv[0]) || READ_ONLY[argv[0]](argv.slice(1)));
}
