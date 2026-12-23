#!/usr/bin/env python3
"""Собирает dist/player-sound.user.js «Плеер: звук»: доп к «Плееру» из kinopub-audio. Запуск: python3 tools/build-player-sound.py"""
import re
import rikilib as L
from rikilib import read, rep, ver, js

VERSION = '1.3.6'
NAME = 'Плеер: звук'
UPDATE_URL = DOWNLOAD_URL = L.update_url('player-sound.user.js')

src = read('addons/sound/index.js')
au = L.addon_module(src, [('ka', 11)])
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
au = rep(au, "wetWanted() { return S.master &&", "wetWanted() { return LIFE.live && S.master &&")
au = rep(au, "const frcLagMs = () => { try {", "const frcLagMs = () => { if (!LIFE.live) return 0; try {")
au = rep(au, "|| ownPending || !needed(video) ||", "|| ownPending || !LIFE.live || !needed(video) ||")
au = L.before_end(au, '\n' + read('addons/sound/as-addon.js'))

d = L.defaults(src)
item = lambda path, label, def_, needs='', **kw: "        { key: %s, gm: 'audio1', path: %s, live: true,%s label: %s, def: %s, %s }," % (js(path), js(path), " needs: '%s'," % needs if needs else '', js(label), js(def_), ', '.join('%s: %s' % (k, js(v)) for k, v in kw.items()))
FEATS = [('night', 'Ночной режим', 'Выравнивает громкость и гасит резкие пики.'), ('speech', 'Разборчивая речь', 'Голоса громче остального.'),
         ('quiet', 'Тихий режим', 'Басы и верха подтягиваются, когда громкость мала.'), ('space', 'Шире звучание', ''), ('bass', 'Бас для слабых динамиков', '')]

MAIN = ('night', 'speech')      # «Только главное» в панели плеера


def profile(p, title):
    rows = []
    for k, name, hint in FEATS:
        x = d[p][k]
        rows.append(item('%s.%s.on' % (p, k), name, x['on'], 'on', type='bool', see=k, **({'main': True} if k in MAIN else {}), **({'hint': hint} if hint else {})))
        rows.append(item('%s.%s.str' % (p, k), name + ': сила', x['str'], '%s.%s.on' % (p, k), type='range', min=0, max=100, unit='%', see=k + '.str'))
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
        { key: 'btn', type: 'bool', def: true, live: true, needs: 'on', label: 'Кнопка в плеере' },
        { key: 'hold', type: 'view', see: true, label: 'Кнопка «Удерживать: слушать оригинал»' },
        { key: 'keys', type: 'view', see: true, label: 'Подсказка с клавишами' },
        { key: 'stat', type: 'view', see: true, label: 'Индикатор и строка состояния' },
        { key: 'reset', type: 'view', see: true, label: 'Кнопка «Сбросить этот профиль»' },
      ] },
    ],
  }""" % (L.ADDON_WHEN, L.KP_HOSTS, L.NATIVE_PAGES,
          '\n'.join([item('master', 'Улучшать звук', d['master'], 'on', type='bool', hint='Быстро сравнить с исходным: ⌥X'),
                     item('mode', 'Где слушаете', d['mode'], 'on', type='choice', see=True, main=True, options=[['hp', 'Наушники'], ['tv', 'Телевизор']])]),
          profile('hp', 'Настройки для наушников'), profile('tv', 'Настройки для телевизора'))
head = L.header(NAME, 'riki.player.sound', VERSION,
  'Дополнение к Плееру: ночной режим, разборчивая речь, тихий режим, объём и бас, отдельно для наушников и телевизора. ⌥X звук вкл/выкл, ⌥N ночной режим. После установки один раз откройте настройки: ' + L.PAGE,
  L.player_matches(), inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = "%s: собрано tools/build-player-sound.py из kinopub-audio %s; не править руками. Без «Плеера» ничего не делает." % (NAME, ver(src))
runner = """
let LIFE = null;
rikiAddon(R, { api: %d, key: 'on', buttons: [['btn', '.art-control-a-ka']], run(life) { LIFE = life; run('audio'); } });
""" % L.CONTRACT[1]
L.write('player-sound.user.js', L.bundle(head, comment, schema, [('audio', au)], runner, early=L.early_exit(L.KRASVIEW), frame=L.FRAME, prelude=L.addon_js(),
        page=dict(keys=['audio1'], reload=True)))
