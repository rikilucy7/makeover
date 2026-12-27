//! сборка кнопок; озвучка, качество, скорость
    function buildUi(art) {
      const $p = art.template.$player;
      // заголовок поверх видео
      S.titleEl = el('div', { class: 'up-title' });
      $p.appendChild(S.titleEl);
      buildCover(art);
      buildSkip(art);
      buildEpisodeBar(art);
      buildOriginal(art);
      // кнопки серий слева
      const addSimple = (name, index, html, tooltip, click) => art.controls.add({
        name, position: 'left', index, html: '', tooltip,
        mounted: ($el) => { const b = el('div', { class: 'up-btn' }, html); $el.appendChild(b); b.addEventListener('click', (ev) => { ev.stopPropagation(); click(); }); S.menus[name] = b; },
      });
      addSimple('prev', 8, ICON.prev, 'Предыдущая серия (P)', () => goNext(1, 0));
      addSimple('next', 12, ICON.next, 'Следующая серия (N)', () => goNext(0, 0));
      // меню справа
      buildEpisodes(art);
      makeMenu(art, {
        name: 'speed', index: 5, html: '<span class="up-sp">1×</span>', tooltip: 'Скорость (< >)', cls: 'art-control-up-text', header: 'Скорость',
        items: () => RATES.map((r) => ({ id: r, label: r === 1 ? 'Обычная' : r + '×', cur: S.rate === r })),
        pick: (r) => setRate(r),
      });
      makeMenu(art, {
        name: 'audio', index: 6, html: ICON.audio, tooltip: 'Озвучка (A)', header: 'Озвучка',
        items: () => audioItems().map((a) => ({ id: a.id, label: a.label, cur: a.id === S.currentAudio })),
        pick: (id) => setAudio(id),
      });
      makeMenu(art, {
        name: 'subs', index: 7, html: ICON.cc, tooltip: 'Субтитры (C)', header: 'Субтитры',
        items: () => [{ id: null, label: 'Выключены', cur: !S.subId }].concat((S.media.subtitles || []).map((s) => ({ id: s.id, label: s.label, cur: s.id === S.subId }))),
        pick: (id) => setSubtitle(id),
      });
      makeMenu(art, {
        name: 'quality', index: 8, html: '<span class="up-q">—</span>', tooltip: 'Качество', cls: 'art-control-up-text', header: 'Качество', live: true,
        items: () => {
          const q = S.engine ? S.engine.qualities() : [];
          if (q.length < 2) return oneQuality(q[0]);
          const mode = S.engine.mode();
          const now = S.engine.currentQuality();
          const st = S.engine.autoState && S.engine.autoState();
          const info = (id) => { const n = st && st.need.find((x) => x.id === id); return n && n.bitrate ? { extra: mbit(n.bitrate) + ' Мбит/с', mark: id === now ? { cls: 'up-ok', text: 'на экране' } : id === (st.next || 0) ? { cls: 'up-mid', text: 'на подходе' } : needMark(st, n) } : {}; };
          return [{ id: 'auto', label: mode === 'auto' && now ? autoLabel(now, st) : 'Авто', cur: mode === 'auto', tag: 'рекомендуем', note: whyLines(st).concat(serverText() || []),
            tip: 'Скорость, с которой грузится сам фильм с его сервера, а не скорость интернета вообще.' + (st && st.host && st.host !== W.location.hostname ? ' Куски идут с ' + st.host + '.' : '') }].concat(q.map((x) => ({
            id: x.id, label: x.label + (x.width ? ' (' + x.width + '×' + x.height + ')' : ''),
            cur: mode !== 'auto' && (mode === 'best' ? x.id === now : mode === x.id), ...info(x.id),
          })));
        },
        pick: (id) => { if (id !== 'one') setQuality(id); },
      });
      D.addEventListener('click', (ev) => { if (!S.host.contains(ev.target) || !ev.target.closest('.up-menu, .up-btn')) closeMenus(); }, true);
    }

    // «Авто (1080p → 2160p)»: на экране одно, а накачано уже другое
    const autoLabel = (now, st) => 'Авто (' + now + 'p' + (st && st.next ? ' → ' + st.next + 'p' : '') + ')';
    // вариант один: показываем, что играет, без «Авто» и без выбора. Битрейт только если он есть в .mpd / плейлисте
    function oneQuality(x) {
      const h = S.engine ? S.engine.currentQuality() : 0;
      if (!h) return [];
      const st = S.engine.autoState && S.engine.autoState(), w = (x && x.width) || S.video.videoWidth, hh = (x && x.height) || S.video.videoHeight;
      return [{ id: 'one', cur: true, label: [h + 'p', w && hh ? w + '×' + hh : '', st && st.bitrate ? mbit(st.bitrate) + ' Мбит/с' : ''].filter(Boolean).join(' · '),
        note: ['Других качеств у этого фильма нет'] }];
    }

    function audioItems() {
      if (S.media && S.media.audios && S.media.audios.length > 1) return S.media.audios;
      return S.engine ? S.engine.audios().map((a) => ({ id: a.id, label: a.label, lang: a.lang, tid: a.tid })) : [];
    }

    function refreshMenus() {
      omRefresh();
      if (!S.menus.audio) return;
      const na = audioItems().length;
      const ns = (S.media.subtitles || []).length;
      const vis = (name, on) => { const b = S.menus[name]; if (b && b.parentElement) b.parentElement.style.display = on ? '' : 'none'; };
      vis('audio', na > 1); vis('subs', ns > 0);
      updateQualityLabel();
      const sp = S.host.querySelector('.up-sp'); if (sp) sp.textContent = S.rate + '×';
    }
    function updateQualityLabel() {
      const q = S.host && S.host.querySelector('.up-q');
      const b = S.menus.quality;
      const cur = S.engine ? S.engine.currentQuality() : 0, many = !!S.engine && S.engine.qualities().length > 1;
      // кнопка есть всегда, когда известно, что играет
      if (b && b.parentElement) b.parentElement.style.display = cur || many ? '' : 'none';
      if (!q || !S.engine) return;
      const auto = many && S.engine.mode() === 'auto';
      q.textContent = !cur ? (auto ? 'Авто' : '—') : auto && !S.host.classList.contains('up-narrow') ? autoLabel(cur, S.engine.autoState && S.engine.autoState()) : cur + 'p';
    }

    // Shaka во время буферизации сам ставит playbackRate=0, поэтому «желаемую» скорость держим в S.rate
    function setRate(r) {
      S.rate = r;
      S.video.playbackRate = r;
      store.set('rate', r);
      const sp = S.host.querySelector('.up-sp'); if (sp) sp.textContent = r + '×';
      S.art.notice.show = 'Скорость: ' + (r === 1 ? 'обычная' : r + '×');
    }
    function stepRate(dir) {
      const i = RATES.indexOf(S.rate);
      const j = Math.min(RATES.length - 1, Math.max(0, (i < 0 ? RATES.indexOf(1) : i) + dir));
      setRate(RATES[j]);
    }

    // temp: дорожку на время ставит «Как было в оригинале»: выбор не записываем и подпись не показываем
    function setAudio(id, temp) {
      if (!temp) omDrop('audio', id);   // человек выбрал сам: режим снимается, его дорожка остаётся
      const media = S.media;
      const a = (media.audios || []).find((x) => x.id === id) || audioItems().find((x) => x.id === id);
      S.currentAudio = id;
      media.audioId = id;
      if (!temp && S.adapter.saveAudio) S.adapter.saveAudio(media, a || { id });
      if (a && a.url) {
        // у этого сайта озвучка = отдельный адрес: перезагрузка с той же позиции (до первого play только запоминаем выбор)
        if (S.pending) { /* media.audioId уже стоит, loadMedia возьмёт его при первом play */ } else {
        const t = S.cold && S.coldSeek != null ? S.coldSeek : here();   // пока идёт прогрев, у видео ещё 0
        const play = temp ? false : OM.hold ? OM.play : !S.video.paused;   // temp: пустит «Как было в оригинале», когда будет готово
        loadMedia(media, { startAt: t, autoplay: play });
        }
      } else if (S.engine) {
        S.engine.setAudio(id);
      }
      const label = (audioItems().find((x) => x.id === id) || {}).label || id;
      if (!temp) S.art.notice.show = 'Озвучка: ' + label;
      api.emit('audio', { id, label });
      setTimeout(() => { updateQualityLabel(); }, 300);
    }
    function cycleAudio() {
      const items = audioItems();
      if (items.length < 2) return;
      const i = items.findIndex((x) => x.id === S.currentAudio);
      setAudio(items[(i + 1) % items.length].id);
    }

    function setQuality(q) {
      S.quality = q;
      store.set('q', q === 'auto' ? 'auto' : q);
      if (S.engine) S.engine.setQuality(q);
      S.art.notice.show = 'Качество: ' + (q === 'auto' ? 'авто' : q + 'p');
      api.emit('quality', { quality: q });
      setTimeout(updateQualityLabel, 400);
    }
