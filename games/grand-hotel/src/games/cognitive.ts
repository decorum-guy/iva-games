import { baseArena, clamp, eliminate, emit, entity, publicArena, random } from '../game-utils';
import type { Arena, Entity, GameId, GameModule, GamePlayer } from '../types';

// SECOND TAKE — the answer set never appears in the wire view.
const PROP_KINDS = [
  'vase',
  'gramophone',
  'suitcase',
  'mask',
  'candle',
  'teapot',
  'portrait',
  'clock',
  'chair',
  'umbrella',
];
interface MemorySecret {
  original: Entity[];
  changed: Entity[];
  answers: string[];
  memory: Record<string, Entity[]>;
}
const memorySecret = (a: Arena) => a.secrets as unknown as MemorySecret;
const secondTake: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('second-take', seed, players, variant, 35);
    const rand = random(seed);
    const original = PROP_KINDS.map((kind, i) =>
      entity(`prop-${i}`, kind, ((i % 5) - 2) * 1.9, 0.7, Math.floor(i / 5) * 2 - 2, {
        interactive: true,
        color: ['#d2af67', '#5aada0', '#a95662', '#bcc8bd'][Math.floor(rand() * 4)],
        angle: 0,
      })
    );
    const changed = structuredClone(original);
    const ids = [...PROP_KINDS.keys()].sort(() => 0);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const answers = ids.slice(0, 3 + (variant % 3)).map((i) => {
      if (i % 3 === 0) changed[i].color = changed[i].color === '#d2af67' ? '#a95662' : '#d2af67';
      else if (i % 3 === 1) changed[i].x += 0.65;
      else changed[i].kind = PROP_KINDS[(i + 3) % PROP_KINDS.length];
      return changed[i].id;
    });
    a.secrets = { original, changed, answers, memory: {} };
    a.entities = structuredClone(original);
    a.data = { stage: 'study', foundCount: answers.length };
    for (const p of a.players) {
      p.z = 4;
      p.x = (p.seat - (players.length - 1) / 2) * 1.5;
      p.data = { found: [], wrong: [], lastTry: 7 };
    }
    return a;
  },
  step(a) {
    const sec = memorySecret(a);
    if (a.elapsed >= 8 && a.data.stage === 'study') {
      a.data.stage = 'blackout';
      for (const p of a.players.filter((p) => p.bot))
        sec.memory[p.id] = structuredClone(a.entities);
      a.entities = [];
      emit(a, 'blackout');
    }
    if (a.elapsed >= 9 && a.data.stage === 'blackout') {
      a.data.stage = 'find';
      a.entities = structuredClone(sec.changed);
      emit(a, 'bell');
    }
    for (const p of a.players) {
      p.progress = (p.data.found as string[]).length / sec.answers.length;
      if (!p.alive) {
        p.z = 2.45;
        continue;
      }
      // The chair travels toward a fixed blade during the search. A mistake
      // moves it closer, while finding every change ends the round safely.
      const searchTime = Math.max(0, Math.min(1, (a.elapsed - 9) / (a.duration - 9)));
      p.z = 4 - searchTime * 1.55 - (3 - p.health) * 0.3;
      if (a.elapsed >= a.duration && p.alive && p.progress < 1) eliminate(a, p, 'saw');
    }
    if (a.elapsed > 9 && a.players.every((p) => !p.alive || p.progress === 1)) a.complete = true;
  },
  act(a, id, act) {
    const p = a.players.find((p) => p.id === id);
    if (
      !p?.alive ||
      a.data.stage !== 'find' ||
      act.kind !== 'mark' ||
      !a.entities.some((e) => e.id === act.target)
    )
      return false;
    const found = p.data.found as string[],
      wrong = p.data.wrong as string[];
    if ([...found, ...wrong].includes(act.target!)) return false;
    if (memorySecret(a).answers.includes(act.target!)) {
      found.push(act.target!);
      p.score += 10 + Math.max(0, 35 - a.elapsed) / 35;
      emit(a, 'correct', id);
    } else {
      wrong.push(act.target!);
      p.health--;
      emit(a, 'wrong', id);
      if (p.health <= 0) {
        p.z = 2.45;
        eliminate(a, p, 'saw');
      }
    }
    return true;
  },
  bot(a, id) {
    const p = a.players.find((p) => p.id === id)!;
    if (a.data.stage !== 'find' || a.elapsed - Number(p.data.lastTry) < 3.5 || !p.alive) return {};
    p.data.lastTry = a.elapsed;
    const remembered = memorySecret(a).memory[id] || [];
    const marked = [...(p.data.found as string[]), ...(p.data.wrong as string[])];
    const target = a.entities.find(
      (e) =>
        !marked.includes(e.id) &&
        remembered.some(
          (o) => o.id === e.id && (o.kind !== e.kind || o.color !== e.color || o.x !== e.x)
        )
    );
    return target ? { action: { kind: 'mark', target: target.id } } : {};
  },
  view(a, id) {
    const v = publicArena(a);
    for (const p of v.players) if (p.id !== id) p.data = {};
    return v;
  },
};

