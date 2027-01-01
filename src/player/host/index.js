//! сторона хоста: всё, чего Плеер сам не знает, в одном месте. Работает в мире страницы (R и GM_* приходят от моста, src/shared/bridge.js).
//! Адаптер сайта (src/player/adapters/) = { id, enabledKey, prewarm, matches(location), start(host) }:
//!   host.claim                                  страница занята плеером (claimPage): session, release()
//!   host.prepare()                              разобрать код плеера заранее, в свободную минуту
//!   host.create(container, { host, ... })       плеер с настройками, темой, языком и данными этого скрипта; остальное = PlayerOptions
//!   start() вернул false: страницу отпускаем, родной плеер остаётся
//! Сборщик вставляет из src/vendor/player/: claimPage (маленький, нужен сразу) и loadPlayer() (весь Плеер, выполняется при первом
//! вызове: страницы без фильма его не разбирают).
  /*@include storage.js*/

  // Запросы плеера идут из мира страницы обычным fetch: GM_xmlhttpRequest ему не нужен и через мост не отдаётся.
  // Метки пропуска и сеть очистки голоса лежат в открытом репозитории; адреса и суммы подставляет сборщик.
  const SKIP_DATA = '__SKIPDATA__', VOICE_FILES = '__VOICEFILES__';
  // имена кнопок старых отдельных скриптов картинки, кадра и звука: рядом с Плеером они обработали бы фильм второй раз
  const OLD_ADDONS = /^(p-)?(vx|vxf|kf|ka)$/;
  // как называть допы в панели статистики, в этом порядке
  const ADDON_NAMES = { 'player-picture': 'Картинка', 'player-sound': 'Звук' };
  const OLD_ADDON_WHY = 'Старый скрипт картинки, кадра или звука не нужен рядом с новым Плеером: выключите его в Violentmonkey';

  function createHosted(adapter, claim, container, options) {
    const P = loadPlayer();
    const journal = P.defineFeature({
      id: 'host-journal',
      setup(ctx) {
        ctx.use(P.StatsService, (stats) => { R.on('cmd:journal', () => stats.saveJournal()); R.command('journal'); });
      },
    });
    const own = {
      skip: P.skip({ marksUrl: SKIP_DATA, marksCredit: { text: 'IntroDB · SkipDB (ODbL), Wikipedia (CC BY-SA 4.0)' } }),
      voice: P.voice(VOICE_FILES),
      'media-session': P.mediaSession({ session: claim.session }),
      quality: P.quality({ serverRegion: (source) => adapter.serverRegion?.(source.url) }),
      stats: P.stats({ version: R.version }),
      settings: P.settings({ version: R.version, parts: [
        { name: 'DeepFilterNet3', url: 'https://github.com/Rikorose/DeepFilterNet', author: 'Hendrik Schröter', licence: 'MIT или Apache-2.0', use: 'приглушает голоса оригинала' },
      ] }),
    };
    // «Кадр» выключается целиком, на ходу: он не в списке, а подключается отдельно
    const frame = P.frame();
    const player = P.createPlayer(container, {
      prewarm: adapter.prewarm,
      lazy: GM_getValue('lazy', true) !== false,
      ...options,
      locale: 'ru',
      storage: hostStorage(adapter.id, R.buttons),
      features: [
        ...P.defaultFeatures.filter((f) => f.id !== 'frame').map((f) => own[f.id] || f),
        // по классу строки доп прячет свою кнопку в меню «Улучшения»
        P.bridge({
          claim, rootId: 'uniplayer', rowClass: (name) => 'up-row-' + name, speechAddon: 'player-sound', addonNames: ADDON_NAMES,
          // исключение из addButton останавливает старый скрипт до того, как он возьмётся за видео
          refuse: (name) => (OLD_ADDONS.test(name) ? OLD_ADDON_WHY : undefined),
        }),
        journal,
      ],
    });
    // плеер, вернувшийся из bfcache, держит старые настройки: мост по этой пометке перезагружает страницу
    document.documentElement.setAttribute('data-up-used', '1');
    let alive = true, removeFrame = null;
    player.on('destroy', () => { alive = false; });
    R.on('frame', (on) => {
      if (!alive) return;
      if (on && !removeFrame) removeFrame = player.use(frame);
      else if (!on && removeFrame) { removeFrame(); removeFrame = null; }
    }, true);
    return player;
  }

  function start(adapters) {
    const adapter = adapters.find((a) => a.matches(location));
    if (!adapter) return;
    // отладка: localStorage up-force = 1 включает адаптер, даже если он выключен в настройках
    let forced = false;
    try { forced = localStorage.getItem('up-force') === '1'; } catch (e) { /* хранилище закрыто */ }
    if ((!forced && GM_getValue(adapter.enabledKey, true) === false) || R.nativePage()) return;
    const claim = claimPage({
      globalName: '__uniplayer', eventPrefix: 'uniplayer',
      guardMediaSession: GM_getValue('mediaKeys', true) !== false,
      members: { bundle: 'player', version: R.version },
    });
    if (!claim) {
      const other = window.__uniplayer || {};
      console.warn('[player] страницу уже занял другой плеер (' + [other.bundle || 'Uniplayer', other.version].filter(Boolean).join(' ')
        + '), новый не запускается: выключите старый скрипт в Violentmonkey');
      return;
    }
    let taken = false;
    const host = { claim, prepare: loadPlayer, create: (container, options) => createHosted(adapter, claim, container, options) };
    try { taken = adapter.start(host) !== false; }
    finally { if (!taken) claim.release(); }
  }
