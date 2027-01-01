#!/usr/bin/env python3
"""Собирает dist/player.user.js «Плеер» (Kinopub и Krasview). Картинка и звук отдельными допами.
Сам плеер: готовый файл в src/vendor/player/ (обновляется tools/vendor-player.py, руками не править). Здесь: шапка, пункты страницы
настроек, сторона хоста (src/player/host/) и адаптеры сайтов (src/player/adapters/).
Запуск: python3 tools/build-player.py
Стенд: вместе с RIKI_PUBLISH и RIKI_DIST переменная RIKI_PLAYER_ADAPTERS=<файл> подменяет адаптеры проверочными."""
import json, os, pathlib
import rikilib as L
from rikilib import read, rep, ver, js

VERSION = '4.0.0'
NAME = 'Плеер'
UPDATE_URL = DOWNLOAD_URL = L.update_url('player.user.js')   # адрес публикации: L.PUBLISH

vendor = (L.SRC / 'vendor/player/standalone.js').read_text(encoding='utf-8')
claim = (L.SRC / 'vendor/player/claim.js').read_text(encoding='utf-8')
source = json.loads((L.SRC / 'vendor/player/source.json').read_text(encoding='utf-8'))

# «Кадр» в настройках отдельным выключателем прячет и свою кнопку
buttons = L.BUTTONS + [('kf', 'Кадр: полосы и подсветка')]
btn = ',\n        '.join("{ key: 'btn.%s', type: 'bool', def: %s, live: true,%s label: %s }" % (k, js(k not in L.HIDDEN_BUTTONS), " needs: 'frame'," if k == 'kf' else '', js(l)) for k, l in buttons)
# умолчания «Кадра»: те же, что у плеера
fd = {'zoom': True, 'mode': 'bars', 'maxCrop': 10, 'extra': 100, 'ambi': True, 'cont': False, 'soft': True, 'adapt': True, 'bright': 20,
      'blur': 30, 'fall': 60, 'spill': True, 'spillK': 30, 'motion': True, 'seam': False, 'seamW': 3}
def kf(k, label, needs, hint='', **kw):     # пункт «Кадра»: значение лежит в его родном объекте settings
    v = fd[k]; t = 'bool' if isinstance(v, bool) else kw.pop('type', 'range')
    f = ''.join(', %s: %s' % (a, js(b)) for a, b in kw.items())
    cond = 'when: ' + needs if needs.startswith('{') else "needs: '%s'" % needs
    return "        { key: 'kf.%s', gm: 'settings', path: '%s', type: '%s', def: %s, live: true, see: true, %s, label: %s%s%s }," % (k, k, t, js(v), cond, js(label), ', hint: ' + js(hint) if hint else '', f)


frame = '\n'.join([
    kf('mode', 'Как убирать полосы', 'zoom', type='choice', options=[['bars', 'Убрать полосы'], ['fill', 'Заполнить экран']]),
    kf('maxCrop', 'Обрезать по краям не больше', 'zoom', min=0, max=40, unit='%'),
    kf('extra', 'Увеличить ещё', 'zoom', min=100, max=150, unit='%'),
    "        { key: 'ambi', gm: 'settings', path: 'ambi', type: 'bool', def: %s, live: true, needs: 'frame', see: 'kf.ambi', main: true, label: 'Подсветка вокруг кадра' }," % js(fd['ambi']),
    kf('bright', 'Яркость подсветки', 'ambi', min=0, max=100, unit='%', main=True),
    kf('blur', 'Размытие', 'ambi', min=10, max=120, unit=' px'),
    kf('cont', 'Продолжение кадра', 'ambi', 'Картинка продолжается за край и дальше расплывается.'),
    kf('fall', 'Как быстро гаснет к краю', 'kf.cont', min=0, max=100, unit='%'),
    kf('motion', 'Движение в полосах', 'kf.cont', 'Подсветка смещается вслед за камерой.'),
    kf('soft', 'Мягкая, как на YouTube', 'ambi'),
    kf('adapt', 'Тусклее в тёмных сценах', 'ambi'),
    kf('spill', 'Свет от ярких мест', 'ambi', 'Окна, лампы и взрывы светят в соседнюю полосу.'),
    kf('spillK', 'Сила света', 'kf.spill', min=0, max=100, unit='%'),
    kf('seam', 'Плавный переход от кадра к подсветке', 'ambi', 'Край кадра переходит в подсветку без резкой линии, но сам край фильма темнеет.'),
    kf('seamW', 'Ширина перехода', 'kf.seam', min=0, max=8, unit='%')])
