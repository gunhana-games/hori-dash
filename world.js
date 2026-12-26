// ホリダッシュ：走る道（屋敷の廊下・夜の商店街・鳥居の参道・屋根の上）を組み立てる。
// 1区間（CHUNK メートル）ごとの形を先に作っておき、main.js が奥へ奥へと並べる。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CHUNK = 16;      // 1区間の長さ
export const HALF = 3.3;      // 道の半分の幅
const TAU = Math.PI * 2;

// ---- 乱数（道の形は毎回同じでよいので、決まった種）----
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ================================================================ 絵（その場で描く）
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1, srgb = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function noise(g, w, h, n, a, r) { for (let i = 0; i < n; i++) { const v = r() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } }

// 板の床（つやのある、こい色の木）。板は奥へ向かって長い
function woodFloor() {
  const [c, g] = canvas(512, 1024), [b, gb] = canvas(512, 1024), r = rng(11);
  for (let i = 0; i < 4; i++) {
    const x = i * 128, t = 0.82 + r() * 0.3;
    for (let k = 0; k < 2; k++) {
      const y0 = k ? 512 + (r() * 300 | 0) - 150 : -200, y1 = k ? 1224 : 512 + 300;
      g.fillStyle = `rgb(${96 * t * (k ? 1.08 : 1) | 0},${56 * t | 0},${28 * t | 0})`; g.fillRect(x, y0, 128, y1 - y0);
    }
    for (let j = 0; j < 46; j++) { g.strokeStyle = `rgba(${r() > 0.5 ? '255,200,140' : '30,12,4'},${0.04 + r() * 0.09})`; g.lineWidth = 1 + r() * 2; const px = x + r() * 128; g.beginPath(); g.moveTo(px, 0); g.bezierCurveTo(px + r() * 14 - 7, 340, px + r() * 14 - 7, 680, px + r() * 10 - 5, 1024); g.stroke(); }
    g.fillStyle = 'rgba(10,4,2,0.9)'; g.fillRect(x, 0, 3, 1024);
    gb.fillStyle = '#8a8a8a'; gb.fillRect(x, 0, 128, 1024); gb.fillStyle = '#1a1a1a'; gb.fillRect(x, 0, 4, 1024);
  }
  noise(gb, 512, 1024, 5000, 0.08, r);
  return [tex(c), tex(b, 1, 1, false)];
}
// 障子（紙と格子）。外の月明かりで、ぼんやり光る
function shojiTex() {
  const [c, g] = canvas(256, 512), r = rng(5);
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#f4f0e4'); gr.addColorStop(0.6, '#e9e6dc'); gr.addColorStop(1, '#c9c6bd');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(120,130,160,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(r() * 256, r() * 512, 30 + r() * 60, 20 + r() * 50, 0, 0, TAU); g.fill(); }
  g.fillStyle = '#20140c';
  for (let i = 0; i <= 4; i++) g.fillRect(i * 64 - 3, 0, 6, 512);
  for (let j = 0; j <= 6; j++) g.fillRect(0, j * 73 - 3, 256, 6);
  g.fillRect(0, 430, 256, 82); g.fillStyle = '#3a2516'; g.fillRect(8, 440, 240, 64);
  return tex(c);
}
// ふすま（金地に、松と山）
function fusumaTex() {
  const [c, g] = canvas(512, 512), r = rng(8);
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#c9a653'); gr.addColorStop(1, '#a8813a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,235,170,${r() * 0.12})`; g.fillRect(r() * 512, r() * 512, 10 + r() * 20, 2); }
  g.fillStyle = 'rgba(60,70,90,0.35)'; g.beginPath(); g.moveTo(0, 330); g.lineTo(120, 190); g.lineTo(200, 260); g.lineTo(310, 150); g.lineTo(430, 270); g.lineTo(512, 220); g.lineTo(512, 400); g.lineTo(0, 400); g.fill();
  for (let k = 0; k < 3; k++) {
    const bx = 70 + k * 180, by = 420; g.strokeStyle = '#2b1a10'; g.lineWidth = 12; g.beginPath(); g.moveTo(bx, 512); g.quadraticCurveTo(bx + 30, by, bx - 10 + k * 12, 280 + k * 20); g.stroke();
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${28 + r() * 20 | 0},${70 + r() * 30 | 0},${40 + r() * 20 | 0},0.95)`; g.beginPath(); g.ellipse(bx - 60 + r() * 130, 250 + k * 20 + r() * 110, 46 + r() * 26, 14 + r() * 8, 0, 0, TAU); g.fill(); }
  }
  g.strokeStyle = '#1a0f08'; g.lineWidth = 12; g.strokeRect(0, 0, 512, 512); g.fillStyle = '#1a0f08'; g.fillRect(250, 0, 12, 512);
  g.fillStyle = '#0c0806'; g.beginPath(); g.arc(226, 270, 12, 0, TAU); g.arc(286, 270, 12, 0, TAU); g.fill();
  return tex(c);
}
// 石だたみ（商店街）。まん中に色タイルの帯
function paveTex() {
  const [c, g] = canvas(512, 512), [b, gb] = canvas(512, 512), r = rng(21);
  gb.fillStyle = '#888'; gb.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const ox = (y % 2) * 32, t = 0.8 + r() * 0.35, mid = x === 3 || x === 4;
    g.fillStyle = mid ? `rgb(${128 * t | 0},${74 * t | 0},${62 * t | 0})` : `rgb(${92 * t | 0},${94 * t | 0},${104 * t | 0})`;
    g.fillRect(x * 64 + ox - 64, y * 64, 64, 64); g.fillRect(x * 64 + ox, y * 64, 64, 64);
    g.strokeStyle = 'rgba(12,12,16,0.9)'; g.lineWidth = 3; g.strokeRect(x * 64 + ox, y * 64, 64, 64); g.strokeRect(x * 64 + ox - 512, y * 64, 64, 64);
    gb.strokeStyle = '#222'; gb.lineWidth = 5; gb.strokeRect(x * 64 + ox, y * 64, 64, 64); gb.strokeRect(x * 64 + ox - 512, y * 64, 64, 64);
  }
  noise(g, 512, 512, 7000, 0.05, r); noise(gb, 512, 512, 6000, 0.1, r);
  for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(20,24,40,${0.1 + r() * 0.14})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 30 + r() * 70, 14 + r() * 30, r() * 3, 0, TAU); g.fill(); }
  return [tex(c), tex(b, 1, 1, false)];
}
// 石の参道（大きさのちがう石、すき間にこけ）
function slabTex() {
  const [c, g] = canvas(512, 512), [b, gb] = canvas(512, 512), r = rng(31);
  g.fillStyle = '#1c2a18'; g.fillRect(0, 0, 512, 512); gb.fillStyle = '#303030'; gb.fillRect(0, 0, 512, 512);
  let y = 0;
  while (y < 512) {
    const h = 70 + (r() * 3 | 0) * 29; let x = -(r() * 80 | 0);
    while (x < 512) {
      const w = 90 + r() * 120, t = 0.75 + r() * 0.4;
      g.fillStyle = `rgb(${100 * t | 0},${104 * t | 0},${100 * t | 0})`; g.fillRect(x + 4, y + 4, w - 8, h - 8);
      gb.fillStyle = '#909090'; gb.fillRect(x + 5, y + 5, w - 10, h - 10);
      if (r() > 0.6) { g.fillStyle = 'rgba(50,90,40,0.35)'; g.beginPath(); g.ellipse(x + r() * w, y + r() * h, 20 + r() * 30, 10 + r() * 18, r() * 3, 0, TAU); g.fill(); }
      x += w;
    }
    y += h;
  }
  noise(g, 512, 512, 9000, 0.06, r); noise(gb, 512, 512, 7000, 0.12, r);
  return [tex(c), tex(b, 1, 1, false)];
}
// 瓦の屋根（横にならぶ丸い瓦）
function kawaraTex() {
  const [c, g] = canvas(256, 256), [b, gb] = canvas(256, 256), r = rng(41);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const px = x * 64, py = y * 64, t = 0.8 + r() * 0.3;
    const gr = g.createLinearGradient(px, 0, px + 64, 0); gr.addColorStop(0, `rgb(${20 * t | 0},${26 * t | 0},${38 * t | 0})`); gr.addColorStop(0.45, `rgb(${74 * t | 0},${86 * t | 0},${108 * t | 0})`); gr.addColorStop(1, `rgb(${16 * t | 0},${20 * t | 0},${30 * t | 0})`);
    g.fillStyle = gr; g.fillRect(px, py, 64, 64);
    const gy = g.createLinearGradient(0, py, 0, py + 64); gy.addColorStop(0, 'rgba(0,0,0,0.55)'); gy.addColorStop(0.16, 'rgba(0,0,0,0)'); gy.addColorStop(0.9, 'rgba(160,180,220,0.14)'); gy.addColorStop(1, 'rgba(200,215,255,0.3)');
    g.fillStyle = gy; g.fillRect(px, py, 64, 64);
    const hb = gb.createLinearGradient(px, 0, px + 64, 0); hb.addColorStop(0, '#202020'); hb.addColorStop(0.5, '#e0e0e0'); hb.addColorStop(1, '#202020'); gb.fillStyle = hb; gb.fillRect(px, py, 64, 64);
    gb.fillStyle = 'rgba(0,0,0,0.7)'; gb.fillRect(px, py, 64, 6);
  }
  return [tex(c), tex(b, 1, 1, false)];
}
// ぬり壁・土・コンクリートの、ざらつき
function roughTex(base, seed, amp = 0.1) {
  const [c, g] = canvas(256, 256), r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 9000, amp, r);
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 20 + r() * 60, 10 + r() * 40, r() * 3, 0, TAU); g.fill(); }
  return tex(c);
}
// シャッター
function shutterTex() {
  const [c, g] = canvas(128, 256), r = rng(51);
  for (let y = 0; y < 256; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#8d9299'); gr.addColorStop(0.5, '#5a5e66'); gr.addColorStop(1, '#2b2d33'); g.fillStyle = gr; g.fillRect(0, y, 128, 16); }
  noise(g, 128, 256, 1500, 0.08, r); return tex(c);
}
// 灯りのついた店先（格子の窓と、のれん）。word = のれんの字
function shopTex(word, noren, seed) {
  const [c, g] = canvas(512, 384), r = rng(seed);
  const gr = g.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, '#ffd58a'); gr.addColorStop(1, '#f2a34a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 384);
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(120,60,20,${0.1 + r() * 0.2})`; g.fillRect(40 + r() * 420, 150 + r() * 200, 30 + r() * 60, 30 + r() * 90); }
  g.fillStyle = '#1c110a'; for (let i = 0; i <= 8; i++) g.fillRect(i * 64 - 4, 0, 8, 384); g.fillRect(0, 372, 512, 12); g.fillRect(0, 250, 512, 8);
  g.fillStyle = '#ffe0a0'; g.fillRect(196, 120, 120, 264); g.fillStyle = '#1c110a'; g.fillRect(190, 120, 6, 264); g.fillRect(316, 120, 6, 264);
  g.fillStyle = noren; g.fillRect(30, 0, 452, 122);
  for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(30 + i * 113 - 2, 40, 4, 84); }
  g.fillStyle = '#fff6e0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 84px "FiDela","FiMaru",sans-serif';
  const chars = [...word]; chars.forEach((ch, i) => g.fillText(ch, 256 + (i - (chars.length - 1) / 2) * 113, 64));
  return tex(c);
}
// たて長の看板（そで看板）
function signTex(word, bg, fg) {
  const [c, g] = canvas(128, 384); g.fillStyle = bg; g.fillRect(0, 0, 128, 384); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 112, 368);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const chars = [...word]; g.font = `400 ${Math.min(96, 330 / chars.length)}px "FiDela","FiMaru",sans-serif`;
  chars.forEach((ch, i) => g.fillText(ch, 64, 192 + (i - (chars.length - 1) / 2) * (340 / chars.length)));
  return tex(c);
}
// アーケードの入口の、横長の看板
function archTex(word) {
  const [c, g] = canvas(1024, 256); g.fillStyle = '#fff3d6'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#a8241c'; g.lineWidth = 12; g.strokeRect(14, 14, 996, 228);
  g.fillStyle = '#a8241c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 150px "FiDela","FiMaru",sans-serif'; g.fillText(word, 512, 136, 930);
  return tex(c);
}
// ビルの窓（暗い壁に、ところどころ灯り）
function windowsTex(seed, lit = 0.35) {
  const [c, g] = canvas(256, 512), [e, ge] = canvas(256, 512), r = rng(seed);
  g.fillStyle = '#141a2c'; g.fillRect(0, 0, 256, 512); ge.fillStyle = '#000'; ge.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 6; x++) {
    const on = r() < lit, px = 14 + x * 40, py = 10 + y * 31, warm = r() > 0.3;
    g.fillStyle = on ? (warm ? '#ffd98a' : '#bfe0ff') : '#0b0f1c'; g.fillRect(px, py, 26, 18);
    if (on) { ge.fillStyle = warm ? '#ffc060' : '#9fd0ff'; ge.fillRect(px, py, 26, 18); }
  }
  return [tex(c), tex(e)];
}
// 灯りが床に落とす、まるい光
function poolTex() {
  const [c, g] = canvas(128, 128); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}
