#!/usr/bin/env python3
"""Собирает dist/kinopub-redesign.user.js из скриптов интерфейса Kinopub:
списки без перезагрузки (softnav), сайдбар, тема (light-theme), цвета, длительности, бегунки фильтров, прыжок поиска, пункты меню.
Запуск: python3 tools/build-kinopub-redesign.py   (исходники в src/sites/kinopub/, сборка не правится руками)

Миры:
  - softnav и search-jump были `@grant none` (мир страницы: softnav вызывает код ui.js сайта и window.bootstrap, а события
    kp-softnav:* слушает search-jump), поэтому уходят в мир страницы одним inline-<script>;
  - остальные работают через GM_* в мире расширения: страница не может ни подменить проверку адреса, ни получить функции GM (см. L.pack).
Хранилище GM у сборки одно, поэтому у модулей свои префиксы ключей (th., sb., dur., menu.).
Адреса зеркала внутри нет: скрипт стоит на всех сайтах (@match *://*/*) и на чужом (или пока адрес не задан в настройках) выходит первой же проверкой."""
import json
from urllib.parse import urlsplit
import rikilib as L
from rikilib import read, body, rep, js

VERSION = '1.24.3'
UPDATE_URL = DOWNLOAD_URL = L.update_url('kinopub-redesign.user.js')   # адреса публикации: L.PUBLISH

softnav, sidebar, light, colors, durations, sliders, jump = (body(read('sites/kinopub/%s.js' % n)) for n in ('softnav', 'sidebar', 'light-theme', 'colors', 'durations', 'range-sliders', 'search-jump'))
jump = read('shared/kp-find.js') + '\n' + jump   # общее правило поиска
icons = read('sites/kinopub/icons.js')
menu = read('sites/kinopub/menu.js')
film = read('sites/kinopub/softnav-film.js')   # разбор страницы фильма: в одном куске с softnav
softnav = film + '\n' + softnav
csrf = read('sites/kinopub/csrf-page.js')
polish = read('sites/kinopub/polish.js')
design = L.head_font(read('sites/kinopub/design.js'))   # шкала размеров, теней и движения для всех остальных
pager = read('sites/kinopub/pager.js')
accent = read('sites/kinopub/accent.js')
sheets = read('sites/kinopub/sheets.js')   # свои страницы поверх сайта: общий механизм настроек и кладбища
catalog = read('shared/kp-find.js') + '\n' + read('shared/kp-episodes.js') + '\n' + read('sites/kinopub/catalog.js')   # скрыть просмотренное, «Неинтересно», кладбище
settings = read('sites/kinopub/settings-page.js')   # «Настройки оформления» на самом сайте, по той же схеме (KPSEC, KPSHARED)
# «Ещё похожие» и «База фильмов»: база с GitHub (GM_xmlhttpRequest только на этот адрес), читалка, общее, блок и раздел
DATA_HOST = urlsplit(L.DATA).hostname
# дополнения (plus.json, feel.json) лежат там же; оценки IMDb браузер берёт у самого IMDb по кнопке в разделе
IMDB_HOST = 'datasets.imdbws.com'
similar = '\n'.join([L.limit_xhr([DATA_HOST, IMDB_HOST]), L.filmdb(), L.filmdb_plus(), read('shared/filmideas.js'), read('shared/films-cut.js'), read('shared/wheel.js'), read('shared/kp-find.js'), read('shared/kp-episodes.js')]
                    + [read('sites/kinopub/%s.js' % n) for n in ('ideas-data', 'films', 'site-cards', 'similar', 'film-facts', 'episodes', 'filmmap', 'ideas', 'backup', 'my-films', 'absent', 'mymap-graph', 'mymap-layout', 'mymap', 'base')])

# другие виды «Моей карты»: внутри только объявления функций, поэтому порядок с остальными не важен
similar += '\n' + '\n'.join(read('sites/kinopub/%s.js' % n) for n in ('mymap-views-calc', 'mymap-views'))
# --- проверки допущений сборки ---
for nm, src in (('csrf', csrf), ('softnav', softnav), ('jump', jump)):
    assert 'GM_' not in src and 'unsafeWindow' not in src, nm + ' зависит от GM: в мир страницы его так не вынести'
for nm, src in (('sidebar', sidebar), ('light', light), ('colors', colors), ('durations', durations), ('sliders', sliders), ('menu', menu), ('icons', icons), ('accent', accent), ('catalog', catalog), ('settings', settings), ('sheets', sheets)):
    assert 'unsafeWindow' not in src and 'GM_xmlhttpRequest' not in src, nm
