import { HZ } from './contact';
import { big, worth, LARGE, HALF_NET, MOUTH, type Kind } from './resort';
import { cargoOf, cleat, holder, type Cue, type World } from './voyage';

export type Lang = 'ru' | 'en';
export const tr = (lang: Lang) => (ru: string, en: string) => lang === 'ru' ? ru : en;
export const names: Record<Kind, [string, string]> = {
  flamingo: ['Торшер-фламинго', 'Flamingo lamp'], lamp: ['Лампа', 'Lamp'],
  gramophone: ['Патефон', 'Gramophone'], duck: ['Утка', 'Duck'], cake: ['Торт', 'Cake'],
  buoy: ['Круг', 'Life ring'], cheese: ['Сыр', 'Cheese'], piano: ['Рояль', 'Grand piano'],
  safe: ['Сейф', 'Safe'], bath: ['Ванна', 'Bath'], dresser: ['Комод', 'Dresser'],
  gold: ['Золотая ванна', 'Gold bath'], stove: ['Плита', 'Stove'],
};
export const districts = [
  ['Пляж после закрытия', 'Beach after hours'],
  ['Затопленная прачечная', 'Sunken laundry'],
  ['Опера для рыб', 'Opera for fish'],
  ['Аквапарк без воды', 'Dry water park'],
  ['Королевская кухня', 'Royal kitchen'],
  ['Пентхаус «Непотопляемый»', 'The Unsinkable penthouse'],
];
export const title = (lang: Lang) => tr(lang)('Всплывёт — продадим!', 'Bubble Salvage');
export const district = (lang: Lang, leg: number) => districts[leg][Number(lang === 'en')];
export const item = (lang: Lang, type: Kind) => names[type][Number(lang === 'en')];
export function receipt(lang: Lang, kind: Kind, paid: number) {
  return item(lang, kind) + ' · +' + paid + tr(lang)(' в общую кассу', ' to the team fund');
}
/** Use confirmed sales, independent of the lifetime or capacity of the
 * effects queue. A burst remains one stable announcement until it expires. */
export function receiptPanel(lang: Lang, w: World, shownAt=w.tick) {
  const end=w.sales.length-1, last=w.sales[end];
  if (!last || shownAt-last.tick>150 || last.tick>w.tick) return '';
  let start=end;
  while (start && last.tick-w.sales[start-1].tick<=150) start--;
  const gap=balance(lang,w);
  if (start===end) return receipt(lang,last.kind,worth(last.kind))+'\n'+gap;
  const lines=[tr(lang)('В общую кассу','To the team fund')];
  for (let i=start;i<=end;i++){
    const {kind}=w.sales[i];
    lines.push(item(lang,kind)+' · +'+worth(kind));
  }
  lines.push(gap);
  return lines.join('\n');
}
export function balance(lang: Lang, w: World) {
  const t = tr(lang);
  if (w.lesson) {
    const gap = Math.max(0, w.goal-w.bank);
    return gap ? t('До конца урока ещё ', 'Lesson needs ') + gap : t('Урок пройден', 'Lesson complete');
  }
  if (w.bank < w.goal) return lang === 'ru' ? 'До выкупа ещё ' + (w.goal-w.bank) : (w.goal-w.bank)+' left to buy the shop';
  if (w.bank < w.gold) return lang === 'ru' ? 'Ломбард наш! До крыши\u00a0'+(w.gold-w.bank) : 'Shop saved! '+(w.gold-w.bank)+' to the roof';
  return t('Золотая крыша наша!', 'Gold roof secured!');
}
/** A crew can retry the same map. Point to a choice in this particular log. */
export function retry(lang:Lang,w:World) {
  const t=tr(lang);
  if(w.lesson||w.bank>=w.goal)return '';
  if(!w.sales.length)return t('Начните с лампы. Один цепляет рыбу, другой подталкивает лампу к сетке.', 'Start with a lamp. One diver hooks on, the other steers it into the net.');
  if(!w.sales.some(s=>big(s.kind))){
    const limit=w.crew.length*72;
    return t(`Даже вся мелочь принесёт только ${limit}. Попробуйте поднять сейф вдвоём.`, `Small finds alone pay at most ${limit}. Try lifting a safe together.`);
  }
  if(w.sales.every(s=>big(s.kind)))return t('В кассе только мебель. Попробуйте поднимать лампы по пути.',
    'All furniture this time. Send up a lamp on the way to the next lift.');
  const closed=w.routeLog.findIndex(row=>!row.open);
  if(closed!==-1){
    const find=item(lang,LARGE[closed]);
    return t(`Район ${closed+1}. ${find} на люке. Сдвиньте край и ловите струю.`,
      `District ${closed+1} · ${find} blocked the jet. Push one end to free it.`);
  }
  // With every hatch open there was always a choice of two inherited jets.
  let at=1;
  const gain=(i:number)=>w.routeLog[i].bank-w.routeLog[i-1].bank;
  for(let i=2;i<w.routeLog.length;i++)if(gain(i)<gain(at))at=i;
  if(!w.routeLog[at])return '';
  return t(`Район ${at+1} · +${gain(at)}. `,`District ${at+1} · +${gain(at)}. `)+
    (w.routeLog[at].route>0?t('Слева струя поднимет мелочь в обход.','Try the left jet to lift small finds around the side.'):
      t('Справа струя наклонит мебель в центре.','Try the right jet to tip furniture in the middle.'));
}

