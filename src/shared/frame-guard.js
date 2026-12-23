//! самая первая проверка скриптов без @noframes: в чужом фрейме молчим
  // во фрейме работаем только в своём: Krasview, фильм поверх каталога (тот же домен, id kvl-film)
  if (window.top !== window.self) {
    let f = null; try { f = window.frameElement; } catch (e) { /* чужой домен */ }
    if (!f || f.id !== 'kvl-film' || !/(^|\.)(HOSTS)\.ru$/.test(location.hostname)) return;
  }
