import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { inflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { OrthographicCamera, Vector3 } from "three";

type Pixels = {
  width: number;
  height: number;
  channels: number;
  rows: Uint8Array[];
};
function pixels(png: Buffer): Pixels {
  let width = 0,
    height = 0,
    channels = 0;
  const chunks: Buffer[] = [];
  for (let i = 8; i < png.length;) {
    const n = png.readUInt32BE(i),
      kind = png.toString("ascii", i + 4, i + 8),
      data = png.subarray(i + 8, i + 8 + n);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      expect(data[8]).toBe(8);
      channels = data[9] === 6 ? 4 : 3;
    }
    if (kind === "IDAT") chunks.push(data);
    i += n + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks)),
    stride = width * channels,
    rows: Uint8Array[] = [];
  let at = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[at++],
      row = new Uint8Array(stride),
      prev = rows[y - 1];
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0,
        b = prev?.[x] ?? 0,
        c = x >= channels ? (prev?.[x - channels] ?? 0) : 0,
        p = a + b - c,
        pa = Math.abs(p - a),
        pb = Math.abs(p - b),
        pc = Math.abs(p - c);
      const prediction =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? Math.floor((a + b) / 2)
                : pa <= pb && pa <= pc
                  ? a
                  : pb <= pc
                    ? b
                    : c;
      row[x] = (raw[at++] + prediction) & 255;
    }
    rows.push(row);
  }
  return { width, height, channels, rows };
}
function luminance(rgb: number[]) {
  return rgb.reduce((s, c, i) => {
    const v = c / 255;
    return (
      s +
      (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) *
        [0.2126, 0.7152, 0.0722][i]
    );
  }, 0);
}
const cell = (p: Page, s: string) =>
  p.locator('.board-wrap>.wc-board-2d [data-square="' + s + '"]');
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function view(p: Page, mode: "2d" | "3d") {
  if (
    (await p.locator(".view-switch").innerText()) ===
    (mode === "3d" ? "3D" : "2D")
  )
    await p.locator(".view-switch").click();
  if (mode === "3d") await p.locator("canvas").waitFor();
  await p.waitForTimeout(300);
}
async function setup(p: Page) {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.addInitScript(() =>
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 1 }),
    ),
  );
  await p.goto("/");
}
async function floor(p: Page, s: string, dx = 0, dz = 0, height = 0.09) {
  const box = (await p.locator("canvas").boundingBox())!;
  const c = new OrthographicCamera()
  fitChessCamera(c, box.width, box.height)
  const q = new Vector3(
    s.charCodeAt(0) - 97 - 3.5 + dx,
    height,
    3.5 - (Number(s[1]) - 1) + dz,
  ).project(c);
  return {
    x: ((q.x + 1) * box.width) / 2,
    y: ((1 - q.y) * box.height) / 2,
    box,
  };
}
async function click(p: Page, s: string, mode: "2d" | "3d", occupied = true) {
  if (mode === "2d") await cell(p, s).click();
  else {
    const q = await floor(p, s, 0, 0, occupied ? 0.55 : 0.09);
    await p.mouse.click(q.box.x + q.x, q.box.y + q.y);
  }
}
async function shot(p: Page, mode: "2d" | "3d") {
  await p.waitForTimeout(120);
  if (mode === "3d") {
    const canvas = p.locator(".wc-board-3d[data-model=sculpted] canvas");
    await canvas.waitFor({ state: "visible" });
    const density = await canvas.evaluate((el: HTMLCanvasElement) => el.width / el.getBoundingClientRect().width);
    expect(density, "rendered density after a player action").toBeGreaterThanOrEqual(1.95);
  }
  return pixels(
    await p
      .locator(mode === "3d" ? "canvas" : ".board-wrap>.wc-board-2d")
      .screenshot({ type: "png", animations: "disabled" }),
  );
}
async function region(p: Page, s: string, mode: "2d" | "3d", png: Pixels) {
  if (mode === "3d") {
    const a = await floor(p, s, -0.48, -0.48),
      b = await floor(p, s, 0.48, 0.48);
    return {
      x1: (a.x / a.box.width) * png.width,
      x2: (b.x / b.box.width) * png.width,
      y1: (a.y / a.box.height) * png.height,
      y2: (b.y / b.box.height) * png.height,
    };
  }
  const board = (await p.locator(".board-wrap>.wc-board-2d").boundingBox())!,
    box = (await cell(p, s).boundingBox())!;
  return {
    x1: ((box.x - board.x + 2) / board.width) * png.width,
    x2: ((box.x - board.x + box.width - 2) / board.width) * png.width,
    y1: ((box.y - board.y + 2) / board.height) * png.height,
    y2: ((box.y - board.y + box.height - 2) / board.height) * png.height,
  };
}
async function painted(
  p: Page,
  s: string,
  mode: "2d" | "3d",
  before: Pixels,
  after: Pixels,
  outsideBase = false,
) {
  expect([after.width, after.height]).toEqual([before.width, before.height]);
  const box = await region(p, s, mode, after),
    x1 = Math.floor(Math.min(box.x1, box.x2)),
    x2 = Math.ceil(Math.max(box.x1, box.x2)),
    y1 = Math.floor(Math.min(box.y1, box.y2)),
    y2 = Math.ceil(Math.max(box.y1, box.y2));
  let contrasting = 0,
    samples = 0;
  for (let y = y1; y < y2; y++)
    for (let x = x1; x < x2; x++) {
      if (
        outsideBase &&
        ((x - (x1 + x2) / 2) / ((x2 - x1) / 2)) ** 2 +
          ((y - (y1 + y2) / 2) / ((y2 - y1) / 2)) ** 2 <
          0.62
      )
        continue;
      samples++;
      const rgb = (image: Pixels) =>
        Array.from(
          image.rows[y].subarray(x * image.channels, x * image.channels + 3),
        );
      const old = rgb(before),
        now = rgb(after),
        a = luminance(old),
        b = luminance(now);
      if (
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3 &&
        now.some((v, i) => Math.abs(v - old[i]) > 60)
      )
        contrasting++;
    }
  return { contrasting, samples };
}
async function assertPaint(
  p: Page,
  s: string,
  mode: "2d" | "3d",
  before: Pixels,
  after: Pixels,
  outside = false,
) {
  const n = await painted(p, s, mode, before, after, outside);
  expect(
    n.contrasting,
    `${mode} ${s}: actual contrast >=3:1 pixels must remain visible${outside ? " outside the piece base" : ""}`,
  ).toBeGreaterThan(Math.max(5, n.samples * 0.012));
}

