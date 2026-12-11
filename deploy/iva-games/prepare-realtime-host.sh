#!/usr/bin/env bash
# Run once as the administrator of an already active Iva Games host.
set -euo pipefail
umask 077
source="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
runtime=/opt/iva-games/deploy
config=/etc/iva-games
state=/var/lib/iva-games/activation
keys="$config/keys"
volume=iva-games-realtime-data
reviewed="${1:-}"
[[ $EUID == 0 && "$reviewed" =~ ^[0-9a-f]{40}$ ]] || { echo 'Run as root with the reviewed source commit.' >&2; exit 2; }
exec 9>"$state/release.lock"
flock -n 9 || { echo 'Release lock busy.' >&2; exit 75; }
test ! -e "$state/pending.json"
pinned="$(python3 - "$state/state.json" "$config/pins.json" <<'PY'
import json, re, sys
with open(sys.argv[1]) as file:
    state = json.load(file)
with open(sys.argv[2]) as file:
    pins = json.load(file)
if state["status"] != "ACTIVE" or set(pins["services"]) != {"platform", "chess"}:
    raise SystemExit("Expected the existing active chess/platform release")
for name in ("chess", "platform"):
    image = pins["services"][name]["image"]
    if not re.fullmatch(rf"ghcr\.io/decorum-guy/iva-games-{name}@sha256:[a-f0-9]{{64}}", image):
        raise SystemExit("Expected the pinned production images")
    print(image, end=" ")
PY
)"
read -r chess_image platform_image <<< "$pinned"
live_compose() {
  CHESS_IMAGE="$chess_image" PLATFORM_IMAGE="$platform_image" "$runtime/compose.sh" "$@"
}
if ! cmp -s "$runtime/Caddyfile" "$source/Caddyfile"; then
  existing="$(live_compose exec -T caddy caddy adapt --config - --adapter caddyfile < "$runtime/Caddyfile")"
  expected="$(live_compose exec -T caddy caddy adapt --config - --adapter caddyfile < "$source/Caddyfile")"
  [[ "$existing" == "$expected" ]] || {
    echo 'The live Caddyfile differs from the reviewed bootstrap configuration.' >&2
    exit 1
  }
fi
staged="$(mktemp -d "/run/iva-realtime-bootstrap.XXXXXX")"
cleanup() { rm -f -- "$staged/release.env" "$staged/activation.json"; rmdir -- "$staged"; }
trap cleanup EXIT
install -d -o root -g root -m 700 "$keys"
if [[ ! -e "$keys/platform-private.pem" && ! -e "$keys/trusted-public-keys.json" ]]; then
  docker run --rm --interactive --network none --user 0:0 \
    --mount "type=bind,src=$keys,dst=/keys" --entrypoint node "$platform_image" --input-type=module - /keys platform-v1 \
    < "$source/create-realtime-keys.mjs"
fi
test "$(stat -c '%u:%g:%a' "$keys/platform-private.pem")" = 0:1000:640
docker run --rm --network none --read-only \
  --mount "type=bind,src=$keys/platform-private.pem,dst=/private.pem,readonly" \
  --mount "type=bind,src=$keys/trusted-public-keys.json,dst=/public.json,readonly" --entrypoint node "$platform_image" -e '
  const fs = require("node:fs");
  const crypto = require("node:crypto");
  const privateKey = crypto.createPrivateKey(fs.readFileSync("/private.pem"));
  const derived = crypto.createPublicKey(privateKey).export({ type:"spki", format:"pem" }).toString();
  require("node:assert/strict").equal(derived, JSON.parse(fs.readFileSync("/public.json"))["platform-v1"]);
'
if ! docker volume inspect "$volume" >/dev/null 2>&1; then docker volume create "$volume" >/dev/null; fi
docker run --rm --network none --read-only --user 0:0 \
  --mount "type=volume,src=$volume,dst=/data,readonly,volume-nocopy" --entrypoint sh "$platform_image" \
  -ceu 'test -z "$(ls -A /data)"'
python3 - "$config" "$staged" <<'PY'
import json, sys
from pathlib import Path
config, stage = map(Path, sys.argv[1:])
settings = {
    "IVA_REALTIME_ENABLED": "true",
    "REALTIME_IMAGE": "iva-games-unset:realtime",
    "REALTIME_DATA_VOLUME": "iva-games-realtime-data",
    "REALTIME_PRIVATE_KEY_FILE": "/etc/iva-games/keys/platform-private.pem",
    "REALTIME_TRUSTED_KEYS_FILE": "/etc/iva-games/keys/trusted-public-keys.json",
    "REALTIME_KEY_ID": "platform-v1",
    "REALTIME_MAX_ROOMS": "1",
    "REALTIME_MAX_MATCHES": "1",
}
previous = (config / "release.env").read_text().splitlines()
(stage / "release.env").write_text("\n".join(
    [line for line in previous if line.partition("=")[0] not in settings] +
    [f"{name}={value}" for name, value in settings.items()]
) + "\n")
activation = json.loads((config / "activation.json").read_text())
activation["realtime_enabled"] = True
(stage / "activation.json").write_text(json.dumps(activation, indent=2) + "\n")
PY
CHESS_IMAGE="$chess_image" PLATFORM_IMAGE="$platform_image" IVA_RELEASE_ENV="$staged/release.env" \
  IVA_REALTIME_ENABLED=true "$source/compose.sh" config --quiet
live_compose exec -T caddy caddy validate --config - --adapter caddyfile < "$source/Caddyfile.realtime"

previous="$(mktemp -d "$state/realtime-host-before.XXXXXX")"
cp -a -- "$runtime" "$previous/deploy"
cp -a -- "$config/release.env" "$config/activation.json" "$previous/"
install -o root -g root -m 0755 "$source"/{activation.py,ci-deploy,compose.sh,backup.sh,restore-check.sh,drain-realtime.sh,verify-pair.sh} "$runtime/"
install -o root -g root -m 0644 "$source"/{compose.yaml,compose.realtime.yaml,Caddyfile.realtime,drain-realtime.mjs,release-pair.mjs,chess-database-layout.mjs} "$runtime/"
install -o root -g root -m 0600 "$staged/release.env" "$config/release.env"
install -o root -g root -m 0600 "$staged/activation.json" "$config/activation.json"
printf 'REALTIME HOST STAGED %s\n' "$reviewed"
