import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import type { TerritoryBlockade, TerritoryMap, TerritoryView } from '@iva-games/district/territorial';
import { coastalHeathForms, distanceToRoad, houseOutline, roadHitLine, coastPath as traceCoast, territoryCoastLoops } from './territorialBoardGeometry';
import { ChartHint, ChartNavigator } from './DistrictCartography';
import { TerritorialCoast } from './TerritorialCoast';
import { cameraZoom, rotatePoint } from './territorialCamera';
import { useTerritorialCamera } from './useTerritorialCamera';
import './territorial-board.css';

export type BoardSelection = { kind: 'tile' | 'node' | 'edge'; id: string };
export type TerritorialSelection = BoardSelection;
type Point = { x: number; y: number };
type Terrain = 'wood' | 'brick' | 'grain' | 'wool' | 'ore' | 'bare';
interface BoardProps {
  map: TerritoryMap;
  lang: 'ru' | 'en';
  buildings: Record<string, { ownerId: string; level: 1 | 2 }>;
  routes: Record<string, string>;
  players: { participantId: string; seatIndex: number; displayName: string }[];
  blockedTileId: string | null;
  selection: BoardSelection | null;
  onSelect: (target: BoardSelection, point?: Point) => void;
  contextActions?: ReactNode;
  contextSite?: string;
  candidates?: readonly string[];
  tradeControls?: boolean;
  resourceFocus?: TerritoryMap['tiles'][number]['resource'];
  newsArea?: { sectorId: string; kind: 'risk' | 'applied' } | null;
  rolledTileIds?: readonly string[];
  highlightedRoadIds?: readonly string[];
  blockade?: TerritoryBlockade | null;
  blockMode?: boolean;
  activeEffects?: TerritoryView['activeEffects'];
}

const terrainNames = {
  wood: ['Лес', 'Forest'], brick: ['Глиняный карьер', 'Clay pit'], grain: ['Пашня', 'Cropland'],
  wool: ['Пастбище', 'Pasture'], ore: ['Рудник', 'Mine'], bare: ['Пустошь', 'Heath']
} as const;
const terrainPaint = {
  wood: ['#97bb70', '#55855e'], brick: ['#e6a576', '#c37b55'], grain: ['#eed57e', '#c6ad58'],
  wool: ['#b5ce87', '#83a76e'], ore: ['#b9b9ac', '#8d9c98'], bare: ['#f4d5b0', '#dbad90']
} as const;
const coastalTerrainPaint = {
  wood: ['#79aa7e', '#4c866a'], brick: ['#e7ac83', '#c77d5e'], grain: ['#f2d479', '#cba54a'],
  wool: ['#bdd78c', '#89b16c'], ore: ['#b9c4c0', '#829ba0'], bare: ['#f6dec2', '#d9a98f'],
} as const;
const ownerColors = ['#ca4e37', '#2867a8', '#79498f', '#2c7954'];
const asPoints = (points: Point[]) => points.map(({ x, y }) => x + ',' + y).join(' ');
const keyOf = (s: BoardSelection) => s.kind + ':' + s.id;

