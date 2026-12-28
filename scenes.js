// ホリダッシュ：調整する数値（CFG）と、ことば・データ。
// 長さはメートル（主人公の背たけが約 1.6）、時間は秒。
window.CFG = {
  // ---- 走る ----
  speed0: 13,         // 最初の夜の速さ（メートル/秒）
  speedUp: 1.1,       // 夜が1つ進むたびに増える速さ
  speedMax: 23,       // 速さの上限
  lane: 2.1,          // 道3本の、となりとの間
  xMax: 2.75,         // 左右に動ける はし
  shiftTime: 0.085,    // となりの道へ移るのにかかる時間（秒）。最初に大きく動いて、ぴたっと止まる
  swipe: 15,          // となりの道へ移るのに、指をはらう長さ（画面の点）
  mouseSide: 48, mouseBack: 80, mouseUp: 56, mouseSteep: 1.8, mouseRest: 160,   // マウス: 横・押したまま反対へもどす・縦に動かす長さ（画面の点）、縦が横の何倍なら「上・下」とみなすか、何ミリ秒止まると次の動きになるか
  swipeMore: 44,      // 指をはなさずに、同じ向きへもう1本移るのに要る長さ（行きすぎを防ぐ）
  heroR: 0.32,        // 主人公の体の半分の幅
  jumpV: 9.8,         // とぶ勢い
  gravity: 27,        // 落ちる速さ
  jumpBuffer: 0.22,   // 着地の少し前に押しても、とべる時間
  nightRest: 3.2,     // 夜の始まりから、最初のよける物までの長さ（秒）。画面が見えて、かまえる時間
  introLen: 1.8,      // 走り出しの場面の長さ

  // ---- 布団との間（これが 0 になると、つかまる）----
  gapStart: 11,       // 始まりの間
  gapMax: 18,         // いちばん離れた時の間
  creep0: 0.62,       // 布団がつめてくる速さ（最初の夜。メートル/秒）
  creepUp: 0.12,      // 夜が1つ進むたびに増える分
  creepFar: 1.3,      // 離れているほど、つめてくる速さが増える（離れきると、この数だけ倍に足される）
  hitLoss: 4.6,       // ぶつかった時に、つめられる長さ
  yawnLoss: 3.4,      // あくびの波に当たった時に、つめられる長さ
  stumbleTime: 0.55,  // ぶつかって、よろける時間
  safeTime: 1.3,      // ぶつかった後、もう当たらない時間
  nearPush: 0.3,      // すれすれでよけた時に、布団が遠のく長さ
  dawnPush: 5,        // 夜明けに、布団が遠のく長さ
  alarmPush: 2.4,     // 目覚ましが鳴っている間、布団が遠のく速さ

  // ---- 点 ----
  meterPt: 2,         // 1メートル走るごとの点（倍率がかかる）
  dangerMul: 4,       // 布団がすぐうしろの時に足される倍率（離れきると 1倍、すぐうしろで 5倍）
  nearDist: 0.62,     // 「すれすれ」になる、物との間
  nearPt: 150,        // すれすれの点
  jumpPt: 80,         // とびこえた点
  dawnPt: 400,        // 夜明けの点（その夜の倍率がかかる）
  comboStep: 0.1,     // 続けて取るたびに増える倍率
  comboMax: 30,       // 続けて取った数の上限（倍率 3.9倍まで）
  comboKeep: 2.6,     // 次を取らないと、続きが切れるまで（秒）
  catchR: 0.85,       // 拾える近さ

  // ---- 道に並ぶ物 ----
  rowTime0: 1.2,      // 物の列が来る間かく（秒。最初の夜）
  rowTimeStep: 0.065, // 夜が1つ進むたびに、つまる分
  rowTimeMin: 0.7,    // 間かくの下限
  trail: 0.5,        // コーヒーの列が出る割合
  trailMax: 3,       // コーヒーの列が来ない時間の上限（秒）
  dryCreep: 0.45,    // コーヒーが trailMax 秒より長く出てこない間の、布団の近づき方（ふだんの何倍か）
  trailK: 1.75,      // コーヒーの列で取り返せる長さ（その間に布団がつめる長さの、何倍か。1.75 なら、全部取れば 10m 以上はなれていられる）
  denser: 0.09,      // 夜が1つ進むたびに、1列に2つ・3つ物がある並びが出やすくなる割合
  special: 0.26,      // 特別な物が出る割合
  bad: 0.1,          // 取ってはいけない物が出る割合（2番目の夜から）
  cornerFirst: 60, cornerEvery: 170,   // 曲がり角: 最初の角までの長さと、角から角までの長さ（m）
  forkDouble: 12, forkPush: 4.5,        // 分かれ道: 金の道＝点2倍の秒数、青の道＝布団が遠のく長さ（m）
  plat: 0.1, platH: 1.5, platRamp: 5, platRows: 3,   // 高い道: 出る割合・高さ・上り坂の長さ・何列ぶん続くか（屋内には出ない）
  pad: 0.12, padV: 1.5,                              // ジャンプ台: 出る割合・とぶ勢いの倍率（屋内には出ない）
  rideAt: 0.12, planeTime: 7, gitaTime: 7.9, gitaBeat: 0.3,   // メンバーの乗り物: 夜のどのあたりから出すか（割合）・紙飛行機と弦わたりの長さ（秒）・音と音の間（秒）
  zoneAt: 0.22, zoneTime: 4.6, zoneSpeed: 1.3, zonePt: 1500,   // 座布団すべり: 夜のどのあたりで出るか（割合）・長さ（秒）・速さの倍率・全部取った時の点
  forkAfter: 46,                          // 分かれ道: 曲がった先の「行き先の中身」を置く長さ（m）
  gimGap0: 56, gimGapStep: 5, gimGapMin: 28,   // 道の仕掛け: 出る間かく（m）。最初の夜・夜が1つ進むたびにつまる分・下限
  hillSlope: 0.12,                        // 坂: かたむき（1m進んで何m上がるか）
  courseTime: 5.4,                        // 乗り物の専用コースの長さ（秒）
  boardFrom: 1,                           // スケートボードのコースが出はじめる夜
  bikeFrom: 2,                            // 自転車の区間が出はじめる夜（0が最初の夜）
  donEvery: 5.5,                          // まんぷく丼: 大盛りごはんを投げてくる間かく（秒）
  steamEvery: 8.5, steamTime: 2.4,        // ゆげの大入道: 前がかすむ間かくと、かすんでいる長さ（秒）
  grabEvery: 6, grabWarn: 0.85,           // マッサージチェア: 腕が来る間かくと、道が光ってから腕が来るまで（秒）
  slideTime: 0.72,    // くぐる（すべりこむ）長さ（秒）
  rideTime: 4, rideSpeed: 1.45, ridePush: 2.2,   // 乗り物: 秒数・速さの倍率・1秒に布団が遠のく長さ
  magnetTime: 6, calmTime: 5, doubleTime: 8, slowTime: 2.2, shoutLen: 30,   // 効き目の長さ（秒）。shoutLen = マイクでふき飛ばす長さ（m）
  drowsyTime: 3.5, heavyTime: 3.5, heavyCreep: 3.2, badLoss: 1.0, badPull: 2.4,   // 取ってはいけない物

  // ---- 布団のしかけ ----
  eventEvery: 7.5,    // しかけが来る間かく（秒）
  pillowFrom: 1,      // まくらが飛んでくるのは、何番目の夜からか（0 が最初）
  pillowTime: 1.15,   // まくらが落ちるまで
  sheepFrom: 2,       // ひつじが走ってくるのは、何番目の夜からか
  runnerH: 0.5,       // うしろから来るひつじ・みかんを、とびこえられる高さ
  yawnSee: 1.7,       // あくびの波が来る何秒前から、空気が吸われるのが見えるか
  bikeRow: 0.8, bikeHit: 3,   // 自転車の道: 物がならぶ間かく（秒）・ぶつかった時に、布団がせまる長さ
  zone2Len: 42,       // この秒数より長い夜は、専用コースが2回出る
  sheepRun: 7,        // ひつじが、主人公より速い分
  mikanRun: 6,        // みかんが、主人公より速い分
  yawnFrom: 3,        // あくびの波が来るのは、何番目の夜からか
  yawnRun: 11,        // あくびの波が、主人公より速い分

  // ---- 助かるしくみ ----
  microTime: 0.6,     // マイクロスリープで、目を閉じている秒数
  microGap: 9,        // 目が覚めた時の、布団との間
  alarmTime: 4.5,     // 目覚ましが鳴っている秒数
  powerTime: 5,       // トロフィーを拾った後、ぶつかっても平気な秒数

  // ---- 夜（章）----
  // エンドレス（8つの夜のあとも、どこまでも続く遊び方）。0 = まだ出さない、1 = 鍵つきで見せる、2 = 全員に開く
  endless: 1,
  lastLen: 8,         // 最後の夜で、ボスが出るまでに走る長さ（秒）
  kageHits: 7,        // 1番目の夜から通しで走り、ぶつかったのがこの回数までなら、裏ボスが出る
  rushLen: 4.5,       // 眠らない塔で、ボスが出るまでに走る長さ（秒）
  bossDist: 4,        // ボスは、物が落ちる場所より、これだけ先を走る（メートル）
  bossSize: 1.3,      // ボスの大きさ
  bossFly: 0.55,      // ボスの落とした物が、地面に着くまで（秒）
  bossLead: 1.05,     // 物が落ちる場所は、この秒数ぶん先
  bossRoll: 5,        // 転がってくる物の速さ
  playTime: { mash: 20, guard: 22, slow: 22, safe: 16, score: 24, full: 24 },   // 大王の遊びの残り時間（秒）。目覚ましと、床と天井は、放っておくと必ず当たるので、なし
  playHurt: 6, playAgain: 0.5,   // 時間が切れた時に布団がせまる長さと、次に切れるまでの長さ（はじめの何倍か）
  woodIn: 0.27, woodOut: 0.5, woodHurt: 3.4,   // ギターけずり: 線から何mまで切れるか、何mはなれると木が割れるか、割れた時に布団がせまる長さ
  kingHurt: 5.2,      // 眠気の大王の攻めに当たった時、布団がせまる長さ（メートル）
  lastHit: 1.6,       // 最後のボスの攻撃に当たった時、うしろのなだれがせまる長さの倍率
  bossHitPt: 800,     // 当てた時の点（× その夜の倍率）
  bossPt: 4000,       // ボスをたおした時の点（× その夜の倍率）
  bossHitPush: 3,     // 当てた時に、布団が遠のく長さ
  bossPush: 5,        // たおした時に、布団が遠のく長さ
  nightLen: 24,       // 一晩の長さ（秒）。len を決めていない夜（裏の夜）に使う。画面の時計では 22時 → 6時
  dawnLen: 4.2,       // 夜明けの場面（秒）
  hourPerSec: 1 / 3,  // 1秒 = 画面の時計の何時間か（24秒で8時間）

  // ---- 手応え ----
  stopCatch: 0.03, stopDeep: 0.07, stopHit: 0.1,
};

