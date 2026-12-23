#!/usr/bin/env bash
set -euo pipefail

# KaamSetu PostgreSQL Backup & Restore Drill (Issue #115)
if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
DUMP_FILE="$BACKUP_DIR/kaamsetu-$STAMP.dump"

echo "1. Creating PostgreSQL custom-format backup: $DUMP_FILE"
pg_dump --format=custom --no-owner --no-acl --file="$DUMP_FILE" "$DATABASE_URL"

echo "2. Verifying backup archive integrity (pg_restore --list)"
pg_restore --list "$DUMP_FILE" | head -n 25

echo "3. To execute full scratch restore drill:"
echo "   createdb kaamsetu_restore_drill && pg_restore --dbname=kaamsetu_restore_drill --no-owner --no-acl $DUMP_FILE"
