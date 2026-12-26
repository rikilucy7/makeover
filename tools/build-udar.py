#!/usr/bin/env python3
"""Собирает dist/udar.user.js: доп к «Плееру» «Удар» (эксперимент) = настройки и мост (src/shared) + src/addons/udar/core.js + модули (light, phys, film; каких нет, без них).
Запуск: python3 tools/build-udar.py [--out файл] [--only light,phys]. Сборку руками не править.
--out нужен стенду: настройки туда не входят, ядро читает GM напрямую. Раздел настроек собирается из самих фишек (id, title, hint, defaultOn)."""
import json, re, subprocess, sys, pathlib
import rikilib as L

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src' / 'addons' / 'udar'
VERSION = '1.4.10'
UPDATE_URL = DOWNLOAD_URL = L.update_url('udar.user.js')
args = sys.argv[1:]
opt = lambda n, d=None: args[args.index(n) + 1] if n in args else d
stand = '--out' in args
out = pathlib.Path(opt('--out', L.DIST / 'udar.user.js'))
only = opt('--only')
names = [n for n in ('light', 'phys', 'film') if (SRC / f'{n}.js').exists() and (not only or n in only.split(','))]

body = [(SRC / 'core.js').read_text(encoding='utf-8')]
for n in names:
    s = (SRC / f'{n}.js').read_text(encoding='utf-8')
    body.append(f"// ---------------------------------------------------------------------- модуль: {n}\ntry {{ (function () {{\n{s}\n}})(); }} catch (e) {{ console.error('[Удар] {n}:', e); }}")
code = '\n'.join(body)

if stand:
    txt = "(function () {\n'use strict';\n" + code + '\nUDAR.start();\n})();\n'
