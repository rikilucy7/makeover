// ==UserScript==
// @name         Kinopub Range Sliders
// @namespace    rikilucy7
// @version      1.8
// @description  Двойные бегунки + скрытие ненужных фильтров + компактная раскладка + быстрый выбор при наведении
// @grant        GM_addStyle
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const ACCENT = 'var(--kp-accent)';
  const THUMB = 18; // px — диаметр ползунка

  // свои границы бегунков вместо сайтовых (null — как на сайте)
  const LIMITS = {
    years:     { min: 1980, max: null },
    kinopoisk: { min: null, max: null },
    imdb:      { min: null, max: null },
  };

  // фильтры, которые прячем (id их <select>). Убери строку — фильтр вернётся
  const HIDE_FILTERS = [
    'f-subtitle',     // Субтитры
    'f-age',          // Возраст
    'f-lang',         // Язык
    'f-voiceType',    // Перевод
    'f-voiceAuthor',  // Озвучка
  ];

  // быстрый выбор при наведении: id селекта → какие варианты показать
  // (null — все варианты; первым всегда идёт «Любой» как сброс)
  const QUICK = {
    'f-genre':   ['Комедия', 'Боевик', 'Триллер', 'Драма', 'Ужасы', 'Детектив', 'Аниме'],
    'f-country': ['США', 'Корея Южная', 'Таиланд', 'Китай', 'Филиппины', 'Индонезия', 'Ирландия', 'Гонконг', 'Канада'],
    'f-order':   null,
    'f-period':  null,
  };
  const QP_OPEN_DELAY = 120;   // мс — чтобы не открывалось, когда просто ведёшь мышь мимо
  const QP_CLOSE_DELAY = 200;  // мс — чтобы успеть довести курсор до панели

  // ======================================================================
  // Стили
  // ======================================================================
  GM_addStyle(`
    ${HIDE_FILTERS.map(id => `.kp-cell:has(#${id})`).join(', ')} { display: none !important; }

    /* --- компактная раскладка: правая колонка с галочками больше не нужна --- */
    .kp-filters-side { display: none !important; }
    .kp-filters-layout { display: block !important; }
    .kp-filters-fields { display: flex; flex-direction: column; width: 100%; }   /* зазор между карточками даёт сам сайт (16px) */
    html .kp-cell .form-select { padding-left: 0; }   /* значение под своей подписью */

    @media (min-width: 992px) {
      /* верх: 4 селекта в одну строку */
      .kp-filters-fields > .kp-list-card:first-child .kp-cell {
        flex: 1 1 0 !important; max-width: none !important; width: auto !important;
      }
      .kp-filters-fields > .kp-list-card:first-child .row { flex-wrap: nowrap; }

      /* низ: 3 бегунка + кнопки в одну строку */
      .kp-filters-fields > .kp-list-card.tr-sliders .row { flex-wrap: nowrap; align-items: stretch; }
      .kp-filters-fields > .kp-list-card.tr-sliders .kp-cell:not(.tr-actions) {
        flex: 1 1 0 !important; max-width: none !important; width: auto !important;
      }
    }

    /* кнопки — в одну строку, одной высоты, по центру строки бегунков */
    .kp-cell.tr-actions {
      flex: 0 0 auto !important; width: auto !important; max-width: none !important;
      display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important;
      align-items: center !important; gap: var(--rk-s-8); padding-top: 0 !important; padding-bottom: 0 !important;
    }
    .tr-actions .btn {
      display: inline-flex !important; align-items: center; justify-content: center; gap: var(--rk-s-6);
      width: auto !important; height: 40px; margin: 0 !important;
      padding: 0 16px !important; white-space: nowrap; line-height: 1;
    }
    .tr-actions .tr-lucky, .tr-actions .tr-reset { width: 40px !important; padding: 0 !important; }
    .tr-actions .btn .bi { margin: 0 !important; }
    .tr-actions .tr-lucky .bi, .tr-actions .tr-reset .bi { font-size: 1.1em; }
    .tr-actions .tr-reset.is-clean { opacity: .4; }

    .tr-wrap { position: relative; height: 26px; margin-top: 10px; user-select: none; }
    .tr-track, .tr-fill {
      position: absolute; top: 50%; height: 4px; margin-top: -2px;
      border-radius: var(--rk-r-full); pointer-events: none;
    }
    .tr-track { left: 0; right: 0; background: rgba(127, 127, 127, .25); }
    .tr-fill  { background: ${ACCENT}; }

    .tr-wrap input[type=range] {
      position: absolute; inset: 0; width: 100%; height: 100%;
      margin: 0; padding: 0; background: transparent; outline: none;
      pointer-events: none; -webkit-appearance: none; appearance: none;
    }
    .tr-wrap input[type=range]::-webkit-slider-runnable-track { background: transparent; height: 100%; }
    .tr-wrap input[type=range]::-moz-range-track { background: transparent; }

    .tr-wrap input[type=range]::-webkit-slider-thumb {
      -webkit-appearance: none; pointer-events: auto;
      width: ${THUMB}px; height: ${THUMB}px; margin-top: ${(26 - THUMB) / 2}px;
      border-radius: 50%; background: ${ACCENT}; border: 0;
      box-shadow: var(--rk-shadow-1); cursor: grab;
    }
    .tr-wrap input[type=range]::-moz-range-thumb {
      pointer-events: auto;
      width: ${THUMB - 6}px; height: ${THUMB - 6}px;
      border-radius: 50%; background: ${ACCENT}; border: 0;
      box-shadow: var(--rk-shadow-1); cursor: grab;
    }
    .tr-wrap input[type=range]:active::-webkit-slider-thumb { cursor: grabbing; transform: scale(1.1); }

    /* --- быстрый выбор: панель с «веером» вариантов --- */
    .qp {
      position: fixed; z-index: 2000;
      display: flex; flex-wrap: wrap; gap: var(--rk-s-6); padding: 10px;
      background: var(--bs-body-bg, #1b1e27); color: var(--bs-body-color, #e6e6e6);
      border: 1px solid rgba(127, 127, 127, .25); border-radius: var(--rk-r-md);
      box-shadow: var(--rk-shadow-3);
      opacity: 0; pointer-events: none; transform: translateY(-4px);
      transition: opacity var(--rk-t-fast) ease, transform var(--rk-t-fast) ease;
    }
    .qp.open { opacity: 1; pointer-events: auto; transform: none; }

    .qp-chip {
      border: 1px solid rgba(127, 127, 127, .3); background: rgba(127, 127, 127, .12);
      color: inherit; border-radius: var(--rk-r-full); padding: 7px 13px;
      font: 500 13px/1 system-ui, -apple-system, sans-serif; white-space: nowrap; cursor: pointer;
      opacity: 0; transform: translate(-8px, -10px) rotate(-14deg) scale(.85); transform-origin: 0 50%;
      transition: transform var(--rk-t-base) cubic-bezier(.2, .9, .3, 1.35), opacity var(--rk-t-base) ease,
                  background .15s, border-color .15s;
    }
    .qp.open .qp-chip { opacity: 1; transform: none; transition-delay: calc(var(--i) * 10ms), calc(var(--i) * 10ms), 0s, 0s; }
    .qp-chip:hover { background: rgba(127, 127, 127, .26); }
    .qp-chip.is-on { background: ${ACCENT}; border-color: ${ACCENT}; color: var(--kp-on-accent); }
    .qp-chip.is-reset { border-style: dashed; background: transparent; }
    .qp-chip.is-reset.is-on { border-style: solid; background: ${ACCENT}; color: var(--kp-on-accent); }

    .kp-cell-hint.tr-hint { cursor: pointer; transition: color var(--rk-t-fast); }
    .kp-cell-hint.tr-active { color: ${ACCENT}; font-weight: var(--rk-fw-medium); }
  `);

  // ======================================================================
  // Утилиты
  // ======================================================================
  const decimals = (step) => (String(step).split('.')[1] || '').length;

  function setVal(el, v) {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ======================================================================
  // Бегунок для одного фильтра
  // ======================================================================
  function build(cell) {
    const out = cell.querySelector('input[data-kp-role="out"]');
    if (!out || cell.dataset.rikilucy7Range) return;

    const pair = out.dataset.kpPair;
    const from = cell.querySelector(`input[data-kp-pair="${pair}"][data-kp-role="from"]`);
    const to = cell.querySelector(`input[data-kp-pair="${pair}"][data-kp-role="to"]`);
    const row = cell.querySelector('.kp-range-row');
    if (!from || !to || !row) return;
    cell.dataset.rikilucy7Range = '1';

    const lim = LIMITS[pair] || {};
    const min = lim.min ?? +from.min;
    const max = lim.max ?? +from.max;
    const step = +from.step || 1;
    const dec = decimals(step);
    const fmt = (v) => String(Number((+v).toFixed(dec)));

    // начальные значения: из полей → из скрытого поля «a;b» → весь диапазон
    const [oa, ob] = (out.value || '').split(';');
    const startA = from.value !== '' ? +from.value : (oa !== undefined && oa !== '' ? +oa : min);
    const startB = to.value !== '' ? +to.value : (ob !== undefined && ob !== '' ? +ob : max);
    const clamp = (v) => Math.min(max, Math.max(min, v));
    // всё, что ниже нашей границы (напр. «до 1912» из старого фильтра), для бегунка бессмысленно
    let initA = isFinite(startA) ? clamp(startA) : min;
    let initB = isFinite(startB) && startB >= min ? clamp(startB) : max;
    if (initA > initB) { initA = min; initB = max; }

    // --- разметка ---
    const wrap = document.createElement('div');
    wrap.className = 'tr-wrap';

    const track = document.createElement('div');
    track.className = 'tr-track';
    const fill = document.createElement('div');
    fill.className = 'tr-fill';

    const mkRange = (v) => {
      const r = document.createElement('input');
      r.type = 'range';
      r.min = min; r.max = max; r.step = step; r.value = v;
      r.tabIndex = -1;
      return r;
    };
    const rA = mkRange(initA);
    const rB = mkRange(initB);

    wrap.append(track, fill, rA, rB);
    row.style.display = 'none';
    row.after(wrap);

    let hint = cell.querySelector('.kp-cell-hint');
    if (!hint) {
      hint = document.createElement('span');
      hint.className = 'kp-cell-hint';
      cell.querySelector('.form-label')?.after(hint);
    }
    hint.classList.add('tr-hint');
    hint.removeAttribute('title');

    // --- отрисовка ---
    function draw(src) {
      let a = +rA.value, b = +rB.value;
      if (a > b) {                      // ползунки не перескакивают друг через друга
        if (src === rA) { a = b; rA.value = a; }
        else { b = a; rB.value = b; }
      }

      // центр ползунка: THUMB/2 + p·(ширина − THUMB)
      const pa = (a - min) / (max - min);
      const pb = (b - min) / (max - min);
      const half = THUMB / 2;
      fill.style.left = `calc(${pa * 100}% + ${half - pa * THUMB}px)`;
      fill.style.width = `calc(${(pb - pa) * 100}% - ${(pb - pa) * THUMB}px)`;

      // если левый упёрся в правый край — он сверху, иначе его не вытащить
      rA.style.zIndex = pa > 0.95 ? 5 : 3;
      rB.style.zIndex = 4;

      const full = a <= min && b >= max;
      hint.textContent = `${fmt(a)} — ${fmt(b)}`;
      hint.classList.toggle('tr-active', !full);
      return { a, b, full };
    }

    // --- запись в поля сайта ---
    function commit() {
      const { a, b, full } = draw();
      setVal(from, a > min ? fmt(a) : '');
      setVal(to, b < max ? fmt(b) : '');
      // если сайт сам не собрал скрытое поле — собираем в его формате «a;b»
      if (full) out.value = '';
      else if (!out.value) out.value = `${fmt(a)};${fmt(b)}`;
    }

    rA.addEventListener('input', () => draw(rA));
    rB.addEventListener('input', () => draw(rB));
    rA.addEventListener('change', commit);  // в поля пишем только при отпускании —
    rB.addEventListener('change', commit);  // на случай если сайт сабмитит по change

    wrap.addEventListener('dblclick', () => {
      rA.value = min; rB.value = max;
      commit();
    });

    // клик по цифрам — показать/спрятать поля для ручного ввода
    hint.addEventListener('click', () => {
      row.style.display = row.style.display === 'none' ? '' : 'none';
    });

    // ручной ввод → бегунок
    const fromFields = () => {
      rA.value = from.value !== '' ? from.value : min;
      rB.value = to.value !== '' ? to.value : max;
      draw();
    };
    from.addEventListener('input', fromFields);
    to.addEventListener('input', fromFields);

    draw();

    // сайт подсунул значение вне нашего диапазона (напр. «1912;1933») —
    // сразу перезаписываем, иначе оно невидимо уйдёт в поиск
    if (initA !== startA || initB !== startB) {
      out.value = '';
      commit();
    }
  }

  // ======================================================================
  // Раскладка: убираем галочки, кнопки переносим к бегункам
  // ======================================================================
  function tidyLayout() {
    const root = document.querySelector('.kp-filters');
    if (!root || root.dataset.rikilucy7Layout) return;

    const side = root.querySelector('.kp-filters-side');
    const actions = root.querySelector('.kp-filters-actions');
    const slidersCard = root.querySelector('.kp-list-card:has(input[data-kp-role="out"])');
    const row = slidersCard && slidersCard.querySelector('.row');
    if (!side || !actions || !row) return;
    root.dataset.rikilucy7Layout = '1';

    // галочки прячем — и снимаем, чтобы невидимо не фильтровали
    side.querySelectorAll('input[type=checkbox]:checked').forEach(cb => {
      cb.checked = false;
      cb.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // кнопки: «Найти» + кубик без текста
    const [go, lucky] = actions.querySelectorAll('button');
    if (go) {
      [...go.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });
      go.append('Найти');
    }
    if (lucky) {
      [...lucky.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });
      lucky.classList.add('tr-lucky');
      lucky.setAttribute('aria-label', 'Мне повезёт');
    }

    // сброс: открываем ту же страницу без параметров
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'btn btn-secondary tr-reset';
    reset.setAttribute('aria-label', 'Сбросить фильтры');
    const ri = document.createElement('i');
    ri.className = 'bi bi-x-lg';
    reset.appendChild(ri);
    if (!location.search) reset.classList.add('is-clean'); // фильтров нет — кнопка приглушена
    reset.addEventListener('click', () => { location.href = location.pathname; });

    // чтобы Chrome не возвращал старые значения полей при F5
    const form = root.closest('form');
    if (form) form.setAttribute('autocomplete', 'off');

    const cell = document.createElement('div');
    cell.className = 'kp-cell tr-actions';
    if (go) cell.appendChild(go);
    if (lucky) cell.appendChild(lucky);
    cell.appendChild(reset);
    row.appendChild(cell);
    slidersCard.classList.add('tr-sliders');
  }

  // ======================================================================
  // Быстрый выбор при наведении
  // ======================================================================
  const canHover = window.matchMedia('(hover: hover)').matches;

  function quickPick() {
    if (!canHover) return;
    for (const [id, names] of Object.entries(QUICK)) {
      const sel = document.getElementById(id);
      if (!sel || sel.dataset.rikilucy7Quick) continue;
      const cell = sel.closest('.kp-cell') || sel.parentElement;
      sel.dataset.rikilucy7Quick = '1';

      // варианты: «Любой» + нужные по названию (или все)
      const opts = [...sel.options];
      const picked = names
        ? [opts[0], ...names.map(n => opts.find(o => o.text.trim().toLowerCase() === n.toLowerCase())).filter(Boolean)]
        : opts;

      const qp = document.createElement('div');
      qp.className = 'qp';
      const chips = picked.map((o, i) => {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'qp-chip' + (names && i === 0 ? ' is-reset' : '');
        c.style.setProperty('--i', i);
        c.textContent = o.text.trim();
        c.addEventListener('click', () => {
          sel.value = o.value;
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          mark();
          close();
        });
        qp.appendChild(c);
        return [c, o];
      });
      document.body.appendChild(qp);

      const mark = () => chips.forEach(([c, o]) => c.classList.toggle('is-on', o.value === sel.value));

      let openT = null, closeT = null;
      const open = () => {
        if (cell.offsetParent === null) return;          // фильтр спрятан
        const r = sel.getBoundingClientRect();
        qp.style.maxWidth = Math.max(r.width, 340) + 'px';
        qp.style.top = (r.bottom + 6) + 'px';
        qp.style.left = '0px';
        mark();
        const w = Math.min(qp.offsetWidth, window.innerWidth - 16);
        qp.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
        qp.classList.add('open');
      };
      const close = () => { clearTimeout(openT); qp.classList.remove('open'); };
      const planOpen = () => { clearTimeout(closeT); openT = setTimeout(open, QP_OPEN_DELAY); };
      const planClose = () => { clearTimeout(openT); closeT = setTimeout(close, QP_CLOSE_DELAY); };

      cell.addEventListener('mouseenter', planOpen);
      cell.addEventListener('mouseleave', planClose);
      qp.addEventListener('mouseenter', () => clearTimeout(closeT));
      qp.addEventListener('mouseleave', planClose);
      sel.addEventListener('mousedown', close);          // кликнул по селекту — пусть будет обычный список
      sel.addEventListener('change', mark);
      window.addEventListener('scroll', close, { passive: true });
    }
  }

  // ======================================================================
  // Поиск фильтров (и при динамической подгрузке)
  // ======================================================================
  // спрятанные фильтры сбрасываем на «Любой», чтобы невидимо ничего не фильтровали
  function resetHidden() {
    for (const id of HIDE_FILTERS) {
      const sel = document.getElementById(id);
      if (!sel || sel.dataset.rikilucy7Hidden) continue;
      sel.dataset.rikilucy7Hidden = '1';
      if (sel.selectedIndex > 0) {
        sel.selectedIndex = 0;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  const scan = () => {
    resetHidden();
    tidyLayout();
    quickPick();
    document.querySelectorAll('.kp-cell').forEach(cell => {
      if (cell.querySelector('input[data-kp-role="out"]')) build(cell);
    });
  };

  scan();
  let t = null;
  // плеер меняет свою разметку весь фильм, фильтрам это не нужно
  const inPlayer = (r) => {
    const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    return !!(el && el.closest('.up-root, .kp-player'));
  };
  new MutationObserver((records) => {
    if (records.every(inPlayer)) return;
    clearTimeout(t);
    t = setTimeout(scan, 150);
  }).observe(document.body, { childList: true, subtree: true });
})();