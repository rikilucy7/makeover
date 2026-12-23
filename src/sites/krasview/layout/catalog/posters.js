//! чёткие постеры: Krasview и Кинопоиск
  // ----- постеры: настоящий 2:3 у Krasview (адрес без суффикса _180/_360: те квадраты) и, если известен id Кинопоиска, постер оттуда -----
  // st.kp.yandex.net: film_iphone/iphone360_<id>.jpg (360x540) для карточек, film_big/<id>.jpg (667x1000) для большого постера на странице фильма.
  // Нет постера у Кинопоиска: отдаётся заглушка 208x304: оставляем Krasview. Слишком широкие (ниже 0,6 и выше 0,76 по w/h) тоже оставляем: в 2:3 обрезались бы.
  function posterOf(u) { return (u || '').replace(/*@addr kv.posterSizeRe*/, '$1$2'); }
  const kpPosterUrl = (id, kind) => /*@addr ext.kpImages*/ + (kind === 'big' ? /*@addr ext.kpBig*/ + id : /*@addr ext.kpCard*/ + id) + '.jpg';
  const kpPMem = new Map();   // kind+id -> Promise<bool>; true = подходит
  const kpPOk = new Set();
  // st.kp.yandex.net отвечает 302 с max-age=600 на avatars.mds.yandex.net/.../360 (сама картинка кэшируется на неделю): конечный адрес узнаём один раз
  // и храним 7 дней (ключ kvl:kpu: {'c435': [url, время], 'b435': [...]}, не больше 600 записей), дальше картинка берётся сразу с avatars без запроса к st.kp
  const KPU_TTL = 7 * 24 * 3600e3, KPU_MAX = 600;
  let kpu = null, kpuTm = 0;
  const kpuAll = () => { if (!kpu) { const o = ls.get('kpu'); kpu = o && o.v && typeof o.v === 'object' ? o.v : {}; } return kpu; };
  function kpuGet(id, kind) { const e = kpuAll()[(kind === 'big' ? 'b' : 'c') + id]; return e && Date.now() - e[1] < KPU_TTL ? e[0] : ''; }
  function kpuSet(id, kind, url) {
    const m = kpuAll(); m[(kind === 'big' ? 'b' : 'c') + id] = [url, Date.now()];
    clearTimeout(kpuTm); kpuTm = setTimeout(() => {
      const ks = Object.keys(m); if (ks.length > KPU_MAX) for (const k of ks.sort((x, y) => m[x][1] - m[y][1]).slice(0, ks.length - KPU_MAX)) delete m[k];
      ls.set('kpu', m);
    }, 1500);
  }
  function kpuDel(id, kind) { delete kpuAll()[(kind === 'big' ? 'b' : 'c') + id]; clearTimeout(kpuTm); kpuTm = setTimeout(() => ls.set('kpu', kpuAll()), 500); }
  function kpKnown(id, kind) { return !id ? '' : kpuGet(id, kind) || (kpPOk.has(kind + id) ? kpPosterUrl(id, kind) : ''); }
  // конечный адрес после редиректа st.kp -> avatars (HEAD через GM; нет ответа: '' и дальше обычный путь по st.kp)
  function kpResolve(id, kind) {
    return new Promise((res) => {
      let done = false; const fin = (u) => { if (!done) { done = true; res(u); } };
      try {
        GM_xmlhttpRequest({ method: 'HEAD', url: kpPosterUrl(id, kind), timeout: 8000, anonymous: true,
          onload: (r) => fin(r.status === 200 && r.finalUrl && /*@addr ext.avatarsRe*/.test(r.finalUrl) ? r.finalUrl : ''),
          onerror: () => fin(''), ontimeout: () => fin('') });
      } catch (e) { fin(''); }
      setTimeout(() => fin(''), 9000);
    });
  }
  function kpLoadImg(url) {
    return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  }
  const kpFit = (im) => { const w = im.naturalWidth, h = im.naturalHeight, r = w / (h || 1); return w >= 300 && !(w === 208 && h === 304) && r >= 0.6 && r <= 0.76; };
  function kpPCheck(id, kind) {
    const key = kind + id;
    if (kpPMem.has(key)) return kpPMem.get(key);
    const c = ls.fresh('kpp:' + id, 7 * 24 * 3600e3);
    const p = (async () => {
      if (c && c.no) return false;
      let url = kpuGet(id, kind);
      if (url) {   // адрес из кэша: без запроса к st.kp; упал: запись сбрасываем и идём обычным путём
        const im = await kpLoadImg(url);
        if (im) { const ok = kpFit(im); if (!ok) ls.set('kpp:' + id, { no: 1 }); return ok; }
        kpuDel(id, kind);
      }
      url = await kpResolve(id, kind);
      const im = await kpLoadImg(url || kpPosterUrl(id, kind));   // нет GM или редирект не прочитан: грузим через st.kp как раньше
      if (!im) return false;   // сеть/блокировщик: остаётся постер Krasview, отказ не кэшируем
      const ok = kpFit(im);
      if (!ok) ls.set('kpp:' + id, { no: 1 }); else if (url) kpuSet(id, kind, url);
      return ok;
    })().then((ok) => { if (ok) kpPOk.add(key); return ok; });
    kpPMem.set(key, p); return p;
  }
  function kpPoster(img, id, kind) {
    if (!id || img.dataset.kvlKp === kind + id) return;
    img.dataset.kvlKp = kind + id;
    kpPCheck(id, kind).then((ok) => {
      if (!ok) return;
      const url = kpuGet(id, kind) || kpPosterUrl(id, kind);
      if (img.dataset.kvlKp !== kind + id || img.src === url) return;
      const im = new Image(); im.src = url;   // уже в кэше: decode без мигания
      (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { if (img.dataset.kvlKp === kind + id) { img.removeAttribute('srcset'); img.src = url; } });
    });
  }
