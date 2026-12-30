"""Общее для сборщиков: чтение исходников, шапка, модуль настроек (src/shared/settings/), патчи плеера Uniplayer.
Сборка = одна функция: ранний выход -> настройки (rikiInit) -> на example.com стоп -> модули, каждый в своём try/catch.
Модули видят GM_getValue/GM_setValue/... из R.gm(префикс): запись родного ключа сразу попадает в общий документ настроек,
а GM_registerMenuCommand у них пустышка (меню Violentmonkey = один пункт «Настройки»)."""
import base64, json, os, pathlib, re, subprocess, sys
import addresses as A

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
EXAMPLE = 'https://example.com/*'
GMN = ['GM_getValue', 'GM_setValue', 'GM_listValues', 'GM_deleteValue', 'GM_addValueChangeListener', 'GM_registerMenuCommand', 'GM_unregisterMenuCommand']
BASE_GRANTS = ['GM_getValue', 'GM_setValue', 'GM_listValues', 'GM_deleteValue', 'GM_addValueChangeListener', 'GM_registerMenuCommand', 'GM_openInTab']
KRASVIEW = A.PLAYER_HOSTS
AUTHOR = 'RikiLucy7'
CREDIT, CREDIT_URL = 'сделано ' + AUTHOR, 'https://t.me/' + AUTHOR   # подпись на Krasview и Kinopub
PAGE = 'https://example.com/' + AUTHOR   # страница настроек всех скриптов; по-старому открывается и как example.com/#riki

# АДРЕС ПУБЛИКАЦИИ: где лежат готовые файлы и каталог. Набор один, общий.
# Публичный репозиторий со скриптами. Поменяется адрес: поправить здесь и пересобрать всё (tools/build-all.py).
# Проверка на локальном сервере: RIKI_PUBLISH=<адрес со слешем> RIKI_DIST=<папка> python3 tools/build-all.py — dist остаётся для выкладки.
LOCAL = os.environ.get('RIKI_PUBLISH')
REPO = 'rikilucy7/makeover'
PUBLISH = LOCAL or 'https://raw.githubusercontent.com/%s/main/dist/' % REPO
if bool(LOCAL) != bool(os.environ.get('RIKI_DIST')):
    sys.exit('RIKI_PUBLISH и RIKI_DIST задаются только вместе: локальная сборка не должна попасть в dist/.')
DIST = pathlib.Path(os.environ['RIKI_DIST']) if LOCAL else ROOT / 'dist'   # готовые файлы, руками не правятся
CATALOG = 'catalog.json'
# база фильмов (tools/filmdb/): папка data/ того же репозитория, скачивает читалка src/shared/filmdb.js
DATA = LOCAL + 'data/' if LOCAL else 'https://raw.githubusercontent.com/%s/main/data/' % REPO


# модели, которые скачиваются кнопкой: id из src/addons/picture/models.js → файл и SHA-256. Бета берёт их из gist, открытая версия из makeover
MODEL_BASE = 'https://raw.githubusercontent.com/rikilucy7/makeover/main/models/'
MODELS = {
    'rife': ('rife425_wgsl_f16.bin', '14d97d863cefa5183458f303dc7e2b1e07d95290b3db0ef525a2c1b6fb6b3b5e'),
    'rifeFull': ('rife425_h.onnx', 'f868843c6adade58d293943d90653ae273b72bd1e652b783209d9cbb1e02d0e6'),
}


# сеть «Приглушить оригинал» (Плеер): tools/dfn-wasm/build.mjs; размер и SHA-256 он печатает
VOICE = {
    'wasm': ('dfn3.wasm.gz', 2293923, '31a142d17348f1d5aa962bf11dfb974d4590b386b5e085536b9beee2a45261a6'),
    'model': ('DeepFilterNet3_onnx.tar.gz', 7983136, 'c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616'),
}


def filmdb():
    """Код читалки базы фильмов с подставленным адресом."""
    return read('shared/filmdb.js').replace("'__FILMDB__'", json.dumps(DATA))


