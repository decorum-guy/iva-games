import { existsSync as layoutExists, lstatSync as layoutStat, readFileSync as layoutRead } from 'node:fs';

// Keep paths rooted in the chess data volume. A captured layout selects the
// databases the old process actually used, even if an unused file also exists.
export function chessDatabaseLayout(directory, { liveEnvironment, savedLayout } = {}) {
  const registryPath = '/app/game-registry.json';
  const registry = layoutExists(registryPath) ? JSON.parse(layoutRead(registryPath, 'utf8')).games : [
    { gameId: 'remorse', chess: { database: { file: 'remorse.sqlite', environment: 'DATABASE_PATH' } } },
    { gameId: 'overdrive', chess: { database: { file: 'overdrive.sqlite', environment: 'OVERDRIVE_DATABASE_PATH' } } },
  ];
  const layout = {};
  const used = new Set();
  const primary = liveEnvironment?.DATABASE_PATH || '/data/remorse.sqlite';
  for (const { gameId, chess } of registry) {
    if (!chess?.database) continue;
    const { file, environment } = chess.database;
    const canonical = '/data/' + file;
    const legacy = environment === 'DATABASE_PATH' ? primary : `${primary}.${gameId}.sqlite`;
    const exists = path => layoutExists(directory + path.slice('/data'.length));
    const path = savedLayout ? savedLayout[environment]
      : liveEnvironment ? liveEnvironment[environment] || legacy
      : exists(canonical) ? canonical : legacy;
    if (!/^\/data\/[a-z][a-z0-9.-]*\.sqlite$/.test(path ?? '') ||
        !exists(path) || !layoutStat(directory + path.slice('/data'.length)).isFile() || used.has(path)) {
      throw new Error('Missing or invalid chess database for ' + gameId);
    }
    used.add(path);
    layout[environment] = path;
  }
  if (savedLayout && Object.keys(savedLayout).length !== Object.keys(layout).length) throw new Error('Invalid chess database layout');
  return layout;
}
