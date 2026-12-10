import { OrthographicCamera, Vector3 } from 'three'
import { fitChessCamera } from '@iva-games/chess-table/camera-geometry'
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { createInitialState, parseSquare, positionKey } from "../../src/core";
import type { PieceType, Side } from "../../src/core";
import { lessons } from "../../src/ui/tutorial";
import { orderLabel } from "../../src/ui/words";
import { representativeActions } from "../../src/core";

type View = "2d" | "3d";
type Point = { x: number; y: number; radius: number };
const directory = ".qa/chorus-markers";

async function settings(page: Page, view: View) {
  await page.addInitScript((view) => {
    localStorage.setItem(
      "iva.chorus.preferences.v1",
      JSON.stringify({ language: "en", sound: false, view }),
    );
  }, view);
}

/** Project the tile plane, never read marker state as evidence of visibility. */
async function point(
  page: Page,
  view: View,
  square: string,
  edge = false,
): Promise<Point> {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  if (view === "2d") {
    const cell = await page.locator(`[data-square="${square}"]`).boundingBox();
    expect(cell).not.toBeNull();
    return {
      x: cell!.x + cell!.width * (edge ? 0.08 : 0.5),
      y: cell!.y + cell!.height / 2,
      radius: edge ? 5 : Math.ceil(cell!.width * 0.19),
    };
  }
  const canvas = await page.locator("canvas").boundingBox();
  expect(canvas).not.toBeNull();
  const camera = new OrthographicCamera();
  fitChessCamera(camera, canvas!.width, canvas!.height);
  const point = new Vector3(file - 3.5 - (edge ? .42 : 0), .06, 3.5 - rank).project(camera);
  return {
    radius: edge ? 5 : Math.ceil(camera.zoom * .23),
    x: canvas!.x + (point.x + 1) * canvas!.width / 2,
    y: canvas!.y + (1 - point.y) * canvas!.height / 2,
  };
}

/** Inspect screenshot pixels at the mark, excluding the centre of occupied cells. */
async function visibleInk(page: Page, at: Point, label: string) {
  const png = await page.screenshot({ scale: "css" });
  const evidence = await page.evaluate(
    async ({ encoded, at }) => {
      const image = await createImageBitmap(
        await (await fetch("data:image/png;base64," + encoded)).blob(),
      );
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(
        Math.round(at.x) - at.radius,
        Math.round(at.y) - at.radius,
        at.radius * 2 + 1,
        at.radius * 2 + 1,
      ).data;
      let dark = 0,
        ivory = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2];
        if (r < 65 && g < 100 && b < 115) dark++;
        if (r > 230 && g > 220 && b > 185) ivory++;
      }
      image.close();
      return { dark, ivory };
    },
    { encoded: png.toString("base64"), at },
  );
  expect(evidence.dark, label + " dark outline pixels").toBeGreaterThan(2);
  expect(evidence.ivory, label + " solid light pixels").toBeGreaterThan(2);
}

async function clickSquare(page: Page, view: View, square: string) {
  if (view === "2d") await page.locator(`[data-square="${square}"]`).click();
  else {
    const at = await point(page, view, square);
    await page.mouse.click(at.x, at.y);
  }
  await page.mouse.move(0, 0);
}