// 夜ごとの設定。biome = 走る場所（0 屋敷の廊下 / 1 夜の商店街 / 2 鳥居の参道 / 3 屋根の上 / 4 夜の駅のホーム / 5 海ぞいの桟橋 / 6 ギター工房 / 7 雲の上）、boss: 1 = 夜の終わりにボスが出る、boss1: 1 = おやつプランからボスが出る（どのボスかは、走るたびにくじ引き。main.js の drawBoss）、mul = 点の倍率、len = 長さ（秒）、rowTime = 物の列が来る間かく（秒）。夜が進むほど、長く、物が多い
// want = その夜に多く出る物、fog・sky = 2周目の色ちがい
window.NIGHTS = [
  { key: "amagasaki", len: 20, rowTime: 1.3, name: "尼崎の夜", sleep: "8時間", biome: 0, mul: 1, want: ["book"] },
  { key: "ongaku", len: 24, rowTime: 1.17, name: "音楽の夜", sleep: "7時間", biome: 1, mul: 1.5, want: ["mic"] },
  { key: "abura", len: 28, rowTime: 1.06, name: "油絵の夜", sleep: "6時間", biome: 2, mul: 2, want: ["palette"] },
  { key: "koubou", len: 33, rowTime: 0.92, name: "ギター工房の夜", sleep: "4時間半", biome: 3, mul: 3, want: ["guitar"], boss: 1 },
  { key: "plant", len: 38, rowTime: 0.76, name: "プラント設計の夜", sleep: "3時間", biome: 4, mul: 4, want: ["blueprint"], boss1: 1 },
  { key: "nature", len: 44, rowTime: 0.79, name: "25歳の夜", sleep: "45分", biome: 5, mul: 6, want: ["note", "dumbbell"], boss: 1 },
  { key: "ima", len: 50, rowTime: 0.78, name: "30分の夜", sleep: "30分", biome: 10, mul: 8, want: ["book", "note"], boss1: 1 },
  // ここから先は「配信の夜」。場所は順に変わり、数字は一晩ごとに増える
  { key: "haishin", len: 56, rowTime: 0.66, name: "配信の夜", sleep: "30分", biome: 11, mul: 10, want: ["camera"], boss: 1 },
];
// 8つの夜のあと。短く走って、最後のボス
window.LAST_NIGHT = { key: "last", name: "最後の夜", sleep: "30分", biome: 0, fog: 0x1c0a10, sky: "deep", mul: 12, want: ["book", "guitar"], boss: "futon", last: 1, speed: 18.5, creep: 1.1, rowTime: 0.95 };

