// The playfield is read from the upper left: a6 = [0,0], f1 = [5,5].
const t = (ru, en) => ({ ru, en });
const ORTHOGONAL = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAGONAL = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];
const KNIGHT = [
  [2, 1],
  [1, 2],
  [-1, 2],
  [-2, 1],
  [-2, -1],
  [-1, -2],
  [1, -2],
  [2, -1],
];

export const ENEMY_INFO = {
  rook: {
    name: t("Сваебой", "Pile driver"),
    rule: t(
      "Бьёт по прямым до преграды. Цифра показывает, через сколько ходов удар. С одной линии с ним можно дать звон.",
      "Strikes along open ranks and files. The number counts moves until impact. Ring from the same rank or file to silence it.",
    ),
  },
  bishop: {
    name: t("Ледяной шов", "Ice seam"),
    rule: t(
      "Трещина проходит по диагоналям до преграды. До удара сойдите с отмеченной клетки или дайте звон с прямой линии.",
      "The crack runs diagonally until blocked. Leave the marked squares before impact, or ring from an open rank or file.",
    ),
  },
  knight: {
    name: t("Портовый крюк", "Harbour hook"),
    rule: t(
      "Падает ходом коня — две клетки вдоль, одна вбок. Крюк перелетает преграды. Звон с прямой линии останавливает его.",
      "Lands a knight’s jump away, two squares forward and one across, clearing obstacles. Ring from a clear rank or file to stop it.",
    ),
  },
  boss: {
    name: t("Ледовый звонарь", "Ringer in the Ice"),
    rule: t(
      "Сначала отбивает по очереди горизонталь и вертикаль башни. От второго огня просыпается эхо. Оно бьёт по следу предыдущего хода.",
      "First it tolls across the tower, then along it. The second light wakes its echo. It strikes along the track of your previous move.",
    ),
  },
};

export const ACTION_NAMES = {
  move: t("Шаг", "Move"),
  ring: t("Дать звон", "Ring"),
  pass: t("Переправа", "Cross"),
  strike: t("Ударить одной", "Strike alone"),
  wait: t("Остаться", "Hold"),
};

// Each row is a rank. The numbered lamps belong to a sequence on ordered maps.
// S = Lida, E = exit, # = broken ice, H = brake, R/B/N/K = threats.
const layouts = [
  ["....#E", "..#...", "...1..", "....#.", "..#...", ".S...."],
  ["..#..E", "1...#.", "..R...", ".#..2.", "...#..", ".S...."],
  ["..#..E", ".2....", ".#..B.", "...#..", "#.1..3", ".S.#.."],
  ["..#..E", ".1..R.", ".#..#.", "H....2", ".B.#..", ".S...."],
  ["..#..E", "1.#...", "..#R..", ".##..2", "..#...", "S.#.#."],
  [".2.#.E", "#..B..", "...#.3", ".N..#.", "...1..", "S..#.."],
  ["1.#..E", "..R..#", ".#..3.", "..B#..", ".N...2", "S..#.."],
  [".3#..E", "....#2", ".#.K..", "......", "...1N.", "S.#..."],
];

