#!/usr/bin/env python3
"""Проверка готовых файлов перед выкладкой: ничего личного, лицензии чужого кода на месте, адреса обновления верные.

Любое нарушение останавливает сборку. Запуск: python3 tools/check-dist.py (вызывается из build-all.py).
"""
import json, re, sys
import rikilib as L

# чего в готовых файлах быть не должно: родные адреса Kinopub, пути этой машины, почта, рабочие заметки
FORBIDDEN = [
    *([L.MIRROR.replace('.', r'\W{1,2}')] if L.MIRROR else []), *L.PRIVATE.get('forbidden', []), r'kino\W{1,2}pub', r'kino\W{1,2}watch', r'from\W{1,2}riki',
    r'/Users/', r'/private/tmp', r'/\*@include',   # последнее: вставка, которую сборщик не раскрыл
    r'[\w.+-]+@(gmail|googlemail|mail|yandex|ya|icloud|me|outlook|hotmail|proton|protonmail|bk|list|inbox)\.[a-z]{2,}',
]
# чужой код в файле = его автор и лицензия в нём же
LICENSES = {
    'player-picture.user.js': ['Copyright (c) 2015-2018, bacondither', 'Redistribution and use in source and binary forms',
                               'RAVU-Lite r2', 'https://www.gnu.org/licenses/lgpl-3.0.html',
                               'Anime4K (MIT, Copyright (c) 2019-2021 bloc97)', 'https://github.com/bloc97/Anime4K, тег v4.0.1', 'hzwer/Practical-RIFE, MIT',
                               'Copyright (c) 2021 Advanced Micro Devices, Inc.', 'GPUOpen-Effects/FidelityFX-FSR',
                               'https://huggingface.co/PianoNic/LiveActionSR-2x', 'MIT License, Copyright (c) 2026 PianoNic', '(CC) Blender Foundation | mango.blender.org'],
    'udar.user.js': ['Depth Anything V2 Small (Apache-2.0'],
    'krasview-redesign.user.js': ['Bootstrap Icons, bi-search, MIT', 'bootstrap-icons hand-thumbs-up-fill, MIT'],
}


def main():
    errors = []
    catalog = (L.DIST / L.CATALOG).read_text(encoding='utf-8')
    scripts = json.loads(catalog)['scripts']
    files = sorted(L.DIST.glob('*.user.js'))
    if sorted(s['url'] for s in scripts) != [L.PUBLISH + f.name for f in files]:
        errors.append('каталог: список адресов не совпадает с файлами и адресом публикации ' + L.PUBLISH)
    for path in [*files, L.DIST / L.CATALOG]:
        text = path.read_text(encoding='utf-8')
        for pat in FORBIDDEN:
            m = re.search(pat, text, re.I)
            if m:
                errors.append('%s: осталось «%s»: …%s…' % (path.name, pat, text[max(0, m.start() - 60):m.end() + 40].replace('\n', ' ')))
        for need in LICENSES.get(path.name, []):
            if need not in text:
                errors.append('%s: пропала строка лицензии «%s»' % (path.name, need))
        if path.suffix == '.js':
            head = L.header_of(text)
            if not re.search(r'(?m)^// @author\s+%s$' % re.escape(L.AUTHOR), head):
                errors.append('%s: нет @author %s' % (path.name, L.AUTHOR))
            # выкладка: обновления только из makeover (L.REPO), локальная проверочная сборка сверяется со своим адресом ниже
            if not L.LOCAL and not re.search(r'(?m)^// @updateURL\s+\S*/rikilucy7/makeover/', head):
                errors.append('%s: @updateURL не из rikilucy7/makeover' % path.name)
            for key in ('updateURL', 'downloadURL'):
                if not re.search(r'(?m)^// @%s\s+%s$' % (key, re.escape(L.PUBLISH + path.name)), head):
                    errors.append('%s: нет @%s %s' % (path.name, key, L.PUBLISH + path.name))
    for name in LICENSES:
        if not (L.DIST / name).exists():
            errors.append('нет файла ' + name)
    if errors:
        sys.exit('Готовые файлы нельзя выкладывать:\n  ' + '\n  '.join(errors))
    print('проверка выкладки: %d скриптов и каталог чистые' % len(files))


if __name__ == '__main__':
    main()
