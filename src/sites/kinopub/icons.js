//! значки всего сайта из общего набора (src/shared/design/icons.js) вместо шрифта Bootstrap Icons; остальным модулям: R.icon и R.iconUrl
(function () {
  'use strict';
  /*@include ../../shared/design/icons.js*/

  /*@include ../../shared/design/icons-site.js*/

  // класс значка сайта -> имя в наборе
  const ICONS = {
    'stars': 'stars', 'bookshelf': 'shelf', 'film': 'clapper', 'tv': 'tv', 'music-note-beamed': 'note', 'compass': 'compass', 'bookmark': 'bookmark', 'bookmark-check': 'bookmarkCheck',
    'clock-history': 'history', 'bell': 'bell', 'collection': 'stack', 'collection-play': 'grid', 'grid': 'grid', 'award': 'trophy', 'journal-text': 'page', 'book': 'book', 'gem': 'gem',
    'envelope': 'mail', 'telegram': 'plane', 'speedometer2': 'gauge', 'activity': 'pulse', 'megaphone': 'gift', 'gift': 'gift', 'chat-dots': 'chat', 'chat': 'chat',
    'layout-sidebar': 'side', 'layout-sidebar-inset': 'sideIn',
    'brush': 'palette', 'palette': 'palette', 'mic': 'mic', 'binoculars': 'globe', 'camera-video': 'mic', 'trophy': 'cup', 'trophy-fill': 'cup', 'eye': 'eye', 'eye-fill': 'eye', 'eye-slash': 'eyeOff',
    'hand-thumbs-up': 'thumbUp', 'hand-thumbs-up-fill': 'thumbFill', 'hand-thumbs-down': 'thumbDown',
    'check-lg': 'check', 'check-square': 'checkBox', 'square': 'square', 'check2-circle': 'checkRing', 'plus-lg': 'plus', 'plus-square': 'plusBox', 'x-lg': 'cross',
    'chevron-left': 'left', 'chevron-right': 'right', 'chevron-down': 'down', 'trash': 'trash', 'pencil': 'pencil', 'search': 'search', 'list': 'menu', 'gear': 'gear',
    'sliders2': 'tune', 'sliders': 'fine', 'arrow-counterclockwise': 'undo', 'box-arrow-right': 'exit', 'person': 'person', 'person-circle': 'personRing', 'clock': 'clock',
    'badge-cc': 'cc', 'badge-hd': 'hd', 'receipt': 'receipt', 'phone': 'phone', 'mouse': 'mouse', 'dice-5': 'dice', 'bug': 'bug', 'geo-alt': 'pin', 'hourglass-split': 'hourglass',
    'image': 'image', 'lightning': 'udar', 'pause-btn': 'away', 'sun': 'hdr', 'sunset': 'sunset', 'moon-stars': 'moon', 'circle-half': 'half',
  };
  // те же классы в меню и вкладках: там это разделы (кисть = аниме, глаз = «Я смотрю»)
  const MENU = { 'brush': 'anime', 'eye': 'watch', 'trophy': 'ball' };

  const url = (name, color = '#000', line) => `url("data:image/svg+xml,${encodeURIComponent(rkIcon(name, line).replaceAll('currentColor', color))}")`;
  const rules = (at, map) => Object.entries(map).map(([k, name]) => `${at} .bi-${k} { --kpr-i: ${url(name)}; }`).join('\n');
  GM_addStyle(`html .bi:is(${Object.keys(ICONS).map((k) => '.bi-' + k).join()})::before {
      content: ""; display: inline-block; width: 1.25em; height: 1.25em; margin: -.125em; background: currentColor; mask: var(--kpr-i) center / contain no-repeat;
    }
    html .dropdown-item:has(> :is(.bi, .kpr-gi)) { display: flex; align-items: center; }
    html :is(.kp-nav-link, .ks-pin, .dropdown-item) > .bi::before { display: block; }
    html .kp-nav-link > .bi::before { margin-inline: calc(50% - .625em); }   /* ровно посередине узкого меню */
    html .btn-close { --bs-btn-close-bg: ${url('cross', '#000', 2.5)}; }
    ${rules('html', ICONS)}
    ${rules('html :is(.kp-nav-link, .kp-tab, .kp-topbar .dropdown-menu)', MENU)}`);

  // узел <svg>; размер по буквам рядом
  R.icon = (name, line, size = '1.1em') => {
    const t = document.createElement('template');
    t.innerHTML = rkIcon(name, line, size);
    const svg = document.importNode(t.content, true).firstChild;
    svg.classList.add('kpr-gi');
    return svg;
  };
  R.iconUrl = url;
})();
