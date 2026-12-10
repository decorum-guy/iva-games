# CHORUS / Хор

One order moves every eligible piece of one type, using the original board snapshot. Checkmate wins. Independent versioned rules, variant-aware worker search, 3D porcelain set, 2D SVG fallback, six practical lessons, RU/EN, local recovery and authoritative guest rooms.

See [product and commands](../../../docs/chorus/README.md), [rules](../../../docs/chess-2/CHORUS_RULES.md), [assets](../../../docs/chorus/ASSETS.md), [balance evidence](../../../docs/chorus/BALANCE.md) and [validation](../../../docs/chorus/VALIDATION.md). Public delivery is tracked by the integration coordinator; a source build alone does not claim deployment.


## Проверка качества фигур

Соберите шахматные клиенты через `npm run build` и запустите `node apps/server/scripts/variant-e2e-server.mjs 54681`. Команда `node games/chess/chorus/scripts/verify-pieces.mjs` проходит первый приказ пешкам и сохраняет локальные кадры обеих армий на ноутбуке, Retina и телефоне. Повторите с `CHORUS_BROWSER=webkit`. У игрового GLB есть версия по хешу содержимого. Исходник набора — [фарфоровые резонаторы с латунными вставками](scripts/generate-models.mjs).

В Safari 26.5 на симуляторе iPhone 13 Pro Max при поле 404×404 CSS-пикселя буфер составил 1818×1818 с четырьмя выборками сглаживания. Порядок трёх ракурсов и разворот проверены [на игровом экране](../../../packages/chess-table/check-ios-simulator.mjs). Этот набор изначально построен генератором геометрии Three.js. Исходный фото-референс ImageGen для него в проверенной версии не найден. [Аудит происхождения фигур](../../../docs/iva-games/CHESS_SCULPTURE_INVENTORY_2026_12_10.md).

### Фото-референс переработки от 10 декабря 2026 года

[Оригинал ImageGen, шесть фигур](art/references/2026-12-10-revision/01-front.png) · [Запрос](art/references/2026-12-10-revision/01-front.txt).
