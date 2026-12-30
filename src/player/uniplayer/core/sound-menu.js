//! меню «Озвучка и субтитры»: «Как в оригинале», две колонки, другие языки субтитров отдельным списком
    // S.soundView: '' = колонки, 'orig' = настройки «Как в оригинале» (core/original.js), 'langs' = остальные языки,
    // 'sub' = вид и сдвиг субтитров (core/subtitles.js), 'ashift' = сдвиг звука (core/shifts.js), 'voice' = дорожка оригинала (core/voice.js)
    const SUB_MAIN = ['ru', 'en'];     // на виду; остальные прячем, когда их больше трёх
    const langName = (() => {
      let names = null;
      return (code) => {
        try { const n = (names ||= new W.Intl.DisplayNames('ru', { type: 'language' })).of(code); return n && n !== code ? n[0].toUpperCase() + n.slice(1) : ''; } catch (e) { return ''; }
      };
    })();
    // «05. Многоголосый. Rezka (RUS)» → «Многоголосый. Rezka», язык справа, если он не русский
    function audioName(text) {
      const m = /^\d+\.\s+(.+?)\s*\(([A-Z]{3})\)\s*(.*)$/.exec(text);
      return { label: m ? (m[1] + ' ' + m[3]).trim() : text, extra: m && m[2] !== 'RUS' ? langName(m[2].toLowerCase()).toLowerCase() : '' };
    }
    function audioRows() {
      return audioItems().map((a) => ({ id: a.id, tip: a.label, ...audioName(a.label), cur: a.id === S.currentAudio }));
    }
    // «RUS #13 Forced» → «Русский», второй такой же «Русский 2»; подпись другого вида остаётся как есть
    function subRows() {
      const count = {};
      return subList().map((s) => {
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
      const back = (title) => menu.append(view('Озвучка и субтитры', '', 'up-back'), head(title));
      // строка со своим видом; справа значение, если оно не нулевое
      const more = (label, to, value) => {
        const row = view(label, to, 'up-fwd');
        if (value) row.append(el('span', { class: 'up-extra' }, shiftText(value)));
        return row;
      };
      if (S.soundView === 'orig') { back('Как в оригинале'); omSettings(menu); return; }
      if (S.soundView === 'sub') { back('Вид и сдвиг субтитров'); subSettings(menu); return; }
      if (S.soundView === 'ashift') { back('Сдвиг звука'); audioShiftView(menu); return; }
      if (S.soundView === 'voice') { back('Дорожка оригинала'); voiceList(menu); return; }

      const subs = subRows();
      const other = subs.filter((s) => s.lang && !SUB_MAIN.includes(s.lang)), hide = other.length > 3;
      if (S.soundView === 'langs') {
        const grid = el('div', { class: 'up-langs' });
        grid.append(...rows(other.sort((a, b) => a.label.localeCompare(b.label, 'ru')), setSubtitle));
        back('Другие языки');
        menu.appendChild(grid);
        return;
      }
      if (omEnabled()) {
        const row = view('Как в оригинале', 'orig', 'up-fwd');
        row.classList.add('up-nav-orig');
        row.insertAdjacentHTML('afterbegin', rkIcon('orig', 1.75, '1.6em'));
        menu.appendChild(row);
      }
      const cols = el('div', { class: 'up-cols' });
      const column = (title, list) => {
        if (!list.length) return;
        const col = el('div');
        col.append(head(title), ...list);
        cols.appendChild(col);
      };
      const voices = rows(audioRows(), setAudio);
      if (canShiftAudio()) voices.push(more('Сдвиг звука', 'ashift', audioShiftOf(S.currentAudio)));
      column('Озвучка', voices);
      const near = subs.filter((s) => !hide || s.cur || !other.includes(s)).sort((a, b) => (a.lang === 'ru' ? 0 : 1) - (b.lang === 'ru' ? 0 : 1));
      const list = rows([{ id: null, label: 'Выключены', cur: !S.subId }, ...near], setSubtitle);
      if (hide) list.push(view('Другие языки', 'langs', 'up-fwd'));
      const open = menuRow('Открыть файл…', false, () => { closeMenus(); pickSubFile(); });
      open.title = '.srt, .vtt или .ass. Файл можно и просто бросить на плеер';
      list.push(open, more('Вид и сдвиг субтитров', 'sub', curSub() ? subShiftOf(curSub()) : 0));
      column('Субтитры', list);
      menu.appendChild(cols);
      voiceBlock(menu, view);
    }
