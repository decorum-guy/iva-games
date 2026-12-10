# SIGNAL / Связь

A chess army with a chain of command. A piece needs a geometric path to its king **before** a capture; both networks are rebuilt **after** every move. Cutting a relay can remove check. Full rules are in `docs/chess-2/SIGNAL_RULES.md`; implementation evidence is in `docs/signal/BUILD_STATUS.md`.

From the repository root:

```sh
npm run dev --workspace @chess-2/signal
npm run build --workspace @chess-2/signal
npx vitest run --config games/chess/signal/vitest.config.ts
npx playwright test --config games/chess/signal/playwright.config.ts --workers=1
node games/chess/signal/scripts/balance.mjs
```

Development: port 5194; isolated built-preview browser checks: port 5195. The development proxy expects the shared chess server on 4173. Public collection route is `/signal/`; assets use `/assets/signal/`. Registry, composed delivery and the shared online service are integrated by the parent expansion branch.

The pure `src/core` module is the only rules authority for local play, tutorial, worker search and the server. `src/engine` adapts the existing engine SDK to connection-aware evaluation and ten distinct search budgets. Original meshes in `Board3D.tsx` are assembled from turned profiles, extruded knight silhouettes and authored crowns. The fallback is a keyboard-accessible SVG board. The ordinary save, preferences, online seat and pending command have separate `signal:*:1` keys; tutorials never replace the ordinary save.

Sound source, license, source/output hashes, durations and peaks are in `public/assets/signal/audio/manifest.json`. `scripts/prepare-audio.py` rebuilds the eight cues from Kenney's CC0 Interface Sounds archive. QA recordings, screenshots and match logs live under ignored `.qa/` and are not product assets.

On the Mac iPhone 13 Pro Max simulator (iOS 26.5), Safari rendered a 400×400 CSS-pixel playing surface into 800×800 pixels before the density fix and 1200×1200 afterward. Both sides of the board and the separate SVG view were inspected at native size. The browser regression checks drawing-buffer dimensions and multisampling at 1×, 2× and 3× on desktop, portrait and landscape viewports. [Display resolution regression](tests/e2e/visibility.spec.ts).

[Исходный рисунок шести скульптур для согласования](art/proposal/references/01-front.png) · [Запрос ImageGen](art/proposal/references/01-front.txt).
