# Исходные образы шахматных фигур · первый срез для аудита

10 декабря 2026 года. Проверены дерево [main на момент введения правила](https://github.com/decorum-guy/iva-games/tree/b9811b46886981f664d5535a547f594889ab9559), исходники 12 игр из его каталога и [три набора текущего выпуска](https://github.com/decorum-guy/iva-games/tree/27735f43ac261ae0d231c650351919f69364df77/games/chess). Для отметки «готово» нужны оригинал ImageGen, соответствующий ему игровой экспорт из Blender и визуальная сверка шести ролей. В перечисленных версиях всех пятнадцати игр полный комплект подтверждений ещё не найден.

| Игра | Что можно проверить в этой версии | Что остаётся для сверки с образцом |
| --- | --- | --- |
| REMORSE | В [манифесте](../../games/chess/remorse/public/assets/chess/manifest.json) указан шахматный набор Riley Queen с Poly Haven, CC0. | Собственный тематический набор по сохранённому оригиналу. |
| Форсаж | [Генератор](../../games/chess/overdrive/scripts/generate-overdrive-models.mjs) строит шесть собственных моделей в Three.js. | Оригинал ImageGen, исходник Blender и сравнение. |
| Колосс | [Генератор](../../games/chess/colossus/scripts/generate-colossus-models.mjs) строит армию и боссов в Three.js. | Оригиналы, Blender и сравнение для армии и боссов. |
| Джокер | [Геометрия фигур](../../games/chess/wildcard/src/ui/Board3D.tsx) описана в игровом рендерере. | Оригинал ImageGen, исходник Blender и сравнение. |
| Хор | [Шесть фарфоровых фигур](../../games/chess/chorus/scripts/generate-models.mjs) построены в Three.js и экспортированы в GLB. | Оригинал ImageGen, исходник Blender и сравнение. Проверка разрешения экрана относится к качеству отображения. |
| Химера | [Игровая геометрия](../../games/chess/chimera/src/ui/Board.tsx) включает обычные и составные фигуры. | Оригинал, Blender и сверка обычных фигур и игровых слияний. |
| Связь | [Игровой рендерер](../../games/chess/signal/src/ui/Board3D.tsx) строит фигуры командного стола. | Оригинал ImageGen, исходник Blender и сравнение. |
| Эхо | [Генератор](../../games/chess/echo/scripts/assets.mjs) создаёт собственные GLB в Three.js. | Оригинал ImageGen, исходник Blender и сравнение. |
| Завеса, Синхрон, Парадокс, Изнанка | В проверенном `main` все четыре используют [общую исходную геометрию](../../packages/chess-table/src/carved.ts). В разработке есть отдельные наборы, см. ниже. | Для каждой игры проверить собственный игровой экспорт, исходный образец и шесть пар фигур после интеграции. |
| Биржа, Шов, Самозванец | По шесть оригинальных Blender-скульптур. В README есть игровые GLB и студийные снимки. [Биржа](../../games/chess/market/README.md) · [Шов](../../games/chess/seam/README.md) · [Самозванец](../../games/chess/impostor/README.md) | Первые скульптуры созданы сразу в Blender. Предварительных фото-референсов этой версии не существовало. |

## Работа в открытых PR

В [срезе PR №115](https://github.com/decorum-guy/iva-games/tree/e9c2ac3b3ae152f596bd597d2016106a62904c09/games/chess) уже сохранены полные оригиналы и дополнительные ракурсы пяти наборов. [Завеса](https://github.com/decorum-guy/iva-games/tree/e9c2ac3b3ae152f596bd597d2016106a62904c09/games/chess/veil/art/references) · [Синхрон](https://github.com/decorum-guy/iva-games/tree/e9c2ac3b3ae152f596bd597d2016106a62904c09/games/chess/synchro/art/references) · [Парадокс](https://github.com/decorum-guy/iva-games/tree/e9c2ac3b3ae152f596bd597d2016106a62904c09/games/chess/paradox/art/references) · [Изнанка](https://github.com/decorum-guy/iva-games/tree/e9c2ac3b3ae152f596bd597d2016106a62904c09/games/chess/umbra/art/references) · [Эхо](https://github.com/decorum-guy/iva-games/tree/e9c2ac3b3ae152f596bd597d2016106a62904c09/games/chess/echo/art/references).

У «Завесы» и «Синхрона» рядом есть игровой экспорт `pieces.glb`, промежуточный студийный кадр и `studio.webp`. До отметки «готово» остаётся проверить каждую роль по оригиналу и увидеть именно этот экспорт в опубликованной игре. [Ход работы](https://github.com/decorum-guy/iva-games/pull/115).

«Двуликие», «Двойники» и «Чужой удар» относятся к отдельным работам и на момент среза ещё не вошли в этот каталог. Их наборы следует сверить с тем же правилом на ревизии, принятой к выпуску. [Двуликие](https://github.com/decorum-guy/iva-games/pull/110) · [Двойники](https://github.com/decorum-guy/iva-games/pull/112) · [Чужой удар](https://github.com/decorum-guy/iva-games/pull/113).
