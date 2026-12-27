#!/usr/bin/env python3
"""Собирает все скрипты набора и каталог установки, в конце проверяет номера версий. Запуск: python3 tools/build-all.py"""
import os, pathlib, subprocess, sys
D = pathlib.Path(__file__).resolve().parent
subprocess.run([sys.executable, str(D / 'check-design.py')], check=True)   # значения мимо общей шкалы (docs/design.md)
for n in ('kinopub-redesign', 'redesign', 'kinopoisk-redesign', 'rezka', 'youtube', 'player', 'player-sound', 'player-picture', 'udar', 'fishki', 'panel', 'catalog'):
    subprocess.run([sys.executable, str(D / ('build-%s.py' % n))], check=True)
subprocess.run([sys.executable, str(D / 'check-dist.py')], check=True)   # личное, лицензии, адреса обновления
if not os.environ.get('RIKI_PUBLISH'):   # локальная сборка не выпуск, номера в ней не сверяются
    subprocess.run([sys.executable, str(D / 'check-versions.py')], check=True)   # забытый номер версии останавливает выпуск
