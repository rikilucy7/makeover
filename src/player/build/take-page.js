//! вставка сборки: Плеер забирает страницу у старого экземпляра Uniplayer
  // ----- Плеер забирает страницу у любого старого экземпляра Uniplayer (отдельный скрипт, Плеер 2.0, прежние сборки) -----
  // Он мог подменить video_Init раньше нас, поэтому его запуск core.start перенаправляем к себе; свой плеер он уже не построит.
  if (PREV && PREV.core) {
    const pc = PREV.core;
    try { pc.msGuard(false); } catch (e) { /* ignore */ }
    const built = pc.state && pc.state.art && !pc.state.destroyed, raw = built && PREV.media && PREV.media.raw, pa = pc.state && pc.state.adapter;
    if (built) { try { pc.stop(); } catch (e) { warn('прежний плеер', e); } }
    pc.start = (a, media) => { if (adapter.adopt) adapter.adopt(core, media.raw, a); return new Promise(() => {}); };
    if (built && adapter.adopt) setTimeout(() => adapter.adopt(core, raw, pa), 0);
    log('страница забрана у', PREV.bundle || 'отдельного Uniplayer');
  }
