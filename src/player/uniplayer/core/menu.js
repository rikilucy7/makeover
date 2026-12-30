//! всплывающие меню: качество, озвучка, субтитры, скорость
    // ---------- меню (качество, озвучка, субтитры, скорость) ----------
    function closeMenus() {
      for (const m of D.querySelectorAll('#uniplayer .up-menu.up-open')) m.classList.remove('up-open');
      S.host.classList.remove('up-menu-open');
    }
    function menuRow(label, cur, click) {
      const row = el('div', { class: 'up-it' + (cur ? ' up-cur' : '') });
      row.append(D.createTextNode(label));
      row.addEventListener('click', (ev) => { ev.stopPropagation(); click(); });
      return row;
    }
    function makeMenu(art, o) {
      // o: name, position, index, html (кнопка), tooltip, cls, header, items() -> [{id,label,cur,tag,extra,mark,note}], pick(id)
      // body(menu, redraw): вместо пунктов своё содержимое, redraw() строит его заново. top(menu): строка над пунктами. onOpen(): меню сейчас откроют. edge: меню на месте окон допов, у края плеера. scroll: длинный список, его листают, а не сжимают. note: строки под пунктом; tag: пометка сразу после названия; extra и mark: текст справа. Открытое меню качества обновляется на месте (клик не теряется)
      art.controls.add({
        name: o.name, position: o.position || 'right', index: o.index, html: '',
        mounted: ($el) => {
          $el.classList.add('art-control-up-' + o.name);
          const btn = el('div', { class: 'up-btn ' + (o.cls || '') }, o.html);
          if (o.tooltip) btn.title = o.tooltip;      // не на $el: меню лежит в нём, и подсказка всплывала бы поверх пунктов
          const menu = el('div', { class: 'up-menu' });
          $el.appendChild(btn); $el.appendChild(menu);
          let parts = [];
          const fill = (p, it) => {
            if (p.t.data !== it.label) p.t.data = it.label;
            const x = it.extra || '';
            if (it.seen) { if (!p.x.firstElementChild) p.x.innerHTML = rkIcon('check', 2.5, '1.1em'); } else if (p.x.textContent !== x) p.x.textContent = x;
            const mark = it.mark || null, cls = 'up-need ' + (mark ? mark.cls : '');
            if (p.k.className !== cls) p.k.className = cls;
            if (p.k.textContent !== (mark ? mark.text : '')) p.k.textContent = mark ? mark.text : '';
            const note = (it.note || []).join('\n');
            if (p.n.textContent !== note) p.n.textContent = note;
            if (p.n.title !== (it.tip || '')) p.n.title = it.tip || '';
          };
          const render = () => {
            menu.innerHTML = '';
            menu.classList.remove('up-tight', 'up-tiny');
            if (o.header) menu.appendChild(el('div', { class: 'up-h' }, o.header));
            if (o.body) { o.body(menu, () => { render(); fit(); }); return 1; }
            if (o.top) o.top(menu);
            const items = o.items();
            parts = items.map((it) => {
              const row = menuRow(it.label, it.cur, () => { closeMenus(); o.pick(it.id); });
              const p = { t: row.firstChild, id: it.id, cur: !!it.cur, x: el('span', { class: 'up-extra' }), k: el('span', { class: 'up-need' }), n: el('div', { class: 'up-note' }) };
              if (it.tag) row.append(el('span', { class: 'up-rec' }, it.tag));
              row.append(p.x, p.k);
              menu.append(row, p.n);
              fill(p, it);
              return p;
            });
            return items.length;
          };
          const refresh = () => {      // fit объявлен ниже: refresh зовётся только у открытого меню
            const items = o.items();
            if (items.length !== parts.length || items.some((it, i) => it.id !== parts[i].id || !!it.cur !== parts[i].cur)) { render(); fit(); } else items.forEach((it, i) => fill(parts[i], it));
          };
          // на маленьком плеере меню должно поместиться без прокрутки: читаем вёрстку только при открытии
          const fit = () => {
            let right = -6;
            menu.style.right = right + 'px';
            const room = menu.getBoundingClientRect().bottom - S.host.getBoundingClientRect().top - 8;
            menu.style.maxHeight = Math.max(60, room) + 'px';
            const cur = o.scroll && menu.querySelector('.up-cur');
            if (cur) menu.scrollTop = cur.offsetTop - (menu.clientHeight - cur.offsetHeight) / 2;
            for (const cls of o.scroll ? [] : ['up-tight', 'up-tiny']) if (menu.scrollHeight > menu.clientHeight + 1) menu.classList.add(cls);
            const box = menu.getBoundingClientRect(), host = S.host.getBoundingClientRect(), k = box.width / menu.offsetWidth || 1;
            // edge: там же, где окна допов (12px от края кадра, shared/design/panel.css), чтобы переход туда и обратно не прыгал
            if (o.edge) right += (box.right - host.right) / k + 12;
            // кнопка стоит близко к левому краю: широкое меню уехало бы за плеер, сдвигаем вправо
            else right -= Math.max(0, host.left + 4 - box.left) / k;
            menu.style.right = right + 'px';
          };
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const was = menu.classList.contains('up-open');
            closeMenus();
            if (!was && o.onOpen) o.onOpen();
            if (!was && render()) { menu.classList.add('up-open'); S.host.classList.add('up-menu-open'); fit(); if (o.live) uiWake(); }
          });
          menu.addEventListener('click', (ev) => ev.stopPropagation());
          S.menus[o.name] = btn;
          S.menus[o.name + 'Render'] = render;
          S.menus[o.name + 'Refresh'] = refresh;
          S.menus[o.name + 'Menu'] = menu;
          if (o.onMount) o.onMount(btn);
        },
      });
    }
