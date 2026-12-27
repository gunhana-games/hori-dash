// ホリダッシュ：音（効果音は audio.js、曲は assets/bgm.mp3（最初の画面・結果）と assets/music/（走っている間。場所ごと・ボス・乗り物・夜明け）。素材の出どころは README.md）
(function () {
  const KEY = 'futon-inryoku-mute';
  // 名前ごとの大きさ（1 = 素材そのまま）。別の名前で呼ばれる音は ALIAS で読みかえる
  const VOL = { catch: 0.8, deep: 0.9, gyudon: 0.9, alarm: 0.8, bell: 0.9, nap: 1, futon: 1, poff: 0.7, snore: 0.9, micro: 1, wake: 0.8, sheep: 0.9, yawn: 0.8, whoosh: 0.9, brace: 0.8, dash: 0.7, tired: 0.8, dawn: 0.8, birds: 0.9, night: 0.8, start: 0.8, best: 0.9, click: 0.7, locked: 0.7, cup: 0.9, shutter: 0.9, eat: 0.8, boyon: 0.8, gt: 0.9 };
  const ALIAS = { fall: 'whoosh', result: 'snore' };
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];   // 続けて拾うほど、音が上がっていく
  const MUSIC = { title: 0.3, play: 0.5, result: 0.14 };
  let tense = 0, beatAt = 0, growlAt = 0;
  let ctx = null, master = null, bufs = {}, bgm = null, mode = 'title', ducked = false, quiet = 0, step = null, stepGain = null, unlocked = false;
  let on = true; try { on = localStorage.getItem(KEY) !== '1'; } catch (e) { }

  function decodeAll() {
    if (typeof AUDIO_DATA === 'undefined') return;   // const で書かれているので、window.AUDIO_DATA では見えない
    for (const k in AUDIO_DATA) {
      const bin = atob(AUDIO_DATA[k]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      ctx.decodeAudioData(u.buffer, b => { bufs[k] = b; if (k === 'steps') startSteps(); }, () => { });
    }
  }
  function startSteps() {   // 畳を走る足音。鳴らしっぱなしで、大きさと速さだけ変える
    if (step || !bufs.steps) return;
    step = ctx.createBufferSource(); step.buffer = bufs.steps; step.loop = true; stepGain = ctx.createGain(); stepGain.gain.value = 0;
    step.connect(stepGain).connect(master); step.start();
  }
  // 曲。最初の画面と結果は、オルゴール（布団のさそい）。走っている間は、場所・ボス・乗り物・夜明けで変わる
  // 場所の曲は、切れ目なくくり返すように、頭と終わりに余分を付けた形（tools/build_music.py）。LOOP = くり返す所の始まりと終わり（秒）
  const LOOP = /*LOOP*/{ yashiki: [0.15, 40.15], machi: [0.15, 44.79079], sando: [0.15, 35.53952], yane: [0.15, 48.41816], eki: [0.15, 49.79376], umi: [0.15, 45.31585], koubou: [0.15, 46.40392], kumo: [0.15, 34.03236], tou: [0.15, 37.91129], boss: [0.15, 37.49163], daioh: [0.15, 24.76034], ride: [0.15, 37.48333], hon: [0.15, 43.29608], studio: [0.15, 52.89723], last: [0.15, 56.46399], kage: [0.15, 54.99005], end: [0.15, 36.15] }/*END*/;
  const VOLM = { clear: 0.62, ride: 0.52 }, tracks = {}, posOf = {};
  let cur = null, wantT = '';
  function track(n) {   // 曲を取りよせる（1回だけ。使わなくなった古い曲は、少しずつ手ばなす）
    let t = tracks[n]; if (t) { t.at = performance.now(); return t; }
    t = tracks[n] = { n, buf: null, at: performance.now() };
    const keys = Object.keys(tracks).filter(k => k !== wantT && !(cur && cur.n === k)); if (keys.length > 3) { keys.sort((a, b) => tracks[a].at - tracks[b].at); for (const k of keys.slice(0, keys.length - 3)) if (k !== n) delete tracks[k]; }
    fetch('assets/music/' + n + '.mp3?v=1').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, ng) => ctx.decodeAudioData(b, ok, ng))).then(b => { t.buf = b; if (wantT === n) applyMusic(); }).catch(() => { delete tracks[n]; if (wantT === n) setTimeout(() => { if (wantT === n) applyMusic(); }, 3000); });
    return t;
  }
  const runVol = () => (VOLM[wantT] || MUSIC.play) + 0.1 * tense;
  function halt(fade) {
    if (!cur) return; const c = cur, t = ctx.currentTime; cur = null; const L = LOOP[c.n]; if (L) { const d = (t - c.t0) * c.rate + c.off; posOf[c.n] = L[0] + (d - L[0]) % (L[1] - L[0]); if (!(posOf[c.n] >= 0)) posOf[c.n] = L[0]; }
    c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, fade / 3); try { c.s.stop(t + fade * 1.6); } catch (e) { }
  }
  function applyMusic() {
    if (!bgm) return;
    const want = on && unlocked && !ducked && !document.hidden && quiet <= 0, run = mode === 'play';
    bgm.volume = MUSIC[mode] || 0.3;
    if (want && !run) { const p = bgm.play(); if (p && p.catch) p.catch(() => { }); } else bgm.pause();
    if (!want || !run || !wantT) { halt(0.12); return; }
    if (cur && cur.n === wantT) return;
    const t = track(wantT); if (!t.buf) { if (cur) halt(0.5); return; }
    halt(0.3); const L = LOOP[wantT], s = ctx.createBufferSource(), g = ctx.createGain(), now = ctx.currentTime, off = L ? posOf[wantT] || L[0] : 0;
    s.buffer = t.buf; if (L) { s.loop = true; s.loopStart = L[0]; s.loopEnd = L[1]; } g.gain.value = 0; g.gain.setTargetAtTime(runVol(), now, 0.05); s.connect(g).connect(master); s.start(now, off); cur = { n: wantT, s, g, t0: now, off, rate: 1 };
    if (!L) s.onended = () => { if (cur && cur.s === s) cur = null; };
  }
  const SND = window.SND = {
    get on() { return on; },
    unlock() {
      if (unlocked) { if (ctx && ctx.state === 'suspended' && on && !ducked) ctx.resume(); return; }
      unlocked = true;
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination); decodeAll();
        bgm = new Audio('assets/bgm.mp3'); bgm.loop = true; bgm.preload = 'auto';
        if (wantT) track(wantT);
      } catch (e) { }
      applyMusic();
    },
    play(name, a, rate) {
      if (!on || !ctx || ducked) return;
      name = ALIAS[name] || name; const b = bufs[name]; if (!b) return;
      const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = VOL[name] === undefined ? 0.8 : VOL[name];
      if (name === 'catch' || name === 'deep') s.playbackRate.value = Math.pow(2, SCALE[Math.min(Math.max((a || 1) - 1, 0), SCALE.length - 1)] / 12) * (name === 'deep' ? 0.5 : 1);
      else if (name === 'dash') s.playbackRate.value = 0.85 + 0.5 * (a || 0);
      else if (name === 'poff') s.playbackRate.value = 0.9 + Math.random() * 0.3;
      else if (name === 'roar' || name === 'roar2' || name === 'growl' || name === 'growl2') s.playbackRate.value = (a || 0.72) * (0.94 + Math.random() * 0.12);   // 低くして、大きな物の声に
      else if (name === 'heart') { s.playbackRate.value = 0.9; g.gain.value *= a || 1; }
      else if (name === 'gt') g.gain.value *= a || 1;
      if (rate) s.playbackRate.value = rate;   // 速さ（＝高さ）を変えて鳴らす
      s.connect(g).connect(master); s.start();
      if (name === 'gyudon') setTimeout(() => SND.play('eat'), 260);
      if (name === 'dawn') setTimeout(() => SND.play('birds'), 500);
      if (name === 'alarm') SND.hush(4.2);   // 目覚ましが鳴っている間は、曲を止める
    },
    count() { return Object.keys(bufs).length; },   // 確認用: 読みこめた効果音の数
    hush(sec) { quiet = sec; applyMusic(); clearTimeout(SND._h); SND._h = setTimeout(() => { quiet = 0; applyMusic(); }, sec * 1000); },
    music(m) { const was = mode; mode = m; if (m !== 'play') { quiet = 0; clearTimeout(SND._h); SND.tension(0); } if (m === 'play' && was !== 'play') for (const k in posOf) delete posOf[k]; applyMusic(); },
    // 走っている間の曲を選ぶ（場所の名前・boss・daioh・ride・clear）。next = もうすぐ使う曲（先に取りよせておく）
    scene(n, next) { if (n !== wantT) { wantT = n; if (n === 'clear') delete posOf[n]; applyMusic(); } if (next && ctx && on) track(next); },
    get now() { return { want: wantT, cur: cur && cur.n, have: Object.keys(tracks).filter(k => tracks[k].buf) }; },   // 確認用
    // 布団に吸われる瞬間は、曲を止める（あとは、いびきだけ）
    stop() { if (bgm) bgm.pause(); if (ctx) halt(0.05); wantT = ''; SND.run(false, 0); SND.tension(0); },
    set(v) { on = !!v; try { localStorage.setItem(KEY, on ? '0' : '1'); } catch (e) { } if (v) SND.unlock(); if (master) master.gain.value = on ? 1 : 0; applyMusic(); },
    duck(v) { ducked = !!v; if (ctx) { if (v) ctx.suspend(); else if (on) ctx.resume(); } applyMusic(); },
    // 緊迫: k = 布団の近さ（0〜1）。近いほど、曲が速く高く大きくなり、心臓の音が速くなり、うしろでうなる
    tension(k) {
      tense = k || 0; if (!ctx) return;
      const live = on && !ducked && mode === 'play';
      if (cur && cur.n !== 'clear') { const r = 1 + 0.08 * Math.max(0, tense - 0.25) / 0.75, t = ctx.currentTime; if (Math.abs(cur.rate - r) > 0.004) { cur.off += (t - cur.t0) * cur.rate; cur.t0 = t; cur.rate = r; cur.s.playbackRate.setValueAtTime(r, t); } if (t - cur.t0 > 0.3 || cur.v !== undefined) { const v = Math.round(runVol() * 50) / 50; if (v !== cur.v) { cur.v = v; cur.g.gain.setTargetAtTime(v, t, 0.15); } } }
      if (!live || tense < 0.45) { beatAt = 0; return; }
      const now = performance.now();
      if (now >= beatAt) { SND.play('heart', 0.35 + 0.65 * tense); beatAt = now + (1050 - 560 * tense); }
      if (tense > 0.62 && now >= growlAt) { SND.play(Math.random() < 0.5 ? 'growl' : 'growl2'); growlAt = now + 3800 + Math.random() * 3200; }
    },
    run(active, k) {   // 足音: 布団に近いほど、速く
      if (!stepGain) return;
      const t = ctx.currentTime; stepGain.gain.setTargetAtTime(active && on ? 0.5 : 0, t, 0.08); step.playbackRate.setTargetAtTime(0.95 + 0.55 * (k || 0), t, 0.1);
    },
  };
  // 最初にどこかを押した時に、音を出せるようにする（ブラウザの決まり）
  const first = () => { SND.unlock(); removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true); };
  addEventListener('pointerdown', first, true); addEventListener('keydown', first, true);
  document.addEventListener('visibilitychange', () => { if (ctx) { if (document.hidden) ctx.suspend(); else if (on && !ducked) ctx.resume(); } applyMusic(); });
})();
