import { afterEach, expect, it, vi } from 'vitest';
import { gameRegistry, isListedGame } from '@iva-games/game-registry';

interface Profile { rulesVersion: string; contentVersion: string }
interface Entry extends Profile { gameId: string; status: string; collectionId: string; supportsBots: boolean; minPlayers: number; maxPlayers: number }
interface ReleaseCatalogue {
  expectedDistrictProfile: Profile;
  expectedTestBenchProfile: Profile;
  expectedShiftProfile: Profile;
  expectedCatalogue: Entry[];
  checkLiveCatalogue(origin: string): Promise<{ games: Array<Profile & { gameId: string }> }>;
}
const release = await import(new URL('../../../scripts/check-live-catalogue.mjs', import.meta.url).href) as ReleaseCatalogue;
const games = () => structuredClone(release.expectedCatalogue);
function catalogue(value: Entry[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ games: value }), { headers: { 'Content-Type': 'application/json' } })));
}
afterEach(() => vi.unstubAllGlobals());

const hidden = ['grand-hotel', 'hungry-house', 'on-air', 'fine-print', 'platform-lab'];

it('checks all public registrations including the remaining party games and every chess entry', async () => {
  catalogue(games());
  const checked = await release.checkLiveCatalogue('https://release.example');
  expect(checked.games.map(game => game.gameId)).toEqual(gameRegistry.games.filter(game => isListedGame(game.gameId)).map(game => game.gameId));
  for (const id of ['nightline', 'first-line', 'carry-on']) expect(checked.games.some(game => game.gameId === id)).toBe(true);
  for (const id of hidden) {
    expect(gameRegistry.games.find(game => game.gameId === id)).toMatchObject({ catalogueVisibility: 'hidden', roomStatus: 'runtime' });
    expect(checked.games.some(game => game.gameId === id)).toBe(false);
  }
  expect(checked.games.some(game => game.gameId === 'knock-first')).toBe(true);
});

it.each(hidden)('rejects a public catalogue that exposes %s', async gameId => {
  catalogue([...games(), { ...games()[0], gameId }]);
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('unregistered games');
});

it.each(['shift', 'nightline', 'remorse'])('rejects a delivered catalogue that omits %s', async gameId => {
  catalogue(games().filter(game => game.gameId !== gameId));
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow(`${gameId} must be registered`);
});

it.each(['rulesVersion', 'contentVersion', 'status', 'maxPlayers', 'supportsBots'] as const)('rejects an incorrect nightline %s', async field => {
  catalogue(games().map(game => game.gameId === 'nightline' ? {
    ...game, [field]: field === 'maxPlayers' ? 2 : field === 'supportsBots' ? false : 'obsolete',
  } : game));
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow(`nightline.${field}`);
});

it('rejects duplicates and unregistered runtime entries', async () => {
  catalogue([...games(), games()[0]]);
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('Duplicate catalogue');
  catalogue([...games(), { ...games()[0], gameId: 'unexpected' }]);
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('unregistered games');
});
