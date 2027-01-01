# Чужой код и модели

## Код, который лежит в этом репозитории (`src/`) и в готовых файлах (`dist/`)

| Что | Откуда | Лицензия | Где в `src/` | В каком файле `dist/` |
|---|---|---|---|---|
| RAVU-Lite r2: увеличение и готовые веса, перенесены с GLSL на WGSL | [bjin/mpv-prescalers](https://github.com/bjin/mpv-prescalers) | **LGPL-3.0-or-later** ([LGPL](licenses/LGPL-3.0.txt), [GPL](licenses/GPL-3.0.txt)) | `addons/picture/shaders/ravu.js` | `player-picture.user.js` |
| Adaptive Sharpen, порт на WGSL, Copyright (c) 2015-2018 bacondither | [bacondither/Adaptive-sharpen](https://github.com/bacondither/Adaptive-sharpen) | BSD 2-Clause, текст в файле | `addons/picture/shaders/adaptive-sharpen.js`, `shaders/picture/fs-aedge.wgsl` | `player-picture.user.js` |
| RCAS из FidelityFX Super Resolution 1.0, переписан на WGSL и изменён, Copyright (c) 2021 AMD | [GPUOpen-Effects/FidelityFX-FSR](https://github.com/GPUOpen-Effects/FidelityFX-FSR) | MIT, текст в файле | `addons/picture/shaders/picture.js` | `player-picture.user.js` |
| Anime4K v4.0.1 (Restore, Restore Soft, Upscale x2, Clamp Highlights): сети и веса, перенесены с GLSL на WGSL, Copyright (c) 2019-2021 bloc97 | [bloc97/Anime4K](https://github.com/bloc97/Anime4K) | MIT, текст в файле | `addons/picture/zones/`, `addons/picture/anime/` | `player-picture.user.js` |
| LiveActionSR-2x: веса сетей balanced и quality, Copyright (c) 2026 PianoNic. Обучены на Tears of Steel ((CC) Blender Foundation, CC BY 3.0), роликах Netflix Open Content (Chimera, El Fuente, Meridian, Nocturne, Sparks; CC BY 4.0), TU München, SVT и UVG-VCM (CC BY 4.0) | [PianoNic/LiveActionSR-2x](https://huggingface.co/PianoNic/LiveActionSR-2x) | MIT, текст в файле | `addons/picture/sr/weights.js` | `player-picture.user.js` |
| RIFE 4.25: архитектура сети, перенесённая на WebGPU (веса не входят) | [hzwer/Practical-RIFE](https://github.com/hzwer/Practical-RIFE) | MIT ([текст](licenses/MIT-Practical-RIFE.txt)) | `addons/picture/smooth/rife-*.js` | `player-picture.user.js` |
| DeepFilterNet (libDF): обвязка WebAssembly для «Приглушить оригинал», создана wasm-bindgen. Copyright (c) 2021 Hendrik Schröter | [Rikorose/DeepFilterNet](https://github.com/Rikorose/DeepFilterNet) | MIT или Apache-2.0, здесь по Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `vendor/player/standalone.js` (внутри Плеера) | `player.user.js` |
| Матрицы цветового пространства OKLab, Björn Ottosson | [bottosson.github.io](https://bottosson.github.io/posts/oklab/) | общественное достояние или MIT | `addons/picture/shaders/` | `player-picture.user.js` |
| Значки Bootstrap Icons (`search`, `hand-thumbs-up-fill`) | [twbs/icons](https://github.com/twbs/icons) | MIT ([текст](licenses/MIT-bootstrap-icons.txt)) | `sites/krasview/` | `krasview-redesign.user.js` |
| Значки Material Icons (`push_pin`, перемотка, серии, субтитры) | [google/material-design-icons](https://github.com/google/material-design-icons) | Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `sites/youtube/sidebar.js` | `youtube.user.js` |
| Значки Lucide (`sparkles`, `sliders-vertical`, `audio-lines`) | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | ISC, текст в файлах | `addons/picture/`, `addons/sound/panel.js` | `player-sound.user.js`, `player-picture.user.js` |
| Шрифт Ysabeau Office, урезан до нужных букв и толщин, буквы крупнее, внутри файла назван «Riki Sans» | [google/fonts, ofl/ysabeauoffice](https://github.com/google/fonts/tree/main/ofl/ysabeauoffice) | SIL OFL 1.1 ([текст](src/shared/design/head-OFL.txt)) | `shared/design/head.woff2` | `kinopub-redesign.user.js` |
| [Video.js 10](https://github.com/videojs/video.js) (`@videojs/core`, `media`, `store`, `utils` 10.10.0), Copyright 2025-present Video.js contributors | videojs/video.js | Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `vendor/player/` | `player.user.js` |
| [hls.js](https://github.com/video-dev/hls.js) 1.7.5, Copyright (c) 2017 Dailymotion | video-dev/hls.js | Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `vendor/player/` | `player.user.js` |
| [Shaka Player](https://github.com/shaka-project/shaka-player) 5.3.9, Copyright Google LLC | shaka-project/shaka-player | Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `vendor/player/` | `player.user.js` |
| [m3u8-parser](https://github.com/videojs/m3u8-parser) 7.2.1, Copyright Brightcove, Inc. | videojs/m3u8-parser | Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `vendor/player/` | `player.user.js` |
| `@videojs/vhs-utils` 4.1.3, `global` 4.4.0, `@babel/runtime` 7.29.20 (части m3u8-parser) | videojs/vhs-utils, Raynos/global, babel/babel | MIT ([vhs-utils](licenses/MIT-vhs-utils.txt), [global](licenses/MIT-global.txt), [babel](licenses/MIT-babel-runtime.txt)) | `vendor/player/` | `player.user.js` |
| Значки Lucide 1.98.0 | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | ISC ([текст](licenses/ISC-lucide.txt)) | `vendor/player/` | `player.user.js` |
| Шрифт Ysabeau Office (латиница и кириллица, из `@fontsource-variable/ysabeau-office` 6.0.2), внутри плеера назван «Up Sans» | [google/fonts, ofl/ysabeauoffice](https://github.com/google/fonts/tree/main/ofl/ysabeauoffice) | SIL OFL 1.1 ([текст](src/shared/design/head-OFL.txt)) | `vendor/player/` | `player.user.js` |

## Библиотеки, которые скачиваются по ссылке и в репозитории не лежат

| Что | Версия | Лицензия | Кто скачивает |
|---|---|---|---|
| [onnxruntime-web](https://github.com/microsoft/onnxruntime) | 1.31.1 | MIT | Плеер: картинка, только для RIFE; проверяется по SHA-256 |

## Модели (не распространяются здесь)

| Что | Лицензия | Как попадает на компьютер |
|---|---|---|
| [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf) | Apache-2.0 (только Small; у крупных версий лицензия другая) | «Глубина» в «Плеер: картинка» скачивает веса с Hugging Face; расчёт на WebGPU написан заново |

## Модели, которые распространяются здесь

| Что | Откуда | Лицензия | Файл | Как попадает на компьютер |
|---|---|---|---|---|
| RIFE 4.25, веса, переведённые в f16 для WebGPU. Copyright (c) 2021 hzwer | [hzwer/Practical-RIFE](https://github.com/hzwer/Practical-RIFE) (README: веса под той же лицензией, что проект) | MIT ([текст](licenses/MIT-Practical-RIFE.txt)) | `models/rife425_wgsl_f16.bin` | «Плеер: картинка» скачивает по кнопке, проверяя размер и SHA-256 |
| DeepFilterNet3: веса без изменений и программа libDF, собранная в WebAssembly с порогами программы deep-filter (сборка: `tools/dfn-wasm/build.mjs`). Copyright (c) 2021 Hendrik Schröter | [Rikorose/DeepFilterNet](https://github.com/Rikorose/DeepFilterNet) | MIT или Apache-2.0, здесь по Apache-2.0 ([текст](licenses/Apache-2.0.txt)) | `models/DeepFilterNet3_onnx.tar.gz`, `models/dfn3.wasm.gz` | Скачивает Плеер, когда включили «Приглушить оригинал»; проверяется по SHA-256 |

## Данные о фильмах и сериях (`data/`)

Это не код: лицензия MIT на них не распространяется, у каждого файла своя. Данные отобраны, переведены и переупакованы. Авторы источников эти файлы не проверяли и не одобряли.

| Файлы | Источники | Лицензия файлов |
|---|---|---|
| `films.json`, `details.json`, `places.json` | [Wikidata](https://www.wikidata.org) | CC0 1.0 |
| `facts.json` | [Wikidata](https://www.wikidata.org) (CC0), [Données Québec, Classement des long-métrages](https://www.donneesquebec.ca) (CC0), [DLu/oscar_data](https://github.com/DLu/oscar_data) (BSD 2-Clause, Copyright (c) 2022, David V. Lu) | CC0 1.0, номинации «Оскара» BSD 2-Clause ([подробно](data/LICENSE-facts.txt)) |
| `after-credits.json` | [Английская Википедия](https://en.wikipedia.org), «List of films with post-credits scenes» | CC BY-SA 4.0 ([подробно](data/LICENSE-after-credits.txt)) |
| `episodes-00.json` … | [TVmaze](https://www.tvmaze.com) | CC BY-SA 4.0 ([подробно](data/LICENSE-episodes.txt)) |
| `links.json` | [Wikipedia Clickstream](https://dumps.wikimedia.org/other/clickstream/), Wikidata | CC0 1.0 |
| `plus.json` | Wikidata, Wikipedia (английская и русская), [OMDb.org](https://www.omdb.org) (CC BY 2.0 DE) | CC BY-SA 4.0 ([подробно](data/LICENSE-plus.txt)) |
| `skip.json` | Contains data from IntroDB ([introdb.app](https://introdb.app)), available under the ODbL. Contains data from SkipDB ([skipdb.tv](https://skipdb.tv)), available under the ODbL. | ODbL 1.0, для меток SkipDB ещё Service Provider Reciprocity ([подробно](data/LICENSE-skip.txt)) |
| `after-credits-imdb.json` | Английская Википедия, «List of films with post-credits scenes» | CC BY-SA 4.0 ([подробно](data/LICENSE-after-credits-imdb.txt)) |
| `map.bin`, `map-labels.json` | то же, что у `plus.json` | CC BY-SA 4.0 ([подробно](data/LICENSE-map.txt)) |
| `feel.json` | [Tag Genome 2021, GroupLens](https://grouplens.org/datasets/movielens/tag-genome-2021/) | **CC BY-NC 3.0, только некоммерческое использование** ([подробно](data/LICENSE-feel.txt)) |

Оценки IMDb здесь не лежат: скрипт по кнопке берёт их у самого IMDb. Information courtesy of IMDb (https://www.imdb.com). Used with permission.

## Что это значит для лицензии всего проекта

Свой код выпущен под MIT ([LICENSE](LICENSE)): все перечисленные лицензии это допускают. Одно условие: часть RAVU остаётся под LGPL-3.0-or-later. Она лежит отдельным файлом с пометкой, распространяется исходным текстом вместе с текстами лицензий, и её можно заменить и пересобрать скрипт. В LICENSE чужие части оговорены как исключение.
