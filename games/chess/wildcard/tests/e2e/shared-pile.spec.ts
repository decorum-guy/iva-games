import { expect, test } from "@playwright/test";
import { createInitialState, createPosition } from "../../src/core";
import type { CardType, GameState, Side } from "../../src/core";

function onlyCard(state: GameState, side: Side, type: CardType) {
  const cards = [...state.hands[side], ...state.decks[side]];
  const chosen = cards.find(card => card.type === type)!;
  state.hands[side] = [chosen];
  state.decks[side] = cards.filter(card => card.id !== chosen.id);
  return state;
}

async function open(page: import("@playwright/test").Page, state: GameState, mode: "bot" | "hotseat") {
  await page.addInitScript(({ saved, playMode }) => {
    localStorage.setItem("iva.wildcard.preferences.v1", JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 1 }));
    localStorage.setItem("iva.wildcard.save.v1", JSON.stringify({ version: 1, mode: playMode, level: 1, history: [], state: saved }));
  }, { saved: state, playMode: mode });
  await page.goto("/");
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  if (mode === "hotseat") await page.getByRole("button", { name: "Показать мою руку", exact: true }).click();
}

const pile = (page: import("@playwright/test").Page) => page.locator(".played-pile");
const cell = (page: import("@playwright/test").Page, square: string) => page.locator(`.board-wrap>.wc-board-2d [data-square="${square}"]`);

test("both players place cards in one persistent public pile", async ({ page }, info) => {
  const state = onlyCard(onlyCard(createInitialState(123), "white", "metamorphosis"), "black", "cryo");
  await open(page, state, "hotseat");
  await expect(pile(page)).toHaveAttribute("aria-label", /Следующая сыгранная карта появится здесь/);

  await page.getByRole("button", { name: /Метаморфоза/ }).click();
  await cell(page, "e2").click();
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
  await page.getByRole("button", { name: "Показать мою руку", exact: true }).click();
  await expect(pile(page)).toHaveAttribute("aria-label", /Метаморфоза, Белые.*1/);
  await expect(pile(page).locator("[data-card-type]")).toHaveAttribute("data-card-type", "metamorphosis");

  await expect(cell(page, "e2")).toHaveClass(/card-effect/);
  await expect(page.locator(".last-action")).toContainText("e2 · пешка → конь");
  await page.getByRole("button", { name: "Посмотреть ход" }).click();
  const review = page.getByRole("dialog");
  await expect(review.locator('[data-square="e2"]')).toHaveAttribute("aria-label", /Белые пешка/);
  await review.getByRole("button", { name: "После хода" }).click();
  await expect(review.locator('[data-square="e2"]')).toHaveAttribute("aria-label", /Белые конь/);
  await expect(review.getByRole("gridcell").first()).toBeDisabled();
  await review.getByRole("button", { name: "Close / Закрыть" }).click();

  await page.getByRole("button", { name: /Криостаз/ }).click();
  await expect(pile(page)).toHaveAttribute("aria-label", /Метаморфоза, Белые.*1/);
  await cell(page, "e2").click();
  await page.getByRole("button", { name: "Показать мою руку", exact: true }).click();
  await expect(pile(page)).toHaveAttribute("aria-label", /Криостаз, Чёрные.*2/);
  await expect(pile(page).locator("[data-card-type]")).toHaveAttribute("data-card-type", "cryo");
  await page.screenshot({ path: info.outputPath("shared-pile.png"), scale: "css" });
  const resumed = await page.context().newPage();
  await resumed.goto("/");
  await resumed.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(pile(resumed)).toHaveAttribute("aria-label", /Криостаз, Чёрные.*2/);
  await resumed.getByRole("button", { name: "EN", exact: true }).click();
  await expect(pile(resumed)).toHaveAttribute("aria-label", /Cryostasis, Black.*2/);
  await resumed.getByRole("button", { name: "Menu", exact: true }).click();
  await resumed.getByRole("button", { name: "Undo turn", exact: true }).click();
  await expect(pile(resumed)).toHaveAttribute("aria-label", /Metamorphosis, White.*1/);
});

test("AI card is placed face up on the shared pile", async ({ page }, info) => {
  const state = onlyCard(createPosition([
    { id: "wk", side: "white", type: "king", square: "f7" },
    { id: "wr", side: "white", type: "rook", square: "h1" },
    { id: "bk", side: "black", type: "king", square: "h8" },
  ], { side: "black", turnSerial: 1 }), "black", "cryo");
  await open(page, state, "bot");
  await expect(pile(page).locator("[data-card-type]")).toHaveAttribute("data-card-type", "cryo", { timeout: 20000 });
  await expect(pile(page)).toHaveAttribute("aria-label", /Криостаз, Чёрные.*1/);
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("iva.wildcard.save.v1")!).state.playedCards?.length)).toBe(1);
  await page.screenshot({ path: info.outputPath("bot-card-pile.png"), scale: "css" });
});
