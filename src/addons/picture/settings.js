//! настройки «Картинки»: значения по умолчанию, перенос старых, сохранение
  // ======================================================================
  // Настройки
  // ======================================================================
  const DEFAULTS = {
    on: true, auto: true, detail: 20, sharp: 20, shadows: 20, grain: 20, split: false,
    vibrance: 20,                        // живые цвета; у этого и следующих 0 = выключено
    dehaze: 0,                           // дымка (dark channel prior)
    volume: 20,                          // «Объём»: крупная яркость (середина между объектами)
    more: false,                         // открыта ли вторая колонка «Ещё»
    scaler: 2,                           // 0 = билинейное (как в браузере), 2 = Lanczos-2, 4 = RAVU (приведение обработанного кадра к размеру экрана)
    bgamma: 5, bcontrast: 5, bsat: 5,    // яркость (гамма) / контраст / насыщенность, -100..100, 0 = без изменений
    degrain: false, degrainK: 100, degrainDust: false,       // чистка плёночного зерна (не путать с grain: тот зерно добавляет); сила 0..100 = смесь с исходным
    autoEase: true,                      // авто-облегчение: при просадках по шагам отключает тяжёлое (увеличение проще, без дымки и так далее)
    // HDR: блики и источники света выше диффузного белого (белая точка = 1.0, кожа/стены/небо/субтитры не меняются)
    hdr: false,                          // выключено по умолчанию: холст остаётся в обычном формате
    hdrStr: 60,                          // «Блики» 0..100: искры, лампы, вспышки (60% ≈ почти до потолка; 0 и «Огонь» 0 = как без HDR)
    hdrFire: 70,                         // «Огонь» 0..100: крупное яркое тёплое (огненные шары, взрывы, крупные вспышки)
    hdrGlow: 20,                         // «Свечение» 0..100: лёгкое свечение вокруг сильных источников (в HDR-значениях)
    hdrCeil: 30,                         // «Потолок ×» в десятых: 15..40 = ×1.5..×4.0 от диффузного белого (в линейном свете)
    hdrV: 4,                             // версия настроек HDR (при смене сбрасывает сохранённые потолок и свечение на новые значения по умолчанию)
    hdrZone: true,                       // не трогать нижнюю часть кадра (вшитые субтитры)
    hdrSplit: true,                      // шторка при HDR: слева тот же кадр без HDR (а не исходное видео)
    hdrMask: false,                      // показать маску (для настройки)
    hdrOpen: false,                      // раскрыт ли раздел «HDR»
    hdrRing: false,                      // пока HDR работает, держать кольцевой буфер последних ~2 с для пометок ⌥B («тут лажа»)
    hdrIdle: true,                       // HDR по требованию: нет бликов/огня/вспышки дольше HDR_IDLE_MS -> обычный холст (или само видео, если всё остальное по нулям)
    hdrCs: true,                         // противотень (Корнсвит): окружение огня и бликов чуть темнее, источник кажется ярче без лишних нитов
    hdrSnd: true,                        // звук подтверждает вспышку (нужен «Kinopub: звук» 0.3+): удар в басу поднимает потолок и свечение канала «Вспышка»; без удара всё как раньше
    hdrPre: false,                       // предвспышка: перед ударом (виден в звуке заранее только при плавности) кадр на мгновение чуть темнее
    // «Эксперименты» (поверх HDR; всё выключено, выключенное не стоит ничего)
    xOpen: false,
    xBloom: false, xBloomV: 50,          // широкий мягкий ореол взрыва (по маскам огня и вспышки)
    xStreak: false, xStreakV: 50, xStreakL: 50,   // анаморфные горизонтальные полосы от точечных источников
    xAfter: false, xAfterL: 40,          // послесвечение искр (след)
    xHeat: false, xHeatV: 50,            // жар ядра пламени и локальный контраст по маске огня
    xDirt: false, xDirtV: 50,            // грязная линза: проступает при ярком взрыве
    xRays: false, xRaysV: 50, xRaysL: 60,         // лучи света (god rays) от самых сильных источников
    hdrForce: false,                     // служебное: считать экран HDR-способным, даже если браузер говорит нет
    // Плавность (интерполяция кадров): отдельная кнопка рядом с ✦
    frc: 0, frcLast: 2,                  // 0 = выкл (ровно прежний путь), 2 = «Обычная», 6 = «С нейросетью»; последний включённый уровень (для ⌥M)
    frcFps: 0,                           // целевая частота: 0 = авто (частота экрана), иначе 60 / 30
    frcClean: 40,                        // «Плавность ↔ Чистота» 0..100: 0 = как в 0.11.1, выше = сомнительные места показывают ближайший настоящий кадр
    frcAdj: 0,                           // подстройка задержки звука, мс
    aWhen: 1, amode: 1, asize: 0,        // «Аниме» (Anime4K по всему кадру): 0 выкл, 1 само на аниме, 2 всегда; режим 1 = A, 2 = B; размер 0 = Авто, 1..5 = S M L VL UL
    real4k: [],                          // настоящий ли 4K, по фильмам: [[ключ, код ответа], …], новые в конце
    aPick: [],                           // выключатель «Аниме» решает за один фильм или сериал: [[ключ, 0 | 1], …], новые в конце
    aSeen: [],                           // «Само на аниме»: что узнано по кадрам, того же вида
    pilot: 0, pilotK: 100,               // 0 = вручную, 1 = «Авто» (look/); его сила 0..150 %
    // «Экстра» (поверх ручных настроек или «Авто»; на нулях картинка не меняется)
    eOn: true, eWin: 0,                  // выключатель раздела; eWin («Окно») спрятан и не действует
    ePlans: 0, eEye: 0,                  // «Глубина» (по своей карте, depth/), «Глаз»
    eHdr: 0, eDense: 0, eApart: 0, eTone: 0,   // HDR из кадра, плотность, цвет врозь, тонирование
    eGrab: 0, eGrabC: null,              // «Забрать цвет»: сила и запомненные числа кадра
    eGrabHas: false,                     // запомнен ли цвет: по этому странице настроек показывать строку силы
    eStyle: 0, eStyleK: 70,              // стиль (0 = нет) и его сила
    eSaved: null, eOpen: false,          // что было до готового набора («Вернуть моё»); раскрыты ли «Свои ручки»
    // выключатели кнопок в плеере (что в какой группе: groups.js); «Картинка» ✦ есть всегда
    gHdr: false, gHfx: false, gSmooth: false, gAnime: true, gExtra: false,
    gV: 2,                               // версия сохранённого: 1 = раскладка по группам (перенос с 1.3.x), 2 = у «Аниме» отдельно «когда» и «режим»
    nums: false,                         // числа в панелях (время GPU, размеры, доли кадра)
  };
  const DETAIL_SIGMA = 6;              // размер деталей «Чёткости»: σ guided filter в пикселях кадра 1/4 (×4 = в пикселях видео)
  const GUIDED_EPS = 0.006;            // чем меньше, тем строже держит контуры (меньше ореолов)
  const MAX_OUT_W = 3840;
  const STATS_EVERY = 3;               // анализ сцены раз в N кадров
  const DH_SLEEP = 0.01;               // множитель дымки ниже этого: её проходы спят
  const HDR_IDLE_MS = 4000;              // HDR по требованию: столько мс без источников (усиление ≤ HDR_IDLE_G, нет огня и вспышки) -> HDR-вывод отдыхает
  const HDR_IDLE_G = 1.02;
  // 0.14.0: противотень и звук ↔ вспышка
  const CS_K = 0.07;                    // противотень: на сколько темнеет окружение сильного источника (доля линейного света)
  const CS_TAU = 250;                   // противотень: сглаживание поля во времени, мс
  const SND_BOOST = 0.4;                // удар в звуке: потолок вспышки × (1 + 0,4)
  const SND_GLOW = 1.0;                 // и свечение × (1 + 1)
  const SND_TAU = 400;                  // спад подъёма после удара, мс
  const SND_ATT = 0;                    // вспышка без удара в звуке (±300 мс) слабее на эту долю. 0: замер 0.14.0 — канал «Вспышка» совпадает с ударом в звуке лишь в ~7% кадров, отсев гасил бы почти все вспышки (а взрывы и так просили ярче)
  const SND_HOLD = 300;
  const PRE_K = 0.05;                   // предвспышка: окружение темнеет на 5% к моменту удара              // усиление, ниже которого блок считается «не поднятым» (разница с обычным холстом меньше 2% яркости)
  const HIST_BINS = 256;
  const SNAP_EVERY = 3;                // кольцевой буфер пометок: каждый N-й новый кадр (не раньше SNAP_MIN_DT секунд видео от прошлого)
  const SNAP_MIN_DT = 0.07;
  const SNAP_SHORT = 120;              // короткая сторона кадра в буфере, пикселей
  const SNAP_BIG_W = 640;              // ширина кадра, который снимается в момент пометки
  const RING_MS = 2000;                // сколько последних миллисекунд держит буфер
  const SNAP_POOL = 3;                 // буферов чтения с GPU (если все заняты, кадр пропускается)
  const MARKS_DB = 'vx-marks';
  const VERSION = '0.11.2';
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt+';

  // чего в сохранённом больше не бывает (убранные нейросети, опыты «Плавности», виды «Авто») стирается, убранные качества и частота переходят в оставшиеся.
  // Правит o на месте, говорит, изменилось ли что-то
  function plainSaved(o) {
    const gone = Object.keys(o).filter((k) => /^(sr|still|nn)|^(rfDs|tlPred|tlPct|tlMode|tlF32|frcVec|frcChaos|frcHalf|frcDbg|gSmoothX|zn|znStr|znDbg|zb|zbStr|gNets|pilotLook|pilotOff|pilotOpen)$/.test(k));
    gone.forEach((k) => delete o[k]);
    let changed = gone.length > 0;
    const to = (k, v) => { o[k] = v; changed = true; };
    for (const k of ['frc', 'frcLast']) { if (o[k] === 1 || o[k] === 3) to(k, 2); else if (o[k] === 4 || o[k] === 5) to(k, 6); }
    if (o.frcFps === 48) to('frcFps', 0);
    // 24 стиля «Экстра» стали пятью (25–29): выбранный и тот, что лежит под «Вернуть моё»
    const style = (id) => ({ 1: 25, 12: 25, 19: 25, 22: 25, 5: 26, 9: 26, 13: 26, 15: 26, 18: 26, 2: 27, 10: 27, 11: 27, 16: 27, 17: 27, 7: 28, 8: 29, 23: 29, 24: 29, 3: 0, 4: 0, 6: 0, 14: 0, 20: 0, 21: 0 })[id];
    if (style(o.eStyle) !== undefined) to('eStyle', style(o.eStyle));
    if (o.eSaved && style(o.eSaved.eStyle) !== undefined) to('eSaved', { ...o.eSaved, eStyle: style(o.eSaved.eStyle) });
    return changed;
  }
  const saved = { ...GM_getValue('settings3', {}) };
  const cleaned = plainSaved(saved);
  if ((saved.hdrV | 0) < 3) { delete saved.hdrCeil; delete saved.hdrGlow; }   // 0.8.2: потолок ×3 (раньше ×2,5 застревал в сохранённых настройках), свечение 20
  if (saved.hdrV !== undefined && (saved.hdrV | 0) < 4) delete saved.hdrRing;   // пометки писались у всех по умолчанию: один раз выключаем
  // перенос с 1.3.x: кнопки появляются по тому, что человек менял, картинка на экране не меняется
  let hiddenNow = [];                              // что было включено и после обновления спрятано: об этом один раз говорим
  function migrate(o) {                            // o = { ...DEFAULTS, ...saved }
    if (saved.gV) return o;
    if (!Object.keys(saved).length) return o;
    // без hdrV в хранилище только то, что записала страница настроек (скрипт всегда пишет всё сразу): набор неполный
    const full = saved.hdrV !== undefined;
    if (!(saved.volume > 0)) o.volume = full || saved.fine > 0 ? 0 : DEFAULTS.volume;
    if (full && !('scaler' in saved) && !Object.keys(saved).some((k) => /^g[A-Z]/.test(k))) o.scaler = 0;   // раньше по умолчанию было 0
    const flag = (k, v) => { if (!(k in saved)) o[k] = v; };
    flag('gHdr', !!saved.hdr);
    if (saved.frc > 0 && !o.gSmooth) hiddenNow.push('Плавность');
    if (saved.hdr && !o.gHfx && ['xBloom', 'xStreak', 'xAfter', 'xHeat', 'xDirt', 'xRays', 'hdrPre'].some((k) => saved[k])) hiddenNow.push('Эффекты HDR');
    return o;
  }
  // Выключатели с силой стали одним бегунком (0 = выключено), «Тонкой настройки» и «Среднего» увеличения больше нет
  const GONE = ['vibr', 'ml', 'tone', 'dehazeOn', 'gFine', 'deband', 'radius', 'chroma', 'chromaK', 'fineOn', 'fine', 'sharpMode', 'snap', 'pf', 'bypass', 'scalerK', 'baseOpen'];
  function merged(o) {
    if (o.vibr === false) o.vibrance = 0;
    if (o.ml === false) o.volume = 0;
    if (o.tone === false) o.bgamma = o.bcontrast = o.bsat = 0;
    if (o.dehazeOn === false) o.dehaze = 0; else if (o.dehazeOn) o.dehaze ??= 50;
    if (o.scaler === 1) o.scaler = 2;
    if (o.eGrabC) o.eGrabHas = true;
    for (const k of GONE) delete o[k];
    return o;
  }
  // До 1.5.4 умолчания были другими. Кто уже пользовался «Картинкой» (она пишет настройки вместе с hdrV), нового не получает:
  // чего нет в его сохранённом, берётся по-прежнему
  const BEFORE = { detail: 30, sharp: 30, shadows: 30, grain: 10, vibrance: 25, ml: false, volume: 50, tone: false, bgamma: 0, bcontrast: 0, bsat: 0 };
  const used = saved.hdrV !== undefined, old = saved.gV !== DEFAULTS.gV;
  const stale = GONE.some((k) => k in saved);
  if (old) { if (saved.amode) saved.aWhen = 2; else delete saved.amode; }   // раньше amode 0 = выкл и было записано у всех
  const RAW = migrate({ ...DEFAULTS, ...merged({ ...(used ? BEFORE : null), ...saved }), hdrV: DEFAULTS.hdrV, gV: DEFAULTS.gV });   // сохранённое
  const S = {};                                    // действующее: заполняет apply() из groups.js
  if (old || cleaned || stale) GM_setValue('settings3', RAW);    // перенос записываем сразу: повторный запуск ничего не меняет
  let saveTimer = null;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => GM_setValue('settings3', RAW), 300); };
