#!/bin/sh
# Daily second backup, run on the VM by cron: sends a snapshot to the Altare VM. The file stays encrypted and DB_KEY is not sent.
# The key can only do one thing there: store today's file (deploy/offsite.authorized_keys), so this VM cannot read or delete older ones.
set -eu
umask 077
log=~/pal-bridge-data/offsite.log
tmp=$(mktemp ~/pal-bridge-data/offsite-XXXXXX)
trap 'code=$?; rm -f "$tmp"; [ $code = 0 ] || echo "$(date -u +%FT%TZ) FAILED" >> "$log"' EXIT
sh ~/pal-bridge/deploy/snapshot.sh > "$tmp"
want=$(head -n 1 "$tmp")
got=$(ssh -T -i ~/.ssh/pal_bridge_offsite -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -p 27383 root@nl-ams05.altare.global < "$tmp")
[ "$got" = "stored $want" ] || { echo "unexpected reply: $got" >&2; exit 1; }
echo "$(date -u +%FT%TZ) OK $want" >> "$log"
