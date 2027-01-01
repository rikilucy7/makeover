//! шейдеры сети чёткости: свёртки по блокам, выбор кусков, сборка добавки, правка главного и итогового проходов
  // ---- шейдеры ----------------------------------------------------------------------------------------------------------------------------
  // Всё считается по блокам 8×8 точек кадра: список блоков лежит в буфере (x | y << 16), dispatch косвенный. Карты слоёв — массивы текстур
  // rgba16float во весь кадр (слой массива = 4 канала).
  const SR_LUMA = 'vec3f(0.2126, 0.7152, 0.0722)';
  const SR_TILE = 64;                       // кусок, точек кадра (8×8 блоков)
  // атлас: запас вокруг куска не меньше поля зрения сети (7 точек); место в атласе = кусок + два запаса
  const SR_HALO = 8, SR_PATCH = SR_TILE + 2 * SR_HALO;

  // вес сети в точке кадра at: 0 вне выбранных кусков, к краю куска плавно. Тот же расчёт в сборке добавки и в проходах, что ей следуют
  const srWeightSrc = (tw, cols, rows) => `
fn srNb(x: i32, y: i32, own: f32) -> f32 {
  if (x < 0 || y < 0 || x >= i32(${cols}) || y >= i32(${rows})) { return own; }
  return ${tw}[u32(y) * u32(${cols}) + u32(x)];
}
// к краю куска вес сходится к среднему с соседом, а если сосед не считается, к нулю
fn srEdge(own: f32, other: f32, d: f32) -> f32 {
  let at = select(0.0, 0.5 * (own + other), other > 0.001);
  return mix(at, own, smoothstep(0.0, 16.0, d));
}
fn srWeight(at: vec2f) -> f32 {
  let t = clamp(vec2i(at / ${SR_TILE}.0), vec2i(0), vec2i(i32(${cols}), i32(${rows})) - 1);
  let lp = at - vec2f(t) * ${SR_TILE}.0;
  let own = ${tw}[u32(t.y) * u32(${cols}) + u32(t.x)];
  if (own <= 0.0) { return 0.0; }
  let wx = min(srEdge(own, srNb(t.x - 1, t.y, own), lp.x), srEdge(own, srNb(t.x + 1, t.y, own), ${SR_TILE}.0 - lp.x));
  let wy = min(srEdge(own, srNb(t.x, t.y - 1, own), lp.y), srEdge(own, srNb(t.x, t.y + 1, own), ${SR_TILE}.0 - lp.y));
  return min(wx, wy);
}`;

  // резкость рядом с сетью слабее только там, где работает сеть: поверх готовой резкости подмешиваем кадр без неё
  const srSharpSrc = () => `
struct SRU { a: vec4f, b: vec4f, c: vec4f };
@group(0) @binding(0) var mid: texture_2d<f32>;
@group(0) @binding(1) var<uniform> sru: SRU;
@group(0) @binding(2) var<storage, read> tw: array<f32>;
${srWeightSrc('tw', 'sru.b.x', 'sru.b.y')}
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[i], 0.0, 1.0);
}
@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let uv = pos.xy / vec2f(textureDimensions(mid));
  var a = 0.0;
  if (uv.x >= sru.a.y) { a = (1.0 - sru.c.x) * srWeight(uv * sru.b.zw); }
  return vec4f(textureLoad(mid, vec2i(pos.xy), 0).rgb, a);
}`;

  // атлас: раздать выбранным кускам места и составить список всех их блоков (один поток, кусков не больше SR_CAPS)
  const srAssignSrc = () => `${SR_SU}
@group(0) @binding(0) var<uniform> su: SU;
@group(0) @binding(1) var<storage, read> tw: array<f32>;
@group(0) @binding(2) var<storage, read_write> org: array<vec2i>;
@group(0) @binding(3) var<storage, read_write> args: array<u32>;
@group(0) @binding(4) var<storage, read_write> list: array<u32>;
@group(0) @binding(5) var<uniform> at: vec4u;          // мест по x, всего мест
@compute @workgroup_size(1) fn main() {
  org[0] = vec2i(i32(su.vw), i32(su.vh));
  var n = 0u;
  let B = ${SR_PATCH / 8}u;
  for (var t = 0u; t < su.cols * su.rows && n < at.y; t++) {
    if (tw[t] <= 0.001) { continue; }
    org[1u + n] = vec2i(i32(t % su.cols), i32(t / su.cols)) * ${SR_TILE} - vec2i(${SR_HALO});
    for (var j = 0u; j < B * B; j++) { list[n * B * B + j] = ((n % at.x) * B + j % B) | (((n / at.x) * B + j / B) << 16u); }
    n++;
  }
  args[0] = n * B * B;
}`;

  // свёртка: ci групп на входе, NO групп выхода с номера o0, 2×2 точки на поток. src: 'y' | 'map'
  // atlas: карты хранят не кадр, а только выбранные куски с запасом; org[1 + номер] = где кусок лежит в кадре, org[0] = размер кадра
  function srConvSrc(f16, n, src, o0, NO, atlas, tex) {
    const GI = src === 'map' ? Math.ceil(n.ci / 4) : 1, GO = Math.ceil(n.co / 4), K = n.k, R = (K - 1) >> 1;
    const o = [];
    if (f16) o.push('enable f16;');
    o.push(`alias T = ${f16 ? 'f16' : 'f32'};`);
    o.push('@group(0) @binding(0) var<storage, read> w: array<vec4<T>>;');
    o.push('@group(0) @binding(1) var<storage, read> list: array<u32>;');
    o.push(`@group(0) @binding(2) var src: ${src === 'map' ? 'texture_2d_array<f32>' : tex ? 'texture_2d<f32>' : 'texture_external'};`);
    o.push('@group(0) @binding(3) var dst: texture_storage_2d_array<rgba16float, write>;');
    if (atlas) o.push('@group(0) @binding(4) var<storage, read> org: array<vec2i>;');
    o.push('@compute @workgroup_size(4, 4) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) li: vec3u) {');
    o.push('  let b = list[wg.x];');
    o.push('  let base = vec2i(i32(b & 0xffffu), i32(b >> 16u)) * 8 + vec2i(li.xy) * 2;');
    o.push('  let dim = vec2i(textureDimensions(src));');
    o.push('  let hi = dim - vec2i(1);');
    if (atlas) {
      o.push(`  let pc = base / ${SR_PATCH};`);
      o.push(`  let off = org[1 + pc.y * (i32(textureDimensions(dst).x) / ${SR_PATCH}) + pc.x] - pc * ${SR_PATCH};`);
    }
    for (let p = 0; p < 4; p++) for (let q = 0; q < NO; q++) o.push(`  var a${p}_${q} = w[${o0 + q}u];`);
    o.push(`  for (var i = 0; i < ${GI}; i++) {`);
    const S = K + 1;                        // отсчётов по стороне на 2×2 выхода
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const at = `base + vec2i(${x - R}, ${y - R})`;
      const from = atlas && src !== 'map' ? `${at} + off` : at;
      let e = src === 'map' ? `textureLoad(src, clamp(${at}, ${atlas ? 'max(-off, vec2i(0)), min(org[0] - vec2i(1) - off, hi)' : 'vec2i(0), hi'}), i, 0)`
        : `clamp(textureLoad(src, clamp(${from}, vec2i(0), ${atlas ? 'org[0] - vec2i(1)' : 'hi'})${tex ? ', 0' : ''}), vec4f(0.0), vec4f(1.0))`;
      if (src === 'y') e = `vec4f(dot(${e}.rgb, ${SR_LUMA}), 0.0, 0.0, 0.0)`;
      o.push(`    let t${y}_${x} = vec4<T>(${e});`);
    }
    for (let q = 0; q < NO; q++) for (let ky = 0; ky < K; ky++) for (let kx = 0; kx < K; kx++) {
      o.push(`    { let j = ${GO}u + (u32(i) * ${GO}u + ${o0 + q}u) * ${K * K * 4}u + ${(ky * K + kx) * 4}u;`);
      o.push('      let m = mat4x4<T>(w[j], w[j + 1u], w[j + 2u], w[j + 3u]);');
      for (let p = 0; p < 4; p++) o.push(`      a${p}_${q} += m * t${ky + (p >> 1)}_${kx + (p & 1)};`);
      o.push('    }');
    }
    o.push('  }');
    o.push('  let odim = vec2i(textureDimensions(dst));');
    const act = (v) => (n.act === 'relu' ? `max(${v}, vec4<T>(0.0))` : v);
    for (let p = 0; p < 4; p++) {
      o.push(`  { let q = base + vec2i(${p & 1}, ${p >> 1});`);
      o.push('    if (all(q < odim)) {');
      for (let q = 0; q < NO; q++) o.push(`      textureStore(dst, q, ${o0 + q}, vec4f(${act(`a${p}_${q}`)}));`);
      o.push('    } }');
    }
    o.push('}');
    return o.join('\n');
  }

  const SR_SU = `
struct SU { cols: u32, rows: u32, vw: u32, vh: u32, K: u32, hard: u32, bw: u32, bh: u32, seen: vec4f };`;

  // признаки куска: группа на кусок, поток на клетку 8×8, 4 точки в клетке. Отсчёт с углом между точками = среднее 2×2 (зерно тише)
  const srStatSrc = () => `${SR_SU}
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> su: SU;
@group(0) @binding(3) var<storage, read> st: array<vec4f>;           // st[0].x = шумовой порог прошлого кадра
@group(0) @binding(4) var<storage, read_write> prev: array<f32>;
@group(0) @binding(5) var<storage, read_write> tstat: array<vec4f>;
var<workgroup> wa: array<vec4f, 64>;
var<workgroup> wb: array<f32, 64>;
fn smp(p: vec2f) -> vec3f { return textureSampleBaseClampToEdge(src, samp, p / vec2f(f32(su.vw), f32(su.vh))).rgb; }
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) li: vec3u, @builtin(local_invocation_index) n: u32) {
  let t = wg.y * su.cols + wg.x;
  let th = clamp(2.5 * st[0].x + 0.012, 0.012, 0.06);
  var energy = 0.0;
  var count = 0.0;
  var fine = 0.0;
  var skin = 0.0;
  var mean = 0.0;
  for (var k = 0u; k < 4u; k++) {
    let p = vec2f(wg.xy * ${SR_TILE}u + li.xy * 8u + vec2u(k & 1u, k >> 1u) * 4u) + vec2f(1.0);
    let c = smp(p);
    let y = dot(c, ${SR_LUMA});
    let d = vec2f(dot(smp(p + vec2f(2.0, 0.0)), ${SR_LUMA}) - y, dot(smp(p + vec2f(0.0, 2.0)), ${SR_LUMA}) - y);
    let a = abs(d);
    let e = max(a - vec2f(th), vec2f(0.0));
    energy += dot(e, e);
    count += f32(a.x > th) + f32(a.y > th);
    fine += a.x + a.y;
    mean += y;
    // кожа по цветности: красный выше зелёного, зелёный не ниже синего, не в тенях и не в белом
    skin += f32(c.r > c.g * 1.08 && c.g >= c.b * 0.95 && c.r - c.b > 0.06 && c.r - c.b < 0.5 && y > 0.18 && y < 0.85);
  }
  mean = mean * 0.25;
  let was = prev[t * 64u + n];
  prev[t * 64u + n] = mean;
  wa[n] = vec4f(energy, count, fine, skin);
  wb[n] = abs(mean - was);
  workgroupBarrier();
  if (n == 0u) {
    var s = vec4f(0.0);
    var m = 0.0;
    for (var i = 0u; i < 64u; i++) { s += wa[i]; m += wb[i]; }
    let N = 512.0;                                 // 64 клетки × 4 точки × 2 направления
    let motion = m / 64.0;
    var score = sqrt(s.x / N) * (1.0 + 0.6 * s.y / N) * (1.0 + 0.3 * s.w / 256.0);
    let ctr = (vec2f(wg.xy) + vec2f(0.5)) * ${SR_TILE}.0 / vec2f(f32(su.vw), f32(su.vh)) - vec2f(0.5);
    score *= 1.0 + 0.2 * exp(-dot(ctr, ctr) * 8.0);
    score *= 1.0 - 0.6 * smoothstep(0.03, 0.12, motion);
    // за краем видимого (увеличенный кадр) считать незачем
    let a = vec2f(wg.xy) * ${SR_TILE}.0;
    if (a.x >= su.seen.z || a.y >= su.seen.w || a.x + ${SR_TILE}.0 <= su.seen.x || a.y + ${SR_TILE}.0 <= su.seen.y) { score = 0.0; }
    tstat[t] = vec4f(score, motion, s.z / N, 0.0);
  }
}`;

  // выбор: одна задача на все куски (их не больше ~500). st[0] = (шумовой порог, кусков в работе, выбрано, склейка), st[1 + t] = (оценка, вес, выбран, 0)
  const srSelectSrc = () => `${SR_SU}
@group(0) @binding(0) var<uniform> su: SU;
@group(0) @binding(1) var<storage, read> tstat: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> st: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> tw: array<f32>;
var<private> hist: array<u32, 256>;
var<private> fh: array<u32, 64>;
fn bucket(p: f32) -> u32 { return u32(clamp((log2(max(p, 1e-6)) + 10.0) * 25.0, 0.0, 255.0)); }
@compute @workgroup_size(1) fn main() {
  let N = su.cols * su.rows;
  var motion = 0.0;
  for (var t = 0u; t < N; t++) { motion += tstat[t].y; fh[u32(min(63.0, tstat[t].z * 1000.0))] += 1u; }
  let cut = (su.hard & 1u) != 0u || motion / f32(N) > 0.11;
  let strict = (su.hard & 2u) != 0u;          // кусков не больше K: выбывший гаснет сразу
  // шумовой порог = 15-й перцентиль средней мелкой разности по кускам
  var acc = 0u;
  var floorV = 0.0;
  for (var i = 0u; i < 64u; i++) { acc += fh[i]; if (acc * 100u >= N * 15u) { floorV = (f32(i) + 0.5) / 1000.0; break; } }
  var top = 0.0;
  for (var t = 0u; t < N; t++) {
    var s = st[1u + t];
    s.x = select(mix(s.x, tstat[t].x, 0.3), tstat[t].x, cut);
    if (cut) { s.z = 0.0; s.y = 0.0; }
    st[1u + t] = s;
    top = max(top, s.x);
  }
  // пол: плоское и размытое не берём никогда, даже если доля большая
  let low = max(0.006, 0.12 * top);
  for (var t = 0u; t < N; t++) {
    let s = st[1u + t];
    if (s.x > low) { hist[bucket(s.x * (1.0 + 0.3 * s.z))] += 1u; }
  }
  var th = 0;
  var sum = 0u;
  var room = 0u;
  for (var b = 255; b >= 0; b--) {
    let c = hist[u32(b)];
    if (sum + c >= su.K) { th = b; room = su.K - sum; break; }
    sum += c;
    if (b == 0) { th = -1; }
  }
  var live = 0u;
  var sel = 0u;
  for (var t = 0u; t < N; t++) {
    var s = st[1u + t];
    var on = false;
    if (s.x > low) {
      let b = i32(bucket(s.x * (1.0 + 0.3 * s.z)));
      if (b > th) { on = true; } else if (b == th && room > 0u) { on = true; room -= 1u; }
    }
    // вес: плавно внутрь и ещё плавнее наружу; на склейке сразу
    s.y = select(select(max(0.0, s.y - 0.17), 0.0, strict), select(min(1.0, s.y + 0.34), 1.0, cut), on);
    s.z = f32(on);
    st[1u + t] = s;
    tw[t] = s.y;
    if (s.y > 0.001) { live += 1u; }
    if (on) { sel += 1u; }
  }
  st[0] = vec4f(floorV, f32(live), f32(sel), f32(cut));
}`;

  // списки блоков по уровням: уровень L = блоки не дальше L блоков от работающего куска. args[3L] = сколько блоков уровня L
  const srBlocksSrc = (maxLevel) => `${SR_SU}
@group(0) @binding(0) var<uniform> su: SU;
@group(0) @binding(1) var<storage, read> tw: array<f32>;
@group(0) @binding(2) var<storage, read_write> args: array<atomic<u32>>;
${[0, 1, 2, 3].slice(0, maxLevel + 1).map((l) => `@group(0) @binding(${3 + l}) var<storage, read_write> l${l}: array<u32>;`).join('\n')}
fn on(bx: i32, by: i32) -> bool {
  if (bx < 0 || by < 0 || bx >= i32(su.bw) || by >= i32(su.bh)) { return false; }
  return tw[u32(by / 8) * su.cols + u32(bx / 8)] > 0.001;
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let n = g.x;
  if (n >= su.bw * su.bh) { return; }
  let bx = i32(n % su.bw);
  let by = i32(n / su.bw);
  var d = ${maxLevel + 1};
  for (var y = -${maxLevel}; y <= ${maxLevel}; y++) {
    for (var x = -${maxLevel}; x <= ${maxLevel}; x++) {
      if (on(bx + x, by + y)) { d = min(d, max(abs(x), abs(y))); }
    }
  }
  let e = u32(bx) | (u32(by) << 16u);
${[0, 1, 2, 3].slice(0, maxLevel + 1).map((l) => `  if (d <= ${l}) { l${l}[atomicAdd(&args[${l * 3}], 1u)] = e; }`).join('\n')}
}`;

  // добавка к яркости из выхода сети, с мягким краем кусков. low: средняя добавка каждого блока 8×8, её вычитает главный проход
  const srFinishSrc = (atlas) => `${SR_SU}
@group(0) @binding(0) var<uniform> su: SU;
@group(0) @binding(1) var<storage, read> list: array<u32>;
@group(0) @binding(2) var<storage, read> tw: array<f32>;
@group(0) @binding(3) var net: texture_2d_array<f32>;
@group(0) @binding(4) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(5) var low: texture_storage_2d<rgba16float, write>;
var<workgroup> part: array<vec2f, 64>;
${atlas ? '@group(0) @binding(7) var<storage, read> org: array<vec2i>;' : ''}
${srWeightSrc('tw', 'su.cols', 'su.rows')}
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) li: vec3u, @builtin(local_invocation_index) n: u32) {
  let e = list[wg.x];
  let m = vec2i(vec2u(e & 0xffffu, e >> 16u) * 8u + li.xy);       // место в картах сети
${atlas ? `  let pc = m / ${SR_PATCH};
  let lp = m - pc * ${SR_PATCH};
  let inner = all(lp >= vec2i(${SR_HALO})) && all(lp < vec2i(${SR_HALO + SR_TILE}));     // запас куска в кадр не идёт (блок целиком)
  let q = org[1 + pc.y * (i32(textureDimensions(net).x) / ${SR_PATCH}) + pc.x] + lp;` : `  let inner = true;
  let q = m;`}
  part[n] = vec2f(0.0);
  if (inner && all(q < vec2i(textureDimensions(dst)))) {
    let v = textureLoad(net, m, 0, 0) * srWeight(vec2f(q) + vec2f(0.5));
    textureStore(dst, q, v);
    part[n] = vec2f(dot(v, vec4f(0.25)), 1.0);
  }
  workgroupBarrier();
  if (n == 0u) {
    var s = vec2f(0.0);
    for (var i = 0u; i < 64u; i++) { s += part[i]; }
    if (s.y > 0.0) { textureStore(low, q / 8, vec4f(s.x / s.y)); }
  }
}`;

  // ---- правка главного и итогового проходов ------------------------------------------------------------------------------------------------
  const SR_U = `
struct SRU { a: vec4f, b: vec4f, c: vec4f };   // a: сила, левее этой доли ширины без сети, рамки кусков, черта «до/после»; b: кусков по x и y, размер кадра; c.x: доля резкости в кусках
`;
  // главный проход видит кадр уже с поправкой сети (среднее 4 подточек = то, что выразимо в размере видео)
  function srPatchMain(src) {
    src = rep1(src, '@group(0) @binding(5) var big: texture_2d<f32>;', '@group(0) @binding(5) var big: texture_2d<f32>;\n@group(0) @binding(10) var srT: texture_2d<f32>;\n@group(0) @binding(11) var<uniform> sru: SRU;\n@group(0) @binding(17) var srLow: texture_2d<f32>;' + SR_U);
    return rep1(src, 'fn px(uv: vec2f) -> vec3f { return textureSampleBaseClampToEdge(src, samp, uv).rgb; }', `fn px(uv: vec2f) -> vec3f {
  let c = textureSampleBaseClampToEdge(src, samp, uv).rgb;
  if (uv.x < sru.a.y) { return c; }
  return c + vec3f((dot(textureSampleLevel(srT, samp, uv, 0.0), vec4f(0.25)) - srShift(uv)) * sru.a.x);
}
// веса сети темнят кадр (до полууровня, тем сильнее, чем светлее): снимаем местное среднее добавки.
// Средние блоков 8×8, четыре билинейные выборки на полтекселя = шатёр 3×3
fn srShift(uv: vec2f) -> f32 {
  let dim = vec2f(textureDimensions(srLow));
  let t = uv * sru.b.zw / (8.0 * dim);
  let h = vec2f(0.5, -0.5) / dim;
  return 0.25 * (textureSampleLevel(srLow, samp, t - h.xx, 0.0).x + textureSampleLevel(srLow, samp, t + h.xx, 0.0).x
    + textureSampleLevel(srLow, samp, t + h.xy, 0.0).x + textureSampleLevel(srLow, samp, t + h.yx, 0.0).x);
}`);
  }
  // итоговый проход добавляет мелочь в пределах точки кадра (то, что есть только у ×2): сетка 2× из четырёх каналов минус её среднее
  function srPatchFinal(src) {
    src = rep1(src, '//@HDR_FN', `//@HDR_FN
@group(0) @binding(11) var srT: texture_2d<f32>;
@group(0) @binding(12) var<uniform> sru: SRU;
@group(0) @binding(13) var<storage, read> srTw: array<f32>;${SR_U}
${srWeightSrc('srTw', 'sru.b.x', 'sru.b.y')}
// в кусках основа = билинейная (сеть обучена добавлять к ней), вне кусков = выбранное увеличение, на краю смесь
fn srW(uv: vec2f) -> f32 {
  if (uv.x < sru.a.y) { return 0.0; }
  return srWeight(uv * sru.b.zw) * sru.a.x;
}
fn srAt(h: vec2i, dim: vec2i) -> f32 {
  let c = clamp(h, vec2i(0), dim * 2 - vec2i(1));
  return textureLoad(srT, c >> vec2u(1u), 0)[u32((c.y & 1) * 2 + (c.x & 1))];
}
fn srHigh(uv: vec2f) -> f32 {
  if (uv.x < sru.a.y) { return 0.0; }
  let dim = vec2i(textureDimensions(srT));
  let q = uv * vec2f(dim) * 2.0 - vec2f(0.5);
  let i = vec2i(floor(q));
  let f = q - floor(q);
  let hi = mix(mix(srAt(i, dim), srAt(i + vec2i(1, 0), dim), f.x), mix(srAt(i + vec2i(0, 1), dim), srAt(i + vec2i(1, 1), dim), f.x), f.y);
  return (hi - dot(textureSampleLevel(srT, samp, uv, 0.0), vec4f(0.25))) * sru.a.x;
}`);
    src = rep1(src, '  let c = scaled(uv);', '  let c = mix(scaled(uv), tx(uv), srW(uv)) + vec3f(srHigh(uv));');
    src = rep1(src, '@fragment fn fs(vin: VO) -> @location(0) vec4f {', 'fn srBase(vin: VO) -> vec4f {');
    return src + `
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  var o = srBase(vin);
  let uv = vin.uv * (vec2f(1.0) + p.hdr5.zw);
  if (sru.a.w > 0.5 && abs(vin.pos.x - sru.a.y * p.scl.z) < 1.0) { return vec4f(1.0, 0.75, 0.2, 1.0); }
  if (sru.a.z > 0.5) {                        // «Показать куски»: тонкая рамка снаружи работающих кусков, внутри картинка не тронута
    let at = uv * sru.b.zw;
    let t = vec2i(at / ${SR_TILE}.0);
    let n = vec2i(sru.b.xy);
    if (all(t < n) && srTw[t.y * n.x + t.x] <= 0.001) {
      let m = at - vec2f(t) * ${SR_TILE}.0;
      let line = 1.5 * sru.b.z / p.scl.z;
      let lo = vec2i(select(0, -1, m.x < line), select(0, -1, m.y < line));
      let hi = vec2i(select(0, 1, m.x > ${SR_TILE}.0 - line), select(0, 1, m.y > ${SR_TILE}.0 - line));
      var w = 0.0;
      for (var y = lo.y; y <= hi.y; y++) {
        for (var x = lo.x; x <= hi.x; x++) {
          let k = t + vec2i(x, y);
          if (all(k >= vec2i(0)) && all(k < n)) { w = max(w, srTw[k.y * n.x + k.x]); }
        }
      }
      if (w > 0.001) { o = vec4f(mix(o.rgb, vec3f(0.2, 1.0, 0.4), 0.35 + 0.6 * w), 1.0); }
    }
  }
  return o;
}`;
  }