export const LEVELS = [
  {
    id: "all-clear",
    title: t("Отбой", "The All-Clear"),
    goal: t(
      "Зажечь лампу и дойти до берега.",
      "Light the lamp and reach the landing.",
    ),
    brief: t(
      "Лида ходит по прямой, как ладья. Нажмите на любую отмеченную клетку в её ряду или столбце. Встаньте на лампу, затем дойдите до флага.",
      "Lida moves like a rook. Choose any marked square in her rank or file. Land on the lamp, then reach the flag.",
    ),
    entry: t(
      "Из темноты слышен стук ложки.",
      "A spoon taps somewhere in the dark.",
    ),
  },
  {
    id: "washhouse",
    title: t("Под прачечной", "Below the Washhouse"),
    goal: t(
      "Зажечь обе лампы и выйти к флагу.",
      "Light both lamps and reach the flag.",
    ),
    brief: t(
      "У сваебоя два такта. Медные метки показывают линию удара. С одной открытой прямой с механизмом звон глушит его на этот ход и следующий.",
      "The pile driver has a two-beat cycle. Copper marks trace its strike. From a clear rank or file, ring to silence it for this move and the next.",
    ),
    entry: t(
      "Свая поднимается. В мокром дереве скрипит гвоздь.",
      "The pile rises. A nail squeals in wet timber.",
    ),
  },
  {
    id: "crossing",
    title: t("Ломаный створ", "Crooked Passage"),
    goal: t(
      "Зажечь три лампы по порядку и выйти.",
      "Light three lamps in order and get out.",
    ),
    brief: t(
      "Зажгите лампы в указанном порядке. Ледяной шов бьёт по диагонали. Полынья обрывает трещину.",
      "Light the lamps in sequence. The ice seam splits diagonally. Open water stops the crack.",
    ),
    entry: t(
      "Тонкий шов тянется под снегом от сваи к свае.",
      "A hairline crack runs under the snow from pile to pile.",
    ),
    ordered: true,
  },
  {
    id: "counterweight",
    title: t("Противовес", "The Counterweight"),
    goal: t(
      "Удержать тормоз, зажечь лампы и выйти.",
      "Set the brake, light the lamps and get out.",
    ),
    brief: t(
      "Доберитесь до тормозной плиты и выберите «Остаться». Под весом Лиды тормоз защёлкнется и откроет вторую лампу.",
      "Reach the brake plate and choose Hold. One full turn under Lida’s weight sets the brake and unlocks the second lamp.",
    ),
    entry: t(
      "Плита подрагивает всякий раз, когда кто-то ступает на настил.",
      "The plate trembles with every footfall on the boards.",
    ),
  },
  {
    id: "broken-span",
    title: t("Разрыв", "The Broken Span"),
    goal: t(
      "Перебраться через полынью при помощи союзника.",
      "Cross the open water with your companion.",
    ),
    brief: t(
      "На месте настила сплошная полынья. Зажгите ближнюю лампу и доверьте вес напарнику. После переправы ему понадобится ход на передышку.",
      "The walkway has broken clean across. Light the near lamp and trust your weight to your companion. After a crossing your companion needs one turn to recover.",
    ),
    ordered: true,
  },
  {
    id: "dark-quay",
    title: t("Тёмная пристань", "The Dark Quay"),
    goal: t(
      "Провести огонь через три причала.",
      "Carry the flame across three moorings.",
    ),
    brief: t(
      "Портовый крюк перелетает полыньи и падает ходом коня. Следите за его метками, пока переносите огонь по порядку.",
      "The harbour hook swings over open water and lands a knight’s jump away. Watch its marks as you carry the light from lamp to lamp.",
    ),
    entry: t(
      "Цепь ударяет о стрелу крана, отскакивает, ударяет снова.",
      "The chain knocks against the crane arm, swings back and knocks again.",
    ),
    ordered: true,
  },
  {
    id: "ice-jam",
    title: t("Ледовый затор", "The Ice Jam"),
    goal: t(
      "Связать три сигнала и выбраться из затора.",
      "Link the three signals and escape the jam.",
    ),
    brief: t(
      "У трёх механизмов разный ритм. Выбирайте порядок ламп сами. Одновременный удар нескольких механизмов отнимает только одно тепло.",
      "Three machines keep different time. Take the lamps in any order. Several impacts on the same beat cost just one point of warmth.",
    ),
    entry: t(
      "Под затором ворочается река. По настилу бегут капли.",
      "The river shifts under the jam. Drops skitter over the planks.",
    ),
  },
  {
    id: "tower",
    title: t("Башня", "The Bell Tower"),
    goal: t(
      "Принять помощь союзника на верхнем фонаре или ударить одной у звонаря.",
      "Cross to the upper lamp with your companion or strike alone beside the ringer.",
    ),
    brief: t(
      "Зажгите две малые лампы. После смены боя выберите «Переправа» и приземлитесь на верхний фонарь B6 с помощью союзника. Для одиночного удара подойдите к звонарю на D4.",
      "Light the two small lamps. When the beat changes, choose Cross and land on the upper lamp at B6 with your companion. To strike alone, approach the ringer at D4.",
    ),
    entry: t(
      "В ледяном панцире башни дрожит знакомая нота.",
      "Inside the tower’s coat of ice, a familiar note trembles.",
    ),
    ordered: true,
  },
];

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const has = (cells, pos) => cells.some((cell) => same(cell, pos));
const inside = (s, [x, y]) => x >= 0 && x < s.size && y >= 0 && y < s.size;
export const squareName = ([x, y]) => String.fromCharCode(97 + x) + (6 - y);