function TerrainArt({ kind, heathForm }: { kind: Terrain; heathForm: number }) {
  switch (kind) {
    case 'wood': return <g>
      <path d="M-32 6q7-12 18-11 13-9 24-2l18 11-22 6Z" fill="#578764"/>
      {[[-20,-1,.78],[-6,-6,.94],[9,-4,.79],[19,2,.63],[-13,4,.9],[3,4,1]].map(([x,y,size],i) =>
        <g key={i} transform={`translate(${x} ${y}) scale(${size})`}><ellipse cx="3" cy="3" rx="8" ry="2.5" fill="#355b46" opacity=".55"/>
          <path d="M-1 4v-8h2v8Z" fill="#805d40"/><path d="m0-23-6 10 3-1-6 8 4-1-5 7 11 2 9-3-5-7 3 1-6-9 2 1Z" fill="#285a48"/>
          <path d="m0-23-6 10 4-1-6 8 5-2-6 8 7-2 3-6-3 1 4-9-3 1Z" fill="#79a16c"/>
        </g>)}
      <path d="m14 7 9-4 4 2-9 5Z" fill="#ad8153"/><ellipse cx="16" cy="8" rx="2.6" ry="2" fill="#f3cb85"/>
    </g>;
    case 'brick': return <g strokeLinejoin="round">
      <path d="m-31-3 12-10 15-1 12-7 19 6-7 9-11 2-9 6-19 2Z" fill="#a45b40"/>
      <path d="m-31-3 12-12 14-1 12-7 21 7-12 2-9-3-10 6-14 1Z" fill="#f1bc86"/>
      <path d="m-28 3 12-6 15-1 12-7 9-1-7 8-11 5-18 2-9 6Z" fill="#c67b52"/>
      <path d="m-27 4 11-8 15-1 12-7 9 2-10 2-10 6-15 2Z" fill="#ffce91"/>
      {[[-9,6],[1,8],[9,4]].map(([x,y],i) => <g key={i} transform={`translate(${x} ${y})`}><path d="m0-3 6-3 7 3-6 4Z" fill="#ffc28b"/><path d="m0-3 7 3v5L0 2Z" fill="#b65c3f"/><path d="m7 0 6-3v5l-6 3Z" fill="#8f4e3a"/></g>)}
    </g>;
    case 'grain': return <g>
      <path d="m-33 0 19-12 35 6 8 7-29 10Z" fill="#b18b40"/><path d="m-33-2 20-12 34 6 8 7-29 9Z" fill="#dfb84c"/>
      <path d="m-29 0 20-12m-13 14 20-13M-15 3 3-9m-11 15L12-8M0 7l19-12" stroke="#f9de84" strokeWidth="2"/>
      <path d="m0 0 3-16 8-2 6 17-8 5Z" fill="#f8eaca" stroke="#947444" strokeWidth=".8"/><path d="m9 4 8-5-6-17Z" fill="#caac76"/>
      <path d="m1-15 5-9 7 2 2 7-6 2Z" fill="#97543a"/><path d="M7 1v-5l3-1v5Z" fill="#715b42"/>
      <g transform="translate(6 -15) rotate(32)" stroke="#745c43" strokeWidth="1.15" fill="#fff1cd">
        {[0,90,180,270].map(angle => <g key={angle} transform={`rotate(${angle})`}><path d="M0-1v-13h3v9H0"/><path d="M0-10h3m-3 3h3" strokeWidth=".65"/></g>)}<circle r="1.5" fill="#6a5842"/>
      </g>
    </g>;
    case 'wool': return <g>
      <path d="M-33 2q10-14 24-9 18-12 36-4-10 0-23 8-17-4-37 5Z" fill="#81a566"/>
      <path d="M-23 5q14-7 28-4m6-11q8-4 14-2" stroke="#d4d69a" strokeWidth="1.4" fill="none"/>
      {[[-13,-7,1],[9,-4,.84],[-3,4,.74]].map(([x,y,size],i) => <g key={i} transform={`translate(${x} ${y}) scale(${size})`}>
        <ellipse cx="3" cy="4" rx="8" ry="2" fill="#78905c"/><path d="M-4 1v4m7-3v3" stroke="#555849" strokeWidth="2"/>
        <path d="M-7 0q-3-4 1-5 1-4 5-3 3-2 5 1 5 0 4 5 0 5-7 5-5 1-8-3Z" fill="#fff5d8" stroke="#a9a282" strokeWidth=".7"/>
        <path d="m5-4 4-.5 2 2-1 4-3-1Z" fill="#4d554c"/>
      </g>)}
    </g>;
    case 'ore': return <g strokeLinejoin="round">
      <path d="m-30 6 12-23 8 6L1-27l9 9 5-3L30 4 5 10Z" fill="#647f85"/>
      <path d="m-30 6 12-23-1 9-4 3-1 5Zm18-2L1-27l3 9-4 5-1 7-4-2Z" fill="#d2d7c6"/>
      <path d="m1-27 9 9 5-3L30 4 18 2 13-9l-3 3-6-12Z" fill="#8ea3a4"/>
      <path d="m-3 4 5-12 12 1 7 11-19 5Z" fill="#6f7469"/><path d="m2 6 1-11 11 1 4 9Z" fill="#394e4e"/>
      <path d="m1 6 1-12 13 1 3 10m-15-9 11 1" stroke="#cda671" strokeWidth="2" fill="none"/>
      <path d="m6 3-7 6m12-6-7 7" stroke="#ad987e" strokeWidth="1.2"/>
    </g>;
    case 'bare':
      if (heathForm === 2) return <g className="tb-heath-art" strokeLinejoin="round">
        <path d="m-26 8 16-8 9 1 13-6 13 9-14 9-20 1Z" fill="#c89777"/>
        <path d="M-18 9-12-9l7-4 11 2 6 4 4 14-7-2-3-11-7-2-4 3-3 12Z" fill="#ae7454"/>
        <path d="m-12-9 7-5 13 2 6 6-8-1-9-3Z" fill="#f8d4a3"/>
        <path d="m-15 1 5-2m-4 5 5-2m17-5 5 1m-5 3 7 2" fill="none" stroke="#dfa775" strokeWidth="1.7"/>
        <path d="m-23 12 11-2 6 2m6 1 8-2 8 1" fill="none" stroke="#f6ddb1" strokeWidth="1.4"/>
      </g>;
      if (heathForm === 3) return <g className="tb-heath-art" strokeLinejoin="round">
        <path d="m-29 8 14-10 12 2 11-6 20 6-14 11-18 3Z" fill="#c79882"/>
        <path d="m-21 6 9-9 11 1 3 6-10 7Zm23 0 8-10 9 1 6 4-12 7Z" fill="#f5e4cb"/>
        <path d="m-20 8 12 4 11-6m1 1 10 3 11-7" fill="none" stroke="#b78269" strokeWidth="1.8"/>
        <path d="m-9 0 4 3-2 4m17-9 2 3 5 1m-25 13 10-2 6 2" fill="none" stroke="#d4b49e" strokeWidth="1.2"/>
      </g>;
      return <g className="tb-heath-art" strokeLinejoin="round">
      <path d="M-31 10q9-11 19-9l13 4 14-9q7-3 14 1-7 2-13 8L2 15q-16-5-33-5Z" fill="#cc9a79"/>
      <path d="M-31 10q12-14 21-12 6 1 13 6L-9 2q-8 0-22 8Z" fill="#fbe5bc"/>
      <path d="M0 12q9-9 19-14 6-3 12-1-9 1-15 7L6 13Z" fill="#f7d4a3"/>
      <g fill="none" strokeLinecap="round">
        <path d="m0 4 1-8-3-7m3 8 6-5 2-6M0-6l-6-2-2-5m13 7 5 1 4-3" stroke="#84583f" strokeWidth="2.8"/>
        <path d="m0 4 1-7m1 0 5-5" stroke="#b5855d" strokeWidth="1.2"/>
        <path d="m-19 14 7-2 6 2 6-1m-6 1 2 4m12-4 7-3 5 1" stroke="#a47b65" strokeWidth="1.1"/>
        <path d="M-21 6q5-4 10-4m25 7 6-3" stroke="#fbe6bf" strokeWidth="1.2"/>
      </g>
    </g>;
  }
}

