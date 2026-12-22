// Pure functions: day records in, trend figures out.
window.Trends = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const vari = a => { const m = mean(a); return a.length > 1 ? a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1) : 0; };
  // Two-sided 95% t values by degrees of freedom.
  const T = [0, 12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23];
  const tcrit = df => df < 11 ? T[Math.max(1, Math.floor(df))] : df < 16 ? 2.2 : df < 21 ? 2.12 : df < 41 ? 2.08 : df < 61 ? 2.02 : 2;
  const MIN = 3, FIRM = 5;

  const compare = (w, o) => {
    const diff = w.length && o.length ? mean(w) - mean(o) : null;
    let signal = 'few';
    if (w.length >= MIN && o.length >= MIN) {
      signal = 'unclear';
      const a = vari(w) / w.length, b = vari(o) / o.length, se = Math.sqrt(a + b);
      const df = se ? (a + b) ** 2 / (a * a / (w.length - 1) + b * b / (o.length - 1)) : 99;
      if (w.length >= FIRM && o.length >= FIRM && Math.abs(diff) >= 0.3 && Math.abs(diff) > tcrit(df) * se) signal = 'clear';
    }
    return { diff, signal, n: w.length, m: o.length, with: mean(w), without: mean(o) };
  };

  // lag 0: pain on the day of the activity. lag 1: pain the day after.
  const activities = (days, lag = 0) => {
    const by = new Map(days.map(d => [d.date, d]));
    const pairs = [];
    for (const d of days) {
      const t = lag ? by.get(shift(d.date, lag)) : d;
      if (t && t.pain != null) pairs.push([d, t.pain]);
    }
    const names = new Map();
    for (const [d] of pairs) for (const a of d.activities) names.set(a.name.toLowerCase(), a.name);
    const out = [];
    for (const [k, name] of names) {
      const has = d => d.activities.filter(a => a.name.toLowerCase() === k);
      const w = pairs.filter(([d]) => has(d).length), o = pairs.filter(([d]) => !has(d).length);
      const r = { name, ...compare(w.map(x => x[1]), o.map(x => x[1])) };
      // Do longer sessions hurt more than shorter ones?
      const timed = w.map(([d, p]) => [has(d).reduce((x, a) => x + (a.mins || 0), 0), p]).filter(x => x[0] > 0);
      const ms = timed.map(x => x[0]).sort((a, b) => a - b), cut = ms[Math.floor(ms.length / 2)];
      const long = timed.filter(x => x[0] >= cut).map(x => x[1]), short = timed.filter(x => x[0] < cut).map(x => x[1]);
      if (long.length >= MIN && short.length >= MIN) r.dose = { cut, long: mean(long), short: mean(short) };
      out.push(r);
    }
    const rank = { clear: 2, unclear: 1, few: 0 };
    return out.sort((a, b) => rank[b.signal] - rank[a.signal] || (b.diff ?? -99) - (a.diff ?? -99));
  };

  const tally = (days, get) => {
    const m = new Map();
    for (const d of days) for (const k of new Set(get(d))) m.set(k, (m.get(k) || 0) + 1);
    return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  };
  const zones = days => {
    const t = tally(days, d => d.spots.map(s => s.zone));
    for (const z of t) z.level = mean(days.flatMap(d => d.spots.filter(s => s.zone === z.name).map(s => s.level)));
    return t;
  };
  const summary = days => {
    const p = days.filter(d => d.pain != null), v = p.map(d => d.pain);
    return { logged: days.length, rated: p.length, avg: mean(v), painDays: v.filter(x => x > 0).length,
      worst: p.reduce((a, b) => !a || b.pain > a.pain ? b : a, null) };
  };
  return { iso, parse, shift, mean, activities, tally, zones, summary, MIN, FIRM };
})();
