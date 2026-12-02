import { inflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { createGame } from '../../src/core';
import { activate, beginHunt, expect, mobileIntent, nextLesson, openEnglish, response, test } from './helpers';

type View = '2d' | '3d';
type Box = { x: number; y: number; width: number; height: number };
type Baseline = { png: Buffer; boxes: Record<string, Box> };

/** Decode actual RGB/RGBA browser pixels, not computed styles or scene metadata. */
function pixels(png: Buffer) {
  let width = 0, height = 0, channels = 0;
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const size = png.readUInt32BE(at), kind = png.toString('ascii', at + 4, at + 8), data = png.subarray(at + 8, at + 8 + size);
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); channels = data[9] === 6 ? 4 : 3; }
    if (kind === 'IDAT') chunks.push(data);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * channels, output = new Uint8Array(width * height * channels);
  const paeth = (a: number, b: number, c: number) => { const n = a + b - c, x = Math.abs(n - a), y = Math.abs(n - b), z = Math.abs(n - c); return x <= y && x <= z ? a : y <= z ? b : c; };
  let at = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[at++];
    for (let x = 0; x < stride; x++) {
      const index = y * stride + x, a = x >= channels ? output[index - channels] : 0, b = y ? output[index - stride] : 0, c = y && x >= channels ? output[index - stride - channels] : 0;
      output[index] = (raw[at++] + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? Math.floor((a + b) / 2) : paeth(a, b, c))) & 255;
    }
  }
  return { width, height, channels, data: output };
}

