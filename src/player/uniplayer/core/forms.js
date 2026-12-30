//! строки настроек в окне: галочка, ползунок, выбор из нескольких, шаг «−/+»
    // key: GM-ключ, значение пишется сразу (null: хранит after); after(значение) = применить на ходу
    function setCheck(name, key, on, after) {
      const row = el('label', { class: 'up-set' }), c = el('input', { type: 'checkbox' });
      c.checked = on;
      c.addEventListener('change', () => { if (key) store.set(key, c.checked); if (after) after(c.checked); });
      row.append(el('span', null, name), c);
      return row;
    }
    function setSlider(name, key, value, min, max, step, text, after) {
      const row = el('label', { class: 'up-set' }), out = el('b', null, text(value));
      const r = el('input', { type: 'range', min, max, step });
      r.value = value;
      r.addEventListener('input', () => { store.set(key, +r.value); out.textContent = text(+r.value); if (after) after(+r.value); });
      row.append(el('span', null, name), out, r);
      return row;
    }
    function setChoice(name, key, value, options, after) {
      const row = el('div', { class: 'up-set' }), list = el('div', { class: 'up-seg' });
      for (const [v, text] of options) {
        const b = el('button', { type: 'button', 'aria-pressed': v === value });
        b.textContent = text;
        b.addEventListener('click', () => {
          store.set(key, v);
          for (const x of list.children) x.setAttribute('aria-pressed', x === b);
          if (after) after(v);
        });
        list.appendChild(b);
      }
      row.append(el('span', null, name), list);
      return row;
    }
    // o: { value, step, text(v), change(v) -> что получилось, off: выключено }: «−», «+» и «Сбросить»
    function setStep(name, o) {
      const row = el('div', { class: 'up-set up-step' + (o.off ? ' up-off' : '') }), out = el('b'), bar = el('div', { class: 'up-seg' });
      let value = o.value;
      const paint = () => { out.textContent = o.text(value); };
      const btn = (text, title, next) => {
        const b = el('button', { type: 'button', title });
        b.textContent = text; b.disabled = !!o.off;
        b.addEventListener('click', () => { value = o.change(next()); paint(); });
        bar.appendChild(b);
      };
      btn('−', 'Раньше', () => value - o.step);
      btn('+', 'Позже', () => value + o.step);
      btn('Сбросить', 'Без сдвига', () => 0);
      paint();
      row.append(el('span', null, name), out, bar);
      return row;
    }
