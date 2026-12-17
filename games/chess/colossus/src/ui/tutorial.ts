import { applyAction, createTutorialGame, legalActions, planIntent, previewResponse, validateState } from '../core';
import type { Action, GameState, Localized } from '../core';

export interface Lesson { title: Localized; text: Localized; done: Localized }
export interface LessonGuidance { text: Localized; focusSquares: number[]; actions: Action[] }
const text = (ru: string, en: string): Localized => ({ ru, en });

/** Short, isolated exercises. Every move, attack, shield and promotion uses the real rules. */
export const LESSONS: Lesson[] = [
  {
    title: text('Две угрозы королю', 'Read the intention'),
    text: text('Луч идёт по линии e. Тень на f2 бьёт как чёрная пешка. Уведите короля из-под обоих ударов. Точки показывают безопасные поля.', 'The ray runs down the e-file. The shadow on f2 attacks like a black pawn. Move your king clear of both. Dots mark safe squares.'),
    done: text('Все 20 очков здоровья на месте. Луч прошёл мимо, а тень исчезла после одной попытки взятия.', 'All 20 health points intact. The ray missed and the shadow vanished after its one chance to capture.'),
  },
  {
    title: text('Сначала броня', 'Break the armor'),
    text: text('Новый бой. Ладья бьёт до края по свободной прямой. Она сбивает 1 броню и наносит 3 урона. Снимите все 4 очка брони одним ударом.', 'New fight. A rook can strike along a clear rank or file to the edge. It strips 1 armor and deals 3 damage. Break all 4 armor in one strike.'),
    done: text('Здоровье упало с 12 до 9. Ладья сняла всю броню, поэтому удар ферзя пришёлся прямо по Смотрителю.', 'Health fell from 12 to 9. The rook stripped all the armor, so the queen’s strike hit the Warden directly.'),
  },
  {
    title: text('Удар и отход', 'Strike and retreat'),
    text: text('Новый бой. Конь прыгает буквой Г на босса, бьёт на 2 и сразу отскакивает таким же прыжком. Выберите цель и место отхода.', 'New fight. The knight jumps onto the boss for 2 damage and springs away in another L-shaped jump. Pick a target, then a landing square.'),
    done: text('Удар и отход стоили одну из трёх команд. Конь снова сможет действовать после ответа.', 'The knight is clear. The strike and retreat used one of three commands. The knight can act again after the response.'),
  },
  {
    title: text('Луч или огонь', 'Ray or fire'),
    text: text('Новая позиция. Между лучом и королём стоит пешка. У неё 2 очка здоровья, ровно на один такой удар. Проверьте, пройдёт ли луч дальше.', 'New position. The pawn between the ray and the king has 2 health, just enough to take the full hit. Let the boss respond. Does the ray pass through?'),
    done: text('Луч остановила первая фигура. Огонь задел всю линию. Пешка и король потеряли по одному очку. Выводите армию из огня.', 'The first piece stopped the ray. Fire swept the whole file, costing both pieces 1 health. Get your army off burning squares.'),
  },
  {
    title: text('На сколько хватит щита', 'A shield is consumed'),
    text: text('Снова целая пешка. На этот раз в неё летят два луча по 1. Дайте ей команду «Оборона». Щит примет первое попадание.', 'A fresh pawn faces two rays for 1 damage each. Select the pawn and use Guard. Its shield will absorb the first hit.'),
    done: text('Первый луч разбил щит. Второй снял одно очко здоровья. Пешка выжила и снова может действовать.', 'The first ray broke the shield. The second took 1 health. The pawn survived and can act again.'),
  },
  {
    title: text('Карта защиты', 'A protective card'),
    text: text('Новый бой. Луч бьёт только по e1. Пешка не прикроет короля. Выберите «Мраморный обет» за все 5 очков фокуса.', 'New fight. The ray hits only e1, so the pawn cannot protect your king. Choose Marble Vow for all 5 focus.'),
    done: text('У короля по-прежнему 20 очков здоровья. Защиты ◇1 хватит ещё на один ответ. В начале раунда вы вернули 1 очко фокуса из 5.', 'The king still has 20 health. The ◇1 means one more response is covered. You regained 1 focus at the start of the round. The limit is 5.'),
  },
  {
    title: text('Последний удар', 'Promotion and victory'),
    text: text('Новый бой. У Смотрителя 4 очка здоровья и нет брони. После третьего ответа он отдыхает и получает на 1 урон больше. Какой фигурой вы его добьёте?', 'New fight. The Warden has 4 health and no armor. After his third response he rests and takes 1 extra damage. Which piece can finish him?'),
    done: text('Победа! Удар по диагонали снял 3 очка здоровья и ещё 1 за передышку. Здесь выигрывают и слон, и ферзь.', 'Victory! The diagonal strike dealt 3 damage plus 1 during recovery. Both bishop and queen win here.'),
  },
];

