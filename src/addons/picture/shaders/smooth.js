//! шейдеры плавности: кадр в очередь, нейросеть
  // ======================================================================
  // Плавность (интерполяция кадров): шейдеры
  // Цепочка vx считается на кадр видео, как раньше. Поток и маску пары соседних кадров считает нейросеть (net.js, rife-wgsl.js) на кадр видео,
  // а кадр между ними строится на кадр экрана и отдаётся итоговому проходу vx.
  // ======================================================================
  // обработанный кадр в очередь плавности (другой формат, поэтому проход, а не копия)
  const FS_FCOPY = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f { return textureLoad(src, vec2i(vin.pos.xy), 0); }`;

  // пара для сети (вход, решение, выход) и показ по её потоку и маске
  // ref = ширина основной сети: движение считается в её точках; fast = сдвиг за пару, с которого точка быстрая; GW, GH, GN: вход RIFE-Next
  const netPairSrc = ({ W, H, PW, PH, N, ref = W, fast, GW = 1, GH = 1, GN = 1 }, f16) => `${f16 ? 'enable f16;\n' : ''}alias T = ${f16 ? 'f16' : 'f32'};
const W = ${W}u; const H = ${H}u; const PW = ${PW}u; const PH = ${PH}u; const N = ${N}u;
const GW = ${GW}u; const GH = ${GH}u; const GN = ${GN}u;
const MOVE = ${(W / ref).toFixed(6)}; const FAST = ${(fast * W / ref).toFixed(6)};
/*@include ../shaders/smooth/net-pair.wgsl*/`;
  const FRC_BITE = 0.75;      // резкость выборки цвета в достроенных кадрах (см. wgslSharp)
  const FS_NET = /* wgsl */ `
${wgslSharp(FRC_BITE)}
/*@include ../shaders/smooth/still.wgsl*/
/*@include ../shaders/smooth/fs-net.wgsl*/`;
