import type { Page } from '@playwright/test';

type Point = { x: number; y: number };
export type ProjectedSquare = { center: Point; right: Point; down: Point };

export function onSquare(square: ProjectedSquare, u: number, v: number): Point {
  return {
    x: square.center.x + u * square.right.x + v * square.down.x,
    y: square.center.y + u * square.right.y + v * square.down.y,
  };
}

export function inSquare(square: ProjectedSquare, point: Point): { u: number; v: number } {
  const x = point.x - square.center.x, y = point.y - square.center.y;
  const { right, down } = square;
  const det = right.x * down.y - right.y * down.x;
  return { u: (x * down.y - y * down.x) / det, v: (right.x * y - right.y * x) / det };
}

export function bounds(square: ProjectedSquare) {
  const halfWidth = (Math.abs(square.right.x) + Math.abs(square.down.x)) / 2;
  const halfHeight = (Math.abs(square.right.y) + Math.abs(square.down.y)) / 2;
  return { left: square.center.x - halfWidth, right: square.center.x + halfWidth,
    top: square.center.y - halfHeight, bottom: square.center.y + halfHeight };
}

export async function projectedSquare(page: Page, view: '2d' | '3d', square: string): Promise<ProjectedSquare> {
  if (view === '2d') {
    const rect = await page.getByTestId('board-2d').locator('[data-square="' + square + '"]').boundingBox();
    if (!rect) throw Error('Missing cell ' + square);
    return { center: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      right: { x: rect.width, y: 0 }, down: { x: 0, y: rect.height } };
  }
  // With the orthographic camera each file and rank forms a straight line in the image.
  // Intersect those two lines through the rendered rim labels, including their screen rotation.
  const projection = await page.waitForFunction(name => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="board-3d"] canvas');
    const scene = canvas?.closest('[data-testid="board-3d"]');
    if (!scene || !canvas) return null;
    const surface = canvas.getBoundingClientRect(), gl = canvas.getContext('webgl2');
    // The compact controls can resize the canvas before Fiber updates its
    // drawing buffer. Ignore the projection while the two aspects disagree.
    if (!gl?.drawingBufferHeight || !surface.width || !surface.height ||
        Math.abs(gl.drawingBufferWidth / gl.drawingBufferHeight - surface.width / surface.height) > .01) return null;
    const points = Object.fromEntries([...scene.querySelectorAll('.scene-coordinate')].map(element => {
      const r = element.getBoundingClientRect();
      return [element.textContent!.trim(), { x: r.x + r.width / 2, y: r.y + r.height / 2 }];
    }));
    if (Object.keys(points).length !== 16) return null;
    const right = { x: (points.h.x - points.a.x) / 7, y: (points.h.y - points.a.y) / 7 };
    const down = { x: (points['1'].x - points['8'].x) / 7, y: (points['1'].y - points['8'].y) / 7 };
    const det = right.x * down.y - right.y * down.x;
    if (Math.abs(det) < 1) return null;
    const centerOf = (cell: string) => {
      const file = points[cell[0]], rank = points[cell[1]];
      const shift = (right.x * (rank.y - file.y) - right.y * (rank.x - file.x)) / det;
      return { x: file.x + shift * down.x, y: file.y + shift * down.y };
    };
    const start = centerOf('a8'), frame = scene.getBoundingClientRect();
    for (const file of [-.5, 7.5]) for (const rank of [-.5, 7.5]) {
      const x = start.x + file * right.x + rank * down.x, y = start.y + file * right.y + rank * down.y;
      if (x < Math.max(frame.left, surface.left) || x > Math.min(frame.right, surface.right) ||
          y < Math.max(frame.top, surface.top) || y > Math.min(frame.bottom, surface.bottom)) return null;
    }
    return { center: centerOf(name), right, down };
  }, square, { timeout: 12_000 });
  try { return (await projection.jsonValue())!; }
  finally { await projection.dispose(); }
}
