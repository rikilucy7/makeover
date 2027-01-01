#!/usr/bin/env python3
"""Собирает dist/player-picture.user.js «Плеер: картинка»: доп к «Плееру» из kinopub-vx целиком. Запуск: python3 tools/build-player-picture.py"""
import json
import re
import subprocess
import rikilib as L
from rikilib import read, rep, ver, js

VERSION = '1.8.0'
NAME = 'Плеер: картинка'
UPDATE_URL = DOWNLOAD_URL = L.update_url('player-picture.user.js')

src = read('addons/picture/index.js')
vx = L.addon_module(src)
vx = vx.replace("(function () {\n  'use strict';\n", "(function () {\n  'use strict';\n" + L.OWN_BRIDGE, 1)
vx = rep(vx, "UW.__vxPanel = { addSection: frcAddSection, sync: () => frcSyncUi() }; UW.__vxML = ML;", "publish();")
vx = rep(vx, "UW.__vxFrc = { lagMs: v, level: S.frc };", "ownBridge('__vxFrc', { lagMs: v, level: S.frc });")
vx = rep(vx, "if (hdrMq) hdrMq.addEventListener?.('change', () => { syncUi(); kick(); });", "if (hdrMq) LIFE.listen(hdrMq, 'change', () => { syncUi(); kick(); });")
vx = rep(vx, "  const save = () => {", "  let muteSave = false;\n  const save = () => { if (muteSave) return;")
vx = rep(vx, "  if ((saved.hdrV | 0) < 3) {", "  if (saved.hdrV !== undefined && (saved.hdrV | 0) < 3) {")   # одно поле со страницы настроек = не старая версия
# доп выключили, пока собирались шейдеры
vx = rep(vx, "try { g = await getGpu(); } finally { attaching = null; }", "try { g = await getGpu(); } finally { attaching = null; }\n    if (!LIFE.live) return;")
vx = L.before_end(vx, '\n' + read('addons/picture/as-addon.js'))

d = L.defaults(src)

MAIN = ('pilot', 'pilotK', 'detail', 'sharp', 'shadows', 'vibr', 'hdr', 'frc', 'frcClean')      # «Только главное» в панелях плеера
view = lambda k, label: "        { key: '%s', type: 'view', see: true, label: %s }," % (k, js(label))


# подсказки: тот же текст, что title в панели плеера
_t = read('addons/picture/tips.js')
_r = subprocess.run(['node', '-e', _t[_t.index('const TIPS = {'):] + ';console.log(JSON.stringify(TIPS))'], capture_output=True, text=True)
assert _r.returncode == 0, _r.stderr
TIPS = json.loads(_r.stdout)


def it(k, label, needs='on', hint='', key=None, **kw):
    v = d[k]
    hint = hint or TIPS[k]          # пункт без подсказки: сборка падает
    if k in ('volume', 'vibrance', 'dehaze', 'fine', 'xStreakV', 'xStreakL', 'xBloomV', 'xRaysV', 'xRaysL', 'xAfterL', 'xHeatV', 'xDirtV', 'znStr', 'zbStr', 'frcFps'): hint = ''   # на странице настроек повторяла бы название
    if not key: kw = {'see': True, **({'main': True} if k in MAIN else {}), **kw}      # есть и в панели плеера (key = общий выключатель сверху, его не скрыть)
    t = kw.pop('type', 'bool' if isinstance(v, bool) else 'range')
    if t == 'range': kw = {'min': 0, 'max': 100, 'unit': '%', **kw}
    f = ', '.join('%s: %s' % (a, js(b)) for a, b in kw.items())
    cond = needs if needs.startswith('{') or needs.startswith('[') else ''
    return "        { key: %s, gm: 'settings3', path: %s, type: '%s', def: %s, live: true, %s, label: %s%s%s }," % (js(key or k), js(k), t, js(v), 'when: ' + cond if cond else "needs: '%s'" % needs, js(label), ', hint: ' + js(hint) if hint else '', ', ' + f if f else '')