def filmdb_plus():
    """Дополнение к базе (plus.json) и слой оценок IMDb; лежат в той же папке data/, что и база."""
    return (read('shared/filmdb-plus.js').replace("'__FILMDB__'", json.dumps(DATA)) + '\n' + read('shared/imdb-layer.js'))


def head_font(code):
    """Шрифт сайта и плеера внутрь кода, где подключён shared/design/head-font.js."""
    return rep(code, "'__HEADFONT__'", json.dumps(base64.b64encode((SRC / 'shared/design/head.woff2').read_bytes()).decode()))


def update_url(fname):
    """Адрес автообновления для шапки."""
    return PUBLISH + fname


def read(path):
    """Исходник из src/ целиком. /*@include файл*/ заменяется текстом этого файла (путь от папки, где стоит строка), вложенность любая.
    Строки //! в начале файла видны только в исходнике: там написано, за что файл отвечает, в сборку они не попадают."""
    return assemble(SRC / path)


def assemble(p):
    s = re.sub(r'\A(?://![^\n]*\n)+', '', p.read_text(encoding='utf-8'))
    s = A.substitute(s, p.name)
    return re.sub(r'(?:(?<=\n)[ \t]+)?/\*@include ([\w./-]+)\*/', lambda m: assemble(p.parent / m.group(1)).removesuffix('\n'), s)


def header_of(s):
    return s[:s.index('==/UserScript==')]


def body(s):
    i = s.index('==/UserScript==')
    return s[s.index('\n', i) + 1:].strip('\n')


def ver(s):
    return re.search(r'@version\s+(\S+)', s).group(1)


def rep(s, a, b, n=1):
    assert s.count(a) == n, (s.count(a), a[:100])
    return s.replace(a, b)


def js(v):
    return json.dumps(v, ensure_ascii=False)


# ---------------------------------------------------------------- описания настроек (JS-литералы)
KP_HOSTS = """{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }"""
NATIVE_PAGES = """{ key: 'native.pages', group: 'Плеер', type: 'list', def: [], label: 'Страницы, где оставить плеер сайта', placeholder: 'адрес страницы без https://',
      hint: 'На этих страницах Плеер не включается. Чтобы добавить страницу, откройте на ней меню Violentmonkey и нажмите «Настройки».' }"""
KP_WHEN = "{ set: 'shared/kinopub.hosts', why: 'Укажите адрес Kinopub' }"   # условие для всего, что относится к Kinopub
REZKA_URL = "{ key: 'rezka.host', group: 'Адреса сайтов', type: 'text', def: 'hdrezka.world', label: 'Адрес HDRezka', hint: 'Для кнопки на Кинопоиске.' }"
KRASVIEW_URL = "{ key: 'krasview.host', group: 'Адреса сайтов', type: 'text', def: '%s', label: 'Адрес Krasview', hint: 'Для кнопки на Кинопоиске.' }" % A.CATALOG_HOST

# ---------------------------------------------------------------- миры и проверка адреса
# ГДЕ ЧТО РАБОТАЕТ. Скрипты для всех сайтов (@match *://*/*, *://*/item/view/*, *rezka*) стоят в мире расширения (inject='content'):
# проверка адреса, настройки и функции GM там, и страница не может их ни подменить, ни получить. Код, которому нужен мир страницы (плееры,
# перехват функций сайта), уходит туда отдельным inline-<script> без функций GM: bundle(..., page=dict(...)), мост в src/shared/bridge.js.
# В мире страницы с GM остались только YouTube и Кинопоиск: адрес у них один и задан в @match, чужому сайту они не достаются.
#
# Проверка адреса вдобавок написана на одних операторах (без endsWith, some, Array.isArray): если менеджер скриптов всё же запустит её
# в мире страницы, подменённые методы её не обманут.
CHECK = read('shared/check-address.js')
KP_DETECT = read('shared/kp-detect.js').replace('KP_API', A.ADDR['kinopub']['apiHost'])


