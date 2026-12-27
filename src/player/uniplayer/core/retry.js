//! паузы между повторами, когда сервер не отдаёт видео: одно правило на старт, куски и свежие ссылки
    // Первые три попытки идут почти сразу, дальше паузы растут: у серверов бывает лимит на число запросов, и частые повторы его только продлевают.
    // n: сколько попыток сорвалось подряд, step: какая пауза следующая, at: когда следующая, http: что ответил сервер (0: не ответил). Видео и звук стучатся вместе, в один момент.
    const RT = { n: 0, step: 0, at: 0, http: 0 };
    const RT_PAUSES = [1, 2, 3, 10, 20, 30], RT_QUICK = 3, RT_MAX = 12, RT_NET = 8, RT_FORGET = 60000;   // с; после стольких попыток старт сдаётся; с, потолок без ответа (нет сети); мс
    // сколько мс ждать. Ответ 4xx (429 «слишком часто», 403) — отказ намеренный: быстрых попыток нет
    function retryPause(http) {
      const now = performance.now(), h = http || 0;
      if (RT.at > now) return RT.at - now;
      if (now - RT.at > RT_FORGET) RT.n = RT.step = 0;
      if (h >= 400 && h < 500) RT.step = Math.max(RT.step, RT_QUICK);
      const sec = RT_PAUSES[Math.min(RT.step++, RT_PAUSES.length - 1)];
      RT.n++;
      const ms = (h ? sec : Math.min(sec, RT_NET)) * 1000 * (1 + Math.random() * 0.2);   // разброс: чтобы много плееров не стучались разом
      RT.at = now + ms; RT.http = h;
      return ms;
    }
    const retryOver = () => RT.n >= RT_MAX;
    function retryReset() { RT.n = RT.step = RT.at = 0; }
    // строка для подписи под кружком
    function retryText() {
      const left = Math.ceil((RT.at - performance.now()) / 1000), why = RT.http === 429 ? 'Слишком много запросов' : RT.http ? 'Сервер отказал' : 'Сервер не отвечает';
      return { what: left > 0 ? why + ', повтор через ' + left + ' с' : 'Пробую снова', more: 'попытка ' + (RT.n + 1) + (RT.http ? ' · ответ сервера ' + RT.http : '') };
    }
