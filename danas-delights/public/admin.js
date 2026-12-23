{
const { rand, esc } = Shop, $ = s => document.querySelector(s);
const STATUS = { new: 'New', confirmed: 'Confirmed', baking: 'Baking', ready: 'Ready', done: 'Collected', cancelled: 'Cancelled' };
const NEXT = { new: ['confirmed', 'Confirm order'], confirmed: ['baking', 'Start baking'], baking: ['ready', 'Mark as ready'], ready: ['done', 'Mark as collected'] };
let orders = [], today = '', view = 'open', cur = null, known = null, timer = 0;

async function api(path, method = 'GET', body) {
  const r = await fetch('/api/admin/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }), b = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { signedOut(); throw new Error('Please sign in again.') }
  if (!r.ok) throw new Error(b.error || 'Something went wrong. Please try again.');
  return b;
}
function signedOut() { clearInterval(timer); timer = 0; orders = []; cur = known = null; $('#detail').innerHTML = $('#list').innerHTML = ''; $('#app').hidden = true; $('#login').hidden = false; document.title = "Orders, Dana's Delights" }

const day = d => new Date(d + 'T12:00').toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: d.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });
const away = d => Math.round((new Date(d + 'T12:00') - new Date(today + 'T12:00')) / 864e5);
const due = o => { const n = away(o.date), open = !['done', 'cancelled'].includes(o.status); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 0 && open ? `Overdue, ${day(o.date)}` : day(o.date) };
const wa = p => { let n = p.replace(/\D/g, ''); if (n.startsWith('00')) n = n.slice(2); else if (n.startsWith('0')) n = '27' + n.slice(1); return n };

async function refresh() {
  let b; try { b = await api('orders') } catch (e) { if (!$('#app').hidden) $('#net').textContent = "Can't reach the server. The list may be out of date."; else if (!$('#login').hidden) return; return }
  $('#net').textContent = ''; $('#login').hidden = true; $('#app').hidden = false; today = b.today;
  const fresh = known ? b.orders.filter(o => !known.has(o.id)) : [];
  if (fresh.length && 'Notification' in window && Notification.permission === 'granted') { try { new Notification(fresh.length > 1 ? `${fresh.length} new orders` : `New order from ${fresh[0].name}`, { body: fresh.length > 1 ? '' : `Needed ${day(fresh[0].date)}` }) } catch {} }
  known = new Set(b.orders.map(o => o.id));
  const was = JSON.stringify(orders.find(o => o.id === cur)); orders = b.orders;
  const n = orders.filter(o => o.status === 'new').length; document.title = (n ? `(${n}) ` : '') + "Orders, Dana's Delights";
  list();
  // don't redraw the open order while the owner is typing in it
  if (JSON.stringify(orders.find(o => o.id === cur)) !== was && !$('#detail').contains(document.activeElement)) detail();
  if (!timer) { detail(); timer = setInterval(refresh, 20000) }
}

function list() {
  const open = o => !['done', 'cancelled'].includes(o.status), tabs = { open: ['All open', open], ...Object.fromEntries(Object.entries(STATUS).map(([k, l]) => [k, [l, o => o.status === k]])) };
  $('#tabs').innerHTML = Object.entries(tabs).map(([k, [l, f]]) => `<button type="button" data-v="${k}" aria-pressed="${k === view}">${l} (${orders.filter(f).length})</button>`).join('');
  const q = $('#q').value.trim().toLowerCase(), dq = q.replace(/\D/g, ''), hit = o => !q || (o.name + ' ' + o.id).toLowerCase().includes(q) || (dq.length > 2 && (o.phone.replace(/\D/g, '').includes(dq)));
  const show = orders.filter(o => (q || tabs[view][1](o)) && hit(o)).sort((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created));
  if (['done', 'cancelled'].includes(view)) show.reverse();
  let last = '';
  $('#list').innerHTML = show.map(o => { const d = due(o), h = d === last ? '' : `<h3 class="${d.startsWith('Overdue') ? 'late' : ''}">${esc(d)}</h3>`; last = d; return h + `<button type="button" class="o" data-id="${esc(o.id)}" aria-current="${o.id === cur}"><b>${esc(o.name)}</b><b class="r">${rand(o.quote ?? o.total)}</b><span>${esc(o.items.map(l => `${l.qty} x ${l.name}`).join(', '))}</span><span class="tag ${esc(o.status)}">${STATUS[o.status]}</span></button>` }).join('') || `<p class="empty">${q ? 'No orders match that search.' : orders.length ? 'No orders here.' : 'No orders yet. New orders from the website appear here on their own.'}</p>`;
}