def early_exit(also=(), kinopub=True, test=''):
    """Первая проверка скрипта: чужой сайт (или адрес Kinopub не задан) -> выход, остальной код ещё не разобран."""
    ok = ["h === 'example.com'"] + ["under('%s')" % h for h in also] + ([test] if test else []) + (['mine()'] if kinopub else [])
    if kinopub:   # свой Kinopub: не узнан адрес — спросить (один раз на все скрипты); известен — поделиться с остальными
        return CHECK + KP_DETECT + "  if (!(%s)) { kpBus(go); return; }\n  kpBus();\n" % ' || '.join(ok)
    return CHECK + "  if (!(%s)) return;\n" % ' || '.join(ok)


# ФРЕЙМЫ. Скрипты без @noframes (Krasview открывает фильм во фрейме поверх каталога) первой же строкой молчат в любом чужом фрейме:
# работают в верхнем окне и в нашем (id kvl-film, тот же домен: у чужого frameElement недоступен).
FRAME = read('shared/frame-guard.js').replace('HOSTS', '|'.join(h.split('.')[0] for h in KRASVIEW))

END = '*\u2215'   # вместо конца комментария внутри упакованного кода


def comment_fn(name, code):
    assert END not in code
    return "  const %s = function () {/*\n" % name + code.replace('*/', END) + "\n*/};\n"


def pack(head, code, early, page=''):
    """Скрипт для многих сайтов: наверху только проверка адреса, остальное лежит комментариями внутри функций (браузер пропускает их, не разбирая)
    и собирается через new Function, когда проверка пройдена. Только для мира расширения: там new Function настоящая, а GM-функции не видны странице.
    page: код для мира страницы, основной код получает его строкой PAGE_CODE."""
    assert re.search(r'^// @inject-into +content$', head, re.M), 'pack в мире страницы: сайт может подменить Function и забрать функции GM. Нужно inject=content и bundle(page=...)'
    # код лежит комментарием, `node --check` готового файла его не видит: проверяем синтаксис здесь
    for part in filter(None, [code, page]):
        r = subprocess.run(['node', '-e', "try { new Function(require('fs').readFileSync(0, 'utf8')) } catch (e) { console.error(e.message); process.exit(1) }"], input=part, capture_output=True, text=True)
        assert r.returncode == 0, 'синтаксис: ' + r.stderr
    names = [g for g in re.findall(r'^// @grant\s+(GM_\w+)', head, re.M)]
    vals = ', '.join("typeof %s === 'function' ? %s : undefined" % (n, n) for n in names)
    return ("(function () {\n" + comment_fn('CODE', code) + (comment_fn('PAGE', page) if page else '')
            + "  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('" + END.replace('\u2215', '\\u2215') + "', '*/'); };\n"
            + "  const go = function () {\n  let f;\n  try { f = new Function(%s, text(CODE)); } catch (e) { console.error('[%s] не запустился:', e); return; }\n" % (', '.join(js(n) for n in names + ['PAGE_CODE']), re.search(r'@name\s+(.+)', head).group(1).strip())
            + "  f(%s, %s);\n  };\n" % (vals, 'text(PAGE)' if page else "''")
            + early + "  go();\n})();\n")


# GM_xmlhttpRequest ходит на любой сайт с cookie пользователя, а @connect в Violentmonkey 2.50.0 не проверяется: свой список адресов в коде
def limit_xhr(hosts):
    return read('shared/limit-xhr.js').replace('HOSTS', js(list(hosts)))


