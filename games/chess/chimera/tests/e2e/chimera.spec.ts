import { expect, test } from "@playwright/test";
async function flat(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await page.getByLabel("Вид доски").selectOption("2d");
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
}
const cell = (page: import("@playwright/test").Page, name: string) =>
  page.locator('.match-main [data-square="' + name + '"]');
test("fresh entry, hotseat fusion, reload recovery and protected save", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await flat(page);
  await page.getByRole("button", { name: /С другом/ }).click();
  await page
    .getByRole("button", { name: "На одном устройстве", exact: true })
    .click();
  await cell(page, "a1").click();
  await page.getByRole("button", { name: "Соединить", exact: true }).click();
  await cell(page, "b1").click();
  await expect(cell(page, "b1")).toHaveAttribute("aria-label", /N\+R|R\+N/);
  await page.reload();
  await page.getByRole("button", { name: /Продолжить/ }).click();
  await expect(cell(page, "b1")).toHaveAttribute("aria-label", /N\+R|R\+N/);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая партия", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Начать новую партию?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Остаться", exact: true }).click();
  await expect(page.getByRole("button", { name: /Продолжить/ })).toBeVisible();
  expect(errors).toEqual([]);
});
test("seven real tutorial actions, promotion and final checkmate preserve ordinary save", async ({
  page,
}) => {
  await page.goto("/");
  await flat(page);
  await page.getByRole("button", { name: /С другом/ }).click();
  await page
    .getByRole("button", { name: "На одном устройстве", exact: true })
    .click();
  await cell(page, "e2").click();
  await cell(page, "e4").click();
  const saved = await page.evaluate(() =>
    localStorage.getItem("chimera.match.v1"),
  );
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: /Обучение/ }).click();
  const steps = [
    ["d1", "d3", "Соединить", ""],
    ["d3", "f4", "", ""],
    ["f4", "f7", "Разделить", "Ладья"],
    ["d1", "d4", "", ""],
    ["e2", "f4", "Разделить", "Конь"],
    ["b7", "b8", "", ""],
    ["g6", "g7", "", ""],
  ];
  for (let i = 0; i < steps.length; i++) {
    const [from, to, op, part] = steps[i];
    await cell(page, from).click();
    if (op) await page.getByRole("button", { name: op, exact: true }).click();
    if (part)
      await page.getByRole("button", { name: part, exact: true }).click();
    await cell(page, to).click();
    if (i === 5)
      await page.getByRole("button", { name: "Конь", exact: true }).click();
    await expect(
      page.getByText("Получилось. Посмотри, как изменилось поле."),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: i === 6 ? "Закончить обучение" : "Дальше",
        exact: true,
      })
      .click();
  }
  expect(
    await page.evaluate(() => localStorage.getItem("chimera.match.v1")),
  ).toBe(saved);
  await expect(page.getByRole("button", { name: /Продолжить/ })).toBeVisible();
});
test("RU/EN and short screens keep board and actions inside viewport", async ({
  page,
}) => {
  await page.goto("/");
  await flat(page);
  await page.getByRole("button", { name: "Сменить язык", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Strength in combination." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect(page.getByRole("grid", { name: "Chess board" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    iw: innerWidth,
    h: document.documentElement.scrollHeight,
    ih: innerHeight,
  }));
  expect(dimensions.w).toBeLessThanOrEqual(dimensions.iw);
  expect(dimensions.h).toBeLessThanOrEqual(dimensions.ih + 1);
  await expect(
    page.getByRole("button", { name: "Menu", exact: true }),
  ).toBeVisible();
});
test("real WebGL renders original models and can switch to 2D", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await page
    .getByRole("button", { name: "Начать партию", exact: true })
    .click();
  const canvas = page.locator(".match-main canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(900);
  expect(
    await canvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const gl = c.getContext("webgl2");
      return gl ? gl.getParameter(gl.VERSION) : null;
    }),
  ).toContain("WebGL");
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await expect(
    page.getByRole("grid", { name: "Шахматная доска" }),
  ).toBeVisible();
});