// Terrain variation uses only the published address. It carries no match entropy.
function TerrainDetail({ kind, variant }: { kind: Terrain; variant: number }) {
  const x = variant % 2 === 0 ? -22 : 21;
  return <g transform={`translate(${x} ${variant % 3 === 0 ? 6 : 1})`} opacity=".85">
    {kind === 'wood' && <g><path d="m-5 1 6-3 4 2-6 3z" fill="#966f45"/><path d="m-6-1 6-3 5 2-6 3z" fill="#b18a52"/><ellipse cx="-4.5" cy=".5" rx="1.9" ry="1.5" fill="#e0bd81"/></g>}
    {kind === 'brick' && <g fill="#a76748" stroke="#deaa77" strokeWidth=".7"><path d="m-4-1 5-2 4 2-4 2z"/><path d="m-7 2 5-2 4 2-4 2z"/><path d="m0 3 5-2 4 2-4 2z"/></g>}
    {kind === 'ore' && <g><path d="m-5 2 4-6 4-1 5 7-7 3z" fill="#7e8c83"/><path d="m-5 2 4-6 4-1-2 4-1 2z" fill="#c2c6b6"/></g>}
    {kind === 'grain' && <g fill="none" stroke="#967b38" strokeLinecap="round"><path d="m-3 4 2-8m2 7 3-7m-2 4 2-.5m-4-.5-2-2m2 1 2-2" strokeWidth="1.2"/></g>}
    {kind === 'wool' && <g fill="none" stroke="#6e8f60" strokeWidth="1.4" strokeLinecap="round"><path d="m-4 2 3-2m-1 2 4-1m2-2 2-1"/></g>}
  </g>;
}

function House({ level, color, seat }: { level: number; color: string; seat: number }) {
  return <g className="tb-house" pointerEvents="none">
    <ellipse cx="2" cy="3.7" rx={level===2?13:10} ry="4.7" fill="#273f39" opacity=".35"/>
    <path className="tb-house-outline" d={houseOutline(level)} />
    {level === 2 && <g transform="translate(-6 -2)"><path d="m-5-10 7-3 6 3v9L1 2-5-1z" fill="#dbc399" stroke="#495650" strokeWidth="1"/><path d="m-6-10 3-6 7-3 5 8-7 3z" fill={color} stroke="#495650" strokeWidth="1"/><path d="M-1-8v3m4-5v3" stroke="#556266" strokeWidth="1.8"/></g>}
    <path d="M-8-8 0-11 9-7V1L1 5-8 1z" fill="#f4dfae" stroke="#435654" strokeWidth="1"/>
    <path d="M1-4 9-7V1L1 5z" fill="#c0aa84"/>
    <path d="m-10-8 5-9 8-3 8 11-10 5z" fill={color} stroke="#3b4b4f" strokeWidth="1.3"/>
    <path d="m-10-8 5-9 6 13z" fill="#fff0c8" opacity=".5"/>
    <path d="M-5-5v3m3-2v3" stroke="#615e50" strokeWidth="1.8"/>
    <text x="4.9" y=".8" transform="rotate(-12 5 0)" textAnchor="middle" fontSize="5.8" fontWeight="900" fill="#263f42">{seat+1}</text>
  </g>;
}

type PortResource = TerritoryMap['ports'][number]['resource'];
const harborCargoPaint = { wood: '#9bc592', brick: '#edab80', grain: '#f2cc65', wool: '#d0dfa3', ore: '#b0c1c5' };
function HarborCargo({ resource }: { resource: PortResource }) {
  switch (resource) {
    case 'wood': return <path d="m0-5-4 6h2l-2 2h3v2h2V3h3L2 1h2Z" fill="#37674d"/>;
    case 'brick': return <g fill="#a2553e" stroke="#f4c2a1" strokeWidth=".65"><path d="m-5 0 5-3 5 2-5 3Zm0 1 5 2 5-3v3L0 6l-5-2Z"/></g>;
    case 'grain': return <g stroke="#886528" strokeWidth="1.1" fill="#b78b31"><path d="m-3 5 6-10" fill="none"/>
      <path d="m-2 3-2-4 3 1Zm2-4V-5l2 2ZM0 2l4-3-1 3Z"/></g>;
    case 'wool': return <g fill="#fff9de" stroke="#7e805f" strokeWidth=".85"><path d="M-4 2q-3-3 0-5 2-3 4-1 3-3 5 1 2 2-1 4-3 3-8 1Z"/>
      <circle cx="4" cy="0" r="1.6" fill="#62694e"/></g>;
    case 'ore': return <g><path d="m-5 3 3-6 3-2 4 6-3 3Z" fill="#566b74"/><path d="m-2-3 3-2 1 3-3 3Z" fill="#e0e5db"/></g>;
    default: return <g stroke="#dff1df" strokeWidth="1.4" fill="none"><path d="M0-3v7m-4-4q0 3 4 4 4-1 4-4m-7-2h6"/>
      <circle cy="-4" r="1.2"/></g>;
  }
}
function Port({ resource, angle }: { resource: PortResource; angle?: number }) {
  if (angle !== undefined) {
    const x = Math.cos(angle) * 21, y = Math.sin(angle) * 21;
    return <g className="tb-harbor" strokeLinecap="round">
      <g transform={`rotate(${angle * 180 / Math.PI})`}>
        <path d="M3-2.5H20M3 2.5H20" stroke="#71503b" strokeWidth="2.8"/>
        <path d="M7-3v6m5-6v6m5-6v6" stroke="#e5ba80" strokeWidth="2.3"/>
      </g>
      <g transform={`translate(${x} ${y})`}>
        <rect x="-13" y="-7" width="26" height="14" rx="4.2" fill={resource ? '#fff5da' : '#26596c'} stroke="#28576a" strokeWidth="2"/>
        <rect x="-12.5" y="-6.5" width="25" height="13" rx="4" fill="none" stroke="#fff0ce" strokeWidth="1"/>
        <g transform="translate(-7 0)">
          {resource && <circle r="5.1" fill={harborCargoPaint[resource]}/>}
          <HarborCargo resource={resource}/>
        </g>
        <text x="4.5" y="3" textAnchor="middle" fontSize="8.1" fontWeight="800" fill={resource ? '#303e3d' : '#fff1cd'}>{resource ? '2:1' : '3:1'}</text>
      </g>
    </g>;
  }
  return <g pointerEvents="none" strokeLinecap="round"><path d="M-1 1 10 6M1-2l11 6" stroke="#765e48" strokeWidth="3"/><path d="m3 0-1 4m4-2-1 4m4-2-1 4" stroke="#d5a873" strokeWidth="2"/><circle cx="12" cy="8" r="5.5" fill={resource?'#265e6b':'#326e80'} stroke="#f3e2b8" strokeWidth="1"/><path d="M12 5v6m-3-3q3 5 6 0m-5-2h4" fill="none" stroke="#fff1cc" strokeWidth="1.15"/></g>;
}

