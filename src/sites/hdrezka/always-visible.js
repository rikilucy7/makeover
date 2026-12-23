// ==UserScript==
// @name         Rezka Always Visible
// @include      *://*rezka*/*
// @include      *://*hdrezka*/*
// @include      *://*.kinescopecdn.net/*
// @include      *://*.kinescope.io/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const fake = (prop, val) => {
    try {
      Object.defineProperty(Document.prototype, prop, {
        get: () => val,
        configurable: true,
      });
    } catch (e) {}
  };
  fake('hidden', false);
  fake('webkitHidden', false);
  fake('visibilityState', 'visible');
  fake('webkitVisibilityState', 'visible');

  Document.prototype.hasFocus = () => true;
  window.onblur = null;

  const kill = (e) => {
    if (e.target === window || e.target === document) {
      e.stopImmediatePropagation();
    }
  };
  ['visibilitychange', 'webkitvisibilitychange', 'blur', 'focusout', 'pagehide', 'freeze']
    .forEach((t) => {
      window.addEventListener(t, kill, true);
      document.addEventListener(t, kill, true);
    });

  ['onblur', 'onvisibilitychange'].forEach((p) => {
    try {
      Object.defineProperty(window, p, { set() {}, get: () => null, configurable: true });
      Object.defineProperty(document, p, { set() {}, get: () => null, configurable: true });
    } catch (e) {}
  });
})();