// Realistic 3D cakes. Takes the same design data as public/cake.js.
// Build with: npm run build  (writes public/cake3d.js)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, UP = V(0, 1, 0), OUT = V(0, 0, 1);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const col = h => new THREE.Color(h);

/* ---------- noise, sampled in 3D so nothing has a seam ---------- */
const hash = new Float32Array(4096); { const r = rng(7); for (let i = 0; i < 4096; i++) hash[i] = r() }
const h3 = (x, y, z) => hash[(x * 73 + y * 1291 + z * 397) & 4095];
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const m = k => lerp(lerp(h3(X, Y, Z + k), h3(X + 1, Y, Z + k), a), lerp(h3(X, Y + 1, Z + k), h3(X + 1, Y + 1, Z + k), a), b);
  return lerp(m(0), m(1), c);
}
const fbm = (x, y, z, o = 3) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 11; y = y * 2.03 + 5; z = z * 2.03 + 3; a *= .5 } return s / (1 - Math.pow(.5, o)) };

/* ---------- geometry helpers ---------- */
function surface(nu, nv, fn, closed) {
  const pos = [], uv = [], idx = [], colr = []; let hasC = false;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p[0], p[1], p[2]); uv.push(p[4] ?? i / nu, p[5] ?? j / nv); if (p[3] !== undefined) hasC = true; const c = p[3] ?? 1; colr.push(...(Array.isArray(c) ? c : [c, c, c])) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (hasC) g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { // make sure faces look outwards whichever way the shape was written
    const n = g.attributes.normal, m = V(); let s = 0; for (let i = 0; i < pos.length; i += 3) m.add(V(pos[i], pos[i + 1], pos[i + 2])); m.multiplyScalar(3 / pos.length);
    for (let i = 0; i < n.count; i++) s += n.getX(i) * (pos[i * 3] - m.x) + n.getY(i) * (pos[i * 3 + 1] - m.y) + n.getZ(i) * (pos[i * 3 + 2] - m.z);
    if (s < -.001 * n.count) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals() }
  }
  if (closed) { const n = g.attributes.normal, a = V(), b = V(); for (let j = 0; j <= nv; j++) { const p = j * (nu + 1), q = p + nu; a.fromBufferAttribute(n, p).add(b.fromBufferAttribute(n, q)).normalize(); n.setXYZ(p, a.x, a.y, a.z); n.setXYZ(q, a.x, a.y, a.z) } }
  return g;
}
const lathe = (pts, n = 64) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
function paint(g, f) { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) { const k = f(v.fromBufferAttribute(p, i)); c.set(k.isColor ? [k.r, k.g, k.b] : [k, k, k], i * 3) } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g }
const merge = list => { const g = mergeGeometries(list.map(x => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'color'].includes(k)) y.deleteAttribute(k); return y })); return g };
const place = (g, p, q, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), typeof s === 'number' ? V(s, s, s) : s));
const facing = (from, to) => new THREE.Quaternion().setFromUnitVectors(from, to.clone().normalize());

const cache = new Map(), keep = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k) };
const phys = o => new THREE.MeshPhysicalMaterial(o);
const GOLD = () => keep('gold', () => phys({ color: '#edbb58', metalness: 1, roughness: .27 }));

