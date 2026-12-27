//! блок в левом верхнем углу: название, оригинал, серия и плашки из media.head
    // ---------- шапка на плеере ----------
    // Данные даёт адаптер (media.head), ядро только рисует (textContent). Виден вместе с кнопками управления и всегда на обложке;
    // текст можно выделять, ссылки кликабельны, пока блок виден; пустое место вокруг мышь пропускает. Покой мыши на паузе: общий с панелью цифр признак
    // .up-idle (bindIdle в fps.js).

    // href плашки: только http(s) своего сайта
    function headHref(href) {
      if (!href) return null;
      try {
        const u = new W.URL(href, W.location.href);
        return /^https?:$/.test(u.protocol) && u.origin === W.location.origin ? u.href : null;
      } catch (e) { return null; }
    }

    // media = null: убрать блок и вернуть шапку странице. Адаптер прячет свою шапку только после того, как блок на месте.
    // keepPage: уход со страницы мягким переходом. Шапку уходящей страницы не возвращаем (всё съезжало вниз, пока грузится следующая).
    function renderHead(media, keepPage) {
      const box = S.headEl;
      if (!box || S.destroyed) return;
      const h = media && media.head, on = !!(h && h.title);
      const key = on ? JSON.stringify(h) : '';
      if (key !== S.headKey) {
        S.headKey = key;
        box.textContent = '';
        if (on) {
          const text = (cls, value) => { const e = el('span', { class: cls }); e.textContent = value; return e; };
          const line = el('div', { class: 'up-head-line' });
          line.appendChild(text('up-head-title', h.title));
          if (h.original) line.appendChild(text('up-head-orig', h.original));
          box.appendChild(line);
          if (h.episode) box.appendChild(text('up-head-ep', h.episode));
          if (h.tags && h.tags.length) {
            const tags = el('div', { class: 'up-head-tags' });
            for (const t of h.tags) {
              const href = headHref(t.href);
              const e = el(href ? 'a' : 'span', { class: 'up-tag' + (t.kind === 'accent' || t.kind === 'age' ? ' up-tag-' + t.kind : '') });
              e.textContent = t.text;
              if (href) e.setAttribute('href', href);
              tags.appendChild(e);
            }
            box.appendChild(tags);
          }
        }
      }
      S.host.classList.toggle('up-head-on', on);
      if (!keepPage && S.adapter && S.adapter.pageHead) S.adapter.pageHead(on);
    }

    function bindHead(art) {
      const box = el('div', { class: 'up-head' });
      S.headEl = box; S.headKey = '';
      art.template.$player.appendChild(box);
      // высота блока разная (название в одну или две строки): сообщения плеера встают под ним
      try { new W.ResizeObserver(() => S.host.style.setProperty('--up-head-h', box.offsetHeight + 'px')).observe(box); } catch (e) { /* запасная высота в стилях */ }
      // клик по тексту и ссылке не должен доходить до плеера (пауза, полный экран); переход делает браузер сам
      for (const n of ['click', 'dblclick', 'contextmenu', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) box.addEventListener(n, (e) => e.stopPropagation());
    }
