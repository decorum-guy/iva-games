# SIGNAL — tutorial and move visibility audit, 29 November 2026

Base: `origin/main` at `2789d123`. Scope: marker artwork and teaching guidance; rules, positions, models, lighting, networking and audio are unchanged.

## Reproduced defects

The existing 3D capture indicator was a small floor ring directly underneath the captured figure. In lessons 2 and 3 the requested occupied destination had no useful visible mark, while other legal destinations received the same weak gold rings. All lesson guidance disappeared when the initial selection was cleared or changed. The tutorial accepted only its prescribed move despite displaying the other legal moves.

Actual baseline screenshots cover all four lessons, selected and unselected, at 1440×900 and 390×844 in both views: `.qa/signal-guidance/before/`. In particular, `desktop-3d-lesson2-selected.png` shows the missing capture cue on d5.

## Repair

- Ordinary empty destinations use a solid ivory disc inside a navy disc. Captures use substantial coral corner brackets with opaque navy and ivory outlines around the occupied square. Selection uses a cyan frame, a different shape from either destination marker.
- Both views consume the same generated marker artwork. The 3D planes use unlit, non-tone-mapped materials; changing board lighting cannot wash them out. The artwork is generated locally with no network dependency and complies with the existing `img-src 'self' data:` policy.
- An unfinished lesson always marks its source with **1** and destination with **2**, matching the coordinate instruction. These remain visible when selection is cleared or another figure is inspected. Only the accepted lesson destination is offered as a move. Completing the move clears the lesson guidance normally.
- The first revision's thin outline layers failed actual screenshot-pixel checks at phone scale. Their widths were increased and mipmap blurring disabled for marker textures; the regression thresholds were retained. Full-army review also exposed the e2 source badge behind the king, so 3D lessons additionally show a small camera-facing **1** above their source figure. That badge is covered by its own screenshot-pixel region and can be tapped to select the source figure. The final 3D tutorial cases exercise that tap after clearing selection.

## Verification

`tests/e2e/visibility.spec.ts` decodes actual browser screenshots and checks visible navy/ivory pixels plus the distinct source or capture accent inside each projected square. It does not accept marker attributes or the unrendered texture as evidence. Every lesson is exercised selected, deselected/reselected, and completed through the real board. The ordinary-game fixture verifies legal empty targets on e4/e5 and occupied captures on d7/f4, covering both square colors; an actual capture is committed afterward.

The focused suite covers desktop and 390 px mobile, 2D and actual WebGL 3D. Screenshots are retained outside Git under `.qa/signal-playwright/visibility-*`. TypeScript, scoped ESLint, 28 unit tests and the production build passed. The focused browser matrix passed **8/8** in 1.6 minutes (four cases at each viewport). After adding the source-badge tap and settled-frame wait, both affected 3D tutorial cases passed again, **2/2** in 1.2 minutes; the other six cases were unchanged. Browser acceptance remains software-rendered Chromium, not physical-device or Safari acceptance. All four mobile lesson views, desktop lesson contact sheets and normal-game frames were personally inspected. Final contact sheets and normal-game frames are retained under `.qa/signal-guidance/final/`; 3D lesson captures wait for the existing fixture transition to settle. The final built assets are `index-aMBkkYO_.js` and `Board3D-DqJQDbL1.js`.

Run the focused regression after the workspace build:

```sh
npm run build --workspace @chess-2/signal
npx playwright test --config games/chess/signal/playwright.config.ts tests/e2e/visibility.spec.ts --project desktop --project mobile --workers 1
```
