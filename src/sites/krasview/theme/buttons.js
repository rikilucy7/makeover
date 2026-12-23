//! кнопка темы и «наверх»
    // ======================================================================
    // Кнопка темы (в углу)
    // ======================================================================
    const ICONS = {
      auto: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 2v12" /><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg>',
      dark: '<svg viewBox="0 0 16 16"><path d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1z"/></svg>',
      light: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.8"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8H3M13 8h1.6M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M3.3 12.7l1.1-1.1M11.6 4.4l1.1-1.1"/></svg>',
    };

    function updateButton() {
      if (!btn) return;
      const next = NAMES[MODES[(MODES.indexOf(mode) + 1) % MODES.length]];
      btn.innerHTML = ICONS[mode];
      btn.title = 'Тема: ' + NAMES[mode] + ' (нажмите: ' + next + ')';
      btn.setAttribute('aria-label', btn.title);
    }

    // плеер: кнопки в углу не должны его перекрывать, пока курсор/кадр под ними, их прячем
    const PLAYER = '#html5-container, #video-flash-container, .mejs-container';
    function watchPlayerOverlap(box) {
      let raf = 0;
      const check = () => {
        raf = 0;
        const r = box.getBoundingClientRect();
        let covered = false;
        if (r.width > 0) {
          for (const p of document.querySelectorAll(PLAYER)) {
            const q = p.getBoundingClientRect();
            if (q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) { covered = true; break; }
          }
        }
        box.classList.toggle('kvt-covered', covered);
      };
      const sched = () => { if (!raf) raf = requestAnimationFrame(check); };
      window.addEventListener('scroll', sched, { passive: true });
      window.addEventListener('resize', sched);
      setTimeout(sched, 500);
      setTimeout(sched, 2000);   // плеер подгружается позже
    }

    function mount() {
      if (btn && btn.isConnected) return;
      const box = document.createElement('div');
      box.className = 'kvt-fixed';

      // «наверх»: появляется после прокрутки примерно на экран
      const top = document.createElement('a');
      top.href = '#';
      top.className = 'kvt-btn kvt-top';
      top.setAttribute('role', 'button');
      top.title = 'Наверх';
      top.setAttribute('aria-label', 'Наверх');
      top.innerHTML = '<svg viewBox="0 0 16 16"><path d="M3.5 10L8 5.5 12.5 10"/></svg>';
      top.addEventListener('click', (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      box.appendChild(top);
      const onScroll = () => box.classList.toggle('kvt-scrolled', window.scrollY > window.innerHeight);
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();

      // кнопка темы: пункт верхнего меню (#nav); нет меню на странице: круглая кнопка в углу
      const nav = document.getElementById('nav');
      btn = document.createElement('a');
      btn.href = '#';
      btn.setAttribute('role', 'button');
      btn.addEventListener('click', (e) => { e.preventDefault(); cycle(); });
      if (nav) {
        const li = document.createElement('li');
        li.className = 'kvt-nav';
        btn.className = 'kvt-nav-btn';
        li.appendChild(btn);
        nav.appendChild(li);
      } else {
        btn.className = 'kvt-btn';
        box.appendChild(btn);
      }
      (document.body || html).appendChild(box);
      watchPlayerOverlap(box);
      updateButton();
    }
