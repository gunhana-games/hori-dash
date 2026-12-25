// ホリダッシュ：音（効果音は audio.js、曲は assets/bgm.mp3（最初の画面・結果）と assets/bgm_chase.mp3（走っている間）。素材の出どころは README.md）
(function () {
  const KEY = 'futon-inryoku-mute';
  // 名前ごとの大きさ（1 = 素材そのまま）。別の名前で呼ばれる音は ALIAS で読みかえる
  const VOL = { catch: 0.8, deep: 0.9, gyudon: 0.9, alarm: 0.8, bell: 0.9, nap: 1, futon: 1, poff: 0.7, snore: 0.9, micro: 1, wake: 0.8, sheep: 0.9, yawn: 0.8, whoosh: 0.9, brace: 0.8, dash: 0.7, tired: 0.8, dawn: 0.8, birds: 0.9, night: 0.8, start: 0.8, best: 0.9, click: 0.7, locked: 0.7, cup: 0.9, shutter: 0.9, eat: 0.8, boyon: 0.8 };
  const ALIAS = { fall: 'whoosh', result: 'snore' };
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];   // 続けて拾うほど、音が上がっていく
  const MUSIC = { title: 0.3, play: 0.5, result: 0.14 };
  let chase = null, tense = 0, beatAt = 0, growlAt = 0;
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
  // 曲は2つ。最初の画面と結果は、オルゴール（布団のさそい）。走っている間は、暗くて重い、追われる曲
  function applyMusic() {
    if (!bgm) return;
    const want = on && unlocked && !ducked && !document.hidden && quiet <= 0, run = mode === 'play';
    bgm.volume = MUSIC[mode] || 0.3; chase.volume = MUSIC.play + 0.14 * tense;
    const a = run ? chase : bgm, b = run ? bgm : chase;
    b.pause();
    if (want) { const p = a.play(); if (p && p.catch) p.catch(() => { }); } else a.pause();
  }
  const SND = window.SND = {
    get on() { return on; },
    unlock() {
      if (unlocked) { if (ctx && ctx.state === 'suspended' && on && !ducked) ctx.resume(); return; }
      unlocked = true;
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination); decodeAll();
        bgm = new Audio('assets/bgm.mp3'); bgm.loop = true; bgm.preload = 'auto';
        chase = new Audio('assets/bgm_chase.mp3'); chase.loop = true; chase.preload = 'auto'; chase.preservesPitch = false;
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
      if (rate) s.playbackRate.value = rate;   // 速さ（＝高さ）を変えて鳴らす
      s.connect(g).connect(master); s.start();
      if (name === 'gyudon') setTimeout(() => SND.play('eat'), 260);
      if (name === 'dawn') setTimeout(() => SND.play('birds'), 500);
      if (name === 'alarm') SND.hush(4.2);   // 目覚ましが鳴っている間は、曲を止める
    },
    count() { return Object.keys(bufs).length; },   // 確認用: 読みこめた効果音の数
    hush(sec) { quiet = sec; applyMusic(); clearTimeout(SND._h); SND._h = setTimeout(() => { quiet = 0; applyMusic(); }, sec * 1000); },
    music(m) { const was = mode; mode = m; if (m !== 'play') { quiet = 0; clearTimeout(SND._h); SND.tension(0); } if (chase && m === 'play' && was !== 'play') { try { chase.currentTime = 0; chase.playbackRate = 1; } catch (e) { } } applyMusic(); },
    // 布団に吸われる瞬間は、曲を止める（あとは、いびきだけ）
    stop() { if (bgm) bgm.pause(); if (chase) chase.pause(); SND.run(false, 0); SND.tension(0); },
    set(v) { on = !!v; try { localStorage.setItem(KEY, on ? '0' : '1'); } catch (e) { } if (v) SND.unlock(); if (master) master.gain.value = on ? 1 : 0; applyMusic(); },
    duck(v) { ducked = !!v; if (ctx) { if (v) ctx.suspend(); else if (on) ctx.resume(); } applyMusic(); },
    // 緊迫: k = 布団の近さ（0〜1）。近いほど、曲が速く高く大きくなり、心臓の音が速くなり、うしろでうなる
    tension(k) {
      tense = k || 0; if (!ctx) return;
      const live = on && !ducked && mode === 'play';
      if (chase) { const r = 1 + 0.12 * Math.max(0, tense - 0.25) / 0.75; if (Math.abs(chase.playbackRate - r) > 0.004) chase.playbackRate = r; chase.volume = MUSIC.play + 0.14 * tense; }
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
