// ホリダッシュ：巨大な布団に追われながら、夜の道を奥へ奥へと走る。
// 道の形は world.js、画面（最初・結果・図鑑など）は ui.js、音は sound.js、数値とことばは scenes.js。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWorld, CHUNK, HALF } from './world.js?v=177';
import { makeBoss } from './boss.js?v=177';
import { makeRides } from './rides.js?v=177';

const CFG = window.CFG, NIGHTS = window.NIGHTS, ITEMS = window.ITEMS, LINES = window.LINES;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const LANES = [-CFG.lane, 0, CFG.lane];

// ---- 乱数（?seed=123 で同じ展開にできる）----
let seed = (Number(new URLSearchParams(location.search).get('seed')) || (Date.now() % 2147483647)) >>> 0;
function rnd() { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const pick = a => a[Math.floor(rnd() * a.length)];

const stage = $('stage');
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ================================================================ 描く準備
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);
renderer.domElement.id = 'gl';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);
scene.fog = new THREE.FogExp2(0x070a16, 0.03);
const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 900);
const pmrem = new THREE.PMREMGenerator(renderer);
const makeEnv = () => { scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; }; makeEnv();
scene.environmentIntensity = 0.1;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.6, 0.86);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// 光: 空の明かり／月（影を落とす）／布団のぬくもり（うしろから前へ。主人公の影が、奥へのびる）／近くの灯り2つ
const hemi = new THREE.HemisphereLight(0x5f7fe0, 0x1a120c, 0.5); scene.add(hemi);
const moonL = new THREE.DirectionalLight(0xa9c0ff, 1.5);
moonL.castShadow = true; moonL.shadow.mapSize.set(2048, 2048);
Object.assign(moonL.shadow.camera, { left: -9, right: 9, top: 14, bottom: -22, near: 1, far: 60 });
moonL.shadow.bias = -0.0006; moonL.shadow.normalBias = 0.05; moonL.shadow.radius = 3;
scene.add(moonL, moonL.target);
const warm = new THREE.SpotLight(0xffa24a, 0, 46, 0.95, 0.6, 1.3);
warm.castShadow = true; warm.shadow.mapSize.set(1024, 1024); warm.shadow.camera.near = 0.5; warm.shadow.camera.far = 40; warm.shadow.bias = -0.002; warm.shadow.radius = 5;
scene.add(warm, warm.target);
const lampL = [0, 1].map(() => { const l = new THREE.PointLight(0xffa550, 0, 16, 1.6); scene.add(l); return l; });

// ================================================================ 世界（道）
const world = makeWorld(renderer, window.SIGNS);
scene.add(world.sky, world.moon, world.clouds); for (const o of [world.sky, world.moon, world.clouds]) o.userData.noBend = true;
// 夜明けの空（夜の空の内がわに重ねて、少しずつ出す）
const skyDawn = world.sky.clone(); skyDawn.material = world.sky.material.clone(); skyDawn.material.map = world.SKY.dawn; skyDawn.material.transparent = true; skyDawn.material.opacity = 0; skyDawn.material.depthWrite = false; skyDawn.scale.multiplyScalar(0.985); skyDawn.renderOrder = -1; scene.add(skyDawn);
const fogBase = new THREE.Color(), fogDawn = new THREE.Color(0xc0705a);
let biome = world.BIOMES[0];
let crs = null;                    // 乗り物の専用コース（ない時は null）
const chunks = new Map();          // 何番目の区間か → 置いてある立体
const chunkPool = new Map();       // 見本ごとの、使い回し
const pits = new Set();            // 屋根の穴（"区間:何枚目"）
const AHEAD = 10, BEHIND = 2;
let qLv = 0, pixelCap = 2;        // 細かさの段（0 = いちばんきれい）。重い時に、自動で下げる
function takeChunk(proto) {
  let list = chunkPool.get(proto); if (!list) chunkPool.set(proto, list = []);
  let g = list.pop();
  if (!g) { const ud = proto.userData; proto.userData = {}; g = proto.clone(); proto.userData = ud;   // 付けたままだと、複製のたびに絵まで書き出して、1秒止まる
    g.userData = { proto, crs: proto.userData.crs, lamps: proto.userData.lamps, segs: proto.userData.segs ? g.children.slice(-4) : null }; }
  return g;
}
function placeChunks(force) {
  const ahead = Math.max(5, Math.min(AHEAD - (qLv >= 2 ? 3 : 0), Math.ceil(2.3 / scene.fog.density / CHUNK) + 1));   // 霧で見えなくなる所より先は、置かない
  const i0 = Math.floor(S.z / CHUNK) - BEHIND, i1 = i0 + BEHIND + ahead;
  for (const [i, g] of chunks) if (force || i < i0 || i > i1) { scene.remove(g); if (!g.userData.room) chunkPool.get(g.userData.proto).push(g); chunks.delete(i); }
  for (let i = i0; i <= i1; i++) {
    if (chunks.has(i)) continue;
    const g = S.corner && i === S.corner.ci ? cornerRoom : crs && i >= crs.c0 && i < crs.c1 ? takeChunk(crsProto(crs.kind, i === crs.c0 ? 'in' : i === crs.c1 - 1 ? 'out' : 'mid')) : takeChunk(biome.now ? dreamProto(i) : biome.proto[((i % biome.variants) + biome.variants) % biome.variants]); g.userData.chunk = true;
    g.position.set(0, 0, -i * CHUNK); g.updateMatrixWorld(true); scene.add(g); chunks.set(i, g);
    if (g.userData.segs) g.userData.segs.forEach((s, j) => s.visible = !pits.has(i + ':' + j));
  }
}
// 裏ボスだけの場所。影が変身した姿に合わせて、浮かんでいる場所のかけらと、空の色を変える
const dreamProto = i => { const D = world.DREAM[biome.now]; return biome.proto[D.at + ((i % D.n) + D.n) % D.n]; };
function dream(id) { const k = world.BIOMES.findIndex(b => b.now), D = world.DREAM[id]; world.BIOMES[k].now = id; setBiome(0, { biome: k, fog: D.fog, sky: D.sky }); }
function setBiome(night, own) {
  const v = own || nightCfg(night), b = world.BIOMES[v.biome];
  biome = b; pits.clear(); placeChunks(true);
  fogBase.setHex(v.fog || b.fog[0]); scene.fog.color.copy(fogBase); scene.fog.density = b.fog[1]; scene.background.copy(fogBase);
  world.sky.material.map = world.SKY[v.sky || b.sky]; world.sky.material.needsUpdate = true;
  hemi.color.setHex(b.hemi[0]); hemi.groundColor.setHex(b.hemi[1]); LOOK.hemi = b.hemi[2];
  moonL.color.setHex(b.moon[0]); LOOK.moon = b.moon[1]; LOOK.exp = b.exp;
  world.clouds.visible = !b.indoor && b.id !== 'yume' && !b.now;
}
const LOOK = { hemi: 0.5, moon: 1.5, exp: 1, warm0: 5, warm1: 45, warmRest: 6, lamp: 26 };

// ================================================================ カメラ
let vw = 1, vh = 1, cw = 1, side = 0, baseFov = 70, camDist0 = 6, tall = false;
function fit() {
  vw = stage.clientWidth; vh = stage.clientHeight;
  // 横に広い画面では、文字とボタンは真ん中の列のまま、3Dの世界だけを左右へ広げる（side = 列からはみ出す幅）
  side = Math.max(0, Math.round((Math.min(innerWidth, vh * 1.9) - vw) / 2)); cw = vw + side * 2;
  stage.style.setProperty('--o', side + 'px'); stage.classList.toggle('wide', side > 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, pixelCap, Math.max(0.6, Math.sqrt((side ? 2.4e6 : 1.6e6) / Math.max(1, cw * vh)))));   // 大きい画面では、点の数を抑える
  renderer.setSize(cw, vh, false); composer.setSize(cw, vh); bloom.resolution.set(cw / 2, vh / 2);
  camera.aspect = cw / vh; const ca = vw / vh; tall = ca < 0.9;
  baseFov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(27)) / Math.min(ca, 1.5))), 50, 78);
  camDist0 = tall ? 5.3 : 4.8;   // 主人公を大きく見せる
  camera.fov = baseFov; camera.updateProjectionMatrix();
}
addEventListener('resize', fit);

// ================================================================ 立体を読みこむ
const loader = new GLTFLoader();
const models = {};      // 名前 → 見本（複製して使う）
let hero, H = {};
const TAILX = 1;   // すそをうしろへ回す向き
const HERO = 1.6, THING = 2.3, SHEEP = 2.2;
// 写真から作られた質感（assets/tex）を、立体の物にも付ける。物の色はそのままに、木目・布の織り目・石のざらつきを重ねる
const TEXL = new THREE.TextureLoader(), texCache = {};
const WEAVE = new Image(); WEAVE.src = 'assets/tex/fabric_d.jpg'; const weaveReady = WEAVE.decode().catch(() => {});
function texOf(file, rep, srgb) {
  const k = file + rep; if (texCache[k]) return texCache[k];
  const t = TEXL.load('assets/tex/' + file + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return texCache[k] = t;
}
const GRAIN = [
  [/wood|frame|tn_dark|ss_dark|ad_dark|gt_|ts_tray|kb_|hs_base|tp_base|easel|crate/, 'planks', 1, 1.0],
  [/stone|sand/, 'rock', 1, 1.2],
  [/cloth|quilt|futon|cover|wool|tassel|band|zb_|shirt|pants|canvas|noren/, 'fabric', 5, 0.8],
  [/hair/, 'planks', 5, 0.5],
  [/steel|iron|body|vt_|tk_|pole|plate|metal/, 'concrete', 1, 0.35],
];
function grain(mat, rep = 1) {
  if (mat.userData.grain || mat.map || mat.transparent || !mat.isMeshStandardMaterial) return; mat.userData.grain = true;
  const hit = GRAIN.find(g => g[0].test(mat.name)); if (!hit) return;
  const [, name, r, ns] = hit;
  if (!/hair/.test(mat.name)) { mat.map = texOf(name + '_d', r * rep, true); mat.color.multiplyScalar(1.7); }        // 濃淡の絵は平均 0.78（光の量では約 0.57）なので、色を戻す
  mat.normalMap = texOf(name + '_n', r * rep); mat.normalScale = new THREE.Vector2(ns, ns);
  if (name !== 'concrete' && name !== 'fabric' && !/hair/.test(mat.name)) { mat.roughnessMap = texOf(name + '_r', r * rep); mat.roughness = Math.min(1, mat.roughness * 1.5 + 0.15); }
  mat.needsUpdate = true;
}
// 面の向きに合わせて、絵を貼る位置（UV）を作る。size = 絵1枚ぶんの長さ
function boxUV(g, size) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * size; uv[i * 2 + 1] = v * size;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// 主人公の顔。絵（assets/face.jpg）を貼る場所は、立体の側に入っている（tools/build_models.py の build_head）
const SKIN = 0xb97f63;
function paintFace(src) {
  const sk = src.getObjectByName('skull'), skin = sk.material; skin.color.set(SKIN);
  const t = TEXL.load('assets/face.jpg?v=7'); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const face = skin.clone(); face.name = 'hero_face'; face.color.set(0xffffff); face.map = t; sk.material = face;
  face.emissive.set(0xffffff); face.emissiveMap = t; face.emissiveIntensity = 0.13; skin.emissive.set(SKIN); skin.emissiveIntensity = 0.1;      // 暗い夜でも、顔つきが分かるように
  // 髪: 毛束1本ずつの向きのまま光らせると、遠くでちらついて巻き毛に見える。光は、頭の丸みで受ける
  const hr = src.getObjectByName('hair'), p = hr.geometry.attributes.position, n = hr.geometry.attributes.normal; hr.material.userData.grain = true; hr.material.roughness = 0.78; hr.material.color.set(0x221c1a); hr.castShadow = false;   // 影は、頭の形だけで落とす（軽くするため）
  for (let i = 0; i < p.count; i++) { V.set(p.getX(i), p.getY(i) - 0.07, p.getZ(i) + 0.004).normalize(); V.set(V.x * 0.7 + n.getX(i) * 0.3, V.y * 0.7 + n.getY(i) * 0.3, V.z * 0.7 + n.getZ(i) * 0.3).normalize(); n.setXYZ(i, V.x, V.y, V.z); }
}
// あごの裏と、首の上のほうを暗くする（あごと首の境目が、はっきり分かれて見えるように）
function shadeNeck(src) {
  const paint = (m, f) => { const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = f(p.getY(i), n.getY(i)); c[i * 3] = k; c[i * 3 + 1] = k * k * 0.15 + k * 0.85; c[i * 3 + 2] = k * k * 0.3 + k * 0.7; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.material.vertexColors = true; };
  const nk = src.getObjectByName('neck'), sk = src.getObjectByName('skull'), y0 = nk.position.y; nk.material = nk.material.clone(); nk.material.name = 'hero_neck';
  for (const s of ['L', 'R']) { const e = src.getObjectByName('ear' + s); e.material = e.material.clone(); e.material.name = 'hero_ear'; e.material.color.set(0xa86a50); }      // 耳は、顔より少し濃く赤い
  paint(nk, y => 1 - 0.36 * smooth((y + y0 - 0.335) / 0.05));
  paint(sk, (y, ny) => 1 - 0.4 * smooth((-ny - 0.45) / 0.4) * smooth((0.03 - y) / 0.03));
}
// 腕と足: 輪切りを重ねた、1つながりの形。関節の前後で2つの骨に重みを分けるので、曲げても、つぎ目や玉が出ない
// secs = [下への高さ, 横の半分, 前後の半分, 外へのずれ, 前へのずれ]（つけ根が 0。前は +、うしろは -）
const ARM = [[0.062, 0.006, 0.007, -0.02, 0], [0.056, 0.02, 0.023, -0.018, 0], [0.046, 0.033, 0.037, -0.014, 0], [0.03, 0.047, 0.05, -0.006, 0], [0.004, 0.054, 0.056, 0, 0], [-0.035, 0.054, 0.057, 0.003, 0], [-0.075, 0.05, 0.055, 0.003, 0.003],
  [-0.115, 0.048, 0.056, 0.003, 0.008], [-0.155, 0.045, 0.053, 0.001, 0.007], [-0.2, 0.04, 0.044, 0, 0.002], [-0.24, 0.038, 0.04, 0, 0], [-0.27, 0.043, 0.042, 0.002, 0.002],
  [-0.305, 0.043, 0.04, 0.002, 0.002], [-0.35, 0.036, 0.033, 0.001, 0], [-0.4, 0.028, 0.025, 0, 0], [-0.432, 0.025, 0.021, 0, 0],
  [-0.446, 0.026, 0.026, 0, 0.002], [-0.466, 0.027, 0.036, 0, 0.004], [-0.492, 0.027, 0.039, 0, 0.006], [-0.514, 0.024, 0.034, -0.002, 0.008], [-0.528, 0.015, 0.022, -0.003, 0.009]];   // 終わりは、軽くにぎった手
const LEG = [[0.062, 0.008, 0.009, -0.008, 0], [0.045, 0.05, 0.056, -0.006, 0], [0.01, 0.07, 0.076, 0.002, 0], [-0.04, 0.072, 0.081, 0.004, 0.004], [-0.09, 0.068, 0.078, 0.003, 0.007], [-0.14, 0.062, 0.07, 0.001, 0.006],
  [-0.19, 0.055, 0.06, 0, 0.003], [-0.232, 0.049, 0.053, 0, 0.004], [-0.262, 0.047, 0.051, 0, 0.002], [-0.295, 0.047, 0.052, 0, -0.006], [-0.335, 0.049, 0.057, 0.001, -0.013],
  [-0.38, 0.044, 0.049, 0, -0.009], [-0.425, 0.035, 0.037, 0, -0.003], [-0.462, 0.029, 0.031, 0, 0], [-0.5, 0.028, 0.03, 0, 0]];
// 服の層（そで・半ズボン・長ズボン）: 体の形を少し太らせて重ねる。すそは少し広げて、内へ折り返す
function shell(secs, y0, y1, d, hem = 0) {
  const at = y => { let i = 0; while (i < secs.length - 2 && secs[i + 1][0] > y) i++; const a = secs[i], b = secs[i + 1], t = clamp((a[0] - y) / (a[0] - b[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); };
  const ys = [y0, ...secs.map(q => q[0]).filter(y => y < y0 - 0.004 && y > y1 + 0.004), y1];
  const out = ys.map((y, i) => { const q = at(y), e = i === ys.length - 1 ? hem : 0; if (!i) return [y - 0.003, 0.002, 0.002, q[3], q[4]];   /* 上のはしは、丸く閉じる（肩に、でっぱりが出ないように） */ return [y, q[1] + d + e, q[2] + d + e, q[3], q[4]]; });
  const q = at(y1); out.push([y1 + 0.003, q[1] + 0.002, q[2] + 0.002, q[3], q[4]]); return out;
}
function limbSkin(root, skel, yJ, secs, mat, name) {
  const top = skel.bones[0], inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), A = top.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv), sx = A.x < 0 ? -1 : 1;
  const N = 18, R = secs.length, pos = [], uv = [], si = [], sw = [], idx = [];
  const put = (x, y, z, u) => { pos.push(A.x + x * sx, A.y + y, A.z + z); uv.push(u * 1.4, y * 5); const w = smooth((yJ + 0.04 - y) / 0.08); si.push(0, 1, 0, 0); sw.push(1 - w, w, 0, 0); };
  for (const [y, rx, rz, ox, oz] of secs) for (let j = 0; j <= N; j++) { const a = Math.PI + j / N * TAU; put(ox + Math.cos(a) * rx, y, oz + Math.sin(a) * rz, j / N); }   // 合わせ目は、体の内がわ
  const tri = (a, b, c) => sx > 0 ? idx.push(a, b, c) : idx.push(a, c, b);
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; tri(a, a + 1, b); tri(a + 1, b + 1, b); }
  const cap = (i, flip) => { const q = secs[i], c = pos.length / 3; put(q[3], q[0], q[4], 0.5); for (let j = 0; j < N; j++) { const a = i * (N + 1) + j; flip ? tri(c, a, a + 1) : tri(c, a + 1, a); } };
  cap(0, false); cap(R - 1, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals();
  const nm = g.attributes.normal;   // 合わせ目の両がわの向きをそろえる（線が出ないように）
  for (let i = 0; i < R; i++) { const a = i * (N + 1), b = a + N; V.set(nm.getX(a) + nm.getX(b), nm.getY(a) + nm.getY(b), nm.getZ(a) + nm.getZ(b)).normalize(); nm.setXYZ(a, V.x, V.y, V.z); nm.setXYZ(b, V.x, V.y, V.z); }
  const m = new THREE.SkinnedMesh(g, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; root.add(m); m.updateMatrixWorld(true); m.bind(skel); return m;
}
function buildLimbs(src) {
  const skin = src.getObjectByName('neck').material, shirt = src.getObjectByName('torso').material, pants = src.getObjectByName('pelvis').material;
  src.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const arm = new THREE.Skeleton([H['arm' + s], H['elbow' + s]]), leg = new THREE.Skeleton([H['leg' + s], H['knee' + s]]);
    const ya = H['elbow' + s].position.y, yl = H['knee' + s].position.y;   // 関節までの高さ（下がマイナス）
    limbSkin(src, arm, ya, ARM, skin, 'arm_' + s);
    limbSkin(src, arm, ya, shell(ARM, 0.07, -0.105, 0.006, 0.003), shirt, 'sleeve' + s);       // 半そで
    limbSkin(src, arm, ya, shell(ARM, 0.07, -0.425, 0.006, 0.002), shirt, 'lsleeve' + s);      // 長そで
    limbSkin(src, leg, yl, LEG, skin, 'leg_' + s);
    limbSkin(src, leg, yl, shell(LEG, 0.07, -0.135, 0.009, 0.004), pants, 'shorts' + s);       // 半ズボン
    limbSkin(src, leg, yl, shell(LEG, 0.07, -0.47, 0.008, 0.004), pants, 'lpants' + s);        // 長ズボン
  }
}
// 細かい部品に分かれた立体を、質感ごとに1つにまとめる（描く回数をへらす）
function bake(root) {
  root.position.set(0, 0, 0); root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map(), m4 = new THREE.Matrix4();
  root.traverse(m => {
    if (!m.isMesh) return; let g = m.geometry.clone(); g.applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld)); if (g.index) g = g.toNonIndexed();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    boxUV(g, 1.6);
    if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(g);
  });
  const grp = new THREE.Group(); grp.name = root.name;
  for (const [mat, list] of by) { grain(mat); const me = new THREE.Mesh(mergeGeometries(list, false), mat); me.castShadow = true; me.receiveShadow = true; grp.add(me); }
  return grp;
}
const ready = Promise.all([...['hero', 'items', 'extra', 'member', 'obst'].map(n => loader.loadAsync('assets/' + n + '.glb?v=177')), window.FONTS_READY || Promise.resolve(), weaveReady]).then(([h, it, ex, mb, ob]) => {
  const src = h.scene.getObjectByName('hero');
  src.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; grain(m.material, 2); } });
  paintFace(src);
  for (const n of ['hips', 'body', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR']) H[n] = src.getObjectByName(n);
  buildLimbs(src); shadeNeck(src); buildWear(); H.tail = src.getObjectByName('acc_coat_tail'); { const lg = src.getObjectByName('logo'); if (lg) lg.visible = false; }   // 胸の白い印は出さない（胸から浮いて見えるため）
  H.hipY = H.hips.position.y; src.updateMatrixWorld(true); H.headY = H.head.getWorldPosition(new THREE.Vector3()).y * HERO;
  const turn = new THREE.Group(); turn.add(src); turn.rotation.y = Math.PI; turn.scale.setScalar(HERO);   // 立体は手前向きなので、奥向きにする
  hero = new THREE.Group(); hero.add(turn); scene.add(hero);
  for (const s of [it.scene, ex.scene, mb.scene, ob.scene]) for (const o of [...s.children]) models[o.name] = bake(o);
  buildProps(); buildItems(); buildCorner(); buildZone(); buildGoal(); buildFuton(); buildMonsters(); buildStatue(); buildWipe(); buildBoss(); applySkins(); setRoom(save.room || 'washitsu'); setBiome(0);
});

// ================================================================ 新しい場所の、よける物（ここで形を作る）
function buildProps() {
  const std = o => new THREE.MeshStandardMaterial(o), lit = o => new THREE.MeshBasicMaterial(o);
  const put = (grp, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz), cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  // 自販機（前が光る）
  { const g = new THREE.Group(), red = std({ color: 0xb8242a, roughness: 0.38, metalness: 0.35 }), dark = std({ color: 0x15161a, roughness: 0.5 });
    put(g, box(1.3, 2.0, 0.72), red, 0, 1.03, 0); put(g, box(1.36, 0.06, 0.78), dark, 0, 0.03, 0); put(g, box(1.34, 0.07, 0.76), dark, 0, 2.05, 0);
    const face = cv(256, 256, c => { c.fillStyle = '#f4f8ff'; c.fillRect(0, 0, 256, 256); const col = ['#d8322c', '#2a6fd8', '#e8b820', '#2e9a5a', '#7a3ab8', '#1c1c22', '#e87828'];
      for (let r = 0; r < 3; r++) { c.fillStyle = '#dfe6f0'; c.fillRect(0, 74 + r * 84, 256, 8); for (let i = 0; i < 7; i++) { c.fillStyle = col[(i * 3 + r * 2) % 7]; c.fillRect(12 + i * 34, 14 + r * 84, 22, 56); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(15 + i * 34, 18 + r * 84, 5, 46); c.fillStyle = r === 0 && i % 3 === 0 ? '#e03030' : '#3060d8'; c.fillRect(17 + i * 34, 76 + r * 84, 12, 5); } } });
    put(g, new THREE.PlaneGeometry(1.1, 1.05), lit({ map: face }), 0, 1.42, 0.365); put(g, box(1.16, 1.11, 0.02), dark, 0, 1.42, 0.352);
    put(g, box(0.9, 0.24, 0.04), dark, 0, 0.36, 0.365); put(g, box(0.18, 0.26, 0.03), std({ color: 0x9aa4b4, roughness: 0.3, metalness: 0.8 }), 0.42, 0.72, 0.368); put(g, box(0.5, 0.1, 0.03), lit({ color: 0x8fe0ff }), -0.2, 0.74, 0.368);
    models.jihanki = g; }
  // 立てかけたサーフボード
  { const g = new THREE.Group(), wood = std({ color: 0x6a4a30, roughness: 0.8 });
    for (const sx of [-1, 1]) { put(g, cyl(0.05, 0.06, 1.5, 8), wood, sx * 0.72, 0.75, -0.12, 0.12); put(g, box(0.3, 0.06, 0.5), wood, sx * 0.72, 0.03, 0); }
    put(g, cyl(0.04, 0.04, 1.5, 8), wood, 0, 1.38, -0.2, 0, 0, Math.PI / 2);
    [[-0.42, 0xf3efe2, 0xd8322c, 0.06], [0.05, 0x2f8fd0, 0xf3efe2, -0.04], [0.5, 0xf0b62a, 0x1c2a4a, 0.05]].forEach(([x, c1, c2, rz], i) => {
      const y = 1.02 + (i % 2) * 0.06; put(g, ball(1, 0.25, 1.02, 0.035), std({ color: c1, roughness: 0.25 }), x, y, 0.08 - i * 0.02, -0.16, 0, rz); put(g, box(0.035, 1.75, 0.012), std({ color: c2, roughness: 0.3 }), x, y, 0.118 - i * 0.02, -0.16, 0, rz); });
    models.surfrack = g; }
  // クーラーボックスと、うき輪
  { const g = new THREE.Group(), white = std({ color: 0xeef0f2, roughness: 0.45 }), blue = std({ color: 0x1f6fc0, roughness: 0.4 });
    put(g, box(0.95, 0.44, 0.62), white, -0.14, 0.22, 0); put(g, box(1.0, 0.13, 0.67), blue, -0.14, 0.5, 0); put(g, box(0.5, 0.04, 0.05), white, -0.14, 0.6, 0); for (const sx of [-1, 1]) put(g, box(0.05, 0.08, 0.05), white, -0.14 + sx * 0.23, 0.57, 0);
    put(g, new THREE.TorusGeometry(0.27, 0.1, 10, 22), std({ color: 0xe8442c, roughness: 0.4 }), 0.5, 0.31, 0.1, 0.3, 0.5, 0); put(g, new THREE.TorusGeometry(0.27, 0.102, 10, 6, 0.7), white, 0.5, 0.31, 0.1, 0.3, 0.5, 0);
    models.cooler = g; }
  // ギターのアンプ（2段）
  { const g = new THREE.Group(), tolex = std({ color: 0x17171b, roughness: 0.7 }), knob = std({ color: 0xd8c08a, roughness: 0.3, metalness: 0.7 });
    const cloth = cv(128, 128, c => { c.fillStyle = '#4a3f30'; c.fillRect(0, 0, 128, 128); c.strokeStyle = 'rgba(210,190,140,0.5)'; c.lineWidth = 1; for (let i = -128; i < 256; i += 6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.stroke(); c.beginPath(); c.moveTo(i + 128, 0); c.lineTo(i, 128); c.stroke(); } });
    put(g, box(1.4, 1.2, 0.62), tolex, 0, 0.62, 0); put(g, new THREE.PlaneGeometry(1.24, 1.02), std({ map: cloth, roughness: 0.95 }), 0, 0.62, 0.312);
    put(g, box(1.3, 0.6, 0.55), tolex, 0, 1.54, 0); put(g, box(1.16, 0.16, 0.02), std({ color: 0xcfc6ac, roughness: 0.4, metalness: 0.5 }), 0, 1.66, 0.28); put(g, new THREE.PlaneGeometry(1.16, 0.26), std({ map: cloth, roughness: 0.95 }), 0, 1.44, 0.277);
    for (let i = 0; i < 6; i++) put(g, cyl(0.035, 0.035, 0.05, 10), knob, -0.42 + i * 0.17, 1.66, 0.3, Math.PI / 2); put(g, box(0.05, 0.05, 0.02), lit({ color: 0xff4a3a }), 0.52, 1.66, 0.292);
    for (const sx of [-1, 1]) for (const y of [0.04, 1.22]) put(g, box(0.1, 0.06, 0.64), knob, sx * 0.66, y, 0); put(g, box(0.4, 0.04, 0.08), tolex, 0, 1.87, 0);
    models.amp = g; }
  // 雲のかたまり（とびこえる）
  { const g = new THREE.Group(), wool = std({ color: 0xf2f4ff, roughness: 1, emissive: 0x5a62b0, emissiveIntensity: 0.55 });
    for (const [x, y, z, r] of [[0, 0.3, 0, 0.5], [-0.55, 0.26, 0.1, 0.4], [0.55, 0.27, -0.05, 0.42], [-0.2, 0.42, -0.25, 0.36], [0.25, 0.44, 0.2, 0.34], [-0.8, 0.18, -0.15, 0.27], [0.82, 0.17, 0.18, 0.26]]) put(g, ball(r, 1, 0.82, 1), wool, x, y, z);
    models.kumo = g; }
  // 大きな目覚まし時計
  { const g = new THREE.Group(), body = std({ color: 0xd8322c, roughness: 0.3, metalness: 0.4 }), metal = std({ color: 0xd8c890, roughness: 0.25, metalness: 0.85 }), dark = std({ color: 0x16161a, roughness: 0.5 });
    const face = cv(256, 256, c => { c.fillStyle = '#fbf6e6'; c.beginPath(); c.arc(128, 128, 126, 0, TAU); c.fill(); c.fillStyle = '#1a1a1e'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.save(); c.translate(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); c.rotate(a); c.fillRect(-4, -12, 8, i % 3 ? 14 : 24); c.restore(); }
      c.lineCap = 'round'; c.strokeStyle = '#1a1a1e'; c.lineWidth = 12; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 46, 128 - 40); c.stroke(); c.lineWidth = 8; c.beginPath(); c.moveTo(128, 128); c.lineTo(128, 128 - 88); c.stroke(); c.fillStyle = '#d8322c'; c.beginPath(); c.arc(128, 128, 10, 0, TAU); c.fill(); });
    put(g, cyl(0.72, 0.72, 0.42, 28), body, 0, 0.98, 0, Math.PI / 2); put(g, new THREE.CircleGeometry(0.62, 28), lit({ map: face, color: 0xfff2d8 }), 0, 0.98, 0.215); put(g, new THREE.TorusGeometry(0.66, 0.06, 8, 28), metal, 0, 0.98, 0.2);
    for (const sx of [-1, 1]) { put(g, ball(0.27, 1, 0.75, 1), metal, sx * 0.44, 1.72, 0, 0, 0, -sx * 0.5); put(g, cyl(0.04, 0.04, 0.26, 8), metal, sx * 0.34, 1.6, 0, 0, 0, -sx * 0.5); put(g, cyl(0.05, 0.08, 0.36, 8), dark, sx * 0.4, 0.2, 0, 0, 0, sx * 0.35); }
    put(g, cyl(0.03, 0.03, 0.3, 8), dark, 0, 1.86, 0); put(g, ball(0.07), dark, 0, 2.0, 0);
    models.tokei = g; }
  // ---- ボスの投げ物 ----
  { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = models.makura.clone(); m.position.y = i * 0.58; m.rotation.y = (i - 1) * 0.3; g.add(m); } models.bmakura = g; }   // まくらの山
  Object.assign(models, world.props);   // 本の街と配信スタジオの、よける物（world.js）
  { const g = new THREE.Group(), m = models.mikan.clone(); m.scale.setScalar(1.9); g.add(m); models.bmikan = g; }
  { const g = new THREE.Group(), sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.42 : 0.95; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3 }).translate(0, 0, -0.15);
    const m = put(g, geo, std({ color: 0xffe07a, roughness: 0.35, emissive: 0xffb020, emissiveIntensity: 0.9 }), 0, 0.98, 0, 0, 0, 0.22); m.material.userData.glow = true; models.bstar = g; }
  { const g = new THREE.Group(), wool = std({ color: 0xf6f3ea, roughness: 1 }); for (const [x, y, z, r] of [[0, 0.36, 0, 0.42], [-0.42, 0.3, 0.05, 0.33], [0.42, 0.3, -0.05, 0.34], [0, 0.5, -0.2, 0.3], [0.1, 0.3, 0.3, 0.28]]) put(g, ball(r), wool, x, y, z); models.kedama = g; }
  // ---- ボス ----
  const eyes = (g, y, z, gap, sz, col, tilt = 0.5) => {   // おこった目（手前向き）
    const white = lit({ color: 0xd8d0be }), dark = std({ color: 0x15121a, roughness: 0.4 }), iris = lit({ color: col });
    for (const sx of [-1, 1]) {
      put(g, ball(sz, 1, 1.15, 0.45), white, sx * gap, y, z); put(g, ball(sz * 0.55, 1, 1, 0.5), iris, sx * gap * 0.94, y - sz * 0.1, z + sz * 0.3); put(g, ball(sz * 0.26, 1, 1, 0.5), dark, sx * gap * 0.92, y - sz * 0.1, z + sz * 0.46);
      put(g, box(sz * 2.5, sz * 0.5, sz * 0.5), dark, sx * gap, y + sz * 1.05, z + sz * 0.3, 0, 0, -sx * tilt);
    }
  };
  { // 大まくら
    const g = new THREE.Group(), geo = new THREE.BoxGeometry(3.1, 2.0, 1.0, 14, 10, 4), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const u = P.getX(i) / 1.55, v = P.getY(i) / 1.0, k = (1 - Math.pow(Math.abs(u), 3)) * (1 - Math.pow(Math.abs(v), 3)); P.setZ(i, P.getZ(i) * (0.14 + 1.35 * k)); const c = Math.pow(Math.abs(u * v), 1.5); P.setX(i, P.getX(i) * (1 + 0.1 * c)); P.setY(i, P.getY(i) * (1 + 0.14 * c)); }
    geo.computeVertexNormals(); const cloth = std({ color: 0xcfc7b6, roughness: 0.95 });
    put(g, geo, cloth, 0, 1.5, 0); put(g, box(3.2, 0.14, 0.2), std({ color: 0x8a2f3a, roughness: 0.8 }), 0, 1.5, 0); put(g, box(0.14, 2.1, 0.2), std({ color: 0x8a2f3a, roughness: 0.8 }), 0, 1.5, 0).visible = false;
    eyes(g, 1.82, 0.62, 0.62, 0.27, 0xff5a2a);
    const mouth = put(g, ball(0.5, 1.25, 0.5, 0.3), std({ color: 0x1a0d14, roughness: 0.6 }), 0, 1.02, 0.6); mouth.castShadow = false;
    for (let i = 0; i < 5; i++) put(g, new THREE.ConeGeometry(0.075, 0.2, 6), lit({ color: 0xfff6e0 }), -0.4 + i * 0.2, 1.17, 0.72, Math.PI);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) put(g, ball(0.13), std({ color: 0xd9a531, roughness: 0.4, metalness: 0.6 }), sx * 1.68, 1.5 + sy * 1.12, 0);
    models.boss_makura = g; }
  { // ひつじの王
    const g = new THREE.Group(), sh = models.sheep.clone(); sh.scale.setScalar(SHEEP * 1.75); g.add(sh);
    const bb = new THREE.Box3().setFromObject(g), gold = std({ color: 0xf0c040, roughness: 0.25, metalness: 0.85, emissive: 0x3a2800 }), top = bb.max.y, fz = bb.max.z;
    const cr = new THREE.Group(); put(cr, cyl(0.42, 0.36, 0.3, 14), gold, 0, 0.15, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; put(cr, new THREE.ConeGeometry(0.11, 0.34, 6), gold, Math.cos(a) * 0.36, 0.44, Math.sin(a) * 0.36); put(cr, ball(0.065), lit({ color: i % 2 ? 0xff4a5a : 0x5ac8ff }), Math.cos(a) * 0.43, 0.17, Math.sin(a) * 0.43); }
    cr.position.set(0, top - 0.12, fz * 0.5); cr.rotation.x = 0.16; g.add(cr); g.userData.crown = cr;
    models.boss_hitsuji = g; }
  { // こたつ大将
    const g = new THREE.Group(), k = models.kotatsu.clone(); k.scale.setScalar(1.75); g.add(k);
    const bb = new THREE.Box3().setFromObject(g); eyes(g, bb.max.y * 0.5, bb.max.z + 0.02, 0.4, 0.17, 0xffa020, 0.42);
    for (const [x, z, s] of [[0, 0, 1.1], [-0.42, 0.1, 0.85], [0.4, -0.08, 0.9], [0, 0.02, 0.8]]) { const m = models.mikan.clone(); m.scale.setScalar(s * 0.55); m.position.set(x, bb.max.y + (s === 0.8 ? 0.42 : 0), z); g.add(m); }
    models.boss_kotatsu = g; }
  { // ねむりの月
    const g = new THREE.Group(), sh = new THREE.Shape(); sh.absarc(0, 0, 1.45, -Math.PI * 0.62, Math.PI * 0.62, false); sh.absarc(0.95, 0, 1.2, Math.PI * 0.78, -Math.PI * 0.78, true); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 5, curveSegments: 40 }).translate(0, 0, -0.25);
    const mm = put(g, geo, std({ color: 0xf2dc8a, roughness: 0.6, emissive: 0xc89020, emissiveIntensity: 0.3 }), 0.2, 3.0, 0, 0, Math.PI, 0);
    const dark = std({ color: 0x1a1430, roughness: 0.5 });
    put(g, ball(0.2, 1, 1.1, 0.4), lit({ color: 0xd8d0be }), -0.72, 3.38, 0.46); put(g, ball(0.11, 1, 1, 0.5), lit({ color: 0x7a4ae0 }), -0.72, 3.33, 0.54); put(g, box(0.56, 0.16, 0.14), dark, -0.72, 3.56, 0.5, 0, 0, -0.35);
    put(g, ball(0.2, 1.3, 0.5, 0.3), dark, -0.82, 2.72, 0.44, 0, 0, 0.3);
    put(g, new THREE.ConeGeometry(0.62, 1.5, 14), std({ color: 0x4a3aa8, roughness: 0.8 }), -0.25, 4.72, 0, 0, 0, 0.55); put(g, ball(0.2), lit({ color: 0xfff3b0 }), -0.95, 5.3, 0); put(g, new THREE.TorusGeometry(0.6, 0.14, 8, 20), std({ color: 0xf2f0ff, roughness: 1 }), 0.1, 4.1, 0, Math.PI / 2, 0.5, 0);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffe9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.22 })); halo.scale.setScalar(8); halo.position.set(0, 3, -0.4); g.add(halo);
    models.boss_tsuki = g; }
  for (const k of ['makura', 'hitsuji', 'kotatsu', 'tsuki']) models['boss_' + k].traverse(m => { if (m.isMesh) m.castShadow = !m.material.isMeshBasicMaterial; });
}

// ================================================================ 小物（光の粒・輪・流れるほこり）
function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
const dotTex = softDot();
// 布団へ吸われていく、ほこり（うしろへ流れる。引力と速さが目に見える）
const DUST = 150, dustGeo = new THREE.BufferGeometry(), dustP = new Float32Array(DUST * 3), dust = [];
for (let i = 0; i < DUST; i++) dust.push({ x: (Math.random() - 0.5) * 8, y: 0.1 + Math.random() * 3.2, z: -Math.random() * 46 + 6, k: 0.5 + Math.random() });
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustP, 3));
const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dotTex, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, color: 0xffe9c4, blending: THREE.AdditiveBlending }));
dustPts.frustumCulled = false; scene.add(dustPts);
const SP = 320, sparkGeo = new THREE.BufferGeometry(), sparkP = new Float32Array(SP * 3), sparkC = new Float32Array(SP * 3), sparks = [];
for (let i = 0; i < SP; i++) sparks.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), g: 1 });
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkP, 3)); sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkC, 3));
const sparkPts = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: dotTex, size: 0.17, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending }));
sparkPts.frustumCulled = false; scene.add(sparkPts);
let sparkI = 0;
function burst(p, color, n, speed, up = 2.2, grav = 5, fwd = 0) {
  for (let i = 0; i < n; i++) {
    const s = sparks[sparkI++ % SP], a = Math.random() * TAU, e = Math.random();
    s.p.copy(p); s.v.set(Math.cos(a) * speed * (0.4 + e), up * (0.5 + Math.random()), Math.sin(a) * speed * (0.4 + e) + fwd); s.c.set(color); s.life = 0.5 + Math.random() * 0.4; s.g = grav;
  }
}
// 風切りの線（横へ移った時）: 先が明るく、うしろへ消える、細い線のたば
const dashM = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 9; i++) { const y = 10 + i * 13.5 + (i % 2) * 3, x0 = 20 + ((i * 53) % 90), w = 1.5 + (i * 7 % 4); const gr = g.createLinearGradient(x0, 0, 250, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x0, y, 250 - x0, w); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, color: 0xfff4dc }));
  m.visible = false; m.frustumCulled = false; scene.add(m); return m;
})();
// はっきり描いた形の効果（ぼやけた光の粒だけにしない）: 当たった所のとげとげ、拾った時の星
function shapeTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64); draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const hitTex = shapeTex(g => { const spike = (n, r0, r1, col) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, r = i % 2 ? r0 : r1 * (0.76 + 0.24 * ((i * 7) % 5) / 4); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = col; g.fill(); }; spike(11, 27, 63, '#3a0d00'); spike(11, 25, 58, '#ff7a1a'); spike(11, 21, 50, '#ffe23a'); spike(11, 13, 34, '#ffffff'); });
const starTex = shapeTex(g => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 11 : 56; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = '#fff'; g.shadowColor = '#ffd45a'; g.shadowBlur = 8; g.fill(); });
const hitM = new THREE.Sprite(new THREE.SpriteMaterial({ map: hitTex, transparent: true, depthTest: false, depthWrite: false, fog: false })); hitM.visible = false; hitM.renderOrder = 50; scene.add(hitM);
const STARS = 18, stars = [];
for (let i = 0; i < STARS; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); stars.push({ m, life: 0, max: 1, v: new THREE.Vector3(), s: 1, rot: 0 }); }
let starI = 0, hitT = 0;
function starBurst(p, n, color, size = 0.5, speed = 3) {
  for (let i = 0; i < n; i++) { const st = stars[starI++ % STARS], a = Math.random() * TAU; st.m.position.copy(p); st.v.set(Math.cos(a) * speed * (0.5 + Math.random()), 1.5 + Math.random() * 3, -S.speed * 0.45 + Math.sin(a) * speed * 0.4); st.life = st.max = 0.4 + Math.random() * 0.2; st.s = size * (0.6 + Math.random() * 0.7); st.rot = (Math.random() - 0.5) * 9; st.m.material.color.set(color); st.m.material.rotation = Math.random() * TAU; st.m.visible = true; }
}
function hitMark(p, size = 2.7) { hitM.position.copy(p); hitM.material.rotation = Math.random() * TAU; hitM.userData.size = size; hitT = 0.22; hitM.visible = true; }
// 効果は、当たった瞬間の止め（ヒットストップ）の間も、動かし続ける
function fx(dt) {
  boomStep(dt);
  if (hitT > 0) { hitT -= dt; const k = clamp(1 - hitT / 0.22, 0, 1); hitM.scale.setScalar(hitM.userData.size * (0.45 + 0.75 * (1 - Math.pow(1 - k, 3)))); hitM.material.opacity = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45; if (hitT <= 0) hitM.visible = false; }
  for (const st of stars) { if (st.life <= 0) continue; st.life -= dt; if (st.life <= 0) { st.m.visible = false; continue; } const k = st.life / st.max; st.v.y -= 6 * dt; st.m.position.addScaledVector(st.v, dt); st.m.scale.setScalar(st.s * (0.35 + 0.65 * k)); st.m.material.rotation += st.rot * dt; st.m.material.opacity = Math.min(1, k * 2.2); }
}
const rings = [];
const ringGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
function ring(p, color, r0, r1, time) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.copy(p); m.position.y += 0.06; scene.add(m); rings.push({ m, r0, r1, t: 0, time });
}

// ================================================================ 保存
const SAVE = 'futon-inryoku';
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch (e) { return {}; } })();
if (save.ver !== 2) { save.best = 0; save.bestNight = 0; save.ranks = {}; save.hints = {}; save.plays = 0; save.ver = 2; }   // 作り直す前の記録は、点の付き方がちがうので引きつがない（図鑑はそのまま）
save.best = save.best || 0; save.bestNight = save.bestNight || 0; save.items = save.items || {}; save.ranks = save.ranks || {}; save.story = save.story || 0; save.lines = save.lines || {};
if (!save.towerV) { save.towerV = 2; if (save.towerTime) { save.towerOld = save.towerTime; save.towerTime = 0; } }   // 塔が8階から10階になったので、速さの記録は取り直す（前の記録は towerOld に残す）
save.wear = save.wear || 'kuro'; save.futon = save.futon || 'ai'; save.room = save.room || 'washitsu'; save.plays = save.plays || 0; save.hints = save.hints || {};
function hint(id) { if (save.hints[id] || S.guide < window.GUIDE.length) return; save.hints[id] = 1; S.hintText = window.HINTS[id]; S.hintT = 3.2; keep(); }
function keep() { if (window.DBG && window.DBG.noSave) return; try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) { } }   // DBG.noSave = 動作確認の間は、保存しない
// 中身（ボス・乗り物・拾う物）に使う段。走り始めた時の段のまま、終わるまで変えない。おまけなしの回は 0
const playLv = () => S.mode === 'title' || S.lv === undefined ? memberLv() : S.lv;
const plainOn = () => !!save.plain && !!window.UI && window.UI.rankOpen !== false && memberLv() >= 1 && S.want !== 'rush' && !(memberLv() >= 2 && save.course === 'ura') && !(CFG.endless === 2 && save.course === 'endless');   // イベント中に、メンバーがおまけなしで順位に挑む回
const memberLv = () => { try { return window.ghMember ? window.ghMember.level() : 0; } catch (e) { return 0; } };

// ================================================================ 追ってくる布団
// 波のように立ち上がる掛け布団。前のふち（えり）がめくれ上がって、のみこもうとする。下に敷布団、上にまくら。
const FW = 6.5, FD = 12, FNX = 26, FNZ = 40;
let fu = null;
function quiltTex(skin) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = b.height = 512; const gb = b.getContext('2d');
  const col = '#' + new THREE.Color(skin.cover).getHexString();
  g.fillStyle = col; g.fillRect(0, 0, 1024, 1024);
  if (skin.pattern === 'karakusa') {
    g.strokeStyle = 'rgba(245,245,235,0.9)'; g.lineWidth = 7; g.lineCap = 'round';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cx = x * 128 + (y % 2 ? 64 : 0), cy = y * 128 + 64; g.beginPath(); for (let a = 0; a < 9.2; a += 0.2) { const rr = 4 + a * 5.2; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.stroke(); }
  } else if (skin.pattern === 'kumo') {
    g.fillStyle = 'rgba(255,255,255,0.95)';
    for (let i = 0; i < 30; i++) { const cx = (i * 197) % 1024, cy = (i * 131 + 40) % 1024; for (const [dx, dy, rr] of [[0, 0, 34], [34, 6, 26], [-34, 8, 24], [12, -20, 24]]) { g.beginPath(); g.arc(cx + dx, cy + dy, rr, 0, TAU); g.fill(); } }
  } else if (skin.pattern === 'ichimatsu') {
    g.fillStyle = 'rgba(236,230,214,0.95)';
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 64, 64, 64);
  } else if (skin.pattern === 'hoshi') {
    for (let i = 0; i < 260; i++) { const x = (i * 389) % 1024, y = (i * 613 + 71) % 1024, r = 1.5 + (i * 7 % 5); g.fillStyle = i % 9 ? 'rgba(255,250,220,0.9)' : 'rgba(255,214,110,1)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(190,210,255,0.35)'; g.lineWidth = 60; g.beginPath(); g.moveTo(-50, 250); g.bezierCurveTo(300, 100, 700, 900, 1080, 760); g.stroke();
  } else if (skin.pattern === 'kin') {
    g.strokeStyle = 'rgba(120,40,20,0.8)'; g.lineWidth = 5;
    for (let y = -1; y < 19; y++) for (let x = -1; x < 17; x++) { const cx = x * 64 + (y % 2 ? 32 : 0), cy = y * 56; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(cx + Math.cos(k * TAU / 6 + 0.52) * 34, cy + Math.sin(k * TAU / 6 + 0.52) * 34); g.closePath(); g.stroke(); g.fillStyle = 'rgba(255,240,170,0.9)'; g.beginPath(); g.arc(cx, cy, 7, 0, TAU); g.fill(); }
  }
  // キルトのます目（ふくらみの明るさと、ぬい目）
  const NX = 6, NY = 10;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const cw = 1024 / NX, ch = 1024 / NY, cx = (x + 0.5) * cw, cy = (y + 0.5) * ch;
    const gr = g.createRadialGradient(cx - cw * 0.12, cy - ch * 0.15, 4, cx, cy, cw * 0.72); gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,10,0.42)');
    g.fillStyle = gr; g.fillRect(x * cw, y * ch, cw, ch);
    const bw = 512 / NX, bh = 512 / NY, gg = gb.createRadialGradient((x + 0.5) * bw, (y + 0.5) * bh, 2, (x + 0.5) * bw, (y + 0.5) * bh, bw * 0.7); gg.addColorStop(0, '#fff'); gg.addColorStop(1, '#101010'); gb.fillStyle = gg; gb.fillRect(x * bw, y * bh, bw, bh);
  }
  // えり（前のふちの、白い折り返し）。絵の下が、布団の前
  const eg = g.createLinearGradient(0, 1024, 0, 1024 - 96); eg.addColorStop(0, '#f6f3ea'); eg.addColorStop(0.85, '#e4e0d6'); eg.addColorStop(1, '#b9b6ae'); g.fillStyle = eg; g.fillRect(0, 1024 - 96, 1024, 96);
  gb.fillStyle = '#d0d0d0'; gb.fillRect(0, 512 - 48, 512, 48);
  // 布の織り目（写真から作られた質感）を、色とでこぼこの両方に重ねる
  const big = document.createElement('canvas'); big.width = big.height = 2048; const gg2 = big.getContext('2d'); gg2.drawImage(c, 0, 0, 2048, 2048);
  if (WEAVE.naturalWidth) {
    const tile = document.createElement('canvas'); tile.width = tile.height = 256; tile.getContext('2d').drawImage(WEAVE, 0, 0, 256, 256);
    gg2.globalCompositeOperation = 'multiply'; gg2.fillStyle = gg2.createPattern(tile, 'repeat'); gg2.fillRect(0, 0, 2048, 2048); gg2.globalCompositeOperation = 'source-over';
    const small = document.createElement('canvas'); small.width = small.height = 64; small.getContext('2d').drawImage(WEAVE, 0, 0, 64, 64);
    gb.globalCompositeOperation = 'overlay'; gb.globalAlpha = 0.5; gb.fillStyle = gb.createPattern(small, 'repeat'); gb.fillRect(0, 0, 512, 512); gb.globalAlpha = 1; gb.globalCompositeOperation = 'source-over';
  }
  const t = new THREE.CanvasTexture(big); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const tb = new THREE.CanvasTexture(b);
  return [t, tb];
}
// ================================================================ 新しい拾い物の形（自転車と、取ってはいけない物）
let rideBike = null, rideBoard = null, rideRocket = null, rkOff = null;
function buildItems() {
  const std = o => new THREE.MeshStandardMaterial(o);
  const put = (grp, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); grp.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
  const ref = new THREE.Box3().setFromObject(models.book).getSize(new THREE.Vector3()), want = Math.max(ref.x, ref.y, ref.z) * 1.25;
  const fitTo = (g, k = 1) => { const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), f = want * k / Math.max(sz.x, sz.y, sz.z); const w = new THREE.Group(); g.position.sub(c); g.scale.setScalar(1); const in2 = new THREE.Group(); in2.add(g); in2.scale.setScalar(f); w.add(in2); return w; };
  // 自転車（横から見た形。前が -z）
  const bike = () => {
    const g = new THREE.Group(), tire = std({ color: 0x17181c, roughness: 0.85 }), rim = std({ color: 0xcfd6de, roughness: 0.3, metalness: 0.8 }), frame = std({ color: 0xe0452e, roughness: 0.35, metalness: 0.3 }), dark = std({ color: 0x24262c, roughness: 0.6 });
    const wheels = [];
    for (const z of [-0.52, 0.52]) { const w = new THREE.Group(); put(w, new THREE.TorusGeometry(0.33, 0.045, 10, 28), tire, 0, 0, 0, 0, Math.PI / 2, 0); put(w, new THREE.TorusGeometry(0.29, 0.015, 6, 24), rim, 0, 0, 0, 0, Math.PI / 2, 0); for (let i = 0; i < 4; i++) put(w, cyl(0.008, 0.008, 0.58, 5), rim, 0, 0, 0, i * Math.PI / 4, 0, 0); w.position.set(0, 0.37, z); g.add(w); wheels.push(w); }
    const bar = (x0, y0, z0, x1, y1, z1, r, m) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), me = new THREE.Mesh(cyl(r, r, a.distanceTo(b), 8), m); me.position.copy(a).add(b).multiplyScalar(0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(me); };
    bar(0, 0.37, 0.52, 0, 0.42, 0.02, 0.028, frame); bar(0, 0.42, 0.02, 0, 0.86, 0.2, 0.03, frame); bar(0, 0.86, 0.2, 0, 0.9, -0.36, 0.03, frame); bar(0, 0.42, 0.02, 0, 0.9, -0.36, 0.03, frame); bar(0, 0.86, 0.2, 0, 0.37, 0.52, 0.022, frame);
    bar(0, 0.37, -0.52, 0, 1.04, -0.34, 0.026, rim); bar(-0.24, 1.04, -0.34, 0.24, 1.04, -0.34, 0.022, dark); bar(0, 0.86, 0.2, 0, 0.98, 0.24, 0.02, rim);
    put(g, ball(0.1, 0.8, 0.35, 1.5), dark, 0, 1.0, 0.25); put(g, cyl(0.07, 0.07, 0.03, 14), rim, 0, 0.42, 0.02, 0, 0, Math.PI / 2);
    g.userData.wheels = wheels; return g;
  };
  models.jitensha = fitTo(bike(), 1.15);
  rideBike = bike(); rideBike.traverse(c => { if (c.isMesh) c.castShadow = true; }); rideBike.visible = false; scene.add(rideBike);
  { const b = models.skate.clone(); b.quaternion.set(0.50283, 0.185525, -0.111475, 0.836849).invert(); b.position.set(0, -0.26, 0).applyQuaternion(b.quaternion); rideBoard = new THREE.Group(); rideBoard.add(b); }   // 拾い物は立てかけた形なので、乗る時は、寝かせて足の下に敷く
  rideBoard.visible = false; scene.add(rideBoard);
  // 目覚ましロケット: 目覚まし時計に、2本の噴射口
  { const rocket = () => { const g = new THREE.Group(), t = models.tokei.clone(), m = std({ color: 0xc9d2dc, roughness: 0.25, metalness: 0.85 }), red = std({ color: 0xd8322c, roughness: 0.35, metalness: 0.3 }), fire = []; t.scale.setScalar(0.5); t.position.y = 0.05; g.add(t);
      for (const sx of [-1, 1]) { put(g, cyl(0.13, 0.13, 0.62), red, sx * 0.46, 0.45, 0); put(g, new THREE.ConeGeometry(0.13, 0.26, 16), m, sx * 0.46, 0.89, 0); put(g, cyl(0.09, 0.16, 0.16), m, sx * 0.46, 0.07, 0); for (const a of [0, 1]) put(g, box(0.03, 0.24, 0.2), m, sx * (0.46 + 0.13), 0.24, 0, 0, 0, sx * 0.3); const f = new THREE.Group(); put(f, new THREE.ConeGeometry(0.12, 0.62, 12), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), 0, -0.3, 0, Math.PI); put(f, new THREE.ConeGeometry(0.065, 0.36, 10), new THREE.MeshBasicMaterial({ color: 0xfff3c0 }), 0, -0.17, 0, Math.PI); f.position.set(sx * 0.46, 0, 0); g.add(f); fire.push(f); } g.userData = {}; return [g, fire]; };
    const [a] = rocket(); models.rocket = fitTo(a, 1.15); const [b, fire] = rocket(); rideRocket = new THREE.Group(); b.rotation.y = Math.PI; b.scale.setScalar(0.36); rideRocket.add(b); rideRocket.userData.fire = fire; rideRocket.visible = false; H.body.add(rideRocket); rideRocket.position.set(0, 0.06, -0.24); [rkOff] = rocket(); rkOff.visible = false; scene.add(rkOff); }
  // くぐる物: のれん（竹ざおに布）と、ちょうちんの列。下 1.05m があいている
  { const pole = std({ color: 0x6b7f3a, roughness: 0.55 }), post = std({ color: 0x2a180d, roughness: 0.6 });
    const frame = g => { for (const sx of [-1, 1]) put(g, cyl(0.06, 0.07, 2.4, 8), post, sx * 1.02, 1.2, 0); put(g, cyl(0.045, 0.045, 2.2, 8), pole, 0, 2.25, 0, 0, 0, Math.PI / 2); };
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#243a7a'; x.fillRect(0, 0, 256, 128); x.fillStyle = 'rgba(255,255,255,0.07)'; for (let i = 0; i < 128; i += 3) x.fillRect(0, i, 256, 1);
    x.strokeStyle = '#f4ead0'; x.lineWidth = 9; for (const cx of [43, 128, 213]) { x.beginPath(); x.arc(cx, 62, 26, 0, TAU); x.stroke(); x.beginPath(); x.moveTo(cx - 18, 62); x.lineTo(cx + 18, 62); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const cloth = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x1a2a66, emissiveIntensity: 0.5 });
    const g = new THREE.Group(); frame(g);
    for (let i = 0; i < 3; i++) { const geo = new THREE.PlaneGeometry(0.64, 1.18, 1, 4); geo.attributes.uv.array.forEach((v, j, a) => { if (j % 2 === 0) a[j] = (i + v) / 3; }); const m = put(g, geo, cloth, (i - 1) * 0.66, 1.64, 0); m.rotation.x = (i - 1) * 0.05; }
    g.traverse(m => { if (m.isMesh) m.castShadow = true; }); models.noren = g;
    const g2 = new THREE.Group(); frame(g2); const paper = new THREE.MeshBasicMaterial({ color: 0xffb060 }), cap = std({ color: 0x151012, roughness: 0.5 });
    for (let i = 0; i < 4; i++) { const px = (i - 1.5) * 0.48; put(g2, cyl(0.008, 0.008, 0.2, 4), cap, px, 2.14, 0); put(g2, ball(0.19, 1, 1.25, 1), paper, px, 1.78, 0); put(g2, cyl(0.1, 0.1, 0.05, 10), cap, px, 2.02, 0); put(g2, cyl(0.1, 0.1, 0.05, 10), cap, px, 1.54, 0); put(g2, cyl(0.012, 0.012, 0.42, 4), std({ color: 0xc8361a, roughness: 0.7 }), px, 1.3, 0); }
    g2.traverse(m => { if (m.isMesh && m.material !== paper) m.castShadow = true; }); models.chochin = g2; }
  // マッサージ機（持ち手の先に、丸い頭）
  { const g = new THREE.Group(), body = std({ color: 0xf2f0ee, roughness: 0.35 }), grip = std({ color: 0x8a7fd0, roughness: 0.5 }), head = std({ color: 0xd9d4f5, roughness: 0.3 });
    put(g, cyl(0.09, 0.11, 0.62), grip, 0, 0.31, 0); put(g, ball(0.2, 1, 0.85, 1), body, 0, 0.72, 0); put(g, cyl(0.1, 0.13, 0.12), body, 0, 0.74, -0.2, Math.PI / 2, 0, 0); put(g, ball(0.13), head, 0, 0.74, -0.33); put(g, cyl(0.025, 0.025, 0.03), std({ color: 0x6fe0a0, emissive: 0x2a8a55, roughness: 0.4 }), 0, 0.45, -0.1, Math.PI / 2, 0, 0);
    g.rotation.z = 0.35; const w = new THREE.Group(); w.add(g); models.massage = fitTo(w); }
  // 目薬（青くすけた容器に、白いふた。目の印のラベル）
  { const g = new THREE.Group(), bottle = std({ color: 0x3aa8ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.82, emissive: 0x0a4a9a, emissiveIntensity: 0.7 }), cap = std({ color: 0xffffff, roughness: 0.3 }), c = document.createElement('canvas'); c.width = 128; c.height = 96; const q = c.getContext('2d');
    q.fillStyle = '#fff'; q.fillRect(0, 0, 128, 96); q.fillStyle = '#1f6fd0'; q.fillRect(0, 0, 128, 12); q.fillRect(0, 84, 128, 12); q.beginPath(); q.moveTo(20, 48); q.quadraticCurveTo(64, 10, 108, 48); q.quadraticCurveTo(64, 86, 20, 48); q.fill(); q.fillStyle = '#fff'; q.beginPath(); q.arc(64, 48, 16, 0, TAU); q.fill(); q.fillStyle = '#0c2a5a'; q.beginPath(); q.arc(64, 48, 9, 0, TAU); q.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    put(g, new THREE.CylinderGeometry(0.25, 0.27, 0.46, 24).scale(1, 1, 0.62), bottle, 0, 0.25, 0); put(g, new THREE.CylinderGeometry(0.1, 0.25, 0.12, 24).scale(1, 1, 0.62), bottle, 0, 0.54, 0); put(g, cyl(0.1, 0.12, 0.26), cap, 0, 0.72, 0); for (let i = 0; i < 3; i++) put(g, new THREE.TorusGeometry(0.115, 0.012, 6, 20), cap, 0, 0.64 + i * 0.07, 0, Math.PI / 2, 0, 0);
    for (const s of [1, -1]) put(g, new THREE.PlaneGeometry(0.34, 0.255), std({ map: t, roughness: 0.4 }), 0, 0.26, s * 0.172, 0, s > 0 ? 0 : Math.PI, 0); g.rotation.z = -0.18; const w = new THREE.Group(); w.add(g); models.megusuri = fitTo(w); }
  // 大盛りごはん（どんぶりに、山もり）
  { const g = new THREE.Group(), bowl = std({ color: 0x23324f, roughness: 0.35 }), rice = std({ color: 0xfbfaf4, roughness: 0.9 }), band = std({ color: 0xe9e2cf, roughness: 0.4 });
    put(g, cyl(0.46, 0.24, 0.34, 24), bowl, 0, 0.2, 0); put(g, cyl(0.47, 0.47, 0.04, 24), band, 0, 0.36, 0); put(g, cyl(0.2, 0.24, 0.06, 20), bowl, 0, 0.03, 0);
    put(g, ball(0.43, 1, 0.95, 1), rice, 0, 0.42, 0); put(g, ball(0.2), rice, 0.13, 0.72, 0.05); put(g, ball(0.17), rice, -0.14, 0.7, -0.06); put(g, ball(0.06, 1, 0.8, 1), std({ color: 0xc8232c, roughness: 0.5 }), 0, 0.9, 0);
    models.oomori = fitTo(g); }
  // 湯たんぽ（小判の形。波の筋と、口の金具）
  { const g = new THREE.Group(), tin = std({ color: 0xd9a441, roughness: 0.32, metalness: 0.75 }), cap = std({ color: 0xf3e6c0, roughness: 0.3, metalness: 0.8 });
    put(g, ball(0.42, 1.25, 0.42, 0.9), tin, 0, 0.3, 0); for (let i = -3; i <= 3; i++) put(g, new THREE.TorusGeometry(0.36 - Math.abs(i) * 0.035, 0.022, 6, 24).scale(1, 0.5, 1), tin, i * 0.13, 0.3, 0, 0, Math.PI / 2, 0);
    put(g, cyl(0.07, 0.07, 0.1), cap, 0.2, 0.5, 0); put(g, cyl(0.085, 0.085, 0.03), cap, 0.2, 0.56, 0);
    g.rotation.x = -0.5; const w = new THREE.Group(); w.add(g); models.yutanpo = fitTo(w); }
}

// ================================================================ 曲がり角（角の広間）。道はここで、右か左へ 90 度曲がる
// 計算の上では、道はいつもまっすぐ。描く直前に、角より先（とうしろ）の物を、主人公から見た本当の位置へ回して置き、描いたら戻す
const CR = CHUNK / (Math.PI / 2);   // 曲がる円の半径。円の長さが、ちょうど1区間
let cornerRoom = null;
function buildCorner() {
  const M = world.M, g = new THREE.Group(), W = CR, D = CR + HALF + 1.2, Hh = 6.6, DH = 4.9, z0 = -(CR - HALF), z1 = -(CR + HALF);
  const add = (geo, mat, x, y, z, ry = 0, sh = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = sh; g.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // たたみ
  const tc = document.createElement('canvas'); tc.width = tc.height = 512; const tx = tc.getContext('2d');
  tx.fillStyle = '#8f8a52'; tx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { tx.fillStyle = `rgba(${40 + Math.random() * 60 | 0},${40 + Math.random() * 50 | 0},10,0.10)`; tx.fillRect(Math.random() * 512, Math.random() * 512, 1, 14); }
  tx.fillStyle = '#1a2416'; for (const [x, y, w, h] of [[0, 0, 512, 10], [0, 251, 512, 10], [0, 0, 10, 512], [251, 0, 10, 256], [0, 502, 512, 10], [502, 0, 10, 512]]) tx.fillRect(x, y, w, h);
  const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace; tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.repeat.set(W * 2 / 3.6, D / 3.6); tt.anisotropy = 8;
  const tatami = new THREE.MeshStandardMaterial({ map: tt, roughness: 0.85 });
  const fl = add(new THREE.PlaneGeometry(W * 2, D), tatami, 0, 0.005, -D / 2); fl.rotation.x = -Math.PI / 2;
  const wall = new THREE.MeshStandardMaterial({ color: 0xb8a98a, roughness: 1, side: THREE.DoubleSide }), wood = M.beam, dark = M.darkwood;
  const ce = add(new THREE.PlaneGeometry(W * 2, D), new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 0.95 }), 0, Hh, -D / 2); ce.rotation.x = Math.PI / 2; const ceilM = ce.material;
  // かべ（入口は手前のまんなか、出口は左右の奥）
  for (const sx of [-1, 1]) {
    add(box(W - HALF, Hh, 0.3), wall, sx * (HALF + (W - HALF) / 2), Hh / 2, 0);                    // 手前のかべ
    add(box(0.3, Hh, -z0), wall, sx * (W + 0.15), Hh / 2, z0 / 2);                                  // 横のかべ（出口より手前）
    add(box(0.3, Hh, D + z1), wall, sx * (W + 0.15), Hh / 2, (z1 - D) / 2);                         // 横のかべ（出口より奥）
    add(box(0.3, Hh - DH, HALF * 2), wall, sx * (W + 0.15), (Hh + DH) / 2, -CR);                    // 出口の上
    add(box(0.34, 0.3, HALF * 2 + 0.6), wood, sx * (W + 0.15), DH + 0.15, -CR);
    for (const zz of [z0, z1]) add(box(0.36, DH, 0.36), wood, sx * (W + 0.1), DH / 2, zz);
    add(box(0.34, DH, 0.34), wood, sx * (HALF + 0.17), DH / 2, 0.02);                              // 入口の柱
    for (const zz of [-3.4, -D + 0.4]) add(box(0.3, Hh, 0.3), wood, sx * (W - 0.1), Hh / 2, zz);
  }
  add(box(HALF * 2, Hh - DH, 0.3), wall, 0, (Hh + DH) / 2, 0); add(box(HALF * 2 + 0.7, 0.32, 0.36), wood, 0, DH + 0.16, 0.02);
  add(box(W * 2 + 0.6, Hh, 0.3), wall, 0, Hh / 2, -D - 0.15);
  for (let i = 0; i < 5; i++) add(box(W * 2, 0.26, 0.22), wood, 0, Hh - 0.13, -1.4 - i * 3.0);
  for (const sx of [-1, 1]) add(box(0.22, 0.26, D), wood, sx * HALF, Hh - 0.13, -D / 2);
  add(box(W * 2, 0.34, 0.12), dark, 0, 0.17, -D + 0.05);
  // 外から見える屋根と、ひさし
  add(box(W * 2 + 2.4, 0.5, D + 2.4), M.ridge, 0, Hh + 0.25, -D / 2, 0, false); add(box(W * 2 + 3.2, 0.16, 1.6), M.ridge, 0, Hh - 0.3, 0.7, 0, false);
  for (const sx of [-1, 1]) add(box(0.3, 2.2, 6), wall, sx * (W + 0.15 + 0.01), 1.1, 3 - 0.01).visible = false;
  // 奥のかべの、大きなあんどん（矢印が光る）
  const arrowTex = (l, r, colL, colR) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f6e2b0'; x.fillRect(0, 0, 1024, 256); x.fillStyle = 'rgba(120,80,20,0.10)'; for (let i = 0; i < 1024; i += 64) x.fillRect(i, 0, 3, 256); x.fillRect(0, 0, 1024, 6); x.fillRect(0, 250, 1024, 6);
    const arrow = (cx, dir, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(cx + dir * 150, 128); x.lineTo(cx + dir * 20, 40); x.lineTo(cx + dir * 20, 92); x.lineTo(cx - dir * 130, 92); x.lineTo(cx - dir * 130, 164); x.lineTo(cx + dir * 20, 164); x.lineTo(cx + dir * 20, 216); x.closePath(); x.fill(); };
    if (l) arrow(250, -1, colL); if (r) arrow(774, 1, colR); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const boardCache = {}, boardOf = (l, r, a, b) => boardCache[[l, r, a, b]] || (boardCache[[l, r, a, b]] = arrowTex(l, r, a, b));
  const boardM = new THREE.MeshBasicMaterial({ map: boardOf(1, 0, '#5a1c12', '#5a1c12') }); const board = add(new THREE.PlaneGeometry(11, 2.75), boardM, 0, 2.5, -D + 0.02, 0, false);
  add(box(11.5, 0.22, 0.2), wood, 0, 3.98, -D + 0.1); add(box(11.5, 0.22, 0.2), wood, 0, 1.02, -D + 0.1);
  // 出口の、のれん（金＝点2倍、青＝布団が遠のく、紺＝ふつうの角）と、ふさぐ時のふすま
  const norenTex = (col, word) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 1024, 256); x.fillStyle = 'rgba(255,255,255,0.06)'; for (let i = 0; i < 256; i += 4) x.fillRect(0, i, 1024, 1); x.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 1; i < 6; i++) x.fillRect(i * 1024 / 6 - 3, 70, 6, 186);
    x.fillStyle = '#fff6dc'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 ' + (word.length > 1 ? 104 : 150) + 'px "Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif'; if (word) for (const cx of [256, 768]) x.fillText(word, cx, 140); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const NT = {}, norenOf = k => NT[k] || (NT[k] = k === 'plain' ? norenTex('#27304f', '') : norenTex(window.FORKS[k].col, window.FORKS[k].word));
  const exits = {};
  for (const sx of [-1, 1]) {
    const nm = new THREE.MeshStandardMaterial({ map: norenOf('plain'), roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: norenOf('plain'), emissiveIntensity: 0.55 });
    nm.transparent = true; const noren = add(new THREE.PlaneGeometry(HALF * 2, 1.7), nm, sx * (W - 0.12), DH - 0.85, -CR, -sx * Math.PI / 2, false);
    const shut = add(new THREE.PlaneGeometry(HALF * 2, DH), M.fusuma, sx * (W - 0.05), DH / 2, -CR, -sx * Math.PI / 2, false);
    const lampM = new THREE.MeshBasicMaterial({ color: 0xffc27a });
    const lamps = [z0 + 0.1, z1 - 0.1].map(zz => add(box(0.5, 0.9, 0.5), lampM, sx * (W - 0.6), 2.2, zz, 0, false));
    exits[sx] = { noren, nm, shut, lampM, lamps };
  }
  // つりあんどん
  for (const [x, z] of [[-4.2, -4], [4.2, -4], [0, -9.5]]) { add(box(0.7, 0.9, 0.7), M.paper, x, Hh - 1.25, z, 0, false); add(box(0.05, 0.9, 0.05), dark, x, Hh - 0.45, z, 0, false); }
  g.userData = { room: true, chunk: true, lamps: [[-4.2, Hh - 1.3, -4, 0xffb060, 1.1], [4.2, Hh - 1.3, -4, 0xffb060, 1.1], [0, Hh - 1.3, -9.5, 0xffb060, 1.2]], segs: null, exits, boardM, board: boardOf, noren: norenOf, wall, tatami, ceil: ceilM };
  cornerRoom = forkRooms.room = g; buildForks(norenOf);
}
// ---- 形のちがう分かれ道。hashi = 空中で二またに割れる橋／dan = 上る道と下る道／tunnel = 2つの丸いトンネル（room = たたみの広間は、上の buildCorner）
// A = 曲がる角度、sl = 坂のかたむき（上る側は＋、下る側は−）
const FORM = { room: { A: Math.PI / 2 }, hashi: { A: 0.74 }, dan: { A: 0.62, sl: 0.2 }, tunnel: { A: 0.66 } }, DAN0 = 3;
const forkRooms = {}, forkM = {};
let tubeGeo = null, railGeo = null;
function buildForks(norenOf) {
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  let sd = 77; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, S3 = o => new THREE.MeshStandardMaterial(o);
  const plank = cv(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) { const v = R() * 26 | 0; g.fillStyle = `rgb(${128 + v},${74 + v},${38 + (v >> 1)})`; g.fillRect(0, i * 64, w, 64); for (let k = 0; k < 26; k++) { g.fillStyle = 'rgba(50,22,8,' + (0.05 + R() * 0.14) + ')'; g.fillRect(R() * w, i * 64 + R() * 60, 60 + R() * 190, 1.5); } g.fillStyle = '#2a1408'; g.fillRect(0, i * 64, w, 4); for (const x of [30, 256, 482]) { g.beginPath(); g.arc(x, i * 64 + 32, 4, 0, TAU); g.fill(); } } });
  const stone = cv(512, 512, (g, w, h) => { g.fillStyle = '#3c4048'; g.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { const v = 84 + R() * 40 | 0; g.fillStyle = `rgb(${v},${v + 3},${v + 10})`; g.fillRect(i * 128 + (j % 2) * 64 + 3, j * 128 + 3, 122, 122); } for (let i = 0; i < 2600; i++) { g.fillStyle = 'rgba(' + (R() < 0.5 ? '20,24,30' : '190,196,206') + ',0.10)'; g.fillRect(R() * w, R() * h, 3, 3); } });
  Object.assign(forkM, {
    deck: S3({ map: plank, roughness: 0.75, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: plank, emissiveIntensity: 0.12 }), red: S3({ color: 0xc8281a, roughness: 0.42, emissive: 0x5a0c06, emissiveIntensity: 0.8 }), gold: S3({ color: 0xe0a62c, roughness: 0.3, metalness: 0.8, emissive: 0x6a4206, emissiveIntensity: 0.9 }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xffc070 }), cloud: S3({ color: 0x7f8cc8, roughness: 1, emissive: 0x2a3568, emissiveIntensity: 0.9 }), stone: S3({ map: stone, roughness: 0.92, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: stone, emissiveIntensity: 0.1 }),
    edge: S3({ color: 0xd8dce6, roughness: 0.7, emissive: 0x6a7288, emissiveIntensity: 0.55 }), rock: S3({ color: 0x3a4054, roughness: 1, flatShading: true, emissive: 0x151a2a, emissiveIntensity: 0.8, side: THREE.DoubleSide }), steel: S3({ side: THREE.DoubleSide, color: 0x59627a, roughness: 0.45, metalness: 0.6, emissive: 0x181e30, emissiveIntensity: 0.7 }),
  });
  const veilT = cv(512, 512, (g, w, h) => {   // 奥から光がさしてくる、長い道のように見せる
    g.fillStyle = '#2a2a30'; g.fillRect(0, 0, w, h); const cx = 256, cy = 330;
    for (let i = 0; i < 90; i++) { const a = R() * TAU, b = 0.01 + R() * 0.035; g.fillStyle = 'rgba(255,255,255,' + (0.05 + R() * 0.16) + ')'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - b) * 700, cy + Math.sin(a - b) * 700); g.lineTo(cx + Math.cos(a + b) * 700, cy + Math.sin(a + b) * 700); g.fill(); }
    for (let k = 0; k < 6; k++) { g.strokeStyle = 'rgba(255,255,255,' + (0.5 - k * 0.06) + ')'; g.lineWidth = 2 + k * 2.5; const r = 26 * Math.pow(1.62, k); g.strokeRect(cx - r, cy - r * 1.05, r * 2, r * 1.75); }
    const q = g.createRadialGradient(cx, cy, 4, cx, cy, 260); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.16, 'rgba(255,255,255,0.85)'); q.addColorStop(0.5, 'rgba(255,255,255,0.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const make = (kind, up) => {
    const F = FORM[kind], RR = CHUNK / F.A, L = CHUNK, g = new THREE.Group(), parts = new Map(), exits = {};
    const hy = (sx, d) => F.sl ? sx * up * F.sl * Math.max(0, d - DAN0) : 0;
    const put = (m, q) => { if (!parts.has(m)) parts.set(m, []); parts.get(m).push(q); };
    const P = (sx, d, x, y) => { const ph = d < L ? d / RR : F.A, r = RR * (1 - Math.cos(ph)) + Math.max(0, d - L) * Math.sin(F.A), f = RR * Math.sin(ph) + Math.max(0, d - L) * Math.cos(F.A); return [sx * r + x * Math.cos(ph), y + hy(sx, d), -(f - x * sx * Math.sin(ph)), sx * ph]; };
    const at = (sx, geo, d, x, y) => { const p = P(sx, d, x, y); geo.rotateY(-p[3]); geo.translate(p[0], p[1], p[2]); return geo; };   // 道に沿って置く
    const strip = (sx, x0, x1, y0, y1, d0, d1, ru, rv) => { const q = new THREE.BufferGeometry(), p = [], uv = [], ix = [], n = 26; for (let j = 0; j <= n; j++) { const d = lerp(d0, d1, j / n), X = v => typeof v === 'function' ? v(d) : v; for (const i of [0, 1]) { const a = P(sx, d, X(i ? x1 : x0), i ? y1 : y0); p.push(a[0], a[1], a[2]); uv.push(i * ru, d * rv); } if (j < n) { const k = j * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); return q; };
    const W = HALF + 0.15; let dS = 0; while (dS < L && P(1, dS, -W, 0)[0] < 0.12) dS += 0.25;   // dS = 左右の道が、はなれる所
    const end = L + 0.4;
    for (const sx of [-1, 1]) {
      const inn = -sx * W, out = sx * W;
      if (kind === 'hashi') {
        const dk = strip(sx, -W, W, 0.004 * sx, 0.004 * sx, 0, end, 1, 0.25); put(forkM.deck, dk);
        for (const [x, d0] of [[out, 0], [inn, dS]]) {
          put(forkM.red, strip(sx, x - 0.13, x + 0.13, 1.12, 1.12, d0, end, 1, 1)); put(forkM.red, strip(sx, x - 0.02, x - 0.02, 0.95, 1.13, d0, end, 1, 1)); put(forkM.red, strip(sx, x + 0.02, x + 0.02, 0.45, 0.6, d0, end, 1, 1)); put(forkM.red, strip(sx, x, x, -0.7, 0.12, d0, end, 1, 1));
          for (let d = d0 + 0.3; d < end; d += 1.9) { put(forkM.red, at(sx, new THREE.CylinderGeometry(0.13, 0.13, 1.4, 10), d, x, 0.65)); put(forkM.gold, at(sx, new THREE.SphereGeometry(0.19, 12, 9), d, x, 1.46)); }
          for (let d = d0 + 1.2; d < end; d += 3.8) { put(forkM.red, at(sx, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), d, x, 2.3)); put(forkM.lamp, at(sx, new THREE.SphereGeometry(0.34, 14, 10).scale(1, 1.2, 1), d, x, 3.3)); }
        }
        for (const d of [3, 8.5, 14]) for (const x of [-2.4, 2.4]) put(forkM.red, at(sx, new THREE.CylinderGeometry(0.22, 0.3, 16, 10), d, x, -8.2));
      } else if (kind === 'dan') {
        const hi = sx * up > 0, inF = d => { const ph = d / RR; return -sx * Math.min(W, RR * (1 - Math.cos(ph)) / Math.cos(ph)); };   // inF = 内がわのふち。左右が重なる間は、まんなかで切る（上りの石段が、下りの道にかぶさらないように）
        put(forkM.stone, strip(sx, inF, out, -0.02, -0.02, 0, end, 2, 0.3));
        for (let d = DAN0; d < end; d += 0.8) { const a = inF(d); put(forkM.edge, at(sx, new THREE.BoxGeometry(Math.abs(out - a), 0.05, 0.1), d, (out + a) / 2, 0.012)); }   // 石段のふち
        if (hi) { put(forkM.stone, strip(sx, inF, inF, -5, 0.5, DAN0, dS, 1.4, 0.3)); put(forkM.edge, strip(sx, d => inF(d) - 0.14, d => inF(d) + 0.14, 0.5, 0.5, DAN0, dS, 1, 1)); }
        for (const [x, d0] of [[out, 0], [inn, dS - 1]]) { put(forkM.stone, strip(sx, x, x, -5, hi ? 0.55 : 1.5, d0, end, 1.4, 0.3)); put(forkM.edge, strip(sx, x - 0.2, x + 0.2, hi ? 0.56 : 1.5, hi ? 0.56 : 1.5, d0, end, 1, 1)); for (let d = d0 + 1.5; d < end; d += 3.6) { put(forkM.stone, at(sx, new THREE.BoxGeometry(0.42, 0.9, 0.42), d, x, (hi ? 0.5 : 1.5) + 0.4)); put(forkM.lamp, at(sx, new THREE.BoxGeometry(0.46, 0.42, 0.46), d, x, (hi ? 0.5 : 1.5) + 1.05)); put(forkM.stone, at(sx, new THREE.CylinderGeometry(0.06, 0.48, 0.3, 4), d, x, (hi ? 0.5 : 1.5) + 1.4)); } }
      } else {
        put(forkM.stone, strip(sx, -W, W, 0.004 * sx, 0.004 * sx, 0, end, 2, 0.3));
        // 山はだに開いた、丸い穴（まわりを光る輪がふちどる）
        const sh = new THREE.Shape(); sh.moveTo(sx > 0 ? -5.2 : -13, -3); sh.lineTo(sx > 0 ? 13 : 5.2, -3); sh.lineTo(sx > 0 ? 11 : 5.2, 8.4); sh.lineTo(3, 10.4); sh.lineTo(-3, 10.4); sh.lineTo(sx > 0 ? -5.2 : -11, 8.4); const ho = new THREE.Path(); ho.absellipse(0, 1.75, 3.5, 3.7, 0, TAU); sh.holes.push(ho); put(forkM.rock, at(sx, new THREE.ShapeGeometry(sh, 40), 13.2, 0, 0));
        const cy = new THREE.CylinderGeometry(1, 1, 3.4, 40, 1, true); cy.rotateX(Math.PI / 2); cy.scale(3.5, 3.7, 1); put(forkM.steel, at(sx, cy, 14.8, 0, 1.75));
        for (const [d, r] of [[12.9, 0.3], [11.9, 0.16]]) { const t = new THREE.TorusGeometry(1, r / 3.6, 10, 48); t.scale(3.75 + (d < 12 ? 0.5 : 0), 3.95 + (d < 12 ? 0.5 : 0), 3); put(d < 12 ? forkM.steel : null, at(sx, t, d, 0, 1.75)); }
        for (let i = 0; i < 9; i++) { const q = new THREE.IcosahedronGeometry(1.1 + R() * 1.5, 1); q.setIndex([...Array(q.attributes.position.count).keys()]); q.scale(1.3, 0.9 + R() * 0.7, 1); put(forkM.rock, at(sx, q, 11 + R() * 2.6, sx * (5.6 + R() * 5), R() * 6 - 0.5)); }
      }
      // 出口: 行き先の字ののれんと、行き先の色の光
      const lampM = new THREE.MeshBasicMaterial({ color: 0xffc27a }), nm = new THREE.MeshStandardMaterial({ map: norenOf('plain'), roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: norenOf('plain'), emissiveIntensity: 0.75, transparent: true }), vm = new THREE.MeshBasicMaterial({ map: veilT, transparent: true, side: THREE.DoubleSide, fog: false });
      const hang = (geo, mat, d, x, y) => { const m = new THREE.Mesh(geo, mat), p = P(sx, d, x, y); m.position.set(p[0], p[1], p[2]); m.rotation.y = -p[3]; g.add(m); return m; };
      if (kind === 'tunnel') { const q = parts.get(null); g.add(new THREE.Mesh(q.pop(), lampM)); parts.delete(null); hang(new THREE.CircleGeometry(1, 40).scale(3.5, 3.7, 1), vm, L - 0.1, 0, 1.75); hang(new THREE.PlaneGeometry(6.2, 1.6), nm, 11.7, 0, 6.9); }
      else { const top = 5.0; for (const x of [-W - 0.15, W + 0.15]) put(kind === 'dan' ? forkM.stone : forkM.red, at(sx, new THREE.CylinderGeometry(0.24, 0.3, top + 0.7, 12), L - 0.3, x, (top + 0.7) / 2)); put(kind === 'dan' ? forkM.edge : forkM.red, at(sx, new THREE.BoxGeometry(W * 2 + 2.2, 0.4, 0.5), L - 0.3, 0, top + 0.75)); put(forkM.gold, at(sx, new THREE.BoxGeometry(W * 2 + 2.4, 0.12, 0.56), L - 0.3, 0, top + 1.0)); put(kind === 'dan' ? forkM.edge : forkM.red, at(sx, new THREE.BoxGeometry(W * 2 + 0.6, 0.26, 0.34), L - 0.3, 0, top + 0.1));
        hang(new THREE.PlaneGeometry(W * 2, top), vm, L - 0.05, 0, top / 2); hang(new THREE.PlaneGeometry(W * 2, 1.7), nm, L - 0.5, 0, top - 0.85); for (const x of [-W + 0.1, W - 0.1]) hang(new THREE.BoxGeometry(0.5, 0.8, 0.5), lampM, L - 0.8, x, 2.4); }
      exits[sx] = { nm, vm, lampM };
    }
    // 道の間と、まわり
    if (kind === 'hashi') { for (let i = 0; i < 34; i++) { const sx = i % 2 ? 1 : -1, q = new THREE.SphereGeometry(1.6 + R() * 2.4, 12, 8); q.scale(1.5, 0.55, 1.1); q.translate(sx * (1 + R() * 24), -4.2 - R() * 4, -R() * 26 + 2); put(forkM.cloud, q); } const z = P(1, dS + 1.2, 0, 0)[2]; put(forkM.red, new THREE.CylinderGeometry(0.3, 0.42, 20, 12).translate(0, -6, z)); put(forkM.lamp, new THREE.SphereGeometry(1.15, 20, 14).scale(1, 1.2, 1).translate(0, 5.3, z)); put(forkM.gold, new THREE.CylinderGeometry(0.62, 0.62, 0.24, 18).translate(0, 6.7, z)); put(forkM.gold, new THREE.CylinderGeometry(0.62, 0.62, 0.24, 18).translate(0, 3.95, z)); }
    else if (kind === 'tunnel') { const q = new THREE.PlaneGeometry(46, 22, 1, 1); q.rotateX(-Math.PI / 2); q.translate(0, -0.04, -11); q.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 5 : 10); }); put(forkM.stone, q); }
    else { for (let i = 0; i < 16; i++) { const sx = i % 2 ? 1 : -1, q = new THREE.SphereGeometry(1.8 + R() * 2.4, 12, 8); q.scale(1.5, 0.6, 1.1); q.translate(sx * (13 + R() * 13), -5 - R() * 3, 3 - R() * 9);   /* 下りの道が通る、おくの方には置かない */ put(forkM.cloud, q); } }
    for (const [m, list] of parts) { const q = new THREE.Mesh(mergeGeometries(list, false), m); q.receiveShadow = true; q.castShadow = m === forkM.red; g.add(q); }
    g.userData = { room: true, chunk: true, lamps: [[-3, 3.6, -4, 0xffb060, 1.1], [3, 3.6, -4, 0xffb060, 1.1], [0, 4, -11, 0xffb060, 1.2]], segs: null, exits };
    return g;
  };
  forkRooms.hashi = make('hashi', 1); forkRooms.tunnel = make('tunnel', 1); forkRooms['dan-1'] = make('dan', -1); forkRooms.dan1 = make('dan', 1);
  // トンネルの中（光る輪と、筒）と、橋のらんかん。えらんだ道の先に置く
  { const n = 9, len = 5, tube = new THREE.CylinderGeometry(1, 1, n * len, 32, 1, true); tube.rotateX(Math.PI / 2); tube.scale(3.22, 3.6, 1); tube.translate(0, 1.75, -n * len / 2); const lip = new THREE.RingGeometry(1, 1.22, 40); lip.rotateY(Math.PI); lip.scale(3.22, 3.6, 1); lip.translate(0, 1.75, 0); const rs = []; for (let i = 0; i < n; i++) { const t = new THREE.TorusGeometry(1, 0.03, 8, 40); t.scale(3.14, 3.5, 3); t.translate(0, 1.75, -i * len - 2); rs.push(t); } tubeGeo = [mergeGeometries([tube, lip], false), mergeGeometries(rs, false)]; forkM.tube = S3({ color: 0x2c3450, roughness: 0.6, metalness: 0.3, side: THREE.BackSide, emissive: 0x141a30, emissiveIntensity: 1 }); }
  { const a = [], b = [], c = [], bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z); for (const x of [-HALF + 0.02, HALF - 0.02]) { a.push(bx(0.22, 0.14, 44, x, 1.12, -22), bx(0.08, 0.1, 44, x, 0.55, -22)); for (let z = 1; z < 44; z += 2.2) { a.push(new THREE.CylinderGeometry(0.11, 0.11, 1.3, 10).translate(x, 0.65, -z)); b.push(new THREE.SphereGeometry(0.17, 10, 8).translate(x, 1.42, -z)); } for (let z = 3; z < 44; z += 8.8) { a.push(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8).translate(x, 2.2, -z)); c.push(new THREE.SphereGeometry(0.3, 12, 9).scale(1, 1.2, 1).translate(x, 3.2, -z)); } } railGeo = [a, b, c].map(l => mergeGeometries(l, false)); }
}
// えらんだ道の先に置く飾り
function forkDeco(c) {
  const s0 = c.s0 + CHUNK + 0.3, g = new THREE.Group(), add = (geo, m) => g.add(new THREE.Mesh(geo, m));
  if (c.form === 'tunnel') { add(tubeGeo[0], forkM.tube); add(tubeGeo[1], new THREE.MeshBasicMaterial({ color: window.FORKS[c.fx[c.dir]].lamp })); } else if (c.form === 'hashi') { add(railGeo[0], forkM.red); add(railGeo[1], forkM.gold); add(railGeo[2], forkM.lamp); } else return;
  g.position.set(0, 0.001, -s0); g.userData.thing = true; scene.add(g); (S.deco = S.deco || []).push({ s0, s1: s0 + 45, o: g });
}
// 角の広間を、今回の角に合わせる（どちらが開いているか、のれんの色）
// 場所ごとの、広間の色（かべ・たたみ・天井）
const ROOM_LOOK = { yashiki: [0xb8a98a, 0xffffff, 0x4a3420], shotengai: [0x9a6a58, 0xd8c8b8, 0x2a2230], sando: [0xdcd4c2, 0xf0e8d0, 0x8a2e1e], yane: [0x9aa0b8, 0xb0c0e0, 0x20263a], eki: [0xc9d2d8, 0xb8c8d0, 0x30383e], umi: [0xd8e4ea, 0xc8dce8, 0x2a4a66], koubou: [0xa87848, 0xf0d0a0, 0x3a2410], yume: [0xc8b8f0, 0xd8c8ff, 0x4a3a8a], hon: [0xc8a880, 0xe8d8b8, 0x4a2c18], studio: [0x5a6a88, 0x8a9ab8, 0x141c2c] };
function dressCorner(c) {
  const u = cornerRoom.userData, F = window.FORKS;
  if (c.form !== 'room') { for (const sx of [-1, 1]) { const e = u.exits[sx], k = c.fx[sx]; e.nm.opacity = e.vm.opacity = 1; e.nm.map = e.nm.emissiveMap = forkRooms.room.userData.noren(k); e.lampM.color.setHex(F[k].lamp); e.vm.color.setHex(F[k].lamp); } return; }
  for (const sx of [-1, 1]) {
    const e = u.exits[sx], open = c.type === 'T' || (c.type === 'R') === (sx > 0), kind = c.type === 'T' ? c.fx[sx] : 'plain';
    e.shut.visible = !open; e.noren.visible = open; e.nm.opacity = 1; e.nm.map = e.nm.emissiveMap = u.noren(kind); e.lampM.color.setHex(!open ? 0x30241a : kind === 'plain' ? 0xffc27a : F[kind].lamp);
  }
  const ink = k => c.type === 'T' ? F[c.fx[k]].ink : '#5a1c12';
  u.boardM.map = u.board(c.type !== 'R' ? 1 : 0, c.type !== 'L' ? 1 : 0, ink(-1), ink(1));
  const pal = ROOM_LOOK[biome.id] || ROOM_LOOK.yashiki; u.wall.color.setHex(pal[0]); u.tatami.color.setHex(pal[1]); u.ceil.color.setHex(pal[2]);
}
const FORMS = ['hashi', 'tunnel', 'dan', 'room']; let formBag = [];
function newCorner(want) {
  let ci = Math.ceil((S.genZ + 18) / CHUNK); for (const i of chunks.keys()) ci = Math.max(ci, i + 1);   // まだ置いていない、いちばん近い区間
  for (const p of S.plats) ci = Math.max(ci, Math.ceil((p.s1 + 24) / CHUNK)); ci = Math.max(ci, Math.ceil(((S.hillEnd || 0) + 20) / CHUNK));
  const s0 = ci * CHUNK;
  if (s0 + CHUNK + 40 + CFG.forkAfter > S.nightEnd || S.boss || S.dawn > 0) return false;
  const r = rnd(), type = want || S.turns === 0 || r < 0.75 ? 'T' : r < 0.875 ? 'L' : 'R';
  // 分かれ道の形は、全部が出るまで、同じ物を出さない
  let form = 'room', up = rnd() < 0.5 ? 1 : -1; if (type === 'T') { if (!formBag.length) formBag = FORMS.map(f => [rnd(), f]).sort((p, q) => p[0] - q[0]).map(p => p[1]); form = want || formBag.shift(); if (!want && form === S.lastForm && formBag.length) { formBag.push(form); form = formBag.shift(); } S.lastForm = form; }
  const pool = Object.keys(window.FORKS).filter(k => window.FORKS[k].from <= S.night), only = form === 'room' || form === 'hashi' ? pool : pool.filter(k => k !== 'high'); let a = pick(only), b = pick(only.filter(k => k !== a));   // 左右に、ちがう行き先
  if (form === 'dan') { const hi = pick(only.filter(k => k === 'gold' || k === 'rich')), lo = pick(only.filter(k => k === 'rest' || k === 'coffee')); if (up > 0) { a = lo; b = hi; } else { a = hi; b = lo; } }   // 上りは、つらいけれど得。下りは、楽に布団からにげられる
  cornerRoom = forkRooms[form === 'dan' ? 'dan' + up : form];
  S.corner = { ci, s0, type, form, up, A: FORM[form].A, dir: type === 'L' ? -1 : type === 'R' ? 1 : 0, fx: { [-1]: a, 1: b }, entered: false };
  if (type === 'T') { const w = form === 'room' ? addWall(1, s0 - 9, 9, 'LR') : addWall(1, s0 - 6, 7, 'LR', 1.95); w.fork = true;   /* 形のちがう分かれ道は、手前のかべを低くして、左右の道を先に見せる（ふつうのジャンプではこえられない高さ） */ if (form !== 'room') w.o.traverse(m => { if (m.material === wallM.body) m.material = form === 'hashi' ? forkM.red : form === 'dan' ? forkM.stone : forkM.steel; else if (m.material === wallM.cap) m.material = form === 'hashi' ? forkM.gold : form === 'dan' ? forkM.edge : forkM.lamp; }); }   // 分かれ道の手前は、まんなかが行き止まり（左か右を、自分で選ぶ）
  dressCorner(S.corner); return true;
}
function clearCorner() { if (S.corner) { S.corner = null; placeChunks(true); } }
// 角に入った: 分かれ道なら、今いる道の側へ曲がる。曲がった先に、その行き先の中身を置く
function enterCorner(c) {
  c.entered = true;
  if (c.type === 'T') {
    c.dir = S.x > 0.1 ? 1 : S.x < -0.1 ? -1 : S.tx > 0.1 ? 1 : S.tx < -0.1 ? -1 : rnd() < 0.5 ? 1 : -1;
    const kind = c.fx[c.dir], F = window.FORKS[kind], a0 = c.s0 + CHUNK + 12, AF = CFG.forkAfter, p = heroPos().clone(); p.y += 1.6;
    if (kind === 'gold') { S.dbl = CFG.forkDouble; S.golds = (S.golds || 0) + 1; }
    else if (kind === 'rest') { pushFuton(CFG.forkPush); S.calm = Math.max(S.calm, 3); S.rests = (S.rests || 0) + 1; }
    else if (kind === 'coffee') { for (let d = 3; d < AF - 5; d += 3.4) for (const x of LANES) addItem('coffee', x, 0.55, a0 + d); }
    else if (kind === 'rich') { for (let k = 0; k < 3; k++) { const l = [1, 0, 2][k]; addItem(bagItem(), LANES[l], 0.6, a0 + 8 + k * 13); for (const d of [3.5, 7]) addItem('coffee', LANES[l], 0.55, a0 + 8 + k * 13 - d); } }
    else if (kind === 'high') { const pl = addPlat(0, a0 + 3, AF - 9); for (let zz = pl.s0 + CFG.platRamp + 2; zz < pl.s1 - 1; zz += 3.2) addItem('coffee', 0, pl.h + 0.55, zz); addItem(bagItem(), 0, pl.h + 0.6, pl.s0 + (pl.s1 - pl.s0) * 0.55); addItem(bagItem(), 0, pl.h + 0.6, pl.s1 - 2.5); }
    if (kind === 'gold' || kind === 'rest') for (let d = 5; d < AF - 5; d += 6) addItem('coffee', LANES[1 + c.dir * (Math.floor(d / 12) % 2 ? 0 : 1) * (kind === 'gold' ? 1 : -1)] || 0, 0.55, a0 + d);
    S.forkN = (S.forkN || 0) + 1; forkDeco(c);
    if (c.form === 'dan') { S.hills.push({ s0: c.s0 + DAN0, s1: c.s0 + CHUNK * 3, a: FORM.dan.sl * c.dir * c.up }); S.hillEnd = Math.max(S.hillEnd || 0, c.s0 + CHUNK * 3); }
    window.UI && window.UI.pop(p, '', kind === 'rest' ? 'near' : 'deep', F.name);
    ring(V.set(S.x, 0, -S.z), F.lamp, 0.4, 3.4, 0.45);
  }
  S.turns++; if (c.dir > 0) S.turnsR = (S.turnsR || 0) + 1; else S.turnsL = (S.turnsL || 0) + 1;
  window.SND && window.SND.play('whoosh'); buzz(14);
}
// 道のまんなかの線の上の点（角の入口を原点に、r = 右、f = 前）と、向き
const HP = { r: 0, f: 0, th: 0 }, OP = { r: 0, f: 0, th: 0 }, YAX = new THREE.Vector3(0, 1, 0), bendQ = new THREE.Quaternion(), bendQ2 = new THREE.Quaternion(), bendLook = new THREE.Vector3(), camLook = new THREE.Vector3(), bendList = [];
function cornerPose(c, s, o) {
  const d = s - c.s0;
  if (d <= 0 || !c.dir) { o.r = 0; o.f = d; o.th = 0; }
  else { const A = c.A, R = CHUNK / A, ph = Math.min(d / R, A), m = Math.max(0, d - CHUNK); o.r = c.dir * (R * (1 - Math.cos(ph)) + m * Math.sin(A)); o.f = R * Math.sin(ph) + m * Math.cos(A); o.th = c.dir * (d >= CHUNK ? A : ph); }
  return o;
}
function bendOne(c, o, pos, quat) {
  const s = -pos.z; cornerPose(c, s, OP); if (OP.th === HP.th && (OP.th === 0 || s >= c.s0 + CHUNK)) return false;
  const pr = OP.r + pos.x * Math.cos(OP.th) - HP.r, pf = OP.f - pos.x * Math.sin(OP.th) - HP.f, ch = Math.cos(HP.th), sh = Math.sin(HP.th);
  pos.x = pr * ch - pf * sh; pos.z = -(S.z + pr * sh + pf * ch);
  quat.premultiply(bendQ.setFromAxisAngle(YAX, HP.th - OP.th)); return true;
}
const XAX = new THREE.Vector3(1, 0, 0), bendQ3 = new THREE.Quaternion();
// 坂: 道の高さ（計算の上では平らなまま。描く時だけ、主人公から見た高さにずらす）
const hillH = s => { let h = 0; for (const g of S.hills) h += g.a * clamp(s - g.s0, 0, g.s1 - g.s0); return h; };
const slopeAt = s => { for (const g of S.hills) if (s >= g.s0 && s < g.s1) return g.a; return 0; };
function bend() {
  const c = S.corner, hl = S.hills.length; bendList.length = 0; if (!c && !hl && !crs) return;
  if (c) cornerPose(c, S.z, HP);
  const cl0 = crs ? crsLat(S.z) : 0, ch0 = crs ? crsH(S.z) : 0;
  const h0 = hl ? hillH(S.z) : 0, hideAhead = c && !c.entered, hideBehind = c && -camera.position.z >= c.s0 + 1.5, s1 = c ? c.s0 + CHUNK - 0.01 : 0;
  for (const o of scene.children) {
    const u = o.userData; if (u.noBend || u.crs) continue;
    const p = o.position; if (p.x === 0 && p.y === 0 && p.z === 0) continue;
    const s = -p.z, q = o.quaternion, x = p.x, y = p.y, z = p.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    if (c && (u.chunk || u.thing) && o.visible && ((hideAhead && s >= s1) || (hideBehind && s < c.s0 - 0.01))) { bendList.push(o, x, y, z, qx, qy, qz, qw, 1); o.visible = false; continue; }
    let ch = false, fl = 0;
    if (hl) {
      const dy = hillH(s) - h0; if (dy) { p.y += dy; ch = true; }
      if (u.chunk && !u.room) { const a = slopeAt(s + 1); if (a) { q.multiply(bendQ3.setFromAxisAngle(XAX, Math.atan(a))); o.scale.z = Math.sqrt(1 + a * a); ch = true; fl = 2; } }
    }
    if (crs) { const dx = crsLat(s) - cl0, dy = crsH(s) - ch0; if (dx || dy) { p.x += dx; p.y += dy; ch = true; } if (s > crs.s0 && s < crs.s1 && !o.isLight) { q.premultiply(bendQ3.setFromEuler(crsE.set(Math.atan((crsH(s + 0.5) - crsH(s - 0.5))), -Math.atan(crsLat(s + 0.5) - crsLat(s - 0.5)), 0))); ch = true; } }
    if (c && bendOne(c, o, p, q)) ch = true;
    if (ch) bendList.push(o, x, y, z, qx, qy, qz, qw, fl);
  }
  // カメラは、位置と「見ている点」をそれぞれ移してから、向け直す（角を曲がる間も、主人公がまんなかに来る）
  { const p = camera.position, q = camera.quaternion, x = p.x, y = p.y, z = p.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w; let ch = false; bendLook.copy(camLook);
    if (hl) { const d1 = hillH(-p.z) - h0, d2 = hillH(-bendLook.z) - h0; if (d1 || d2) { p.y += d1 > 0 ? d1 * 0.55 : d1; bendLook.y += d2; ch = true; }   /* 下り坂では、カメラを上げすぎない（上の飾りが目の前に来るので） */ }
    if (crs) { const d1 = crsH(-p.z) - ch0, d2 = crsH(-bendLook.z) - ch0; p.x += crsLat(-p.z) - cl0; p.y += d1 > 0 ? d1 * 0.7 : d1; bendLook.x += crsLat(-bendLook.z) - cl0; bendLook.y += d2; ch = true; }
    if (c) {
      if (c.form === 'room' && HP.th !== 0 && S.z < c.s0 + CHUNK + 8) { const k = S.z < c.s0 + CHUNK ? 1 : 1 - (S.z - c.s0 - CHUNK) / 8, zt = -(S.z + 2.5); if (bendLook.z < zt) bendLook.z = lerp(bendLook.z, zt, k); bendLook.x = lerp(bendLook.x, S.x, k * 0.7); }
      const a = bendOne(c, camera, p, q), b = bendOne(c, null, bendLook, bendQ2); if (a || b) ch = true;
    }
    if (ch) { bendList.push(camera, x, y, z, qx, qy, qz, qw, 0); camera.lookAt(bendLook); if (S.camRoll) camera.rotateZ(S.camRoll); } }
}
function unbend() {
  for (let i = 0; i < bendList.length; i += 9) { const o = bendList[i], fl = bendList[i + 8]; o.position.set(bendList[i + 1], bendList[i + 2], bendList[i + 3]); o.quaternion.set(bendList[i + 4], bendList[i + 5], bendList[i + 6], bendList[i + 7]); if (fl === 1) o.visible = true; else if (fl === 2) o.scale.z = 1; }
  bendList.length = 0;
}
function draw() { bend(); if (crs) { CU.uL0.value = crsLat(S.z); CU.uH0.value = crsH(S.z); } composer.render(); if (S.snapQ) { const q = S.snapQ; S.snapQ = null; const e = renderer.domElement, r = e.getBoundingClientRect(), k = e.width / r.width; window.UI && window.UI.photo(e, (q.x - q.r - r.left) * k, (q.y - q.r - r.top) * k, q.r * 2 * k, q.ok); } wipe(); unbend(); jiriDraw(); }
// ---- 画面の乱れ（裏ボスが割りこむ時）。描いたばかりの画面を横に切ってずらし、砂あらしを重ねる ----
const jr = { k: 0, on: false, at: 0, cut: [], n: 0 };
const jiri = k => { jr.k = Math.max(jr.k, k); };
function jiriDraw() {
  const k = jr.k, c = document.getElementById('jiri'); if (k <= 0.02) { if (jr.on) { jr.on = false; c.style.display = 'none'; window.UI && window.UI.jiri(0); } return; }
  const src = renderer.domElement, now = performance.now(), W = c.width = Math.max(2, Math.round(c.clientWidth / 2) || 200), H = c.height = Math.max(2, Math.round(c.clientHeight / 2) || 300), g = c.getContext('2d'); if (!jr.on) { jr.on = true; c.style.display = 'block'; }
  if (!jr.tile) jr.tile = [0, 1, 2, 3].map(() => { const t = document.createElement('canvas'); t.width = t.height = 180; const q = t.getContext('2d'), im = q.createImageData(180, 180); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() ** 1.6 * 200; im.data[i] = v * 0.8; im.data[i + 1] = v * 0.88; im.data[i + 2] = v; im.data[i + 3] = 255; } q.putImageData(im, 0, 0); return t; });
  if (now - jr.at > (REDUCE ? 300 : 55)) { jr.at = now; jr.n++; jr.ox = Math.random() * 180; jr.oy = Math.random() * 180; jr.cut = REDUCE ? [] : Array.from({ length: Math.round(3 + k * 13) }, () => [Math.random(), 0.01 + Math.random() ** 2 * 0.11, (Math.random() - 0.5) * 2]); window.UI && window.UI.jiri(REDUCE ? 0 : k); }
  g.imageSmoothingEnabled = false;
  for (const [y, h, d] of jr.cut) { const sy = y * src.height, sh = Math.max(1, h * src.height), dx = d * k * W * 0.2; g.drawImage(src, 0, sy, src.width, sh, dx, y * H, W, h * H); g.globalCompositeOperation = 'lighter'; g.fillStyle = d > 0 ? 'rgba(70,0,40,0.5)' : 'rgba(0,40,90,0.5)'; g.fillRect(0, y * H, W, h * H); g.globalCompositeOperation = 'source-over'; }
  g.globalAlpha = k > 0.75 ? lerp(0.42, 1, (k - 0.75) * 4) : 0.56 * k; const t = jr.tile[jr.n % 4]; for (let x = -jr.ox; x < W; x += 180) for (let y = -jr.oy; y < H; y += 180) g.drawImage(t, x, y); g.globalAlpha = 1;
  if (!REDUCE) { const y = (now * 0.0007 % 1.3 - 0.3) * H, gr = g.createLinearGradient(0, y, 0, y + H * 0.3); gr.addColorStop(0, 'rgba(4,6,24,0)'); gr.addColorStop(0.5, 'rgba(4,6,24,' + 0.6 * k + ')'); gr.addColorStop(1, 'rgba(4,6,24,0)'); g.fillStyle = gr; g.fillRect(0, y, W, H * 0.3); }
}

// ================================================================ 布団のかわりに追ってくる相手（まんぷく丼・マッサージチェア・ゆげの大入道）
// body = 全身（最初の画面・始まり・つかまる場面で見える）。rig = 走っている間、近づくほど画面のふちへ出てくる部分（カメラに付けてある）
const MON = {};
let monRig = null, grabStrip = null, grabClamp = null;
function buildMonsters() {
  const std = o => new THREE.MeshStandardMaterial(o), bas = o => new THREE.MeshBasicMaterial(o);
  const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
  const sph = (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b), box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
  const lathe = (pts, n = 44) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
  const nofog = m => { m.fog = false; return m; };
  scene.add(camera); camera.userData.noBend = true; monRig = new THREE.Group(); monRig.position.z = -2; camera.add(monRig);
  const U1 = sph(1, 12, 8);
  // 血走った目（+z が見ている向き）
  const eyeTexC = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#e9e2cc'; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(170,20,10,0.7)'; for (let i = 0; i < 26; i++) { x.lineWidth = 0.6 + Math.random() * 1.4; x.beginPath(); let px = Math.random() * 128, py = Math.random() * 128; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 30; py += (Math.random() - 0.5) * 30; x.lineTo(px, py); } x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const eyeW = std({ map: eyeTexC, roughness: 0.18 }), eyeI = bas({ color: 0xff2a14 }), eyeP = bas({ color: 0x050002 });
  const eye = (p, r, x, y, z) => { const g = new THREE.Group(); add(g, sph(r), eyeW); add(g, sph(r * 0.5, 12, 8), eyeI, 0, 0, r * 0.66); add(g, sph(r * 0.24, 10, 6), eyeP, 0, 0, r * 0.93); g.position.set(x, y, z); p.add(g); g.userData.ph = Math.random() * 9; return g; };
  const HV = new THREE.Vector3(), lookEyes = (eyes, t) => { for (const e of eyes) { e.getWorldPosition(HV); HV.set(S.x + Math.sin(t * 7 + e.userData.ph) * 0.25, 1.4 + S.y, -S.z); if (S.mode === 'fall') HV.copy(camera.position);   /* つかまえた後は、画面のこちらをにらむ */
    e.lookAt(HV); const b = Math.sin(t * 0.9 + e.userData.ph * 3) > 0.985 ? 0.08 : 1; e.scale.y = b; } };

  // ---------------------------------------------------------------- まんぷく丼
  {
    const body = new THREE.Group(), tilt = new THREE.Group(); body.add(tilt); tilt.position.set(0, 3.0, 1.5);
    const lac = std({ color: 0x0a0809, roughness: 0.14, metalness: 0.4, side: THREE.DoubleSide }), inner = std({ color: 0x3a0606, roughness: 0.55, emissive: 0x7a0c06, emissiveIntensity: 0.9, side: THREE.DoubleSide }), gold = std({ color: 0xb88a28, roughness: 0.3, metalness: 0.85 });
    const rice = std({ color: 0xe2dccb, roughness: 0.95 }), rot = std({ color: 0x8f8f6a, roughness: 1 }), bone = std({ color: 0xfff3d6, roughness: 0.35, emissive: 0x3a3020, emissiveIntensity: 0.5 }), meat = std({ color: 0x6a2012, roughness: 0.3, emissive: 0x2a0604, emissiveIntensity: 0.6, side: THREE.DoubleSide });
    const prof = [[0.01, -2.8], [1.1, -2.8], [1.25, -2.64], [2.3, -1.85], [3.0, -0.8], [3.2, 0]];
    add(tilt, lathe(prof), lac); const inn = add(tilt, lathe(prof), inner); inn.scale.setScalar(0.965);
    const band = add(tilt, new THREE.TorusGeometry(3.2, 0.075, 8, 48), gold); band.rotation.x = Math.PI / 2;
    for (const yy of [-1.2, -1.45]) { const b2 = add(tilt, new THREE.TorusGeometry(yy === -1.2 ? 2.78 : 2.6, 0.04, 6, 48), gold, 0, yy, 0); b2.rotation.x = Math.PI / 2; }
    const mound = add(tilt, sph(2.95, 30, 16), rice, 0, -0.55, 0); mound.scale.set(1, 0.45, 1);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.5 + (i % 5) * 0.48, m = add(tilt, U1, i % 4 === 3 ? rot : rice, Math.cos(a) * r, 0.52 - r * r * 0.085, Math.sin(a) * r); m.scale.set(0.42 + (i % 3) * 0.14, 0.3, 0.4 + (i % 2) * 0.16); }
    const eyes = [[0, -1.15, 0.5], [-1.15, -0.9, 0.36], [1.2, -0.75, 0.38], [-0.55, -0.2, 0.3], [0.7, 0.1, 0.27], [-1.75, 0.2, 0.24], [1.85, -1.5, 0.22]].map(([x, z, r]) => eye(tilt, r, x, 0.62 - (x * x + z * z) * 0.07, z));
    for (let i = 0; i < 23; i++) { const a = (i / 22 - 0.5) * 3.9, t = add(tilt, U1, bone, Math.sin(a) * 3.0, 0.32, -Math.cos(a) * 3.0); t.scale.set(0.12, 0.42 + (i % 3) * 0.16, 0.12); }   // 下の歯（米つぶの形の牙）
    const lidP = new THREE.Group(); lidP.position.set(0, 0.06, 3.2); tilt.add(lidP);
    const lid = add(lidP, lathe([[3.3, 0], [3.26, 0.18], [2.5, 0.98], [1.1, 1.42], [0.5, 1.47], [0.52, 1.8], [0.01, 1.84]]), lac, 0, 0, -3.2), lin = add(lidP, lathe([[3.2, 0.02], [2.45, 0.9], [1.05, 1.32], [0.01, 1.36]]), inner, 0, 0, -3.2);
    for (let i = 0; i < 23; i++) { const a = (i / 22 - 0.5) * 3.9, t = add(lidP, U1, bone, Math.sin(a) * 3.02, -0.3, -3.2 - Math.cos(a) * 3.02); t.scale.set(0.12, 0.44 + ((i + 1) % 3) * 0.16, 0.12); }   // 上の歯
    const tongue = new THREE.Group(); tongue.position.set(0, 0.42, -2.3); tilt.add(tongue);
    const tg = new THREE.PlaneGeometry(1.9, 4.6, 4, 12), tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) { const v = (tp.getY(i) + 2.3) / 4.6; tp.setZ(i, -Math.pow(1 - v, 2) * 1.6 + Math.sin(tp.getX(i) * 3) * 0.08); tp.setX(i, tp.getX(i) * (0.55 + 0.45 * v)); } tg.computeVertexNormals();
    const tm = add(tongue, tg, meat, 0, 0, -1.9); tm.rotation.x = -Math.PI / 2;
    const droolM = std({ color: 0xd8d2c0, roughness: 0.2, transparent: true, opacity: 0.6 }), drools = [-1.7, -0.5, 0.8, 1.9].map((x, i) => { const d = add(lidP, U1, droolM, x, -0.7, -3.2 - Math.sqrt(9.1 - x * x)); d.userData = { ph: i * 1.3 }; return d; });
    const sticks = [-1, 1].map(sx => { const p = new THREE.Group(); p.position.set(sx * 3.25, 3.9, 2.4); body.add(p); const m = add(p, cyl(0.04, 0.12, 8.2, 8), std({ color: 0x5a0e0e, roughness: 0.25, metalness: 0.2 }), 0, 0, -3.6); m.rotation.x = -Math.PI / 2; add(p, cyl(0.045, 0.02, 0.6, 8), bone, 0, 0, -7.9).rotation.x = -Math.PI / 2; return p; });
    body.traverse(o => { if (o.isMesh) o.castShadow = true; }); body.visible = false; scene.add(body);
    // 画面のふち: 下からどんぶりのふち、上からふた。米つぶの牙がならぶ
    const rig = new THREE.Group(); monRig.add(rig); rig.visible = false;
    const rl = nofog(std({ color: 0x0c0a0b, roughness: 0.15, metalness: 0.4, emissive: 0x0a0406 })), rb = nofog(std({ color: 0xfff3d6, roughness: 0.3, emissive: 0x5a4a30, emissiveIntensity: 0.9 })), rg = nofog(std({ color: 0xc89a30, roughness: 0.3, metalness: 0.8, emissive: 0x3a2a08 })), rr = nofog(bas({ color: 0x2a0404 }));
    const jaws = [-1, 1].map(sy => { const j = new THREE.Group(); rig.add(j); const s1 = add(j, sph(1, 28, 14), rl); s1.scale.set(1.3, 0.85, 0.5); const s2 = add(j, sph(1, 28, 14), rr, 0, 0, 0.18); s2.scale.set(1.2, 0.74, 0.4); const bd = add(j, new THREE.TorusGeometry(1, 0.028, 6, 40, Math.PI), rg, 0, 0, -0.42); bd.scale.set(1.24, 0.8, 1); bd.rotation.z = sy < 0 ? 0 : Math.PI;
      const teeth = []; for (let i = 0; i < 11; i++) { const u = (i / 10 - 0.5) * 1.9, t = add(j, U1, rb, u * 1.15, -sy * Math.sqrt(Math.max(0, 1 - u * u * 0.9)) * 0.74, -0.34); t.scale.set(0.05, 0.16 + (i % 3) * 0.06, 0.05); teeth.push(t); } j.userData = { sy, teeth }; return j; });
    MON.don = { body, rig, arms: false,
      anim(st) { const t = st.t; lidP.rotation.x = 0.14 + st.open * 0.95; tilt.rotation.set(-1.12 - st.lunge * 0.25 + Math.sin(t * 4.4) * 0.03, 0, Math.sin(t * 2.2) * 0.07); body.position.y += Math.abs(Math.sin(t * 4.4)) * 0.22; lookEyes(eyes, t); tongue.rotation.set(Math.sin(t * 3.1) * 0.08, Math.sin(t * 2.3) * 0.22, 0); sticks.forEach((p, i) => p.rotation.set(-0.42 + Math.max(0, Math.sin(t * 3.4 + i * 2.1)) * 0.34 * (0.4 + st.dng), (i ? -1 : 1) * (0.2 + 0.1 * Math.sin(t * 1.7 + i)), 0)); mound.scale.y = 0.45 + Math.sin(t * 2.6) * 0.02; for (const d of drools) { const l = 0.25 + st.open * (0.7 + 0.3 * Math.sin(t * 1.7 + d.userData.ph)); d.scale.set(0.03, l, 0.03); d.position.y = -0.35 - l; } },
      rigAnim(st, k, hw, hh) { for (const j of jaws) { const sy = j.userData.sy, bite = Math.max(0, Math.sin(st.t * (2 + st.dng * 5))) * 0.1 * k; j.position.set(Math.sin(st.t * 1.3) * 0.03, sy * (hh + 0.86 - k * 0.56 - bite), 0); j.scale.set(hw / 1.0, 1, 1); for (const tt of j.userData.teeth) tt.scale.x = 0.05 / hw; } } };
  }

  // ---------------------------------------------------------------- マッサージチェア
  {
    const body = new THREE.Group(), leather = std({ color: 0x2c2c36, roughness: 0.32, metalness: 0.1, emissive: 0x0a0a10 }), seam = bas({ color: 0xd01414 }), steel = std({ color: 0x9aa0aa, roughness: 0.28, metalness: 0.95 }), gut = std({ color: 0x2a0404, roughness: 0.6, emissive: 0x7a0a05, emissiveIntensity: 0.55 }), rub = std({ color: 0x1a1a1e, roughness: 0.6 });
    const core = new THREE.Group(); body.add(core); body.scale.setScalar(0.45);
    add(core, box(4.0, 0.5, 3.8), rub, 0, 0.25, 2.3); add(core, box(3.4, 0.9, 3.0), leather, 0, 1.15, 2.3); for (const sx of [-1, 1]) { add(core, box(0.8, 1.5, 3.5), leather, sx * 2.1, 1.7, 2.3); add(core, box(0.82, 0.05, 3.3), seam, sx * 2.1, 2.47, 2.3); add(core, cyl(0.4, 0.4, 0.82, 16), leather, sx * 2.1, 2.2, 0.55).rotation.z = Math.PI / 2; }
    add(core, box(3.5, 5.6, 0.3), gut, 0, 4.2, 4.25);   // 背もたれの中（赤く光る）
    const rollers = []; for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const r = add(core, sph(0.34, 14, 10), steel, sx * 0.62, 1.9 + i * 0.82, 3.85); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, sp = add(r, new THREE.ConeGeometry(0.07, 0.24, 6), steel, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0); sp.rotation.z = a - Math.PI / 2; } r.userData = { sx, y: 1.9 + i * 0.82, ph: i * 0.9 }; rollers.push(r); }
    for (let i = 0; i < 2; i++) add(core, cyl(0.06, 0.06, 5.4, 8), steel, (i ? 1 : -1) * 0.62, 4.2, 4.05);
    const halves = [-1, 1].map(sx => { const p = new THREE.Group(); p.position.set(sx * 1.78, 1.5, 3.75); core.add(p); add(p, box(1.78, 5.5, 0.75), leather, -sx * 0.89, 2.75, 0); add(p, box(0.06, 5.3, 0.78), seam, -sx * 0.4, 2.75, 0); for (let i = 0; i < 6; i++) add(p, box(1.5, 0.06, 0.78), rub, -sx * 0.89, 0.6 + i * 0.9, 0);
      for (let i = 0; i < 9; i++) { const c = add(p, new THREE.ConeGeometry(0.11, 0.55 + (i % 2) * 0.2, 7), steel, -sx * 1.86, 0.45 + i * 0.6, -0.1); c.rotation.z = sx * Math.PI / 2; } return p; });   // 背もたれが左右に割れて、内がわに鉄の牙
    const foot = new THREE.Group(); foot.position.set(0, 1.0, 0.85); core.add(foot); add(foot, box(3.0, 0.7, 2.2), leather, 0, -0.1, -1.1); for (const sx of [-1, 1]) add(foot, box(0.5, 1.0, 2.2), leather, sx * 1.25, 0.2, -1.1);
    for (let i = 0; i < 8; i++) { const c = add(foot, new THREE.ConeGeometry(0.1, 0.5, 7), steel, (i / 7 - 0.5) * 2.7, 0.45, -2.1); }
    const head = new THREE.Group(); head.position.set(0, 5.5, 2.5); core.add(head); add(head, box(2.9, 1.5, 0.3), rub); head.scale.setScalar(1.15); add(core, cyl(0.14, 0.2, 1.4, 10), steel, 0, 5.5, 3.2).rotation.x = Math.PI / 2;
    const pc = document.createElement('canvas'); pc.width = 256; pc.height = 128; const px = pc.getContext('2d'), panelT = new THREE.CanvasTexture(pc); panelT.colorSpace = THREE.SRGBColorSpace;
    const drawPanel = (b) => { px.fillStyle = '#080002'; px.fillRect(0, 0, 256, 128); px.fillStyle = '#ff1a10'; for (const sx of [-1, 1]) { px.beginPath(); const cx = 128 + sx * 62; px.moveTo(cx - sx * 44, 34 + b * 20); px.lineTo(cx + sx * 40, 62); px.lineTo(cx + sx * 40, 84 - b * 14); px.lineTo(cx - sx * 44, 84 - b * 14); px.closePath(); px.fill(); } px.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < 128; y += 4) px.fillRect(0, y, 256, 2); panelT.needsUpdate = true; };
    drawPanel(0); add(head, new THREE.PlaneGeometry(2.7, 1.35), bas({ map: panelT, color: 0xc8c8c8 }), 0, 0, -0.16).rotation.y = Math.PI;
    body.traverse(o => { if (o.isMesh) o.castShadow = true; }); body.visible = false; scene.add(body);
    // 画面のふち: 左右から、背もたれの半分がせまってくる（ローラーが回り、鉄の牙がならぶ）
    const rig = new THREE.Group(); monRig.add(rig); rig.visible = false;
    const rle = nofog(std({ color: 0x0e0e12, roughness: 0.3, emissive: 0x050506 })), rst = nofog(std({ color: 0xa8aeb8, roughness: 0.3, metalness: 0.9, emissive: 0x30343a })), rse = nofog(bas({ color: 0xd01414 }));
    const sides = [-1, 1].map(sx => { const g = new THREE.Group(); rig.add(g); add(g, box(1.0, 4.2, 0.6), rle); add(g, box(0.035, 4.0, 0.62), rse, -sx * 0.3, 0, 0); const rs = []; for (let i = 0; i < 5; i++) { const r = add(g, sph(0.15, 12, 8), rst, -sx * 0.56, (i - 2) * 0.62, -0.1); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, sp = add(r, new THREE.ConeGeometry(0.03, 0.11, 5), rst, Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0); sp.rotation.z = a - Math.PI / 2; } rs.push(r); }
      for (let i = 0; i < 9; i++) { const c = add(g, new THREE.ConeGeometry(0.045, 0.22 + (i % 2) * 0.08, 6), rst, -sx * 0.58, (i - 4) * 0.33 + 0.16, 0.16); c.rotation.z = sx * Math.PI / 2; } g.userData = { sx, rs }; return g; });
    // 背中からのびる、4本の機械の腕（先は、とげの付いたもみ玉）
    const limbs = [[-1, 5.6], [1, 5.6], [-1, 3.6], [1, 3.6]].map(([sx, y], i) => { const sh = new THREE.Group(); sh.position.set(sx * 1.9, y, 4.3); core.add(sh); add(sh, sph(0.3, 12, 8), steel);
      const up = add(sh, cyl(0.13, 0.16, 3.0, 8), rub, sx * 1.5, 0, 0); up.rotation.z = Math.PI / 2; for (let k = 0; k < 3; k++) add(sh, new THREE.TorusGeometry(0.19, 0.04, 6, 12), steel, sx * (0.7 + k * 0.8), 0, 0).rotation.y = Math.PI / 2;
      const el = new THREE.Group(); el.position.set(sx * 3.0, 0, 0); sh.add(el); add(el, sph(0.24, 12, 8), steel); const lo = add(el, cyl(0.1, 0.13, 3.2, 8), rub, 0, 0, -1.6); lo.rotation.x = Math.PI / 2;
      const hand = new THREE.Group(); hand.position.set(0, 0, -3.3); el.add(hand); add(hand, sph(0.42, 14, 10), steel); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, sp = add(hand, new THREE.ConeGeometry(0.09, 0.36, 6), steel, Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0); sp.rotation.z = a - Math.PI / 2; } add(hand, new THREE.ConeGeometry(0.1, 0.5, 6), steel, 0, 0, -0.55).rotation.x = -Math.PI / 2;
      return { sh, el, hand, sx, i }; });
    // 首すじから下がる、コード（先にリモコン）
    for (const sx of [-1, 1]) { const cb = add(core, cyl(0.035, 0.035, 2.6, 6), rub, sx * 2.55, 1.6, 3.4); cb.rotation.z = sx * 0.12; add(core, box(0.3, 0.7, 0.12), rub, sx * 2.7, 0.35, 3.4); add(core, box(0.2, 0.18, 0.13), seam, sx * 2.7, 0.5, 3.38); }
    body.traverse(o => { if (o.isMesh) o.castShadow = true; });
    let pb = 0;
    MON.chair = { body, rig, arms: true,
      anim(st) { const t = st.t; core.position.x = Math.sin(t * 46) * 0.018; core.rotation.x = -0.2 - st.lunge * 0.22 + Math.sin(t * 2.4) * 0.015; halves.forEach((p, i) => p.rotation.y = (i ? -1 : 1) * (0.42 + st.open * 0.5 + Math.sin(t * 9 + i) * 0.02)); foot.rotation.x = -0.15 - st.open * 0.85 + Math.max(0, Math.sin(t * 5)) * 0.12 * st.dng;
        for (const r of rollers) { const u = r.userData; r.position.y = u.y + Math.sin(t * 3 + u.ph) * 0.28; r.position.x = u.sx * (0.62 + Math.sin(t * 6 + u.ph) * 0.22); r.rotation.z += st.dt * 9 * u.sx; }
        for (const L of limbs) { const ph = t * (1.4 + st.dng) + L.i * 1.7, reach = 0.35 + st.open * 0.5 + st.lunge * 0.5; L.sh.rotation.set(0, L.sx * (0.5 - reach * 0.9 + Math.sin(ph) * 0.16), L.sx * (L.i < 2 ? 0.55 : -0.25) + Math.sin(ph * 0.8) * 0.12); L.el.rotation.set((L.i < 2 ? 0.5 : -0.15) + Math.sin(ph * 1.3) * 0.2, -L.sx * (0.5 + reach * 0.5 + Math.sin(ph) * 0.2), 0); L.hand.rotation.z += st.dt * 12 * L.sx; }
        head.rotation.set(0.25 + Math.sin(t * 1.3) * 0.06, Math.atan2(S.x, 9) + Math.sin(t * 0.7) * 0.12, Math.sin(t * 21) * 0.01); const b = Math.sin(t * 0.8) > 0.97 ? 1 : 0; if (b !== pb) { pb = b; drawPanel(b); } },
      rigAnim(st, k, hw, hh) { for (const g of sides) { const u = g.userData, sq = Math.max(0, Math.sin(st.t * (1.6 + st.dng * 4))) * 0.12 * k; g.position.set(u.sx * (hw + 0.62 - k * 0.42 - sq), Math.sin(st.t * 44) * 0.006, 0); g.rotation.y = -u.sx * (0.5 - k * 0.2); u.rs.forEach((r, i) => { r.rotation.z += st.dt * 10 * u.sx; r.position.y = (i - 2) * 0.62 + Math.sin(st.t * 3 + i) * 0.16; }); } } };
    // 腕が道をつかみに来る時の、道の光と、はさむ手
    grabStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); grabStrip.visible = false; scene.add(grabStrip);
    grabClamp = new THREE.Group(); add(grabClamp, box(1.5, 1.1, 1.0), leather, 0, 1.0, 0); add(grabClamp, box(1.52, 0.06, 1.02), seam, 0, 1.3, 0); for (const sx of [-1, 1]) { add(grabClamp, box(0.28, 1.5, 2.6), steel, sx * 0.82, 0.95, -1.5); for (let i = 0; i < 4; i++) add(grabClamp, new THREE.ConeGeometry(0.09, 0.4, 6), steel, sx * 0.62, 0.4 + i * 0.36, -2.4).rotation.z = sx * Math.PI / 2; } add(grabClamp, cyl(0.16, 0.16, 14, 10), steel, 0, 1.0, 7.5).rotation.x = Math.PI / 2;
    grabClamp.visible = false; scene.add(grabClamp);
  }

  // ---------------------------------------------------------------- ゆげの大入道
  {
    const body = new THREE.Group(), brass = std({ color: 0xb07e26, roughness: 0.34, metalness: 0.85 }), dark = std({ color: 0x3a2a10, roughness: 0.6, metalness: 0.5 });
    const yt = add(body, sph(1, 24, 14), brass, 0, 0.6, 3.0); yt.scale.set(1.9, 0.6, 1.25); for (let i = -2; i <= 2; i++) { const gv = add(body, sph(1, 16, 8), dark, i * 0.62, 0.62, 3.0); gv.scale.set(0.05, 0.6 * Math.sqrt(1 - i * i * 0.09), 1.2 * Math.sqrt(1 - i * i * 0.09)); }
    add(body, cyl(0.2, 0.24, 0.3, 12), dark, 1.5, 1.05, 3.0); add(body, sph(0.5, 12, 8), bas({ color: 0xffb060 }), 1.5, 1.2, 3.0).scale.set(0.3, 0.12, 0.3);
    const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    const mist = new THREE.SpriteMaterial({ map: soft, color: 0xcfd8e0, transparent: true, opacity: 0.5, depthWrite: false }), puffs = [];
    const headMist = new THREE.SpriteMaterial({ map: soft, color: 0xeef3f6, transparent: true, opacity: 0.9, depthWrite: false });
    const puff = (x, y, z, r, par = body) => { const m = new THREE.Sprite(par === body ? mist : headMist); m.position.set(x, y, z); par.add(m); m.scale.setScalar(r * 2.5); m.userData = { x, y, z, r, ph: puffs.length * 1.7 }; puffs.push(m); return m; };
    body.scale.setScalar(0.62); for (let i = 0; i < 7; i++) { puff(Math.sin(i * 1.3) * 0.5, 1.3 + i * 0.52, 2.9 - i * 0.26, 0.95 + i * 0.1); puff(Math.cos(i * 2.1) * 0.9, 1.5 + i * 0.5, 3.0 - i * 0.25, 0.8 + i * 0.08); }
    for (const sx of [-1, 1]) { puff(sx * 2.1, 6.2, 0.3, 1.25); puff(sx * 3.0, 5.2, -0.3, 0.95); puff(sx * 1.2, 4.3, 1.2, 1.2); }
    const head = new THREE.Group(); head.position.set(0, 4.0, -1.6); body.add(head); for (const [x, y, z, r] of [[0, 0, 0, 1.9], [0, 0.1, 0.1, 1.8], [-1.2, 0.9, 0.3, 1.0], [1.3, 0.5, 0.2, 1.1], [0.3, 1.5, 0.2, 1.1], [-0.2, -1.6, 0.1, 1.5], [0, -2.5, 0.2, 1.2], [-0.8, -0.8, 0, 1.2], [0.8, -0.9, 0, 1.2], [-1.7, -0.3, 0.4, 0.7], [1.8, 1.3, 0.4, 0.6]]) puff(x, y, z, r, head);
    const hole = bas({ color: 0x000000, transparent: true }), ember = bas({ color: 0xff2a10, transparent: true });
    const sockets = [-1, 1].map(sx => { const g = new THREE.Group(); g.position.set(sx * 0.7, sx < 0 ? 0.62 : 0.5, -1.62); head.add(g); const h = add(g, U1, hole); h.scale.set(sx < 0 ? 0.36 : 0.3, sx < 0 ? 0.78 : 0.62, 0.3); h.rotation.z = -sx * 0.42; h.renderOrder = 6; const e = add(g, sph(0.07, 8, 6), ember, 0, -0.1, -0.2); e.renderOrder = 7; for (let i = 0; i < 4; i++) { const d = add(g, U1, hole, (i - 1.5) * 0.13, -0.7 - (i % 2) * 0.35 - i * 0.1, 0); d.scale.set(0.035, 0.3 + (i % 2) * 0.25, 0.05); d.renderOrder = 6; } return g; });
    const mouth = add(head, U1, hole, 0, -1.0, -1.6); mouth.renderOrder = 6; const mt = []; for (let i = 0; i < 7; i++) { const t = add(head, U1, std({ color: 0xcfd6dc, roughness: 0.5, transparent: true, opacity: 0.85, depthWrite: false }), (i - 3) * 0.2, -0.7, -1.78); t.scale.set(0.05, 0.22, 0.05); t.renderOrder = 7; mt.push(t); }
    // 口をまたぐ、ゆげの筋（皮がのびたように見える）
    const strandM = bas({ color: 0xdfe6ea, transparent: true, opacity: 0.75, depthWrite: false }), strands = []; for (let i = 0; i < 5; i++) { const sd = add(head, U1, strandM, (i - 2) * 0.15, -1.0, -1.82); sd.renderOrder = 8; strands.push(sd); }
    // ゆげの柱に浮かぶ、小さな顔
    const minis = [[-0.9, 2.2, 2.0, 0.5], [0.95, 3.0, 1.6, 0.42], [-0.3, 1.5, 2.3, 0.36], [0.5, 4.4, 1.0, 0.4]].map(([x, y, z, r], i) => { const g = new THREE.Group(); g.position.set(x, y, z - 1.4); body.add(g); for (const sx of [-1, 1]) { const e = add(g, U1, hole, sx * 0.4, 0.3, 0); e.scale.set(0.2, 0.34, 0.1); e.rotation.z = -sx * 0.4; e.renderOrder = 6; } const mo = add(g, U1, hole, 0, -0.45, 0); mo.scale.set(0.24, 0.5, 0.1); mo.renderOrder = 6; g.userData = { r, ph: i * 1.9, y, mo }; return g; });
    body.visible = false; scene.add(body);
    // 画面のふち: ゆげが四方からせまる。ときどき、前がゆげで白くかすむ
    const rig = new THREE.Group(); monRig.add(rig); rig.visible = false;
    const wm = () => nofog(new THREE.MeshBasicMaterial({ map: soft, color: 0xe6ecf2, transparent: true, opacity: 0, depthWrite: false, depthTest: false })), wisps = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3, m = add(rig, new THREE.PlaneGeometry(1, 1), wm()); m.renderOrder = 990; m.userData = { a, ph: i * 2.1, r: 1.5 + (i % 3) * 0.5 }; wisps.push(m); }
    const vt = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.9)'); g.addColorStop(0.58, 'rgba(255,255,255,0.3)'); g.addColorStop(0.72, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 8, 256); return new THREE.CanvasTexture(c); })();
    const veil = add(rig, new THREE.PlaneGeometry(2, 2), nofog(new THREE.MeshBasicMaterial({ map: vt, color: 0xe9eef3, transparent: true, opacity: 0, depthWrite: false, depthTest: false })), 0, 0, 0.4); veil.renderOrder = 991;
    // 白いかすみの中の、うつろな顔（前が見えない間だけ、うっすら出る）
    const face = new THREE.Group(); rig.add(face); face.position.set(0, 0.55, 0.5); const fm = nofog(new THREE.MeshBasicMaterial({ color: 0x20262c, transparent: true, opacity: 0, depthWrite: false, depthTest: false })); for (const sx of [-1, 1]) { const h = add(face, U1, fm, sx * 0.22, 0.1, 0); h.scale.set(0.11, 0.17, 0.01); h.rotation.z = -sx * 0.25; h.renderOrder = 992; } const fmo = add(face, U1, fm, 0, -0.22, 0); fmo.scale.set(0.13, 0.2, 0.01); fmo.renderOrder = 992;
    MON.yuge = { body, rig, arms: true,
      anim(st) { const t = st.t; for (const m of puffs) { const u = m.userData; m.position.set(u.x + Math.sin(t * 0.9 + u.ph) * 0.22, u.y + Math.sin(t * 1.3 + u.ph * 2) * 0.16, u.z + Math.cos(t * 0.7 + u.ph) * 0.18); m.scale.setScalar(u.r * 2.5 * (1 + Math.sin(t * 1.7 + u.ph) * 0.09)); }
        head.position.set(Math.sin(t * 0.6) * 0.5, 4.0 - st.lunge * 1.0 + Math.sin(t * 1.1) * 0.2, -1.6 - st.lunge * 2.2 - st.dng * 0.6); head.rotation.set(0.25 + st.lunge * 0.5, Math.atan2(S.x, 8) * 0.6, Math.sin(t * 0.8) * 0.12);
        const mh = 0.5 + st.open * 0.75 + Math.sin(t * 2.3) * 0.05; mouth.scale.set(0.46 - st.open * 0.06, mh, 0.3); mouth.position.y = -0.85 - mh * 0.75; mt.forEach(m => { m.visible = false; }); strands.forEach((sd, i) => { sd.scale.set(0.018 + (i % 2) * 0.012, mh * (0.98 - Math.abs(i - 2) * 0.13), 0.02); sd.position.set((i - 2) * 0.16 + Math.sin(t * 3 + i) * 0.02, mouth.position.y, -1.82); });
        for (const g of minis) { const u = g.userData, k = Math.max(0, Math.sin(t * 0.7 + u.ph)); g.scale.setScalar(u.r * k * (0.7 + st.dng * 0.5)); g.position.y = u.y + ((t * 0.3 + u.ph) % 1) * 0.8; u.mo.scale.y = 0.35 + 0.3 * Math.abs(Math.sin(t * 2 + u.ph)); }
        sockets.forEach((g, i) => { g.scale.y = 1 + Math.sin(t * 1.9 + i) * 0.12 + st.open * 0.25; }); },
      rigAnim(st, k, hw, hh) { const t = st.t, sm = S.steam || 0;
        for (const m of wisps) { const u = m.userData, rr = 1.25 - k * 0.42 + Math.sin(t * 0.7 + u.ph) * 0.07; m.position.set(Math.cos(u.a + Math.sin(t * 0.3 + u.ph) * 0.2) * hw * rr * 1.15, Math.sin(u.a) * hh * rr, 0); m.scale.setScalar(u.r * (1 + Math.sin(t * 1.1 + u.ph) * 0.15)); m.material.opacity = 0.14 + k * 0.4; }
        veil.scale.set(hw * 1.2, hh * 1.2, 1); veil.material.opacity = sm * 0.86; fm.opacity = Math.max(0, sm - 0.55) * 0.5; face.position.x = Math.sin(t * 0.5) * 0.15; fmo.scale.y = 0.16 + Math.sin(t * 1.4) * 0.05; } };
  }
  // ---------------------------------------------------------------- こたつガニ（こたつの下から、足とはさみが出ている）
  {
    const body = new THREE.Group(), core = new THREE.Group(); body.add(core); body.scale.setScalar(0.82); core.position.set(0, 0.55, 2.4);
    const plaid = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#8e1a24'; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(20,10,30,0.45)'; x.fillRect(0, 0, 40, 128); x.fillRect(0, 0, 128, 40); x.fillStyle = 'rgba(255,220,150,0.75)'; x.fillRect(78, 0, 6, 128); x.fillRect(0, 78, 128, 6); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const wood = std({ color: 0x6e3f1e, roughness: 0.38 }), woodD = std({ color: 0x3a1f10, roughness: 0.55 }), cloth = std({ map: plaid, roughness: 0.95, side: THREE.DoubleSide }), glow = bas({ color: 0xff3a12 }), dark = bas({ color: 0x1a0202, side: THREE.BackSide }), bone = std({ color: 0xfff0d0, roughness: 0.35, emissive: 0x3a2a18, emissiveIntensity: 0.5 }), mikan = std({ color: 0xf08a1a, roughness: 0.55 }), leaf = std({ color: 0x2f7a2a, roughness: 0.6 });
    add(core, box(4.3, 0.17, 3.7), wood, 0, 1.78, 0); add(core, box(4.45, 0.1, 3.85), woodD, 0, 1.66, 0);
    // 掛け布団のすそ（前だけ、口のようにめくれる）
    const NU = 72, NV = 6, sg = new THREE.BufferGeometry(), sp = new Float32Array((NU + 1) * (NV + 1) * 3), su = new Float32Array((NU + 1) * (NV + 1) * 2), si = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i; su[k * 2] = i / NU * 9; su[k * 2 + 1] = j / NV * 1.6; if (i < NU && j < NV) si.push(k, k + NU + 1, k + 1, k + 1, k + NU + 1, k + NU + 2); }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.BufferAttribute(su, 2)); sg.setIndex(si); const skirt = add(core, sg, cloth); skirt.frustumCulled = false;
    const sq = a => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), 0.2);
    const hem = (a, open, t, out) => { const front = Math.max(0, -Math.sin(a)), lift = Math.pow(front, 3) * (0.55 + open * 0.75), r = sq(a) * (1 + Math.sin(a * 13 + t * 3) * 0.02); out[0] = Math.cos(a) * 2.75 * r; out[1] = Math.min(1.45, 0.02 + lift + Math.sin(a * 9 + t * 4) * 0.05); out[2] = Math.sin(a) * 2.4 * r; return out; }, T3 = [0, 0, 0];
    const shapeSkirt = (open, t) => { for (let i = 0; i <= NU; i++) { const a = i / NU * TAU; hem(a, open, t, T3); const r = sq(a), tx = Math.cos(a) * 2.1 * r, tz = Math.sin(a) * 1.8 * r; for (let j = 0; j <= NV; j++) { const v = j / NV, k = (j * (NU + 1) + i) * 3, e = Math.pow(v, 0.75); sp[k] = lerp(tx, T3[0], e); sp[k + 1] = lerp(1.68, T3[1], v); sp[k + 2] = lerp(tz, T3[2], e); } } sg.attributes.position.needsUpdate = true; sg.computeVertexNormals(); };
    const cave = add(core, sph(1, 20, 12), dark, 0, 0.7, 0); cave.scale.set(2.3, 1.0, 1.95); const heat = add(core, box(1.5, 0.1, 1.2), glow, 0, 1.42, -0.5); for (let i = -2; i <= 2; i++) add(core, box(0.04, 0.12, 1.3), woodD, i * 0.3, 1.38, -0.5);
    const up = [], low = []; for (let i = 0; i < 15; i++) { const u = (i / 14 - 0.5) * 1.75, t = add(core, new THREE.ConeGeometry(0.12, 0.5 + (i % 3) * 0.16, 7), bone); t.rotation.x = Math.PI; t.userData.a = -Math.PI / 2 + u; up.push(t); const l = add(core, new THREE.ConeGeometry(0.1, 0.36 + (i % 2) * 0.16, 7), bone, u * 1.75, 0.02, -1.75); low.push(l); }
    // 暗がりの中の、たくさんの目
    const inEyes = [[-0.8, 0.72, 0.13], [0.75, 0.85, 0.12], [-0.25, 0.98, 0.1], [0.3, 0.6, 0.15], [1.25, 0.6, 0.09], [-1.3, 0.95, 0.09]].map(([x, y, r]) => eye(core, r, x, y, -1.05));
    // みかんの目（柄の先で、ぎょろりと動く）
    const stalks = [-1, 1].map(sx => { const g = new THREE.Group(); g.position.set(sx * 0.95, 1.86, -1.0); core.add(g); add(g, cyl(0.07, 0.1, 0.8, 8), leaf, 0, 0.4, 0); const b = new THREE.Group(); b.position.y = 1.05; g.add(b); add(b, sph(0.44, 20, 14), mikan); const lf = add(b, U1, leaf, 0.12, 0.45, 0.05); lf.scale.set(0.2, 0.03, 0.09); lf.rotation.z = 0.5; const e = eye(b, 0.33, 0, 0, 0); e.position.z = -0.17; g.userData = { sx, e }; return g; });
    for (const [x, y, z] of [[-0.3, 0.26, 0.6], [0.32, 0.26, 0.7], [0, 0.26, 1.1], [0.02, 0.66, 0.78]]) add(core, sph(0.31, 16, 12), mikan, x, 1.84 + y, z);
    // 足: こたつの足が、ふしのある足になって、わさわさ動く
    const legs = []; for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const g = new THREE.Group(); g.position.set(sx * 2.05, 1.0, -1.1 + i * 0.85); g.rotation.y = sx * (0.35 - i * 0.25); core.add(g); const a = new THREE.Group(); g.add(a); const u = add(a, box(1.5, 0.24, 0.24), wood, sx * 0.75, 0, 0), k = new THREE.Group(); k.position.x = sx * 1.5; a.add(k); add(k, sph(0.2, 10, 8), woodD); const l = add(k, cyl(0.17, 0.05, 2.1, 6), wood, 0, -1.05, 0); legs.push({ a, k, sx, i }); }
    // はさみ
    const claws = [-1, 1].map(sx => { const g = new THREE.Group(); g.position.set(sx * 2.0, 1.15, -1.5); core.add(g); add(g, box(0.34, 0.34, 1.5), wood, 0, 0, -0.75); const w = new THREE.Group(); w.position.z = -1.5; g.add(w); add(w, sph(0.36, 12, 10), woodD); const jw = [-1, 1].map(d => { const j = new THREE.Group(); w.add(j); const m = add(j, box(0.42, 0.3, 1.3), wood, d * 0.28, 0, -0.75); m.rotation.y = d * 0.12; for (let q = 0; q < 4; q++) { const n = add(j, new THREE.ConeGeometry(0.07, 0.24, 6), bone, d * 0.06, 0, -0.45 - q * 0.26); n.rotation.z = d * Math.PI / 2; } return j; }); return { g, w, jw, sx }; });
    body.traverse(o => { if (o.isMesh) o.castShadow = true; }); body.visible = false; scene.add(body);
    const rig = new THREE.Group(); monRig.add(rig); rig.visible = false;
    const rc = nofog(std({ map: plaid, roughness: 0.95, emissive: 0x2a0608 })), rb = nofog(std({ color: 0xfff0d0, roughness: 0.3, emissive: 0x5a4a30, emissiveIntensity: 0.9 })), rw = nofog(std({ color: 0x7a4722, roughness: 0.4, emissive: 0x1a0c04 }));
    const top = new THREE.Group(); rig.add(top); const cl = add(top, box(2.6, 1.0, 0.3), rc); const tb = add(top, box(2.7, 0.06, 0.36), rw, 0, -0.32, 0.05); tb.visible = false; const rt = []; for (let i = 0; i < 13; i++) { const t = add(top, new THREE.ConeGeometry(0.05, 0.2 + (i % 3) * 0.07, 6), rb, (i / 12 - 0.5) * 2, -0.6, 0.02); t.rotation.x = Math.PI; rt.push(t); }
    const pin = [-1, 1].map(sx => { const g = new THREE.Group(); rig.add(g); const jj = [-1, 1].map(d => { const j = new THREE.Group(); g.add(j); add(j, box(0.2, 0.75, 0.2), rw, d * 0.1, 0.38, 0); for (let q = 0; q < 4; q++) { const n = add(j, new THREE.ConeGeometry(0.035, 0.12, 6), rb, -d * 0.03, 0.2 + q * 0.15, 0); n.rotation.z = d * Math.PI / 2; } return j; }); add(g, box(0.26, 0.9, 0.24), rw, 0, -0.45, 0); g.userData = { sx, jj }; return g; });
    MON.kotatsu = { body, rig, arms: false,
      anim(st) { const t = st.t; shapeSkirt(st.open, t); core.position.y = 0.55 + Math.sin(t * 8) * 0.06; core.position.x = Math.sin(t * 2.1) * 0.25; core.rotation.set(-0.06 - st.lunge * 0.25, Math.sin(t * 1.7) * 0.08, Math.sin(t * 8) * 0.02);
        for (const q of up) { hem(q.userData.a, st.open, t, T3); q.position.set(T3[0] * 0.95, T3[1] - 0.12, T3[2] + 0.17); }
        for (const L of legs) { const p = t * 13 + L.i * 1.9 + (L.sx > 0 ? 1.6 : 0); L.a.rotation.z = L.sx * (0.42 + Math.max(0, Math.sin(p)) * 0.35); L.a.rotation.y = Math.cos(p) * 0.22; L.k.rotation.z = -L.sx * 0.12; }
        for (const c of claws) { const p = t * 3 + c.sx; c.g.rotation.set(0.25 + Math.sin(p) * 0.18 + st.lunge * 0.2, -c.sx * (0.2 - Math.sin(p * 0.7) * 0.15), 0); const o = 0.12 + Math.abs(Math.sin(t * 6 + c.sx)) * 0.4; c.jw[0].rotation.y = o; c.jw[1].rotation.y = -o; }
        for (const g of stalks) g.rotation.set(Math.sin(t * 5 + g.userData.sx) * 0.12, 0, -g.userData.sx * 0.12 + Math.sin(t * 3.3 + g.userData.sx) * 0.12); lookEyes(inEyes, t); lookEyes(stalks.map(g => g.userData.e), t); heat.scale.x = 1 + Math.sin(t * 20) * 0.02; },
      rigAnim(st, k, hw, hh) { const t = st.t; top.position.set(0, hh + 0.56 - k * 0.32 + Math.sin(t * 5) * 0.015, 0); top.scale.x = hw; for (const [i, q] of rt.entries()) { q.scale.x = 1 / hw; q.position.y = -0.58 + Math.sin(t * 4 + i) * 0.03; }
        for (const g of pin) { const u = g.userData, sn = Math.max(0, Math.sin(t * (2 + st.dng * 5) + u.sx)); g.position.set(u.sx * (hw + 0.1 - k * 0.22), -hh - 0.72 + k * 0.62, 0); g.rotation.z = u.sx * (0.5 - sn * 0.12); u.jj[0].rotation.z = 0.1 + sn * 0.35; u.jj[1].rotation.z = -0.1 - sn * 0.35; } } };
  }

  // ---------------------------------------------------------------- ヘッドスパグモ（頭をほぐす針金の道具が、クモのように歩く。体は、あわ）
  {
    const body = new THREE.Group(), core = new THREE.Group(); body.add(core); body.scale.setScalar(0.9);
    const cop = std({ color: 0xc87a45, roughness: 0.22, metalness: 0.95 }), stl = std({ color: 0xb9c2cc, roughness: 0.2, metalness: 0.95 }), foam = std({ color: 0xf3f6fb, roughness: 0.25, emissive: 0x565c70, emissiveIntensity: 0.5 }), foam2 = std({ color: 0xd9c8f0, roughness: 0.2, emissive: 0x4a3a66, emissiveIntensity: 0.5 }), hole = bas({ color: 0x0a0010 }), bone = std({ color: 0xfff6e4, roughness: 0.3, emissive: 0x4a4030, emissiveIntensity: 0.5 });
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.55, 0.62, 0], [1.5, 0.75, 0], [2.35, 0.05, 0], [2.7, -1.2, 0], [2.95, -2.35, 0]].map(p => new THREE.Vector3(...p))), wire = new THREE.TubeGeometry(curve, 26, 0.055, 7), hub = new THREE.Group(); hub.position.set(0, 2.4, 2.2); core.add(hub);
    add(hub, cyl(0.16, 0.2, 1.5, 14), stl, 0, 0.95, 0); add(hub, new THREE.TorusGeometry(0.24, 0.07, 8, 20), cop, 0, 1.78, 0); for (let i = 0; i < 4; i++) add(hub, new THREE.TorusGeometry(0.21, 0.035, 6, 18), cop, 0, 0.5 + i * 0.28, 0).rotation.x = Math.PI / 2; add(hub, sph(0.42, 18, 12), cop, 0, 0.12, 0);
    const legs = []; for (let i = 0; i < 12; i++) { const g = new THREE.Group(), a = i / 12 * TAU + 0.13; g.rotation.y = a; hub.add(g); const w = new THREE.Group(); g.add(w); add(w, wire, i % 2 ? cop : stl); add(w, sph(0.15, 12, 8), cop, 2.95, -2.35, 0); legs.push({ g, w, a, i }); }
    const bub = []; for (let i = 0; i < 34; i++) { const y = 1 - 2 * (i + 0.5) / 34, r = Math.sqrt(1 - y * y), a = i * 2.4, m = add(hub, U1, i % 4 ? foam : foam2, Math.cos(a) * r * 1.05, -0.75 + y * 0.75, Math.sin(a) * r * 0.95); const q = 0.3 + (i * 7 % 5) * 0.06; m.scale.setScalar(q); m.userData = { q, ph: i * 1.7 }; bub.push(m); } add(hub, sph(0.98, 18, 12), foam, 0, -0.75, 0).scale.y = 0.78;
    const eyes = [[0, -0.35, 0.36], [-0.55, -0.45, 0.24], [0.56, -0.4, 0.25], [-0.28, 0.0, 0.17], [0.32, 0.03, 0.18], [-0.88, -0.75, 0.15], [0.9, -0.72, 0.15]].map(([x, y, r]) => eye(hub, r, x, y, -1.12 + x * x * 0.35));
    const mouth = add(hub, U1, hole, 0, -1.02, -1.12), comb = []; for (let i = 0; i < 9; i++) for (const d of [1, -1]) { const m = add(hub, cyl(0.035, 0.05, 0.3, 6), bone, (i - 4) * 0.12, -1.0, -1.3); comb.push([m, d, i]); }
    const drips = [-0.8, -0.2, 0.5, 1.0].map((x, i) => { const m = add(hub, U1, foam2, x, -1.4, -0.7); m.userData.ph = i * 0.37; return m; });
    body.traverse(o => { if (o.isMesh) o.castShadow = true; }); body.visible = false; scene.add(body);
    const rig = new THREE.Group(); monRig.add(rig); rig.visible = false;
    const rs = nofog(std({ color: 0xc9d0da, roughness: 0.22, metalness: 0.8, emissive: 0x3a4250 })), rk = nofog(std({ color: 0xd88a50, roughness: 0.25, metalness: 0.8, emissive: 0x4a2410 })), rf = nofog(std({ color: 0xf3f6fb, roughness: 0.2, emissive: 0x6a6f88, emissiveIntensity: 0.6 }));
    const wc = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.3, 0, 0], [0.9, 0.1, 0.02], [0.5, 0.12, 0.05], [0.12, 0, 0]].map(p => new THREE.Vector3(...p))), 16, 0.018, 6), wires = []; for (let i = 0; i < 12; i++) { const g = new THREE.Group(); rig.add(g); add(g, wc, i % 2 ? rs : rk); add(g, sph(0.05, 10, 8), rk, 0.1, 0, 0); g.userData = { a: i / 12 * TAU + 0.26, i }; wires.push(g); }
    const suds = []; for (let i = 0; i < 26; i++) { const m = add(rig, U1, rf); m.userData = { c: i % 4, r: 0.07 + (i * 5 % 7) * 0.018, x: (i * 37 % 19) / 19, y: (i * 53 % 17) / 17, ph: i }; suds.push(m); }
    MON.spa = { body, rig, arms: false,
      anim(st) { const t = st.t, beat = Math.sin(S.t * 1.25); hub.position.y = 2.35 + Math.sin(t * 6) * 0.07 - st.lunge * 0.4; hub.rotation.set(-0.12 - st.lunge * 0.3, Math.sin(t * 1.3) * 0.14, Math.sin(t * 6) * 0.03);
        for (const L of legs) { const p = t * (9 + beat * 3) + L.i * 2.1, front = Math.max(0, Math.sin(L.a)); L.w.rotation.z = Math.max(0, Math.sin(p)) * 0.16 + (front > 0.8 ? 0.42 + Math.sin(t * 3 + L.i) * 0.2 : 0); L.g.rotation.y = L.a + Math.cos(p) * 0.09; }
        for (const m of bub) m.scale.setScalar(m.userData.q * (1 + Math.sin(t * 3 + m.userData.ph) * 0.16)); lookEyes(eyes, t); const mo = 0.12 + st.open * 0.36; mouth.scale.set(0.62, mo, 0.24); for (const [m, d, i] of comb) m.position.y = -1.02 + d * (mo * Math.sqrt(Math.max(0.1, 1 - Math.pow((i - 4) / 5, 2))) - 0.06);
        for (const m of drips) { const u = (t * 0.6 + m.userData.ph) % 1; m.position.y = -1.35 - u * u * 0.9; m.scale.set(0.07, 0.1 + u * 0.12, 0.07); } },
      rigAnim(st, k, hw, hh) { const t = st.t, sq = 0.5 + 0.5 * Math.sin(S.t * 1.25); for (const g of wires) { const u = g.userData, a = u.a + Math.sin(t * 1.1 + u.i) * 0.06, rr = 1.12 - k * (0.26 + sq * 0.13) + Math.sin(t * 7 + u.i * 1.9) * 0.025; g.position.set(Math.cos(a) * hw * rr, Math.sin(a) * hh * rr, 0); g.rotation.z = Math.atan2(Math.sin(a) * hh, Math.cos(a) * hw) + Math.sin(t * 5 + u.i) * 0.12; }
        for (const m of suds) { const u = m.userData, sx = u.c % 2 ? 1 : -1, sy = u.c < 2 ? -1 : 1; m.position.set(sx * (hw + 0.1 - k * 0.24 * u.x), sy * (hh + 0.1 - k * 0.42 * u.y), 0.05); m.scale.setScalar(u.r * (0.9 + 0.2 * Math.sin(t * 3 + u.ph))); } } };
  }

  // ---------------------------------------------------------------- 羽毛の怪鳥（羽毛布団の中身が、鳥にもどって追ってくる）
  {
    const body = new THREE.Group(), core = new THREE.Group(); body.add(core); body.scale.setScalar(0.78);
    const fgeo = (() => { const g = new THREE.PlaneGeometry(1, 1, 2, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.5, w = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.14)), 0.6); p.setXYZ(i, p.getX(i) * w, v, -Math.abs(p.getX(i)) * 0.35 * w + v * v * 0.12); } g.computeVertexNormals(); return g; })();
    const fea = std({ color: 0xe9e5dc, roughness: 0.95, side: THREE.DoubleSide }), fea2 = std({ color: 0xa9a49c, roughness: 0.95, side: THREE.DoubleSide }), beakM = std({ color: 0xe07a14, roughness: 0.35, side: THREE.DoubleSide }), hole = bas({ color: 0x240004 }), bone = std({ color: 0xfff3d8, roughness: 0.3, emissive: 0x3a3020, emissiveIntensity: 0.5 }), foot = std({ color: 0xc8640c, roughness: 0.5 });
    const trunk = new THREE.Group(); trunk.position.set(0, 2.0, 2.6); core.add(trunk); const tr = add(trunk, sph(1, 24, 16), fea2); tr.scale.set(1.45, 1.2, 1.75);
    const im = new THREE.InstancedMesh(fgeo, fea, 300), D = new THREE.Object3D(), N = new THREE.Vector3(); for (let i = 0; i < 300; i++) { const y = 1 - 2 * (i + 0.5) / 300, r = Math.sqrt(1 - y * y), a = i * 2.399; N.set(Math.cos(a) * r, y, Math.sin(a) * r); D.position.set(N.x * 1.45, N.y * 1.2, N.z * 1.75); D.up.copy(N); D.lookAt(D.position.x + (Math.random() - 0.5) * 0.5, D.position.y - 0.7, D.position.z + 3); D.rotateX(Math.PI / 2 - 0.35); const q = 0.55 + Math.random() * 0.35; D.scale.set(q * 0.55, q, q); D.updateMatrix(); im.setMatrixAt(i, D.matrix); } im.castShadow = true; trunk.add(im);
    const wings = [-1, 1].map(sx => { const w = new THREE.Group(); w.position.set(sx * 1.2, 0.5, -0.2); trunk.add(w); const o = new THREE.Group(); o.position.x = sx * 1.5; w.add(o); const bn = add(w, U1, fea, sx * 0.75, 0, 0); bn.scale.set(0.95, 0.24, 0.42); const b2 = add(o, U1, fea, sx * 0.7, 0, 0); b2.scale.set(0.9, 0.18, 0.34);
      for (let i = 0; i < 9; i++) for (const [par, x0, L] of [[w, 0.1, 1.3], [o, 0.1, 1.7]]) { const m = add(par, fgeo, i % 3 === 1 ? fea2 : fea, sx * (x0 + i * 0.18), -0.05, 0.05 + i * 0.012); m.scale.set(0.42, L + (par === o ? i * 0.09 : 0), 1); m.rotation.set(0, 0, Math.PI + sx * (par === o ? 0.1 + i * 0.13 : 0.05)); } return { w, o, sx }; });
    const neck = []; for (let i = 0; i < 9; i++) { const m = add(core, U1, i % 2 ? fea : fea, 0, 0, 0); neck.push(m); }
    const ruff = []; for (let i = 0; i < 40; i++) { const m = add(core, fgeo, i % 4 ? fea : fea2); m.userData = { k: (i % 8) + 0.4, a: i * 2.4 }; ruff.push(m); }
    const head = new THREE.Group(); core.add(head); add(head, sph(0.56, 20, 14), fea); for (let i = 0; i < 7; i++) { const m = add(head, fgeo, i % 2 ? fea2 : fea, (i - 3) * 0.1, 0.4, 0.1); m.scale.set(0.24, 0.75, 1); m.rotation.set(0.5, 0, -(i - 3) * 0.2); }
    const bk = (h, yy) => { const g = new THREE.Group(); head.add(g); g.position.set(0, yy, -0.38); const c = add(g, new THREE.ConeGeometry(0.42, 1.55, 14), beakM, 0, 0, -0.7); c.rotation.x = -Math.PI / 2; c.scale.set(1, 1, h); for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) { const t = add(g, new THREE.ConeGeometry(0.045, 0.2, 5), bone, sx * (0.34 - i * 0.045), yy > 0 ? -0.08 : 0.08, -0.12 - i * 0.18); if (yy > 0) t.rotation.x = Math.PI; } return g; };
    const bu = bk(0.42, 0.06), bl = bk(0.28, -0.12), mth = add(head, U1, hole, 0, -0.05, -0.42); mth.scale.set(0.3, 0.22, 0.2); const tg = add(bl, U1, std({ color: 0xa01828, roughness: 0.4 }), 0, 0.1, -0.6); tg.scale.set(0.13, 0.05, 0.55);
    const eyes = [[-0.36, 0.18, 0.2], [0.36, 0.18, 0.2], [0, 0.42, 0.13]].map(([x, y, r]) => eye(head, r, x, y, -0.4));
    const feet = [-1, 1].map(sx => { const g = new THREE.Group(); g.position.set(sx * 0.65, 1.2, 2.5); core.add(g); add(g, cyl(0.1, 0.13, 1.1, 8), foot, 0, -0.5, 0); const f = new THREE.Group(); f.position.y = -1.08; g.add(f); for (let i = -1; i <= 1; i++) { const t = add(f, U1, foot, i * 0.26, 0, -0.42); t.scale.set(0.12, 0.07, 0.5); t.rotation.y = -i * 0.4; const n = add(f, new THREE.ConeGeometry(0.07, 0.26, 6), bone, i * 0.46, 0, -0.95); n.rotation.x = -Math.PI / 2; } return { g, sx }; });
    body.traverse(o => { if (o.isMesh) o.castShadow = true; }); body.visible = false; scene.add(body);
    const rig = new THREE.Group(); monRig.add(rig); rig.visible = false;
    const rf = nofog(std({ color: 0x86827c, roughness: 0.95, side: THREE.DoubleSide, emissive: 0x4a4a52, emissiveIntensity: 0.75 })), rf2 = nofog(std({ color: 0x5c5854, roughness: 0.95, side: THREE.DoubleSide, emissive: 0x2a2a30 })), ro = nofog(std({ color: 0xe88418, roughness: 0.35, emissive: 0x4a2004 })), rb = nofog(std({ color: 0xfff3d8, roughness: 0.3, emissive: 0x5a4a30, emissiveIntensity: 0.9 }));
    const fans = [-1, 1].map(sx => { const g = new THREE.Group(); rig.add(g); const fs = []; for (let i = 0; i < 13; i++) { const m = add(g, fgeo, i % 3 ? rf : rf2, 0, 0, (i % 2) * 0.03); m.scale.set(0.3, 0.72 + (i % 3) * 0.08, 0.4); m.rotation.z = sx * (0.35 + i / 12 * 2.4); fs.push(m); } g.userData = { sx, fs }; return g; });
    const nib = new THREE.Group(); rig.add(nib); const nj = [1, -1].map(d => { const j = new THREE.Group(); nib.add(j); const c = add(j, new THREE.ConeGeometry(0.24, 0.8, 12), ro, 0, -0.4, 0); c.rotation.x = Math.PI; c.scale.z = 0.5; for (let i = 0; i < 5; i++) { const t = add(j, new THREE.ConeGeometry(0.025, 0.1, 5), rb, -d * (0.13 - i * 0.022), -0.14 - i * 0.12, 0.09); t.rotation.z = d * Math.PI / 2; } return j; });
    const NP = i => { const u = i / 8, sw = Math.sin(fu.t * 3 + i * 0.5) * 0.12 * u; return [sw, 2.5 + Math.sin(u * 2.2) * 1.15 - fu.lunge * u * 1.0, 1.4 - u * 1.5 - Math.sin(u * 3.1) * 0.25 - fu.lunge * u * 1.4]; };
    MON.umou = { body, rig, arms: false,
      anim(st) { const t = st.t; core.position.y = Math.abs(Math.sin(t * 5)) * 0.16; trunk.rotation.set(-0.15 - st.lunge * 0.2, 0, Math.sin(t * 5) * 0.08);
        for (const w of wings) { const f = Math.sin(t * 6.5); w.w.rotation.set(0.5, 0, w.sx * (0.35 + f * 0.5)); w.o.rotation.z = w.sx * (0.1 + Math.sin(t * 6.5 - 0.9) * 0.45); }
        neck.forEach((m, i) => { const p = NP(i); m.position.set(p[0], p[1], p[2]); m.scale.setScalar(0.62 - i * 0.03); });
        for (const m of ruff) { const u = m.userData, p = NP(u.k), r = 0.5 - u.k * 0.02; m.position.set(p[0] + Math.cos(u.a) * r, p[1] + Math.sin(u.a) * r * 0.4, p[2] + Math.sin(u.a) * r); m.scale.set(0.3, 0.6, 1); m.rotation.set(2.5, -u.a + Math.PI / 2, 0, 'YXZ'); }
        const h = NP(8); head.position.set(h[0], h[1] + 0.12, h[2] - 0.1); head.rotation.set(-0.15 + Math.sin(t * 2.2) * 0.1, Math.atan2(S.x, 8) + Math.sin(t * 1.4) * 0.12, Math.sin(t * 2.7) * 0.16); const o = 0.1 + st.open * 0.5 * (0.7 + 0.3 * Math.sin(t * 11)); bu.rotation.x = o * 0.6; bl.rotation.x = -o; mth.scale.y = 0.12 + st.open * 0.2; lookEyes(eyes, t);
        for (const f of feet) { const p = Math.sin(t * 5 + (f.sx > 0 ? Math.PI : 0)); f.g.rotation.x = p * 0.55; f.g.position.y = 1.2 + Math.max(0, p) * 0.25 - core.position.y; } },
      rigAnim(st, k, hw, hh) { const t = st.t; for (const g of fans) { const u = g.userData, fl = Math.sin(t * (4 + st.dng * 5)); g.position.set(u.sx * (hw + 0.42 - k * 0.14), -0.42 - (1 - k) * 0.2, 0); g.rotation.z = -u.sx * fl * 0.09; u.fs.forEach((m, i) => { m.rotation.z = u.sx * (0.35 + i / 12 * 2.4 + Math.sin(t * 5 + i * 0.5) * 0.04); }); }
        const pk = Math.max(0, Math.sin(t * (1.8 + st.dng * 3))); nib.position.set(Math.sin(t * 0.9) * hw * 0.35, hh + 0.75 - k * 0.42 - pk * 0.2 * k, 0); nj[0].rotation.z = 0.06 + pk * 0.2; nj[1].rotation.z = -0.06 - pk * 0.2; } };
  }
}
// 腕の色を、追ってくる相手に合わせる（チェア＝鉄の腕、大入道＝ゆげの腕）
function tintArms() {
  if (!fu) return; const m = fu.armMat;
  if (m.userData.c0 && roomId !== 'chair' && roomId !== 'yuge') { m.color.copy(m.userData.c0); m.metalness = m.userData.m0; m.roughness = m.userData.r0; }
  if (roomId === 'chair') { m.color.setHex(0x24262c); m.metalness = 0.85; m.roughness = 0.32; }
  if (roomId === 'yuge') { m.color.setHex(0xe6ecf2); m.metalness = 0; m.roughness = 1; }
  m.transparent = roomId === 'yuge'; m.opacity = roomId === 'yuge' ? 0.62 : 1; m.depthWrite = roomId !== 'yuge'; m.emissive.setHex(roomId === 'yuge' ? 0x8e9ba8 : 0x000000); m.emissiveIntensity = 0.6; m.needsUpdate = true;
}
function poseMonster(dt, dng) {
  const f = fu, m = MON[roomId], cine = !(S.mode === 'play' || S.mode === 'micro') || S.camK > 0.15;
  f.g.visible = !m || !!f.rest;
  for (const id in MON) { const o = MON[id], on = o === m && !f.rest; o.body.visible = on && cine; o.rig.visible = on && !cine; }
  if (grabStrip && !S.grab && !(S.boss && S.boss.grab)) grabStrip.visible = grabClamp.visible = false;
  if (S.flip) {   // 最後のボスの間は、うしろの相手はいない（前に回りこんでいる）
    const b = S.boss, on = m && S.flip === 1 && b && b.mon === roomId && !b.shut; if (m || BK.FB.hidden(b)) f.g.visible = false;
    if (m) { m.body.visible = !!on; m.rig.visible = !!(on && b.mist > 0.01); if (on) { BK.FB.placeMon(m.body, b); m.anim({ t: f.t, open: clamp(0.5 + 0.2 * Math.sin(b.t * 2.3) + (b.toss > 0 ? 0.5 : 0), 0, 1), lunge: 0, dng: 0.5, dt }); if (m.rig.visible) { const hh = 2 * Math.tan(camera.fov * Math.PI / 360); m.rigAnim({ t: f.t, open: 0, lunge: 0, dng: 0, dt }, 0, hh * camera.aspect, hh); } } }
    return;
  }
  if (m) BK.FB.unplace(m.body);
  if (!m || f.rest) return;
  f.jaw.visible = false;   /* 画面のふちの布団のきばは、布団の時だけ */
  const st = { t: f.t, open: f.open, lunge: f.lunge, dng, dt };
  if (m.body.visible) { m.body.position.copy(f.g.position); if (S.mode === 'fall') m.body.position.x += S.x * 0.75 * smooth(S.fallT / 0.15);   /* 食べる時は、主人公のいる道へ寄る */
    m.anim(st); }
  if (m.rig.visible) { const hh = 2 * Math.tan(camera.fov * Math.PI / 360), hw = hh * camera.aspect, k = S.alarm > 0 ? 0 : smooth(clamp((9.5 - S.gap) / 7.5, 0, 1)) * (S.stumble > 0 ? 1.15 : 1); m.rigAnim(st, Math.min(1.2, k), hw, hh); }
}
// 相手ごとの仕掛け。つかまったら true
const laneFree = (x, z0, z1) => { for (let z = z0; z <= z1; z += 2) if (blockedAt(x, z) || holeAt(x, z) || groundH(x, z) > S.y + 0.55) return false; return true; };
function monStep(dt, dawning) {
  const m = MON[roomId], off = !m || dawning || S.boss || S.guide < window.GUIDE.length || inZone();
  if (roomId !== 'yuge' || off) { S.steamT = 0; S.steam = Math.max(S.boss && S.boss.mist || 0, (S.steam || 0) - dt * 2); }
  if (off) { S.grab = null; return false; }
  S.monT = (S.monT === undefined ? 5 : S.monT) - dt;
  if (roomId === 'don') {
    if (S.monT <= 0) { S.monT = CFG.donEvery * (0.8 + rnd() * 0.4); const x = pick(LANES), z = S.z + S.speed * 2.5;
      /* 投げた先のほかに、通れる道が1本はある時だけ。よける物の列とも重ねない */
      if (!S.corner && laneFree(x, z - 1, z + 1) && LANES.some(l => l !== x && laneFree(l, z - 4, z + 4)) && !S.obs.some(o => Math.abs(o.z - z) < 5) && !S.items.some(it => Math.abs(it.z - z) < 2.5 && Math.abs(it.x - x) < 0.5)) { addItem('oomori', x, 0.6, z); ring(V.set(x, 0.05, -z), 0xb04dff, 0.3, 2.4, 0.5); window.SND && (window.SND.play('whoosh', 0, 1.5), window.SND.play('eat', 0, 0.6)); hint('don'); }
      else S.monT = 0.5; }
  } else if (roomId === 'yuge') {
    if (S.monT <= 0) { const far = S.z + S.speed * (CFG.steamTime + 1.6);
      /* 橋・かべ・曲がり角が先にある時は、かすませない */
      if (S.corner || S.cornerAt - S.z < S.speed * (CFG.steamTime + 2) || S.holes.some(h => h.s1 > S.z && h.s0 < far) || S.walls.some(w => w.s1 > S.z && w.s0 < far)) S.monT = 0.6;
      else { S.monT = CFG.steamEvery * (0.8 + rnd() * 0.4); S.steamT = CFG.steamTime; window.SND && (window.SND.play('whoosh', 0, 0.55), window.SND.play('yawn', 0, 0.6)); hint('yuge'); } }
    if (S.steamT > 0) S.steamT -= dt; const want = S.steamT > 0 ? 1 : 0; S.steam = (S.steam || 0) + (want - (S.steam || 0)) * Math.min(1, dt * (want ? 3.2 : 1.8));
  } else if (roomId === 'chair') {
    if (!S.grab && S.monT <= 0) { const gx = laneOf(S.x) * CFG.lane, z1 = S.z + S.speed * (CFG.grabWarn + 0.5);
      /* となりに、すぐ移れる道がある時だけ */
      if (!S.corner && S.y < 0.3 && LANES.some(l => Math.abs(l - gx) > 1 && Math.abs(l - gx) < CFG.lane * 1.5 && laneFree(l, S.z, z1))) { S.monT = CFG.grabEvery * (0.8 + rnd() * 0.4); S.grab = { x: gx, t: 0, hit: false, beep: 0 }; window.SND && window.SND.play('locked', 0, 0.7); hint('chair'); }
      else S.monT = 0.4; }
    const g = S.grab;
    if (g) {
      g.t += dt; if (g.t < CFG.grabWarn && g.t > (g.beep + 1) * 0.28) { g.beep++; window.SND && window.SND.play('locked', 0, 0.7 + g.beep * 0.18); }
      grabStrip.visible = g.t < CFG.grabWarn + 0.1; grabStrip.position.set(g.x, 0.045, -(S.z + 9)); grabStrip.material.opacity = 0.22 + 0.3 * Math.abs(Math.sin(g.t * 16));
      const u = clamp((g.t - CFG.grabWarn + 0.12) / 0.3, 0, 1); grabClamp.visible = u > 0; grabClamp.position.set(g.x, 0, -(S.z - 7 + u * 13));
      if (g.t >= CFG.grabWarn && !g.hit) {
        g.hit = true; shake(0.3); window.SND && window.SND.play('hit');
        if (Math.abs(S.x - g.x) < 0.95 && S.y < 1.1 && S.safe <= 0) {
          if (S.power > 0 || S.ride > 0) { }
          else if (S.shield > 0) S.shield = 0;
          else { S.hits++; S.safe = CFG.safeTime; S.stumble = CFG.stumbleTime; S.combo = 0; S.gap -= CFG.hitLoss; S.slow = 0.4; S.look = 0.9; hitStop(CFG.stopHit); shake(0.55); buzz(45); window.UI && window.UI.flash('bad'); hint('hit'); if (S.gap <= 0) { S.grab = null; captured(false); return true; } }
        } else if (Math.abs(S.x - g.x) > 1.2) { comboUp(); S.grabDodge = (S.grabDodge || 0) + 1; }
      }
      if (g.t > CFG.grabWarn + 0.5) S.grab = null;
    }
  }
  return false;
}

function buildFuton() {
  const geo = new THREE.BufferGeometry(), n = (FNX + 1) * (FNZ + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0; j <= FNZ; j++) for (let i = 0; i <= FNX; i++) { const k = j * (FNX + 1) + i; uv[k * 2] = i / FNX; uv[k * 2 + 1] = Math.pow(j / FNZ, 0.75); }
  for (let j = 0; j < FNZ; j++) for (let i = 0; i < FNX; i++) { const a = j * (FNX + 1) + i, b = a + 1, c = a + FNX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, bumpScale: 2.2 });
  const quilt = new THREE.Mesh(geo, mat); quilt.castShadow = true; quilt.receiveShadow = true; quilt.frustumCulled = false;
  const g = new THREE.Group(); g.add(quilt);
  // 敷布団（下あご）
  const shiki = new THREE.Mesh(new THREE.BoxGeometry(FW - 0.5, 0.42, FD - 1, 1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: 0.95 }));
  shiki.position.set(0, 0.21, FD / 2 - 0.2); shiki.castShadow = true; shiki.receiveShadow = true; g.add(shiki);
  // 中のくらがり（めくれた下は、あたたかい色の闇）
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(FW - 0.6, 3.2), new THREE.MeshBasicMaterial({ color: 0x2a0d04 })); dark.position.set(0, 1.5, 3.3); g.add(dark);
  const core = new THREE.Mesh(new THREE.PlaneGeometry(FW - 2.2, 2.0), new THREE.MeshBasicMaterial({ map: dotTex, color: 0xff9a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); core.position.set(0, 1.15, 3.2); g.add(core);
  const pillow = models.makura.clone(); pillow.scale.setScalar(1.25); g.add(pillow);
  const kota = models.kotatsu.clone(); kota.scale.setScalar(2.1); kota.visible = false; g.add(kota);
  // 目（めくれた闇の奥で光る。半分とじた、ねむそうで、こわい目）
  const eyeT = eyeTex(), eyes = [-1, 1].map(sx => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshBasicMaterial({ map: eyeT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.scale.x = sx; m.position.set(sx * 1.15, 1.95, 3.1); g.add(m); return m; });
  // きば（わたの白い、ふぞろいのきば）。布団の口に、上と下の2列
  const fangGeo = new THREE.ConeGeometry(0.5, 1, 7); fangGeo.rotateX(Math.PI); fangGeo.translate(0, -0.5, 0);   // 根もとが原点、下へのびる
  { const p = fangGeo.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(0x8c6f4a), b = new THREE.Color(0xfffaf0), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { q.copy(a).lerp(b, smooth(-p.getY(i) * 1.5)).multiplyScalar(0.84 + 0.32 * (p.getX(i) + 0.5)); c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b; } fangGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }   // 根もとは黄ばんで暗く、先は白い
  const fangMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.35, emissive: 0x3a3226 });
  const teeth = new THREE.InstancedMesh(fangGeo, fangMat, FANGS * 2); teeth.frustumCulled = false; teeth.castShadow = true; g.add(teeth);
  // 歯ぐき（きばの根もとを包む）と、ふちの丸み（布団の厚み）。布団の表に沿った管で、毎コマ形を合わせる
  const gum = rimTube(new THREE.MeshStandardMaterial({ color: 0x6b1f2c, roughness: 0.42, emissive: 0x1c0508 })); g.add(gum.mesh);
  const gumLow = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, FW - 1.3, 6, 12).rotateZ(Math.PI / 2), gum.mesh.material); gumLow.position.set(0.07, 0.36, 0.54); gumLow.castShadow = true; g.add(gumLow);   // 下の歯ぐき（敷布団のふちの、低いうね）
  const hem = rimTube(new THREE.MeshStandardMaterial({ color: 0xece8dc, roughness: 0.92 })); hem.mesh.receiveShadow = true; g.add(hem.mesh);
  // 舌（口の奥から、きばのすぐ内がわまでのびて、うねる。ぬれた赤）
  const tgGeo = new THREE.PlaneGeometry(1, 1, TGX, TGZ), tongue = new THREE.Mesh(tgGeo, new THREE.MeshStandardMaterial({ color: 0xa3182a, roughness: 0.22, emissive: 0x3a0408, side: THREE.DoubleSide })); tongue.frustumCulled = false; g.add(tongue);
  scene.add(g);
  // カメラの前のあご（走っている間、布団が近いと、画面の上と下からきばがせまる＝もう口の中にいる）
  if (!camera.parent) scene.add(camera);
  const jawMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const gumMat = new THREE.MeshBasicMaterial({ color: 0x1c0408, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const jaw = new THREE.Group(); jaw.visible = false; camera.add(jaw);
  const jaws = [1, -1].map(up => {
    const grp = new THREE.Group(), gum = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gumMat); gum.renderOrder = 998; grp.add(gum);
    const fangs = []; for (let i = 0; i < JAWN; i++) { const m = new THREE.Mesh(fangGeo, jawMat); m.renderOrder = 999; grp.add(m); fangs.push(m); }
    jaw.add(grp); return { up, grp, gum, fangs };
  });
  // 腕（布がのびた2本の手。走っている間、うしろから両わきをのびてきて、つかもうとする）
  const armMat = new THREE.MeshStandardMaterial({ roughness: 0.9, normalMap: texOf('fabric_n', 3), side: THREE.DoubleSide });
  const arms = [-1, 1].map(side => buildArm(side, armMat));
  fu = { g, quilt, geo, pos, mat, shiki, dark, core, pillow, kota, eyes, arms, armMat, teeth, gum, gumLow, hem, tongue, jaw, jaws, bite: 0, blink: 0, open: 0, crest: 2.6, lunge: 0, rest: 0, t: 0, low: 0 };
}
function eyeTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.beginPath(); g.moveTo(14, 78); g.quadraticCurveTo(120, 30, 244, 40); g.quadraticCurveTo(150, 120, 14, 78); g.closePath();   // 外がつり上がった、細い目
  g.save(); g.shadowColor = '#ff7a1a'; g.shadowBlur = 22; g.fillStyle = '#ff9a2a'; g.fill(); g.restore();
  g.save(); g.clip();
  const gr = g.createRadialGradient(140, 66, 4, 140, 66, 120); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.35, '#ffc23a'); gr.addColorStop(1, '#ff5a10'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1a0500'; g.beginPath(); g.ellipse(140, 66, 9, 40, 0.12, 0, TAU); g.fill();   // たてに細い、ひとみ
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TGX = 8, TGZ = 18, ARM_NS = 18, ARM_NR = 14, FANGS = 13, JAWN = 9, FANG_SIZE = [1, 0.62, 0.85, 0.55, 1.1, 0.7, 0.9, 0.6, 1.05, 0.66, 0.8, 0.58, 0.95];
const FM = new THREE.Matrix4(), FQ = new THREE.Quaternion(), FE = new THREE.Euler(), FP = new THREE.Vector3(), FS = new THREE.Vector3();
// 布団のふちに沿う管（歯ぐき・ふちの丸み）
const RIM_R = 8, FANG_ROW = 1, RN = new THREE.Vector3(), RB = new THREE.Vector3(), RC = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
function rimTube(mat) {
  const n = (FNX + 1) * RIM_R, pos = new Float32Array(n * 3), idx = [];
  for (let i = 0; i < FNX; i++) for (let r = 0; r < RIM_R; r++) { const a = i * RIM_R + r, b = i * RIM_R + (r + 1) % RIM_R, c = a + RIM_R, d = b + RIM_R; idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = true; mat.side = THREE.DoubleSide;
  return { mesh, geo, pos };
}
// row = 布団の何列目に沿うか、depth = 表から裏へ沈める深さ、back = 奥へずらす長さ、rad(u) = 太さ
function shapeRim(tube, f, row, depth, back, rad, sgn) {
  const P = f.pos, N = f.geo.attributes.normal.array, W = FNX + 1;
  for (let i = 0; i <= FNX; i++) {
    const q = (row * W + i) * 3, q2 = ((row + 2) * W + i) * 3, r = rad(i / FNX);
    RN.set(N[q], N[q + 1], N[q + 2]).multiplyScalar(sgn); RB.set(P[q2] - P[q], P[q2 + 1] - P[q + 1], P[q2 + 2] - P[q + 2]).normalize();
    RC.set(P[q], P[q + 1], P[q + 2]).addScaledVector(RN, -depth).addScaledVector(RB, back);
    for (let k = 0; k < RIM_R; k++) { const a = k / RIM_R * TAU, c = Math.cos(a) * r, d = Math.sin(a) * r, o = (i * RIM_R + k) * 3; tube.pos[o] = RC.x + RN.x * c + RB.x * d; tube.pos[o + 1] = RC.y + RN.y * c + RB.y * d; tube.pos[o + 2] = RC.z + RN.z * c + RB.z * d; }
  }
  tube.geo.attributes.position.needsUpdate = true; tube.geo.computeVertexNormals();
}
function buildArm(side, mat) {
  const n = (ARM_NS + 1) * ARM_NR, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0; j <= ARM_NS; j++) for (let i = 0; i < ARM_NR; i++) { const k = j * ARM_NR + i; uv[k * 2] = i / ARM_NR * 2; uv[k * 2 + 1] = j / ARM_NS * 6; }
  for (let j = 0; j < ARM_NS; j++) for (let i = 0; i < ARM_NR; i++) { const a = j * ARM_NR + i, b = j * ARM_NR + (i + 1) % ARM_NR, c = a + ARM_NR, d = b + ARM_NR; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  // 手: 平たい手のひらと、4本の指
  const hand = new THREE.Group(), palm = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10), mat); palm.scale.set(1.15, 0.5, 1.2); palm.castShadow = true; hand.add(palm);
  const fg = new THREE.LatheGeometry([[0, -0.14], [0.1, -0.11], [0.165, -0.02], [0.17, 0.12], [0.14, 0.42], [0.09, 0.7], [0.035, 0.9], [0, 0.97]].map(p => new THREE.Vector2(p[0], p[1])), 12); fg.rotateX(Math.PI / 2);   // 根もとが丸い指（先は、とがる）
  const fingers = [-1.5, -0.5, 0.5, 1.5].map(i => { const piv = new THREE.Group(); piv.position.set(i * 0.24, 0, 0.3); piv.rotation.y = i * 0.2; const m = new THREE.Mesh(fg, mat); m.castShadow = true; piv.add(m); hand.add(piv); return piv; });
  hand.visible = false; scene.add(hand);
  return { side, mesh, geo, pos, hand, fingers, k: 0 };
}
const AB = new THREE.Vector3(), AC = new THREE.Vector3(), AT = new THREE.Vector3(), AP = new THREE.Vector3(), AQ = new THREE.Vector3(), ATan = new THREE.Vector3(), ASide = new THREE.Vector3(), AUp = new THREE.Vector3();
// 腕を、1コマぶん動かす
function moveArms(dt, dng) {
  const f = fu, t = f.t, hz = -S.z, fz = f.g.position.z, loom = S.mode === 'title' || S.mode === 'intro';
  const show = !f.rest && !S.flip && !(Math.max(S.gridK, S.playK || 0) > 0.1 && S.mode === 'play') && (loom || S.mode === 'play' || S.mode === 'micro' || (S.mode === 'fall' && S.fallT < 0.55));
  const want = S.mode === 'fall' ? 1.25 : S.stumble > 0 || S.mode === 'micro' ? 1 : S.alarm > 0 || S.dawn > 0 ? 0 : clamp((dng - 0.3) / 0.6, 0, 1);
  for (const a of f.arms) {
    a.k += (want - a.k) * Math.min(1, dt * (want > a.k ? 5 : 2.2));
    const vis = show && (loom || a.k > 0.02) && (!MON[roomId] || MON[roomId].arms); a.mesh.visible = a.hand.visible = vis; if (!vis) continue;
    const sd = a.side, k = Math.min(a.k, 1), sway = Math.sin(t * 2.3 + sd * 1.7);
    AB.set((loom ? 0 : S.x * 0.6) + sd * 2.3, 1.2, fz + 0.9);   // つけ根も主人公の道に寄せる（腕が、主人公の前を横切らないように）
    if (loom) { AT.set(sd * (2.7 + 0.2 * sway), 2.9 + 0.3 * Math.sin(t * 1.6 + sd), fz - 2.6); AC.set(sd * 3.4, 4.6, fz - 0.4); }   // かまえて、おおいかぶさる
    else if (S.mode === 'fall') {   // つかまえる: うしろから両手がのびて、主人公を両わきからつかみ、口の中へ引きこむ
      const g = smooth(S.fallT / 0.2), dn = smooth((S.fallT - 0.34) / 0.2), hx = hero ? hero.position.x : S.x, hy = hero ? hero.position.y : 0, hzz = hero ? hero.position.z : hz;
      AB.set(hx + sd * 2.1, 1.2, hzz + 2.8); AT.set(hx + sd * lerp(1.9, 0.6, g), hy + lerp(2.4, 1.05, g), hzz + lerp(1.6, 0.3, g)); AC.set(hx + sd * 2.7, 3.9 - dn * 1.2, hzz + 1.7);
    } else {
      const off = Math.min(lerp(camDist0 + 3, 1.0, k) - (a.k > 1 ? (a.k - 1) * 3 : 0), S.gap + 0.4);
      AT.set(S.x + sd * lerp(2.6, 1.4, k) + sway * 0.18, 1.45 + S.y * 0.7 + 0.3 * Math.sin(t * 3.1 + sd * 2) + 0.5 * (1 - k), hz + off);
      AT.x = clamp(AT.x, -2.95, 2.95);
      AC.set((AB.x + AT.x) / 2 + sd * 0.8, 2.9 + 0.5 * k, (AB.z + AT.z) / 2);
    }
    for (let j = 0; j <= ARM_NS; j++) {
      const u = j / ARM_NS, v = 1 - u;
      AP.set(v * v * AB.x + 2 * v * u * AC.x + u * u * AT.x, v * v * AB.y + 2 * v * u * AC.y + u * u * AT.y, v * v * AB.z + 2 * v * u * AC.z + u * u * AT.z);
      if (!loom && S.mode !== 'fall') AP.x = clamp(AP.x, -2.95, 2.95);   // 両わきの壁にめりこんで、腕が切れて見えないように
      ATan.set(2 * v * (AC.x - AB.x) + 2 * u * (AT.x - AC.x), 2 * v * (AC.y - AB.y) + 2 * u * (AT.y - AC.y), 2 * v * (AC.z - AB.z) + 2 * u * (AT.z - AC.z)).normalize();
      ASide.set(ATan.z, 0, -ATan.x).normalize(); AUp.crossVectors(ATan, ASide);
      const r = lerp(0.72, 0.27, u) * (1 + 0.08 * Math.sin(u * 14 - t * 6));   // 布が波打つ
      for (let i = 0; i < ARM_NR; i++) { const an = i / ARM_NR * TAU, cx = Math.cos(an) * r, cy = Math.sin(an) * r * 0.55, q = (j * ARM_NR + i) * 3; a.pos[q] = AP.x + ASide.x * cx + AUp.x * cy; a.pos[q + 1] = AP.y + ASide.y * cx + AUp.y * cy; a.pos[q + 2] = AP.z + ASide.z * cx + AUp.z * cy; }
    }
    a.geo.attributes.position.needsUpdate = true; a.geo.computeVertexNormals();
    a.hand.position.copy(AT); AQ.copy(AT).add(ATan); a.hand.lookAt(AQ);
    a.fingers.forEach((p, i) => { p.rotation.x = 0.25 + (0.3 + 0.45 * k) * (0.5 + 0.5 * Math.sin(t * 5.5 + i * 0.9 + sd)); });
  }
  // ---- きば（布団の口）: 上は、めくれたふちからぶら下がる。下は、敷布団のふちから生える ----
  const op = f.rest ? 0 : clamp(f.open, 0, 1), chew = 0.85 + 0.15 * Math.sin(t * 7);
  const opL = op * (1 - clamp(f.low / 0.6, 0, 1));   // 下のきば: 追いかける視点では、低い布団がかぶさるので出さない（突き抜けて見える）
  const NA = f.geo.attributes.normal.array, sgn = NA[((FNZ >> 1) * (FNX + 1) + (FNX >> 1)) * 3 + 1] > 0 ? 1 : -1;   // 布団の表が、どちら向きか
  for (let n = 0; n < FANGS; n++) {
    const u = 0.12 + 0.76 * n / (FANGS - 1), i = Math.round(u * FNX), q = (FANG_ROW * (FNX + 1) + i) * 3, sz = FANG_SIZE[n], ctr = 1 - Math.abs(u - 0.5) * 1.2;
    // 上のきば: 布団の裏から、裏の向きに生える（根もとは歯ぐきの中。表には出ない）
    // 上のきば: 根もとは、布団の裏の歯ぐきの中（歯ぐきより細いので、どの向きでも外に出ない）。先は、ほぼ真下へ
    RN.set(NA[q], NA[q + 1], NA[q + 2]).multiplyScalar(-sgn); FP.set(f.pos[q], f.pos[q + 1], f.pos[q + 2]).addScaledVector(RN, 0.19);
    RN.multiplyScalar(0.3); RN.y -= 1; RN.z -= 0.12; RN.x += (n % 2 ? 1 : -1) * 0.1; RN.normalize(); FQ.setFromUnitVectors(DOWN, RN);
    FM.compose(FP, FQ, FS.set(0.28 * sz * op, (0.3 + 0.7 * ctr) * 1.4 * sz * op * chew + 0.001, 0.28 * sz * op + 0.001)); f.teeth.setMatrixAt(n, FM);
    FE.set(Math.PI - 0.2, 0, (n % 2 ? -1 : 1) * 0.12); FQ.setFromEuler(FE);
    FM.compose(FP.set((u - 0.5) * (FW - 0.9) + 0.14, 0.4, 0.54), FQ, FS.set(0.27 * sz * opL + 0.0001, (0.3 + 0.7 * ctr) * 0.7 * FANG_SIZE[(n + 5) % FANGS] * opL * chew + 0.0001, 0.27 * sz * opL + 0.0001)); f.teeth.setMatrixAt(FANGS + n, FM);
  }
  f.gum.mesh.visible = op > 0.03;
  if (f.gum.mesh.visible) shapeRim(f.gum, f, FANG_ROW, 0.19, 0, u => 0.17 * Math.min(1, op * 1.6) * smooth(clamp(Math.min(u - 0.06, 0.94 - u) / 0.06, 0, 1)) + 0.001, sgn);
  shapeRim(f.hem, f, 0, 0.075, 0.06, u => 0.092, sgn);
  f.gumLow.visible = opL > 0.03; f.gumLow.scale.set(1, Math.min(1, opL * 1.6), 1);
  f.teeth.instanceMatrix.needsUpdate = true; f.teeth.visible = op > 0.03;
  // ---- 舌: 奥から前へ。先は丸く、少しそり上がって、うねる
  f.tongue.visible = op > 0.2 && f.low < 0.4;
  if (f.tongue.visible) {
    const tp = f.tongue.geometry.attributes.position, z0 = 3.0, z1 = 0.95 - 0.25 * Math.sin(t * 1.7);
    for (let j = 0; j <= TGZ; j++) for (let i = 0; i <= TGX; i++) {
      const v = j / TGZ, u = i / TGX * 2 - 1, w = 1.25 * (1 - 0.3 * v) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 7))) * op;
      tp.setXYZ(j * (TGX + 1) + i, u * w + 0.25 * Math.sin(t * 1.3 + v * 3) * v, 0.5 + 0.3 * (1 - u * u) - 0.09 * Math.exp(-u * u * 30) + 0.1 * Math.sin(v * 8 - t * 5) * v + 0.55 * Math.pow(v, 3) * (0.6 + 0.4 * Math.sin(t * 2.1)), lerp(z0, z1, v));
    }
    tp.needsUpdate = true; f.tongue.geometry.computeVertexNormals();
  }
  // ---- カメラの前のあご: 近いほど、上と下からきばがせまる。ぶつかると、がぶりと閉じかける ----
  const inPlay = S.mode === 'play' && !S.flip && S.dawn <= 0 && S.alarm <= 0 && S.camK < 0.2;
  const wantBite = !inPlay ? 0 : smooth(clamp((dng - 0.5) / 0.5, 0, 1)) * 0.2 + (S.stumble > 0 ? 0.16 : 0);
  f.bite += (wantBite - f.bite) * Math.min(1, dt * (wantBite > f.bite ? 9 : 3.5));
  f.jaw.visible = f.bite > 0.004;
  if (f.jaw.visible) {
    const d = 1.2, hh = Math.tan(camera.fov * Math.PI / 360) * d, hw = hh * camera.aspect, L = hh * 0.34, e = f.bite * (1 + 0.1 * Math.sin(t * 9));
    f.jaw.position.set(0, 0, -d);
    for (const J of f.jaws) {
      const base = (1 - e * (J.up > 0 ? 1 : 0.8)) * (hh + L + 0.02);
      J.gum.scale.set(hw * 2.6, hh, 1); J.gum.position.set(0, J.up * (base + hh * 0.5 - 0.01), 0);
      J.fangs.forEach((m, n) => {
        const u = n / (JAWN - 1) * 2 - 1, sz = FANG_SIZE[(n * 3 + (J.up > 0 ? 0 : 4)) % FANGS];
        m.position.set(u * hw * 1.02 + (J.up > 0 ? 0 : hw * 0.11), J.up * (base - L * 0.35 * u * u), 0);   // はしのきばほど、中へせり出す（口の形）
        m.rotation.set(0, 0, (J.up > 0 ? 0 : Math.PI) + u * -0.22 * J.up); m.scale.set(hw * 0.3 * (0.7 + 0.3 * sz), L * sz, 0.02);
      });
    }
  }
  // 目: ときどき、ゆっくりまばたき。近いほど、明るく
  f.blink -= dt; if (f.blink < -0.16) f.blink = 2.2 + Math.random() * 3.5;
  const lid = f.blink < 0 ? 0.12 : 1, glow = f.rest ? 0 : (0.45 + 0.55 * Math.max(f.open, dng)) * (S.mode === 'fall' && S.fallT > 0.5 ? 0 : 1);
  // 目は、うしろで高く立ち上がった波の表に付ける（めくれた口の上）。いつも、こちらを見ている
  // カメラから見て、いちばん上に見える列（りんかく）の、少し手前に置く。どの視点でも、ふちに隠れない
  f.g.updateMatrixWorld(); const cl = f.g.worldToLocal(FP.copy(camera.position)); let ej = 2, top = -1e9; const mid = FNX >> 1, cz = cl.z, cy = cl.y;
  for (let j = 1; j < FNZ; j++) { const q = (j * (FNX + 1) + mid) * 3, a = (f.pos[q + 1] - cy) / Math.max(0.5, Math.abs(f.pos[q + 2] - cz)); if (a > top) { top = a; ej = j; } }
  ej = Math.max(1, ej - (S.flip === 1 ? 6 : cz < 0 ? 3 : 2));
  for (const e of f.eyes) {
    const sx = e.scale.x < 0 ? -1 : 1, q = (ej * (FNX + 1) + Math.round((0.5 + sx * 0.17) * FNX)) * 3;
    e.visible = glow > 0.01; e.position.set(f.pos[q], f.pos[q + 1], f.pos[q + 2] - 0.3); e.quaternion.copy(f.g.quaternion).invert().multiply(camera.quaternion);
    e.scale.set(sx * (1 + 0.25 * dng), lid * (1 + 0.25 * dng), 1); e.material.opacity = glow;
  }
}
// 布団の形を、1コマぶん作る。open = 前のふちのめくれ（0〜1）、rest = 1 で、ただの大きな布団として横になる
function shapeFuton(dt) {
  const f = fu; f.t += dt;
  const t = f.t, open = f.open, rest = f.rest, crest = lerp(f.crest, 0.62, rest), pos = f.pos, spa = roomId === 'spa' ? 0.25 * Math.sin(t * 1.25) : 0;
  // low = カメラの下をくぐる「舌」の長さ（追いかける視点では、低い布がカメラの下を通って前へのび、うしろで高い波になる）
  const low = f.low, lowK = clamp(low / 1.5, 0, 1), hT = 0.8, lift = lerp(1.5, 0.3, lowK), liftE = lerp(0.9, 1.9, lowK);
  f.hx = (f.hx || 0) + ((rest || S.mode === 'title' || S.mode === 'intro' ? 0 : S.x) - (f.hx || 0)) * Math.min(1, dt * 7); const hx = clamp(f.hx, -1.7, 1.7) * lowK;   // 口のくぼみは、主人公のいる道についてくる（主人公が、ふちに埋もれない）
  for (let j = 0; j <= FNZ; j++) {
    const zl = Math.pow(j / FNZ, 1.5) * FD, q = 1 - clamp(zl / 1.9, 0, 1), s = clamp((zl - low) / 2.6, 0, 1);
    for (let i = 0; i <= FNX; i++) {
      const u = i / FNX, x = (u - 0.5) * FW, e = x > hx ? (x - hx) / (FW / 2 - hx) : (hx - x) / (FW / 2 + hx), k = (j * (FNX + 1) + i) * 3;
      const edge = Math.pow(clamp((1 - Math.abs(u - 0.5) * 2) * 4.5, 0, 1), 0.6);
      let body = lerp(low > 0.01 ? hT : crest + spa, crest + spa, smooth(s));
      if (zl > low + 2.6) body = lerp(1.25 + spa, crest + spa, Math.exp(-(zl - low - 2.6) / 1.7));
      let y = open * q * q * (lift + liftE * e * e * (lowK ? e : 1)) + body * (1 - q * q) * lerp(0.42 + 0.58 * edge, 1, open * q);
      const rip = (1 - rest) * (0.17 * Math.sin(zl * 1.5 - t * 7.5 + x * 0.5) + 0.1 * Math.sin(x * 2.6 + t * 3.1 + zl * 0.7)) * (0.35 + 0.65 * (1 - q)) * (zl < low + 1 ? 0.6 : 1);
      y = Math.max(0.42 + 0.03 * Math.sin(x * 3 + zl), y + rip * (0.4 + 0.6 * edge));
      if (rest) y = lerp(y, 0.46 + 0.12 * edge * Math.abs(Math.sin(u * Math.PI * 6) * Math.sin(zl * 1.7)) + 0.6 * Math.exp(-(x * x) / 0.3) * smooth((zl - 0.62) / 0.3) * (1 - smooth((zl - 1.95) / 0.5)), rest);
      const zo = -(1 - rest) * q * Math.sqrt(q) * (0.35 + 1.5 * open + f.lunge * 1.4) * (1 + 0.9 * e * e) + (rest ? 0.55 * rest : 0);
      pos[k] = x * (1 + 0.04 * Math.sin(t * 2.3 + zl)); pos[k + 1] = y; pos[k + 2] = zl + zo;
    }
  }
  f.geo.attributes.position.needsUpdate = true; f.geo.computeVertexNormals();
  const pj = Math.min(FNZ, Math.round(FNZ * Math.pow(clamp((3.0 + low) / FD, 0, 1), 1 / 1.5))), py = pos[(pj * (FNX + 1) + (FNX >> 1)) * 3 + 1];   // まくらの下の、布団の表の高さ
  f.pillow.position.set(rest ? 0 : Math.sin(t * 1.7) * 0.25, rest ? 0.42 : py + 0.2 + Math.sin(t * 5) * 0.06, rest ? 0.4 : 3.0 + low); f.pillow.scale.set(rest ? 0.8 : 1.25, rest ? 0.45 : 1.25, rest ? 0.9 : 1.25); f.pillow.rotation.set(rest ? 0 : -0.25 + Math.sin(t * 5 + 1) * 0.08, 0, rest ? 0 : Math.sin(t * 2.4) * 0.12);
  f.kota.position.set(0, crest + 0.1, 5.2 + low); f.kota.rotation.z = Math.sin(t * 3) * 0.06;
  f.dark.position.z = 3.3 + low; f.core.position.z = 3.2 + low; f.dark.visible = f.core.visible = !rest; f.core.material.opacity = (0.35 + 0.6 * open) * (S.mode === 'fall' ? 0.4 : 1); f.core.scale.setScalar(0.9 + open * 0.5 + Math.sin(t * 4) * 0.05);
}
function applySkins(over) {   // over = { wear / futon / eye: id }。着せかえの画面で、まだ持っていない物を、ためしに見る時だけ渡す
  if (!hero || !fu) return;
  const sel = key => { const list = window.SKINS[key]; return (over && over[key] !== undefined && list.find(s => s.id === over[key])) || list.find(s => s.id === save[key] && skinOpen(s)) || list[0]; };
  const w = sel('wear'), f = sel('futon'), ey = sel('eye'); wearNow = w;
  const cloth = (c, hex) => { c.setHex(hex).multiplyScalar(1.7); const m = Math.max(c.r, c.g, c.b); if (m > 1) c.multiplyScalar(1 / m); };   // 白い服が、まぶしく光らないように
  if (!HM.skin) hero.traverse(o => { if (o.isMesh) { const n = o.material.name; if (n === 'hero_skin') HM.skin = o.material; if (n === 'hero_shirt') HM.shirt = o.material; if (n === 'hero_pants') HM.pants = o.material; if (n === 'hero_coat') HM.coat = o.material; } });
  if (w.metal) HM.shirt.color.setHex(w.shirt); else cloth(HM.shirt.color, w.shirt);
  HM.shirt.metalness = w.metal ? 1 : 0; HM.shirt.roughness = w.metal ? 0.3 : 0.9; cloth(HM.pants.color, w.pants);
  // 迷彩がら・大会の姿（肌）
  if (HM.map0 === undefined) HM.map0 = HM.shirt.map;
  const wantMap = w.camo ? camoTex() : w.skin ? HM.skin.map : HM.map0; if (HM.shirt.map !== wantMap) { HM.shirt.map = wantMap; HM.shirt.needsUpdate = true; }
  if (w.camo) HM.shirt.color.setHex(0xffffff); if (w.skin) { HM.shirt.color.copy(HM.skin.color); HM.shirt.roughness = 0.5; }
  if (HM.coat) { HM.coat.color.copy(HM.shirt.color); HM.coat.side = THREE.DoubleSide; }
  hero.traverse(o => {
    if (!o.isMesh) return;
    if (/^sleeve/.test(o.name)) o.visible = !w.bare && !w.long;
    if (/^lsleeve/.test(o.name)) o.visible = !!w.long;     // 長そで
    if (/^lpants/.test(o.name)) o.visible = !!w.legs;      // 長ズボン
    if (/^acc_/.test(o.name)) o.visible = !!(w.acc && w.acc.includes(o.name.split('_')[1]));
    if (o.name === 'acc_jacket_tie') { if (w.noTie) o.visible = false; else if (w.tie) { if (!o.userData.own) { o.material = o.material.clone(); o.userData.own = 1; } o.material.color.setHex(w.tie); } }
    if (o.name === 'acc_jacket_shirt') { if (!o.userData.own) { o.material = o.material.clone(); o.userData.own = 1; o.userData.c = o.material.color.getHex(); } o.material.color.setHex(w.inner === undefined ? o.userData.c : w.inner); }
  });
  for (const e of fu.eyes) e.material.color.setHex(ey.color);
  if (fu.skinId === f.id) return; fu.skinId = f.id;   // 布団の柄は、変わった時だけ描き直す
  const [t, tb] = quiltTex(f); if (fu.mat.map) { fu.mat.map.dispose(); fu.mat.bumpMap.dispose(); }
  fu.armMat.color.set(f.cover).multiplyScalar(0.9); fu.armMat.metalness = f.metal ? 0.5 : 0; fu.armMat.roughness = f.metal ? 0.5 : 0.9; fu.armMat.userData.c0 = fu.armMat.color.clone(); fu.armMat.userData.m0 = fu.armMat.metalness; fu.armMat.userData.r0 = fu.armMat.roughness; tintArms();
  fu.mat.map = t; fu.mat.bumpMap = tb; fu.mat.metalness = f.metal ? 0.5 : 0; fu.mat.roughness = f.metal ? 0.5 : 0.86; fu.mat.needsUpdate = true;
}
addEventListener('gh-member', () => { applySkins(); if (window.UI) window.UI.refresh(); });
const HM = {};
// その着せかえが、今使えるか（月額の段。称号でもらう衣装は、その称号を持っているか、ごはんプラン）
const giftOn = () => { try { return !!(window.ghMember && window.ghMember.gift && window.ghMember.gift()); } catch (e) { return false; } };   // イベントで応援してくれた人のお礼
function skinOpen(s) { const lv = memberLv(); if (s.gift) return lv >= 1 || giftOn(); return (s.m || 0) <= lv && (!s.rank || !!(save.ranks && save.ranks[s.rank]) || lv >= 2); }
let roomId = 'washitsu';
function setRoom(id, force) {   // force = 持っていない相手を、見本として出す時
  const r = window.ROOMS.find(x => x.id === id && (force || x.m <= memberLv())) || window.ROOMS[0];
  roomId = r.id; if (fu) { fu.kota.visible = false; fu.pillow.visible = true; }
  warm.color.setHex(roomId === 'spa' ? 0xe0c8ff : roomId === 'umou' ? 0xfff0d8 : roomId === 'chair' ? 0xffb0a0 : roomId === 'yuge' ? 0xcfe0f0 : roomId === 'don' ? 0xff6a3a : 0xffa24a);
  S.monT = undefined; S.grab = null; S.steam = 0; if (fu && window.UI && window.UI.applySkin) { } tintArms();
}

// ================================================================ 乗り物の専用コース（乗ると、道そのものが夜空へ飛び出す）
// zabu = 座布団で下る水のすべり台／bike = 左右のかべを横向きに走る筒／board = 空の長い階段の、手すりの上／rocket = 雲の上を飛ぶ（道はない）
// k = 道の横の位置を、まるい断面の角度に直す数。R = まるさ。X = 断面のはし。A・N = 左右のうねり。D = 下る高さ。B・BN = 上下の波
const CRS = {
  zabu: { k: 0.4, R: 2.6, X: 3.1, A: 4.6, N: 2, D: 24, B: 0, BN: 0 },
  bike: { k: Math.PI / 4.2, R: 3.1, X: 3.05, A: 3.2, N: 1.5, D: -5, B: 0, BN: 0 },
  board: { k: 0.01, R: 100, X: 2.95, A: 7, N: 1.5, D: 26, B: 0, BN: 0 },
  rocket: { k: 0.01, R: 100, X: 3, A: 3, N: 1, D: 0, B: 0, BN: 0 },
  plane: { k: 0.01, R: 100, X: 3, A: 5, N: 1, D: 0, B: 0, BN: 0 },     // 設計図の紙飛行機（おやつ）。中身は rides.js
  gita: { k: 0.01, R: 100, X: 3, A: 4, N: 1.5, D: -9, B: 1.1, BN: 2 },   // 巨大ギターの弦わたり（ごはん）。空へのぼっていく
};
const crsE = new THREE.Euler(), CU = { uS0: { value: 0 }, uS1: { value: 1 }, uA: { value: 0 }, uN: { value: 0 }, uD: { value: 0 }, uB: { value: 0 }, uBN: { value: 0 }, uL0: { value: 0 }, uH0: { value: 0 } };
const crsT = s => clamp((s - crs.s0) / (crs.s1 - crs.s0), 0, 1), crsW = t => smooth(t / 0.18) * smooth((1 - t) / 0.18);
const crsLat = s => { const t = crsT(s), d = CRS[crs.kind]; return d.A * Math.sin(t * d.N * TAU) * crsW(t); };
const crsH = s => { const t = crsT(s), d = CRS[crs.kind]; return -d.D * smooth(t) + d.B * Math.sin(t * d.BN * TAU) * crsW(t); };
// 断面: 道の横の位置 x と、まるまり具合 w（0 = 平ら）から、立体の位置とかたむき
const PR = { x: 0, y: 0, r: 0 };
function crsProf(d, x, w) { const a = x * d.k; PR.x = lerp(x, d.R * Math.sin(a), w); PR.y = d.R * (1 - Math.cos(a)) * w; PR.r = a * w; return PR; }
const onCrs = s => !!crs && s > crs.s0 && s < crs.s1;
function crsMap(p) { const s = -p.z; if (!onCrs(s)) return 0; const y = p.y; crsProf(CRS[crs.kind], p.x, smooth((s - crs.s0) / 9) * smooth((crs.s1 - s) / 9)); p.x = PR.x - Math.sin(PR.r) * y; p.y = PR.y + Math.cos(PR.r) * y; return PR.r; }
const crsHook = sh => {
  Object.assign(sh.uniforms, CU);
  sh.vertexShader = `uniform float uS0,uS1,uA,uN,uD,uB,uBN,uL0,uH0;
vec2 crsF(float s){ float t = clamp((s-uS0)/(uS1-uS0),0.,1.); float w = smoothstep(0.,.18,t)*smoothstep(0.,.18,1.-t); return vec2(uA*sin(t*uN*6.2831853)*w, -uD*smoothstep(0.,1.,t)+uB*sin(t*uBN*6.2831853)*w); }
` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float s = -(modelMatrix * vec4(transformed, 1.0)).z; transformed.xy += crsF(s) - vec2(uL0, uH0); }');
};
const crsM = {}, crsProtos = {};
let RIDES = null; const isRide = k => k === 'plane' || k === 'gita';
function crsMats() {
  if (crsM.zabu) return;
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mk = o => { const m = new THREE.MeshStandardMaterial(o); m.onBeforeCompile = crsHook; return m; };
  let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const water = cv(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0b4f8a'); gr.addColorStop(0.5, '#1c9fd0'); gr.addColorStop(1, '#0b4f8a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * h, l = 60 + R() * 200, a = 0.12 + R() * 0.5; g.strokeStyle = 'rgba(225,250,255,' + a + ')'; g.lineWidth = 1 + R() * 4; for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x, y + oy); g.bezierCurveTo(x + R() * 0 + 14, y + oy + l * 0.3, x - 14, y + oy + l * 0.7, x + 4, y + oy + l); g.stroke(); } }
    for (const x of [0, w]) { const e = g.createLinearGradient(x, 0, x ? x - 60 : 60, 0); e.addColorStop(0, 'rgba(240,252,255,0.95)'); e.addColorStop(1, 'rgba(240,252,255,0)'); g.fillStyle = e; g.fillRect(x ? x - 60 : 0, 0, 60, h); }
  });
  const track = cv(512, 512, (g, w, h) => {   // 自転車の筒: 3本の道と、進む向きの矢印
    g.fillStyle = '#1a1626'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const v = 20 + R() * 40 | 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 20) + ',0.5)'; g.fillRect(R() * w, R() * h, 2, 6); }
    for (const [u, c] of [[0.156, '#ff7a2a'], [0.5, '#ffd45a'], [0.844, '#ff7a2a']]) { const x = u * w; g.fillStyle = c; for (const y0 of [0, 256]) { g.beginPath(); g.moveTo(x, y0 + 40); g.lineTo(x + 46, y0 + 120); g.lineTo(x + 46, y0 + 170); g.lineTo(x, y0 + 90); g.lineTo(x - 46, y0 + 170); g.lineTo(x - 46, y0 + 120); g.fill(); } }
    for (const u of [0.33, 0.67]) { g.fillStyle = '#f4f0ff'; for (let y = 0; y < h; y += 64) g.fillRect(u * w - 4, y, 8, 38); }
  });
  const ramp = cv(512, 512, (g, w, h) => {   // スケートボードの道: 市松と、色の帯
    g.fillStyle = '#4a2a8a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) { g.fillStyle = 'rgba(20,8,50,0.45)'; g.fillRect(i * 64, j * 64, 64, 64); }
    for (const [x, c] of [[0, '#ffd45a'], [26, '#ff5aa0'], [52, '#4ad8ff']]) { g.fillStyle = c; g.fillRect(x, 0, 18, h); g.fillRect(w - x - 18, 0, 18, h); }
    g.fillStyle = 'rgba(255,255,255,0.75)'; for (let y = 0; y < h; y += 128) g.fillRect(w / 2 - 5, y, 10, 70);
  });
  const surf = (map, rough, em) => mk({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: em, roughness: rough, metalness: 0.1, side: THREE.DoubleSide });
  crsM.step = mk({ color: 0x6a5a86, roughness: 0.8, emissive: 0x1a1238, emissiveIntensity: 0.8 }); crsM.edge = mk({ color: 0xffd9a0, roughness: 0.5, emissive: 0xff9a3a, emissiveIntensity: 0.9 }); crsM.puff = mk({ color: 0xb9c0f0, roughness: 1, emissive: 0x3a428a, emissiveIntensity: 0.7 }); crsM.star = mk({ color: 0x000000, emissive: 0xffeaa0, emissiveIntensity: 2 });
  crsM.water = water; crsM.zabu = surf(water, 0.42, 0.34); crsM.bike = surf(track, 0.6, 0.3); crsM.board = surf(ramp, 0.35, 0.45);
  crsM.gold = mk({ color: 0xe0a62c, roughness: 0.28, metalness: 0.85, emissive: 0x6a4206, emissiveIntensity: 0.8 }); crsM.red = mk({ color: 0xc02a1c, roughness: 0.4, emissive: 0x4a0a04, emissiveIntensity: 0.8 });
  crsM.neon = mk({ color: 0x000000, emissive: 0xff7a2a, emissiveIntensity: 1.9 }); crsM.pink = mk({ color: 0x000000, emissive: 0xff5aa0, emissiveIntensity: 1.6 }); crsM.paper = mk({ color: 0xffd9a0, emissive: 0xffa540, emissiveIntensity: 1.5 });
  crsM.cloud = mk({ color: 0x5a6aa8, roughness: 1, emissive: 0x1c2450, emissiveIntensity: 0.9 }); crsM.wall = mk({ color: 0x3a2a20, roughness: 0.9 });
  RIDES.mats(mk);
}
function crsProto(kind, part) {
  const key = kind + part + (biome.indoor ? 'i' : ''); if (crsProtos[key]) return crsProtos[key];
  crsMats(); const d = CRS[kind], L = CHUNK, wAt = z => part === 'in' ? smooth(z / 9) : part === 'out' ? smooth((L - z) / 9) : 1, parts = new Map(), put = (mat, g) => { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(g); };
  // 断面を、奥へ掃いた面
  const grid = (nu, nv, f) => { const g = new THREE.BufferGeometry(), p = [], uv = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); p.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); if (i < nu && j < nv) { const k = j * (nu + 1) + i; ix.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  if (kind === 'zabu' || kind === 'bike') put(crsM[kind], grid(28, 24, (u, v) => { const z = v * L, q = crsProf(d, (u * 2 - 1) * d.X, wAt(z)); return [q.x, q.y + 0.01, -z, u, v * 2]; }));
  const rail = (mat, x, r, up = 0) => put(mat, grid(8, 24, (u, v) => { const z = v * L, q = crsProf(d, x, wAt(z)), a = u * TAU; return [q.x + Math.cos(a) * r, q.y + up + Math.sin(a) * r, -z, u, v]; }));
  const rib = (mat, z, r) => put(mat, grid(32, 6, (u, v) => { const q = crsProf(d, (u * 2 - 1) * d.X, wAt(z)), a = v * TAU, o = -r + Math.cos(a) * r; return [q.x - Math.sin(q.r) * o, q.y + Math.cos(q.r) * o, -z + Math.sin(a) * r, u, v]; }));
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; }, lamps = [];
  if (kind === 'zabu') {
    for (const sx of [-1, 1]) { rail(crsM.red, sx * d.X, 0.17); rail(crsM.gold, sx * d.X, 0.07, 0.2); }
    for (const z of [4, 12]) { rib(crsM.red, z, 0.14); for (const sx of [-1, 1]) { put(crsM.red, at(new THREE.CylinderGeometry(0.16, 0.24, 16, 8), sx * 2.6, -7.2, -z)); put(crsM.gold, at(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), sx * 2.95, 2.4, -z)); put(crsM.paper, at(new THREE.SphereGeometry(0.34, 12, 9), sx * 2.95, 3.3, -z)); } }
    if (part === 'mid') { const g = new THREE.TorusGeometry(4.3, 0.2, 8, 30, Math.PI); put(crsM.red, at(g, 0, 1.6, -8)); put(crsM.gold, at(new THREE.TorusGeometry(4.0, 0.06, 6, 30, Math.PI), 0, 1.6, -8)); }
  } else if (kind === 'bike') {
    for (const sx of [-1, 1]) rail(crsM.neon, sx * d.X, 0.1);
    for (const z of [2, 6, 10, 14]) rib(z % 4 === 2 && z % 8 === 2 ? crsM.neon : crsM.gold, z, 0.12);
  } else if (kind === 'rocket') {   // 雲の柱と、星
    let q = part === 'mid' ? 21 : 33; const U = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 12; i++) { const sx = i % 2 ? 1 : -1, r = 1.4 + U() * 2.2, x = sx * (7 + U() * 16), y = -3 + U() * 12, z = -U() * L; for (let j = 0; j < 4; j++) { const g = new THREE.SphereGeometry(r * (0.6 + U() * 0.5), 12, 9); g.scale(1.5, 0.7, 1.2); put(crsM.puff, at(g, x + (j - 1.5) * r * 0.9, y + (U() - 0.5) * r * 0.6, z + (U() - 0.5) * r)); } }
    for (let i = 0; i < 26; i++) { const g = new THREE.OctahedronGeometry(0.1 + U() * 0.16, 0).toNonIndexed(), sx = U() < 0.5 ? -1 : 1; put(crsM.star, at(g, sx * (5 + U() * 26), -4 + U() * 20, -U() * L)); }
  } else if (isRide(kind)) RIDES.chunk(kind, part, { put, rail, L });
  else {
    // 長い階段と、まん中の手すり
    rail(crsM.gold, 0, 0.12, -0.12); rail(crsM.pink, 0, 0.035, 0.012);
    for (let z = 0.4; z < L; z += 0.8) { put(crsM.step, at(new THREE.BoxGeometry(6.4, 0.34, 0.8), 0, -1.42 - (z % 1.6 < 0.8 ? 0 : 0.1), -z)); put(crsM.edge, at(new THREE.BoxGeometry(6.4, 0.05, 0.07), 0, -1.24 - (z % 1.6 < 0.8 ? 0 : 0.1), -z + 0.4)); }
    for (const z of [2, 6, 10, 14]) { put(crsM.gold, at(new THREE.CylinderGeometry(0.06, 0.08, 1.2, 10), 0, -0.75, -z)); put(crsM.gold, at(new THREE.SphereGeometry(0.13, 10, 8), 0, -0.2, -z)); }
    for (const sx of [-1, 1]) { rail(crsM.gold, sx * 3.25, 0.09, -0.35); for (const z of [1, 3, 5, 7, 9, 11, 13, 15]) put(crsM.gold, at(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), sx * 3.25, -0.85, -z)); }
    for (const z of [4, 12]) { for (const sx of [-1, 1]) { put(crsM.gold, at(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 6), sx * 3.1, 3.0, -z)); put(crsM.pink, at(new THREE.OctahedronGeometry(0.42, 0).toNonIndexed(), sx * 3.1, 5.5, -z)); } }
  }
  for (const z of [4, 12]) lamps.push([0, 3.4, -z, kind === 'zabu' ? 0x9fdcff : kind === 'bike' ? 0xffa050 : kind === 'plane' ? 0xa8d8ff : kind === 'gita' ? 0xffd8a0 : 0xff9ad8, kind === 'board' ? 1.1 : 0.55]);
  // 下に広がる雲の海
  let sd = part === 'mid' ? 5 : part === 'in' ? 9 : 13; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  if (kind !== 'plane') for (let i = 0; i < 15; i++) { const g = new THREE.SphereGeometry(1, 10, 7); g.scale(5 + R() * 7, 1.6 + R() * 2, 4 + R() * 5); put(crsM.cloud, at(g, (R() - 0.5) * 80, -11 - R() * 6, -R() * L)); }
  // 屋内から飛び出す所・もどる所の、建物の正面
  if (biome.indoor && part !== 'mid') { const z = part === 'in' ? 0.12 : -L - 0.12; for (const sx of [-1, 1]) put(crsM.wall, at(new THREE.BoxGeometry(9, 9, 0.2), sx * (HALF + 0.2 + 4.5), 4, z)); put(crsM.wall, at(new THREE.BoxGeometry(HALF * 2 + 18.4, 3, 0.2), 0, 7.7, z)); put(crsM.red, at(new THREE.BoxGeometry(HALF * 2 + 20, 0.3, 1.4), 0, 9.3, z)); }
  const grp = new THREE.Group(); for (const [mat, list] of parts) { const m = new THREE.Mesh(mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g), false), mat); m.frustumCulled = false; m.receiveShadow = !/cloud/.test(mat === crsM.cloud ? 'cloud' : ''); grp.add(m); }
  grp.userData = { lamps, crs: true, segs: null }; return crsProtos[key] = grp;
}
let giants = null;
function setCourse(kind, c0, n) {
  crsMats(); crs = { kind, c0, c1: c0 + n, s0: c0 * CHUNK, s1: (c0 + n) * CHUNK }; const d = CRS[kind];
  Object.assign(CU.uS0, { value: crs.s0 }); CU.uS1.value = crs.s1; CU.uA.value = d.A; CU.uN.value = d.N; CU.uD.value = d.D; CU.uB.value = d.B; CU.uBN.value = d.BN;
  for (const [i, g] of chunks) if (i >= crs.c0 && i < crs.c1 && !g.userData.room) { scene.remove(g); chunkPool.get(g.userData.proto).push(g); chunks.delete(i); }
  placeChunks();
  // コースの両がわに、雲から生えた、とても大きな金の像
  if (statue) { if (!giants) { giants = new THREE.Group(); giants.userData.thing = true; for (const sx of [-1, 1]) { const m = statue.children[sx < 0 ? 0 : 1].children[0].clone(); m.scale.setScalar(9); m.position.set(sx * 15, -9, 0); m.rotation.y = Math.PI + sx * 0.45; giants.add(m); } scene.add(giants); } giants.position.set(0, 0, -(crs.s0 + (crs.s1 - crs.s0) * 0.62)); giants.visible = true; }
}
function clearCourse() { crs = null; for (const q of crsObjs) scene.remove(q.o); crsObjs = []; if (RIDES) RIDES.clear(); if (giants) giants.visible = false; }
// コースの上の、主人公と乗り物を、まるい道に沿わせる
const crsQ = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1);
function poseCourse(list) {
  if (!onCrs(S.z) || S.mode !== 'play') return; crsProf(CRS[crs.kind], S.x, smooth((S.z - crs.s0) / 9) * smooth((crs.s1 - S.z) / 9)); const c = Math.cos(PR.r), n = Math.sin(PR.r), px = PR.x, py = PR.y; crsQ.setFromAxisAngle(ZAX, PR.r);
  for (const o of list) if (o && o.visible) { const dx = o.position.x - S.x, dy = o.position.y; o.position.x = px + c * dx - n * dy; o.position.y = py + n * dx + c * dy; o.quaternion.premultiply(crsQ); }
}

// ================================================================ 主人公の顔の生中継（走っている間、すみの丸い窓に映す）
let wp = null; const wV = new THREE.Vector3(), wV2 = new THREE.Vector3();
function buildWipe() {
  hero.traverse(o => o.layers.enable(1)); scene.traverse(o => { if (o.isLight) o.layers.enable(1); });   // 明かりの数を変えない（変えると、絵の作り直しで止まる）
  const rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 }), cam = new THREE.PerspectiveCamera(19, 1, 0.1, 6); cam.layers.set(1);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { tex: { value: rt.texture }, dng: { value: 0 }, t: { value: 0 }, pw: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tex; uniform float dng, t, pw; varying vec2 vUv;
float h(float n){ return fract(sin(n * 91.7) * 4375.5); }
float drop(vec2 p, vec2 c, float r){ p -= c; p.y *= p.y > 0. ? .55 : 1.; return smoothstep(r, r * .7, length(p)); }
void main(){ vec2 p = vUv * 2. - 1.; float r = length(p); if (r > 1.) discard; float a = atan(p.y, p.x) / 6.2831853 + .5;
  vec3 c0 = mix(vec3(.05,.16,.5), vec3(.75,.03,.02), dng); c0 = mix(c0, vec3(.95,.55,.05), pw);
  float ray = step(.62, h(floor(a * 46.) + floor(t * 12.) * 7.)) * smoothstep(.35, 1., r); vec3 c = c0 * (.6 + .5 * (1. - r)) + ray * .55;
  vec4 f = texture2D(tex, vUv); c = mix(c, f.rgb / max(f.a, .001), f.a);
  float sw = smoothstep(.35, .75, dng); for (int i = 0; i < 3; i++) { float k = float(i), q = fract(t * 1.3 + k * .37); float m = drop(p, vec2(k < 1. ? -.52 : k < 2. ? .5 : .62, .62 - q * .7 - k * .08), .1) * sw * (1. - q); c = mix(c, vec3(.55,.85,1.), m); }
  float e = smoothstep(.88, .9, r); c = mix(c, mix(vec3(1.,.62,.12), vec3(1.,.12,.05), dng), e);
  gl_FragColor = vec4(c, smoothstep(1., .975, r));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); q.frustumCulled = false; sc.add(q); wp = { rt, cam, mat, sc, q, or: new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), n: 0, k: 0 };
}
const wQ = new THREE.Quaternion();
function wipe() {
  if (!wp || !hero) return; const on = (S.mode === 'play' || S.mode === 'micro') && !S.cine && S.camK < 0.2 && !(window.UI && performance.now() < window.UI.banEnd);   /* 夜の名前が出ている間は、重なるので出さない */ wp.k += ((on ? 1 : 0) - wp.k) * 0.25; if (!on) { wp.k = Math.min(wp.k, 0.6); if (wp.k < 0.05) return; }
  const dg = S.mode === 'play' ? danger() : 1, u = wp.mat.uniforms; u.dng.value += (dg - u.dng.value) * 0.15; u.t.value = S.t; u.pw.value = S.power > 0 || S.ride > 0 || inZone() ? 1 : 0;
  const au = renderer.autoClear, sa = renderer.shadowMap.autoUpdate;
  if (hero.visible && on && S.slide <= 0 && (wp.n++ % (qLv >= 2 ? 3 : 2) === 0)) {
    const bg = scene.background, hi = hemi.intensity, ei = scene.environmentIntensity, big = hero.scale.x; scene.background = null; const rv = rideRocket && rideRocket.visible; if (rv) rideRocket.visible = false; hemi.intensity = 2.6; scene.environmentIntensity = 0.7; renderer.shadowMap.autoUpdate = false;
    const hq = S.fly && !S.fly.free ? wQ.identity() : hero.quaternion;   /* 空を飛ぶ間は、体がねていて顔は前を向くので、まっすぐ前から映す */
    hero.updateWorldMatrix(true, true); H.head.getWorldPosition(wV); wV.add(wV2.set(0, 0.17 * big, 0).applyQuaternion(hq));   /* 頭の本当の位置を追う（自転車で前にかがんでも、はみ出さない） */ wV2.set(0.3, -0.42, -1.95).applyQuaternion(hq).multiplyScalar(big).add(wV); wp.cam.up.set(0, 1, 0).applyQuaternion(hq); wp.cam.position.copy(wV2); wp.cam.lookAt(wV);
    renderer.setRenderTarget(wp.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, wp.cam); renderer.setRenderTarget(null);
    if (rv) rideRocket.visible = true; scene.background = bg; hemi.intensity = hi; scene.environmentIntensity = ei; renderer.shadowMap.autoUpdate = sa;
  }
  const D = clamp(vw * 0.24, 84, 128) * (1 + u.dng.value * 0.22) * wp.k * (1 - 0.26 * Math.max(S.gridK || 0, S.playK || 0)), sh = u.dng.value > 0.6 ? (Math.random() - 0.5) * 5 : 0; Object.assign(wp.or, { left: -side, right: vw + side, top: vh, bottom: 0 }); wp.or.updateProjectionMatrix(); wp.q.scale.set(D, D, 1); wp.q.position.set(12 + clamp(vw * 0.12, 42, 64) + (D - clamp(vw * 0.24, 84, 128)) / 2 * wp.k + sh, vh - (vw < 520 ? 134 : 92) - clamp(vw * 0.12, 42, 64) - sh, 0);
  renderer.autoClear = false; renderer.render(wp.sc, wp.or); renderer.autoClear = au;
}

// ================================================================ 主人公の見せ場（小物・決めポーズ・金の像・大爆発）
let camoT = null;
function camoTex() {   // 灰色の迷彩
  if (camoT) return camoT; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#7c7e80'; x.fillRect(0, 0, 256, 256);
  let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const [col, n, r0] of [['#4b4d50', 26, 26], ['#a9abab', 20, 20], ['#2b2c2f', 22, 15]]) { x.fillStyle = col; for (let i = 0; i < n; i++) { const px = R() * 256, py = R() * 256; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); let s2 = i * 31 + 5; const Q2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647; for (let k = 0; k <= 9; k++) { const a = k / 9 * TAU, r = r0 * (0.5 + Q2() * 0.9); x.lineTo(px + ox + Math.cos(a) * r * 1.5, py + oy + Math.sin(a) * r * 0.8); } x.fill(); } } }
  camoT = new THREE.CanvasTexture(c); camoT.colorSpace = THREE.SRGBColorSpace; camoT.wrapS = camoT.wrapT = THREE.RepeatWrapping; return camoT;
}
// サングラス・えり・大会のたすき（名前を acc_ で始めると、着せかえの acc で出し入れできる）
function buildWear() {
  const m = o => new THREE.MeshStandardMaterial(o), put = (p, name, geo, mat, x, y, z) => { const e = new THREE.Mesh(geo, mat); e.name = name; e.position.set(x, y, z); e.castShadow = true; e.visible = false; p.add(e); return e; };
  const lens = m({ color: 0x120c08, roughness: 0.08, metalness: 0.6 }), rim = m({ color: 0xd8a840, roughness: 0.25, metalness: 0.9 }), sg = new THREE.SphereGeometry(1, 16, 10);
  H.shades = [];
  // 胴には柄を貼る座標がないので、前後から貼りつける（つなぎ目が背中に出ないように、筒に巻かない）
  H.hips.traverse(o => { if (!o.isMesh || o.name !== 'torso' || o.geometry.attributes.uv) return; const p = o.geometry.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 2.4 + p.getZ(i) * 0.9; uv[i * 2 + 1] = p.getY(i) * 2.4; } o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); });
  for (const sx of [-1, 1]) { const l = put(H.head, 'acc_shades_l' + sx, sg, lens, sx * 0.03, 0.093, 0.071); l.scale.set(0.027, 0.02, 0.008); l.rotation.y = sx * 0.28; const r = put(H.head, 'acc_shades_r' + sx, new THREE.TorusGeometry(1, 0.09, 6, 24), rim, sx * 0.03, 0.093, 0.073); r.scale.set(0.027, 0.02, 0.02); r.rotation.y = sx * 0.28; const t = put(H.head, 'acc_shades_t' + sx, new THREE.BoxGeometry(0.004, 0.005, 0.105), rim, sx * 0.066, 0.097, 0.014); H.shades.push(l, r, t); }
  H.shades.push(put(H.head, 'acc_shades_b', new THREE.BoxGeometry(0.014, 0.004, 0.004), rim, 0, 0.098, 0.08)); for (const s of H.shades) s.userData.y = s.position.y;
  const white = m({ color: 0xf4f2ea, roughness: 0.7 }), gold = m({ color: 0xd9a531, roughness: 0.3, metalness: 0.9 });
  for (const sx of [-1, 1]) { const a = put(H.body, 'acc_sash_a' + sx, new THREE.BoxGeometry(0.052, 0.3, 0.006), white, sx * 0.07, 0.185, 0.104); a.rotation.set(0.02, 0, sx * 0.1); const b = put(H.body, 'acc_sash_b' + sx, new THREE.BoxGeometry(0.058, 0.014, 0.008), gold, sx * 0.056, 0.05, 0.104); b.rotation.z = sx * 0.1; const c = put(H.body, 'acc_sash_c' + sx, new THREE.BoxGeometry(0.052, 0.012, 0.13), white, sx * 0.085, 0.345, 0.04); c.rotation.x = 0.5; }
  happiWear(m, put);
  const btn = m({ color: 0xf4f6fa, roughness: 0.4 }); for (let i = 0; i < 5; i++) { const b = put(H.body, 'acc_collar_n' + i, sg, btn, 0, 0.1 + i * 0.045, 0.101 - Math.abs(i - 3) * 0.004); b.scale.set(0.006, 0.006, 0.003); }
}
// お祝いのはっぴ: 背中の「祝」・えり・すそ・ねじりはちまき
function happiWear(m, put) {
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  let torso; H.hips.traverse(o => { if (o.isMesh && o.name === 'torso') torso = o; }); H.hips.updateWorldMatrix(true, true);
  const ray = new THREE.Raycaster(), p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(); H.body.getWorldQuaternion(q);
  // 平らな布を、前か後ろから胴に当てて、体の丸みに沿わせる
  const lay = (name, w, h, nx, ny, mat, x, y, rz, sg, up) => {
    const g = new THREE.PlaneGeometry(w, h, nx, ny); if (sg < 0) g.rotateY(Math.PI); g.rotateZ(rz); const a = g.attributes.position; let last = 0.09;
    for (let i = 0; i < a.count; i++) { p.set(a.getX(i) + x, a.getY(i) + y, sg); H.body.localToWorld(p); d.set(0, 0, -sg).applyQuaternion(q); ray.set(p, d); const hit = torso && ray.intersectObject(torso, false)[0]; if (hit) last = Math.abs(H.body.worldToLocal(hit.point).z); a.setXYZ(i, a.getX(i) + x, a.getY(i) + y, sg * (last + up)); }
    g.computeVertexNormals(); return put(H.body, name, g, mat, 0, 0, 0);
  };
  const mon = cv(256, 256, x => { x.fillStyle = '#f7f3e8'; x.beginPath(); x.arc(128, 128, 122, 0, TAU); x.fill(); x.fillStyle = '#b81f17'; x.font = '900 178px "DelaH","Dela Gothic One",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('祝', 128, 136); });
  lay('acc_happi_mon', 0.2, 0.2, 12, 12, m({ map: mon, transparent: true, alphaTest: 0.4, roughness: 0.8 }), 0, 0.2, 0, -1, 0.007);
  const eri = cv(64, 512, x => { x.fillStyle = '#17233f'; x.fillRect(0, 0, 64, 512); x.fillStyle = '#f7f3e8'; x.fillRect(0, 0, 5, 512); x.fillRect(59, 0, 5, 512); x.font = '900 44px "DelaH","Dela Gothic One",sans-serif'; x.textAlign = 'center'; [...'祝一番'].forEach((c, i) => x.fillText(c, 32, 190 + i * 74)); });
  for (const sx of [-1, 1]) lay('acc_happi_eri' + sx, 0.044, 0.325, 3, 18, m({ map: eri, roughness: 0.8 }), sx * 0.052, 0.186, sx * -0.12, 1, 0.008);
  const suso = cv(512, 128, x => { x.fillStyle = '#c2281e'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#f7f3e8'; for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 32, 128); x.lineTo(i * 32 + 16, 70); x.lineTo(i * 32 + 32, 128); x.fill(); } });
  const sk = put(H.hips, 'acc_happi_suso', new THREE.CylinderGeometry(0.112, 0.156, 0.14, 28, 1, true), m({ map: suso, roughness: 0.85, side: THREE.DoubleSide }), 0, 0.02, 0); sk.scale.z = 0.86;
  const w = m({ color: 0xf4f2ea, roughness: 0.8 }), r = m({ color: 0xc2281e, roughness: 0.8 });
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, e = put(H.head, 'acc_happi_h' + i, new THREE.SphereGeometry(1, 8, 6), i % 2 ? w : r, Math.sin(a) * 0.088, 0.137 + Math.cos(a) * 0.012, Math.cos(a) * 0.108 - 0.024); e.scale.set(0.017, 0.008, 0.009); e.rotation.set(0, a, 0.75); }
}
// 決めポーズ: いまの関節の角度から k だけ寄せる。upper = 上半身だけ（足は走ったまま）
const POSES = {
  biceps: { arm: [0, 0, 1.62], el: [0, 0, 1.95], body: [-0.12, 0, 0], head: [-0.08, 0, 0], leg: [0, 0, 0.26], kn: 0.06 },
  star: { arm: [0, 0, 2.35], el: [0, 0, 0], body: [-0.2, 0, 0], head: [-0.2, 0, 0], leg: [0, 0, 0.7], kn: 0 },
  crossed: { arm: [-0.75, 0, 0.12], el: [-0.75, 0, -1.35], body: [-0.06, 0, 0], head: [0.05, 0, 0], leg: [0, 0, 0.16], kn: 0.02 },
  point: { arm: [0, 0, 2.95], el: [0, 0, 0], armL: [0, 0, 0.75], elL: [0, 0, -1.5], body: [-0.1, 0.2, 0], head: [-0.25, 0, 0], leg: [0, 0, 0.24], kn: 0.05 },
  nap: { arm: [0, 0, 2.5], el: [0, 0, 2.1], armL: [-0.2, 0, 0.1], elL: [-0.3, 0, 0], body: [0, 0, 0], head: [0, 0, -0.35], leg: [-0.1, 0, 0.02], kn: 0.3 },
};
function applyPose(name, k, upper) {
  if (k <= 0) return; const p = POSES[name], to = (o, r, sg) => { o.rotation.x = lerp(o.rotation.x, r[0], k); o.rotation.y = lerp(o.rotation.y, r[1] * sg, k); o.rotation.z = lerp(o.rotation.z, r[2] * sg, k); };
  for (const s of ['L', 'R']) { const out = s === 'L' ? -1 : 1; to(H['arm' + s], s === 'L' && p.armL || p.arm, out); to(H['elbow' + s], s === 'L' && p.elL || p.el, out); if (!upper) { to(H['leg' + s], p.leg, out); H['knee' + s].rotation.x = lerp(H['knee' + s].rotation.x, p.kn, k); } }
  to(H.body, p.body, 1); to(H.head, p.head, 1);
}
// 金の像（決めポーズの主人公を、そのまま固めて大きくした物。道の両わきに、仁王のように立つ）
let statue = null;
function buildStatue() {
  hero.position.set(0, 0, 0); hero.rotation.set(0, 0, 0); H.hips.position.y = H.hipY; H.hips.rotation.set(0, 0, 0);
  const sets = {}, v = new THREE.Vector3(), gold = new THREE.MeshStandardMaterial({ color: 0xe0a62c, roughness: 0.26, metalness: 0.92, emissive: 0x4a2c04, emissiveIntensity: 0.55 }), stone = new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.9 });
  const vis = o => { for (let q = o; q && q !== hero; q = q.parent) if (!q.visible) return false; return !/^acc_|^lpants|^lsleeve/.test(o.name); };
  for (const nm of ['biceps', 'point']) {
    applyPose(nm, 1); hero.updateMatrixWorld(true); hero.traverse(o => { if (o.isSkinnedMesh) o.skeleton.update(); }); const list = [];
    hero.traverse(o => { if (!o.isMesh || !vis(o)) return; const g0 = o.geometry, g = new THREE.BufferGeometry(), n = g0.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); if (g0.index) g.setIndex(g0.index.clone()); g.computeVertexNormals(); list.push(g.index ? g.toNonIndexed() : g); });
    sets[nm] = mergeGeometries(list, false);
  }
  statue = new THREE.Group(); statue.userData.thing = true;
  for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * (HALF + 0.1), 0, 0); g.scale.setScalar(0.72); g.rotation.y = Math.PI + sx * 0.35; const m = new THREE.Mesh(sets[sx < 0 ? 'biceps' : 'point'], gold); m.scale.setScalar(2.3); m.position.y = 0.9; m.castShadow = true; const b = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.9, 8), stone); b.position.y = 0.45; g.add(m, b); statue.add(g); }
  statue.visible = false; scene.add(statue);
}
function statueStep() {
  if (!statue) return; if (S.mode !== 'play' && S.mode !== 'micro' && S.mode !== 'intro' || biome.indoor || biome.now || biome.id === 'sando') { statue.visible = false; return; }
  if (S.statueN !== S.night) { S.statueN = S.night; S.statueZ = S.z + (S.nightEnd - S.z) * 0.6; }
  const c = S.corner; if (c && S.statueZ > c.s0 - 14 && S.statueZ < c.s0 + CHUNK * 2 && S.statueZ > S.z + 30) S.statueZ = c.s0 + CHUNK * 2 + 6;
  const d = S.statueZ - S.z; statue.visible = d < 95 && d > -8; statue.position.set(0, 0, -S.statueZ);
  if (statue.visible && d < 2 && !S.statueHit) { S.statueHit = true; starBurst(V.set(-HALF, 4, -S.statueZ + 1), 6, 0xffd45a, 0.8, 4); starBurst(V.set(HALF, 4, -S.statueZ + 1), 6, 0xffd45a, 0.8, 4); window.SND && window.SND.play('deep'); } if (d > 20) S.statueHit = false;
}
// 大爆発: 白 → 黄 → だいだい → 黒いけむり
const booms = []; let boomT = null;
function boom(x, y, z, size, n = 16, col = BC) {
  if (!boomT) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 46; i++) { const a = Math.random() * TAU, r = Math.random() * 34, q = 12 + Math.random() * 18, px = 64 + Math.cos(a) * r, py = 64 + Math.sin(a) * r, gr = g.createRadialGradient(px, py, 0, px, py, q), w = 150 + Math.random() * 105 | 0; gr.addColorStop(0, 'rgba(' + w + ',' + w + ',' + w + ',0.55)'); gr.addColorStop(1, 'rgba(' + w + ',' + w + ',' + w + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); } boomT = new THREE.CanvasTexture(c); }
  for (let i = 0; i < n; i++) { if (booms.filter(b => b.on).length > 130) break; let b = booms.find(q => !q.on); if (!b) { b = { m: new THREE.Sprite(new THREE.SpriteMaterial({ map: boomT, transparent: true, depthWrite: false, fog: false })) }; scene.add(b.m); booms.push(b); }
    const a = Math.random() * TAU, e = Math.random() * 1.3 - 0.15, r = Math.pow(Math.random(), 0.5) * size; Object.assign(b, { on: 1, col, t: -Math.random() * 0.12, life: 1.1 + Math.random() * 1.0, s: size * (0.5 + Math.random() * 0.6), x, y, z, dx: Math.cos(a) * Math.cos(e) * r, dy: Math.sin(e) * r + size * 0.35, dz: Math.sin(a) * Math.cos(e) * r * 0.5, rot: Math.random() * TAU }); }
}
const BC = [new THREE.Color(0xfff2b0), new THREE.Color(0xffb52a), new THREE.Color(0xf4500a), new THREE.Color(0x7a1604), new THREE.Color(0x120d0b)];
function boomStep(dt) {
  for (const b of booms) { if (!b.on) continue; b.t += dt; const k = b.t / b.life; b.m.visible = k > 0 && k < 1; if (k >= 1) { b.on = 0; continue; } if (k <= 0) continue; const e = 1 - Math.pow(1 - k, 3), u = Math.min(3.999, k * 5.4), i = Math.floor(u);
    b.m.position.set(b.x + b.dx * e, b.y + b.dy * e + k * k * b.s * 0.8, b.z + b.dz * e); b.m.scale.setScalar(b.s * (0.5 + e * 1.4)); b.m.material.rotation = b.rot + k * 0.6; b.m.material.color.copy(b.col[i]).lerp(b.col[Math.min(4, i + 1)], u - i); if (k < 0.12) b.m.material.color.multiplyScalar(1.5); b.m.material.opacity = (k < 0.6 ? 1 : (1 - k) / 0.4) * smooth((Math.abs(camera.position.z - b.m.position.z) - 2) / (2.5 + b.s * 0.5)); }   // 目の前を通りすぎる煙は、うすくする（画面が埋まって道が見えなくならないように）
}
// ボスをたおした時の見せ場。主人公がふり向いて腕を組み、うしろでボスが大爆発 → 力こぶ → 空からサングラス
const WIN = { boom: 1.0, shades: 1.95, len: 3.7 };
const winOn = () => !!(S.boss && S.boss.show > 0);
function winStep(dt) {
  const b = S.boss, t0 = b.show; b.show += dt; const t = b.show, at = s => t0 < s && t >= s, bz = -(S.z + b.dist);
  S.stumble = 0; S.slide = 0; S.comboT = Math.max(S.comboT, 1.5); S.gap = Math.min(CFG.gapMax, Math.max(S.gap, 9)); S.tx = S.x;
  if (at(WIN.boom)) { blowItems(60); boom(b.x, 1.6, bz, 8.5, 44); boom(b.x - 5, 0.6, bz - 1, 5, 12); boom(b.x + 5, 0.6, bz - 1, 5, 12); for (let i = 0; i < 3; i++) burst(V.set(b.x, 2, bz), [0xffe27a, 0xff7a1a, b.d.color][i], 40, 9, 8, 7, 0); starBurst(V.set(b.x, 3, bz), 16, 0xffe27a, 1.4, 11); hitStop(0.12); shake(1.0); buzz(90); window.UI && window.UI.flash('good'); window.SND && window.SND.play('boom'); S.kick = 1; }
  for (const [s, x, y, q] of [[1.35, -4.5, 1.5, 5], [1.6, 4.6, 2.6, 5], [1.85, -1.5, 5, 5.5], [2.3, 5, 1.4, 5.5], [2.5, -5, 2.5, 5.5], [2.75, 0, 2.5, 7.5], [3.1, 3.5, 4, 5.5]]) if (at(s)) { boom(b.x * 0.4 + x, y, bz + 1, q, 18); shake(0.35); window.SND && window.SND.play('boom', 0, 1.15 + Math.random() * 0.35); }
  if (at(WIN.shades + 0.3)) { starBurst(heroPos().clone().add(V2.set(0, 1.62, 0.3)), 5, 0xffffff, 0.35, 1.5); window.SND && window.SND.play('catch', 9); }
}
function poseWin(dt) {
  const t = S.boss.show, k = smooth(t / 0.4), hz = -S.z, b2 = smooth((t - WIN.boom) / 0.09), puls = Math.max(0, Math.sin((t - WIN.boom) * 9)) * b2;
  hero.visible = true; hero.position.set(S.x, S.y, hz); hero.rotation.set(0, Math.PI * k, 0); H.hips.position.y = lerp(H.hips.position.y, H.hipY - 0.03, k); H.hips.rotation.y *= 1 - k;
  applyPose('crossed', k); applyPose('biceps', b2); if (b2 > 0) { H.elbowL.rotation.z -= puls * 0.16; H.elbowR.rotation.z += puls * 0.16; H.head.rotation.y = 0.12 * Math.sin((t - WIN.boom) * 2.2); }
  dropShades(t - WIN.shades);
}
// 空からサングラスが落ちてきて、かかる（t = 落ち始めてからの秒）
function dropShades(t) {
  if (H.shades) { const on = t > 0, d = Math.max(0, 1 - t / 0.3), own = wearNow && wearNow.acc && wearNow.acc.includes('shades'); for (const s of H.shades) { if (own) continue; s.visible = on; s.position.y = s.userData.y + d * d * 0.45; } }
}
let wearNow = null;
function hideShades() { if (H.shades && !(wearNow && wearNow.acc && wearNow.acc.includes('shades'))) for (const s of H.shades) { s.visible = false; s.position.y = s.userData.y; } }

// ================================================================ 遊びの状態
const S = {
  mode: 'title',   // title / intro / play / micro / fall / result
  t: 0, z: 0, x: 0, y: 0, vy: 0, tx: 0, speed: CFG.speed0, gap: CFG.gapStart, night: 0, nightT: 0, dawn: 0, nightEnd: 0, genZ: 0, safeLane: 1,
  score: 0, got: 0, combo: 0, comboT: 0, hits: 0, near: 0, jumps: 0, micro: false, microT: 0, sinceMicro: 99, gyudon: 0, alarm: 0, alarmNight: -1, power: 0, safe: 0, stumble: 0,
  obs: [], items: [], ents: [], found: {}, list: [], fallT: 0, stop: 0, slow: 0, corner: null, cornerAt: CFG.cornerFirst, turns: 0, plats: [], pads: [], walls: [], holes: [], hills: [], hillEnd: 0, gimAt: 70, lastGim: '', forkN: 0, bridges: 0, lane1N: 0, smash: 0, platT: 0, padN: 0, padAir: false, slides: 0, zone: null, zoneDone: false, zones: 0, zoneAll: 0, golds: 0, rests: 0, turnsL: 0, turnsR: 0, misBase: 0, misDone: 0, slide: 0, slideBuf: 0, shield: 0, dbl: 0, calm: 0, magnet: 0, ride: 0, drowsy: 0, heavy: 0, shake: 0, shakeAmp: 0, phase: 0, guide: 0, guideT: 0, hintT: 0, hintText: '',
  jumpBuf: 0, air: false, introT: 0, camK: 1, cine: 'title', evT: 0, lives: 1, minGap: 99, blink: 0, pit: false, rowN: 0, kick: 0, look: 0,
  pw: {}, picking: null, clear: false, towerT: 0, towerTop: 0, fly: null, flyK: 0, duel: '', gauge: null, lidK: 0, hold: 0, bal: 0, balV: 0,   // pw = 塔で選んだ力、fly = 空を飛んでいる、duel = 連打や空中戦の間、bal = 手すりの上のかたむき
};
// どの夜にどのボスが出るかは、走るたびにくじ引き。1回の中では、同じボスは出ない（全部出たら、また引き直す）
const bossPool = () => ['makura', 'kuma', 'hitsuji', ...(playLv() >= 1 ? ['orgel', 'baku'] : []), ...(playLv() >= 2 ? ['kotatsu', 'tsuki'] : [])];
const bossFits = (id, bi) => id !== 'tsuki' || !CEIL[world.BIOMES[bi].id];   // 空で戦うボスは、天井のない場所だけ
function drawBoss(i, bi) {
  const P = S.bossPlan || (S.bossPlan = {}); if (P[i]) return P[i];
  if (S.course === 'ura' && !P.ura) { P.ura = 1; const [a, b] = rnd() < 0.5 ? [1, 5] : [5, 1]; P[a] = 'tsuki'; P[rnd() < 0.5 ? 3 : b] = 'kotatsu'; if (P[i]) return P[i]; }   // 裏の夜では、裏だけのボス2体がかならず出る
  const ok = bossPool().filter(id => bossFits(id, bi)), all = Object.keys(P).filter(k => k !== 'ura').map(k => P[k]), n = q => all.filter(x => x === q).length, least = Math.min(...ok.map(n));
  let c = ok.filter(id => n(id) === least && P[i - 1] !== id && P[i - 2] !== id); if (!c.length) c = ok; if (!all.length && c.length > 1) c = c.filter(id => id !== save.boss0);   // 1体目は、前に走った時とちがうボス
  return P[i] = pick(c);
}
function nightCfg(i) {
  // course = 'omote'（いつもの夜） / 'ura'（裏の夜。ごはんプラン） / 'rush'（眠らない塔。ごはんプラン）
  i = Math.max(0, i | 0);
  const ura = S.course === 'ura', list = ura ? window.NIGHTS_URA : NIGHTS, ring = ura ? [6, 7, 4, 6, 5, 7] : [2, 3, 4, 5, 0, 1];
  const b = list[Math.min(i, list.length - 1)], k = Math.max(0, i - list.length + 1), lv1 = playLv() >= 1, slot = k ? i % 2 === 1 : !!(b.boss || lv1 && b.boss1), bi = k ? ring[(k - 1) % ring.length] : b.biome;
  if (S.course === 'rush') { const f = window.TOWER[Math.min(i, window.TOWER.length - 1)]; return { key: 'rush', name: '眠らない塔', sleep: '0分', mul: 2 + i, want: [], ...f, speed: CFG.speed0 + CFG.speedUp * (1 + i * 0.5), creep: CFG.creep0 + CFG.creepUp * (1 + i * 0.5), rowTime: CFG.rowTime0 }; }
  if (!ura && !S.endless && i >= NIGHTS.length) return { ...window.LAST_NIGHT };   // 8つの夜のあとは、最後の夜
  const j = i + (ura ? 2 : 0);   // 裏の夜は、最初から少し速い
  return { ...b, biome: bi, boss: slot ? drawBoss(i, bi) : null, mul: b.mul + 2 * k, speed: Math.min(CFG.speedMax, CFG.speed0 + CFG.speedUp * j), creep: CFG.creep0 + CFG.creepUp * Math.min(j, 10), rowTime: b.rowTime || Math.max(CFG.rowTimeMin, CFG.rowTime0 - CFG.rowTimeStep * j), };
}
const danger = () => clamp(1 - S.gap / CFG.gapMax, 0, 1);
const pullMul = () => 1 + CFG.dangerMul * Math.pow(danger(), 1.3);

// ---- よける物の決まり（w = 横幅、d = 奥行き、h = 高さ。low = とびこえられる）----
const OB = {
  zabuton: { low: 1, w: 1.25, d: 1.25, h: 0.7 }, tsukue: { low: 1, w: 1.9, d: 1.9, h: 0.76 }, tansu: { w: 1.7, d: 0.8, h: 2.1 }, byobu: { wide: 1, w: 3.7, d: 0.7, h: 2.0 },
  kanban: { w: 1.15, d: 0.8, h: 1.75 }, crates: { w: 1.7, d: 0.7, h: 2.0 }, bench: { low: 1, w: 2.0, d: 0.75, h: 0.62 },
  toro: { w: 1.1, d: 1.1, h: 2.2 }, saisen: { low: 1, w: 2.1, d: 0.9, h: 0.85 },
  tank: { w: 1.7, d: 1.7, h: 2.5 }, vent: { low: 1, w: 1.9, d: 0.9, h: 0.76 }, hoshi: { wide: 1, w: 3.9, d: 0.5, h: 2.1 },
  jihanki: { w: 1.4, d: 0.8, h: 2.05 }, surfrack: { w: 1.7, d: 0.7, h: 2.1 }, cooler: { low: 1, w: 1.4, d: 0.85, h: 0.62 }, amp: { w: 1.5, d: 0.7, h: 1.9 }, kumo: { low: 1, w: 1.9, d: 1.2, h: 0.7 }, tokei: { w: 1.5, d: 0.9, h: 2.0 },
  bmakura: { w: 1.5, d: 0.9, h: 1.8 }, iwa: { w: 1.9, d: 0.9, h: 2.5 }, hashira: { w: 1.8, d: 0.9, h: 2.7 }, bmikan: { w: 1.6, d: 1.6, h: 1.7 }, bstar: { w: 1.5, d: 0.8, h: 1.9 }, kedama: { low: 1, w: 1.5, d: 1.1, h: 0.72 },
  honzumi: { w: 1.6, d: 1.1, h: 2.0 }, tatehon: { w: 1.8, d: 0.8, h: 2.15 }, hirakihon: { low: 1, w: 1.9, d: 1.35, h: 0.45 }, hondana: { wide: 1, w: 3.7, d: 0.7, h: 2.1 },
  camera: { w: 1.1, d: 1.2, h: 2.2 }, shomei: { w: 1.5, d: 0.8, h: 2.3 }, kizai: { low: 1, w: 1.8, d: 0.85, h: 0.64 }, gamen: { wide: 1, w: 3.75, d: 0.6, h: 2.1 },
  noren: { high: 1, w: 2.1, d: 0.5, h: 2.3 }, chochin: { high: 1, w: 2.1, d: 0.5, h: 2.3 },   // 下をくぐる物（とんでも当たる）
  makura: { low: 1, w: 1.5, d: 0.9, h: 0.6 }, sheep: { w: 1.0, d: 1.4, h: 1.4, scale: SHEEP }, mikan: { low: 1, w: 1.0, d: 1.0, h: 0.9 },
};
const BIOME_OB = [
  { T: ['tansu', 'tansu', 'sheep'], L: ['zabuton', 'tsukue'], W: 'byobu' },
  { T: ['kanban', 'crates', 'sheep'], L: ['bench'], W: null },
  { T: ['toro', 'toro', 'sheep'], L: ['saisen', 'bench'], W: null },
  { T: ['tank', 'sheep'], L: ['vent'], W: 'hoshi' },
  { T: ['jihanki', 'kanban', 'sheep'], L: ['bench'], W: null },          // 夜の駅のホーム
  { T: ['surfrack', 'crates', 'sheep'], L: ['cooler', 'bench'], W: null },   // 海ぞいの桟橋
  { T: ['amp', 'tansu', 'sheep'], L: ['tsukue', 'zabuton'], W: 'byobu' },    // ギター工房
  { T: ['tokei', 'sheep', 'sheep'], L: ['kumo', 'makura'], W: null },        // 雲の上
  { T: ['tokei', 'hashira'], L: ['tsukue', 'makura'], W: null },             // 眠らない塔
  { T: ['tokei', 'hashira'], L: ['kumo', 'makura'], W: null },               // 塔のてっぺん
  { T: ['honzumi', 'tatehon', 'sheep'], L: ['hirakihon', 'tsukue'], W: 'hondana' },   // 本の街
  { T: ['camera', 'shomei', 'sheep'], L: ['kizai', 'bench'], W: 'gamen' },           // 配信スタジオ
];
const obPool = {};
function addOb(type, x, zDist, extra) {
  const d = OB[type]; let o = (obPool[type] = obPool[type] || []).pop();
  if (!o) { o = models[type].clone(); if (d.scale) o.scale.setScalar(d.scale); o.userData.thing = true; }
  o.position.set(x, 0, -zDist); o.rotation.set(0, type === 'sheep' ? Math.PI + (rnd() - 0.5) : d.high ? 0 : (rnd() - 0.5) * 0.16, 0); o.visible = true; scene.add(o);
  const ob = { type, d, x, z: zDist, o, high: !!d.high, low: !!d.low, w: d.w, dp: d.d, h: d.h, done: false, fly: 0, vx: 0, ...extra };
  S.obs.push(ob); return ob;
}
function freeOb(ob) { scene.remove(ob.o); ob.o.rotation.set(0, 0, 0); (obPool[ob.type] = obPool[ob.type] || []).push(ob.o); }
// 屋根の切れ目の、ふちの目印（光る線。遠くからでも、切れ目だと分かるように）
const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffc45a });
function pitMarks() {
  let g = (obPool.pit = obPool.pit || []).pop();
  if (!g) { g = new THREE.Group(); for (const z of [-2, 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.6, 0.07, 0.16), edgeMat); b.position.set(0, 0.035, z); g.add(b); } holeIn(g, HALF * 2, 3.9, 0); }
  return g;
}

// ---- 高い道（上り坂でのぼる台）と、ジャンプ台 ----
const platM = { deck: null, leg: null, edge: new THREE.MeshBasicMaterial({ color: 0xffc94a }), arrow: null, pad: null, spring: null };
const UNIT = new THREE.BoxGeometry(1, 1, 1);
function platMats() {
  if (platM.deck) return; const M = world.M;
  platM.deck = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.75 }); platM.leg = M.beam;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#2a1c10'; g.fillRect(0, 0, 128, 256); g.strokeStyle = '#ffd060'; g.lineWidth = 16; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 4; i++) { const y = 40 + i * 62; g.beginPath(); g.moveTo(24, y + 26); g.lineTo(64, y - 14); g.lineTo(104, y + 26); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; platM.arrow = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.7 });
  platM.pad = new THREE.MeshStandardMaterial({ color: 0xe0452e, roughness: 0.5, emissive: 0x5a1208, emissiveIntensity: 0.6 }); platM.spring = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.3, metalness: 0.8 });
}
const CEIL = { yashiki: 5.8, koubou: 5.8, sando: 5.7, eki: 6.7, shotengai: 6.2, hon: 5.8, studio: 6.4, yumeji: 5.8 };   // 頭の上にある物の高さ
const PLAT_H = { yashiki: 1.4, koubou: 1.4, sando: 1.4 };   // 天井や鳥居がある場所は、少し低くする
function addPlat(x, s0, len) {
  platMats(); const h = PLAT_H[biome.id] || CFG.platH, RL = CFG.platRamp, g = new THREE.Group(), w = 2.0;
  const put = (mat, sx, sy, sz, px, py, pz, rx = 0) => { const m = new THREE.Mesh(UNIT, mat); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const rl = Math.hypot(RL, h), ra = Math.atan2(h, RL);
  put(platM.arrow, w, 0.12, rl, 0, h / 2 - 0.06, -RL / 2, ra);                                    // 上り坂（矢印が光る）
  put(platM.deck, w, 0.14, len - RL, 0, h - 0.07, -(RL + len) / 2);                                // 台
  for (const sx of [-1, 1]) { put(platM.edge, 0.06, 0.06, len - RL, sx * (w / 2 - 0.03), h + 0.01, -(RL + len) / 2).castShadow = false; put(platM.leg, 0.1, 0.16, len - RL, sx * (w / 2 - 0.05), h - 0.2, -(RL + len) / 2); }
  for (let z = RL; z <= len; z += 4) for (const sx of [-1, 1]) put(platM.leg, 0.14, h - 0.14, 0.14, sx * (w / 2 - 0.1), (h - 0.14) / 2, -Math.min(z, len - 0.1));
  put(platM.edge, w, 0.06, 0.06, 0, h + 0.01, -len + 0.03).castShadow = false;
  g.position.set(x, 0, -s0); g.userData.thing = true; scene.add(g);
  const p = { x, s0, s1: s0 + len, h, o: g }; S.plats.push(p); return p;
}
function addPad(x, s) {
  platMats(); const g = new THREE.Group();
  const m = new THREE.Mesh(UNIT, platM.pad); m.scale.set(1.5, 0.12, 1.3); m.position.set(0, 0.34, 0); m.rotation.x = 0.32; m.castShadow = true; g.add(m);
  const a = new THREE.Mesh(UNIT, platM.arrow); a.scale.set(1.1, 0.02, 1.0); a.position.set(0, 0.41, 0); a.rotation.x = 0.32; g.add(a);
  for (const sx of [-1, 1]) { const sp = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), platM.spring); sp.rotation.x = Math.PI / 2; sp.scale.set(1, 1, 2.2); sp.position.set(sx * 0.45, 0.24, -0.35); g.add(sp); }
  g.position.set(x, 0, -s); g.userData.thing = true; scene.add(g); S.pads.push({ x, s, o: g, used: false });
}
function freePlats(all) {
  for (const key of ['plats', 'pads', 'walls', 'holes', 'deco']) { const list = S[key] || []; for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; if (all || (p.s1 || p.s) < S.z - 24) { scene.remove(p.o); p.o.traverse(m => { if (m.geometry && m.geometry !== UNIT) m.geometry.dispose(); }); list.splice(i, 1); } } }
}
// 足もとの高さ（高い道の上なら、その高さ）
function groundH(x, s) {
  for (const p of S.plats) if (s > p.s0 && s < p.s1 && Math.abs(x - p.x) < 1.05) return s < p.s0 + CFG.platRamp ? p.h * (s - p.s0) / CFG.platRamp : p.h;
  return 0;
}
const platAt = (lane, s) => S.plats.some(p => s > p.s0 - 2 && s < p.s1 + 1 && Math.abs(LANES[lane] - p.x) < 0.5);

// ---- かべ（一本道・左右に割れる道・分かれ道の行き止まり）----
const wallM = {};
function wallMats() {
  if (wallM.body) return; platMats();
  wallM.body = new THREE.MeshStandardMaterial({ color: 0xa08a70, roughness: 0.92, emissive: 0x2a2018, emissiveIntensity: 0.5 }); wallM.cap = new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.8 });
  const mk = (l, r) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 320; const x = c.getContext('2d'); x.fillStyle = '#1c140c'; x.fillRect(0, 0, 256, 320);
    x.fillStyle = '#ffc940'; for (let i = -2; i < 8; i++) for (const y0 of [0, 280]) { x.beginPath(); x.moveTo(i * 48, y0 + 40); x.lineTo(i * 48 + 24, y0 + 40); x.lineTo(i * 48 + 48, y0); x.lineTo(i * 48 + 24, y0); x.fill(); }
    const arrow = (cx, d, k) => { x.beginPath(); x.moveTo(cx + d * 60 * k, 160); x.lineTo(cx + d * 5 * k, 160 - 55 * k); x.lineTo(cx + d * 5 * k, 160 - 22 * k); x.lineTo(cx - d * 55 * k, 160 - 22 * k); x.lineTo(cx - d * 55 * k, 160 + 22 * k); x.lineTo(cx + d * 5 * k, 160 + 22 * k); x.lineTo(cx + d * 5 * k, 160 + 55 * k); x.closePath(); x.fill(); };
    if (l && r) { arrow(66, -1, 0.95); arrow(190, 1, 0.95); } else arrow(128, l ? -1 : 1, 1.7);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.7 });
  };
  wallM.face = { L: mk(1, 0), R: mk(0, 1), LR: mk(1, 1) };
  wallM.dark = new THREE.MeshBasicMaterial({ color: 0x020308 }); wallM.plank = new THREE.MeshStandardMaterial({ color: 0xc09058, roughness: 0.8 }); wallM.weak = new THREE.MeshStandardMaterial({ color: 0x6a3a26, roughness: 0.95 });
  wallM.faceGeo = new THREE.PlaneGeometry(1.96, 2.45);
}
function addWall(lane, s0, len, arrows, h = 3.0) {
  wallMats(); const g = new THREE.Group(), w = 1.96;
  const put = (mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(UNIT, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  put(wallM.body, w, h, len, 0, h / 2, -len / 2); put(wallM.cap, w + 0.16, 0.18, len + 0.1, 0, h + 0.09, -len / 2); put(wallM.cap, w + 0.1, 0.16, len + 0.06, 0, 0.08, -len / 2);
  for (let z = 2.5; z < len; z += 2.5) put(wallM.cap, w + 0.08, h, 0.14, 0, h / 2, -z);
  const f = new THREE.Mesh(wallM.faceGeo, wallM.face[arrows]); f.position.set(0, h / 2, 0.02); f.scale.y = h / 3; g.add(f);
  g.position.set(LANES[lane], 0, -s0); g.userData.thing = true; scene.add(g);
  const wl = { x: LANES[lane], s0, s1: s0 + len, h, o: g }; S.walls.push(wl); return wl;
}
const blockedAt = (x, s) => S.walls.some(w => Math.abs(x - w.x) < 1.0 && s > w.s0 - 0.4 && s < w.s1);
// かべの正面にぶつかった: あいている道へ、はじかれる
function wallStep() {
  for (const w of S.walls) {
    if (w.hintId && !w.hinted && w.s0 - S.z < S.speed * 2.6) { w.hinted = true; hint(w.hintId); }
    if (w.count && !w.passed && S.z > w.s1) { w.passed = true; S[w.count] = (S[w.count] || 0) + 1; comboUp(); }
    if (S.z > w.s0 - 0.3 && S.z < w.s1 && Math.abs(S.x - w.x) < 0.95 && S.y < w.h) {
      const l0 = laneOf(S.x), open = [-1, 0, 1].filter(l => !blockedAt(l * CFG.lane, S.z + 0.5)).sort((a, b) => Math.abs(a - l0) - Math.abs(b - l0) + (rnd() - 0.5) * 0.1);
      if (!open.length) continue;
      const hp = V.set(S.x, 1.2 + S.y, -S.z - 0.3); burst(hp, 0xffffff, 22, 3.2, 2.6, 4, -S.speed * 0.4); hitMark(hp, 1.6);
      S.x = S.tx = open[0] * CFG.lane; window.SND && window.SND.play('hit');
      if (S.power > 0 || S.ride > 0) { shake(0.2); }
      else if (S.shield > 0) { S.shield = 0; shake(0.3); }
      else if (S.safe <= 0) {
        S.hits++; S.safe = CFG.safeTime; S.stumble = CFG.stumbleTime; S.combo = 0; S.gap -= CFG.hitLoss; S.slow = 0.4; S.look = 0.9;
        hitStop(CFG.stopHit); shake(0.55); buzz(45); window.SND && window.SND.play('boyon'); window.UI && window.UI.flash('bad'); hint('hit');
        if (S.gap <= 0) { captured(false); return true; }
      }
    }
  }
  return false;
}
// ---- 穴の中（床は1枚の板なので、板の上に、のぞきこんだ時に見える四角い穴の中を描く）----
const holeMat = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { deep: { value: 7 } }]),
  vertexShader: `varying vec3 vP; varying vec3 vC; varying vec2 vH;
#include <fog_pars_vertex>
void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 o=modelMatrix[3].xyz; vP=w.xyz-o; vC=cameraPosition-o; vH=vec2(length(modelMatrix[0].xyz),length(modelMatrix[2].xyz))*.5; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `uniform float deep; varying vec3 vP; varying vec3 vC; varying vec2 vH;
#include <fog_pars_fragment>
void main(){ vec3 d=normalize(vP-vC); vec2 w=(sign(d.xz)*vH-vP.xz)/(d.xz+sign(d.xz)*1e-4); float b=-deep/min(d.y,-1e-3); float t=min(min(w.x,w.y),b); vec3 q=vP+d*t; float y=-q.y; vec3 c;
 if(t>=b-1e-4) c=vec3(.0);
 else { float far=step(w.y,w.x); float u=mix(q.z,q.x,far); float row=floor(y/.42); float br=step(.06,fract(y/.42))*step(.03,fract(u/.9+row*.5)); vec3 wall=vec3(.30,.20,.15)*(.55+.45*br)*mix(.7,1.,far); c=wall*exp(-y*1.15); if(y<.2) c=mix(vec3(.62,.44,.27),vec3(.42,.28,.17),step(.1,y))*mix(.7,1.,far); }
 gl_FragColor=vec4(c,1.);
#include <fog_fragment>
}` });
const holeGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); let jagGeo = null; const jagSet = {};
// 折れた床板のふち（手前と奥から、ぎざぎざに出る）
function jagged(g, w, z, sg) { if (!jagGeo) { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.32, 0.6); s.lineTo(0.05, 0.42); s.lineTo(-0.18, 1); s.lineTo(-0.5, 0.35); jagGeo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2); }
  const key = w + ':' + sg; if (!jagSet[key]) { const n = Math.round(w / 0.62), gs = []; for (let i = 0; i < n; i++) { const q = jagGeo.clone(); q.scale(0.6, 1, 0.35 + ((i * 7919) % 10) / 14); if (sg > 0) q.rotateY(Math.PI); q.translate(-w / 2 + (i + 0.5) * w / n, -0.01, 0); gs.push(q); } jagSet[key] = mergeGeometries(gs, false); }
  const m = new THREE.Mesh(jagSet[key], wallM.plank); m.position.z = z; g.add(m); }
function holeIn(g, w, len, z) { wallMats(); const m = new THREE.Mesh(holeGeo, holeMat); m.scale.set(w, 1, len); m.position.set(0, 0.024, z); g.add(m); jagged(g, w, z + len / 2, -1); jagged(g, w, z - len / 2, 1); }
// ---- 橋（床がぬけている所。じょうぶな橋と、とちゅうがくずれる橋）----
function addBridge(s0, len, safe, risk) {
  wallMats(); const g = new THREE.Group(), planks = [], gl = Math.min(S.speed * 0.4, len * 0.36), g0 = len * 0.36;
  const put = (mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(UNIT, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); g.add(m); return m; };
  holeIn(g, HALF * 2 + 0.2, len, -len / 2);
  for (const z of [0, -len]) put(platM.edge, HALF * 2 + 0.5, 0.07, 0.16, 0, 0.05, z);
  for (const lane of [safe, risk]) for (let d = 0; d < len; d += 1) {
    const weak = lane === risk && d + 0.5 > g0 && d + 0.5 < g0 + gl, m = put(weak ? wallM.weak : wallM.plank, weak ? 1.55 : 1.7, 0.1, 0.9, LANES[lane], 0.1, -(d + 0.5)); m.castShadow = true; m.receiveShadow = true; if (weak) planks.push(m);
  }
  for (const sx of [-1, 1]) { put(wallM.cap, 0.08, 0.1, len, LANES[safe] + sx * 0.86, 0.2, -len / 2); put(platM.edge, 0.04, 0.03, g0, LANES[risk] + sx * 0.84, 0.17, -g0 / 2); put(platM.edge, 0.04, 0.03, len - g0 - gl, LANES[risk] + sx * 0.84, 0.17, -(g0 + gl + len) / 2); }
  g.position.set(0, 0, -s0); g.userData.thing = true; scene.add(g);
  const h = { s0, s1: s0 + len, lanes: [{ x: LANES[safe] }, { x: LANES[risk], gap: [s0 + g0, s0 + g0 + gl] }], o: g, planks, fall: 0 }; S.holes.push(h); return h;
}
function holeAt(x, s) {
  for (const h of S.holes) if (s > h.s0 + 0.15 && s < h.s1 - 0.15) { for (const l of h.lanes) if (Math.abs(x - l.x) < 0.95 && !(l.gap && s > l.gap[0] && s < l.gap[1])) return false; return true; }
  return false;
}
function holeStep(dt) {
  for (const h of S.holes) {
    if (!h.hinted && h.s0 - S.z < S.speed * 2.4) { h.hinted = true; hint('bridge'); }
    if (!h.passed && S.z > h.s1) { h.passed = true; if (S.y > -0.4) { S.bridges = (S.bridges || 0) + 1; comboUp(); } }
    if (h.lanes[1].gap[0] - S.z < 15) { h.fall += dt; h.planks.forEach((m, i) => { const t = Math.max(0, h.fall - 0.1 - i * 0.045); m.position.y = 0.1 - t * t * 9; m.rotation.z = t * (i % 2 ? 2.2 : -2.2); m.visible = t < 0.9; }); }
  }
}
// ---- 坂（下り坂は速くなって布団を引きはなす。上り坂はおそくなって、布団がつめてくる）----
function addHill(kind) {
  const ci = Math.ceil((S.genZ + 4) / CHUNK), s0 = ci * CHUNK, a = CFG.hillSlope, segs = kind === 'down' ? [[0, 3, -a]] : [[0, 2, a], [2, 4, -a]], len = segs[segs.length - 1][1] * CHUNK, c = S.corner;
  if (s0 + len + 30 > S.nightEnd || (c && !(s0 > c.s0 + CHUNK * (c.form === 'dan' ? 3 : 1) + 16 || s0 + len < c.s0 - 16)) || S.plats.some(p => p.s1 > s0 - 2) || S.zone) return false;
  for (const [i0, i1, sl] of segs) S.hills.push({ s0: s0 + i0 * CHUNK, s1: s0 + i1 * CHUNK, a: sl });
  S.hillEnd = s0 + len; return true;
}
// ---- 道の仕掛けを、1つ出す（夜が進むほど、種類が増えて、間かくがつまる）。道を使い切る物は true
function placeGimmick(step, force) {
  const g0 = S.genZ, c = S.corner, room = L => g0 + L + 30 < S.nightEnd && (!c || g0 > c.s0 + CHUNK + 4 || g0 + L + 12 < c.s0 - 16);
  if (g0 < (S.hillEnd || 0) + 6 || S.plats.some(p => p.s1 > g0 - step) || S.zone) return false;
  const low = biome.indoor || biome.id === 'sando', all = window.GIMMICKS.filter(g => g.from <= S.night && !(g.id === 'pad' && low)), bag = all.length > 1 ? all.filter(g => g.id !== S.lastGim) : all;   /* 同じ物を続けて出さない */
  if (!bag.length) return false;
  let tot = 0; for (const g of bag) tot += g.w; let x = rnd() * tot, id = bag[0].id; for (const g of bag) if ((x -= g.w) <= 0) { id = g.id; break; }
  if (force) id = force;
  const set = BIOME_OB[nightCfg(S.night).biome], gap = Math.max(CFG.gimGapMin, CFG.gimGap0 - CFG.gimGapStep * S.night) * (0.8 + rnd() * 0.4);
  let used = false, ok = true;
  if (id === 'plat') {
    const len = step * CFG.platRows + 6; ok = room(len);
    if (ok) { const p = addPlat(LANES[Math.floor(rnd() * 3)], g0 - step * 0.5, len); for (let zz = p.s0 + CFG.platRamp + 2; zz < p.s1 - 1; zz += 3.2) addItem('coffee', p.x, p.h + 0.55, zz); addItem(bagItem(), p.x, p.h + 0.6, p.s1 - 2.5); }
  } else if (id === 'pad') {
    const px = LANES[S.safeLane], s = g0 - step * 0.45, v = CFG.jumpV * CFG.padV, T = 2 * v / CFG.gravity; ok = room(20);
    if (ok) { addPad(px, s); for (const f of [0.22, 0.36, 0.5, 0.64, 0.78]) { const t = T * f; addItem('coffee', px, v * t - CFG.gravity * t * t / 2 + 0.6, s + S.speed * t); } }
  } else if (id === 'hill') { ok = addHill(rnd() < 0.5 ? 'down' : 'pass'); }
  else if (id === 'lane1') {
    const len = step * 3 + 8, s0 = g0 + 6, open = S.safeLane; ok = room(len + 12);
    if (ok) {
      for (let l = 0; l < 3; l++) if (l !== open) { const w = addWall(l, s0, len, l > open ? 'L' : 'R'); if (!used) { w.count = 'lane1N'; w.hintId = 'lane1'; } used = true; }
      for (let k = 0; k < 3; k++) { const z = s0 + 6 + step * k; if (k % 2) addOb(S.rowN % 2 ? 'noren' : 'chochin', LANES[open], z); else addOb(pick(set.L), LANES[open], z); addItem('coffee', LANES[open], k % 2 ? 0.55 : 1.7, z); addItem('coffee', LANES[open], 0.55, z - step * 0.5); }
      addItem(bagItem(), LANES[open], 0.6, s0 + len - 1.5); S.genZ = s0 + len + step * 0.8; S.rowN += 3;
    }
  } else if (id === 'split') {
    const len = step * 3 + 8, s0 = g0 + 6, rich = rnd() < 0.5 ? 0 : 2, plain = 2 - rich; ok = room(len + 12);
    if (ok) {
      const w = addWall(1, s0, len, 'LR'); w.hintId = 'split'; used = true;
      addOb(pick(set.L), LANES[rich], s0 + 6); addItem('coffee', LANES[rich], 1.7, s0 + 6); addItem(bagItem(), LANES[rich], 0.6, s0 + 6 + step * 0.55);
      addOb(S.rowN % 2 ? 'noren' : 'chochin', LANES[rich], s0 + 6 + step * 1.1); addItem(bagItem(), LANES[rich], 0.6, s0 + 6 + step * 1.7);
      for (let k = 0; k < 4; k++) addItem('coffee', LANES[plain], 0.55, s0 + 5 + k * (len - 8) / 3);
      S.safeLane = plain; S.genZ = s0 + len + step * 0.8; S.rowN += 3;
    }
  } else if (id === 'bridge') {
    const len = clamp(S.speed * 1.15, 14, 24), s0 = g0 + 6, safe = S.safeLane, risk = pick([0, 1, 2].filter(l => l !== safe)); ok = room(len + 12);
    if (ok) {
      const h = addBridge(s0, len, safe, risk), gp = h.lanes[1].gap, gm = (gp[0] + gp[1]) / 2; used = true;
      for (const u of [-0.7, 0, 0.7]) addItem('coffee', LANES[risk], 0.55 + 1.2 * (1 - u * u), gm + u * (gp[1] - gp[0]) * 0.7);
      addItem(bagItem(), LANES[risk], 0.6, gp[1] + 2.2); for (const f of [0.3, 0.6]) addItem('coffee', LANES[safe], 0.55, s0 + len * f);
      S.genZ = s0 + len + step * 0.8; S.rowN += 2;
    }
  }
  if (ok) S.lastGim = id; S.gimAt = S.genZ + (ok ? gap : 24);
  return used;
}

// ---- 座布団すべり（門をくぐると、座布団に乗って速くすべる。よける物はなく、コーヒーの線が続く）----
// ---- 夜の終わりの、朝の障子。遠くから光って見え、つき破ると、その夜をこえる ----
let goalG = null, goalDoor = null, goalBits = [], goalT = 0;
function buildGoal() {
  goalG = new THREE.Group(); goalDoor = new THREE.Group(); const W = HALF * 2, H = 5.4, wood = new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 0.55, emissive: 0x2a1206, emissiveIntensity: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x2c1509, roughness: 0.5, emissive: 0x140803, emissiveIntensity: 0.8 });
  const bar = (list, w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); list.push(g); };
  const c = document.createElement('canvas'); c.width = 512; c.height = 420; const x = c.getContext('2d'), gr = x.createRadialGradient(256, 330, 20, 256, 330, 400);
  gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.18, '#ffe9a0'); gr.addColorStop(0.45, '#ffc062'); gr.addColorStop(0.8, '#f08a48'); gr.addColorStop(1, '#c96448'); x.fillStyle = gr; x.fillRect(0, 0, 512, 420);
  x.globalAlpha = 0.07; for (let i = 0; i < 900; i++) { x.fillStyle = i % 2 ? '#fff' : '#8a3a10'; x.fillRect((i * 97) % 512, (i * 61) % 420, 14 + i % 26, 1); } x.globalAlpha = 1;   // 和紙のすじ
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false })); paper.position.y = H / 2; goalDoor.add(paper);
  const lat = []; for (let i = 0; i <= 8; i++) bar(lat, i % 4 === 0 ? 0.17 : 0.06, H, i % 4 === 0 ? 0.14 : 0.08, -W / 2 + W * i / 8, H / 2, 0.02); for (let i = 1; i < 7; i++) bar(lat, W, 0.06, 0.08, 0, 0.7 + (H - 0.7) * i / 7, 0.02); bar(lat, W, 0.7, 0.1, 0, 0.35, 0.02);
  goalDoor.add(new THREE.Mesh(mergeGeometries(lat, false), wood)); goalG.add(goalDoor);
  const fr = []; for (const sx of [-1, 1]) bar(fr, 0.36, H + 0.5, 0.4, sx * (W / 2 + 0.02), (H + 0.5) / 2, 0); bar(fr, W + 1.2, 0.42, 0.5, 0, H + 0.2, 0); goalG.add(new THREE.Mesh(mergeGeometries(fr, false), dark));
  const pg = new THREE.BoxGeometry(1, 1, 1), pm = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
  for (let i = 0; i < 54; i++) { const stick = i % 3 === 0, m = new THREE.Mesh(pg, stick ? wood : pm); m.scale.set(stick ? 0.07 : 0.22 + (i % 5) * 0.09, stick ? 0.7 + (i % 4) * 0.25 : 0.2 + (i % 7) * 0.07, stick ? 0.07 : 0.012); m.visible = false; scene.add(m); goalBits.push({ m, v: new THREE.Vector3(), r: new THREE.Vector3() }); }
  goalG.traverse(o => { o.castShadow = false; }); goalG.userData.thing = true; goalG.visible = false; scene.add(goalG);
}
function setGoal(z) { S.goalZ = z; goalG.position.set(0, 0, -z); goalG.visible = goalDoor.visible = true; }
function hideGoal() { S.goalZ = 0; goalT = 0; if (goalG) goalG.visible = false; for (const b of goalBits) b.m.visible = false; }
function breakGoal() {
  goalDoor.visible = false; goalT = 2.4;
  goalBits.forEach((b, i) => { const x = (rnd() - 0.5) * HALF * 2, y = 0.3 + rnd() * 4.6; b.m.visible = true; b.m.position.set(x, y, -S.goalZ - 0.1); b.m.rotation.set(rnd() * TAU, rnd() * TAU, rnd() * TAU); b.v.set((x - S.x) * (1.4 + rnd()) + (rnd() - 0.5) * 2, (y - 1) * 1.3 + 1 + rnd() * 3.5, -S.speed * (0.45 + rnd() * 0.75)); b.r.set((rnd() - 0.5) * 16, (rnd() - 0.5) * 16, (rnd() - 0.5) * 16); });
  hitStop(0.12); shake(0.6); S.slow = 0.35; buzz(60);
  burst(V.set(S.x, 1.4, -S.goalZ), 0xffe9a0, 50, 6, 4, 5, -S.speed * 0.8); burst(V.set(S.x, 2, -S.goalZ), 0xffffff, 30, 4, 5, 5, -S.speed * 0.6); starBurst(V.set(S.x, 1.6, -S.goalZ), 12, 0xffd45a, 1, 6); for (let i = 0; i < 2; i++) ring(V.set(S.x, 0, -S.goalZ), 0xffe9a0, 0.5, 5 + i * 3, 0.4 + i * 0.15);
  window.UI && window.UI.flash('good'); window.SND && window.SND.play('hit'); window.SND && window.SND.play('whoosh');
}
function goalStep(dt) {
  if (goalT <= 0) return; goalT -= dt; const out = goalT <= 0;
  for (const b of goalBits) { b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.r.x * dt; b.m.rotation.y += b.r.y * dt; b.m.rotation.z += b.r.z * dt; if (b.m.position.y < 0.03) { b.m.position.y = 0.03; b.v.set(0, 0, 0); b.r.set(0, 0, 0); } if (out) b.m.visible = false; }
}
let zoneGate = null, zoneSeat = null;
function buildZone() {
  platMats(); const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0x6a34a8, roughness: 0.5, emissive: 0x2a0f52, emissiveIntensity: 0.9 }), gold = new THREE.MeshBasicMaterial({ color: 0xffd060 });
  const put = (mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(UNIT, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  for (const sx of [-1, 1]) { put(red, 0.32, 4.2, 0.32, sx * (HALF - 0.2), 2.1, 0); put(platM.leg, 0.5, 0.3, 0.5, sx * (HALF - 0.2), 0.15, 0); }
  put(red, HALF * 2 + 1.2, 0.34, 0.44, 0, 4.3, 0); put(red, HALF * 2 + 0.2, 0.24, 0.3, 0, 3.6, 0); put(gold, HALF * 2 + 1.3, 0.1, 0.5, 0, 4.52, 0).castShadow = false; put(gold, HALF * 2 - 0.5, 0.08, 0.34, 0, 3.44, 0).castShadow = false;
  for (const sx of [-1, 1]) { put(gold, 0.1, 4.2, 0.36, sx * (HALF - 0.4), 2.1, 0).castShadow = false; put(gold, 0.6, 0.1, 0.6, sx * (HALF - 0.2), 0.34, 0).castShadow = false; }
  /* 門の上の、大きな座布団（3枚重ね） */
  for (let i = 0; i < 3; i++) { const cu = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 10), new THREE.MeshStandardMaterial({ color: [0x7a3fb0, 0xe0a020, 0xc2382a][i], roughness: 0.8, emissive: [0x2a0f52, 0x4a3000, 0x4a0c08][i], emissiveIntensity: 0.7 })); cu.scale.set(2.3 - i * 0.3, 0.42, 1.5 - i * 0.2); cu.position.set(0, 2.75 + i * 0.3, 0); cu.rotation.y = i * 0.25; g.add(cu); }
  /* 門の手前の、光る矢印の道（どの場所でも、ここから特別だと分かる） */
  for (const lx of LANES) { const fl = new THREE.Mesh(UNIT, platM.arrow); fl.scale.set(1.5, 0.03, 9); fl.position.set(lx, 0.03, 4.5); g.add(fl); }
  for (const sx of [-1, 1]) put(gold, 0.5, 0.5, 0.5, sx * (HALF - 0.2), 4.75, 0).castShadow = false;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,214,110,0)'); gr.addColorStop(0.5, 'rgba(255,214,110,0.25)'); gr.addColorStop(1, 'rgba(255,225,140,1)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 - 0.5, 3.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); veil.position.set(0, 1.75, 0); veil.material.opacity = 0.22; g.add(veil);
  g.scale.y = 1.5; g.visible = false; g.userData.thing = true; scene.add(g); zoneGate = g;
  // 座布団
  const seat = new THREE.Group(), cu = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), new THREE.MeshStandardMaterial({ color: 0x7a3fb0, roughness: 0.8 })); cu.scale.set(1.15, 0.26, 1.15); cu.castShadow = true; seat.add(cu);
  const bt = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd060, roughness: 0.4 })); bt.position.y = 0.11; seat.add(bt);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const ta = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), bt.material); ta.position.set(sx * 0.5, 0.02, sz * 0.5); ta.rotation.z = -sx * 1.2; seat.add(ta); }
  seat.visible = false; scene.add(seat); zoneSeat = seat;
}
// コースの中身: 座布団 = コーヒーの線／自転車 = はね飛ばす物／スケートボード = 技をきめて取る、弓なりの線
function fillCourse(kind, s0, len, lane) {
  if (kind === 'rocket') return [fillSky(s0, len), 1];
  if (isRide(kind)) return [(kind === 'plane' ? RIDES.fillPlane : RIDES.fillGita)(s0, len, S.speed * CFG.rideSpeed), 1];
  const from = S.speed * 1.75, n = nightCfg(S.night); let all = 0; const add = (l, y, d) => { const it = addItem('coffee', LANES[l], y, s0 + d); if (it) it.zone = true; all++; };
  if (kind === 'bike') { const ts = BIOME_OB[n.biome].T.filter(t => t !== 'sheep'); for (let d = from; d < len - 8; d += S.speed * CFG.rideSpeed * CFG.bikeRow) { if (all || rnd() < 0.5) lane = lane === 1 ? (rnd() < 0.5 ? 0 : 2) : rnd() < 0.8 ? 1 : lane; for (const l of [0, 1, 2]) if (l !== lane) { const ob = addOb(pick(ts), LANES[l], s0 + d), r = crsMap(ob.o.position); ob.o.rotation.z = r; if (l === (lane + 1) % 3) ob.bk = 1; } all++; addItem('coffee', LANES[lane], 0.55, s0 + d); } }
  else if (kind === 'board') { for (let d = from; d < len - 10; d += 3.4) add(1, 0.6, d); lane = 1; }
  else for (let d = from, k = 0; d < len - 4; d += 2.5, k++) { if (k && k % 6 === 0) { lane = clamp(lane + (lane === 0 ? 1 : lane === 2 ? -1 : rnd() < 0.5 ? -1 : 1), 0, 2); d += 3; if (d >= len - 4) break; } add(lane, 0.6, d); }
  return [all, lane];
}
// 空の道: 光の輪を1本の線になるように並べ、となりには雷雲
let crsObjs = [], hoopGeo = null, cloudSky = null, hoopMat = null;
function fillSky(s0, len) {
  if (!hoopGeo) { hoopGeo = new THREE.TorusGeometry(0.95, 0.09, 10, 34); hoopMat = new THREE.MeshBasicMaterial({ color: 0xffe08a }); hoopMat.userData.glow = true;
    cloudSky = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x2a2744, roughness: 1, emissive: 0x1a0f3a, emissiveIntensity: 0.8 }), y = new THREE.MeshBasicMaterial({ color: 0xfff06a }), ps = []; for (const [x, yy, z, r] of [[0, 0, 0, 0.62], [-0.6, -0.05, 0.1, 0.46], [0.6, -0.04, -0.05, 0.48], [-0.25, 0.34, -0.1, 0.42], [0.3, 0.32, 0.1, 0.4]]) { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(1, 0.85, 1); g.translate(x, yy, z); ps.push(g); } cloudSky.add(new THREE.Mesh(mergeGeometries(ps, false), m)); const sh = new THREE.Shape([[0.1, 0], [-0.22, -0.42], [-0.02, -0.42], [-0.14, -0.86], [0.26, -0.3], [0.05, -0.3], [0.24, 0]].map(p => new THREE.Vector2(...p))); const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), y); b.position.set(0, -0.3, 0.42); cloudSky.add(b); }
  const step = S.speed * CFG.rideSpeed * 0.5, from = S.speed * 2.05; let l = 1, r = 1, n = 0;
  for (let d = from; d < len - 22; d += step) {
    const o = new THREE.Mesh(hoopGeo, hoopMat.clone()); o.position.set(LANES[l], SKY_ROWS[r] + 0.95, -(s0 + d)); scene.add(o); crsObjs.push({ o, l, r, z: s0 + d, ring: 1 }); n++;
    if (n > 2) for (let i = 0, k = 1 + (S.night > 3 ? 1 : 0); i < k; i++) { let a, b; do { a = Math.floor(rnd() * 3); b = Math.floor(rnd() * 3); } while (a === l && b === r); if (crsObjs.some(q => !q.ring && q.l === a && q.r === b && Math.abs(q.z - s0 - d) < 1)) continue; const c = cloudSky.clone(); c.position.set(LANES[a], SKY_ROWS[b] + 0.95, -(s0 + d)); scene.add(c); crsObjs.push({ o: c, l: a, r: b, z: s0 + d }); }
    if (rnd() < 0.55) l = clamp(l + (l === 0 ? 1 : l === 2 ? -1 : rnd() < 0.5 ? -1 : 1), 0, 2); else r = clamp(r + (r === 0 ? 1 : r === 2 ? -1 : rnd() < 0.5 ? -1 : 1), 0, 2);
  }
  return n;
}
const SKY_ROWS = [1.0, 3.1, 5.2];
function skyStep() {
  const z = S.zone; for (const q of crsObjs) { if (q.done) continue; if (q.ring) q.o.rotation.z += 0.03; if (S.z < q.z - 0.3) continue; q.done = true; const same = laneOf(S.x) + 1 === q.l && Math.abs(S.y - SKY_ROWS[q.r]) < 1.0;
    if (q.ring && same) { z.got++; comboUp(); const p = q.o.position.clone(); burst(p, 0xffe08a, 22, 4, 3, 4, -S.speed); ring(V.set(S.x, S.y, -S.z), 0xffe08a, 0.6, 3, 0.3); q.o.visible = false; S.kick = 1; buzz(10); window.SND && window.SND.play('catch', Math.min(9, z.got)); addScore(CFG.nearPt * nightCfg(S.night).mul * comboMul()); }
    else if (!q.ring && same) { S.ride = 0; if (hurt(1.2)) window.SND && window.SND.play('boom', 0, 1.5); S.ride = 1.05; burst(q.o.position.clone(), 0xfff06a, 24, 4, 3, 4); q.o.visible = false; } }
}
// ---- 手すりすべり: 体が左右にたおれていく。カーブでは外へふられる。反対へ押して、もどす ----
const railOn = () => S.mode === 'play' && inZone() && S.zone.kind === 'board' && !S.zone.fell;
function railStep(dt, sp) {
  S.tx = 0; const s = S.z, k = crs ? (crsLat(s + 2) - 2 * crsLat(s) + crsLat(s - 2)) / 4 * sp * sp : 0, soft = smooth((S.z - S.zone.s0) / (S.speed * 1.9));
  S.balV += (3.8 * S.bal + clamp(-k * 0.13, -1.45, 1.45) + Math.sin(S.t * 1.9) * 0.45) * soft * dt + (S.hold || 0) * 6.2 * dt; S.balV *= Math.exp(-1.8 * dt); S.bal += S.balV * dt;
  if (Math.abs(S.bal) > 0.6 && rnd() < dt * 6) buzz(8);
  if (Math.abs(S.bal) > 1) { S.zone.fell = true; const d = S.bal > 0 ? 1 : -1; for (const it of S.items) if (!it.dead && it.z < S.zone.s1 && it.z > S.z) it.dead = 0.001;   /* 落ちたら、残りは取れない */ S.bal = 0; S.balV = 0; S.hold = 0; S.tx = d * CFG.lane; S.ride = 0; hurt(1.8); S.ride = 1.05; window.SND && window.SND.play('boyon'); }
}
const crsLen = kind => { const own = isRide(kind); return Math.max(4, Math.min(own ? 18 : 9, Math.ceil(S.speed * (kind === 'zabu' ? CFG.zoneSpeed : CFG.rideSpeed) * (own ? CFG[kind + 'Time'] : CFG.courseTime) / CHUNK))); };
function openCourse(kind, c0) {
  const sp = S.speed * (kind === 'zabu' ? CFG.zoneSpeed : CFG.rideSpeed), n = crsLen(kind), s0 = c0 * CHUNK, len = n * CHUNK; if (s0 + len + 24 > S.nightEnd) return false;
  for (const k of [...pits]) { const i = +k.split(':')[0]; if (i >= c0 && i < c0 + n) pits.delete(k); }
  setCourse(kind, c0, n); const [all, lane] = fillCourse(kind, s0, len, S.safeLane);
  S.zone = { s0, s1: s0 + len, all, got: 0, on: false, kind }; S.safeLane = lane; S.genZ = Math.max(S.genZ, s0 + len + 16);
  zoneGate.position.set(0, 0, -s0 - 0.05); zoneGate.visible = true; return true;
}
// 月額メンバーは、1回おきに、メンバーの乗り物が出る（最初の1回は、かならず）
function memberRide() { const lv = playLv(), n = S.zones || 0; if (!lv || n % 2) return ''; const l = lv >= 2 ? ['gita', 'plane'] : ['plane']; return l[(Math.floor(n / 2) + (S.rideOff = S.rideOff === undefined ? Math.floor(rnd() * 2) : S.rideOff)) % l.length]; }
const ridePend = () => !S.zone && !S.zoneDone && !S.boss && S.nightT < S.nl * 0.45 && S.guide >= window.GUIDE.length && !!memberRide();   // メンバーの乗り物を待つ間は、仕掛けと角を置かない（コースを開けるように）
function newZone(want) {
  const kinds = ['zabu']; if (S.night >= CFG.boardFrom) kinds.push('board', 'rocket'); if (S.night >= CFG.bikeFrom) kinds.push('bike'); const bag = kinds.length > 1 ? kinds.filter(k => k !== S.lastCourse) : kinds, kind = want || pick(bag), c0 = Math.ceil((S.genZ + 6) / CHUNK), s0 = c0 * CHUNK;
  if (crs || s0 < (S.hillEnd || 0) + 6 || (S.corner && s0 < S.corner.s0 + CHUNK + 12 + CFG.forkAfter) || S.plats.some(p => p.s1 > s0 - 4)) return false;
  if (!openCourse(kind, c0)) return false; S.lastCourse = kind;
  if (isRide(kind)) for (const l of LANES) addItem(kind === 'plane' ? 'blueprint' : 'guitar', l, 0.6, s0 - 7).rk = kind;   // 手前の3本の道に置く。拾うと、乗り物になる
  if (kind === 'rocket') for (const l of LANES) addItem('rocket', l, 0.6, s0 - 7).rk = true;   // 飛び立つ所の手前、3本の道のどこにいても背負える
  return true;
}
// もう置いてある物を、上へ吹きとばして片づける（見えている物が、ぱっと消えないように）
function flingObs(from, to, keepPit) { for (let i = S.obs.length - 1; i >= 0; i--) { const o = S.obs[i]; if (o.z <= from || o.z >= to || keepPit && o.pit) continue; if (o.o && !o.pit && o.z < S.z + 80) { if (!o.fly) { o.done = true; o.fly = 0.001; o.vx = (o.x >= 0 ? 1 : -1) * (5 + rnd() * 5); burst(V.set(o.x, 0.8, -o.z), 0xffe9a0, 6, 3, 2.5, 5); } } else { if (o.o) freeOb(o); S.obs.splice(i, 1); } } }
// 乗り物を拾った時: コースになる所だけを片づけて、専用コースを開く。手前の物は、そのまま残す（すぐ先に、かべや角がある時は開かない）
function rideCourse(kind, lead = 12) {
  const c0 = Math.ceil((S.z + lead) / CHUNK), s0 = c0 * CHUNK, n = Math.max(9, crsLen(kind)), s1 = s0 + CHUNK * n; if (crs || S.zone || S.boss || S.dawn > 0 || S.corner || (S.hillEnd || 0) > S.z || S.y < -0.1) return false;
  const lists = ['plats', 'walls', 'holes']; if (lists.some(k => S[k].some(p => p.s1 > S.z && p.s0 < s0 + 1)) || s1 + 24 > S.nightEnd) return false;
  for (const k of lists) for (let i = S[k].length - 1; i >= 0; i--) if (S[k][i].s0 >= s0 && S[k][i].s0 < s1 + 8) { scene.remove(S[k][i].o); S[k].splice(i, 1); }
  for (let i = S.pads.length - 1; i >= 0; i--) if (S.pads[i].s > s0 - 4 && S.pads[i].s < s1) { scene.remove(S.pads[i].o); S.pads.splice(i, 1); }
  flingObs(s0 - 3, s1 + 4); for (const it of S.items) if (!it.dead && it.z > s0 - 1 && it.z < s1) it.dead = 0.001;
  if (!openCourse(kind, c0)) return false; if (isRide(kind)) { S.lastCourse = kind; for (const l of LANES) addItem(kind === 'plane' ? 'blueprint' : 'guitar', l, 0.6, s0 - 7).rk = kind; }   // 手前の3本の道に置く。拾うと、乗り物になる
  return true;
}
function zoneStep(dt) {
  const z = S.zone; if (!z) return; const own = isRide(z.kind); if (z.on && own) RIDES.step(dt);
  if (z.on && z.kind === 'rocket') { skyStep(); if (S.fly && S.z > z.s1 - S.speed * 1.1) S.fly.r = 0; }
  if (!z.on && S.z >= z.s0) { z.on = true; S.bal = 0.05 * (rnd() < 0.5 ? -1 : 1); S.balV = 0; S.hold = 0; if (z.kind === 'rocket') { S.fly = { rows: SKY_ROWS, r: 1 }; S.duel = 'fly'; boom(S.x, 0.4, -S.z + 0.5, 1.6, 8); if (!S.rkOn) window.SND && window.SND.play('alarm', 0, 1.2); S.rkOn = true; } S.zones = (S.zones || 0) + 1; S.slide = 0; S.drowsy = S.heavy = 0; if (own) RIDES.enter(z); hint(own ? z.kind : z.kind === 'bike' ? 'zoneBike' : z.kind === 'board' ? 'zoneBoard' : z.kind === 'rocket' ? 'zoneRocket' : 'zone'); S.zoneT = 0; S.cine = 'zone'; S.camK = REDUCE ? 0 : 1; S.air = false; S.y = 0; S.vy = 0; shake(0.2); buzz(16); window.SND && window.SND.play('dash'); ring(V.set(S.x, 0, -S.z), 0xffd060, 0.4, 3.6, 0.45); window.UI && window.UI.pop(heroPos().clone().setY(1.9), '', 'deep', (own ? LINES[z.kind + 'In'] : z.kind === 'bike' ? LINES.bikeIn : z.kind === 'board' ? LINES.boardIn : z.kind === 'rocket' ? LINES.rocketIn : LINES.zoneIn)[0]); }
  if (S.z > z.s1) {
    if (own) RIDES.leave(z);
    if (z.kind === 'rocket') { S.fly = null; S.duel = ''; S.air = true; S.vy = 0; S.rkOn = false; S.rkOff = 1.1; rkOff.visible = true; rkOff.position.set(S.x, S.y + 0.9, -S.z); boom(S.x, S.y + 0.8, -S.z, 0.9, 6); }   // 役目を終えたロケットは、背中からはなれて、ひとりで空へ飛んでいく
    if (z.kind === 'board' && !z.fell) { S.vy = CFG.jumpV * 1.35; S.air = true; S.padAir = true; S.airPose = 'star'; S.ride = 0; pushFuton(4); S.kick = 1; shake(0.2); }
    if (z.kind === 'board' ? !z.fell : z.got >= z.all) { addScore(CFG.zonePt * nightCfg(S.night).mul, heroPos().clone().setY(1.9), 'deep', (own ? LINES[z.kind + 'All'] : z.kind === 'bike' ? LINES.bikeAll : z.kind === 'board' ? LINES.boardAll : z.kind === 'rocket' ? LINES.rocketAll : LINES.zoneAll)[0]); S.zoneAll = (S.zoneAll || 0) + 1; window.SND && window.SND.play('rare'); }
    S.zone = null; S.safe = Math.max(S.safe, 0.9); if (z.kind !== 'zabu') S.ride = Math.min(S.ride, 0.8); if (S.cine === 'zone') { S.cine = ''; S.camK = 0; }
  }
  if (z.on && S.cine === 'zone' && (S.zoneT = (S.zoneT || 0) + 1 / 60) > 1.15) { S.cine = ''; S.camK = 0; S.kick = 1; }   // 飛び出す瞬間は、前から顔を見せる
  if (zoneGate.visible && S.z > -zoneGate.position.z + 30) zoneGate.visible = false;
}
const crsEnd = () => { if (crs && S.z > crs.s1 + CHUNK * 3) clearCourse(); };
const inZone = () => !!(S.zone && S.zone.on);

// ---- お題 ----
const misVal = k => k === 'coffee' ? (S.found.coffee || 0) : k === 'got' ? S.got - (S.found.coffee || 0) : k === 'boss' ? (S.bossBeat || 0) : k === 'platT' ? Math.floor(S.platT || 0) : (S[k] || 0);
function misNow() {
  const m = save.mis = save.mis || { i: 0, p: 0, lv: 0 }, L = window.MISSIONS, d = L[m.i % L.length], loop = Math.floor(m.i / L.length), n = d.n * (1 + loop);
  return { key: d.key, n, text: loop ? d.text.replace(String(d.n), String(n)) : d.text, p: Math.min(n, m.p + (S.mode === 'title' ? 0 : misVal(d.key) - (S.misBase || 0))), lv: m.lv };
}
function misStep() {
  const q = misNow(); if (q.p < q.n) return;
  const m = save.mis; m.i++; m.lv++; m.p = 0; S.misDone = (S.misDone || 0) + 1; S.misBase = misVal(misNow().key); keep();
  S.hintText = 'お題クリア  ' + q.text; S.hintT = 2.6; window.SND && window.SND.play('rare', 0.8); buzz(18);
}
function misKeep() { const q = misNow(); save.mis.p = q.p; S.misBase = misVal(q.key); }

// ---- 拾う物 ----
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const HALO = { bad: 0xb04dff, megusuri: 0x5ab8ff, gyudon: 0xffb030, alarm: 0xff5040, m: 0x6fe6ff, n: 0xffe9b8, coffee: 0xffd9a0 };
const itemPool = {};
function addItem(kind, x, y, zDist) {
  x = laneOf(x) * CFG.lane;   // 拾い物は、かならず3本の道のどれかの上
  const d = ITEMS[kind]; let o = (itemPool[kind] = itemPool[kind] || []).pop();
  if (!o) {
    o = new THREE.Group(); o.userData.thing = true; const m = models[kind].clone(); m.scale.setScalar(THING * (kind === 'coffee' ? 0.8 : kind === 'gyudon' ? 1.25 : 1)); m.traverse(c => { if (c.isMesh) c.castShadow = false; }); o.add(m);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: d.bad ? HALO.bad : HALO[kind] || (d.m ? HALO.m : HALO.n), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: kind === 'coffee' ? 0.5 : 0.9 }));
    sp.scale.setScalar(kind === 'coffee' ? 1.5 : 2.4); sp.position.y = 0.35; o.add(sp);
  }
  o.position.set(x, y, -zDist); o.scale.setScalar(1); o.visible = true; scene.add(o);
  const it = { kind, d, x, y, z: zDist, o, spin: rnd() * TAU, dead: 0 }; S.items.push(it); return it;
}
function freeItem(it) { scene.remove(it.o); itemPool[it.kind].push(it.o); }
function bagItem() {
  const n = nightCfg(S.night); let total = 0; const bag = [];
  for (const k in ITEMS) { const d = ITEMS[k]; if (d.rare || d.bad || k === 'coffee' || d.from > S.night || (d.m || 0) > playLv()) continue; const w = d.w * (n.want.includes(k) ? 3 : 1); total += w; bag.push([k, w]); }
  let x = rnd() * total; for (const [k, w] of bag) if ((x -= w) <= 0) return k; return 'book';
}

// ---- 道に、よける物と拾う物を並べる ----
const PAT = [
  ['T..', 0, 3], ['.T.', 0, 3], ['..T', 0, 3], ['L..', 0, 1], ['..L', 0, 1], ['.L.', 0, 1],
  ['TT.', 1, 3], ['.TT', 1, 3], ['T.T', 0, 3], ['LLL', 0, 2.4], ['TL.', 1, 2], ['.LT', 1, 2], ['LT.', 1, 2],
  ['HHH', 1, 2.2], ['H.T', 1, 1.6], ['T.H', 1, 1.6], ['THT', 2, 2], ['HLH', 2, 1.6], ['LHL', 3, 1.4],
  ['TLT', 2, 2.4], ['LTL', 2, 1.6], ['TTL', 2, 2], ['LTT', 2, 2], ['WW.', 1, 2], ['.WW', 1, 2], ['PPP', 0, 3.2],
];
function makeRow(z, forced) {
  const bi = nightCfg(S.night).biome, set = BIOME_OB[bi]; let pat = forced;
  if (!pat) {
    let total = 0; const bag = [];
    for (const [p, from, w] of PAT) { if (from > S.night) continue; if (p[0] === 'W' || p[2] === 'W') { if (!set.W) continue; } if (p === 'PPP' && !world.BIOMES[bi].pits) continue; const c = 3 - p.split('.').length + 1, w1 = w * Math.max(0.3, 1 + (c - 1.5) * CFG.denser * Math.min(S.night, 8)); total += w1; bag.push([p, w1]); }
    let x = rnd() * total; for (const [p, w] of bag) if ((x -= w) <= 0) { pat = p; break; }
  }
  const pl = [0, 1, 2].findIndex(i => platAt(i, z));
  if (pl >= 0 && pat !== 'PPP') {
    const a = pat.split(''); a[pl] = '.'; const rest = [0, 1, 2].filter(i => i !== pl); if (rest.every(i => a[i] === 'T' || a[i] === 'W')) a[rest[rnd() < 0.5 ? 0 : 1]] = '.'; pat = a.join('');
  }
  S.rowN++;
  // 通れる所を1つ決める（あいた所が先。なければ、とびこえる所）
  const free = [0, 1, 2].filter(i => pat[i] === '.' && i !== pl), lows = [0, 1, 2].filter(i => pat[i] === 'L' || pat[i] === 'P' || pat[i] === 'H');
  const cand = free.length ? free : lows; cand.sort((a, b) => Math.abs(a - S.safeLane) - Math.abs(b - S.safeLane) + (rnd() - 0.5) * 1.4);
  const lane = cand[0], prevX = LANES[S.safeLane], nx = LANES[lane], jumpRow = !free.length, slideRow = pat[lane] === 'H';
  if (pat === 'PPP' && world.BIOMES[bi].pits) {   // 屋根の切れ目（4m）。床の区切りに合わせる
    const seg = Math.round(z / 4), ci = Math.floor(seg * 4 / CHUNK), sj = seg - ci * 4; z = seg * 4 + 2;
    pits.add(ci + ':' + sj); const g = chunks.get(ci); if (g && g.userData.segs) g.userData.segs[sj].visible = false;
    const mk = pitMarks(); mk.position.set(0, 0, -z); scene.add(mk);
    S.obs.push({ type: 'pit', pit: true, x: 0, z, w: 99, dp: 4, h: 0, low: true, done: false, o: mk });
  } else {
    const tt = pick(set.T);
    for (let i = 0; i < 3; i++) {
      const ch = pat[i];
      if (ch === 'T') { const type = tt === 'sheep' && S.night < 1 ? set.T[0] : tt; addOb(type, LANES[i] + (rnd() - 0.5) * 0.2, z + (rnd() - 0.5) * 0.6); }
      else if (ch === 'L') addOb(pick(set.L), LANES[i], z);
      else if (ch === 'H') { addOb(S.rowN % 2 ? 'noren' : 'chochin', LANES[i], z); hint('slide'); }
      else if (ch === 'W' && pat[i + 1] === 'W') addOb(set.W, (LANES[i] + LANES[i + 1]) / 2, z);
    }
  }
  // コーヒーの列（通れる所へ、みちびく）
  const back = S.speed * nightCfg(S.night).rowTime;
  const due = clamp((z - (S.cofZ || 0)) / S.speed, 0, 9);   // 前のコーヒーの列から、何秒たったか
  if (rnd() < CFG.trail || S.rowN <= 3 || due > CFG.trailMax) {
    const cof = Math.max(ITEMS.coffee.push, due * nightCfg(S.night).creep * CFG.trailK / 3); S.cofZ = z;   // その間に布団がつめた分を、この列で取り返せる
    for (let k = 0; k < 3; k++) {
      const t = 0.5 + k * 0.22, zz = z - back * (1 - t) + (k === 2 ? 0.6 : 0), u = (zz - z) / (S.speed * 0.36);
      const y = jumpRow && !slideRow && Math.abs(u) < 1 ? 0.55 + 1.25 * (1 - u * u) : 0.55;
      addItem('coffee', smooth(t * 1.15) < 0.5 ? prevX : nx, y, zz).push = cof;   // いつも、3本の道のどれかの上（道と道の間には置かない）
    }
  }
  // 特別な物は、欲ばらないと取れない所に置く（物のすぐ横・とんだ先・もう1本の道）
  if (pat !== 'PPP' && rnd() < CFG.special && S.rowN > 3) {
    const kind = bagItem(), talls = S.obs.filter(o => o.z > z - 1 && o.z < z + 1 && !o.low && !o.high && !o.pit), lowsOb = S.obs.filter(o => o.z === z && (o.low || o.high) && !o.pit);
    const opt = [];
    for (const o of talls) for (const sx of [-1, 1]) { const n = laneOf(o.x) + sx; if (n < -1 || n > 1) continue; const x = n * CFG.lane; if (!talls.some(q => Math.abs(q.x - x) < q.w / 2 + 0.45)) opt.push([x, 0.55, z]); }   // 高い物の、となりの道
    for (const o of lowsOb) if (!o.high) opt.push([o.x, 1.75, z]);
    for (const i of free) if (i !== lane) opt.push([LANES[i], 0.55, z + 1.5]);
    if (opt.length) { const [x, y, zz] = pick(opt); addItem(kind, x, y, zz); }
  }
  if (pat !== 'PPP' && !jumpRow && S.rowN > 6 && !S.boss && rnd() < CFG.bad) {
    const bads = Object.keys(ITEMS).filter(k => ITEMS[k].bad && ITEMS[k].from <= S.night);
    if (bads.length) addItem(pick(bads), nx, 0.55, z - back * 0.28);
  }
  S.safeLane = lane;
  return pat;
}
function genRows() {
  const n = nightCfg(S.night);
  while (S.genZ < S.z + 105 && S.genZ < S.nightEnd - S.speed * 0.6) {
    if (S.corner) { const ce = S.corner.s0 + CHUNK + 12 + (S.corner.type === 'T' ? CFG.forkAfter : 0); if (S.genZ > S.corner.s0 - 16 && S.genZ < ce) { S.genZ = ce; continue; } }
    if (S.rowN > 4 && S.genZ > S.nightZ + 44 && ridePend() && newZone(memberRide())) { S.zoneDone = true; continue; }   // メンバーの乗り物は、まだ何も置いていない先に、場所を取る（置いた物を、あとから消さない）
    const step = S.speed * n.rowTime;
    if (S.rowN > 5 && S.genZ > S.gimAt && !ridePend() && placeGimmick(step)) continue;
    let forced = null;
    if (!save.plays && S.night === 0) forced = [null, '.T.', 'T.T', 'LLL', 'T..'][S.rowN + 1] || null;   // 初めての人: よける → すき間 → とぶ、の順に出す
    makeRow(S.genZ, forced);
    S.genZ += S.speed * n.rowTime * (0.88 + rnd() * 0.3);
  }
}

// ---- うしろから飛んでくる物（まくら・ひつじ・みかん・あくびの波）----
const markTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 32, 0, TAU); g.stroke(); return new THREE.CanvasTexture(c); })();
function mark(x, zDist, color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: markTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.position.set(x, 0.05, -zDist); scene.add(m); return m;
}
function throwPillows() {
  const out = Math.floor(rnd() * 3), tz = S.z + S.speed * CFG.pillowTime + 3;
  if (S.obs.some(o => Math.abs(o.z - tz) < 5)) return false;
  for (let i = 0; i < 3; i++) {
    if (i === out) continue;
    const o = models.makura.clone(); scene.add(o);
    S.ents.push({ kind: 'pillow', x: LANES[i], tz, t: 0, o, m: mark(LANES[i], tz, 0xffd070), sx: (rnd() - 0.5) * 3 });
  }
  window.SND && window.SND.play('dash', 0.2); hint('pillow'); return true;
}
function sendRunner(kind) {
  const lane = Math.floor(rnd() * 3), o = models[kind].clone(); if (kind === 'sheep') o.scale.set(SHEEP * 1.05, SHEEP * 0.66, SHEEP * 1.12); scene.add(o);   // 頭を下げて突っこんでくる（とびこえられる低さ）
  S.ents.push({ kind, m: mark(LANES[lane], S.z, 0xffffff), x: LANES[lane], z: S.z - S.gap - 1, v: S.speed + (kind === 'sheep' ? CFG.sheepRun : CFG.mikanRun), o, lane, warn: 1 });
  window.UI && window.UI.warn(lane, kind); window.SND && window.SND.play(kind === 'sheep' ? 'sheep' : 'boyon'); hint(kind === 'sheep' ? 'sheep' : 'mikan');
}
const yawnMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: 0xbfd0ff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
yawnMesh.scale.set(HALF + 0.2, 1.6, 1); yawnMesh.visible = false; scene.add(yawnMesh);
// 予兆: 布団が息を吸う。前から来る空気の帯が足もとに着く時が、波の来る時
const suckMesh = new THREE.Group(); { const mat = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, HALF * 2, 10).rotateZ(Math.PI / 2), mat); rope.position.y = 0.24; suckMesh.add(rope);
  const c = document.createElement('canvas'); c.width = 8; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 64);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x6fb0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); band.position.set(0, 0.07, -1.3); suckMesh.add(band); suckMesh.userData = { rope, band }; suckMesh.visible = false; scene.add(suckMesh); }
function suckStep(dt) {
  const e = S.mode === 'play' && S.ents.find(q => q.kind === 'yawn' && !q.hit), T = e ? Math.max(0, e.warn) + Math.max(0, S.z - e.z) / Math.max(1, e.v - S.speed) : 9; suckMesh.visible = T < CFG.yawnSee; if (!suckMesh.visible) return;
  const k = clamp((CFG.yawnSee - T) * 4, 0, 1), u = suckMesh.userData; suckMesh.position.set(0, 0, -(S.z + T * 9)); u.rope.material.opacity = k; u.band.material.opacity = k * (0.55 + 0.25 * Math.sin(S.t * 18));
  if (rnd2() < dt * 40) burst(V.set((rnd2() - 0.5) * HALF * 2, 0.3 + rnd2() * 2.2, -(S.z + 5 + rnd2() * 9)), 0xcfe6ff, 1, 0.2, 0.1, 0, 14);   // 空気が、うしろへ吸われていく
}
const rnd2 = Math.random;
function sendYawn() { S.ents.push({ kind: 'yawn', z: S.z - S.gap, v: S.speed + CFG.yawnRun, warn: 0.9, hit: false }); window.SND && window.SND.play('yawn'); hint('yawn'); }

// ================================================================ ボス（戦い方は boss.js。1体ごとにちがう）
// 大まくらが投げる物の並び = [道(A/B/C = 0/1/2 を毎回入れかえる), 種類, おくれ(秒)]
const WAVES = [[[0, 'big', 0], [1, 'big', 0]], [[0, 'big', 0], [1, 'big', 0], [1, 'big', 0.6], [2, 'big', 0.6]], [[0, 'low', 0], [1, 'low', 0], [2, 'low', 0], [0, 'big', 0.55], [2, 'big', 0.55]]];
let BK = null;
function buildBoss() {
  RIDES = makeRides({ S, CFG, camera, scene, models, LANES, CHUNK, haloTex, burst, starBurst, ring, shake, buzz, comboUp, hurt, jump, addItem,
    near() { S.near++; pushFuton(CFG.nearPush); addScore(CFG.nearPt * nightCfg(S.night).mul * comboMul(), heroPos().clone().setY(S.y + 1.9), 'near', pick(LINES.near)); },
    score(k) { addScore(CFG.nearPt * k * nightCfg(S.night).mul * comboMul()); } });
  BK = makeBoss({ S, CFG, scene, models, LANES, haloTex, futon: () => ({ mat: fu.quilt.material }), grab: () => [grabStrip, grabClamp], hitStop, camera, vp: () => ({ vw, vh, tan: Math.tan(camera.fov * Math.PI / 360) }), stageRect: () => { const r = stage.getBoundingClientRect(); return { x: r.left, y: r.top }; }, toPx, toWorld, say: id => { S.hintText = window.HINTS[id]; S.hintT = 3.4; }, strum: () => RIDES && RIDES.strum([-12, -5, 0, 4, 7, 12]), snap: (x, y, r, ok) => { S.snapQ = { x, y, r, ok }; }, finder: (x, y, r, off) => window.UI && window.UI.finder(x, y, r, off), photos: on => window.UI && window.UI.photos(on), addOb, burst, starBurst, hitMark, ring, boom, shake, buzz, comboUp, nearMiss, hint, hurt, bossHit, blowItems, jiri, hush: s => window.SND && window.SND.hush && window.SND.hush(s), dream, bossUI: b => window.UI && window.UI.boss(b, true), eyes: on => window.UI && window.UI.eyes(on), stageClear() { flingObs(S.z - 2, 1e9, true); for (const o of S.obs) if (o.o) o.o.visible = false; for (const it of S.items) freeItem(it); S.items = []; }, facing: on => stage.classList.toggle('facing', on), foe: on => window.UI && window.UI.foe(on), flash: k => window.UI && window.UI.flash(k),
    wave(b, lv) { for (let k = 0, at = 0; k < (lv >= 2 ? 2 : 1); k++, at += 1.45) { const w = WAVES[k ? 0 : Math.min(lv, 2)], p = [0, 1, 2].sort(() => rnd() - 0.5); for (const [l, type, d] of w) b.q.push({ lane: p[l], type, at: b.t + 0.15 + at + d }); } }, throwQ });
  BK.FB.buildKage(hero, H); BK.FB.buildEnd();
}
// ボスの攻撃に当たった。はじき返せる時（無敵・ギター）は、何も起きない
function hurt(loss) {
  if (S.flip) loss *= CFG.lastHit;   // 最後のボスでは、うしろの寝具のなだれが、大きくせまる
  if (S.safe > 0) return false; if (S.power > 0 || S.shield > 0) { if (S.power <= 0) S.shield = 0; S.safe = 0.5; window.SND && window.SND.play('boyon'); shake(0.2); return false; }
  S.hits++; S.safe = CFG.safeTime * 0.8 * (S.pw.safe ? 1.8 : 1); S.stumble = CFG.stumbleTime * 0.6; S.combo = 0; S.gap -= loss * (S.pw.guard ? 0.6 : 1); S.look = 0.7; hitStop(0.06); shake(0.45); buzz(45);
  burst(heroPos().clone().setY(S.y + 1), 0xffffff, 20, 3.4, 2.8, 4, -S.speed * 0.3); window.UI && window.UI.flash('bad'); window.SND && window.SND.play('hit'); window.SND && window.SND.play(Math.random() < 0.5 ? 'roar' : 'roar2'); return true;
}
const glowGeo = new THREE.IcosahedronGeometry(0.34, 2);
function glowBall(color) {
  const g = new THREE.Group(), m = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color })); m.material.userData.glow = true; g.add(m);
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(2.6); g.add(h);
  const r = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.035, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); g.add(r); g.userData.ring = r;
  return g;
}
// 3Dの場所 → 画面の場所（px）と、その逆（奥行き z の面の上）
const pxV = new THREE.Vector3();
function toPx(p) { camera.updateMatrixWorld(); pxV.copy(p).project(camera); const r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (pxV.x + 1) / 2 * r.width, y: r.top + (1 - pxV.y) / 2 * r.height }; }
function toWorld(x, y, z) { camera.updateMatrixWorld(); const r = renderer.domElement.getBoundingClientRect(), c = camera.position; pxV.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, 0.5).unproject(camera).sub(c); const k = (z - c.z) / pxV.z; return { x: c.x + pxV.x * k, y: c.y + pxV.y * k }; }
// 先に置いてある拾い物を、上へ吹きとばして片づける（カメラがこちらを向く場面で、目の前に来て主人公を隠すので）
function blowItems(d) { for (const it of S.items) if (!it.dead && it.z > S.z && it.z < S.z + d) it.dead = 0.001; }
// 裏ボスと向かい合う場面の間か
const faceOn = () => !!(S.boss && S.boss.face > 0);
function clearBoss() { if (S.boss) { if (BK) BK.stop(S.boss); scene.remove(S.boss.o); S.boss = null; } if (BK) BK.FB.off(); window.UI && window.UI.boss && window.UI.boss(null); }
function startBoss(n) {
  S.bossT0 = S.t;
  if (n.boss === 'king' && S.course !== 'rush') n = { ...n, boss: 'makura' };   // 眠気の大王は、眠らない塔のてっぺんだけ
  if (S.course === 'omote' && !S.boss1st) save.boss0 = S.boss1st = n.boss;
  const d = window.BOSSES[n.boss], max = d.hp, hp = Math.max(1, max - (S.pw.bomb ? 1 : 0));
  S.boss = { id: n.boss, d, max, hp, lv: S.course === 'omote' ? (S.night > 8 ? 1 : 0) : 0, t: 0, q: [], wave: 0, dist: 48, x: 0, tx: 0, hurt: 0, dead: 0, toss: 0, run: 1, ry: 0, py: 0, o: models['boss_' + n.boss] };
  if (n.boss === 'futon' && MON[roomId]) { S.boss.mon = roomId; S.boss.d = { ...d, name: '追ってきた' + window.ROOMS.find(r => r.id === roomId).name.replace(/（.*/, '') }; }   // 最後のボスは、追ってきた相手。技も相手ごとに変わる（final.js の THEME と SP）
  S.boss.o.visible = true; S.boss.o.scale.setScalar(1); S.boss.o.rotation.set(0, 0, 0); scene.add(S.boss.o);
  { const o = S.boss.o, bx = new THREE.Box3(); o.position.set(0, 0, 0); o.updateMatrixWorld(true); o.traverseVisible(q => { if (q.isMesh && !q.isInstancedMesh && q.material.opacity > 0.5) bx.expandByObject(q); }); S.boss.top = bx.isEmpty() ? 0 : bx.max.y; }   // 天井のある場所で、頭が出ない大きさにするための高さ
  BK.begin(S.boss);
  for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); } S.ents = []; suckMesh.visible = yawnMesh.visible = false; S.ride = 0;
  flingObs(S.z + 12, 1e9, true);   // 先に置いてあった物は、吹きとばして、どける
  if (n.boss !== 'kage') window.UI && window.UI.boss(S.boss, true); if (n.boss !== 'futon' && n.boss !== 'kage' && n.boss !== 'king') window.UI && window.UI.cutin && window.UI.cutin(); window.SND && window.SND.play('roar2'); shake(0.3);
}
function bossTick(dt, n) {
  const b = S.boss; b.t += dt;
  if (b.dead > 0 && b.d.last) { if (BK.FB.lastTick(b, dt)) afterLast(); return; }
  if (b.dead > 0) {   // たおした: 主人公が着地したら立ち止まり、ふり向いて見せ場へ
    b.dead += dt; if (b.id === 'kage' && b.show) { if (BK.FB.finTick(b, dt)) { S.cine = ''; hideShades(); if (S.course !== 'rush') return startEnding(2); clearBoss(); S.bossDone = true; S.nightT = S.nl; towerNext(); } return; }
    if (!b.show) { if (!S.air && !overPit() && S.y < 0.3 || b.dead > 2.5) { b.show = 0.001; S.cine = 'win'; S.ride = 0; S.power = 0; window.SND && window.SND.play('shift'); } return; }
    winStep(dt);
    if (b.show > WIN.len) { S.cine = ''; hideShades(); clearBoss(); S.bossDone = true; S.nightT = S.nl; if (S.course === 'rush') towerNext(); }
    return;
  }
  BK.tick(b, dt);
}
// ---- 最後のボスをしまったあと。通しで走って、ぶつかった数が少なければ、裏ボスが出てくる ----
function afterLast() {
  if (S.course === 'rush') { clearBoss(); S.bossDone = true; S.nightT = S.nl; return towerNext(); }   // 塔では、次の階へ
  S.cleared = 1; S.hitsAt = S.hits; S.bossDone = true; const ok = S.course === 'omote' && S.from === 0 && S.hits <= CFG.kageHits; clearBoss();
  startEnding(1); S.ura = ok ? 1 : 0; S.jT = 0;   // ぶつかった数が少なければ、結果が出る所で画面が乱れて、裏ボスが割りこむ
}
// エンディングの画面が乱れて、裏ボスとの対決へ引きこまれる
function uraStep(dt) {
  if (!S.jT && !(S.endT > 2.6 && BK.FB.struck()) && S.endT < 4.5) return;   // 布団をパンッとたたいた瞬間に、最初の乱れ
  const t0 = S.jT, J = BK.FB.JI; S.jT += dt; if (t0 === 0) window.SND && window.SND.play('shutter', 0, 0.6);
  if (t0 < J.main && S.jT >= J.main) { window.SND && window.SND.hush && window.SND.hush(9); window.SND && window.SND.play('jiri'); buzz(60); }
  jiri(BK.FB.jiriK(S.jT)); if (S.jT < J.len) return;
  BK.FB.endOff(); Object.assign(S, { mode: 'play', ended: 0, ura: 0, jT: 0, flip: 0, gap: 14, cine: '', camK: 0, stumble: 0, safe: 0 }); window.UI && window.UI.back(); startBoss({ boss: 'kage' }); S.boss.inT = J.len;
}
// エンディング: まばたきのあと、朝の屋上へ。画面を押すと、布団をたたく
function startEnding(n) { S.ended = n; S.mode = 'ending'; S.endT = -0.45; S.stumble = 0; S.duel = ''; S.gauge = null; S.stop = 0; ptrs.clear(); window.UI && window.UI.eyes(true); }
const endOn = () => S.ended > 0 && S.endT >= 0 && (S.mode === 'ending' || S.mode === 'result');
function endStep(dt) {
  const t0 = S.endT; S.endT += dt;
  if (t0 < 0 && S.endT >= 0) {
    clearBoss(); hideShades(); freePlats(true); clearCourse(); for (const o of S.obs) if (o.o) freeOb(o); for (const it of S.items) freeItem(it); for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); }
    Object.assign(S, { obs: [], items: [], ents: [], corner: null, zone: null, hills: [], hillEnd: 0, walls: [], holes: [], pads: [], power: 0, ride: 0, x: 0, tx: 0, y: 0, vy: 0, air: false, slide: 0, safe: 0, flip: 3, gap: 14, cine: 'end', camK: 1, shake: 0, dawn: 0 }); yawnMesh.visible = false;
    setBiome(0, { biome: 3 }); BK.FB.endOn(S.z, S.ended >= 2, H); window.UI && window.UI.eyes(false); window.UI && window.UI.ending && window.UI.ending(S.ended); window.SND && window.SND.play('dawn');
  }
  if (S.endT >= 0) BK.FB.endTick(dt); if (S.ura) return uraStep(dt); if (S.omen) { const q = BK.FB.omenTick(dt); if (q !== S.omQ) { S.omQ = q; if (q === 1 && window.SND && window.SND.hush) window.SND.hush(60); if (q === 2) { S.omT = S.endT; save.omen = 1; keep(); } window.UI && window.UI.omen && window.UI.omen(q); } if (q === 2 && S.endT - S.omT > 14) endNext(); }
  else if (S.endT > 12 && S.endT - (S.endTap || 0) > 5) endNext();
}
// エンディングの次: 裏ボスにまだ会っていなければ、その気配と条件を見せてから、結果へ
const omenDue = () => S.ended === 1 && S.course === 'omote' && !save.kage && !(S.from === 0 && S.hitsAt <= CFG.kageHits) && !!BK.FB.kage;
function endNext() {
  if (!S.omen && omenDue()) { S.omen = 1; S.omQ = 0; BK.FB.omenOn(H); window.UI && window.UI.omen && window.UI.omen(0, { hits: S.hitsAt | 0, max: CFG.kageHits, from: S.from | 0, skip: !!save.omen }); return; }
  if (S.omen && S.omQ < 2 && !save.omen) return;
  if (S.omen) { S.omen = 0; BK.FB.omenOff(); BK.FB.endPose(hero, H, applyPose); window.SND && window.SND.hush && window.SND.hush(0); } finish();
}
function endTap() { if (S.mode !== 'ending' || S.endT < 0.4) return; if (S.omen) { if (S.omQ === 2 && S.endT - S.omT > 1.2) endNext(); return; } if (BK.FB.beat()) S.endTap = S.endT; }
// ---- 眠らない塔: 1体たおすごとに、力を1つえらんで、上の階へ ----
function towerNext() {
  S.towerTop = S.night + 1; if (S.night >= window.TOWER.length - 1) { S.clear = true; return finish(); }
  const bag = window.POWERS.filter(p => p.again || !S.pw[p.id]).map(p => [rnd(), p.id]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(p => p[1]);
  S.picking = bag; S.camK = 0; window.UI && window.UI.pick && window.UI.pick(bag, S.night + 2);
}
function choosePower(i) {
  if (!S.picking) return; const id = S.picking[i] || S.picking[0]; S.picking = null; S.pw[id] = 1;
  if (id === 'life') S.lives = Math.min(3, S.lives + 1); if (id === 'full') S.gap = CFG.gapMax;
  S.dawn = 0.43; S.blink = 0; S.cine = ''; S.camK = 0;
}
// まくらなどを落とす
function throwQ(b) {
  for (let i = b.q.length - 1; i >= 0; i--) {
    const q = b.q[i]; if (b.t < q.at) continue; b.q.splice(i, 1);
    const tz = S.z + S.speed * CFG.bossLead, type = q.type === 'big' ? 'bmakura' : 'makura', o = models[type].clone(); scene.add(o);
    S.ents.push({ kind: 'drop', type, x: LANES[q.lane], tz, t: 0, o, m: mark(LANES[q.lane], tz, 0xff4a2a), sx: b.x });
    b.tx = LANES[q.lane]; b.toss = 0.22; window.SND && window.SND.play('dash', 0.25);
  }
}
function bossHit() {
  const b = S.boss; if (!b || b.dead > 0) return;
  b.hp--; b.hurt = 0.5; hitStop(0.1); shake(0.45); buzz(40);
  const p = V.set(b.x, b.d.sky ? 3 : 1.6, -(S.z + b.dist) + 0.8);
  hitMark(p.clone(), 3.4); starBurst(p, 10, b.d.color, 0.9, 6); burst(p, 0xffffff, 30, 5, 3, 6, -S.speed);
  window.SND && window.SND.play('hit'); window.SND && window.SND.play('boyon'); window.UI && window.UI.flash('good');
  comboUp(2); addScore(CFG.bossHitPt * n_mul(), heroPos().clone().setY(1.9), 'deep', ''); pushFuton(CFG.bossHitPush);
  if (b.hp <= 0) {
    BK.stop(b); b.place = false; b.ry = b.py = 0; b.run = 1; b.stars = 0; b.dead = 0.001; hitStop(0.22); shake(0.7); b.q = [];
    for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); } S.ents = [];
    for (const o of S.obs) if (!o.pit && !o.done && o.z > S.z) { o.done = true; o.fly = 0.001; o.vx = (o.x >= 0 ? 1 : -1) * 6; }
    addScore(CFG.bossPt * n_mul(), heroPos().clone().setY(2.4), 'deep', b.d.name + 'をたおした'); pushFuton(CFG.bossPush);
    S.logB += ' ' + (LOGB[b.id] || b.id) + Math.round(S.t - S.bossT0) + '秒'; S.bossBeat = (S.bossBeat || 0) + 1; save.boss = save.boss || {}; save.boss[b.id] = (save.boss[b.id] || 0) + 1; keep();
    window.SND && window.SND.play('best'); window.SND && window.SND.play('roar');
  }
  window.UI && window.UI.boss(b);
}
const n_mul = () => nightCfg(S.night).mul;
function bossMove(dt) {
  const b = S.boss; if (!b) return;
  const o = b.o, near = (b.wd || S.speed * CFG.bossLead + CFG.bossDist) + (b.hurt > 0 ? b.hurt * 5 : 0), size = CFG.bossSize * (b.d.size || 1);
  if (!b.place) { b.dist += (near - b.dist) * Math.min(1, dt * (b.dist > near ? 4 : 6)); b.x += (b.tx - b.x) * Math.min(1, dt * 7); }
  if (b.hurt > 0) b.hurt -= dt; if (b.toss > 0) b.toss -= dt; if (b.off > 0) b.off -= dt;
  const hop = Math.abs(Math.sin(b.t * (b.d.sky ? 1.6 : 7))), sq = b.toss > 0 ? Math.sin(b.toss / 0.22 * Math.PI) : 0;
  if (!(b.m && b.m.own)) {
    o.position.set(b.x, (b.place ? b.py || 0 : b.d.sky ? 0.5 + Math.sin(b.t * 1.6) * 0.35 : hop * (b.d.hop === undefined ? 0.38 : b.d.hop)) + (b.y || 0), -(S.z + b.dist));
    if (b.place && !b.face) { const near = Math.abs(o.position.z - camera.position.z) < 3.3 && Math.abs(b.x - camera.position.x) < 3.1; if (near) o.position.y -= 60; }   // うしろから突進してくる時、カメラが体の中に入る間だけ映さない
    o.rotation.set(-sq * 0.3 + (b.hurt > 0 ? -b.hurt * 1.1 : 0), (b.ry || 0) + Math.sin(b.t * 2.1) * 0.12, Math.sin(b.t * 3.3) * 0.06 + (b.hurt > 0 ? Math.sin(b.t * 60) * 0.12 : 0));
    o.scale.set(1 + sq * 0.12, 1 - sq * 0.14 + (b.d.sky ? 0 : (1 - hop) * 0.05), 1).multiplyScalar(Math.min(size * clamp(b.dist / 18, 1, 1.5), b.top && !b.d.sky && CEIL[biome.id] ? (CEIL[biome.id] - 0.5) / b.top : 9));   // 速い夜は遠くを走るので、その分だけ大きく見せる
  }
  BK.act(b, dt);
  if (b.dead > 0 && b.d.last) o.visible = false;
  else if (b.dead > 0 && b.id === 'kage') { if (!b.show) b.dist += (5.2 - b.dist) * Math.min(1, dt * 5); }   // 決着の場面（final.js の finPose が置く）
  else if (b.dead > 0) {   // ふらふらしながら、ふくらんで、爆発する
    if (b.show) b.dist += (12 - b.dist) * Math.min(1, dt * 9); const q = smooth((b.show || 0) / WIN.boom), w = 1 + q * 0.45 + Math.sin(b.t * 40) * 0.05 * q;
    o.visible = true; o.position.set(b.x + Math.sin(b.t * 55) * 0.12 * q, b.d.sky ? 0.5 : 0, -(S.z + b.dist)); o.rotation.set(-0.25, Math.sin(b.t * 7) * 0.5 * (1 - q), Math.sin(b.t * 9) * 0.22); o.scale.setScalar(size * 1.15 * w);
    if ((b.show || 0) >= WIN.boom) o.visible = false; else if (rnd() < dt * 30) starBurst(o.position.clone().setY(o.position.y + 2), 2, b.d.color, 0.6, 4);
  }
  if (S.mode === 'fall') o.visible = false;
}

// ---- 手応え ----
function hitStop(t) { if (!REDUCE) S.stop = Math.max(S.stop, t); }
function shake(amp) { if (!REDUCE) { S.shake = 0.3; S.shakeAmp = Math.max(S.shakeAmp, amp); } }
const P3 = new THREE.Vector3(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
function heroPos(out) { const p = (out || P3).set(S.x, S.y, -S.z); crsMap(p); return p; }
function addScore(pt, p, kind, sub) {
  if (S.dbl > 0) pt *= 2; if (S.pw.score) pt *= 1.5;
  pt = Math.round(pt / 10) * 10; S.score += pt;
  if (p) window.UI && window.UI.pop(p, '+' + pt.toLocaleString(), kind, sub || '');
}
function comboUp(n = 1) { S.combo = Math.min(S.combo + n, CFG.comboMax); S.comboT = CFG.comboKeep; }
const comboMul = () => 1 + Math.max(0, S.combo - 1) * CFG.comboStep;
function pushFuton(m) { S.gap = Math.min(CFG.gapMax, S.gap + m); }

// 取ってはいけない物を取った
function badItem(it) {
  it.dead = 0.001; const p = it.o.position.clone();
  if (S.power > 0 || S.ride > 0) { burst(p, 0xb04dff, 16, 3, 2.5, 5, -S.speed * 0.5); window.SND && window.SND.play('poff'); return; }   // はね飛ばしている間は、効かない
  const isNew = !save.items[it.kind]; save.items[it.kind] = (save.items[it.kind] || 0) + 1; S.bads = (S.bads || 0) + 1;
  S.combo = 0; S.gap -= it.d.bad === 'pull' ? CFG.badPull : CFG.badLoss; S.look = 0.6;
  if (it.d.bad === 'drowsy') S.drowsy = CFG.drowsyTime; else if (it.d.bad === 'heavy') S.heavy = CFG.heavyTime; if (roomId === 'don' && it.kind === 'oomori') S.heavy = CFG.heavyTime;   /* まんぷく丼のごはんは、体も重くなる */
  burst(p, 0x9a4dff, 22, 3, 2.4, 4, -S.speed * 0.4); shake(0.3); buzz(30); window.UI && window.UI.flash('bad'); window.SND && window.SND.play('yawn'); window.SND && window.SND.play('boyon');
  window.UI && window.UI.pop(p, '', 'micro', window.FXNAME[it.d.bad]); window.UI && window.UI.caught(it.kind, isNew); hint('bad');
}
// 拾い物の効き目
function itemFx(fx) {
  if (fx === 'power') { S.power = CFG.powerTime; window.UI && window.UI.cutin && window.UI.cutin(); hint('power'); }
  else if (fx === 'power3') S.power = Math.max(S.power, 3);
  else if (fx === 'heal') { if (S.lives < 1) S.lives = 1; window.SND && window.SND.play('wake'); window.UI && window.UI.flash('good'); }
  else if (fx === 'nap') S.lives = Math.min(2, S.lives + 1);
  else if (fx === 'combo') comboUp(3);
  else if (fx === 'combo2') comboUp(2);
  else if (fx === 'push') { S.gap = Math.min(CFG.gapMax, S.gap + 3.5); burst(heroPos().clone().setY(1), 0x8fd8ff, 40, 4, 3, 5, -S.speed * 0.5); }
  else if (fx === 'shield') S.shield = 1;
  else if (fx === 'magnet') S.magnet = CFG.magnetTime;
  else if (fx === 'calm') S.calm = CFG.calmTime;
  else if (fx === 'double') S.dbl = CFG.doubleTime;
  else if (fx === 'slow') S.slow = CFG.slowTime;
  else if (fx === 'ride') { S.ride = CFG.rideTime; S.rideKind = 'bike'; S.drowsy = S.heavy = 0; shake(0.2); ring(V.set(S.x, 0, -S.z), 0xffd45a, 0.4, 3.2, 0.4); }
  else if (fx === 'shout') {   // 声で、前の物をまとめてふき飛ばす
    let n = 0; for (const ob of S.obs) { if (ob.pit || ob.done || ob.fly || ob.z < S.z || ob.z > S.z + CFG.shoutLen) continue; ob.fly = 0.001; ob.vx = (ob.x >= S.x ? 1 : -1) * (6 + rnd() * 5); ob.done = true; n++; burst(V.set(ob.x, 1, -ob.z), 0xffe9a0, 10, 3, 2.5, 5, -S.speed * 0.3); }
    for (let i = 0; i < 3; i++) ring(V.set(S.x, 0, -S.z), 0xffe9a0, 0.4 + i * 0.5, 4 + i * 2.5, 0.35 + i * 0.12); shake(0.3); if (n) window.SND && window.SND.play('whoosh');
  }
}

function collect(it) {
  if (it.zone && S.zone) S.zone.got++;
  if (it.d.bad) return badItem(it);
  if (isRide(it.rk)) { for (const q of S.items) if (q.rk && q !== it) q.dead = 0.001; window.SND && window.SND.play('start'); }
  else if (it.rk) { S.rkOn = true; for (const q of S.items) if (q.rk && q !== it) q.dead = 0.001; if (!save.items.alarm) save.items.alarm = 1; window.SND && window.SND.play('alarm', 0, 1.2); }
  const n = nightCfg(S.night), coffee = it.kind === 'coffee';
  comboUp(); const hot = danger() > 0.6;
  const pt = it.d.pt * pullMul() * n.mul * comboMul();
  S.got++; S.found[it.kind] = (S.found[it.kind] || 0) + 1; if (!coffee) S.list.push(it.kind);
  const isNew = !save.items[it.kind]; save.items[it.kind] = (save.items[it.kind] || 0) + 1;
  pushFuton(it.push || it.d.push || 0);
  if (it.d.fx && !it.rk) { itemFx(it.d.fx); if (it.kind === 'skate') S.rideKind = 'board'; if (it.d.fx === 'ride') rideCourse(S.rideKind); }
  const p = it.o.position.clone();
  burst(p, hot ? 0xffd45a : 0xfff2c0, coffee ? 6 : 18, coffee ? 1.8 : 3, 2.2, 5, -S.speed * 0.5);
  if (!coffee) { ring(V.set(S.x, 0, -S.z), hot ? 0xffc23a : 0xffffff, 0.3, 2.0, 0.35); hitStop(hot ? CFG.stopDeep : CFG.stopCatch); S.kick = 1; starBurst(p, hot ? 8 : 6, hot ? 0xffc23a : 0xfff2c0, hot ? 0.75 : 0.6, 3.2); buzz(hot ? 18 : 8); }
  else starBurst(p, 1, 0xfff2c0, 0.34, 1.4);
  it.dead = 0.001;
  if (it.kind === 'gyudon') { S.gyudon++; shake(0.2); pushFuton(99); S.power = Math.max(S.power, 2.5); }
  window.SND && window.SND.play(it.kind === 'gyudon' ? 'gyudon' : hot && !coffee ? 'deep' : 'catch', S.combo);
  if (coffee) window.SND && window.SND.play('cup'); else if (it.kind === 'camera') window.SND && window.SND.play('shutter');
  addScore(pt, coffee ? null : p, hot ? 'deep' : 'pt', hot && !coffee ? pick(LINES.deep) : it.d.fx ? window.FXNAME[it.d.fx] : ''); if (coffee) S.score += 0;
  if (!coffee || isNew) window.UI && window.UI.caught(it.kind, isNew);
}
function nearMiss(ob, jumped, slid) {
  const n = nightCfg(S.night); comboUp(); S.near++; if (slid) S.slides = (S.slides || 0) + 1; else if (jumped) S.jumps++;
  pushFuton(CFG.nearPush); S.kick = 1;
  const p = heroPos().clone(); p.y += 1.3;
  addScore((jumped ? CFG.jumpPt : CFG.nearPt) * pullMul() * n.mul * comboMul(), p, 'near', slid ? LINES.slide[0] : jumped ? LINES.jump[0] : pick(LINES.near));
  burst(V.set(ob.x, 0.8, -ob.z), 0xbfe0ff, 10, 2.5, 1.5, 3, -S.speed * 0.4); starBurst(V.set((ob.x + S.x) / 2, 1.0 + S.y, -S.z), 4, 0xbfe0ff, 0.5, 2.6); window.UI && window.UI.lines && window.UI.lines(); buzz(12);
  window.SND && window.SND.play('dash', jumped ? 0.3 : 0.9);
  if (S.guide < window.GUIDE.length && window.GUIDE[S.guide][0] === 'near') { S.guide++; S.guideT = 0; }
}
function crash(ob) {
  if (inZone() && S.zone.kind === 'bike' && S.power <= 0) {   // 自転車の道は、ぶつかると痛い（ギターの1回ぶんは、ふせぐ）
    const rd = S.ride; S.ride = 0; hurt(CFG.bikeHit); S.ride = rd; ob.fly = 0.001; ob.vx = (ob.x >= S.x ? 1 : -1) * (6 + rnd() * 3); ob.done = true; hitMark(V.set(ob.x, 1.1, -S.z - 0.4), 1.6); window.SND && window.SND.play('boyon'); hint('hit'); return;
  }
  if (S.power > 0 || S.ride > 0 || S.shield > 0) {   // 無敵の間・乗り物の間・ギターの1回ぶんは、はじきとばす
    if (S.power <= 0 && S.ride <= 0) S.shield = 0;
    ob.fly = 0.001; ob.vx = (ob.x >= S.x ? 1 : -1) * (5 + rnd() * 4); ob.done = true; hitStop(0.05); shake(0.2);
    burst(V.set(ob.x, 1, -ob.z), 0xffd45a, 24, 4, 3, 6, -S.speed * 0.6); hitMark(V.set(ob.x, 1.1, -S.z - 0.4), 1.5); starBurst(V, 6, 0xffd45a, 0.7, 4); window.SND && window.SND.play('hit'); window.SND && window.SND.play('boyon'); buzz(20); addScore(CFG.nearPt * nightCfg(S.night).mul, heroPos().clone().setY(1.5), 'deep', ''); return;
  }
  S.hits++; S.safe = CFG.safeTime; S.stumble = CFG.stumbleTime; S.combo = 0; S.gap -= CFG.hitLoss; S.slow = 0.4; S.look = 0.9;
  ob.fly = 0.001; ob.vx = (ob.x >= S.x ? 1 : -1) * (7 + rnd() * 3); ob.done = true;
  const p = heroPos().clone(); p.y += 0.8; burst(p, 0xffffff, 26, 3.4, 2.8, 4, -S.speed * 0.4); hitStop(CFG.stopHit); shake(0.55);
  hitMark(V.set((ob.x + S.x) / 2, Math.min(1.4, ob.h * 0.7 + 0.3) + S.y, -S.z - 0.35), 1.7); window.SND && window.SND.play('hit'); buzz(45);
  window.SND && window.SND.play(ob.type === 'sheep' ? 'sheep' : 'boyon'); window.SND && window.SND.play('whoosh'); window.SND && window.SND.play(Math.random() < 0.5 ? 'roar' : 'roar2'); window.UI && window.UI.flash('bad');
  hint('hit');
}
function captured(pit) {
  S.hold = 0; if (S.cleared && S.lives <= 0) return startEnding(1);   // 裏ボスに負けても、夜をこえたことは変わらない
  S.pit = !!pit;
  if (S.lives > 0) {   // マイクロスリープ: 一瞬だけ寝て、すぐ目が覚める
    S.lives--; S.micro = true; S.mode = 'micro'; S.microT = CFG.microTime; S.sinceMicro = 0;
    window.SND && window.SND.play('micro'); window.UI && window.UI.eyes(true); return;
  }
  S.mode = 'fall'; S.playK = 0; S.fallT = 0; S.cine = 'fall'; S.camK = 1; S.stumble = 0; S.safe = 0; if (fu) fu.bite = 0;   // 視点は、ぱっと切りかえる（動かすと、布団の中を通ってしまう）
  hitStop(0.07); window.UI && window.UI.flash('bad'); buzz(60);
  for (const o of S.obs) if (!o.pit && o.o && o.z > S.z - 4 && o.z < S.z + 18) o.o.visible = false;   // 場面のじゃまになる物は、どける
  if (S.boss) { BK.stop(S.boss); S.boss.o.visible = false; BK.FB.off(); } S.fly = null; S.duel = ''; S.lidK = 0;
  for (const it of S.items) if (it.o && it.z > S.z - 4 && it.z < S.z + 18) it.o.visible = false; for (const e of S.ents) { if (e.o) e.o.visible = false; if (e.m) e.m.visible = false; }
  window.SND && window.SND.play('fall');
}

// ================================================================ 1コマ進める
function reset() {
  hideGoal(); BK.FB.endOff(); S.omen = S.ended = S.cleared = S.flip = S.endT = S.endTap = S.ura = S.jT = 0; S.endless = CFG.endless === 2 && save.course === 'endless';
  freePlats(true); clearCourse(); if (zoneGate) zoneGate.visible = false;
  for (const o of S.obs) if (o.o) freeOb(o); for (const it of S.items) freeItem(it); for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); }
  Object.assign(S, { bossPlan: null, boss1st: '', mode: 'intro', t: 0, z: 0, x: 0, y: 0, vy: 0, tx: 0, gap: 5.5, night: 0, nightT: 0, dawn: 0, safeLane: 1, score: 0, got: 0, combo: 0, comboT: 0, hits: 0, near: 0, jumps: 0, micro: false, microT: 0, sinceMicro: 99,
    gyudon: 0, alarm: 0, alarmNight: -1, power: 0, safe: 0, stumble: 0, obs: [], items: [], ents: [], found: {}, list: [], fallT: 0, stop: 0, slow: 0, corner: null, cornerAt: CFG.cornerFirst, turns: 0, plats: [], pads: [], walls: [], holes: [], hills: [], hillEnd: 0, gimAt: 70, lastGim: '', forkN: 0, bridges: 0, lane1N: 0, smash: 0, platT: 0, padN: 0, padAir: false, slides: 0, rkOn: false, rkOff: 0, zone: null, zoneDone: false, zones: 0, zoneAll: 0, golds: 0, rests: 0, turnsL: 0, turnsR: 0, misBase: 0, misDone: 0, slide: 0, slideBuf: 0, shield: 0, dbl: 0, calm: 0, magnet: 0, ride: 0, drowsy: 0, heavy: 0, shake: 0, shakeAmp: 0, guide: save.plays ? 99 : 0, guideT: 0, hintT: 0, hintText: '',
    jumpBuf: 0, air: false, fell: false, introT: 0, cine: 'intro', evT: 6, lives: 1, minGap: 99, blink: 0, pit: false, rowN: 0, kick: 0, look: 0, gyuDone: false, shifts: 0, deepT: 0, jumps: 0, pw: {}, picking: null, clear: false, towerT: 0, towerTop: 0, fly: null, flyK: 0, duel: '', gauge: null, lidK: 0, hold: 0, bal: 0, balV: 0, up: false, upUsed: false, upId: undefined, rideOff: undefined });
  suckMesh.visible = yawnMesh.visible = false; if (fu) { fu.rest = 0; fu.lunge = 0; } clearBoss();
  if (hero) { hero.visible = true; hero.rotation.set(0, 0, 0); }
  S.course = memberLv() >= 2 ? (S.want === 'rush' ? 'rush' : save.course === 'ura' ? 'ura' : 'omote') : 'omote'; S.bossBeat = 0;   // 裏の夜・眠らない塔は、ごはんプラン
  S.lv = plainOn() ? 0 : memberLv();
  const sn = S.course === 'omote' ? clamp(DBG.from | 0, 0, window.NIGHTS.length) : S.course === 'rush' ? clamp(DBG.from | 0, 0, window.TOWER.length - 1) : 0; S.from = sn;   // いつも第1夜から（DBG.from は、確かめる時だけ）
  S.ranked = S.course === 'omote' && !S.endless && sn === 0 && S.lv === 0; if (window.GHRank) window.GHRank[S.ranked ? 'start' : 'drop']('hori-dash');   // イベントの順位: 数えるのは、表の夜を初めから、月額メンバーのおまけなしで走った時だけ（部品がなければ何もしない）
  setBiome(sn); startNight(sn, true);
}
// 遊び方の記録（イベントの順位の確認用）: 1夜ごとに、点・秒・短い説明。切るのは、次の夜が始まる時と、遊び終わった時
const LOGB = { makura: '枕', kuma: '熊', hitsuji: '羊', orgel: '鳴', baku: '獏', kotatsu: '炬', tsuki: '月', king: '王', futon: '布団', kage: '影' };
const logAt = () => ({ n: Math.round(S.score / 10) * 10, t: S.t, z: S.z, got: S.got, hits: S.hits, near: S.near, up: S.micro ? 1 : 0 });
function logNight(first) {
  const a = logAt(), b = S.log0; if (first) { S.logs = { n: [], t: [], p: [] }; S.logB = ''; S.log0 = a; return; }
  const L = S.logs;
  L.n.push(a.n - b.n); L.t.push(Math.round((a.t - b.t) * 10) / 10); L.p.push(('走' + Math.round(a.z - b.z) + 'm 拾' + (a.got - b.got) + ' 当' + (a.hits - b.hits) + ' 避' + (a.near - b.near) + (a.up > b.up ? ' 起' : '') + S.logB).slice(0, 40)); S.logB = ''; S.log0 = a;
}
function startNight(i, first) {
  logNight(first); const n = nightCfg(i);
  hideGoal(); S.night = i; S.nightT = 0; S.cofZ = first ? 0 : S.z; S.dry = 0; S.speed = n.speed; S.gyuDone = false; S.megDone = false; S.bossDone = false; S.zoneDone = false; S.zone2 = false; S.nl = S.course === 'rush' ? CFG.rushLen : n.last ? CFG.lastLen : n.len || CFG.nightLen; if (n.last) S.zoneDone = true; clearBoss();
  const z0 = S.nightZ = first ? 0 : S.z;
  S.nightEnd = z0 + n.speed * S.nl + (first ? n.speed * CFG.introLen : 0); S.genZ = z0 + n.speed * (CFG.nightRest + (first ? CFG.introLen * 0.6 : 0)); S.evT = 5 + rnd() * 3;
  for (let k = 0; k < 5; k++) addItem('coffee', 0, 0.55, S.genZ - n.speed * (0.5 + 0.28 * (4 - k)));   // 始まりは、よける物を置かない。コーヒーだけを、まっすぐ並べる
  if (window.UI) window.UI.night(i, n, first);
}
// 空を飛んでいる時の、上と下
function lift(v, tap) { const f = S.fly; if (!f || S.mode !== 'play') return false; if (f.free) return true; const r = f.r + v; if (tap && r >= f.rows.length) f.r = 0; else f.r = clamp(r, 0, f.rows.length - 1); window.SND && window.SND.play('shift2', 0, v > 0 ? 1.25 : 0.95); buzz(8); return true; }
function slide() {
  if (S.play) return;
  if (S.fly) return lift(-1);
  if (winOn() || faceOn()) return;
  if (S.mode !== 'play' || S.ride > 0 || inZone()) return;
  if (S.air) { S.vy = Math.min(S.vy, -CFG.jumpV * 1.5); S.slideBuf = 0.3; return; }   // 空中では、すぐ下りて、着いたらすべりこむ
  if (S.stumble > 0.42) { S.slideBuf = 0.25; return; }
  S.slide = CFG.slideTime; S.slideBuf = 0; window.SND && window.SND.play('dash', 0.25); burst(V.set(S.x, 0.1, -S.z), 0xfff0d0, 10, 2.2, 0.6, 3, -S.speed * 0.2);
}
function jump(tap) {
  if (S.play) { BK.press(0); return; }
  if (S.fly) return lift(1, tap === true); if (S.duel === 'mash' || S.duel === 'lids') return;
  if (S.dawn > 0.5 && S.dawn < CFG.dawnLen - 1.5) { S.dawn = 0.43; return; }   /* 夜明けの場面も、押すと先へ進める */
  if (faceOn()) { if (S.boss.face > 0.6) S.boss.face = 99; return; }   /* 向かい合う場面も、押すと先へ進める */
  if (winOn()) { if (BK.FB.finOn()) { if (S.boss.show > BK.FB.FIN.shades) S.boss.show = BK.FB.FIN.len; } else if (S.boss.show > 1.6) S.boss.show = WIN.len; return; }   /* 見せ場は、押すと先へ進める */
  if (!S.air) { S.airN = (S.airN || 0) + 1; S.airPose = ['biceps', 'star', 'nap', 'point'][S.airN % 4]; }
  if (inZone() && S.zone.kind !== 'gita') return;
  if (S.mode !== 'play') return;
  S.slide = 0;
  if (!S.air && S.stumble <= 0.42) { S.vy = CFG.jumpV; S.air = true; S.jumpBuf = 0; window.SND && window.SND.play('dash', 0.5); burst(V.set(S.x, 0.1, -S.z), 0xffffff, 6, 1.6, 0.8, 3); if (S.guide < window.GUIDE.length && window.GUIDE[S.guide][0] === 'jump') S.guideOk = true; }
  else S.jumpBuf = CFG.jumpBuffer;
}

function update(dt) {
  if (jr.k > 0) jr.k = Math.max(0, jr.k - dt * 3); S.t += dt; if (S.picking) { if (DBG.auto) choosePower(0); return; }
  if (S.mode === 'title') { S.z += 9 * dt; S.phase += dt * 11; S.gap = 6.2 + Math.sin(S.t * 0.9) * 0.8; placeChunks(); }
  else if (S.mode === 'intro') {
    S.introT += dt; const k = S.introT / CFG.introLen;
    S.z += S.speed * smooth(k * 2) * dt; S.phase += dt * 14; S.gap = lerp(5.5, CFG.gapStart, smooth(k)); placeChunks(); genRows();
    if (k >= 1) { S.mode = 'play'; S.cine = ''; }
  }
  else if (S.mode === 'play') play(dt);
  else if (S.mode === 'micro') {
    S.microT -= dt; S.z += S.speed * 0.4 * dt; placeChunks();
    if (S.microT <= 0) {
      S.mode = 'play'; S.gap = CFG.microGap; S.safe = 1.8; S.stumble = 0; S.vy = 0; S.y = 0; S.air = false; S.fell = false;
      { const hh = S.holes.find(h => S.z > h.s0 - 1 && S.z < h.s1); if (hh) S.x = S.tx = hh.lanes[0].x; }   /* 橋の上で目が覚めたら、じょうぶな橋の上に立たせる */
      if (S.pit) { let ok = false; while (!ok) { ok = !S.obs.some(o => o.pit && Math.abs(o.z - S.z) < 2.6); if (!ok) S.z += 1; } }
      const p = heroPos().clone(); p.y += 1.2; burst(p, 0xffffff, 34, 4, 3.2); shake(0.3);
      window.UI && window.UI.eyes(false); window.UI && window.UI.pop(p, '', 'micro', pick(LINES.micro)); window.SND && window.SND.play('wake'); hint('micro');
    }
  } else if (S.mode === 'fall') {
    S.fallT += dt; S.z += S.speed * Math.max(0, 1 - S.fallT * 1.6) * dt; S.gap = lerp(S.gap, -1.4, Math.min(1, dt * 5)); placeChunks();
    if (S.fallT > 0.55 && S.fallT - dt <= 0.55) { shake(0.5); burst(V.set(S.x, 1, -S.z), 0xf0f0ff, 60, 4.5, 3.5, 3); window.SND && window.SND.play('futon'); window.UI && window.UI.eyes(true, true); }
    if (S.fallT > 1.7) finish();
  }
  else if (S.mode === 'ending') endStep(dt);
  goalStep(dt); moveThings(dt);
}

function play(dt) {
  const n = nightCfg(S.night); if (S.course === 'rush') S.towerT += dt;
  // ---- 夜の進み ----
  if (S.dawn > 0) {
    S.dawn -= dt;
    if (S.dawn < 0.42 && S.blink === 0) { S.blink = 1; window.UI && window.UI.eyes(true); }
    if (S.dawn <= 0) {   // まばたきの間に、次の夜の場所へ
      for (const o of S.obs) if (o.o) freeOb(o); for (const it of S.items) freeItem(it); for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); }
      S.obs = []; S.items = []; S.ents = []; suckMesh.visible = yawnMesh.visible = false; S.cine = ''; S.camK = 0; S.blink = 0; S.x = S.tx = 0; S.safeLane = 1;
      setBiome(S.night + 1); startNight(S.night + 1); window.UI && window.UI.eyes(false);
    }
  } else if (S.boss) { bossTick(dt, n); if (S.mode !== 'play' || S.picking) return; }
  else {
    S.nightT += dt * (S.spN === undefined ? 1 : S.spN / S.speed);   // 夜は、走った長さで進む（乗り物に乗れば、朝が早く来る）
    if (S.nightT >= S.nl && n.boss && !S.bossDone) { if (!S.zone) startBoss(n); }   // 乗り物の区間の間は待つ（ロケットの終わりが、空で戦うボスを地面へ落とさないように）
    else if (!S.goalZ && !S.zone && (S.nightT >= S.nl || !n.boss && S.nightEnd - S.z < 95)) setGoal(S.nightT >= S.nl ? S.z + S.speed * 1.25 : S.nightEnd);
    else if (S.goalZ && !S.zone && S.z >= S.goalZ - 0.4) {   // 朝の障子をつき破って、夜明け
      S.nightT = S.nl; breakGoal(); S.safe = CFG.dawnLen; S.stumble = 0; S.slide = 0; S.corner && !S.corner.entered && clearCorner();
      blowItems(45); S.dawn = CFG.dawnLen; S.cine = 'dawn'; S.camK = REDUCE ? 0 : 1; const bonus = Math.round(CFG.dawnPt * n.mul);
      S.score += bonus; pushFuton(CFG.dawnPush);
      if (S.course === 'omote' && save.story < S.night + 1) save.story = Math.min(S.night + 1, window.STORY.length);
      window.SND && window.SND.play('dawn'); window.UI && window.UI.dawn(S.night, bonus);
      for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); } S.ents = []; suckMesh.visible = yawnMesh.visible = false;
    }
  }
  const dawning = S.dawn > 0;
  // ---- 前へ ----
  if (S.stumble > 0) S.stumble -= dt;
  const sp = S.fell ? 0 : (winOn() ? Math.max(0, 1 - S.boss.show * 5) : S.boss ? S.boss.run : 1) * S.speed * (S.stumble > 0 ? 0.55 : 1) * (S.ride > 0 ? CFG.rideSpeed : 1) * (inZone() && S.zone.kind === 'zabu' ? CFG.zoneSpeed : 1) * clamp(1 - slopeAt(S.z) * 1.5, 0.85, 1.25);
  S.spN = sp; S.z += sp * dt; S.phase += dt * (9 + sp * 0.42);
  if (!S.play) S.score += CFG.meterPt * sp * dt * pullMul() * n.mul;   // 眠気の大王の遊びの間は、走った分の点を止める（放っておいて点をかせげないように）
  // ---- 左右 ----
  if (S.laneBufT > 0) { S.laneBufT -= dt; shiftLane(S.laneBuf, true); }
  { const c = S.corner; if (c && c.entered && c.type === 'T' && c.form === 'dan') { const d = S.z - c.s0, lo = d < 6 ? 1 : d < 11.5 ? 0 : -1; if (S.tx * c.dir < lo * CFG.lane - 0.01) S.tx = lo * CFG.lane * c.dir; } }   // 上りと下りの、境のかべの中へは入れない
  if (dawning) S.tx = 0; if (railOn()) railStep(dt, sp);
  // となりの道へは、最初のひとコマで大きく動いて、ぴたっと止まる（ぬるっと流れない）
  if (S.tx !== S.dTo) { if (S.x !== S.tx && !dawning) shiftFx(S.tx > S.x ? 1 : -1); S.dFrom = S.x; S.dTo = S.tx; S.dT = 0; }
  if (S.x !== S.tx) { S.dT += dt; const k = Math.min(1, S.dT / CFG.shiftTime), nx = k >= 1 ? S.tx : lerp(S.dFrom, S.tx, 1 - Math.pow(1 - k, 3)); S.vx = (nx - S.x) / dt; S.x = nx; if (k >= 1 && !S.air) burst(V.set(S.x + (S.dashDir || 0) * 0.2, 0.06, -S.z), 0xfff0d0, 5, 1.2, 0.7, 3); } else S.vx = 0;
  // ---- くぐる ----
  if (S.slide > 0) S.slide -= dt;
  if (S.slideBuf > 0) { S.slideBuf -= dt; if (!S.air) slide(); }
  // ---- とぶ ----
  if (S.jumpBuf > 0) { S.jumpBuf -= dt; if (!S.air) jump(); }
  const gh = groundH(S.x, S.z); if (gh > 0.5) S.platT = (S.platT || 0) + dt;
  if (S.fly && S.fly.free) RIDES.glide(dt);
  else if (S.fly) { const ty = S.fly.rows[S.fly.r] + Math.sin(S.t * 3.1) * 0.07; S.flyV = ty - S.y; S.y += (ty - S.y) * Math.min(1, dt * 11); S.air = true; S.vy = 0; }
  else if (S.air) { S.vy -= CFG.gravity * dt; S.y += S.vy * dt; if (S.y < -0.45) S.fell = true; if (S.y <= gh && S.vy <= 0 && !overPit() && !S.fell) { S.y = gh; S.vy = 0; S.air = false; S.squash = 1; if (S.padAir) { S.padAir = false; S.safe = Math.max(S.safe, 0.3); } burst(V.set(S.x, 0.05, -S.z), 0xfff0d0, 14, 2.4, 0.7, 3); window.SND && window.SND.play('poff'); } }
  else if (overPit()) { S.air = true; S.vy = -1; }
  else if (S.y > gh + 0.3) { S.air = true; S.vy = 0; }   // 高い道のはしから、落ちる
  else S.y = gh;
  // ジャンプ台
  for (const p of S.pads) if (!p.used && !S.air && Math.abs(p.s - S.z) < 0.9 && Math.abs(p.x - S.x) < 0.9 && S.ride <= 0) { p.used = true; S.slide = 0; S.vy = CFG.jumpV * CFG.padV; S.air = true; S.padAir = true; S.airPose = 'biceps'; S.padN = (S.padN || 0) + 1; comboUp(); S.kick = 1; shake(0.2); window.SND && window.SND.play('dash', 0.9); window.SND && window.SND.play('boyon'); buzz(20); ring(V.set(p.x, 0, -p.s), 0xffd060, 0.3, 2.6, 0.35); burst(V.set(p.x, 0.3, -p.s), 0xffe9a0, 18, 3, 4, 6); window.UI && window.UI.pop(heroPos().clone().setY(1.8), '', 'near', LINES.pad[0]); }
  freePlats(false);
  if (S.y < -2.2) { S.fell = false; return captured(true); }
  // ---- 布団との間 ----
  let creep = n.creep * (1 + CFG.creepFar * Math.pow(S.gap / CFG.gapMax, 2));
  if (roomId === 'spa') creep *= 1 + 0.9 * Math.sin(S.t * 1.25);
  if (danger() > 0.6) S.deepT = (S.deepT || 0) + dt;
  if (roomId === 'umou' && rnd() < dt * 14) burst(V.set((rnd() - 0.5) * 9, 2.5 + rnd() * 3, -S.z - 4 - rnd() * 22), 0xffffff, 1, 0.6, 0.4, 0.5, -S.speed * 0.2);   // 羽が舞う
  if (S.pw.slow) creep *= 0.7;
  if (S.alarm > 0) { S.alarm -= dt; creep = -CFG.alarmPush; }
  S.dry = S.boss ? 0 : (S.dry || 0) + dt; if (S.dry > CFG.trailMax && creep > 0) creep *= CFG.dryCreep;   // コーヒーが出てこない間は、布団もゆっくり
  if (S.guide < 2 && S.gap < 9 && creep > 0) creep *= clamp((S.gap - 4) / 5, 0, 1);   // 初めての人が動かし方をおぼえる間は、そばまで来て待つ
  if (dawning) creep = -1.5;
  if (S.heavy > 0) creep = Math.max(creep, n.creep) * CFG.heavyCreep;
  if (S.calm > 0 && creep > 0) creep = 0;
  if (S.ride > 0 && !(inZone() && S.zone.kind === 'bike')) creep = -CFG.ridePush;
  if (inZone()) creep = Math.min(creep, -0.8);
  creep += slopeAt(S.z) * 4;
  if (S.boss && creep > 0) creep = 0;   // ボスの間は、時間ではせまらない。攻撃に当たった時だけ、布団が近づく
  if (inZone() && S.zone.kind !== 'zabu') { S.ride = Math.max(S.ride, 1.05); S.rideKind = S.zone.kind; }
  else if (S.zone && !S.zone.on && S.ride > 0) S.ride = Math.max(S.ride, 0.6);   /* 乗り物を拾ってコースへ入るまでの間 */
  S.gap = Math.min(CFG.gapMax, S.gap - creep * dt); S.minGap = Math.min(S.minGap, S.gap);
  if (S.power > 0) S.power -= dt;
  for (const k of ['ride', 'magnet', 'calm', 'dbl', 'drowsy', 'heavy']) if (S[k] > 0) S[k] = Math.max(0, S[k] - dt);
  S.safe -= dt; S.sinceMicro += dt;
  if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
  if (S.gap <= 0) return captured(false);
  if (S.gap < 4.5) hint('close');

  // ---- 座布団すべり・お題 ----
  if (!S.zone && !S.zoneDone && !dawning && !S.boss && S.rowN > 4) { const r = S.guide < window.GUIDE.length ? '' : memberRide(), k = S.nightT / S.nl; if (r && k > CFG.rideAt && newZone(r) || S.rowN > 6 && k > CFG.zoneAt && (!r || k > 0.45) && newZone()) S.zoneDone = true; }
  if (S.zoneDone && !S.zone2 && !S.zone && !crs && S.nl >= CFG.zone2Len && S.nightT > S.nl * 0.6) { S.zone2 = true; S.zoneDone = false; }
  zoneStep(dt); crsEnd(); S.misT = (S.misT || 0) + dt; if (S.misT > 0.4) { S.misT = 0; misStep(); }
  // ---- 曲がり角 ----
  if (S.corner) { const c = S.corner; if (!c.entered && S.z >= c.s0) enterCorner(c); if (c.dir) { const e = cornerRoom.userData.exits[c.dir]; e.nm.opacity = clamp((c.s0 + CHUNK - 1.5 - S.z) / 3, 0, 1); if (e.vm) e.vm.opacity = clamp((c.s0 + CHUNK - 3 - S.z) / 5, 0, 1); }   // くぐる時に、のれんがカメラをふさがないように消す
    if (c.type === 'T' && !c.entered && c.s0 - S.z < S.speed * 3.2) hint('fork'); if (S.z > c.s0 + CHUNK * 3 + 2) { S.corner = null; S.cornerAt = S.z + CFG.cornerEvery * (0.75 + rnd() * 0.5); } }
  else if (S.z > S.cornerAt && !dawning && !S.boss && !S.zone && !ridePend()) { if (!newCorner()) S.cornerAt = S.z + 40; }
  placeChunks(); if (!dawning && !S.boss) genRows();
  if (wallStep()) return; holeStep(dt); if (!S.zone && monStep(dt, dawning)) return; if (S.hills.length && S.hills[0].s1 < S.z - 90) S.hills.shift();
  // ---- よける物 ----
  for (const ob of S.obs) {
    if (ob.done || ob.fly) continue;
    const dz = ob.z - S.z, hd = ob.dp / 2 + 0.3;
    if (ob.pit) { if (dz < -2.4) { ob.done = true; if (S.y > -0.5) nearMiss(ob, true); } continue; }
    if (dz < hd && dz > -hd) {
      const side = Math.abs(S.x - ob.x) - (ob.w / 2 + CFG.heroR);
      if (ob.high) { if (side < 0) { if (S.slide > 0 && S.y < 0.3) ob.over = true; else if (S.safe <= 0) { crash(ob); if (S.gap <= 0) return captured(false); continue; } } ob.side = 9; continue; }
      if (side < 0 && S.y < ob.h - 0.18 && S.safe <= 0) { crash(ob); if (S.gap <= 0) return captured(false); continue; }
      if (side < 0 && S.y >= ob.h - 0.18) ob.over = true;
      ob.side = Math.min(ob.side === undefined ? 9 : ob.side, side);
    } else if (dz <= -hd) {
      ob.done = true; if (ob.bk && S.safe <= 0 && inZone()) { S.zone.got++; S.smash = (S.smash || 0) + 1; }   // 自転車の道: すき間をぬけた
      if (S.safe <= 0) { if (ob.over) nearMiss(ob, true, ob.high); else if (ob.side !== undefined && ob.side < CFG.nearDist && ob.side >= 0) nearMiss(ob, false); }
    }
  }
  // ---- 拾う物 ----
  for (const it of S.items) {
    if (it.dead) continue;
    const dz = it.z - S.z; if (dz < 0.75 && it.kind === 'coffee') S.dry = 0;
    if ((S.alarm > 0 || S.magnet > 0 || S.ride > 0) && S.duel !== 'glide' && !it.d.bad && dz < 14 && dz > -1) { it.x += (S.x - it.x) * Math.min(1, dt * 5); it.y += (0.6 + S.y - it.y) * Math.min(1, dt * 5); }
    if (Math.abs(dz) < 0.75 && Math.abs(it.x - S.x) < CFG.catchR && Math.abs(it.y - (S.y + 0.7)) < 1.15) collect(it);
  }
  // ---- その夜だけの物 ----
  const h0 = S.nl * 0.25;
  if (S.lives < 1 && !S.megDone && S.course !== 'rush' && S.nightT >= S.nl * 0.3 && !inZone() && !S.corner) {   // 目薬: 体力が減っている時だけ、1夜に1回。今いる道とはちがう、物のない道に出る
    const z0 = S.z + S.speed * 2.4, me = laneOf(S.tx) + 1, free = (l, z) => !S.obs.some(o => !o.done && Math.abs(o.z - z) < 4 && (o.pit || Math.abs(o.x - LANES[l]) < o.w / 2 + 0.7)) && !S.items.some(i => !i.dead && Math.abs(i.z - z) < 1.5 && Math.abs(i.x - LANES[l]) < 0.8);
    for (let k = 0; k < 12 && !S.megDone; k++) { const z = z0 + k * 1.5, ls = [0, 1, 2].filter(l => l !== me && free(l, z)); if (ls.length) { S.megDone = true; addItem('megusuri', LANES[pick(ls)], 0.6, z); window.SND && window.SND.play('bell'); hint('megusuri'); } }
  }
  if (!S.gyuDone && S.nightT >= h0 && S.night % 2 === 1 && S.gyudon < 3) { S.gyuDone = true; addItem('gyudon', LANES[Math.floor(rnd() * 3)], 0.6, S.z + S.speed * 2.6); window.SND && window.SND.play('bell'); hint('gyudon'); }
  // ---- 布団のしかけ（まくら・ひつじ・あくび）----
  S.evT -= dt;
  if (S.evT <= 0 && !dawning && !S.boss && !S.zone && S.nightT < S.nl - 4 && S.guide >= window.GUIDE.length) {
    const opt = [];
    if (roomId === 'kotatsu') opt.push('mikan', 'mikan');
    if (S.night >= CFG.pillowFrom || roomId === 'umou') opt.push('pillow'); if (roomId === 'umou') opt.push('pillow', 'pillow');
    if (S.night >= CFG.sheepFrom && roomId !== 'kotatsu') opt.push('sheep');
    if (S.night >= CFG.yawnFrom) opt.push('yawn');
    const k = opt.length ? pick(opt) : '';
    if (k === 'pillow') throwPillows(); else if (k === 'sheep' || k === 'mikan') sendRunner(k); else if (k === 'yawn') sendYawn();
    S.evT = Math.max(2.6, CFG.eventEvery - S.night * 0.45) * (0.8 + rnd() * 0.5) * (roomId === 'kotatsu' ? 0.7 : roomId === 'umou' ? 0.62 : 1);
  }
  // ---- 遊び方（最初の1回だけ）----
  if (S.guide < window.GUIDE.length) {
    S.guideT += dt; const g = window.GUIDE[S.guide][0];
    const done = (g === 'steer' && Math.abs(S.x) > 1 && S.guideT > 1) || (g === 'jump' && S.guideOk && S.guideT > 1) || (g === 'near' && S.guideT > 7) || (g === 'pull' && S.guideT > 3.4) || (g === 'coffee' && S.guideT > 3.4) || S.guideT > 9;
    if (done) { S.guide++; S.guideT = 0; S.guideOk = false; }
  }
  if (S.hintT > 0) S.hintT -= dt;
}
function overPit() { if (groundH(S.x, S.z) > 0.5) return false; if (holeAt(S.x, S.z)) return true; for (const o of S.obs) if (o.pit && Math.abs(o.z - S.z) < 2 - 0.25) return true; return false; }

function moveThings(dt) {
  const zF = S.z - S.gap;   // 布団の前のふち
  for (let i = S.obs.length - 1; i >= 0; i--) {
    const ob = S.obs[i];
    if (ob.fly) { ob.fly += dt; ob.o.position.x += ob.vx * dt; ob.o.position.y += (3 - ob.fly * 14) * dt; ob.o.position.z -= S.speed * 1.5 * dt; ob.o.rotation.x += dt * 9; ob.o.rotation.z += dt * 6; if (ob.fly > 0.9) { freeOb(ob); S.obs.splice(i, 1); } continue; }
    if (ob.z < zF + 0.6 || ob.z < S.z - 30) {   // 布団にのまれた
      if (ob.o) freeOb(ob);
      S.obs.splice(i, 1); continue;
    }
    if (ob.roll && !ob.done && S.mode === 'play') { ob.z -= ob.roll * dt; ob.o.position.z = -ob.z; ob.o.rotation.x -= dt * 7; }
    if (ob.done && ob.o && !ob.pit) {   // よけた物は、たおれて、布団へ吸われていく（引力が見える。カメラの前もふさがない）
      ob.suck = (ob.suck || 0) + dt; ob.z -= (8 + ob.suck * 60) * dt; ob.o.position.z = -ob.z; ob.o.rotation.x = Math.min(Math.PI / 2, ob.suck * 16);
    } else if (ob.type === 'sheep' && ob.o) ob.o.position.y = Math.abs(Math.sin(S.t * 6 + ob.z)) * 0.14;
  }
  for (let i = S.items.length - 1; i >= 0; i--) {
    const it = S.items[i]; it.spin += dt * 2.4;
    if (it.dead) { it.dead += dt; it.o.position.y += dt * 5; it.o.position.z -= S.speed * dt; it.o.scale.setScalar(Math.max(0.001, 1 - it.dead / 0.2)); if (it.dead > 0.2) { freeItem(it); S.items.splice(i, 1); } continue; }
    if (it.z < zF || it.z < S.z - 12 || S.mode === 'fall') { freeItem(it); S.items.splice(i, 1); continue; }
    // 布団が近いほど、物もうしろへ引かれる（取りそこねると、すぐ吸われる）
    it.o.position.set(it.x, it.y + Math.sin(it.spin * 1.3) * 0.08, -it.z); it.o.rotation.y = it.spin; if (crs) crsMap(it.o.position);
  }
  for (let i = S.ents.length - 1; i >= 0; i--) {
    const e = S.ents[i];
    if (e.kind === 'pillow') {
      e.t += dt; const k = Math.min(1, e.t / CFG.pillowTime);
      const z0 = S.z - S.gap + 2, zz = lerp(z0, e.tz, k);
      e.o.position.set(lerp(e.sx, e.x, k), 0.3 + Math.sin(k * Math.PI) * 5.5 + (1 - k) * 3, -zz); e.o.rotation.set(k * 9, k * 4, 0);
      e.m.material.opacity = 0.5 + 0.5 * Math.sin(e.t * 22); e.m.scale.setScalar(1.5 - k * 0.5);
      if (k >= 1) {
        scene.remove(e.o, e.m); const ob = addOb('makura', e.x, e.tz); ob.o.rotation.y = rnd(); burst(V.set(e.x, 0.3, -e.tz), 0xffffff, 16, 3, 2.5, 5); shake(0.14); window.SND && window.SND.play('poff');
        S.ents.splice(i, 1);
      }
    } else if (e.kind === 'drop') {   // ボスが落とした物: 山なりに飛んで、印の上に落ちる
      e.t += dt; const k = Math.min(1, e.t / CFG.bossFly), bz = S.boss ? S.z + S.boss.dist : e.tz;
      if (e.sky) e.o.position.set(e.x, 0.2 + (1 - k * k) * 15, -e.tz); else e.o.position.set(lerp(e.sx, e.x, k), (e.glow ? 0.75 : 0) * k + (S.boss && S.boss.d.sky ? 3 : 1.4) * (1 - k) + Math.sin(k * Math.PI) * 2.6, -lerp(bz, e.tz, k));
      e.o.rotation.set(k * 7, k * 3, 0); e.m.material.opacity = 0.6 + 0.4 * Math.sin(e.t * 24); e.m.scale.setScalar(1.75 - k * 0.6);
      if (k >= 1) {
        scene.remove(e.m);
        if (e.glow) { e.kind = 'glow'; e.z = e.tz; e.m = null; e.o.rotation.set(0, 0, 0); burst(V.set(e.x, 0.4, -e.tz), 0x9fffe0, 10, 2, 2, 4); }
        else { scene.remove(e.o); const ob = addOb(e.type, e.x, e.tz, e.roll ? { roll: CFG.bossRoll } : null); ob.o.rotation.y = 0; burst(V.set(e.x, 0.3, -e.tz), 0xffffff, 14, 3, 2.5, 5); shake(0.1); window.SND && window.SND.play('poff'); S.ents.splice(i, 1); }
      }
    } else if (e.kind === 'glow') {   // 光る玉: 取ると、ボスへ投げ返す
      const dz = e.z - S.z; e.o.position.set(e.x, 0.75 + Math.sin(S.t * 5) * 0.1, -e.z); e.o.userData.ring.rotation.set(S.t * 3, S.t * 2, 0);
      if (S.mode === 'play' && Math.abs(dz) < 1.0 && Math.abs(e.x - S.x) < CFG.catchR && S.boss && !S.boss.dead) {
        e.kind = 'back'; e.t = 0; e.fx = S.x; window.SND && window.SND.play('dash', 0.6); window.SND && window.SND.play('bell'); S.throwT = 0.3; buzz(15);
        burst(V.set(S.x, 1.2, -S.z), 0x9fffe0, 16, 3, 2, 3);
      } else if (dz < -3 || !S.boss) { scene.remove(e.o); S.ents.splice(i, 1); }
    } else if (e.kind === 'back') {
      e.t += dt; const k = Math.min(1, e.t / 0.42), b = S.boss;
      if (!b) { scene.remove(e.o); S.ents.splice(i, 1); continue; }
      e.o.position.set(lerp(e.fx, b.x, k), 1.3 + Math.sin(k * Math.PI) * 1.6 + (b.d.sky ? 1.6 * k : 0), -lerp(S.z + 0.6, S.z + b.dist - 0.6, k)); e.o.scale.setScalar(1 + k * 1.4);
      if (k >= 1) { scene.remove(e.o); S.ents.splice(i, 1); bossHit(); }
    } else if (e.kind === 'sheep' || e.kind === 'mikan') {
      e.z += e.v * dt; const dz = e.z - S.z, d = OB[e.kind];
      e.o.position.set(e.x, e.kind === 'sheep' ? Math.abs(Math.sin(S.t * 13)) * (e.passed ? 0.4 : 0.1) : 0, -e.z);
      if (e.m) { const T = -dz / Math.max(1, e.v - S.speed); e.m.visible = T > 0 && T < 1.3 && !e.hit; e.m.position.set(e.x, S.y > 0.3 ? 0.06 : S.y + 0.06, -S.z); e.m.scale.setScalar(0.75 + Math.max(0, T) * 1.5); e.m.material.opacity = clamp(1.35 - T, 0, 1) * 0.95; }   // 足もとの輪が、とぶ時に合わせてちぢむ
      if (e.kind === 'sheep') e.o.rotation.y = Math.PI; else e.o.rotation.x -= dt * 9;
      if (S.mode === 'play' && Math.abs(dz) < d.d / 2 && Math.abs(S.x - e.x) < d.w / 2 + CFG.heroR && S.y < CFG.runnerH && S.safe <= 0 && !e.hit) {
        e.hit = true; const fake = { type: e.kind, x: e.x, z: e.z, o: e.o, vx: 0, fly: 0 }; crash(fake); if (S.power > 0 || true) { e.gone = true; }
      } else if (!e.hit && !e.passed && dz > d.d / 2 + 0.4) { e.passed = true; if (Math.abs(S.x - e.x) < d.w / 2 + CFG.heroR + CFG.nearDist && S.mode === 'play' && S.safe <= 0) nearMiss({ x: e.x, z: e.z }, S.y > 0.3 && Math.abs(S.x - e.x) < d.w / 2 + CFG.heroR); }
      if (e.gone) { e.fly = (e.fly || 0) + dt; e.o.position.y += 6 * e.fly; e.o.rotation.z += dt * 10; }
      if (dz > 70 || (e.fly || 0) > 0.8) { scene.remove(e.o); if (e.m) scene.remove(e.m); S.ents.splice(i, 1); }
    } else if (e.kind === 'yawn') {
      if (e.warn > 0) { e.warn -= dt; e.z = S.z - S.gap; }
      else {
        const before = e.z; e.z += e.v * dt;
        yawnMesh.visible = true; yawnMesh.position.set(0, 0.05, -e.z); yawnMesh.material.opacity = 0.75;
        if (!e.hit && before < S.z && e.z >= S.z && S.mode === 'play') {
          e.hit = true;
          if (S.y > 0.28) nearMiss({ x: S.x, z: S.z }, true);
          else if (S.safe <= 0 && S.power <= 0 && S.shield > 0) { S.shield = 0; S.safe = 0.6; shake(0.2); window.SND && window.SND.play('boyon'); }   // ギターの1回ぶんで、ふせぐ
          else if (S.safe <= 0 && S.power <= 0) { S.hits++; S.gap -= CFG.yawnLoss; S.combo = 0; S.safe = 0.6; shake(0.3); S.look = 0.6; window.UI && window.UI.flash('bad'); window.SND && window.SND.play('whoosh'); }
        }
        if (e.z > S.z + 60) { yawnMesh.visible = false; S.ents.splice(i, 1); }
      }
    }
  }
  suckStep(dt); bossMove(dt);
}

function finish() {
  S.mode = 'result'; save.plays++; clearBoss(); logNight();
  const awake = S.night * 8 + Math.min(1, S.nightT / (S.nl < 12 ? CFG.nightLen : S.nl)) * 8;
  const res = { score: Math.round(S.score / 10) * 10, nights: S.night, awake, got: S.got, near: S.near, hits: S.hits, log: S.logs, micro: S.micro, sinceMicro: S.sinceMicro, gyudon: S.gyudon, found: { ...S.found }, list: S.list.slice(), kota: roomId === 'kotatsu', room: roomId, place: biome.name, dist: Math.round(S.z), course: S.course, boss: S.bossBeat || 0, end: S.ended | 0, last: !!nightCfg(S.night).last, from: S.from | 0, hitsAt: S.hitsAt | 0, clear: S.clear, towerT: S.towerT };
  const env = { score: res.score, nights: res.nights, awake: res.awake, got: res.got, near: res.near, hits: res.hits, micro: res.micro, sinceMicro: res.sinceMicro, gyudon: res.gyudon, dist: res.dist, shifts: S.shifts || 0, deepT: S.deepT || 0, coffee: S.found.coffee || 0, jumps: S.jumps || 0, end: res.end };
  res.rank = window.RANKS.find(r => { try { return Function(...Object.keys(env), 'return ' + r.if)(...Object.values(env)); } catch (e) { return false; } });
  const bk = S.course === 'ura' ? 'bestUra' : S.course === 'rush' ? 'bestRush' : 'best';   // 自己ベストは、遊び方ごと
  res.newBest = res.score > (save[bk] || 0); if (res.newBest) save[bk] = res.score;
  if (S.course === 'omote') save.bestNight = Math.max(save.bestNight, res.nights); if (S.course === 'rush') { save.rushTop = Math.max(save.rushTop || 0, res.boss); if (S.clear) { save.towerN = (save.towerN || 0) + 1; res.newTime = !save.towerTime || S.towerT < save.towerTime; if (res.newTime) save.towerTime = S.towerT; } } save.ranks[res.rank.id] = 1;
  if (res.end) { save.clear = (save.clear || 0) + 1; if (res.end >= 2) save.kage = (save.kage || 0) + 1; }
  misStep(); misKeep(); res.mis = misNow(); res.misDone = S.misDone || 0;
  res.line = pick(LINES.fall); save.said = save.said || {}; save.said[LINES.fall.indexOf(res.line)] = 1;
  keep();
  // 結果の写真のために、布団を「ただの大きな布団」に戻して、主人公を寝かせる
  for (const o of S.obs) if (o.o) freeOb(o); for (const it of S.items) freeItem(it); for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); } S.obs = []; S.items = []; S.ents = []; suckMesh.visible = yawnMesh.visible = false;
  if (S.ended) window.UI && window.UI.eyes(true);   // 朝の屋上のまま
  else if (S.clear) { S.gap = 7; S.y = 0; S.air = false; S.cine = 'win'; S.camK = 1; window.UI && window.UI.eyes(true); }   // 塔を登りきった: 立ったまま
  else { S.gap = -3.1; fu.rest = 1; fu.open = 0; fu.lunge = 0; fu.low = 0; S.y = 0; S.x = 0; } pose(0);
  window.UI && window.UI.result(res);
}

// ================================================================ 描く
let last = performance.now();
const camP = new THREE.Vector3(), camT = new THREE.Vector3(), cinP = new THREE.Vector3(), cinT = new THREE.Vector3();
function pose(dt) {
  if (!hero) return;
  const hz = -S.z, dng = danger(), playing = S.mode === 'play' || S.mode === 'micro' || S.mode === 'intro';
  // ---- 布団 ----
  const f = fu, wantOpen = S.mode === 'fall' ? (S.fallT < 0.4 ? 1 : 0) : S.mode === 'title' ? 0.7 + 0.3 * Math.sin(S.t * 1.3) : S.mode === 'intro' ? 0.8 * (1 - S.introT / CFG.introLen) + 0.35 : clamp(1.15 - S.gap / 6, 0.12, 1) * (S.alarm > 0 ? 0.2 : 1);
  if (!f.rest) { f.open += (wantOpen - f.open) * Math.min(1, dt * (S.mode === 'fall' && wantOpen < f.open ? 24 : 6)); f.crest += ((S.mode === 'fall' && S.fallT > 0.5 ? 0.8 : 2.5 + dng * 0.9) - f.crest) * Math.min(1, dt * 5); f.lunge += ((S.mode === 'fall' ? 1 : S.stumble > 0 ? 0.6 : 0) - f.lunge) * Math.min(1, dt * 7); }
  S.flyK += ((S.fly && (inZone() || S.boss) || S.play ? 1 : 0) - S.flyK) * Math.min(1, dt * 3); if (S.flyK < 0.01) S.flyK = 0;
  f.g.position.set(0, S.flyK > 0 ? (S.boss ? -18 : -6.5) * S.flyK : S.pit && S.mode === 'fall' ? Math.min(0, S.y + 1) : 0, hz + S.gap);
  const cdNow = camDist0 - dng * 0.6, wantLow = f.rest || S.camK > 0.4 ? 0 : clamp(cdNow - S.gap + 2.2, 0, 8);
  f.low = Math.max(wantLow, f.low + (wantLow - f.low) * Math.min(1, dt * 4));   // のびる時は、すぐに（カメラが布団の中に入らないように）
  if (BK) { BK.FB.place(f); BK.FB.heapTick(dt, cdNow, S.flip && S.boss && !S.boss.dead && !faceOn() && (S.mode === 'play' || S.mode === 'micro')); } shapeFuton(dt); moveArms(dt, dng); poseMonster(dt, dng);
  // ---- 主人公 ----
  if (endOn()) BK.FB.endPose(hero, H, applyPose);
  else if (S.mode === 'result' && S.clear) { hero.visible = true; hero.position.set(S.x, 0, hz); hero.rotation.set(0, Math.PI, 0); H.hips.position.y = H.hipY; H.hips.rotation.y = 0; H.body.rotation.set(0, 0, 0); H.head.rotation.set(0, 0, 0); for (const s of ['L', 'R']) { H['leg' + s].rotation.set(0, 0, s === 'L' ? -0.12 : 0.12); H['knee' + s].rotation.set(0.05, 0, 0); } applyPose('biceps', 1, true); }
  else if (S.mode === 'result') {
    // 布団の中で横になる（頭だけ出す）
    hero.visible = true; hero.position.set(0, 0.7, f.g.position.z + (f.rest ? 0.42 : 1.2) + H.headY); hero.rotation.set(-Math.PI / 2, Math.PI, 0);   // あお向け。頭は、まくらの上
    H.hips.position.y = H.hipY; H.hips.rotation.y = 0; H.body.rotation.set(0, 0, 0); H.head.rotation.set(-0.1, 0.35, 0);
    for (const s of ['L', 'R']) { H['arm' + s].rotation.set(0, 0, 0); H['elbow' + s].rotation.set(0, 0, 0); H['leg' + s].rotation.set(0, 0, 0); H['knee' + s].rotation.set(0, 0, 0); }
    if (H.tail) H.tail.rotation.x = 0;
  } else if (S.mode === 'fall') {
    // つかまった: うしろの口へ引きずりこまれながら、前へ手をのばして、もがく。口が閉じたら、もう見えない
    const k = smooth(S.fallT / 0.4), tw = S.t * 26;
    hero.visible = S.fallT <= 0.46; if (S.pit) { hero.position.set(S.x, Math.max(S.y, -0.95), hz); hero.rotation.set(0.35, 0, 0.1 * Math.sin(tw * 0.5)); }   // 切れ目に落ちた時は、ふちに手をかけて、胸から上が見えている
    else { const g = smooth(S.fallT / 0.2), dn = smooth((S.fallT - 0.34) / 0.2); hero.position.set(S.x, Math.max(S.y, -3) + 1.0 * g - dn * 2.0, hz + 0.6 * k); /* 両手につかまれて持ち上がり、口の中へ引きこまれる */ hero.rotation.set(0.15 + 0.45 * k, 0, 0.1 * Math.sin(tw * 0.5)); }
    H.hips.position.y = H.hipY; H.hips.rotation.y = 0; H.body.rotation.set(-0.2, 0.2 * Math.sin(tw * 0.4), 0); H.head.rotation.set(-0.3, 0, 0);
    for (const [s, sg] of [['L', 1], ['R', -1]]) {
      H['arm' + s].rotation.set(-1.9 + 0.35 * Math.sin(tw + sg), 0, (s === 'L' ? -1 : 1) * 0.25); H['elbow' + s].rotation.set(-0.35 - 0.3 * Math.sin(tw * 1.3 + sg), 0, 0);
      H['leg' + s].rotation.set(-0.5 + 0.6 * Math.sin(tw * 0.8 + sg * 1.5), 0, 0); H['knee' + s].rotation.set(0.7 + 0.4 * Math.sin(tw * 0.8 + sg), 0, 0);
    }
  } else {
    hero.position.set(S.x + (S.stop > 0 && S.stumble > 0 ? Math.sin(performance.now() * 0.11) * 0.09 : 0), Math.max(S.y, -3), hz);
    const ph = S.phase, sw = Math.sin(ph), cw = Math.cos(ph), air = S.air ? 1 : 0, sp = S.stumble / CFG.stumbleTime, st = S.stumble > 0 ? Math.min(1, (1 - sp) * 9) * Math.pow(sp, 0.55) : 0;   // ぶつかった最初のひとコマで、大きくつんのめる
    // 横へ移る時は、体を大きくかたむけ、着いたら反対へ少しゆり戻す（ばね）
    if (S.bumpT > 0) S.bumpT -= dt;
    const leanTo = clamp((S.vx || 0) * 0.03, -0.62, 0.62) + (S.bumpT > 0 ? S.bump * 0.3 * Math.sin(S.bumpT / 0.22 * Math.PI) : 0);
    for (let n = 0, h = dt / 2; n < 2 && dt > 0; n++) { S.tiltV = (S.tiltV || 0) + ((leanTo - (S.tilt || 0)) * 260 - (S.tiltV || 0) * 17) * h; S.tilt = (S.tilt || 0) + S.tiltV * h; }
    const lean = clamp(S.tilt || 0, -0.8, 0.8);
    hero.rotation.set(0, -lean * 0.85, -lean * 0.95);
    // 着地の沈みこみ（とんだあと、ひざで受ける）
    S.squash = Math.max(0, (S.squash || 0) - dt * 5.5); const sq = Math.sin(Math.min(1, S.squash) * Math.PI) * (S.squash > 0 ? 1 : 0), run = 1 - air, up = air ? clamp(S.vy / CFG.jumpV, -1, 1) : 0;
    H.hips.position.y = H.hipY + (Math.abs(cw) * 0.04 - 0.014) * run - st * 0.06 - Math.abs(lean) * 0.05 - sq * 0.07;
    H.hips.rotation.y = -sw * 0.13 * run;                                   // 腰は足といっしょに回り、胸は逆へ回る
    H.body.rotation.set(0.34 + dng * 0.14 + st * 0.8 - air * 0.2 + sq * 0.18, sw * 0.34 * run, lean * 0.25);
    H.head.rotation.set(-0.26 - st * 0.3 - sq * 0.12 + (S.mode === 'micro' ? 0.7 : 0), (S.look > 0 ? Math.sin(Math.min(1, S.look * 2) * Math.PI / 2) * 1.1 : 0) - sw * 0.2 * run, -lean * 0.3);   // 頭は前を見たまま
    const leg = (s, sgn) => {
      const a = sgn * sw, c = sgn * cw, out = s === 'L' ? -1 : 1;
      // とんでいる間: 上りは前の足のひざを高く上げ、下りは足をのばして着地にそなえる
      H['leg' + s].rotation.x = air ? (sgn > 0 ? lerp(-0.5, -1.45, (up + 1) / 2) : lerp(0.1, 0.75, (up + 1) / 2)) : -a * 1.12 - 0.16 - sq * 0.45;
      H['knee' + s].rotation.x = air ? (sgn > 0 ? lerp(0.5, 1.7, (up + 1) / 2) : lerp(0.35, 1.5, (up + 1) / 2)) : 0.22 + 1.5 * Math.max(0, c) * (0.55 + 0.45 * Math.max(0, -a + 0.4)) + sq * 0.9;
      H['leg' + s].rotation.z = out * 0.03 + lean * 0.3;
      // 腕: ひじを曲げて体のそばで振る（前に来た手は、体の中心へ寄る）
      H['arm' + s].rotation.set(air ? (sgn > 0 ? 0.9 : -1.5) : a * 1.05 + 0.12 - st * (1.3 + sgn * 0.5), out * (0.2 - 0.42 * Math.max(0, -a)), out * (0.1 + air * 0.35 + st * 1.0 + Math.abs(lean) * 0.5));
      H['elbow' + s].rotation.set(air ? -1.2 : -1.55 + a * 0.38, 0, 0);   // 決めポーズのひねりを残さない（残ると、手が体を突きぬける）
    };
    leg('L', 1); leg('R', -1);
    // とんでいる間の決めポーズ（ジャンプ台では、くるっとこちらを向く）
    if (air && !S.fly && S.mode === 'play' && S.stumble <= 0 && S.ride <= 0 && !S.fell && S.airPose) { const v0 = S.padAir ? CFG.jumpV * CFG.padV : CFG.jumpV, q = S.vy / v0, kp = smooth((1 - q) / 0.22) * smooth((q + 0.92) / 0.25); applyPose(S.airPose, kp); if (S.airPose === 'nap') hero.rotation.z += 1.35 * kp; if (S.padAir) hero.rotation.y += Math.PI * kp; }
    // 最初の画面・走り出し・夜明け: 足は走ったまま、上半身だけ決める
    if (S.mode === 'title') { const cy = S.t % 4.6, n = Math.floor(S.t / 4.6) % 3; applyPose(['biceps', 'point', 'crossed'][n], smooth((cy - 1.9) / 0.16) * (1 - smooth((cy - 4.2) / 0.3)), true); }
    else if (S.dawn > 0) applyPose('point', smooth((CFG.dawnLen - S.dawn - 0.25) / 0.2), true);
    if (H.tail) H.tail.rotation.x = TAILX * (0.5 + 0.08 * Math.sin(ph * 2) + air * 0.25);        // 白衣のすそは、うしろへなびく
    hero.visible = S.mode !== 'micro' && !(S.safe > 0 && !faceOn() && !(S.boss && (S.boss.mt || S.boss.steady)) && S.dawn <= 0 && S.stumble <= 0.3 && S.mode === 'play' && Math.sin(S.t * 38) > 0.5);   // ぶつかった直後の姿は、消さずに見せる
  }
  // ---- くぐる（足から、すべりこむ）----
  if (S.slide > 0 && S.mode === 'play' && S.ride <= 0) {
    const k = Math.min(1, (CFG.slideTime - S.slide) / 0.07, S.slide / 0.12);   // 入りは一瞬、戻りは少しゆっくり
    hero.rotation.x = 1.12 * k; hero.position.y += 0.22 * k; hero.position.z -= 0.45 * k;
    H.body.rotation.set(-0.45 * k, 0, 0); H.head.rotation.set(-0.6 * k, 0, 0);
    H.legL.rotation.set(0.25 * k, 0, 0); H.kneeL.rotation.set(0.1, 0, 0); H.legR.rotation.set(-0.7 * k, 0, 0); H.kneeR.rotation.set(1.3 * k, 0, 0);
    H.armL.rotation.set(-0.5 * k, 0, -0.5 * k); H.armR.rotation.set(-2.6 * k, 0, 0.3 * k); H.elbowL.rotation.set(-0.5, 0, 0); H.elbowR.rotation.set(-0.4, 0, 0);
    if (rnd() < dt * 60) burst(V.set(S.x + (rnd() - 0.5) * 0.5, 0.08, hz + 0.4), 0xfff0d0, 1, 1.6, 0.6, 3, S.speed * 0.2);
  }
  // ---- 乗り物（自転車・スケートボード）----
  if (rideBike) {
    const on = S.ride > 0 && (S.mode === 'play' || S.mode === 'micro'), bk = on && S.rideKind !== 'board' && S.rideKind !== 'rocket' && !isRide(S.rideKind), bd = on && S.rideKind === 'board', rk = S.mode === 'play' && !!S.rkOn && !!S.zone && S.zone.kind === 'rocket';
    rideBike.visible = bk; rideBoard.visible = bd; if (rideRocket) { rideRocket.visible = rk; if (S.rkOff > 0) { S.rkOff -= dt; rkOff.position.y += dt * (5 + (1.1 - S.rkOff) * 16); rkOff.position.z -= dt * (S.speed + 10); rkOff.rotation.z += dt * 2; if (S.rkOff <= 0) rkOff.visible = false; } for (const f of rideRocket.userData.fire) f.scale.set(1, 0.8 + rnd() * 0.7, 1); }
    if (bk || bd) {
      const o = bk ? rideBike : rideBoard, blink = S.ride < 1 && Math.sin(S.t * 30) > 0.3;
      o.visible = !blink; o.position.set(hero.position.x, hero.position.y, hero.position.z + (bk ? 0.05 : 0)); o.rotation.set(0, bk ? 0 : hero.rotation.y, hero.rotation.z);
      if (bk) { o.scale.setScalar(1.25); for (const w of o.userData.wheels) w.rotation.x -= dt * S.speed * 2.2; hero.position.y += 0.42; H.body.rotation.x += 0.35; for (const sd of ['L', 'R']) { H['arm' + sd].rotation.set(-1.15, 0, 0); H['elbow' + sd].rotation.set(-0.3, 0, 0); } }
      else {   // 手すりの上: 足は板から動かず、体だけがかたむく。あぶなくなると、腕をばたつかせる
        const q = clamp(S.bal || 0, -1.2, 1.2), pn = smooth((Math.abs(q) - 0.45) / 0.4), dn = onCrs(S.z) && S.zone && S.zone.fell ? -1.1 : 0; o.scale.setScalar(2.0); o.rotation.set(0, Math.PI / 2 * (dn ? 0 : 1), 0); hero.position.y += 0.25 + dn; o.position.y += 0.02 + dn; hero.rotation.set(0, 0.75, -q * 0.9, 'ZYX'); H.body.rotation.set(0.22, 0, q * 0.35); H.head.rotation.set(-0.15, -0.6, q * 0.4);
        for (const sd of ['L', 'R']) { const k = sd === 'L' ? -1 : 1; H['leg' + sd].rotation.set(-0.3, 0, k * 0.3); H['knee' + sd].rotation.set(0.62, 0, 0); H['arm' + sd].rotation.set(pn * Math.sin(S.t * 26 + k) * 0.7, 0, k * 1.35 + q * 0.9); H['elbow' + sd].rotation.set(-0.2, 0, 0); }
        if (!dn && rnd() < dt * 70) burst(V.set((rnd() - 0.5) * 0.15, 0.05, hz + 0.5), pn > 0.3 ? 0xff7a3a : 0xffe27a, 2, 1.8, 1.6, 6, S.speed * 0.5);
      }
      if (rnd() < dt * 30) burst(V.set(S.x + (rnd() - 0.5) * 0.4, 0.1, hz + 0.6), 0xffe9a0, 1, 1.5, 0.8, 2, S.speed * 0.3);
    }
  }
  if (S.fly && !S.fly.free && S.mode !== 'fall') BK.flyPose(hero, H, S.t); if (RIDES) RIDES.pose(hero, H, dt); if (BK && S.boss) BK.pose(hero, H, dt, applyPose);
  // ---- 座布団すべりの姿（座って、手を広げる）----
  if (zoneSeat) {
    const on = inZone() && S.zone.kind === 'zabu' && (S.mode === 'play' || S.mode === 'micro'); zoneSeat.visible = on;
    if (on) {
      const lean = hero.rotation.z; zoneSeat.position.set(hero.position.x, 0.14, hero.position.z + 0.05); zoneSeat.rotation.set(0, S.t * 0.6, 0);
      hero.position.y = 0.12 - 0.42; hero.rotation.x = -0.16; H.body.rotation.x = 0;
      for (const sd of ['L', 'R']) { const k = sd === 'L' ? 1 : -1; H['leg' + sd].rotation.set(-1.45, 0, k * 0.5); H['knee' + sd].rotation.set(1.9, 0, 0); H['arm' + sd].rotation.set(0.2, 0, -k * (1.0 + lean * k * 0.8)); H['elbow' + sd].rotation.set(-0.3, 0, 0); }
      if (rnd() < dt * 40) burst(V.set(S.x + (rnd() - 0.5) * 0.6, 0.08, hz + 0.5), 0xffe9a0, 1, 1.5, 0.8, 2, S.speed * 0.3);
    }
  }
  // ---- 無敵の間は、体が大きくなる ----
  { const top = onCrs(S.z) ? 99 : CEIL[biome.id] || 99, want = S.mode === 'play' && S.power > 0 ? clamp((top - Math.max(0, S.y)) / 2.4, 1, 1.5) : 1;   /* 高い所では、頭が天井をこえない大きさまで */ S.big = (S.big || 1) + (want - (S.big || 1)) * Math.min(1, dt * 9); if (S.mode !== 'play' && S.mode !== 'micro') S.big = 1; hero.scale.setScalar(S.big); if (hero.rotation.order !== 'XYZ' && !(S.ride > 0 && (S.rideKind === 'board' || S.rideKind === 'gita'))) hero.rotation.order = 'XYZ'; }
  if (crs) { poseCourse([hero, rideBike, rideBoard, zoneSeat, ...RIDES.tools]); if (crsM.water) crsM.water.offset.y = (S.t * 1.4) % 1; if (onCrs(S.z) && crs.kind === 'zabu' && dt > 0) for (let i = 0; i < 2; i++) burst(V.copy(hero.position).add(V2.set((rnd() - 0.5) * 0.9, 0.35, 0.5)), 0xcff2ff, 2, 3.2, 2.6, 7, S.speed * 0.35); }
  { const fd = biome.fog[1] * (crs && S.z > crs.s0 - 8 && S.z < crs.s1 - 24 ? 0.35 : 1); scene.fog.density += (fd - scene.fog.density) * Math.min(1, dt * 4); }
  if (winOn() && S.mode === 'play') { if (BK.FB.finOn()) BK.FB.finPose(hero, H, S.boss, applyPose, dropShades); else poseWin(dt); }
  statueStep();
  if (biome.now) for (const [i, g] of chunks) for (const o of g.children) if (o.userData.fl !== undefined) { const p = o.userData.fl + i; if (o.userData.y0 === undefined) o.userData.y0 = o.position.y; o.position.y = o.userData.y0 + Math.sin(S.t * 0.7 + p) * 0.35 - BK.FB.finFall() ** 2 * (2.5 + Math.sin(p) * 1.5); }   // 夢の道のかけらは、ゆっくり浮き沈みする
  if (S.look > 0) S.look -= dt;
  // ---- ほこり（うしろへ流れる）----
  const flow = (playing ? S.speed * 0.5 + 6 + dng * 14 : 7);
  for (let i = 0; i < DUST; i++) {
    const d = dust[i]; d.z += flow * d.k * dt; d.y += Math.sin(S.t * 2 + i) * dt * 0.2;
    if (d.z > Math.min(S.gap, 3.5)) { d.z = -30 - Math.random() * 16; d.x = (Math.random() - 0.5) * 7.5; d.y = 0.1 + Math.random() * 3.2; }
    dustP[i * 3] = d.x; dustP[i * 3 + 1] = d.y; dustP[i * 3 + 2] = hz + d.z;
  }
  dustGeo.attributes.position.needsUpdate = true;
  for (let i = 0; i < SP; i++) {
    const s = sparks[i];
    if (s.life > 0 && s.p.z > camera.position.z - 2.2) s.life = 0;   // カメラのすぐ前まで来た粒は消す（大きな白い玉に見えるので）
    if (s.life > 0) { s.life -= dt; s.v.y -= s.g * dt; s.p.addScaledVector(s.v, dt); const k = clamp(s.life * 2.4, 0, 1); sparkP[i * 3] = s.p.x; sparkP[i * 3 + 1] = s.p.y; sparkP[i * 3 + 2] = s.p.z; sparkC[i * 3] = s.c.r * k; sparkC[i * 3 + 1] = s.c.g * k; sparkC[i * 3 + 2] = s.c.b * k; }
    else sparkP[i * 3 + 1] = -99;
  }
  sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true;
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += dt; const k = r.t / r.time; r.m.scale.setScalar(lerp(r.r0, r.r1, 1 - Math.pow(1 - k, 3))); r.m.material.opacity = 0.9 * (1 - k); r.m.position.x = S.x; r.m.position.z = hz;
    if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); }
  }
  // ---- 光 ----
  const p = S.mode === 'title' ? 0.2 : clamp(S.nightT / (S.nl < 12 ? CFG.nightLen : S.nl || CFG.nightLen), 0, 1), dawnK = S.dawn > 0 || endOn() ? 1 : Math.max(BK ? BK.FB.finDawn() : 0, smooth((p - 0.86) / 0.14));
  moonL.position.set(S.x * 0.3 + 9, 18, hz - 4 + 9); moonL.target.position.set(S.x * 0.3, 0, hz - 4);
  moonL.intensity = LOOK.moon * (1 + dawnK * 0.9); hemi.intensity = LOOK.hemi * (1 + dawnK * 1.3) * (S.cine === 'win' ? 2.4 : endOn() ? 3 : S.dawn > 0 ? 1.7 : 1);
  scene.fog.color.copy(fogBase).lerp(fogDawn, dawnK * 0.55); scene.background.copy(scene.fog.color); skyDawn.material.opacity = dawnK * (biome.indoor ? 0.6 : 0.9); skyDawn.visible = dawnK > 0.01;
  warm.position.set(0, f.low > 0.3 ? 1.5 : 2.6, hz + S.gap + (f.low > 0.3 ? -0.5 : 1.2)); warm.target.position.set(S.x * 0.5, 0.4, hz - 9);   // 追いかける視点では、布団のふちから前を照らす（布団そのものは白とびさせない）
  const wd = Math.hypot(warm.position.z - hz, warm.position.y - 1), wk = S.mode === 'result' ? 1 : Math.min(1, wd * wd / 20);   // 灯りが主人公のすぐうしろに来たら弱める（白く飛ぶので）
  if (S.flip === 1 && S.boss && S.boss.mon) { warm.position.set(S.x * 0.4, 3.4, hz - Math.max(1, S.boss.dist - 7)); warm.target.position.set(S.boss.x, 1.6, hz - S.boss.dist); }   // 前に回りこんだ相手を照らす
  if (S.omen) { const k = 1 - 0.86 * BK.FB.omenDark(); moonL.intensity *= k; hemi.intensity *= k; }   // 裏ボスの気配: 朝の光が引いていく
  warm.intensity = (S.mode === 'result' ? LOOK.warmRest : LOOK.warm0 + LOOK.warm1 * Math.pow(dng, 2)) * wk * (1 + 0.12 * Math.sin(S.t * 9)) * (S.alarm > 0 ? 0.3 : 1) * (S.cine === 'win' ? 0.25 : endOn() ? 0 : 1);
  // 近くの灯り2つ（走りぬけると、体が照らされる）
  let b0 = null, b1 = null, d0 = 1e9, d1 = 1e9;
  for (const [i, g] of chunks) for (const l of g.userData.lamps) { const lz = -i * CHUNK + l[2], d = Math.abs(lz - (hz - 4)); if (d < d0) { b1 = b0; d1 = d0; b0 = [l, lz]; d0 = d; } else if (d < d1) { b1 = [l, lz]; d1 = d; } }
  [[b0, d0], [b1, d1]].forEach(([b, d], k) => { const L = lampL[k]; if (!b) { L.intensity = 0; return; } L.position.set(b[0][0], b[0][1], b[1]); L.color.setHex(b[0][3]); L.intensity = LOOK.lamp * b[0][4] * clamp(1 - d / 15, 0, 1) * (S.cine === 'win' ? 0.25 : 1); });
  renderer.toneMappingExposure = LOOK.exp + dawnK * 0.18 + (S.alarm > 0 ? 0.06 * Math.sin(S.t * 30) : 0);
  // ---- カメラ ----
  S.shake = Math.max(0, S.shake - dt); if (S.shake <= 0) S.shakeAmp = 0;
  const sh = S.shakeAmp * (S.shake / 0.3) + (playing ? dng * dng * 0.085 : 0);
  S.kick = Math.max(0, S.kick - dt * 3.5);
  // 追いかける視点（うしろから奥を見る。布団が近いと、低く寄って画面のはしが広がる）
  // 屋敷は天井があるので、とんでもカメラは天井をこえない
  const near = smooth((8.5 - S.gap) / 5.5), cd = cdNow, ch = lerp(tall ? 2.75 : 2.5, 3.0, near);
  S.camX = S.camX === undefined || !playing ? S.x : S.camX + (S.x - S.camX) * Math.min(1, dt * 13);   // カメラは少し遅れてついてくる（主人公が横へ動いたのが見える）
  camP.set(S.camX * 0.62, Math.min(ch + Math.max(0, S.y) * 0.45 + Math.max(0, S.y - 1.9) * 0.45, onCrs(S.z) ? 9 : biome.indoor ? 4.4 : biome.id === 'sando' ? 4.8 : 9), hz + cd); camT.set(S.camX * 0.8, lerp(1.05, 0.55, near) + Math.max(0, S.y) * 0.5 + Math.max(0, S.y - 1.9) * 0.4, hz - lerp(7.5, 6, near));
  // 乗り物のコースでは、カメラも道に沿ってかたむく
  // 行き止まりのかべの横を走る間と、かべを通りすぎてすぐ横へ移った時、カメラがかべの中へ入らないようにする
  if (playing) for (const w of S.walls) { const cs = S.z - cd; if (cs < w.s0 - 0.6 || cs > w.s1 + 0.4 || camP.y > w.h + 0.5) { w.side = 0; continue; } if (!w.side) w.side = Math.sign(S.camX * 0.62 - w.x) || 1; if ((camP.x - w.x) * w.side < 1.3) camP.x = w.x + w.side * 1.3; }
  S.camRoll = 0; if (onCrs(S.z) && S.mode === 'play') { const p = crsProf(CRS[crs.kind], S.camX, smooth((S.z - crs.s0) / 9) * smooth((crs.s1 - S.z) / 9)); camP.x = p.x * 0.5; camP.y += p.y * 0.42; camT.x = p.x * 0.8; camT.y += p.y * 0.7; S.camRoll = REDUCE ? 0 : p.r * 0.38; }
  // ボスとの空中戦: 動ける6つの場所が、いつも全部、ボタンの上に見えるように引いて止める
  S.gridK = (S.gridK || 0) + ((S.mode === 'play' && S.boss && S.fly && !S.fly.free ? 1 : 0) - (S.gridK || 0)) * Math.min(1, dt * 4); if (S.gridK < 0.005) S.gridK = 0;
  if (S.gridK > 0) { const top = 206, bot = vh - 88 - 8 - 2 * clamp(vw * 0.175, 62, 80), px = Math.max(40, Math.min((bot - top) / 4.1, vw / 6.4)), D = vh / (2 * Math.tan(camera.fov * Math.PI / 360) * px), up = (vh / 2 - (top + Math.max(bot, top + 160)) / 2) / px, k = smooth(S.gridK); camP.lerp(wV2.set(0, 3.6, hz + D), k); camT.lerp(wV2.set(0, 3.0 - up, hz), k); }
  // 眠気の大王の遊び: 遊びごとの視点（power.js）
  S.playK = (S.playK || 0) + ((S.play && (S.mode === 'play' || S.mode === 'micro') ? 1 : 0) - (S.playK || 0)) * Math.min(1, dt * 5); if (S.playK < 0.005 || !BK) S.playK = 0;
  if (S.playK > 0) { const v = BK.KG.cam(), k = smooth(S.playK); camP.lerp(wV2.set(v.p.x, v.p.y, hz + v.p.z), k); camT.lerp(wV2.set(v.t.x, v.t.y, hz + v.t.z), k); }
  // 映画のような視点（最初の画面・走り出し・夜明け・つかまる瞬間）
  const c = S.cine, tt = S.t;
  if (c === 'title') { cinP.set(1.1 + Math.sin(tt * 0.3) * 0.4, 1.0, hz - (tall ? 4.9 : 4.6)); cinT.set(0.1, tall ? 0.45 : 0.95, hz + 2); }
  else if (c === 'intro') { const k = smooth(S.introT / CFG.introLen); cinP.set(lerp(0.9, 2.7, k), lerp(0.8, 1.9, k), hz - lerp(6.2, 3.6, k)); cinT.set(0, lerp(2.0, 1.5, k), hz + 3); }
  else if (c === 'dawn') { const k = clamp(1 - S.dawn / CFG.dawnLen, 0, 1); const q = smooth(k / 0.8); cinP.set(1.5 - q * 0.9, 0.7 + q * 0.9, hz - 7.2 + q * 2.6); cinT.set(0, tall ? 1.0 : 1.5, hz + 3.5); }
  else if (c === 'win' && BK.FB.finOn()) { BK.FB.finCam(cinP, cinT, hz, vw / vh); S.camK = 1; }
  else if (c === 'win') { const t = S.boss ? S.boss.show : 9, k = smooth(t / 0.7), z = smooth((t - WIN.shades) / 0.35); cinP.set(S.x * 0.9 - 0.5 + k * 0.5, lerp(lerp(1.7, 0.85, k), 1.35, z), hz + lerp(lerp(4.6, 3.5, k), 2.35, z) * (vw / vh < 0.56 ? 1.32 : 1)); cinT.set(S.x * 0.9, lerp(1.75, 1.72, z), hz - 1); }
  else if (c === 'face') BK.FB.faceCam(cinP, cinT, hz, vw / vh);
  else if (c === 'zone') { const k = smooth((S.zoneT || 0) / 1.15), p = hero.position; wV2.set(0, 1, 0).applyQuaternion(hero.quaternion); cinP.set(p.x + wV2.x * 1.2 + lerp(0.9, 0.3, k) * (p.x > 0.5 ? -1 : 1), p.y + wV2.y * lerp(1.0, 1.7, k) + 0.3, hz - lerp(3.9, 5.0, k)); cinT.set(p.x + wV2.x * 1.0, p.y + wV2.y * 1.1, hz + 0.4); S.camRoll = 0; }
  else if (c === 'end' && S.omen) BK.FB.omenCam(cinP, cinT, hz, tall, Math.tan((tall ? 62 : 44) * Math.PI / 360) * vw / vh);
  else if (c === 'end') { const hw = Math.tan((tall ? 62 : 44) * Math.PI / 360) * vw / vh, k = smooth(S.endT / 3.2), d = clamp(2.55 / hw, 5.4, 10); cinP.set(0.35 - (1 - k) * 0.8, 1.75 + (1 - k) * 1.0, hz + d + (1 - k) * 1.6); cinT.set(0.3, tall ? 1.95 : 1.75, hz); }
  else if (c === 'fall') { const k = smooth(S.fallT / 0.9); const sd = S.x > 1 ? -1 : 1; cinP.set(S.x * 0.75 + sd * (1.5 - k * 0.4), 1.6 + k * 0.7, hz - 6.3); cinT.set(S.x * 0.75, 1.7, hz + 0.6); }
  const wantK = c ? (c === 'intro' ? 1 - smooth((S.introT / CFG.introLen - 0.55) / 0.45) : 1) : 0;
  S.camK += (wantK - S.camK) * Math.min(1, dt * (c === 'fall' ? 7 : 5)); if (c === 'title' || c === 'dawn' && S.camK > 0.98) S.camK = wantK;
  const K = REDUCE && c !== 'title' && c !== 'end' && c !== 'face' && !(c === 'win' && BK.FB.finOn()) ? (c === 'fall' ? S.camK : 0) : S.camK;
  camera.position.lerpVectors(camP, cinP, K); V.lerpVectors(camT, cinT, K);
  camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh;
  camera.lookAt(V); camLook.copy(V);
  if (!REDUCE && playing) { S.camRoll = (S.camRoll - (S.tilt || 0) * 0.07) * (1 - K); camera.rotateZ(S.camRoll); }   // 横へ移る時、画面も少しかたむく
  // 風切りの線（横へ移ったあとに残る）
  if (S.dashFx > 0) { S.dashFx -= dt / 0.2; const k = Math.max(0, S.dashFx); dashM.visible = k > 0; dashM.position.set((S.dashX0 + S.x) / 2 - S.dashDir * 0.25, 0.95 + Math.max(0, S.y), hz - 0.3); dashM.scale.set(S.dashDir * (Math.abs(S.x - S.dashX0) + 1.3), 1.5, 1); dashM.material.opacity = 0.8 * k * k; } else dashM.visible = false;
  const fov = lerp(baseFov + (playing ? (S.speed - CFG.speed0) * 0.5 + dng * 7 + S.kick * 3 : 0), tall ? 62 : 44, K);
  if (Math.abs(fov - camera.fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6 + (dt === 0 ? 1 : 0)); camera.updateProjectionMatrix(); }
  // 空・月・雲は、いつもカメラについてくる
  world.sky.position.copy(camera.position); world.sky.position.y = 0; skyDawn.position.copy(world.sky.position);
  const [mx, my, mz, ms] = biome.moonAt; world.moon.position.set(camP.x * 0.2 + mx, my, hz + mz); world.moon.scale.setScalar(ms); world.moon.lookAt(camera.position);
  world.clouds.position.set(0, 0, hz); world.moon.visible = !biome.indoor || !!crs;
}

// 重い時は、細かさを1段ずつ下げる（1.5秒ごとに、平均の速さを見る）
let qSum = 0, qN = 0, qPrev = 0, qLock = false;
function setQuality(lv) {
  qLv = lv; warm.castShadow = lv < 1; pixelCap = lv >= 3 ? 0.75 : lv >= 1 ? 1 : 2; bloom.enabled = lv < 2; moonL.castShadow = lv < 3;
  const ms = lv >= 2 ? 1024 : 2048; if (moonL.shadow.mapSize.x !== ms) { moonL.shadow.mapSize.set(ms, ms); if (moonL.shadow.map) { moonL.shadow.map.dispose(); moonL.shadow.map = null; } }
  fit();
}
function quality(raw) {
  if (raw > 0.25) return;   // 画面を切りかえた直後などは、数えない
  qSum += raw; qN++; if (qN < 90 || qLock) return;
  const avg = qSum / qN; qSum = qN = 0;
  if (qLv > 0 && qPrev && avg > qPrev * 0.92) { setQuality(qLv - 1); qLock = true; return; }   // 下げても速くならない（画面の側が遅いだけ）なら、戻して、もう下げない
  if (avg < 0.024 || qLv >= 3) { qPrev = 0; return; }
  qPrev = avg; setQuality(qLv + 1);
}
// 場所や物が初めて出る時に一瞬止まらないように、最初の画面の間に、下ごしらえをすませておく
function warmUp() {
  wallMats(); const fg = new THREE.Group(); for (const [q, m] of [[tubeGeo[0], forkM.tube], [railGeo[0], forkM.red], [UNIT, wallM.body], [UNIT, wallM.cap], [wallM.faceGeo, wallM.face.LR]]) { const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; fg.add(o); }
  const jobs = [fg, ...Object.values(forkRooms), ...world.BIOMES.map(b => b.proto[0])], names = Object.keys(models);
  for (let i = 0; i < names.length; i += 12) { const g = new THREE.Group(); g.userData.names = names.slice(i, i + 12); jobs.push(g); }
  // はじめは隠してある物（ボスの技の稲妻・風・乗り物・コースの門など）と、乗り物のコースと、拾った時の絵
  const skip = new Set(Object.values(MON).map(m => m.body)), lit = o => { let l = false; o.traverse(q => { if (q.isLight) l = true; }); return l; }, hid = scene.children.filter(o => !o.visible && !skip.has(o) && !lit(o));
  for (let i = 0; i < hid.length; i += 8) { const a = hid.slice(i, i + 8); jobs.push(() => { const on = a.filter(o => !o.visible && o.parent === scene); for (const o of on) o.visible = true; tryDraw(on); for (const o of on) o.visible = false; }); }
  for (const k in CRS) jobs.push(() => { const g = crsProto(k, 'in'), y = g.position.y; g.position.y = -500; scene.add(g); tryDraw([g]); scene.remove(g); g.position.y = y; });
  for (const k in window.ITEMS) jobs.push(() => icon(k));
  for (const id of BK.FB.FORMS) jobs.push(() => { if (S.boss) return; const o = models['boss_' + id], y = o.position.y, v = o.visible; BK.FB.shadowOn(o); o.position.y = -500; o.visible = true; scene.add(o); tryDraw([o]); scene.remove(o); BK.FB.shadowOff(); o.position.y = y; o.visible = v; });   // 影の姿のボス
  // 本番と同じ描き先（composer）にして、ためし描きを1回する。描き先がちがうと、別の下ごしらえになって役に立たない
  const tryDraw = list => {
    const cull = []; for (const o of list) { o.updateMatrixWorld(true); o.traverse(m => { if (!m.isMesh) return; if (m.frustumCulled) { m.frustumCulled = false; cull.push(m); } for (const mt of Array.isArray(m.material) ? m.material : [m.material]) for (const key of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap']) if (mt[key]) renderer.initTexture(mt[key]); }); }
    const rt = renderer.getRenderTarget(); renderer.setRenderTarget(composer.renderTarget2); renderer.render(scene, camera); renderer.setRenderTarget(rt); for (const m of cull) m.frustumCulled = true;
  };
  const next = () => {
    if (S.mode === 'play' && S.dawn <= 0) return setTimeout(next, 400);   // 走っている間は、じゃまをしない
    const o = jobs.shift(); if (!o) { DBG.warm = true; return; }
    try {
      if (typeof o === 'function') { o(); return setTimeout(next, 90); }
      const kids = o.userData.names ? o.userData.names.map(k => models[k]) : null, par = kids ? kids.map(c => c.parent) : null;
      if (kids) kids.forEach(c => o.add(c)); o.position.y = -500; scene.add(o); o.updateMatrixWorld(true);
      tryDraw([o]);
      scene.remove(o); o.position.y = 0; if (kids) kids.forEach((c, i) => { o.remove(c); if (par[i]) par[i].add(c); });
    } catch (e) { }
    setTimeout(next, 90);
  };
  setTimeout(next, 500);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now;
  if (document.hidden || paused || glLost) return;
  quality(raw);
  fx(dt);
  if (S.stop > 0) { S.stop -= dt; pose(0); draw(); window.UI && window.UI.tick(S, 0); return; }
  let k = DBG.speed; if (S.slow > 0) { S.slow -= dt; k *= 0.45; } if (S.mode === 'fall') k *= 0.7;
  // コマ落ちしても動きがこわれないように、進める計算は細かく分ける（1回は最大 1/60 秒）
  const n = Math.max(1, Math.ceil(dt / 0.0168)); for (let i = 0; i < n && S.stop <= 0; i++) update(dt * k / n);
  pose(dt * k);
  draw();
  window.UI && window.UI.tick(S, dt);
}

// ================================================================ 入力（左右にはらう＝となりの道へ、タップ／上へはらう＝とぶ）。道は3本で、いつもどれかの上を走る
let paused = false; const ptrs = new Map();
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button,a,input,.ui')) return; const n = performance.now(); if (S.mode === 'ending') return endTap(); if (S.play && S.mode === 'play' && BK.KG.ptr('down', e)) return;
  const side = e.clientX < innerWidth / 2 ? -1 : 1;   // 連打と手すりの間は、画面の左半分・右半分がボタンになる
  if (S.mode === 'play' && (S.duel === 'mash' || S.duel === 'lids')) { shiftLane(side); return; }
  if (S.mode === 'play' && S.duel === 'glide') { S.up = S.upUsed = true; S.upN = (S.upN || 0) + 1; S.upId = e.pointerId; return; }   // 紙飛行機: 画面のどこを押していても、上がる
  if (railOn()) { shiftLane(side); S.hold = side; S.holdId = e.pointerId; return; }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, ex: e.clientX, lx: e.clientX, ly: e.clientY, t: n, t0: n, ta: 0, moved: 0, h: 0, v: 0, acted: false });
});
// 指をはなさなくても、続けて操作できる（はらうたびに、そこを新しい出発点にする）。指が何本でも、それぞれ効く
addEventListener('pointermove', e => {
  if (S.play && S.mode === 'play' && BK.KG.ptr('move', e)) return;
  const p = ptrs.get(e.pointerId); if (!p) return; const n = performance.now();
  if (S.mode !== 'play') { p.x = p.ex = e.clientX; p.y = e.clientY; p.t = p.tm = n; p.h = p.v = 0; return; }
  if (e.pointerType === 'mouse') return mouseMove(p, e, e.timeStamp || n);   // 動かした時刻で測る（画面が重くて処理がおくれても、止まったと読みちがえない）
  if (p.acted && n - p.ta > 200) { p.h = p.v = 0; }   // 少し間があいたら、同じ向きでも、短くはらうだけでよい
  const dx = e.clientX - p.x, dy = e.clientY - p.y, ax = Math.abs(dx), ay = Math.abs(dy), slow = n - p.t > 220 ? 1.7 : 1; p.moved = Math.max(p.moved, ax, ay);
  const go = () => { p.x = e.clientX; p.y = e.clientY; p.t = p.ta = n; p.acted = true; };
  if (ax > ay) { const d = dx > 0 ? 1 : -1; if (ax > (p.h === d ? CFG.swipeMore : CFG.swipe) * slow) { shiftLane(d); go(); p.h = d; p.v = 0; } }
  else { const d = dy > 0 ? 1 : -1; if (ay > (p.v === d ? 90 : CFG.swipe * 1.4) * slow) { d < 0 ? jump() : slide(); go(); p.v = d; p.h = 0; } }
});
// マウス: 指より小さく速く動くので、読み方を分ける。横が基本で、とぶ・すべるのは、はっきり縦に動かした時だけ。1回の動きで移るのは、となりの道まで（いったん止めるか、はなすか、反対へ動かすと、次が効く）
function mouseMove(p, e, n) {
  const gap = n - (p.tm || p.t0); if (gap > CFG.mouseRest && Math.hypot(e.clientX - p.lx, e.clientY - p.ly) < gap * 0.15) { p.x = p.ex = p.lx; p.y = p.ly; p.h = p.v = 0; }   // 止まっていた: そこが新しい出発点（間があいても、大きく動いていれば、画面が引っかかっただけ）
  p.tm = n; p.lx = e.clientX; p.ly = e.clientY; const dx = e.clientX - p.x, dy = e.clientY - p.y, ax = Math.abs(dx), ay = Math.abs(dy); p.moved = Math.max(p.moved, ax, ay);
  const go = () => { p.x = p.ex = e.clientX; p.y = e.clientY; p.acted = true; };
  if (p.h) {   // もう横へ移った: 同じ向きへは、これ以上移らない。もどす動きは、いちばん遠い所から測る
    if ((e.clientX - p.ex) * p.h > 0) p.ex = e.clientX; const back = (p.ex - e.clientX) * p.h;
    if (back > CFG.mouseBack && ay < back * CFG.mouseSteep) { shiftLane(-p.h); const h = -p.h; go(); p.h = h; p.v = 0; return; }
  } else if (ax > CFG.mouseSide && ay < ax * CFG.mouseSteep) { shiftLane(dx > 0 ? 1 : -1); go(); p.h = dx > 0 ? 1 : -1; p.v = 0; return; }
  const v = dy > 0 ? 1 : -1; if (p.v !== v && ay > CFG.mouseUp * (p.h ? 1.5 : 1) && ay > ax * CFG.mouseSteep) { v < 0 ? jump() : slide(); go(); p.v = v; p.h = 0; }
}
const ptrEnd = e => { if (S.play && S.mode === 'play') BK.KG.ptr('up', e); if (S.upId === e.pointerId) { S.up = false; S.upId = undefined; } if (S.holdId === e.pointerId) { S.hold = 0; S.holdId = undefined; } const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId); if (e.type === 'pointerup' && !p.acted && p.moved < 12 && performance.now() - p.t0 < 300) jump(true); };
addEventListener('pointerup', ptrEnd); addEventListener('pointercancel', ptrEnd);
stage.addEventListener('touchmove', e => { if (!e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
function laneOf(x) { return clamp(Math.round(x / CFG.lane), -1, 1); }
function laneOpen(n) { return !(groundH(n * CFG.lane, S.z) > S.y + 0.55 || blockedAt(n * CFG.lane, S.z) || blockedAt(n * CFG.lane, S.z + 1.2)); }
function shiftLane(d, again) {
  if (winOn() || faceOn() || S.mode !== 'play' || S.picking || S.duel === 'glide') return false;
  if (!again && S.boss && BK.press(d)) return true; if (S.duel === 'mash' || S.duel === 'lids') return false;
  if (railOn()) { if (!again) S.balV += d * 0.5; return true; }
  const l = laneOf(S.tx), n = clamp(l + d, -1, 1);
  if (n === l || !laneOpen(n)) {   // はしの道では、かべに当たった手ごたえだけ。ふさがっている時は、少しの間おぼえておいて、あいたらすぐ移る
    if (!again) { S.bump = d; S.bumpT = 0.22; window.SND && window.SND.play('brace'); buzz(6); if (n !== l) { S.laneBuf = d; S.laneBufT = 0.4; } } return false;
  }
  S.tx = n * CFG.lane; S.shifts = (S.shifts || 0) + 1; S.laneBufT = 0; return true;
}
function buzz(ms) { try { if (!REDUCE && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { } }   // スマホが小さくふるえる（対応している機種だけ）
// となりの道へ移った手ごたえ: 風切りの線・足もとの砂ぼこり・音・ふるえ
function shiftFx(d) {
  S.dashDir = d; S.dashFx = 1; S.dashX0 = S.x; S.dashX1 = S.tx;
  for (let i = 0; i < 9; i++) { const s = sparks[sparkI++ % SP]; s.p.set(S.x - d * 0.1, 0.08 + Math.random() * 0.25, -S.z + (Math.random() - 0.5) * 0.5); s.v.set(-d * (1.5 + Math.random() * 2.5), 0.6 + Math.random() * 1.3, (Math.random() - 0.3) * 2); s.c.set(0xfff0d0); s.life = 0.3 + Math.random() * 0.25; s.g = 3; }
  window.SND && window.SND.play(Math.random() < 0.5 ? 'shift' : 'shift2'); buzz(10);
}
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) return;
  if (S.mode === 'ending' && e.code === 'Space' && !e.repeat) { e.preventDefault(); return endTap(); }
  if (S.mode !== 'play') return;
  if (S.play && S.duel !== 'glide' && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) { e.preventDefault(); if (!e.repeat) BK.press(0); return; }
  if (S.duel === 'glide' && /^(Arrow(Up|Left|Right)|Space|Key[WAD])$/.test(e.code)) { S.up = S.upUsed = true; if (!e.repeat) S.upN = (S.upN || 0) + 1; e.preventDefault(); return; }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { if (!e.repeat) { shiftLane(-1); S.hold = -1; } e.preventDefault(); }
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') { if (!e.repeat) { shiftLane(1); S.hold = 1; } e.preventDefault(); }
  else if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) { jump(); e.preventDefault(); }
  else if ((e.code === 'ArrowDown' || e.code === 'KeyS') && !e.repeat) { slide(); e.preventDefault(); }
});
addEventListener('keyup', e => { if (S.up && S.upId === undefined) S.up = false; const d = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : 0; if (d && S.hold === d) S.hold = 0; });
// 描画が端末の側で中断された時（メモリ不足など）: 止めて待ち、もどったら、映りこみの光を作り直す
let glLost = false;
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); glLost = true; ptrs.clear(); if (S.mode === 'play' && window.UI) window.UI.pause(true); });
renderer.domElement.addEventListener('webglcontextrestored', () => { glLost = false; makeEnv(); fit(); last = performance.now(); });
addEventListener('blur', () => { ptrs.clear(); S.hold = 0; S.up = false; S.upId = undefined; });
try { matchMedia('(max-height:460px) and (orientation:landscape) and (pointer:coarse)').addEventListener('change', e => { if (e.matches && S.mode === 'play' && window.UI) window.UI.pause(true); }); } catch (e) { }   // スマホを横にした時は、止める
document.addEventListener('visibilitychange', () => { if (document.hidden) { ptrs.clear(); if (S.mode === 'play' && window.UI) window.UI.pause(true); } last = performance.now(); });

// ================================================================ 物の小さな絵（図鑑・結果の画像・字幕で使う）
const iconCache = {};
function icon(kind) {
  if (iconCache[kind]) return iconCache[kind];
  const src = models[kind]; if (!src) return '';
  const N = 192, rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 });
  const sc = new THREE.Scene(); sc.environment = scene.environment; sc.environmentIntensity = 0.9;
  const o = src.clone(); o.rotation.y = -0.55; sc.add(o);
  const key = new THREE.DirectionalLight(0xfff2dd, 3.2); key.position.set(2, 4, 3); sc.add(key, new THREE.AmbientLight(0xffffff, 1.1));
  const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20); cam.position.set(c.x, c.y + size * 0.75, c.z + size * 1.55); cam.lookAt(c);
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
  const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(prev); rt.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), im = g.createImageData(N, N);
  const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) lut[i] = Math.round(255 * Math.pow(Math.min(1, i / 255 * 1.15), 1 / 2.2));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = ((N - 1 - y) * N + x) * 4, b = (y * N + x) * 4; im.data[b] = lut[px[a]]; im.data[b + 1] = lut[px[a + 1]]; im.data[b + 2] = lut[px[a + 2]]; im.data[b + 3] = px[a + 3]; }
  g.putImageData(im, 0, 0);
  return iconCache[kind] = cv.toDataURL('image/png');
}

// ================================================================ ほかのファイルから使う口
const G = window.G = {
  S, CFG, save, keep, memberLv, misNow, ready, renderer, scene, camera, nightCfg, get quality() { return qLv; },
  // いま流す曲の名前と、もうすぐ使う曲（sound.js の scene）
  music() {
    const n = nightCfg(S.night), b = S.boss, z = S.zone, P = ['yashiki', 'machi', 'sando', 'yane', 'eki', 'umi', 'koubou', 'kumo', 'tou', 'tou', 'hon', 'studio'], here = P[n.biome] || 'yashiki';
    const now = S.dawn > 0 || S.bossDone && S.mode === 'play' && !b || b && b.dead > 0 && !(b.id === 'kage' && BK.FB.finDawn() <= 0) ? 'clear' : b ? (b.id === 'king' ? 'daioh' : b.id === 'futon' ? 'last' : b.id === 'kage' ? 'kage' : 'boss') : z && z.on && z.kind !== 'gita' ? 'ride' : here;
    const k = S.nightT / (S.nl || 1), next = now === 'clear' ? P[nightCfg(S.night + 1).biome] : k > 0.6 ? 'clear' : k > 0.35 && n.boss ? (n.boss === 'king' ? 'daioh' : n.boss === 'futon' ? 'last' : 'boss') : k > 0.02 ? 'ride' : ''; return [now, next];
  },
  start(tower) { S.want = tower ? 'rush' : ''; setRoom(plainOn() ? 'washitsu' : save.room || 'washitsu'); reset(); }, choosePower, lift, up(on) { S.up = on; if (on) { S.upUsed = true; S.upN = (S.upN || 0) + 1; } }, hold(d, on) { S.hold = on ? d : S.hold === d ? 0 : S.hold; },   /* 見本で出していた相手は、始める時に元へ戻す */
  endSkip() { if (S.mode === 'ending' && S.endT > 1.5) { if (S.ura) S.jT = Math.max(S.jT, BK.FB.JI.main - 0.001); else endNext(); } },
  title() {
    S.ranked = false; if (window.GHRank) window.GHRank.drop('hori-dash');   // 途中でやめたら、順位には数えない
    BK.FB.endOff(); S.omen = S.ended = S.cleared = S.flip = S.endless = S.ura = S.jT = 0; setRoom(save.room || 'washitsu');
    freePlats(true);
    for (const o of S.obs) if (o.o) freeOb(o); for (const it of S.items) freeItem(it); for (const e of S.ents) { if (e.o) scene.remove(e.o); if (e.m) scene.remove(e.m); }
    if (zoneGate) zoneGate.visible = false;
    clearCourse(); Object.assign(S, { mode: 'title', playK: 0, cine: 'title', camK: 1, corner: null, zone: null, hills: [], hillEnd: 0, slide: 0, ride: 0, obs: [], items: [], ents: [], night: 0, nightT: 0, dawn: 0, alarm: 0, x: 0, tx: 0, y: 0, air: false, stumble: 0, safe: 0, speed: CFG.speed0, gap: 6, fallT: 0, look: 0, fly: null, flyK: 0, duel: '', gauge: null, lidK: 0, hold: 0, bal: 0, picking: null, clear: false, pw: {} });
    suckMesh.visible = yawnMesh.visible = false; clearBoss(); S.course = 'omote'; if (fu) { fu.rest = 0; fu.lunge = 0; } if (hero) { hero.visible = true; hero.rotation.set(0, 0, 0); setBiome(0); }
  },
  setPaused(v) { paused = v; last = performance.now(); if (v) ptrs.clear(); },
  applySkins, setRoom, skinOpen, get room() { return roomId; }, danger, pullMul, MON,
  // 相手の絵（えらぶ画面のカード用）: その相手に入れかえて撮り、元へ戻す
  // 写真館: まわりを消して、明るい無地の背景で主人公だけを撮る（明かりの数は変えない＝作り直しで止まらないように）
  studio(bgHex, setup) {
    const keep = [hero.position.clone(), hero.rotation.clone(), hero.scale.clone(), hero.visible], hidden = [], li = []; pose(0);
    for (const o of scene.children) { let has = o === hero || o.isLight; if (!has) o.traverse(q => { if (q.isLight || q === hero) has = true; }); if (!has && o.visible) { hidden.push(o); o.visible = false; } }
    scene.traverse(o => { if (o.isLight) { li.push([o, o.intensity]); if (o !== hemi && o !== moonL) o.intensity = 0; } });
    const bg = scene.background.clone(), fd = scene.fog.density, hc = hemi.color.clone(), hg = hemi.groundColor.clone(), mc = moonL.color.clone(), mp = moonL.position.clone(), be = bloom.enabled, ex = renderer.toneMappingExposure, rv = monRig.visible;
    scene.background.setHex(bgHex); scene.fog.density = 0; hemi.color.setHex(0xffffff); hemi.groundColor.setHex(0x8a8a9a); hemi.intensity = 1.5; moonL.color.setHex(0xfff4e6); moonL.intensity = 2.6; moonL.position.copy(moonL.target.position).add(V2.set(-3, 5, -7)); bloom.enabled = false; renderer.toneMappingExposure = 1; monRig.visible = false;
    hero.visible = true; hero.scale.setScalar(1); let c = null; try { c = setup(); } catch (e) { }
    scene.background.copy(bg); scene.fog.density = fd; hemi.color.copy(hc); hemi.groundColor.copy(hg); moonL.color.copy(mc); moonL.position.copy(mp); bloom.enabled = be; renderer.toneMappingExposure = ex; monRig.visible = rv; for (const [o, v] of li) o.intensity = v; for (const o of hidden) o.visible = true;
    hero.position.copy(keep[0]); hero.rotation.copy(keep[1]); hero.scale.copy(keep[2]); hero.visible = keep[3]; pose(0); return c;
  },
  // 目もとの写真（ボスが出た時・無敵になった時に、横から入ってくる帯に使う）
  faceShot(w, h, fov = 6.2) { return G.studio(0xc21a24, () => { hero.rotation.set(0, 0, 0); H.body.rotation.set(0, 0, 0); H.head.rotation.set(0.1, 0, 0); hero.updateMatrixWorld(true); const e = H.head.getWorldPosition(new THREE.Vector3()), hz = -S.z, y = e.y + 0.092 * HERO; return G.shot(w, h, { pos: [e.x, y - 0.02, e.z - hz - 1.5], look: [e.x, y, e.z - hz], fov }); }); },
  // 服のカードの絵
  wearShot(id, w, h) { applySkins({ wear: id }); const c = G.studio(0x5b6b9a, () => { hero.rotation.set(0, 0.25, 0); applyPose('biceps', 1); H.legL.rotation.x = H.legR.rotation.x = 0; H.kneeL.rotation.x = H.kneeR.rotation.x = 0.05; return G.shot(w, h, { pos: [0.2, 1.25, -3.0], look: [0, 1.12, 0], fov: 36 }); }); applySkins(); return c; },
  repose() { pose(0); }, steer: d => shiftLane(d),   /* 相手を入れかえた直後に、姿をそろえる */
  // ボス1体だけの写真（塔の入口に並べる）
  bossShot(id, w, h, dark) { return G.studio(dark ? 0x5a48b8 : 0x2a2160, () => { const src = models['boss_' + id], ud = src.userData; src.userData = {}; if (id === 'futon') BK.FB.stack.visible = true; const o = id === 'kage' ? src : src.clone(), hz = -S.z; src.userData = ud; hero.visible = false; o.visible = true; o.position.set(0, 0, hz); o.rotation.set(0, 0, 0); o.scale.setScalar(1); scene.add(o); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), q = b.getSize(new THREE.Vector3()), r = Math.max(q.y, q.x * h / w) * (window.BOSSES[id].sky || id === 'kage' ? 1.0 : 2.1); if (dark) scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x0c0820 }); const pic = G.shot(w, h, { pos: [0.5 * r * 0.4, c.y + q.y * 0.1, r], look: [c.x, c.y, 0], fov: 32 }), k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(pic, 0, 0); scene.overrideMaterial = null; scene.remove(o); if (id === 'futon') BK.FB.stack.visible = false; return k; }); },
  roomShot(id, w, h) { const was = roomId; setRoom(id, true); pose(0); const c = G.shot(w, h, { pos: [1.7, 2.5, -1.0], look: [0, 1.5, 5.4], fov: 58 }); setRoom(was, true); pose(0); return c; },
  project(p) { V.copy(p).project(camera); return [(V.x + 1) / 2 * cw - side, (1 - V.y) / 2 * vh]; },
  heroPos, icon,
  // 結果の画像に使う写真: 布団に寄って、横長で撮る（まぶたが閉じている間に撮るので、画面には出ない）
  shot(w = 960, h = 660, opt) {   // opt = { pos: [x, y, z], look: [x, y, z], fov }（主人公からの位置。宣伝用の絵を撮る時だけ使う）
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const kp = camera.position.clone(), kq = camera.quaternion.clone(), kf = camera.fov, ka = camera.aspect, pr = renderer.getPixelRatio(), hz = -S.z, fz = fu.g.position.z;
    try {
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); composer.setSize(w, h);
      camera.fov = opt ? opt.fov : 52; camera.aspect = w / h;
      if (opt) { camera.position.set(opt.pos[0], opt.pos[1], hz + opt.pos[2]); camera.lookAt(opt.look[0], opt.look[1], hz + opt.look[2]); } else { camera.position.set(2.3, 2.7, fz - 3.4); camera.lookAt(0, 0.5, fz + 2.2); }
      camera.updateProjectionMatrix();
      world.sky.position.copy(camera.position); world.sky.position.y = 0;
      composer.render(); c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);
    } catch (e) { }
    camera.fov = kf; camera.aspect = ka; camera.position.copy(kp); camera.quaternion.copy(kq); renderer.setPixelRatio(pr); fit(); composer.render();
    return c;
  },
};
const DBG = window.DBG = { nightCfg, toPx, get outline() { return BK.KG.outline; }, cam: camera, world, chunks, newZone, newCorner, openCourse, rideCourse, get crs() { return crs; }, scene, THREE, roomMeshes: () => fu && fu.g, hero2: () => hero, renderer, startBoss: () => { S.nightT = S.nl; S.bossDone = false; startBoss({ ...nightCfg(S.night), boss: nightCfg(S.night).boss || 'makura' }); }, bossHit, startEnding, afterLast, startBossId: id => { freePlats(true); S.bossDone = false; startBoss({ boss: id }); }, sky: () => crsObjs, get BK() { return BK; }, get RIDES() { return RIDES; }, choosePower, railOn, get statue() { return statue; }, applyPose, addItem, MON, setRoom, view(px, py, pz, tx, ty, tz) { const p = fu.g.position; camera.position.set(p.x + px, p.y + py, p.z + pz); camera.lookAt(p.x + tx, p.y + ty, p.z + tz); camera.updateMatrixWorld(true); composer.render(); },   /* 確認用: 追ってくる相手を、好きな角度から見る */ addWall, addBridge, addHill, placeGimmick, newZone, misNow, addPlat, addPad, newCorner, get corner() { return S.corner; }, addOb, slide, makeRow,
  S, CFG, speed: 1, update, play, fx, start: () => G.start(), jump, finish, nightCfg, addItem, addOb, makeRow, setBiome, models, LANES, OB,
  throwPillows, sendRunner, sendYawn, pose, LOOK, lights: { hemi, moonL, warm }, bloom, world, get fu() { return fu; }, get hero() { return hero; }, H,
  setX(x) { S.tx = laneOf(x) * CFG.lane; },
  draw(dt = 1 / 60) { pose(dt); draw(); window.UI && window.UI.tick(S, dt); },   // 画面が裏にある時でも、1コマ描く
  step(sec, dt = 1 / 60) { for (let t = 0; t < sec && S.mode !== 'result'; t += dt) { if (S.stop > 0) S.stop = 0; if (DBG.auto) DBG.bot(); update(dt); } },
  // 自動で遊ぶ（釣り合いの確かめ用）。auto = { skill: 0〜1（よけそこねにくさ）, greed: 0〜1（すれすれと特別な物をねらう） }
  bot() {
    if (S.mode !== 'play' || RIDES.bot()) return; const a = DBG.auto, look = S.speed * (0.5 + 0.45 * a.skill), R = CFG.heroR;
    const near = S.obs.filter(o => !o.done && !o.fly && o.z - S.z > -1 && o.z - S.z < look);
    const threats = near.filter(o => !o.pit).map(o => ({ x: o.x, w: o.w, high: o.high, low: o.low || o.high, dz: o.z - S.z, dp: o.dp }));
    for (const e of S.ents) { if (e.kind === 'pillow') threats.push({ x: e.x, w: 1.5, low: false, dz: e.tz - S.z, dp: 1 }); else if ((e.kind === 'sheep' || e.kind === 'mikan') && !e.passed && S.z - e.z < 16) threats.push({ x: e.x, w: OB[e.kind].w + 0.3, low: false, dz: 0, dp: 30, run: 1 }); }
    for (const e of S.ents) if (e.kind === 'drop' && !e.glow && e.tz - S.z < look) threats.push({ x: e.x, w: OB[e.type].w, low: !!OB[e.type].low, dz: e.tz - S.z, dp: 1 });
    const cost = x => { let c = Math.abs(x - S.x) * 0.3; for (let d = 0; d < look; d += 2) if (blockedAt(x, S.z + d)) { c += 500; break; } for (const h of S.holes) if (h.s0 - S.z < look && S.z < h.s1) { if (Math.abs(x - h.lanes[0].x) > 0.5) c += Math.abs(x - h.lanes[1].x) < 0.5 && a.greed > 0.5 ? 2 : 500; } if (x !== S.tx && (groundH(x, S.z) > S.y + 0.55 || groundH(x, S.z + 2.5) > S.y + 0.9)) c += 500; if (inZone()) for (const it of S.items) if (it.zone && !it.dead && it.z - S.z > 0 && it.z - S.z < 6 && Math.abs(it.x - x) < 0.5) c -= 20; for (const it of S.items) if (it.d.bad && !it.dead && it.z - S.z > 0 && it.z - S.z < look * 0.5 && Math.abs(it.x - x) < 0.5) c += 4; for (const e of S.ents) if ((e.kind === 'glow' || (e.kind === 'drop' && e.glow)) && (e.tz || e.z) - S.z < look * 0.6 && Math.abs(e.x - x) < 0.5) c -= 8; for (const t of threats) { const side = Math.abs(x - t.x) - (t.w / 2 + R); if (side < 0.08) c += t.low ? 3 : 50; else if (side < CFG.nearDist) c -= a.greed * 2; } for (const it of S.items) if (!it.dead && it.z - S.z > 0 && it.z - S.z < look && Math.abs(it.x - x) < 0.5) c -= (it.kind === 'coffee' ? 0.4 : 2.5 * a.greed + 0.5); return c; };
    if (!a.cool || a.cool <= 0) { let best = S.tx, bc = 1e9; for (const x of LANES) { const c = cost(x) + (Math.random() < (1 - a.skill) * 0.04 ? -60 : 0); if (c < bc) { bc = c; best = x; } } S.tx = best; a.cool = 0.06 + (1 - a.skill) * 0.25; } else a.cool -= 1 / 60;
    let jmp = false;
    for (const t of threats) if (t.low && !t.high && !t.run && Math.abs(S.x - t.x) < t.w / 2 + R + 0.05 && t.dz - t.dp / 2 < S.speed * 0.17 && t.dz > 0) jmp = true;
    for (const it of S.items) if (it.d.bad && !it.dead && Math.abs(it.x - S.x) < 0.6 && it.z - S.z < S.speed * 0.2 && it.z - S.z > 0) jmp = true;
    for (const o of near) if (o.high && Math.abs(S.x - o.x) < o.w / 2 + R && o.z - S.z < S.speed * 0.2 && o.z - S.z > -0.5) { jmp = false; DBG.slide(); }
    for (const o of near) if (o.pit && o.z - 2 - S.z < S.speed * 0.1 && o.z - S.z > 0) jmp = true;
    if (!holeAt(S.x, S.z) && holeAt(S.x, S.z + S.speed * 0.09)) jmp = true;
    for (const it of S.items) if (!it.dead && it.y > 1.3 && Math.abs(it.x - S.x) < 0.6 && it.z - S.z < S.speed * 0.3 && it.z - S.z > 0 && a.greed > 0.3) jmp = true;
    for (const e of S.ents) if (e.kind === 'yawn' && e.warn <= 0 && !e.hit && S.z - e.z < (e.v - S.speed) * 0.32) jmp = true;
    if (jmp && !S.air && Math.random() < 0.5 + a.skill * 0.5) jump();
  },
  info: () => renderer.info.render,
};

ready.then(() => { fit(); $('load') && $('load').remove(); DBG.ready = true; warmUp(); requestAnimationFrame(frame); window.UI && window.UI.boot(); })
  .catch(e => { DBG.error = String(e && e.stack || e); const l = $('load'); if (l) l.textContent = '読みこめませんでした。ページを開き直してください。'; console.error(e); });
