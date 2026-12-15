import { expect, test, type Page } from "@playwright/test";
import { screenshotPixels } from "@iva-games/chess-table/testing/screenshot-pixels";
import { OrthographicCamera, Vector3 } from "three";
import {
  createGame,
  finalizeFixture,
  square,
  type Color,
  type Kind,
  type State,
} from "../../src/core";
import { frameBoardCamera } from "../../src/ui/boardCamera";
import { lessons, lessonState } from "../../src/ui/tutorial";

type View = "2d" | "3d";
type Point = { x: number; y: number };
const partNames = { R: "Rook", N: "Knight" };

async function enter(page: Page, view: View, state?: State) {
  await page.addInitScript(
    ({ view, state }) => {
      localStorage.setItem(
        "chimera.settings.v1",
        JSON.stringify({
          lang: "en",
          view,
          volume: 0,
          level: 4,
          color: "white",
          reduced: true,
        }),
      );
      if (state)
        localStorage.setItem(
          "chimera.match.v1",
          JSON.stringify({ state, mode: "hotseat", past: [] }),
        );
    },
    { view, state },
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: state ? /Continue/ : /Tutorial/ })
    .click();
  if (!state) await page.getByTestId("tutorial-start").click();
}

function board(page: Page, view: View) {
  return page.locator(
    view === "3d" ? ".match-main .three-board[data-model=sculpted] canvas" : ".match-main .flat-board",
  );
}

async function targetQuad(
  page: Page,
  view: View,
  at: string,
): Promise<Point[]> {
  const bounds = (await board(page, view).boundingBox())!;
  if (view === "2d") {
    const cell = (await page
      .locator(`.match-main [data-square="${at}"]`)
      .boundingBox())!;
    const x = cell.x - bounds.x,
      y = cell.y - bounds.y;
    return [
      { x, y },
      { x: x + cell.width, y },
      { x, y: y + cell.height },
    ];
  }
  // Project the actual board plane, independently of the marker geometry.
  const camera = new OrthographicCamera(
    -bounds.width / 2,
    bounds.width / 2,
    bounds.height / 2,
    -bounds.height / 2,
    0.1,
    80,
  );
  frameBoardCamera(camera, bounds.width, bounds.height, false);
  const x = "abcdefgh".indexOf(at[0]) - 3.5;
  const z = 3.5 - (Number(at[1]) - 1);
  return [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
  ].map(([dx, dz]) => {
    const p = new Vector3(x + dx, 0.078, z + dz).project(camera);
    return {
      x: ((p.x + 1) * bounds.width) / 2,
      y: ((1 - p.y) * bounds.height) / 2,
    };
  });
}

async function clickSquare(page: Page, view: View, at: string) {
  if (view === "2d") {
    await page.locator(`.match-main [data-square="${at}"]`).click();
    return;
  }
  const q = await targetQuad(page, view, at);
  const bounds = (await board(page, view).boundingBox())!;
  await page.mouse.click(
    bounds.x + (q[1].x + q[2].x) / 2,
    bounds.y + (q[1].y + q[2].y) / 2,
  );
}

async function frame(page: Page, view: View) {
  await page.mouse.move(3, 3);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  return (await board(page, view).screenshot({ scale: "css" })).toString(
    "base64",
  );
}

async function clickGuideNumber(page: Page, at: string) {
  const bounds = (await board(page, "3d").boundingBox())!;
  const camera = new OrthographicCamera(
    -bounds.width / 2,
    bounds.width / 2,
    bounds.height / 2,
    -bounds.height / 2,
    0.1,
    80,
  );
  frameBoardCamera(camera, bounds.width, bounds.height, false);
  const point = new Vector3(
    "abcdefgh".indexOf(at[0]) - 3.5 + 0.38,
    0.16,
    3.5 - (Number(at[1]) - 1) + 0.38,
  ).project(camera);
  await page.mouse.click(
    bounds.x + ((point.x + 1) * bounds.width) / 2,
    bounds.y + ((1 - point.y) * bounds.height) / 2,
  );
}

