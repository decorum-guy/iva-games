import "./style.css";
import { voiceURL } from "./voice.js";
import { asset } from "./asset.js";
import { icon } from "./src/icons.ts";
import { campaignPages } from "./manuscript.js";
import {
  LEVELS,
  ENEMY_INFO,
  ACTION_NAMES,
  createBattle,
  legalActions,
  applyAction,
  intents,
  describe,
} from "./engine.js";
import { mountBoard } from "./board.js";
import { sound } from "./sound.js";

const root = document.querySelector("#app"),
  overlay = document.querySelector("#overlay");
const SAVE = "iva.aBellForTwo.campaign.v1",
  PREF = "iva.aBellForTwo.preferences.v1";
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const stored = read(SAVE);
let run =
  stored?.version === 1 &&
  Number.isInteger(stored.chapter) &&
  stored.chapter >= 0 &&
  stored.chapter < 8
    ? stored
    : null;
let pref = { lang: "ru", music: 0.64, fx: 0.8, voice: true, ...read(PREF) };
let screen = "home",
  modal = "",
  mode = "move",
  board,
  boardKey = "",
  lastAction = null,
  actionUntil = 0,
  inspected = "",
  practice = false,
  previousRun = null,
  finalArchive = null;
let speechKey = "";
let speechState = "off";
let saveOk = true,
  tick = performance.now(),
  presented = "",
  dialogReturn = "";
const tr = (ru, en) => (pref.lang === "en" ? en : ru);
const loc = (obj) => obj?.[pref.lang] || obj?.ru || "";
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const button = (act, html, cl = "", attrs = "") =>
  '<button type="button" class="' +
  cl +
  '" data-act="' +
  act +
  '" ' +
  attrs +
  ">" +
  html +
  "</button>";
