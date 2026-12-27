//! мир страницы: запросы самого сайта (ui.js: папки закладок, голоса, «просмотрено») тоже переживают смену ключа, см. csrf.js
(function () {
  'use strict';
  /*@include csrf.js*/

  const send = window.fetch.bind(window);
  window.fetch = (url, init) => (init && init.method === 'POST' && init.headers && new Headers(init.headers).has('X-CSRF-Token') ? csrfFetch(send, url, init) : send(url, init));
})();
