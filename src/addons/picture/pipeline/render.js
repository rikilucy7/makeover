//! рендер кадра: порядок всех проходов
  const MAP_SET = Object.keys(DEFAULTS).filter((k) => /^(hdr|x[A-Z])/.test(k));
  function render(newFrame) {
    if (!st || st.dead || !gpu) return;
    const v = st.video;
    real4kSample(newFrame);                         // и при выключенной «Картинке»
    if (!S.on || v.readyState < 2 || !v.videoWidth) {
      if (st.dg && !dgWanted(st)) dgIdle(st);       // заодно снимает задержку звука от «Пыли и царапин»
      setVisible(false);
      return;
    }
    // «Авто» меряет сцену и тогда, когда играет само видео (всё по нулям, отдых HDR, облегчение)
    if (S.pilot) pilotSample(newFrame); else if (st.pilot) pilotFree(st);

    const stv = stillShown(st);                     // посчитанный стоп-кадр (на паузе): заменяет сеть в движении
    const away = !stv && st.eased.includes('canvas');       // облегчение убрало холст: играет само видео
    if (st.an && !anWanted(st)) anFree(st);
    if (newFrame && !v.paused) anRetry(st);
    const anime = !stv && !away && anWanted(st);    // «Аниме»: пока включено, сеть чёткости и зоны не считаются
    if (st.dg && !dgWanted(st)) dgIdle(st);
    let srF = stv ? null : srFrame(st, away);       // сеть чёткости: null = не считается, дальше всё как без неё
    if (stv) { srFree(st); st.srOn = true; st.srWhy = ''; }
    const P = params();
    const dhOn = !!S.dehazeOn && !st.eased.includes('dehaze');
    const nt = isNeutral(P, dhOn);
    const dpW = DEPTH.want(st);                     // «Глубина»: есть что считать по глубине
    const znp = znPlan(st);
    const frcL = S.frc > 0 && !away ? frcPlan(st) : 0;      // 0 = прежний путь без единого лишнего прохода
    if (S.frc > 0) frcKick(st);
    if (!frcL && st.frc.fin) frcOff(st);
    const hdrC = hdrWant() && !st.eased.includes('hdr');                          // карта источников HDR считается (и в покое: по ней HDR просыпается)
    st.dustWhy = !S.degrainDust ? '' : hdrC ? 'включён HDR' : frcL ? 'включена «Плавность»' : znp.use ? 'включены зоны' : '';
    const dust = !away && S.degrainDust && !st.dustWhy && !st.eased.includes('dust');      // пыль и царапины правда работают
    // чистка зерна (чистый фильм: спит, но не с работающей пылью); с «Аниме» сети идут по чистому кадру
    const degrain = dgWanted(st) && dgNap(st, newFrame && !away && st.inFlight < 3, dust);
    const basePass = away || (S.bypass && nt.pass && !S.split && !hdrC && !frcL && !znp.use && !srF && !stv && !anime && !degrain && !dpW);
    // HDR по требованию: источников нет дольше HDR_IDLE_MS -> вывод без HDR (обычный холст), а если всё остальное по нулям, само видео;
    // карта считается на каждый кадр, просыпание по первому признаку (чтение 16 байт каждый кадр, пока отдыхаем)
    const hIdle = hdrC && S.hdrIdle && st.hIdle && !S.hdrMask && !S.split;
    const idlePass = hIdle && S.bypass && nt.pass && !frcL && !znp.use && !srF && !stv && !anime && !degrain && !dpW;
    st.pass = basePass || idlePass;
    st.hIdleOn = hIdle;
    if (hdrC && newFrame) hdrIdleClock(st, hIdle);
    if (basePass) { setVisible(false, away); if (newFrame && st.eased.length) easeProbe(st); return; }   // ничего не меняем: показываем само видео (оно 1:1 как без скрипта)
    // видеокарта не успевает: три кадра ещё не готовы, этот не отправляем (иначе очередь растёт, и картинка отстаёт всё сильнее)
    if (st.inFlight >= 3) { st.held = true; if (newFrame) lagSkip(st); return; }
    layout();
    const an = anime ? anFrame(st) : null;          // готовый набор сетей (пока новый собирается, идёт прежний или обычная картинка)
    // «Пыль и царапины» показывают кадр с отставанием: что читает <video> помимо чистки и стоит дорого, с ними не уживается
    const dg = degrain ? dgFrame(st, dust, newFrame) : null;
    if (srF && srF.plan.clean !== !!dg) srF = srFrame(st, away);   // чистка только что уснула или проснулась: сеть сразу берёт другой вход
    const pre = an || dg;                           // готовый кадр вместо <video> на входе главного прохода
    if (pre) P.chromaK = 0;                         // цвет уже прошёл через сеть или чистку: сетка хромы видео тут ни при чём
    const frcR =frcL ? frcEnsure(st, frcL === 3 || (frcL === 2 && S.frcHalf)) : null;
    if (frcR && newFrame) st.frc.srcN++;
    const hdr = idlePass ? false : cfgCanvas(st, hdrC && !hIdle, hdrC);
    const hmap = hdrC || znp.fire;                    // карта источников света нужна и «сети на огне» (без HDR-холста)
    if (hmap) hdrEnsure(st);
    if (dhOn) dhEnsure(st);
    const znz = znp.use ? znEnsure(st) : null;
    const { device, pipes, sampler } = gpu;
    const dh = st.dh;
    if (!dhOn) { dh.mul = 0; dh.have = false; dh.tmean = 1; dh.t = 0; }
    // свет атмосферы чуть обесцвечиваем (на 50% к серому той же яркости): цветной свет сдвинул бы оттенки
    const aL = lum3(dh.A);
    const dhA = dh.A.map((x) => aL + (x - aL) * 0.5);
    // множитель дымки ещё нулевой (темно, ясно): идёт только замер, прозрачность не считается и не применяется
    const dhNap = dh.mul < DH_SLEEP;
    const dhOmega = dhOn && !dhNap ? 0.9 * S.dehaze / 100 * dh.mul : 0;
    const sigma = RADII[S.radius] ?? RADII[1];
    // звук ↔ вспышка (опрос анализатора «Kinopub: звук» на каждый прогон; удар будит отдыхающий HDR)
    const sn = hdrC && S.hdrSnd ? sndPoll(st) : null;
    const sndOn = !!(hdr && sn && sn.live);
    const tNow = performance.now();
    const sndAtt = sndOn ? 1 - SND_ATT * (1 - Math.min(1, Math.max(0, 1 - (tNow - sn.hitT - SND_HOLD) / 150))) : 1;
    const preV = sndOn && S.hdrPre ? sndPre(sn, tNow) : 0;
    const debandRange = Math.max(6, 12 * st.vh / 1080);   // в пикселях видео
    device.queue.writeBuffer(st.ubBlurH, 0, new Float32Array([1 / st.qw, 0, sigma, 0]));
    device.queue.writeBuffer(st.ubBlurV, 0, new Float32Array([0, 1 / st.qh, sigma, 0]));
    device.queue.writeBuffer(st.ubP, 0, new Float32Array([
      P.detail, P.sharp, P.grain, st.frame % 61,
      S.split ? 0.5 : -1, P.shadowK, P.blackPt, P.debandThr,
      1 / st.vw, 1 / st.vh, debandRange, P.chromaK,
      P.vibr, P.fine, P.coarse, dhOmega,
      dhA[0], dhA[1], dhA[2], 0.25,
      P.bgamma, P.bcontrast, P.bsat, 0,
      P.scaler, P.scalerK, st.outW, st.outH,
      hdr ? hdrCurve(S.hdrStr) : 0, hdrCeil(), S.hdrZone ? 1 : 0, hdr && S.hdrSplit && S.split ? 1 : 0,
      hdr && S.hdrMask ? 1 : 0, hdrLo(st.T), hdr ? hdrCurve(S.hdrFire) : 0, hdr ? S.hdrGlow / 100 * HDR_GLOW_K : 0,
      1 / Math.max(1, st.qw * st.qh), HDR_LOS, hdr && S.xHeat ? S.xHeatV / 100 : 0, 0,
      hdr && S.hdrCs ? CS_K : 0, sndOn ? hdrCeil() * (1 + SND_BOOST * sn.conf) : hdrCeil(), sndOn ? 1 + SND_GLOW * sn.conf : 1, sndAtt,
      preV, sndOn ? 1 : 0, st.fitX || 0, st.fitY || 0,
    ]));
    if (newFrame) st.frame++;

    const ext = device.importExternalTexture({ source: v });
    // с отставанием кадр 1/4 берётся из того же показанного кадра, что и главный проход, иначе на движении был бы сдвиг
    const late = !!(dg && dg.dust);
    const seenSrc = late ? dg.outView : ext;
    const downP = late ? gpu.lateDown() : pipes.down;
    const bgDown = device.createBindGroup({
      layout: downP.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: seenSrc }, { binding: 2, resource: { buffer: st.ubDown } }],
    });
    const toneOn = P.bgamma !== 0 || P.bcontrast !== 0 || P.bsat !== 0;
    const xt = P.xt;
    if (xt) xtEnsure(st);
    let xtB = [];                                      // привязки «Экстра» (их даёт xtEncode ниже)
    const mainP = gpu.mainPipe(toneOn, znp.use ? (znp.mush ? 2 : 1) : 0, !!(srF || stv), !!pre, !!xt);
    const sr = stv || (srF ? srEnsure(st, srF.plan.id, srF.plan.e, srF.plan.pct, srF.plan) : null);
    if (sr) srUniform(st, sr);
    // зоны и добавка сетей: привязки берутся в момент рисования (после прохода зон: текстура зон идёт по кругу)
    const zViews = () => (znz ? [znp.needZone && znz.haveZ ? znz.ztV[znz.zi] : gpu.znG.dummyZ, znp.nets && znz.have ? znz.dV : gpu.znG.dummyD] : null);
    const mkBgMain = () => device.createBindGroup({
      layout: mainP.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: pre ? pre.outView : ext }, { binding: 2, resource: st.qMView }, { binding: 3, resource: { buffer: st.ubP } },
        { binding: 4, resource: st.dhABView || dhNone() }, { binding: 5, resource: st.q16View }].concat(sr ? [{ binding: 10, resource: sr.resV }, { binding: 11, resource: { buffer: sr.sru } }, { binding: 17, resource: sr.lowV }] : [],znz ? zViews().map((resource, i) => ({ binding: 6 + i, resource })) : [], znz && znp.mush ? [{ binding: 8, resource: znz.zmV[znz.zmi] }, { binding: 9, resource: { buffer: znz.ubM } }] : [], xtB),
    });
    const dhP = dhOn ? (late ? gpu.lateDhDown() : pipes.dhDown) : null;
    const bgDhDown = dhOn ? device.createBindGroup({
      layout: dhP.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: seenSrc }, { binding: 2, resource: { buffer: st.ubDown } }],
    }) : null;

    // анализ сцены: раз в N новых кадров, если есть свободный буфер для чтения
    // guided filter, гистограмма и кадр 1/4 нужны, только если что-то их использует; при нулях (и без автоподстройки) пропускаем
    const needGF = !nt.fx || P.chromaK > 0;
    const needDown = needGF || S.auto || dhOn || hmap || znp.nets || !!frcR;     // гистограмма нужна и HDR: ключ сцены (порог яркости относителен сцене)
    const rb = (newFrame && st.frame % STATS_EVERY === 0) || (hmap && !st.scene) ? st.rb.find((r) => !r.busy) : null;
    const ts = rb && st.qs && !idlePass;
    // дымку включили на паузе: новых кадров не будет, меряем стоящий
    const rbA = dhOn && (newFrame ? st.frame % STATS_EVERY === 0 : v.paused && !dh.t) ? st.rbA.find((r) => !r.busy) : null;
    const sharpOn = st.sharpOn = P.sharp > 0.001;
    const adaptive = S.sharpMode === 1 && !st.eased.includes('adaptive');
    if (sharpOn && adaptive) aeEnsure(st);
    const xf = { bloom: hdr && (S.xBloom || S.xDirt), streak: hdr && S.xStreak, after: hdr && S.xAfter, rays: hdr && S.xRays };
    const xAny = xf.bloom || xf.streak || xf.after || xf.rays;
    const xm = (xAny ? 1 : 0) | (hdr && S.xHeat ? 2 : 0);
    if (!xAny && st.xp) st.xp.active = false;
    const xpx = xAny ? xpEnsure(st) : null;
    const scaler = effScaler(!!(znz && znp.dbg) || frcPlan(st) > 0);
    // мелочь ×2 от сети добавляется в итоговом проходе, когда он рисует сам кадр (не плавность и не отладка зон)
    const srHi = !!sr && !frcR && !(znz && znp.dbg) && (stv ? st.outW >= st.vw * SR_SCREEN : srF.plan.high);
    const finalP = gpu.finalPipe(scaler, hdr, xm, srHi, !!(xt && xt.grain));
    st.srcView = sharpOn ? st.shView : st.midView;     // что видит итоговый проход (для снимков пометок и отладки под курсором)

    // HDR-карта считается на каждый новый кадр; перерисовка без нового кадра (ползунок, размер) берёт готовую
    let hdrDo = false, hPrev = st.hI, xReset = false;
    // чтение карты: раз в STATS_EVERY кадров; при «по требованию» около покоя и в покое на каждый новый кадр, а также после перемотки (карта заново)
    const rbH = hdrC && ((newFrame && st.frame % STATS_EVERY === 1) || (S.hdrIdle && (newFrame || !st.hdrHave) && (hIdle || !st.hdrHave || performance.now() - st.hSeen > HDR_IDLE_MS - 200))) ? st.rbH.find((r) => !r.busy) : null;
    // на паузе сменили то, из чего строятся карта и свет «Экспериментов»: пересчитываем по тому же кадру (прошлое не сбрасывается)
    const mapKey = hmap ? MAP_SET.map((k) => S[k]).join() + hdr : '';
    if (hmap && (newFrame || !st.hdrHave || (v.paused && mapKey !== st.mapKey))) {
      hdrDo = true;
      st.mapKey = mapKey;
      const cutFresh = !!st.cutT && st.cutT !== st.hdrCutSeen;
      st.hdrCutSeen = st.cutT || 0;
      const hard = !st.hdrHave || st.hdrReset;            // первый кадр, перемотка, пауза: состояние вспышки сбрасываем всегда
      const reset = hard || cutFresh;
      xReset = reset;                      // склейка по гистограмме сбрасывает только карту (крупный взрыв гистограмма тоже принимает за склейку)
      const kUp = 1 - Math.exp(-st.fi / HDR_TAU_UP), kDown = 1 - Math.exp(-st.fi / HDR_TAU_DOWN);
      const lo = hdrLo(st.T);
      const kSu = 1 - Math.exp(-st.fi / HDR_TAU_SLOW[0]), kSd = 1 - Math.exp(-st.fi / HDR_TAU_SLOW[1]);
      device.queue.writeBuffer(st.ubHEma, 0, new Float32Array([kUp, kDown, reset ? 1 : 0, lo, hdrCeil(), hdrCurve(S.hdrStr), hdrCurve(S.hdrFire), kSu, kSd, HDR_LOS,
        Math.exp(-st.fi / HDR_TAU_SLOW[3]), 1 - Math.exp(-st.fi / HDR_TAU_SLOW[2]), hard ? 1 : 0, 1 / (255 * st.qw * st.qh), 0, 0]));
      device.queue.writeBuffer(st.ubHsrc, 0, new Float32Array([st.vw / st.qw, st.vh / st.qh, lo, hard ? 1 : 0]));
      // кольцо крупных рисунков кадра (CS_HPLAN): при 24–30 к/с каждый кадр, при 60 через один
      st.planAcc += st.fi;
      const adv = hard || st.planAcc >= PLAN_STEP;
      if (adv) { st.planStep = Math.max(PLAN_STEP, st.planAcc); st.planAcc = 0; st.planHead = (st.planHead + 1) % PLAN_SLOTS; }
      const pu = new Uint32Array([st.planN, st.planHead, Math.min(PLAN_SLOTS - 1, Math.max(1, Math.round(PLAN_BACK / st.planStep))), adv ? 1 : 0, PLAN_SLOTS, hard ? 1 : 0, 0, 0]);
      new Float32Array(pu.buffer)[6] = 1 / (255 * st.qw * st.qh);
      device.queue.writeBuffer(st.ubPlan, 0, pu);
      st.hI = 1 - st.hI;
      st.hdrHave = true;
      st.hdrReset = false;
    }
    const finalEntries = [{ binding: 0, resource: sampler }, { binding: 1, resource: frcR ? frcR.outView : sharpOn ? st.shView : st.midView }, { binding: 2, resource: { buffer: st.ubP } }];
    if (hdr) finalEntries.push({ binding: 3, resource: st.hEView[st.hI] }, { binding: 4, resource: st.hGView }, { binding: 5, resource: { buffer: st.hpkBuf } }, { binding: 6, resource: st.hDView }, { binding: 9, resource: st.hCViews[st.hCi] });
    if (hdr && (xm & 1)) finalEntries.push({ binding: 7, resource: xpx.xCView });
    if (hdr && (xm & 2)) finalEntries.push({ binding: 8, resource: st.hW.createView() });
    let ravu = null;
    if (scaler === 4) {
      if (!st.rv || st.rv.width !== st.pw || st.rv.height !== st.ph) { st.rv?.destroy(); st.rv = device.createTexture({ size: [st.pw, st.ph], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }); }
      const rp = gpu.ravuPipe();
      ravu = { pipe: rp, bg: device.createBindGroup({ layout: rp.getBindGroupLayout(0), entries: [{ binding: 0, resource: sharpOn ? st.shView : st.midView }, { binding: 1, resource: gpu.ravuLut().createView() }] }) };
      finalEntries.push({ binding: 10, resource: st.rv.createView() });
    } else if (st.rv && S.scaler !== 4) { st.rv.destroy(); st.rv = null; }
    if (srHi) finalEntries.push({ binding: 11, resource: sr.resV }, { binding: 12, resource: { buffer: sr.sru } }, { binding: 13, resource: { buffer: sr.tw } });
    if (xt && xt.grain) finalEntries.push({ binding: 14, resource: { buffer: st.xtU } });
    const bgFinal = device.createBindGroup({ layout: finalP.getBindGroupLayout(0), entries: finalEntries });
    if (frcR) st.frc.fin = { pipe: finalP, entries: finalEntries };
    if (xpx) {                                      // параметры «Экспериментов» (каждый прогон: ползунки действуют и без нового кадра)
      const fiK = (t) => 1 - Math.exp(-st.fi / t);
      const rst = hdrDo && (xReset || !xpx.active);
      device.queue.writeBuffer(xpx.ubU, 0, new Float32Array([
        S.xBloom ? S.xBloomV / 100 * 1.5 : 0, xf.streak ? S.xStreakV / 100 : 0, S.xStreakL / 100, xf.after ? 1 : 0,
        S.xDirt ? S.xDirtV / 100 * 4 : 0, xf.rays ? S.xRaysV / 100 * 2 : 0, 0.80 + 0.17 * S.xRaysL / 100, rst ? 1 : 0,
        Math.exp(-st.fi / (80 + S.xAfterL / 100 * 700)), fiK(100), fiK(30), fiK(250),
      ]));
      if (xf.streak) {
        const fw = xsWeights(S.xStreakL);
        device.queue.writeBuffer(xpx.ubL, 0, new Float32Array([fw[0], fw[1], fw[2], fw[3], fw[4], fw[5], fw[6], 0]));
      }
    }

    // плавность, зоны и «Эксперименты» берут кадр целиком: для них без среза
    const seen = frcR || znz || xpx || (hdr && S.hdrMask) ? null : st.seen;
    const cutP = cutOf(seen, st.pw, st.ph), cutO = cutOf(seen, st.outW, st.outH);
    const enc = device.createCommandEncoder();
    let tsB = ts ? { querySet: st.qs, beginningOfPassWriteIndex: 0 } : null;
    const take = () => { const t = tsB; tsB = null; return t; };   // метка начала ставится на самом первом проходе
    // метка начала до чистки: проходы цепочки ждут её кадр, и при своей метке позже время чистки прибавлялось бы второй раз
    if (dg && tsB) tinyPass(enc, st, take());
    const caught = late && dg.behind && v.paused;   // пауза: показ с пылью сейчас догонит <video>, кадр для «Глубины» новый
    if (dg) {                                       // чистка раньше сетей: они берут её кадр
      const first = !gpu.ts && an ? device.createCommandEncoder() : enc;      // без timestamp-query «Аниме» отправляет свои проходы само и раньше
      dgEncode(first, st, dg, ext, newFrame);
      if (first !== enc) device.queue.submit([first.finish()]);
    }
    if (sr && srF) srEncode(enc, st, sr, srF.pipes, srF.plan, dg ? dg.outView : ext, newFrame);   // сеть чёткости меряется отдельно
    if (an) {                                       // «Аниме» сверяет кадр 1/4 с прошлым посчитанным: он нужен раньше сетей
      anEncode(enc, st, an, ext, dg, newFrame, (e) => pass(e, downP, bgDown, st.qY));
      if (tsB) tinyPass(enc, st, take());
    } else if (needDown) pass(enc, downP, bgDown, st.qY, take());
    if (rb && needDown) {
      enc.clearBuffer(st.hist);
      const cp = enc.beginComputePass();
      cp.setPipeline(pipes.hist);
      cp.setBindGroup(0, st.bgHist);
      cp.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16));
      cp.end();
    }
    if (needGF) {
      pass(enc, pipes.blur, st.bgBlurH1, st.qT);
      pass(enc, pipes.blur, st.bgBlurV, st.qM);      // qM = mean(Y), mean(Y²)
      pass(enc, pipes.coef, st.bgCoef, st.qAB);      // qAB = a, b
      pass(enc, pipes.blur, st.bgBlurH2, st.qT);
      pass(enc, pipes.blur, st.bgBlurV, st.qM);      // qM = mean(a), mean(b)
    }
    if (P.coarse > 0) {                    // крупная яркость для «Объёма»
      pass(enc, pipes.down2, st.bgDown2, st.q16A);
      pass(enc, pipes.blur, st.bgB16H, st.q16B);
      pass(enc, pipes.blur, st.bgB16V, st.q16A);
    }
    if (dhOn && (!dhNap || rbA)) {                 // прозрачность по тёмному каналу
      pass(enc, dhP, bgDhDown, st.dhA);
      pass(enc, pipes.minH, st.bgMinH, st.dhB);
      pass(enc, pipes.minV, st.bgMinV, st.dhC);
      if (rbA) {
        enc.clearBuffer(st.dhHist);
        const cp = enc.beginComputePass();
        cp.setPipeline(pipes.histA);
        cp.setBindGroup(0, st.bgHistA);
        cp.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16));
        cp.end();
      }
      if (!dhNap) {
        pass(enc, pipes.blur4, st.bgB4H, st.dhT);
        pass(enc, pipes.blur4, st.bgB4V, st.dhM);
        pass(enc, pipes.coefT, st.bgCoefT, st.dhAB);
      }
    }
    if (hdrDo) {                                   // карта бликов и источников света (всё на кадрах 1/4 и 1/16)
      const bgHsrc = device.createBindGroup({
        layout: pipes.hsrc.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: ext }, { binding: 1, resource: { buffer: st.ubHsrc } }, { binding: 2, resource: st.hSView[hPrev] }],
      });
      pass(enc, pipes.hsrc, bgHsrc, [st.hH0, st.hH1, st.hHC], take());
      pass(enc, pipes.hwide2, st.bgHWide[0], [st.hWA, st.hWB]);
      pass(enc, pipes.hwide2, st.bgHWide[1], [st.hW, st.hW1]);
      pass(enc, pipes.morph, st.bgHM[0], st.hMA);
      pass(enc, pipes.morph, st.bgHM[1], st.hMB);
      pass(enc, pipes.morph, st.bgHM[2], st.hMA);
      pass(enc, pipes.morph, st.bgHM[3], st.hMB);
      pass(enc, pipes.hdome, st.bgHDome[0], st.hDA);
      pass(enc, pipes.hdome, st.bgHDome[1], st.hD);
      enc.clearBuffer(st.cutBuf);
      { const cc = enc.beginComputePass(); cc.setPipeline(pipes.hcut); cc.setBindGroup(0, st.bgHcut[hPrev]); cc.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16)); cc.setPipeline(pipes.hplan); cc.setBindGroup(0, st.bgHplan); cc.dispatchWorkgroups(1); cc.end(); }
      pass(enc, pipes.hcm, st.bgHcm[hPrev], [st.hE[st.hI], st.hGs, st.hS[st.hI]]);
      if (hdr && (S.hdrGlow > 0 || S.hdrCs)) {     // свечение: избыточная энергия сильных источников, размытая по σ ≈ 14 px
        pass(enc, pipes.hwide, st.bgGlow[0], st.hGA);
        pass(enc, pipes.hwide, st.bgGlow[1], st.hG);
      }
      if (hdr && S.hdrCs) {                        // противотень: поле подъёма вокруг, σ ≈ 50 px, сглаженное во времени (τ CS_TAU)
        const ni = 1 - st.hCi;
        device.queue.writeBuffer(st.ubCs[1], 0, new Float32Array([0, 1, 0, xReset || !st.hCOn ? 1 : 1 - Math.exp(-st.fi / CS_TAU)]));
        pass(enc, pipes.csb, st.bgCs[0], st.hCA);
        pass(enc, pipes.csb, st.bgCs[1 + ni], st.hCs[ni]);
        st.hCi = ni;
      }
      st.hCOn = hdr && S.hdrCs;
      if (xpx) {                                   // «Эксперименты»: источники, ореол, полосы, послесвечение, лучи
        xpSources(enc, st, xpx, xf, st.hI);
        xpx.active = true;
      }
      // пик усиления, поднятая площадь (для строки состояния) и площадь огня (для ослабления в итоговом проходе этого же кадра)
      if (hdrC) {
        enc.clearBuffer(st.hpkBuf);
        const cp = enc.beginComputePass();
        cp.setPipeline(pipes.hpk);
        cp.setBindGroup(0, st.bgHpk[st.hI]);
        cp.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16));
        cp.end();
        if (rbH) enc.copyBufferToBuffer(st.hpkBuf, 0, rbH.buf, 0, 16);
      }
    }
    // отладка под курсором: пока включена маска, считаем все множители для пикселя под мышью (1 поток) и показываем рядом с кадром
    let dbgNow = false;
    if (hdr && S.hdrMask && st.hdrHave && st.dbgUv && !st.dbgBusy) {
      dbgNow = true;
      dbgEncode(enc, st, st.dbgUv, st.srcView, st.dbgRb);
    }
    if (znz) znEncode(enc, st, znz, ext, znp, newFrame);          // зоны, тайлы и сети, добавка (до главного шейдера)
    st.xtBlur = !!(xt && xt.blur);
    if (xt) xtB = xtEncode(enc, st, seenSrc, late, xt, newFrame, hdrC);      // «Экстра»: числа плана и кадр 240 px
    // «Глубина»: главный проход рисует в запасную текстуру, краска по глубине перекладывает в mid
    const dp = dpW && !idlePass ? DEPTH.encode(enc, st, seenSrc, late, newFrame || caught) : null;
    if (dp && (!st.dpPre || st.dpPre.width !== st.pw || st.dpPre.height !== st.ph)) { st.dpPre?.destroy(); st.dpPre = mkTex(st.pw, st.ph, 'rgba16float'); }
    if (!dpW && st.dpPre) { st.dpPre.destroy(); st.dpPre = null; }
    if (!idlePass) pass(enc, mainP, mkBgMain(), dp ? st.dpPre : st.mid, take(), cutP);
    if (dp) dp(enc, st.dpPre, st.mid, cutP);
    const tsEnd = ts ? { querySet: st.qs, endOfPassWriteIndex: 1 } : null;
    if (sharpOn) {                                 // резкость в разрешении обработки
      if (znz) {                                   // то же с весом зон и ослаблением там, где работает сеть
        const zv = zViews(), Gz = gpu.znG;
        if (adaptive) {
          pass(enc, pipes.aedge, st.bgEdge, st.ae);
          pass(enc, Gz.adapt, device.createBindGroup({ layout: Gz.adapt.getBindGroupLayout(0), entries: [st.midView, st.ae.createView(), { buffer: st.ubP }, zv[0], zv[1], sampler].map((resource, binding) => ({ binding, resource })) }), st.sh);
        } else {
          pass(enc, Gz.rcas, device.createBindGroup({ layout: Gz.rcas.getBindGroupLayout(0), entries: [st.midView, { buffer: st.ubP }, zv[0], zv[1], sampler].map((resource, binding) => ({ binding, resource })) }), st.sh);
        }
      } else if (adaptive) {
        pass(enc, pipes.aedge, st.bgEdge, st.ae, null, cutP);
        pass(enc, pipes.adapt, st.bgAdapt, st.sh, null, cutP);
      } else {
        pass(enc, pipes.rcas, st.bgRcas, st.sh, null, cutP);
      }
    }
    if (sr && sharpOn) srSharpPass(enc, st, sr);
    if (xpx) pass(enc, gpu.xpPipes().comp, xpx.bgComp[xpx.agI], xpx.xC);   // слой света «Экспериментов»
    if (frcR) {                                    // плавность: кольцо A/B, поток (на новый кадр), варп в фазе t по времени показа
      const srcTex = sharpOn ? st.sh : st.mid;
      const hardF = newFrame && st.frcHard;
      st.frcHard = false;
      if (newFrame || !st.frc.have) frcFrame(enc, st, srcTex, ext, hardF); else frcRefresh(enc, st, srcTex);
      frcWarp(enc, st, frcT(st));
    }
    let bgF = bgFinal;
    if (znz && znp.dbg && !frcR) {                 // отладка зон: вместо кадра показываем наложение
      const e2 = finalEntries.slice();
      e2[1] = { binding: 1, resource: znDbgPass(enc, st, znz, sharpOn ? st.shView : st.midView, znp.dbg, znp) };
      bgF = device.createBindGroup({ layout: finalP.getBindGroupLayout(0), entries: e2 });
    }
    if (ravu && !idlePass) pass(enc, ravu.pipe, ravu.bg, st.rv, null, cutP);
    if (!idlePass) pass(enc, finalP, bgF, st.ctx.getCurrentTexture(), tsEnd, cutO);   // к размеру экрана + зерно + шторка (в покое HDR при нулях холст не рисуется: видно само видео)
    if (frcR) frcDrawn(st.frc);
    if (!idlePass && st.vis && (newFrame || frcR)) canvasFrames++;
    // кольцевой буфер пометок: маленькая копия кадра + маски в тот же кадр, чтение с GPU асинхронно (кадр пропускается, если все буферы чтения заняты)
    let snapJob = null;
    if (hdr && hdrDo && newFrame && S.hdrRing && st.frame % SNAP_EVERY === 2 && st.hdrHave
      && (v.paused || v.currentTime < st.snap.mt || v.currentTime - st.snap.mt >= SNAP_MIN_DT)) {
      snapJob = snapCapture(enc, st, ext);
    }
    if (rbA) enc.copyBufferToBuffer(st.dhHist, 0, rbA.buf, 0, 4096);

    if (rb) {
      enc.copyBufferToBuffer(st.hist, 0, rb.buf, 0, HIST_BINS * 4);
      if (ts) {
        enc.resolveQuerySet(st.qs, 0, 2, st.qsBuf, 0);
        enc.copyBufferToBuffer(st.qsBuf, 0, rb.buf, HIST_BINS * 4, 16);
      }
    }

    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    if (dg) dgPost(st);
    DEPTH.post();
    if (znz) znPost(st, znz);
    if (sr && srF) srPost(st, sr);
    if (frcR) frcPost(st);
    const cur = st;
    const ema = (ms) => {
      cur.ms = cur.ms ? cur.ms * 0.9 + ms * 0.1 : ms;
      // с чисткой метка начала стоит до неё: и чистка, и сети уже внутри ms
      cur.msHist.push(ts && !dgMs(cur) && cur.srOn && cur.sr ? srSum(ms, cur.sr.ms) : ms);
      if (cur.msHist.length > 9) cur.msHist.shift();
      checkEase(cur);
    };
    cur.inFlight++;
    const done = () => {
      cur.inFlight--;
      // во время игры следующий кадр нарисуется сам; на паузе пропущенную перерисовку надо повторить
      if (cur.held) { cur.held = false; if (cur === st && cur.video.paused) kick(); }
    };
    device.queue.onSubmittedWorkDone().then(() => {
      done();
      const lag = performance.now() - t0;
      if (!gpu.ts) ema(lag);      // задержка ответа вместо времени работы, только где меток нет совсем: метка есть не на каждом кадре
      if (newFrame) lagSeen(cur, lag);
    }, done);

    if (snapJob) snapSubmitted(cur, snapJob);

    if (dbgNow) {
      st.dbgBusy = true;
      st.dbgRb.mapAsync(GPUMapMode.READ).then(() => {
        if (!cur.dead) { cur.dbgVals = new Float32Array(cur.dbgRb.getMappedRange().slice(0, 180)); drawDbg(cur); }
        cur.dbgRb.unmap();
        cur.dbgBusy = false;
      }).catch(() => { cur.dbgBusy = false; });
    }

    if (rbH && hdrDo) {
      rbH.busy = true;
      rbH.buf.mapAsync(GPUMapMode.READ).then(() => {
        if (!cur.dead) {
          const u = new Uint32Array(rbH.buf.getMappedRange().slice(0));
          const now = performance.now();
          cur.hPeak.push([now, u[0] / 1000]);
          while (cur.hPeak.length > 1 && now - cur.hPeak[0][0] > 1500) cur.hPeak.shift();
          cur.hArea = u[1] / Math.max(1, cur.qw * cur.qh);
          cur.hFire = u[2] / Math.max(1, cur.qw * cur.qh);
          cur.hFlash = u[3] / Math.max(1, cur.qw * cur.qh);
          hdrIdleSeen(cur, u, now);
        }
        rbH.buf.unmap();
        rbH.busy = false;
      }).catch(() => { rbH.busy = false; });
    }

    if (rbA) {
      rbA.busy = true;
      rbA.buf.mapAsync(GPUMapMode.READ).then(() => {
        if (!cur.dead) { onDehaze(cur, new Uint32Array(rbA.buf.getMappedRange()).slice()); if (cur === st && cur.video.paused) kick(); }
        rbA.buf.unmap();
        rbA.busy = false;
      }).catch(() => { rbA.busy = false; });
    }

    const hasHist = !!(rb && needDown);
    if (rb) {
      rb.busy = true;
      rb.buf.mapAsync(GPUMapMode.READ).then(() => {
        if (cur.dead) return;
        const data = rb.buf.getMappedRange();
        const h = new Uint32Array(data, 0, HIST_BINS).slice();
        if (ts) {
          const t = new BigUint64Array(data, HIST_BINS * 4, 2);
          const ms = Number(t[1] - t[0]) / 1e6;
          if (ms > 0 && ms < 1000) ema(ms);
        }
        rb.buf.unmap();
        rb.busy = false;
        if (hasHist) onStats(cur, h);
      }).catch(() => { rb.busy = false; });
    }
    setVisible(!idlePass && !st.trial, st.soft);
    if (st.vis) st.soft = false;
  }
