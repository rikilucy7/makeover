//! следующая и предыдущая серия, список всех серий
    // ---------- серии ----------
    // ask(media): какую серию включить, ответ как у adapter.next; miss: что сказать, если её нет ('' — промолчать)
    async function switchEpisode(ask, miss) {
      const media = S.media;
      omBack();   // «Как было в оригинале»: адаптер берёт текущую озвучку для следующей серии, это должна быть озвучка человека
      let r = null;
      try { r = await ask(media); } catch (e) { warn('серия', e); }
      if (S.media !== media) return false;   // пока ждали серию, сменили фильм или ушли со страницы
      if (!r) { if (miss) S.art.notice.show = miss; return false; }
      flushPosition(true, 'switch');
      if (r.redirect && !S.art.fullscreen) { S.adapter.navigate ? S.adapter.navigate(r.redirect) : W.location.assign(r.redirect); return true; }
      if (r.media) { await loadMedia(r.media, { startAt: r.media.startAt || 0, autoplay: true }); return true; }
      return false;
    }
    async function goNext(dir, auto) {
      const media = S.media;
      if (!media) return false;
      if (!S.adapter.next || !(dir ? media.hasPrev : media.hasNext)) { if (!auto) S.art.notice.show = dir ? 'Это первая серия' : 'Это последняя серия'; return false; }
      return switchEpisode((m) => S.adapter.next(m, dir, auto), auto ? '' : dir ? 'Предыдущей серии нет' : 'Следующей серии нет');
    }

    // список серий: кнопка «Серии», есть только там, где адаптер умеет episodes() и openEpisode()
    const EP = { data: null, season: null, note: '', ask: 0 };
    async function epLoad(season) {
      const media = S.media, ask = ++EP.ask;
      EP.season = season; EP.note = 'Загружаю…';
      let d = null;
      try { d = await S.adapter.episodes(media, season); } catch (e) { warn('список серий', e); }
      if (ask !== EP.ask || S.media !== media) return;   // уже выбрали другой сезон или сериал
      EP.note = d ? '' : 'Список не загрузился';
      if (d) { EP.data = d; EP.season = d.season; }
      S.menus.episodesRefresh();
    }
    function buildEpisodes(art) {
      makeMenu(art, {
        name: 'episodes', index: 4, html: '<span>Серии</span>', tooltip: 'Все серии', cls: 'art-control-up-text', scroll: true,
        onOpen: () => { EP.data = null; epLoad(null); },
        top: (menu) => {
          const seasons = EP.data ? EP.data.seasons : [];
          if (seasons.length < 2) return;
          const row = el('div', { class: 'up-seasons' });
          for (const n of seasons) {
            const b = el('button', { type: 'button', class: String(n) === String(EP.season) ? 'up-on' : '' }, 'Сезон ' + (+n));
            b.addEventListener('click', () => { epLoad(n); S.menus.episodesRefresh(); });
            row.append(b);
          }
          menu.append(row);
        },
        items: () => (EP.note ? [{ id: null, label: EP.note }] : EP.data.items.map((e) => ({ ...e, extra: e.seen ? '✓' : e.at > 0 ? 'с ' + fmt(e.at) : '' }))),
        pick: (id) => { if (id !== null) switchEpisode((m) => S.adapter.openEpisode(m, EP.season, id), 'Серия не открылась'); },
      });
    }
