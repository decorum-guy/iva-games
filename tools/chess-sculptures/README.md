# Скульптуры пяти шахматных игр

В каталоге каждой игры находятся исходные PNG ImageGen без уменьшения, точные запросы и история расхождений. Для сравнения одна камера повторяет направление исходного рисунка, ещё три снимают заново импортированный игровой GLB. Каждая сторона получает свои материалы и шесть прозрачных портретов размером от 640×640 до 704×704 из той же геометрии.

| Игра | Исходные рисунки и запросы | Рисунок и игровая модель рядом | Виды игрового GLB |
|---|---|---|---|
| Завеса | [Фонари и морская оптика](../../games/chess/veil/art/references/) | [Сравнить](../../games/chess/veil/art/comparison.webp) | [Спереди, справа, сзади и сверху](../../games/chess/veil/art/model-views.webp) |
| Синхрон | [Часовые механизмы](../../games/chess/synchro/art/references/) | [Сравнить](../../games/chess/synchro/art/comparison.webp) | [Спереди, справа, сзади и сверху](../../games/chess/synchro/art/model-views.webp) |
| Парадокс | [Раздельные кристаллы](../../games/chess/paradox/art/references/) | [Сравнить](../../games/chess/paradox/art/comparison.webp) | [Спереди, справа, сзади и сверху](../../games/chess/paradox/art/model-views.webp) |
| Изнанка | [Двухъярусная архитектура](../../games/chess/umbra/art/references/) | [Сравнить](../../games/chess/umbra/art/comparison.webp) | [Спереди, справа, сзади и сверху](../../games/chess/umbra/art/model-views.webp) |
| Эхо | [Музыкальные инструменты](../../games/chess/echo/art/references/) | [Сравнить](../../games/chess/echo/art/comparison.webp) | [Спереди, справа, сзади и сверху](../../games/chess/echo/art/model-views.webp) |

[Архитектурная мастерская «Изнанки»](../../games/chess/umbra/ART.md) строит набор по сохранённому чертежу. Общая команда сборки выбирает её по полю `workshop` в профиле.

## Как воспроизвести набор

У «Синхрона» фасад, профиль, проёмы и шестерёнки задаёт исходник Blender. Эта коллекция собирается без выделения силуэтов и расчёта глубины. [Скульптурный исходник и команды для моделей, студии и портретов](../../games/chess/synchro/ART.md).

На Mac нужны Xcode Command Line Tools для выделения объектов с Apple Vision, Python 3.11+ и Blender 4.3.2. Запустите из корня репозитория в виртуальном окружении. Для анализа глубины используется локальная **Depth Anything V2 Small**, лицензия Apache 2.0. В браузер загружаются готовые модели и портреты. [Карточка модели и лицензия](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf/tree/5426e4f0f36572d16453bbda7a8389317b1bef99).

~~~sh
python -m pip install numpy scipy pillow torch transformers huggingface_hub
python -c "from huggingface_hub import snapshot_download; snapshot_download('depth-anything/Depth-Anything-V2-Small-hf', revision='5426e4f0f36572d16453bbda7a8389317b1bef99', local_dir='.qa/atelier/depth', allow_patterns=['*.json', '*.safetensors'])"
python tools/chess-sculptures/atelier/rebuild.py veil --blender /Applications/Blender.app/Contents/MacOS/Blender
blender -b --python-exit-code 1 -P tools/chess-sculptures/atelier/inspect_export.py -- veil
python tools/chess-sculptures/atelier/compare.py veil
~~~

Файл art/studies.json указывает основной рисунок, полосы бокового и верхнего ракурсов, исправленные виды отдельных рангов и высоту короля. Калиброванные силуэты и карты глубины задают объём. Сетку строит алгоритм surface nets. В Blender она получает чистовой профиль, детали, UV-развёртку и покрытие. Цвет запекается по трём ракурсам в единый атлас. У ладьи «Завесы» лестница и перила находятся во внутренней выемке, у короля открытая роза ветров. У «Синхрона» заводной ключ, маховик коня с шестью спицами и боковые опоры балансира имеют собственную геометрию. У ладьи «Парадокса» два латунных штифта несут разнесённые блоки. У «Изнанки» арочные ворота, лестница в диагональном окне и высокий памятник со сквозным крестом, у «Эха» четыре отдельные струны проходят над резонатором, а за боковинами органа стоят три полые трубы.

Финальный импорт проверяет отношения ширины и глубины к высоте каждого ранга и положение опорной части относительно центра поля. Измерения лежат в .qa/atelier/<игра>/views/dimensions.json. Обе игровые стороны стоят вдоль линий доски. Для чёрных применяется разворот на 180°. Размер меняется одинаково по трём осям. [Порядок визуальной приёмки](../../docs/iva-games/CHESS_SCULPTURE_REFERENCES.md).

## На экране

Запустите собранный клиент и сервер, затем проверьте нужную игру. Сценарий снимает игровую камеру, разворот и 2D с разрешением устройства. Откройте изображения при масштабе 1:1 и сыграйте характерную позицию из книги правил.

~~~sh
node packages/chess-table/check-native.mjs veil http://127.0.0.1:5286/veil/
node packages/chess-table/check-ios-simulator.mjs http://127.0.0.1:5286 "$SIMULATOR_UDID" veil
~~~

Кадры проверки хранятся локально в .qa/<игра>/native и .qa/ios-simulator. [Журнал повторяющихся ошибок](../../docs/iva-games/RECURRING_ERRORS.md).
