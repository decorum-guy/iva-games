import {
  boards,
  prepare,
  choices,
  transition,
  terminal,
  describe,
  label,
} from './board.mjs';
import { mountYard } from './ewe.js';
import soundURL from './assets/gate.wav?url';

const board = prepare(boards.ford),
  stage = document.querySelector('#stage');
const key = 'iva.grass.preproduction.ford.1',
  pref = 'iva.grass.preproduction.preferences.1';
const cue = new Audio(soundURL);
cue.volume = 0.62;
let lang = 'ru',
  sound = true,
  run,
  state = board.initial,
  view = 'menu',
  actor = 0,
  pending = [],
  renderer,
  overlay,
  note = '',
  loadError = false;
try {
  const p = JSON.parse(localStorage.getItem(pref));
  if (p) {
    lang = p.lang === 'en' ? 'en' : 'ru';
    sound = p.sound !== false;
  }
} catch {}
const tr = (ru, en) => (lang === 'ru' ? ru : en);
const dialogue = [
  [
    'Тих',
    'Tikh',
    'Смотри на гвоздь.',
    'Watch the nail.',
    'Тих прижимает палец к шляпке. На рейке дрожит роса. За спиной у матери звякнуло дважды.',
    'Tikh puts his finger on the nailhead. Dew quivers on the rail. Behind Mother’s back a bell sounds twice.',
  ],
  [
    'Мать',
    'Mother',
    'Один колокол. Наш. У него сбоку щёлка.',
    'One bell. Ours. It’s split down the side.',
    'Мать кладёт колокол Лике на ладонь. У калитки Яна считает ягнят. Досчитав до двенадцати, распахивает куртку.',
    'Mother puts the bell in Lika’s palm. Yana is counting lambs at the gate. At twelve she opens her coat.',
  ],
  [
    'Яна',
    'Yana',
    'Тринадцать. Этот ещё ног не пробовал.',
    'Thirteen. This one hasn’t tried his legs yet.',
    'В общем загоне шерсть поделят восемь дворов. В сеновале у ягнят останется Янина метка. На корм тогда придётся продать собаку.',
    'Eight households split the wool from the common fold. In the hayloft the lambs can keep Yana’s mark. Then the dog must be sold to pay for fodder.',
  ],
];
let actionInFlight = null;
let sceneEpoch = 0;
function restore() {
  run = null;
  state = board.initial;
  loadError = false;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (
      saved.version !== 1 ||
      !Number.isInteger(saved.page) ||
      saved.page < 0 ||
      saved.page > 3 ||
      !Array.isArray(saved.moves) ||
      saved.moves.length > board.limit ||
      (saved.page < 3 && saved.moves.length)
    )
      throw Error();
    let next = board.initial;
    for (const token of saved.moves) {
      const move = [...choices(board, next)].find((a) => describe(a) === token);
      if (!move) throw Error();
      next = transition(board, next, move);
    }
    run = saved;
    state = next;
  } catch {
    loadError = true;
  }
}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(run));
  } catch {
    note = tr('Запись недоступна.', 'Saving is unavailable.');
  }
}
function prefs() {
  try {
    localStorage.setItem(pref, JSON.stringify({ lang, sound }));
  } catch {}
}
function playCue() {
  if (sound) {
    cue.currentTime = 0;
    cue.play().catch(() => {});
  }
}
function button(text, fn, primary = false) {
  const b = document.createElement('button');
  b.textContent = text;
  if (primary) b.className = 'primary';
  b.onclick = fn;
  return b;
}
function shell(title, eyebrow, body) {
  stage.innerHTML =
    '<section class="spread"><figure class="art" role="img"></figure><article class="copy"><div class="eyebrow"></div><h1></h1><div class="body"></div><div class="actions"></div></article></section>';
  stage.querySelector('.art').ariaLabel = tr(
    'Лика держит калитку. Яна несёт ягнёнка.',
    'Lika holds the gate. Yana carries a lamb.',
  );
  stage.querySelector('.eyebrow').textContent = eyebrow;
  stage.querySelector('h1').textContent = title;
  stage.querySelector('.body').innerHTML = body;
  return stage.querySelector('.actions');
}
function resume() {
  view = run.page < 3 ? 'dialogue' : 'board';
  note = '';
  actor = 0;
  pending = [];
  draw();
}
function begin() {
  run = { version: 1, page: 0, moves: [] };
  state = board.initial;
  persist();
  playCue();
  resume();
}
function header() {
  document.body.dataset.view = view;
  document.documentElement.lang = lang;
  document.title = tr('Высота травы', 'The Height of Grass');
  document.querySelector('#brand').textContent = document.title;
  document.querySelector('#lang').textContent = tr('English', 'Русский');
  document.querySelector('#sound').textContent = sound
    ? tr('Звук вкл.', 'Sound on')
    : tr('Звук выкл.', 'Sound off');
  document.querySelector('#home').textContent = tr('Меню', 'Menu');
  document.querySelector('#home').hidden = view === 'menu';
}
function draw() {
  sceneEpoch++;
  if (actionInFlight) {
    state = actionInFlight;
    actionInFlight = null;
  }
  renderer?.dispose();
  renderer = null;
  header();
  if (view === 'menu') {
    const a = shell(
      document.title,
      tr('Глава первая · Лике четырнадцать', 'Chapter one · Lika, fourteen'),
      '<p class="dialogue">' +
        tr(
          'У Яны осталось тринадцать ягнят. На ночь их некуда вести.',
          'Yana has thirteen lambs left and nowhere to take them for the night.',
        ) +
        '</p>',
    );
    if (run) a.append(button(tr('Продолжить', 'Continue'), resume, true));
    a.append(
      button(
        tr('Новая игра', 'New game'),
        () => {
          if (run || loadError) {
            view = 'confirm';
            draw();
          } else begin();
        },
        !run,
      ),
    );
    if (loadError)
      a.before(
        document.createTextNode(
          tr(
            'Не удалось прочитать запись.',
            'The saved scene could not be read.',
          ),
        ),
      );
  } else if (view === 'confirm') {
    const a = shell(
      tr('Начать у калитки?', 'Start at the gate?'),
      document.title,
      '<p>' +
        tr(
          'Текущая запись пробы будет заменена.',
          'This will replace the saved workshop scene.',
        ) +
        '</p>',
    );
    a.append(
      button(
        tr('Назад', 'Back'),
        () => {
          view = 'menu';
          draw();
        },
        true,
      ),
      button(tr('Начать заново', 'Start over'), begin),
    );
  } else if (view === 'dialogue') {
    const l = dialogue[run.page],
      a = shell(
        tr('У калитки', 'At the gate'),
        tr('Первое лето', 'First summer'),
        '<p class="aside">' +
          tr(l[4], l[5]) +
          '</p><div class="role">' +
          tr(l[0], l[1]) +
          '</div><p class="dialogue">«' +
          tr(l[2], l[3]) +
          '»</p>',
      );
    a.append(
      button(
        [
          tr('Прислушаться', 'Listen'),
          tr('Подойти к Яне', 'Go to Yana'),
          tr('Открыть калитку', 'Open the gate'),
        ][run.page],
        () => {
          run.page++;
          persist();
          resume();
        },
        true,
      ),
    );
  } else {
    stage.innerHTML =
      '<section class="encounter"><div class="board-area"><div class="map-frame"><div class="edge-files" aria-hidden="true"><i>A</i><i>B</i><i>C</i><i>D</i><i>E</i></div><div class="edge-ranks" aria-hidden="true"><i>5</i><i>4</i><i>3</i><i>2</i><i>1</i></div><div class="board" role="group"></div></div><div class="legend"></div></div><article class="copy"><div class="leaf-art"><div class="eyebrow"></div><h2></h2></div><div class="folio"><div class="details"></div><div class="controls actions"></div><p class="status" aria-live="polite"></p><div class="order actions"></div></div></article></section>';
    const grid = stage.querySelector('.board');
    grid.ariaLabel = tr('Пастбище', 'Pasture');
    for (let row = 4; row >= 0; row--) {
      for (let x = 0; x < 5; x++) {
        const n = row * 5 + x,
          cell = button('', () => tap(n));
        cell.dataset.n = n;
        cell.id = 'sq-' + label(n);
        grid.append(cell);
      }
    }
    overlay = document.createElement('div');
    overlay.className = 'overlay';
    grid.append(overlay);
    renderer = mountYard(overlay, board, state, (visible) => {
      if (visible) overlay.dataset.visible = '1';
      else delete overlay.dataset.visible;
      paint();
    });
    paint();
  }
}
function visibleIntent() {
  const gust = board.weather[state.phase][state.beat],
    cells = new Set();
  if (gust) {
    let x = gust.entry % 5,
      y = Math.floor(gust.entry / 5);
    while (x >= 0 && x < 5 && y >= 0 && y < 5) {
      const n = y * 5 + x;
      if (board.rocks.has(n)) break;
      cells.add(n);
      x += gust.dx;
      y += gust.dy;
    }
  }
  return { gust, cells };
}
function tap(n) {
  if (actionInFlight || terminal(board, state) !== 'playing') return;
  const piece = state.pieces.indexOf(n);
  if (piece >= 0) {
    actor = piece;
    pending = [];
    note = '';
    paint();
    return;
  }
  pending = [...choices(board, state)].filter(
    (a) => a.actor === actor && a.to === n,
  );
  note = pending.length
    ? ''
    : tr('Выберите отмеченную клетку.', 'Choose a marked square.');
  paint();
}
async function commit(a) {
  if (actionInFlight) return;
  const before = state,
    after = transition(board, state, a),
    epoch = sceneEpoch;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  run.moves.push(describe(a));
  pending = [];
  note = '';
  persist();
  actionInFlight = after;
  paint();
  renderer?.move(a.actor, a.to, reduce ? 0 : 0.32);
  if (!reduce) {
    await delay(340);
    if (epoch !== sceneEpoch) return;
  }
  state = { ...before, pieces: after.pieces };
  paint();
  const nudged = a.push ? before.flock + (before.flock - a.to) : before.flock;
  const path = [before.flock];
  for (const cell of [nudged, after.flock])
    if (cell >= 0 && path.at(-1) !== cell) path.push(cell);
  for (let i = 1; i < path.length; i++) {
    renderer?.move(2, path[i], reduce ? 0 : 0.62);
    if (!reduce) await delay(665);
    if (epoch !== sceneEpoch) return;
  }
  if (after.flock < 0) renderer?.move(2, -1, 0);
  actionInFlight = null;
  state = after;
  paint();
  if (terminal(board, state) === 'home') playCue();
}
function paint() {
  if (view !== 'board') return;
  const all = [...choices(board, state)],
    result = terminal(board, state),
    names = [tr('Лика', 'Lika'), tr('Собака', 'Dog')],
    { gust, cells } = visibleIntent();
  for (const cell of stage.querySelectorAll('.cell,[data-n]')) {
    const n = Number(cell.dataset.n),
      piece = state.pieces.indexOf(n),
      coord = label(n),
      goal = board.exits.includes(n);
    cell.disabled = !!actionInFlight;
    const miniature =
      piece >= 0
        ? ['lika', 'dog'][piece]
        : state.flock === n
          ? 'flock'
          : board.rocks.has(n)
            ? 'rock'
            : '';
    const token =
      miniature && !overlay.dataset.visible
        ? '<span aria-hidden="true" class="paper-counter ' +
          miniature +
          '"></span>'
        : '';
    cell.className = [
      'cell',
      n % 2 ? 'dark' : '',
      piece === actor ? 'selected' : '',
      goal ? 'exit' : '',
      pending.some((a) => a.to === n) ? 'proposed' : '',
      result === 'playing' && cells.has(n) ? 'intent' : '',
      !actionInFlight && all.some((a) => a.actor === actor && a.to === n)
        ? 'reachable'
        : '',
    ].join(' ');
    const kind = {
      e1: 'one latch',
      e3: 'one gate',
      a5: 'two latch',
      c5: 'two gate',
    }[coord];
    const sign = kind
      ? '<span aria-hidden="true" class="waymark ' +
        kind +
        '">' +
        (kind.startsWith('one') ? 'Ⅰ' : 'Ⅱ') +
        '</span>'
      : '';
    const arrow = gust
      ? gust.dx > 0
        ? '→'
        : gust.dx < 0
          ? '←'
          : gust.dy > 0
            ? '↑'
            : '↓'
      : '';
    cell.innerHTML =
      token +
      sign +
      (result === 'playing' && cells.has(n)
        ? '<span aria-hidden="true" class="wind-arrow">' + arrow + '</span>'
        : '');
    cell.ariaLabel = [
      coord,
      piece >= 0 ? names[piece] : '',
      state.flock === n ? tr('ягнята', 'lambs') : '',
      goal ? tr('выход', 'exit') : '',
      kind
        ? kind.startsWith('one')
          ? tr('Общий загон', 'Common fold')
          : tr('Сеновал Яны', 'Yana’s hayloft')
        : '',
      kind?.includes('latch') ? tr('засов', 'latch') : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  stage.querySelector('.eyebrow').textContent =
    result === 'playing'
      ? tr('Первое лето', 'First summer') +
        '  /  ' +
        tr('Ход ', 'Turn ') +
        Math.min(state.turn + 1, board.limit) +
        ' / ' +
        board.limit
      : tr('Первое лето · Вечер', 'First summer · Evening');
  stage.querySelector('h2').textContent =
    result === 'home'
      ? tr('К ночи', 'By nightfall')
      : tr('Чужие ягнята', 'Someone else’s lambs');
  const common = state.flock === board.exits[0];
  stage.querySelector('.details').innerHTML =
    result === 'home'
      ? '<p class="dialogue">' +
        (common
          ? tr(
              'Яна смешивает ягнят с нашими. «Весной уж не узнаешь», — говорит мать. Дета отвечает: «Я узнаю».',
              'Yana lets her lambs mingle with ours. “Come spring you won’t know them,” says Mother. “I will,” says Deta.',
            )
          : tr(
              'Лика оставляет ключ у Яны. Наутро мать снимает с крючка собачий поводок.',
              'Lika leaves the key with Yana. In the morning Mother takes the dog’s lead down from its hook.',
            )) +
        '</p>'
      : result === 'playing'
        ? '<p class="objective">' +
          tr(
            'Ликой откройте засов. Подведите ягнят к его воротам.',
            'Open a latch with Lika. Bring the lambs to its gate.',
          ) +
          '</p>' +
          '<div class="routes"><div><b class="sign one">Ⅰ</b><span>' +
          tr('Общий загон', 'Common fold') +
          '</span><small>E1 → E3</small></div><div><b class="sign two">Ⅱ</b><span>' +
          tr('Сеновал Яны', 'Yana’s hayloft') +
          '</span><small>A5 → C5</small></div></div>'
        : '<p>' +
          tr(
            'Стадо остановилось до ворот. Можно попробовать снова.',
            'The flock stopped short of the gate. You can try again.',
          ) +
          '</p>';
  stage.querySelector('.legend').innerHTML =
    '<span class="flock-count">' +
    tr('Отара · 13 ягнят', 'Flock · 13 lambs') +
    '</span><span>' +
    tr('Верхний двор', 'Upper pasture') +
    '</span>';
  const controls = stage.querySelector('.controls');
  controls.replaceChildren();
  if (result === 'playing')
    names.forEach((name, id) => {
      const b = button(name, () => {
        actor = id;
        pending = [];
        note = '';
        paint();
      });
      b.setAttribute('aria-label', name);
      b.className = 'unit-card ' + (id ? 'hound' : 'shepherd');
      b.innerHTML =
        '<span class="unit-portrait" aria-hidden="true"></span><span class="unit-copy"><strong>' +
        name +
        '</strong><small>' +
        (id ? tr('Ход коня', 'Knight move') : tr('Ход ладьи', 'Rook move')) +
        '</small></span>';
      b.disabled = !!actionInFlight;
      b.setAttribute('aria-pressed', String(actor === id));
      controls.append(b);
    });
  const order = stage.querySelector('.order');
  order.replaceChildren();
  if (pending.length) {
    for (const a of pending) {
      const end = transition(board, state, a);
      const b = button(
        (a.push ? tr('Подогнать', 'Herd') : tr('Перейти', 'Move')) +
          ' ' +
          label(a.to) +
          ' · ' +
          tr('ягнята ', 'lambs ') +
          (end.flock < 0 ? '×' : label(end.flock)),
        () => commit(a),
        a.push || pending.length === 1,
      );
      b.dataset.order = describe(a);
      order.append(b);
    }
  } else if (result !== 'playing' && result !== 'home')
    order.append(
      button(
        tr('Повторить переправу', 'Retry the crossing'),
        () => {
          run.moves = [];
          state = board.initial;
          persist();
          resume();
        },
        true,
      ),
    );
  if (result === 'home')
    order.append(
      button(
        tr('Закрыть сцену', 'Close the scene'),
        () => {
          view = 'menu';
          draw();
        },
        true,
      ),
    );
  stage.querySelector('.status').textContent = actionInFlight
    ? tr('Выполняется ход…', 'Resolving move…')
    : result === 'playing'
      ? note ||
        (gust
          ? tr('После хода ветер с ', 'After your move, wind from ') +
            label(gust.entry) +
            ' ' +
            (gust.dx > 0 ? '→' : gust.dx < 0 ? '←' : gust.dy > 0 ? '↑' : '↓')
          : tr('После хода ветра нет.', 'No wind after this move.'))
      : '';
}
document.querySelector('#home').onclick = () => {
  view = 'menu';
  draw();
};
document.querySelector('#lang').onclick = () => {
  lang = lang === 'ru' ? 'en' : 'ru';
  prefs();
  draw();
};
document.querySelector('#sound').onclick = () => {
  sound = !sound;
  prefs();
  if (sound) playCue();
  else cue.pause();
  header();
};
restore();
draw();
