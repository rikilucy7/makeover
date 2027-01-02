//! «Авто»: разбор кадра на сетке анализа (1080p: 480×270, 4K так же: размер фильтров привязан к кадру, а не к точкам)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> cell: vec4f;          // 1 / размер сетки
@group(0) @binding(3) var baseT: texture_2d<f32>;        // основа (a1, b1, a2, b2)
@group(0) @binding(4) var nearT: texture_2d<f32>;        // b = яркость вокруг (σ 48 точек кадра)
fn px(uv: vec2f) -> vec3f { return clamp(textureSampleBaseClampToEdge(src, samp, uv).rgb, vec3f(0.0), vec3f(1.0)); }

// 16 точек клетки: x = среднее и разброс яркости в стопах, средняя линейная и гамма-яркость; второй выход: средний цвет
struct Ana { @location(0) x: vec4f, @location(1) rgb: vec4f };
@fragment fn ana(vin: VO) -> Ana {
  var sx = 0.0;
  var sxx = 0.0;
  var sy = 0.0;
  var rgb = vec3f(0.0);
  for (var j = 0; j < 4; j++) {
    for (var i = 0; i < 4; i++) {
      let c = px(vin.uv + ((vec2f(f32(i), f32(j)) + 0.5) * 0.25 - 0.5) * cell.xy);
      let y = luma(toLin(c));
      let x = log2(y + EPS);
      sx += x;
      sxx += x * x;
      sy += y;
      rgb += c;
    }
  }
  let m = sx / 16.0;
  rgb /= 16.0;
  var o: Ana;
  o.x = vec4f(m, max(sxx / 16.0 - m * m, 0.0), sy / 16.0, luma(rgb));
  o.rgb = vec4f(rgb, 1.0);
  return o;
}

// r = квадрат мелкой детали (кадр минус основа) в клетке, g = насколько клетка похожа на маленький яркий источник
@fragment fn mixed(vin: VO) -> @location(0) vec4f {
  let b = textureSampleLevel(baseT, samp, vin.uv, 0.0);
  let near = textureSampleLevel(nearT, samp, vin.uv, 0.0).b;
  var sx = 0.0;
  var sxx = 0.0;
  var w = 0.0;
  for (var j = 0; j < 4; j++) {
    for (var i = 0; i < 4; i++) {
      let c = px(vin.uv + ((vec2f(f32(i), f32(j)) + 0.5) * 0.25 - 0.5) * cell.xy);
      let x = log2(luma(toLin(c)) + EPS);
      let y = luma(c);
      sx += x;
      sxx += x * x;
      w += smoothstep(0.86, 0.95, y) * smoothstep(0.18, 0.4, y - near);
    }
  }
  let m = sx / 16.0;
  let d = (1.0 - b.x) * m - b.y;
  return vec4f((1.0 - b.x) * (1.0 - b.x) * max(sxx / 16.0 - m * m, 0.0) + d * d, w / 16.0, 0.0, 1.0);
}
