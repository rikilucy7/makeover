//! хост плеера (Uniplayer или родной Vidstack), кнопка, подпись
  // ======================================================================
  // Хост плеера: общий плеер Uniplayer (Kinopub и Krasview) или родной плеер Kinopub (Vidstack)
  // ======================================================================
  // Uniplayer живёт в мире страницы (window.__uniplayer): claimed = он занял страницу, родной плеер скрыт и пуст.
  // Пока Uniplayer собирается (нет video/root), ничего не делаем. Если он не поднялся и вернул родной (claimed = false),
  // работаем с родным, как раньше.
  const UW = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const HOST = {
    up() { try { const u = UW.__uniplayer; return u && u.claimed ? u : null; } catch (e) { return null; } },
    find() {
      const u = HOST.up();
      if (u) return u.video && u.root ? { up: u, root: u.root, video: u.video } : null;
      const root = document.querySelector('media-player');
      return root ? { up: null, root, video: root.querySelector('media-provider video') } : null;
    },
    // кнопка в ряду управления: у Uniplayer через addButton (правый ряд Artplayer), у родного плеера перед «Настройки»;
    // false = ряда ещё нет
    addButton(h, btn, name, index) {
      if (h.up) {
        try { if (h.up.art && h.up.art.controls[name]) h.up.art.controls.remove(name); } catch (e) { /* ignore */ }
        btn.classList.add('up-btn');
        h.up.addButton({ name, index, html: btn });
        return btn.isConnected;   // addButton отдаёт не элемент, а компонент Artplayer: проверяем по самой кнопке
      }
      const row = h.root.querySelector('.player-controls-row');
      if (!row) return false;
      row.insertBefore(btn, row.querySelector('.btn-settings') || null);
      return true;
    },
    dropButton(h, name) {
      try { if (h && h.up && h.up.art && h.up.art.controls[name]) h.up.art.controls.remove(name); } catch (e) { /* ignore */ }
    },
    // панель внутри Uniplayer: события не доходят до плеера (клик не ставит паузу), колесо не меняет громкость (.up-ext)
    isolate(pop) {
      pop.classList.add('up-ext');
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    },
  };

  function mountUi(h) {
    const player = h.root;
    if (ui && ui.player === player && ui.btn.isConnected && player.contains(ui.pop)) return;
    if (ui) { ui.btn.remove(); ui.pop.remove(); HOST.dropButton(h, 'ka'); }
    const btn = document.createElement(h.up ? 'div' : 'button');
    if (!h.up) { btn.type = 'button'; btn.className = 'control-button ka-btn'; } else btn.className = 'ka-btn';
    btn.setAttribute('aria-label', 'Звук');
    btn.title = `Звук (${MOD}X вкл/выкл, ${MOD}N ровная громкость)`;
    btn.innerHTML = ICON;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPop(!ui.pop.classList.contains('open')); });
    if (!HOST.addButton(h, btn, 'ka', 11)) return;
    const pop = buildPop();
    if (h.up) HOST.isolate(pop);
    player.appendChild(pop);
    ui = { player, btn, pop };
    syncUi();
  }

  document.addEventListener('pointerdown', (e) => {
    if (!ui || !ui.pop.classList.contains('open')) return;
    if (ui.pop.contains(e.target) || ui.btn.contains(e.target)) return;
    openPop(false);
  }, true);

  function toast(text) {
    if (!ui) return;
    let t = ui.player.querySelector('.ka-toast');
    if (!t) { t = document.createElement('div'); t.className = 'ka-toast'; ui.player.appendChild(t); }
    t.textContent = text;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.remove(), 1200);
  }

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && ui && ui.pop.classList.contains('open')) { openPop(false); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (e.code === 'KeyX') { S.master = !S.master; onAnyChange(); if (S.master) resumeOwn(); toast(S.master ? 'Звук: обработка вкл' : 'Звук: оригинал'); }
    else if (e.code === 'KeyN' && !S.master) toast(`Сначала включите улучшение звука: ${MOD}X`);
    else if (e.code === 'KeyN') {
      const n = S[activeProfile()].night;
      n.on = !n.on;
      onAnyChange(); toast(n.on ? 'Ровная громкость: вкл' : 'Ровная громкость: выкл');
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
