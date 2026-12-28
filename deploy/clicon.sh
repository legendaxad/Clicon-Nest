#!/usr/bin/env bash
# Runs Clicon on the legendaxad.org server. As the "deploy" user, in this folder:
#
#   ./clicon.sh env      first time: asks for the MongoDB Atlas address, makes the secrets
#   ./clicon.sh up       download the newest images and (re)start Clicon
#   ./clicon.sh use      go back to an older image: ./clicon.sh use api 1a2b3c4 (or web, or latest)
#   ./clicon.sh deploy   git pull, then up (GitHub Actions runs this after a merge)
#   ./clicon.sh seed     WIPE the Clicon database and load the demo data
#   ./clicon.sh cert     get the HTTPS certificate (needs the two DNS records)
#   ./clicon.sh nginx    connect the two addresses in the live site's Nginx (reload, no restart)
#   ./clicon.sh status   containers, memory and both addresses
#   ./clicon.sh logins   show the demo logins
#   ./clicon.sh remove   take Clicon off this server; the live site stays
#
# First deploy, in this order: env, up, seed, cert, nginx.
set -euo pipefail
cd "$(dirname "$0")"

GIS="${GIS_PATH:-/opt/gis}"
WEB=clicon.legendaxad.org
API=api-clicon.legendaxad.org
TEMPLATE="$GIS/nginx/templates/clicon.conf.template"

