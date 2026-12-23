//! кнопка темы и «наверх»
  // ======================================================================
  // Кнопка в шапке
  // ======================================================================
  const ICONS = {
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2z"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  };
  let btn = null;
  function updateButton() {
    if (!btn) return;
    btn.innerHTML = ICONS[mode];
    btn.title = LABELS[mode] + ' (нажмите, чтобы сменить)';
    btn.setAttribute('aria-label', LABELS[mode]);
  }
  function setMode(m) {
    mode = m;
    GM_setValue('mode', mode);
    setTheme(true);
  }
  // Кнопка живёт в углу, вне корня React (#__next): гидратации не мешает. Вешаем её после загрузки.
  let loadedAt = 0;
  function mountButton() {
    if (!document.body || !loadedAt || btn && btn.isConnected) return;
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'kt-toggle';
      btn.type = 'button';
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
      });
      updateButton();
    }
    document.body.append(btn);
    mountTop();
  }

  // «наверх»: показывается после прокрутки на экран, плавно возвращает к началу
  let topBtn = null, topTick = 0;
  function updateTop() {
    topTick = 0;
    if (topBtn) topBtn.classList.toggle('kt-show', scrollY > innerHeight * 0.9);
    updateAway();
  }
  // кнопки уходят, если в их углу сейчас виден плеер (video/iframe трейлера); полноэкранный режим их и так скрывает
  function updateAway() {
    if (!btn || !topBtn) return;
    const zone = { l: innerWidth - 14 - 36 - 12, t: innerHeight - 60 - 36 - 12, r: innerWidth, b: innerHeight };
    let hit = false;
    for (const m of document.querySelectorAll('video,iframe')) {
      const r = m.getBoundingClientRect();
      if (r.width * r.height < 15000) continue;
      const cs = getComputedStyle(m);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      if (r.left < zone.r && r.right > zone.l && r.top < zone.b && r.bottom > zone.t) { hit = true; break; }
    }
    btn.classList.toggle('kt-away', hit);
    topBtn.classList.toggle('kt-away', hit);
  }
  function mountTop() {
    if (topBtn && topBtn.isConnected) return;
    if (!topBtn) {
      topBtn = document.createElement('button');
      topBtn.id = 'kt-top';
      topBtn.type = 'button';
      topBtn.title = 'Наверх';
      topBtn.setAttribute('aria-label', 'Наверх');
      topBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
      topBtn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        scrollTo({ top: 0, behavior: 'smooth' });
      });
      addEventListener('scroll', () => { if (!topTick) topTick = requestAnimationFrame(updateTop); }, { passive: true });
      addEventListener('resize', () => { if (!topTick) topTick = requestAnimationFrame(updateTop); });
      setInterval(() => { if (!document.hidden) updateAway(); }, 1200);   // плеер может появиться и без прокрутки
    }
    document.body.append(topBtn);
    updateTop();
  }

  GM_registerMenuCommand('Тема: как в системе', () => setMode('auto'));
  GM_registerMenuCommand('Тема: тёмная', () => setMode('dark'));
  GM_registerMenuCommand('Тема: светлая', () => setMode('light'));
  GM_registerMenuCommand('Убрать лишнее: вкл/выкл', () => {
    clean = !clean;
    GM_setValue('clean', clean);
    try { localStorage.setItem('kt-clean', clean ? '1' : '0'); } catch (e) { /* ignore */ }
    DOC.classList.toggle('kt-clean', clean);
  });
  sysDark.addEventListener('change', () => { if (mode === 'auto') setTheme(true); });
