//! Подсказки вместо системных. Системная от title встаёт под курсор, закрывает соседние пункты и мешает щёлкнуть, управлять ею нельзя.
//! Разметку менять не нужно: пока мышь над элементом с title, title снят (иначе браузер покажет свою), после ухода он возвращается.
//! Bootstrap на сайте уносит title в data-bs-original-title: подпись берём и оттуда, а его собственную подсказку гасит скрипт сайта.
//! Мышь проходит насквозь. Место: у меню и окна сбоку от него, у остального там, где не закрыты другие кнопки.
//! rikiTips(root): включить внутри root (элемент или document). Два скрипта на одной странице не спорят: title достаётся первому.
  const rikiTips = (root) => {
    const WAIT = 500, AGAIN = 400, GAP = 8;      // мс до показа; мс, пока соседняя подсказка появляется сразу; отступ, px
    const NAMES = ['title', 'data-bs-original-title'];
    const caption = (el) => el.getAttribute(NAMES[0]) || el.getAttribute(NAMES[1]);
    const strip = (el) => { for (const n of NAMES) el.removeAttribute(n); };
    const WINDOW = '.up-menu, .up-ext, .dropdown-menu, [role=menu], [role=dialog]';
    const CONTROL = 'a, button, input, select, textarea, label, summary, [role=button], [title], .up-btn, .up-it';
    const LOOK = 'all:initial;position:fixed;inset:auto;margin:0;box-sizing:border-box;width:max-content;max-width:min(24em,60vw);padding:.45em .75em;border-radius:.6em;'
      + 'background:rgba(18,17,14,.95);color:#f3efe7;box-shadow:0 10px 28px rgba(0,0,0,.35),0 0 0 1px rgba(255,255,255,.08);'
      + 'font:500 clamp(13px,.95vw,26px)/1.35 var(--rk-font,system-ui),system-ui,sans-serif;white-space:pre-line;overflow-wrap:anywhere;pointer-events:none;';
    let cur = null, text = '', timer = 0, guard = 0, box = null, hidAt = -1e9;

    // прячем, убирая со страницы: all:initial в LOOK сильнее правила браузера «закрытый popover не виден»
    const shown = () => !!box && box.isConnected;
    const hide = () => { clearTimeout(timer); clearInterval(guard); if (shown()) { box.remove(); hidAt = performance.now(); } };
    // скрипт сменил подсказку, пока мышь над элементом
    const watch = new MutationObserver(() => {
      const t = cur && caption(cur);
      if (!t) return;
      text = t; strip(cur);
      if (shown()) show();
    });
    const release = () => {
      hide(); watch.disconnect();
      if (cur && !caption(cur)) cur.setAttribute('title', text);
      cur = null;
    };
    const claim = (el) => {
      cur = el; text = caption(el);
      strip(el);
      watch.observe(el, { attributes: true, attributeFilter: NAMES });
      timer = setTimeout(show, performance.now() - hidAt < AGAIN ? 0 : WAIT);
    };
    // то же самое уже написано на элементе и видно целиком
    const plain = (s) => s.replace(/\s+/g, ' ').trim();
    const same = (el) => plain(el.innerText || '') === plain(text) && ![el, ...el.querySelectorAll('*')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible');

    function show() {
      if (!cur || !cur.isConnected || !text.trim() || same(cur)) return hide();
      if (!box) { box = document.createElement('div'); box.popover = 'manual'; box.setAttribute('role', 'tooltip'); box.style.cssText = LOOK; }
      box.textContent = text;
      if (!shown()) { document.documentElement.appendChild(box); box.showPopover(); }      // верхний слой: видно и на весь экран, и поверх любых окон
      const at = place(cur.getBoundingClientRect(), cur.closest(WINDOW), box.getBoundingClientRect());
      if (!at) return hide();
      box.style.left = at[0] + 'px'; box.style.top = at[1] + 'px';
      // элемент убрали или спрятали под неподвижной мышью: события ухода не будет
      clearInterval(guard);
      guard = setInterval(() => { if (!cur || !cur.checkVisibility({ opacityProperty: true, visibilityProperty: true })) release(); }, 200);
    }
    // первое место, где подсказка помещается и не закрывает другие кнопки; такого нет: первое, где помещается
    function place(r, win, b) {
      const W = innerWidth, H = innerHeight, o = win ? win.getBoundingClientRect() : r;
      const keep = (v, max) => Math.max(GAP, Math.min(v, max - GAP)), x = keep(r.left + (r.width - b.width) / 2, W - b.width), y = keep(r.top + (r.height - b.height) / 2, H - b.height);
      const above = [x, o.top - GAP - b.height], below = [x, o.bottom + GAP], left = [o.left - GAP - b.width, y], right = [o.right + GAP, y];
      const fits = (win ? [left, right, above, below] : [above, below, right, left])
        .filter(([l, t]) => l >= GAP && t >= GAP && l + b.width <= W - GAP && t + b.height <= H - GAP);
      const free = ([l, t]) => [.05, .5, .95].every((i) => [.1, .9].every((j) => {
        const under = document.elementFromPoint(l + b.width * i, t + b.height * j), c = under && under.closest(CONTROL);
        return !c || c.contains(cur) || cur.contains(c);
      }));
      return fits.find(free) || fits[0];
    }

    root.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      let el = e.target;
      while (el && el !== cur && !(el.getAttribute && caption(el))) el = el.parentElement;
      if (el === cur) return;
      release();
      if (el && root.contains(el)) claim(el);
    });
    root.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !root.contains(e.relatedTarget)) release(); });
    // щелчок, клавиша, прокрутка: подсказка больше не нужна, пока мышь не уйдёт и не вернётся
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'scroll']) window.addEventListener(ev, hide, { capture: true, passive: true });
    window.addEventListener('blur', hide);
  };
