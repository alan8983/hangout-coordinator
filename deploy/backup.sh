#!/bin/sh
# Daily off-machine backup, run on the laptop: sh deploy/backup.sh [folder]
# Pulls a consistent snapshot of the live database from the VM and keeps the newest 7. The file stays encrypted;
# DB_KEY is never copied here: keep it somewhere else (docs/ALPHA.md), without it a backup cannot be opened.
# Shows a Windows notification when it fails, or when the Altare copy (deploy/offsite.sh) has not succeeded for a day.
set -eu
dest=${1:-/d/Backups/pal-bridge}
mkdir -p "$dest"
name=hc-$(date +%Y%m%d-%H%M%S).db
vm() { ssh -o BatchMode=yes -o ConnectTimeout=20 -o ConnectionAttempts=3 oci "$1"; }
notify() {
  echo "$(date) notified: $1" >> "$dest/backup.log"
  TITLE='Pal-Bridge 備份失敗' TEXT=$1 powershell.exe -NoProfile -Command '
$m = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$x = $m::GetTemplateContent(5) # title and text
$t = $x.GetElementsByTagName("text")
[void]$t.Item(0).AppendChild($x.CreateTextNode($env:TITLE)); [void]$t.Item(1).AppendChild($x.CreateTextNode($env:TEXT))
$app = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
$m::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($x))' || echo "$(date) notification failed" >> "$dest/backup.log"
}
finish() {
  code=$?; trap - EXIT; set +e
  rm -f "$dest/$name.part"
  if [ $code != 0 ]; then
    rm -f "$dest/$name"; echo "$(date) FAILED" >> "$dest/backup.log"
    notify '這次沒有備份到 D 槽。'
  fi
  # When the VM cannot be reached this says nothing: the backup above failed too, and said so.
  altare=$(vm 'last=$(grep " OK " ~/pal-bridge-data/offsite.log | tail -n 1 | cut -d" " -f1)
[ $(($(date +%s) - $(date -d "${last:-1970-01-01}" +%s))) -lt 86400 ] || echo stale')
  [ "$altare" != stale ] || notify '超過一天沒有備份到 Altare。'
  exit $code
}
trap finish EXIT

vm 'sh ~/pal-bridge/deploy/snapshot.sh' > "$dest/$name.part"

# First line: checksum. The rest: the database.
want=$(head -n 1 "$dest/$name.part")
tail -n +2 "$dest/$name.part" > "$dest/$name"
got=$(sha256sum < "$dest/$name" | cut -c1-64)
[ "$want" = "$got" ] || { echo "checksum differs" >&2; exit 1; }
ls -1 "$dest"/hc-*.db | sort -r | tail -n +8 | while read -r old; do rm -f "$old"; done
echo "$(date) OK $name $(wc -c < "$dest/$name") bytes" >> "$dest/backup.log"
