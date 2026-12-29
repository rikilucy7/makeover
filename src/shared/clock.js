// длительность в минутах, как на постерах: 158 → «2ч 38м»; пробел неразрывный
const rikiClock = (min) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}ч\u00a0${String(m % 60).padStart(2, '0')}м`;
};
