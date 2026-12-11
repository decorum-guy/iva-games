# CHORUS / Хор

One order moves every eligible piece of one type, using the original board snapshot. Checkmate wins. Independent versioned rules, variant-aware worker search, 3D porcelain set, 2D portraits of the same pieces, six practical lessons, RU/EN, local recovery and authoritative guest rooms.

See [product and commands](../../../docs/chorus/README.md), [rules](../../../docs/chess-2/CHORUS_RULES.md), [assets](../../../docs/chorus/ASSETS.md), [balance evidence](../../../docs/chorus/BALANCE.md) and [validation](../../../docs/chorus/VALIDATION.md). Public delivery is tracked by the integration coordinator; a source build alone does not claim deployment.


## Проверка качества фигур

Соберите шахматные клиенты через `npm run build` и запустите `node apps/server/scripts/variant-e2e-server.mjs 54681`. Команда `node games/chess/chorus/scripts/verify-pieces.mjs` проходит первый приказ пешкам и сохраняет локальные кадры обеих армий на ноутбуке, Retina и телефоне. Повторите с `CHORUS_BROWSER=webkit`. Клиент добавляет к адресу каждой модели версию по хешу содержимого. Проверка сверяет буфер при открытии, выборе, движении и после остановки фигур. Прежняя версия на ноутбуке при выборе цели уменьшала 1100×1100 до 550×550. У обновлённой версии сохранились 1100×1100 на ноутбуке, 1890×1890 на Retina и 1647×1647 на мобильном экране шириной 390 пикселей. В каждом профиле измерено четыре выборки MSAA.

## Скульптуры камерного ансамбля

Первоначальный комплект построен [генератором Three.js](scripts/generate-models.mjs). Исходное фото того комплекта в истории проекта не найдено. Для переработки 10 декабря мастер получил отдельный [оригинал ImageGen](art/references/2026-12-10-revision/01-front.png), сохранённый в Git до моделирования в ревизии `0cdeb959`. [Запрос](art/references/2026-12-10-revision/01-front.txt) · [Сравнение с игровым экспортом](art/comparison.webp).

[Второй оригинал ImageGen, вид чуть справа и сверху](art/references/2026-12-12-chamber/02-oblique.png) показывает внутреннюю стенку раструбов, резной завиток коня и округлые скосы камертона. Пропорции по-прежнему задаёт фронтальный снимок. [Запрос второго ракурса](art/references/2026-12-12-chamber/02-oblique.txt).

В редакции для общего выпуска на одном листе собраны исходная фотография, прежний и новый игровые экспорты. Ракурс, порядок инструментов и размер кадра совпадают. В сцене Blender оба фото упакованы вместе с отдельными редактируемыми деталями каждой роли. [Сравнение шести ролей](art/comparison-chamber-v2.webp).

| Роль | Что проверено по оригиналу |
| --- | --- |
| Пешка | Низкая керамическая окарина. В переднюю стенку просверлено отверстие с затенённым дном. |
| Конь | Под подбородком остаётся просвет. Завиток виолончельной головки выступает с обеих сторон шеи. В глазнице и на щеке блики мягче, чем на фото. |
| Слон | Острый срез трубы поднимается к заднему углу. Внутри выреза проходит отдельная поперечная кромка свистка. |
| Ладья | Три открытые трубы ступенями стоят в общей колодке. Отверстия имеют внутренние стенки. |
| Ферзь | Пять открытых раструбов веером выходят из чашки. Пространство между внешними трубами остаётся открытым. |
| Король | У камертона две стойки с закруглёнными концами. В нижнем просвете на шпинделе закреплён шар. |

[Редактируемая сцена Blender](art/chorus.blend) · [Построение мастер-моделей](art/sculpt.py) · [Шесть игровых GLB и размеры](public/assets/chorus/models/manifest.json) · [Съёмка экспорта](art/photograph.py) · [Двенадцать изображений для 2D](public/assets/chorus/portraits).

Из корня репозитория:

```sh
blender -b --python-exit-code 1 -P games/chess/chorus/art/sculpt.py -- --blend .qa/chorus-workshop/chorus.blend
blender -b --python-exit-code 1 -P games/chess/chorus/art/photograph.py -- --output .qa/chorus-workshop
blender -b --python-exit-code 1 -P games/chess/chorus/art/photograph.py -- --portraits --output games/chess/chorus/public/assets/chorus/portraits
blender -b --python-exit-code 1 -P games/chess/chorus/art/photograph.py -- --catalogue --output packages/chess-match/art/portraits
```

Первая команда сохраняет в редактируемой сцене подробные мастер-модели и оригинал ImageGen. Экспорт для игры сохраняет отверстия, края оснований и силуэты. Повторный импорт нужен для всех студийных видов и прозрачных 2D-портретов. На iPhone 13 Pro Max в Safari симулятора проверены обе армии в 2D и 3D, разворот и девять сочетаний ракурса и высоты. Фактический буфер составил 1818×1818 с четырьмя выборками MSAA.

В матче световой фон заполняет весь экран. При ширине окна 1366 пикселей доска сохраняет ширину 598 пикселей, а при 390 — 366. В 3D её отделяет тонкая окантовка вокруг координат. В 2D тот же край проходит за пределами клеток. На ширинах 390, 844, 1366, 1512 и 1920 сверены полные игровые кадры до и после в обоих видах.
