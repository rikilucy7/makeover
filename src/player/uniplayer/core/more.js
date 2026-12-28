//! меню «Улучшения»: кнопки допов строками
    // ---------- «Улучшения» ----------
    // Строки живут постоянно (меню при открытии переносит тот же список): допы проверяют btn.isConnected. Убирает доп свою кнопку
    // через btn.remove(), пустую строку прячет CSS. Выключатель рисуется по классу самой кнопки (is-on / on), JS его не трогает
    function buildMore(art) {
      const list = S.moreList = el('div');
      makeMenu(art, { name: 'more', index: 9, html: rkIcon('tune', 2), tooltip: 'Улучшения', header: 'Улучшения', edge: true,
        body: (menu) => menu.appendChild(list), onMount: () => S.menus.moreMenu.appendChild(list) });
    }
    // окно допа открылось вместо меню: сверху строка, которая возвращает к списку
    function addBack(btn) {
      const pop = S.host.querySelector('.up-ext.open');
      if (!pop || pop.querySelector('.up-back')) return;
      const back = el('button', { class: 'up-back', type: 'button' }, 'Улучшения');
      back.addEventListener('click', (e) => { e.stopPropagation(); btn.click(); S.menus.more.click(); });
      pop.prepend(back);
    }
    // html: готовый элемент допа со своим обработчиком click (открывает окно допа); toggle: включить / выключить, без него нет выключателя;
    // plain: окна нет, вся строка и есть выключатель, меню остаётся открытым
    function moreAdd({ name, index = 15, html: btn, toggle, plain }) {
      const list = S.moreList;
      if (!list) return null;
      const cls = 'art-control-' + name;      // по этому классу настройка «Кнопки в плеере» прячет строку
      const old = list.querySelector('.' + cls);
      if (old) old.remove();
      const label = btn.getAttribute('aria-label') || name;
      const row = el('div', { class: 'up-more-row ' + (plain ? 'up-more-plain ' : '') + cls, 'data-index': index });
      const text = el('span', { class: 'up-more-name' });
      text.textContent = label;
      row.append(btn, text);
      if (toggle) {
        const sw = el('button', { class: 'up-more-sw', type: 'button', 'aria-label': label + ': вкл/выкл' });
        sw.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
        row.appendChild(sw);
      }
      row.addEventListener('pointerenter', () => { row.title = btn.title; });   // доп меняет подсказку на ходу
      row.addEventListener('click', plain ? toggle : () => { closeMenus(); btn.click(); addBack(btn); });
      list.insertBefore(row, [...list.children].find((n) => +n.dataset.index > index) || null);
      return row;
    }
