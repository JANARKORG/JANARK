# janark.org hosting

AWS Lightsail in Mumbai, Ubuntu 24.04, instance `janark-prod`. Namecheap manages DNS.
The apex A record is `43.204.78.42`, the attached static address. The www CNAME is `janark.org.`.
Use Lightsail browser SSH. Public HTTP redirects to HTTPS. HTTPS accepts IPv4.
Do not detach the IP, publish a database port or use the development dataset.

## Public prelaunch site

The server checkout is /opt/janark at 2c0ebbddcbc295ee34d0172f1edae89eb0b6f399.
The initial provisioning script is reproduced in launch-public.sh for a fresh host at that revision.
It creates the static site in /srv/janark-public and uses /srv/JanarkCaddyfile.
The running container is janark-public. Preserve janark_public_data and janark_public_config.
Do not rerun initial provisioning on an existing instance.

    sudo docker ps
    sudo docker logs --tail 30 janark-public
    sudo tail -30 /var/log/janark-build.log
    curl -fsSI https://janark.org/
    curl -fsSI https://www.janark.org/

## Full application cutover

The optional docker-compose.edge.yml overlay is for a future application release.
Do not start both proxies on the same ports. Before switching, confirm the image build,
install Docker Compose v2, configure production secrets outside the checkout, activate a verified SMS provider,
provision private SQLite using reviewed migrations and authenticated TLS MongoDB,
and test encrypted backups and restores. Keep capability gates closed until release review.
Test the app through loopback first. Preserve the existing certificate volumes when switching proxies.
If checks fail, stop the new edge and start janark-public again. Do not remove volumes.

## Read-only preview

Run `docker/deploy-preview.sh` with Bash as root from the reviewed checkout on the existing server.
This uses the existing janark-public Caddy container and its certificate volumes.
The janarkpreview Compose project has separate storage. The web port is loopback only.
The script provisions secrets once in /etc/janark-preview. Protect this directory and renew the internal MongoDB server certificate before its one-year expiry.
Never copy local databases to this host. Only a missing database receives the initial migrations.
An existing database must pass preflight. Handle upgrades separately with backups.

The preview proxy blocks all methods except GET and HEAD and strips credentials.
The application refuses preview startup if SMS, workers or production capabilities are enabled.
Check from outside AWS with `node scripts/verify-public-preview.mjs`.
To restore the static page, run these commands as root without replacing the mounted file inode.

    cat /etc/janark-preview/static > /srv/JanarkCaddyfile
    docker exec janark-public caddy reload --config /etc/caddy/Caddyfile

Verify the static homepage and a 404 at /unreleased. Preserve all volumes.

## Temporary browser profiles

While JANARK_READ_ONLY_PREVIEW is enabled, the login page and modal offer a browser-local
Dev OTP exercise. The code is generated and checked on the device, lasts at most five minutes
and is discarded when the form closes or the profile is created. This is a UI demonstration,
never a security credential or proof of a phone number. It must not authorize a server request.

Only a random preview ID is saved under janark_preview_guest_v1. The ID is independent of
phone identities, sessions and drafts. The user can remove it in My preview. On the configured
public launch date at midnight in India the client expires the ID on its next check.
Turning off preview mode also clears it on the next visit. No data moves into real accounts.
Verify both /unreleased/login and the Try profile dialog. Invalid and replaced codes must fail.
Refresh after creation, verify the same ID appears, then remove the profile.

Before showing the Dev OTP, require an Indian mobile number. Strip spaces,
parentheses and hyphens, accept an optional 91 or +91 prefix and validate
the ten local digits. Discard the input on success. Keep just the final
two digits in component state while the code is visible. Changing the
number must clear the challenge. Never send this input to an API or use
it as an identity key. This flow does not establish phone ownership.
