import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createInitialState } from "../../src/core";
async function flat(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 1 }),
    ),
  );
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Новая партия", exact: true }),
  ).toBeVisible();
}
async function cell(page: Page, square: string) {
  await page
    .locator(`.board-wrap>.wc-board-2d [data-square="${square}"]`)
    .click();
}
async function confirm(page: Page) {
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
}
test("the opposing hand stays private while the starting deck is public", async ({ page }) => {
  const state = createInitialState(81);
  await page.addInitScript(saved => {
    localStorage.setItem("iva.wildcard.preferences.v1", JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 10 }));
    localStorage.setItem("iva.wildcard.save.v1", JSON.stringify({ version: 1, mode: "bot", level: 10, history: [], state: saved }));
  }, state);
  await page.goto("/");
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(page.locator(".enemy-cards")).toHaveAttribute("aria-label", "Карт соперника: 3");
  await expect(page.locator(".enemy-cards button, .enemy-cards [title]")).toHaveCount(0);
  await page.getByRole("button", { name: "Состав колоды" }).click();
  const deck = page.getByRole("dialog");
  await expect(deck.getByRole("listitem").filter({ hasText: "Криостаз" })).toContainText("×3");
});
test("new game, legal move, bot, reload, RU/EN and protected replacement", async ({
  page,
}) => {
  await flat(page);
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  await cell(page, "e2");
  await cell(page, "e4");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("iva.wildcard.save.v1")!).state
            .turnSerial,
      ),
    )
    .toBeGreaterThanOrEqual(2);
  const saved = await page.evaluate(() =>
    localStorage.getItem("iva.wildcard.save.v1"),
  );
  await page.reload();
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  expect(
    await page.evaluate(() => localStorage.getItem("iva.wildcard.save.v1")),
  ).toBe(saved);
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByText("Your hand", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "New game", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Start over?" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("iva.wildcard.save.v1")!).state
          .turnSerial,
    ),
  ).toBeGreaterThanOrEqual(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("all seven card lessons commit real legal actions and preserve an ordinary save", async ({
  page,
}) => {
  await flat(page);
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  const before = await page.evaluate(() =>
    localStorage.getItem("iva.wildcard.save.v1"),
  );
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Обучение", exact: true }).click();
  await page.getByRole("button", { name: /Карантин/ }).click();
  await cell(page, "b4");
  await cell(page, "c3");
  await cell(page, "d5");
  await confirm(page);
  await page.getByRole("button", { name: "Дальше", exact: true }).click();
  await page.getByRole("button", { name: /Задний ход/ }).click();
  await cell(page, "c4");
  await cell(page, "d3");
  await confirm(page);
  await page.getByRole("button", { name: "Дальше", exact: true }).click();
  await page.getByRole("button", { name: /Криостаз/ }).click();
  await cell(page, "a6");
  await confirm(page);
  await page.getByRole("button", { name: "Дальше", exact: true }).click();
  await page.getByRole("button", { name: /Ледниковый фронт/ }).click();
  await cell(page, "c3");
  await confirm(page);
  await page.getByRole("button", { name: "Дальше", exact: true }).click();
  await page.getByRole("button", { name: /Долг крови/ }).click();
  await cell(page, "c3");
  await confirm(page);
  await page.getByRole("button", { name: "Дальше", exact: true }).click();
  await page.getByRole("button", { name: /Тектоника/ }).click();
  await cell(page, "c3");
  await confirm(page);
  await page.getByRole("button", { name: "Дальше", exact: true }).click();
  await page.getByRole("button", { name: /Перестановка судеб/ }).click();
  await cell(page, "c7");
  await cell(page, "c8");
  await page.getByLabel("Превращение", { exact: true }).selectOption("knight");
  await confirm(page);
  await page
    .getByRole("button", { name: "Завершить обучение", exact: true })
    .click();
  expect(
    await page.evaluate(() => localStorage.getItem("iva.wildcard.save.v1")),
  ).toBe(before);
  await expect(
    page.getByRole("button", { name: "Продолжить", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("hotseat hides the next hand until the recipient reveals it", async ({
  page,
}) => {
  await flat(page);
  await page.getByRole("button", { name: "С другом", exact: true }).click();
  await page
    .getByRole("button", { name: "На одном устройстве", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Показать мою руку", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".hand .wc-card")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Показать мою руку", exact: true })
    .click();
  await expect(page.locator(".hand .wc-card")).toHaveCount(3);
  await cell(page, "e2");
  await cell(page, "e4");
  await expect(page.locator(".hand .wc-card")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Показать мою руку", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(page.locator(".hand .wc-card")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Показать мою руку", exact: true })
    .click();
  await expect(page.locator(".hand .wc-card")).toHaveCount(3);
});
test("3D renderer mounts, draws and recovers to 2D on context loss", async ({
  page,
}) => {
  let releaseModel!: () => void;
  const modelDownload = new Promise<void>(resolve => { releaseModel = resolve });
  await page.route(url => url.pathname.endsWith("/assets/wildcard/atelier/pieces.glb"), async route => {
    await modelDownload;
    await route.continue();
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "en", view: "3d", volume: 0, level: 1 }),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "New game", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  const pawn = page.locator('.keyboard-board [data-square="e2"]');
  try {
    await pawn.click();
    await expect(pawn).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('.wc-board-3d[data-model="sculpted"]')).toHaveCount(0);
  } finally {
    releaseModel();
  }
  const canvas = page.locator('.wc-board-3d[data-model="sculpted"] canvas');
  await expect(canvas).toBeVisible({ timeout: 30000 });
  await expect(pawn).toHaveAttribute("aria-selected", "true");
  expect(await canvas.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const gl = (element as HTMLCanvasElement).getContext("webgl2");
    const loss = gl?.getExtension("WEBGL_lose_context");
    if (!loss || !gl || gl.drawingBufferWidth < 100 || gl.drawingBufferHeight < 100) return false;
    if (document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) !== element) return false;
    loss.loseContext();
    return true;
  })).toBe(true);
  await expect(page.locator(".board-wrap>.wc-board-2d")).toBeVisible();
  await expect(page.locator('.board-wrap>.wc-board-2d [data-square="e2"]')).toHaveAttribute("aria-selected", "true");
  await cell(page, "e4");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("iva.wildcard.save.v1")!).state
            .turnSerial,
      ),
    )
    .toBeGreaterThanOrEqual(1);
});

