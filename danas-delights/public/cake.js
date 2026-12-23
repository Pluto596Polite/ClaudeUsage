// Cake designs: cleaning, pricing, describing and drawing.
// Shared by the website, the admin page and the server. A design is plain data, so
// the owner sees exactly the cake the customer built.
(root => {
  const SIZES = {
    bento: { label: 'Bento, 12cm', price: 250, tiers: [[270, 130]] },
    1: { label: '1 tier', price: 450, tiers: [[330, 215]] },
    2: { label: '2 tiers', price: 1500, tiers: [[345, 170], [235, 140]] },
    3: { label: '3 tiers', price: 1500, tiers: [[350, 170], [250, 125], [160, 95]] },
    4: { label: '4 tiers', price: 1500, tiers: [[350, 140], [270, 115], [190, 100], [120, 80]] },
  };
  const COLOURS = { Ivory: '#fbf0e2', White: '#ffffff', Blush: '#f3bcbd', Rose: '#dd6f86', Red: '#b8283a', Peach: '#f8c89c', Butter: '#f8dd8c', Sage: '#b9ccb0', Mint: '#a9dcc9', 'Sky blue': '#a4cfe8', Navy: '#2f3f6b', Lilac: '#cdb7e0', Chocolate: '#754330', 'Dark chocolate': '#4d2517', Black: '#2d2526', Gold: '#d9a93f' };
  const FINISHES = { smooth: 'Smooth', combed: 'Combed', ombre: 'Ombré', naked: 'Semi-naked', rosettes: 'Rosettes', stripes: 'Stripes', dots: 'Pearls', sprinkles: 'Sprinkles', marble: 'Marble', gold: 'Gold leaf' };
  const TOPS = { roses: 'Roses', berries: 'Berries', macarons: 'Macarons', chocolate: 'Chocolates', balls: 'Gold balls', greenery: 'Greenery', butterflies: 'Butterflies', candles: 'Candles' };
  const SHAPES = { round: 'Round', square: 'Square' };
  const SPREADS = { top: 'On top', tiers: 'Between tiers', cascade: 'Cascade down' };
  const BORDERS = { none: 'None', pearls: 'Pearls', shells: 'Shells' };
  const FONTS = { script: 'Script', serif: 'Classic', bold: 'Bold' };
  const STANDS = { white: 'White', gold: 'Gold', wood: 'Wood' };
  const FACE = { script: ['Satisfy,cursive', 400], serif: ["'Playfair Display',Georgia,serif", 600], bold: ['Nunito,system-ui,sans-serif', 800] };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  const DEFAULT = { shape: 'round', size: '2', tiers: [{ color: '#f3bcbd', finish: 'combed' }, { color: '#fbf0e2', finish: 'smooth' }], drip: true, dripColor: '#4d2517', border: 'pearls', borderColor: '#f3bcbd', tops: ['roses'], flowerColor: '#dd6f86', spread: 'tiers', msg: 'Happy Birthday', msgColor: '#4d2517', font: 'script', topper: '', number: '', stand: 'white' };

  // Turns anything (saved carts, requests, AI output) into a valid design.
  function clean(d) {
    d = d && typeof d === 'object' ? d : {};
    const one = (v, map, def) => Object.hasOwn(map, String(v)) ? String(v) : def;
    const hex = (v, def) => /^#[0-9a-f]{6}$/i.test(v) ? String(v).toLowerCase() : def;
    const text = (v, n) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);
    const size = one(d.size, SIZES, DEFAULT.size), from = Array.isArray(d.tiers) ? d.tiers : [], tiers = [];
    for (let i = 0; i < SIZES[size].tiers.length; i++) {
      const t = from[i] || tiers[i - 1] || DEFAULT.tiers[0];
      tiers.push({ color: hex(t.color, '#fbf0e2'), finish: one(t.finish, FINISHES, 'smooth') });
    }
    return {
      shape: one(d.shape, SHAPES, 'round'), size, tiers, drip: d.drip === true, dripColor: hex(d.dripColor, DEFAULT.dripColor),
      border: one(d.border, BORDERS, 'none'), borderColor: hex(d.borderColor, tiers[0].color),
      tops: Object.keys(TOPS).filter(t => Array.isArray(d.tops) && d.tops.includes(t)),
      flowerColor: hex(d.flowerColor, DEFAULT.flowerColor), spread: one(d.spread, SPREADS, 'top'),
      msg: text(d.msg, 24), msgColor: hex(d.msgColor, '#4d2517'), font: one(d.font, FONTS, 'script'),
      topper: text(d.topper, 16), number: text(d.number, 3).replace(/\D/g, '').slice(0, 2), stand: one(d.stand, STANDS, 'white'),
    };
  }
  const price = d => SIZES[d.size].price;

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') };
  const lum = h => { const [r, g, b] = rgb(h); return (r * .3 + g * .59 + b * .11) / 255 };
  const colourName = h => { const a = rgb(h); let best = '', bd = 1e9; for (const [n, c] of Object.entries(COLOURS)) { const q = rgb(c).reduce((s, v, i) => s + (v - a[i]) ** 2, 0); if (q < bd) { bd = q; best = n } } return bd === 0 ? best : `${best}-ish (${h})` };
  const tierName = (i, n) => n === 1 ? 'Cake' : i === 0 ? 'Bottom tier' : i === n - 1 ? 'Top tier' : n === 3 ? 'Middle tier' : `Tier ${i + 1}`;

  // [label, value] rows, used in the cart and on the admin page
  function describe(d) {
    const n = d.tiers.length, rows = [['Size', `${SIZES[d.size].label}, ${SHAPES[d.shape].toLowerCase()}`]];
    d.tiers.forEach((t, i) => rows.push([tierName(i, n), `${colourName(t.color)}, ${FINISHES[t.finish].toLowerCase()}`]));
    if (d.drip) rows.push(['Drip', colourName(d.dripColor)]);
    if (d.border !== 'none') rows.push(['Border', `${BORDERS[d.border]}, ${colourName(d.borderColor)}`]);
    if (d.tops.length) rows.push(['Decorations', `${d.tops.map(t => TOPS[t]).join(', ')} (${SPREADS[d.spread].toLowerCase()})`]);
    if (d.tops.includes('roses') || d.tops.includes('butterflies')) rows.push(['Flower colour', colourName(d.flowerColor)]);
    if (d.msg.trim()) rows.push(['Message', `“${d.msg.trim()}”, ${FONTS[d.font].toLowerCase()} lettering, ${colourName(d.msgColor)}`]);
    if (d.topper.trim()) rows.push(['Topper', `“${d.topper.trim()}”`]);
    if (d.number) rows.push(['Number', d.number]);
    return rows;
  }

  /* ---------- drawing ---------- */
  const X = 300, BASE = 488;
  const ball = (id, a, b, c) => `<radialGradient id="${id}" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
  const side = (id, l, m, d) => `<linearGradient id="${id}"><stop offset="0" stop-color="${d}"/><stop offset=".16" stop-color="${m}"/><stop offset=".36" stop-color="${l}"/><stop offset=".62" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>`;
  const light = c => mix(c, '#ffffff', .5), dark = c => mix(c, '#4a2018', .32);
  const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

  const leaf = (x, y, r, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0Q${r * .9} ${-r * .75} ${r * 2} 0Q${r * .9} ${r * .75} 0 0" fill="#5f8a5c"/><path d="M0 0Q${r * .9} ${r * .75} ${r * 2} 0Z" fill="#3f6843"/></g>`;
  const rose = (p, x, y, r, k) => { let s = `<g transform="translate(${x} ${y})">`; for (const [q, n, o] of [[1, 6, 0], [.74, 5, 30], [.48, 4, 10]]) for (let i = 0; i < n; i++) { const a = (i * 360 / n + o) / 57.3; s += `<circle r="${r * q * .52}" cx="${r * q * .52 * Math.cos(a)}" cy="${r * q * .52 * Math.sin(a)}" fill="url(#${p}r${k})"/>` } return s + `<circle r="${r * .2}" fill="url(#${p}r${k})"/></g>` };
  const straw = (p, x, y, r, a) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${r / 20})"><path d="M0 22C-14 14-21 0-17-9-13-17-5-16 0-13 5-16 13-17 17-9 21 0 14 14 0 22Z" fill="url(#${p}s)"/><g fill="#ffd98f">${[[-9, -5], [0, -6], [9, -5], [-5, 3], [5, 3], [-8, 9], [0, 11], [8, 8]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="1" ry="1.7"/>`).join('')}</g><path d="M0-12Q-7-21-16-14-9-9 0-11 9-9 16-14 7-21 0-12ZM0-12Q-3-19 0-24 4-19 0-12" fill="#5f8a5c"/></g>`;
  const rasp = (p, x, y, r) => [[0, -.6], [-.52, -.38], [.52, -.38], [-.68, .08], [.68, .08], [0, -.12], [-.38, .32], [.38, .32], [0, .62]].map(([a, b]) => `<circle cx="${x + a * r}" cy="${y + b * r}" r="${r * .38}" fill="url(#${p}a)"/>`).join('');
  const blue = (p, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${p}b)"/><path d="M${x - r * .34} ${y - r * .2}l${r * .22} ${r * .1} ${r * .12}-${r * .26} ${r * .12} ${r * .26} ${r * .24}-${r * .1}-${r * .14} ${r * .26}h-${r * .42}z" fill="#232a4d"/>`;
  const macaron = (x, y, r, c, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M${-r} ${-r * .12}Q${-r} ${-r * .8} 0 ${-r * .8}T${r} ${-r * .12}Z" fill="${c}"/><path d="M${-r * .7} ${-r * .4}Q${-r * .4} ${-r * .68} 0 ${-r * .68}" fill="none" stroke="#fff" stroke-width="${r * .1}" stroke-linecap="round" opacity=".6"/><rect x="${-r * .92}" y="${-r * .14}" width="${r * 1.84}" height="${r * .26}" rx="${r * .1}" fill="#fff6ea"/><path d="M${-r} ${r * .1}Q${-r} ${r * .72} 0 ${r * .72}T${r} ${r * .1}Z" fill="${dark(c)}"/></g>`;
  const choc = (x, y, r, a, k) => `<g transform="translate(${x} ${y}) rotate(${a})">${k % 2 ? `<rect x="${-r}" y="${-r * .8}" width="${r * 2}" height="${r * 1.6}" rx="${r * .16}" fill="#5b2e1d"/><rect x="${-r * .78}" y="${-r * .6}" width="${r * .68}" height="${r * 1.1}" rx="${r * .1}" fill="#7d4730"/><rect x="${r * .1}" y="${-r * .6}" width="${r * .68}" height="${r * 1.1}" rx="${r * .1}" fill="#7d4730"/>` : `<circle r="${r * .9}" fill="#3b2019"/><circle r="${r * .66}" fill="#5a382c"/><path d="M${-r * .35} 0H${r * .35}M0 ${-r * .35}V${r * .35}" stroke="#2c1711" stroke-width="${r * .14}"/>`}</g>`;
  const fly = (x, y, r, c, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0C${-r * .3} ${-r * 1.3} ${-r * 1.6} ${-r * 1.1} ${-r * 1.2} ${-r * .1}Q${-r * .9} ${r * .1} 0 0C${-r * 1.1} ${r * .1} ${-r * .9} ${r} ${-r * .3} ${r * .7}Z" fill="${c}"/><path d="M0 0C${r * .3} ${-r * 1.3} ${r * 1.6} ${-r * 1.1} ${r * 1.2} ${-r * .1}Q${r * .9} ${r * .1} 0 0C${r * 1.1} ${r * .1} ${r * .9} ${r} ${r * .3} ${r * .7}Z" fill="${dark(c)}"/><path d="M0 ${-r * .45}V${r * .6}" stroke="#43261f" stroke-width="${r * .14}" stroke-linecap="round"/></g>`;

  function item(p, d, kind, x, y, r, i) {
    const tilt = (i * 47) % 50 - 25;
    if (kind === 'roses') return rose(p, x, y, r * 1.12, i % 3);
    if (kind === 'berries') return [straw(p, x, y, r * 1.05, tilt), rasp(p, x, y, r * .8), straw(p, x, y, r, -tilt), blue(p, x, y, r * .58), rasp(p, x, y, r * .74)][i % 5];
    if (kind === 'macarons') return macaron(x, y, r, [d.flowerColor, light(d.flowerColor), '#b9ccb0', '#f8dd8c'][i % 4], tilt);
    if (kind === 'chocolate') return choc(x, y, r * .86, tilt, i);
    if (kind === 'balls') return `<circle cx="${x}" cy="${y}" r="${r * (i % 2 ? .55 : .85)}" fill="url(#${p}g)"/>`;
    return leaf(x, y, r * .95, (i * 137) % 360) + leaf(x, y, r * .8, (i * 137 + 130) % 360);
  }

  function tier(p, i, yb, w, h, d) {
    const { color: c, finish } = d.tiers[i], sq = d.shape === 'square', rx = w / 2, ry = w * (sq ? .085 : .115), yt = yb - h, id = p + 'k' + i;
    const at = x => sq ? ry : ry * Math.sqrt(Math.max(0, 1 - ((x - X) / rx) ** 2));
    const px = (k, n) => sq ? X - rx + w * (k + .5) / n : X - Math.cos(Math.PI * (k + .5) / n) * rx * .985;
    const span = (k, n) => sq ? w / n : w / n * 1.12 * Math.sin(Math.PI * (k + .5) / n) + 3;
    const curve = y => sq ? `M${X - rx} ${y + ry}H${X + rx}` : `M${X - rx} ${y}A${rx} ${ry} 0 0 0 ${X + rx} ${y}`;
    const body = sq ? `M${X - rx} ${yt + ry}V${yb + ry}H${X + rx}V${yt + ry}Z` : `M${X - rx} ${yt}V${yb}A${rx} ${ry} 0 0 0 ${X + rx} ${yb}V${yt}Z`;
    const cap = (f, k = 1, o = 1) => sq ? `<path d="M${X - rx * k} ${yt + ry * k}H${X + rx * k}L${X + rx * .86 * k} ${yt - ry * k}H${X - rx * .86 * k}Z" fill="${f}" opacity="${o}"/>` : `<ellipse cx="${X}" cy="${yt}" rx="${rx * k}" ry="${ry * k}" fill="${f}" opacity="${o}"/>`;
    const rnd = seeded(97 + i * 13), grid = (gap, fn) => { let s = ''; const n = Math.round(w / gap), m = Math.floor(h / gap); for (let r = 0; r <= m; r++) for (let k = 0; k < n; k++) { const x = px(k + (r % 2 ? .25 : -.25), n); s += fn(x, yt + at(x) + gap * (r + .5) * h / (gap * (m + 1)), k + r) } return s };
    let s = `<g data-tier="${i}"><defs>${side(id + 'c', light(c), c, dark(c))}${ball(id + 'b', light(c), c, dark(c))}<linearGradient id="${id}o" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="${id}"><path d="${body}"/></clipPath></defs><path d="${body}" fill="url(#${id}c)"/><g clip-path="url(#${id})">`;
    if (finish === 'combed') for (let y = yt + 12; y < yb; y += 11) s += `<path d="${curve(y)}" fill="none" stroke="${dark(c)}" stroke-width="2.4" opacity=".28"/><path d="${curve(y + 3)}" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>`;
    if (finish === 'ombre') s += `<rect x="${X - rx}" y="${yt}" width="${w}" height="${h + ry}" fill="url(#${id}o)"/>`;
    if (finish === 'naked') { for (let k = 0; k < 3; k++) s += `<path d="${curve(yt + h * (k + .5) / 3)}" fill="none" stroke="#b97c48" stroke-width="${h / 3 - 9}" opacity=".62"/>`; for (let k = 0; k < 16; k++) { const x = X - rx + rnd() * w; s += `<ellipse cx="${x}" cy="${yt + at(x) + rnd() * h}" rx="${18 + rnd() * 34}" ry="${5 + rnd() * 9}" fill="${light(c)}" opacity=".6"/>` } }
    if (finish === 'stripes') { const n = Math.round(w / 21); for (let k = 0; k < n; k += 2) s += `<path d="M${px(k, n)} ${yt}V${yb + ry}" stroke="${lum(c) > .8 ? d.flowerColor : '#fff'}" stroke-width="${span(k, n)}" opacity=".6"/>` }
    if (finish === 'dots') s += grid(30, (x, y) => `<circle cx="${x}" cy="${y}" r="4.6" fill="url(#${p}w)"/>`);
    if (finish === 'marble') for (let k = 0; k < 9; k++) { const y = yt + rnd() * h, a = rnd() * 60 - 30; s += `<path d="M${X - rx} ${y}q${w * .2} ${a} ${w * .4} ${-a * .4}t${w * .3} ${a}t${w * .4} ${-a}" fill="none" stroke="${k % 3 ? (lum(c) > .6 ? '#8d8388' : '#fff') : '#fff'}" stroke-width="${2 + rnd() * 9}" opacity="${.16 + rnd() * .22}"/>` }
    if (finish === 'rosettes') s += grid(33, (x, y) => `<circle cx="${x}" cy="${y}" r="19" fill="url(#${id}b)"/><path d="M${x - 12} ${y}a12 12 0 1 1 12 12M${x - 5} ${y}a6 6 0 1 1 6 6" fill="none" stroke="${dark(c)}" stroke-width="2" stroke-linecap="round" opacity=".5"/>`);
    if (finish === 'sprinkles') for (let k = 0; k < w * h / 420; k++) { const x = X - rx + rnd() * w, y = yt + at(x) + Math.sqrt(rnd()) * h, a = rnd() * 6.3; s += `<path d="M${x} ${y}l${Math.cos(a) * 8} ${Math.sin(a) * 8}" stroke="${['#dd6f86', '#f0b429', '#4fa39a', '#6d8fd0', '#b07cc6', '#ffffff'][k % 6]}" stroke-width="3.6" stroke-linecap="round"/>` }
    if (finish === 'gold') for (let k = 0; k < 26; k++) { const x = X - rx + rnd() * w, y = yt + at(x) + rnd() * h, q = 4 + rnd() * 11; s += `<path d="M${x} ${y}l${q} ${-q * .6} ${q * .7} ${q * .8} ${-q * .5} ${q * .7} ${-q * .9} ${-q * .1}z" fill="${k % 2 ? '#d9a93f' : '#f0cf78'}"/>` }
    s += '</g>';
    if (d.drip) {
      const n = Math.round(w / 23), len = [.2, .38, .24, .5, .16, .33, .27], hi = mix(d.dripColor, '#ffffff', .4); let a = '', b = '';
      for (let k = 0; k < n; k++) { const x = px(k, n), y = yt + at(x), L = len[k % 7] * Math.min(h, 170) * .8, sw = Math.max(7, span(k, n)); a += `<path d="M${x} ${sq ? y : yt}V${y + L}" stroke="${d.dripColor}" stroke-width="${sw}" stroke-linecap="round"/>`; b += `<path d="M${x - sw * .2} ${y + 4}V${y + L - 2}" stroke="${hi}" stroke-width="${sw * .17}" stroke-linecap="round" opacity=".75"/>` }
      s += a + b + cap(d.dripColor) + cap(hi, .84, .3);
    } else s += cap(mix(c, '#ffffff', .22)) + cap('#ffffff', .82, .25);
    if (d.border !== 'none') { const m = Math.round(w / 21); for (let k = 0; k <= m; k++) { const x = sq ? X - rx + w * k / m : X - Math.cos(Math.PI * k / m) * rx, y = yb + at(x) - 3, r = w / 29 + 2; s += d.border === 'pearls' ? `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${p}p)"/>` : `<path d="M${x - r * 1.1} ${y + r * .7}Q${x - r * 1.2} ${y - r} ${x} ${y - r * 1.5}Q${x + r * 1.2} ${y - r} ${x + r * 1.1} ${y + r * .7}Z" fill="url(#${p}p)"/><path d="M${x} ${y - r * 1.2}V${y + r * .4}M${x - r * .5} ${y - r * .8}V${y + r * .4}M${x + r * .5} ${y - r * .8}V${y + r * .4}" stroke="${dark(d.borderColor)}" opacity=".4"/>` } }
    return s + '</g>';
  }

  // where decorations sit on top, back to front: x, y, radius
  const SLOTS = [[-58, -34, 27], [2, -56, 30], [60, -34, 27], [-30, -40, 24], [33, -42, 24], [-98, -4, 24], [99, -4, 24], [-72, -18, 22], [78, -18, 22], [-28, -6, 29], [36, -6, 28], [4, -20, 24], [-64, 8, 23], [70, 8, 23], [-14, 22, 21], [22, 24, 21], [-42, 22, 18], [50, 22, 18]];

  // Returns { svg, box }. p is an id prefix, unique per drawing on a page.
  function draw(d, p) {
    const T = SIZES[d.size].tiers, F = d.flowerColor, st = { white: ['#ffffff', '#f7ece4', '#cfb5aa', '#fffaf5'], gold: ['#fff0c0', '#dcae4b', '#94681c', '#f0cf78'], wood: ['#d9a878', '#b57c4b', '#754522', '#cf9c69'] }[d.stand];
    const mound = d.tops.filter(t => t !== 'candles' && t !== 'butterflies');
    let y = BASE, s = `<defs>${side(p + 't', st[0], st[1], st[2])}${ball(p + 'p', light(d.borderColor), d.borderColor, dark(d.borderColor))}${ball(p + 'w', '#ffffff', '#fbf3ec', '#cdb6aa')}${ball(p + 'g', '#fff3c4', '#dcae4b', '#8f6418')}${ball(p + 's', '#ff7a6b', '#d8283a', '#8d0f24')}${ball(p + 'a', '#f58aa0', '#cf2f55', '#86143a')}${ball(p + 'b', '#8f9fd0', '#46548c', '#232a4d')}${ball(p + 'r0', light(F), F, dark(F))}${ball(p + 'r1', '#ffffff', '#fbeee2', '#dcbfae')}${ball(p + 'r2', '#ffffff', light(F), F)}<linearGradient id="${p}m" x2="1" y2="1"><stop offset="0" stop-color="#e9c25f"/><stop offset=".5" stop-color="#b07f22"/><stop offset="1" stop-color="#e3b54c"/></linearGradient><radialGradient id="${p}h"><stop offset="0" stop-color="#43261f" stop-opacity=".5"/><stop offset="1" stop-color="#43261f" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="320" cy="604" rx="235" ry="28" fill="url(#${p}h)"/><path d="M262 520Q288 566 218 594Q300 624 382 594Q312 566 338 520Z" fill="url(#${p}t)"/><path d="M78 502V512A222 42 0 0 0 522 512V502Z" fill="url(#${p}t)"/><ellipse cx="300" cy="502" rx="222" ry="40" fill="${st[3]}"/><ellipse cx="300" cy="502" rx="206" ry="34" fill="none" stroke="${st[2]}" stroke-width="2" opacity=".45"/><ellipse cx="310" cy="507" rx="196" ry="30" fill="url(#${p}h)"/>`;
    const tops = [];
    T.forEach(([w, h], i) => { s += tier(p, i, y, w, h, d); y -= h; tops.push(y) });
    const ry = i => T[i][0] * (d.shape === 'square' ? .085 : .115);
    if (mound.length && d.spread === 'tiers') T.forEach((_, i) => {
      if (i === T.length - 1) return; const e = i % 2 ? 1 : -1, x = X + e * (T[i + 1][0] / 2), yy = tops[i];
      [[2, -2, 19], [-24, 8, 16], [18, 10, 15], [-6, 14, 14]].forEach(([a, b, r], k) => { s += (k ? '' : leaf(x, yy, 16, e < 0 ? 170 : 10)) + item(p, d, mound[k % mound.length], x + e * a, yy + b, r, k + i) });
    });
    if (mound.length && d.spread === 'cascade') {
      let k = 0; for (let yy = y + 26; yy < BASE + 4; yy += 21, k++) { let i = tops.findIndex(t => yy >= t); const x = X + T[i][0] * .36 + Math.sin(k * 1.9) * 13, r = 15 + (k * 7) % 8; s += (k % 3 ? '' : leaf(x, yy, 14, k % 2 ? 20 : 160)) + item(p, d, mound[k % mound.length], x, yy + ry(i) * .6, r, k) }
    }
    const k = Math.min(1.05, T.at(-1)[0] / 290);
    let up = mound.length ? 105 * k + 14 : 20;
    const high = mound.length ? 62 * k : 8;
    if (d.topper.trim()) {
      const f = Math.min(62, 640 / d.topper.length), b = y - high - 52;
      s += `<path d="M262 ${b + 4}V${y}M338 ${b + 4}V${y}" stroke="url(#${p}g)" stroke-width="4"/><path d="M262 ${b + 4}V${y}M338 ${b + 4}V${y}" stroke="#b07f22" stroke-width="3"/><text x="300" y="${b}" text-anchor="middle" font-family="Satisfy,cursive" font-size="${f}" fill="url(#${p}m)" stroke="#8f6418" stroke-width=".8">${esc(d.topper)}</text>`; up = Math.max(up, high + 60 + f);
    }
    if (d.number) {
      const b = y - high - (d.topper.trim() ? 118 : 8);
      s += (d.topper.trim() ? '' : `<path d="M300 ${b - 6}V${y}" stroke="#b07f22" stroke-width="5"/>`) + `<text x="300" y="${b}" text-anchor="middle" font-family="'Playfair Display',Georgia,serif" font-weight="600" font-size="96" fill="url(#${p}m)" stroke="#8f6418" stroke-width="1.5">${d.number}</text>`; up = Math.max(up, y - b + 84);
    }
    s += `<g transform="translate(300 ${y}) scale(${k})">`;
    if (d.tops.includes('candles')) {
      const lift = mound.length ? 42 : 0; up = Math.max(up, (132 + lift) * k);
      s += [[-76, -4], [-38, 8], [0, -10], [38, 8], [76, -4]].map(([x, b], i) => (b -= lift, `<rect x="${x - 6}" y="${b - 78}" width="12" height="${80 + lift}" rx="3" fill="${['#e59aa0', '#7d9c78', '#f3b083'][i % 3]}"/><rect x="${x + 2}" y="${b - 78}" width="4" height="${80 + lift}" fill="#43261f" opacity=".18"/><path d="M${x} ${b - 78}v-8" stroke="#43261f" stroke-width="2"/><g class="flame"><path d="M${x} ${b - 118}q15 20 0 34q-15-14 0-34" fill="#f39a3d"/><path d="M${x} ${b - 104}q7 10 0 18q-7-8 0-18" fill="#ffe9a0"/></g>`)).join('');
    }
    if (mound.length) s += leaf(-88, -14, 30, 205) + leaf(84, -16, 30, -25) + leaf(-10, -72, 24, -115) + leaf(14, -72, 22, -55) + SLOTS.map(([x, yy, r], i) => item(p, d, mound[i % mound.length], x, yy, r, mound.length > 1 ? Math.floor(i / mound.length) : i)).join('');
    s += '</g>';
    if (d.tops.includes('butterflies')) { const c = [F, light(F), '#d9a93f']; T.forEach(([w, h], i) => { s += fly(X - w * .3, tops[i] + h * .42, 21, c[i % 3], -18) + fly(X + w * .33, tops[i] + h * .3, 17, c[(i + 1) % 3], 22) }); s += fly(X + T.at(-1)[0] * .34, y - 26, 26, c[0], 14) + fly(X - T.at(-1)[0] * .3, y - 14, 21, c[2], -20); up = Math.max(up, 56) }
    if (d.msg.trim()) {
      const [w, h] = T[0], sq = d.shape === 'square', by = BASE - h * .16 + (sq ? ry(0) - 8 : 0), r = w / 2 - 12, [face, wt] = FACE[d.font], cas = mound.length && d.spread === 'cascade';
      s += `<path id="${p}arc" d="${sq ? `M${300 - r} ${by}H${300 + r}` : `M${300 - r} ${by}A${r} ${w * .115} 0 0 0 ${300 + r} ${by}`}" fill="none"/><text font-family="${face}" font-weight="${wt}" font-size="${Math.min(h * .27, 52, w * (cas ? 1.15 : d.font === 'script' ? 1.6 : 1.4) / d.msg.length)}" fill="${d.msgColor}" text-anchor="middle" pointer-events="none"><textPath href="#${p}arc" startOffset="${cas ? 38 : 50}%">${esc(d.msg)}</textPath></text>`;
    }
    const top = Math.min(150, Math.floor(y - up - 14));
    return { svg: s, box: `50 ${top} 500 ${640 - top}` };
  }

  const api = { SIZES, COLOURS, FINISHES, TOPS, SHAPES, SPREADS, BORDERS, FONTS, STANDS, DEFAULT, clean, price, describe, draw, tierName, colourName, mix, lum, art: { leaf, straw, rasp, blue } };
  if (typeof module !== 'undefined') module.exports = api; else root.Cake = api;
})(globalThis);
