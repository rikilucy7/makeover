//! что пропускать и когда: чистые функции без ссылок наружу (проверяются в node, tools/skipdb/test.mjs)
    // ---------- пропуск: решение ----------
    // Метка: { kind: 'intro'|'recap'|'outro'|'preview'|'scene', start, end (секунды), len (длина версии, 0: неизвестна), sure }.
    // sure: пропускать самим можно. versions — запись из skip.json (формат в tools/skipdb/build.py).
    // lengths — длины нашей серии: первая video.duration, дальше длина звуковой дорожки и конец звука; версии хватает любой из них
    const skipOff = (len, lengths) => Math.min(...lengths.map((l) => Math.abs(len - l)));
    function pickMarks(versions, lengths) {
      const duration = lengths[0];
      const KIND = ['intro', 'recap', 'outro', 'preview', 'scene'], best = {};
      for (const v of Array.isArray(versions) ? versions : []) {
        if (!Array.isArray(v)) continue;
        const len = v[0] / 10 || 0;
        for (let i = 1; i + 2 < v.length; i += 3) {
          const kind = KIND[v[i] % 8], start = v[i + 1] / 10, end = v[i + 2] / 10;
          if (!kind || !(start >= 0 && end > start && start < duration - 1)) continue;
          const off = skipOff(len, lengths), agree = v[i] >= 8;
          // своя версия → базы сошлись без длины → длина неизвестна → чужая версия (чем ближе, тем лучше)
          const rank = len && off <= 3 ? 0 : !len && agree ? 1 : !len ? 2 : 3 + off;
          if (!best[kind] || rank < best[kind].rank) best[kind] = { rank, marks: [] };
          // other: метки от версии другой длины
          if (rank === best[kind].rank) best[kind].marks.push({ kind, start, end: Math.min(end, duration), len, sure: rank < 2, src: 'base', other: rank >= 3 });
        }
      }
      return Object.values(best).flatMap((x) => x.marks).sort((a, b) => a.start - b.start);
    }

    // найденное по звуку заменяет неточное из базы; точное из базы сильнее
    function withHeard(marks, heard) {
      const sure = (kind) => marks.some((m) => m.kind === kind && m.sure);
      const add = heard.filter((h) => !sure(h.kind)).map((h) => ({ ...h, src: 'heard' }));
      return [...marks.filter((m) => !add.some((h) => h.kind === m.kind)), ...add].sort((a, b) => a.start - b.start);
    }

    // метки человека. user: { eps: { серия: { вид: [[начало, конец, было?]] } }, shift: { вид: [сдвиг начала, сдвиг конца] } }.
    // Правка серии заменяет все метки своего вида (пустой список: метку убрали); остальное из базы и по звуку двигает сдвиг сезона.
    // was: где метка стояла у источника, по нему считается сдвиг
    const tenth = (t) => Math.round(t * 10) / 10;
    function withUser(marks, user, ep, duration) {
      const own = (user && user.eps && user.eps[ep]) || {}, shift = (user && user.shift) || {};
      const fit = (start, end) => {
        const a = Math.min(Math.max(0, start), duration - 1);
        return { start: a, end: Math.min(duration, Math.max(end, a + 1)) };
      };
      const out = marks.filter((m) => !own[m.kind]).map((m) => {
        const d = shift[m.kind], was = [m.start, m.end];
        return d ? { ...m, ...fit(tenth(m.start + d[0]), tenth(m.end + d[1])), was, moved: true } : { ...m, was };
      });
      for (const kind in own) {
        for (const [start, end, was] of own[kind]) if (start < duration - 1) out.push({ kind, ...fit(start, end), len: 0, sure: true, src: 'user', was });
      }
      return out.sort((a, b) => a.start - b.start);
    }

    // «2:22,5», «1:02:03», «142» -> секунды; NaN: не понял
    function parseTime(text) {
      const p = String(text).trim().split(':');
      const ok = p.length <= 3 && p.every((x, i) => (i === p.length - 1 ? /^\d{1,5}([.,]\d+)?$/ : /^\d{1,3}$/).test(x) && (!i || parseInt(x, 10) < 60));
      return ok ? tenth(p.reduce((a, x) => a * 60 + Number(x.replace(',', '.')), 0)) : NaN;
    }

    // стоит ли искать конец звука: ни одна версия не подошла, но есть короче видео на 3–120 с
    function skipShorter(versions, lengths) {
      const lens = (Array.isArray(versions) ? versions : []).map((v) => v[0] / 10).filter(Boolean);
      return !lens.some((len) => skipOff(len, lengths) <= 3) && lens.some((len) => lengths[0] - len > 3 && lengths[0] - len <= 120);
    }

    // фильм: пора ли предупредить «после титров будет сцена». after: 0…3 из after-credits-imdb.json
    const SKIP_CREDITS = 360;   // нет метки титров: считаем ими последние 6 минут
    function afterNote({ marks, duration, time, after }) {
      const o = marks.find((m) => m.kind === 'outro');
      if (o && marks.some((m) => m.kind === 'scene' && m.start >= o.start - 1)) return null;   // есть кнопка «К сцене после титров»
      if (time < (o ? o.start : duration - SKIP_CREDITS)) return null;
      return 'Не выключайте: ' + (after === 1 ? 'в титрах есть сцена' : after === 2 ? 'после титров есть сцена' : 'ещё будет сцена');
    }

    // in: { marks, duration, time, entry: как попали в метку ('play' | 'start' | 'seek'), paused, serial, hasNext, after: как в afterNote, kept: Set id,
    //       prefs: { intro, recap: 'auto'|'button'|'off', outro: 'next'|'button'|'off', autoNext } }
    // out: null | { act: 'jump' | 'next', auto, label, id, from, to } (auto false: только кнопка)
    // сколько секунд предупреждать перед прыжком: настройка, но не дольше трети оставшегося отрезка (с учётом скорости);
    // меньше полусекунды: сразу
    function skipLead(d, wanted, time, rate) {
      const lead = Math.min(wanted, (d.to - time) / rate / 3);
      return lead >= 0.5 ? lead : 0;
    }

    function skipDecide({ marks, duration, time, entry, paused, serial, hasNext, after, kept, prefs }) {
      const free = entry !== 'seek' && !paused;
      const inside = (m) => time >= m.start && time < m.end - 1;
      const jump = (label, id, from, to, auto) => ({ act: 'jump', auto: auto && free && !kept.has(id), label, id, from, to });
      if (serial) {
        // пересказ и заставка подряд — один прыжок, если с ними поступают одинаково
        const blocks = [];
        for (const m of marks) {
          if ((m.kind !== 'intro' && m.kind !== 'recap') || prefs[m.kind] === 'off') continue;
          const auto = m.sure && prefs[m.kind] === 'auto', last = blocks[blocks.length - 1];
          if (last && last.auto === auto && m.start - last.end <= 3) { last.end = Math.max(last.end, m.end); last.intro = last.intro || m.kind === 'intro'; }
          else blocks.push({ start: m.start, end: m.end, auto, intro: m.kind === 'intro' });
        }
        const b = blocks.find(inside);
        if (b) return jump(b.intro ? 'Пропустить заставку' : 'Пропустить пересказ', (b.intro ? 'intro' : 'recap') + Math.round(b.start), b.start, b.end, b.auto);
      }
      const o = marks.find((m) => m.kind === 'outro' && time >= m.start && time < m.end);
      if (!o) return null;
      const scene = marks.find((m) => m.kind === 'scene' && m.start >= o.start - 1);
      const id = 'outro' + Math.round(o.start);
      if (prefs.outro === 'off') return null;
      const auto = o.sure && prefs.outro === 'next';
      // метки сцен в базах всегда без длины версии, поэтому решает надёжность титров
      if (scene) return time < scene.start - 1 ? jump('К сцене после титров', id, o.start, scene.start, auto) : null;
      // фильм без метки сцены: титры трогаем, только если сцена точно за ними, а не внутри
      if (!serial) return after === 2 && duration - o.end > 5 ? jump('К сцене после титров', id, o.start, o.end, auto) : null;
      // после титров остаётся ещё фильм (и это не анонс): только титры, серию не бросаем. Считаем по длине версии метки
      const full = o.len || duration;
      const preview = marks.some((m) => m.kind === 'preview' && m.start >= o.start - 1 && m.start <= o.end + 5 && full - m.end <= 5);
      if (full - o.end > 5 && !preview) return jump('Пропустить титры', id, o.start, o.end, auto);
      return hasNext ? { act: 'next', auto: auto && prefs.autoNext && free && !kept.has(id), label: 'Следующая серия', id, from: o.start, to: o.end } : null;
    }