// 裏の夜（ごはんプラン）。場所は、ギター工房（6）と雲の上（7）が中心。ボスは2夜ごと
window.NIGHTS_URA = [
  { key: "u1", len: 26, name: "工房にこもる夜", sleep: "3時間", biome: 6, mul: 3, want: ["guitar"] },
  { key: "u2", len: 30, name: "夢の中の夜", sleep: "2時間", biome: 7, mul: 4, want: ["book"], boss: 1 },
  { key: "u3", len: 35, name: "終電の夜", sleep: "90分", biome: 4, mul: 5, want: ["blueprint"] },
  { key: "u4", len: 40, name: "こたつの夜", sleep: "45分", biome: 6, mul: 6, want: ["mic"], boss: 1 },
  { key: "u5", len: 46, name: "夜の海の夜", sleep: "30分", biome: 5, mul: 8, want: ["note"] },
  { key: "u6", len: 52, name: "夢のつづきの夜", sleep: "30分", biome: 7, mul: 10, want: ["camera"], boss: 1 },
];

// 商店街の、のれんと看板の字（どれも、この人の小ネタにちなんだ店）
window.SIGNS = ["喫茶", "牛丼", "楽器", "画材", "書店", "写真", "布団", "時計"];
window.STREET = "ねむらん通り";

