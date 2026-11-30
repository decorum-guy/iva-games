import { describe, expect, it } from 'vitest';
import type { Participant } from '@iva-games/session-kit';
import type { Arena, Entity, GameId, GamePlayer, HotelInput } from '../types';
import { neutralInput } from '../game-utils';
import { applyHotelAction, advanceHotel, createHotelState, getHotelView } from '../engine';
import { cognitiveModules, CINEMA_GESTURES, CINEMA_PROPS, CINEMA_PROMPTS, cinemaAnswerMatches } from './cognitive';

function players(n = 2): GamePlayer[] {
  return Array.from({ length: n }, (_, seat) => ({
    id: `p${seat}`,
    seat,
    name: `Guest ${seat}`,
    bot: true,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    alive: true,
    health: 3,
    score: 0,
    progress: 0,
    pose: 'idle',
    data: {},
  }));
}
function create(id: GameId, n = 2, seed = 42, variant = 0) {
  return cognitiveModules[id]!.create(seed, players(n), variant);
}
function step(a: Arena, seconds: number, inputs: Record<string, HotelInput> = {}) {
  const m = cognitiveModules[a.gameId]!;
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    a.elapsed += 0.05;
    m.step(a, 0.05, inputs);
  }
}
function act(
  a: Arena,
  id: string,
  payload: Parameters<NonNullable<typeof cognitiveModules.prompter>['act']>[2]
) {
  return cognitiveModules[a.gameId]!.act(a, id, payload);
}
function roster(n = 2): Participant[] {
  return Array.from({ length: n }, (_, seat) => ({
    participantId: `p${seat}`,
    playerId: `human-${seat}`,
    displayName: `Guest ${seat}`,
    seatIndex: seat,
    controller: { kind: 'human' as const, playerId: `human-${seat}` },
  }));
}
function simulate(id: GameId, n: number, seed: number, variant: number) {
  const a = create(id, n, seed, variant),
    m = cognitiveModules[id]!,
    inputs: Record<string, HotelInput> = {};
  let tick = 0;
  while (a.elapsed < a.duration && !a.complete) {
    a.elapsed += 0.05;
    if (tick % 4 === 0)
      for (const p of a.players) {
        const d = m.bot(a, p.id);
        if (d.input) inputs[p.id] = { ...neutralInput(''), ...d.input };
        if (d.action) m.act(a, p.id, d.action);
      }
    m.step(a, 0.05, inputs);
    tick++;
  }
  return a;
}

describe('Second Take: observation and private responses', () => {
  it('lets a new player inspect the changed scene before a practice bot answers', () => {
    const a = create('second-take');
    const bot = cognitiveModules['second-take']!.bot!;
    step(a, 9.5);
    expect(bot(a, 'p1').action).toBeUndefined();
    step(a, 1);
    expect(bot(a, 'p1').action?.kind).toBe('mark');
    step(a, 3.4);
    expect(bot(a, 'p1').action).toBeUndefined();
    step(a, 0.1);
    expect(bot(a, 'p1').action?.kind).toBe('mark');
  });
  it('moves an unfinished chair toward the blade and eliminates at contact', () => {
    const a = create('second-take');
    step(a, 9);
    expect(a.players[0].z).toBeCloseTo(4);
    step(a, 13);
    expect(a.players[0].z).toBeLessThan(3.3);
    expect(a.players[0].z).toBeGreaterThan(3.1);
    step(a, 13);
    expect(a.players[0].alive).toBe(false);
    expect(a.players[1].alive).toBe(false);
    expect(a.events.some((event) => event.type === 'saw')).toBe(true);
    expect(a.complete).toBe(true);
  });
  it('accepts observed changes only after the blackout, not during study', () => {
    const a = create('second-take');
    const original = structuredClone(a.entities);
    expect(act(a, 'p0', { kind: 'mark', target: original[0].id })).toBe(false);
    step(a, 8.2);
    expect(a.entities).toEqual([]);
    step(a, 1.1);
    const changed = a.entities.find((e) => {
      const old = original.find((x) => x.id === e.id)!;
      return e.x !== old.x || e.kind !== old.kind || e.color !== old.color;
    })!;
    expect(changed).toBeTruthy();
    expect(act(a, 'p0', { kind: 'mark', target: changed.id })).toBe(true);
    expect(a.players[0].score).toBeGreaterThan(10);
    expect(act(a, 'p0', { kind: 'mark', target: changed.id })).toBe(false);
  });
  it('wrong distinct marks consume the three lives and never grant score', () => {
    const a = create('second-take');
    const original = structuredClone(a.entities);
    step(a, 9.1);
    const unchanged = a.entities.filter((e) => {
      const old = original.find((x) => x.id === e.id)!;
      return e.x === old.x && e.kind === old.kind && e.color === old.color;
    });
    for (const e of unchanged.slice(0, 3))
      expect(act(a, 'p0', { kind: 'mark', target: e.id })).toBe(true);
    expect(a.players[0].alive).toBe(false);
    expect(a.players[0].score).toBe(0);
  });
  it('the wire view hides answer sets, original scene, other marks, and reconstructible seed', () => {
    const s = createHotelState({
      seed: 77,
      participants: roster(),
      settings: { mode: 'custom', playlist: [{ gameId: 'second-take', rounds: 1 }] },
    });
    for (const p of s.roster)
      applyHotelAction(s, p.participantId, { phaseId: s.phaseId, action: { kind: 'ready' } });
    for (let i = 0; i < 190; i++) advanceHotel(s, 50);
    const view = getHotelView(s, 'p0');
    expect(view.arena.seed).toBe(0);
    expect(view.arena.secrets).toEqual({});
    expect(view.arena.players.find((p) => p.id === 'p1')?.data).toEqual({});
    expect(view.arena.data).not.toHaveProperty('answers');
    expect(view.arena.data).not.toHaveProperty('original');
  });
});

