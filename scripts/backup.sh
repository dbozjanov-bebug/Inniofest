#!/usr/bin/env bash
# Back up the QORGAN PostgreSQL database from the docker compose stack.
#
#   scripts/backup.sh [output-dir]            -> <dir>/qorgan-YYYYmmddTHHMMSSZ.dump (+ .sha256)
#   scripts/backup.sh --restore <file.dump>   -> restores into the running stack (destructive)
#
# The dump contains personal data (accounts, encrypted history, reports). Store it
# encrypted, in Kazakhstan, with the same retention rules as the database, and keep
# QORGAN_DATA_KEY separately: without it, encrypted history excerpts cannot be read.
set -euo pipefail

COMPOSE=(docker compose ${COMPOSE_ENV_FILE:+--env-file "$COMPOSE_ENV_FILE"})

if [[ "${1:-}" == "--restore" ]]; then
  file="${2:?usage: backup.sh --restore <file.dump>}"
  if [[ -f "$file.sha256" ]]; then
    (cd "$(dirname "$file")" && sha256sum -c "$(basename "$file").sha256")
  fi
  echo "Restoring $file into the running database (existing objects are replaced)..."
  "${COMPOSE[@]}" exec -T postgres pg_restore --clean --if-exists --no-owner -U qorgan -d qorgan < "$file"
  echo "Restore finished."
  exit 0
fi

out="${1:-./backups}"
mkdir -p "$out"
chmod 700 "$out"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$out/qorgan-$stamp.dump"
umask 077
"${COMPOSE[@]}" exec -T postgres pg_dump -U qorgan -d qorgan --format=custom --no-owner > "$file"
(cd "$out" && sha256sum "$(basename "$file")" > "$(basename "$file").sha256")
echo "Wrote $file ($(du -h "$file" | cut -f1))"
