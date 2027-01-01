#!/bin/sh
set -eu
umask 077
export UPLOAD_DIR="${UPLOAD_DIR:-/var/lib/janark/uploads}"

# When started as root (default image user), fix volume ownership then drop to nextjs.
# Host `docker cp` into /data often leaves files owned by the host UID → SQLITE_READONLY.
if [ "$(id -u)" = "0" ]; then
  mkdir -p /data /var/lib/janark/uploads
  for file in /data/janark.db /data/janark.db-wal /data/janark.db-shm /data/janark.db-journal; do
    if [ -L "$file" ]; then echo "[janark] refusing linked database file" >&2; exit 1; fi
    if [ -f "$file" ]; then chmod 600 "$file"; fi
  done
  chown -R nextjs:nodejs /data /var/lib/janark/uploads
  chmod 700 /data /var/lib/janark/uploads
  exec runuser -u nextjs -- "$0" "$@"
fi

mkdir -p /data /var/lib/janark/uploads
export DATABASE_URL="${DATABASE_URL:-file:/data/janark.db}"

cd /app
case "$DATABASE_URL" in
  file:/*) ;;
  *) echo "[janark] expected an absolute SQLite file URL" >&2; exit 1 ;;
esac
if [ ! -s "${DATABASE_URL#file:}" ]; then
  echo "[janark] provision the SQLite database before starting" >&2
  exit 1
fi
if [ "${NEXT_PUBLIC_JANARK_TRIAL_MODULES:-0}" = 1 ]; then
  # Compare against the complete core and extension migrations, including triggers.
  node scripts/sandbox-modules.mjs
else
if ! ./node_modules/.bin/prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code; then
  echo "[janark] schema check failed. Review the database before deploying." >&2
  exit 1
fi

# Prisma schema diffs cannot verify custom consent triggers or migration history.
if [ "$(node scripts/sqlite-preflight.mjs "${DATABASE_URL#file:}")" != "migration-managed-current" ]; then
  echo "[janark] database preflight failed. Check migration history and consent triggers." >&2
  exit 1
fi

fi

echo "[janark] starting Next.js (@janark/web) on :${PORT:-3000}"
cd /app/apps/web
exec /app/node_modules/.bin/next start -H "${HOSTNAME:-0.0.0.0}" -p "${PORT:-3000}"
