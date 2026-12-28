// ホリダッシュ：眠気の大王の、8つの遊び。うばわれた力1つにつき、1つ。どれも手の動きがちがう
//   mash=コーヒーの滝のぼり（左右の連打） / guard=バーベル上げ（長く押して、はなす） / slow=動く間だけ時間が進む（1歩ずつ） / bomb=目覚まし止め（鳴った順に押す）
//   safe=木をギターにけずる（なぞる） / score=大あくびを撮る（ねらって押す） / full=どんぶりで受ける（左右に動かし続ける） / life=床と天井を行き来（押すと反転）
// 決まり: 失敗すると布団がせまる。放っておける遊びには残り時間（CFG.playTime）があり、切れるたびに布団が大きくせまる。やりとげると、力が戻る
// 1つの遊び = { duel: 使うボタンの形, start, tick（1を返すと、やりとげた）, press, ptr, cam, pose }
import * as THREE from 'three';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function makePowers(X, K) {
  const { S, CFG, scene, models, LANES, haloTex } = X, { std, lit, box, ball, cyl, put, snd } = K, rnd = Math.random, W = new THREE.Vector3(), W2 = new THREE.Vector3();
  const TOOLS = [], keep = o => { o.visible = false; scene.add(o); TOOLS.push(o); return o; }, ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const glow = (color, o = {}) => { const m = lit({ color, ...o }); m.userData.glow = true; return m; }, pool = (n, make) => Array.from({ length: n }, () => keep(make()));
  const cv = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const sized = (kind, size) => { const g = new THREE.Group(), m = models[kind].clone(), bx = new THREE.Box3().setFromObject(m), c = bx.getCenter(new THREE.Vector3()), s = bx.getSize(new THREE.Vector3()), k = size / Math.max(s.x, s.y, s.z); m.position.sub(c).multiplyScalar(k); m.scale.multiplyScalar(k); g.add(m); return g; };
  const at = (o, x, y, d) => { o.visible = true; o.position.set(x, y, -(S.z + d)); return o; }, hide = a => { for (const o of a) o.visible = false; };
  const pick = a => a[Math.floor(rnd() * a.length)], hurt = v => X.hurt(v === undefined ? CFG.kingHurt : v), spark = (x, y, d, c, n = 16, v = 4) => X.burst(W.set(x, y, -(S.z + d)), c, n, v, 3, 5);
  const arms = (H, x, z = 0, e = -0.2) => { for (const s of ['L', 'R']) { H['arm' + s].rotation.set(x, 0, s === 'L' ? z : -z); H['elbow' + s].rotation.set(e, 0, 0); } }, legs = (H, x, k, z = 0) => { for (const s of ['L', 'R']) { H['leg' + s].rotation.set(x, 0, s === 'L' ? -z : z); H['knee' + s].rotation.set(k, 0, 0); } };

  // ---------------------------------------------------------------- カメラ: 高さ h・幅 w の遊び場が、上の表示と下のボタンの間に、かならず全部入るように引く
  const TOP = 214, view = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  function frame(cx, cy, w, h, low, lift = 0.5, turn = 0) {
    const { vw, vh, tan } = X.vp(), bot = Math.max(vh - low, TOP + 170), px = Math.min((bot - TOP) / h, vw / w), D = vh / (2 * tan * px), up = (vh / 2 - (TOP + bot) / 2) / px;
    view.p.set(cx + Math.sin(turn) * D, cy + lift, Math.cos(turn) * D); view.t.set(cx, cy - up, 0);
  }
  const PAD = () => 96 + clamp(X.vp().vw * 0.24, 74, 100), OPEN = 84;   // 下のボタンの高さ。ボタンのない遊びは、ひと言の分だけ

  // ================================================================ 1. コーヒーの滝のぼり
  // 流れ: 太くてやわらかい帯（こい所・うすい所）に、クリーム色の泡のすじ。ふちほど泡が多い
  const flow = (n, w0, w1, len, cols, blur) => cv(256, 512, (c, w, h) => { if (cols.bg) { const g = c.createLinearGradient(0, 0, w, 0); for (const [k, v] of cols.bg) g.addColorStop(k, v); c.fillStyle = g; c.fillRect(0, 0, w, h); } c.lineCap = 'round'; if (blur && 'filter' in c) c.filter = 'blur(' + blur + 'px)'; for (let i = 0; i < n; i++) { const e = rnd(), x = cols.edge && i % 2 ? (e < 0.5 ? e * e * 90 : w - (1 - e) * (1 - e) * 90) : rnd() * w, y = rnd() * h, l = len * (0.5 + rnd()), v = (rnd() - 0.5) * 16; c.strokeStyle = cols.s[i % cols.s.length]; c.lineWidth = w0 + rnd() * (w1 - w0); for (const o of [-h, 0, h]) { c.beginPath(); c.moveTo(x, y + o); c.bezierCurveTo(x + v, y + o + l * 0.33, x - v, y + o + l * 0.66, x, y + o + l); c.stroke(); } } }, true);
  const coffeeT = flow(70, 6, 30, 260, { bg: [[0, '#d8b48c'], [0.07, '#6a3a1c'], [0.2, '#341708'], [0.5, '#3e1c0a'], [0.8, '#341708'], [0.93, '#6a3a1c'], [1, '#d8b48c']], s: ['rgba(20,8,3,.5)', 'rgba(104,54,24,.45)', 'rgba(170,104,56,.2)'] }, 11);
  const foamT = flow(84, 0.8, 3.4, 130, { edge: true, s: ['rgba(255,232,196,.5)', 'rgba(255,246,228,.32)', 'rgba(236,196,146,.3)', 'rgba(255,240,214,.18)'] }, 1.4);
  const taki = keep(new THREE.Group()), curve = r => new THREE.CylinderGeometry(r, r, 25, 26, 44, true, -0.62, 1.24).translate(0, 12.5, -r), sheetsW = [];
  { coffeeT.repeat.set(1, 3.4); foamT.repeat.set(1, 2.6); const a = new THREE.Mesh(curve(4.6), std({ map: coffeeT, roughness: 0.12, metalness: 0.05, emissive: 0xffffff, emissiveMap: coffeeT, emissiveIntensity: 0.4, side: THREE.DoubleSide })); a.receiveShadow = true; const f = new THREE.Mesh(curve(4.68), glow(0xffe6c0, { map: foamT, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })); taki.add(a, f); for (const o of [a, f]) sheetsW.push([o.geometry, o.geometry.attributes.position.array.slice()]); }
  // 流れのふちと表面を、下へ走る波でゆらす（まっすぐだと、木の幹に見える）
  function ripple(t) { for (const [g, o] of sheetsW) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const x = o[i], y = o[i + 1], u = x / 2.7, a = Math.sin(y * 1.7 + t * 13 + u * 2), b = Math.sin(y * 3.9 + t * 21 - u * 3); p[i] = x * (1 + 0.05 * a + 0.035 * b + 0.16 * Math.exp(-(y - 6) * 0.5)); p[i + 2] = o[i + 2] + 0.09 * a + 0.05 * b; } g.attributes.position.needsUpdate = true; } sheetsW[0][0].computeVertexNormals(); }
  const froth = std({ color: 0xf2dfc2, roughness: 0.75, emissive: 0x8a6a48, emissiveIntensity: 0.35 }), splash = keep(new THREE.Group()); for (let i = 0; i < 26; i++) put(splash, ball(0.3 + (i % 5) * 0.09, 1, 0.75, 1), froth, (i / 25 - 0.5) * 6.4, 0.1 + (i % 3) * 0.12, 0.35 + Math.sin(i * 2.1) * 0.3).castShadow = false;
  const bigCup = keep((() => { const g = new THREE.Group(), w = std({ color: 0xf4efe6, roughness: 0.22, side: THREE.DoubleSide }), go = std({ color: 0xe0a83a, roughness: 0.25, metalness: 0.8 }); g.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.3, 0], [1.4, 0.2], [2.3, 1.2], [2.85, 2.6], [3.05, 3.9]].map(p => new THREE.Vector2(...p)), 44), w)); put(g, new THREE.TorusGeometry(3.05, 0.13, 10, 48), go, 0, 3.9, 0, Math.PI / 2); put(g, new THREE.TorusGeometry(2.35, 0.09, 8, 48), go, 0, 1.25, 0, Math.PI / 2); put(g, new THREE.TorusGeometry(1.05, 0.26, 12, 30), w, 3.35, 2.3, 0); put(g, new THREE.CircleGeometry(2.8, 40), std({ map: coffeeT, roughness: 0.1, emissive: 0x3a1a08 }), 0, 3.1, 0, -Math.PI / 2); return g; })()), surge = keep(new THREE.Group()); { const m = froth; for (let i = 0; i < 34; i++) { const e = put(surge, ball(0.34 + (i % 4) * 0.1), m, (i / 33 - 0.5) * 5.4, Math.sin(i * 2.4) * 0.45, 0.1 + Math.cos(i * 1.7) * 0.2); e.castShadow = false; } }
  const HT = 14;
  const mash = {
    duel: 'mash', low: PAD,
    start(b, m) { S.mashNext = -1; Object.assign(m, { h: 0, v: 0, sg: 1.9, sy: null, last: 0, stroke: 0 }); b.run = 0; m.own = 1; },
    press(b, m, d) {
      if (m.sy !== null && m.sy < 1.5 && m.sy > -0.9) { if (!m.slip) { m.slip = 0.6; m.v = -7; snd('hit'); hurt(2.6); } return; }   // 白い波の中で動くと、流される
      const alt = d !== m.last; m.last = d; S.mashNext = -d; m.v += alt ? 2.5 : 0.6; m.side = d; m.stroke = 1; X.buzz(8); snd('whoosh', 0, 1.3 + rnd() * 0.3); spark(d * 0.5, m.h + 1.7, 0.2, 0xffe0b0, alt ? 9 : 3, 2.6);
    },
    tick(b, m, dt) {
      m.slip = Math.max(0, (m.slip || 0) - dt); m.stroke = Math.max(0, m.stroke - dt * 6); const wait = m.sy !== null && m.sy < 2.6;
      m.h = clamp(m.h + (m.v - (wait ? 0.2 : 1.0 + 0.1 * m.r)) * dt, 0, HT); m.v *= Math.exp(-5 * dt); S.gauge = m.h / HT;
      if (m.sy === null) { if ((m.sg -= dt) <= 0) { m.sy = 7.5; snd('dash', 0.3); } } else { m.sy -= (m.sy > -1 ? 7 + m.r * 0.5 : 12) * dt; if (m.sy < -6) { m.sy = null; m.sg = 1.3 + rnd() * 1.4; } }
      taki.visible = true; taki.position.set(0, -6, -S.z - 0.75); coffeeT.offset.y += dt * 1.1; foamT.offset.y += dt * 1.7; ripple(S.t); at(bigCup, 0, 20.2, 4.2); bigCup.rotation.set(1.12 + Math.sin(S.t * 3) * 0.04, 0, 0); if (rnd() < dt * 30) { const s = rnd() < 0.5 ? -1 : 1; X.burst(W.set(s * 2.6, m.h + rnd() * 5 - 1, -S.z - 1.2), 0xe8c090, 2, 1.4, 0.5, 6); }
      splash.visible = true; splash.position.set(0, 0, -S.z - 0.75); splash.children.forEach((q, i) => { q.scale.setScalar(1 + 0.22 * Math.sin(S.t * 9 + i * 2.3)); });
      surge.visible = m.sy !== null; if (m.sy !== null) { surge.position.set(0, m.h + 1 + m.sy, -S.z - 0.35); surge.rotation.y = 0; if (rnd() < dt * 40) spark((rnd() - 0.5) * 5, m.h + 1 + m.sy, 0.1, 0xffffff, 2, 3); }
      if (rnd() < dt * 26) spark((rnd() - 0.5) * 4.6, Math.max(0.1, m.h - 1.6 + rnd()), 0.3, 0xd8a060, 2, 2); b.o.position.set(0, HT + 5.2, -S.z - 6.8); b.o.rotation.set(0.35, 0, 0); b.o.scale.setScalar(2);
      if (m.h >= HT - 0.05) { snd('boom', 0, 1.3); X.shake(0.4); return 1; }
    },
    cam(m) { const k = smooth((m.pt - 0.9) / 0.8); frame(0, lerp(11.5, m.h + 1.5, k), lerp(9, 5.2, k), lerp(23, 5.4, k), PAD(), lerp(0, -1.3, k)); },   // はじめに、上でかたむいている巨大なカップを見せる
    pose(m, hero, H) { const k = m.stroke, s = m.side || 1, hold = m.sy !== null && m.sy < 1.8; hero.position.set(0, m.h, -S.z - 0.15); hero.rotation.set(-0.12, 0, hold ? 0 : -s * k * 0.16); H.body.rotation.set(0.05, 0, 0); H.hips.rotation.y = 0; H.head.rotation.set(hold ? 0.5 : -0.45, 0, 0);
      for (const q of ['L', 'R']) { const me = (q === 'L' ? -1 : 1) === s, u = hold ? 0.55 : me ? 1 - k : k; H['arm' + q].rotation.set(lerp(-1.7, -3.0, u), 0, q === 'L' ? 0.18 : -0.18); H['elbow' + q].rotation.set(lerp(-1.3, -0.1, u), 0, 0); H['leg' + q].rotation.set(lerp(-0.1, -0.95, me ? k : 1 - k), 0, 0); H['knee' + q].rotation.set(lerp(0.3, 1.4, me ? k : 1 - k), 0, 0); } },
  };

  // ================================================================ 2. バーベル上げ
  const iron = std({ color: 0x3c4250, roughness: 0.35, metalness: 0.8 }), steel = std({ color: 0xc8ced8, roughness: 0.25, metalness: 0.9 }), redM = std({ color: 0xc8302a, roughness: 0.5, emissive: 0x5a0c08 });
  const bell = keep((() => { const g = new THREE.Group(); put(g, cyl(0.045, 0.045, 3.5, 12), steel, 0, 0, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) { put(g, cyl(0.52, 0.52, 0.16, 34), redM, s * 1.32, 0, 0, 0, 0, Math.PI / 2); put(g, cyl(0.42, 0.42, 0.14, 34), iron, s * 1.49, 0, 0, 0, 0, Math.PI / 2); put(g, cyl(0.09, 0.09, 0.1, 16), steel, s * 1.62, 0, 0, 0, 0, Math.PI / 2); put(g, new THREE.TorusGeometry(0.4, 0.03, 8, 34), steel, s * 1.23, 0, 0, 0, Math.PI / 2); } return g; })());
  const band = keep(new THREE.Group()), bandM = glow(0xffd23e, { transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }), edgeM = glow(0xffd23e); { band.userData.f = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1), bandM); band.add(band.userData.f); band.userData.e = [1, -1].map(() => { const e = new THREE.Mesh(box(4.3, 0.045, 0.03), edgeM); band.add(e); return e; }); }
  const barY = q => 0.6 + q * 1.85;
  const guard = {
    duel: 'glide', low: () => 100 + clamp(X.vp().vw * 0.22, 78, 100),
    start(b, m) { b.run = 0; b.wd = 9; b.tx = 1.7; Object.assign(m, { q: 0, n: 0, need: m.r >= 3 ? 4 : 3, st: 'in', st0: 0, held: false }); this.next(m); },
    next(m) { m.c = 0.6 + rnd() * 0.3; m.w = Math.max(0.085, 0.115 - m.r * 0.004) + (m.ease || 0) * 0.02; m.st = 'in'; m.st0 = 0; m.q = 0; m.held = false; snd('whoosh', 0, 0.7); },
    tick(b, m, dt) {
      m.st0 += dt; S.gauge = m.n / m.need; const y0 = barY(m.q); let x = 0, y = y0, z = 0.42 - m.q * 0.34, rx = 0;
      if (m.st === 'in') { const k = clamp(m.st0 / 0.6, 0, 1); x = lerp(b.x, 0, k); y = lerp(3.4, barY(0), k) + Math.sin(k * Math.PI) * 1.8; z = lerp(b.dist - 1, 0.42, k); rx = k * 14; if (k >= 1) { m.st = 'hold'; snd('hit', 0, 0.7); X.shake(0.25); spark(0, 0.6, 0.4, 0xffffff, 12); } }
      else if (m.st === 'hold') {
        const inn = Math.abs(m.q - m.c) < m.w;
        if (S.up) { m.held = true; m.q += (0.34 + 1.05 * m.q) * (1 + m.r * 0.06) * dt; if (m.q > 1.14) return this.bad(m, 'over'); }
        else if (m.held) { if (inn) { m.st = 'throw'; m.st0 = 0; snd('dash', 0.9); X.flash('good'); X.buzz(20); } else return this.bad(m, 'drop'); }
      }
      else if (m.st === 'throw') { const k = clamp(m.st0 / 0.4, 0, 1); x = lerp(0, b.x, k); y = lerp(y0, 2.6, k) + Math.sin(k * Math.PI) * 0.8; z = lerp(0, b.dist - 1, k); rx = -k * 16; if (k >= 1) { m.n++; b.hurt = 0.5; snd('boom', 0, 1.4); X.shake(0.5); X.hitStop(0.07); spark(b.x, 2.6, b.dist - 1, 0xffe9a0, 36, 6); X.comboUp(); if (m.n >= m.need) return 1; this.next(m); } }
      else { const k = m.st0; x = 0; if (m.st === 'drop') { y = Math.max(0.52, y0 - k * k * 14); z = 0.42 + k * 0.5; } else { y = Math.max(0.52, y0 - k * k * 9); z = -k * 3.2; } if (!m.bang && y <= 0.53) { m.bang = 1; snd('boom', 0, 0.8); X.shake(0.5); hurt(3.4); } if (k > 0.9) { m.bang = 0; m.ease = Math.min(3, (m.ease || 0) + 1); this.next(m); } }
      at(bell, x, y, z); bell.rotation.x = rx; const on = m.st === 'hold'; band.visible = on; if (on) { band.position.set(0, barY(m.c), -S.z - 0.2); band.userData.f.scale.y = m.w * 3.7; band.userData.e.forEach((e, i) => { e.position.y = (i ? -1 : 1) * m.w * 1.85; }); const h = Math.abs(m.q - m.c) < m.w; bandM.opacity = h ? 0.62 : 0.26; edgeM.color.setHex(h ? 0xffffff : 0xffd23e); }
    },
    bad(m, k) { m.st = k; m.st0 = 0; m.bang = 0; snd('brace'); },
    cam() { frame(0, 1.75, 4.5, 3.9, this.low(), 0.7, 0.3); },
    pose(m, hero, H) { const q = m.st === 'in' ? 0 : m.st === 'throw' ? 1.1 : clamp(m.q, 0, 1.2), sh = m.st === 'hold' && S.up ? Math.sin(S.t * 70) * 0.02 * (1 + q) : 0, over = m.st === 'over' ? smooth(m.st0 * 3) : 0, sq = smooth(1 - q * 1.7); hero.rotation.set(-over * 0.7, 0, sh); hero.position.set(0, -sq * 0.34, -S.z); H.hips.rotation.y = 0; H.body.rotation.set(sq * 0.55, 0, 0); H.head.rotation.set(-sq * 0.5 - q * 0.15, 0, 0); arms(H, lerp(-0.75, -2.95, smooth(q)), 0.28, -Math.sin(clamp(q, 0, 1) * Math.PI) * 1.5 - 0.1); legs(H, -sq * 1.0 , sq * 1.7 + 0.08, 0.22); },
  };

  // ================================================================ 3. 動く間だけ、時間が進む
  const paperT = cv(256, 340, (c, w, h) => { c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8ccd8'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#24304e'; c.fillRect(40, 28, 176, 16); c.fillStyle = '#8c94aa'; for (let i = 0; i < 4; i++) c.fillRect(28, 62 + i * 14, i % 3 === 2 ? 140 : 200, 6); c.strokeStyle = '#24304e'; c.lineWidth = 4; c.beginPath(); c.moveTo(34, 130); c.lineTo(34, 226); c.lineTo(224, 226); c.stroke(); c.strokeStyle = '#e0402a'; c.lineWidth = 6; c.beginPath(); for (let i = 0; i <= 40; i++) c.lineTo(36 + i * 4.6, 178 + Math.sin(i * 0.5) * 30 * (1 - i / 60)); c.stroke(); c.fillStyle = '#8c94aa'; for (let i = 0; i < 5; i++) c.fillRect(28, 246 + i * 15, i === 4 ? 90 : 200, 6); });
  const sheetGeo = new THREE.PlaneGeometry(1.35, 1.8, 8, 10); { const P = sheetGeo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.16 * Math.sin(P.getX(i) * 2.2) + 0.1 * P.getY(i) * P.getY(i)); sheetGeo.computeVertexNormals(); }
  const sheets = pool(34, () => { const g = new THREE.Group(), s = new THREE.Mesh(sheetGeo, std({ map: paperT, color: 0xd8d4cc, roughness: 0.9, emissive: 0xffffff, emissiveMap: paperT, emissiveIntensity: 0.1, side: THREE.DoubleSide })); s.castShadow = true; const t = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.9).translate(-0.5, 0, 0), glow(0x8fd0ff, { opacity: 0.4, side: THREE.DoubleSide, ...ADD })), f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.34).rotateX(-Math.PI / 2), glow(0xff5a4a, ADD)); g.add(s, t, f); g.userData = { s, t, f }; return g; });
  const cells = pool(3, () => new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 40).rotateX(-Math.PI / 2), glow(0xbfe4ff, ADD))), STEP = 2.5;
  const slow = {
    duel: 'step', low: PAD,
    start(b, m) {
      b.run = 0; b.tx = 0; m.N = 11 + (m.r >> 1); Object.assign(m, { at: 0, k: 0, lane: 1, from: 1, mv: 0, buf: null, rows: [] }); S.tx = S.dTo = S.x = 0;
      let s = 1; for (let i = 1; i <= m.N; i++) { const o = [0, 1, 2].filter(l => Math.abs(l - s) === 1), p = s; s = rnd() < 0.78 ? pick(o) : s; const bad = [0, 1, 2].filter(l => l !== s), use = i < 3 ? (bad.includes(p) ? [p] : [pick(bad)]) : rnd() < 0.3 + i * 0.05 + m.r * 0.04 ? bad : [bad.includes(p) ? p : pick(bad)]; m.rows.push(use.map(l => ({ l, d: i > 3 && rnd() < 0.35 + m.r * 0.07 ? pick([-1, 1]) : 0, ph: rnd() * 6 }))); }
    },
    press(b, m, d) { if (m.mv > 0) { if (m.mv < 0.12) m.buf = d; return; } const n = m.lane + d; if (n < 0 || n > 2) { snd('brace'); S.bump = d; S.bumpT = 0.22; return; } m.from = m.lane; m.lane = n; m.mv = 0.24; snd('shift2', 0, 1.1); snd('dash', 0.25); X.buzz(10); },
    tick(b, m, dt) {
      S.phase -= dt * 9;
      if (m.mv > 0) { const was = m.k; m.mv = Math.max(0, m.mv - dt); const u = smooth(1 - m.mv / 0.24); m.k = m.at + u; S.z += (m.k - was) * STEP; S.phase += dt * 30; S.x = S.tx = S.dTo = lerp(LANES[m.from], LANES[m.lane], u);
        if (m.mv <= 0) { m.at++; m.k = m.at; const row = m.rows[m.at - 1], hit = row && row.find(p => p.l === m.lane); if (hit) { hit.hit = 1; hurt(3.4); spark(S.x, 1.2, 0, 0xffffff, 26, 5); } else if (row) { X.comboUp(); snd('catch', Math.min(9, m.at)); } if (m.at >= m.N + 1) { snd('boom', 0, 1.3); X.shake(0.5); return 1; } if (m.buf !== null) { const d = m.buf; m.buf = null; this.press(b, m, d); } } }
      S.gauge = m.k / (m.N + 1); b.dist = (m.N + 1 - m.k) * STEP + 2.6; b.wd = b.dist; const live = m.mv > 0 ? 1 : 0; m.wob = (m.wob || 0) + dt * (live ? 1 : 0.06); let n = 0;
      m.rows.forEach((row, i) => { const left = i + 1 - m.k; for (const p of row) { const g = sheets[n++]; if (!g) return; if (left < -0.6 || left > 7 || p.hit) { g.visible = false; continue; } at(g, LANES[p.l] - p.d * CFG.lane * Math.max(0, left), 1.15 + Math.sin(m.wob * 5 + p.ph) * 0.1, left * STEP); const { s, t, f } = g.userData; s.rotation.set(-0.15 + Math.sin(m.wob * 3 + p.ph) * 0.12, Math.sin(m.wob * 4 + p.ph) * 0.35 + p.d * 0.5, p.d * -0.25); t.visible = p.d !== 0; t.scale.x = p.d * 1.7; t.position.set(-p.d * 0.45, 0, -0.1); f.position.set(0, -1.09 - Math.sin(m.wob * 5 + p.ph) * 0.1, 0); f.material.opacity = 0.75 * clamp(1.6 - left * 0.25, 0.15, 1); } });
      cells.forEach((c, i) => { const ok = Math.abs(i - m.lane) <= 1 && m.at <= m.N; c.visible = ok && !live; if (c.visible) { at(c, LANES[i], 0.06, STEP); c.material.opacity = 0.7; } });
    },
    cam() { const { vw, vh, tan } = X.vp(), D = Math.max(6.6, 5.9 / (2 * tan * vw / vh)); view.p.set(0, 5.4, D); view.t.set(0, 0.2, -4.4); },
    pose(m, hero, H) { if (m.mv <= 0) { H.body.rotation.x += 0.08; } },
  };

  // ================================================================ 4. 目覚まし止め
  const clocks = pool(6, () => { const g = new THREE.Group(), c = sized('alarm', 1.35), back = new THREE.Mesh(new THREE.CircleGeometry(1, 40), glow(0xff3b30, { transparent: true, opacity: 0.5, depthWrite: false })), ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.04, 48), glow(0xff3b30, { transparent: true, depthWrite: false })); back.position.z = ring.position.z = -0.45; g.add(c, back, ring); g.userData = { c, back, ring }; return g; });
  const beam = keep(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.09, 1, 10).translate(0, 0.5, 0).rotateX(Math.PI / 2), glow(0xfff3a0))), SLOT = [[-1.9, 1.55], [1.9, 1.55], [-1.9, 3.6], [0, 3.6], [1.9, 3.6], [-0.95, 5.5], [0.95, 5.5]], CZ = 1.6;
  const bomb = {
    duel: 'touch', low: () => OPEN,
    start(b, m) { b.wd = 13; b.tx = 0; S.tx = 0; Object.assign(m, { list: [], made: 0, n: 0, need: 10 + m.r, sp: 0.1, bt: 0, seq: 0 }); },
    tap(b, m, px, py) {
      let best = null, bd = 74; for (const q of m.list) { if (q.st === 'off') continue; const s = X.toPx(W.set(q.x, q.y, -(S.z + CZ))), d = Math.hypot(s.x - px, s.y - py); if (d < bd) { bd = d; best = q; } }
      if (!best) return; m.bx = best.x; m.by = best.y; m.bt = 0.14; const old = m.list.filter(q => q.st === 'ring').sort((a, c) => a.no - c.no)[0];
      if (best === old) { best.st = 'off'; best.t = 0; m.n++; snd('poff', 0, 1.1 + m.n * 0.03); snd('catch', Math.min(9, m.n)); X.buzz(12); X.starBurst(W.set(best.x, best.y, -(S.z + CZ)).clone(), 5, 0xffe07a, 0.6, 4); X.comboUp(); }
      else { best.wob = 0.35; if (best.st === 'ring') best.t += 0.3; snd('locked'); X.shake(0.12); }   // 順番がちがう: その分だけ、早く鳴り終わる
    },
    ptr(b, m, k, e) { if (k === 'down') this.tap(b, m, e.clientX, e.clientY); return true; },
    press(b, m, d) { },
    tick(b, m, dt) {
      const T = (2.7 - m.r * 0.1) * (1 + 0.12 * (m.ease || 0)); m.bt = Math.max(0, m.bt - dt); S.gauge = m.n / m.need;
      if ((m.sp -= dt) <= 0 && m.made < m.need + (m.miss || 0) && m.list.length < Math.min(5, 3 + (m.r >> 1))) { const free = SLOT.filter(s => !m.list.some(q => q.x === s[0] && q.y === s[1])), s = pick(free), i = clocks.findIndex((_, j) => !m.list.some(q => q.i === j)); m.made++; m.sp = 0.62 - m.r * 0.03; m.list.push({ i, x: s[0], y: s[1], st: 'fly', t: 0, wait: 0.15 + rnd() * 0.75 }); b.toss = 0.22; snd('whoosh', 0, 1.1); }
      hide(clocks);
      for (const q of m.list) {
        q.t += dt; q.wob = Math.max(0, (q.wob || 0) - dt); const g = clocks[q.i], { c, back, ring } = g.userData; let k = 1, x = q.x, y = q.y, z = CZ; if (q.st === 'fly') { const u = clamp(q.t / 0.4, 0, 1); x = lerp(b.x, x, u); y = lerp(3, y, u) + Math.sin(u * Math.PI) * 1.4; z = lerp(b.dist - 1, z, u); c.rotation.set(0, u * TAU, 0); if (u >= 1) { q.st = 'wait'; q.t = 0; } } else if (q.st === 'wait' && q.t > q.wait) { q.st = 'ring'; q.t = 0; q.no = ++m.seq; snd('bell', 0, 0.9 + (m.seq % 5) * 0.12); } else if (q.st === 'ring') { q.bz = (q.bz || 0) - dt; if (q.bz <= 0) { q.bz = 0.42; snd('bell', 0, 1.5); } if (q.t >= T) { q.st = 'off'; q.t = 0; q.boom = 1; m.miss = (m.miss || 0) + 1; m.ease = Math.min(3, (m.ease || 0) + 1); spark(q.x, q.y, CZ, 0xff7a3a, 40, 7); snd('boom'); X.shake(0.5); hurt(4.2); } } else if (q.st === 'off') k = q.boom ? 0 : 1 - smooth(q.t / 0.22);
        const on = q.st === 'ring', u = on ? q.t / T : 0, j = on ? 0.08 + u * 0.1 : 0; at(g, x + (on || q.wob ? Math.sin(q.t * 80) * (j + q.wob * 0.3) : 0), y, z); if (k <= 0) g.visible = false; g.scale.setScalar(Math.max(0.01, k * (1 + (on ? 0.07 * Math.sin(q.t * 26) : 0)))); if (q.st !== 'fly') c.rotation.set(0, 0, on ? Math.sin(q.t * 60) * 0.22 : 0); back.visible = ring.visible = on; back.scale.setScalar(0.15 + 0.85 * u);
      }
      m.list = m.list.filter(q => !(q.st === 'off' && q.t > 0.24)); if (m.bt > 0) { beam.visible = true; W.set(S.x, 1.5, -S.z); W2.set(m.bx, m.by, -(S.z + CZ)); beam.position.copy(W); beam.lookAt(W2); beam.scale.set(m.bt * 9, m.bt * 9, W.distanceTo(W2)); } else beam.visible = false;
      if (m.n >= m.need) { snd('wake'); return 1; }
    },
    cam() { frame(0, 3.3, 6.2, 6.6, OPEN, 0.3); },
    pose(m, hero, H) { if (m.bt > 0) { const s = m.bx < 0 ? 'L' : 'R'; H['arm' + s].rotation.set(-1.5 - m.by * 0.25, 0, (s === 'L' ? 1 : -1) * 0.5); H['elbow' + s].rotation.set(0, 0, 0); } },
  };

  // ================================================================ 5. 木をギターにけずる
  const HALF = [[0, -2.0], [0.62, -1.93], [1.12, -1.6], [1.27, -1.08], [1.06, -0.6], [0.8, -0.28], [0.8, 0.02], [0.93, 0.32], [0.8, 0.64], [0.44, 0.78], [0.23, 0.92], [0.22, 1.5], [0.4, 1.66], [0.36, 2.05], [0, 2.12]];
  const outline = (() => { const p = [...HALF.map(q => new THREE.Vector3(q[0], q[1], 0)), ...HALF.slice(1, -1).reverse().map(q => new THREE.Vector3(-q[0], q[1], 0))]; return new THREE.CatmullRomCurve3(p, true, 'centripetal').getSpacedPoints(150).slice(0, 150); })();
  const BW = 3.5, BH = 4.7, CW = 420, CH = 564, cx = x => (x / BW + 0.5) * CW, cy = y => (0.5 - y / BH) * CH, woodC = document.createElement('canvas'); woodC.width = CW; woodC.height = CH; const woodBase = document.createElement('canvas'); woodBase.width = CW; woodBase.height = CH;
  { const c = woodBase.getContext('2d'); c.fillStyle = '#c98d52'; c.fillRect(0, 0, CW, CH); for (let i = 0; i < 90; i++) { const x = rnd() * CW, a = 0.05 + rnd() * 0.22; c.strokeStyle = rnd() < 0.6 ? 'rgba(96,50,20,' + a + ')' : 'rgba(255,220,160,' + a + ')'; c.lineWidth = 0.6 + rnd() * 3; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 24 * Math.sin(i), CH * 0.33, x - 24 * Math.cos(i), CH * 0.66, x + 8, CH); c.stroke(); } for (const [x, y, r] of [[90, 120, 20], [330, 440, 26]]) for (let k = 5; k > 0; k--) { c.strokeStyle = 'rgba(80,38,14,.35)'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, r * k / 5, r * k / 3, 0, 0, TAU); c.stroke(); }
    c.setLineDash([12, 9]); c.lineCap = 'round'; c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.92)'; c.beginPath(); outline.forEach((p, i) => i ? c.lineTo(cx(p.x), cy(p.y)) : c.moveTo(cx(p.x), cy(p.y))); c.closePath(); c.stroke(); }
  const woodT = new THREE.CanvasTexture(woodC); woodT.colorSpace = THREE.SRGBColorSpace; woodT.anisotropy = 4; const sideM = std({ color: 0xa06a38, roughness: 0.9 }), wood = keep(new THREE.Mesh(box(BW, BH, 0.42), [sideM, sideM, sideM, sideM, std({ map: woodT, roughness: 0.75, emissive: 0x6a4a28, emissiveIntensity: 0.4 }), sideM])); wood.castShadow = true;
  const chisel = keep((() => { const g = new THREE.Group(); put(g, cyl(0.07, 0.09, 0.5, 14), std({ color: 0xb03a20, roughness: 0.4 }), 0, 0.62, 0); put(g, cyl(0.035, 0.05, 0.3, 10), steel, 0, 0.25, 0); put(g, box(0.13, 0.16, 0.03), steel, 0, 0.06, 0); g.rotation.set(0.7, 0, -0.5); const w = new THREE.Group(); w.add(g); return w; })());
  const chunks = pool(12, () => new THREE.Mesh(box(0.7 + rnd() * 0.5, 0.8 + rnd() * 0.6, 0.4), sideM)), axe = keep(sized('guitar', 2.5)), waves = pool(4, () => new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 48), glow(0xffd23e, ADD)));
  const WY = 2.65, WZ = -1.2;
  const safe = {
    duel: 'touch', low: () => OPEN,
    start(b, m) { b.wd = 11; b.tx = 0; S.tx = 0; m.cut = new Uint8Array(150); m.n = 0; m.st = 'cut'; m.pt0 = 0; m.pen = null; woodC.getContext('2d').drawImage(woodBase, 0, 0); woodT.needsUpdate = true; snd('boom', 0, 1.1); X.shake(0.3); },
    sway(m) { const a = 0.05 + m.r * 0.035; return [Math.sin(S.t * 1.3) * a * 2, WY + Math.sin(S.t * 1.9) * a]; },
    cutTo(m, x, y) {
      const c = woodC.getContext('2d'); let near = 9, got = 0; outline.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); near = Math.min(near, d); if (d < CFG.woodIn && !m.cut[i]) { m.cut[i] = 1; m.n++; got++; const q = outline[(i + 1) % 150], o = outline[(i + 149) % 150]; c.lineCap = 'round'; for (const [w, s] of [[17, '#3a1c0a'], [8, '#170903']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.moveTo(cx(o.x), cy(o.y)); c.lineTo(cx(p.x), cy(p.y)); c.lineTo(cx(q.x), cy(q.y)); c.stroke(); } } });
      if (got) { woodT.needsUpdate = true; X.buzz(6); if (S.t > (m.sn || 0)) { m.sn = S.t + 0.07; snd('shift2', 0, 1.5 + rnd() * 0.5); } const [sx, sy] = this.sway(m); X.burst(W.set(sx + x, sy + y, -(S.z + WZ) + 0.3), 0xf0c080, 5, 2.4, 1.6, 7); } return near;
    },
    // 線からはみ出した: そこから木にひびが入り、布団がせまる。指をはなして、線の上からやり直す
    split(m, x, y) {
      const c = woodC.getContext('2d'), a0 = Math.atan2(y, x); m.pen = null; m.dn = 0; c.lineCap = 'round'; c.lineJoin = 'round'; for (let j = 0; j < 4; j++) { let a = a0 + (j - 1.5) * 0.7, px = x, py = y; const pts = [[px, py]]; for (let i = 0; i < 5; i++) { a += (rnd() - 0.5) * 1.1; px += Math.cos(a) * 0.22; py += Math.sin(a) * 0.22; pts.push([px, py]); } for (const [w, s] of [[9, '#2a1206'], [3, '#fff0d0']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(cx(p[0]), cy(p[1])) : c.moveTo(cx(p[0]), cy(p[1]))); c.stroke(); } }
      woodT.needsUpdate = true; m.jolt = 0.35; const [sx, sy] = this.sway(m); X.burst(W.set(sx + x, sy + y, -(S.z + WZ) + 0.3), 0xf0c080, 26, 5, 3, 7); snd('boom', 0, 1.5); hurt(CFG.woodHurt);
    },
    ptr(b, m, k, e) {
      if (m.st === 'done') { if (k === 'down') m.strum = 1; return true; } if (m.st !== 'cut') return true; if (k === 'up') { m.pen = null; m.dn = 0; return true; } if (k === 'down') m.dn = 1; if (!m.dn) return true;   // 押したまま線の上に来れば、そこからけずり始める（割れた後は、いちどはなしてから）
      const w = X.toWorld(e.clientX, e.clientY, -(S.z + WZ) + 0.21), [sx, sy] = this.sway(m), x = w.x - sx, y = w.y - sy, a = m.pen || { x, y }, n = Math.max(1, Math.ceil(Math.hypot(x - a.x, y - a.y) / 0.12)); if (!m.pen && m.pt0 < 0.35) return true; for (let i = 1; i <= n; i++) { const px = lerp(a.x, x, i / n), py = lerp(a.y, y, i / n), near = this.cutTo(m, px, py); if (near > CFG.woodOut) { if (m.pen) this.split(m, px, py); return true; } }   /* 線の外から始めた時は、まだけずれないだけ。けずっている途中で外れると、木が割れる */ m.pen = { x, y }; m.cur = { x, y };
      return true;
    },
    press(b, m, d) { if (m.st === 'done') m.strum = 1; },
    tick(b, m, dt) {
      m.pt0 += dt; S.gauge = Math.min(1, m.n / 142); const [sx, sy] = this.sway(m), inn = smooth(m.pt0 / 0.35);
      if (m.st === 'cut') {
        at(wood, sx, sy + (1 - inn) * 5, WZ); m.jolt = Math.max(0, (m.jolt || 0) - dt); wood.rotation.set(0, Math.sin(S.t * 0.9) * 0.04, Math.sin(m.jolt * 70) * m.jolt * 0.25); chisel.visible = !!m.pen; if (m.pen) { chisel.position.set(sx + m.cur.x, sy + m.cur.y, -(S.z + WZ) + 0.3); chisel.rotation.z = Math.sin(S.t * 50) * 0.08; }
        if (m.n >= 142) { m.st = 'burst'; m.pt0 = 0; wood.visible = chisel.visible = false; snd('boom', 0, 1.2); snd('rare'); X.shake(0.5); X.flash('good'); X.hitStop(0.08); m.fly = chunks.map((c, i) => { const a = i / 12 * TAU; return [Math.cos(a) * 1.5, WY + Math.sin(a) * 2, Math.cos(a) * 6, 2 + Math.sin(a) * 5, rnd() * 6]; }); spark(0, WY, WZ, 0xf0c080, 60, 7); }
      } else {
        m.fly.forEach((f, i) => { const t = m.pt0 + (m.st === 'burst' ? 0 : 9); if (t > 0.9) { chunks[i].visible = false; return; } at(chunks[i], f[0] + f[2] * t, f[1] + f[3] * t - 9 * t * t, WZ - t * 2); chunks[i].rotation.set(t * f[4], t * 5, t * 3); });
        if (m.st === 'burst' && m.pt0 > 0.45) { m.st = 'done'; m.pt0 = 0; }
        if (m.st === 'done' && (m.strum || m.pt0 > 1.5)) { m.st = 'play'; m.pt0 = 0; X.strum(); snd('best', 0, 1.2); X.shake(0.4); }
        if (m.st === 'play') { waves.forEach((w, i) => { const t = clamp(m.pt0 / 0.5 - i * 0.18, 0, 1); w.visible = t > 0 && t < 1; if (w.visible) { at(w, lerp(0, b.x, t), 1.6 + t, lerp(0.5, b.dist - 1, t)); w.scale.setScalar(0.5 + t * 2.4); w.material.opacity = 1 - t * 0.5; } }); if (m.pt0 > 0.62) { X.shake(0.5); snd('boom', 0, 1.3); return 1; } }
      }
    },
    cam(m) { if (m.st === 'cut') { frame(0, WY, 3.95, 5.0, OPEN, 0.1); view.p.z -= WZ; } else frame(0, 1.5, 3.6, 3.4, OPEN, 0.4, Math.PI * 0.84); },
    pose(m, hero, H) { axe.visible = false; if (m.st === 'cut') return; const k = m.st === 'play' ? Math.sin(m.pt0 * 30) * Math.exp(-m.pt0 * 4) : 0, up = m.st === 'done' ? -0.5 : 0; hero.rotation.set(-0.12, 0, 0.1); H.body.rotation.set(-0.12, 0.25, 0); H.head.rotation.set(0.12 + k * 0.4, 0, 0); H.hips.rotation.y = 0; legs(H, 0, 0.1, 0.34); H.armL.rotation.set(-1.25, 0, 0.75); H.elbowL.rotation.set(-0.7, 0, 0); H.armR.rotation.set(-0.75 + up + k, 0, 0.15); H.elbowR.rotation.set(-1.25, 0, 0); axe.visible = true; axe.position.set(hero.position.x - 0.12, 1.22, hero.position.z - 0.42); axe.rotation.set(0, Math.PI, -1.05 + k * 0.1); axe.scale.setScalar(0.62); },
  };

  // ================================================================ 6. 大あくびを撮る
  const R = () => { const { vw, vh } = X.vp(); return Math.min(vw * 0.2, vh * 0.13, 92); };
  const score = {
    duel: 'touch', low: () => OPEN,
    start(b, m) { m.own = 1; S.tx = 0; Object.assign(m, { n: 0, need: 3 + (m.r >= 4 ? 1 : 0), y: 0, st: 'idle', s0: 0, len: 1.2, fe: 0, cool: 0, px: 0, py: 0, ka: rnd() * 6 }); const { vw } = X.vp(), q = X.stageRect(); m.px = q.x + vw / 2; m.py = 330; X.finder(m.px, m.py, R()); X.photos(true); },
    ptr(b, m, k, e) {
      const q = X.stageRect(), { vw, vh } = X.vp(), put = (x, y) => { m.px = clamp(x, q.x + 20, q.x + vw - 20); m.py = clamp(y, 210, vh - 90); };
      if (e.pointerType === 'mouse') { put(e.clientX, e.clientY); if (k === 'down') m.shot = 1; return true; }
      if (k === 'down') { m.f = { x: e.clientX, y: e.clientY, id: e.pointerId }; } else if (m.f && m.f.id === e.pointerId) { if (k === 'move') { put(m.px + (e.clientX - m.f.x) * 1.5, m.py + (e.clientY - m.f.y) * 1.5); m.f.x = e.clientX; m.f.y = e.clientY; } else { m.f = null; m.shot = 1; } }   // 指: なぞって動かし、はなすと撮る
      return true;
    },
    press(b, m, d) { if (!d) m.shot = 1; },
    tick(b, m, dt) {
      const o = b.o, sp = 0.75 + m.r * 0.08; m.s0 += dt; m.cool = Math.max(0, m.cool - dt); m.ka += dt * sp * (m.st === 'yawn' ? 0.25 : 1); S.gauge = m.n / m.need;
      if (S.hold) m.px = clamp(m.px + S.hold * 340 * dt, X.stageRect().x + 20, X.stageRect().x + X.vp().vw - 20);
      const { vw, vh, tan } = X.vp(), hw = Math.min(3.2, tan * vw / vh * 12 * 0.62); o.position.set(Math.sin(m.ka) * hw, 0.9 + Math.sin(m.ka * 1.7) * 0.8, -(S.z + 7.5)); o.rotation.set(m.y * -0.25, Math.sin(m.ka * 0.7) * 0.25, Math.sin(m.ka * 2.3) * 0.08); o.scale.setScalar(1.05); b.x = o.position.x; b.dist = 7.5;
      const L = { idle: m.len, feint: 0.5, yawn: 0.95 - m.r * 0.045 + 0.1 * (m.ease || 0), after: 0.5 }[m.st]; if (m.st === 'feint') m.y = 0.36 * Math.sin(clamp(m.s0 / L, 0, 1) * Math.PI); else if (m.st === 'yawn') m.y = smooth(m.s0 / 0.16) * smooth((L - m.s0) / 0.12 + 0.4); else m.y = Math.max(0, m.y - dt * 5);
      if (m.s0 > L) { m.s0 = 0; if (m.st === 'idle') { if (m.fe < 2 && rnd() < 0.25 + m.r * 0.05) { m.st = 'feint'; m.fe++; } else { m.st = 'yawn'; m.fe = 0; snd('yawn', 0, 0.8); } } else { m.st = 'idle'; m.len = 0.7 + rnd() * 1.0; } }
      b.yawn = m.y; X.finder(m.px, m.py, R(), m.cool > 0);
      if (m.shot) { m.shot = 0; if (m.cool <= 0) { m.cool = 0.55; snd('shutter'); X.flash('good'); const s = X.toPx(o.userData.head.getWorldPosition(W)), near = Math.hypot(s.x - m.px, s.y - m.py) < R() * 1.05, ok = near && m.y > 0.6; X.snap(m.px, m.py, R(), ok); X.buzz(16);
        if (ok) { m.n++; m.st = 'after'; m.s0 = 0; X.comboUp(); snd('catch', m.n * 2 + 2); X.hitStop(0.12); b.hurt = 0.4; if (m.n >= m.need) return 1; } else { m.ease = Math.min(3, (m.ease || 0) + 1); snd('roar', 0, 1.3); hurt(2.6); } } }
    },
    cam() { view.p.set(0, 2.9, 4.6); view.t.set(0, 4.1, -7.5); },
    pose(m, hero, H) { hero.position.x = -1.5 * Math.min(1, X.vp().vw / X.vp().vh); H.armR.rotation.set(-1.75, 0, 0.35); H.elbowR.rotation.set(-1.1, 0, 0); H.armL.rotation.set(-1.75, 0, -0.35); H.elbowL.rotation.set(-1.1, 0, 0); },
    end() { X.finder(null); X.photos(false); },
  };

  // ================================================================ 7. 巨大などんぶり
  const bowl = keep(new THREE.Group()), pile = new THREE.Group(); { const out = std({ map: cv(512, 128, (c, w, h) => { c.fillStyle = '#1c3f8f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f6f2e6'; c.lineWidth = 9; for (let i = 0; i < 8; i++) { const x = i * 64 + 6; c.strokeRect(x, 26, 50, 50); c.strokeRect(x + 14, 40, 22, 22); } c.fillStyle = '#f6f2e6'; c.fillRect(0, 98, w, 8); }), roughness: 0.25 }), inn = std({ color: 0xf6f0e2, roughness: 0.3, side: THREE.DoubleSide });
    const prof = [[0.42, 0], [0.5, 0.05], [0.8, 0.22], [1.05, 0.5], [1.16, 0.82], [1.2, 0.86], [1.12, 0.84], [1.0, 0.52]].map(p => new THREE.Vector2(...p)); bowl.add(new THREE.Mesh(new THREE.LatheGeometry(prof.slice(0, 6), 44), out), new THREE.Mesh(new THREE.LatheGeometry(prof.slice(5), 44), inn)); put(bowl, new THREE.SphereGeometry(1.02, 30, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.24, 1), std({ color: 0xfffaf0, roughness: 0.9 }), 0, 0.62, 0); bowl.add(pile); for (const o of bowl.children) o.castShadow = true; }
  const meatG = new THREE.PlaneGeometry(1.05, 0.62, 12, 6); { const P = meatG.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 9) * 0.09 + Math.cos(P.getY(i) * 6) * 0.07); meatG.computeVertexNormals(); }
  const FOOD = { meat: () => { const g = new THREE.Group(), a = std({ color: 0x7a3a20, roughness: 0.45, emissive: 0x3a1408, emissiveIntensity: 0.7, side: THREE.DoubleSide }), f = std({ color: 0xe8c0a0, roughness: 0.5, side: THREE.DoubleSide }); for (let i = 0; i < 3; i++) put(g, meatG, i === 1 ? f : a, (i - 1) * 0.12, (i - 1) * 0.1, i * 0.05, 0.3 * i, 0, i * 0.5); return g; },
    onion: () => { const g = new THREE.Group(), a = std({ color: 0xfff2c0, roughness: 0.25, transparent: true, opacity: 0.9, emissive: 0x6a5a20, emissiveIntensity: 0.5 }); for (let i = 0; i < 3; i++) put(g, new THREE.TorusGeometry(0.22 + i * 0.11, 0.045, 8, 26, Math.PI * 1.3), a, 0, 0, i * 0.04, 0, 0, i * 0.8); return g; },
    egg: () => { const g = new THREE.Group(); put(g, ball(0.46, 1.1, 0.3, 1), std({ color: 0xffffff, roughness: 0.2, transparent: true, opacity: 0.85 }), 0, 0, 0); put(g, ball(0.27, 1, 0.8, 1), std({ color: 0xffa018, roughness: 0.15, emissive: 0x8a4000, emissiveIntensity: 0.6 }), 0, 0.12, 0); return g; },
    gari: () => { const g = new THREE.Group(), a = std({ color: 0xff3a50, roughness: 0.4, emissive: 0x7a0818, emissiveIntensity: 0.6 }); for (let i = 0; i < 9; i++) put(g, box(0.07, 0.5, 0.07), a, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.3, rnd() * 3, 0, rnd() * 3); return g; },
    makura: () => sized('makura', 1.5) }, foods = Object.fromEntries(Object.entries(FOOD).map(([k, f]) => [k, pool(k === 'makura' ? 4 : 3, f)])), KINDS = ['meat', 'onion', 'meat', 'gari', 'egg'];
  const full = {
    duel: 'slide', low: PAD,
    start(b, m) { b.wd = 9.5; b.tx = 0; Object.assign(m, { px: S.x, list: [], n: 0, need: 11 + m.r, sp: 0.2, bad: 0, vx: 0, jig: 0 }); for (const c of [...pile.children]) pile.remove(c); },
    ptr(b, m, k, e) { if (k === 'down') { m.f = { x: e.clientX, id: e.pointerId }; } else if (m.f && m.f.id === e.pointerId) { if (k === 'move') { m.drag = (m.drag || 0) + (e.clientX - m.f.x) * 6.6 / X.vp().vw * 1.15; m.f.x = e.clientX; } else m.f = null; } return true; },
    press() { },
    tick(b, m, dt) {
      const x0 = m.px; m.px = clamp(m.px + (S.hold || 0) * 7.6 * dt + (m.drag || 0), -2.5, 2.5); m.drag = 0; m.vx = lerp(m.vx, (m.px - x0) / dt, Math.min(1, dt * 14)); S.x = S.tx = S.dTo = m.px; m.jig = Math.max(0, m.jig - dt * 4); S.gauge = m.n / m.need;
      if ((m.sp -= dt) <= 0) { m.sp = (0.62 - m.r * 0.03); const bad = m.bad < 2 && m.made > 2 && rnd() < 0.27 + m.r * 0.03, kind = bad ? 'makura' : pick(KINDS), i = foods[kind].findIndex((_, j) => !m.list.some(q => q.kind === kind && q.i === j)); m.bad = bad ? m.bad + 1 : 0; m.made = (m.made || 0) + 1; if (i >= 0) { let x; do { x = -2.3 + rnd() * 4.6; } while (Math.abs(x - (m.lx || 0)) > 2.9 || Math.abs(x - (m.lx || 0)) < 0.5); m.lx = x; m.list.push({ kind, i, x, t: 0, r: rnd() * 6 }); b.toss = 0.22; snd('whoosh', 0, bad ? 0.7 : 1.2); } }
      for (const k in foods) hide(foods[k]); const F = 1.12 - m.r * 0.05;
      for (const q of m.list) { q.t += dt; const g = foods[q.kind][q.i], u = clamp(q.t / 0.5, 0, 1), v = (q.t - 0.5) / F; let y = lerp(3.5, 8, Math.sin(u * Math.PI / 2)), x = lerp(b.x, q.x, smooth(u)), z = lerp(b.dist - 1, 0, smooth(u)); if (v > 0) y = 8 - (8 - 3.0) * (0.55 * v + 0.45 * v * v); at(g, x, y, z); g.scale.setScalar(q.kind === 'makura' ? 1.1 : 1.45); g.rotation.set(q.kind === 'egg' ? 0 : q.t * 2 + q.r, q.t * 1.5, q.kind === 'egg' ? 0 : q.t * 1.7);
        if (v >= 0.94 && !q.done && Math.abs(q.x - m.px) < 1.12 && v < 1.12) { q.done = q.end = 1; m.jig = 1; if (q.kind === 'makura') { snd('boyon'); hurt(3.4); spark(q.x, 3.2, 0, 0xffffff, 26, 5); } else { m.n++; snd('catch', Math.min(9, m.n)); snd('poff', 0, 1.4); X.buzz(10); X.comboUp(); spark(q.x, 3.2, 0, 0xffe0a0, 10, 3); const c = FOOD[q.kind](), a = m.n * 2.4, rr = 0.62 * Math.sqrt(rnd()); c.scale.setScalar(0.75); c.position.set(Math.cos(a) * rr, 0.84 + m.n * 0.045, Math.sin(a) * rr); c.rotation.set(-1.3 + rnd() * 0.5, 0, rnd() * 6); if (q.kind === 'egg') c.rotation.set(0, 0, 0); pile.add(c); } } if (v > 1.7) q.end = 1; }
      m.list = m.list.filter(q => !q.end); if (m.n >= m.need) { snd('gyudon'); snd('eat'); return 1; }
    },
    cam() { frame(0, 3.55, 6.3, 6.5, PAD(), 1.5); },
    pose(m, hero, H) { hero.rotation.z = clamp(-m.vx * 0.035, -0.28, 0.28); arms(H, -2.95, 0.42, -0.2); H.head.rotation.set(-0.3, 0, 0); bowl.visible = true; bowl.position.set(hero.position.x + m.vx * 0.02, hero.position.y + 2.12, hero.position.z); bowl.rotation.set(0, 0, hero.rotation.z * 0.8 + Math.sin(S.t * 9) * 0.02); bowl.scale.set(1.18 + m.jig * 0.08, 1.18 - m.jig * 0.12, 1.18 + m.jig * 0.08); },
  };

  // ================================================================ 8. 床と天井を行き来
  const CEILY = 4.9, tileT = cv(256, 256, (c, w, h) => { c.fillStyle = '#c89a3e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = 'rgba(' + (rnd() < 0.5 ? '255,232,160' : '110,70,20') + ',' + rnd() * 0.3 + ')'; c.fillRect(rnd() * w, rnd() * h, 2, 2); } c.strokeStyle = '#6a4614'; c.lineWidth = 7; c.strokeRect(0, 0, w, h); c.strokeStyle = 'rgba(255,240,190,.7)'; c.lineWidth = 3; c.strokeRect(12, 12, w - 24, h - 24); }, true); tileT.repeat.set(3, 26);
  const roof = keep(new THREE.Group()); { const m = std({ map: tileT, roughness: 0.45, emissive: 0xffffff, emissiveMap: tileT, emissiveIntensity: 0.3, side: THREE.DoubleSide }), e = glow(0xffd23e); for (const y of [0.03, CEILY]) { put(roof, new THREE.PlaneGeometry(6.5, 56).rotateX(y > 1 ? Math.PI / 2 : -Math.PI / 2), m, 0, y, -20).castShadow = false; for (const s of [-1, 1]) put(roof, box(0.09, 0.09, 56), e, s * 3.25, y, -20); } }
  const sandM = std({ color: 0xffcf5a, roughness: 0.9, emissive: 0xa86a10, emissiveIntensity: 0.65 }), piles = pool(9, () => { const g = new THREE.Group(); for (const x of LANES) put(g, new THREE.ConeGeometry(1.25, 2.9, 26, 1).translate(0, 1.45, 0), sandM, x, 0, 0); return g; }), glass = keep(sized('hourglass', 3.4)), V0 = 15;
  const life = {
    duel: 'glide', low: () => 100 + clamp(X.vp().vw * 0.22, 78, 100),
    start(b, m) { b.wd = 24; b.tx = 0; S.tx = 0; const k = 1 - m.r * 0.045; let t = 1.7, run = 0, sd = 0; m.q = []; for (let i = 0; i < 10 + m.r; i++) { if (i) { const same = run < 1 && rnd() < 0.24; if (same) run++; else { sd = 1 - sd; run = 0; } t += (same ? 0.7 : pick([0.78, 0.92, 1.12])) * k; } m.q.push({ t, s: sd }); } Object.assign(m, { t0: 0, side: 0, f: 0, was: S.upN || 0 }); },
    flip(m) { m.side = 1 - m.side; snd('dash', 0.7); snd('boyon', 0, m.side ? 1.4 : 1.1); X.buzz(12); spark(S.x, m.side ? 0.2 : CEILY - 0.2, 0, 0xffe07a, 12, 3); },
    press(b, m, d) { if (!d) this.flip(m); },
    tick(b, m, dt) {
      m.t0 += dt; if ((S.upN || 0) !== m.was) { if (((S.upN || 0) - m.was) % 2) this.flip(m); m.was = S.upN || 0; }   /* 押した回数で数える（とても短いタップも落とさない） */ m.f = clamp(m.f + (m.side ? 1 : -1) * dt / 0.17, 0, 1); roof.visible = true; roof.position.z = -S.z; tileT.offset.y = (S.z / 56 * 26) % 1; S.gauge = clamp(m.t0 / m.q[m.q.length - 1].t, 0, 1);
      at(glass, 0, CEILY / 2, 15); glass.rotation.set(0, S.t * 0.5, smooth(m.f) * Math.PI); hide(piles); let n = 0;
      for (const q of m.q) { const d = (q.t - m.t0) * V0; if (d < 45 && d > -4 && n < 9) { const g = piles[n++]; at(g, 0, q.s ? CEILY : 0, d); g.rotation.z = q.s ? Math.PI : 0; } if (!q.done && m.t0 >= q.t) { q.done = 1; if (q.s ? m.f > 0.45 : m.f < 0.55) { if (hurt(3.6)) spark(S.x, q.s ? CEILY - 1 : 1, 0, 0xffcf5a, 40, 6); } else { X.comboUp(); snd('catch', Math.min(9, m.q.indexOf(q))); } } }
      if (rnd() < dt * 30) X.burst(W.set((rnd() - 0.5) * 6, m.side ? 0.3 : CEILY - 0.3, -(S.z + 4 + rnd() * 8)), 0xffe07a, 1, 0.5, m.side ? 3 : 0.2, m.side ? -3 : 5);
      if (m.t0 > m.q[m.q.length - 1].t + 0.35) return 1;
    },
    cam() { frame(0, CEILY / 2, 5.0, 5.3, this.low(), 0.15); },
    pose(m, hero) { const f = smooth(m.f); hero.position.y = f * CEILY; hero.rotation.z = f * Math.PI; },
  };

  // ================================================================ 口
  const PLAY = { mash, guard, slow, bomb, safe, score, full, life }; let cur = null, M = null, B = null;
  function leave() { if (cur && cur.end) cur.end(M); cur = M = null; if (B) { B.yawn = 0; B = null; } S.play = ''; S.playT = null; S.up = false; for (const o of TOOLS) o.visible = false; S.tx = LANES[LANES.reduce((a, x, i) => Math.abs(x - S.x) < Math.abs(LANES[a] - S.x) ? i : a, 0)]; }
  return {
    TOOLS, PLAY, leave, outline,
    start(kind, b, m) { cur = PLAY[kind]; M = m; B = b; S.play = kind; S.y = 0; S.vy = 0; S.air = false; S.slide = 0; S.up = false; S.hold = 0; cur.start(b, m); S.duel = cur.duel; S.playT = CFG.playTime[kind] || null; S.gauge = 0; X.say('p_' + kind); cur.cam(m); },
    tick(b, m, dt) {
      if (!cur) return 1; const r = cur.tick(b, m, dt); if (r) return r;
      if (cur === safe && m.st !== 'cut') S.playT = null;   // けずり終わったら、残り時間は消す
      if (S.playT !== null) {   // 残り時間
        const was = S.playT; S.playT -= dt; if (S.playT < 5 && Math.ceil(S.playT) < Math.ceil(was) && S.playT > 0) snd('click');
        if (S.playT <= 0) { S.playT = CFG.playTime[S.play] * CFG.playAgain; S.safe = 0; snd('boom', 0, 0.7); X.shake(0.6); hurt(CFG.playHurt); }
      }
    },
    press(d) { if (!cur) return false; cur.press && cur.press(B, M, d); return true; },
    ptr(k, e) { return !!(cur && cur.ptr && cur.ptr(B, M, k, e)); },
    cam() { if (cur && M) cur.cam(M); return view; },
    pose(hero, H) { if (cur && M && cur.pose) cur.pose(M, hero, H); },
  };
}
