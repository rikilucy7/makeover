//! вставка сборки в конец Плеера: живые настройки, спрятанные кнопки, отказ кнопкам старых скриптов
  // ----- сборка: настройки, кнопки, старые отдельные скрипты -----
  {
    const add0 = core.api.addButton;
    core.api.addButton = function (o) {
      if (o && /^(p-)?(vx|vxf|kf|ka)$/.test(o.name)) throw new Error('Старый скрипт картинки, кадра или звука не нужен рядом с новым Плеером: выключите его в Violentmonkey');
      return add0.apply(this, arguments);
    };
    const look = { accent: 'setAccent', accentOwn: 'setAccentOwn', bar: 'setBar', wheel: 'setWheel' }, live = { cover: 'setCover', barFrames: 'setBarFrames', coverTheme: 'setCoverTheme', coverPat: 'setCoverPat', timeLeft: 'setTimeLeft', hideTime: 'setHideTime', fps: 'setFps', pausehide: 'setPauseHide', awayPause: 'setAwayPause', origBtn: 'setOrigBtn', origSec: 'setOrigBtn', origTop: 'setOrigLook', origRu: 'setOrigLook', origSubs: 'setOrigLook', origVoiceOn: 'setOrigLook', origVoice: 'setOrigLook', subSize: 'setSubLook', subColor: 'setSubLook', subBack: 'setSubLook', subPos: 'setSubLook' };
    for (const k in look) R.on(k, (v) => core[look[k]](v));
    for (const k in live) R.on(k, (v) => { if (core.state.art && !core.state.destroyed) core[live[k]](v); });
    R.on('cmd:journal', () => core.saveJournal());
    R.command('journal');   // пункт меню появляется только там, где плеер работает
    // спрятанные кнопки: только CSS, хоткеи продолжают работать
    const st = D.createElement('style'); st.id = 'riki-buttons';
    const paint = () => { st.textContent = R.buttons.filter((b) => !R.val('btn.' + b[0])).map((b) => b[1].split(',').map((s) => '.up-root ' + s).join(',') + '{display:none!important}').join('\n'); };
    for (const b of R.buttons) R.on('btn.' + b[0], paint);
    const put = () => { paint(); (D.head || D.documentElement).appendChild(st); };
    if (D.documentElement) put(); else D.addEventListener('DOMContentLoaded', put, { once: true });
  }
