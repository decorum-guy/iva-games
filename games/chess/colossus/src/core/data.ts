import type { BossCardDefinition, BossDefinition, BossId, CardDefinition, CardId, Difficulty, HuntBossId, Localized, UnitType } from './types';

export const UNIT_HP: Record<UnitType, number> = { K: 20, Q: 6, R: 4, B: 3, N: 3, P: 2 };
export const UNIT_STRIKES = {
  K: { damage: 1, range: 1 },
  Q: { damage: 3, range: 4 },
  R: { damage: 3, range: undefined, removeArmor: 1 },
  B: { damage: 2, range: 4, exposedDamage: 3 },
  N: { damage: 2 },
  P: { damage: 2 },
} as const;
export const UNIT_NAMES: Record<UnitType, Localized> = {
  K: { ru: 'Король', en: 'King' }, Q: { ru: 'Ферзь', en: 'Queen' },
  R: { ru: 'Ладья', en: 'Rook' }, B: { ru: 'Слон', en: 'Bishop' },
  N: { ru: 'Конь', en: 'Knight' }, P: { ru: 'Пешка', en: 'Pawn' },
};
export const DIFFICULTIES: Record<Difficulty, { name: Localized; numerator: number; denominator: number; commands: number }> = {
  initiate: { name: { ru: 'Посвящение', en: 'Initiation' }, numerator: 4, denominator: 5, commands: 4 },
  knight: { name: { ru: 'Рыцарь', en: 'Knight' }, numerator: 1, denominator: 1, commands: 3 },
  veteran: { name: { ru: 'Ветеран', en: 'Veteran' }, numerator: 23, denominator: 20, commands: 3 },
  abyss: { name: { ru: 'Бездна', en: 'Abyss' }, numerator: 27, denominator: 20, commands: 3 },
};
const standardDifficulties: readonly Difficulty[] = ['initiate', 'knight', 'veteran', 'abyss'];
const pulsarDifficulties: readonly Difficulty[] = ['veteran', 'abyss'];
export function bossDifficulties(boss: BossId): readonly Difficulty[] {
  return boss === 'pulsar' ? pulsarDifficulties : standardDifficulties;
}
export const PULSAR_PHASES = [
  {ru: 'В оболочке', en: 'Sealed core'},
  {ru: 'Пробуждение', en: 'Awakening'},
  {ru: 'Красное смещение', en: 'Redshift'},
  {ru: 'Сверхновая', en: 'Supernova'},
] as const;
export function pulsarPhase(boss: { armor: number; hp: number; maxHp: number }) {
  if (boss.hp * 4 <= boss.maxHp) return 3;
  if (boss.hp * 2 <= boss.maxHp) return 2;
  return boss.armor === 0 ? 1 : 0;
}
export const BOSSES: Record<BossId, BossDefinition> = {
  regent: { id: 'regent', name: { ru: 'Каменный Регент', en: 'The Stone Regent' }, description: { ru: 'Таран, лучи и круговой удар.', en: 'Charges, rays and a surrounding shockwave.' }, width: 2, height: 2, anchor: 43, armor: 12, hp: 28 },
  spire: { id: 'spire', name: { ru: 'Шпиль', en: 'The Spire' }, description: { ru: 'Рывки, насечки и прыжки.', en: 'Dashes, slashes and leaps.' }, width: 1, height: 1, anchor: 44, armor: 6, hp: 24 },
  archivist: { id: 'archivist', name: { ru: 'Пепельный Архивариус', en: 'The Ash Archivist' }, description: { ru: 'Огонь по линиям и прыжки двухклеточного тела.', en: 'Burning lines and a leaping two-square body.' }, width: 1, height: 2, anchor: 43, armor: 8, hp: 24 },
  leviathan: { id: 'leviathan', name: { ru: 'Латунный Левиафан', en: 'The Brass Leviathan' }, description: { ru: 'Широкий морской зверь. Бортовые залпы перекрывают линии, прилив бьёт по дальнему кольцу. Подойдите вплотную, когда волна уходит наружу.', en: 'A broad sea beast. Broadsides close lanes; the tide strikes the outer ring. Move close when the wave rolls outward.' }, width: 2, height: 1, anchor: 43, armor: 9, hp: 26 },
  oracle: { id: 'oracle', name: { ru: 'Зеркальная Сивилла', en: 'The Mirror Oracle' }, description: { ru: 'Парящий глаз в серебряных кольцах. Отражённые лучи и прыжки меняют линии атаки. Перекройте луч и сорвите посадку.', en: 'A floating eye in silver rings. Reflected beams and leaps change the attack lanes. Screen its rays and block its landing.' }, width: 1, height: 1, anchor: 44, armor: 8, hp: 30 },
  furnace: { id: 'furnace', name: { ru: 'Горнило', en: 'The Crucible' }, description: { ru: 'Живая кузница на четырёх опорах. Выпускает жар веером и оставляет огонь у нового места. Заранее выбирайте путь отхода.', en: 'A living forge on four supports. Vents heat in a fan and leaves fire beside its new position. Plan your escape before it advances.' }, width: 2, height: 2, anchor: 43, armor: 10, hp: 26 },
  pulsar: { id: 'pulsar', name: { ru: 'Багровый Пульсар', en: 'Crimson Pulsar' }, description: { ru: 'Звёздное ядро в расколотой короне. Прыгает и бьёт кольцами: внутри волны можно укрыться. Потеря брони, половины и трёх четвертей HP усиливает следующие атаки.', en: 'A stellar core in a fractured crown. It leaps and strikes in rings. Take shelter inside the wave. Breaking its armor and reaching half and quarter health empower its next attacks.' }, width: 1, height: 1, anchor: 43, armor: 10, hp: 32 },
  sentinel: { id: 'sentinel', name: { ru: 'Смотритель', en: 'The Warden' }, description: { ru: 'Учебный страж для первых ходов.', en: 'A training guardian for your first moves.' }, width: 2, height: 2, anchor: 43, armor: 4, hp: 12, tutorialOnly: true },
};
/** The public roster is derived once, so every menu can share the same boundary. */
export const HUNT_BOSSES: HuntBossId[] = Object.values(BOSSES).filter(b => !b.tutorialOnly).map(b => b.id as HuntBossId);