sec = lambda sid, title, hint, rows, when='', fold=False, quiet=False, more=None, move='': "      { id: '%s', title: %s,%s%s%s items: [\n%s\n      ] },\n" % (sid, js(title), (' fold: true,' if fold else '') + (' quiet: true,' if quiet else '') + (' more: true,' if (sid not in ('main', 'panel')) else '') + move, ' hint: %s,' % js(hint) if hint else '', ' when: %s,' % when if when else '', '\n'.join(rows))
ON = "{ on: 'on' }"
SIGNED = dict(min=-100, max=100, unit='')
FRC = [[0, 'Выключена'], [2, 'Обычная'], [6, 'С нейросетью'], [3, 'Тщательная'], [1, 'Только проезды камеры'], [4, 'Нейросеть на весь кадр: быстрая'], [5, 'Нейросеть на весь кадр: подробная']]
FPS = [[0, 'Как у экрана'], [60, '60'], [48, '48'], [30, '30']]
# опытные режимы и настройки «Плавности» есть на странице только со «Всеми настройками плавности»
ALL_SMOOTH = "((GM_getValue('settings3', null) || {}).gSmoothX === true)"
plain = lambda row, options, extra: row.replace(js(options), '%s.filter((o) => %s || !%s.includes(o[0]))' % (js(options), ALL_SMOOTH, js(extra)))
RIFE = "{ on: 'frc', why: 'Сначала выберите уровень с RIFE' }"
TILES = "{ on: 'frc', eq: 6, why: 'Сначала выберите качество «С нейросетью»' }"
SMOOTH = "{ on: 'frc', why: 'Сначала выберите уровень плавности' }"
both = lambda *a: '[%s]' % ', '.join(["{ on: 'on' }", *a])
HFX = both("{ on: 'gHfx', why: 'Сначала включите «Эффекты HDR»' }", "{ on: 'hdr', why: 'Сначала включите «HDR для бликов и огня»' }")
GS = "{ on: 'gSmooth', why: 'Сначала включите «Плавность»' }"
MOTION, CHUNKS = both(GS, SMOOTH), both(GS, TILES)
NETS = both("{ on: 'gNets', why: 'Сначала включите «Нейросети и зоны»' }")
SRON = "{ on: 'sr', why: 'Сначала выберите сеть' }"
SR_WHY = "{ on: 'gNets', why: 'Сначала включите «Нейросети и зоны» в разделе «Дополнительные возможности»' }"
SRW = both(SR_WHY, SRON)
SR1, SR2 = (both(SR_WHY, "{ on: 'sr', eq: %d, why: 'Доля своя у каждой сети' }" % n) for n in (1, 2))
sections = ''.join([
  sec('main', 'Картинка', '', [
    "        { key: 'on', type: 'bool', def: true, live: true, label: 'Включена', hint: 'Выключено: кнопки и обработка исчезают целиком. Сравнить с оригиналом на ходу: ⌥E или шторка ⌥C в плеере.' },",
    it('on', 'Улучшать картинку', hint='Быстро сравнить с исходным: ⌥E', key='pic', main=True), it('pilot', 'Настройка картинки', type='choice', options=[[0, 'Вручную'], [1, 'Авто']]),
    it('pilotK', 'Авто: сила', both("{ on: 'pilot', eq: 1, why: 'Сначала выберите «Авто»' }"), max=150, step=5),
    it('pilotLook', 'Авто: характер', both("{ on: 'pilot', eq: 1, why: 'Сначала выберите «Авто»' }"), type='choice', options=[[0, 'Чисто'], [1, 'Кино'], [2, 'Дерзко']]),
    it('auto', 'Учитывать сцену'), it('detail', 'Чёткость'), it('sharp', 'Резкость'), it('shadows', 'Тени'),
    it('vibr', 'Живые цвета'), it('vibrance', 'Живые цвета: сила', 'vibr'), it('split', 'Шторка: слева оригинал'), it('autoEase', 'Облегчать, если компьютер не успевает')]),
  sec('panel', 'Дополнительные возможности', 'Включённая возможность получает строку в меню «Улучшения» плеера. Выключенная не работает и не нагружает компьютер, её настройки сохраняются.', [
    "        { key: 'btn.vx', type: 'bool', def: true, live: true, needs: 'on', label: 'Картинка' },",
    it('gFine', 'Тонкая настройка', see=False, hint='Мелкие настройки, разницу видно редко. Выключено: действуют заводские значения, ваши сохраняются.'),
    it('gHdr', 'HDR', see=False, hint='Блики и огонь ярче белого. Нужен экран с HDR. Выключено: HDR не работает, ⌥H молчит.'),
    it('gHfx', 'Эффекты HDR', 'gHdr', see=False, hint='Полосы, ореолы, лучи. Часть портит кадр. Работают только с HDR.'),
    it('gSmooth', 'Плавность', see=False, hint='Достраивает кадры, движение плавнее. Сильно нагружает видеокарту. Выключено: ⌥M молчит.'),
    it('gNets', 'Нейросети и зоны', see=False, hint='Почти не видно, нагрузка заметная. Для опытов.'),
    it('gAnime', 'Аниме', see=False),
    it('gExtra', 'Экстра', see=False, hint='Киношные стили, «Глубина» и цвет кадра. «Авто» работает и без неё.'),
    ], ''),
  sec('more', 'Картинка: ещё', '', [it('ml', 'Объём'), it('volume', 'Объём: сила', 'ml'), it('degrain', 'Убирать зерно'), it('degrainK', 'Убирать зерно: сила', 'degrain', find='насколько убирать'), it('degrainDust', 'Пыль и царапины', 'degrain'), it('dehazeOn', 'Убирать дымку'), it('dehaze', 'Дымка: сила', 'dehazeOn'),
    it('tone', 'Свет и контраст'), it('bgamma', 'Яркость', 'tone', **SIGNED), it('bcontrast', 'Контраст', 'tone', **SIGNED), it('bsat', 'Насыщенность', 'tone', **SIGNED),
    it('scaler', 'Увеличение', hint='Как растянуть видео на весь экран. Чем резче, тем больше нагрузка.', type='choice', warn=[1, 'gFine', 'Для «Среднего» включите «Тонкую настройку»'], options=[[0, 'Как в браузере'], [1, 'Среднее (бикубическое)'], [2, 'Чёткое (Lanczos)'], [4, 'Самое резкое (RAVU)']]),
    it('grain', 'Добавить зерно')], ON, True),
  sec('fine', 'Тонкая настройка', 'Эти настройки меняют картинку мало.', [it('radius', 'Размер деталей у «Чёткости»', type='choice', options=[[0, 'Мелкие'], [1, 'Средние'], [2, 'Крупные']]),
    it('sharpMode', 'Вид резкости', type='choice', options=[[0, 'Обычная'], [1, 'Сильная']]), it('fineOn', 'Фактура'), it('fine', 'Фактура: сила', 'fineOn'),
    it('chroma', 'Чёткие границы цвета'), it('chromaK', 'Границы цвета: сила', 'chroma'), it('deband', 'Убирать ступеньки на градиентах'), it('scalerK', 'Сила способа увеличения'),
    it('snap', 'По точкам экрана'), it('pf', 'Учитывать фильтры сайта'), it('bypass', 'Без обработки показывать само видео')], "[{ on: 'on' }, { on: 'gFine', why: 'Сначала включите «Тонкая настройка» в разделе «Дополнительные возможности»' }]", True),
  sec('hdr', 'HDR', 'Блики, лампы и огонь ярче белого. Нужен экран с HDR.', [it('hdr', 'HDR для бликов и огня'), it('hdrStr', 'Блики', 'hdr'), it('hdrFire', 'Огонь и вспышки', 'hdr'), it('hdrGlow', 'Свечение', 'hdr'),
    it('hdrCeil', 'Предел яркости', 'hdr', min=15, max=40, unit='', div=10), it('hdrZone', 'Не трогать субтитры', 'hdr'), it('hdrCs', 'Темнее вокруг огня', 'hdr'),
    it('hdrSnd', 'Вспышка по звуку', 'hdr'), it('hdrSplit', 'Шторка: слева без HDR', 'hdr'), it('hdrIdle', 'Отдыхать без огня и бликов', 'hdr')], "[{ on: 'on' }, { on: 'gHdr', why: 'Сначала включите «HDR» в разделе «Дополнительные возможности»' }]", True),
  sec('film', 'Эффекты HDR', 'Часть эффектов портит кадр.', [it('xStreak', 'Полосы от огней'), it('xStreakV', 'Полосы: сила', 'xStreak'), it('xStreakL', 'Полосы: длина', 'xStreak'),
    it('xBloom', 'Ореол взрыва'), it('xBloomV', 'Ореол: сила', 'xBloom'), it('xRays', 'Лучи'), it('xRaysV', 'Лучи: сила', 'xRays'), it('xRaysL', 'Лучи: длина', 'xRays'),
    it('xAfter', 'След искр'), it('xAfterL', 'След: длина', 'xAfter'), it('xHeat', 'Жар огня'), it('xHeatV', 'Жар: сила', 'xHeat'), it('xDirt', 'Грязная линза'), it('xDirtV', 'Линза: сила', 'xDirt'),
    it('hdrPre', 'Темнее перед ударом')],
    "[{ on: 'on' }, { on: 'gHfx', why: 'Сначала включите «Эффекты HDR» в разделе «Дополнительные возможности»' }, { on: 'hdr', why: 'Сначала включите «HDR для бликов и огня»' }]", True),
  sec('smooth', 'Плавность', 'Кадры достраиваются до частоты экрана.', [plain(it('frc', 'Качество', type='choice', options=FRC), FRC, [1, 3, 4, 5]),
    it('frcClean', 'Чистота вместо плавности', SMOOTH, step=5), plain(it('frcFps', 'Частота', SMOOTH, type='choice', options=FPS), FPS, [48]),
    it('frcAdj', 'Сдвиг звука, мс', SMOOTH, min=-60, max=60, unit=''), it('gSmoothX', 'Все настройки плавности', see=False)],
    "[{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность» в разделе «Дополнительные возможности»' }]", True),
  '      ...(%s ? [\n' % ALL_SMOOTH + sec('rife', 'Плавность: для опытов', '', [it('frcChaos', 'Не достраивать хаотичные сцены', SMOOTH), "        { key: 'rife', type: 'view', see: true, label: 'Загрузка моделей', hint: 'Скачивается кнопкой в панели плеера «Плавность».' },", it('rfDs', 'Разрешение сети', RIFE, type='choice', options=[[0, 'По уровню'], [4, '1/4'], [2, '1/2'], [1, 'Полное']]),
    it('tlPct', 'Куски: доля кадра', TILES, type='choice', options=[[2, '2%'], [5, '5%'], [10, '10%'], [20, '20%']])], "[{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность» в разделе «Дополнительные возможности»' }]", True, move=" with: 'gSmooth', into: 'check',") + '      ] : []),\n',
  sec('anime', 'Аниме', 'Нейросети Anime4K для рисованного кадра.', [
    it('aWhen', 'Включать', type='choice', options=[[0, 'Выкл'], [1, 'Само на аниме'], [2, 'Всегда']]),
    it('amode', 'Режим', type='choice', options=[[1, 'A: мыльное и старое, большинство 1080p'], [2, 'B: почти чистое, большинство 720p']]),
    it('asize', 'Размер сети', type='choice', options=[[0, 'Авто'], [1, 'S'], [2, 'M'], [3, 'L'], [4, 'VL'], [5, 'UL']])],
    "[{ on: 'on' }, { on: 'gAnime', why: 'Сначала включите «Аниме» в разделе «Дополнительные возможности»' }]", True),
  sec('extra', 'Экстра', 'Объём, цвет и стили поверх ваших настроек.', [
    it('eOn', 'Включена', see=False),
    it('eStyle', 'Стиль', 'eOn', type='choice', options=[[i, n] for i, n in enumerate(['Нет'] + re.findall(r"\{ name: '([^']+)'", read('addons/picture/styles-data.js')))]),
    it('eStyleK', 'Сила стиля', 'eOn'), it('ePlans', 'Глубина', 'eOn'), it('eEye', 'Глаз', 'eOn'), it('eHdr', 'HDR из кадра', 'eOn'),
    it('eDense', 'Плотность', 'eOn'), it('eApart', 'Цвет врозь', 'eOn'), it('eTone', 'Тонирование', 'eOn'), it('eGrab', 'Забрать цвет', 'eOn')],
    "[{ on: 'on' }, { on: 'gExtra', why: 'Сначала включите «Экстра» в разделе «Дополнительные возможности»' }]", True),
  sec('srnet', 'Нейросеть чёткости ×2', 'Для опытов. Дорисовывает мелкие детали, когда экран крупнее видео.', [
    it('sr', 'Сеть', type='choice', options=[[0, 'Выключена'], [1, 'Маленькая'], [2, 'Большая']]),
    it('srPct1', 'Сколько кадра (маленькая)', SR1), it('srPct2', 'Сколько кадра (большая)', SR2),
    it('srMix', 'Сила сети', SRW, step=5), it('srSharp', 'Резкость рядом с сетью', SRW, step=5), it('srAuto', '«Авто»: держать долю', SRW),
    it('srSplit', 'До / после', SRW), it('srTiles', 'Показать куски', SRW)],
    "[{ on: 'on' }, %s]" % SR_WHY, True),
  sec('zones', 'Нейросети и зоны', 'Почти не видно, нагрузка заметная.', [it('zn', 'Резкость по зонам'), it('znStr', 'Зоны: сила', 'zn'), it('zb', 'Задний план'), it('zbStr', 'Задний план: сила', 'zb'),
    it('nnFire', 'Нейросеть на огне'), it('nnBlik', 'Нейросеть на бликах', 'nnFire'), it('nnText', 'Нейросеть на тексте'), it('nnFace', 'Нейросеть на лицах'), it('nnUL', 'Мощная сеть'), it('nnBig', 'До 30% кадра')],    "[{ on: 'on' }, { on: 'gNets', why: 'Сначала включите «Нейросети и зоны» в разделе «Дополнительные возможности»' }]", True),
  sec('menu', 'Что ещё показывать в меню плеера', '', [view('stat', 'Строка состояния в панелях'), view('reset', 'Кнопка «Сбросить»')], ON, True),
  sec('check', 'Для проверки', 'Для обычного просмотра не нужно.', [
    it('hdrMask', 'Показать, что стало ярче', HFX), it('hdrRing', 'Записывать для пометок', HFX),
    it('frcDbg', 'Показать расчёт движения', MOTION, type='choice', options=[[i, n] for i, n in enumerate(['Выключено', 'Векторы', 'Доверие', 'Кандидат', 'Маска', 'Куски'])]),
    it('znDbg', 'Показать зоны', NETS, type='choice', options=[[0, 'Выключено'], [1, 'Зоны'], [2, 'Разница ×8']]),
    it('nums', 'Показывать числа в панелях', see=False),
    it('frcVec', 'Точные векторы', MOTION), it('frcHalf', 'Подробный расчёт', MOTION),
    it('tlF32', 'Куски: точность f32', CHUNKS), it('tlMode', 'Куски: запуск сети', CHUNKS, type='choice', options=[[0, 'Один на пару кадров'], [1, 'Для каждого кадра']]),
    it('tlPred', 'Куски: выбирать по прошлой паре', CHUNKS)], '', True, True),
])
schema = """{
    id: 'player-picture', picture: true, icon: 'M12 3l2.200 6.800L21 12l-6.800 2.200L12 21l-2.200-6.800L3 12l6.800-2.200z', order: 5.2, when: %s,
    shared: [%s, %s],
    sections: [
%s    ],
  }""" % (L.ADDON_WHEN, L.KP_HOSTS, L.NATIVE_PAGES, sections)
