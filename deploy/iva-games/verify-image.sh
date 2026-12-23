#!/usr/bin/env bash
# Isolated runtime and persistence smoke check for the exact candidate image.
set -euo pipefail
umask 077
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
if [[ "$IMAGE_KIND" == realtime ]]; then
  exec "$script_dir/verify-realtime-image.sh"
fi
read -r district_rules district_content bench_rules bench_content shift_rules shift_content knock_rules knock_content < <(
  cd "$script_dir/../.."
  node --experimental-strip-types --input-type=module -e 'import { expectedDistrictProfile as district, expectedTestBenchProfile as bench, expectedShiftProfile as shift, expectedKnockProfile as knock } from "./scripts/check-live-catalogue.mjs"; console.log(district.rulesVersion, district.contentVersion, bench.rulesVersion, bench.contentVersion, shift?.rulesVersion ?? "-", shift?.contentVersion ?? "-", knock.rulesVersion, knock.contentVersion);'
)
fixture_dir="$(mktemp -d)"
fixture="$fixture_dir/verify.mjs"
cleanup() {
  local result=$?
  if [[ "$result" != 0 ]]; then docker logs --tail 150 "$SMOKE_CONTAINER" >&2 || true; fi
  docker rm -f "$SMOKE_CONTAINER" >/dev/null 2>&1 || true
  docker volume rm "$SMOKE_VOLUME" >/dev/null 2>&1 || true
  rm -rf -- "$fixture_dir"
}
trap cleanup EXIT

docker volume create "$SMOKE_VOLUME" >/dev/null
if [[ "$IMAGE_KIND" == platform ]]; then
  docker run --rm --interactive --network none --read-only --user 0:0 \
    --mount "type=bind,src=$fixture_dir,dst=/keys" --entrypoint node "$IMAGE_TAG" \
    --input-type=module - /keys ci-platform < "$script_dir/create-realtime-keys.mjs" >/dev/null
fi

start_runtime() {
  local args=(
    --detach --name "$SMOKE_CONTAINER" --init --network none
    --read-only --tmpfs /tmp
    --mount "type=volume,src=$SMOKE_VOLUME,dst=/data"
    --health-interval 2s --health-start-period 5s --health-retries 10
    --env NODE_ENV=production
  )
  if [[ "$IMAGE_KIND" == chess ]]; then
    args+=(--env PUBLIC_ORIGIN=https://chess.iva-games.pro)
    local database_vars
    database_vars="$(python3 - "$script_dir/../../packages/game-registry/games.json" <<'PYENV'
import json, sys
for game in json.load(open(sys.argv[1]))['games']:
    database = game.get('chess', {}).get('database')
    if database:
        print(database['environment'] + '=/data/' + database['file'])
PYENV
    )"
    if [[ -n "$database_vars" ]]; then
      while IFS= read -r database_env; do args+=(--env "$database_env"); done <<< "$database_vars"
    fi
  else
    # Loopback only, without registration delivery channels or recipients.
    args+=(
      --env PORTAL_ORIGIN=https://iva-games.pro
      --env MAIL_MODE=disabled
      --env TELEGRAM_AUTH_ENABLED=false
      --env TELEGRAM_ENABLED=false
      --mount "type=bind,src=$fixture_dir/platform-private.pem,dst=/run/iva-keys/platform-private.pem,readonly"
      --env REALTIME_INTERNAL_ORIGIN=http://127.0.0.1:4331
      --env REALTIME_SIGNING_KEY_PATH=/run/iva-keys/platform-private.pem
      --env REALTIME_SIGNING_KEY_ID=ci-platform
      --env REALTIME_INTERNAL_URL=http://127.0.0.1:4320
      --env REALTIME_SIGNING_KEY_FILE=/run/iva-keys/platform-private.pem
      --env REALTIME_KEY_ID=ci-platform
      # Existing hosts may retain the retired gate; it must not select old rules.
      --env DISTRICT_TERRITORIAL_ENABLED=false
    )
  fi
  docker run "${args[@]}" "$IMAGE_TAG" >/dev/null
  test "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$SMOKE_CONTAINER")" = none
}

