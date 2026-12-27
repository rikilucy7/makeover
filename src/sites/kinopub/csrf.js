//! Свежий ключ формы (CSRF). Сайт кладёт его в <meta> один раз, при загрузке, а сверяет с cookie. Cookie сменилась (долгий фильм, заход с
//! другой вкладки) — страница шлёт старый ключ, и закладки, «просмотрено», голоса получают 400 до самого обновления страницы.
//! До действия сайт в этом случае не доходит, поэтому повторять безопасно даже переключатели.
//! Файл входит в оба мира: в catalog.js (свои запросы) и в csrf-page.js (запросы самого сайта).
  // send — fetch нужного мира. Ответ 400: берём ключ со свежей страницы и повторяем один раз; ключа из заголовка сайту достаточно
  async function csrfFetch(send, url, init) {
    const r = await send(url, init);
    if (r.status !== 400) return r;
    const META = 'meta[name="csrf-token"]', to = document.querySelector(META);
    const text = await send('/favorites', { credentials: 'same-origin' }).then((p) => (p.ok ? p.text() : ''), () => '');
    const from = new DOMParser().parseFromString(text, 'text/html').querySelector(META);
    if (!to || !from || !from.content) return r;
    to.content = from.content;
    const headers = new Headers(init.headers);
    headers.set('X-CSRF-Token', from.content);
    return send(url, { ...init, headers });
  }
