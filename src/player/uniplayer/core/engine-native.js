//! движок без библиотек (mp4) и выбор движка
    function makeNative() {
      let video = null;
      const eng = {
        name: 'native',
        async load(v, src, o) {
          video = v;
          video.src = src.url;
          if (o.startTime > 0) video.addEventListener('loadedmetadata', function f() { video.removeEventListener('loadedmetadata', f); try { video.currentTime = o.startTime; } catch (e) { /* ignore */ } });
          video.load();
          return eng;
        },
        tracks() { return []; }, audios() { return []; }, qualities() { return []; }, currentAudio() { return null; },
        currentQuality() { return video ? nominalOf(video.videoWidth, video.videoHeight) : 0; }, mode() { return 'best'; }, autoState() { return null; },
        setAudio() {}, setQuality() {}, boost() {}, stats() { return null; },
        async destroy() { if (video) { video.removeAttribute('src'); try { video.load(); } catch (e) { /* ignore */ } } },
        raw() { return null; },
      };
      return eng;
    }

    // hls: hls.js (основной), запасной hls-shaka (источник с engine:'shaka'). dash: Shaka. mp4: нативно.
    const hlsOk = () => !!(lib.hls && lib.hls.isSupported && lib.hls.isSupported());
    const ENGINES = {
      dash: { name: 'shaka', make: makeShaka, ok: () => !!lib.shaka },
      hls: { name: 'hls', make: makeHls, ok: hlsOk },
      'hls-shaka': { name: 'shaka', make: makeShaka, ok: () => !!lib.shaka },
      mp4: { name: 'native', make: makeNative, ok: () => true },
    };
    // ключ движка источника: у HLS без hls.js (или с engine:'shaka') играет Shaka
    const engineKey = (src) => (src.type === 'hls' && (src.engine === 'shaka' || !hlsOk())) ? 'hls-shaka' : src.type;

    async function ensureEngine(key) {
      const def = ENGINES[key];
      if (!def || !def.ok()) throw new Error('нет движка для ' + key);
      if (S.engine && S.engine.name === def.name) return S.engine;
      if (S.engine) { const old = S.engine; S.engine = null; await old.destroy(); }
      S.engine = def.make();
      S.engineType = key;
      return S.engine;
    }