def header(name, namespace, version, description, matches, grants=(), resources=(), connects=(), excludes=(), includes=(),
           inject=None, run_at='document-start', noframes=True, author=None, update='', download=''):
    L = ['// ==UserScript==']
    add = lambda k, v: L.append('// @%-12s %s' % (k, v))
    add('name', name); add('namespace', namespace); add('version', version); add('description', description)
    if author: add('author', author)
    add('homepageURL', PAGE)
    for m in list(matches) + [EXAMPLE]: add('match', m)
    for m in includes: add('include', m)
    for m in excludes: add('exclude', m)
    if noframes: L.append('// @noframes')
    for n, u in resources: add('resource', n + ' ' + u)
    for c in connects: add('connect', c)
    g = []
    for x in BASE_GRANTS + list(grants) + (['GM_getResourceText'] if resources else []):
        if x not in g: g.append(x)
    for x in g: add('grant', x)
    if inject: add('inject-into', inject)
    add('run-at', run_at)
    if update: add('updateURL', update)
    if download: add('downloadURL', download)
    L.append('// ==/UserScript==')
    return '\n'.join(L) + '\n\n'


def module(name, src):
    return '// ---------------------------------------------------------------------- модуль: %s\nMODULES.%s = function (%s) {\n%s\n};\n' % (name, name, ', '.join(GMN), src)


def src_file(name):
    return read('shared/' + name).strip()


def run_modules(modules, runner):
    return ('const MODULES = {};\n\n' + '\n'.join(module(n, s) for n, s in modules)
            + "\n// ---------------------------------------------------------------------- запуск\n"
            + "// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище\n"
            + "function run(name, prefix) {\n  const g = R.gm(prefix);\n  try { MODULES[name](%s); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }\n}\n" % ', '.join('g.' + n for n in GMN)
            + "function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }\n"
            + runner.strip() + '\n')


BETA = os.environ.get('RIKI_BETA') == '1'   # личная сборка tools/beta.py


def bundle(head, comment, schema, modules, runner, early='', prelude='', page=None, init='', frame='', pre=''):
    """schema: JS-литерал описания настроек (без name/version, их добавляет сборка); modules: [(имя, код)]; runner: код запуска (видит R, MODULES, run).
    page=dict(keys=[...], libs=[...], reload=bool): модули, runner и prelude работают в мире страницы без функций GM. keys: какие родные ключи GM им
    можно читать и писать (точное имя или 'начало*'), libs: имена @resource, reload: перезагрузить страницу после возврата кнопкой «Назад».
    menu: {имя: подпись} пункты меню Violentmonkey, которые страница может включить (R.command).
    init: код сразу после rikiInit, в мире скрипта (перенос настроек).
    frame: L.FRAME у скриптов без @noframes, ставится самой первой проверкой."""
    name = re.search(r'@name\s+(.+)', head).group(1).strip()
    top = head + '/*\n' + '\n'.join(' * ' + l if l else ' *' for l in comment.strip().split('\n')) + '\n */\n\n'
    code = (src_file('settings/index.js').replace("'__PAGE__'", js(PAGE)).replace("'__AUTHOR__'", js(AUTHOR)).replace("'__REPO__'", js(REPO)) + '\n\n'
            + '// ---------------------------------------------------------------------- настройки этого скрипта\n' + pre   # pre: объявления для самого описания
            +'const R = rikiInit(Object.assign({ name: %s, version: %s }, %s));\n' % (js(name), js(ver(head)), schema.strip()) + init
            + 'R.menu();\nif (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов\n')
    if BETA:   # номер беты для надписи в шапке Kinopub (sites/kinopub/beta-mark.js)
        code += "if (R.isKinopub(location.hostname) && R.version.split('.').length === 4) document.documentElement.setAttribute('data-riki-beta-' + R.id, R.version.split('.')[3]);\n"
    if page is None:
        code += prelude + run_modules(modules, runner)
        return top + (pack(head, code, frame + early) if early else '(function () {\n' + frame + code + '})();\n')
    code += 'if (R.page) return;\n' + src_file('bridge.js') + '\nR.whenOn(() => rikiBridge(R, PAGE_CODE, %s));\n' % js({'keys': page['keys'], 'libs': page.get('libs', []), 'reload': page.get('reload', False), **({'menu': page['menu']} if page.get('menu') else {})})
    return top + pack(head, code, frame + early, src_file('page.js') + '\nconst R = rikiPage(BOOT);\n' + prelude + run_modules(modules, runner))


