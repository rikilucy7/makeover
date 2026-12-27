//! золотая пыль: отмеченный просмотренным фильм на мгновение осыпается золотом. Один холст на вспышку, живёт меньше секунды и убирается сам
  const DUST_MS = 950, DUST_N = 110, DUST_PAD = 48;
  function goldDust(node) {
    const r = node && node.getBoundingClientRect();
    if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if ([...document.querySelectorAll('.up-root video')].some((v) => !v.paused)) return;   // идёт фильм: не отвлекаем и не грузим
    const cv = el('canvas', 'kpr-dust'), k = Math.min(2, devicePixelRatio || 1), w = r.width + DUST_PAD * 2, h = r.height + DUST_PAD * 2;
    cv.width = w * k; cv.height = h * k;
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = `left:${r.left - DUST_PAD}px;top:${r.top - DUST_PAD}px;width:${w}px;height:${h}px`;
    const g = cv.getContext('2d');
    if (!g) return;
    g.scale(k, k);
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--kpr-gold').trim();
    // волна идёт снизу вверх: верхние пылинки стартуют позже
    const dots = Array.from({ length: DUST_N }, () => {
      const y = Math.random();
      return { x: DUST_PAD + Math.random() * r.width, y: DUST_PAD + y * r.height, at: (1 - y) * .35 + Math.random() * .1, vx: (Math.random() - .5) * 34, vy: -14 - Math.random() * 44, s: 1 + Math.random() * 1.8 };
    });
    document.body.append(cv);
    let from = 0;
    const step = (now) => {
      from = from || now;
      const t = (now - from) / DUST_MS;
      if (t >= 1 || !cv.isConnected) { cv.remove(); return; }
      g.clearRect(0, 0, w, h);
      for (const d of dots) {
        const p = (t - d.at) / (1 - d.at);
        if (p <= 0) continue;
        g.globalAlpha = Math.sin(Math.PI * p) * .9;
        const e = 1 - (1 - p) * (1 - p);
        g.fillRect(d.x + d.vx * e, d.y + d.vy * e, d.s, d.s);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
