//! «Моя карта»: раскладка без наложений. Каждое скопление — клубок своих фильмов (постер к постеру не прикасается) и веер
//! серых вокруг; скопления укладываются с пустотой между ними и местом под название, по форме экрана. Расчёт прямой, без сил:
//! одинаковые данные дают одинаковую карту, а при изменении знакомые скопления и фильмы остаются на месте.
//! rikiMyLayout(nodes, { prev, w, h, measure(cl) -> ширина названия в px }) -> Map cl -> { x, y, R, color, cells, src, all }
//! узлам проставляются tx, ty (куда им идти). Узел: { kp, cl, src, rank, deg, near: Set, home, pin }
function rikiMyLayout(nodes, o) {
  const COLORS = 9, GOLDEN = 2.39996, TAU = Math.PI * 2;
  const list = new Map();
  for (const n of nodes) {
    let c = list.get(n.cl);
    if (!c) list.set(n.cl, (c = { key: n.cl, mine: [], grey: [] }));
    (n.src ? c.mine : c.grey).push(n);
  }

  // ---------- внутри скопления ----------
  // свои — живым клубком: самый связанный в середине, связанных стягивают пружины, все расталкиваются до непересечения.
  // Счёт в сжатом по высоте пространстве (постер выше, чем шире); «случайность» берётся из номеров фильмов и повторяется
  const SQ = .67;
  const noise = (n) => ((Math.imul(n | 0, 2654435761) >>> 0) % 1000) / 1000;
  // раздвинуть пару до расстояния need; wa, wb — кому насколько уступать
  const apart = (a, b, need, wa, wb) => {
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= need || wa + wb === 0) return;
    if (d < .01) { dx = 1; dy = noise(a.n.kp + b.n.kp) - .5; d = Math.hypot(dx, dy); }
    const k = (need - d) / d / (wa + wb);
    a.x -= dx * k * wa; a.y -= dy * k * wa;
    b.x += dx * k * wb; b.y += dy * k * wb;
  };
  for (const c of list.values()) {
    const old = o.prev.get(c.key);
    // связанные садятся рядом: обход в ширину от самого связанного
    const order = [], seen = new Set();
    for (const first of [...c.mine].sort((a, b) => b.deg - a.deg || a.kp - b.kp)) {
      const queue = [first];
      while (queue.length) {
        const n = queue.shift();
        if (seen.has(n)) continue;
        seen.add(n);
        order.push(n);
        for (const m of n.near) if (m.src && m.cl === c.key && !seen.has(m)) queue.push(m);
      }
    }
    const at = new Map();
    const bodies = order.map((n, i) => {
      // знакомые фильмы с места не трогаются
      const was = old && old.cells.get(n.kp), r = 40 * Math.sqrt(i), a = i * GOLDEN + noise(n.kp);
      const p = { n, x: was ? was[0] : Math.cos(a) * r, y: was ? was[1] * SQ : Math.sin(a) * r, w: was || !i ? 0 : 1 };
      at.set(n, p);
      return p;
    });
    const links = [];
    for (const p of bodies) for (const m of p.n.near) { const q = at.get(m); if (q && p.n.kp < m.kp) links.push([p, q]); }
    const loose = bodies.some((p) => p.w);
    for (let pass = 0; loose && pass < 200; pass++) {
      const pull = pass < 150;
      if (pull) {
        for (const [p, q] of links) {
          const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, k = (d - 70) / d * .025;
          p.x += dx * k * p.w; p.y += dy * k * p.w;
          q.x -= dx * k * q.w; q.y -= dy * k * q.w;
        }
        for (const p of bodies) if (p.w) { p.x *= .975; p.y *= .975; }
      }
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const p = bodies[i], q = bodies[j];
          // в самом конце уступает и середина: наложений не остаётся
          apart(p, q, 60 + 14 * noise(p.n.kp * 31 + q.n.kp), pull ? p.w : 1, pull ? q.w : 1);
        }
      }
    }
    c.cells = new Map(bodies.map((p) => [p.n.kp, [p.x, p.y / SQ]]));
    const block = bodies.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y / SQ) + 36), 0);

    // серые веером снаружи: каждый со стороны своего фильма, лучшие ближе
    const greyAt = new Map(), taken = [];
    let R = block;
    const greys = [...c.grey].sort((a, b) => a.rank - b.rank || a.kp - b.kp);
    greys.forEach((n, i) => {
      const big = n.rank < 8, home = n.home && c.cells.get(n.home.kp);
      const base = home && Math.hypot(...home) > 1 ? Math.atan2(home[1] * SQ, home[0]) : i * GOLDEN;
      let r = bodies.length ? Math.max(home ? Math.hypot(home[0], home[1] * SQ) + 46 : 46, 40) : 24 * Math.sqrt(i), x = 0, y = 0;
      for (let t = 0; t < 600; t++) {
        const turn = t % 15, a = base + (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * .17 + (noise(n.kp) - .5) * .2;
        const d = r + Math.floor(t / 15) * 9 + noise(n.kp * 7) * 12;
        x = Math.cos(a) * d; y = Math.sin(a) * d;
        if (bodies.every((p) => Math.hypot(x - p.x, y - p.y) >= (big ? 56 : 44))
          && taken.every((q) => Math.hypot(x - q.x, y - q.y) >= (big && q.big ? 52 : big || q.big ? 40 : 28))) break;
      }
      taken.push({ x, y, big });
      greyAt.set(n.kp, [x, y / SQ]);
      R = Math.max(R, Math.hypot(x, y / SQ) + (big ? 24 : 10));
    });
    c.greyAt = greyAt;
    c.R = Math.max(R, 36) + 4;
    c.src = c.mine.length;
    c.all = c.src + c.grey.length;
  }

  // ---------- скопления по полотну ----------
  const W = Math.max(o.w - 60, 200), H = Math.max(o.h - 110, 200), aspect = Math.min(2.4, Math.max(.45, W / H));
  // на высоком экране скопления идут столбиком
  const stretch = Math.sqrt(aspect * (aspect > 1 ? 1.1 : .7));
  const step = 13 + [...list.values()].reduce((s, c) => s + c.R, 0) / (list.size || 1) * .08;
  const order = [...list.values()].sort((a, b) => b.src - a.src || b.all - a.all || (a.key < b.key ? -1 : 1));
  let z = Math.min(1.2, Math.sqrt((W * H) / order.reduce((s, c) => s + 5 * c.R * c.R, 1)));
  const pack = () => {
    const gap = Math.min(48, Math.max(14, 14 / z)), placed = [];
    // круг скопления и полоса названия над ним: [левый, верх, правый, низ] относительно центра
    for (const c of order) {
      const half = Math.min(o.measure(c.key) / 2 / z, c.R * 1.5 + 40);
      c.er = c.R + gap / 2;
      c.tag = half ? [-half, -c.R - Math.min(70, 24 / z), half, -c.R + Math.min(6, 2 / z)] : null;
    }
    const hits = (tag, x, y, q) => {
      const dx = Math.max(x + tag[0] - q.x, 0, q.x - x - tag[2]), dy = Math.max(y + tag[1] - q.y, 0, q.y - y - tag[3]);
      return Math.hypot(dx, dy) < q.R;
    };
    const clear = (c, x, y) => placed.every((q) => Math.hypot(x - q.x, y - q.y) >= c.R + q.R + gap
      && !(c.tag && hits(c.tag, x, y, q)) && !(q.tag && hits(q.tag, q.x, q.y, { x, y, R: c.R }))
      && !(c.tag && q.tag && x + c.tag[0] < q.x + q.tag[2] && q.x + q.tag[0] < x + c.tag[2] && y + c.tag[1] < q.y + q.tag[3] && q.y + q.tag[1] < y + c.tag[3]));
    const known = order.filter((c) => o.prev.has(c.key)), fresh = order.filter((c) => !o.prev.has(c.key));
    for (const c of known) { const p = o.prev.get(c.key); c.x = p.x; c.y = p.y; }
    // выросшее скопление раздвигает соседей, меньшее уступает сильнее
    for (let pass = 0; pass < 80; pass++) {
      let moved = false;
      for (let i = 0; i < known.length; i++) {
        for (let j = i + 1; j < known.length; j++) {
          const a = known[i], b = known[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const over = a.er + b.er - d;
          if (over <= .5) continue;
          const wa = b.er / (a.er + b.er), wb = 1 - wa;
          a.x -= (dx / d) * over * wa; a.y -= (dy / d) * over * wa;
          b.x += (dx / d) * over * wb; b.y += (dy / d) * over * wb;
          moved = true;
        }
      }
      if (!moved) break;
    }
    placed.push(...known);
    for (const c of fresh) {
      let x = 0, y = 0;
      for (let t = 0; t < 200000; t++) {
        const d = step * Math.sqrt(t), a = t * GOLDEN;
        x = Math.cos(a) * d * stretch;
        y = Math.sin(a) * d / stretch;
        if (clear(c, x, y)) break;
      }
      c.x = x; c.y = y;
      placed.push(c);
    }
  };
  pack();
  // названия на экране одной высоты: чем мельче вид, тем больше им надо места в мире — два уточнения
  if (!o.prev.size) {
    for (let k = 0; k < 2; k++) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const c of order) { x0 = Math.min(x0, c.x - c.R); x1 = Math.max(x1, c.x + c.R); y0 = Math.min(y0, c.y - c.R - 20 / z); y1 = Math.max(y1, c.y + c.R); }
      z = Math.min(1.2, W / (x1 - x0 || 1), H / (y1 - y0 || 1));
      pack();
    }
  }

  // цвет скопления: знакомые держат свой, новому — самый редкий среди ближайших
  const done = [];
  for (const c of order) {
    const p = o.prev.get(c.key);
    if (p) { c.color = p.color; done.push(c); }
  }
  order.forEach((c, i) => {
    if (o.prev.has(c.key)) return;
    const use = new Array(COLORS).fill(0);
    for (const q of [...done].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, 5)) use[q.color]++;
    let best = i % COLORS;
    for (let j = 0; j < COLORS; j++) { const k = (i + j) % COLORS; if (use[k] < use[best]) best = k; }
    c.color = best;
    done.push(c);
  });
  for (const c of order) {
    for (const n of c.mine.concat(c.grey)) {
      const p = n.src ? c.cells.get(n.kp) : c.greyAt.get(n.kp);
      n.tx = n.pin ? n.pin[0] : c.x + p[0];
      n.ty = n.pin ? n.pin[1] : c.y + p[1];
    }
  }
  return list;
}