# Свой адрес Kinopub и пометки, которых не должно быть в готовых файлах, лежат в tools/private.json: файл не публикуется.
# Без него сборка та же самая байт в байт, просто этих двух проверок нет.
_private = ROOT / 'tools/private.json'
PRIVATE = json.loads(_private.read_text(encoding='utf-8')) if _private.exists() else {}
MIRROR = PRIVATE.get('mirror')


def meta(src, key):
    m = re.search(r'^// @%s\s+(.+)$' % key, header_of(src), re.M)
    return m.group(1).strip() if m else ''


def shown_name(src):
    """Название, которое видит человек: @name менять нельзя (по нему Violentmonkey узнаёт скрипт), новое пишется в @name:ru."""
    return meta(src, 'name:ru') or meta(src, 'name')


def script_id(src):
    """id скрипта из его описания настроек в готовом файле ('' = описания нет)."""
    m = re.search(r"rikiInit\((?:Object\.assign\(\{[^\n]*?\}, )?\{\s*id: '([a-z0-9-]+)'", src)
    return m.group(1) if m else ''


def changes():
    """История версий из src/panel/changes.json: { id: [{ v, d, new, fix, better }] }, новые сверху."""
    return json.loads((SRC / 'panel/changes.json').read_text(encoding='utf-8'))


def check_changes(out):
    i, v = script_id(out), ver(out)
    assert i, 'в готовом файле не найден id скрипта'
    if (changes().get(i) or [{}])[0].get('v') != v:      # первая запись раскрыта на странице: это должна быть текущая версия
        sys.exit('Нет записи в src/panel/changes.json: скрипт «%s», версия %s. Добавьте в начало его списка { "v": "%s", "d": "ГГГГ-ММ-ДД", "new": [], "fix": [], "better": [] }.' % (i, v, v))


def write(fname, out, extra_bad=()):
    check_changes(out)
    for pat in [*([MIRROR.replace('.', r'\W{1,2}')] if MIRROR else []), r'/Users/', r'[\w.]+@(gmail|mail|yandex|ya|icloud)\.', r'password["\']?\s*[:=]\s*["\']', r'token=[\w-]{8}', r'ghp_', *extra_bad]:
        m = re.search(pat, out, re.I)
        assert not m, ('в сборке осталось: ' + pat, out[max(0, m.start() - 80):m.end() + 80])
    DIST.mkdir(parents=True, exist_ok=True)
    dst = DIST / fname
    dst.write_text(out, encoding='utf-8')
    print('written', fname, ver(out), len(out.encode('utf-8')), 'байт')


# ======================================================================================================================
# Uniplayer
# ======================================================================================================================
# Номер интерфейса Плеера для допов: [самый старый понятный, текущий]. Описание интерфейса: src/player/addon.js
CONTRACT = [1, 1]

# Имена кнопок старых отдельных скриптов и модулей Плеера 2.0 (vx, плавность, кадр, звук). addButton на них бросает исключение: старый
# скрипт спотыкается до обработки картинки и звука, поэтому второго слоя не будет. Кнопки набора называются a-*.
GLUE = '\n' + read('player/build/settings-and-buttons.js')

BOSS = '\n' + read('player/build/take-page.js')

