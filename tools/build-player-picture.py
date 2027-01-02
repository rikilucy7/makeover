#!/usr/bin/env python3
"""Собирает dist/player-picture.user.js «Плеер: картинка»: доп к «Плееру» из kinopub-vx целиком. Запуск: python3 tools/build-player-picture.py"""
import re
import rikilib as L
from rikilib import read, rep, ver, js

VERSION = '1.8.4'
NAME = 'Плеер: картинка'
UPDATE_URL = DOWNLOAD_URL = L.update_url('player-picture.user.js')

src = read('addons/picture/index.js')
vx = L.addon_module(src)
vx = vx.replace("(function () {\n  'use strict';\n", "(function () {\n  'use strict';\n" + L.OWN_BRIDGE, 1)
vx = rep(vx, "UW.__vxFrc = { lagMs: v, level: S.smooth };", "ownBridge('__vxFrc', { lagMs: v, level: S.smooth });")
vx = rep(vx, "if (hdrMq) hdrMq.addEventListener?.('change', () => { syncUi(); kick(); });", "if (hdrMq) LIFE.listen(hdrMq, 'change', () => { syncUi(); kick(); });")
vx = rep(vx, "  const save = () => {", "  let muteSave = false;\n  const save = () => { if (muteSave) return;")
vx = rep(vx, "  if ((saved.hdrV | 0) < 3) {", "  if (saved.hdrV !== undefined && (saved.hdrV | 0) < 3) {")   # одно поле со страницы настроек = не старая версия
# доп выключили, пока собирались шейдеры
vx = rep(vx, "try { g = await getGpu(); } finally { attaching = null; }", "try { g = await getGpu(); } finally { attaching = null; }\n    if (!LIFE.live) return;")
vx = L.before_end(vx, '\n' + read('addons/picture/as-addon.js'))

d = L.defaults(src)

MAIN = ('pilot', 'pilotK', 'detail', 'sharp', 'shadows', 'vibrance', 'gHdr')      # «Только главное» в панелях плеера
view = lambda k, label: "        { key: '%s', type: 'view', see: true, label: %s }," % (k, js(label))


def it(k, label, needs='on', hint='', key=None, **kw):
    v = d[k]
    if not key and not kw.get('hidden'): kw = {'see': True, **({'main': True} if k in MAIN else {}), **kw}      # есть и в панели плеера (key = общий выключатель сверху, его не скрыть)
    t = kw.pop('type', 'bool' if isinstance(v, bool) else 'range')
    if t == 'range': kw = {'min': 0, 'max': 100, 'unit': '%', **kw}
    f = ', '.join('%s: %s' % (a, js(b)) for a, b in kw.items())
    cond = needs if needs.startswith('{') or needs.startswith('[') else ''
    return "        { key: %s, gm: 'settings3', path: %s, type: '%s', def: %s, live: true, %s, label: %s%s%s }," % (js(key or k), js(k), t, js(v), 'when: ' + cond if cond else "needs: '%s'" % needs, js(label), ', hint: ' + js(hint) if hint else '', ', ' + f if f else '')


