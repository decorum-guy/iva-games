import { HZ } from './contact';
import { COOLDOWN, type Scene } from './resort';
import { cargoOf, voteTime, type Target, type World } from './voyage';
import { clock, contestedGrip, district, flowText, nextStream, notice, receiptPanel, tip, tr, type Lang } from './words';
import { paint } from './marks';
import type { Button } from './helm';
import './hud.css';

const icons = {
  cash:'<circle cx="12" cy="12" r="10"/><path d="M12 5c1 5 1 5 6 6-5 1-5 2-6 7-1-5-2-6-6-7 4-1 5-1 6-6Z"/>',
  roof:'<circle cx="12" cy="12" r="10"/><path d="M5 14Q9 12 12 6Q15 12 19 14ZM7 16h10v1H7Z"/>',
  time:'<circle cx="12" cy="13" r="8"/><path d="M10 2h4M12 2v3M18 7l2-2M12 8v5l3 2"/>',
  pause:'<path d="M8.5 5v14M15.5 5v14" stroke-width="4"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  fish:'<path d="M6 12c0-5 3-8 8-8s8 4 8 8-3 8-8 8-8-3-8-8Zm0 0L2 8v8zM10 5 9 2l6 2M8 16l-2 2 6 1M19 14l3-1M15 10h.2" stroke-width="2.1"/>',
  stroke:'<path d="M2 14c5 0 6-4 9-9 2-3 6-1 5 2l-2 4 4-4c3-2 5 2 3 4l-7 8-8 1M2 10h3M3 6h4"/>',
  ping:'<path d="M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13Z"/><circle cx="12" cy="9" r="3"/>',
  anchor:'<path d="M12 8v13M6 11h12M3 15v2q9 9 18 0v-2M3 15l4 2m14-2-4 2"/><circle cx="12" cy="5" r="3"/>',
};
export function icon(name: keyof typeof icons) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
}
type Buttons = {
  press: (key: Button) => void; pause: () => void; sound: () => void; focus: () => void;
};

