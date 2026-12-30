#!/usr/bin/env bash
# Dumps the application schema, encrypts it with the public key and stores it.
# Usage: backup.sh <environment>
set -euo pipefail

environment=$1
: "${DATABASE_URL:?}" "${GPG_PUBLIC_KEY:?}" "${S3_ENDPOINT:?}" "${S3_BUCKET:?}"

workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT
printf '%s\n' "$GPG_PUBLIC_KEY" >"$workdir/public.asc"

# The dump is encrypted as it is produced, so it never touches the disk unencrypted.
# `public` holds everything the app owns; Supabase recreates its own schemas. With a schema named,
# pg_dump leaves extensions out, but the index on the names of schools needs pg_trgm.
docker run --rm --network host -e DATABASE_URL \
  -v "$PWD/infra/supabase-ca.crt:/infra/supabase-ca.crt:ro" \
  postgres:17.12-alpine \
  sh -c 'pg_dump --format=custom --schema=public --extension=pg_trgm --no-owner --no-privileges "$DATABASE_URL"' |
  gpg --batch --trust-model always --recipient-file "$workdir/public.asc" \
    --encrypt --output "$workdir/backup.gpg"

key="$environment/$(date -u +%Y-%m-%dT%H%M%SZ).dump.gpg"
aws s3 cp --only-show-errors --endpoint-url "$S3_ENDPOINT" "$workdir/backup.gpg" "s3://$S3_BUCKET/$key"
echo "Stored $key ($(wc -c <"$workdir/backup.gpg" | tr -d ' ') bytes)"