# хранится и переносится, но строкой нигде не рисуется
stored = lambda k, **kw: it(k, '', hidden=True, **kw)
# раздел = страница окна настроек (page); разделы с одним page ложатся на одну страницу под своими заголовками
sec = lambda sid, title, page, rows, fold=False, quiet=False: "      { id: '%s', title: %s, page: %s,%s items: [\n%s\n      ] },\n" % (sid, js(title), js({'id': page[0], 'title': page[1]}), (' fold: true,' if fold else '') + (' quiet: true, more: true,' if quiet else ''), '\n'.join(rows))
both = lambda *a: '[%s]' % ', '.join(["{ on: 'on' }", *a])
# условие, без которого строки нет вовсе
only = lambda k, eq=None: "{ on: '%s',%s hide: true }" % (k, '' if eq is None else ' eq: %d,' % eq)
manual = only('pilot', 0)      # ручной бегунок: при «Авто» его нет
gate = lambda *keys: both(*map(only, keys))
SIGNED = dict(min=-100, max=100, unit='')
FPS = [[0, 'Как у экрана'], [60, '60'], [30, '30']]
SMOOTH = ('gSmooth', 'smooth')
HDR = ('gHdr', 'hdr')
HFX = (*HDR, 'gHfx')
EXTRA = ('gExtra', 'eOn')
KNOB = both(*map(only, EXTRA), manual)      # при «Авто» ручки «Стили» не действуют
# строка эффекта с его силой и прочим: они видны, пока он включён
fx = lambda gates, k, label, hint, *parts: [it(k, label, gate(*gates), hint=hint)] + [it(pk, pl, gate(*gates, k)) for pk, pl in parts]
PAGES = dict(main=('main', 'Основное'), color=('color', 'Свет и цвет'), clean=('clean', 'Зерно'), smooth=('smooth', 'Плавность'),
             anime=('anime', 'Аниме'), hdr=('hdr', 'HDR'), extra=('extra', 'Стили'), menu=('menu', 'Прочее'))
