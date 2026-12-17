import { DamageBadge } from './Damage';
import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { shadowThreats, bossCells, squareName, BOSSES } from '../core';
import { PieceIcon, BossIcon } from './PieceIcon';
import { copy } from './i18n';
import { battleFeedback } from './battleFeedback';
import { boardMarker, bossThreatAt, nextBoardSquare, shadowSources, squareLabel } from './boardHelpers';
import type { BoardProps } from './boardHelpers';
import { ShadowIcon } from './ShadowIcon';
import { useShadowMisses } from './useShadowMisses';
import './board.css';

export type { BoardProps } from './boardHelpers';

export function Board2D(p: BoardProps) {
  const [focus, setFocus] = useState(4);
  const [size, setSize] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const previous = useRef(p.state);
  const feedback = useMemo(() => battleFeedback(previous.current, p.state), [p.state]);
  const wave = useShadowMisses(feedback, !!p.reducedMotion);
  const lastPositions = useRef(new Map(p.state.units.map(u => [u.id, u.square ?? u.startSquare])));
  const body = bossCells(p.state.boss);
  const definition = BOSSES[p.state.boss.id];
  useEffect(() => {
    previous.current = p.state;
    p.state.units.forEach(u => { if (u.square !== null) lastPositions.current.set(u.id, u.square); });
  }, [p.state]);
  // Size the grid before the first lesson frame, alongside its controls.
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const width = box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      setSize(Math.max(0, Math.floor(Math.min(width, height))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const eclipseCells = p.state.events.find(e => e.type === 'eclipse')?.cells;
  const bossStyle: CSSProperties = {
    left: `${(p.state.boss.anchor % 8) * 12.5}%`,
    top: `${(8 - Math.floor(p.state.boss.anchor / 8) - definition.height) * 12.5}%`,
    width: `${definition.width * 12.5}%`, height: `${definition.height * 12.5}%`,
  };
  return <div ref={host} className={`board-flat-wrap board-theme-${p.theme ?? 'ivory'} ${p.reducedMotion ? 'board-reduced' : ''} ${size > 0 && size < 280 ? 'board-compact' : ''}`} role="group" aria-label={copy[p.lang].board}>
    <div className="board-flat-frame" style={{ width: size || undefined, height: size || undefined, '--cell-size': `${size / 8}px` } as CSSProperties}>
      <div ref={grid} className="board-flat" role="grid" aria-label={copy[p.lang].board} aria-rowcount={8} aria-colcount={8} aria-disabled={!!p.disabled} data-testid="board-2d">
        {Array.from({ length: 8 }, (_, row) => <div role="row" aria-rowindex={row + 1} className="board-row" key={row}>
          {Array.from({ length: 8 }, (_, file) => {
            const sq = (7 - row) * 8 + file;
            const unit = p.state.units.find(u => u.square === sq);
            const target = p.targets.includes(sq), attack = p.attackTargets.includes(sq);
            const threat = bossThreatAt(p, sq), fire = p.state.fire.includes(sq);
            return <button type="button" role="gridcell" key={sq} data-square={squareName(sq)} aria-colindex={file + 1}
              data-shadow-pawn={p.state.shadowPawns?.includes(sq) || undefined} data-shadow-threat={shadowSources(p.state, sq).length > 0 || undefined}
              aria-label={squareLabel(p, sq)} aria-selected={unit?.id === p.selected} tabIndex={focus === sq ? 0 : -1}
              className={['square', (7 - row + file) % 2 ? 'light' : 'dark', target ? 'legal' : '', attack ? 'attack-target' : '', threat ? 'threat' : '', fire ? 'burning' : '', unit?.id === p.selected ? 'unit-selected' : '', body.includes(sq) ? 'boss-square' : '', p.guideSquares?.includes(sq) ? 'guide-square' : ''].join(' ')}
              onFocus={() => setFocus(sq)} onClick={() => !p.disabled && p.onSquare(sq)}
              onKeyDown={event => {
                const next = nextBoardSquare(sq, event.key, event.ctrlKey || event.metaKey);
                if (next !== null) {
                  event.preventDefault(); setFocus(next);
                  grid.current?.querySelector<HTMLButtonElement>(`[data-square="${squareName(next)}"]`)?.focus();
                }
              }}>
              {(threat || fire) && <span className="threat-pattern" aria-hidden="true"/>}
              {eclipseCells?.includes(sq) && <span className="eclipse-afterimage" aria-hidden="true"/>}
              {p.state.shadowPawns?.includes(sq) && <span className="flat-shadow-pawn" aria-hidden="true"><ShadowIcon/></span>}
              {fire && <span className="flat-fire" aria-hidden="true">♨</span>}
            </button>;
          })}
        </div>)}
        {Boolean(p.state.shadowPawns?.length) && <svg className="shadow-arrows" viewBox="0 0 800 800" aria-hidden="true" focusable="false">
          {p.state.shadowPawns!.flatMap(square => shadowThreats(square).map(target => {
            const right = target % 8 > square % 8;
            return <path key={square + '-' + target} data-shadow-arrow={squareName(square) + '-' + squareName(target)}
              transform={`translate(${(square % 8 + .5) * 100} ${(7.5 - Math.floor(square / 8)) * 100}) rotate(${right ? -45 : 45})`}
              d="M-3.5 26H3.5V76H14L0 98L-14 76H-3.5Z"/>;
          }))}
        </svg>}
        <div className={`flat-boss-footprint ${p.state.intent.rest ? 'resting' : ''} ${p.state.boss.armor === 0 ? 'unarmoured' : ''} ${p.state.boss.hp <= 0 ? 'defeated' : ''}`} style={bossStyle} aria-hidden="true" data-boss={p.state.boss.id}>
          <span className="boss-ground-seal"/>
          <BossIcon id={p.state.boss.id} className="flat-boss" stretch/>
          {feedback && (feedback.bossDamage > 0 || feedback.bossArmor > 0) && <span key={p.state.revision} className={`flat-impact boss-impact ${feedback.bossArmorBroken ? 'armour-broken' : ''}`}>{feedback.bossDamage ? `−${feedback.bossDamage}` : `⬡ −${feedback.bossArmor}`}</span>}
        </div>
        <div className="flat-army-layer" aria-hidden="true">
          {p.state.units.map(unit => {
            const square = unit.square ?? lastPositions.current.get(unit.id) ?? unit.startSquare;
            const effect = feedback?.units[unit.id];
            const position = { left: `${square % 8 * 12.5}%`, top: `${(7 - Math.floor(square / 8)) * 12.5}%` };
            const health = <span className="unit-health" data-health-for={unit.id}><b>{unit.hp}</b>{unit.burn && <em className="burn-counter">♨{unit.burn}</em>}{unit.shield > 0 && <em>⬡{unit.shield}</em>}{unit.invulnerable > 0 && <em>◇{unit.invulnerable}</em>}<i style={{ '--health': `${Math.max(0, unit.hp / unit.maxHp) * 100}%` } as CSSProperties}/></span>;
            return <Fragment key={unit.id}>
              <div className={`flat-piece-position ${unit.hp <= 0 ? 'fallen' : ''}`} style={position}>
                <span className={['flat-unit', unit.activated ? 'activated' : '', unit.invulnerable ? 'immune' : '', unit.shield ? 'shielded' : '', p.selected === unit.id ? 'selected' : ''].join(' ')}>
                  <PieceIcon kind={unit.type} scale={unit.type === 'P' ? pawnScale('colossus', '2d') : 1}/>
                  {p.lessonBadges && health}
                  {unit.activated && <span className="activated-dot">✓</span>}
                  {unit.attackBonus > 0 && <span className="unit-boost">+{unit.attackBonus}</span>}
                  {effect && (effect.damage > 0 || effect.absorbed > 0 || effect.promotion) && <span key={p.state.revision} className={`flat-impact ${effect.damage ? 'wound' : 'ward'} ${effect.promotion ? 'promotion' : ''}`}>{effect.promotion ? '✦' : effect.damage ? `−${effect.damage}` : `⬡ ${effect.absorbed}`}</span>}
                </span>
              </div>
              {!p.lessonBadges && unit.hp > 0 && <div className="health-position" style={position}>{health}</div>}
            </Fragment>;
          })}
        </div>
        {wave?.shadowMisses.map(({from, to}) => <div key={wave.key + '-' + from} className="shadow-flight" aria-hidden="true"
          data-shadow-flight={squareName(from) + '-' + squareName(to)} style={{
            left: (from % 8) * 12.5 + '%', top: (7 - Math.floor(from / 8)) * 12.5 + '%',
            '--flight-x': (to % 8 - from % 8) * 100 + '%',
          } as CSSProperties}>
          <div className="shadow-flight-arc"><ShadowIcon/><i className="shadow-cinders"/></div>
        </div>)}
        <div className="loss-layer" aria-hidden="true">
          {Object.entries(p.losses ?? {}).map(([key, value]) => value && <span key={key} style={{
            left: (Number(key) % 8 + .84) * 12.5 + '%', top: (7.25 - Math.floor(Number(key) / 8)) * 12.5 + '%',
          }}><DamageBadge square={Number(key)} value={value} lang={p.lang}/></span>)}
        </div>
        <div className="board-marker-layer" aria-hidden="true">
          {Array.from({ length: 64 }, (_, square) => {
            const marker = boardMarker(p, square);
            return marker && <span key={square} className={`board-marker marker-${marker}`} data-marker={marker} data-marker-square={squareName(square)} style={{ left: `${square % 8 * 12.5}%`, top: `${(7 - Math.floor(square / 8)) * 12.5}%` }}>
              <svg viewBox="0 0 100 100">
                {marker === 'move' ? <><circle className="marker-outer" cx="50" cy="50" r="19"/><circle className="marker-inner" cx="50" cy="50" r="13"/></> : <>
                  <path className="marker-shadow" d={marker === 'guide' ? 'M8 34V8H34 M66 8H92V34 M92 66V92H66 M34 92H8V66' : 'M8 8H92V92H8Z'}/>
                  <path className="marker-line" d={marker === 'guide' ? 'M8 34V8H34 M66 8H92V34 M92 66V92H66 M34 92H8V66' : 'M8 8H92V92H8Z'}/>
                  {marker === 'attack' && <path className="marker-attack-notch" d="M38 8L50 20L62 8 M38 92L50 80L62 92"/>}
                </>}
              </svg>
            </span>;
          })}
        </div>
      </div>
      <div className="flat-coordinates" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => <span key={`file-${i}`} className="flat-file-label" style={{ left: `${(i + .5) * 12.5}%` }}>{String.fromCharCode(97 + i)}</span>)}
        {Array.from({ length: 8 }, (_, i) => <span key={`rank-${i}`} className="flat-rank-label" style={{ top: `${(i + .5) * 12.5}%` }}>{8 - i}</span>)}
      </div>
    </div>
  </div>;
}
