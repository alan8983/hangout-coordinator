#!/bin/sh
# Daily off-machine backup, run on the laptop: sh deploy/backup.sh [folder]
# Pulls a consistent snapshot of the live database from the VM and keeps the newest 7. The file stays encrypted;
# DB_KEY is never copied here: keep it somewhere else (docs/ALPHA.md), without it a backup cannot be opened.
set -eu
dest=${1:-/d/Backups/hangout-coordinator}
mkdir -p "$dest"
name=hc-$(date +%Y%m%d-%H%M%S).db
trap 'code=$?; rm -f "$dest/$name.part"; if [ $code != 0 ]; then rm -f "$dest/$name"; echo "$(date) FAILED" >> "$dest/backup.log"; fi' EXIT

ssh -o BatchMode=yes -o ConnectTimeout=20 oci 'set -e
umask 077
set -a; . ~/hangout-data/env; set +a
cd ~/hangout-coordinator
snap=$(mktemp -u ~/hangout-data/snapshot-XXXXXX)
trap "rm -f $snap" EXIT
SNAP=$snap ~/opt/node-v22.22.1-linux-arm64/bin/node -e "
const D = require(\"better-sqlite3-multiple-ciphers\");
const open = (f) => { const d = new D(f, { readonly: true }); d.pragma(\"cipher=\x27sqlcipher\x27\"); d.pragma(\"key=\x22x\x27\" + process.env.DB_KEY + \"\x27\x22\"); return d; };
open(process.env.DB_PATH).prepare(\"VACUUM INTO ?\").run(process.env.SNAP);
const s = open(process.env.SNAP);
if (s.pragma(\"integrity_check\", { simple: true }) !== \"ok\" || !s.prepare(\"SELECT COUNT(*) AS n FROM users\").get().n) throw new Error(\"bad snapshot\");
" >&2
sha256sum < $snap | cut -c1-64
cat $snap' > "$dest/$name.part"

# First line: checksum. The rest: the database.
want=$(head -n 1 "$dest/$name.part")
tail -n +2 "$dest/$name.part" > "$dest/$name"
got=$(sha256sum < "$dest/$name" | cut -c1-64)
[ "$want" = "$got" ] || { echo "checksum differs" >&2; exit 1; }
if head -c 15 "$dest/$name" | grep -q "SQLite format 3"; then echo "snapshot is not encrypted" >&2; exit 1; fi
ls -1 "$dest"/hc-*.db | sort -r | tail -n +8 | while read -r old; do rm -f "$old"; done
echo "$(date) OK $name $(wc -c < "$dest/$name") bytes" >> "$dest/backup.log"
