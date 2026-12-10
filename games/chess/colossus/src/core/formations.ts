import type { BossId, Difficulty, HuntBossId, Localized, Seat, UnitType } from './types';

type Home = readonly [id: string, type: UnitType, square: number, owner: Seat];
export const CLASSIC: readonly Home[] = [
  ['king','K',4,'A'], ['queen','Q',3,'B'], ['rook','R',0,'A'], ['bishop','B',2,'B'],
  ['knight','N',6,'A'], ['pawn-c','P',10,'B'], ['pawn-e','P',12,'A'], ['pawn-g','P',14,'B'],
];
export const HOMES: readonly Home[] = [...CLASSIC, ['bishop-f','B',5,'A'], ['knight-b','N',1,'B'], ['rook-h','R',7,'B']];

/** A drafted pair of commanders must both start with pieces they can move. */
export function formationHomes(formation: readonly string[] | undefined, draftCoop: boolean): readonly Home[] {
  if (!formation) return CLASSIC;
  const homes = HOMES.filter(([id]) => formation.includes(id));
  if (!draftCoop) return homes;
  return homes.map(([id, type, square], index) => [id, type, square, index % 2 === 0 ? 'A' : 'B']);
}

const priorities: Record<Exclude<HuntBossId, 'pulsar'>, string[]> = {
  regent: ['king','queen','rook','bishop','knight','pawn-c','pawn-e','pawn-g','rook-h'],
  spire: ['king','knight','knight-b','queen','pawn-c','pawn-e','bishop','pawn-g'],
  archivist: ['king','bishop','rook','queen','pawn-e','knight','pawn-c','bishop-f'],
  leviathan: ['king','rook','knight','rook-h','pawn-c','queen','pawn-e','bishop'],
  oracle: ['king','bishop','bishop-f','queen','pawn-e','knight','pawn-c','pawn-g'],
  furnace: ['king','knight','knight-b','rook','pawn-e','pawn-c','queen','bishop'],
};

export function huntFormation(boss: HuntBossId, difficulty: Difficulty): string[] {
  if (boss === 'pulsar') return difficulty === 'abyss'
    ? ['king','queen','rook','knight','pawn-e']
    : ['king','queen','rook','knight','bishop','pawn-c','pawn-e'];
  const count = { initiate: 8, knight: 7, veteran: 6, abyss: 5 }[difficulty];
  return priorities[boss].slice(0, count + Number(boss === 'regent'));
}
export function validDraft(value: unknown, difficulty: Difficulty): value is string[] {
  if (!Array.isArray(value) || new Set(value).size !== value.length || !value.includes('king')) return false;
  const homes = HOMES.filter(([id]) => value.includes(id));
  if (homes.length !== value.length) return false;
  const pawns = homes.filter(([,type]) => type === 'P').length;
  const pieces = homes.length - pawns - 1;
  return pawns >= 1 && pawns <= (difficulty === 'abyss' ? 1 : 2) && pieces >= 2 && pieces <= (difficulty === 'abyss' ? 3 : 4);
}

export function pulsarStyle(formation: readonly string[]) {
  if (formation.includes('knight') && formation.includes('knight-b')) return 'knight';
  if (formation.includes('bishop') && formation.includes('bishop-f')) return 'diagonal';
  if (formation.includes('rook') && formation.includes('rook-h')) return 'file';
  return 'mixed';
}
export const styleDescription: Record<ReturnType<typeof pulsarStyle>, Localized> = {
  knight: { ru: 'Два коня вызывают удары буквой Г вокруг точки приземления.', en: 'Two knights trigger L-shaped strikes around the landing square.' },
  diagonal: { ru: 'Два слона вызывают четыре диагональных луча от точки приземления.', en: 'Two bishops trigger four diagonal rays from the landing square.' },
  file: { ru: 'Две ладьи вызывают перекрёстный залп по вертикали и горизонтали.', en: 'Two rooks trigger a crossfire along the landing rank and file.' },
  mixed: { ru: 'Смешанный отряд вызывает лучи вдоль направления прыжка.', en: 'A mixed squad triggers rays aligned with the direction of the leap.' },
};
export const formationClue: Record<BossId, Localized> = {
  regent: { ru:'Регент таранит открытые линии. Держи ладью сбоку от тарана.', en:'The Regent charges open lines. Keep your rook beside its path.' },
  spire: { ru:'Два коня могут сменить фланг после наскока Шпиля.', en:'Two knights can change flanks after the Spire leaps.' },
  archivist: { ru:'Разведи дальнобойные фигуры по разным линиям, пока Архивариус поджигает доску.', en:'Split your ranged pieces across lines as the Archivist sets the board alight.' },
  leviathan: { ru:'Ладьи атакуют по линиям залпа. После выстрела ищи ближний карман прилива.', en:'Your rooks attack along the broadside lanes. Move inside the tide after the volley.' },
  oracle: { ru:'Два разнопольных слона и ферзь делят диагонали с лучами Сивиллы.', en:'Opposite-colored bishops and the queen share diagonals with the Oracle’s beams.' },
  furnace: { ru:'Два коня заходят за огненный веер. Клетки вплотную к Горнилу опасны.', en:'Two knights can jump behind the fire fan. Squares next to the Furnace are dangerous.' },
  pulsar: { ru:'Каждый второй боевой ответ между передышками зависит от твоего отряда. При двух парах сначала учитываются кони, затем слоны.', en:'The second combat response after each rest adapts to your squad. A knight pair takes priority, followed by a bishop pair.' },
  sentinel: { ru:'', en:'' },
};