export function companionRule(ally) {
  return ally === "pole"
    ? t(
        "Шест Ильи перебрасывает ходом коня. Нажмите «Переправа» и выберите клетку через две вдоль и одну вбок. После прыжка дайте Илье один ход передохнуть.",
        "Ilya’s pole vaults like a knight. Choose Cross, then land two squares along and one across. Give Ilya one turn to recover after a vault.",
      )
    : t(
        "Полотно Доры переносит на одну или две клетки по диагонали, даже над водой. Нажмите «Переправа» и выберите место посадки. После переправы Доре нужен ход на передышку.",
        "Dora’s cloth carries Lida one or two squares diagonally, even across water. Choose Cross, then pick a landing. Give Dora one turn to recover afterward.",
      );
}

function updateSignals(s) {
  let first = s.signals.findIndex((signal) => !signal.lit);
  return s.signals.map((signal, i) => ({
    ...signal,
    active:
      !signal.lit &&
      (!LEVELS[s.index].ordered || i === first) &&
      (s.index !== 3 || i !== 1 || s.held),
  }));
}

export function createBattle(index, ally = "cloth") {
  if (!Number.isInteger(index) || !LEVELS[index])
    throw new RangeError("Unknown encounter");
  const hp = index < 3 ? 3 : 2;
  const s = {
    index,
    ally,
    size: 6,
    turn: 1,
    hp,
    maxHp: hp,
    hero: null,
    walls: [],
    enemies: [],
    signals: [],
    exit: null,
    plate: null,
    held: false,
    phase: 1,
    abilityCooldown: 0,
    echo: null,
    status: "playing",
    ending: null,
    message: LEVELS[index].entry ?? companionRule(ally),
  };
  const kinds = { R: "rook", B: "bishop", N: "knight", K: "boss" };
  layouts[index].forEach((row, y) =>
    [...row].forEach((symbol, x) => {
      const pos = [x, y];
      if (symbol === "S") s.hero = pos;
      else if (symbol === "E") s.exit = pos;
      else if (symbol === "#") s.walls.push(pos);
      else if (symbol === "H") s.plate = pos;
      else if (kinds[symbol])
        s.enemies.push({
          id: kinds[symbol] + "-" + x + "-" + y,
          kind: kinds[symbol],
          pos,
          stun: 0,
        });
      else if (/[1-9]/.test(symbol))
        s.signals[Number(symbol) - 1] = { pos, lit: false, active: false };
    }),
  );
  s.signals = updateSignals(s);
  return s;
}

// A ray includes empty water only when the companion has already cast a line.
// Normal moves, sound travelling to a machine, and machine strikes stop at it.
function blocked(s, pos) {
  return has(s.walls, pos) || s.enemies.some((enemy) => same(enemy.pos, pos));
}

function rays(s, origin, directions) {
  const cells = [];
  for (const [dx, dy] of directions) {
    for (let d = 1; d < s.size; d++) {
      const pos = [origin[0] + dx * d, origin[1] + dy * d];
      if (!inside(s, pos) || blocked(s, pos)) break;
      cells.push(pos);
    }
  }
  return cells;
}

