#!/usr/bin/env python3
"""Собирает dist/youtube.user.js «YouTube» = быстрый старт + громкость колесом + тема за системой + боковое меню (по умолчанию выключено).
Запуск: python3 tools/build-youtube.py   (исходники в src/sites/youtube/ остаются источником правды, сборку руками не править)"""
import rikilib as L
from rikilib import read, body, rep

VERSION = '1.3.5'
UPDATE_URL = DOWNLOAD_URL = L.update_url('youtube.user.js')   # адреса публикации: L.PUBLISH

fast, wheel, theme, sidebar = (body(read('sites/youtube/' + n)) for n in ('fast-start.js', 'wheel-volume.js', 'theme-sync/index.js', 'sidebar.js'))

fast = rep(fast, "const MODES = ['blind', 'on', 'off'];", "const MODES = ['on', 'off'];")
# быстрый старт: режим берём из настроек. Отдельный скрипт по умолчанию вёл слепой замер и включал ускорение через раз
fast = rep(fast, "  let mode = localStorage.getItem('yfs:mode');\n  if (!MODES.includes(mode)) mode = 'blind';\n",
           "  let mode = GM_getValue('mode', 'on');\n  if (!MODES.includes(mode)) mode = 'on';\n")
fast = rep(fast, "localStorage.setItem('yfs:mode', mode);", "GM_setValue('mode', mode);")
fast = rep(fast, "const PREFERRED    = 'hd1080';", "const PREFERRED    = R.val('quality');")
fast = rep(fast, "  function ensureQuality() {\n    if (!isWatch()) return;", "  function ensureQuality() {\n    if (PREFERRED === 'off' || !isWatch()) return;")
fast = rep(fast, "    toast(`▶ ${(ms / 1000).toFixed(2)} с · ${label}${modeTag}`);", "    if (R.val('timing')) toast(`▶ ${(ms / 1000).toFixed(2)} с · ${label}${modeTag}`);")

schema = """{
    id: 'youtube', icon: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM10 9.500v5l4.500-2.500z', order: 8, shared: [],
    sections: [
      { title: 'Видео', items: [
        { key: 'fast', type: 'bool', def: true, label: 'Быстрый старт и качество' },
        { key: 'mode', gm: 'fs.mode', type: 'choice', def: 'on', needs: 'fast', label: 'Ускорение', options: [['on', 'Включено'], ['off', 'Выключено']] },
        { key: 'quality', type: 'choice', def: 'hd1080', needs: 'fast', label: 'Качество нового видео', hint: 'Не выше выбранного. Если поменяли качество сами, скрипт его не трогает.', options: [['hd720', 'До 720p'], ['hd1080', 'До 1080p'], ['hd1440', 'До 1440p'], ['hd2160', 'До 4K'], ['highres', 'Самое высокое'], ['off', 'Решает YouTube']] },
        { key: 'timing', type: 'bool', def: false, needs: 'fast', label: 'Показывать, за сколько запустилось видео' },
        { key: 'wheel', type: 'bool', def: true, label: 'Громкость колесом мыши над видео' },
      ] },
      { title: 'Вид', items: [
        { key: 'theme', gm: 'ts.enabled', type: 'bool', def: true, label: 'Тема как в системе, меняется сразу' },
        { key: 'sidebar', type: 'bool', def: false, label: 'Узкое меню слева', hint: 'Раскрывается, когда наводите курсор. Лишние разделы убраны.' },
        { key: 'pinned', gm: 'sb.pinned', type: 'bool', def: false, needs: 'sidebar', label: 'Держать меню раскрытым', hint: 'Клавиши ⌘B или Ctrl+B.' },
      ] },
    ],
  }"""
head = L.header('YouTube', 'riki.youtube', VERSION,
  'YouTube: быстрый запуск видео, нужное качество на каждом новом видео, громкость колесом мыши, тема как в системе. По желанию узкое меню слева. Настройки: ' + L.PAGE,
  ['https://www.youtube.com/*'], grants=['GM_addStyle', 'unsafeWindow'], inject='page', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = """YouTube = fast-start + wheel-volume + theme-sync + sidebar (собрано tools/build-youtube.py, не править руками).
Всё в мире страницы: быстрому старту и громкости нужны методы плеера. Ключи GM: `fs.*`, `ts.*`, `sb.*`."""
runner = """
const EMBED = location.pathname.startsWith('/embed/');   // встроенный плеер на чужих сайтах: только быстрый старт, как у отдельных скриптов
if (R.val('fast')) run('fast', 'fs.');
if (R.val('wheel') && !EMBED) run('wheel');
if (R.val('theme') && !EMBED) run('theme', 'ts.');
if (R.val('sidebar') && !EMBED) run('sidebar', 'sb.');
"""
L.write('youtube.user.js', L.bundle(head, comment, schema, [('fast', fast), ('wheel', wheel), ('theme', theme), ('sidebar', sidebar)], runner, prelude='if (R.page) return;\n'))
