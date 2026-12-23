//! шейдеры основной картинки: кадр 1/4, guided filter, гистограммы, дымка, главный проход, RCAS, вывод
  // ======================================================================
  // Шейдеры
  // ======================================================================
  const COMMON = /* wgsl */ `
/*@include ../shaders/picture/common.wgsl*/
`;

  // 1. Кадр 1/4: (Y, Y²) — 4 билинейных выборки = среднее 4×4
  const FS_DOWN = /* wgsl */ `
/*@include ../shaders/picture/fs-down.wgsl*/`;

  // 2. Гаусс по одной оси, два канала
  const FS_BLUR = /* wgsl */ `
/*@include ../shaders/picture/fs-blur.wgsl*/`;

  // 3. Коэффициенты guided filter: a = var / (var + eps), b = mean − a·mean
  const FS_COEF = /* wgsl */ `
/*@include ../shaders/picture/fs-coef.wgsl*/`;

  // 4. Гистограмма яркости по центру кадра (без полос сверху/снизу)
  const CS_HIST = /* wgsl */ `
/*@include ../shaders/picture/cs-hist.wgsl*/`;

  // 4б. Дымка (dark channel prior), всё в кадре 1/4.
  // Кадр → (R, G, B, min RGB)
  const FS_DHDOWN = /* wgsl */ `
/*@include ../shaders/picture/fs-dhdown.wgsl*/`;

  // локальный минимум по одной оси (радиус 7 пикселей кадра 1/4 → окно 15)
  const FS_MINH = /* wgsl */ `
/*@include ../shaders/picture/fs-minh.wgsl*/`;

  // второй проход минимума (по вертикали) = тёмный канал D; пакуем (Y, Y², D, Y·D) для guided filter
  const FS_MINV = /* wgsl */ `
/*@include ../shaders/picture/fs-minv.wgsl*/`;

  // Гаусс по одной оси, четыре канала
  const FS_BLUR4 = /* wgsl */ `
/*@include ../shaders/picture/fs-blur4.wgsl*/`;

  // guided filter для пропускания: гайд = Y, p = тёмный канал. a = cov(Y,D) / (var(Y) + eps), b = mean(D) − a·mean(Y)
  const FS_COEFT = /* wgsl */ `
/*@include ../shaders/picture/fs-coeft.wgsl*/`;

  // свет атмосферы: по гистограмме тёмного канала (256 бинов) + суммы RGB в каждом бине для D >= 1/8
  // буфер: [0..255] число пикселей, [256..511] ΣR, [512..767] ΣG, [768..1023] ΣB (×255)
  const CS_HISTA = /* wgsl */ `
/*@include ../shaders/picture/cs-hista.wgsl*/`;

  // 4в. Крупная яркость для «Объёма»: кадр 1/16 (Y, Y²) из qY
  const FS_DOWN2 = /* wgsl */ `
/*@include ../shaders/picture/fs-down2.wgsl*/`;

  // 5. Разрешение обработки (= разрешение видео, а если экран меньше, то размер экрана): deband → чёткий цвет →
  //    тон (чёрная точка + тени) по гладкой основе → чёткость (3 масштаба) → светлота + живые цвета в OKLab → дымка
  const FS_MAIN = /* wgsl */ `
/*@include ../shaders/picture/fs-main.wgsl*/`;

  // 6а. RCAS только по яркости + подавление шума. Работает в разрешении обработки; зерно и шторка в 7
  //
  // RCAS из AMD FidelityFX Super Resolution 1.0 (FSR 1), переписан на WGSL и изменён (только яркость, защита кожи).
  // https://github.com/GPUOpen-Effects/FidelityFX-FSR
  //
  // Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
  //
  // Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
  // documentation files (the "Software"), to deal in the Software without restriction, including without limitation
  // the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
  // to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  //
  // The above copyright notice and this permission notice shall be included in all copies or substantial portions of
  // the Software.
  //
  // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
  // THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  // AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
  // CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
  // DEALINGS IN THE SOFTWARE.
  const FS_RCAS = /* wgsl */ `
/*@include ../shaders/picture/fs-rcas.wgsl*/`;

  // 7. Итог: приведение кадра в разрешении обработки к размеру экрана (билинейно, Catmull-Rom или Lanczos-2), зерно и линия шторки.
  //    Работает в размере экрана, поэтому зерно мелкое, а линия шторки чёткая.
  //    Catmull-Rom и Lanczos-2: веса 4×4 соседей, но выборок 3×3: два средних соседа берутся одной аппаратной билинейной выборкой.
  const FS_FINAL = /* wgsl */ `
/*@include ../shaders/picture/fs-final.wgsl*/`;