log() { printf '==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
gis() { "$GIS/scripts/dc.sh" "$@" </dev/null; }
need_env() { [[ -f .env.prod ]] || die "run ./clicon.sh env first"; }
random() { openssl rand -hex "$1"; }

# Renders the templates and tests them. Nginx keeps its old settings unless the test passes.
reload_nginx() {
  gis exec -T nginx sh -c '/docker-entrypoint.d/20-envsubst-on-templates.sh >/dev/null && nginx -t -q && nginx -s reload'
}

cmd_env() {
  [[ ! -f .env.prod ]] || die ".env.prod already exists (edit it with nano .env.prod)"
  local uri
  echo "Paste the MongoDB Atlas address (mongodb+srv://user:password@...). It stays hidden:"
  read -rs uri
  [[ "$uri" != *"<"* ]] || die "replace <db_password> with the real password first"
  [[ "$uri" =~ ^(mongodb(\+srv)?://[^:@/]+:[^@/]+@[^/?]+)(/([^?]*))?([?].*)?$ ]] \
    || die "that does not look right. It should be mongodb+srv://user:password@host/..."
  # Atlas leaves the database name out
  uri="${BASH_REMATCH[1]}/${BASH_REMATCH[4]:-clicon}${BASH_REMATCH[5]}"
  umask 077
  cat > .env.prod <<EOF
NODE_ENV=production
PORT_API=3007
PORT_BATCH=3008
MONGO_PROD='$uri'
SECRET_TOKEN=$(random 32)
CORS_ORIGINS=https://$WEB
STALE_ORDER_HOURS=72
WEB_URL=https://$WEB
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
ANTHROPIC_API_KEY=
MAIL_HOST=
MAIL_PORT=587
MAIL_USER=
MAIL_PASS=
MAIL_FROM=Clicon <no-reply@$WEB>
EOF
  cat > .env.seed <<EOF
SEED_ADMIN_PASSWORD=$(random 10)
SEED_SELLER_PASSWORD=$(random 6)
SEED_BUYER_PASSWORD=$(random 6)
EOF
  log "saved .env.prod and .env.seed (only this user can read them)"
}

cmd_up() {
  need_env
  docker network inspect gis-prod_edge >/dev/null 2>&1 || die "the live site's network is missing: is the live site running?"
  # .env only holds the versions chosen with "use"
  [[ ! -s .env ]] || log "not on latest: $(xargs <.env). Undo with ./clicon.sh use api|web latest"
  docker compose pull --quiet
  docker compose up -d --wait --wait-timeout 180 || die "Clicon did not start: docker compose logs --tail 50"
  docker image prune -f >/dev/null
  docker compose ps
}

cmd_use() {
  local app="${1:-}" tag="${2:-}" key
  case "$app" in
    api) key=API_TAG ;;
    web) key=WEB_TAG ;;
    *) die "for example: ./clicon.sh use api 1a2b3c4" ;;
  esac
  [[ "$tag" =~ ^(latest|[0-9a-f]{7})$ ]] || die "the version is the first 7 characters of a commit on master, or latest"
  need_env
  docker pull --quiet "ghcr.io/legendaxad/clicon-$app:$tag" || die "there is no image for $tag, nothing changed"
  touch .env
  sed -i "/^$key=/d" .env
  [[ "$tag" == latest ]] || echo "$key=$tag" >>.env
  cmd_up
}

cmd_deploy() {
  # Both projects can deploy at the same moment: the second one waits.
  exec 9>"$HOME/.clicon-deploy.lock"
  flock -w 600 9 || die "another deploy is still running"
  git pull --ff-only --quiet
  exec ./clicon.sh up
}

cmd_seed() {
  need_env
  local answer
  read -rp "This wipes the Clicon database and loads the demo data. Type yes: " answer
  [[ "$answer" == yes ]] || die "stopped, nothing changed"
  docker compose run --rm -T --no-deps --env-from-file .env.seed -e SEED_RESET=yes \
    clicon-api node dist/seed/apps/clicon-api/seed/seed.js </dev/null
  cmd_logins
}

cmd_logins() {
  [[ -f .env.seed ]] || die "run ./clicon.sh env first"
  # shellcheck disable=SC1091
  ( . ./.env.seed
    echo "admin   admin@gmail.com           $SEED_ADMIN_PASSWORD   (keep this one private)"
    echo "seller  northgate@example.com     $SEED_SELLER_PASSWORD"
    echo "buyer   emma.larsson@example.com  $SEED_BUYER_PASSWORD" )
}

cmd_cert() {
  local host addr main
  main="$(getent ahostsv4 legendaxad.org | awk 'NR==1 {print $1}')"
  for host in "$WEB" "$API"; do
    addr="$(getent ahostsv4 "$host" | awk 'NR==1 {print $1}')" || true
    [[ -n "$addr" ]] || die "$host has no DNS record yet. Add it at Namecheap and wait a few minutes"
    [[ "$addr" == "$main" ]] || die "$host points to $addr, but this server is $main. Fix the record at Namecheap"
  done
  # Answered through the running Nginx, so the live site is not stopped. A test run comes first.
  # The live site's renew job also renews this certificate.
  local args=(certonly --webroot -w /var/www/certbot --cert-name "$WEB" -d "$WEB" -d "$API"
    --key-type ecdsa --non-interactive --agree-tos --keep-until-expiring)
  log "test run"
  gis run --rm -T certbot "${args[@]}" --dry-run
  log "real certificate"
  gis run --rm -T certbot "${args[@]}"
}

cmd_nginx() {
  gis run --rm --no-deps -T --entrypoint sh certbot -c "test -s /etc/letsencrypt/live/$WEB/fullchain.pem" \
    || die "no certificate yet: run ./clicon.sh cert first (Nginx would not start without it)"
  cp nginx/clicon.conf.template "$TEMPLATE"
  chmod 644 "$TEMPLATE"
  if ! reload_nginx; then
    rm -f "$TEMPLATE"
    gis exec -T nginx rm -f /etc/nginx/conf.d/clicon.conf
    die "Nginx refused the settings, so they were removed again. The live site was not affected"
  fi
  log "https://$WEB is connected"
}

cmd_status() {
  docker compose ps
  docker stats --no-stream --format 'table {{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}'
  free -m
  local url
  for url in "https://legendaxad.org/" "https://$WEB/" "https://$API/"; do
    printf '%s  %s\n' "$(curl -s -o /dev/null -m 10 -w '%{http_code}' --resolve "$(cut -d/ -f3 <<<"$url"):443:127.0.0.1" "$url" || true)" "$url"
  done
}

cmd_remove() {
  local answer
  read -rp "This removes Clicon and its uploaded pictures from this server. Type yes: " answer
  [[ "$answer" == yes ]] || die "stopped, nothing changed"
  rm -f "$TEMPLATE"
  gis exec -T nginx rm -f /etc/nginx/conf.d/clicon.conf
  reload_nginx
  # Without this, renewing would fail for a name that no longer points here.
  gis run --rm -T certbot delete --cert-name "$WEB" --non-interactive || true
  docker compose down --volumes
  log "Clicon is removed. The Atlas database and the Namecheap records are still there"
}

case "${1:-}" in
  env | up | use | deploy | seed | cert | nginx | status | logins | remove) "cmd_$1" "${@:2}" ;;
  *) sed -n '2,17p' "$0"; exit 2 ;;
esac
