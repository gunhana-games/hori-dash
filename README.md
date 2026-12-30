# ホリダッシュ

巨大な布団に追いかけられながら、夜の道を奥へ奥へと走るゲーム。
布団が近いほど点は何倍にもなる。でも、追いつかれたら吸いこまれる。

- 公開URL: https://gunhana.com/hori-dash/
- 実在の人物・団体の公式のゲームではありません。

## 遊び方

- 道は3本。左右にはらう（キーボードは ←→ か A・D）＝となりの道へ移る。タップ／上へはらう（スペース）＝とぶ。下へはらう（↓ か S）＝くぐる。画面の矢印ボタンでも、となりの道へ移れる。
- うしろから布団が少しずつ迫る。物にぶつかると、一気に近づく。追いつかれたら終わり（1回だけ「マイクロスリープ」で助かる）。
- 布団が近いほど、点の倍率が上がる（離れきると1倍、すぐうしろで5倍）。
- 物のすぐ横を通る「すれすれ」と、とびこえで、点が入り、布団が少し遠のく。コーヒーでも遠のく。
- 特別な拾い物（本・マイク・ギターなど）は、物のすぐ横や、とんだ先にある。
- 夜明けまで走ると、次の夜へ。場所が変わる（屋敷の廊下 → 夜の商店街 → 鳥居の参道 → 屋根の上 → 夜の駅のホーム → 海ぞいの桟橋 → 本の街 → 配信スタジオ）。
- 夜は8つ。8つをこえると、最後のボス（ずっと追ってきた布団）。押し入れにしまうと、エンディング。1番目の夜から通しで走り、ぶつかった数が少ないと、裏ボスが出る。
- 裏ボスは、専用の場所「こわれた夢の道」で戦う。向かい合う場面（押すと飛ばせる）のあと、影が今までのボス7体に次々と変身し、最後は影の姿で一騎打ち。変身するたびに、まわりの景色も変わる。
- 夜の終わりに、ボスが前を走る。どのボスが出るかは走るたびに変わり、1回の中では同じボスは出ない。戦い方は1体ごとにちがう（連打・かくれる・引きつけてよける・おぼえる・見ぬく・なわとび・空中戦）。
- 「眠らない塔」（ごはんプラン）は、10体のボスと戦いながら登る塔。1階ごとに力を1つ選ぶ。てっぺんの「眠気の大王」は、選んできた力を6つうばう。力1つにつき、手の動きがちがう遊びが1つあり（滝のぼり・バーベル上げ・動く間だけ時間が進む・目覚まし止め・ギターけずり・あくびの撮影・どんぶり・床と天井）、やりとげると力が戻る。
- 助かる回数は、右上の目の数で見せる。目がとじていると、1夜に1回、道に目薬が出て、拾うと1つ開く。
- 乗り物は、座布団（水のすべり台）・自転車（かべ走り）・スケートボード（手すりの上でバランス）・目覚ましロケット（空を飛ぶ）。
- 夜が進むと、うしろから まくら・ひつじ・あくびの波が来る。

## 動かし方

立体の部品（three.js のモジュール）を読みこむので、`index.html` のダブルクリックでは動かない。

## ファイル

| ファイル | 中身 |
|---|---|
| `index.html` | 画面と見た目 |
| `scenes.js` | 数値（`CFG`）、夜、拾い物、称号、せりふ、着せかえ、追ってくる相手。調整はここだけで済む |
| `boss.js` | ボスの形と、戦い方（技） |
| `main.js` | 遊びの進行、主人公、追ってくる布団、カメラ、光 |
| `world.js` | 走る道（12の場所）を組み立てる部品 |
| `ui.js` | 画面の表示、結果の画像、図鑑 |
| `sound.js` / `audio.js` | 音を鳴らす仕組み / 効果音をまとめた物（道具が作る） |
| `font.js` | 使う字だけにしぼった書体（道具が作る） |
| `assets/` | 立体のモデル（`.glb`）、題字の画像、BGM |
| `final.js` | 最後のボス、裏ボス、エンディング |
| `king.js` | 眠気の大王（力をうばう・取り返す） |
| `power.js` | 眠気の大王の8つの遊び |
| `rides.js` | 月額メンバーの乗り物（紙飛行機・弦わたり） |
| `lib/` | three.js 0.187.0 |