function detail(say = '') {
  const o = orders.find(o => o.id === cur), el = $('#detail'); $('#main').classList.toggle('open', !!o); document.querySelector('.bar').classList.toggle('open', !!o);
  if (!o) { el.innerHTML = '<p class="empty">Choose an order to see the details.</p>'; return }
  const nx = NEXT[o.status];
  el.innerHTML = `<button type="button" class="btn" id="back">Back to orders</button>
  <div class="top"><div><h2>${esc(o.name)}</h2><p class="due">Needed ${esc(due(o))}</p><p>${esc(o.id)}, placed ${esc(new Date(o.created).toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p></div><span class="tag ${esc(o.status)}">${STATUS[o.status]}</span></div>
  <div class="acts">${nx ? `<button type="button" class="btn go" data-to="${nx[0]}">${nx[1]}</button>` : ''}<a class="btn" href="tel:${esc(o.phone.replace(/[^\d+]/g, ''))}">Call ${esc(o.phone)}</a><a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa(o.phone)}?text=${encodeURIComponent(`Hi ${o.name}, this is Dana's Delights about your order ${o.id} for ${day(o.date)}.`)}">Message customer</a><button type="button" class="btn" id="print">Print</button></div>
  ${o.notes ? `<h3>Customer's notes</h3><p class="note">${esc(o.notes)}</p>` : ''}
  ${o.items.map((l, i) => `<div class="item"><b>${l.qty} x ${esc(l.name)}</b><b>${rand(l.price * l.qty)}</b>${l.design ? cakeBox(l, i) : ''}</div>`).join('')}
  <p class="tot"><span>Guide total</span><span>${rand(o.total)}</span></p>
  <form class="own" id="own"><div><label for="st">Status</label><select class="field" id="st">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div><label for="quote">Final price in rand</label><input class="field" id="quote" inputmode="decimal" value="${o.quote ?? ''}" placeholder="${o.total}"></div>
  <div class="w"><label for="on">Private notes</label><textarea class="field" id="on" rows="3" maxlength="3000">${esc(o.ownerNotes)}</textarea></div>
  <div class="w"><button class="btn go">Save</button> <button type="button" class="btn bad" id="del">Delete order</button></div></form><p id="msg" role="status">${esc(say)}</p>`;
  globalThis.Cake3D?.upgrade($('#detail'));
}
function cakeBox(l, i) {
  const d = Cake.clean(l.design), r = Cake.draw(d, 'a' + i);
  return `<div class="cakebox"><div><span class="c3" data-cake3d="${esc(JSON.stringify(d))}" data-alt="The cake the customer designed"><svg viewBox="${r.box}" role="img" aria-label="The cake the customer designed">${r.svg}</svg></span>${l.photo ? `<a href="/api/admin/photos/${encodeURIComponent(l.photo)}" target="_blank" rel="noopener"><img src="/api/admin/photos/${encodeURIComponent(l.photo)}" alt="Customer's picture"></a>` : ''}</div><dl>${Cake.describe(d).map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl></div>`;
}
async function patch(data) {
  try { const o = await api('orders/' + cur, 'PATCH', data); orders = orders.map(x => x.id === o.id ? o : x); const typed = ['#quote', '#on'].map(k => [k, $(k)?.value]); list(); detail('Saved.');
    // a status button must not wipe a price or note still being typed
    if (!('quote' in data)) for (const [k, v] of typed) if (v !== undefined) $(k).value = v }
  catch (e) { const m = $('#msg'); if (m) { m.className = 'err'; m.textContent = e.message } }
}

$('#login').onsubmit = async e => { e.preventDefault(); $('#loginErr').textContent = ''; try { await api('login', 'POST', { password: $('#pw').value }); $('#pw').value = ''; await refresh() } catch (x) { $('#loginErr').textContent = x.message } };
$('#out').onclick = async () => { try { await api('logout', 'POST') } catch {} signedOut() };
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) { view = b.dataset.v; $('#q').value = ''; list() } };
$('#q').oninput = list;
$('#list').onclick = e => { const b = e.target.closest('.o'); if (b) { cur = b.dataset.id; list(); detail(); if (innerWidth <= 860) scrollTo(0, 0) } };
$('#detail').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'back') { cur = null; list(); detail() }
  if (b.id === 'print') print();
  if (b.dataset.to) patch({ status: b.dataset.to });
  if (b.id === 'del' && confirm('Delete this order and its pictures? This cannot be undone.')) { try { await api('orders/' + cur, 'DELETE'); orders = orders.filter(o => o.id !== cur); cur = null; list(); detail() } catch (x) { $('#msg').className = 'err'; $('#msg').textContent = x.message } }
});
$('#detail').addEventListener('submit', e => {
  e.preventDefault(); const s = $('#quote').value.replace(/[R\s]/gi, '').replace(',', '.'), q = s === '' ? null : Number(s);
  if (q !== null && !(q >= 0)) { $('#msg').className = 'err'; $('#msg').textContent = 'Please enter the price as a number.'; return }
  patch({ status: $('#st').value, quote: q, ownerNotes: $('#on').value });
});
if ('Notification' in window && Notification.permission === 'default') { $('#alerts').hidden = false; $('#alerts').onclick = async () => { await Notification.requestPermission(); $('#alerts').hidden = true } }
refresh();
}
