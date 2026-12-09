// 遠征の所要時間まわりのマスターデータ。
// 2026-07-28 に app.js から移設（値は移設前と同一・1つも変えていない）。
// 帯の定義は「データ」であってロジックではないため data 側に置く。app.js は参照するだけ。
// 変更するときは Notion の CURRENT_SPEC「遠征の所要時間」節も更新すること。

// 時間の正本はこの定数1個。コアコンセプト16章「昼30分／夜30分＝実1時間でゲーム内1日」。
// ここを変えるだけで全依頼の所要時間が伸び縮みする（実時間は必ずここから導出する）。
window.REAL_MINUTES_PER_GAME_DAY = 60;
window.MS_PER_REAL_MINUTE = 60000;

// 実時間の分をゲーム内日数へ換算する。所要時間の一次情報はゲーム内日数だが、
// 近場の帯は日数で書くと 0.0167 等になり読めないため、定義時だけ分で書いて日数へ変換する。
function gameDaysFromRealMinutes(realMinutes) {
  return realMinutes / window.REAL_MINUTES_PER_GAME_DAY;
}

// 秒で書きたい帯（最初のクエスト用・2026-08-05・EX-053）。分の帯と同じ流儀で、
// ★ 実時間はここで日数へ変換してから持つ（実時間を依頼データへ直書きしない）。
function gameDaysFromRealSeconds(realSeconds) {
  return gameDaysFromRealMinutes(realSeconds / 60);
}

// 依頼の所要時間の帯（コアコンセプト17章）。依頼データの durationBand がこのキーを指す。
// ※ 帯名「近」は旧称「最序盤」。実態は進行段階ではなく距離なので改称した（体験版②裁定）。
// ※ long_5h / long_7h は定義のみで該当依頼は未実装。北・東の遠方依頼が入ったときに使う。
window.masterDurationBands = {
  // ★ 最初のクエスト用（2026-09-18・EX-133）。確定事項「最初の依頼は10〜30秒」の**下限**へ寄せた。
  //   ⚠️ 作者が実機で遊んで20秒は長いと判断した。
  near_10s: { label: "近", days: gameDaysFromRealSeconds(10) },
  // ★ 旧・最初のクエスト用（2026-08-05・EX-053。10〜30秒の中央として20秒を採っていた）。
  //   ⚠️ **潰さずに残す**（未使用でも帯の意味が変わるため。`near_5m` と同じ扱い）。
  near_20s: { label: "近", days: gameDaysFromRealSeconds(20) },
  near_1m: { label: "近", days: gameDaysFromRealMinutes(1) },
  near_5m: { label: "近", days: gameDaysFromRealMinutes(5) },
  near_10m: { label: "近", days: gameDaysFromRealMinutes(10) },
  short_30m: { label: "短", days: gameDaysFromRealMinutes(30) },
  short_1h: { label: "短", days: gameDaysFromRealMinutes(60) },
  mid_2h: { label: "中", days: gameDaysFromRealMinutes(120) },
  mid_3h: { label: "中", days: gameDaysFromRealMinutes(180) },
  long_5h: { label: "長", days: gameDaysFromRealMinutes(300) },
  long_7h: { label: "長", days: gameDaysFromRealMinutes(420) }
};
window.defaultDurationBand = "short_30m";

// 負傷からの回復にかかる実時間（第3段階・2026-07-29）。単位はミリ秒。
// ★ 軽症は「ほぼ即また出せる」長さにする。連続で出せることを守るための受け皿。
// ※ 依頼の所要時間と同じく、体験版モードの倍率は比較時に掛ける（素の値をここに置く）。
// ※ ゲーム内の日数へは換算しない。回復の残りは実時間だけで見せる。
window.masterRecoveryTimes = {
  軽症: 5 * 60 * 1000,
  重症: 60 * 60 * 1000
};

// 行方不明の時計（2026-08-18・EX-070）。★ 値は調整前提でデータ側に持つ。
// 猶予は「行動時間」＝進行中の遠征が存在する間だけ進む時間で、24時間相当。
// ★ demo 倍率（getDemoSpeed）は掛けない（負傷の回復と違い、急かさない時間なので）。
window.masterMissingClock = {
  limitMs: 24 * 60 * 60 * 1000,
  // 段階の閾値（経過÷limit の割合）。★ 数字の残り時間は出さず、この段階だけを見せる。
  // ★ 文言は 2026-09-11（EX-072）に本置き。仮置きの「手掛かりが薄れつつある」「絶望的」は採らない——
  //   あれは現場を見た者の評価で、現場にいない記録係には書けない。書けるのは「事実」と「目の前にいる人の顔」だけ。
  // companionLine の {名前} は app.js 側で実名に置き換える（その者と最後に同じ遠征へ出ていた者。
  //   いなければ受付嬢＝window.masterReceptionist.name。将来 関係値ができたらそこで選び直す）。
  stages: [
    { upTo: 0.4, label: "消息を絶っている" },
    { upTo: 0.8, label: "消息を絶ってから、しばらく経つ", companionLine: "{名前}に焦りが見える" },
    { upTo: 1.0, label: "消息を絶ってから、だいぶ経つ", companionLine: "{名前}の表情は暗い" }
  ]
};

// 休み（ポモドーロの休憩。2026-12-09・P-054）。報告書を読み終えて閉じたとき、受付嬢が砂時計を返して始まる。
// ★ 値は仮（作者が見て決める）。ここ1か所で直せる。体験版の倍率は掛ける（素の値をここに置く＝遠征の所要時間と同じ流儀）。
window.masterRestTime = {
  durationMs: 5 * 60 * 1000
};
