import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { applyAction, createInitialState } from "../../src/core";
import type { Action, State } from "../../src/core";

const SAVE = "iva.chorus.save.v1";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const cell = (page: Page, square: string) =>
  page.locator(`.board-grid [data-square="${square}"]`);
const saved = (page: Page) =>
  page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? "null") as { state: State },
    SAVE,
  );
async function order(page: Page, from: string, to: string) {
  await cell(page, from).click();
  await cell(page, to).click();
  await button(page, "Выполнить приказ").click();
}
async function completeFirstLesson(page: Page) {
  await button(page, "Обучение").click();
  await page.getByTestId('tutorial-start').click();
  await order(page, "a2", "a4");
  await expect(
    page.locator('.lesson [role=status]'),
  ).toContainText('Весь ряд');
  await button(page, "Выйти из обучения").click();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.chorus.preferences.v1",
      JSON.stringify({ language: "ru", sound: false, view: "2d" }),
    ),
  );
  await page.goto("./");
});

test("Leave tutorial exits a completed lesson and Continue restores the playable saved match", async ({
  page,
}) => {
  await button(page, "С другом").click();
  await button(page, "На одном устройстве").click();
  await button(page, "Начать партию").click();
  await order(page, "b1", "c3");
  await expect.poll(async () => (await saved(page)).state.ply).toBe(1);
  const before = (await saved(page)).state;
  await button(page, "Меню").click();
  await completeFirstLesson(page);
  expect((await saved(page)).state).toEqual(before);
  await button(page, "Продолжить").click();
  await expect(page.locator(".lesson")).toHaveCount(0);
  await expect(cell(page, "c3")).toHaveAttribute("aria-label", /Белые Кони/);
  await expect(cell(page, "a2")).toHaveAttribute("aria-label", /Белые Пешки/);
  await order(page, "b8", "c6");
  await expect.poll(async () => (await saved(page)).state.ply).toBe(2);
  expect((await saved(page)).state.history[1].side).toBe("black");
});

for (const join of [false, true]) {
  test(`${join ? "Joining" : "Creating"} an online room after a completed lesson permits an ordinary order`, async ({
    page,
  }) => {
    let state = createInitialState();
    if (join)
      state = applyAction(state, { kind: "order", piece: "N", dx: 1, dy: 2 });
    let revision = state.ply;
    let commands = 0;
    const snapshot = () => ({
      roomId: "tutorial-exit",
      token: "t".repeat(43),
      side: join ? "black" : "white",
      revision,
      state,
      players: { white: { name: "One" }, black: { name: "Two" } },
      status: "playing",
    });
    await page.route("**/api/chorus/rooms**", async (route) => {
      if (route.request().url().endsWith("/commands")) {
        const { command } = route.request().postDataJSON() as {
          command: Action;
        };
        state = applyAction(state, command);
        revision++;
        commands++;
      }
      await route.fulfill({ json: snapshot() });
    });
    await completeFirstLesson(page);
    await button(page, "С другом").click();
    await button(page, "По сети").click();
    if (join)
      await page
        .getByLabel("Код комнаты", { exact: true })
        .fill("tutorial-exit");
    await button(page, join ? "Войти" : "Создать комнату").click();
    await expect(page.locator(".lesson")).toHaveCount(0);
    await expect(page.locator(".order-panel")).toBeVisible();
    await order(page, join ? "b8" : "b1", join ? "c6" : "c3");
    await expect.poll(() => commands).toBe(1);
    expect(state.ply).toBe(join ? 2 : 1);
  });
}

test("selecting a choir keeps all lesson controls above the orders on short screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await button(page, "Обучение").click();
  await page.getByTestId("tutorial-start").click();
  await cell(page, "a2").click();
  const nav = page.locator(".chess-lesson-nav");
  await expect(page.locator(".legal-order-list")).toBeInViewport({ ratio: 0.98 });
  for (const control of await nav.getByRole("button").all()) {
    await expect(control).toBeInViewport({ ratio: 0.98 });
  }
  await nav.getByRole("button", { name: "Назад" }).click();
  await expect(page.locator(".legal-order-list")).toHaveCount(0);
});
