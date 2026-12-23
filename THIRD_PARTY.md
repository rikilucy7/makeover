# Чужой код и модели

## Код, который лежит в этом репозитории (`src/`) и в готовых файлах (`dist/`)

| Что | Откуда | Лицензия | Где в `src/` | В каком файле `dist/` |
|---|---|---|---|---|
| RAVU-Lite r2: увеличение и готовые веса, перенесены с GLSL на WGSL | [bjin/mpv-prescalers](https://github.com/bjin/mpv-prescalers) | **LGPL-3.0-or-later** ([LGPL](licenses/LGPL-3.0.txt), [GPL](licenses/GPL-3.0.txt)) | `addons/picture/shaders/ravu.js` | `player-picture.user.js` |
| Adaptive Sharpen, порт на WGSL, Copyright (c) 2015-2018 bacondither | [bacondither/Adaptive-sharpen](https://gist.github.com/bacondither) | BSD 2-Clause, текст в файле | `addons/picture/shaders/adaptive-sharpen.js`, `shaders/picture/fs-aedge.wgsl` | `player-picture.user.js` |
| RCAS из FidelityFX Super Resolution 1.0, переписан на WGSL и изменён, Copyright (c) 2021 AMD | [GPUOpen-Effects/FidelityFX-FSR](https://github.com/GPUOpen-Effects/FidelityFX-FSR) | MIT, текст в файле | `addons/picture/shaders/picture.js` | `player-picture.user.js` |
| Anime4K Restore CNN v4.0.1: сети и веса, Copyright (c) 2019-2021 bloc97 | [bloc97/Anime4K](https://github.com/bloc97/Anime4K) | MIT, текст в файле | `addons/picture/zones/` | `player-picture.user.js` |
| RIFE 4.25: архитектура сети, перенесённая на WebGPU (веса не входят) | [hzwer/Practical-RIFE](https://github.com/hzwer/Practical-RIFE) | MIT ([текст](licenses/MIT-Practical-RIFE.txt)) | `addons/picture/smooth/rife-*.js` | `player-picture.user.js` |
| Матрицы цветового пространства OKLab, Björn Ottosson | [bottosson.github.io](https://bottosson.github.io/posts/oklab/) | общественное достояние или MIT | `addons/picture/shaders/` | `player-picture.user.js` |
| Значки Bootstrap Icons (`search`, `hand-thumbs-up-fill`) | [twbs/icons](https://github.com/twbs/icons) | MIT ([текст](licenses/MIT-bootstrap-icons.txt)) | `sites/krasview/` | `krasview-redesign.user.js` |
| Значки Material Icons (`push_pin`, перемотка, серии, субтитры) | [google/material-design-icons](https://github.com/google/material-design-icons) | Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `sites/youtube/sidebar.js`, `player/uniplayer/core/state.js` | `youtube.user.js`, `player.user.js` |
| Значки Lucide (`sparkles`, `sliders-vertical`, `audio-lines`, `fullscreen`) | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | ISC, текст в файлах | `addons/picture/`, `addons/sound/panel.js`, `player/frame/panel.js` | `player.user.js`, `player-sound.user.js`, `player-picture.user.js` |

## Библиотеки, которые скачиваются по ссылке и в репозитории не лежат

| Что | Версия | Лицензия | Кто скачивает |
|---|---|---|---|
| [Artplayer](https://github.com/zhw2590582/ArtPlayer) | 5.4.0 | MIT | Плеер (`@resource`) |
| [Shaka Player](https://github.com/shaka-project/shaka-player) | 5.3.9 | Apache-2.0 | Плеер (`@resource`) |
| [hls.js](https://github.com/video-dev/hls.js) | 1.7.5 | Apache-2.0 | Плеер (`@resource`) |
| [onnxruntime-web](https://github.com/microsoft/onnxruntime) | 1.31.1 | MIT | Плеер: картинка, только для RIFE; проверяется по SHA-256 |

## Модели (не распространяются здесь)

| Что | Лицензия | Как попадает на компьютер |
|---|---|---|
| [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) | Apache-2.0 (только Small; у крупных версий лицензия другая) | «Удар» скачивает веса с Hugging Face; расчёт на WebGPU написан заново |
| RIFE 4.25 | MIT | файл весов выбирает и загружает сам пользователь |

## Что это значит для лицензии всего проекта

Свой код выпущен под MIT ([LICENSE](LICENSE)): все перечисленные лицензии это допускают. Одно условие: часть RAVU остаётся под LGPL-3.0-or-later. Она лежит отдельным файлом с пометкой, распространяется исходным текстом вместе с текстами лицензий, и её можно заменить и пересобрать скрипт. В LICENSE чужие части оговорены как исключение.
