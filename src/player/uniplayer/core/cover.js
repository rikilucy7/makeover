//! стартовая обложка, «Сначала», показ и скрытие
    // ---------- стартовая обложка ----------
    function buildCover(art) {
      const $p = art.template.$player;
      const cv = el('div', { class: 'up-cover' });
      const bg = el('div', { class: 'up-cv-bg' });
      const btn = el('button', { type: 'button', class: 'up-cv-play', 'aria-label': 'Играть' }, ICON.play);
      const re = el('button', { type: 'button', class: 'up-cv-re', 'aria-label': 'Начать сначала', tabindex: '0' },
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5h2v14h-2zM19 5.6v12.8a1 1 0 0 1-1.6.8l-8.6-6.4a1 1 0 0 1 0-1.6l8.6-6.4A1 1 0 0 1 19 5.6z"/></svg><span>Сначала</span>');
      const act = el('div', { class: 'up-cv-act' });
      act.appendChild(btn); act.appendChild(re);
      const tx = el('div', { class: 'up-cv-text' });
      const t = el('div', { class: 'up-cv-title' }), sub = el('div', { class: 'up-cv-sub' }), resume = el('div', { class: 'up-cv-resume' });
      tx.appendChild(t); tx.appendChild(sub); tx.appendChild(resume);
      cv.appendChild(bg); cv.appendChild(act); cv.appendChild(tx);
      $p.appendChild(cv);
      btn.addEventListener('click', (ev) => { ev.stopPropagation(); try { art.play(); } catch (e) { /* ignore */ } });
      re.addEventListener('click', (ev) => { ev.stopPropagation(); startOver(); });
      S.cover = { el: cv, bg, btn, re, title: t, sub, resume, img: null, frame: null, id: null, resumeAt: 0 };
      S.host.classList.add('up-cv-on');
      S.host.classList.toggle('up-cv-blur', S.coverMode === 'blur');
      applyCoverTheme();
      try {   // тема системы меняется на лету (слушатель уходит вместе с хостом)
        const mq = W.matchMedia('(prefers-color-scheme: light)'), on = () => { if (S.destroyed) mq.removeEventListener('change', on); else applyCoverTheme(); };
        mq.addEventListener('change', on);
      } catch (e) { /* ignore */ }
      try {   // тема сайта меняется на лету (data-bs-theme / class / data-kvt на <html>)
        new W.MutationObserver(() => { if (!S.destroyed) applyCoverTheme(); }).observe(D.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'data-kvt', 'class'] });
      } catch (e) { /* ignore */ }
    }
    // показать обложку для media; auto: сразу начнётся воспроизведение (кнопку не рисуем)
    // «Сначала»: старт с нуля вместо сохранённой позиции. Поток ещё не грузился (по клику): позиция 0 и загрузка сразу; уже грузится или
    // загружен (прогрев, «сразу»): ждём прогрев, ставим 0 и играем. Сохранение позиции дальше работает как обычно и перезапишет старое место.
    function startOver() {
      const v = S.video;
      if (!v) return Promise.resolve();
      if (S.cover) S.cover.el.classList.add('up-cv-busy');
      if (S.pending) { S.pending.seek = 0; return startPending(); }
      const go = () => { if (S.pending) { S.pending.seek = 0; return startPending(); } try { v.currentTime = 0; } catch (e) { /* ignore */ } S.startAt = 0; drawStart(); if (S.engine && S.engine.startFrom) S.engine.startFrom(0); return S.art.play(); };
      return (S.warm ? S.warm.then(go) : Promise.resolve(go())).catch((e) => { log('сначала: play отклонён', e && e.name); if (S.cover) S.cover.el.classList.remove('up-cv-busy'); });
    }
    // есть ли что продолжать: позиция > 30 с и не у самого конца (длительность известна: раньше max(конец − 60 с, 95%))
    const worthResume = (t, dur) => t > 30 && !(dur > 0 && t >= Math.max(dur - 60, dur * 0.95));
    function coverResume(c) {
      const text = c.resumeAt > 0 ? 'Продолжить' + (blind() ? '' : ' с ' + fmt(c.resumeAt)) : '';
      c.resume.textContent = text;
      c.btn.setAttribute('aria-label', text || 'Играть');
    }
    function coverPicture(c, url) {
      if (c.img === url && c.bg.classList.contains('up-cv-img')) return;   // та же картинка уже нарисована (первый play): не мигаем
      c.bg.classList.remove('up-cv-img'); c.bg.style.backgroundImage = '';
      c.img = url;
      if (!url) return;
      // фон выезжает плавно, когда картинка загрузилась: без вспышек и без рывка
      const im = new Image();
      im.onload = () => { if (c.img === url) { c.bg.style.backgroundImage = 'url("' + url.replace(/["\\\n]/g, '') + '")'; c.bg.classList.add('up-cv-img'); } };
      im.src = url;
    }
    function showCover(media, auto, resumeAt) {
      const c = S.cover;
      if (!c) return;
      c.resumeAt = !auto && worthResume(resumeAt || 0, media.duration) ? resumeAt : 0;
      c.el.classList.toggle('up-cv-has-re', c.resumeAt > 0);
      coverResume(c);
      c.title.textContent = media.coverTitle != null ? media.coverTitle : (media.title || '');
      c.sub.textContent = media.coverSub || '';
      c.el.classList.toggle('up-cv-busy', !!auto);
      if (S.art) S.art.loading.show = !!auto;   // идёт загрузка: лоадер сразу; ждём клика: лоадера нет
      // первый play показывает обложку ещё раз, уже занятую: кадр на ней остаётся до самого фильма
      const frame = auto && c.id === media.id ? c.frame : c.resumeAt > 0 ? lfFind(media, c.resumeAt) : null;
      c.id = media.id;
      const useFrame = (row) => {
        c.frame = row;
        S.host.classList.toggle('up-cv-last', !!row);
        if (row) S.host.style.setProperty('--cv-dim', row[3]);
        applyCoverTheme();
      };
      useFrame(frame);
      if (!frame) coverPicture(c, media.poster || '');
      else lfImage(media.id).then((img) => {
        if (c.frame !== frame) return;   // пока читали, открыли другой фильм
        if (!img) useFrame(null);
        coverPicture(c, img || media.poster || '');
      });
      S.coverGuard = true;
      S.host.classList.add('up-cv-on');
    }
    function hideCover() { if (S.host) S.host.classList.remove('up-cv-on'); }
    // обложка ждёт клика (не busy) и воспроизведение не запрошено: лоадер не нужен
    function coverIdle() { return !!(S.cover && S.video && S.host.classList.contains('up-cv-on') && !S.cover.el.classList.contains('up-cv-busy') && S.video.paused); }
    function quietLoading() { if (S.art && coverIdle()) S.art.loading.show = false; }
    function setCover(mode) {
      S.coverMode = mode === 'blur' ? 'blur' : 'dark';
      store.set('cover', S.coverMode);
      if (S.host) S.host.classList.toggle('up-cv-blur', S.coverMode === 'blur');
      applyCoverTheme();
      if (S.art && !S.destroyed) S.art.notice.show = 'Обложка до старта: ' + (S.coverMode === 'blur' ? 'размытый постер' : 'узор');
      return S.coverMode;
    }
