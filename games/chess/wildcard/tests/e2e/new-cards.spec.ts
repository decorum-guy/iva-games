import { expect, test } from "@playwright/test";
import { applyCommand, createInitialState } from "../../src/core";
import type { CardType, GameState } from "../../src/core";

function putInHand(state: GameState, side: "white" | "black", type: CardType) {
  const cards = [...state.hands[side], ...state.decks[side]];
  const chosen = cards.find(card => card.type === type)!;
  state.hands[side] = [chosen, ...cards.filter(card => card.id !== chosen.id).slice(0, 2)];
  state.decks[side] = cards.filter(card => !state.hands[side].some(held => held.id === card.id));
  return state;
}
async function open(page: import("@playwright/test").Page, state: GameState) {
  await page.addInitScript(saved => {
    localStorage.setItem("iva.wildcard.preferences.v1", JSON.stringify({ lang: "ru", view: "2d", volume: 0, level: 1 }));
    localStorage.setItem("iva.wildcard.save.v1", JSON.stringify({ version: 1, mode: "hotseat", level: 1, history: [], state: saved }));
  }, state);
  await page.goto("/");
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Показать мою руку", exact: true }).click();
}
const cell = (page: import("@playwright/test").Page, square: string) => page.locator(`.board-wrap>.wc-board-2d [data-square="${square}"]`);
const saved = (page: import("@playwright/test").Page) => page.evaluate(() => JSON.parse(localStorage.getItem("iva.wildcard.save.v1")!).state as GameState);

test("Double makes a visible, selectable copy and confirms to the saved game", async ({ page }, info) => {
  await open(page, putInHand(createInitialState(9), "white", "duplicate"));
  await page.getByRole("button", { name: /Двойник/ }).click();
  await expect(cell(page, "e2")).toHaveClass(/target/);
  await cell(page, "e2").click();
  await expect(cell(page, "e3")).toHaveClass(/target/);
  await page.screenshot({ path: info.outputPath("double-targets.png"), scale: "css" });
  await cell(page, "e3").click();
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
  await expect.poll(async () => (await saved(page)).pieces.some(piece => piece.square === "e3" && piece.type === "pawn")).toBe(true);
});

test("Metamorphosis promotes the chosen pawn in place", async ({ page }, info) => {
  await open(page, putInHand(createInitialState(10), "white", "metamorphosis"));
  await page.getByRole("button", { name: /Метаморфоза/ }).click();
  await expect(cell(page, "e2")).toHaveClass(/target/);
  await page.screenshot({ path: info.outputPath("metamorphosis-targets.png"), scale: "css" });
  await cell(page, "e2").click();
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
  await expect.poll(async () => (await saved(page)).pieces.find(piece => piece.square === "e2")?.type).toBe("knight");
});

test("card confirmation remains fully visible beside the board", async ({ page }, info) => {
  await open(page, putInHand(createInitialState(12), "white", "cryo"));
  await page.getByRole("button", { name: /Криостаз/ }).first().click();
  await cell(page, "e7").click();
  const button = page.getByRole("button", { name: "Подтвердить", exact: true });
  await expect(button).toBeVisible();
  const buttonBox = await button.boundingBox();
  const panelBox = await page.locator(".action-panel").boundingBox();
  expect(buttonBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  expect(buttonBox!.x).toBeGreaterThanOrEqual(panelBox!.x);
  expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width);
  expect(buttonBox!.y).toBeGreaterThanOrEqual(panelBox!.y);
  expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(panelBox!.y + panelBox!.height);
  expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await page.screenshot({ path: info.outputPath("card-confirmation.png"), scale: "css" });
});

test("Mirror reply offers the reflected legal move and nothing else for that pawn", async ({ page }, info) => {
  let state = putInHand(createInitialState(11), "black", "mirror");
  state = applyCommand(state, { type: "move", pieceId: "white-e2", to: "e4" }).state;
  await open(page, state);
  await page.getByRole("button", { name: /Зеркальный ответ/ }).click();
  await expect(cell(page, "e7")).toHaveClass(/target/);
  await cell(page, "e7").click();
  await expect(cell(page, "e5")).toHaveClass(/target/);
  await expect(cell(page, "e6")).not.toHaveClass(/target/);
  await page.screenshot({ path: info.outputPath("mirror-targets.png"), scale: "css" });
  await cell(page, "e5").click();
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
  await expect.poll(async () => (await saved(page)).pieces.find(piece => piece.id === "black-e7")?.square).toBe("e5");
});
