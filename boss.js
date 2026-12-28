// ホリダッシュ：ボスの形と、戦い方（技）
// ボスは1体ごとに戦い方がちがう。戦い方は「技」という部品に分けてあり、塔のてっぺんの大王は king.js（塔で選んだ力をうばって使う）
//   mash=連打で静電気 / gust=いびきの突風 / charge=突進をかべへ / notes=光った順にふむ / shuffle=本物さがし / rope=なわとび / shoot=空中戦 / lids=まぶた
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFinal } from './final.js?v=171';
import { makeKing } from './king.js?v=171';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function makeBoss(X) {
  const { S, CFG, scene, models, LANES, haloTex } = X, rnd = Math.random, snd = (...a) => window.SND && window.SND.play(...a);
  const std = o => new THREE.MeshStandardMaterial(o), lit = o => new THREE.MeshBasicMaterial(o);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 24, 16).scale(sx, sy, sz), cyl = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n);
  const put = (grp, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = !mat.isMeshBasicMaterial && !mat.transparent; m.receiveShadow = true; grp.add(m); return m; };
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  // 毛並み: 楕円の面に、寝かせた毛の束をたくさん生やす
  const fur = (r, sx, sy, sz, n, len, seed = 7) => { let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, k = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * k, y, Math.sin(a) * k), p = d.clone().multiply(V3(r * sx, r * sy, r * sz)); d.y -= 0.75; d.x += (R() - 0.5) * 0.5; d.normalize(); q.setFromUnitVectors(up, d); const g = new THREE.ConeGeometry(len * 0.34, len * (0.8 + R() * 0.5), 4); g.translate(0, len * 0.3, 0); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); out.push(g); }
    return mergeGeometries(out, false); };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), W = V3(0, 0, 0), W2 = V3(0, 0, 0);

  // ================================================================ 形
  { // いびきグマ: ナイトキャップをかぶって、座ったまま眠っている
    const g = new THREE.Group(), br = std({ color: 0x5b3a22, roughness: 1 }), br2 = std({ color: 0x6d4629, roughness: 1 }), cream = std({ color: 0xc9a878, roughness: 1 }), dark = std({ color: 0x17100c, roughness: 0.35 }), cap = std({ color: 0x2c4a9a, roughness: 0.9 }), white = std({ color: 0xf0ead8, roughness: 1 });
    const body = new THREE.Group(); g.add(body); g.userData.belly = body;
    put(body, ball(1.25, 1.08, 1, 0.92), br, 0, 1.25, 0); put(body, fur(1.25, 1.08, 1, 0.92, 520, 0.26), br2, 0, 1.25, 0); put(body, ball(0.86, 1, 1.02, 0.5), cream, 0, 1.2, 0.76);
    const hd = new THREE.Group(); hd.position.set(0, 2.72, 0.2); g.add(hd); g.userData.head = hd;
    put(hd, ball(0.86, 1.08, 0.92, 0.95), br, 0, 0, 0); put(hd, fur(0.86, 1.08, 0.92, 0.95, 380, 0.2, 11), br2, 0, 0, 0); put(hd, ball(0.44, 1.1, 0.78, 0.8), cream, 0, -0.2, 0.68); put(hd, ball(0.17, 1.25, 0.85, 0.8), dark, 0, 0.06, 1.0);
    for (const sx of [-1, 1]) { put(hd, ball(0.3, 1, 1, 0.55), br, sx * 0.74, 0.62, -0.05); put(hd, ball(0.18, 1, 1, 0.4), cream, sx * 0.74, 0.62, 0.13); put(hd, new THREE.TorusGeometry(0.17, 0.035, 8, 18, Math.PI), dark, sx * 0.4, 0.16, 0.76, 0.1, sx * 0.4, Math.PI); put(hd, box(0.34, 0.07, 0.06), dark, sx * 0.42, 0.4, 0.74, 0, sx * 0.4, -sx * 0.25); }
    g.userData.mouth = put(hd, ball(0.24, 1.1, 0.8, 0.5), std({ color: 0x4a1218, roughness: 0.6 }), 0, -0.44, 0.88); for (const sx of [-1, 1]) put(hd, new THREE.ConeGeometry(0.05, 0.13, 6), white, sx * 0.13, -0.34, 1.0, Math.PI);
    const hat = put(hd, new THREE.ConeGeometry(0.66, 1.35, 20), cap, 0.12, 1.12, -0.06, 0, 0, -0.22); for (let i = 0; i < 3; i++) put(hd, new THREE.TorusGeometry(0.5 - i * 0.14, 0.035, 6, 24), white, 0.06 + i * 0.07, 0.86 + i * 0.29, -0.06, Math.PI / 2, 0.22, 0); put(hd, new THREE.TorusGeometry(0.62, 0.15, 10, 26), white, 0, 0.58, -0.02, Math.PI / 2 - 0.05, 0.1, 0); put(hd, ball(0.2), white, 0.3, 1.8, -0.06); hat.castShadow = true;
    for (const sx of [-1, 1]) { put(g, ball(0.42, 0.85, 1.7, 0.9), br, sx * 1.22, 1.35, 0.3, -0.35, 0, sx * 0.45); put(g, ball(0.34), br2, sx * 1.35, 0.62, 0.75); put(g, ball(0.48, 0.9, 0.9, 1.35), br, sx * 0.85, 0.42, 0.95); put(g, ball(0.34, 1, 1.05, 0.35), cream, sx * 0.88, 0.46, 1.52); for (let i = 0; i < 3; i++) put(g, ball(0.08, 1, 1, 0.5), dark, sx * 0.88 + (i - 1) * 0.18, 0.76, 1.52); }
    models.boss_kuma = g; }
  { // 子守唄オルゴール: ふたの開いた木の箱。引き出しが口、つまみが目
    const g = new THREE.Group(), wood = std({ color: 0x6a2a1c, roughness: 0.32, metalness: 0.05 }), wood2 = std({ color: 0x3f150e, roughness: 0.35 }), gold = std({ color: 0xe0b04a, roughness: 0.25, metalness: 0.9, emissive: 0x2a1a00 }), velvet = std({ color: 0x5a1238, roughness: 1 }), steel = std({ color: 0xc8d0da, roughness: 0.25, metalness: 0.9 });
    const inlay = cv(512, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7d3320'); gr.addColorStop(1, '#4e1a10'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = '#e0b04a'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 2.5; c.strokeRect(26, 26, w - 52, h - 52); for (const [x, y, k] of [[60, 60, 1], [452, 60, -1], [60, 196, 1], [452, 196, -1]]) { c.beginPath(); for (let a = 0; a < 13; a += 0.2) { const r = 2 + a * 1.9; c.lineTo(x + Math.cos(a * k) * r, y + Math.sin(a) * r); } c.stroke(); } });
    put(g, box(3.0, 1.35, 1.9), wood, 0, 0.98, 0); put(g, new THREE.PlaneGeometry(2.9, 1.25), std({ map: inlay, roughness: 0.35 }), 0, 0.98, 0.956); put(g, box(3.2, 0.16, 2.1), wood2, 0, 0.26, 0); put(g, box(3.16, 0.12, 2.06), wood2, 0, 1.68, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, ball(0.17), gold, sx * 1.4, 0.13, sz * 0.88);
    for (const sx of [-1, 1]) { put(g, cyl(0.27, 0.27, 0.1, 28), gold, sx * 0.72, 1.22, 0.98, Math.PI / 2); put(g, ball(0.2, 1, 1, 0.5), lit({ color: 0xf6ecd2 }), sx * 0.72, 1.22, 1.02); put(g, ball(0.1, 1, 1, 0.5), std({ color: 0x1a0c10, roughness: 0.3 }), sx * 0.7, 1.19, 1.11); put(g, box(0.62, 0.15, 0.14), wood2, sx * 0.72, 1.44, 1.04, 0, 0, -sx * 0.32); }
    const dr = new THREE.Group(); put(dr, box(1.5, 0.36, 0.5), wood2, 0, 0, 0); put(dr, box(1.36, 0.1, 0.42), velvet, 0, 0.15, 0.02); for (let i = 0; i < 7; i++) put(dr, box(0.13, 0.13, 0.05), steel, -0.54 + i * 0.18, 0.2, 0.25); dr.position.set(0, 0.62, 0.84); g.add(dr); g.userData.drawer = dr;
    const lid = new THREE.Group(); put(lid, box(3.1, 1.75, 0.14), wood, 0, 0.88, 0); put(lid, new THREE.PlaneGeometry(2.6, 1.3), std({ color: 0xaac4e8, roughness: 0.05, metalness: 0.95, emissive: 0x16305a }), 0, 0.88, 0.08); for (const [w, h, x, y] of [[2.76, 0.08, 0, 1.56], [2.76, 0.08, 0, 0.2], [0.08, 1.4, -1.36, 0.88], [0.08, 1.4, 1.36, 0.88]]) put(lid, box(w, h, 0.06), gold, x, y, 0.09); lid.position.set(0, 1.74, -0.9); lid.rotation.x = -0.22; g.add(lid);
    const drum = new THREE.Group(); put(drum, cyl(0.24, 0.24, 1.7, 26), gold, 0, 0, 0, 0, 0, Math.PI / 2); { const pins = []; for (let i = 0; i < 90; i++) { const a = i * 2.4, q = box(0.03, 0.06, 0.03); q.translate(0, 0.26, 0); q.rotateX(a); q.translate(-0.8 + (i * 0.137 % 1.6), 0, 0); pins.push(q); } put(drum, mergeGeometries(pins, false), steel, 0, 0, 0); } drum.position.set(0, 1.86, 0.3); g.add(drum); g.userData.drum = drum;
    { const teeth = []; for (let i = 0; i < 17; i++) { const q = box(0.07, 0.03, 0.42); q.translate(-0.8 + i * 0.1, 0, 0); teeth.push(q); } put(g, mergeGeometries(teeth, false), steel, 0, 1.92, 0.74); }
    const d = new THREE.Group(); put(d, cyl(0.32, 0.38, 0.1), gold, 0, 0, 0); const rob = std({ color: 0xf2dfe8, roughness: 0.8 }), skin = std({ color: 0xf5efe6, roughness: 0.6 }); put(d, new THREE.ConeGeometry(0.42, 0.62, 22), rob, 0, 0.36, 0); put(d, cyl(0.1, 0.14, 0.3), rob, 0, 0.75, 0); put(d, ball(0.17), skin, 0, 1.02, 0); for (const sx of [-1, 1]) { put(d, ball(0.06, 0.7, 3.2, 0.6), skin, sx * 0.09, 1.3, 0, 0, 0, -sx * 0.15); put(d, cyl(0.035, 0.03, 0.5, 8), skin, sx * 0.24, 0.98, 0, 0, 0, -sx * 0.7); } d.position.set(0, 1.8, -0.42); d.scale.setScalar(1.15); g.add(d); g.userData.dancer = d;
    { const key = new THREE.Group(); put(key, cyl(0.05, 0.05, 0.5, 8), gold, 0.25, 0, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) put(key, new THREE.TorusGeometry(0.2, 0.06, 8, 18), gold, 0.62, s * 0.2, 0, 0, 0, 0); key.position.set(1.5, 0.95, 0); g.add(key); g.userData.key = key; }
    models.boss_orgel = g; }
  { // 夢くいバク: 前が黒く、背中が白い。体に、渦をまく夢の模様
    const g = new THREE.Group(), skinT = cv(512, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f0eaff'); gr.addColorStop(0.5, '#c9b8f4'); gr.addColorStop(1, '#8f7ad8'); c.fillStyle = gr; c.fillRect(0, 0, w, h); let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 16; i++) { const x = R() * w, y = R() * h, r0 = 16 + R() * 22; c.strokeStyle = ['#ff8ad0', '#6ad8ff', '#ffe27a', '#7a5ae0'][i % 4]; c.lineWidth = 5; c.beginPath(); for (let a = 0; a < 11; a += 0.25) c.lineTo(x + Math.cos(a) * r0 * a / 11, y + Math.sin(a) * r0 * a / 11); c.stroke(); } });
    const bk = std({ color: 0x1b1630, roughness: 0.55 }), wh = std({ map: skinT, roughness: 0.7, emissive: 0x3a2a7a, emissiveMap: skinT, emissiveIntensity: 0.35 }), pink = std({ color: 0xf08ab8, roughness: 0.6 });
    put(g, ball(1.12, 1.02, 0.95, 1.3), wh, 0, 1.55, -0.5); put(g, ball(0.98, 1.03, 0.95, 0.9), bk, 0, 1.6, 0.35);
    const hd = new THREE.Group(); hd.position.set(0, 2.2, 0.95); g.add(hd); g.userData.head = hd; put(hd, ball(0.72, 1, 0.92, 1), bk, 0, 0, 0);
    const pts = [[0, -0.05, 0.45], [0, -0.1, 0.95], [0, -0.42, 1.32], [0, -0.82, 1.34], [0, -1.0, 1.1]].map(p => V3(...p)), cu = new THREE.CatmullRomCurve3(pts); put(hd, new THREE.TubeGeometry(cu, 26, 0.3, 14), bk, 0, 0, 0); for (let i = 1; i < 8; i++) { const p = cu.getPoint(i / 8), t = cu.getTangent(i / 8), r = put(hd, new THREE.TorusGeometry(0.3, 0.022, 6, 20), std({ color: 0x3b3166, roughness: 0.6 }), p.x, p.y, p.z); r.quaternion.setFromUnitVectors(V3(0, 0, 1), t); } put(hd, ball(0.31, 1, 0.6, 1), pink, 0, -1.02, 1.08, 0.7);
    for (const sx of [-1, 1]) { put(hd, ball(0.24, 1, 1, 0.45), bk, sx * 0.52, 0.62, -0.12, 0, 0, -sx * 0.4); put(hd, ball(0.13, 1, 1, 0.4), pink, sx * 0.53, 0.63, 0.0, 0, 0, -sx * 0.4); put(hd, ball(0.19, 1, 1.1, 0.5), lit({ color: 0xfff6c8 }), sx * 0.36, 0.2, 0.55, 0, sx * 0.4); put(hd, ball(0.1, 0.55, 1.3, 0.5), std({ color: 0x7a2ad0, roughness: 0.3 }), sx * 0.35, 0.19, 0.65); put(hd, ball(0.21, 1.05, 0.62, 0.55), bk, sx * 0.37, 0.33, 0.55, 0, sx * 0.4, -sx * 0.3);
      for (const z of [0.55, -1.15]) { put(g, cyl(0.3, 0.26, 0.85), bk, sx * 0.62, 0.45, z); for (let i = 0; i < 3; i++) put(g, ball(0.1, 1, 0.7, 1), pink, sx * 0.62 + (i - 1) * 0.17, 0.08, z + 0.2); } }
    put(g, ball(0.16, 0.7, 1.4, 0.7), wh, 0, 1.75, -2.0, 0.5); models.boss_baku = g; }
  { // 眠気の大王: 重ねた布団のマント、羊毛のえり、月の冠。落ちかけた、重いまぶた
    const g = new THREE.Group(), cloak = cv(512, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a1a5e'); gr.addColorStop(1, '#120a30'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,214,110,0.55)'; c.lineWidth = 3; for (let r = 0; r < 9; r++) for (let i = 0; i < 9; i++) { const x = i * 64 + (r % 2) * 32, y = r * 64; for (const q of [30, 20, 10]) { c.beginPath(); c.arc(x, y + 32, q, Math.PI, TAU); c.stroke(); } } let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { c.fillStyle = 'rgba(255,240,180,' + (0.4 + R() * 0.6) + ')'; c.beginPath(); c.arc(R() * w, R() * h, 1.5 + R() * 2.5, 0, TAU); c.fill(); } }); cloak.wrapS = THREE.RepeatWrapping; cloak.repeat.set(3, 1);
    const cl = std({ map: cloak, roughness: 0.8, emissive: 0x2a1a6a, emissiveIntensity: 0.35, side: THREE.DoubleSide }), wool = std({ color: 0xe9e2f4, roughness: 1 }), face = std({ color: 0x54428f, roughness: 0.7 }), lidM = std({ color: 0x3a2b6e, roughness: 0.7 }), gold = std({ color: 0xf0c040, roughness: 0.22, metalness: 0.9, emissive: 0x4a3200 }), red = std({ color: 0x8a1a34, roughness: 0.9 });
    const prof = [[1.95, 0], [2.02, 0.12], [1.72, 0.5], [1.78, 0.62], [1.46, 1.15], [1.52, 1.27], [1.16, 1.85], [1.2, 1.96], [0.82, 2.55], [0.5, 2.8]].map(p => new THREE.Vector2(...p)), geo = new THREE.LatheGeometry(prof, 44); { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i), a = Math.atan2(z, x), k = 1 + 0.07 * Math.sin(a * 11) * (1 - y / 3); P.setX(i, x * k); P.setZ(i, z * k); } geo.computeVertexNormals(); }
    put(g, geo, cl, 0, 0, 0); put(g, box(0.66, 2.3, 0.1), red, 0, 1.2, 1.42, -0.42); for (let i = 0; i < 4; i++) put(g, ball(0.1), gold, 0, 0.55 + i * 0.5, 1.78 - i * 0.22);
    for (let i = 0; i < 15; i++) { const a = i / 15 * TAU; put(g, ball(0.36, 1, 0.85, 1), wool, Math.cos(a) * 0.95, 2.62 + (i % 2) * 0.1, Math.sin(a) * 0.85); }
    const hd = new THREE.Group(); hd.position.set(0, 3.42, 0.12); g.add(hd); g.userData.head = hd; put(hd, ball(0.98, 1.08, 0.92, 0.9), face, 0, 0, 0); put(hd, ball(0.2, 1.25, 0.9, 1), face, 0, -0.08, 0.9);
    const lids = []; for (const sx of [-1, 1]) { put(hd, ball(0.32, 1.1, 1, 0.5), lit({ color: 0xf4ecc8 }), sx * 0.42, 0.14, 0.68, 0, sx * 0.35); put(hd, ball(0.15, 1, 1, 0.5), lit({ color: 0xff3a6a }), sx * 0.42, 0.06, 0.83, 0, sx * 0.35); put(hd, ball(0.07, 1, 1, 0.5), std({ color: 0x0c0618 }), sx * 0.42, 0.06, 0.89, 0, sx * 0.35);
      const l = new THREE.Group(); put(l, new THREE.SphereGeometry(0.36, 22, 12, 0, TAU, 0, Math.PI / 2).scale(1.1, 1, 0.62), lidM, 0, 0, 0); put(l, new THREE.TorusGeometry(0.37, 0.04, 6, 20).scale(1.08, 0.62, 1), std({ color: 0x1c1340 }), 0, 0, 0, Math.PI / 2); l.position.set(sx * 0.42, 0.16, 0.66); l.rotation.set(0.42, sx * 0.35, -sx * 0.18); hd.add(l); lids.push(l);
      put(hd, box(0.7, 0.16, 0.16), wool, sx * 0.45, 0.62, 0.68, 0, sx * 0.3, -sx * 0.4); }
    g.userData.lids = lids; const mo = put(hd, ball(0.32, 1.35, 0.62, 0.5), std({ color: 0x1a0618, roughness: 0.6 }), 0, -0.46, 0.72); g.userData.mouth = mo;
    for (let i = 0; i < 11; i++) { const u = i / 10 * 2 - 1; put(hd, ball(0.24, 0.95, 1.2 + (1 - u * u) * 1.3, 0.8), wool, u * 0.68, -0.72 - (1 - u * u) * 0.3, 0.42 + (1 - u * u) * 0.26); }
    const cr = new THREE.Group(); put(cr, cyl(0.86, 0.76, 0.34, 28), gold, 0, 0, 0); put(cr, new THREE.TorusGeometry(0.8, 0.12, 8, 28), red, 0, -0.16, 0, Math.PI / 2); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + Math.PI / 2; put(cr, new THREE.ConeGeometry(0.15, i ? 0.55 : 0.2, 8), gold, Math.cos(a) * 0.76, 0.42, Math.sin(a) * 0.76); put(cr, ball(0.09), lit({ color: i % 2 ? 0x7ad8ff : 0xff5a8a }), Math.cos(a) * 0.85, 0.02, Math.sin(a) * 0.85); } { const sh = new THREE.Shape(); sh.absarc(0, 0, 0.4, -Math.PI * 0.62, Math.PI * 0.62, false); sh.absarc(0.24, 0, 0.32, Math.PI * 0.78, -Math.PI * 0.78, true); put(cr, new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, curveSegments: 24 }), lit({ color: 0xfff0a0 }), 0, 0.72, 0.68, 0, 0, Math.PI * 0.5); } cr.position.set(0, 0.86, -0.05); hd.add(cr);
    for (const sx of [-1, 1]) { const ar = new THREE.Group(); put(ar, new THREE.ConeGeometry(0.62, 1.7, 22, 1, true), cl, 0, -0.75, 0); put(ar, new THREE.TorusGeometry(0.6, 0.14, 8, 22), wool, 0, -1.55, 0, Math.PI / 2); put(ar, ball(0.36, 1, 1.05, 0.9), face, 0, -1.75, 0); for (let i = 0; i < 4; i++) put(ar, ball(0.13, 0.8, 1.5, 0.8), face, -0.24 + i * 0.16, -2.08, 0.08); ar.position.set(sx * 1.05, 2.45, 0.1); ar.rotation.set(-0.5, 0, sx * 0.85); g.add(ar); g.userData[sx < 0 ? 'armL' : 'armR'] = ar; }
    models.boss_king = g; }
  // 突進をぶつける、石のかべ
  { const g = new THREE.Group(), T = cv(256, 256, (c, w, h) => { c.fillStyle = '#3c3a40'; c.fillRect(0, 0, w, h); let s = 3; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let r = 0; r < 5; r++) for (let i = -1; i < 3; i++) { const v = 120 + R() * 60 | 0; c.fillStyle = 'rgb(' + v + ',' + (v - 4) + ',' + (v - 12) + ')'; c.fillRect(i * 100 + (r % 2) * 50 + 3, r * 51 + 3, 94, 45); c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(i * 100 + (r % 2) * 50 + 3, r * 51 + 38, 94, 10); for (let q = 0; q < 14; q++) { c.fillStyle = 'rgba(0,0,0,' + R() * 0.2 + ')'; c.fillRect(i * 100 + (r % 2) * 50 + 3 + R() * 90, r * 51 + 3 + R() * 42, 3, 3); } } });
    put(g, box(1.9, 2.5, 0.9), std({ map: T, roughness: 0.95, bumpMap: T, bumpScale: 3 }), 0, 1.25, 0); put(g, box(2.06, 0.22, 1.06), std({ color: 0x8a8680, roughness: 0.9 }), 0, 2.58, 0); put(g, new THREE.TorusGeometry(0.62, 0.09, 8, 28), lit({ color: 0xff4a2a }), 0, 1.35, 0.47); put(g, new THREE.TorusGeometry(0.3, 0.08, 8, 24), lit({ color: 0xff4a2a }), 0, 1.35, 0.47); models.iwa = g; }
  // 突風をしのぐ、石の柱。と、すぐ飛ばされる障子
  { const g = new THREE.Group(), st = std({ color: 0x9a968c, roughness: 0.95 }), st2 = std({ color: 0x6e6a64, roughness: 0.95 }); put(g, box(1.95, 0.4, 0.9), st2, 0, 0.2, 0); put(g, box(1.65, 2.0, 0.66), st, 0, 1.4, 0); put(g, box(2.0, 0.34, 0.95), st2, 0, 2.55, 0); for (const y of [0.75, 1.4, 2.05]) put(g, box(1.69, 0.06, 0.7), st2, 0, y, 0); models.hashira = g; }
  { const g = new THREE.Group(), wd = std({ color: 0x5a3820, roughness: 0.7 }), pa = std({ color: 0xf4ecd8, roughness: 1, emissive: 0x6a5a3a, emissiveIntensity: 0.5, side: THREE.DoubleSide }); put(g, new THREE.PlaneGeometry(1.7, 2.3), pa, 0, 1.2, 0); for (const x of [-0.85, -0.28, 0.28, 0.85]) put(g, box(0.06, 2.4, 0.07), wd, x, 1.2, 0); for (let i = 0; i < 6; i++) put(g, box(1.76, 0.05, 0.07), wd, 0, 0.05 + i * 0.46, 0); models.shojiban = g; }
  const NAMES = ['kuma', 'orgel', 'baku', 'king'];

  const copyOf = o => { const u = o.userData; o.userData = {}; const c = o.clone(); o.userData = u; return c; };   // 部品の控え（userData）は写さない

  // ================================================================ 技で使う物（1回だけ作って、使い回す）
  // いなずま
  const boltG = new THREE.BufferGeometry(), BN = 13, boltP = new Float32Array(BN * 4 * 3 * 3); boltG.setAttribute('position', new THREE.BufferAttribute(boltP, 3)); { const ix = []; for (let k = 0; k < 3; k++) for (let i = 0; i < BN - 1; i++) { const a = (k * BN + i) * 4; ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4, a + 2, a + 3, a + 6, a + 3, a + 7, a + 6); } boltG.setIndex(ix); }
  const boltM = new THREE.Mesh(boltG, new THREE.MeshBasicMaterial({ color: 0xdff2ff, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); boltM.material.userData.glow = true; boltM.frustumCulled = false; boltM.visible = false; scene.add(boltM);
  function bolt(a, b, w = 0.12, wild = 0.7) {
    for (let k = 0; k < 3; k++) for (let i = 0; i < BN; i++) { const t = i / (BN - 1), e = Math.sin(t * Math.PI) * wild, x = lerp(a.x, b.x, t) + (rnd() - 0.5) * 2 * e, y = lerp(a.y, b.y, t) + (rnd() - 0.5) * 2 * e, z = lerp(a.z, b.z, t), q = w * (k ? 0.45 : 1), j = (k * BN + i) * 12; boltP.set([x - q, y, z, x + q, y, z, x, y - q, z, x, y + q, z], j); }
    boltG.attributes.position.needsUpdate = true; boltM.visible = true;
  }
  // 道の上の、光る板（突進の道すじ・ふむ板）
  const NOTE_COL = [0xff5a7a, 0xffd34a, 0x4ac8ff];
  const tileT = cv(128, 128, (c, w) => { c.clearRect(0, 0, w, w); const gr = c.createRadialGradient(64, 64, 6, 64, 64, 86); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0.35)'); c.fillStyle = gr; c.beginPath(); c.roundRect(8, 8, 112, 112, 18); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 7; c.stroke(); c.fillStyle = 'rgba(20,10,40,0.75)'; c.beginPath(); c.ellipse(52, 86, 15, 11, -0.35, 0, TAU); c.fill(); c.fillRect(62, 36, 6, 50); c.beginPath(); c.moveTo(62, 36); c.quadraticCurveTo(88, 42, 86, 64); c.quadraticCurveTo(80, 50, 62, 52); c.fill(); });
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const tile = (lane, sz = 1.8) => { const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: tileT, color: NOTE_COL[lane], transparent: true, depthWrite: false, opacity: 0.35 })); m.material.userData.glow = true; m.scale.set(sz, 1, sz); m.position.set(LANES[lane], 0.05, 0); m.renderOrder = 3; return m; };
  const stripT = cv(64, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.clearRect(8, 0, w - 16, h); c.globalAlpha = 0.45; c.fillRect(8, 0, w - 16, h); });
  const strip = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: stripT, color: 0xff3a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); strip.visible = false; strip.scale.set(1.9, 1, 26); scene.add(strip);
  // 風のすじ
  const WN = 46, windG = new THREE.InstancedMesh(box(0.035, 0.035, 2.4), new THREE.MeshBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }), WN), windD = Array.from({ length: WN }, () => ({ x: (rnd() - 0.5) * 8, y: 0.2 + rnd() * 3.4, z: rnd() * 30 })), MX = new THREE.Matrix4(); windG.frustumCulled = false; windG.visible = false; scene.add(windG);
  function wind(dt, v, bz) { windG.visible = true; for (let i = 0; i < WN; i++) { const w = windD[i]; w.z -= v * dt; if (v > 0 ? w.z < -5 : w.z > 28) { w.z = v > 0 ? 28 : -4; w.x = (rnd() - 0.5) * 8; w.y = 0.2 + rnd() * 3.4; } const k = smooth(w.z / 26); MX.makeTranslation(lerp(w.x, bz.x + w.x * 0.1, k), lerp(w.y, 2.4, k), -(S.z + w.z)); windG.setMatrixAt(i, MX); } windG.instanceMatrix.needsUpdate = true; }
  // 鼻ちょうちん
  const bub = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), std({ color: 0xbfe8ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, emissive: 0x4ab0ff, emissiveIntensity: 0.55 })); { const sh = put(bub, ball(0.2, 1, 0.55, 0.3), lit({ color: 0xffffff }), -0.45, 0.5, 0.68, 0, 0, 0.7); sh.castShadow = false; } bub.visible = false; scene.add(bub);
  // なわ（こたつのコード）
  const RP = 28, ropeG = new THREE.BufferGeometry(), RS = 7, ropeP = new Float32Array(RP * RS * 3), ropeNrm = new Float32Array(RP * RS * 3); ropeG.setAttribute('position', new THREE.BufferAttribute(ropeP, 3)); ropeG.setAttribute('normal', new THREE.BufferAttribute(ropeNrm, 3)); { const ix = []; for (let i = 0; i < RP - 1; i++) for (let j = 0; j < RS; j++) { const a = i * RS + j, b = i * RS + (j + 1) % RS; ix.push(a, b, a + RS, b, b + RS, a + RS); } ropeG.setIndex(ix); }
  const rope = new THREE.Mesh(ropeG, std({ color: 0xffb03a, roughness: 0.5, emissive: 0xff7a10, emissiveIntensity: 0.75 })); rope.frustumCulled = false; rope.castShadow = true; rope.visible = false; scene.add(rope);
  function ropeShape(f) { for (let i = 0; i < RP; i++) { f(i / (RP - 1), W); for (let j = 0; j < RS; j++) { const a = j / RS * TAU, c = Math.cos(a), s = Math.sin(a), k = (i * RS + j) * 3; ropeP[k] = W.x; ropeP[k + 1] = W.y + c * 0.075; ropeP[k + 2] = W.z + s * 0.075; ropeNrm[k + 1] = c; ropeNrm[k + 2] = s; } } ropeG.attributes.position.needsUpdate = ropeG.attributes.normal.needsUpdate = true; rope.visible = true; }
  const holders = [-1, 1].map(sx => { const g = new THREE.Group(), m = models.mikan.clone(); m.scale.setScalar(1.15); g.add(m); const hand = std({ color: 0xf6e9d0, roughness: 0.7 }), dark = std({ color: 0x1a1210, roughness: 0.4 }); put(g, ball(0.17), hand, -sx * 0.42, 1.25, 0); put(g, cyl(0.05, 0.05, 0.62, 8), hand, -sx * 0.3, 0.98, 0, 0, 0, sx * 0.4); for (const q of [-1, 1]) { put(g, ball(0.07, 1, 1.3, 0.5), dark, q * 0.16, 0.62, 0.46); } g.visible = false; scene.add(g); return g; });
  const plug = new THREE.Group(); { const wh = std({ color: 0xf6f2e6, roughness: 0.4, emissive: 0x5a4a20 }), me = std({ color: 0xe8d9a0, roughness: 0.2, metalness: 0.9 }); put(plug, box(0.52, 0.62, 0.36), wh, 0, 0, 0); for (const sx of [-1, 1]) put(plug, box(0.07, 0.34, 0.2), me, sx * 0.14, 0.46, 0); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffd060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(2.8); plug.add(h); const r = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 6, 30), lit({ color: 0xffffff })); plug.add(r); plug.userData.ring = r; plug.visible = false; scene.add(plug); }
  // 空中戦の、光の玉
  const SN = 26, shots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1, 3.2), lit({ color: 0xfff3a0 }), SN), shotD = Array.from({ length: SN }, () => ({ on: 0, x: 0, y: 0, d: 0 })); shots.material.userData.glow = true; shots.frustumCulled = false; shots.visible = false; scene.add(shots);
  // 空中戦の、動ける6つの場所。青 = 動ける、黄色 = 光の玉が月に当たる、赤 = 星が飛んでくる（赤い円が輪いっぱいになった時に当たる）
  const cellG = new THREE.Group(), spotBase = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }), spotsF = Array.from({ length: 6 }, () => { const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.9, 48), spotBase()), disc = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40), spotBase()); g.add(ring, disc); g.userData = { ring, disc }; cellG.add(g); return g; }); cellG.visible = false; scene.add(cellG);
  const SPOT_Y = 0.95;   // 輪の中心の高さ（足もとの高さから、体のまん中まで）
  function spots(b, m, dt) {
    cellG.visible = true; const me = laneX() + S.fly.r * 3, d0 = b.dist - 1;
    spotsF.forEach((g, i) => {
      const l = i % 3, r = i > 2 ? 1 : 0, { ring, disc } = g.userData; let k = 0; for (const s of m.stars) if (!s.hit && s.l === l && s.r === r) k = Math.max(k, clamp(1 - (s.d - 0.5) / (d0 - 0.5), 0.02, 1));
      const aim = Math.abs(LANES[l] - b.x) < 1.25; g.position.set(LANES[l], S.fly.rows[r] + SPOT_Y, -(S.z - 0.1)); ring.material.color.setHex(k > 0 ? 0xff3b30 : aim ? 0xffd23e : 0x9fc4ff); ring.material.opacity = k > 0 ? 1 : aim ? 0.95 : i === me ? 0.8 : 0.5;
      g.userData.w = (g.userData.w || 1) + ((i === me ? 1.12 : 1) - (g.userData.w || 1)) * Math.min(1, dt * 14); g.scale.setScalar(g.userData.w); disc.visible = k > 0 || i === me && aim; disc.scale.setScalar(k > 0 ? 0.25 + 0.75 * k : 1); disc.material.color.setHex(k > 0 ? 0xff3b30 : 0xffd23e); disc.material.opacity = k > 0 ? 0.28 + 0.3 * k : 0.09;
    });
  }
  // 目を回した時の、頭の上の星
  const dizzy = new THREE.Group(); for (let i = 0; i < 5; i++) { const m = models.bstar.clone(); m.scale.setScalar(0.3); const w = new THREE.Group(); w.add(m); m.position.y = -0.3; w.position.set(Math.cos(i / 5 * TAU) * 1.2, 0, Math.sin(i / 5 * TAU) * 1.2); dizzy.add(w); } dizzy.visible = false; scene.add(dizzy);
  const TOOLS = [boltM, strip, windG, bub, rope, plug, shots, cellG, dizzy, ...holders];

  // ================================================================ 進め方
  const laneX = () => LANES.indexOf(LANES.reduce((a, x) => Math.abs(x - S.tx) < Math.abs(a - S.tx) ? x : a, LANES[0]));
  const level = b => b.d.all ? 1 : b.d.king ? 2 : Math.min(4, b.max - b.hp + (b.lv || 0));
  const add = (m, o) => { scene.add(o); m.objs.push(o); return o; };
  function clean(m) { for (const o of m.objs) scene.remove(o); m.objs = []; }
  function rest() { for (const o of TOOLS) o.visible = false; S.duel = ''; S.gauge = null; S.lidK = 0; S.fly = null; if (S.play) KG.leave(); }
  function begin(b) { rest(); b.m = null; b.wait = b.d.king ? 2.2 : 1.7; b.wd = null; b.y = 0; b.run = 1; b.place = null; b.list = b.d.moves.slice(); if (b.id === 'futon') FB.flipIn(b); else if (b.id === 'kage') FB.kageIn(b); else if (b.d.king) KG.begin(b); }
  function next(b) { const id = b.d.king || b.d.seq ? b.list[clamp(b.max - b.hp, 0, b.list.length - 1)] : b.list[0]; b.m = { id, t: 0, p: '', pt: 0, objs: [], lv: level(b), n: 0, push: 0, pushT: 0 }; to(b.m, MV[id].first); if (id !== 'steal') X.hint('b_' + id); MV[id].start && MV[id].start(b, b.m); }
  const to = (m, p) => { m.p = p; m.pt = 0; };
  // 技の終わり。hit = 当てた
  function end(b, hit, wait) { const m = b.m; if (!m) return; MV[m.id].end && MV[m.id].end(b, m); clean(m); rest(); b.m = null; b.wd = null; b.y = 0; b.run = 1; b.wait = wait === undefined ? (hit ? 1.3 : 0.8) : wait; if (hit) X.bossHit(); }
  function tick(b, dt) { if (FB.pre(b, dt) || KG.pre(b, dt)) return; if (!b.m) { b.wait -= dt; if (b.wait <= 0) next(b); return; } const m = b.m; m.t += dt; m.pt += dt; MV[m.id].tick(b, m, dt); }
  function stop(b) { if (b && b.m) clean(b.m); if (b) b.m = null; rest(); }
  const heroP = (y = 1.2) => W2.set(S.x, S.y + y, -S.z);
  const power = () => (S.pw && S.pw.mash ? 1.5 : 1);
  // 左右の連打（同じ側を続けて押しても、少ししかたまらない）
  function press(d) {
    const b = S.boss, m = b && b.m; if (S.play) return KG.press(d); if (!m || (S.duel !== 'mash' && S.duel !== 'lids')) return false;
    const alt = d !== m.last; m.last = d; m.n += (alt ? 1 : 0.25) * power(); m.push = d; m.pushT = 1; S.mashNext = -d; X.buzz(8);
    if (m.id === 'mash' || m.id === 'oshi') { X.burst(W.set(S.x + d * 0.6, 1.2 + rnd(), -(S.z + 1.0)), 0x9fdcff, alt ? 7 : 2, 3.4, 2.5, 5); snd('shift', 0, 1.1 + m.n * 0.03); }
    else { m.k = Math.max(0, m.k - 0.062 * (alt ? 1 : 0.25) * power()); snd('shift2', 0, 0.8 + m.n * 0.02); }
    return true;
  }
  // 投げた物が、まだ前に残っていないか（操作を止める技は、全部通りすぎてから始める）
  const clear = () => !S.obs.some(o => !o.done && !o.fly && o.z > S.z - 1.2 && o.z < S.z + S.speed * 7);
  const MV = {};

  // ---- 大まくら: まくらをよけてから、とっ組み合い。左右にこすって、静電気をためる ----
  MV.mash = {
    first: 'throw',
    start(b, m) { m.need = 13 + m.lv * 2; m.n = (b.keep || 0) * m.need; b.wave = b.wave || 0; X.wave(b, m.lv); },
    tick(b, m, dt) {
      if (m.p === 'throw') { X.throwQ(b); if (!b.q.length && !S.ents.length && m.pt > 0.8 && clear()) { to(m, 'close'); snd('whoosh'); } }
      else if (m.p === 'close') { if (m.hx === undefined) { if (!clear()) return; m.hx = LANES[laneX()]; } b.wd = 2.7; b.tx = S.tx = m.hx;   /* 真ん中へは動かさない。ボスのほうが、主人公のいる道へ来る */ if (m.pt > 0.5) { to(m, 'rub'); S.duel = 'mash'; S.mashNext = -1; snd('boyon'); X.shake(0.3); } }
      else if (m.p === 'rub') {
        S.tx = m.hx; m.n = Math.max(0, m.n - dt * 0.7); S.gauge = Math.min(1, m.n / m.need); const k = S.gauge;
        if (rnd() < dt * (6 + k * 34)) { const a = rnd() * TAU; bolt(heroP(1.2 + rnd() * 0.6), W.set(b.x + Math.cos(a) * 1.7, 1.6 + Math.sin(a) * 1.2, -(S.z + b.dist) + 0.8), 0.02 + k * 0.05, 0.35); m.bt = 0.06; } else if ((m.bt -= dt) <= 0) boltM.visible = false;
        if (m.n >= m.need) { b.keep = 0; S.duel = ''; to(m, 'zap'); b.wd = 8; X.flash('good'); X.shake(0.5); snd('boom', 0, 1.5); snd('best', 0, 1.3); }
        else if (m.pt > 5.4 - Math.min(m.lv, 3) * 0.25) { b.keep = Math.min(0.5, k * 0.6); X.hurt(3.0); snd('poff'); return end(b, false, 1.0); }   // 間に合わなくても、ためた分の一部は次に残る
      } else if (m.p === 'zap') { b.dist = Math.max(b.dist, 6); bolt(heroP(2.3), W.set(b.x, 2.0, -(S.z + b.dist) + 0.6), 0.16, 0.9); S.gauge = 1; if (rnd() < dt * 40) X.burst(W.set(b.x, 1.8, -(S.z + b.dist)), 0xbfe8ff, 4, 5, 4, 6); if (m.pt > 0.55) end(b, true); }
    },
  };

  // ---- いびきグマ: 息をすう → 石の柱のかげで突風をしのぐ → 鼻ちょうちんを、とんで割る ----
  MV.gust = {
    first: 'in',
    start(b, m) { b.wd = 13; m.blows = 1 + Math.min(m.lv, 2); MV.gust.setup(b, m); },
    setup(b, m) { for (const c of m.cov || []) if (c.o) scene.remove(c.o); m.in = m.blown ? 1.5 : 2.1; m.safe = Math.floor(rnd() * 3); if (m.safe === laneX()) m.safe = (m.safe + 1 + Math.floor(rnd() * 2)) % 3; const z = S.z + S.speed * m.in + 1.9; m.cov = [0, 1, 2].filter(l => l === m.safe || m.lv >= (l === (m.safe + 1) % 3 ? 1 : 2)).map(l => { const o = add(m, models[l === m.safe ? 'hashira' : 'shojiban'].clone()); o.position.set(LANES[l], 0, -z); return { l, o, z, solid: l === m.safe }; }); snd('yawn', 0, 0.62); },
    tick(b, m, dt) {
      const bz = W2.set(b.x, 0, 0);
      if (m.p === 'in') { b.tx = 0; b.puff = smooth(m.pt / m.in); wind(dt, -26 * b.puff, bz); if (m.pt >= m.in) { to(m, 'blow'); b.run = 0; m.hit = false; m.blown = (m.blown || 0) + 1; X.shake(0.5); snd('roar', 0.5); snd('whoosh', 0, 0.6); for (const c of m.cov) { c.z = S.z + 1.9; c.o.position.z = -c.z; if (!c.solid) { c.v = V3((rnd() - 0.5) * 6, 5, 16); X.burst(W.set(LANES[c.l], 1.2, -c.z), 0xf4ecd8, 16, 4, 3, 5, 6); snd('poff'); } } } }
      else if (m.p === 'blow') {
        b.puff = Math.max(0, 1 - m.pt / 1.35); wind(dt, 52, bz); X.shake(0.12);
        for (const c of m.cov) if (c.v) { c.o.position.addScaledVector(c.v, dt); c.v.y -= 9 * dt; c.o.rotation.x += dt * 9; c.o.rotation.z += dt * 5; if (c.o.position.z > -S.z + 4) c.o.visible = false; } else c.o.position.x = LANES[c.l] + (rnd() - 0.5) * 0.05;
        if (!m.hit && m.pt > 0.3 && m.pt < 1.1 && laneX() !== m.safe) { m.hit = true; X.hurt(3.4); }
        if (m.pt > 1.35) { b.run = 1; windG.visible = false; for (const c of m.cov) { c.gone = true; X.burst(c.o.position.clone().setY(1), 0xcfc8b8, 12, 3, 2, 5); c.o.visible = false; } if (m.blown < m.blows) { to(m, 'in'); MV.gust.setup(b, m); } else { to(m, 'bub'); const l = (laneX() + 1 + Math.floor(rnd() * 2)) % 3; b.tx = LANES[l]; m.bl = l; m.size = 0; snd('snore'); } }
      } else if (m.p === 'bub') {   // 鼻ちょうちんがふくらむ間に、同じ道へ入って、とびこむ
        b.puff = 0; b.wd = m.pt < 0.5 ? 9 : 2.9; m.size = smooth(m.pt / 0.8) * (1 + 0.06 * Math.sin(m.pt * 7)); bub.visible = true; bub.scale.setScalar(0.1 + m.size * 0.78); bub.position.set(b.x + 0.25, 2.55, -(S.z + b.dist) + 1.3 + m.size * 0.75);
        if (m.pt > 0.5 && b.dist < 4.4 && laneX() === m.bl && S.y > 0.75) { X.burst(bub.position, 0xbfe8ff, 40, 5, 4, 7); X.starBurst(bub.position.clone(), 10, 0xffffff, 0.8, 6); snd('boom', 0, 1.9); snd('boyon', 0, 1.3); return end(b, true); }
        if (m.pt > 4.2) { snd('snore'); return end(b, false, 0.5); }
      }
    },
    end(b) { b.puff = 0; b.tx = 0; },
  };

  // ---- ひつじの王: うしろへ回って突進してくる。かべの前まで引きつけて、よける ----
  MV.charge = {
    first: 'leap',
    start(b, m) { m.x = b.x; m.d0 = b.dist; b.place = true; m.tries = 0; snd('sheep', 0, 0.7); },
    tick(b, m, dt) {
      const o = b.o;
      if (m.p === 'leap') { const k = Math.min(1, m.pt / 0.75); b.x = lerp(m.x, S.x, k); b.dist = lerp(m.d0, -8, k); b.py = Math.sin(k * Math.PI) * 6.5; b.ry = Math.PI * smooth(k); if (k >= 1) { to(m, 'aim'); const T = m.T = 3.1 - Math.min(m.lv, 3) * 0.2, z = S.z + S.speed * T, w = Math.floor(rnd() * 3); m.wall = [w]; if (m.lv >= 1) m.wall.push((w + 1 + Math.floor(rnd() * 2)) % 3); m.wz = z; m.ob = m.wall.map(l => X.addOb('iwa', LANES[l], z)); m.lock = -1; m.beat = 0; for (const s of [[], [0.95], [0.72, 1.5]][Math.min(m.lv, 2)]) for (const x of LANES) X.addOb('kedama', x, S.z + S.speed * s);   /* 2回目からは、ねらわれている間に、毛玉の列もとびこえる */ } return; }
      if (m.p === 'aim') {   // T-0.45 秒で主人公に届く。その 0.6 秒前に、ねらいが決まる
        const tHit = m.T - 0.45, tl = tHit - (0.62 - Math.min(m.lv, 3) * 0.04); strip.visible = true;
        if (m.lock < 0) { m.lx = m.lx === undefined ? S.x : m.lx + (S.x - m.lx) * Math.min(1, dt * 12); b.x = m.lx; b.dist = -8; b.py = Math.abs(Math.sin(m.t * 16)) * 0.35; strip.material.color.setHex(0xff3a2a); strip.material.opacity = 0.45 + 0.35 * Math.sin(m.t * (12 + m.pt * 8)); if ((m.beat -= dt) <= 0) { m.beat = 0.3 - m.pt * 0.06; snd('poff', 0, 0.6); X.shake(0.08 + m.pt * 0.05); } if (m.pt >= tl) { m.lock = laneX(); snd('sheep', 0, 0.8); window.UI && window.UI.warn(m.lock, 'sheep'); } }
        else { const k = (m.pt - tl) / (tHit - tl); b.x += (LANES[m.lock] - b.x) * Math.min(1, dt * 18); b.dist = lerp(-8, 0, k); b.py = Math.abs(Math.sin(m.t * 22)) * 0.4; strip.material.color.setHex(0xffe08a); strip.material.opacity = 0.95; if (k >= 1) { to(m, 'pass'); m.bit = Math.abs(S.x - LANES[m.lock]) < 1.3; if (m.bit) { X.hurt(3.6); m.near = 0; } else { X.nearMiss({ x: b.x, z: S.z }, false); } } }
        b.ry = Math.PI; strip.position.set(b.x, 0.06, -(S.z + 6));
      } else if (m.p === 'pass') {
        const v = S.speed / 0.45 * 1.05; b.dist += v * dt * 0.8; b.py = Math.abs(Math.sin(m.t * 22)) * 0.4; b.ry = Math.PI; strip.visible = m.pt < 0.15; const wd = m.wz - S.z;
        if (m.wall.includes(m.lock) && b.dist >= wd - 1.6) {   // かべに激突
          for (const ob of m.ob) if (Math.abs(ob.x - LANES[m.lock]) < 0.5) { ob.done = true; ob.fly = 0.001; ob.vx = (rnd() - 0.5) * 8; } X.burst(W.set(b.x, 1.4, -m.wz), 0xb8b0a4, 44, 6, 5, 8); X.boom(b.x, 1.2, -m.wz, 3.2, 12); snd('boom'); snd('sheep', 0, 1.5); X.shake(0.8); b.stars = 1.6; b.place = false; b.ry = 0; b.py = 0; b.dist = wd; return end(b, !m.bit, m.bit ? 1.0 : 1.8);
        }
        if (b.dist > 26 || m.pt > 1.6) { b.place = false; b.ry = 0; b.py = 0; return end(b, false, 0.5); }
      }
    },
    end(b) { b.place = false; b.ry = 0; b.py = 0; b.tx = b.x = clamp(b.x, -CFG.lane, CFG.lane); },
  };

  // ---- 子守唄オルゴール: 光った道の順番をおぼえて、同じ順にふむ ----
  MV.notes = {
    first: 'show',
    start(b, m) { b.wd = 13; b.tx = 0; const n = [3, 5, 6, 7][Math.min(m.lv, 3)]; m.seq = []; for (let i = 0; i < n; i++) { let l; do l = Math.floor(rnd() * 3); while (i && l === m.seq[i - 1] && (rnd() < 0.75 || m.seq[i - 2] === l)); m.seq.push(l); } m.pan = [0, 1, 2].map(l => add(m, tile(l, 1.9))); m.i = -1; m.beat = 0.62 - Math.min(m.lv, 3) * 0.05; },
    tick(b, m, dt) {
      if (m.p === 'show') {   // お手本
        const u = (m.pt - 0.5) / m.beat, i = Math.floor(u); m.pan.forEach((p, l) => { p.visible = true; p.position.z = -(S.z + 7.5); p.scale.set(1.9, 1, 3.2); const on = i >= 0 && i < m.seq.length && m.seq[i] === l && u - i < 0.72; p.material.opacity = on ? 1 : 0.16; });
        if (i !== m.i && i >= 0 && i < m.seq.length) { m.i = i; b.pick = m.seq[i]; b.toss = 0.22; snd('bell', 0, [0.8, 1, 1.26][m.seq[i]]); X.burst(W.set(LANES[m.seq[i]], 0.3, -(S.z + 7.5)), NOTE_COL[m.seq[i]], 10, 2, 3, 4); }
        if (u > m.seq.length + 0.2) { to(m, 'play'); m.step = 0; for (const p of m.pan) p.visible = false; const gap = S.speed * (m.beat + 0.22); m.rows = m.seq.map((l, k) => ({ l, z: S.z + S.speed * 1.5 + k * gap, t: [0, 1, 2].map(q => { const o = add(m, tile(q, 1.9)); o.position.z = -(S.z + S.speed * 1.5 + k * gap); o.scale.z = 2.4; o.material.opacity = 0.5; return o; }) })); }
      } else if (m.p === 'play') {
        const r = m.rows[m.step]; if (r && S.z >= r.z) {
          if (laneX() === r.l) { m.step++; r.t.forEach((o, l) => { o.material.opacity = l === r.l ? 1 : 0; }); snd('bell', 0, [0.8, 1, 1.26][r.l]); X.burst(W.set(LANES[r.l], 0.3, -S.z), NOTE_COL[r.l], 18, 3, 4, 5, -S.speed * 0.6); X.ring(W.set(S.x, 0, -S.z), NOTE_COL[r.l], 0.3, 2, 0.3); X.buzz(10); X.comboUp(); S.kick = 1; b.toss = 0.2; }
          else { snd('bell', 0, 0.45); snd('boyon', 0, 0.6); X.hurt(2.2); for (const q of m.rows) for (const o of q.t) scene.remove(o); m.i = -1; to(m, 'show'); m.pt = -0.5; return; }   // まちがえたら、もう一度お手本から
          if (m.step >= m.rows.length) { to(m, 'crazy'); snd('best', 0, 1.2); }
        }
        for (const q of m.rows) for (const o of q.t) if (o.position.z > -S.z + 1.2) o.visible = false;
      } else if (m.p === 'crazy') { b.crazy = 1; if (rnd() < dt * 30) X.starBurst(W.set(b.x + (rnd() - 0.5) * 2, 2 + rnd() * 1.5, -(S.z + b.dist)), 2, NOTE_COL[Math.floor(rnd() * 3)], 0.5, 5); if (m.pt > 0.7) end(b, true); }
    },
    end(b) { b.crazy = 0; },
  };

  // ---- 夢くいバク: 3体に分かれて、入れかわる。目で追って、本物に体当たり ----
  // 分かれた直後に、本物だけを照らす光の柱（入れかわりが始まる前に消える）
  const spotT = cv(8, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#000'); g.addColorStop(0.35, '#4a3a14'); g.addColorStop(1, '#ffdf8a'); c.fillStyle = g; c.fillRect(0, 0, 8, 128); }), spotM = new THREE.MeshBasicMaterial({ map: spotT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), spotG = new THREE.CylinderGeometry(0.5, 1.5, 9, 28, 1, true).translate(0, 4.5, 0), poolM = new THREE.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), poolG = new THREE.RingGeometry(1.15, 1.6, 40).rotateX(-Math.PI / 2).translate(0, 0.07, 0);
  const spotOf = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(spotG, spotM), new THREE.Mesh(poolG, poolM)); return g; };
  MV.shuffle = {
    first: 'split',
    start(b, m) { b.place = true; m.real = 1; m.pos = [0, 1, 2]; m.x = LANES.slice(); m.z = [0, 0, 0]; m.d0 = b.dist; m.x0 = b.x; m.fake = [0, 2].map(() => add(m, copyOf(b.o))); m.fake.forEach(f => { f.visible = false; }); m.spot = add(m, spotOf()); m.spot.visible = false; m.left = [3, 6, 8, 9][Math.min(m.lv, 3)]; m.time = 0.46 - Math.min(m.lv, 3) * 0.05; m.sw = null; b.ry = 0; b.py = 0; },
    tick(b, m, dt) {
      const all = [m.fake[0], b.o, m.fake[1]], sc = CFG.bossSize * 0.78;
      if (m.p === 'split') { const k = smooth(m.pt / 0.5); b.dist = lerp(m.d0, 10, k); b.x = lerp(m.x0, 0, k); m.k = smooth((m.pt - 0.6) / 0.3); if (m.pt > 0.6 && !m.pf) { m.pf = 1; for (const f of m.fake) f.visible = true; X.burst(W.set(0, 1.6, -(S.z + 10)), 0xd8b8ff, 40, 7, 3, 4); snd('poff'); snd('micro'); } 
        m.sp = smooth((m.pt - 0.8) / 0.2) * (1 - smooth((m.pt - 1.95) / 0.25)); m.sm = 1 - smooth((m.pt - 1.7) / 0.35); if (m.pt > 0.85 && !m.ps) { m.ps = 1; snd('roar', 0.9); X.ring(W.set(LANES[m.pos[m.real]], 0, -(S.z + b.dist)), 0xffd45a, 0.6, 3.4, 0.6); }
        if (m.pt > 2.25) { m.sp = m.sm = 0; to(m, 'mix'); } }
      else if (m.p === 'mix') {
        if (!m.sw) { if (m.left <= 0) { to(m, 'come'); snd('roar', 0.9); } else { const a = Math.floor(rnd() * 3), c = (a + 1 + Math.floor(rnd() * 2)) % 3; m.sw = { a, c, t: 0 }; m.left--; snd('shift', 0, 0.9 + rnd() * 0.3); } }
        else { const s = m.sw; s.t += dt / m.time; const k = smooth(s.t), xa = LANES[m.pos[s.a]], xc = LANES[m.pos[s.c]]; m.x[s.a] = lerp(xa, xc, k); m.x[s.c] = lerp(xc, xa, k); m.z[s.a] = Math.sin(k * Math.PI) * 2.1; m.z[s.c] = -m.z[s.a]; if (s.t >= 1) { const q = m.pos[s.a]; m.pos[s.a] = m.pos[s.c]; m.pos[s.c] = q; m.x[s.a] = LANES[m.pos[s.a]]; m.x[s.c] = LANES[m.pos[s.c]]; m.z[s.a] = m.z[s.c] = 0; m.sw = null; } }
      } else if (m.p === 'come') { const T = 1.75 - Math.min(m.lv, 3) * 0.12, k = m.pt / T; b.dist = k < 0.45 ? 10 : lerp(10, 1.1, Math.pow((k - 0.45) / 0.55, 1.6));
        if (k >= 1) { const l = laneX(), i = m.pos.indexOf(l), p = W.set(LANES[l], 1.4, -(S.z + 1.2)).clone(); if (i === m.real) { snd('hit'); X.hitMark(p, 3); X.starBurst(p, 12, 0xd8b8ff, 0.9, 6); b.place = false; b.x = b.tx = LANES[l]; return end(b, true); } X.burst(p, 0xb890ff, 46, 5, 3.5, 4); snd('yawn'); if (X.hurt(2.0)) S.drowsy = 2.2; b.x = b.tx = LANES[m.pos[m.real]]; return end(b, false, 0.6); } }
      if (m.p !== 'split' || m.pf) all.forEach((o, i) => { const k = m.p === 'split' ? m.k : 1, run = m.p === 'come' ? 14 : 7; o.position.set(lerp(0, m.x[i], k), Math.abs(Math.sin(m.t * run)) * (i === m.real ? 0.22 + 0.55 * (m.sp || 0) : 0.22 - 0.16 * (m.sm || 0)), -(S.z + b.dist + m.z[i])); o.rotation.set(0, 0, Math.sin(m.t * run) * 0.05); o.scale.setScalar(sc * (m.p !== 'split' ? 1 : i === m.real ? 1 + 0.16 * (m.sp || 0) : 1 - 0.42 * (m.sm === undefined ? 1 : m.sm))); }); else { b.o.position.set(b.x, 0, -(S.z + b.dist)); b.o.scale.setScalar(lerp(CFG.bossSize, sc, smooth(m.pt / 0.6))); }
      m.spot.visible = m.sp > 0.01; if (m.spot.visible) { m.spot.position.set(m.x[m.real] * m.k, 0, -(S.z + b.dist)); spotM.opacity = 0.75 * m.sp; poolM.opacity = 0.95 * m.sp; }
      m.own = true;
    },
    end(b) { b.place = false; },
  };

  // ---- こたつ大将: コードのなわとび。最後に、コンセントを引きぬく ----
  MV.rope = {
    first: 'set',
    start(b, m) { b.wd = 9; b.tx = 0; m.a = Math.PI * 0.9; m.cnt = 0; m.need = 4 + Math.min(m.lv, 3) * 2; m.k = 0; holders.forEach(h => { h.visible = true; }); snd('boyon'); },
    tick(b, m, dt) {
      const P = m.lv >= 1 && m.cnt % 3 === 2 ? 0.86 : 1.22 - Math.min(m.lv, 3) * 0.07, R = 1.5;
      m.k = Math.min(1, m.k + dt * 2.2); holders.forEach((h, i) => { const sx = i ? 1 : -1; h.position.set(sx * lerp(6, 3.05, smooth(m.k)), Math.abs(Math.sin(m.t * 6)) * 0.12, -S.z - 0.2); h.rotation.y = Math.PI * 0 + sx * -0.5; });
      const shape = (a, slack = 1) => ropeShape((u, o) => { const s = Math.sin(u * Math.PI), q = Math.pow(s, 0.55); o.set(lerp(-2.75, 2.75, u) * smooth(m.k), Math.max(0.06, 1.45 - Math.cos(a) * R * q * slack), -S.z - Math.sin(a) * 2.5 * q * slack); });
      if (m.p === 'set') { shape(m.a); if (m.pt > 0.9) to(m, 'spin'); }
      else if (m.p === 'spin') {   // a: π=頭の上 → π/2=前 → 0=足もと → うしろ
        const a0 = m.a; m.a -= dt * TAU / P; if (a0 > 1.9 && m.a <= 1.9) snd('whoosh', 0, 1.1 + m.cnt * 0.05); shape(m.a);
        if (a0 > 0 && m.a <= 0) { if (S.y > 0.22 || S.safe > 0) { m.cnt++; S.jumps++; X.comboUp(); snd('catch', m.cnt); X.burst(W.set(S.x, 0.1, -S.z), 0xffd060, 12, 3, 1.5, 4); X.buzz(10); } else { X.hurt(2.6); to(m, 'trip'); snd('boyon'); } }
        if (m.a < -Math.PI) m.a += TAU; S.gauge = Math.min(1, m.cnt / m.need);
        if (m.cnt >= m.need && m.a < -0.6) { to(m, 'plug'); m.miss = 0; MV.rope.lay(b, m); }
      } else if (m.p === 'trip') { shape(0.4, 1); if (m.pt > 0.75) { m.a = Math.PI * 0.95; to(m, 'spin'); } }
      else if (m.p === 'plug') {   // なわがほどけて、コンセントが前に落ちる
        holders.forEach((h, i) => { h.position.x += (i ? 1 : -1) * m.pt * 5; }); plug.visible = true; S.gauge = null; plug.position.set(LANES[m.pl], 0.85 + Math.sin(m.t * 6) * 0.1 + Math.max(0, 0.4 - m.pt) * 7, -m.pz); plug.userData.ring.rotation.y = m.t * 4; const bx = b.x, bz = S.z + b.dist, far = m.pz; ropeShape((u, o) => o.set(lerp(bx, LANES[m.pl], u), lerp(0.7, 0.55, u) - Math.sin(u * Math.PI) * 0.45, -lerp(bz, far, u)));
        const dz = m.pz - S.z; if (Math.abs(dz) < 0.9 && laneX() === m.pl) { X.burst(plug.position, 0xffe27a, 40, 5, 4, 6); X.starBurst(plug.position.clone(), 8, 0xffffff, 0.7, 5); snd('hit'); snd('boom', 0, 1.7); b.off = 0.9; return end(b, true, 1.6); }
        if (dz < -1.5) { if (++m.miss >= 3) return end(b, false, 0.6); MV.rope.lay(b, m); }
      }
    },
    lay(b, m) { m.pt = 0; m.pl = (laneX() + 1 + Math.floor(rnd() * 2)) % 3; m.pz = S.z + S.speed * 1.35; snd('dash', 0.3); },
  };

  // ---- ねむりの月: 空へ飛び上がり、星をよけながら撃つ ----
  MV.shoot = {
    first: 'up',
    start(b, m) { S.fly = { rows: [1.0, 3.1], r: 0 }; S.duel = 'fly'; b.wd = 15; m.need = 15 + m.lv * 2; m.cool = 0; m.star = 1.2; m.mv = 1.2; m.stars = []; shots.visible = true; for (const s of shotD) s.on = 0; X.ring(W.set(S.x, 0, -S.z), 0xbfd0ff, 0.4, 4, 0.5); snd('dash', 0.9); },
    tick(b, m, dt) {
      if (!S.fly) { S.fly = { rows: [1.0, 3.1], r: 0 }; S.duel = 'fly'; }   // ほかの仕掛けの終わりに、空から下ろされていたら、もどす
      b.y = b.d.sky ? 0.2 : 0.6; if (m.p === 'up') { if (m.pt > 0.6) to(m, 'war'); return; }
      const lv = level(b);
      spots(b, m, dt); if ((m.mv -= dt) <= 0) { m.mv = 1.9 - lv * 0.15; b.tx = LANES[Math.floor(rnd() * 3)]; }
      if ((m.cool -= dt) <= 0) { m.cool = 0.15; const s = shotD.find(q => !q.on); if (s) { s.on = 1; s.x = S.x; s.y = S.y + 1.0; s.d = 1; snd('shift2', 0, 1.8); } }
      shotD.forEach((s, i) => { if (s.on) { s.d += 46 * dt; if (s.d >= b.dist - 0.8) { s.on = 0; if (Math.abs(s.x - b.x) < 1.25 && m.p === 'war' && b.hurt <= 0) { m.n += power(); b.toss = Math.max(b.toss, 0.1); X.burst(W.set(s.x, s.y, -(S.z + b.dist) + 1), 0xfff3a0, 4, 3, 2, 4); } } } if (s.on) MX.makeTranslation(s.x, s.y, -(S.z + s.d)); else MX.makeTranslation(0, -99, 0); shots.setMatrixAt(i, MX); }); shots.instanceMatrix.needsUpdate = true;
      S.gauge = Math.min(1, m.n / m.need);
      if ((m.star -= dt) <= 0) {   // 星: 6つのますのうち、いくつかへ飛んでくる。必ずどこかが空く
        m.star = 1.12 - lv * 0.1; const cells = [0, 1, 2, 3, 4, 5].sort(() => rnd() - 0.5).slice(0, 2 + Math.min(lv, 3)); const me = laneX() + S.fly.r * 3; if (!cells.includes(me)) cells[0] = me;   /* 同じ所にじっとしていると当たる */
        for (const c of cells) { const o = add(m, models.bstar.clone()); o.scale.setScalar(0.62); m.stars.push({ o, l: c % 3, r: Math.floor(c / 3), d: b.dist - 1, sx: b.x }); } snd('dash', 0.25); b.toss = 0.22;
      }
      for (let i = m.stars.length - 1; i >= 0; i--) { const s = m.stars[i], d0 = b.dist - 1; s.d -= (13 + lv * 1.2) * dt; const k = smooth((d0 - s.d) / 4); s.o.position.set(lerp(s.sx, LANES[s.l], k), lerp(3, S.fly.rows[s.r] + SPOT_Y - 0.6, k), -(S.z + s.d)); s.o.rotation.z += dt * 6;
        if (!s.hit && s.d < 0.5) { s.hit = 1; if (laneX() === s.l && Math.abs(S.y - S.fly.rows[s.r]) < 1.05) { X.hurt(2.4); X.burst(s.o.position, 0xffe07a, 20, 4, 3, 5); s.d = -9; } else if (laneX() === s.l || Math.abs(S.y - S.fly.rows[s.r]) < 1.05) { X.comboUp(); } }
        if (s.d < -0.4) { scene.remove(s.o); m.stars.splice(i, 1); } }
      if (m.n >= m.need) { m.n = 0; for (const s of m.stars) scene.remove(s.o); m.stars = []; m.star = 1.3; m.need = 15 + (level(b) + 1) * 2; if (b.d.all || b.hp <= 1) return end(b, true); X.bossHit(); }
    },
    end(b) { S.air = true; S.vy = 0; b.y = 0; },
  };

  // ---- 眠気の大王の最後: まぶたを閉じさせに来る。左右の連打で、押し開ける ----
  MV.lids = {
    first: 'look',
    start(b, m) { b.wd = 7; b.tx = 0; m.need = 26; m.k = 0; snd('yawn', 0, 0.5); },
    tick(b, m, dt) {
      if (m.hx === undefined) { if (!clear()) { m.pt = 0; return; } m.hx = LANES[laneX()]; } S.tx = b.tx = m.hx; if (m.p === 'look') { S.lidK = 0.12 * smooth(m.pt / 0.8); if (m.pt > 1) { to(m, 'push'); S.duel = 'lids'; S.mashNext = -1; m.k = 0.35; X.shake(0.3); } }
      else if (m.p === 'push') {
        m.k = Math.min(1, m.k + dt * (0.2 + 0.09 * smooth(m.pt / 4))); m.n = Math.max(0, m.n - dt * 0.5); const q = Math.min(1, m.n / m.need); S.gauge = q; S.lidK = clamp(m.k * (1 - q * 0.35), 0, 1); if (rnd() < dt * 2) snd('heart', 1);
        if (m.k >= 1) { X.hurt(3.6); m.k = 0.45; m.n *= 0.6; snd('snore'); }
        if (m.n >= m.need) { S.duel = ''; to(m, 'open'); X.flash('good'); snd('wake'); snd('boom', 0, 1.3); X.shake(0.6); }
      } else { S.lidK = Math.max(0, S.lidK - dt * 6); bolt(heroP(1.7), W.set(b.x, 4.2, -(S.z + b.dist) + 1), 0.22, 0.4); if (m.pt > 0.7) end(b, true); }
    },
    end(b) { b.wd = null; },
  };

  // 最後のボス・裏ボス・エンディング（final.js）
  const FB = makeFinal(X, { MV, to, std, lit, box, ball, cyl, put, cv, end, laneX, snd, clear, add }); TOOLS.push(...FB.tools);
  const KG = makeKing(X, { MV, to, std, lit, box, ball, cyl, put, end, laneX, snd }); TOOLS.push(...KG.TOOLS);

  // ================================================================ ボスの体の動き（種類ごとの、しぐさ）
  function act(b, dt) {
    const u = b.o.userData, t = b.t; if (b.id === 'kage') FB.sizeUp(b);
    if (b.stars > 0) { b.stars -= dt; dizzy.visible = b.stars > 0 && b.o.visible; dizzy.position.copy(b.o.position); dizzy.position.y += b.id === 'king' ? 6 : 4.2; dizzy.rotation.y = t * 5; b.o.rotation.z += Math.sin(t * 9) * 0.22; } else if (dizzy.visible) dizzy.visible = false;
    if (u.belly) { const k = 1 + (b.puff || 0) * 0.42 + Math.sin(t * 2.2) * 0.03; u.belly.scale.set(k, 1 + (k - 1) * 0.6, k); u.mouth.scale.setScalar(1 + (b.m && b.m.p === 'blow' ? 1.5 : (b.puff || 0) * 0.9)); u.head.rotation.x = -(b.puff || 0) * 0.35 + (b.m && b.m.p === 'blow' ? 0.35 : 0) + Math.sin(t * 2.2) * 0.04; }
    if (u.drum) { const v = b.crazy ? 26 : 2.2; u.drum.rotation.x += dt * v; u.dancer.rotation.y += dt * v * 0.8; u.key.rotation.x += dt * v * 0.5; u.drawer.position.z = 0.84 + (b.toss > 0 ? 0.35 * Math.sin(b.toss / 0.22 * Math.PI) : 0); if (b.crazy) b.o.rotation.z += (rnd() - 0.5) * 0.3; }
    if (b.id === 'king') { KG.orbit(b); const md = S.lidK > 0 ? S.lidK : 0.35 + 0.12 * Math.sin(t * 1.3); for (const l of u.lids) l.rotation.x = 0.1 + Math.max(md, b.yawn || 0) * 1.05; { const y = b.yawn || 0; u.mouth.scale.set(1 + y * 0.55, (1 + Math.max(0, Math.sin(t * 1.7)) * 0.7) * (1 - Math.min(1, y * 3)) + y * 4.4 + Math.min(1, y * 3) * 0.6, 1 + y); u.mouth.position.y = -0.46 - y * 0.3; u.head.rotation.x = -y * 0.35; } const r = b.toss > 0 ? 0.8 : 0, z = b.m && b.m.id === 'lids' ? 1.0 : (b.yawn || 0) * 1.7; u.armL.rotation.x += (-0.5 - r - z - u.armL.rotation.x) * Math.min(1, dt * 8); u.armR.rotation.x += (-0.5 - r - z + Math.sin(t * 1.9) * 0.15 - u.armR.rotation.x) * Math.min(1, dt * 8); u.head.rotation.z = Math.sin(t * 1.1) * 0.08; }
    if (u.head && b.id === 'baku') u.head.rotation.x = Math.sin(t * 5) * 0.08;
  }
  // 主人公の姿（連打・空を飛ぶ・突風）。main.js の姿の計算のあとに呼ぶ
  function pose(hero, H, dt, applyPose) {
    const b = S.boss, m = b && b.m; if (S.mode !== 'play') return; if (S.play) return KG.pose(hero, H); if (b.id === 'kage' && b.face > 0) return FB.facePose(hero, H, b, applyPose); if (b.id === 'kage' && !(b.dead > 0)) FB.mimic(hero, b); if (b.id === 'futon' && b.dead > 0) return FB.holdPose(hero, H, b);
    if (m && m.pushT > 0) m.pushT = Math.max(0, m.pushT - dt * 7);
    if (S.duel === 'mash' && m) { const p = (m.push || 0) * smooth(m.pushT); hero.position.x += p * 0.42; hero.rotation.set(0.1, -p * 0.35, -p * 0.16); H.body.rotation.set(0.5, 0, 0); for (const s of ['L', 'R']) { H['arm' + s].rotation.set(-1.75 - p * (s === 'L' ? 0.35 : -0.35), 0, 0); H['elbow' + s].rotation.set(-0.25, 0, 0); } b.o.position.x += p * 0.3; b.o.rotation.z -= p * 0.09; b.o.rotation.y -= p * 0.12; }
    else if (S.duel === 'lids' && m) { const p = (m.push || 0) * smooth(m.pushT); hero.rotation.set(-0.1, 0, -p * 0.14); H.body.rotation.set(-0.1, 0, 0); for (const s of ['L', 'R']) { H['arm' + s].rotation.set(-2.7 + p * (s === 'L' ? 0.25 : -0.25), 0, 0); H['elbow' + s].rotation.set(-0.35, 0, 0); } }
    else if (m && (m.id === 'mash' && m.p === 'zap' || m.id === 'lids' && m.p === 'open')) applyPose('star', 1, true);
    else if (m && m.id === 'gust' && m.p === 'blow') { hero.rotation.x = 0.28; H.body.rotation.x += 0.25; for (const s of ['L', 'R']) { H['arm' + s].rotation.set(-1.5, 0, s === 'L' ? 0.2 : -0.2); H['elbow' + s].rotation.set(-1.5, 0, 0); } if (m.hit) { hero.position.z += Math.sin(clamp((m.pt - 0.3) * 2, 0, 1) * Math.PI) * 1.4; hero.rotation.x = -0.6; } }
  }
  function flyPose(hero, H, t) { const f = clamp(S.flyV || 0, -1, 1); hero.rotation.x = -1.12 + f * 0.35; hero.position.y += 0.75; H.body.rotation.set(-0.1, 0, 0); H.head.rotation.set(-0.85, 0, 0); H.hips.rotation.y = 0; for (const s of ['L', 'R']) { const q = s === 'L' ? 1 : -1; H['arm' + s].rotation.set(s === 'R' ? -2.95 : 0.35, 0, s === 'R' ? 0.1 : -0.25); H['elbow' + s].rotation.set(-0.08, 0, 0); H['leg' + s].rotation.set(0.12 + Math.sin(t * 9) * 0.12 * q, 0, 0); H['knee' + s].rotation.set(0.25, 0, 0); } }
  return { FB, KG, begin, tick, stop, press, act, pose, flyPose, MV, NAMES, TOOLS, bolt, end: hit => S.boss && end(S.boss, hit) };
}