test("an outdated online command refreshes the board and allows another legal move", async ({
  page,
}) => {
  const { createInitialState, applyCommand, projectState } = await import(
    "../../src/core"
  );
  let state = createInitialState(19),
    revision = 0,
    rejected = false;
  const reply = () => ({
    roomId: "stale-table",
    side: "white",
    revision,
    state: projectState(state, "white"),
    players: { white: { name: "A" }, black: { name: "B" } },
    status: "playing",
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "en", view: "2d", volume: 0, level: 1 }),
    );
    localStorage.setItem(
      "iva.wildcard.room.v1",
      JSON.stringify({
        roomId: "stale-table",
        token: "test-seat",
        side: "white",
      }),
    );
    localStorage.setItem("iva.wildcard.last-session", "online");
  });
  await page.route("**/api/wildcard/rooms/stale-table**", async (route) => {
    if (route.request().method() === "POST") {
      if (!rejected) {
        rejected = true;
        state = applyCommand(state, {
          type: "move",
          pieceId: "white-e2",
          to: "e4",
        }).state;
        state = applyCommand(state, {
          type: "move",
          pieceId: "black-e7",
          to: "e5",
        }).state;
        revision = 2;
        await route.fulfill({ status: 409, json: { error: "staleRevision" } });
        return;
      }
      state = applyCommand(state, route.request().postDataJSON().command).state;
      revision++;
    }
    await route.fulfill({ json: reply() });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".board-wrap>.wc-board-2d")).toBeVisible();
  await cell(page, "d2");
  await cell(page, "d4");
  await expect(page.getByRole("status")).toContainText("The position changed");
  await expect(
    page.getByRole("button", { name: "Retry move", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("gridcell", { name: "e4 White pawn", exact: true }),
  ).toBeVisible();
  await cell(page, "d2");
  await cell(page, "d4");
  await expect.poll(() => revision).toBe(3);
});
