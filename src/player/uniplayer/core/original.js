//! «Как было в оригинале»: отмотка назад, оригинальная озвучка и два ряда субтитров, потом всё возвращается
    // ---------- «Как было в оригинале» (кнопка и клавиша O; GM-ключи origBtn, origSec, origBack) ----------
    // Режим временный: выбор озвучки и субтитров НЕ записывается (setAudio с temp, субтитры рисуем сами, Artplayer только прячем).
    // Переключение: пауза, отмотка, дорожка, ждём буфер, пуск: два звука сразу не играют. Пока режим выключен, здесь нет ни
    // слушателей на кадр, ни таймеров, ни запросов. Любая загрузка видео (серия, повтор, обновление ссылки) и уход со страницы
    // снимают режим (omDrop). Ручной выбор озвучки или субтитров тоже: выбранное остаётся, остальное возвращается.
    const OM_WAIT = 10000, OM_TICK = 80, OM_BACK = 15, OM_AHEAD = 1.5;
    // on: режим включён; T: место нажатия (самое дальнее); from..endAt: окно режима; snap: что вернуть; phase: in | play | back
    // hold: пока переключаемся, фильм стоит по нашей вине, а паузу и пуск человека принимаем как намерение (play)
    // userSubs: в режиме человек сам выбрал субтитры, наши ряды убраны
    const OM = { on: false, phase: '', seq: 0, T: 0, from: 0, endAt: 0, stay: false, snap: null, plan: null, media: null, own: false, seekTo: -1,
      t: 0, poll: 0, ac: null, hold: null, play: false, userSubs: false, switched: true, changedAt: -1e9, audioSeq: 0, box: null, tag: null,
      rows: [null, null], cues: [null, null], shown: ['', ''], load: 0 };

    const OM_NAMES = { ru: 'русский', en: 'английский', fr: 'французский', de: 'немецкий', es: 'испанский', it: 'итальянский', ja: 'японский',
      ko: 'корейский', zh: 'китайский', uk: 'украинский', da: 'датский', sv: 'шведский', no: 'норвежский', pl: 'польский', tr: 'турецкий',
      hi: 'хинди', pt: 'португальский', cs: 'чешский', fi: 'финский', nl: 'нидерландский', fa: 'персидский', th: 'тайский', hu: 'венгерский',
      ro: 'румынский', el: 'греческий', he: 'иврит', is: 'исландский', sr: 'сербский', hr: 'хорватский', sk: 'словацкий', sl: 'словенский',
      bg: 'болгарский', et: 'эстонский', lv: 'латышский', lt: 'литовский', kk: 'казахский', ka: 'грузинский', hy: 'армянский',
      be: 'белорусский', ar: 'арабский', vi: 'вьетнамский', id: 'индонезийский', ta: 'тамильский', te: 'телугу' };
    const OM_CODES = { rus: 'ru', eng: 'en', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', spa: 'es', ita: 'it', jpn: 'ja', kor: 'ko', chi: 'zh', zho: 'zh',
      ukr: 'uk', dan: 'da', swe: 'sv', nor: 'no', nob: 'no', pol: 'pl', tur: 'tr', hin: 'hi', por: 'pt', cze: 'cs', ces: 'cs', fin: 'fi', dut: 'nl', nld: 'nl',
      per: 'fa', fas: 'fa', tha: 'th', hun: 'hu', rum: 'ro', ron: 'ro', gre: 'el', ell: 'el', heb: 'he', ice: 'is', isl: 'is', srp: 'sr', hrv: 'hr',
      slo: 'sk', slk: 'sk', slv: 'sl', bul: 'bg', est: 'et', lav: 'lv', lit: 'lt', kaz: 'kk', geo: 'ka', kat: 'ka', arm: 'hy', hye: 'hy', bel: 'be',
      ara: 'ar', vie: 'vi', ind: 'id', tam: 'ta', tel: 'te' };
    const OM_WORDS = [['en', /english|англ/i], ['ru', /russian|русск/i], ['uk', /ukrain|украин/i], ['ko', /korean|корей/i], ['fr', /french|франц/i],
      ['de', /german|немец/i], ['es', /spanish|испан/i], ['it', /italian|итальян/i], ['ja', /japan|япон/i], ['zh', /chinese|китай/i],
      ['hu', /hungarian|венгер/i], ['da', /danish|датск/i], ['sv', /swedish|шведск/i], ['no', /norwegian|норвежск/i], ['pl', /polish|польск/i],
      ['tr', /turkish|турец/i], ['hi', /hindi|хинди/i], ['pt', /portuguese|португал/i], ['cs', /czech|чешск/i],
      // русские переводы часто подписаны только видом: «Дубляж», «Многоголосый. LostFilm»
      ['ru', /дубл|голосый|голосный|закадр|перевод/i]];
    const OM_COUNTRY = [['ru', /росси|ссср/i], ['en', /сша|великобритани|австрали|канада|ирланди|новая зеландия|юар/i], ['fr', /франци/i], ['de', /германи|фрг|австрия/i],
      ['es', /испани|мексик|аргентин|чили|колумби/i], ['it', /итали/i], ['ja', /япони/i], ['ko', /корея/i], ['zh', /китай|гонконг|тайвань/i], ['da', /дани[яи]/i],
      ['sv', /швеци/i], ['no', /норвеги/i], ['pl', /польша/i], ['tr', /турци/i], ['hi', /инди[яи]/i], ['pt', /бразили|португали/i], ['uk', /украин/i], ['cs', /чехи/i],
      ['fi', /финлянди/i], ['nl', /нидерланд/i], ['fa', /иран/i], ['th', /таиланд/i], ['hu', /венгри/i], ['ro', /румыни/i], ['el', /греци/i], ['he', /израил/i],
      ['is', /исланди/i], ['sr', /серби/i], ['hr', /хорвати/i], ['sk', /словаки/i], ['sl', /словени/i], ['bg', /болгари/i], ['et', /эстони/i], ['lv', /латви/i],
      ['lt', /литва/i], ['kk', /казахстан/i], ['ka', /грузи/i], ['hy', /армени/i], ['vi', /вьетнам/i], ['id', /индонези/i]];
    const OM_COMMENT = /comment|коммент|тифло|audio.?descr|descriptive|слабовидящ/i;
    const omName = (l) => OM_NAMES[l] || String(l || '').toUpperCase();

    // язык дорожки или субтитров: код в скобках из названия, потом атрибут потока, потом слова; незнакомый код потока отдаём как есть
    function omLang(x) {
      const label = String((x && x.label) || '');
      const raw = String((x && x.lang) || '').toLowerCase().split(/[-_]/)[0];
      const known = (s) => { const c = String(s || '').toLowerCase(); return OM_CODES[c] || (OM_NAMES[c] ? c : null); };
      const m = /[([]\s*([a-z]{2,3})\s*[)\]]/i.exec(label) || /(?:^|[^a-zа-яё])(rus|eng|ukr|fre|fra|ger|deu|spa|ita|jpn|kor|chi|zho)(?![a-zа-яё])/i.exec(label);
      if (m && known(m[1])) return known(m[1]);
      if (known(raw)) return known(raw);
      const w = OM_WORDS.find((e) => e[1].test(label));
      if (w) return w[0];
      return /^[a-z]{2,3}$/.test(raw) && !/^(und|mul|mis|zxx)$/.test(raw) ? raw : null;
    }
    const omForced = (s) => !!s.forced || /forced|форс|надпис|signs/i.test(s.label || '');

    // страны фильма со страницы: подпись «Страна» и то, что рядом, плюс плашки над плеером. '??' = страна есть, языка её мы не знаем.
    // Читаем только по нажатию и при смене фильма
    function omCountries() {
      const block = [], tags = [], out = [];
      const split = (s, into) => { for (const p of String(s || '').slice(0, 300).split(/[,;/·|\n]+/)) { const t = p.trim(); if (t.length > 1 && t.length < 40) into.push(t); } };
      try {
        for (const n of D.querySelectorAll('dt, th, td, span, div, b, strong')) {
          if (n.childElementCount || !/^\s*стран[аы]\s*:?\s*$/i.test(n.textContent || '')) continue;
          let v = n.nextElementSibling || (n.parentElement && n.parentElement.nextElementSibling);
          if (!v) continue;
          // страны ссылками берём по одной: их общий текст слипается («ФранцияСША»)
          if (v.tagName === 'A') { for (; v && v.tagName === 'A'; v = v.nextElementSibling) split(v.textContent, block); }
          else { const links = v.querySelectorAll('a'); if (links.length) for (const a of links) split(a.textContent, block); else split(v.textContent, block); }
        }
        const h = S.media && S.media.head;
        if (h && h.tags) for (const t of h.tags) split(t.text, tags);
      } catch (e) { /* без стран: судим по дорожкам */ }
      const add = (text, unknown) => { const c = OM_COUNTRY.find((x) => x[1].test(text)); const k = c ? c[0] : unknown; if (k && !out.includes(k)) out.push(k); };
      for (const t of block) add(t, '??');
      for (const t of tags) add(t, null);
      return out;
    }

    // оригинальная дорожка: {item, lang} или {item: null, why}. Сомнительно: честно говорим, а не угадываем
    function omPickAudio(items, countries) {
      const list = items.filter((a) => !OM_COMMENT.test(a.label || '')).map((a) => ({ item: a, lang: omLang(a), orig: /ориг|original/i.test(a.label || '') }));
      const none = (why, lang) => ({ item: null, lang: lang || null, why });
      const want = countries.filter((c) => c !== 'ru');
      const marked = list.find((x) => x.orig);
      if (marked) {
        const lang = marked.lang || want.find((c) => c !== '??') || null;
        return lang === 'ru' ? none('Фильм русский', 'ru') : { item: marked.item, lang };
      }
      if (countries.includes('ru')) {
        if (!want.length) return none('Фильм русский', 'ru');
        if (countries[0] === 'ru') return none('Похоже, фильм русский', 'ru');
        return none('Россия и другая страна: язык оригинала не понять');
      }
      const foreign = list.filter((x) => x.lang && x.lang !== 'ru');
      for (const c of want) { const x = foreign.find((f) => f.lang === c); if (x) return x; }
      // страна известна и не англоязычная, а дорожки на её языке нет: английская тут тоже перевод
      if (want.length && !want.includes('en')) return none('Озвучки на языке оригинала нет', want[0] === '??' ? null : want[0]);
      const en = foreign.find((f) => f.lang === 'en');
      if (want.includes('en')) return en || none('Оригинальной дорожки нет');
      // страны не знаем: берём, только если иностранный язык один (украинский не в счёт)
      const langs = new Set(foreign.filter((f) => f.lang !== 'uk').map((f) => f.lang));
      if (langs.size > 1) return none('Не понять, какая озвучка оригинальная');
      return foreign.find((f) => f.lang !== 'uk') || none('Оригинальной дорожки нет');
    }

    // что включать: озвучка, верхний ряд (язык оригинала или английский), нижний (русский), надпись о недостающем
    function omPlan() {
      const items = audioItems(), a = omPickAudio(items, omCountries());
      const subs = (S.media && S.media.subtitles) || [];
      const byLang = (l) => { const m = subs.filter((s) => omLang(s) === l); return m.find((s) => !omForced(s)) || m[0] || null; };
      let top = null;
      if (a.lang && a.lang !== 'ru') top = byLang(a.lang);
      if (!top && a.lang !== 'ru') top = byLang('en');
      if (top && omForced(top) && a.lang !== 'en') { const en = byLang('en'); if (en && !omForced(en)) top = en; }
      const ru = byLang('ru');
      const lack = [];
      if (a.why) lack.push(a.why);
      if (a.lang !== 'ru') {
        if (!top) lack.push(a.item ? 'субтитров оригинала нет' : 'иностранных субтитров нет');
        else if (a.lang && omLang(top) !== a.lang) lack.push('субтитры на языке: ' + omName(omLang(top)));
      }
      if (!ru) lack.push('русских субтитров нет');
      else if (omForced(ru)) lack.push('русские только форсированные');
      const audio = a.item ? a.item.id : null;
      return { audio, lang: a.lang, top, ru, note: lack.join(' · '), ok: !!(audio != null || top || ru) };
    }

    // ----- кнопка -----
    const omEnabled = () => store.get('origBtn', true) !== false;
    const OM_SECS = [10, 20, 30, 60];
    const omSec = () => { const n = +store.get('origSec', 10); return [5, 15, ...OM_SECS].includes(n) ? n : 10; };
    // показывать ли субтитры Artplayer (subtitles.js): в режиме на экране наши два ряда
    const omSubsShown = () => !OM.on || OM.phase === 'back' || OM.userSubs;
    // панель на кадре справа: крупная кнопка (сколько секунд, задано в настройках) и под ней другие отмотки. Видна, пока двигается
    // мышь. Нечего включать или режим уже идёт (там своя метка с «Ещё») — её нет. Клавиша O работает всегда
    // ----- вид субтитров и речь (меню кнопки внизу; GM-ключи origTop, origRu, origSubs, origVoiceOn, origVoice) -----
    const omNum = (key, def, lo, hi) => { const n = +store.get(key, def); return n >= lo && n <= hi ? n : def; };
    const omSize = () => omNum('origSubs', 100, 70, 250), omLoud = () => omNum('origVoice', 50, 5, 100);
    const omTop = () => store.get('origTop', true) !== false, omRu = () => store.get('origRu', true) !== false, omLouder = () => store.get('origVoiceOn', false) === true;
    let omAsked = 0;
    // речь поднимает доп «Звук», и только пока идёт оригинал
    function omVoice() {
      const voice = OM.on && OM.phase !== 'back' && omLouder() ? omLoud() : 0;
      if (voice !== omAsked) { omAsked = voice; api.emit('original', { voice }); }
    }
    function setOrigLook() {
      S.host.style.setProperty('--up-om-k', omSize() / 100);
      S.host.classList.toggle('up-om-notop', !omTop());
      S.host.classList.toggle('up-om-noru', !omRu());
      omVoice();
    }
    function omSettings(menu) {
      const check = (name, key, on, after) => {
        const row = el('label', { class: 'up-om-set' }), c = el('input', { type: 'checkbox' });
        c.checked = on;
        c.addEventListener('change', () => { store.set(key, c.checked); setOrigLook(); if (after) after(c.checked); });
        row.append(el('span', null, name), c);
        return row;
      };
      const slider = (name, key, value, min, max, step, text) => {
        const row = el('label', { class: 'up-om-set' }), out = el('b', null, text(value));
        const r = el('input', { type: 'range', min, max, step });
        r.value = value;
        r.addEventListener('input', () => { store.set(key, +r.value); out.textContent = text(+r.value); setOrigLook(); });
        row.append(el('span', null, name), out, r);
        return row;
      };
      const loud = slider('Сила', 'origVoice', omLoud(), 5, 100, 5, (n) => n + '%');
      const able = (on) => { loud.classList.toggle('up-off', !on); loud.querySelector('input').disabled = !on; };
      const louder = check('Речь громче', 'origVoiceOn', omLouder(), able);
      able(omLouder());
      if (!W.__kaSnd) {
        able(false);
        louder.classList.add('up-off');
        louder.querySelector('input').disabled = true;
        loud.append(el('small', null, 'Нужен скрипт «Звук»: поставьте или включите его в Панели'));
      }
      const go = el('button', { type: 'button' }, `Отмотать на ${omSec()} с и включить`);
      go.addEventListener('click', () => { closeMenus(); omPress(); });
      menu.append(check('Субтитры оригинала', 'origTop', omTop()), check('Перевод под ними', 'origRu', omRu()), slider('Размер субтитров', 'origSubs', omSize(), 70, 250, 10, (n) => n + '%'), louder, loud, go);
      omSample();
    }
    // пока меню открыто, на кадре образец: размер видно сразу. Идут настоящие субтитры — образец не нужен
    function omSample() {
      if (OM.on) return;
      const box = el('div', { class: 'up-om-subs up-om-sample' });
      box.append(el('div', { class: 'up-om-orig' }, '<span>This is how it looks</span>'), el('div', { class: 'up-om-ru' }, '<span>Так это будет выглядеть</span>'));
      S.art.template.$player.appendChild(box);   // во всю ширину кадра: размер букв считается от неё
      const done = setInterval(() => { if (!S.host.classList.contains('up-menu-open') || !box.isConnected) { clearInterval(done); box.remove(); } }, 150);
    }

    function omRefresh() {
      const box = S.origEl, b = S.menus.orig;
      if (!box) return;
      if (b) { b.parentElement.style.display = omEnabled() ? '' : 'none'; b.classList.toggle('on', OM.on); }
      box.hidden = !omEnabled() || !S.media || !S.started || OM.on || !omPlan().ok;
      const main = omSec();
      if (+box.dataset.sec === main) return;
      box.dataset.sec = main;
      const mk = (sec, cls, html) => {
        const b = el('button', { class: cls, type: 'button', title: `Назад на ${sec} с, с оригинальной озвучкой и субтитрами` + (sec === main ? ' (O)' : '') }, html);
        b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); closeMenus(); omPress(sec); });
        return b;
      };
      const body = el('div', { class: 'up-orig-in' }), row = el('div', { class: 'up-orig-row' });
      row.append(...OM_SECS.filter((n) => n !== main).slice(0, 3).map((n) => mk(n, 'up-orig-b', n < 60 ? `−${n} с` : `−${n / 60} мин`)));
      body.append(mk(main, 'up-orig-b up-orig-main', `${ICON.orig}<span>Как в оригинале<b>−${main} с</b></span>`), row);
      box.replaceChildren(body);
    }
    function buildOriginal(art) {
      const box = S.origEl = el('div', { class: 'up-orig' });
      overVideo(box);
      box.addEventListener('click', (e) => e.stopPropagation());   // промах между кнопками не ставит паузу
      art.template.$player.appendChild(box);
      makeMenu(art, { name: 'orig', index: 4, html: ICON.orig, tooltip: 'Как в оригинале: субтитры и громкость речи', header: 'Как в оригинале', body: omSettings });
      setOrigLook();
      omRefresh();
    }
    function setOrigBtn() { if (!omEnabled() && OM.on) omBack(); omRefresh(); }

    // ----- нажатие -----
    // sec: на сколько; клавиша O — сколько в настройках, «Ещё» — столько же, сколько в этот раз
    function omPress(sec = omSec()) {
      const v = S.video, art = S.art;
      if (!omEnabled() || !art || !v) return;
      if (!S.media || !S.started || S.pending) { art.notice.show = 'Сначала запустите фильм'; return; }
      const again = OM.on;
      OM.sec = sec;
      if (!again) {
        const plan = omPlan();
        if (!plan.ok) { art.notice.show = 'Нет ни оригинальной дорожки, ни субтитров'; return; }
        const T = here();
        Object.assign(OM, { on: true, plan, media: S.media, T, from: T, endAt: 0, stay: false, userSubs: false, switched: true, heard: S.currentAudio,
          snap: { audio: S.currentAudio, audioId: S.media.audioId, sub: !!S.subId } });
        omBind();
      } else if (OM.phase !== 'in' && !OM.stay) OM.T = Math.max(OM.T, v.currentTime);
      const back = OM.phase === 'back';   // нажали, пока возвращалась прежняя озвучка: ряды уже убраны, ставим заново
      if (back) OM.stay = false;
      const own = OM.userSubs;            // нажали после своего выбора субтитров: он остаётся тем, что вернуть, ряды ставим заново
      if (own) { OM.snap.sub = !!S.subId; OM.userSubs = false; }
      const base = again && OM.phase === 'in' ? OM.from : v.currentTime;
      const to = Math.max(0, base - sec);
      OM.from = Math.min(OM.from, to);
      OM.endAt = omCap(Math.max(OM.endAt, OM.T + 1.5));
      art.subtitle.show = false;
      omSwitch('in', OM.plan.audio, to, true);
      omTag();
      if (!again || back || own) { omCues(); omRefresh(); } else omMore();
      secNote(-sec, to);
    }
    // возврат не позже конца фильма: иначе у последних секунд он не наступает никогда
    const omCap = (t) => (S.video.duration > 0 ? Math.min(t, S.video.duration - 0.3) : t);

    // пока фильм стоит из-за переключения, видео <video> на паузе, и «пауза/пуск» от человека (пробел, щелчок, кнопка, код
    // страницы) нельзя отличить по video.paused: принимаем их как намерение, а пускаем сами, когда всё готово
    function omHold() {
      if (OM.hold) return;
      const v = S.video, h = {};
      const hadPause = Object.prototype.hasOwnProperty.call(v, 'pause'), hadPlay = Object.prototype.hasOwnProperty.call(v, 'play');
      const pause = v.pause, play = v.play;
      h.pause = function () { if (OM.hold === h && !AW.eat) OM.play = false; return pause.apply(this, arguments); };
      h.play = function () {
        if (OM.hold !== h) return play.apply(this, arguments);
        OM.play = AW.eat ? true : !OM.play;   // щелчок или пробел, которым вернулись в окно, это «смотрю», а не пауза
        const on = OM.play;
        setTimeout(() => { if (OM.hold === h && S.art) S.art.notice.show = on ? 'Пущу, как только переключится' : 'Пауза'; }, 0);
        return W.Promise.resolve();
      };
      h.off = () => {
        if (v.pause === h.pause) { if (hadPause) v.pause = pause; else delete v.pause; }
        if (v.play === h.play) { if (hadPlay) v.play = play; else delete v.play; }
      };
      v.pause = h.pause; v.play = h.play;
      OM.hold = h;
    }
    function omUnhold() { const h = OM.hold; OM.hold = null; if (h) h.off(); }

    // пауза -> отмотка -> дорожка -> буфер -> пуск. to = null: не мотать. byUser: дорожку сразу после нас поставит сам человек
    function omSwitch(phase, audio, to, play, byUser) {
      const v = S.video, seq = ++OM.seq;
      clearInterval(OM.t); OM.t = 0;
      OM.phase = phase;
      omVoice();
      const change = byUser || (audio != null && audio !== S.currentAudio);
      // всё уже на месте (только перемотка): не останавливаем
      const stop = change || to != null || !!OM.hold;
      if (stop && !v.paused) { try { v.pause(); } catch (e) { /* ignore */ } }
      OM.play = play;
      if (to != null) { OM.seekTo = to; v.currentTime = to; }
      if (stop) omHold();
      // OM.switched держится между нажатиями: повторное нажатие не должно пустить звук, пока первая смена дорожки не закончилась
      if (change) {
        const eng = S.engine, hls = eng && eng.name === 'hls' && eng.raw(), E = lib.hls && lib.hls.Events;
        OM.changedAt = performance.now();
        // ту же дорожку, что уже выбрана, движок заново не переключает: ждём прежнее событие
        if (audio !== S.currentAudio) {
          const n = ++OM.audioSeq;
          // вернулись к дорожке, не дождавшись прошлой смены: события может не быть, хватит буфера
          OM.switched = !(hls && E) || audio === OM.heard;
          if (hls && E) hls.once(E.AUDIO_TRACK_SWITCHED, () => { if (n === OM.audioSeq) { OM.switched = true; OM.heard = audio; } });
        }
        if (!byUser) {
          OM.own = true;
          try { setAudio(audio, true); } finally { OM.own = false; }
        }
      }
      const t0 = performance.now();
      const check = () => {
        if (seq !== OM.seq) return;
        const waited = performance.now() - t0;
        if (!v.paused && stop && S.started) { finish(false); return; }   // фильм пошёл мимо нас (системная кнопка)
        const t = v.currentTime, end = v.duration || 1e9, need = Math.min(OM_AHEAD, Math.max(0, end - t - 0.3));
        let ahead = 0;
        for (let i = 0; i < v.buffered.length; i++) if (t >= v.buffered.start(i) - 0.3 && t <= v.buffered.end(i)) ahead = v.buffered.end(i) - t;
        // в самом конце буфера впереди не будет
        const full = end - t < 0.6 || (!v.seeking && v.readyState >= 3 && ahead >= need);
        // события смены дорожки может не быть (дорожка уже в буфере): через 6 с хватает и буфера
        const ready = (OM.switched || waited > 6000) && performance.now() - OM.changedAt > 250 && full;
        if (ready) { finish(true); return; }
        if (waited <= OM_WAIT) return;
        // срок вышел, а оригинала в буфере нет: пустить значит сыграть секунду без звука и встать. Возвращаем как было.
        // На обратном пути (дубляж тоже не грузится) пускаем: дальше плеер ждёт сеть как обычно
        if (phase === 'in' && !full && S.currentAudio !== OM.snap.audio) { omBack(); S.art.notice.show = 'Оригинал не загрузился'; return; }
        finish(true);
      };
      function finish(mine) {
        clearInterval(OM.t); OM.t = 0;
        omUnhold();
        OM.switchMs = Math.round(performance.now() - t0);
        log('оригинал: переключение', phase, OM.switchMs + ' мс');
        S.host.classList.remove('up-om-wait');
        if (mine && OM.play && v.paused && !v.ended) {
          // пока ждали, человек ушёл в другое окно: не пускаем, пустит возврат
          if (AW.ac && AW.away) AW.ours = true;
          else if (MS.want !== 'pause') { const p = v.play(); if (p && p.catch) p.catch((e) => log('оригинал: пуск не дали', e && e.name)); }
        }
        if (phase === 'back') omClear(); else { OM.phase = 'play'; omDraw(); }
      }
      if (!stop) { finish(false); return; }
      S.host.classList.add('up-om-wait');
      OM.t = setInterval(check, OM_TICK);
    }

    // вернуть как было. Место не трогаем
    function omBack() {
      if (!OM.on || OM.phase === 'back') return;
      const v = S.video, snap = OM.snap;
      const play = OM.phase === 'in' ? OM.play : !v.paused;
      omHide();
      if (OM.media) OM.media.audioId = snap.audioId;
      if (!OM.userSubs) S.art.subtitle.show = snap.sub;
      omSwitch('back', snap.audio, null, play);
    }

    function omHideSubs() {
      if (OM.box) OM.box.remove();
      OM.box = null; OM.rows = [null, null]; OM.cues = [null, null]; OM.shown = ['', '']; OM.load++;
    }
    function omHide() {
      omHideSubs();
      if (OM.tag) OM.tag.remove();
      OM.tag = null;
    }
    function omClear() {
      OM.seq++;
      clearInterval(OM.t); clearInterval(OM.poll); OM.t = OM.poll = 0;
      if (OM.ac) { OM.ac.abort(); OM.ac = null; }
      omUnhold();
      omHide();
      OM.on = false; OM.phase = ''; OM.media = null; OM.plan = null; OM.snap = null; OM.seekTo = -1; OM.userSubs = false;
      omVoice();
      if (S.host) S.host.classList.remove('up-om-wait');
      omRefresh();
    }
    // keep = 'subs' | 'audio': человек выбирает сам (его выбор остаётся, остальное возвращается). Без keep: снять немедленно и без
    // переключений, дальше всё равно грузится другое видео или плеер уходит
    function omDrop(keep, id) {
      if (!OM.on || OM.own) return;
      const snap = OM.snap;
      if (keep === 'subs') {
        OM.userSubs = true;
        if (OM.phase === 'back') return;
        OM.T = 0;                          // дальше человек смотрит по-своему: место сохраняем там, где он есть
        if (OM.stay) omHideSubs();         // «остаться в оригинале»: озвучка остаётся, меняются только субтитры
        else omBack();                     // озвучку возвращаем по-настоящему, а не только подписью в меню
        return;
      }
      if (keep === 'audio' && OM.hold) {   // выбрал дорожку, пока переключались: дожидаемся её и пускаем
        const play = OM.play;
        OM.T = 0;
        omHide();
        if (OM.media) OM.media.audioId = id;
        if (!OM.userSubs) S.art.subtitle.show = snap.sub;
        snap.audio = id; snap.audioId = id;
        omSwitch('back', id, null, play, true);
        return;
      }
      if (OM.media) OM.media.audioId = snap.audioId;
      if (OM.media === S.media && keep !== 'audio') S.currentAudio = snap.audio;
      if (S.art && !OM.userSubs) S.art.subtitle.show = snap.sub;
      omClear();
    }
    // место для сохранения: в режиме фильм отмотан назад, а досмотрено было дальше
    const omPos = (t) => (OM.on && OM.media === S.media && t < OM.T ? OM.T : t);

    function omBind() {
      const ac = OM.ac = new W.AbortController(), v = S.video;
      v.addEventListener('seeking', () => {
        const t = v.currentTime;
        if (!OM.on || Math.abs(t - OM.seekTo) < 0.5) return;
        if (t >= OM.from - OM_BACK && t <= OM.endAt + 3) return;
        OM.T = 0;          // ушли в другое место: прежнее «досмотрел досюда» больше ни при чём
        if (!OM.stay && OM.phase !== 'back') omBack();
      }, { signal: ac.signal });
      OM.poll = setInterval(() => {
        if (!OM.on || OM.phase !== 'play') return;
        omDraw();
        omMore();
        if (!OM.stay && store.get('origBack', true) !== false && !v.seeking && (v.ended || v.currentTime >= OM.endAt)) omBack();
      }, OM_TICK);
    }

    // ----- метка режима -----
    function omTag() {
      if (OM.tag) OM.tag.remove();
      // «остаться»: метка появляется только вместе с панелью плеера
      const box = OM.tag = el('div', { class: 'up-om-tag' + (OM.stay ? ' up-om-stay' : '') });
      const p = OM.plan;
      const head = el('div', { class: 'up-om-head' });
      head.textContent = p.audio != null ? 'Оригинал' + (p.lang ? ' · ' + omName(p.lang) : '') : 'Только отмотка и субтитры';
      box.appendChild(head);
      if (p.note) { const n = el('div', { class: 'up-om-note' }); n.textContent = p.note; box.appendChild(n); }
      const row = el('div', { class: 'up-om-row' });
      const add = (text, f) => { const b = el('button', { type: 'button' }); b.textContent = text; b.addEventListener('click', (e) => { e.stopPropagation(); f(b); }); row.appendChild(b); };
      add('Ещё ' + OM.sec + ' секунд', () => omPress(OM.sec));
      if (!OM.stay) add('Остаться в оригинале', (b) => { OM.stay = true; OM.T = 0; box.classList.add('up-om-stay'); b.remove(); });
      add('Вернуть сейчас', () => omBack());
      box.appendChild(row);
      for (const ev of ['click', 'dblclick', 'mousedown']) box.addEventListener(ev, (e) => e.stopPropagation());
      S.art.template.$player.appendChild(box);
    }

    // ----- два ряда субтитров -----
    // разбор по строкам: без выражений, которые на кривом файле работают квадратичное время
    function omParse(text) {
      const out = [], seen = new Set();
      const sec = (s) => s.split(':').reduce((a, x) => a * 60 + parseFloat(x.replace(',', '.')), 0);
      const lines = String(text).slice(0, 4000000).split(/\r\n?|\n/);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (l.length > 200 || l.indexOf('-->') < 0) continue;
        const m = /((?:\d{1,3}:)?\d{1,3}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d{1,3}:)?\d{1,3}:\d{1,2}[.,]\d{1,3})/.exec(l);
        let body = '';
        while (i + 1 < lines.length && lines[i + 1].indexOf('-->') < 0 && lines[i + 1].trim()) {
          i++;
          if (body.length < 1000) body += (body ? '\n' : '') + lines[i].slice(0, 1000);
        }
        body = body.trim();
        if (!m || !body) continue;
        const key = m[1] + m[2] + body;
        if (seen.has(key)) continue;          // куски HLS повторяют реплику на стыке
        seen.add(key);
        out.push({ a: sec(m[1]), b: sec(m[2]), text: body });
      }
      return out.sort((x, y) => x.a - y.a);
    }
    async function omFetch(u) {
      const r = await W.fetch(u, /^blob:/.test(u) ? undefined : { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = await r.arrayBuffer();
      if (buf.byteLength > 5000000) throw new Error('файл субтитров слишком большой');
      let text;
      try { text = new W.TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new W.TextDecoder('windows-1251').decode(buf); }
      return omParse(text);
    }
    function omFailed(r, i, e) {
      warn('оригинал: субтитры не загрузились', e && e.message);
      if (!r.failed && OM.on && OM.rows[i] === r) S.art.notice.show = (i ? 'Русские субтитры' : 'Субтитры оригинала') + ' не загрузились';
      r.failed = true;
    }
    function omMerge(r, i, list) {
      for (const c of list) {
        const key = c.a + ' ' + c.b + ' ' + c.text;
        if (!r.keys.has(key)) { r.keys.add(key); r.cues.push(c); }
      }
      r.cues.sort((x, y) => x.a - y.a);
      OM.cues[i] = r.cues;
      // реплика, шедшая в момент нажатия: договорить её в оригинале (не дольше 6 с)
      const cur = r.cues.find((x) => x.a <= OM.T && x.b > OM.T);
      if (cur) OM.endAt = omCap(Math.max(OM.endAt, Math.min(cur.b + 0.4, OM.T + 6)));
    }
    function omCues() {
      const load = ++OM.load;
      OM.cues = [null, null]; OM.shown = ['', ''];
      OM.rows = [OM.plan.top, OM.plan.ru].map((s) => (s ? { s, segs: null, got: new Set(), keys: new Set(), cues: [], busy: false, failed: false } : null));
      OM.rows.forEach(async (r, i) => {
        if (!r) return;
        try {
          if (r.s.segments) {
            const l = await r.s.segments();
            if (load !== OM.load) return;
            if (l.segs) { r.segs = l.segs; omMore(); return; }
            omMerge(r, i, omParse(l.text));
          } else {
            const u = r.s.resolve ? await r.s.resolve() : absUrl(r.s.url);
            try {
              const c = await omFetch(u);
              if (load === OM.load) omMerge(r, i, c);
            } finally { if (r.s.resolve && /^blob:/.test(u)) URL.revokeObjectURL(u); }
          }
        } catch (e) { if (load === OM.load) omFailed(r, i, e); }
      });
    }
    // субтитры HLS идут кусками: берём только те, что вокруг нужного места, по пять, ближайшие первыми; дальше по мере просмотра
    function omMore() {
      const load = OM.load;
      OM.rows.forEach(async (r, i) => {
        if (!r || !r.segs || r.busy) return;
        const now = S.video.currentTime, lo = now - 15, hi = Math.max(now + 60, Math.min(OM.endAt, now + 90) + 10);
        const need = r.segs.filter((g) => !r.got.has(g) && g.b > lo && g.a < hi).sort((x, y) => Math.abs(x.a - now) - Math.abs(y.a - now)).slice(0, 5);
        if (!need.length) return;
        r.busy = true;
        await Promise.all(need.map(async (g) => {
          r.got.add(g);
          try { const c = await omFetch(g.u); if (load === OM.load) omMerge(r, i, c); } catch (e) { if (load === OM.load) omFailed(r, i, e); }
        }));
        r.busy = false;
        if (load === OM.load) omMore();
      });
    }
    // текст реплики без HTML: переносы строк и курсив, всё остальное выбрасывается
    const OM_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };
    function omText(into, text) {
      let italic = false;
      for (const part of text.replace(/\{\\[^{}]*\}/g, '').split(/(<[^<>]*>)/)) {
        if (!part) continue;
        if (part[0] === '<' && part.endsWith('>')) { if (/^<\s*i(\s|>|\.)/i.test(part)) italic = true; else if (/^<\s*\/\s*i\s*>/i.test(part)) italic = false; continue; }
        const plain = part.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c) => {
          if (c[0] !== '#') return OM_ENT[c.toLowerCase()] !== undefined ? OM_ENT[c.toLowerCase()] : m;
          const n = c[1] === 'x' || c[1] === 'X' ? parseInt(c.slice(2), 16) : +c.slice(1);
          return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
        });
        plain.split('\n').forEach((line, i) => {
          if (i) into.appendChild(el('br'));
          if (!line) return;
          if (italic) { const x = el('i'); x.textContent = line; into.appendChild(x); } else into.appendChild(D.createTextNode(line));
        });
      }
    }
    function omDraw() {
      if (!OM.on || OM.phase === 'back' || OM.userSubs) return;
      if (!OM.box) {
        OM.box = el('div', { class: 'up-om-subs' });
        OM.box.append(el('div', { class: 'up-om-orig' }), el('div', { class: 'up-om-ru' }));
        OM.shown = ['', ''];
        S.art.template.$player.appendChild(OM.box);
      }
      const t = S.video.currentTime;
      OM.cues.forEach((list, i) => {
        const text = list ? list.filter((c) => c.a <= t && c.b > t).map((c) => c.text).join('\n') : '';
        if (text === OM.shown[i]) return;
        OM.shown[i] = text;
        const row = OM.box.children[i];
        row.textContent = '';
        if (text) { const span = el('span'); omText(span, text); row.appendChild(span); }
      });
    }
