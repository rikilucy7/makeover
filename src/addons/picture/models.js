//! модели, которые скачиваются по кнопке: загрузка с проверкой, удаление и строка в панели
  // ======================================================================
  // Модели
  // ----------------------------------------------------------------------
  // Скачивает часть скрипта в мире расширения (models-bridge.js, GM_xmlhttpRequest: CSP сайта на него не действует). Адреса вшиты там же,
  // страница называет только id. Файл пишется в IndexedDB сайта (ML.store) и только после проверки размера и SHA-256.
  // Сами по себе ничего не качаем. Хранилище своё у каждого сайта: общего для всех сайтов у Violentmonkey без платы на каждой странице нет
  // (значения GM передаются скрипту целиком при каждой загрузке).
  // ======================================================================
  const MODEL_BASE = 'https://raw.githubusercontent.com/rikilucy7/makeover/main/models/';
  const MODELS = {
    rife: {
      name: 'Нейросеть RIFE', why: 'Practical-RIFE, MIT', hint: 'Пока не скачана, кадры достраиваются без неё. Хранится отдельно для каждого сайта.',
      url: () => MODEL_BASE + 'rife425_wgsl_f16.bin', size: () => 11333728,
      sha: () => '14d97d863cefa5183458f303dc7e2b1e07d95290b3db0ef525a2c1b6fb6b3b5e', key: () => 'wgsl:rife425_wgsl_f16', own: (k) => k.startsWith('wgsl:'),
    },
    // та же сеть для целого кадра («Быстрая» и «Подробная»): её считает onnxruntime-web, он скачивается следом с jsdelivr (smooth/ml.js)
    rifeFull: {
      name: 'RIFE на весь кадр', why: 'Practical-RIFE, MIT. Считает onnxruntime-web, MIT', hint: 'Одна на «Быструю» и «Подробную». Следом сам скачается движок, ещё около 29 МБ. Пока их нет, работает «Тщательная».',
      url: () => MODEL_BASE + 'rife425_h.onnx', size: () => 11463293,
      sha: () => 'f868843c6adade58d293943d90653ae273b72bd1e652b783209d9cbb1e02d0e6', key: () => 'rife425_h', own: (k) => /^rife425(_h)?$/.test(k),
      then: () => ML.loadOrt(), drop: (k) => k.startsWith('ort-wasm:'),
    },
    // общая с «Ударом»: хранится там же и в том же виде (depth/engine.js), а не в хранилище остальных моделей
    depth: {
      name: 'Модель глубины', why: 'Depth Anything V2 Small, Apache-2.0, с huggingface.co. Общая с «Ударом»', hint: 'Нужна для «Глубины». Скачивается один раз для каждого сайта.',
      url: () => 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf/resolve/main/model.safetensors', size: () => 99173660,
      sha: () => '3152477ce0d8d6978d76b995120de97cb5b928701fd0f817769f59e249a16b70',
      has: async () => { const here = await DEPTH.stored(); if (here) DEPTH.has(); return here; }, save: (buf) => DEPTH.save(buf), del: () => DEPTH.del(),
    },
  };
  const MD = {};          // id → { state: unknown | none | loading | ready | error, got, err }
  for (const id in MODELS) MD[id] = { state: 'unknown', got: 0, err: '' };

  const mdMb = (n) => (n / 1048576).toFixed(1).replace('.', ',') + ' МБ';

  // что уже лежит в хранилище (один раз за страницу)
  let mdSeen = null;
  function mdCheck() {
    return mdSeen || (mdSeen = ML.store.list().catch(() => []).then(async (list) => {
      for (const id in MODELS) {
        const m = MODELS[id], here = m.has ? await m.has().catch(() => false) : list.some((x) => m.own(x.key));
        if (MD[id].state === 'unknown') MD[id].state = here ? 'ready' : 'none';
      }
      mdUi();
    }));
  }

  function mdFetch(id) {
    return new Promise((resolve, reject) => {
      let heard = false;
      const parts = [], m = MODELS[id];
      const done = (err) => {
        document.removeEventListener('riki-model', got);
        if (err) return reject(err);
        const bin = parts.map((p) => atob(p)), buf = new Uint8Array(bin.reduce((s, b) => s + b.length, 0));
        let at = 0;
        for (const b of bin) for (let i = 0; i < b.length; i++) buf[at++] = b.charCodeAt(i);
        resolve(buf.buffer);
      };
      const got = (ev) => {
        const d = JSON.parse(ev.detail);
        if (d.id !== id) return;
        if (d.ack) heard = true;
        else if (d.got !== undefined) { MD[id].got = Math.min(d.got, m.size()); mdUi(); }
        else if (d.part !== undefined) parts.push(d.part);
        else if (d.done) done();
        else {
          const host = new URL(m.url()).host;
          done(Object.assign(new Error(d.err === 'abort' ? 'отменено' : d.err === 'http' ? (d.status === 404 ? `файла на сервере пока нет (404, ${host})` : `${host} ответил ошибкой ${d.status}`)
            : d.err === 'timeout' ? `${host} не ответил вовремя` : `нет связи с ${host}`), { abort: d.err === 'abort' }));
        }
      };
      document.addEventListener('riki-model', got);
      document.dispatchEvent(new CustomEvent('riki-model-get', { detail: id }));
      if (!heard) done(new Error('загрузчик не отвечает: перезагрузите страницу'));
    });
  }

  async function mdGet(id) {
    const d = MD[id], m = MODELS[id];
    if (d.state === 'loading') return;
    Object.assign(d, { state: 'loading', got: 0, err: '' });
    mdUi();
    try {
      const buf = await mdFetch(id);
      if (buf.byteLength !== m.size()) throw new Error('пришёл не тот файл (не сошёлся размер), не сохранён');
      const sum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (x) => x.toString(16).padStart(2, '0')).join('');
      if (sum !== m.sha()) throw new Error('не сошлась контрольная сумма, файл не сохранён');
      try { await (m.save ? m.save(buf) : ML.store.put(m.key(), buf)); } catch (e) {
        throw new Error(e && e.name === 'QuotaExceededError' ? 'нет места в хранилище браузера: освободите место на диске' : 'не удалось сохранить: ' + String((e && e.message) || e).slice(0, 80));
      }
      if (m.then) {
        d.engine = true;
        mdUi();
        try { await m.then(); } catch (e) { throw new Error('движок: ' + String((e && e.message) || e).slice(0, 120)); } finally { d.engine = false; }
      }
      d.state = 'ready';
      await mdApply(id);
    } catch (e) {
      d.state = e.abort ? 'none' : 'error';
      d.err = e.abort ? '' : String((e && e.message) || e);
    }
    mdUi();
  }

  // модель появилась или пропала: то, что от неё зависит, перечитывает хранилище без перезагрузки страницы
  async function mdApply(id) {
    if (id === 'depth') DEPTH.has(); else await rfReload();
    syncUi();
    kick();
  }

  async function mdDel(id) {
    if (!confirm('Удалить «' + MODELS[id].name + '» с этого сайта?')) return;
    const { del, own, drop } = MODELS[id];
    if (del) await del();
    else for (const { key } of await ML.store.list()) if (own(key) || (drop && drop(key))) await ML.store.del(key);
    MD[id].state = 'none'; MD[id].err = '';
    await mdApply(id);
    mdUi();
  }

  const mdCancel = (id) => document.dispatchEvent(new CustomEvent('riki-model-abort', { detail: id }));

  // ---- строка модели: стоит в панели той кнопки, где модель работает -------------------------------------------------------------------------
  // k: чья это настройка (вместе с ней строка прячется в «Выбрать, что показывать здесь»); of: ползунок, который без модели неактивен
  const mdRow = (id, k, of = '') => `<div class="vx-row" data-md="${id}" data-of="${of}" ${seeAttr(k)} title="${esc(MODELS[id].why)}">
      <div class="vx-lab"><span>${MODELS[id].name}</span><b data-md-state></b></div>
      <div class="vx-note" data-md-note></div>
      <div class="vx-seg"><button type="button" data-md-get="${id}"></button><button type="button" data-md-cancel="${id}">Отменить</button></div>
      <button type="button" class="vx-reset" data-md-del="${id}">Удалить (${mdMb(MODELS[id].size())})</button></div>`;
  const mdSlider = (id, k, name) => slider(k, name) + mdRow(id, k, k);

  function mdBind(pop) {
    pop.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.mdGet) mdGet(d.mdGet);
      else if (d.mdCancel) mdCancel(d.mdCancel);
      else if (d.mdDel) mdDel(d.mdDel);
    });
  }

  const mdText = (id) => {
    const d = MD[id];
    return d.engine ? 'скачивается движок' : d.state === 'loading' ? 'скачивается ' + Math.floor((d.got / MODELS[id].size()) * 100) + '%'
      : d.state === 'ready' ? 'готова' : d.state === 'error' ? 'ошибка' : d.state === 'none' ? 'не скачана' : '…';
  };

  function mdSync(pop) {
    const rows = pop.querySelectorAll('[data-md]');
    if (!rows.length) return;
    mdCheck();
    rows.forEach((row) => {
      const id = row.dataset.md, d = MD[id], ask = d.state === 'none' || d.state === 'error';
      const get = row.querySelector('[data-md-get]'), cancel = row.querySelector('[data-md-cancel]');
      row.querySelector('[data-md-state]').textContent = mdText(id);
      row.querySelector('[data-md-note]').textContent = d.err ? 'Не скачалось: ' + d.err : ask ? MODELS[id].hint : '';
      get.hidden = !ask;
      get.textContent = d.state === 'error' ? 'Повторить' : 'Скачать, ' + mdMb(MODELS[id].size());
      cancel.hidden = d.state !== 'loading' || d.engine;
      get.parentNode.hidden = get.hidden && cancel.hidden;
      row.querySelector('[data-md-del]').hidden = d.state !== 'ready';
      if (!row.dataset.of) return;
      const input = pop.querySelector(`input[data-k="${row.dataset.of}"]`);
      input.disabled = d.state !== 'ready';
      input.parentNode.style.opacity = input.disabled ? '.45' : '';
    });
  }

  // открытая панель: обновить только строки моделей (ход загрузки приходит часто)
  function mdUi() { if (openId && POP[openId]) mdSync(POP[openId]); }
