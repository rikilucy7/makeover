//! сеть чёткости: раздел в панели «Нейросети и зоны»
  // ---- сеть чёткости: панель --------------------------------------------------------------------------------------------------------------
  // пресет = сеть + доля; после ручной правки получается «Своё»
  const SR_PRESETS = [['Чуть', 1, 12], ['Сильнее', 1, 50], ['Мощно', 2, 12], ['Максимум', 2, 100]];
  const srPresetNow = () => SR_PRESETS.findIndex(([, net, pct]) => S.sr === net && S[SR_NETS[net].pct] === pct);
  const srLabel = (p) => (p <= 0 ? 'нигде' : p >= 100 ? 'весь кадр' : p <= 15 ? 'главное в фокусе' : p <= 55 ? 'весь фокус' : 'почти весь кадр');
  const srPctText = (p) => (p > 0 && p < 10 ? p.toFixed(1).replace('.', ',') : String(Math.round(p))) + '%';
  // ползунок неравномерный: в начале шкалы можно выбрать один-два куска
  const srPosToPct = (x) => (x >= 100 ? 100 : x <= 0 ? 0 : x < 32 ? Math.max(0.1, Math.round(x * x / 10) / 10) : Math.round(x * x / 100));
  const srPctToPos = (p) => Math.round(Math.sqrt(p * 100));

  // атлас (крупное видео, «размытые места»): сколько кусков реально считается
  function srPanelCap(pop) {
    const el = pop.querySelector('[data-sr-cap]'), r = st && st.sr;
    el.hidden = !(r && r.room && SR_NETS[S.sr]);
    if (el.hidden) return;
    const all = r ? r.N : 0, asked = Math.max(1, Math.round(all * srPctSet() / 100));
    el.textContent = r && r.cap && asked > r.cap
      ? `Потолок: ${r.cap} из ${asked} выбранных кусков, больше за кадр не успеть. Остальное без сети.`
      : 'Кусков не больше, чем успевает за кадр, самое большее ' + SR_CAPS[S.sr] + '.';
  }

  const srHtml = () => `
    ${seg('sr', 'Сеть', [[0, 'Выкл'], ...Object.entries(SR_NETS).map(([k, n]) => [+k, n.name])])}
    <div class="vx-note" ${seeAttr('sr')}>Обе сети уже встроены (LiveActionSR). «Большая» чуть точнее и втрое тяжелее.</div>
    <div class="vx-note" data-sr-cap hidden></div>
    <div data-sr-same>${seg('srWhere', 'Куда', [[0, 'Фокус'], [1, 'Размытые места']])}</div>
    <div data-sr-blur><div class="vx-note">Опыт: сеть берёт слегка размытые контуры. На резком кадре пользы нет, эффект слабый.</div>
      ${seg('srBlur', 'Насколько размыто', [[2, 'Слабо'], [4, 'Сильно']])}</div>
    <div class="vx-row" data-sr-x2><div class="vx-lab"><span>Быстрый выбор</span><b data-sr-own></b></div>
      <div class="vx-seg">${SR_PRESETS.map(([n], i) => `<button type="button" data-sr-preset="${i}">${n}</button>`).join('')}</div></div>
    <div class="vx-s" data-sr-on${tip('srPct1')}><span>Сколько кадра</span><input type="range" min="0" max="100" step="1" data-sr-pos><b data-sr-pct></b></div>
    <div class="vx-note" data-sr-on data-sr-price></div>
    <div data-sr-on>
      ${slider('srMix', 'Сила', { step: 5 })}
      ${slider('srSharp', 'Резкость рядом', { step: 5 })}
      ${sw('srAuto', '«Авто»: держать долю')}
      ${sw('srTiles', 'Показать куски')}
      ${sw('srSplit', 'До / после')}
      <div class="vx-seg"><button type="button" data-sr-cmp>Сравнить: с сетью / без (${MOD}Q)</button></div>
    </div>`;

  function srPanelBind(pop) {
    pop.querySelectorAll('[data-sr-preset]').forEach((b) => b.addEventListener('click', () => {
      const [, net, pct] = SR_PRESETS[+b.dataset.srPreset];
      put(SR_NETS[net].pct, pct);
      set('sr', net);
    }));
    pop.querySelector('[data-sr-cmp]').addEventListener('click', () => srCompare());
    pop.querySelector('[data-sr-pos]').addEventListener('input', (e) => { if (SR_NETS[S.sr]) set(srPctKey(), srPosToPct(+e.target.value)); });
  }

  function srPanelSync(pop) {
    const on = !!SR_NETS[S.sr];
    pop.querySelectorAll('[data-sr-on]').forEach((el) => { el.hidden = !on; });
    const m = srMode(st);
    pop.querySelectorAll('[data-sr-same]').forEach((el) => { el.hidden = !on || !m.same; });
    pop.querySelectorAll('[data-sr-blur]').forEach((el) => { el.hidden = !on || !m.blur; });
    pop.querySelectorAll('[data-sr-x2]').forEach((el) => { el.hidden = !on || m.big || m.blur; });
    const head = pop.querySelector('[data-sr-pos]').closest('details')?.querySelector('summary');
    if (head) head.textContent = m.same ? 'Нейросеть чёткости' : 'Нейросеть чёткости ×2';
    if (!on) return;
    const pct = srPctSet(), preset = srPresetNow();
    pop.querySelector('[data-sr-pos]').value = srPctToPos(pct);
    pop.querySelector('[data-sr-pct]').textContent = srPctText(pct);
    pop.querySelector('[data-sr-own]').textContent = preset < 0 ? 'Своё' : '';
    pop.querySelectorAll('[data-sr-preset]').forEach((b) => b.classList.toggle('on', +b.dataset.srPreset === preset));
    pop.querySelector('[data-sr-cmp]').classList.toggle('on', !!(st && st.srHide));
    srPanelPrice(pop);
  }

  // «≈ N мс из M на кадр»: сеть плюс остальная обработка, по замерам видеокарты
  function srPanelPrice(pop) {
    const el = pop.querySelector('[data-sr-price]');
    srPanelCap(pop);
    if (!el || !SR_NETS[S.sr]) return;
    const pct = srPctSet();
    let text = `${srLabel(pct)}`, color = '';
    const r = st && st.srOn && st.sr;
    if (r && r.msN) {
      const total = srTotal(st), share = total / st.fi;
      text += ` · ≈ ${total.toFixed(1).replace('.', ',')} мс из ${Math.round(st.fi)} на кадр: ${share <= 0.6 ? 'свободно' : share <= 0.85 ? 'впритык' : 'не успеет'}`;
      color = share <= 0.6 ? '#4cd07d' : share <= 0.85 ? '#e8b339' : '#ff6b6b';
    } else if (r) text += gpu.ts ? ' · замеряю…' : ' · время этой видеокартой не меряется';
    el.textContent = text;
    el.style.color = color;
  }

  function srStatLines() {
    const x = st && S.on && stillShown(st);
    if (x) return [st.srHide ? 'стоп-кадр: показан без сети' : `стоп-кадр: ${x.label}, кусков ${x.tiles}`];
    if (!st || !S.on || !srWanted()) return [];
    if (!st.srOn) return st.srWhy ? ['Сеть чёткости: ' + st.srWhy] : [];
    const r = st.sr;
    if (!r) return [];
    const user = srPctSet(), now = srPctNow(st), n = Math.round(r.active), m = srMode(st), size = `${st.vw}×${st.vh}`;
    const out = [m.blur ? `сеть дотягивает размытые места: кадр ${size}, ужатый в ${m.d} раза` : m.same ? `сеть добавляет чёткость без увеличения, кадр ${size}` : `сеть увеличивает кадр ${size} вдвое`, `сеть ${r.msN ? r.ms.toFixed(1).replace('.', ',') + ' мс' : '…'}, кусков ${n} (${Math.round(n / r.N * 100)}%)`];
    if (now < user - 0.05) out.push(`«Авто» убавило долю: ${srPctText(now)} вместо ${srPctText(user)}`);
    if (S.nnFire || S.nnText || S.nnFace) out.push('нейросети на огне, тексте и лицах стоят: по кадру уже прошла сеть чёткости');
    return out;
  }
