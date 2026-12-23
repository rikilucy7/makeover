//! панель «Тонкая настройка»
  PANELS.fine = {
    btn: 'a-vxt', index: 12.1, title: 'Тонкая настройка', see: 'fine',
    // Значок «sliders-vertical» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
    // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
    // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
    icon: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/>'),
    reset: ['radius', 'sharpMode', 'fineOn', 'fine', 'chroma', 'chromaK', 'deband', 'scalerK', 'snap', 'pf', 'bypass'],
    build: () => `${headHtml('Тонкая настройка')}
      <div class="vx-note">Эти настройки меняют картинку мало. Если разницы не видно, оставьте как есть.</div>
      <div class="vx-body">
        ${sect('fine', 'Резкость', `
          ${seg('radius', 'Размер деталей у «Чёткости»', RADIUS_PICK.map((n, i) => [i, n]))}
          ${seg('sharpMode', 'Вид резкости', [[0, 'Обычная'], [1, 'Сильная']])}
          ${sw('fineOn', 'Фактура')}${slider('fine', 'Сила', { dep: 'fineOn' })}`, { open: true })}
        ${sect('fine', 'Цвет и градиенты', `
          ${sw('chroma', 'Чёткие границы цвета')}${slider('chromaK', 'Сила', { dep: 'chroma' })}
          ${sw('deband', 'Убирать ступеньки на градиентах')}`)}
        ${sect('fine', 'Увеличение', `
          <div class="vx-line" ${seeAttr('scaler')}${tip('bicubic')}><span>Среднее (бикубическое)</span><label class="vx-switch"><input type="checkbox" data-bicubic><i></i></label></div>
          ${slider('scalerK', 'Сила способа увеличения', { dep: 'scaler' })}`)}
        ${sect('fine', 'Технические', `
          ${sw('snap', 'По точкам экрана')}
          ${sw('pf', 'Учитывать фильтры сайта')}
          ${sw('bypass', 'Без обработки показывать само видео')}`)}
      </div>
      ${footHtml()}`,
    bind(pop) { pop.querySelector('[data-bicubic]').addEventListener('change', (e) => set('scaler', e.target.checked ? 1 : DEFAULTS.scaler)); },
    sync(pop) {
      pop.querySelector('[data-bicubic]').checked = S.scaler === 1;
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
    },
    tick(pop) { setStat(pop, stateLines() || [], lastError); },
  };
