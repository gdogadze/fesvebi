#!/usr/bin/env bash
# Restores the newest backup into an empty Postgres and fails if that does not work.
# Usage: restore-test.sh <environment>
set -euo pipefail

environment=$1
: "${GPG_PRIVATE_KEY:?}" "${GPG_PASSPHRASE:?}" "${S3_ENDPOINT:?}" "${S3_BUCKET:?}"
MAX_AGE_HOURS=48

workdir=$(mktemp -d)
export GNUPGHOME="$workdir/gnupg"
mkdir -m 700 "$GNUPGHOME"
container=""
cleanup() {
  [ -z "$container" ] || docker stop "$container" >/dev/null
  rm -rf "$workdir"
}
trap cleanup EXIT

# Names start with a UTC timestamp, so the last one is the newest. Listing nothing is an error
# for the AWS CLI; the check below explains it better.
objects=$(aws s3 ls --endpoint-url "$S3_ENDPOINT" "s3://$S3_BUCKET/$environment/") || true
key=$(awk '{print $4}' <<<"$objects" | sort | tail -n 1)
[ -n "$key" ] || { echo "No backup found for $environment" >&2; exit 1; }

taken=${key%%.*}
oldest_allowed=$(python3 -c "from datetime import datetime, timedelta, timezone as z; print((datetime.now(z.utc) - timedelta(hours=$MAX_AGE_HOURS)).strftime('%Y-%m-%dT%H%M%SZ'))")
[[ $taken > $oldest_allowed ]] || { echo "Newest backup is too old: $key" >&2; exit 1; }

aws s3 cp --only-show-errors --endpoint-url "$S3_ENDPOINT" "s3://$S3_BUCKET/$environment/$key" "$workdir/backup.gpg"
printf '%s\n' "$GPG_PRIVATE_KEY" | gpg --batch --quiet --import

container=$(docker run --rm -d -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17.12-alpine)
# Over TCP, because during initialisation the server answers on its socket only.
for _ in $(seq 60); do
  docker exec "$container" pg_isready -q -h 127.0.0.1 -U postgres && break
  sleep 0.5
done

printf '%s' "$GPG_PASSPHRASE" >"$workdir/passphrase"
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$workdir/passphrase" \
  --decrypt "$workdir/backup.gpg" |
  docker exec -i "$container" pg_restore -U postgres -d postgres \
    --clean --if-exists --no-owner --no-privileges --exit-on-error

query() { docker exec "$container" psql -U postgres -tAc "$1"; }
migrations=$(query 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL')
tables=$(query "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
[ "$migrations" -gt 0 ] || { echo "The restored database has no migrations" >&2; exit 1; }
echo "Restored $environment/$key: $tables tables, $migrations migrations"
