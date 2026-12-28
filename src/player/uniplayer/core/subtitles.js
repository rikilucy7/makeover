//! субтитры: выбор, свой файл, вид
    // ---------- субтитры ----------
    const SUB = { box: null, file: null };
    // дорожки фильма и свой файл (живёт до смены фильма или серии)
    function subList() {
      const m = S.media, own = SUB.file && m && SUB.file.media === m.id ? [SUB.file] : [];
      return [...((m && m.subtitles) || []), ...own];
    }
    // убрать реплики с кадра, выбор (S.subId) не трогаем
    function subsClear() {
      if (SUB.box) SUB.box.remove();
      SUB.box = null;
    }
    // в «Как в оригинале» на экране свои два ряда, обычные на это время спрятаны
    function subsSync() { if (SUB.box) SUB.box.show(omSubsShown()); }
    function subsDrop() { subsClear(); SUB.file = null; S.subId = null; }

    function setupSubtitles(media) {
      const wasFile = S.subId === 'file';
      subsClear();
      S.subId = null;
      if (SUB.file && SUB.file.media !== media.id) SUB.file = null;
      if (wasFile && SUB.file) { setSubtitle(SUB.file.id, true); return; }
      const subs = media.subtitles || [];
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
        subsClear();
        if (S.adapter.saveSubtitle) S.adapter.saveSubtitle(media, null);
        if (!quiet) S.art.notice.show = 'Субтитры выключены';
        api.emit('subtitle', { id: null });
        return;
      }
      const s = subList().find((x) => x.id === id);
      if (!s) return;
      S.subId = id;
      const mine = () => S.subId === id && S.media === media;   // пока грузилось, могли выбрать другое
      const tr = cueTrack(s, () => { if (mine()) S.art.notice.show = 'Часть субтитров не загрузилась'; });
      try { await cueLoad(tr); } catch (e) {
        warn('субтитры не загрузились', e && e.message);
        if (mine()) { S.art.notice.show = 'Субтитры не загрузились'; S.subId = null; subsClear(); }
        return;
      }
      if (!mine()) return;
      subsClear();
      SUB.box = cueBox('', [{ cls: 'up-sub', tr }]);
      subsSync();
      if (!s.cues && S.adapter.saveSubtitle) S.adapter.saveSubtitle(media, s);   // свой файл на сайт не отправляем
      api.emit('subtitle', { id });
    }
    function toggleSubtitle() {
      const subs = subList();
      if (!subs.length) return;
      if (S.subId) setSubtitle(null);
      else setSubtitle((subs.find((s) => s.cues) || subs.find((s) => s.default) || subs[0]).id);
    }

    // ----- свой файл -----
    async function openSubFile(file) {
      const media = S.media;
      if (!media || !file) return;
      const say = (text) => { S.art.notice.show = text; };
      if (!CUE_EXT.test(file.name)) return say('Это не файл субтитров: нужен .srt, .vtt или .ass');
      if (file.size > CUE_LIMIT) return say('Файл субтитров больше 5 МБ');
      let cues = [];
      try { cues = cueFile(file.name, await file.arrayBuffer()); } catch (e) { warn('свой файл субтитров', e && e.message); }
      if (S.media !== media) return undefined;
      if (!cues.length) return say('В файле нет субтитров: ' + file.name);
      omDrop('subs');
      SUB.file = { id: 'file', label: file.name, media: media.id, cues };
      await setSubtitle(SUB.file.id, true);
      return say('Субтитры из файла: ' + file.name);
    }
    function pickSubFile() {
      const input = el('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa' });
      input.addEventListener('change', () => openSubFile(input.files[0]));
      input.click();
    }
    // файл можно бросить на плеер
    function bindSubDrop(host) {
      const files = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
      for (const ev of ['dragenter', 'dragover']) host.addEventListener(ev, (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
      host.addEventListener('drop', (e) => {
        if (!files(e)) return;
        e.preventDefault(); e.stopPropagation();
        const list = [...e.dataTransfer.files];
        openSubFile(list.find((f) => CUE_EXT.test(f.name)) || list[0]);
      });
    }

    // ----- вид (GM subSize, subColor, subBack, subPos; общий для обычных и «Как в оригинале») -----
    const subSize = () => omNum('subSize', 100, 50, 250), subPos = () => omNum('subPos', 0, 0, 30);
    const SUB_COLORS = [['white', 'Белый'], ['soft', 'Мягкий'], ['yellow', 'Жёлтый']];
    const SUB_BACKS = [['std', 'Обычный'], ['half', 'Плашка'], ['solid', 'Плотная'], ['none', 'Без фона']];
    const subPick = (key, list) => { const v = store.get(key, list[0][0]); return list.some((x) => x[0] === v) ? v : list[0][0]; };
    function paintSubs() {
      const h = S.host;
      if (!h) return;
      h.style.setProperty('--up-sub-k', subSize() / 100);
      h.style.setProperty('--up-sub-pos', subPos() + '%');
      const color = subPick('subColor', SUB_COLORS), back = subPick('subBack', SUB_BACKS);
      for (const [v] of SUB_COLORS) h.classList.toggle('up-sub-' + v, v === color);
      for (const [v] of SUB_BACKS) h.classList.toggle('up-sub-' + v, v === back);
    }
    function subSettings(menu) {
      const view = el('div', { class: 'up-view' }), s = curSub();
      const shift = setStep('Сдвиг', { value: s ? subShiftOf(s) : 0, step: SUB_SHIFT.step, text: shiftText, change: setSubShift, off: !s });
      if (!s) shift.appendChild(el('small', null, 'Включите субтитры, чтобы сдвинуть их. Быстро: клавиши G и H'));
      else shift.appendChild(el('small', null, 'Быстро: клавиши G (раньше) и H (позже)'));
      view.append(shift,
        setSlider('Размер', 'subSize', subSize(), 50, 250, 10, (n) => n + '%', paintSubs),
        setChoice('Цвет', 'subColor', subPick('subColor', SUB_COLORS), SUB_COLORS, paintSubs),
        setChoice('Фон', 'subBack', subPick('subBack', SUB_BACKS), SUB_BACKS, paintSubs),
        setSlider('Высота', 'subPos', subPos(), 0, 30, 1, (n) => (n ? '+' + n + '%' : 'внизу'), paintSubs));
      menu.appendChild(view);
      cueSample(view, 'up-sub-sample', [['up-sub', 'Так это будет выглядеть']], cueShowing);   // идёт настоящая реплика — образец не нужен
    }
    function buildSubs() {
      paintSubs();
      bindCues(S.video);
      bindSubDrop(S.host);
    }