# «Что нового»: карточки из news.json и подпись автора
news = json.loads(read('sites/kinopub/news.json'))
news_js = read('sites/kinopub/news.js')
for mark, value in (('__NEWS__', news), ('__CREDIT_URL__', L.CREDIT_URL), ('__CREDIT__', L.CREDIT)):
    news_js = rep(news_js, "'%s'" % mark, js(value))
similar += '\n' + news_js
assert 'unsafeWindow' not in similar
assert 'document.body' in sliders   # бегункам нужен body: запускаем после DOMContentLoaded

# --- тема: режим общий у кнопки и страницы настроек (ключ th.mode) ---
# Старый отдельный light-theme рядом: он возвращает свой data-bs-theme сразу после любой чужой записи. Два таких наблюдателя с разными
# режимами зациклили бы вкладку, поэтому, пока он включён, темой управляет он, а мы молчим (yieldTo). Узнаём его по стилю с `html.tl-light`.
light = rep(light, "  let btn = null;", "  let yielded = false, writes = [];\n  let btn = null;")
light = rep(light, "  GM_addStyle(`\n", "  const OURS = '/* kinopub-redesign: тема */';\n  const foreign = () => [...document.querySelectorAll('style')].some((s) => s.textContent.includes('html.tl-light {') && !s.textContent.includes(OURS));\n  if (foreign()) yielded = true;\n  else GM_addStyle(OURS + `\n")
light = rep(light, "  function apply(animate) {\n", """  // старый скрипт рядом (или кто-то ещё упорно ставит свою тему): отдаём управление, свою кнопку убираем
  function yieldTo() {
    if (yielded) return;
    yielded = true;
    watcher.disconnect();
    if (btn) { btn.remove(); btn = null; }
    html.classList.toggle('tl-light', html.getAttribute('data-bs-theme') === 'light');
    adopt();
  }
  // режим старого скрипта (подпись его кнопки) запоминаем, пока свой не выбирали: после его выключения тема не изменится
  function adopt() {
    const old = document.querySelector('.tl-toggle'), own = GM_getValue('mode', null);
    if (!old || (own !== null && own !== GM_getValue('adopted', null))) return;
    const m = MODES.find((k) => LABELS[k] === old.getAttribute('aria-label'));
    if (m && m !== own) { mode = m; GM_setValue('adopted', m); GM_setValue('mode', m); }
  }

  function apply(animate) {
    if (yielded) return;
""")
light = rep(light, "  new MutationObserver(() => {\n    const want = isLight() ? 'light' : 'dark';\n    if (html.getAttribute('data-bs-theme') !== want) html.setAttribute('data-bs-theme', want);\n  }).observe(html, { attributes: true, attributeFilter: ['data-bs-theme'] });",
"""  const watcher = new MutationObserver(() => {
    const want = isLight() ? 'light' : 'dark';
    if (html.getAttribute('data-bs-theme') === want) return;
    const now = performance.now();
    writes = writes.filter((t) => now - t < 2000); writes.push(now);
    if (foreign() || writes.length > 5) return yieldTo();
    html.setAttribute('data-bs-theme', want);
  });
  if (!yielded) watcher.observe(html, { attributes: true, attributeFilter: ['data-bs-theme'] });""")
light = rep(light, "  function setMode(m) {\n    mode = m;\n    GM_setValue('mode', mode);\n    apply(true);\n  }\n",
"""  function setMode(m) {
    mode = m;
    GM_setValue('mode', mode);
    R.changed();
    apply(true);
  }
  R.on('mode', (m) => { if (m !== mode) { mode = m; apply(true); } });
  R.on('themeBtn', (v) => { if (v) mountButton(); else if (btn) { btn.remove(); btn = null; } });
""")
light = rep(light, "  function mountButton() {\n    if (document.querySelector('.tl-toggle')) return;\n",
"""  function mountButton() {
    if (!yielded && foreign()) yieldTo();   // старый скрипт запустился позже нас с той же темой: наблюдатель этого не видел
    if (yielded) { setTimeout(adopt, 0); return; }
    if (!R.val('themeBtn') || document.querySelector('.tl-toggle')) return;
""")
light = rep(light, "    const avatar = bar.querySelector('.dropdown');\n    bar.insertBefore(btn, avatar || null);\n",
"""    let avatar = bar.querySelector('.dropdown');
    while (avatar && avatar.parentNode !== bar) avatar = avatar.parentNode;   // меню может лежать глубже
    bar.insertBefore(btn, avatar || null);
""")
light = rep(light, "  if (document.readyState === 'loading') {\n", "  document.addEventListener('kp-softnav:load', mountButton);   // шапку softnav не трогает, это на случай, если сайт её перерисовал\n  if (document.readyState === 'loading') {\n")

