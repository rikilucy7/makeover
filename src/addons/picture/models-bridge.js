//! мир расширения: по запросу страницы скачивает модель. Адреса вшиты сборщиком (MODEL_URLS), страница называет только id
const MODEL_RUN = {};
const modelSay = (id, d) => document.dispatchEvent(new CustomEvent('riki-model', { detail: JSON.stringify(Object.assign({ id }, d)) }));
document.addEventListener('riki-model-abort', (ev) => { const r = MODEL_RUN[String(ev.detail)]; if (r) r.abort(); });
document.addEventListener('riki-model-get', (ev) => {
  const id = String(ev.detail);
  if (!Object.prototype.hasOwnProperty.call(MODEL_URLS, id)) return;
  modelSay(id, { ack: 1 });
  if (MODEL_RUN[id]) return;
  const end = (d) => { delete MODEL_RUN[id]; modelSay(id, d); };
  MODEL_RUN[id] = rikiXhr({
    method: 'GET', url: MODEL_URLS[id], responseType: 'arraybuffer', anonymous: true, timeout: 900000,
    onprogress: (r) => modelSay(id, { got: r.loaded }),
    onerror: () => end({ err: 'net' }), ontimeout: () => end({ err: 'timeout' }), onabort: () => end({ err: 'abort' }),
    onload: (r) => {
      if (r.status !== 200 || !r.response) { end({ err: 'http', status: r.status }); return; }
      const u = new Uint8Array(r.response);
      for (let at = 0; at < u.length; at += 786432) {
        let s = '';
        const part = u.subarray(at, at + 786432);
        for (let i = 0; i < part.length; i += 8192) s += String.fromCharCode.apply(null, part.subarray(i, i + 8192));
        modelSay(id, { part: btoa(s) });
      }
      end({ done: 1 });
    },
  });
});
