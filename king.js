// ホリダッシュ：眠気の大王（塔のてっぺん）
// 塔で選んできた力を、始まってすぐ全部うばう。うばった力1つにつき、独自の遊びが1つ（power.js）
// やりとげると、その力が飛び出して戻ってくる（= 1回当てた）。取り返した力は、その場でまた効く。最後は、まぶたの連打（boss.js の lids）
import * as THREE from 'three';
import { makePowers } from './power.js?v=172';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function makeKing(X, K) {
  const { S, scene, models, LANES, haloTex } = X, { MV, to, std, lit, box, ball, cyl, put, end, laneX, snd } = K, rnd = Math.random, W = new THREE.Vector3(), W2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const TOOLS = [], keep = o => { o.visible = false; scene.add(o); TOOLS.push(o); return o; }, glow = (color, o = {}) => { const m = lit({ color, ...o }); m.userData.glow = true; return m; };
  const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const P = window.POWERS, IDS = P.map(p => p.id), iconOf = id => P.find(p => p.id === id).icon;

  // ---------------------------------------------------------------- 形
  const sized = (kind, size) => { const g = new THREE.Group(), m = (models[kind] || models.alarm).clone(), bx = new THREE.Box3().setFromObject(m), c = bx.getCenter(new THREE.Vector3()), s = bx.getSize(new THREE.Vector3()), k = size / Math.max(s.x, s.y, s.z); m.position.sub(c).multiplyScalar(k); m.scale.multiplyScalar(k); g.add(m); return g; };
  const COL = { mash: 0xffa040, guard: 0xff5a5a, slow: 0x7ad0ff, bomb: 0xffd84a, safe: 0xffb060, score: 0xc08aff, life: 0xffe9a0, full: 0xff8a5a };
  const orbs = {}; for (const id of IDS) { const g = sized(iconOf(id), 1), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: COL[id], opacity: 0.8, ...ADD })); h.scale.setScalar(2.3); g.add(h); orbs[id] = keep(g); }
  const hideTools = () => { for (const o of TOOLS) o.visible = false; };

  // ---------------------------------------------------------------- 始まり: 力を全部うばう
  const INTRO = 2.9, GAP = 0.22;
  function begin(b) {
    const mix = a => a.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]), own = mix(IDS.filter(id => S.pw[id])), all = own.concat(mix(IDS.filter(id => !S.pw[id]))).slice(0, b.d.steal);
    let s = mix(all); if (s.indexOf('full') < 2 && s.includes('full')) { s = s.filter(x => x !== 'full'); s.splice(3, 0, 'full'); }   // 牛丼は布団が遠のくので、中ほどに
    b.steal = s; b.own = own; b.got = {}; b.gt = 0; b.max = b.hp = s.length + 1; b.list = s.map(() => 'steal').concat('lids'); b.icons = s.map(iconOf); b.wait = 0.7; X.blowItems(90);
  }
  function pre(b, dt) {
    if (b.id !== 'king' || b.gt >= INTRO || b.dead > 0) return false; const t0 = b.gt; b.gt += dt; b.steady = b.gt < INTRO; b.tx = 0; b.wd = 12; S.safe = Math.max(S.safe, 0.15);
    b.steal.forEach((id, i) => { const s = 0.75 + i * GAP; if (t0 < s && b.gt >= s) { delete S.pw[id]; if (id === 'life' && S.lives > 1) { S.lives--; b.life = 1; } snd('whoosh', 0, 0.8 + i * 0.09); X.burst(W.set(S.x, 1.3, -S.z), COL[id], 16, 3, 3, 4, -S.speed); X.shake(0.14); } });
    if (t0 < 0.4 && b.gt >= 0.4) { snd('roar2'); X.flash('bad'); X.shake(0.5); } if (t0 < 2.4 && b.gt >= 2.4) { snd('roar'); X.shake(0.6); }
    if (b.gt >= INTRO) b.wd = null; return true;
  }
  // うばった力は、大王のまわりを回る。使っている力は、手の上で大きく光る
  function orbit(b) {
    if (S.mode === 'fall') { for (const id of IDS) orbs[id].visible = false; return; }
    if (b.m && b.m.id === 'steal' && b.m.p !== 'cast') return;
    const o = b.o.position, s = b.o.scale.x, n = b.steal.length, m = b.m; if (b.dead > 0) return;
    b.steal.forEach((id, i) => {
      const g = orbs[id]; if (b.got[id] || m && m.pw === id && m.p === 'drop') { if (b.got[id]) g.visible = false; return; }
      const a = i / n * TAU + b.t * 0.9, u = clamp((b.gt - 0.75 - i * GAP) / 0.75, 0, 1); if (u <= 0) { g.visible = false; return; } g.visible = true;
      W.set(o.x + Math.cos(a) * 2.7 * s, o.y + 3.1 * s + Math.sin(a * 2) * 0.25, o.z + Math.sin(a) * 1.9 * s); let k = 1.25;
      if (m && m.pw === id) { const q = smooth(m.t / 0.5); W.lerp(W2.set(o.x - 1.9 * s, o.y + 2.7 * s, o.z + 1.5 * s), q); k = lerp(k, 2.3 + 0.15 * Math.sin(b.t * 14), q); }
      if (u < 1) { const e = smooth(u); W.lerp(W2.set(S.x, 1.3, -S.z), 1 - e); W.y += Math.sin(e * Math.PI) * 2.2; k = lerp(0.5, k, e); }
      g.position.copy(W); g.scale.setScalar(k); g.rotation.y = b.t * 2 + i;
    });
  }

  // ---------------------------------------------------------------- 力ごとの遊び（中身は power.js）
  const PW = makePowers(X, K); TOOLS.push(...PW.TOOLS);
  MV.steal = {
    first: 'cast',
    start(b, m) { m.r = b.max - b.hp; m.pw = b.steal[m.r]; b.wd = 12; b.tx = 0; snd('micro'); X.shake(0.2); },
    tick(b, m, dt) {
      const now = m.pt;
      if (m.p === 'cast') { hideTools(); orbit(b); if (rnd() < dt * 26) X.burst(orbs[m.pw].position, COL[m.pw], 3, 2, 2, 3); if (now > 0.95 && !S.air) { to(m, 'run'); hideTools(); snd('roar2'); b.toss = 0.22; PW.start(m.pw, b, m); } return; }
      if (m.p === 'run') { if (PW.tick(b, m, dt)) { PW.leave(); m.own = 0; S.duel = ''; S.gauge = null; b.run = 1; b.wd = 9; to(m, 'back'); snd('dash', 0.8); X.shake(0.3); } return; }
      // 力が、大王の手から飛び出して、主人公にもどってくる
      const g = orbs[m.pw], k = clamp(now / 0.6, 0, 1), e = k * k; g.visible = true; W.set(b.o.position.x, b.o.position.y + 2.6, b.o.position.z + 1).lerp(W2.set(S.x, 1.3, -S.z), e); W.y += Math.sin(k * Math.PI) * 2.4; g.position.copy(W); g.scale.setScalar(lerp(2.2, 1.1, k)); g.rotation.y = b.t * 9; if (rnd() < dt * 60) X.burst(W, COL[m.pw], 2, 1.5, 1.5, 3); if (k >= 1) take(b, m);
    },
    end() { PW.leave(); hideTools(); },
  };
  function take(b, m) {
    const id = m.pw; b.got[id] = 1; if (b.own.includes(id)) S.pw[id] = 1; if (id === 'life' && b.life) { b.life = 0; S.lives = Math.min(3, S.lives + 1); } if (id === 'full') S.gap = Math.min(X.CFG.gapMax, S.gap + 4); W.set(S.x, 1.2, -S.z); X.burst(W, COL[id], 50, 6, 4, 6); X.starBurst(W.clone(), 10, COL[id], 0.8, 6); X.ring(W2.set(S.x, 0, -S.z), COL[id], 0.4, 5, 0.5); snd('rare'); snd('wake');
    b.off = 0.6; end(b, true, 1.1);
  }
  return { TOOLS, begin, pre, orbit, leave: PW.leave, press: PW.press, ptr: PW.ptr, cam: PW.cam, pose: PW.pose, PLAY: PW.PLAY, outline: PW.outline };
}