export function clock(ticks: number) {
  const secs = Math.max(0, Math.ceil(ticks / HZ));
  return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
}

export function tip(lang: Lang, w: World, touch: boolean) {
  const t = tr(lang), d = w.crew[0], mate = w.crew[1], b = w.cargo[0];
  const signal = touch ? t('Коснись рояля', 'Tap the piano') : t('Нажми E', 'Press E');
  if (!w.lesson || !b) return '';
  if (w.training < 3) {
    // In the still practice bay the stroke coasts while the fish fills. The
    // lamp can dip for a moment without needing another sideways shove.
    const coast = Math.min(.75, Math.max(0, MOUTH-b.y)/Math.max(.5,b.vy));
    const aim = b.x + b.vx*coast;
    if(d.hook && Math.abs(aim) < HALF_NET-.08)
      return t('Курс на сетку. Дай лампе всплыть!', 'On target. Let the lamp rise!');
    if(b.y>4.6 || (d.hook && b.x> -1.73)){
      if(!d.hook)return t('Догони лампу и снова зацепи рыбу за кольцо.', 'Catch up to the lamp and hook your fish back on.');
      return aim>0?t('Подтолкни лампу влево к сетке.', 'Nudge the lamp left towards the net.'):
        t('Подтолкни лампу вправо к сетке.', 'Nudge the lamp right towards the net.');
    }
  }
  if (w.training === 0) {
    if (!d.hook) return t(`Отправь лампу в сетку. ${touch ? 'Нажми «Зацепить»' : 'Нажми пробел'}.`, `Lift the lamp into the net. ${touch ? 'Tap Attach' : 'Press Space'}.`);
    return t('Рыба тянет вверх. Подтолкни лампу сбоку к сетке.', 'The fish lifts. Swim into the side of the lamp to steer it.');
  }
  if (w.training < 3) {
    if (w.training === 1 && d.hook) return t('Балка мешает. Отцепи рыбу или толкни лампу вправо.', 'The beam blocks the lamp. Release your fish or push right.');
    if (!d.hook) return t('Снова зацепи лампу и подтолкни её слева.', 'Hook the lamp again and push from the left.');
    return t('Зайди слева. Гребок вправо сдвинет лампу.', 'Swim to the left of the lamp and stroke right to push it.');
  }
  if (w.training === 5 && d.hook && mate.hook)
    return t('Заклинило! Отцепи рыбу. Напарник повернёт рояль.', 'Wedged! Release your fish so your partner can tip the piano.');
  if (w.training === 6 && !d.hook && mate.hook) {
    // The released stream can carry the low end through the door before
    // the swimmer gets there. It still needs a second fish to reach the net.
    const free = cleat(b, 1 - mate.hook.hand);
    if (free.y > d.y + .6)
      return t('Свободная ручка выше. Подплыви и подхвати рояль.', 'The free grip is above you. Swim up and hook on.');
    return t('Подплыви к нижней ручке и зацепи её.', 'Swim to the lower grip and hook on.');
  }
  if (b.y > 5.3) return t('В проёме! Направь рояль к сетке.', 'Through! Steer the piano into the net.');
  if (d.hook && mate.hook) return t('Держите оба края. Следи, чтобы рояль прошёл в дверь.', 'Keep both ends hooked. Watch the piano clear the door.');
  if (d.hook) return t('Дай роялю наклониться. ', 'Let the piano tilt. ') +
    signal + t(' и позови напарника.', ' to call your partner.');
  if (mate.hook) return t('Бот держит край. Когда рояль наклонится, зацепи второй.', 'The bot has one end. Hook the other as the piano tilts.');
  return t('Зацепи левый край рояля. ', 'Hook the left end of the piano. ') +
    signal + t(', когда рояль наклонится.', ' once it tilts.');
}

