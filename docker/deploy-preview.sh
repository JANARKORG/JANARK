#!/bin/bash
set -euo pipefail
umask 077
cd /opt/janark
docker compose version || DEBIAN_FRONTEND=noninteractive apt-get install -y docker-compose-v2
d=/etc/janark-preview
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
dc(){ docker compose -p janarkpreview --env-file "$d/env" -f docker-compose.yml -f docker-compose.preview.yml "$@"; }
dc config --quiet
dc build app
dc up -d mongo
dc run --rm --no-deps --entrypoint sh app -ec '
umask 077
if ! test -e /data/janark.db; then
 (set -C; : >/data/janark.db)
 ./node_modules/.bin/prisma migrate deploy
fi
test "$(node scripts/sqlite-preflight.mjs /data/janark.db)" = migration-managed-current'
dc up -d app
for n in {1..45}; do
 if curl -fsS -H 'X-Forwarded-Proto: https' http://127.0.0.1:3000/api/capabilities > "$d/status"; then break; fi
 sleep 2
done
python3 -c 'import json,sys; f=json.load(open(sys.argv[1]))["features"]; assert len(f)==19 and all(v is False for v in f.values())' "$d/status"
get(){ curl --max-time 20 -fsS -H 'Host: janark.org' -H 'X-Forwarded-Proto: https' "http://127.0.0.1:3000$1" >"$d/page"; }
get /
grep -q 'href="/unreleased"' "$d/page"
get /unreleased
get '/api/feed?limit=5'
test "$(curl -s -X POST -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/auth/phone/request)" = 405
if ! docker network inspect janarkpreview_default --format '{{range .Containers}}{{println .Name}}{{end}}'|grep -qx janark-public; then docker network connect janarkpreview_default janark-public; fi
docker exec janark-public wget -q -O /dev/null --header='X-Forwarded-Proto: https' http://app:3000/unreleased
test -e "$d/static" || cp /srv/JanarkCaddyfile "$d/static"
cat docker/Caddyfile.preview >/srv/JanarkCaddyfile
if ! docker exec janark-public caddy reload --config /etc/caddy/Caddyfile; then
 cat "$d/static" >/srv/JanarkCaddyfile
 exit 1
fi
echo PREVIEW-READY