// 空（上が深い色、地平に向かって明るい。星つき）
function skyTex(top, mid, low, stars, seed) {
  const [c, g] = canvas(1024, 512), r = rng(seed);
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, top); gr.addColorStop(0.42, mid); gr.addColorStop(0.52, low); gr.addColorStop(1, low); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < stars; i++) { const y = Math.pow(r(), 1.6) * 250, s = r(); g.fillStyle = `rgba(${220 + r() * 35 | 0},${225 + r() * 30 | 0},255,${0.25 + s * 0.75})`; g.beginPath(); g.arc(r() * 1024, y, s > 0.96 ? 1.9 : s > 0.8 ? 1.2 : 0.7, 0, TAU); g.fill(); }
  // 天の川のような、うすい帯
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(150,170,255,${0.012 + r() * 0.02})`; const x = r() * 1024; g.beginPath(); g.ellipse(x, 60 + x * 0.12 + r() * 40, 60 + r() * 90, 14 + r() * 20, 0.12, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function moonTex() {
  const [c, g] = canvas(512, 512), r = rng(77);
  let gr = g.createRadialGradient(256, 256, 100, 256, 256, 256); gr.addColorStop(0, 'rgba(190,210,255,0.55)'); gr.addColorStop(0.45, 'rgba(120,150,255,0.16)'); gr.addColorStop(1, 'rgba(80,110,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  gr = g.createRadialGradient(226, 226, 10, 256, 256, 124); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.7, '#f2f1e6'); gr.addColorStop(1, '#cfd3d8'); g.fillStyle = gr; g.beginPath(); g.arc(256, 256, 122, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(256, 256, 122, 0, TAU); g.clip();
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(150,158,175,${0.12 + r() * 0.2})`; g.beginPath(); g.ellipse(150 + r() * 220, 150 + r() * 220, 10 + r() * 38, 8 + r() * 30, r() * 3, 0, TAU); g.fill(); }
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function cloudTex() {
  const [c, g] = canvas(256, 128), r = rng(88);
  for (let i = 0; i < 26; i++) { const x = 40 + r() * 176, y = 50 + r() * 36, s = 18 + r() * 34; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); }
  return new THREE.CanvasTexture(c);
}

