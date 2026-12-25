#!/bin/sh
# Runs on the VM. Prints a consistent, still encrypted snapshot of the live database: first line its sha256, then the file.
set -eu
umask 077
set -a; . ~/pal-bridge-data/env; set +a
cd ~/pal-bridge
snap=$(mktemp -u ~/pal-bridge-data/snapshot-XXXXXX)
trap 'rm -f "$snap"' EXIT
SNAP=$snap ~/opt/node-v22.22.1-linux-arm64/bin/node -e '
const D = require("better-sqlite3-multiple-ciphers");
const open = (f) => { const d = new D(f, { readonly: true }); d.pragma("cipher=\x27sqlcipher\x27"); d.pragma("key=\x22x\x27" + process.env.DB_KEY + "\x27\x22"); return d; };
open(process.env.DB_PATH).prepare("VACUUM INTO ?").run(process.env.SNAP);
const s = open(process.env.SNAP);
if (s.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("bad snapshot");
s.prepare("SELECT COUNT(*) FROM users").get(); // throws when the tables are missing; no accounts at all is fine
' >&2
if head -c 15 "$snap" | grep -q "SQLite format 3"; then echo "snapshot is not encrypted" >&2; exit 1; fi
sha256sum < "$snap" | cut -c1-64
cat "$snap"