# модели по кнопке: запрос идёт из мира расширения (CSP сайта на него не действует), адреса вшиты, страница называет только id
HOSTS = ['raw.githubusercontent.com', 'huggingface.co']
_models = read('addons/picture/models.js')
MODEL_URLS = {
    **{i: L.MODEL_BASE + name for i, (name, _) in L.MODELS.items()},
    'depth': re.search(r"url: \(\) => '(https://huggingface[^']+)'", _models).group(1),
}
assert L.MODEL_BASE in _models and all(name in _models and sha in _models for name, sha in L.MODELS.values()), 'models.js и rikilib.MODELS разошлись'
fetcher = L.limit_xhr(HOSTS) + '\nconst MODEL_URLS = %s;\n' % js(MODEL_URLS) + read('addons/picture/models-bridge.js')
head = L.header(NAME, 'riki.player.picture', VERSION,
  'Дополнение к Плееру: резкость, цвет и масштабирование на видеокарте. Отдельно включаются HDR для огня и бликов, плавное движение и эксперименты. ⌥E вкл/выкл, ⌥C шторка, ⌥H HDR, ⌥M плавность. Нужен WebGPU. После установки один раз откройте настройки: ' + L.PAGE,
  L.player_matches(), grants=['GM_xmlhttpRequest'], connects=HOSTS, inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = "%s: собрано tools/build-player-picture.py из kinopub-vx %s; не править руками. Без «Плеера» ничего не делает." % (NAME, ver(src))
runner = """
let LIFE = null;
rikiAddon(R, { api: %d, title: 'Картинка', icon: 'picture', parts: [
  { name: 'Anime4K 4.0.1', url: 'https://github.com/bloc97/Anime4K', author: 'bloc97', licence: 'MIT', use: 'делает чётче аниме' },
  { name: 'LiveActionSR-2x', url: 'https://huggingface.co/PianoNic/LiveActionSR-2x', author: 'PianoNic', licence: 'MIT', use: 'делает чётче фильмы' },
  { name: 'RIFE 4.25', url: 'https://github.com/hzwer/Practical-RIFE', author: 'hzwer, Practical-RIFE', licence: 'MIT', use: 'достраивает кадры для плавного движения' },
  { name: 'Depth Anything V2 Small', url: 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf', author: 'Depth Anything', licence: 'Apache-2.0', use: 'определяет, что в кадре ближе, для «Глубины»' },
  { name: 'FidelityFX RCAS', url: 'https://github.com/GPUOpen-Effects/FidelityFX-FSR', author: 'AMD', licence: 'MIT' },
  { name: 'Adaptive Sharpen', url: 'https://github.com/bacondither/Adaptive-sharpen', author: 'bacondither', licence: 'BSD-2-Clause' },
  { name: 'RAVU-Lite', url: 'https://github.com/bjin/mpv-prescalers', author: 'bjin', licence: 'LGPL-3.0-or-later' },
  { name: 'onnxruntime-web', url: 'https://github.com/microsoft/onnxruntime', author: 'Microsoft', licence: 'MIT' },
], key: 'on', buttons: [['btn.vx', '.up-row-a-vx']], run(life) { LIFE = life; run('vx'); } });
""" % L.CONTRACT[1]
L.write('player-picture.user.js', L.bundle(head, comment, schema, [('vx', vx)], runner, early=L.early_exit(L.KRASVIEW), frame=L.FRAME, prelude=L.addon_js(), init=fetcher,
        page=dict(keys=['settings3'], reload=True), window=True))
