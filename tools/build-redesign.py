#!/usr/bin/env python3
"""Собирает dist/krasview-redesign.user.js из трёх скриптов: тема, раскладка, скорость.
Запуск: python3 tools/build-redesign.py   (исходники остаются источником правды, редизайн пересобирается)"""
import re
import rikilib as L
import addresses as A
from rikilib import read, body, rep, js

VERSION = '2.8.1'
CREDIT = 'сделано RikiLucy7'
CREDIT_URL = 'https://t.me/RikiLucy7'
UPDATE_URL = DOWNLOAD_URL = L.update_url('krasview-redesign.user.js')   # адреса публикации: L.PUBLISH

theme = body(read('sites/krasview/theme/index.js'))
layout = rep(body(read('sites/krasview/layout/index.js')), 'GM_xmlhttpRequest({', 'rikiXhr({', 2)   # только адреса из CONNECT
speed = body(read('sites/krasview/speed.js'))

# --- скорость: код уходит в мир страницы (перехват XHR /ajax/video_src), настройка и меню остаются здесь ---
sp = speed
m = re.search(r"  let optWarm = .*?  if \(!optWarm\) return;\n", sp, re.S)
assert m, 'optWarm block'
sp = sp[:m.start()] + sp[m.end():]
sp = rep(sp, "const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;", "const W = window;")
assert 'GM_' not in sp and 'unsafeWindow' not in sp, 'speed ещё зависит от GM'
speed_wrap = """  // Прогрев старта видео: код работает в мире страницы (ему нужен перехват XHR /ajax/video_src), сюда он вставляется строкой.
  const code = %s;
  const sc = document.createElement('script');
  sc.textContent = code;
  (document.head || document.documentElement).appendChild(sc); sc.remove();""" % js(sp)

schema = """{
    id: 'krasview-redesign', icon: 'M3 5h18v14H3zM8 5v14M16 5v14M3 12h5M16 12h5', order: 2,
    shared: [],
    sections: [
      { title: 'Вид', items: [
        { key: 'theme', type: 'bool', def: true, label: 'Тёмная и светлая темы' },
        { key: 'mode', gm: 'mode', type: 'choice', def: 'auto', live: true, needs: 'theme', label: 'Тема сайта', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']] },
        { key: 'hideChrome', gm: 'hideChrome', type: 'bool', def: true, needs: 'theme', label: 'Скрыть шапку и подвал сайта' },
        { key: 'side', gm: 'side', type: 'bool', def: true, label: 'Меню слева и поиск сверху' },
        { key: 'pinned', gm: 'kvs-pinned', type: 'bool', def: false, needs: 'side', label: 'Держать меню раскрытым', hint: 'Клавиши ⌘B или Ctrl+B.' },
      ] },
      { title: 'Каталог', items: [
        { key: 'cards', gm: 'cards', type: 'bool', def: true, label: 'Карточки с постерами, оценками и качеством' },
        { key: 'direct', gm: 'direct', type: 'bool', def: true, label: 'Открывать фильм сразу, без страницы описания' },
        { key: 'filmframe', gm: 'filmframe', type: 'bool', def: true, needs: 'direct', label: 'Открывать фильм поверх каталога', hint: 'Каталог остаётся на месте, «Назад» закрывает фильм. Каталоги переезжают с zseek.ru: фильмы на smartkino.ru, сериалы на sersoap.ru, аниме на qanime.ru. Фильтр по тегам там надо выбрать заново.' },
        { key: 'nocam', gm: 'nocam', type: 'bool', def: false, needs: 'cards', label: 'Скрывать экранки и удалённое' },
        { key: 'forget', type: 'action', label: 'Забыть, на какой серии остановились', button: 'Забыть', confirm: 'Точно забыть? Нажмите ещё раз', run() { R.gm('').GM_setValue('last', {}); return 'Готово: сериалы откроются с первой серии'; } },
      ] },
      { title: 'Страница видео', items: [
        { key: 'layout', gm: 'layout', type: 'bool', def: true, label: 'Новая раскладка страницы' },
        { key: 'warm', gm: 'warm', type: 'bool', def: true, label: 'Быстрый старт видео', hint: 'Начало фильма загружается заранее, около 0,7 МБ на страницу.' },
      ] },
      { title: 'Реклама', items: [
        { key: 'adb', gm: 'adb', type: 'bool', def: true, label: 'Не загружать рекламу и счётчики' },
      ] },
    ],
  }"""
hosts = A.HOSTS
CONNECT = hosts + A.CONNECT
head = L.header('Krasview: редизайн', 'krasview.redesign', VERSION,
  'Тёмная и светлая темы, новая раскладка каталога и страницы видео (меню слева, карточки 2:3, плашки качества и оценок, постеры Кинопоиска), встроенная блокировка рекламы и быстрый старт видео. Для zseek, smartkino, sersoap, hlamer, qanime. Настройки: ' + L.PAGE,
  [m % h for h in hosts for m in ('https://%s/*', 'https://*.%s/*')], grants=['GM_addStyle', 'GM_xmlhttpRequest'],
  connects=CONNECT, inject='content', noframes=False, author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = """Krasview: редизайн = тема + раскладка + скорость в одном файле (собрано tools/build-redesign.py, не править руками).
Порядок запуска: тема (стиль первым ребёнком <html>) -> раскладка (и блокировка рекламы) -> прогрев видео.
Плеер в сборку не входит: если он стоит, прогрев уступает ему сам."""
runner = """
if (R.val('theme')) run('theme');
run('layout');
if (R.val('warm')) run('speed');
"""
# фильм поверх каталога работает только на домене фильма: каталоги zseek.ru открываем там (до темы; «Назад» не перебрасываем)
CAT_MOVE = """if (window.top === window.self && %s.test(location.hostname) && R.val('filmframe') && R.val('direct')) {
  const m = /^\\/(movie|series|anime)(\\/|$)/.exec(location.pathname);
  let back = false; try { back = performance.getEntriesByType('navigation')[0].type === 'back_forward'; } catch (e) { /* ignore */ }
  if (m && !back) { location.replace('https://' + %s['/' + m[1]] + location.pathname + location.search + location.hash); return; }
}
""" % (A.CODES['kv.catalogRe'], A.CODES['kv.filmSections'])
prelude = 'if (R.page) return;\n' + CAT_MOVE + L.limit_xhr(CONNECT) + 'const CREDIT = %s;   // подпись в самом низу страницы; пусто = без подписи\nconst CREDIT_URL = %s;\n' % (js(CREDIT), js(CREDIT_URL))
L.write('krasview-redesign.user.js', L.bundle(head, comment, schema, [('theme', theme), ('layout', layout), ('speed', speed_wrap)], runner, prelude=prelude, frame=L.FRAME))