for (const mode of ["2d", "3d"] as const) {
  test(`${mode}: Cryostasis target is visibly painted around the rook and cancellation clears it`, async ({
    page,
  }) => {
    await setup(page);
    await button(page, "Обучение").click();
    await page.getByRole("button", { name: /Карантин/ }).click();
    for (const s of ["b4", "c3", "d5"]) await cell(page, s).click();
    await button(page, "Подтвердить").click();
    await button(page, "Дальше").click();
    await page.getByRole("button", { name: /Задний ход/ }).click();
    for (const s of ["c4", "d3"]) await cell(page, s).click();
    await button(page, "Подтвердить").click();
    await button(page, "Дальше").click();
    await view(page, mode);
    const before = await shot(page, mode);
    await page.getByRole("button", { name: /Криостаз/ }).click();
    const after = await shot(page, mode);
    await assertPaint(page, "a6", mode, before, after, true);
    expect(
      (await painted(page, "b6", mode, before, after)).contrasting,
    ).toBeLessThan(5);
    await button(page, "Отменить карту").click();
    const cleared = await shot(page, mode);
    expect(
      (await painted(page, "a6", mode, before, cleared)).contrasting,
    ).toBeLessThan(5);
    await page.getByRole("button", { name: /Криостаз/ }).click();
    await click(page, "a6", mode);
    await expect(button(page, "Подтвердить")).toBeVisible();
    await button(page, "Подтвердить").click();
    await expect(button(page, "Дальше")).toBeVisible();
  });
  test(`${mode}: quiet moves and occupied captures remain visible on light and dark cells`, async ({
    page,
  }) => {
    await setup(page);
    await button(page, "С другом").click();
    await button(page, "На одном устройстве").click();
    await button(page, "Показать мою руку").click();
    await view(page, mode);
    const before = await shot(page, mode);
    await click(page, "e2", mode);
    const after = await shot(page, mode);
    for (const s of ["e3", "e4"])
      await assertPaint(page, s, mode, before, after);
    await assertPaint(page, "e2", mode, before, after, true);
    const move = async (from: string, to: string) => {
      await view(page, "2d");
      await cell(page, from).click();
      await cell(page, to).click();
      await button(page, "Показать мою руку").click();
    };
    await move("e2", "e4");
    await move("d7", "d5");
    await view(page, mode);
    const capBefore = await shot(page, mode);
    await click(page, "e4", mode);
    await assertPaint(
      page,
      "d5",
      mode,
      capBefore,
      await shot(page, mode),
      true,
    );
    await move("e4", "d5");
    await move("e7", "e5");
    await move("g1", "f3");
    await move("b8", "c6");
    await view(page, mode);
    const darkBefore = await shot(page, mode);
    await click(page, "f3", mode);
    await assertPaint(
      page,
      "e5",
      mode,
      darkBefore,
      await shot(page, mode),
      true,
    );
  });
}
