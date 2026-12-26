//! плавность: настройки и панель
  // ======================================================================
  // Плавность: кнопка и панель (отдельные от ✦)
  // ======================================================================
  function frcMountSection(sec) {
    const box = POP.smooth && POP.smooth.querySelector('.vx-secs');
    if (!box || box.querySelector('[data-sec="' + sec.id + '"]')) return;
    const el = document.createElement('div');
    el.className = 'vx-row vx-sec';
    el.dataset.sec = sec.id; el.dataset.seeBox = '';
    el.innerHTML = sec.html;
    box.appendChild(el);
    try { if (sec.bind) sec.bind(el); } catch (e) { console.error('[vx] секция панели', sec.id, e); }
    try { if (sec.sync) sec.sync(el); } catch (e) { /* ок */ }
  }

  function frcSet(k, val) {
    if (k === 'frc' && S[k] !== val) easeNote('плавность: ' + (FRC_NAMES[val] || val));
    put(k, val);
    if (k === 'frc') {
      if (val > 0) put('frcLast', val);
      if (st) resetEase(st);
      if (st && st.frc) { frcFresh(st.frc); st.frc.have = false; st.frc.msFlow = 0; st.frc.msDraw = 0; if (!val) frcOff(st); }
    }
    if ((k === 'frcFps' || k === 'frcHalf' || k === 'rfDs') && st && st.frc) st.frc.have = false;
    if (k === 'tlPct' || k === 'tlMode') { if (st && st.frc) frcFresh(st.frc); }
    save();
    frcSyncUi();
    kick();
  }

  function frcStatLines() {
    if (!S.on) return [`Улучшение картинки выключено (${MOD}E)`];
    if (frcErr()) return ['Ошибка шейдеров: ' + frcErr()];
    if (!st) return ['Ждём видео…'];
    const fr = st.frc;
    if (S.frc <= 0) return ['Выключено: GPU и память не заняты'];
    const lvl = frcEff(st);
    const lines = [];
    const fps = 1000 / st.fi;
    if (!frcPlan(st)) {
      lines.push(lvl <= 0 ? 'Облегчение дошло до «Выкл»: GPU не тянет' : `Не включается: источник ${fps.toFixed(1)} fps при экране ${fr.hz.toFixed(0)} Гц (интерполяция нужна, когда источник заметно медленнее).`);
      return lines;
    }
    lines.push(`вход ${fr.srcFps} → выход ${fr.outFps} кадров/с (экран ${fr.hz.toFixed(0)} Гц)`);
if (fr.rfOn) {
      lines.push(`RIFE: ${RF.tau.toFixed(0)} мс на положение, ${RF.K} на пару, показ ${fr.msDraw.toFixed(2)} мс · отложено на ${Math.round(RF.D)} мс · пар посчитано ${RF.jobs}, пропущено ${RF.dropped}, склеек ${RF.cuts}`);
    } else lines.push(`GPU: поток ${fr.msFlow.toFixed(2)} мс на кадр видео, показ ${fr.msDraw.toFixed(2)} мс на кадр экрана ≈ ${((fr.msFlow * fr.srcFps + fr.msDraw * fr.outFps) / 10).toFixed(1)}% GPU`);
    if (lvl === 6) lines.push(...tlStatLines(fr));
    lines.push(`пропуски кадров экрана: ${fr.miss.length} за 5 с, ${fr.skipped} всего · задержка видео ${Math.round(frcLagPub)} мс`);
    if (lvl < Math.min(S.frc, FRC_MAX)) lines.push('облегчено до «' + FRC_NAMES[lvl] + '»');
    if ((S.frc === 4 || S.frc === 5) && !fr.rfOn) lines.push('RIFE пока не готова (см. раздел ниже): считается «Тщательная»');
    const f = fr.rfOn ? null : fr.stat;
    if (f && fr.have) lines.push(`пара: ${f[0] > 0.5 ? 'СКЛЕЙКА (повтор)' : 'связна'} · остаток ${(f[3] * 100).toFixed(1)}% против ${(f[4] * 100).toFixed(1)}% без потока · слабых ячеек ${(f[6] * 100).toFixed(0)}% · разброс ${(f[5] * 100).toFixed(1)}%`);
    if (f && fr.have) lines.push(`чистота ${S.frcClean}%: замаскировано ≈ ${(f[12] * 100).toFixed(0)}% по потоку (без учёта цвета) · хаос ${(f[10] * 100).toFixed(0)}%${f[11] > 0.02 ? ', повтор кадра ' + (f[11] * 100).toFixed(0) + '%' : ''}`);
    if (fr.pressure && fr.pressure !== 'nominal') lines.push('давление на процессор: ' + fr.pressure);
    return lines;
  }

  // «Качество»: номера уровней не меняются, подписи короткие
  const FRC_PICK = [['Обычные', [[2, 'Обычная'], [3, 'Тщательная'], [1, 'Только проезды камеры']]],
    ['Нейросеть, нужен файл модели', [[6, 'Кусками'], [4, 'Быстрая'], [5, 'Подробная']]]];
  // строки без чисел (числа — по настройке «Показывать числа в панелях»)
  function frcShortLines() {
    const lines = stateLines();
    if (!st || !S.on || frcErr()) return frcStatLines();
    const out = lines || [];
    if (S.frc <= 0) return out;
    if (!frcPlan(st)) out.push(frcEff(st) <= 0 ? 'Компьютер не успевает, плавность временно выключена' : 'Видео и так идёт с частотой экрана');
    else if (frcEff(st) < Math.min(S.frc, FRC_MAX)) out.push('Компьютер не успевает: качество временно ниже');
    return out;
  }

  PANELS.smooth = {
    btn: 'a-vxf', index: 12.4, title: 'Плавность', key: 'M', see: 'smooth',
    icon: svg('<rect x="2" y="7" width="5" height="10" rx="1"/><rect x="9.5" y="7" width="5" height="10" rx="1" stroke-dasharray="2 2"/><rect x="17" y="7" width="5" height="10" rx="1"/>'),
    reset: ['frcFps', 'frcDbg', 'frcClean', 'frcVec', 'frcChaos', 'frcHalf', 'frcAdj', 'rfDs', 'tlPred', 'tlPct', 'tlMode', 'tlF32'],
    lit: () => S.on && S.frc > 0 && !frcErr(),
    err: () => !!frcErr(),
    build: () => `<div class="vx-head"${tip('frc')}><span>Плавность</span><label class="vx-switch"><input type="checkbox" data-frcon><i></i></label></div>
      <div class="vx-body">
        <div class="vx-s vx-pick" ${seeAttr('frc')}${tip('frc')}><span>Качество</span><select data-frcq>${FRC_PICK.map(([g, list]) => `<optgroup label="${g}">${list.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</optgroup>`).join('')}</select></div>
        ${mdRow('rife', 'frc')}
        ${slider('frcClean', 'Чистота вместо плавности', { step: 5 })}
        ${sect('smooth', 'Точность', `
          ${seg('frcFps', 'Частота', [[0, 'Как у экрана'], [60, '60'], [48, '48'], [30, '30']])}
          ${sw('frcVec', 'Точные векторы')}
          ${sw('frcChaos', 'Не достраивать хаотичные сцены')}
          ${sw('frcHalf', 'Подробный расчёт')}
          ${slider('frcAdj', 'Сдвиг звука, мс', { min: -60, max: 60 })}`)}
        <div data-rife style="display:none">${sect('smooth', 'Настройки RIFE', '<div class="vx-secs" data-see-box></div>')}</div>
        ${sect('smooth', 'Для проверки', seg('frcDbg', '', ['Выкл', 'Векторы', 'Доверие', 'Кандидат', 'Маска', 'Куски'].map((n, i) => [i, n])))}
      </div>
      ${footHtml()}`,
    bind(pop) {
      mdBind(pop);
      pop.querySelector('[data-frcon]').addEventListener('change', (e) => frcSet('frc', e.target.checked ? (S.frcLast || 2) : 0));
      pop.querySelector('[data-frcq]').addEventListener('change', (e) => frcSet('frc', +e.target.value));
    },
    mounted() { for (const sec of FRC_SECTIONS) frcMountSection(sec); rfRefreshModels(); },
    sync(pop) {
      mdSync(pop);
      pop.querySelector('[data-frcon]').checked = S.frc > 0;
      const rife = rfShown();
      for (const n of pop.querySelectorAll('[data-frcq] optgroup:last-child, [data-rife]')) { n.style.display = rife ? '' : 'none'; n.disabled = !rife; }
      pop.querySelector('[data-frcq]').value = S.frc > 0 ? S.frc : (S.frcLast || 2);
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
      for (const sec of FRC_SECTIONS) { const el = pop.querySelector('[data-sec="' + sec.id + '"]'); if (el && sec.sync) { try { sec.sync(el); } catch (e) { /* ок */ } } }
    },
    tick(pop) { setStat(pop, S.nums ? frcStatLines() : frcShortLines(), !!frcErr()); },
  };
