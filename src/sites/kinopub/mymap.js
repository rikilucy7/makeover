//! «Моя карта»: лист #riki-base/my-map. Личный граф: отмеченные фильмы яркие, вокруг серые, связанные с ними режиссёром,
//! актёром, серией или редкой темой. Расчёт графа — mymap-graph.js (в Worker), отметки — my-films.js.
//! Раскладка силами идёт здесь, по одному шагу на кадр, и полностью останавливается, когда успокоилась. Полотно Canvas 2D,
//! рисуется только по изменению. Пока лист закрыт, ничего этого нет: закрытие отпускает Worker, картинки и холст.
//! Состояние в хеше: #riki-base/my-map/m=dir&far=60&more=1&p=quick&v=x,y,z. Строки базы — только текстом.
(function () {
  'use strict';

  const TITLE = 'Моя карта', FAR = 30, MORE_SEEN = 300;
  const COLORS = {
    dark: { group: ['#e3bd6a', '#ee86bf', '#4ea5f0', '#ff7a3d', '#63d6f5', '#2fcf9a', '#bd9cff', '#ff6b6b', '#a5d64c'], none: '#b9b2a4', grey: '#4f4a40', ring: '#8b857a', fill: '#1b1916', text: '#e6e2da', soft: '#a8a297', halo: 'rgba(9,8,7,.88)', top: '#ffd36b' },
    light: { group: ['#8a6414', '#bd4a89', '#1667b0', '#c94a0c', '#0f7fa8', '#00805c', '#6d42c4', '#c23b3b', '#5c8a0f'], none: '#6c665b', grey: '#cdc7bb', ring: '#7d766a', fill: '#ebe8e2', text: '#16140f', soft: '#565046', halo: 'rgba(245,243,239,.92)', top: '#a86400' },
  };
  const DASH = [[], [7, 5], [], [1.5, 4.5]], WIDTH = [1.6, 1.3, 3, 1.6], KIND = ['режиссёр', 'актёр', 'серия', 'тема'];
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const num = (n) => Number(n).toLocaleString('ru-RU');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hash32 = (n) => (Math.imul(n ^ (n >>> 13), 2654435761) >>> 0) / 4294967296;

  let S = null;        // всё, что живёт, пока лист открыт
  let host = null;

  // ---------- хеш ----------
  const params = () => new URLSearchParams(location.hash.slice(MY_HASH.length + 1));
  function readHash() {
    const p = params(), v = (p.get('v') || '').split(',').map(Number), far = p.get('far');
    return {
      mode: ['dir', 'act', 'theme'].includes(p.get('m')) ? p.get('m') : 'all', far: far !== null && +far >= 0 && +far <= 100 ? +far : FAR,
      more: clamp(Math.trunc(+p.get('more')) || 0, 0, 8), panel: ['quick', 'sum', 'filters'].includes(p.get('p')) ? p.get('p') : '',
      themes: p.getAll('t').slice(0, 12), view: v.length === 3 && v.every(Number.isFinite) && v[2] > 0 ? v : null,
    };
  }
  function writeHash() {
    if (!S || !location.hash.startsWith(MY_HASH)) return;
    const p = new URLSearchParams(), o = S.opt;
    if (o.mode !== 'all') p.set('m', o.mode);
    if (o.far !== FAR) p.set('far', o.far);
    if (o.more) p.set('more', o.more);
    if (o.panel && o.panel !== 'path') p.set('p', o.panel);
    for (const t of o.themes) p.append('t', t);
    if (S.touched) p.set('v', [S.view.x.toFixed(0), S.view.y.toFixed(0), S.view.z.toFixed(3)].join(','));
    const s = String(p), hash = s ? MY_HASH + '/' + s : MY_HASH;
    S.shownHash = hash;
    if (hash !== location.hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
    keep();
  }
  // место на карте для этой вкладки: раскладка после перезагрузки другая, поэтому помним ближайший к центру фильм
  const KEEP_VIEW = 'kpr:mymap';
  function keep() {
    if (!S || !S.nodes.length) return;
    const { x, y, z } = S.view;
    let near = null, best = Infinity;
    for (const n of S.nodes) { const d = (n.tx - x) ** 2 + (n.ty - y) ** 2; if (d < best) { best = d; near = n; } }
    try { sessionStorage.setItem(KEEP_VIEW, JSON.stringify({ hash: S.shownHash, picked: S.picked, touched: S.touched, z, kp: near.kp, dx: x - near.tx, dy: y - near.ty })); } catch { /* хранилище закрыто */ }
  }
  function kept() {
    try { const m = JSON.parse(sessionStorage.getItem(KEEP_VIEW)); return m && m.hash === location.hash ? m : null; } catch { return null; }
  }
  function restore(m) {
    if (!m) return;
    if (S.byKp.has(m.picked)) S.picked = m.picked;
    if (!m.touched) return;
    const n = S.byKp.get(m.kp);
    if (n && [m.z, m.dx, m.dy].every(Number.isFinite) && m.z > 0) {
      S.view = { x: n.tx + m.dx, y: n.ty + m.dy, z: clamp(m.z, .06, 8) };
      S.touched = true;
    } else { S.touched = false; fit(false); }   // того места больше нет
    request();
  }
  function leave() { if (S) { S.touched = true; writeHash(); } }

  // ---------- лист ----------
  // подписи отметки в карточке фильма
  const markText = (n) => (n.src ? ['Я это не смотрел'] : [R.icon('check', 2.5), ' Смотрел']);
  const seenText = (n) => (n.src ? [R.icon('check', 2.5), ' Вы это смотрели'] : ['Вы не смотрели']);
  const button = (cls, text, run) => {
    const b = el('button', cls);
    b.append(...[text ?? ''].flat());
    b.type = 'button';
    b.addEventListener('click', (e) => { if (e.isTrusted && S) run(e); });
    return b;
  };
  function node() {
    style();
    host = el('div', 'kp-main');
    return host;
  }
  function build() {
    const box = el('div', 'kp-page kp-page--wide kpr-mm'), head = el('div', 'kpr-mm-head');
    const back = el('a', 'kpr-mm-back'), h1 = el('h1', '', TITLE);
    back.append(R.icon('left', 2.5, '.9em'), ' База фильмов');
    back.href = BASE_HASH;
    R.sheets.link(back, BASE_HASH);
    h1.tabIndex = -1;
    const bar = el('div', 'kpr-mm-bar');
    const addB = button('kpr-pill', 'Добавить фильмы', () => panel(S.opt.panel === 'quick' ? '' : 'quick'));
    const sumB = button('kpr-pill', 'Что из этого следует', () => panel(S.opt.panel === 'sum' ? '' : 'sum'));
    const filB = button('kpr-pill', 'Фильтры', () => panel(S.opt.panel === 'filters' ? '' : 'filters'));
    const pathB = button('kpr-pill', 'Путь между фильмами', () => {
      if (S.pathFrom === null) { startPath(); return; }
      S.pathFrom = null; S.ui.toasts.textContent = ''; S.ui.pathB.classList.remove('active');
    });
    const colB = button('kpr-pill', 'Собрать из истории', () => rikiMyFilms.collect());
    colB.title = 'Собрать мои просмотренные из истории Kinopub';
    const bakB = button('kpr-pill', 'Копия', () => panel(S.opt.panel === 'backup' ? '' : 'backup'));
    bar.append(addB, colB, bakB, sumB, pathB, filB);
    head.append(back, h1, bar);

    const frame = el('div', 'kpr-mm-box'), side = el('div', 'kpr-mm-side'), stage = el('div', 'kpr-mm-stage'), canvas = el('canvas');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'application');
    stage.setAttribute('aria-label', 'Граф ваших фильмов: прокрутка, щипок, + и − меняют масштаб, перетаскивание и стрелки двигают, 0 показывает всё, V отмечает выбранный фильм');
    const hit = newTab(el('a', 'kpr-mm-hit')), check = button('kpr-mm-check', '', () => toggle(S.byKp.get(+check.dataset.kp)));
    hit.draggable = false;
    hit.tabIndex = -1;
    hit.setAttribute('aria-hidden', 'true');
    const tip = el('div', 'kpr-mm-tip'), status = el('div', 'kpr-mm-status'), collect = el('div', 'kpr-mm-collect'), note = el('div', 'kpr-mm-note'), toasts = el('div', 'kpr-mm-toasts');
    const tools = el('div', 'kpr-mm-tools'), legend = el('div', 'kpr-mm-legend');
    status.setAttribute('role', 'status');
    toasts.setAttribute('role', 'status');
    hit.hidden = check.hidden = tip.hidden = true;
    const tool = (label, title, run) => { const b = button('kpr-mm-btn', label, run); b.title = title; b.setAttribute('aria-label', title); return b; };
    tools.append(tool(R.icon('plus', 2, 18), 'Приблизить', () => flyTo(S.view.x, S.view.y, S.view.z * 1.6)), tool(R.icon('minus', 2, 18), 'Отдалить', () => flyTo(S.view.x, S.view.y, S.view.z / 1.6)),
      tool(R.icon('full', 2, 18), 'Вся карта', () => { S.touched = false; fit(true); }));
    const best = button('kpr-mm-best', 'Главный непросмотренный', nextBest);
    for (const [cls, text] of [['site', 'отмечен на Kinopub'], ['local', 'только на карте'], ['grey', 'не видели']]) { const s = el('span'); s.append(el('i', cls), text); legend.append(s); }
    stage.append(canvas, note, status, hit, check, tip, legend, best, tools, toasts);
    frame.append(side, stage);
    box.append(head, frame);
    host.replaceChildren(box);
    return { box, frame, side, stage, canvas, hit, check, tip, status, collect, note, toasts, legend, best, h1, addB, colB, bakB, sumB, filB, pathB, tools };
  }

  function start() {
    const ui = build();
    S = {
      ui, ctx: ui.canvas.getContext('2d'), opt: readHash(), nodes: [], edges: [], groups: [], byKp: new Map(), data: null,
      clusters: new Map(), moving: false, route: null, pathFrom: null, posters: new Map(), loading: 0, view: { x: 0, y: 0, z: 1 }, w: 0, h: 0, dpr: 1, frame: 0,
      hover: -1, picked: -1, lit: null, touched: false, fly: null, glide: null, dragNode: null, dead: false, engine: null, turn: 0,
      deny: null, denyKey: '', offered: [], quick: [], bestAt: 0, quickBusy: false, dark: true, shownHash: location.hash, anim: 0,
      undo: null, saved: kept(),
    };
    if (S.opt.view) { [S.view.x, S.view.y, S.view.z] = S.opt.view; S.touched = true; }
    rikiBackup.touch(true);   // открытие карты: сегодняшний снимок, если его ещё нет
    listen();
    theme();
    size();
    ui.note.textContent = 'Открываю карту…';
    refresh({ first: true });
    rikiViews().mount(viewsApi());
  }
  // то, что «Полкам», «Таблице» и остальным видам (mymap-views.js) нужно от карты
  const viewsApi = () => ({
    S: () => S, ask, deny, buried, refresh, flyTo, request, panel, toggle,
    // карточка фильма одна: рисуем её в чужую коробку
    card: (box, n) => { const tip = S.ui.tip; S.ui.tip = box; try { card(n); } finally { S.ui.tip = tip; } },
  });

  // ---------- расчёт ----------
  const engineOf = () => S.engine || (S.engine = engine(true).catch((e) => { if (S) S.engine = null; throw e; }));
  const ask = async (op, arg) => (await engineOf()).ask(op, arg);
  async function deny() {
    const key = cutKey();
    if (S.denyKey === key && S.deny) return S.deny;
    if (!S.table) S.table = await ask('graph', { table: true, entries: [] });
    S.deny = S.table.filter((f) => !cut.passes(f)).map((f) => f.kp);
    S.denyKey = key;
    return S.deny;
  }
  function buried() {
    const g = R.gm('cat.'), out = [];
    for (const k of g.GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = g.GM_getValue(k);
      if (x && !x.off && x.title) out.push(...String(x.title).split(' / '), ...String(x.sub || '').split(' / '));
    }
    return out;
  }
  async function refresh(how = {}) {
    const me = S, turn = ++me.turn;
    try {
      const mine = rikiMyFilms.all();
      const denied = await deny();
      if (S !== me || turn !== me.turn) return;
      const seen = mine.entries.length, more = me.opt.more;
      const data = await ask('graph', {
        entries: mine.entries, mode: me.opt.mode, far: me.opt.far, themes: me.opt.themes, deny: denied, skip: buried(), absent: absent(),
        maxSeen: MORE_SEEN * (1 + more), maxGrey: clamp(Math.round(seen * 1.8) + 16, 36, 130) + 100 * more,
        keep: me.nodes.filter((n) => !n.src).map((n) => n.kp), show: me.route ? me.route.map((x) => x.kp) : me.want || [], focus: how.focus || 0, hold: how.hold ? [how.hold] : [],
      });
      if (S !== me || turn !== me.turn) return;
      me.data = data;
      me.serials = mine.serials;
      me.ui.note.textContent = '';
      apply(data, how);
      if (how.first) {
        restore(me.saved);
        if (!data.matched && !me.opt.panel) me.opt.panel = 'quick';
        paintPanel();
      } else if (me.opt.panel === 'sum') paintPanel();
      paintStatus();
      rikiViews().update();
    } catch (e) {
      if (S !== me || turn !== me.turn) return;
      console.info('[Kinopub: моя карта]', e.message || e);
      me.ui.note.replaceChildren(el('p', '', 'База фильмов не загрузилась. Проверьте интернет или блокировщик.'),
        button('btn btn-primary', 'Повторить', () => { S.ui.note.textContent = 'Открываю карту…'; db.retry().then(() => refresh({ first: true })); }));
      rikiViews().update();
    }
  }

  // новые данные: знакомые скопления и ячейки остаются на месте, новое укладывается рядом (mymap-layout.js)
  function apply(data, how) {
    const old = S.byKp, fresh = !old.size, now = performance.now();
    const nodes = data.nodes.map((n) => {
      const was = old.get(n.kp);
      return was ? Object.assign(was, n) : Object.assign({}, n, { x: NaN, y: NaN, vx: 0, vy: 0, born: 0, pop: 0, pin: null });
    });
    // фильм, который человек только что отметил или снял: остаётся на месте
    const anchor = old.get(how.focus || how.hold);
    for (const n of nodes) { n.near = new Set(); n.home = null; if (n.kp !== S.hover) n.geo = undefined; }
    S.nodes = nodes;
    S.byKp = new Map(nodes.map((n) => [n.kp, n]));
    S.groups = data.groups;
    S.edges = data.edges.map(([a, b, type, label, w]) => ({ a: nodes[a], b: nodes[b], type, label, w, main: false, show: true, bend: hash32(nodes[a].kp + nodes[b].kp) > .5 ? 1 : -1 }));
    for (const e of S.edges) { e.a.near.add(e.b); e.b.near.add(e.a); }
    // у каждого серого один «свой» фильм: вокруг него он и держится, остальные связи видны по наведению
    for (const e of S.edges) {
      for (const [g, m] of [[e.a, e.b], [e.b, e.a]]) {
        if (g.src || !m.src) continue;
        if (!g.home || (g.home.group !== g.group && m.group === g.group)) { g.home = m; g.homeEdge = e; }
      }
    }
    for (const n of nodes) if (!n.src && n.home) n.homeEdge.main = true;
    for (const n of nodes) {
      const m = n.src ? n : n.home;
      n.cl = m && m.group >= 0 ? 'g' + data.groups[m.group].label : 'n' + (m || n).kp;
    }
    // связей между скоплениями показываем только самые сильные, иначе они сплетаются в ком
    const cross = S.edges.filter((e) => e.a.src && e.b.src && e.a.cl !== e.b.cl).sort((a, b) => b.w - a.w);
    const mine = nodes.filter((n) => n.src).length;
    cross.forEach((e, i) => { e.show = i < Math.max(30, Math.round(mine * .14)); });
    if (!S.byKp.has(S.picked)) S.picked = -1;
    if (!S.byKp.has(S.hover)) S.hover = -1;

    S.ctx.font = `800 ${S.w < 600 ? 12 : 15}px ${FONT}`;
    if (fresh) S.born = now;
    lay();
    // сдвигаем всё его скопление так, чтобы сам он не поехал; соседи подтянутся пружинами
    const kept = anchor && S.byKp.get(anchor.kp);
    if (kept && Number.isFinite(kept.x)) {
      const dx = kept.x - kept.tx, dy = kept.y - kept.ty, c = S.clusters.get(kept.cl);
      for (const n of nodes) if (n.cl === kept.cl && !n.pin) { n.tx += dx; n.ty += dy; }
      if (c) { c.x += dx; c.y += dy; }
      kept.tx = kept.x; kept.ty = kept.y; kept.vx = kept.vy = 0;
      S.touched = true;
    }
    // серый на пути без своего фильма встаёт между соседями по цепочке
    if (S.route) {
      for (let i = 1; i + 1 < S.route.length; i++) {
        const n = S.byKp.get(S.route[i].kp), a = S.byKp.get(S.route[i - 1].kp), b = S.byKp.get(S.route[i + 1].kp);
        if (n && a && b && !n.src && !n.home && !n.pin) { n.tx = (a.tx + b.tx) / 2; n.ty = (a.ty + b.ty) / 2; }
      }
    }
    // первое открытие в жизни: карта зажигается по одному
    const ignite = fresh && !reduce.matches && nodes.length && !GM_getValue('mm.lit');
    if (ignite) GM_setValue('mm.lit', 1);
    let i = 0;
    const order = [...nodes].filter((n) => !n.born).sort((a, b) => b.src - a.src || a.group - b.group || a.year - b.year);
    for (const n of order) {
      const gap = reduce.matches ? 0 : ignite ? (n.src ? Math.min(60, 1800 / Math.max(data.shown, 1)) : 9) : fresh ? 1.5 : 70;
      n.born = now + i; i += gap;
      if (!fresh && !reduce.matches) n.pop = n.born;
    }
    for (const n of nodes) {
      if (Number.isFinite(n.x)) continue;
      const c = S.clusters.get(n.cl);
      if (reduce.matches) { n.x = n.tx; n.y = n.ty; } else if (!fresh && n.home && Number.isFinite(n.home.x)) { n.x = n.home.x; n.y = n.home.y; } else {
        n.x = c.x + (n.tx - c.x) * .55; n.y = c.y + (n.ty - c.y) * .55;
      }
    }
    S.moving = true;
    if (reduce.matches) { for (const n of nodes) { n.x = n.tx; n.y = n.ty; } S.moving = false; }
    if (!S.touched) fit(false);
    lightUp();
    request();
  }

  function lay() {
    S.ctx.font = `800 ${S.w < 600 ? 12 : 15}px ${FONT}`;
    S.clusters = rikiMyLayout(S.nodes, { prev: S.clusters, w: S.w, h: S.h, measure: (cl) => (cl[0] === 'g' ? S.ctx.measureText(cl.slice(1)).width : 0) });
    S.laid = S.w / Math.max(S.h, 1);
  }

  // ---------- движение ----------
  // каждый пружинит к своему месту; за перетаскиваемым чуть тянутся связанные. Дошли все — расчёт окончен
  function step() {
    const drag = S.dragNode;
    let moving = false;
    for (const n of S.nodes) {
      if (n === drag) continue;
      let tx = n.tx, ty = n.ty;
      // соседи тянутся за перетаскиваемым пружинами, соседи соседей слабее
      if (drag) {
        const k = drag.near.has(n) ? .45 : [...n.near].some((m) => drag.near.has(m)) ? .15 : 0;
        tx += (drag.x - drag.tx) * k; ty += (drag.y - drag.ty) * k;
      }
      const dx = tx - n.x, dy = ty - n.y;
      n.vx = (n.vx + dx * .09) * .7;
      n.vy = (n.vy + dy * .09) * .7;
      n.x += n.vx; n.y += n.vy;
      if (Math.abs(dx) + Math.abs(dy) > .4 || Math.abs(n.vx) + Math.abs(n.vy) > .1) moving = true;
      else { n.x = tx; n.y = ty; n.vx = n.vy = 0; }
    }
    S.moving = moving;
  }

  // ---------- вид ----------
  const toScreen = (n) => [(n.x - S.view.x) * S.view.z + S.w / 2, (n.y - S.view.y) * S.view.z + S.h / 2];
  const toWorld = (sx, sy) => [(sx - S.w / 2) / S.view.z + S.view.x, (sy - S.h / 2) / S.view.z + S.view.y];
  function fit(smooth) {
    if (!S.nodes.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const n of S.nodes) { x0 = Math.min(x0, n.tx - 20); x1 = Math.max(x1, n.tx + 20); y0 = Math.min(y0, n.ty - 30); y1 = Math.max(y1, n.ty + 30); }
    const narrow = S.w < 600, z = clamp(Math.min((S.w - (narrow ? 16 : 70)) / (x1 - x0 || 1), (S.h - (narrow ? 120 : 104)) / (y1 - y0 || 1)), .06, 1.8);
    // сверху названия скоплений и строка состояния
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2 - 6 / z;
    if (smooth) flyTo(x, y, z, true);
    else { Object.assign(S.view, { x, y, z }); request(); }
  }
  function flyTo(x, y, z, auto) {
    if (!auto) S.touched = true;
    S.glide = null;
    z = clamp(z, .1, 8);
    if (reduce.matches) { Object.assign(S.view, { x, y, z }); S.fly = null; request(); writeHash(); return; }
    S.fly = { t0: performance.now(), ms: 650, from: { ...S.view }, to: { x, y, z } };
    request();
  }
  function zoomAt(sx, sy, factor) {
    const [x, y] = toWorld(sx, sy);
    S.view.z = clamp(S.view.z * factor, .1, 8);
    S.view.x = x - (sx - S.w / 2) / S.view.z;
    S.view.y = y - (sy - S.h / 2) / S.view.z;
    S.touched = true;
  }
  function size() {
    const { box, frame, stage, canvas } = S.ui;
    const above = frame.getBoundingClientRect().top + window.scrollY;
    frame.style.height = Math.max(420, Math.floor(window.innerHeight - above - below(frame))) + 'px';
    box.classList.toggle('kpr-mm--narrow', window.innerWidth < 720);
    const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === S.w && h === S.h && dpr === S.dpr) return;
    S.w = w; S.h = h; S.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // место узнаётся не сразу: пока карта только открылась, раскладываем заново под настоящую форму
    if (S.nodes.length && !S.touched && !S.opt.panel && performance.now() - S.born < 2500 && Math.abs(Math.log(w / Math.max(h, 1) / S.laid)) > .25) {
      S.clusters = new Map();
      lay();
      for (const n of S.nodes) { n.x = n.tx; n.y = n.ty; }
    }
    if (!S.touched) fit(false);
    request();
  }
  function theme() {
    S.dark = D.documentElement.getAttribute('data-bs-theme') !== 'light';
    S.ui.frame.classList.toggle('kpr-mm--light', !S.dark);
    request();
  }

  // ---------- постеры ----------
  // маленькие копии: большая картинка отпускается сразу; серым — обесцвеченная
  function poster(kp) {
    let p = S.posters.get(kp);
    if (p) { S.posters.delete(kp); S.posters.set(kp, p); return p; }
    if (S.loading >= 6) return null;
    p = { color: null, grey: null };
    S.posters.set(kp, p);
    S.loading++;
    const img = posterImg(), me = S;
    const done = () => { img.onload = img.onerror = null; img.removeAttribute('src'); if (S === me) { me.loading--; request(); } };
    img.onload = () => {
      if (S === me && !(img.naturalWidth === 208 && img.naturalHeight === 304)) {
        p.color = D.createElement('canvas');
        p.color.width = 96; p.color.height = 144;
        p.color.getContext('2d').drawImage(img, 0, 0, 96, 144);
      }
      done();
    };
    img.onerror = done;
    img.src = posterSrc(kp);
    for (const [k, v] of S.posters) { if (S.posters.size <= 520) break; if (v.color) v.color.width = v.color.height = 0; if (v.grey) v.grey.width = v.grey.height = 0; S.posters.delete(k); }
    return p;
  }
  function greyOf(p) {
    if (!p.grey) {
      p.grey = D.createElement('canvas');
      p.grey.width = 96; p.grey.height = 144;
      const c = p.grey.getContext('2d');
      c.filter = 'grayscale(1) contrast(.9)';
      c.drawImage(p.color, 0, 0);
    }
    return p.grey;
  }

  // ---------- рисование ----------
  function request() { if (S && !S.frame && !S.dead && !D.hidden && !S.away) S.frame = requestAnimationFrame(render); }
  const colorOf = (n, c) => { const k = S.clusters.get(n.cl); return k && (n.src || n.home) ? c.group[k.color % c.group.length] : c.none; };
  // постеры появляются разом: свои и лучшие серые на одном масштабе, остальные серые ближе. Дальше точки
  const own = (n) => n.geo ?? n.src;   // каким он был нарисован под рукой: от этого зависят размер и место галочки
  const isPoster = (n) => S.view.z >= (S.w < 600 ? .4 : .46) * (own(n) || n.rank < 8 || (S.route && S.route.some((x) => x.kp === n.kp)) ? 1 : 2.8);
  // радиус на экране (постер: половина ширины); размеры в мире заданы раскладкой и наложений не дают
  const radius = (n) => (isPoster(n) ? (own(n) ? 20 : n.rank < 8 ? 17 : 10) * S.view.z
    : own(n) ? Math.max(3.2, 18 * S.view.z) : n.rank < 8 ? Math.max(3, 13 * S.view.z) : Math.max(1.4, 7 * S.view.z));
  // что под узлом занято: [x, y, w, h]
  const rect = (n) => {
    const [x, y] = toScreen(n), r = radius(n);
    return isPoster(n) ? [x - r, y - r * 1.5, r * 2, r * 3] : [x - r, y - r, r * 2, r * 2];
  };
  function lightUp() {
    const k = S.hover >= 0 ? S.hover : S.picked, n = S.byKp.get(k);
    const set = (list) => new Set(list.map((x) => S.byKp.get(x)).filter(Boolean));
    if (n) S.lit = new Set([n, ...n.near]);
    else if (S.route) S.lit = set(S.route.map((x) => x.kp));
    else if (S.mark) S.lit = set(S.mark);
    else S.lit = null;
  }
  function render(now) {
    S.frame = 0;
    if (S.dead || !S.w) return;
    let again = false;
    if (S.moving) { step(); again = true; }
    if (S.fly) {
      const f = S.fly, t = clamp((now - f.t0) / f.ms, 0, 1), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      S.view.x = f.from.x + (f.to.x - f.from.x) * e;
      S.view.y = f.from.y + (f.to.y - f.from.y) * e;
      S.view.z = Math.exp(Math.log(f.from.z) + (Math.log(f.to.z) - Math.log(f.from.z)) * e);
      if (t >= 1) { S.fly = null; writeHash(); } else again = true;
    }
    if (S.glide) {
      const g = S.glide, dt = Math.min(50, now - g.t);
      g.t = now;
      S.view.x -= g.vx * dt / S.view.z; S.view.y -= g.vy * dt / S.view.z;
      const slow = Math.exp(-dt / 280);
      g.vx *= slow; g.vy *= slow;
      if (Math.hypot(g.vx, g.vy) < .02) { S.glide = null; writeHash(); } else again = true;
    }
    lightUp();
    if (paint(now)) again = true;
    placeOverlay();
    if (again) request();
  }
  // плавная дуга: опорная точка сбоку от середины
  function curve(a, b, bend) {
    const [x0, y0] = toScreen(a), [x1, y1] = toScreen(b);
    return [x0, y0, (x0 + x1) / 2 - (y1 - y0) * .16 * bend, (y0 + y1) / 2 + (x1 - x0) * .16 * bend, x1, y1];
  }
  const middle = ([x0, y0, cx, cy, x1, y1]) => [x0 * .25 + cx * .5 + x1 * .25, y0 * .25 + cy * .5 + y1 * .25];
  function stroke(ctx, p) {
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]);
    ctx.stroke();
  }
  function paint(now) {
    const c = COLORS[S.dark ? 'dark' : 'light'], ctx = S.ctx, { w, h, lit } = S;
    let moving = false;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const shown = (n) => (reduce.matches ? 1 : clamp((now - n.born) / 320, 0, 1));
    const focus = S.byKp.get(S.hover >= 0 ? S.hover : S.picked);
    const many = S.nodes.length > 160, scale = clamp(S.view.z * 1.3, .5, 1.6);
    // связи: дальние между скоплениями бледнее, внутри скопления яркие и толще по силе, нити к серым тонкие
    ctx.lineCap = 'round';
    for (const pass of [0, 1, 2]) {
      for (const e of S.edges) {
        const both = !!e.a.src && !!e.b.src, inside = e.a.cl === e.b.cl;
        const on = !!focus && (e.a === focus || e.b === focus);
        const kind = on ? 2 : both && !inside ? 0 : 1;
        if (kind !== pass || (!on && (both ? !e.show : !e.main))) continue;
        const va = Math.min(shown(e.a), shown(e.b));
        if (va < 1) moving = true;
        if (va <= 0) continue;
        const p = curve(e.a, e.b, e.bend);
        if (Math.max(p[0], p[4]) < -40 || Math.min(p[0], p[4]) > w + 40 || Math.max(p[1], p[5]) < -40 || Math.min(p[1], p[5]) > h + 40) continue;
        const dim = lit && !on;
        ctx.globalAlpha = va * (dim ? .05 : on ? .95 : both ? (inside ? (S.view.z > 1 ? .6 : S.dark ? .85 : .75) : many ? .14 : (S.dark ? .42 : .4)) : (S.dark ? .48 : .55));
        ctx.strokeStyle = colorOf(e.a.src ? e.a : e.b, c);
        ctx.lineWidth = (both ? (inside ? clamp(1.4 + e.w / 8, 1.6, 4) : clamp(1 + e.w / 12, 1.2, 2.6)) : 1.1) * (on ? 1.4 : 1) * Math.min(scale, 1.15);
        ctx.setLineDash(DASH[e.type]);
        stroke(ctx, p);
      }
    }
    ctx.setLineDash([]);
    // путь между двумя фильмами
    if (S.route) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c.top;
      ctx.lineWidth = 4;
      for (let i = 1; i < S.route.length; i++) {
        const a = S.byKp.get(S.route[i - 1].kp), b = S.byKp.get(S.route[i].kp);
        if (a && b) stroke(ctx, curve(a, b, 1));
      }
    }
    // узлы: серые под яркими, выбранный сверху
    const order = [...S.nodes].sort((a, b) => (a === focus) - (b === focus) || a.src - b.src);
    // постеров за кадр не больше, чем держит кэш: иначе они вытесняли бы друг друга без конца
    let used = 0;
    for (const n of order) {
      const v = shown(n);
      if (v < 1) moving = true;
      if (v <= 0) continue;
      let [x, y] = toScreen(n), r = radius(n);
      if (x < -60 || x > w + 60 || y < -90 || y > h + 90) continue;
      const pop = n.pop && !reduce.matches ? (now - n.pop) / 900 : 1;
      if (pop < 1) moving = true;
      if (pop >= 0 && pop < 1) r *= 1 + .5 * Math.sin(Math.PI * Math.min(1, pop * 1.6)) * (1 - pop);
      const big = isPoster(n), alpha = v * (lit && !lit.has(n) ? .16 : 1), col = colorOf(n, c), top = !n.src && n.rank < 8;
      // свечение своих
      if (n.src && S.dark && big) {
        const g = ctx.createRadialGradient(x, y, r * .5, x, y, r * 2.6);
        g.addColorStop(0, col + '40'); g.addColorStop(1, col + '00');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 7); ctx.fill();
      }
      if (pop >= 0 && pop < 1) {
        ctx.globalAlpha = (1 - pop) * alpha;
        ctx.strokeStyle = n.src ? col : c.ring;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r + 40 * pop, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      const p = big && used < 480 ? (used++, poster(n.kp)) : null;
      const path = () => {
        ctx.beginPath();
        if (big) ctx.roundRect(x - r, y - r * 1.5, r * 2, r * 3, Math.min(10, r * .22));
        else ctx.arc(x, y, r, 0, 7);
      };
      path();
      ctx.fillStyle = n.src ? col : big ? c.fill : c.grey;
      ctx.fill();
      if (p && p.color) {
        ctx.save();
        path(); ctx.clip();
        ctx.drawImage(n.src ? p.color : greyOf(p), x - r, y - r * 1.5, r * 2, r * 3);
        if (!n.src) { ctx.globalAlpha = alpha * (S.dark ? .42 : .35); ctx.fillStyle = c.fill; ctx.fillRect(x - r, y - r * 1.5, r * 2, r * 3); }
        ctx.restore();
        ctx.globalAlpha = alpha;
      } else if (big && r >= 18) {
        ctx.fillStyle = n.src ? '#111' : c.soft;
        ctx.font = `700 ${Math.min(12, r * .42)}px ${FONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        wrap(ctx, n.ru || n.orig, r * 1.8, 4).forEach((s, i, a) => ctx.fillText(s, x, y + (i - (a.length - 1) / 2) * Math.min(14, r * .5)));
      }
      path();
      if (n.src) {
        // своё: постер в рамке цвета скопления; не на сайте — пунктиром. Точкой — только пунктир, когда его видно
        const onSite = n.site === 1;
        if (big || (!onSite && r >= 6)) {
          ctx.lineWidth = big ? 2.5 : 1.5;
          ctx.strokeStyle = big ? col : S.dark ? '#fff' : '#1b1b22';
          if (!onSite) ctx.setLineDash([4, 3.5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (big && (n.site === 2 || n.site === 3)) badge(ctx, x + r, y - r * 1.5, '?', c);
      } else {
        ctx.lineWidth = top ? 2 : 1;
        ctx.strokeStyle = top ? c.top : c.ring;
        ctx.stroke();
        if (top && big) {
          ctx.globalAlpha = alpha * .45;
          ctx.beginPath();
          ctx.roundRect(x - r - 3, y - r * 1.5 - 3, r * 2 + 6, r * 3 + 6, Math.min(12, r * .3));
          ctx.stroke();
        }
      }
    }
    labels(ctx, c, focus, shown);
    ctx.globalAlpha = 1;
    return moving || S.nodes.some((n) => n.pop && now - n.pop < 900);
  }
  function badge(ctx, x, y, text, c) {
    ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = c.top; ctx.fill();
    ctx.fillStyle = S.dark ? '#111' : '#fff'; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + .5);
  }
  function wrap(ctx, text, width, lines) {
    const out = [];
    let cur = '';
    for (const word of String(text).split(' ')) {
      const next = cur ? cur + ' ' + word : word;
      if (ctx.measureText(next).width <= width || !cur) cur = next; else { out.push(cur); cur = word; }
    }
    out.push(cur);
    return out.slice(0, lines);
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, Math.max(1, n - 1)).trimEnd() + '…' : s);
  function labels(ctx, c, focus, shown) {
    const boxes = [], { w, h } = S, z = S.view.z, narrow = w < 600;
    const free = (x, y, bw, bh) => {
      for (const b of boxes) if (x < b[0] + b[2] && b[0] < x + bw && y < b[1] + b[3] && b[1] < y + bh) return false;
      boxes.push([x, y, bw, bh]);
      return true;
    };
    const write = (text, x, y, font, px, color, alpha, force) => {
      ctx.font = font;
      const tw = ctx.measureText(text).width;
      if (!force && (x - tw / 2 < 2 || x + tw / 2 > w - 2 || y < 8 || y > h - 8)) return false;
      if (!free(x - tw / 2 - 2, y - px * .65, tw + 4, px * 1.3) && !force) return false;
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = c.halo; ctx.strokeText(text, x, y);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
      return true;
    };
    // свои фильмы подписями не закрываем
    for (const n of S.nodes) if (n.src || n === focus) boxes.push(rect(n));
    const name = (n) => n.ru || n.orig;
    if (focus) {
      const said = new Set();
      for (const e of S.edges) {
        if (e.a !== focus && e.b !== focus) continue;
        const other = e.a === focus ? e.b : e.a, [ox, oy, ow, oh] = rect(other), [mx, my] = middle(curve(e.a, e.b, e.bend));
        write(clip(name(other), 26), ox + ow / 2, oy + oh + 9, `700 12px ${FONT}`, 12, c.text, 1);
        // одинаковую причину на всех лучах не повторяем
        if (!said.has(e.label) && write(clip(e.label, narrow ? 28 : 46), mx, my, `600 11px ${FONT}`, 11, colorOf(other.src ? other : focus, c), 1)) said.add(e.label);
      }
      const [x, y, bw, bh] = rect(focus);
      write(clip(name(focus), 36), x + bw / 2, y + bh + 10, `800 13px ${FONT}`, 13, c.text, 1, true);
    } else if (S.route) {
      for (let i = 0; i < S.route.length; i++) {
        const n = S.byKp.get(S.route[i].kp);
        if (!n) continue;
        const [x, y, bw, bh] = rect(n);
        write(clip(name(n), 30), x + bw / 2, y + bh + 10, `800 13px ${FONT}`, 13, c.text, 1, true);
        const prev = i && S.byKp.get(S.route[i - 1].kp);
        if (prev) { const [mx, my] = middle(curve(prev, n, 1)); write(clip(S.route[i].label, narrow ? 28 : 46), mx, my, `700 12px ${FONT}`, 12, c.top, 1, true); }
      }
    }
    // названия скоплений: над своим скоплением, где раскладка оставила под них место
    const px = narrow ? 12 : clamp(12 + z * 6, 13, 19);
    for (const g of [...S.clusters.values()].sort((a, b) => b.src - a.src || b.all - a.all)) {
      if (g.key[0] !== 'g' || !g.src) continue;
      const x = (g.x - S.view.x) * z + w / 2, y = (g.y - g.R - S.view.y) * z + h / 2;
      const color = c.group[g.color % c.group.length], alpha = focus || S.route ? .25 : 1;
      for (const dy of [-px * .5, px * .8, -px * 1.8, px * 2.1]) if (write(g.key.slice(1), x, y + dy, `800 ${px}px ${FONT}`, px, color, alpha)) break;
    }
    // названия фильмов: когда постер достаточно крупный, чтобы подпись поместилась под ним
    const few = S.nodes.filter((n) => n.src).length <= 14;
    const list = S.nodes.filter((n) => shown(n) >= 1 && (!S.lit || S.lit.has(n)) && n !== focus && !S.route
      && z >= (n.src ? (few ? .7 : 1) : n.rank < 8 ? 1 : 2)).sort((a, b) => b.src - a.src || a.rank - b.rank);
    let count = 0;
    for (const n of list) {
      const [x, y, bw, bh] = rect(n);
      const top = !n.src && n.rank < 8;
      if (write(clip(name(n), Math.min(30, Math.floor(70 * z / 6))), x + bw / 2, y + bh + 9, `${top ? 700 : 500} 11px ${FONT}`, 11, top ? c.top : n.src ? c.text : c.soft, 1) && ++count > 80) break;
    }
  }

  // ---------- карточка и отметка ----------
  const SITE = { 0: 'отмечено только здесь', 1: 'отмечено на Kinopub', 2: 'отмечено только здесь: на Kinopub не нашёлся', 3: 'отмечено только здесь: не отправилось на Kinopub' };
  const stateOf = (n) => (n.keys && n.keys.some((k) => rikiMyFilms.busy(k)) ? 'отправляю на Kinopub…' : SITE[n.site || 0]);
  const HISTORY = 'Kinopub добавит их в историю сегодняшним днём';
  const onlyHere = () => !!GM_getValue('mm.local');   // выбор «Только на карте» запоминается
  function card(n) {
    const { tip } = S.ui;
    const img = posterImg(), text = el('div', 'kpr-mm-tip-text'), acts = el('div', 'kpr-mm-tip-acts');
    img.src = posterSrc(n.kp);
    text.append(el('b', '', n.ru || n.orig), el('span', 'kpr-mm-sub', [n.year, n.ru && n.orig !== n.ru ? n.orig : ''].filter(Boolean).join(' · ')));
    if (n.genres.length) text.append(el('span', 'kpr-mm-sub', n.genres.join(', ')));
    const why = el('div', 'kpr-mm-why');
    if (n.why.length) why.append(el('span', 'kpr-mm-label', n.src ? `Связан с вашими: ${n.deg}` : `Почему он здесь: связан с вашими (${n.deg})`));
    for (const [a, b] of n.why) { const p = el('p'); p.append(el('b', '', a), ' — ' + b); why.append(p); }
    const film = { kp: n.kp, ru: n.ru, orig: n.orig, year: n.year };
    const open = newTab(el('a', 'btn btn-secondary btn-sm', 'Открыть'));
    open.href = searchHref(film);
    open.addEventListener('click', leave);
    const mark = button('btn btn-sm ' + (n.src ? 'btn-secondary' : 'btn-primary'), markText(n), () => toggle(n));
    let choice = null;
    if (!n.src) {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = onlyHere();
      const hint = () => { mark.title = box.checked ? '' : 'Kinopub добавит фильм в историю сегодняшним днём'; };
      box.addEventListener('change', () => { GM_setValue('mm.local', box.checked ? 1 : 0); hint(); });
      hint();
      choice = el('label', 'kpr-mm-local');
      choice.append(box, document.createTextNode(' Только на карте'));
    }
    acts.append(mark, open, button('btn btn-secondary btn-sm kpr-mm-from', 'Путь отсюда', () => startPath(n)));
    // постер может не прийти: место под него держит обёртка
    const pic = el('span', 'kpr-mm-tip-pic');
    pic.append(img);
    // первым делом: смотрел человек этот фильм или карта его предлагает
    const seen = el('div', 'kpr-mm-seen' + (n.src ? ' kpr-mm-seen--on' : ''));
    const word = el('b');
    word.append(...seenText(n));
    seen.append(word);
    if (n.src) seen.append(el('span', 'kpr-mm-sub kpr-mm-site kpr-mm-site--' + (n.site || 0), stateOf(n)));
    if (n.src && n.as) seen.append(el('span', 'kpr-mm-sub kpr-mm-as', 'На Kinopub: ' + n.as.filter(Boolean).join(', ')));
    // строка сайта есть всегда: ответ не сдвигает кнопки под курсором
    seen.append(el('span', 'kpr-mm-sub kpr-mm-onsite', siteLine(n)));
    tip.replaceChildren(seen, pic, text, why);
    if (n.src) {
      if (n.site !== 1 && n.keys && !n.keys.some((k) => rikiMyFilms.busy(k))) {
        why.append(button('btn btn-secondary btn-sm', n.site === 3 || n.site === 2 ? 'Повторить' : 'Отметить на Kinopub', () => { rikiMyFilms.queue(n.keys); card(n); placeOverlay(); }));
      }
    }
    tip.append(acts);
    if (choice) acts.append(choice);
    tip.dataset.kp = n.kp;
  }
  function siteLine(n) {
    const there = rikiMyFilms.onSite(n.kp);
    if (!there) return S.asking === n.kp ? 'Проверяю на Kinopub…' : '';
    return /есть, просмотрен/.test(there) ? 'На Kinopub уже отмечен просмотренным' : there;
  }
  // состояние открытой карточки поменялось (ответ сайта, очередь): правим надписи, ничего не переставляя
  function patchCard(n) {
    const { tip } = S.ui, seen = tip.querySelector('.kpr-mm-seen'), mark = tip.querySelector('.kpr-mm-tip-acts > button');
    if (!seen || !mark) return;
    seen.classList.toggle('kpr-mm-seen--on', !!n.src);
    seen.querySelector('b').replaceChildren(...seenText(n));
    seen.querySelector('.kpr-mm-onsite').textContent = siteLine(n);
    const state = seen.querySelector('.kpr-mm-site');
    if (state) state.textContent = stateOf(n);
    mark.replaceChildren(...markText(n));
    mark.classList.toggle('btn-primary', !n.src);
    mark.classList.toggle('btn-secondary', !!n.src);
    const choice = tip.querySelector('.kpr-mm-local'), open = tip.querySelector('.kpr-mm-tip-acts > a');
    if (choice) choice.style.visibility = n.src ? 'hidden' : '';
    if (open) open.href = searchHref(n);   // номер на сайте мог только что найтись
  }
  // задержались на фильме полсекунды: один раз спросить сайт, есть ли он там и просмотрен ли
  function lookAt(n) {
    const kp = n ? n.kp : 0;
    if (S.looked === kp) return;
    S.looked = kp;
    clearTimeout(S.lookTimer);
    S.asking = n && !rikiMyFilms.onSite(n.kp) ? n.kp : 0;
    if (!n) return;
    const me = S;
    S.lookTimer = setTimeout(async () => {
      await rikiMyFilms.check({ kp: n.kp, ru: n.ru, orig: n.orig, year: n.year });
      if (S !== me) return;
      if (S.asking === n.kp) S.asking = 0;
      request();
    }, 500);
  }
  function placeOverlay() {
    const { tip, hit, check } = S.ui, n = S.byKp.get(S.hover >= 0 ? S.hover : S.picked);
    if (!n || S.dragNode || S.glide || S.fly) { tip.hidden = hit.hidden = check.hidden = true; tip.dataset.kp = ''; lookAt(null); return; }
    lookAt(n);
    const v = `${n.src}.${n.site}.${stateOf(n)}.${siteLine(n)}`;
    if (tip.dataset.kp !== String(n.kp)) card(n); else if (tip.dataset.v !== v) patchCard(n);
    tip.dataset.v = v;
    const [x, y, w, h] = rect(n), touch = S.picked === n.kp && S.hover < 0;
    hit.href = searchHref(n);
    hit.hidden = false;
    hit.style.cssText = `left:${x - 3}px;top:${y - 3}px;width:${w + 6}px;height:${h + 6}px`;
    check.hidden = false;
    // щелчок отмечает тот фильм, у которого галочка нарисована, даже если наведение уже сменилось
    check.dataset.kp = n.kp;
    check.classList.toggle('on', !!n.src);
    if (!check.firstChild) check.append(R.icon('check', 2.5, 16));
    check.title = n.src ? 'Я это не смотрел (V)' : 'Смотрел (V)';
    check.setAttribute('aria-label', n.src ? 'Я это не смотрел' : 'Смотрел');
    // у мелкой точки галочка стоит в стороне: щелчок по фильму не должен его отмечать
    check.style.left = x + w - (w < 30 ? -4 : 6) + 'px';
    check.style.top = y - (w < 30 ? 30 : 22) + 'px';
    tip.hidden = false;
    tip.classList.toggle('kpr-mm-tip--touch', touch);
    if (S.w < 600) { tip.style.left = tip.style.top = ''; return; }
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = x + w + 26 + tw > S.w ? x - tw - 14 : x + w + 26;
    tip.style.left = clamp(left, 6, Math.max(6, S.w - tw - 6)) + 'px';
    tip.style.top = clamp(y - 10, 6, Math.max(6, S.h - th - 6)) + 'px';
  }
  function toast(text, undo) {
    const t = el('div', 'kpr-mm-toast'), me = S;
    t.append(el('span', '', text));
    if (undo) t.append(button('btn btn-secondary btn-sm', 'Вернуть', () => { t.remove(); undo(); }));
    me.ui.toasts.replaceChildren(t);
    clearTimeout(me.toastTimer);
    me.toastTimer = setTimeout(() => t.remove(), 7000);
  }
  // поставить или снять «смотрел». Из быстрого старта (local) на сайт не уходит
  function toggle(n, local = onlyHere()) {
    if (!n) return;
    const name = `${n.ru || n.orig} (${n.year})`;
    // состояние сменилось само меньше секунды назад: человек целился в прежнюю надпись
    if (n.flipped && performance.now() - n.flipped < 700 && !!n.src !== !!n.was) {
      toast(n.src ? `Уже отмечен: ${name}` : `Отметку только что сняли: ${name}`);
      return;
    }
    n.geo = own(n);
    n.flipped = 0;
    if (n.src) {
      S.pending = { hold: n.kp };
      const undo = rikiMyFilms.unmark(n.keys || []);
      Object.assign(n, { src: 0, keys: null, site: 0, rank: 0, r: 9, pop: performance.now() });
      toast(`Отметка снята: ${name}`, () => { S.pending = { focus: n.kp }; undo(); });
    } else {
      // сразу зажигаем, соседи подтянутся после расчёта
      Object.assign(n, { src: 1, site: 0, keys: ['k' + n.kp], r: 16, pop: performance.now() });
      S.pending = { focus: n.kp };
      rikiMyFilms.mark(n, !local);
      toast(`Отмечено: ${name}${local ? ' — только на карте' : ''}`, () => { S.pending = { hold: n.kp }; rikiMyFilms.unmark(['k' + n.kp, ...((S.byKp.get(n.kp) || {}).keys || [])]); });
    }
    S.ui.tip.dataset.kp = '';
    request();
  }
  // хранилище изменилось (отметка, ответ сайта, другая часть скрипта): пересчитать, когда утихнет
  // перекрасить на месте по свежему хранилищу: ни пересчёта, ни новой раскладки
  function repaint() {
    const d = rikiMyFilms.raw(), keys = new Map(), named = new Map(), site = readSite();
    const name = (t, y) => `${String(t || '').toLowerCase().replace(/ё/g, 'е')}|${y}`;
    for (const [k, x] of Object.entries(d.f)) {
      const kp = +x[3] || (k[0] === 'k' ? +k.slice(1) : 0);
      if (kp) (keys.get(kp) || keys.set(kp, []).get(kp)).push(k);
      else named.set(name(x[0], x[2]), k);
    }
    for (const n of S.nodes) {
      let mine = keys.get(n.kp) || (n.keys || []).filter((k) => d.f[k]);
      if (!mine.length) {
        const id = site[n.kp] && site[n.kp][2], same = id && d.f[id] ? id : named.get(name(n.ru || n.orig, n.year));
        if (same) mine = [same];
      }
      const src = mine.length ? 1 : 0;
      if (src !== (n.src ? 1 : 0)) {
        n.geo = own(n); n.was = n.src; n.flipped = performance.now();
        n.src = src;
      }
      n.keys = src ? mine : null;
      n.site = src ? d.f[mine[0]][5] : 0;
    }
  }
  function changed(why) {
    if (!S) return;
    // своё действие или очередь отметок: карточку строим заново (появляется «Повторить»); ответ на наведение только правит надписи
    if (why !== 'check') S.ui.tip.dataset.kp = '';
    paintStatus();
    paintFooter();
    request();
    // своё действие (S.pending) пересчитывает сразу. Остальное, пока карта под рукой, идёт сбор или отвечает сайт, —
    // только перекраска; новая раскладка будет при следующем действии человека
    if (!S.pending && S.data && S.data.matched) {
      // конец сбора — следствие своего щелчка: ждём, только пока под курсором сам фильм или открыта карточка
      const card = S.hover >= 0 || S.picked >= 0, busy = card || (S.over && why !== 'collected'), run = rikiMyFilms.collecting();
      if (why === 'collected' && card) S.after = true;
      if (busy || (run && run.running) || (why === 'check' && S.opt.panel !== 'quick')) { repaint(); return; }
    }
    clearTimeout(S.again);
    S.again = setTimeout(() => {
      if (!S) return;
      const how = S.pending || {};
      S.pending = null;
      refresh(how);
    }, 60);
  }
  function nextBest() {
    const list = S.nodes.filter((n) => !n.src).sort((a, b) => b.deg - a.deg || a.rank - b.rank);
    if (!list.length) return toast('Пока нечего показать: отметьте ещё несколько фильмов');
    const n = list[S.bestAt++ % list.length];
    S.picked = n.kp;
    S.hover = -1;
    flyTo(n.tx, n.ty, clamp(S.view.z, 1.1, 1.6));
    S.ui.stage.focus({ preventScroll: true });
    request();
  }

  // ---------- путь между двумя фильмами ----------
  function startPath(from) {
    if (S.route || S.opt.panel) panel('');
    S.pathFrom = from ? from.kp : 0;
    S.picked = S.hover = -1;
    S.ui.pathB.classList.add('active');
    toast(from ? `От «${from.ru || from.orig}». Щёлкните второй фильм` : 'Щёлкните первый фильм');
    request();
  }
  async function choose(n) {
    if (!S.pathFrom) { startPath(n); return; }
    if (n.kp === S.pathFrom) return;
    const me = S, from = S.pathFrom;
    S.pathFrom = null;
    S.ui.pathB.classList.remove('active');
    S.picked = S.hover = -1;
    const chain = await ask('graph', { path: [from, n.kp], entries: [], deny: await deny() }).catch(() => null);
    if (S !== me) return;
    if (!chain) { toast('Связи между этими фильмами не нашлось'); return; }
    me.ui.toasts.textContent = '';
    me.route = chain;
    me.opt.panel = 'path';
    paintPanel();
    size();
    await refresh();
    if (S !== me || !me.route) return;
    // показать цепочку целиком
    const list = me.route.map((x) => me.byKp.get(x.kp)).filter(Boolean);
    const xs = list.map((x) => x.tx), ys = list.map((x) => x.ty);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    flyTo((x0 + x1) / 2, (y0 + y1) / 2, clamp(Math.min((me.w - 160) / (x1 - x0 || 1), (me.h - 180) / (y1 - y0 || 1)), .1, 1.3));
  }
  function pathPanel(body) {
    const list = el('ol', 'kpr-mm-path');
    for (const x of S.route || []) {
      const li = el('li'), a = newTab(el('a', '', x.ru || x.orig));
      if (x.label) li.append(el('span', 'kpr-mm-sub', x.label));
      a.href = searchHref(x);
      a.addEventListener('click', leave);
      li.append(a, el('span', 'kpr-mm-sub', ' ' + x.year));
      list.append(li);
    }
    body.append(list, button('btn btn-secondary btn-sm', 'Другой путь', () => startPath()));
  }

  // ---------- панели ----------
  function panel(name) {
    S.opt.panel = name;
    S.mark = null;
    const had = !!S.route;
    if (name !== 'path') S.route = null;
    if (had && !S.route) refresh();
    S.picked = S.hover = -1;
    request();
    paintPanel();
    writeHash();
    size();
    requestAnimationFrame(() => { if (S) size(); });
  }
  function paintPanel() {
    const { side, frame, addB, bakB, sumB, filB } = S.ui, name = S.opt.panel;
    frame.dataset.panel = name;
    if (name !== 'backup') rikiBackup.reset();
    for (const [b, v] of [[addB, 'quick'], [bakB, 'backup'], [sumB, 'sum'], [filB, 'filters']]){ b.classList.toggle('active', name === v); b.setAttribute('aria-expanded', name === v); }
    side.hidden = !name;
    side.textContent = '';
    paintStatus();
    if (!name) return;
    const head = el('div', 'kpr-mm-side-head'), body = el('div', 'kpr-mm-side-body');
    head.append(el('h2', '', name === 'quick' ? 'Что вы смотрели?' : name === 'sum' ? 'Что из этого следует' : name === 'path' ? 'Путь между фильмами' : name === 'backup' ? 'Копия' : 'Фильтры'));
    const x = button('kpr-mm-x', R.icon('cross', 2, 18), () => panel(''));
    x.setAttribute('aria-label', 'Закрыть');
    head.append(x);
    side.append(head, body);
    S.ui.body = body;
    if (name === 'quick') quickPanel(body); else if (name === 'sum') sumPanel(body); else if (name === 'path') pathPanel(body); else if (name === 'backup') rikiBackup.panel(body); else filterPanel(body);
  }

  // «Что вы смотрели?»
  function quickCard(f) {
    const b = el('button', 'kpr-mm-pick'), pic = el('span', 'kpr-mm-pick-pic'), img = posterImg(), tick = el('i');
    tick.append(R.icon('check', 2.5, 16));
    b.type = 'button';
    img.loading = 'lazy';
    img.src = posterSrc(f.kp);
    pic.append(el('span', 'kpr-mm-pick-name', f.ru || f.orig), img, tick);
    b.append(pic, el('span', 'kpr-mm-pick-title', f.ru || f.orig), el('span', 'kpr-mm-sub', f.year));
    b.dataset.kp = f.kp;
    const paint = () => b.setAttribute('aria-pressed', !!(S.byKp.get(f.kp) || {}).src || S.chosen.has(f.kp));
    paint();
    b.addEventListener('click', (e) => {
      if (!e.isTrusted || !S) return;
      const n = S.byKp.get(f.kp);
      if (b.getAttribute('aria-pressed') === 'true') {
        S.chosen.delete(f.kp);
        S.pending = {};
        rikiMyFilms.unmark((n && n.src && n.keys) || ['k' + f.kp]);
        if (n) Object.assign(n, { src: 0, keys: null, pop: performance.now() });
      } else {
        S.chosen.add(f.kp);
        if (n) Object.assign(n, { src: 1, site: 0, keys: ['k' + f.kp], r: 16, pop: performance.now() });
        S.pending = { focus: f.kp };
        rikiMyFilms.mark(f, false);
      }
      paint();
      request();
    });
    return b;
  }
  // «Что вы смотрели?»: те же проверки, по одной, только по показанному списку
  async function checkQuick(me, list) {
    for (const f of list) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (S !== me || me.opt.panel !== 'quick') return;
      await rikiMyFilms.check(f);
      if (S !== me) return;
      if (/есть, просмотрен/.test(rikiMyFilms.onSite(f.kp))) {
        me.chosen.add(f.kp);
        const b = me.ui.stage.ownerDocument.querySelector(`.kpr-mm-pick[data-kp="${f.kp}"]`);
        if (b) b.setAttribute('aria-pressed', 'true');
      }
    }
  }
  async function moreQuick() {
    if (!S || S.quickBusy) return;
    const me = S;
    me.quickBusy = true;
    try {
      const denied = await deny(), mine = rikiMyFilms.all();
      const list = await ask('graph', { quick: { n: 30, offered: me.quick.map((f) => f.kp) }, entries: mine.entries, deny: denied, absent: absent() });
      if (S !== me) return;
      me.quick.push(...list);
      checkQuick(me, list);
      if (me.opt.panel === 'quick') { me.ui.grid.append(...list.map(quickCard)); me.ui.moreB.hidden = !list.length; }
    } catch (e) { console.info('[Kinopub: моя карта]', e.message || e); } finally { me.quickBusy = false; }
  }
  function quickPanel(body) {
    S.chosen = S.chosen || new Set();
    const intro = el('p', 'kpr-mm-intro', 'Отмечайте щелчком: карта растёт сразу. Отметки остаются в этом браузере; на Kinopub они уйдут, только если нажать кнопку внизу. Фильмы с отметкой «просмотрено» на страницах сайта, которые вы открываете, добавляются сами.');
    const input = el('input', 'form-control'), found = el('div', 'kpr-mm-grid'), grid = el('div', 'kpr-mm-grid');
    input.type = 'search';
    input.placeholder = 'Добавить по названию';
    input.setAttribute('aria-label', 'Добавить фильм по названию');
    let turn = 0;
    input.addEventListener('input', async () => {
      const mine = ++turn, text = input.value;
      const r = await ask('search', text).catch(() => null);
      if (!S || mine !== turn || input.value !== text) return;
      found.replaceChildren(...(r ? r.films.map(quickCard) : []));
      if (text.trim().length > 1 && r && !r.films.length) found.append(el('p', 'kpr-mm-sub', 'Ничего не нашлось'));
    });
    const moreB = button('btn btn-secondary kpr-mm-more', 'Ещё фильмы', moreQuick);
    const foot = el('div', 'kpr-mm-foot');
    body.append(intro, input, found, grid, moreB);
    S.ui.side.append(foot);
    Object.assign(S.ui, { grid, moreB, foot });
    if (S.quick.length) grid.append(...S.quick.map(quickCard)); else moreQuick();
    paintFooter();
  }
  function paintFooter() {
    if (!S || S.opt.panel !== 'quick' || !S.ui.foot) return;
    const foot = S.ui.foot, p = rikiMyFilms.progress(), wait = rikiMyFilms.waiting();
    if (p) {
      const bar = el('progress');
      bar.max = p.total; bar.value = p.done;
      foot.replaceChildren(el('span', '', `Отмечаю на Kinopub: ${p.done} из ${p.total}`), bar, button('btn btn-secondary btn-sm', 'Стоп', () => rikiMyFilms.stopBulk()));
    } else if (wait.length) {
      foot.replaceChildren(el('span', 'kpr-mm-sub kpr-mm-hist', HISTORY),
        button('btn btn-primary', `Отметить и на Kinopub (${wait.length})`, () => { rikiMyFilms.queue(rikiMyFilms.waiting(), true); paintFooter(); }));
    } else foot.replaceChildren();
  }

  function sumPanel(body) {
    const s = S.data && S.data.summary;
    if (!s || !S.data.matched) { body.append(el('p', 'kpr-mm-intro', 'Отметьте несколько фильмов, и здесь появятся любимые темы, режиссёры и белые пятна.')); return; }
    const group = (title, list) => {
      if (!list.length) return;
      const box = el('div', 'kpr-mm-sec'), row = el('div', 'kpr-mm-chips');
      for (const [name, n, idx] of list) {
        const kps = idx.map((i) => S.data.nodes[i] && S.data.nodes[i].kp).filter(Boolean);
        const b = button('kpr-pill', `${name} · ${n}`, () => {
          const on = b.classList.contains('active');
          for (const x of body.querySelectorAll('.kpr-pill.active')) x.classList.remove('active');
          b.classList.toggle('active', !on);
          S.mark = on ? null : [...new Set([...kps, ...kps.flatMap((kp) => [...((S.byKp.get(kp) || {}).near || [])].map((x) => x.kp))])];
          S.picked = S.hover = -1;
          request();
        });
        row.append(b);
      }
      box.append(el('h3', '', title), row);
      body.append(box);
    };
    group('Любимые темы', s.themes);
    group('Режиссёры', s.dirs);
    group('Актёры', s.actors);
    if (s.holes.length) {
      const box = el('div', 'kpr-mm-sec');
      box.append(el('h3', '', 'Белые пятна'));
      for (const x of s.holes) {
        const a = el('a', 'kpr-mm-hole', `${x.text}: ${x.n ? 'всего ' + x.n + ' из ' + num(S.data.matched) : 'ни одного'}`);
        a.href = baseHash([[x.filter, x.value], ['sort', 'fame']]);
        R.sheets.link(a, a.getAttribute('href'));
        a.addEventListener('click', leave);
        box.append(a);
      }
      body.append(box);
    }
    if (!s.themes.length && !s.dirs.length && !s.actors.length) body.append(el('p', 'kpr-mm-intro', 'Пока ни тема, ни режиссёр не повторились дважды.'));
  }

  function filterPanel(body) {
    const o = S.opt, set = cut.get(), now = year(), LOW = 1930;
    const sec = (title) => { const box = el('div', 'kpr-mm-sec'); box.append(el('h3', '', title)); body.append(box); return box; };
    const redo = () => { writeHash(); paintStatus(); refresh(); };
    // «Скрыть лишнее» (films-cut.js) общее с разделом: любая правка включает его, перерисует cut.on
    const change = (patch) => cut.set({ on: true, ...patch });
    const power = el('label', 'form-check form-switch'), box = el('input', 'form-check-input');
    box.type = 'checkbox';
    box.checked = set.on;
    box.addEventListener('change', () => cut.set({ on: box.checked }));
    power.append(box, el('span', '', 'Скрывать лишнее'));
    body.append(power);
    // годы: двойной ползунок
    const years = sec('Годы'), pair = el('div', 'kpr-mm-range'), label = el('span', 'kpr-mm-sub');
    const range = (v, name) => { const i = el('input'); i.type = 'range'; i.min = LOW; i.max = now; i.value = v; i.setAttribute('aria-label', name); return i; };
    const a = range(set.from || LOW, 'С какого года'), b = range(set.to || now, 'По какой год');
    const say = () => { label.textContent = `${+a.value <= LOW ? 'с самых старых' : 'с ' + a.value} ${+b.value >= now ? 'по сегодня' : 'по ' + b.value}`; };
    for (const i of [a, b]) {
      i.addEventListener('input', () => { if (+a.value > +b.value) (i === a ? b : a).value = i.value; say(); });
      i.addEventListener('change', () => change({ from: +a.value <= LOW ? '' : +a.value, to: +b.value >= now ? '' : +b.value }));
    }
    say();
    pair.append(a, b);
    years.append(pair, label);
    // вид связей
    const links = sec('Связи'), row = el('div', 'kpr-mm-chips');
    for (const [v, text] of [['all', 'Все'], ['dir', 'Режиссёры'], ['act', 'Актёры'], ['theme', 'Темы']]) {
      const chip = button('kpr-pill' + (o.mode === v ? ' active' : ''), text, () => { o.mode = v; redo(); paintPanel(); });
      chip.setAttribute('aria-pressed', o.mode === v);
      row.append(chip);
    }
    links.append(row);
    const lines = el('div', 'kpr-mm-lines');
    for (const [i, k] of KIND.entries()) { const s = el('span'); s.append(el('i', 'l' + i), k); lines.append(s); }
    links.append(lines);
    // темы среди серых
    const own = (S.data ? S.data.summary.themes.map((x) => x[0]) : []);
    const themes = [...new Set([...o.themes, ...own])];
    if (themes.length) {
      const box = sec('Искать среди тем'), list = el('div', 'kpr-mm-chips');
      for (const t of themes) {
        const on = o.themes.includes(t);
        const chip = button('kpr-pill' + (on ? ' active' : ''), t, () => { o.themes = on ? o.themes.filter((x) => x !== t) : [...o.themes, t]; redo(); paintPanel(); });
        chip.setAttribute('aria-pressed', on);
        list.append(chip);
      }
      box.append(list);
    }
    const lands = sec('Без стран'), list = el('div', 'kpr-mm-chips');
    for (const c of ['Индия', 'Россия', 'СССР', 'США', 'Франция', 'Китай', 'Япония', 'Южная Корея', 'Турция']) {
      const on = set.ban.includes(c);
      const chip = button('kpr-pill' + (on ? ' active' : ''), c, () => change({ ban: on ? set.ban.filter((x) => x !== c) : [...set.ban, c] }));
      chip.setAttribute('aria-pressed', on);
      list.append(chip);
    }
    lands.append(list);
    const dist = sec('Ближе к моему — дальше'), slide = range(0, 'Ближе к моему или дальше'), ends = el('div', 'kpr-mm-ends');
    slide.min = 0; slide.max = 100; slide.step = 5; slide.value = o.far;
    slide.addEventListener('change', () => { o.far = +slide.value; redo(); });
    ends.append(el('span', '', 'ближе к моему'), el('span', '', 'дальше'));
    dist.append(slide, ends);
    body.append(button('btn btn-secondary btn-sm', 'Сбросить', () => { Object.assign(o, { mode: 'all', far: FAR, themes: [] }); redo(); paintPanel(); cut.set({ on: false }); }));
    body.append(el('p', 'kpr-mm-sub', 'Лишнее по годам и странам скрывается только среди фильмов, которых вы не видели.'));
  }

  // сбор из истории: кнопка всегда в верхней строке, на пустой карте ещё крупная; здесь же ход и итог
  function paintCollect() {
    const box = S.ui.collect, c = rikiMyFilms.collecting(), d = S.data;
    S.ui.colB.disabled = !!(c && c.running);
    const start = (cls, text) => button(cls, text, () => rikiMyFilms.collect());
    const open = !!box.querySelector('details[open]');
    box.replaceChildren();
    if (!c) {
      if (d && !d.matched) box.append(start('btn btn-primary btn-sm', 'Собрать мои просмотренные'));
    } else if (c.running) {
      box.append(el('span', '', `Страница ${c.page} из ${c.total || '…'}, собрано ${c.n}${c.note ? ` (${c.note})` : ''}`),
        button('btn btn-secondary btn-sm', 'Стоп', () => rikiMyFilms.stopCollect()));
    } else if (c.finished) {
      const lost = new Set(((d && d.lost) || []).filter((k) => c.ids.includes(k)));
      box.append(el('span', '', c.n ? `Собрано ${c.n}, на карте ${c.n - lost.size}, не нашлось в базе ${lost.size}` : `Новых нет, всего ${num(rikiMyFilms.all().entries.length)}`));
      if (lost.size) {
        const det = el('details'), ul = el('ul');
        det.open = open;
        for (const e of rikiMyFilms.all().entries) if (lost.has(e[0])) ul.append(el('li', '', [e[1], e[3]].filter(Boolean).join(', ')));
        det.append(el('summary', '', 'Какие не нашлись'), ul);
        box.append(det);
      }
      box.append(start('btn btn-secondary btn-sm', 'Добрать новое'));
    } else {
      box.append(el('span', '', c.message || `Остановлено: собрано ${c.n}`), start('btn btn-secondary btn-sm', 'Продолжить'));
    }
  }
  function paintStatus() {
    if (!S) return;
    const { status, filB, note, best, legend, tools } = S.ui, d = S.data, o = S.opt;
    const count = (cutKey() ? 1 : 0) + (o.themes.length ? 1 : 0) + (o.mode !== 'all' ? 1 : 0) + (o.far !== FAR ? 1 : 0);
    filB.textContent = count ? `Фильтры · ${count}` : 'Фильтры';
    if (!d) return;
    status.textContent = '';
    paintCollect();
    status.append(S.ui.collect);
    const empty = !d.matched;
    best.hidden = legend.hidden = tools.hidden = empty;
    if (empty) {
      note.replaceChildren(el('b', '', 'Здесь появится ваша карта'), el('p', '', 'Отметьте фильмы, которые смотрели: вокруг них вырастут те, что связаны режиссёром, актёрами, серией или темой.'));
      if (o.panel !== 'quick') note.append(button('btn btn-primary', 'Что вы смотрели?', () => panel('quick')));
      return;
    }
    note.textContent = '';
    status.append(el('span', '', `Ваших: ${num(d.matched)}`));
    if (d.miss) status.append(el('span', '', `не нашлись в базе: ${num(d.miss)}`));
    if (S.serials) status.append(el('span', '', `сериалов (в базе их нет): ${num(S.serials)}`));
    if (d.shown < d.matched || (d.more > 0 && o.more < 8)) status.append(button('kpr-mm-morebtn', 'Показать больше', () => { o.more++; writeHash(); refresh(); }));
  }

  // ---------- ввод ----------
  function pick(sx, sy) {
    let best = null, score = 1e9;
    for (const n of S.nodes) {
      const [x, y, w, h] = rect(n);
      const dx = Math.max(x - sx, 0, sx - x - w), dy = Math.max(y - sy, 0, sy - y - h), d = Math.hypot(dx, dy);
      if (d > 7) continue;
      const v = d * 10 + Math.hypot(x + w / 2 - sx, y + h / 2 - sy) - (n.src ? 4 : 0);
      if (v < score) { score = v; best = n; }
    }
    return best;
  }
  function listen() {
    const { stage, hit, check, tip } = S.ui, me = S;
    const pointers = new Map();
    let drag = null, dragged = false, hideTimer = 0;
    const wheel = rikiWheel();
    const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    stage.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') S.over = true; });
    stage.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      S.over = false;
      // сбор из истории кончился, пока мышь была над картой
      if (S.after) { S.after = false; refresh(); }
    });
    const hover = (n) => {
      clearTimeout(hideTimer);
      if (n) { if (S.hover !== n.kp) { S.hover = n.kp; S.picked = -1; request(); } return; }
      if (S.hover < 0) return;
      // даём дойти мышью до карточки и галочки
      hideTimer = setTimeout(() => { if (S === me) { S.hover = -1; request(); } }, 260);
    };
    const over = (e) => tip.contains(e.target) || check.contains(e.target);
    const overlay = (e) => e.target.closest('.kpr-mm-tip, .kpr-mm-check, .kpr-mm-tools, .kpr-mm-best, .kpr-mm-status, .kpr-mm-toasts, .kpr-mm-note button');
    stage.addEventListener('pointerdown', (e) => {
      // ctrl+щелчок на Mac открывает меню, отпускание не приходит: перетаскивание не начинаем
      if (overlay(e) || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey))) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      S.fly = S.glide = null;
      if (pointers.size === 1) { dragged = false; drag = { from: p, last: p, node: pick(p[0], p[1]), trail: [] }; }
      if (!hit.contains(e.target)) { e.preventDefault(); stage.focus({ preventScroll: true }); }
    });
    stage.addEventListener('pointermove', (e) => {
      const p = local(e);
      // кнопка отпущена, а отпускания не было (меню, потерянный фокус): жест кончился
      if (e.pointerType === 'mouse' && !e.buttons && pointers.delete(e.pointerId)) {
        stage.classList.remove('drag');
        drag = null;
        S.dragNode = null;
      }
      const old = pointers.get(e.pointerId);
      if (!old) {
        if (e.pointerType !== 'mouse') return;
        if (over(e)) { clearTimeout(hideTimer); return; }
        if (overlay(e)) return;
        hover(pick(p[0], p[1]));
        return;
      }
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {   // щипок
        const other = [...pointers].find((x) => x[0] !== e.pointerId)[1];
        const before = Math.hypot(old[0] - other[0], old[1] - other[1]), after = Math.hypot(p[0] - other[0], p[1] - other[1]);
        if (before > 0) zoomAt((p[0] + other[0]) / 2, (p[1] + other[1]) / 2, after / before);
        S.view.x -= (p[0] - old[0]) / 2 / S.view.z;
        S.view.y -= (p[1] - old[1]) / 2 / S.view.z;
        dragged = true;
      } else if (drag) {
        if (!dragged && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
        if (!dragged) { dragged = true; stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); S.dragNode = drag.node; S.hover = -1; }
        if (S.dragNode) {
          [S.dragNode.x, S.dragNode.y] = toWorld(p[0], p[1]);
          if (!reduce.matches) S.moving = true;
        } else {
          S.view.x -= (p[0] - drag.last[0]) / S.view.z;
          S.view.y -= (p[1] - drag.last[1]) / S.view.z;
        }
        S.touched = true;
        drag.last = p;
        drag.trail.push([performance.now(), p[0], p[1]]);
        if (drag.trail.length > 6) drag.trail.shift();
      }
      request();
    });
    const up = (e) => {
      if (!pointers.delete(e.pointerId) || S !== me) return;
      stage.classList.remove('drag');
      if (pointers.size) { const p = [...pointers.values()][0]; drag = { from: p, last: p, node: null, trail: [] }; return; }
      const t = performance.now();
      if (S.dragNode) {
        const n = S.dragNode;
        n.pin = [n.x, n.y];
        [n.tx, n.ty] = n.pin;
        S.dragNode = null;
        S.moving = !reduce.matches;
      } else if (dragged && drag && !reduce.matches && e.type === 'pointerup') {
        const a = drag.trail.find((x) => t - x[0] < 90), b = drag.trail[drag.trail.length - 1];
        if (a && b && b[0] - a[0] > 8) S.glide = { t, vx: (b[1] - a[1]) / (b[0] - a[0]), vy: (b[2] - a[2]) / (b[0] - a[0]) };
      } else if (!dragged && e.type === 'pointerup' && e.pointerType !== 'mouse') {
        // касание: первое показывает карточку, открывают уже из неё
        const n = drag && drag.node;
        if (n && S.pathFrom !== null) choose(n);
        S.picked = n && S.pathFrom === null && !S.route ? n.kp : -1;
        S.hover = -1;
        S.mark = null;
      }
      drag = null;
      writeHash();
      request();
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) hover(null); });
    // ушли и с самой карточки мимо карты — она больше не нужна
    tip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !stage.contains(e.relatedTarget)) { S.picked = -1; hover(null); request(); } });
    stage.addEventListener('click', (e) => { if (dragged && !overlay(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    hit.addEventListener('click', (e) => {
      // палец: щелчок по узлу только показывает карточку
      if (e.pointerType && e.pointerType !== 'mouse') { e.preventDefault(); return; }
      // выбираем концы пути: щелчок не открывает фильм
      const n = S.byKp.get(S.hover >= 0 ? S.hover : S.picked);
      if (S.pathFrom !== null && n) { e.preventDefault(); choose(n); return; }
      leave();
    });
    hit.addEventListener('auxclick', leave);
    stage.addEventListener('wheel', (e) => {
      // карточка прокручивается сама, но щипок над ней не должен увеличивать всю страницу
      if (e.target.closest('.kpr-mm-tip')) { if (e.ctrlKey) e.preventDefault(); return; }
      e.preventDefault();
      // только масштаб, к точке под курсором (shared/wheel.js); боковая составляющая гасится вместе с жестом «назад»
      const k = wheel(e, S.h), p = local(e);
      if (k === 1) return;
      S.fly = S.glide = null;
      zoomAt(p[0], p[1], k);
      clearTimeout(S.wheelTimer);
      S.wheelTimer = setTimeout(() => { if (S === me) writeHash(); }, 200);
      request();
    }, { passive: false });

    S.sizer = new ResizeObserver(() => { if (S === me) size(); });
    S.sizer.observe(stage);
    S.themer = new MutationObserver(() => { if (S === me) theme(); });
    S.themer.observe(D.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'data-kpr-dusk', 'class'] });
    S.onResize = () => { if (S === me) size(); };
    S.onVisible = () => {
      if (D.hidden) { if (S.frame) cancelAnimationFrame(S.frame); S.frame = 0; S.fly = S.glide = null; keep(); return; }
      // пока вкладки не было, фильм могли посмотреть: перекрашиваем на месте, ничего не переставляя
      if (S.data && S.data.matched) { repaint(); paintStatus(); S.looked = 0; }
      request();
    };
    S.onHide = () => { if (S === me) keep(); };
    window.addEventListener('pagehide', S.onHide);
    window.addEventListener('resize', S.onResize);
    D.addEventListener('visibilitychange', S.onVisible);
    S.unlisten = rikiMyFilms.listen(changed);
    // отсечку меняют и здесь, и в разделе
    S.onCut = (state) => {
      if (S !== me) return;
      me.quick = [];
      me.denyKey = '';
      if (me.engine) me.engine.then((b) => b.ask('cut', state)).catch(() => {});
      paintPanel();
      refresh();
    };
    cut.on(S.onCut);
  }
  function keys(e) {
    if (!S || e.metaKey || e.ctrlKey || e.altKey) return;
    if (rikiViews().keys(e)) return;
    if (e.key === 'Escape') {
      if (S.pathFrom !== null) { S.pathFrom = null; S.ui.toasts.textContent = ''; S.ui.pathB.classList.remove('active'); }
      else if (S.picked >= 0 || S.hover >= 0) { S.picked = S.hover = -1; request(); } else if (S.opt.panel) panel('');
      e.preventDefault();
      return;
    }
    if (!e.target.closest('.kpr-mm-stage') || e.target.closest('button, a.btn')) return;
    const step = 90 / S.view.z, pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (pan) flyTo(S.view.x + pan[0] * step, S.view.y + pan[1] * step, S.view.z);
    else if (e.key === '+' || e.key === '=') flyTo(S.view.x, S.view.y, S.view.z * 1.6);
    else if (e.key === '-' || e.key === '_') flyTo(S.view.x, S.view.y, S.view.z / 1.6);
    else if (e.key === '0') { S.touched = false; fit(true); }
    else if (e.code === 'KeyV') toggle(S.byKp.get(S.hover >= 0 ? S.hover : S.picked));
    else if (e.key === 'Enter' && S.picked >= 0) S.ui.hit.click();
    else return;
    e.preventDefault();
  }

  // ---------- открыть и закрыть ----------
  function draw() {
    R.sheets.light(true);
    if (!S) { start(); return; }
    if (location.hash === S.shownHash) return;
    S.shownHash = location.hash;
    const o = readHash();
    S.opt = o;
    if (o.view) { [S.view.x, S.view.y, S.view.z] = o.view; S.touched = true; }
    paintPanel();
    refresh();
  }
  function closed() {
    R.sheets.light(false);
    if (!S) return;
    const me = S;
    rikiViews().unmount();
    S = null;
    me.dead = true;
    if (me.frame) cancelAnimationFrame(me.frame);
    clearTimeout(me.again); clearTimeout(me.toastTimer); clearTimeout(me.wheelTimer);
    me.sizer.disconnect();
    me.themer.disconnect();
    window.removeEventListener('pagehide', me.onHide);
    window.removeEventListener('resize', me.onResize);
    D.removeEventListener('visibilitychange', me.onVisible);
    me.unlisten();
    cut.off(me.onCut);
    clearTimeout(me.lookTimer);
    rikiMyFilms.stopBulk();
    rikiMyFilms.stopCollect();
    if (me.engine) me.engine.then((b) => b.close(), () => {});
    for (const p of me.posters.values()) { if (p.color) p.color.width = p.color.height = 0; if (p.grey) p.grey.width = p.grey.height = 0; }
    me.ui.canvas.width = me.ui.canvas.height = 0;
    host.textContent = '';
  }

  R.sheets.add({
    hash: MY_HASH, title: TITLE, enabled: () => R.val('filmbase'),
    match: (h) => h === MY_HASH || h.startsWith(MY_HASH + '/'),
    node, draw, closed, keys, heading: () => S && S.ui.stage,
  });
  window.addEventListener('pagehide', leave);
})();
