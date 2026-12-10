import { memo, useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';
import type { TerritoryMap } from '@iva-games/district/territorial';
import { coastPath, territoryCoastLoops } from './territorialBoardGeometry';
import { rotatePoint } from './territorialCamera';
import type { BoardCamera, CameraPoint } from './territorialCamera';

export const chartColors = { wood: '#54876b', brick: '#cd8561', grain: '#e8be5e', wool: '#a9bd7a', ore: '#96a9b0', bare: '#ddbd94' };

export const ChartMiniature = memo(function ChartMiniature({ map, children, svgRef }: {
  map: TerritoryMap; children?: ReactNode; svgRef?: RefObject<SVGSVGElement | null>;
}) {
  const shoreline = useMemo(() => territoryCoastLoops(map).map(coastPath).join(' '), [map]);
  const shapes = useMemo(() => {
    const nodes = new Map(map.nodes.map(node => [node.id, node]));
    return map.tiles.map(tile => <polygon key={tile.id} fill={chartColors[tile.resource ?? 'bare']}
      points={tile.nodeIds.map(id => { const p = nodes.get(id)!; return p.x + ',' + p.y; }).join(' ')} />);
  }, [map]);
  return <svg ref={svgRef} className="territorial-map-thumb" viewBox={`0 0 ${map.width} ${map.height}`} aria-hidden="true" focusable="false">
    <path d={shoreline} fill="#b3d4c2" stroke="#76a89b" strokeWidth="17" strokeLinejoin="round" fillRule="evenodd"/>
    <path d={shoreline} fill="#f3ddb0" stroke="#f3ddb0" strokeWidth="7" strokeLinejoin="round" fillRule="evenodd"/>
    <g stroke="#796f5544" strokeWidth="1.5" strokeLinejoin="round">{shapes}</g>
    {children}
  </svg>;
});

export function ChartNavigator({ map, camera, viewBox, lang, center }: {
  map: TerritoryMap; camera: BoardCamera; viewBox: string; lang: 'ru' | 'en'; center: (point: CameraPoint) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const clip = useId();
  const [left, top, width, height] = viewBox.split(' ').map(Number);
  const corners = [[left,top],[left+width,top],[left+width,top+height],[left,top+height]].map(([x,y]) => {
    const offset = rotatePoint({x:x - camera.x, y:y - camera.y}, -camera.angle);
    return (camera.x + offset.x) + ',' + (camera.y + offset.y);
  }).join(' ');
  function pick(event: MouseEvent<HTMLButtonElement>) {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return;
    if (event.detail === 0) { center({ x: map.width / 2, y: map.height / 2 }); return; }
    center(new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()));
  }
  function move(event: KeyboardEvent<HTMLButtonElement>) {
    const directions: Record<string, number[]> = { ArrowRight:[1,0], ArrowLeft:[-1,0], ArrowUp:[0,-1], ArrowDown:[0,1] };
    const delta = directions[event.key];
    if (!delta) return;
    event.preventDefault();
    center({x: camera.x + delta[0] * width * .25, y: camera.y + delta[1] * height * .25});
  }
  const label = lang === 'ru' ? 'Мини-карта. Нажмите на место или используйте стрелки, чтобы переместить обзор.' : 'Minimap. Choose a place or use the arrow keys to move the view.';
  return <button type="button" className="tb-minimap" aria-label={label} title={label} onClick={pick} onKeyDown={move}>
    <ChartMiniature map={map} svgRef={svg}>
      <defs><clipPath id={clip}><rect width={map.width} height={map.height}/></clipPath></defs>
      <g clipPath={`url(#${clip})`}><polygon points={corners} fill="#fff9dc" fillOpacity=".14" stroke="#fff9dc" strokeWidth="2" vectorEffect="non-scaling-stroke" /></g>
    </ChartMiniature>
  </button>;
}

export function ChartHint({ text }: { text: string }) {
  const hint = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = hint.current!;
    const shell = element.closest<HTMLElement>('.territory-map-shell')!;
    const tools = shell.querySelector('.territory-map-tools');
    const selectors = [
      '.ta-trade-entries', '.ta-cards > summary', '.ta-card-panel', '.ta-trade-window', '.ta-offers-panel', '.ta-map-required',
      '.tb-navigation', '.tb-minimap', '.tb-context', '.tb-expand-map', '.territory-map-title', '.district-clear-resource', '.tb-area-caption',
    ].join(',');
    function position() {
      const area = shell.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const gap = 8;
      const obstacles = Array.from(shell.querySelectorAll(selectors))
        .filter(control => getComputedStyle(control).visibility !== 'hidden')
        .map(control => control.getBoundingClientRect()).filter(rect => rect.width && rect.height)
        .sort((a, b) => b.bottom - a.bottom);
      for (const left of [area.left + gap, area.right - gap - bounds.width]) {
        let bottom = area.bottom - gap;
        for (const rect of obstacles) {
          if (left + bounds.width + gap <= rect.left || left >= rect.right + gap) continue;
          if (bottom > rect.top - gap && bottom - bounds.height < rect.bottom + gap) bottom = rect.top - gap;
        }
        if (bottom - bounds.height < area.top + gap) continue;
        element.style.left = (left - area.left) + 'px';
        element.style.bottom = (area.bottom - bottom) + 'px';
        element.style.visibility = 'visible';
        return;
      }
      // An open sheet can fill a very short map. A stale board label must not cover its controls.
      element.style.visibility = 'hidden';
    }
    const resize = new ResizeObserver(position);
    resize.observe(shell);
    resize.observe(element);
    const changes = new MutationObserver(position);
    changes.observe(element.parentElement!, { childList: true });
    if (tools) changes.observe(tools, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open'] });
    position();
    return () => { resize.disconnect(); changes.disconnect(); };
  }, [text]);
  return <span ref={hint} className="tb-tip tb-board-hint" aria-hidden="true">{text}</span>;
}

