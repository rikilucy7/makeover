//! значки бокового меню и пунктов под аватаркой: один тонкий набор вместо шрифта сайта
(function () {
  'use strict';
  // Рисунки: Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software for any
  // purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE. Свои: аниме (ворота тории), спорт.
  const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const box = (x, y, w, h, r = 2) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  // класс значка сайта -> линии
  const ICONS = {
    'stars': 'M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.800-1.900a2 2 0 0 0 1.300-1.300z',
    'bookshelf': 'M16 6l4 14M12 6v14M8 8v12M4 4v16',
    'film': 'M20.2 6 3 11l-.9-2.400c-.3-1.100.3-2.200 1.300-2.500l13.500-4c1.100-.3 2.200.3 2.500 1.300zM6.200 5.300l3.100 3.900M12.400 3.400l3.100 4M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    'tv': box(2, 7, 20, 14) + 'M17 2l-5 5-5-5',
    'brush': 'M2.500 4.500c5 1.600 14 1.600 19 0M5 10.500h14M7.500 6v15M16.500 6v15M12 6v4.500',
    'music-note-beamed': 'M9 18V5l12-2v13' + ring(6, 18, 3) + ring(18, 16, 3),
    'binoculars': ring(12, 12, 9) + 'M3 12h18M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18',
    'compass': ring(12, 12, 9) + 'M15.500 8.500l-2 5-5 2 2-5z',
    'camera-video': 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
    'trophy': ring(12, 12, 9) + 'M3 12h18M12 3v18M5.600 5.600c3.500 3.500 3.500 9.300 0 12.800M18.400 5.600c-3.500 3.500-3.500 9.300 0 12.800',
    'eye': ring(12, 12, 9) + 'M10 8.500l5.500 3.500-5.500 3.500z',
    'bookmark': 'M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
    'clock-history': 'M3 12a9 9 0 1 0 9-9a9.750 9.750 0 0 0-6.740 2.740L3 8M3 3v5h5M12 7v5l4 2',
    'bell': 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a1.940 1.940 0 0 0 3.400 0',
    'collection': 'M7 2h10M5 6h14' + box(3, 10, 18, 12),
    'award': 'M6 9H4.500a2.500 2.500 0 0 1 0-5H6M18 9h1.500a2.500 2.500 0 0 0 0-5H18M5 22h14M10 14.700V17c0 .6-.5 1-1 1.200C7.900 18.800 7 20.200 7 22M14 14.700V17c0 .6.5 1 1 1.200c1.100.6 2 2 2 3.800M18 2H6v7a6 6 0 0 0 12 0z',
    'journal-text': box(5, 3, 14, 18) + 'M9 8h6M9 12h6M9 16h3',
    'book': 'M12 7v14M3 18V4h5a4 4 0 0 1 4 4a4 4 0 0 1 4-4h5v14h-6a3 3 0 0 0-3 3a3 3 0 0 0-3-3z',
    'gem': 'M6 3h12l4 6-10 12L2 9zM2 9h20M12 21L8 9l3-6M12 21l4-12-3-6',
    'envelope': box(2, 4, 20, 16) + 'M22 7l-10 6L2 7',
    'telegram': 'M22 2l-7 20-4-9-9-4zM22 2L11 13',
    'speedometer2': 'M12 14l4-4M3.340 19a10 10 0 1 1 17.320 0',
    'activity': 'M22 12h-4l-3 9L9 3l-3 9H2',
    'megaphone': box(3, 8, 18, 4, 1) + 'M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.500 8a2.500 2.500 0 0 1 0-5C10 3 11.500 5.500 12 8c.5-2.500 2-5 4.500-5a2.500 2.500 0 0 1 0 5',
    'collection-play': box(3, 3, 7, 7, 1) + box(14, 3, 7, 7, 1) + box(3, 14, 7, 7, 1) + box(14, 14, 7, 7, 1),
    'chat-dots': 'M7.900 20A9 9 0 1 0 4 16.100L2 22z',
    'layout-sidebar': box(3, 3, 18, 18) + 'M9 3v18',
    'layout-sidebar-inset': box(3, 3, 18, 18) + 'M9 3v18M16 9l-3 3 3 3',
  };
  const svg = (d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='${d}'/></svg>`)}")`;
  const AT = 'html :is(.kp-nav-link, .ks-pin, .kp-topbar .dropdown-menu)';
  GM_addStyle(`${AT} .bi:is(${Object.keys(ICONS).map((k) => '.bi-' + k).join()})::before {
      content: ""; display: block; width: 1.25em; height: 1.25em; margin: -.125em; background: currentColor; mask: var(--kpr-i) center / contain no-repeat;
    }
    ` + Object.entries(ICONS).map(([k, d]) => `${AT} .bi-${k} { --kpr-i: ${svg(d)}; }`).join('\n'));
})();
