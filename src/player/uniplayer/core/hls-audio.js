//! куски HLS мимо движка: плейлист, байты, разбор MPEG-TS; звук дорожки (engine.audioList) -> AudioBuffer (Chrome TS не разбирает, из него берётся ADTS)
    // ---------- куски ----------
    const joinBytes = (list) => {
      const out = new Uint8Array(list.reduce((n, x) => n + x.length, 0));
      let at = 0;
      for (const x of list) { out.set(x, at); at += x.length; }
      return out;
    };
    // MPEG-TS -> поток из пакетов PES без заголовков: номера потоков с (id & mask) === kind (звук ADTS: 0xE0 и 0xC0, видео: 0xF0 и 0xE0)
    function pesFromTs(ts, mask, stream) {
      const out = [];
      let pid = -1;
      for (let p = 0; p + 188 <= ts.length; p += 188) {
        const first = ts[p + 1] & 0x40, id = ((ts[p + 1] & 0x1f) << 8) | ts[p + 2], kind = (ts[p + 3] >> 4) & 3;
        if (!(kind & 1)) continue;   // в пакете только служебное поле
        let at = p + 4 + (kind & 2 ? ts[p + 4] + 1 : 0);
        if (first && ts[at] === 0 && ts[at + 1] === 0 && ts[at + 2] === 1 && (ts[at + 3] & mask) === stream) { pid = id; at += 9 + ts[at + 8]; } else if (first && id === pid) pid = -1;
        if (id === pid) out.push(ts.subarray(at, p + 188));
      }
      return joinBytes(out);
    }
    // fMP4 склеивается с init, из TS достаётся ADTS, готовый .aac отдаётся как есть
    const decodableAudio = (bytes, init) => (init ? joinBytes([init, bytes]) : bytes[0] === 0x47 && bytes[188] === 0x47 ? pesFromTs(bytes, 0xe0, 0xc0) : bytes);

    // ---------- плейлист звука чужой или своей серии ----------
    const hlsAttrs = (line) => Object.fromEntries([...line.slice(line.indexOf(':') + 1).matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)].map((m) => [m[1], m[2].replace(/"/g, '')]));
    // дорожки самой лёгкой группы AAC из главного плейлиста: [{ name, url }]; AC-3 браузер не декодирует
    function hlsAudioTracks(text) {
      const lines = text.split(/\r?\n/), tracks = lines.filter((l) => l.startsWith('#EXT-X-MEDIA:')).map(hlsAttrs).filter((a) => a.TYPE === 'AUDIO' && a.URI);
      const streams = lines.filter((l) => l.startsWith('#EXT-X-STREAM-INF:')).map(hlsAttrs).filter((a) => a.AUDIO);
      const light = streams.filter((a) => !a.CODECS || /mp4a\.40/i.test(a.CODECS)).sort((a, b) => a.BANDWIDTH - b.BANDWIDTH)[0];
      if (streams.length && !light) return [];
      const group = tracks.filter((a) => !light || a['GROUP-ID'] === light.AUDIO);
      return (group.length ? group : tracks).filter((a) => !/ac-?3/i.test(a.NAME || '')).map((a) => ({ name: a.NAME || '', url: a.URI }));
    }
    // плейлист дорожки -> { seconds, parts } как у engine.audioList; null: зашифрован или пуст
    function hlsParts(text, base) {
      const parts = [];
      let at = 0, seconds = 0, range = null, init = null, next = 0;
      const abs = (u) => new URL(u, base).href;
      const bytes = (s) => { const [n, from] = s.split('@').map(Number), a = Number.isFinite(from) ? from : next; next = a + n; return [a, a + n]; };
      for (const line of text.split(/\r?\n/)) {
        if (line.startsWith('#EXT-X-KEY:') && !line.includes('METHOD=NONE')) return null;
        if (line.startsWith('#EXTINF:')) seconds = parseFloat(line.slice(8)) || 0;
        else if (line.startsWith('#EXT-X-BYTERANGE:')) range = bytes(line.slice(17));
        else if (line.startsWith('#EXT-X-MAP:')) { const a = hlsAttrs(line); init = { url: abs(a.URI), range: a.BYTERANGE ? bytes(a.BYTERANGE) : null }; }
        else if (line && !line.startsWith('#')) { parts.push({ url: abs(line.trim()), range, init, at, seconds }); at += seconds; range = null; }
      }
      return parts.length ? { seconds: at, parts } : null;
    }
    // { text, url }: url после перенаправлений, от него считаются относительные
    async function hlsText(url, signal) {
      const r = await fetch(url, { signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return { text: await r.text(), url: r.url || url };
    }
    // { url, range: [с, по) | пусто }
    async function hlsBytes({ url, range }, signal) {
      const r = await fetch(url, { signal, headers: range && range.length ? { Range: 'bytes=' + range[0] + '-' + (range[1] - 1) } : {} });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return new Uint8Array(await r.arrayBuffer());
    }
    // сколько байт в куске, не качая его
    async function hlsSize(part, signal) {
      if (part.range) return part.range[1] - part.range[0];
      const head = await fetch(part.url, { method: 'HEAD', signal }).catch(() => null);
      let n = head && head.ok ? +head.headers.get('content-length') : 0;
      if (!n) {
        const r = await fetch(part.url, { headers: { Range: 'bytes=0-0' }, signal });
        n = +(/\/(\d+)/.exec(r.headers.get('content-range') || '') || [])[1];
        if (r.body) r.body.cancel();
      }
      return n || Infinity;
    }
    // дорожка для поиска: { name, seconds, parts } или null. С именем name, если есть, иначе самая лёгкая по куску из середины;
    // bad: имена, которые декодер не взял
    async function hlsAudioPick(master, name, bad, signal) {
      const m = await hlsText(master, signal), tracks = hlsAudioTracks(m.text).filter((t) => !bad.has(t.name));
      const same = tracks.find((t) => t.name === name), pool = same ? [same] : tracks;
      let best = null, rate = Infinity;
      for (const t of pool) {
        const p = await hlsText(new URL(t.url, m.url).href, signal), list = hlsParts(p.text, p.url);
        if (!list) continue;
        const mid = list.parts[list.parts.length >> 1], x = pool.length > 1 ? await hlsSize(mid, signal) / mid.seconds : 0;
        if (!best || x < rate) { best = { name: t.name, ...list }; rate = x; }
      }
      return best;
    }

    // part: { url, range: [с, по) | пусто, init: такой же объект | null }; spent(байт) — сколько скачано
    async function hlsAudio(part, ctx, signal, spent) {
      const get = async (x) => {
        const bytes = await hlsBytes(x, signal);
        if (spent) spent(bytes.length);
        return bytes;
      };
      const bytes = await get(part), init = part.init && await get(part.init);
      return ctx.decodeAudioData(decodableAudio(bytes, init).buffer);
    }
