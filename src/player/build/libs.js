//! библиотеки плеера из @resource: исполняются, только когда нужны
const lib = (() => {
  const got = {};
  return (name) => {
    if (name in got) return got[name];
    got[name] = null;
    try {
      const code = R.lib(name);
      if (code) { const m = { exports: {} }; new Function('module', 'exports', 'define', code).call(window, m, m.exports, undefined); got[name] = m.exports.default || m.exports; }
    } catch (e) { console.warn('[' + R.id + '] библиотека ' + name + ' не загрузилась:', e); }
    return got[name];
  };
})();