describe('Prompter: genuinely cooperative information', () => {
  it('the three standard rounds give two players three distinct sets of stage mechanisms', () => {
    const kinds = Array.from({ length: 3 }, (_, variant) =>
      create('prompter', 2, 19, variant)
        .entities.filter((e) => e.id.startsWith('lever-'))
        .map((e) => e.kind)
    );
    expect(kinds[0]).toContain('curtain');
    expect(kinds[1]).toContain('cake');
    expect(kinds[1]).toContain('saw');
    expect(kinds[2]).toContain('bell');
    expect(kinds[2]).toContain('gramophone');
    for (let variant = 0; variant < 3; variant++) {
      const a = create('prompter', 2, 19, variant),
        m = cognitiveModules.prompter!,
        v = m.view!(a, 'p0');
      const names = v.data.levers as { id: string; ru: string }[];
      for (const name of names)
        expect(a.entities.find((e) => e.id === name.id)?.label).toBe(name.ru);
    }
  });
  it('gives one reader a private cue; its operator bot waits for the relayed instruction', () => {
    const a = create('prompter'),
      m = cognitiveModules.prompter!;
    step(a, 2);
    const views = a.players.map((p) => ({ id: p.id, view: m.view!(a, p.id) }));
    const reader = views.find((v) => v.view.data.privateCue)!;
    const cue = reader.view.data.privateCue as { to: string; lever: string };
    expect(views.filter((v) => v.view.data.privateCue)).toHaveLength(1);
    expect(cue.to).not.toBe(reader.id);
    expect(m.bot(a, cue.to)).toEqual({});
    expect(act(a, reader.id, { kind: 'relay' })).toBe(true);
    const response = m.bot(a, cue.to);
    expect(response.action).toEqual({ kind: 'lever', target: cue.lever });
    expect(act(a, cue.to, response.action!)).toBe(true);
    expect(a.data.hits).toBe(1);
  });
  it('forbids operating another living participant’s mechanism', () => {
    const a = create('prompter');
    step(a, 2);
    expect(act(a, 'p0', { kind: 'lever', target: 'lever-2' })).toBe(false);
    expect(a.data.hits).toBe(0);
  });
  it('emergency stop is once per round and freezes danger while the round clock advances', () => {
    const a = create('prompter');
    step(a, 1);
    const deadline = Number(a.data.deadline);
    expect(act(a, 'p0', { kind: 'stop' })).toBe(true);
    expect(act(a, 'p1', { kind: 'stop' })).toBe(false);
    step(a, 2);
    expect(a.elapsed).toBeCloseTo(3);
    expect(Number(a.data.deadline)).toBeGreaterThan(deadline + 1.8);
    expect(a.data.mistakes).toBe(0);
  });
  it('immediately redirects a dead operator’s active instruction to the surviving mechanism owner', () => {
    const a = create('prompter', 3),
      m = cognitiveModules.prompter!;
    step(a, 2);
    const reader = a.players.find((p) => m.view!(a, p.id).data.privateCue)!;
    const cue = m.view!(a, reader.id).data.privateCue as { to: string; lever: string };
    const ix = Number(cue.lever.slice(6)),
      wrong = `lever-${ix % 2 === 0 ? ix + 1 : ix - 1}`;
    for (let n = 0; n < 3; n++) {
      expect(act(a, cue.to, { kind: 'lever', target: wrong })).toBe(true);
      step(a, 0.45);
    }
    expect(a.players.find((p) => p.id === cue.to)?.alive).toBe(false);
    const view = m.view!(a, reader.id);
    const mechanisms = view.data.levers as { id: string; owner: string }[];
    const newOwner = mechanisms.find((e) => e.id === cue.lever)!.owner;
    expect(newOwner).not.toBe(cue.to);
    expect((view.data.privateCue as { to: string }).to).toBe(newOwner);
    expect(act(a, reader.id, { kind: 'relay' })).toBe(true);
    expect((a.data.messages as { to: string }[])[0].to).toBe(newOwner);
  });
  it('can complete eight cues with two through six communicating computer participants', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const a = simulate('prompter', n, 19 + n, n % 3);
      expect(a.success).toBe(true);
      expect(a.complete).toBe(true);
      expect(a.data.hits).toBe(8);
    }
  });
});

