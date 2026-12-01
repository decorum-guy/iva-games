# «Высота травы». Демо для первого плейтеста

Верхний двор знакомит с ходами Лики и собаки, подгоном и двумя маршрутами для ягнят. На Каменной тропе два волка объявляют следующую клетку. Лика или собака могут перекрыть им путь. На перевале Седой патрулирует до открытия створки и затем прокладывает маршрут к стаду. Ягнят нужно провести через ветер, удерживая дозорный камень. После спасения всех тринадцати доступны эпилог и итог каждого этапа.

Первая сцена сохраняет выбор загона или сеновала. Решение меняет реплики на переходе и в эпилоге. Карты и сцены имеют отдельные точки продолжения. Повтор начинает текущий этап заново. Автономный HTML работает с собственными сохранениями в браузере, где его открыли.

## Запуск

Из корня рабочего дерева с установленными зависимостями:

```sh
npm ci
node docs/chess-rpg/lab/build-demo.mjs
```

Файл `.qa/grass-demo/playable/Высота травы — демо.html` открывается напрямую в Chromium. В него встроены модели, 2D-изображения, фоны и звук. Для локального HTTP-предпросмотра:

```sh
ln -sfn 'Высота травы — демо.html' .qa/grass-demo/playable/index.html
python3 -m http.server 54630 --bind 127.0.0.1 --directory .qa/grass-demo/playable
```

## Приёмка

```sh
node docs/chess-rpg/lab/tactics.mjs
node docs/chess-rpg/lab/check-demo.mjs
```

Кратчайшие победы занимают 3 хода на обычном маршруте первого этапа и 7 на альтернативном, затем 8 и 9. Поиск перебирает допустимые действия и состояние патрулей. Сквозной сценарий проходит через экранные кнопки, подтверждает обе развилки первого этапа, поражения от стаи и босса, восстановление между этапами, внутри боёв и после финала. Настольный проход использует WebGL и обычную анимацию. Второй профиль открывает файл без сети, с английским текстом, эмулированным касанием и принудительным 2D. Человеческое впечатление о сложности остаётся предметом плейтеста.

## Арт

Лика, пёс, стадо, стартовые иллюстрации и музыка взяты из проверенной пробы. Новая модель волка с клипом Stalk и 2D-изображение изготовлены в Blender скриптом [make-wolf.py](lab/make-wolf.py). Седой крупнее, с более светлым рельефом резьбы. Два новых поля сделаны встроенным ImageGen с исходным пастбищем как визуальным референсом. [Каменная тропа](lab/assets/stone-trail.webp) · [Снежный перевал](lab/assets/mountain-pass.webp)

Общий промпт ImageGen:

> Create a square edge-to-edge player board ground texture for the same illustrated pastoral chess RPG, using this artwork as the style and view reference. Retain the detailed matte painterly diorama and ground seen directly overhead. The whole square is a continuous walkable playing surface with moderate, low contrast local texture so walnut wood tokens, a UI grid and markers separately rendered above it read very clearly. No chessboard squares, grid, split panels, text, characters, wolves, sheep, round token bases, freestanding objects or buildings. Obstacles and a wooden gate are separate interactive 3D meshes; leave them out of the texture. Keep the image edges entirely painted with no frame.

Для Каменной тропы:

> New location: 'Stone Trail' at lowering golden evening, muted slate-blue ground shadows and faded olive mountain grass. An irregular thin dusty trail from bottom left winds up to the upper edge roughly one third from the left; small flat shale flakes and patches of moss dissolved in low alpine grass. A few stones no bigger than pebbles on the ground, gentle shadow at the far corners. Natural pinched Appalachian or Caucasian alpine path feeling, open and easy to read at tabletop size. Palette smoked ochre, slate and deep moss. Output square.

Для Снежного перевала:

> New location: 'Mountain Pass' in the first snow of winter, desaturated spruce blue, chalky cream frost and blue slate. Thin dense frost dusts short grass and a broad worn cold-slate path bends from bottom center to an exit at the right edge about halfway up. Ground texture level, no icy water, dark trenches, chasms, or false obstacles. Keep underfoot texture soft, changing between frosted soil, packed snow and a few blue slate flecks. Pale frost drift in the outer corners, cool evening shadows, mix of blue-grey and warm milky light. Output square.

Для интерфейса проверены различимые силуэты и тихие маркеры клеток у Anton. У Paco кадры Kessler помогли сравнить расположение доски и состояния попытки между раундами. В игре использованы собственные арт и элементы интерфейса. [Minimal Chess, Anton](https://x.com/stallboerger/status/2087275432802488344) · [Kessler, Paco](https://x.com/falm_Design/status/2094121905473101946)
