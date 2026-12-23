const { test, before, after } = require('node:test'), assert = require('node:assert'), { spawn } = require('node:child_process'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const Cake = require('./public/cake.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-')), PW = 'test-password-1';
let proc, base, ai, aiReply, aiSeen;
const JPG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
async function start() {
  proc = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, ADMIN_PASSWORD: PW, DATA_DIR: dir, PORT: '0', TRUST_PROXY: '1', ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${ai.address().port}`, NO_PROXY: '127.0.0.1' } });
  proc.stderr.on('data', () => {});
  base = await new Promise(ok => proc.stdout.on('data', d => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]) }));
}
before(async () => {
  ai = http.createServer(async (q, r) => { let s = ''; for await (const c of q) s += c; aiSeen = JSON.parse(s); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify(aiReply) }] })) });
  await new Promise(ok => ai.listen(0, '127.0.0.1', ok)); await start();
});
after(() => { proc.kill(); ai.close(); fs.rmSync(dir, { recursive: true }) });
let n = 0;
const call = (p, method = 'GET', body, h = {}) => fetch(base + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), 'X-Forwarded-For': h.ip || '10.0.0.' + ++n, ...h }, body: body && JSON.stringify(body) });
const good = (x = {}) => ({ key: 'k'.repeat(20) + ++n, name: 'Test', phone: '082 555 0100', date: '2099-05-01', notes: '<b>hi', items: [{ id: 'mini', qty: 3, price: 1 }, { design: { ...Cake.DEFAULT, size: 'bento' }, photo: JPG, qty: 1 }], ...x });
const login = async () => ({ Cookie: (await call('/api/admin/login', 'POST', { password: PW })).headers.get('set-cookie').split(';')[0] });

test('order reaches the admin page, priced by the server, and survives a restart', async () => {
  const o = good(), r = await call('/api/orders', 'POST', o); assert.equal(r.status, 201); const { id } = await r.json();
  assert.equal((await (await call('/api/orders', 'POST', o)).json()).id, id, 'retry returns the same order');
  proc.kill(); await new Promise(ok => proc.once('exit', ok)); await start();
  const c = await login(), { orders } = await (await call('/api/admin/orders', 'GET', null, c)).json();
  assert.equal(orders.length, 1); assert.equal(orders[0].total, 45 + 250); assert.equal(orders[0].key, undefined);
  const ph = '/api/admin/photos/' + orders[0].items[1].photo;
  assert.equal((await call(ph)).status, 401); assert.equal((await call(ph, 'GET', null, c)).status, 200);
  const p = await call('/api/admin/orders/' + id, 'PATCH', { status: 'confirmed', quote: 300 }, c); assert.equal((await p.json()).quote, 300);
  assert.equal((await call('/api/admin/orders/' + id, 'PATCH', { status: 'x' }, c)).status, 400);
  assert.equal((await call('/api/admin/orders/' + id, 'DELETE', null, c)).status, 200); assert.equal(fs.readdirSync(path.join(dir, 'photos')).length, 0);
});
test('bad orders are refused', async () => {
  for (const x of [{ name: '' }, { phone: 'abc' }, { date: '2020-01-01' }, { items: [] }, { items: [{ id: 'nope', qty: 1 }] }, { items: [{ id: 'mini', qty: -1 }] }, { items: [{ design: {}, qty: 1, photo: 'data:image/svg+xml;base64,AAAA' }] }]) assert.equal((await call('/api/orders', 'POST', good(x))).status, 400, JSON.stringify(x));
});
test('admin is locked without the right password', async () => {
  assert.equal((await call('/api/admin/orders')).status, 401);
  assert.equal((await call('/api/admin/orders', 'GET', null, { Cookie: 'dd_admin=9999999999999.forged' })).status, 401);
  let last; for (let i = 0; i < 9; i++) last = await call('/api/admin/login', 'POST', { password: 'wrong' }, { ip: '9.9.9.9' }); assert.equal(last.status, 429);
});
test('private files are not served', async () => { for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/data/orders', '/.env']) assert.equal((await call(p)).status, 404, p) });
test('AI reply becomes a clean design', async () => {
  aiReply = { is_cake: true, note: 'n', design: { ...Cake.DEFAULT, size: '3', tiers: [{ color: '"><script>', finish: 'gold' }], tops: ['berries', 'evil'] } };
  const r = await call('/api/match', 'POST', { image: JPG }), b = await r.json(); assert.equal(r.status, 200);
  assert.equal(b.design.tiers.length, 3); assert.deepEqual(b.design.tops, ['berries']); assert.ok(!JSON.stringify(b).includes('script>')); assert.equal(aiSeen.messages[0].content[0].type, 'image');
  aiReply = { is_cake: false, note: '', design: Cake.DEFAULT }; assert.equal((await call('/api/match', 'POST', { image: JPG })).status, 422);
});