describe('Waltz: authored chart and authoritative timing', () => {
  it('judges a note once; wrong lanes cannot consume it as correct', () => {
    const a = create('waltz');
    a.elapsed = 3;
    expect(act(a, 'p0', { kind: 'beat', value: 0 })).toBe(true);
    const score = a.players[0].score;
    expect(score).toBeGreaterThan(0);
    expect(act(a, 'p0', { kind: 'beat', value: 0 })).toBe(false);
    expect(a.players[0].score).toBe(score);
    expect(act(a, 'p1', { kind: 'beat', value: 1 })).toBe(true);
    expect(a.players[1].score).toBe(0);
    expect(a.players[1].health).toBe(5);
  });
  it('lets newcomers hear the first eight notes without losing the floor, then applies misses', () => {
    const a = create('waltz');
    step(a, 7);
    expect(a.players[0].alive).toBe(true);
    expect(a.players[0].health).toBe(5);
    step(a, 15);
    expect(a.players[0].alive).toBe(false);
    const score = a.players[0].score;
    expect(act(a, 'p0', { kind: 'beat', value: 0 })).toBe(false);
    expect(a.players[0].score).toBe(score);
  });
  it('all three authored variants are playable by the real bot cadence', () => {
    for (let variant = 0; variant < 3; variant++) {
      const a = simulate('waltz', 2, 38, variant);
      expect(a.players.every((p) => p.alive)).toBe(true);
      expect(a.players.every((p) => p.score > 2000)).toBe(true);
    }
  });
});

describe('Shadow Theatre: geometric cover', () => {
  it('moving an actual panel changes its projected width and cover', () => {
    const a = create('shadows');
    const p = a.players[0],
      base = Number(p.data.base);
    expect(act(a, 'p0', { kind: 'screen', x: base + 0.65, z: -1.2 })).toBe(true);
    expect(p.data.covered).toBe(false);
    const lamp = Number(p.data.lampX),
      target = Number(p.data.targetX),
      z = 0.9,
      factor = 6 / (3 - z);
    expect(act(a, 'p0', { kind: 'screen', x: base + lamp + (target - lamp) / factor, z })).toBe(
      true
    );
    expect(p.data.covered).toBe(true);
    expect(a.entities.find((e) => e.id === 'projection-p0')?.sx).toBeGreaterThan(1);
  });
  it('a pulse rewards covering the target and burns an uncovered opponent', () => {
    const a = create('shadows');
    const p = a.players[0],
      base = Number(p.data.base),
      lamp = Number(p.data.lampX),
      target = Number(p.data.targetX),
      factor = 6 / 2.1;
    act(a, 'p0', { kind: 'screen', x: base + lamp + (target - lamp) / factor, z: 0.9 });
    act(a, 'p1', { kind: 'screen', x: Number(a.players[1].data.base) - 0.68, z: -1.3 });
    step(a, 5.1);
    expect(p.score).toBe(10);
    expect(a.players[1].score).toBe(0);
    expect(a.players[1].health).toBe(2);
  });
  it('network input rejects NaN instead of corrupting the projection', () => {
    const s = createHotelState({
      seed: 5,
      participants: roster(),
      settings: { mode: 'custom', playlist: [{ gameId: 'shadows', rounds: 1 }] },
    });
    for (const p of s.roster)
      applyHotelAction(s, p.participantId, { phaseId: s.phaseId, action: { kind: 'ready' } });
    expect(() =>
      applyHotelAction(s, 'p0', { phaseId: s.phaseId, action: { kind: 'screen', x: NaN, z: 0 } })
    ).toThrow();
    expect(Number.isFinite(s.arena.players[0].x)).toBe(true);
  });
});

