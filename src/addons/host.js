//! связь допа с Плеером: только его интерфейс для допов (window.__uniplayer, описан в src/player/addon.js)
  // ======================================================================
  // Плеер
  // ======================================================================
  // claimed = Плеер занял страницу. Пока он собирается (нет video/root), ничего не делаем.
  const UW = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const HOST = {
    up() { try { const u = UW.__uniplayer; return u && u.claimed && u.contract ? u : null; } catch (e) { return null; } },
    find() { const u = HOST.up(); return u && u.video && u.root ? { up: u, root: u.root, video: u.video } : null; },
    // строка в меню «Улучшения» (toggle = выключатель в строке); false = меню ещё нет, пробуем позже
    addButton(h, btn, name, index, toggle) {
      h.up.addButton({ name, index, html: btn, toggle });
      return btn.isConnected;
    },
    // панель внутри плеера: события не доходят до него (клик не ставит паузу), колесо не меняет громкость (.up-ext)
    isolate(pop) {
      pop.classList.add('up-ext');
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    },
  };
