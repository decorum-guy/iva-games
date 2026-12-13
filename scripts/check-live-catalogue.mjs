/** Verify every shipped registration against the effective HTTP catalogue. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameRegistry, isListedGame, registration } from '../packages/game-registry/src/index.ts';

// The local practice fixture is the only explicit development-only listing.
const developmentCatalogue = Object.freeze(gameRegistry.games.filter(game =>
  isListedGame(game.gameId) || game.gameId === 'platform-lab'
).map(game => Object.freeze({
  gameId: game.gameId,
  collectionId: game.collectionId,
  minPlayers: game.minPlayers,
  maxPlayers: game.maxPlayers,
  supportsBots: game.platform?.supportsBots ?? false,
  status: game.roomStatus === 'runtime' ? 'available' : game.roomStatus,
  rulesVersion: game.platform?.rulesVersion ?? 'pending',
  contentVersion: game.platform?.contentVersion ?? 'pending',
})));
export const expectedCatalogue = Object.freeze(developmentCatalogue.filter(game => isListedGame(game.gameId)));

function profile(gameId) {
  const game = expectedCatalogue.find(game => game.gameId === gameId);
  assert.ok(game?.status === 'available', `Missing registered release: ${gameId}`);
  return Object.freeze({ rulesVersion: game.rulesVersion, contentVersion: game.contentVersion });
}

// Existing smoke/acceptance consumers retain their public named imports.
export const expectedDistrictProfile = profile('district');
export const expectedTestBenchProfile = profile('test-bench');
export const expectedShiftProfile = profile('shift');
export const expectedKnockProfile = profile('knock-first');

export async function checkLiveCatalogue(origin, { includePracticeTable = false, expectUnprovisionedRealtime = false } = {}) {
  const base = new URL(origin);
  assert.ok(['http:', 'https:'].includes(base.protocol) && !base.username && !base.password,
    'Use an HTTP(S) origin without credentials');
  const response = await fetch(new URL('/api/platform/v1/games', base), {
    signal: AbortSignal.timeout(10_000), redirect: 'error',
    headers: { Accept: 'application/json' },
  });
  assert.equal(response.status, 200, 'The public catalogue must return HTTP 200');
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  const { games } = await response.json();
  assert.ok(Array.isArray(games), 'The public catalogue must list games');
  assert.ok(games.every(game => game && typeof game === 'object' && typeof game.gameId === 'string'), 'Invalid catalogue entry');
  assert.equal(new Set(games.map(game => game.gameId)).size, games.length, 'Duplicate catalogue entries');
  const expectedGames = includePracticeTable ? developmentCatalogue : expectedCatalogue;
  for (const expected of expectedGames) {
    const actual = games.find(game => game.gameId === expected.gameId);
    assert.ok(actual, `${expected.gameId} must be registered`);
    for (const field of ['status', 'collectionId', 'minPlayers', 'maxPlayers', 'supportsBots', 'rulesVersion', 'contentVersion']) {
      const value = expectUnprovisionedRealtime && field === 'status' && registration(expected.gameId)?.realtime ? 'unavailable' : expected[field];
      assert.equal(actual[field], value, `${expected.gameId}.${field} must match the delivered registry`);
    }
  }
  assert.equal(games.length, expectedGames.length, 'The delivered catalogue must not contain unregistered games');
  return { origin: base.origin, games: expectedGames.map(({ gameId, rulesVersion, contentVersion }) => ({ gameId, rulesVersion, contentVersion })) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.info(JSON.stringify({ catalogue: 'verified', ...await checkLiveCatalogue(process.argv[2] ?? 'https://iva-games.pro') }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