const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const names = {
  lida: ["Лида", "Lida"],
  dora: ["Дора", "Dora"],
  ilya: ["Илья", "Ilya"],
  narrator: ["Хроника ледохода", "The icebreak chronicle"],
};
const namesOf = (s) => tr(...(names[s] || names.narrator));
const artURL = (key) => asset("illustrations/" + key + ".webp");
const chapterTitle = () => loc(LEVELS[run.chapter].title);
function recordTime() {
  const now = performance.now(),
    delta = now - tick;
  if (
    screen === "game" &&
    !modal &&
    !document.hidden &&
    run &&
    !run.finished &&
    delta > 0 &&
    delta < 120000
  )
    run.elapsed += delta;
  tick = now;
}
function save() {
  if (run && !practice && !finalArchive) saveOk = write(SAVE, run);
}
function prefs() {
  write(PREF, pref);
  sound.volume(pref.music, pref.fx);
}
function killBoard() {
  board?.destroy();
  board = null;
  boardKey = "";
}
function bg(key) {
  return (
    '<div class="backdrop" aria-hidden="true" style="background-image:url(' +
    artURL(key) +
    ')"></div><div class="shade"></div>'
  );
}
function brand() {
  return (
    '<span class="brand">' +
    icon("mark", 33) +
    "<span>IVA <b>GAMES</b></span></span>"
  );
}
function langs() {
  return (
    '<span class="langs" aria-label="Language">' +
    ["ru", "en"]
      .map((l) =>
        button(
          "lang-" + l,
          l.toUpperCase(),
          pref.lang === l ? "active" : "",
          'aria-pressed="' + (l === pref.lang) + '"',
        ),
      )
      .join("<i></i>") +
    "</span>"
  );
}
function topBar(home = false) {
  return (
    '<header class="topbar">' +
    brand() +
    '<div class="top-actions">' +
    (home
      ? langs()
      : '<span class="chapter-counter">' +
        tr("Глава", "Chapter") +
        " " +
        roman[run.chapter] +
        " / VIII</span>") +
    button(
      home ? "settings" : "pause",
      icon(home ? "settings" : "pause", 19),
      "icon-button",
      'aria-label="' +
        (home ? tr("Настройки", "Settings") : tr("Пауза", "Pause")) +
        '"',
    ) +
    "</div></header>"
  );
}
function cue(track) {
  if (presented !== track) {
    sound.scene(track);
    presented = track;
  }
}
function home() {
  killBoard();
  const live = run && !run.finished;
  root.className = "page home";
  root.innerHTML =
    bg("harbour") +
    topBar(true) +
    '<div class="cover"><div class="genre"><span class="rule"></span>' +
    tr("Шахматная хроника", "A chess chronicle") +
    "</div><h1>" +
    tr("Колокол<em>на двоих</em>", "A Bell<em>for Two</em>") +
    '</h1><p class="logline">' +
    tr(
      "Лида ударила в колокол. С другого берега ответили ложкой.",
      "Lida rang the bell. Across the water, someone answered with a spoon.",
    ) +
    '</p><div class="cover-actions">' +
    button(
      live ? "continue" : "new",
      icon(live ? "book" : "bell", 21) +
        "<span>" +
        (live ? tr("Продолжить", "Continue") : tr("Новая игра", "New game")) +
        "</span>" +
        icon("arrow", 20),
      "primary cover-play",
    ) +
    (live
      ? button("new", tr("Новая игра", "New game"), "link-button")
      : run?.finished
        ? button("archive", tr("Ваш эпилог", "Your epilogue"), "link-button")
        : button(
            "tutorial",
            icon("chess", 17) + tr("Обучение", "Tutorial"),
            "quiet-button",
          )) +
    "</div>" +
    (live
      ? '<p class="save-hint">' +
        tr("Глава", "Chapter") +
        " " +
        roman[run.chapter] +
        " · " +
        esc(chapterTitle()) +
        "</p>"
      : "") +
    '</div><footer class="cover-footer"><span>' +
    icon("book", 16) +
    tr("Восемь глав", "Eight chapters") +
    '</span><span class="footer-divider"></span><span>' +
    icon("chess", 16) +
    tr("Для одного игрока", "Single player") +
    "</span>" +
    button(
      "music",
      icon("note", 17) + tr("Музыка игры", "Soundtrack"),
      "sound-link",
    ) +
    "</footer>";
}
function start(practise = false) {
  recordTime();
  if (practise) {
    save();
    previousRun = run;
    practice = true;
  }
  run = {
    version: 1,
    chapter: 0,
    stage: practise ? "battle" : "intro",
    page: 0,
    route: null,
    ledger: null,
    ending: null,
    battle: practise ? createBattle(0) : null,
    elapsed: 0,
    checkpointElapsed: 0,
    finished: false,
  };
  screen = "game";
  modal = "";
  sound.pause(false);
  lastAction = null;
  mode = "move";
  inspected = "";
  tick = performance.now();
  save();
  render();
}
function menu() {
  recordTime();
  if (practice) {
    run = previousRun;
    practice = false;
    previousRun = null;
  } else if (finalArchive) {
    run = finalArchive;
    finalArchive = null;
  } else save();
  modal = "";
  screen = "home";
  sound.pause(false);
  cue("quiet");
  render();
}
function backToRun() {
  modal = "";
  screen = "game";
  tick = performance.now();
  mode = "move";
  inspected = "";
  sound.pause(false);
  render();
}
function pageArt() {
  return run.stage === "epilogue"
    ? "dawn"
    : run.chapter < 3
      ? "harbour"
      : run.chapter < 5
        ? "choice"
        : "tower";
}
function pages() {
  return campaignPages(run.chapter, run.stage, run.route, run.ending, run.ledger);
}
const readingStages = ["intro", "outro", "epilogue", "ledger-record"];
function narrationCaption() {
  if (!pref.voice) return tr("Читать вслух", "Read aloud");
  if (speechState === "ended") return tr("Прочитано", "Reading finished");
  if (speechState === "error")
    return tr("Звук недоступен", "Audio unavailable");
  return tr("Чтение вслух", "Reading aloud");
}
function syncNarration(page) {
  const url = page && pref.voice ? voiceURL(page, pref.lang) : null;
  const key = url
    ? [run.chapter, run.stage, run.ledger, run.route, run.ending, run.page, pref.lang].join(
        ".",
      )
    : "";
  if (key === speechKey) return;
  sound.stopNarration();
  speechKey = key;
  speechState = key ? "playing" : "off";
  if (!url) return;
  const control = root.querySelector("[data-act=voice]");
  if (control) control.lastElementChild.textContent = narrationCaption();
  sound.narrate(url, (success) => {
    if (speechKey !== key) return;
    speechState = success ? "ended" : "error";
    const current = root.querySelector("[data-act=voice]");
    if (current) {
      current.lastElementChild.textContent = narrationCaption();
      current.dataset.speech = speechState;
    }
  });
}
function story() {
  killBoard();
  const storyPages = pages(),
    page = storyPages[run.page] || storyPages[0];
  const speaker = page?.speaker || "narrator";
  const art = page?.art || pageArt(),
    last = run.page >= storyPages.length - 1,
    ep = run.stage === "epilogue";
  const cta =
    ep && last
      ? tr("К титрам", "Credits")
      : run.chapter === 0 && run.stage === "intro" && run.page === 0
        ? tr("Дать отбой", "Ring the all-clear")
        : last && run.stage === "intro"
          ? tr("Выйти на поле", "Enter the board")
          : last && run.stage === "outro" && run.chapter === 2
            ? tr("Открыть книжку", "Open the notebook")
          : last && run.stage === "outro" && run.chapter === 3
            ? tr("Выбрать переправу", "Choose a crossing")
            : tr("Дальше", "Continue");
  root.className = "page narrative";
  root.innerHTML =
    bg(art) +
    topBar() +
    '<section class="story-spread"><div class="scene-heading"><span class="eyebrow">' +
    (ep
      ? tr("Эпилог", "Epilogue")
      : tr("Глава", "Chapter") + " " + roman[run.chapter]) +
    "</span><h2>" +
    esc(ep ? tr("Через воду", "Across the water") : chapterTitle()) +
    '</h2></div><article class="story-card ' +
    (speaker === "narrator" ? "narrated" : "spoken") +
    '">' +
    (speaker === "narrator"
      ? ""
      : '<div class="portrait" style="background-image:url(' +
        artURL(speaker) +
        ')"></div>') +
    '<div class="story-text"><div class="speaker">' +
    (speaker === "narrator" ? icon("book", 18) : "") +
    esc(namesOf(speaker)) +
    (voiceURL(page, pref.lang)
      ? button(
          "voice",
          icon("sound", 15) + "<span>" + narrationCaption() + "</span>",
          "voice-toggle",
          'aria-pressed="' +
            Boolean(pref.voice) +
            '" title="' +
            tr("Озвучивать реплики", "Narrate passages") +
            '"',
        )
      : "") +
    '</div><p tabindex="-1" id="passage">' +
    esc(page?.[pref.lang] || "") +
    '</p><div class="story-controls"><div class="page-position">' +
    button(
      "previous",
      "‹",
      "pageback",
      'aria-label="' +
        tr("Предыдущая реплика", "Previous passage") +
        '" ' +
        (run.page === 0 ? "disabled" : ""),
    ) +
    "<span>" +
    String(run.page + 1).padStart(2, "0") +
    " <i>/</i> " +
    String(storyPages.length).padStart(2, "0") +
    "</span></div>" +
    button("next", cta + icon("arrow", 18), "primary") +
    "</div></div></article></section>";
  if (ep) cue("finale");
  else if (run.chapter === 0 && run.stage === "intro") cue("intro");
  else if (run.chapter === 3 && run.stage === "outro") cue("choice");
  else if (run.chapter === 7 && run.stage === "intro") cue("boss");
  else if (run.chapter === 7 && run.stage === "outro") cue("finale");
  else cue("quiet");
  syncNarration(page);
}
function beginBattle() {
  run.stage = "battle";
  run.page = 0;
  run.battle = createBattle(run.chapter, run.route || "cloth");
  run.checkpointElapsed = run.elapsed;
  mode = "move";
  lastAction = null;
  inspected = "";
  save();
  render();
}
function next() {
  recordTime();
  const n = pages().length;
  if (run.page + 1 < n) {
    if (run.chapter === 0 && run.stage === "intro" && run.page === 0)
      sound.fx("metal");
    else sound.fx("cloth");
    run.page++;
  } else if (run.stage === "intro") {
    beginBattle();
    return;
  } else if (run.stage === "epilogue") {
    run.stage = "credits";
    run.finished = true;
  } else if (run.chapter === 2 && run.stage === "outro") {
    run.stage = "ledger-choice";
    run.page = 0;
  } else if (run.chapter === 3) {
    run.stage = "choice";
    run.page = 0;
  } else if (run.chapter === 7) {
    run.stage = "epilogue";
    run.page = 0;
  } else {
    run.chapter++;
    run.stage = "intro";
    run.page = 0;
    run.battle = null;
  }
  save();
  render();
}
function choose() {
  killBoard();
  const notebook = run.stage === "ledger-choice";
  cue(notebook ? "quiet" : "choice");
  const options = notebook
    ? [
        ["ledger-count", "dora", tr("Пересчитать с Дорой", "Count with Dora"),
          tr("Узнать, кто уже на берегу", "Find out who has made it ashore")],
        ["ledger-depth", "ilya", tr("Сверить знак Ильи", "Check Ilya’s signal"),
          tr("Увидеть, как он показывает глубину", "See how he signals the depth")],
      ]
    : [
        ["route-cloth", "dora", tr("Доре", "Dora"),
          tr("Полотно прачки · ход по диагонали", "Laundry sheet · diagonal crossing")],
        ["route-pole", "ilya", tr("Илье", "Ilya"),
          tr("Шест лодочника · прыжок коня", "Boat hook · knight’s leap")],
      ];
  root.className = "page choice";
  root.innerHTML =
    bg(notebook ? "ferry" : "choice") +
    topBar() +
    '<div class="choice-sheet"><span class="eyebrow">' +
    (notebook ? tr("Книжка обходчика", "The rounds book") : tr("У переправы", "At the crossing")) +
    "</span><h2>" +
    (notebook ? tr("Что записать?", "What will you write down?") : tr("Кому отдать язык?", "Who takes the clapper?")) +
    "</h2><p>" +
    (notebook ? tr("Сухой клочок величиной со спичечный коробок. Лида берёт карандаш.",
      "A patch the size of a matchbox is still dry. Lida picks up the pencil.") : tr(
      "Бронза пойдёт на противовес. На башне останется пустой колокол.",
      "The bronze will serve as a counterweight. The bell in the tower will hang empty.",
    )) +
    '</p><div class="choice-options">' +
    options
      .map(([action, portrait, title, caption]) =>
        button(
          action,
          '<img alt="" src="' +
            artURL(portrait) +
            '"><span><strong>' +
            title +
            "</strong><small>" +
            caption +
            "</small></span>" +
            icon("arrow", 19),
          "route-card",
        ),
      )
      .join("") +
    "</div></div>";
}
const actionIcon = {
  move: "move",
  ring: "bell",
  pass: "thread",
  wait: "clock",
  strike: "hit",
};
function boardMarkup() {
  return (
    topBar() +
    '<div class="battle-spread"><section class="field"><div class="field-header"><span class="eyebrow">' +
    tr("Шахматное поле", "Tactical board") +
    '</span><span id="turn"></span></div><div id="board"></div><div class="legend"><span><i class="leg-move"></i>' +
    tr("Доступно", "Available") +
    '</span><span><i class="leg-hit"></i>' +
    tr("Угроза", "Threat") +
    '</span><span><i class="leg-lamp"></i>' +
    tr("Фонарь", "Lamp") +
    '</span></div></section><aside class="orders" aria-live="polite"></aside></div>'
  );
}
function battle() {
  const s = run.battle,
    key = String(run.chapter) + "-" + pref.lang;
  const was = board && boardKey === key;
  if (!was) {
    killBoard();
    root.className = "page tactical";
    root.innerHTML = boardMarkup();
    board = mountBoard(root.querySelector("#board"), cell);
    boardKey = key;
  }
  const actions = legalActions(s),
    lines = s.status === "playing" ? intents(s) : [];
  if (!actions.some((a) => a.kind === mode) && s.status === "playing")
    mode = "move";
  const firstAppearance = { 1: "rook", 2: "bishop", 5: "knight", 7: "boss" };
  const threat =
    lines.find((t) => t.id === inspected) ||
    (s.turn === 1 && lines.find((t) => t.kind === firstAppearance[s.index])) ||
    lines.find((t) => t.in === 1 && !t.stunned) ||
    lines[0];
  const foe = threat && ENEMY_INFO[threat.kind];
  const enemy = threat && s.enemies.find((item) => item.id === threat.id);
  board.update({
    state: s,
    actions,
    intents: lines,
    reveal:
      inspected || (s.turn === 1 && firstAppearance[s.index])
        ? enemy?.pos
        : null,
    mode,
    lang: pref.lang,
    lastAction,
  });
  root.querySelector("#turn").textContent = tr("Ход ", "Turn ") + s.turn;
  const originLabel =
    enemy && threat.kind === "boss" && s.phase === 2
      ? square(enemy.pos, s.size) +
        tr(" · эхо из ", " · echo from ") +
        square(threat.from, s.size)
      : threat
        ? square(threat.from, s.size)
        : "";
  const order = root.querySelector(".orders");
  const controlKinds = ["move", "ring", "pass", "strike", "wait"].filter(
    (k) => k === "move" || (k === "ring" && s.enemies.length > 0) || actions.some((a) => a.kind === k),
  );
  const tabs =
    lines.length > 1
      ? '<div class="threat-tabs" role="group" aria-label="' +
        tr("Угрозы", "Threats") +
        '">' +
        lines
          .map((t) =>
            button(
              "inspect-" + t.id,
              esc(loc(ENEMY_INFO[t.kind].name)),
              t.id === threat?.id ? "selected" : "",
              "aria-pressed=" + (t.id === threat?.id),
            ),
          )
          .join("") +
        "</div>"
      : "";
  const enemyNote =
    s.status === "playing" && threat && foe
      ? '<div class="forecast"><div>' +
        icon("snow", 17) +
        "<strong>" +
        esc(loc(foe.name)) +
        " · " +
        originLabel +
        "</strong><span>" +
        (threat.stunned
          ? tr("пауза", "stopped")
          : tr(
              "через " + threat.in + " х.",
              "in " + threat.in + (threat.in === 1 ? " move" : " moves"),
            )) +
        "</span></div><p>" +
        esc(loc(foe.rule)) +
        "</p>" +
        tabs +
        "</div>"
      : "";
  let controls;
  if (s.status === "won")
    controls =
      '<div class="result-mark">' +
      icon("flag") +
      tr("Переправа пройдена", "Crossing secured") +
      "</div>" +
      button(
        "finish-board",
        (practice
          ? previousRun
            ? previousRun.finished ? tr("Вернуться в меню", "Back to menu") : tr("Вернуться к истории", "Resume story")
            : tr("Продолжить историю Лиды", "Continue Lida’s story")
          : tr("Продолжить", "Continue")) + icon("arrow", 18),
        "primary",
      );
  else if (s.status === "lost")
    controls =
      '<div class="result-mark loss">' +
      icon("hit") +
      tr("Сигнал потерян", "Signal lost") +
      "</div>" +
      button(
        "retry",
        icon("rewind", 18) + tr("Повторить встречу", "Retry encounter"),
        "primary",
      );
  else
    controls =
      '<div class="action-list" role="group" aria-label="' +
      tr("Приказы", "Actions") +
      '">' +
      controlKinds
        .map((k) =>
          button(
            "mode-" + k,
            icon(actionIcon[k], 16) + esc(loc(ACTION_NAMES[k])),
            mode === k ? "action active" : "action",
            'aria-pressed="' + (mode === k) + '"' +
              (k === "ring" && !actions.some((a) => a.kind === "ring")
                ? ' disabled title="' + tr("Нужна прямая без преград до действующего механизма", "Find a clear rank or file to a working mechanism") + '"'
                : ""),
          ),
        )
        .join("") +
      "</div>";
  const lvl = LEVELS[s.index];
  const max = s.maxHp || 3;
  order.innerHTML =
    '<div class="order-header"><div class="battle-title"><span class="eyebrow">' +
    tr("Глава", "Chapter") +
    " " +
    roman[s.index] +
    "</span><h2>" +
    esc(chapterTitle()) +
    '</h2></div><div class="vitals"><span>' +
    icon("lamp", 16) +
    tr("Тепло", "Warmth") +
    '</span><b aria-label="' +
    s.hp +
    "/" +
    max +
    '">' +
    Array.from(
      { length: max },
      (_, i) => '<i class="' + (i < s.hp ? "filled" : "") + '"></i>',
    ).join("") +
    "</b>" +
    (s.index === 7
      ? "<em>" + tr("Фаза", "Phase") + " " + s.phase + "</em>"
      : "") +
    '</div></div><div class="objective"><span class="eyebrow">' +
    tr("Задача", "Objective") +
    "</span><p>" +
    esc(s.status === "playing" ? describe(s, pref.lang) : loc(lvl.goal)) +
    "</p></div>" +
    controls +
    '<details class="orders-brief" ' +
    (s.turn <= 1 ? "open" : "") +
    "><summary>" +
    tr("Как пройти", "Field notes") +
    "</summary><p>" +
    esc(loc(lvl.brief)) +
    "</p></details>" +
    enemyNote +
    '<div class="reaction" role="status">' +
    esc(loc(s.message)) +
    "</div>";
  if (!saveOk)
    order.insertAdjacentHTML(
      "beforeend",
      "<small>" +
        tr(
          "Сохранение недоступно в этом браузере.",
          "Saving is unavailable in this browser.",
        ) +
        "</small>",
    );
  if (s.index === 7) cue(s.phase > 1 ? "boss2" : "boss");
  else if (s.index === 0) cue("intro");
  else if (s.index === 4) cue("choice");
  else cue("water");
}
function square([x, y], size) {
  return String.fromCharCode(65 + x) + (size - y);
}
function cell(x, y) {
  if (
    modal ||
    screen !== "game" ||
    run.stage !== "battle" ||
    performance.now() < actionUntil
  )
    return;
  const s = run.battle;
  if (s.status !== "playing") return;
  const matching = legalActions(s).find(
    (a) => a.kind === mode && a.to[0] === x && a.to[1] === y,
  );
  if (matching) {
    act(matching);
    return;
  }
  const found = s.enemies.find((f) => f.pos[0] === x && f.pos[1] === y);
  if (found) {
    inspected = found.id;
    battle();
  }
}
function act(action) {
  const s = run.battle,
    nextState = applyAction(s, action);
  if (nextState === s) return;
  recordTime();
  const freshLamp =
    nextState.signals.filter((a) => a.lit).length >
    s.signals.filter((a) => a.lit).length;
  sound.fx(
    {
      move: "step",
      ring: "metal",
      pass: run.route === "pole" ? "wood" : "cloth",
      strike: "hit",
      wait: "command",
    }[action.kind],
  );
  if (nextState.hp < s.hp) sound.fx("hit");
  else if (freshLamp) sound.fx("signal");
  run.battle = nextState;
  lastAction = action;
  mode = "move";
  inspected = "";
  actionUntil = performance.now() + 240;
  save();
  battle();
}
function credits() {
  killBoard();
  cue("finale");
  root.className = "page credits";
  root.innerHTML =
    bg("dawn") +
    topBar() +
    '<div class="credit-sheet"><span class="eyebrow">' +
    tr("Конец хроники", "The end of the chronicle") +
    "</span><h1>" +
    tr("Колокол<em>на двоих</em>", "A Bell<em>for Two</em>") +
    "</h1><p>" +
    (run.route === "pole"
      ? tr(
          "У переправы с Лидой остался Илья.",
          "At the crossing, Ilya stayed with Lida.",
        )
      : tr(
          "У переправы с Лидой осталась Дора.",
          "At the crossing, Dora stayed with Lida.",
        )) +
    '</p><div class="credit-line">' +
    tr(
      "Сценарий, постановка, музыка и графика",
      "Story, direction, music and art",
    ) +
    "<strong>Iva Games · Codex</strong><small>" +
    tr(
      "Чтение вслух · Denis, Alba и Joe (Piper). Корпус Alba — Кассия Валентини-Ботиньяо и Дзюнъити Ямагиси, CC BY 4.0.",
      "Read-aloud voices · Denis, Alba and Joe (Piper). Alba corpus by Cassia Valentini-Botinhao and Junichi Yamagishi, CC BY 4.0.",
    ) +
    '</small></div><div class="credit-replay"><strong>' +
    tr("Ещё одна попытка у башни", "One more attempt at the tower") +
    "</strong><small>" +
    tr("Ваш первый финал сохранится.", "Your original ending will be kept.") +
    "</small><div>" +
    button("replay-cloth", tr("С Дорой", "With Dora"), "secondary") +
    button("replay-pole", tr("С Ильёй", "With Ilya"), "secondary") +
    '</div></div><div class="credit-options">' +
    button(
      "home",
      tr("В главное меню", "Main menu") + icon("arrow", 18),
      "primary",
    ) +
    button(
      "music",
      icon("note", 16) + tr("Саундтрек", "Soundtrack"),
      "quiet-button",
    ) +
    "</div></div>";
}
function render() {
  if (screen !== "game" || !readingStages.includes(run?.stage))
    syncNarration(null);
  document.documentElement.lang = pref.lang;
  document.title = tr("Колокол на двоих", "A Bell for Two") + " · Iva Games";
  if (screen === "home") home();
  else if (run.stage === "battle") battle();
  else if (run.stage === "choice" || run.stage === "ledger-choice") choose();
  else if (run.stage === "credits") credits();
  else story();
  showModal();
}
const tracks = [
  ["intro", "Последнее окно", "The Last Window"],
  ["choice", "Вес имени", "The Weight of a Name"],
  ["boss", "Подо льдом", "Under the Ice"],
  ["finale", "Другой берег", "The Other Shore"],
];
function openModal(id) {
  recordTime();
  if (!modal) dialogReturn = document.activeElement?.dataset.act || "";
  modal = id;
  sound.pause(true);
  save();
  showModal();
}
function closeModal() {
  const restore = dialogReturn;
  overlay.querySelectorAll("audio").forEach((a) => a.pause());
  modal = "";
  dialogReturn = "";
  tick = performance.now();
  sound.pause(false);
  showModal();
  if (restore)
    root
      .querySelector('[data-act="' + restore + '"]')
      ?.focus({ preventScroll: true });
}
function showModal() {
  overlay.replaceChildren();
  root.inert = Boolean(modal);
  if (!modal) return;
  const title =
    modal === "settings"
      ? tr("Настройки", "Settings")
      : modal === "overwrite"
        ? tr("Начать заново?", "Start again?")
        : modal === "music"
          ? tr("Музыка игры", "Soundtrack")
          : tr("Пауза", "Paused");
  let content = "";
  if (modal === "pause")
    content =
      "<p>" +
      tr("Глава", "Chapter") +
      " " +
      roman[run.chapter] +
      " · " +
      esc(chapterTitle()) +
      '</p><div class="stack">' +
      button(
        "close",
        icon("play", 17) + tr("Продолжить", "Resume"),
        "primary",
      ) +
      button(
        "settings",
        icon("settings", 17) + tr("Настройки", "Settings"),
        "secondary",
      ) +
      (!practice && !finalArchive
        ? button(
            "tutorial",
            icon("chess", 17) + tr("Обучение", "Tutorial"),
            "secondary",
          )
        : "") +
      button(
        "home",
        icon("book", 17) + tr("В главное меню", "Main menu"),
        "secondary",
      ) +
      "</div>";
  if (modal === "overwrite")
    content =
      "<p>" +
      tr(
        "У вас есть незаконченная игра. Новая история заменит это сохранение.",
        "You have an unfinished game. Starting a new story will replace this save.",
      ) +
      '</p><div class="stack">' +
      button(
        "close",
        tr("Сохранить нынешнюю игру", "Keep current game"),
        "primary",
      ) +
      button(
        "overwrite-yes",
        tr("Заменить и начать", "Replace and start"),
        "secondary",
      ) +
      "</div>";
  if (modal === "settings") {
    const slider = (id, ru, en) =>
      '<label class="volume"><span>' +
      tr(ru, en) +
      "<output>" +
      Math.round(pref[id] * 100) +
      '%</output></span><input type="range" min="0" max="100" step="1" value="' +
      Math.round(pref[id] * 100) +
      '" data-vol="' +
      id +
      '"></label>';
    content =
      '<div class="setting-row"><span>' +
      tr("Язык", "Language") +
      "</span>" +
      langs() +
      "</div>" +
      '<div class="setting-row"><span>' + tr("Чтение вслух", "Read aloud") + "</span>" +
      button("voice", pref.voice ? tr("Включено", "On") : tr("Выключено", "Off"),
        "quiet-button", 'aria-pressed="' + Boolean(pref.voice) + '"') + "</div>" +
      slider("music", "Музыка", "Music") +
      slider("fx", "Звуки", "Effects") +
      button(
        "sample",
        icon("sound", 18) + tr("Проверить звук", "Test sound"),
        "quiet-button",
      ) +
      '<div class="modal-foot">' +
      button(
        screen === "game" ? "pause" : "close",
        tr("Готово", "Done"),
        "primary",
      ) +
      "</div>";
  }
  if (modal === "music")
    content =
      "<p>" +
      tr(
        "Четыре пьесы для Лиды и двух берегов.",
        "Four pieces for Lida and the two shores.",
      ) +
      '</p><div class="album">' +
      tracks
        .map(
          ([id, ru, en], i) =>
            "<label><span><i>0" +
            (i + 1) +
            "</i>" +
            esc(tr(ru, en)) +
            '</span><audio controls preload="none" src="' +
            asset("audio/" + id + ".mp3") +
            '"></audio></label>',
        )
        .join("") +
      "</div>";
  overlay.innerHTML =
    '<div class="scrim"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="dialog-head"><h2 id="modal-title">' +
    title +
    "</h2>" +
    button(
      "close",
      icon("close", 18),
      "icon-button",
      'aria-label="' + tr("Закрыть", "Close") + '"',
    ) +
    "</div>" +
    content +
    "</section></div>";
  overlay.querySelector("button")?.focus({ preventScroll: true });
  overlay.querySelectorAll("audio").forEach((a) =>
    a.addEventListener("play", () =>
      overlay.querySelectorAll("audio").forEach((b) => {
        if (a !== b) b.pause();
      }),
    ),
  );
}
function handler(action) {
  if (action === "voice") {
    pref.voice = !pref.voice;
    prefs();
    render();
    return;
  }
  if (action.startsWith("lang-")) {
    pref.lang = action.slice(-2);
    prefs();
    render();
    return;
  }
  if (action.startsWith("inspect-")) {
    inspected = action.slice(8);
    battle();
    return;
  }
  if (action.startsWith("mode-")) {
    const kind = action.slice(5);
    if (kind === "wait") {
      const wait = legalActions(run.battle).find((a) => a.kind === "wait");
      if (wait && performance.now() >= actionUntil) act(wait);
    } else {
      mode = kind;
      sound.fx("command");
      battle();
    }
    return;
  }
  if (action.startsWith("route-")) {
    recordTime();
    run.route = action.slice(6);
    sound.fx(run.route === "pole" ? "wood" : "cloth");
    run.chapter++;
    run.page = 0;
    run.stage = "intro";
    run.battle = null;
    save();
    render();
    return;
  }
  if (action === "ledger-count" || action === "ledger-depth") {
    recordTime();
    run.ledger = action === "ledger-count" ? "count" : "depth";
    run.stage = "ledger-record";
    run.page = 0;
    sound.fx("wood");
    save();
    render();
    return;
  }
  switch (action) {
    case "new":
      if (run && !run.finished) openModal("overwrite");
      else start();
      break;
    case "overwrite-yes":
      closeModal();
      start();
      break;
    case "replay-cloth":
    case "replay-pole":
      if (run?.stage !== "credits" || !run.finished) break;
      finalArchive ??= run;
      run = {
        ...finalArchive, route: action === "replay-pole" ? "pole" : "cloth",
        chapter: 7, finished: false, ending: null, elapsed: 0,
      };
      tick = performance.now();
      beginBattle();
      break;
    case "tutorial":
      start(true);
      break;
    case "continue":
      backToRun();
      break;
    case "archive":
      run.stage = "epilogue";
      run.page = 0;
      backToRun();
      break;
    case "next":
      next();
      break;
    case "previous":
      recordTime();
      run.page = Math.max(0, run.page - 1);
      save();
      render();
      break;
    case "finish-board":
      if (practice && previousRun) {
        if (previousRun.finished) menu();
        else {
          run = previousRun;
          previousRun = null;
          practice = false;
          backToRun();
        }
        break;
      }
      // The practice crossing is the real first board. Carry that win into
      // the story only on the explicit continue action, never on a menu exit.
      practice = false;
      recordTime();
      if (run.battle.ending) run.ending = run.battle.ending;
      run.stage = "outro";
      run.page = 0;
      save();
      render();
      break;
    case "retry":
      run.elapsed = run.checkpointElapsed;
      tick = performance.now();
      sound.fx("wood");
      killBoard();
      beginBattle();
      break;
    case "home":
      menu();
      break;
    case "music":
    case "settings":
    case "pause":
      openModal(action);
      break;
    case "sample":
      sound.sample();
      break;
    case "close":
      closeModal();
      break;
  }
}
document.addEventListener("click", (event) => {
  const b = event.target.closest("button[data-act]");
  if (!b || b.disabled) return;
  sound.unlock();
  handler(b.dataset.act);
});
overlay.addEventListener("input", (event) => {
  const key = event.target.dataset.vol;
  if (!key) return;
  pref[key] = Number(event.target.value) / 100;
  event.target.parentNode.querySelector("output").value =
    event.target.value + "%";
  prefs();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Tab" && modal) {
    const items = [
        ...overlay.querySelectorAll("button:not(:disabled),input,audio"),
      ],
      idx = items.indexOf(document.activeElement);
    if (event.shiftKey && idx === 0) {
      event.preventDefault();
      items.at(-1)?.focus();
    } else if (!event.shiftKey && idx === items.length - 1) {
      event.preventDefault();
      items[0]?.focus();
    }
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    if (modal) closeModal();
    else if (screen === "game") openModal("pause");
  }
  if (
    (event.key === "ArrowRight" || event.key === " ") &&
    !event.repeat &&
    !modal &&
    screen === "game" &&
    readingStages.includes(run.stage) &&
    event.target.tagName !== "BUTTON"
  ) {
    event.preventDefault();
    sound.unlock();
    next();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (screen === "game" && !modal) openModal("pause");
    tick = performance.now();
  } else tick = performance.now();
});
addEventListener("pagehide", () => {
  recordTime();
  save();
});
const fontStyle = document.createElement("style");
fontStyle.textContent = [
  ["Chronicle", "display", "normal"],
  ["Chronicle", "display-italic", "italic"],
  ["Harbour Sans", "sans", "normal"],
]
  .map(
    ([family, file, style]) =>
      '@font-face{font-family:"' +
      family +
      '";font-style:' +
      style +
      ';font-weight:300 800;font-display:swap;src:url("' +
      asset("ui/" + file + ".woff") +
      '") format("woff")}',
  )
  .join("");
document.head.append(fontStyle);
prefs();
render();
