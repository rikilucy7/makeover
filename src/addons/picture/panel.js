//! панели в плеере: общая основа (кнопки, строки, сброс) и панель ✦
  // ======================================================================
  // Основа панелей
  // ======================================================================
  const svg = (body) => '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';

  // id -> { btn: имя кнопки, index, title, key: подсказка клавиши, icon, build() -> html, bind(pop), sync(pop), lit(), err(), reset: ключи }
  // порядок совпадает с порядком кнопок в ряду
  const PANELS = {};
  const POP = {};          // построенные панели
  const BTN = {};          // их кнопки (в ряду плеера или пока нигде: узкий плеер)
  let ui = null;           // { player, btn, pop } кнопки ✦: подсказки, Escape
  let openId = null;
  let narrow = false;      // кнопки групп не помещаются в ряд: открываются из ✦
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
    pop.innerHTML = (id === 'main' ? '' : `<button type="button" class="vx-reset vx-back" data-open="main" hidden>‹ Картинка</button>`) + p.build();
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
    pop.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-open]');
      if (b) openPanel(b.dataset.open);
    }, true);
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
    const back = pop.querySelector('.vx-back');
    if (back) back.hidden = !narrow;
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
  function dropPanel(h, id) {
    if (openId === id) openId = null;
    if (BTN[id]) { BTN[id].remove(); delete BTN[id]; if (h) HOST.dropButton(h, PANELS[id].btn); }
    if (POP[id]) { POP[id].remove(); delete POP[id]; }
  }
  function dropPanels(h) {
    for (const id in PANELS) dropPanel(h, id);
    ui = null; openId = null;
  }

  // хватает ли ряда управления на кнопки всех включённых групп. Считается без самих кнопок групп, поэтому туда-обратно не прыгает
  function fitRow(h, n) {
    if (!h.up || !n) return true;
    const tpl = h.up.art && h.up.art.template;
    if (!tpl || !tpl.$controlsLeft || !tpl.$controlsRight) return !narrow;
    const row = tpl.$controlsLeft.parentElement;
    if (!row.clientWidth) return !narrow;
    const skip = new Set(Object.keys(PANELS).filter((id) => id !== 'main').map((id) => 'art-control-' + PANELS[id].btn));
    skip.add('art-control-timeleft');
    let sum = 0, one = 0;
    for (const box of [tpl.$controlsLeft, tpl.$controlsRight]) {
      for (const c of box.children) {
        if ([...c.classList].some((x) => skip.has(x))) continue;
        sum += c.offsetWidth;
        if (box === tpl.$controlsRight && c.offsetWidth && (!one || c.classList.contains('art-control-' + PANELS.main.btn))) one = c.offsetWidth;
      }
    }
    return sum + n * (one || 44) + 8 <= row.clientWidth;
  }

  let sizeSeen = null, sizeFrame = 0;
  function watchSize(root) {
    if (typeof ResizeObserver !== 'function' || (sizeSeen && sizeSeen.root === root)) return;
    if (sizeSeen) sizeSeen.ro.disconnect();
    const ro = new ResizeObserver(() => { cancelAnimationFrame(sizeFrame); sizeFrame = requestAnimationFrame(() => { const h = HOST.find(); if (h && ui) mountPanels(h); }); });
    ro.observe(root);
    sizeSeen = { root, ro };
  }
  function unwatchSize() { cancelAnimationFrame(sizeFrame); if (sizeSeen) sizeSeen.ro.disconnect(); sizeSeen = null; }

  // раз в секунду, при смене группы и размера: кнопки и панели по включённым группам
  function mountPanels(h) {
    frcExpose();
    const player = h.root;
    if (ui && (ui.player !== player || !ui.btn.isConnected || !player.contains(ui.pop))) dropPanels(h);
    if (!ui) {
      const btn = newButton(h, 'main');
      if (!HOST.addButton(h, btn, PANELS.main.btn, PANELS.main.index)) return;
      BTN.main = btn;
      POP.main = buildPanel('main');
      if (h.up) HOST.isolate(POP.main);
      player.appendChild(POP.main);
      ui = { player, btn, pop: POP.main };
      watchSize(player);
    }
    let changed = false;
    const ids = Object.keys(PANELS).filter((id) => id !== 'main');
    for (const id of ids) {
      const on = groupOn(id);
      if (on && !POP[id]) {
        BTN[id] = newButton(h, id);
        POP[id] = buildPanel(id);
        if (h.up) HOST.isolate(POP[id]);
        player.appendChild(POP[id]);
        if (PANELS[id].mounted) PANELS[id].mounted(POP[id]);
        changed = true;
      } else if (!on && POP[id]) { dropPanel(h, id); changed = true; }
    }
    const live = ids.filter((id) => POP[id]);
    const fit = fitRow(h, live.length);
    for (const id of live) {
      const btn = BTN[id];
      if (fit && !btn.isConnected) { HOST.addButton(h, btn, PANELS[id].btn, PANELS[id].index); changed = true; }
      else if (!fit && btn.isConnected) { HOST.dropButton(h, PANELS[id].btn); btn.remove(); changed = true; }
    }
    if (narrow !== !fit) { narrow = !fit; changed = true; }
    if (changed) {
      const nav = POP.main.querySelector('[data-nav]');
      nav.hidden = !(narrow && live.length);
      nav.innerHTML = narrow ? live.map((id) => `<button type="button" class="vx-navb" data-open="${id}" title="${esc(PANELS[id].title)}" aria-label="${esc(PANELS[id].title)}">${typeof PANELS[id].icon === 'function' ? '' : PANELS[id].icon}</button>`).join('') : '';
      nav.querySelectorAll('[data-open]').forEach((b) => { const icon = PANELS[b.dataset.open].icon; if (typeof icon === 'function') b.append(icon()); });
      syncUi();
    }
  }

  // ======================================================================
  // ✦ Картинка
  // ======================================================================
  // Значок «sparkles» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
  // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
  const ICON = svg('<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>');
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
    btn: 'a-vx', index: 12, title: 'Картинка', key: 'E', icon: ICON, see: 'main',
    // в «Авто» ручные бегунки спрятаны, и «Сбросить» их не трогает
    get reset() {
      const own = S.pilot ? ['pilotK', 'pilotLook', 'pilotOff'] : ['pilotK', 'auto', 'detail', 'sharp', 'shadows', 'vibr', 'vibrance', 'ml', 'volume', 'tone', 'bgamma', 'bcontrast', 'bsat'];
      return own.concat('dehazeOn', 'dehaze', 'grain', 'scaler');
    },
    lit: () => S.on && !lastError,
    err: () => !!lastError,
    bind: pilotBind,
    build: () => `${headHtml('Картинка', 'on')}
      <div class="vx-nav" data-nav hidden></div>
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
  const EASE_KEYS = ['pilot', 'sharpMode', 'ml', 'fineOn', 'fine', 'volume', 'dehazeOn', 'autoEase', 'scaler', 'chroma', 'vibr', 'on', 'hdr', 'split', 'sr', 'srPct1', 'srPct2', 'srPct4', 'srAuto', 'srWhere', 'srBlur', 'amode', 'asize'];

  const NOTE = { pilot: '«Авто»', on: 'обработка', hdr: 'HDR', split: 'шторка', auto: 'автоподстройка', autoEase: 'облегчение', ml: 'многослойная чёткость', dehazeOn: 'дымка' };

  function set(k, val) {
    if (NOTE[k] && S[k] !== val) easeNote(NOTE[k] + (val ? ': вкл' : ': выкл'));
    put(k, val);
    if (k === 'sr' && st) st.srHide = false;
    if (k === 'amode' || k === 'asize' || k === 'on') anChanged();
    if (/^g[A-Z]/.test(k)) { groupSync(); const h = HOST.find(); if (h && ui) mountPanels(h); }
    if (st && EASE_KEYS.includes(k)) resetEase(st);
    if (k === 'hdr' && val) hdrBad = '';         // новая попытка включить extended-холст
    save();
    syncUi();
    if (k === 'on' && val && st && st.dead) { gpuTry = 0; revive(st); }
    if (k === 'pf') syncPageFilter();
    kick();
  }
