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
  const steps = [
    ["a2", "a4"],
    ["b1", "c3"],
    ["a3", "a6"],
    ["b1", "c3"],
    ["a7", "a8"],
    ["g6", "g7"],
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
    await expect(
      page.getByRole("heading", { name: "Получилось", exact: true }),
    ).toBeVisible();
    await noOverflow(page);
    await page
      .getByRole("button", {
        name: i === 5 ? "Теперь твой ход" : "Дальше",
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
  await page.getByRole("button", { name: "Pawns", exact: true }).click();
  await page.getByRole("button", { name: "Pawns ↑↑", exact: true }).click();
  await expect(page.getByText("8", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: ".qa/chorus/3d-group-preview.png" });
  await page
    .getByRole("button", { name: "Give the order", exact: true })
    .click();
  await expect.poll(async () => (await saved(page)).state.ply).toBe(2);
  await noOverflow(page);
  expect(errors).toEqual([]);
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
      await confirm(page);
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