const card = (id: CardId, ru: string, en: string, descriptionRu: string, descriptionEn: string,
  rarity: CardDefinition['rarity'], cost: number, target: CardDefinition['target'], maxTargets = 1): CardDefinition =>
  ({ id, name: { ru, en }, description: { ru: descriptionRu, en: descriptionEn }, rarity, cost, icon: id, target, maxTargets });

export const CARD_LIST: CardDefinition[] = [
  card('bandage', 'Перевязка', 'Bandage', 'Восстанови фигуре 2 HP и потуши ожог. Королю карта только тушит ожог. Ожог отнимает 1 щит или 1 HP перед каждым из двух ответов босса.', 'Heal a piece for 2 HP and clear burn. On the king, only burn is cleared. Burn costs 1 shield or 1 HP before each of two boss responses.', 'common', 1, 'unit'),
  card('stone-skin', 'Каменная кожа', 'Stone Skin', 'Щит 2 на ближайший ответ. Если к моменту попадания осталось 2 щита, разлом не подожжёт фигуру.', 'Shield 2 for the next response. Two shield at impact prevent rift burn.', 'common', 1, 'unit'),
  card('sharp-edge', 'Острый край', 'Sharp Edge', 'Готовой фигуре: +1 урона к следующему удару в этом раунде.', 'A ready piece’s next strike this round deals +1 damage.', 'common', 1, 'unit'),
  card('armor-tip', 'Бронебойный наконечник', 'Armor-Piercing Tip', 'После следующего удара готовой фигуры в этом раунде снять ещё до 2 брони.', 'After a ready piece’s next strike this round, remove up to 2 remaining armor.', 'common', 1, 'unit'),
  card('focus', 'Сосредоточение', 'Concentration', 'Фокус +2, максимум 5. Использует карту раунда.', 'Gain 2 focus, up to 5. Uses this round’s card play.', 'common', 0, 'none', 0),
  card('reposition', 'Перестроение', 'Reposition', 'Переместить готовую фигуру, кроме короля, на свободную клетку по стороне. Это её действие на раунд.', 'Move a ready non-king piece to an empty orthogonal neighbor. Uses its action this round.', 'common', 1, 'move'),
  card('swap', 'Смена караула', 'Changing the Guard', 'Поменять местами двух готовых соседей по стороне. Это действие обеих фигур на раунд.', 'Swap two ready, orthogonally adjacent pieces. Uses both pieces’ actions this round.', 'rare', 2, 'swap', 2),
  card('minor-vow', 'Малый обет', 'Lesser Vow', 'Неуязвимость одной фигуре на ближайший ответ босса.', 'One piece is invulnerable through the next boss response.', 'rare', 3, 'unit'),
  card('hospital', 'Полевой лазарет', 'Field Hospital', 'Верни по 2 HP одной или двум фигурам. Можно выбрать короля.', 'Restore 2 HP to one or two pieces, including the king.', 'rare', 2, 'units', 2),
  card('hunt-mark', 'Метка охоты', 'Hunt Mark', 'Следующие три удара разных фигур: +1 урона в этом раунде.', 'The next three strikes by different pieces deal +1 damage this round.', 'rare', 2, 'none', 0),
  card('wedge', 'Клин между плит', 'Wedge Between Plates', 'Снять до 4 брони босса.', 'Remove up to 4 boss armor.', 'rare', 2, 'boss', 0),
  card('formation', 'Несокрушимый строй', 'Unbroken Formation', 'Щит 3 для 1–3 фигур, кроме короля, на ближайший ответ босса.', 'Shield 3 for 1–3 non-king pieces through the next boss response.', 'epic', 4, 'units', 3),
  card('disrupt', 'Сбой ритма', 'Break the Rhythm', 'Отменить одну атаку в намерении: лучи, удар по площади или новый огонь.', 'Cancel one attack in the current intent: rays, an area strike or new fire.', 'epic', 4, 'intent', 0),
  card('counterorder', 'Контрприказ', 'Counterorder', 'Получи ещё одну команду в этом раунде. Её может потратить только фигура, которая ещё не действовала.', 'Gain one command this round. Only a piece that has yet to act can spend it.', 'epic', 3, 'none', 0),
  card('marble-vow', 'Мраморный обет', 'Marble Vow', 'Неуязвимость одной фигуре на два ответа босса.', 'One piece is invulnerable through two boss responses.', 'legendary', 5, 'unit'),
  card('king-flight', 'Рывок короля', 'Royal Dash', 'Перемести короля на 1–2 клетки по свободной прямой или диагонали. Тратит его действие.', 'Move the king one or two squares along a clear rank, file or diagonal. Uses his action.', 'rare', 2, 'move'),
  card('king-relay', 'Телохранитель', 'Bodyguard', 'Выбери офицера в пределах трёх шагов короля. Они поменяются местами даже через преграды. Оба тратят действие.', 'Choose a knight, bishop, rook or queen within three king steps. Swap with the king across any obstacles. Both use their actions.', 'rare', 3, 'unit'),
  card('king-aegis', 'Огнеупорная мантия', 'Fireproof Mantle', 'Погаси ожог короля и дай ему щит 3 на ближайший ответ. Можно после хода.', 'Clear the king’s burn and give him 3 shield for the next response, even if he has acted.', 'epic', 3, 'unit'),
  card('king-renewal', 'Второе дыхание', 'Second Wind', 'Полностью восстанови HP раненого короля. Ожог останется.', 'Restore a wounded king to full HP. Burn persists.', 'legendary', 5, 'unit'),
  card('shell-break', 'Разрыв панциря', 'Shatter the Shell', 'Снять до 8 брони. По боссу с нулевой бронёй — 4 урона в HP.', 'Remove up to 8 armor. Against a boss at 0 armor, deal 4 HP damage.', 'legendary', 5, 'boss', 0),
];
export const CARDS = Object.fromEntries(CARD_LIST.map(c => [c.id, c])) as Record<CardId, CardDefinition>;
export const STARTER_CARDS: CardId[] = ['bandage', 'stone-skin', 'sharp-edge'];
export const BASE_DECK: CardId[] = ['bandage', 'stone-skin', 'sharp-edge', 'armor-tip', 'focus', 'reposition', 'minor-vow', 'hospital', 'wedge', 'formation', 'counterorder', 'marble-vow'];