# кнопки плеера: [ключ, селектор внутри .up-root, подпись]
HIDDEN_BUTTONS = {'play', 'pip', 'prev', 'next'}   # спрятаны, пока человек сам не включит; серии переключают названия слева внизу (episodes)
BUTTONS = [
    ('play', '.art-control-playAndPause', 'Пауза'), ('prev', '.art-control-prev', 'Предыдущая серия (значок внизу)'), ('next', '.art-control-next', 'Следующая серия (значок внизу)'),
    ('skip', '.up-skip-b', 'Назад и вперёд на 15 секунд'), ('episodes', '.up-ep-b', 'Соседние серии у названия'),
    ('list', '.art-control-up-episodes', 'Список серий'), ('volume', '.art-control-volume', 'Громкость'),
    ('time', '.art-control-time', 'Время'), ('speed', '.art-control-speed', 'Скорость'), ('quality', '.art-control-quality', 'Качество'),
    ('audio', '.art-control-audio', 'Озвучка и субтитры'),
    ('pip', '.art-control-pip', 'Картинка в картинке'), ('airplay', '.art-control-airplay', 'AirPlay'),
    ('fullscreen', '.art-control-fullscreen', 'Во весь экран'),
]


def uniplayer():
    """Тело uniplayer.user.js с патчами сборки «Плеер»."""
    up = body(read('player/uniplayer/index.js'))
    up = re.sub(r"  if \(W\.__uniplayer\) return;[^\n]*\n", "  const PREV = W.__uniplayer || null;   // старый экземпляр плеера: забираем страницу себе (см. запуск)\n  if (PREV && PREV.contract) return;     // второй такой же Плеер\n", up, count=1)
    assert 'const PREV' in up
    up = rep(up, "    function take(c, d, o) {\n", """    // запуск, перехваченный у другого экземпляра плеера; вернуть родной плеер умеет только он: оригинал video_Init у него
    let adopted = null;
    adapter.adopt = (c, raw, from) => { if (current || !raw) return; adopted = from; take(c, raw); };
    function take(c, d, o) {
""")
    up = rep(up, "        if (orig && origArgs) {", "        if (adopted && adopted.restoreNative) { try { adopted.restoreNative(); } catch (e) { warn(e); } return; }\n        if (orig && origArgs) {")
    # заслонку на родной плеер мог поставить и другой экземпляр
    up = rep(up, "if (holdStyle) holdStyle.remove();", "for (const n of D.querySelectorAll('#up-kp-hold')) n.remove();", 3)
    up = rep(up, "  W.__uniplayer = core.api;\n", """  core.api.bundle = 'player';
  core.api.contract = Object.freeze({ min: %d, v: %d });   // интерфейс для допов, см. src/player/addon.js
  // свойство закрыто: старый Плеер 2.0, загруженный позже, не отберёт страницу (присваивание у него бросит ошибку, и он остановится)
  try { Object.defineProperty(W, '__uniplayer', { value: core.api, enumerable: true, configurable: false, writable: false }); } catch (e) { warn(e); return; }
""" % tuple(CONTRACT))
    up = rep(up, "  core.api.adapter = adapter.id;\n", "  core.api.adapter = adapter.id;\n" + BOSS + GLUE)
    up, k = re.subn(r"    const lib = \{\n      art: .*?\n    \};\n", "    const LIB = lib;\n    const libs = { get art() { return LIB('artplayer'); }, get shaka() { return LIB('shaka'); }, get hls() { return LIB('hls'); } };\n", up, count=1, flags=re.S)
    assert k == 1
    core, rest = up.split('  // ADAPTERS\n', 1) if up.count('  // ADAPTERS\n') == 1 else (up, '')
    assert rest
    core = re.sub(r"(?<![\w.])lib\.(art|shaka|hls)\b", r"libs.\1", core)
    core = rep(core, "return { start, stop, msGuard, api, lib, setAccent:", "return { start, stop, msGuard, api, lib: libs, setAccent:")
    up = core + '  // ADAPTERS\n' + rest
    s = "const isNativeHere = () => { try { return"
    up = rep(up, s, "const isNativeHere = () => { if (R.nativePage()) return true; try { return", 2)
    up = rep(up, r"const HOST = /(^|\.)(kino\.pub|kino\.watch)$/;", "const HOST = { test: (h) => R.isKinopub(h) };   // официальные домены и свой адрес из настроек")
    up = rep(up, "const autoplayNext = () => { const v =", "const autoplayNext = () => { const own = R.val('autonext'); if (own !== 'site') return own === 'on'; const v =")
    up = head_font(up)
    up = rep(up, "'__VOICEFILES__'", json.dumps({k: {'url': MODEL_BASE + n, 'size': s, 'sha': h} for k, (n, s, h) in VOICE.items()}))
    up = rep(up, "'__SKIPDATA__'", json.dumps(DATA))   # метки пропуска (tools/skipdb/) лежат в той же папке data/
    return up


