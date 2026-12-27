//! панель «HDR»
  const hdrLit = () => S.on && S.hdr && hdrAvail() && !hdrBad;

  PANELS.hdr = {
    btn: 'a-vxh', index: 12.2, title: 'HDR', key: 'H', see: 'hdr',
    icon: svg('<rect x="1.5" y="6" width="21" height="12" rx="2.5"/><text x="12" y="14.8" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">HDR</text>'),
    reset: ['hdrStr', 'hdrFire', 'hdrGlow', 'hdrCeil', 'hdrIdle', 'hdrZone', 'hdrCs', 'hdrSnd', 'hdrSplit'],
    lit: hdrLit,
    toggle: toggleHdr,
    build: () => `${headHtml('HDR', 'hdr')}
      <div class="vx-note" data-hdr-note></div>
      <div class="vx-body">
        ${slider('hdrStr', 'Блики')}
        ${slider('hdrFire', 'Огонь и вспышки')}
        ${slider('hdrGlow', 'Свечение')}
        ${slider('hdrCeil', 'Предел яркости', { min: 15, max: 40 })}
        ${sect('hdr', 'Ещё', `
          ${sw('hdrZone', 'Не трогать субтитры')}
          ${sw('hdrCs', 'Темнее вокруг огня')}
          ${sw('hdrSnd', 'Вспышка по звуку')}
          ${sw('hdrSplit', 'Шторка: слева без HDR')}
          ${sw('hdrIdle', 'Отдыхать без огня и бликов')}`)}
      </div>
      ${footHtml()}`,
    sync(pop) {
      const av = hdrAvail(), note = pop.querySelector('[data-hdr-note]');
      pop.querySelector('.vx-body').classList.toggle('vx-off', !av || !S.on);
      note.textContent = hdrBad ? 'HDR выключен: ' + hdrBad : av ? '' : 'Этот экран не показывает HDR';
      note.hidden = !note.textContent;
    },
    tick(pop) {
      const out = stateLines() || [];
      if (S.nums && st && S.on && S.hdr && hdrWant() && !st.pass && !st.eased.includes('hdr') && !st.eased.includes('canvas')) {
        if (S.hdrStr <= 0 && S.hdrFire <= 0) out.push('блики и огонь 0, как без HDR');
        else if (st.hIdleOn) out.push('в кадре нет источников, обычный холст');
        else if (st.hdrCfg) {
          const pk = st.hPeak.reduce((m, [, g]) => Math.max(m, g), 1);
          out.push(`пик ×${pk.toFixed(1)} из ×${hdrCeil().toFixed(1)} · поднято ${(st.hArea * 100).toFixed(1)}% кадра · порог ${hdrLo(st.T).toFixed(2)}`);
          if (st.hFire > 0.002 || st.hFlash > 0.002) out.push(`огонь ${(st.hFire * 100).toFixed(1)}% кадра · вспышка ${(st.hFlash * 100).toFixed(1)}% кадра`);
        }
        if (S.hdrIdle && st.hAllMs > 2000) out.push(`по требованию: ${st.hIdleOn ? 'отдыхает' : 'работает'} · отдых ${Math.round(st.hIdleMs / st.hAllMs * 100)}% за ~30 с · просыпался ${st.hWake} раз`);
        if (S.hdrSnd) out.push(st.snd && st.snd.live ? `звук ↔ вспышка: ударов ${st.snd.n}` : 'звук ↔ вспышка: нет звука от дополнения «Плеер: звук»');
      }
      setStat(pop, out, lastError);
    },
  };
