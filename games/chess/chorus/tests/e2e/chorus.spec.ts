import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  previewAction,
  representativeActions,
  squareName,
} from "../../src/core";
import type { PlayAction, State } from "../../src/core";
import { PRESETS, search } from "../../src/engine/search";
const SAVE = "iva.chorus.save.v1";
async function quiet2D(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.chorus.preferences.v1",
      JSON.stringify({ language: "ru", sound: false, view: "2d" }),
    ),
  );
}
async function saved(page: Page) {
  return page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? "null") as {
        state: State;
        mode: string;
        human: string;
        level: number;
      },
    SAVE,
  );
}
async function choose(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
}
async function confirm(page: Page) {
  await page
    .getByRole("button", { name: "Выполнить приказ", exact: true })
    .click();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
  const board = await page.locator(".board-frame").boundingBox();
  expect(board).not.toBeNull();
  expect(Math.abs(board!.width - board!.height)).toBeLessThan(2);
  expect(board!.y).toBeGreaterThanOrEqual(0);
  expect(board!.y + board!.height).toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
}
test("entry, worker move, save recovery and protected tutorial", async ({
  page,
}) => {
  await quiet2D(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  await choose(page, "a2", "a4");
  await expect(page.getByText("Двигаются", { exact: false })).toBeVisible();
  await confirm(page);
  await expect.poll(async () => (await saved(page)).state.ply).toBe(2);
  await noOverflow(page);
  const before = JSON.stringify((await saved(page)).state);
  await page.reload();
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  expect(JSON.stringify((await saved(page)).state)).toBe(before);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Обучение", exact: true }).click();
  await page.getByTestId('tutorial-start').click();
  const steps = [
    ["a2", "a4"],
    ["b1", "c3"],
    ["a3", "a6"],
    ["b1", "c3"],
    ["a7", "a8"],
    ["e4", "f6"],
  ];
  for (let i = 0; i < steps.length; i++) {
    await choose(page, steps[i][0], steps[i][1]);
    if (i === 4) {
      const selects = page.locator(".promotion-picker select");
      await expect(selects).toHaveCount(2);
      await selects.nth(0).selectOption("N");
      await selects.nth(1).selectOption("Q");
    }
    await confirm(page);
    await expect(page.locator('.lesson')).toHaveAttribute('data-solved','true');
    if(i===5) await expect(page.locator('.lesson [role=status]')).toContainText('Мат.');
    await noOverflow(page);
    await page
      .getByRole("button", {
        name: i===5 ? "Теперь твой ход" : i===0 ? "Показать ответ чёрных" : "Новая позиция",
        exact: true,
      })
      .click();
  }
  expect(JSON.stringify((await saved(page)).state)).toBe(before);
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(page.locator('[data-square="a4"] .piece-icon')).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("RU/EN settings, hotseat and replacement confirmation", async ({
  page,
}) => {
  await quiet2D(page);
  await page.goto("./");
  await page.getByRole("button", { name: "С другом", exact: true }).click();
  await page
    .getByRole("button", { name: "На одном устройстве", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  await choose(page, "b1", "c3");
  await confirm(page);
  await expect.poll(async () => (await saved(page)).state.ply).toBe(1);
  await choose(page, "b8", "c6");
  await confirm(page);
  await expect.poll(async () => (await saved(page)).state.ply).toBe(2);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Отмена", exact: true }).click();
  expect((await saved(page)).state.ply).toBe(2);
  expect((await saved(page)).mode).toBe("hotseat");
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Board view", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await noOverflow(page);
});
test("real GLB renderer loads and a group order changes the board", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.chorus.preferences.v1",
      JSON.stringify({ language: "en", sound: false, view: "3d" }),
    ),
  );
  await page.goto("./");
  await page.getByRole("button", { name: "New game", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect(
    page.locator('canvas[data-chorus-renderer="webgl"]'),
  ).toBeVisible();
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-chorus-pieces",
    "32",
  );
  const backdrop = await page.locator("canvas").evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Missing Chorus canvas");
    const gl = canvas.getContext("webgl2")!;
    return gl.getParameter(gl.COLOR_CLEAR_VALUE)[3];
  });
  expect(backdrop, "surround must remain visible through the 3D canvas").toBe(0);
  await page.getByRole("button", { name: "Pawns", exact: true }).click();
  await page.getByRole("button", { name: "Pawns ↑↑", exact: true }).click();
  await expect(page.getByText("8", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: ".qa/chorus/3d-group-preview.png" });
  await page
    .getByRole("button", { name: "Give the order", exact: true })
    .click();
  await expect.poll(async () => (await saved(page)).state.ply).toBe(2);
  await noOverflow(page);
  for (const [width, height] of [
    [390, 700],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    await expect(page.locator(".score-panel")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("the first order survives a cold model download and a real WebGL context loss", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("iva.chorus.preferences.v1",
    JSON.stringify({ language: "ru", sound: false, view: "3d" })));
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let held = 0;
  await page.route(url => url.pathname.startsWith("/assets/chorus/models/") && url.pathname.endsWith(".glb"), async route => {
    held++;
    await gate;
    await route.continue();
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const pawn = page.getByRole("gridcell", { name: /^a2 / });
  try {
    await page.goto("./");
    await button("Новая партия").click();
    await button("Начать партию").click();
    await expect.poll(() => held).toBeGreaterThan(0);
    await expect(page.locator(".board-grid img")).toHaveCount(32);
    await pawn.click();
    await expect(pawn).toHaveAttribute("aria-selected", "true");
  } finally { release(); }

  const canvas = page.locator('canvas[data-army="ready"]');
  await expect(canvas).toBeVisible({ timeout: 45_000 });
  await expect.poll(() => canvas.evaluate(el => {
    const box = el.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === el;
  })).toBe(true);
  await expect(pawn).toHaveAttribute("aria-selected", "true");
  await canvas.evaluate(el => {
    const gl = (el as HTMLCanvasElement).getContext("webgl2");
    const extension = gl?.getExtension("WEBGL_lose_context");
    if (!extension) throw new Error("Missing WebGL context loss extension");
    extension.loseContext();
  });
  await expect(page.locator(".board-frame")).toHaveClass(/view-2d/);
  await expect(pawn).toHaveAttribute("aria-selected", "true");
  await page.locator('[data-square="a4"]').click();
  await confirm(page);
  await expect.poll(async () => (await saved(page)).state.history.length).toBeGreaterThan(0);
});

test("a failed Chorus sculpture can be retried from the same position", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("iva.chorus.preferences.v1",
    JSON.stringify({ language: "ru", sound: false, view: "3d" })));
  const pawnModel = (url: URL) => url.pathname.endsWith("/assets/chorus/models/P.glb");
  await page.route(pawnModel, route => route.abort());
  await page.goto("./");
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await page.getByRole("button", { name: "Начать партию", exact: true }).click();
  await expect(page.locator(".board-frame")).toHaveClass(/view-2d/);
  const pawn = page.getByRole("gridcell", { name: /^a2 / });
  await pawn.click();
  await page.unroute(pawnModel);
  await page.getByRole("button", { name: "Вид доски", exact: true }).click();
  await expect(page.locator('canvas[data-army="ready"]')).toHaveAttribute("data-chorus-pieces", "32", { timeout: 45_000 });
  await expect(pawn).toHaveAttribute("aria-selected", "true");
});

test("the king moves immediately while castling and group orders have previews", async ({ page }) => {
  await quiet2D(page);
  await page.goto("./");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const history = async () => (await saved(page)).state.history;
  await button("С другом").click();
  await button("На одном устройстве").click();
  await button("Начать партию").click();

  for (const [from, to] of [["a2", "a4"], ["a7", "a5"], ["g1", "f3"], ["g8", "f6"], ["f1", "g2"], ["f8", "g7"]]) {
    const before = (await history()).length;
    await choose(page, from, to);
    await expect(button("Выполнить приказ")).toBeVisible();
    expect(await history()).toHaveLength(before);
    await confirm(page);
    await expect.poll(async () => (await history()).length).toBe(before + 1);
  }

  await choose(page, "e1", "g1");
  await expect(page.locator(".order-title")).toHaveText("O–O");
  await button("Отмена").click();
  expect(await history()).toHaveLength(6);
  await page.locator('[data-square="e2"]').click();
  await expect.poll(async () => (await history()).length).toBe(7);
  expect((await history()).at(-1)?.action.kind).toBe("king");
  await expect(button("Выполнить приказ")).toHaveCount(0);

  await choose(page, "e8", "g8");
  expect(await history()).toHaveLength(7);
  await confirm(page);
  await expect.poll(async () => (await history()).at(-1)?.action.kind).toBe("castle");
  expect((await history()).at(-1)?.moves).toHaveLength(2);

  await button("Король").click();
  await button("Король e1").click();
  await expect.poll(async () => (await history()).length).toBe(9);
  await expect(page.locator('[data-square="e1"]')).toHaveAccessibleName(/Белые Король/);
  await expect(button("Выполнить приказ")).toHaveCount(0);
});
test("a complete UI match reaches a real result", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(240_000);
  await quiet2D(page);
  await page.goto("./");
  await page.getByRole("button", { name: "С другом", exact: true }).click();
  await page
    .getByRole("button", { name: "На одном устройстве", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  let state = (await saved(page)).state;
  for (let n = 0; n < 300 && !state.result; n++) {
    const result = search(state, {
      ...PRESETS[4],
      maxDepth: 2,
      maxNodes: 120,
      maxTimeMs: 1000,
      temperature: 0,
    });
    const action = result.command ?? representativeActions(state)[0];
    if (action.kind === "claim-draw" || action.kind === "accept-draw") {
      await page.locator(".play-footer details summary").click();
      await page
        .getByRole("button", {
          name:
            action.kind === "claim-draw" ? "Заявить ничью" : "Принять ничью",
          exact: true,
        })
        .click();
    } else {
      const moves = previewAction(state, action as PlayAction)!;
      const anchor =
        moves.find(
          (m) => state.pieces.find((p) => p.id === m.id)?.type === "K",
        ) ?? moves[0];
      await choose(page, squareName(anchor.from), squareName(anchor.to));
      if (
        action.kind === "order" &&
        action.piece === "P" &&
        action.promotions
      ) {
        for (const m of moves.filter((m) => m.promotion)) {
          await page
            .getByRole("combobox", { name: new RegExp(squareName(m.to) + "$") })
            .selectOption(m.promotion!);
        }
      }
      if (action.kind !== "king") await confirm(page);
    }
    await expect
      .poll(async () => {
        const s = (await saved(page)).state;
        return action.kind === "claim-draw" || action.kind === "accept-draw"
          ? s.result
            ? "result"
            : "pending"
          : s.ply;
      })
      .toBe(
        action.kind === "claim-draw" || action.kind === "accept-draw"
          ? "result"
          : state.ply + 1,
      );
    state = (await saved(page)).state;
  }
  expect(state.result).not.toBeNull();
  await expect(page.locator(".result")).toBeVisible();
  await page.screenshot({ path: ".qa/chorus/completed-game.png" });
  await page.reload();
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("online recovery waits for authority and stale revision permits a new order", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Transport flow needs one desktop context",
  );
  await quiet2D(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.chorus.online.v1",
      JSON.stringify({
        roomId: "recovery",
        token: "saved-seat",
        side: "white",
      }),
    ),
  );
  const { createInitialState, applyAction } = await import("../../src/core");
  let authoritative = createInitialState();
  let revision = 0;
  let posts = 0;
  let release!: () => void;
  const initialRead = new Promise<void>((resolve) => {
    release = resolve;
  });
  const snapshot = () => ({
    roomId: "recovery",
    side: "white",
    revision,
    state: authoritative,
    players: { white: { name: "One" }, black: { name: "Two" } },
    status: "playing",
  });
  await page.route("**/api/chorus/rooms/recovery", async (route) => {
    await initialRead;
    await route.fulfill({ json: snapshot() });
  });
  await page.route("**/api/chorus/rooms/recovery/commands", async (route) => {
    posts++;
    if (posts === 1) {
      authoritative = applyAction(authoritative, {
        kind: "order",
        piece: "P",
        order: "QUIET_1",
      });
      authoritative = applyAction(authoritative, {
        kind: "order",
        piece: "P",
        order: "QUIET_1",
      });
      revision = 2;
      await route.fulfill({ status: 409, json: { error: "staleRevision" } });
    } else {
      authoritative = applyAction(
        authoritative,
        route.request().postDataJSON().command,
      );
      revision++;
      await route.fulfill({ json: snapshot() });
    }
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(
    page.getByText("Восстанавливаем позицию комнаты…"),
  ).toBeVisible();
  await expect(page.locator(".board-frame")).toHaveCount(0);
  release();
  await expect(page.locator(".board-frame")).toBeVisible();
  await choose(page, "a2", "a4");
  await confirm(page);
  await expect(
    page.getByText("Позиция комнаты обновилась. Выбери приказ заново."),
  ).toBeVisible();
  await expect.poll(() => posts).toBe(1);
  await choose(page, "a3", "a4");
  await confirm(page);
  await expect.poll(() => revision).toBe(3);
  expect(posts).toBe(2);
  await noOverflow(page);
});
