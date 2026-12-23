//! FS_FINAL: Итог: приведение кадра в разрешении обработки к размеру экрана (билинейно, Catmull-Rom или Lanczos-2), зерно и линия шторки
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> p: P;

// Эти константы подменяются при сборке шейдера (finalPipe). 0 = родная билинейка (так видео показывает и сам браузер)
const SCALER: f32 = 0.0;
const HDR: bool = false;
//@HDR_FN

fn lz(x: f32) -> f32 {
  let a = max(abs(x), 1e-4);
  return select(0.0, sin(3.14159265 * a) / (3.14159265 * a) * (sin(1.57079633 * a) / (1.57079633 * a)), a < 2.0);
}
fn wts(f: f32, kind: f32) -> vec4f {
  if (kind < 1.5) {
    let f2 = f * f;
    let f3 = f2 * f;
    return vec4f(-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1.0, -1.5 * f3 + 2.0 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2);
  }
  let w = vec4f(lz(1.0 + f), lz(f), lz(1.0 - f), lz(2.0 - f));
  return w / (w.x + w.y + w.z + w.w);
}
fn tx(uv: vec2f) -> vec3f { return textureSampleLevel(tex, samp, uv, 0.0).rgb; }
fn scaled(uv: vec2f) -> vec3f {
  if (SCALER < 0.5) { return tx(uv); }
  let ws = vec2f(textureDimensions(tex));
  let pos = uv * ws - vec2f(0.5);
  let i = floor(pos);
  let f = pos - i;
  let wx = wts(f.x, SCALER);
  let wy = wts(f.y, SCALER);
  let ax = wx.z / (wx.y + wx.z);
  let ay = wy.z / (wy.y + wy.z);
  let x0 = (i.x - 0.5) / ws.x;
  let x1 = (i.x + ax + 0.5) / ws.x;
  let x2 = (i.x + 2.5) / ws.x;
  let y0 = (i.y - 0.5) / ws.y;
  let y1 = (i.y + ay + 0.5) / ws.y;
  let y2 = (i.y + 2.5) / ws.y;
  let cx = vec3f(wx.x, wx.y + wx.z, wx.w);
  let cy = vec3f(wy.x, wy.y + wy.z, wy.w);
  let r0 = tx(vec2f(x0, y0)) * cx.x + tx(vec2f(x1, y0)) * cx.y + tx(vec2f(x2, y0)) * cx.z;
  let r1 = tx(vec2f(x0, y1)) * cx.x + tx(vec2f(x1, y1)) * cx.y + tx(vec2f(x2, y1)) * cx.z;
  let r2 = tx(vec2f(x0, y2)) * cx.x + tx(vec2f(x1, y2)) * cx.y + tx(vec2f(x2, y2)) * cx.z;
  let k = r0 * cy.x + r1 * cy.y + r2 * cy.z;
  return mix(tx(uv), k, p.scl.y);
}

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  if (p.split > 0.0 && abs(vin.pos.x - p.split * p.scl.z) < 1.0) { return vec4f(0.85, 0.85, 0.85, 1.0); }
  let uv = vin.uv * (vec2f(1.0) + p.hdr5.zw);   // доля пикселя, на которую целый холст отличается от места картинки в <video>
  let c = scaled(uv);
  let left = uv.x < p.split;
  if (left && !(HDR && p.hdr.w > 0.5)) { return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0); }
  if (HDR) {
    let hiE = toSrgb(vec3f(p.hdr.y)).x;
    // слева (шторка) остаётся обычный SDR-кадр; справа блики поднимаются выше белой точки
    let o = hdrLift(clamp(c, vec3f(0.0), vec3f(1.0)), uv, left);
    if (p.hdr2.x > 0.5 && !left) { return vec4f(o, 1.0); }
    return vec4f(addGrain(o, vin.pos.xy, p.grain, p.frame, hiE), 1.0);
  }
  return vec4f(addGrain(c, vin.pos.xy, p.grain, p.frame, 1.0), 1.0);
}
