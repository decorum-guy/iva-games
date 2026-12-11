import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const board = ".board-wrap>.wc-board-2d";
const cell = (page: Page, square: string) =>
  page.locator(`${board} [data-square="${square}"]`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const card = (page: Page, name: string) =>
  page.locator(".hand").getByRole("button", { name: new RegExp(name) });
const squares = (page: Page, selector: string) =>
  page
    .locator(`${board} ${selector}`)
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-square")!).sort(),
    );
async function targets(page: Page, expected: string[]) {
  await expect
    .poll(() => squares(page, ".target"))
    .toEqual([...expected].sort());
}

const thirdRank = "abcdefgh".split("").map((file) => `${file}3`);
const knightMoves = ["a2", "a4", "b1", "b5", "d1", "d5", "e2", "e4"];
const quarantineSquares = "abcdefgh"
  .split("")
  .flatMap((file) =>
    Array.from({ length: 8 }, (_, rank) => `${file}${rank + 1}`).filter(
      (square) => !["a1", "h8", "c3", "g7"].includes(square),
    ),
  );
const lessons = [
  {
    name: "Карантин",
    initial: quarantineSquares,
    hint: "Выберите пустую клетку.",
    steps: [
      { square: "b4", targets: ["c3"] },
      { square: "c3", targets: knightMoves },
    ],
    finish: { square: "d5", hint: "Выберите подсвеченную клетку для хода. Касание цели разыграет карту." },
    invalid: "g7",
  },
  {
    name: "Задний ход",
    initial: ["c4"],
    hint: "Выберите подсвеченную пешку.",
    steps: [
      { square: "c4", targets: ["d3"] },
    ],
    finish: { square: "d3", hint: "Выберите подсвеченную клетку для отступления. Касание цели разыграет карту." },
    invalid: "c3",
  },
  {
    name: "Криостаз",
    initial: ["a6"],
    hint: "Выберите подсвеченную цель. Касание цели разыграет карту.",
    steps: [],
    finish: { square: "a6", hint: "Выберите подсвеченную цель. Касание цели разыграет карту." },
    invalid: "b2",
  },
  {
    name: "Ледниковый фронт",
    initial: thirdRank,
    hint: "Выберите подсвеченную цель.",
    steps: [{ square: "c3", targets: ["c3", "g3"] }],
    back: thirdRank,
    invalid: "b2",
  },
  {
    name: "Долг крови",
    initial: ["c3"],
    hint: "Выберите подсвеченную цель.",
    steps: [{ square: "c3", targets: ["c3"] }],
    back: ["c3"],
    invalid: "c8",
  },
  {
    name: "Тектоника",
    initial: thirdRank,
    hint: "Выберите подсвеченную цель.",
    steps: [{ square: "c3", targets: ["c3", "d3"] }],
    back: thirdRank,
    invalid: "a1",
  },
  {
    name: "Перестановка судеб",
    initial: ["c7", "c8"],
    hint: "Выберите первую подсвеченную фигуру.",
    steps: [
      { square: "c7", targets: ["c8"] },
      { square: "c8", targets: ["c7", "c8"] },
    ],
    back: ["c8"],
    invalid: "a1",
  },
];

test("returning to the previous game from a completed lesson restores playable targets", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 1 }),
    ),
  );
  await page.goto("/");
  await button(page, "С другом").click();
  await button(page, "На одном устройстве").click();
  await button(page, "Показать мою руку").click();
  const saved = await page.evaluate(() =>
    localStorage.getItem("iva.wildcard.save.v1"),
  );
  await button(page, "Меню").click();
  await button(page, "Обучение").click();
  await page.getByTestId('tutorial-start').click();
  await card(page, "Карантин").click();
  for (const square of ["b4", "c3", "d5"]) await cell(page, square).click();
  await expect(button(page, "Дальше")).toBeVisible();
  await button(page, "Меню").click();
  await button(page, "Новая партия").click();
  await button(page, "Начать партию").click();
  await button(page, "Продолжить прежнюю").click();
  await expect(page.locator(".lesson")).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("iva.wildcard.save.v1")),
  ).toBe(saved);
  await button(page, "Показать мою руку").click();
  await cell(page, "e2").click();
  await targets(page, ["e3", "e4"]);
  await cell(page, "e4").click();
  await expect(button(page, "Показать мою руку")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("iva.wildcard.save.v1")!).state
            .turnSerial,
      ),
    )
    .toBe(1);
});

