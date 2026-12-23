//! вставка обработчика AudioWorklet
  // ======================================================================
  // AudioWorklet: выравнивание громкости + лимитер с упреждением 5 мс + гашение скримеров
  // ======================================================================
  const WORKLET_SRC = `
/*@include night.worklet.js*/
`;

  const workletCache = new WeakMap();
  function ensureWorklet(ctx) {
    let p = workletCache.get(ctx);
    if (!p) {
      p = (async () => {
        if (!ctx.audioWorklet) throw new Error('нет audioWorklet');
        const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'text/javascript' }));
        try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      })();
      workletCache.set(ctx, p);
    }
    return p;
  }
