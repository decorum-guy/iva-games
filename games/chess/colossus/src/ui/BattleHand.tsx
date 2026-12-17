import { createPortal } from 'react-dom';
import { useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CARDS, type Action, type CardId, type GameState, type Language } from '../core';
import { Modal } from './Modal';
import { Card } from './Card';
import { copy, rarityNames } from './i18n';

export function BattleHand({ onRedraw, state, lang, actions, selected, onSelect, onCancel, onApply, disabled, children }: {
  onRedraw?:(cards:CardId[])=>void;
  state: GameState;
  lang: Language;
  actions: Action[];
  selected: CardId | null;
  onSelect: (id: CardId) => void;
  onCancel: () => void;
  onApply: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const [exchange,setExchange]=useState<CardId[]|null>(null);
  const tray = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });
  const c = copy[lang], ru = lang === 'ru';
  const index = selected ? state.hand.indexOf(selected) : -1;
  const card = selected && index >= 0 ? CARDS[selected] : null;
  const browse = state.mode !== 'tutorial' && state.hand.length > 1;

  useLayoutEffect(() => {
    const element = tray.current;
    if (!element || selected) return;
    const measure = () => {
      const previous = element.scrollLeft > 1;
      const next = element.scrollWidth - element.clientWidth - element.scrollLeft > 1;
      setEdges(old => old.previous === previous && old.next === next ? old : { previous, next });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [state.hand, selected]);

  useLayoutEffect(() => {
    if (selected) detail.current?.focus({ preventScroll: true });
  }, [selected]);

  function scroll(direction: number) {
    const element = tray.current;
    if (!element || element.children.length < 2) return;
    const cards = element.children;
    const stride = cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left;
    element.scrollBy({ left: direction * stride });
  }
  function turn(direction: number) {
    if (browse) onSelect(state.hand[(index + state.hand.length + direction) % state.hand.length]);
  }
  useSlides(tray, scroll, true);
  useSlides(detail, turn, !!card);
  function close() {
    onCancel();
    requestAnimationFrame(() => {
      const source = tray.current?.children[index] as HTMLElement | undefined;
      source?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      source?.focus({ preventScroll: true });
    });
  }

  return <>
    <div className="hand-heading">
      <h2>{onRedraw?<button type="button" className="redraw-link" onClick={()=>setExchange([])}>{ru?'Заменить':'Redraw'} ↻</button>:c.hand}</h2>
      {exchange&&onRedraw&&createPortal(<Modal title={ru?'Стартовая рука':'Opening hand'} className="redraw-modal" onClose={()=>setExchange(null)}>
        <p>{ru?'До первого действия можно один раз заменить любые карты. Они вернутся в колоду после обмена.':'Before your first action, swap any cards once. They return to the deck after the draw.'}</p>
        <div className="card-collection">{state.hand.map(id=><Card key={id} lang={lang} card={CARDS[id]} selected={exchange.includes(id)} onClick={()=>setExchange(exchange.includes(id)?exchange.filter(c=>c!==id):[...exchange,id])}/>)}</div>
        <button type="button" className="primary-button" disabled={!exchange.length} onClick={()=>{onRedraw(exchange);setExchange(null);}}>{ru?'Заменить':'Redraw'} · {exchange.length}</button>
      </Modal>,document.body)}
      <span className="focus-resource"><i>✦</i><b>{state.focus}</b><small>/5</small> {c.focus.toLowerCase()}</span>
      <span className="draw-count">{c.drawLeft} · {state.deckRemaining}</span>
      {(edges.previous || edges.next) && <div className="hand-navigation">
        <button type="button" disabled={!edges.previous} aria-controls="army-cards" aria-label={ru ? 'Предыдущие карты' : 'Previous cards'} onClick={() => scroll(-1)}>‹</button>
        <button type="button" disabled={!edges.next} aria-controls="army-cards" aria-label={ru ? 'Следующие карты' : 'Next cards'} onClick={() => scroll(1)}>›</button>
      </div>}
    </div>
    <div className="hand-cards" id="army-cards" ref={tray} onWheel={e => {
      if (e.deltaY && !e.deltaX && tray.current) tray.current.scrollLeft += e.deltaY;
    }}>
      {state.hand.map(id => <Card key={id} card={CARDS[id]} lang={lang} compact selected={selected === id}
        unavailable={!actions.some(action => action.type === 'card' && action.cardId === id)} onClick={() => onSelect(id)}/>)}
      {!state.hand.length && <span>{ru ? 'В руке нет карт' : 'Your hand is empty'}</span>}
    </div>
    {card && <div className={'card-target-panel '+card.rarity} tabIndex={-1} ref={detail}
      aria-label={card.name[lang]} role="group"
      onKeyDown={e => {
        if (e.target instanceof HTMLSelectElement) return;
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turn(e.key === 'ArrowLeft' ? -1 : 1); }
      }}>
      <div className="card-reading" key={card.id} aria-live="polite">
        <h3>{card.name[lang]} <small>{rarityNames[card.rarity][lang]}</small></h3>
        <p>{card.description[lang]}</p>
        {children}
      </div>
      <footer>
        {browse && <>
          <button type="button" className="turn-card" aria-label={ru ? 'Предыдущая карта' : 'Previous card'} onClick={() => turn(-1)}>‹</button>
          <span className="page-number">{index + 1}/{state.hand.length}</span>
          <button type="button" className="turn-card" aria-label={ru ? 'Следующая карта' : 'Next card'} onClick={() => turn(1)}>›</button>
        </>}
        <span className="pay-focus" aria-label={c.focus}>✦ {card.cost} / {state.focus}</span>
        <button type="button" className="primary-button" disabled={disabled} onClick={onApply}>{c.apply}</button>
        <button type="button" className="icon-button" onClick={close} aria-label={c.cancel}>×</button>
      </footer>
    </div>}
  </>;
}

// Cancel only a horizontal gesture. Otherwise the browser can consume the
// next tap to stop inertial scrolling, even if the tray has reached its edge.
function useSlides(ref: React.RefObject<HTMLDivElement | null>, page: (direction: number) => void, visible: boolean) {
  const change = useEffectEvent(page);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !visible) return;
    let origin: Touch | undefined;
    function start(e: TouchEvent) {
      origin = e.touches.length === 1 && !(e.target instanceof HTMLSelectElement) ? e.touches[0] : undefined;
    }
    function horizontal(touch: Touch) {
      if (!origin) return 0;
      const dx = origin.clientX - touch.clientX;
      return Math.abs(dx) > Math.abs(origin.clientY - touch.clientY) * 1.2 ? dx : 0;
    }
    function move(e: TouchEvent) {
      if (e.cancelable && Math.abs(horizontal(e.touches[0])) > 5) e.preventDefault();
    }
    function end(e: TouchEvent) {
      const dx = horizontal(e.changedTouches[0]);
      origin = undefined;
      if (Math.abs(dx) > 36) {
        if (e.cancelable) e.preventDefault();
        change(Math.sign(dx));
      }
    }
    element.addEventListener('touchstart', start, { passive: true });
    element.addEventListener('touchmove', move, { passive: false });
    element.addEventListener('touchend', end, { passive: false });
    return () => {
      element.removeEventListener('touchstart', start);
      element.removeEventListener('touchmove', move);
      element.removeEventListener('touchend', end);
    };
  }, [ref, visible]);
}
