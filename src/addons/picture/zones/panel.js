//! зоны и нейросети: настройки и панель
  // ---- настройки и панель ---------------------------------------------------------------------------------------------------------------------
  function znSet(k, val) {
    put(k, val);
    if (st) {
      if (st.zn) { st.zn.have = false; st.zn.haveZ = false; st.zn.haveM = false; }
      st.znReset = true;
      if (k === 'zb' || k === 'zbStr') { if (st.zn) st.zn.haveM = false; }
      if (k === 'nnUL' || k === 'nnBig') st.eased = st.eased.filter((x) => x !== 'nnUL' && x !== 'nn');
      if (/^nn/.test(k) && val) st.eased = st.eased.filter((x) => x !== 'nn');
    }
    save();
    syncUi();
    kick();
  }

  function znStatLines() {
    const lines = [];
    if (!st) return ['Ждём видео…'];
    const z = st.zn, plan = znPlan(st);
    if (plan.anime) return S.zn || S.zb || nnWanted() ? ['Зоны и нейросети: включено «Аниме», вместе они не работают'] : ['Выключено: GPU и память не заняты'];
    if (!plan.use) return ['Выключено: GPU и память не заняты'];
    if (!z) return ['Ждём кадр…'];
    if (st.eased.includes('nn')) lines.push('облегчено: нейро-режимы выключены автоматически (GPU не тянет); вернутся сами, когда станет свободнее');
    else if (st.eased.includes('nnUL')) lines.push('облегчено: «Мощный» сменён на обычные сети');
    lines.push(`GPU модуля: ${z.msN ? z.ms.toFixed(2) + ' мс' : g_ts_none()} на кадр видео${plan.fire && !S.hdr ? ' (без карты огня; её считает отдельно, ~0,5–0,7 мс)' : ''}`);
    for (const m of plan.modes) {
      const it = z.inst[m.id];
      if (!it) { lines.push(`${m.id}: готовим сеть…`); continue; }
      lines.push(`${{ fire: 'Огонь', text: 'Текст', face: 'Лица' }[m.id]}: сеть ${m.net}, тайлов в работе ${it.nAct} из ${it.nT} (${(it.nAct / it.nT * 100).toFixed(0)}% кадра), выбрано ${it.nSel}, лимит ${it.K}`);
    }
    return lines;
  }
  const g_ts_none = () => (gpu && gpu.ts ? '…' : 'нет timestamp-query');

  PANELS.nets = {
    btn: 'a-vxn', index: 12.5, title: 'Нейросети и зоны', see: 'zones',
    icon: svg('<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.5 7.3l4 3.4M6.5 16.7l4-3.4M13.5 10.7l4-3.4M13.5 13.3l4 3.4"/>'),
    reset: ['zn', 'znStr', 'znDbg', 'nnFire', 'nnBlik', 'nnText', 'nnFace', 'nnUL', 'nnBig', 'zb', 'zbStr', 'sr', 'srPct1', 'srPct2', 'srMix', 'srAuto', 'srSharp', 'srTiles', 'srSplit'],
    lit: () => S.on && ['zn', 'zb', 'nnFire', 'nnText', 'nnFace', 'sr'].some((k) => S[k]),
    bind: (pop) => { srPanelBind(pop); stillBind(pop); },
    build: () => `${headHtml('Нейросети и зоны')}
      <div class="vx-note">Почти не видно, нагрузка заметная.</div>
      <div class="vx-body">
        ${sect('nets', 'Нейросеть чёткости ×2', srHtml(), { open: true })}
        ${sect('nets', 'Стоп-кадр', stillHtml())}
        ${sect('nets', 'Зоны', `
          ${sw('zn', 'Резкость по зонам')}${slider('znStr', 'Сила', { dep: 'zn', step: 5 })}
          ${sw('zb', 'Задний план')}${slider('zbStr', 'Сила', { dep: 'zb', step: 5 })}`)}
        ${sect('nets', 'Нейросети', `
          ${sw('nnFire', 'Нейросеть на огне')}${sw('nnBlik', 'Нейросеть на бликах', { dep: 'nnFire' })}
          ${sw('nnText', 'Нейросеть на тексте')}
          ${sw('nnFace', 'Нейросеть на лицах')}
          ${sw('nnUL', 'Мощная сеть')}
          ${sw('nnBig', 'До 30% кадра')}`)}
        ${sect('nets', 'Для проверки', seg('znDbg', '', [[0, 'Выкл'], [1, 'Зоны'], [2, 'Разница ×8']]))}
      </div>
      ${footHtml()}`,
    sync(pop) { pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on); srPanelSync(pop); stillSync(pop); },
    tick(pop) {
      srPanelPrice(pop);
      let out = (stateLines() || []).concat(srStatLines());
      if (S.nums && st && S.on) out = out.concat(znStatLines());
      else if (st && S.on && st.eased.some((x) => x === 'nn' || x === 'nnUL')) out = ['Компьютер не успевает, нейросети временно упрощены'];
      setStat(pop, out, lastError);
    },
  };
