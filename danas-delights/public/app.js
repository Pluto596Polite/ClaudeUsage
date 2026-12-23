{
const { MENU, rand, esc } = Shop, $ = s => document.querySelector(s), all = s => document.querySelectorAll(s);
const cake = (d, p, cls = '') => { const r = Cake.draw(d, p); return `<svg class="${cls}" viewBox="${r.box}" aria-hidden="true">${r.svg}</svg>` };

/* ---------- hero ---------- */
{
  const { leaf, straw, rasp, blue } = Cake.art;
  const hero = Cake.draw(Cake.clean({ size: '1', tiers: [{ color: '#fbf0e2', finish: 'combed' }], drip: true, border: 'pearls', tops: ['berries'] }), 'h');
  $('#heroPic').innerHTML = `<path d="M330 34C450 6 580 60 604 190S560 400 590 480 470 600 330 590 70 600 52 470 96 330 90 220 200 62 330 34Z" fill="#fbeee4"/><path d="M400 60C500 60 590 130 585 230S520 330 560 430" fill="none" stroke="#fff" stroke-width="3" opacity=".8"/><g transform="translate(-22 -30) scale(1.13)">${hero.svg}</g>`
    + [straw('h', 60, 120, 24, -30), leaf(540, 96, 20, -40), blue('h', 118, 64, 15), rasp('h', 592, 300, 22), leaf(26, 330, 18, 150), blue('h', 560, 130, 12), straw('h', 596, 560, 30, 60), rasp('h', 36, 560, 24), blue('h', 84, 590, 17)].map(f => `<g class="fl">${f}</g>`).join('');
}

/* ---------- cake builder ---------- */
let D = Cake.clean(Cake.DEFAULT), sel = 0, photo = null, editing = null, undo = [], redo = [], lastEdit = 0;
const C = Cake.COLOURS, maker = $('#maker');
const T = (color, finish = 'smooth') => ({ color, finish });
const READY = [
  ['Berry drip', { size: '1', tiers: [T(C.Ivory, 'combed')], drip: true, border: 'pearls', tops: ['berries'] }],
  ['Rosette ruffle', { size: '1', tiers: [T(C.Rose, 'rosettes')], tops: ['roses'], flowerColor: C.Blush }],
  ['Naked and berries', { size: '2', tiers: [T(C.Ivory, 'naked'), T(C.Ivory, 'naked')], tops: ['berries', 'greenery'], spread: 'tiers', stand: 'wood' }],
  ['Marble wedding', { size: '3', tiers: [T(C.White, 'marble'), T(C.White), T(C.White, 'gold')], tops: ['roses', 'greenery'], flowerColor: C.Blush, spread: 'cascade', stand: 'gold' }],
  ['Sprinkle party', { size: '1', tiers: [T(C.White, 'sprinkles')], drip: true, dripColor: C.Rose, border: 'shells', borderColor: C.Mint, tops: ['candles', 'macarons'], flowerColor: C.Rose, msg: 'Happy Birthday' }],
  ['Midnight gold', { size: '2', shape: 'square', tiers: [T(C.Navy, 'gold'), T(C.Navy)], drip: true, dripColor: C.Gold, border: 'pearls', borderColor: C.Gold, tops: ['balls', 'chocolate'], spread: 'tiers', number: '21', stand: 'gold' }],
];
$('#ready').innerHTML = READY.map(([n, d], i) => `<button type="button" data-ready="${i}">${cake(Cake.clean(d), 'y' + i)}<span>${n}</span></button>`).join('');

const choice = (el, name, map) => { $(el).innerHTML = Object.entries(map).map(([k, l]) => `<label><input type="radio" name="${name}" value="${k}"><span>${l}</span></label>`).join('') };
const swatches = (el, name) => { $(el).innerHTML = Object.entries(C).map(([n, c]) => `<label title="${n}"><input type="radio" name="${name}" value="${c}" aria-label="${n}"><span style="--c:${c}"></span></label>`).join('') + `<label class="own" title="Any colour"><input type="color" name="${name}-own" aria-label="Any other colour"><span>Any</span></label>` };
choice('#fShape', 'shape', Cake.SHAPES); choice('#fSize', 'size', Object.fromEntries(['bento', '1', '2', '3', '4'].map(k => [k, Cake.SIZES[k].label]))); choice('#fStand', 'stand', Cake.STANDS);
choice('#fFinish', 'finish', Cake.FINISHES); choice('#fDrip', 'drip', { no: 'No drip', yes: 'Drip' }); choice('#fBorder', 'border', Cake.BORDERS);
choice('#fSpread', 'spread', Cake.SPREADS); choice('#fFont', 'font', Cake.FONTS);
$('#fTops').innerHTML = Object.entries(Cake.TOPS).map(([k, l]) => `<label><input type="checkbox" name="tops" value="${k}"><span>${l}</span></label>`).join('');
for (const [el, n] of [['#cIcing', 'icing'], ['#cDrip', 'dripColor'], ['#cBorder', 'borderColor'], ['#cFlower', 'flowerColor'], ['#cMsg', 'msgColor']]) swatches(el, n);

function change(fn, quiet) {
  const before = JSON.stringify(D), n = JSON.parse(before); fn(n); const next = Cake.clean(n);
  if (JSON.stringify(next) === before) return;
  // typing and colour dragging count as one undo step
  if (!quiet || Date.now() - lastEdit > 900) undo.push(before);
  if (undo.length > 60) undo.shift(); redo = []; lastEdit = quiet ? Date.now() : 0; D = next; show();
}
const setIcing = (n, c) => { (sel === -1 ? n.tiers : [n.tiers[sel]]).forEach(t => t.color = c) };
let tierCount = 0;
function show() {
  const r = Cake.draw(D, 'd'), svg = $('#cake'); svg.innerHTML = r.svg; svg.setAttribute('viewBox', r.box);
  const n = D.tiers.length; if (sel >= n) sel = n - 1;
  if (n !== tierCount) { tierCount = n; choice('#fTier', 'tier', Object.fromEntries([...(n > 1 ? [['-1', 'All tiers']] : []), ...D.tiers.map((_, i) => [i, Cake.tierName(i, n)])])); $('#tierPick').hidden = n < 2 }
  const t = D.tiers[Math.max(0, sel)], vals = { shape: D.shape, size: D.size, stand: D.stand, tier: String(sel), finish: t.finish, drip: D.drip ? 'yes' : 'no', border: D.border, spread: D.spread, font: D.font, icing: t.color, dripColor: D.dripColor, borderColor: D.borderColor, flowerColor: D.flowerColor, msgColor: D.msgColor };
  for (const i of maker.querySelectorAll('input')) {
    if (i.type === 'radio') i.checked = i.value === vals[i.name];
    else if (i.type === 'checkbox') i.checked = D.tops.includes(i.value);
    else if (i.type === 'color') { const v = vals[i.name.slice(0, -4)], own = !Object.values(C).includes(v); i.value = v; i.parentNode.classList.toggle('on', own); i.parentNode.style.setProperty('--c', own ? v : '') }
    else if (i !== document.activeElement && i.dataset.text) i.value = D[i.dataset.text];
  }
  $('#cDrip').hidden = !D.drip; $('#cBorder').hidden = D.border === 'none'; $('#spreadBox').hidden = !D.tops.some(k => k !== 'candles' && k !== 'butterflies'); $('#flowerBox').hidden = !D.tops.some(k => ['roses', 'butterflies', 'macarons'].includes(k));
  $('#from').textContent = (D.size === 'bento' ? '' : 'From ') + rand(Cake.price(D)); $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
  $('#addCake').textContent = editing ? 'Save changes' : 'Add this cake';
  svg.setAttribute('aria-label', 'Your cake: ' + Cake.describe(D).map(r => r.join(' ')).join('. '));
  $('#pickFor').textContent = n > 1 ? (sel < 0 ? 'all tiers' : Cake.tierName(sel, n).toLowerCase()) : 'the cake';
}
maker.addEventListener('input', e => {
  const i = e.target, v = i.value;
  if (i.name === 'tier') { sel = +v; return show() }
  if (i.type === 'color') { const k = i.name.slice(0, -4); return change(n => k === 'icing' ? setIcing(n, v) : n[k] = v, true) }
  if (i.dataset.text) return change(n => n[i.dataset.text] = v, true);
  if (i.type === 'checkbox') return change(n => n.tops = i.checked ? [...n.tops, v] : n.tops.filter(x => x !== v));
  if (i.name === 'icing') return change(n => setIcing(n, v));
  if (i.name === 'finish') return change(n => (sel === -1 ? n.tiers : [n.tiers[sel]]).forEach(t => t.finish = v));
  if (i.name) change(n => n[i.name] = i.name === 'drip' ? v === 'yes' : v);
});
$('#cake').addEventListener('click', e => { const g = e.target.closest('[data-tier]'); if (g) { sel = +g.dataset.tier; tab('icing'); show() } });
const step = (from, to) => { if (!from.length) return; to.push(JSON.stringify(D)); D = Cake.clean(JSON.parse(from.pop())); lastEdit = 0; show() };
$('#undo').onclick = () => step(undo, redo); $('#redo').onclick = () => step(redo, undo);
$('#surprise').onclick = () => {
  const any = a => a[Math.floor(Math.random() * a.length)], keys = o => Object.keys(o);
  const [a, b, accent] = any([[C.Blush, C.Ivory, C.Rose], [C.Sage, C.White, C.Peach], [C.Lilac, C.White, C.Lilac], [C['Sky blue'], C.White, C.Butter], [C.Chocolate, C.Ivory, C.Peach], [C.Navy, C.White, C.Gold], [C.Mint, C.Butter, C.Rose], [C.Black, C.White, C.Gold], [C.Peach, C.Ivory, C.Rose]]);
  change(n => Object.assign(n, { shape: Math.random() < .75 ? 'round' : 'square', size: any(['1', '2', '2', '3', '4']), tiers: [0, 1, 2, 3].map(i => T(i % 2 ? b : a, any(keys(Cake.FINISHES)))), drip: Math.random() < .5, dripColor: any([C['Dark chocolate'], accent, C.White]), border: any(keys(Cake.BORDERS)), borderColor: accent, tops: [any(['roses', 'berries', 'macarons', 'balls', 'chocolate']), any(keys(Cake.TOPS))], flowerColor: accent, spread: any(keys(Cake.SPREADS)), stand: any(keys(Cake.STANDS)), msgColor: Cake.lum(a) < .45 ? C.White : C['Dark chocolate'] }));
};
$('#ready').onclick = e => { const b = e.target.closest('button'); if (b) { sel = 0; change(n => { for (const k in n) delete n[k]; Object.assign(n, READY[b.dataset.ready][1]) }) } };
function tab(id) { all('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id)); all('.tabp').forEach(p => p.hidden = p.id !== 't-' + id) }
$('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab) };
$('.tabs').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const bs = [...all('.tabs button')], b = bs[(bs.indexOf(e.target) + d + bs.length) % bs.length]; b.focus(); tab(b.dataset.tab) };

/* ---------- cake from a picture ---------- */
const say = t => $('#photoSay').textContent = t;
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src });
const shrink = (img, max) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return c };
const showPhoto = () => { $('#photoBox').hidden = !photo; $('#drop').hidden = !!photo; if (photo) $('#photoImg').src = photo; else $('#photoImg').removeAttribute('src') };
let job = 0;
async function usePhoto(file) {
  if (!file) return; const me = ++job; let img;
  const url = URL.createObjectURL(file);
  try { img = await load(url) } catch { $('#dropSay').textContent = "That file couldn't be opened as a picture. Try a JPG or PNG."; return } finally { URL.revokeObjectURL(url) }
  $('#dropSay').textContent = ''; photo = shrink(img, 900).toDataURL('image/jpeg', .82); showPhoto(); $('#maker').classList.add('busy'); say('Building your cake from the picture…');
  let design, msg;
  try {
    const r = await fetch('/api/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: photo }) }), b = await r.json();
    if (r.ok) { design = b.design; msg = 'Built from your picture. ' + (b.note ? b.note + ' ' : '') + 'Change anything you like.' }
    else if (r.status === 422) msg = b.error;
  } catch { /* offline or no AI: match on this device instead */ }
  if (!design && !msg) {
    const c = shrink(img, 130), { width: w, height: h } = c, a = Match.analyse(c.getContext('2d').getImageData(0, 0, w, h).data, w, h); design = a.design;
    msg = a.sure ? 'Matched the shape and main colours. Fine-tune the details below.' : 'Matched the main colours only, as the cake was hard to pick out. Set the tiers and details below.';
  }
  if (me !== job) return; // a newer picture was chosen
  $('#maker').classList.remove('busy'); say(msg);
  if (design) { sel = 0; change(n => { for (const k in n) delete n[k]; Object.assign(n, { msgColor: Cake.lum(design.tiers[0].color) < .45 ? C.White : undefined }, design) }) }
}
$('#file').onchange = e => { usePhoto(e.target.files[0]); e.target.value = '' };
for (const ev of ['dragover', 'dragleave', 'drop']) $('#photoZone').addEventListener(ev, e => { e.preventDefault(); $('#photoZone').classList.toggle('over', ev === 'dragover'); if (ev === 'drop') usePhoto(e.dataTransfer.files[0]) });
$('#photoOff').onclick = () => { job++; photo = null; $('#maker').classList.remove('busy'); showPhoto(); $('#file').focus() };
$('#photoImg').onclick = e => { // tap the picture to copy a colour
  const i = e.target, c = shrink(i, 900), k = c.width / i.clientWidth, x = Math.max(0, Math.min(c.width - 5, Math.round(e.offsetX * k) - 2)), y = Math.max(0, Math.min(c.height - 5, Math.round(e.offsetY * k) - 2)), px = c.getContext('2d').getImageData(x, y, 5, 5).data, s = [0, 0, 0];
  for (let j = 0; j < px.length; j += 4) for (let q = 0; q < 3; q++) s[q] += px[j + q] / 25;
  const hex = '#' + s.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); change(n => setIcing(n, hex)); say(`Colour copied to ${$('#pickFor').textContent}.`);
};