// 拾う物。pt = 点、push = 拾うと布団が遠のく長さ、w = 出やすさ、from = 何番目の夜から出るか、note = 図鑑の小ネタ
// 小ネタは、1つが1行におさまる長さ（全角17字まで）で書く。途中で折り返すと読みにくい
window.ITEMS = {
  coffee: { name: "喫茶店のコーヒー", pt: 20, push: 0.3, w: 0, from: 0,
    note: ["夜9時からは、喫茶店で仕事。", "喫茶店の壁に、絵も描きました。", "コーヒーは、食事の30分前に。"] },
  book: { name: "本", pt: 100, push: 0.8, w: 4, from: 0, fx: "combo2",
    note: ["『できる人は超短眠！』は2016年の本。", "夕方4時は、本を書く時間。", "2019年にも、睡眠の本を出版。", "拾うと、れんぞくが2つ増えます。"] },
  mic: { name: "マイク", pt: 110, push: 0.8, w: 4, from: 1, fx: "shout",
    note: ["高校のあとは、まず音楽の道へ。", "18歳から、睡眠を調べはじめました。", "説明会では、関西のことばで話す。", "声で、前の物をふき飛ばします。"] },
  guitar: { name: "ギター", pt: 120, push: 0.8, w: 4, from: 1, fx: "shield",
    note: ["ギター会社の立ち上げに参加。", "木を削って楽器にする仕事を約3年。", "次にぶつかる物を、1つ削ります。"] },
  palette: { name: "油絵の道具", pt: 130, push: 0.8, w: 4, from: 2, fx: "magnet",
    note: ["次は、油絵の画家に。", "喫茶店の壁画などを描きました。", "少しの間、物を引きよせます。"] },
  blueprint: { name: "設計図", pt: 150, push: 0.8, w: 4, from: 3, fx: "slow",
    note: ["化学の機械の会社で、約3年。", "プラントの設計をしていました。", "仕事は、時間を計って速く動く。", "少しの間、時間がゆっくりに。"] },
  dumbbell: { name: "ダンベル", pt: 170, push: 0.8, w: 3, from: 4, fx: "power3",
    note: ["夕方6時から、筋トレの時間。", "ボディビルの大会にも出ました。", "全身運動30分を、すすめています。", "3秒のあいだ、物をはね飛ばす。"] },
  note: { name: "研究ノート", pt: 190, push: 0.8, w: 3, from: 5, fx: "calm",
    note: ["18歳から7年、ひとりで睡眠を研究。", "25歳で、理論「Nature sleep」に。", "眠気には、型があるという考え。", "少しの間、布団が近づきません。"] },
  camera: { name: "配信カメラ", pt: 220, push: 0.8, w: 3, from: 6, fx: "double",
    note: ["7日間、24時間ずっと配信しました。", "見ている人が数万人の時も。", "2026年9月9日から、1週間。", "少しの間、点が2倍になります。"] },
  gyudon: { name: "深夜0時の牛丼", pt: 500, w: 0, from: 0, rare: true,
    note: ["深夜0時に、牛丼屋で食事。", "食事は、週に3食ほどだそうです。", "だから牛丼は、3杯までです。"] },
  alarm: { name: "目覚まし時計", pt: 80, w: 0, from: 2, rare: true,
    note: ["ロケットが鳴ると、布団は動けません。", "もとは1日8時間、寝ていました。", "10分ごとに鳴らし、姿勢を直す。"] },
  megusuri: { name: "目薬", pt: 100, push: 0.8, w: 0, from: 0, rare: true, fx: "heal",
    note: ["とじた目が、1つ開きます。", "目がとじている時だけ、道に出ます。"] },
  // ---- 乗り物（乗っている間は速く走り、物をはね飛ばし、布団が遠のく）----
  jitensha: { name: "自転車", pt: 200, push: 0.8, w: 1.6, from: 1, fx: "ride",
    note: ["乗っている間は、何でもはね飛ばす。", "布団も、ぐんぐん遠のきます。"] },
  rocket: { name: "目覚ましロケット", pt: 220, push: 0.8, w: 0, from: 1, fx: "ride",
    note: ["目覚ましを背負って、雲の上へ。", "布団は、下で見上げるだけです。"] },
  // ---- 取ってはいけない物（bad）。本人が「眠くなるもと」に挙げている物 ----
  massage: { name: "マッサージ機", pt: 0, w: 3, from: 1, bad: "drowsy",
    note: ["安心すると、眠気が来るそうです。", "配信の2日目には、ヘッドスパも。", "取ると、まぶたが重くなります。"] },
  oomori: { name: "大盛りごはん", pt: 0, w: 3, from: 2, bad: "pull",
    note: ["満腹は、眠気のもとだそうです。", "取ると、布団がぐっと近づきます。"] },
  yutanpo: { name: "湯たんぽ", pt: 0, w: 3, from: 3, bad: "heavy",
    note: ["冬は、足を温めすぎないこと。", "本に書かれた、眠気の対策です。", "取ると、布団が速くなります。"] },
  // ---- 月額メンバーの拾い物（m = 段。fx = 拾った時の効き目）----
  trophy: { name: "大会のトロフィー", pt: 300, push: 0.8, w: 2, from: 1, m: 1, fx: "power",
    note: ["ボディビルの大会の舞台にも。", "5秒のあいだ、ぶつかっても平気。"] },
  hourglass: { name: "45分の砂時計", pt: 240, push: 0.8, w: 2, from: 0, m: 1, fx: "nap",
    note: ["25歳から、睡眠は1日45分以下に。", "助かる回数が、1回戻ります。"] },
  genkou: { name: "原稿とペン", pt: 260, push: 0.8, w: 2, from: 0, m: 1, fx: "combo",
    note: ["本は、フォレスト出版から。", "れんぞくの数が、3つ増えます。"] },
  surf: { name: "サーフボード", pt: 280, push: 0.8, w: 2, from: 0, m: 1, fx: "push",
    note: ["海へ出るのも、楽しみのひとつ。", "布団が、ぐっと遠のきます。"] },
  skate: { name: "スケートボード", pt: 270, push: 0.8, w: 2, from: 1, m: 1, fx: "ride",
    note: ["板に乗るのは、陸でも。", "乗っている間は、何でもはね飛ばす。"] },
};

