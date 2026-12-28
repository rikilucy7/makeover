//! «Карта кино»: полотно раздела «База фильмов», каждому фильму точка, похожие рядом. Раскладку и подписи считает
//! офлайн tools/filmdb/map.py (map.bin, map-labels.json), здесь только показ. Ставится после films.js и перед base.js.
//! Точки — WebGL2 (нет его или пропал насовсем — Canvas 2D), подписи — отдельный 2D-холст, постеры и карточка — DOM.
//! Рисуем только по изменению: один запрошенный кадр за раз. Пока лист закрыт, ничего этого нет: destroy() отпускает всё.
//! Файлы карты недоверенные, как и база: всё проверяется, строки только текстом.

// ---------- файлы карты: из сети раз в неделю, лежат в IndexedDB ----------
const rikiMapFiles = () => {
  const WEEK = 7 * 864e5;
  let open = null;
  const idb = () => open || (open = new Promise((ok, fail) => {
    const r = indexedDB.open('riki-filmmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { open = null; fail(r.error); };
  }));
  const run = (mode, f) => idb().then((d) => new Promise((ok, fail) => {
    const t = d.transaction('files', mode), r = f(t.objectStore('files'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => fail(t.error);
  }));
  const download = (name, type, limit) => new Promise((ok, fail) => {
    const bad = (why) => fail(new Error(name + ': ' + why));
    const xhr = typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest;
    xhr({
      method: 'GET', url: db.base + name, responseType: type, anonymous: true, timeout: 90000,
      onload: (r) => {
        const x = r.response, size = x && (x.byteLength === undefined ? x.length : x.byteLength);
        if (r.status !== 200) bad('ответ ' + r.status); else if (!size || size > limit) bad('размер'); else ok(x);
      },
      onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
    });
  });
  const fresh = async () => {
    await calm();
    const bin = await download('map.bin', 'arraybuffer', 2e6), labels = await download('map-labels.json', 'text', 1e6);
    const value = { bin, labels, checked: Date.now() };
    rikiMapParse(value.bin, value.labels);   // негодное в кэш не кладём
    try { await run('readwrite', (s) => s.put(value, 'map')); } catch (e) { /* без кэша скачаем ещё раз */ }
    return value;
  };
  return {
    async get() {
      let hit = null;
      try { hit = await run('readonly', (s) => s.get('map')); } catch (e) { /* без кэша */ }
      if (hit && hit.bin) {
        try {
          const r = rikiMapParse(hit.bin, hit.labels);
          if (Date.now() - hit.checked > WEEK) fresh().catch(() => {});
          return r;
        } catch (e) { console.info('[Kinopub: карта] кэш негоден:', e.message); }
      }
      const v = await fresh();
      return rikiMapParse(v.bin, v.labels);
    },
  };
};

function rikiMapParse(buf, labelsText) {
  const need = (c, what) => { if (!c) throw new Error('карта: ' + what); };
  const u8 = new Uint8Array(buf), v = new DataView(buf);
  need(u8.length > 24 && String.fromCharCode(...u8.subarray(0, 4)) === 'RKMP' && v.getUint16(4, true) === 1, 'не тот файл');
  const n = v.getUint32(8, true);
  need(n >= 1000 && n <= 100000, 'подозрительное число фильмов');
  const kp = new Int32Array(n);
  let p = 24, prev = 0;
  for (let i = 0; i < n; i++) {
    let s = 0, shift = 1, b;
    do { need(p < u8.length && shift < 3e9, 'обрыв'); b = u8[p++]; s += (b & 127) * shift; shift *= 128; } while (b & 128);
    prev += s;
    need(prev <= 2147483647, 'номер');
    kp[i] = prev;
  }
  p += p % 2;
  const half = Math.ceil(n / 2), quarter = Math.ceil(n / 4);
  need(u8.length >= p + 4 * n + half + quarter, 'обрыв');
  const x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), conf = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = v.getUint16(p + 2 * i, true) / 65535;
    y[i] = v.getUint16(p + 2 * n + 2 * i, true) / 65535;
    group[i] = Math.min(8, (u8[p + 4 * n + (i >> 1)] >> (4 * (i & 1))) & 15);
    conf[i] = (u8[p + 4 * n + half + (i >> 2)] >> (2 * (i & 3))) & 3;
  }
  const j = JSON.parse(labelsText);
  need(j && j.v === 1 && Array.isArray(j.l) && j.l.length <= 3000 && Array.isArray(j.groups) && j.groups.length <= 16, 'подписи');
  const labels = j.l.filter((l) => Array.isArray(l) && (l[0] === 1 || l[0] === 2 || l[0] === 3) && l[1] >= 0 && l[1] <= 1 && l[2] >= 0 && l[2] <= 1
    && typeof l[3] === 'string' && l[3].length <= 80).map((l) => ({ level: l[0], x: l[1], y: l[2], text: l[3], score: +l[4] || 0 }))
    .sort((a, b) => a.level - b.level || b.score - a.score);
  return { n, kp, x, y, group, conf, labels, groups: j.groups.slice(0, 9).map((g) => String(g).slice(0, 40)) };
}

// ---------- полотно ----------
const MAP_COLORS = {
  dark: ['#a39c8e', '#e8c65c', '#e57fba', '#459ce6', '#ff6a2b', '#72d3ff', '#f5a623', '#1fc291', '#b995ff'],
  light: ['#8b857a', '#94700f', '#c2568f', '#1267b0', '#cf4307', '#1c8cc4', '#b97600', '#008560', '#7446c9'],
};
const MAP_MAX = 120, MAP_POSTERS = 14, MAP_CARDS = 80;
const MAP_WIDE = .64;   // высота поля в долях ширины: так раскладывает tools/filmdb/map.py, по середине квадрата

const rikiFilmMap = (opt) => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = el('div', 'kpr-map'), layer = el('div', 'kpr-map-posters'), over = el('canvas', 'kpr-map-labels');
  const hit = newTab(el('a', 'kpr-map-hit')), tip = newTab(el('a', 'kpr-map-tip')), top = el('div', 'kpr-map-top');
  const tools = el('div', 'kpr-map-tools'), legend = el('div', 'kpr-map-legend'), note = el('div', 'kpr-map-note');
  const stage = el('div', 'kpr-map-stage'), foot = el('div', 'kpr-map-foot'), years = el('div', 'kpr-map-years');
  const bars = el('canvas', 'kpr-map-bars'), spanText = el('output', 'kpr-map-span'), ends = [el('input'), el('input')];
  stage.tabIndex = 0;
  stage.setAttribute('role', 'application');
  stage.setAttribute('aria-label', 'Карта фильмов: прокрутка, щипок, + и − меняют масштаб, перетаскивание и стрелки двигают, 0 показывает всё');
  hit.draggable = false;
  hit.tabIndex = -1;
  hit.setAttribute('aria-hidden', 'true');
  tip.hidden = hit.hidden = true;
  stage.append(layer, over, hit);
  ends.forEach((e, i) => {
    e.type = 'range';
    e.setAttribute('aria-label', i ? 'Годы на карте: по' : 'Годы на карте: с');
  });
  const track = el('div', 'kpr-map-track');
  track.append(bars, ...ends);
  years.append(spanText, track);
  years.hidden = true;
  foot.append(legend, years, tools);
  root.append(stage, top, foot, tip, note);

  let data = null, m = null;           // m — фильмы на карте: по возрастанию известности, чтобы известные были сверху
  let gl = null, glc = null, prog = null, loc = null, buffers = [], two = null;
  let w = 0, h = 0, dpr = 1, fit = 1, frame = 0, dead = false, dark = true, bg = [0, 0, 0], text = '#fff';
  const view = { x: .5, y: .5, z: 1 };
  let lit = null, litCount = 0, pinned = -1, hover = -1, hoverAt = [0, 0];
  let fly = null, glide = null, settle = 0, moving = false;
  const names = new Map(), asking = new Set(), cards = new Map(), spare = new Map(), noPoster = new Set();
  let shown = [];                      // постеры на экране: [номер, x, y, w, h]
  let grid = null, lostTimer = 0;
  // keep: кто вообще на карте (отсечка и шкала лет); vis: по паре «было, стало» для плавной смены; mark: 1 выбран, 2 просмотрен
  let passed = null, keep = null, vis = null, mark = null, gone = 0, seenIds = new Set(), fadeFrom = 0;
  let span = [0, 0], yearLo = 1920, yearHi = 2000, labelOk = null;
  const FADE = 260;

  const G = 160;
  const scale = () => fit * view.z;    // пикселей CSS на единицу карты
  const toScreen = (x, y) => [(x - view.x) * scale() + w / 2, (y - view.y) * scale() + h / 2];
  const toWorld = (sx, sy) => [(sx - w / 2) / scale() + view.x, (sy - h / 2) / scale() + view.y];
  const clampView = () => {
    view.z = Math.min(MAP_MAX, Math.max(.8, view.z));
    view.x = Math.min(1.05, Math.max(-.05, view.x));
    view.y = Math.min(1.05, Math.max(-.05, view.y));
  };
  const small = () => Math.min(1, Math.max(.45, fit / 1000));   // на узком экране точки и свечение мельче, иначе всё слипается
  const dot = () => Math.min(13, Math.max(1.7, 2 * Math.pow(view.z, .46))) * (view.z > 4 ? 1 : small());
  const diameter = (i) => dot() * (.7 + 1.3 * m.f[i] * m.f[i]);

  // ---------- данные ----------
  function build(d, films) {
    const order = [];
    for (let i = 0; i < d.n; i++) if (films.year[i]) order.push(i);
    order.sort((a, b) => films.fame[a] - films.fame[b]);
    const n = order.length, top_ = films.fame[order[n - 1]] || 1, low = films.fame[order[0]] || 1;
    m = { n, kp: new Int32Array(n), x: new Float32Array(n), y: new Float32Array(n), group: new Uint8Array(n), conf: new Uint8Array(n), f: new Float32Array(n), at: new Map(),
      year: new Uint16Array(n), min: new Uint16Array(n), land: new Uint16Array(n), lands: films.lands, rate: new Float32Array(n), votes: new Uint32Array(n) };
    keep = new Uint8Array(n).fill(1);
    vis = new Uint8Array(2 * n).fill(1);
    mark = new Uint8Array(n);
    order.forEach((i, k) => {
      m.kp[k] = d.kp[i]; m.x[k] = d.x[i]; m.y[k] = d.y[i]; m.group[k] = d.group[i]; m.conf[k] = d.conf[i];
      m.year[k] = films.year[i]; m.min[k] = films.min[i]; m.land[k] = films.land[i];
      if (films.rate) { m.rate[k] = films.rate[i]; m.votes[k] = films.votes[i]; }
      if (seenIds.has(d.kp[i])) mark[k] = 2;
      m.f[k] = Math.log(Math.max(films.fame[i], 1) / low) / Math.log(Math.max(top_ / low, 2));
      m.at.set(d.kp[i], k);
    });
    // сетка для поиска под курсором и видимого: номера по клеткам
    const cell = (k) => Math.min(G - 1, Math.floor(m.y[k] * G)) * G + Math.min(G - 1, Math.floor(m.x[k] * G));
    const start = new Int32Array(G * G + 1), items = new Int32Array(n);
    for (let k = 0; k < n; k++) start[cell(k) + 1]++;
    for (let c = 0; c < G * G; c++) start[c + 1] += start[c];
    const next = start.slice(0, G * G);
    for (let k = 0; k < n; k++) items[next[cell(k)]++] = k;
    grid = { start, items };
    // шкала лет: редкий хвост старых фильмов сложен в первый столбик
    const all = [...m.year].sort((a, b) => a - b);
    yearLo = Math.floor(all[Math.floor(n * .01)] / 10) * 10;
    yearHi = all[n - 1];
  }

  // ---------- кто на карте ----------
  function recut() {
    if (!m) return;
    const f = { kp: 0, year: 0, min: 0, countries: null };
    passed = new Uint8Array(m.n);
    for (let k = 0; k < m.n; k++) {
      f.kp = m.kp[k]; f.year = m.year[k]; f.min = m.min[k]; f.countries = m.lands[m.land[k]];
      f.rate = m.rate[k]; f.votes = m.votes[k];
      passed[k] = cut.passes(f) ? 1 : 0;   // общая отсечка: `cut` из films.js
    }
    refilter();
  }
  // отсечка и шкала → keep; перемену показывает шейдер: было → стало
  function refilter() {
    if (!m) return;
    const [a, b] = span;
    let changed = false;
    gone = 0;
    for (let k = 0; k < m.n; k++) {
      const v = passed[k] && (!a || m.year[k] >= a) && (!b || m.year[k] <= b) ? 1 : 0;
      vis[2 * k] = keep[k];
      vis[2 * k + 1] = v;
      if (v !== keep[k]) changed = true;
      keep[k] = v;
      if (!v) gone++;
    }
    labelOk = null;
    if (hover >= 0 && !keep[hover]) hideTip();
    if (changed) {
      fadeFrom = reduce.matches ? 0 : performance.now();
      upload(1, vis);
    }
    drawBars();
    request();
  }
  function upload(i, array) {
    if (!gl || gl.isContextLost()) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.DYNAMIC_DRAW);
  }
  // остров подписан, пока от него что-то осталось: три фильма и двадцатая часть (при выбранном — хоть один выбранный)
  function labelStays(l) {
    if (!lit && !gone) return true;
    const r = [0, .05, .025, .01][l.level];
    let all = 0, left = 0, own = 0;
    within(l.x - r, l.y - r, l.x + r, l.y + r, (k) => { all++; if (keep[k]) { left++; if (!lit || lit[k]) own++; } });
    return own > 0 && (!gone || (left >= 3 && left >= all * .05));
  }

  // ---------- шкала лет ----------
  const spanOf = () => {
    let [a, b] = ends.map((e) => +e.value);
    if (a > b) [a, b] = [b, a];
    return [a > yearLo ? a : 0, b < yearHi ? b : 0];
  };
  function paintSpan() {
    const [a, b] = span;
    spanText.textContent = !a && !b ? 'Все годы' : a && b ? (a === b ? String(a) : a + '–' + b) : a ? 'С ' + a : 'По ' + b;
    years.classList.toggle('on', !!(a || b));
  }
  function setSpan(a, b) {
    span = [a, b];
    ends[0].value = a || yearLo;
    ends[1].value = b || yearHi;
    paintSpan();
    refilter();
  }
  function drawBars() {
    if (!m || !passed) return;
    const bw = bars.clientWidth, bh = bars.clientHeight;
    if (!bw) return;
    bars.width = Math.round(bw * dpr);
    bars.height = Math.round(bh * dpr);
    const n = yearHi - yearLo + 1, count = new Uint32Array(n);
    for (let k = 0; k < m.n; k++) if (passed[k] && (!lit || lit[k])) count[Math.max(0, m.year[k] - yearLo)]++;
    let top_ = 1;
    for (const c of count) if (c > top_) top_ = c;
    const ctx = bars.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bw, bh);
    ctx.fillStyle = text;
    // края столбиков совпадают с центрами ручек (ручка 14 px)
    const step = (bw - 14) / Math.max(n - 1, 1);
    for (let i = 0; i < n; i++) {
      if (!count[i]) continue;
      const year = yearLo + i, inside = (!span[0] || year >= span[0]) && (!span[1] || year <= span[1]);
      const h_ = Math.max(1, Math.sqrt(count[i] / top_) * bh);
      ctx.globalAlpha = inside ? .75 : .18;
      ctx.fillRect(7 + i * step - step * .4, bh - h_, Math.max(1, step * .8), h_);
    }
    ctx.globalAlpha = 1;
  }
  function startYears() {
    for (const e of ends) { e.min = yearLo; e.max = yearHi; e.step = 1; }
    ends[0].value = yearLo;
    ends[1].value = yearHi;
    years.hidden = false;
    paintSpan();
  }
  ends.forEach((e) => {
    e.addEventListener('input', () => { span = spanOf(); paintSpan(); refilter(); });
    e.addEventListener('change', () => opt.onSpan(span[0] || span[1] ? (span[0] || '') + '-' + (span[1] || '') : ''));
  });
  // номера фильмов в прямоугольнике карты
  function within(x0, y0, x1, y1, run) {
    const c = (v) => Math.min(G - 1, Math.max(0, Math.floor(v * G)));
    for (let j = c(y0); j <= c(y1); j++) {
      for (let i = c(x0); i <= c(x1); i++) {
        for (let p = grid.start[j * G + i]; p < grid.start[j * G + i + 1]; p++) {
          const k = grid.items[p];
          if (m.x[k] >= x0 && m.x[k] <= x1 && m.y[k] >= y0 && m.y[k] <= y1) run(k);
        }
      }
    }
  }
  const visibleSet = (pad) => {
    const [x0, y0] = toWorld(-pad, -pad), [x1, y1] = toWorld(w + pad, h + pad), out = [];
    within(x0, y0, x1, y1, (k) => { if (keep[k] && (!lit || lit[k])) out.push(k); });
    return out.sort((a, b) => b - a);   // известные первыми
  };
  // названия и темы спрашиваем пачками и помним
  function want(list) {
    const ask = list.filter((k) => !names.has(k) && !asking.has(k)).slice(0, 200);
    if (!ask.length) return;
    for (const k of ask) asking.add(k);
    opt.peek(ask.map((k) => m.kp[k])).then((r) => {
      if (dead) return;
      r.forEach((f, i) => { if (f) names.set(ask[i], f); });
      for (const k of ask) asking.delete(k);
      request();
      if (hover >= 0 && ask.includes(hover)) showTip(hover);
    }, () => { for (const k of ask) asking.delete(k); });
  }

  // ---------- WebGL ----------
  const VS = `#version 300 es
in vec2 a_pos; in vec3 a_info; in vec2 a_vis; in float a_mark;
uniform vec2 u_center, u_half; uniform float u_scale, u_d, u_pass, u_filter, u_dpr, u_glow, u_small, u_t;
uniform vec3 u_colors[9]; uniform vec3 u_bg;
out vec4 v_color; out float v_size, v_seen;
void main() {
  float vis = mix(a_vis.x, a_vis.y, u_t);
  float on = u_filter > 0.5 ? mod(a_mark, 2.0) : 1.0;
  float seen = a_mark > 1.5 && on > 0.5 ? 1.0 : 0.0;
  float f = a_info.y / 255.0;
  float d = u_d * (0.7 + 1.3 * f * f) * u_dpr;
  vec3 c = u_colors[int(a_info.x)];
  float a = a_info.z > 1.5 ? 0.95 : 0.78;
  vec2 p = (a_pos - u_center) * u_scale / u_half;
  bool mine = u_filter < 0.5 || (u_pass > 0.5) == (on > 0.5);
  if (on < 0.5) { c = mix(c, u_bg, 0.45); a = 0.32; d *= 0.85; }
  else if (u_filter > 0.5) { d = d * 1.25 + 1.5 * u_dpr; a = 1.0; }
  if (u_glow > 0.5) { d = (d * 3.5 + 6.0 * u_dpr) * u_small; a = on > 0.5 ? 0.045 * u_small * u_small : 0.0; seen = 0.0; }
  else if (seen > 0.5) { d = max(d * 1.8, d + 5.0 * u_dpr); a = 1.0; }
  d *= 0.4 + 0.6 * vis; a *= vis;
  v_color = vec4(c * a, a); v_size = d; v_seen = seen;
  gl_Position = vec4(mine && vis > 0.01 ? vec2(p.x, -p.y) : vec2(4.0), 0.0, 1.0);
  gl_PointSize = d;
}`;
  const FS = `#version 300 es
precision mediump float;
in vec4 v_color; in float v_size, v_seen; uniform highp float u_glow; uniform vec3 u_ink; out vec4 o;
void main() {
  float r = length(gl_PointCoord - 0.5) * v_size;
  float a = u_glow > 0.5 ? max(0.0, 1.0 - r / (0.5 * v_size)) : clamp(0.5 * v_size - r, 0.0, 1.0);
  // просмотренный — точка в кольце цвета текста
  bool ring = v_seen > 0.5 && r > 0.5 * v_size - max(1.6, 0.2 * v_size);
  o = (ring ? vec4(u_ink * v_color.a, v_color.a) : v_color) * a;
}`;
  function startGl() {
    glc = el('canvas', 'kpr-map-points');
    gl = glc.getContext('webgl2', { antialias: false, alpha: true, powerPreference: 'low-power' });
    if (!gl) { glc = null; return false; }
    glc.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      // не вернулся за две секунды — рисуем без него
      lostTimer = setTimeout(() => { if (dead) return; dropGl(); start2d(); size(); }, 2000);
    });
    glc.addEventListener('webglcontextrestored', () => { clearTimeout(lostTimer); if (!dead && setupGl()) request(); });
    if (!setupGl()) { dropGl(); return false; }
    stage.prepend(glc);
    return true;
  }
  function setupGl() {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.info('[Kinopub: карта] WebGL не собрался:', gl.getProgramInfoLog(prog));
      return gl.isContextLost();
    }
    loc = {};
    for (const u of ['center', 'half', 'scale', 'd', 'pass', 'filter', 'dpr', 'glow', 'small', 't', 'ink', 'colors', 'bg']) loc[u] = gl.getUniformLocation(prog, 'u_' + u);
    const attr = (name, array, comps, type, norm) => {
      const b = gl.createBuffer(), at = gl.getAttribLocation(prog, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, comps, type, norm, 0, 0);
      return b;
    };
    const pos = new Float32Array(2 * m.n), info = new Uint8Array(3 * m.n);
    for (let k = 0; k < m.n; k++) { pos[2 * k] = m.x[k]; pos[2 * k + 1] = m.y[k]; info[3 * k] = m.group[k]; info[3 * k + 1] = Math.round(m.f[k] * 255); info[3 * k + 2] = m.conf[k]; }
    buffers = [attr('a_pos', pos, 2, gl.FLOAT, false), attr('a_vis', vis, 2, gl.UNSIGNED_BYTE, false), attr('a_mark', mark, 1, gl.UNSIGNED_BYTE, false),
      attr('a_info', info, 3, gl.UNSIGNED_BYTE, false)];
    gl.useProgram(prog);
    gl.enable(gl.BLEND);
    return true;
  }
  function dropGl() {
    clearTimeout(lostTimer);
    if (gl) {
      for (const b of buffers) gl.deleteBuffer(b);
      if (prog) gl.deleteProgram(prog);
      const x = gl.getExtension('WEBGL_lose_context');
      if (x) x.loseContext();
    }
    if (glc) { glc.width = glc.height = 0; glc.remove(); }
    gl = glc = prog = null;
    buffers = [];
  }
  function start2d() {
    if (two) return;
    const c = el('canvas', 'kpr-map-points');
    two = c.getContext('2d');
    stage.prepend(c);
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  function drawPoints() {
    const colors = MAP_COLORS[dark ? 'dark' : 'light'];
    if (gl && !gl.isContextLost()) {
      gl.viewport(0, 0, glc.width, glc.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(loc.center, view.x, view.y);
      gl.uniform2f(loc.half, w / 2, h / 2);
      gl.uniform1f(loc.scale, scale());
      gl.uniform1f(loc.d, dot());
      gl.uniform1f(loc.small, small());
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform1f(loc.filter, lit ? 1 : 0);
      gl.uniform3fv(loc.colors, new Float32Array(colors.flatMap(rgb)));
      gl.uniform3fv(loc.bg, bg);
      gl.uniform1f(loc.t, fading);
      gl.uniform3fv(loc.ink, rgb(dark ? '#ffffff' : '#111118'));
      const pass = (p) => { gl.uniform1f(loc.pass, p); gl.drawArrays(gl.POINTS, 0, m.n); };
      // свечение островов издалека; вблизи оно только мешает
      if (view.z < 5) {
        gl.uniform1f(loc.glow, 1);
        gl.blendFunc(gl.ONE, dark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        pass(lit ? 1 : 0);
      }
      gl.uniform1f(loc.glow, 0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      pass(0);
      if (lit) pass(1);
    } else if (two) {
      const c = two.canvas;
      two.setTransform(dpr, 0, 0, dpr, 0, 0);
      two.clearRect(0, 0, c.width, c.height);
      const [x0, y0] = toWorld(-20, -20), [x1, y1] = toWorld(w + 20, h + 20), seen = [];
      within(x0, y0, x1, y1, (k) => { if (keep[k]) seen.push(k); });
      seen.sort((a, b) => a - b);
      const s = scale();
      for (const on of lit ? [0, 1] : [1]) {
        two.globalAlpha = on ? .9 : .18;
        for (let g = 0; g < 9; g++) {
          two.fillStyle = colors[g];
          for (const k of seen) {
            if (m.group[k] !== g || (lit && lit[k] !== on)) continue;
            const d = diameter(k) * (lit && on ? 1.3 : 1), px = (m.x[k] - view.x) * s + w / 2, py = (m.y[k] - view.y) * s + h / 2;
            two.fillRect(px - d / 2, py - d / 2, d, d);
          }
        }
      }
      two.globalAlpha = 1;
      // просмотренные — рамкой
      two.strokeStyle = dark ? '#ffffff' : '#111118';
      two.lineWidth = 1.5;
      for (const k of seen) {
        if (!(mark[k] & 2) || (lit && !lit[k])) continue;
        const d = diameter(k) + 3, px = (m.x[k] - view.x) * s + w / 2, py = (m.y[k] - view.y) * s + h / 2;
        two.strokeRect(px - d / 2, py - d / 2, d, d);
      }
    }
  }

  // ---------- подписи, названия, постеры ----------
  const boxes = [];
  const free = (x, y, bw, bh) => {
    for (const b of boxes) if (x < b[0] + b[2] && b[0] < x + bw && y < b[1] + b[3] && b[1] < y + bh) return false;
    boxes.push([x, y, bw, bh]);
    return true;
  };
  const fade = (z, a, b, c, d) => Math.min(1, Math.max(0, Math.min((z - a) / (b - a), (d - z) / (d - c))));
  function write(ctx, str, x, y, font, alpha, color, check) {
    ctx.font = font;
    const tw = ctx.measureText(str).width, th = parseInt(font.match(/(\d+)px/)[1], 10) * 1.25;
    if (check && (x - tw / 2 < 2 || x + tw / 2 > w - 2)) return false;   // обрезанные краем не ставим
    if (check && !free(x - tw / 2 - 3, y - th / 2, tw + 6, th)) return false;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4;
    ctx.strokeStyle = dark ? 'rgba(9,8,7,.85)' : 'rgba(245,243,239,.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || text;
    ctx.fillText(str, x, y);
    ctx.globalAlpha = 1;
    return true;
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
  function drawOver() {
    const ctx = over.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    boxes.length = 0;
    for (const s of shown) boxes.push([s[1], s[2], s[3], s[4]]);
    const narrow = w < 600, z = view.z, font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    const alpha = [0, fade(z, -1, 0, 2.2, 3.4), fade(z, 1.7, 2.4, 9, 14), fade(z, 4, 5.5, 40, 70)];
    // под кнопками и легендой подписи не ставим
    const base = stage.getBoundingClientRect();
    for (const part of [...top.children, ...tools.children, legend, years]) {
      const r = part.getBoundingClientRect();
      if (r.width) boxes.push([r.x - base.x, r.y - base.y, r.width, r.height]);
    }
    const said = new Set();   // одно название на экране один раз, даже если есть на двух уровнях
    if (!labelOk) labelOk = data.labels.map(labelStays);
    for (let i = 0; i < data.labels.length; i++) {
      const l = data.labels[i];
      if (alpha[l.level] <= 0 || said.has(l.text) || !labelOk[i]) continue;
      const [x, y] = toScreen(l.x, l.y);
      if (x < -60 || x > w + 60 || y < -20 || y > h + 20) continue;
      const px = l.level === 1 ? (narrow ? 13 : 19) : l.level === 2 ? (narrow ? 12 : 14) : 12;
      if (write(ctx, l.text, x, y, `${l.level === 1 ? 800 : l.level === 2 ? 700 : 600} ${px}px ${font}`, alpha[l.level], '', true)) said.add(l.text);
    }
    // названия: под постерами, а между дальним и ближним — у самых известных
    if (shown.length) {
      for (const [k, x, y, pw, ph] of shown) {
        const f = names.get(k);
        if (f && pw >= 52) write(ctx, clip(f.ru || f.orig, Math.floor(pw / 6)), x + pw / 2, y + ph + 9, `600 11px ${font}`, 1, '', false);
      }
    } else if (z >= 4.5) {
      const seen = visibleSet(0).slice(0, narrow ? 24 : 60);
      want(seen);
      let count = 0;
      for (const k of seen) {
        const f = names.get(k);
        if (!f) continue;
        const [x, y] = toScreen(m.x[k], m.y[k]);
        if (write(ctx, clip(f.ru || f.orig, 30), x, y + diameter(k) / 2 + 8, `500 11px ${font}`, fade(z, 4.5, 6, 999, 1000), '', true) && ++count > 40) break;
      }
    }
    for (const k of [pinned, hover]) {
      if (k < 0 || !keep[k]) continue;
      const [x, y] = toScreen(m.x[k], m.y[k]);
      ctx.beginPath();
      ctx.arc(x, y, diameter(k) / 2 + (k === pinned ? 8 : 5), 0, 7);
      ctx.strokeStyle = text;
      ctx.lineWidth = 2;
      ctx.stroke();
      const f = names.get(k);
      if (k === pinned && f && k !== hover) write(ctx, clip(f.ru || f.orig, 40), x, y - diameter(k) / 2 - 18, `700 13px ${font}`, 1, '', false);
    }
  }
  function card(k) {
    let c = spare.get(k);
    if (c) spare.delete(k);
    else {
      c = posterImg();
      c.className = 'kpr-map-poster';
      c.addEventListener('load', () => { if (c.naturalWidth === 208 && c.naturalHeight === 304) { noPoster.add(k); request(); } else c.classList.add('in'); });
      c.addEventListener('error', () => { noPoster.add(k); request(); });
      c.src = posterSrc(m.kp[k]);
    }
    cards.set(k, c);
    layer.append(c);
    return c;
  }
  function release(k) {
    const c = cards.get(k);
    cards.delete(k);
    c.remove();
    spare.set(k, c);
    // отложенные не копим: самые старые забываем
    for (const [old, img] of spare) { if (spare.size <= MAP_CARDS) break; img.removeAttribute('src'); spare.delete(old); }
  }
  function placePosters() {
    shown = [];
    if (view.z >= MAP_POSTERS) {
      const narrow = w < 600;
      const pw = Math.min(narrow ? 64 : 120, Math.round((narrow ? 30 : 42) * Math.pow(view.z / MAP_POSTERS, .5))), ph = Math.round(pw * 1.5);
      boxes.length = 0;
      // тот, к которому летели, получает постер первым, даже рядом с более известными
      const seen = visibleSet(pw);
      if (pinned >= 0 && seen.includes(pinned)) seen.unshift(...seen.splice(seen.indexOf(pinned), 1));
      for (const k of seen) {
        if (noPoster.has(k)) continue;
        const [x, y] = toScreen(m.x[k], m.y[k]);
        if (!free(x - pw / 2 - 2, y - ph / 2 - 2, pw + 4, ph + (pw >= 56 ? 18 : 4))) continue;
        shown.push([k, Math.round(x - pw / 2), Math.round(y - ph / 2), pw, ph]);
        if (shown.length >= MAP_CARDS) break;
      }
      want(shown.map((s) => s[0]));
    }
    const keep = new Set(shown.map((s) => s[0]));
    for (const k of [...cards.keys()]) if (!keep.has(k)) release(k);
    for (const [k, x, y, pw, ph] of shown) {
      // пока карту тащат, новые картинки не запрашиваем
      const c = cards.get(k) || (!moving || spare.has(k) ? card(k) : null);
      if (!c) continue;
      c.classList.toggle('seen', !!(mark[k] & 2));
      c.style.transform = `translate(${x}px, ${y}px)`;
      c.style.width = pw + 'px';
      c.style.height = ph + 'px';
    }
  }

  // ---------- кадр ----------
  let fading = 1;
  function request() {
    if (!frame && !dead && m && !D.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (dead || !w) return;
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / fly.ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // далёкий перелёт: сначала отъезжаем, потом приближаемся
      view.z = Math.exp(fly.z0 + (fly.z1 - fly.z0) * e - fly.dip * Math.sin(Math.PI * t));
      view.x = fly.x0 + (fly.x1 - fly.x0) * e;
      view.y = fly.y0 + (fly.y1 - fly.y0) * e;
      if (t >= 1) { fly = null; moved(); } else request();
    } else if (glide) {
      const dt = Math.min(50, now - glide.t);
      glide.t = now;
      view.x -= glide.vx * dt / scale();
      view.y -= glide.vy * dt / scale();
      const slow = Math.exp(-dt / 300);
      glide.vx *= slow;
      glide.vy *= slow;
      clampView();
      if (Math.hypot(glide.vx, glide.vy) < .02) { glide = null; moved(); } else request();
    }
    fading = fadeFrom ? Math.min(1, Math.max(0, (now - fadeFrom) / FADE)) : 1;
    if (fading < 1) request(); else fadeFrom = 0;
    drawPoints();
    placePosters();
    drawOver();
    placeHit();
  }
  // карта двигалась: после паузы догружаем постеры и пишем место в адрес
  function moved() {
    clearTimeout(settle);
    moving = true;
    settle = setTimeout(() => {
      moving = false;
      if (dead) return;
      request();
      opt.onView([view.x.toFixed(4), view.y.toFixed(4), +view.z.toFixed(2)].join(','));
    }, 180);
  }
  function stopMotion() { fly = null; glide = null; }
  function flyTo(x, y, z) {
    stopMotion();
    hideTip();
    z = Math.min(MAP_MAX, Math.max(.8, z));
    if (reduce.matches) { view.x = x; view.y = y; view.z = z; clampView(); moved(); request(); return; }
    const far = Math.hypot(x - view.x, y - view.y) * fit * Math.min(view.z, z) / Math.max(w, 1);
    fly = { t0: performance.now(), ms: 700 + Math.min(700, far * 300), x0: view.x, y0: view.y, z0: Math.log(view.z), x1: x, y1: y, z1: Math.log(z), dip: Math.min(1.6, Math.log(1 + far)) };
    moving = true;
    request();
  }
  function zoomAt(sx, sy, factor) {
    const [x, y] = toWorld(sx, sy);
    view.z = Math.min(MAP_MAX, Math.max(.8, view.z * factor));
    view.x = x - (sx - w / 2) / scale();
    view.y = y - (sy - h / 2) / scale();
    clampView();
  }
  const home = () => flyTo(.5, .5, 1);
  function somewhere() {
    // при выбранном — к одному из подсвеченных, из тех, что поизвестнее
    if (lit && litCount) {
      const own = [];
      for (let k = m.n - 1; k >= 0 && own.length < 300; k--) if (keep[k] && lit[k]) own.push(k);
      if (own.length) {
        const k = own[Math.floor(Math.random() * own.length)];
        return flyTo(m.x[k], m.y[k], 9 + Math.random() * 14);
      }
    }
    const list = data.labels.filter((l) => l.level > 1 && (!gone || labelStays(l)));
    if (!list.length) return home();
    const l = list[Math.floor(Math.random() * list.length)];
    flyTo(l.x, l.y, l.level === 2 ? 7 : 16 + Math.random() * 12);
  }

  // ---------- курсор ----------
  function pick(sx, sy) {
    for (let i = shown.length - 1; i >= 0; i--) {
      const s = shown[i];
      if (cards.has(s[0]) && sx >= s[1] && sx <= s[1] + s[3] && sy >= s[2] && sy <= s[2] + s[4]) return s[0];
    }
    const [x, y] = toWorld(sx, sy), r = 16 / scale(), sc = scale();
    let best = -1, score = 1e9;
    within(x - r, y - r, x + r, y + r, (k) => {
      if (!keep[k] || (lit && !lit[k])) return;
      const d = Math.hypot(m.x[k] - x, m.y[k] - y) * sc - diameter(k) / 2;
      if (d > 7) return;
      const s = d - m.f[k] * 3;
      if (s < score) { score = s; best = k; }
    });
    return best;
  }
  function hideTip() {
    hover = -1;
    tip.hidden = hit.hidden = true;
    stage.classList.remove('over');
  }
  function placeHit() {
    if (hover < 0) return;
    const s = shown.find((x) => x[0] === hover), [x, y] = toScreen(m.x[hover], m.y[hover]);
    const r = s ? [s[1], s[2], s[3], s[4]] : [x - 12, y - 12, 24, 24];
    hit.style.cssText = `transform:translate(${r[0]}px,${r[1]}px);width:${r[2]}px;height:${r[3]}px`;
  }
  function showTip(k) {
    const f = names.get(k);
    if (!f) { want([k]); tip.hidden = true; return; }
    const href = opt.href(f), text_ = el('span', 'kpr-map-tip-text'), img = posterImg();
    hit.href = tip.href = href;
    hit.hidden = false;
    img.src = posterSrc(f.kp);
    text_.append(el('span', 'kpr-map-tip-name', f.ru || f.orig), el('span', 'kpr-map-tip-sub', [f.year, f.ru && f.orig !== f.ru ? f.orig : ''].filter(Boolean).join(' · ')));
    if (f.genres.length) text_.append(el('span', 'kpr-map-tip-sub', f.genres.join(', ')));
    if (f.spots) text_.append(el('span', 'kpr-map-tip-sub', 'Снимали: ' + f.spots.join(', ')));
    const chips = el('span', 'kpr-map-tip-chips');
    for (const t of f.tags) chips.append(el('span', 'kpr-sim-chip', t));
    text_.append(chips);
    tip.replaceChildren(img, text_);
    tip.hidden = false;
    const [x, y] = hoverAt, tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(6, x + 18 + tw > w ? x - tw - 18 : x + 18) + 'px';
    tip.style.top = Math.max(6, Math.min(h - th - 6, y - th / 3)) + 'px';
    placeHit();
  }
  function setHover(k, sx, sy) {
    hoverAt = [sx, sy];
    if (k === hover) return;
    if (k < 0) { hideTip(); request(); return; }
    hover = k;
    stage.classList.add('over');
    hit.hidden = true;
    showTip(k);
    request();
  }

  const pointers = new Map(), wheel = rikiWheel();
  let drag = null, dragged = false, lastTap = 0;
  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('pointerdown', (e) => {
    // ctrl+щелчок на Mac открывает меню, отпускание не приходит: перетаскивание не начинаем
    if (!m || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey))) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    stopMotion();
    if (pointers.size === 1) { dragged = false; drag = { from: p, last: p, trail: [[performance.now(), p[0], p[1]]] }; }
    if (!hit.contains(e.target)) { e.preventDefault(); stage.focus({ preventScroll: true }); }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!m) return;
    const p = local(e);
    // кнопка отпущена, а отпускания не было (меню, потерянный фокус): жест кончился
    if (e.pointerType === 'mouse' && !e.buttons && pointers.delete(e.pointerId)) stage.classList.remove('drag');
    const old = pointers.get(e.pointerId);
    if (!old) { if (e.pointerType === 'mouse') setHover(pick(p[0], p[1]), p[0], p[1]); return; }
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {   // щипок
      const [a, b] = [...pointers.keys()].map((id) => (id === e.pointerId ? [old, p] : [pointers.get(id), pointers.get(id)]));
      const before = Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]), after = Math.hypot(a[1][0] - b[1][0], a[1][1] - b[1][1]);
      const cx = (a[1][0] + b[1][0]) / 2, cy = (a[1][1] + b[1][1]) / 2;
      if (before > 0) zoomAt(cx, cy, after / before);
      view.x -= (p[0] - old[0]) / 2 / scale();
      view.y -= (p[1] - old[1]) / 2 / scale();
      dragged = true;
    } else {
      if (!dragged && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
      if (!dragged) { dragged = true; hideTip(); stage.classList.add('drag'); stage.setPointerCapture(e.pointerId); }
      view.x -= (p[0] - drag.last[0]) / scale();
      view.y -= (p[1] - drag.last[1]) / scale();
      drag.last = p;
      drag.trail.push([performance.now(), p[0], p[1]]);
      if (drag.trail.length > 6) drag.trail.shift();
    }
    clampView();
    moved();
    request();
  });
  const up = (e) => {
    if (!pointers.delete(e.pointerId) || !m) return;
    stage.classList.remove('drag');
    if (pointers.size === 1) { const p = [...pointers.values()][0]; drag = { from: p, last: p, trail: [] }; return; }
    if (pointers.size) return;
    const t = performance.now();
    if (dragged && drag && !reduce.matches && e.type === 'pointerup') {
      const a = drag.trail.find((x) => t - x[0] < 90), b = drag.trail[drag.trail.length - 1];
      if (a && b && b[0] - a[0] > 8) { glide = { t, vx: (b[1] - a[1]) / (b[0] - a[0]), vy: (b[2] - a[2]) / (b[0] - a[0]) }; moving = true; request(); }
    } else if (!dragged && e.type === 'pointerup' && e.pointerType !== 'mouse') {
      // касание: первое показывает карточку, открывает уже она
      const p = local(e), k = pick(p[0], p[1]);
      if (k < 0 && t - lastTap < 350) flyTo(...toWorld(p[0], p[1]), view.z * 2.5);
      lastTap = t;
      setHover(k, p[0], p[1]);
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size && !tip.matches(':hover') && !tip.contains(e.relatedTarget)) { hideTip(); request(); } });
  // ушли и с самой карточки мимо карты — она больше не нужна
  tip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !stage.contains(e.relatedTarget)) { hideTip(); request(); } });
  // после перетаскивания щелчок по ссылке под курсором не считается
  stage.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
  hit.addEventListener('click', () => { if (!dragged) opt.onLeave([view.x.toFixed(4), view.y.toFixed(4), +view.z.toFixed(2)].join(',')); });
  tip.addEventListener('click', () => opt.onLeave([view.x.toFixed(4), view.y.toFixed(4), +view.z.toFixed(2)].join(',')));
  stage.addEventListener('dblclick', (e) => { if (!m || hit.contains(e.target)) return; e.preventDefault(); const p = local(e); flyTo(...toWorld(p[0], p[1]), view.z * 2.5); });
  root.addEventListener('wheel', (e) => {
    if (!m || top.contains(e.target) || years.contains(e.target)) { if (e.ctrlKey) e.preventDefault(); return; }
    e.preventDefault();
    const k = wheel(e, h), p = local(e);
    if (k === 1) return;
    stopMotion();
    zoomAt(p[0], p[1], k);
    hideTip();
    moved();
    request();
  }, { passive: false });

  function keys(e) {
    if (!m || e.metaKey || e.ctrlKey || e.altKey || !root.contains(e.target) || top.contains(e.target) || years.contains(e.target)) return false;
    const step = 90 / scale(), pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (pan) flyTo(view.x + pan[0] * step, view.y + pan[1] * step, view.z);
    else if (e.key === '+' || e.key === '=') flyTo(view.x, view.y, view.z * 1.8);
    else if (e.key === '-' || e.key === '_') flyTo(view.x, view.y, view.z / 1.8);
    else if (e.key === '0') home();
    else if (e.key === 'Escape' && hover >= 0) { hideTip(); request(); }
    else return false;
    e.preventDefault();
    return true;
  }

  // ---------- размеры и тема ----------
  function size() {
    // полотно занимает всё, что ниже шапки раздела
    const above = root.getBoundingClientRect().top + window.scrollY;
    root.style.height = Math.max(320, Math.floor(window.innerHeight - above - below(root))) + 'px';
    w = root.clientWidth;
    h = root.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    fit = Math.min(w, h / MAP_WIDE) * .98;
    for (const c of [glc, two && two.canvas, over]) {
      if (!c) continue;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    drawBars();
    request();
  }
  function theme() {
    dark = D.documentElement.getAttribute('data-bs-theme') !== 'light';
    root.classList.toggle('kpr-map--light', !dark);
    const s = getComputedStyle(root);
    const c = (s.backgroundColor.match(/[\d.]+/g) || [16, 16, 20]).map(Number);
    bg = [c[0] / 255, c[1] / 255, c[2] / 255];
    text = s.color;
    paintLegend();
    drawBars();
    request();
  }
  function paintLegend() {
    if (!data) return;
    const colors = MAP_COLORS[dark ? 'dark' : 'light'];
    legend.replaceChildren(...data.groups.map((g, i) => { const s = el('span'), dot = el('i'); dot.style.background = colors[i]; s.append(dot, g); return s; }));
  }
  const sizer = new ResizeObserver(() => { if (root.clientWidth !== w) size(); });
  const themer = new MutationObserver(theme);
  const onResize = () => size();
  const onVisible = () => { if (D.hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; stopMotion(); } else request(); };

  const button = (label, title, run) => {
    const b = el('button', 'kpr-map-btn');
    b.append(label);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', (e) => { if (e.isTrusted && m) run(); });
    return b;
  };
  // легенда свёрнута: на широком экране она закрывала низ карты
  const colors = button('Цвета', 'Что означают цвета', () => { colors.setAttribute('aria-pressed', legend.classList.toggle('open')); request(); });
  colors.setAttribute('aria-pressed', false);
  colors.classList.add('kpr-map-colors');   // на телефоне легенды нет, как и раньше
  tools.append(colors, button('Куда-нибудь', 'Лететь в случайное место карты', somewhere), button(R.icon('plus', 2, 18), 'Приблизить', () => flyTo(view.x, view.y, view.z * 2)),
    button(R.icon('minus', 2, 18), 'Отдалить', () => flyTo(view.x, view.y, view.z / 2)), button(R.icon('full', 2, 18), 'Вся карта', home));

  // ---------- наружу ----------
  let ready = null, wanted = null;
  async function load() {
    note.textContent = 'Открываю карту…';
    const d = await rikiMapFiles().get();
    const films = await opt.films(d.kp);
    if (dead) return;
    data = d;
    build(d, films);
    startYears();
    if (!startGl()) start2d();
    note.textContent = '';
    theme();
    size();
    recut();
    fadeFrom = 0;   // открытие без перехода
    cut.on(recut);
    sizer.observe(root);
    themer.observe(D.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'data-kpr-dusk', 'class'] });
    window.addEventListener('resize', onResize);
    D.addEventListener('visibilitychange', onVisible);
  }
  // state: at — строка 'x,y,z' из адреса; kps — что подсвечено (null — всё); key — что выбрано, чтобы не прыгать зря
  let litKey = null, litCut = null, atSeen = null;
  function apply() {
    const s = wanted;
    if (!m || !s) return;
    const changed = s.key !== litKey, first = litKey === null;
    litKey = s.key;
    if (changed || s.cut !== litCut) {
      litCut = s.cut;
      lit = null;
      litCount = 0;
      if (s.kps) {
        lit = new Uint8Array(m.n);
        for (const kp of s.kps) { const k = m.at.get(kp); if (k !== undefined) { lit[k] = 1; litCount++; } }
      }
      for (let k = 0; k < m.n; k++) mark[k] = (mark[k] & 2) | (lit ? lit[k] : 0);
      upload(2, mark);
      labelOk = null;
      drawBars();
    }
    let [from, to] = String(s.span || '').split('-').map((v) => +v || 0);
    if (from && to && from > to) [from, to] = [to, from];   // перевёрнутые границы из адреса
    if (from !== span[0] || (to || 0) !== span[1]) setSpan(from, to || 0);
    const at = String(s.at || '').split(',').map(Number);
    if (s.at && at.length === 3 && at.every(Number.isFinite)) {
      if (s.at !== atSeen) { stopMotion(); [view.x, view.y, view.z] = at; clampView(); }
    } else if (changed && lit && litCount) {
      // выбранное целиком, без дальних одиночек
      const xs = [], ys = [];
      for (let k = 0; k < m.n; k++) if (keep[k] && lit[k]) { xs.push(m.x[k]); ys.push(m.y[k]); }
      if (!xs.length) { atSeen = s.at; request(); return; }
      xs.sort((a, b) => a - b);
      ys.sort((a, b) => a - b);
      const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
      const x0 = q(xs, .08), x1 = q(xs, .92), y0 = q(ys, .08), y1 = q(ys, .92);
      const z = Math.min(w / Math.max(x1 - x0, .02), h / Math.max(y1 - y0, .02)) / fit * .75;
      flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.min(Math.max(z, 1), 14));
    } else if (!s.at && atSeen) flyTo(.5, .5, 1);
    // узкий экран: целая карта мала, открываем крупнее (вся — кнопкой ⤢)
    else if (!s.at && first && w < 600) { view.z = Math.min(1.8, Math.max(1, h / MAP_WIDE / w)); clampView(); moved(); }
    atSeen = s.at;
    request();
  }
  return {
    el: root, top, stage, keys,
    // крючок для «Моей карты»: номера просмотренных фильмов, они подсвечиваются кольцом. Можно звать когда угодно
    setSeen(ids) {
      seenIds = new Set(ids);
      if (!m) return;
      for (let k = 0; k < m.n; k++) mark[k] = (mark[k] & 1) | (seenIds.has(m.kp[k]) ? 2 : 0);
      upload(2, mark);
      request();
    },
    // перед show(): адрес мы сами записали, повторно не применять
    wrote(at) { atSeen = at; if (wanted) wanted.at = at; },
    async show(state) {
      wanted = state;
      if (!ready) ready = load().catch((e) => { ready = null; note.textContent = ''; throw e; });
      await ready;
      if (!dead && wanted === state) apply();
    },
    async flyFilm(kp) {
      await ready;
      const k = m.at.get(kp);
      if (k === undefined) return false;
      // просили показать — временное сужение по годам уступает; отсечённого на карте нет
      if (!keep[k] && passed[k]) { setSpan(0, 0); opt.onSpan(''); }
      if (!keep[k]) {
        note.textContent = 'Этот фильм убран кнопкой «Скрыть лишнее»';
        setTimeout(() => { note.textContent = ''; }, 2600);
        return true;
      }
      pinned = k;
      want([k]);
      flyTo(m.x[k], m.y[k], 26);
      stage.focus({ preventScroll: true });
      return true;
    },
    destroy() {
      dead = true;
      cut.off(recut);
      bars.width = bars.height = 0;
      stopMotion();
      clearTimeout(settle);
      if (frame) cancelAnimationFrame(frame);
      sizer.disconnect();
      themer.disconnect();
      window.removeEventListener('resize', onResize);
      D.removeEventListener('visibilitychange', onVisible);
      dropGl();
      if (two) two.canvas.width = two.canvas.height = 0;
      over.width = over.height = 0;
      for (const c of [...cards.values(), ...spare.values()]) c.removeAttribute('src');
      cards.clear(); spare.clear(); names.clear(); asking.clear(); noPoster.clear();
      data = m = grid = lit = two = passed = keep = vis = mark = labelOk = null;
      shown = [];
      root.remove();
    },
  };
};
