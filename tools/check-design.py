#!/usr/bin/env python3
"""Стили берут значения из шкалы src/shared/design/tokens.css (правила: docs/design.md).
Запуск: python3 tools/check-design.py [часть пути] — печатает файл, строку и значение мимо шкалы; код 1, если такие есть.
Исключение помечается в той же строке: /* design: почему */"""
import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / 'src'
DIRS = ('sites/kinopub', 'player', 'addons', 'shared/settings')
# em и единицы контейнера считаются от уже выбранного размера, поэтому разрешены; размеры в px и rem только из шкалы
RAW = r'(?<![\w.#-])(?!0(?:px|rem)?\b)\d*\.?\d+(?:px|rem)\b'
RULES = (
    ('размер букв', r'(?<![-\w])font-size\s*:\s*([^;}`]+)', RAW),
    ('скругление', r'border(?:-[a-z]+){0,2}-radius\s*:\s*([^;}`]+)', RAW),
    ('отступ', r'(?<![-\w])(?:gap|row-gap|column-gap)\s*:\s*([^;}`]+)', RAW),
    ('жирность', r'font-weight\s*:\s*([^;}`]+)', r'\b\d{3}\b'),
    ('тень', r'box-shadow\s*:\s*([^;}`]+)', r'(?<!inset )\b0 \d+px \d+px'),
    ('время', r'(?<![-\w])transition\s*:\s*([^;}`]+)', r'(?<![\w.])(?!0m?s)\d*\.?\d+m?s\b'),
)


def check(path):
    for n, line in enumerate(path.read_text(encoding='utf-8').split('\n'), 1):
        if '/* design:' in line:
            continue
        for name, prop, raw in RULES:
            for value in re.findall(prop, line):
                if 'clamp(' not in value and re.search(raw, value):
                    yield n, name, value.strip()


def main(part=''):
    bad = [(f.relative_to(SRC), *hit) for d in DIRS for f in sorted((SRC / d).rglob('*')) if f.suffix in ('.css', '.js') and part in str(f) for hit in check(f)]
    for f, n, name, value in bad:
        print(f'{f}:{n}: {name} мимо шкалы: {value[:80]}')
    print(f'дизайн: мимо шкалы {len(bad)}')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:2]))
