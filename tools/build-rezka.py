#!/usr/bin/env python3
"""Собирает dist/hdrezka.user.js «HDRezka». Сейчас внутри один модуль: rezka-always-visible (плеер не встаёт на паузу при уходе со вкладки).
Заготовка под редизайн: новый модуль добавляется в MODS (файл в src/sites/hdrezka/, пункт в schema, строка запуска в runner).
Запуск: python3 tools/build-rezka.py   (исходники остаются источником правды, сборку руками не править)"""
import rikilib as L
from rikilib import read, body

VERSION = '1.3.4'
UPDATE_URL = DOWNLOAD_URL = L.update_url('hdrezka.user.js')   # адреса публикации: L.PUBLISH

MODS = [('visible', body(read('sites/hdrezka/always-visible.js')))]
schema = """{
    id: 'hdrezka', icon: 'M4 7h16v12H4zM8 3l4 4 4-4', order: 4, shared: [],
    sections: [
      { title: 'Плеер', items: [
        { key: 'visible', type: 'bool', def: true, label: 'Не ставить на паузу, когда вы ушли на другую вкладку' },
      ] },
    ],
  }"""
head = L.header('HDRezka', 'riki.hdrezka', VERSION,
  'HDRezka: видео не встаёт на паузу, когда вы переключились на другую вкладку или окно. Настройки: ' + L.PAGE,
  [], includes=['*://*rezka*/*', '*://*.kinescopecdn.net/*', '*://*.kinescope.io/*'], inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = "HDRezka (собрано tools/build-rezka.py, не править руками). Работает и во фрейме плеера. Подмена видимости вкладки идёт в мир страницы отдельным кодом без функций GM и настроек."
# @include *://*rezka*/* совпадает и с чужим сайтом, у которого «rezka» в пути: смотрим только на домен
REZKA = """  const rezka = () => { for (let i = 0; i + 5 <= h.length; i++) if (h[i] + h[i + 1] + h[i + 2] + h[i + 3] + h[i + 4] === 'rezka') return true; return false; };
"""
runner = "if (R.val('visible')) run('visible');"
L.write('hdrezka.user.js', L.bundle(head, comment, schema, MODS, runner, page=dict(keys=[]),
        early=L.early_exit(['kinescopecdn.net', 'kinescope.io'], kinopub=False, test='rezka()').replace('  if (!(', REZKA + '  if (!(', 1)))