function audible(s, target) {
  const [x, y] = s.hero;
  const dx = Math.sign(target[0] - x),
    dy = Math.sign(target[1] - y);
  if (dx && dy) return false;
  const distance = Math.max(Math.abs(target[0] - x), Math.abs(target[1] - y));
  for (let step = 1; step < distance; step++) {
    if (blocked(s, [x + step * dx, y + step * dy])) return false;
  }
  return distance > 0;
}

function companionCells(s) {
  const [x, y] = s.hero;
  const offsets =
    s.ally === "pole"
      ? KNIGHT
      : DIAGONAL.flatMap(([dx, dy]) => [
          [dx, dy],
          [dx * 2, dy * 2],
        ]);
  return offsets
    .map(([dx, dy]) => [x + dx, y + dy])
    .filter((pos) => inside(s, pos) && !blocked(s, pos));
}

export function legalActions(s) {
  if (s.status !== "playing") return [];
  const actions = rays(s, s.hero, ORTHOGONAL).map((to) => ({
    kind: "move",
    to,
  }));
  if (s.index >= 4 && !s.abilityCooldown) {
    for (const to of companionCells(s)) actions.push({ kind: "pass", to });
  }
  for (const enemy of s.enemies) {
    if (!audible(s, enemy.pos)) continue;
    if (
      enemy.kind === "boss" &&
      s.phase === 2 &&
      Math.abs(s.hero[0] - enemy.pos[0]) +
        Math.abs(s.hero[1] - enemy.pos[1]) ===
        1
    ) {
      actions.push({ kind: "strike", to: enemy.pos });
    }
    if (!enemy.stun) actions.push({ kind: "ring", to: enemy.pos });
  }
  actions.push({ kind: "wait", to: s.hero });
  return actions;
}

function threat(s, enemy) {
  const { kind, pos } = enemy;
  let period = 2,
    offset = 0,
    from = pos,
    cells;
  if (kind === "boss" && s.phase === 2 && s.echo) {
    period = 1;
    from = s.echo.from;
    cells = [
      from,
      ...rays(
        s,
        from,
        s.echo.axis === "y"
          ? [
              [0, 1],
              [0, -1],
            ]
          : [
              [1, 0],
              [-1, 0],
            ],
      ),
    ];
  } else if (kind === "boss") {
    const nextImpact = Math.ceil(s.turn / 2);
    const directions =
      nextImpact % 2
        ? [
            [1, 0],
            [-1, 0],
          ]
        : [
            [0, 1],
            [0, -1],
          ];
    cells = rays(s, pos, directions);
  } else if (kind === "knight") {
    period = 3;
    offset = 1;
    cells = KNIGHT.map(([dx, dy]) => [pos[0] + dx, pos[1] + dy]).filter(
      (p) => inside(s, p) && !blocked(s, p),
    );
  } else {
    offset = kind === "bishop" ? 1 : 0;
    cells = rays(s, pos, kind === "bishop" ? DIAGONAL : ORTHOGONAL);
  }
  const untilImpact = 1 + ((period - ((s.turn + offset) % period)) % period);
  return {
    id: enemy.id,
    kind,
    from,
    cells,
    in: untilImpact,
    stunned: enemy.stun > 0,
  };
}

export const intents = (s) => s.enemies.map((enemy) => threat(s, enemy));

