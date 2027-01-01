//! настройки плеера: его имена и значения <-> прежние ключи GM и пункты страницы настроек, чтобы ни у кого ничего не потерялось
  // имя в плеере -> прежний ключ GM; значения те же
  const GM_KEYS = {
    'away.pause': 'awayPause', 'buffer.ahead': 'ahead', 'buffer.parallel': 'aheadBy', 'buffer.netWarn': 'netWarn',
    'cover.pattern': 'coverPat', 'cover.theme': 'coverTheme', 'cover.lastFrame': 'coverLast', 'cover.loadingDetails': 'loadInfo',
    'input.wheel': 'wheel', 'media-session.keys': 'mediaKeys', 'play.pausehide': 'pausehide', 'shell.wake': 'wake', 'shell.peekReturn': 'peekReturn', 'speed.rate': 'rate',
    'original.button': 'origBtn', 'original.seconds': 'origSec', 'original.back': 'origBack', 'original.top': 'origTop', 'original.own': 'origRu',
    'original.size': 'origSubs', 'original.louder': 'origVoiceOn', 'original.loudness': 'origVoice',
    'quality.net.hls': 'net:hls', 'quality.net.shaka': 'net:shaka',
    'skip.on': 'skip', 'skip.intro': 'skipIntro', 'skip.recap': 'skipRecap', 'skip.credits': 'skipCredits',
    'stats.show': 'fps', 'stats.pin': 'fpsPin', 'stats.folded': 'fpsFold',
    'subtitles.size': 'subSize', 'subtitles.color': 'subColor', 'subtitles.back': 'subBack', 'subtitles.pos': 'subPos', 'subtitles.shifts': 'subShift',
    'audio-menu.shifts': 'audioShift', 'audio-menu.used': 'voiceUsed', 'subtitles.used': 'subUsed', 'timeline.bar': 'bar', 'timeline.frames': 'barFrames', 'timeline.timeLeft': 'timeLeft', 'timeline.hideTime': 'hideTime', 'wordmark.show': 'wordmark',
    'voice.films': 'voice', 'voice.amount': 'voiceAmount', 'volume.level': 'vol', 'volume.muted': 'muted',
  };
  // там, где значение записано иначе: [прочитать, записать]
  const CONVERT = {
    'skip.wait': ['skipWait', Number, String],
    'quality.choice': ['q', String, (v) => (v === 'auto' ? v : Number(v))],
    'cover.style': ['cover', (v) => (v === 'blur' ? 'poster' : 'pattern'), (v) => (v === 'poster' ? 'blur' : 'dark')],
  };
  // «Кадр» хранит всё одним объектом settings, имена полей прежние
  const FRAME_FIELDS = ['zoom', 'mode', 'maxCrop', 'extra', 'ambi', 'cont', 'soft', 'adapt', 'bright', 'blur', 'fall', 'spill', 'spillK', 'motion', 'seam', 'seamW'];
  // site: чей сайт (у каждого свой выбор «что готовить по наведению»); buttons: имена кнопок, которые можно спрятать
  function hostStorage(site, buttons) {
    const entries = new Map();
    const same = (v) => v;
    const gmEntry = (key, read = same, write = same) => ({
      get: () => { const v = GM_getValue(key); return v === undefined ? undefined : read(v); },
      set: (v) => GM_setValue(key, write(v)),
      watch: (f) => GM_addValueChangeListener(key, f),
    });
    // настройки без родного ключа: значение живёт только в самих настройках скрипта
    const pageEntry = (item, read = same, write = same) => ({ get: () => read(R.val(item)), set: (v) => R.set(item, write(v)), watch: (f) => R.on(item, f) });

    for (const key in GM_KEYS) entries.set(key, gmEntry(GM_KEYS[key]));
    for (const key in CONVERT) entries.set(key, gmEntry(...CONVERT[key]));
    // прежние true / false = качать начало / ничего
    entries.set('core.prewarm', gmEntry('hoverPrewarm:' + site, (v) => (v === true ? 'full' : v === false ? 'off' : v)));

    // тема по умолчанию у плеера пустая: «Сбросить» в его окне возвращает золотую
    entries.set('core.theme', gmEntry('theme', (v) => (v === 'gold' ? '' : v), (v) => v || 'gold'));

    // ползунки панели кадра меняются часто: объект пишется, когда перестали тянуть
    let pending = null, timer = 0;
    const frame = () => pending || GM_getValue('settings') || {};
    const flush = () => { clearTimeout(timer); if (pending) GM_setValue('settings', pending); pending = null; };
    window.addEventListener('pagehide', flush);
    for (const name of FRAME_FIELDS) entries.set('frame.' + name, {
      get: () => frame()[name],
      set: (v) => { pending = Object.assign({}, frame(), { [name]: v }); clearTimeout(timer); timer = setTimeout(flush, 300); },
      watch: (f) => GM_addValueChangeListener('settings', f),
    });

    for (const name of buttons) entries.set('shell.btn.' + name, pageEntry('btn.' + name));
    entries.set('frame.row', pageEntry('btn.kf'));
    // «Сведения о видео» и журнал просадок здесь живут в настройках и меню скрипта
    entries.set('stats.row', { get: () => false, watch: () => () => {} });
    // спрятанное из панели кадра записано как «kf.имя»; строка состояния называлась stat
    entries.set('frame.hide', pageEntry('hide',
      (list) => (list || []).filter((k) => k.startsWith('kf.')).map((k) => (k === 'kf.stat' ? 'status' : k.slice(3))),
      (rows) => [...(R.val('hide') || []).filter((k) => !k.startsWith('kf.')), ...rows.map((k) => 'kf.' + (k === 'status' ? 'stat' : k))]));
    entries.set('episodes.autonext', pageEntry('autonext'));

    const seen = {};   // что плеер уже знает: повтор того же значения не сообщается
    const now = (key) => { const v = entries.get(key).get(); seen[key] = JSON.stringify(v); return v; };
    return {
      read() {
        const all = {};
        for (const key of entries.keys()) { const v = now(key); if (v !== undefined) all[key] = v; }
        return all;
      },
      write(key, value) {
        const e = entries.get(key);
        if (!e || !e.set) return;
        seen[key] = JSON.stringify(value);
        e.set(value);
      },
      subscribe(onChange) {
        let live = true;
        for (const [key, e] of entries) e.watch(() => { const was = seen[key], v = now(key); if (live && seen[key] !== was) onChange(key, v); });
        return () => { live = false; };
      },
    };
  }
