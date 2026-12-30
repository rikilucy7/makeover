//! чистка плёночного зерна: ресурсы на видео и порядок проходов. Итог (чистый кадр в размере видео) берёт главный шейдер вместо <video>
  // ---- чистка зерна ----------------------------------------------------------------------------------------------------------------------
  // Новый кадр: копия → поиск движения к прошлому чистому → слияние с ним → цвет → чистка по отпечатку зерна. Взгляда вперёд нет,
  // задержки показа тоже. Выключено: ни конвейеров, ни текстур; st.dg не создаётся.
  // «Пыль и царапины» (set.dust): показ отстаёт на кадр. Движение ищется следующий → текущий чистый и переворачивается (оно же поиск
  // следующего шага), следующий кадр подмешивается, пятна вырезаются. На паузе и после перемотки виден кадр, который стоит в <video>
  const dgWanted = (s) => !!(S.on && S.degrain && s && !s.eased.includes('degrain'));
  const dgMs = (s) => (dgWanted(s) && s.dg && s.dg.set ? s.dg.set.ms : 0);
  // крупнее 1080p: чистка идёт на кадре 1/2 (зерно скана там вдвое крупнее, ей этого хватает; втрое быстрее и меньше памяти)
  const dgBig = (w, h) => w > 2048 || h > 1200;

  function dgFree(s) {
    gpuTimerFree(s.dgT); s.dgT = null;
    const d = s.dg;
    if (!d) return;
    d.token++;
    dgDropSet(d);
    s.dg = null;
  }
  function dgDropSet(d) {
    if (d.set && d.set.dust) lagPublish(0);
    freeSet(d.set);
    d.set = null;
  }

  // набор на этот размер видео; пока собирается (и если не вышло), картинка идёт без чистки
  function dgFrame(s, dust) {
    const w = s.video.videoWidth, h = s.video.videoHeight, key = w + 'x' + h + (dust ? ' пыль' : '');
    const d = (s.dg ||= { set: null, want: '', token: 0, err: '' });
    if (d.set && d.set.key !== key) dgDropSet(d);
    if (d.want !== key) { d.want = key; d.err = ''; dgBuild(s, d, key, w, h, dust); }
    return d.set;
  }

  // все конвейеры чистки: по одному на устройство
  async function dgPipes(dust) {
    const f16 = gpu.f16;
    const src = {
      quarter: dgQuarterSrc, halve: dgHalveSrc, zero: () => dgUpSrc(0), same: () => dgUpSrc(1), up: () => dgUpSrc(2),
      smoothX: () => dgSmoothSrc(1, 0), smoothY: () => dgSmoothSrc(0, 1),
      cells: () => dgCellsSrc(false), cellsAgain: () => dgCellsSrc(true), around: dgAroundSrc, own: () => dgOwnSrc(3),
      warp: dgWarpSrc, bands: dgBandsSrc, stats: dgStatsSrc, winX: () => dgWindowSrc(0), winY: () => dgWindowSrc(1), merge: dgMergeSrc,
      tintIn: dgTintInSrc, tint: dgTintSrc,
      expand: () => dgExpandSrc('texture_external'), spectrum: () => dgSpectrumSrc(f16), learn: () => dgLearnSrc(f16), reduce: dgReduceSrc, tidy: () => dgTidySrc(f16), assemble: () => dgAssembleSrc(f16),
    };
    DG_LADDER.forEach(([lv, step, reach, r], i) => {
      const layers = Math.ceil((2 * reach + 1) ** 2 / 4);
      src['diff' + i] = () => dgSearchSrc(step, reach);
      src['pick' + i] = () => dgPickSrc(step, reach, r);
      src[`row${r}x${layers}`] = () => dgRowSrc(r, layers);
      // подсказка с прошлого кадра пробуется при входе на уровни 3 и 2
      if (lv <= 3 && DG_LADDER[i - 1][0] !== lv) {
        const scale = lv === 3 ? 0.5 : 1;
        src['hintDiff' + lv] = () => dgHintDiffSrc(scale);
        src['hintPick' + lv] = () => dgHintPickSrc(scale, r);
        src[`row${r}x1`] = () => dgRowSrc(r, 1);
      }
    });
    if (dust) {
      Object.assign(src, {
        warpA: () => dgWarpSrc(true), mergeA: () => dgMergeSrc(true), mirror: dgMirrorSrc, hit: dgHitSrc, growX: () => dgGrowSrc(1, 0), growY: () => dgGrowSrc(0, 1),
        ringX: dgRingXSrc, ringY: dgRingYSrc, decide: dgDecideSrc, cut: dgCutSrc, tidyD: () => dgTidySrc(f16, 0.7), assembleD: () => dgAssembleSrc(f16, true),
        expandT: () => dgExpandSrc('texture_2d<f32>'),
      });
    }
    const P = { copy: await csCopy('texture_external'), copyTex: await csCopy('texture_2d<f32>') };
    await Promise.all(Object.entries(src).map(async ([k, make]) => { P[k] = await csShared('dg ' + k, make); }));
    return P;
  }

  async function dgBuild(s, d, key, w, h, dust) {
    const token = ++d.token, { device, sampler } = gpu;
    const alive = () => st === s && !s.dead && s.dg === d && d.token === token;
    const big2 = dgBig(w, h);       // вполцены: ww × wh = размер, на котором идёт вся цепочка
    const ww = big2 ? w >> 1 : w, wh = big2 ? h >> 1 : h;
    // copies[i]: кадр в текстуры перед шагом lists[i]; after[i]: увеличение до полного после него. В них null = сам кадр <video>
    const set = { key, w, h, dust, res: [], copies: [[], []], lists: [], after: [[], []], i: 0, frames: 0, have: false, behind: false, sig: '', ms: 0 };
    let scoped = false;
    try {
      const P = await dgPipes(dust);
      if (!alive()) return;
      device.pushErrorScope('out-of-memory');
      device.pushErrorScope('validation');
      scoped = true;
      const keep = (x) => { set.res.push(x); return x; };
      const tex = ([tw, th], layers) => keep(device.createTexture({ size: [tw, th, layers || 1], format: 'rgba16float',
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING })).createView(layers ? { dimension: '2d-array' } : {});
      const buf = (size, usage = GPUBufferUsage.STORAGE) => ({ buffer: keep(device.createBuffer({ size, usage })) });
      // уровни пирамиды: 0 = кадр, дальше вдвое меньше с округлением вверх
      const size = [[ww, wh]];
      for (let l = 1; l <= 4; l++) size.push(size[l - 1].map((x) => Math.ceil(x / 2)));
      const bw = Math.floor(ww / 4) + 1, bh = Math.floor(wh / 4) + 1;
      const full = () => tex(size[0]), half = () => tex(size[1]);
      const u = buf(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      // исходные кадры: с пылью их два (показанный и следующий), без неё один
      const first = full(), raw = dust ? [first, full()] : [first, first];
      const state = [full(), full()], diff = full(), big = full(), out = full();
      const sA = half(), sC = half(), tA = half(), tC = half(), wA = half(), wC = half(), tintIn = half(), tint = half();
      const pyr = () => ({ 2: tex(size[2]), 3: tex(size[3]), 4: tex(size[4]) });
      const now = pyr(), ref = pyr();
      const levels = {};
      for (const l of [2, 3, 4]) {
        const layers = l === 4 ? 7 : 3;
        levels[l] = { f: tex(size[l]), g: tex(size[l]), tmp: tex(size[l]), a: tex(size[l], layers), b: tex(size[l], layers) };
      }
      const hint = tex(size[2]), coarse = size[2].map((x) => Math.ceil(x / DG_CELL)), cells = tex(coarse), wide = tex(coarse);
      // только для пыли: чистый без следующего кадра, разница со следующим, с ним, без пятен, маска, перевёрнутое поле
      const extra = dust ? { base: full(), ahead: full(), mixed: full(), shown: full(), mark: full(), back: tex(size[2]) } : null;
      const blockBytes = bw * bh * 64 * (gpu.f16 ? 2 : 4);
      const coef = buf(blockBytes), pix = buf(blockBytes);
      const hist = buf(4 * (64 * 256 + 1), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      const spec = buf(4 * 65, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
      const groups8 = ([dw, dh]) => [Math.ceil(dw / 8), Math.ceil(dh / 8)];
      const whole = big2 ? tex([w, h]) : null;
      const rawFull = dust && big2 ? [tex([w, h]), tex([w, h])] : null;
      Object.assign(set, { outView: whole || out, u: u.buffer, hist: hist.buffer, spec: spec.buffer });

      for (const i of [0, 1]) {
        const prev = state[i], next = state[1 - i], cur = raw[i], list = [];
        const step = (pipe, res, x, y) => list.push([pipe, bindOf(pipe, res), x, y]);
        const on = (pipe, res, at) => step(pipe, res, ...groups8(at));
        const pyramid = (from, to) => {
          on(P.quarter, [sampler, from, to[2]], size[2]);
          on(P.halve, [to[2], to[3]], size[3]);
          on(P.halve, [to[3], to[4]], size[4]);
        };
        // поле движения img → прошлый чистый (ref); результат в field, копия в hint ждёт следующего кадра
        const field = levels[2].g;
        const motion = (img) => {
          pyramid(img, now);
          let level = 0;
          DG_LADDER.forEach(([lv, stp, reach, r], n) => {
            const L = levels[lv], sz = size[lv], layers = Math.ceil((2 * reach + 1) ** 2 / 4);
            if (lv !== level) {
              const hinted = lv <= 3;
              if (!level) on(P.zero, [sampler, levels[3].f, L.f], sz);
              else on(P.up, [sampler, levels[level].f, hinted ? L.g : L.f], sz);
              if (hinted) {
                on(P['hintDiff' + lv], [sampler, now[lv], ref[lv], L.g, L.a, hint], sz);
                on(P[`row${r}x1`], [L.a, L.b], sz);
                on(P['hintPick' + lv], [L.b, L.g, L.f, sampler, hint, u], sz);
              }
              level = lv;
            }
            on(P['diff' + n], [sampler, now[lv], ref[lv], L.f, L.a], sz);
            on(P[`row${r}x${layers}`], [L.a, L.b], sz);
            on(P['pick' + n], [L.b, L.f, L.g], sz);
            on(P.smoothX, [L.g, L.tmp], sz);
            on(P.smoothY, [L.tmp, L.f], sz);
          });
          const L = levels[2];
          on(P.cells, [now[2], L.f, cells], coarse);
          on(P.around, [cells, wide], coarse);
          on(P.cellsAgain, [now[2], L.f, cells, sampler, wide], coarse);
          on(P.around, [cells, wide], coarse);
          on(P.hintDiff2, [sampler, now[2], ref[2], L.f, L.a, wide], size[2]);
          on(P.row3x1, [L.a, L.b], size[2]);
          on(P.own, [L.b, L.f, field, sampler, wide], size[2]);
          on(P.same, [sampler, field, hint], size[2]);
        };
        // сдвинуть from по полю flow на кадр base и смешать с ним там, где они совпадают
        const blend = (warp, merge, base, from, flow, delta, to) => {
          on(warp, [sampler, base, from, flow, u, delta], size[0]);
          on(P.bands, [sampler, delta, big], size[0]);
          on(P.stats, [delta, big, sA, sC], size[1]);
          on(P.winX, [sA, sC, tA, tC], size[1]);
          on(P.winY, [tA, tC, wA, wC], size[1]);
          on(merge, [sampler, base, delta, big, wA, wC, u, to], size[0]);
        };
        let shown = next, counted = next;
        if (!dust) {
          motion(cur);
          blend(P.warp, P.merge, cur, prev, field, diff, next);
          pyramid(next, ref);                       // к следующему кадру
        } else {
          const { base, ahead, mixed, mark, back } = extra, nxt = raw[1 - i];
          blend(P.warp, P.merge, cur, prev, field, diff, base);     // поле найдено на прошлом шаге
          pyramid(base, ref);
          motion(nxt);
          on(P.mirror, [sampler, field, back], size[2]);
          blend(P.warpA, P.mergeA, base, nxt, back, ahead, mixed);
          // пятна: big и out здесь свободны (out пишется последним), половинные sA и sC тоже
          on(P.hit, [cur, base, diff, ahead, big], size[0]);
          on(P.growX, [big, out], size[0]);
          on(P.growY, [out, mark], size[0]);
          on(P.ringX, [big, mark, sA], size[1]);
          on(P.ringY, [sA, sC], size[1]);
          on(P.decide, [sampler, big, sC, out], size[0]);
          on(P.growX, [out, big], size[0]);
          on(P.growY, [big, mark], size[0]);
          on(P.cut, [cur, base, diff, ahead, mixed, mark, next, extra.shown], size[0]);
          shown = extra.shown;
          counted = base;
        }
        on(P.tintIn, [shown, tintIn], size[1]);
        on(P.tint, [tintIn, tint], size[1]);
        const groups = (n) => Math.ceil(n / DG_PER_GROUP);
        step(P.spectrum, [shown, coef], groups(bw), bh);
        step(P.learn, [cur, counted, hist], groups(Math.ceil(bw / 2)), Math.ceil(bh / 2));
        step(P.reduce, [hist, spec], 1, 1);
        step(dust ? P.tidyD : P.tidy, [coef, spec, counted, pix], groups(bw), bh);
        on(dust ? P.assembleD : P.assemble, [pix, shown, cur, tint, sampler, u, out], size[0]);     // всегда последним: его (и увеличение) повторяют на паузе
        set.lists.push(list);

        const copy = (pipe, from, to, at) => set.copies[i].push([pipe, [sampler, from, to], ...groups8(at)]);
        const into = raw[1 - i];
        if (rawFull) { copy(P.copy, null, rawFull[1 - i], [w, h]); copy(P.copyTex, rawFull[1 - i], into, size[0]); }
        else copy(P.copy, null, into, size[0]);       // выборка в размер вдвое меньше = среднее 2×2
        if (whole) set.after[i].push([rawFull ? P.expandT : P.expand, [sampler, rawFull && rawFull[i], out, cur, whole], ...groups8([w, h])]);
      }
      const bad = [await device.popErrorScope(), await device.popErrorScope()];
      scoped = false;
      const err = bad[0] || bad[1];
      if (err) throw err;
      if (!alive()) return freeSet(set);
      d.set = set;
      syncUi();
      kick();
    } catch (e) {
      if (scoped) { device.popErrorScope(); device.popErrorScope(); }
      freeSet(set);
      if (!alive()) return;
      console.warn('[vx] чистка зерна', e);
      d.err = typeof GPUOutOfMemoryError === 'function' && e instanceof GPUOutOfMemoryError ? 'не хватило памяти видеокарты' : String((e && e.message) || e).slice(0, 160);
      syncUi();
      kick();
    }
  }

  // новый кадр = новый шаг накопления; перерисовка на паузе берёт готовый (и пересобирает вывод, если сменили силу или шторку).
  // С пылью на паузе делается ещё один шаг с тем же кадром: показ догоняет <video>
  function dgEncode(enc, s, set, ext, newFrame) {
    const flush = set.behind && s.video.paused;
    const step = newFrame || !set.have || flush, sig = S.degrainK + (S.split ? '|' : '');
    if (!step && set.sig === sig) return;
    const { device } = gpu;
    set.sig = sig;
    const fresh = !set.have;
    const i = step ? set.i : 1 - set.i;
    if (step) {
      set.frames = fresh ? 0 : set.frames + 1;      // 0 = сброс: прошлого нет
      if (fresh) device.queue.writeBuffer(set.spec, 0, new Float32Array(65));
      set.have = true;
      set.i ^= 1;
      set.behind = set.dust && !fresh && !flush;
      enc.clearBuffer(set.hist);
      if (set.dust) lagPublish(s.fi);               // звук ждёт картинку тем же мостом, что и при «Плавности»
    }
    // на первом кадре после сброса поле движения ещё случайное: подсказкой оно годится только со второго.
    // С пылью первые два шага показывают один и тот же первый кадр
    device.queue.writeBuffer(set.u, 0, new Float32Array([set.frames < (set.dust ? 2 : 1) ? 1 : 0, set.frames > 1 ? 1 : 0, S.degrainK / 100, S.split ? 1 : 0]));
    timedPass(enc, step && gpu.ts ? (s.dgT ||= gpuTimer()) : null, (cp) => {
      const run = (passes) => {
        for (const [pipe, res, x, y] of passes) {
          cp.setPipeline(pipe);
          cp.setBindGroup(0, Array.isArray(res) ? bindOf(pipe, res.map((r) => r || ext)) : res);
          cp.dispatchWorkgroups(x, y);
        }
      };
      if (step) {
        run(set.copies[i]);
        if (fresh && set.dust) run(set.copies[1 - i]);      // показанный и следующий: один и тот же кадр
      }
      run(step ? set.lists[i] : set.lists[i].slice(-1));
      run(set.after[i]);
    }, (ms) => { set.ms = set.ms ? set.ms * 0.8 + ms * 0.2 : ms; });
    if (set.behind && s.video.paused) kick();       // кадр пришёл уже после паузы
  }

  // строка в панели ✦; '' = сказать нечего
  function dgStatus() {
    if (!st || !S.on || !S.degrain || st.eased.includes('degrain')) return '';
    const d = st.dg, dust = st.dustWhy ? '. «Пыль и царапины» не работают: ' + st.dustWhy : '';
    if (d && d.err) return 'Чистка зерна не работает: ' + d.err;
    if (!d || !d.set) return 'Чистка зерна готовится…';
    return 'Чистка зерна: ' + (d.set.ms ? msText(d.set.ms) + ' на кадр' : 'работает') + dust;
  }
