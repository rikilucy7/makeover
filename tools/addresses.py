"""Адреса сайтов из src/shared/addresses.json и куски кода, которые подставляются вместо меток /*@addr имя*/ в исходниках.
Метка заменяется готовым куском (строка в кавычках, регулярка или часть адреса), поэтому итоговый текст сборки тот же, что с адресом в исходнике.
Адреса зеркала Kinopub здесь нет и быть не должно: он берётся из настроек (shared/kinopub.hosts)."""
import json, pathlib, re

ADDR = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'src/shared/addresses.json').read_text(encoding='utf-8'))
KV, EXT, KP = ADDR['krasview'], ADDR['external'], ADDR['kinopub']
HOSTS = [x['host'] for x in KV['hosts']]                          # все домены Krasview
PLAYER_HOSTS = [x['host'] for x in KV['hosts'] if x['player']]    # домены, где работает Плеер
CONNECT = [v['connect'] for v in EXT.values() if isinstance(v, dict) and 'connect' in v]
CATALOG_HOST = KV['sections']['/movie']
SOFT_PAGES = KP['softPages'].split()
SOFT_DEEP = KP['softDeep']
SOFT = KP['soft']


def _q(s):          # строка JS в одинарных кавычках
    assert "'" not in s and '\\' not in s and '\n' not in s, s
    return "'" + s + "'"


def _rx(s):         # текст пути внутри регулярки JS
    return s.replace('.', r'\.').replace('/', r'\/')


def _hosts_re(hosts):
    zones = {h.rsplit('.', 1)[1] for h in hosts}
    assert len(zones) == 1, 'в одной регулярке домены из одной зоны: %s' % hosts
    return r'/(^|\.)(%s)\.%s$/' % ('|'.join(h.rsplit('.', 1)[0] for h in hosts), zones.pop())


def _codes():
    assert len(set(KV['sections'].values())) == 1, 'фильтр по тегам живёт на одном домене каталога'
    p, k = KV['paths'], KP['paths']
    view = _rx(k['view'])
    ki = EXT['kpImages']
    c = {
        'kv.hostsRe': _hosts_re(HOSTS),
        'kv.playerHostsRe': _hosts_re(PLAYER_HOSTS),
        'kv.catalogRe': r'/(^|\.)%s$/' % _rx(CATALOG_HOST),
        'kv.search': _q(p['search']),
        'kv.catalogHost': _q(CATALOG_HOST),
        'kv.filmSections': '{ %s }' % ', '.join('%s: %s' % (_q(k), _q(v)) for k, v in KV['filmSections'].items()),
        'kv.posterSizeRe': r'/(\/%s\/channel\/\d+\/[0-9a-f]+)_\d+(\.\w+)$/i' % _rx(KV['imageHost']),
        'kv.videoSrcRe': '/%s\\?/' % _rx(p['videoSrc']),
        'kv.serieNext': _q(p['serieNext']),
        'kv.videoNext': _q(p['videoNext']),
        'kv.catalogMovie': 'https://%s/movie' % KV['sections']['/movie'],     # внутри шаблонной строки, без кавычек
        'ext.kpRating': _q(EXT['kpRating']['base']),
        'ext.kpImages': _q(ki['base']),
        'ext.kpBig': _q(ki['big']),
        'ext.kpCard': _q(ki['card']),
        'ext.avatarsRe': r'/^https:\/\/%s\//' % _rx(EXT['avatars']['host']),
        'ext.kpFilm': _q(EXT['kpFilm']),
        'ext.imdbFind': _q(EXT['imdbFind']),
        'kp.view': _q(k['view']),
        'kp.search': _q(k['search']),
        'kp.searchRaw': k['search'],                                           # внутри шаблонной строки, без кавычек
        'kp.playlist': _q(k['playlist']),
        'kp.marktime': _q(k['marktime']),
        'kp.updateWatching': _q(k['updateWatching']),
        'kp.viewStartRe': r'/^%s\d+/' % view,
        'kp.viewStartIdRe': r'/^%s(\d+)/' % view,
        'kp.viewIdRe': r'/%s(\d+)/' % view,
        'kp.filmRe': r'/^%s\d+(\/s\d+e\d+)?(\/[^\/]*)?\/?$/' % view,
        'kp.softList': '[\n' + ''.join('    /%s/,\n' % s for s in SOFT) + '  ]',
    }
    for sec, host in KV['sections'].items():
        c['kv.sec' + sec.replace('/', '.')] = _q('https://%s%s' % (host, sec))
    return c


CODES = _codes()


def substitute(text, where):
    def one(m):
        if m.group(1) not in CODES:
            raise SystemExit('%s: неизвестный адрес /*@addr %s*/' % (where, m.group(1)))
        return CODES[m.group(1)]
    return re.sub(r'/\*@addr ([\w.-]+)\*/', one, text)
