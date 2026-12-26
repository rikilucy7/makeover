//! следующая и предыдущая серия
    // ---------- серии ----------
    async function goNext(dir, auto) {
      const media = S.media;
      if (!media) return false;
      if (!S.adapter.next || !(dir ? media.hasPrev : media.hasNext)) { if (!auto) S.art.notice.show = dir ? 'Это первая серия' : 'Это последняя серия'; return false; }
      omBack();   // «Как было в оригинале»: адаптер берёт текущую озвучку для следующей серии, это должна быть озвучка человека
      let r = null;
      try { r = await S.adapter.next(media, dir, auto); } catch (e) { warn('next', e); }
      if (S.media !== media) return false;   // пока ждали серию, сменили фильм или ушли со страницы
      if (!r) { if (!auto) S.art.notice.show = dir ? 'Предыдущей серии нет' : 'Следующей серии нет'; return false; }
      flushPosition(true, 'switch');
      if (r.redirect && !S.art.fullscreen) { S.adapter.navigate ? S.adapter.navigate(r.redirect) : W.location.assign(r.redirect); return true; }
      if (r.media) { await loadMedia(r.media, { startAt: r.media.startAt || 0, autoplay: true }); return true; }
      return false;
    }