export function TerritorialBoard({ map, lang, buildings, routes, players, blockedTileId, selection, onSelect, contextActions, contextSite, candidates, resourceFocus, tradeControls = false, newsArea, rolledTileIds, highlightedRoadIds, blockade, blockMode, activeEffects = [] }: BoardProps) {
  const ru = lang === 'ru';
  const uid = useId().replace(/:/g, '');
  const [mapOnly, setMapOnly] = useState(false);
  const { svg, camera, pixelsPerUnit, viewBox, suppressClick, handleDown, handleMove, finishDrag, moveCamera, reveal, fitBoard, centerOn } = useTerritorialCamera(map.width, map.height, tradeControls && !mapOnly);
  const artwork = useRef<SVGGElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [focusKey, setFocusKey] = useState<string>('');
  const [hoverLabel, setHoverLabel] = useState('');
  const expandButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mapOnly) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        setMapOnly(false);
        expandButton.current?.focus();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [mapOnly]);
  function inspect(selection: BoardSelection, point?: Point) {
    setMapOnly(false);
    onSelect(selection, point);
  }
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement === svg.current?.closest('.territory-match'));
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, [svg]);
  const toggleFullscreen = async () => {
    const target = svg.current?.closest('.territory-match');
    if (!target) return;
    setFullscreenError(false);
    try {
      if (document.fullscreenElement === target) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch { setFullscreenError(true); }
  };

  const nodeMap = useMemo(() => new Map(map.nodes.map(node => [node.id,node])), [map.nodes]);
  const ports = useMemo(() => new Map(map.ports.map(port => [port.nodeId,port])), [map.ports]);
  const portAngles = useMemo(() => {
    const bearings = new Map<string, number>();
    if (map.projection !== 'regular-hex') return bearings;
    const terrain = new Map(map.tiles.map(tile => [tile.id, tile]));
    for (const port of map.ports) {
      const node = nodeMap.get(port.nodeId)!;
      const land = node.tileIds.map(id => terrain.get(id)!);
      const dx = land.reduce((sum, tile) => sum + node.x - tile.x, 0);
      const dy = land.reduce((sum, tile) => sum + node.y - tile.y, 0);
      bearings.set(node.id, Math.atan2(dy, dx));
    }
    return bearings;
  }, [map, nodeMap]);
  const available = new Set(candidates);
  const rolled = new Set(rolledTileIds);
  const couponRoads = new Set(highlightedRoadIds);
  const heathForms = useMemo(() => coastalHeathForms(map), [map]);
  const coastLoops = useMemo(() => territoryCoastLoops(map), [map]);
  const coastPath = useMemo(() => coastLoops.map(traceCoast).join(' '), [coastLoops]);
  const tiles = useMemo(() => map.tiles.map(tile => ({...tile, points:asPoints(tile.nodeIds.map(id=>nodeMap.get(id)!))})), [map.tiles,nodeMap]);
  const [first, second] = tiles[0].nodeIds.map(id=>nodeMap.get(id)!);
  const unit = Math.hypot(first.x-second.x, first.y-second.y) / 42;
  // Road targets stay generous at play scale without swallowing hex centres in the overview.
  const roadHitWidth = Math.min(22, 24 * unit * pixelsPerUnit);
  const siteHitRadius = Math.max(7, Math.min(10, 8 / (unit * pixelsPerUnit)));
  const edges = useMemo(() => map.edges.map(edge => ({...edge,start:nodeMap.get(edge.a)!,end:nodeMap.get(edge.b)!})), [map.edges,nodeMap]);
  const roadHits = useMemo(() => new Map(edges.map(edge => [edge.id,
    roadHitLine(edge.start, edge.end, unit, siteHitRadius, buildings[edge.a]?.level, buildings[edge.b]?.level)])), [edges, unit, siteHitRadius, buildings]);
  const targets = useMemo(() => [
    ...map.nodes.map(node=>({kind:'node' as const,id:node.id,x:node.x,y:node.y})),
    ...edges.map(edge=>({kind:'edge' as const,id:edge.id,x:(edge.start.x+edge.end.x)/2,y:(edge.start.y+edge.end.y)/2})),
    ...tiles.map(tile=>({kind:'tile' as const,id:tile.id,x:tile.x,y:tile.y}))
  ],[map.nodes,edges,tiles]);
  const anchor = contextActions && selection ? targets.find(item => keyOf(item) === keyOf(selection)) : undefined;
  useLayoutEffect(() => {
    const popup = menu.current, surface = svg.current;
    if (!popup || !surface || !anchor) return;
    const board = popup.parentElement!;
    const toolbar = board.closest('.territory-map-shell')?.querySelector('.territory-map-tools');
    const controls = [board.querySelector('.tb-navigation'), board.querySelector('.tb-expand-map'), board.querySelector('.tb-minimap'), board.parentElement?.querySelector('.territory-map-title'), toolbar?.querySelector('.ta-trade-entries'),
      toolbar?.querySelector('.ta-cards > summary')];
    const position = () => {
      const matrix = artwork.current?.getScreenCTM();
      if (!matrix) return;
      const bounds = surface.getBoundingClientRect();
      const point = new DOMPoint(anchor.x, anchor.y).matrixTransform(matrix);
      const x = point.x - bounds.left, y = point.y - bounds.top;
      const visible = x >= 0 && x <= bounds.width && y >= 0 && y <= bounds.height;
      popup.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) return;
      const { offsetWidth: width, offsetHeight: height } = popup;
      const center = Math.max(width / 2 + 5, Math.min(bounds.width - width / 2 - 5, x));
      const aboveTop = y - height - 11, belowTop = y + 11;
      const overlapsControl = (top: number) => controls.some(control => {
        if (!control || getComputedStyle(control).visibility === 'hidden') return false;
        const rect = control.getBoundingClientRect();
        return rect.width > 0 && bounds.left + center - width / 2 < rect.right && bounds.left + center + width / 2 > rect.left &&
          bounds.top + top < rect.bottom && bounds.top + top + height > rect.top;
      });
      const above = (aboveTop >= 5 && !overlapsControl(aboveTop)) ||
        (belowTop + height > bounds.height - 5 || overlapsControl(belowTop));
      const top = Math.max(5, Math.min(bounds.height - height - 5, above ? aboveTop : belowTop));
      popup.style.left = `${center}px`;
      popup.style.top = `${top}px`;
      popup.style.setProperty('--context-tip', `${Math.max(9, Math.min(width - 9, width / 2 + x - center))}px`);
      popup.dataset.side = above ? 'above' : 'below';
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(surface);
    observer.observe(popup);
    controls.forEach(control => { if (control) observer.observe(control); });
    return () => observer.disconnect();
  }, [anchor, camera.angle, svg, viewBox]);
  const seats = new Map(players.map(p=>[p.participantId,p]));
  const sectors = new Map(map.sectors.map(s=>[s.id,s.name[lang]]));
  const colorFor = (ownerId:string) => ownerColors[(seats.get(ownerId)?.seatIndex ?? 0)%ownerColors.length];
  const availability = (id: string, occupied = false) => candidates === undefined ? '' : available.has(id)
    ? (ru ? ' · Доступно сейчас' : ' · Available now')
    : occupied ? '' : (ru ? ' · Недоступно сейчас' : ' · Not available now');
  const blockadeLabel = blockade?.actorId ?
    `${seats.get(blockade.actorId)?.displayName ?? (ru ? 'Игрок' : 'Player')} · ${blockade.reason === 'seven'
      ? (ru ? 'после семёрки' : 'after a seven') : blockade.reason === 'patrol' ? (ru ? 'патруль' : 'patrol') : (ru ? 'блокада' : 'blockade')}` :
    ru ? 'Производство заблокировано' : 'Production blocked';
  const highlighted = newsArea?.sectorId==='all' ? undefined : map.sectors.find(s=>s.id===newsArea?.sectorId);
  const areaLabel = newsArea && (highlighted || newsArea.sectorId==='all') ? (newsArea.kind==='risk' ? (ru?'Зона риска':'Risk area') : (ru?'Событие произошло':'Event took effect'))+' · '+(highlighted?.name[lang] ?? (ru?'Весь район':'Whole district')) : '';
  const revealTarget = (item: BoardSelection) => {
    const target = targets.find(target => keyOf(target) === keyOf(item));
    if (target) reveal(target);
  };
  const keys=(event:KeyboardEvent<SVGGElement>, item:BoardSelection)=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();inspect(item);return;}
    const direction=({ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]} as Record<string,number[]>)[event.key];
    if(!direction) return;
    event.preventDefault();
    const origin=targets.find(t=>keyOf(t)===keyOf(item))!;
    let nearest:typeof origin|undefined, best=Infinity;
    for(const target of targets){
      const { x: dx, y: dy } = rotatePoint({ x: target.x - origin.x, y: target.y - origin.y }, camera.angle);
      const along=dx*direction[0]+dy*direction[1];
      const side=Math.abs(dx*direction[1]-dy*direction[0]);
      if(along<=.01||side>along||blockMode&&(target.kind!=='tile'||!available.has(target.id))) continue;
      const cost=along+side*2;
      if(cost<best){best=cost;nearest=target;}
    }
    if(nearest){
      const nextKey=keyOf(nearest);
      setFocusKey(nextKey);
      svg.current?.querySelector<SVGGElement>('[data-board-target="'+CSS.escape(nextKey)+'"]')?.focus();
    }
  };
  const propsFor=(item:BoardSelection,label:string)=>{
    const key=keyOf(item);
    return {role:'button', 'aria-label':label, 'aria-pressed':selection!==null&&keyOf(selection)===key,
      tabIndex:blockMode ? item.kind === 'tile' && available.has(item.id) ? 0 : -1 : (focusKey||keyOf(selection??targets[0]))===key?0:-1,
      className:'tb-target'+(available.has(item.id)?' is-available':'')+(selection&&keyOf(selection)===key?' is-selected':'')+
        (item.kind === 'node' && buildings[item.id] ? ' has-building' : '')+
        (item.kind === 'tile' && rolled.has(item.id) ? ' is-rolled' : '')+
        (item.kind === 'edge' && couponRoads.has(item.id) ? ' is-coupon-road' : ''),
      'data-board-target':key,onClick:(event:MouseEvent<SVGGElement>)=>{
        if(suppressClick.current || blockMode && item.kind !== 'tile') return;
        let target = item;
        const transform = artwork.current?.getScreenCTM();
        const point = transform && event.detail !== 0
          ? new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse()) : undefined;
        if (item.kind === 'edge' && point) {
          // Wide touch strokes can overlap. Choose the nearest visible road, not SVG paint order.
          let nearest = Infinity;
          for (const [id, hit] of roadHits) {
            const distance = distanceToRoad(point, hit);
            if (distance < nearest) { nearest = distance; target = { kind: 'edge', id }; }
          }
        }
        setFocusKey(keyOf(target));inspect(target, point);
      },
      onKeyDown:(e:KeyboardEvent<SVGGElement>)=>keys(e,item),onFocus:(event:FocusEvent<SVGGElement>)=>{
        setFocusKey(key);setHoverLabel(label);
        // Panning during pointer focus would move this target before its click is delivered.
        if (event.currentTarget.matches(':focus-visible')) revealTarget(item);
      },
      onBlur:()=>setHoverLabel(''),onMouseEnter:()=>setHoverLabel(label),onMouseLeave:()=>setHoverLabel('')};
  };
  const paint = map.projection === 'regular-hex' ? coastalTerrainPaint : terrainPaint;
  const paintId = (id:string) => uid+'-'+id;
  return <div className={'territorial-board' + (blockMode ? ' tb-block-mode' : '')} data-territory-map={map.id} data-map-only={mapOnly || undefined} data-large-board={map.projection === 'regular-hex' || undefined}>
    <svg ref={svg} className="tb-surface" viewBox={viewBox} aria-label={map.name[lang]} role="group" data-board-zoom={camera.zoom}
      onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={finishDrag} onPointerCancel={finishDrag}
      onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)) finishDrag(e);}}
      onKeyDown={event => {
        if (event.key === '+' || event.key === '=') { event.preventDefault(); moveCamera(1.35); }
        if (event.key === '-') { event.preventDefault(); moveCamera(1 / 1.35); }
        if (event.key === 'Home') { event.preventDefault(); fitBoard(); }
      }}>
      <defs>
        {(Object.keys(terrainPaint) as Terrain[]).map(kind=><linearGradient key={kind} id={paintId(kind)} x2=".45" y2="1"><stop stopColor={paint[kind][0]}/><stop offset="1" stopColor={paint[kind][1]}/></linearGradient>)}
        {(['wood','brick','grain','wool','ore'] as const).map(kind =>
          <g key={kind} id={paintId('art-' + kind)}><TerrainArt kind={kind} heathForm={1}/></g>)}
        <pattern id={paintId('land-etch')} width={unit*19} height={unit*14} patternUnits="userSpaceOnUse">
          <g transform={`scale(${unit})`} stroke="#fff1cd" opacity=".22" fill="none" strokeWidth=".65" strokeLinecap="round">
            <path d="m2 5 3-1m1 1 1-.4m7 6 3-1"/><circle cx="10" cy="3" r=".4"/>
          </g>
        </pattern>
        <pattern id={paintId('swell')} width={unit*84} height={unit*52} patternUnits="userSpaceOnUse"><g transform={'scale('+unit+')'} fill="none" stroke="#b9e8dc" strokeLinecap="round" strokeWidth="1.1" opacity=".31"><path d="M4 13q5-2 12 0m4 0h4M51 39q5-2 11-.4"/></g></pattern>
      </defs>
      <g ref={artwork} className="tb-artwork" transform={`rotate(${camera.angle} ${camera.x} ${camera.y})`}>
      {map.projection === 'regular-hex' ? <TerritorialCoast loops={coastLoops} unit={unit} id={paintId('coast')}/> : <>
      <rect x={-2*map.width} y={-2*map.height} width={5*map.width} height={5*map.height} pointerEvents="none" fill={'url(#'+paintId('swell')+')'}/>
      {[['#367e87',22,4],['#5da7a6',15,1],['#a8cbb1',9,1],['#806d58',6,4],['#e2cca0',4,0]].map(([color,width,dy])=>
        <path key={color} d={coastPath} fillRule="evenodd" pointerEvents="none" transform={'translate(0 '+Number(dy)*unit+')'} stroke={String(color)} fill={String(color)} strokeWidth={Number(width)*unit} strokeLinejoin="round"/>)}</>}
      {tiles.map((tile,index)=>{
        const kind:Terrain=tile.resource??'bare';
        const blocked=tile.id===blockedTileId;
        const chance = tile.number ? 6 - Math.abs(7 - tile.number) : 0;
        const label=terrainNames[kind][ru?0:1]+(tile.number?' · '+tile.number:(ru?' · Не производит ресурсы':' · No resource production'))+
          (rolled.has(tile.id)?(ru?' · Совпало с последним броском':' · Matches the latest roll'):'')+(blocked?' · '+blockadeLabel:'');
        return <g key={tile.id} data-terrain={kind} data-muted={Boolean(resourceFocus && resourceFocus !== kind) || undefined} {...propsFor({kind:'tile',id:tile.id},label)}>
          <title>{label}</title><polygon data-tile-origin={tile.id} points={tile.points} fill={'url(#'+paintId(kind)+')'} stroke="#696b51" strokeOpacity=".32" strokeWidth={unit}/>
          <polygon points={tile.points} fill={'url(#'+paintId('land-etch')+')'} pointerEvents="none"/>
          <g transform={`translate(${tile.x} ${tile.y}) scale(${unit})`} pointerEvents="none">
            <TerrainDetail kind={kind} variant={index}/><g transform={`translate(${index%2===0?1:-1} -6) scale(${index%3===0?.91:1})`}>{kind === 'bare' ? <TerrainArt kind="bare" heathForm={heathForms.get(tile.id) ?? map.landmasses}/> : <use href={'#'+paintId('art-'+kind)}/>}</g>
            {tile.number!==null?<g transform="translate(0 12)" className="tb-number-token"><circle cy="1.6" r="11.5" fill="#796748"/>
              <circle className="tb-roll-halo" r="13.4" fill="none" strokeWidth="2"/>
              <circle r="11.5" fill={blocked?'#33484a':'#fff2cc'} stroke="#7c7357" strokeWidth="1.1"/>
              <text className="tb-number" y="2.3" fill={blocked?'#fff3da':tile.number===6||tile.number===8?'#a34432':'#263b3d'}>{tile.number}</text>
              <g aria-hidden="true" fill={blocked ? '#fff2d6' : chance === 5 ? '#a34432' : '#514d3c'}>{Array.from({length:chance}, (_, i) =>
                <circle key={i} cx={(i - (chance - 1) / 2) * 2.45} cy="6.3" r=".92"/>)}</g>
              {blocked&&<path d="M-7-7 7 7" stroke="#f6bb76" strokeWidth="2.4"/>}</g>:null}
          </g><polygon className="tb-tile-select" points={tile.points} strokeWidth={2.6*unit}/>
        </g>;
      })}
      <g data-board-layer="atmosphere" pointerEvents="none" aria-hidden="true">
        {activeEffects.length > 0 && tiles.map(tile => {
          const contains = (polygon: Point[]) => polygon.reduce((inside, a, i) => {
            const b = polygon[(i+1)%polygon.length];
            return (a.y > tile.y) !== (b.y > tile.y) && tile.x < (b.x-a.x)*(tile.y-a.y)/(b.y-a.y)+a.x ? !inside : inside;
          }, false);
          const effects = activeEffects.filter(effect => effect.zone === null || effect.zone === 'all' || map.sectors.some(s => s.id === effect.zone && contains(s.polygon)));
          const kinds = { illness: effects.some(e=>e.templateId==='E01'||e.templateId==='B02'),
            weather: effects.some(e=>['B04','B05','B07','B08'].includes(e.templateId)),
            setback: effects.some(e=>['B01','B03','B06'].includes(e.templateId)),
            boon: effects.some(e=>/^[GP]/.test(e.templateId)) };
          return <g key={tile.id}>{Object.entries(kinds).map(([kind,active])=>active && <g key={kind} className={'tb-atmosphere tb-atmosphere-'+kind+' is-live'} data-effect-tile={tile.id} data-effect-kind={kind}>
            <polygon points={tile.points}/>
            <g transform={`translate(${tile.x} ${tile.y}) scale(${unit})`}>{[-12,0,12].map((x,i)=><circle key={i} className="tb-mote" cx={x} cy={i===1?-10:4} r={kind==='weather'?1.5:2.3} style={{animationDelay:`${-i*1.1}s`}}/>)}</g>
          </g>)}</g>;
        })}
      </g>
      {areaLabel&&<g className={'tb-news-frame '+newsArea!.kind} data-board-layer="news" pointerEvents="none" aria-label={areaLabel}>
        {highlighted?<polygon points={asPoints(highlighted.polygon)}/>:<path d={coastPath} fillRule="evenodd"/>}
      </g>}
      {edges.map((edge,index)=>{
        const a=edge.start,b=edge.end,owner=routes[edge.id],seat=seats.get(owner),sea=edge.kind==='sea';
        const label=(sea?(ru?'Морской путь':'Sea lane'):(ru?'Дорога':'Road'))+' '+(index+1)+(seat?' · '+seat.displayName:'')+' · '+sectors.get(edge.eventSectorId)+
          availability(edge.id, Boolean(owner))+(couponRoads.has(edge.id)?(ru?' · Подходит для купона':' · Coupon applies'):'');
        const line={x1:a.x,y1:a.y,x2:b.x,y2:b.y};
        return <g key={edge.id} data-board-layer="route" {...propsFor({kind:'edge',id:edge.id},label)}><title>{label}</title>
          <line {...roadHits.get(edge.id)!} className="tb-edge-hit" strokeWidth={roadHitWidth} vectorEffect="non-scaling-stroke"/>
          {(owner||sea)&&<g pointerEvents="none" strokeLinecap="round"><line {...line} stroke={owner?'#33494a':'#e2e5bb'} strokeWidth={(owner?5.2:1.9)*unit} strokeDasharray={sea&&!owner?`${4*unit} ${5*unit}`:undefined}/>
          {owner&&<><line {...line} stroke={colorFor(owner)} strokeWidth={3.8*unit}/><line {...line} stroke="#fff1d5" strokeWidth={unit} strokeDasharray={`${(2+(seat?.seatIndex??0))*unit} ${6*unit}`}/></>}</g>}
          <line {...line} className="tb-edge-select" strokeWidth={4*unit}/>
          {couponRoads.has(edge.id)&&!owner&&<g transform={`translate(${(a.x+b.x)/2} ${(a.y+b.y)/2}) scale(${unit})`} pointerEvents="none"><circle r="5" fill="#fff4c5" stroke="#4b6e5c" strokeWidth="1.1"/><path d="m-2 0 1.5 1.5 3-3" fill="none" stroke="#2b6557" strokeWidth="1.3"/></g>}
        </g>;
      })}
      {map.nodes.map((node,index)=>{
        const b=buildings[node.id],seat=b&&seats.get(b.ownerId),port=ports.get(node.id);
        const portText=port ? ' · '+(ru?'Порт':'Port')+(map.projection === 'regular-hex' ? port.resource ? ' 2:1' : ' 3:1' : '')+(port.resource?' · '+({wood:['древесина','wood'],brick:['кирпич','brick'],grain:['зерно','grain'],wool:['шерсть','wool'],ore:['руда','ore']}[port.resource][ru?0:1]):'') : '';
        const place = b ? (b.level === 2 ? (ru ? 'Улучшенный дом' : 'Upgraded house') : (ru ? 'Дом' : 'House'))
          : (ru ? 'Участок ' : 'Building site ') + (index + 1);
        const label = place + (seat ? ' · ' + seat.displayName : '') + portText + ' · ' + sectors.get(node.eventSectorId) + availability(node.id, Boolean(b));
        return <g key={node.id} data-board-layer="building" transform={`translate(${node.x} ${node.y}) scale(${unit})`} {...propsFor({kind:'node',id:node.id},label)}>
          <title>{label}</title><circle r={siteHitRadius} className="tb-node-hit"/>
          {b&&<path d={houseOutline(b.level)} className="tb-house-hit"/>}{port&&<Port resource={port.resource} angle={portAngles.get(node.id)}/>}
          {b?<House level={b.level} color={colorFor(b.ownerId)} seat={seat?.seatIndex??0}/>:<circle r="1.8" fill="#f2e5c1" stroke="#627166" strokeWidth=".8"/>}
          {!b&&<circle className="tb-node-select" r="5.5" strokeWidth="2.3"/>}
          {node.id === contextSite && <circle className="tb-context-site" r="7" aria-hidden="true"/>}
        </g>;
      })}
      </g>
    </svg>
    <button type="button" className="tb-expand-map" ref={expandButton} onClick={() => setMapOnly(!mapOnly)} aria-pressed={mapOnly}
        aria-label={mapOnly ? (ru ? 'Вернуть панель стола' : 'Show table panel') : (ru ? 'Только карта' : 'Map only')}
        title={mapOnly ? (ru ? 'Вернуть панель стола' : 'Show table panel') : (ru ? 'Только карта' : 'Map only')}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2"/><path d={mapOnly ? 'M15 5v14m-4-10-3 3 3 3' : 'M15 5v14m-7-10 3 3-3 3'}/>
        </svg><span>{mapOnly ? (ru ? 'Вернуть панель' : 'Show panel') : (ru ? 'Только карта' : 'Map only')}</span>
      </button>
    {map.projection === 'regular-hex' && camera.zoom > 1.05 && <ChartNavigator map={map} camera={camera} viewBox={viewBox} lang={lang} center={centerOn}/>}
    {anchor && <div className="tb-context" ref={menu}>{contextActions}</div>}
    {areaLabel&&<span className={'tb-area-caption '+newsArea!.kind}>{areaLabel}</span>}
    {hoverLabel && <ChartHint text={hoverLabel}/>}
    {fullscreenError && <span className="tb-tip" role="status">{ru ? 'Не удалось открыть весь экран' : 'Could not open fullscreen'}</span>}
    <div className="tb-navigation" role="group" aria-label={ru?'Управление картой':'Map controls'}>
      <button type="button" aria-label={ru?'Повернуть карту':'Rotate map'} title={ru?'Поворот · Alt + прокрутка':'Rotate · Alt + scroll'} onClick={()=>moveCamera(1, 60)}>
        <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="#a9c8b7" fill="none"/>
          <g transform={`rotate(${camera.angle} 12 12)`}><path d="m12 2 4 12-4-2-4 2Z" fill="#f3cf83"/><path d="m12 22-4-8 4 1 4-1Z" fill="#c1ddd1"/></g>
        </svg></button>
      <button type="button" aria-label={ru?'Уменьшить':'Zoom out'} title={ru?'Уменьшить · Ctrl + колесо':'Zoom out · Ctrl + scroll'} disabled={camera.zoom===cameraZoom.min} onClick={()=>moveCamera(1/1.35)}>−</button>
      <button type="button" aria-label={ru?'Показать всю карту':'Fit whole map'} title={ru?'Показать всю карту':'Fit whole map'} onClick={fitBoard} className="tb-zoom-level">{Math.round(camera.zoom * 100)}%</button>
      <button type="button" aria-label={ru?'Увеличить':'Zoom in'} title={ru?'Увеличить · Ctrl + колесо':'Zoom in · Ctrl + scroll'} disabled={camera.zoom===cameraZoom.max} onClick={()=>moveCamera(1.35)}>+</button>
      {document.fullscreenEnabled && <button type="button" onClick={() => void toggleFullscreen()}
        aria-label={fullscreen ? (ru ? 'Выйти из полноэкранного режима' : 'Exit fullscreen') : (ru ? 'На весь экран' : 'Fullscreen')}
        title={fullscreen ? (ru ? 'Выйти из полноэкранного режима' : 'Exit fullscreen') : (ru ? 'На весь экран' : 'Fullscreen')}>
        <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
          <path d={fullscreen ? "M3 8h5V3m9 5h-5V3m-9 9h5v5m9-5h-5v5" : "M8 3H3v5m9-5h5v5M3 12v5h5m9-5v5h-5"} fill="none" stroke="currentColor" strokeWidth="1.8"/>
        </svg>
      </button>}
    </div>
  </div>;
}