export function describe(s, lang = "ru") {
  const coordinate = (pos) => squareName(pos).toUpperCase();
  if (s.status !== "playing") return s.message[lang];
  const remaining = s.signals.filter((signal) => !signal.lit);
  if (s.index === 3 && !s.held) {
    return same(s.hero, s.plate)
      ? t(
          "Нажмите «Остаться». Лида удержит тормоз один ход.",
          "Choose Hold. Keep Lida’s weight on the brake for one turn.",
        )[lang]
      : t(
          "Удержите тормоз на " + coordinate(s.plate) + " один ход.",
          "Hold the brake at " + coordinate(s.plate) + " for one turn.",
        )[lang];
  }
  if (s.index === 7 && s.phase === 2 && remaining.length) {
    const goal = remaining[0].pos;
    const lamp = coordinate(goal);
    const tower = coordinate(s.enemies.find((enemy) => enemy.kind === "boss").pos);
    const actions = legalActions(s);
    const canLand = actions.some(a => a.kind === "pass" && same(a.to, goal));
    const canStrike = actions.some(a => a.kind === "strike");
    // A companion's reach is symmetric. Show staging cells as a goal, never
    // as a command to jump away from the board or through a cooldown.
    const from = companionCells({ ...s, hero: goal }).map(coordinate).join(", ");
    const relay = canLand
      ? t("Сейчас можно зажечь фонарь. Выберите «Переправа» и прыгните на " + lamp + ".",
          "Light the lamp now. Choose Cross and land on " + lamp + ".")
      : s.abilityCooldown
        ? t("«Переправа» восстанавливается. Для прыжка на " + lamp + " нужна одна из клеток " + from + ".",
            "Cross is recharging. To reach " + lamp + ", launch from " + from + ".")
        : t("«Переправа» на " + lamp + " возможна с клеток " + from + ". Доберитесь до одной из них.",
            "Cross can reach " + lamp + " from " + from + ". Get to one of those squares first.");
    const solo = canStrike
      ? t("Можно закончить и одной. Ударьте по звонарю на " + tower + ".",
          "You can also finish alone. Strike the ringer on " + tower + ".")
      : t("Для одиночного финала встаньте рядом со звонарём на " + tower + " по прямой.",
          "For the solo ending, stand beside the ringer on " + tower + " along a rank or file.");
    return relay[lang] + " " + solo[lang];
  }
  if (!remaining.length) {
    const exit = coordinate(s.exit);
    return t(
      "Все огни горят. Дойдите до флага на " + exit + ".",
      "Every lamp is alight. Reach the flag at " + exit + ".",
    )[lang];
  }
  const squares = remaining
    .filter((signal) => signal.active)
    .map((signal) => coordinate(signal.pos))
    .join(", ");
  if (LEVELS[s.index].ordered || remaining.length === 1) {
    return t(
      "Зажгите лампу на " + squares + ".",
      "Light the lamp at " + squares + ".",
    )[lang];
  }
  return t(
    "Зажгите лампы на " + squares + ".",
    "Light the lamps at " + squares + ".",
  )[lang];
}

const silence = t(
  "Звон перебил механизм. Сейчас и в следующий ход он промолчит.",
  "Your bell cuts through the mechanism. It falls silent for this move and the next.",
);
const brake = t(
  "Тормоз встал в паз. Дальний фонарь теперь можно зажечь.",
  "The brake catches. The far lamp can now be lit.",
);
const lit = t(
  "Огонь принят. На том берегу его видно.",
  "The lamp catches. They can see it from shore.",
);
const phaseChange = t(
  "Башня услышала Лиду. Теперь удар идёт по следу её прошлого хода. Сойдите с отмеченной линии.",
  "The tower has heard Lida. Its next stroke will follow the track of her previous move. Step off the marked line.",
);
const success = t(
  "С берега отвечают. Путь открыт.",
  "An answer from the landing. The way is clear.",
);
const failed = t(
  "Пальцы перестали слушаться. Свет погас.",
  "Her fingers go numb. The light goes out.",
);

function appendMessage(first, second) {
  return first
    ? t(first.ru + " " + second.ru, first.en + " " + second.en)
    : second;
}

