//! кнопка, панель и подпись в Плеере
  /*@include ../host.js*/

  function mountUi(h) {
    const player = h.root;
    if (ui && ui.player === player && ui.btn.isConnected && player.contains(ui.pop)) return;
    if (ui) { ui.btn.remove(); ui.pop.remove(); }
    const btn = document.createElement('div');
    btn.className = 'ka-btn';
    btn.setAttribute('aria-label', 'Звук');
    btn.title = `Звук (${MOD}X вкл/выкл, ${MOD}N ровная громкость)`;
    btn.innerHTML = rkIcon('sound');
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPop(!ui.pop.classList.contains('open')); });
    if (!HOST.addButton(h, btn, 'a-ka', 11, toggleMaster)) return;
    const pop = buildPop();
    HOST.isolate(pop);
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

  // ⌥X и выключатель в «Улучшениях»
  function toggleMaster() { S.master = !S.master; onAnyChange(); if (S.master) resumeOwn(); toast(S.master ? 'Звук: обработка вкл' : 'Звук: оригинал'); }

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && ui && ui.pop.classList.contains('open')) { openPop(false); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (e.code === 'KeyX') toggleMaster();
    else if (e.code === 'KeyN' && !S.master) toast(`Сначала включите улучшение звука: ${MOD}X`);
    else if (e.code === 'KeyN') {
      const n = S[activeProfile()].night;
      n.on = !n.on;
      onAnyChange(); toast(n.on ? 'Ровная громкость: вкл' : 'Ровная громкость: выкл');
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
