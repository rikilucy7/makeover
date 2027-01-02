//! плавность: уточнение потока сети по полным кадрам пары (correct.wgsl)
  const FIX_SRC = /* wgsl */ `
/*@include ../shaders/smooth/still.wgsl*/
/*@include ../shaders/smooth/correct.wgsl*/`;

  let fixMade = null;      // { device, pipes }: конвейеры общие для всех размеров сети
  function fixPipes(device) {
    if (fixMade?.device !== device) {
      const module = device.createShaderModule({ code: FIX_SRC });
      const names = ['shrink', 'fit', 'apply'];
      fixMade = { device, pipes: Promise.all(names.map((entryPoint) => device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } })))
        .then((made) => Object.fromEntries(names.map((n, i) => [n, made[i]]))) };
    }
    return fixMade.pipes;
  }

  // карты уточнения под кадры pw×ph (T и buf: создатели ресурсов очереди). Кадр шире ~1920 уточняется в уменьшенном размере
  function fixRes(pw, ph, T, buf) {
    const k = Math.max(1, Math.round(pw / 1920));
    const base = [Math.ceil(pw / k), Math.ceil(ph / k)];
    const level = (s) => base.map((v) => Math.ceil(v / s));
    const map = ([w, h]) => T(w, h, GPUTextureUsage.STORAGE_BINDING);
    const cells = (s) => map(level(s).map((v) => Math.ceil(v / 4)));
    const luma = [0.2126, 0.7152, 0.0722, 0], r = [1, 0, 0, 0], g = [0, 1, 0, 0];
    const uniform = (size, step, limit, ka, kb) => {
      const b = buf(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      gpu.device.queue.writeBuffer(b, 0, new Float32Array([...size, step, limit, ...ka, ...kb]));
      return { buffer: b };
    };
    return {
      base, half: map(level(2)), quarter: map(level(4)), m4: cells(4), m2: cells(2), none: T(1, 1),
      toHalf: uniform(base, k, 0, luma, luma), toQuarter: uniform(level(2), 1, 0, r, g),
      u4: uniform(base, 4, 3, r, g), u2: uniform(base, 2, 1.5, r, g),
    };
  }

  // проходы пары после сети: raw = поток сети, flow = куда положить уточнённый, netH = высота кадра сети
  function fixPass(ps, device, sampler, pipes, fix, { a, b, raw, flow, mask, verdict, netH }) {
    const view = (t) => t.createView();
    const run = (name, res, [w, h]) => {
      const pipe = pipes[name];
      ps.setPipeline(pipe);
      ps.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: Object.entries(res).map(([binding, resource]) => ({ binding: +binding, resource })) }));
      ps.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
    };
    const A = view(a), B = view(b), half = view(fix.half), quarter = view(fix.quarter), none = view(fix.none);
    const shrink = (srcA, srcB, dst, u) => run('shrink', { 0: sampler, 1: srcA, 2: srcB, 6: view(dst), 7: verdict, 8: u }, [dst.width, dst.height]);
    shrink(A, B, fix.half, fix.toHalf);
    shrink(half, half, fix.quarter, fix.toQuarter);
    const fit = (pair, old4, dst, u) => run('fit', { 0: sampler, 1: pair, 3: view(raw), 4: old4, 6: view(dst), 7: verdict, 8: u }, [dst.width, dst.height]);
    const coarse = 5 * fix.base[1] >= 9 * netH;      // шаг на 1/4 помогает, только когда кадр заметно больше кадра сети
    if (coarse) fit(quarter, none, fix.m4, fix.u4);
    const m4 = coarse ? view(fix.m4) : none;
    fit(half, m4, fix.m2, fix.u2);
    run('apply', { 0: sampler, 1: A, 2: B, 3: view(raw), 4: m4, 5: view(fix.m2), 6: view(flow), 7: verdict, 8: fix.u2, 9: view(mask) }, [flow.width, flow.height]);
  }
