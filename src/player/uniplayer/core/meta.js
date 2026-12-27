//! заголовок, постер, главы на полосе
    // ---------- метаданные: заголовок, постер, главы ----------
    function updateMeta(media) {
      const art = S.art;
      if (media.poster) art.poster = media.poster;
      if (S.titleEl) S.titleEl.textContent = media.title || '';
      msMeta(media);
      renderHead(media);
      renderMarks(media);
      S.menus.episodes.parentElement.style.display = media.hasList ? '' : 'none';
      for (const k of ['next', 'prev']) {
        const b = S.menus[k], has = k === 'next' ? media.hasNext : media.hasPrev;
        S.bigEp[k].classList.toggle('up-off', !has);
        if (b) b.classList.toggle('up-off', !has);
        if (b && b.parentElement) b.parentElement.style.display = has ? '' : 'none';
      }
    }
    function renderMarks(media) {
      const wrap = S.art.template.$player.querySelector('.art-progress-highlight');
      if (!wrap) return;
      let box = wrap.querySelector('.up-marks');
      if (!box) { box = el('div', { class: 'up-marks' }); wrap.appendChild(box); }
      box.innerHTML = '';
      const d = media.duration || S.video.duration;
      if (!d) return;
      for (const c of (media.chapters || [])) {
        if (!(c.time > 1) || c.time >= d) continue;
        box.appendChild(el('span', { class: 'up-mark', style: 'left:' + (c.time / d * 100) + '%', title: c.title || '' }));
      }
    }
