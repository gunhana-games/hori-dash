// ホリダッシュ：月額メンバーの乗り物（設計図の紙飛行機＝おやつプラン／巨大ギターの弦わたり＝ごはんプラン）
// 面白さ: 紙飛行機＝「上がりすぎる・下がりすぎる」を自分の指の長さで調節して、すき間の真ん中を取りにいく。
//         ギター＝光る弦へ移るたびに音が鳴り、うまくつなぐほど、自分の操作が1つの曲になる。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function makeRides(X) {
  const { S, CFG, camera, scene, models, LANES, CHUNK, haloTex, burst, starBurst, ring, shake, buzz, comboUp } = X, rnd = Math.random;
  const snd = (n, a, r) => window.SND && window.SND.play(n, a, r);
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  // 線で描いた図: 形のかどを、細い棒にする（設計図の線）
  function wire(geo, r = 0.035, ang = 25) {
    const e = new THREE.EdgesGeometry(geo, ang), p = e.attributes.position, out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < p.count; i += 2) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); const L = a.distanceTo(b); if (L < 0.01) continue; const g = new THREE.BoxGeometry(r, L, r); q.setFromUnitVectors(UP, b.clone().sub(a).normalize()); g.applyMatrix4(m.compose(a.clone().add(b).multiplyScalar(0.5), q, one)); out.push(g); }
    return mergeGeometries(out, false);
  }

  // ================================================================ 絵の具（mk = 道の曲がりに合わせてまがる絵の具）
  let M = null;
  function mats(mk) {
    if (M) return M; let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const draft = (g, w, h) => {   // 設計図の紙: 青い地に、白い線の図面
      g.fillStyle = '#124a94'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(190,225,255,0.22)'; g.lineWidth = 1.5; for (let i = 0; i <= 16; i++) { const q = i * w / 16; g.beginPath(); g.moveTo(q, 0); g.lineTo(q, h); g.moveTo(0, q); g.lineTo(w, q); g.stroke(); }
      g.strokeStyle = 'rgba(225,242,255,0.5)'; g.lineWidth = 4; for (let i = 0; i <= 4; i++) { const q = i * w / 4; g.beginPath(); g.moveTo(q, 0); g.lineTo(q, h); g.moveTo(0, q); g.lineTo(w, q); g.stroke(); }
      g.strokeStyle = '#eaf6ff'; g.lineWidth = 5;
      for (let i = 0; i < 7; i++) { const x = (0.12 + R() * 0.72) * w, y = (0.12 + R() * 0.72) * h, r = w * (0.03 + R() * 0.05); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); g.moveTo(x + r * 0.7, y - r * 0.7); g.lineTo(x - r * 0.7, y + r * 0.7); g.stroke(); const l = w * (0.08 + R() * 0.14); g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + r + l, y); g.lineTo(x + r + l, y + (R() - 0.5) * l * 2); g.stroke(); g.strokeRect(x - r * 0.5, y + r * 1.4, r, r * 1.8); }
    };
    const paper = cv(512, 512, draft), floor = cv(1024, 1024, draft);
    const wood = cv(512, 1024, (g, w, h) => {   // 指板: こげ茶の木目と、貝の丸
      g.fillStyle = '#2c1710'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = R() * w, a = 0.05 + R() * 0.2; g.strokeStyle = R() < 0.6 ? 'rgba(10,4,2,' + a + ')' : 'rgba(140,80,44,' + a + ')'; g.lineWidth = 1 + R() * 3; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (R() - 0.5) * 24, h * 0.3, x + (R() - 0.5) * 24, h * 0.7, x, h); g.stroke(); }
      for (const [x, y] of [[0.335, 0.125], [0.665, 0.125], [0.5, 0.625]]) { const gr = g.createRadialGradient(x * w - 8, y * h - 8, 2, x * w, y * h, 34); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#cfeef0'); gr.addColorStop(1, '#e6c8ee'); g.fillStyle = gr; g.beginPath(); g.arc(x * w, y * h, 30, 0, TAU); g.fill(); } });
    const top = cv(512, 512, (g, w, h) => { g.fillStyle = '#d98f3c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const x = R() * w; g.strokeStyle = 'rgba(110,52,12,' + (0.05 + R() * 0.16) + ')'; g.lineWidth = 1 + R() * 2.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R() - 0.5) * 10, h); g.stroke(); } });
    const tort = cv(256, 256, (g, w, h) => { g.fillStyle = '#7a2f0c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { g.fillStyle = ['rgba(240,150,40,0.5)', 'rgba(30,8,2,0.6)', 'rgba(255,196,90,0.4)'][i % 3]; g.beginPath(); g.ellipse(R() * w, R() * h, 8 + R() * 34, 6 + R() * 18, R() * 3, 0, TAU); g.fill(); } });
    const S3 = o => new THREE.MeshStandardMaterial(o);
    M = { paper, line: mk({ color: 0x000000, emissive: 0xbfe4ff, emissiveIntensity: 1.25 }), floor: mk({ map: floor, emissiveMap: floor, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.9 }), steel: mk({ color: 0xaab4c0, roughness: 0.32, metalness: 0.75, emissive: 0x141c2c, emissiveIntensity: 1 }), orange: mk({ color: 0xf07a1e, roughness: 0.42, metalness: 0.2, emissive: 0x4a1c02, emissiveIntensity: 1 }),
      wood: mk({ map: wood, emissiveMap: wood, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.42 }), top: mk({ map: top, emissiveMap: top, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.35 }), fret: mk({ color: 0xd9dde4, roughness: 0.2, metalness: 0.9, emissive: 0x3a3e4a, emissiveIntensity: 0.7 }), bind: mk({ color: 0xfff2d6, roughness: 0.4, emissive: 0x8a7a50, emissiveIntensity: 0.7 }), brass: mk({ color: 0xffc860, roughness: 0.24, metalness: 0.8, emissive: 0x7a4a0a, emissiveIntensity: 0.9 }), dark: mk({ color: 0x0a0504, roughness: 0.9 }),
      lit: [0xff5a7a, 0xffd34a, 0x4ac8ff].map(c => { const m = mk({ color: 0x000000, emissive: c, emissiveIntensity: 1.7, transparent: true, opacity: 0.85, depthWrite: false }); m.userData.glow = true; return m; }), white: (() => { const m = mk({ color: 0x000000, emissive: 0xfff0d0, emissiveIntensity: 0.95, transparent: true, opacity: 0.8, depthWrite: false }); m.userData.glow = true; return m; })(),
      s: S3({ color: 0xaeb8c4, roughness: 0.3, metalness: 0.75 }), o: S3({ color: 0xf07a1e, roughness: 0.42, metalness: 0.2, emissive: 0x3a1602 }), l: new THREE.MeshBasicMaterial({ color: 0xcfeaff }) };
    M.l.userData.glow = true; build(tort, S3); return M;
  }

  // ================================================================ 乗る物
  let plane = null, pick = null;
  function build(tort, S3) {
    { // 設計図を折った紙飛行機（先が -z）
      const P = [[0, 0, -1.75], [-1.5, 0.24, 1.0], [-0.13, 0.02, 1.0], [0, -0.5, 1.0], [0.13, 0.02, 1.0], [1.5, 0.24, 1.0]], T = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]], p = [], uv = []; for (const t of T) for (const i of t) { p.push(...P[i]); uv.push(P[i][0] / 3 + 0.5 + P[i][1] * 0.3, P[i][2] / 3 + 0.5); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      plane = new THREE.Group(); const m = new THREE.Mesh(g, S3({ map: M.paper, emissiveMap: M.paper, emissive: 0xffffff, emissiveIntensity: 0.12, color: 0x9fb4cc, roughness: 1, side: THREE.DoubleSide })); m.castShadow = true; plane.add(m);
      const ed = [[0, 1], [0, 5], [1, 2], [4, 5], [2, 3], [3, 4], [0, 2], [0, 4]].map(([a, b]) => { const A = new THREE.Vector3(...P[a]), B = new THREE.Vector3(...P[b]), c = new THREE.CylinderGeometry(0.014, 0.014, A.distanceTo(B), 5); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize())); const o = A.add(B).multiplyScalar(0.5); return c.translate(o.x, o.y, o.z); }); plane.add(new THREE.Mesh(mergeGeometries(ed, false), S3({ color: 0xb8cce0, emissive: 0xbfe0ff, emissiveIntensity: 0.3 }))); plane.visible = false; plane.scale.setScalar(1.12); scene.add(plane); }
    { // べっこう色の、大きなピック（とがった方が前）
      const s = new THREE.Shape(); s.moveTo(0, 1.15); s.bezierCurveTo(0.22, 1.1, 0.95, -0.1, 0.86, -0.52); s.bezierCurveTo(0.76, -0.92, -0.76, -0.92, -0.86, -0.52); s.bezierCurveTo(-0.95, -0.1, -0.22, 1.1, 0, 1.15); const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 20 }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + 0.5, uv.getY(i) * 0.5 + 0.5); g.rotateX(-Math.PI / 2);
      pick = new THREE.Group(); const m = new THREE.Mesh(g, S3({ map: tort, roughness: 0.12, metalness: 0.1, emissive: 0x5a2408, emissiveIntensity: 0.55 })); m.castShadow = true; pick.add(m); pick.visible = false; scene.add(pick); }
  }

  // ================================================================ 専用コースの、1区切り
  function chunk(kind, part, { put, rail, L }) {
    let q = part === 'mid' ? 5 : part === 'in' ? 9 : 17; const U = () => (q = (q * 16807) % 2147483647) / 2147483647;
    if (kind === 'plane') {
      const f = new THREE.PlaneGeometry(110, L, 30, 8); f.rotateX(-Math.PI / 2); { const uv = f.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 110 / 32, uv.getY(i) * L / 32 + (part === 'mid' ? 0 : 0.5)); } put(M.floor, at(f, 0, -9, -L / 2));
      // 両がわの工場。遠い物は線だけ、近い物は本物
      for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, x = sx * (13 + U() * 20), z = -(0.1 + U() * 0.8) * L, h = 6 + U() * 13, r = 1.2 + U() * 1.9, t = i % 3; if (t === 0) { put(M.line, at(wire(new THREE.CylinderGeometry(r, r, h, 10, 1), 0.07, 20), x, -9 + h / 2, z)); put(M.line, at(wire(new THREE.ConeGeometry(r, r * 0.7, 10, 1), 0.07, 20), x, -9 + h + r * 0.35, z)); } else if (t === 1) { for (let k = 0; k < 4; k++) put(M.line, at(wire(new THREE.BoxGeometry(r * 1.8, h / 4, r * 1.8), 0.07), x, -9 + (k + 0.5) * h / 4, z)); } else { put(M.line, at(wire(new THREE.CylinderGeometry(r * 0.35, r * 0.6, h * 1.35, 8, 1), 0.07, 20), x, -9 + h * 0.675, z)); } }
      for (const sx of [-1, 1]) {
        rail(M.steel, sx * 5.2, 0.42, -0.6); rail(M.orange, sx * 5.4, 0.24, 6.2); rail(M.steel, sx * 6.3, 0.3, 0.7);
        for (const z of [4, 12]) { put(M.orange, at(new THREE.CylinderGeometry(0.56, 0.56, 0.3, 18).rotateX(Math.PI / 2), sx * 5.2, -0.6, -z)); put(M.steel, at(new THREE.BoxGeometry(0.28, 16, 0.28), sx * 5.75, -1.4, -z)); put(M.steel, at(new THREE.BoxGeometry(1.5, 0.22, 0.24), sx * 5.6, 5.8, -z)); }
        put(M.steel, at(new THREE.SphereGeometry(1.5, 20, 14), sx * 8.6, 0.6, -8)); put(M.orange, at(new THREE.TorusGeometry(1.52, 0.09, 6, 28).rotateX(Math.PI / 2), sx * 8.6, 0.6, -8)); put(M.steel, at(new THREE.CylinderGeometry(0.2, 0.2, 9, 8), sx * 8.6, -5, -8));
      }
    } else {
      const f = new THREE.PlaneGeometry(6.9, L, 2, 16); f.rotateX(-Math.PI / 2); put(M.wood, at(f, 0, 0, -L / 2)); { const u = new THREE.BoxGeometry(6.9, 1.1, L, 1, 1, 16); put(M.dark, at(u, 0, -0.57, -L / 2)); }
      for (const sx of [-1, 1]) { rail(M.bind, sx * 3.45, 0.13, 0); rail(M.brass, sx * 3.62, 0.05, -0.32); }
      for (const z of [2, 6, 10, 14]) put(M.fret, at(new THREE.CylinderGeometry(0.09, 0.09, 6.8, 10).rotateZ(Math.PI / 2), 0, 0.03, -z));
      LANES.forEach((x, i) => { for (const d of [-0.2, 0.2]) rail(i === 1 ? M.brass : i ? M.fret : M.brass, x + d, 0.058 - i * 0.008, 0.2); });
      if (part === 'in') {   // ギターの胴と、まるい穴。ここから、ネックの上へ
        put(M.top, at(new THREE.CylinderGeometry(15, 15, 0.5, 64), 0, -1.6, -L + 1)); put(M.bind, at(new THREE.TorusGeometry(15, 0.22, 8, 80).rotateX(Math.PI / 2), 0, -1.35, -L + 1));
        for (const sx of [-1, 1]) { put(M.dark, at(new THREE.CylinderGeometry(3.4, 3.4, 0.06, 40), sx * 8.6, -1.32, -8)); for (const r of [3.5, 3.9, 4.2]) put(r === 3.9 ? M.fret : M.brass, at(new THREE.TorusGeometry(r, 0.09, 6, 48).rotateX(Math.PI / 2), sx * 8.6, -1.3, -8)); }
      } else for (const sx of [-1, 1]) for (const z of part === 'out' ? [3, 8, 13] : [8]) {   // 糸巻き
        put(M.brass, at(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 12).rotateZ(Math.PI / 2), sx * 4.6, -0.5, -z)); put(M.bind, at(new THREE.SphereGeometry(0.72, 18, 12).scale(0.5, 1.15, 0.8), sx * 6.0, -0.5, -z)); put(M.brass, at(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16).rotateZ(Math.PI / 2), sx * 4.0, -0.5, -z)); }
    }
  }

  // ================================================================ 紙飛行機
  const TOP = 6.0, PR = 0.52, objs = [];
  const pipeGeo = new THREE.CylinderGeometry(PR, PR, 9.6, 20).rotateZ(Math.PI / 2), capGeo = new THREE.CylinderGeometry(PR + 0.16, PR + 0.16, 0.26, 20).rotateZ(Math.PI / 2), legGeo = new THREE.CylinderGeometry(0.2, 0.2, 1, 12), wheelGeo = new THREE.TorusGeometry(0.42, 0.07, 8, 22), spokeGeo = new THREE.BoxGeometry(0.8, 0.07, 0.07);
  let pipeWire = null;
  function pipe(y, z, low) {   // よこに渡った太い配管。遠くでは設計図の線、近づくと本物になる
    if (!pipeWire) pipeWire = mergeGeometries([wire(new THREE.CylinderGeometry(PR, PR, 9.6, 12).rotateZ(Math.PI / 2), 0.05, 20), ...[-2.6, 0, 2.6].map(x => at(wire(new THREE.CylinderGeometry(PR + 0.16, PR + 0.16, 0.26, 12).rotateZ(Math.PI / 2), 0.05, 20), x, 0, 0))], false);
    const o = new THREE.Group(); o.userData.thing = true; const w = new THREE.Mesh(pipeWire, M.l), s = new THREE.Group(), add = (g, m, x, yy, zz) => { const q = new THREE.Mesh(g, m); q.position.set(x, yy, zz); q.castShadow = true; s.add(q); return q; };
    add(pipeGeo, low ? M.o : M.s, 0, 0, 0); for (const x of [-2.6, 0, 2.6]) add(capGeo, low ? M.s : M.o, x, 0, 0); for (const sx of [-1, 1]) { const h = low ? y + 8 : 10 - y, l = add(legGeo, M.s, sx * 4.3, low ? -h / 2 : h / 2, 0); l.scale.y = h; }
    const wh = add(wheelGeo, low ? M.s : M.o, low ? 1.3 : -1.3, low ? PR + 0.5 : -PR - 0.5, 0); for (const a of [0, 1]) { const k = new THREE.Mesh(spokeGeo, wh.material); k.rotation.z = a * Math.PI / 2 + 0.4; wh.add(k); }
    s.visible = false; o.add(w, s); o.position.set(0, y, -z); scene.add(o); objs.push({ k: 'pipe', o, w, s, y, z }); return o;
  }
  // 通る高さの線を先に決めて、そこから、よけるべき配管とコーヒーを置く（だから、かならず通れる）
  function fillPlane(s0, len, sp) {
    const from = sp * 1.75, end = len - sp * 1.15, gapT = Math.max(0.82, 1.02 - S.night * 0.03), half = Math.max(1.32, 1.62 - S.night * 0.04), way = [[from - sp * 0.5, 2.6]]; let up = rnd() < 0.5, all = 0;
    for (let d = from + sp * 0.35; d < end; d += sp * gapT) { const prev = way[way.length - 1][1], y = up ? clamp(prev + 1.5 + rnd() * 1.3, 2.9, 4.9) : clamp(prev - 1.5 - rnd() * 1.3, 0.9, 2.7); way.push([d, y]); up = !up; }
    const yAt = d => { let i = 0; while (i < way.length - 2 && d > way[i + 1][0]) i++; const a = way[i], b = way[i + 1] || a; return lerp(a[1], b[1], smooth((d - a[0]) / Math.max(0.1, b[0] - a[0]))); };
    for (let i = 1; i < way.length; i++) { const [d, y] = way[i], c = y + 0.75, lo = c - half - PR, hi = c + half + PR; if (lo > 0.1) pipe(lo, s0 + d, true); if (hi < 6.9) pipe(hi, s0 + d, false); if (lo > 1.6) pipe(lo - 1.45, s0 + d + 0.4, true); if (hi < 5.3) pipe(hi + 1.45, s0 + d + 0.4, false); }
    for (let d = from; d <= way[way.length - 1][0] + 0.1; d += sp * gapT / 3) { const it = X.addItem('coffee', 0, yAt(d) + 0.5, s0 + d); if (it) { it.zone = true; all++; } }
    return all;
  }

  // ================================================================ ギター
  // 曲（どれも、作った人がなくなって長い、みんなの曲）。数字は、ドから数えた音の高さ。'|' = ぜんぶの弦（とぶ）
  const SONGS = [
    { n: 'きらきら星', a: [0, 0, 7, 7, 9, 9, 7, '|', 5, 5, 4, 4, 2, 2, 0], c: [[0, 4, 7], [0, 4, 7]] },
    { n: '歓喜の歌', a: [4, 4, 5, 7, 7, 5, 4, '|', 2, 0, 0, 2, 4, 2, 0], c: [[0, 4, 7], [0, 4, 7]] },
    { n: 'ちょうちょう', a: [7, 4, 4, 5, 2, 2, 0, '|', 2, 4, 5, 7, 7, 7, 7], c: [[0, 4, 7], [0, 4, 7]] },
  ];
  let song = null, songN = Math.floor(rnd() * 3), litK = [0, 0, 0];
  const barGeo = {};
  function fillGita(s0, len, sp) {
    song = SONGS[songN++ % SONGS.length]; const beat = CFG.gitaBeat; let t = 1.75, lane = 1, prev = null, all = 0; const list = [];
    for (const p of song.a) {
      if (p === '|') { t += beat * 0.7; list.push({ k: 'bar', t, l: -1 }); t += beat * 2.1; continue; }
      if (prev !== null && p !== prev) { const d = p > prev ? 1 : -1; lane = clamp(lane + d, 0, 2) === lane ? clamp(lane - d, 0, 2) : lane + d; } prev = p; list.push({ k: 'note', t, l: lane, p }); t += beat;
    }
    t += beat * 0.2; list.push({ k: 'bar', t, l: -1, last: 1 });
    list.forEach((n, i) => {
      const z = s0 + n.t * sp; if (z > s0 + len - 4) return; all++; const o = new THREE.Group(); o.userData.crs = true; let m;
      if (n.k === 'bar') { m = new THREE.Mesh(barGeo.b = barGeo.b || new THREE.BoxGeometry(6.6, 0.2, 0.34, 12, 1, 1), M.white); m.position.set(0, 0.4, -z); o.add(m); }
      else { const L = CFG.gitaBeat * sp * 0.86; const g = barGeo[Math.round(L * 10)] = barGeo[Math.round(L * 10)] || new THREE.BoxGeometry(0.72, 0.05, 1, 1, 1, 6); m = new THREE.Mesh(g, M.lit[n.l]); m.scale.z = L; m.position.set(LANES[n.l], 0.26, -z); o.add(m); const c = new THREE.Mesh(barGeo.c = barGeo.c || new THREE.OctahedronGeometry(0.34, 0), M.lit[n.l]); c.position.set(LANES[n.l], 0.95, -z); o.add(c); n.c = c; }
      o.traverse(q => { q.frustumCulled = false; q.renderOrder = 3; }); scene.add(o); objs.push({ ...n, o, m, z, i });
    });
    return all;
  }
  const strum = (ns, r = 1) => ns.forEach((p, i) => setTimeout(() => snd('gt', 0.7, Math.pow(2, p / 12) * r), i * 24));

  function clear() { for (const q of objs) scene.remove(q.o); objs.length = 0; if (plane) plane.visible = pick.visible = false; }

  // ================================================================ 毎コマ
  function enter(z) {
    if (z.kind === 'plane') { S.fly = { free: 1, rows: [1, 3], r: 0, v: 5 }; S.duel = 'glide'; S.up = false; S.y = Math.max(S.y, 0.2); }
    else { window.SND && window.SND.hush(CFG.gitaTime + 0.3); strum([-12, 0, 4, 7, 12]); }
  }
  function leave(z) { if (z.kind === 'plane') { S.fly = null; S.duel = ''; S.up = false; S.air = true; S.vy = 1; } }
  // 押している間は上がり、はなすと下がる
  function glide(dt) {
    const f = S.fly, z = S.zone; let up = S.up; const end = z && S.z > z.s1 - S.speed * 1.1; if (end) up = false;
    if (S.zoneT < 1.2 && !S.upUsed) { f.v += ((2.6 - S.y) * 5 - f.v) * Math.min(1, dt * 6); }   // 前から顔を映す間は、ひとりでに真ん中の高さへ
    else f.v = clamp(f.v + (up ? 30 : -23) * dt, end ? -9 : -6.4, 6.4);
    S.y += f.v * dt; if (S.y < 0.15) { S.y = 0.15; f.v = Math.max(0, f.v); } if (S.y > TOP) { S.y = TOP; f.v = Math.min(0, f.v); } S.flyV = f.v; S.air = true; S.vy = 0; S.tx = 0;
  }
  function step(dt) {
    const z = S.zone; if (!z) return;
    for (const q of objs) {
      if (q.k === 'pipe' && q.o.visible && S.z - q.z > 0.9 && Math.abs(camera.position.y - q.y) < 1.9) q.o.visible = false;   // 通りすぎた配管が、カメラをふさがないように
      if (q.done) continue; const d = q.z - S.z;
      if (q.k === 'pipe') {
        if (!q.s.visible && d < 36) { q.s.visible = true; q.pop = 0.001; }
        if (q.pop > 0 && q.pop < 1) { q.pop = Math.min(1, q.pop + dt * 5); q.s.scale.setScalar(1 + 0.22 * Math.sin(q.pop * Math.PI)); q.w.visible = q.pop < 0.5; }
        if (Math.abs(d) < 0.7 && Math.abs(S.y + 0.72 - q.y) < PR + 0.36) { q.done = true; S.ride = 0; const p = V.set(0, q.y, -q.z); if (X.hurt(1.4)) { snd('boom', 0, 1.7); burst(p, 0xffc890, 26, 5, 3, 5); if (S.fly) S.fly.v = q.y > S.y + 0.72 ? -5 : 5; } S.ride = 1.05; }
        else if (d < -1) { q.done = true; if (Math.abs(S.y + 0.72 - q.y) < PR + 0.36 + 0.5) { comboUp(); X.near(); } }
      } else {
        if (q.c) { q.c.rotation.y += dt * 4; }
        if (d > 0.2) continue; q.done = true; const ok = q.k === 'bar' ? S.y > 0.35 : Math.abs(S.x - LANES[q.l]) < CFG.lane * 0.6;
        if (ok) { z.got++; comboUp(); const p = V.set(q.k === 'bar' ? S.x : LANES[q.l], S.y + 0.6, -S.z); buzz(q.k === 'bar' ? 24 : 9);
          if (q.k === 'bar') { strum([-12, -5, 0, 4, 7, 12]); shake(0.2); S.kick = 1; for (const x of LANES) burst(V.set(x, 0.5, -S.z), 0xffffff, 14, 4, 4, 5, -S.speed * 0.4); ring(V.set(S.x, 0, -S.z), 0xfff2c0, 0.6, 5, 0.4); }
          else { snd('gt', 1, Math.pow(2, q.p / 12)); if (q.i % 2 === 0) snd('gt', 0.45, Math.pow(2, ([0, 4, 7, 9].includes(q.p % 12) ? 0 : -5) / 12 - 1)); starBurst(p, 5, [0xff5a7a, 0xffd34a, 0x4ac8ff][q.l], 0.5, 3); ring(V.set(LANES[q.l], 0, -S.z), [0xff5a7a, 0xffd34a, 0x4ac8ff][q.l], 0.3, 2, 0.25); litK[q.l] = 1; }
          X.score(q.k === 'bar' ? 2 : 1); q.o.visible = false; }
        else if (q.k === 'bar') { S.ride = 0; if (X.hurt(1.2)) snd('boyon', 0, 0.8); S.ride = 1.05; }
        else { S.combo = 0; S.gap -= 0.45; snd('gt', 0.8, 0.31); shake(0.14); q.m.material = M.line; }   // ちがう弦: にごった音で、布団が少し近づく
      }
    }
  }
  function pose(hero, H, dt) {
    if (!plane) return; const z = S.zone, on = S.mode === 'play' && z && z.on, p1 = on && z.kind === 'plane', g1 = on && z.kind === 'gita'; plane.visible = p1; pick.visible = g1;
    if (p1) {   // 紙飛行機にまたがって、羽のふちをつかむ
      const v = clamp((S.flyV || 0) / 6.4, -1, 1); S.pit1 = lerp(S.pit1 || 0, v, Math.min(1, dt * 12)); const k = S.pit1, sway = Math.sin(S.t * 2.3) * 0.08; hero.position.y = S.y + 0.02; hero.rotation.set(k * 0.42 - 0.12, 0, sway, 'XYZ'); plane.position.set(hero.position.x, S.y + 0.34 + k * 0.05, hero.position.z - 0.15); plane.rotation.set(k * 0.5, 0, sway);
      H.body.rotation.set(0.42 - k * 0.2, 0, 0); H.head.rotation.set(-0.35 - k * 0.2, 0, 0); for (const s of ['L', 'R']) { const q = s === 'L' ? -1 : 1; H['leg' + s].rotation.set(-1.3, 0, q * 0.42); H['knee' + s].rotation.set(1.75, 0, 0); H['arm' + s].rotation.set(-0.95, 0, q * 0.55); H['elbow' + s].rotation.set(-0.3, 0, 0); }
      if (rnd() < dt * 50) burst(V.set(S.x + (rnd() < 0.5 ? -1.5 : 1.5), S.y + 0.6, hero.position.z + 0.8), 0xd8efff, 1, 0.4, 0.3, 0.5, S.speed * 0.4);
    } else if (g1) {   // ピックの上に、横向きで立つ
      const q = clamp((S.vx || 0) * 0.02, -1, 1); S.pit1 = lerp(S.pit1 || 0, q, Math.min(1, dt * 14)); const k = S.pit1; pick.position.set(hero.position.x, S.y + 0.27, hero.position.z); pick.rotation.set(S.air ? -0.25 : 0, 0, -k * 0.5); hero.position.y = S.y + 0.36; hero.rotation.set(0, 0.85, -k * 0.5, 'ZYX'); H.body.rotation.set(0.28, 0, k * 0.2); H.head.rotation.set(-0.12, -0.7, 0);
      for (const s of ['L', 'R']) { const w = s === 'L' ? -1 : 1; H['leg' + s].rotation.set(S.air ? -0.8 : -0.4, 0, w * 0.32); H['knee' + s].rotation.set(S.air ? 1.3 : 0.8, 0, 0); H['arm' + s].rotation.set(0, 0, w * (S.air ? 2.3 : 1.25) + k * 0.6); H['elbow' + s].rotation.set(-0.3, 0, 0); }
      if (!S.air && rnd() < dt * 60) burst(V.set(S.x + (rnd() - 0.5) * 0.5, 0.25, hero.position.z + 0.7), 0xffe27a, 2, 1.8, 1.8, 6, S.speed * 0.5);
    }
  }
  // 自動で遊ぶ時（確かめ用）
  function bot() {
    const z = S.zone; if (!z || !z.on) return false;
    if (z.kind === 'plane') { let t = null; for (const it of S.items) if (it.zone && !it.dead && it.z > S.z + 0.5 && (!t || it.z < t.z)) t = it; const y = t ? t.y - 0.6 : 2.6; S.up = S.y + (S.flyV || 0) * 0.13 < y; S.upUsed = true; return true; }
    if (z.kind === 'gita') { const n = objs.find(q => !q.done && q.z > S.z); if (n) { if (n.k === 'bar') { if (n.z - S.z < S.speed * CFG.rideSpeed * 0.2) X.jump(); } else S.tx = LANES[n.l]; } return true; }
    return false;
  }
  return { strum, mats, chunk, fillPlane, fillGita, enter, leave, glide, step, pose, clear, bot, objs, get tools() { return [plane, pick].filter(Boolean); }, songName: () => song && song.n };
}