export function signature(w:World,lang:Lang,seat:number,cover=false) {
  const who=w.crew[seat],t=tr(lang);
  if(!who)return '';
  if(cover)return t('Бот на месте №','Bot in seat ')+(seat+1);
  return who.bot&&!/^(бот|bot)/i.test(who.name)?t('Бот ','Bot ')+who.name:who.name;
}

/** A lost race names the other hand. Check the current occupants again:
 * a third diver may just have claimed it, or the winner may have let go. */
export function contestedGrip(w: World, me: number) {
  const d = w.crew[me];
  if (w.phase !== 'dive' || !d || d.hook || d.recall || d.substitute) return;
  for (let i=w.cues.length-1; i>=0; i--) {
    const cue=w.cues[i];
    if (w.tick-cue.tick > 120) break;
    if (cue.seat!==me || cue.cover) continue;
    if (cue.type==='hook' || cue.type==='release' || cue.type==='miss') return;
    if (cue.type!=='busy') continue;
    const winner=holder(w,cue.cargo,1-cue.size);
    if (winner && winner.since<=cue.tick && cargoOf(w,cue.cargo)) return cue;
    return;
  }
}

export function notice(lang: Lang, w: World, me: number, cue: Cue) {
  const t = tr(lang), who = signature(w,lang,cue.seat,cue.cover);
  const mine = cue.seat === me && !cue.cover;
  switch (cue.type) {
    case 'open': return t('Заслонка открыта! Лови струю', 'The shortcut is open! Ride the jet');
    case 'ping': return mine ? t('Ты зовёшь напарника', 'You called for help') : who + t(' зовёт сюда', ' needs help');
    case 'reply': return who + t(' идёт на помощь', ' is on the way');
    case 'rescue': return who + t(' спасает груз!', ' saves the haul!');
    case 'reset': return t('Груз вернулся на место', 'Back where it started');
    case 'busy': {
      if (!mine || contestedGrip(w,me)?.serial!==cue.serial) return '';
      const b=cargoOf(w,cue.cargo);
      if (!b || !big(b.kind)) return t('Эта ручка занята', 'Grip taken');
      return holder(w,b.id,cue.size) ? t('Обе ручки заняты','Both grips taken') :
        t('Занято. Возьми вторую ручку', 'Taken. Try the other grip');
    }
    case 'miss': return mine ? t('Подплыви к кольцу', 'Swim closer to the ring') : '';
    case 'shift': return t('Поток меняется!', 'Current changing!');
    case 'warning': return t('Прилив через 25 секунд', 'Tide in 25 seconds');
    default: return '';
  }
}

export function flowText(lang: Lang, index: number, elapsed: number, opened: boolean) {
  const t = tr(lang);
  switch (index) {
    case 1: return t('Следи за барабаном стиральной машины. Поток сменится', 'Watch the washer drum for a change in current');
    case 2: return elapsed < 120 * HZ ? t('Рояль пройдёт на ребре', 'Tilt the piano to fit') : t('Лифт в яме открыт', 'Pit lift is running');
    case 3: return elapsed < 120 * HZ ? t('Сифон унесёт в соседнюю чашу', 'The siphon leads to the next pool') : t('Горки пошли обратно', 'The slides reversed');
    case 4: return t('Струя под скатертью поднимет и второй груз', 'The tablecloth jet can lift a second load');
    case 5: return t('Обе сетки открыты', 'Both nets are open');
    default: return opened ? t('Греби вбок рядом с грузом', 'Stroke sideways next to a find') : t('Сдвинь сейф. Под ним короткий путь', 'Move the safe to open a shortcut');
  }
}

export function nextStream(lang:Lang, leg:number, sign:number, seconds:number) {
  const t=tr(lang);
  const dir=sign>0 ? ' ←' : ' →';
  if(leg===2)return t('Лифт откроется через ', 'Lift opens in ')+seconds+dir;
  return t('Смена потока через ', 'Current changes in ')+seconds+dir;
}
