// ==UserScript==
// @name         YouTube: громкость колесом над плеером
// @namespace    rikilucy7.youtube.wheel-volume
// @version      1.1.0
// @description  Колесо мыши / жест трекпада над плеером YouTube меняет громкость (шаг 5%), пока видео играет; на паузе, в конце и на заставке колесо листает страницу как обычно. Индикатор поверх плеера. Меню настроек, панели с прокруткой, превью на главной и Shorts не затрагиваются.
// @match        https://www.youtube.com/*
// @exclude      https://www.youtube.com/embed/*
// @grant        none
// @run-at       document-start
// @inject-into  page
// ==/UserScript==

(function () {
  'use strict';
  if (window !== window.top) return;

  const STEP = 5;          // шаг громкости, %
  const NOTCH_PX = 100;    // один «щелчок» колеса мыши (Chrome даёт deltaY = 100)
  const SOFT_PX = 60;      // порог накопленной дельты для трекпада и мелких событий
  const GAP_MS = 350;      // пауза между жестами: накопленный остаток сбрасывается
  const OSD_MS = 800;      // сколько держится индикатор
  const LINE_PX = 33;      // deltaMode LINE (Firefox: 3 строки на щелчок) в пикселях

  // Всё, над чем колесо нужно оставить как есть: меню плеера (шестерёнка, качество, субтитры,
  // контекстное), панели и карточки поверх видео. Всё остальное с собственной прокруткой ловит
  // общая проверка overflow ниже.
  const KEEP = [
    '.ytp-popup', '.ytp-settings-menu', '.ytp-panel', '.ytp-panel-menu', '.ytp-contextmenu',
    '.ytp-playlist-menu', '.ytp-iv-drawer', '.ytp-cards-teaser', '.ytp-ce-element',
    '.ytp-ce-expanding-overlay', '.ytp-info-panel-detail', '.ytp-sb-subscribe',
    '.ytp-ad-overlay-container', '.ytp-suggested-action', '.ytp-endscreen-content',
    '.ytp-videowall-still', '.ytp-chapter-container',
  ].join(',');
  // Не плееры страницы видео: превью при наведении, Shorts, превью на главной/в ленте.
  const FOREIGN = 'ytd-video-preview, ytd-shorts, ytd-reel-video-renderer, ytd-reel-player-overlay-renderer, #inline-preview-player, ytd-inline-preview-player, ytd-ad-slot-renderer';

  let acc = 0, lastT = 0, lastSign = 0;

  const isShorts = () => location.pathname.startsWith('/shorts');

  function playerOf(target) {
    if (!(target instanceof Element)) return null;
    const p = target.closest('.html5-video-player');
    if (!p) return null;
    if (p.closest(FOREIGN)) return null;
    // запасная проверка: превью на главной помечено классами режима
    if (p.classList.contains('ytp-inline-preview-mode') || p.classList.contains('ytp-inline-preview-ui')) return null;
    return p;
  }

  // Внутри плеера есть элемент с собственной прокруткой (список, чат, описание): не трогаем.
  function insideScrollable(target, stop) {
    for (let el = target; el && el !== stop; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1) {
        const oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
    }
    return false;
  }

  // Главное видео играет: API плеера (1 = PLAYING) либо сам <video> не на паузе и не закончился.
  // Пауза, конец, заставка до первого запуска, пауза во время рекламы: колесо не перехватываем.
  function isPlaying(player) {
    try { if (typeof player.getPlayerState === 'function' && player.getPlayerState() === 1) return true; } catch (e) { /* ignore */ }
    const v = player.querySelector('video.html5-main-video') || player.querySelector('video');
    return !!v && !v.paused && !v.ended;
  }

  // ------------------------------------------------------------------ громкость
  function state(player) {
    const video = player.querySelector('video');
    const api = typeof player.getVolume === 'function';
    const vol = api ? player.getVolume() : Math.round((video ? video.volume : 1) * 100);
    const muted = api && typeof player.isMuted === 'function' ? player.isMuted() : !!(video && video.muted);
    return { vol, muted, video, api };
  }

  // Возвращает { vol, muted } после изменения. Через API плеера: YouTube сам запоминает
  // громкость (yt-player-volume) и двигает свой ползунок. 0 = mute, как у родного ползунка.
  function change(player, steps) {
    const s = state(player);
    let vol = s.vol, muted = s.muted;
    const target = Math.max(0, Math.min(100, vol + steps * STEP));
    if (steps > 0) {
      if (muted || vol === 0) {
        // вверх из mute: снять mute; с нулевой запомненной громкостью начинаем с одного шага
        vol = vol === 0 ? Math.min(100, steps * STEP) : target;
        apply(player, s, vol, false);
        return { vol, muted: false };
      }
      apply(player, s, target, false);
      return { vol: target, muted: false };
    }
    if (muted) return { vol, muted: true };            // вниз в mute: ничего не меняем
    if (target === 0) {
      apply(player, s, 0, true);
      return { vol: 0, muted: true };
    }
    apply(player, s, target, false);
    return { vol: target, muted: false };
  }

  function apply(player, s, vol, mute) {
    if (s.api) {
      player.setVolume(vol);
      if (mute) player.mute();
      else if (s.muted && typeof player.unMute === 'function') player.unMute();
    } else if (s.video) {
      s.video.volume = vol / 100;
      s.video.muted = mute;
    }
    persist(vol, mute);
  }

  // API-вызов setVolume громкость между перезагрузками не запоминает (запоминает только родной
  // ползунок / клавиши), поэтому пишем в тот же ключ, что и сам YouTube, в его формате (30 дней).
  function persist(vol, mute) {
    try {
      const now = Date.now();
      localStorage.setItem('yt-player-volume', JSON.stringify({
        data: JSON.stringify({ volume: vol, muted: !!mute }),
        expiration: now + 30 * 864e5, creation: now,
      }));
    } catch (e) { /* хранилище недоступно: не критично */ }
  }

  // ------------------------------------------------------------------ индикатор
  const SVG = 'http://www.w3.org/2000/svg';
  const ICONS = {
    mute: 'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.4-2.4-1.4-1.4-2.4 2.4-2.4-2.4-1.4 1.4 2.4 2.4-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4-2.4-2.4z',
    low: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z',
    high: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
  };

  function ensureStyle() {
    if (document.getElementById('ywv-style')) return;
    const st = document.createElement('style');
    st.id = 'ywv-style';
    st.textContent = `
      .ywv-osd { position: absolute; top: 12%; left: 50%; transform: translateX(-50%); z-index: 2000;
        display: flex; align-items: center; gap: 10px; padding: 9px 16px 9px 12px; border-radius: 999px;
        background: rgba(0,0,0,.7); color: #fff; font: 500 15px/1 Roboto, Arial, sans-serif;
        pointer-events: none; opacity: 0; transition: opacity .25s ease; }
      .ywv-osd.ywv-on { opacity: 1; transition: none; }
      .ywv-osd svg { width: 24px; height: 24px; fill: #fff; flex: none; }
      .ywv-bar { width: 110px; height: 4px; border-radius: 2px; background: rgba(255,255,255,.3); overflow: hidden; }
      .ywv-fill { display: block; height: 100%; background: #fff; }
      .ywv-num { min-width: 3.2ch; text-align: right; font-variant-numeric: tabular-nums; }
      .ytp-big-mode .ywv-osd, .ytp-fullscreen .ywv-osd { top: 10%; font-size: 18px; }
    `;
    (document.head || document.documentElement).appendChild(st);
  }

  function osd(player, r) {
    ensureStyle();
    let el = player.querySelector(':scope > .ywv-osd');
    if (!el) {
      el = document.createElement('div');
      el.className = 'ywv-osd';
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.appendChild(document.createElementNS(SVG, 'path'));
      const bar = document.createElement('span'); bar.className = 'ywv-bar';
      const fill = document.createElement('span'); fill.className = 'ywv-fill';
      bar.appendChild(fill);
      const num = document.createElement('span'); num.className = 'ywv-num';
      el.append(svg, bar, num);
      player.appendChild(el);
    }
    const v = r.muted ? 0 : r.vol;
    el.querySelector('path').setAttribute('d', v === 0 ? ICONS.mute : v < 50 ? ICONS.low : ICONS.high);
    el.querySelector('.ywv-fill').style.width = v + '%';
    el.querySelector('.ywv-num').textContent = v + '%';
    el.classList.add('ywv-on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('ywv-on'), OSD_MS);
  }

  // ------------------------------------------------------------------ колесо
  function onWheel(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;      // ctrl/⌘+колесо = зум страницы
    if (isShorts()) return;                                        // в Shorts колесо листает ролики
    const dy = e.deltaY, dx = e.deltaX;
    if (Math.abs(dx) > Math.abs(dy) || dy === 0) return;           // горизонтальный жест не трогаем
    const player = playerOf(e.target);
    if (!player) return;
    if (e.target.closest(KEEP)) return;
    if (insideScrollable(e.target, player)) return;
    if (!isPlaying(player)) return;                                // не играет: страница листается как обычно

    e.preventDefault();
    e.stopPropagation();

    const px = e.deltaMode === 1 ? dy * LINE_PX : e.deltaMode === 2 ? dy * 400 : dy;
    const now = e.timeStamp;
    const sign = Math.sign(px);
    // новый жест или смена направления: остаток не переносим
    if (now - lastT > GAP_MS || sign !== lastSign) acc = 0;
    lastT = now; lastSign = sign;

    let steps;
    if (Math.abs(px) >= NOTCH_PX) {
      // щелчок колеса мыши: один шаг на событие (быстрое колесо с большой дельтой даёт до 3)
      steps = sign * Math.min(3, Math.max(1, Math.round(Math.abs(px) / NOTCH_PX)));
      acc = 0;
    } else {
      acc += px;
      const n = Math.trunc(Math.abs(acc) / SOFT_PX);
      steps = n * sign;
      acc -= steps * SOFT_PX;
    }
    if (!steps) return;
    osd(player, change(player, -steps));                           // вверх (deltaY<0) = громче
  }

  // capture на window: раньше обработчиков страницы; passive:false обязателен для preventDefault
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
})();
