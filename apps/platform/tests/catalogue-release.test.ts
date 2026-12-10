import { afterEach, expect, it, vi } from 'vitest';

interface Profile { rulesVersion: string; contentVersion: string }
interface ReleaseCatalogue {
  expectedDistrictProfile: Profile;
  expectedKnockProfile: Profile;
  expectedTestBenchProfile: Profile;
  expectedShiftProfile: Profile | null;
  checkLiveCatalogue(origin: string): Promise<{ games: Array<Profile & { gameId: string }> }>;
}
const release = await import(new URL('../../../scripts/check-live-catalogue.mjs', import.meta.url).href) as ReleaseCatalogue;
const games = () => [
  { gameId: 'knock-first', status: 'available', collectionId: 'other', supportsBots: true, minPlayers: 2, maxPlayers: 5, ...release.expectedKnockProfile },
  { gameId: 'district', status: 'available', supportsBots: true, ...release.expectedDistrictProfile },
  { gameId: 'test-bench', status: 'available', collectionId: 'other', supportsBots: true, minPlayers: 2, maxPlayers: 6, ...release.expectedTestBenchProfile },
  { gameId: 'shift', status: 'available', collectionId: 'other', supportsBots: true, minPlayers: 4, maxPlayers: 6, ...release.expectedShiftProfile },
];
function catalogue(value: ReturnType<typeof games>) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ games: value }), { headers: { 'Content-Type': 'application/json' } })));
}
afterEach(() => vi.unstubAllGlobals());

it('requires the registered Shift release alongside District and Test Bench', async () => {
  expect(release.expectedShiftProfile).not.toBeNull();
  catalogue(games());
  const checked = await release.checkLiveCatalogue('https://release.example');
  expect(checked.games.map(game => game.gameId)).toEqual(['district', 'test-bench', 'shift', 'knock-first']);
});

it('rejects a delivered catalogue that silently omits Shift', async () => {
  catalogue(games().filter(game => game.gameId !== 'shift'));
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('Shift must be registered');
});

it('rejects an old Shift reader even when the other delivered games match', async () => {
  catalogue(games().map(game => game.gameId === 'shift' ? { ...game, rulesVersion: 'shift@obsolete' } : game));
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('The public Shift profile must match');
});

it('rejects a registered but unavailable Shift', async () => {
  catalogue(games().map(game => game.gameId === 'shift' ? { ...game, status: 'unavailable' } : game));
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('Shift must be available');
});

it('rejects a catalogue missing Knock First', async () => {
  catalogue(games().filter(game => game.gameId !== 'knock-first'));
  await expect(release.checkLiveCatalogue('https://release.example')).rejects.toThrow('Knock First must be registered');
});