// THE PROMPTER — private cue ownership and physical mechanisms are separate.
export const MECHANISMS = [
  { ru: 'Левый занавес', en: 'Left curtain', kind: 'curtain' },
  { ru: 'Правый занавес', en: 'Right curtain', kind: 'curtain' },
  { ru: 'Мостик', en: 'Bridge', kind: 'gate' },
  { ru: 'Прожектор', en: 'Spotlight', kind: 'spotlight' },
  { ru: 'Торт', en: 'Cake', kind: 'cake' },
  { ru: 'Люк', en: 'Trapdoor', kind: 'trapdoor' },
  { ru: 'Пила', en: 'Saw', kind: 'saw' },
  { ru: 'Лунный диск', en: 'Moon', kind: 'moon' },
  { ru: 'Оркестр', en: 'Orchestra', kind: 'gramophone' },
  { ru: 'Дым', en: 'Smoke', kind: 'vase' },
  { ru: 'Лестница', en: 'Stairs', kind: 'gate' },
  { ru: 'Колокол', en: 'Bell', kind: 'bell' },
];
interface Cue {
  lever: string;
  reader: string;
  operator: string;
  verb: number;
}
interface PrompterSecret {
  cues: Cue[];
}
interface Relay {
  from: string;
  to: string;
  lever: string;
  cue: number;
  ru: string;
  en: string;
}
function activeCue(a: Arena) {
  return (a.secrets as unknown as PrompterSecret).cues[Number(a.data.cueIndex)];
}
function cueWords(a: Arena, c: Cue) {
  const n = (Number(c.lever.split('-')[1]) + a.variant * 4) % MECHANISMS.length;
  return {
    ru: `На золотой метке: ${MECHANISMS[n].ru.toLowerCase()}!`,
    en: `At the gold mark: ${MECHANISMS[n].en.toLowerCase()}!`,
  };
}
function reassignPrompter(a: Arena) {
  const living = a.players.filter((p) => p.alive);
  if (!living.length) return;
  const ownerFor = (lever: string) => {
    const original = a.entities.find((e) => e.id === lever)?.owner;
    return (
      living.find((p) => p.id === original)?.id ||
      living[Number(lever.split('-')[1]) % living.length].id
    );
  };
  for (const cue of (a.secrets as unknown as PrompterSecret).cues)
    cue.operator = ownerFor(cue.lever);
  a.data.messages = (a.data.messages as Relay[]).map((m) => ({ ...m, to: ownerFor(m.lever) }));
}
function resolveCue(a: Arena, good: boolean) {
  const c = activeCue(a);
  if (!c) return;
  if (good) {
    a.data.hits = Number(a.data.hits) + 1;
    emit(a, 'correct', c.operator);
    a.entities.find((e) => e.id === c.lever)!.data = { active: true, at: a.elapsed };
  } else {
    a.data.mistakes = Number(a.data.mistakes) + 1;
    a.data.obscuredUntil = a.elapsed + 1.5;
    const p = a.players.find((p) => p.id === c.operator);
    if (p?.alive) {
      p.health--;
      if (!p.health) eliminate(a, p, 'trap');
    }
    emit(a, 'wrong', c.operator);
  }
  a.data.cueIndex = Number(a.data.cueIndex) + 1;
  a.data.deadline = a.elapsed + 4.6;
  a.data.windowOpens = a.elapsed + 0.65;
  a.data.messages = [];
  const actor = a.entities.find((e) => e.id === 'actor')!;
  actor.x = -4 + Number(a.data.hits) * 1.1;
  const living = a.players.filter((p) => p.alive);
  for (const q of (a.secrets as unknown as PrompterSecret).cues)
    if (!living.some((p) => p.id === q.operator) && living.length)
      q.operator = living[Number(q.lever.split('-')[1]) % living.length].id;
  if (Number(a.data.cueIndex) >= 8 || !living.length) {
    a.success = Number(a.data.hits) >= 6 && living.length > 0;
    a.data.finalAt = a.elapsed;
  }
}
const prompter: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('prompter', seed, players, variant, 45);
    const rand = random(seed);
    const count = players.length * 2;
    const cues: Cue[] = Array.from({ length: 8 }, (_, i) => {
      const index = (i + Math.floor(rand() * count)) % count;
      const op = players[Math.floor(index / 2)];
      return {
        lever: `lever-${index}`,
        operator: op.id,
        reader: players[(op.seat + 1) % players.length].id,
        verb: variant % 3,
      };
    });
    a.secrets = { cues };
    a.data = {
      cueIndex: 0,
      hits: 0,
      mistakes: 0,
      deadline: 5.6,
      windowOpens: 1,
      stopUntil: 0,
      stopAvailable: true,
      obscuredUntil: 0,
      messages: [],
      scene: variant % 3,
    };
    a.entities = [
      entity('actor', 'actor', -4, 0, -2.2, { color: '#e6cc97' }),
      ...Array.from({ length: count }, (_, i) =>
        entity(
          `lever-${i}`,
          MECHANISMS[(i + variant * 4) % MECHANISMS.length].kind,
          ((i % 6) - 2.5) * 1.6,
          0,
          -3 + Math.floor(i / 6) * 1.3,
          {
            label: MECHANISMS[(i + variant * 4) % MECHANISMS.length].ru,
            owner: players[Math.floor(i / 2)].id,
            data: { active: false },
          }
        )
      ),
    ];
    for (const p of a.players) {
      p.z = 3.5;
      p.x = (p.seat - (players.length - 1) / 2) * 1.7;
      p.data = { lastRelay: -1, lastAct: -1 };
    }
    return a;
  },
  step(a, dt) {
    if (a.data.finalAt !== undefined) {
      if (a.elapsed - Number(a.data.finalAt) > 1.8) a.complete = true;
      return;
    }
    if (a.elapsed < Number(a.data.stopUntil)) {
      a.data.deadline = Number(a.data.deadline) + dt;
      a.data.windowOpens = Number(a.data.windowOpens) + dt;
      return;
    }
    const actor = a.entities.find((e) => e.id === 'actor')!;
    actor.z = -2.2 + Math.sin(a.elapsed * 2) * 0.2;
    actor.data = { walking: a.elapsed < Number(a.data.windowOpens) };
    if (a.elapsed >= Number(a.data.deadline)) resolveCue(a, false);
    for (const p of a.players) p.score = Number(a.data.hits);
  },
  act(a, id, act) {
    const p = a.players.find((p) => p.id === id);
    const c = activeCue(a);
    if (!p || !c || a.data.finalAt !== undefined) return false;
    if (act.kind === 'relay' && c.reader === id) {
      if (a.elapsed - Number(p.data.lastRelay) < 0.6) return false;
      p.data.lastRelay = a.elapsed;
      const msg: Relay = {
        from: id,
        to: c.operator,
        lever: c.lever,
        cue: Number(a.data.cueIndex),
        ...cueWords(a, c),
      };
      a.data.messages = [msg];
      emit(a, 'relay', id);
      return true;
    }
    if (act.kind === 'stop' && a.data.stopAvailable) {
      a.data.stopAvailable = false;
      a.data.stopUntil = a.elapsed + 3;
      emit(a, 'brake', id);
      return true;
    }
    if (
      act.kind !== 'lever' ||
      !p.alive ||
      a.elapsed < Number(a.data.stopUntil) ||
      a.elapsed - Number(p.data.lastAct) < 0.4
    )
      return false;
    const lever = a.entities.find((e) => e.id === act.target);
    if (!lever) return false;
    const owners = new Map<string, string>();
    for (const e of a.entities.filter((e) => e.id.startsWith('lever-'))) {
      const owner = a.players.find((p) => p.id === e.owner);
      owners.set(
        e.id,
        owner?.alive
          ? owner.id
          : a.players.filter((p) => p.alive)[
              Number(e.id.split('-')[1]) % a.players.filter((p) => p.alive).length
            ]?.id
      );
    }
    if (owners.get(lever.id) !== id) return false;
    p.data.lastAct = a.elapsed;
    if (c.lever === lever.id && a.elapsed >= Number(a.data.windowOpens)) resolveCue(a, true);
    else {
      p.health--;
      a.data.mistakes = Number(a.data.mistakes) + 1;
      a.data.obscuredUntil = a.elapsed + 1;
      if (!p.health) {
        eliminate(a, p, 'trap');
        reassignPrompter(a);
      }
      emit(a, 'wrong', id);
    }
    return true;
  },
  bot(a, id) {
    const c = activeCue(a);
    if (!c || a.data.finalAt !== undefined) return {};
    const p = a.players.find((p) => p.id === id)!;
    if (
      c.reader === id &&
      a.elapsed > Number(a.data.windowOpens) + 0.3 &&
      a.elapsed - Number(p.data.lastRelay) > 1
    )
      return { action: { kind: 'relay' } };
    const msg = (a.data.messages as Relay[]).find(
      (m) => m.to === id && m.cue === Number(a.data.cueIndex)
    );
    if (msg && p.alive && a.elapsed > Number(a.data.windowOpens) + 0.65)
      return { action: { kind: 'lever', target: msg.lever } };
    return {};
  },
  view(a, id) {
    const v = publicArena(a);
    const c = activeCue(a);
    if (c && c.reader === id)
      v.data.privateCue = {
        ...cueWords(a, c),
        to: c.operator,
        lever: c.lever,
        opens: Number(a.data.windowOpens),
        deadline: Number(a.data.deadline),
      };
    const living = a.players.filter((p) => p.alive);
    v.data.levers = a.entities
      .filter((e) => e.id.startsWith('lever-'))
      .map((e) => {
        const ix = Number(e.id.split('-')[1]);
        return {
          id: e.id,
          ...MECHANISMS[(ix + a.variant * 4) % MECHANISMS.length],
          owner: living.some((p) => p.id === e.owner) ? e.owner : living[ix % living.length]?.id,
        };
      });
    return v;
  },
};

