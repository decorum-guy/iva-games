#!/usr/bin/env bash
# Rehydrate a verified backup into a NEW volume; run a non-delivering health check.
set -euo pipefail
umask 077
backup="${1:-}"
volume="${2:-}"
if [[ "$backup" != /* || ! "$volume" =~ ^iva-games-restore-[a-z0-9-]+$ ||
      ! -d "$backup/data" || -e "$backup/INCOMPLETE" ]]; then
  echo 'Usage: restore-check.sh /absolute/verified/backup iva-games-restore-new-name' >&2
  exit 2
fi
if docker volume inspect "$volume" >/dev/null 2>&1; then
  echo 'Restore volume already exists' >&2
  exit 1
fi
service="$(cat "$backup/service.txt")"
image="$(cat "$backup/image-reference.txt")"
[[ "$image" =~ ^ghcr.io/decorum-guy/iva-games-(chess|platform|realtime)@sha256:[0-9a-f]{64}$ ]]
[[ "$image" == *"iva-games-$service@sha256:"* ]]
docker image inspect "$image" >/dev/null
# Reserve names before either Docker request. A lost reply/timeout must still
# identify only our disposable verifier containers for bounded cleanup.
copy_container="${volume}-copy"
container="${volume}-runtime"
if ! existing_names="$(docker ps --all --filter "name=${volume}-" --format '{{.Names}}')"; then
  echo 'Could not inspect restore container names; refusing to start' >&2
  exit 1
fi
if [[ -n "$existing_names" ]]; then
  echo 'Restore container name already exists; refusing to touch it' >&2
  exit 1
fi
copy_started=false
keys=''
runtime_started=false
cleanup() {
  local result=$? names name
  trap - EXIT
  trap '' INT TERM
  if [[ "$copy_started" == true || "$runtime_started" == true ]]; then
    if names="$(timeout --foreground --kill-after=1s 3s docker ps --all --filter "name=${volume}-" --format '{{.Names}}')"; then
      while IFS= read -r name; do
        if [[ "$name" == "$copy_container" && "$copy_started" == true ||
              "$name" == "$container" && "$runtime_started" == true ]]; then
          timeout --foreground --kill-after=1s 5s docker rm --force "$name" >/dev/null 2>&1 || result=1
        fi
      done <<< "$names"
    else
      result=1
    fi
  fi
  if [[ -n "$keys" ]]; then rm -f -- "$keys/public.json"; rmdir -- "$keys"; fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

docker volume create "$volume" >/dev/null
copy_started=true
docker run --name "$copy_container" --rm --network none --user 0:0 \
  --mount "type=bind,src=$backup/data,dst=/backup,readonly" \
  --mount "type=volume,src=$volume,dst=/data" \
  --entrypoint sh "$image" -ceu 'cp -a /backup/. /data/; chown -R node:node /data'

args=()
case "$service" in
  chess)
    args=(--env PUBLIC_ORIGIN=https://chess.iva-games.pro
          --env OVERDRIVE_DATABASE_PATH=/data/overdrive.sqlite --env COLOSSUS_DATABASE_PATH=/data/colossus.sqlite
          --env WILDCARD_DATABASE_PATH=/data/wildcard.sqlite --env CHORUS_DATABASE_PATH=/data/chorus.sqlite
          --env CHIMERA_DATABASE_PATH=/data/chimera.sqlite --env SIGNAL_DATABASE_PATH=/data/signal.sqlite
          --env ECHO_DATABASE_PATH=/data/echo.sqlite --env VEIL_DATABASE_PATH=/data/veil.sqlite --env SYNCHRO_DATABASE_PATH=/data/synchro.sqlite
          --env MARKET_DATABASE_PATH=/data/market.sqlite --env SEAM_DATABASE_PATH=/data/seam.sqlite --env IMPOSTOR_DATABASE_PATH=/data/impostor.sqlite --env PARADOX_DATABASE_PATH=/data/paradox.sqlite --env UMBRA_DATABASE_PATH=/data/umbra.sqlite --env TWO_FACED_DATABASE_PATH=/data/two-faced.sqlite
          --env DOUBLES_DATABASE_PATH=/data/doubles.sqlite
          --env BORROWED_STRIKE_DATABASE_PATH=/data/borrowed-strike.sqlite)
    ;;
  platform)
    # An isolated, in-container health probe. No route or mail delivery.
    args=(--env PORTAL_ORIGIN=https://iva-games.pro --env MAIL_MODE=smtp
          --env SMTP_HOST=mail.invalid --env SMTP_FROM=restore@example.invalid --env TELEGRAM_ENABLED=false)
    ;;
  realtime)
    # Backups contain no platform private key. Use a disposable public key
    # for the isolated restore and leave the deployed key mounts untouched.
    keys="$(mktemp -d "/tmp/iva-restore-key.XXXXXX")"
    docker run --rm --network none --entrypoint node "$image" -e '
      const { publicKey } = require("node:crypto").generateKeyPairSync("ed25519");
      console.log(JSON.stringify({ restore:publicKey.export({type:"spki",format:"pem"}).toString() }));
    ' > "$keys/public.json"
    chmod 644 "$keys/public.json"
    args=(--env REALTIME_PUBLIC_ORIGIN=https://iva-games.pro
          --mount "type=bind,src=$keys/public.json,dst=/restore-key/public.json,readonly"
          --env REALTIME_TYAGA_TRUSTED_KEYS_FILE=/restore-key/public.json)
    ;;
esac
runtime_started=true
docker run --name "$container" -d --init --network none --read-only --tmpfs /tmp \
  --mount "type=volume,src=$volume,dst=/data" --health-interval 2s \
  --health-start-period 5s "${args[@]}" "$image" >/dev/null
for attempt in {1..25}; do
  health="$(docker inspect --format '{{.State.Status}}/{{.State.Health.Status}}' "$container")"
  if [[ "$health" != running/starting ]]; then break; fi
  sleep 2
done
test "$health" = running/healthy
docker exec -i "$container" node --input-type=module - "$service" <<'JS'
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
const registered = existsSync('/app/game-registry.json')
  ? JSON.parse(readFileSync('/app/game-registry.json', 'utf8')).games.filter(game => game.chess?.database).map(game => game.chess.database.file)
  : ['remorse.sqlite', 'overdrive.sqlite'];
const required = process.argv[2] === 'chess' ? registered : process.argv[2] === 'realtime' ? ['realtime.sqlite', 'tyaga/realtime.sqlite'] : ['platform.sqlite', 'platform-lab.sqlite'];
// Include every database present in old/new backups, while requiring this image's registered files.
const files = [...new Set([...required, ...readdirSync('/data').filter(name => name.endsWith('.sqlite'))])].map(name => '/data/' + name);
for (const path of files) {
  const db = new Database(path, {readonly: true, fileMustExist: true});
  assert.equal(db.pragma('integrity_check', {simple: true}), 'ok', path);
  assert.deepEqual(db.pragma('foreign_key_check'), [], path);
  db.close();
}
JS
docker stop --timeout 60 "$container" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$container")" = 0
printf 'Restore and isolated health passed for %s in %s\n' "$service" "$volume"
