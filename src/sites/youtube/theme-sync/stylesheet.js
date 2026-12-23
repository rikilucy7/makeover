//! главная таблица стилей YouTube: взять обе темы, сравнить, перевести живую на месте
  // ---------------------------------------------------------------- CSS нужной темы: правка живой таблицы
  const SS_RE = /\/_\/ss\/k=([^/]+)\/am=[^/]+/;      // адрес главной таблицы стилей YouTube; k = версия сборки
  const MAP_KEY = 'cssmap2';
  const MAP_MAX = 4;      // сколько сборок помнить
  const MAX_ENTRIES = 400, MAX_PROPS = 2000; // в норме ~10 правил и ~120 свойств
  const RETRY_MS = 60000; // после неудачи перевода таблицы не чаще раза в минуту
  let cssMap = { last: '', byK: {} };
  try {
    const m = JSON.parse(GM_getValue(MAP_KEY, 'null'));
    if (m && m.byK) cssMap = m;
  } catch (e) { /* пустой кэш */ }
  const building = new Map();       // k -> Promise записи (или null)
  const failedAt = new Map();       // k -> время неудачи
  const rebuilt = new Set();        // k, для которых кэш уже пересобирали в этой сессии
  let cssNative = null;             // тема живой таблицы, когда известна
  const sheetState = new WeakMap(); // link -> {sheet, idx, native, journal, applied}: что мы знаем о живой таблице и что в ней изменили
  let appliedNow = null;            // тема, в которую мы перевели главную таблицу (null — таблица как отдал YouTube)
  let optimistic = false;           // есть кэш для последней сборки: таблица будет переведена до первой отрисовки
  let cssFailed = false;            // таблицу текущей сборки перевести не удалось

  const kOf = (href) => { const m = SS_RE.exec(href || ''); return m ? m[1] : ''; };
  const ssLinks = () => [...document.querySelectorAll('link[rel="stylesheet"]')].filter((l) => SS_RE.test(l.href));
  const mainLink = () => ssLinks()[0] || null;

  function saveMap() {
    const keys = Object.keys(cssMap.byK);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAP_MAX))) delete cssMap.byK[k];
    try { GM_setValue(MAP_KEY, JSON.stringify(cssMap)); } catch (e) { /* ignore */ }
  }

  // Какую тему выбрал сервер, и адрес главной таблицы из HTML `/?theme=…`. Таблица лежит в <head>,
  // читаем поток только до неё и обрываем загрузку. Тема определяется по атрибуту dark у <html>
  // в ответе, а не по параметру запроса (сервер может проигнорировать параметр).
  async function findVariant(param, creds, k) {
    const ac = new AbortController();
    try {
      const r = await fetch('/?theme=' + param, { signal: ac.signal, cache: 'no-store', credentials: creds ? 'same-origin' : 'omit', headers: { Accept: 'text/html' } });
      if (!r.ok || !r.body) return null;
      const rd = r.body.getReader();
      const dec = new TextDecoder();
      let buf = '', dark = null;
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        if (dark === null) {
          const m = /<html\b[^>]*>/i.exec(buf);
          if (m) dark = /\sdark(?=[\s=>])/.test(m[0]);
        }
        if (dark !== null) {
          const re = /<link\b[^>]*>/gi;
          let m;
          while ((m = re.exec(buf))) {
            if (!/\brel="stylesheet"/.test(m[0])) continue;
            const h = /\bhref="([^"]*)"/.exec(m[0]);
            if (!h) continue;
            const href = new URL(h[1].replace(/&amp;/g, '&'), location.href).href;
            if (kOf(href) === k) { ac.abort(); return { href, dark }; }
          }
        }
        if (buf.length > 4e6) break;
      }
    } catch (e) { /* сеть/согласие на cookies/обрыв: таблицу не переведём */ }
    ac.abort();
    return null;
  }

  // Заголовок группирующего правила (@media и т. п.) для ключа правила; null — не поддерживаем.
  function ctxHeader(r) {
    const n = r.constructor && r.constructor.name;
    if (n === 'CSSMediaRule') return '@media ' + r.conditionText;
    if (n === 'CSSSupportsRule') return '@supports ' + r.conditionText;
    if (n === 'CSSLayerBlockRule') return '@layer ' + r.name;
    if (n === 'CSSContainerRule') return '@container ' + r.conditionText;
    return null;
  }
  const keyOf = (ctx, sel) => ctx.join('\u0001') + '\u0002' + sel;
  const decl = (st, n) => st.getPropertyValue(n) + (st.getPropertyPriority(n) ? ' !important' : '');

  // Обход правил-стилей с контекстом; fn(rule, ctx).
  function walk(rules, ctx, fn) {
    for (const r of rules) {
      if (r.selectorText != null) { fn(r, ctx); continue; }
      if (r.cssRules && r.cssRules.length) {
        const h = ctxHeader(r);
        if (h) walk(r.cssRules, ctx.concat(h), fn);
      }
    }
  }

  // Различия двух таблиц по селектору и свойству: [{c: контекст, s: селектор, p: [[свойство, тёмное, светлое]]}].
  function diffSheets(dSheet, lSheet) {
    const flat = (sheet) => { const m = new Map(); walk(sheet.cssRules, [], (r, ctx) => { const k = keyOf(ctx, r.selectorText); let a = m.get(k); if (!a) m.set(k, a = { ctx, sel: r.selectorText, rules: [] }); a.rules.push(r); }); return m; };
    const D = flat(dSheet), L = flat(lSheet);
    const out = [];
    let props = 0, skipped = 0;
    for (const [k, da] of D) {
      const la = L.get(k);
      if (!la) continue;
      if (da.rules.length !== la.rules.length) skipped++;
      const n = Math.min(da.rules.length, la.rules.length);
      for (let i = 0; i < n; i++) {
        const sd = da.rules[i].style, sl = la.rules[i].style;
        if (sd.cssText === sl.cssText) continue;
        const names = new Set();
        for (let j = 0; j < sd.length; j++) names.add(sd[j]);
        for (let j = 0; j < sl.length; j++) names.add(sl[j]);
        const p = [];
        for (const nm of names) {
          const a = sd.getPropertyValue(nm) === '' ? null : decl(sd, nm);
          const b = sl.getPropertyValue(nm) === '' ? null : decl(sl, nm);
          if (a !== b) p.push([nm, a, b]);
        }
        if (p.length) { out.push({ c: da.ctx, s: da.sel, i, p }); props += p.length; }
      }
    }
    log('diff', out.length, 'правил', props, 'свойств, пропущено по числу правил:', skipped);
    return out.length && out.length <= MAX_ENTRIES && props <= MAX_PROPS ? out : null;
  }

  // Правила живой таблицы, у которых есть записи из списка отличий: ключ -> [правила].
  function indexLive(sheet, entries) {
    const keys = new Set(entries.map((e) => keyOf(e.c, e.s)));
    const idx = new Map();
    walk(sheet.cssRules, [], (r, ctx) => {
      const k = keyOf(ctx, r.selectorText);
      if (!keys.has(k)) return;
      let a = idx.get(k); if (!a) idx.set(k, a = []);
      a.push(r);
    });
    return idx;
  }
  const curVal = (st, nm) => (st.getPropertyValue(nm) === '' ? null : decl(st, nm));
  // Сколько свойств записи совпало с тёмным/светлым значением в правиле.
  function score(rule, e) {
    let d = 0, l = 0;
    for (const [nm, a, b] of e.p) {
      const v = curVal(rule.style, nm);
      if (v === null) continue;
      if (v === a) d++; else if (v === b) l++;
    }
    return [d, l];
  }
  // Правило живой таблицы, соответствующее записи: то, где больше всего совпадений со стороной side ('dark'|'light'),
  // если совпадений нет вовсе: по номеру вхождения.
  function pickRule(rules, e, side) {
    if (!rules || !rules.length) return null;
    let best = null, bs = 0;
    for (const r of rules) { const sc = score(r, e)[side === 'dark' ? 0 : 1]; if (sc > bs) { bs = sc; best = r; } }
    return best || rules[e.i] || null;
  }

  // Тема живой (нетронутой нами) таблицы по содержимому: какие из значений (тёмное/светлое) в ней стоят.
  function voteNative(idx, entries) {
    let vd = 0, vl = 0, total = 0;
    for (const e of entries) {
      total += e.p.length;
      const rules = idx.get(keyOf(e.c, e.s));
      if (!rules) continue;
      let best = [0, 0];
      for (const r of rules) { const sc = score(r, e); if (sc[0] + sc[1] > best[0] + best[1]) best = sc; }
      vd += best[0]; vl += best[1];
    }
    const m = vd + vl;
    log('голосование', 'тёмных', vd, 'светлых', vl, 'из', total);
    if (m < Math.max(3, total * 0.3)) return null;           // слишком мало совпадений: таблица не та
    if (vd >= m * 0.85) return 'dark';
    if (vl >= m * 0.85) return 'light';
    return null;
  }

  // Собирает список отличий светлой и тёмной таблиц для сборки k (сеть).
  function build(k) {
    if (building.has(k)) return building.get(k);
    const p = (async () => {
      let [a, b] = await Promise.all([findVariant('dark', true, k), findVariant('light', true, k)]);
      // Параметр `?theme=light` сервер игнорирует, если в аккаунте/cookie PREF выбрана тёмная: тогда нужную тему берём анонимным запросом.
      const have = (v, dark) => v && v.dark === dark;
      let D = have(a, true) ? a : have(b, true) ? b : null;
      let L = have(a, false) ? a : have(b, false) ? b : null;
      if (!L) { const v = await findVariant('light', false, k); if (have(v, false)) L = v; }
      if (!D) { const v = await findVariant('dark', false, k); if (have(v, true)) D = v; }
      log('варианты', D && D.href, L && L.href);
      if (!D || !L) return null;
      const [td, tl] = await Promise.all([D.href, L.href].map(async (h) => { const r = await fetch(h, { credentials: 'omit' }); if (!r.ok) throw new Error('css ' + r.status); return r.text(); }));
      const sd = new CSSStyleSheet(), sl = new CSSStyleSheet();
      sd.replaceSync(td); sl.replaceSync(tl);
      return diffSheets(sd, sl);
    })().catch((e) => { log('сборка не удалась', e); return null; }).finally(() => building.delete(k));
    building.set(k, p);
    return p;
  }

  const splitImp = (v) => (/\s*!important\s*$/.test(v) ? [v.replace(/\s*!important\s*$/, ''), 'important'] : [v, '']);

  // Возвращает таблицу к тому виду, в котором её отдал YouTube (по журналу наших правок).
  function revert(st) {
    for (let i = st.journal.length - 1; i >= 0; i--) {
      const [style, nm, v, pr] = st.journal[i];
      try { if (v === '') style.removeProperty(nm); else style.setProperty(nm, v, pr); } catch (e) { /* правило исчезло */ }
    }
    st.journal = [];
    st.applied = null;
  }

  // Переводит живую таблицу в тему theme, всегда от нетронутого состояния: сначала откат, потом правки.
  // Правим значения в самих правилах YouTube, а не накладываем слой сверху: в «целевой» таблице у свойства может не быть
  // значения в этом правиле (оно задано в соседнем, [dark]/[light]); слой такое «снять» не умеет (проверено: у плашек
  // длительности пропадал цвет текста), правка умеет.
  function applyTheme(st, entries, theme) {
    if ((st.applied || st.native) === theme) return true; // уже в нужной теме
    revert(st);
    if (theme === st.native) return true;
    const from = st.native;
    let done = 0;
    for (const e of entries) {
      const rule = pickRule(st.idx.get(keyOf(e.c, e.s)), e, from);
      if (!rule) continue;
      done++;
      const style = rule.style;
      for (const [nm, a, b] of e.p) {
        const tv = theme === 'dark' ? a : b;
        const curV = style.getPropertyValue(nm), curP = style.getPropertyPriority(nm);
        try {
          if (tv == null) {
            if (curV !== '') { st.journal.push([style, nm, curV, curP]); style.removeProperty(nm); }
          } else {
            const [v, pr] = splitImp(tv);
            if (curV !== v || curP !== pr) { st.journal.push([style, nm, curV, curP]); style.setProperty(nm, v, pr); }
          }
        } catch (err) { /* свойство не принято: пропускаем */ }
      }
    }
    st.applied = theme;
    log('применена тема', theme, 'записей', done, 'из', entries.length, 'правок', st.journal.length);
    return done >= entries.length * 0.8;
  }

  const nativeGuess = () => cssNative || themeName(initialDark);

  // Какую тему показываем сейчас: нужную системой, только если CSS это позволяет.
  function shownTheme() {
    const want = themeName(wantDark());
    const nat = nativeGuess();
    if (want === nat) return want;
    if (appliedNow === want) return want;
    if (optimistic && !cssFailed) return want;
    return nat; // таблица не переведена: не получилось или не успели: остаёмся в читаемой родной теме
  }

  // Синхронная часть: если всё нужное в кэше, правки таблицы делаются сразу (до первой отрисовки).
  function cssSync() {
    if (!enabled) return;
    const link = mainLink();
    if (!link) return;
    if (!link.sheet) { link.addEventListener('load', () => applyAll(), { once: true }); return; }
    optimistic = false;
    const k = kOf(link.href);
    const want = themeName(wantDark());
    const entries = cssMap.byK[k];
    if (!entries) {
      cssFailed = false;
      if (want === themeName(initialDark)) return; // подменять нечего, сеть не нужна
      const t = failedAt.get(k);
      if (t && Date.now() - t < RETRY_MS) { cssFailed = true; return; }
      if (building.has(k)) return;
      build(k).then((res) => {
        if (res) { cssMap.byK[k] = res; cssMap.last = k; failedAt.delete(k); saveMap(); }
        else { failedAt.set(k, Date.now()); console.warn('[yt-theme-sync] не удалось собрать CSS другой темы, остаёмся в родной теме YouTube'); }
        scheduleSync(); // компонентам нужно несколько проходов после смены флага темы
      });
      return;
    }
    let st = sheetState.get(link);
    if (st && (st.sheet !== link.sheet || st.entries !== entries)) { revert(st); st = null; } // таблицу или список заменили
    if (!st) {
      st = { sheet: link.sheet, entries, idx: indexLive(link.sheet, entries), native: undefined, journal: [], applied: null };
      sheetState.set(link, st);
    }
    if (st.native === undefined) st.native = voteNative(st.idx, entries); // таблица ещё нетронута: определяем её тему по содержимому
    if (st.native === null) {
      // кэш не подходит живой таблице (другой набор модулей): один раз пересобираем с нуля
      sheetState.delete(link);
      if (!rebuilt.has(k)) { rebuilt.add(k); delete cssMap.byK[k]; cssSync(); return; }
      cssFailed = true; failedAt.set(k, Date.now());
      return;
    }
    cssNative = st.native;
    cssMap.last = k;
    const ok = applyTheme(st, entries, want);
    if (!ok) { revert(st); log('правки не легли на таблицу, откат'); failedAt.set(k, Date.now()); }
    cssFailed = !ok;
    appliedNow = st.applied;
  }

  // Список отличий для новой сборки готовим заранее, в простое после загрузки (один раз на сборку YouTube):
  // тогда первая же смена темы системой проходит мгновенно, без запроса.
  function prefetchSoon() {
    const go = () => {
      if (!enabled || document.hidden) return;
      const link = mainLink();
      if (!link || !link.sheet) return;
      const k = kOf(link.href);
      if (cssMap.byK[k] || building.has(k) || failedAt.has(k)) return;
      build(k).then((res) => {
        if (res) { cssMap.byK[k] = res; cssMap.last = k; failedAt.delete(k); saveMap(); } else failedAt.set(k, Date.now());
      });
    };
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 10000 }) : go()), 6000);
  }

  // Таблица подгружается во время разбора страницы: подменяем сразу, как она загрузилась.
  function watchLinks() {
    const w = new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) {
        if (n.nodeType === 1 && n.localName === 'link' && SS_RE.test(n.href || '')) {
          if (n.sheet) applyAll(); else n.addEventListener('load', () => applyAll(), { once: true });
        }
      }
    });
    w.observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => w.disconnect(), 3000), { once: true });
  }
