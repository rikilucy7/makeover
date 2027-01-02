#!/usr/bin/env python3
"""Собирает dist/player-sound.user.js «Плеер: звук»: доп к «Плееру» из kinopub-audio. Запуск: python3 tools/build-player-sound.py"""
import re
import rikilib as L
from rikilib import read, rep, ver, js

VERSION = '1.5.2'
NAME = 'Плеер: звук'
UPDATE_URL = DOWNLOAD_URL = L.update_url('player-sound.user.js')

src = read('addons/sound/index.js')
au = L.addon_module(src)
au = L.clean_source(au, 'node = origCreate.call(ownCtx, video);', 'node = cleanSource(W, ownCtx, video);')
au = au.replace("(function () {\n  'use strict';\n", "(function () {\n  'use strict';\n" + L.OWN_BRIDGE, 1)
au = au.replace('__kpa', '__rka')     # метки на <video> свои: старый скрипт звука их не увидит
# <video> всегда наш, страница источник из него не создаёт: перехват AudioContext не нужен, ждать страницу тоже
i = au.index("  // ---- патч createMediaElementSource в окне страницы ----"); j = au.index("  // Хук для тестов:", i)
au = au[:i] + '  const hooked = true, installHooks = null;\n' + au[j:]
au = rep(au, "|| 2000;", "|| 250;")
i = au.index('    W.__kaSnd = {'); j = au.index('\n    };', i)
au = au[:i] + "    ownBridge('__kaSnd', LIFE.snd = {" + au[i + len('    W.__kaSnd = {'):j] + '\n    });' + au[j + len('\n    };'):]
au = rep(au, "  const save = () => {", "  let muteSave = false;\n  const save = () => { if (muteSave) return;")
au = rep(au, "wetWanted() { return (S.master ||", "wetWanted() { return LIFE.live && (S.master ||")
au = rep(au, "const frcLagMs = () => { try {", "const frcLagMs = () => { if (!LIFE.live) return 0; try {")
au = rep(au, "|| ownPending || !needed(video) ||", "|| ownPending || !LIFE.live || !needed(video) ||")
au = L.before_end(au, '\n' + read('addons/sound/as-addon.js'))

d = L.defaults(src)
item = lambda path, label, def_, needs='', **kw: "        { key: %s, gm: 'audio1', path: %s, live: true,%s label: %s, def: %s, %s }," % (js(path), js(path), " needs: '%s'," % needs if needs else '', js(label), js(def_), ', '.join('%s: %s' % (k, js(v)) for k, v in kw.items()))
# (ключ, название, пояснение, что значат 0 и 100, зачем двигать): те же слова в панели плеера (src/addons/sound/panel.js)
FEATS = [('night', 'Ровная громкость (ночной режим)', 'Громкое тише, а при силе от 40 и тихое громче. Тембр не меняется', ('почти как в фильме', 'почти всё одной громкости'),
          'Насколько сглаживать разницу между тихим и громким. При малой силе только прижимает громкое, тихое поднимает примерно с 40. Не слышно разговоров или орут взрывы: прибавьте. Звук стал плоским: убавьте'),
         ('speech', 'Разборчивая речь', 'Голоса громче и чётче', ('как в фильме', 'голос далеко впереди'), 'Голоса громче и чётче, а то, что звучит по бокам, и гул тише. Стало резко или слишком громко: убавьте'),
         ('ess', 'Мягкие «с» и «ш»', 'Прижимает свистящие «с» и «ш»', ('чуть мягче', 'свиста почти нет'), 'Насколько прижимать свист, когда он громче самого голоса. Остальной звук не меняется. Голос стал шепелявым: убавьте'),
         ('quiet', 'Тихий режим', 'Басы и верха слышны на малой громкости', ('как в фильме', 'больше баса и верхов'), 'Работает, только когда громкость плеера ниже 80%: на малой громкости басы и верха слышны хуже'),
         ('space', None, '', None, None),
         ('bass', 'Бас для слабых динамиков', 'Больше баса на маленьких динамиках', ('как в фильме', 'баса заметно больше'), 'Добавляет призвуки, с которыми маленькие динамики звучат басовитее')]
SPACE_HINT = {'hp': 'Левое и правое не так резко разделены', 'tv': 'Стерео шире'}
SPACE = {'hp': ('Звук как из колонок', ('слабое смешивание', 'сильное смешивание'), 'Подмешивает каналы друг к другу, как бывает при колонках: левое и правое не так резко разделены'),
         'tv': ('Шире звучание', ('как в фильме', 'стерео заметно шире'), 'Раздвигает стерео: то, что звучит по бокам, громче')}

MAIN = ('night', 'speech')      # «Только главное» в панели плеера


