//! разбор значений CSS и перекраска правил
  // ======================================================================
  // Разбор значений CSS
  // ======================================================================
  const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };
  function parseColor(s) {
    s = s.trim().toLowerCase();
    if (NAMED[s]) return NAMED[s];
    let m;
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      const v = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
      return [...v, h.length === 8 ? parseInt(h.substr(6, 2), 16) / 255 : 1];
    }
    if ((m = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(s))) {
      const parts = m[2].split(/[\s,/]+/).filter(Boolean);
      if (parts.length < 3) return null;
      const num = (p, scale) => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
      let a = parts[3] === undefined ? 1 : num(parts[3], 1);
      if (!isFinite(a)) return null;
      if (m[1][0] === 'r') {
        const v = [num(parts[0], 255), num(parts[1], 255), num(parts[2], 255)];
        if (v.some((x) => !isFinite(x))) return null;
        return [...v.map((x) => Math.round(Math.min(255, Math.max(0, x)))), Math.min(1, Math.max(0, a))];
      }
      const h = (((parseFloat(parts[0]) % 360) + 360) % 360) / 360;
      const sat = num(parts[1], 1), lig = num(parts[2], 1);
      if (![h, sat, lig].every(isFinite)) return null;
      const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat, p = 2 * lig - q;
      const f = (t) => {
        t = (t + 1) % 1;
        return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
      };
      return [...[h + 1 / 3, h, h - 1 / 3].map((t) => Math.round(255 * f(t))), Math.min(1, Math.max(0, a))];
    }
    return null;
  }
  const keyOf = (c) => c.slice(0, 3).map(hex2).join('') + hex2(Math.round(c[3] * 255));
  const fromKey = (k) => [0, 2, 4].map((i) => parseInt(k.substr(i, 2), 16)).concat(parseInt(k.substr(6, 2), 16) / 255);
  const cssRgba = (c) => (c[3] >= 0.999 ? hexOf(c.slice(0, 3)) : `rgba(${c[0]},${c[1]},${c[2]},${+c[3].toFixed(3)})`);

  // Какие свойства красим и как: f — цвет текста/заливки символов, b — фон/рамки
  const FG_PROP = /^(color|fill|stroke|caret-color|text-decoration-color|-webkit-text-fill-color|text-emphasis-color|-webkit-text-stroke-color)$/;
  const BG_PROP = /^(background|background-color|background-image|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?-color|border(-(top|right|bottom|left))?|outline(-color)?|column-rule-color)$/;
  function classify(prop) {
    if (FG_PROP.test(prop)) return 'f';
    if (BG_PROP.test(prop)) return 'b';
    if (prop.startsWith('--')) {
      if (/shadow/i.test(prop)) return null;
      return /text|font|fill|stroke|icon|foreground|(^|-)fg(-|$)/i.test(prop) ? 'f' : 'b';
    }
    return null;
  }
  const TOKEN_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b|rgba?\([^()]*\)|hsla?\([^()]*\)|\b(?:white|black)\b|var\(\s*(--[\w-]+)\s*\)/gi;
  const rootVars = new Map();   // имя -> [r,g,b,a] (--white-10 и т. п. из :root)

  const mappableCache = new Map();
  function mappable(cls, key) {
    const id = cls + key;
    let v = mappableCache.get(id);
    if (v === undefined) {
      const [r, g, b, a] = fromKey(key);
      v = ['dark', 'light'].some((T) => ['l', 'd'].some((R) => mapColor(T, R, cls, r, g, b, a)));
      mappableCache.set(id, v);
    }
    return v;
  }

  const usedTokens = new Set();   // "f|ffffffff"
  let paletteDirty = false;

  const URL_RE = /url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/gi;
  function rewriteValue(cls, value) {
    // внутри url(...) (data:svg) переменные не работают, эти куски не трогаем
    if (/url\(/i.test(value)) {
      const parts = [];
      let last = 0, m;
      URL_RE.lastIndex = 0;
      while ((m = URL_RE.exec(value))) { parts.push(rewriteValue(cls, value.slice(last, m.index)), m[0]); last = m.index + m[0].length; }
      parts.push(rewriteValue(cls, value.slice(last)));
      return parts.join('');
    }
    return value.replace(TOKEN_RE, (tok, vname) => {
      let c;
      if (vname) {
        c = rootVars.get(vname);
        if (!c) { sawUnresolved = true; return tok; }   // переменная может определиться в таблице, которая загрузится позже
      } else {
        c = parseColor(tok);
        if (!c) return tok;
      }
      const key = keyOf(c);
      if (!mappable(cls, key)) return tok;
      usedTokens.add(cls + '|' + key);
      paletteDirty = true;
      return `var(--kt-${cls}-${key},${tok})`;
    });
  }

  // Делим список деклараций по верхнему уровню «;»
  function splitDecls(css) {
    const out = [];
    let depth = 0, quote = '', start = 0;
    for (let i = 0; i < css.length; i++) {
      const ch = css[i];
      if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ';' && depth === 0) { out.push(css.slice(start, i)); start = i + 1; }
    }
    if (css.slice(start).trim()) out.push(css.slice(start));
    return out;
  }

  const QUICK_RE = /#[0-9a-f]{3}|rgb|hsl|white|black|var\(|invert/i;
  const INVERT_RE = /^\s*invert\(\s*(1|100%)\s*\)\s*(!important)?\s*$/i;
  let usesInv = false, usesPI = false;
  const PSEUDO_RE = /::?(before|after)\s*(,|$)/i;
  let sawUnresolved = false;
  const retryRules = new Set();   // правила, где остались var(--x) из :root, которого ещё не было
  function rewriteStyleRule(rule, isRoot) {
    const st = rule.style;
    const css = st.cssText;
    if (!css || css.indexOf('--kt-') >= 0) return;
    sawUnresolved = false;
    try { rewriteStyleRule1(rule, isRoot, st, css); } finally { if (sawUnresolved && !isRoot) retryRules.add(rule); }
  }
  // повтор для правил с неразрешёнными var(--x): когда :root из другой таблицы появился позже
  const BARE_VAR_RE = /var\(\s*(--[\w-]+)\s*\)/g;
  function retryUnresolved() {
    for (const rule of retryRules) {
      const st = rule.style;
      let changed = false, left = false;
      const out = splitDecls(st.cssText).map((d) => {
        const i = d.indexOf(':');
        if (i < 0) return d;
        const prop = d.slice(0, i).trim().toLowerCase();
        const cls = classify(prop);
        if (!cls || prop.startsWith('--')) return d;
        const val = d.slice(i + 1);
        if (/url\(/i.test(val)) return d;
        const nv = val.replace(BARE_VAR_RE, (tok, name) => {
          const c = rootVars.get(name);
          if (!c) { left = true; return tok; }
          const key = keyOf(c);
          if (!mappable(cls, key)) return tok;
          usedTokens.add(cls + '|' + key);
          paletteDirty = true;
          return `var(--kt-${cls}-${key},${tok})`;
        });
        if (nv === val) return d;
        changed = true;
        return `${prop}:${nv}`;
      });
      if (changed) st.cssText = out.join(';');
      if (!left) retryRules.delete(rule);
    }
  }
  function rewriteStyleRule1(rule, isRoot, st, css) {
    // иконка-картинка на ::before/::after: элемента для разметки нет, красим фильтром по переменной области
    if (!isRoot && /data:image\/svg/i.test(css) && PSEUDO_RE.test(rule.selectorText || '') && !/(^|;)\s*(-webkit-)?filter\s*:/i.test(css)) {
      const m = /url\(\s*["']?(data:image\/svg[^"')]*(?:\\"[^")]*)*)/i.exec(css);
      const nat = m ? dataSvgNature(m[1].replace(/\\"/g, "'")) : '';
      if (nat) {
        st.setProperty('filter', `var(--kt-pi-${nat}, none)`);
        usesPI = true; paletteDirty = true;
      }
    }
    if (!QUICK_RE.test(css)) return;
    let changed = false;
    const out = splitDecls(st.cssText).map((d) => {
      const i = d.indexOf(':');
      if (i < 0) return d;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1);
      if ((prop === 'filter' || prop === '-webkit-filter') && INVERT_RE.test(val)) {
        // сайт сам инвертирует белые иконки под светлый фон; на тёмном этот фильтр надо снять
        usesInv = true;
        paletteDirty = true;
        changed = true;
        return `${prop}:var(--kt-inv,${val.trim()})`;
      }
      const cls = classify(prop);
      if (!cls) return d;
      if (isRoot && prop.startsWith('--')) return d;   // палитра сайта не трогается, красим места использования
      const nv = rewriteValue(cls, val);
      if (nv === val) return d;
      changed = true;
      return `${prop}:${nv}`;
    });
    if (changed) st.cssText = out.join(';');
  }

  function collectRootVars(rules, into = rootVars) {
    for (const r of rules) {
      if (r.type === 1 && /^(:root|html)$/.test(r.selectorText.trim())) {
        const st = r.style;
        for (let i = 0; i < st.length; i++) {
          const p = st[i];
          if (p.startsWith('--')) {
            const c = parseColor(st.getPropertyValue(p));
            if (c) into.set(p, c);
          }
        }
      } else if (r.cssRules && r.type !== 7) collectRootVars(r.cssRules, into);
    }
  }
  function rewriteRules(rules) {
    for (const r of rules) {
      if (r.type === 1) rewriteStyleRule(r, /^(:root|html|body)$/.test(r.selectorText.trim()));
      else if (r.cssRules && r.type !== 7 && r.type !== 5) rewriteRules(r.cssRules);
    }
  }
  function processRuleList(rules) {
    collectRootVars(rules);
    rewriteRules(rules);
  }
