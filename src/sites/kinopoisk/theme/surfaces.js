//! поверхности: где сайт нарисовал светлое, тёмное, цветное
  // ======================================================================
  // Поверхности: определяем, где сайт нарисовал светлое / тёмное / цветное
  // ======================================================================
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'HEAD', 'TITLE', 'BR', 'IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'IFRAME', 'SOURCE', 'TRACK']);
  const colorInfo = (rgba) => {
    const [L, A, B] = toOK(rgba[0], rgba[1], rgba[2]);
    return { L, C: Math.hypot(A, B) };
  };
  // l / d / c для непрозрачного цвета
  function natureOf(rgba) {
    const { L, C } = colorInfo(rgba);
    if (C >= 0.09) return L < 0.12 ? 'd' : 'c';           // насыщенный (жёлтая кнопка, оранжевая) — всегда цветное
    if (C >= 0.05) return L > 0.86 ? 'l' : L < 0.15 ? 'd' : 'c';
    if (L >= 0.7) return 'l';
    if (L <= 0.42) return 'd';
    return 'c';   // средние серые (плашки рейтингов и т. п.) одинаково годятся на любом фоне
  }
  const FLAG_BG = /\/images\/flags\//;   // флаг страны за блоком наград: картинка с прозрачным краем, текст поверх следует странице
  const LEGACY_FLAT = /\/(bg-chapter\.jpg|block_right\.jpg|block_right_more\.gif|randomMovieDescrBg\.png)/;
  const GRAD_RE = /(?:rgba?|hsla?)\([^()]*\)/gi;
  // Тип монохромной иконки по цветам внутри SVG: 'd' тёмная, 'l' светлая, '' — цветная/неясно
  const iconCache = new Map();
  function svgIconNature(svgText, noColor) {
    const cols = [];
    const re = /(?:fill|stroke|stop-color|color)\s*[=:]\s*["']?\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\)|white|black|currentcolor|none)/gi;
    let m;
    while ((m = re.exec(svgText))) {
      const t = m[1].toLowerCase();
      if (t === 'none') continue;
      if (t === 'currentcolor') return '';
      const c = parseColor(t);
      if (c && c[3] > 0.3) cols.push(c);
    }
    if (!cols.length) return noColor;
    let sum = 0;
    for (const c of cols) {
      const { L, C } = colorInfo(c);
      if (C >= 0.05) return '';
      sum += L;
    }
    const avg = sum / cols.length;
    return avg < 0.42 ? 'd' : avg > 0.7 ? 'l' : '';
  }
  function dataSvgNature(url) {
    let v = iconCache.get(url);
    if (v !== undefined) return v;
    let text = '';
    try {
      const comma = url.indexOf(',');
      const meta = url.slice(0, comma);
      const body = url.slice(comma + 1);
      text = /;base64/i.test(meta) ? atob(body) : decodeURIComponent(body);
    } catch (e) { text = ''; }
    v = text ? svgIconNature(text, 'd') : '';
    iconCache.set(url, v);
    return v;
  }
  // style="..." и bgcolor="..." не лежат в таблицах стилей — переписываем у элемента
  function rewriteInline(el) {
    const css = el.getAttribute('style');
    if (!css || !QUICK_RE.test(css) || css.indexOf('--kt-') >= 0) return;
    let changed = false;
    const out = splitDecls(css).map((d) => {
      const i = d.indexOf(':');
      if (i < 0) return d;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1);
      const cls = classify(prop);
      if (!cls || prop.startsWith('--')) return d;
      const nv = rewriteValue(cls, val);
      if (nv === val) return d;
      changed = true;
      return `${prop}:${nv}`;
    });
    if (changed) el.setAttribute('style', out.join(';'));
  }
  function rewriteBgcolorAttr(el, computedBg) {
    const attr = el.getAttribute('bgcolor');
    const a = attr && parseColor(/^[0-9a-f]{6}$/i.test(attr) ? '#' + attr : attr);
    const c = computedBg && parseColor(computedBg);
    if (!a || !c || a[0] !== c[0] || a[1] !== c[1] || a[2] !== c[2] || c[3] < 1) return;   // перебит CSS — не трогаем
    const v = rewriteValue('b', cssRgba(a));
    if (v !== cssRgba(a) && !el.style.backgroundColor) el.style.backgroundColor = v;
  }
  const regionOfEl = (el) => { const a = el.closest('[data-kt]'); return a ? a.getAttribute('data-kt') : 'l'; };

  function collectNodes(root, list, shallow) {
    if (root.nodeType !== 1) return;
    const walk = (el) => {
      const n = el.nodeName;
      if (n === 'IMG') { if (el.src && el.src.startsWith('data:image/svg')) list.push(el); return; }
      if (SKIP.has(n)) return;
      list.push(el);
      if (shallow || n === 'svg' || n === 'SVG') return;
      for (let c = el.firstElementChild; c; c = c.nextElementSibling) walk(c);
    };
    walk(root);
  }

  let bodySeen = false;
  const dirtyRoots = new Set();   // добавленные поддеревья
  const dirtyEls = new Set();     // элементы, у которых сменился class (только они сами)
  // любая ошибка в разметке не должна оставить палитру выключенной (.kt-off) или страницу скрытой
  function scan() {
    try { scanInner(); } catch (e) {
      DOC.classList.remove('kt-off');
      requestAnimationFrame(() => DOC.classList.remove('kt-nt'));
      if (paletteDirty) buildPalette();
      release();
      console.warn('[kinopoisk-theme] scan', e);
    }
  }
  function scanInner() {
    scanTimer = 0;
    if (pendingSheets > 0 || !document.body) return;
    const list = [];
    if (fullScanNeeded) { fullScanNeeded = false; dirtyRoots.clear(); dirtyEls.clear(); collectNodes(document.body, list); }
    else {
      for (const r of dirtyRoots) if (r.isConnected) collectNodes(r, list);
      for (const e of dirtyEls) if (e.isConnected && !list.includes(e)) collectNodes(e, list, true);
      dirtyRoots.clear();
      dirtyEls.clear();
    }
    if (!list.length) { release(); return; }

    // чтение стилей при выключенной палитре — видим «настоящие» цвета сайта
    DOC.classList.add('kt-nt', 'kt-off');
    const info = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (el.nodeName === 'IMG') { info[i] = [el.src && el.src.startsWith('data:image/svg') ? el.src : null, null, null]; continue; }
      const cs = getComputedStyle(el);
      info[i] = [null, cs.backgroundColor, cs.backgroundImage, el.nodeName.toLowerCase() === 'svg' ? cs.fill : '', el.nodeName.toLowerCase() === 'svg' ? cs.stroke : ''];
    }
    DOC.classList.remove('kt-off');
    getComputedStyle(DOC).color;   // применить возврат палитры, пока переходы ещё выключены
    requestAnimationFrame(() => requestAnimationFrame(() => DOC.classList.remove('kt-nt')));

    // крупные картинки/видео: поверх них текст и плашки не должны перекрашиваться
    const vw = innerWidth;
    const medias = [];
    // карусели (overflow: hidden/auto) держат невидимые за краем постеры; их прямоугольник не должен считаться перекрытием
    const clipCache = new Map();
    const visRect = (el, r) => {
      let L = r.left, T = r.top, R = r.right, Bm = r.bottom;
      for (let a = el.parentElement; a && a !== document.body && a !== DOC; a = a.parentElement) {
        let c = clipCache.get(a);
        if (c === undefined) {
          const cs = getComputedStyle(a);
          c = /(hidden|clip|auto|scroll)/.test(cs.overflowX + cs.overflowY) ? a.getBoundingClientRect() : null;
          clipCache.set(a, c);
        }
        if (c) { L = Math.max(L, c.left); T = Math.max(T, c.top); R = Math.min(R, c.right); Bm = Math.min(Bm, c.bottom); }
      }
      return { left: L, top: T, right: Math.max(L, R), bottom: Math.max(T, Bm), width: Math.max(0, R - L), height: Math.max(0, Bm - T) };
    };
    for (const m of document.querySelectorAll('img,video,canvas')) {
      if (m.nodeName === 'IMG' && m.src.startsWith('data:')) continue;
      const r0 = m.getBoundingClientRect();
      if (r0.width * r0.height < 15000) continue;
      const r = visRect(m, r0);
      if (r.width * r.height >= 15000) medias.push({ el: m, r, dim: false });
    }
    for (let i = 0; i < list.length; i++) {   // фото в виде background-image тоже считаем картинкой
      const bi = info[i][2];
      if (bi && bi.includes('url(') && !/url\("?data:/.test(bi) && !LEGACY_FLAT.test(bi) && !FLAG_BG.test(bi)) {
        const r0 = list[i].getBoundingClientRect();
        if (r0.width * r0.height < 15000) continue;
        const r = visRect(list[i], r0);
        if (r.width * r.height >= 15000) medias.push({ el: list[i], r, dim: false });
      }
    }
    const overlaps = (er) => {
      const ea = er.width * er.height;
      if (ea <= 0) return null;
      for (const m of medias) {
        if (m.dim) continue;
        const w = Math.min(er.right, m.r.right) - Math.max(er.left, m.r.left);
        const h = Math.min(er.bottom, m.r.bottom) - Math.max(er.top, m.r.top);
        if (w > 0 && h > 0 && (w * h) / ea >= 0.5) return m;
      }
      return null;
    };
    const hasOwnText = (el) => {
      for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
      return false;
    };

    // проход 1: что это за элемент (иконка / поверхность какого рода)
    const kinds = new Array(list.length).fill('');
    const trans = new Array(list.length).fill(false);
    const icos = new Array(list.length).fill('');
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const [imgSrc, bg, bi] = info[i];
      const nodeName = el.nodeName.toLowerCase();
      if (el.hasAttribute('style')) rewriteInline(el);
      if (el.hasAttribute('bgcolor')) rewriteBgcolorAttr(el, bg);
      let ico = '';
      if (imgSrc) ico = dataSvgNature(imgSrc);
      else if (nodeName === 'svg') {
        let t = el.hasAttribute('fill') ? `fill=${el.getAttribute('fill')};` : '';
        for (const n of el.querySelectorAll('[fill],[stroke]')) t += `fill=${n.getAttribute('fill') || 'none'};stroke=${n.getAttribute('stroke') || 'none'};`;
        ico = svgIconNature(t, null);
        if (ico === null) {
          // цвета в атрибутах не заданы — красит CSS или действует чёрный по умолчанию: смотрим на вычисленный fill/stroke
          const f = info[i][3], st = info[i][4];
          const c = parseColor(f && f !== 'none' ? f : (st && st !== 'none' ? st : ''));
          ico = '';
          if (c && c[3] > 0.3) {
            const ci = colorInfo(c);
            if (ci.C < 0.05) ico = ci.L < 0.42 ? 'd' : ci.L > 0.7 ? 'l' : '';
          }
        }
      } else if (bi && bi.startsWith('url("data:image/svg')) {
        const mm = /^url\("(data:image\/svg.*?)"\)/s.exec(bi.replace(/\\"/g, "'"));
        if (mm) ico = dataSvgNature(mm[1]);
      }
      icos[i] = ico;
      if (nodeName === 'svg' || imgSrc || (!bg && !bi)) continue;

      let kind = '';
      if (bi && bi !== 'none') {
        if (/url\(/.test(bi)) {
          if (/url\("?data:image\/svg/.test(bi) || FLAG_BG.test(bi)) kind = '';
          else if (LEGACY_FLAT.test(bi)) {
            // растровые светлые полосы старого дизайна (шапки блоков, «К описанию фильма»): в тёмной теме заливаем плоским цветом
            el.setAttribute('data-kt-flat', '');
            kind = '';
          } else {
            // маленький растровый значок на фоне (смайлики рецензий и т. п.) поверхность не делает: текст на нём следует странице
            const r = el.getBoundingClientRect();
            kind = r.width * r.height < 15000 ? '' : 'c';   // фото/постер как фон -> цветное
          }
        } else if (/gradient/.test(bi)) {
          const cols = (bi.match(GRAD_RE) || []).map(parseColor).filter(Boolean);
          if (cols.length && cols.every((c) => c[3] >= 0.85)) {
            let anyC = false, sumL = 0;
            for (const c of cols) { const ci = colorInfo(c); sumL += ci.L; if (ci.C >= 0.08 && ci.L > 0.15 && ci.L < 0.86) anyC = true; }
            kind = anyC ? 'c' : natureOf(fromOK(sumL / cols.length, 0, 0));
          } else if (cols.length) trans[i] = true;
        }
      }
      if (!kind && bg) {
        const c = parseColor(bg);
        if (c && c[3] >= 0.85) kind = natureOf(c);
        else if (c && c[3] > 0.04) trans[i] = true;
      }
      kinds[i] = kind;
    }

    // проход 2: полноширинные тёмные поверхности (герой страницы фильма) — подложку-видео приглушаем в светлой теме
    for (let i = 0; i < list.length; i++) {
      if (kinds[i] !== 'd') continue;
      const el = list[i];
      if (el.getBoundingClientRect().width < vw * 0.9) continue;
      for (const m of medias) if (!m.dim && m.r.width >= vw * 0.5 && el.contains(m.el)) { m.dim = true; m.el.setAttribute('data-kt-dim', ''); }
    }

    // проход 3: расставляем области
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const nodeName = el.nodeName.toLowerCase();
      const ico = icos[i];
      if (ico) el.setAttribute('data-kt-ico', ico); else el.removeAttribute('data-kt-ico');
      const parentRegion = el.parentElement ? regionOfEl(el.parentElement) : 'l';
      const setKind = (k) => {
        if (k && k !== parentRegion) el.setAttribute('data-kt', k);
        else if (el.hasAttribute('data-kt')) el.removeAttribute('data-kt');
      };
      const bare = nodeName === 'svg' || nodeName === 'img' || (!info[i][1] && !info[i][2]);
      if (bare) { if (ico) el.setAttribute('data-kt-reg', regionOfEl(el)); continue; }
      if (parentRegion === 'k') { setKind(''); if (ico) el.setAttribute('data-kt-reg', 'k'); continue; }   // внутри «как есть» ничего не меняем

      let kind = kinds[i];
      if (el.classList.contains('gdpr-popup-v3-main')) kind = 'k';   // плашка cookies у Яндекса — всегда как есть
      else if (kind === 'l' || kind === 'd') {
        // поверхность с крупной картинкой внутри (баннер, карточка-промо) — «как есть»
        const er = el.getBoundingClientRect();
        if (er.width < vw * 0.9) {
          const area = Math.max(1, er.width * er.height);
          for (const m of medias) {
            if (m.el !== el && el.contains(m.el) && (m.r.width * m.r.height) / area >= 0.4) { kind = 'k'; break; }
          }
        }
      } else if (!kind && (trans[i] || hasOwnText(el)) && medias.length) {
        // текст/плашка поверх картинки (кроме приглушённой подложки героя)
        const er = el.getBoundingClientRect();
        const m = overlaps(er);
        if (m && !el.contains(m.el)) kind = 'k';
      }
      setKind(kind);
      if (ico) el.setAttribute('data-kt-reg', regionOfEl(el));
    }
    if (paletteDirty) buildPalette();
    release();
  }

  function release() {
    if (pendingSheets === 0 && document.readyState !== 'loading') DOC.classList.remove('kt-pending');
  }
  function scheduleScan(delay = 60) {
    if (scanTimer) return;
    scanTimer = setTimeout(scan, delay);
  }