// WALTZ — a common authored rhythm chart, evaluated against the authoritative clock.
export interface RhythmNote {
  id: number;
  time: number;
  lane: 0 | 1;
}
const waltzPracticeNotes = 8;
const waltz: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('waltz', seed, players, variant, 35);
    const bpm = 108;
    const beat = 60 / bpm;
    const notes: RhythmNote[] = [];
    for (let i = 0; i < 49; i++) {
      if (variant % 3 === 0 && i % 4 === 3) continue;
      notes.push({
        id: notes.length,
        time: 3 + i * beat + (variant % 3 === 1 && i % 4 === 2 ? beat / 2 : 0),
        lane: i % 4 === 0 || i % 4 === 3 ? 0 : 1,
      });
    }
    a.data = { notes, bpm, beat, starts: 3 };
    for (const p of a.players) {
      p.health = 5;
      p.x = (p.seat - (players.length - 1) / 2) * 1.8;
      p.z = 0;
      p.data = { judged: [], combo: 0, feedback: '', feedbackAt: -1 };
      a.entities.push(
        entity(`dance-${p.id}`, 'dance-floor', p.x, -0.15, 0, { owner: p.id, sx: 1.6, sz: 2.3 })
      );
    }
    return a;
  },
  step(a) {
    const notes = a.data.notes as RhythmNote[];
    for (const p of a.players) {
      if (!p.alive) continue;
      const judged = p.data.judged as number[];
      for (const n of notes)
        if (a.elapsed > n.time + 0.48 && !judged.includes(n.id)) {
          judged.push(n.id);
          if (n.id >= waltzPracticeNotes) p.health--;
          p.data.combo = 0;
          p.data.feedback = 'miss';
          p.data.feedbackAt = a.elapsed;
          emit(a, 'wrong', p.id);
          if (p.health <= 0) {
            eliminate(a, p, 'fall');
            break;
          }
        }
      p.pose = Number(p.data.feedbackAt) > a.elapsed - 0.22 ? 'dance' : 'idle';
    }
    if (a.players.every((p) => !p.alive)) a.complete = true;
  },
  act(a, id, act) {
    const p = a.players.find((p) => p.id === id);
    if (!p?.alive || act.kind !== 'beat' || (act.value !== 0 && act.value !== 1) || a.elapsed < 2)
      return false;
    const judged = p.data.judged as number[];
    const notes = a.data.notes as RhythmNote[];
    const n = notes
      .filter(
        (n) => n.lane === act.value && !judged.includes(n.id) && Math.abs(n.time - a.elapsed) < 0.32
      )
      .sort((n, m) => Math.abs(n.time - a.elapsed) - Math.abs(m.time - a.elapsed))[0];
    if (n) {
      judged.push(n.id);
      const perfect = Math.abs(n.time - a.elapsed) < 0.12;
      p.data.combo = Number(p.data.combo) + 1;
      p.score += (perfect ? 100 : 60) + Math.min(Number(p.data.combo), 10) * 5;
      p.data.feedback = perfect ? 'perfect' : 'good';
      p.data.feedbackAt = a.elapsed;
      emit(a, perfect ? 'perfect' : 'correct', id);
    } else {
      if (a.elapsed - Number(p.data.feedbackAt) < 0.12) return false;
      if (notes.filter((note) => note.time <= a.elapsed).length >= waltzPracticeNotes)
        p.health--;
      p.data.combo = 0;
      p.data.feedback = 'miss';
      p.data.feedbackAt = a.elapsed;
      if (!p.health) eliminate(a, p, 'fall');
      else emit(a, 'wrong', id);
    }
    return true;
  },
  bot(a, id) {
    const p = a.players.find((p) => p.id === id)!;
    if (!p.alive) return {};
    const n = (a.data.notes as RhythmNote[]).find(
      (n) => !(p.data.judged as number[]).includes(n.id) && Math.abs(n.time - a.elapsed) < 0.1
    );
    return n ? { action: { kind: 'beat', value: n.lane } } : {};
  },
};