/* ---------- decorations: each modelled once, then instanced ---------- */
const PROPS = {
  rose: () => {
    const r = rng(5), parts = [surface(90, 10, (u, v) => { const t = u * TAU * 2.6, q = (.025 + .17 * u) * (.75 + .5 * Math.sin(v * 2.5)) * (1 - .25 * v * (1 - u)); return [Math.sin(t) * q, .16 + v * (.66 - .08 * u + .015 * Math.sin(t * 2.3)), Math.cos(t) * q, [.72 + .25 * v, .45 + .45 * v, .5 + .42 * v]] })];
    // petals: count, base radius, height, half width, lean, curl
    [[3, .1, .78, .27, -.02, .05], [4, .13, .78, .35, .14, .12], [5, .15, .78, .42, .4, .2], [6, .14, .8, .46, .72, .26], [7, .12, .8, .47, 1.06, .26]].forEach(([n, rad, H, W, lean, curl], L) => {
      for (let i = 0; i < n; i++) {
        const th = i * TAU / n + L * .8 + r() * .22, k = .95 + r() * .1, wob = r() * 6, le = lean + (r() - .5) * .1, c = Math.cos(le), sn = Math.sin(le);
        parts.push(surface(14, 12, (u, v) => {
          const a = u * 2 - 1, q = v * (1 - .5 * Math.pow(Math.abs(a), 2.3)), x = a * W * k * (.4 + .66 * Math.sin(v * Math.PI * .6)), y = H * k * q;
          const d = .2 * Math.sin(q * Math.PI * .62) - x * x * (1.15 - L * .16) + curl * Math.pow(q, 5) + .016 * Math.sin(a * 5 + wob) * q * q, up = y * c - d * sn - .07 * L * .5 + .04, out = rad + y * sn + d * c;
          return [Math.cos(th) * x + Math.sin(th) * out, up, -Math.sin(th) * x + Math.cos(th) * out, [.74 + .3 * q, .42 + .62 * Math.pow(q, .7), .46 + .58 * Math.pow(q, .7)]];
        }));
      }
    });
    return merge(parts);
  },
  strawberry: () => {
    const red = col('#c3101c'), pale = col('#ec6a4f'), seed = col('#e9b64e'), green = col('#4c7a2c'), parts = [], rad = y => .52 * Math.pow(Math.sin(Math.PI * Math.pow(clamp((y + .62) / 1.12), .62)), .72), seeds = [];
    for (let j = 0; j < 9; j++) { const y = -.5 + j * .105, n = Math.max(4, Math.round(rad(y) * 24)); for (let i = 0; i < n; i++) seeds.push([(i + (j % 2) / 2) * TAU / n, y]) }
    parts.push(paint(surface(72, 48, (u, v) => { const y = lerp(-.62, .5, v), th = u * TAU; let R = rad(y); for (const [a, b] of seeds) { const d = Math.hypot(Math.atan2(Math.sin(th - a), Math.cos(th - a)) * R, (y - b) * .8); if (d < .055) R -= .02 * (1 - d / .055) } return [Math.sin(th) * R, y, Math.cos(th) * R] }, true), p => red.clone().lerp(pale, step(.3, .52, p.y) * .75)));
    for (const [a, y] of seeds) { const R = rad(y) - .006, n = V(Math.sin(a), .1, Math.cos(a)); parts.push(paint(place(new THREE.SphereGeometry(1, 6, 5), V(Math.sin(a) * R, y, Math.cos(a) * R), facing(OUT, n), V(.014, .024, .012)), () => seed)) }
    for (let i = 0; i < 9; i++) { const a = i * TAU / 9, l = .34 + (i % 3) * .05; parts.push(paint(surface(4, 7, (u, v) => { const w = (u - .5) * .2 * Math.sin(Math.PI * Math.pow(v * .92 + .08, .7)), d = v * l; return [Math.sin(a) * d + Math.cos(a) * w, .5 + .1 * Math.sin(v * 2.4) - v * v * .1 + Math.abs(u - .5) * .04, Math.cos(a) * d - Math.sin(a) * w] }), p => green.clone().multiplyScalar(.75 + Math.hypot(p.x, p.z)))) }
    parts.push(paint(place(new THREE.CylinderGeometry(.025, .035, .16, 7), V(0, .6, 0)), () => green));
    return merge(parts);
  },
  raspberry: () => { const parts = [], c = col('#b80f35'), n = 54; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 1.75, r = Math.sqrt(1 - y * y), a = i * 2.39996, k = .94 + hash[i] * .12; const p = V(Math.sin(a) * r * .4, y * .44, Math.cos(a) * r * .4); parts.push(paint(place(new THREE.SphereGeometry(.112 * k, 10, 8), p), q => c.clone().multiplyScalar(.35 + .75 * step(.3, .54, Math.hypot(q.x, q.z, q.y * .9))))) } parts.push(paint(new THREE.SphereGeometry(.36, 12, 10), () => c.clone().multiplyScalar(.3))); return merge(parts) },
  blueberry: () => {
    const a = col('#1d2747'), b = col('#6476a8');
    return merge([paint(surface(40, 28, (u, v) => { const t = u * TAU, f = v * Math.PI, dent = f < .5 ? 1 - .2 * Math.pow(1 - f / .5, 1.4) : 1, crown = f > .26 && f < .5 ? .05 * Math.sin((f - .26) / .24 * Math.PI) * (.4 + .6 * Math.abs(Math.cos(t * 2.5))) : 0, R = .3; return [Math.sin(t) * Math.sin(f) * R, Math.cos(f) * R * dent * .92 + crown, Math.cos(t) * Math.sin(f) * R] }, true), p => Math.hypot(p.x, p.z) < .08 && p.y > 0 ? a.clone().multiplyScalar(.45) : a.clone().lerp(b, .15 + .6 * step(.35, .75, fbm(p.x * 7, p.y * 7, p.z * 7)))) ]);
  },
  macaron: () => {
    const shell = s => surface(72, 26, (u, v) => { const t = u * TAU; let r, y; if (v < .66) { const f = v / .66 * Math.PI / 2; r = Math.sin(f) * .5; y = .11 + Math.pow(Math.cos(f), .8) * .17 } else { const k = (v - .66) / .34; r = .5 + .022 * Math.sin(k * Math.PI) + .028 * (noise(Math.sin(t) * 13, k * 3, Math.cos(t) * 13 + s * 9) - .4) * Math.sin(k * Math.PI); y = .11 - k * .075 } return [Math.sin(t) * r, y * s, Math.cos(t) * r * s, v < .66 ? 1 : .82 + .2 * noise(Math.sin(t) * 13, 1, Math.cos(t) * 13)] }, true);
    return merge([shell(1), shell(-1), paint(new THREE.CylinderGeometry(.455, .455, .085, 48), () => col('#ffffff').multiplyScalar(1.25))]);
  },
  bar: () => { const parts = [paint(new RoundedBoxGeometry(.9, .16, .62, 3, .03), () => .8)]; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) parts.push(paint(place(new RoundedBoxGeometry(.25, .12, .25, 3, .045), V((i - 1) * .285, .1, (j - .5) * .285)), () => 1)); return merge(parts) },
  truffle: () => merge([paint(surface(40, 30, (u, v) => { const t = u * TAU, f = v * Math.PI, x = Math.sin(t) * Math.sin(f), y = Math.cos(f), z = Math.cos(t) * Math.sin(f), R = .36 * (1 + .06 * (fbm(x * 3, y * 3, z * 3) - .5)); return [x * R, y * R, z * R] }, true), () => 1), ...[-.2, -.1, 0, .1, .2].map(o => paint(place(new THREE.TorusGeometry(Math.sqrt(.365 ** 2 - o * o), .014, 6, 40), V(0, 0, 0).setX(o), facing(OUT, V(1, .15, .2))), () => col('#ffffff').multiplyScalar(4)))]),
  cookie: () => { const top = s => surface(60, 18, (u, v) => { const t = u * TAU, r = v < .8 ? v / .8 * .42 : .42, e = v < .8 ? 0 : (v - .8) / .2, bump = v < .8 ? (r > .33 ? .014 * Math.abs(Math.sin(t * 24)) : r > .29 ? .012 : r < .2 ? .012 * Math.abs(Math.cos(t * 4)) : 0) : 0; return [Math.sin(t) * r, s * (.13 - e * .08 + bump), Math.cos(t) * r * s, .75 + bump * 18] }, true); return merge([paint(top(1), () => col('#3a2620')), paint(top(-1), () => col('#3a2620')), paint(new THREE.CylinderGeometry(.385, .385, .1, 40), () => col('#fff3df'))]) },
  leaf: () => surface(8, 16, (u, v) => { const a = u * 2 - 1, w = .2 * Math.pow(Math.sin(Math.PI * Math.pow(v, .8)), .8) + .004; return [a * w, .13 * Math.sin(v * 2.6) - v * v * .16 + Math.abs(a) * w * .42, v, .95 + .35 * v - (Math.abs(a) < .13 ? -.16 : 0) - .08 * Math.abs(Math.sin(v * 24 + Math.abs(a) * 5))] }),
  rosette: () => surface(56, 16, (u, v) => { const t = u * TAU, g = Math.pow(Math.abs(Math.sin((t - v * TAU * 2.1) / 2)), .55), z = .42 * Math.pow(1 - v * v, .55) + .2 * g * (1 - v ** 5) + .02 * Math.sin(t * 11 + v * 16) * v; return [Math.sin(-t) * v, Math.cos(t) * v, z, .62 + .4 * g] }, true),
  shell: () => surface(40, 20, (u, v) => { const t = u * TAU, rib = 1 + .13 * Math.cos(t * 9), f = Math.pow(v, .75), r = .5 * Math.pow(Math.sin(Math.PI * clamp(.06 + f * .94)), .75) * (1 - f * .25) * rib; return [Math.sin(t) * r, .08 + f * .8, Math.cos(t) * r + f * f * .16, .72 + .3 * (rib - .87) / .26] }, true),
  wing: () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.1, .5, .55, .85, .82, .72); s.bezierCurveTo(1.0, .6, .8, .2, .5, .06); s.bezierCurveTo(.75, -.02, .72, -.42, .48, -.52); s.bezierCurveTo(.28, -.58, .08, -.3, 0, 0); return paint(new THREE.ShapeGeometry(s, 14), p => { const d = Math.hypot(p.x, p.y); return 1.05 - .5 * step(.72, 1.02, d + (p.y < 0 ? .3 : 0)) - .13 * Math.pow(Math.abs(Math.sin(Math.atan2(p.y, p.x) * 7)), 14) }) },
};
const prop = k => keep('p' + k, PROPS[k]);
const fruit = () => keep('mfruit', () => phys({ vertexColors: true, roughness: .34, clearcoat: .55, clearcoatRoughness: .22 }));
const MATS = {
  strawberry: fruit, raspberry: () => keep('mrasp', () => phys({ vertexColors: true, roughness: .42, clearcoat: .35, clearcoatRoughness: .3 })), blueberry: () => keep('mblue', () => phys({ vertexColors: true, roughness: .62 })),
  rose: () => keep('mrose', () => phys({ vertexColors: true, roughness: .75, side: THREE.DoubleSide })), leaf: () => keep('mleaf', () => phys({ vertexColors: true, roughness: .55, side: THREE.DoubleSide })),
  macaron: () => keep('mmac', () => phys({ vertexColors: true, roughness: .58 })), bar: () => keep('mchoc', () => phys({ vertexColors: true, roughness: .36, clearcoat: .3, clearcoatRoughness: .35 })), cookie: () => keep('mcook', () => phys({ vertexColors: true, roughness: .8 })),
  wing: () => keep('mwing', () => phys({ vertexColors: true, roughness: .6, side: THREE.DoubleSide })), ball: GOLD, pearl: () => keep('mpearl', () => phys({ color: '#fff8f0', roughness: .22, clearcoat: 1, sheen: .6, iridescence: .35 })),
};
MATS.truffle = MATS.bar; PROPS.ball = () => new THREE.SphereGeometry(.36, 32, 24); PROPS.pearl = PROPS.ball;