else:
    # список фишек берём у самого кода: запускаем его в node без страницы, модули при загрузке только регистрируются
    probe = "globalThis.window=globalThis;" + code + "\nconsole.log('@@'+JSON.stringify(UDAR.mods.filter(m=>!m.hidden).map(m=>({id:m.id,title:m.title,hint:m.hint||'',group:m.group||'',def:!!m.defaultOn,params:[...(m.noStrength?[]:[{key:'strength',label:'Сила',min:0,max:200,step:5,def:m.strengthDef===undefined?100:m.strengthDef}]),...m.params].map(({key,type,label,hint,min,max,step,def})=>({key,type:type||'range',label,hint,min,max,step:step||1,def}))}))))"
    r = subprocess.run(['node', '-'], input=probe, capture_output=True, text=True)
    assert '@@' in r.stdout, r.stderr[-800:]
    assert not r.stderr.strip(), r.stderr[-800:]
    feats = json.loads(r.stdout.split('@@')[1])
    js = lambda v: json.dumps(v, ensure_ascii=False)
    MAIN = ['relight', 'phys-fire']      # их оставляет кнопка «Только главное»
    ID = {'Свет': 'light', 'Огонь и взрывы': 'fire', 'Кино': 'film'}; FOLD = ['Кино']
    def param(f, p):
        key, head = js(f"mod.{f['id']}.{p['key']}"), "        { key: %s, "
        if p['type'] == 'button': return head % key + "type: 'view', see: true, label: %s }," % js(p['label'])
        rng = '' if p['type'] == 'bool' else ', min: %s, max: %s, step: %s' % (js(p['min']), js(p['max']), js(p['step']))
        return head % key + "gm: 'udar1', path: %s, type: %s, def: %s%s, live: true, see: true, needs: %s, label: %s%s }," % (js(f"mods.{f['id']}.{p['key']}"), js(p['type']), js(p['def']), rng, js('mod.' + f['id']), js(f['title'] + ': ' + p['label'][0].lower() + p['label'][1:]), ', hint: ' + js(p['hint']) if p.get('hint') else '')
    item = lambda f: '\n'.join([feat(f), *(param(f, p) for p in f['params'])])
    feat = lambda f: "        { key: %s, gm: 'udar1', path: %s, type: 'bool', def: %s, live: true, needs: 'on', see: true%s, label: %s, hint: %s }," % (js('mod.' + f['id']), js(f"mods.{f['id']}.on"), js(f['def']), ', main: true' if f['id'] in MAIN else '', js(f['title']), js(f['hint']))
    groups = []
    for f in feats:
        if f['group'] not in groups: groups.append(f['group'])
    sections = ''.join("      { id: %s, title: %s,%s items: [\n%s\n      ] },\n" % (js(ID.get(g, 'other')), js(g), ' fold: true,' if g in FOLD else '', '\n'.join(item(f) for f in feats if f['group'] == g)) for g in groups)
    schema = """{
    id: 'udar', icon: 'M13 2L4 14h7l-1 8 9-12h-7z', name: 'Удар', version: '%s', order: 5.5, when: %s,
    shared: [%s],
    sections: [
      { id: 'fx', title: 'Удар', items: [
        { key: 'on', type: 'bool', def: false, live: true, label: 'Включён', hint: 'В тёмных сценах пламя из фильма выходит на чёрные полосы и мягко освещает кадр. Срабатывает редко: в большинстве фильмов почти всё время не видно ничего. При первом включении качает 99 МБ (модель глубины, один раз на каждый сайт). Выключено: нет ни кнопки, ни ⌥U, ни нагрузки.' },
        { key: 'fx', gm: 'udar1', path: 'on', type: 'bool', def: true, live: true, needs: 'on', label: 'Показывать эффекты', hint: 'Быстро сравнить с исходным: ⌥U' },
        { key: 'btn.udar', type: 'bool', def: true, live: true, needs: 'on', label: 'Кнопка в плеере' },
      ] },
%s      { id: 'menu', title: 'Что ещё показывать в меню плеера', fold: true, items: [
        { key: 'stat', type: 'view', see: true, label: 'Строка состояния' },
      ] },
    ],
  }""" % (VERSION, L.ADDON_WHEN, L.KP_HOSTS, sections)
    head = L.header('Удар', 'rikilucy7.udar', VERSION,
        'Дополнение к Плееру, эксперимент: в тёмных сценах пламя из фильма выходит на чёрные полосы и мягко освещает кадр. Срабатывает редко, без огня картинка не меняется. После установки выключен: включить на странице настроек ' + L.PAGE + ', тогда появятся кнопка в плеере и ⌥U. При первом включении скачивает модель глубины (99 МБ). Считается на WebGPU поверх фильма, работает и без дополнения «Плеер: картинка»',
        L.player_matches(), grants=['GM_unregisterMenuCommand'], inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
    # Настройки и функции GM остаются в мире расширения, сам «Удар» идёт в мир страницы (там плеер) и видит через мост только свой ключ udar1
    mod = code + """
R.on('fx', (v) => UDAR.applyOn(v));
for (const id of %s) R.on('mod.' + id, (v) => UDAR.applyMod(id, v));
for (const [id, k] of %s) R.on('mod.' + id + '.' + k, (v) => UDAR.applyParam(id, k, v));
UDAR.start(LIFE);""" % (js([f['id'] for f in feats]), js([[f['id'], p['key']] for f in feats for p in f['params'] if p['type'] != 'button']))
    runner = """
let LIFE = null;
rikiAddon(R, { api: %d, key: 'on', buttons: [['btn.udar', '.art-control-a-udar']], run(life) { LIFE = life; if (document.querySelector('.art-control-a-udar')) return console.warn('[udar] скрипт стоит дважды: эта копия молчит'); run('udar'); } });
""" % L.CONTRACT[1]
    comment = f"Собрано tools/build-udar.py из src/addons/udar: core, {', '.join(names)}. Не править руками. Без «Плеера» ничего не делает."
    # чужой сайт с /item/view/ в адресе: выходим сразу, не разбирая код (как Плеер)
    # 1.4: группа «Кино» и заход полос по умолчанию выключены. Прежнее «вкл» было значением по умолчанию, а не выбором: один раз сбрасываем.
    # Старую запись узнаём по mods.depth без v: 3 (страница настроек такого поля не создаёт)
    init = """{ const o = GM_getValue('udar1', null);
if (o && o.mods && o.mods.depth && !(o.v >= 3)) {
  const D = R._.doc.items, m = {}, put = (k, v) => { const id = 'udar/mod.' + k; m[id] = { v, t: ((D[id] && D[id].t) || 1) + 1 }; };
  // 1.4.2: то же с искрами (v: 3)
  for (const id of [...(o.v >= 2 ? [] : ['film-volume', 'film-night', 'film-texture', 'film-color']), 'phys-sparks']) if (o.mods[id] && o.mods[id].on) put(id, false);
  if (!(o.v >= 2) && o.mods.frame && o.mods.frame.inset) put('frame.inset', 0);
  R._.merge(m); const n = GM_getValue('udar1', o); n.v = 3; GM_setValue('udar1', n);
} }
// 1.4.3: после установки выключен. Прежнее «вкл» было значением по умолчанию: один раз пишем «выкл» новым временем, чтобы его не вернули
// ни копия «Панели», ни её «Вернуть как было». Отметка отдельным ключом: udar1 вкладка со старой версией перезаписывает целиком
if (!GM_getValue('udar:off0')) {
  const x = R._.doc.items['udar/on'];
  R._.merge({ 'udar/on': { v: false, t: Math.max(Date.now(), ((x && x.t) || 0) + 1) } }); GM_setValue('udar:off0', 1);
}
// пункт в меню Violentmonkey есть, только пока «Удар» включён
{ const menu = R.menu; R.menu = () => R.on('on', (v) => { if (v) menu(); else try { GM_unregisterMenuCommand('Настройки'); } catch (e) { /* пункта и не было */ } }, true); }
"""
    txt = L.bundle(head, comment, schema, [('udar', mod)], runner, early=L.early_exit(L.KRASVIEW), frame=L.FRAME, prelude=L.addon_js(), page=dict(keys=['udar1'], reload=True), init=init)
    assert 'GM_xmlhttpRequest' not in txt.split('// ==/UserScript==')[0], 'запросы мимо защиты браузера этому скрипту не нужны'
    assert not L.MIRROR or not re.search(L.MIRROR.replace('.', r'\W{1,2}'), txt), 'свой адрес Kinopub в сборке'
assert '/Users/' not in txt
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(txt, encoding='utf-8')
print(out, len(txt.encode()), names)
subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name('check-versions.py')), 'udar'], check=True)
