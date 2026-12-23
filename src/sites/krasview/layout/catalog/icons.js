//! иконки сайдбара и шапки
  // =====================================================================
  // 5. Сайдбар как на Kinopub, поиск в шапке, вкладки, пагинация снизу, карточки каталога 2:3
  // =====================================================================
  const RAIL = 56, OPEN = 208, HOVER_DELAY = 80, LEAVE_DELAY = 200, ANIM = 220;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    channels: 'M4 7h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z M8 3l4 4 4-4',
    series: 'M12 2l9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 17l9 5 9-5',
    movie: 'M4 4h16v16H4z M8 4v16 M16 4v16 M4 9h4 M4 15h4 M16 9h4 M16 15h4',
    anime: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
    radio: 'M3 9h18v11H3z M7 9l10-5 M7 14.5h6 M17 14.5h.01',
    people: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M21 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
    chat: 'M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.9A8 8 0 1 1 21 12z',
    filter: 'M4 6h8 M18 6h2 M4 12h2 M12 12h8 M4 18h10 M20 18h0 M15 4v4 M9 10v4 M17 16v4',
    clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9 M10.3 21a1.9 1.9 0 0 0 3.4 0',
    pen: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    tag: 'M19.61 13.49l-6.12 6.12a1.7 1.7 0 0 1-2.38 0L3.8 12.3V3.8h8.5l7.31 7.31a1.7 1.7 0 0 1 0 2.38z M8.05 8.05h.01',
    menu: 'M4 6h16 M4 12h16 M4 18h16',
    search: 'M21 21l-4.3-4.3 M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z',
    dot: 'M12 12h.01',
    award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M8.2 13.9L7 22l5-3 5 3-1.2-8.1',
    heart: 'M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z',
    chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
    msgs: 'M15 3H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1v3.5L10 15h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z M20 8v7a2 2 0 0 1-2 2h-3.5 M7 8h5 M7 11h3',
    list: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01',
    film: 'M4 4h16v16H4z M8 4v16 M16 4v16 M4 9h4 M4 15h4 M16 9h4 M16 15h4',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    thumbUp: 'M7 10v12 M15 5.9L14 10h5.8a2 2 0 0 1 1.9 2.5l-2.3 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z',
    thumbDown: 'M17 14V2 M9 18.1L10 14H4.2a2 2 0 0 1-1.9-2.5l2.3-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.8a2 2 0 0 0-1.8 1.1L12 22a3.1 3.1 0 0 1-3-3.9z',
    chevL: 'M15 18l-6-6 6-6',
    chevR: 'M9 18l6-6-6-6',
    x: 'M6 6l12 12 M18 6L6 18',
    sidebar: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 3v18',
  };
  const icon = (name, cls) => {
    const s = D.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls || 'kvs-ic');
    const p = D.createElementNS(SVGNS, 'path'); p.setAttribute('d', ICONS[name] || ICONS.dot); s.appendChild(p); return s;
  };
  const navIcon = (href) => {
    let p = ''; try { p = new URL(href, location.href).pathname.replace(/\/+$/, ''); } catch (e) { /* ignore */ }
    return { '': 'home', '/channel': 'channels', '/series': 'series', '/movie': 'movie', '/anime': 'anime', '/radio': 'radio', '/people': 'people', '/thread/forum': 'chat' }[p] || 'list';
  };
  const sideIcon = (href, text) => {
    if (/Фильтр/i.test(text)) return 'filter'; if (/Облако|тег/i.test(text)) return 'tag'; if (/Награды/i.test(text)) return 'award'; if (/Интерес/i.test(text)) return 'heart'; if (/Статист/i.test(text)) return 'chart';
    if (/review/.test(href || '')) return 'pen'; if (/topfollow/.test(href || '')) return 'bell'; if (/fresh/.test(href || '')) return 'clock'; if (/thread|discuss/.test(href || '')) return 'msgs';
    return 'list';
  };
