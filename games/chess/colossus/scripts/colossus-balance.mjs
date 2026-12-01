// Reproducible positional games. Full logs stay ignored; these are not human win-rate estimates.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const repository = fileURLToPath(new URL('../../../../', import.meta.url));
const output = resolve(repository, '.qa/colossus-balance');
mkdirSync(output, { recursive: true });
execFileSync(process.execPath, [resolve(repository, 'node_modules/vite/bin/vite.js'), 'build', '--ssr', 'src/engine/balance.ts', '--outDir', `${output}/engine`, '--emptyOutDir'], { cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit' });
const { playBalanceGame, balanceBosses, bossDifficulties } = await import(pathToFileURL(`${output}/engine/balance.js`).href);
const quick = process.argv.includes('--quick');
const campaignOnly = process.argv.includes('--campaign-only');
const newOnly = process.argv.includes('--new-bosses');
const policy = process.argv.includes('--reckless') ? 'reckless' : process.argv.includes('--random') ? 'random' : 'sdk';
const multiSeed = process.argv.includes('--matrix');
const pulsarOnly = process.argv.includes('--pulsar');
const selectedBosses = pulsarOnly ? ['pulsar'] : newOnly ? balanceBosses.filter(id => ['leviathan', 'oracle', 'furnace'].includes(id)) : balanceBosses;
const summaries = [];
const configurations = [];
const seeds = pulsarOnly && multiSeed ? Array.from({ length: 16 }, (_, i) => 74000 + i * 157)
  : multiSeed ? [26011, 72319, 99173] : [26011];
for (const boss of campaignOnly ? [] : selectedBosses) {
  const available = bossDifficulties(boss);
  const levels = boss === 'pulsar' ? available : quick ? ['knight'] : multiSeed ? available : ['knight', 'veteran'];
  for (const difficulty of levels) for (const bossCards of [false, true]) for (const seed of seeds) {
    configurations.push({ boss, difficulty, bossCards, seed, nodeCap: quick ? 100 : 300, policy });
  }
}
if ((!quick && !newOnly && !pulsarOnly) || campaignOnly) configurations.push({ boss: 'regent', difficulty: 'knight', bossCards: true, mode: 'campaign', seed: 26011, nodeCap: 300 });
for (const options of configurations) {
  const result = playBalanceGame(options);
  const name = options.mode === 'campaign' ? 'campaign-knight' : `${options.boss}-${options.difficulty}-${options.bossCards ? 'cards' : 'base'}-${options.seed}-${options.policy}`;
  writeFileSync(`${output}/${name}.json`, JSON.stringify(result, null, 2));
  const summary = Object.fromEntries(Object.entries(result).filter(([key]) => !['log', 'finalState'].includes(key)));
  summaries.push(summary);
  writeFileSync(`${output}/summary${policy !== 'sdk' ? '-' + policy : ''}.json`, JSON.stringify({ method: 'Real positional transitions: ' + policy + ' policy. Seeded, validated and replayed. No human calibration.', summaries }, null, 2));
  process.stdout.write(`${JSON.stringify(summary)}\n`);
}
