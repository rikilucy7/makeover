// ==UserScript==
// @name         YouTube Fast Start
// @namespace    rikilucy7
// @version      2.2
// @description  Быстрый старт видео + слепой A/B тест + качество 1080p на каждом новом видео (ручной выбор не трогает). Option+Shift+Y — режим, Option+Shift+S — статистика
// @match        https://www.youtube.com/*
// @grant        none
// @run-at       document-start
// @sandbox      raw
// @inject-into  page
// ==/UserScript==

(function () {
  'use strict';

  // ======================================================================
  // Настройки
  // ======================================================================
  const HOLD_TIMEOUT = 3000;   // рекомендации покажутся максимум через 3 с
  const PREFERRED    = 'hd1080'; // качество нового видео: максимум из доступных, но не выше этого
  const QUALITY_TRY_MS = 5000;   // сколько ждать, пока плеер отдаст список уровней качества

  // ======================================================================
  // Режим: blind (монетка) / on / off
  // ======================================================================
  const MODES = ['blind', 'on', 'off'];
  let mode = localStorage.getItem('yfs:mode');
  if (!MODES.includes(mode)) mode = 'blind';

  let ACTIVE = false;     // включены ли оптимизации прямо сейчас
  let navActive = false;  // с какими настройками начался текущий переход (для статистики)

  function roll() {
    ACTIVE = mode === 'on' ? true : mode === 'off' ? false : Math.random() < 0.5;
  }
  roll();
  navActive = ACTIVE;

  const isWatch = () => location.pathname === '/watch';
  const isMainVideo = (v) =>
    v instanceof HTMLVideoElement &&
    v.classList.contains('html5-main-video') &&
    !v.closest('ytd-video-preview, #inline-preview-player');

  // ======================================================================
  // CSS
  // ======================================================================
  const style = document.createElement('style');
  style.textContent = `
    html.yfs-hold ytd-watch-flexy #related { display: none !important; }
    ytd-watch-flexy #related { animation: yfs-in .3s ease; }
    @keyframes yfs-in { from { opacity: 0; } to { opacity: 1; } }
  `;
  document.documentElement.appendChild(style);

  // ======================================================================
  // [A] Телеметрия → фейковый 204, в сеть не идём
  // ======================================================================
  // НЕ трогаем /api/stats/watchtime и /api/stats/playback — история и «продолжить просмотр»
  const BLOCK = ['/api/stats/qoe', '/ptracking', '/youtubei/v1/log_event', '/generate_204', '/csi_204'];
  let blocked = 0;

  const isJunk = (url) => {
    try {
      const p = new URL(url, location.href).pathname;
      return BLOCK.some(b => p.startsWith(b));
    } catch { return false; }
  };

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    if (ACTIVE) {
      const url = input instanceof Request ? input.url : String(input);
      if (isJunk(url)) { blocked++; return Promise.resolve(new Response(null, { status: 204 })); }
    }
    return origFetch.apply(this, arguments);
  };

  if (navigator.sendBeacon) {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      if (ACTIVE && isJunk(url)) { blocked++; return true; }
      return origBeacon(url, data);
    };
  }

  // ======================================================================
  // [B] Рекомендации справа — только после первого кадра
  // ======================================================================
  let holdTimer = null;

  function hold() {
    document.documentElement.classList.add('yfs-hold');
    clearTimeout(holdTimer);
    holdTimer = setTimeout(release, HOLD_TIMEOUT);
  }

  function release() {
    clearTimeout(holdTimer);
    document.documentElement.classList.remove('yfs-hold');
  }

  if (isWatch() && navActive) hold();

  // ======================================================================
  // [1] Переход на нажатии кнопки мыши, а не на отпускании (~100 мс)
  // ======================================================================
  let lastDown = -1e9;
  let suppressClickUntil = 0;

  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href*="/watch?"]');
    if (!a) return;
    const btn = e.target.closest('button, [role="button"], yt-icon-button, ytd-menu-renderer');
    if (btn && a.contains(btn)) return;  // кнопки «⋮», «Смотреть позже» на превью не трогаем

    lastDown = performance.now();        // время засекаем в обоих режимах — замер честный
    if (!ACTIVE) return;

    preconnect(true);
    suppressClickUntil = lastDown + 1500;
    a.click();                           // синтетический клик → YouTube сразу начинает переход
  }, true);

  // настоящий клик после отпускания глушим — иначе он прилетит уже в плеер и поставит видео на паузу
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || performance.now() > suppressClickUntil) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    suppressClickUntil = 0;
  }, true);

  // ======================================================================
  // [2] Прогрев соединения с видеосервером googlevideo
  // ======================================================================
  const HOSTS_KEY = 'yfs:hosts';

  function loadHosts() {
    try { return JSON.parse(localStorage.getItem(HOSTS_KEY)) || []; } catch { return []; }
  }

  function rememberHost(host) {
    let hosts = loadHosts().filter(h => h !== host);
    hosts.unshift(host);
    localStorage.setItem(HOSTS_KEY, JSON.stringify(hosts.slice(0, 3)));
  }

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.name.includes('googlevideo.com/videoplayback')) {
          try { rememberHost(new URL(e.name).host); } catch {}
        }
      }
    }).observe({ type: 'resource', buffered: true });
  } catch {}

  let lastPre = -1e9;

  function preconnect(force) {
    if (!ACTIVE) return;
    const now = performance.now();
    if (!force && now - lastPre < 4000) return;  // соединение живёт ~10 с, чаще смысла нет
    lastPre = now;

    document.querySelectorAll('link[data-yfs]').forEach(l => l.remove());
    const parent = document.head || document.documentElement;
    for (const h of loadHosts()) {
      for (const cors of [false, true]) {        // разные пулы соединений — греем оба
        const l = document.createElement('link');
        l.rel = 'preconnect';
        l.href = 'https://' + h;
        if (cors) l.crossOrigin = 'anonymous';
        l.dataset.yfs = '1';
        parent.appendChild(l);
      }
    }
  }

  preconnect(true);

  document.addEventListener('mouseover', (e) => {
    if (e.target.closest && e.target.closest('a[href*="/watch?"]')) preconnect(false);
  }, true);

  // ======================================================================
  // [5] Качество нового видео: один раз на видео, потом руки прочь
  // ======================================================================
  // Для каждого НОВОГО video id (SPA-переход, плейлист, автопереход) один раз
  // ставим максимум из доступных, не выше PREFERRED. Никогда не ставим 'auto'.
  // После этого для данного видео не трогаем качество вообще: ни на loadstart,
  // ни на смене качества — ручной выбор в меню остаётся.
  const player = () => document.getElementById('movie_player');
  const Q_RANK = ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];
  let qDoneId = null;    // видео, для которого выставление уже сделано (или сдались)
  let qTimer = null;
  let qTryId = null;     // видео, для которого идут попытки

  function curVideoId() {
    try {
      const p = player();
      const id = p && p.getVideoData && p.getVideoData().video_id;
      if (id) return id;
    } catch {}
    return new URLSearchParams(location.search).get('v');
  }

  function pickQuality(levels) {
    const ranked = levels.filter(l => Q_RANK.includes(l)).sort((x, y) => Q_RANK.indexOf(y) - Q_RANK.indexOf(x));
    if (!ranked.length) return null;
    const cap = Q_RANK.indexOf(PREFERRED);
    return ranked.find(l => Q_RANK.indexOf(l) <= cap) || ranked[ranked.length - 1];
  }

  function applyQuality(id) {
    const p = player();
    if (!p || !p.getAvailableQualityLevels) return false;
    const q = pickQuality(p.getAvailableQualityLevels() || []);
    if (!q) return false;                    // плеер ещё не отдал уровни — повторим
    try { p.setPlaybackQualityRange(q, q); } catch {}
    try { if (p.setPlaybackQuality) p.setPlaybackQuality(q); } catch {}
    return true;
  }

  function ensureQuality() {
    if (!isWatch()) return;
    const id = curVideoId();
    if (!id || id === qDoneId || id === qTryId) return;   // уже сделано или уже пробуем
    clearTimeout(qTimer);
    qTryId = id;
    const t0 = performance.now();
    const step = () => {
      if (curVideoId() !== id || !isWatch()) { qTryId = null; return; }   // ушли — новое видео обработает своя проверка
      let ok = false;
      try { ok = applyQuality(id); } catch {}
      if (ok || performance.now() - t0 > QUALITY_TRY_MS) {
        qDoneId = id; qTryId = null;         // дальше этого видео не касаемся
        return;
      }
      qTimer = setTimeout(step, 250);
    };
    step();
  }

  // Только проверка «новое ли видео»; на уже обработанном видео ничего не делают.
  document.addEventListener('loadstart', (e) => { if (isMainVideo(e.target)) ensureQuality(); }, true);
  document.addEventListener('yt-navigate-finish', ensureQuality);
  document.addEventListener('yt-page-data-updated', ensureQuality);

  // ======================================================================
  // Навигация (YouTube — SPA)
  // ======================================================================
  let navStart = 0;     // 0 = начало загрузки вкладки
  let kind = 'full';    // full — открыл вкладку, spa — переход внутри YouTube
  let measured = false;

  document.addEventListener('yt-navigate-start', (e) => {
    const now = performance.now();
    navStart = now - lastDown < 1500 ? lastDown : now;  // считаем от нажатия кнопки мыши
    kind = 'spa';
    measured = false;
    navActive = ACTIVE;
    const url = (e.detail && e.detail.url) || '';
    if (navActive && url.includes('/watch')) hold();
  });

  document.addEventListener('yt-navigate-finish', () => {
    if (!isWatch()) release();
    roll();  // монетка для следующего перехода
  });

  // ======================================================================
  // [4] Замер + слепой тест
  // ======================================================================
  document.addEventListener('playing', (e) => {
    const v = e.target;
    if (!isMainVideo(v) || !isWatch()) return;

    release();

    ensureQuality();

    if (measured) return;
    measured = true;
    record(performance.now() - navStart);
  }, true);

  const STATS_KEY = 'yfs:stats';

  function loadStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STATS_KEY));
      if (s && s.on && s.off) return s;
    } catch {}
    return { on: { full: [], spa: [] }, off: { full: [], spa: [] } };
  }

  function record(ms) {
    const s = loadStats();
    const arr = s[navActive ? 'on' : 'off'][kind];
    arr.push(Math.round(ms));
    if (arr.length > 50) arr.splice(0, arr.length - 50);
    localStorage.setItem(STATS_KEY, JSON.stringify(s));

    // в слепом режиме НЕ показываем, были ли оптимизации
    const label = kind === 'full' ? 'загрузка' : 'переход';
    const modeTag = mode === 'blind' ? '' : ` · ${navActive ? 'ВКЛ' : 'ВЫКЛ'}`;
    toast(`▶ ${(ms / 1000).toFixed(2)} с · ${label}${modeTag}`);
  }

  const median = (a) => {
    if (!a.length) return NaN;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const sec = (ms) => isNaN(ms) ? '—' : (ms / 1000).toFixed(2) + ' с';

  function showStats() {
    const s = loadStats();
    const lines = [];
    for (const [k, title] of [['spa', 'Переходы'], ['full', 'Загрузки']]) {
      const on = s.on[k], off = s.off[k];
      if (!on.length && !off.length) continue;
      const mOn = median(on), mOff = median(off);
      let line = `${title}:  ВКЛ ${sec(mOn)} (${on.length})  ·  ВЫКЛ ${sec(mOff)} (${off.length})`;
      if (on.length && off.length) {
        const d = Math.round((mOff - mOn) / mOff * 100);
        line += d >= 0 ? `  ·  быстрее на ${d}%` : `  ·  медленнее на ${-d}%`;
      }
      lines.push(line);
    }
    lines.push(`Режим: ${mode === 'blind' ? 'слепой тест' : mode === 'on' ? 'всегда ВКЛ' : 'всегда ВЫКЛ'}`);
    toast(lines.length > 1 ? lines.join('\n') : 'Замеров пока нет — посмотри пару видео', 9000);
    console.log('[YT Fast Start] stats', s);
  }

  // ======================================================================
  // Плашка (без innerHTML — на YouTube его режет Trusted Types)
  // ======================================================================
  let toastEl = null, hideTimer = null;

  function toast(msg, ms = 3500) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      Object.assign(toastEl.style, {
        position: 'fixed', top: '68px', right: '24px', zIndex: 2147483647,
        background: 'rgba(15,15,15,.92)', color: '#fff',
        padding: '9px 15px', borderRadius: '14px', whiteSpace: 'pre-line',
        font: '500 13px/1.5 system-ui, -apple-system, sans-serif',
        pointerEvents: 'none', opacity: '0', transform: 'translateY(-6px)',
        transition: 'opacity .2s ease, transform .2s ease',
      });
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    requestAnimationFrame(() => {
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateY(0)';
    });
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translateY(-6px)';
    }, ms);
  }

  // ======================================================================
  // Хоткеи (на Маке Alt = Option)
  //   Option+Shift+Y — режим: слепой → всегда ВКЛ → всегда ВЫКЛ
  //   Option+Shift+S — статистика
  //   Option+Shift+R дважды — сбросить статистику
  // ======================================================================
  let resetArmed = 0;

  document.addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey) return;

    if (e.code === 'KeyY') {
      e.preventDefault();
      mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
      localStorage.setItem('yfs:mode', mode);
      roll();
      toast(mode === 'blind' ? '🎲 Слепой тест' : mode === 'on' ? '⚡ Всегда ВКЛ' : '⛔ Всегда ВЫКЛ');
    }

    if (e.code === 'KeyS') { e.preventDefault(); showStats(); }

    if (e.code === 'KeyR') {
      e.preventDefault();
      if (performance.now() - resetArmed < 2000) {
        localStorage.removeItem(STATS_KEY);
        toast('🗑 Статистика сброшена');
        resetArmed = 0;
      } else {
        resetArmed = performance.now();
        toast('Нажми ещё раз, чтобы сбросить статистику');
      }
    }
  }, true);
})();