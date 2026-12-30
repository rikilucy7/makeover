//! тело Worker чистки: MPEG-TS -> AAC -> отсчёты, речь оригинала (DeepFilterNet3), вычитание (voiceDsp), снова AAC и TS
// Всё нужное приходит аргументами: функции уходят в Worker своим текстом. df: wasm_bindgen из libDF, dsp: voiceDsp(),
// pesFromTs из hls-audio.js. Запросы: { init, wasm, model } один раз, потом { id, dub: [сосед|null, кусок, сосед|null], orig: [куски], amount }.
// Ответы: { id, data: ArrayBuffer|null, matched, sure, fit, ms } или { id, error: 'format'|'failed', message }.
function voiceJob(df, dsp, pesFromTs) {
  const SR = 48000, AAC = 1024, HOP = 512, LAP = Math.floor(3 * SR / HOP) * HOP, DF_HOP = 480, DF_LAG = 1440;
  // битрейты по порядку: берём первый, который умеет браузер. На Windows можно только 96, 128, 160 и 192 тысячи, и для 5.1 это на каждый канал
  const BITRATES = { 1: [96000], 2: [192000], 6: [384000, 96000] };
  const PORTION = 16 * AAC;     // столько отсчётов за раз отдаём кодировщику
  const setups = new Map();     // число каналов -> настройки кодировщика
  let net = 0, speech = null, tail = null;
  const heard = new Map();      // найденная речь последних кусков: сменили силу, и сеть заново не считаем
  const codes = new Map();      // число каналов -> { delay, take }
  const bad = (message) => Object.assign(new Error(message), { kind: 'format' });

  // ---------- TS ----------
  const pidOf = (ts, p) => ((ts[p + 1] & 0x1f) << 8) | ts[p + 2];
  // { pid, stream, pts, frames: ADTS, ch }
  function parse(buffer) {
    const ts = new Uint8Array(buffer);
    if (ts[0] !== 0x47 || ts[188] !== 0x47) throw bad('не MPEG-TS');
    let head = null;
    for (let p = 0; p + 188 <= ts.length && !head; p += 188) {
      if (!(ts[p + 1] & 0x40) || !(ts[p + 3] & 0x10)) continue;
      const at = p + 4 + (ts[p + 3] & 0x20 ? ts[p + 4] + 1 : 0);
      if (ts[at] || ts[at + 1] || ts[at + 2] !== 1 || (ts[at + 3] & 0xe0) !== 0xc0 || !(ts[at + 7] & 0x80)) continue;
      const b = ts.subarray(at + 9, at + 14);
      head = { pid: pidOf(ts, p), stream: ts[at + 3], pts: (b[0] & 0x0e) * 2 ** 29 + b[1] * 2 ** 22 + (b[2] & 0xfe) * 2 ** 14 + b[3] * 2 ** 7 + (b[4] >> 1) };
    }
    if (!head) throw bad('нет звука AAC');
    const adts = pesFromTs(ts, 0xe0, 0xc0), frames = [];
    for (let p = 0; p + 7 < adts.length;) {
      const n = ((adts[p + 3] & 3) << 11) | (adts[p + 4] << 3) | (adts[p + 5] >> 5);
      if (adts[p] !== 0xff || (adts[p + 1] & 0xf0) !== 0xf0 || n < 7 || p + n > adts.length) break;
      frames.push(adts.subarray(p, p + n));
      p += n;
    }
    if (!frames.length) throw bad('нет звука AAC');
    const f = frames[0], ch = ((f[2] & 1) << 2) | (f[3] >> 6);
    if (((f[2] >> 2) & 15) !== 3 || !BITRATES[ch]) throw bad('не 48 кГц или непривычные каналы');
    return { ...head, frames, ch, at: Math.round(head.pts * 8 / 15), ts };
  }
  // тот же TS с новыми кадрами звука: служебные пакеты и метки времени остаются на местах
  function mux(src, frames) {
    const { ts, pid } = src, before = [], after = [], audio = [];
    let cc = -1;
    for (let p = 0; p + 188 <= ts.length; p += 188) {
      if (pidOf(ts, p) === pid) { if (cc < 0) cc = ts[p + 3] & 15; continue; }
      (cc < 0 ? before : after).push(ts.subarray(p, p + 188));
    }
    for (let i = 0; i < frames.length; i += 8) {
      const group = frames.slice(i, i + 8), size = group.reduce((n, f) => n + f.length, 0), pts = (src.pts + i * 1920) % 2 ** 33;
      const pes = new Uint8Array(14 + size);
      pes.set([0, 0, 1, src.stream, (size + 8) >> 8, (size + 8) & 255, 0x80, 0x80, 5,
        0x21 | (Math.floor(pts / 2 ** 30) << 1), Math.floor(pts / 2 ** 22) & 255, ((Math.floor(pts / 2 ** 15) & 127) << 1) | 1, Math.floor(pts / 2 ** 7) & 255, ((pts % 128) << 1) | 1]);
      let at = 14;
      for (const f of group) { pes.set(f, at); at += f.length; }
      for (let p = 0; p < pes.length;) {
        const packet = new Uint8Array(188).fill(0xff), left = pes.length - p, n = Math.min(184, left);
        packet.set([0x47, (p ? 0 : 0x40) | (pid >> 8), pid & 255, (n < 184 ? 0x30 : 0x10) | cc]);
        if (n < 184) { packet[4] = 183 - n; if (n < 183) packet[5] = 0; }
        packet.set(pes.subarray(p, p + n), 188 - n);
        audio.push(packet);
        cc = (cc + 1) & 15; p += n;
      }
    }
    const all = before.concat(audio, after), out = new Uint8Array(all.length * 188);
    all.forEach((x, i) => out.set(x, i * 188));
    return out.buffer;
  }

  // ---------- AAC ----------
  async function codec(Kind, config, output, feed) {
    let fail = null;
    const c = new Kind({ output, error: (e) => { fail = e; } });
    c.configure(config);
    try { feed(c); await c.flush(); } finally { if (c.state !== 'closed') c.close(); }
    if (fail) throw fail;
  }
  // кадры ADTS -> по массиву на канал (L R C LFE Ls Rs), 1024 отсчёта на кадр
  async function decode(frames, ch) {
    const planes = Array.from({ length: ch }, () => new Float32Array(frames.length * AAC));
    let at = 0;
    await codec(AudioDecoder, { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: ch }, (a) => {
      const n = Math.min(a.numberOfFrames, frames.length * AAC - at);
      if (a.numberOfChannels === ch && n > 0) for (let c = 0; c < ch; c++) a.copyTo(planes[c].subarray(at, at + n), { planeIndex: c, frameCount: n, format: 'f32-planar' });
      at += a.numberOfFrames;
      a.close();
    }, (d) => frames.forEach((data, i) => d.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(i * AAC / SR * 1e6), data }))));
    if (at < frames.length * AAC) throw new Error('декодер отдал не всё');
    return planes;
  }
  async function setup(ch) {
    for (const bitrate of BITRATES[ch]) {
      const config = { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: ch, bitrate, aac: { format: 'adts' } };
      if ((await AudioEncoder.isConfigSupported(config)).supported) return config;
    }
    throw bad('браузер не умеет сжимать такой звук');
  }
  async function encode(planes) {
    const ch = planes.length, n = planes[0].length, frames = [];
    if (!setups.has(ch)) setups.set(ch, await setup(ch));
    await codec(AudioEncoder, setups.get(ch),
      (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); frames.push(b); },
      (e) => {
        for (let at = 0; at < n; at += PORTION) {
          const size = Math.min(PORTION, n - at), data = new Float32Array(size * ch);
          planes.forEach((p, i) => data.set(p.subarray(at, at + size), i * size));
          const a = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: size, numberOfChannels: ch, timestamp: Math.round(at / SR * 1e6), data });
          e.encode(a); a.close();
        }
      });
    return frames;
  }
  // задержка кодировщика и порядок каналов: у каждой системы свои, поэтому меряются щелчками, а не берутся из справочника
  async function calibrate(ch) {
    const step = 8192, len = 2048, start = (i) => 4096 + step * i;
    const planes = Array.from({ length: ch }, () => new Float32Array(step * (ch + 1)));
    let seed = 1;
    planes.forEach((p, i) => {
      for (let k = 0; k < len; k++) {
        seed = (seed * 48271) % 2147483647;
        p[start(i) + k] = Math.sin(Math.PI * k / len) * (0.3 * Math.sin(2 * Math.PI * 80 * k / SR) + 0.3 * (seed / 2147483647 - 0.5));
      }
    });
    const got = await decode(await encode(planes), ch);
    const energy = (x, from) => { let s = 0; for (let k = from; k < from + len + 4096 && k < x.length; k++) s += x[k] ** 2; return s; };
    const goes = planes.map((_, i) => got.reduce((best, x, k) => (energy(x, start(i)) > energy(got[best], start(i)) ? k : best), 0));
    if (new Set(goes).size !== ch) throw bad('непонятный порядок каналов');
    let delay = 0, top = -Infinity;
    for (let lag = 0; lag < 4096; lag++) {
      let s = 0;
      for (let k = start(0); k < start(0) + len; k++) s += planes[0][k] * got[goes[0]][k + lag];
      if (s > top) { top = s; delay = lag; }
    }
    return { delay, take: goes };      // на вход j кодировщика идёт наш канал take[j]
  }

  const mono = (planes) => (planes.length === 6 ? planes[2] : planes.length === 2 ? Float32Array.from(planes[0], (v, i) => (v + planes[1][i]) / 2) : planes[0]);
  function put(out, at, x, from) {
    const a = Math.max(0, at), b = Math.min(out.length, at + x.length);
    if (b > a) out.set(x.subarray(a - at, b - at), a - from);
  }
  // речь оригинала на участке [a, b): сеть слушает поток подряд, уже услышанное берётся из прошлого раза
  function hear(orig, a, b, end) {
    const old = speech && a >= speech.at && a <= speech.fed ? speech : null;
    const data = new Float32Array(b - a);
    if (old) data.set(old.data.subarray(a - old.at, Math.min(old.data.length, a - old.at + data.length)));
    let fed = old ? old.fed : a;
    const frame = new Float32Array(DF_HOP);
    for (; fed + DF_HOP <= end; fed += DF_HOP) {
      frame.fill(0);
      const from = fed - a, lo = Math.max(0, -from);
      if (from + lo < orig.length) frame.set(orig.subarray(from + lo, from + DF_HOP), lo);
      const out = df.df_process_frame(net, frame), to = fed - DF_LAG - a;
      if (to + DF_HOP > 0 && to < data.length) data.set(out.subarray(Math.max(0, -to), Math.min(DF_HOP, data.length - to)), Math.max(0, to));
    }
    speech = { at: a, data, fed };
    return data;
  }

  async function clean({ dub, orig, amount }) {
    const [prev, cur, next] = dub.map((b) => b && parse(b)), ch = cur.ch;
    const around = [prev, cur, next].filter((x) => x && x.ch === ch);
    const planes = await decode(around.flatMap((x) => x.frames), ch);
    const at = around[0] === cur ? 0 : prev.frames.length * AAC, n = cur.frames.length * AAC, rest = planes[0].length - at - n;
    const left = Math.floor(Math.min(LAP, at) / HOP) * HOP, right = Math.min(LAP, rest), a = cur.at - left, len = left + n + right;
    const voice = mono(planes).subarray(at - left, at - left + len);

    const key = [cur.at, ...dub.map((b) => (b ? b.byteLength : 0)), ...orig.map((b) => b.byteLength)].join();
    let known = heard.get(key);
    if (!known) {
      const sources = orig.map(parse), their = mono(await decode(sources.flatMap((x) => x.frames), sources[0].ch)), track = new Float32Array(len);
      let from = 0, end = a;
      for (const s of sources) {
        const size = s.frames.length * AAC, where = s.at - a;
        put(track, where, their.subarray(from, from + size), 0);
        from += size; end = Math.max(end, s.at + size);
      }
      known = dsp.clean(voice, track, hear(track, a, a + len, Math.min(end, a + len)), left, right);
      heard.set(key, known);
      if (heard.size > 8) heard.delete(heard.keys().next().value);
    }
    const found = known.matched ? { ...known, out: known.out.slice() } : known;
    if (!found.matched) { tail = null; return { data: null, matched: false, sure: found.sure, fit: found.fit }; }

    let code = codes.get(ch);
    if (!code) codes.set(ch, code = await calibrate(ch));
    const skip = Math.ceil((code.delay + 2 * AAC) / AAC), pre = skip * AAC - code.delay, post = code.delay + AAC;
    const input = planes.map((p, c) => {
      const x = new Float32Array(pre + n + post);
      put(x, pre - at, p, 0);
      // перед куском то, что уже отдали в прошлый раз: кодировщик продолжает ровно свой звук
      if (tail && tail.end === cur.at && tail.planes.length === ch) x.set(tail.planes[c].subarray(tail.planes[c].length - pre), 0);
      return x;
    });
    // начало плавно из хвоста прошлого куска; прошлый ушёл нечищеным: хвост это сама озвучка
    const join = tail && tail.end === cur.at ? tail.mix : voice.subarray(left, left + found.tail.length);
    join.forEach((v, i) => { const u = (i + 0.5) / join.length; found.out[i] = v * (1 - u) + found.out[i] * u; });
    const change = ch === 6 ? [2] : ch === 2 ? [0, 1] : [0];
    for (let i = 0; i < n; i++) {
      const d = amount * (found.out[i] - voice[left + i]);
      for (const c of change) input[c][pre + i] += d;
    }
    tail = { end: cur.at + n, mix: found.tail, planes: input.map((x) => x.slice(n, pre + n)) };
    const frames = await encode(code.take.map((c) => input[c]));
    if (frames.length < skip + cur.frames.length) throw new Error('кодировщик отдал не всё');
    return { data: mux(cur, frames.slice(skip, skip + cur.frames.length)), matched: true, sure: found.sure, fit: found.fit };
  }

  let queue = Promise.resolve();
  onmessage = (e) => {
    const m = e.data;
    queue = queue.then(async () => {
      const started = performance.now();
      try {
        if (m.init) {
          await df(m.wasm);
          net = df.df_create(new Uint8Array(m.model), 100);
          codes.set(6, await calibrate(6));
          postMessage({ id: m.id });
          return;
        }
        const r = await clean(m);
        postMessage({ id: m.id, ms: performance.now() - started, ...r }, r.data ? [r.data] : []);
      } catch (err) {
        tail = speech = null;
        postMessage({ id: m.id, error: err.kind || 'failed', message: String(err.message || err) });
      }
    });
  };
}