// A new-game preset. Existing decks, the initial three cards and the seeded draw stay intact.
export const ROYAL_DECK: CardId[] = [...STARTER_CARDS, 'armor-tip', 'focus', 'minor-vow', 'hospital', 'counterorder',
  'king-flight', 'king-relay', 'king-aegis', 'king-renewal'];

const bossCard = (id: string, boss: HuntBossId, rarity: BossCardDefinition['rarity'], ru: string, en: string, dru: string, den: string): BossCardDefinition =>
  ({ id, boss, rarity, name: { ru, en }, description: { ru: dru, en: den }, icon: id });
export const BOSS_CARD_LIST: BossCardDefinition[] = [
  bossCard('regent_reposition', 'regent', 'rare', 'Смена опоры', 'Shift of Support', 'Шаг без контактного урона, затем удар 2 вокруг тела. Приём требует свободного места.', 'Step without contact damage, then strike the adjacent ring for 2. Requires a clear landing.'),
  bossCard('regent_far_gong', 'regent', 'epic', 'Дальний гонг', 'Distant Gong', 'Удар 2 по кольцу на расстоянии двух клеток от тела.', 'Deal 2 to the ring exactly two squares from the body.'),
  bossCard('regent_crossfire', 'regent', 'legendary', 'Двусторонний раскол', 'Opposing Fracture', 'Четыре луча по 2 с противоположных сторон.', 'Four rays of 2 damage from opposite faces.'),
  bossCard('spire_retreat', 'spire', 'rare', 'Скользящий отход', 'Gliding Retreat', 'После приёма — шаг без контактного урона на отмеченную клетку.', 'After the maneuver, step to the marked square without contact damage.'),
  bossCard('spire_fork', 'spire', 'epic', 'Коневая вилка', 'Knight Fork', 'Последний удар заменяется площадью ходов коня с уроном 2.', 'Replace the final attack with a 2-damage area on all knight-move destinations.'),
  bossCard('spire_bent_dash', 'spire', 'legendary', 'Ломаный выпад', 'Bent Lunge', 'Луч 1 → рывок с поворотом на 90° и контактом 1 → луч 2 при завершении рывка.', 'Ray 1 → dash with a right-angle turn and contact 1 → ray 2 if the dash finishes.'),
  bossCard('archivist_parallel', 'archivist', 'rare', 'Двойная строка', 'Double Line', 'Огонь на двух параллельных вертикалях или горизонталях.', 'Fire across two parallel files or ranks.'),
  bossCard('archivist_cross', 'archivist', 'epic', 'Перекрёстная правка', 'Crossed Revision', 'Поджечь вертикаль и горизонталь. На каждой клетке — 1 урон сейчас и 1 в следующем ответе.', 'Ignite a file and rank. Each square deals 1 now and 1 on the next response.'),
  bossCard('archivist_border', 'archivist', 'legendary', 'Обугленный край', 'Charred Edge', 'Поджечь край доски: 1 урон сейчас и 1 при следующем ответе.', 'Ignite the board’s edge: 1 damage now and 1 on the next response.'),
  bossCard('leviathan_crosswake', 'leviathan', 'rare', 'Кильватер', 'Crosswake', 'Два перпендикулярных бортовых залпа по 1. Каждый луч останавливается на первой фигуре.', 'Two perpendicular broadsides of 1 damage. Each ray stops at the first piece.'),
  bossCard('leviathan_riptide', 'leviathan', 'epic', 'Обратный прилив', 'Riptide', 'Удар 2 по ближнему кольцу, затем 1 по дальнему. Обе зоны известны заранее.', 'Strike the adjacent ring for 2, then the outer ring for 1. Both areas are announced.'),
  bossCard('leviathan_breach', 'leviathan', 'legendary', 'Прорыв глубин', 'Depth Breach', 'Левиафан прыгает на две клетки по горизонтали или вертикали. Фигуры в месте посадки получают 2 урона. Если он приземлится, каждая соседняя фигура получит 1 урон.', 'The Leviathan leaps two squares along a rank or file. Pieces in the landing area take 2 damage. If it lands, each piece beside it takes 1 damage.'),
  bossCard('oracle_prism', 'oracle', 'rare', 'Призма', 'Prism', 'Четыре диагональных луча по 1. Фигура заслоняет остальные фигуры на своём луче.', 'Four diagonal rays of 1. A piece screens the others on its ray.'),
  bossCard('oracle_eclipse', 'oracle', 'epic', 'Затмение', 'Eclipse', 'Удар 2 по клеткам хода коня. Ближние клетки и прямые линии безопасны.', 'Deal 2 on knight-move destinations. Adjacent squares and straight lanes are safe.'),
  bossCard('oracle_refraction', 'oracle', 'legendary', 'Преломление', 'Refraction', 'Прыжок конём с контактом 1, затем четыре прямых луча по 1 при успешной посадке.', 'Knight leap with contact 1, then four orthogonal rays of 1 if the landing succeeds.'),
  bossCard('pulsar_afterglow', 'pulsar', 'rare', 'След кометы', 'Comet trail', 'После прыжка загораются клетки прежней горизонтали ядра.', 'After landing, the old rank catches fire.'),
  bossCard('pulsar_spikes', 'pulsar', 'epic', 'Звёздные иглы', 'Star needles', 'После прыжка осколки поражают клетки на ходе коня на 2 урона.', 'After landing, shards hit the knight-move squares for 2 damage.'),
  bossCard('pulsar_corona', 'pulsar', 'legendary', 'Венец короны', 'Crown of light', 'До прыжка старое ядро бьёт на 2 по соседним клеткам.', 'Before leaping, the old core deals 2 damage to adjacent squares.'),
  bossCard('furnace_cinders', 'furnace', 'rare', 'Угольная решётка', 'Cinder Grate', 'Огонь на четырёх углах ближнего кольца: по 1 сейчас и в следующем ответе.', 'Fire at the four corners of the adjacent ring: 1 now and on the next response.'),
  bossCard('furnace_bellows', 'furnace', 'epic', 'Кузнечные мехи', 'Bellows', 'Залп по 2 в две противоположные стороны; каждый луч останавливается на первой фигуре.', 'Two opposing volleys of 2; every ray stops at the first piece.'),
  bossCard('furnace_eruption', 'furnace', 'legendary', 'Извержение', 'Eruption', 'Шаг с контактом 2, затем огонь на ближнем кольце при успешном движении. Огонь наносит 1 сейчас и 1 в следующем ответе.', 'Step with contact 2, then ignite the adjacent ring if the move succeeds. Fire deals 1 now and 1 on the next response.'),
];
export const BOSS_CARDS = Object.fromEntries(BOSS_CARD_LIST.map(c => [c.id, c])) as Record<string, BossCardDefinition>;
export const CAMPAIGN_BOSSES: readonly [HuntBossId, ...HuntBossId[]] = ['regent', 'spire', 'archivist'];
