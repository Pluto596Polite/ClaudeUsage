// Works out a cake design from a photo on the customer's own device.
// Used when the server has no AI key, or the AI can't be reached. It reads the
// outline (tiers) and colours only, so it's a starting point, not a perfect copy.
(root => {
  const dist = (a, b) => Math.hypot((a[0] - b[0]) * .8, a[1] - b[1], (a[2] - b[2]) * .7);
  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  function kmeans(px, k) {
    if (!px.length) return [];
    let cs = Array.from({ length: k }, (_, i) => px[Math.floor((i + .5) * px.length / k)].slice()), out = [];
    for (let it = 0; it < 8; it++) {
      const sum = cs.map(() => [0, 0, 0, 0]);
      for (const q of px) { let b = 0, bd = 1e9; cs.forEach((c, i) => { const e = dist(c, q); if (e < bd) { bd = e; b = i } }); const s = sum[b]; s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; s[3]++ }
      cs = sum.map((s, i) => s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cs[i]); out = cs.map((c, i) => ({ c, n: sum[i][3] }));
    }
    return out.sort((a, b) => b.n - a.n);
  }
  // data: RGBA pixels. Returns a partial design; Cake.clean() fills the rest.
  function analyse(data, W, H) {
    const at = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]] };
    // 1. backdrop = everything reachable from the edges that looks like the edges
    const edge = []; for (let y = 0; y < H; y++) edge.push(at(0, y), at(1, y), at(W - 1, y), at(W - 2, y)); for (let x = 0; x < W; x++) edge.push(at(x, 0), at(x, 1));
    const bg = kmeans(edge, 4).filter(k => k.n > edge.length * .06).map(k => k.c), back = new Uint8Array(W * H), q = [];
    const push = (x, y, from) => { if (x < 0 || y < 0 || x >= W || y >= H || back[y * W + x]) return; const c = at(x, y); const e = Math.min(...bg.map(b => dist(b, c))); if (e < 18 || (from && e < 40 && dist(from, c) < 5)) { back[y * W + x] = 1; q.push([x, y]) } };
    for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y) } for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1) }
    while (q.length) { const [x, y] = q.pop(), c = at(x, y); push(x + 1, y, c); push(x - 1, y, c); push(x, y + 1, c); push(x, y - 1, c) }
    // 2. biggest thing left in the picture
    const seen = new Uint8Array(W * H); let best = [];
    for (let i = 0; i < W * H; i++) { if (back[i] || seen[i]) continue; const comp = [], st = [i]; seen[i] = 1; while (st.length) { const j = st.pop(); comp.push(j); const x = j % W; for (const n of [x ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (n >= 0 && n < W * H && !back[n] && !seen[n]) { seen[n] = 1; st.push(n) } } if (comp.length > best.length) best = comp }
    let sure = best.length > W * H * .06 && best.length < W * H * .85;
    // 3. width of it on every row; steps in the width are tiers
    const L = new Array(H).fill(W), R = new Array(H).fill(-1);
    if (sure) for (const j of best) { const x = j % W, y = (j / W) | 0; L[y] = Math.min(L[y], x); R[y] = Math.max(R[y], x) }
    else for (let y = Math.round(H * .2); y < H * .85; y++) { L[y] = Math.round(W * .25); R[y] = Math.round(W * .75) }
    const rows = []; for (let y = 0; y < H; y++) if (R[y] >= L[y]) rows.push(y);
    const y0 = rows[0], y1 = rows.at(-1), hgt = y1 - y0 + 1, wid = y => R[y] - L[y] + 1;
    let runs = []; // rows whose width stays the same
    for (let y = y0; y <= y1; y++) { const w = wid(y), r = runs.at(-1); if (r && Math.abs(r.w / r.n - w) < Math.max(3, w * .07)) { r.w += w; r.n++; r.b = y } else runs.push({ a: y, b: y, w, n: 1 }) }
    runs = runs.map(r => ({ ...r, w: r.w / r.n })).filter(r => r.n >= hgt * .09 && r.w > W * .1);
    const merged = []; for (const r of runs) { const m = merged.at(-1); if (m && r.w < m.w * 1.13 && r.w > m.w * .8) { m.b = r.b; m.n += r.n; m.w = Math.max(m.w, r.w) } else merged.push({ ...r }) }
    // tallest stack of blocks that narrows upwards; flat wide ones are stands and tables
    const blocks = merged.reverse().filter(r => r.n > r.w * .2), chain = blocks.map(r => ({ list: [r], sum: r.n }));
    blocks.forEach((r, i) => { for (let j = 0; j < i; j++) if (r.w < blocks[j].w * .92 && r.w > blocks[j].w * .3 && chain[j].list.length < 4 && chain[j].sum + r.n > chain[i].sum) chain[i] = { list: [...chain[j].list, r], sum: chain[j].sum + r.n } });
    let bands = chain.sort((a, b) => b.sum - a.sum)[0]?.list || []; // bottom to top
    if (!bands.length) { bands = [{ a: Math.round(y0 + hgt * .3), b: y1, n: hgt * .7, w: W * .5 }]; sure = false }
    // 4. colours
    const area = (a, b, f = .3) => { const o = []; for (let y = Math.round(a); y <= b; y++) { const m = (L[y] + R[y]) / 2, h = wid(y) * f; for (let x = Math.round(m - h); x <= m + h; x++) if (x >= 0 && x < W && y >= 0 && y < H) o.push(at(x, y)) } return o };
    let drip = null;
    const tiers = bands.map((r, i) => {
      const main = kmeans(area(r.a + r.n * .45, r.b - r.n * .1), 3)[0]?.c || [250, 240, 226], top = kmeans(area(r.a, r.a + r.n * .16), 2)[0]?.c || main;
      if (!drip && dist(main, top) > 75) drip = top;
      const lift = Math.min(1.12, 255 / Math.max(...main)); return { color: hex(main.map(v => v * lift)), finish: 'smooth' };
    });
    // 5. what's on top
    const crown = area(Math.max(0, bands.at(-1).a - hgt * .2), bands.at(-1).a + 2, .5).filter(c => Math.min(...bg.map(b => dist(b, c))) > 40);
    const count = f => crown.filter(f).length / Math.max(1, crown.length), tops = [];
    if (crown.length > 25) {
      if (count(([r, g, b]) => r > 130 && g < 85 && b < 100) > .14) tops.push('berries');
      if (count(([r, g, b]) => r > 185 && g > 90 && g < 200 && b > 110 && r - g > 32) > .18) tops.push('roses');
      if (count(([r, g, b]) => r > 165 && g > 120 && b < 110 && r - b > 85) > .22) tops.push('balls');
      if (!tops.length && count(([r, g, b]) => r < 110 && g < 80 && b < 75) > .4) tops.push('chocolate');
    }
    return { sure, design: { shape: 'round', size: String(bands.length), tiers, drip: !!drip, dripColor: drip ? hex(drip) : undefined, border: 'none', tops, spread: 'top', msg: '' } };
  }
  const api = { analyse };
  if (typeof module !== 'undefined') module.exports = api; else root.Match = api;
})(globalThis);
