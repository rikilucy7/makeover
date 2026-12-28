//! реплики субтитров: разбор, загрузка и показ (одни на обычные субтитры и «Как в оригинале»)
    // Слой на кадре (cueBox) с рядами; у ряда своя дорожка (cueTrack). DOM трогаем, только когда сменился текст; таймер один на все
    // слои и живёт, пока есть слой и фильм идёт (на паузе картинку обновляет событие перемотки)
    const CUE_TICK = 80, CUE_LIMIT = 5000000;
    const CUE_EXT = /\.(srt|vtt|ass|ssa)$/i;
    function absUrl(u) { try { return new URL(u, W.location.href).href; } catch (e) { return u; } }

    // BOM, иначе строгий UTF-8, иначе windows-1251
    function cueDecode(buf) {
      const b = new Uint8Array(buf.slice(0, 2));
      const bom = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : null;
      if (bom) return new W.TextDecoder(bom).decode(buf);
      try { return new W.TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new W.TextDecoder('windows-1251').decode(buf); }
    }
    const cueSec = (s) => s.split(':').reduce((a, x) => a * 60 + parseFloat(x.replace(',', '.')), 0);
    const cueSorted = (out) => out.sort((x, y) => x.a - y.a);
    const cueLines = (text) => String(text).slice(0, CUE_LIMIT).split(/\r\n?|\n/);
    // srt и vtt разбираем по строкам: без выражений, которые на кривом файле работают квадратичное время
    function cueParse(text) {
      const out = [], seen = new Set(), lines = cueLines(text);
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
        out.push({ a: cueSec(m[1]), b: cueSec(m[2]), text: body });
      }
      return cueSorted(out);
    }
    // .ass / .ssa: только текст реплик. Порядок полей задаёт строка Format, текст всегда последний и может содержать запятые
    function cueParseAss(text) {
      const out = [];
      let fields = 10, from = 1, to = 2, events = false;
      for (const l of cueLines(text)) {
        if (l[0] === '[') { events = /^\[events\]/i.test(l); continue; }
        if (!events) continue;
        if (/^format\s*:/i.test(l)) {
          const f = l.slice(l.indexOf(':') + 1).split(',').map((x) => x.trim().toLowerCase());
          fields = f.length; from = f.indexOf('start'); to = f.indexOf('end');
          continue;
        }
        if (!/^dialogue\s*:/i.test(l) || l.length > 4000) continue;
        const p = l.slice(l.indexOf(':') + 1).split(',');
        if (p.length < fields) continue;
        const raw = p.slice(fields - 1).join(',');
        if (/\{[^{}]*\\p[1-9]/.test(raw)) continue;          // векторный рисунок, а не слова
        const body = raw.replace(/\{[^{}]*\}/g, '').replace(/\\N/g, '\n').replace(/\\[nh]/g, ' ').trim().slice(0, 1000);
        const a = cueSec(String(p[from]).trim()), b = cueSec(String(p[to]).trim());
        if (body && b > a) out.push({ a, b, text: body });
      }
      return cueSorted(out);
    }
    const cueFile = (name, buf) => (/\.(ass|ssa)$/i.test(name) ? cueParseAss : cueParse)(cueDecode(buf));
    async function cueFetch(u) {
      const r = await W.fetch(u, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = await r.arrayBuffer();
      if (buf.byteLength > CUE_LIMIT) throw new Error('файл субтитров слишком большой');
      return cueParse(cueDecode(buf));
    }

    // ----- дорожка -----
    // onAdd: пришли новые реплики; onFail: кусок не загрузился (один раз на дорожку)
    function cueTrack(s, onFail, onAdd) {
      return { s, shift: subShiftOf(s), cues: [], keys: new Set(), segs: null, got: new Set(), busy: false, failed: false, onFail, onAdd };
    }
    function cueAdd(tr, list) {
      for (const c of list) {
        const key = c.a + ' ' + c.b + ' ' + c.text;
        if (!tr.keys.has(key)) { tr.keys.add(key); tr.cues.push(c); }
      }
      cueSorted(tr.cues);
      if (tr.onAdd) tr.onAdd();
      cueTick();
    }
    async function cueLoad(tr) {
      const s = tr.s;
      if (s.cues) return cueAdd(tr, s.cues);          // свой файл уже разобран
      if (s.segments) {
        const l = await s.segments();
        if (!l.segs) return cueAdd(tr, cueParse(l.text));
        tr.segs = l.segs;
        return cueMore(tr);
      }
      cueAdd(tr, await cueFetch(absUrl(s.url)));
    }
    // субтитры HLS идут кусками: берём только те, что вокруг нужного места, по пять, ближайшие первыми; дальше по мере просмотра
    async function cueMore(tr) {
      if (!tr.segs || tr.busy) return;
      const now = S.video.currentTime - tr.shift, lo = now - 15, hi = now + 70;
      const need = tr.segs.filter((g) => !tr.got.has(g) && g.b > lo && g.a < hi).sort((x, y) => Math.abs(x.a - now) - Math.abs(y.a - now)).slice(0, 5);
      if (!need.length) return;
      tr.busy = true;
      await Promise.all(need.map(async (g) => {
        tr.got.add(g);
        try { cueAdd(tr, await cueFetch(g.u)); } catch (e) {
          warn('субтитры: кусок не загрузился', e && e.message);
          if (!tr.failed && tr.onFail) tr.onFail(e);
          tr.failed = true;
        }
      }));
      tr.busy = false;
      await cueMore(tr);
    }

    // текст реплики без HTML: переносы строк, курсив и жирный; всё остальное выбрасывается. Строка = свой блок
    const CUE_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };
    function cueText(into, text) {
      const style = { i: false, b: false };
      let line = null;
      const newLine = () => { line = el('span'); const row = el('div'); row.appendChild(line); into.appendChild(row); };
      newLine();
      for (const part of text.replace(/\{\\[^{}]*\}/g, '').split(/(<[^<>]*>)/)) {
        if (!part) continue;
        if (part[0] === '<' && part.endsWith('>')) {
          const m = /^<\s*(\/?)\s*([ib])(?=[\s>.])/i.exec(part);
          if (m) style[m[2].toLowerCase()] = !m[1];
          continue;
        }
        const plain = part.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c) => {
          if (c[0] !== '#') return CUE_ENT[c.toLowerCase()] !== undefined ? CUE_ENT[c.toLowerCase()] : m;
          const n = c[1] === 'x' || c[1] === 'X' ? parseInt(c.slice(2), 16) : +c.slice(1);
          return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
        });
        plain.split('\n').forEach((s, i) => {
          if (i) newLine();
          if (!s) return;
          let node = D.createTextNode(s);
          for (const tag of ['b', 'i']) if (style[tag]) { const x = el(tag); x.appendChild(node); node = x; }
          line.appendChild(node);
        });
      }
    }

    // ----- слои и такт -----
    const CUES = { boxes: new Set(), t: 0 };
    // rows: [{ cls, tr }]; tr может быть null (пустой ряд)
    function cueBox(cls, rows) {
      const node = el('div', { class: 'up-subs ' + cls });
      const list = rows.map((r) => { const n = el('div', { class: r.cls }); node.appendChild(n); return { n, tr: r.tr, shown: '' }; });
      const box = {
        rows: list,
        draw() {
          if (node.hidden) return;
          for (const r of list) {
            if (!r.tr) continue;
            cueMore(r.tr);
            const t = S.video.currentTime - r.tr.shift;
            const text = r.tr.cues.filter((c) => c.a <= t && c.b > t).map((c) => c.text).join('\n');
            if (text === r.shown) continue;
            r.shown = text;
            r.n.textContent = '';
            if (text) cueText(r.n, text);
          }
        },
        show(on) { node.hidden = !on; cueRun(); },
        remove() { node.remove(); CUES.boxes.delete(box); cueRun(); },
      };
      S.art.template.$player.appendChild(node);
      CUES.boxes.add(box);
      cueRun();
      return box;
    }
    function cueTick() { for (const b of CUES.boxes) b.draw(); }
    function cueRun() {
      const go = CUES.boxes.size > 0 && !S.video.paused;
      if (go && !CUES.t) CUES.t = setInterval(cueTick, CUE_TICK);
      else if (!go && CUES.t) { clearInterval(CUES.t); CUES.t = 0; }
      cueTick();
    }
    function bindCues(v) { for (const ev of ['play', 'playing', 'pause', 'seeked', 'ended']) v.addEventListener(ev, cueRun); }
    const cueShowing = () => [...CUES.boxes].some((b) => b.rows.some((r) => r.shown));
    // пока открыты настройки, на кадре образец: вид виден сразу. rows: [[класс ряда, текст]]; hide() говорит, когда он не нужен
    function cueSample(view, cls, rows, hide = () => false) {
      const box = el('div', { class: 'up-subs ' + cls });
      for (const [c, text] of rows) { const n = el('div', { class: c }); cueText(n, text); box.appendChild(n); }
      S.art.template.$player.appendChild(box);   // во всю ширину кадра: размер букв считается от неё
      const check = () => { box.hidden = hide(); };
      check();
      const done = setInterval(() => {
        if (!view.closest('.up-open') || !box.isConnected) { clearInterval(done); box.remove(); } else check();
      }, 150);
    }