wait_healthy() {
  local state
  for attempt in {1..30}; do
    state="$(docker inspect --format '{{.State.Status}}/{{.State.Health.Status}}' "$SMOKE_CONTAINER")"
    if [[ "$state" == running/healthy ]]; then return 0; fi
    if [[ "$state" == exited/* || "$state" == dead/* || "$state" == */unhealthy ]]; then
      printf 'Runtime failed health check: %s\n' "$state" >&2
      return 1
    fi
    sleep 2
  done
  printf 'Runtime did not become healthy within 60 seconds.\n' >&2
  return 1
}

# Passed over stdin to Node in /app so imports resolve to runtime deps.
cat > "$fixture" <<'NODE'
// Expected source manifest is embedded as data, not copied into the image's assets.
const shiftManifest =
NODE
if [[ "$shift_rules" != '-' ]]; then
  cat "$script_dir/../../games/shift/assets-manifest.json" >> "$fixture"
else
  printf 'null\n' >> "$fixture"
fi
cat >> "$fixture" <<'NODE'
;
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { accessSync, constants, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';

const [kind, phase, districtRules, districtContent, benchRules, benchContent, shiftRules, shiftContent, knockRules, knockContent] = process.argv.slice(2);
assert.ok(['chess', 'platform'].includes(kind));
assert.ok(['initial', 'restored'].includes(phase));
assert.equal(process.env.NODE_ENV, 'production');
assert.notEqual(process.getuid(), 0, 'Application must run as a non-root user');
const base = kind === 'chess' ? 'http://127.0.0.1:4173' : 'http://127.0.0.1:4310';
const registry = JSON.parse(readFileSync('/app/game-registry.json', 'utf8'));
const chess = registry.games.filter(game => game.chess);
// Explicit transports: adding a registry entry never implies a legacy cookie API.
const bearerGames = new Set(['market', 'seam', 'impostor', 'wildcard', 'chorus', 'chimera', 'signal', 'echo', 'veil', 'synchro', 'paradox', 'tricky', 'umbra', 'two-faced', 'doubles', 'borrowed-strike', 'right-of-passage', 'fms']);
const marker = '/data/ci-persistence.json';
const persisted = phase === 'restored' ? JSON.parse(readFileSync(marker, 'utf8')) : null;
let colossusRoom = null;
const variantRooms = {};
const get = async (path, options = {}, expectedStatus = 200) => {
  const response = await fetch(new URL(path, base), {
    ...options, signal: AbortSignal.timeout(5000), redirect: 'error',
  });
  assert.equal(response.status, expectedStatus, `${path}: expected HTTP ${expectedStatus}`);
  return response;
};

const healthPaths = kind === 'chess'
  ? chess.filter(game => game.chess.health).map(game => game.chess.health.path)
  : ['/health/live', '/health/ready'];
for (const path of healthPaths) {
  const response = await get(path);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  const health = await response.json();
  assert.equal(health.ok, true);
  if (kind === 'platform') assert.equal(health.service, 'iva-platform');
  else {
    const expected = chess.find(game => game.chess.health?.path === path).chess.health;
    assert.equal(health.protocol, expected.protocol);
    assert.equal(health.rulesVersion, expected.rulesVersion);
  }
}

for (const path of kind === 'chess' ? ['/', ...chess.map(game => game.chess.route)] : ['/']) {
  const response = await get(path);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/);
  const html = await response.text();
  assert.ok(html.includes('id="root"'), `${path}: missing application root`);
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1]);
  assert.ok(assets.some(asset => asset.endsWith('.js')), `${path}: missing JavaScript bundle`);
  assert.ok(assets.some(asset => asset.endsWith('.css')), `${path}: missing stylesheet`);
  for (const asset of assets) {
    const target = new URL(asset, new URL(path, base));
    assert.equal(target.origin, base, 'Static assets must stay on the application origin');
    const resource = await get(target.pathname);
    const mime = resource.headers.get('content-type') ?? '';
    assert.match(mime, asset.endsWith('.js') ? /javascript/ : /text\/css/);
    assert.ok((await resource.arrayBuffer()).byteLength > 100, `${asset}: empty resource`);
  }
}