// SHADOW THEATRE — perspective projection is the actual cover test.
interface ShadowStation {
  base: number;
  panelX: number;
  panelZ: number;
  lampX: number;
  targetX: number;
  shadowX: number;
  shadowWidth: number;
  covered: boolean;
  burnUntil: number;
}
const station = (p: GamePlayer) => p.data as unknown as ShadowStation;
function project(p: GamePlayer) {
  const s = station(p);
  const factor = 6 / (3 - s.panelZ);
  s.shadowX = s.lampX + (s.panelX - s.lampX) * factor;
  s.shadowWidth = 0.42 * factor;
  s.covered = Math.abs(s.shadowX - s.targetX) + 0.24 < s.shadowWidth / 2;
}
function refreshShadows(a: Arena) {
  for (const p of a.players) {
    const s = station(p);
    project(p);
    p.x = s.base + s.targetX;
    p.z = -2.8;
    for (const e of a.entities.filter((e) => e.owner === p.id)) {
      if (e.kind === 'shadow-prop') {
        e.x = s.base + s.panelX;
        e.z = s.panelZ;
      }
      if (e.kind === 'spotlight') {
        e.x = s.base + s.lampX;
      }
      if (e.kind === 'projection') {
        e.x = s.base + s.shadowX;
        e.sx = s.shadowWidth;
        e.data = { covered: s.covered };
      }
    }
  }
}
const shadows: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('shadows', seed, players, variant, 40);
    a.data = { pulse: 0, nextPulse: 5, pulseUntil: 0 };
    for (const p of a.players) {
      const base = (p.seat - (players.length - 1) / 2) * 1.8;
      p.data = {
        base,
        panelX: 0,
        panelZ: 0,
        lampX: -0.4,
        targetX: 0.35,
        shadowX: 0,
        shadowWidth: 1,
        covered: false,
        burnUntil: 0,
      };
      a.entities.push(
        entity(`screen-${p.id}`, 'screen', base, 1.1, -3.15, {
          sx: 1.65,
          sy: 2.2,
          sz: 0.1,
          owner: p.id,
        }),
        entity(`panel-${p.id}`, 'shadow-prop', base, 1, 0, {
          sx: 0.42,
          sy: 1.8,
          owner: p.id,
          interactive: true,
        }),
        entity(`lamp-${p.id}`, 'spotlight', base - 0.4, 1.3, 3, { owner: p.id }),
        entity(`projection-${p.id}`, 'projection', base, 1.05, -2.98, {
          sx: 1,
          sy: 2.1,
          owner: p.id,
        })
      );
    }
    refreshShadows(a);
    return a;
  },
  step(a, dt, inputs) {
    for (const p of a.players) {
      if (!p.alive) continue;
      const s = station(p),
        i = inputs[p.id];
      if (i) {
        s.panelX = clamp(s.panelX + i.moveX * dt * 1.05, -0.68, 0.68);
        s.panelZ = clamp(s.panelZ + i.moveZ * dt * 1.4, -1.3, 1.4);
      }
    }
    refreshShadows(a);
    if (a.elapsed >= Number(a.data.nextPulse)) {
      a.data.pulse = Number(a.data.pulse) + 1;
      a.data.pulseUntil = a.elapsed + 0.5;
      a.data.nextPulse = Number(a.data.nextPulse) + 6;
      for (const p of a.players) {
        if (!p.alive) continue;
        const s = station(p);
        if (s.covered) {
          p.score += 10;
          emit(a, 'correct', p.id);
        } else {
          p.health--;
          s.burnUntil = a.elapsed + 0.8;
          emit(a, 'burn', p.id);
          if (!p.health) eliminate(a, p, 'burn');
        }
      }
      a.data.changeAt = a.elapsed + 0.8;
    }
    if (a.data.changeAt && a.elapsed >= Number(a.data.changeAt)) {
      const rand = random(a.seed + Number(a.data.pulse) * 79);
      const lamp = (rand() - 0.5) * 1.2,
        target = (rand() - 0.5) * 0.9;
      for (const p of a.players) {
        const s = station(p);
        s.lampX = lamp;
        s.targetX = target;
      }
      a.data.changeAt = 0;
      refreshShadows(a);
    }
    if (a.players.every((p) => !p.alive)) a.complete = true;
  },
  act(a, id, act) {
    const p = a.players.find((p) => p.id === id);
    if (!p?.alive || act.kind !== 'screen' || act.x === undefined || act.z === undefined)
      return false;
    const s = station(p);
    s.panelX = clamp(act.x - s.base, -0.68, 0.68);
    s.panelZ = clamp(act.z, -1.3, 1.4);
    refreshShadows(a);
    return true;
  },
  bot(a, id) {
    const p = a.players.find((p) => p.id === id)!;
    if (!p.alive) return {};
    const s = station(p);
    const targetZ = 0.9,
      factor = 6 / (3 - targetZ);
    const targetX = s.lampX + (s.targetX - s.lampX) / factor;
    return {
      input: {
        moveX: clamp((targetX - s.panelX) * 3, -1, 1),
        moveZ: clamp((targetZ - s.panelZ) * 3, -1, 1),
      },
    };
  },
};

