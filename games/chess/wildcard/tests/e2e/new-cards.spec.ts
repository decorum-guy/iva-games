import { expect, test } from "@playwright/test";
import { applyCommand, createInitialState, createPosition, PREVIOUS_DECK } from "../../src/core";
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

test("frost and debt keep distinct marks on the same pawn and expire on their own turns", async ({page}) => {
  const start = createInitialState(17);
  putInHand(start, "white", "debt");
  putInHand(start, "black", "cryo");
  await open(page, start);
  const pawn = cell(page, "e2");
  const reveal = page.getByRole("button", { name: "Показать мою руку", exact: true });
  await page.locator(".hand").getByRole("button", { name: /Долг крови/ }).first().click();
  await pawn.click();
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
  await reveal.click();
  await page.locator(".hand").getByRole("button", { name: /Криостаз/ }).first().click();
  await pawn.click();
  await reveal.click();
  await expect(pawn).toHaveAccessibleName(/заморожена, долг крови/);
  await expect(pawn.locator("img")).toHaveAttribute("src", /w-pawn-frost-debt\.webp/);
  await expect.poll(() => pawn.locator("img").evaluate(im => (im as HTMLImageElement).naturalWidth)).toBe(640);
  const ice = await pawn.locator(".wc-frost-mark").boundingBox();
  const debt = await pawn.locator(".wc-debt-mark").boundingBox();
  expect(ice!.x + ice!.width).toBeLessThanOrEqual(debt!.x);
  for (const [from, to] of [["d2", "d4"], ["d7", "d5"], ["g1", "f3"]]) {
    await cell(page, from).click();
    await cell(page, to).click();
    await reveal.click();
    const thawed = from === "g1";
    await expect(pawn.locator(".wc-debt-mark")).toHaveCount(0);
    await expect(pawn.locator(".wc-frost-mark")).toHaveCount(thawed ? 0 : 1);
    await expect(pawn.locator("img")).toHaveAttribute("src", thawed ? /w-pawn\.webp/ : /w-pawn-frost\.webp/);
  }
});

