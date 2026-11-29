import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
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
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "en", view: "3d", volume: 0, level: 1 }),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "New game", exact: true }).click();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect
    .poll(
      () =>
        page.locator("canvas").evaluate((c) => (c as HTMLCanvasElement).width),
      { timeout: 20000 },
    )
    .toBeGreaterThan(100);
  await page.waitForTimeout(500);
  await page
    .locator("canvas")
    .evaluate((c) =>
      c.dispatchEvent(new Event("webglcontextlost", { cancelable: true })),
    );
  await expect(page.locator(".board-wrap>.wc-board-2d")).toBeVisible();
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
    .toBeGreaterThanOrEqual(1);
});