async function visibleTarget(
  page: Page,
  view: View,
  at: string,
  occupied: boolean,
  before: string,
  after: string,
) {
  const quad = await targetQuad(page, view, at);
  // Decode real screenshots in the browser; no DOM attributes or synthetic
  // canvas drawing can satisfy this regression. Compare with the same unmarked
  // position so piece art, cell labels and selection elsewhere cannot count.
  const result = await page.evaluate(
    async ({ before, after, quad, occupied }) => {
      async function decode(base64: string) {
        const bitmap = await createImageBitmap(
          new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], {
            type: "image/png",
          }),
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        return context.getImageData(0, 0, canvas.width, canvas.height);
      }
      const [a, b] = await Promise.all([decode(before), decode(after)]);
      const [p, right, down] = quad;
      const ux = right.x - p.x,
        uy = right.y - p.y;
      const vx = down.x - p.x,
        vy = down.y - p.y;
      const determinant = ux * vy - uy * vx;
      const corners = [0, 0, 0, 0];
      let highContrast = 0;
      function luminance(data: Uint8ClampedArray, offset: number) {
        return [0.2126, 0.7152, 0.0722].reduce((sum, weight, channel) => {
          const c = data[offset + channel] / 255;
          return (
            sum +
            weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
          );
        }, 0);
      }
      for (let y = 0; y < b.height; y++)
        for (let x = 0; x < b.width; x++) {
          const dx = x + 0.5 - p.x,
            dy = y + 0.5 - p.y;
          const u = (dx * vy - dy * vx) / determinant - 0.5;
          const v = (dy * ux - dx * uy) / determinant - 0.5;
          const radius = Math.max(Math.abs(u), Math.abs(v));
          if (
            occupied ? radius < 0.32 || radius > 0.48 : Math.hypot(u, v) > 0.12
          )
            continue;
          const offset = (y * b.width + x) * 4;
          const l1 = luminance(a.data, offset),
            l2 = luminance(b.data, offset);
          if ((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) < 3)
            continue;
          highContrast++;
          if (Math.abs(u) > 0.3 && Math.abs(v) > 0.3)
            corners[(u > 0 ? 1 : 0) + (v > 0 ? 2 : 0)]++;
        }
      return { highContrast, corners, area: Math.abs(determinant) };
    },
    { before, after, quad, occupied },
  );
  expect(
    result.highContrast,
    `${view} ${at} must paint a solid, high-contrast ${occupied ? "outer frame" : "center"}: ${JSON.stringify(result)}`,
  ).toBeGreaterThanOrEqual(occupied ? Math.max(6, result.area * 0.015) : 3);
  if (occupied)
    expect(
      result.corners.filter((count) => count >= 2).length,
      `${view} ${at}: occupied target must remain visible at multiple corners`,
    ).toBeGreaterThanOrEqual(2);
}

async function visibleGuide(
  page: Page,
  view: View,
  at: string,
  role: "source" | "destination",
  screenshot: string,
) {
  const quad = await targetQuad(page, view, at);
  const result = await page.evaluate(
    async ({ quad, role, screenshot }) => {
      const bitmap = await createImageBitmap(
        new Blob([Uint8Array.from(atob(screenshot), (c) => c.charCodeAt(0))], {
          type: "image/png",
        }),
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      const { data, width, height } = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const [p, right, down] = quad;
      const ux = right.x - p.x,
        uy = right.y - p.y,
        vx = down.x - p.x,
        vy = down.y - p.y;
      const determinant = ux * vy - uy * vx;
      const wanted = role === "source" ? [185, 246, 255] : [255, 211, 106];
      const corners = [0, 0, 0, 0];
      let pixels = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const dx = x + 0.5 - p.x,
            dy = y + 0.5 - p.y;
          const u = (dx * vy - dy * vx) / determinant - 0.5;
          const v = (dy * ux - dx * uy) / determinant - 0.5;
          const radius = Math.max(Math.abs(u), Math.abs(v));
          if (radius < 0.42 || radius > 0.51) continue;
          const offset = (y * width + x) * 4;
          if (
            !wanted.every(
              (channel, i) => Math.abs(data[offset + i] - channel) <= 35,
            )
          )
            continue;
          pixels++;
          if (Math.abs(u) > 0.35 && Math.abs(v) > 0.35)
            corners[(u > 0 ? 1 : 0) + (v > 0 ? 2 : 0)]++;
        }
      return { pixels, corners };
    },
    { quad, role, screenshot },
  );
  expect(
    result.pixels,
    `${view} ${at}: persistent ${role} guide must be painted outside the piece`,
  ).toBeGreaterThanOrEqual(6);
  expect(
    result.corners.filter((count) => count >= 1).length,
    `${view} ${at}: ${role} guide must occupy multiple corners`,
  ).toBeGreaterThanOrEqual(2);
}

