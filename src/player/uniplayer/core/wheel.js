//! громкость колесом
    // ---------- колесо ----------
    // Громкость меняется в правой нижней четверти плеера (настройка wheel: quarter | half | full | off), в полном экране над всем кадром;
    // после первого запуска, и на паузе тоже. Всё остальное листает страницу: события не трогаем.
    // ЖЕСТ решается по первому событию и не меняет смысл до паузы WHEEL_GAP: страница едет, и зона может сама оказаться под курсором.
    // Поэтому слушаем колесо на всей странице, даже вне плеера.
    const WHEEL_GAP = 300;
    function bindWheel(host, vol) {
      const box = el('div', { class: 'up-wz', 'aria-hidden': 'true' }, '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 5V4L8 9z"/><path class="up-wz-a" d="M16.5 8.5a5 5 0 0 1 0 7"/></svg><span class="up-wz-l"><i></i></span><span class="up-wz-n"></span>');
      S.art.template.$player.appendChild(box);
      const num = box.querySelector('.up-wz-n');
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
    }