async function squareBox(page: Page, view: View, square: string): Promise<Box> {
  if (view === '2d') return (await page.getByTestId('board-2d').locator(`[data-square="${square}"]`).boundingBox())!;
  // Opening a lesson changes the arena height. The projected HTML labels can
  // briefly point below the new canvas, into the command bar. Wait for the
  // full grid to fit its visible frame before sampling pixels or clicking it.
  const projection = await page.waitForFunction(name => {
    const scene = document.querySelector('[data-testid="board-3d"]');
    const canvas = scene?.querySelector('canvas');
    if (!scene || !canvas) return null;
    const points = Object.fromEntries([...scene.querySelectorAll('.scene-coordinate')].map(element => {
      const rect = element.getBoundingClientRect();
      return [element.textContent!.trim(), { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }];
    }));
    if (Object.keys(points).length !== 16) return null;
    const width = points.b.x - points.a.x, height = points['1'].y - points['2'].y;
    const frame = scene.getBoundingClientRect(), surface = canvas.getBoundingClientRect();
    if (width <= 0 || height <= 0 || points.a.x - width / 2 < Math.max(frame.left, surface.left) ||
        points.h.x + width / 2 > Math.min(frame.right, surface.right) ||
        points['8'].y - height / 2 < Math.max(frame.top, surface.top) ||
        points['1'].y + height / 2 > Math.min(frame.bottom, surface.bottom)) return null;
    return { x: points[name[0]].x - width / 2, y: points[name[1]].y - height / 2, width, height };
  }, square, { timeout: 12_000 });
  try { return (await projection.jsonValue())!; }
  finally { await projection.dispose(); }
}
async function clickSquare(page: Page, view: View, square: string) {
  await mobileIntent(page, false);
  if (view === '3d') await renderedFrame(page);
  const box = await squareBox(page, view, square);
  if (view === '2d') await activate(page.getByTestId('board-2d').locator(`[data-square="${square}"]`));
  else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
async function renderedFrame(page: Page) {
  // React can publish the new lesson/action before Fiber has rendered it and
  // Drei has updated the projected coordinate labels after a board resize.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function markerBaseline(page: Page, view: View, squares: string[], path?: string): Promise<Baseline> {
  if (view === '3d') await renderedFrame(page);
  const boxes = Object.fromEntries(await Promise.all(squares.map(async square => [square, await squareBox(page, view, square)])));
  return { png: await page.screenshot({ scale: 'css', path }), boxes };
}
async function visibleMarker(page: Page, view: View, square: string, kind: 'move' | 'frame' | 'gold' | 'guide', baseline?: Baseline, retry = true) {
  const verify = async () => {
    if (view === '3d') await renderedFrame(page);
    const box = await squareBox(page, view, square), image = pixels(await page.screenshot({ scale: 'css' })), before = baseline && pixels(baseline.png), oldBox = baseline?.boxes[square];
    if (before && oldBox) {
      expect(oldBox.x).toBeGreaterThanOrEqual(0); expect(oldBox.y).toBeGreaterThanOrEqual(0);
      expect(oldBox.x + oldBox.width).toBeLessThanOrEqual(before.width + 1);
      expect(oldBox.y + oldBox.height).toBeLessThanOrEqual(before.height + 1);
    }
    let light = 0, dark = 0, sampled = 0;
    for (let y = Math.ceil(box.y); y < box.y + box.height; y++) for (let x = Math.ceil(box.x); x < box.x + box.width; x++) {
      const dx = Math.abs((x - box.x) / box.width - .5), dy = Math.abs((y - box.y) / box.height - .5);
      if (kind === 'move' ? Math.max(dx, dy) > .49 : Math.max(dx, dy) < .32 || Math.max(dx, dy) > .49) continue;
      const at = (y * image.width + x) * image.channels, r = image.data[at], g = image.data[at + 1], b = image.data[at + 2];
      sampled++;
      // Opening the mobile card panel moves/resizes the board. Compare the same
      // normalized position within the old cell, never the same page pixel.
      // Existing HP/model highlights must not count as newly drawn markers.
      if (before && oldBox) {
        const oldX = Math.min(before.width - 1, Math.floor(oldBox.x + (x + .5 - box.x) / box.width * oldBox.width));
        const oldY = Math.min(before.height - 1, Math.floor(oldBox.y + (y + .5 - box.y) / box.height * oldBox.height));
        const oldAt = (oldY * before.width + oldX) * before.channels;
        if (Math.abs(r - before.data[oldAt]) + Math.abs(g - before.data[oldAt + 1]) + Math.abs(b - before.data[oldAt + 2]) < 50) continue;
      }
      if (kind === 'gold' || kind === 'guide' ? r > 220 && g > 170 && g < 225 && b > 80 && b < 170 : r > 235 && g > 215 && b > 155) light++;
      if (r < 45 && g < 75 && b < 80) dark++;
    }
    // Both contrasting paints must be visible together. Initial move/card
    // checks additionally exclude existing model/HP paint through the baseline.
    expect(light / sampled, `${view} ${square} ${kind}: visible light paint`).toBeGreaterThan(kind === 'move' ? .025 : kind === 'guide' ? .07 : .12);
    expect(dark, `${view} ${square} ${kind}: opaque backing pixels`).toBeGreaterThanOrEqual(6);
    expect(dark / sampled, `${view} ${square} ${kind}: visible dark backing`).toBeGreaterThan(kind === 'move' ? .02 : .06);
  };
  if (retry) await expect(verify).toPass({ timeout: 7000, intervals: [100, 200, 400] });
  else await verify();
}

for (const view of ['2d', '3d'] as const) test(`${view}: visible targets and all seven Warden prompts agree with playable actions`, async ({ page }, info) => {
  test.setTimeout(300_000);
  await openEnglish(page, view);
  await beginHunt(page, view);
  if (view === '3d') await expect(page.locator('.scene-hp').first()).toBeVisible();
  const unselected = await markerBaseline(page, view, ['a2', 'a3']);
  await clickSquare(page, view, 'a1');
  await visibleMarker(page, view, 'a2', 'move', unselected); // Light tile, under a raised HP badge in 3D.
  await visibleMarker(page, view, 'a3', 'move', unselected); // Dark tile.
  await visibleMarker(page, view, 'a1', 'gold');
  const beforeCard = await markerBaseline(page, view, ['e1', 'c2'], info.outputPath('legal-and-selected.png'));
  await activate(page.locator('.hand-cards [data-card="stone-skin"]'));
  await visibleMarker(page, view, 'e1', 'frame', beforeCard);
  await visibleMarker(page, view, 'c2', 'frame', beforeCard);
  await page.screenshot({ path: info.outputPath('occupied-card-targets.png'), scale: 'css' });
  await clickSquare(page, view, 'e1');
  await visibleMarker(page, view, 'e1', 'gold');
  await activate(page.locator('.card-target-panel').getByRole('button', { name: 'Apply', exact: true }));
  await activate(page.getByRole('button', { name: 'Rules', exact: true }));
  await activate(page.getByRole('dialog', { name: 'Rules', exact: true }).getByRole('button', { name: 'Replay tutorial', exact: true }));
  const lesson = page.locator('.tutorial-banner');
  await expect(lesson).toContainText('Read the intention');
  await visibleMarker(page, view, 'd1', 'guide');
  await visibleMarker(page, view, 'd2', 'guide');
  // Once settled, sample again at a fixed later time without retrying to catch
  // a pulse. Constant-opacity source and these sampled frames are distinct evidence.
  await page.waitForTimeout(1800);
  await visibleMarker(page, view, 'd1', 'guide', undefined, false);
  await clickSquare(page, view, 'e1');
  await visibleMarker(page, view, 'd1', 'move');
  await visibleMarker(page, view, 'd2', 'move');
  await page.screenshot({ path: info.outputPath('lesson-1-ray-and-moves.png'), scale: 'css' });
  await clickSquare(page, view, 'd1'); await response(page); await nextLesson(page);

  const strike = async (from: string, target: string, label: string) => {
    if (view === '3d') await visibleMarker(page, view, from, 'guide');
    await clickSquare(page, view, from);
    await activate(page.locator('.piece-actions').getByRole('button', { name: 'Strike', exact: true }));
    await visibleMarker(page, view, target, 'gold');
    await page.screenshot({ path: info.outputPath(label + '.png'), scale: 'css' });
    await clickSquare(page, view, target);
  };
  await expect(lesson).toContainText('Break the armor');
  await strike('a5', 'd5', 'lesson-2-armor-target');
  await expect(lesson).toContainText('Armor broken');
  await clickSquare(page, view, 'd1');
  await expect(page.locator('.piece-actions').getByRole('button', { name: 'Strike', exact: true })).toBeDisabled();
  await visibleMarker(page, view, 'd3', 'move');
  await clickSquare(page, view, 'd3');
  await response(page);
  await strike('d3', 'd5', 'lesson-2-health-target'); await nextLesson(page);
  await expect(lesson).toContainText('Strike and retreat');
  await strike('f5', 'd6', 'lesson-3-strike-target');
  await expect(page.locator('.target-instruction')).toContainText('Choose the knight’s retreat');
  await visibleMarker(page, view, 'e4', 'move');
  await page.screenshot({ path: info.outputPath('lesson-3-retreat.png'), scale: 'css' });
  // The e8 marker lies behind the boss silhouette: its model must not steal
  // the click intended for a visible legal retreat.
  await clickSquare(page, view, 'e8'); await nextLesson(page);
  await expect(lesson).toContainText('Ray or fire');
  await expect(page.locator('.selection-hint')).toHaveText('Press Boss response');
  await page.screenshot({ path: info.outputPath('lesson-4-ray.png'), scale: 'css' });
  await response(page); await nextLesson(page, 'Compare with fire');
  await page.screenshot({ path: info.outputPath('lesson-4-fire.png'), scale: 'css' });
  await response(page); await nextLesson(page);
  await expect(lesson).toContainText('A shield is consumed');
  await visibleMarker(page, view, 'e2', 'guide');
  // The tall e1 king overlaps this screen position in 3D.
  await clickSquare(page, view, 'e2');
  await activate(page.locator('.piece-actions').getByRole('button', { name: 'Guard', exact: true }));
  await response(page); await nextLesson(page);
  await expect(lesson).toContainText('A protective card');
  await activate(page.locator('.hand-cards [data-card="marble-vow"]'));
  await visibleMarker(page, view, 'e1', 'frame');
  await page.screenshot({ path: info.outputPath('lesson-6-card-target.png'), scale: 'css' });
  await clickSquare(page, view, 'e1');
  await activate(page.locator('.card-target-panel').getByRole('button', { name: 'Apply', exact: true }));
  await response(page); await nextLesson(page);
  await expect(lesson).toContainText('Promotion and victory');
  // The DOM title can precede the separate Canvas root's lesson commit.
  // Require the actual new guide paint before this one pointer action.
  if (view === '3d') await visibleMarker(page, view, 'c7', 'guide');
  await clickSquare(page, view, 'c7'); await visibleMarker(page, view, 'c8', 'move');
  await clickSquare(page, view, 'c8');
  await activate(page.getByRole('dialog', { name: 'Pawn promotion', exact: true }).getByRole('button', { name: 'Queen', exact: true }));
  await response(page);
  await strike('c8', 'd7', 'lesson-7-winning-target');
  await expect(lesson).toContainText('Victory!');
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('3d: the visible card frame rim selects its own piece', async ({ page }, info) => {
  // The f2 shadow's arrow meets the north-east edge of the king's frame.
  const options = { boss: 'regent', difficulty: 'knight', seed: 1 } as const;
  const run = { state: createGame(options), options, attemptId: 'shadow-on-card-rim' };
  await page.addInitScript(run => localStorage.setItem('colossus.save.v1', JSON.stringify(run)), run);
  await openEnglish(page, '3d');
  await activate(page.locator('.start-actions').getByRole('button', { name: 'Continue', exact: true }));
  await expect(page.getByTestId('board-3d').locator('[data-square="f2"]')).toHaveAttribute('data-shadow-pawn', 'true');
  await expect(page.locator('.scene-hp').first()).toBeVisible();
  await activate(page.locator('.hand-cards [data-card="stone-skin"]'));
  await renderedFrame(page);
  const box = await squareBox(page, '3d', 'e1');
  const ideal = { x: box.x + .96 * box.width, y: box.y + .011 * box.height };
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const screenshot = await page.screenshot({ path: info.outputPath('card-rim-before.png'), scale: 'device' });
  const image = pixels(screenshot), candidates: { x: number; y: number }[] = [];
  // Downsampling can blend the dark rim with the neighboring violet arrow.
  // Inspect native pixel centers within the same 3×3 CSS-pixel window.
  const left = Math.floor(ideal.x) - 1, top = Math.floor(ideal.y) - 1;
  for (let y = Math.ceil(top * dpr - .5); y + .5 < (top + 3) * dpr; y++) for (let x = Math.ceil(left * dpr - .5); x + .5 < (left + 3) * dpr; x++) {
    const point = { x: (x + .5) / dpr, y: (y + .5) / dpr };
    const dx = (point.x - box.x) / box.width - .5, dy = (point.y - box.y) / box.height - .5;
    if (dx < .45 || dx > .49 || dy < -.505 || dy > -.465) continue;
    const at = (y * image.width + x) * image.channels;
    if (image.data[at] < 45 && image.data[at + 1] < 75 && image.data[at + 2] < 80) candidates.push(point);
  }
  // This is actual visible dark frame paint, not an arbitrary point outside
  // the king's cell. A lower tile plane previously sent this click to e2.
  expect(candidates.length, 'visible north-east frame ink').toBeGreaterThan(0);
  const point = candidates.sort((a, b) => Math.hypot(a.x - ideal.x, a.y - ideal.y) - Math.hypot(b.x - ideal.x, b.y - ideal.y))[0];
  if (info.project.use.hasTouch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect(page.locator('.card-target-panel>div>span')).toHaveText('King e1');
  await page.screenshot({ path: info.outputPath('card-rim-selected.png'), scale: 'css' });
  await activate(page.locator('.card-target-panel').getByRole('button', { name: 'Apply', exact: true }));
  await expect(page.getByTestId('board-3d').locator('[data-square="e1"]')).toHaveAttribute('aria-label', /Shield 2/);
  await expect(page.getByTestId('board-3d').locator('[data-square="e2"]')).not.toHaveAttribute('aria-label', /Shield/);
});