function ordinaryPosition(split = false) {
  const state = createGame();
  state.board = Array(64).fill(null);
  const pieces: [string, Color, Kind[]][] = [
    ["a1", "white", ["K"]],
    ["h8", "black", ["K"]],
    ["d4", "white", split ? ["R", "N"] : ["R"]],
    ["d2", "white", ["N"]],
    ["a4", "white", ["B"]],
    ["g4", "black", ["B"]],
    ["d6", "black", ["P"]],
  ];
  for (const [at, color, kinds] of pieces)
    state.board[square(at)] = {
      color,
      components: kinds.map((kind, i) => ({
        kind,
        id: `${at}-${i}`,
        moved: true,
        origin: square(at),
      })),
    };
  return finalizeFixture(state);
}

for (const view of ["2d", "3d"] as const) {
  test(`${view}: every tutorial target is visibly rendered before completing its real action`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await enter(page, view);
    for (const [index, lesson] of lessons.entries()) {
      const panel = page.locator(".fusion-tutor");
      await expect(panel).toHaveAttribute("data-solved","false");
      await expect(page.locator(".match-main .lesson-guide")).toHaveCount(0);
      await page.getByRole("button", {name:"Hint",exact:true}).click();
      const before = await frame(page, view);
      await visibleGuide(page, view, lesson.from, "source", before);
      await visibleGuide(page, view, lesson.to, "destination", before);
      await clickSquare(page, view, "a4");
      await expect(panel).toHaveAttribute("data-solved","false");
      await clickSquare(page, view, lesson.from);
      await clickSquare(page, view, lesson.from);
      await expect(page.locator(".match-main .square.target")).toHaveCount(0);
      const deselected = await frame(page, view);
      await visibleGuide(page, view, lesson.from, "source", deselected);
      await visibleGuide(page, view, lesson.to, "destination", deselected);
      // In the crowded second lesson, click the visible numbered cue itself,
      // which overlaps the projected area of neighboring pawns.
      if (view === "3d" && index === 1)
        await clickGuideNumber(page, lesson.from);
      else await clickSquare(page, view, lesson.from);
      if (lesson.kind !== "move")
        await page
          .getByRole("button", {
            name: lesson.kind === "fuse" ? "Fuse" : "Split",
            exact: true,
          })
          .click();
      if (lesson.component)
        await page
          .getByRole("button", {
            name: partNames[lesson.component as keyof typeof partNames],
            exact: true,
          })
          .click();
      const occupied = !!lessonState(index).board[square(lesson.to)];
      await expect(page.locator(`.match-main [data-square="${lesson.to}"].target`)).toHaveCount(1);
      const after = await frame(page, view);
      await info.attach(`lesson-${index + 1}-${view}`, {
        body: Buffer.from(after, "base64"),
        contentType: "image/png",
      });
      await visibleTarget(page, view, lesson.to, occupied, before, after);
      if (view === "3d" && (index === 1 || index === 2))
        await clickGuideNumber(page, lesson.to);
      else await clickSquare(page, view, lesson.to);
      if (lesson.promotion) {
        const back = page.locator(".chess-lesson-nav").getByRole("button",{name:"Back"});
        for (const name of ["Queen", "Rook", "Bishop"]) {
          await page.getByRole("button",{name,exact:true}).click();
          await expect(panel).toHaveAttribute("data-solved","false");
          await expect(panel.getByRole("status")).toContainText(name === "Queen" ? "queen" : "knight");
          await back.click();
        }
        await back.click();
        const cancelled = await frame(page, view);
        await visibleGuide(page, view, lesson.from, "source", cancelled);
        await visibleGuide(page, view, lesson.to, "destination", cancelled);
        await clickSquare(page, view, lesson.to);
        await page.getByRole("button", { name: "Knight", exact: true }).click();
      }
      await expect(
        panel.getByRole("status"),
      ).toHaveText(lesson.result[1]);
      await expect(page.locator(".match-main .lesson-guide")).toHaveCount(0);
      await page
        .getByRole("button", {
          name: index === 6 ? "Finish tutorial" : index < 2 ? "Show Black’s reply" : "New position",
          exact: true,
        })
        .click();
    }
  });

  test(`${view}: ordinary moves, captures and fusion remain visible on both cell colors`, async ({
    page,
  }, info) => {
    test.skip(info.project.name === "short-mobile");
    await enter(page, view, ordinaryPosition());
    const before = await frame(page, view);
    await clickSquare(page, view, "d4");
    const moving = await frame(page, view);
    for (const at of ["d5", "f4"])
      await visibleTarget(page, view, at, false, before, moving);
    for (const at of ["g4", "d6"])
      await visibleTarget(page, view, at, true, before, moving);
    await page.getByRole("button", { name: "Fuse", exact: true }).click();
    const fusing = await frame(page, view);
    await info.attach(`${view}-normal-move-capture`, {
      body: Buffer.from(moving, "base64"),
      contentType: "image/png",
    });
    await info.attach(`${view}-normal-fusion`, {
      body: Buffer.from(fusing, "base64"),
      contentType: "image/png",
    });
    for (const at of ["a4", "d2"])
      await visibleTarget(page, view, at, true, before, fusing);
  });

  test(`${view}: splitting shows empty and occupied targets on both cell colors`, async ({
    page,
  }, info) => {
    test.skip(info.project.name === "short-mobile");
    await enter(page, view, ordinaryPosition(true));
    const before = await frame(page, view);
    await clickSquare(page, view, "d4");
    await page.getByRole("button", { name: "Split", exact: true }).click();
    await page.getByRole("button", { name: "Rook", exact: true }).click();
    const after = await frame(page, view);
    await info.attach(`${view}-normal-split`, {
      body: Buffer.from(after, "base64"),
      contentType: "image/png",
    });
    for (const at of ["d5", "f4"])
      await visibleTarget(page, view, at, false, before, after);
    for (const at of ["g4", "d6"])
      await visibleTarget(page, view, at, true, before, after);
  });
}

