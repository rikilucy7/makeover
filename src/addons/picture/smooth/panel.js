//! плавность: настройки и панель
  // ======================================================================
  // Плавность: кнопка и панель (отдельные от ✦)
  // ======================================================================
  function frcSet(k, val) {
    if (k === 'frc' && S[k] !== val) easeNote('плавность: ' + (FRC_NAMES[val] || val));
    put(k, val);
    if (k === 'frc') {
      if (val > 0) put('frcLast', val);
      if (st && st.frc) { frcFresh(st.frc); st.frc.have = false; st.frc.msFlow = 0; st.frc.msDraw = 0; if (!val) frcOff(st); }
    }
    if (k === 'frcFps' && st && st.frc) st.frc.have = false;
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
    const flow = fr.netOn ? '' : `поток ${fr.msFlow.toFixed(2)} мс на кадр видео, `;
    lines.push(`GPU: ${flow}показ ${fr.msDraw.toFixed(2)} мс на кадр экрана ≈ ${((fr.msFlow * fr.srcFps + fr.msDraw * fr.outFps) / 10).toFixed(1)}% GPU`);
    if (lvl === 6) lines.push(...netStatLines(fr));
    lines.push(`пропуски кадров экрана: ${fr.miss.length} за 5 с, ${fr.skipped} всего · задержка видео ${lagPub} мс`);
    if (lvl < S.frc) lines.push('облегчено до «' + FRC_NAMES[lvl] + '»');
    const f = fr.netOn ? null : fr.stat;      // «чистота» и разбор пары есть только у классики
    if (f && fr.have) lines.push(`пара: ${f[0] > 0.5 ? 'СКЛЕЙКА (повтор)' : 'связна'} · остаток ${(f[3] * 100).toFixed(1)}% против ${(f[4] * 100).toFixed(1)}% без потока · слабых ячеек ${(f[6] * 100).toFixed(0)}% · разброс ${(f[5] * 100).toFixed(1)}%`);
    if (f && fr.have) lines.push(`чистота ${S.frcClean}%: замаскировано ≈ ${(f[12] * 100).toFixed(0)}% по потоку (без учёта цвета) · хаос ${(f[10] * 100).toFixed(0)}%${f[11] > 0.02 ? ', повтор кадра ' + (f[11] * 100).toFixed(0) + '%' : ''}`);
    if (fr.pressure && fr.pressure !== 'nominal') lines.push('давление на процессор: ' + fr.pressure);
    return lines;
  }

  // выбрано качество с нейросетью (сейчас или при следующем включении)
  const frcNeedsNet = () => (S.frc || S.frcLast) === 6;
  const FRC_PICK = [2, 6];
  // строки без чисел (числа — по настройке «Показывать числа в панелях»)
  function frcShortLines() {
    const lines = stateLines();
    if (!st || !S.on || frcErr()) return frcStatLines();
    const out = lines || [];
    if (S.frc <= 0) return out;
    if (!frcPlan(st)) out.push(frcEff(st) <= 0 ? 'Компьютер не успевает, плавность временно выключена' : 'Видео и так идёт с частотой экрана');
    else if (S.frc === 6 && MD.rife.state !== 'ready') out.push('Нейросеть не скачана, кадры достраиваются без неё');
    else if (frcEff(st) < S.frc) out.push('Компьютер не успевает: качество временно ниже');
    return out;
  }

  PANELS.smooth = {
    btn: 'a-vxf', index: 12.4, title: 'Плавность', key: 'M', see: 'smooth',
    icon: rkIcon('smooth'),
    reset: ['frcFps', 'frcClean', 'frcAdj'],
    lit: () => S.on && S.frc > 0 && !frcErr(),
    toggle: toggleSmooth,
    err: () => !!frcErr(),
    build: () => `<div class="vx-head"${tip('frc')}><span>Плавность</span><label class="vx-switch"><input type="checkbox" data-frcon><i></i></label></div>
      <div class="vx-body">
        <div class="vx-row" ${seeAttr('frc')}${tip('frc')}><div class="vx-lab"><span>Качество</span></div><div class="vx-seg" data-frcq>${FRC_PICK.map((v) => `<button type="button" data-v="${v}">${FRC_NAMES[v]}</button>`).join('')}</div></div>
        <div data-frcmd>${mdRow('rife', 'frc')}</div>
        ${slider('frcClean', 'Чистота вместо плавности', { step: 5 })}
        ${seg('frcFps', 'Частота', [[0, 'Как у экрана'], [60, '60'], [30, '30']])}
        ${slider('frcAdj', 'Сдвиг звука, мс', { min: -60, max: 60 })}
      </div>
      ${footHtml()}`,
    bind(pop) {
      mdBind(pop);
      pop.querySelector('[data-frcon]').addEventListener('change', (e) => frcSet('frc', e.target.checked ? (S.frcLast || 2) : 0));
      pop.querySelectorAll('[data-frcq] button').forEach((b) => b.addEventListener('click', () => frcSet('frc', +b.dataset.v)));
    },
    sync(pop) {
      mdSync(pop);
      pop.querySelector('[data-frcon]').checked = S.frc > 0;
      pop.querySelector('[data-frcmd]').hidden = !frcNeedsNet();
      pop.querySelector('input[data-k="frcClean"]')?.closest('.vx-s').toggleAttribute('hidden', frcNeedsNet());      // нужна только «Обычной»
      const level = S.frc > 0 ? S.frc : (S.frcLast || 2);
      pop.querySelectorAll('[data-frcq] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === level));
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
    },
    tick(pop) { setStat(pop, S.nums ? frcStatLines() : frcShortLines(), !!frcErr()); },
  };
