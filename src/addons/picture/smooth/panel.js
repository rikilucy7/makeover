//! плавность: настройки и панель
  // ======================================================================
  // Плавность: кнопка и панель (отдельные от ✦)
  // ======================================================================
  function frcSet(k, val) {
    if (k === 'smooth' && S[k] !== val) easeNote('плавность: ' + (val ? 'вкл' : 'выкл'));
    put(k, val);
    if (k === 'smooth' && st && st.frc) { frcFresh(st.frc); st.frc.have = false; st.frc.msDraw = 0; }
    if (k === 'smooth' && !val) smoothStop();      // память обеих сетей и очереди не держим
    if (k === 'frcFps' && st && st.frc) st.frc.have = false;
    save();
    netWarm();
    frcSyncUi();
    kick();
  }

  // зритель сам щёлкнул выключатель (панель, «Улучшения», ⌥M): нейросети нет, значит скачиваем сразу. Настройка, пришедшая со стороны
  // (перенос старой, Панель), сама ничего не качает: в панели плавности стоит «Скачать»
  function frcSwitch(on) {
    frcSet('smooth', on);
    if (!on) return;
    mdCheck().then(() => {
      const ids = ['rife', 'rifeNext'].filter((id) => MD[id].state === 'none' || MD[id].state === 'error');
      if (!ids.length) return;
      toast('Плавность: скачивается нейросеть, ' + mdMb(ids.reduce((sum, id) => sum + MODELS[id].size(), 0)), 3000);
      ids.forEach(mdGet);
    });
  }

  function frcStatLines() {
    if (!S.on) return [`Улучшение картинки выключено (${MOD}E)`];
    if (frcErr()) return ['Ошибка шейдеров: ' + frcErr()];
    if (!st) return ['Ждём видео…'];
    const fr = st.frc;
    if (!S.smooth) return ['Выключено: GPU и память не заняты'];
    if (!frcPlan(st)) return [`Не включается: источник ${(1000 / st.fi).toFixed(1)} fps при экране ${fr.hz.toFixed(0)} Гц (интерполяция нужна, когда источник заметно медленнее).`];
    const lines = [
      `вход ${fr.srcFps} → выход ${fr.outFps} кадров/с (экран ${fr.hz.toFixed(0)} Гц)`,
      `GPU: показ ${fr.msDraw.toFixed(2)} мс на кадр экрана ≈ ${(fr.msDraw * fr.outFps / 10).toFixed(1)}% GPU`,
      ...netStatLines(fr),
      `пропуски кадров экрана: ${fr.miss.length} за 5 с, ${fr.skipped} всего · задержка видео ${lagPub} мс`,
    ];
    if (frcEased(st)) lines.push(frcEased(st));
    return lines;
  }

  // строки без чисел (числа — по настройке «Показывать числа в панелях»)
  function frcShortLines() {
    if (!st || !S.on || frcErr()) return frcStatLines();
    const out = stateLines() || [];
    if (!frcRuns(st)) return out;
    if (!frcPlan(st)) out.push('Видео и так идёт с частотой экрана');
    else if (!st.frc.netOn) out.push(netState() + (NET.status === 'none' || NET.status === 'error' ? ', плавность не работает' : ''));
    return out;
  }

  PANELS.smooth = {
    btn: 'a-vxf', index: 12.4, title: 'Плавность', key: 'M', see: 'smooth',
    icon: rkIcon('smooth'),
    reset: ['frcFps', 'frcAdj', 'frcBlur', 'frcStep'],
    lit: () => S.on && S.smooth && !frcErr(),
    toggle: toggleSmooth,
    err: () => !!frcErr(),
    build: () => `<div class="vx-head"${tip('smooth')}><span>Плавность</span><label class="vx-switch"><input type="checkbox" data-frcon><i></i></label></div>
      <div class="vx-body">
        ${mdRow('rife', 'smooth')}
        ${mdRow('rifeNext', 'smooth')}
        ${sw('frcBlur', 'Смаз на быстрых руках')}
        <div data-frcuse>${sw('frcStep', 'Отладка плавности')}</div>
        ${seg('frcFps', 'Частота', [[0, 'Как у экрана'], [60, '60'], [30, '30']])}
        ${slider('frcAdj', 'Сдвиг звука, мс', { min: -60, max: 60 })}
      </div>
      ${footHtml()}`,
    bind(pop) {
      mdBind(pop);
      pop.querySelector('[data-frcon]').addEventListener('change', (e) => frcSwitch(e.target.checked));
    },
    sync(pop) {
      mdSync(pop);
      pop.querySelector('[data-frcon]').checked = S.smooth;
      pop.querySelector('[data-frcuse]').hidden = !S.smooth;
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
    },
    tick(pop) { setStat(pop, S.nums ? frcStatLines() : frcShortLines(), !!frcErr()); },
  };