test("3d: a readable plus selects the fusion partner after a flip", async ({ page }, info) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await enter(page, "3d");
  await frame(page, "3d");
  await clickSquare(page, "3d", "d1");
  await page.getByRole("button", { name: "Fuse", exact: true }).click();
  const panel = page.locator(".fusion-tutor");
  await expect(panel).toContainText("knight marked +");
  const flip = page.getByRole("button", { name: "Flip board", exact: true });
  for (const turned of [false, true]) {
    if (turned) await flip.click();
    // Read the two strokes of the symbol at CSS size, independently of the
    // scene graph. A dark square, rim or knight alone cannot pass this check.
    let point: Point = { x: 0, y: 0 };
    await expect(async () => {
      const area = (await board(page, "3d").boundingBox())!;
      const camera = new OrthographicCamera(-area.width / 2, area.width / 2, area.height / 2, -area.height / 2, 0.1, 80);
      frameBoardCamera(camera, area.width, area.height, turned);
      const sign = turned ? -1 : 1;
      const p = new Vector3(-0.5 - sign * 0.32, 0.12, 1.5 + sign * 0.28).project(camera);
      point = { x: (p.x + 1) * area.width / 2, y: (1 - p.y) * area.height / 2 };
      const { rows, channels } = screenshotPixels(Buffer.from(await frame(page, "3d"), "base64"));
      const x = Math.round(point.x), y = Math.round(point.y);
      const count = (horizontal: boolean) => {
        let span = 0;
        for (let d = -5; d <= 5; d++) {
          const lit = [-1, 0, 1].some(offset => {
            const row = rows[y + (horizontal ? offset : d)];
            const i = channels * (x + (horizontal ? d : offset));
            return row[i] > 193 && row[i + 1] > 165 && row[i + 2] < 185;
          });
          if (lit) span++;
        }
        return span;
      };
      expect(Math.min(count(true), count(false))).toBeGreaterThanOrEqual(6);
    }).toPass({ timeout: 15000 });
    if (turned) {
      if (info.project.use.hasTouch) await board(page, "3d").tap({ position: point });
      else await board(page, "3d").click({ position: point });
    }
  }
  await expect(panel).toHaveAttribute("data-solved", "true");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(panel).toContainText("knight marked +");
});

test("leaving a completed lesson through Menu does not block the saved ordinary game", async ({
  page,
}) => {
  await enter(page, "2d", createGame());
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: /Tutorial/ }).click();
  await page.getByTestId('tutorial-start').click();
  await clickSquare(page, "2d", "d1");
  await page.getByRole("button", { name: "Fuse", exact: true }).click();
  await clickSquare(page, "2d", "d3");
  await expect(
    page.getByText(lessons[0].result[1]),
  ).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: /Continue/ }).click();
  await clickSquare(page, "2d", "e2");
  await clickSquare(page, "2d", "e4");
  await expect(page.locator('.match-main [data-square="e4"]')).toHaveAttribute(
    "aria-label",
    /White, pawn/,
  );
  await expect(page.locator(".match-main .lesson-guide")).toHaveCount(0);
});