for (const [type, title, path, action] of [
  ["cryo", "Криостаз", ["d3"], { targetId: "bn" }],
  ["reverse", "Задний ход", ["c4", "d3"], { targetId: "wp", move: { pieceId: "wp", to: "d3" } }],
  ["quarantine", "Карантин", ["b4", "c4", "c5"], { target: "b4", move: { pieceId: "wp", to: "c5" } }],
] as const) {
  test(`${title} leaves cancellation private and spends the card once on the final square`, async ({ page }) => {
    const initial = putInHand(createPosition([
      { id: "wk", side: "white", type: "king", square: "h1" },
      { id: "bk", side: "black", type: "king", square: "h8" },
      { id: "wp", side: "white", type: "pawn", square: "c4" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
    ]), "white", type);
    const card = initial.hands.white[0];
    const expected = applyCommand(initial, { type: "play", cardId: card.id, ...action }).state;
    await open(page, initial);
    const hand = page.locator(".hand").getByRole("button", { name: new RegExp(title) }).first();
    const choose = async () => {
      await hand.click();
      for (const square of path.slice(0, -1)) await cell(page, square).click();
      await expect(cell(page, path.at(-1)!)).toHaveClass(/target/);
      await expect(page.locator(".next-action")).toContainText("Касание цели разыграет карту.");
      expect(await saved(page)).toEqual(initial);
      await expect(page.locator(".played-pile-face")).toHaveAttribute("data-card-type", "");
    };
    await choose();
    await page.getByRole("button", { name: "Отменить карту", exact: true }).click();
    expect(await saved(page)).toEqual(initial);
    await choose();
    await cell(page, path.at(-1)!).click();
    await expect.poll(() => saved(page)).toEqual(expected);
    await expect(page.locator(".confirm-action")).toHaveCount(0);
    await expect(page.locator(".played-pile-face")).toHaveAttribute("data-card-type", type);
  });
}

test("Quarantine keeps the card until the player chooses a promotion", async ({ page }) => {
  const initial = putInHand(createPosition([
    { id: "wk", side: "white", type: "king", square: "h1" },
    { id: "bk", side: "black", type: "king", square: "h8" },
    { id: "wp", side: "white", type: "pawn", square: "c7" },
  ]), "white", "quarantine");
  await open(page, initial);
  await page.locator(".hand").getByRole("button", { name: /Карантин/ }).first().click();
  await cell(page, "b4").click();
  await cell(page, "c7").click();
  await expect(page.locator(".next-action")).toContainText("фигуру превращения");
  await cell(page, "c8").click();
  const promotion = page.getByLabel("Превращение", { exact: true });
  await expect(promotion.locator("option")).toHaveCount(4);
  expect(await saved(page)).toEqual(initial);
  await promotion.selectOption("knight");
  await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
  const expected = applyCommand(initial, {
    type: "play", cardId: initial.hands.white[0].id, target: "b4",
    move: { pieceId: "wp", to: "c8", promotion: "knight" },
  }).state;
  await expect.poll(() => saved(page)).toEqual(expected);
});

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
  await open(page, putInHand(createInitialState(12), "white", "debt"));
  await page.getByRole("button", { name: /Долг крови/ }).first().click();
  await cell(page, "e2").click();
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
  let state = putInHand(createInitialState(11, PREVIOUS_DECK), "black", "mirror");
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

for (const [type, title, rarity, path] of [
  ["royal_swap", "Подмена короны", "Редкая", ["b1"]],
  ["phase", "Сквозной шаг", "Обычная", ["a1", "a4"]],
  ["jester_leap", "Прыжок шута", "Обычная", ["e2", "f4"]],
  ["harpoon", "Гарпун", "Редкая", ["a1", "a7"]],
] as const) {
  test(`${title} exposes its rarity in the details and commits from the board`, async ({ page }) => {
    const state = putInHand(createInitialState(9), "white", type);
    if (type === "harpoon") state.pieces = state.pieces.filter(p => p.id !== "white-a2");
    await open(page, state);
    const button = page.locator(".hand").getByRole("button", { name: new RegExp(title) });
    await expect(button).not.toContainText(rarity);
    await button.click();
    await expect(page.locator(".action-panel .cost")).toContainText(rarity);
    for (const square of path) {
      await expect(cell(page, square)).toHaveClass(/target/);
      await cell(page, square).click();
    }
    await page.getByRole("button", { name: "Подтвердить", exact: true }).click();
    await expect(page.locator(".played-pile-face")).toHaveAttribute("data-card-type", type);
    const after = await saved(page);
    const destinations = { royal_swap: ["white-e1", "b1"], phase: ["white-a1", "a4"], jester_leap: ["white-e2", "f4"], harpoon: ["black-a7", "a2"] };
    const [id, dest] = destinations[type];
    expect(after.pieces.find(p => p.id === id)?.square).toBe(dest);
  });
}

test("the four finishes stay distinct in hand and the played pile fits the lower right", async ({ page }, info) => {
  const state = createInitialState(17);
  const cards = [...state.hands.white, ...state.decks.white];
  state.hands.white = (["jester_leap", "cryo", "duplicate", "fate"] as const).map(type => cards.find(c => c.type === type)!);
  state.decks.white = cards.filter(c => !state.hands.white.includes(c));
  await open(page, state);
  for (const [tier, label] of ["Обычная", "Редкая", "Эпическая", "Легендарная"].entries()) {
    const button = page.locator(`.hand .rarity-${tier}`);
    await expect(button).not.toContainText(label);
    expect(await button.evaluate(card => {
      const bounds = card.getBoundingClientRect();
      return [...card.querySelectorAll("strong, small")].every(label => {
        const rect = label.getBoundingClientRect();
        return rect.top >= bounds.top && rect.bottom <= bounds.bottom &&
          label.scrollWidth <= label.clientWidth + 1;
      });
    })).toBe(true);
    await button.click();
    await expect(page.locator(".action-panel .cost")).toContainText(label);
  }
  const pile = (await page.locator(".played-pile").boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(pile.x + pile.width / 2).toBeGreaterThan(width / 2);
  expect(pile.y + pile.height / 2).toBeGreaterThan(height / 2);
  expect(pile.x + pile.width).toBeLessThan(width);
  expect(pile.y + pile.height).toBeLessThan(height);
  await page.screenshot({ path: info.outputPath("rarities-and-pile.png") });
});

test("a short phone keeps the hand, board and card controls in reach", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "Phone layout");
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, putInHand(createInitialState(12), "white", "debt"));
  const panel = page.locator(".action-panel");
  const cells = page.locator(".board-wrap > .wc-board-2d button");
  await expect(cells).toHaveCount(64);
  expect(await cells.evaluateAll(squares => squares.filter(square => {
    const rect = square.getBoundingClientRect();
    return !square.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  }).map(square => square.dataset.square))).toEqual([]);
  const handCard = page.locator(".hand").getByRole("button", { name: /Долг крови/ }).first();
  await expect(handCard).toBeInViewport({ ratio: 1 });
  await handCard.click();
  const details = page.getByRole("button", { name: "Описание карты: Долг крови" });
  await expect(details).toBeInViewport({ ratio: 1 });
  await details.click();
  await expect(page.getByRole("dialog")).toContainText("Редкая");
  await page.getByRole("button", { name: "Close / Закрыть" }).click();
  await expect(panel.locator(".next-action")).toBeInViewport({ ratio: 1 });
  await cell(page, "e2").click();
  await expect(page.locator(".board-wrap > .wc-board-2d")).toBeInViewport({ ratio: 1 });
  const confirm = page.getByRole("button", { name: "Подтвердить", exact: true });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  expect(await panel.evaluate(element => element.scrollTop)).toBe(0);
  await confirm.click();
  await expect(page.locator(".played-pile-face")).toHaveAttribute("data-card-type", "debt");
});
