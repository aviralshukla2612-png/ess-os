#!/usr/bin/env bash
# scripts/backup.sh
# Safe online SQLite backup with PRAGMA integrity_check and 14-day retention pruning.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
DB_PATH="${DB_PATH:-./production-data/production.db}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
BACKUP_FILE="${BACKUP_DIR}/ess_os_${TIMESTAMP}.db"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ ! -f "$DB_PATH" ]; then
    echo "Error: Database file not found at $DB_PATH" >&2
    exit 1
fi

echo "Creating online SQLite snapshot from $DB_PATH..."
sqlite3 "$DB_PATH" ".timeout 5000" ".backup '$BACKUP_FILE'"
chmod 600 "$BACKUP_FILE"

echo "Verifying backup integrity..."
INTEGRITY="$(sqlite3 "$BACKUP_FILE" "PRAGMA integrity_check;")"
if [ "$INTEGRITY" != "ok" ]; then
    echo "CRITICAL: Backup failed integrity_check: $INTEGRITY" >&2
    rm -f "$BACKUP_FILE"
    exit 1
fi

echo "Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -maxdepth 1 -type f -name "ess_os_*.db" -mtime "+${RETENTION_DAYS}" -delete

echo "Backup verified and stored at $BACKUP_FILE"
