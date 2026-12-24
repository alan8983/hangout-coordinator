#!/bin/sh
# Daily off-machine backup, run on the laptop: sh deploy/backup.sh [folder]
# Pulls a consistent snapshot of the live database from the VM and keeps the newest 7. The file stays encrypted;
# DB_KEY is never copied here: keep it somewhere else (docs/ALPHA.md), without it a backup cannot be opened.
set -eu
dest=${1:-/d/Backups/pal-bridge}
mkdir -p "$dest"
name=hc-$(date +%Y%m%d-%H%M%S).db
trap 'code=$?; rm -f "$dest/$name.part"; if [ $code != 0 ]; then rm -f "$dest/$name"; echo "$(date) FAILED" >> "$dest/backup.log"; fi' EXIT

ssh -o BatchMode=yes -o ConnectTimeout=20 oci 'sh ~/pal-bridge/deploy/snapshot.sh' > "$dest/$name.part"

# First line: checksum. The rest: the database.
want=$(head -n 1 "$dest/$name.part")
tail -n +2 "$dest/$name.part" > "$dest/$name"
got=$(sha256sum < "$dest/$name" | cut -c1-64)
[ "$want" = "$got" ] || { echo "checksum differs" >&2; exit 1; }
ls -1 "$dest"/hc-*.db | sort -r | tail -n +8 | while read -r old; do rm -f "$old"; done
echo "$(date) OK $name $(wc -c < "$dest/$name") bytes" >> "$dest/backup.log"
