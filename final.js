// ホリダッシュ：最後のボス（追ってきた布団）・裏ボス（8時間寝ていた頃の自分）・エンディング
// 最後のボス: 8つの夜を追ってきた布団が、前に回りこむ。3種類の攻撃（とぶ・くぐる・よける）をこえて、角をつかみ、折りたたみ、最後は押し入れへ押しこむ
// 裏ボス: 自分と同じ動きをする影。自分の動きで、影をかべへさそいこむ
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function makeFinal(X, K) {   // X = main.js からの道具、K = boss.js の中の道具
  const { S, CFG, scene, models, LANES } = X, { MV, to, std, lit, box, ball, cyl, put, cv, end, laneX, snd } = K, rnd = Math.random, W = new THREE.Vector3();
  const F = () => X.futon();
  const cloth = std({ color: 0xffffff, roughness: 0.88, side: THREE.DoubleSide }), sheetM = std({ color: 0xe9eefc, roughness: 0.95, side: THREE.DoubleSide, emissive: 0x3a4a80, emissiveIntensity: 0.35 }), hemM = std({ color: 0xf0e8d6, roughness: 0.9 }), wood = std({ color: 0x4a2c18, roughness: 0.6 }), dark = lit({ color: 0x070408 });

  let kage = null; const KB = {}, rimK = { value: 1 }, veil = [];   // 裏ボス（影）の体

  // ---------------------------------------------------------------- 3つ折りにたたまれた布団（すき間から、目がのぞく）
  const stack = new THREE.Group(), layers = [], peek = [];
  const slab = (w, h, d) => { const s = new THREE.Shape(), r = h * 0.48, x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.24, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 4, curveSegments: 8 }); g.translate(0, 0, -(d - 0.24) / 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getZ(i) / d * 0.6 + p.getY(i) * 0.3 + 0.5); g.computeVertexNormals(); return g; };
  for (let i = 0; i < 3; i++) { const m = put(stack, slab(3.0 - i * 0.08, 0.62, 2.0), cloth, 0, 0.42 + i * 0.68, 0); layers.push(m); const h = put(stack, cyl(0.1, 0.1, 2.8, 10), hemM, 0, 0.42 + i * 0.68 - 0.18, 1.06, 0, 0, Math.PI / 2); layers.push(h); }
  { const gap = put(stack, box(2.6, 0.24, 0.3), dark, 0, 1.44, 0.92); gap.castShadow = false; for (const sx of [-1, 1]) { const e = put(stack, ball(0.26, 1.35, 0.62, 0.4), lit({ color: 0xffb03a }), sx * 0.62, 1.47, 1.08, 0, 0, sx * 0.22); e.material.userData.glow = true; const q = put(stack, ball(0.1, 0.5, 1.5, 0.5), dark, sx * 0.6, 1.47, 1.19); peek.push(e, q); } const pl = models.makura.clone(); pl.scale.setScalar(1.15); pl.position.set(0, 2.06, 0); stack.add(pl); for (let i = 0; i < 7; i++) { const t = put(stack, new THREE.ConeGeometry(0.09, 0.26, 7), std({ color: 0xfff6e4, roughness: 0.4 }), -0.9 + i * 0.3, 1.08, 1.08, Math.PI, 0, 0); t.castShadow = false; } }
  stack.visible = false; stack.scale.setScalar(1.12);
  { const g = new THREE.Group(); g.add(stack); models.boss_futon = g; }

  // ---------------------------------------------------------------- 布団の攻撃の形。low = 足もとを走る波（とぶ）、high = 飛んでくるシーツ（くぐる）、roll = 巻いた布団（よける）
  const rollT = cv(256, 256, (c, w) => { c.fillStyle = '#efe7d4'; c.fillRect(0, 0, w, w); c.strokeStyle = '#8a7a9a'; c.lineWidth = 9; c.beginPath(); for (let a = 0; a < TAU * 5; a += 0.12) { const r = 10 + a * 3.5; c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } c.stroke(); });
  const geoLow = (() => { const g = new THREE.PlaneGeometry(6.4, 2.6, 30, 16).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), q = Math.exp(-Math.pow((z - 0.1) / 0.52, 2)); p.setY(i, 0.05 + 0.72 * q * (0.9 + 0.1 * Math.sin(x * 4)) + 0.04 * Math.sin(x * 9 + z * 5)); } g.computeVertexNormals(); return g; })();
  const geoRoll = cyl(0.78, 0.78, 1.9, 30).rotateZ(Math.PI / 2), capGeo = new THREE.CircleGeometry(0.77, 30), capM = std({ map: rollT, roughness: 0.95 }), bandGeo = new THREE.TorusGeometry(0.8, 0.045, 6, 30), bandM = std({ color: 0xc8402a, roughness: 0.7 });
  function make(kind, l) {
    const g = new THREE.Group();
    if (kind === 'low') { put(g, geoLow, cloth, 0, 0, 0); put(g, cyl(0.07, 0.07, 6.4, 8), hemM, 0, 0.8, 0.12, 0, 0, Math.PI / 2); }
    else if (kind === 'high') { const m = put(g, new THREE.PlaneGeometry(6.6, 2.0, 32, 10), sheetM, 0, 2.35, 0); g.userData.sheet = m; for (const q of [1.33, 3.36]) put(g, cyl(0.045, 0.045, 6.6, 6), hemM, 0, q, 0, 0, 0, Math.PI / 2); }
    else { const r = new THREE.Group(); r.position.y = 0.8; put(r, geoRoll, cloth, 0, 0, 0); for (const s of [-1, 1]) put(r, capGeo, capM, s * 0.955, 0, 0, 0, s * Math.PI / 2, 0); for (const s of [-0.5, 0.5]) put(r, bandGeo, bandM, s, 0, 0, 0, Math.PI / 2, 0); g.add(r); g.position.x = LANES[l]; g.userData.spin = r; }
    return g;
  }
  // 追ってきた相手ごとの、攻撃の見た目（low = とぶ、high = くぐる、roll = よける）
  const M = { lac: std({ color: 0xa81e1a, roughness: 0.25 }), rice: std({ color: 0xfffaf0, roughness: 0.9 }), nori: std({ color: 0x14201a, roughness: 0.8 }), steel: std({ color: 0xaab0ba, roughness: 0.28, metalness: 0.9 }), leather: std({ color: 0x5a1a16, roughness: 0.45 }), steam: std({ color: 0xf2f8ff, roughness: 1, transparent: true, opacity: 0.82, emissive: 0x6a7a8a, emissiveIntensity: 0.6 }), brass: std({ color: 0xc8963a, roughness: 0.3, metalness: 0.85 }), wood: std({ color: 0x8a5230, roughness: 0.5 }), cord: std({ color: 0xffa030, roughness: 0.5, emissive: 0xc05a10, emissiveIntensity: 0.7 }), kake: std({ color: 0xc84a2a, roughness: 0.9, side: THREE.DoubleSide }), foam: std({ color: 0xf4eeff, roughness: 0.6, emissive: 0x5a4a80, emissiveIntensity: 0.4 }), wire: std({ color: 0xd88a50, roughness: 0.25, metalness: 0.9 }), fea: std({ color: 0xfaf6ea, roughness: 0.95 }), beak: std({ color: 0xe8a030, roughness: 0.4 }) };
  const row = (g, n, y, f) => { for (let i = 0; i < n; i++) f(((i + 0.5) / n - 0.5) * 6.4, y, i); }, across = (g, r, m, y, z = 0) => put(g, cyl(r, r, 6.6, 12), m, 0, y, z, 0, 0, Math.PI / 2), U = ball(1);
  const lump = (g, m, x, y, z, a, b = a, c = a) => { const q = put(g, U, m, x, y, z); q.scale.set(a, b, c); return q; };
  const THEME = {
    don: { low(g) { across(g, 0.17, M.lac, 0.3, -0.25); across(g, 0.17, M.lac, 0.42, 0.25); row(g, 9, 0.3, (x, y, i) => lump(g, M.rice, x, 0.2, 0.1, 0.34, 0.26)); }, high(g) { across(g, 0.17, M.lac, 1.55); across(g, 0.17, M.lac, 3.0); row(g, 8, 2.28, (x, y, i) => lump(g, M.rice, x, y + (i % 2) * 0.12, 0, 0.5, 0.56, 0.4)); }, roll(g) { lump(g, M.rice, 0, 0, 0, 0.86, 0.8, 0.8); put(g, cyl(0.84, 0.84, 0.62, 22), M.nori, 0, 0, 0, 0, 0, Math.PI / 2); } },
    chair: { low(g) { across(g, 0.2, M.steel, 0.42); row(g, 8, 0.42, x => put(g, cyl(0.42, 0.42, 0.4, 14), M.leather, x, 0.42, 0, 0, 0, Math.PI / 2)); }, high(g) { put(g, box(6.6, 0.9, 0.6), M.leather, 0, 1.95, 0); across(g, 0.16, M.steel, 1.5, 0.2); across(g, 0.16, M.steel, 2.9); row(g, 7, 2.7, x => put(g, cyl(0.24, 0.24, 0.6, 12), M.steel, x, 2.7, 0.1, 0, 0, Math.PI / 2)); }, roll(g) { lump(g, M.steel, 0, 0, 0, 0.66); for (let i = 0; i < 14; i++) { const y = 1 - 2 * (i + 0.5) / 14, r = Math.sqrt(1 - y * y), a = i * 2.4; lump(g, M.leather, Math.cos(a) * r * 0.64, y * 0.64, Math.sin(a) * r * 0.64, 0.23); } } },
    yuge: { low(g) { row(g, 11, 0.3, (x, y, i) => lump(g, M.steam, x, 0.28 + (i % 2) * 0.12, (i % 3) * 0.12, 0.44, 0.36)); }, high(g) { row(g, 11, 2.3, (x, y, i) => { lump(g, M.steam, x, 1.9 + (i % 2) * 0.14, 0, 0.5, 0.46); lump(g, M.steam, x + 0.2, 2.75 + (i % 3) * 0.1, 0, 0.5, 0.5); }); }, roll(g) { lump(g, M.brass, 0, 0, 0, 0.78, 0.68, 0.78); put(g, new THREE.TorusGeometry(0.8, 0.07, 8, 26), M.brass, 0, 0, 0, Math.PI / 2); put(g, cyl(0.1, 0.18, 0.7, 10), M.brass, 0.75, 0.25, 0, 0, 0, -0.9); lump(g, M.steam, 0, 0.8, 0, 0.36); } },
    kotatsu: { low(g) { put(g, geoLow, M.kake, 0, 0, 0); across(g, 0.07, hemM, 0.8, 0.12); }, high(g) { put(g, box(6.6, 0.24, 1.3), M.wood, 0, 1.55, 0); across(g, 0.09, M.cord, 2.5); row(g, 7, 2, (x, y, i) => put(g, cyl(0.05, 0.05, 1.0, 6), M.cord, x, 2.05, 0, 0, 0, i % 2 ? 0.3 : -0.3)); }, roll(g) { const m = models.bmikan.clone(); m.position.y = -0.8; g.add(m); } },
    spa: { low(g) { row(g, 13, 0.3, (x, y, i) => lump(g, M.foam, x, 0.26 + (i % 3) * 0.09, (i % 2) * 0.2, 0.34 + (i % 4) * 0.04)); }, high(g) { across(g, 0.07, M.wire, 3.3); row(g, 11, 2.3, (x, y, i) => { put(g, cyl(0.045, 0.045, 1.8, 6), M.wire, x, 2.4, 0, 0, 0, (i % 2 ? 1 : -1) * 0.14); lump(g, M.foam, x + (i % 2 ? 0.12 : -0.12), 1.52, 0, 0.18); }); }, roll(g) { for (let i = 0; i < 16; i++) { const y = 1 - 2 * (i + 0.5) / 16, r = Math.sqrt(1 - y * y), a = i * 2.4; lump(g, M.foam, Math.cos(a) * r * 0.52, y * 0.52, Math.sin(a) * r * 0.52, 0.36); } put(g, new THREE.TorusGeometry(0.8, 0.05, 6, 26), M.wire, 0, 0, 0, 0, Math.PI / 2, 0); } },
    umou: { low(g) { across(g, 0.12, M.fea, 0.24); row(g, 17, 0.3, (x, y, i) => { const q = lump(g, M.fea, x, 0.4, 0, 0.2, 0.5, 0.07); q.rotation.z = (i % 2 ? 1 : -1) * 0.28; }); }, high(g) { across(g, 0.2, M.fea, 3.2); row(g, 17, 2.3, (x, y, i) => { const q = lump(g, M.fea, x, 2.35, (i % 2) * 0.1, 0.26, 0.98, 0.08); q.rotation.z = (i % 2 ? 1 : -1) * 0.1; }); }, roll(g) { for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + 0.5) / 26, r = Math.sqrt(1 - y * y), a = i * 2.4, q = lump(g, M.fea, Math.cos(a) * r * 0.5, y * 0.5, Math.sin(a) * r * 0.5, 0.16, 0.46, 0.1); q.lookAt(0, 0, 0); q.rotateX(0.9); } } },
  };
  function makeMon(mon, kind, l) { const g = new THREE.Group(), T = THEME[mon]; if (kind === 'roll') { const r = new THREE.Group(); r.position.y = 0.82; T.roll(r); g.add(r); g.userData.spin = r; g.position.x = LANES[l]; } else T[kind](g); return g; }
  // 相手ごとの固有の技。追いかけてくる間の技を、前から仕掛けてくる。終わったら true
  const shoot = (b, m, k, l, o, more) => { m.live.push({ o: K.add(m, o || (b.mon ? makeMon(b.mon, k, l) : make(k, l))), k, l, d: b.dist - 0.6, t: 0, d0: b.dist - 0.6, ...more }); b.toss = 0.22; snd(k === 'high' ? 'whoosh' : k === 'low' ? 'futon' : 'boyon', 0, k === 'low' ? 1.3 : 0.9); X.burst(W.set(b.x, 0.4, -(S.z + b.dist) + 1), 0xf4f0ff, 16, 4, 2.4, 5); };
  const every = (s, dt, gap, n) => { s.c = (s.c || 0) - dt; s.i = s.i || 0; if (s.i < n && s.c <= 0) { s.c = gap; s.i++; return true; } return false; };
  const SP = {
    don(b, m, s, dt) { if (every(s, dt, 0.8, 3 + m.lv)) { const o = new THREE.Group(), r = new THREE.Group(), q = models.oomori.clone(); q.scale.multiplyScalar(3.4); r.add(q); r.position.y = 0.25; o.add(r); o.userData.bowl = r; shoot(b, m, 'roll', laneX(), o); } return s.i >= 3 + m.lv; },   // わんこそばのように、いまいる道へ次々と
    chair(b, m, s, dt) {   // 腕が、いまいる道をつかみに来る
      const [strip, clamp1] = X.grab(), n = m.lv >= 1 ? 3 : 2, Tw = 0.8 - m.lv * 0.05; if (!s.on) { s.on = 1; s.t = 0; s.n = (s.n || 0) + 1; s.l = laneX(); s.hit = 0; b.grab = 1; snd('locked', 0, 0.8); }
      s.t += dt; const x = LANES[s.l]; strip.visible = s.t < Tw + 0.1; strip.position.set(x, 0.045, -(S.z + 9)); strip.material.opacity = 0.3 + 0.3 * Math.abs(Math.sin(s.t * 16)); const u = clamp((s.t - Tw + 0.14) / 0.2, 0, 1), v = clamp((s.t - Tw - 0.16) / 0.25, 0, 1); clamp1.visible = u > 0; clamp1.rotation.y = Math.PI; clamp1.position.set(x, 0, -(S.z + lerp(b.dist, 1.2, u) + v * 9));
      if (!s.hit && s.t >= Tw) { s.hit = 1; X.shake(0.3); snd('hit'); if (Math.abs(S.x - x) < 0.95) X.hurt(2.6); else { X.comboUp(); X.buzz(10); } } if (s.t > Tw + 0.42) { s.on = 0; clamp1.visible = strip.visible = false; clamp1.rotation.y = 0; b.grab = 0; if (s.n >= n) return true; } return false; },
    yuge(b, m, s, dt) { s.t = (s.t || 0) + dt; if (!s.w) { s.w = 1; snd('whoosh', 0, 0.55); snd('yawn', 0, 0.6); } const n = 2 + (m.lv >= 1 ? 1 : 0), T = 0.5 + n * 1.15; b.mist = 0.72 * Math.min(1, s.t * 2.5, Math.max(0, T + 0.5 - s.t) * 2.5); if (s.t > 0.4 && every(s, dt, 1.15, n)) { const k = ['low', 'roll', 'high'][Math.floor(rnd() * 3)]; if (k === 'roll') { const q = Math.floor(rnd() * 3); for (const l of [0, 1, 2]) if (l !== q) shoot(b, m, k, l); } else shoot(b, m, k, 0); } if (s.t > T + 0.5) { b.mist = 0; return true; } return false; },   // ゆげで前がかすむ中を、攻撃が来る
    kotatsu(b, m, s, dt) { if (every(s, dt, 1.05, 2 + Math.min(m.lv, 1))) { const free = Math.floor(rnd() * 3), a = [0, 1, 2].filter(l => l !== free), f = [0, 1, 2].filter(l => l !== a[0]); shoot(b, m, 'roll', a[0], null, { from: f[1] }); shoot(b, m, 'roll', a[1], null, { from: a[0] }); } return s.i >= 2 + Math.min(m.lv, 1); },   // みかんが、道をななめに転がる
    spa(b, m, s, dt) { if (every(s, dt, 0.95 - m.lv * 0.04, 3 + Math.min(m.lv, 1))) { const k = ['low', 'roll', 'high', 'roll'][s.i - 1]; if (k === 'roll') { const q = Math.floor(rnd() * 3); for (const l of [0, 1, 2]) if (l !== q) shoot(b, m, k, l, null, { beat: 1 }); } else shoot(b, m, k, 0, null, { beat: 1 }); } return s.i >= 3 + Math.min(m.lv, 1); },   // 速さが波打つ
    umou(b, m, s, dt) { if (!s.on) { s.on = 1; s.t = 0; let was = -1; for (let i = 0; i < 2 + m.lv; i++) { let q; do q = Math.floor(rnd() * 3); while (q === was); was = q; for (const l of [0, 1, 2]) if (l !== q) b.q.push({ lane: l, type: 'big', at: b.t + 0.1 + i * 0.8 }); } } s.t += dt; X.throwQ(b); return !b.q.length && s.t > 0.8 && K.clear(); },   // まくらを落としてくる
  };
  // 体は、いつも廊下の中におさめる。WIDE = 幅の半分、TALL = 高さ。ROOMY = 動いた時に、止まっている時の何倍まで広がるか（横・上）
  const WIDE = 3.15, TALL = 5.0, ROOMY = { umou: [1.0, 1], chair: [1.04, 1], don: [1.05, 1.05] }, hop = f => f.in < 1 ? Math.sin(smooth(f.in) * Math.PI) : 0, inWall = (x, hw) => { const r = Math.max(0, WIDE - hw); return clamp(x, -r, r); };
  // うしろの相手の体を、前に立つボスとして置く
  function placeMon(o, b) {
    const u = o.userData; if (!u.fit) { const p = o.position.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.updateMatrixWorld(true); const q = new THREE.Box3().setFromObject(o), w = q.max.x - q.min.x, h = q.max.y; const [aw, ah] = ROOMY[b.mon] || [1.15, 1.1]; u.base = o.scale.x; u.fit = Math.min(WIDE * 2 / (w * aw), TALL / (h * ah)); u.hw = w * aw / 2; u.hh = h * ah; u.cz = (q.min.z + q.max.z) / 2; o.position.copy(p); }
    const f = b.f, k = smooth(f.in), ms = u.fit * f.ms * (1 - 0.5 * hop(f)), m = b.m, h = b.hurt > 0 ? b.hurt : 0, p = m && m.push ? m.push * smooth(m.pushT) : 0, sq = b.toss > 0 ? Math.sin(b.toss / 0.22 * Math.PI) : 0;
    o.scale.set(1 + sq * 0.08, 1 - sq * 0.1, 1).multiplyScalar(u.base * ms); o.rotation.set(-h * 0.4 - (f.in < 1 ? Math.sin(k * Math.PI) * 0.6 : 0), Math.PI * k + p * 0.12, f.tw + Math.sin(b.t * 2.4) * 0.03 - p * 0.09); o.position.set(inWall(b.x + Math.sin(b.t * 60) * h * 0.2 + p * 0.3, u.hw * ms), Math.min(f.y, TALL + 0.2 - u.hh * ms), -(S.z + b.dist) + u.cz * ms * (k * 2 - 1)); u.placed = 1;
  }
  function unplace(o) { const u = o.userData; if (!u.placed) return; u.placed = 0; o.scale.setScalar(u.base); o.rotation.set(0, 0, 0); }
  // 布団の角（つかむと、折りたためる）
  const corner = new THREE.Group(); { const g = new THREE.BufferGeometry(), v = [], n = 12; for (let i = 0; i < n; i++) v.push(0, 0.25, 1.0, lerp(-1.05, 1.05, (i + 1) / n), 0.12 + 0.12 * Math.sin((i + 1) / n * 9), -0.8, lerp(-1.05, 1.05, i / n), 0.12 + 0.12 * Math.sin(i / n * 9), -0.8); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(v.filter((_, i) => i % 3 !== 1).map(q => q * 0.3 + 0.5), 2)); g.computeVertexNormals(); put(corner, g, cloth, 0, 0, 0); const gold = std({ color: 0xffd060, roughness: 0.35, metalness: 0.5, emissive: 0xc07a10, emissiveIntensity: 0.9 }); put(corner, ball(0.16), gold, 0, 0.42, 1.0); for (let i = 0; i < 9; i++) put(corner, cyl(0.02, 0.03, 0.42, 5), gold, Math.cos(i / 9 * TAU) * 0.09, 0.62 - 0.44, 1.02 + Math.sin(i / 9 * TAU) * 0.09); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.haloTex, color: 0xffd060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(3); h.position.set(0, 0.5, 0.9); corner.add(h); const r = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.045, 6, 34), lit({ color: 0xffe9a0 })); r.position.set(0, 0.6, 0.9); corner.add(r); corner.userData.ring = r; } corner.visible = false; scene.add(corner);
  // 押し入れ
  const closet = new THREE.Group(), doors = []; { const W0 = 5.4, H0 = 4.5, fu = cv(256, 512, (c, w, h) => { c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, 'rgba(90,120,150,0)'); g.addColorStop(1, 'rgba(70,100,140,0.55)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(200,150,60,0.5)'; for (const [x, y, r] of [[60, 380, 46], [150, 420, 60], [210, 350, 36], [100, 460, 50]]) { c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.lineTo(x + r, y + 18); c.lineTo(x - r, y + 18); c.fill(); } c.strokeStyle = '#2c1509'; c.lineWidth = 16; c.strokeRect(6, 6, w - 12, h - 12); });
    const dm = std({ map: fu, roughness: 0.8 }); put(closet, box(W0 + 1.2, 0.4, 0.5), wood, 0, H0 + 0.1, 0); for (const s of [-1, 1]) put(closet, box(0.36, H0 + 0.3, 0.5), wood, s * (W0 / 2 + 0.1), H0 / 2, 0); put(closet, box(W0, 0.14, 0.5), wood, 0, 0.05, 0); put(closet, box(W0, H0, 0.1), std({ color: 0x120a08, roughness: 1 }), 0, H0 / 2, -2.4); put(closet, box(W0, 0.14, 2.3), wood, 0, 2.75, -1.25); for (const s of [-1, 1]) put(closet, box(0.1, H0, 2.4), wood, s * W0 / 2, H0 / 2, -1.2); put(closet, box(W0, 0.1, 2.4), wood, 0, H0, -1.2); for (let i = 0; i < 3; i++) put(closet, slab(1.5, 0.36, 1.1), [hemM, sheetM, cloth][i], -1.5 + i * 1.5, 3.02, -1.2); put(closet, box(30, 9, 0.2), std({ color: 0x9a8a6c, roughness: 1 }), 0, 9.1, -0.1); for (const s of [-1, 1]) put(closet, box(12, 5, 0.2), std({ color: 0xa8987a, roughness: 1 }), s * (W0 / 2 + 6.2), 2.2, -0.1);
    for (const s of [-1, 1]) { const g = new THREE.Group(); put(g, box(W0 / 2 + 0.06, H0 - 0.1, 0.09), dm, 0, H0 / 2 + 0.05, 0); const h = put(g, cyl(0.13, 0.13, 0.03, 18), std({ color: 0x2a1a10, roughness: 0.4, metalness: 0.6 }), -s * 1.0, 1.9, 0.06, Math.PI / 2); h.castShadow = false; g.position.z = s * 0.06 + 0.1; closet.add(g); doors.push(g); } }
  closet.visible = false; scene.add(closet);
  const doorAt = k => { doors.forEach((d, i) => { const s = i ? 1 : -1; d.position.x = s * lerp(1.35, 4.05, k); }); };

  // ---------------------------------------------------------------- 最後のボスの戦い方
  const MS = [1, 0.86, 0.72, 0.42, 0.42];   // 布団ではない相手は、当てるたびにちぢむ
  const FOLD = [[1, 1], [0.66, 0.92]];   // 折るたびに、横はばがへる
  const dress = () => { const q = F().mat; cloth.map = q.map; cloth.bumpMap = q.bumpMap; cloth.bumpScale = 1.2; cloth.color.copy(q.color); cloth.needsUpdate = true; };
  function flipIn(b) { dress(); S.flip = 1; b.f = { open: 0.35, crest: 3.6, sx: 1, sy: 1, y: 0, tw: 0, in: 0, z0: S.gap, ms: 1 }; b.mist = b.grab = 0; b.shut = 0; corner.children[0].visible = !b.mon; b.place = true; b.stk = false; stack.visible = false; b.wait = 1.6; b.dist = -S.gap; b.x = b.tx = 0; snd('roar'); }
  const seqOf = (lv, mon) => { const n = [4, 6, 8][Math.min(lv, 2)] - (mon ? 1 + lv : 0), bag = []; while (bag.length < n) { const t = ['low', 'roll', 'high'].sort(() => rnd() - 0.5); for (const q of t) if (bag.length < n && q !== bag[bag.length - 1]) bag.push(q); } if (mon) { bag.splice(2, 0, 'sp'); if (lv >= 2) bag.push('sp'); } return bag; };
  MV.nami = {
    first: 'run',
    start(b, m) { b.wd = 11; m.seq = seqOf(m.lv, b.mon); m.sp = null; m.i = 0; m.cool = 0.5; m.live = []; m.fall = 0; },
    tick(b, m, dt) {
      const f = b.f, sp = 9.5 + m.lv * 1.2;
      if (m.p === 'run') {
        if (m.sp) { if (SP[b.mon](b, m, m.sp, dt)) { m.sp = null; m.cool = 0.75; } }
        else if (m.i < m.seq.length && (m.cool -= dt) <= 0) { m.k = m.seq[m.i++]; m.cool = (b.stk ? 1.02 : 1.3) - m.lv * 0.08; m.wind = 0.42; }
        if (m.wind > 0) { const w0 = m.wind; m.wind -= dt; if (w0 > 0.12 && m.wind <= 0.12) {   // ためてから、放つ
          if (m.k === 'sp') { m.sp = {}; snd('roar2'); X.shake(0.25); X.ring(W.set(b.x, 0, -(S.z + b.dist) + 2), 0xff8a5a, 0.5, 5, 0.5); }
          else { const safe = Math.floor(rnd() * 3), ls = m.k === 'roll' ? (m.lv < 1 && rnd() < 0.5 ? [laneX()] : [0, 1, 2].filter(l => l !== safe)) : [0]; for (const l of ls) { const o = K.add(m, b.mon ? makeMon(b.mon, m.k, l) : make(m.k, l)); m.live.push({ o, k: m.k, l, d: b.dist - 0.6, t: 0 }); } b.toss = 0.22; snd(m.k === 'high' ? 'whoosh' : m.k === 'low' ? 'futon' : 'boyon', 0, m.k === 'low' ? 1.3 : 0.9); X.shake(0.14); X.burst(W.set(b.x, 0.4, -(S.z + b.dist) + 1), 0xf4f0ff, 16, 4, 2.4, 5); } } }
        if (m.i >= m.seq.length && !m.live.length && !m.sp && m.wind <= 0) { to(m, 'corner'); m.miss = 0; lay(b, m); }
      } else if (m.p === 'corner') {   // 息切れして、角が道に落ちる
        corner.visible = true; corner.position.set(LANES[m.cl], 0.05 + Math.max(0, 0.35 - m.pt) * 7, -m.cz); corner.userData.ring.rotation.y = m.pt * 4; corner.userData.ring.scale.setScalar(1 + 0.12 * Math.sin(m.pt * 9)); const dz = m.cz - S.z;
        if (Math.abs(dz) < 0.95 && laneX() === m.cl) { corner.visible = false; X.starBurst(corner.position.clone().setY(1), 10, 0xffe27a, 0.8, 5); snd('hit'); snd('shift', 0, 0.7); to(m, 'fold'); m.x0 = b.x; S.kick = 1; return; }
        if (dz < -1.6) { corner.visible = false; if (++m.miss >= 3) return end(b, false, 0.4); lay(b, m); }
      } else if (m.p === 'fold') {   // 角を引っぱって、ばたんと折る
        const k = smooth(m.pt / 0.42), st = b.max - b.hp; f.tw = Math.sin(k * Math.PI) * 0.9 * (b.x > 0 ? -1 : 1); f.y = Math.sin(k * Math.PI) * 0.9; f.sx = lerp(st ? FOLD[1][0] : 1, st ? 0.45 : FOLD[1][0], k); f.sy = lerp(f.sy, 0.92, k); if (b.mon) f.ms = lerp(MS[st], MS[st + 1], k);
        if (m.pt > 0.42) { f.tw = 0; f.y = 0; if (st >= 1 && !b.stk && !b.mon) { b.stk = true; stack.visible = true; } X.burst(W.set(b.x, 1.4, -(S.z + b.dist)), 0xf8f4ff, 60, 7, 4, 6); snd('futon'); snd('boom', 0, 1.6); return end(b, true, 1.1); }
      }
      for (let i = m.live.length - 1; i >= 0; i--) {
        const w = m.live[i], o = w.o; w.t += dt; const d0 = w.d; w.d -= sp * dt * (w.beat ? 1 + 0.85 * Math.sin(w.t * 6.2 - 1.2) : 1); o.position.z = -(S.z + w.d);
        const gr = smooth(w.t / 0.35); if (w.k === 'low') o.scale.set(gr, gr, 1); else if (w.k === 'high') { o.scale.set(gr, lerp(0.3, 1, gr), 1); o.position.y = (1 - gr) * 0.6; if (o.userData.sheet) { const p = o.userData.sheet.geometry.attributes.position; for (let q = 0; q < p.count; q++) p.setZ(q, 0.28 * Math.sin(p.getX(q) * 1.7 + w.t * 10) + 0.12 * Math.sin(p.getY(q) * 4 + w.t * 7)); p.needsUpdate = true; } } else { o.position.x = w.from === undefined ? lerp(b.x, LANES[w.l], gr) : lerp(LANES[w.from], LANES[w.l], smooth((w.d0 - w.d) / (w.d0 - 3.4))); o.position.y = Math.abs(Math.sin(w.t * 9)) * 0.12; if (o.userData.bowl) o.userData.bowl.rotation.set(0.3, w.t * 5, 0); else o.userData.spin.rotation.x += dt * (sp + S.speed) / 0.9; }   // ころがる
        if (!w.hit && d0 > 0.35 && w.d <= 0.35) { w.hit = 1; const ok = w.k === 'low' ? S.y > 0.3 || S.air && S.vy > 0 : w.k === 'high' ? S.slide > 0 : Math.abs(S.x - LANES[w.l]) > 1.2; if (!ok) { X.hurt(2.6); snd('futon', 0, 1.2); } else if (w.k !== 'roll' || Math.abs(S.x - LANES[w.l]) < 2.5) { X.comboUp(); snd('catch', 3 + m.i); X.buzz(10); S.kick = 0.6; } }
        if (w.d < -2.6) o.visible = false;   // カメラの目の前を通って、画面が真っ白にならないように
        if (w.d < -7) { scene.remove(o); m.live.splice(i, 1); }
      }
    },
    end(b, m) { corner.visible = false; b.mist = 0; b.q = []; if (b.grab) { b.grab = 0; const [s, c] = X.grab(); s.visible = c.visible = false; c.rotation.y = 0; } if (b.f) { b.f.tw = 0; } },
  };
  function lay(b, m) { m.pt = 0; X.hint(b.mon ? 'b_yowa' : 'b_kado'); m.cl = (laneX() + 1 + Math.floor(rnd() * 2)) % 3; m.cz = S.z + S.speed * 1.4; b.tx = LANES[m.cl]; snd('dash', 0.3); }
  // 最後: 押し入れへ、左右の連打で押しこむ
  MV.oshi = {
    first: 'near',
    start(b, m) { b.wd = 9; b.tx = 0; m.need = 22; m.n = 0; closet.visible = true; m.cz = 46; doorAt(1); snd('dash', 0.4); },
    tick(b, m, dt) {
      if (m.p === 'near') {   // たたまれた布団に追いつく。向こうに、開いた押し入れが見える
        if (!K.clear()) { m.pt = 0; m.cz = Math.max(20, m.cz - dt * 12); set(b, m); return; } if (m.hx === undefined) { m.hx = 0; m.d0 = b.dist; m.x0 = b.x; b.place = true; b.ry = 0; } S.tx = 0; const k = smooth(m.pt / 0.9); b.dist = lerp(m.d0, 1.75, k); m.cz = lerp(20, 11, k); b.x = lerp(m.x0, 0, k); if (m.pt > 0.95) { to(m, 'push'); S.duel = 'mash'; S.mashNext = -1; X.shake(0.4); snd('hit'); snd('roar2'); }
      } else if (m.p === 'push') {
        S.tx = 0; m.n = Math.max(0, m.n - dt * (1.6 + 0.5 * Math.min(3, m.pt / 4))); const q = clamp(m.n / m.need, 0, 1); S.gauge = q; m.q = (m.q || 0) + (q - (m.q || 0)) * Math.min(1, dt * 9); b.dist = 1.75 + 0.12 * Math.sin(m.t * 26) * (1 - q); m.cz = lerp(11, 3.0, m.q); if (rnd() < dt * 14) X.burst(W.set((rnd() - 0.5) * 2, 0.1, -S.z + 0.3), 0xfff0d0, 3, 2.6, 1.6, 5, S.speed * 0.4); if (rnd() < dt * 2.4) snd('futon', 0, 1.4);
        if (m.pt > 3 && m.n < 2 && (m.bite = (m.bite || 0) + dt) > 2.6) { m.bite = 0; X.hurt(1.6); }   /* 何もしないでいると、かまれる */
        if (m.n >= m.need) { S.duel = ''; S.gauge = null; to(m, 'in'); m.d1 = b.dist; m.c1 = m.cz; X.flash('good'); snd('boom', 0, 1.2); X.shake(0.6); }
      } else if (m.p === 'in') {   // 押しこんで、ふすまを閉める
        const k = smooth(m.pt / 0.28); b.dist = lerp(m.d1, m.c1 + 1.2, k); m.cz = lerp(m.c1, 5.4, smooth(m.pt / 0.6)); if (m.pt > 0.28) b.dist = m.cz + 1.2; if (m.pt > 0.36) { doorAt(1 - Math.pow(clamp((m.pt - 0.36) / 0.13, 0, 1), 2)); if (!m.shut && m.pt > 0.49) { m.shut = 1; snd('hit'); snd('boom', 0, 1.8); X.shake(0.9); X.hitStop(0.16); X.buzz(80); X.burst(W.set(0, 2, -(S.z + m.cz) + 0.4), 0xfff0d0, 50, 6, 4, 6); stack.visible = false; b.shut = 1; } } if (m.pt > 0.62) { b.czEnd = m.cz; b.hp = 1; m.keep = 1; return end(b, true); }
      }
      set(b, m);
    },
    end(b, m) { if (!m.keep) closet.visible = false; },
  };
  const set = (b, m) => { closet.position.set(0, 0, -(S.z + m.cz)); };
  // 1コマごとの下準備: 布団が頭の上をこえて前へ回りこむ・影が押し入れから出てくる。true の間は、技を始めない
  function pre(b, dt) {
    if (b.id === 'futon') { const f = b.f; if (f.in >= 1) return false; f.in = Math.min(1, f.in + dt / 1.25); const k = smooth(f.in); b.dist = lerp(-f.z0, 11, k); f.y = Math.sin(k * Math.PI) * 2.6; b.run = 1; if (f.in >= 1) { f.y = 0; b.place = null; snd('boom', 0, 1.4); snd('roar2'); X.shake(0.8); X.hitStop(0.08); X.burst(W.set(0, 0.3, -(S.z + b.dist)), 0xf4f0ff, 60, 8, 3, 6); X.ring(W.set(0, 0, -(S.z + b.dist)), 0xffe0b0, 0.5, 7, 0.5); } return true; }
    if (b.id === 'kage') return b.in < 1 ? enter(b, dt) : morph(b, dt);
    return false;
  }
  // ---------------------------------------------------------------- 裏ボスの出方: 押し入れの奥の闇へ → こわれた夢の道で、向かい合う → 変身
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, FACE = [1.4, 2.6, 5.4];   // 向かい合う場面の、3つの見え方の終わり（主人公の肩ごし → 影の肩ごし → 影の顔）
  // 画面の乱れ。1回だけずれて、いったん直り、そのあと最後まで乱れる（t = 始まってからの秒、返す値 = 乱れの強さ 0〜1）
  const JI = { main: 0.7, len: 2.3 };
  const jiriK = t => t < 0.16 ? 0.5 : t < JI.main ? 0 : t < 2.0 ? lerp(0.3, 0.75, smooth((t - JI.main) / 1.3)) * (0.8 + 0.2 * Math.sin(t * 23)) : lerp(0.75, 1, (t - 2.0) / 0.25);
  function enter(b, dt) {
    const t0 = b.inT; b.inT += dt; const t = b.inT, at = s => t0 < s && t >= s; b.run = 0; b.place = true; S.tx = 0; b.lane = 1; b.x = 0;
    if (!b.face) {
      b.dist = 40; if (t0 === 0) { snd('jiri'); X.hush(9); } X.jiri(jiriK(t + JI.main));
      if (t + JI.main > JI.len) { S.x = S.tx = 0; X.dream('kage'); b.o.visible = true; b.dist = 4.2; b.face = 1e-6; b.op = 0; S.gap = Math.max(S.gap, 14); X.stageClear(); X.facing(true); S.cine = 'face'; S.camK = 1; rimK.value = 0.7; X.jiri(1); }
      return true;
    }
    const f0 = b.face; b.face += dt; const f = b.face, on = s => f0 < s && f >= s; b.dist = 4.2; S.safe = Math.max(S.safe, 0.2);
    if (on(0.25)) snd('heart', 1); if (on(FACE[0])) snd('heart', 1); if (on(FACE[1])) snd('heart', 1); if (on(FACE[1] + 0.65)) snd('snore'); if (on(FACE[1] + 1.05)) { X.foe(true); snd('micro'); X.shake(0.25); }
    rimK.value = 0.7 + 1.6 * smooth((f - FACE[1] - 0.6) / 0.9);
    if (f >= FACE[2]) { b.face = 0; b.in = 1; b.run = 1; b.place = null; S.cine = ''; S.camK = 0; X.facing(false); X.foe(false); X.hush(0); rimK.value = 1; X.flash('good'); snd('roar2'); X.shake(0.7); X.bossUI(b); }
    return true;
  }
  function facePose(hero, H, b, applyPose) {   // 影は主人公とまったく同じ姿。最後に、影だけが首をかしげる
    const f = b.face, br = 0.02 * Math.sin(b.t * 2.4); hero.position.x = 0; hero.rotation.set(0, 0, 0); H.hips.position.y = H.hipY; H.hips.rotation.set(0, 0, 0); applyPose('crossed', 1); H.body.rotation.x += br; H.head.rotation.set(0.12, 0, 0);
    b.op = 0; mimic(hero, b); const c = kage.userData.c; c.rotation.set(0, Math.PI, 0); const q = smooth((f - FACE[1] - 0.6) / 0.5); KB.head.rotation.set(0.12 - q * 0.05, 0, 0.5 * q); if (q > 0) for (const [s, d] of [['L', -1], ['R', 1]]) { KB['arm' + s].rotation.set(lerp(KB['arm' + s].rotation.x, 0.05, q), lerp(KB['arm' + s].rotation.y, 0, q), lerp(KB['arm' + s].rotation.z, d * 0.16, q)); const e = KB['elbow' + s].rotation; e.set(lerp(e.x, -0.12, q), lerp(e.y, 0, q), lerp(e.z, 0, q)); }
  }
  function faceCam(P, T, hz, asp) {
    const f0 = S.boss ? S.boss.face : 0, f = CALM ? (f0 < FACE[0] ? FACE[0] * 0.99 : f0 < FACE[1] ? FACE[1] * 0.99 : FACE[2]) : f0, w = asp < 0.7 ? 1.25 : 1;   // 動きを減らす設定では、寄らずに切りかえるだけ
    if (f < FACE[0]) { const k = f / FACE[0]; P.set(0.95, 1.95, hz + (3.3 - 0.5 * k) * w); T.set(0.2, 1.3, hz - 4.2); }
    else if (f < FACE[1]) { const k = (f - FACE[0]) / (FACE[1] - FACE[0]); P.set(-0.95, 1.95, hz - 4.2 - (3.0 - 0.5 * k) * w); T.set(-0.1, 1.35, hz); }
    else { const k = smooth((f - FACE[1]) / 1.5); P.set(0.25, 1.5, hz - 4.2 + (2.5 - 0.9 * k) * w); T.set(0, 1.62, hz - 4.2); }
  }
  // 影の姿。もとの色の明るさだけを残して、青い闇の色にする
  const FORMS = ['makura', 'kuma', 'hitsuji', 'orgel', 'baku', 'kotatsu', 'tsuki'], shadeM = new Map(), swapped = [];
  const inkOf = m => {
    let s = shadeM.get(m); if (s) return s; s = m.clone(); s.userData = { ...m.userData }; shadeM.set(m, s); const l = m.color ? m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11 : 0.5;
    if (m.isMeshStandardMaterial) { s.color.setRGB(0.02 + l * 0.1, 0.03 + l * 0.16, 0.1 + l * 0.42); s.emissive.setHex(0x1c2670); s.emissiveMap = null; s.emissiveIntensity = 0.75; s.onBeforeCompile = rimPatch; s.customProgramCacheKey = () => 'kage-rim'; }
    else if (m.color) { if (l > 0.06) s.color.setRGB(0.45 + l * 0.3, 0.7 + l * 0.25, 1); }
    return s;
  };
  function shadowOn(o) { o.traverse(q => { if (!q.material) return; swapped.push([q, q.material]); q.material = Array.isArray(q.material) ? q.material.map(inkOf) : inkOf(q.material); }); }
  function shadowOff() { while (swapped.length) { const [q, m] = swapped.pop(); q.material = m; } }
  function setForm(b, id) {
    scene.remove(b.o); shadowOff(); b.form = id; const K0 = window.BOSSES.kage; b.o = models['boss_' + id]; if (id === 'kage') b.d = K0; else { shadowOn(b.o); b.d = { ...window.BOSSES[id], name: K0.name, hp: K0.hp, color: K0.color, seq: 1, all: 1, m: 0 }; }
    b.o.visible = true; b.o.rotation.set(0, 0, 0); scene.add(b.o); b.ry = b.py = b.y = 0; b.place = null; b.x = b.tx = 0;
  }
  const MORPH = { gone: 0.5, len: 1.15 };
  function morph(b, dt) {   // 技と技の間に、次のボスの姿へ変わる。まわりの景色も、その姿に合わせて変わる
    if (b.m || b.dead > 0) return false; const want = b.order[Math.min(b.max - b.hp, b.order.length - 1)]; if (want === b.form && !b.mt) return false;
    const t0 = b.mt || 0; b.mt = t0 + dt; const at = s => t0 < s && b.mt >= s; b.tx = 0; b.run = 1; S.safe = Math.max(S.safe, 0.15);
    if (t0 === 0) snd('micro'); if (b.mt < MORPH.gone && rnd() < dt * 40) X.burst(W.set(b.x + (rnd() - 0.5) * 2, 0.4 + rnd() * 2.4, -(S.z + b.dist) + 0.5), 0x7aa8ff, 5, 3, 3, 3);
    if (at(MORPH.gone)) { setForm(b, want); X.dream(want); const z = -(S.z + b.dist); X.flash('good'); X.burst(W.set(0, 1.6, z), 0x8ab8ff, 60, 8, 5, 5); X.ring(W.set(0, 0, z), 0x8ab0ff, 0.5, 8, 0.6); snd('boom', 0, 1.2); snd('roar'); X.shake(0.6); X.buzz(30); }
    if (b.mt >= MORPH.len) { b.mt = 0; b.wait = 0.35; return false; } return true;
  }
  function sizeUp(b) {   // 向かい合う間は主人公と同じ大きさ。変身の時は、細くのびて消え、ふくらんで出る
    if (b.dead > 0) return; if (b.in < 1) { b.o.scale.setScalar(1); if (!b.face) b.o.visible = false; return; } if (!b.mt) return;
    const t = b.mt; if (t < MORPH.gone) { const k = smooth(t / MORPH.gone); b.o.scale.x *= 1 - k * 0.96; b.o.scale.z *= 1 - k * 0.96; b.o.scale.y *= 1 + k * 0.9; } else { const k = clamp((t - MORPH.gone) / 0.45, 0, 1), e = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); b.o.scale.multiplyScalar(Math.max(0.02, e)); }
  }
  function kageIn(b) {
    rimK.value = 1; b.in = 0; b.inT = 0; b.wait = 0.5; b.face = 0; b.mt = 0; b.form = ''; S.flip = 2; b.o.visible = false;
    const six = FORMS.slice(0, 6).map(id => [rnd(), id]).sort((p, q) => p[0] - q[0]).map(p => p[1]); b.order = [...six, 'tsuki', 'kage']; b.list = [...six, 'tsuki'].map(id => window.BOSSES[id].moves[0]).concat('mane', 'mane');   // 6体は順番が毎回変わり、7体目は空の戦い。最後は影の姿で一騎打ち
  }
  // ---- 決着: にらみ合い → 走りこんで打ち合い → すれちがって無音 → 今までの姿がぬけていく → 大爆発で、夜が朝に変わる ----
  const FIN = { run: 1.0, hit: 1.65, land: 1.95, rise: 2.75, forms: 3.05, boom: 4.0, shades: 4.95, len: 7.0 }, ICE = [0xffffff, 0xbfe4ff, 0x4f8cff, 0x2436a8, 0x0a0c24].map(c => new THREE.Color(c));
  const P = {   // [上うで, ひじ, もも, ひざ] を右・左の順に。体と頭は前後・ひねり
    guard: { R: [[-0.35, 0, 0.3], [-1.9, 0, 0], [0.45, 0, 0.12], 0.5], L: [[-1.0, 0, 0.1], [-1.5, 0, 0], [-0.6, 0, 0.12], 0.7], body: [0.22, -0.25], head: [0.02, 0.2], hip: -0.09 },
    punch: { R: [[-1.6, 0, 0.05], [0, 0, 0], [0.75, 0, 0.1], 0.35], L: [[0.8, 0, 0.35], [-1.5, 0, 0], [-1.05, 0, 0.05], 0.9], body: [0.3, 0.5], head: [-0.15, -0.35], hip: -0.1 },
    land: { R: [[0.2, 0, 1.15], [-0.15, 0, 0], [0.35, 0, 0.1], 1.75], L: [[-0.7, 0, 0.35], [-0.7, 0, 0], [-1.35, 0, 0.2], 1.5], body: [0.5, 0.2], head: [0.05, -0.1], hip: -0.42 },
  };
  const rig = (R, H, p, k) => { const t = (o, x, y, z) => o.rotation.set(lerp(o.rotation.x, x, k), lerp(o.rotation.y, y, k), lerp(o.rotation.z, z, k)); for (const [s, d] of [['L', -1], ['R', 1]]) { const [a, e, l, n] = p[s]; t(R['arm' + s], a[0], a[1] * d, a[2] * d); t(R['elbow' + s], e[0], e[1] * d, e[2] * d); t(R['leg' + s], l[0], l[1] * d, l[2] * d); t(R['knee' + s], n, 0, 0); } t(R.body, p.body[0], p.body[1], 0); t(R.head, p.head[0], p.head[1], 0); t(R.hips, 0, 0, 0); R.hips.position.y = lerp(R.hips.position.y, H.hipY + p.hip, k); };
  const stride = (R, H, u) => { for (const [s, d] of [['L', 1], ['R', -1]]) { const q = Math.sin(u) * d; R['leg' + s].rotation.set(-0.25 - q * 0.95, 0, 0); R['knee' + s].rotation.set(0.45 + Math.max(0, -Math.cos(u) * d) * 1.2, 0, 0); R['arm' + s].rotation.set(q * 1.0, 0, d * -0.12); R['elbow' + s].rotation.set(-1.5, 0, 0); } R.body.rotation.set(0.38, 0, 0); R.head.rotation.set(-0.2, 0, 0); R.hips.rotation.set(0, 0, 0); R.hips.position.y = H.hipY - 0.04; };
  function finZ(t) {   // 主人公と影の場所（奥行き）
    const k = clamp((t - FIN.run) / (FIN.hit - FIN.run), 0, 1), e = k * k, o = 1 - Math.pow(1 - clamp((t - FIN.hit) / (FIN.land - FIN.hit), 0, 1), 3); return [lerp(lerp(2.0, -0.25, e), -3.4, o), lerp(lerp(-5.2, -1.95, e), 1.2, o)];
  }
  function finTick(b, dt) {
    const t0 = b.show; b.show += dt; const t = b.show, at = s => t0 < s && t >= s, z = -S.z, W2 = (x, y, q) => W.set(x, y, z + q); S.safe = S.stumble = S.slide = S.air = 0; S.x = S.tx = S.y = 0; S.gap = 14; S.comboT = Math.max(S.comboT, 1.5);
    if (t0 <= 0.001) { X.stageClear(); X.hush(9); S.camK = 1; hk = -0.5; if (b.form !== 'kage') setForm(b, 'kage'); b.o.visible = true; X.eyes(false); X.facing(true); }
    if (at(0.2) || at(0.72)) snd('heart', 1); rimK.value = t < FIN.hit ? 1.2 : 1.2 + 3 * smooth((t - FIN.rise) / 1.0);
    if (t > FIN.run && t < FIN.hit && rnd() < dt * 50) { const [a, c] = finZ(t); X.burst(W2(0.3, 0.1, a), 0xcfd8ff, 2, 1.6, 1.2, 4); X.burst(W2(-0.3, 0.1, c), 0x6a9aff, 2, 1.6, 1.2, 4); }
    if (at(FIN.run)) snd('dash', 1); if (at(FIN.hit)) { const p = W2(0, 1.35, -1.1).clone(); X.hitMark(p, CALM ? 1.6 : 3.2); X.burst(p, 0xffffff, 60, 9, 5, 5); X.starBurst(p, 12, 0x9ac4ff, 1.0, 9); X.ring(W2(0, 0, -1.1), 0x9ac4ff, 0.4, 9, 0.6); X.flash('good'); X.jiri(0.34); X.hitStop(0.42); X.shake(1.0); X.buzz(80); snd('hit'); snd('boom', 0, 1.35); }
    if (at(FIN.land)) snd('brace'); if (at(FIN.rise)) snd('heart', 1);
    // 今まで変身した姿が、次々にぬけていく
    if (t >= FIN.forms && t < FIN.boom) { const i = Math.min(6, Math.floor((t - FIN.forms) / (FIN.boom - FIN.forms) * 7)); if (b.finI !== i) { b.finI = i; setForm(b, FORMS[i]); snd('poff', 0, 0.8 + i * 0.12); X.burst(W2(-0.3, 1.8, 1.0), 0x9ac4ff, 26, 6, 6, 3); X.shake(0.15 + i * 0.05); } }
    if (at(FIN.boom)) {
      setForm(b, 'kage'); b.o.visible = false; X.hush(0); X.flash('good'); snd('boom'); snd('boom', 0, 0.6); snd('roar2'); X.shake(1.2); X.buzz(140);
      X.boom(-0.3, 1.8, z + 4, 8.5, 46, ICE); X.boom(-5, 1, z + 5, 5, 12, ICE); X.boom(5, 1, z + 5, 5, 12, ICE); for (const c of [0xffffff, 0x8ab8ff, 0xffd45a]) X.burst(W2(0, 2, 1.5), c, 40, 10, 8, 6); X.starBurst(W2(0, 3, 1.5), 16, 0xffffff, 1.4, 11); X.ring(W2(0, 0, 1.2), 0xbfe0ff, 0.5, 16, 0.9); X.hitStop(0.14);
    }
    for (const [s, x, y, q] of [[4.4, -4.5, 2, 5], [4.75, 4.6, 3, 5], [5.2, -2, 5, 5.5], [5.8, 5, 2, 5.5]]) if (at(s)) { X.boom(x, y, z + 6, q, 14, ICE); X.shake(0.25); snd('boom', 0, 1.2 + rnd() * 0.3); }
    if (at(FIN.shades + 0.3)) { X.starBurst(W2(0.35, 1.68, -3.75), 5, 0xffffff, 0.35, 1.5); snd('catch', 9); }
    return t > FIN.len;
  }
  function finPose(hero, H, b, applyPose, shades) {
    const t = b.show, [a, c] = finZ(t), hz = -S.z, side = smooth((t - FIN.run) / 0.4); hero.visible = true; hero.position.set(0.35 * side, 0, hz + a); hero.rotation.set(0, 0, 0); H.hips.rotation.set(0, 0, 0);
    const act = R => { if (t < FIN.run) { rig(R, H, P.guard, 1); R.hips.position.y -= 0.05 * smooth((t - 0.6) / 0.4) + 0.008 * Math.sin(t * 9); } else if (t < FIN.hit) { stride(R, H, (t - FIN.run) * 21); rig(R, H, P.punch, smooth((t - FIN.hit + 0.16) / 0.15)); } else if (t < FIN.land) { rig(R, H, P.punch, 1); rig(R, H, P.land, smooth((t - FIN.hit - 0.12) / 0.18)); } else rig(R, H, P.land, 1); };
    act(H); if (t > FIN.rise) { const k = smooth((t - FIN.rise) / 0.6); H.hips.position.y = lerp(H.hips.position.y, H.hipY - 0.03, k); applyPose('crossed', k); applyPose('biceps', smooth((t - FIN.boom - 0.1) / 0.1)); if (t > FIN.boom + 0.2) { const p = Math.max(0, Math.sin((t - FIN.boom) * 9)); H.elbowL.rotation.z -= p * 0.16; H.elbowR.rotation.z += p * 0.16; } } shades(t - FIN.shades);
    if (b.form === 'kage') {
      kage.position.set(-0.35 * side, 0, hz + c); kage.rotation.set(0, 0, 0); kage.scale.setScalar(1); const g = kage.userData.c; g.position.set(0, 0, 0); g.rotation.set(0, Math.PI, 0); act(KB);
      if (t > FIN.land) { const k = smooth((t - FIN.rise) / 0.35), w = 0.03 * k * Math.sin(t * 55); KB.hips.position.y = lerp(KB.hips.position.y, H.hipY - 0.02, k); applyRest(k); kage.position.x += w; }
    } else { const k = (t - FIN.forms) / (FIN.boom - FIN.forms); b.o.position.set(-0.3 + 0.12 * Math.sin(t * 60), 0.1 + k * 0.5, hz + 1.6); b.o.rotation.set(0, Math.PI, 0.1 * Math.sin(t * 43)); b.o.scale.setScalar(lerp(0.45, 0.85, k)); }
  }
  const applyRest = k => { for (const [s, d] of [['L', -1], ['R', 1]]) { for (const [n, x, z] of [['arm', 0.35, 0.75 * d], ['elbow', -0.3, 0], ['leg', 0, 0.16 * d], ['knee', 0.1, 0]]) { const r = KB[n + s].rotation; r.set(lerp(r.x, x, k), lerp(r.y, 0, k), lerp(r.z, z, k)); } } KB.body.rotation.x = lerp(KB.body.rotation.x, -0.35, k); KB.head.rotation.x = lerp(KB.head.rotation.x, -0.55, k); };   // 光がもれて、のけぞる
  function finCam(p, T, hz, asp) {
    const t = S.boss.show, w = asp < 0.7 ? 1.3 : 1, mv = CALM ? 0 : 1;
    if (t < FIN.run) { const k = t / FIN.run * mv; p.set(0.95, 1.0, hz + 2 + (2.7 - 0.5 * k) * w); T.set(0.1, 1.2, hz - 4); }
    else if (t < FIN.hit - 0.13) { const a = finZ(t)[0] * mv; p.set(1.25, 0.75, hz + a + 2.3 * w); T.set(-0.15, 1.15, hz + a - 4); }   // 主人公の後ろを、低く追う
    else if (t < FIN.hit + 0.09) { p.set(2.7 * w, 0.95, hz - 0.5); T.set(0, 1.2, hz - 1.1); }
    else if (t < FIN.boom) { const k = (t - FIN.land) / (FIN.boom - FIN.land) * mv; p.set(-0.5, 0.7 + 0.15 * k, hz - 3.4 - (2.7 - 0.35 * k) * w); T.set(asp < 0.7 ? 0.24 : 0, lerp(1.1, 1.35, k), hz); }
    else { const k = smooth((t - FIN.boom) / 0.8) * mv, q = smooth((t - FIN.shades) / 0.35); p.set(0.35 - 0.4 * (1 - q), lerp(lerp(0.6, 0.85, k), 1.4, q), hz - 3.4 - lerp(lerp(3.0, 3.5, k), 2.25, q) * w); T.set(0.35, lerp(1.6, 1.66, q), hz - 3.4); }
  }
  const finOn = () => !!(S.boss && S.boss.id === 'kage' && S.boss.show > 0), finDawn = () => finOn() ? smooth((S.boss.show - FIN.boom) / 0.5) : 0, finFall = () => finOn() ? Math.max(0, S.boss.show - FIN.boom) : 0;
  // うしろの布団の体を、前に立つボスとして置く
  let was = false;
  function place(f) {
    const b = S.boss; if (S.flip === 1 && b && b.f && !b.mon) { const q = b.f, o = f.g; was = true; const roll = q.in < 1 ? smooth(q.in) : 1, h = b.hurt > 0 ? b.hurt : 0; const hp = hop(q), ts = b.toss > 0 ? Math.sin(b.toss / 0.22 * Math.PI) : 0; o.position.set(inWall(b.x + Math.sin(b.t * 60) * h * 0.2, 3.4 * q.sx * 0.92), q.y, -(S.z + b.dist)); o.rotation.set(0, Math.PI * roll, q.tw + Math.sin(b.t * 2.4) * 0.04); o.scale.set(q.sx * 0.92, q.sy * (1 - 0.6 * hp) * (1 - 0.12 * ts - 0.25 * h), 0.8 + 0.12 * ts); f.crest = q.crest + Math.sin(b.t * 3) * 0.1; f.open = clamp(0.88 + 0.12 * Math.sin(b.t * 2.3) + (b.toss > 0 ? 0.5 : 0), 0, 1); f.lunge = 0; f.low = 0; }
    else if (was) { was = false; f.g.rotation.set(0, 0, 0); f.g.scale.setScalar(1); }
  }
  // うしろからせまる、寝具のなだれ。相手が前にいる間の、うしろの危険。近いほど、画面の下からせり上がる
  const heap = new THREE.Group(), HN = 54, HR = 9, hm = [], HQ = new THREE.Quaternion(), HE = new THREE.Euler(), HM4 = new THREE.Matrix4(), HP = new THREE.Vector3(), HS = new THREE.Vector3(); let hk = -1, ht = 0;
  // なだれのまくらは小さく速いので、近い点をまとめて、面の数をへらした形を使う（スマホでも軽くするため）
  const lite = g => {
    g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), c = Math.max(s.x, s.y, s.z) / 24, p = g.attributes.position, cell = new Map(), rep = new Uint32Array(p.count), out = [], n = g.index ? g.index.count : p.count, at = i => rep[g.index ? g.index.getX(i) : i];
    for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) / c) + '_' + Math.round(p.getY(i) / c) + '_' + Math.round(p.getZ(i) / c); if (!cell.has(k)) cell.set(k, i); rep[i] = cell.get(k); }
    for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), d = at(i + 2); if (a !== b && b !== d && a !== d) out.push(a, b, d); }
    if (out.length > n * 0.7) return g; const q = new THREE.BufferGeometry(); for (const k in g.attributes) if (k !== 'normal') q.setAttribute(k, g.attributes[k]); q.setIndex(out); q.computeVertexNormals(); return q;
  };
  { const src = models.makura; src.updateMatrixWorld(true); const inv = src.matrixWorld.clone().invert(); src.traverse(m => { if (m.isMesh) { const im = new THREE.InstancedMesh(lite(m.geometry), m.material, HN); im.userData.at = inv.clone().multiply(m.matrixWorld); hm.push(im); } }); hm.push(new THREE.InstancedMesh(geoRoll, cloth, HR)); const tone = new THREE.Color(); for (const m of hm) { if (m.userData.at) for (let i = 0; i < HN; i++) m.setColorAt(i, tone.setHex([0xb9c0d8, 0xd2c7b4, 0x8f9cc4, 0xc7ccda, 0xc98f8a][i % 5])); m.frustumCulled = false; m.castShadow = true; heap.add(m); } heap.visible = false; scene.add(heap); }
  function heapTick(dt, cd, on) {
    if (!on && hk <= -0.5) { hk = -0.5; heap.visible = false; return; }
    const w = on ? clamp((12 - S.gap) / 10.5, 0, 1) + (S.stumble > 0 ? 0.14 : 0) : -0.6; hk += (w - hk) * Math.min(1, dt * (w > hk ? 6 : 2)); ht += dt; heap.visible = true; heap.position.set(0, 0, -S.z + lerp(cd + 0.6, 1.95, hk)); const deep = clamp(cd - 1.5 - lerp(cd + 0.6, 1.95, hk), 1.2, 2.4);   // カメラの目の前には来ない・主人公はかくさない
    const put1 = (i, n, wide, size, sp) => {   // 山の上を前へ転がり、ふちから落ちて、また山の奥へ
      const r = i * 0.6180339 % 1, u = (ht * sp + r) % 1, x = ((i * 0.381966 + 0.13 * Math.floor(ht * sp + r)) % 1 * 2 - 1) * wide, side = Math.abs(x) / 3, top = lerp(0.42, 1.3, side * side), d = deep * (1 - u), y = Math.min(top, d * 0.8) + 0.16 * Math.abs(Math.sin(u * 19 + i));
      HP.set(x, y, d); HE.set(-u * 14 - i, i * 1.7, Math.sin(i * 3 + ht * 3) * 0.5); HS.setScalar(size * Math.min(1, u * 7, (1 - u) * 9 + 0.35)); return HM4.compose(HP, HQ.setFromEuler(HE), HS); };
    hm.forEach((m, q) => { const roll = q === hm.length - 1; for (let i = 0; i < m.count; i++) { const M4 = put1(roll ? i * 5 + 2 : i, m.count, roll ? 2.0 : 2.75, roll ? 0.4 : 0.62 + (i % 4) * 0.08, 0.42 + (roll ? 0.04 : 0)); if (m.userData.at) M4.multiply(m.userData.at); m.setMatrixAt(i, M4); } m.instanceMatrix.needsUpdate = true; });
    if (hk > 0.25 && rnd() < dt * 12) X.burst(W.set((rnd() - 0.5) * 6, 0.5 + rnd(), heap.position.z + 0.5), 0xf4f0ff, 2, 1.6, 1.4, 4, S.speed * 0.5);
  }
  const hidden = b => S.flip > 1 || S.flip === 1 && !!(b && b.stk);
  function off() { X.facing(false); X.foe(false); shadowOff(); closet.visible = corner.visible = stack.visible = false; S.flip = 0; const [s, c] = X.grab(); if (s) { s.visible = c.visible = false; c.rotation.y = 0; } }

  // しまったあと: ふすまの向こうで2回だけあばれて、静かになる
  function lastTick(b, dt) { const t0 = b.dead; b.dead += dt; const t = b.dead, at = s => t0 < s && t >= s; b.run = Math.max(0, 1 - t * 6); closet.visible = true; for (const [s, q] of [[0.75, 1], [1.25, 0.7], [1.62, 0.35]]) if (at(s)) { b.bump = q; snd('boyon', 0, 0.7); snd('poff', 0, 0.6); X.shake(0.3 * q); X.burst(W.set((rnd() - 0.5) * 2, 2, closet.position.z + 0.3), 0xfff0d0, 14, 2, 1.5, 4); } b.bump = Math.max(0, (b.bump || 0) - dt * 5); doors.forEach((d, i) => { d.position.z = (i ? 1 : -1) * 0.06 + 0.1 + b.bump * 0.35; d.rotation.y = (i ? -1 : 1) * b.bump * 0.05; }); return t > 2.5; }

  // ---------------------------------------------------------------- 裏ボス: 8時間寝ていた頃の自分
  function rimPatch(s) { s.uniforms.rimK = rimK; s.fragmentShader = 'uniform float rimK;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float rim = pow(clamp(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.4); totalEmissiveRadiance += vec3(0.4, 0.8, 2.2) * rim * rimK;'); }   // 青い光のふち
  const shade = k => { for (const [m, e] of veil) { m.emissiveIntensity = e * k; } if (veil[1]) { veil[1][0].color.setHex(k < 1 ? 0x0a1024 : 0x35509a); veil[2][0].color.setHex(k < 1 ? 0x5a6488 : 0xe8ecff); } };   // 影を闇にしずめる（1 = いつもの見え方）
  function buildKage(hero, H) {
    const g = new THREE.Group(), c = cloneSkinned(hero); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.visible = true; c.scale.setScalar(1);
    const ink = std({ color: 0x0b0c1c, roughness: 0.5, emissive: 0x1c2670, emissiveIntensity: 1.2 }); ink.onBeforeCompile = rimPatch;
    const A = [], B = []; hero.traverse(o => A.push(o)); c.traverse(o => B.push(o)); A.forEach((o, i) => { const q = B[i]; if (!q) return; for (const k in H) if (H[k] === o) KB[k] = q; KB.map = KB.map || []; if (o !== hero && (o.isBone || o.children.length || !o.isMesh)) KB.map.push([o, q]); if (q.isMesh) { q.material = ink; q.layers.set(0); if (/^acc_/.test(q.name)) q.visible = false; } q.layers && q.layers.set(0); });
    const hd = KB.head; if (hd) { for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8).scale(1.5, 0.75, 0.6), lit({ color: 0xd8f0ff })); e.material.userData.glow = true; e.position.set(sx * 0.031, 0.093, 0.074); hd.add(e); }
      const cap = std({ color: 0x35509a, roughness: 0.9, emissive: 0x101c44 }), wl = std({ color: 0xe8ecff, roughness: 1, emissive: 0x3a4270 }), cp = new THREE.Group(); veil.push([ink, 1.2], [cap, 1], [wl, 1]); put(cp, new THREE.TorusGeometry(0.098, 0.022, 8, 26), wl, 0, 0, 0, Math.PI / 2); put(cp, ball(0.1, 1, 0.75, 1), cap, 0, 0.012, 0); put(cp, new THREE.ConeGeometry(0.066, 0.2, 14), cap, 0.045, 0.115, -0.015, 0, 0, -0.75); put(cp, new THREE.ConeGeometry(0.034, 0.13, 12), cap, 0.132, 0.13, -0.015, 0, 0, -2.1); put(cp, ball(0.034), wl, 0.18, 0.09, -0.015); cp.position.set(0, 0.155, -0.012); cp.rotation.x = -0.16; hd.add(cp); }
    g.add(c); g.userData.c = c; c.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); models.boss_kage = kage = g;
  }
  // 主人公の今の姿を、そのまま写す
  function mimic(hero, b) { const c = kage.userData.c; for (const [a, q] of KB.map) { q.position.copy(a.position); q.quaternion.copy(a.quaternion); } c.rotation.set(hero.rotation.x, b.op ? -hero.rotation.y : hero.rotation.y, b.op ? -hero.rotation.z : hero.rotation.z); c.position.y = 0; }
  MV.mane = {
    first: 'go',
    start(b, m) { b.wd = 6.8; b.op = b.hp >= 2 ? 1 : 0; m.delay = 0.42; b.log = []; m.rows = []; m.nz = S.z + S.speed * 1.9; m.n = 0; X.ring(W.set(S.x, 0, -S.z), b.op ? 0x7ab0ff : 0xff7a9a, 0.4, 5, 0.6); snd('micro'); X.hint(b.op ? 'b_mane' : 'b_mane2'); },
    tick(b, m, dt) {
      b.y = S.y; const step = S.speed * (b.hp >= 2 ? 1.6 : 1.4), t = m.t; b.log.push([t, laneX()]); while (b.log.length > 2 && b.log[1][0] <= t - m.delay) b.log.shift();
      const l = b.op ? 2 - laneX() : b.log[0][1]; b.lane = l; b.tx = LANES[l]; b.x += (b.tx - b.x) * Math.min(1, dt * 22);   // さかさま／少しおくれて、まねをする
      while (m.nz < S.z + S.speed * 4.6) {
        const z = m.nz; m.nz += step; m.n++; const w = b.op ? pickSide() : Math.floor(rnd() * 3), o = [X.addOb('iwa', LANES[w], z)]; if (b.op && m.n % 2 === 0) X.addOb('makura', LANES[2 - w], z); if (b.op && m.n % 3 === 2) X.addOb('makura', LANES[1], z); if (!b.op && m.n % 3 === 0) X.addOb('makura', LANES[(w + 1) % 3], z);
        m.rows.push({ z, w, o });
      }
      for (let i = m.rows.length - 1; i >= 0; i--) { const r = m.rows[i], dz = r.z - (S.z + b.dist); if (r.z < S.z - 4) { m.rows.splice(i, 1); continue; } if (r.done || dz > 0.5) continue; r.done = 1; if (b.lane !== r.w) continue;
        for (const ob of r.o) { ob.done = true; ob.fly = 0.001; ob.vx = (rnd() - 0.5) * 8; } X.burst(W.set(LANES[r.w], 1.4, -r.z), 0xb8b0a4, 44, 6, 5, 8); X.boom(LANES[r.w], 1.2, -r.z, 2.6, 10); snd('boom'); X.shake(0.7); b.stars = 1.3; for (const q of m.rows) if (q !== r && !q.done) for (const ob of q.o) { ob.done = true; ob.fly = 0.001; ob.vx = (ob.x >= 0 ? 1 : -1) * 6; } return end(b, true, 1.5); }
    },
    end() { },
  };
  let lastSide = 0; const pickSide = () => { lastSide = rnd() < 0.72 ? 2 - lastSide : lastSide; return lastSide; };

  // ---------------------------------------------------------------- エンディング: 朝の屋上で、布団を干す
  const E = { g: null, t: 0, hits: 0, sw: 0, puff: 0 };
  function buildEnd() {
    const g = E.g = new THREE.Group(), al = std({ color: 0xc8ccd0, roughness: 0.3, metalness: 0.7 }), base = std({ color: 0x8c8a84, roughness: 0.9 });
    for (const s of [-1, 1]) { put(g, cyl(0.05, 0.05, 3.0, 12), al, s * 2.55, 1.5, 0); put(g, cyl(0.42, 0.5, 0.3, 18), base, s * 2.55, 0.15, 0); put(g, new THREE.TorusGeometry(0.13, 0.03, 6, 16, Math.PI), al, s * 2.55, 3.0, 0, Math.PI, 0, 0); } put(g, cyl(0.055, 0.055, 5.9, 12), std({ color: 0x9ab86a, roughness: 0.5 }), 0, 2.98, 0, 0, 0, Math.PI / 2);
    // 干された布団。前に長く、うしろに短く下がる
    const NX = 34, NY = 30, geo = new THREE.PlaneGeometry(1, 1, NX, NY); E.geo = geo; const q = put(g, geo, cloth, 0, 0, 0); q.frustumCulled = false; E.quilt = q; const edge = put(g, cyl(0.075, 0.075, 3.5, 10), hemM, 0, 0.72, 0.3, 0, 0, Math.PI / 2); E.edge = edge;
    // 目をとじた、ねむそうな顔
    const ft = cv(512, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#2a1410'; c.lineCap = 'round'; c.lineWidth = 17; for (const x of [130, 382]) { c.beginPath(); c.arc(x, 62, 56, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke(); c.lineWidth = 9; for (const a of [0.3, 0.5, 0.7]) { c.beginPath(); c.moveTo(x + Math.cos(a * Math.PI) * 60, 62 + Math.sin(a * Math.PI) * 60); c.lineTo(x + Math.cos(a * Math.PI) * 82, 62 + Math.sin(a * Math.PI) * 80); c.stroke(); } c.lineWidth = 17; } c.lineWidth = 12; c.beginPath(); c.arc(256, 168, 26, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke(); c.fillStyle = 'rgba(255,120,110,0.4)'; for (const x of [66, 446]) { c.beginPath(); c.ellipse(x, 152, 34, 20, 0, 0, TAU); c.fill(); } });
    const fc = put(g, new THREE.PlaneGeometry(2.3, 1.15), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 0, 1.98, 0.22); fc.renderOrder = 4; E.face = fc;
    for (const x of [-1.5, -0.5, 0.5, 1.5]) { const m = std({ color: [0xe8503a, 0x3a8ad8, 0xf0b030, 0x4ab070][Math.round(x + 1.5)], roughness: 0.4 }); for (const z of [-1, 1]) put(g, box(0.1, 0.34, 0.05), m, x, 3.0, z * 0.1, z * 0.12); }
    // 朝日
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.haloTex, color: 0xffe2a8, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); sun.scale.setScalar(150); sun.position.set(-46, 26, -230); g.add(sun); const disc = new THREE.Mesh(new THREE.CircleGeometry(15, 48), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false })); disc.position.set(-46, 26, -232); g.add(disc);
    // 屋上の、小さな物（テーブルとコーヒー）
    const wd = std({ color: 0x8a5a34, roughness: 0.7 }); put(g, cyl(0.5, 0.5, 0.06, 26), wd, 2.45, 0.72, 1.25); put(g, cyl(0.05, 0.05, 0.7, 8), al, 2.45, 0.36, 1.25); put(g, cyl(0.3, 0.34, 0.05, 18), al, 2.45, 0.03, 1.25); const cf = models.coffee.clone(); cf.position.set(2.4, 0.78, 1.25); cf.scale.multiplyScalar(0.8); g.add(cf);
    // 布団たたき
    const bt = E.beater = new THREE.Group(), tk = std({ color: 0xd8a85a, roughness: 0.6 }); put(bt, cyl(0.011, 0.013, 0.46, 8), tk, 0, -0.2, 0); for (const [x, y, r] of [[-0.055, -0.5, 0.06], [0.055, -0.5, 0.06], [0, -0.58, 0.065], [0, -0.46, 0.05]]) put(bt, new THREE.TorusGeometry(r, 0.0095, 6, 20), tk, x, y, 0); bt.visible = false;
    g.visible = false; scene.add(g);
  }
  function endOn(z, trueEnd, H) { dress(); rimK.value = 0.3; const g = E.g; g.position.set(0, 0, -z); g.visible = true; E.t = 0; E.hits = 0; E.sw = 0; E.puff = 0; E.next = 1.5; E.t2 = trueEnd; if (E.beater.parent !== H.elbowR) { H.elbowR.add(E.beater); E.beater.position.set(0, -0.255, 0.01); E.beater.rotation.set(-0.5, 0, 0); } E.beater.visible = true; if (kage) { if (trueEnd) { g.add(kage); const c = kage.userData.c; kage.visible = true; for (const k in KB) if (k !== 'map' && KB[k].rotation) KB[k].rotation.set(0, 0, 0); KB.hips.position.y = H.hipY; KB.armL.rotation.set(0, 0, -0.5); KB.armR.rotation.set(0, 0, 0.5); KB.kneeR.rotation.x = 0.5; KB.legR.rotation.x = -0.5; KB.head.rotation.set(0, 0.5, 0);
    kage.position.set(0.75, 0.16, 1.9); kage.rotation.set(0, 0, 0); kage.scale.setScalar(1); c.position.set(0, 0, 0); c.rotation.set(Math.PI / 2, 0, Math.PI / 2 + 0.12); } } }
  function endOff() { if (!E.g) return; omenOff(); E.g.visible = false; if (E.beater) E.beater.visible = false; if (kage && kage.parent === E.g) E.g.remove(kage); }
  function beat() { if (E.sw > 0.12) return false; E.sw = 0.26; E.hits++; E.did = 0; return true; }
  function endTick(dt) {
    const g = E.g; E.t += dt; if (E.sw > 0) { E.sw -= dt; if (!E.did && E.sw < 0.15) { E.did = 1; E.puff = 1; snd('poff', 0, 1.0 + rnd() * 0.25); snd('futon', 0, 1.7); X.shake(0.1); X.buzz(12); const p = W.set((rnd() - 0.5) * 1.6 + 0.4, 1.2 + rnd() * 0.8, g.position.z + 0.4); X.burst(p, 0xfff4dc, 26, 1.8, 1.4, 0.8); X.burst(p, 0xffffff, 8, 3, 2, 2); } }
    else if (!E.om && (E.next -= dt) <= 0) { E.next = 0.55 + (Math.floor(E.t * 1.3) % 3 === 0 ? 0.9 : 0); if (E.t < (S.ura ? 8 : 5)) beat(); }
    E.puff = Math.max(0, E.puff - dt * 3.2);
    const p = E.geo.attributes.position, NX = 34, NY = 30; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const u = i / NX - 0.5, v = j / NY, s = (v - 0.4) * 4.0, k = j * (NX + 1) + i, wv = 0.05 * Math.sin(u * 9 + E.t * 1.7 + v * 3) * Math.abs(s) * 0.7; let y, z; if (Math.abs(s) < 0.16) { const a = s / 0.16 * Math.PI / 2; y = 3.03 + 0.1 * Math.cos(a); z = 0.13 * Math.sin(a); } else { const q = Math.abs(s) - 0.16; y = 3.03 - q; z = Math.sign(s) * (0.13 + 0.05 * Math.sin(u * 14) * q * 0.6) + wv + (s > 0 ? -E.puff * 0.34 * Math.exp(-u * u * 9 - (q - 1.3) * (q - 1.3)) : 0) + (s < 0 ? -E.puff * 0.34 * Math.exp(-u * u * 9 - (q - 1.3) * (q - 1.3)) : 0); } p.setXYZ(k, u * 3.5, y, z); } p.needsUpdate = true; E.geo.computeVertexNormals();
    E.edge.position.set(0, 0.8, 0.14 + 0.05 * Math.sin(E.t * 1.7)); E.face.position.z = 0.27 - E.puff * 0.22; E.face.scale.y = 1 - E.puff * 0.25; if (E.t2 && kage && kage.visible) { const s = 1 + 0.02 * Math.sin(E.t * 1.8); kage.scale.set(1, s, 1); }
  }
  // しまったあと: 両手で、ふすまをおさえる。静かになったら、手をはなして腰に当てる
  function holdPose(hero, H, b) { const k = smooth(b.dead / 0.2), q = smooth((b.dead - 1.95) / 0.2), h = (b.bump || 0) * 0.12; hero.position.z += h; hero.rotation.set(0.18 * k * (1 - q), 0, 0); H.hips.position.y = H.hipY - 0.03 * (1 - q); H.hips.rotation.set(0, 0, 0); H.body.rotation.set(0.12 * (1 - q), 0, 0); H.head.rotation.set(q ? 0 : 0.15, 0, 0); for (const s of ['L', 'R']) { const o = s === 'L' ? -1 : 1; H['leg' + s].rotation.set((s === 'L' ? -0.35 : 0.3) * (1 - q), 0, o * 0.1); H['knee' + s].rotation.set((s === 'L' ? 0.5 : 0.05) * (1 - q), 0, 0); H['arm' + s].rotation.set(lerp(-1.55, 0.2, q), 0, o * lerp(0.25, 0.75, q)); H['elbow' + s].rotation.set(-0.2, 0, -o * 1.75 * q); } }
  // ---- 裏ボスの気配: 喜ぶ主人公のうしろで、影が一拍おくれてまねをする ----
  const OM = { dark: 1.5, peek: 2.1, stop: 3.95, solo: 5.6, text: 6.3 };   // 秒: 暗くなる・背中から出てくる・主人公が固まる・影が1回だけ余計に動いて止まる・条件の文
  function omenOn(H) { E.om = 1e-6; E.beater.visible = false; E.g.add(kage); kage.visible = false; kage.scale.setScalar(1); kage.rotation.set(0, 0, 0); kage.userData.c.position.set(0, 0, 0); shade(0.1); }
  function omenOff() { if (!E.om) return; E.om = 0; E.beater.visible = E.face.visible = true; rimK.value = 0.3; shade(1); if (kage.parent === E.g) E.g.remove(kage); }
  function omenTick(dt) {   // 進むたびに、出す音と文の合図を返す
    const t0 = E.om; E.om += dt; const at = t => t0 < t && E.om >= t; if (E.om < OM.stop) for (let i = 0; i < 5; i++) if (at(0.1 + i * 0.85)) snd('jump', 0, 1);
    if (at(OM.peek)) snd('yawn', 0, 0.55); if (at(OM.stop + 0.15) || at(OM.stop + 1.0)) snd('heart', 0.9); if (at(OM.text)) snd('boom', 0, 0.6);
    return E.om >= OM.text ? 2 : E.om >= OM.dark ? 1 : 0;
  }
  const omenDark = () => E.om ? smooth(clamp((E.om - OM.dark) / 0.7, 0, 1)) : 0;
  function banzai(H, t, end) {   // t 秒めの、ばんざい。end をすぎたら、だんだん手を下ろして固まる
    const q = smooth(clamp((t - end) / 0.35, 0, 1)), c = t < 0 ? 0 : (Math.min(t, end) % 0.85) / 0.85, up = Math.sin(clamp(c / 0.7, 0, 1) * Math.PI) * (1 - q), a = lerp(0.35, 2.75, smooth(clamp(up * 1.5, 0, 1)));
    H.hips.position.y = H.hipY + up * 0.3 - (c > 0.7 ? Math.sin((c - 0.7) / 0.3 * Math.PI) * 0.06 * (1 - q) : 0); H.hips.rotation.set(0, 0, 0); H.body.rotation.set(-0.12 * up, 0, 0); H.head.rotation.set(-0.22 * up, 0, 0);
    for (const s of ['L', 'R']) { const o = s === 'L' ? -1 : 1; H['arm' + s].rotation.set(0, 0, o * a); H['elbow' + s].rotation.set(0, 0, o * 0.2); H['leg' + s].rotation.set(-0.35 * up, 0, o * (0.12 + 0.2 * up)); H['knee' + s].rotation.set(0.75 * up, 0, 0); }
  }
  function omenPose(hero, H) {
    const t = E.om, z = E.g.position.z, last = t >= OM.text, k = smooth(clamp((t - OM.peek) / 0.9, 0, 1)); kage.visible = t > OM.peek;
    if (kage.visible) { rimK.value = last ? 0.6 : 0.2 + 0.4 * k; E.face.visible = !last; banzai(H, t - 0.42, OM.solo - 0.42); if (last) H.head.rotation.set(0.05, 0, 0.42 * smooth(clamp((t - OM.text - 0.7) / 1.6, 0, 1))); for (const [a, q] of KB.map) { q.position.copy(a.position); q.quaternion.copy(a.quaternion); } kage.userData.c.rotation.set(0, Math.PI, 0); kage.position.set(last ? 0 : lerp(0.42, -0.72, k), 0, last ? 1.5 : 1.35); }
    hero.visible = !last; hero.scale.setScalar(1); hero.position.set(0.38, 0, z + 2.7); hero.rotation.set(0, Math.PI, 0); banzai(H, t, OM.stop);
    const q = smooth(clamp((t - OM.stop - 0.5) / 0.5, 0, 1)); H.head.rotation.y += 0.55 * q; H.body.rotation.y += 0.12 * q;
  }
  function omenCam(P, T, hz, tall, hw) { const t = E.om, last = t >= OM.text, d = last ? clamp(0.95 / hw, 2.5, 3.6) : clamp(1.3 / hw, 3.0, 4.6) - 0.35 * smooth(clamp((t - OM.dark) / 4, 0, 1)); P.set(last ? 0 : -0.1, last ? 1.2 : 1.3, hz + (last ? 1.5 : 2.7) + d); T.set(last ? 0 : -0.1, last ? (tall ? 1.55 : 1.5) : 1.3, hz + 1); }
  // 主人公が、布団をたたく姿
  function endPose(hero, H, applyPose) { if (E.om) return omenPose(hero, H); const g = E.g, k = E.sw > 0 ? E.sw / 0.26 : 0, sw = E.sw > 0.15 ? smooth((0.26 - E.sw) / 0.11) : smooth(E.sw / 0.15); hero.visible = true; hero.scale.setScalar(1); hero.position.set(1.72, 0, g.position.z + 0.72); hero.rotation.set(0, Math.PI / 2 + 0.12, 0); H.hips.position.y = H.hipY; H.hips.rotation.set(0, 0, 0); H.body.rotation.set(0.06, -0.5 * sw + 0.25 * k, 0); H.head.rotation.set(-0.05, 0.45 + 0.35 * Math.sin(E.t * 0.7), 0); for (const s of ['L', 'R']) { const q = s === 'L' ? -1 : 1; H['leg' + s].rotation.set(0, 0, q * 0.14); H['knee' + s].rotation.set(0.04, 0, 0); } H.armL.rotation.set(0.2, 0, -0.75); H.elbowL.rotation.set(-0.2, 0, 1.75); H.armR.rotation.set(lerp(-1.5, -1.05, sw) - (E.sw > 0.15 ? 0 : 0.2 * k), 0, 0.25); H.elbowR.rotation.set(lerp(-1.5, -0.35, sw), 0, 0); }

  return { tools: [corner], heapTick, struck: () => E.puff > 0.85, FIN, finTick, finPose, finCam, finOn, finDawn, finFall, JI, jiriK, FORMS, shadowOn, shadowOff, facePose, faceCam, sizeUp, pre, kageIn, place, placeMon, unplace, hidden, off, flipIn, lastTick, closet, stack, buildKage, mimic, buildEnd, endOn, endOff, endTick, endPose, holdPose, omenOn, omenOff, omenTick, omenDark, omenCam, beat, E, get kage() { return kage; }, doorAt };
}
