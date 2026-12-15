import { expect, test } from "@playwright/test";
import { createGame } from "../../src/core";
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
  await expect(cell(page, "b1")).toHaveAttribute("aria-label", /Белые, (конь и ладья|ладья и конь)/);
  await page.reload();
  await page.getByRole("button", { name: /Продолжить/ }).click();
  await expect(cell(page, "b1")).toHaveAttribute("aria-label", /Белые, (конь и ладья|ладья и конь)/);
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
  await page.getByTestId('tutorial-start').click();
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
    const tutor = page.locator(".fusion-tutor");
    await expect(tutor).toHaveAttribute("data-solved","true");
    if (i===6) await expect(tutor.getByRole("status")).toContainText("Мат.");
    await page
      .getByRole("button", {
        name: i === 6 ? "Закончить обучение" : i<2 ? "Показать ответ чёрных" : "Новый пример",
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
  const emblem = page.getByRole("img", { name: "Rook and knight on one base" });
  await expect(emblem).toBeInViewport({ ratio: 1 });
  await emblem.evaluate((img: HTMLImageElement) => img.decode());
  expect(await emblem.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: /More options/ })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
    await page.evaluate(() => innerHeight + 1),
  );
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
  await page.setViewportSize({ width: 1024, height: 500 });
  await page.goto("/");
  await expect(page.locator(".home-board canvas")).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1366, height: 768 });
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

test("a joined invitation reload resumes without opening the join dialog", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "chimera.settings.v1",
      JSON.stringify({
        lang: "en",
        view: "2d",
        volume: 0,
        color: "white",
        level: 4,
        reduced: true,
      }),
    );
    localStorage.setItem(
      "chimera.room.v1",
      JSON.stringify({
        roomId: "resume-test",
        token: "test-seat-token",
        side: "black",
      }),
    );
    localStorage.setItem("chimera.active-mode.v1", "online");
  });
  await page.route("**/api/chimera/rooms/resume-test", (route) =>
    route.fulfill({
      json: {
        roomId: "resume-test",
        side: "black",
        revision: 2,
        state: createGame(),
        players: {
          white: { name: "White friend" },
          black: { name: "Black friend" },
        },
        status: "playing",
      },
    }),
  );
  const newSeatRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/join")) newSeatRequests.push(request.method());
  });
  await page.goto("/?room=resume-test");
  const address = page.getByRole("textbox", { name: "Invite link" });
  await expect(address).toHaveValue(/\/chimera\/\?room=resume-test$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".player-strip").first()).toHaveAttribute(
    "data-player",
    "white",
  );
  await expect(page.locator(".player-strip").last()).toHaveAttribute(
    "data-player",
    "black",
  );
  await page.reload();
  await expect(address).toHaveValue(/\/chimera\/\?room=resume-test$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Black friend", { exact: true })).toBeVisible();
  expect(newSeatRequests).toEqual([]);
});
