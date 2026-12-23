//! HDR: доступность, кривые, режим холста, перенос CSS-фильтра страницы
  // ---- HDR -------------------------------------------------------------------------------------------------------
  // Расширенный диапазон нужен экрану с HDR (matchMedia dynamic-range: high). На обычном экране раздел выключен и холст остаётся прежним.
  // Холст: rgba16float + toneMapping extended; значения выше 1.0 = ярче диффузного белого (sRGB-кодирование, как у обычного холста).
  const hdrMq = window.matchMedia ? matchMedia('(dynamic-range: high)') : null;
  if (hdrMq) hdrMq.addEventListener?.('change', () => { syncUi(); kick(); });
  let hdrBad = '';                      // браузер не принял extended: до перезагрузки страницы HDR не включаем
  const hdrAvail = () => !!(S.hdrForce || (hdrMq && hdrMq.matches));
  const hdrWant = () => S.hdr && (S.hdrStr > 0 || S.hdrFire > 0) && !hdrBad && hdrAvail();
  const hdrCeil = () => Math.min(4, Math.max(1.5, S.hdrCeil / 10));
  // ползунок → сила подъёма: 60% уже ≈ 0,9 от полного подъёма, 100% = полный (источники подходят к потолку, roll-off только у него)
  const hdrCurve = (pct) => 1 - Math.pow(1 - Math.min(1, Math.max(0, pct / 100)), 2.5);
  // «верхняя яркость» относительна сцене: в тёмной сцене (ночной взрыв, выстрел в темноте) порог ниже (но не ниже 0,5: шум и тусклое не трогаем),
  // в обычной и светлой 0,84, как раньше. Ключ T = средняя яркость кадра (гистограмма по центру, медленно вверх, быстрее вниз).
  // Этот порог только для огня и вспышки (их выбирает цвет или рост яркости). Блики (небольшие источники) отдельно требуют ≥ 0,84 (HDR_LOS):
  // отсвет на ткани и листва в тёмной сцене не поднимаются
  const hdrLo = (T) => 0.50 + 0.34 * smooth(0.06, 0.32, T);
  const HDR_LOS = 0.84;                 // «блик» (небольшой яркий источник): только близко к белому, в тёмной сцене порог не снижается (отсвет на ткани, листва)
  const HDR_TAU_SLOW = [1500, 300, 120, 800];   // мс «вспышки»: медленный фон (вверх, вниз), быстрый фон (для скачка), память скачка
  const PLAN_SLOTS = 20, PLAN_STEP = 30, PLAN_BACK = 540;   // смена плана наплывом: рисунков в кольце, не чаще (мс), с каким по давности сравнивать (мс)

  // переключает формат холста; возвращает, включён ли HDR на самом деле
  // keep: переключение «HDR по требованию» (карта источников считается и дальше), состояние вспышки не сбрасывается
  function cfgCanvas(s, hdr, keep) {
    if (s.hdrCfg === hdr) return hdr;
    const { device, format } = gpu;
    if (hdr) {
      s.ctx.configure({ device, format: 'rgba16float', alphaMode: 'opaque', toneMapping: { mode: 'extended' } });
      const cfg = s.ctx.getConfiguration?.();
      if (cfg && (!cfg.toneMapping || cfg.toneMapping.mode !== 'extended')) {
        hdrBad = 'браузер не поддерживает extended-диапазон холста';
        s.ctx.configure({ device, format, alphaMode: 'opaque' });
        s.hdrCfg = false;
        syncUi();
        return false;
      }
    } else {
      s.ctx.configure({ device, format, alphaMode: 'opaque' });
    }
    s.hdrCfg = hdr;
    if (!keep) s.hdrHave = false;
    return hdr;
  }

  // CSS-фильтр, который страница или другой скрипт накладывает на <video> (например, «Резкость видео»: url(#…) contrast(…)).
  // importExternalTexture его не видит, поэтому раньше с включённым ✦ картинка теряла эти фильтры. Читаем вычисленный фильтр
  // у <video> (на миг сняв наше vx-on, которое его обнуляет) и вешаем тот же фильтр на холст.
  let pfKey = '';
  function syncPageFilter() {
    if (!st) return;
    const root = document.documentElement;
    let f = '';
    if (S.pf) {
      const had = root.classList.contains('vx-on');
      if (had) root.classList.remove('vx-on');
      f = getComputedStyle(st.video).filter;
      if (had) root.classList.add('vx-on');
      if (f === 'none') f = '';
    }
    if (f !== st.pageFilter) { st.pageFilter = f; st.canvas.style.filter = f; }
    pfKey = root.className.replace(/\bvx-on\b/, '').trim();
  }
  new MutationObserver(() => {
    const k = document.documentElement.className.replace(/\bvx-on\b/, '').trim();
    if (k !== pfKey) syncPageFilter();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
