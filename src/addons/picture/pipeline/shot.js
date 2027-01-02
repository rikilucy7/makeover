//! кадр для кнопки «Скриншот» Плеера: то, что сейчас на экране, в размере видео
  // Итоговый проход ещё раз, в свой холст размера видео, из тех же промежуточных картинок, что и на экране (с плавностью это показанный кадр):
  // без шторки и отладки, HDR в обычном виде. Всё внутри нажатия, поэтому следующий кадр ничего не сменит; ресурсы живут только на это время.
  // null: на экране само видео, Плеер возьмёт кадр из него
  async function shotFrame() {
    if (!S.on || !st || st.dead || !st.vis || !st.shot || lastError) return null;
    if (!S.split) return shotPaint(st.shot.entries);
    // шторка сравнения режет саму цепочку (слева оригинал): без неё кадр считается ещё раз, а на экран до конца нажатия ничего не попадает.
    // Берём выход цепочки: в очереди плавности лежат кадры со шторкой
    S.split = false;
    try {
      render(false);
      return shotPaint(st.shot.entries.map((e) => (e.binding === 1 ? { binding: 1, resource: st.srcView } : e)));
    } finally {
      S.split = true;
      render(false);
    }
  }

  function shotPaint(entries) {
    const { device, format } = gpu;
    const { scaler, grain, dith, sg } = st.shot;
    const data = st.pData.slice();
    data[46] = data[47] = 0;       // поправка под место картинки в <video> нужна только холсту на экране
    const ub = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(ub, 0, data);
    const pipe = gpu.finalPipe(scaler, false, 0, grain, dith, sg);
    const bg = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      // 3..9 = карты HDR и его «Экспериментов»: в обычном виде их нет
      entries: entries.filter((e) => e.binding < 3 || e.binding > 9).map((e) => (e.binding === 2 ? { binding: 2, resource: { buffer: ub } } : e)),
    });
    const canvas = new OffscreenCanvas(st.vw, st.vh), ctx = canvas.getContext('webgpu');
    ctx.configure({ device, format, alphaMode: 'opaque' });
    const enc = device.createCommandEncoder();
    pass(enc, pipe, bg, ctx.getCurrentTexture());
    device.queue.submit([enc.finish()]);
    const bitmap = canvas.transferToImageBitmap();
    ctx.unconfigure();
    ub.destroy();
    return bitmap;
  }