export function BuildIllustration({ kind }: { kind: 'land' | 'sea' | 'settle' | 'upgrade' | 'card' }) {
  return <svg className="district-build-art" viewBox="0 0 40 34" fill="none" stroke="#3b514c" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    {kind === 'land' && <><path d="m3 24 11-7 9 2 11-10 4 3-13 13-9-2-9 6Z" fill="#c69e6e"/><path d="m7 24 8-4 9 2 10-10" stroke="#fbdf99" strokeDasharray="3 3"/><path d="M8 22v-6m-2 2 4-2m20-1V8m-2 2 4-2"/></>}
    {kind === 'sea' && <><path d="M3 28q4-3 8 0t8 0 8 0 8 0" stroke="#628c8c"/><path d="m6 22 28-2-6 7H13Z" fill="#bb754f"/><path d="M20 5v17m-2-15L8 20h10Z" fill="#e1ae61"/><path d="m22 8 9 10-9 1Z" fill="#f4ead1"/></>}
    {(kind === 'settle' || kind === 'upgrade') && <>{kind === 'upgrade' && <g transform="translate(-1 -4)"><path d="m6 17 7-5 7 3v10l-7 4-7-3Z" fill="#dec391"/><path d="m4 17 4-8 6-2 8 9-9 4Z" fill="#4a8880"/></g>}<path d="m10 17 10-5 12 5v10l-11 5-11-5Z" fill="#f4d8a1"/><path d="m21 21 11-4v10l-11 5Z" fill="#cbaa7b"/><path d="m8 17 6-10 8-3 12 12-13 6Z" fill={kind==='upgrade'?'#477e76':'#c96e4b'}/><path d="m8 17 6-10 7 15Z" fill="#e4b885"/><path d="m14 23 3 1v5l-3-1Zm11-1 3-1v3l-3 1Z" fill="#4d6460" strokeWidth=".8"/></>}
    {kind === 'card' && <><path d="m8 6 18-3 5 24-18 4Z" fill="#bd9467"/><path d="m13 5 18 2-3 24-18-2Z" fill="#f1dfad"/><path d="m16 9 11 1-2 16-11-1Z" fill="#36766e"/><path d="m20 12 1 4 4 1-4 1-2 5-1-5-3-2 4-1Z" fill="#ffdf91" stroke="none"/></>}
  </svg>;
}