# по наведению на плеер, до «Играть»: на Krasview начало фильма (обычно до 1–2 МБ), на Kinopub по умолчанию только плейлисты
prewarm_kv = "{ key: 'prewarm.krasview', gm: 'hoverPrewarm:krasview', type: 'bool', def: true, needs: 'krasview', label: 'Готовить видео, когда навели курсор на плеер', hint: 'Начало фильма скачивается, когда курсор задержался на плеере, ещё до «Играть». Запуск быстрее, обычно до 1–2 МБ тратится и без просмотра.' },"
prewarm_kp = "{ key: 'prewarm.kinopub', gm: 'hoverPrewarm:kinopub', type: 'choice', def: 'prepare', needs: 'kinopub', label: 'Когда курсор на плеере, ещё до «Играть»', hint: '«Только подготовка» берёт списки кусков, это несколько килобайт. «Скачивать начало фильма» может занять несколько мегабайт.', options: [['off', 'Выключено'], ['prepare', 'Только подготовка'], ['full', 'Скачивать начало фильма']] },"
schema = """{
    id: 'player', icon: 'M7 4.500v15l12.500-7.500z', order: 5, was: ['krasview-player', 'kinopub-player', 'player-2'], provides: { api: %s },
    roles: [{ id: 'kinopub-player', title: 'Плеер на Kinopub', rank: 3, on: 'kinopub' }, { id: 'krasview-player', title: 'Плеер на Krasview', rank: 3, on: 'krasview' }],
    shared: [%s, %s],
    sections: [
      { id: 'look', title: 'Вид', items: [
        { key: 'theme', gm: 'theme', type: 'choice', def: 'gold', live: true, label: 'Тема плеера', find: 'золотая, цвета, светлая, оформление', hint: 'Все цвета плеера разом: панель, меню, обложка, акцент. Фильм не прерывается.',
          options: [['gold', 'Золотая'], ['ice', 'Ледяная'], ['paper', 'Светлая']] },
        { key: 'bar', gm: 'bar', type: 'choice', def: 'normal', live: true, label: 'Толщина полосы', options: [['thin', 'Тонкая'], ['normal', 'Обычная'], ['thick', 'Толстая']] },
        { key: 'barFrames', gm: 'barFrames', type: 'bool', def: true, live: true, label: 'Кадр над полосой', find: 'превью, миниатюры, перемотка', hint: 'Ведёте по полосе перемотки и видите, что в этом месте фильма. Работает на Kinopub.' },
      ] },
      { id: 'control', title: 'Управление', items: [
        { key: 'wheel', gm: 'wheel', type: 'choice', def: 'quarter', live: true, label: 'Громкость колесом', find: 'мышь, прокрутка', hint: 'Где колесо меняет громкость. В остальных местах оно листает страницу, в полном экране работает по всему кадру.',
          options: [['quarter', 'Правая нижняя четверть'], ['half', 'Правая половина'], ['full', 'Весь плеер'], ['off', 'Выключено']] },
        { key: 'wake', gm: 'wake', type: 'choice', def: 80, live: true, label: 'Показывать кнопки от движения мыши', find: 'курсор, панель, задел, случайно, расстояние', hint: 'Сколько провести мышью, чтобы поверх фильма появились кнопки. Случайный толчок их не вызовет.',
          options: [[0, 'Сразу'], [40, 'Чуть провести'], [80, 'Провести немного'], [160, 'Провести подальше']] },
        { key: 'mediaKeys', gm: 'mediaKeys', type: 'bool', def: true, label: 'Кнопки на наушниках и клавиши паузы на клавиатуре' },
        { key: 'awayPause', gm: 'awayPause', type: 'bool', def: false, live: true, label: 'Пауза, когда уходите в другое окно', find: 'фокус, вкладка, свернуть', hint: 'Вернётесь, и фильм продолжится сам. Щелчок в адресную строку или меню браузера тоже ставит паузу.' },
        { key: 'origBtn', gm: 'origBtn', type: 'bool', def: true, live: true, label: 'Кнопки «Как в оригинале» на экране', find: 'оригинал, субтитры, озвучка, шутка, перемотать', hint: 'Отматывает назад, включает оригинальную озвучку и субтитры на двух языках, потом всё возвращает. Клавиша O.' },
        { key: 'origSec', gm: 'origSec', type: 'choice', def: 10, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: 'На сколько отматывают большая кнопка и клавиша O', options: [[5, '5 секунд'], [10, '10 секунд'], [15, '15 секунд'], [20, '20 секунд'], [30, '30 секунд'], [60, '1 минута']] },
        { key: 'origBack', gm: 'origBack', type: 'bool', def: true, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: 'Возвращать озвучку самому', hint: 'Когда фильм дойдёт до места, где вы нажали кнопку. Выключено: вернуть кнопкой в углу кадра.' },
        { key: 'origTop', gm: 'origTop', type: 'bool', def: true, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: субтитры оригинала' },
        { key: 'origRu', gm: 'origRu', type: 'bool', def: true, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: перевод под ними' },
        { key: 'origSubs', gm: 'origSubs', type: 'range', min: 70, max: 250, unit: '%%', def: 100, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: размер субтитров' },
        { key: 'origVoiceOn', gm: 'origVoiceOn', type: 'bool', def: false, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: речь громче', hint: 'Пока идёт отрывок, голоса громче и чётче, остальное чуть тише. Нужен скрипт «Звук».' },
        { key: 'origVoice', gm: 'origVoice', type: 'range', min: 5, max: 100, unit: '%%', def: 50, live: true, when: { on: 'origVoiceOn', eq: true, why: 'Включите «речь громче» выше' }, label: '«Как в оригинале»: насколько громче речь' },
        { key: 'lazy', gm: 'lazy', type: 'bool', def: true, label: 'Загружать видео только после «Играть»', hint: 'Выключено: видео готовится сразу при открытии страницы.' },
        { key: 'loadInfo', gm: 'loadInfo', type: 'bool', def: true, live: true, label: 'Подробности загрузки', find: 'кружок, лоадер, крутится, скорость, буфер', hint: 'Под кружком загрузки: что происходит, сколько скачано, скорость и сколько ещё ждать.' },
        { key: 'ahead', gm: 'ahead', type: 'choice', def: 300, live: true, label: 'Запас фильма вперёд', find: 'буфер, кэш, диск, обрыв, интернет, тормозит', hint: 'Переживает провалы сети. Лежит на диске и стирается сам; при 5 минутах это около 300 МБ в 1080p. При 1 минуте диск не используется.', options: [[60, '1 минута'], [300, '5 минут'], [600, '10 минут']] },
        { key: 'aheadBy', gm: 'aheadBy', type: 'choice', def: 2, live: true, label: 'Во сколько потоков набирать запас', find: 'буфер, параллельно, закачка, скорость', hint: 'Больше потоков: запас набирается быстрее, если сервер отвечает с задержкой. Только на Kinopub. На слабом интернете всегда один.', options: [[1, '1'], [2, '2'], [3, '3']] },
        { key: 'netWarn', gm: 'netWarn', type: 'bool', def: true, live: true, label: 'Показывать проблемы с сетью', find: 'скорость, мбит, нет сети, интернет', hint: 'Строка в углу, когда фильм идёт быстрее, чем скачивается.' },
        { key: 'pausehide', gm: 'pausehide', type: 'bool', def: true, live: true, label: 'Прятать большой значок на паузе' },
        { key: 'timeLeft', gm: 'timeLeft', type: 'bool', def: true, live: true, label: 'Сколько осталось и во сколько закончится' },
        { key: 'hideTime', gm: 'hideTime', type: 'bool', def: false, live: true, label: 'Скрыть время и полосу', find: 'время, полоса, осталось, прошло, длительность', hint: 'Не видно, сколько прошло и сколько осталось. То же самое в плеере: щёлкните по времени, вернуть — «Показать время».' },
        { key: 'peekReturn', gm: 'peekReturn', type: 'choice', def: 'move', live: true, label: 'Меню после настройки картинки', find: 'ползунок, выключатель, прячется, исчезает, яркость, чёткость, субтитры', hint: 'Пока вы меняете картинку, всё остальное уходит с кадра. «Ждёт движения мыши»: можно смотреть сколько угодно и щёлкать выключателем, меню вернётся, когда вы поведёте мышью.', options: [['move', 'Ждёт движения мыши'], ['auto', 'Возвращается само']] },
        { key: 'fps', gm: 'fps', type: 'bool', def: true, live: true, label: 'Сведения о видео в углу', find: 'скрыть, убрать, цифры, инфо, правый верхний угол, fps, гпу, сеть', hint: 'Кадры, качество, сеть и звук. Видны вместе с кнопками; щёлкните по ним, и они останутся. Жёлтая строка: кадры теряются. Выключено: в углу ничего нет.' },
      ] },
      { id: 'subs', title: 'Субтитры', hint: 'Общий вид для обычных субтитров и «Как в оригинале». То же есть в плеере: значок микрофона, «Вид и сдвиг субтитров». Сдвиг там же или клавишами G и H, свой файл — «Открыть файл…» или бросить на плеер.', items: [
        { key: 'subSize', gm: 'subSize', type: 'range', min: 50, max: 250, unit: '%%', def: 100, live: true, label: 'Размер субтитров', find: 'крупнее, мельче, буквы', hint: 'У «Как в оригинале» свой размер.' },
        { key: 'subColor', gm: 'subColor', type: 'choice', def: 'white', live: true, label: 'Цвет субтитров', find: 'жёлтые, серые', options: [['white', 'Белый'], ['soft', 'Мягкий белый'], ['yellow', 'Жёлтый']] },
        { key: 'subBack', gm: 'subBack', type: 'choice', def: 'std', live: true, label: 'Фон субтитров', find: 'плашка, тень, обводка, плохо видно, снег', options: [['std', 'Обычный'], ['half', 'Полупрозрачная плашка'], ['solid', 'Плотная плашка'], ['none', 'Без фона, с обводкой']] },
        { key: 'subPos', gm: 'subPos', type: 'range', min: 0, max: 30, unit: '%%', def: 0, live: true, label: 'Поднять субтитры от низа', find: 'высота, положение' },
      ] },
      { id: 'skip', title: 'Пропуск', hint: 'Заставки и титры в сериалах. Метки: IntroDB (introdb.app) и SkipDB (skipdb.tv), лицензия ODbL. Где меток нет, плеер ищет заставку по звуку, сравнивая с соседней серией (до 40 МБ на серию, а когда заставка уже известна, до 15). Пока в точности метки нет уверенности, вместо прыжка появляется кнопка (Enter).', when: %s, items: [
        { key: 'skip', gm: 'skip', type: 'bool', def: true, live: true, main: true, label: 'Пропуск заставок и титров', find: 'отключить, выключить, пропускать', hint: 'Выключено: ни прыжков, ни кнопок, ни строки «Пропуск» в плеере, и ничего не скачивается.' },
        { key: 'skipIntro', gm: 'skipIntro', type: 'choice', def: 'auto', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Заставка', find: 'пропустить, опенинг, интро', options: [['auto', 'Пропускать автоматически'], ['button', 'Только показывать кнопку'], ['off', 'Не пропускать']] },
        { key: 'skipRecap', gm: 'skipRecap', type: 'choice', def: 'auto', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Пересказ прошлых серий', find: 'пропустить, в прошлых сериях', options: [['auto', 'Пропускать автоматически'], ['button', 'Только показывать кнопку'], ['off', 'Не пропускать']] },
        { key: 'skipCredits', gm: 'skipCredits', type: 'choice', def: 'next', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Титры', find: 'пропустить, следующая серия, сцена после титров', hint: 'В сериале включается следующая серия. Если после титров есть сцена, прыжок будет к ней, в фильмах тоже.', options: [['next', 'Пропускать автоматически'], ['button', 'Только показывать кнопку'], ['off', 'Не пропускать']] },
        { key: 'skipWait', gm: 'skipWait', type: 'choice', def: '3', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Предупреждать перед пропуском', find: 'отсчёт, отменить пропуск', hint: 'Перед прыжком видно, что сейчас будет пропущено: можно отменить.', options: [['0', 'Сразу'], ['2', '2 секунды'], ['3', '3 секунды'], ['5', '5 секунд']] },
      ] },
      { id: 'frame', title: 'Полосы и подсветка', items: [
        { key: 'frame', type: 'bool', def: true, live: true, label: 'Работать с полосами и подсветкой', hint: 'Выключено: кнопка и обработка исчезают целиком.' },
        { key: 'zoom', gm: 'settings', path: 'zoom', type: 'bool', def: %s, live: true, needs: 'frame', see: 'kf.zoom', main: true, label: 'Убирать чёрные полосы увеличением кадра', hint: 'Края фильма по бокам при этом обрезаются. На ходу: ⌥Z (Alt+Z).' },
%s
      ] },
      { id: 'kinopub', title: 'Kinopub', when: %s, items: [
        { key: 'kinopub', gm: 'kp-enabled', type: 'bool', def: true, label: 'Включать Плеер вместо плеера сайта' },
        %s
        { key: 'autonext', type: 'choice', def: 'site', live: true, needs: 'kinopub', label: 'Следующая серия сама', find: 'автопереход, автовоспроизведение', options: [['site', 'Как в настройках сайта'], ['on', 'Включать'], ['off', 'Не включать']] },
      ] },
      { id: 'krasview', title: 'Krasview', items: [
        { key: 'krasview', gm: 'enabled', type: 'bool', def: true, label: 'Включать Плеер вместо плеера сайта' },
        %s
      ] },
      { id: 'cover', title: 'Обложка до запуска', items: [
        { key: 'cover', gm: 'cover', type: 'choice', def: 'dark', live: true, label: 'Вид', options: [['dark', 'Узор'], ['blur', 'Размытый постер']] },
        { key: 'coverLast', gm: 'coverLast', type: 'bool', def: true, label: 'Последний кадр, если фильм не досмотрен', find: 'обложка, продолжить, остановился', hint: 'Вместо узора видно место, где вы остановились. Кадр приглушён, хранится неделю и только в этом браузере.' },
        { key: 'coverTheme', gm: 'coverTheme', type: 'choice', def: 'auto', live: true, label: 'Тема', options: [['auto', 'Как у сайта'], ['dark', 'Тёмная'], ['light', 'Светлая']] },
        { key: 'coverPat', gm: 'coverPat', type: 'choice', def: 'linen', live: true, label: 'Рисунок узора', options: [['linen', 'Лён'], ['cube', 'Куб'], ['velvet', 'Замша'], ['diamond', 'Ромбы'], ['waves', 'Волны'], ['dunes', 'Дюны'], ['facets', 'Грани'], ['leather', 'Кожа'], ['braid', 'Плетёнка']] },
      ] },
      { id: 'buttons', title: 'Кнопки в плеере', fold: true, hint: 'Спрятанная кнопка исчезает только с панели: функция и её клавиши работают. Кнопки дополнений прячутся в их настройках.', items: [
        %s
      ] },
      { id: 'more', title: 'Что ещё показывать в меню плеера', fold: true, items: [
        { key: 'kf.stat', type: 'view', see: true, label: 'Строка состояния' },
        { key: 'kf.reset', type: 'view', see: true, label: 'Кнопка «Сбросить»' },
      ] },
    ],
  }""" % (js(L.CONTRACT), L.KP_HOSTS, L.NATIVE_PAGES, L.KP_WHEN, js(fd['zoom']), frame, L.KP_WHEN, prewarm_kp, prewarm_kv, btn)

