//! какое видео открыть на странице канала
  // ---------- выбор видео на странице канала (живой документ или скачанный) ----------
  function pickMovie(anchors, final) {
    const a = anchors.find((x) => !TRAILER.test(labelOf(x)));
    return a || (final ? anchors[0] : null);
  }
  // Сериал: первая серия первого сезона («Сезон 1», иначе первая не «Все/Бонусы» категория)
  async function firstEpisode(doc, base) {
    const cats = [...doc.querySelectorAll('#channel-category-line li a')].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') }));
    let pick = null, best = 1e9;
    for (const c of cats) { const m = /^Сезон\s*(\d+)/i.exec(c.t); if (m && +m[1] < best) { best = +m[1]; pick = c; } }
    if (!pick) pick = cats.find((c) => c.h && !/^(Все|Бонус|Трейлер|Спец|Дополнит)/i.test(c.t)) || null;
    let d = doc, url = base;
    if (pick && pick.h) { url = new URL(pick.h, base).href; d = parseDoc(await fetchText(url)); }
    const pages = [...d.querySelectorAll('#thread-navchannel a, .pager a')].map((a) => +((/[?&]page=(\d+)/.exec(a.getAttribute('href') || '') || [])[1])).filter(Boolean);
    const last = Math.max(1, ...pages);
    if (last > 1) { const u = new URL(url); u.searchParams.set('page', String(last)); d = parseDoc(await fetchText(u.href)); }
    const all = [...d.querySelectorAll('ul.video-gallery a[itemprop="url"][href^="/video/"]')];
    if (!all.length) return null;
    // у ролика сезона («TV ролик к 1 сезону») нет номера серии: без этого он считается самым ранним, а его страница отвечает 404
    const eps = all.filter((a) => epKey(a)[1] > 0);
    const list = eps.length ? eps : all;
    let b = list[list.length - 1], bk = epKey(b);
    for (const a of list) { const k = epKey(a); if (k[0] < bk[0] || (k[0] === bk[0] && k[1] <= bk[1])) { b = a; bk = k; } }
    return new URL(b.getAttribute('href'), base).href;
  }
  async function decideDoc(doc, base) {
    if (doc.getElementById('channel-category-line')) return firstEpisode(doc, base);
    const a = pickMovie([...doc.querySelectorAll('ul.video-gallery a[itemprop="url"][href^="/video/"]')], true);
    return a ? new URL(a.getAttribute('href'), base).href : null;
  }

  // Удалённое правообладателем целиком: страница КАНАЛА (та же, что качается для плашек) содержит «.box-error > div» с текстом
  // «Удалено по требованию правообладателя.» и при этом список видео не пуст (у ещё не вышедших фильмов тот же блок, но видео нет: их не помечаем).
  // Частично удалённый сериал (отдельные серии) на странице канала не виден и не помечается. Цена: 0 запросов сверх страницы канала.
  const removedDoc = (doc) => [...doc.querySelectorAll('.box-error > div')].some((d) => /Удалено по требованию правообладателя/i.test(d.textContent))
    && !!doc.querySelector('ul.video-gallery:not(.carusel) li');
  const isRm = (ci) => { const o = ls.fresh('cd:' + ci.key, 12 * 3600e3); return !!(o && o.rm) || !!ls.fresh('rm:' + ci.key, 12 * 3600e3); };

  // Видео для канала: история (сериалы) → кэш → загрузка страницы канала
  const inflight = new Map();
  function cachedVideo(ci) {
    const h = histGet(ci.path); if (h) return new URL(h, ci.origin).href;
    return ls.fresh('rv:' + ci.key, TTL_RV);
  }
  function resolveChannel(ci) {
    if (isRm(ci)) return Promise.resolve(null);   // удалён: в мёртвое видео не ведём
    const c = cachedVideo(ci); if (c) return Promise.resolve(c);
    if (inflight.has(ci.key)) return inflight.get(ci.key);
    const p = (async () => {
      const doc = parseDoc(await fetchText(ci.href));
      if (removedDoc(doc)) { ls.set('rm:' + ci.key, 1); return null; }
      const v = await decideDoc(doc, ci.href);
      if (v) ls.set('rv:' + ci.key, v);
      return v;
    })().catch(() => null).finally(() => inflight.delete(ci.key));
    inflight.set(ci.key, p);
    return p;
  }