// Resolve the intention that was visible before the player acted. The new scene
// only predicts the next beat, so a phase change cannot deal an untelegraphed hit.
export function applyAction(s, input) {
  const action =
    input &&
    Array.isArray(input.to) &&
    legalActions(s).find(
      (candidate) =>
        candidate.kind === input.kind && same(candidate.to, input.to),
    );
  if (!action) return s;
  const { kind, to } = action;
  const moving = kind === "move" || kind === "pass";
  const next = {
    ...s,
    turn: s.turn + 1,
    hero: moving ? [...to] : [...s.hero],
    abilityCooldown: kind === "pass" ? 1 : Math.max(0, s.abilityCooldown - 1),
    enemies: s.enemies.map((enemy) => ({
      ...enemy,
      stun: Math.max(0, enemy.stun - 1),
    })),
    signals: s.signals.map((signal) => ({ ...signal })),
    message: null,
  };

  const ringing =
    kind === "ring" ? next.enemies.find((enemy) => same(to, enemy.pos)) : null;
  if (ringing) {
    ringing.stun = 1;
    next.message = silence;
  }
  if (kind === "wait" && s.plate && same(s.hero, s.plate) && !s.held) {
    next.held = true;
    next.message = brake;
  }

  const hit = intents(s).find(
    (intent) =>
      !intent.stunned &&
      intent.in === 1 &&
      intent.id !== ringing?.id &&
      has(intent.cells, next.hero),
  );
  if (hit && kind !== "strike") {
    next.hp--;
    const name = ENEMY_INFO[hit.kind].name;
    next.message = appendMessage(
      next.message,
      t(
        name.ru + " бьёт. Потеряно одно тепло.",
        name.en + " strikes. One warmth lost.",
      ),
    );
    if (!next.hp) {
      next.status = "lost";
      next.message = appendMessage(next.message, failed);
      return next;
    }
  }
  if (kind === "strike") {
    next.status = "won";
    next.ending = "strike";
    next.message = t(
      "Лида сама даёт последний удар. Город слышит её.",
      "Lida strikes the last note herself. The town hears her.",
    );
    return next;
  }

  const lamp = next.signals.find(
    (signal) => signal.active && same(signal.pos, next.hero),
  );
  if (lamp) {
    if (s.index === 7 && s.phase === 2 && kind !== "pass") {
      const needCompanion = s.ally === "pole"
        ? t(
            "Фонарь тёмный. Отойдите на ход коня от B6 и вернитесь на B6 «Переправой» с шестом Ильи.",
            "The lamp stays dark. Move a knight’s jump away from B6, then choose Cross to return to B6 on Ilya’s pole.",
          )
        : t(
            "Фонарь тёмный. Отойдите на одну или две клетки по диагонали от B6 и вернитесь на B6 «Переправой» с полотном Доры.",
            "The lamp stays dark. Get one or two squares diagonally from B6, then choose Cross to return to B6 on Dora’s cloth.",
          );
      next.message = appendMessage(next.message, needCompanion);
    } else {
      lamp.lit = true;
      next.message = appendMessage(next.message, lit);
    }
  }
  next.signals = updateSignals(next);
  if (s.index === 7 && next.signals[1].lit) {
    next.phase = 2;
    const dx = next.hero[0] - s.hero[0],
      dy = next.hero[1] - s.hero[1];
    // Walks have one axis. A diagonal or knight crossing echoes its longer
    // dimension; equal diagonals break the track horizontally every time.
    const axis = moving
      ? Math.abs(dx) >= Math.abs(dy)
        ? "x"
        : "y"
      : (s.echo?.axis ?? "x");
    next.echo = { from: [...s.hero], axis };
    if (s.phase === 1) next.message = appendMessage(next.message, phaseChange);
  }
  if (
    next.signals.every((signal) => signal.lit) &&
    same(next.hero, next.exit)
  ) {
    next.status = "won";
    next.ending = s.index === 7 ? "relay" : null;
    next.message = appendMessage(next.message, success);
  }
  if (!next.message) {
    next.message =
      kind === "pass"
        ? s.ally === "pole"
          ? t("Шест прогнулся и выдержал.", "The pole bows and holds.")
          : t(
              "Дора принимает вес на ткань.",
              "Dora takes your weight on the cloth.",
            )
        : kind === "wait"
          ? t("Лида выжидает один такт.", "Lida waits one beat.")
          : t(
              "След на льду. Прислушайтесь к следующему удару.",
              "A track in the ice. Listen for the next stroke.",
            );
  }
  return next;
}
