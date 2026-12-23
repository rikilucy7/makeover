//! отдых HDR без источников света и связь со звуком (__kaSnd)
  // HDR по требованию. Источник есть, если хоть один блок поднят сильнее HDR_IDLE_G или на карте есть огонь/вспышка.
  // Просыпание: чтение приходит через ~1–5 мс после отправки кадра, сразу перерисовываем ЭТОТ ЖЕ кадр с HDR (kick -> rAF),
  // так что без подъёма остаётся только первый показ кадра с источником (до одного обновления экрана), а не весь кадр видео.
  function hdrIdleSeen(cur, u, now) {
    const act = u[0] > HDR_IDLE_G * 1000 || u[2] > 0 || u[3] > 0;
    if (act) {
      cur.hSeen = now;
      if (cur.hIdle) { hdrWake(cur, 'картинка'); if (cur === st) kick(); }
    } else if (!cur.hIdle && S.hdrIdle && now - cur.hSeen > HDR_IDLE_MS && !cur.video.paused) {
      cur.hIdle = true;
      cur.hIdleAt = now;
      if (cur === st) kick();
    }
  }
  // пробуждения идут в журнал Плеера: по ним видно, как часто HDR засыпает и сколько спал
  function hdrWake(cur, why) {
    cur.hIdle = false;
    cur.hWake++;
    easeNote('HDR проснулся', { по: why, спал: Math.round((performance.now() - cur.hIdleAt) / 100) / 10, раз: cur.hWake });
  }
  // «Звук подтверждает вспышку»: удар в низких частотах (анализатор «Kinopub: звук» до задержки под плавность)
  function sndPoll(cur) {
    const now = performance.now();
    const sn = cur.snd || (cur.snd = { ok: false, live: false, conf: 0, t: 0, hitT: -1e9, preT: -1e9, lead: 0, n: 0 });
    let r = null;
    try { const k = UW.__kaSnd; r = k && typeof k.read === 'function' ? k.read(cur.video) : null; } catch (e) { r = null; }
    const dt = sn.t ? Math.min(1000, now - sn.t) : 0;
    sn.t = now;
    sn.conf *= Math.exp(-dt / SND_TAU);
    sn.ok = !!(r && r.ok);
    sn.live = sn.ok && !!r.live;
    sn.lead = sn.ok ? +r.lead || 0 : 0;
    if (!sn.live) { sn.conf = 0; return sn; }
    if (r.s > 0.25) {
      if (now - sn.hitT > 250) { sn.n++; if (r.s > 0.6 && sn.lead >= 25) sn.preT = now; }
      sn.hitT = now;
      sn.conf = Math.max(sn.conf, r.s);
      if (cur.hIdle) { cur.hSeen = now; hdrWake(cur, 'звук'); if (cur === st) kick(); }
    }
    return sn;
  }
  // предвспышка: удар виден в звуке за lead мс до показа (только при плавности); к удару окружение темнеет на PRE_K, после него за 120 мс отпускает
  function sndPre(sn, now) {
    const L = sn.lead, d = now - sn.preT;
    if (L < 25 || d < 0 || d > L + 120) return 0;
    if (d < L) { const t = d / L; return PRE_K * t * t * (3 - 2 * t); }
    return PRE_K * (1 - (d - L) / 120);
  }
  // доля времени в покое (для строки состояния): считается по кадрам видео
  function hdrIdleClock(s, idle) {
    const now = performance.now();
    if (s.hIdleT && now - s.hIdleT < 250) { const dt = now - s.hIdleT; s.hIdleMs = s.hIdleMs * Math.exp(-dt / 30000) + (idle ? dt : 0); s.hAllMs = (s.hAllMs || 0) * Math.exp(-dt / 30000) + dt; }
    s.hIdleT = now;
  }
