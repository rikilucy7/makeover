//! пауза, когда уходят в другое окно, и продолжение по возвращении
    // ---------- «Пауза, когда уходите в другое окно» (GM-ключ `awayPause`, по умолчанию выключено) ----------
    // Уход: вкладка скрыта (сразу, таймеры в скрытой вкладке замедлены) или окно без фокуса дольше AW_WAIT (hasFocus() верхнего
    // документа: фокус во фрейме той же страницы уходом не считается). Продолжаем только свою паузу (ours). Всё, что человек сделал сам,
    // пока его не было (кнопка наушников, медиаклавиша, «картинка в картинке»), отменяет и продолжение, и повторную паузу.
    // Выключено: ни слушателей, ни таймеров, ни подмены video.pause.
    const AW_WAIT = 300, AW_POLL = 500, AW_FS = 1000, AW_EAT = 600, AW_DIALOG = 500, AW_SEEN = 500;
    // away: человека нет; ours: паузу поставили мы; hold: смотрел, когда ушёл (что заиграет само, тоже ставим на паузу);
    // eat: идёт жест возврата, его пауза не считается; backAt: когда мы продолжили фильм
    // lost: фокуса сейчас нет; dialogAt: щелчок по выбору файла или цвета; dialog: эту потерю фокуса вызвало их окно
    // hid: пока человека не было, вкладку скрывали; blind: вернулись по видимости в полном экране, а фокуса ещё нет
    const AW = { ac: null, t: 0, vt: 0, poll: 0, away: false, ours: false, hold: false, eat: false, ate: false, backAt: -1e9, fsAt: -1e9, lost: false, dialogAt: -1e9, dialog: false, hid: false, blind: false, doc: null, frame: null, btn: null };

    const awHidden = () => D.visibilityState === 'hidden';
    const awFocused = () => { try { return AW.doc.hasFocus(); } catch (e) { return true; } };
    // «картинка в картинке» и трансляция на другое устройство: фильм смотрят не здесь, не трогаем
    function awElsewhere(v) {
      return D.pictureInPictureElement === v || !!v.webkitCurrentPlaybackTargetIsWireless || !!(v.remote && v.remote.state && v.remote.state !== 'disconnected');
    }
    // человек сам нажал паузу или воспроизведение: больше ничего за него не решаем
    function awUser() { AW.ours = false; AW.hold = false; }

    function awPause(v) { AW.ours = true; try { v.pause(); } catch (e) { /* ignore */ } }

    function awLeave() {
      if (AW.away) return;
      AW.away = true; AW.ours = false; AW.hold = false; AW.hid = false; AW.eat = false; AW.backAt = -1e9;
      const v = S.video, m = S.media;
      if (!v || !m || S.destroyed || S.parked || S.pending || awElsewhere(v)) return;
      // человек только что нажал паузу (наушники, клавиша), а она ещё ждёт своих 250 мс: ставим её сразу, но это его пауза, не наша
      if (MS.want === 'pause') { try { v.pause(); } catch (e) { /* ignore */ } return; }
      if (S.started && !v.paused && !v.ended) { AW.hold = true; awPause(v); return; }
      // ещё грузится (серия, запуск, прогрев, после которого ждёт «Играть») или вот-вот включится следующая серия: поставим на паузу,
      // когда пойдёт
      if ((!S.started && (S.warm || S.wantPlay || !v.paused)) || (v.ended && m.hasNext && m.forward)) AW.hold = true;
    }

    function awBack() {
      clearTimeout(AW.t); AW.t = 0;
      if (!AW.away) return;
      const resume = AW.ours;
      AW.away = false; AW.ours = false; AW.hold = false;
      const v = S.video;
      if (!resume || !v || !S.media || S.destroyed || !v.paused || v.ended || awElsewhere(v)) return;
      AW.backAt = performance.now();
      // запрет автозапуска: остаётся пауза, без ошибок
      try { const p = v.play(); if (p && p.catch) p.catch((e) => log('продолжить не дали', e && e.name)); } catch (e) { log('продолжить не дали', e && e.name); }
    }

    // macOS, полный экран: после жеста «назад» на рабочий стол вкладка снова видна, а фокус может не прийти. Уходили через скрытие
    // вкладки и фильм во весь экран: возвратом считается видимость, продержавшаяся AW_SEEN
    const awSeen = () => AW.away && AW.hid && !awHidden() && !!D.fullscreenElement;
    function awSeenDone() {
      AW.vt = 0;
      if (!awSeen()) return;
      AW.blind = true;   // пока фокус не появится или вкладку не скроют, его отсутствие уходом не считается
      awBack();
    }

    function awCheck() {
      if (awHidden()) {
        clearTimeout(AW.t); clearTimeout(AW.vt); AW.t = 0; AW.vt = 0; AW.blind = false;
        awLeave(); AW.hid = true; return;
      }
      if (awFocused()) {
        const a = AW.doc.activeElement;
        AW.frame = a && a.tagName === 'IFRAME' ? a : null;   // фокус во вложенном фрейме: запоминаем, в каком
        AW.lost = false; AW.dialog = false; AW.blind = false;
        awBack(); return;
      }
      // окно выбора файла или цвета забирает фокус сразу после щелчка; позже это уже уход, даже если окно тогда закрыли клавишей Esc
      if (!AW.lost) { AW.lost = true; AW.dialog = performance.now() - AW.dialogAt < AW_DIALOG; }
      if (awSeen()) { if (!AW.vt) AW.vt = setTimeout(awSeenDone, AW_SEEN); return; }
      if (!AW.away && !AW.t && !AW.blind) AW.t = setTimeout(awSettle, AW_WAIT);
    }
    // прошла выдержка: мелькание фокуса, переход в полный экран и системное окно выбора файла или цвета уходом не считаются
    function awSettle() {
      AW.t = 0;
      if (awHidden()) { awLeave(); return; }
      if (awFocused() || AW.dialog) return;
      // фрейм с фокусом убрали со страницы (реклама): Chrome отвечает «фокуса нет», хотя человек никуда не уходил
      if (AW.frame && !AW.frame.isConnected) return;
      if (performance.now() - AW.fsAt < AW_FS) { AW.t = setTimeout(awSettle, AW_WAIT); return; }
      awLeave();
    }

    // Клик или пробел, которым вернулись: фильм уже продолжается (или продолжится прямо сейчас), и тот же жест не должен снова
    // поставить паузу. Глушится только video.pause на время жеста: двойной клик, перемотка и кнопки работают как обычно.
    function awGesture(mine) {
      if (AW.away && !awHidden()) awBack();   // жест пришёл раньше события focus
      if (!mine || performance.now() - AW.backAt > AW_EAT) return;
      AW.backAt = -1e9; AW.eat = true; AW.ate = false;
    }
    function awGestureEnd() {
      if (!AW.eat) return;
      setTimeout(() => {   // после click: он приходит следом за pointerup и keyup в той же задаче
        AW.eat = false;
        if (AW.ate && S.art && !S.destroyed) S.art.notice.show = '';   // Artplayer уже написал «Пауза»
      }, 0);
    }

    function awBind() {
      if (AW.ac || !S.video) return;
      const ac = AW.ac = new W.AbortController(), v = S.video;
      const on = (t, type, f, capture) => t.addEventListener(type, f, { capture: !!capture, signal: ac.signal });
      // Krasview: фильм во фрейме поверх каталога (тот же домен): фокус и его потерю видит верхнее окно
      let top = W;
      try { if (W.top !== W.self && W.top.document) top = W.top; } catch (e) { /* чужой домен: судим по своему документу */ }
      AW.doc = top === W ? D : top.document;
      on(D, 'visibilitychange', awCheck);
      for (const w of top === W ? [W] : [W, top]) {
        on(w, 'blur', awCheck);
        on(w, 'focus', awCheck);
      }
      if (top !== W) on(W, 'pagehide', awUnbind);   // фрейм закрыли: в верхнем окне ничего не оставляем
      on(D, 'fullscreenchange', () => { AW.fsAt = performance.now(); });
      on(W, 'click', (e) => { const t = e.target; if (t && t.tagName === 'INPUT' && (t.type === 'file' || t.type === 'color')) AW.dialogAt = performance.now(); }, true);
      const closed = () => { AW.dialog = false; AW.dialogAt = -1e9; };   // выбрали, отменили или уже щёлкают по странице
      for (const type of ['change', 'cancel']) on(D, type, closed, true);
      on(W, 'pointerdown', (e) => { closed(); if (!e.button) awGesture(S.host.contains(e.target)); }, true);
      on(W, 'keydown', (e) => { if ((e.code === 'Space' || e.code === 'KeyK') && !e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey) awGesture(true); }, true);
      for (const type of ['pointerup', 'pointercancel', 'keyup']) on(W, type, awGestureEnd, true);
      // смотрел и ушёл, а видео пошло само (догрузилась серия, движок поднял поток): снова пауза
      on(v, 'playing', () => { if (AW.away && AW.hold && !awElsewhere(v)) awPause(v); });
      // без своего перехвата медиаклавиш (настройка mediaKeys) Chrome включает видео сам: это тоже человек
      on(v, 'play', () => { if (AW.away && S.started && !MS.on) awUser(); });
      on(v, 'enterpictureinpicture', awUser);
      const pause = v.pause;
      v.pause = function () { if (AW.eat) { AW.ate = true; return undefined; } return pause.apply(this, arguments); };
      AW.doneVideo = () => { delete v.pause; };
      // фокус мог уйти из вложенного фрейма (там событий нет): поэтому ещё и проверяем по часам
      AW.poll = setInterval(awCheck, AW_POLL);
      // включили на ходу: где человек сейчас, только запоминаем, паузу ставит следующий уход
      AW.away = awHidden() || !awFocused(); AW.hid = awHidden(); AW.ours = false; AW.hold = false;
      AW.lost = false; AW.dialog = false; AW.dialogAt = -1e9; AW.blind = false;
    }

    function awUnbind() {
      if (!AW.ac) return;
      AW.ac.abort(); AW.ac = null;
      clearTimeout(AW.t); clearTimeout(AW.vt); clearInterval(AW.poll); AW.t = 0; AW.vt = 0; AW.poll = 0;
      AW.doneVideo();
      AW.away = false; AW.ours = false; AW.hold = false; AW.eat = false;
    }

    // запуск плеера. Поднялся, когда человека уже нет (?play, следующая серия с перезагрузкой): что заиграет само, ставим на паузу.
    // Включение настройки на ходу так не делает: там фильм могли смотреть в соседнем окне
    function bindAway() { if (store.get('awayPause', false) === true) { awBind(); AW.hold = AW.away; } }

    function setAwayPause(on) {
      store.set('awayPause', !!on);
      if (on && !S.destroyed) awBind(); else awUnbind();
      awPaint();
    }
    // строка с выключателем в «Улучшениях»
    function awPaint() { if (AW.btn) AW.btn.classList.toggle('is-on', store.get('awayPause', false) === true); }
    function buildAwayRow() {
      AW.btn = el('div', { class: 'up-btn', 'aria-label': 'Пауза при уходе', title: 'Ушли в другое окно: фильм встаёт на паузу. Вернулись: продолжается сам' }, rkIcon('away'));
      awPaint();
      moreAdd({ name: 'away', index: 30, html: AW.btn, plain: true, toggle: () => setAwayPause(store.get('awayPause', false) !== true) });
    }