export class Hud {
  private root: HTMLElement;
  private el: Record<string,HTMLElement>;
  private messageScope = '';
  private alerts: { until:number; text:string }[] = [];
  private serial = -1;
  private born = -1;
  private lastTick = -1;
  private bucket = '';
  private interruption = '';
  private lifting = false;
  constructor(root: HTMLElement, actions: Buttons) {
    this.root = root;
    root.className = 'bl-hud';
    root.innerHTML = `
      <div class="bl-route"><i>${icon('anchor')}</i><div><small data-bl="chapter"></small><b data-bl="district"></b></div></div>
      <div class="bl-tallies">
        <div class="bl-funds" data-bl="funds" role="group"><i data-bl="badge">${icon('cash')}</i><div><b data-bl="bank"></b><span data-bl="goal"></span><em><s data-bl="gauge"></s></em></div></div>
        <div class="bl-timer">${icon('time')}<b data-bl="clock"></b></div>
      </div>
      <div class="bl-tools"><button data-bl="sound" aria-keyshortcuts="M"></button><button data-bl="pause" aria-keyshortcuts="Escape">${icon('pause')}</button></div>
      <div data-bl="toast" class="bl-toast" role="status" aria-live="polite" aria-atomic="true"></div>
      <div data-bl="grip" class="bl-grip" role="status" aria-live="polite" aria-atomic="true"></div>
      <div data-bl="hint" class="bl-hint" aria-atomic="true"></div>
      <div class="bl-keys">
        <span class="bl-axes"><kbd>WASD</kbd><b data-bl="swim"></b></span>
        <button data-bl="fish" aria-keyshortcuts="Space"><i>${icon('fish')}</i><kbd data-bl="space"></kbd><b data-bl="action"></b></button>
        <button data-bl="stroke"><i>${icon('stroke')}</i><kbd>Shift</kbd><b data-bl="dash"></b></button>
        <button data-bl="ping" aria-keyshortcuts="E"><i>${icon('ping')}</i><kbd>E</kbd><b data-bl="call"></b></button>
      </div>
      <span class="bl-stick" data-bl="stick"></span>
      <div class="bl-online" data-bl="network" role="status"></div>`;
    this.el = Object.fromEntries([...root.querySelectorAll<HTMLElement>('[data-bl]')].map(e=>[e.dataset.bl!,e]));
    for (const key of ['fish','stroke','ping'] as const) {
      this.el[key].addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault(); actions.focus(); actions.press(key);
      });
      this.el[key].addEventListener('click', e => {
        if (!e.detail) { actions.focus(); actions.press(key); }
      });
    }
    this.el.pause.onclick = () => actions.pause();
    this.el.sound.onclick = () => { actions.sound(); actions.focus(); };
  }
  private set(key: string, value: string) {
    const node = this.el[key];
    if (node.textContent !== value) node.textContent = value;
  }
  /** A socket transition may happen before the next animation frame. Keep
   * the visible message and button semantics in sync with keyboard admission. */
  connection(waiting:boolean,lang:Lang) {
    this.interruption=waiting?tr(lang)('Связь прервалась. Возвращаемся…','Connection lost. Returning…'):'';
    this.set('network',this.interruption);
    this.availability();
  }
  hauling(value:boolean){
    if(value===this.lifting)return;
    this.lifting=value;
    this.availability();
  }
  private availability(){
    const disabled=this.lifting||!!this.interruption;
    for(const key of ['fish','stroke','ping'])this.el[key].toggleAttribute('disabled',disabled);
  }
  /** Clear both the live region and its display state before the next dive
   * becomes visible, even if it starts before another animation frame. */
  reset() {
    this.alerts.length=0;
    this.serial=this.born=this.lastTick=-1;
    this.bucket=this.messageScope='';
    this.set('toast','');
    this.el.toast.classList.remove('bl-paid','bl-batch');
    this.el.toast.style.removeProperty('--age');
    this.el.toast.style.removeProperty('translate');
    this.set('grip','');
    this.el.grip.style.removeProperty('translate');
    this.set('hint','');
    this.set('network','');
  }
  draw(w: World, s: Scene, me: number, focus: Target | undefined, lang: Lang, touch: boolean, muted: boolean, network = '') {
    const scope = [me,lang,w.lesson,w.seed].join('/');
    // Smoothing can revisit a few predicted ticks. That is still the same
    // receipt. Avoid re-announcing it every time a server snapshot arrives.
    if (this.messageScope!==scope || w.tick+12<this.lastTick || w.serial<this.serial) this.reset();
    this.messageScope=scope;
    const t = tr(lang);
    const d = w.crew[me];
    const left = voteTime(w);
    const chapter = w.phase==='vote'?w.leg+1:w.leg;
    const roof = w.bank >= w.goal && !w.lesson;
    const goal = roof ? w.gold : w.goal;
    const bucket = [me, lang, muted, touch, w.lesson, w.leg, w.phase, w.seed, roof].join('/');
    const change = bucket !== this.bucket;
    if (change) {
      this.bucket = bucket;
      this.root.style.setProperty('--strap', paint[me]);
      this.root.classList.toggle('bl-touch', touch);
      this.root.classList.toggle('bl-voting', w.phase === 'vote');
      this.root.classList.toggle('bl-teaching', w.lesson);
      this.el.hint.setAttribute('aria-live', w.lesson?'polite':'off');
      this.set('chapter', w.lesson ? t('УРОК ', 'LESSON ') + (w.leg === 2 ? '2 / 2' : '1 / 2') :
        (w.phase==='vote'?t('ДАЛЬШЕ · ', 'NEXT · '):t('РАЙОН ', 'DISTRICT ')) + (chapter + 1) + ' / 6');
      this.set('district', district(lang,chapter));
      this.el.badge.innerHTML=icon(roof?'roof':'cash');
      this.el.funds.setAttribute('aria-label',w.lesson?t('Цель урока','Lesson goal'):
        roof?t('Общая касса и цена золотой крыши','Team fund and goal for the gold roof'):
          t('Общая касса и выкуп ломбарда','Team fund and cost of the shop'));
      this.set('swim', t('Плыть','Swim'));
      this.set('space', t('Пробел','Space'));
      this.set('call', t('Сюда','Here'));
      this.set('stick', t('Веди пальцем','Drag to swim'));
      this.el.sound.innerHTML = icon(muted ? 'mute' : 'sound');
      this.el.sound.setAttribute('aria-label', muted ? t('Включить звук','Sound on') : t('Выключить звук','Sound off'));
      this.el.pause.setAttribute('aria-label', t('Меню','Menu'));
    }
    this.lastTick = Math.max(this.lastTick,w.tick);
    this.root.classList.toggle('bl-tide', left <= 25 * HZ && w.phase === 'dive' && !w.lesson);
    this.root.classList.toggle('bl-gold', roof);
    this.set('clock',clock(left)); this.set('bank', String(w.bank));
    this.set('goal', ' / '+goal);
    this.el.gauge.style.width = Math.min(100, w.bank / goal * 100)+'%';
    this.set('network',this.interruption||network);
    const subject = focus && cargoOf(w, focus.id);
    const action = d.hook ? t('Отцепить','Release') : d.recall ? t('Летит','Returning') :
      subject ? t('Зацепить','Attach') : t('Рыба','Fish');
    this.set('action',action);
    this.el.fish.classList.toggle('bl-ready', Boolean(d.hook || subject));
    this.el.fish.setAttribute('aria-label', action);
    this.el.stroke.style.setProperty('--rest', (100 - d.cooldown / COOLDOWN * 100)+'%');
    this.set('dash',d.cooldown ? (d.cooldown/HZ).toFixed(1) : t('Гребок','Stroke'));
    this.el.stroke.setAttribute('aria-label',t('Гребок','Stroke'));
    this.el.ping.setAttribute('aria-label',t('Сюда','Here'));
    const status = tip(lang,w,touch);
    const shift = s.warning > 0 ? nextStream(lang,w.leg,w.leg===1?s.tide:w.route,Math.ceil(s.warning)) : '';
    const help = w.elapsed < 4*HZ ? flowText(lang,w.leg,w.elapsed,w.open) : '';
    // A public receipt must neither hide the local hand cue nor be
    // announced twice as the free end changes. Use independent live regions.
    const race=contestedGrip(w,me);
    const grip=race ? notice(lang,w,me,race) : '';
    this.set('grip',grip);
    this.set('hint', w.phase !== 'dive' || grip ? '' : status || shift || help);
    const alerts = this.alerts;
    for (let i=alerts.length-1;i>=0;i--) if (alerts[i].until < w.tick) alerts.splice(i,1);
    if (this.serial !== w.serial) {
      for (const event of w.cues) {
        const until=event.tick+103;
        if (event.serial <= this.serial || w.tick>until || event.type==='catch' || event.type==='busy') continue;
        const label = notice(lang,w,me,event);
        if (!label || alerts.some(a => a.text === label)) continue;
        alerts.push({until,text:label});
      }
      if (alerts.length>4) alerts.length=4;
      this.serial = w.serial;
    }
    const paid = receiptPanel(lang,w,this.lastTick);
    const label = paid || (grip ? '' : alerts[0]?.text) || '';
    if (label !== this.el.toast.textContent) {
      this.born = w.tick;
      this.set('toast',label);
      this.el.toast.classList.toggle('bl-paid', Boolean(paid));
      // Two items plus heading and balance fit next to the touch controls.
      // Reserve a wider receipt for three or more near-simultaneous catches.
      this.el.toast.classList.toggle('bl-batch', paid.split('\n').length>4);
    }
    this.el.toast.style.setProperty('--age',String(Math.max(0,Math.min(1,(w.tick-this.born)/14))));
  }
}
