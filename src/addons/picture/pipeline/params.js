//! один проход рендера и итоговые параметры шейдера
  // cut = [x, y, w, h]: рисовать только эту часть цели (видимую на экране, см. seenRect)
  function pass(enc, pipe, bg, target, ts, cut) {
    const desc = { colorAttachments: [].concat(target).map((t) => ({ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] })) };
    if (ts) desc.timestampWrites = ts;
    const p = enc.beginRenderPass(desc);
    p.setPipeline(pipe);
    p.setBindGroup(0, bg);
    if (cut) p.setScissorRect(...cut);
    p.draw(3);
    p.end();
  }

  // итоговые параметры шейдера = ползунки × автоподстройка
  function params() {
    const A = S.auto ? st.A : MANUAL;
    return {
      detail: S.detail / 100 * 1.5 * A.detailMul,
      shadowK: S.shadows / 100 * A.shadowMul,
      blackPt: S.auto ? A.blackPt * Math.min(1, S.detail / 40) : 0,
      sharp: S.sharp / 100 * A.sharpMul,
      debandThr: S.deband ? 0.010 * A.debandMul : 0,
      grain: S.grain / 100 * 0.08,
      chromaK: S.chroma ? S.chromaK / 100 : 0,
      vibr: S.vibr ? S.vibrance / 100 * 0.8 : 0,
      fine: S.fineOn && !st.eased.includes('fine') ? S.fine / 100 : 0,
      coarse: S.ml ? S.volume / 100 * 0.8 : 0,
      bgamma: S.tone ? S.bgamma / 100 : 0,
      bcontrast: S.tone ? S.bcontrast / 100 : 0,
      bsat: S.tone ? S.bsat / 100 : 0,
      scaler: scalerNow(),
      scalerK: scalerNow() ? S.scalerK / 100 : 0,
    };
  }

  // увеличивать нечего (видео не меньше экрана) — способ не действует; до первого кадра размер холста ещё не известен
  const scalerNow = () => (!st || !st.outW || st.outW > st.vw ? S.scaler | 0 : 0);
  // RAVU считается на кадр видео, а при плавности и отладке зон итоговый проход рисует другое: тогда и при нехватке мощности Lanczos
  const effScaler = (other) => (scalerNow() === 4 && (other || st.eased.includes('scaler')) ? 2 : scalerNow());

  // «всё по нулям»: ни один эффект не меняет картинку, база тоже нейтральна
  function isNeutral(P, dhOn) {
    const fx = P.detail <= 0 && P.shadowK <= 0 && P.blackPt <= 0 && P.vibr <= 0 && P.fine <= 0 && P.coarse <= 0 && P.sharp <= 0 && !dhOn;
    const base = P.scaler === 0 && P.bgamma === 0 && P.bcontrast === 0 && P.bsat === 0;
    return { fx, pass: fx && base && P.grain <= 0 && P.debandThr <= 0 && P.chromaK <= 0 };
  }
