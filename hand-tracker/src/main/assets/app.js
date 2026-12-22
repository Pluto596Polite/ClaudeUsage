{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const T = window.Trends, H = window.Hand, N = window.Native;
const PRESETS = ['Typing', 'Mouse use', 'Phone use', 'Writing by hand', 'Driving', 'Cooking', 'Cleaning', 'Lifting', 'Gripping tools', 'Gym', 'Sport', 'Gaming', 'Cold exposure', 'Rested hand'];
const SIGNS = ['Pale, white or blue', 'Cold hand', 'Numb', 'Tingling', 'Swollen', 'Weak grip', "Can't move fingers", 'Visible veins', 'Sore or ulcer'];
const KINDS = ['Aching', 'Sharp', 'Burning', 'Throbbing', 'Cramping', 'Tender to touch'];
const EFFORT = ['Light', 'Medium', 'Heavy'];
const DATE = /^\d{4}-\d\d-\d\d$/;
const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => T.iso(new Date());
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const press = (b, on) => (b.setAttribute('aria-pressed', on), b);
const nice = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => T.parse(s).toLocaleDateString(undefined, o);
const WORDS = ['No pain', 'Mild', 'Uncomfortable', 'Moderate', 'Severe', 'Worst possible'];
const tone = (e, p) => { e.style.setProperty('--c', css(p)); e.style.setProperty('--ci', p >= 3 ? '#fff' : '#3a1512'); return e; };
const withIcon = (b, k) => { b.insertAdjacentHTML('afterbegin', icon(k)); return b; }; // icon shapes are ours, never typed text
const actIcon = n => PRESETS.find(p => p.toLowerCase() === n.toLowerCase()) || 'other';
const f1 = v => v == null ? '–' : v.toFixed(1);

// ---- records ----
const num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const vec = v => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'number' && isFinite(x)) ? v : null;
const arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
// Pain runs 1 to 5, with 0 for none. Days saved by the first version used 0 to 10 and carry no scale mark.
const pain5 = (r, v, low, d) => { const x = num(v, low, r?.scale === 5 ? 5 : 10, d); return Math.ceil(r?.scale === 5 ? x : x / 2); };
const clean = (r, date) => ({
  date, scale: 5, updated: str(r?.updated, 60),
  checks: arr(r?.checks).map(c => ({ id: str(c.id, 40) || uid(), at: /^\d\d:\d\d$/.test(c.at) ? c.at : '', pain: pain5(r, c.pain, 0, 0) })),
  spots: arr(r?.spots).filter(s => vec(s.p) && vec(s.n)).map(s => ({ id: str(s.id, 40) || uid(), p: s.p, n: s.n, zone: str(s.zone, 80) || H.zone(s.p, s.n),
    level: pain5(r, s.level, 1, 3), kind: KINDS.includes(s.kind) ? s.kind : KINDS[0], size: ['s', 'm', 'l'].includes(s.size) ? s.size : 'm' })),
  activities: arr(r?.activities).filter(a => str(a.name, 40).trim()).map(a => ({ id: str(a.id, 40) || uid(), name: str(a.name, 40).trim(),
    mins: a.mins == null ? null : Math.round(num(a.mins, 0, 1440, 0)), effort: EFFORT.includes(a.effort) ? a.effort : 'Medium' })),
  signs: (Array.isArray(r?.signs) ? r.signs : []).filter(s => SIGNS.includes(s)),
  meds: str(r?.meds, 200), notes: str(r?.notes, 2000),
});
const isEmpty = r => !(r.checks.length || r.spots.length || r.activities.length || r.signs.length || r.meds || r.notes);
// A day's pain is its worst reading; null means pain wasn't rated.
const score = r => { const v = [...r.checks.map(c => c.pain), ...r.spots.map(s => s.level)]; return v.length ? Math.max(...v) : null; };

// ---- storage: the phone's own files, or this browser when opened on a computer ----
const LS = 'hand-tracker';
const local = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
const store = {
  all: () => N ? JSON.parse(N.loadAll()) : local(),
  // Returns '' when saved, or the newer stored copy when another surface wrote first.
  save(r, expect) {
    if (N) return N.save(r.date, JSON.stringify(r), expect);
    const a = local(); a.days = { ...a.days, [r.date]: r }; localStorage.setItem(LS, JSON.stringify(a)); return '';
  },
  remove(d) { if (N) return N.remove(d); const a = local(); if (a.days) delete a.days[d]; localStorage.setItem(LS, JSON.stringify(a)); },
  settings(s) { if (N) return N.saveSettings(JSON.stringify(s)); localStorage.setItem(LS, JSON.stringify({ ...local(), settings: s })); },
};
let days = {}, demo = null, base = null;
const load = () => { const a = store.all(); days = {}; for (const d in a.days || {}) if (DATE.test(d)) days[d] = clean(a.days[d], d); return a.settings || {}; };
const cfg = { reminders: [{ id: uid(), time: '20:00', days: [0, 1, 2, 3, 4, 5, 6], on: true }], skip: 0, snooze: 30, pinned: false, quick: [], ...load() };

