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

## Мастерская «Связи»

Исходная композиция закреплена в коммите `3709142c` до моделирования.

| Материал | Файл |
| --- | --- |
| Исходный лист ImageGen и промпт | [Оригинал](art/concept.png) · [Промпт](art/concept-prompt.txt) |
| Дополнительный вид тех же фигур для проверки глубины шахты, диагонального среза и короны | [Оригинал ImageGen](art/references/2026-12-12-beacon/02-oblique.png) · [Промпт](art/references/2026-12-12-beacon/02-oblique.txt) |
| Сопоставление всех шести ролей | [Оригинал и игровой экспорт](art/comparison.webp) |
| Мастерская Blender с упакованным оригиналом | [signal.blend](art/signal.blend) |
| Обе армии, 12 прозрачных портретов 640 × 640 | [Ресурсы игры](public/assets/signal/atelier/) |
| Все шесть фигур для обеих витрин | [Карточка](art/catalogue.webp) |

Носовая фигура коня вылеплена из шеи, скулы и морды с последующим объединением и полировкой. У ладьи врезан иллюминатор, на короле установлена открытая латунная антенна. Основание каждой фигуры содержит проточку под игровое состояние связи. Полное голубое кольцо означает связь с королём, разорванное латунное кольцо означает разрыв.

| Пешка | Конь | Слон | Ладья | Ферзь | Король |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0,7336 | 1,0095 | 1,0220 | 0,8820 | 1,0985 | 1,3282 |

Высоты измерены после импорта игрового GLB в единицах клетки. Низ обеих армий расположен на высоте ноль в координатах исходника. На доске основание ставится на верхнюю грань клетки, 0,085 в координатах Three.js.

```sh
blender -b --python-exit-code 1 -P games/chess/signal/art/sculpt.py -- --blend games/chess/signal/art/signal.blend
blender -b --python-exit-code 1 -P games/chess/signal/art/photograph.py -- --output .qa/signal/studio
blender -b --python-exit-code 1 -P games/chess/signal/art/photograph.py -- --portraits --output games/chess/signal/public/assets/signal/atelier
blender -b --python-exit-code 1 -P games/chess/signal/art/photograph.py -- --catalogue --output .qa/signal/catalogue
```

В Chromium из начальной позиции проверена партия на шесть ходов с матом. Сделаны кадры сетевых связей белой пешки f2 и чёрного ферзя d8. На ноутбуке (1280 × 720, 1×), Retina (1280 × 800, 2×) и в мобильном Chromium (390 × 844, 3×) у холста до и после игрового действия сохраняются буферы 1592 × 952, 2389 × 1668 и 1629 × 1629. Все 12 плоских портретов загружаются в размере 640 × 640, их непрозрачный контур отстоит от границы холста минимум на 21 пиксель. Партия по скопированной ссылке с ходами обеих сторон и восстановлением связи проверена в локальной сборке, а также на ранее опубликованной версии.
