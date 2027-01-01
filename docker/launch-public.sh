#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(git rev-parse HEAD)" = 2c0ebbddcbc295ee34d0172f1edae89eb0b6f399
mkdir -p /srv/janark-public
cp apps/web/public/logo/{JanarkNLogoBlueWithMen.png,janark-favicon.png} /srv/janark-public/
python3 - <<'PY'
import json,html
from pathlib import Path
data=json.load(open('config/templates.json'))
b=data['brand']
h=html.escape
items=''.join('<li><strong>'+h(i['title'])+'</strong><br>'+h(i['body'])+'</li>' for i in data['landing']['pillars'])
Path('/srv/janark-public/index.html').write_text('''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Janark · Coming soon</title><link rel="canonical" href="https://janark.org/"><link rel="icon" href="/janark-favicon.png"><style>
*{box-sizing:border-box}body{margin:0;border-top:6px solid #e9b84a;background:#fffdf5;color:#153653;font:17px/1.6 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:7vh 6vw}header{display:flex;align-items:center;gap:14px;font:bold 32px Georgia,serif}img{width:72px;height:72px;object-fit:contain}small{display:block;margin-top:6vh;letter-spacing:.16em;text-transform:uppercase;font-weight:bold;color:#865900}h1{font:600 clamp(34px,5.2vw,66px)/1.08 Georgia,serif;letter-spacing:-.035em;margin:.4em 0}p{max-width:58ch;color:#263b50;font-size:19px}ul{list-style:none;padding:26px 0;border-block:1px solid #15365330;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:22px;margin:36px 0}li{font-size:15px}strong{font: bold 22px Georgia,serif}a{color:#153653;font-weight:650;text-underline-offset:5px}a:hover{color:#865900}
</style></head><body><main><header><img src="/JanarkNLogoBlueWithMen.png" alt="">Janark</header><small>Coming soon</small><h1>'''+h(b['tagline'])+'</h1><p>'+h(b['support'])+'</p><ul>'+items+'''</ul><a href="https://github.com/JANARKORG/JANARK">View source on GitHub →</a></main></body></html>''')
PY
cat >/srv/JanarkCaddyfile <<'EOF'
www.janark.org {
 redir https://janark.org{uri} permanent
}
janark.org {
 root * /srv
 encode gzip
 header {
  X-Content-Type-Options nosniff
  Referrer-Policy no-referrer
  Content-Security-Policy "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
 }
 file_server
}
EOF
docker run --rm --network none -v /srv/JanarkCaddyfile:/etc/caddy/Caddyfile:ro caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile
docker run -d --name janark-public --restart unless-stopped -p 80:80 -p 443:443 -v /srv/JanarkCaddyfile:/etc/caddy/Caddyfile:ro -v /srv/janark-public:/srv:ro -v janark_public_data:/data -v janark_public_config:/config caddy:2-alpine
