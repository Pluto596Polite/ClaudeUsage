// 3D right hand: geometry, zone names, painting, picking.
// Coordinates: x+ = thumb side, y+ = fingertips, z+ = palm side.
window.Hand = (() => {
  const S = 20, C = [0, 0.03, -0.02]; // scale, and centre in turned metres
  const turn = (x, y, z) => [-z, -y, -x];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = a => Math.hypot(...a);
  const unit = a => { const l = len(a) || 1; return a.map(v => v / l); };

  // ---- read the GLB (one mesh, known layout) ----
  const bin = Uint8Array.from(atob(window.HAND_GLB), c => c.charCodeAt(0)).buffer;
  const dv = new DataView(bin), jl = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 20, jl)));
  const off = 28 + jl;
  const read = (i, T, n) => {
    const a = gltf.accessors[i], b = gltf.bufferViews[a.bufferView];
    return new T(bin.slice(off + b.byteOffset, off + b.byteOffset + a.count * n * T.BYTES_PER_ELEMENT));
  };
  const prim = gltf.meshes[0].primitives[0];
  const rp = read(prim.attributes.POSITION, Float32Array, 3), rn = read(prim.attributes.NORMAL, Float32Array, 3);
  let idx = Array.from(read(prim.indices, Uint16Array, 1));
  const P = [], N = [];
  for (let i = 0; i < rp.length; i += 3) {
    P.push(turn(rp[i], rp[i + 1], rp[i + 2]).map((v, k) => (v - C[k]) * S));
    N.push(unit(turn(rn[i], rn[i + 1], rn[i + 2])));
  }
  const ibm = read(gltf.skins[0].inverseBindMatrices, Float32Array, 16), J = {};
  gltf.skins[0].joints.forEach((n, k) => {
    const m = ibm.subarray(k * 16, k * 16 + 16);
    const p = [0, 1, 2].map(c => -(m[c * 4] * m[12] + m[c * 4 + 1] * m[13] + m[c * 4 + 2] * m[14]));
    J[gltf.nodes[n].name] = turn(...p).map((v, i) => (v - C[i]) * S);
  });

  // ---- smooth subdivision, so pain can be painted finely ----
  const split = () => {
    const seen = new Map(), out = [];
    const mid = (a, b) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      if (seen.has(k)) return seen.get(k);
      const m = P[a].map((v, i) => (v + P[b][i]) / 2);
      const da = dot(sub(m, P[a]), N[a]), db = dot(sub(m, P[b]), N[b]);
      P.push(m.map((v, i) => v - 0.35 * (da * N[a][i] + db * N[b][i])));
      N.push(unit(N[a].map((v, i) => v + N[b][i])));
      seen.set(k, P.length - 1);
      return P.length - 1;
    };
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], x = mid(a, b), y = mid(b, c), z = mid(c, a);
      out.push(a, x, z, x, b, y, z, y, c, x, y, z);
    }
    idx = out;
  };
  split(); split();

  // ---- zones ----
  const F = [['thumb', 'Thumb'], ['index-finger', 'Index finger'], ['middle-finger', 'Middle finger'], ['ring-finger', 'Ring finger'], ['pinky-finger', 'Little finger']];
  const SEG = [];
  for (const [k, name] of F) {
    const parts = k === 'thumb' ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal'] : ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'];
    parts.forEach((p, i) => SEG.push({ f: k, name, part: p.replace('phalanx-', ''), a: J[k + '-' + p], b: J[k + '-' + (parts[i + 1] || 'tip')] }));
  }
  const zone = (p, n) => {
    if (p[1] < J.wrist[1] + 0.12) return 'Wrist, ' + (n[2] >= 0 ? 'palm side' : 'back');
    let best = null;
    for (const s of SEG) {
      const d = sub(s.b, s.a), t = Math.max(0, Math.min(1, dot(sub(p, s.a), d) / dot(d, d)));
      const q = len(sub(p, s.a.map((v, i) => v + t * d[i])));
      if (!best || q < best.q) best = { s, t, q };
    }
    const { s, t } = best, palm = n[2] >= 0;
    if (s.part === 'metacarpal') {
      if (s.f === 'thumb') return palm ? 'Thumb mound' : 'Back of thumb base';
      if (t > 0.82) return palm ? 'Palm, base of ' + s.name.toLowerCase() : s.name + ' knuckle';
      if (!palm) return 'Back of hand, ' + (s.f === 'index-finger' ? 'thumb side' : s.f === 'pinky-finger' ? 'little-finger side' : 'centre');
      if (s.f === 'pinky-finger') return 'Palm, little-finger side';
      return t < 0.25 ? 'Heel of palm' : 'Centre of palm';
    }
    const where = s.part === 'distal' ? 'tip' : s.part === 'intermediate' ? 'middle' : 'base';
    return s.name + ' ' + where + ', ' + (palm ? 'palm side' : 'back');
  };
  // One typical point per zone: used by the pick-by-name list.
  const zones = {};
  P.forEach((p, i) => (zones[zone(p, N[i])] ||= []).push(i));
  for (const z in zones) {
    const v = zones[z], c = [0, 1, 2].map(k => v.reduce((a, i) => a + P[i][k], 0) / v.length);
    const i = v.reduce((a, b) => len(sub(P[b], c)) < len(sub(P[a], c)) ? b : a);
    zones[z] = { p: P[i], n: N[i] };
  }

  // ---- painting ----
  const RAMP = [[240, 214, 196], [244, 150, 118], [222, 60, 52], [168, 10, 36], [92, 0, 26]];
  const ramp = t => {
    t = Math.max(0, Math.min(1, t)) * 4; const i = Math.min(3, Math.floor(t)), f = t - i;
    return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * f);
  };
  const R = { s: 0.2, m: 0.36, l: 0.62 };
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const heat = (spots, sum) => {
    const h = new Float32Array(P.length);
    for (const s of spots) {
      const r = R[s.size] || R.m, w = s.level / 5;
      for (let i = 0; i < P.length; i++) {
        const x = P[i][0] - s.p[0], y = P[i][1] - s.p[1], z = P[i][2] - s.p[2], d = x * x + y * y + z * z;
        if (d > r * r || dot(N[i], s.n) < -0.1) continue;
        const k = (1 - d / (r * r)), v = w * Math.min(1, k * 1.8);
        h[i] = sum ? h[i] + v : Math.max(h[i], v);
      }
    }
    if (sum) { const m = h.reduce((a, b) => Math.max(a, b), 0); if (m) for (let i = 0; i < h.length; i++) h[i] /= m; }
    return h;
  };

  // ---- scene ----
  const VIEWS = { palm: [0, 0], back: [Math.PI, 0], thumb: [Math.PI / 2, 0], little: [-Math.PI / 2, 0], tips: [0, 1.25] };
  let ren, scene, cam, ctl, mesh, marks, el, queued = false, last = [[], false, -1];
  const draw = () => { if (ren && !queued) { queued = true; requestAnimationFrame(() => { queued = false; ren.render(scene, cam); }); } };
  const place = (c, v, dist) => {
    const [a, e] = VIEWS[v];
    c.position.set(Math.sin(a) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(a) * Math.cos(e) * dist);
    c.lookAt(0, 0, 0);
  };
  const fit = aspect => Math.max(6.6, 5 / Math.min(1, aspect)) * 1.12;
  const color = h => {
    const a = mesh.geometry.attributes.color;
    for (let i = 0; i < h.length; i++) { const c = ramp(h[i]); a.setXYZ(i, lin(c[0]), lin(c[1]), lin(c[2])); }
    a.needsUpdate = true;
  };
  const paint = (spots, sum = false, sel = -1) => {
    last = [spots, sum, sel];
    if (!ren) return;
    color(heat(spots, sum));
    marks.clear();
    if (!sum) spots.forEach((s, i) => {
      const on = i === sel;
      const m = new THREE.Mesh(new THREE.RingGeometry(on ? 0.1 : 0, on ? 0.13 : 0.035, 28),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      const n = new THREE.Vector3(...s.n);
      m.position.set(...s.p).addScaledVector(n, 0.035);
      m.lookAt(m.position.clone().add(n));
      marks.add(m);
    });
    draw();
  };

  const init = (host, onTap) => {
    el = host;
    ren = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    ren.outputEncoding = THREE.sRGBEncoding;
    ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    host.append(ren.domElement);
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N.flat(), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length * 3), 3));
    g.setIndex(idx);
    mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffc9b0), clearcoat: 0.12, clearcoatRoughness: 0.6 }));
    marks = new THREE.Group();
    scene.add(mesh, marks, new THREE.HemisphereLight(0xfff6f0, 0x4f7a63, 0.55));
    // Lights travel with the camera, so every side is readable.
    const key = new THREE.DirectionalLight(0xfff4ec, 0.78); key.position.set(-4, 5, 3);
    // A cool light from behind picks out the edge of the hand.
    const rim = new THREE.DirectionalLight(0xd8ff9a, 0.9); rim.position.set(6, 2, -11); rim.target.position.set(0, 0, -6); cam.add(rim, rim.target);
    cam.add(key, key.target); key.target.position.set(0, 0, -5); scene.add(cam);
    ctl = new THREE.OrbitControls(cam, ren.domElement);
    Object.assign(ctl, { enablePan: false, minDistance: 3.2, maxDistance: 16, rotateSpeed: 0.8 });
    ctl.addEventListener('change', draw);
    ctl.addEventListener('start', () => { cancelAnimationFrame(turning); onView(''); });
    let first = true;
    const size = () => {
      const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
      if (first) { first = false; place(cam, 'thumb', fit(cam.aspect) * 1.25); view('palm'); } draw();
    };
    new ResizeObserver(size).observe(host); size();

    let down = null, fingers = 0;
    const cv = ren.domElement;
    cv.addEventListener('pointerdown', e => { fingers++; down = fingers === 1 ? [e.clientX, e.clientY] : null; });
    addEventListener('pointercancel', () => { fingers = 0; down = null; });
    addEventListener('pointerup', e => {
      fingers = Math.max(0, fingers - 1);
      if (!down || e.target !== cv) { down = null; return; }
      const far = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
      if (far > 7) return;
      const b = cv.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
      const hit = ray.intersectObject(mesh)[0];
      if (hit) onTap(hit.point.toArray(), hit.face.normal.toArray());
    });
    paint(...last);
  };
  let turning = 0, onView = () => {};
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const view = (v, quick) => {
    onView(v); if (!ctl) return;
    cancelAnimationFrame(turning);
    const from = new THREE.Spherical().setFromVector3(cam.position), end = cam.clone();
    place(end, v, fit(cam.aspect));
    const to = new THREE.Spherical().setFromVector3(end.position), t0 = performance.now();
    let d = (to.theta - from.theta) % (2 * Math.PI); // take the short way round
    if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    const step = now => {
      const t = quick || calm.matches ? 1 : Math.min(1, Math.max(0, now - t0) / 520), k = 1 - (1 - t) ** 3;
      cam.position.setFromSphericalCoords(from.radius + (to.radius - from.radius) * k, from.phi + (to.phi - from.phi) * k, from.theta + d * k);
      ctl.target.set(0, 0, 0); ctl.update(); draw();
      if (t < 1) turning = requestAnimationFrame(step);
    };
    step(t0);
  };
  const face = s => { // turn to show a spot, only when it is hidden
    if (!ctl) return;
    const to = cam.position.clone().normalize();
    if (to.dot(new THREE.Vector3(...s.n)) < 0.15) view(s.n[2] >= 0 ? 'palm' : 'back');
  };
  // Still pictures for reports.
  const snap = (spots, v, w = 520, h = 680) => {
    if (!ren) return null;
    const keep = last, old = new THREE.Vector2(); ren.getSize(old);
    const pos = cam.position.clone(), q = cam.quaternion.clone(), asp = cam.aspect, pr = ren.getPixelRatio();
    paint(spots, true);
    ren.setPixelRatio(1); ren.setSize(w, h, false); ren.setClearColor(0xffffff, 1);
    cam.aspect = w / h; cam.updateProjectionMatrix(); place(cam, v, fit(cam.aspect)); cam.updateMatrixWorld();
    ren.render(scene, cam);
    const url = ren.domElement.toDataURL('image/jpeg', 0.9);
    ren.setClearColor(0, 0); ren.setPixelRatio(pr); ren.setSize(old.x, old.y);
    cam.aspect = asp; cam.updateProjectionMatrix(); cam.position.copy(pos); cam.quaternion.copy(q);
    paint(...keep);
    return url;
  };
  return { onView: f => onView = f, init, paint, view, face, snap, zone, zones, ready: () => !!ren };
})();
