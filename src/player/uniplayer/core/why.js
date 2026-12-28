//! почему выбрано это качество: слова и отметки для меню и панели в углу
    // Числа только из autoState() движка: те же скорость и пороги, по которым «Авто» решает.
    const mbit = (v) => (v >= 9.5e6 ? String(Math.round(v / 1e6)) : (v / 1e6).toFixed(1).replace('.', ','));
    const speedText = (st) => {
      if (st.speedFrom === 'default' || !(st.speed > 0)) return 'измеряем';
      const old = st.speedFrom === 'memory' ? ' (с прошлого раза)' : st.speedAge > 30000 ? ' (замер ' + Math.round(st.speedAge / 1000) + ' с назад)' : '';
      return mbit(st.speed) + ' Мбит/с' + old;
    };
    // отметка уровня: up = хватает, чтобы на него подняться; keep = чтобы не тратить запас
    const needMark = (st, n) => (st.speedFrom === 'default' || !(n.up > 0) ? null : st.speed >= n.up ? { cls: 'up-ok', text: 'с запасом' } : st.speed >= n.keep ? { cls: 'up-mid', text: 'впритык' } : { cls: 'up-no', text: 'не хватает' });
    const restText = () => { const s = Math.max(1, Math.round((AQ.rest - AQ.calm) / 1000)); return s < 60 ? s + ' с' : Math.ceil(s / 60) + ' мин'; };
    function whyReason(st) {
      const above = st.need.filter((n) => n.id > (st.loading || st.shown)).sort((a, b) => a.id - b.id)[0], k4 = st.need.find((n) => n.id > MAX_NOMINAL);
      if (st.next) return st.next + 'p уже скачано: на экране через ' + Math.max(1, Math.round(st.coming)) + ' с просмотра';
      const from = (n) => 'нужно от ' + mbit(n.up) + ' Мбит/с';
      return ({
        start: 'начинаю', forced: 'кусок не успевал: качество снижено', speed: above && !(st.speed >= above.up) ? 'до ' + above.id + 'p не хватает: ' + from(above) : '',
        error: 'сервер не отдаёт это качество', hold: 'скорость упала, держу за счёт запаса', down: 'скорость упала, снижаю',
        buffer: 'коплю запас перед повышением', wait: 'недавно снижал, жду перед повышением', up: 'повышаю',
        top: k4 ? 'это максимум для этого фильма' : 'это максимум: в фильме нет 4K', skip4k: '4K здесь только HDR или несовместимый',
        gpu: 'держим 1080p: видеокарта не успевает', rest: 'видеокарта не успевала: 4K попробую снова через ' + restText(), window: '4K не нужно: кадр на экране мал', early: '4K включу через несколько секунд просмотра', speed4k: k4 ? 'до 4K не хватает: ' + from(k4) : '',
        decode: '4K: устройство не тянет', check: 'проверяю 4K', shaka: 'качество выбирает плеер по скорости',
      })[st.why] || '';
    }
    // строки под пунктом «Авто»
    function whyLines(st) {
      if (!st || st.mode !== 'auto') return [];
      const out = [(st.shown ? 'На экране ' + st.shown + 'p · ' : '') + 'с сервера ' + speedText(st)];
      const n = st.need.find((x) => x.id === st.shown);
      if (n && n.keep > 0 && st.speedFrom !== 'default') {
        const k = st.speed / n.keep;
        out.push((k >= 1 ? 'Запас ×' + (k >= 9.5 ? Math.round(k) : k.toFixed(1).replace('.', ',')) : 'Не хватает') + ': ' + st.shown + 'p нужно ' + mbit(n.keep) + ' Мбит/с');
      }
      const r = whyReason(st);
      if (r) out.push(r[0].toUpperCase() + r.slice(1));
      return out;
    }

    // названия кодека и каналов по тому, что объявлено в потоке
    const codecName = (s) => {
      const m = /^(avc|hvc|hev|av01|vp09|vp9|dvh|mp4a\.40\.(?:5|29)|mp4a|ac-3|ec-3|opus|flac)/i.exec(s || '');
      if (!m) return '';
      const k = m[1].toLowerCase();
      return ({ avc: 'H.264', hvc: 'HEVC', hev: 'HEVC', av01: 'AV1', vp09: 'VP9', vp9: 'VP9', dvh: 'Dolby Vision', 'mp4a.40.5': 'HE-AAC', 'mp4a.40.29': 'HE-AAC', mp4a: 'AAC', 'ac-3': 'AC3', 'ec-3': 'E-AC3', opus: 'Opus', flac: 'FLAC' })[k] || '';
    };
    const chanName = (n) => ({ 1: '1.0', 2: '2.0', 6: '5.1', 8: '7.1' })[parseInt(n, 10)] || '';
    // Регион сервера, который назначил сайт (loc в адресе потока), а не измеренное место. Адрес читаем заново после обновления ссылки
    let region = { url: null, text: '' };
    function serverText() {
      const url = (S.adapter && S.adapter.id === 'kinopub' && api.source && api.source.url) || '';
      if (region.url === url) return region.text;
      region = { url, text: '' };
      try {
        const code = new URL(url, W.location.href).searchParams.get('loc') || '';
        if (/^[a-z]{2}$/i.test(code)) {
          const up = code.toUpperCase(), name = new W.Intl.DisplayNames('ru', { type: 'region' }).of(up);
          if (name && name !== up) region.text = 'сервер: ' + name;
        }
      } catch (e) { /* нет адреса или Intl: строки нет */ }
      return region.text;
    }
    // дорожка для панели «Звук»: что объявлено в потоке
    api.track = () => {
      const st = S.engine && S.engine.autoState && S.engine.autoState(), a = st && st.audio;
      return a ? { name: a.name || '', codec: codecName(a.codec), channels: chanName(a.channels), bitrate: a.bitrate || 0 } : null;
    };

    // Один таймер на всё, что показывает числа, и только пока это видно
    const UI = { timer: 0 };
    const uiMenu = () => !!(S.menus.qualityMenu && S.menus.qualityMenu.classList.contains('up-open'));
    function uiStop() { if (UI.timer) { clearInterval(UI.timer); UI.timer = 0; } }
    function uiTick() {
      const menu = uiMenu(), panel = fpsVisible();
      if ((!menu && !panel) || S.destroyed) return uiStop();
      if (menu) S.menus.qualityRefresh();
      if (panel) fpsPaint();
    }
    function uiWake() { if (!UI.timer && !S.destroyed) UI.timer = setInterval(uiTick, 1000); }
