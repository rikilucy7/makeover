#!/usr/bin/env python3
"""Собирает dist/panel.user.js «Панель скриптов»: страница настроек (L.PAGE) + вкладка «Скрипты» (каталог установки).
С неё начинают: одна ссылка, остальное ставится из каталога. Если панели нет, страницу настроек рисует любой другой скрипт.
Запуск: python3 tools/build-panel.py   (модули src/shared/settings/ и src/panel/catalog.js, сборку руками не править)"""
import json
import os
import rikilib as L

VERSION = '1.6.17'
UPDATE_URL = DOWNLOAD_URL = L.update_url('panel.user.js')   # адреса публикации: L.PUBLISH

# Основной каталог в настройки не пишется: сменится адрес, и панель сразу откроет новый. Прежние адреса по умолчанию из сохранённых списков убираем.
MAIN = L.PUBLISH + L.CATALOG
OLD_MAIN = ['http://127.0.0.1:8765/catalog.json']

schema = """{
    id: 'panel', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6', order: 0, panel: true, shared: [],
    sections: [
      { title: 'Другие источники скриптов', items: [
        { key: 'catalogs', type: 'urls', def: [], omit: %s, live: true, label: 'Ссылки на списки', placeholder: 'https://' },
      ] },
    ],
  }""" % L.js(sorted({MAIN, *OLD_MAIN}))
head = L.header('Панель скриптов', 'riki.panel', VERSION,
  'Одна страница, с которой ставятся, обновляются и настраиваются все скрипты. Откройте ' + L.PAGE,
  [], grants=['GM_xmlhttpRequest'], connects=['gist.githubusercontent.com', 'raw.githubusercontent.com', '127.0.0.1', '*'], inject='content', author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = "Панель скриптов (собрано tools/build-panel.py, не править руками). Работает только на странице настроек."


# «Что умеют»: названия скриптов берутся из готовых файлов (Панель собирается после них, см. build-all.py)
NAMES = {'panel': 'Панель скриптов'}
for f in sorted(L.DIST.glob('*.user.js')):
    src = f.read_text(encoding='utf-8')
    if L.script_id(src) != 'panel':
        NAMES[L.script_id(src)] = L.shown_name(src)
features = json.loads((L.SRC / 'panel/features.json').read_text(encoding='utf-8'))
for x in features:
    assert x['id'] in NAMES, ('features.json: нет такого скрипта', x['id'])
    x['name'] = NAMES[x['id']]
prelude = (L.read('panel/changes.js') + L.read('panel/catalog.js') + L.read('panel/features.js')
           + "const catalog = rikiCatalog(R, () => [%s, ...R.val('catalogs')]);\n" % L.js(MAIN)
           # свои вкладки: страница рисуется не раньше следующего такта, к этому времени они на месте
           + "R.tab(catalog); R.tab(rikiFeatures(%s));\n" % L.js(features))
# вкладка «Бета» только в личной сборке (tools/beta.py): в открытой нет ни данных, ни кода
if os.environ.get('RIKI_BETA') == '1':
    prelude += L.read('panel/beta.js') + "R.tab(rikiBeta(R, %s));\n" % L.js(json.loads((L.SRC / 'panel/beta.json').read_text(encoding='utf-8')))
L.write('panel.user.js', L.bundle(head, comment, schema, [], '', prelude=prelude))
