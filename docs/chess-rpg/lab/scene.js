import {
  at,
  choices,
  transition,
  terminal,
  describe,
  label,
  predatorIntents,
} from './board.mjs';
import { dialogueLength, rounds, newDemo, newDemoRound, readDemo } from './demo.mjs';
import { mountYard } from './ewe.js';
import soundURL from './assets/gate.wav?url';

const stage = document.querySelector('#stage');
const key = 'iva.grass.demo.1',
  pref = 'iva.grass.preproduction.preferences.1';
const cue = new Audio(soundURL);
cue.volume = 0.62;
let lang = 'ru',
  sound = true,
  run,
  state = rounds[0].board.initial,
  firstExit,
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
} catch {
  // The default language and sound setting cover a missing preference.
}
const tr = (ru, en) => (lang === 'ru' ? ru : en);
const level = () => rounds[run.rounds.length - 1];
const attempt = () => run.rounds.at(-1);
const predatorName = index => level().id === 'grey'
  ? tr('Седой', 'Grey')
  : tr('Волк ', 'Wolf ') + (index === 0 ? 'I' : 'II');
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
  state = rounds[0].board.initial;
  loadError = false;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const saved = readDemo(raw);
    run = saved.game;
    state = saved.state;
    firstExit = saved.firstExit;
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
  } catch {
    // The setting is already active in the current session.
  }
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
  stage.querySelector('.art').ariaLabel = view === 'approach'
    ? tr('Двор под горным перевалом.', 'The valley below the mountain pass.')
    : tr('Лика держит калитку. Яна несёт ягнёнка.', 'Lika holds the gate. Yana carries a lamb.');
  stage.querySelector('.eyebrow').textContent = eyebrow;
  stage.querySelector('h1').textContent = title;
  stage.querySelector('.body').innerHTML = body;
  return stage.querySelector('.actions');
}
function resume() {
  view = run.finished ? 'ending'
    : run.page < dialogueLength ? 'dialogue'
    : attempt().entered ? 'board' : 'approach';
  note = '';
  actor = 0;
  pending = [];
  draw();
}
function begin() {
  run = newDemo();
  firstExit = undefined;
  state = level().board.initial;
  persist();
  playCue();
  resume();
}
function advance() {
  if (level().id === 'ford') firstExit = label(state.flock);
  if (run.rounds.length === rounds.length) {
    run.finished = true;
  } else {
    run.rounds.push(newDemoRound());
    state = level().board.initial;
  }
  persist();
  resume();
}
function retry() {
  run.rounds[run.rounds.length - 1] = newDemoRound(true, attempt().retries + 1);
  state = level().board.initial;
  persist();
  resume();
}
function shelterText() {
  return firstExit === 'c5'
    ? tr('Яна оставляет за собой право на приплод. Ключ от сеновала всё ещё у неё.',
      'Yana keeps the right to the offspring. The hayloft key is still hers.')
    : tr('С весны руно разделят восемь дворов. Дета обещает узнать Яниных ягнят даже в общей отаре.',
      'Next spring eight households will share the wool. Deta says she’ll know Yana’s lambs even in the common flock.');
}
function approach() {
  const { id, title } = level();
  const trails = id === 'wolves';
  const a = shell(
    tr(...title),
    tr('Этап ', 'Stage ') + run.rounds.length + ' / ' + rounds.length,
    '<p class="dialogue">' + (trails
      ? tr('Вода подбирается к нижнему двору. Яна отпирает калитку. С каменной тропы отвечают два голоса.',
        'Water is rising at the lower yard. Yana unlocks the gate. Two voices answer from the stone trail.')
      : tr('На перевале уже снег. Тропу держит Седой. Тих оставил нам засов и немного времени.',
        'Snow has reached the pass. Grey holds the trail. Tikh left us a gate bar and a little time.')) +
    '</p><p>' + (trails ? shelterText() : tr(
      'Держи колокол крепче, Лика. Когда откроешь створку, волк пойдёт за ягнятами.',
      'Hold the bell tight, Lika. Once you open the bar, the wolf will go after the lambs.')) + '</p>',
  );
  a.append(button(
    trails ? tr('Выйти на тропу', 'Take the trail') : tr('Подняться на перевал', 'Climb the pass'),
    () => {
      attempt().entered = true;
      persist();
      resume();
    }, true,
  ));
}
function ending() {
  const a = shell(
    tr('Все тринадцать', 'All Thirteen'),
    tr('Демо пройдено', 'Demo complete'),
    '<p class="dialogue">' + tr(
      'Яна считает у ворот. На «тринадцать» Лика опускает колокол. За оградой следы Седого уже заносит снегом.',
      'Yana counts at the gate. At “thirteen,” Lika lowers the bell. Beyond the fence, snow is already filling Grey’s tracks.') +
    '</p><p>' + shelterText() + '</p>',
  );
  const score = document.createElement('ol');
  score.className = 'journey-result';
  for (const [index, saved] of run.rounds.entries()) {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    const detail = document.createElement('span');
    name.textContent = tr(...rounds[index].title);
    detail.textContent = tr('Ходов ', 'Moves ') + saved.moves.length + (saved.retries
      ? tr(' · повторов ', ' · retries ') + saved.retries : '');
    row.append(name, detail);
    score.append(row);
  }
  a.before(score);
  a.append(button(tr('В меню', 'Back to menu'), () => {
    view = 'menu';
    draw();
  }, true));
}
function header() {
  document.body.dataset.view = view;
  document.body.dataset.terrain = run && ['approach', 'board', 'ending'].includes(view)
    ? level().id : 'ford';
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
      tr('Демо · Три этапа', 'Demo · Three stages'),
      '<p class="dialogue">' +
        tr(
          'У Яны осталось тринадцать ягнят. На ночь их некуда вести.',
          'Yana has thirteen lambs left and nowhere to take them for the night.',
        ) +
        '</p>',
    );
    if (run) a.append(button(
      run.finished ? tr('Итог демо', 'Demo result') : tr('Продолжить', 'Continue'),
      resume, true,
    ));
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
          'Текущая запись демо будет заменена.',
          'This will replace your current demo save.',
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
  } else if (view === 'approach') {
    approach();
  } else if (view === 'ending') {
    ending();
  } else {
    const { board, place } = level();
    stage.innerHTML =
      '<section class="encounter"><div class="board-area"><div class="map-frame"><div class="edge-files" aria-hidden="true"><i>A</i><i>B</i><i>C</i><i>D</i><i>E</i></div><div class="edge-ranks" aria-hidden="true"><i>5</i><i>4</i><i>3</i><i>2</i><i>1</i></div><div class="board" role="group"></div></div><div class="legend"></div></div><article class="copy"><div class="leaf-art"><div class="eyebrow"></div><h2></h2></div><div class="folio"><div class="details"></div><div class="controls actions"></div><p class="status" aria-live="polite"></p><div class="order actions"></div><button class="restart" type="button" hidden></button></div></article></section>';
    const grid = stage.querySelector('.board');
    grid.ariaLabel = tr(...place);
    for (let row = 4; row >= 0; row--) {
      for (let x = 0; x < 5; x++) {
        const n = row * 5 + x,
          cell = button('', event => tap(n, event.detail === 0));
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
    buildControls();
    const restart = stage.querySelector('.restart');
    restart.textContent = tr('Начать этап заново', 'Restart stage');
    restart.onclick = retry;
    grid.addEventListener('keydown', event => {
      const direction = { ArrowUp: 5, ArrowDown: -5, ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!direction || !event.target.matches('[data-n]')) return;
      const current = Number(event.target.dataset.n);
      const next = current + direction;
      if (Math.abs(direction) === 1 && Math.floor(next / 5) !== Math.floor(current / 5)) return;
      const target = grid.querySelector('[data-n="' + next + '"]');
      if (!target) return;
      event.preventDefault();
      target.focus();
    });
    paint();
  }
}
function visibleIntent() {
  const { board } = level();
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
function tap(n, keyboard) {
  const { board } = level();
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
  if (keyboard && pending.length) stage.querySelector('.order button').focus();
}
async function commit(a, keyboard) {
  if (actionInFlight) return;
  const { board } = level();
  const before = state,
    after = transition(board, state, a),
    epoch = sceneEpoch;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  attempt().moves.push(describe(a));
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
  const enemies = predatorIntents(board, before);
  const response = after.predators.map(({ cell }, index) => {
    if (cell === before.predators[index].cell) return [];
    return enemies[index].path.slice(0, enemies[index].path.indexOf(cell) + 1);
  });
  if (response.some(path => path.length)) {
    state = { ...state, flock: after.flock };
    paint();
    for (let step = 0; step < 2; step++) {
      if (!response.some(path => path[step] !== undefined)) break;
      if (after.caught && response.some(path => path[step] === after.flock)) {
        state = { ...state, caught: true };
        renderer?.move(2, -1, 0);
        paint();
      }
      response.forEach((path, i) => {
        if (path[step] !== undefined) renderer?.move(i + 3, path[step], reduce ? 0 : 0.28);
      });
      if (!reduce) await delay(305);
      if (epoch !== sceneEpoch) return;
      const predators = state.predators.map((wolf, i) => ({
        ...wolf, cell: response[i][step] ?? wolf.cell,
      }));
      state = { ...state, predators };
      paint();
    }
  }
  actionInFlight = null;
  state = after;
  paint();
  if (keyboard) {
    const nextFocus = stage.querySelector('.order button') || stage.querySelector('#sq-' + label(a.to));
    nextFocus.focus();
  }
  if (terminal(board, state) === 'home') playCue();
}
function buildControls() {
  const controls = stage.querySelector('.controls');
  for (const [index, name] of [tr('Лика', 'Lika'), tr('Собака', 'Dog')].entries()) {
    const b = button(name, () => {
      actor = index;
      pending = [];
      note = '';
      paint();
    });
    b.setAttribute('aria-label', name);
    b.className = 'unit-card ' + (index ? 'hound' : 'shepherd');
    const instruction = index ? tr('Ход коня', 'Knight move') : tr('Ход ладьи', 'Rook move');
    b.innerHTML = '<span class="unit-portrait" aria-hidden="true"></span><span class="unit-copy"><strong>' +
      name + '</strong><small>' + instruction + '</small></span>';
    controls.append(b);
  }
}
function mapSigns(routes) {
  const signs = new Map();
  for (const [index, { exit, post, name }] of routes.entries()) {
    const color = ['one', 'two'][index];
    const text = exit ? level().id === 'ford' ? ['Ⅰ', 'Ⅱ'][index] : '◆' : '✦';
    if (exit) signs.set(at(exit), { name, color, kind: 'gate', text });
    signs.set(at(post), { name, color, kind: exit ? 'latch' : 'watch', text });
  }
  return signs;
}
function endOfRound(id, result, common) {
  if (result === 'caught') return tr(
    'Волк добрался до ягнят. Проверьте отмеченные клетки перед следующим ходом.',
    'A wolf reached the lambs. Check the marked squares before committing a move.',
  );
  if (result === 'scattered') return tr(
    'Порыв унёс ягнят с тропы. Прикройте их фигурой с наветренной стороны.',
    'The wind drove the lambs off the path. Put a piece between them and the wind.',
  );
  if (result === 'late') return tr(
    'Время вышло. Ягнята остались за воротами.',
    'Time is up. The lambs are still outside the gate.',
  );
  if (id === 'wolves') return tr(
    'Яна подхватывает щеколду. Последний ягнёнок уже за оградой. Из-за камней больше не отвечают.',
    'Yana catches the latch. The last lamb is through. The stones fall quiet.',
  );
  if (id === 'grey') return tr(
    'Лика держит дозорный камень, пока ягнята проходят в ворота. Седой остаётся за оградой.',
    'Lika holds the watch stone until the lambs are through. Grey stays outside the fence.',
  );
  return common
    ? tr('Яна смешивает ягнят с нашими. «Весной уж не узнаешь», — говорит мать. Дета отвечает: «Я узнаю».',
      'Yana lets her lambs mingle with ours. “Come spring you won’t know them,” says Mother. “I will,” says Deta.')
    : tr('Лика оставляет ключ у Яны. Мать смотрит на собачий поводок. «За корм договоримся утром».',
      'Lika leaves the key with Yana. Mother looks at the dog’s lead. “We’ll settle the fodder in the morning.”');
}
function paint() {
  if (view !== 'board') return;
  const { board, id, title, place, objective, routes } = level();
  const resolving = !!actionInFlight;
  const result = resolving ? 'playing' : terminal(board, state);
  const shown = result === 'playing' && !resolving;
  const all = shown ? [...choices(board, state)] : [];
  const names = [tr('Лика', 'Lika'), tr('Собака', 'Dog')];
  const { gust, cells } = visibleIntent();
  const threats = shown ? predatorIntents(board, state) : [];
  const signs = mapSigns(routes);
  const arrow = gust
    ? gust.dx > 0 ? '→' : gust.dx < 0 ? '←' : gust.dy > 0 ? '↑' : '↓'
    : '';
  for (const cell of stage.querySelectorAll('[data-n]')) {
    const n = Number(cell.dataset.n);
    const piece = state.pieces.indexOf(n);
    const predator = state.predators.findIndex(wolf => wolf.cell === n);
    const wolfThreats = threats.flatMap(({ path }, index) => path.includes(n) ? [index] : []);
    const lambs = n === state.flock && !state.caught;
    const mark = signs.get(n);
    const miniature = piece >= 0 ? ['lika', 'dog'][piece]
      : predator >= 0 ? id === 'grey' ? 'wolf leader' : 'wolf'
      : lambs ? 'flock' : board.rocks.has(n) ? 'rock' : '';
    cell.disabled = resolving;
    cell.className = [
      'cell',
      n % 2 ? 'dark' : '',
      piece === actor ? 'selected' : '',
      board.exits.includes(n) ? 'exit' : '',
      pending.some(a => a.to === n) ? 'proposed' : '',
      shown && cells.has(n) ? 'intent' : '',
      wolfThreats.length ? 'pursuit' : '',
      all.some(a => a.actor === actor && a.to === n) ? 'reachable' : '',
    ].join(' ');
    const token = miniature && !overlay.dataset.visible
      ? '<span aria-hidden="true" class="paper-counter ' + miniature + '"></span>' : '';
    const sign = mark ? '<span aria-hidden="true" class="waymark ' +
      mark.color + ' ' + mark.kind + '">' + mark.text + '</span>' : '';
    const threat = wolfThreats.length ? '<span aria-hidden="true" class="bite-mark">' +
      (id === 'grey' ? '!' : wolfThreats.map(index => ['Ⅰ', 'Ⅱ'][index]).join('·')) + '</span>' : '';
    const enemyMark = predator >= 0 && id !== 'grey' ?
      '<span aria-hidden="true" class="wolf-mark">' + ['Ⅰ', 'Ⅱ'][predator] + '</span>' : '';
    cell.innerHTML = token + sign + threat + enemyMark +
      (shown && cells.has(n) ? '<span aria-hidden="true" class="wind-arrow">' + arrow + '</span>' : '');
    cell.ariaLabel = [
      label(n), piece >= 0 ? names[piece] : '', lambs ? tr('ягнята', 'lambs') : '',
      predator >= 0 ? predatorName(predator) : '', mark ? tr(...mark.name) : '',
      mark?.kind === 'latch' ? tr('засов', 'latch') : '',
      mark?.kind === 'gate' ? tr('выход', 'exit') : '',
      wolfThreats.length ? tr('опасно после хода', 'danger after this move') : '',
    ].filter(Boolean).join(' · ');
  }

  const stageText = tr('Этап ', 'Stage ') + run.rounds.length + ' / ' + rounds.length;
  const turnText = tr('Ход ', 'Turn ') + Math.min(state.turn + 1, board.limit) + ' / ' + board.limit;
  stage.querySelector('.eyebrow').textContent = stageText +
    (result === 'playing' ? ' · ' + turnText : '');
  if (id === 'ford' && result === 'home') stage.querySelector('.eyebrow').textContent +=
    ' · ' + tr('Вечер', 'Evening');
  stage.querySelector('h2').textContent = result === 'home' ? ({
    ford: tr('К ночи', 'By nightfall'),
    wolves: tr('Волки отступили', 'The wolves withdrew'),
    grey: tr('За оградой', 'Inside the Fence'),
  })[id] : tr(...title);
  const details = stage.querySelector('.details');
  if (result === 'playing') {
    const hunting = id === 'grey' && state.phase === 1;
    details.innerHTML = '<p class="objective">' + (hunting ? tr(
      'Седой преследует ягнят. Перекрывайте броски фигурой. Ликой займите дозорный камень C4 и выводите стадо на E3.',
      'Grey is hunting the lambs. Block his pounces with a piece. Hold watch stone C4 with Lika and herd the flock to E3.',
    ) : tr(...objective)) + '</p><div class="routes">' + routes.map(({ name, post, exit }, index) =>
      '<div><b class="sign ' + ['one', 'two'][index] + '">' + signs.get(at(post)).text +
      '</b><span>' + tr(...name) + '</span><small>' + post.toUpperCase() +
      (exit ? ' → ' + exit.toUpperCase() : '') + '</small></div>').join('') + '</div>';
  } else {
    details.innerHTML = '<p class="dialogue">' + endOfRound(id, result, state.flock === board.exits[0]) + '</p>';
  }
  stage.querySelector('.legend').innerHTML =
    '<span class="flock-count">' +
    (state.caught || state.flock < 0 ? tr('Отара разбежалась', 'The flock scattered') : tr('Отара · 13 ягнят', 'Flock · 13 lambs')) +
    '</span><span>' + tr(...place) + '</span>';
  for (const [index, b] of Array.from(stage.querySelectorAll('.unit-card')).entries()) {
    b.hidden = result !== 'playing';
    b.disabled = resolving;
    b.setAttribute('aria-pressed', String(actor === index));
  }
  const order = stage.querySelector('.order');
  order.replaceChildren();
  if (pending.length) {
    for (const a of pending) {
      const end = transition(board, state, a);
      const danger = end.caught || end.flock < 0;
      const b = button(
        (a.push ? tr('Подогнать', 'Herd') : tr('Перейти', 'Move')) +
        ' ' + label(a.to).toUpperCase() + ' · ' +
        (danger ? tr('ягнята в опасности', 'lambs in danger')
          : tr('ягнята ', 'lambs ') + label(end.flock).toUpperCase()),
        event => commit(a, event.detail === 0), !danger && (a.push || pending.length === 1),
      );
      b.classList.toggle('risk-order', danger);
      b.dataset.order = describe(a);
      order.append(b);
    }
  } else if (result === 'home') {
    const captions = [['К волчьей тропе', 'On to the trail'], ['К перевалу', 'On to the pass'],
      ['Завершить демо', 'Finish demo']];
    order.append(button(tr(...captions[run.rounds.length - 1]), advance, true));
  } else if (result !== 'playing') {
    order.append(button(tr('Повторить этап', 'Retry stage'), retry, true));
  }

  const enemyText = threats.flatMap(({ path }, index) => path.length ?
    [predatorName(index) + ' → ' + path.map(cell => label(cell).toUpperCase()).join(' → ')] : []).join(' · ');
  const windText = gust
    ? tr('Ветер с ', 'Wind from ') + label(gust.entry).toUpperCase() + ' ' + arrow
    : '';
  const status = stage.querySelector('.status');
  status.textContent = resolving ? tr('Выполняется ход…', 'Resolving move…')
    : shown ? note || [windText, enemyText].filter(Boolean).join(' · ') ||
      tr('Выберите фигуру и отмеченную клетку.', 'Choose a piece and a marked square.')
    : '';
  const restart = stage.querySelector('.restart');
  restart.hidden = !shown || !state.turn;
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
