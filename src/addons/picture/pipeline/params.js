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

  // P.style: стиль «Экстра» поверх всей цепочки, какой бы она ни была
  function params() {
    const P = tune();
    P.style = xtStylePick();
    return P;
  }
  // итоговые параметры шейдера = ползунки × автоподстройка, сверху «Экстра»; при «Авто» всё это заменяет проявка (look/)
  function tune() {
    const A = S.auto ? st.A : MANUAL;
    const P = {
      detail: S.detail / 100 * 1.5 * A.detailMul,
      shadowK: S.shadows / 100 * A.shadowMul,
      blackPt: S.auto ? st.A.blackPt * Math.min(1, S.detail / 40) : 0,
      sharp: S.sharp / 100 * A.sharpMul,
      debandThr: 0.010 * A.debandMul,
      grain: S.grain / 100 * 0.08,
      chromaK: 1,                                  // чёткий цвет; готовому кадру сетей не нужен (render.js)
      vibr: S.vibrance / 100 * 0.8,
      coarse: S.volume / 100 * 0.8,
      bgamma: S.bgamma / 100,
      bcontrast: S.bcontrast / 100,
      bsat: S.bsat / 100,
      scaler: scalerNow(),
    };
    return LOOK.on() ? LOOK.params(P) : extraParams(P);
  }

  // увеличивать нечего (видео не меньше экрана) — способ не действует; до первого кадра размер холста ещё не известен
  const scalerNow = () => (!st || !st.outW || st.outW > st.vw ? S.scaler | 0 : 0);
  // RAVU считается на кадр видео, а при плавности итоговый проход рисует другое: тогда и при нехватке мощности Lanczos
  const effScaler = (other) => (scalerNow() === 4 && (other || st.eased.includes('scaler')) ? 2 : scalerNow());

  // ни один эффект обработки не включён: guided filter и прозрачность дымки не нужны
  const noEffects = (P, dhOn) => P.detail <= 0 && P.shadowK <= 0 && P.blackPt <= 0 && P.vibr <= 0 && P.coarse <= 0 && P.sharp <= 0 && !dhOn && !P.xt;