const unit = (state: GameState, id: string) => state.units.find(u => u.id === id)!;
const teachingIntent = () => ({ name: text('Учебная стойка', 'Training stance'), pattern: 1, rest: false, steps: [], cancelledStep: null, bossCard: null });

export function lessonState(index: number, fireComparison = false): GameState {
  if (!Number.isInteger(index) || index < 0 || index >= LESSONS.length) throw new RangeError('Invalid tutorial lesson');
  const state = createTutorialGame('warden-lesson-' + index);
  const positions: Record<string, number> = index === 0 ? { king: 4 }
    : index === 1 ? { king: 4, rook: 32, queen: 3 }
      : index === 2 ? { king: 4, knight: 37 }
        : index === 6 ? { king: 4, 'pawn-c': 50 }
          : { king: 4, 'pawn-e': 12 };
  for (const u of state.units) {
    u.square = positions[u.id] ?? null;
    u.hp = u.square === null ? 0 : u.maxHp;
    u.firstMove = false;
  }
  if (index === 1) state.boss.anchor = 35; // d5
  state.boss.armor = index === 1 ? 4 : 0;
  state.intent = teachingIntent();
  if (index === 0) {
    state.shadowPawns = [13]; // f2 threatens the king on e1.
    state.intent = {
      ...teachingIntent(), name: text('Луч по вертикали e', 'Ray down the e-file'),
      steps: [{ kind: 'rays', label: text('Луч на 2', 'Ray of 2'), cells: [36, 28, 20, 12, 4], rays: [[36, 28, 20, 12, 4]], damage: 2 }],
    };
  }
  if (index === 3) state.intent = {
    ...teachingIntent(), name: fireComparison ? text('Огонь по вертикали e', 'Fire down the e-file') : text('Луч по вертикали e', 'Ray down the e-file'),
    steps: fireComparison
      ? [{ kind: 'fire', label: text('Огонь на 1', 'Fire of 1'), cells: [4, 12, 20, 28, 36, 44, 52, 60], damage: 1 }]
      : [{ kind: 'rays', label: text('Луч на 2', 'Ray of 2'), cells: [36, 28, 20, 12, 4], rays: [[36, 28, 20, 12, 4]], damage: 2 }],
  };
  if (index === 4) state.intent = {
    ...teachingIntent(), name: text('Два удара', 'Two strikes'),
    steps: [0, 1].map(() => ({ kind: 'rays', label: text('Удар на 1', 'Hit of 1'), cells: [12], rays: [[12]], damage: 1 })),
  };
  if (index === 5) {
    state.hand = ['marble-vow']; state.focus = 5;
    state.intent = { ...teachingIntent(), name: text('Удар по королю', 'Strike at the king'), steps: [{ kind: 'rays', label: text('Луч на 2', 'Ray of 2'), cells: [4], rays: [[4]], damage: 2 }] };
  }
  if (index === 6) {
    state.boss.hp = 4; state.round = 3; state.boss.combatCount = 2; state.boss.nextPattern = 3;
    state.intent = planIntent(state);
  }
  return state;
}