let cur = today(), rec, sel = null, tab = 'log', timer, wasToday = today();
const copy = x => JSON.parse(JSON.stringify(x));
const open = d => { flush(); cur = d; rec = clean(copy(days[d] || {}), d); base = copy(rec); sel = null; renderLog(); };
const merge = theirs => { // keep my edits, add what the widget or notification logged meanwhile
  for (const k of ['checks', 'activities']) {
    const mine = new Set(rec[k].map(x => x.id)), old = new Set(base[k].map(x => x.id)), now = new Set(theirs[k].map(x => x.id));
    rec[k] = rec[k].filter(x => now.has(x.id) || !old.has(x.id)).concat(theirs[k].filter(x => !old.has(x.id) && !mine.has(x.id)));
  }
};
const flush = () => {
  if (!timer) return;
  clearTimeout(timer); timer = null;
  try {
    for (let i = 0; i < 4; i++) {
      const expect = base.updated;
      rec.updated = isEmpty(rec) ? '' : Date.now() + '-' + uid();
      if (isEmpty(rec)) { store.remove(cur); delete days[cur]; base = copy(rec); break; }
      const newer = store.save(rec, expect);
      if (!newer) { days[cur] = copy(rec); base = copy(rec); break; }
      const theirs = clean(JSON.parse(newer), cur);
      merge(theirs); base = theirs;
      if (i === 3) throw Error('busy');
    }
    $('#saved').textContent = 'Saved';
  } catch (e) { $('#saved').textContent = 'Not saved: the phone refused the write'; }
};
const touch = () => { $('#saved').textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(flush, 300); };
addEventListener('pagehide', flush);

window.onNativeChange = d => { // called by the app after a widget or notification tap
  if (demo) { load(); return; }
  flush(); load();
  if (d === cur || !d) { rec = clean(copy(days[cur] || {}), cur); base = copy(rec); if (tab === 'log') renderLog(); }
  if (tab !== 'log') show(tab);
};

// ---- toast ----
let toastT;
const toast = (msg, undo) => {
  const t = $('#toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = msg; b.hidden = !undo; t.hidden = false;
  b.onclick = () => { undo(); t.hidden = true; };
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, undo ? 7000 : 4000);
};
const undoable = (msg, change) => {
  const before = copy(rec), day = cur; change(); touch(); renderLog();
  toast(msg, () => { if (cur !== day) open(day); rec = { ...before, updated: rec.updated }; touch(); renderLog(); });
};