test("all seven lessons keep legal hints, previews and cancellation coherent", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Only preferences are configured; lesson positions come from the real UI.
  await page.addInitScript(() =>
    localStorage.setItem(
      "iva.wildcard.preferences.v1",
      JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 1 }),
    ),
  );
  await page.goto("/");
  await button(page, "Обучение").click();
  await page.getByTestId('tutorial-start').click();
  await expect(page.locator("canvas")).toHaveCount(0);

  await cell(page, "c3").click();
  await cell(page, "d5").click();
  await expect(cell(page, "c3")).toHaveAttribute("aria-label", /Белые конь/);
  await expect(cell(page, "d5")).toHaveAttribute("aria-label", "d5");
  await expect(card(page, "Карантин")).toBeEnabled();
  await expect(page.getByRole("status")).toContainText(
    "Сначала выберите карту урока.",
  );
  await targets(page, []);

  for (const [index, lesson] of lessons.entries()) {
    await test.step(`Lesson ${index + 1}: ${lesson.name}`, async () => {
      await expect(page.locator(".lesson")).toContainText(
        `Урок ${index + 1} / 7`,
      );
      if (index === 2) await expect(page.locator(`${board} .in-check`)).toHaveAttribute("aria-label", /король, шах/);
      await card(page, lesson.name).click();
      await targets(page, lesson.initial);
      await expect(page.locator(".next-action")).toHaveText(lesson.hint);
      if (index === 3) {
        await expect(button(page, "Ряд")).toHaveClass("active");
        await expect(button(page, "Вертикаль")).toHaveCount(0);
      }
      if (index === 5)
        await expect(button(page, "Вправо →")).toHaveClass("active");
      for (const step of lesson.steps) {
        await cell(page, step.square).click();
        await targets(page, step.targets);
      }
      if (lesson.finish) {
        const ready = lesson.steps.at(-1)?.targets ?? lesson.initial;
        await expect(page.locator(".next-action")).toHaveText(lesson.finish.hint);
        await cell(page, lesson.invalid).click();
        await targets(page, ready);
        await expect(button(page, "Дальше")).toHaveCount(0);
        await expect(button(page, "Подтвердить")).toHaveCount(0);
        await button(page, "Отменить карту").click();
        await targets(page, []);
        expect(await squares(page, '[aria-selected="true"]')).toEqual([]);

        await card(page, lesson.name).click();
        await targets(page, lesson.initial);
        for (const step of lesson.steps) await cell(page, step.square).click();
        await cell(page, lesson.finish.square).click();
        await expect(button(page, "Дальше")).toBeVisible();
        await expect(page.locator(".confirm-action")).toHaveCount(0);
        await button(page, "Дальше").click();
        return;
      }

      await expect(button(page, "Подтвердить")).toBeVisible();
      await expect(page.locator(".next-action")).toHaveText(
        "Проверьте цели и подтвердите карту.",
      );

      const preview = await page.locator(".confirm-action").innerText();
      const chosen = await squares(page, '[aria-selected="true"]');
      const invalid = cell(page, lesson.invalid);
      // A physical pointer click can land on a disabled preview board. Do not
      // force dispatch: the user's click must leave the pending command intact.
      const bounds = await invalid.boundingBox();
      expect(bounds).not.toBeNull();
      await page.mouse.click(
        bounds!.x + bounds!.width / 2,
        bounds!.y + bounds!.height / 2,
      );
      await expect(page.locator(".confirm-action")).toHaveText(preview, {
        useInnerText: true,
      });
      expect(await squares(page, '[aria-selected="true"]')).toEqual(chosen);
      await targets(page, lesson.steps.at(-1)!.targets);

      if (index === 3 || index === 5) {
        await button(page, index === 3 ? "Ряд" : "← Влево").click();
        await expect(page.locator(".confirm-action")).toHaveCount(0);
        expect(await squares(page, '[aria-selected="true"]')).toEqual([]);
        await targets(page, thirdRank);
        await cell(page, "c3").click();
        if (index === 5)
          await expect(page.locator(".action-preview")).toHaveText(
            "c3 → b3 · d3 → c3",
          );
      }

      await button(page, "Назад").click();
      await expect(page.locator(".confirm-action")).toHaveCount(0);
      await targets(page, lesson.back);
      if (index === 6) {
        await cell(page, "c7").click();
        await targets(page, ["c7", "c8"]);
        expect(await squares(page, '[aria-selected="true"]')).toEqual([]);
      }
      await button(page, "Отменить карту").click();
      await targets(page, []);
      expect(await squares(page, '[aria-selected="true"]')).toEqual([]);
      await expect(page.locator(".confirm-action")).toHaveCount(0);

      await card(page, lesson.name).click();
      await targets(page, lesson.initial);
      for (const step of lesson.steps) await cell(page, step.square).click();
      if (index === 6)
        await page
          .getByLabel("Превращение", { exact: true })
          .selectOption("knight");
      await button(page, "Подтвердить").click();
      await button(page, index === 6 ? "Завершить обучение" : "Дальше").click();
    });
  }
  await expect(button(page, "Обучение")).toBeVisible();
  expect(errors).toEqual([]);
});
