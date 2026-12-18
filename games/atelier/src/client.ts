import { portraits } from './portraits'
import { Deadline, Journal, Sound, line, listen, press } from './runtime'
import type { Core, Line, Locale, Options, Shot, Transition } from './runtime'

type LessonView<V> = { board: V; phase: 'playing' | 'passed' | 'retry' | 'finished'; revision: number; stage: number }
type Timed = { key: string; ms: number }
type Scene<V, E> = {
  available: boolean
  duration: (shot: Shot<V, E>) => number
  draw: (view: V, shot: Shot<V, E> | null, elapsed: number, seconds: number, sound: Sound) => void
  dispose: () => void
}
type Info = { score: string; goal: Line; hint: Line; finished?: boolean; continue?: boolean }
type Context<V> = {
  readonly view: V; readonly lesson: LessonView<V> | null; readonly mode: string; readonly canSubmit: boolean; readonly canAct: boolean
  t: (label: Line) => string
  send: (command: unknown) => void
  button: (parent: HTMLElement, label: Line, action: () => void, style?: string) => HTMLButtonElement
  held: (button: HTMLButtonElement, begin: () => void, end: () => void) => void
  group: (style: string) => HTMLElement
  bind:(el:HTMLButtonElement,label:Line,...codes:string[])=>void
  keys: (handler: (key: string, down: boolean, repeat: boolean) => boolean) => void
  cancel: (handler: () => void) => void
}
type Config<S, V, E, L> = {
  id: string; title: Line; place: Line
  showClock?: boolean
  modes: readonly (readonly [string, Line])[]
  core: Core<S, V, E>
  startLesson: () => L; lessonView: (state: L) => LessonView<V>
  stepLesson: (state: L, raw: unknown) => Transition<L, E>
  scene: (host: HTMLElement) => Scene<V, E>
  info: (view: V, lesson: LessonView<V> | null, mode: string, t: (text: Line) => string) => Info
  describe: (shot: Shot<V, E>, t: (text: Line) => string) => string
  controls: (ctx: Context<V>) => () => void
  clock: (view: V) => Timed | null
  tick: (view: V, mode: string) => unknown
  auto?: (view: V, mode: string, elapsed: number) => unknown
}
function read(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
function save(key: string, data: string): boolean {
  try { localStorage.setItem(key, data); return true } catch { return false }
}
const add = <K extends keyof HTMLElementTagNameMap>(p: HTMLElement, tag: K, cls = '') => {
  const element = document.createElement(tag)
  element.className = cls
  p.append(element)
  return element
}

export function play<S, V extends { revision: number }, E, L>(root: HTMLElement, options: Options | undefined, config: Config<S, V, E, L>) {
  const scope = new AbortController()
  const { signal } = scope
  const key = 'iva.match.' + config.id
  const modeIds = config.modes.map(([id]) => id)
  let disk = read(key)
  const net=options?.network
  let waiting=false,offline=false
  let ballot=net?.ballot()
  let deadline=net?.initial.remaining==null?null:performance.now()+net.initial.remaining
  const stored = net?null:Journal.restore(config.core, modeIds, disk)
  let journal = stored?.journal ?? null
  let savedTime = stored?.remaining ?? null
  let lesson = !net && !journal && read(key + '.learned') !== '1' ? config.startLesson() : null
  let lessonView = lesson === null ? null : config.lessonView(lesson)
  let view:V = net ? net.initial.board as V : lessonView?.board ?? (journal ? config.core.view(journal.state) : config.core.view(config.core.init(0, modeIds[0])))
  let locale: Locale = options?.locale ?? (read('iva.locale') === 'en' ? 'en' : 'ru')
  let reduced = read('iva.motion') === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : read('iva.motion') === 'less'
  const sound = new Sound(read('iva.sound') !== 'off')
  const t = (label: Line) => label[locale === 'ru' ? 0 : 1]
  const clock = new Deadline()
  const labels = new Map<HTMLElement, Line>()
  const keys: ((key: string, down: boolean, repeat: boolean) => boolean)[] = []
  const cancels: (() => void)[] = []
  let panel: 'menu' | 'pause' | 'replace' | null = lesson || net ? null : 'menu'
  let replacement: string | null = null
  let suspended = document.hidden
  let disposed = false
  let failedSave = false
  let frame = 0
  let shot: Shot<V, E> | null = null
  let start = 0
  let duration = 0
  let activeSince = performance.now()
  let feedback: Shot<V, E> | null = null
  let rejected = false
  let dirty = true

  const app = add(root, 'section', 'iva ' + config.id)
  const header = add(app, 'header', 'iva-header')
  const identity = add(header, 'div', 'iva-identity')
  const place = add(identity, 'small', 'iva-place')
  const title = add(identity, 'h1')
  labels.set(place, config.place); labels.set(title, config.title)
  const bar = add(header, 'div', 'iva-tools')
  const stageHost = add(app, 'div', 'iva-stage')
  const scene = config.scene(stageHost)
  const unavailable = add(stageHost, 'p', 'iva-unavailable')
  labels.set(unavailable, line('Поле не загрузилось. Открой игру в браузере с WebGL.', 'The board couldn’t load. Try a browser with WebGL.'))
  unavailable.hidden = scene.available
  const status = add(app, 'div', 'iva-status')
  const score = add(status, 'strong', 'iva-score')
  const timer = add(status, 'output', 'iva-timer')
  const footer = add(app, 'footer', 'iva-console')
  const copy = add(footer, 'div', 'iva-copy')
  const lead = add(copy,'div','iva-lead')
  const icon=add(lead,'img')
  icon.src=portraits[['moon-heist','dragon-by-the-yard','catapult-cats'].indexOf(config.id)]
  icon.alt=''
  const caption=add(lead,'span')
  const goal = add(copy, 'strong', 'iva-goal')
  const hint = add(copy, 'p', 'iva-hint')
  const notice = add(copy, 'p', 'iva-feedback')
  notice.setAttribute('role', 'status')
  const controlsHost = add(footer, 'div', 'iva-controls')
  const lessonActions = add(footer, 'div', 'iva-actions')
  const overlay = add(app, 'div', 'iva-overlay')
  const board = add(overlay, 'div', 'iva-menu')
  board.setAttribute('role','dialog')
  board.setAttribute('aria-modal','true')
  const mascot=add(board,'img','iva-mascot')
  mascot.src=icon.src
  mascot.alt=''
  const heading = add(board, 'h2')
  const menuText = add(board, 'p')
  const modeList = add(board, 'div', 'iva-mode-list')
  const menuActions = add(board, 'div', 'iva-actions')

  function button(parent: HTMLElement, label: Line, action: () => void, style = '') {
    const element = add(parent, 'button', style)
    element.type = 'button'
    labels.set(element, label)
    const perform = () => {
      if (element.disabled || element.hidden) return
      if(parent===bar)tools(false)
      sound.unlock()
      action()
    }
    if (parent === header || parent === bar || parent === menuActions || parent === lessonActions || parent === status || parent === modeList) {
      // A synthesized touch click can land on a new button after the board changes.
      let down = false
      element.addEventListener('pointerdown', () => { down = true }, {signal})
      element.addEventListener('pointercancel', () => { down = false }, {signal})
      element.addEventListener('click', e => {
        if (down || e.detail === 0) perform()
        down = false
      }, { signal })
      cancels.push(()=>{down=false})
    } else press(element, signal, perform, cancel => cancels.push(cancel))
    return element
  }
  function held(element: HTMLButtonElement, begin: () => void, end: () => void) {
    element.addEventListener('pointerdown', event => {
      if (event.button === 0 && !element.disabled && active()) begin()
    }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      element.addEventListener(type, end, { signal })
    }
    cancels.push(end)
  }
  const active = () => !disposed && !panel && !suspended
  const busy = () => shot !== null && performance.now() - start < duration
  const mode = () => net?'online':journal?.mode ?? modeIds[0]
  const info = () => config.info(view, lessonView, mode(), t)

  function syncClock(remaining: number | null = null) {
    const spec = lessonView ? null : config.clock(view)
    clock.sync(spec?.key ?? null, spec?.ms ?? 0, performance.now(), remaining)
    if (!active()) clock.pause(performance.now())
  }
  function persist() {
    if (!journal || lessonView) return
    const encoded = journal.encode(clock.remaining(performance.now()))
    if (read(key) !== disk) { failedSave = true; return }
    if (encoded === disk) return
    failedSave = !save(key, encoded)
    if (!failedSave) disk = encoded
  }
  function useView(next: V) {
    view = next; shot = null; feedback = null; rejected = false
    activeSince = performance.now()
    clock.sync(null, 0, activeSince)
    syncClock(savedTime)
    savedTime = null
  }
  function open(which: typeof panel) {
    tools(false)
    panel = which
    cancels.forEach(cancel => cancel())
    if (which) { clock.pause(performance.now()); persist() }
    else { clock.resume(performance.now()); activeSince = performance.now() }
    update()
    if(which){
      overlay.scrollTop=0
      const first=which==='replace'?back:!resume.hidden?resume:modeList.querySelector?.('button')
      first?.focus({preventScroll:true})
    }
  }
  function replace(id: string) {
    disk = read(key)
    journal = new Journal(config.core, Date.now() >>> 0, id)
    lesson = null; lessonView = null
    save(key + '.learned', '1')
    useView(config.core.view(journal.state))
    open(null)
    persist(); update()
  }
  function requestNew(id: string) {
    if (read(key) !== disk || journal && !config.info(config.core.view(journal.state), null, mode(), t).finished) {
      replacement = id
      open('replace')
    } else replace(id)
  }
  function goMenu() {
    if (lessonView) {
      lesson = null; lessonView = null
      save(key + '.learned', '1')
      useView(config.core.view(journal ? journal.state : config.core.init(0, modeIds[0])))
    }
    open('menu')
  }
  function goLesson() {
    if (!lessonView) { clock.pause(performance.now()); persist(); savedTime = clock.left }
    lesson = config.startLesson()
    lessonView = config.lessonView(lesson)
    const remaining = savedTime
    useView(lessonView.board)
    savedTime = remaining
    open(null)
  }
  function send(command: unknown) {
    if (!command || !active()) return
    if(net){
      if(!waiting)void synchronize(command)
      return
    }
    if(busy())return
    let next: Shot<V, E> | null = null
    if (lesson !== null) {
      const before = view
      const change = config.stepLesson(lesson, command)
      if (change.status === 'applied') {
        lesson = change.state
        lessonView = config.lessonView(lesson)
        next = { before, after: lessonView.board, events: change.events }
      }
    } else if (journal) next = journal.apply(command)
    if (!next) { rejected = true; update(); return }
    view = next.after
    const now = performance.now()
    start = now
    const natural = scene.duration(next)
    duration = reduced ? 0 : natural
    shot = natural > 0 ? next : null
    if (!next.events.length || !config.describe(next, t)) feedback = null
    else if (config.describe(next, t)) feedback = next
    rejected = false
    activeSince = now
    syncClock()
    persist()
    update()
  }

  async function synchronize(command?:unknown){
    if(!net||disposed)return
    if(command){waiting=true;update()}
    try{
      const snap=await net.fetchBoard(command,view.revision)
      if(disposed||snap.board.revision<view.revision)return
      deadline=snap.remaining===null?null:performance.now()+snap.remaining
      const changed=snap.board.revision!==view.revision
      const repaint=offline||changed||ballot!==net.ballot()
      offline=false
      ballot=net.ballot()
      if(changed){
        const next={before:view,after:snap.board as V,events:snap.events as E[]}
        start=performance.now()
        duration=reduced||snap.board.revision!==view.revision+1?0:scene.duration(next)
        shot=duration?next:null
        view=next.after
        feedback=next
        rejected=false
      }
      if(repaint)update()
    }catch{
      if(command)rejected=true
      else offline=true
      if(!disposed)update()
    }finally{
      if(command){waiting=false;if(!disposed)update()}
    }
  }
  async function poll(){
    if(!net||disposed)return
    if(!suspended && !waiting)await synchronize()
    if(!disposed)pollTimer=window.setTimeout(poll,suspended?1500:config.id==='moon-heist'?340:520)
  }
  let pollTimer=0

  const langButton = button(bar, line('EN', 'RU'), () => {
    locale = locale === 'ru' ? 'en' : 'ru'
    save('iva.locale', locale); update()
  })
  const soundButton = button(bar, line('Звук', 'Sound'), () => {
    sound.mute(!sound.enabled); sound.unlock()
    save('iva.sound', sound.enabled ? 'on' : 'off'); update()
  })
  const motionButton = button(bar, line('Движение', 'Motion'), () => {
    reduced = !reduced
    if (reduced) duration = 0
    save('iva.motion', reduced ? 'less' : 'full'); update()
  })
  langButton.className='iva-lang'
  soundButton.className='iva-sound'
  motionButton.className='iva-motion'
  const pause = button(header, line('Пауза', 'Pause'), () => { if (active()) open('pause') })
  pause.className='iva-pause'
  const toggle=button(header,line('Настройки','Settings'),()=>tools(!expanded),'iva-toggle')
  let expanded=false
  function tools(value:boolean){
    expanded=value
    toggle.setAttribute('aria-expanded',String(value))
    header.setAttribute('data-expanded',value?'yes':'no')
  }
  tools(false)
  document.addEventListener('pointerdown',e=>{
    if(expanded&&!e.composedPath().includes(header))tools(false)
  },{signal,capture:true})
  function leaveGame() {
    if (options?.onExit) { exit(); options.onExit() } else goMenu()
  }
  const leave=button(header, line('Выход', 'Exit'), leaveGame)

  leave.className='iva-leave'
  const readout = add(status,'span','iva-seat')
  readout.hidden=!net
  const bindings=new Map<string,HTMLButtonElement>()
  const legends=new Map<HTMLButtonElement,Line>()
  const releases=new Map<HTMLButtonElement,number>()
  const depressed=new Set<string>()
  function bind(el:HTMLButtonElement,label:Line,...codes:string[]){
    for(const code of codes)bindings.set(code,el)
    el.setAttribute('aria-keyshortcuts',codes.map(c=>c.replace('Key','').replace('Digit','')).join(' '))
    legends.set(el,label)
  }
  function keyLight(code:string,down:boolean){
    const el=bindings.get(code)
    if(!el)return
    clearTimeout(releases.get(el))
    if(down){depressed.add(code);el.dataset.pressed='yes'}
    else{
      depressed.delete(code)
      if(![...depressed].some(k=>bindings.get(k)===el))
        releases.set(el,window.setTimeout(()=>{if(el.dataset)delete el.dataset.pressed},145))
    }
  }
  cancels.push(()=>{
    releases.forEach((n,el)=>{clearTimeout(n);if(el.dataset)delete el.dataset.pressed});releases.clear();depressed.clear()
    legends.forEach((_,el)=>{if(el.dataset)delete el.dataset.pressed})
  })
  bind(pause,line('Esc','Esc'),'Escape')
  const drawControls = config.controls({
    get view() { return view }, get lesson() { return lessonView }, get mode() { return mode() },
    get canSubmit() { return !waiting && !offline && active() },
    get canAct() { return !waiting && !offline && active() && !busy() && (lessonView ? lessonView.phase === 'playing' : !info().finished && !info().continue) },
    t, send, button, held, bind, group: style => add(controlsHost, 'div', style),
    keys: handler => { keys.push(handler) }, cancel: handler => { cancels.push(handler) }
  })
  const online=button(bar,line('С другом','Invite'),()=>{
    if(!options?.host)return
    open('pause')
    online.disabled=true
    void options.host(locale).catch(()=>{if(!disposed){open(null);rejected=true;update()}}).finally(()=>{online.disabled=false})
  })
  online.className='iva-invite'
  online.hidden=!options?.host
  const reset = button(status, line('Повторить', 'Retry'), () => send({ type: 'retry', revision: lessonView?.revision }))
  const skip = button(status, line('Пропустить', 'Skip'), goMenu)
  const retry = button(lessonActions, line('Повторить', 'Retry'), () => send({ type: 'retry', revision: lessonView?.revision }))
  const next = button(lessonActions, line('Дальше', 'Next'), () => send({ type: 'next', revision: lessonView?.revision }), 'iva-primary')
  const startGame = button(lessonActions, line('К игре', 'Play'), goMenu, 'iva-primary')
  const continueGame = button(lessonActions, line('Продолжить', 'Continue'), () => send({ type: 'continue', revision: view.revision }), 'iva-primary')
  const rematch = button(lessonActions, line('Реванш', 'Rematch'), () => net?net.vote():requestNew(mode()), 'iva-primary')
  const menu = button(status, line('Режимы', 'Modes'), goMenu)
  config.modes.forEach(([id, label]) => button(modeList, label, () => requestNew(id)))
  const resume = button(menuActions, line('Продолжить', 'Resume'), () => {
    if (panel === 'pause') { open(null); return }
    if (journal) { lesson = null; lessonView = null; open(null) }
  }, 'iva-primary')
  const createRoom = button(modeList,line('Создать комнату','Create room'),()=>online.click(),'iva-primary')
  createRoom.hidden=!options?.host
  const menuLearn = button(menuActions, line('Обучение', 'Learn'), goLesson)
  const goModes = button(menuActions, line('Режимы', 'Modes'), goMenu)
  const catalogue=button(menuActions,line('В каталог','Game library'),leaveGame,'iva-catalogue')
  const confirm = button(menuActions, line('Заменить', 'Replace'), () => { if (replacement) replace(replacement) }, 'iva-primary')
  const back = button(menuActions, line('Отмена', 'Cancel'), () => open('menu'))

  if(typeof matchMedia==="function")matchMedia("(max-width:780px), (max-height:500px)").addEventListener("change",()=>update(),{signal})
  function update() {
    dirty = true
    app.lang = locale
    for (const [element, label] of labels) element.textContent = t(label)
    langButton.setAttribute('aria-label', t(line('Switch to English', 'Переключить на русский')))
    soundButton.setAttribute('aria-pressed', String(sound.enabled))
    motionButton.setAttribute('aria-pressed', String(!reduced))
    for (const el of [soundButton,motionButton,pause,toggle,leave,online]) el.setAttribute('aria-label',t(labels.get(el)!))
    header.inert=panel!==null
    stageHost.inert=panel!==null
    const animating = busy()
    const display = animating && shot ? config.info(shot.before, lessonView ? {...lessonView, phase:'playing'} : null, mode(), t) : info()
    const phase=lessonView&&!animating?lessonView.phase:'playing'
    app.setAttribute('data-phase',phase)
    app.setAttribute('data-motion',reduced?'less':'full')
    const lessonTotal = config.id === 'catapult-cats' ? 4 : 3
    status.setAttribute('data-count',String(lessonTotal))
    status.setAttribute('data-step',String(lessonView?.stage??0))
    if(net){
      const i=net.initial.seat-1
      readout.textContent=t(line(config.id==='moon-heist'?'':'Ты ',config.id==='moon-heist'?'':'You’re '))+(config.id==='moon-heist'?t(line(['Ты · бирюза','Ты · коралл','Ты · золото','Ты · сирень'][i],['You · teal','You · coral','You · gold','You · lilac'][i])):i?t(line('справа','on the right')):t(line('слева','on the left')))
    }
    score.textContent = lessonView ? t(line('Обучение', 'Tutorial')) + '   ' + lessonView.stage + ' / ' + lessonTotal +
      (lessonView.phase === 'passed' || lessonView.phase === 'finished' ? '    ✓' : '') : display.score
    for (const [el, label] of labels) if (el.tagName === 'BUTTON') el.title=t(label)
    caption.textContent = lessonView ? t(lessonView.phase==='passed'?line('Получилось!','Well done!'):lessonView.phase==='retry'?line('Ещё попытка','Try again'):line('Попробуй','Your turn')) : t(display.finished?line('Итог партии','Result'):line('В игре','In play'))
    goal.textContent = t(display.goal)
    hint.textContent = t(display.hint)
    const message = offline ? t(line('Подключаемся заново…','Reconnecting…')) : rejected ? t(line('Ход не прошёл. Проверь поле.', 'Move not accepted. Check the board.'))
      : failedSave ? t(line('Не удалось сохранить партию.', 'Couldn’t save the game.'))
        : feedback && !animating ? config.describe(feedback, t) : ''
    if (notice.textContent !== message) notice.textContent = message
    controlsHost.hidden = !animating && ((!!display.finished || !!display.continue) && !lessonView || lessonView !== null && lessonView.phase !== 'playing')
    const canClick = !busy()
    reset.hidden = panel !== null || lessonView?.phase !== 'playing' || lessonView.revision===0
    reset.disabled = animating
    skip.hidden = panel !== null || lessonView?.phase !== 'playing'
    retry.hidden = animating || lessonView?.phase !== 'retry'
    retry.className = lessonView?.phase === 'retry' ? 'iva-primary' : ''
    next.hidden = animating || lessonView?.phase !== 'passed' || lessonView.stage === lessonTotal
    startGame.hidden = animating || !(lessonView?.phase === 'finished' || lessonView?.phase === 'passed' && lessonView.stage === lessonTotal)
    continueGame.hidden = !!lessonView || !display.continue
    rematch.hidden = !!lessonView || !display.finished
    menu.hidden = !!lessonView || !!net
    if(net){
      if(ballot==='voted')rematch.textContent=t(line('Ждём остальных','Waiting for players'))
      pause.hidden=true
    }
    retry.disabled = next.disabled = continueGame.disabled = rematch.disabled = !canClick
    pause.disabled = panel !== null
    overlay.hidden = panel === null
    status.inert = panel !== null
    footer.inert = panel !== null
    heading.textContent = panel === 'replace' ? t(line('Начать заново?', 'Start over?'))
      : panel === 'pause' ? t(line('Пауза', 'Paused')) : t(config.title)
    board.setAttribute('aria-label',heading.textContent)
    board.setAttribute('data-panel',panel??'closed')
    menuText.textContent = panel === 'replace' ? t(line('Если начнёшь новую партию, к этой уже не вернёшься.', 'Starting a new game will erase your current game.'))
      : panel === 'menu' && journal && !config.info(config.core.view(journal.state), null, journal.mode, t).finished ? t(line('Можно продолжить с последнего хода.', 'Pick up where you left off.')) : ''
    menuText.hidden = !menuText.textContent
    modeList.hidden = panel !== 'menu'
    resume.hidden = panel !== 'pause' && !(panel === 'menu' && journal && !config.info(config.core.view(journal.state),null,journal.mode,t).finished)
    menuLearn.hidden = panel !== 'menu'
    goModes.hidden = panel !== 'pause'
    catalogue.hidden = panel==='replace' || !options?.onExit
    confirm.hidden = back.hidden = panel !== 'replace'
    drawControls()
    for(const [el,label] of legends)if(el.dataset){el.dataset.key=t(label);if(el===pause || el.className==='moon-cord' || el.parentElement?.className==='moon-actions' || el.parentElement?.className==='dragon-sides')el.setAttribute('aria-label',el.textContent || '')}
    for(const el of [next,startGame,retry,continueGame,rematch])if(el.dataset){el.dataset.key="Enter";el.setAttribute("aria-label",el.textContent || "")}
    if(net)rematch.disabled=ballot!=='ready'
    app.setAttribute('data-mode',net?'network':lessonView?'lesson':'game')
  }
  function suspend() {
    suspended = true
    cancels.forEach(cancel => cancel())
    clock.pause(performance.now())
    sound.suspend()
    persist()
  }
  function wake() {
    suspended = document.hidden
    dirty = true
    if (active()) { clock.resume(performance.now()); activeSince = performance.now() }
  }
  const repaint = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(()=>{dirty=true})
  repaint?.observe(stageHost)
  listen(signal, 'blur', suspend)
  listen(signal, 'focus', wake)
  listen(signal, 'pagehide', suspend)
  listen(signal, 'pageshow', wake)
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else wake() }, { signal })
  for (const type of ['keydown', 'keyup'] as const) listen(signal, type, event => {
    if (type === "keydown" && (event.altKey || event.ctrlKey || event.metaKey)) return
    const down = type === 'keydown'
    const code=event.code || event.key
    const key=code.startsWith('Key')?code.slice(3).toLowerCase():/^(Digit|Numpad)[1-6]$/.test(code)?code.slice(-1):code==='NumpadEnter'?'enter':event.key.toLowerCase()
    if(!down)keyLight(code,false)
    if (expanded && down && event.key==='Escape'){tools(false);toggle.focus();return}
    if (panel==='menu' && down && event.key==='Escape' && options?.onExit && !event.repeat){leaveGame();return}
    if (!net && down && event.key === 'Escape' && !event.repeat) {
      if (panel === 'pause') open(null)
      else if (panel === 'replace') open('menu')
      else if (active()) open('pause')
      keyLight('Escape',true)
      return
    }
    if (!active() && down) return
    const target=event.composedPath()[0]
    if(down && (key==='enter'||key===' ') && target instanceof HTMLButtonElement && target.matches(':focus-visible') && !target.closest('.iva-controls'))return
    if(down && key==='enter'){
      const primary=[next,startGame,retry,continueGame,rematch].find(b=>!b.hidden && !b.disabled)
      if(primary){
        event.preventDefault()
        if(!event.repeat){
          primary.dataset.pressed='yes'
          clearTimeout(releases.get(primary))
          releases.set(primary,window.setTimeout(()=>delete primary.dataset.pressed,145))
          primary.click()
        }
        return
      }
    }
    if(down)keyLight(code,true)
    if (keys.some(handler => handler(key, down, event.repeat))) {
      event.preventDefault()
      if (down) sound.unlock()
    }
  })
  function animate(now: number) {
    if (disposed) return
    const left = net ? deadline===null?null:Math.max(0,deadline-now) : clock.remaining(now)
    const time = left === null ? '' : String(Math.ceil(left / 1000)).padStart(2, '0') + t(line(' с',' s'))
    if (timer.textContent !== time) timer.textContent = time
    timer.hidden = left === null || config.showClock === false
    if (!suspended) {
      const current = shot
      if (current || dirty || !reduced && !panel) {
        dirty=false
        scene.draw(view, current, current ? (duration === 0 ? 1 : Math.min(1, (Math.max(0, now - start)) / duration)) : 1, reduced ? 0 : now / 1000, sound)
      }
      if (current && now >= start + duration) { shot = null; update() }
      if (active() && !lessonView && journal && !busy()) {
        if (clock.expired(now)) {
          send(config.tick(view, mode()))
        } else {
          send(config.auto?.(view, mode(), now - activeSince))
        }
      }
    }
    frame = requestAnimationFrame(animate)
  }
  const exit = () => {
    if (disposed) return
    persist()
    disposed = true
    if(pollTimer)window.clearTimeout(pollTimer)
    scope.abort()
    cancels.forEach(cancel => cancel())
    cancelAnimationFrame(frame)
    repaint?.disconnect()
    sound.dispose()
    scene.dispose()
    app.remove()
  }
  if(net)void poll()
  syncClock(savedTime)
  if (!lessonView) savedTime = null
  update()
  frame = requestAnimationFrame(animate)
  return exit
}
