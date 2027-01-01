// ======================================================================================================================
// МОСТ: модули, которым нужен мир страницы (плееры, перехват функций сайта), работают в нём БЕЗ функций GM.
// Скрипт стоит в мире расширения (@inject-into content): там проверка адреса, настройки и хранилище, страница туда не дотягивается.
// В мир страницы уходит inline-<script> с кодом модулей и снимком их собственных настроек (rikiPage в page.js). Обратно по событиям
// DOM (detail = строка JSON) приходят только такие просьбы:
//   { set: ключ, v }   записать родной ключ модуля: только из списка keys (точное имя или «начало*»), не больше 1 МБ
//   { del: ключ }      удалить такой же ключ
//   { lib: имя }       текст библиотеки из @resource, объявленной этим скриптом
//   { describe: 1 }    свои пункты для окна настроек плеера (src/shared/settings/describe.js)
//   { opt: ключ, v }   изменить один из них, как на странице настроек
//   { menu: имя }      показать пункт меню Violentmonkey из списка menu этого скрипта (подпись задаёт сборка); нажатие приходит обратно { cmd: имя }
// Адреса сайтов, чужие настройки и запросы в сеть через мост получить нельзя. На чужом сайте до моста дело не доходит.
// ======================================================================================================================
function rikiBridge(R, code, o) {
  'use strict';
  const D = document, ch = 'rb' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join('');
  const allowed = (k) => typeof k === 'string' && k.length < 200 && !k.startsWith('riki:') && o.keys.some((p) => (p.endsWith('*') ? k.startsWith(p.slice(0, -1)) : k === p));
  const G = R.gm('');
  const ids = Object.keys(R._.own).filter((id) => !id.startsWith('shared/') && !(R.power && id === R.id + '/on')).map((id) => id.slice(R.id.length + 1));
  const vals = () => { const v = {}; for (const k of ids) v[k] = R.val(k); return v; };
  const send = (m) => D.dispatchEvent(new CustomEvent(ch + 'p', { detail: JSON.stringify(m) }));
  let alive = false;
  const shown = new Set();
  D.addEventListener(ch + 'c', (e) => {
    let m; try { m = JSON.parse(e.detail); } catch (x) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.hi) alive = true;
    else if (typeof m.lib === 'string') { if (o.libs.includes(m.lib)) { let t = ''; try { t = GM_getResourceText(m.lib); } catch (x) { /* ignore */ } send({ lib: m.lib, text: t || '' }); } }
    else if (m.describe) send({ rows: R.describe() });
    else if (typeof m.opt === 'string') { if (ids.includes(m.opt) && e.detail.length < 1e5) R.set(m.opt, m.v); }
    else if (typeof m.menu === 'string') {
      if (!Object.hasOwn(o.menu || {}, m.menu) || shown.has(m.menu) || typeof GM_registerMenuCommand !== 'function') return;
      shown.add(m.menu); GM_registerMenuCommand(o.menu[m.menu], () => send({ cmd: m.menu }));
    } else if ('set' in m) { if (allowed(m.set) && m.v !== undefined && e.detail.length < 1e6) G.GM_setValue(m.set, m.v); }
    else if ('del' in m) { if (allowed(m.del)) G.GM_deleteValue(m.del); }
  });
  // изменение со страницы настроек в этой же вкладке: модулям нужен и родной ключ (повтор своей записи страница отбрасывает)
  const native = (k) => { const it = R._.own[R.id + '/' + k]; if (it && it.gm && allowed(it.gm)) send({ gm: it.gm, v: G.GM_getValue(it.gm) }); };
  for (const k of ids) R.on(k, (v) => { send({ on: k, v, vals: vals() }); native(k); });
  const gm = {};
  for (const k of G.GM_listValues()) if (allowed(k)) gm[k] = G.GM_getValue(k);
  for (const k of o.keys) if (!k.endsWith('*')) R.listen(k, (v) => send({ gm: k, v }));
  const boot = { id: R.id, version: R.version, url: R.url, ch, vals: vals(), gm, kinopub: R.isKinopub(location.hostname), native: R.nativePages() };
  // плеер, вернувшийся из bfcache, держит старые настройки и записал бы их поверх новых: загружаем страницу заново. Только если плеер
  // на ней строился (data-up-used): список с ожидающим плеером не перезагружаем, а помечаем, и мягкий переход с него выключается
  if (o.reload) window.addEventListener('pageshow', (e) => { if (!e.persisted) return; if (D.documentElement.hasAttribute('data-up-used')) location.reload(); else D.documentElement.setAttribute('data-up-stale', '1'); });
  const put = () => {
    const s = D.createElement('script');
    s.textContent = '(function(BOOT){' + code + '\n})(' + JSON.stringify(boot) + ');';
    (D.head || D.documentElement).appendChild(s); s.remove();
    if (!alive) console.warn('[' + R.id + '] сайт запретил запуск кода (CSP), скрипт здесь не работает');
  };
  if (D.documentElement) put(); else { const mo = new MutationObserver(() => { if (D.documentElement) { mo.disconnect(); put(); } }); mo.observe(D, { childList: true }); }
}
