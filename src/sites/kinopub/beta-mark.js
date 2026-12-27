//! только в бета-сборке (tools/beta.py): номер беты в шапке рядом с кнопкой темы, чтобы было видно, что стоит на самом деле
//! Номер каждого скрипта лежит на <html> в data-riki-beta-<id> (ставит L.bundle). У скрипта, который отстал или не менялся, свой номер пишем рядом
(function () {
  'use strict';
  const NAMES = { player: 'плеер', 'player-sound': 'звук', 'player-picture': 'картинка', udar: 'удар' };
  const num = (id) => document.documentElement.getAttribute('data-riki-beta-' + id);
  GM_addStyle(`.kpr-beta-mark { flex: none; align-self: center; margin-right: var(--kp-space-1); padding: 5px 10px; border-radius: var(--rk-r-full); background: var(--kpr-on-bg); color: var(--kpr-on-fg); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-medium); line-height: 1.2; white-space: nowrap; }`);

  function mount() {
    const bar = document.querySelector('.kp-topbar .ms-auto'), own = num(R.id);
    if (!bar || !own) return;
    let mark = bar.querySelector('.kpr-beta-mark');
    if (!mark) {
      mark = document.createElement('span');
      mark.className = 'kpr-beta-mark';
      let next = bar.querySelector('.tl-toggle') || bar.querySelector('.dropdown');
      while (next && next.parentNode !== bar) next = next.parentNode;
      bar.insertBefore(mark, next);
    }
    mark.textContent = ['Бета ' + own, ...Object.keys(NAMES).filter((id) => num(id) && num(id) !== own).map((id) => NAMES[id] + ' ' + num(id))].join(' · ');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  window.addEventListener('load', mount, { once: true });   // остальные скрипты уже записали свои номера
  document.addEventListener('kp-softnav:load', mount);
})();
