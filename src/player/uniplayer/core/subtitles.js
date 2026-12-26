//! субтитры: загрузка, выбор, показ
    // ---------- субтитры ----------
    function absUrl(u) { try { return new URL(u, W.location.href).href; } catch (e) { return u; } }
    function setupSubtitles(media) {
      const subs = media.subtitles || [];
      S.subId = null;
      S.art.subtitle.show = false;
      if (!subs.length) return;
      let pick = null;
      if (S.adapter.initialSubtitle) pick = S.adapter.initialSubtitle(media);
      else pick = (subs.find((s) => s.default) || {}).id;
      if (pick != null) setSubtitle(pick, true);
    }
    async function setSubtitle(id, quiet) {
      const media = S.media;
      if (!quiet) omDrop('subs');   // человек выбрал сам: «Как было в оригинале» снимается, его субтитры остаются
      if (id == null) {
        S.subId = null;
        S.art.subtitle.show = false;
        if (S.adapter.saveSubtitle) S.adapter.saveSubtitle(media, null);
        if (!quiet) S.art.notice.show = 'Субтитры выключены';
        api.emit('subtitle', { id: null });
        return;
      }
      const s = (media.subtitles || []).find((x) => x.id === id);
      if (!s) return;
      S.subId = id;
      try {
        const su = s.resolve ? await s.resolve() : absUrl(s.url);
        if (S.subId !== id || S.media !== media) return;   // за время загрузки выбрали другое
        await S.art.subtitle.switch(su, { type: s.format || 'srt', name: quiet ? '' : s.label });
        S.art.subtitle.show = omSubsShown();   // в режиме «Как было в оригинале» на экране свои два ряда
      } catch (e) { warn('субтитры не загрузились', e && e.message); S.art.notice.show = 'Субтитры не загрузились'; S.subId = null; return; }
      if (S.adapter.saveSubtitle) S.adapter.saveSubtitle(media, s);
      api.emit('subtitle', { id });
    }
    function toggleSubtitle() {
      const subs = S.media.subtitles || [];
      if (!subs.length) return;
      if (S.subId) setSubtitle(null);
      else setSubtitle((subs.find((s) => s.default) || subs[0]).id);
    }