// CLOCKWORK BALLET — hidden simultaneous four-step programs on a public board.
export const BALLET_COMMANDS = ['forward', 'left', 'right', 'jump', 'wait'] as const;
const dir = (n: number) =>
  [
    { x: 0, z: -1 },
    { x: 1, z: 0 },
    { x: 0, z: 1 },
    { x: -1, z: 0 },
  ][((n % 4) + 4) % 4];
interface BalletDancer {
  gx: number;
  gz: number;
  direction: number;
  plan: string[];
  lastStep: number;
  jumpUntil: number;
  visitedGoals?: string[];
}
const dancer = (p: GamePlayer) => p.data as unknown as BalletDancer;
function balletBoard(a: Arena, cycle: number) {
  const rand = random(a.seed + cycle * 97),
    hazards: string[] = [];
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(rand() * 7) - 3,
      z = Math.floor(rand() * 7) - 3,
      key = `${x},${z}`;
    if (!hazards.includes(key) && !a.players.some((p) => dancer(p).gx === x && dancer(p).gz === z))
      hazards.push(key);
  }
  const legal: string[] = [];
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) if (!hazards.includes(`${x},${z}`)) legal.push(`${x},${z}`);
  for (let i = legal.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [legal[i], legal[j]] = [legal[j], legal[i]];
  }
  const goals = legal.slice(0, 4);
  a.data.hazards = hazards;
  a.data.goals = goals;
  a.entities = [];
  for (let x = -3; x <= 3; x++)
    for (let z = -3; z <= 3; z++) {
      const key = `${x},${z}`;
      a.entities.push(
        entity(
          `tile-${key}`,
          goals.includes(key) ? 'goal-tile' : hazards.includes(key) ? 'hazard-tile' : 'ballet-tile',
          x * 1.25,
          -0.12,
          z * 1.25,
          { sx: 1.18, sy: 0.2, sz: 1.18, data: { hazard: hazards.includes(key) } }
        )
      );
    }
}
function balletStep(a: Arena, index: number) {
  const proposals = new Map<string, { x: number; z: number; jump: boolean }>();
  for (const p of a.players) {
    if (!p.alive) continue;
    const d = dancer(p),
      act = d.plan[index] || 'wait';
    const v = dir(d.direction);
    if (act === 'left') d.direction = (d.direction + 3) % 4;
    if (act === 'right') d.direction = (d.direction + 1) % 4;
    const n = act === 'jump' ? 2 : act === 'forward' ? 1 : 0;
    proposals.set(p.id, { x: d.gx + v.x * n, z: d.gz + v.z * n, jump: act === 'jump' });
    p.angle = Math.atan2(dir(d.direction).x, dir(d.direction).z);
    d.lastStep = index;
  }
  for (const p of a.players) {
    const target = proposals.get(p.id);
    if (!target || !p.alive) continue;
    const d = dancer(p);
    const beforeX = d.gx, beforeZ = d.gz;
    if (Math.abs(target.x) > 3 || Math.abs(target.z) > 3) {
      p.x = target.x * 1.25;
      p.z = target.z * 1.25;
      eliminate(a, p, 'fall');
      continue;
    }
    const collided = [...proposals].some(
      ([id, t]) => id !== p.id && t.x === target.x && t.z === target.z && !t.jump && !target.jump
    );
    if (collided) {
      p.health--;
      emit(a, 'collision', p.id);
    } else {
      d.gx = target.x;
      d.gz = target.z;
      if (target.jump) d.jumpUntil = a.elapsed + 0.8;
    }
    if ((a.data.hazards as string[]).includes(`${d.gx},${d.gz}`) && !target.jump) {
      p.health--;
      emit(a, 'crush', p.id);
    }
    if (p.health <= 0) {
      eliminate(a, p, 'crush');
      continue;
    }
    const goals = a.data.goals as string[];
    const key = `${d.gx},${d.gz}`;
    if ((d.gx !== beforeX || d.gz !== beforeZ) && goals.includes(key) && !d.visitedGoals?.includes(key)) {
      (d.visitedGoals ??= []).push(key);
      p.score += 10;
      emit(a, 'correct', p.id);
    }
    p.x = d.gx * 1.25;
    p.z = d.gz * 1.25;
  }
}
const ballet: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('ballet', seed, players, variant, 45);
    const starts = [
      [-3, 2],
      [3, -2],
      [2, 3],
      [-2, -3],
      [-3, -2],
      [3, 2],
    ];
    for (const p of a.players) {
      const [gx, gz] = starts[p.seat];
      p.data = { gx, gz, direction: gx < 0 ? 1 : 3, plan: [], lastStep: -1, jumpUntil: 0, visitedGoals: [] };
      p.x = gx * 1.25;
      p.z = gz * 1.25;
      p.angle = Math.atan2(dir(dancer(p).direction).x, dir(dancer(p).direction).z);
    }
    a.data = { cycle: 0, stage: 'plan', executed: -1 };
    balletBoard(a, 0);
    return a;
  },
  step(a) {
    const cycle = Math.min(2, Math.floor(a.elapsed / 15));
    if (cycle !== a.data.cycle) {
      a.data.cycle = cycle;
      a.data.executed = -1;
      for (const p of a.players) {
        dancer(p).plan = [];
        dancer(p).visitedGoals = [];
      }
      balletBoard(a, cycle);
    }
    const t = a.elapsed - cycle * 15;
    a.data.stage = t < 8 ? 'plan' : 'execute';
    a.data.remaining = t < 8 ? 8 - t : 15 - t;
    if (t >= 8) {
      const step = Math.min(3, Math.floor((t - 8) / 1.65));
      while (Number(a.data.executed) < step) {
        a.data.executed = Number(a.data.executed) + 1;
        balletStep(a, Number(a.data.executed));
      }
    }
    for (const p of a.players) {
      const d = dancer(p);
      p.y =
        p.alive && a.elapsed < d.jumpUntil
          ? Math.sin(((d.jumpUntil - a.elapsed) / 0.8) * Math.PI) * 1.2
          : 0;
      p.pose = p.y > 0.1 ? 'jump' : 'idle';
    }
    if (a.players.every((p) => !p.alive)) a.complete = true;
  },
  act(a, id, act) {
    const p = a.players.find((p) => p.id === id);
    if (!p?.alive || a.data.stage !== 'plan') return false;
    const d = dancer(p);
    if (act.kind === 'undo') {
      if (!d.plan.length) return false;
      d.plan.pop();
      return true;
    }
    if (
      act.kind === 'program' &&
      BALLET_COMMANDS.includes(act.target as (typeof BALLET_COMMANDS)[number]) &&
      d.plan.length < 4
    ) {
      d.plan.push(act.target!);
      return true;
    }
    return false;
  },
  bot(a, id) {
    const p = a.players.find((p) => p.id === id)!;
    const d = dancer(p);
    if (!p.alive || a.data.stage !== 'plan' || d.plan.length >= 4) return {};
    let x = d.gx,
      z = d.gz,
      orientation = d.direction;
    for (const cmd of d.plan) {
      if (cmd === 'left') orientation = (orientation + 3) % 4;
      else if (cmd === 'right') orientation = (orientation + 1) % 4;
      else {
        const v = dir(orientation),
          n = cmd === 'jump' ? 2 : cmd === 'forward' ? 1 : 0;
        x += v.x * n;
        z += v.z * n;
      }
    }
    const goals = (a.data.goals as string[]).map((k) => k.split(',').map(Number));
    let best = 'wait',
      value = -Infinity;
    for (const cmd of BALLET_COMMANDS) {
      const o =
        cmd === 'left'
          ? (orientation + 3) % 4
          : cmd === 'right'
            ? (orientation + 1) % 4
            : orientation;
      const v = dir(o),
        n = cmd === 'jump' ? 2 : cmd === 'forward' ? 1 : 0,
        nx = x + v.x * n,
        nz = z + v.z * n;
      if (Math.abs(nx) > 3 || Math.abs(nz) > 3) continue;
      const distance = Math.min(...goals.map(([gx, gz]) => Math.hypot(gx - nx, gz - nz)));
      const hazard = (a.data.hazards as string[]).includes(`${nx},${nz}`) && cmd !== 'jump';
      const ahead = Math.min(
        ...goals.map(([gx, gz]) => Math.hypot(gx - (nx + v.x), gz - (nz + v.z)))
      );
      const score = -distance * 2 - ahead * 0.3 - (hazard ? 100 : 0) - (cmd === 'wait' ? 0.3 : 0);
      if (score > value) {
        value = score;
        best = cmd;
      }
    }
    return { action: { kind: 'program', target: best } };
  },
  view(a, id) {
    const v = publicArena(a);
    if (a.data.stage === 'plan')
      for (const p of v.players) if (p.id !== id) p.data = { ...p.data, plan: [] };
    return v;
  },
};

