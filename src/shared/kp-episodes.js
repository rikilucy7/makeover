//! Серии сериала: сезоны из кода страницы Kinopub и модель графика оценок. Только чистые функции.

// данные плеера в inline-скрипте страницы: { item: номер на сайте | '', seasons: [{ season, count }] }; null — это не тот скрипт
function kpSerial(code) {
  const list = /PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/.exec(code);
  if (!list) return null;
  let seasons;
  try { seasons = JSON.parse(list[1]); } catch (e) { return null; }
  if (!Array.isArray(seasons)) return null;
  const number = (name) => (new RegExp(name + '\\s*=\\s*["\']?(\\d+)').exec(code) || [])[1] || '';
  return { item: number('PLAYER_ITEM_ID'), seasons };
}

// show: Map(сезон -> [[серия, ГГГГММДД | 0, оценка×10 | 0, название]]); site: сезоны сайта; today: ГГГГММДД.
// match: нумерация сезона сходится с сайтом (иначе ни названий, ни переходов); chart: оценок хватает на график
function episodeModel(show, site, today) {
  const count = new Map((site || []).map((s) => [+(s && s.season), +(s && s.count)]));
  const seasons = [];
  let total = 0, rated = 0, best = null;
  for (const [season, rows] of show) {
    const eps = rows.filter((r) => !r[1] || r[1] <= today).map((r) => ({ season, n: r[0], rating: r[2], name: r[3] }));
    if (!eps.length) continue;
    for (const e of eps) {
      total++;
      if (e.rating) rated++;
      if (e.rating && (!best || e.rating > best.rating)) best = e;
    }
    seasons.push({ season, eps, match: Math.abs(count.get(season) - eps.length) <= 1 });
  }
  return { seasons, best, total, chart: total >= 4 && rated >= total * 0.6 };
}