describe('Clockwork Ballet: secret programs and execution', () => {
  it('awards a gold tile only when the dancer reaches it, not for waiting or turning there', () => {
    const a = create('ballet'), p = a.players[0];
    a.data.goals = ['-2,2'];
    a.data.hazards = [];
    for (const command of ['forward', 'wait', 'left', 'right'])
      expect(act(a, p.id, { kind: 'program', target: command })).toBe(true);
    step(a, 8.1);
    expect(p.score).toBe(10);
    step(a, 5.1);
    expect(p.score).toBe(10);
    expect(p.data.visitedGoals).toEqual(['-2,2']);
  });
  it('seed 6559 builds unique legal goal cells even when a whole candidate row is hazardous', () => {
    const a = create('ballet', 2, 6559),
      goals = a.data.goals as string[],
      hazards = a.data.hazards as string[];
    expect(goals).toHaveLength(4);
    expect(new Set(goals).size).toBe(4);
    expect(goals.every((g) => !hazards.includes(g))).toBe(true);
    expect(a.entities.filter((e) => e.kind === 'goal-tile')).toHaveLength(4);
  });
  it('the visible dancer heading matches the direction of its forward program', () => {
    const a = create('ballet'),
      p = a.players[0];
    expect(Math.sin(p.angle)).toBeCloseTo(1);
    expect(Math.cos(p.angle)).toBeCloseTo(0);
    const before = p.x;
    act(a, 'p0', { kind: 'program', target: 'forward' });
    step(a, 8.1);
    expect(p.x).toBeGreaterThan(before);
    expect(Math.sin(p.angle)).toBeGreaterThan(0.99);
  });
  it('keeps the other program secret until simultaneous execution', () => {
    const a = create('ballet'),
      m = cognitiveModules.ballet!;
    expect(act(a, 'p1', { kind: 'program', target: 'forward' })).toBe(true);
    expect(act(a, 'p1', { kind: 'program', target: 'right' })).toBe(true);
    const own = m.view!(a, 'p1'),
      other = m.view!(a, 'p0');
    expect(own.players[1].data.plan).toEqual(['forward', 'right']);
    expect(other.players[1].data.plan).toEqual([]);
    step(a, 8.1);
    expect(m.view!(a, 'p0').players[1].data.plan).toEqual(['forward', 'right']);
  });
  it('limits a plan to four valid steps and refuses edits during execution', () => {
    const a = create('ballet');
    expect(act(a, 'p0', { kind: 'program', target: 'teleport' })).toBe(false);
    for (let i = 0; i < 4; i++)
      expect(act(a, 'p0', { kind: 'program', target: 'wait' })).toBe(true);
    expect(act(a, 'p0', { kind: 'program', target: 'jump' })).toBe(false);
    expect(act(a, 'p0', { kind: 'undo' })).toBe(true);
    expect((a.players[0].data.plan as string[]).length).toBe(3);
    step(a, 8.1);
    expect(act(a, 'p0', { kind: 'undo' })).toBe(false);
  });
  it('an off-board programmed jump physically eliminates a dancer', () => {
    const a = create('ballet');
    const p = a.players[0];
    p.data.direction = 3;
    act(a, 'p0', { kind: 'program', target: 'jump' });
    step(a, 8.1);
    expect(p.alive).toBe(false);
    expect(p.x).toBeLessThan(-3.75);
  });
});

