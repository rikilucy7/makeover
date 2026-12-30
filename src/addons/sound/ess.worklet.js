//! обработчик звука в AudioWorklet: смягчение свистящих «с» и «ш» (моно, без задержки)
// Свист узнаём не по громкости, а по соотношению: верх (от 4,5 кГц) рядом с недавней громкостью самого голоса (200–3000 Гц).
// Прижимается только верх и только на время звука. Выстрел и удар поднимают и низ, поэтому не трогаются; ровный шум (дождь, ветер)
// не трогается, потому что не выделяется над собственным средним.
const ESS_STEP = 8;                      // раз в столько отсчётов считаем усиление и коэффициенты полки
class KpaEss extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate, k = (sec) => 1 - Math.exp(-ESS_STEP / (sec * sr));
    this.cfg = { on: false, cap: -12, max: 8 };
    this.hi = this.band(4500); this.lo = this.band(200); this.top = this.band(3000);
    this.f = Math.tan(Math.PI * 4500 / sr);
    this.k = { hUp: k(0.001), hDown: k(0.012), vUp: k(0.005), vDown: k(0.5), slow: k(1.5), down: k(0.0015), back: k(0.03) };
    this.h = this.v = 1e-9; this.bg = -90; this.gr = 0;
    this.s1 = this.s2 = 0; this.low = 0; this.cnt = 0;
    this.shelf(0);
    this.port.onmessage = (e) => Object.assign(this.cfg, e.data);
  }
  // фильтр с переменным состоянием: после step() в .hp и .lp верх и низ
  band(f) { const g = Math.tan(Math.PI * f / sampleRate), a = 1 / (1 + g * (g + Math.SQRT2)); return { g, a, s1: 0, s2: 0, hp: 0, lp: 0 }; }
  step(b, x) {
    b.hp = (x - (b.g + Math.SQRT2) * b.s1 - b.s2) * b.a;
    const bp = b.g * b.hp + b.s1;
    b.s1 = b.g * b.hp + bp;
    b.lp = b.g * bp + b.s2;
    b.s2 = b.g * bp + b.lp;
  }
  // верхняя полка на db дБ; при 0 выход равен входу
  shelf(db) {
    const A = Math.pow(10, db / 40), g = this.f * Math.sqrt(A), k = Math.SQRT2;
    this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    this.m0 = A * A; this.m1 = k * (1 - A) * A; this.m2 = 1 - A * A;
  }
  process(inputs, outputs) {
    const x = inputs[0][0], y = outputs[0][0], c = this.cfg, k = this.k;
    if (!y) return true;
    if (!x) { y.fill(0); return true; }
    if (!c.on && this.gr > -0.01) {
      y.set(x); this.gr = 0;
      return true;
    }
    for (let i = 0; i < x.length; i += ESS_STEP) {
      let eh = 0, ev = 0;
      const n = Math.min(i + ESS_STEP, x.length);
      for (let s = i; s < n; s++) {
        this.step(this.hi, x[s]); this.step(this.lo, x[s]); this.step(this.top, this.lo.hp);
        eh += this.hi.hp * this.hi.hp; ev += this.top.lp * this.top.lp;
      }
      eh /= n - i; ev /= n - i;
      this.h += (eh > this.h ? k.hUp : k.hDown) * (eh - this.h);
      this.v += (ev > this.v ? k.vUp : k.vDown) * (ev - this.v);
      const h = 10 * Math.log10(this.h + 1e-12), over = Math.min(h - 10 * Math.log10(this.v + 1e-12) - c.cap, h - this.bg - 8);
      this.bg += k.slow * (h - this.bg);
      const want = c.on && h > -60 && over > 0 ? -Math.min(c.max, over) : 0;
      this.gr += (want < this.gr ? k.down : k.back) * (want - this.gr);
      this.shelf(this.gr);
      for (let s = i; s < n; s++) {
        const v3 = x[s] - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
        this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
        y[s] = this.m0 * x[s] + this.m1 * v1 + this.m2 * v2;
      }
      if (this.gr < this.low) this.low = this.gr;
    }
    this.cnt += x.length;
    if (this.cnt >= sampleRate * 0.25) { this.port.postMessage(this.low); this.cnt = 0; this.low = 0; }
    return true;
  }
}
registerProcessor('kpa-ess', KpaEss);
