//! кнопка и панель «Экстра»
  // значок: стопка слоёв
  const XT_ICON = svg('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>');

  // набор ставит только ключи «Экстра» (глубину только со скачанной моделью); перед первым набором запоминаем своё
  function xtPreset(vals) {
    if (!RAW.eSaved) set('eSaved', Object.fromEntries(XT_KEYS.map((k) => [k, RAW[k]])));
    for (const k of XT_KEYS) set(k, k in vals && (k !== 'ePlans' || MD.depth.state === 'ready') ? vals[k] : DEFAULTS[k]);
    if (!RAW.eOn) set('eOn', true);
  }
  function xtRestore() {
    const mine = RAW.eSaved;
    if (!mine) return;
    for (const k of XT_KEYS) set(k, mine[k] ?? DEFAULTS[k]);
    set('eSaved', null);
  }
  // «Глубине» нужна карта: говорим, что она ещё готовится
  function xtDepthNote(pop) {
    const el = pop.querySelector('[data-planes]');
    el.hidden = !(xtPlans() && MD.depth.state === 'ready' && !DEPTH.ready());
    el.textContent = 'Готовится карта глубины';
  }
  function xtAutoNote(pop) {
    const el = pop.querySelector('[data-auto]');
    el.hidden = !xtAutoOn();
    el.textContent = el.hidden ? '' : 'Сейчас ставит «Авто»: ' + XT_AUTO.map(([k, n]) => `${n} ${Math.round(xtAutoV(k))}`).join(' · ');
  }

  PANELS.extra = {
    btn: 'a-vxx', index: 12.05, title: 'Экстра', see: 'extra', icon: XT_ICON,
    reset: [...XT_KEYS, 'eGrabC', 'eSaved'],
    lit: () => S.on && S.eOn && (S.ePlans > 0 || S.eEye + S.eHdr + S.eDense + S.eApart + S.eTone > 0 || (!!S.eGrabC && S.eGrab > 0) || (S.eStyle > 0 && S.eStyleK > 0)),
    bind(pop) {
      mdBind(pop);
      xtStripBind(pop);
      pop.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => xtPreset(XT_PRESETS[+b.dataset.preset][1])));
      pop.querySelector('[data-restore]').addEventListener('click', xtRestore);
      pop.querySelector('[data-remember]').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        const ok = await xtRemember();
        b.textContent = ok ? 'Цвет запомнен' : 'Нет кадра';
        setTimeout(() => { b.textContent = 'Запомнить цвет этого кадра'; }, 1500);
      });
    },
    build: () => `${headHtml('Экстра', 'eOn')}
      <div class="vx-body">
        <div class="vx-note" data-auto hidden></div>
        ${xtStripHtml()}
        ${mdSlider('depth', 'ePlans', 'Глубина')}
        <div class="vx-note" data-planes hidden></div>
        <button type="button" class="vx-before" data-before${tip('eBefore')}>Было</button>
        ${sect('extra', 'Свои ручки', `
          ${slider('eEye', 'Глаз')}${slider('eHdr', 'HDR из кадра')}${slider('eDense', 'Плотность')}
          ${slider('eApart', 'Цвет врозь')}${slider('eTone', 'Тонирование')}${slider('eGrab', 'Забрать цвет', { dep: 'eGrabC' })}
          <button type="button" class="vx-btn2" data-remember ${seeAttr('eGrab')}${tip('eRemember')}>Запомнить цвет этого кадра</button>`,
          { open: S.eOpen, flag: 'eOpen' })}
        <div class="vx-presets">${XT_PRESETS.map(([n], i) => `<button type="button" data-preset="${i}">${n}</button>`).join('')}</div>
        <button type="button" class="vx-reset" data-restore hidden>Вернуть моё</button>
      </div>
      ${footHtml()}`,
    sync(pop) {
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on || !S.eOn);
      pop.querySelector('[data-restore]').hidden = !S.eSaved;
      mdSync(pop);
      xtDepthNote(pop);
      xtAutoNote(pop);
      xtStripSync(pop);
    },
    tick(pop) {
      mdSync(pop);
      xtDepthNote(pop);
      xtAutoNote(pop);
      setStat(pop, stateLines() || [], lastError);
    },
  };