// collects instances per model, then makes one draw call for each
class Bag {
  constructor() { this.m = new Map() }
  add(kind, p, q, s, c = '#ffffff', geo, mat) { if (!this.m.has(kind)) this.m.set(kind, { list: [], geo, mat }); this.m.get(kind).list.push([p, q, s, c]) }
  flush(group) {
    const M = new THREE.Matrix4();
    for (const [k, { list, geo, mat }] of this.m) {
      const mesh = new THREE.InstancedMesh(geo || prop(k), mat || MATS[k](), list.length);
      list.forEach(([p, q, s, c], i) => { mesh.setMatrixAt(i, M.compose(p, q, typeof s === 'number' ? V(s, s, s) : s)); mesh.setColorAt(i, c.isColor ? c : col(c)) });
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.shared = !geo; group.add(mesh);
    }
  }
}

/* ---------- icing ---------- */
const EDGE = .1;
const outline = sq => sq ? t => .93 / Math.pow(Math.pow(Math.abs(Math.cos(t)), 9) + Math.pow(Math.abs(Math.sin(t)), 9), 1 / 9) : () => 1;
// point and outward direction on the side of a tier
function onSide(T, t, y, off = 0) { const f = a => V(Math.sin(a) * T.f(a) * T.R, y, Math.cos(a) * T.f(a) * T.R), p = f(t), d = f(t + .004).sub(f(t - .004)), n = V(d.z, 0, -d.x).normalize(); if (n.dot(p) < 0) n.negate(); return { p: p.addScaledVector(n, off), n } }
// even spacing along the outline, also for square tiers
function around(T, n, shift = 0) { const N = 360, L = [0]; let a = onSide(T, 0, 0).p; for (let i = 1; i <= N; i++) { const b = onSide(T, i / N * TAU, 0).p; L.push(L[i - 1] + a.distanceTo(b)); a = b } const out = []; for (let k = 0; k < n; k++) { const want = ((k + shift + n) % n) / n * L[N]; let i = 1; while (L[i] < want) i++; out.push((i - 1 + (want - L[i - 1]) / (L[i] - L[i - 1] || 1)) / N * TAU) } return out }

const srgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixA = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
// what the icing looks like at a point: colour, roughness, metal, height
function icing(finish, c, accent, h) {
  const base = srgb(c), white = [255, 253, 249], gold = [231, 178, 82], isLight = Cake.lum(c) > .6;
  const spat = (x, y, z) => fbm(x * 1.6, y * 7, z * 1.6, 3) * .6 + noise(x * 38, y * 38, z * 38) * .1;
  if (finish === 'ombre') return (x, y, z) => ({ c: mixA(base, white, .9 * step(.12, .98, clamp(y / h) + (fbm(x * 2, y * 3, z * 2) - .5) * .22)), r: .62, m: 0, h: spat(x, y, z) });
  if (finish === 'stripes') return (x, y, z, t, top) => { const s = top ? 0 : step(-.1, .1, Math.sin(t * 24)); return { c: mixA(base, isLight ? srgb(accent) : white, s * .92), r: .6, m: 0, h: s * .4 + spat(x, y, z) * .5 } };
  if (finish === 'marble') return (x, y, z) => { const w = fbm(x * .9 + 3, y * 1.1, z * .9, 4) * 5, a = Math.abs(Math.sin(x * 1.1 + y * 2.1 + z * .8 + w * 1.5)), b = Math.abs(Math.sin(x * 2 - y * 1.7 + z * 1.5 + w * 2.2 + 2)), v = Math.pow(1 - a, 7) * .75 + Math.pow(1 - b, 16) * .5 + .22 * step(.5, .8, fbm(x * 1.2, y * 1.4, z * 1.2 + 9)); const g = Math.pow(1 - b, 60); return { c: g > .55 ? gold : mixA(base, isLight ? [128, 124, 130] : [250, 248, 246], clamp(v)), r: g > .55 ? .3 : .34, m: g > .55 ? 1 : 0, h: .3 } };
  if (finish === 'gold') return (x, y, z) => { const n = fbm(x * 1.5 + 20, y * 1.5, z * 1.5, 2), d = fbm(x * 7, y * 7, z * 7 + 4, 3), k = step(.655, .675, n * .72 + d * .38); return { c: mixA(base, mixA(gold, [255, 220, 140], d), k), r: lerp(.6, .3, k), m: k, h: k * (.6 + d) + spat(x, y, z) * .4 } };
  if (finish === 'naked') return (x, y, z, t, top) => {
    const n = 3, q = clamp(y / h, 0, .999) * n, f = q - Math.floor(q), wob = (fbm(x * 3, y, z * 3) - .5) * .12, cream = step(.8, .86, f + wob) + step(.07, .02, f + wob), cr = fbm(x * 16, y * 16, z * 16, 3), hole = step(.6, .95, noise(x * 24, y * 24, z * 24));
    const sponge = mixA(mixA([214, 158, 92], [186, 122, 64], cr), [142, 88, 44], hole * .3), smear = top ? 1 : clamp(cream + step(.5, .66, fbm(x * 1.3 + 4, y * 4.4, z * 1.3, 4)) * .92 + .2);
    return { c: mixA(sponge, base, smear), r: lerp(.92, .62, smear), m: 0, h: smear * .9 + (1 - smear) * (cr * .6 - hole * .16) };
  };
  return (x, y, z) => ({ h: spat(x, y, z) });
}
const PLAIN = ['smooth', 'combed', 'rosettes', 'dots', 'sprinkles'];
function bake(T, finish, c, accent, top) {
  const plain = PLAIN.includes(finish), key = ['t', T.R, T.h, T.sq, plain ? 'plain' : finish + c + (finish === 'stripes' ? accent : ''), top].join();
  if (cache.has(key)) return cache.get(key);
  const W = top ? 320 : 1280, H = top ? 320 : Math.round(clamp(1280 * T.h / (T.R * TAU), 96, 320)), f = icing(plain ? 'smooth' : finish, c, accent, T.h);
  const mk = () => new Uint8ClampedArray(W * H * 4), C = plain ? null : mk(), O = plain ? null : mk(), B = mk();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let x, y, z, t = 0; if (top) { x = (i / (W - 1) * 2 - 1) * T.R; z = -(j / (H - 1) * 2 - 1) * T.R; y = T.h } else { t = i / W * TAU; const R = T.R * T.f(t); x = Math.sin(t) * R; z = Math.cos(t) * R; y = j / (H - 1) * T.h }
    const s = f(x, y, z, t, top), k = (j * W + i) * 4; B[k] = B[k + 1] = B[k + 2] = clamp(s.h) * 255; B[k + 3] = 255;
    if (C) { C[k] = s.c[0]; C[k + 1] = s.c[1]; C[k + 2] = s.c[2]; C[k + 3] = 255; O[k + 1] = s.r * 255; O[k + 2] = s.m * 255; O[k + 3] = 255 }
  }
  const tex = (d, srgbTex) => { if (!d) return null; const x = new THREE.DataTexture(new Uint8Array(d.buffer), W, H); if (srgbTex) x.colorSpace = THREE.SRGBColorSpace; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = 8; if (!top) x.wrapS = THREE.RepeatWrapping; x.needsUpdate = true; return x };
  const out = { map: tex(C, true), orm: tex(O), bump: tex(B) };
  // forget old textures while someone drags a colour around
  const old = [...cache.keys()].filter(k => k.startsWith('t,') && !k.includes('plain')); if (old.length > 14) { const o = cache.get(old[0]); for (const k in o) o[k]?.dispose(); cache.delete(old[0]) }
  cache.set(key, out); return out;
}
function icingMat(T, d, i, top) {
  const { color, finish } = d.tiers[i], b = bake(T, finish, color, d.flowerColor, top);
  return phys({ color: b.map ? '#ffffff' : color, map: b.map, roughness: b.orm ? 1 : .6, roughnessMap: b.orm, metalness: b.orm ? 1 : 0, metalnessMap: b.orm, bumpMap: b.bump, bumpScale: finish === 'naked' ? 2.2 : finish === 'gold' ? 1.6 : 1, vertexColors: true, sheen: b.orm ? 0 : .25, sheenRoughness: .5, clearcoat: finish === 'marble' ? .35 : 0, clearcoatRoughness: .3 });
}
function tierBody(T, d, i, upper) {
  const { finish } = d.tiers[i], comb = finish === 'combed', E = EDGE, side = T.h - E, nv = comb ? 170 : 44, g = new THREE.Group(), n = Math.round(side / .1);
  const ridge = y => comb ? .024 * (Math.pow(Math.abs(Math.sin(y / side * n * Math.PI)), .6) - .6) * step(0, .05, side - y) : 0;
  const wall = new THREE.Mesh(surface(T.sq ? 256 : 192, nv, (u, v) => {
    const t = u * TAU; let y, r, uvy; const cv = 1 - 10 / nv;
    if (v <= cv) { y = v / cv * side; r = T.R + ridge(y) + .012 * (fbm(Math.sin(t) * 2, y * 1.4, Math.cos(t) * 2 + i) - .5); uvy = y / T.h } else { const a = (v - cv) / (1 - cv) * Math.PI / 2; y = side + Math.sin(a) * E; r = T.R - E + Math.cos(a) * E; uvy = y / T.h }
    r *= T.f(t); return [Math.sin(t) * r, y, Math.cos(t) * r, .62 + .38 * step(0, .3, y), u, uvy];
  }, true), icingMat(T, d, i, false));
  const cap = new THREE.Mesh(surface(T.sq ? 256 : 128, 20, (u, v) => { const t = u * TAU, r = (T.R - E) * (1 - v), R = r * T.f(t), x = Math.sin(t) * R, z = Math.cos(t) * R; return [x, T.h, z, upper ? .5 + .5 * step(upper.R * .98, upper.R + .34, r) : 1, x / T.R / 2 + .5, .5 - z / T.R / 2] }, true), icingMat(T, d, i, true));
  for (const m of [wall, cap]) { m.castShadow = m.receiveShadow = true; m.userData.tier = i; g.add(m) }
  return g;
}
function drip(T, d, i, upper) {
  const r = rng(31 + i * 17), circ = TAU * T.R, n = Math.max(7, Math.round(circ / .36)), room = Math.min(T.h, 1.75), F = [];
  for (let k = 0; k < n; k++) F.push({ a: (k + .5 + (r() - .5) * .45) / n * TAU, w: .062 + r() * .045, L: room * (.17 + Math.pow(r(), 1.35) * .4) });
  const band = .07, max = room * .62 + .12, soft = .07, smin = (a, b) => { const h = clamp(.5 + .5 * (b - a) / soft); return lerp(b, a, h) - soft * h * (1 - h) };
  const thick = (t, s) => { // rounded film: thick in the middle of each run, fuller at its tip
    let D = s - band - .03 * Math.sin(t * 9 + i), tip = 0;
    for (const f of F) { const x = Math.atan2(Math.sin(t - f.a), Math.cos(t - f.a)) * T.R; if (Math.abs(x) > .4) continue; const e = Math.hypot(x, Math.max(0, s - f.L)) - f.w * (1 + .22 * step(f.L - .22, f.L, s)); D = smin(D, e); if (Math.abs(x) < f.w * 1.6) tip = Math.max(tip, step(f.L - .25, f.L, s)) }
    return D > 0 ? -.03 - Math.min(.05, D * .4) : (.052 + .028 * tip) * Math.sqrt(1 - Math.pow(1 - clamp(-D / .075), 2)) - .004;
  };
  const E = EDGE + .035, mat = d.dripColor === '#d9a93f' ? GOLD() : phys({ color: d.dripColor, roughness: .34, clearcoat: .45, clearcoatRoughness: .12, vertexColors: true });
  const nu = T.sq ? 720 : 640, a1 = 14, a2 = 10, a3 = 84, N = a1 + a2 + a3;
  const m = new THREE.Mesh(surface(nu, N, (u, v) => {
    const t = u * TAU, j = Math.round((1 - v) * N); let y, q, ao = 1;
    if (j <= a1) { q = (T.R - EDGE) * j / a1; y = T.h + .042 + .01 * (fbm(Math.sin(t) * q * 2, 3, Math.cos(t) * q * 2) - .5); if (upper) ao = .42 + .58 * step(upper.R * .98, upper.R + .3, q) }
    else if (j <= a1 + a2) { const a = (j - a1) / a2 * Math.PI / 2; q = T.R - EDGE + Math.sin(a) * E; y = T.h + .042 - (1 - Math.cos(a)) * E; if (j === a1 + a2) q = T.R + thick(t, 0) }
    else { const s = (j - a1 - a2) / a3 * max; q = T.R + thick(t, s); y = T.h + .042 - E - s }
    q *= T.f(t); return [Math.sin(t) * q, y, Math.cos(t) * q, ao];
  }, true), mat);
  m.castShadow = m.receiveShadow = true; m.userData.tier = i; return m;
}

