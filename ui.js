// ホリダッシュ：画面（最初・遊んでいる時の表示・結果・図鑑・着せかえ）。3D と遊びの中身は main.js。
(function () {
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const show = (el, v) => el.classList.toggle('hide', !v);
  const G = () => window.G;
  const SND = (n, a) => { try { window.SND && window.SND.play(n, a); } catch (e) { } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COARSE = matchMedia('(pointer:coarse)').matches;
  const FRAMED = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

  // ---- 書体（使う文字だけを埋めこんだ font.js から）----
  const fontsReady = window.FONTS_READY = (async () => {
    if (typeof FONT_DATA === 'undefined' || !window.FontFace) return;   // const で書かれているので、window.FONT_DATA では見えない
    const names = { dela: 'FiDela', maru: 'FiMaru', min: 'FiMin' };
    await Promise.all(Object.keys(names).map(async k => {
      if (!FONT_DATA[k]) return;
      try { const f = new FontFace(names[k], 'url(data:font/woff2;base64,' + FONT_DATA[k] + ')'); await f.load(); document.fonts.add(f); } catch (e) { }
    }));
  })();

  let lastBf = '', lastEye = '', lastDz = false, lastGw = '', lastVo = '', lastNw = '', lastScore = -1, lastClock = '', lastGap = -1, lastMul = '', lastCombo = -1, guideShown = '', capT = 0, runSeen = {}, resultAt = 0, res = null, cardBlob = null, eyesT = 0;

  let lastDu = '', lastGa = -1, lastPT = 0, lastLi = 0, lastTower = false, pickAt = 0;
  let clT = 0, lastClear = false, lastFlip = '布団まで';
  const clockText = s => Math.floor(s / 60) + '分' + String(Math.floor(s % 60)).padStart(2, '0') + '秒';
  const timeText = h => { const m = Math.round(h * 6) * 10, hh = Math.floor(m / 60), mm = m % 60; return (hh ? hh + '時間' : '') + (mm || !hh ? mm + '分' : ''); };

  // 道のり: いま何番目の夜か。その場所の夜を順に並べる（最後の夜をこえた後は、先へずらす）
  function trip(i) {
    const list = G().S.course === 'ura' ? window.NIGHTS_URA : window.NIGHTS, last = G().S.course === 'omote' && !G().S.endless, n = list.length + (last ? 1 : 0), from = last ? 0 : Math.max(0, i + 2 - n), out = [];   // いつもの夜は、8つの夜と、最後の夜
    for (let k = 0; k < n; k++) out.push({ i: from + k, boss: !!G().nightCfg(from + k).boss });
    return out;
  }
  // イベントの順位: 今の1位（イベント中だけ出る）と、月額メンバーの「おまけあり・なし」
  function rankNow() {
    if (!window.GHRank || !window.GHRank.now) { UI.rankOpen = false; return drawPlain(); }
    drawPlain(); window.GHRank.now('hori-dash', $('rankNow')).then(x => { UI.rankOpen = !!x; if (!x) $('rankNow').textContent = ''; drawPlain(); }, () => { UI.rankOpen = false; drawPlain(); });
  }
  function drawPlain() {
    const on = UI.rankOpen === true && G().memberLv() >= 1, om = curCourse() === 'omote', pl = !!G().save.plain; $('plain').classList.toggle('hide', !on); if (!on) return;
    $('plainSeg').style.display = om ? '' : 'none'; for (const b of $('plainSeg').children) { const s = (b.dataset.v === '1') === pl; b.classList.toggle('on', s); b.setAttribute('aria-pressed', s); }
    $('plainMsg').textContent = om && pl ? 'この回は順位に入ります' : 'この回は順位に入りません';
  }
  const UI = window.UI = {
    rankOpen: null,   // イベント中か（null = まだ分からない）
    // 大あくびを撮る遊び（power.js）: ねらうわくと、撮れた写真
    finder(x, y, r, off) { const f = $('finder'); if (x === null) { f.classList.remove('on'); return; } const q = stage.getBoundingClientRect(); f.classList.add('on'); f.classList.toggle('off', !!off); f.style.width = f.style.height = r * 2 + 'px'; f.style.transform = 'translate(' + (x - q.left - r) + 'px,' + (y - q.top - r) + 'px)'; },
    photos(on) { const p = $('photos'); p.textContent = ''; p.classList.toggle('on', !!on); },
    photo(src, sx, sy, size, ok) { const c = document.createElement('canvas'); c.width = c.height = 160; try { c.getContext('2d').drawImage(src, sx, sy, size, size, 0, 0, 160, 160); } catch (e) { } c.className = ok ? 'ok' : 'ng'; $('photos').appendChild(c); if (!ok) setTimeout(() => c.remove(), 700); },
    boot() {
      fontsReady.then(() => { });
      UI.toTitle();
      $('bSound').classList.toggle('off', !(window.SND && window.SND.on));
    },
    toTitle() {
      G().title(); G().setPaused(false);
      for (const id of ['hud', 'pad', 'bPause', 'sResult', 'ending', 'sPause', 'sBook', 'sDress', 'sTower', 'sPick']) show($(id), false);
      show($('sTitle'), true); show($('bSound'), true);
      stage.classList.remove('shut', 'slowshut');
      const s = G().save;
      drawCourses(); rankNow();
      window.SND && window.SND.music('title');
    },
    startGame(tower) {
      lastTower = !!tower; show($('sTower'), false); show($('sPick'), false);
      show($('sTitle'), false); show($('sResult'), false); show($('ending'), false); show($('hud'), true); show($('bPause'), true); padShow();
      stage.classList.remove('shut', 'slowshut');
      lastScore = -1; lastGap = -1; lastMul = ''; runSeen = {}; res = null; cardBlob = null; $('caption').classList.remove('on'); $('dawn').classList.remove('on'); $('clear').classList.remove('on');
      const cutW = Math.round(250 * Math.min(9, Math.max(3.28, $('gl').clientWidth / (stage.clientHeight * 0.21) * 1.06))), faceId = wearId() + cutW;
      if (faceFor !== faceId) { try { $('cutin').firstElementChild.style.backgroundImage = 'url(' + G().faceShot(cutW, 250).toDataURL('image/jpeg', 0.85) + ')'; $('clMe').style.backgroundImage = 'url(' + G().faceShot(120, 120, 17).toDataURL('image/jpeg', 0.85) + ')'; faceFor = faceId; } catch (e) { } }   /* 服を変えた時だけ撮り直す */
      G().start(lastTower); window.SND && window.SND.unlock(); window.SND && window.SND.music('play'); SND('start');
      try { window.ghTrack && window.ghTrack('game_start'); } catch (e) { }
    },
    night(i, n, first) {
      const rush = n.key === 'rush', ura = G().S.course === 'ura', bn = n.boss ? window.BOSSES[n.boss].name : '';
      $('nightNo').textContent = rush ? '眠らない塔　' + (i + 1) + '階' : (ura ? '裏　' : '') + (n.last ? '' : '第' + (i + 1) + '夜　') + n.name;
      $('sleepGoal').textContent = rush ? bn : '目標の睡眠　' + n.sleep;
      $('trip').innerHTML = rush ? window.TOWER.map((t, k) => '<i class="' + (k < i ? 'done' : k === i ? 'now' : '') + '"></i>').join('') : trip(i).map(d => '<i class="' + (d.i < i ? 'done' : d.i === i ? 'now' : d.boss ? 'boss' : '') + '"></i>').join('');
      $('banNo').textContent = rush ? '眠らない塔' : (ura ? '裏の' : '') + (n.last ? '8つの夜のあと' : '第' + (i + 1) + '夜'); $('banName').textContent = rush ? (i + 1) + '階' : n.name; $('banGoal').innerHTML = rush ? '<b>' + esc(bn) + '</b>' : '目標の睡眠<b>' + esc(n.sleep) + '</b>';
      const b = $('banner'); b.classList.remove('on'); b.classList.toggle('late', !first); void b.offsetWidth; b.classList.add('on'); window.UI.banEnd = performance.now() + (first ? 2150 : 3500);   // 2夜目からは「夜明け」の後に出す
      $('dawn').classList.remove('on'); $('clear').classList.remove('on');
      if (!first) SND('night');
    },
    dawn(i, bonus) {
      $('dawn').classList.add('on');
      const e = $('clear'), t = trip(i), n = t.length, at = k => 'calc(28px + (100% - 56px) * ' + (n > 1 ? k / (n - 1) : 0) + ')', a = t.findIndex(d => d.i === i), C = G().nightCfg, s0 = C(i).sleep, s1 = C(i + 1).sleep;
      $('clNo').textContent = (G().S.course === 'ura' ? '裏　' : '') + '第' + (i + 1) + '夜'; $('clPt').textContent = '+' + bonus.toLocaleString();
      $('clDots').innerHTML = t.map((d, k) => '<i class="' + (d.boss ? 'boss ' : '') + (k <= a ? 'done' : k === a + 1 ? 'next' : '') + '" style="left:' + at(k) + '"></i>').join('');
      $('clA').textContent = s0; $('clB').textContent = s1; const same = s0 === s1; $('clA').style.display = $('clSleep').querySelector('svg').style.display = same ? 'none' : '';
      const me = $('clMe');
      e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
      // 主人公の顔が、次の夜へとびうつる
      const o = { duration: 620, delay: 1350, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'both' }, l = $('clLine').firstElementChild, w = k => (n > 1 ? k / (n - 1) * 100 : 0) + '%';
      me.getAnimations().forEach(x => x.cancel()); l.getAnimations().forEach(x => x.cancel());
      me.animate([{ left: at(a) }, { left: at(a + 1) }], o); me.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-26px) scale(1.12)', offset: 0.45 }, { transform: 'translateY(0) scale(1.1,.86)', offset: 0.9 }, { transform: 'none' }], o); l.animate([{ width: w(a) }, { width: w(a + 1) }], o);
      clearTimeout(clT); clT = setTimeout(() => { if (e.classList.contains('on') && G().S.dawn > 0) SND('boyon'); }, 1900);
    },
    pop(p, text, kind, sub) { const [x, y] = G().project(p); UI.popAt(x, y, text, kind, sub); },
    popAt(x, y, text, kind, sub) {
      const d = document.createElement('div'); d.className = 'pop ' + (kind || '');
      d.innerHTML = (sub ? '<small>' + esc(sub) + '</small>' : '') + esc(text);
      $('hud').appendChild(d);
      const half = Math.max(52, d.offsetWidth / 2 + 8);   // 文の長さに合わせて、画面のはしで切れないようにする
      d.style.left = Math.max(half, Math.min(stage.clientWidth - half, x)) + 'px'; let top = Math.max(110, y);
      if (kind !== 'micro') for (const q of [...$('hud').querySelectorAll('.pop')]) { if (q === d || !q._t || Math.abs(q._x - x) > 150 || Math.abs(q._y - top) > 52) continue; if (performance.now() - q._t > 220) q.remove(); else top = q._y + 50; }   // 続けて出たら、古い方をどける。同時なら下に並べる
      d._t = performance.now(); d._x = x; d._y = top; d.style.top = top + 'px'; setTimeout(() => d.remove(), kind === 'micro' ? 1500 : 760);
    },
    caught(kind, isNew) {
      if (runSeen[kind] && !isNew) return; runSeen[kind] = 1;
      const d = window.ITEMS[kind], n = d.note[Math.floor(Math.random() * d.note.length)];
      $('capImg').src = G().icon(kind); $('capName').textContent = d.name; $('capNote').textContent = isNew ? d.note[0] : n;
      show($('capNew'), isNew); $('caption').classList.add('on'); capT = 3.2;
    },
    // エンディング（n = 1 最後のボスをたおした、2 裏ボスもたおした）
    ending(n) {
      show($('hud'), false); show($('pad'), false); show($('bPause'), false); $('caption').classList.remove('on'); $('guide').classList.remove('on'); guideShown = '';
      $('enNo').textContent = n >= 2 ? '昔の自分も、ねむった' : '8つの夜をこえて、朝'; show($('ending'), true);
      const pt = Math.round(G().S.score / 10) * 10, el = $('enPt').firstElementChild, t0 = performance.now(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
      $('ending').className = ''; $('bEnd').textContent = '結果を見る'; show($('enPt').lastElementChild, pt > G().save.best);
      const up = () => { const k = calm ? 1 : Math.min(1, Math.max(0, (performance.now() - t0 - 1200) / 1000)); el.textContent = (Math.round(pt * (1 - (1 - k) ** 3) / 10) * 10).toLocaleString(); if (k < 1 && G().S.mode === 'ending') requestAnimationFrame(up); };
      up(); window.SND && window.SND.scene && window.SND.scene('end');
    },
    // 画面の乱れ（k = 強さ。0 で元どおり）。文字もずれて、点の数字がでたらめになる
    jiri(k) {
      const e = $('ending'), p = $('enPt').firstElementChild; if (e.classList.contains('hide')) k = 0; e.style.transform = k > 0 ? 'translateX(' + ((Math.random() - 0.5) * k * 60).toFixed(1) + 'px) skewX(' + ((Math.random() - 0.5) * k * 26).toFixed(1) + 'deg)' : '';
      if (k > 0.25) { if (!this.jt) this.jt = p.textContent; p.textContent = this.jt.replace(/\d/g, () => Math.floor(Math.random() * 10)); } else if (this.jt) { p.textContent = this.jt; this.jt = ''; }
    },
    // エンディングから、もういちど走る画面へ（裏ボスが割りこむ）
    back() { show($('ending'), false); show($('hud'), true); show($('bPause'), true); padShow(); stage.classList.remove('shut', 'slowshut'); },
    // 裏ボスの気配（q = 0 はじまり、1 暗くなる、2 条件の文）
    omen(q, o) {
      const e = $('ending'), b = $('bEnd'); if (q === 0) { e.className = 'om' + (o.skip ? ' sk' : ''); b.textContent = ghLang.id === 'ja' ? 'とばす' : '見せ場をとばす'; $('omMax').textContent = o.max; $('omNow').textContent = '今回は ' + o.hits + '回'; }
      if (q >= 1) e.classList.add('dk'); if (q === 2) { e.classList.add('tx'); b.textContent = '結果を見る'; }
    },
    // ボスの名前と体力（b = null で消す）
    boss(b, isNew) {
      const e = $('boss'); if (!b) { e.classList.remove('on', 'in'); return; }
      $('bossName').textContent = b.d.name; let h = ''; for (let i = 0; i < b.max; i++) { const ic = b.icons && b.icons[b.max - 1 - i]; h += '<i class="' + (i < b.hp ? 'on' : '') + (ic ? ' ic' : '') + '">' + (ic ? '<img src="' + G().icon(ic) + '" alt="">' : '') + '</i>'; } $('bossHp').innerHTML = h;
      e.classList.toggle('many', b.max > 7); e.classList.add('on'); if (isNew) { e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); } else { e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); }
    },
    // 裏ボスの登場の名前
    foe(on) { const e = $('foe'); e.classList.remove('on'); if (on) { void e.offsetWidth; e.classList.add('on'); } },
    // ボスが出た時・無敵になった時に、主人公の目もとが横から入ってくる
    cutin() { const e = $('cutin'); if (!e.firstElementChild.style.backgroundImage) return; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); },
    warn(lane) { const e = $('warn').children[lane]; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); },
    flash(kind) { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = kind; },
    lines() { const f = $('lines'); f.className = ''; void f.offsetWidth; f.className = 'on'; },   // すれすれでよけた時の、集中線
    eyes(on, slow) { stage.classList.toggle('slowshut', !!slow); stage.classList.toggle('shut', on); if (on && slow && window.SND && window.SND.stop) window.SND.stop(); },
    pause(v) {
      if (v) $('mission').innerHTML = misHtml(G().misNow());
      const S = G().S; if (v && S.mode !== 'play') return;
      G().setPaused(v); show($('sPause'), v); window.SND && window.SND.duck(v);
    },
    refresh() { drawPlain(); if (!$('sDress').classList.contains('hide')) drawDress(); },

    // 眠らない塔: 力を3つから1つ選ぶ（floor = つぎの階）
    pick(ids, floor) {
      $('pickTitle').textContent = floor + '階へ'; show($('pad'), false); show($('bPause'), false); $('caption').classList.remove('on'); pickAt = performance.now();
      $('pickList').innerHTML = ids.map((id, i) => { const p = window.POWERS.find(x => x.id === id); return '<button class="pw" data-i="' + i + '"><img src="' + G().icon(p.icon) + '" alt=""><span><b>' + esc(p.name) + '</b><span>' + esc(p.text) + '</span></span></button>'; }).join(''); show($('sPick'), true);
    },

    // 1コマごと（遊んでいる時の表示）
    tick(S, dt) {
      // 連打・空を飛ぶ間のボタンと、ためる棒、まぶた。変わった時だけ書く
      { const v = S.mode === 'play' && S.play && S.playT ? Math.ceil(S.playT) : 0; if (v !== lastPT) { lastPT = v; const e = $('playT'); e.classList.toggle('on', v > 0); e.classList.toggle('hot', v > 0 && v <= 5); if (v > 0) e.lastElementChild.textContent = v; } }   // 大王の遊びの、残り時間
      { const du = S.mode === 'play' ? S.duel || '' : '', mash = du === 'mash' || du === 'lids', k = du + (mash ? S.mashNext : ''); if (k !== lastDu) { if (!k !== !lastDu) { lastDu = k; padShow(); } lastDu = k; const p = $('pad'); p.classList.toggle('mash', mash); p.classList.toggle('fly', du === 'fly'); p.classList.toggle('glide', du === 'glide'); for (const q of ['step', 'touch', 'slide']) p.classList.toggle(q, du === q); stage.classList.toggle('kplay', !!S.play); stage.classList.toggle('gliding', du === 'glide'); stage.classList.toggle('flying', du === 'fly'); stage.classList.toggle('skyboss', du === 'fly' && !!S.boss); stage.classList.toggle('mashing', mash); for (const b of p.querySelectorAll('[data-d]')) b.classList.toggle('go', mash && +b.dataset.d === S.mashNext); }
        const ga = S.mode === 'play' && S.gauge !== null && S.gauge !== undefined ? Math.round(Math.min(1, S.gauge) * 100) : -1; if (ga !== lastGa) { lastGa = ga; $('gauge').classList.toggle('on', ga >= 0); if (ga >= 0) $('gauge').firstElementChild.style.transform = 'scaleX(' + ga / 100 + ')'; }
        const li = Math.round((S.lidK || 0) * 200) / 2; if (li !== lastLi) { lastLi = li; for (const [id, s] of [['duT', -1], ['duB', 1]]) { const e = $(id); e.style.visibility = li > 0 ? 'visible' : 'hidden'; e.style.transform = 'translateY(' + s * (100 - li) + '%)'; } } }
      { const c = S.mode === 'play' && S.dawn > 0; if (c !== lastClear) { lastClear = c; stage.classList.toggle('clearing', c); if (c) $('caption').classList.remove('on'); } }   /* 夜をクリアした場面では、遊ぶための表示をしまう */
      if (winHud !== (S.cine === 'win')) { winHud = S.cine === 'win'; $('hud').classList.toggle('win', winHud); }   /* 見せ場の間は、点数などを隠す */
      // 助かる回数: 目が全部とじると、おしまい
      { const n = Math.max(0, S.lives) + (S.mode === 'fall' ? 0 : 1), max = Math.max(2, n), k = n + '/' + max; if (k !== lastEye) { const was = parseInt(lastEye) || 0, e = $('eyes2'); lastEye = k; e.classList.toggle('last', n === 1); e.setAttribute('aria-label', '目を覚ましていられる回数 のこり' + n);
        e.innerHTML = Array.from({ length: max }, (_, i) => i < n ? '<svg viewBox="0 0 28 22" class="o' + (was && i >= was ? ' ep' : '') + '"><path d="M2 11C8 3 20 3 26 11C20 19 8 19 2 11Z"/><circle cx="14" cy="11" r="5"/><circle cx="14" cy="11" r="2.4"/></svg>' : '<svg viewBox="0 0 28 22" class="c' + (was && i < was ? ' ep' : '') + '"><path d="M2 9C8 16 20 16 26 9M8 14l-2 4M14 15v4M20 14l2 4"/></svg>').join(''); } }
      // 今きいている効き目（下に小さな札。残りの長さを線で見せる）。変わった時だけ書く
      { const C = window.CFG, list = [['ride', S.ride, C.rideTime, 'ride'], ['power', S.power, C.powerTime, 'power'], ['shield', S.shield, 1, 'shield'], ['dbl', S.dbl, C.doubleTime, 'double'], ['magnet', S.magnet, C.magnetTime, 'magnet'], ['calm', S.calm, C.calmTime, 'calm'], ['drowsy', S.drowsy, C.drowsyTime, 'drowsy'], ['heavy', S.heavy, C.heavyTime, 'heavy']];
        let key = '', h = ''; if (S.mode === 'play') for (const [id, v, max, nm] of list) if (v > 0) { const w = Math.ceil(Math.min(1, v / max) * 10) * 10; key += id + w; h += '<span class="bf' + (id === 'drowsy' || id === 'heavy' ? ' bad' : '') + '"><b>' + window.FXNAME[nm] + '</b><i style="width:' + w + '%"></i></span>'; }
        if (key !== lastBf) { lastBf = key; $('buffs').innerHTML = h; }
        const dz = S.mode === 'play' && S.drowsy > 0; if (dz !== lastDz) { lastDz = dz; stage.classList.toggle('drowsy', dz); } }
      if (S.mode !== 'play' && S.mode !== 'micro' && S.mode !== 'fall' && S.mode !== 'intro') return;
      const sc = Math.floor(S.score / 10) * 10;
      if (sc !== lastScore) { const e = $('score'); e.textContent = sc.toLocaleString(); e.classList.toggle('long', sc >= 1000000); lastScore = sc; }
      // 倍率（布団が近いほど上がる × 続けて取った数）
      const mul = (G().pullMul() * (1 + Math.max(0, S.combo - 1) * window.CFG.comboStep)).toFixed(1), mk = mul + '/' + S.combo;
      if (mk !== lastMul) { lastMul = mk; const c = $('combo'); c.classList.add('on'); if (S.combo > lastCombo) { c.classList.remove('up'); void c.offsetWidth; c.classList.add('up'); } lastCombo = S.combo; c.classList.toggle('hot', +mul >= 4); c.textContent = '×' + mul + (S.combo >= 2 ? '　' + S.combo + 'れんぞく' : ''); }
      { const f = S.flip ? 'なだれ' : '布団まで'; if (f !== lastFlip) { lastFlip = f; $('gapLab').textContent = f; } }   // 最後のボスの間、布団は前にいる
      const gp = Math.max(0, Math.ceil(S.gap));
      if (gp !== lastGap) { lastGap = gp; $('gapNum').textContent = gp; $('gapBox').classList.toggle('hot', S.gap < 5); }
      const gw = (Math.max(0, Math.min(1, S.gap / window.CFG.gapMax)) * 100).toFixed(0) + '%'; if (gw !== lastGw) { lastGw = gw; $('gapFill').style.width = gw; }   // 変わった時だけ書く（毎コマ書くと、画面の作り直しが起きて重い）
      const dg = G().danger(), vo = S.mode === 'fall' ? '1' : Math.max(0, (dg - 0.45) / 0.55).toFixed(1) + (S.mode === 'play' && dg > 0.6 ? 'b' : ''); if (vo !== lastVo) { lastVo = vo; $('vig').style.opacity = parseFloat(vo); $('vig').classList.toggle('beat', vo.endsWith('b')); }
      const p = Math.min(1, S.nightT / (S.nl || window.CFG.nightLen)), h = 22 + p * 8, hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 6) * 10;
      const ct = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
      const cl = S.dawn > 0 ? '夜明け' : S.boss ? 'ボス' : hh >= 22 || hh < 4 ? '夜ふけ' : 'もうすぐ朝';
      if (ct + cl !== lastClock) { lastClock = ct + cl; $('clock').innerHTML = ct + '<small>' + cl + '</small>'; }
      const nw = (p * 100).toFixed(0) + '%'; if (nw !== lastNw) { lastNw = nw; $('nightBar').style.width = nw; }
      // 遊び方（最初の1回だけ、1行ずつ）
      const g = S.mode !== 'play' || S.dawn > 0 ? '' : S.guide < window.GUIDE.length ? window.GUIDE[S.guide][COARSE ? 1 : 2] : S.hintT > 0 ? S.hintText : '';
      if (g !== guideShown) { guideShown = g; const e = $('guide'); if (g) e.textContent = g; e.classList.toggle('on', !!g); }
      if (capT > 0) { capT -= dt; if (capT <= 0) $('caption').classList.remove('on'); }
      if (window.SND && window.SND.scene && (S.mode === 'play' || S.mode === 'intro')) { const q = G().music(); window.SND.scene(q[0], q[1]); }
      window.SND && window.SND.run && window.SND.run(S.mode === 'play' && !S.air, dg);
      window.SND && window.SND.tension && window.SND.tension(S.mode === 'play' && S.dawn <= 0 ? dg : 0);
    },

    // ---- 結果 ----
    result(r) {
      res = r; resultAt = performance.now();
      show($('bPause'), false); show($('pad'), false); $('caption').classList.remove('on'); $('guide').classList.remove('on'); guideShown = '';
      window.SND && window.SND.music('result'); SND(r.newBest ? 'best' : 'result');
      if (r.clear) r.rank = { ...r.rank, name: '眠らない塔の主', line: '登りきった。今日は、ゆっくり寝よう。' };
      drawCard(r);
      $('msg').textContent = ''; $('rankBox').textContent = ''; if (G().S.ranked && window.GHRank) window.GHRank.finish(r.score, $('rankBox'), r.log); else if (UI.rankOpen === true && G().S.lv >= 1) $('rankBox').innerHTML = '<p class="no">' + (r.course === 'omote' ? 'おまけありの回なので、順位には入りません' : 'この遊び方は、順位には入りません') + '</p>';   // イベントの順位
      // 次の称号まで、あといくつか（目標を目の前に置く）
      const nx = window.RANKS.filter(k => !k.hide && /^nights>=\d+$/.test(k.if)).map(k => +k.if.slice(8)).filter(n => n > r.nights).sort((a, b) => a - b)[0];
      $('next').innerHTML = r.end >= 2 ? '裏ボスもたおした' : r.end ? (r.hitsAt <= window.CFG.kageHits ? '裏ボスを、あと少しでたおせた' : 'ぶつかった数 <b>' + r.hitsAt + '</b>回。<b>' + window.CFG.kageHits + '</b>回までなら、裏ボスが出る') : r.course !== 'omote' ? '' : nx ? '次の称号まで、あと<b>' + (nx - r.nights) + '</b>' + (ghLang.id === 'ja' ? '夜' : '') : '';
      $('misRes').innerHTML = (r.misDone ? '<span class="lv">お題クリア ' + r.misDone + '</span><span class="tx">つぎは、' + esc(r.mis.text) + '</span>' : misHtml(r.mis)); $('misRes').classList.toggle('done', !!r.misDone);
      setTimeout(() => { stage.classList.remove('shut', 'slowshut'); show($('hud'), false); show($('ending'), false); show($('sResult'), true); window.ghTrack && window.ghTrack('result_view'); $('sResult').querySelector('.scroll').scrollTop = 0; const sr = $('sResult'); sr.classList.remove('in'); void sr.offsetWidth; sr.classList.add('in'); }, 260);
      try { window.ghTrack && window.ghTrack('result_view', { score: r.score, nights: r.nights }); } catch (e) { }
    },
  };

  // ---- 結果の画像（3:4。Xに貼られる1枚）----
  function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fitText(g, text, x, y, max, size, font, weight) {
    let s = size; do { g.font = (weight || 400) + ' ' + s + 'px ' + font; s -= 2; } while (g.measureText(text).width > max && s > 14);
    g.fillText(text, x, y);
  }
  const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  async function drawCard(r) {
    await fontsReady;
    const W = 1052, H = 1402, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const DELA = '"FiDela","FiMaru",sans-serif', MARU = '"FiMaru",sans-serif', MIN = '"FiMin",serif';
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#141b33'); bg.addColorStop(0.55, '#0d1226'); bg.addColorStop(1, '#1b1420');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // 星のような、こまかい粒
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,240,210,' + (0.04 + Math.random() * 0.1) + ')'; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    // 写真（布団に吸われた、その瞬間の部屋）
    const px = 46, py = 46, pw = W - 92, ph = 660;
    g.save(); round(g, px, py, pw, ph, 30); g.clip();
    try {
      g.drawImage(r.end ? G().shot(pw, ph, { pos: [0.15, 1.7, 6.6], look: [0.15, 1.62, 0], fov: 33 }) : r.clear ? G().shot(pw, ph, { pos: [G().S.x + 0.5, 1.0, 3.1], look: [G().S.x, 1.35, 0], fov: 44 }) : G().shot(pw, ph), px, py, pw, ph);
    } catch (e) { g.fillStyle = '#1d2540'; g.fillRect(px, py, pw, ph); }
    const sh2 = g.createLinearGradient(0, py + ph - 240, 0, py + ph); sh2.addColorStop(0, 'rgba(8,10,22,0)'); sh2.addColorStop(1, 'rgba(8,10,22,0.85)');
    g.fillStyle = sh2; g.fillRect(px, py + ph - 240, pw, 240);
    g.restore();
    g.strokeStyle = 'rgba(255,220,150,0.55)'; g.lineWidth = 3; round(g, px, py, pw, ph, 30); g.stroke();
    if (G().memberLv() >= 1) { const gf = g.createLinearGradient(0, 0, W, 1400); gf.addColorStop(0, '#fff0b0'); gf.addColorStop(0.5, '#d9a531'); gf.addColorStop(1, '#fff0b0'); g.strokeStyle = gf; g.lineWidth = 10; round(g, 14, 14, W - 28, g.canvas.height - 28, 40); g.stroke(); }   // 月額メンバー: 金のふち
    // ひと言（写真の下のはし）
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff7e6';
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 12;
    if (r.end) fitText(g, r.end >= 2 ? '昔の自分も、ねむった。' : '8つの夜をこえて、朝。', px + 34, py + ph - 62, pw - 68, 44, MIN, 600); else if (r.clear) fitText(g, '眠気の大王を、たおした。', px + 34, py + ph - 62, pw - 68, 44, MIN, 600); else fitText(g, '「' + r.line.t + '」', px + 34, py + ph - 62, pw - 68, 44, MIN, 600);
    g.fillStyle = 'rgba(255,247,230,0.78)'; fitText(g, r.end ? '朝の屋上' : r.clear ? '眠らない塔のてっぺん' : '— ' + r.line.src, px + 38, py + ph - 26, pw - 76, 22, MARU, 700);   // 本人の言葉は、出どころを添える
    g.shadowBlur = 0;
    // 称号
    g.textAlign = 'center';
    g.fillStyle = '#bcd0ff'; fitText(g, r.end ? (r.end >= 2 ? '裏ボスまで、全部たおしました' : '追ってきた' + ((window.ROOMS.find(x => x.id === r.room) || {}).name || '布団').replace(/（.*/, '').replace('いつもの', '') + 'を、押し入れにしまいました') : r.clear ? '眠らない塔を、登りきりました' : (r.course === 'rush' ? '眠らない塔の' + (r.nights + 1) + '階' : (r.course === 'ura' ? '裏の夜・' : '') + r.place) + 'で、' + (((window.ROOMS.find(x => x.id === r.room && x.id !== 'washitsu') || {}).name || '布団').replace(/（.*/, '')) + 'につかまりました', W / 2, 772, r.newBest ? 500 : W - 120, 30, MARU, 700);
    g.fillStyle = '#ffc94a'; fitText(g, r.rank.name, W / 2, 880, W - 120, 104, MIN, 600);
    g.fillStyle = '#fff7e6'; fitText(g, r.rank.line, W / 2, 938, W - 140, 34, MARU, 700);
    // 数字（起きていた時間・点・こえた夜）
    const boxY = 980, boxH = 176;
    g.fillStyle = 'rgba(255,255,255,0.07)'; round(g, 46, boxY, W - 92, boxH, 24); g.fill();
    const cols = [r.course === 'rush' ? ['かかった時間', clockText(r.towerT), 0.27] : ['起きていた時間', timeText(r.awake), 0.27], [ghLang.id === 'ja' ? '点' : 'スコア', r.score.toLocaleString(), 0.64], [r.course === 'rush' ? 'たおしたボス' : 'こえた夜', r.course === 'rush' ? r.boss + '体' : r.nights + 'つ', 0.88]];
    for (const [label, val, x] of cols) {
      g.fillStyle = '#bcd0ff'; g.font = '700 26px ' + MARU; g.fillText(label, W * x, boxY + 50);
      g.fillStyle = '#fff7e6'; fitText(g, val, W * x, boxY + 132, x < 0.3 ? 400 : x < 0.7 ? 300 : 180, 74, DELA, 400);
    }
    if (r.newBest) { g.save(); g.translate(W - 150, 760); g.rotate(-0.12); g.fillStyle = '#ff6a55'; round(g, -112, -34, 224, 62, 14); g.fill(); g.fillStyle = '#fff'; g.font = '400 34px ' + DELA; g.fillText('自己ベスト', 0, 10); g.restore(); }
    // 拾った物
    const kinds = Object.keys(r.found).sort((a, b) => r.found[b] - r.found[a]).slice(0, 8);
    if (kinds.length) {
      const iw = 96, gap = (W - 92 - kinds.length * iw) / (kinds.length + 1);
      const imgs = await Promise.all(kinds.map(k => loadImg(G().icon(k))));
      kinds.forEach((k, i) => {
        const x = 46 + gap + i * (iw + gap);
        if (imgs[i]) g.drawImage(imgs[i], x, 1176, iw, iw);
        g.fillStyle = '#fff7e6'; g.font = '400 30px ' + DELA; g.fillText('×' + r.found[k], x + iw / 2, 1304);
      });
    } else { g.fillStyle = '#bcd0ff'; g.font = '700 30px ' + MARU; g.fillText('何も拾わずに、ぐっすり。', W / 2, 1250); }
    // いちばん下：ゲーム名とURL
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(46, 1326, W - 92, 2);
    g.textAlign = 'left'; g.fillStyle = '#fff7e6'; g.font = '400 34px ' + DELA; g.fillText(window.GAME_NAME, 50, 1376);
    g.textAlign = 'right'; g.fillStyle = '#bcd0ff'; g.font = '700 26px ' + MARU; g.fillText('gunhana.com/hori-dash/', W - 50, 1374);
    if (G().memberLv() >= 1) { g.textAlign = 'center'; g.fillStyle = '#ffc94a'; g.font = '700 26px ' + MARU; g.fillText('★ サポーター', W / 2 - 40, 1374); }
    try {
      $('card').src = c.toDataURL('image/jpeg', 0.9);
      c.toBlob(b => { cardBlob = b; }, 'image/jpeg', 0.9);
    } catch (e) { }
  }
  const shareText = () => res && res.end ? (res.end >= 2 ? '裏ボスまでたおした' : '8つの夜を全部こえた') + '｜ぶつかった数 ' + res.hitsAt + '回｜' + window.GAME_NAME + ' #' + window.GAME_NAME + ' ' + window.SITE_URL : res && res.clear ? '眠らない塔を登りきった｜' + clockText(res.towerT) + '｜' + window.GAME_NAME + ' #' + window.GAME_NAME + ' ' + window.SITE_URL : res ? res.rank.name + '｜起きていた時間 ' + timeText(res.awake) + '｜' + window.GAME_NAME + ' #' + window.GAME_NAME + ' ' + window.SITE_URL : '';
  async function shareFile(text) {
    if (!cardBlob || !navigator.canShare) return false;
    const file = new File([cardBlob], 'hori-dash.jpg', { type: 'image/jpeg' });
    if (!navigator.canShare({ files: [file] })) return false;
    try { await navigator.share(text ? { files: [file], text } : { files: [file] }); return true; } catch (e) { return e && e.name === 'AbortError'; }
  }

  // ---- 図鑑 ----
  let tab = 'items';
  function drawBook() {
    const s = G().save, lv = G().memberLv(), b = $('bookBody'); let h = '';
    for (const t of $('bookTabs').children) t.classList.toggle('on', t.dataset.tab === tab);
    if (tab === 'items') {
      const keys = Object.keys(window.ITEMS).filter(k => !(window.ITEMS[k].m > lv)), got = keys.filter(k => s.items[k]).length;
      h += '<div class="count">' + got + ' / ' + keys.length + '</div>';
      for (const k of keys) {
        const d = window.ITEMS[k], n = s.items[k] || 0;
        h += '<div class="card' + (n ? '' : ' lock') + '"><img src="' + G().icon(k) + '" alt=""><div><h3>' + (n ? esc(d.name) + '<span class="n">×' + n + '</span>' : '？？？') + (d.m ? '<span class="n">★</span>' : '') + '</h3>'
          + (n ? d.note.map(x => '<p>' + esc(x) + '</p>').join('') : '<p>まだ拾っていません。</p>') + '</div></div>';
      }
    } else if (tab === 'story') {
      h += '<div class="count">夜をこえるたびに、1つ開きます。　' + s.story + ' / ' + window.STORY.length + '</div>';
      window.STORY.forEach((st, i) => { const open = i < s.story; h += '<div class="story' + (open ? '' : ' lock') + '"><h3>第' + (i + 1) + '夜　' + (open ? esc(st[0]) : '？？？') + '</h3>' + (open ? st.slice(1).map(x => '<p>' + esc(x) + '</p>').join('') : '<p>まだ、この夜をこえていません。</p>') + '</div>'; });
      h += '<div class="src">ここのはなしは、ニュース記事や出版社の紹介に書かれていることをもとにしています。<br>実在の人物・団体の公式のゲームではありません。</div>';
    } else if (tab === 'ranks') {
      const got = window.RANKS.filter(r => s.ranks[r.id]).length;
      h += '<div class="count">' + got + ' / ' + window.RANKS.length + '</div>';
      for (const r of window.RANKS.slice().reverse()) { const open = s.ranks[r.id]; h += '<div class="card' + (open ? '' : ' lock') + '"><div><h3>' + (open ? esc(r.name) : r.hide ? '？？？（かくれた称号）' : '？？？') + '</h3><p>' + (open ? esc(r.line) : 'まだ取っていません。') + '</p></div></div>'; }
    } else {
      const L = window.LINES.fall, said = s.said || {}, got = L.filter((x, i) => said[i]).length;
      h += '<div class="count">布団に吸われた時のひと言　' + got + ' / ' + L.length + '</div>';
      L.forEach((x, i) => { h += '<div class="card' + (said[i] ? '' : ' lock') + '"><div><p>' + (said[i] ? '「' + esc(x.t) + '」<small class="src">' + esc(x.src) + '</small>' : '「……」') + '</p></div></div>'; });
      h += '<div class="src">ひと言は、本人の取材や著書での言葉です。出どころは、それぞれの下に書いています。</div>';
    }
    b.innerHTML = h; b.scrollTop = 0;
  }

  // ---- 着せかえ・部屋 ----
  const PLAN = ['', 'おやつプラン', 'ごはんプラン', 'ごちそうプラン'];
  const COURSES = [
    { id: 'omote', name: 'いつもの夜', line: '8つの夜をこえて、最後のボスへ', chips: ['場所8つ', 'ボスは毎回入れかわる'] },
    ...(window.CFG.endless ? [{ id: 'endless', name: 'エンドレス', line: 'つかまるまで、どこまでも', chips: window.CFG.endless < 2 ? ['応援が25%に届くと、みんなに開く'] : ['どんどん速くなる'], shut: window.CFG.endless < 2 }] : []),
    { id: 'ura', name: '裏の夜', line: 'ここだけの場所を走る、もう1つの夜', chips: ['新しい場所2つ', '新しいボス2体'], m: 2 },
  ];
  const curCourse = () => { const s = G().save; return G().memberLv() >= 2 && s.course === 'ura' ? 'ura' : s.course === 'endless' && window.CFG.endless === 2 ? 'endless' : 'omote'; };
  // 最初の画面の「遊び方」と、その遊び方の自己ベスト
  // お題（1度に1つだけ見せる）
  function misHtml(q) { return '<span class="lv">お題 ' + (q.lv + 1) + '</span><span class="tx">' + esc(q.text) + '</span><span class="pg">' + q.p + '/' + q.n + '</span>'; }
  function drawCourses() {
    const s = G().save, cur = curCourse(), c = COURSES.find(x => x.id === cur);
    // 今えらんでいる夜を、1行で
    $('nowLine').style.display = cur === 'omote' ? 'none' : '';   // いつもの始め方の時は、何も書かない
    $('nowLine').textContent = c.name;
    const b = cur === 'ura' ? s.bestUra : s.best;
    $('best').innerHTML = b ? '自己ベスト<b>' + b.toLocaleString() + '</b>点' + (cur === 'omote' ? '（' + (s.kage ? '裏ボスもたおした' : s.clear ? '全部の夜をこえた' : s.bestNight + 'つの夜をこえた') + '）' : '') : '';
    drawPlain(); const rm = s.room || 'washitsu'; if ($('sDress').classList.contains('hide') && G().room !== rm) G().setRoom(rm);
  }
  let faceFor = '', winHud = false;
  const wearId = () => G().save.wear || 'kuro';
  const foeLock = o => (o.m || 0) > G().memberLv();
  function tryStart() {
    UI.startGame();
  }
  // ---- 眠らない塔の入口: 上の階から順に、待っているボスの絵を並べる ----
  function openTower() {
    const s = G().save, lock = G().memberLv() < 2, top = s.rushTop || 0, T = window.TOWER; let h = '<div class="tw">';
    for (let i = T.length - 1; i >= 0; i--) { const id = T[i].boss, un = i === T.length - 1 && top < i && !s.towerN || id === 'kage' && !s.kage && top <= i; h += '<div class="fl' + (un ? ' un' : '') + '"><span class="win"><img data-b="' + id + (un ? '|1' : '') + '" alt=""></span><span><span class="no">' + (i + 1) + '階</span><b>' + (un ? '？？？' : esc(window.BOSSES[id].name)) + '</b>' + (i < top ? '<span class="ok">たおした</span>' : '') + '</span></div>'; }
    $('towerBody').innerHTML = h + '</div>';
    $('towerRec').innerHTML = s.towerTime ? '登りきった回数<b>' + s.towerN + '</b>　いちばん速い記録<b>' + clockText(s.towerTime) + '</b>' : top ? 'いちばん上まで登れた階<b>' + top + '</b>' : '';
    $('bTowerGo').textContent = lock ? '★ ごはんプランのおまけ' : '登る'; $('towerMsg').textContent = '';
    show($('sTower'), true); const b = $('towerBody'); b.scrollTop = b.scrollHeight;
    const L = [...b.querySelectorAll('img')].reverse(); (function one() { const e = L.shift(); if (!e || $('sTower').classList.contains('hide')) return; const k = e.dataset.b; try { if (!bossPic[k]) bossPic[k] = G().bossShot(k.split('|')[0], 200, 176, k.endsWith('|1')).toDataURL('image/jpeg', 0.85); e.src = bossPic[k]; } catch (x) { } setTimeout(one, 20); })();
  }
  const bossPic = {};
  // ---- 主人公（服）・相手（相手の種類と、布団の色・目）・夜（モードと、始める夜）。1つの画面に、1つのことだけ ----
  const IC = { lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none"/></svg>', ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none"/></svg>' };
  const VIEWS = { hero: '主人公', foe: '相手', night: '夜' };
  let dview = 'hero', msgT = 0, tryRoom = '';
  const thumbs = {};
  const say = t => { const e = $('dressMsg'); e.textContent = t; e.classList.toggle('on', !!t); clearTimeout(msgT); if (t) msgT = setTimeout(() => e.classList.remove('on'), 2600); };
  const split = o => { const m = /^(.+)（(.+)）$/.exec(o.name); return m ? [m[1], m[2]] : [o.name, o.sub || '']; };
  const lockAttr = (o, lv) => { if (o.gift) return ' data-lock="gift" data-rank=""'; const byRank = o.rank && (o.m || 0) <= lv, rk = o.rank && window.RANKS.find(r => r.id === o.rank); return ' data-lock="' + (byRank ? 'rank' : 'm' + (o.m || 0)) + '" data-rank="' + (rk ? esc(rk.name) : '') + '"'; };
  // 服のカードの絵。まとめて撮ると止まるので、1枚ずつ
  const wearPic = {}; let wearQ = 0;
  function fillWear() { clearTimeout(wearQ); const im = [...document.querySelectorAll('.wv:not([src])')][0]; if (!im || $('sDress').classList.contains('hide')) return; const id = im.dataset.w; if (!wearPic[id]) { try { wearPic[id] = G().wearShot(id, 200, 224).toDataURL('image/jpeg', 0.82); } catch (e) { return; } } im.src = wearPic[id]; wearQ = setTimeout(fillWear, 30); }
  const padShow = () => { const on = !G().save.noPad, S = G().S; show($('pad'), !S.picking && (on || !!S.duel));   /* 連打と空の間は、かくしていても出す */ $('bPad').textContent = on ? '矢印ボタンをかくす' : '矢印ボタンを出す'; };
  const isFuton = id => !(G().MON && G().MON[id]);
  // 相手の絵（その場で撮って、とっておく。布団は、色と目を変えたら撮り直す）
  function thumbOf(id) {
    const s = G().save, k = id + (isFuton(id) ? '|' + s.futon + '|' + s.eye : '');
    if (!thumbs[k]) { try { thumbs[k] = G().roomShot(id, 320, 208).toDataURL('image/jpeg', 0.82); } catch (e) { thumbs[k] = ''; } }
    return thumbs[k];
  }
  function drawDress() {
    const s = G().save, lv = G().memberLv(), sd = $('sDress'); let h = '';
    sd.dataset.view = dview; $('dressTitle').textContent = '設定';
    $('dressTabs').innerHTML = Object.keys(VIEWS).map(k => '<button data-tab="' + k + '" class="' + (k === dview ? 'on' : '') + '">' + VIEWS[k] + '</button>').join('') + '<button data-tab="book">図鑑</button>';
    const hex = n => '#' + ('00000' + n.toString(16)).slice(-6);
    const head = (t, note, gold) => '<div class="gh' + (gold ? ' gold' : '') + '"><b>' + t + '</b>' + (note ? '<span>' + note + '</span>' : '') + '</div>';
    const sw = (key, o) => key === 'wear' ? 'background:linear-gradient(135deg,' + hex(o.shirt) + ' 55%,' + hex(o.pants) + ' 55%)' : key === 'futon' ? 'background:' + hex(o.cover) : 'background:radial-gradient(circle,#fff 12%,' + (o.id === 'daidai' ? '#ff9a2a' : hex(o.color)) + ' 60%,#000 100%)';
    const tiles = (key, part) => {
      const list = window.SKINS[key], cur = s[key] === undefined ? list[0].id : s[key]; let t = '<div class="tiles">';
      for (const o of part) { const lock = !G().skinOpen(o), [name, sub] = split(o); t += '<button class="tile' + (String(cur) === String(o.id) && !lock ? ' on' : '') + (lock ? ' lock' : '') + '" data-key="' + key + '" data-id="' + o.id + '"' + (lock ? lockAttr(o, lv) : '') + '>' + (key === 'wear' ? '<img class="wv" alt="" data-w="' + o.id + '"' + (wearPic[o.id] ? ' src="' + wearPic[o.id] + '"' : '') + '>' : '<span class="sw" style="' + sw(key, o) + '"></span>') + '<span class="nm">' + esc(name) + '</span>' + (sub ? '<span class="sb">' + esc(sub) + '</span>' : '') + '<i class="bd">' + (lock ? IC.lock : IC.ok) + '</i></button>'; }
      return t + '</div>';
    };
    if (dview === 'hero') {
      const list = window.SKINS.wear;
      // すぐ使える → 称号でもらえる → 月額のおまけ、の順に、見出しで分ける
      const parts = [['服', 'すぐ使える', list.filter(o => !o.m && !o.rank && !o.gift)], ['★ 応援のお礼の服', '2月28日までに応援すると、もらえる', list.filter(o => o.gift)], ['称号でもらえる服', lv >= 2 ? 'ごはんプランは、最初から使える' : '図鑑の「称号」を取ると開く', list.filter(o => !o.m && o.rank)], ['★ ' + PLAN[1] + 'の服', '', list.filter(o => o.m === 1)]];
      for (const [t, note, part] of parts) if (part.length) h += head(t, note, t[0] === '★') + tiles('wear', part);
      h += '<div class="src">まだ持っていない物も、押すと上の絵でためせます。</div>';
    } else if (dview === 'foe') {
      const now = tryRoom || s.room || 'washitsu';
      h += head('追ってくる相手', '相手で、気をつける所が変わる') + '<div class="rooms">';
      for (const o of window.ROOMS) { const lock = foeLock(o), [name, sub] = split(o), on = (s.room || 'washitsu') === o.id && !lock, img = thumbOf(o.id);
        h += '<button class="room' + (on ? ' on' : '') + (lock ? ' lock' : '') + (now === o.id ? ' see' : '') + '" data-key="room" data-id="' + o.id + '"' + (lock ? lockAttr(o, lv) : '') + '>' + (img ? '<img src="' + img + '" alt="">' : '<span class="ph"></span>') + '<b>' + esc(name) + '</b><span>' + esc(sub || 'いつもの相手') + '</span>' + (lock ? '<span class="pl">★ ' + PLAN[o.m] + '</span>' : '') + '<i class="bd">' + (lock ? IC.lock : IC.ok) + '</i></button>'; }
      h += '</div>';
      const fut = isFuton(now);
      h += '<div class="' + (fut ? '' : 'dim') + '">';
      for (const [key, t] of [['futon', '布団の色と柄'], ['eye', '布団の目']]) { const list = window.SKINS[key]; h += head(t, fut ? '' : '「いつもの布団」のときだけ変わる') + tiles(key, list.filter(o => !o.m).concat(list.filter(o => o.m))); }
      h += '</div><div class="src">まだ持っていない物も、押すと上の絵でためせます。</div>';
    } else {
      const cur = curCourse();
      h += head('モード', '');
      for (const c of COURSES) {
        const lock = (c.m || 0) > lv || c.shut, best = c.id === 'ura' ? s.bestUra : s.best;
        h += '<button class="mode' + (c.id === cur ? ' on' : '') + (lock ? ' lock' : '') + '" data-key="course" data-id="' + c.id + '"' + (c.shut ? ' data-lock="shut"' : lock ? lockAttr(c, lv) : '') + '><b>' + esc(c.name) + '</b><span class="ds">' + esc(c.line) + '</span><span class="chips">' + c.chips.map(x => '<i>' + x + '</i>').join('') + '</span>'
          + '<span class="rt">' + (c.shut ? IC.lock + 'まだ開いていない' : lock ? IC.lock + '★ ' + PLAN[c.m] : best ? 'ベスト<em>' + best.toLocaleString() + '</em>点' : '') + '</span><i class="bd">' + IC.ok + '</i></button>';
      }
      h += '<div class="src">月額メンバーの合言葉は、最初の画面で入れられます。</div>';
    }
    $('dressBody').innerHTML = h;
  }
  // 上の絵: 主人公の画面は主人公に寄り、相手の画面は相手を見上げる。over を渡すと、まだ持っていない物を、ためした姿になる
  function dressShot(over) {
    if (dview === 'night') return;
    try {
      G().applySkins(over); G().repose();
      const c = $('dressView'), g = c.getContext('2d'), tall = dview === 'foe';
      g.drawImage(G().shot(c.width, c.height, tall ? { pos: [1.5, 2.7, -0.6], look: [0, 1.5, 5.4], fov: 56 } : { pos: [1.0, 1.25, -2.7], look: [0.05, 1.02, 0], fov: 40 }), 0, 0);
      if (over) G().applySkins();
    } catch (e) { }
    $('dressTry').classList.toggle('on', !!over || !!tryRoom);
  }
  function openDress(v) { dview = v; tryRoom = ''; G().setRoom(G().save.room || 'washitsu'); drawDress(); show($('sDress'), true); $('dressBody').scrollTop = 0; say(''); dressShot(); fillWear(); }
  function closeDress() { tryRoom = ''; G().setRoom(G().save.room || 'washitsu'); G().applySkins(); drawCourses(); }

  // ---- ボタン ----
  function wire() {
    // 最初の画面は、どこを押しても始まる（ボタンとリンクは別）
    const startTap = e => { if ($('sTitle').classList.contains('hide') || e.target.closest('.ui')) return; e.preventDefault(); tryStart(); };
    $('sTitle').addEventListener('click', startTap);
    addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'Enter') && !$('sTitle').classList.contains('hide') && !(e.target.closest && e.target.closest('input,button,a')) && $('sBook').classList.contains('hide') && $('sDress').classList.contains('hide') && $('sTower').classList.contains('hide')) tryStart(); else if (e.code === 'Escape') { if (!$('sBook').classList.contains('hide') || !$('sDress').classList.contains('hide')) { const wasDress = !$('sDress').classList.contains('hide'); show($('sBook'), false); show($('sDress'), false); if (wasDress) closeDress(); } else UI.pause($('sPause').classList.contains('hide')); } });
    for (const b of document.querySelectorAll('#pad button')) {   // 押した瞬間に動く（はなすのを待たない）。手すりの間は、押している長さもきく
      const d = +b.dataset.d, v = +b.dataset.v, u = b.dataset.u;
      b.addEventListener('pointerdown', e => { e.preventDefault(); if (u) G().S.duel === 'step' ? G().S.boss && window.DBG.BK.press(0) : G().up(true); else if (v) G().lift(v); else { G().steer(d); G().hold(d, true); } b.classList.add('on'); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { if (u) G().up(false); else if (d) G().hold(d, false); b.classList.remove('on'); }); b.addEventListener('contextmenu', e => e.preventDefault());
    }
    $('bPad').onclick = () => { SND('click'); G().save.noPad = !G().save.noPad; G().keep && G().keep(); padShow(); };
    $('bPause').onclick = () => { SND('click'); UI.pause(true); };
    $('bResume').onclick = () => { SND('click'); UI.pause(false); };
    $('bQuit').onclick = () => { SND('click'); UI.toTitle(); };
    $('bSound').onclick = () => { const on = !(window.SND && window.SND.on); window.SND && window.SND.set(on); $('bSound').classList.toggle('off', !on); SND('click'); };
    $('bAgain').onclick = () => { if (performance.now() - resultAt < 350) return; UI.startGame(lastTower); };
    $('bTower').onclick = () => { SND('click'); openTower(); };
    $('bTowerGo').onclick = () => { if (G().memberLv() < 2) { SND('locked'); $('towerMsg').textContent = 'ごはんプラン（月1,100円）で登れます。'; return; } UI.startGame(true); };
    $('pickList').onclick = e => { const b = e.target.closest('.pw'); if (!b || performance.now() - pickAt < 450) return; SND('rare'); show($('sPick'), false); padShow(); show($('bPause'), true); G().choosePower(+b.dataset.i); };
    $('bEnd').onclick = () => { SND('click'); G().endSkip(); };
    $('bHome').onclick = () => { SND('click'); UI.toTitle(); };
    $('dressTabs').onclick = e => { const t = e.target.closest('button'); if (t) { SND('click'); if (t.dataset.tab === 'book') { tab = 'items'; drawBook(); show($('sBook'), true); return; } openDress(t.dataset.tab); } };
    $('plainSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; SND('click'); G().save.plain = b.dataset.v === '1' ? 1 : 0; G().keep(); drawPlain(); };
    $('nowLine').onclick = () => { SND('click'); openDress('night'); };
    $('bSet').onclick = () => { SND('click'); openDress(dview || 'hero'); };
    $('bookTabs').onclick = e => { const t = e.target.closest('button'); if (t) { SND('click'); tab = t.dataset.tab; drawBook(); } };
    for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { SND('click'); show(b.parentElement, false); if (b.parentElement.id === 'sDress') closeDress(); };
    $('dressBody').onclick = e => {
      const o = e.target.closest('[data-key]'); if (!o) return;
      const key = o.dataset.key, look = key === 'wear' || key === 'futon' || key === 'eye', L = o.dataset.lock;
      if (L) {   // まだ持っていない物は、見本でためしに見られる
        say(L === 'gift' ? 'イベント中に応援してくれた人へのお礼です。' : L === 'shut' ? 'みんなの応援が25%に届くと、開きます。' : L === 'rank' ? '称号「' + o.dataset.rank + '」を取ると、もらえます。' : L === 'm2' ? 'ごはんプラン（月1,100円）のおまけです。' : 'おやつプラン（月550円）のおまけです。');
        if (key === 'room') { tryRoom = o.dataset.id; G().setRoom(tryRoom, true); SND('click'); const top = $('dressBody').scrollTop; drawDress(); $('dressBody').scrollTop = top; dressShot(); return; }   /* 持っていない相手も、上の絵で見られる */
        SND(look ? 'click' : 'locked'); if (look) dressShot({ [key]: o.dataset.id }); return;
      }
      const s = G().save; s[key] = o.dataset.id; G().keep(); SND('click');
      if (key === 'room') { tryRoom = ''; G().setRoom(o.dataset.id); } else if (key === 'course') drawCourses(); else if (look) G().applySkins();
      const top = $('dressBody').scrollTop; drawDress(); $('dressBody').scrollTop = top; say(''); fillWear();
      if (look || key === 'room') { dressShot(); $('dressTry').classList.remove('on'); }
    };
    $('bSave').onclick = async () => {
      if (!cardBlob) { $('msg').textContent = '画像を長押しすると保存できます。'; return; }
      if (FRAMED) { $('msg').textContent = '画像を長押し（パソコンは右クリック）で保存できます。'; return; }
      const blob = cardBlob;   // 待っている間に次の回が始まっても、この画像を保存する
      if (matchMedia('(pointer:coarse)').matches && await shareFile('')) return;
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hori-dash.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      $('msg').textContent = '画像を保存しました。';
    };
    $('bShare').onclick = async () => {
      const text = T(shareText());
      if (matchMedia('(pointer:coarse)').matches && await shareFile(text)) return;
      let copied = false;
      try { if (cardBlob && navigator.clipboard && window.ClipboardItem) { const png = new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); c.toBlob(ok, 'image/png'); }; i.src = $('card').src; }); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); copied = true; } } catch (e) { }
      $('msg').textContent = copied ? '画像をコピーしました。投稿の画面で貼りつけ（Ctrl+V）できます。' : '画像は「画像を保存」から付けられます。';
      window.open('https://x.com/intent/post?text=' + encodeURIComponent(text), '_blank', 'noopener');
    };
    // パソコン: マウスで引っぱっても、ホイールでも動かせる
    let dg = null, killClick = 0;
    addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button) return; const el = e.target.closest('.scroll'); if (el) dg = { el, y: e.clientY, t: el.scrollTop };
    });
    addEventListener('pointermove', e => { if (!dg) return; const dy = e.clientY - dg.y; if (!dg.on && Math.abs(dy) < 6) return; dg.on = true; dg.el.classList.add('drag'); dg.el.scrollTop = dg.t - dy; });
    const up = () => { if (!dg) return; dg.el.classList.remove('drag'); if (dg.on) killClick = performance.now(); dg = null; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('click', e => { if (performance.now() - killClick < 60) { e.preventDefault(); e.stopPropagation(); } }, true);
    addEventListener('dragstart', e => { if (e.target.closest('.scroll')) e.preventDefault(); });
    // リンクを押しても、ゲームが始まらないようにする
    for (const a of document.querySelectorAll('.links a')) a.addEventListener('click', e => e.stopPropagation());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
