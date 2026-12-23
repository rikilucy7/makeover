//! FS_XCOMP: сборка слоя света (линейный, кадр 1/4) (${…} подставляет JS)
${XU}
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var u1t: texture_2d<f32>;
@group(0) @binding(2) var u2t: texture_2d<f32>;
@group(0) @binding(3) var dirt: texture_2d<f32>;
@group(0) @binding(4) var skt: texture_2d<f32>;    // полосы (линейный свет, вес по ядру)
@group(0) @binding(5) var agt: texture_2d<f32>;
@group(0) @binding(6) var xst: texture_2d<f32>;
@group(0) @binding(7) var xrt: texture_2d<f32>;
@group(0) @binding(8) var<uniform> u: XU;
@group(0) @binding(9) var hwt: texture_2d<f32>;   // окружение блоков: в альфе плотность тонких перепадов (текст, субтитры)
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  var o = vec3f(0.0);
  if (u.a.x > 0.0) { o += textureSampleLevel(u1t, samp, uv, 0.0).rgb * u.a.x; }
  if (u.a.y > 0.0) {
    // яркость ∝ энергии ядра (площадь пересвета), мягкий потолок: ниже ~0,5 почти линейно, выше плавно к 1,4 (вместо прежнего ×70 до плато)
    let s = textureSampleLevel(skt, samp, uv, 0.0).rgb * (u.a.y * 18.0);
    let m = max(s.r, max(s.g, s.b));
    let kn = 1.4 * (1.0 - exp(-m / 1.4)) / max(m, 1e-4);
    let sk = s * kn;
    o += mix(sk, vec3f(0.55, 0.75, 1.0) * (m * kn), 0.3);
  }
  if (u.a.w > 0.0) { o += max(textureSampleLevel(agt, samp, uv, 0.0).rgb - textureSampleLevel(xst, samp, uv, 0.0).rgb, vec3f(0.0)) * u.a.w; }
  if (u.b.x > 0.0) {
    let w = textureSampleLevel(u2t, samp, uv, 0.0).rgb;
    let wl = max(w.r, max(w.g, w.b));
    o += w * textureSampleLevel(dirt, samp, uv, 0.0).r * smoothstep(0.30, 1.10, wl) * u.b.x;
  }
  if (u.b.y > 0.0) { o += textureSampleLevel(xrt, samp, uv, 0.0).rgb * u.b.y; }
  // текст и субтитры не трогаем: поверх них свет не добавляется
  o *= 1.0 - smoothstep(0.004, 0.02, textureSampleLevel(hwt, samp, uv, 0.0).a);
  return vec4f(o, 1.0);
}