/* ---------- lettering ---------- */
const FACE = { script: '400 200px Satisfy', serif: '600 170px "Playfair Display"', bold: '800 170px Nunito' };
function letters(text, font, plaque) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = font + ', cursive'; const w = Math.ceil(x.measureText(text).width) + 120; c.width = Math.min(4096, w); c.height = 320;
  const draw = (blur, fill) => { x.setTransform(1, 0, 0, 1, 0, 0); x.filter = blur ? `blur(${blur}px)` : 'none'; x.font = font + ', cursive'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = x.strokeStyle = fill; x.lineJoin = 'round'; x.lineWidth = plaque === undefined ? 7 : 5; x.setTransform(c.width / w, 0, 0, 1, 0, 0); x.strokeText(text, w / 2, 168); x.fillText(text, w / 2, 168) };
  const snap = () => { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const t = new THREE.CanvasTexture(k); t.anisotropy = 8; return t };
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); draw(0, '#fff'); const alpha = snap();
  x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); draw(5, '#fff'); const bump = snap();
  return { alpha, bump, ratio: w / 320 };
}
function message(T, d, cascade) {
  const L = letters(d.msg.trim(), FACE[d.font], false), ros = d.tiers[0].finish === 'rosettes', maxW = T.R * (cascade ? 1.25 : 1.6), hgt = Math.min(T.h * .46, maxW / L.ratio, .72), w = hgt * L.ratio, mid = cascade ? -.3 : 0, y0 = Math.max(.16, T.h * .1), g = new THREE.Group();
  const patch = (W, H, yc, off, ell) => surface(64, 12, (u, v) => { let a = (u - .5) * W, b = (v - .5) * H; if (ell) { const s = (u - .5) * 2; b *= Math.pow(1 - Math.pow(Math.abs(s), 3.2), .5) } let t = mid + a / T.R; if (T.sq) t = Math.atan2(a + mid * T.R, T.R * .93); const q = onSide(T, t, yc + b, off); return [q.p.x, q.p.y, q.p.z, undefined, u, v] });
  const off = ros ? .2 : .016;
  if (ros) { const pl = new THREE.Mesh(patch(w + .5, hgt + .1, y0 + hgt / 2, .17, true), phys({ color: '#fffaf2', roughness: .5, side: THREE.DoubleSide })); pl.castShadow = pl.receiveShadow = true; g.add(pl) }
  for (let k = 0; k < 4; k++) g.add(new THREE.Mesh(patch(w, hgt, y0 + hgt / 2, off + k * .007), phys({ color: d.msgColor, metalness: d.msgColor === '#d9a93f' ? 1 : 0, alphaMap: L.alpha, alphaTest: .42 + k * .13, bumpMap: k === 3 ? L.bump : null, bumpScale: 5, roughness: .36, clearcoat: .4 })));
  g.traverse(o => { o.userData.tier = 0 }); return g;
}
function topper(text, y, size, maxW, z, number) {
  const L = letters(text, number ? '600 230px "Playfair Display"' : FACE.script), H = Math.min(size, maxW / L.ratio), W = H * L.ratio, g = new THREE.Group(), geo = new THREE.PlaneGeometry(W, H), mat = phys({ color: '#edbb58', metalness: 1, roughness: .3, emissive: '#8a5a12', emissiveIntensity: .75, alphaMap: L.alpha, alphaTest: .5, side: THREE.DoubleSide }), edge = phys({ color: '#8d5f16', metalness: 1, roughness: .4, alphaMap: L.alpha, alphaTest: .5, side: THREE.DoubleSide });
  const n = number ? 12 : 8; for (let k = 0; k < n; k++) { const m = new THREE.Mesh(geo, k === 0 || k === n - 1 ? mat : edge); m.position.set(0, y + H / 2, z + (k - n / 2) * .0075); m.castShadow = k === n - 1; m.customDepthMaterial = keepDepth(L.alpha); g.add(m) }
  return { g, W, H };
}
const keepDepth = a => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: a, alphaTest: .5 });

/* ---------- arrangement ---------- */
function decorate(kind, i, bag, p, n, s, F, r) {
  s *= { chocolate: 1.3, macarons: 1.18, roses: 1.42, balls: 1.3 }[kind] || 1;
  const spin = new THREE.Quaternion().setFromAxisAngle(UP, r() * TAU), stand = facing(UP, n).multiply(spin), lift = k => p.clone().addScaledVector(n, k * s);
  const lying = () => facing(UP, V(r() - .5, .35 + r() * .5, r() - .5).add(n.clone().multiplyScalar(.6))).multiply(spin), L = c => Cake.mix(c, '#ffffff', .5);
  if (kind === 'roses') return bag.add('rose', lift(-.28), stand, s * 1.02, [F, L(F), '#fff6ec', F, Cake.mix(F, '#fff1e2', .72)][i % 5]);
  if (kind === 'berries') { const k = ['strawberry', 'raspberry', 'strawberry', 'raspberry', 'blueberry'][i % 5]; return bag.add(k, lift(k === 'strawberry' ? .3 : k === 'blueberry' ? .16 : .26), k === 'strawberry' ? facing(UP, V(n.x + (r() - .5) * .9, n.y * (i % 3 ? -.75 : .8), n.z + (r() - .5) * .9)).multiply(spin) : lying(), s * (k === 'strawberry' ? .92 : k === 'blueberry' ? .98 : 1)) }
  if (kind === 'macarons') return bag.add('macaron', lift(.36), facing(UP, n.clone().add(V((r() - .5) * 1.5, (r() - .5) * .8, (r() - .3) * 1.4))), s * 1.02, [F, L(F), '#cfdcc3', '#fbe6a8', '#fff3e2'][i % 5]);
  if (kind === 'chocolate') { const k = ['bar', 'truffle', 'cookie'][i % 3]; return bag.add(k, lift(k === 'bar' ? .42 : .3), k === 'bar' ? facing(OUT, n.clone().add(V((r() - .5) * .9, .4, (r() - .5) * .5))).multiply(new THREE.Quaternion().setFromAxisAngle(UP, .3)) : k === 'cookie' ? facing(UP, n.clone().add(V((r() - .5) * 1.7, 0, .9))) : stand, s * 1.02, k === 'cookie' ? '#ffffff' : ['#4a2415', '#6d3a22', '#3a1a0f'][i % 3 + (r() < .3 ? 0 : 0)]) }
  if (kind === 'balls') { const q = [1, .55, .8, .38, .66][i % 5]; return bag.add(i % 3 === 2 ? 'pearl' : 'ball', lift(.3 * q), stand, s * q * 1.15) }
  for (let k = 0; k < 4; k++) { const a = r() * TAU, t = V(Math.sin(a), 0, Math.cos(a)).addScaledVector(n, .5 + r() * .5); bag.add('leaf', lift(-.05), facing(OUT, t).multiply(new THREE.Quaternion().setFromAxisAngle(OUT, (r() - .5) * .9)), s * (1.15 + r() * .5), ['#8fa98a', '#a7bba0', '#6f8f6c'][k % 3]) }
}
const leafOut = (bag, p, dir, s, c = '#4f7a40') => bag.add('leaf', p, facing(OUT, dir), s, c);

