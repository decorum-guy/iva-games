# Модели и звук Химеры

Исходный лист ImageGen и обе армии из Blender хранятся в [художественной мастерской игры](../../games/chess/chimera/README.md). Латунная развилка принимает две съёмные головки. На доске, в списках взятий и в выборе компонента показаны изображения из одного игрового экспорта. Для 2D сохранены все 24 варианта.

Файлы звука: **Kenney Impact Sounds 1.0, Kenney, CC0 1.0**. Исходная страница: https://kenney.nl/assets/impact-sounds . Загружен проверенный публичный mirror с закреплённым коммитом `9662dc1bed3b06ae753045915f9accfac044c7ce`:

`https://raw.githubusercontent.com/GeorgeQLe/assets-sfx-combat/9662dc1bed3b06ae753045915f9accfac044c7ce/assets/kenney/impact-sounds/Audio/`

| Событие | Исходный файл | Продуктовый файл | Длительность |
|---|---|---|---:|
| Тихий ход | impactWood_light_002.ogg | move.ogg | 0,266 с |
| Взятие | impactGlass_medium_002.ogg | capture.ogg | 0,543 с |
| Соединение | impactMetal_medium_002.ogg | fuse.ogg | 0,119 с |
| Разделение | impactMetal_light_003.ogg | split.ogg | 0,482 с |
| Шах | impactGlass_light_004.ogg | check.ogg | 0,210 с |
| Результат | impactGlass_heavy_003.ogg | result.ogg | 0,172 с |

Фактические файлы расположены в `public/assets/chimera/audio/`; рядом исходная лицензия и manifest с точными URL и SHA-256. Все OGG декодируются ffprobe как стерео 44,1 кГц. Выбраны по материалу/названию и длительности согласно разрешению пользователя; фактическое прослушивание не заявлено. Громкость обычного хода уменьшена до 0,38 от настройки, остальных событий до 0,55; mute не требует остановки игры. Звуки запускаются после принятого действия, не влияют на правила.
