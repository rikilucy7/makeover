//! хост плеера (Uniplayer или родной Vidstack), кнопка и всплывающая подпись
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

  // щелчок мимо панели и кнопок закрывает её
  document.addEventListener('pointerdown', (e) => {
    if (!openId || !POP[openId]) return;
    if (POP[openId].contains(e.target) || Object.values(BTN).some((b) => b.contains(e.target))) return;
    openPanel(null);
  }, true);

  function toast(text, ms = 1200, corner = false) {
    if (!ui) return;
    let t = ui.player.querySelector('.vx-toast');
    if (!t) { t = document.createElement('div'); t.className = 'vx-toast'; ui.player.appendChild(t); }
    t.classList.toggle('vx-corner', corner);
    t.textContent = text;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.remove(), ms);
  }

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && openId) { openPanel(null); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const g = { KeyH: 'hdr', KeyB: 'hfx', KeyM: 'smooth', KeyQ: 'nets' }[e.code];
    if (g && !groupOn(g)) return;
    if (e.code === 'KeyE') { set('on', !S.on); toast(S.on ? 'Улучшение: вкл' : 'Улучшение: выкл'); }
    else if (e.code === 'KeyC') { set('split', !S.split); toast(S.split ? (S.hdr && hdrWant() && S.hdrSplit ? 'Шторка: слева без HDR' : 'Шторка: слева оригинал') : 'Шторка выключена'); }
    else if (e.code === 'KeyH') {
      if (!hdrAvail()) { toast('HDR: экран без HDR'); }
      else { set('hdr', !S.hdr); toast(S.hdr ? 'HDR: вкл' : 'HDR: выкл'); }
    }
    else if (e.code === 'KeyB') { if (!e.repeat) markNow(); }
    else if (e.code === 'KeyM') { if (e.repeat) return; frcSet('frc', S.frc > 0 ? 0 : (S.frcLast || 2)); toast(S.frc > 0 ? 'Плавность: ' + FRC_NAMES[Math.min(S.frc, FRC_MAX)] : 'Плавность: выкл'); }
    else if (e.code === 'KeyQ') { if (!e.repeat) srCompare(); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