// SILENT CINEMA — authored prop/action vocabulary; no external generative judge.
export const CINEMA_PROPS = [
  'umbrella',
  'fish',
  'hat',
  'cake',
  'flower',
  'clock',
  'chair',
  'suitcase',
] as const;
export const CINEMA_GESTURES = [
  'walk',
  'run',
  'jump',
  'fall',
  'fish',
  'dance',
  'hide',
  'give',
  'sleep',
  'shiver',
  'eat',
  'bow',
] as const;
export interface CinemaPrompt {
  ru: string;
  en: string;
  props: string[];
  gestures: string[];
  answers: string[][];
}
export const CINEMA_PROMPTS: CinemaPrompt[] = [
  {
    ru: 'Ловит рыбу с зонтом',
    en: 'Fishing with an umbrella',
    props: ['fish', 'umbrella'],
    gestures: ['fish', 'shiver'],
    answers: [
      ['рыб', 'зонт'],
      ['fish', 'umbrella'],
    ],
  },
  {
    ru: 'Прячет торт и дарит чемодан',
    en: 'Hiding a cake and giving away a suitcase',
    props: ['cake', 'suitcase'],
    gestures: ['hide', 'give'],
    answers: [
      ['торт', 'чемод'],
      ['cake', 'suitcase'],
    ],
  },
  {
    ru: 'Танцует, потом засыпает',
    en: 'Dancing, then falling asleep',
    props: ['chair'],
    gestures: ['dance', 'sleep'],
    answers: [
      ['сп', 'танц'],
      ['сон', 'танц'],
      ['засып', 'танц'],
      ['sleep', 'danc'],
    ],
  },
  {
    ru: 'Бежит с часами и чемоданом, потом падает',
    en: 'Running with a clock and suitcase, then falling',
    props: ['clock', 'suitcase'],
    gestures: ['run', 'fall'],
    answers: [
      ['беж', 'час'],
      ['час', 'чемод'],
      ['run', 'clock'],
      ['clock', 'suitcase'],
    ],
  },
  {
    ru: 'Дарит цветы и падает',
    en: 'Giving flowers and falling over',
    props: ['flower'],
    gestures: ['give', 'fall'],
    answers: [
      ['цвет', 'пад'],
      ['букет', 'пад'],
      ['flower', 'fall'],
    ],
  },
  {
    ru: 'Бежит со стулом и прыгает',
    en: 'Running with a chair and jumping',
    props: ['chair'],
    gestures: ['run', 'jump'],
    answers: [
      ['прыг', 'стул'],
      ['перепрыг', 'стул'],
      ['jump', 'chair'],
    ],
  },
  {
    ru: 'Танцует с рыбой',
    en: 'Dancing with a fish',
    props: ['fish'],
    gestures: ['dance', 'bow'],
    answers: [
      ['танц', 'рыб'],
      ['danc', 'fish'],
    ],
  },
  {
    ru: 'Ест торт, потом засыпает',
    en: 'Eating cake, then falling asleep',
    props: ['cake'],
    gestures: ['eat', 'sleep'],
    answers: [
      ['торт', 'сне'],
      ['торт', 'сп'],
      ['торт', 'засып'],
      ['cake', 'sleep'],
    ],
  },
  {
    ru: 'Прячется с цветком и шляпой',
    en: 'Hiding with a flower and a hat',
    props: ['flower', 'hat'],
    gestures: ['hide', 'bow'],
    answers: [
      ['цвет', 'шляп'],
      ['flower', 'hat'],
    ],
  },
  {
    ru: 'Дрожит и прячется с часами',
    en: 'Shivering and hiding with a clock',
    props: ['clock'],
    gestures: ['shiver', 'hide'],
    answers: [
      ['дрож', 'час'],
      ['пряч', 'час'],
      ['shiver', 'clock'],
      ['hid', 'clock'],
    ],
  },
  {
    ru: 'Бежит и прыгает с шляпой и зонтом',
    en: 'Running and jumping with a hat and umbrella',
    props: ['hat', 'umbrella'],
    gestures: ['run', 'jump'],
    answers: [
      ['шляп', 'зонт'],
      ['шляп', 'прыг'],
      ['hat', 'umbrella'],
      ['hat', 'jump'],
    ],
  },
  {
    ru: 'Идёт с чемоданом, потом падает',
    en: 'Walking with a suitcase, then falling',
    props: ['suitcase'],
    gestures: ['walk', 'fall'],
    answers: [
      ['ид', 'чемод'],
      ['пад', 'чемод'],
      ['walk', 'suitcase'],
      ['fall', 'suitcase'],
    ],
  },
];
export interface CinemaClip {
  props: string[];
  gestures: string[];
  guess: string;
  attempts: number;
  solved: boolean;
  reviewed: boolean;
  highlight: string;
  lastGuess: number;
}
interface CinemaSecrets {
  prompts: Record<string, number>;
  assignment: Record<string, string>;
  clips: Record<string, CinemaClip>;
}
const cinemaSecret = (a: Arena) => a.secrets as unknown as CinemaSecrets;
const normaliseAnswer = (s: string) =>
  s
    .toLocaleLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^a-zа-я0-9\s]/g, ' ')
    .trim();