/* ---------- order ---------- */
let cart = [];
const uid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
try { const c = JSON.parse(localStorage.getItem('dd-cart')); if (Array.isArray(c)) cart = c.filter(l => l && l.qty > 0 && (l.design || MENU.some(m => m.id === l.key))).map(l => l.design ? { ...l, design: Cake.clean(l.design) } : { key: l.key, qty: l.qty }) } catch {}
const info = l => l.design ? { name: 'Custom cake', price: Cake.price(l.design) } : MENU.find(m => m.id === l.key);
const find = k => cart.find(l => l.key === k);
maker.addEventListener('submit', e => {
  e.preventDefault(); const old = editing && find(editing), line = { key: old ? old.key : uid(), qty: old ? old.qty : 1, design: D, photo };
  if (old) cart[cart.indexOf(old)] = line; else cart.push(line);
  editing = null; photo = null; showPhoto(); show(); render(); $('#order').scrollIntoView();
});

const ico = d => `<svg viewBox="0 0 48 48" fill="none" stroke="#a92b45" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
$('#kinds').innerHTML=[
 ['Cakes','Custom cakes','Birthdays, characters and more','<path fill="#f8e1db" d="M9 24h30v14H9z"/><path d="M5 42h38M9 31c4 0 4 4 8 4s4-4 7-4 4 4 8 4 4-4 7-4M15 24v-7h18v7M24 17v-6"/><path fill="#f7d6b8" d="M24 4q5 5 0 7-5-2 0-7"/>'],
 ['Bento boxes','Bento boxes','12cm cakes and cupcakes','<path fill="#f8e1db" d="M5 20h38v20H5z"/><path d="M5 20l5-12h28l5 12"/><circle cx="17" cy="30" r="6.5"/><circle cx="32" cy="30" r="4"/>'],
 ['Brownies & desserts','Brownies and desserts','Loaded minis, slabs and cups','<path fill="#f7d6b8" d="M7 22l17-8 17 8v14l-17 8-17-8z"/><path d="M7 22l17 8 17-8M24 30v14"/><circle cx="24" cy="10" r="4.5" fill="#f8e1db"/>'],
 ['Gifts','Gifts','Gift boxes and thank yous','<path fill="#dbe5d5" d="M8 22h32v20H8z"/><path d="M5 15h38v7H5zM24 15v27M24 15c-12 0-10-11-4-9 3 1 4 5 4 9 0-4 1-8 4-9 6-2 8 9-4 9"/>'],
].map(([c,t,d,i])=>`<button type="button" data-cat="${esc(c)}">${ico(i)}<b>${t}</b><span>${d}</span></button>`).join('');
const cats = ['All', ...new Set(MENU.map(m => m.cat))];
$('#filters').innerHTML = cats.map(c => `<button type="button" data-c="${esc(c)}" aria-pressed="${c === 'All'}">${esc(c)}</button>`).join('');
const setCat = c => { all('#filters button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === c)); all('#grid li').forEach(li => li.hidden = c !== 'All' && li.dataset.c !== c) };
$('#filters').onclick = e => { const b = e.target.closest('button'); if (b) setCat(b.dataset.c) };
$('#grid').innerHTML = MENU.map(m => `<li data-c="${esc(m.cat)}"><img src="images/${m.id}.jpg" width="360" height="360" loading="lazy" alt="${esc(m.name)} by Dana's Delights"><h3>${esc(m.name)}</h3><p>${esc(m.note)}</p><div class="buy"><b>${rand(m.price)}</b><button type="button" data-add="${m.id}" data-n="${esc(m.name)}"></button></div></li>`).join('');
$('#occ').innerHTML = [['tiered', 'Weddings'], ['bridal', 'Bridal showers'], ['baby', 'Baby showers'], ['her', 'Birthdays'], ['baptism', 'Baptisms'], ['grad', 'Graduations']].map(([id, l]) => `<li><button type="button" data-add="${id}" data-go="1"><img src="images/${id}.jpg" width="360" height="360" loading="lazy" alt=""><span>${l}</span></button></li>`).join('');
document.addEventListener('click', e => {
  const a = e.target.closest('[data-add]'), c = e.target.closest('[data-cat]');
  if (a) { const l = find(a.dataset.add); l ? l.qty++ : cart.push({ key: a.dataset.add, qty: 1 }); render(); if (a.dataset.go) $('#order').scrollIntoView() }
  if (c) { setCat(c.dataset.cat); $('#menu').scrollIntoView() }
});
$('#lines').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i, l = cart[i];
  if (b.dataset.edit) { editing = l.key; photo = l.photo || null; undo = []; redo = []; sel = 0; D = Cake.clean(l.design); showPhoto(); say('This picture goes with your cake.'); show(); return $('#design').scrollIntoView() }
  l.qty += +b.dataset.d; if (l.qty < 1) { cart.splice(i, 1); if (editing === l.key) { editing = null; show() } }
  render(); $(`#lines [data-i="${i}"][data-d="${b.dataset.d}"]`)?.focus();
};
function render() {
  $('#sent').hidden = true; $('#orderBox').hidden = false;
  try { localStorage.setItem('dd-cart', JSON.stringify(cart)) } catch { try { localStorage.setItem('dd-cart', JSON.stringify(cart.map(({ photo, ...l }) => l))) } catch {} }
  $('#count').textContent = cart.reduce((a, l) => a + l.qty, 0);
  all('.buy button').forEach(b => { const l = find(b.dataset.add); b.textContent = l ? l.qty : '+'; b.classList.toggle('has', !!l); b.setAttribute('aria-label', (l ? `Add another, ${l.qty} in order: ` : 'Add ') + b.dataset.n) });
  $('#lines').innerHTML = cart.length ? cart.map((l, i) => { const { name, price } = info(l); return `<li class="${l.design ? 'cakeline' : ''}">${l.design ? cake(l.design, 'c' + i, 'mini') : ''}<div><strong>${esc(name)}</strong><small>${l.design ? esc(Cake.describe(l.design).slice(0, 2).map(r => r[1]).join('. ')) + '<br>' : ''}${l.photo ? 'Picture attached<br>' : ''}${l.design ? 'From ' : ''}${rand(price)}${l.design ? '' : ' each'}</small>${l.design ? `<button type="button" class="link" data-i="${i}" data-edit="1">Edit cake</button>` : ''}</div><div class="qty"><button type="button" data-i="${i}" data-d="-1" aria-label="One less ${esc(name)}">−</button><span>${l.qty}</span><button type="button" data-i="${i}" data-d="1" aria-label="One more ${esc(name)}">+</button></div></li>` }).join('') : '<li class="empty" style="display:block;border:0">Nothing here yet. <a href="#menu">Browse the menu</a> or <a href="#design">design a cake</a>.</li>';
  $('#total').innerHTML = cart.length ? `<div class="sum"><span>Guide total</span><b>${rand(cart.reduce((a, l) => a + l.qty * info(l).price, 0))}</b></div><p class="note">The final price is confirmed once your design is agreed.</p>` : '';
  $('#status').textContent = '';
}
const now = new Date(), pad = n => String(n).padStart(2, '0');
$('#date').min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
let orderKey = uid(), sentBody = '';
$('#send').addEventListener('submit', async e => {
  e.preventDefault(); const st = $('#status'), btn = $('#send [type=submit]');
  if (!cart.length) { st.textContent = 'Add at least one item first.'; return }
  const data = { name: $('#name').value, phone: $('#phone').value, date: $('#date').value, notes: $('#notes').value, items: cart.map(l => l.design ? { design: l.design, photo: l.photo || undefined, qty: l.qty } : { id: l.key, qty: l.qty }) };
  // same order retried keeps its key, so it can't be placed twice; a changed order gets a new one
  const s = JSON.stringify(data); if (s !== sentBody) { sentBody = s; orderKey = uid() }
  btn.disabled = true; st.textContent = 'Sending your order…';
  try {
    const r = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, key: orderKey }) }), b = await r.json().catch(() => ({}));
    if (!r.ok) { st.textContent = b.error || 'Your order did not go through. Please try again.'; return }
    cart = []; editing = null; sentBody = ''; show(); render(); $('#notes').value = '';
    $('#ref').textContent = b.id; $('#sentPhone').textContent = data.phone; $('#orderBox').hidden = true; $('#sent').hidden = false; $('#sent').focus();
  } catch { st.textContent = 'Your order did not go through. Check your connection and try again.' }
  finally { btn.disabled = false }
});
$('#more').onclick = () => { render(); $('#menu').scrollIntoView() };
tab('size'); showPhoto(); show(); render();
}
