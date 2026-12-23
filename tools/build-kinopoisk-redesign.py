#!/usr/bin/env python3
"""Собирает dist/kinopoisk-redesign.user.js «Кинопоиск: редизайн» = темы (kinopoisk-theme) + скорость (kinopoisk-speed) + кнопки просмотра (kinopoisk-watch-buttons).
Запуск: python3 tools/build-kinopoisk-redesign.py   (исходники остаются источником правды, сборку руками не править)"""
import re
import rikilib as L
import addresses as A
from rikilib import read, header_of, body, rep

VERSION = '1.4.3'
UPDATE_URL = DOWNLOAD_URL = L.update_url('kinopoisk-redesign.user.js')   # адреса публикации: L.PUBLISH

tsrc = read('sites/kinopoisk/theme/index.js')
theme, speed, buttons = body(tsrc), body(read('sites/kinopoisk/speed.js')), body(read('sites/kinopoisk/watch-buttons.js'))

# смена темы на странице настроек видна в открытых вкладках сразу
theme = rep(theme, "  GM_registerMenuCommand('Тема: как в системе', () => setMode('auto'));\n",
            "  R.on('mode', (m) => { if (m !== mode) { mode = m; setTheme(true); } });\n  R.on('clean', (v) => { if (v !== clean) { clean = v; try { localStorage.setItem('kt-clean', clean ? '1' : '0'); } catch (e) { /* ignore */ } DOC.classList.toggle('kt-clean', clean); } });\n")

# адреса сайтов из настроек, у каждой кнопки свой выключатель; первая включённая становится основной
buttons, n = re.subn(r"return `https://[^/`]+" + re.escape(A.CODES['kp.searchRaw']) + r"\?", "return `https://${R.kinopub()}" + A.CODES['kp.searchRaw'] + "?", buttons)
assert n == 1
buttons = rep(buttons, '`https://hdrezka.world/search/', "`https://${R.val('rezka.host')}/search/")
buttons = rep(buttons, '`' + A.CODES['kv.catalogMovie'], "`https://${R.val('krasview.host')}/movie")
buttons = rep(buttons, "\n  ];\n\n  const PLAY_SVG", "\n  ].filter((s) => R.val('btn.' + s.name.toLowerCase()));\n  if (!SITES.length) return;\n\n  const PLAY_SVG")

CONNECT = re.findall(r'// @connect\s+(\S+)', header_of(tsrc))
theme = rep(theme, 'GM_xmlhttpRequest({', 'rikiXhr({')   # только адреса из CONNECT

schema = """{
    id: 'kinopoisk-redesign', icon: 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.800z', order: 3,
    shared: [%s, %s, %s],
    sections: [
      { title: 'Вид', items: [
        { key: 'theme', type: 'bool', def: true, label: 'Тёмная и светлая темы' },
        { key: 'mode', gm: 'th.mode', type: 'choice', def: 'auto', live: true, needs: 'theme', label: 'Тема сайта', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']] },
        { key: 'clean', gm: 'th.clean', type: 'bool', def: true, live: true, needs: 'theme', label: 'Убирать лишнее', hint: 'Реклама, Плюс, онлайн-кинотеатр, подвал, плашка про cookies.' },
      ] },
      { title: 'Кнопки «Смотреть» на странице фильма', items: [
        { key: 'btn.kinopub', type: 'bool', def: true, when: %s, label: 'Kinopub' },
        { key: 'btn.hdrezka', type: 'bool', def: true, label: 'HDRezka' },
        { key: 'btn.krasview', type: 'bool', def: true, label: 'Krasview' },
      ] },
      { title: 'Скорость', items: [
        { key: 'block', gm: 'sp.block', type: 'bool', def: true, label: 'Не загружать счётчики и скрытые блоки' },
        { key: 'player', gm: 'sp.player', type: 'bool', def: true, label: 'Не загружать плеер, пока он не нужен', hint: 'На странице фильма вместо фонового ролика остаётся картинка.' },
      ] },
    ],
  }""" % (L.KP_HOSTS, L.REZKA_URL, L.KRASVIEW_URL, L.KP_WHEN)

head = L.header('Кинопоиск: редизайн', 'riki.kinopoisk.redesign', VERSION,
  'Тёмная и светлая темы Кинопоиска, без рекламы и лишних блоков, быстрая загрузка и кнопки «Смотреть» на Kinopub, HDRezka и Krasview на странице фильма. Настройки и адреса сайтов: ' + L.PAGE,
  ['https://www.kinopoisk.ru/*'], grants=['GM_xmlhttpRequest', 'unsafeWindow'], connects=CONNECT,
  noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = """Кинопоиск: редизайн = темы + скорость + кнопки просмотра (собрано tools/build-kinopoisk-redesign.py, не править руками).
Порядок важен: тема первой пишет в localStorage `kt-clean`, спрятаны ли Плюс и промо, скорость это читает.
Ключи GM: темы `th.*`, скорость `sp.*`. Скорость и кнопки работают только в основном окне, темы и во фреймах сайта."""
runner = """
const TOP = window === window.top;
if (R.val('theme')) run('theme', 'th.');
else if (TOP) { try { localStorage.setItem('kt-clean', '0'); } catch (e) { /* ignore */ } }   // без темы Плюс и промо на виду: их запросы не режем
if (TOP) run('speed', 'sp.');
if (TOP) whenReady(() => run('buttons'));
"""
L.write('kinopoisk-redesign.user.js', L.bundle(head, comment, schema, [('theme', theme), ('speed', speed), ('buttons', buttons)], runner, prelude='if (R.page) return;\n' + L.limit_xhr(CONNECT)))
