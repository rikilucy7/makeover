//! панель «Эффекты HDR»: эффекты поверх HDR, маска и пометки
  const HFX_ON = ['xBloom', 'xStreak', 'xAfter', 'xHeat', 'xDirt', 'xRays', 'hdrPre'];

  PANELS.hfx = {
    btn: 'a-vxe', index: 12.3, title: 'Эффекты HDR', see: 'film',
    icon: svg('<circle cx="12" cy="12" r="3"/><path d="M1.5 12h5M17.5 12h5M12 5v1.5M12 17.5V19M7.4 7.4l1 1M15.6 15.6l1 1M16.6 7.4l-1 1M8.4 15.6l-1 1"/>'),
    reset: ['xBloom', 'xBloomV', 'xStreak', 'xStreakV', 'xStreakL', 'xAfter', 'xAfterL', 'xHeat', 'xHeatV', 'xDirt', 'xDirtV', 'xRays', 'xRaysV', 'xRaysL', 'hdrPre', 'hdrMask', 'hdrRing'],
    lit: () => hdrLit() && HFX_ON.some((k) => S[k]),
    build: () => `${headHtml('Эффекты HDR')}
      <div class="vx-note" data-hfx-note></div>
      <button type="button" class="vx-btn2" data-hdr-on hidden>Включить HDR</button>
      <div class="vx-body">
        ${sect('hfx', 'Свет', `
          ${sw('xStreak', 'Полосы от огней')}${slider('xStreakV', 'Сила', { dep: 'xStreak' })}${slider('xStreakL', 'Длина', { dep: 'xStreak' })}
          ${sw('xBloom', 'Ореол взрыва')}${slider('xBloomV', 'Сила', { dep: 'xBloom' })}
          ${sw('xRays', 'Лучи')}${slider('xRaysV', 'Сила', { dep: 'xRays' })}${slider('xRaysL', 'Длина', { dep: 'xRays' })}`, { open: true })}
        ${sect('hfx', 'Огонь и линза', `
          ${sw('xAfter', 'След искр')}${slider('xAfterL', 'Длина', { dep: 'xAfter' })}
          ${sw('xHeat', 'Жар огня')}${slider('xHeatV', 'Сила', { dep: 'xHeat' })}
          ${sw('xDirt', 'Грязная линза')}${slider('xDirtV', 'Сила', { dep: 'xDirt' })}
          ${sw('hdrPre', 'Темнее перед ударом')}
          <div class="vx-note" data-see="hdrPre">Нужны включённая плавность и дополнение «Плеер: звук».</div>`)}
        ${sect('hfx', 'Для проверки', `
          ${sw('hdrMask', 'Показать, что стало ярче')}
          ${sw('hdrRing', `Записывать для пометок <kbd>${MOD}B</kbd>`)}
          <div class="vx-line" data-see="hdrRing"><span data-marks-n></span>
            <span><button type="button" class="vx-reset" data-act="export">Выгрузить</button> · <button type="button" class="vx-reset" data-act="clear">Очистить</button></span></div>
          <div class="vx-line vx-confirm" data-marks-confirm data-see="hdrRing" hidden><span>Удалить все пометки без возврата?</span>
            <span><button type="button" class="vx-reset" data-act="clear-yes">Удалить</button> · <button type="button" class="vx-reset" data-act="clear-no">Отмена</button></span></div>`)}
      </div>
      ${footHtml()}`,
    bind(pop) {
      pop.querySelector('[data-hdr-on]').addEventListener('click', () => set('hdr', true));
      pop.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.act;
        if (a === 'export') exportMarks();
        else if (a === 'clear') { if (markCount) { clearAsk = true; syncUi(); } }
        else if (a === 'clear-no') { clearAsk = false; syncUi(); }
        else if (a === 'clear-yes') clearMarks();
      }));
    },
    sync(pop) {
      const av = hdrAvail(), note = pop.querySelector('[data-hfx-note]');
      note.textContent = !av ? 'Этот экран не показывает HDR, эффекты не работают' : !S.hdr ? 'HDR выключен, эффекты не работают' : '';
      note.hidden = !note.textContent;
      pop.querySelector('[data-hdr-on]').hidden = !av || S.hdr;
      pop.querySelector('.vx-body').classList.toggle('vx-off', !av || !S.hdr || !S.on);
      pop.querySelector('[data-marks-n]').textContent = `Пометок: ${markCount}`;
      pop.querySelector('[data-marks-confirm]').hidden = !(clearAsk && markCount);
      pop.querySelector('[data-act="export"]').disabled = !markCount;
    },
    tick(pop) { setStat(pop, stateLines() || [], lastError); },
  };