// 称号。上から順に見て、最初に当てはまった物を出す。hide = 隠し結果（条件は画面に出さない）
window.RANKS = [
  { id: "kage", hide: true, name: "昔の自分をこえた人", line: "8時間寝ていた頃の自分に、追いつかれなかった。", if: "end>=2" },
  { id: "clear", name: "布団を干した人", line: "追ってきた布団は、いま屋上で風にあたっている。", if: "end>=1" },
  { id: "h7days", hide: true, name: "7日間", line: "7日間、ずっと起きていました。", if: "awake>=168" },
  { id: "h7", hide: true, name: "これは「1」です", line: "すれすれでよけた数が、ちょうど77回。", if: "near==77" },
  { id: "hneta", hide: true, name: "負けたことない", line: "何にも、一度もぶつからなかった。", if: "nights>=5&&hits==0" },
  { id: "hmicro", hide: true, name: "マイクロスリープが入ってただけ", line: "ほんの数秒、まぶたが落ちただけ。", if: "micro&&nights>=3&&score%10==0&&sinceMicro<8" },
  { id: "hgyu", hide: true, name: "今週の3食", line: "牛丼を3杯とも食べました。", if: "gyudon>=3" },
  { id: "hstraight", hide: true, name: "まっすぐな人", line: "一度も、道を変えませんでした。", if: "shifts==0&&nights>=1" },
  { id: "hdeep", hide: true, name: "引力の住人", line: "ずっと、布団のすぐ前を走っていました。", if: "deepT>=60" },
  { id: "hcoffee", hide: true, name: "喫茶店の常連", line: "夜9時からは、喫茶店で仕事の時間。", if: "coffee>=120" },
  { id: "hjump", hide: true, name: "とぶ人", line: "机も、さいせん箱も、とびこえました。", if: "jumps>=30" },
  { id: "hzero", hide: true, name: "8時間きっちり", line: "何も拾わず、まっすぐ布団へ。", if: "got==0&&nights==0" },
  { id: "r8", name: "配信の人", line: "7日間、24時間カメラの前に。", if: "nights>=8" },
  { id: "r7", name: "30分睡眠", line: "近ごろ掲げていた数字は、1日30分。", if: "nights>=7" },
  { id: "r6", name: "45分以下", line: "25歳で、睡眠は1日45分以下に。", if: "nights>=6" },
  { id: "r5", name: "プラントの設計士", line: "プラントの設計を、約3年。", if: "nights>=5" },
  { id: "r4", name: "ギター職人", line: "ギター会社で、木を削っていた頃。", if: "nights>=4" },
  { id: "r3", name: "油絵の画家", line: "喫茶店の壁にも、絵を描いた頃。", if: "nights>=3" },
  { id: "r2", name: "音楽の人", line: "高校を出て、まず音楽の道へ。", if: "nights>=2" },
  { id: "r1", name: "尼崎の少年", line: "18歳までは、1日8時間寝ていた。", if: "nights>=1" },
  { id: "r0", name: "ぐっすり", line: "布団には、勝てなかった。", if: "true" },
];

// 寝落ちした時のひと言（ゲームの主人公のせりふ。どれも創作）
window.LINES = {
  // つかまった時のひと言。本人の言葉として、出どころを確かめられた物だけを、そのまま載せる（作った文を、本人の言葉のように見せない）
  fall: [
    { t: "睡眠についてよく知らないのに、睡眠に頼る。", src: "2017年7月 取材での言葉（J-CAST ニュース）" },
    { t: "睡眠は魔法ではありません。", src: "著書『「眠りをコントロールする」24の方法』" },
    { t: "実際に大切なのは“吐くこと”です。", src: "著書『「眠りをコントロールする」24の方法』" },
    { t: "眠気や眠りは偶然に発生するものでしょうか？", src: "著書『「眠りをコントロールする」24の方法』" },
  ],
  micro: ["数秒の、マイクロスリープ。", "0.6秒だけ、まぶたが落ちた。", "まばたきが、少し長かった。"],
  near: ["すれすれ！", "ぎりぎり！", "紙一重！"],
  jump: ["とびこえ！"],
  pad: ["大ジャンプ！"],
  zoneIn: ["座布団すべり！"],
  zoneAll: ["ぜんぶ取った！"],
  bikeIn: ["自転車だ！"],
  boardIn: ["手すりすべり！"],
  boardAll: ["すべりきった！"],
  rocketIn: ["目覚ましロケット！"],
  rocketAll: ["ぜんぶくぐった！"],
  planeIn: ["設計図の紙飛行機！"],
  planeAll: ["ぜんぶ取った！"],
  gitaIn: ["弦わたり！"],
  gitaAll: ["1曲ひけた！"],
  bikeAll: ["ぜんぶぬけた！"],
  slide: ["くぐった！"],
  deep: ["すぐうしろ！", "背中に布団！", "引力の中！"],
};

window.FXNAME = { heal: "目が開く", combo2: "れんぞく+2", shout: "ふき飛ばす", shield: "1回ふせぐ", magnet: "引きよせ", slow: "ゆっくり", power3: "はね飛ばす", power: "はね飛ばす", calm: "布団が止まる", double: "点2倍", ride: "乗りもの", nap: "助かる回数+1", combo: "れんぞく+3", push: "布団が遠のく", drowsy: "ねむい", heavy: "布団が速い", pull: "布団が近づく" };

// 図鑑の「あの人のはなし」。夜を越えるたびに1つ開く（順番どおり）。1行は全角23字まで
window.STORY = [
  ["尼崎の夜", "1983年11月2日、兵庫県の尼崎生まれ。", "もとは、1日8時間ぐっすり寝ていました。"],
  ["音楽の夜", "高校を出たあとは、まず音楽の活動を。", "18歳から、睡眠を自分で調べはじめます。"],
  ["油絵の夜", "次は、油絵の画家に。", "喫茶店の壁画などを描いていました。"],
  ["ギター工房の夜", "ギターを作る会社の立ち上げに加わります。", "木を削って楽器にする仕事を、約3年。"],
  ["プラント設計の夜", "化学の機械を作る会社で、約3年。", "プラントの設計などをしていました。"],
  ["25歳の夜", "25歳で、理論「Nature sleep」をまとめます。", "ここから、睡眠は1日45分以下に。"],
  ["30分の夜", "近ごろは「1日30分睡眠」。", "あとで「30分にこだわりすぎた」とも。"],
  ["配信の夜", "7日間、24時間ずっと映す配信をしました。", "眠ったように見えた場面のことは、", "「マイクロスリープが10回ぐらい入ってた」。", "そのあと、短い仮眠をとる形に変えました。"],
];

