//! меню «Озвучка и субтитры»: «Как в оригинале», две колонки, другие языки субтитров отдельным списком
    // S.soundView: '' = колонки, 'orig' = настройки «Как в оригинале» (core/original.js), 'langs' = остальные языки
    const SUB_MAIN = ['ru', 'en'];     // на виду; остальные прячем, когда их больше трёх
    const langName = (() => {
      let names = null;
      return (code) => {
        try { const n = (names ||= new W.Intl.DisplayNames('ru', { type: 'language' })).of(code); return n && n !== code ? n[0].toUpperCase() + n.slice(1) : ''; } catch (e) { return ''; }
      };
    })();
    // «05. Многоголосый. Rezka (RUS)» → «Многоголосый. Rezka», язык справа, если он не русский
    function audioRows() {
      return audioItems().map((a) => {
        const m = /^\d+\.\s+(.+?)\s*\(([A-Z]{3})\)\s*(.*)$/.exec(a.label);
        return { id: a.id, tip: a.label, label: m ? (m[1] + ' ' + m[3]).trim() : a.label, extra: m && m[2] !== 'RUS' ? langName(m[2].toLowerCase()).toLowerCase() : '', cur: a.id === S.currentAudio };
      });
    }
    // «RUS #13 Forced» → «Русский», второй такой же «Русский 2»; подпись другого вида остаётся как есть
    function subRows() {
      const count = {};
      return (S.media.subtitles || []).map((s) => {
        const m = /^([A-Z]{3}) #\d+\s*(.*)$/.exec(s.label), name = m && langName(m[1].toLowerCase());
        let label = s.label;
        if (name) {
          label = omForced(s) ? name + ', только надписи' : [name, m[2]].filter(Boolean).join(' ');
          count[label] = (count[label] || 0) + 1;
          if (count[label] > 1) label += ' ' + count[label];
        }
        return { id: s.id, tip: s.label, label, lang: omLang(s), cur: s.id === S.subId };
      });
    }

    function soundMenu(menu, redraw) {
      const view = (label, to, cls) => {
        const row = menuRow(label, false, () => { S.soundView = to; redraw(); });
        row.classList.add('up-nav', cls);
        return row;
      };
      const rows = (items, pick) => items.map((it) => {
        const row = menuRow(it.label, it.cur, () => { closeMenus(); pick(it.id); });
        if (it.tip) row.title = it.tip;
        if (it.extra) row.append(el('span', { class: 'up-extra' }, it.extra));
        return row;
      });
      const head = (title) => el('div', { class: 'up-h' }, title);
      if (S.soundView === 'orig') { menu.append(view('Озвучка и субтитры', '', 'up-back'), head('Как в оригинале')); omSettings(menu); return; }

      const subs = subRows();
      const other = subs.filter((s) => s.lang && !SUB_MAIN.includes(s.lang)), hide = other.length > 3;
      if (S.soundView === 'langs') {
        const grid = el('div', { class: 'up-langs' });
        grid.append(...rows(other.sort((a, b) => a.label.localeCompare(b.label, 'ru')), setSubtitle));
        menu.append(view('Озвучка и субтитры', '', 'up-back'), head('Другие языки'), grid);
        return;
      }
      if (omEnabled()) {
        const row = view('Как в оригинале', 'orig', 'up-fwd');
        row.classList.add('up-nav-orig');
        row.insertAdjacentHTML('afterbegin', ICON.orig);
        menu.appendChild(row);
      }
      const cols = el('div', { class: 'up-cols' });
      const column = (title, list) => {
        if (!list.length) return;
        const col = el('div');
        col.append(head(title), ...list);
        cols.appendChild(col);
      };
      column('Озвучка', rows(audioRows(), setAudio));
      if (subs.length) {
        const near = subs.filter((s) => !hide || s.cur || !other.includes(s)).sort((a, b) => (a.lang === 'ru' ? 0 : 1) - (b.lang === 'ru' ? 0 : 1));
        const list = rows([{ id: null, label: 'Выключены', cur: !S.subId }, ...near], setSubtitle);
        if (hide) list.push(view('Другие языки', 'langs', 'up-fwd'));
        column('Субтитры', list);
      }
      menu.appendChild(cols);
    }