/* ---------- the whole cake ---------- */
function build(d) {
  const G = new THREE.Group(), bag = new Bag(), sq = d.shape === 'square', f = outline(sq), F = d.flowerColor, kinds = d.tops.filter(k => k !== 'candles' && k !== 'butterflies'), tiers = Cake.SIZES[d.size].tiers.map(([w, h]) => ({ R: w / 200, h: h / 100, sq, f }));
  let y = 0; tiers.forEach((T, i) => { T.y = y; y += T.h });
  const top = tiers.at(-1), R0 = tiers[0].R, put = d.drip ? .04 : 0;
  tiers.forEach((T, i) => {
    const g = new THREE.Group(), up = tiers[i + 1], b = new Bag(), fin = d.tiers[i].finish, c = d.tiers[i].color, r = rng(41 + i * 7); g.position.y = T.y;
    g.add(tierBody(T, d, i, up)); if (d.drip) g.add(drip(T, d, i, up));
    const cream = () => phys({ vertexColors: true, roughness: .56, sheen: .25 });
    if (fin === 'rosettes') { const s = .205, rows = Math.max(2, Math.round((T.h - .06) / (s * 1.72))), n = Math.round(TAU * T.R * (sq ? 1.12 : 1) / (s * 1.86)); for (let j = 0; j < rows; j++) around(T, n, (j % 2) / 2).forEach(t => { const q = onSide(T, t, .19 + j * (T.h - .43) / (rows - 1), -.035); b.add('rosette', q.p, facing(OUT, q.n).multiply(new THREE.Quaternion().setFromAxisAngle(OUT, r() * TAU)), s * (1.04 + r() * .08), c, prop('rosette'), keep('mros', cream)) }) }
    if (fin === 'dots') { const rows = Math.round(T.h / .3), n = Math.round(TAU * T.R * (sq ? 1.12 : 1) / .34); for (let j = 0; j < rows; j++) around(T, n, (j % 2) / 2).forEach(t => { const q = onSide(T, t, (j + .7) * T.h / (rows + .4), .012); b.add('pearl', q.p, facing(OUT, q.n), .125) }) }
    if (fin === 'sprinkles') { const geo = keep('psprk', () => new THREE.CapsuleGeometry(.017, .075, 4, 8)), m = keep('msprk', () => phys({ roughness: .35, clearcoat: .4 })), n = Math.round(T.R * T.h * 190), cs = ['#e2566f', '#f4b63f', '#38a596', '#4f7fd1', '#a666c9', '#ffffff']; for (let k = 0; k < n; k++) { const t = r() * TAU, yy = T.h * .97 * Math.pow(r(), i || r() < .45 ? 1 : 1.5) + .02, q = onSide(T, t, yy, .008), rot = facing(OUT, q.n).multiply(new THREE.Quaternion().setFromAxisAngle(OUT, r() * TAU)); b.add('sprk', q.p, rot, 1, cs[k % 6], geo, m) } }
    if (d.border !== 'none') { const s = d.border === 'pearls' ? .1 : .17, n = Math.round(TAU * T.R * (sq ? 1.13 : 1.03) / (s * (d.border === 'pearls' ? 1.86 : 1.02))); around(T, n).forEach(t => { const q = onSide(T, t, d.border === 'pearls' ? s * .85 : -.012, d.border === 'pearls' ? s * .5 : .05); d.border === 'pearls' ? b.add('bord', q.p, facing(OUT, q.n), s, d.borderColor === '#d9a93f' ? '#ffffff' : d.borderColor, keep('pbord', () => new THREE.SphereGeometry(1, 24, 18)), d.borderColor === '#d9a93f' ? GOLD() : keep('mbord', () => phys({ roughness: .5, sheen: .3 }))) : b.add('shl', q.p, facing(OUT, q.n).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .32)), s * 1.35, d.borderColor, prop('shell'), keep('mros', cream)) }) }
    b.flush(g); g.traverse(o => { if (o.isMesh) o.userData.tier = i }); G.add(g);
  });

  // flowers and treats
  const r = rng(77), Ry = y + put; let high = y; const tall = !!(d.topper.trim() || d.number), wantCandles = d.tops.includes('candles');
  if (kinds.length) {
    const S = clamp(top.R * .3, .19, .4), rings = [[.68, 0, 13], [.44, .17, 9], [.2, .3, 4], [0, .36, 1]]; let k = 0;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, TAU, 0, Math.PI / 2), phys({ color: d.drip ? d.dripColor : d.tiers.at(-1).color, roughness: .5 })); dome.scale.set(top.R * .62, S * .95, top.R * .62); dome.position.y = Ry - .01; dome.receiveShadow = true; G.add(dome);
    for (const [q, lift, n] of rings) for (let i = 0; i < n; i++, k++) { const a = (i + (q === .44 ? .5 : 0)) / n * TAU + (r() - .5) * .18, dir = V(Math.sin(a), 0, Math.cos(a)), p = dir.clone().multiplyScalar(top.R * q * (.97 + r() * .06)).setY(Ry + lift * S * 3.4 + .01); decorate(kinds[k % kinds.length], kinds.length > 1 ? Math.floor(k / kinds.length) + i % 2 : k, bag, p, dir.multiplyScalar(q * 1.15).add(UP).normalize(), S * (.94 + r() * .16), F, r) }
    if (kinds.includes('berries')) for (let i = 0; i < 20; i++) { const a = r() * TAU, q = .5 + r() * .28; bag.add('blueberry', V(Math.sin(a) * top.R * q, Ry + S * (q > .66 ? .22 : .75), Math.cos(a) * top.R * q), facing(UP, V(r() - .5, .8, r() - .2)), S * (.68 + r() * .2)) }
    if (kinds.includes('roses') || kinds.includes('berries')) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * .4, dir = V(Math.sin(a), .22 + r() * .25, Math.cos(a)); leafOut(bag, V(Math.sin(a) * top.R * .55, Ry + .05, Math.cos(a) * top.R * .55), dir, S * (1.25 + r() * .4), ['#4f7a40', '#5f8a4c', '#3f6836'][i % 3]) }
    high = Ry + S * 2.15;
    if (d.spread === 'tiers') tiers.slice(0, -1).forEach((T, i) => { for (const t0 of i % 2 ? [.62, .62 + Math.PI] : [-.68, Math.PI - .68]) { const U = tiers[i + 1], gap = (T.R - U.R), s = clamp(gap * .52, .17, .3), yy = T.y + T.h + put;
      [[0, 0, 1.1], [-1, .02, .95], [1, .02, .95], [-.5, 1, .8], [.5, 1, .85], [-1.9, 0, .72], [1.9, 0, .72]].forEach(([a, h, q], k) => { const t = t0 + a * s * .92 / U.R, o = onSide(U, t, yy + h * s * .8 + .01, h ? s * .22 : s * .62); decorate(kinds[k % kinds.length], k + i, bag, o.p, o.n.clone().add(UP.clone().multiplyScalar(h ? .8 : .6)).normalize(), s * q, F, r) });
      for (const a of [-2.3, 2.3, .3]) { const o = onSide(U, t0 + a * s * .8 / U.R, yy + .04, s * .5), side = V(o.n.z, 0, -o.n.x).multiplyScalar(Math.sign(a)); leafOut(bag, o.p, side.addScaledVector(o.n, .7).add(V(0, .15, 0)), s * 1.5) } } });
    if (d.spread === 'cascade') { let k = 0; const total = y; for (let i = tiers.length - 1; i >= 0; i--) { const T = tiers[i], U = tiers[i + 1], at = yy => .5 + .5 * Math.sin((1 - yy / total) * 2.6);
      if (U) for (let j = -1; j <= 1; j++) { const t = at(T.y + T.h) + j * .24 / U.R, o = onSide(U, t, T.y + T.h + put + .03, .16); decorate(kinds[k % kinds.length], k++, bag, o.p, o.n.clone().add(UP).normalize(), .3, F, r) }
      for (let yy = T.h - .06; yy > .16; yy -= .27) for (const j of k % 2 ? [-.5, .55] : [0, -1.05]) { const o = onSide(T, at(T.y + yy) + (j * .33 + (r() - .5) * .06) / T.R, T.y + yy + (r() - .5) * .06, .015); decorate(kinds[k % kinds.length], k++, bag, o.p, o.n.clone().add(V(0, .22, 0)).normalize(), .25 + r() * .07, F, r); if (k % 3 === 0) { const s = V(o.n.z, .2, -o.n.x).multiplyScalar(j < 0 ? -1 : 1); leafOut(bag, o.p, s.addScaledVector(o.n, .3), .36) } } } }
  }
  if (d.tops.includes('butterflies')) {
    const fly = (p, n, s, c, a) => { const q = facing(OUT, n).multiply(new THREE.Quaternion().setFromAxisAngle(OUT, a)); for (const m of [1, -1]) bag.add('wing', p, q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, -m * .62)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, m < 0 ? Math.PI : 0)), s, c); bag.add('fbody', p.clone().addScaledVector(n, .012), q, V(s * .05, s * .34, s * .05), '#5a3a2c', keep('pbord', () => new THREE.SphereGeometry(1, 24, 18)), keep('mbody', () => phys({ roughness: .5 }))) }, cs = [F, Cake.mix(F, '#ffffff', .5), '#f1cf86', '#ffffff'];
    let k = 0; tiers.forEach((T, i) => { for (const [t, h] of [[-.62, .72], [.5, .56], [.98, .84], [-1.25, .4], [2.4, .6], [3.6, .7]]) { const o = onSide(T, t + i * .3, T.y + T.h * h, .05); fly(o.p, o.n.add(V(0, .25, 0)).normalize(), .2 + (k % 3) * .045, cs[k++ % 4], (r() - .5) * 1.1) } });
    if (!kinds.length) for (let i = 0; i < 5; i++) { const a = i * 1.3 - .7; fly(V(Math.sin(a) * top.R * .62, Ry + .16, Math.cos(a) * top.R * .62), V(Math.sin(a) * .35, .5, .85).normalize(), .3, cs[i % 4], a) }
  }
  if (wantCandles) {
    const n = top.R > 1 ? 7 : 5, base = Ry + (kinds.length ? .12 : 0), H = kinds.length ? 1.25 : .95, cs = [Cake.mix(F, '#ffffff', .35), '#ffffff', '#a9c3a4', '#f5c99b'];
    for (let i = 0; i < n; i++) {
      const a = kinds.length ? Math.PI + (i - (n - 1) / 2) * .42 : i / n * TAU + .2, q = top.R * (kinds.length ? .52 : .58), x = Math.sin(a) * q, z = Math.cos(a) * q, c = cs[i % 4];
      const stick = new THREE.Mesh(surface(20, 60, (u, v) => { const t = u * TAU, R = .042 + .007 * Math.sin(t * 2 + v * 40); return [Math.sin(t) * R, v * H, Math.cos(t) * R, .86 + .16 * Math.sin(t * 2 + v * 40)] }, true), phys({ color: c, vertexColors: true, roughness: .42, clearcoat: .3 })); stick.position.set(x, base, z); stick.castShadow = true; G.add(stick);
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .09, 6), phys({ color: '#33231d' })); wick.position.set(x, base + H + .04, z); G.add(wick);
      const fl = new THREE.Mesh(keep('pflame', () => paint(lathe([[0, 0], [.03, .02], [.052, .07], [.05, .12], [.03, .19], [.011, .26], [0, .3]], 20), p => col('#ff9a2a').lerp(col('#fff3b8'), step(.02, .13, p.y) * (1 - step(.17, .3, p.y) * .6)))), keep('mflame', () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .95, toneMapped: false }))); fl.position.set(x, base + H + .05, z); fl.userData.shared = true; G.add(fl);
      const glow = new THREE.Sprite(keep('mglow', () => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,130,.55)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false }) })); glow.position.set(x, base + H + .19, z); glow.scale.setScalar(.62); glow.userData.shared = true; G.add(glow);
    }
    high = Math.max(high, base + H + .36);
  }
  const lineY = kinds.length ? Ry + clamp(top.R * .3, .19, .4) * 2.25 : Ry + .32; let yy = lineY;
  const rod = (x, a, b, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, b - a, 10), GOLD()); m.position.set(x, (a + b) / 2, z); m.castShadow = true; m.userData.sharedMat = true; G.add(m) };
  if (d.topper.trim()) { const t = topper(d.topper.trim(), yy, 1.05, 3.5, 0); G.add(t.g); rod(-t.W * .22, y, yy + t.H * .45, 0); rod(t.W * .22, y, yy + t.H * .45, 0); yy += t.H * .82; high = Math.max(high, yy) }
  if (d.number) { const t = topper(d.number, yy - (d.topper.trim() ? .05 : .15), 1.35, 2, 0, true); G.add(t.g); if (!d.topper.trim()) rod(0, y, yy + .15, -.02); high = Math.max(high, yy + t.H * .85) }
  if (d.msg.trim()) G.add(message(tiers[0], d, kinds.length && d.spread === 'cascade'));
  bag.flush(G); G.add(stand(d.stand, R0 * (sq ? 1.24 : 1) + .38));
  return { G, top: high + .06, R: R0 * (sq ? 1.24 : 1) + .42 };
}
function stand(kind, R) {
  const g = new THREE.Group(), add = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = x.receiveShadow = true; g.add(x) };
  if (kind === 'wood') {
    const tex = keep('wood', () => { const n = 512, D = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n * 6 - 3.4, z = j / n * 6 - 2.6, q = Math.hypot(x, z * .8) * 7 + fbm(x * 1.5, 1, z * 1.5) * 4, ring = Math.pow(Math.abs(Math.sin(q)), .7), c = mixA([126, 80, 46], [196, 142, 92], ring * .75 + fbm(x * 9, 2, z * 2) * .3), k = (j * n + i) * 4; D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = 255 } const t = new THREE.DataTexture(D, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t });
    add(surface(96, 24, (u, v) => { const t = u * TAU, k = 1 + .014 * (fbm(Math.sin(t) * 3, 0, Math.cos(t) * 3) - .5); let r, y; if (v < .7) { r = (1 - v / .7); r = 1 - r; y = -.002; r = r * R } else { const a = (v - .7) / .3; r = R + .03 * Math.sin(a * Math.PI); y = -.002 - a * .3 } r *= k; const x = Math.sin(t) * r, z = Math.cos(t) * r; return [x, y, z, v < .7 ? 1 : .62, x / R / 2 + .5, z / R / 2 + .5 + (v > .7 ? (v - .7) * .4 : 0)] }, true), phys({ map: tex, vertexColors: true, roughness: .62, side: THREE.DoubleSide }));
    add(lathe([[0, -.95], [R * .5, -.95], [R * .52, -.9], [R * .34, -.8], [.2, -.55], [.18, -.4], [R * .3, -.3]], 64), phys({ color: '#8d5c36', roughness: .6, side: THREE.DoubleSide }));
  } else {
    const m = kind === 'gold' ? phys({ color: '#ebbd62', metalness: 1, roughness: .34, side: THREE.DoubleSide }) : phys({ color: '#fffdfa', roughness: .22, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide });
    add(lathe([[0, 0], [R - .12, 0], [R - .05, .022], [R, .03], [R + .03, .012], [R + .03, -.16], [R + .012, -.2], [R - .03, -.2], [R - .05, -.1], [R * .6, -.12], [.34, -.17], [.17, -.3], [.14, -.5], [.18, -.68], [.42, -.82], [R * .42, -.9], [R * .47, -.94], [R * .47, -.97], [0, -.97]].map(([a, b]) => [Math.max(0, a), b - .004]).reverse(), 128), m);
  }
  // soft shadow where the cake meets the plate
  const cv = keep('contact', () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(50,24,16,.75)'); gr.addColorStop(.55, 'rgba(50,24,16,.4)'); gr.addColorStop(1, 'rgba(50,24,16,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) });
  const disc = (s, y, o) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: cv, transparent: true, opacity: o, depthWrite: false })); p.rotation.x = -Math.PI / 2; p.position.y = y; g.add(p) };
  disc(R * 2.5, -.972, .55); disc(R * 1.5, -.97, .55); return g;
}

