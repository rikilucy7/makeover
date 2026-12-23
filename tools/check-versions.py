#!/usr/bin/env python3
"""Номера версий против выпуска: байты скрипта в dist/ другие, а номер не выше = выпуск стоит.

Без этого Violentmonkey не увидит обновления. Выпуск = ветка main (другая: RELEASE_BASE=<ревизия>).
Запуск: python3 tools/check-versions.py [имя…]  (имя без .user.js; без имён проверяются все скрипты).
"""
import os, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def git(*args):
    return subprocess.run(['git', '-C', str(ROOT), *args], capture_output=True)


def version(data, where):
    m = re.search(rb'(?m)^// @version\s+(\S+)', data)
    if not m:
        sys.exit('Нет @version: %s' % where)
    text = m.group(1).decode()
    return text, tuple(int(x) for x in text.split('.'))


def main(names):
    base = os.environ.get('RELEASE_BASE', 'main')
    if not (ROOT / '.git').exists():
        print('номера версий не проверяются: это копия без git')
        return
    if git('rev-parse', '--verify', '--quiet', base + '^{commit}').returncode:
        sys.exit('Номера не проверены: в git нет ревизии выпуска «%s» (задайте RELEASE_BASE).' % base)
    errors = []
    for path in sorted((ROOT / 'dist').glob('*.user.js')):
        name = path.name[:-len('.user.js')]
        if names and name not in names:
            continue
        old = git('show', '%s:dist/%s' % (base, path.name))
        if old.returncode:
            continue                       # новый скрипт: сравнивать не с чем
        new = path.read_bytes()
        if new == old.stdout:
            continue
        a, ka = version(old.stdout, '%s:dist/%s' % (base, path.name))
        b, kb = version(new, 'dist/' + path.name)
        if kb <= ka:
            errors.append('  %s: файл изменён, а номер %s не выше выпущенного %s' % (name, b, a))
    if errors:
        sys.exit('Поднимите номера версий (сравнение с «%s»):\n%s' % (base, '\n'.join(errors)))


if __name__ == '__main__':
    main(sys.argv[1:])