// ---- log ----
const paintLog = () => H.paint(rec.spots, false, rec.spots.findIndex(s => s.id === sel));
const names = () => { // most used first, then the presets
  const m = new Map();
  for (const d of Object.values(days)) for (const a of d.activities) { const k = a.name.toLowerCase(); m.set(k, { name: a.name, n: (m.get(k)?.n || 0) + 1 }); }
  const used = [...m.values()].sort((a, b) => b.n - a.n).map(x => x.name);
  return used.concat(PRESETS.filter(p => !m.has(p.toLowerCase())));
};
const addSpot = (p, n, zone) => {
  const s = { id: uid(), p: p.map(v => +v.toFixed(3)), n: n.map(v => +v.toFixed(3)), zone: zone || H.zone(p, n), level: 3, kind: KINDS[0], size: 'm' };
  rec.spots.push(s); sel = s.id; touch(); renderLog(); H.face(s);
};
const addCheck = v => {
  const now = new Date(), at = cur === today() ? String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') : '';
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), lastC = rec.checks.at(-1);
  // A second tap within two minutes corrects the first.
  if (lastC && (at ? lastC.at && mins(at) - mins(lastC.at) >= 0 && mins(at) - mins(lastC.at) < 2 : !lastC.at)) lastC.pain = v;
  else rec.checks.push({ id: uid(), at, pain: v });
  touch(); renderChecks(); renderAlert();
};
const addAct = name => {
  name = name.trim().slice(0, 40); if (!name) return;
  if (rec.activities.some(a => a.name.toLowerCase() === name.toLowerCase())) return;
  rec.activities.push({ id: uid(), name, mins: null, effort: 'Medium' }); touch(); renderActs();
};
const renderChecks = () => {
  const isToday = cur === today(), lastC = rec.checks.at(-1);
  $('#nowtitle').textContent = isToday ? 'Pain right now' : 'Worst pain that day';
  $('#now').replaceChildren(...Array.from({ length: 6 }, (_, i) => press(el('button', { textContent: i || 'None', onclick: () => addCheck(i) }), lastC?.pain === i)));
  $$('#now button').forEach((b, i) => tone(b, i));
  $('#nowval').replaceChildren(...(lastC ? [tone(el('b', { textContent: lastC.pain }), lastC.pain), WORDS[lastC.pain]] : ['1 is mild, 5 is the worst']));
  $('#checks').replaceChildren(...rec.checks.map(c => el('button', { textContent: `${c.at ? c.at + ' · ' : ''}${c.pain || 'none'}  ×`, ariaLabel: `Remove pain ${c.pain} ${c.at}`,
    onclick: () => undoable('Reading removed', () => rec.checks = rec.checks.filter(x => x.id !== c.id)) })));
};
const renderAlert = () => {
  const danger = (score(rec) ?? 0) >= 4 || rec.signs.some(s => ['Pale, white or blue', "Can't move fingers"].includes(s)) || (rec.signs.includes('Cold hand') && rec.signs.includes('Numb'));
  $('#alert').hidden = !danger;
  $('#alert').textContent = 'This can be a sign of blocked blood flow. If it is sudden, new or getting worse, call your local emergency number now (112 works from most mobiles). Don\'t wait to see a pattern.';
};
const removeSpot = s => undoable('Sore place removed', () => { rec.spots = rec.spots.filter(x => x.id !== s.id); sel = null; });
const slider = s => { // the sheet and the hand each show one; they change together
  const row = el('div', { className: 'scale five', role: 'group', ariaLabel: 'Pain level, ' + s.zone }, ...[1, 2, 3, 4, 5].map(v => tone(press(el('button', { textContent: v, title: WORDS[v], onclick: () => {
    s.level = v; touch(); paintLog(); renderAlert();
    $$(`[data-spot="${CSS.escape(s.id)}"]`).forEach(e => { if (e.children.length) [...e.children].forEach((c, i) => press(c, i + 1 === v)); else tone(e, v).textContent = v; });
  } }), v === s.level), v)));
  row.dataset.spot = s.id;
  return row;
};
const badge = s => { const b = tone(el('b', { className: 'badge', textContent: s.level }), s.level); b.dataset.spot = s.id; return b; };
const renderSpotbar = () => {
  const s = tab === 'log' && rec.spots.find(x => x.id === sel), bar = $('#spotbar');
  bar.hidden = !s; $('#views').hidden = !!s; $('#tapme').hidden = tab !== 'log' || rec.spots.length > 0;
  if (s) bar.replaceChildren(el('div', {}, badge(s), el('span', { textContent: s.zone }), el('button', { textContent: 'Remove', onclick: () => removeSpot(s) }), el('button', { className: 'ok', textContent: 'Done', onclick: () => { sel = null; renderSpots(); paintLog(); } })), slider(s));
};
const renderSpots = () => {
  $('#spothint').hidden = rec.spots.length > 0;
  $('#spots').replaceChildren(...rec.spots.map(s => {
    const on = s.id === sel, choose = (key, opts, label) => {
      const x = el('select', { ariaLabel: label }, ...opts.map(([v, t]) => el('option', { value: v, textContent: t })));
      x.value = s[key]; x.onchange = () => { s[key] = x.value; touch(); paintLog(); renderSpots(); }; return x;
    };
    const head = el('button', { className: 'spot', onclick: () => { sel = on ? null : s.id; if (!on) H.face(s); renderSpots(); paintLog(); } }, badge(s), el('span', {}, s.zone, el('small', { textContent: s.kind })), el('em', { textContent: on ? 'Close' : 'Edit' }));
    head.setAttribute('aria-expanded', on);
    return el('div', { className: 'card' + (on ? ' sel' : '') }, head, ...(on ? [slider(s), el('div', { className: 'row2' }, choose('kind', KINDS.map(k => [k, k]), 'Kind of pain'), choose('size', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], 'Size')),
      el('button', { className: 'text danger', textContent: 'Remove this place', onclick: () => removeSpot(s) })] : []));
  }));
  renderSpotbar();
};
const renderActs = () => {
  $('#acts').replaceChildren(...rec.activities.map(a => {
    const mins = el('input', { inputMode: 'numeric', value: a.mins ?? '', placeholder: 'minutes', ariaLabel: 'Minutes of ' + a.name });
    const set = v => { a.mins = v == null || isNaN(v) ? null : Math.max(0, Math.min(1440, Math.round(v))); touch(); };
    mins.oninput = () => set(mins.value.trim() === '' ? null : +mins.value);
    const bump = n => () => { set((a.mins || 0) + n); mins.value = a.mins; };
    const eff = el('select', { ariaLabel: 'Effort' }, ...EFFORT.map(x => el('option', { textContent: x, value: x })));
    eff.value = a.effort; eff.onchange = () => { a.effort = eff.value; touch(); };
    return el('div', { className: 'card' }, withIcon(el('header', {}, el('b', { textContent: a.name }), el('button', { textContent: 'Remove', onclick: () => undoable(a.name + ' removed', () => rec.activities = rec.activities.filter(x => x.id !== a.id)) })), actIcon(a.name)),
      el('div', { className: 'row2' }, el('div', { className: 'step' }, el('button', { textContent: '−', ariaLabel: '15 minutes less', onclick: bump(-15) }), mins, el('button', { textContent: '+', ariaLabel: '15 minutes more', onclick: bump(15) })), eff));
  }));
  const have = new Set(rec.activities.map(a => a.name.toLowerCase()));
  $('#actchips').replaceChildren(...names().filter(n => !have.has(n.toLowerCase())).slice(0, 16).map(n => withIcon(el('button', { textContent: n, onclick: () => addAct(n) }), actIcon(n))));
  const prev = Object.keys(days).filter(d => d < cur && days[d].activities.length).sort().at(-1), b = $('#copyday');
  b.hidden = !prev || rec.activities.length > 0;
  if (prev) { b.textContent = 'Same as ' + nice(prev); b.onclick = () => { rec.activities = days[prev].activities.map(a => ({ ...a, id: uid() })); touch(); renderActs(); }; }
};
const renderSigns = () => $('#signs').replaceChildren(...SIGNS.map(s => press(el('button', { textContent: s, onclick: () => {
  rec.signs = rec.signs.includes(s) ? rec.signs.filter(x => x !== s) : [...rec.signs, s]; touch(); renderSigns(); renderAlert(); } }), rec.signs.includes(s))));
