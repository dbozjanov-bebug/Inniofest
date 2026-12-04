#!/usr/bin/env bash
# Restore drill against a running compose stack: create a marker account, back up,
# delete the account, restore, and check the account is back. Uses only the public API.
set -euo pipefail
BASE="${BASE:-http://localhost:8080}"
DIR="$(mktemp -d)"
trap 'rm -rf "$DIR"' EXIT
email="restore-drill-$(date +%s)@example.com"
pw="Basalt-Meadow-Lantern-41"

register() {
  curl -sf -c "$DIR/jar" -X POST "$BASE/api/v1/auth/register" -H 'content-type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$pw\",\"display_name\":\"Drill\",\"accept_privacy\":true,\"age_group\":\"adult\"}" >/dev/null
}
login_status() {
  curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/auth/login" -H 'content-type: application/json' \
    -d "{\"email\":\"$email\",\"password\":\"$pw\"}"
}

register
[[ "$(login_status)" == 200 ]] || { echo "FAIL: cannot log in after registering"; exit 1; }

"$(dirname "$0")/backup.sh" "$DIR/backups" >/dev/null
dump="$(ls "$DIR"/backups/*.dump)"

# Delete the account through the API (password + DELETE confirmation).
csrf="$(awk '$6=="qorgan_csrf"{print $7}' "$DIR/jar")"
curl -sf -b "$DIR/jar" -X POST "$BASE/api/v1/me/delete" -H 'content-type: application/json' -H "X-CSRF-Token: $csrf" \
  -d "{\"password\":\"$pw\",\"confirm\":\"DELETE\"}" >/dev/null
[[ "$(login_status)" == 401 ]] || { echo "FAIL: account still works after deletion"; exit 1; }

"$(dirname "$0")/backup.sh" --restore "$dump" >/dev/null
[[ "$(login_status)" == 200 ]] || { echo "FAIL: account not back after restore"; exit 1; }
echo "PASS: backup, delete, restore round trip ($(du -h "$dump" | cut -f1) dump)"
