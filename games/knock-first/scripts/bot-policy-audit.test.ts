import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { applyCommand, connectParticipant, createMission, stepMission } from '../src/core/mission';

interface AuditRow { route: 'archive' | 'pump' | 'relay'; seed: number; bots: number; seconds: number;
  outcome: 'full' | 'partial' | 'defeat' | undefined; reason: string | undefined; installed: number; saves: number; charges: number }

/** Offline policies only: the connected human deliberately stays in the lift. */
it('records 24 complete calm missions with the real permitted bot policies', () => {
  const rows: AuditRow[] = [];
  for (const route of ['archive', 'pump', 'relay'] as const) {
    for (const seed of [724081080, 31, 7, 71]) for (const bots of [1, 4]) {
      const state = createMission({ seed, settings: { route, difficulty: 'calm' },
        participants: Array.from({ length: bots + 1 }, (_, i) => ({ participantId: `p${i}`,
          displayName: i ? `Bot ${i}` : 'Idle test human', kind: i ? 'bot' as const : 'human' as const })) });
      connectParticipant(state, 'p0');
      applyCommand(state, 'p0', { actionId: 'ready', controllerEpoch: state.actors[0].controllerEpoch, payload: { type: 'ready' } });
      let ticks = 0;
      while (state.phase !== 'finished' && ticks++ < 26_000) stepMission(state);
      expect(state.phase).toBe('finished');
      rows.push({ route, seed, bots, seconds: Number(state.time.toFixed(2)), outcome: state.outcome?.kind,
        reason: state.outcome?.reason, installed: state.sockets.filter(Boolean).length,
        saves: state.actors.reduce((sum, actor) => sum + actor.saves, 0), charges: state.charges });
    }
  }
  mkdirSync('.qa/knock-first-bot-audit', { recursive: true });
  writeFileSync('.qa/knock-first-bot-audit/results.json', JSON.stringify({
    scope: 'Core simulations with an idle human; no browser, human play or listening acceptance', rows,
  }, null, 2));
  console.log(JSON.stringify([1, 4].map(bots => {
    const selected = rows.filter(row => row.bots === bots);
    return { bots, full: selected.filter(row => row.outcome === 'full').length,
      partial: selected.filter(row => row.outcome === 'partial').length,
      defeats: selected.filter(row => row.outcome === 'defeat').length,
      batteries: selected.reduce((sum, row) => sum + row.installed, 0) };
  })));
}, 120_000);