/* ---------- studio ---------- */
let fontsReady; const fonts = () => fontsReady ||= Promise.all(Object.values(FACE).map(f => document.fonts.load(f, 'Ab1').catch(() => 0)));
function dispose(root) { root.traverse(o => { if (o.isInstancedMesh) { o.dispose(); return } if (!o.isMesh || o.userData.shared) return; o.geometry.dispose(); const m = o.material; if (m === cache.get('gold') || o.userData.sharedMat) return; m.alphaMap?.dispose(); if (m.alphaMap) m.bumpMap?.dispose(); m.dispose() }) }
// photo studio: cream room, one big window light, a strip light and a warm table
function softbox() {
  const s = new THREE.Scene(), put = (w, h, c, k, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m) };
  s.add(new THREE.Mesh(paint(new THREE.SphereGeometry(20, 32, 24), p => col('#b98d70').lerp(col('#fff4ea'), step(-9, 9, p.y)).multiplyScalar(.72)), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  put(9, 9, '#fff6ea', 5.5, [-9, 8, 7]); put(3, 12, '#ffffff', 3.5, [11, 4, 3]); put(12, 4, '#fff0e2', 2.5, [0, 12, -6]); put(2.5, 9, '#6b4a3a', .5, [4, 2, 13]); put(2.5, 9, '#6b4a3a', .5, [-13, 1, -3]); return s;
}
class Studio {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !canvas, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setClearColor(0, 0);
    const s = this.s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(softbox(), .02).texture; s.environmentIntensity = .8; pm.dispose();
    const key = this.key = new THREE.DirectionalLight('#fff6ec', 2.75); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.normalBias = .035; key.shadow.bias = -.0012; const c = key.shadow.camera; c.left = -4; c.right = 4; c.top = 5.5; c.bottom = -3; c.near = 1; c.far = 24; s.add(key, key.target);
    const rim = new THREE.DirectionalLight('#ffe2d6', .9); rim.position.set(5, 5, -6); s.add(rim); const fill = new THREE.DirectionalLight('#e9efff', .35); fill.position.set(6, 2, 6); s.add(fill);
    this.pivot = new THREE.Group(); s.add(this.pivot); this.cam = new THREE.PerspectiveCamera(21, 1, .1, 80); this.yaw = 0; this.pitch = .2; this.box = { top: 3, R: 2.2 };
  }
  set(d) { const b = build(d); if (this.cur) { this.pivot.remove(this.cur); dispose(this.cur) } this.cur = b.G; this.pivot.add(b.G); this.box = b }
  size(w, h, dpr = 1) { this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }
  render(margin = 1.06) {
    const { top, R } = this.box, bot = -1.12, mid = (top + bot) / 2, half = Math.tan(this.cam.fov * Math.PI / 360), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), H = ((top - bot) * cp / 2 + R * sp * .75) * margin, W = R * margin, D = Math.max(H / half, W / half / this.cam.aspect) + R * .6;
    this.cam.position.set(0, mid + D * sp, D * cp); this.cam.lookAt(0, mid, 0); this.pivot.rotation.y = this.yaw;
    this.key.position.set(-4.5, 8.5 + top * .5, 6.5); this.key.target.position.set(0, top * .3, 0); this.r.render(this.s, this.cam);
  }
  free() { if (this.cur) dispose(this.cur); this.s.environment?.dispose(); this.r.dispose(); this.r.forceContextLoss() }
}

