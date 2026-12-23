//! источник звука чистым методом браузера, мимо патча старого скрипта звука
  function cleanSource(W, ctx, video) {
    const own = Object.getPrototypeOf(ctx).constructor.prototype.createMediaElementSource;
    if (/\[native code\]/.test(Function.prototype.toString.call(own))) return own.call(ctx, video);
    const f = document.createElement('iframe'); f.style.display = 'none'; (document.body || document.documentElement).appendChild(f);
    try { return f.contentWindow.AudioContext.prototype.createMediaElementSource.call(ctx, video); } finally { f.remove(); }
  }