// 遊び方（最初の1回だけ、その場で1行ずつ出す）。2つ目はスマホ、3つ目はパソコンの文
window.GUIDE = [
  ["steer", "矢印か、横にはらって、となりの道へ", "矢印か、横にはらって、となりの道へ"],
  ["jump", "タップで、とびこえる", "画面を押すと、とびこえる"],
  ["near", "すれすれでよけると、点が増える", "すれすれでよけると、点が増える"],
  ["pull", "布団が近いほど、点は何倍にもなる", "布団が近いほど、点は何倍にもなる"],
  ["coffee", "コーヒーを拾うと、布団が遠のく", "コーヒーを拾うと、布団が遠のく"],
];
// その場面に初めて出会った時だけ出す、ひと言
// ボス。hp = 体力、color = 飛びちる光の色、moves = 戦い方（boss.js の技の名前）、hop = はねる高さ、size = 大きさ、sky = 空にいる、m = 月額メンバーの段
window.BOSSES = {
  makura: { name: "大まくら", hp: 3, color: 0xfff0b0, moves: ["mash"] },
  kuma: { name: "いびきグマ", hp: 3, color: 0xbfe8ff, moves: ["gust"], hop: 0.06 },
  hitsuji: { name: "ひつじの王", hp: 3, color: 0xffd45a, moves: ["charge"] },
  orgel: { name: "子守唄オルゴール", hp: 3, color: 0xffb0d0, moves: ["notes"], hop: 0.1, m: 1 },
  baku: { name: "夢くいバク", hp: 3, color: 0xc8a0ff, moves: ["shuffle"], hop: 0.2, m: 1 },
  kotatsu: { name: "こたつ大将", hp: 3, color: 0xffa030, moves: ["rope"], hop: 0.12, m: 2 },
  tsuki: { name: "ねむりの月", hp: 3, color: 0xbfd0ff, moves: ["shoot"], sky: 1, m: 2 },
  futon: { name: "追ってきた布団", hp: 4, color: 0xffe0b0, moves: ["nami", "nami", "nami", "oshi"], seq: 1, last: 1, hop: 0.3 },   // 8つの夜のあとの、最後のボス
  kage: { name: "8時間寝ていた頃の自分", hp: 9, color: 0x8ab0ff, moves: ["mane"], seq: 1, all: 1, hop: 0, size: 1.0 },   // 裏ボス。今までのボス7体に次々と変身して（final.js の FORMS）、最後の2回は影との一騎打ち
  king: { name: "眠気の大王", hp: 7, color: 0xffd45a, moves: [], king: 1, steal: 6, hop: 0.05, size: 1.05, m: 2 },
};
// 眠らない塔（ごはんプラン）。下の階から順に。biome 8 = 塔の中、9 = てっぺん。fog・sky = 階ごとの色
window.TOWER = [
  { boss: "makura", biome: 8, fog: 0x0c0a20 }, { boss: "kuma", biome: 8, fog: 0x07182a, sky: "sea" }, { boss: "hitsuji", biome: 8, fog: 0x07201c, sky: "teal" }, { boss: "orgel", biome: 8, fog: 0x240c22 },
  { boss: "baku", biome: 8, fog: 0x1a0c34 }, { boss: "kotatsu", biome: 8, fog: 0x281206, sky: "deep" }, { boss: "tsuki", biome: 9, fog: 0x101a48, sky: "sea" }, 
  { boss: "futon", biome: 8, fog: 0x1c0a10, sky: "deep" }, { boss: "kage", biome: 8, fog: 0x0a1030, sky: "sea" }, { boss: "king", biome: 9, fog: 0x1a1244 },
];
// 塔で1階ごとに選ぶ力。icon = 拾い物の絵、again = 何度でも選べる
window.POWERS = [
  { id: "mash", name: "カフェインの指", text: "連打と光の玉が1.5倍", icon: "coffee" },
  { id: "guard", name: "きたえた体", text: "くらっても4割かるい", icon: "dumbbell" },
  { id: "slow", name: "眠気の研究", text: "布団が近づくのが3割おそい", icon: "note" },
  { id: "bomb", name: "目覚ましの先制", text: "ボスの体力が1つへって始まる", icon: "alarm" },
  { id: "safe", name: "1回ぶんの木くず", text: "くらった後の無敵が長い", icon: "guitar" },
  { id: "score", name: "配信中", text: "点が1.5倍", icon: "camera" },
  { id: "life", name: "45分の砂時計", text: "助かる回数が1つふえる", icon: "hourglass", again: 1 },
  { id: "full", name: "深夜0時の牛丼", text: "布団をいちばん遠くへ", icon: "gyudon", again: 1 },
];
window.HINTS = {
  b_mash: "近づいたら、左右をかわるがわる連打",
  b_gust: "石の柱のうしろで、いびきをしのぐ",
  b_charge: "かべの前まで引きつけて、よける",
  b_notes: "光った順番に、同じ道をふむ",
  b_shuffle: "本物を目で追って、同じ道へ",
  b_rope: "なわが足もとに来たら、とぶ",
  b_shoot: "黄色い輪から月をうち、赤い輪からにげる",
  b_nami: "低い物はとぶ。高い物はくぐる",
  b_kado: "金色の角をふむと、布団をたためる",
  b_yowa: "金色の輪をふむと、相手がちぢむ",
  b_oshi: "左右の連打で、押し入れへ押しこむ",
  b_mane: "影は、左右さかさまに動く。かべへさそう",
  b_mane2: "影は、少しおくれて同じ道を走る",
  p_mash: "左右を交互に連打。白い波では止まる",
  p_guard: "長く押して、黄色の高さではなす",
  p_slow: "動いた時だけ、時間が進む",
  p_bomb: "鳴った順に、押して止める",
  p_safe: "線をなぞる。はみ出すと、われる",
  p_score: "大きなあくびの瞬間を撮る",
  p_full: "具を受ける。まくらはよける",
  p_life: "押すたびに、床と天井が入れかわる",
  b_lids: "左右の連打で、まぶたを開ける",
  hit: "ぶつかると、布団が一気に近づく",
  don: "大盛りごはんが飛んでくる。取らない",
  chair: "赤く光った道から、はなれる",
  yuge: "ゆげで前がかすむ。足もとを見る",
  close: "布団がすぐうしろ。今が、かせぎ時",
  pillow: "まくらが飛んでくる。光る輪をよける",
  sheep: "うしろから、ひつじ。よけるか、とぶ",
  mikan: "うしろから、みかん。よけるか、とぶ",
  yawn: "光る線が足もとに来たら、とぶ",
  alarm: "目覚ましが鳴る間、布団は動けない",
  gyudon: "牛丼で、布団がいちばん遠くへ",
  micro: "次につかまったら、おしまい",
  megusuri: "目薬で、とじた目が1つ開く",
  power: "光っている間は、ぶつかっても平気",
  bad: "むらさきに光る物は、取らない",
  slide: "下にはらって、くぐる",
  fork: "分かれ道。いる道の側へ曲がる",
  zone: "座布団すべり。コーヒーを全部取ろう",
  zoneBike: "かべも走れる。すき間をぬけよう",
  zoneBoard: "たおれる方と、反対がわを押す",
  zoneRocket: "上下左右に飛んで、輪をくぐる",
  plane: "押すと上がる。はなすと下がる",
  gita: "光る弦へ移る。白い線は、とぶ",
  lane1: "一本道。とぶ・くぐるで通る",
  split: "まんなかは、かべ。左か右へ",
  bridge: "橋をわたる。こい色の板はくずれる",
};

