//! последний кадр на обложке: снимок в момент паузы или ухода, показ под «Продолжить»
    /*@include ../../../shared/idb.js*/
    // Кадры лежат в IndexedDB неделю. При закрытии вкладки её запись может не успеть, поэтому самый свежий кадр ещё и в localStorage
    // (up-frame: id, перевод строки, картинка); при следующем запуске он перекладывается к остальным.
    // up-frames: [[id, секунда, когда снят, яркость на обложке], …]
    const LF = { LIST: 'up-frames', LAST: 'up-frame', WEEK: 7 * 864e5, WIDTH: 2560, NEAR: 20 };
    const lfStore = rikiIdb('up-frames');
    const lfOn = () => store.get('coverLast', true) !== false;
    const lfFresh = (r) => Date.now() - r[2] < LF.WEEK;
    const lfFail = (e) => log('последний кадр:', e && e.name);
    function lfList() { try { return JSON.parse(localStorage.getItem(LF.LIST)) || []; } catch (e) { return []; } }
    function lfLast() {
      const s = localStorage.getItem(LF.LAST) || '', n = s.indexOf('\n');
      return { id: s.slice(0, Math.max(0, n)), img: s.slice(n + 1) };
    }
    // чем светлее сцена, тем сильнее приглушаем: снег не слепит, ночь остаётся видна
    function lfDim(frame) {
      const c = D.createElement('canvas'); c.width = c.height = 16;
      const x = c.getContext('2d'); x.drawImage(frame, 0, 0, 16, 16);
      const p = x.getImageData(0, 0, 16, 16).data;
      let sum = 0;
      for (let i = 0; i < p.length; i += 4) sum += 0.21 * p[i] + 0.72 * p[i + 1] + 0.07 * p[i + 2];
      return +Math.min(0.75, Math.max(0.35, 0.2 / (sum / 256 / 255 || 0.01))).toFixed(2);
    }
    function lfSave(media, t) {
      const v = S.video, list = lfList(), was = list.find((r) => r[0] === media.id);
      // снимаем только то, что потом предложим продолжить; кадр на экране должен быть кадром этой секунды
      if (!lfOn() || !worthResume(t, v.duration) || Math.abs(t - v.currentTime) > 1 || v.seeking || v.readyState < 2 || (was && Math.abs(was[1] - t) < 0.5)) return;
      try {
        const c = D.createElement('canvas');
        c.width = Math.min(LF.WIDTH, v.videoWidth); c.height = Math.round(c.width * v.videoHeight / v.videoWidth);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const img = c.toDataURL('image/jpeg', 0.85), row = [media.id, t, Date.now(), lfDim(c)];
        lfStore.set(media.id, img).catch(lfFail);
        localStorage.setItem(LF.LIST, JSON.stringify(list.filter((r) => r !== was).concat([row])));
        localStorage.setItem(LF.LAST, media.id + '\n' + img);
      } catch (e) { lfFail(e); }
    }
    // кадр годится, только если место то же: фильм могли досматривать на другом устройстве
    const lfFind = (media, t) => (lfOn() && lfList().find((r) => r[0] === media.id && lfFresh(r) && Math.abs(r[1] - t) <= LF.NEAR)) || null;
    async function lfImage(id) {
      const last = lfLast();
      if (last.id === id) return last.img;
      try { return await lfStore.get(id); } catch (e) { lfFail(e); return ''; }
    }
    // при запуске: свежий кадр к остальным, старше недели удалить
    async function lfTidy() {
      const list = lfList(), last = lfLast(), old = list.filter((r) => !lfFresh(r));
      try {
        if (last.id && !old.some((r) => r[0] === last.id)) await lfStore.set(last.id, last.img);
        if (!old.length) return;
        for (const r of old) await lfStore.del(r[0]);
        if (old.some((r) => r[0] === last.id)) localStorage.removeItem(LF.LAST);
        localStorage.setItem(LF.LIST, JSON.stringify(lfList().filter(lfFresh)));
      } catch (e) { lfFail(e); }
    }
