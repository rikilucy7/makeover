//! отпечаток звука и поиск общего отрезка двух серий (идея отпечатка: Haitsma и Kalker, 2002). Считает только Worker (skip-listen.js)
    // ---------- пропуск: отпечаток звука ----------
    // Каждые 32 мс одно 32-битное число. Окно 256 мс, 33 полосы 200–3400 Гц; бит = «перепад между соседними полосами вырос или упал
    // за 128 мс». Громкость и ровная окраска звука на биты не влияют; 0 = тихо, такие места ни с чем не совпадают.
    // Одной функцией без ссылок наружу: её текст целиком уезжает в Worker.
    function audioPrints() {
      const RATE = 8000, HOP = 256, STEP = HOP / RATE;
      const WIN = 2048, BANDS = 33, LOW = 200, HIGH = 3400, BACK = 4;
      const QUIET = 45;             // на столько дБ тише громких мест серии = тишина

      // --- отпечаток -------------------------------------------------------------------------

      function fft(re, im, cos, sin) {
        const n = re.length;
        for (let i = 1, j = 0; i < n; i++) {
          let bit = n >> 1;
          for (; j & bit; bit >>= 1) j ^= bit;
          j ^= bit;
          if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
        }
        for (let len = 2; len <= n; len <<= 1) {
          const half = len >> 1, step = n / len;
          for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
            const c = cos[k * step], s = sin[k * step], a = i + k, b = a + half;
            const x = re[b] * c + im[b] * s, y = im[b] * c - re[b] * s;
            re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
          }
        }
      }

      // Копит звук кусками любой длины и держит в памяти только хвост в одно окно. speed: во сколько раз запись идёт быстрее образца
      // (25/24 для «PAL»): шаг и полосы сдвигаются так, что числа совпадают с образцом.
      class Printer {
        constructor(speed = 1) {
          this.hop = HOP / speed;
          this.tail = new Float32Array(0);
          this.start = 0; this.frames = 0;                // номер первого отсчёта в tail; сколько окон уже посчитано
          this.bits = []; this.loud = [];                 // громкость нужна только чтобы отличить тишину
          this.old = Array.from({ length: BACK }, () => null);
          this.edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(LOW * speed * (HIGH / LOW) ** (i / BANDS) * WIN / RATE));
          this.window = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN));
          this.cos = Float32Array.from({ length: WIN / 2 }, (_, i) => Math.cos(2 * Math.PI * i / WIN));
          this.sin = Float32Array.from({ length: WIN / 2 }, (_, i) => Math.sin(2 * Math.PI * i / WIN));
          this.re = new Float32Array(WIN); this.im = new Float32Array(WIN);
        }

        push(pcm) {
          const all = new Float32Array(this.tail.length + pcm.length);
          all.set(this.tail); all.set(pcm, this.tail.length);
          let at = Math.round(this.frames * this.hop) - this.start;
          for (; at + WIN <= all.length; at = Math.round(this.frames * this.hop) - this.start) { this.frame(all, at); this.frames++; }
          this.tail = all.slice(Math.min(at, all.length));
          this.start += Math.min(at, all.length);
          return this;
        }

        frame(pcm, at) {
          const { re, im, edges } = this;
          for (let i = 0; i < WIN; i++) { re[i] = pcm[at + i] * this.window[i]; im[i] = 0; }
          fft(re, im, this.cos, this.sin);
          const e = new Float32Array(BANDS);
          let sum = 0;
          for (let b = 0; b < BANDS; b++) {
            let p = 0;
            for (let k = edges[b]; k < Math.max(edges[b + 1], edges[b] + 1); k++) p += re[k] * re[k] + im[k] * im[k];
            sum += p; e[b] = Math.log(p + 1e-9);
          }
          const was = this.old[this.frames % BACK] || e;
          let bits = 0;
          for (let b = 0; b < 32; b++) if (e[b] - e[b + 1] > was[b] - was[b + 1]) bits |= 1 << b;
          this.old[this.frames % BACK] = e;
          this.bits.push(bits);
          this.loud.push(10 * Math.log10(sum + 1e-9));
        }

        // start: с какой секунды серии начался звук (для титров); время в ответах считается от начала серии
        done(start = 0) {
          const loud = Float32Array.from(this.loud);
          const top = Float32Array.from(loud).sort()[Math.floor(loud.length * 0.95)];
          const bits = Uint32Array.from(this.bits, (x, i) => (loud[i] < top - QUIET || loud[i] < -40 ? 0 : x));
          return { bits, start, step: this.hop / RATE };
        }
      }

      // --- поиск общего отрезка --------------------------------------------------------------

      function ones(x) {
        x -= (x >>> 1) & 0x55555555;
        x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
        return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
      }

      // Очки кадра: у чужих кадров отличается в среднем 16 бит из 32, у одинаковых 2–8, под чужим голосом 10–14.
      // Сумма «PAR минус отличия» на чужом звуке падает, на общем растёт: самый выгодный отрезок и есть общий.
      const PAR = 13, BLANK = -1;

      // Лучший отрезок на одном сдвиге: b[i + shift] против a[i]
      function bestRun(a, b, shift, every, first = 0, end = a.length) {
        let sum = 0, from = 0, best = 0, s = 0, e = 0;
        const lo = Math.max(first, -shift), hi = Math.min(end, b.length - shift);
        for (let i = lo + (every - lo % every) % every; i < hi; i += every) {
          const x = a[i], y = b[i + shift];
          if (sum <= 0) { sum = 0; from = i; }
          sum += x && y ? PAR - ones(x ^ y) : BLANK;
          if (sum > best) { best = sum; s = from; e = i; }
        }
        return { score: best * every, from: s, to: e + 1, shift };
      }

      const SPARSE = 4;                  // в a берём каждый 4-й кадр, сдвиг в b перебираем каждый: точность 32 мс при четверти работы
      const SURE = 2.5;                  // во сколько раз отрезок должен быть заметнее случайного совпадения
      const frames = (sec) => Math.round(sec / STEP);
      const PIECE = frames(2);           // куски короче 2 с не берём вовсе
      const LATE = 4;                    // конец отрезка окно видит на 4 кадра позже (измерено); начало гуляет в обе стороны, его не трогаем

      // Куски, общие для A и B, без наложений; noise: счёт, который набирают сдвиги, где ничего общего нет
      function pieces(A, B) {
        const runs = [], out = [];
        for (let d = PIECE - A.length; d < B.length - PIECE; d++) {
          const r = bestRun(A, B, d, SPARSE);
          if (r.score > 0) runs.push(r);
        }
        runs.sort((x, y) => y.score - x.score);
        const noise = runs.length ? Math.max(runs[Math.floor(runs.length * 0.02)].score, 60) : 60;
        for (const r of runs) {
          if (r.score < noise * SURE) break;
          // занятое уже найденными кусками (в a и в b) отрезаем: у плывущей записи соседние куски заходят друг на друга краями
          let p = bestRun(A, B, r.shift, 1), lo = 0, hi = A.length;
          for (const f of out) for (const move of [0, f.shift - r.shift]) {
            const from = f.from + move, to = f.to + move;
            if (p.from >= to || from >= p.to) continue;
            if (p.from < from) hi = Math.min(hi, from); else lo = Math.max(lo, to);
          }
          if (lo || hi < A.length) p = bestRun(A, B, r.shift, 1, lo, hi);
          if (p.to - p.from >= PIECE && p.score >= noise * SURE) out.push(p);
        }
        return { out, noise };
      }

      // Соседние куски почти на одном сдвиге это одна заставка: внутри был чужой голос, название серии или запись чуть плыла по скорости
      function chain(list) {
        const out = [];
        for (const p of list.sort((x, y) => x.from - y.from)) {
          const last = out[out.length - 1], len = p.to - p.from;
          if (last && Math.abs(p.shift - last.shift) < frames(1) && p.from - last.a[1] <= Math.max(frames(3), 0.5 * Math.min(len, last.a[1] - last.a[0]))) {
            last.a[1] = p.to; last.b[1] = p.to + p.shift; last.shift = p.shift; last.score += p.score;
          } else out.push({ a: [p.from, p.to], b: [p.from + p.shift, p.to + p.shift], shift: p.shift, score: p.score });
        }
        return out;
      }

      // Общие отрезки в кадрах, лучший первым. power: во сколько раз заметнее случайного совпадения
      function matches(A, B, min, max) {
        const { out, noise } = pieces(A, B);
        const edge = ([from, to]) => [from < frames(1) ? 0 : from, to - LATE];   // первая секунда серии: заставка начинается с нуля
        return chain(out)
          .map((s) => ({ a: edge(s.a), b: edge(s.b), power: s.score / noise }))
          .filter((s) => s.a[1] - s.a[0] >= frames(min) && s.a[1] - s.a[0] <= frames(max))
          .sort((x, y) => y.power - x.power);
      }

      const seconds = (print, span) => span.map((i) => print.start + i * print.step);

      // --- память о заставке сериала ---------------------------------------------------------

      const MARGIN = frames(10);         // запас вокруг образца: если край в первой паре закрыл голос, следующая серия его раздвинет

      // Самый длинный общий отрезок первой пары серий (короткий рядом это обычно «в прошлых сериях») или null: { from, to (секунды в a), other: [с, до] в b, theme: { bits, from, to, seen } }. 30 с заставки ≈ 6 КБ
      function learn(a, b, { min = 4.5, max = 150 } = {}) {
        const best = matches(a.bits, b.bits, min, max).sort((x, y) => (y.a[1] - y.a[0]) - (x.a[1] - x.a[0]))[0];
        if (!best) return null;
        const [from, to] = best.a, cut = Math.max(0, from - MARGIN);
        const [start, end] = seconds(a, [from, to]);
        return { from: start, to: end, other: seconds(b, best.b), theme: { bits: a.bits.slice(cut, to + MARGIN), from: from - cut, to: to - cut, seen: 2 } };
      }

      // Место образца в новой серии: { from, to, theme } или null. theme: образец, уточнённый этой серией; его и надо сохранить
      function locate(theme, print) {
        const size = theme.to - theme.from;
        for (const m of matches(theme.bits, print.bits, 2, 1e6)) {
          const inside = Math.min(m.a[1], theme.to) - Math.max(m.a[0], theme.from);
          if (inside < size * 0.35) continue;
          const from = Math.min(theme.from, m.a[0]), to = Math.max(theme.to, m.a[1]);
          const span = [m.b[0] - (m.a[0] - from), m.b[1] + (to - m.a[1])].map((i) => Math.min(Math.max(i, 0), print.bits.length));
          const [start, end] = seconds(print, span);
          return { from: start, to: end, theme: { ...theme, from, to } };
        }
        return null;
      }

      // Можно ли показывать кнопку: длинному общему отрезку верим с первой пары, короткий ждёт третьей серии
      // (иначе за заставку сойдёт кусок «в прошлых сериях» или повторённая музыка)
      const trusted = (theme) => theme.seen >= 3 || (theme.to - theme.from) * STEP >= 15;

      return { RATE, Printer, learn, locate, trusted };
    }