function waveTex() {   // 海の、さざ波（でこぼこ用）
  const [c, g] = canvas(256, 256), r = rng(71); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const x = r() * 256, y = r() * 256, w = 10 + r() * 34, v = r() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${0.05 + r() * 0.1})`; g.beginPath(); g.ellipse(x, y, w, 1.5 + r() * 2.5, 0, 0, Math.PI * 2); g.fill(); }
  const t = tex(c, 60, 4, false); return t;
}
function puffTex() {   // 雲の、もこもこ（でこぼこ用）
  const [c, g] = canvas(256, 256), r = rng(72); g.fillStyle = '#707070'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) { const x = r() * 256, y = r() * 256, s = 14 + r() * 30; for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x + dx - s, y + dy - s, s * 2, s * 2); } }
  return tex(c, 2, 4, false);
}
function ekiTex(word) {   // 駅名の板
  const [c, g] = canvas(512, 112); g.fillStyle = '#f4f6f2'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1f7a5a'; g.fillRect(0, 84, 512, 12);
  g.fillStyle = '#16181c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 50px "Zen Maru Gothic", sans-serif'; g.fillText(word.replace(/通り$/, ''), 256, 44);
  g.font = '700 15px sans-serif'; g.fillStyle = '#444'; g.fillText('← ねむい　　　　　　　　　　　　　　おきる →', 256, 104);
  return tex(c);
}

// ================================================================ 部品を集めて、質感ごとに1つにまとめる
class Kit {
  constructor() { this.parts = new Map(); this.lamps = []; this.extra = []; }
  push(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m); if (geo.index) { const g2 = geo.toNonIndexed(); geo.dispose(); geo = g2; }
    for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') geo.deleteAttribute(n);
    if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(geo);
  }
  // 箱。tile = 絵1枚ぶんの長さ（メートル）。0 なら面いっぱいに1枚
  box(w, h, d, mat, x, y, z, tile = 0, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tile) { const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); } }
    this.push(g, mat, x, y, z, rx, ry, rz);
  }
  // 水平な板（上向き）
  floor(w, len, mat, x, y, z, tx = 1, tz = 1) {
    const g = new THREE.PlaneGeometry(w, len); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tx, uv.getY(i) * len / tz);
    this.push(g, mat, x, y, z);
  }
  // 壁の面（ry で向き）。u, v = 絵をくり返す回数
  wall(w, h, mat, x, y, z, ry, u = 1, v = 1) {
    const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    this.push(g, mat, x, y, z, 0, ry, 0);
  }
  cyl(r1, r2, h, mat, x, y, z, seg = 12, rx = 0, rz = 0) { this.push(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, rx, 0, rz); }
  ball(r, mat, x, y, z, sx = 1, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(sx, sy, sz); this.push(g, mat, x, y, z); }
  pool(size, mat, x, y, z, sz = 1) { const g = new THREE.PlaneGeometry(size, size * sz); g.rotateX(-Math.PI / 2); this.push(g, mat, x, y, z); }
  lamp(x, y, z, color, power = 1) { this.lamps.push([x, y, z, color, power]); }
  build() {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list, false); list.forEach(g => g.dispose());
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = !mat.transparent && !mat.userData.glow; m.castShadow = false; if (mat.transparent) m.renderOrder = 2; m.matrixAutoUpdate = false; grp.add(m);
    }
    grp.userData.lamps = this.lamps; return grp;
  }
}

// ================================================================ 世界を作る
export function makeWorld(renderer, signs) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const glow = (color, k = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }); m.userData.glow = true; return m; };
  const poolT = poolTex();
  const pool = color => { const m = new THREE.MeshBasicMaterial({ map: poolT, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, fog: true }); m.polygonOffset = true; m.polygonOffsetFactor = -2; return m; };
  const [woodT, woodB] = woodFloor(), shojiT = shojiTex(), fusumaT = fusumaTex(), [paveT, paveB] = paveTex(), [slabT, slabB] = slabTex(), [kawT, kawB] = kawaraTex(), shutT = shutterTex();
  for (const t of [woodT, woodB, paveT, paveB, slabT, slabB, kawT, kawB]) t.anisotropy = aniso;

  // 写真から作られた質感（色・でこぼこ・つや の3枚組。assets/tex）。rx, ry = くり返す回数、rot = 向き
  const TL = new THREE.TextureLoader();
  const pbr = (name, rx, ry, o = {}, rot = 0) => {
    const load = (k, srgb) => { const t = TL.load('assets/tex/' + name + '_' + k + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.rotation = rot; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return std({ map: load('c', true), normalMap: load('n'), roughnessMap: load('r'), ...o });
  };
  const M = {
    wood: pbr('planks', 2, 1, { color: 0xd8b48c, roughness: 0.5, normalScale: new THREE.Vector2(1.2, 1.2) }, Math.PI / 2),
    beam: std({ color: 0x2a180d, roughness: 0.6 }), darkwood: std({ color: 0x150c07, roughness: 0.55 }), ceil: pbr('planks', 1.5, 1.5, { color: 0x6a4c30, roughness: 0.95 }),
    shoji: std({ map: shojiT, emissiveMap: shojiT, emissive: 0x5d7fd8, emissiveIntensity: 0.9, roughness: 0.95 }),
    fusuma: std({ map: fusumaT, roughness: 0.55, metalness: 0.25, emissiveMap: fusumaT, emissive: 0x4a3a18, emissiveIntensity: 0.5 }),
    kabe: pbr('plaster', 1, 1, { color: 0xb8a98a, roughness: 1 }), plaster: pbr('plaster', 1.5, 1.5, { color: 0x8f8a80, roughness: 1 }),
    paper: glow(0xffc27a, 1.02), paperRed: glow(0xff5a3a, 1.05), paperWhite: glow(0xffe6c0, 0.95),
    moss: pbr('earth', 2, 2, { color: 0x4a6a3a, roughness: 1 }), earth: pbr('earth', 2.5, 2.5, { color: 0x6a6456, roughness: 1 }),
    pine: std({ color: 0x0e2414, roughness: 1 }), trunk: std({ color: 0x241710, roughness: 0.9 }), stone: pbr('rock', 0.6, 0.6, { color: 0xb0b2ac, roughness: 1 }),
    pave: pbr('pave', 2, 2, { color: 0xb8b2aa, roughness: 0.62, normalScale: new THREE.Vector2(1.4, 1.4) }), asphalt: pbr('concrete', 4, 4, { color: 0x30333a, roughness: 0.9 }),
    shutter: std({ map: shutT, roughness: 0.5, metalness: 0.5 }), steel: std({ color: 0x3a3f4a, roughness: 0.45, metalness: 0.7 }),
    slab: pbr('cobble', 2.5, 2.5, { color: 0xb4b8b0, roughness: 0.85, normalScale: new THREE.Vector2(1.6, 1.6) }),
    shu: std({ color: 0xc8361a, roughness: 0.48, emissive: 0x3a0a04, emissiveIntensity: 0.6 }), black: std({ color: 0x0b0b0d, roughness: 0.5 }),
    bamboo: std({ color: 0x2c5a30, roughness: 0.6, emissive: 0x06140a }), bambooLeaf: std({ color: 0x1c3f22, roughness: 1 }),
    kawara: pbr('roof', 0.55, 0.25, { color: 0xdfe8ff, roughness: 0.42, metalness: 0.35, normalScale: new THREE.Vector2(3, 3) }), ridge: std({ color: 0x1b2230, roughness: 0.4, metalness: 0.3 }),
    concrete: pbr('concrete', 2, 2, { color: 0x5a5f6a, roughness: 0.95 }),
    poolWarm: pool(0xffa040), poolBlue: pool(0x6f9cff), poolRed: pool(0xff5030), poolWhite: pool(0xfff0d0),
    // 駅のホーム
    platform: pbr('concrete', 2.5, 2.5, { color: 0x8a9098, roughness: 0.8 }), tenji: std({ color: 0xd9a514, roughness: 0.7, emissive: 0x3a2a00 }), white: std({ color: 0xd8dce0, roughness: 0.7 }),
    gravel: pbr('earth', 3, 3, { color: 0x4a4744, roughness: 1 }), rail: std({ color: 0x9aa4b4, roughness: 0.25, metalness: 0.9 }), tube: glow(0xe6f4ff, 1.05),
    train: std({ color: 0xcfd6de, roughness: 0.35, metalness: 0.55 }), trainLine: std({ color: 0x2f8f6a, roughness: 0.5, emissive: 0x0a2a1c }), trainWin: glow(0xffe9b8, 0.95), poolCool: pool(0xbfe0ff),
    // 海ぞいの桟橋
    deck: pbr('planks', 2, 1, { color: 0xa39682, roughness: 0.75, normalScale: new THREE.Vector2(1.5, 1.5) }, Math.PI / 2), rope: std({ color: 0xb9a57a, roughness: 1 }),
    sea: std({ color: 0x0a1c44, roughness: 0.16, metalness: 0.78, bumpMap: waveTex(), bumpScale: 4 }), poolMoon: pool(0xbcd2ff), hull: std({ color: 0xe8e4da, roughness: 0.6 }),
    // ギター工房
    gtr: [0xb5722e, 0x7a3b1c, 0xd9b06a, 0x23232b, 0xa32a22].map(c => std({ color: c, roughness: 0.28, metalness: 0.05 })), fret: std({ color: 0x2a1a10, roughness: 0.5 }), bulb: glow(0xffd9a0, 1.05),
    // 雲の上
    cloud: std({ color: 0xa9aee6, roughness: 1, emissive: 0x23285e, emissiveIntensity: 0.45, bumpMap: puffTex(), bumpScale: 3 }), star: glow(0xfff3b0, 1.05), ring: glow(0xbfd0ff, 0.9), woolFace: std({ color: 0x23202a, roughness: 0.8 }),
  };
  M.sea.bumpMap.repeat.set(1, 1); M.cloud.bumpMap.repeat.set(1, 1);
  const ekiSign = new THREE.MeshBasicMaterial({ map: ekiTex(window.STREET || '') }); ekiSign.userData.glow = true;
  const bld = [1, 2, 3].map(i => { const [t, e] = windowsTex(60 + i, 0.2 + i * 0.1); return std({ map: t, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.8 }); });
  const NOREN = ['#7a1f1a', '#1f3a6a', '#3a2a5a', '#1f4a3a', '#6a4a1a'];
  const shops = signs.map((w, i) => std({ map: shopTex(w, NOREN[i % NOREN.length], 100 + i), emissiveMap: null, roughness: 0.8 }));
  shops.forEach(m => { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 1.15; });
  const archSign = new THREE.MeshBasicMaterial({ map: archTex(window.STREET || '') }); archSign.userData.glow = true;
  const sideSigns = signs.map((w, i) => { const t = signTex(w, i % 2 ? '#f6e9c8' : '#a8241c', i % 2 ? '#a8241c' : '#fff3d0'); const m = new THREE.MeshBasicMaterial({ map: t }); m.userData.glow = true; return m; });

  // ---------------------------------------------------------------- 屋敷の廊下
  function yashiki(v) {
    const k = new Kit(), r = rng(200 + v), L = CHUNK, H = 6.2, zc = -L / 2;
    k.floor(HALF * 2 + 0.2, L, M.wood, 0, 0, zc, 2.2, 4.4);
    k.floor(HALF * 2 + 0.4, L, M.ceil, 0, H, zc, 3, 3); k.parts.get(M.ceil).at(-1).rotateX(Math.PI).translate(0, 2 * H, 2 * zc);
    for (let i = 0; i < L / 2; i++) {   // はりと柱（2m ごと）
      const z = -i * 2 - 1;
      k.box(HALF * 2 + 0.4, 0.26, 0.2, M.beam, 0, H - 0.13, z);
      for (const sx of [-1, 1]) k.box(0.2, H, 0.2, M.beam, sx * (HALF + 0.05), H / 2, z);
    }
    for (const sx of [-1, 1]) { k.box(0.16, 0.2, L, M.beam, sx * 1.55, H - 0.1, zc); k.box(0.1, 0.3, L, M.darkwood, sx * (HALF + 0.02), 0.15, zc); k.box(0.12, 0.34, L, M.beam, sx * (HALF + 0.02), 2.9, zc); }
    const side = (sx, kind) => {
      const x = sx * (HALF + 0.08), ry = -sx * Math.PI / 2;
      if (kind === 'shoji') { k.wall(L, 2.7, M.shoji, x, 1.5, zc, ry, L / 1.0, 1); k.wall(L, 0.6, M.kabe, x, 3.25, zc, ry, 4, 0.3); }
      else if (kind === 'fusuma') { k.wall(L, 2.7, M.fusuma, x, 1.5, zc, ry, L / 2, 1); k.wall(L, 0.6, M.kabe, x, 3.25, zc, ry, 4, 0.3); }
      else {   // 縁側（庭と月が見える）
        k.box(0.08, 0.08, L, M.beam, x, 0.95, zc); for (let i = 0; i < L / 0.5; i++) k.box(0.05, 0.8, 0.05, M.beam, x, 0.52, -i * 0.5 - 0.25);
        k.wall(L, 0.6, M.kabe, x, 3.25, zc, ry, 4, 0.3);
        k.floor(1.6, L, M.wood, sx * (HALF + 0.95), -0.02, zc, 2.2, 4.4);
        k.floor(26, L, M.moss, sx * (HALF + 14.6), -0.5, zc, 4, 4);
        for (let i = 0; i < 5; i++) {   // 松と庭石
          const px = sx * (HALF + 5 + r() * 14), pz = -r() * L, h = 2.2 + r() * 2.4;
          k.cyl(0.12, 0.2, h, M.trunk, px, h / 2 - 0.5, pz, 6, 0, (r() - 0.5) * 0.5);
          for (let j = 0; j < 4; j++) k.ball(0.9 + r() * 0.7, M.pine, px + (r() - 0.5) * 2.2, h - 0.6 + r() * 1.2, pz + (r() - 0.5) * 2.2, 1.5, 0.42, 1.5);
          k.ball(0.5 + r() * 0.5, M.stone, sx * (HALF + 3 + r() * 6), -0.4, -r() * L, 1.3, 0.7, 1);
        }
        const lz = -4 - r() * 8, lx = sx * (HALF + 3.4);   // 庭の石どうろう
        k.cyl(0.12, 0.16, 1.0, M.stone, lx, 0, lz, 8); k.box(0.42, 0.36, 0.42, M.paper, lx, 0.7, lz); k.cyl(0.02, 0.5, 0.3, M.stone, lx, 1.05, lz, 6); k.pool(4.6, M.poolWarm, lx, -0.48, lz);
        k.pool(7, M.poolBlue, sx * (HALF - 0.6), 0.012, zc, 2.0);
      }
    };
    for (const sx of [-1, 1]) { k.wall(L, H - 3.5, M.kabe, sx * (HALF + 0.08), (H + 3.5) / 2, zc, -sx * Math.PI / 2, 4, 1); k.box(0.12, 0.22, L, M.beam, sx * (HALF + 0.02), 3.6, zc); k.box(0.12, 0.16, L, M.beam, sx * (HALF + 0.02), 4.9, zc); }   // 高いかべ（とんでも天井に届かない）
    const kinds = [['shoji', 'shoji'], ['fusuma', 'engawa'], ['engawa', 'shoji'], ['shoji', 'fusuma']][v % 4];
    side(-1, kinds[0]); side(1, kinds[1]);
    for (const z of [-4, -12]) {   // つり行灯
      const ax = (z < -8 ? 1 : -1) * (HALF - 0.6);   // つり行灯は、かべ寄りに（まん中だと、うしろを追うカメラに当たる）
      k.box(0.03, H - 2.9, 0.03, M.darkwood, ax, (H + 2.9) / 2, z); k.box(0.46, 0.56, 0.46, M.paper, ax, 2.65, z); k.box(0.52, 0.05, 0.52, M.darkwood, ax, 2.94, z); k.box(0.52, 0.05, 0.52, M.darkwood, ax, 2.36, z);
      k.pool(6.4, M.poolWarm, ax * 0.6, 0.014, z); k.lamp(ax, 2.6, z, 0xffa550, 1);
    }
    return k.build();
  }

  // ---------------------------------------------------------------- 夜の商店街
  function shotengai(v) {
    const k = new Kit(), r = rng(300 + v), L = CHUNK, zc = -L / 2;
    k.floor(HALF * 2 + 1.6, L, M.pave, 0, 0, zc, 4.1, 4.1);
    for (const sx of [-1, 1]) {
      k.box(0.3, 0.16, L, M.stone, sx * (HALF + 0.75), 0.08, zc, 1);
      for (let i = 0; i < 4; i++) {
        const z = -i * 4 - 2, x = sx * (HALF + 2.5), si = (v * 4 + i + (sx > 0 ? 5 : 0)) % signs.length, open = (v + i + (sx > 0 ? 1 : 0)) % 3 !== 0, ry = -sx * Math.PI / 2;
        k.box(3, 3.0, 3.9, M.plaster, x, 1.5, z, 3); k.box(3, 2.6, 3.9, M.plaster, x, 4.4, z, 3); k.box(3.4, 0.18, 4.0, M.ridge, x - sx * 0.1, 5.75, z);
        if (open) {
          k.wall(3.5, 2.7, shops[si], x - sx * 1.52, 1.4, z, ry);
          k.box(1.3, 0.1, 3.8, [M.shu, M.steel, M.beam][i % 3], x - sx * 2.05, 2.95, z, 0, 0, 0, sx * 0.3);
          k.pool(5.2, M.poolWarm, x - sx * 2.9, 0.014, z, 1.2); k.lamp(x - sx * 2.6, 1.6, z, 0xffb060, 0.9);
          k.box(0.12, 1.5, 0.5, sideSigns[si], x - sx * 1.9, 4.3, z + 1.4);
        } else { k.wall(3.5, 2.7, M.shutter, x - sx * 1.52, 1.4, z, ry, 3, 1.5); k.box(3.7, 0.2, 0.3, M.steel, x - sx * 1.5, 2.85, z); }
        k.wall(1.1, 0.9, r() > 0.45 ? M.paperWhite : M.black, x - sx * 1.52, 4.5, z + 0.9, ry); k.wall(1.1, 0.9, r() > 0.6 ? M.paper : M.black, x - sx * 1.52, 4.5, z - 0.9, ry);
      }
      for (const z of [-4, -12]) { k.cyl(0.06, 0.08, 4.2, M.steel, sx * (HALF + 0.75), 2.1, z, 8); k.ball(0.22, M.paperWhite, sx * (HALF + 0.75), 4.3, z); k.pool(4.2, M.poolWhite, sx * (HALF + 0.3), 0.016, z); }
    }
    for (const z of [-2, -6, -10, -14]) {   // 道をまたぐ、ちょうちんの列
      const n = 9;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), x = (u - 0.5) * (HALF * 2 + 1.2), y = 7.0 - Math.sin(u * Math.PI) * 0.55; k.ball(0.22, i % 2 ? M.paperRed : M.paperWhite, x, y, z, 1, 1.25, 1); k.box(0.03, 0.16, 0.03, M.black, x, y + 0.34, z); }
      k.box(HALF * 2 + 1.6, 0.03, 0.03, M.black, 0, 7.08, z);
    }
    for (const z of [-0.2, -8.2]) {   // アーケードの骨組み
      k.box(HALF * 2 + 2.2, 0.22, 0.22, M.steel, 0, 8.6, z); for (const sx of [-1, 1]) k.box(0.22, 8.6, 0.22, M.steel, sx * (HALF + 1.0), 4.3, z);
      k.box(4.5, 1.2, 0.12, M.steel, 0, 7.8, z); k.wall(4.3, 1.05, archSign, 0, 7.8, z + 0.07, 0);
    }
    k.lamp(0, 4.4, -6, 0xff7050, 0.8);
    return k.build();
  }

  // ---------------------------------------------------------------- 鳥居の参道
  function sando(v) {
    const k = new Kit(), r = rng(400 + v), L = CHUNK, zc = -L / 2;
    k.floor(HALF * 2 + 0.3, L, M.slab, 0, 0, zc, 4.4, 4.4);
    k.floor(60, L, M.earth, 0, -0.06, zc, 5, 5);
    for (const sx of [-1, 1]) k.box(0.34, 0.2, L, M.stone, sx * (HALF + 0.3), 0.1, zc, 1.5);
    const step = v % 3 === 2 ? 4 : 2;
    for (let i = 0; i < L / step; i++) {   // 鳥居
      const z = -i * step - 1, big = step === 4, px = HALF + (big ? 0.75 : 0.55), h = big ? 7.3 : 6.7, rr = big ? 0.28 : 0.21;
      for (const sx of [-1, 1]) { k.cyl(rr, rr * 1.12, h, M.shu, sx * px, h / 2, z, 10); k.cyl(rr * 1.3, rr * 1.3, 0.5, M.black, sx * px, 0.25, z, 10); }
      k.box(px * 2 + 1.5, 0.26, 0.34, M.shu, 0, h + 0.05, z); k.box(px * 2 + 1.9, 0.14, 0.44, M.black, 0, h + 0.25, z); k.box(px * 2 + 0.5, 0.2, 0.2, M.shu, 0, h - 0.75, z);
      if (i % 4 === 1) { for (const sx of [-1, 1]) { k.box(0.02, h - 3.8, 0.02, M.black, sx * (HALF - 0.35), (h + 2.1) / 2, z); k.box(0.34, 0.5, 0.34, M.paper, sx * (HALF - 0.35), 2.8, z); k.box(0.4, 0.05, 0.4, M.black, sx * (HALF - 0.35), 3.07, z); } k.pool(5, M.poolWarm, 0, 0.014, z); k.lamp(HALF - 0.6, 2.8, z, 0xff9a40, 1); }
    }
    for (const sx of [-1, 1]) for (const z of step === 4 ? [-3, -7, -11, -15] : [-8]) {   // 石どうろう
      const x = sx * (HALF + 1.5); k.cyl(0.14, 0.2, 1.1, M.stone, x, 0.55, z, 8); k.box(0.46, 0.4, 0.46, M.paper, x, 1.3, z); k.cyl(0.04, 0.5, 0.34, M.stone, x, 1.68, z, 6); k.pool(4.4, M.poolWarm, x, -0.04, z);
    }
    for (let i = 0; i < 46; i++) {   // 竹
      const sx = r() > 0.5 ? 1 : -1, x = sx * (HALF + 2.2 + Math.pow(r(), 1.4) * 15), z = -r() * L, h = 8 + r() * 6, lean = (r() - 0.5) * 0.14;
      k.cyl(0.07, 0.1, h, M.bamboo, x, h / 2, z, 6, lean, lean * 0.6);
      k.ball(1.0 + r() * 0.8, M.bambooLeaf, x + lean * 4, h - 0.5, z, 1.3, 0.5, 1.3);
    }
    return k.build();
  }

  // ---------------------------------------------------------------- 屋根の上（床は 4m ごとに分かれていて、穴にできる）
  function yane(v) {
    const k = new Kit(), r = rng(500 + v), L = CHUNK, zc = -L / 2;
    for (const sx of [-1, 1]) {
      k.box(0.36, 0.3, L, M.ridge, sx * (HALF + 0.1), 0.1, zc);
      for (let i = 0; i < 4; i++) {   // かわらの斜面（外へ下る）
        const g = new THREE.PlaneGeometry(5.2, 3.96); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 3, uv.getY(j) * 4);
        k.push(g, M.kawara, sx * (HALF + 2.5), -1.2, -i * 4 - 2, 0, 0, -sx * 0.5);
      }
      if (v % 2 === 0) { const z = -3 - r() * 10; k.box(0.06, 2.6, 0.06, M.steel, sx * (HALF + 0.9), 1.0, z); for (let j = 0; j < 4; j++) k.box(1.2 - j * 0.2, 0.04, 0.04, M.steel, sx * (HALF + 0.9), 1.3 + j * 0.3, z); }
      else { const z = -4 - r() * 8; k.box(0.7, 1.2, 0.7, M.concrete, sx * (HALF + 1.2), 0.1, z); k.box(0.84, 0.14, 0.84, M.ridge, sx * (HALF + 1.2), 0.74, z); }
    }
    // 下の町（灯りのついたビル）
    for (let i = 0; i < 26; i++) {
      const sx = r() > 0.5 ? 1 : -1, x = sx * (HALF + 9 + Math.pow(r(), 1.2) * 60), z = -r() * L, w = 5 + r() * 7, h = 8 + r() * 26, top = -26 + h;
      const mat = bld[i % 3], g = new THREE.BoxGeometry(w, h, w * (0.7 + r() * 0.6)); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.round(w / 4), uv.getY(j) * (h / 16));
      k.push(g, mat, x, top - h / 2, z);
      if (r() > 0.7) k.box(0.4, 0.4, 0.4, M.paperRed, x, top + 0.3, z);
    }
    k.floor(170, L, M.asphalt, 0, -26, zc, 8, 8);
    const grp = k.build();
    // 床の4枚（別べつに消せる）と、その下の建物の壁
    grp.userData.segs = [];
    for (let i = 0; i < 4; i++) {
      const kk = new Kit(), z = -i * 4 - 2;
      kk.floor(HALF * 2 + 0.2, 4, M.kawara, 0, 0, z, 2.2, 1);
      kk.box(HALF * 2, 0.1, 0.28, M.ridge, 0, 0.03, z + 1.9); kk.box(HALF * 2, 0.1, 0.28, M.ridge, 0, 0.03, z - 1.9);
      kk.box(HALF * 2 + 0.2, 26, 3.9, M.concrete, 0, -13.05, z, 4);
      const s = kk.build(); grp.add(s); grp.userData.segs.push(s);
    }
    return grp;
  }

  // ---------------------------------------------------------------- 夜の駅のホーム
  function eki(v) {
    const k = new Kit(), r = rng(600 + v), L = CHUNK, zc = -L / 2, H = 7.6;
    k.floor(HALF * 2 + 0.5, L, M.platform, 0, 0, zc, 3.5, 3.5);
    for (const sx of [-1, 1]) {
      k.box(0.34, 0.02, L, M.tenji, sx * (HALF - 0.3), 0.011, zc); k.box(0.1, 0.02, L, M.white, sx * (HALF + 0.14), 0.011, zc);
      for (let i = 0; i < L / 0.4; i++) k.box(0.3, 0.018, 0.05, M.black, sx * (HALF - 0.3), 0.024, -i * 0.4 - 0.2);   // 点字のみぞ
      k.box(0.3, 1.3, L, M.concrete, sx * (HALF + 0.38), -0.65, zc, 2);
      k.floor(5.2, L, M.gravel, sx * (HALF + 3.1), -1.25, zc, 2.6, 2.6);
      for (const rx of [1.95, 3.4]) { k.box(0.07, 0.15, L, M.rail, sx * (HALF + rx), -1.13, zc); k.box(0.16, 0.03, L, M.steel, sx * (HALF + rx), -1.21, zc); }
      for (let i = 0; i < L / 0.8; i++) k.box(2.4, 0.1, 0.24, M.darkwood, sx * (HALF + 2.68), -1.21, -i * 0.8 - 0.4);
    }
    // 屋根と、けい光灯
    k.box(HALF * 2 + 1.6, 0.1, L, M.steel, 0, H + 0.3, zc); k.floor(HALF * 2 + 1.5, L, M.white, 0, H + 0.24, zc, 4, 4); k.parts.get(M.white).at(-1).rotateX(Math.PI).translate(0, 2 * (H + 0.24), 2 * zc);
    for (const z of [-2, -10]) {
      for (const sx of [-1, 1]) { k.box(0.2, H + 0.3, 0.2, M.steel, sx * (HALF + 0.06), (H + 0.3) / 2, z); k.box(0.34, 0.5, 0.34, M.tenji, sx * (HALF + 0.06), 0.25, z); k.box(1.1, 0.14, 0.14, M.steel, sx * (HALF - 0.45), H - 0.25, z, 0, 0, 0, sx * 0.5); }
      k.box(HALF * 2 + 1.6, 0.22, 0.18, M.steel, 0, H + 0.14, z);
    }
    for (const z of [-2, -6, -10, -14]) for (const sx of [-1, 1]) { k.box(0.1, 0.05, 1.5, M.tube, sx * 1.7, H + 0.17, z); k.box(0.2, 0.04, 1.7, M.steel, sx * 1.7, H + 0.21, z); k.pool(5, M.poolCool, sx * 1.7, 0.014, z, 1.3); }
    k.lamp(0, H - 0.2, -4, 0xcfe6ff, 1); k.lamp(0, H - 0.2, -12, 0xcfe6ff, 1);
    // 駅名の板と、時計
    const sz = v % 2 ? -13 : -5;
    k.box(2.9, 0.72, 0.1, M.steel, 0, H - 0.5, sz); k.wall(2.8, 0.62, ekiSign, 0, H - 0.5, sz + 0.06, 0); for (const sx of [-1, 1]) k.box(0.04, 0.5, 0.04, M.steel, sx * 1.2, H + 0.02, sz);
    const cz = v % 2 ? -5 : -13; k.cyl(0.32, 0.32, 0.1, M.steel, -(HALF - 0.9), H - 0.55, cz, 20, Math.PI / 2); k.cyl(0.27, 0.27, 0.11, M.tube, -(HALF - 0.9), H - 0.55, cz, 20, Math.PI / 2); k.box(0.03, 0.4, 0.03, M.steel, -(HALF - 0.9), H - 0.05, cz);
    // 止まっている電車（片がわ）。反対がわは、遠くの町
    const side = v % 3;   // 0: 右に電車 / 1: 左に電車 / 2: 電車なし
    for (const sx of [-1, 1]) {
      if ((side === 0 && sx > 0) || (side === 1 && sx < 0)) {
        const x = sx * (HALF + 2.68), ry = -sx * Math.PI / 2;
        k.box(2.9, 2.75, L, M.train, x, 0.52, zc); k.box(2.94, 0.22, L, M.trainLine, x, -0.1, zc); k.box(2.7, 0.3, L, M.steel, x, 2.0, zc); k.box(2.2, 0.5, L, M.black, x, -1.0, zc);
        for (let i = 0; i < 4; i++) {
          const z = -i * 4 - 2;
          k.wall(2.5, 0.95, M.trainWin, x - sx * 1.47, 1.0, z, ry); k.box(0.05, 2.1, 1.2, M.steel, x - sx * 1.46, 0.45, z + 1.95); k.wall(0.5, 0.9, M.trainWin, x - sx * 1.5, 0.9, z + 1.95, ry);
          k.pool(4.2, M.poolWarm, sx * (HALF - 0.9), 0.016, z, 1.6);
        }
      } else {
        for (let i = 0; i < 9; i++) { const x = sx * (HALF + 14 + Math.pow(r(), 1.2) * 60), z = -r() * L, w = 5 + r() * 8, h = 7 + r() * 22; const g = new THREE.BoxGeometry(w, h, w); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.round(w / 4), uv.getY(j) * (h / 16)); k.push(g, bld[i % 3], x, -1.25 + h / 2, z); }
        k.box(0.08, 1.5, L, M.steel, sx * (HALF + 6.2), -0.5, zc); for (let i = 0; i < L / 2; i++) k.box(0.1, 1.7, 0.1, M.steel, sx * (HALF + 6.2), -0.4, -i * 2 - 1);
        k.floor(60, L, M.asphalt, sx * (HALF + 36), -1.27, zc, 8, 8);
        const lz = -3 - r() * 10; k.cyl(0.07, 0.09, 5.5, M.steel, sx * (HALF + 5.4), 1.5, lz, 8); k.ball(0.2, M.tube, sx * (HALF + 5.4), 4.3, lz); k.pool(6, M.poolCool, sx * (HALF + 4.6), -1.23, lz);
      }
    }
    return k.build();
  }

  // ---------------------------------------------------------------- 海ぞいの桟橋
  function umi(v) {
    const k = new Kit(), r = rng(700 + v), L = CHUNK, zc = -L / 2;
    k.floor(HALF * 2 + 0.3, L, M.deck, 0, 0, zc, 2.2, 4.4); k.box(HALF * 2 + 0.3, 0.22, L, M.darkwood, 0, -0.12, zc);
    for (const sx of [-1, 1]) {
      const x = sx * (HALF + 0.05);
      k.box(0.22, 0.14, L, M.beam, x, 0.07, zc);
      for (let i = 0; i < L / 2; i++) {
        const z = -i * 2 - 1;
        k.cyl(0.085, 0.1, 1.15, M.trunk, x, 0.55, z, 8); k.cyl(0.12, 0.12, 0.07, M.darkwood, x, 1.14, z, 8);
        for (const [dz, rx] of [[-0.5, 0.16], [0.5, -0.16]]) k.box(0.045, 0.045, 1.02, M.rope, x, 0.9, z + 1 + dz, 0, rx);   // たるんだロープ
        if (i % 2 === 0) k.cyl(0.17, 0.2, 2.6, M.trunk, sx * (HALF - 0.35), -1.42, z, 8);   // 海に立つ、くい
      }
      k.pool(16, M.poolMoon, sx * 11, -1.58, zc, 1.1);
    }
    k.floor(520, L, M.sea, 0, -1.62, zc, 9, 9);
    for (const z of [-4, -12]) {   // 桟橋の灯り
      const sx = z < -8 ? 1 : -1, x = sx * (HALF + 0.05);
      k.cyl(0.05, 0.07, 3.1, M.steel, x, 1.55, z, 8); k.box(0.5, 0.05, 0.05, M.steel, x - sx * 0.22, 3.05, z); k.ball(0.19, M.paper, x - sx * 0.45, 2.92, z, 1, 1.15, 1); k.cyl(0.24, 0.24, 0.04, M.darkwood, x - sx * 0.45, 3.13, z, 10);
      k.pool(6.6, M.poolWarm, x - sx * 1.2, 0.014, z); k.lamp(x - sx * 0.5, 2.8, z, 0xffb060, 1);
    }
    if (v % 3 === 0) {   // 灯台
      const x = 44, z = -8; k.cyl(1.6, 2.4, 15, M.hull, x, 5.9, z, 14); k.cyl(2.0, 2.0, 0.5, M.shu, x, 13.6, z, 14); k.cyl(1.2, 1.2, 1.5, M.paper, x, 14.6, z, 12); k.cyl(0.2, 1.7, 1.3, M.shu, x, 16, z, 12);
      k.ball(7, M.stone, x, -2.6, z, 1.6, 0.5, 1.3); k.pool(26, M.poolWarm, x - 10, -1.57, z, 0.5);
    }
    for (let i = 0; i < 3; i++) {   // 小舟と、うき
      const sx = r() > 0.5 ? 1 : -1, x = sx * (HALF + 7 + r() * 26), z = -r() * L, ry = r() * 3;
      if (i < 2) { k.box(1.2, 0.5, 3.2, M.hull, x, -1.45, z, 0, 0, ry); k.box(1.0, 0.3, 1.0, M.shu, x, -1.1, z, 0, 0, ry); k.box(0.05, 1.3, 0.05, M.steel, x, -0.6, z); k.ball(0.12, M.paper, x, 0.1, z); k.pool(5, M.poolWarm, x, -1.57, z); }
      else { k.ball(0.32, M.paperRed, x, -1.5, z); k.box(0.04, 0.7, 0.04, M.steel, x, -1.1, z); k.pool(3, M.poolRed, x, -1.57, z); }
    }
    for (let i = 0; i < 7; i++) {   // 遠い岸の町あかり
      const x = -(70 + r() * 90), z = -r() * L, w = 5 + r() * 8, h = 5 + r() * 16; const g = new THREE.BoxGeometry(w, h, w); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.round(w / 4), uv.getY(j) * (h / 16)); k.push(g, bld[i % 3], x, -1.6 + h / 2, z);
    }
    if (v % 3 === 1) for (let i = 0; i < 4; i++) { const x = 60 + r() * 50, z = -r() * L, h = 4 + r() * 5; k.ball(9 + r() * 6, M.pine, x, -1, z, 1.6, 0.45 + r() * 0.3, 1.2); k.cyl(0.2, 0.3, h, M.trunk, x, h / 2 + 1, z, 6); k.ball(2.2, M.pine, x, h + 1.6, z, 1.5, 0.5, 1.5); }
    return k.build();
  }

  // ---------------------------------------------------------------- ギター工房（ごはんプランの場所）
  function koubou(v) {
    const k = new Kit(), r = rng(800 + v), L = CHUNK, H = 6.2, zc = -L / 2;
    k.floor(HALF * 2 + 0.2, L, M.wood, 0, 0, zc, 2.2, 4.4);
    k.floor(HALF * 2 + 0.4, L, M.ceil, 0, H, zc, 3, 3); k.parts.get(M.ceil).at(-1).rotateX(Math.PI).translate(0, 2 * H, 2 * zc);
    for (let i = 0; i < L / 4; i++) { const z = -i * 4 - 2; k.box(HALF * 2 + 0.4, 0.3, 0.24, M.beam, 0, H - 0.15, z); for (const sx of [-1, 1]) k.box(0.22, H, 0.22, M.beam, sx * (HALF + 0.05), H / 2, z); }
    const guitar = (x, y, z, sx, mat, tilt) => {   // かべに掛かったギター（平たい胴・さお・頭）
      const t = 0.09, a = tilt || 0;
      k.ball(0.27, mat, x, y, z, t / 0.27, 1, 1.05); k.ball(0.2, mat, x, y + 0.33, z, t / 0.2, 1, 1); k.cyl(0.075, 0.075, 0.02, M.black, x - sx * 0.09, y + 0.12, z, 14, 0, Math.PI / 2);
      k.box(0.04, 0.72, 0.075, M.fret, x - sx * 0.03, y + 0.85, z, 0, a); k.box(0.045, 0.2, 0.11, mat, x - sx * 0.03, y + 1.3, z, 0, a); k.box(0.03, 0.035, 0.16, M.white, x - sx * 0.1, y - 0.08, z);
    };
    for (const sx of [-1, 1]) {
      const x = sx * (HALF + 0.08), ry = -sx * Math.PI / 2;
      k.wall(L, H, M.kabe, x, H / 2, zc, ry, 5, 1.2); k.box(0.07, 1.05, L, M.beam, x - sx * 0.03, 0.52, zc); k.box(0.1, 0.07, L, M.darkwood, x - sx * 0.05, 1.07, zc);
      k.box(0.12, 0.2, L, M.beam, x - sx * 0.03, 3.9, zc); for (let i = 0; i < 4; i++) guitar(x - sx * 0.14, 4.35, -i * 4 - 2.6, sx, M.gtr[(i + v + (sx > 0 ? 2 : 0)) % 5], 0);   // 高い所にも、ギター
      const mode = (v + (sx > 0 ? 1 : 0)) % 3;
      if (mode === 0) {   // ギターが、ずらりと掛かったかべ
        k.box(0.06, 0.07, L, M.darkwood, x - sx * 0.05, 3.25, zc);
        for (let i = 0; i < 9; i++) guitar(x - sx * 0.14, 1.55 + (i % 2) * 0.06, -i * 1.75 - 1, sx, M.gtr[(i + v * 2) % 5], 0);
      } else if (mode === 1) {   // 作業台と、道具のたな
        k.box(0.62, 0.08, 6.4, M.wood, x - sx * 0.36, 0.95, -5); for (const z of [-2, -5, -8]) k.box(0.08, 0.92, 0.08, M.beam, x - sx * 0.6, 0.46, z);
        guitar(x - sx * 0.36, 1.02, -4.2, sx, M.gtr[2], 0); k.box(0.3, 0.14, 0.5, M.gtr[1], x - sx * 0.3, 1.06, -6.6); k.box(0.2, 0.2, 0.2, M.steel, x - sx * 0.3, 1.09, -7.4);
        for (const y of [1.9, 2.5]) { k.box(0.3, 0.05, 5.2, M.beam, x - sx * 0.18, y, -11.5); for (let i = 0; i < 7; i++) k.box(0.2, 0.16 + r() * 0.26, 0.2 + r() * 0.3, [M.gtr[0], M.gtr[2], M.steel, M.shu, M.fret][i % 5], x - sx * 0.18, y + 0.17, -9.3 - i * 0.7); }
        k.box(0.36, 1.6, 0.5, M.gtr[2], x - sx * 0.2, 0.8, -14.6, 0, 0, sx * 0.12); k.box(0.36, 1.9, 0.4, M.gtr[0], x - sx * 0.24, 0.95, -15.2, 0, 0, sx * 0.16);   // 立てかけた板
      } else {   // 夜の窓と、つくりかけの胴
        for (const z of [-4, -12]) { k.wall(2.2, 1.5, M.shoji, x - sx * 0.02, 2.2, z, ry, 2, 1); k.box(0.08, 1.66, 2.36, M.beam, x + sx * 0.03, 2.2, z); k.pool(6, M.poolBlue, sx * (HALF - 0.9), 0.013, z, 1.6); }
        for (let i = 0; i < 4; i++) { const z = -7 - i * 0.6; k.ball(0.26, M.gtr[2], x - sx * 0.2, 1.85 + (i % 2) * 0.5, z, 0.3, 1, 1.05); k.ball(0.2, M.gtr[2], x - sx * 0.2, 2.17 + (i % 2) * 0.5, z, 0.3, 1, 1); }
      }
    }
    for (const z of [-4, -12]) {   // はだか電球
      const ax = (z < -8 ? 1 : -1) * (HALF - 0.75);
      k.box(0.02, H - 3, 0.02, M.black, ax, (H + 3) / 2, z); k.cyl(0.05, 0.07, 0.1, M.steel, ax, 2.98, z, 8); k.ball(0.11, M.bulb, ax, 2.86, z, 1, 1.2, 1); k.cyl(0.3, 0.06, 0.14, M.steel, ax, 3.02, z, 12);
      k.pool(7, M.poolWarm, ax * 0.6, 0.014, z); k.lamp(ax, 2.8, z, 0xffb060, 1.1);
    }
    return k.build();
  }

  // ---------------------------------------------------------------- 雲の上（ごはんプランの場所。夢の中）
  function yume(v) {
    const k = new Kit(), r = rng(900 + v), L = CHUNK, zc = -L / 2;
    k.floor(HALF * 2 + 0.7, L, M.cloud, 0, 0, zc, 5, 5);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 20; i++) { const s = 0.7 + r() * 0.8; k.ball(s, M.cloud, sx * (HALF + 1.9 + r() * 1.6), -0.45 - r() * 0.3, -(i + r()) * L / 20, 1.5, 0.62, 1.3); }
    }
    for (let i = 0; i < 12; i++) {   // 遠くの雲の島
      const sx = r() > 0.5 ? 1 : -1, s = 3 + r() * 6, x = sx * (HALF + 12 + s * 2 + Math.pow(r(), 1.3) * 80), y = -10 + r() * 11, z = -r() * L;
      k.ball(s, M.cloud, x, y, z, 1.8, 0.4, 1.3); k.ball(s * 0.6, M.cloud, x + s * 0.8, y + s * 0.22, z + s * 0.2, 1.5, 0.5, 1.2); k.ball(s * 0.5, M.cloud, x - s * 0.9, y + s * 0.15, z - s * 0.3, 1.5, 0.5, 1.2);
    }
    for (let i = 0; i < 26; i++) {   // 星
      const sx = r() > 0.5 ? 1 : -1, s = 0.14 + r() * 0.26;
      k.box(s, s, s, M.star, sx * (HALF + 2.5 + r() * 46), 1.5 + r() * 26, -r() * L, 0.8, 0.8, 0.8);
    }
    for (const z of [-4, -12]) {   // 夢の門（光る輪）
      const g = new THREE.TorusGeometry(HALF + 1.7, 0.09, 8, 44); k.push(g, M.ring, 0, 1.3, z);
      for (const sx of [-1, 1]) { k.ball(1.1, M.cloud, sx * (HALF + 1.7), 0.1, z, 1.3, 0.8, 1.3); k.box(0.3, 0.3, 0.3, M.star, sx * (HALF + 1.7), 2.6 + (z < -8 ? 0.8 : 0), z, 0.8, 0.8, 0.8); }
      k.lamp(0, 4.2, z, 0xbcc8ff, 0.9);
    }
    const n = 1 + (v % 2);   // ただよう、ひつじ（丸い毛と、黒い顔）
    for (let i = 0; i < n; i++) {
      const sx = (v + i) % 2 ? 1 : -1, x = sx * (HALF + 5 + r() * 7), y = 1.5 + r() * 3.5, z = -3 - r() * 10;
      k.ball(1.0, M.cloud, x, y, z, 1.25, 1, 1); for (let j = 0; j < 6; j++) k.ball(0.5, M.cloud, x + Math.cos(j) * 0.95, y + Math.sin(j * 2.1) * 0.55, z + Math.sin(j) * 0.6);
      k.ball(0.42, M.woolFace, x - sx * 1.15, y + 0.2, z, 1, 1.15, 0.9); for (const lx of [-0.5, 0.5]) for (const lz of [-0.35, 0.35]) k.cyl(0.09, 0.09, 0.6, M.woolFace, x + lx, y - 1.05, z + lz, 6);
    }
    if (v === 1) { const x = -(HALF + 6), z = -9; k.ball(0.9, M.white, x, 2.4, z, 1.5, 0.5, 1); k.ball(0.7, M.white, x + 3, 3.4, z - 3, 1.5, 0.5, 1); }   // ただよう、まくら
    return k.build();
  }

  // ---------------------------------------------------------------- 眠らない塔（石の回廊。大きな窓の外は、夜空と雲）
  M.tstone = pbr('rock', 1.4, 1.4, { color: 0x8c86a4, roughness: 0.95 }); M.tdark = pbr('rock', 1.2, 1.2, { color: 0x4a4660, roughness: 1 }); M.tfloor = pbr('pave', 2.2, 2.2, { color: 0xa39ac0, roughness: 0.5, normalScale: new THREE.Vector2(1.4, 1.4) });
  M.brass = std({ color: 0xd8a040, roughness: 0.28, metalness: 0.9, emissive: 0x2a1600 }); M.carpet = std({ color: 0x7a1430, roughness: 1, emissive: 0x2a0410 }); M.flame = glow(0xffb050, 1.1); M.dialHand = std({ color: 0x120e18, roughness: 0.4 });
  { const [c, g] = canvas(256, 256); g.fillStyle = '#fff4d4'; g.beginPath(); g.arc(128, 128, 127, 0, TAU); g.fill(); g.strokeStyle = '#6a4a1a'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 120, 0, TAU); g.stroke(); g.fillStyle = '#2a1c10'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px Georgia, serif'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((w, i) => { const a = i / 12 * TAU; g.fillText(w, 128 + Math.sin(a) * 94, 128 - Math.cos(a) * 94); }); M.dial = new THREE.MeshBasicMaterial({ map: tex(c), color: 0xf0d8a8 }); M.dial.userData.glow = true; }
  { const [c, g] = canvas(128, 256); g.fillStyle = '#0d0b1a'; g.fillRect(0, 0, 128, 256); const col = ['#3a6ad8', '#7a4ae0', '#d85a9a', '#e8b040', '#3ab0a0']; const r = rng(77); g.save(); g.beginPath(); g.moveTo(6, 256); g.lineTo(6, 64); g.arc(64, 64, 58, Math.PI, 0); g.lineTo(122, 256); g.closePath(); g.clip(); for (let y = 0; y < 9; y++) for (let x = 0; x < 5; x++) { g.fillStyle = col[r() * 5 | 0]; g.globalAlpha = 0.55 + r() * 0.45; g.beginPath(); g.moveTo(x * 26 + 2, y * 30 + 15); g.lineTo(x * 26 + 13, y * 30); g.lineTo(x * 26 + 24, y * 30 + 15); g.lineTo(x * 26 + 13, y * 30 + 30); g.fill(); } g.globalAlpha = 1; g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(64, 74, 30, 0, TAU); g.fill(); g.fillStyle = '#3a2a7a'; g.beginPath(); g.arc(76, 68, 25, 0, TAU); g.fill(); g.restore(); const t = tex(c); M.stained = new THREE.MeshBasicMaterial({ map: t }); M.stained.userData.glow = true; }
  const gearGeo = (r, d) => { const sh = new THREE.Shape(), n = 16; for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, q = i % 4 < 2 ? r : r * 0.86; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } sh.closePath(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, h = new THREE.Path(); h.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.19, 0, TAU, true); sh.holes.push(h); } return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 8 }); };
  const archRing = (r, t, d) => { const sh = new THREE.Shape(); sh.absarc(0, 0, r + t, 0, Math.PI, false); sh.lineTo(-r, 0); sh.absarc(0, 0, r, Math.PI, 0, true); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 22 }); };
  function tou(v) {
    const k = new Kit(), r = rng(1200 + v), L = CHUNK, H = 6.4, zc = -L / 2, X = HALF + 0.25;
    k.floor(HALF * 2 + 0.6, L, M.tfloor, 0, 0, zc, 2.4, 2.4); k.floor(1.15, L, M.carpet, 0, 0.008, zc); for (const sx of [-1, 1]) k.box(0.05, 0.02, L, M.brass, sx * 0.62, 0.012, zc);
    for (const z of [0, -8]) {   // 太い柱と、天井のアーチ
      for (const sx of [-1, 1]) { k.box(0.9, 0.5, 0.9, M.tdark, sx * (X + 0.25), 0.25, z); k.cyl(0.3, 0.34, 4.0, M.tstone, sx * (X + 0.25), 2.4, z, 14); k.box(0.95, 0.4, 0.95, M.tdark, sx * (X + 0.25), 4.5, z); k.box(0.12, 0.4, 0.12, M.brass, sx * (X - 0.25), 3.1, z); k.cyl(0.16, 0.08, 0.16, M.brass, sx * (X - 0.4), 3.35, z, 10); k.ball(0.13, M.flame, sx * (X - 0.4), 3.55, z, 1, 1.7, 1); }
      k.push(archRing(X + 0.05, 0.42, 0.7), M.tstone, 0, 3.6 + 0.9, z - 0.35); k.lamp(z ? -2 : 2, 3.5, z, 0xffa858, 1.0); k.pool(4.6, M.poolWarm, z ? -2.4 : 2.4, 0.014, z);
    }
    for (const sx of [-1, 1]) for (let q = 0; q < 2; q++) {   // かべ: 窓・ステンドグラス・大時計・歯車
      const z0 = -4 - q * 8, x = sx * (X + 0.3), ry = -sx * Math.PI / 2, kind = (v * 2 + q + (sx > 0 ? 1 : 0)) % 4;
      if (kind === 0) {   // 外が見える、大きなアーチ窓
        for (const dz of [-1.75, 1.75]) k.push(archRing(1.3, 0.3, 0.5), M.tstone, x - 0.25, 2.8, z0 + dz, 0, Math.PI / 2); for (const dz of [-3.3, 0, 3.3]) k.box(0.5, 2.8, 0.42, M.tstone, x, 1.4, z0 + dz, 1.4); k.box(0.7, 0.8, 7, M.tdark, x, 0.4, z0, 1.4); k.box(0.76, 0.14, 7, M.tstone, x, 0.86, z0, 1.4); k.box(0.5, 2.0, 7, M.tdark, x, 5.6, z0, 1.4); for (const dz of [-1.75, 1.75]) for (const e of [-0.45, 0.45]) k.cyl(0.03, 0.03, 3.3, M.brass, x, 2.4, z0 + dz + e, 6);
        k.pool(5, M.poolBlue, sx * (HALF - 1.2), 0.013, z0, 1.6);
        for (let i = 0; i < 5; i++) { const s = 4 + r() * 7; k.ball(s, M.cloud, sx * (18 + r() * 50), -9 + r() * 8, -r() * L, 1.7, 0.45, 1.3); }
      } else {
        k.wall(7.2, H, M.tdark, x, H / 2, z0, ry, 3.6, 3.2); k.box(0.2, 0.3, 7.2, M.brass, x - sx * 0.08, 0.95, z0); k.box(0.16, 0.9, 7.2, M.tstone, x - sx * 0.06, 0.45, z0, 1.4);
        if (kind === 1) for (const dz of [-2.1, 0, 2.1]) { k.wall(1.25, 2.9, M.stained, x - sx * 0.06, 2.75, z0 + dz, ry); for (const e of [-0.68, 0.68]) k.box(0.18, 3.0, 0.1, M.tstone, x - sx * 0.06, 2.75, z0 + dz + e); k.pool(2.2, M.poolCool, sx * (HALF - 0.7), 0.012, z0 + dz); }
        else if (kind === 2) { const g = new THREE.CircleGeometry(1.7, 40); k.push(g, M.dial, x - sx * 0.12, 3.1, z0, 0, ry); k.push(new THREE.TorusGeometry(1.75, 0.15, 10, 44), M.brass, x - sx * 0.12, 3.1, z0, 0, ry); k.box(0.06, 1.2, 0.12, M.dialHand, x - sx * 0.2, 3.65, z0 + 0.2, 0, sx * 0.35); k.box(0.06, 0.85, 0.16, M.dialHand, x - sx * 0.2, 3.0, z0 - 0.36, 0, 1.9); k.push(new THREE.SphereGeometry(0.14, 10, 8), M.brass, x - sx * 0.2, 3.1, z0); }
        else { k.push(gearGeo(1.45, 0.16), M.brass, x - sx * 0.1, 3.3, z0 + 1.2, 0, ry); k.push(gearGeo(0.92, 0.16), M.tstone, x - sx * 0.14, 2.2, z0 - 0.86, 0, ry, 0.2); k.push(gearGeo(0.6, 0.16), M.brass, x - sx * 0.1, 4.55, z0 - 0.62, 0, ry); }
      }
    }
    k.floor(HALF * 2 + 7, L, M.tdark, 0, H - 0.1, zc, 3, 3); k.parts.get(M.tdark).at(-1).rotateX(Math.PI).translate(0, 2 * (H - 0.1), 2 * zc);
    if (v % 2) { k.cyl(0.02, 0.02, 1.5, M.brass, 0, 5.9, zc, 5); k.push(new THREE.TorusGeometry(0.8, 0.05, 6, 24), M.brass, 0, 5.1, zc, Math.PI / 2); for (let i = 0; i < 8; i++) k.ball(0.09, M.flame, Math.cos(i / 8 * TAU) * 0.8, 5.24, zc + Math.sin(i / 8 * TAU) * 0.8, 1, 1.6, 1); k.lamp(0, 4.8, zc, 0xffc080, 0.9); }
    return k.build();
  }
  // てっぺん: 屋根のない、空の回廊。まわりは雲の海
  function choujou(v) {
    const k = new Kit(), r = rng(1300 + v), L = CHUNK, zc = -L / 2, X = HALF + 0.35;
    k.floor(HALF * 2 + 0.9, L, M.tfloor, 0, 0, zc, 2.4, 2.4); k.floor(1.4, L, M.carpet, 0, 0.008, zc); for (const sx of [-1, 1]) { k.box(0.06, 0.02, L, M.brass, sx * 0.76, 0.012, zc); k.box(0.7, 0.8, L, M.tstone, sx * X, 0.3, zc, 1.4); k.box(0.7, 7, L, M.tdark, sx * X, -3.5, zc, 1.4); for (let i = 0; i < 8; i++) k.box(0.74, 0.55, 1.0, M.tstone, sx * X, 0.95, -i * 2 - 1, 1.4); }
    for (const z of [-4, -12]) for (const sx of [-1, 1]) { k.cyl(0.26, 0.34, 3.6, M.tstone, sx * (X + 0.1), 2.2, z, 12); k.cyl(0.42, 0.24, 0.3, M.brass, sx * (X + 0.1), 4.1, z, 14); k.ball(0.32, M.flame, sx * (X + 0.1), 4.5, z, 1, 1.6, 1); k.lamp(sx * (X - 0.4), 4.0, z, 0xffa050, 1.1); k.pool(4.4, M.poolWarm, sx * 2.3, 0.013, z); }
    for (let i = 0; i < 18; i++) { const sx = i % 2 ? 1 : -1, s = 4 + r() * 8; k.ball(s, M.cloud, sx * (13 + r() * 80), -9 - r() * 6, -r() * L, 1.8, 0.45, 1.3); }
    for (let i = 0; i < 22; i++) { const s = 0.12 + r() * 0.24; k.box(s, s, s, M.star, (r() > 0.5 ? 1 : -1) * (HALF + 5 + r() * 40), 4 + r() * 24, -r() * L, 0.8, 0.8, 0.8); }
    if (v === 0) { k.push(gearGeo(5.2, 0.5), M.brass, -(HALF + 13), 2.5, -8, 0, 0.7); k.push(gearGeo(3.4, 0.5), M.tstone, HALF + 11, 1.2, -11, 0, -0.6); }
    else { const g = new THREE.CircleGeometry(5, 48); k.push(g, M.dial, HALF + 13, 4, -9, 0, -0.75); k.push(new THREE.TorusGeometry(5.1, 0.4, 10, 48), M.brass, HALF + 13, 4, -9, 0, -0.75); }
    return k.build();
  }

  // ---------------------------------------------------------------- 空・月・雲
  const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  const SKY = {
    night: skyTex('#03040d', '#0a1230', '#182a55', 900, 1), deep: skyTex('#020208', '#120a2a', '#3a1a48', 1100, 2),
    teal: skyTex('#02060a', '#06181c', '#103a3a', 700, 3), dawn: skyTex('#182a5a', '#8a5a7a', '#ffb070', 120, 4),
    sea: skyTex('#02040e', '#0a1740', '#2a4a8a', 1000, 5), dream: skyTex('#0a0630', '#3a2a80', '#c07ac8', 1500, 6), city: skyTex('#03050c', '#0c1424', '#2a2c3c', 500, 7),
  };
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: moonTex(), transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  moon.renderOrder = -9;
  const clouds = new THREE.Group(); const cT = cloudTex();
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: cT, transparent: true, fog: false, depthWrite: false, color: 0x9fb4ff, opacity: 0.8 })); m.position.set((i - 4) * 48 + (i % 2) * 20, 26 + (i * 37 % 40), -250 - (i % 3) * 30); m.scale.set(150 + (i * 53 % 90), 34 + (i * 17 % 20), 1); m.renderOrder = -8; clouds.add(m); }

  // 場所ごとの決まり。fog = [色, こさ]、moon = 月の光 [色, 強さ]、hemi = [空, 地面, 強さ]、moonAt = 月の位置と大きさ
  const BIOMES = [
    { id: 'yashiki', name: '屋敷の廊下', indoor: true, make: yashiki, variants: 4, fog: [0x070a16, 0.03], hemi: [0x5f7fe0, 0x1a120c, 0.5], moon: [0xa9c0ff, 1.5], sky: 'night', moonAt: [70, 60, -260, 70], exp: 1.0, floor: 'wood' },
    { id: 'shotengai', name: '夜の商店街', make: shotengai, variants: 3, fog: [0x180f20, 0.022], hemi: [0x8f7fd0, 0x2a1810, 0.5], moon: [0xb0b8ff, 1.2], sky: 'deep', moonAt: [-50, 110, -300, 60], exp: 1.0, floor: 'stone' },
    { id: 'sando', name: '鳥居の参道', make: sando, variants: 3, fog: [0x06140f, 0.034], hemi: [0x4f9f90, 0x0c120a, 0.5], moon: [0x9fe0d0, 1.3], sky: 'teal', moonAt: [40, 120, -300, 50], exp: 1.05, floor: 'stone' },
    { id: 'yane', name: '屋根の上', pits: true, make: yane, variants: 2, fog: [0x0a1436, 0.0085], hemi: [0x6f8fff, 0x141a30, 0.62], moon: [0xcfdcff, 2.2], sky: 'night', moonAt: [0, 46, -330, 190], exp: 1.0, floor: 'roof' },
    { id: 'eki', name: '夜の駅のホーム', make: eki, variants: 3, fog: [0x0a1018, 0.021], hemi: [0x9fc0e0, 0x14181c, 0.55], moon: [0xb8ccff, 0.9], sky: 'city', moonAt: [90, 70, -300, 46], exp: 1.0, floor: 'stone' },
    { id: 'umi', name: '海ぞいの桟橋', make: umi, variants: 3, fog: [0x0a1838, 0.0075], hemi: [0x6f8fe8, 0x101828, 0.6], moon: [0xcfe0ff, 2.4], sky: 'sea', moonAt: [0, 34, -330, 150], exp: 1.0, floor: 'wood' },
    // ここから下は、ごはんプランの場所（裏の夜）
    { id: 'koubou', name: 'ギター工房', indoor: true, m: 2, make: koubou, variants: 3, fog: [0x130b06, 0.03], hemi: [0xd9a56a, 0x1a100a, 0.5], moon: [0xffd0a0, 0.9], sky: 'night', moonAt: [70, 60, -260, 70], exp: 1.0, floor: 'wood' },
    { id: 'yume', name: '雲の上', m: 2, make: yume, variants: 2, fog: [0x15103e, 0.012], hemi: [0x8f88ee, 0x2a2258, 0.5], moon: [0xe0d8ff, 1.5], sky: 'dream', moonAt: [-95, 110, -330, 120], exp: 0.95, floor: 'wood' },
    // 眠らない塔
    { id: 'tou', name: '眠らない塔', indoor: true, m: 2, make: tou, variants: 4, fog: [0x0c0a20, 0.022], hemi: [0x8f88d8, 0x1c1424, 0.62], moon: [0xc8c0ff, 1.4], sky: 'dream', moonAt: [80, 60, -260, 80], exp: 1.05, floor: 'stone' },
    { id: 'choujou', name: '塔のてっぺん', m: 2, make: choujou, variants: 2, fog: [0x1a1244, 0.0085], hemi: [0xa098f0, 0x2a2250, 0.7], moon: [0xe8e0ff, 2.2], sky: 'dream', moonAt: [0, 60, -330, 200], exp: 1.05, floor: 'stone' },
  ];
  // 区間の見本を先に全部作る
  for (const b of BIOMES) b.proto = Array.from({ length: b.variants }, (_, v) => b.make(v));

  return { BIOMES, sky, SKY, moon, clouds, M };
}
