//! обработчик звука в AudioWorklet: выравнивание громкости, лимитер, гашение скримеров (${…} подставляет JS)
const SUB = ${SUB_SAMPLES};
const BACK_S = 60;
class KpaNight extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate;
    const N = Math.max(16, Math.round(${LOOKAHEAD_MS} / 1000 * sr));
    this.N = N; this.C = N + 1;
    this.dL = new Float32Array(N); this.dR = new Float32Array(N);
    this.wi = 0; this.idx = 0;
    this.stH = this.mkStage(); this.stS = this.mkStage();
    this.env = 1e-9; this.gr = 0; this.mk = 0; this.lf = 0; this.ls = 1e-6;
    this.pl = Math.exp(-1 / (1.5 * sr));
    this.mkc = Math.exp(-1 / (0.05 * sr));
    this.relH = Math.exp(-1 / (0.06 * sr));
    this.relS = Math.exp(-1 / (0.35 * sr));
    this.pa = Math.exp(-1 / (0.01 * sr));
    this.cfg = { on: false, T: -30, R: 4, K: 10, lift: 0, vol: 0, att: 0.005, rel: 0.25, scOn: false, scH: 12, ceil: 0.891 };
    this.ca = Math.exp(-1 / (0.005 * sr)); this.cr = Math.exp(-1 / (0.25 * sr));
    this.mGr = 0; this.mLim = 0; this.mCnt = 0;
    // сколько громкости снимает выравнивание, дБ: столько же возвращаем. Копится с начала фильма (newFilm сбрасывает), дальше окно BACK_S
    this.pIn = 0; this.pOut = 0; this.cut = 0; this.heard = 0;
    this.N2 = 2 * N + 2; this.sil = 0; this.grT = 0; this.lin = 1;
    this.tL = new Float32Array(128); this.tR = new Float32Array(128);
    this.port.onmessage = (e) => {
      const c = this.cfg; const m = e.data || {};
      if (m.newFilm) { this.heard = 0; this.cut = 0; return; }
      for (const k in m) c[k] = m[k];
      this.ca = Math.exp(-1 / (Math.max(0.0005, c.att) * sr));
      this.cr = Math.exp(-1 / (Math.max(0.005, c.rel) * sr));
    };
  }
  // энергия до и после выравнивания без громкости плеера; тишина не в счёт. Первые секунды опираемся на обычную речь, −24 дБ
  learn(env, gr, n) {
    const c = this.cfg, p = env * Math.pow(10, -c.vol / 10);
    if (!c.on || p < 1e-5) return;
    if (!this.heard) {
      this.pIn = 0.004;
      this.pOut = this.pIn * Math.pow(10, Math.min(0, (c.T - c.vol + 24) * (1 - 1 / c.R)) / 10);
    }
    const sec = n / sampleRate, k = sec / Math.min(BACK_S, this.heard + 2);
    this.heard = Math.min(BACK_S, this.heard + sec);
    this.pIn += k * (p - this.pIn);
    this.pOut += k * (p * Math.pow(10, gr / 10) - this.pOut);
    this.cut = 10 * Math.log10(this.pIn / this.pOut);
  }
  // сглаженное «Громче» через n отсчётов, дБ: идёт вровень с добавкой mk
  liftAfter(n) { const k = Math.pow(this.mkc, n); return k * this.lf + (1 - k) * this.cfg.lift; }
  mkStage() {
    const N = this.N;
    return { rr: new Float64Array(N), dq: new Float64Array(N + 1), head: 0, tail: 0, avg: new Float64Array(N).fill(1), sum: N, gp: 1, run: 0, calm: false };
  }
  // Один шаг лимитера с упреждением: r — требуемое усиление для отсчёта, rel — коэффициент отпускания.
  // Усиление = среднее по окну N от минимума по окну N: гарантирует, что отсчёт, прошедший задержку N-1, не выше потолка.
  step(st, i, r, rel) {
    const N = this.N, C = this.C, rr = st.rr, dq = st.dq;
    rr[i % N] = r;
    while (st.tail > st.head && rr[dq[(st.tail - 1) % C] % N] >= r) st.tail--;
    dq[st.tail % C] = i; st.tail++;
    while (dq[st.head % C] <= i - N) st.head++;
    const mf = rr[dq[st.head % C] % N];
    const k = i % N;
    st.sum += mf - st.avg[k]; st.avg[k] = mf;
    const ga = st.sum / N;
    const g = ga < st.gp ? ga : st.gp + (ga - st.gp) * (1 - rel);
    st.gp = g;
    return g;
  }
  // Стадия лимитера «в покое»: последние 2N+2 шагов r === 1 (окно минимума и среднее целиком из единиц) и усиление вернулось к 1.
  // Тогда g === 1 и шаг можно не делать: состояние в точности такое, каким его оставил бы шаг. Выход из покоя при первом r < 1.
  step2(st, i, r, rel) {
    if (st.calm) {
      if (r === 1) return 1;
      st.calm = false; st.run = 0;
    }
    const g = this.step(st, i, r, rel);
    if (r === 1) {
      if (++st.run >= this.N2 && st.gp >= 0.99999) { st.calm = true; st.gp = 1; st.sum = this.N; }
    } else st.run = 0;
    return g;
  }
  // Тишина на входе (блок < −120 дБ, окно задержки уже пустое, env затух): ни одного отсчёта математики.
  // Всё состояние уходит по замкнутым формулам (степени коэффициентов за n отсчётов), выход нули.
  silent(n, oL, oR) {
    const c = this.cfg;
    for (let s = 0; s < n; s++) oL[s] = 0;
    if (oR !== oL) for (let s = 0; s < n; s++) oR[s] = 0;
    const pe = Math.pow(this.pa, n);
    this.env = this.env * pe < 1e-30 ? 0 : this.env * pe;
    const cn = Math.pow(this.cr, n);
    this.gr = this.gr * cn > -1e-12 ? 0 : this.gr * cn;          // цель 0, gr ≤ 0 → отпускание
    const mn = Math.pow(this.mkc, n), mkT = c.lift + (c.on ? this.cut : 0);
    this.mk = mn * this.mk + (1 - mn) * mkT;
    this.lf = this.liftAfter(n);
    this.grT = 0;
    this.lin = Math.pow(10, (this.gr + this.mk) / 20);
    for (const st of [this.stH, this.stS]) {
      if (!st.calm) {
        const rel = st === this.stH ? this.relH : this.relS;
        st.gp = 1 - (1 - st.gp) * Math.pow(rel, n);
        if (st.gp >= 0.99999) { st.calm = true; st.gp = 1; st.sum = this.N; }
      }
      st.run += n;
    }
    this.idx += n; this.sil += n;
    if (this.gr < this.mGr) this.mGr = this.gr;
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || !out.length) return true;
    const inp = inputs[0];
    const oL = out[0], oR = out[1] || out[0];
    const iL = inp && inp[0], iR = inp && (inp[1] || inp[0]);
    const n = oL.length, N = this.N, c = this.cfg;
    // быстрый выход на тишине
    if (this.sil >= this.N2 + n && this.env < 1e-12) {
      let m = 0;
      if (iL) for (let s = 0; s < n; s++) { const a = iL[s], b = iR[s]; const v = a < 0 ? -a : a, w = b < 0 ? -b : b; if (v > m) m = v; if (w > m) m = w; if (v !== v || w !== w) m = 1; }
      if (m < 1e-6) {
        this.silent(n, oL, oR);
        this.report(n);
        return true;
      }
    }
    // буферы очищенного входа
    if (this.tL.length < n) { this.tL = new Float32Array(n); this.tR = new Float32Array(n); }
    const tL = this.tL, tR = this.tR;
    const T = c.T, R = c.R, K = c.K, invR = 1 / R;
    const mkT = c.lift + (c.on ? this.cut : 0);
    const pa = this.pa, qa = 1 - this.pa, ca = this.ca, cr = this.cr, mkc = this.mkc;
    const ceilH = c.ceil * 0.999;
    let ceilS = 1e9;
    if (c.scOn) {
      const lsDb = 10 * Math.log10(this.ls + 1e-12);
      const cd = Math.min(-3, Math.max(-22, lsDb + c.scH));
      ceilS = Math.min(ceilH, Math.pow(10, cd / 20));
    }
    // всплески гасятся по звуку до «Громче»: порог и средняя громкость считаются без него, поэтому добавка не раскручивает сама себя
    // через возврат прижатого и не упирается в потолок всплесков; выше −1 дБ её держит пиковый лимитер
    this.lf = this.liftAfter(n);
    const up = Math.pow(10, this.lf / 20), cS = ceilS * up;
    const dL = this.dL, dR = this.dR, pl = this.pl, ql = 1 - this.pl;
    let env = this.env, gr = this.gr, mk = this.mk, mGr = this.mGr, ls = this.ls, wi = this.wi, minG = 1, grStart = this.grT, linA = this.lin, silN = 0, mAll = 0, soft = 0;
    // работа короткими отрезками по SUB отсчётов: log10/pow один раз на отрезок (цель выравнивания и усиление между отрезками линейно), всё остальное по отсчётам
    for (let s0 = 0; s0 < n; s0 += SUB) {
      const s1 = s0 + SUB < n ? s0 + SUB : n, L = s1 - s0;
      // огибающая по отсчётам, очистка входа
      let m = 0;
      for (let s = s0; s < s1; s++) {
        let xl = iL ? iL[s] : 0, xr = iR ? iR[s] : 0;
        if (!(xl === xl) || !(xr === xr) || xl > 1e6 || xl < -1e6 || xr > 1e6 || xr < -1e6) { xl = 0; xr = 0; }
        tL[s] = xl; tR[s] = xr;
        env = pa * env + qa * (0.5 * (xl * xl + xr * xr));
        const v = xl < 0 ? -xl : xl, w = xr < 0 ? -xr : xr;
        if (v > m) m = v; if (w > m) m = w;
      }
      if (m > mAll) mAll = m;
      // цель выравнивания в дБ по огибающей в конце отрезка
      let grEnd = 0;
      if (c.on) {
        const lv = 10 * Math.log10(env + 1e-12);
        const over = lv - T;
        let y = lv;
        if (2 * over < -K) y = lv;
        else if (2 * Math.abs(over) <= K) y = lv + (invR - 1) * (over + K / 2) * (over + K / 2) / (2 * K);
        else y = T + over * invR;
        grEnd = y - lv;
      }
      for (let s = 0; s < L; s++) {
        const grT = grStart + (grEnd - grStart) * ((s + 1) / L);
        const k = grT < gr ? ca : cr;
        gr = k * gr + (1 - k) * grT;
        mk = mkc * mk + (1 - mkc) * mkT;
        if (gr < mGr) mGr = gr;
      }
      grStart = grEnd;
      const linB = Math.pow(10, (gr + mk) / 20);
      for (let s = s0; s < s1; s++) {
        const lin = linA + (linB - linA) * ((s - s0 + 1) / L);
        const xl = tL[s] * lin, xr = tR[s] * lin;
        // средняя громкость для гашения скримеров (не учитываем тишину)
        const pp = 0.5 * (xl * xl + xr * xr) / (up * up);
        if (pp > 1e-7) ls = pl * ls + ql * pp;
        // лимитеры
        const pk = Math.max(Math.abs(xl), Math.abs(xr));
        const rH = pk > ceilH ? ceilH / pk : 1;
        const rS = pk > cS ? cS / pk : 1;
        const i = this.idx++;
        const gH = this.step2(this.stH, i, rH, this.relH);
        const gS = this.step2(this.stS, i, rS, this.relS);
        soft += gS * gS;
        // задержка на N-1 отсчётов
        dL[wi] = xl; dR[wi] = xr;
        const ri = (wi + 1) % N;
        const g = Math.min(gH, gS);   // берём сильнейший из двух: перемножение прижимало дважды, и громкое выходило тише тихого
        oL[s] = dL[ri] * g; if (oR !== oL) oR[s] = dR[ri] * g;
        wi = ri;
        if (g < minG) minG = g;
      }
      linA = linB;
    }
    this.env = env; this.gr = gr; this.mk = mk; this.mGr = mGr; this.ls = ls; this.wi = wi; this.grT = grStart; this.lin = linA;
    this.learn(env, gr + 10 * Math.log10(soft / n), n);
    this.sil = mAll < 1e-6 ? this.sil + n : 0;
    const gdb = 20 * Math.log10(minG);
    if (gdb < this.mLim) this.mLim = gdb;
    this.report(n);
    return true;
  }
  report(n) {
    this.mCnt += n;
    if (this.mCnt >= sampleRate * 0.1) {
      this.port.postMessage({ gr: this.mGr, lim: this.mLim, mk: this.mk });
      this.mGr = 0; this.mLim = 0; this.mCnt = 0;
    }
  }
}
registerProcessor('kpa-night', KpaNight);
