//! CS_FSTAT: статистика пары кадров и ворота доверия
@group(0) @binding(0) var fab: texture_2d<f32>;
@group(0) @binding(1) var ya: texture_2d<f32>;
@group(0) @binding(2) var yb: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> fst: array<f32, 16>;
struct SU { a: vec4f, d: vec4f, e: vec4f };   // a: шаг ячеек, чистота, хаос вкл; d: веса признаков доверия; e: их пороги (как в варпе)
@group(0) @binding(4) var<uniform> su: SU;
@group(0) @binding(5) var fbaT: texture_2d<f32>;
var<workgroup> smA: array<vec4f, 256>;
var<workgroup> smB: array<vec4f, 256>;
fn red(tid: u32) {
  for (var s = 128u; s > 0u; s = s >> 1u) {
    workgroupBarrier();
    if (tid < s) { smA[tid] += smA[tid + s]; smB[tid] += smB[tid + s]; }
  }
  workgroupBarrier();
}
@compute @workgroup_size(256) fn cs(@builtin(local_invocation_index) tid: u32) {
  let cd = vec2i(textureDimensions(fab));
  let n = cd.x * cd.y;
  var acc = vec4f(0.0);
  for (var k = i32(tid); k < n; k += 256) {
    let f = textureLoad(fab, vec2i(k % cd.x, k / cd.x), 0);
    acc += vec4f(f.x, f.y, 0.0, 1.0);
  }
  smA[tid] = acc;
  smB[tid] = vec4f(0.0);
  red(tid);
  let mean = smA[0].xy / max(smA[0].w, 1.0);
  workgroupBarrier();
  var a2 = vec4f(0.0);
  var b2 = vec4f(0.0);
  let d1 = vec2i(textureDimensions(ya));
  let stride = i32(su.a.x);
  for (var k = i32(tid); k < n; k += 256) {
    let cell = vec2i(k % cd.x, k / cd.x);
    let f = textureLoad(fab, cell, 0);
    let dv = length(f.xy - mean);
    let an = clamp((cell * stride + vec2i(stride / 2)) / 2, vec2i(0), d1 - vec2i(1));
    let za = abs(textureLoad(ya, an, 0).r - textureLoad(yb, an, 0).r);
    // «шероховатость»: соседние ячейки двигаются по-разному (край движущегося предмета); у проезда камеры поле гладкое
    let fr = textureLoad(fab, min(cell + vec2i(1, 0), cd - vec2i(1)), 0).xy;
    let fd = textureLoad(fab, min(cell + vec2i(0, 1), cd - vec2i(1)), 0).xy;
    let rough = max(length(f.xy - fr), length(f.xy - fd)) > 1.0 + 0.1 * length(f.xy);
    // несогласие потока вперёд и назад: по вектору пришли в ячейку, обратный поток там должен вернуть назад
    let dc = clamp(vec2i(floor((vec2f(cell * stride + vec2i(stride / 2)) + f.xy) / f32(stride))), vec2i(0), cd - vec2i(1));
    let bk = textureLoad(fbaT, dc, 0).xy;
    let incons = length(f.xy + bk) > 1.7 + 0.1 * length(f.xy);
    // оценка доли замаскированного по потоку: те же признаки и веса, что в варпе (без разницы цвета: она считается по пикселям)
    let vm = length(f.xy);
    let rg4 = max(max(length(textureLoad(fab, min(cell + vec2i(1, 0), cd - vec2i(1)), 0).xy - f.xy), length(textureLoad(fab, max(cell - vec2i(1, 0), vec2i(0)), 0).xy - f.xy)),
                  max(length(textureLoad(fab, min(cell + vec2i(0, 1), cd - vec2i(1)), 0).xy - f.xy), length(textureLoad(fab, max(cell - vec2i(0, 1), vec2i(0)), 0).xy - f.xy)));
    let cq = mix(1.0, 1.0 - smoothstep(su.e.x + 0.1 * vm, su.e.y + 0.1 * vm, length(f.xy + bk)), su.d.x) * mix(1.0, 1.0 - smoothstep(su.e.z + 0.1 * vm, su.e.w + 0.1 * vm, rg4), su.d.y);
    a2 += vec4f(dv, select(0.0, 1.0, rough), f.z, za);
    b2 += vec4f(select(0.0, 1.0, f.z > 0.06), 1.0 - cq, select(0.0, 1.0, incons), 0.0);
  }
  smA[tid] = a2;
  smB[tid] = b2;
  red(tid);
  if (tid == 0u) {
    let inv = 1.0 / f32(max(n, 1));
    let dev = smA[0].x * inv;
    let outl = smA[0].y * inv;
    let res = smA[0].z * inv;
    let zres = smA[0].w * inv;
    let low = smB[0].x * inv;
    let cut = (zres > 0.07 && res > 0.6 * zres) || res > 0.14;
    let g2 = select(1.0, 0.0, cut);
    let ratio = select(0.0, res / (zres + 0.001), zres > 0.01);
    let g1 = g2 * (1.0 - smoothstep(0.015, 0.05, outl)) * (1.0 - smoothstep(0.5, 0.8, ratio)) * (1.0 - smoothstep(0.05, 0.12, low));
    fst[0] = select(0.0, 1.0, cut);
    fst[1] = g2;
    fst[2] = g1;
    fst[3] = res;
    fst[4] = zres;
    fst[5] = outl;
    fst[6] = low;
    fst[7] = mean.x;
    fst[8] = mean.y;
    fst[9] = dev;
    // хаос: много «шероховатых» и слабых ячеек. Вверх быстро (0,55 за пару), вниз медленно (0,12): плавный уход в повтор и возврат с гистерезисом
    let raw = clamp(smoothstep(0.20, 0.55, low), 0.0, 1.0);
    var cst = fst[10];
    if (!cut) { cst = cst + select(0.12, 0.55, raw > cst) * (raw - cst); }
    fst[10] = cst;
    let c0 = mix(0.80, 0.30, su.a.y);
    fst[11] = select(0.0, smoothstep(c0, c0 + 0.30, cst), su.a.z > 0.5 && su.a.y > 0.01);
    fst[12] = smB[0].y * inv;
    fst[13] = smB[0].z * inv;
  }
}
