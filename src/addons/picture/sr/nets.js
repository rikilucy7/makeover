//! сети чёткости: описание данными (граф узлов) и план вычисления
  // ---- сети чёткости: описание ------------------------------------------------------------------------------------------------------------
  // Сеть = цепочка свёрток. Вход 'input' = яркость исходного кадра, выход = последний узел: 4 канала добавки яркости 2×2 поверх билинейного ×2.
  // Новая сеть = новая запись здесь, движок не меняется.
  const b64bytes = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const halfToF32 = (h) => Float32Array.from(h, (v) => {
    const s = v & 0x8000 ? -1 : 1, e = (v >> 10) & 31, m = v & 1023;
    return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15);
  });

  // цепочка свёрток 3×3 из упакованных весов (LiveActionSR): 1 → C, (C → C) × (n − 2), C → 4
  function srChain(d) {
    const all = halfToF32(new Uint16Array(b64bytes(d.b64).buffer));
    const nodes = [];
    let off = 0, from = 'input';
    for (let l = 0; l < d.convs; l++) {
      const ci = l ? d.channels : 1, co = l === d.convs - 1 ? 4 : d.channels, n = ci * co * 9;
      const name = 'c' + l;
      nodes.push({ name, from, ci, co, k: 3, act: l === d.convs - 1 ? 'none' : 'relu', w: all.subarray(off, off + n), b: all.subarray(off + n, off + n + co) });
      off += n + co;
      from = name;
    }
    if (off !== all.length) throw new Error('веса сети не того размера');
    return { nodes };
  }

  // id сети = значение настройки «Сеть»; pct = ключ её доли кадра; load() → описание (граф)
  const SR_NETS = {
    1: { id: 'small', name: 'Маленькая', pct: 'srPct1', load: () => srChain(SR_W.balanced) },
    2: { id: 'big', name: 'Большая', pct: 'srPct2', load: () => srChain(SR_W.quality) },
  };

  // насколько далеко (в точках) за выбранными местами нужен каждый узел: идём от выхода к входу
  function srPlanNet(g) {
    const need = {}, last = g.nodes[g.nodes.length - 1].name;
    need[last] = 0;
    const lastUse = {};
    for (let i = g.nodes.length - 1; i >= 0; i--) {
      const n = g.nodes[i], x = n.from;
      need[x] = Math.max(need[x] || 0, (need[n.name] || 0) + ((n.k - 1) >> 1));
      if (!(x in lastUse)) lastUse[x] = i;
    }
    // уровень = на сколько блоков 8×8 расширять список выбранных; карты делят текстуры, когда больше не нужны
    let slots = 0;
    const free = [], slot = {};
    let maxLevel = 0;
    const steps = g.nodes.map((n, i) => {
      const s = free.length ? free.pop() : slots++;
      slot[n.name] = s;
      const x = n.from;
      if (x !== 'input' && lastUse[x] === i && !free.includes(slot[x])) free.push(slot[x]);
      const level = Math.ceil((need[n.name] || 0) / 8);
      maxLevel = Math.max(maxLevel, level);
      return { node: n, level, out: s, in: x === 'input' ? -1 : slot[x] };
    });
    const groups = Math.max(...g.nodes.map((n) => Math.ceil(n.co / 4)));
    // умножений на точку кадра (для оценки цены до первого замера)
    const mac = g.nodes.reduce((s, n) => s + Math.ceil(n.ci / 4) * 4 * n.co * n.k * n.k, 0);
    return { steps, slots, groups, maxLevel, mac, out: steps[steps.length - 1].out };
  }
