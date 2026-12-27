//! панели в плеере: общая основа (кнопки, строки, сброс) и панель «Картинка»
  // ======================================================================
  // Основа панелей
  // ======================================================================
  const svg = (body) => '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';

  // id -> { btn: имя кнопки, index, title, key: подсказка клавиши, icon, build() -> html, bind(pop), sync(pop), lit(), err(), reset: ключи }
  // toggle: выключатель в «Улучшениях»
  const PANELS = {};
  const POP = {};          // построенные панели
  const BTN = {};          // их кнопки (строки «Улучшений» или ряд родного плеера)
  let ui = null;           // { player, btn, pop } кнопки «Картинка»: подсказки, Escape
  let openId = null;
  let lastError = '';

  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const tip = (k) => (TIPS[k] ? ` title="${esc(TIPS[k].replace(/⌥/g, MOD))}"` : '');
  const seeAttr = (k, dep) => `data-see="${dep ? k + ' ' + dep : k}"`;
  const depAttr = (dep) => (dep ? ` data-dep="${dep}"` : '');

  const slider = (k, name, { dep, min = 0, max = 100, step = 1 } = {}) =>
    `<div class="vx-s" ${seeAttr(k, dep)}${depAttr(dep)}${tip(k)}><span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" data-k="${k}"><b data-val="${k}"></b></div>`;
  const sw = (k, name, { dep, tipKey = k } = {}) =>
    `<div class="vx-line" ${seeAttr(k, dep)}${depAttr(dep)}${tip(tipKey)}><span>${name}</span><label class="vx-switch"><input type="checkbox" data-k="${k}"><i></i></label></div>`;
  const seg = (k, name, opts, { dep, tipKey = k } = {}) =>
    `<div class="vx-row" ${seeAttr(k, dep)}${depAttr(dep)}${tip(tipKey)}>${name ? `<div class="vx-lab"><span>${name}</span></div>` : ''}<div class="vx-seg" data-seg="${k}">${opts.map(([v, n]) => `<button type="button" data-v="${v}">${n}</button>`).join('')}</div></div>`;
  // разделы с одним name браузер держит открытым по одному: панель не растягивается
  const sect = (panel, title, body, { open = false, flag = '' } = {}) =>
    `<details class="vx-more" data-see-box name="vx-${panel}"${open ? ' open' : ''}${flag ? ` data-flag="${flag}"` : ''}><summary>${title}</summary>${body}</details>`;
  const headHtml = (title, k, hint) =>
    `<div class="vx-head"${k ? tip(k) : ''}><span>${title}</span>${k ? `<label class="vx-switch"${hint ? ` title="${hint}"` : ''}><input type="checkbox" data-k="${k}"><i></i></label>` : ''}</div>`;
  const footHtml = () =>
    `<div class="vx-foot" data-see-box><span data-stat data-see="stat"></span><button type="button" class="vx-reset" data-see="reset" data-reset${tip('reset')}>Сбросить</button></div>`;

  // кто исполняет изменение настройки: у плавности и зон свои побочные действия
  const setAny = (k, v) => (/^(frc|rf|tl)/.test(k) ? frcSet : /^(zn|nn|zb)/.test(k) ? znSet : set)(k, v);
  const typed = (k, v) => (typeof DEFAULTS[k] === 'boolean' ? !!+v : typeof DEFAULTS[k] === 'number' ? +v : v);

  function buildPanel(id) {
    const p = PANELS[id];
    const pop = document.createElement('div');
    pop.className = 'vx-pop vx-pop-' + id;
    pop.innerHTML = p.build();
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchend']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    pop.querySelectorAll('input[type=range][data-k]').forEach((r) => {
      r.addEventListener('input', () => setAny(r.dataset.k, +r.value));
      r.addEventListener('dblclick', () => setAny(r.dataset.k, DEFAULTS[r.dataset.k]));
    });
    pop.querySelectorAll('input[type=checkbox][data-k]').forEach((c) => c.addEventListener('change', () => setAny(c.dataset.k, c.checked)));
    pop.querySelectorAll('select[data-k]').forEach((el) => el.addEventListener('change', () => setAny(el.dataset.k, typed(el.dataset.k, el.value))));
    pop.querySelectorAll('[data-seg] button').forEach((b) => b.addEventListener('click', () => { const k = b.parentNode.dataset.seg; setAny(k, typed(k, b.dataset.v)); }));
    pop.querySelectorAll('details[data-flag]').forEach((d) => d.addEventListener('toggle', () => { put(d.dataset.flag, d.open); save(); }));
    const rs = pop.querySelector('[data-reset]');
    if (rs) rs.addEventListener('click', () => resetPanel(id));
    if (p.bind) p.bind(pop);
    SEE.watch(pop, p.see);
    return pop;
  }

  // «Сбросить»: только ключи этой панели; выключатели on, hdr, frc, шторка и кнопки групп не трогаются
  function resetPanel(id) {
    for (const k of PANELS[id].reset) if (RAW[k] !== DEFAULTS[k]) setAny(k, DEFAULTS[k]);
    if (st) resetEase(st);
    syncUi();
  }

  function syncPop(pop) {
    pop.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k];
    });
    pop.querySelectorAll('[data-val]').forEach((el) => { const k = el.dataset.val; el.textContent = (FMT[k] || FMT.pct)(S[k]); });
    pop.querySelectorAll('[data-seg]').forEach((g) => { const k = g.dataset.seg; g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', typed(k, b.dataset.v) === S[k])); });
    pop.querySelectorAll('[data-dep]').forEach((r) => { r.hidden = !S[r.dataset.dep]; });
  }
  const signed = (v) => (v > 0 ? '+' : '') + v;
  const FMT = {
    pct: (v) => v + '%', bgamma: signed, bcontrast: signed, bsat: signed, frcAdj: signed,
    hdrCeil: (v) => '×' + (v / 10).toFixed(1),
    frcClean: (v) => (v === 0 ? 'плавность' : v === 100 ? 'чистота' : v + '%'),
  };

  function setStat(pop, lines, err) {
    const el = pop.querySelector('[data-stat]');
    if (!el) return;
    el.textContent = '';
    el.classList.toggle('err', !!err);
    lines.forEach((t, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(t)); });
  }
  // строки состояния без чисел: общие для всех панелей; null = всё в порядке
  function stateLines() {
    if (lastError) return ['Ошибка: ' + lastError];
    if (!st || !S.on) return [S.on ? 'Ждём видео…' : 'Выключено'];
    if (st.eased.includes('canvas')) return ['Компьютер не успевает: показано обычное видео, обработка вернётся сама'];
    if (st.eased.length) return ['Компьютер не успевает, временно убрано: ' + easeText(st)];
    return null;
  }

  function panelTick() {
    if (!openId || !POP[openId]) return;
    const p = PANELS[openId];
    if (p.tick) p.tick(POP[openId]);
  }
  function syncUi() {
    for (const id in BTN) {
      const p = PANELS[id];
      BTN[id].classList.toggle('is-on', !!(p.lit && p.lit()));
      BTN[id].classList.toggle('is-err', !!(p.err && p.err()));
    }
    if (!openId || !POP[openId]) return;
    const pop = POP[openId];
    syncPop(pop);
    const p = PANELS[openId];
    if (p.sync) p.sync(pop);
    panelTick();
  }
  function frcSyncUi() { syncUi(); }

  function openPanel(id) {
    if (id && !POP[id]) return;
    openId = id;
    for (const k in POP) POP[k].classList.toggle('open', k === id);
    if (id !== 'hfx') clearAsk = false;
    if (id) syncUi();
  }

  function newButton(h, id) {
    const p = PANELS[id];
    const btn = document.createElement(h.up ? 'div' : 'button');
    if (!h.up) { btn.type = 'button'; btn.className = 'control-button vx-btn'; } else btn.className = 'vx-btn';
    btn.setAttribute('aria-label', p.title);
    btn.title = p.title + (p.key ? ` (${MOD}${p.key} вкл/выкл)` : '');
    if (typeof p.icon === 'function') btn.append(p.icon()); else btn.innerHTML = p.icon;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPanel(openId === id ? null : id); });
    return btn;
  }
  function dropPanel(id) {
    if (openId === id) openId = null;
    if (BTN[id]) { BTN[id].remove(); delete BTN[id]; }
    if (POP[id]) { POP[id].remove(); delete POP[id]; }
  }
  function dropPanels() {
    for (const id in PANELS) dropPanel(id);
    ui = null; openId = null;
  }

  function mountPanel(h, id) {
    const p = PANELS[id], btn = newButton(h, id);
    if (!HOST.addButton(h, btn, p.btn, p.index, p.toggle)) return false;
    BTN[id] = btn;
    const pop = POP[id] = buildPanel(id);
    if (h.up) HOST.isolate(pop);
    h.root.appendChild(pop);
    if (p.mounted) p.mounted(pop);
    return true;
  }

  // раз в секунду и при смене группы: кнопки и панели по включённым группам
  function mountPanels(h) {
    frcExpose();
    if (ui && (ui.player !== h.root || !ui.btn.isConnected || !h.root.contains(ui.pop))) dropPanels();
    let changed = false;
    if (!ui) {
      if (!mountPanel(h, 'main')) return;
      ui = { player: h.root, btn: BTN.main, pop: POP.main };
      changed = true;
    }
    for (const id in PANELS) {
      if (id === 'main') continue;
      const on = groupOn(id);
      if (on && !POP[id]) changed = mountPanel(h, id) || changed;
      else if (!on && POP[id]) { dropPanel(id); changed = true; }
    }
    if (changed) syncUi();
  }

  // ======================================================================
  // «Картинка»
  // ======================================================================
  const RADIUS_PICK = ['Мелкие', 'Средние', 'Крупные'];
  const SCALER_LIST = [[0, 'Как в браузере'], [2, 'Чёткое (Lanczos)'], [4, 'Самое резкое (RAVU)'], [1, 'Среднее (бикубическое), из «Тонкой настройки»']];

  // под списком увеличения: что происходит сейчас (по этому видно, доходит ли до телевизора 4K)
  function scalerText() {
    if (!st || !st.outW || !S.on) return '';
    // 1–2 точки разницы = округление, а не увеличение
    if (st.needW <= st.vw + 2) return 'Сейчас увеличивать нечего: видео не меньше экрана';
    if (st.outW <= st.vw) {       // холст упёрся в потолок, свой способ не действует
      return 'Сейчас кадр дотягивает браузер' + (st.needW > st.baseW + 2 && st.baseW <= st.vw + 2 ? ': полосы убраны, видео и так не меньше экрана' : '');
    }
    const rest = st.needW > st.outW + 2 ? ', остаток дотягивает браузер' : '';
    if (S.scaler === 4 && effScaler(frcPlan(st) > 0) !== 4) return 'Сейчас работает Lanczos: ' + (st.eased.includes('scaler') ? 'компьютер не успевает' : 'включена плавность') + rest;
    return `Сейчас: видео ${st.vw}×${st.vh}, вывод ${st.outW}×${st.outH}${rest}`;
  }

  const PILOT_NAMES = [['detail', 'чёткость'], ['sharp', 'резкость'], ['shadows', 'тени'], ['vibrance', 'цвет'], ['volume', 'объём'], ['bgamma', 'яркость'], ['bcontrast', 'контраст']];
  // «Что крутит «Авто»»: [имя, подпись, ручной бегунок (если есть)]
  const PILOT_LIST = [
    ['Свет', [['bgamma', 'Яркость', 'bgamma', -50], ['bcontrast', 'Контраст', 'bcontrast', -50], ['shadows', 'Тени', 'shadows'], ['black', 'Чёрная точка'], ['eHdr', 'HDR из кадра', 'eHdr'],
      ['eEye', 'Глаз', 'eEye'], ['film', 'Мягкие света'], ['clean', 'Чистые тени'], ['con', 'Контраст сцены']]],
    ['Цвет', [['vibrance', 'Живые цвета', 'vibrance'], ['bsat', 'Насыщенность', 'bsat', -50], ['eDense', 'Плотность', 'eDense'], ['eApart', 'Цвет врозь', 'eApart'], ['nature', 'Память цвета'],
      ['sat', 'Цветность'], ['toneS', 'Цвет теней', 'eTone'], ['toneL', 'Цвет светов', 'eTone']]],
    ['Детали', [['detail', 'Чёткость', 'detail'], ['sharp', 'Резкость', 'sharp'], ['volume', 'Объём', 'volume'], ['fine', 'Фактура', 'fine'], ['calm', 'Спокойный фон'], ['deband', 'Ступеньки']]],
    ['Плёнка', [['grain', 'Зерно', 'grain'], ['hal', 'Ореол у ламп']]],
    ['Стили', ['Плёнка', 'Серебро', 'Огонь и лёд', 'Золотой час', 'Пустынный зной', 'Трёхцветка', 'Лунный холод', 'Холодный триллер', 'Северный холод', 'Неон', 'Ночной город'].map((n) => [n, n])],
  ];
  const pilotListHtml = () => PILOT_LIST.map(([group, rows], g) => `<label class="vx-pg"><input type="checkbox" data-pgroup="${g}"> <b>${group}</b></label>`
    + rows.map(([k, n, own, min = 0]) => `<div class="vx-pr"><label><input type="checkbox" data-pp="${k}"> ${n}</label><b data-pv="${k}"></b>${own ? `<input type="range" min="${min}" max="${min ? 50 : 100}" data-pown="${own}" hidden>` : ''}</div>`).join('')).join('');
  function pilotSetOff(off) {
    set('pilotOff', off);
    if (st && st.pilot) { pilotReset(st); if (st.video.paused) st.pilotMem.have = false; }
    kick();
  }
  function pilotBind(pop) {
    pop.querySelectorAll('[data-pp]').forEach((c) => c.addEventListener('change', () => pilotSetOff(S.pilotOff.filter((n) => n !== c.dataset.pp).concat(c.checked ? [] : [c.dataset.pp]))));
    pop.querySelectorAll('[data-pgroup]').forEach((c) => c.addEventListener('change', () => {
      const names = PILOT_LIST[+c.dataset.pgroup][1].map((r) => r[0]);
      pilotSetOff(S.pilotOff.filter((n) => !names.includes(n)).concat(c.checked ? [] : names));
    }));
    pop.querySelector('[data-pall]').addEventListener('click', () => pilotSetOff([]));
    pop.querySelectorAll('[data-pown]').forEach((r) => r.addEventListener('input', () => { set(r.dataset.pown, +r.value); if (st && st.pilot) pilotReset(st); kick(); }));
  }
  function pilotListShow(pop) {
    const w = (xtMix() || {}).w || {}, now = (st && st.now) || {};
    pop.querySelectorAll('[data-pp]').forEach((c) => {
      const k = c.dataset.pp, row = c.closest('.vx-pr'), on = pilotOn(k), own = row.querySelector('[data-pown]');
      c.checked = on;
      row.querySelector('[data-pv]').textContent = own && !on && keyLive(own.dataset.pown) ? S[own.dataset.pown] : k in now ? Math.round(now[k]) : k in w ? Math.round(w[k] * 100) + ' %' : '';
      if (own) { own.hidden = on || !keyLive(own.dataset.pown); if (!on) own.value = S[own.dataset.pown]; }
    });
    pop.querySelectorAll('[data-pgroup]').forEach((c) => { c.checked = PILOT_LIST[+c.dataset.pgroup][1].every((r) => pilotOn(r[0])); });
  }
  const pilotSceneText = () => {
    const F = st && st.pilotMem && st.pilotMem.F;
    if (!F) return '';
    const w = (xtMix() || {}).w || {};
    const list = Object.entries(w).filter(([, x]) => x >= 0.05).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([n, x]) => `${n} ${Math.round(x * 100)} %`);
    return 'Сейчас: ' + PILOT.label(F) + (list.length ? ' · ' + list.join(', ') : '');
  };
  let pilotShown = 0;
  function pilotShow(pop) {
    const V = pilotNow(st);
    pilotShown = performance.now();
    pop.querySelector('[data-pilotscene]').textContent = S.pilot ? pilotSceneText() : '';
    if (S.pilot) pilotListShow(pop);
    pop.querySelector('[data-pilotnow]').textContent = !S.pilot ? '' : PILOT_NAMES.map(([k, n]) => `${n} ${(k[0] === 'b' ? signed : String)(Math.round(V[k]))}`)
      .concat(xtAutoOn() ? XT_AUTO.map(([k, n]) => `${n} ${Math.round((st && st.now && st.now[k]) || 0)}`) : []).join(' · ');
  }

  PANELS.main = {
    btn: 'a-vx', index: 12, title: 'Картинка', key: 'E', see: 'main', toggle: toggleMain,
    icon: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'),
    // в «Авто» ручные бегунки спрятаны, и «Сбросить» их не трогает
    get reset() {
      const own = S.pilot ? ['pilotK', 'pilotLook', 'pilotOff'] : ['pilotK', 'auto', 'detail', 'sharp', 'shadows', 'vibr', 'vibrance', 'ml', 'volume', 'tone', 'bgamma', 'bcontrast', 'bsat'];
      return own.concat('dehazeOn', 'dehaze', 'grain', 'scaler');
    },
    lit: () => S.on && !lastError,
    err: () => !!lastError,
    bind: pilotBind,
    build: () => `${headHtml('Картинка', 'on')}
      <div class="vx-body">
        ${seg('pilot', '', [[0, 'Вручную'], [1, 'Авто']])}
        <div data-dep="pilot">
          ${slider('pilotK', 'Сила', { max: 150 })}
          ${seg('pilotLook', '', [[0, 'Чисто'], [1, 'Кино'], [2, 'Дерзко']])}
          <div class="vx-note" data-pilotscene ${seeAttr('pilot')}></div>
          <div class="vx-note" data-pilotnow ${seeAttr('pilot')}></div>
          ${sect('pilot', 'Что крутит «Авто»', `<div class="vx-plist" ${seeAttr('pilot')}${tip('pilotList')}>${pilotListHtml()}</div><button type="button" class="vx-btn2" data-pall>Включить всё</button>`, { open: S.pilotOpen, flag: 'pilotOpen' })}
        </div>
        <div data-manual>
        ${sw('auto', 'Учитывать сцену')}
        ${slider('detail', 'Чёткость')}
        ${slider('sharp', 'Резкость')}
        ${slider('shadows', 'Тени')}
        ${sw('vibr', 'Живые цвета')}
        ${slider('vibrance', 'Сила', { dep: 'vibr' })}
        </div>
        ${sect('main', 'Ещё', `
          <div data-manual>${sw('ml', 'Объём')}${slider('volume', 'Сила', { dep: 'ml' })}</div>
          ${sw('dehazeOn', 'Убирать дымку')}${slider('dehaze', 'Сила', { dep: 'dehazeOn' })}
          <div data-manual>${sw('tone', 'Свет и контраст')}
          ${slider('bgamma', 'Яркость', { dep: 'tone', min: -100 })}
          ${slider('bcontrast', 'Контраст', { dep: 'tone', min: -100 })}
          ${slider('bsat', 'Насыщенность', { dep: 'tone', min: -100 })}</div>
          ${slider('grain', 'Зерно')}
          <div class="vx-s vx-pick" ${seeAttr('scaler')}${tip('scaler')}><span>Увеличение</span><select data-k="scaler">${SCALER_LIST.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>
          <div class="vx-note" data-scnow ${seeAttr('scaler')}></div>`,
          { open: S.more, flag: 'more' })}
      </div>
      ${footHtml()}`,
    sync(pop) {
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
      const bic = pop.querySelector('option[value="1"]');
      bic.hidden = bic.disabled = S.scaler !== 1;
      pop.querySelector('[data-scnow]').textContent = scalerText();
      pop.querySelectorAll('[data-manual]').forEach((el) => { el.hidden = !!S.pilot; });
      pilotShow(pop);
    },
    tick(pop) {
      if (performance.now() - pilotShown >= 990) pilotShow(pop);
      pop.querySelector('[data-scnow]').textContent = scalerText();
      const lines = stateLines();
      if (!S.nums || lastError || !st || !S.on) return setStat(pop, lines || [], lastError);
      const dropped = droppedOf(st) - st.dropped0;
      const out = lines || [];
      if (st.pass) out.push(st.hIdleOn ? 'HDR ждёт источник: показано исходное видео' : 'нейтрально: показано исходное видео, GPU не занят');
      else out.push(`${st.msSrc === 'gpu' ? 'GPU' : '≈'} ${st.ms.toFixed(1)} мс из ${st.fi.toFixed(1)} мс на кадр`, `обработка ${st.pw}×${st.ph} → вывод ${st.outW}×${st.outH}`);
      out.push(`пропуск: ${droppedRecent(st)} за ${DROP_WINDOW / 1000} с, ${dropped} всего`);
      if (S.pf && st.pageFilter && !st.pass) out.push('фильтр страницы перенесён на холст');
      if (S.dehazeOn && st.dh) out.push(`дымка: A = (${st.dh.A.map((x) => x.toFixed(2)).join(', ')}) · t̄ ${st.dh.tmean.toFixed(2)}`);
      if (S.auto && !S.pilot && st.scene) {
        out.push(`сцена: яркость ${Math.round(st.scene.mean * 100)}% · чёрный ${Math.round(st.scene.p1 * 100)}%`);
        out.push(`авто: тени ×${st.A.shadowMul.toFixed(1)} · чёткость ×${st.A.detailMul.toFixed(1)} · чёрная точка ${(st.A.blackPt * 100).toFixed(1)}%`);
      }
      setStat(pop, out, false);
    },
  };

  // эти настройки меняют цену кадра: после правки облегчение начинается заново
  const EASE_KEYS = ['pilot', 'sharpMode', 'ml', 'fineOn', 'fine', 'volume', 'dehazeOn', 'autoEase', 'scaler', 'chroma', 'vibr', 'on', 'hdr', 'split', 'sr', 'srPct1', 'srPct2', 'srPct4', 'srAuto', 'srWhere', 'srBlur', 'aWhen', 'amode', 'aPick', 'asize'];

  const NOTE = { pilot: '«Авто»', on: 'обработка', hdr: 'HDR', split: 'шторка', auto: 'автоподстройка', autoEase: 'облегчение', ml: 'многослойная чёткость', dehazeOn: 'дымка' };

  function set(k, val) {
    if (NOTE[k] && S[k] !== val) easeNote(NOTE[k] + (val ? ': вкл' : ': выкл'));
    put(k, val);
    if (k === 'sr' && st) st.srHide = false;
    if (k === 'aWhen') put('aPick', anOthers());      // выбрали в окне: прежнее решение для этого фильма больше не держим
    if (['aWhen', 'aPick', 'amode', 'asize', 'on'].includes(k)) anChanged();
    if (/^g[A-Z]/.test(k)) { groupSync(); const h = HOST.find(); if (h && ui) mountPanels(h); }
    if (st && EASE_KEYS.includes(k)) resetEase(st);
    if (k === 'hdr' && val) hdrBad = '';         // новая попытка включить extended-холст
    save();
    syncUi();
    if (k === 'on' && val && st && st.dead) { gpuTry = 0; revive(st); }
    if (k === 'pf') syncPageFilter();
    kick();
  }
