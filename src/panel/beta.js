//! Вкладка «Бета» у «Панели», только в бета-сборке (RIKI_BETA=1). data = src/panel/beta.json: группы по скриптам, в пункте
//! id, t = название, d = что делает, where = где найти, since = номер беты, needs = id пункта, без которого он не работает.
function rikiBeta(R, data) {
  'use strict';
  const KEY = 'beta-pick', TITLE = 'Бета';
  const CHOICES = [['pub', 'В паблик'], ['wait', 'Подождёт'], ['no', 'Не нужно']];
  const items = data.flatMap((s) => s.items), byId = new Map(items.map((it) => [it.id, it]));
  const last = Math.max(0, ...items.map((it) => it.since || 0));
  const css = 'main>section.btg{max-width:820px}.bt .l{flex:1 1 260px}.bt .key{margin-left:8px}.btg .add{align-items:center}';
  let manual = '';   // буфер обмена недоступен: текст для ручного копирования

  // неизвестные id (пункт убрали из списка) не трогаем: правим только свой ключ в свежей копии
  const picks = () => Object.assign({}, R.rawGet(KEY));
  const pick = (v, id) => (CHOICES.some((c) => c[0] === v[id]) ? v[id] : '');
  function style() {
    if (document.getElementById('riki-beta-css')) return;
    const s = document.createElement('style'); s.id = 'riki-beta-css'; s.textContent = css; document.head.append(s);
  }
  function row(api, it) {
    style();
    const { el } = api, v = picks(), mine = pick(v, it.id);
    const sw = api.seg(el('div'), it.t, CHOICES, 'riki-bt-' + it.id + '-', mine, (c, uid) => {
      const now = picks(); if (now[it.id] === c) delete now[it.id]; else now[it.id] = c;
      if (!R.rawSet(KEY, now)) api.say('Не сохранилось', 6000);
      api.draw(uid);
    });
    const r = api.basicRow(el('div', 'lab', it.t), it.d, sw), l = r.firstChild, where = el('div', 'hint', 'Где: ' + it.where);
    r.classList.add('bt'); r.dataset.id = it.id;
    if (it.since && it.since === last) where.append(el('span', 'key', 'новое в бете ' + it.since));
    l.append(where);
    const need = byId.get(it.needs);
    if (mine === 'pub' && need && pick(v, need.id) !== 'pub') l.append(el('div', 'why', 'Работает только вместе с „' + need.t.replace(/^«(.*)»$/, '$1') + '“'));
    return r;
  }
  function report() {
    const v = picks(), out = ['Выбор для паблика'];
    for (const [c, name] of [...CHOICES, ['', 'Не решено']]) {
      const list = items.filter((it) => pick(v, it.id) === c);
      out.push('', name + ':', ...(list.length ? list.map((it) => '- ' + it.t + ' (' + it.id + ')') : ['нет']));
    }
    return out.join('\n');
  }
  async function copy(api) {
    const str = report(), ok = await api.copy(str);
    manual = ok ? '' : str; api.draw('riki-beta-copy');
    api.say(ok ? 'Выбор скопирован' : 'Буфер обмена недоступен: скопируйте текст из поля сами', 5000);
  }
  function draw(api) {
    style();
    const { el, btn, sect, head, main } = api, v = picks();
    const group = (title, id) => { const c = sect(title, '', { id, wide: true }); c.parentElement.classList.add('btg'); return c; };
    head('', TITLE, 'Чего ещё нет в открытой версии. Выберите, что выпускать.');
    const n = (c) => items.filter((it) => pick(v, it.id) === c).length;
    main.append(el('p', 'sub lead', 'В паблик ' + n('pub') + ' · подождёт ' + n('wait') + ' · не нужно ' + n('no') + ' · не решено ' + n('')));
    for (const s of data) { const c = group(s.name, 'beta-' + s.script); for (const it of s.items) c.append(row(api, it)); }
    const r = el('div', 'row col'), bar = el('div', 'add wr'), b = btn('b p', 'Скопировать выбор', () => copy(api));
    b.id = 'riki-beta-copy'; bar.append(b, el('span', 'hint', 'Пришлите выбор автору. Сама Панель ничего не публикует')); r.append(bar);
    if (manual) { const t = el('textarea'); t.readOnly = true; t.value = manual; t.setAttribute('aria-label', 'Выбор для паблика'); r.append(t); }
    group('', 'beta-copy').append(r);
  }
  function search(api, fits) {
    return data.map((s) => ({
      crumb: TITLE + ' › ' + s.name, go: () => api.open('beta', 'beta-' + s.script),
      rows: s.items.filter((it) => fits(s.name + ' ' + it.t + ' ' + it.d + ' ' + it.where)), make: (it) => row(api, it),
    }));
  }
  return { id: 'beta', title: TITLE, icon: 'M9 3h6M10 3v6l-5 10a1.5 1.5 0 0 0 1.4 2h11.2a1.5 1.5 0 0 0 1.4-2L14 9V3M7.5 15h9', draw, search };
}
