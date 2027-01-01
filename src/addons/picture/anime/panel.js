//! кнопка и панель «Аниме»
  // ---- панель «Аниме» -----------------------------------------------------------------------------------------------------------------------
  PANELS.anime = {
    btn: 'a-vxa', index: 12.6, title: 'Аниме', see: 'anime', wide: true, icon: rkIcon('anime'),
    reset: ['aWhen', 'amode', 'asize'],
    lit: () => S.on && anMode() > 0,
    toggle: toggleAnime,
    err: () => !!(st && st.an && st.an.err) || (!!anBroken && anMode() > 0),
    build: () => `${headHtml('Аниме')}
      <div class="vx-note">Перерисовывает линии и заливки нейросетью. Только для рисованного: на обычном кино лучше выключить.</div>
      <div class="vx-body rk-cols">
        <div data-see-box>
        ${seg('aWhen', 'Включать', [[0, 'Выкл'], [1, 'Само на аниме'], [2, 'Всегда']])}
        <div class="vx-note" data-see="aWhen">Само узнаёт рисованное по кадрам, обычно за полминуты. Плавные и нарисованные на компьютере мультфильмы может пропустить, тогда включите «Аниме» в «Улучшениях»: запомнится для фильма или всего сериала. Ошиблось: нажмите «Не аниме» или кнопку «Аниме». Выберите «Само» ещё раз, чтобы посмотреть на кадры заново.</div>
        ${seg('asize', 'Размер', [[0, 'Авто'], [1, 'S'], [2, 'M'], [3, 'L'], [4, 'VL'], [5, 'UL']])}
        <div class="vx-note" data-see="asize">Больше размер: чище линии, но сильнее нагрузка. Часто хватает S. Авто берёт самый большой, который тянет видеокарта. Все сети уже встроены (Anime4K).</div>
        </div>
        <div data-see-box>
        ${seg('amode', 'Режим', [[1, 'A'], [2, 'B']])}
        <div class="vx-note" data-see="amode" data-anmode="1"><b>A.</b> Картинка мыльная, линии размытые, грязь от сжатия. Подходит почти всему аниме в 1080p и старому. Чинит сильнее.</div>
        <div class="vx-note" data-see="amode" data-anmode="2"><b>B.</b> Картинка почти чёткая, но линии с лесенкой или ореолами. Подходит почти всему в 720p. Чинит мягче.</div>
        <div class="vx-note" data-see="amode">Не уверены: начните с A. Если линии стали слишком резкими или с ореолами, возьмите B.</div>
        </div>
      </div>
      ${footHtml()}`,
    sync(pop) {
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
      pop.querySelectorAll('[data-anmode]').forEach((x) => { x.style.opacity = +x.dataset.anmode !== S.amode ? '.55' : '1'; });
    },
    tick(pop) { setStat(pop, lastError ? ['Ошибка: ' + lastError] : anStatus(), !!(lastError || (st && st.an && st.an.err))); },
  };