for (const view of ["2d", "3d"] as const) {
  test(`${view} every tutorial action has persistent rendered source and target marks`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === "short-mobile",
      "390px coverage uses the regular mobile viewport",
    );
    test.setTimeout(120_000);
    await mkdir(directory, { recursive: true });
    await settings(page, view);
    await page.goto("./");
    await page.getByRole("button", { name: "Tutorial", exact: true }).click();
    for (let i = 0; i < lessons.length; i++) {
      const lesson = lessons[i];
      await expect(
        page.getByRole("heading", { name: lesson.title.en, exact: true }),
      ).toBeVisible();
      if (view === "3d")
        await expect(page.locator("canvas")).toHaveAttribute(
          "data-chorus-pieces",
          String(lesson.state().pieces.length),
        );
      const [from, to] = lesson.hint;
      await page.mouse.move(0, 0);
      await visibleInk(
        page,
        await point(page, view, from, true),
        `lesson ${i + 1} source ${from}`,
      );
      await visibleInk(
        page,
        await point(page, view, to, true),
        `lesson ${i + 1} destination ${to}`,
      );
      await clickSquare(page, view, from);
      const capture = i === 3;
      await visibleInk(
        page,
        await point(page, view, to, capture),
        `lesson ${i + 1} ${capture ? "capture ring" : "quiet dot"}`,
      );
      await page.screenshot({
        path: `${directory}/after-lesson${i + 1}-${view}-${info.project.name}.png`,
        scale: "css",
      });
      // Same production action list is available for pointer and keyboard users.
      const action = representativeActions(lesson.state()).find(lesson.accept)!;
      await page
        .getByRole("button", { name: orderLabel(action, "en"), exact: true })
        .click();
      await page
        .getByRole("button", { name: "Give the order", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Well played", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", {
          name: i === lessons.length - 1 ? "Your turn now" : "Next",
          exact: true,
        })
        .click();
    }
  });

  test(`${view} ordinary quiet and capture marks are visible on both tile colours`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === "short-mobile",
      "390px coverage uses the regular mobile viewport",
    );
    await settings(page, view);
    const state = createInitialState();
    const entries: [Side, PieceType, string][] = [
      ["white", "K", "a1"],
      ["black", "K", "h8"],
      ["white", "R", "d4"],
      ["black", "N", "d6"],
      ["black", "N", "e4"],
    ];
    state.pieces = entries.map(([side, type, square], i) => ({
      id: "marker" + i,
      side,
      type,
      square: parseSquare(square),
      origin: parseSquare(square),
      moved: true,
    }));
    state.repetition = { [positionKey(state)]: 1 };
    await page.addInitScript(
      (state) =>
        localStorage.setItem(
          "iva.chorus.save.v1",
          JSON.stringify({
            state,
            mode: "hotseat",
            human: "white",
            level: 4,
            undo: [],
          }),
        ),
      state,
    );
    await page.goto("./");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    if (view === "3d")
      await expect(page.locator("canvas")).toHaveAttribute(
        "data-chorus-pieces",
        "5",
      );
    await page.getByRole("button", { name: "Rooks", exact: true }).click();
    await page.mouse.move(0, 0);
    for (const square of ["d5", "d2"])
      await visibleInk(
        page,
        await point(page, view, square),
        "ordinary quiet " + square,
      );
    for (const square of ["d6", "e4"])
      await visibleInk(
        page,
        await point(page, view, square, true),
        "ordinary capture " + square,
      );
    await page.screenshot({
      path: `${directory}/after-ordinary-${view}-${info.project.name}.png`,
      scale: "css",
    });
  });
}

for (const view of ["2d", "3d"] as const) {
  test(`${view}: the board and order controls stay within reach on short screens`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "This test exercises its own five viewport sizes.");
    test.setTimeout(120_000);
    const sizes = [[390, 600], [390, 844], [320, 568], [844, 390], [1366, 768]];
    await page.setViewportSize({ width: 390, height: 600 });
    await settings(page, view);
    await page.goto("./");
    await page.getByRole("button", { name: "Tutorial", exact: true }).click();
    const board = page.locator(".board-frame");
    if (view === "3d") await expect(page.locator("canvas")).toHaveAttribute("data-chorus-pieces", "32");
    const lesson = lessons[0];
    const action = representativeActions(lesson.state()).find(lesson.accept)!;
    const choices = [
      page.getByRole("button", { name: "Pawns", exact: true }),
      page.getByRole("button", { name: orderLabel(action, "en"), exact: true }),
      page.getByRole("button", { name: "Give the order", exact: true }),
    ];
    for (const choice of choices) {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await expect(board).toBeInViewport({ ratio: 0.99 });
        await expect(choice).toBeInViewport({ ratio: 0.99 });
        expect(await page.locator(".score-panel").evaluate(el => el.scrollTop)).toBe(0);
      }
      await page.setViewportSize({ width: 390, height: 600 });
      await choice.click();
    }
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
  });
}

test("touch landscape can start a game and the tutorial without scrolling", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "This test uses Pixel 7 touch emulation.");
  await page.setViewportSize({ width: 844, height: 390 });
  await settings(page, "2d");
  const tap = async (button: ReturnType<Page["locator"]>) => {
    await expect(button).toBeInViewport({ ratio: 0.99 });
    expect(await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    })).toBe(true);
    await button.tap();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  };
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("./");
  await tap(button("New game"));
  await tap(button("Start game"));
  await expect(page.locator(".board-frame")).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator(".board-frame")).toBeInViewport({ ratio: 0.99 });
  expect((await page.locator(".board-frame").boundingBox())!.width).toBeGreaterThan(150);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("./");
  await tap(button("Tutorial"));
  await tap(page.locator('[data-square="a2"]'));
  await tap(page.locator('[data-square="a4"]'));
  await tap(button("Give the order"));
  await tap(button("Next"));
});
