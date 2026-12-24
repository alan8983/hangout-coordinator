#!/bin/sh
# Daily second backup, run on the VM by cron: sends a snapshot to the Altare VM, one file a day, newest 7 kept.
# The file stays encrypted and DB_KEY is not sent. Altare's own SSH gateway ignores ~/.ssh/authorized_keys, so the key
# cannot be limited to one command there: whoever takes over this VM could delete these copies (the laptop's are pulled, so safe).
# /home/container is the mounted disk there; /root is part of the container and may vanish when it is rebuilt.
set -eu
umask 077
log=~/pal-bridge-data/offsite.log
tmp=$(mktemp ~/pal-bridge-data/offsite-XXXXXX)
trap 'code=$?; rm -f "$tmp"; [ $code = 0 ] || echo "$(date -u +%FT%TZ) FAILED" >> "$log"' EXIT
sh ~/pal-bridge/deploy/snapshot.sh > "$tmp"
want=$(head -n 1 "$tmp")
store='umask 077; mkdir -p /home/container/backup/pal-bridge && cd /home/container/backup/pal-bridge && read -r want && cat > .part &&
test "$(sha256sum < .part | cut -c1-64)" = "$want" && mv .part "hc-$(date -u +%Y%m%d).db" &&
ls -1 hc-*.db | sort -r | tail -n +8 | xargs -r rm -f && echo "stored $want"'
got=$(ssh -T -i ~/.ssh/pal_bridge_offsite -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -p 27383 root@nl-ams05.altare.global "$store" < "$tmp")
[ "$got" = "stored $want" ] || { echo "unexpected reply: $got" >&2; exit 1; }
echo "$(date -u +%FT%TZ) OK $want" >> "$log"