def profile(p, title):
    rows = [item('%s.lift' % p, 'Громче', d[p]['lift'], 'on', type='range', min=0, max=12, unit=' дБ', see='lift', main=True,
                 hint='0: как в фильме. 12: намного громче. Поднимает громкость всего фильма. Самые громкие удары прижимаются, чтобы звук не хрипел')]
    for k, name, hint, ends, line in FEATS:
        x = d[p][k]
        if k == 'space': (name, ends, line), hint = SPACE[p], SPACE_HINT[p]
        rows.append(item('%s.%s.on' % (p, k), name, x['on'], 'on', type='bool', see=k, **({'main': True} if k in MAIN else {}), **({'hint': hint} if hint else {})))
        s = 'lvl' if k == 'speech' else 'str'      # у речи своя шкала силы, см. перенос в init
        rows.append(item('%s.%s.%s' % (p, k, s), name + ': сила', x[s], '%s.%s.on' % (p, k), type='range', min=0, max=100, unit='%', see=k + '.' + s, hint='0: %s. 100: %s. %s' % (ends[0], ends[1], line)))
        if 'scream' in x: rows.append(item('%s.%s.scream' % (p, k), 'Смягчать резкие всплески', x['scream'], '%s.%s.on' % (p, k), type='bool', see=k + '.scream'))
    return "      { id: '%s', title: %s, use: ['mode', '%s'], items: [\n%s\n      ] },\n" % (p, js(title), p, '\n'.join(rows))


schema = """{
    id: 'player-sound', icon: 'M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4', order: 5.1, when: %s,
    shared: [%s, %s],
    sections: [
      { id: 'main', title: 'Звук', items: [
        { key: 'on', type: 'bool', def: true, live: true, label: 'Включён', hint: 'Выключено: кнопка и обработка исчезают целиком. Сравнить с оригиналом на ходу: ⌥X в плеере.' },
%s
      ] },
%s%s      { id: 'panel', title: 'Кнопка и строки в плеере', fold: true, items: [
        { key: 'btn', type: 'bool', def: true, live: true, needs: 'on', label: 'Строка в меню «Улучшения»' },
        { key: 'hold', type: 'view', see: true, label: 'Кнопка «Удерживать: слушать оригинал»' },
        { key: 'keys', type: 'view', see: true, label: 'Подсказка с клавишами' },
        { key: 'stat', type: 'view', see: true, label: 'Индикатор и строка состояния' },
        { key: 'reset', type: 'view', see: true, label: 'Кнопка «Сбросить этот профиль»' },
      ] },
    ],
  }""" % (L.ADDON_WHEN, L.KP_HOSTS, L.NATIVE_PAGES,
          '\n'.join([item('master', 'Улучшать звук', d['master'], 'on', type='bool', main=True, hint='Быстро сравнить с исходным: ⌥X'),
                     item('mode', 'Где слушаете', d['mode'], 'on', type='choice', see=True, main=True, options=[['hp', 'Наушники'], ['tv', 'Телевизор']])]),
          profile('hp', 'Настройки для наушников'), profile('tv', 'Настройки для телевизора'))
head = L.header(NAME, 'riki.player.sound', VERSION,
  'Дополнение к Плееру: ровная громкость (ночной режим), разборчивая речь, тихий режим, объём и бас, отдельно для наушников и телевизора. ⌥X звук вкл/выкл, ⌥N ровная громкость. После установки один раз откройте настройки: ' + L.PAGE,
  L.player_matches(), inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = "%s: собрано tools/build-player-sound.py из kinopub-audio %s; не править руками. Без «Плеера» ничего не делает." % (NAME, ver(src))
runner = """
let LIFE = null;
rikiAddon(R, { api: %d, title: 'Звук', icon: 'sound', key: 'on', buttons: [['btn', '.up-row-a-ka']], run(life) { LIFE = life; run('audio'); } });
""" % L.CONTRACT[1]
# 1.3.7: новые умолчания. Прежние значения лежали в объекте audio1 вместе со всем остальным и попали в настройки со временем 1:
# человек их не выбирал, меняем на новые. Выбранное им самим имеет настоящее время и не трогается
init = """for (const [k, was, now] of [['hp.night.str', 35, 55], ['hp.speech.on', true, false], ['tv.speech.on', true, false], ['hp.quiet.on', true, false], ['tv.quiet.on', true, false], ['hp.space.on', true, false]]) {
  const id = 'player-sound/' + k, x = R._.doc.items[id];
  if (x && x.t === 1 && x.v === was) R._.merge({ [id]: { v: now, t: 2 } });
}
// 1.5.2: у «Разборчивой речи» шкала вдвое длиннее (speech.str → speech.lvl): прежние 100 = нынешние 50. Переводим один раз
// 1.5.2: «Ровная громкость» больше не делает тише, а раньше при силе от 75 заметно прибавляла на убавленном плеере: таким один раз
// ставим «Громче» 6. Значение пишем всегда, чтобы перенос не повторился
const a = R.rawGet('audio1') || {};
let moved = false;
for (const p of ['hp', 'tv']) {
  const x = a[p] = a[p] || {}, sp = x.speech;
  if (sp && typeof sp.str === 'number' && sp.lvl === undefined) { sp.lvl = Math.round(sp.str / 2); moved = true; }
  if (x.lift === undefined) { x.lift = x.night && x.night.str >= 75 ? 6 : 0; moved = true; }
}
if (moved) R.rawSet('audio1', a);
"""
L.write('player-sound.user.js', L.bundle(head, comment, schema, [('audio', au)], runner, early=L.early_exit(L.KRASVIEW), frame=L.FRAME, prelude=L.addon_js(),
        page=dict(keys=['audio1'], reload=True), init=init, window=True))