## 素材

立体のモデル（主人公・よける物・拾い物・ひつじ・こたつ）と題字の画像は、このゲーム用に Blender で作った物。
道（屋敷・商店街・参道・屋根）と追ってくる布団は、`world.js`・`main.js` の中で形を作っている。

| 素材 | 作者 | ライセンス | 出どころ |
|---|---|---|---|
| 効果音（拾う音、布団、いびき、ひつじ、目覚まし、柱時計、にわとり、すずめ、風鈴、足音、食器、シャッター、ボスの大爆発、画面が乱れる音など） | 効果音ラボ | 商用無料・クレジット表記不要。素材そのものの再配布と、音のファイルへの直リンクは禁止 | https://soundeffect-lab.info/ |
| 効果音（ボタン、決定、エラー、受け止める音） | Kenney | CC0 | https://kenney.nl/assets/interface-sounds |
| BGM（最初の画面・結果）「4 Music Box Tracks」より cute tune | Aureolus_Omicron | CC0 | https://opengameart.org/content/4-music-box-tracks |
| BGM（走っている間。場所10か所・塔・ボス・大王・最後のボス・裏ボス・乗り物・夜明け・エンディングの18曲、`assets/music/`） | 自作 | 自作 | 音楽生成AI「ACE-Step 1.5」（MIT）を、自分のパソコンで動かして作った |
| 弦わたりのギターの音「Spanish Classical Guitar」 | FreePats project | CC0 | https://freepats.zenvoid.org/Guitar/acoustic-guitar.html |
| 布団のうなり声・ほえ声「Big scary troll sounds」 | Darsycho | CC0 | https://opengameart.org/content/big-scary-troll-sounds |
| 心臓の音「Heartbeat sounds」 | bart | CC0 | https://opengameart.org/content/heartbeat-sounds |
| 横へ移る時の風切り「Swishes Sound Pack」より swish1・swish3 | artisticdude | CC0 | https://opengameart.org/content/swishes-sound-pack |
| 質感の絵（木の床 Planks037A、しっくい Plaster001、石だたみ PavingStones128・138、土 Ground068、瓦 RoofingTiles013A、石 Rock030、コンクリート Concrete034、布 Fabric061） | ambientCG | CC0 | https://ambientcg.com/ |
| 主人公の顔の絵（`assets/face.jpg`） | 自作 | 自作 | 実在の人の、ネットに出ている写真を見本にして、画像生成AIで描いた絵。写真そのものは入れていない |
| 書体 Dela Gothic One | The Dela Gothic Project Authors | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Dela+Gothic+One |
| 書体 Shippori Mincho B1 | The Shippori Mincho Project Authors | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Shippori+Mincho+B1 |
| 書体 Zen Maru Gothic | The Zen Maru Gothic Project Authors | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Zen+Maru+Gothic |
| three.js 0.187.0 | three.js authors | MIT | https://threejs.org/ |

- 質感の絵は 512px に小さくして `assets/tex/` に置いた（`_c` 色、`_n` でこぼこ、`_r` つや、`_d` 物の色にかける濃淡）。道は `world.js` の `pbr()`、物・布団・主人公は `main.js` の `grain()` で付ける。
- 主人公の顔は `assets/hero.glb`（形）と `assets/face.jpg`（絵）。
- 書体のライセンス文は `assets/*_OFL.txt`、three.js は `lib/THREE_LICENSE.txt`。
- 作者名の表示が必要な素材（CC-BY など）は使っていない。
- 効果音ラボの音は、切り出して音量をそろえ、`audio.js` にまとめて組みこんでいる。元のファイルは、ここには置いていない。

## ほかの言語（英語・中国語・韓国語）

- 最初の画面のボタン（`data-gh-lang`）で切りかわる。`lang/` と `howto/<言語>/` は道具で作った物なので、手で直さない。
- 訳の元は `アプリ/tools/lang/dict/futon-inryoku/`。作り方は `アプリ/tools/lang/書き方.md`。文や遊び方を変えたら、訳も足して作り直す。
- `lang/` の書体は Google Fonts の物（SIL Open Font License 1.1 など。作者と出どころは `lang/LICENSE.txt`）。
