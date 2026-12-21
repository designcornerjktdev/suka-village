#!/bin/bash
# Daily production backup (docs/DEPLOY.md §8). The running copy lives on the
# VPS at /home/suka/suka-village/backup.sh; keep the two the same.
# The database login is in .backup.cnf on the server, never in this repo.
set -euo pipefail
umask 077
APP=/home/suka/suka-village
OUT=$APP/backup
DB=suka_village
D=$(date +%F)

mysqldump --defaults-extra-file="$APP/.backup.cnf" \
  --single-transaction "$DB" | gzip > "$OUT/db-$D.sql.gz.tmp"
mv "$OUT/db-$D.sql.gz.tmp" "$OUT/db-$D.sql.gz"

tar czf "$OUT/uploads-$D.tgz" -C "$APP" uploads
tar czf "$OUT/secrets-$D.tgz" -C "$APP" .env keys cron.sh

find "$OUT" -type f -mtime +14 -delete
echo "$(date) backup OK"
