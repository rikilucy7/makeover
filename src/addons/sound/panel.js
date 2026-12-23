//! панель звука
  // ======================================================================
  // Панель в плеере
  // ======================================================================
  // Значок «audio-lines» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
  // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/></svg>';
  // ends: что значат 0 и 100 у ползунка силы, line: зачем его двигать. Те же слова в настройках (tools/build-player-sound.py)
  const FEATS = [
    { k: 'night', name: 'Ровная громкость (ночной режим)', hint: 'Громкое тише, а при силе от 40 и тихое громче. Тембр не меняется', ends: ['почти как в фильме', 'почти всё одной громкости'],
      line: 'Насколько сглаживать разницу между тихим и громким. При малой силе только прижимает громкое, тихое поднимает примерно с 40. Не слышно разговоров или орут взрывы: прибавьте. Звук стал плоским: убавьте' },
    { k: 'speech', name: 'Разборчивая речь', short: 'Голоса громче и чётче', ends: ['почти как в фильме', 'голоса заметно впереди'], line: 'Поднимает частоты голоса, приглушает то, что по бокам, и гул' },
    { k: 'quiet', name: 'Тихий режим', short: 'Басы и верха слышны на малой громкости', ends: ['как в фильме', 'больше баса и верхов'], line: 'Работает, только когда громкость плеера ниже 80%: на малой громкости басы и верха слышны хуже' },
    { k: 'space', name: 'Звук как из колонок', short: ' ' },
    { k: 'bass', name: 'Бас для слабых динамиков', short: 'Больше баса на маленьких динамиках', ends: ['как в фильме', 'баса заметно больше'], line: 'Добавляет призвуки, с которыми маленькие динамики звучат басовитее' },
  ];
  const SPACE = {
    hp: { name: 'Звук как из колонок', short: 'Левое и правое не так резко разделены', ends: ['слабое смешивание', 'сильное смешивание'], line: 'Подмешивает каналы друг к другу, как бывает при колонках: левое и правое не так резко разделены' },
    tv: { name: 'Шире звучание', short: 'Стерео шире', ends: ['как в фильме', 'стерео заметно шире'], line: 'Раздвигает стерео: то, что звучит по бокам, громче' },
  };
  let ui = null;
  let curVideo = null;

  const switchHtml = (attr) => `<label class="ka-switch"><input type="checkbox" ${attr}><i></i></label>`;
  function buildPop() {
    const pop = document.createElement('div');
    pop.className = 'ka-pop';
    pop.innerHTML = `
      <div class="ka-head"><span>Звук</span><label class="ka-switch" title="${MOD}X"><input type="checkbox" data-master><i></i></label></div>
      <div class="ka-body">
        <div class="ka-seg" data-modes data-see="mode">
          <button type="button" data-mode="tv">Телевизор</button><button type="button" data-mode="hp">Наушники</button>
        </div>
        <div class="ka-prof" data-prof data-see="mode"></div>
        <div class="ka-sep" data-see="mode"></div>
        ${FEATS.map((f) => `
          <div class="ka-feat" data-feat="${f.k}" data-see="${f.k}">
            <div class="ka-ft"><span data-name>${f.name}</span>${switchHtml(`data-on="${f.k}"`)}</div>
            ${f.hint ? `<div class="ka-note">${f.hint}</div>` : ''}${f.short ? `<div class="ka-note ka-short" data-short>${f.short}</div>` : ''}
            <div class="ka-sl" data-see="${f.k}.str ${f.k}"><div class="ka-lab"><span>Сила</span><b data-v="${f.k}"></b></div>
              <input type="range" min="0" max="100" step="1" data-str="${f.k}">
              <div class="ka-ends"><span data-end0>${f.ends ? f.ends[0] : ''}</span><span data-end1>${f.ends ? f.ends[1] : ''}</span></div>
              <div class="ka-note" data-line>${f.line || ''}</div></div>
            ${f.k === 'night' ? `<div class="ka-sub" data-see="night.scream night"><span>Смягчать резкие всплески</span>${switchHtml('data-scream')}</div>` : ''}
          </div>`).join('')}
        <button type="button" class="ka-hold" data-hold data-see="hold">Удерживать: слушать оригинал</button>
        <div class="ka-note" style="margin-top:6px" data-see="keys"><kbd>${MOD}N</kbd> ровная громкость · <kbd>${MOD}X</kbd> весь звук вкл/выкл</div>
      </div>
      <div class="ka-foot" data-see-box><div data-meter data-see="stat"></div><div data-state data-see="stat"></div><button type="button" class="ka-reset" data-reset data-see="reset">Сбросить этот профиль</button></div>`;

    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchend']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    pop.querySelector('[data-master]').addEventListener('change', (e) => { S.master = e.target.checked; onAnyChange(); if (S.master) resumeOwn(); });
    pop.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { S.mode = b.dataset.mode; onAnyChange(); }));
    pop.querySelectorAll('[data-on]').forEach((c) => c.addEventListener('change', () => { S[activeProfile()][c.dataset.on].on = c.checked; onAnyChange(); }));
    pop.querySelectorAll('[data-str]').forEach((r) => {
      r.addEventListener('input', () => { S[activeProfile()][r.dataset.str].str = +r.value; onAnyChange(); });
      r.addEventListener('dblclick', () => { S[activeProfile()][r.dataset.str].str = DEFAULTS[activeProfile()][r.dataset.str].str; onAnyChange(); });
    });
    pop.querySelector('[data-scream]').addEventListener('change', (e) => { S[activeProfile()].night.scream = e.target.checked; onAnyChange(); });
    pop.querySelector('[data-reset]').addEventListener('click', () => { S[activeProfile()] = JSON.parse(JSON.stringify(DEFAULTS[activeProfile()])); onAnyChange(); });
    const hold = pop.querySelector('[data-hold]');
    const setHold = (v) => { holdOrig(v); hold.classList.toggle('on', v); };
    hold.addEventListener('pointerdown', (e) => { hold.setPointerCapture && e.pointerId != null && hold.setPointerCapture(e.pointerId); setHold(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) hold.addEventListener(ev, () => setHold(false));
    SEE.watch(pop, () => activeProfile());
    return pop;
  }

  function holdOrig(v) {
    for (const e of engines.values()) { e.hold = v; try { e.mix(); } catch (er) { /* ничего */ } }
  }

  function syncUi() {
    if (!ui) return;
    const { pop, btn } = ui;
    const prof = activeProfile(), P = S[prof];
    pop.querySelector('[data-master]').checked = S.master;
    pop.querySelector('.ka-body').classList.toggle('ka-off', !S.master);
    pop.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
    pop.querySelector('[data-prof]').innerHTML = `Сейчас: <b>${PNAME[prof]}</b>`;
    for (const f of FEATS) {
      const row = pop.querySelector(`[data-feat="${f.k}"]`);
      const on = P[f.k].on;
      row.querySelector(`[data-on="${f.k}"]`).checked = !!on;
      row.classList.toggle('ka-off', !on);
      const r = row.querySelector(`[data-str="${f.k}"]`);
      if (document.activeElement !== r) r.value = P[f.k].str;
      row.querySelector(`[data-v="${f.k}"]`).textContent = P[f.k].str + '%';
    }
    pop.querySelector('[data-scream]').checked = !!P.night.scream;
    const sf = pop.querySelector('[data-feat="space"]');
    const sp = SPACE[prof];
    sf.querySelector('[data-name]').textContent = sp.name;
    sf.querySelector('[data-end0]').textContent = sp.ends[0];
    sf.querySelector('[data-end1]').textContent = sp.ends[1];
    sf.querySelector('[data-line]').textContent = sp.line;
    sf.querySelector('[data-short]').textContent = sp.short;
    btn.classList.toggle('is-on', S.master);
    btn.title = S.master ? `Звук (${MOD}X вкл/выкл, ${MOD}N ровная громкость)` : `Улучшение звука выключено. Включить: ${MOD}X`;
    btn.classList.toggle('is-err', !!(curEngine() && curEngine().chainErr));
    updateFoot();
  }

  const curEngine = () => (curVideo ? engines.get(curVideo) : null) || null;
  const fmt = (x) => (x === -Infinity || x == null ? '−∞' : x.toFixed(1).replace('-', '−'));

  // «Сейчас»: дорожка, что на выходе, что делает обработка. Только измеренное: чего не знаем, того нет. Звук ради цифр не забираем.
  // Зовут 10 раз в секунду: числа переписываем раз в секунду (или когда что-то переключили), чаще двигаются только полоски
  let now = { at: 0, key: '', bars: [] };
  // прижато и лимитер из worklet, поднято = добавка ночного режима минус прижатое
  const levels = (e) => { const g = e.meter().gr, mk = g.mk || 0; return [-g.lev, mk + g.lev, -g.lim].map((db) => (isFinite(db) && db > 0 ? db : 0)); };
  function updateNow(e) {
    let box = ui.pop.querySelector('.ka-now');
    if (!box) { box = document.createElement('div'); box.className = 'ka-now'; ui.pop.insertBefore(box, ui.pop.firstChild); now.key = ''; }
    const p = S[activeProfile()], t0 = performance.now(), key = [!!e, activeProfile(), p.night.on].join();
    const db = e ? levels(e) : [];
    now.bars.forEach((b, i) => { b.fill.style.width = Math.min(100, (db[i] || 0) / 18 * 100) + '%'; });
    if (key === now.key && t0 - now.at < 1000) return;
    now = { at: t0, key, bars: [] };
    let t = null;
    try { t = UW.__uniplayer.track(); } catch (x) { /* не наш Плеер: о дорожке не знаем */ }
    const rows = [];
    if (t) rows.push(['Дорожка', [t.name, t.codec, t.channels, t.bitrate ? Math.round(t.bitrate / 1000) + ' кбит/с' : ''].filter(Boolean).join(' · ')]);
    if (e) {
      const c = e.ctx;
      rows.push(['На выходе', `${chanName(c.destination.channelCount)} · ${String(c.sampleRate / 1000).replace('.', ',')} кГц`]);
      rows.push(['Задержка', `${e.latencyMs().out.toFixed(0)} мс`]);
      rows.push(['Где слушаете', `${activeProfile() === 'hp' ? 'Наушники' : 'Телевизор'} · ровная громкость ${p.night.on ? 'вкл' : 'выкл'}`]);
    } else rows.push(['Улучшение звука', 'выключено']);
    box.textContent = '';
    for (const [k, v] of rows) {
      if (!v) continue;
      const r = document.createElement('div'), b = document.createElement('b');
      b.textContent = k; r.append(b, document.createTextNode(v)); box.append(r);
    }
    db.forEach((v, i) => {
      const r = document.createElement('div'), b = document.createElement('b'), bar = document.createElement('i'), fill = document.createElement('i');
      r.className = 'ka-bar'; b.textContent = ['прижато', 'поднято', 'лимитер'][i]; fill.style.width = Math.min(100, v / 18 * 100) + '%'; bar.append(fill);
      r.append(b, bar, document.createTextNode(v.toFixed(1).replace('.', ',') + ' дБ')); box.append(r);
      now.bars.push({ fill });
    });
  }
  const chanName = (n) => ({ 1: '1.0', 2: '2.0', 6: '5.1', 8: '7.1' })[n] || n + ' кан.';

  function updateFoot() {
    if (!ui) return;
    const e = curEngine();
    const m = ui.pop.querySelector('[data-meter]'), s = ui.pop.querySelector('[data-state]');
    updateNow(e);
    if (!e) {
      m.textContent = '';
      s.textContent = !hooked ? 'Перехват Web Audio не установился' : curVideo && !needed(curVideo) ? 'Обрабатывать нечего: звук идёт напрямую' : `Ждём запуска видео… ${lastNote}`;
      return;
    }
    const lv = e.meter(), lt = e.latencyMs();
    m.innerHTML = `Вход: ${fmt(lv.inp[0])} / пик ${fmt(lv.inp[1])} дБ<br>Выход: ${fmt(lv.out[0])} / пик ${fmt(lv.out[1])} дБ<br>` +
      `Ровная громкость: выравнивание ${fmt(lv.gr.lev)} дБ, лимитер ${fmt(lv.gr.lim)} дБ`;
    const src = e.kind === 'page' ? 'перехвачен источник плеера' : (e.bridge ? 'свой источник + мост к странице' : 'создан наш источник');
    const err = e.chainErr ? `<span class="err">обход: ${e.chainErr}</span><br>` : '';
    const mode = e.chain ? (e.chain.mode === 'worklet' ? 'AudioWorklet' : `запасной режим (компрессоры): ${e.chain.fallbackReason}`) : 'цепочка собирается';
    s.innerHTML = `${err}${src}<br>AudioContext: ${e.ctx.state} · ${mode}<br>Задержка вывода ${lt.out.toFixed(0)} мс, от нас +${lt.ours} мс`;
  }

  let noteSound = null;              // журнал Плеера (ставит сборка)
  function onAnyChange() {
    save();
    if (noteSound) noteSound();
    syncUi();
    for (const e of engines.values()) e.refresh();
    resumeOwn();      // включили «Ночь» и подобное: теперь звук нужен
  }

  function openPop(v) {
    ui.pop.classList.toggle('open', v);
    if (v) syncUi();
  }