schema = """{
    id: 'kinopub-redesign', icon: 'M4 4h16v16H4zM9 4v16', order: 1, when: %s,
    shared: KPSHARED = [%s],
    sections: KPSEC = [
      { id: 'color', title: 'Цвет', items: [
        { key: 'paintPlayer', type: 'bool', def: true, live: true, label: 'Плеер того же золота', find: 'цвет плеера, цвет сайта, акцент', hint: 'Плеер и дополнения на Kinopub берут цвет сайта. Выключено: у плеера свой цвет из настроек «Плеера».' },
      ] },
      { id: 'menu', title: 'Пункты меню слева', items: [
        { key: 'menu.hidden', type: 'checks', def: ['/concert', '/documovie', '/docuserial', '/tvshow', '/sport', '/watchlist', '/media/new-serial-episodes', '/kinoblog', '/plugin', '/donate', '/contact', '/telegram', 'ext:Спидтест', 'ext:Статус сайта'], live: true, label: 'Показывать в меню', hint: 'Выключенный пункт пропадёт из меню. Сама страница по ссылке открывается.',
          emptyOff: 'Сначала укажите адрес Kinopub выше.', options: (() => {
            let a = [].concat(GM_getValue('menu.items') || []).filter((x) => x && x[0] && x[1])
              .map((x) => [String(x[0]).replace(/^[/]watchlist[/].*/, '/watchlist'), x[1], x[2]]).filter((x) => !x[0].startsWith('ext:/'));
            if (!a.length) a = [['/popular', 'Новинки'], ['/movie', 'Фильмы'], ['/serial', 'Сериалы'], ['/anime', 'Аниме'], ['/concert', 'Концерты'], ['/documovie', 'Докуфильмы'], ['/docuserial', 'Докусериал'], ['/tvshow', 'ТВ Шоу'], ['/sport', 'Спорт'], ['/watchlist', 'Я смотрю'], ['/favorites', 'Закладки'], ['/history', 'История'], ['/media/new-serial-episodes', 'Новые эпизоды'], ['/selection', 'Подборки'], ['/award', 'Награды'], ['/kinoblog', 'Киноблог'], ['/plugin', 'Инструкции'], ['/donate', 'Продлить Pro'], ['/contact', 'Почта'], ['/telegram', 'Telegram'], ['ext:Спидтест', 'Спидтест'], ['ext:Статус сайта', 'Статус сайта']];   // на сайте ещё не были
            return a.map((x) => [x[0], x[1], a.filter((y) => y[1] === x[1]).length > 1 ? x[2] : '']);
          })() },
        { key: 'avatar', type: 'bool', def: true, live: true, label: 'Убранное из меню — под аватаркой', hint: 'Пункты, которых нет слева, открываются из меню под вашей аватаркой.' },
      ] },
      { id: 'catalog', title: 'Каталог', items: [
        { key: 'watched', type: 'bool', def: true, live: true, label: 'Кнопка «Скрыть просмотренное»', hint: 'Стоит в шапке каталога и поиска, рядом с вкладками. История и закладки не меняются.' },
        { key: 'seen', type: 'bool', def: true, live: true, label: 'Кнопка «Просмотрено» на постере и на странице фильма', hint: 'Один щелчок, и фильм отмечен просмотренным на самом Kinopub. Повторный снимает отметку. На странице фильма такая же кнопка под постером, а на плеере плашка. Сериалы отмечаются на своей странице.' },
        { key: 'bury', type: 'bool', def: true, live: true, label: 'Кнопка «Неинтересно» и кладбище', hint: 'Фильм пропадает из каталога, поиска и похожих. Вернуть можно на странице «Кладбище» из меню под аватаркой.' },
        { key: 'later', type: 'bool', def: true, live: true, label: 'Кнопка «Посмотреть позже»', find: 'закладки, папка, отложить', hint: 'Фильм или сериал ложится в вашу папку закладок на самом Kinopub. Повторный щелчок убирает.' },
        { key: 'laterFolder', type: 'action', needs: 'later', label: 'Папка для «Посмотреть позже»', find: 'закладки, папка', button: 'Выбрать', hint: 'Выбирается на самом сайте. Пока не выбрана, спросим при первом нажатии.', run() { return R.laterPick ? R.laterPick() : 'Папка выбирается на сайте Kinopub: меню под аватаркой, «Настройки оформления»'; } },
        { key: 'similar', type: 'bool', def: true, live: true, label: 'Ещё похожие под фильмом', find: 'похожие, рекомендации, что посмотреть', hint: 'После похожих сайта — фильмы из открытой базы, сначала новые. База (около 2,3 МБ) скачивается один раз. Карточки такие же, как на сайте: о каждом фильме скрипт один раз спрашивает поиск сайта и помнит ответ.' },
        { key: 'filmbase', type: 'bool', def: true, live: true, label: 'Раздел «База фильмов»', find: 'база, темы, подборки, серии, режиссёр, актёр, поиск фильмов', hint: 'Пункт в меню слева: темы, серии, поиск и простые фильтры по открытой базе. Пока раздел закрыт, база не читается.' },
      ] },
      { title: 'Списки и поиск', items: [
        { key: 'softnav', type: 'bool', def: true, label: 'Листать каталог и открывать фильм без перезагрузки' },
        { key: 'jump', type: 'bool', def: true, label: 'Сразу открывать фильм, если поиск нашёл один' },
        { key: 'sliders', type: 'bool', def: true, label: 'Удобные бегунки в фильтрах' },
        { key: 'durations', type: 'bool', def: true, label: 'Длительность и оценки на постерах' },
        { key: 'years', type: 'bool', def: true, needs: 'durations', label: 'Год выхода под постером', find: 'год, дата', hint: 'Перед оригинальным названием. У новых для скрипта фильмов появляется не сразу: год один раз берётся со страницы фильма.' },
      ] },
      { title: 'Вид', items: [
        { key: 'mode', gm: 'th.mode', type: 'choice', def: 'auto', live: true, label: 'Тема сайта', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']] },
        { key: 'themeBtn', type: 'bool', def: true, live: true, label: 'Кнопка темы в шапке' },
        { key: 'colors', type: 'bool', def: true, label: 'Строгие цвета в обеих темах', hint: 'Почти чёрный фон в тёмной, больше контраста в светлой.' },
        { key: 'sidebar', type: 'bool', def: true, label: 'Узкое меню слева', hint: 'Раскрывается, когда наводите курсор.' },
        { key: 'pinned', gm: 'sb.pinned', type: 'bool', def: false, needs: 'sidebar', label: 'Держать меню раскрытым', hint: 'Клавиши ⌘B или Ctrl+B.' },
        { key: 'overlay', gm: 'sb.overlay', type: 'bool', def: true, needs: 'sidebar', label: 'Полупрозрачное меню поверх страницы' },
      ] },
      { title: 'Обслуживание', items: [
        { key: 'clear', type: 'action', label: 'Собрать длительности и годы заново', hint: 'Если на постерах неверные длительности, годы или оценки.', button: 'Собрать', run() { const g = R.gm('dur.'), k = g.GM_listValues().filter((x) => x.startsWith('v2:') || x.startsWith('years')); k.forEach((x) => g.GM_deleteValue(x)); return 'Готово: длительности и годы соберутся заново'; } },
      ] },
    ],
  }""" % (L.KP_WHEN, L.KP_HOSTS)

