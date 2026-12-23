#!/usr/bin/env python3
"""Каталог установки для «Панели скриптов» из шапок готовых файлов: dist/catalog.json. Набор один, общий; сырое помечено «эксперимент».
Запуск: python3 tools/build-catalog.py [--copy папка]   --copy кладёт рядом каталог и сами скрипты (папка, которую раздаёт локальный сервер).
Новый скрипт = строка в списке ниже. Адрес публикации: PUBLISH в tools/rikilib.py."""
import json, re, shutil, sys, pathlib
import rikilib as L

# имя файла: дополнительные поля (needs = id скрипта, без которого этот не работает; beta = эксперимент)
SCRIPTS = {
    'panel': {}, 'player': {}, 'player-sound': {'needs': 'player'}, 'player-picture': {'needs': 'player'}, 'udar': {'needs': 'player', 'beta': True},
    'kinopub-redesign': {}, 'krasview-redesign': {}, 'kinopoisk-redesign': {}, 'hdrezka': {}, 'youtube': {}, 'fishki': {},
}
OPTIONAL = {'udar'}   # делается отдельно: попадает в каталог, когда есть готовый файл с разделом настроек
out = L.DIST
out.mkdir(exist_ok=True)
copy = pathlib.Path(sys.argv[sys.argv.index('--copy') + 1]) if '--copy' in sys.argv else None


def field(src, k):
    return re.search(r'^// @%s\s+(.+)$' % k, L.header_of(src), re.M).group(1).strip()


KEEP = 30   # версий в истории на скрипт
logs = L.changes()


def older(a, b):
    """a не новее b."""
    return [int(x) for x in a.split('.')] <= [int(x) for x in b.split('.')]


scripts = []
# подписи в списке «Панели»: две строки без обрезки (ключ = id скрипта)
SHORT = {
    'player': 'Плеер для Kinopub и Krasview: озвучка, качество, субтитры, серии, кадр без чёрных полос.',
    'player-sound': 'Дополнение к Плееру: ровная громкость (ночной режим), разборчивая речь, настройки для наушников и телевизора.',
    'player-picture': 'Дополнение к Плееру: чёткость, цвета, тени.',
    'udar': 'Дополнение к Плееру: огонь из фильма выходит на чёрные полосы. Заметно редко.',
    'kinopub-redesign': 'Быстрые списки, узкое меню, тёмная и светлая темы, длительность на постерах.',
    'krasview-redesign': 'Новый вид каталога и страницы фильма, темы, без рекламы.',
    'kinopoisk-redesign': 'Тёмная и светлая темы, без рекламы, кнопки «Смотреть» на странице фильма.',
    'youtube': 'Быстрый запуск, нужное качество, громкость колесом, тема как в системе.',
    'hdrezka': 'Видео не встаёт на паузу, когда вы ушли на другую вкладку.',
}

for n, extra in SCRIPTS.items():
    f = L.DIST / (n + '.user.js')
    src = f.read_text(encoding='utf-8') if f.exists() else ''
    i = L.script_id(src)
    if not i:
        assert n in OPTIONAL, 'нет файла или раздела настроек: ' + n
        print('пропущен', n)
        continue
    desc = SHORT.get(i) or re.split(r'(?<=[.!;])\s', field(src, 'description'))[0].rstrip(';')   # карточке хватает первой фразы
    log = [e for e in logs.get(i, []) if older(e['v'], field(src, 'version'))][:KEEP]
    scripts.append({'id': i, 'name': L.shown_name(src), 'version': field(src, 'version'), 'description': desc, 'url': L.PUBLISH + f.name, **extra, 'changes': log})
    if copy: shutil.copy(f, copy / f.name)
p = out / L.CATALOG
text = json.dumps({'schema': 1, 'name': 'Скрипты', 'scripts': scripts}, ensure_ascii=False, indent=1) + '\n'
assert len(text) < 900000, ('каталог больше, чем примет Панель', len(text))
p.write_text(text, encoding='utf-8')
if copy: shutil.copy(p, copy / p.name)
print('written', p.name, len(scripts), 'скриптов')