const renderWeek = () => {
  const mon = T.shift(cur, -((T.parse(cur).getDay() + 6) % 7));
  $('#week').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const d = T.shift(mon, i), r = d === cur ? rec : days[d], p = r ? score(r) : null;
    const b = press(el('button', { disabled: d > today(), onclick: () => open(d) }, el('small', { textContent: nice(d, { weekday: 'short' }).slice(0, 3) }), el('b', { textContent: +d.slice(8) }), el('i')), d === cur);
    if (p != null) tone(b, p).classList.add('rated');
    b.setAttribute('aria-label', nice(d) + (p == null ? '' : ', pain ' + p));
    return b;
  }));
};
const renderLog = () => {
  $('#date').value = cur; $('#date').max = today(); $('#next').disabled = cur >= today();
  $('#dayname').textContent = cur === today() ? 'Today' : cur === T.shift(today(), -1) ? 'Yesterday' : nice(cur, { weekday: 'long' });
  $('#daysub').textContent = nice(cur, { day: 'numeric', month: 'long', year: 'numeric' });
  if (document.activeElement !== $('#meds')) $('#meds').value = rec.meds;
  if (document.activeElement !== $('#notes')) $('#notes').value = rec.notes;
  renderWeek();
  $('#saved').textContent = timer ? 'Saving…' : days[cur] ? 'Saved' : '';
  renderChecks(); renderSpots(); renderActs(); renderSigns(); renderAlert();
  if (tab === 'log') { $('#stagetitle').textContent = ''; paintLog(); }
};
$('#prev').onclick = () => open(T.shift(cur, -1));
$('#next').onclick = () => cur < today() && open(T.shift(cur, 1));
$('#date').onclick = e => { try { e.target.showPicker(); } catch {} };
$('#date').onchange = e => { const v = e.target.value; if (DATE.test(v) && v <= today()) open(v); };
$('#actform').onsubmit = e => { e.preventDefault(); addAct($('#actname').value); $('#actname').value = ''; };
for (const k of ['meds', 'notes']) $('#' + k).oninput = e => { rec[k] = e.target.value; touch(); };
$('#wipe').onclick = () => { if (!isEmpty(rec)) undoable('Day cleared', () => rec = { ...clean({}, cur), updated: rec.updated }); };
$('#zonepick').append(el('option', { value: '', textContent: 'Or add a place by name' }), ...Object.keys(H.zones).sort().map(z => el('option', { value: z, textContent: z })));
$('#zonepick').onchange = e => { const z = e.target.value; e.target.value = ''; if (z) addSpot(H.zones[z].p, H.zones[z].n, z); };

// ---- shared by history, trends and export ----
const source = () => demo || days;
const list = (from, to) => Object.values(source()).filter(d => (!from || d.date >= from) && (!to || d.date <= to)).sort((a, b) => a.date < b.date ? -1 : 1).map(d => ({ ...d, pain: score(d) }));
const heatSpots = ds => ds.flatMap(d => d.spots);
const css = p => { const s = [[240, 214, 196], [244, 150, 118], [222, 60, 52], [168, 10, 36], [92, 0, 26]], t = p / 5 * 4, i = Math.min(3, Math.floor(t)); return `rgb(${s[i].map((v, k) => Math.round(v + (s[i + 1][k] - v) * (t - i)))})`; };

