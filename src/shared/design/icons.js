//! единый набор значков плеера, допов и Kinopub: сетка 24×24, линия 1.75, круглые концы. Значки только для сайта: icons-site.js
  // Часть рисунков из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
  // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE. Остальные свои
  const rkLine = (d) => `<path d="${d}"/>`, rkFill = (d) => `<path fill="currentColor" d="${d}"/>`;
  const rkRing = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, rkDot = (x, y, r) => `<circle fill="currentColor" cx="${x}" cy="${y}" r="${r}"/>`;
  const rkBox = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  // стрелка по кругу и надпись внутри; dir: -1 назад, 1 вперёд
  const rkTurn = (dir, text) => rkLine(dir < 0 ? 'M11.5 4a8.8 8.8 0 1 1-8.3 8.8M14.6 1L11.3 4l3.3 3' : 'M12.5 4a8.8 8.8 0 1 0 8.3 8.8M9.4 1l3.3 3-3.3 3')
    + `<text x="12" y="15.7" text-anchor="middle" fill="currentColor" stroke="none" font-size="8.4" font-weight="700" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">${text}</text>`;
  const RK_SPEAKER = rkFill('M11.5 4.5L7 8.5H4a1.5 1.5 0 0 0-1.5 1.5v4A1.5 1.5 0 0 0 4 15.5h3l4.5 4z');
  const RK_ICON = {
    // ---------- полоса и обложка плеера ----------
    play: '<path fill="currentColor" stroke="none" transform="translate(-.083)" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>',
    prev: rkLine('M5 5v14') + rkFill('M19.5 5.5v13L9.5 12z'),
    next: rkLine('M19 5v14') + rkFill('M4.5 5.5v13l10-6.5z'),
    // дальняя волна гаснет, когда тише половины (up-vol-low)
    vol: RK_SPEAKER + rkLine('M15.3 9a4.3 4.3 0 0 1 0 6') + '<path class="up-vol-far" d="M18.4 5.8a8.8 8.8 0 0 1 0 12.4"/>',
    volOff: RK_SPEAKER + rkLine('M16 9.5l5 5M21 9.5l-5 5'),
    full: rkLine('M14.5 3.5h6v6M20.5 3.5l-6.5 6.5M9.5 20.5h-6v-6M3.5 20.5l6.5-6.5'),
    fullOff: rkLine('M20 10h-6V4M14 10l6.5-6.5M4 14h6v6M10 14l-6.5 6.5'),
    mic: rkLine('M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3'),
    tune: rkLine('M20 7h-9M14 17H5') + rkRing(17, 17, 3) + rkRing(7, 7, 3),
    skipBack: rkTurn(-1, 15), skipFwd: rkTurn(1, 15), orig: rkTurn(-1, 'ор'),
    // ---------- меню «Улучшения» ----------
    sound: rkLine('M3 10.5v3M7.5 7v10M12 3v18M16.5 7v10M21 10.5v3'),
    picture: rkRing(12, 12, 9.5) + rkLine('M14.3 8l5.5 9.5M9.7 8h10.9M7.4 12l5.5-9.5M9.7 16L4.2 6.5M14.3 16H3.4M16.6 12l-5.5 9.5'),
    extra: rkLine('M10.5 4.5l1.8 5a2.5 2.5 0 0 0 1.5 1.5l5 1.8-5 1.8a2.5 2.5 0 0 0-1.5 1.5l-1.8 5-1.8-5a2.5 2.5 0 0 0-1.5-1.5l-5-1.8 5-1.8a2.5 2.5 0 0 0 1.5-1.5z')
      + '<path fill="currentColor" stroke="none" d="M19 1.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
    fine: rkLine('M5 3v9M5 17v4M12 3v3M12 11v10M19 3v11M19 19v2') + rkDot(5, 14.5, 2.5) + rkDot(12, 8.5, 2.5) + rkDot(19, 16.5, 2.5),
    hdr: rkDot(12, 12, 4.2) + rkLine('M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8'),
    hfx: rkLine('M1.5 12h21M18 5.5l1-1M5 19.5l1-1M18 18.5l1 1M5 4.5l1 1') + rkFill('M12 4.5l1.7 5.8L17.5 12l-3.8 1.7L12 19.5l-1.7-5.8L6.5 12l3.8-1.7z'),
    smooth: rkDot(16, 12, 5.5) + rkLine('M2 12h5M4.5 7.5h5M4.5 16.5h5'),
    nets: rkDot(12, 12, 3) + rkRing(4.5, 5, 2) + rkRing(19.5, 5, 2) + rkRing(4.5, 19, 2) + rkRing(19.5, 19, 2) + rkLine('M6 6.4l3.7 3.5M18 6.4l-3.7 3.5M6 17.6l3.7-3.5M18 17.6l-3.7-3.5'),
    anime: rkLine('M2.5 4.5c5 1.6 14 1.6 19 0M5 10.5h14M7.5 6v15M16.5 6v15M12 6v4.5'),
    frame: rkBox(2.5, 4, 19, 16, 2.5) + '<path fill="currentColor" stroke="none" d="M2.5 9V6.5A2.5 2.5 0 0 1 5 4h14a2.5 2.5 0 0 1 2.5 2.5V9zM2.5 15v2.5A2.5 2.5 0 0 0 5 20h14a2.5 2.5 0 0 0 2.5-2.5V15z"/>',
    udar: rkFill('M13.5 2L4.5 13.5H11L9.5 22l10-12.5H13z'),
    skip: rkLine('M3 13.5a9 9 0 0 1 17.5-2.5M21 5.5V11h-5.5') + rkDot(12, 17, 2.5),
    away: rkBox(2.5, 4, 19, 16, 2.5) + '<path stroke-width="2.6" d="M9.7 9.3v5.4M14.3 9.3v5.4"/>',
    // ---------- общие ----------
    check: rkLine('M4.5 12.5l5 5 10-11'), left: rkLine('M15 5l-7 7 7 7'), right: rkLine('M9 5l7 7-7 7'),
    eye: rkLine('M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z') + rkDot(12, 12, 3),
  };
  const rkIcon = (name, line = 1.75, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RK_ICON[name]}</svg>`;