/** Action suggestions are a subset of the engine's legal actions, never a parallel ruleset. */
export function lessonGuidance(index: number, state: GameState, fireComparison = false): LessonGuidance {
  const legal = legalActions(state);
  let message = LESSONS[index]?.text ?? text('', '');
  let keep: (action: Action) => boolean = () => false;
  if (state.phase !== 'finished' && state.mode === 'tutorial') {
    if (index === 0) {
      if (!unit(state, 'king').activated) keep = action => action.type === 'move' && action.unitId === 'king' && !previewResponse(applyAction(state, action)).damage.king;
      else { message = text('Здесь безопасно. Король уже действовал. Вызовите ответ босса. Остаток команд сгорит, и начнётся новый раунд.', 'Safe here. Your king has acted. Use Boss response to end the round. Unused commands expire.'); keep = action => action.type === 'end'; }
    } else if (index === 1) {
      const queen = unit(state, 'queen');
      if (state.boss.armor > 0) keep = a => a.type === 'attack' && a.unitId === 'rook';
      else if (queen.square === 3) {
        message = text('Брони нет. До цели четыре клетки. Ферзь уже достаёт по прямой или диагонали. Выберите «Удар». Если подойти ближе, придётся ждать нового раунда.', 'Armor is gone. Four squares away, the queen can already strike along a rank, file or diagonal. Choose Strike. Moving closer costs her action this round.');
        keep = a => (a.type === 'attack' && a.unitId === 'queen') ||
          (a.type === 'move' && a.unitId === 'queen'
            && legalActions(applyAction(applyAction(state, a), { type: 'end' }), 'queen').some(hit => hit.type === 'attack'));
      } else if (queen.activated) {
        message = text('Цель в пределах досягаемости. Ферзь уже ходил. Вызовите ответ босса, чтобы вернуть ферзю право на удар.', 'In range. The queen has moved this round. Let the boss respond so the queen can strike next round.');
        keep = a => a.type === 'end';
      } else {
        message = text('Новый раунд. Выберите ферзя и коснитесь доступной части Смотрителя. На линии удара нет преград.', 'New round. Select the queen and strike any part of the Warden she can reach. The line is clear.');
        keep = a => a.type === 'attack' && a.unitId === 'queen';
      }
    } else if (index === 2) keep = action => action.type === 'attack' && action.unitId === 'knight' && action.retreat !== 37;
    else if (index === 3) {
      if (fireComparison) message = text('Та же позиция. Вернули пешку и заменили луч огнём на 1. Проверьте, сможет ли пешка снова прикрыть короля.', 'Same position. The pawn is back and the ray is now fire for 1 damage. Let the boss respond. Can the pawn still shelter the king?');
      keep = action => action.type === 'end';
    } else if (index === 4) {
      if (!unit(state, 'pawn-e').activated) keep = action => action.type === 'guard' && action.unitId === 'pawn-e';
      else { message = text('У пешки два очка здоровья и щит на одно попадание. Вызовите оба удара кнопкой «Ответ босса».', 'The pawn has 2 health and a shield for one hit. Use Boss response to resolve both rays.'); keep = action => action.type === 'end'; }
    } else if (index === 5) {
      if (!state.cardPlayed) keep = action => action.type === 'card' && action.cardId === 'marble-vow' && action.targets?.[0] === 'king';
      else { message = text('Остались все три команды. У короля 20 очков здоровья. Ромб ◇2 означает защиту на два ответа. Нажмите «Ответ босса».', 'You still have all three commands. The king has 20 health and ◇2 covers two responses. Let the boss respond. Does the ray get through?'); keep = action => action.type === 'end'; }
    } else if (index === 6) {
      if (unit(state, 'pawn-c').type === 'P') keep = action => action.type === 'move' && action.unitId === 'pawn-c' && action.to === 58;
      else if (!state.intent.rest) {
        message = text('У новой фигуры 2 очка здоровья, как у пешки. Смотритель закончит третий раунд без атаки. Передайте ему ход.', 'The new piece kept the pawn’s 2 health. The Warden will finish round three without attacking. Let him respond.');
        keep = action => action.type === 'end';
      } else {
        message = text('Передышка длится один раунд. Найдите удар, который снимет все 4 очка здоровья.', 'Recovery lasts one round. Find a strike that takes all 4 health.');
        keep = action => action.type === 'attack' && action.unitId === 'pawn-c';
      }
    }
  }
  const actions = legal.filter(keep);
  const focusSquares = [...new Set(actions.flatMap(action => {
    const origin = 'unitId' in action ? unit(state, action.unitId).square : null;
    if (action.type === 'move') return [origin, action.to].filter((sq): sq is number => sq !== null);
    if (action.type === 'attack') return [origin, action.target].filter((sq): sq is number => sq !== null);
    if (action.type === 'guard') return origin === null ? [] : [origin];
    if (action.type === 'card') return (action.targets ?? []).map(id => unit(state, id).square).filter((sq): sq is number => sq !== null);
    return [];
  }))];
  return { text: message, focusSquares, actions };
}

export function isLessonActionAllowed(index: number, state: GameState, action: Action, fireComparison = false): boolean {
  const normalize = (value: Action) => JSON.stringify(Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)));
  return lessonGuidance(index, state, fireComparison).actions.some(candidate => normalize(candidate) === normalize(action));
}

export function lessonComplete(index: number, before: GameState, after: GameState, action: Action, fireComparison = false): boolean {
  if (after.mode !== 'tutorial' || after.boss.id !== 'sentinel') return false;
  if (index === 0) return action.type === 'end' && unit(after, 'king').hp === 20 && unit(before, 'king').square !== 4;
  if (index === 1) return after.boss.armor === 0 && after.boss.hp < 12;
  if (index === 2) return action.type === 'attack' && action.unitId === 'knight';
  if (index === 3) return action.type === 'end' && (fireComparison ? unit(after, 'king').hp === 19 && unit(after, 'pawn-e').hp === 1 : unit(after, 'king').hp === 20 && unit(after, 'pawn-e').hp === 0);
  if (index === 4) return action.type === 'end' && unit(after, 'pawn-e').hp === 1 && unit(before, 'pawn-e').shield === 1;
  if (index === 5) return action.type === 'end' && unit(after, 'king').invulnerable === 1 && unit(after, 'king').hp === 20;
  return index === 6 && before.intent.rest && action.type === 'attack' && after.outcome?.winner === 'army';
}

export function tutorialProbe(): boolean {
  return LESSONS.every((_, index) => {
    const state = lessonState(index);
    return state.mode === 'tutorial' && state.boss.id === 'sentinel' && validateState(state).length === 0;
  });
}
export const applyLessonAction = applyAction;