// ---- history ----
let month = today().slice(0, 7), picked = today();
const renderHistory = () => {
  const src = source(), first = T.parse(month + '-01'), lead = (first.getDay() + 6) % 7;
  const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  $('#month').textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  $('#mnext').disabled = month >= today().slice(0, 7);
  $('#cal').replaceChildren(...['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => el('small', { textContent: d })), ...Array.from({ length: lead }, () => el('span')),
    ...Array.from({ length: n }, (_, i) => {
      const d = month + '-' + String(i + 1).padStart(2, '0'), r = src[d], p = r ? score(r) : null;
      const b = press(el('button', { textContent: i + 1, disabled: d > today(), onclick: () => { picked = d; renderHistory(); } }), d === picked);
      b.setAttribute('aria-label', nice(d) + (p == null ? r ? ', logged, pain not rated' : ', not logged' : ', pain ' + p));
      if (r) b.classList.add('has');
      if (p != null) { b.classList.add('rated'); tone(b, p); }
      if (d === today()) b.classList.add('now');
      return b;
    }));
  const r = src[picked], box = $('#daycard'), line = (k, v) => v && el('p', {}, el('small', { textContent: k }), v);
  $('#stagetitle').textContent = nice(picked, { weekday: 'long', day: 'numeric', month: 'long' }); H.paint(r ? r.spots : []);
  if (!r) { box.replaceChildren(el('p', { className: 'hint', textContent: nice(picked) + ': nothing logged.' })); }
  else box.replaceChildren(el('div', { className: 'peak' }, score(r) == null ? '' : tone(el('b', { className: 'badge', textContent: score(r) }), score(r)), el('h2', { textContent: score(r) == null ? 'Pain not rated' : WORDS[score(r)] + ', at its peak' })), ...[
    line('Readings', r.checks.map(c => (c.at ? c.at + ' ' : '') + c.pain).join(', ')),
    line('Sore places', r.spots.map(s => `${s.zone} (${s.level}, ${s.kind.toLowerCase()})`).join('; ')),
    line('Activities', r.activities.map(actText).join(', ')), line('Other signs', r.signs.join('; ')), line('Medicine', r.meds), line('Notes', r.notes)].filter(Boolean));
  if (!demo && picked <= today()) box.append(el('button', { className: 'main', textContent: r ? 'Edit this day' : 'Log this day', onclick: () => { open(picked); show('log'); } }));
};
const actText = a => a.name + (a.mins ? ` ${a.mins} min` : '') + `, ${a.effort.toLowerCase()}`;
const step = n => { const d = T.parse(month + '-01'); d.setMonth(d.getMonth() + n); month = T.iso(d).slice(0, 7); renderHistory(); };
$('#mprev').onclick = () => step(-1); $('#mnext').onclick = () => step(1);

// ---- trends ----
let range = 30, lag = 0, over = '';
const BLOCKS = [['Night', 0, 5], ['Morning', 5, 12], ['Afternoon', 12, 17], ['Evening', 17, 24]];
const clock = ds => BLOCKS.map(([name, a, b]) => { const v = ds.flatMap(d => d.checks).filter(c => c.at && +c.at.slice(0, 2) >= a && +c.at.slice(0, 2) < b).map(c => c.pain); return { name, n: v.length, level: T.mean(v) }; });
const headline = (ds, acts, when) => {
  const s = T.summary(ds), c = acts.filter(a => a.signal === 'clear');
  const top = c.find(a => a.diff > 0) || c[0];
  if (top) return `Pain averages ${f1(Math.abs(top.diff))} points ${top.diff > 0 ? 'higher' : 'lower'} ${when ? 'the day after' : 'on days with'} ${top.name.toLowerCase()}`;
  if (s.rated < 10) return s.rated ? `${10 - s.rated} more rated ${10 - s.rated === 1 ? 'day' : 'days'} before patterns can start to show` : 'Log pain and activities each day to see patterns here';
  return 'No activity stands out yet';
};
const SIGNAL = { clear: 'Clear pattern so far', unclear: 'Too close to call', few: 'Not enough days yet' };
const bars = (id, rows, max, text, empty) => $(id).replaceChildren(...(rows.length ? rows.map(r => { const i = el('i'); i.style.cssText = `left:0;width:${Math.max(0, r.v) / max * 100}%`;
  return el('div', { className: 'eff' }, el('div', { className: 'top' }, el('span', { textContent: r.name }), el('b', { textContent: text(r) })), el('div', { className: 'bar' }, i)); }) : [el('p', { className: 'hint', textContent: empty })]));
const renderTrends = () => {
  $$('#range button').forEach(b => press(b, +b.dataset.r === range)); $$('#lag button').forEach(b => press(b, +b.dataset.l === lag));
  const ds = list(range ? T.shift(today(), 1 - range) : ''), s = T.summary(ds), acts = T.activities(ds, lag);
  $('#stagetitle').textContent = 'Sorest areas, ' + (range ? 'last ' + range + ' days' : 'all days'); H.paint(heatSpots(ds), true);
  $('#finding').textContent = headline(ds, acts, lag);
  $('#tiles').replaceChildren(...[[f1(s.avg), 'average daily peak, of 5'], [s.painDays, `days with pain, of ${s.rated} rated`], [s.worst ? s.worst.pain : '–', s.worst ? 'worst, ' + nice(s.worst.date, { day: 'numeric', month: 'short' }) : 'worst']].map(([b, t], i) => withIcon(el('div', {}, el('b', { textContent: b }), el('small', { textContent: t })), ['other', 'history', 'alert'][i])));
  const all = [...new Set(ds.flatMap(d => d.activities.map(a => a.name)))].sort();
  if (!all.includes(over)) over = '';
  $('#overlay').replaceChildren(el('option', { value: '', textContent: 'nothing marked' }), ...all.map(n => el('option', { value: n, textContent: n }))); $('#overlay').value = over;
  drawChart(ds);
  $('#effects').replaceChildren(...(acts.length ? acts.map(a => {
    const i = el('i', { className: (a.diff < 0 ? 'down' : '') + (a.signal === 'clear' ? '' : ' weak') });
    if (a.signal !== 'few') i.style.cssText = `width:${Math.min(2.5, Math.abs(a.diff)) * 20}%;${a.diff < 0 ? 'right' : 'left'}:50%`;
    return el('div', { className: 'eff' }, el('div', { className: 'top' }, el('b', { textContent: a.name }), el('span', { textContent: a.signal === 'few' ? '' : (a.diff > 0 ? '+' : a.diff < 0 ? '−' : '') + f1(Math.abs(a.diff)) + ' pain' })),
      ...(a.signal === 'few' ? [] : [el('div', { className: 'bar mid' }, i)]),
      el('small', { textContent: `${SIGNAL[a.signal]}: ${a.n} ${a.n === 1 ? 'day' : 'days'} with, ${a.m} without` + (a.dose ? `. Under ${a.dose.cut} min: pain ${f1(a.dose.short)}. Longer: ${f1(a.dose.long)}` : '') }));
  }) : [el('p', { className: 'hint', textContent: 'No activities on rated days yet. Log pain-free days too: they are what sore days get compared with.' })]));
  const z = T.zones(ds).slice(0, 8).map(x => ({ ...x, v: x.n })), g = T.tally(ds, d => d.signs).map(x => ({ ...x, v: x.n })), days_ = r => r.n + (r.n === 1 ? ' day' : ' days');
  bars('#zones', z, z[0]?.n || 1, days_, 'No sore places marked in this period.');
  bars('#clock', clock(ds).filter(x => x.n).map(x => ({ ...x, v: x.level })), 5, r => `${f1(r.level)} average, ${r.n} ${r.n === 1 ? 'reading' : 'readings'}`, 'Shows up once you rate pain during the day.');
  bars('#signcount', g, g[0]?.n || 1, days_, 'None logged in this period.');
  $('#demoon').hidden = !!demo;
};
const NS = 'http://www.w3.org/2000/svg';
const svg = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
let chartDays = [];
const drawChart = ds => {
  chartDays = ds; const box = $('#chart'), W = box.clientWidth; if (!W) return;
  const pts = ds.filter(d => d.pain != null);
  if (!pts.length) { box.replaceChildren(el('p', { className: 'hint', textContent: 'No rated days in this period.' })); return; }
  const Hh = 220, l = 24, r = 10, t = 10, b = 26, end = today(), start = range ? T.shift(end, 1 - range) : pts[0].date;
  const day = d => Math.round((T.parse(d) - T.parse(start)) / 864e5), span = Math.max(1, day(end));
  const x = d => l + 6 + day(d) / span * (W - l - r - 12), y = v => t + (1 - v / 5) * (Hh - t - b);
  const s = svg('svg', { viewBox: `0 0 ${W} ${Hh}`, height: Hh, role: 'img', 'aria-label': 'Peak pain for each day' });
  for (const v of [0, 1, 2, 3, 4, 5]) s.append(svg('line', { x1: l, x2: W - r, y1: y(v), y2: y(v), stroke: 'var(--line)' }), svg('text', { x: l - 6, y: y(v) + 4, 'text-anchor': 'end' }, v));
  const has = d => !over || d.activities.some(a => a.name === over), w = Math.max(2, Math.min(9, (W - l - r - 12) / (span + 1) * 0.6));
  for (const d of pts) { const h = Math.max(4, y(0) - y(d.pain)); s.append(svg('rect', { x: x(d.date) - w / 2, y: y(0) - h, width: w, height: h, rx: Math.min(3, w / 2), fill: has(d) ? 'var(--bar)' : 'var(--barlow)' })); }
  const sh = d => nice(d, { day: 'numeric', month: 'short' });
  s.append(svg('text', { x: l, y: Hh - 5 }, sh(start)), svg('text', { x: W - r, y: Hh - 5, 'text-anchor': 'end' }, sh(end)));
  const tip = el('div', { className: 'tip', hidden: true });
  s.onpointermove = s.onpointerdown = e => {
    const px = e.clientX - s.getBoundingClientRect().left, d = pts.reduce((a, c) => Math.abs(x(c.date) - px) < Math.abs(x(a.date) - px) ? c : a);
    tip.hidden = false; tip.replaceChildren(el('b', { textContent: `${sh(d.date)}: pain ${d.pain}` }), d.activities.length ? el('div', { textContent: d.activities.map(a => a.name).join(', ') }) : '');
    tip.style.left = Math.max(0, Math.min(W - 212, x(d.date) - 105)) + 'px';
  };
  s.onpointerleave = () => tip.hidden = true;
  box.replaceChildren(s, tip, ...(over ? [el('p', { className: 'hint', textContent: `Strong bars: days with ${over.toLowerCase()}. Pale bars: days without.` })] : []));
};
const chartSize = new ResizeObserver(() => tab === 'trends' && drawChart(chartDays)); chartSize.observe($('#panel'));
$$('#range button').forEach(b => b.onclick = () => { range = +b.dataset.r; renderTrends(); });
$$('#lag button').forEach(b => b.onclick = () => { lag = +b.dataset.l; renderTrends(); });
$('#overlay').onchange = e => { over = e.target.value; drawChart(chartDays); };

// Made-up data, held in memory only.
const sample = () => {
  let q = 7; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, out = {}, Z = ['Thumb mound', 'Centre of palm', 'Index finger middle, palm side', 'Heel of palm'];
  for (let i = 59; i >= 0; i--) {
    if (rnd() < 0.08) continue;
    const d = T.shift(today(), -i), a = [], add = (n, m) => a.push({ name: n, mins: Math.round(m / 15) * 15, effort: EFFORT[Math.floor(rnd() * 3)] });
    let p = 1.5 + rnd() * 1.6;
    if (rnd() < 0.55) { const m = 45 + rnd() * 240; add('Typing', m); p += 0.6 + m / 150; }
    if (rnd() < 0.3) { add('Lifting', 20 + rnd() * 50); p += 2.4; }
    if (rnd() < 0.3) { add('Rested hand', 60); p -= 1.4; }
    if (rnd() < 0.4) add('Cooking', 30 + rnd() * 30);
    if (rnd() < 0.05) add('Gym', 45);
    p = Math.round(Math.max(0, Math.min(10, p)) / 2);
    const spots = p < 1 ? [] : Z.filter((_, k) => rnd() < [0.8, 0.4, 0.3, 0.2][k]).map((z, k) => ({ ...H.zones[z], zone: z, level: Math.max(1, p - k), size: 'm' }));
    out[d] = clean({ scale: 5, activities: a, spots, checks: [['08:10', -1], ['14:20', 0], ['20:05', 0]].map(([at, n]) => ({ at, pain: Math.max(0, p + n) })), signs: p > 2 ? ['Tingling'] : [] }, d);
  }
  return out;
};
const setDemo = on => { flush(); demo = on ? sample() : null; $('#demobar').hidden = !on; show(on ? 'trends' : tab); };
$('#demoon').onclick = () => { range = 90; setDemo(true); $('#panel').scrollTop = 0; $('main').scrollTop = 0; };
$('#demooff').onclick = () => setDemo(false);

// ---- reminders ----
const saveCfg = () => { cfg.reminders.sort((a, b) => a.time < b.time ? -1 : 1); try { store.settings(cfg); } catch { toast('Settings could not be saved'); } };
const renderPerm = () => {
  const p = $('#perm'); p.hidden = false;
  if (!N) { p.textContent = 'Reminders and the widget work in the Android app. This is the browser version.'; return; }
  const s = JSON.parse(N.status());
  if (!s.notify) p.replaceChildren('Notifications are off, so reminders can\'t appear. ', el('button', { textContent: 'Turn on notifications', onclick: () => N.askNotify() }));
  else if (!s.exact) p.replaceChildren('Android may delay reminders by several minutes. ', el('button', { textContent: 'Allow exact times', onclick: () => N.askExact() }));
  else p.hidden = true;
};
const renderReminders = () => {
  renderPerm();
  $('#rems').replaceChildren(...cfg.reminders.map(r => {
    const time = el('input', { type: 'time', value: r.time, ariaLabel: 'Time' }), on = el('input', { type: 'checkbox', checked: r.on, ariaLabel: 'On' });
    time.onchange = () => { if (time.value) { r.time = time.value; saveCfg(); } else time.value = r.time; };
    on.onchange = () => { r.on = on.checked; saveCfg(); };
    return el('div', { className: 'card' }, el('header', {}, time, el('label', { className: 'switch' }, on, el('span', { textContent: 'On' })), el('button', { textContent: 'Remove', onclick: () => { cfg.reminders = cfg.reminders.filter(x => x !== r); saveCfg(); renderReminders();
      toast('Reminder removed', () => { cfg.reminders.push(r); saveCfg(); renderReminders(); }); } })),
      el('div', { className: 'days' }, ...[1, 2, 3, 4, 5, 6, 0].map(d => { const b = press(el('button', { textContent: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][d] }), r.days.includes(d));
        b.onclick = () => { r.days = r.days.includes(d) ? r.days.filter(x => x !== d) : [...r.days, d]; press(b, r.days.includes(d)); saveCfg(); }; return b; })));
  }));
  if (!cfg.reminders.length) $('#rems').append(el('p', { className: 'hint', textContent: 'No reminders set.' }));
  $('#skip').value = cfg.skip; $('#snooze').value = cfg.snooze; $('#pinned').checked = cfg.pinned;
  $('#quick').replaceChildren(...[...new Set([...cfg.quick, ...names()])].slice(0, 24).map(n => { const b = press(el('button', { textContent: n }), cfg.quick.includes(n));
    b.onclick = () => { if (cfg.quick.includes(n)) cfg.quick = cfg.quick.filter(x => x !== n); else if (cfg.quick.length < 6) cfg.quick = [...cfg.quick, n]; else return toast('Six at most. Turn one off first.'); press(b, cfg.quick.includes(n)); saveCfg(); }; return b; }));
};
const newRem = time => ({ id: uid(), time, days: [0, 1, 2, 3, 4, 5, 6], on: true });
$('#remadd').onclick = () => { cfg.reminders.push(newRem('12:00')); saveCfg(); renderReminders(); };
$('#bulkadd').onclick = () => {
  const m = s => +s.slice(0, 2) * 60 + +s.slice(3), a = m($('#bfrom').value || '08:00'), b = m($('#bto').value || '20:00'), st = +$('#bstep').value, old = cfg.reminders;
  if (b < a) return toast('"Until" must be later than "From"');
  cfg.reminders = []; for (let t = a; t <= b; t += st) cfg.reminders.push(newRem(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')));
  saveCfg(); renderReminders(); toast(cfg.reminders.length + ' reminders set', () => { cfg.reminders = old; saveCfg(); renderReminders(); });
};
for (const k of ['skip', 'snooze']) $('#' + k).onchange = e => { cfg[k] = +e.target.value; saveCfg(); };
$('#pinned').onchange = e => { cfg.pinned = e.target.checked; saveCfg(); };
$('#testnote').onclick = () => N ? N.test() : toast('Only in the Android app');
$('#addwidget').onclick = () => N ? N.addWidget() || toast('Long-press your home screen, tap Widgets, then Hand tracker') : toast('Only in the Android app');
$('#sound').onclick = () => N ? N.sound() : toast('Only in the Android app');
window.onStatus = () => tab === 'reminders' && renderPerm();

// ---- export ----
const chosen = () => list($('#xfrom').value, $('#xto').value);
const renderExport = () => {
  const k = Object.keys(source()).sort();
  if (!$('#xfrom').value) $('#xfrom').value = k[0] || today();
  if (!$('#xto').value) $('#xto').value = today();
  const n = chosen().length; $('#xcount').textContent = n ? `${n} logged ${n === 1 ? 'day' : 'days'}${demo ? ' of sample data' : ''}` : 'No logged days in these dates.';
  $$('#formats button').forEach(b => b.disabled = !n);
};
for (const i of ['#xfrom', '#xto']) $(i).onchange = renderExport;
const saveFile = async (name, mime, data) => {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  if (N) {
    const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
    return N.saveFile(name, mime, b64);
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};
window.onFileSaved = ok => toast(ok ? 'File saved' : 'File not saved');
$$('#formats button').forEach(b => b.onclick = async () => {
  flush(); b.disabled = true;
  try {
    const ds = chosen(), notes = $('#xnotes').checked, x = b.dataset.x;
    const ctx = { days: notes ? ds : ds.map(d => ({ ...d, meds: '', notes: '' })), notes, demo: !!demo, clock: clock(ds), headline: headline(ds, T.activities(ds), 0), nice, f1, actText, SIGNAL, snaps: x === 'pdf' ? ['palm', 'back'].map(v => H.snap(heatSpots(ds), v)) : [] };
    const [ext, mime, data] = await Exporter[x](ctx);
    await saveFile(`hand-log-${ds[0].date}-to-${ds.at(-1).date}${demo ? '-SAMPLE' : ''}.${ext}`, mime, data);
  } catch (e) { console.error(e); toast('Could not make that file'); }
  b.disabled = false;
});
$('#restore').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (!Array.isArray(j.days)) throw 0;
    if (j.sample) { toast('That backup holds sample data, so it was not restored'); e.target.value = ''; return; }
    flush(); let add = 0, kept = 0;
    for (const r of j.days) { if (!DATE.test(r?.date)) continue; if (days[r.date]) { kept++; continue; } const c = clean(r, r.date); if (isEmpty(c)) continue; c.updated = Date.now() + '-' + uid(); if (store.save(c, '')) { kept++; continue; } days[r.date] = c; add++; }
    open(cur); $('#xfrom').value = ''; show('export'); toast(`${add} days restored, ${kept} already here`);
  } catch { toast('That file isn\'t a Hand tracker backup'); }
  e.target.value = '';
};

// ---- tabs and start ----
const show = t => {
  if (demo && (t === 'log' || t === 'reminders')) { demo = null; $('#demobar').hidden = true; }
  const moved = t !== tab; tab = t; document.body.dataset.tab = t; sel = null;
  $$('#tabs button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $$('[data-page]').forEach(p => p.hidden = p.dataset.page !== t);
  document.body.classList.toggle('compact', t === 'reminders' || t === 'export');
  $('#stagetitle').textContent = { reminders: 'Reminders', export: 'Export' }[t] || ''; renderSpotbar();
  ({ log: renderLog, history: renderHistory, trends: renderTrends, reminders: renderReminders, export: renderExport })[t]();
  if (moved) { H.view('palm'); $('main').scrollTop = 0; $('#panel').scrollTop = 0; }
};
$$('#tabs button').forEach(b => b.onclick = () => { flush(); show(b.dataset.tab); });
$$('#views button').forEach(b => b.onclick = () => H.view(b.dataset.view));
H.onView(v => $$('#views button').forEach(b => press(b, b.dataset.view === v)));
$$('[data-i]').forEach(b => withIcon(b, b.dataset.i));
// The app draws behind the system bars, so it tells the page how tall they are.
window.onInsets = (top, bottom, keyboard) => { document.body.style.setProperty('--top', top + 'px'); document.body.style.setProperty('--bottom', bottom + 'px'); document.body.classList.toggle('typing', keyboard); };
if (N?.insets) onInsets(...JSON.parse(N.insets()));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return flush();
  if (wasToday !== today()) { if (cur === wasToday) open(today()); wasToday = today(); }
});
window.goBack = () => { if (demo) { setDemo(false); return true; } if (tab !== 'log') { show('log'); return true; } return false; };
try { H.init($('#hand'), (p, n) => { if (tab === 'log') addSpot(p, n); }); }
catch (e) { console.error(e); $('#hand').append(el('p', { textContent: 'The 3D hand can\'t be drawn on this device. Pick sore places by name below.' })); }
if (N && !Object.keys(JSON.parse(N.loadAll()).settings || {}).length) saveCfg();
open(cur); show('log');
window.__ready = true;
}
