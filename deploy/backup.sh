#!/bin/sh
# Copies the database to the backup bucket, and brings a copy back.
#   backup nightly         every night at 20:30 UTC, which is 02:00 in India
#   backup now             straight away
#   backup list            what is in the bucket
#   backup restore <name>  replaces the database. Stop the app first.
set -eu

store="store:$BACKUP_BUCKET"
days_kept=30
file=/tmp/settle.dump

save() {
  name="settle-$(date -u +%Y-%m-%d-%H%M%S).dump"
  pg_dump --format=custom --file="$file" &&
    rclone copyto "$file" "$store/$name" &&
    echo "Saved $name" &&
    rclone delete "$store" --include "settle-*.dump" --min-age "${days_kept}d"
}

# Restores next to the current database and then swaps the two, so a bad backup
# changes nothing and the old data stays available.
restore() {
  old="settle_before_$(date -u +%Y%m%d%H%M%S)"
  rclone copyto "$store/$1" "$file"
  dropdb --if-exists settle_restored
  createdb settle_restored
  pg_restore --exit-on-error --no-owner --dbname=settle_restored "$file"
  psql --dbname=postgres --quiet --single-transaction --set=ON_ERROR_STOP=1 <<SQL
ALTER DATABASE settle RENAME TO $old;
ALTER DATABASE settle_restored RENAME TO settle;
SQL
  echo "Restored $1. The previous data is in the database $old."
}

case "${1:-}" in
  now) save ;;
  list) rclone lsl "$store" ;;
  restore) restore "${2:?Which backup? See: backup list}" ;;
  nightly)
    while true; do
      now=$(date +%s)
      next=$((now / 86400 * 86400 + 73800))
      [ "$next" -gt "$now" ] || next=$((next + 86400))
      sleep $((next - now))
      until save; do
        echo "The backup failed. Trying again in 10 minutes." >&2
        sleep 600
      done
    done
    ;;
  *)
    echo "Usage: backup now | list | restore <name> | nightly" >&2
    exit 1
    ;;
esac
