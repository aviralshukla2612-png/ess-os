#!/usr/bin/env bash
# scripts/restore.sh
# Safe verified SQLite restore with pre-restore snapshot and WAL cleanup.
set -euo pipefail

DB_PATH="${DB_PATH:-./production-data/production.db}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
CONTAINER_NAME="${CONTAINER_NAME:-ess-os-app}"

if [ $# -lt 1 ]; then
    echo "Usage: ./scripts/restore.sh <backup_file_path>" >&2
    exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "$BACKUP_FILE" ]; then
    echo "Error: Backup file not found at $BACKUP_FILE" >&2
    exit 1
fi

echo "Verifying backup integrity before touching live DB..."
INTEGRITY="$(sqlite3 "$BACKUP_FILE" "PRAGMA integrity_check;")"
if [ "$INTEGRITY" != "ok" ]; then
    echo "CRITICAL: Refusing to restore corrupted backup ($INTEGRITY)" >&2
    exit 1
fi

echo "WARNING: This will overwrite $DB_PATH."
read -p "Are you sure you want to continue? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Restore aborted."
    exit 1
fi

echo "Stopping ${CONTAINER_NAME} container..."
docker stop "$CONTAINER_NAME" || true

if [ -f "$DB_PATH" ]; then
    mkdir -p "$BACKUP_DIR"
    PRE_RESTORE="${BACKUP_DIR}/pre_restore_$(date +"%Y%m%d_%H%M%S").db"
    sqlite3 "$DB_PATH" ".backup '$PRE_RESTORE'" || cp "$DB_PATH" "$PRE_RESTORE"
    echo "Pre-restore safety snapshot saved to $PRE_RESTORE"
fi

rm -f "${DB_PATH}-wal" "${DB_PATH}-shm"
cp "$BACKUP_FILE" "$DB_PATH"
chmod 640 "$DB_PATH"

echo "Starting ${CONTAINER_NAME} container..."
docker start "$CONTAINER_NAME"

echo "Restore complete!"