if (kind === 'platform') {
  assert.equal(process.env.MAIL_MODE, 'disabled');
  assert.equal(process.env.TELEGRAM_AUTH_ENABLED, 'false');
  assert.equal(process.env.TELEGRAM_ENABLED, 'false');
  const catalogue = await (await get('/api/platform/v1/games')).json();
  for (const id of ['forpost', 'tyaga']) {
    assert.equal(catalogue.games.find(game => game.gameId === id)?.status, 'available',
      `${id}: the production bridge must start with the mounted signing key`);
  }
  assert.ok(!catalogue.games.some(game => game.gameId === 'platform-lab'), 'The Practice Table is internal in production');
  assert.ok(catalogue.games.some(game => game.gameId === 'district' && game.status === 'available' && game.supportsBots && game.maxPlayers === 4));
  for (const registered of chess) assert.ok(catalogue.games.some(game => game.gameId === registered.gameId && game.collectionId === 'chess'), `Missing registered game: ${registered.gameId}`);
  const district = catalogue.games.find(game => game.gameId === 'district');
  assert.equal(district.rulesVersion, districtRules, 'The production image must serve the current District rules despite a stale false flag');
  assert.equal(district.contentVersion, districtContent);
  const knock = catalogue.games.find(game => game.gameId === 'knock-first');
  assert.ok(knock && knock.status === 'available' && knock.supportsBots && knock.minPlayers === 2 && knock.maxPlayers === 5);
  assert.equal(knock.rulesVersion, knockRules); assert.equal(knock.contentVersion, knockContent);
  for (const [path, mime, signature] of [
    ['/knock-first/models/battery.glb', 'model/gltf-binary', 'glTF'],
    ['/knock-first/audio/knock-1.wav', 'audio/wav', 'RIFF'],
    ['/knock-first/fonts/ibm-plex-mono-regular.woff2', 'font/woff2', 'wOF2'],
  ]) {
    const asset = await get(path); assert.ok(asset.headers.get('content-type')?.startsWith(mime));
    assert.equal(Buffer.from(await asset.arrayBuffer()).subarray(0, 4).toString(), signature);
  }

  const bench = catalogue.games.find(game => game.gameId === 'test-bench');
  assert.ok(bench, 'The production image must register Test Bench');
  assert.equal(bench.status, 'available');
  assert.equal(bench.collectionId, 'other');
  assert.equal(bench.supportsBots, true);
  assert.equal(bench.minPlayers, 2);
  assert.equal(bench.maxPlayers, 6);
  assert.equal(bench.rulesVersion, benchRules);
  assert.equal(bench.contentVersion, benchContent);
  accessSync('/app/dist-platform/test-bench-worker.js', constants.R_OK);
  const landing = await get('/games/test-bench');
  assert.match(landing.headers.get('content-type') ?? '', /text\/html/);
  const manifest = await (await get('/test-bench/assets-manifest.json')).json();
  assert.equal(manifest.gameId, 'test-bench');
  assert.ok(manifest.assets.some(asset => asset.servedUrl.endsWith('/chassis.glb')));
  assert.ok(manifest.assets.some(asset => asset.servedUrl.endsWith('/motor-economy.wav')));
  for (const asset of manifest.assets) {
    assert.ok(asset.servedUrl.startsWith('/test-bench/'), 'Game assets must remain local');
    const data = Buffer.from(await (await get(asset.servedUrl)).arrayBuffer());
    assert.equal(data.length, asset.bytes, `${asset.id}: production asset size`);
    assert.equal(createHash('sha256').update(data).digest('hex'), asset.sha256, `${asset.id}: production asset hash`);
  }
  const shiftRegistration = registry.games.find(game => game.gameId === 'shift' && game.roomStatus === 'runtime');
  if (shiftRegistration) {
    assert.notEqual(shiftRules, '-', 'The source release must declare Shift versions');
    const shift = catalogue.games.find(game => game.gameId === 'shift');
    assert.ok(shift, 'The production image must register Shift');
    assert.equal(shift.status, 'available');
    assert.equal(shift.collectionId, shiftRegistration.collectionId);
    assert.equal(shift.supportsBots, true);
    assert.equal(shift.minPlayers, shiftRegistration.minPlayers);
    assert.equal(shift.maxPlayers, shiftRegistration.maxPlayers);
    assert.equal(shift.rulesVersion, shiftRules);
    assert.equal(shift.contentVersion, shiftContent);
    assert.match((await get('/shift')).headers.get('content-type') ?? '', /text\/html/);
    assert.ok(shiftManifest?.assets.some(asset => asset.path.endsWith('/drone-teal.glb')));
    assert.ok(shiftManifest.assets.some(asset => asset.path.endsWith('/pickup.wav')));
    for (const asset of shiftManifest.assets) {
      assert.ok(asset.path.startsWith('/shift-assets/'), 'Shift assets must remain local');
      const data = Buffer.from(await (await get(asset.path)).arrayBuffer());
      assert.equal(data.length, asset.bytes, `${asset.id}: production Shift asset size`);
      assert.equal(createHash('sha256').update(data).digest('hex'), asset.sha256, `${asset.id}: production Shift asset hash`);
    }
  }
  if (phase === 'initial') {
    const response = await get('/api/platform/v1/session');
    assert.match(response.headers.get('set-cookie') ?? '', /__Host-iva_session=/);
    assert.match(response.headers.get('set-cookie') ?? '', /HttpOnly/);
    assert.match(response.headers.get('set-cookie') ?? '', /Secure/);
    const session = await response.json();
    assert.equal(session.user, null);
    assert.deepEqual(session.auth, { email: false, telegram: false });
    assert.equal(typeof session.csrfToken, 'string');
    assert.ok(session.csrfToken.length > 20);
  }
} else if (phase === 'initial') {
  const guests = {};
  for (const entry of chess.filter(game => game.chess.health && !bearerGames.has(game.gameId))) {
    const path = entry.chess.health.path.replace(/health$/, 'guest');
    const protocol = entry.chess.health.protocol;
    const cookieName = entry.gameId + '_guest';
    const response = await get(path, {
      method: 'POST', body: '{}',
      headers: { Origin: 'https://chess.iva-games.pro', 'Content-Type': 'application/json' },
    });
    const cookie = response.headers.get('set-cookie') ?? '';
    assert.ok(cookie.startsWith(cookieName + '='));
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=Strict/);
    assert.equal((await response.json()).protocol, protocol);
    guests[path] = cookie.split(';')[0];
  }
  const post = (path, data, cookie, status = 200) => get(path, { method: 'POST', body: JSON.stringify(data),
    headers: { Origin: 'https://chess.iva-games.pro', 'Content-Type': 'application/json', Cookie: cookie } }, status);
  const cookieA = guests['/api/colossus/guest'];
  const second = await post('/api/colossus/guest', {}, '');
  const cookieB = second.headers.get('set-cookie').split(';')[0];
  assert.notEqual(cookieA, cookieB, 'Cooperative players require independent guest sessions');
  const created = await (await post('/api/colossus/rooms', { protocol: 'colossus-online-v1', requestId: randomUUID(),
    name: 'CI Ally A', options: {} }, cookieA, 201)).json();
  await post(`/api/colossus/rooms/${created.snapshot.id}/join`, { protocol: 'colossus-online-v1', name: 'CI Ally B', invite: created.invite }, cookieB);
  const current = (await (await get(`/api/colossus/rooms/${created.snapshot.id}`, { headers: { Cookie: cookieA } })).json()).snapshot;
  const king = current.state.units.find(unit => unit.type === 'K');
  const command = { protocol: 'colossus-online-v1', commandId: randomUUID(), expectedRevision: current.revision,
    command: { type: 'action', action: { type: 'guard', unitId: king.id } } };
  const accepted = await (await post(`/api/colossus/rooms/${created.snapshot.id}/commands`, command, cookieA)).json();
  assert.equal(accepted.snapshot.state.commands, 2);
  assert.equal(accepted.snapshot.state.secret, null);
  colossusRoom = { id: created.snapshot.id, cookieA, command, ack: accepted.ack, state: accepted.snapshot.state };
} else {
  assert.ok(persisted.colossus, 'Missing persisted cooperative room fixture');
  const saved = persisted.colossus;
  const current = (await (await get(`/api/colossus/rooms/${saved.id}`, { headers: { Cookie: saved.cookieA } })).json()).snapshot;
  assert.deepEqual(current.state, saved.state, 'Cooperative state changed after container replacement');
  assert.equal(current.paused, true, 'A restarted server must await client reconnection');
  const replay = await (await get(`/api/colossus/rooms/${saved.id}/commands`, { method: 'POST', body: JSON.stringify(saved.command),
    headers: { Origin: 'https://chess.iva-games.pro', 'Content-Type': 'application/json', Cookie: saved.cookieA } })).json();
  assert.deepEqual(replay.ack, saved.ack, 'The same command must retain its exact durable receipt');
  assert.deepEqual(replay.snapshot.state, saved.state, 'Retry after restart must not spend another command');
}