head = L.header(NAME, 'riki.player', VERSION,
  'Свой плеер для Kinopub и Krasview: озвучки, качество, субтитры, серии, «до HH:MM (N мин)», кадр без чёрных полос и подсветка. Картинка и звук ставятся отдельными дополнениями. Настройки и свой адрес Kinopub: ' + L.PAGE,
  L.player_matches(), inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = """%s: собрано tools/build-player.py, не править руками.
Сам плеер: версия %s, исходники https://github.com/rikilucy7/parda/tree/%s (src/vendor/player/). Допы подключаются через window.__uniplayer, интерфейс %d–%d.""" % (NAME, source['version'], source['commit'][:12], *L.CONTRACT)
# 3.3.0: «Мягкий шов» по умолчанию выключен. Прежнее true лежало в объекте settings само (он пишется целиком) и попадает в настройки
# со временем 1; кто включал шов сам, у того время настоящее, его не трогаем
# 3.11.3: новые умолчания «Кадра». Прежние значения лежали в объекте settings вместе со всем остальным и попали в настройки со временем 1:
# человек их не выбирал, меняем на новые. Выбранное им самим имеет настоящее время и не трогается
init = """{ const id = 'player/kf.seam', x = R._.doc.items[id]; if (x && x.t === 1 && x.v === true) R._.merge({ [id]: { v: false, t: 2 } }); }
// прежняя галочка «готовить видео» на Kinopub стала выбором из трёх: true = скачивать начало, false = выключено
{ const id = 'player/prewarm.kinopub', x = R._.doc.items[id], old = x && typeof x.v === 'boolean' ? x.v : R.gm('').GM_getValue('hoverPrewarm:kinopub');
  if (typeof old === 'boolean') R._.merge({ [id]: { v: old ? 'full' : 'off', t: ((x && x.t) || 1) + 1 } }); }
for (const [k, was, now] of [['maxCrop', 25, 10], ['cont', true, false], ['bright', 60, 20], ['blur', 50, 30], ['spillK', 60, 30]]) {
  const id = 'player/kf.' + k, x = R._.doc.items[id];
  if (x && x.t === 1 && x.v === was) R._.merge({ [id]: { v: now, t: 2 } });
}
"""
# страница: занять её (маленький файл, сразу), готовый плеер (выполняется при первом обращении, чтобы страницы без фильма его не
# разбирали), хост и адаптеры
loader = '''  let PLAYER = null;
  const loadPlayer = () => PLAYER || (PLAYER = (function () {
%s
  return %s;
  }).call(window));
''' % (vendor.rstrip(), source['global'])
loader += '''  const claimPage = (function () {
%s
  return %sClaim.claimPage;
  }).call(window);
''' % (claim.rstrip(), source['global'])
own_adapters = os.environ.get('RIKI_PLAYER_ADAPTERS') if L.LOCAL else None
adapters = pathlib.Path(own_adapters).read_text(encoding='utf-8') if own_adapters else read('player/adapters/index.js')
host = read('player/host/index.js')
host = rep(host, "'__SKIPDATA__'", js(L.DATA))   # метки пропуска (tools/skipdb/) лежат в той же папке data/
host = rep(host, "'__VOICEFILES__'", js({k: {'url': L.MODEL_BASE + n, 'size': s, 'sha256': h} for k, (n, s, h) in L.VOICE.items()}))
player = '\n'.join([loader, host, adapters, '  start(ADAPTERS);'])

L.write('player.user.js', L.bundle(head, comment, schema, [('player', player)], "run('player');",
        early=L.early_exit(L.KRASVIEW), frame=L.FRAME, prelude='R.buttons = %s;\n' % js([k for k, _ in buttons if k != 'kf']),
        page=dict(keys=L.PLAYER_KEYS, reload=True, menu={'journal': 'Сохранить журнал просадок в файл'}), init=init, window=True))
