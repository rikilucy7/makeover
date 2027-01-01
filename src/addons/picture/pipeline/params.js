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

  // итоговые параметры шейдера = ползунки (или «Авто») × автоподстройка, сверху «Экстра»
  function fields(V, A, blackPt) {
    return {
      detail: V.detail / 100 * 1.5 * A.detailMul,
      shadowK: V.shadows / 100 * A.shadowMul,
      blackPt,
      sharp: V.sharp / 100 * A.sharpMul,
      debandThr: 0.010 * A.debandMul,
      grain: S.grain / 100 * 0.08,
      chromaK: 1,                                  // чёткий цвет; готовому кадру сетей не нужен (render.js)
      vibr: V.vibrance / 100 * 0.8,
      fine: 0,                                     // «Фактуру» добавляют только стили «Авто»
      coarse: V.volume / 100 * 0.8,
      bgamma: V.bgamma / 100,
      bcontrast: V.bcontrast / 100,
      bsat: V.bsat / 100,
      scaler: scalerNow(),
    };
  }
  // поле шейдера → имя параметра в «Что крутит «Авто»»
  const PILOT_FIELDS = { detail: 'detail', shadowK: 'shadows', blackPt: 'black', sharp: 'sharp', vibr: 'vibrance', coarse: 'volume', bgamma: 'bgamma', bcontrast: 'bcontrast', bsat: 'bsat' };
  function params() {
    const P = fields(S, S.auto ? st.A : MANUAL, manualBlack(st));
    if (S.pilot) {
      // включённое берём из расчёта «Авто», выключенное остаётся ровно как вручную
      const V = pilotNow(st), au = fields(V, PILOT_A, V.black);
      for (const f in PILOT_FIELDS) if (pilotOn(PILOT_FIELDS[f])) P[f] = au[f];
      const m = xtMix();
      if (m && pilotOn('fine')) P.fine = Math.max(P.fine, Math.min(1, m.fine * PILOT_LOOK[S.pilotLook] * S.pilotK / 10000));
      if (m && S.pilotK > 0 && pilotOn('deband') && m.deband) P.debandThr = Math.max(P.debandThr, 0.010);
      st.now = { bgamma: P.bgamma * 100, bcontrast: P.bcontrast * 100, bsat: P.bsat * 100, shadows: P.shadowK * 100, black: P.blackPt * 1000, detail: P.detail / 0.015,
        sharp: P.sharp * 100, vibrance: P.vibr / 0.008, volume: P.coarse / 0.008, fine: P.fine * 100, deband: P.debandThr > 0 ? 100 : 0 };
    }
    return extraParams(P);
  }

  // увеличивать нечего (видео не меньше экрана) — способ не действует; до первого кадра размер холста ещё не известен
  const scalerNow = () => (!st || !st.outW || st.outW > st.vw ? S.scaler | 0 : 0);
  // RAVU считается на кадр видео, а при плавности итоговый проход рисует другое: тогда и при нехватке мощности Lanczos
  const effScaler = (other) => (scalerNow() === 4 && (other || st.eased.includes('scaler')) ? 2 : scalerNow());

  // ни один эффект обработки не включён: guided filter и прозрачность дымки не нужны
  const noEffects = (P, dhOn) => P.detail <= 0 && P.shadowK <= 0 && P.blackPt <= 0 && P.vibr <= 0 && P.fine <= 0 && P.coarse <= 0 && P.sharp <= 0 && !dhOn && !P.xt;
