// Reproducible positional games. Full logs stay ignored; these are not human win-rate estimates.
import { builderTrials, shadowTrials } from './builder-trials.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const repository = fileURLToPath(new URL('../../../../', import.meta.url));
const output = resolve(repository, '.qa/colossus-balance');
mkdirSync(output, { recursive: true });
execFileSync(process.execPath, [resolve(repository, 'node_modules/vite/bin/vite.js'), 'build', '--ssr', 'src/engine/balance.ts', '--outDir', `${output}/engine`, '--emptyOutDir'], { cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit' });
const engine = await import(pathToFileURL(`${output}/engine/balance.js`).href);
const { playBalanceGame, balanceBosses, bossDifficulties, huntFormation } = engine;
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
// Formation matrix: identical public search, seeds, enemy cards and node budget in each pair.
const holdout = process.argv.includes('--holdout');
const formationMatrix = process.argv.includes('--formations') || holdout;
const builderMatrix = process.argv.includes('--builder');
const shadowMatrix = process.argv.includes('--shadows');
if (shadowMatrix) {
  configurations.push(...shadowTrials(engine, selectedBosses));
} else if (builderMatrix) {
  configurations.push(...builderTrials(engine, pulsarOnly));
} else if (formationMatrix) {
  for (const boss of balanceBosses) for (const difficulty of bossDifficulties(boss)) {
    if (boss !== 'pulsar') {
      if (holdout) continue;
      for (const seed of [26011, 72319]) configurations.push({ boss, difficulty, bossCards: true, seed, nodeCap: 300, policy: 'sdk' });
      continue;
    }
    const base = huntFormation(boss, difficulty);
    const pairs = { knight: ['knight', 'knight-b'], diagonal: ['bishop', 'bishop-f'], file: ['rook', 'rook-h'] };
    const drafts = { mixed: base };
    for (const [style, pair] of Object.entries(pairs)) drafts[style] = [
      'king', 'queen', ...pair, ...(difficulty === 'veteran' ? [style === 'knight' ? 'bishop' : 'knight', 'pawn-c'] : []), 'pawn-e',
    ];
    for (const [style, formation] of Object.entries(drafts)) {
      for (let i = 0; i < (holdout ? 3 : 8); i++) for (const armyCards of (holdout ? [true] : [true, false])) configurations.push({
        boss, difficulty, formation, style, armyCards, bossCards: i % 2 === 0, seed: holdout ? 90371 + 241 * i : 81000 + 113 * i, nodeCap: holdout ? 900 : 300, policy: 'sdk',
      });
    }
  }
} else {
  for (const boss of campaignOnly ? [] : selectedBosses) {
    const available = bossDifficulties(boss);
    const levels = boss === 'pulsar' ? available : quick ? ['knight'] : multiSeed ? available : ['knight', 'veteran'];
    for (const difficulty of levels) for (const bossCards of [false, true]) for (const seed of seeds) {
      configurations.push({ boss, difficulty, bossCards, seed, nodeCap: quick ? 100 : 300, policy });
    }
  }
  if ((!quick && !newOnly && !pulsarOnly) || campaignOnly) configurations.push({ boss: 'regent', difficulty: 'knight', bossCards: true, mode: 'campaign', seed: 26011, nodeCap: 300 });
}
for (const options of configurations) {
  const result = playBalanceGame(options);
  if ((formationMatrix || builderMatrix || shadowMatrix) && (!result.finished || !result.replayVerified || (options.armyCards === false && result.armyCardsPlayed > 0))) {
    throw new Error('Invalid formation run: ' + JSON.stringify(options));
  }
  const name = options.mode === 'campaign' ? 'campaign-knight' : `${options.boss}-${options.difficulty}-${options.bossCards ? 'cards' : 'base'}-${options.seed}-${options.policy}`;
  const variant = options.scenario ? '-builder-' + options.scenario : options.style ? '-' + options.style + (options.armyCards ? '-army-cards' : '-without-army-cards') : '';
  const shadowVariant = shadowMatrix ? '-shadows-' + (options.shadowPawns ? 'on' : 'off') + (options.budget ? '-' + options.budget : '') : '';
  writeFileSync(`${output}/${name}${variant}${shadowVariant}.json`, JSON.stringify(result, null, 2));
  const summary = Object.fromEntries(Object.entries(result).filter(([key]) => !['log', 'finalState'].includes(key)));
  summaries.push(summary);
  writeFileSync(`${output}/summary${shadowMatrix ? '-shadows' + (pulsarOnly ? '-pulsar' : '') : builderMatrix ? '-builder' : holdout ? '-holdout' : formationMatrix ? '-formations' : policy !== 'sdk' ? '-' + policy : ''}.json`, JSON.stringify({ method: 'Real positional transitions: ' + policy + ' policy. Seeded, validated and replayed. No human calibration.', summaries }, null, 2));
  process.stdout.write(`${JSON.stringify(summary)}\n`);
}
