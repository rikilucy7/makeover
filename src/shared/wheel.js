//! Колесо над картой только меняет масштаб: два пальца, колесо мыши и щипок. Двигают карту перетаскиванием и стрелками.
//! Общая для «Карты кино» и «Моей карты»; своя на каждую карту (помнит темп).
//! rikiWheel(now?) -> (event, height) => множитель масштаба (1 — менять нечего).
//! Мышь и трекпад не различаются. Направление как в Google Картах: deltaY < 0 приближает. Это колесо «от себя» и два пальца вверх;
//! с «естественной прокруткой» macOS — два пальца вниз.
  const rikiWheel = (now = () => performance.now()) => {
    const STEP = 100, K = .0018;       // не больше STEP пикселей прокрутки за событие; щелчок мыши ≈ 1,2 раза
    const BURST = .5, RATE = 1.8;      // темп в натуральных логарифмах: инерция трекпада не уносит карту к пределу
    let left = BURST, last = -1e9;
    return (e, height) => {
      const unit = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? height : 1;
      const d = e.deltaY * unit;
      // щипок на трекпаде приходит колесом с ctrlKey: пальцы врозь — deltaY < 0 в любой системе
      if (e.ctrlKey) return Math.exp(-Math.max(-30, Math.min(30, d)) * .01);
      const t = now();
      left = Math.min(BURST, left + Math.max(0, t - last) / 1000 * RATE);
      last = t;
      const want = Math.max(-STEP, Math.min(STEP, d)) * -K;
      const step = Math.max(-left, Math.min(left, want));
      left -= Math.abs(step);
      return Math.exp(step);
    };
  };
