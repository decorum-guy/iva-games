# OVERDRIVE: модели, шрифты и происхождение файлов

Комплект фигур переработан в Blender 10 декабря 2026 года. Сведения о шрифтах и звуке относятся к исходному выпуску.

## Модели

Фарфоровые корпуса, медные контакты и стальные детали восстановлены по одной сохранённой фотографии. Геометрия, обе расцветки и материалы записаны в шесть GLB. [Оригинал, редактируемая сцена, размеры и сравнение каждой роли](../../games/chess/overdrive/README.md).

[Игровой манифест](../../games/chess/overdrive/public/assets/overdrive/models/manifest.json) содержит SHA-256 каждого файла, число треугольников одной показанной фигуры и габариты в единицах клетки. Суммарный размер шести GLB — 1 252 144 байта. Оба варианта материала используют общие буферы геометрии. [Портреты 2D](../../games/chess/overdrive/public/assets/overdrive/portraits) сняты с игрового экспорта на прозрачном фоне.

При мате король опирается на реальный профиль обода своего основания. Таблица столкновений с соседними фигурами перестраивается из этих же игровых моделей. [Офлайн-расчёт](../../games/chess/overdrive/scripts/bake-finale-contacts.mjs).

## Шрифты

Шрифты хранятся локально в `games/overdrive/public/assets/overdrive/fonts/` и загружаются с того же сайта. Оба TTF и оба текста лицензий побайтно сравнены с официальным репозиторием Google Fonts; совпадение подтверждено. Файлы шрифтов не модифицированы. Источники, SHA-256, размеры и сведения о версиях сохранены в [`fonts/manifest.json`](../../games/overdrive/public/assets/overdrive/fonts/manifest.json).

| Семейство | Локальный файл | Версия / начертания | Байты | Лицензия |
| --- | --- | --- | ---: | --- |
| Russo One | `RussoOne-Regular.ttf` | 1.001, Regular 400 | 39 124 | SIL OFL 1.1, `RussoOne-OFL.txt` |
| Golos Text | `GolosText.ttf` | 2.004, переменная ось `wght` 400–900 | 184 292 | SIL OFL 1.1, `GolosText-OFL.txt` |

Официальные источники:

- [Russo One TTF](https://raw.githubusercontent.com/google/fonts/main/ofl/russoone/RussoOne-Regular.ttf) и [текст OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/russoone/OFL.txt). Уведомление об авторском праве: Jovanny Lemonad, 2011–2012; Reserved Font Name — Russo.
- [Golos Text TTF](https://raw.githubusercontent.com/google/fonts/main/ofl/golostext/GolosText%5Bwght%5D.ttf) и [текст OFL](https://raw.githubusercontent.com/google/fonts/main/ofl/golostext/OFL.txt). Уведомление об авторском праве: The Golos Text Project Authors, 2019.

Тексты OFL сохранены вместе со шрифтами. Условия относятся к самим шрифтам; они не меняют лицензию приложения или оригинальных моделей. Проверены таблицы символов обоих TTF: они содержат все символы строки `ФорсажOVERDRIVE0123456789`. Upstream-ветка `main` может измениться; SHA-256 в manifest фиксирует проверенные локальные файлы.

## Звук

18 оригинальных предварительно рассчитанных звуков описаны отдельно в [`AUDIO.md`](AUDIO.md). Источник — собственный детерминированный DSP-генератор; внешние записи не включены. Manifest звуков содержит длительности, SHA-256 и результаты измерения уровня. Проверка декодирования и числовых параметров не выдаётся за прослушивание человеком.
