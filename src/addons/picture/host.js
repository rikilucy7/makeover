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
    // кнопка: у Uniplayer строка в меню «Улучшения» (toggle = выключатель в строке), у родного плеера в ряду перед «Настройки»;
    // false = ставить ещё некуда
    addButton(h, btn, name, index, toggle) {
      if (h.up) {
        btn.classList.add('up-btn');
        h.up.addButton({ name, index, html: btn, toggle });
        return btn.isConnected;
      }
      const row = h.root.querySelector('.player-controls-row');
      if (!row) return false;
      row.insertBefore(btn, row.querySelector('.btn-settings') || null);
      return true;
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

  // клавиши ⌥E, ⌥H, ⌥M и выключатели в «Улучшениях»
  function toggleMain() { set('on', !S.on); toast(S.on ? 'Улучшение: вкл' : 'Улучшение: выкл'); }
  // выключатель показывает то, что действует: при выключенной «Картинке» он погашен, а включение включает и её
  function flip(live, write) { const on = !(S.on && live); if (on && !S.on) set('on', true); write(on); return on; }
  function toggleHdr() {
    if (!hdrAvail()) return toast('HDR: экран без HDR');
    toast(flip(S.hdr, (on) => set('hdr', on)) ? 'HDR: вкл' : 'HDR: выкл');
  }
  function toggleSmooth() {
    toast(flip(S.frc > 0, (on) => frcSet('frc', on ? S.frcLast || 2 : 0)) ? 'Плавность: ' + FRC_NAMES[Math.min(S.frc, FRC_MAX)] : 'Плавность: выкл');
  }
  // решает только за этот фильм (сериал): когда включать на остальных, выбирают в окне «Аниме»
  function toggleAnime() {
    const on = flip(anMode() > 0, (v) => { if (anMode() > 0 !== v) set('aPick', anOthers().concat([[anKey(), +v]]).slice(-200)); });
    toast(`Аниме: ${on ? 'вкл' : 'выкл'} для этого фильма`);
  }

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && openId) { openPanel(null); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const g = { KeyH: 'hdr', KeyB: 'hfx', KeyM: 'smooth', KeyQ: 'nets' }[e.code];
    if (g && !groupOn(g)) return;
    if (e.code === 'KeyE') toggleMain();
    else if (e.code === 'KeyC') { set('split', !S.split); toast(S.split ? (S.hdr && hdrWant() && S.hdrSplit ? 'Шторка: слева без HDR' : 'Шторка: слева оригинал') : 'Шторка выключена'); }
    else if (e.code === 'KeyH') toggleHdr();
    else if (e.code === 'KeyB') { if (!e.repeat) markNow(); }
    else if (e.code === 'KeyM') { if (!e.repeat) toggleSmooth(); }
    else if (e.code === 'KeyQ') { if (!e.repeat) srCompare(); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
