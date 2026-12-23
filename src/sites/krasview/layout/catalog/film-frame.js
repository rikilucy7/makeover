//! фильм во фрейме поверх каталога (проба)
  // ---------- фильм поверх каталога ----------
  // Каталог и фильм на одном домене: настоящая страница фильма открывается во фрейме во всё окно, каталог под ней остаётся как был.
  // Адрес в строке не меняется, адрес фильма лежит в history.state: «Назад» закрывает, F5 и «Вперёд» открывают снова.
  // Любой сбой = обычный переход на страницу фильма. Между окнами ходят только события kvl:ready и kvl:fail на элементе фрейма.
  // Отладка: localStorage kvl-debug = 1 пишет в консоль время от щелчка до готовности (и для обычного перехода тоже).
  const filmHost = (() => { try { const f = window.top !== window.self ? window.frameElement : null; return f && f.id === 'kvl-film' ? f : null; } catch (e) { return null; } })();
  const filmDebug = (() => { try { return localStorage.getItem('kvl-debug') === '1'; } catch (e) { return false; } })();
  const filmUrlOk = (s) => { try { const u = new URL(s); return u.origin === location.origin && /^\/video\/\d+/.test(u.pathname); } catch (e) { return false; } };
  const plainClick = (e) => !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  // сторона страницы фильма: вызывается, когда раскладка собрана (video/page.js)
  function filmSignal() {
    const send = () => {
      if (filmHost) { filmHost.dispatchEvent(new Event(D.getElementById('video-container') ? 'kvl:ready' : 'kvl:fail')); return; }
      if (!filmDebug) return;
      try {
        const t = +sessionStorage.getItem('kvl-t'); sessionStorage.removeItem('kvl-t');
        if (t && Date.now() - t < 60000) console.log('[kvl] обычный переход: от щелчка до готовности ' + (Date.now() - t) + ' мс');
      } catch (e) { /* ignore */ }
    };
    // ждём, пока раскладка откроет страницу (kvl-pend снимается не позже 1,5 с)
    const wait = () => (root.classList.contains('kvl-pend') ? setTimeout(wait, 16) : send());
    setTimeout(wait, 0);
  }

  // сторона каталога
  let listShown = location.href;                      // адрес списка, который сейчас под фильмом (меняет softGo)
  let film = null, filmSeq = 0, filmWait = false;     // filmWait: ищем адрес видео, каталог приглушён нами
  function filmCancel() { filmSeq++; if (filmWait) { filmWait = false; root.classList.remove('kvl-soft'); } }
  function filmOpen(url, t0, push) {
    softBusy++;                                          // идущая подгрузка списка не завершится поверх записи фильма
    if (film && !film.ready && film.url === url) return; // второй щелчок по той же карточке: фрейм уже грузится
    const old = film;
    // пока прошлый фрейм грузился, щёлкнули другую карточку: запись в истории уже есть
    if (push) history[old ? 'replaceState' : 'pushState']({ kvlFilm: url }, '');
    const st = { url, t0, addr: Math.round(performance.now() - t0), ready: false, title: old ? old.title : D.title, y: 0, timer: 0 };
    if (old) filmRemove(old);
    const f = D.createElement('iframe'); st.f = f; film = st;
    f.id = 'kvl-film';
    f.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media'); f.setAttribute('allowfullscreen', '');
    f.style.cssText = 'position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;border:0!important;z-index:2147483100!important;background:var(--kv-bg,#0b0b0d)!important;opacity:0;pointer-events:none';
    f.addEventListener('kvl:ready', () => filmReady(st));
    f.addEventListener('kvl:fail', () => filmFail(st));
    f.addEventListener('load', () => filmLoad(st));
    f.addEventListener('kvl:go', () => filmGo(st));
    f.src = url;              // адрес до вставки: первая загрузка не добавляет запись в историю
    root.appendChild(f);
    st.timer = setTimeout(() => filmFail(st), 10000);
  }
  const frameDoc = (st) => { try { return st.f.contentDocument; } catch (e) { return null; } };
  // адрес, который сейчас во фрейме (следующая серия меняет его)
  function frameUrl(st) { const d = frameDoc(st); const u = d && d.location && d.location.href; return u && filmUrlOk(u) ? u : st.url; }
  function filmReady(st) {
    if (film !== st || st.ready) return;
    st.ready = true; clearTimeout(st.timer);
    st.y = window.scrollY;
    st.f.style.opacity = '1'; st.f.style.pointerEvents = 'auto';
    D.body.inert = true; root.classList.add('kvl-filmed'); root.classList.remove('kvl-soft');
    const d = frameDoc(st); if (d && d.title) D.title = d.title;
    try { st.f.focus(); st.f.contentWindow.focus(); } catch (e) { /* ignore */ }
    const ms = Math.round(performance.now() - st.t0);
    try { performance.mark('kvl:ready'); performance.measure('kvl:open', { start: st.t0, end: performance.now() }); } catch (e) { /* ignore */ }
    if (filmDebug) console.log('[kvl] фильм поверх каталога: от щелчка до готовности ' + ms + ' мс (из них поиск адреса ' + st.addr + ' мс)');
  }
  function filmLoad(st) {
    if (film !== st) return;
    const d = frameDoc(st);
    if (!d) { filmFail(st); return; }           // запрет фрейма, ошибка сети, чужой домен
    const now = frameUrl(st);
    if (now !== st.url) st.ci = null;
    st.url = now;
    try { history.replaceState({ kvlFilm: st.url }, ''); } catch (e) { /* ignore */ }
    if (st.ready && d.title) D.title = d.title;
  }
  // обычный переход: replace вместо нашей записи, как при щелчке по карточке без фрейма
  function filmFail(st) {
    if (film !== st) return;
    clearTimeout(st.timer);
    const url = frameUrl(st), ci = url === st.url ? st.ci : null;   // во фрейме уже другое видео: канал первого ни при чём
    if (ci) goVideo(url, ci); else location.replace(url);
  }
  function filmRemove(st) {
    clearTimeout(st.timer);
    const f = st.f, d = frameDoc(st);
    if (d) for (const v of d.querySelectorAll('video, audio')) { try { v.pause(); } catch (e) { /* ignore */ } }
    f.removeAttribute('id'); f.style.visibility = 'hidden';
    setTimeout(() => f.remove(), 60);           // плееру нужно событие pause, чтобы записать место
  }
  function filmClose() {
    const st = film; if (!st) return;
    film = null; filmRemove(st);
    D.body.inert = false; root.classList.remove('kvl-filmed', 'kvl-soft');
    D.title = st.title; window.scrollTo(0, st.y);
  }
  // пока фрейм грузился, щёлкнули не по карточке (вкладка, раздел, страница списка): фильм не должен лечь поверх нового списка
  function filmAbort() {
    const st = film; film = null; filmRemove(st);
    root.classList.remove('kvl-soft');   // ссылка могла и не увести (новая вкладка, «#»); идущая подгрузка списка поставит класс сама, позже
    if (history.state && history.state.kvlFilm) history.replaceState({ kvlCat: 1 }, '');
  }
  // ссылка на список того же домена внутри фильма: фильм закрывается, список под ним меняется без перезагрузки вкладки.
  // Запись фильма остаётся в истории: «Назад» вернёт его
  function filmGo(st) {
    const href = st.f.dataset.kvlGo;
    if (film !== st || !href) return;
    if (!softNavInit.h) { location.assign(href); return; }
    filmClose();
    softGo(href, true);
  }
  // true = событие разобрано, список перезагружать не надо
  function filmPop(e) {
    filmCancel();
    const url = e.state && e.state.kvlFilm;
    if (url) {
      if (S.filmframe && S.direct && filmUrlOk(url) && (!film || film.url !== url)) filmOpen(url, performance.now(), false);
      return true;
    }
    if (!film) return false;
    const same = location.href === listShown;
    filmClose();
    return same;
  }
  async function filmClick(e) {
    if (!plainClick(e) || !e.target || !e.target.closest) return;
    const a = e.target.closest(CARD);
    if (!a && !e.target.closest('a[href]')) return;
    filmCancel();                                        // новый щелчок отменяет ждущий фильм
    if (!a && film && !film.ready) filmAbort();
    if (!a || (a.target && a.target !== '_self') || /kvl-stay/.test(a.href)) return;
    const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci) return;
    if (filmDebug) { try { sessionStorage.setItem('kvl-t', String(Date.now())); } catch (er) { /* ignore */ } }
    // чужой домен: щелчок не трогаем, всё как раньше
    if (!S.filmframe || !S.direct || ci.origin !== location.origin || !D.getElementById('channels-content') || !LIST_RE.test(location.pathname)) return;
    e.preventDefault();
    const my = filmSeq, t0 = performance.now();
    try { performance.mark('kvl:click'); } catch (er) { /* ignore */ }
    root.classList.add('kvl-soft'); filmWait = true;
    let v = null;
    try { v = await resolveChannel(ci); } catch (er) { /* обычный переход */ }
    if (!v && /^\/video\//.test(new URL(a.href).pathname)) v = a.href;
    if (my !== filmSeq) return;
    filmWait = false;
    if (!v || !filmUrlOk(v)) { location.assign(a.href); return; }
    filmOpen(v, t0, true);
    film.ci = ci;
  }
  // внутри фрейма: всё, что ведёт не на другое видео этого домена, открывается в самой вкладке
  function filmLinks(e) {
    if (!plainClick(e) || !e.target || !e.target.closest) return;
    const a = e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.getAttribute('href').startsWith('#')) return;
    let u; try { u = new URL(a.href, location.href); } catch (er) { return; }
    if (!/^https?:$/.test(u.protocol) || filmUrlOk(u.href)) return;
    if (u.hash && u.origin === location.origin && u.pathname === location.pathname) return;   // таймкоды
    // «похожие», чьё видео ещё не найдено: канал открывается здесь же, во фрейме, и сам переходит на видео
    if (S.direct && u.origin === location.origin && !/kvl-stay/.test(u.hash) && chInfo(u.href) && a.closest('.kvl-strip-track, .kvl-grid, ul.channel-gallery, ul.channel-gallery-small')) return;
    if (u.origin === location.origin && !u.hash && LIST_RE.test(u.pathname) && ![...u.searchParams.keys()].some((k) => k !== 'page')) {
      e.preventDefault(); e.stopPropagation();
      filmHost.dataset.kvlGo = u.href;
      filmHost.dispatchEvent(new Event('kvl:go'));
      return;
    }
    a.target = '_top';
  }
  function filmInit() {
    // один обработчик на «Назад» и «Вперёд»: сначала фильм, потом список (soft-nav.js)
    window.addEventListener('popstate', (e) => { if (!filmPop(e) && softNavInit.h && e.state && e.state.kvlCat) softGo(location.href, false); });
    if (filmHost) { D.addEventListener('click', filmLinks, true); return; }
    if (window.top !== window.self) return;
    D.addEventListener('click', filmClick, true);
    const st = D.createElement('style'); st.textContent = 'html.kvl-filmed{overflow:hidden !important}html.kvl-filmed body{visibility:hidden}html.kvl-soft #channels{opacity:.55}';
    root.insertBefore(st, root.firstChild);
    const again = () => {   // F5 на открытом фильме
      const url = history.state && history.state.kvlFilm;
      if (url && S.filmframe && S.direct && filmUrlOk(url) && !film) filmOpen(url, performance.now(), false);
    };
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', again, { once: true }); else again();
  }
