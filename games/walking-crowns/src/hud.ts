import { FOLD, HZ, TURN, MAX_ROW, price, remaining, elapsed, type House, type Valley, type Tale } from './model';
import { banner, colors, crowned, icon, families, quantity, timeText, tr, words, type Language } from './emblems';
import { STILL } from './valley';
import { warning } from './procession';
import { rivalName } from './journal';
import type { Statement } from './receipts';

export type Visitor = { name: string; bot: boolean; relief?: boolean };
export function badge(h: House) { return '<i class="wc-house">' + icon(families[h.family]) + '</i>'; }
function put(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}
export function eventLabel(e: Tale, lang: Language, me: number, tick = e.tick) {
  const t = tr(lang), types = words(lang).names;
  const seconds = (n:number) => Math.max(0,Math.ceil(n-(tick-e.tick)/HZ));
  const span = (i:number) => i%2 ? t('Восточный мост','East bridge') : t('Западный мост','West bridge');
  switch (e.kind) {
    case 'open': return span(e.span)+t(' открыт для всех',' open to all');
    case 'neutral': return t('Средние ворота открыты','Middle gate open');
    case 'last': return t('До закрытия '+seconds(20)+' с','Gates close in '+seconds(20)+' s');
    case 'market': return t('Тройки на площади!','Trios at the market!');
    case 'bell': return t('Ветер сменится через ','Wind changes in ')+seconds(10)+t(' с',' s');
    case 'turnWind': return t('Ветер сменился','Wind reversed');
    case 'cut': {
      // The flags at the broken seam already show where the house went.
      // Only the former owner's quote falls, never the wallet.
      const family=types[e.house.family];
      if (e.seat===me) return t('Перехват · '+family,'You took the '+family.toLowerCase());
      if (e.opponent!==me) return '';
      const lost=['Увели пекарню','Увели мельницу','Увели обсерваторию'][e.house.family];
      return t(lost,'You lost the '+family.toLowerCase())+'  +'+e.before+' → +'+e.after;
    }
    // A rival within earshot need not be heading across the ribbon.
    case 'flip': return e.value !== e.before
      ? t('Цена','Value') + '  +' + e.before + ' → +' + e.value
      : crowned(lang, e.to.family);
    case 'deliver': return e.span >= 0 ? span(e.span)+t(' через ',' in ')+seconds(FOLD/HZ)+t(' с',' s') : '+' + e.value;
    default: return '';
  }
}
export function valueHint(lang: Language, now: number, after: number, cooldown: number) {
  if (after <= now) return '';
  const t = tr(lang);
  const wait = Math.ceil(cooldown / HZ);
  const when = wait > 0
    ? t('Переворот через ' + wait + ' с', 'Flip in ' + wait + ' s')
    : t('Переворот', 'Flip');
  return when + ' · +' + now + ' → +' + after;
}
export function instruments(root: HTMLElement, lang: Language) {
  const t = tr(lang), text = words(lang);
  const el = (name: string) => root.querySelector<HTMLElement>('.wc-' + name)!;
  // Only game-owned labels and icons enter the markup. Display names use textContent.
  root.innerHTML = `
    <div class="wc-standings"></div>
    <div class="wc-festival">
      <span class="wc-round"></span>
      <span class="wc-title"></span>
      <strong class="wc-time"></strong>
    </div>
    <nav class="wc-tools">
      <button class="wc-tool wc-map" aria-label="${t('Карта','Map')}">${icon('map')}</button>
      <button class="wc-tool wc-sound"></button>
      <button class="wc-tool wc-menu" aria-label="${text.menu}">${icon('pause')}</button>
    </nav>
    <div class="wc-estimate">
      <div class="wc-convoy"></div>
      <div class="wc-amount"><span>${t('У ворот', 'At gate')}</span><b class="wc-now"></b></div>
      <span class="wc-swap">${icon('turn')}</span>
      <div class="wc-amount"><span>${t('После переворота', 'After flip')}</span><b class="wc-then"></b></div>
    </div>
    <div class="wc-notice" role="status" hidden></div>
    <div class="wc-receipt" hidden><span></span><b></b><small></small></div>
    <div class="wc-action">
      <button class="wc-flip" aria-label="${text.flip}">
        <span class="wc-rim"><span class="wc-cushion">${icon('crown')}</span></span>
        <span class="wc-charge"></span>
      </button>
      <span class="wc-key">${t('Пробел','Space')}</span>
    </div>
    <div class="wc-stick" hidden><i></i></div>`;
  const score = el('standings'), festival = el('festival'), round = el('round'), title = el('title');
  const clock = el('time'), estimate = el('estimate'), convoy = el('convoy'), now = el('now'), then = el('then');
  const receipt = el('receipt'), notice = el('notice'), charge = el('charge');
  const crown = el('flip') as HTMLButtonElement, sound = el('sound') as HTMLButtonElement;
  let previous = '', roster = '', seen = -1, last = -100, signal = -100, priceAt = -100;
  let muted: boolean | undefined;
  function bell(off: boolean) {
    if (muted === off) return;
    muted = off;
    sound.innerHTML = icon(off ? 'mute' : 'sound');
    sound.setAttribute('aria-label', off ? t('Включить звук','Sound on') : t('Выключить звук','Mute sound'));
  }
  bell(false);
  function message(value: string) {
    put(notice, value);
    notice.hidden = !value;
  }
  let announcement:Tale|undefined;
  let chanceUntil: number | undefined;
  function draw(w: Valley, seat: number, visitors: Visitor[], quiet = false, hint = '', statement?:Statement) {
    const s = w.streets[seat], row = s.row;
    if (last > w.tick) {
      seen = -1;
      signal = priceAt = -100;
      chanceUntil = undefined;
    }
    last = w.tick;
    const risk = warning(w, seat) !== -1;
    const locked = row.length > 1 && s.safeUntil > w.tick;
    const value = row.map(h => h.id).join('-') + ':' + seat + ':' + Number(locked);
    const result = price(row), reversed = price(row, true);
    if (value !== previous) {
      previous = value;
      convoy.innerHTML = '<div class="wc-king">' + icon('crown') + badge(row[0]) + '</div>' +
        (row.length === 1 ? '<i class="wc-empty">+</i>' : row.slice(1).map(badge).join(''));
      // In a nose-to-tail collision the roofs can hide the actual clasp.
      // Keep the lock on the last house in the existing quote as well.
      if (locked) convoy.lastElementChild!.insertAdjacentHTML('beforeend',
        '<span class="wc-clasp">' + icon('lock') + '</span>');
      convoy.setAttribute('aria-label', text.king + ' · ' + row.map(h => text.names[h.family]).join(', ') +
        (locked ? t(' · Лента под защитой', ' · Ribbon protected') : ''));
      put(now, '+' + result);
      put(then, '+' + reversed);
      then.classList.toggle('wc-better', reversed > result);
      estimate.classList.toggle('wc-complete', result >= 6);
      root.style.setProperty('--flag', colors[seat]);
    }
    const names = visitors.map(p => p.name + Number(!!p.relief) + Number(p.bot)).join('|') + seat;
    if (names !== roster) {
      roster = names;
      score.replaceChildren();
      for (let j = 0; j < visitors.length; j++) {
        const i = (seat + j) % visitors.length;
        const line = document.createElement('span');
        line.className = 'wc-cash';
        line.style.setProperty('--seat', colors[i]);
        line.innerHTML = banner(i) + '<span></span>' + icon('coin') + '<b></b>';
        const p = visitors[i];
        const name = rivalName(p,lang);
        line.querySelector('span')!.textContent = i === seat && !p.relief ? text.me : name;
        if(p.bot || p.relief)line.dataset.driver = text.bot;
        line.title = name;
        score.append(line);
      }
    }
    visitors.forEach((_, j) => {
      const i = (seat + j) % visitors.length;
      const line = score.children[j];
      line.classList.toggle('wc-priority', !quiet && w.priority === i);
      put(line.lastElementChild as HTMLElement, String(w.streets[i].score));
    });
    put(clock, timeText(w.phase === 'start' ? 280 : remaining(w) / HZ));
    put(round, w.round + '/5');
    put(title, text.titles[w.round - 1]);
    festival.classList.toggle('wc-last', w.phase === 'run' && remaining(w) <= 20 * HZ);
    const cooldown = Math.max(0, s.turnAt - w.tick);
    crown.style.setProperty('--charge', (1 - cooldown / TURN) * 360 + 'deg');
    crown.classList.toggle('wc-ready', cooldown === 0 && row.length > 1);
    convoy.classList.toggle('wc-approach', risk && locked);
    crown.classList.toggle('wc-alarm', risk);
    crown.setAttribute('aria-disabled', String(cooldown > 0 || row.length === 1));
    put(charge, cooldown ? String(Math.ceil(cooldown / HZ)) : '');
    if (seen !== w.serial) {
      for (const e of w.events) {
        if (e.serial <= seen || e.tick < w.tick - HZ * 3 || (e.seat !== -1 && e.seat !== seat &&
            !(e.kind === 'cut' && e.opponent === seat) && !(e.kind === 'deliver' && e.span>=0))) continue;
        if (e.kind === 'deliver' && e.seat===seat) {
          priceAt = e.tick;
          delete receipt.dataset.recovered;
          receipt.removeAttribute('aria-label');
          receipt.querySelector('span')!.innerHTML = e.sold.map(badge).join('');
          receipt.querySelector('b')!.innerHTML = '+' + e.value + icon('coin');
          receipt.querySelector('small')!.innerHTML = text.king + badge(e.king);
        }
        const label = eventLabel(e, lang, seat);
        if (label && (e.kind !== 'deliver' || e.span >= 0) && !quiet) {
          signal = e.tick;
          announcement = e;
        }
      }
      seen = w.serial;
    }
    if(statement) {
      priceAt=w.tick;
      const {total,coins,counts,sets}=statement;
      const label=total?t('Всего','Total'):t('Получено','Earned');
      const triples=quantity(lang,sets,'set');
      const amount=(total?'':'+')+coins;
      receipt.dataset.recovered=total?'total':'change';
      receipt.setAttribute('aria-label',[label,amount,...counts.map((n,f)=>text.names[f]+' '+n),triples].join(' · '));
      receipt.querySelector('span')!.innerHTML=counts.map((n,f)=>
        '<span><i class="wc-house">'+icon(families[f])+'</i>'+n+'</span>'
      ).join('');
      receipt.querySelector('b')!.innerHTML=amount+icon('coin');
      receipt.querySelector('small')!.innerHTML=label+'<br>'+triples;
    }
    receipt.hidden = w.tick - priceAt >= 3 * HZ;
    // At the line the paid houses still run to their plots. Replace the
    // empty +0 / +0 quote so the receipt cannot sit across their faces.
    // If a new house joins, show its quote immediately.
    estimate.hidden = !receipt.hidden && row.length === 1;
    receipt.classList.toggle('wc-paid', estimate.hidden);
    const fallback = !quiet && row.length >= MAX_ROW ? t('Уже 6 домов', 'All 6 houses in line') : '';
    const lifespan=announcement?.kind==='deliver'?FOLD:2.2*HZ;
    const live = announcement && w.tick - signal < lifespan
      ? eventLabel(announcement, lang, seat, w.tick) : '';
    // A one-time reminder shares the existing clear space above the action.
    // Transfers, bridge timings and a reconnect take precedence.
    let offer = '';
    if (!quiet && !hint && !live && w.phase === 'run' && reversed > result) {
      chanceUntil ??= w.tick + 4 * HZ;
      if (w.tick < chanceUntil) offer = valueHint(lang, result, reversed, cooldown);
    }
    const calm=STILL-elapsed(w);
    const gust=!quiet&&w.phase==='run'&&(w.round===3||w.round===4)&&calm>0
      ? t('Ветер через ','Wind in ')+Math.ceil(calm/HZ)+t(' с',' s'):'';
    message(hint || live || offer || gust || fallback);
  }
  return { draw, bell, crown, sound, stick: el('stick'), menu: el('menu'), map: el('map'), message };
}
export type Instruments = ReturnType<typeof instruments>;
