// Разбор ответа со страницей фильма для мягкого перехода (вставляется перед softnav.js). Чистые функции: документ и его текст на входе,
// данные плеера и недостающие узлы на выходе, или Error с причиной, по которой переход будет обычным. Код из ответа не выполняется.
// Всё, чего нет в белом списке, = обычный переход. Расширять список ТОЛЬКО здесь: SCRIPT_OK и FRAMES.
const kpFilm = (function () {
  'use strict';

  const FILM = /*@addr kp.filmRe*/;
  const address = (src, base) => { try { const u = new URL(src, base); return u.origin + u.pathname; } catch (e) { return src; } };
  // type, при котором браузер содержимое script не выполняет: это данные
  const DATA_TYPE = /^(application\/(ld\+)?json|text\/(template|html|x-template|plain))$/i;

  // ---------- белый список (снят с живых страниц фильма и сериала) ----------
  const own = (u, base) => { try { return new URL(u, base).origin === new URL(base).origin; } catch (e) { return false; } };
  const pathOf = (u, base) => { try { return new URL(u, base).pathname; } catch (e) { return ''; } };
  const VIDEOJS = /^\/libs\/video\.js-[\w.]+\/video\.min\.js$/;
  const VIDEOJS_CSS = /^\/libs\/video\.js-[\w.]+\/video-js(\.min)?\.css$/;
  const CAST = /^\/cv\/js\/sender\/v1\/cast_(sender|framework)\.js$/;
  // script из ответа (не из noscript) допустим, если подходит хотя бы одно правило. Ничего из этого не выполняется.
  const src = (s) => s.getAttribute('src');
  const SCRIPT_OK = [
    (s, c) => !!src(s) && c.paths.has(address(src(s), c.base)),                                // такой файл в документе уже есть
    (s, c) => !!src(s) && own(src(s), c.base) && pathOf(src(s), c.base).startsWith('/shark/'),   // родной плеер и его значки
    (s, c) => !!src(s) && own(src(s), c.base) && VIDEOJS.test(pathOf(src(s), c.base)),           // трейлер: подключим по вкладке
    (s, c) => !!src(s) && CAST.test(pathOf(src(s), c.base)),                                    // Chromecast родного плеера
    (s) => !src(s) && /PLAYER_PLAYLIST/.test(s.textContent),                                   // данные плеера: читаем
    (s, c) => !src(s) && c.inline.has(s.textContent.trim()),                                   // дословно такой же уже есть
    (s) => !src(s) && DATA_TYPE.test(s.getAttribute('type') || ''),
    (s) => !src(s) && /^lucide\.createIcons\(\);?$/.test(s.textContent.trim()),
    (s) => !src(s) && s.textContent.length <= 600 && /vidstack/i.test(s.textContent) && !!s.closest('main'),   // заготовка родного плеера
  ];
  // <video> в разобранном ответе переименован в <kpr-video> (softnav.js): иначе Chrome не освобождает весь разобранный документ
  const TRAILER = 'kpr-video#kpTrailerVideo';   // единственный video, который может быть в ответе
  const FRAMES = 'iframe, video, kpr-video';
  // стили родного плеера (мы его прячем) не берём; стили video.js подключаются вместе с трейлером
  const skipCss = (href, base) => own(href, base) && (pathOf(href, base).startsWith('/shark/') || VIDEOJS_CSS.test(pathOf(href, base)));

  // в причине отказа не должно быть адресов сайта и токенов: у файла только путь, у кода только первые имена
  const label = (s, base) => {
    const src = s.getAttribute('src');
    if (src) { try { return 'скрипт ' + new URL(src, base).pathname.slice(0, 60); } catch (e) { return 'скрипт'; } }
    const names = (s.textContent.match(/\b(?:window|document)\.[A-Za-z_$]{1,30}|\b[A-Za-z_$]{2,20}(?=\s*[(=.])/g) || []).slice(0, 3);
    return 'inline-скрипт (' + names.join(', ') + '; ' + s.textContent.length + ' зн.)';
  };
  const real = (list) => [...list].filter((n) => !n.closest('noscript'));   // DOMParser разбирает noscript как обычную разметку
  const fail = (why) => { throw new Error(why); };

  // PLAYER_START_INDEX и т.п.: только число, строка в кавычках или null
  function scalar(code, name, required) {
    const m = new RegExp(name + '\\s*=\\s*(-?\\d+(?:\\.\\d+)?|null|"[^"\\\\\\n]*"|\'[^\'\\\\\\n]*\')\\s*(?:;|\\n|$)').exec(code);
    if (!m) { if (required || new RegExp(name + '\\s*=').test(code)) fail('не разобран ' + name); return null; }
    const v = m[1];
    if (v === 'null') return null;
    return /^["']/.test(v) ? v.slice(1, -1) : Number(v);
  }
  function json(text, what) { try { return JSON.parse(text); } catch (e) { return fail('не разобран ' + what); } }

  // те же регулярки, что в durations.js и в adapter.refresh() плеера
  function playerData(code, id) {
    const pl = /PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/.exec(code);
    if (!pl) fail('нет данных плеера');
    const playlist = json(pl[1], 'PLAYER_PLAYLIST');
    if (!Array.isArray(playlist) || !playlist.length) fail('пустой список записей');
    for (const e of playlist) if (!e || e.id == null || e.media_id == null || typeof e.manifest !== 'string' || !/^https:/i.test(e.manifest)) fail('неполная запись плеера');
    const ss = /PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/.exec(code);
    if (!ss && /PLAYER_SEASONS\s*=/.test(code)) fail('не разобран PLAYER_SEASONS');
    const itemId = scalar(code, 'PLAYER_ITEM_ID', true);
    if (String(itemId) !== id) fail('данные не от этого фильма');
    return { v: 1, playlist, start: scalar(code, 'PLAYER_START_INDEX', true), itemId, seasons: ss ? json(ss[1], 'PLAYER_SEASONS') : [], curSeason: scalar(code, 'PLAYER_CURRENT_SEASON', false) };
  }

  // doc: разобранный ответ; base: его адрес; cur: живой документ
  function read(doc, base, cur) {
    const main = doc.querySelector('main#content');
    if (!main || !main.querySelector(':scope > .kp-page')) fail('незнакомая разметка');
    if (!main.querySelector('.player-shell') || !main.querySelector('media-player')) fail('нет места плеера');
    const ctx = {
      base,
      paths: new Set([...cur.scripts].filter((s) => s.getAttribute('src')).map((s) => address(s.src, cur.baseURI))),
      inline: new Set([...cur.scripts].filter((s) => !s.getAttribute('src')).map((s) => s.textContent.trim())),
    };
    const scripts = real(doc.querySelectorAll('script'));
    for (const s of scripts) if (!SCRIPT_OK.some((ok) => ok(s, ctx))) fail('незнакомый ' + label(s, base));
    const frame = real(doc.querySelectorAll(FRAMES)).find((f) => !(f.matches(TRAILER) && main.contains(f)));
    if (frame) fail('на странице есть ' + frame.tagName.toLowerCase().replace('kpr-', ''));
    // значки lucide рисует скрипт, который мы не выполняем: вне прячущегося родного плеера их быть не должно
    if ([...main.querySelectorAll('[data-lucide]')].some((n) => !n.closest('.player-shell, media-player'))) fail('значки lucide вне плеера');
    let trailer = null;
    if (main.querySelector(TRAILER)) {
      const js = scripts.find((s) => src(s) && own(src(s), base) && VIDEOJS.test(pathOf(src(s), base)));
      if (!js) fail('трейлер без video.js');
      const link = [...doc.querySelectorAll('link[rel~="stylesheet"][href]')].find((l) => own(l.getAttribute('href'), base) && VIDEOJS_CSS.test(pathOf(l.getAttribute('href'), base)));
      trailer = { js: new URL(src(js), base).href, css: link ? new URL(link.getAttribute('href'), base).href : null, lang: (doc.documentElement.lang || 'ru-ru').toLowerCase() };
    }
    const dataScript = scripts.find((s) => !src(s) && /PLAYER_PLAYLIST/.test(s.textContent));
    if (!dataScript) fail('нет данных плеера');
    const id = /*@addr kp.viewStartIdRe*/.exec(new URL(base).pathname)[1];
    const data = playerData(dataScript.textContent, id);

    // стили, которых у нас нет
    const links = new Set([...cur.querySelectorAll('link[rel~="stylesheet"][href]')].map((l) => l.href));
    const styles = new Set([...cur.querySelectorAll('style')].map((s) => s.textContent.trim()));
    const css = [];
    for (const l of real(doc.querySelectorAll('link[rel~="stylesheet"][href]'))) {
      const href = new URL(l.getAttribute('href'), base).href;
      if (!links.has(href) && !skipCss(href, base)) css.push({ href, media: l.getAttribute('media') });
    }
    for (const s of real(doc.querySelectorAll('head style'))) if (!styles.has(s.textContent.trim())) css.push({ text: s.textContent });
    // окна вне main
    const modals = real(doc.querySelectorAll('.modal[id], .offcanvas[id]')).filter((m) => !main.contains(m) && !cur.getElementById(m.id) && !m.parentElement.closest('.modal[id], .offcanvas[id]'));
    return { data, css, modals, trailer, source: dataScript.textContent };
  }

  return { isFilm: (p) => FILM.test(p), read };
})();