// 着せかえ。m = 月額メンバーの段（0 は無料）。色は 0xRRGGBB
window.SKINS = {
  // 本人が、公開の場（配信・取材・講座・大会）で着ていた服をもとにしている。どこで見たかは README.md
  wear: [
    { id: "kuro", name: "黒いTシャツ（取材）", m: 0, shirt: 0x15151a, pants: 0x16171c },
    { id: "tank", name: "白いタンクトップ", m: 0, shirt: 0xeeeeea, pants: 0x25272e, bare: true },
    { id: "ongaku", name: "迷彩タンクトップ（愛用の1着）", m: 0, rank: "r2", shirt: 0x7c7e80, pants: 0x6b6650, bare: true, legs: true, camo: true },
    { id: "gaka", name: "だいだいのTシャツ（配信）", m: 0, rank: "r3", shirt: 0xd8641a, pants: 0x23242a },
    { id: "shokunin", name: "緑のタンクトップ（ジム）", m: 0, rank: "r4", shirt: 0x5a5f2e, pants: 0x1c1d22, bare: true },
    { id: "sekkei", name: "水色のシャツ", m: 0, rank: "r5", shirt: 0x9dbbd6, pants: 0x2a2f3c, long: true, legs: true, acc: ["collar"] },
    { id: "haishin", name: "黒タンクとサングラス（取材）", m: 0, rank: "r8", shirt: 0x141418, pants: 0x77704e, bare: true, legs: true, acc: ["shades"] },
    { id: "jersey", name: "紺のスーツ（セミナー）", m: 1, shirt: 0x1d2b52, pants: 0x1d2b52, long: true, legs: true, acc: ["jacket"], tie: 0x2f62b8 },
    { id: "pajama", name: "黒いスーツ（セミナー）", m: 1, shirt: 0x202126, pants: 0x202126, long: true, legs: true, acc: ["jacket"], tie: 0x5a3a2c },
    { id: "gold", name: "大会の姿（たすき）", m: 1, shirt: 0xcd8e70, pants: 0xa8202a, bare: true, skin: true, acc: ["sash"] },
    { id: "hakui", name: "灰色のジャケット", m: 1, shirt: 0x54555a, pants: 0x1c1d22, long: true, legs: true, acc: ["jacket"], noTie: true, inner: 0x141418 },
    { id: "chosha", name: "灰色のノースリーブ（SNS）", m: 1, shirt: 0x8a8c90, pants: 0x121216, bare: true, legs: true },
    // イベント（2026-12-28〜2027-02-28）で応援してくれた人の服。gift = お礼の合言葉か、月額メンバーで使える。点は変わらない
    { id: "happi", name: "お祝いのはっぴ", m: 0, gift: true, shirt: 0xc2281e, pants: 0x1a1b22, acc: ["happi"] },
  ],
  futon: [
    { id: "ai", name: "あい色の布団", m: 0, cover: 0x29407a },
    { id: "sakura", name: "さくら色の布団", m: 0, cover: 0xd98aa0 },
    { id: "karakusa", name: "からくさの布団", m: 1, cover: 0x1f6b3f, pattern: "karakusa" },
    { id: "kumo", name: "雲の布団", m: 1, cover: 0xb8d8f0, pattern: "kumo" },
    { id: "kin", name: "金らんの布団", m: 1, cover: 0xc9972c, pattern: "kin", metal: true },
    { id: "ichimatsu", name: "市松の布団", m: 1, cover: 0x2f2a3a, pattern: "ichimatsu" },
    { id: "hoshi", name: "星空の布団", m: 1, cover: 0x10143a, pattern: "hoshi" },
  ],
  // 布団の目の色
  eye: [
    { id: "daidai", name: "だいだいの目", m: 0, color: 0xffffff },
    { id: "ao", name: "青い目", m: 0, color: 0x66c8ff },
    { id: "midori", name: "みどりの目", m: 1, color: 0x7dff6a },
    { id: "murasaki", name: "むらさきの目", m: 1, color: 0xd07bff },
    { id: "aka", name: "まっ赤な目", m: 1, color: 0xff3a3a },
  ],
};

