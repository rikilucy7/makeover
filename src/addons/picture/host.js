//! кнопка, панель и всплывающая подпись в Плеере
  /*@include ../host.js*/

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