sections = ''.join([
  sec('main', 'Основное', PAGES['main'], [
    "        { key: 'on', type: 'bool', def: true, live: true, label: 'Включена', hint: 'Выключено: кнопки и обработка пропадают целиком.' },",
    it('on', 'Улучшать картинку', key='pic', main=True),
    it('pilot', 'Настройка картинки', hint='«Авто» само ставит чёткость, тени, цвет, свет и объём.', type='choice', options=[[0, 'Вручную'], [1, 'Авто']]),
    it('pilotK', 'Авто: сила', both(only('pilot', 1)), max=150, step=5),
    it('detail', 'Чёткость', both(manual), hint='Крупные детали и контуры.'),
    it('sharp', 'Резкость', both(manual), hint='Мелкие детали: волосы, ткань, буквы.'),
    it('shadows', 'Тени', both(manual)),
    it('vibrance', 'Живые цвета', both(manual)),
    it('auto', 'Учитывать сцену', both(manual), hint='Тени и чёткость подстраиваются под тёмные и светлые кадры.')]),
  sec('color', 'Свет и цвет', PAGES['color'], [
    it('bgamma', 'Яркость', both(manual), **SIGNED), it('bcontrast', 'Контраст', both(manual), **SIGNED), it('bsat', 'Насыщенность', both(manual), **SIGNED),
    it('volume', 'Объём', both(manual), hint='Кадр выглядит объёмнее.'),
    it('dehaze', 'Убирать дымку', hint='Для тумана и дымки. Сильно меняет картинку.')]),
  sec('clean', 'Зерно', PAGES['clean'], [
    it('degrain', 'Убирать зерно', hint='Для старых зернистых фильмов. Тяжело для видеокарты.'),
    it('degrainK', 'Убирать зерно: сила', gate('degrain'), find='насколько убирать'),
    it('degrainDust', 'Пыль и царапины', gate('degrain'), hint='Соринки старой плёнки. Не работает вместе с HDR и «Плавностью».'),
    it('grain', 'Добавить зерно', hint='Мелкий шум: прячет ступеньки на градиентах.')]),
  sec('smooth', 'Плавность', PAGES['smooth'], [
    it('gSmooth', 'Плавность', see=False, hint='Нейросеть достраивает кадры, движение плавнее. Сильно грузит видеокарту. Нейросеть (11 МБ) скачивается в плеере.', sets=dict(key='smooth')),
    stored('smooth'),
    it('frcFps', 'Частота', gate(*SMOOTH), type='choice', options=FPS),
    it('frcAdj', 'Сдвиг звука, мс', gate(*SMOOTH), min=-60, max=60, unit=''),
    it('frcBlur', 'Смаз на быстрых руках', gate(*SMOOTH), hint='Размывает вдоль движения там, где сеть не уверена.'),
    it('frcStep', 'Отладка плавности', gate(*SMOOTH), hint='Во время фильма видно, достраиваются ли кадры. На паузе их можно листать стрелками ← →.')]),
  sec('anime', 'Аниме', PAGES['anime'], [
    it('gAnime', 'Аниме', see=False, hint='Нейросети для рисованного кадра: чище линии.', sets={'key': 'aWhen', 'def': 1}),
    it('aWhen', 'Включать', gate('gAnime', 'aWhen'), hint='«Само на аниме» узнаёт рисованное по кадрам, обычно за полминуты. Плавные и нарисованные на компьютере мультфильмы может пропустить, тогда включите «Аниме» в «Улучшениях»: запомнится для фильма или всего сериала.', type='choice',options=[[0, 'Выкл'], [1, 'Само на аниме'], [2, 'Всегда']], unlisted=0),
    it('amode', 'Вид фильма', gate('gAnime', 'aWhen'), hint='Мыльный и старый: большинство 1080p. Почти чистый: большинство 720p.', type='choice', options=[[1, 'Мыльный и старый'], [2, 'Почти чистый']]),
    it('asize', 'Размер нейросети', gate('gAnime', 'aWhen'), hint='Чем больше номер, тем чище линии и тяжелее.', type='choice', options=[[0, 'Авто'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']])]),
  sec('hdr', 'HDR', PAGES['hdr'], [
    it('gHdr', 'HDR', see=False, main=True, hint='Блики и огонь ярче белого. Нужен экран с HDR. ⌥H.', sets=dict(key='hdr')),
    stored('hdr'),
    it('hdrStr', 'Блики', gate(*HDR), hint='Лампы, искры, отблески.'), it('hdrFire', 'Огонь и вспышки', gate(*HDR)), it('hdrGlow', 'Свечение', gate(*HDR), hint='Мягкий свет вокруг ярких мест.'),
    it('hdrCeil', 'Предел яркости', gate(*HDR), hint='Во сколько раз ярче белого.', min=15, max=40, unit='', div=10), it('hdrZone', 'Не трогать субтитры', gate(*HDR)),
    it('hdrCs', 'Темнее вокруг огня', gate(*HDR), hint='Огонь кажется ярче.'), it('hdrSnd', 'Вспышка по звуку', gate(*HDR), hint='Ярче, если слышен удар. Нужен «Плеер: звук».'),
    it('hdrSplit', 'Шторка: слева без HDR', gate(*HDR)), it('hdrIdle', 'Отдыхать без огня и бликов', gate(*HDR), hint='Бережёт видеокарту, картинку не меняет.')]),
  sec('film', 'Эффекты', PAGES['hdr'], [
    it('gHfx', 'Эффекты HDR', gate(*HDR), see=False, hint='Полосы, ореолы, лучи. Часть портит кадр.'),
    *fx(HFX, 'xStreak', 'Полосы от огней', '', ('xStreakV', 'Полосы: сила'), ('xStreakL', 'Полосы: длина')),
    *fx(HFX, 'xBloom', 'Ореол взрыва', '', ('xBloomV', 'Ореол: сила')),
    *fx(HFX, 'xRays', 'Лучи', 'Бывает серая муть даже днём.', ('xRaysV', 'Лучи: сила'), ('xRaysL', 'Лучи: длина')),
    *fx(HFX, 'xAfter', 'След искр', 'Бывают рваные края у огня.', ('xAfterL', 'След: длина')),
    *fx(HFX, 'xHeat', 'Жар огня', 'Почти не видно.', ('xHeatV', 'Жар: сила')),
    *fx(HFX, 'xDirt', 'Грязная линза', 'Пятна поверх взрыва.', ('xDirtV', 'Линза: сила')),
    it('hdrPre', 'Темнее перед ударом', gate(*HFX), hint='Может мигать там, где вспышки нет.')]),
  sec('extra', 'Стили', PAGES['extra'], [
    it('gExtra', 'Стили', see=False, hint='Киношные стили, глубина и цвет поверх ваших настроек.', sets=dict(key='eOn')),
    stored('eOn'), stored('eGrabHas'),
    it('eStyle', 'Стиль', gate(*EXTRA), type='choice', options=[[0, 'Без стиля']] + [[int(i), n] for i, n in re.findall(r"\{ id: (\d+), name: '([^']+)'", read('addons/picture/styles-data.js'))]),
    it('eStyleK', 'Сила стиля', gate(*EXTRA, 'eStyle')),
    it('ePlans', 'Глубина', KNOB, hint='Ближнее ярче, дальнее спокойнее. Сначала скачайте модель в панели «Стили».'), it('eEye', 'Глаз', KNOB, hint='Плотнее контраст, живее цвет.'),
    it('eHdr', 'HDR из кадра', KNOB, hint='Тени выше, света мягче. HDR-экран не нужен.'), it('eDense', 'Плотность', KNOB, hint='Яркие цвета плотнее.'),
    it('eApart', 'Цвет врозь', KNOB, hint='Разные цвета расходятся дальше.'), it('eTone', 'Тонирование', KNOB, hint='Тени в холодный, света в тёплый.'),
    it('eGrab', 'Забрать цвет', both(*map(only, EXTRA), manual, only('eGrabHas')), hint='Тянет фильм к запомненному кадру.')]),
  sec('other', 'Прочее', PAGES['menu'], [
    it('scaler', 'Увеличение', hint='Для экрана больше видео. Чем резче, тем тяжелее.', type='choice', options=[[0, 'Обычное'], [2, 'Чёткое'], [4, 'Резкое']]),
    it('split', 'Шторка: слева оригинал'),
    it('autoEase', 'Облегчать, если не успевает', hint='Временно убирает тяжёлое, настройки не меняются.'),
    ]),
  sec('menu', 'Меню', PAGES['menu'], [
    "        { key: 'btn.vx', type: 'bool', def: true, live: true, needs: 'on', label: 'Кнопка «Картинка» в «Улучшениях»' },",
    view('stat', 'Строка состояния в панелях'), view('reset', 'Кнопка «Сбросить»')]),
  sec('check', 'Для проверки', PAGES['menu'], [
    it('hdrMask', 'Показать, что стало ярче', gate(*HFX)), it('hdrRing', 'Записывать для пометок', gate(*HFX)),
    it('nums', 'Показывать числа в панелях', see=False)], True, True),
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
  { name: 'RIFE 4.25', url: 'https://github.com/hzwer/Practical-RIFE', author: 'hzwer, Practical-RIFE', licence: 'MIT', use: 'достраивает кадры для плавного движения' },
  { name: 'RIFE-Next', url: 'https://github.com/playeriv65/RIFE-Next', author: 'playeriv65', licence: 'MIT', use: 'достраивает кадры спокойных сцен и уточняет движение по полным кадрам' },
  { name: 'Depth Anything V2 Small', url: 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf', author: 'Depth Anything', licence: 'Apache-2.0', use: 'определяет, что в кадре ближе, для «Глубины»' },
  { name: 'FidelityFX RCAS', url: 'https://github.com/GPUOpen-Effects/FidelityFX-FSR', author: 'AMD', licence: 'MIT' },
  { name: 'RAVU-Lite', url: 'https://github.com/bjin/mpv-prescalers', author: 'bjin', licence: 'LGPL-3.0-or-later' },
], key: 'on', buttons: [['btn.vx', '.up-row-a-vx']], run(life) { LIFE = life; run('vx'); } });
""" % L.CONTRACT[1]
L.write('player-picture.user.js', L.bundle(head, comment, schema, [('vx', vx)], runner, early=L.early_exit(L.KRASVIEW), frame=L.FRAME, prelude=L.addon_js(), init=fetcher,
        page=dict(keys=['settings3'], reload=True), window=True))