// 追ってくる相手。m = 月額メンバーの段（0 は無料）
window.ROOMS = [
  { id: "washitsu", name: "いつもの布団", m: 0 },
  // 布団ではない相手（眠くなるもと＝満腹・安心・足の温めすぎ・こたつ・頭のマッサージ・羽毛、から）
  { id: "don", name: "まんぷく丼（大盛りごはんを投げてくる）", m: 1 },
  { id: "chair", name: "マッサージチェア（腕が道をつかみに来る）", m: 2 },
  { id: "yuge", name: "ゆげの大入道（ゆげで前がかすむ）", m: 2 },
  { id: "kotatsu", name: "こたつガニ（みかんが転がってくる）", m: 2 },
  { id: "spa", name: "ヘッドスパグモ（速さが波打つ）", m: 2 },
  { id: "umou", name: "羽毛の怪鳥（まくらを飛ばしてくる）", m: 2 },
];

window.SITE_URL = "https://gunhana.com/hori-dash/";
window.GAME_NAME = "ホリダッシュ";

// ---- お題（1度に1つ。回をまたいで進む。点には関わらない。最後まで行ったら、数を増やしてもう1周）
// key: coffee=コーヒー / slides=くぐった回数 / turns=曲がった回数 / near=すれすれ / golds=金ののれん / rests=青ののれん / padN=ジャンプ台 / platT=高い道（秒） / zones=座布団すべり / boss=ボス / got=小ネタの物
window.MISSIONS = [
  { key: "coffee", n: 30, text: "コーヒーを30個取る" },
  { key: "turns", n: 2, text: "角を2回曲がる" },
  { key: "slides", n: 3, text: "3回くぐる" },
  { key: "near", n: 8, text: "すれすれで8回よける" },
  { key: "golds", n: 1, text: "金ののれんをくぐる" },
  { key: "zones", n: 1, text: "座布団すべりを走る" },
  { key: "padN", n: 2, text: "ジャンプ台で2回とぶ" },
  { key: "got", n: 12, text: "小ネタの物を12個取る" },
  { key: "platT", n: 6, text: "高い道を6秒走る" },
  { key: "rests", n: 2, text: "青ののれんを2回くぐる" },
  { key: "boss", n: 1, text: "ボスを1体たおす" },
  { key: "bridges", n: 2, text: "橋を2回わたる" },
  { key: "lane1N", n: 2, text: "一本道を2回ぬける" },
  { key: "smash", n: 8, text: "自転車の道で8回すりぬける" },
  { key: "coffee", n: 80, text: "コーヒーを80個取る" },
];

// ---- 分かれ道の行き先（左右に、ちがう2つが出る）。from = 出はじめる夜（0が最初の夜）、word = のれんの字、col = のれんの色、ink = 奥の矢印の色、lamp = 灯りの色
window.FORKS = {
  gold:   { from: 0, word: "×2",  col: "#b9860a", ink: "#c98a00", lamp: 0xffc94a, name: "点2倍" },
  rest:   { from: 0, word: "休",   col: "#2452b8", ink: "#2a5fd0", lamp: 0x7fb0ff, name: "布団が遠のく" },
  coffee: { from: 1, word: "珈琲", col: "#6b4226", ink: "#7a4a26", lamp: 0xe0a868, name: "コーヒーの道" },
  rich:   { from: 2, word: "宝",   col: "#a8322a", ink: "#b8362c", lamp: 0xff7a60, name: "お宝の道" },
  high:   { from: 2, word: "高",   col: "#2f7d4f", ink: "#2f8a55", lamp: 0x7fe0a0, name: "高い道" },
};
// ---- 道の仕掛け。from = 出はじめる夜（0が最初の夜）、w = 出やすさ。夜が進むほど種類が増えて、間かくもつまる（CFG.gimGap…）
// plat=高い道 / pad=ジャンプ台 / hill=坂 / lane1=一本道 / split=左右に割れる道 / bridge=橋
window.GIMMICKS = [
  { id: "plat", from: 0, w: 3 },
  { id: "pad", from: 0, w: 2 },
  { id: "hill", from: 1, w: 2 },
  { id: "lane1", from: 1, w: 2 },
  { id: "split", from: 2, w: 2 },
  { id: "bridge", from: 3, w: 2 },
];
