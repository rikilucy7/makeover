//! клавиши и клики
    // ---------- ввод ----------
    function bindInput(art) {
      const host = S.host;
      const inField = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      D.addEventListener('pointerdown', (e) => { S.armed = host.contains(e.target) || !!(D.fullscreenElement && D.fullscreenElement.contains(e.target)); }, true);
      host.addEventListener('mouseenter', () => { S.armed = true; });
      const vol = (d, quiet) => {
        const v = S.video;
        const nv = Math.min(1, Math.max(0, Math.round((v.muted ? 0 : v.volume) * 100 + d * 100) / 100));
        v.muted = nv === 0; v.volume = nv;
        if (!quiet) art.notice.show = 'Громкость: ' + Math.round(nv * 100) + '%';
      };
      D.addEventListener('keydown', (e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing || inField(e.target)) return;
        if (e.target.closest && e.target.closest('.up-sk')) return;   // в окне меток клавиши нажимают его кнопки
        if (!S.armed || !S.video || !S.media) return;
        const k = e.key, c = e.code;
        const stop = () => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
        S.gesture = performance.now();
        if (c === 'Space' || c === 'KeyK') { stop(); art.toggle(); }
        else if (k === 'ArrowLeft') { stop(); skipBy(art, e.shiftKey ? -30 : -5); }
        else if (k === 'ArrowRight') { stop(); skipBy(art, e.shiftKey ? 30 : 5); }
        else if (k === 'ArrowUp') { stop(); vol(0.05); }
        else if (k === 'ArrowDown') { stop(); vol(-0.05); }
        else if (c === 'KeyF') { stop(); art.fullscreen = !art.fullscreen; }
        else if (c === 'KeyM') { stop(); S.video.muted = !S.video.muted; art.notice.show = S.video.muted ? 'Звук выключен' : 'Звук включён'; }
        else if (k === '<' || (c === 'Comma' && !e.shiftKey)) { stop(); stepRate(-1); }
        else if (k === '>' || (c === 'Period' && !e.shiftKey)) { stop(); stepRate(1); }
        else if (k === 'Enter' && !e.repeat && !(e.target.closest && e.target.closest('button, a, [role="button"]')) && (asKey() || jbKey())) stop();
        else if (c === 'KeyN') { stop(); goNext(0, 0); }
        else if (c === 'KeyP') { stop(); goNext(1, 0); }
        else if (c === 'KeyA') { stop(); cycleAudio(); }
        else if (c === 'KeyC') { stop(); toggleSubtitle(); }
        else if (c === 'KeyG') { stop(); stepSubShift(-1); }
        else if (c === 'KeyH') { stop(); stepSubShift(1); }
        else if (c === 'KeyO' && store.get('origBtn', true) !== false) { stop(); if (!e.repeat) omPress(); }
        else if (k === 'Escape') { if (host.classList.contains('up-menu-open')) { stop(); closeMenus(); } else if (SK.box) { stop(); skClose(); } }
        else if (k === 'Home') { stop(); if (S.cover && S.cover.resumeAt > 0 && S.host.classList.contains('up-cv-on')) startOver(); else { jbFrom(); art.currentTime = 0; art.notice.show = 'В начало'; } }
        else if (/^Digit[0-9]$/.test(c) && S.video.duration) { stop(); jbFrom(); art.currentTime = S.video.duration * (+c.slice(5)) / 10; seekNote(blind() ? 'Перемотано' : c.slice(5) + '0%', art.currentTime); }
      }, true);
      bindWheel(host, vol);
      bindWake(host);
      lfTidy();
    }
