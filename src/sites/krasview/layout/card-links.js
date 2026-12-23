//! ссылки карточек ведут сразу на видео
  // =====================================================================
  // 2. Каталоги и блоки карточек: ссылка ведёт сразу на видео (по наведению узнаём адрес и подменяем href)
  // =====================================================================
  const CARD = 'ul.channel-gallery li > a, ul.channel-gallery-small li > a, .kvl-grid > a.kvl-card';
  function initCards() {
    if (!S.direct) return;
    const cardOf = (t) => { const a = t && t.closest ? t.closest(CARD) : null; return a && chInfo(a.href) ? a : (a && a.dataset.kvlOrig ? a : null); };
    let timer = 0, cur = null;
    const apply = (a, v) => { if (!v || a.dataset.kvlOrig) return; a.dataset.kvlOrig = a.href; a.href = v; };
    const warm = (a) => {
      const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci || a.dataset.kvlOrig || isRm(ci)) return;
      const c = cachedVideo(ci);
      if (c) { apply(a, c); return; }
      resolveChannel(ci).then((v) => apply(a, v));
    };
    D.addEventListener('pointerover', (e) => {
      const a = cardOf(e.target); if (!a || a === cur) return;
      cur = a; clearTimeout(timer);
      if (e.pointerType === 'touch') warm(a); else timer = setTimeout(() => warm(a), 130);
    }, true);
    D.addEventListener('pointerout', (e) => { if (cur && !cur.contains(e.relatedTarget)) { clearTimeout(timer); cur = null; } }, true);
    D.addEventListener('touchstart', (e) => { const a = cardOf(e.target); if (a) warm(a); }, { capture: true, passive: true });
    // ⌘/Ctrl/Shift/Alt/средняя кнопка: как раньше, на страницу канала (метка kvl-stay отключает переход)
    // Подмена временная: перед следующим обычным щелчком или Enter ссылка возвращается как была
    const stay = (a) => {
      if (a.dataset.kvlBack) return;
      const o = a.dataset.kvlOrig || a.href; if (/kvl-stay/.test(o)) return;
      a.dataset.kvlBack = a.href; a.dataset.kvlOrig = o; a.href = o.replace(/#.*$/, '') + '#kvl-stay';
    };
    const unstay = (a) => {
      const b = a.dataset.kvlBack; if (!b) return;
      delete a.dataset.kvlBack;
      if (b === a.dataset.kvlOrig) delete a.dataset.kvlOrig;   // адрес видео ещё не был известен: пусть наведение найдёт его снова
      a.href = b;
    };
    const onDown = (e) => {
      const a = cardOf(e.target); if (!a) return;
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) stay(a); else unstay(a);
    };
    D.addEventListener('pointerdown', onDown, true);
    D.addEventListener('keydown', (e) => { if (e.key === 'Enter') onDown(e); }, true);
  }
