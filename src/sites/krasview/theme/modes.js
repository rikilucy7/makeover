//! режим темы: авто, тёмная, светлая
    // Сайт один, а доменов несколько (zseek, smartkino, sersoap, hlamer); разметка и
    // krasview.min.css везде одинаковые. У сайта нет ни CSS-переменных, ни своей темы,
    // поэтому перекрашиваем «в лоб»: свои переменные --kv-* + переопределение правил сайта.
    // Выбор темы хранится через GM_setValue, то есть общий для всех доменов.

    const html = document.documentElement;
    const KEY = 'mode';
    const MODES = ['auto', 'dark', 'light'];
    const NAMES = { auto: 'Авто', dark: 'Тёмная', light: 'Светлая' };
    const sysDark = window.matchMedia('(prefers-color-scheme: dark)');

    let btn = null;  // кнопка темы (появится после разбора шапки)
    let mode = GM_getValue(KEY, 'auto');
    if (!MODES.includes(mode)) mode = 'auto';