# Библиотеки плеера: @require выполнился бы на каждой подходящей странице (Artplayer сразу вставляет свой CSS), в том числе на чужом
# сайте с адресом /item/view/*. Поэтому это @resource: текст исполняется, только когда плеер действительно нужен.
# родные ключи GM, которые читает и пишет Uniplayer и «кадр»
PLAYER_KEYS = ['enabled', 'net:*', 'kp-enabled', 'accent', 'accentOwn', 'bar', 'wheel', 'cover', 'coverPat', 'coverTheme', 'hoverPrewarm:*', 'lazy', 'mediaKeys', 'muted', 'pausehide', 'fpsPin', 'fpsFold', 'awayPause', 'wake', 'coverLast', 'barFrames', 'loadInfo', 'ahead', 'aheadBy', 'netWarn', 'origBtn', 'origSec', 'origBack', 'origTop', 'origRu', 'origSubs', 'origVoiceOn', 'origVoice', 'subSize', 'subColor', 'subBack', 'subPos', 'subShift', 'audioShift', 'voice', 'voiceAmount', 'skip', 'skipIntro', 'skipRecap', 'skipCredits', 'skipWait', 'q', 'rate', 'timeLeft', 'hideTime', 'fps', 'vol', 'settings']
LIBS_JS = '\n' + read('player/build/libs.js')


def resources(usrc, hls=True):
    out = []
    for l in header_of(usrc).splitlines():
        if l.startswith('// @require'):
            u = l.split(None, 2)[2].strip()
            n = 'artplayer' if 'artplayer' in u else 'shaka' if 'shaka' in u else 'hls'
            if n != 'hls' or hls: out.append((n, u))
    assert len(out) == (3 if hls else 2), out
    return out


AUTONEXT = "{ key: 'autonext', type: 'choice', def: 'site', live: true, label: 'Следующая серия сама', options: [['site', 'Как в настройках сайта'], ['on', 'Включать'], ['off', 'Не включать']] },"


def buttons_js(buttons):
    return 'R.buttons = %s;\n' % js([[k, s] for k, s, _ in BUTTONS + buttons])


# ======================================================================================================================
# Допы к Плееру: отдельные скрипты, которые подключаются к нему через window.__uniplayer (src/player/addon.js)
# ======================================================================================================================
def addon_js():
    return read('player/addon.js').strip() + '\n'


ADDON_WHEN = "{ script: 'player', name: 'Плеер', api: %d, why: 'Нужен «Плеер»' }" % CONTRACT[1]   # условие when для описания настроек допа


# Мягкий переход на фильм (Kinopub): плеер должен стоять на страницах-списках заранее, поэтому они в @match. Список должен совпадать
# с SOFT в src/sites/kinopub/softnav.js, это проверяет check_soft(). Не «/new*»: тогда скрипты стали бы подключаться к «/news/…».
SOFT_PAGES, SOFT_DEEP = A.SOFT_PAGES, A.SOFT_DEEP   # src/shared/addresses.json


def soft_matches():
    return ['*://*/%s%s' % (p, tail) for p in SOFT_PAGES for tail in ('', '/', '?*')] + ['*://*/' + p for p in SOFT_DEEP]


