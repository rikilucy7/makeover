//! блок серии в левом нижнем углу: предыдущая, текущая и следующая строками, щелчок по соседней включает её
    // ---------- блок серии ----------
    // Каждая серия в одну строку: длина названия не двигает соседей, и по следующей можно щёлкать подряд.
    function buildEpisodeBar(art) {
      const mk = (title, dir) => {
        const b = el('button', { class: 'up-ep-b', type: 'button', title });
        b.addEventListener('click', () => { goNext(dir, 0); b.blur(); });
        return b;
      };
      const box = el('div', { class: 'up-ep' });
      const e = S.ep = { box, prev: mk('Предыдущая серия (P)', 1), now: el('b', { class: 'up-ep-now' }), next: mk('Следующая серия (N)', 0) };
      box.append(e.prev, e.now, e.next);
      overVideo(box);
      art.template.$player.appendChild(box);
    }
    function renderEpisode(media) {
      const h = (media && media.head) || {}, e = S.ep;
      e.box.classList.toggle('up-off', !h.episode);
      if (!h.episode) return;
      e.now.textContent = e.now.title = h.episode;
      const near = (b, has, name, none) => { b.disabled = !has; b.textContent = has ? name : none; };
      near(e.prev, media.hasPrev, h.prevEpisode || 'Предыдущая серия', 'Это самое начало');
      near(e.next, media.hasNext, h.nextEpisode || 'Следующая серия', 'Дальше серий нет');
    }
