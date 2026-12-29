//! рейтинги Кинопоиска и IMDb, плашки карточек по мере появления
  // ----- рейтинги Кинопоиска и IMDb: rating.kinopoisk.ru/<id>.xml (кэш 24 ч) -----
  const KP_TTL = 24 * 3600e3, kpq = new Map();
  function kpIdOf(kp) {
    const s = ((kp && kp.h) || '') + ' ' + ((kp && kp.i) || '');
    const m = /rating\.kinopoisk\.ru\/(\d+)/.exec(s) || /kinopoisk\.ru\/(?:[\w-]+\/)*(\d+)/.exec(s);
    return m ? m[1] : '';
  }
  function kpLoad(id) {
    if (!id) return Promise.resolve(null);
    const c = ls.fresh('kp:' + id, KP_TTL); if (c) return Promise.resolve(c.k || c.i ? c : null);
    if (kpq.has(id)) return kpq.get(id);
    const p = fetchText(/*@addr ext.kpRating*/ + id + '.xml').then((t) => {
      const k = /<kp_rating[^>]*num_vote="(\d+)"[^>]*>([\d.]+)</.exec(t), i = /<imdb_rating[^>]*num_vote="(\d+)"[^>]*>([\d.]+)</.exec(t);
      const r = { k: k ? +k[2] : 0, kv: k ? +k[1] : 0, i: i ? +i[2] : 0, iv: i ? +i[1] : 0 };
      ls.set('kp:' + id, r); return r.k || r.i ? r : null;
    }).catch(() => null).finally(() => kpq.delete(id));
    kpq.set(id, p); return p;
  }
  const nfmt = (n) => (n || 0).toLocaleString('ru-RU');
  const cdq = []; let cdBusy = 0;
  function cdPump() {
    while (cdBusy < CD_PAR && cdq.length) {
      const j = cdq.shift(); cdBusy++;
      j().catch(() => {}).finally(() => { cdBusy--; cdPump(); });
    }
  }
  function cdFetch(ci) {
    return new Promise((res, rej) => {
      cdq.push(async () => {
        try {
          const doc = parseDoc(await fetchText(ci.href)); const d = parseCardData(doc);
          if (d.kp) { const r = await kpLoad(d.kp); if (r) d.kr = r; }
          ls.set('cd:' + ci.key, d);
          if (d.vid && !d.rm && !histGet(ci.path) && !ls.fresh('rv:' + ci.key, TTL_RV)) ls.set('rv:' + ci.key, new URL(d.vid, ci.href).href);   // тот же ответ даёт адрес видео для наведения
          res(d);
        } catch (e) { rej(e); }
      });
      cdPump();
    });
  }
  function cdLoad(ci) {
    const c = ls.fresh('cd:' + ci.key, TTL_CD); if (c && 'kp' in c && 'rm' in c) return Promise.resolve(c);
    return cdFetch(ci);
  }
  // наведение: свежий запрос страницы канала в фоне (не чаще раза в 10 мин на карточку, возраст берётся из метки кэша), плашки обновляются на месте
  const CD_REFRESH = 10 * 60e3, CD_SPIN_MIN = 300; const cdRefBusy = new Set();
  function cdRefresh(a) {
    if (!a.dataset.kvlD || a.dataset.kvlRef) return;
    const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci) return;
    const o = ls.get('cd:' + ci.key); if (o && Date.now() - o.t < CD_REFRESH) return;
    if (cdRefBusy.has(ci.key)) return;
    const p = a.querySelector('.kvl-cp'); if (!p) return;
    cdRefBusy.add(ci.key); a.dataset.kvlRef = '1';
    const sp_ = el('span', 'kvl-spin'); sp_.setAttribute('aria-hidden', 'true'); p.appendChild(sp_);
    const t0 = Date.now();
    const done = (d) => {
      setTimeout(() => {
        if (d) { try { applyCardData(a, d, true); } catch (e) { console.error('[kvl] refresh', e); } }
        sp_.classList.add('off'); setTimeout(() => sp_.remove(), 170);
        cdRefBusy.delete(ci.key); delete a.dataset.kvlRef;
      }, Math.max(0, CD_SPIN_MIN - (Date.now() - t0)));
    };
    cdFetch(ci).then(done, () => done(null));
  }
  const cdSig = (d) => [d.dur, d.v, d.c, d.h, d.q, d.bad ? 1 : 0, d.rm ? 1 : 0, d.kr ? d.kr.k + '/' + d.kr.i : ''].join('|');
  function applyCardData(a, d, refresh) {
    if (a.dataset.kvlD && !refresh) return;
    const p = a.querySelector('.kvl-cp'); if (!p) return;
    if (refresh) {
      if (a._kvlD && cdSig(a._kvlD) === cdSig(d)) { a._kvlD = d; return; }   // ничего не изменилось: DOM не трогаем
      for (const x of p.querySelectorAll('.kvl-top, .kvl-add')) x.remove();
      a.classList.remove('kvl-bad', 'kvl-rm');
    }
    a.dataset.kvlD = '1'; a._kvlD = d;
    if (d.kp && !d.rm) { const pim = p.querySelector('img'); if (pim) kpPoster(pim, d.kp, 'card'); }   // постер Кинопоиска вместо 270x405 Krasview, когда он лучше
    if (d.rm && a.dataset.kvlOrig) a.href = a.dataset.kvlOrig;   // раньше уже подменили на видео: возвращаем страницу канала
    const top = el('span', 'kvl-top'); let dur = null;
    
    if (d.dur) { dur = el('span', 'kvl-pill kvl-rp kvl-dur', rikiClock(d.dur / 60)); top.appendChild(dur); }
    if (d.rm) { const c = el('span', 'kvl-pill kvl-rp kvl-cam kvl-rmp', 'Удалено'); c.title = 'Удалено по требованию правообладателя'; top.appendChild(c); a.classList.add('kvl-bad', 'kvl-rm'); }
    else if (d.bad) { const c = el('span', 'kvl-pill kvl-rp kvl-cam', 'CAM'); c.title = d.raw || 'Плохое качество'; top.appendChild(c); a.classList.add('kvl-bad'); }
    else if (d.q) top.appendChild(el('span', 'kvl-pill kvl-rp kvl-q', d.q));
    p.appendChild(top);
    const rt = p.querySelector('.kvl-rt');
    if (rt) {
      if (d.v) { for (const x of rt.querySelectorAll('.kvl-eyep:not(.kvl-add)')) x.remove(); }   // у карточки каталога свои «просмотры» (подписчики, обычно 0): заменяем настоящими
      if (d.v) { const v = el('span', 'kvl-pill kvl-rp kvl-eyep kvl-add'); v.title = 'Просмотров: ' + cfull(d.v); v.appendChild(icon('eye', 'kvl-i')); v.appendChild(D.createTextNode(cnum(d.v))); rt.appendChild(v); }
      if (d.c && d.c !== '0') { const v = el('span', 'kvl-pill kvl-rp kvl-cmt kvl-add'); v.title = 'Комментариев: ' + cfull(d.c); v.appendChild(icon('msgs', 'kvl-i')); v.appendChild(D.createTextNode(cnum(d.c))); rt.appendChild(v); }
      if (!rt.querySelector('.kvl-rate') && d.h && d.h !== '0' && /^[+-]?\d+$/.test(d.h)) {   // оценка Krasview: у карточек «похожих» она своя (канала), у каталога берём рейтинг видео
        const neg = d.h[0] === '-'; const v = el('span', 'kvl-pill kvl-rp kvl-add kvl-rate ' + (neg ? 'm' : 'p')); v.title = 'Рейтинг Krasview: ' + cfull(d.h);
        v.appendChild(thumbFill(neg)); v.appendChild(D.createTextNode(cnum(d.h))); rt.appendChild(v);
      }
      if (d.kr) {
        if (d.kr.k) { const v = el('span', 'kvl-pill kvl-rp kvl-add kvl-pk'); v.title = 'Кинопоиск ' + d.kr.k.toFixed(2) + ' (' + nfmt(d.kr.kv) + ' оценок)'; v.appendChild(mkKp()); v.appendChild(D.createTextNode(d.kr.k.toFixed(1))); rt.appendChild(v); }
        if (d.kr.i) { const v = el('span', 'kvl-pill kvl-rp kvl-add kvl-pi'); v.title = 'IMDb ' + d.kr.i.toFixed(1) + ' (' + nfmt(d.kr.iv) + ' оценок)'; v.appendChild(mkImdb()); v.appendChild(D.createTextNode(d.kr.i.toFixed(1))); rt.appendChild(v); }
      }
      orderPills(rt);
    }
    if (dur && !a.dataset.kvlH) {   // подпись «до HH:MM» при наведении: слушатели один раз, берут актуальные данные из a._kvlD
      a.dataset.kvlH = '1';
      const cur = () => a.querySelector('.kvl-dur');
      a.addEventListener('mouseenter', () => { const e = cur(), dd = a._kvlD; if (!e || !dd || !dd.dur) return; const t = new Date(Date.now() + dd.dur * 1000); e.textContent = 'до ' + pad2(t.getHours()) + ':' + pad2(t.getMinutes()); });
      a.addEventListener('mouseleave', () => { const e = cur(), dd = a._kvlD; if (e && dd) e.textContent = rikiClock(dd.dur / 60); });
    }
  }
  let cdIO = null;
  function watchCardData() {
    if (!('IntersectionObserver' in window)) return;
    if (!cdIO) cdIO = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue; cdIO.unobserve(e.target);
        const a = e.target; const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci) continue;
        cdLoad(ci).then((d) => applyCardData(a, d), () => {});
      }
    }, { rootMargin: '300px 0px' });
    for (const a of D.querySelectorAll('.kvl-grid > a.kvl-card:not([data-kvl-w]), .kvl-strip-track > a.kvl-card:not([data-kvl-w])')) { a.dataset.kvlW = '1'; cdIO.observe(a); }
    if (!watchCardData.h) {
      watchCardData.h = 1; let tm = 0, cur = null;
      const cardOf = (t) => (t && t.closest ? t.closest('.kvl-grid > a.kvl-card, .kvl-strip-track > a.kvl-card') : null);
      D.addEventListener('pointerover', (e) => {
        if (e.pointerType === 'touch') return;
        const a = cardOf(e.target); if (!a || a === cur) return;
        cur = a; clearTimeout(tm); tm = setTimeout(() => cdRefresh(a), 130);
      }, true);
      D.addEventListener('pointerout', (e) => { if (cur && !cur.contains(e.relatedTarget)) { clearTimeout(tm); cur = null; } }, true);
    }
  }
  // переключатель «Все / Без экранок» рядом с вкладками
  function ensureSeg() {
    const tabs = D.getElementById('kvs-tabs'); if (!tabs || tabs.dataset.no || tabs.querySelector('.kvl-seg:not(.kvs-sort)') || !D.querySelector('.kvl-grid')) return;
    tabs.classList.remove('kvs-hide');
    const seg = el('span', 'kvl-seg'); seg.setAttribute('role', 'group'); seg.title = 'Скрывать экранки (CAMRip, TS и т. п.) и удалённые правообладателем';
    const mk = (t, on) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(S.nocam === on)); b.addEventListener('click', () => { S.nocam = on; set('nocam', on); root.classList.toggle('kvl-nocam', on); for (const x of seg.children) x.setAttribute('aria-pressed', String((x === b))); }); return b; };
    seg.appendChild(mk('Все', false)); seg.appendChild(mk('Без экранок', true));
    tabs.appendChild(seg);
  }
