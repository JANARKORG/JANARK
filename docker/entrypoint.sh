#!/bin/sh
set -eu

# When started as root (default image user), fix volume ownership then drop to nextjs.
# Host `docker cp` into /data often leaves files owned by the host UID → SQLITE_READONLY.
if [ "$(id -u)" = "0" ]; then
  mkdir -p /data /app/apps/web/public/uploads
  chown -R nextjs:nodejs /data /app/apps/web/public/uploads
  if [ -f /data/janark.db ]; then
    chown nextjs:nodejs /data/janark.db
    chmod 664 /data/janark.db
  fi
  exec runuser -u nextjs -- "$0" "$@"
fi

mkdir -p /data /app/apps/web/public/uploads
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
if ! ./node_modules/.bin/prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code; then
  echo "[janark] schema check failed. Review the database before deploying." >&2
  exit 1
fi

# Prisma schema diffs cannot verify custom consent triggers or migration history.
if [ "$(node scripts/sqlite-preflight.mjs "${DATABASE_URL#file:}")" != "migration-managed-current" ]; then
  echo "[janark] database preflight failed. Check migration history and consent triggers." >&2
  exit 1
fi

echo "[janark] starting Next.js (@janark/web) on :${PORT:-3000}"
cd /app/apps/web
exec /app/node_modules/.bin/next start -H "${HOSTNAME:-0.0.0.0}" -p "${PORT:-3000}"