def check_soft():
    """Каждый путь из @match проходит какую-нибудь регулярку SOFT, и каждая регулярка находит свой путь в @match."""
    res = [re.compile(x) for x in A.SOFT]
    assert len(res) >= 9, len(res)
    examples = SOFT_PAGES + ['favorites/view', 'selection/index', 'selection/top', 'selection/views', 'selection/categories', 'selection/subscribe', 'selection/view/5/name',
                             'history/index', 'history/index/u', 'history/search', 'watchlist/u', 'kinoblog/index', 'kinoblog/search', 'kinoblog/section/x', 'media/new-serial-episodes', 'item/search']
    paths = ['/' + x for x in examples]
    matched = [glob.split('://*')[1] for glob in soft_matches()]
    for p in paths:
        assert any(r.search(p) for r in res), ('в @match есть, а в SOFT нет', p)
        assert any(re.fullmatch(re.escape(m).replace(r'\*', '.*'), p) for m in matched), ('пример не подходит под @match', p)
    for r in res:
        assert any(r.search(p) for p in paths), ('в SOFT есть, а в @match нет', r.pattern)


def player_matches():
    check_soft()
    kv = [m % h for h in KRASVIEW for m in ('https://%s/*', 'https://*.%s/*')]
    return ['*://*%s*' % A.KP['paths']['view']] + soft_matches() + kv


def addon_module(src, names, order={}):
    """Модуль, который умеет выключаться: слушатели, таймеры, стили и наблюдатели берёт из LIFE. names: [(кнопка в исходнике, порядок)], order: новый порядок."""
    src = body(src)
    for n, idx in names:
        src = rep(src, "HOST.addButton(h, btn, '%s', %d" % (n, idx), "HOST.addButton(h, btn, 'a-%s', %s" % (n, order.get(n, idx)))
    src = re.sub(r"(?m)^(  |  for \([^\n]*\) )(window|document|document\.documentElement|W)\.addEventListener\(", r"\1LIFE.listen(\2, ", src)
    src = re.sub(r"(?<![\w.])setInterval\(", "LIFE.setInterval(", src)
    src = re.sub(r"new MutationObserver\(", "new LIFE.MutationObserver(", src)
    src = re.sub(r"(?<![\w.])GM_addStyle\(", "LIFE.addStyle(", src)
    # только новый Плеер: родной плеер и старые экземпляры не обслуживаем
    src, k = re.subn(r"    up\(\) \{ try \{ const u = UW\.__uniplayer; [^\n]*\n", "    up() { const u = UW.__uniplayer; return u && u.claimed && u.contract ? u : null; },\n", src)
    assert k == 1
    src, k = re.subn(r"      const root = document\.querySelector\('media-player'\);\n      return root [^\n]*\n", "      return null;\n", src)
    assert k == 1
    assert not re.search(r"(?m)^  (window|document|W)\.addEventListener", src)
    return src


def before_end(src, code):
    assert src.rstrip().endswith('})();')
    return src.rstrip()[:-len('})();')] + code + '})();'


# Мосты между модулями (__vxPanel, __kaSnd...): старый отдельный скрипт, загруженный позже, не должен подменить их своими
OWN_BRIDGE = "  const ownBridge = (k, v) => { Object.defineProperty(window, k, { configurable: true, enumerable: true, get: () => v, set() { /* старый отдельный скрипт */ } }); };\n"


def defaults(src):
    """Значения DEFAULTS из исходника модуля: описание настроек не хранит свою копию."""
    i = src.index('const DEFAULTS = {'); j = src.index('\n  };', i)
    r = subprocess.run(['node', '-e', src[i:j] + '\n};console.log(JSON.stringify(DEFAULTS))'], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


# Старый отдельный скрипт звука патчит createMediaElementSource страницы. Наш источник берём чистым методом (из пустого iframe),
# тогда он не встанет в чужую цепочку и звук не обработается дважды.
CLEAN = '\n' + read('addons/sound/clean-source.js')


def clean_source(src, call, new):
    mark = "(function () {\n  'use strict';\n"
    assert src.count(mark) >= 1
    return rep(src, call, new).replace(mark, mark + CLEAN.lstrip('\n'), 1)