// Exercise the actual credential-based transport through both independent seats.
// The marker is an isolated, mode-0600 test fixture removed with its Docker volume.
// All variants share the same 16 creates per address per minute in variants/http.ts.
// The isolated container has a single loopback address. Only the initial pass creates rooms.
const createsPerWindow = 16;
let nextWindow = 0;
const variants = chess.filter(game => bearerGames.has(game.gameId));
if (kind === 'chess') for (const [index, entry] of variants.entries()) {
  const prefix = '/api/' + entry.gameId;
  const post = (path, data, token, status = 200) => get(prefix + path, {
    method: 'POST', body: JSON.stringify(data), headers: {
      Origin: 'https://chess.iva-games.pro', 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
  }, status);
  const snapshot = (id, token) => get(prefix + '/rooms/' + id, { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json());
  const checkView = value => {
    assert.equal(value.game, entry.gameId);
    assert.equal(value.protocol, entry.chess.health.protocol);
    assert.equal(value.rulesVersion, entry.chess.health.rulesVersion);
    assert.ok(!('token' in value), 'Routine snapshots must not return credentials');
    assert.ok(!JSON.stringify(value).includes('"tokenHash"'), 'Seat hashes must remain private');
    if (entry.gameId === 'synchro') {
      assert.equal(value.state.viewer, value.side);
      for (const key of ['counts', 'privateRevisions']) assert.ok(!(key in value.state));
    }
    if (entry.gameId === 'veil') {
      assert.equal(value.state.viewer, value.side);
      assert.ok(value.state.board.some(square => square === null));
      for (const key of ['intel', 'position', 'logs', 'privateRevisions']) assert.ok(!(key in value.state), 'VEIL leaked ' + key);
    }
    if (entry.gameId === 'wildcard') {
      assert.equal(value.state.viewer, value.side);
      assert.ok(Array.isArray(value.state.hand));
      for (const key of ['hands', 'decks', 'repetition', 'seed']) assert.ok(!(key in value.state), 'WILDCARD leaked ' + key);
    }
  };
  if (phase === 'initial') {
    const startBatch = index % createsPerWindow === 0;
    if (startBatch && nextWindow > performance.now()) {
      console.log('Waiting for the next variant room creation window');
      await delay(Math.ceil(nextWindow - performance.now()));
    }
    const created = await (await post('/rooms', { name: 'CI White' }, undefined, 201)).json();
    if (startBatch) nextWindow = performance.now() + 60_100;
    assert.match(created.token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(created.side, 'white'); assert.equal(created.status, 'waiting');
    const joined = await (await post('/rooms/' + created.roomId + '/join', { name: 'CI Black' })).json();
    assert.match(joined.token, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(created.token, joined.token, 'Players require independent opaque credentials');
    assert.equal(joined.side, 'black'); assert.equal(joined.status, 'playing');
    const current = await snapshot(created.roomId, created.token); checkView(current);
    assert.ok(current.legalActions.length > 0, 'The creator must receive playable actions after joining');
    const command = { commandId: randomUUID(), expectedRevision: current.revision, command: current.legalActions[0] };
    const accepted = await (await post('/rooms/' + created.roomId + '/commands', command, created.token)).json();
    checkView(accepted); assert.equal(accepted.revision, current.revision + 1);
    assert.deepEqual(accepted.ack, { commandId: command.commandId, revision: accepted.revision });
    const other = await snapshot(created.roomId, joined.token); checkView(other);
    assert.equal(other.revision, accepted.revision - (entry.gameId === 'synchro' ? 1 : 0));
    if (entry.gameId === 'synchro') {
      assert.equal(other.state.pending, null, 'The guest cannot see the host’s order');
      assert.deepEqual(other.state.position, accepted.state.position);
      assert.equal(other.state.round, accepted.state.round);
    } else if (entry.gameId === 'veil') {
      assert.equal(other.state.ply, accepted.state.ply);
      assert.notDeepEqual(other.state.board, accepted.state.board, 'Each seat receives its own observation');
    } else if (entry.gameId === 'impostor') {
      assert.deepEqual(other.state.position, accepted.state.position);
      assert.equal(other.state.special.picks.white, null);
      assert.equal(accepted.state.special.picks.white, command.command.origin);
      assert.ok(!('publicCounts' in other.state) && !('repetitions' in other.state));
    } else if (entry.gameId !== 'wildcard') assert.deepEqual(other.state, accepted.state, 'Both players must agree on public state');
    else {
      for (const card of accepted.state.hand) assert.ok(!other.state.hand.some(candidate => candidate.id === card.id), 'The opponent cannot receive the creator’s hand');
      assert.deepEqual(other.state.pieces, accepted.state.pieces);
    }
    variantRooms[entry.gameId] = { id: created.roomId, whiteToken: created.token, blackToken: joined.token,
      command, ack: accepted.ack, whiteState: accepted.state, blackState: other.state, revision: accepted.revision, blackRevision: other.revision };
  } else {
    const saved = persisted.variants?.[entry.gameId]; assert.ok(saved, 'Missing persisted ' + entry.gameId + ' room');
    const white = await snapshot(saved.id, saved.whiteToken), black = await snapshot(saved.id, saved.blackToken);
    checkView(white); checkView(black);
    assert.deepEqual(white.state, saved.whiteState, entry.gameId + ': white state changed after replacement');
    assert.deepEqual(black.state, saved.blackState, entry.gameId + ': black view changed after replacement');
    assert.equal(white.revision, saved.revision); assert.equal(black.revision, saved.blackRevision ?? saved.revision);
    const replay = await (await post('/rooms/' + saved.id + '/commands', saved.command, saved.whiteToken)).json();
    checkView(replay); assert.deepEqual(replay.ack, saved.ack, entry.gameId + ': receipt did not survive replacement');
    assert.deepEqual(replay.state, saved.whiteState, entry.gameId + ': retry applied the action twice');
    assert.equal(replay.revision, saved.revision);
  }
}

const databases = kind === 'chess'
  ? chess.filter(game => game.chess.database).map(game => bearerGames.has(game.gameId)
      ? [game.chess.database.file, ['metadata', 'rooms', 'receipts'], 'rooms', game.gameId]
      : [game.chess.database.file, ['guests', 'rooms', 'commands'], 'guests'])
  : [
      ['platform.sqlite', ['players', 'web_sessions', 'rooms', 'invitations'], 'web_sessions'],
      ['platform-lab.sqlite', ['matches', 'action_receipts', 'district_schema', 'district_matches', 'district_action_receipts', 'test_bench_schema', 'test_bench_matches', 'test_bench_receipts',
        ...(registry.games.some(game => game.gameId === 'shift' && game.roomStatus === 'runtime') ? ['shift_schema', 'shift_matches', 'shift_receipts'] : [])], 'matches'],
    ];
const counts = {};
for (const [file, expectedTables, countTable, variantId] of databases) {
  const path = `/data/${file}`;
  accessSync(path, constants.R_OK | constants.W_OK);
  const db = new Database(path, { readonly: true, fileMustExist: true });
  try {
    assert.equal(db.pragma('journal_mode', { simple: true }), 'wal');
    assert.equal(db.pragma('quick_check', { simple: true }), 'ok');
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name));
    for (const table of expectedTables) assert.ok(tables.has(table), `${file}: missing ${table}`);
    counts[file] = db.prepare(`SELECT count(*) AS count FROM ${countTable}`).get().count;
    if (countTable !== 'matches') assert.ok(counts[file] > 0, `${file}: API session was not persisted`);
    if (variantId) {
      assert.equal(db.pragma('application_id', { simple: true }), 0x56415231);
      assert.equal(db.pragma('user_version', { simple: true }), 1);
      assert.deepEqual(db.prepare('SELECT game FROM metadata').all(), [{ game: variantId }]);
      counts[file + '/receipts'] = db.prepare('SELECT count(*) AS count FROM receipts').get().count;
      assert.ok(counts[file + '/receipts'] > 0, variantId + ': no durable action receipt');
      const room = JSON.parse(db.prepare('SELECT data FROM rooms LIMIT 1').get().data);
      for (const seat of ['white', 'black']) assert.match(room.players[seat].tokenHash, /^[a-f0-9]{64}$/);
      if (variantId === 'wildcard') {
        assert.ok(room.state.hands.white && room.state.hands.black && room.state.decks.white && room.state.decks.black,
          'The private authoritative WILDCARD state must remain durable on the server');
      }
    }
    if (file === 'colossus.sqlite') {
      assert.equal(db.pragma('application_id', { simple: true }), 0x434f4c53);
      for (const table of ['rooms', 'commands']) {
        counts[file + '/' + table] = db.prepare(`SELECT count(*) AS count FROM ${table}`).get().count;
        assert.ok(counts[file + '/' + table] > 0, `Colossus ${table} was not persisted`);
      }
    }
  } finally { db.close(); }
}
if (phase === 'initial') writeFileSync(marker, JSON.stringify({ kind, counts, ...(colossusRoom ? { colossus: colossusRoom } : {}), ...(kind === 'chess' ? { variants: variantRooms } : {}) }), { flag: 'wx', mode: 0o600 });
else {
  const before = JSON.parse(readFileSync(marker, 'utf8'));
  assert.equal(before.kind, kind);
  assert.deepEqual(counts, before.counts, 'Application data changed after container replacement');
}
console.log(`${kind}/${phase}: health, HTML, JS/CSS, API sessions/commands and ${databases.length} SQLite databases passed.`);
NODE

exercise_runtime() {
  docker exec --interactive "$SMOKE_CONTAINER" node --input-type=module - "$IMAGE_KIND" "$1" "$district_rules" "$district_content" "$bench_rules" "$bench_content" "$shift_rules" "$shift_content" "$knock_rules" "$knock_content" < "$fixture"
}

start_runtime
wait_healthy
# Chess may span multiple rate-limit windows. Start its held upload after that wait.
# Platform needs the client's bootstrap session included in the initial row counts.
if [[ "$IMAGE_KIND" == chess ]]; then exercise_runtime initial; fi
# Exercise the real image entrypoint and SIGTERM path with a stalled TCP client,
# not just an idle process. Its upload must not prolong a release until SIGKILL.
# The root filesystem stays read-only. Write through the running process into
# the existing writable /tmp tmpfs; Docker's archive-copy API rejects this rootfs.
docker exec --interactive "$SMOKE_CONTAINER" sh -c 'cat > /tmp/iva-shutdown-client.mjs' < "$script_dir/shutdown-client.mjs"
docker exec --detach "$SMOKE_CONTAINER" node /tmp/iva-shutdown-client.mjs "$IMAGE_KIND"
client_ready=false
for attempt in {1..30}; do
  if docker exec "$SMOKE_CONTAINER" test -f /tmp/iva-shutdown-client.ready; then client_ready=true; break; fi
  sleep 0.1
done
test "$client_ready" = true
if [[ "$IMAGE_KIND" == platform ]]; then exercise_runtime initial; fi
# The client removes this marker on any response, close, error or exit. Check
# again immediately before sending SIGTERM.
docker exec "$SMOKE_CONTAINER" test -f /tmp/iva-shutdown-client.ready
docker stop --timeout 15 "$SMOKE_CONTAINER" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$SMOKE_CONTAINER")" = 0
docker rm "$SMOKE_CONTAINER" >/dev/null

# A new container uses the same named volume; no fixture DB is imported.
start_runtime
wait_healthy
exercise_runtime restored
docker stop --timeout 60 "$SMOKE_CONTAINER" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$SMOKE_CONTAINER")" = 0