head = L.header('Kinopub: редизайн', 'rikilucy7.kinopub.redesign', VERSION,
  'Интерфейс Kinopub одним скриптом: списки без перезагрузки, левое меню, тёмная и светлая темы с кнопкой в шапке, длительность фильма на постере, скрытие просмотренного и неинтересного, двойные бегунки фильтров, скрытие лишних пунктов меню и прыжок из поиска в единственный результат. Плеер сюда не входит. Настройки и свой адрес Kinopub: ' + L.PAGE,
  ['*://*/*'], grants=['GM_addStyle', 'GM_xmlhttpRequest'], connects=[DATA_HOST, IMDB_HOST], inject='content', author=L.AUTHOR, update=UPDATE_URL, download=DOWNLOAD_URL)
comment = """Kinopub: редизайн = softnav + sidebar + light-theme + colors + durations + range-sliders + search-jump + menu (собрано tools/build-kinopub-redesign.py, не править руками).
Мир расширения. «Списки без перезагрузки» и «Прыжок из поиска» идут в мир страницы отдельным inline-<script> без функций GM.
Ключи GM: тема `th.*`, сайдбар `sb.*`, длительности `dur.*`, увиденные пункты меню `menu.items`.
«Ещё похожие» берёт базу фильмов с GitHub, хранит её в IndexedDB сайта. Оценки IMDb — только по кнопке, прямо с datasets.imdbws.com;
больше GM_xmlhttpRequest никуда не ходит."""
runner = """
const LOG = '[Kinopub: редизайн]';
// вторая копия (поставили по ссылке поверх прежней): прежняя запущена раньше, уступаем ей
if ([...document.querySelectorAll('style')].some((s) => s.textContent.includes('/* kinopub-redesign: тема */'))) { console.warn(LOG, 'скрипт стоит дважды: эта копия молчит, лишнюю удалите в Violentmonkey'); return; }
// сайт мог успеть нарисоваться в своей теме: меняем вид сразу, без его плавных переходов
try {
  const h = document.documentElement, st = document.createElement('style');
  st.textContent = 'html.kpr-boot,html.kpr-boot *,html.kpr-boot *::before,html.kpr-boot *::after{transition:none!important}';
  let done = false;
  const off = () => { if (done) return; done = true; h.classList.remove('kpr-boot'); st.remove(); };
  setTimeout(off, 1000);   // фоновая вкладка: rAF не идёт
  h.appendChild(st); h.classList.add('kpr-boot');
  requestAnimationFrame(() => requestAnimationFrame(off));
} catch (e) { console.error(LOG, 'не отключились переходы на старте:', e); }
run('design', 'ds.');   // шкала раньше всех, кто ей пользуется
run('icons');
run('menu', 'menu.');   // первым: прячет пункты до первой отрисовки
run('sheets', 'sh.');   // раньше каталога и настроек: они регистрируют в нём свои страницы
run('catalog', 'cat.');   // тоже до первой отрисовки: скрытые карточки не должны мелькнуть
run('similar', 'sm.');   // похожие под фильмом и раздел «База фильмов», оба из своей базы
// страница настроек на сайте: раньше softnav и прячет содержимое до отрисовки, если открыт её адрес
run('settings', 'ui.');
// второй вход, когда меню под аватаркой нет (узкое окно, не вошли)
GM_registerMenuCommand('Настройки оформления Kinopub', () => { if (R.openSettings) R.openSettings(); });
run('light', 'th.');   // до цветов: цвета перекрывают его светлую палитру
if (R.val('colors')) run('colors', 'col.');
run('polish', 'pl.');
run('pager', 'pg.');
run('accent', 'ac.');   // цвет сайта и плеера, действует и без «Строгих цветов»
if (R.val('sidebar')) run('sidebar', 'sb.');
if (R.val('durations')) run('durations', 'dur.');
if (R.val('sliders')) { const go = () => run('sliders', 'rs.'); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go(); }   // бегункам нужен body

// скрытый откат мягкого перехода на фильм: значение softFilm = false во вкладке «Значения» скрипта в Violentmonkey
if (GM_getValue('softFilm') === false) document.documentElement.setAttribute('data-kpr-nofilm', '1');
// --- мир страницы: свежий ключ форм, softnav и прыжок из поиска; один inline-<script>, у каждого модуля свой try/catch ---
(function () {
  const pageModules = [
    ['Свежий ключ форм', true, %s],
    ['Списки без перезагрузки', R.val('softnav'), %s],
    ['Прыжок из поиска', R.val('jump'), %s],
  ].filter((m) => m[1]);
  const code = '(function(){var L="[Kinopub: редизайн]";\\n' + pageModules.map((m) =>
    'try{' + m[2] + '\\n}catch(e){console.error(L,"модуль «' + m[0] + '» упал:",e);}').join('\\n') +
    '\\ndocument.documentElement.setAttribute("data-kpr-page","1");})();';
  try {
    const sc = document.createElement('script');
    sc.textContent = code;
    (document.head || document.documentElement).appendChild(sc);
    sc.remove();
  } catch (e) { console.error(LOG, 'не вставился скрипт в мир страницы:', e); }
  if (!document.documentElement.hasAttribute('data-kpr-page')) {
    console.warn(LOG, 'код для мира страницы не выполнился (политика CSP?): списки без перезагрузки, прыжок из поиска и свежий ключ форм не работают');
  }
})();
""" % (js(csrf), js(softnav), js(jump))
beta = []
if L.BETA:
    beta = [('beta', read('sites/kinopub/beta-mark.js'))]
    runner += "run('beta', 'beta.');\n"
L.write('kinopub-redesign.user.js', L.bundle(head, comment, schema, beta + [('design', design), ('menu', menu), ('icons', icons), ('sheets', sheets), ('catalog', catalog), ('similar', similar), ('settings', settings), ('light', light), ('colors', colors), ('polish', polish), ('pager', pager), ('accent', accent), ('sidebar', sidebar), ('durations', durations), ('sliders', sliders)], runner,
        early=L.early_exit(), prelude='if (R.page) return;\n', pre='let KPSEC, KPSHARED;\n'))
