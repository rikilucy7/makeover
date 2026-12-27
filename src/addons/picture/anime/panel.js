//! кнопка и панель «Аниме»
  // ---- панель «Аниме» -----------------------------------------------------------------------------------------------------------------------
  // значок: глаз с бликом, как рисуют в аниме
  function anIcon() {
    const el = (tag, attrs) => {
      const x = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const k in attrs) x.setAttribute(k, attrs[k]);
      return x;
    };
    const svgEl = el('svg', { viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    svgEl.append(el('path', { d: 'M2.5 12.5C5 7.8 8.3 5.8 12 5.8s7 2 9.5 6.7c-2.500 3.8-5.8 5.7-9.5 5.7s-7-1.900-9.5-5.700z' }),
      el('circle', { cx: '12', cy: '12', r: '4' }), el('circle', { cx: '13.6', cy: '10.4', r: '1.1', fill: 'currentColor', stroke: 'none' }),
      el('path', { d: 'M5 7L3.5 5M19 7l1.500-2' }));
    return svgEl;
  }

  PANELS.anime = {
    btn: 'a-vxa', index: 12.6, title: 'Аниме', see: 'anime', icon: anIcon,
    reset: ['aWhen', 'amode', 'asize'],
    lit: () => S.on && anMode() > 0,
    toggle: toggleAnime,
    err: () => !!(st && st.an && st.an.err) || (!!anBroken && anMode() > 0),
    build: () => `${headHtml('Аниме')}
      <div class="vx-note">Перерисовывает линии и заливки нейросетью. Только для рисованного: на обычном кино лучше выключить.</div>
      <div class="vx-body">
        ${seg('aWhen', 'Включать', [[0, 'Выкл'], [1, 'Само на аниме'], [2, 'Всегда']])}
        <div class="vx-note" data-see="aWhen">Само: на Kinopub узнаёт аниме по жанру, на остальном ничего не делает.</div>
        ${seg('amode', 'Режим', [[1, 'A'], [2, 'B']])}
        <div class="vx-note" data-see="amode" data-anmode="1"><b>A.</b> Картинка мыльная, линии размытые, грязь от сжатия. Подходит почти всему аниме в 1080p и старому. Чинит сильнее.</div>
        <div class="vx-note" data-see="amode" data-anmode="2"><b>B.</b> Картинка почти чёткая, но линии с лесенкой или ореолами. Подходит почти всему в 720p. Чинит мягче.</div>
        <div class="vx-note" data-see="amode">Не уверены: начните с A. Если линии стали слишком резкими или с ореолами, возьмите B.</div>
        ${seg('asize', 'Размер', [[0, 'Авто'], [1, 'S'], [2, 'M'], [3, 'L'], [4, 'VL'], [5, 'UL']])}
        <div class="vx-note" data-see="asize">Больше размер: чище линии, но сильнее нагрузка. Часто хватает S. Авто берёт самый большой, который тянет видеокарта. Все сети уже встроены (Anime4K).</div>
      </div>
      ${footHtml()}`,
    sync(pop) {
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
      pop.querySelectorAll('[data-anmode]').forEach((x) => { x.style.opacity = +x.dataset.anmode !== S.amode ? '.55' : '1'; });
    },
    tick(pop) { setStat(pop, lastError ? ['Ошибка: ' + lastError] : anStatus(), !!(lastError || (st && st.an && st.an.err))); },
  };