for (const view of ["2d", "3d"] as const) {
  test(`${view}: splitting keeps the board and both component choices in view`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "This test exercises its own five viewport sizes.");
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 600 });
    await enter(page, view, ordinaryPosition(true));
    for (const [width, height] of [[390, 600], [390, 844], [320, 568], [844, 390], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      if (view === "3d") await frame(page, view);
      await expect(board(page, view)).toBeInViewport({ ratio: .99 });
      if (!(await page.locator(".operations").count())) await clickSquare(page, view, "d4");
      const split = page.getByRole("button", { name: "Split", exact: true });
      await expect(split).toBeInViewport({ ratio: .99 });
      await split.click();
      await expect(page.getByRole("button", { name: "Knight", exact: true })).toBeInViewport({ ratio: .99 });
      const part = page.getByRole("button", { name: "Rook", exact: true });
      await expect(part).toBeInViewport({ ratio: .99 });
      await part.click();
      expect(await page.locator(".action-rail").evaluate(el => el.scrollTop)).toBe(0);
    }
    await clickSquare(page, view, "d5");
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("chimera.match.v1")!).state.turn)).toBe("black");
  });
}

test("touch landscape can start a game and the tutorial without scrolling", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "This test uses Pixel 7 touch emulation.");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => localStorage.setItem("chimera.settings.v1",
    JSON.stringify({ lang: "en", view: "2d", volume: 0, level: 1, color: "white", reduced: true })));
  const tap = async (button: ReturnType<Page["locator"]>) => {
    await expect(button).toBeInViewport({ ratio: 0.99 });
    expect(await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    })).toBe(true);
    await button.tap();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  };
  await page.goto("/");
  await tap(page.getByRole("button", { name: "Start game", exact: true }));
  await expect(board(page, "2d")).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(board(page, "2d")).toBeInViewport({ ratio: 0.99 });
  expect((await board(page, "2d").boundingBox())!.width).toBeGreaterThan(150);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await tap(page.getByRole("button", { name: /Tutorial/ }));
  await page.getByTestId('tutorial-start').tap();
  await expect(board(page, "2d")).toBeInViewport({ ratio: 0.99 });
  expect((await board(page, "2d").boundingBox())!.width).toBeGreaterThan(170);
  await tap(board(page, "2d").locator('[data-square="d1"]'));
  await tap(page.getByRole("button", { name: "Fuse", exact: true }));
  await tap(board(page, "2d").locator('[data-square="d3"]'));
  await tap(page.getByRole("button", { name: "Show Black’s reply", exact: true }));
});

test("3d back rank fills the board width and faces the player after a flip", async ({ page }) => {
  await enter(page, "3d", createGame());
  const canvas = board(page, "3d");
  // The near ranks slope after a rightward orbit. Both rooks must still
  // occupy opposite ends of the visible board and respond to real clicks.
  async function selectRooks(left: string, right: string, flipped: boolean) {
    await frame(page, "3d");
    const bounds = (await canvas.boundingBox())!;
    const camera = new OrthographicCamera();
    frameBoardCamera(camera, bounds.width, bounds.height, flipped);
    for (const [at, isLeft] of [[left, true], [right, false]] as const) {
      const v = new Vector3(at.charCodeAt(0) - 100.5, .15, 4.5 - Number(at[1])).project(camera);
      const x = (1 + v.x) / 2, y = (1 - v.y) / 2;
      expect(isLeft ? x : 1 - x).toBeLessThan(.27);
      expect(y).toBeGreaterThan(.57);
      await canvas.click({ position: { x: x * bounds.width, y: y * bounds.height } });
      await expect(page.locator(".unit-heading")).toContainText(at);
      await expect(page.locator(".unit-heading h3")).toHaveText("Rook");
    }
  }
  await selectRooks("a1", "h1", false);
  await clickSquare(page, "3d", "e2");
  await clickSquare(page, "3d", "e4");
  await page.getByRole("button", { name: "Flip board", exact: true }).click();
  await selectRooks("h8", "a8", true);
});
