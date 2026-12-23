//! шейдеры Adaptive Sharpen (bacondither, BSD), два прохода
  // 6б. Adaptive Sharpen (bacondither), порт без изменения алгоритма, версия 2018-04-14.
  //
  // Copyright (c) 2015-2018, bacondither
  // All rights reserved.
  //
  // Redistribution and use in source and binary forms, with or without
  // modification, are permitted provided that the following conditions
  // are met:
  // 1. Redistributions of source code must retain the above copyright
  //    notice, this list of conditions and the following disclaimer
  //    in this position and unchanged.
  // 2. Redistributions in binary form must reproduce the above copyright
  //    notice, this list of conditions and the following disclaimer in the
  //    documentation and/or other materials provided with the distribution.
  //
  // THIS SOFTWARE IS PROVIDED BY THE AUTHORS ``AS IS'' AND ANY EXPRESS OR
  // IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
  // OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
  // IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT,
  // INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT
  // NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
  // DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
  // THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
  // (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
  // THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
  //
  // Что изменено относительно оригинала: два прохода сохранены (карта границ отдельно), карта хранит (яркость, граница)
  // без смещения a_offset; границы текстуры берутся с зажимом; добавлено ослабление на коже; curve_height берётся
  // из ползунка «Резкость». Зерно и шторка вынесены в итоговый проход (7), здесь только резкость в разрешении обработки.
  // Проход 1: яркость CtL и граница edge*c_comp для каждого пикселя
  const FS_AEDGE = /* wgsl */ `
/*@include ../shaders/picture/fs-aedge.wgsl*/`;

  // Проход 2: сама резкость. WGSL собирается из JS с полностью развёрнутыми циклами: индексация массивов по переменной
  // в шейдере уходит в память потока (на M4 это +15 мс), со скалярами всё живёт в регистрах.
  const FS_ADAPT = (() => {
    const N = 25;
    const OFS = [[0, 0], [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, -2], [-2, 0], [2, 0], [0, 2],
      [0, 3], [1, 2], [-1, 2], [3, 0], [2, 1], [2, -1], [-3, 0], [-2, 1], [-2, -1], [0, -3], [1, -2], [-1, -2]];
    const range = (n) => Array.from({ length: n }, (_, i) => i);
    // mdiff(a,b,c,d,e,f,g) из оригинала
    const md = (a, b, c, d, e, f, g) => `(abs(l${g} - l${a}) + abs(l${g} - l${b}) + abs(l${g} - l${c}) + abs(l${g} - l${d}) + 0.5 * (abs(l${g} - l${e}) + abs(l${g} - l${f})))`;
    const softIf = (a, b, c) => `softIf(e${a}, e${b}, e${c}, maxedge)`;
    const W = [ // [индекс веса, аргументы mdiff, какой dW]
      [0, [24, 21, 2, 4, 9, 10, 1], 'y'], [2, [23, 18, 5, 2, 9, 11, 3], 'y'], [5, [4, 20, 15, 7, 10, 12, 6], 'y'], [7, [5, 7, 17, 14, 12, 11, 8], 'y'],
      [8, [2, 24, 23, 22, 1, 3, 9], 'z'], [9, [20, 19, 21, 4, 1, 6, 10], 'z'], [10, [17, 5, 18, 16, 3, 8, 11], 'z'], [11, [13, 15, 7, 14, 6, 8, 12], 'z'],
    ];
    const lines = [];
    lines.push(...range(N).map((i) => `  let v${i} = textureLoad(aeT, clamp(q + vec2i(${OFS[i][0]}, ${OFS[i][1]}), vec2i(0), sz), 0).rg;`));
    lines.push(...range(N).map((i) => `  var l${i} = v${i}.x;\n  let e${i} = v${i}.y;`));
    lines.push(`  let cEdge = e0;`);
    lines.push(`  let maxedge = max(max(max(max(e1, e2), max(e3, e4)), max(max(e5, e6), max(e7, e8))), max(max(max(e9, e10), max(e11, e12)), e0));`);
    lines.push(`  let sbe = ${softIf(2, 9, 22)} * ${softIf(7, 12, 13)} + ${softIf(4, 10, 19)} * ${softIf(5, 11, 16)}
          + ${softIf(1, 24, 21)} * ${softIf(8, 14, 17)} + ${softIf(3, 23, 18)} * ${softIf(6, 20, 15)};`);
    lines.push(`  let cs = mix(vec2f(L_compr_low, D_compr_low), vec2f(L_compr_high, D_compr_high), smoothstep(2.0, 3.1, sbe));`);
    lines.push(`  let c0Y = ctl(c0);`);
    lines.push(`  let W1 = vec3f(0.5, 1.0, 1.41421356237);
  let W2 = vec3f(0.86602540378, 1.0, 0.54772255751);
  let dW = pow(mix(W1, W2, smoothstep(dW_lothr, dW_hithr, cEdge)), vec3f(2.0));`);
    lines.push(`  let mdiffC0 = 0.02 + 3.0 * (abs(l0 - l2) + abs(l0 - l4) + abs(l0 - l5) + abs(l0 - l7) + 0.25 * (abs(l0 - l1) + abs(l0 - l3) + abs(l0 - l6) + abs(l0 - l8)));`);
    for (const [i, args, k] of W) lines.push(`  var w${i} = min(mdiffC0 / max(${md(...args)}, 1e-6), dW.${k});`);
    for (const i of [1, 3, 4, 6]) lines.push(`  let w${i} = dW.x;`);
    lines.push(`  w0 = (max(max((w8 + w9) / 4.0, w0), 0.25) + w0) / 2.0;
  w2 = (max(max((w8 + w10) / 4.0, w2), 0.25) + w2) / 2.0;
  w5 = (max(max((w9 + w11) / 4.0, w5), 0.25) + w5) / 2.0;
  w7 = (max(max((w10 + w11) / 4.0, w7), 0.25) + w7) / 2.0;`);
    for (let i = 0; i < 12; i++) {
      lines.push(`  let t${i} = saturate((e${i + 1} - 0.01) / (lowthr_mxw - 0.01));
  let lt${i} = t${i} * t${i} * (2.97 - 1.98 * t${i}) + 0.01;
  let wl${i} = w${i} * lt${i};`);
    }
    lines.push(`  let negSum = ${range(12).map((i) => `pow(l${i + 1} + 0.06, 2.4) * wl${i}`).join(' + ')};`);
    lines.push(`  let weightsum = ${range(12).map((i) => `wl${i}`).join(' + ')};`);
    lines.push(`  let lowthrsum = (${range(12).map((i) => `lt${i}`).join(' + ')}) / 12.0;`);
    lines.push(`  let negLaplace = pow(abs(negSum / weightsum), 1.0 / 2.4) - 0.06;`);
    lines.push(`  let sharpenVal = curveHeight / (curveHeight * curveslope * pow(abs(cEdge), 3.5) + 0.625);
  var sharpdiff = (c0Y - negLaplace) * (lowthrsum * sharpenVal + 0.01);
  sharpdiff *= 1.0 - 0.6 * skin;`);
    // частичная сортировка (ближайшие минимум и максимум)
    const cmpMinMax = (a, b) => `  { let t = l${a}; l${a} = min(l${a}, l${b}); l${b} = max(t, l${b}); }`;
    for (let i = 0; i < 3; i++) {
      for (let j = i; j < 24 - i; j += 2) lines.push(cmpMinMax(j, j + 1));
      for (let jj = 24 - i; jj > i; jj -= 2) {
        lines.push(cmpMinMax(i, jj));
        lines.push(`  { let t = l${24 - i}; l${24 - i} = max(l${24 - i}, l${jj - 1}); l${jj - 1} = min(t, l${jj - 1}); }`);
      }
    }
    return /* wgsl */ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var aeT: texture_2d<f32>;
@group(0) @binding(2) var<uniform> p: P;

const L_overshoot = 0.003;
const L_compr_low = 0.167;
const L_compr_high = 0.334;
const D_overshoot = 0.009;
const D_compr_low = 0.25;
const D_compr_high = 0.5;
const scale_lim = 0.1;
const scale_cs = 0.056;
const curveslope = 0.5;
const dW_lothr = 0.3;
const dW_hithr = 0.8;
const lowthr_mxw = 0.1;
const pm_p = 0.7;

fn softIf(a: f32, b: f32, c: f32, maxedge: f32) -> f32 { return saturate((a + b + c + 0.056) / (abs(maxedge) + 0.03) - 0.85); }
fn softLim(v: f32, s: f32) -> f32 {
  let e = exp(2.0 * min(abs(v), s * 24.0) / s);
  return (e - 1.0) / (e + 1.0) * s;
}
fn wpmean(a: f32, b: f32, w: f32) -> f32 { return pow(w * pow(abs(a), pm_p) + abs(1.0 - w) * pow(abs(b), pm_p), 1.0 / pm_p); }
fn ctl(c: vec3f) -> f32 { return sqrt(dot(vec3f(0.2558, 0.6511, 0.0931), clamp(c * abs(c), vec3f(0.0), vec3f(1.0)))); }

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let m = textureLoad(tex, q, 0);
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return vec4f(m.rgb, 1.0); }
  let c0 = clamp(m.rgb, vec3f(0.0), vec3f(1.0));
  if (p.sharp <= 0.001) { return vec4f(c0, 1.0); }
  let curveHeight = p.sharp * 2.8;   // ползунок 30% ≈ 0.84 (дефолт оригинала 1.0), 100% ≈ 2.8
  let skin = m.a;
  let sz = vec2i(textureDimensions(aeT)) - vec2i(1);
${lines.join('\n')}

  // Calculate tanh scale factors
  let nmax = (max(l22 + l23 * 2.0, c0Y * 3.0) + l24) / 4.0;
  let nmin = (min(l2 + l1 * 2.0, c0Y * 3.0) + l0) / 4.0;
  let minDist = min(abs(nmax - c0Y), abs(c0Y - nmin));
  var posScale = minDist + min(L_overshoot, 1.0001 - minDist - c0Y);
  var negScale = minDist + min(D_overshoot, 0.0001 + c0Y - minDist);
  posScale = min(posScale, scale_lim * (1.0 - scale_cs) + posScale * scale_cs);
  negScale = min(negScale, scale_lim * (1.0 - scale_cs) + negScale * scale_cs);

  // Soft limited anti-ringing with tanh, wpmean to control compression slope
  sharpdiff = wpmean(max(sharpdiff, 0.0), softLim(max(sharpdiff, 0.0), posScale), cs.x)
            - wpmean(min(sharpdiff, 0.0), softLim(min(sharpdiff, 0.0), negScale), cs.y);

  // Compensate for saturation loss/gain while making pixels brighter/darker
  let sharpdiffLim = saturate(c0Y + sharpdiff) - c0Y;
  let satmul = (c0Y + max(sharpdiffLim * 0.9, sharpdiffLim) * 1.03 + 0.03) / (c0Y + 0.03);
  let res = vec3f(c0Y + (sharpdiffLim * 3.0 + sharpdiff) / 4.0) + (c0 - vec3f(c0Y)) * satmul;
  return vec4f(res, 1.0);
}`;
  })();
