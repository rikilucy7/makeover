//! подсветка полос: края кадра и мягкая (как YouTube)
  // ======================================================================
  // Подсветка: края кадра растягиваем в пустые поля, дальше размывает CSS
  // ======================================================================
  // содержимое на экране (rx, ry, g.w, g.h) и его видимая часть, обрезанная рамкой плеера
  function vis() {
    const g = geom(F.scale);
    if (!g) return null;
    const rx = g.cx - g.w / 2, ry = g.cy - g.h / 2;
    const x0 = Math.max(0, rx), x1 = Math.min(g.pw, rx + g.w);
    const y0 = Math.max(0, ry), y1 = Math.min(g.ph, ry + g.h);
    if (x1 - x0 < 2 || y1 - y0 < 2) return null;
    // full: кадр закрывает весь плеер, подсвечивать нечего
    return { g, rx, ry, x0, x1, y0, y1, full: x0 <= 1 && y0 <= 1 && x1 >= g.pw - 1 && y1 >= g.ph - 1 };
  }

  // «свет от ярких мест» для 2D-слоёв: смесь картинки с её же квадратом (multiply)
  // притушивает средние и тёмные тона, яркие места остаются. Холсты крошечные, это почти бесплатно
  function hiBoost(c) {
    if (!spillOn()) return;
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = 0.7 * S.spillK / 100;
    c.drawImage(c.canvas, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  function drawAmbi(now, instant) {
    const V = vis();
    if (!V || V.full) return;
    const { g, rx, ry, x0, x1, y0, y1 } = V;
    const { acc: canvas, ctx, tmp, tctx, bars } = F;

    const m = S.blur * 2;
    const AW = AMBI_W, AH = Math.max(2, Math.round(AW * (g.ph + 2 * m) / (g.pw + 2 * m)));
    if (canvas.width !== AW || canvas.height !== AH) {
      canvas.width = tmp.width = AW; canvas.height = tmp.height = AH;
      instant = true;
    }
    const k = AW / (g.pw + 2 * m);
    const D = { x: (x0 + m) * k, y: (y0 + m) * k, w: (x1 - x0) * k, h: (y1 - y0) * k };

    // видимая часть содержимого в кадре-образце
    const sw = sCv.width, sh = sCv.height;
    const cx0 = bars.l * sw, cy0 = bars.t * sh, cW = sw * (1 - 2 * bars.l), cH = sh * (1 - 2 * bars.t);
    const su = cx0 + (x0 - rx) / g.w * cW, sv = cy0 + (y0 - ry) / g.h * cH;
    const sW = (x1 - x0) / g.w * cW, sH = (y1 - y0) / g.h * cH;
    const e = 0.12;   // толщина края, который растягиваем
    const put = (a, b, c, dd, X, Y, W, H) => { if (W > 0.3 && H > 0.3) tctx.drawImage(sCv, a, b, c, dd, X, Y, W, H); };

    put(su, sv, sW, sH, 0, 0, AW, AH);                                                   // фон и углы
    put(su, sv, sW, sH * e, D.x, 0, D.w, D.y);                                           // верх
    put(su, sv + sH * (1 - e), sW, sH * e, D.x, D.y + D.h, D.w, AH - D.y - D.h);         // низ
    put(su, sv, sW * e, sH, 0, D.y, D.x, D.h);                                           // лево
    put(su + sW * (1 - e), sv, sW * e, sH, D.x + D.w, D.y, AW - D.x - D.w, D.h);          // право
    put(su, sv, sW, sH, D.x, D.y, D.w, D.h);                                             // сам кадр (под видео)
    hiBoost(tctx);

    // плавность во времени: подмешиваем новый кадр к старому (EMA)
    const dt = now - F.ambT;
    ctx.globalAlpha = instant || !F.ambT ? 1 : 1 - Math.exp(-dt / AMBI_TAU);
    ctx.drawImage(tmp, 0, 0);
    ctx.globalAlpha = 1;
    F.ambT = now;
    paintBasic();
    F.canvas.style.visibility = 'visible';
  }

  // ======================================================================
  // Мягкая подсветка (как YouTube): весь кадр, растянутый «на покрытие», сильно размытый.
  // Обновляется редко; два холста, верхний плавно проявляется/гаснет (перетекание без провала яркости)
  // ======================================================================
  function drawSoft(now, instant, fade = SOFT_FADE) {
    const V = vis();
    if (!V || V.full || !F.sampled) return;
    const sf = F.soft, m = softBlur() * 2;
    const Wb = V.g.pw + 2 * m, Hb = V.g.ph + 2 * m;
    sf.Wb = Wb;
    const SW = SOFT_W, SH = Math.max(2, Math.min(96, Math.round(SW * Hb / Wb)));
    const [c0, c1] = sf.cv;
    if (c0.width !== SW || c0.height !== SH) { c0.width = c1.width = SW; c0.height = c1.height = SH; instant = true; }
    // сцена почти не изменилась: не перерисовываем и не запускаем перетекание (каждое обновление слоя стоит пересборки экрана)
    if (!instant && sf.t && sf.grid && F.grid && sf.grid !== F.grid) {
      let d = 0;
      for (let i = 0; i < 27; i++) d += Math.abs(F.grid[i] - sf.grid[i]);
      if (d / 27 < SOFT_SAME) { sf.t = now; return; }
    }
    // содержимое в кадре-образце, без вшитых полос
    const sw = sCv.width, sh = sCv.height;
    const l = F.bars.l * sw, t = F.bars.t * sh, cW = sw - 2 * l, cH = sh - 2 * t;
    const a = V.g.w / V.g.h;
    const dw = Math.max(Wb, Hb * a) * 1.04, dh = dw / a;
    const kx = SW / Wb, ky = SH / Hb;
    const X = (Wb - dw) / 2 * kx, Y = (Hb - dh) / 2 * ky, W = dw * kx, H = dh * ky;
    const draw = (i) => {
      const c = sf.cx[i];
      c.fillStyle = '#000';
      c.fillRect(0, 0, SW, SH);
      c.drawImage(sCv, l, t, cW, cH, X, Y, W, H);
      hiBoost(c);
    };
    if (instant || !sf.t) {
      draw(0); draw(1);
      sf.fadeAt = 0;
    } else {
      // рисуем в старый холст, он становится новым и проявляется за SOFT_FADE (см. paintSoft)
      draw(sf.top ? 0 : 1);
      sf.top = !sf.top;
      sf.fadeAt = now;
      sf.fade = fade;
    }
    sf.t = now;
    sf.grid = F.grid;
    sf.key = '';
    paintSoft(now, true);
    sf.el.style.visibility = 'visible';
  }
