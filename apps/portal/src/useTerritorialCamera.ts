import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { adjustCamera, cameraHome, cameraPoint, cameraViewBox } from './territorialCamera';
import type { CameraPoint, CameraSize } from './territorialCamera';

const relative = (a: CameraPoint, b: CameraPoint) => ({ x: a.x - b.x, y: a.y - b.y });
const middle = (a: CameraPoint, b: CameraPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const onSurface = (point: CameraPoint, rect: DOMRect) => ({ x: point.x - rect.left, y: point.y - rect.top });

type SurfaceGesture = Event & { scale: number; rotation: number; clientX: number; clientY: number };

export function useTerritorialCamera(width: number, height: number) {
  const map = useMemo(() => ({ width, height }), [width, height]);
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, CameraPoint>());
  const suppressClick = useRef(false);
  const [viewport, setViewport] = useState<CameraSize>(map);
  const [camera, setCamera] = useState(() => cameraHome(map));

  useLayoutEffect(() => {
    const surface = svg.current!;
    const resize = () => {
      const { width, height } = surface.getBoundingClientRect();
      if (width > 0 && height > 0) setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const surface = svg.current!;
    let gesture: { scale: number; rotation: number; anchor: CameraPoint } | null = null;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (gesture || pointers.current.size > 1) return;
      const rect = surface.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const dx = event.deltaX * unit, dy = event.deltaY * unit;
      const anchor = onSurface({ x: event.clientX, y: event.clientY }, rect);
      if (event.ctrlKey) setCamera(current => adjustCamera(current, map, rect, anchor, anchor, Math.exp(-dy * .006)));
      else if (event.altKey) setCamera(current => adjustCamera(current, map, rect, anchor, anchor, 1, (dx || dy) * .25));
      else setCamera(current => adjustCamera(current, map, rect, anchor, { x: anchor.x - dx, y: anchor.y - dy }));
    };
    const startGesture = (input: Event) => {
      input.preventDefault();
      if (pointers.current.size > 1) return;
      const event = input as SurfaceGesture;
      const rect = surface.getBoundingClientRect();
      const anchor = Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
        ? onSurface({ x: event.clientX, y: event.clientY }, rect) : { x: rect.width / 2, y: rect.height / 2 };
      gesture = { scale: 1, rotation: 0, anchor };
    };
    const changeGesture = (input: Event) => {
      input.preventDefault();
      if (!gesture || pointers.current.size > 1) return;
      const event = input as SurfaceGesture;
      if (!Number.isFinite(event.scale) || event.scale <= 0 || !Number.isFinite(event.rotation)) return;
      const rect = surface.getBoundingClientRect();
      const { scale, rotation, anchor } = gesture;
      gesture = { ...gesture, scale: event.scale, rotation: event.rotation };
      setCamera(current => adjustCamera(current, map, rect, anchor, anchor, event.scale / scale, event.rotation - rotation));
    };
    const endGesture = () => { gesture = null; };
    surface.addEventListener('wheel', wheel, { passive: false });
    surface.addEventListener('gesturestart', startGesture, { passive: false });
    surface.addEventListener('gesturechange', changeGesture, { passive: false });
    surface.addEventListener('gestureend', endGesture);
    return () => {
      surface.removeEventListener('wheel', wheel);
      surface.removeEventListener('gesturestart', startGesture);
      surface.removeEventListener('gesturechange', changeGesture);
      surface.removeEventListener('gestureend', endGesture);
    };
  }, [map]);

  const handleDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    if (!pointers.current.size) suppressClick.current = false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size > 1) suppressClick.current = true;
  };
  const handleMove = (event: PointerEvent<SVGSVGElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    if (!suppressClick.current && Math.hypot(next.x - previous.x, next.y - previous.y) < 6) return;
    suppressClick.current = true;
    const before = [...pointers.current.values()];
    pointers.current.set(event.pointerId, next);
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    if (before.length === 1) {
      setCamera(current => adjustCamera(current, map, rect, onSurface(previous, rect), onSurface(next, rect)));
      return;
    }
    const after = [...pointers.current.values()];
    const a = relative(before[1], before[0]), b = relative(after[1], after[0]);
    if (Math.hypot(a.x, a.y) < 4 || Math.hypot(b.x, b.y) < 4) return;
    const from = onSurface(middle(before[0], before[1]), rect);
    const to = onSurface(middle(after[0], after[1]), rect);
    const angle = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y) * 180 / Math.PI;
    setCamera(current => adjustCamera(current, map, rect, from, to, Math.hypot(b.x, b.y) / Math.hypot(a.x, a.y), angle));
  };
  const finishDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const moveCamera = (zoom: number, angle = 0) => {
    const center = { x: viewport.width / 2, y: viewport.height / 2 };
    setCamera(current => adjustCamera(current, map, viewport, center, center, zoom, angle));
  };
  const reveal = (target: CameraPoint) => setCamera(current => {
    const point = cameraPoint(current, map, viewport, target);
    const inset = Math.min(16, viewport.width / 8, viewport.height / 8);
    if (point.x >= inset && point.x <= viewport.width - inset && point.y >= inset && point.y <= viewport.height - inset) return current;
    return { ...current, x: target.x, y: target.y };
  });
  return { svg, camera, viewBox: cameraViewBox(camera, map, viewport), suppressClick, handleDown, handleMove, finishDrag,
    moveCamera, reveal, fitBoard: () => setCamera(cameraHome(map)) };
}
