#!/bin/bash
set -euo pipefail
umask 077
cd /opt/janark-trial
test "$(date +%s)" -lt "$(date -d 2027-01-25T18:30:00Z +%s)"
export PORT=3017
docker compose version || DEBIAN_FRONTEND=noninteractive apt-get install -y docker-compose-v2
d=/etc/janark-trial
if ! test -d "$d"; then
 mkdir -m700 "$d"
 for n in app-password root-password; do openssl rand -hex 32 > "$d/$n"; done
 openssl req -new -newkey rsa:3072 -nodes -x509 -days 3650 -subj /CN=JanarkPreviewCA -keyout "$d/ca.key" -out "$d/ca.pem" 2>/dev/null
 openssl req -new -newkey rsa:3072 -nodes -subj /CN=mongo -keyout "$d/server.key" -out "$d/server.csr" 2>/dev/null
 printf 'subjectAltName=DNS:mongo\nextendedKeyUsage=serverAuth,clientAuth\n' >"$d/extensions"
 openssl x509 -req -in "$d/server.csr" -CA "$d/ca.pem" -CAkey "$d/ca.key" -CAcreateserial -days 365 -extfile "$d/extensions" -out "$d/server.crt"
 cat "$d/server.key" "$d/server.crt" >"$d/server.pem"
 chmod 444 "$d"/{app-password,root-password,ca.pem,server.pem}
 for k in DOCKER_PHONE_HASH_SALT DOCKER_IP_HASH_SALT DOCKER_HUMAN_TOKEN_SECRET; do echo "$k=$(openssl rand -hex 32)"; done >"$d/env"
 echo JANARK_DB_SECRET_DIR="$d" >>"$d/env"
fi
dc(){ docker compose -p janarktrial --env-file "$d/env" -f docker-compose.yml -f docker-compose.sandbox.yml "$@"; }
dc config --quiet
dc build app
dc up -d mongo
dc run --rm --no-deps --entrypoint sh app -ec '
umask 077
if ! test -e /data/sandbox.db; then
 (set -C; : >/data/sandbox.db)
 ./node_modules/.bin/prisma migrate deploy
fi
test "$(node scripts/sqlite-preflight.mjs /data/sandbox.db)" = migration-managed-current'
dc up -d app
probe(){
  curl --max-time 10 -fsS -H 'Host: janark.org' -H 'X-Forwarded-Proto: https' "http://127.0.0.1:3017$1"
}
for n in {1..45}; do
 if probe /api/capabilities >"$d/status"; then break; fi
 sleep 2
done
python3 -c 'import json,sys; f=json.load(open(sys.argv[1]))["features"]; assert all(f[k] for k in ["auth","publicWrites","publishing","reports","voting","comments","follows"]) and not f["moderation"]' "$d/status"
probe /unreleased/login >"$d/page"
grep -q 'Temporary\|temporary' "$d/page"
test "$(curl -s -X POST -o /dev/null -w '%{http_code}' http://127.0.0.1:3017/api/auth/phone/request)" = 403
docker exec janark-public caddy validate --config /etc/caddy/Caddyfile
echo "Sandbox staged on loopback only. Public traffic remains unchanged."