describe('Silent Cinema: simultaneous construction, decoding and privacy', () => {
  it('accepts plain descriptions of the props and gestures actually available to the author', () => {
    const visibleDescriptions = [
      'ловит рыбу с зонтом', 'торт и чемодан', 'танцует и засыпает',
      'бежит с часами', 'дарит цветок и падает', 'прыгает со стулом',
      'танцует с рыбой', 'ест торт и засыпает', 'цветок и шляпа',
      'дрожит с часами', 'шляпа и зонт', 'идёт с чемоданом',
    ];
    expect(CINEMA_PROMPTS).toHaveLength(visibleDescriptions.length);
    for (const [index, description] of visibleDescriptions.entries()) {
      const prompt = CINEMA_PROMPTS[index];
      expect(prompt.props.every((prop) => CINEMA_PROPS.includes(prop as typeof CINEMA_PROPS[number]))).toBe(true);
      expect(prompt.gestures.every((gesture) => CINEMA_GESTURES.includes(gesture as typeof CINEMA_GESTURES[number]))).toBe(true);
      expect(cinemaAnswerMatches(prompt, description), prompt.ru).toBe(true);
    }
  });
  it.each(CINEMA_PROMPTS.map((p) => [p.ru, p] as const))(
    'accepts its exact canonical prompt: %s',
    (_name, prompt) => {
      expect(cinemaAnswerMatches(prompt, prompt.ru)).toBe(true);
      expect(cinemaAnswerMatches(prompt, prompt.en)).toBe(true);
    }
  );
  it('assigns every film to another participant exactly once for 2–6 seats', () => {
    for (let n = 2; n <= 6; n++)
      for (let variant = 0; variant < 10; variant++) {
        const a = create('silent-cinema', n, 35, variant),
          m = cognitiveModules['silent-cinema']!;
        const targets = a.players.map((p) => String(m.view!(a, p.id).data.target));
        expect(new Set(targets).size).toBe(n);
        expect(targets.every((t, i) => t !== a.players[i].id)).toBe(true);
      }
  });
  it('limits prop/gesture vocabulary and hides other films during construction', () => {
    const a = create('silent-cinema'),
      m = cognitiveModules['silent-cinema']!;
    expect(act(a, 'p0', { kind: 'prop', target: 'arbitrary-script' })).toBe(false);
    expect(act(a, 'p0', { kind: 'prop', target: 'fish' })).toBe(true);
    expect(act(a, 'p0', { kind: 'prop', target: 'umbrella' })).toBe(true);
    expect(act(a, 'p0', { kind: 'prop', target: 'hat' })).toBe(false);
    const other = m.view!(a, 'p1');
    expect(other.secrets).toEqual({});
    expect(other.entities.some((e) => e.owner === 'p0')).toBe(false);
    expect(other.data).not.toHaveProperty('films');
  });
  it('does not reveal another film’s prompt when asking a player to decode it', () => {
    const a = create('silent-cinema'),
      m = cognitiveModules['silent-cinema']!;
    step(a, 25.1);
    const v = m.view!(a, 'p0');
    expect(v.data.stage).toBe('guess');
    expect(v.data).toHaveProperty('ownPrompt');
    expect(v.data).not.toHaveProperty('films');
    expect(v.data).not.toHaveProperty('prompts');
    expect(v.secrets).toEqual({});
    expect(v.players).toHaveLength(1);
    expect(v.players[0].id).toBe(v.data.target);
  });
  it('limits guessing attempts and rate, then permits author synonym review only during screening', () => {
    const a = create('silent-cinema');
    step(a, 25.1);
    expect(act(a, 'p0', { kind: 'guess', text: 'wrong answer' })).toBe(true);
    expect(act(a, 'p0', { kind: 'guess', text: 'another wrong answer' })).toBe(false);
    expect(act(a, 'p1', { kind: 'accept' })).toBe(false);
    for (let i = 0; i < 3; i++) {
      step(a, 1.1);
      expect(act(a, 'p0', { kind: 'guess', text: 'still wrong' })).toBe(true);
    }
    step(a, 1.1);
    expect(act(a, 'p0', { kind: 'guess', text: 'fifth attempt' })).toBe(false);
    step(a, 11);
    expect(a.data.stage).toBe('screening');
    expect(act(a, 'p1', { kind: 'accept' })).toBe(true);
    expect(act(a, 'p1', { kind: 'accept' })).toBe(false);
  });
});

describe('Cognitive seeded lifecycle', () => {
  for (const id of [
    'second-take',
    'prompter',
    'waltz',
    'shadows',
    'ballet',
    'silent-cinema',
  ] as const)
    for (const n of [2, 4, 6])
      it(`${id}: ${n} computer participants produce finite legal states`, () => {
        for (const seed of [23, 94, 127]) {
          const a = simulate(id, n, seed, seed % 3);
          for (const p of a.players)
            for (const v of [p.x, p.y, p.z, p.health, p.score])
              expect(Number.isFinite(v)).toBe(true);
          for (const e of a.entities as Entity[])
            for (const v of [e.x, e.y, e.z]) expect(Number.isFinite(v)).toBe(true);
          expect(a.elapsed).toBeLessThan(a.duration + 0.1);
          if (id === 'prompter' || id === 'silent-cinema') expect(a.success).toBe(true);
          else expect(a.players.some((p) => p.score > 0)).toBe(true);
        }
      });
});