export function cinemaAnswerMatches(prompt: CinemaPrompt, value: string) {
  const n = normaliseAnswer(value);
  return prompt.answers.some((words) => words.every((word) => n.includes(word)));
}
function cinemaViewEntities(a: Arena, ids: string[]) {
  const sec = cinemaSecret(a);
  const entities: Entity[] = [];
  for (const id of ids) {
    const p = a.players.find((p) => p.id === id)!;
    const clip = sec.clips[id];
    for (const [i, kind] of clip.props.entries())
      entities.push(
        entity(`film-${id}-${i}`, kind, p.x + (i - 0.5) * 0.8, 0.5, p.z - 0.4, {
          owner: id,
          interactive: true,
          data: { highlight: clip.highlight === kind },
        })
      );
  }
  return entities;
}
function cinemaPhase(a: Arena) {
  return a.elapsed < 25 ? 'create' : a.elapsed < 40 ? 'guess' : 'screening';
}
const silentCinema: GameModule = {
  create(seed, players, variant) {
    const a = baseArena('silent-cinema', seed, players, variant, 60);
    const rand = random(seed);
    const order = [...CINEMA_PROMPTS.keys()];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const prompts: Record<string, number> = {},
      assignment: Record<string, string> = {},
      clips: Record<string, CinemaClip> = {};
    for (const p of a.players) {
      prompts[p.id] = order[p.seat];
      assignment[p.id] =
        players[(p.seat + 1 + (variant % (players.length - 1))) % players.length].id;
      clips[p.id] = {
        props: [],
        gestures: [],
        guess: '',
        attempts: 0,
        solved: false,
        reviewed: false,
        highlight: '',
        lastGuess: -2,
      };
      p.x = (p.seat - (players.length - 1) / 2) * 1.7;
      p.z = 0;
    }
    a.secrets = { prompts, assignment, clips };
    a.data = {
      stage: 'create',
      solved: 0,
      required: players.length === 2 ? 2 : players.length === 3 ? 3 : players.length - 1,
    };
    return a;
  },
  step(a) {
    const sec = cinemaSecret(a),
      stage = cinemaPhase(a);
    if (a.data.stage !== stage) {
      a.data.stage = stage;
      emit(a, 'bell');
    }
    a.data.solved = Object.values(sec.clips).filter((c) => c.solved).length;
    a.success = Number(a.data.solved) >= Number(a.data.required);
    for (const p of a.players) {
      const c = sec.clips[p.id];
      p.pose = c.gestures.length
        ? c.gestures[Math.floor(a.elapsed / 1.6) % c.gestures.length]
        : 'idle';
      p.score = c.solved ? 1 : 0;
    }
    if (a.elapsed >= 59.5) {
      for (const p of a.players) if (!sec.clips[p.id].solved) eliminate(a, p, 'press');
    }
  },
  act(a, id, act) {
    const sec = cinemaSecret(a),
      clip = sec.clips[id];
    if (!clip) return false;
    const stage = cinemaPhase(a);
    if (stage === 'create') {
      if (
        act.kind === 'prop' &&
        CINEMA_PROPS.includes(act.target as (typeof CINEMA_PROPS)[number])
      ) {
        if (clip.props.includes(act.target!))
          clip.props = clip.props.filter((p) => p !== act.target);
        else if (clip.props.length < 2) clip.props.push(act.target!);
        else return false;
        return true;
      }
      if (
        act.kind === 'gesture' &&
        CINEMA_GESTURES.includes(act.target as (typeof CINEMA_GESTURES)[number]) &&
        clip.gestures.length < 4
      ) {
        clip.gestures.push(act.target!);
        return true;
      }
      if (act.kind === 'undo') {
        clip.gestures.pop();
        return true;
      }
      return false;
    }
    if (stage === 'guess' && act.kind === 'guess' && typeof act.text === 'string') {
      const target = sec.assignment[id],
        other = sec.clips[target];
      if (other.solved || other.attempts >= 4 || a.elapsed - other.lastGuess < 1) return false;
      other.guess = act.text.trim().slice(0, 120);
      other.lastGuess = a.elapsed;
      other.attempts++;
      if (cinemaAnswerMatches(CINEMA_PROMPTS[sec.prompts[target]], other.guess)) {
        other.solved = true;
        emit(a, 'correct', id);
      } else emit(a, 'wrong', id);
      return true;
    }
    if (stage === 'guess' && act.kind === 'highlight' && clip.props.includes(act.target!)) {
      clip.highlight = act.target!;
      return true;
    }
    if (
      stage === 'screening' &&
      act.kind === 'accept' &&
      !clip.solved &&
      !clip.reviewed &&
      clip.guess.trim()
    ) {
      clip.solved = true;
      clip.reviewed = true;
      emit(a, 'correct', id);
      return true;
    }
    return false;
  },
  bot(a, id) {
    const sec = cinemaSecret(a),
      clip = sec.clips[id],
      stage = cinemaPhase(a);
    if (stage === 'create' && a.elapsed > 2) {
      const own = CINEMA_PROMPTS[sec.prompts[id]];
      const prop = own.props.find((p) => !clip.props.includes(p));
      if (prop) return { action: { kind: 'prop', target: prop } };
      if (clip.gestures.length < own.gestures.length)
        return { action: { kind: 'gesture', target: own.gestures[clip.gestures.length] } };
    }
    if (stage === 'guess' && a.elapsed > 29) {
      const target = sec.assignment[id],
        shown = sec.clips[target];
      if (shown.solved || shown.attempts > 0) return {};
      // A bot decodes only the shown vocabulary, never the other author's secret prompt.
      const ranked = CINEMA_PROMPTS.map((p) => ({
        p,
        score:
          p.props.reduce((sum, x) => sum + (shown.props.includes(x) ? 2 : -1), 0) +
          p.gestures.reduce((sum, x) => sum + (shown.gestures.includes(x) ? 3 : -2), 0),
      })).sort((a, b) => b.score - a.score);
      return ranked[0].score >= 4 ? { action: { kind: 'guess', text: ranked[0].p.ru } } : {};
    }
    return {};
  },
  view(a, id) {
    const v = publicArena(a),
      sec = cinemaSecret(a),
      stage = cinemaPhase(a);
    const own = sec.clips[id],
      target = sec.assignment[id];
    v.data.ownClip = structuredClone(own);
    v.data.ownPrompt = {
      ru: CINEMA_PROMPTS[sec.prompts[id]].ru,
      en: CINEMA_PROMPTS[sec.prompts[id]].en,
    };
    v.data.target = target;
    if (stage === 'create') {
      v.entities = cinemaViewEntities(a, [id]);
      for (const p of v.players)
        if (p.id !== id) {
          p.pose = 'idle';
          p.data = {};
        }
    } else if (stage === 'guess') {
      v.data.shownClip = structuredClone(sec.clips[target]);
      v.entities = cinemaViewEntities(a, [target]);
      v.players = v.players.filter((p) => p.id === target);
      v.players[0].x = 0;
      for (const e of v.entities) e.x -= a.players.find((p) => p.id === target)!.x;
    } else {
      v.data.films = a.players.map((p) => ({
        id: p.id,
        name: p.name,
        prompt: {
          ru: CINEMA_PROMPTS[sec.prompts[p.id]].ru,
          en: CINEMA_PROMPTS[sec.prompts[p.id]].en,
        },
        clip: structuredClone(sec.clips[p.id]),
      }));
      v.entities = cinemaViewEntities(
        a,
        a.players.map((p) => p.id)
      );
    }
    return v;
  },
};

export const cognitiveModules: Partial<Record<GameId, GameModule>> = {
  'second-take': secondTake,
  prompter,
  waltz,
  shadows,
  ballet,
  'silent-cinema': silentCinema,
};
