//! движок Shaka (DASH, запасной для HLS)

    // =====================================================================================
    // ДВИЖКИ. Интерфейс: load(video, src, o) / audios() / qualities() / setAudio(id) / setQuality(q) /
    //                    boost() / destroy(). Для нового формата добавить сюда запись в ENGINES.
    // =====================================================================================
    function makeShaka() {
      const shaka = lib.shaka;   // именно наш Shaka 5, а не window.shaka страницы
      let player = null;
      let video = null;
      let mode = 'auto';     // 'best' | 'auto' | число (nominal)
      let curAudio = null;
      const eng = {
        name: 'shaka',
        async load(v, src, o) {
          video = v; aqReset();
          if (!shaka.Player.isBrowserSupported()) throw new Error('MSE не поддерживается');
          if (!player) {
            shaka.polyfill.installAll();
            player = new shaka.Player();
            await player.attach(video);
            player.addEventListener('error', (ev) => onEngineError(ev.detail));
          }
          mode = o.quality || 'auto';
          curAudio = o.audio || null;
          player.configure(configFor(o.audio, mode, true));
          // прогрет по наведению: к «Играть» может успеть один кусок; начинаем с ним, а не ждём 2 с запаса (Shaka добирает раз в секунду)
          if (o.prewarm) player.configure({ streaming: { rebufferingGoal: 0.5 } });
          await player.load(src.url, o.startTime > 0 ? o.startTime : null, src.mime || undefined);
          // дальше качество держим сами: фиксированное = ABR выключен
          if (mode !== 'auto') { player.configure({ abr: { enabled: false } }); eng.setQuality(mode); }
          return eng;
        },
        tracks() { return player ? player.getVariantTracks() : []; },
        audios() {
          const seen = new Map();
          for (const t of eng.tracks()) {
            const id = t.language || t.audioId || String(t.id);
            if (!seen.has(id)) seen.set(id, { id, label: t.label || id, roles: t.roles });
          }
          return [...seen.values()];
        },
        currentAudio() { if (curAudio) return curAudio; const a = eng.tracks().find((t) => t.active); return a ? (a.language || a.audioId) : null; },
        qualities() {
          const lang = eng.currentAudio();
          const by = new Map();
          for (const t of eng.tracks()) {
            if (lang && (t.language || t.audioId) !== lang) continue;
            const n = nominalOf(t.width || 0, t.height || 0);
            if (!n) continue;
            const prev = by.get(n);
            if (!prev || (t.bandwidth || 0) > (prev.bandwidth || 0)) by.set(n, { id: n, label: n + 'p', width: t.width, height: t.height, bandwidth: t.bandwidth });
          }
          return [...by.values()].sort((a, b) => b.id - a.id);
        },
        currentQuality() { const a = eng.tracks().find((t) => t.active); return a ? nominalOf(a.width || 0, a.height || 0) : 0; },
        mode() { return mode; },
        setAudio(id) {
          if (!player) return;
          curAudio = id;
          player.configure({ preferredAudio: [{ language: id }] });
          const tr = eng.tracks();
          const act = tr.find((t) => t.active);
          if (mode === 'auto') {
            // ABR остаётся включённым: берём ту же картинку на другой дорожке
            const same = act && tr.find((t) => (t.language || t.audioId) === id && t.videoId === act.videoId);
            if (same && !same.active) player.selectVariantTrack(same, true);
          } else eng.setQuality(mode);
        },
        setQuality(q) {
          if (!player) return;
          mode = q;
          if (q === 'auto') { player.configure(configFor(null, 'auto', false)); return; }
          player.configure({ abr: { enabled: false } });
          const lang = eng.currentAudio();
          const list = eng.tracks().filter((t) => !lang || (t.language || t.audioId) === lang);
          const withN = list.map((t) => ({ t, n: nominalOf(t.width || 0, t.height || 0) })).sort((a, b) => b.n - a.n || (b.t.bandwidth || 0) - (a.t.bandwidth || 0));
          const cap = q === 'best' ? MAX_NOMINAL : q;
          const pick = withN.find((x) => x.n <= cap) || withN[withN.length - 1];
          if (pick && !pick.t.active) player.selectVariantTrack(pick.t, true);
        },
        boost() {
          if (!player) return;
          const p = player;
          p.configure({ streaming: { bufferingGoal: bufferGoal() } });
          setTimeout(() => { if (player === p) p.configure({ streaming: { rebufferingGoal: 2 } }); }, 4000);
        },
        stats() { return player ? player.getStats() : null; },
        autoState() {
          if (!player) return null;
          const st = player.getStats(), r = player.getBufferedInfo().total.find((x) => video.currentTime >= x.start - 0.5 && video.currentTime <= x.end);
          const t = player.getVariantTracks().find((x) => x.active);
          return {
            codec: (t && t.videoCodec) || '', bitrate: (t && (t.videoBandwidth || t.bandwidth)) || 0,
            audio: t ? { name: t.label || t.language || '', codec: t.audioCodec || '', channels: t.channelsCount || '', bitrate: t.audioBandwidth || 0 } : null,
            mode, speed: st.estimatedBandwidth || 0, speedFrom: r ? 'net' : 'default', speedAge: null, buffer: r ? Math.max(0, r.end - video.currentTime) / (video.playbackRate || 1) : 0,
            shown: this.currentQuality(), loading: 0, top: MAX_NOMINAL, why: mode === 'auto' ? 'shaka' : 'manual',
            // пороги самой Shaka: подняться и не опуститься
            need: this.qualities().map((q) => { const c = player.getConfiguration().abr, b = q.bandwidth || 0; return { id: q.id, bitrate: b, up: b / (c.bandwidthUpgradeTarget || 0.85), keep: b / (c.bandwidthDowngradeTarget || 0.95) }; }),
          };
        },
        async destroy() { const p = player; player = null; if (p) { try { await p.destroy(); } catch (e) { /* ignore */ } } },
        raw() { return player; },
      };
      function configFor(audio, m, first) {
        const cfg = {
          streaming: { bufferingGoal: first ? 3 : bufferGoal(), rebufferingGoal: 2, bufferBehind: 60 },
          abr: { restrictions: { maxWidth: m === 'auto' || m === 'best' ? ladderW(MAX_NOMINAL) : ladderW(m) } },
        };
        if (audio) cfg.preferredAudio = [{ language: audio }];
        if (m === 'auto') cfg.abr.enabled = true; else { cfg.abr.enabled = true; cfg.abr.defaultBandwidthEstimate = 1e9; }
        // navigator.connection перебивает начальную оценку, а его событие сбрасывает её
        if (m === 'auto') { cfg.abr.useNetworkInformation = false; cfg.abr.defaultBandwidthEstimate = netSpeed('shaka') * 0.8 || 8e6; }
        return cfg;
      }
      return eng;
    }
