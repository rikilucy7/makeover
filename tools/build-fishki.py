#!/usr/bin/env python3
"""Собирает dist/fishki.user.js «Быстрое копирование» (@name прежний, «Фишки») = копирование выделенного и поиск в Google (global-copy-on-select).
Запуск: python3 tools/build-fishki.py   (исходник остаётся источником правды, сборку руками не править).
Мир расширения: скрипт стоит на всех сайтах, странице не видны ни функции GM, ни настройки."""
import re
import rikilib as L
from rikilib import read, body, rep

VERSION = '1.3.5'
UPDATE_URL = DOWNLOAD_URL = L.update_url('fishki.user.js')   # адреса публикации: L.PUBLISH

copy = body(read('fishki/copy-on-select.js'))
# выключатели действуют в открытых вкладках сразу
copy = rep(copy, "  buildMenu();\n\n  // ---------- копирование", "  R.on('copy', (v) => { enabled = v; if (!v) hidePill(); });\n  R.on('toast', (v) => { showToast = v; });\n  R.on('pill', (v) => { pillOn = v; if (!v) hidePill(); });\n  R.on('blocked', (v) => { blocked = v; if (!isActive()) hidePill(); });\n\n  // ---------- копирование")

schema = """{
    id: 'fishki', name: 'Быстрое копирование', icon: 'M9 9h11v11H9zM15 9V4H4v11h5', order: 9, shared: [],
    sections: [
      { title: 'Выделенный текст', items: [
        { key: 'copy', gm: 'enabled', type: 'bool', def: true, live: true, label: 'Копировать выделенное сразу', hint: 'Быстро выключить и включить: ⌥⇧C.' },
        { key: 'toast', gm: 'showToast', type: 'bool', def: true, live: true, needs: 'copy', label: 'Показывать «Скопировано»' },
        { key: 'pill', gm: 'searchPill', type: 'bool', def: true, live: true, needs: 'copy', label: 'Кнопка «Google» рядом с выделенным' },
        { key: 'blocked', gm: 'blockedSites', type: 'list', def: [], live: true, label: 'Не работать на сайтах', placeholder: 'www.example.org' },
      ] },
    ],
  }"""
head = L.header('Фишки', 'riki.fishki', VERSION,
  'Выделили текст, и он уже скопирован; рядом кнопка «Google» для поиска. Настройки: ' + L.PAGE,
  ['*://*/*'], grants=['GM_setClipboard'], inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
head = rep(head, '// @namespace', '// @name:ru      Быстрое копирование\n// @namespace')
head = re.sub(r'// @match +https://example\.com/\*\n', '', head)   # уже покрыт *://*/*
comment = "Быстрое копирование (бывшие «Фишки») = global-copy-on-select (собрано tools/build-fishki.py, не править руками). На странице настроек не работает, на обычном example.com работает как везде."
runner = "whenReady(() => run('copy'));"
L.write('fishki.user.js', L.bundle(head, comment, schema, [('copy', copy)], runner, prelude='if (R.settings) return;\n'))
