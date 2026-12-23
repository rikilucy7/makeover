//! громкость колесом
    // ---------- колесо ----------
    // Громкость меняется в правой нижней четверти плеера (настройка wheel: quarter | half | full | off), в полном экране над всем кадром;
    // после первого запуска, и на паузе тоже. Всё остальное листает страницу: события не трогаем.
    // ЖЕСТ решается по первому событию и не меняет смысл до паузы WHEEL_GAP: страница едет, и зона может сама оказаться под курсором.
    // Поэтому слушаем колесо на всей странице, даже вне плеера.
    const WHEEL_GAP = 300;
    // мышь: контур, крупное колесо цвета плеера, над и под ним стрелки; рядом динамик
    const VOL_ICON = '<svg viewBox="0 0 104 72" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="44" height="66" rx="22"/><path d="M20 17l6-6 6 6M20 49l6 6 6-6"/><rect class="up-wz-w" x="21" y="23" width="10" height="20" rx="5" stroke-width="2"/><path class="up-wz-f" d="M61 29v14h8l11 10V19L69 29z"/><path d="M88 28a11 11 0 0 1 0 16M94 20a22 22 0 0 1 0 32"/></svg>';
    function bindWheel(host, vol) {
      const box = el('div', { class: 'up-wz', 'aria-hidden': 'true' }, '<div class="up-wz-z"></div><div class="up-wz-c"><div>' + VOL_ICON + '<b>Громкость колесом</b><small class="up-wz-q"><span>во время просмотра,</span> <span>не на весь экран</span></small><small class="up-wz-a"><span>во время просмотра,</span> <span>в любом месте</span></small></div></div><div class="up-wz-b">' + VOL_ICON + '<span class="up-wz-l"><i></i></span><span class="up-wz-n"></span></div>');
      S.art.template.$player.appendChild(box);
      const num = box.querySelector('.up-wz-n');
      // Значок на обложке: самый крупный размер, который не задевает кнопки и название; вторую строку подписи сперва переносим (data-w), потом мельчим; s1: только рисунок в углу, 0: места нет.
      // У низкого плеера и значок в кадре меньше.
      const mark = box.querySelector('.up-wz-c'), pic = mark.firstChild, cover = host.querySelector('.up-cover');
      const busy = cover ? ['.up-cv-play', '.up-cv-title', '.up-cv-sub', '.up-cv-resume', '.up-cv-re'].map((q) => cover.querySelector(q)) : [];
      const fit = () => {
        if (S.destroyed || !box.offsetWidth) return;
        box.classList.toggle('up-wz-sm', box.parentNode.clientHeight < 340 * (parseFloat(host.style.getPropertyValue('--up-ui')) || 1));
        if (!host.classList.contains('up-cv-on')) return;
        const m = mark.getBoundingClientRect(), rs = busy.map((n) => n.getBoundingClientRect()).filter((r) => r.width);
        // рамка не перечёркивает название: левый верхний угол под текстом вырезан
        const hit = rs.filter((r) => r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom);
        box.style.setProperty('--cx', Math.max(0, ...hit.map((r) => r.right + 10 - m.left)) + 'px');
        box.style.setProperty('--cy', Math.max(0, ...hit.map((r) => r.bottom + 8 - m.top)) + 'px');
        for (const s of ['4', '4w', '3', '3w', '2', '2w', '1', '0']) {
          box.setAttribute('data-s', s[0]); box.toggleAttribute('data-w', s.length > 1);
          const p = pic.getBoundingClientRect();
          if (p.top >= m.top && p.left >= m.left && !rs.some((r) => p.left < r.right + 8 && p.right > r.left - 8 && p.top < r.bottom + 6 && p.bottom > r.top - 6)) break;
        }
      };
      try { const ro = new W.ResizeObserver(fit); for (const n of [box, ...busy]) ro.observe(n); } catch (e) { fit(); }
      const isFs = () => { const f = D.fullscreenElement; return !!f && (f.contains(host) || host.contains(f)); };
      const covered = () => !S.played || host.classList.contains('up-cv-on');
      const mode = () => host.getAttribute('data-wz');
      const inZone = (e) => {
        const m = mode();
        if (m === 'off') return false;
        if (m === 'full' || isFs()) return true;
        const r = host.getBoundingClientRect();
        return e.clientX >= r.left + r.width / 2 && (m === 'half' || e.clientY >= r.top + r.height / 2);
      };
      const G = { vol: false, t: -1e9, acc: 0, peak: 0, fine: false };
      let hide = 0;
      const show = () => {
        const v = S.video, x = v.muted ? 0 : v.volume;
        box.style.setProperty('--v', x); num.textContent = Math.round(x * 100) + '%';
        box.classList.add('up-wz-act');
        clearTimeout(hide); hide = setTimeout(() => box.classList.remove('up-wz-act'), 900);
      };
      // окно, capture: раньше обработчиков самого сайта (на Kinopub есть свой «колесо = громкость»)
      S.onWheel = (e) => {
        if (e.ctrlKey || S.destroyed) return;   // щипок и масштаб страницы
        const now = performance.now(), fresh = now - G.t > WHEEL_GAP;
        G.t = now;
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 33; else if (e.deltaMode === 2) dy *= 400;
        const a = Math.abs(dy);
        if (fresh) {
          const t = e.target;
          G.vol = t instanceof W.Node && host.contains(t) && !(t.closest && t.closest('.up-menu, .up-ext')) && !covered() && a > Math.abs(e.deltaX) && inZone(e);
          G.acc = 0; G.peak = 0; G.fine = a < 50;
        }
        if (!G.vol) return;
        e.preventDefault(); e.stopImmediatePropagation();
        // трекпад: после взмаха система ещё шлёт затухающий хвост; он не должен крутить громкость дальше
        G.peak = Math.max(G.peak, a);
        if (G.fine && G.peak >= 30 && a < G.peak * 0.45) return;
        if (G.acc * dy < 0) G.acc = 0;
        G.acc += dy;
        while (Math.abs(G.acc) >= 60) { vol(G.acc < 0 ? 0.05 : -0.05, true); G.acc -= Math.sign(G.acc) * 60; }
        show();
      };
      W.addEventListener('wheel', S.onWheel, { passive: false, capture: true });
      host.addEventListener('pointermove', (e) => { const on = e.pointerType !== 'touch' && !covered() && mode() !== 'full' && !isFs() && inZone(e); if (on !== box.classList.contains('up-wz-in')) box.classList.toggle('up-wz-in', on); }, { passive: true });
      host.addEventListener('pointerleave', () => box.classList.remove('up-wz-in'));
    }