// An interactive cake: drag to turn, tap a tier to select it.
async function viewer(canvas, { onTier } = {}) {
  const st = new Studio(canvas); await fonts(); let want = null, dirty = true, raf = 0, vel = 0, down = null, dead = false;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h) { st.size(w, h, Math.min(devicePixelRatio || 1, 2)); ask() } };
  const tick = () => { raf = 0; if (dead) return; if (want) { st.set(want); want = null } if (!down && Math.abs(vel) > .0004) { st.yaw += vel; vel *= .93; dirty = true } if (dirty) { dirty = false; st.render() } if (!down && Math.abs(vel) > .0004) ask() };
  const ask = () => { dirty = true; if (!raf) raf = requestAnimationFrame(tick) };
  canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
  canvas.onpointerdown = e => { down = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; vel = 0; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing' };
  canvas.onpointermove = e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down.x = e.clientX; down.y = e.clientY; st.yaw += dx * .009; vel = calm ? 0 : dx * .006; if (e.pointerType === 'mouse') st.pitch = clamp(st.pitch + dy * .005, .03, .95); ask() };
  const ray = new THREE.Raycaster(), end = e => {
    if (!down) return; const tap = Math.hypot(e.clientX - down.sx, e.clientY - down.sy) < 6; down = null; canvas.style.cursor = 'grab'; ask();
    if (tap && e.type === 'pointerup' && onTier && st.cur) { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), st.cam); const hit = ray.intersectObject(st.cur, true).find(h => h.object.userData.tier !== undefined); if (hit) onTier(hit.object.userData.tier) }
  };
  canvas.onpointerup = canvas.onpointercancel = end;
  canvas.onkeydown = e => { const k = { ArrowLeft: -.25, ArrowRight: .25 }[e.key]; if (k) { e.preventDefault(); st.yaw += k; ask() } };
  const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  return { set(d) { want = d; ask() }, turn(a) { st.yaw += a; ask() }, front() { st.yaw = 0; st.pitch = .2; vel = 0; ask() }, free() { dead = true; ro.disconnect(); cancelAnimationFrame(raf); st.free() } };
}
// A still picture of a cake, as a data URL. One hidden studio is shared by all of them.
let still, queue = Promise.resolve(); const shots = new Map();
function picture(d, w = 240, h = 260, type = 'image/webp') {
  const k = JSON.stringify(d) + w + h; if (shots.has(k)) return Promise.resolve(shots.get(k));
  return queue = queue.catch(() => 0).then(async () => { await fonts(); still ||= new Studio(); still.size(w, h); still.set(d); still.render(1.03); const u = still.r.domElement.toDataURL(type, .9); if (shots.size > 40) shots.clear(); shots.set(k, u); return u });
}
async function propPicture(kind, w, tilt, c) { still ||= new Studio(); const g = new THREE.Group(), b = new Bag(); b.add(kind, V(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt)), 1, c || '#ffffff'); b.flush(g); const st = still; if (st.cur) st.pivot.remove(st.cur); st.cur = null; st.pivot.add(g); st.size(w, w); g.position.y = 1; st.pivot.rotation.y = 0; st.cam.position.set(0, 1.4, 4.2); st.cam.lookAt(0, 1, 0); st.r.render(st.s, st.cam); const u = st.r.domElement.toDataURL('image/webp', .92); st.pivot.remove(g) ; return u }
// swaps every flat drawing marked data-cake3d for a 3D picture; without WebGL the drawing stays
async function upgrade(root) {
  for (const el of root.querySelectorAll('[data-cake3d]')) {
    const d = Cake.clean(JSON.parse(el.dataset.cake3d)); el.removeAttribute('data-cake3d');
    try { const u = await picture(d, 520, 560); const i = new Image(); i.alt = el.dataset.alt || ''; i.src = u; await i.decode(); el.replaceChildren(i) } catch { return }
  }
}
globalThis.Cake3D = { upgrade, viewer, picture, propPicture };
