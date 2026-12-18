// ★ Mock の道具（時間加速・時間帯／天候の切り替え・「特殊裁定」・Mock初期化・版の表示）は**既定では出さない**（2026-10-19・EX-158）。
//   外部のテスターに渡す版で、作者の検証用の道具が見えないようにする。URL に `?dev=1` を付けたときだけ出す。
//   ⚠️ 隠すだけでなく**効かせない**：保存に加速（`state.demoSpeed`）が残っていても、`?dev=1` なしでは等倍で動く。
const DEV_MODE = (() => {
  try { return new URLSearchParams(location.search).get("dev") === "1"; } catch (_) { return false; }
})();
if (DEV_MODE) document.querySelectorAll("[data-dev-only]").forEach((el) => { el.hidden = false; });
else document.title = "遠征ギルドログ";

// ★ アプリ風の枠（2026-12-08・P-045。形はすべて仮）。印（<html data-app-frame>）は index.html の先頭が ?app=1／?app=0 と端末の記憶から付ける。
//   ここは印を読むだけ。印が無いとき（既定）は、下の分かれ道を1つも通らない＝今までと同じ動き。CSS は style.css の末尾（html[data-app-frame] の下）。
const APP_FRAME = document.documentElement.hasAttribute("data-app-frame");

// ★ テスター用の凍結コピー（`/trial/` の下）は保存の鍵に `_trial` を足す（2026-10-19・EX-158【2】）。
//   同じオリジン（kaz6.github.io）で作者の版と並べて開いても、セーブが混ざらない・互いに壊さない。
//   ⚠️ 鍵は**パスから決める**ので、コピーは本体とバイト単位で同じ。`trial/` を作り直す手順は `scripts/make-trial.js`。
const STORAGE_SUFFIX = /\/trial\/[^/]*$/.test(location.pathname) ? "_trial" : "";
const STORAGE_KEY = "expeditionGuildLogMockV011" + STORAGE_SUFFIX;
// ── タイトル画面（2026-12-07・P-042。★ 見た目・文字はすべて仮＝作者未確認）──────────────────────────
//   ページを開いたときに一度だけ出す（ゲームの中から戻ってくる画面にはしない＝route にも足さない）。押すと今までの最初の画面（面接・ホーム）へ進む。
//   ★ 保存の有無は**起動時にここで1回だけ**読む（あとで読み直すと、タイトルの裏の保存で初回の人の文字が「つづきから」に化ける）。鍵があれば「つづきから」（面接の途中の保存も含む）。
//   ★ 飛ばし方（仮決め）：試験が `window.__skipTitle = true` を init script で入れる（リロードしても効く）。`?title=1` を付けると、その場合でも出す（タイトルの試験用）。?dev=1 では飛ばさない（作者は ?dev=1 を常用するので）。
const TITLE_HAS_SAVE = (() => {
  try { return localStorage.getItem(STORAGE_KEY) !== null; } catch (_) { return false; }
})();
let titleOpen = (() => {
  try {
    if (new URLSearchParams(location.search).get("title") === "1") return true;
    return window.__skipTitle !== true;
  } catch (_) { return true; }
})();
// ★ 手動セーブ＝「記録を綴じる」（2026-09-21・EX-141）。**オートセーブとは別のキー**に置く。
//   ★ 別にする理由：同じキーに入れると、世代不一致の初期化（`loadState`）と「Mock初期化」が
//     **綴じた記録ごと巻き添えにする**——戻りたい場面でまさに消える。
//     （2026-07-27 に `state.unlockedQuestIds` を却下した理由「state が増え、既存セーブの扱いを決める必要が出る」も同じ向き）
const BOUND_STORAGE_KEY = "expeditionGuildLogMockV011" + STORAGE_SUFFIX + "_bound";
// ★ 綴じた記録は**2冊まで**（裁定＝点1のC）。画面に出るのは常に最新の1冊で、
//   綴じるたびに前の1冊が裏へ下がる。★ **戻ると最新の1冊を使い切り、裏の1冊が表に出る**
//   （実装側の判断。そうしないと裏の1冊へ到達する経路が無く、枠が1つの案と同じになる）。
//   ⚠️ 代償は「綴じ忘れていれば遠くまで戻る」であって「詰む」ではない、という裁定を満たすための形。
const MAX_BOUND_BOOKS = 2;
const MOCK_VERSION = "v0.1.2"; // 表示専用（セーブ互換の判定には使わない）
// ★ 画面が読む絵は assets/web/ の表示用の版（WebP・縮小済み。元の大きい絵は assets/ にそのまま残す）。2026-12-07・P-041。
//   作り直しは `python3 tools/make-web-assets.py`。★ 戻すときは P-041 の PR を revert する（参照は拡張子も .webp に変えたので、この1行だけでは戻らない）。
const WEB_ASSET_DIR = "assets/web/";
// セーブデータの世代番号（体験版①・2026-07-26導入）。stateの破壊的変更時に+1する。
// モック段階の方針：不一致なら初期化（旧セーブは捨てる割り切り）。体験版を配布した後は
// 「捨てる」が使えなくなるので、その段階で個別の移行関数方式に見直すこと（DECISION_LOG参照）。
// 3: 負傷の持続と回復クールダウン（第3段階・2026-07-29）で adventurer.injury を追加。
// ★ 個別移行関数はまだ書かない（2026-07-29裁定）。ARCHITECTURE_PRINCIPLES が求めているのは
//   「バージョンフィールドを持つこと」で、それは既に満たしている。移行関数を書くのは可逆なので後でよい。
//   **発動条件：配布ビルドを作る前に必ず個別移行関数方式へ切り替える。** ここを飛ばさない。
const STATE_SCHEMA_VERSION = 3;
const MAX_PARTY_SIZE = 4;
// ★ 同時に出せる遠征の**本数に上限は無い**（2026-09-20・EX-139 で EX-138 の「2本まで」を撤回）。
//   ★ **可能だが推奨しない行動は縛らない**（`00_shared` の「ゲーム設計の根幹」1）。
//     少人数に割れば**疲労が重くなり失敗率が上がる**ので、不利は既に数値で表れている。
//   ★ 実質の上限は**人数**（1本につき1人以上・エルシーは単独不可）。
//   ⚠️ 禁止として残すのは「矛盾が出るもの」だけ——**同じ依頼の二重出撃**（初回の例外が2回効く）と
//     **捜索チェーンの重なり**（stage が二重に進む）。

// === 時間スケール（体験版②・2026-07-26／2026-07-28 に定義を data 側へ移設） ===
// 帯の定義はデータなので `data-time.js` が持つ。ここは参照するだけ（値は向こうが正）。
const REAL_MINUTES_PER_GAME_DAY = window.REAL_MINUTES_PER_GAME_DAY;
const MS_PER_REAL_MINUTE = window.MS_PER_REAL_MINUTE;
const QUEST_DURATION_BANDS = window.masterDurationBands;
const DEFAULT_DURATION_BAND = window.defaultDurationBand;

// 体験版モード（時間加速）。等倍＝本番の見え方、60倍＝人に見せる用、3600倍＝検証用。
// 加速中だけ「Mock用：即帰還」ボタンを出す（素の状態＝人に見せる状態にするため）。
const DEMO_SPEED_OPTIONS = [
  { value: 1, label: "等倍" },
  { value: 60, label: "60倍" },
  { value: 3600, label: "3600倍" }
];

// 依頼の所要時間（ゲーム内日数）。帯が未設定・未知なら短の最小へ落とす。
function getQuestDurationDays(quest) {
  const band = QUEST_DURATION_BANDS[quest?.durationBand] ?? QUEST_DURATION_BANDS[DEFAULT_DURATION_BAND];
  return band.days;
}

// 実時間（ms）は日数から導出する。ここに固定値を書かないこと。
function getQuestDurationMs(quest) {
  return getQuestDurationDays(quest) * REAL_MINUTES_PER_GAME_DAY * MS_PER_REAL_MINUTE;
}

// === 金（2026-09-23・EX-144） ===
// ★ 値は `data-money.js` が持つ（すべて仮置き。制作の最後に作者が調整する）。ここは参照するだけ。
// ★★ **金の出入りは報告書の生成（`generateReport`）の外で行う。** 報告書は三人称の記録で、
//   金はギルドの帳簿の話——混ぜると、金の仕様を動かすたびに報告書の対比較まで動く。
const MONEY_RULES = window.masterMoneyRules;

// 遠征費：所要時間の帯（近／短／中／長）で決まる固定額。★ プレイヤーは選べない。
//   依頼データの `money.fee` があればそちらが正（酒場＝酒樽の代金／掃除＝0）。
function questFee(quest) {
  if (typeof quest?.money?.fee === "number") return quest.money.fee;
  const band = QUEST_DURATION_BANDS[quest?.durationBand] ?? QUEST_DURATION_BANDS[DEFAULT_DURATION_BAND];
  return MONEY_RULES.feeByBandLabel[band?.label] ?? 0;
}

function questFeeLabel(quest) {
  return quest?.money?.feeLabel ?? "遠征費";
}

// 帳簿に1行つけて、所持金を動かす。★ 0円の出入りは帳簿に書かない（掃除のように費用の無い依頼で行が埋まらないように）。
const MONEY_LEDGER_KEEP = 8;
//   ★ 畳まれた画面の帳簿（P-011）のために、上限の無い全履歴 `moneyHistory`（古いものが先頭）にも同じ行を足す。
//     `ref`＝遠征の id（遠征費と報酬を同じ依頼の1行にまとめるため。借入・返済・買い出しは持たない）。
function moveMoney(amount, label, detail = null, ref = null, questId = null) {
  if (!Number.isFinite(amount) || amount === 0) return;
  state.money = (Number.isFinite(state.money) ? state.money : 0) + amount;
  if (!Array.isArray(state.moneyLedger)) state.moneyLedger = [];
  state.moneyLedger.unshift({ at: Date.now(), amount, label, detail, balance: state.money });
  state.moneyLedger.length = Math.min(state.moneyLedger.length, MONEY_LEDGER_KEEP);
  if (!Array.isArray(state.moneyHistory)) state.moneyHistory = [];
  state.moneyHistory.push({ amount, label, detail, ref, questId });
}

// ★ 所持金がマイナスになったら借りる。借りられなければ運営不能（2026-09-21 確定・設計ページ）。
//   - 運営不能の条件①：**借金中に**さらにマイナス
//   - 運営不能の条件②：**2回借り切ったあと**に再びマイナス（1回目を借りて返し、2回目を借りるまでは許す）
//   - 細則1：借入額＝赤字額＋余裕。★ **借りた直後の所持金は必ず正**（借りた直後に即運営不能、を起こさない）
//   ⚠️ ここは所持金が減ったときだけ呼ぶ（報酬や返済で呼ぶ理由は無い）。
function settleNegativeMoney() {
  if (state.gameOver || !(state.money < 0)) return;
  const debt = state.debt ?? (state.debt = { active: null, timesBorrowed: 0, reliefLeft: 0 });
  if (debt.active) {
    state.gameOver = { at: Date.now(), reason: "借金を返しきる前に、また赤字になった" };
    return;
  }
  if (debt.timesBorrowed >= MONEY_RULES.maxBorrowCount) {
    state.gameOver = { at: Date.now(), reason: "もう借りられないところで、また赤字になった" };
    return;
  }
  const amount = -state.money + MONEY_RULES.borrowMargin;
  debt.timesBorrowed += 1;
  debt.active = { borrowed: amount, remaining: amount };
  // ★ 救済の回数は借入のたびに元に戻る。前の残りは持ち越さない（2026-11-12・EX-173）
  debt.reliefLeft = MONEY_RULES.reliefPerBorrow;
  moveMoney(amount, "借入", `${debt.timesBorrowed}回目`);
  if (!Array.isArray(state.moneyEvents)) state.moneyEvents = [];
  state.moneyEvents.push({
    kind: "borrow",
    count: debt.timesBorrowed,
    amount,
    // ★ 2回目で受付嬢との会話イベント（「赤字で、次はなさそう」）
    text: debt.timesBorrowed >= MONEY_RULES.maxBorrowCount ? MONEY_RULES.texts.borrowSecond : MONEY_RULES.texts.borrowFirst
  });
}

// 報酬を受け取る。★ 借金があれば**報酬から天引き**する（細則2・自動）。
//   手動にすると、返し忘れたまま次のマイナスで運営不能＝知らなかったで終わる理不尽になる。
//   帳簿には「報酬」と「返済」を別の行でつける（天引きされたことが見えるように）。
function receiveReward(reward, detail, ref = null, questId = null) {
  if (!(reward > 0)) return;
  moveMoney(reward, "報酬", detail, ref, questId);
  const active = state.debt?.active;
  if (!active) return;
  const repay = Math.min(reward, active.remaining);
  active.remaining -= repay;
  moveMoney(-repay, "返済", active.remaining > 0 ? `残り ${active.remaining}` : "完済");
  if (active.remaining <= 0) state.debt.active = null;
}

// ★ 体験版の終わりの合図（2026-10-19・EX-158【3】の裁定＝1A・2a・3trial）。
//   【体験版のみ】`/trial/` のコピー（`STORAGE_SUFFIX` が `_trial`）でしか動かない。本体の画面には出ない＝製品版に外し忘れが残らない。
//   条件：「隊商護衛の報告書を開いた（結末は問わない）」∧「名前の封が1つ以上」がそろった瞬間（後に来たほうで）、ホームのカード1枚を1度だけ出す。読んだら消える。
//   ⚠️ 護衛の結末が fail でも条件に数える（失敗のあとは捜索チェーンへ続くが、この合図は「いまお見せできる記録」の締め）。遊び続けるのは縛らない。
//   ★ 文面は確定稿（2026-10-23。夕に「命名の直後」と「終わりの合図」の2つへ分けた）。
//     正本は Notion「オープニング面接の台本（確定稿・2026-10-23）」の末尾の節。配列の1要素＝台本の1段落（空行で区切られたまとまり）。
//     命名の直後の一言は FIRST_NAME_SEAL_PARAGRAPHS（本体でも出る）。
const IS_TRIAL_COPY = STORAGE_SUFFIX === "_trial";
const TRIAL_END_PARAGRAPHS = [
  ["さて、残念なことにいま歩める記録は、ここまでみたいです。"],
  ["また扉の音がしたら、お知らせしますね！"]
];

function trialEndReached() {
  const escortOpened = state.reports.some((report) => report.questId === "quest_caravan_escort" && report.opened);
  const named = Object.values(state.ecologyRecord ?? {}).some((entry) => entry && entry.nameConfirmedAt);
  return escortOpened && named;
}

function trialEndCardHtml() {
  if (!IS_TRIAL_COPY) return "";
  if (!state.trialEnd && trialEndReached()) {
    state.trialEnd = { at: Date.now(), read: false };
    saveState();
  }
  if (!state.trialEnd || state.trialEnd.read) return "";
  return `
    <section class="card money-event-card" data-trial-end="1">
      <div class="card-body reception">
        <div class="reception-portrait" aria-hidden="true"></div>
        <div>
          <p class="eyebrow">Guild Reception</p>
          <h3>受付嬢</h3>
          ${trialEndWindowHtml()}
        </div>
      </div>
    </section>`;
}

function trialEndWindowHtml() {
  const w = speechWindow("trialEnd", TRIAL_END_PARAGRAPHS.map((p) => p.map(escapeHtml)));
  return w.html + (w.last ? `
          <div class="button-row" style="margin-top: 12px;">
            <button class="secondary-button" onclick="dismissTrialEnd()">わかりました</button>
          </div>` : w.more);
}

// ★ 命名の直後の一言（2026-10-23・作者の確定稿）。**最初に名前の封をした瞬間に1度だけ**、命名の画面の上に受付嬢のカードで出す。
//   本体でも出す（命名は本編でも起きる）。`state.firstNameSeal = { name, at, read }` を保存し、リロードしても戻らない。
//   ⚠️ 立てるのは封の操作（confirmEcologyRecordName）の中だけ。読み込み時に既存の封から立てない
//     ——古いセーブで「いま名付けた」と言い出さないため。
function firstNameSealParagraphs(name) {
  return [
    ["すごいです！", `あなたがこの子の、「${name}」の名付け親になったんですよ！`],
    ["名付けとは不確かさ溢れる振る舞いを枠に詰めて安定させる神聖な——っと、新しい発見に少し興奮してしまいましたね。"]
  ];
}

function firstNameSealCardHtml(entryId) {
  const seal = state.firstNameSeal;
  if (!seal || seal.read) return "";
  const w = speechWindow("firstNameSeal",
    firstNameSealParagraphs(seal.name).map((p) => p.map(escapeHtml)),
    `openEcologyRecordEditor('${escapeJsArg(entryId)}')`);
  return `
    <section class="card money-event-card" data-first-name-seal="1">
      <div class="card-body reception">
        <div>
          <p class="eyebrow">Guild Reception</p>
          <h3>受付嬢</h3>
          ${w.html}
          ${w.last ? `
          <div class="button-row" style="margin-top: 12px;">
            <button class="secondary-button" onclick="dismissFirstNameSeal('${escapeJsArg(entryId)}')">わかりました</button>
          </div>` : w.more}
        </div>
      </div>
    </section>`;
}

function dismissFirstNameSeal(entryId) {
  if (state.firstNameSeal) state.firstNameSeal.read = true;
  saveState();
  openEcologyRecordEditor(entryId);
}

// ★ 生態目録は最初の生き物に出会うまで無い（2026-10-23・EX-163 段階3）。
//   「出会った」＝**生態目録の最初の枠が立ったとき**（読了の封で、observationNotes が null でない報告書＝掲示板が観察対象を出すのと同じ印）。
//   ⚠️ 帰還の時点（掲示板の印）にしない：枠は封のあとにしか無く、渡した本に書き込む先が無くなる。付箋の「報告書を読む」も先取りしてしまう。
//   見せる条件＝渡した印がある（古いセーブは読み込みで印が立つ）か、枠が1つでもある。
function isEcologyBookShown() {
  return Boolean(state.ecologyBook) || ecologyRecordEntries().length > 0;
}
// 白紙の本を渡す一言（文面は仮＝台本ページの「追補」。配列の1要素＝1段落）
const ECOLOGY_BOOK_PARAGRAPHS = [
  ["あ、新しい生き物ですね！こちらをお渡ししておきます。", "西の未踏地域の生態目録——と言っても、まだ白紙ですけど。", "あなたが埋めていくんです！"]
];
function ecologyBookCardHtml() {
  const book = state.ecologyBook;
  if (!book || book.read || book.legacy) return "";
  const w = speechWindow("ecologyBook", ECOLOGY_BOOK_PARAGRAPHS.map((p) => p.map(escapeHtml)));
  return `
    <section class="card reception-event-card" data-ecology-book="1">
      <div class="card-body reception">
        <div class="reception-portrait" aria-hidden="true"></div>
        <div>
          <p class="eyebrow">Guild Reception</p>
          <h3>受付嬢</h3>
          ${w.html}
          ${w.last ? `
          <div class="button-row" style="margin-top: 12px;">
            <button class="secondary-button" onclick="dismissEcologyBook()">わかりました</button>
          </div>` : w.more}
        </div>
      </div>
    </section>`;
}
function dismissEcologyBook() {
  if (state.ecologyBook) state.ecologyBook.read = true;
  saveState();
  render();
}

// ── 序盤の受付嬢の会話（2026-10-24・EX-164。文面は作者の確定稿＝台本ページ 401a8a5d… の「序盤の会話イベント：受付嬢」）──
// ★ それぞれ1度だけ、ホームに会話の窓で出す。`state.receptionTalks = { sixOpen, firstSix }`（各 { at, read }）。
//   ① sixOpen：酒場と掃除の両方を終え、6件が開いたとき（掲示板の解放と同じ判定 `isQuestUnlocked`）
//   ② firstSix：6件のどれかを初めて終えたとき。★ 段が「未達」でない報告書で数える（「達成おめでとう」「お金も入って」が
//     嘘にならないように。報酬の段と同じ表 `GROWTH_TIER_BY_RESULT`）。①を読んでから出す（2枚を重ねない）。
//   【主人公】＝プレイヤー名（無記名なら「記録員」）。「お金のため」を選んだ人にだけ一言足す（`state.player.motive`）。
// ★ 立てるのは描画の中（条件がそろった最初の描画）。古いセーブ（鍵が無い）は読み込みで null にしておき、
//   最初の描画で「条件がもう満たされている会話」を既読にする（言い出さない）。読み込みの中で判定しないのは、
//   判定に使う表（GROWTH_TIER_BY_RESULT など）がまだ評価されていないため。
const OPENING_FIRST_QUESTS = ["quest_tavern_errand", "quest_guild_cleanup"]; // 最初から並ぶ2件（2026-10-23）
const OPENING_SIX_QUESTS = (window.masterQuests ?? []).filter((q) =>
  Array.isArray(q.unlockedBy) && OPENING_FIRST_QUESTS.every((id) => q.unlockedBy.includes(id)));
const RECEPTION_TALKS = {
  sixOpen: {
    ready: (cleared) => OPENING_SIX_QUESTS.length > 0 && isQuestUnlocked(OPENING_SIX_QUESTS[0], cleared),
    paragraphs: (name) => [["改めて歓迎します！", `${name}さん！`, "まずは掲示板に貼られている依頼を選んで、冒険者さんを送り出しましょう！"]]
  },
  firstSix: {
    after: "sixOpen",
    ready: () => state.reports.some((r) => OPENING_SIX_QUESTS.some((q) => q.id === r.questId) && (GROWTH_TIER_BY_RESULT[r.result] ?? "full") !== "fail"),
    paragraphs: () => [
      [`初依頼の達成おめでとうございます！${state.player?.motive === "money" ? "お金も入って、懐も温まりましたね！" : ""}`],
      ["このように依頼をこなして、地域の皆さんの困りごとを解決するのがわたしたちのお仕事です！", "どんどん解決していきましょう！"]
    ]
  }
};
function receptionTalkName() {
  const name = (state.player?.name ?? "").trim();
  return name || INTERVIEW_UNNAMED;
}
// いま出す会話の id（無ければ null）。条件がそろったものはここで立てる。
function currentReceptionTalkId() {
  if (state.receptionTalks === null) markPassedReceptionTalks();
  const talks = state.receptionTalks ?? (state.receptionTalks = {});
  const cleared = getClearedQuestIds();
  let changed = false;
  for (const [id, talk] of Object.entries(RECEPTION_TALKS)) {
    if (!talks[id] && (!talk.after || talks[talk.after]?.read) && talk.ready(cleared)) {
      talks[id] = { at: Date.now(), read: false };
      changed = true;
    }
  }
  if (changed) saveState();
  return Object.keys(RECEPTION_TALKS).find((id) => talks[id] && !talks[id].read) ?? null;
}
// 古いセーブ（読み込みで null にした）：条件がもう満たされている会話は既読にする（新たに立てはしない）
function markPassedReceptionTalks() {
  const cleared = getClearedQuestIds();
  state.receptionTalks = {};
  for (const [id, talk] of Object.entries(RECEPTION_TALKS)) {
    if (talk.ready(cleared)) state.receptionTalks[id] = { at: null, read: true, legacy: true };
  }
  saveState();
}
function receptionTalkCardHtml() {
  if (!state.player?.interviewDone) return "";
  const id = currentReceptionTalkId();
  if (!id) return "";
  const w = speechWindow(`talk_${id}`, RECEPTION_TALKS[id].paragraphs(receptionTalkName()).map((p) => p.map(escapeHtml)));
  return `
    <section class="card reception-event-card" data-reception-talk="${escapeHtml(id)}">
      <div class="card-body reception">
        <div class="reception-portrait" aria-hidden="true"></div>
        <div>
          <p class="eyebrow">Guild Reception</p>
          <h3>受付嬢</h3>
          ${w.html}
          ${w.last ? `
          <div class="button-row" style="margin-top: 12px;">
            <button class="secondary-button" onclick="dismissReceptionTalk('${escapeJsArg(id)}')">わかりました</button>
          </div>` : w.more}
        </div>
      </div>
    </section>`;
}
function dismissReceptionTalk(id) {
  if (state.receptionTalks?.[id]) state.receptionTalks[id].read = true;
  saveState();
  render();
}

// ── 固有依頼の連鎖（相談 → 固有依頼 → 感謝。2026-10-24・EX-165）────────────────────
// ★ 文面と順番は data-bonds.js（台本の確定稿）。★ 文面の無い人（consult が null）で連鎖は止まる。
// ★ 始まる時機：受付嬢の②（初依頼の達成）を読んだあと、6件の依頼で「未達でない報告書」が
//   1＋startAfterSixCleared 通になったとき（②の1通＋さらに2通）。始まったら旗を立てる（1度だけ）。
// ★ 1人ぶん：相談（ホームの会話の窓で1度）→ 固有依頼（掲示板の6枠の外に「頼まれごと」）→
//   感謝（固有依頼の報告書に読了の封をしたとき、会話の窓で1度）。感謝を読んだら次の人へ。
// ★ 【主人公】＝プレイヤー名（無記名は「記録員」）。【鉄鍋】＝その人の呼び名（あだ名があればあだ名）。
//   会話は描画のたびに今の呼び名で差し込む。報告書は作った時点の呼び名で閉じる。
function bondChainEntries() {
  return window.masterBondChain?.chain ?? [];
}
function bondProgress(id) {
  const chain = state.bondChain ?? (state.bondChain = { started: false });
  return chain[id] ?? (chain[id] = {});
}
function nonFailOpeningSixReportCount() {
  return state.reports.filter((r) => OPENING_SIX_QUESTS.some((q) => q.id === r.questId)
    && (GROWTH_TIER_BY_RESULT[r.result] ?? "full") !== "fail").length;
}
function bondChainStarted() {
  const chain = state.bondChain ?? (state.bondChain = { started: false });
  if (chain.started) return true;
  const need = 1 + (window.masterBondChain?.startAfterSixCleared ?? 2);
  if (state.receptionTalks?.firstSix?.read && nonFailOpeningSixReportCount() >= need) {
    chain.started = true;
    saveState();
  }
  return chain.started;
}
// いま進行中の人（感謝まで読み終えていない最初の人）。文面が無ければ null（＝連鎖はそこで止まる）
// ★ 2人目からは、前の人の感謝を読んだあと「未達でない報告書」が nextConsultAfterReports 通届くまで待つ
//   （2026-10-30・EX-167。感謝の直後に続けて相談を出さない）。相談が一度出たら、もう待たない。
function currentBondEntry() {
  if (!bondChainStarted()) return null;
  let prev = null;
  for (const entry of bondChainEntries()) {
    if (!entry.consult) return null;
    const progress = bondProgress(entry.id);
    if (!progress.thanksRead) {
      if (prev && !progress.consultAt && !bondGapPassed(bondProgress(prev.id))) return null;
      return entry;
    }
    prev = entry;
  }
  return null;
}
// 前の人の感謝を読んだあとに届いた「未達でない報告書」が、間の数に達したか。
//   基準の時刻は感謝を読んだ時刻（thanksReadAt）。それを持たない古いセーブは封の時刻（thanksAt）で代える。
function bondGapPassed(prevProgress) {
  const since = prevProgress.thanksReadAt ?? prevProgress.thanksAt ?? 0;
  const need = window.masterBondChain?.nextConsultAfterReports ?? 1;
  const arrived = state.reports.filter((r) => (Date.parse(r.createdAt) || 0) > since
    && (GROWTH_TIER_BY_RESULT[r.result] ?? "full") !== "fail").length;
  return arrived >= need;
}
function bondEntryByQuest(questId) {
  return bondChainEntries().find((entry) => entry.questId && entry.questId === questId) ?? null;
}
function bondFill(text, entry) {
  const adv = entry.adventurerId ? getAdventurer(entry.adventurerId) : null;
  return text
    .replaceAll("【主人公】", receptionTalkName())
    .replaceAll(entry.nameToken ?? "【鉄鍋】", adv ? getDisplayName(adv) : "");
}
// 掲示板の「頼まれごと」（6枠の外に1枠）。相談を読んだあと、その依頼の報告書が届くまで出る。出ている間は下ろす。
function bondBoardQuest() {
  const entry = currentBondEntry();
  if (!entry || !bondProgress(entry.id).consultRead) return null;
  const quest = getQuest(entry.questId);
  if (!quest || isQuestOnExpedition(quest.id) || state.reports.some((r) => r.questId === quest.id)) return null;
  return quest;
}
// 会話のカード（相談・感謝）。話し手は今の呼び名。
// ★ 行は文字列か { by, text }（行ごとに話し手が付く。EX-171 のエルシー）。受付嬢の行は「受付嬢：」の札を付け
//   （面接の台本と同じ書式）、地の文は札なしで語りの見た目にする（speech-narration）。
function bondTalkLineHtml(line, entry) {
  if (typeof line === "string") return escapeHtml(bondFill(line, entry));
  const text = escapeHtml(bondFill(line.text, entry));
  return line.by === "地の文" ? `<span class="speech-narration">${text}</span>` : `${escapeHtml(line.by)}：${text}`;
}
function bondTalkCardHtml(entry, kind) {
  const talk = entry[kind];
  const w = speechWindow(`bond_${entry.id}_${kind}`, talk.paragraphs.map((p) => p.map((line) => bondTalkLineHtml(line, entry))));
  return `
    <section class="card reception-event-card" data-bond-talk="${escapeHtml(`${entry.id}:${kind}`)}">
      <div class="card-body">
        <div>
          <p class="eyebrow">${talk.speaker === "受付嬢" ? "Guild Reception" : "Guild Member"}</p>
          <h3>${escapeHtml(bondFill(talk.speaker, entry))}</h3>
          ${w.html}
          ${w.last ? `
          <div class="button-row" style="margin-top: 12px;">
            <button class="secondary-button" onclick="dismissBondTalk('${escapeJsArg(entry.id)}', '${kind}')">わかりました</button>
          </div>` : w.more}
        </div>
      </div>
    </section>`;
}
// ホームに出すもの：相談（未読）か感謝（封のあと・未読）
function bondHomeCardHtml() {
  if (!state.player?.interviewDone) return "";
  const entry = currentBondEntry();
  if (!entry) return "";
  const progress = bondProgress(entry.id);
  if (!progress.consultRead) {
    if (!progress.consultAt) { progress.consultAt = Date.now(); saveState(); }
    return bondTalkCardHtml(entry, "consult");
  }
  if (progress.thanksAt && !progress.thanksRead) return bondTalkCardHtml(entry, "thanks");
  return "";
}
// 報告書の画面に出す感謝（その固有依頼の報告書で、封のあと・未読のときだけ）
function bondThanksOnReportHtml(report) {
  const entry = bondEntryByQuest(report?.questId);
  if (!entry || !entry.thanks) return "";
  const progress = bondProgress(entry.id);
  return progress.thanksAt && !progress.thanksRead ? bondTalkCardHtml(entry, "thanks") : "";
}
function dismissBondTalk(id, kind) {
  const progress = bondProgress(id);
  if (kind === "consult") progress.consultRead = true;
  if (kind === "thanks") {
    progress.thanksRead = true;
    progress.thanksReadAt = Date.now(); // 次の人の相談までの間を数える基準（EX-167）
    // ★ 報酬のアビリティは感謝を読んだときに開く（EX-165 の追加）。報酬の金は 0 のまま
    const entry = bondChainEntries().find((e) => e.id === id);
    const ability = entry?.ability ? window.masterAbilities?.[entry.ability] : null;
    if (ability) {
      if (!state.abilities || typeof state.abilities !== "object") state.abilities = {};
      if (!state.abilities[entry.ability]) state.abilities[entry.ability] = { adventurerId: ability.adventurerId, at: Date.now() };
    }
    // ★ 生態目録に頁を足す報酬（EX-171【2】。エルネの「名前の無い草」）
    if (entry) addBondEcologyPage(entry);
  }
  saveState();
  render();
}

// 固有依頼の感謝で生態目録に頁を足す（2026-10-31・EX-171【2】。中身は data-bonds.js の masterBondEcologyPages）。
// ★ 1度だけ（bondChain[id].ecologyPageId に控える）。頁は出会って立つ枠と同じ形で、分類も軸も空（埋めるのはプレイヤー）。
//   本人の写しは「冒険者の証言」（S）に1件だけ入れる（報告メモと同じ形。名前は足した時点の呼び名で閉じる）。
// ★ 生態目録がまだ開いていなければ、ここで開く（目録が開くのは、最初の生き物に出会ったときか、この感謝のときの、早いほう）。
//   このときは白紙の本を渡す一言（「まだ白紙ですけど」）を出さない。頁がもう1つある＝白紙ではないため（実装側の判断）。
//   ★ 頁があると、のちに最初の生き物に出会っても一言は出ない（stampReport は「最初の枠が立った瞬間」にだけ出す）。
function addBondEcologyPage(entry) {
  const page = entry.ecologyPage ? window.masterBondEcologyPages?.[entry.ecologyPage] : null;
  if (!page) return null;
  const progress = bondProgress(entry.id);
  if (progress.ecologyPageId && getEcologyRecordEntry(progress.ecologyPageId)) return getEcologyRecordEntry(progress.ecologyPageId);
  if (!state.ecologyRecord || typeof state.ecologyRecord !== "object") state.ecologyRecord = {};
  const opened = isEcologyBookShown();
  const id = nextEcologyRecordId();
  state.ecologyRecord[id] = {
    id,
    target: page.target,
    name: null,
    nameDraft: "",
    nameConfirmedAt: null,
    area: page.area || "",
    category: "",
    confirmed: [],
    guess: "",
    nextCheck: "",
    legacy: ""
  };
  progress.ecologyPageId = id;
  if (page.testimony) {
    const adv = entry.adventurerId ? getAdventurer(entry.adventurerId) : null;
    const quest = entry.questId ? getQuest(entry.questId) : null;
    if (!Array.isArray(state.reportMemos)) state.reportMemos = [];
    state.reportMemos.push({
      id: `memo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      reportId: null,
      createdAt: new Date().toISOString(),
      questId: entry.questId ?? null,
      questTitle: quest?.title ?? "",
      targetName: page.target,
      adventurerId: entry.adventurerId ?? null,
      adventurerName: adv ? getDisplayName(adv) : "",
      text: page.testimony
    });
  }
  if (!opened && !state.ecologyBook) state.ecologyBook = { at: Date.now(), read: true, viaBond: entry.id };
  return state.ecologyRecord[id];
}
// 読み込みの手当て：感謝を読んだのに頁が無いセーブ（この報酬を足す前に読んだ回）へ足す。何度走らせても増えない
function backfillBondEcologyPages() {
  bondChainEntries().forEach((entry) => {
    if (entry.ecologyPage && state.bondChain?.[entry.id]?.thanksRead) addBondEcologyPage(entry);
  });
}
// 読み込みの手当て：感謝を読んだのにアビリティが無いセーブ（そのアビリティを足す前に感謝を読んだ回）へ開く（EX-171【3】）
function backfillBondAbilities() {
  bondChainEntries().forEach((entry) => {
    const ability = entry.ability ? window.masterAbilities?.[entry.ability] : null;
    if (!ability || !state.bondChain?.[entry.id]?.thanksRead) return;
    if (!state.abilities || typeof state.abilities !== "object") state.abilities = {};
    if (!state.abilities[entry.ability]) state.abilities[entry.ability] = { adventurerId: ability.adventurerId, at: Date.now() };
  });
}

// ── アビリティ（固有依頼の報酬。EX-165 の追加）──────────────────────────────
// ★ 持っているかは state.abilities。出発のときに、編成に持ち主がいるものだけ遠征へ写す（abilities）。
//   報告書の生成は遠征に写した分だけを読む（過去の記録も今の state も読まない＝PR #150 と EX-138 の流儀）。
function ownedAbilityIds(adventurerId) {
  const owned = state.abilities && typeof state.abilities === "object" ? state.abilities : {};
  return Object.keys(owned).filter((id) => window.masterAbilities?.[id] && owned[id]?.adventurerId === adventurerId);
}
function partyAbilityIds(adventurerIds) {
  return adventurerIds.flatMap((id) => ownedAbilityIds(id));
}
// 依頼の場所が近場か遠出か（場所のタグ masterPlaces を引く。2026-10-25・EX-165 の追加2・改）。タグが無ければ null
function questReach(quest) {
  return window.masterPlaces?.[quest?.place] ?? null;
}
// 冬越えの粥：場所が「遠出」の依頼で、持ち主が編成にいて、出発のときに持っていた回だけ効く。
//   ★ 何に効くかは呼ぶ側が決める：工程の依頼（resolveFieldwork・隊商捜索）は疲労を軽く（scale）、
//     戦闘の依頼（隊商の護衛）は撤退の閾値を一律で上げる（retreatShift。2026-10-25・作者の決定）。
//   ★ 行（line）は休みの場面がある報告書でだけ使う（工程の依頼）。隊商の護衛では使わない。
//   効くなら { scale, retreatShift, line }、効かなければ null。行は出発の種で選ぶ（報告書の乱数を引かない）。
function winterPorridgeFor(quest, party, expedition) {
  const ability = window.masterAbilities?.winter_porridge;
  if (!ability || questReach(quest) !== "遠出") return null;
  if (!Array.isArray(expedition?.abilities) || !expedition.abilities.includes("winter_porridge")) return null;
  const owner = party.find((adv) => adv.id === ability.adventurerId);
  if (!owner) return null;
  const lines = ability.lines ?? [];
  const pick = lines.length > 0 ? lines[Math.abs(expedition.seed ?? 0) % lines.length] : null;
  return {
    scale: ability.fatigueStepScale ?? 1,
    retreatShift: ability.retreatThresholdShift ?? 0,
    line: pick ? pick.replaceAll("【鉄鍋】", getDisplayName(owner)) : null
  };
}
// そばにいる（エルシー。EX-171【3】）：エルシーが編成にいて、出発のときに持っていて、少人数（4人未満）で出た回だけ効く。
//   ★ 効くのは工程の依頼（近場・遠出とも）。疲れの上乗せ（少人数の分）にだけ掛ける。
//   ★ 行（line）は休みの場面がある報告書だけ＝冬越えの粥と同じく「遠出」の工程の依頼。近場では効くが行は出さない。
//   人がひとりなら「一人ずつ」と書かず、その人の呼び名で書く。効くなら { extraScale, line }、効かなければ null
function besideYouFor(quest, party, expedition) {
  const ability = window.masterAbilities?.beside_you;
  if (!ability || party.length >= MAX_PARTY_SIZE) return null;
  if (!Array.isArray(expedition?.abilities) || !expedition.abilities.includes("beside_you")) return null;
  const owner = party.find((adv) => adv.id === ability.adventurerId);
  if (!owner) return null;
  let line = null;
  if (questReach(quest) === "遠出") {
    const humans = humanMembers(party);
    line = (humans.length === 1 ? ability.pairLine.replaceAll("【相手】", getDisplayName(humans[0])) : ability.line)
      .replaceAll("【エルシー】", getDisplayName(owner));
  }
  return { extraScale: ability.smallPartyExtraScale ?? 1, line };
}
function adventurerAbilitiesHtml(adventurer) {
  const names = ownedAbilityIds(adventurer.id).map((id) => window.masterAbilities[id].name);
  if (names.length === 0) return "";
  return `
    <section class="adventurer-detail-section" data-abilities>
      <p class="meta-label">アビリティ</p>
      <p>${names.map(escapeHtml).join("・")}</p>
    </section>`;
}

// 名簿の詳細の「願い」（2026-10-30・EX-167）。解禁前は「願い：＊＊＊」、解禁後は本人の望み（data-bonds.js の masterWishes）。
// ★ 解禁は、その人の固有依頼の感謝を読んだとき。state は増やさず連鎖の thanksRead から導く
//   （感謝を既に読んだ古いセーブでも、読み込んだ時点で開いている）。
function wishUnlocked(adventurerId) {
  const entry = bondChainEntries().find((e) => e.adventurerId === adventurerId);
  return entry ? state.bondChain?.[entry.id]?.thanksRead === true : false;
}
function adventurerWishHtml(adventurer) {
  const text = window.masterWishes?.[adventurer.id];
  const open = typeof text === "string" && wishUnlocked(adventurer.id);
  return `
    <section class="adventurer-detail-section" data-wish="${open ? "open" : "closed"}">
      <p>願い：${open ? escapeHtml(text) : "＊＊＊"}</p>
    </section>`;
}

function dismissTrialEnd() {
  if (state.trialEnd) state.trialEnd.read = true;
  saveState();
  render();
}

function dismissMoneyEvent() {
  if (Array.isArray(state.moneyEvents)) state.moneyEvents.shift();
  saveState();
  render();
}

// 報酬：遠征費 × 結末の段の倍率（完遂 ×2／部分 ×1.2／未達 0）。
//   ★ 段は成長と同じ表（`GROWTH_TIER_BY_RESULT`＝依頼データの outcomes から作る）を引く。
//     結末と段の対応を2か所で持たない（2026-08-01 の方針）。
//   依頼データの `money.reward` があればそちらが正（固定額）。
function questReward(quest, result, fee) {
  if (typeof quest?.money?.reward === "number") return quest.money.reward;
  const tier = GROWTH_TIER_BY_RESULT[result] ?? "fail";
  return Math.round(fee * (MONEY_RULES.rewardMultiplierByTier[tier] ?? 0));
}

// === 在庫と買い出し（2026-09-23・EX-144） ===
// ★ 支給品は**ギルドの買い物として購入し、在庫を持つ**。出撃時は在庫から持たせるだけ（★ その画面に金額を出さない）。
//   節約したければ買い物の段階でする（設計ページ）。★ 在庫は最初は空——**隊商護衛をクリアして買い出しが開くまで、
//   支給品は持たせられない**（CURRENT_SPEC 2026-07-25「隊商護衛達成までは支給品をつけられません」）。
//   【体験版のみ】解禁を隊商護衛のあとに置くのは体験版の制限（製品版では図書館のイベント後の予定）。製品版で変えるときはここと `data-items.js` の `unlockedBy`・買い出しクエストの `unlockedBy`。
// ★ 上限は**ギルドの持ち物の総数**で数える（棚にある分＋遠征に持ち出している分）。
//   持ち出した分で棚が空いたように見えると、買い足して上限を越えられてしまう。
const STOCK_LIMIT = MONEY_RULES.stockLimit;

function stockCount(itemId) {
  return Math.max(0, Math.floor(Number(state.stock?.[itemId]) || 0));
}

function addStock(itemId, n) {
  if (!state.stock || typeof state.stock !== "object") state.stock = {};
  const next = stockCount(itemId) + n;
  if (next > 0) state.stock[itemId] = next; else delete state.stock[itemId];
}

function stockOwnedTotal() {
  const shelf = Object.keys(state.stock ?? {}).reduce((sum, id) => sum + stockCount(id), 0);
  const out = getExpeditions().reduce((sum, e) => sum + (e.stockDrawn ? stockDrawnItemIds(e).length : 0), 0);
  return shelf + out;
}

function normalizeStock(raw) {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(Object.entries(raw)
    .map(([id, n]) => [id, Math.max(0, Math.floor(Number(n) || 0))])
    // ★ 個人の品（観察記録票）は棚に置かない（ギルドに無限にある。2026-09-23・EX-144 裁定）
    .filter(([id, n]) => n > 0 && getItem(id) && !getItem(id).personal));
}

// 遠征が棚から持ち出した品。★ 共有の荷だけ（記録票は棚から出していない）。
//   `sharedItemIds` を持たない遠征（共有の実装より前に出発した回）は、持ち物全体から記録票を除いて数える。
function stockDrawnItemIds(expedition) {
  if (Array.isArray(expedition.sharedItemIds)) return expedition.sharedItemIds;
  return getAllItemIds(expedition.adventurerItemIds ?? {}).filter((id) => !getItem(id)?.personal);
}

// === 共有の荷と個人の記録票（2026-09-23・EX-144 裁定A） ===
// ★ 支給品は**遠征ごとにパーティへ渡す**（誰に持たせるかは選ばない）。持てる量は**メンバーのスロットの合計**。
// ★ **観察記録票だけは個人**に持たせる（誰に書かせるかを選ぶ）。持たせた人のスロットを1つ埋めるので、
//   記録票を持たせるほど共有の荷が減る（「誰に書かせるか」と「何を持っていくか」が同じ枠で天秤にかかる）。
// ★ スロットは全員2で固定（犬も数える）。★ **装身具の `capacity` のぶん荷が増える**（2026-09-23・EX-145）——
//   エルシーのハーネス（支給品を背負って運べる）が、設計ページの「パーティの荷が増える」として効く。値は仮置き（データ側）。
const ITEM_SLOTS_PER_MEMBER = 2;
const OBS_SHEET_ID = "item_obs_sheet";

function partyItemCapacity(advIds, obsHolderIds = []) {
  const members = (advIds ?? []).filter((id) => getAdventurer(id));
  const sheets = (obsHolderIds ?? []).filter((id) => members.includes(id)).length;
  const carried = members.reduce((sum, id) => sum + Math.max(0, Number(getAdventurer(id)?.accessory?.capacity) || 0), 0);
  return Math.max(0, members.length * ITEM_SLOTS_PER_MEMBER + carried - sheets);
}

// 選んでいる共有の荷のうち、その品の数（棚の残りから引いて見せるため）
function selectedItemCount(itemId) {
  return selectedSharedItems.filter((id) => id === itemId).length;
}

// 個人の品（記録票）が持たせられるか。★ 解禁の時期は変えない（体験版＝隊商護衛のあと）
// 【体験版のみ】解禁が隊商護衛のあとなのは体験版の制限。製品版では図書館のイベント後の予定（`data-items.js` の `unlockedBy`）。
function isPersonalItemUnlocked(item) {
  return Boolean(item?.personal) && (!item.unlockedBy || getClearedQuestIds().has(item.unlockedBy));
}

// 記録票を持てるのは人間だけ（★ 犬は書かない）
function canHoldObsSheet(adv) {
  return Boolean(adv) && isHumanAdventurer(adv) && isPersonalItemUnlocked(getItem(OBS_SHEET_ID));
}

// 道具の行為の語（data-vocab.js の items）。★ 対象（What）は見ない（2026-09-11 の却下どおり）
function itemVocabActs(itemId) {
  const entries = window.masterVocab?.items?.[itemId];
  return Array.isArray(entries) ? [...new Set(entries.flatMap((e) => e.acts ?? []))] : [];
}

// ★ 共有した支給品の使い手（2026-09-23・EX-144 裁定A）。**EX-074 の担い手の規則を、その場面の育成値で当てる**：
//   語で絞る（0人なら人間全員・犬は使わない）→ 育成値が最大 → 同じなら編成順（比較は `>` なので先の者が残る）。
//   ★ 場面＝その遠征の依頼。育成値は工程エンジンと同じジャンルの表（`growthStatsForCategory`）から引く。
//   ★ 戦闘の手当ては別の場面（育成値＝支援）なので、`simulateBattle` の中で同じ規則を当て直している。
function sharedItemUser(itemId, party, quest) {
  const humans = party.filter(isHumanAdventurer);
  if (humans.length === 0) return null;
  const acts = itemVocabActs(itemId);
  const spoken = acts.length > 0 ? humans.filter((adv) => hasVocabAct(adv, acts)) : [];
  const candidates = spoken.length > 0 ? spoken : humans;
  const keys = growthStatsForCategory(quest?.category);
  const score = (adv) => Math.max(0, ...keys.map((k) => Number(adv.stats?.[k]) || 0));
  let best = null;
  candidates.forEach((adv) => { if (!best || score(adv) > score(best)) best = adv; });
  return best;
}

// 出発時の支給品を確定する（2026-09-23・EX-145）。★ **出発（`startExpedition`）と対比較（`tools/sweep.js`）が同じこの関数を通る**。
//   ① 記録票は人間だけ ② 共有の荷を容量（`partyItemCapacity`）で後ろから切る ③ 使い手へ振り分ける。
//   ⚠️ 解禁（隊商護衛のあと）と棚の在庫は**選ぶ側**（画面と `startExpedition`）で見る。ここは報告書に渡す形を作るだけ。
function planExpeditionSupplies(party, quest, sharedItemIds, obsHolderIds) {
  const advIds = party.map((a) => a.id);
  const obs = (obsHolderIds ?? []).filter((id) => advIds.includes(id) && isHumanAdventurer(getAdventurer(id)));
  const shared = (sharedItemIds ?? []).filter((id) => getItem(id) && !getItem(id).personal)
    .slice(0, partyItemCapacity(advIds, obs));
  return { shared, obsHolders: obs, itemMap: buildExpeditionItemMap(party, quest, shared, obs) };
}

// 出発時に、共有の荷を使い手ごとの持ち物（`adventurerItemIds`）へ振り分ける。記録票は持たせた人へ。
//   ★ 報告書の生成は今までどおり「持っている人＝使う人」として読むので、生成側は変えなくてよい。
function buildExpeditionItemMap(party, quest, sharedItemIds, obsHolderIds) {
  const map = {};
  const push = (advId, itemId) => { (map[advId] ??= []).push(itemId); };
  sharedItemIds.forEach((itemId) => {
    const user = sharedItemUser(itemId, party, quest);
    if (user) push(user.id, itemId);
  });
  obsHolderIds.forEach((advId) => { if (party.some((a) => a.id === advId)) push(advId, OBS_SHEET_ID); });
  return map;
}

// ★ 運営不能の直前（2026-11-12・EX-173 で作者が確定。2026-11-23・P-008 で作者の裁定1（A）により改めた）＝
//   **「もう借りられない（借金中、または借入を2回使い切った）」かつ「所持金が掲示板の一番安い依頼の遠征費にも届かない」とき**。
//   ★ 借金中でも、所持金が一番安い（稼げる）依頼の遠征費に届くなら直前ではない＝救済を出さない（旧：借金中は無条件に直前）。
//   ★ 固定の金額は置かない。掲示板にある依頼の遠征費で判定する。
//   ★ 「一番安い依頼」には救済そのものと固有依頼（頼まれごと）を数えない。費用0の依頼（ギルドの掃除）も数えない
//     ——費用0は「届かない」が起きないので、数えると2回使い切ったあとは直前が二度と来なくなる。
//   ★ 報酬の出ない依頼（買い出し・酒場の酒樽）も数えない（2026-11-23・P-004。数え方は `cheapestBoardFee` の1か所）。
//   ⚠️ 旧定義（2026-09-22 の書き直し）は「借金中、または借金2回を使い切った状態」。完済しても救済が先頭に居座った。
//   `boardQuests` は救済を入れる前の掲示板（省けばいまの掲示板から引く）。
function isOnBrinkOfClosing(boardQuests) {
  if (state.gameOver) return false;
  const debt = state.debt ?? {};
  // 「もう借りられない」＝借金中（借金は同時に1つまで）、または借入を2回使い切った。どちらでもなければ直前ではない
  if (!debt.active && (debt.timesBorrowed ?? 0) < MONEY_RULES.maxBorrowCount) return false;
  const cheapest = cheapestBoardFee(boardQuests);
  // ⚠️ 費用のかかる依頼が1つも無いなら、届かない相手が無い＝直前ではない（借金中も同じ。2026-11-23・P-008）
  if (cheapest === null) return false;
  return (Number.isFinite(state.money) ? state.money : 0) < cheapest;
}

// 報酬の出ない依頼＝依頼データの `money.reward` が固定で 0（買い出し・酒場の酒樽・掃除・固有依頼）。
//   ★ `reward` を持たない依頼は「遠征費 × 結末の段の倍率」（`questReward`）で払う側＝報酬の出る依頼として数える。
//   （仮決め・2026-11-23・P-004：結末しだいで0になる未達があっても、完遂・部分では払うので「出ない依頼」には数えない）
function isRewardlessQuest(quest) {
  return typeof quest?.money?.reward === "number" && quest.money.reward <= 0;
}

// 掲示板の一番安い遠征費（救済・固有依頼・費用0の依頼・報酬の出ない依頼は数えない）。無ければ null。
//   ★ 「運営不能の直前」と「行き止まり」で**同じ数え方**を使うために切り出した（2026-11-23・P-003）。数え方はここ1か所。
//   ★ 報酬の出ない依頼（買い出し・酒樽）を数えない（2026-11-23・P-004。作者が「数えません」と決めた）。
//     出しても所持金が増えない依頼に払えるだけでは、立て直せない。
function cheapestBoardFee(boardQuests) {
  const board = boardQuests ?? buildBoardQuests(getClearedQuestIds(), state.reports, { withRelief: false });
  const fees = board.filter(isBoardEarner).map(questFee).filter((fee) => fee > 0);
  return fees.length === 0 ? null : Math.min(...fees);
}

// 稼げる依頼＝救済でも固有依頼でもなく、報酬が出る依頼（費用0は数えない＝`cheapestBoardFee` の `fee > 0` で外す）。
//   ★ 「一番安い依頼」の数え方（`cheapestBoardFee`）と「掲示板に稼げる依頼を必ず1つ」（`buildBoardQuests`・2026-11-23・P-009）が
//     **同じ答えを使う**ための切り出し。数え方の定義はここ1か所（P-004 で決めたとおり）。
function isBoardEarner(quest) {
  return !quest.relief && !quest.bond && !isRewardlessQuest(quest) && questFee(quest) > 0;
}

// ★ 行き止まり（2026-11-23・P-003。作者が「畳ませます」と決めた）＝次の全部を満たすとき：
//   借入を2回使い切った／借金中ではない／救済の残りが0／所持金が掲示板の一番安い依頼の遠征費に届かない。
//   ★ 遠征に出ている者が1人でもいる間は畳まない（帰れば報酬で届くかもしれない）。
//   ⚠️ 「一番安い依頼」の数え方は `isOnBrinkOfClosing` と同じ（`cheapestBoardFee`。報酬の出ない依頼は数えない＝2026-11-23・P-004）。
function isDeadEnd() {
  if (state.gameOver) return false;
  const debt = state.debt ?? {};
  if (debt.active) return false;
  if ((debt.timesBorrowed ?? 0) < MONEY_RULES.maxBorrowCount) return false;
  if (reliefLeft() > 0) return false;
  if (hasExpeditions()) return false;
  const cheapest = cheapestBoardFee();
  if (cheapest === null) return false;
  return (Number.isFinite(state.money) ? state.money : 0) < cheapest;
}

// 行き止まりなら運営不能にする。畳んだら true（保存は呼び出し側）。
//   呼ぶ所は2つ：遠征から帰って金の出入りが済んだあと（`completeExpeditionIfDue`・`abortExpeditionWithoutQuest`）と、
//   セーブを読み込んだとき（起動・綴じた記録へ戻る）。`deadEnd` の印は運営不能の画面の地の文を選ぶのに使う。
const DEAD_END_REASON = "もう借りられず、どの依頼にも出せなくなった";
function settleDeadEnd() {
  if (!isDeadEnd()) return false;
  state.gameOver = { at: Date.now(), reason: DEAD_END_REASON, deadEnd: true };
  return true;
}

// 救済の残りの回数（今の借入の分）。★ 画面には何も出さない（数字も、受付嬢の一言も。2026-11-23 作者の裁定：「何も出さない」）
function reliefLeft() {
  return Math.max(0, Number(state.debt?.reliefLeft) || 0);
}

function isShoppingQuest(quest) {
  return Boolean(quest?.shopping);
}

// 買い出しを終えた回数（★ 手ぶらで戻った回は数えない）。買える品の段が開く条件に使う（仮）。
function shoppingTripCount() {
  return state.reports.filter((r) => isShoppingQuest(getQuest(r.questId)) && GROWTH_TIER_BY_RESULT[r.result] !== "fail").length;
}

// 買い出しで並ぶ品（★ 最初から全部並べない。段は data-items.js の `shopTier`、開く条件は data-money.js）
function shopItems() {
  const trips = shoppingTripCount();
  return state.items.filter((item) => {
    if (item.personal) return false; // ★ 記録票は買わない（ギルドに無限にある）
    const need = MONEY_RULES.shopTierAfterTrips?.[item.shopTier];
    return item.shopTier != null && need != null && trips >= need;
  });
}

// 値引き：パーティで一番「交渉」の高い者の値に応じて、最大2割引き。★ 犬は交渉しない（人間だけを見る）
function shoppingDiscount(party) {
  const best = Math.max(0, ...party.filter(isHumanAdventurer).map((a) => Number(a.stats?.negotiation) || 0));
  const ratio = Math.min(1, best / MONEY_RULES.shoppingDiscountFullAt);
  return MONEY_RULES.shoppingDiscountMax * ratio;
}

function shoppingUnitPrice(party) {
  return Math.round(MONEY_RULES.itemPrice * (1 - shoppingDiscount(party)));
}

// 買い出しから帰ったら、書き付けの品を買って棚へ入れる。★ 代金は**このとき**払う（値引きは店で決まる）。
//   ⚠️ 上限に届いたら、残りは買わない（払わない）。★ 手ぶらで戻った回は何も買わない。
//   払って赤字になったら、出発と同じく借金の判定を通す（「可能だが推奨しない行動は縛らない」）。
function settleShopping(expedition, report) {
  const list = Array.isArray(expedition.shoppingList) ? expedition.shoppingList : [];
  if (!isShoppingQuest(getQuest(expedition.questId))) return;
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean);
  const unitPrice = shoppingUnitPrice(party);
  const bought = [];
  const skipped = [];
  if (GROWTH_TIER_BY_RESULT[report.result] !== "fail") {
    list.forEach((itemId) => {
      if (!getItem(itemId) || stockOwnedTotal() >= STOCK_LIMIT) { skipped.push(itemId); return; }
      addStock(itemId, 1);
      bought.push(itemId);
    });
  }
  report.money.shopping = { bought, skipped, unitPrice, asked: list.length };
  if (bought.length === 0) return;
  const names = bought.map((id) => getItem(id)?.name).filter(Boolean).join("・");
  moveMoney(-unitPrice * bought.length, "買い出し", skipped.length ? `${names}／棚がいっぱいで${skipped.length}つ買えず` : names);
  settleNegativeMoney();
}

// 遠征から帰ったら、持ち出した支給品を棚へ戻す。★ **使った消耗品だけは戻らない**（1回使えば1つ減る）。
//   ⚠️ 「使った」は報告書に実際に出た支給品（`usedItemIds`）で見る。それを持たない経路では**消耗しない**側に倒す
//     （持たせ損にしない＝「支給品を削れば得」を作らない。設計ページ「裸で送り出すのが最適解にしない」）。
//   ⚠️ 在庫の実装より前に出発した遠征（`stockDrawn` が無い）は、棚から出していないので戻さない。
function returnItemsToStock(expedition, report) {
  if (!expedition.stockDrawn) return;
  const used = new Set(Array.isArray(report.usedItemIds) ? report.usedItemIds : []);
  const consumed = [];
  // ★ 記録票は棚から出していないので戻さない（消耗もしない＝毎回持たせられる）
  stockDrawnItemIds(expedition).forEach((itemId) => {
    if (getItem(itemId)?.consumable && used.has(itemId) && !consumed.includes(itemId)) {
      consumed.push(itemId);
      return;
    }
    addStock(itemId, 1);
  });
  report.money.consumed = consumed;
}

function getDemoSpeed() {
  if (!DEV_MODE) return 1; // ★ ?dev=1 なしでは常に等倍（保存に加速が残っていても効かせない。EX-158）
  const saved = state?.demoSpeed;
  return DEMO_SPEED_OPTIONS.some((option) => option.value === saved) ? saved : 1;
}

function setDemoSpeed(value) {
  state.demoSpeed = value;
  saveState();
  render();
}

function formatRealDuration(ms) {
  if (ms < 60000) return `${Math.max(1, Math.round(ms / 1000))}秒`;
  const minutes = Math.round(ms / 60000);
  return minutes < 60 ? `${minutes}分` : `${Math.round((minutes / 60) * 10) / 10}時間`;
}

// 所要時間の表示（掲示板のカードと出発確認）。★ **実時間だけを出す**（2026-09-18・EX-134）。
// ★ **一次情報として持つことと、画面に出すことは別。** ゲーム内日数は正本として持ち続けるが
//   （`getQuestDurationDays` ／ 暦の加算はこれを読む）、**画面には出さない**。
//   依頼を選ぶときに効くのは実時間だけで、ゲーム内時間は判断の役に立っていない
//   （2026-07-27 の「今どれくらい時間があるかで依頼を選べる」も実時間の話）。
// ⚠️ 旧実装は「8分（実20秒）」の形で両方出していた。EX-133 で最初のクエストだけ例外にしたが、
//   **例外が1件だけ残ると画面から理由が読めない**ので、EX-134 で全依頼を実時間のみに揃えた。
function formatQuestDuration(quest) {
  const base = formatRealDuration(getQuestDurationMs(quest));
  const speed = getDemoSpeed();
  if (speed === 1) return base;
  return `${base} ／ 加速中：約${formatRealDuration(getQuestDurationMs(quest) / speed)}`;
}

const app = document.getElementById("app");
// ── 重ね窓（2026-12-03・P-033。★ 窓の大きさ・閉じ方・出し方は仮＝作者未確認）──────────────────────────
//   部屋の絵がメイン画面。ホーム以外の画面（掲示板・名簿・報告メモ・生態目録・帳簿・報告書の一覧＝書類の山（P-049）・報告書・帰還報告）は、部屋の上に重ねる窓の中に描く。
//   ★ 窓（#screenOverlay／#screenBody）は #app の外に置く。ホームは1秒ごとに描き直され、#app の中の roomView 以外は外されるため。
//   ★ 各画面の描画は `screenHost()` に書く（窓が開いていれば #screenBody・開いていなければ #app）。画面の中身・route・setRoute の使い方は変えない。
//   ★ 窓が開いているあいだ、下のホームは部屋だけを残す（renderHome の先頭）。ホームの下の札・カード類を二重に持たない。閉じるとホームの全体が戻る。
//   閉じる：右上の × ／ 窓の外（暗い所）／ Esc。どれも setRoute("home")。
const OVERLAY_ROUTES = ["quests", "adventurers", "observations", "ecology", "ledger", "reports", "report", "result", "menu", "notices", "expeditions"]; // expeditions＝遠征中の画面（P-058。入口は部屋の砂時計。ホームの部屋の下にあった遠征中のカードをそのまま移した）／menu＝システムメニュー（P-035。P-038 から入口は部屋のペン）／reports＝届いた報告書の一覧（P-049。入口は部屋の書類の山。ホームの報告書棚の欄の中身をそのまま移した）
const screenOverlayEl = document.getElementById("screenOverlay");
const screenBodyEl = document.getElementById("screenBody");
function screenOverlayOpen() { return OVERLAY_ROUTES.includes(route); }
function screenHost() { return screenOverlayOpen() ? screenBodyEl : app; }
// 2026-12-05・P-038：画面上の帯（✦・題・記録員バッジ）を消した。画面の題（viewTitle）も、バッジ（recorderBadge）も、Mock初期化のボタンも画面には無い。
//   バッジの入口は部屋のペン（→システムメニュー）。Mock初期化は ?dev=1 のホームの下の道具の並び（resetMockData）。

// 成長するのは育成stats（6種）のみ。性格値（memory/caution/courage/kindness/curiosity）は
// 能力ではなく性格なので成長させない（2026-07-23決定。全員が同じ性格へ収束するのを防ぐ）。
// ★ ここに置く理由（2026-08-01）：loadState() が pickGrowthStats 経由でこの定数を読む。
//   下（成長の節）に置くと、セーブがあるときだけ必ず例外になり、保存データが毎回捨てられた。
//   const は宣言より前に読めないので、state の初期化より前に置くこと。
const GROWTH_ELIGIBLE_STAT_KEYS = ["combat", "exploration", "investigation", "negotiation", "support", "survival"];

// 生態目録の分類から外した語（2026-11-23・P-007）。古いセーブでこれを選んでいた頁は、読み込み時に空欄（未分類）へ戻す
//   （ほかの分類は変えない）。★ ここに置く理由は上の GROWTH_ELIGIBLE_STAT_KEYS と同じ：loadState() が
//   migrateEcologyRecord 経由で読むので、state の初期化より前に宣言する（下に置くとセーブがあるときだけ例外になり、保存データが捨てられる）。
const ECOLOGY_RECORD_REMOVED_CATEGORIES = ["菌類", "その他"];

let state = loadState();
// 既存セーブの手当て（2026-09-17・EX-117）：**すでに読了ハンコを押してある報告書**の分の枠を、
// 読み込み時に立てる。★ 枠が立つ規則を後から入れたので、これが無いと**古いセーブだけ
// 「読んだのにページが無い」**まま残る。何度走らせても増えない（仮称で引いて既存を返す）。
backfillEcologyRecordFrames();
// 固有依頼の感謝で足す目録の頁（EX-171【2】）も、感謝を先に読んでいたセーブへ足す
backfillBondEcologyPages();
backfillBondAbilities();
let route = "home";
let selectedQuestId = state.selectedQuestId ?? null;
let selectedAdventurerIds = state.selectedAdventurerIds ?? [];
// ★ 出撃の支給品（2026-09-23・EX-144 裁定A）：共有の荷（品 id の並び・重複あり）と、記録票を持たせる人。
//   買い出しのときは共有の荷が「書き付け」になる。旧 `selectedAdventurerItems`（1人2枠）は使わない。
let selectedSharedItems = Array.isArray(state.selectedSharedItems) ? state.selectedSharedItems : [];
let selectedObsHolders = Array.isArray(state.selectedObsHolders) ? state.selectedObsHolders : [];
let editingAdventurerId = null;
// 重症の冒険者に断られたときの一言。保存しない（画面だけの一時状態）。
let departRefusal = null;
let mockTimeOfDay = null; // Mock検証用: null の場合は依頼の時間帯を使用（2026-11-09。端末の時刻は使わない）

// オープニング面接（2026-10-23・EX-162）。★ 文面は Notion「オープニング面接の台本（確定稿・2026-10-23）」
//   （401a8a5dfd458167858af138886f724c）が正本。一字一句そのまま写す。直したいときは台本の側を直してから。
//   ★ 旧実装の「気質」の選択は台本に無いので無くした（state.player の形は旧セーブのために残す）。
// 志望動機の返事。★ 選んだものは `state.player.motive` に id で保存する（2026-10-24・EX-164。10-23 の「保存しない」を変更＝
//   序盤の受付嬢の一言「お金も入って…」の出し分けに使う）。古いセーブ（欄が無い）は「お金のため」ではない扱い。
const INTERVIEW_MOTIVES = [
  { id: "money", label: "お金のため", reply: ["お金はだいじですからね！", "ただ、あんまり稼げるお仕事じゃないかもですね！"] },
  { id: "near", label: "家が近いから", reply: ["正直でいいですね！わたしはここに住んでるので、ご近所さんですね！"] },
  { id: "interest", label: "この地域に興味あって", reply: ["わかります！わたしもそうなんですよ！まだまだ未開拓なのはこちらの方角ですからね！"] }
];
// 無記名のときの呼び名（台本の指定）。
const INTERVIEW_UNNAMED = "記録員";
let interviewStep = 0;
let speechWindowStep = -1; // 窓のページを段ごとに巻き戻すための控え
let interviewDraft = { name: "", unnamed: false, motive: null, memoSaved: false };
// 報告書の紙の書き手欄。★ 無記名（名前が無い／既定の「記録員」）のときは「記録員」だけ——「記録員 記録員」と重ねない。
function paperWriterLabel() {
  const name = (state.player?.name ?? "").trim();
  return !name || name === INTERVIEW_UNNAMED ? "記録員" : `記録員 ${name}`;
}
// 名前の長さの上限（2026-10-23・仮）。★ 数えるのは文字数（全角・半角とも1字。`[...s].length`）。
//   止めるのは入力欄だけで、古いセーブの長い名前は切らない（読み込みでは触らない）。
const PLAYER_NAME_MAX = 12;
// ★ 受付嬢が作品の目的を伝える一言（2026-10-23・EX-163。文面は仮＝台本ページ 401a8a5d… の「追補」。作者が書き直す）。
const INTERVIEW_PURPOSE_LINES = ["そしてこの記録が、いつか西の未踏地域の生態目録になるんです。", "まだ真っ白ですけどね！"];
const ECOLOGY_NAME_MAX = 20;
// あだ名の上限（2026-10-24・EX-165。EX164-Q2 の裁定）。あだ名は報告書の呼び名を置き換えるので、呼び名と同じ5文字まで。
//   ★ 止めるのは入力欄と保存だけ。古いセーブの長いあだ名は切らない（読み込みでは触らない）。
const NICKNAME_MAX = 5;

// ── 会話の窓（2026-10-23・EX-162 の続き）────────────────────────────────────
// ★ 台本の文（面接・命名の直後の一言・体験版の終わりの合図）を、決まった大きさの窓に1ページずつ出す。
//   段落（台本の空行）で改ページし、1段落が窓に入らなければ行で、1行が入らなければ「。！？」で割る。
//   ★ 390px 幅の実測は1行16字。禁則で1字落ちる行を見込んで、見積もりは15字×4行（約60字）で行う。
//   収まっているかは試験（tools/tests/current/speech-window.spec.js）が実際の描画で確かめる。
const SPEECH_WINDOW_LINES = 4;
const SPEECH_WINDOW_CHARS_PER_LINE = 15;
const speechWindowPage = {}; // 窓 id → いま開いているページ。画面だけの一時状態（保存しない）
function speechLinesNeeded(html) {
  return Math.max(1, Math.ceil([...html.replace(/<[^>]+>/g, "")].length / SPEECH_WINDOW_CHARS_PER_LINE));
}
// 1行が窓に入らないときだけ「。！？」で割る。話し手の表示（「女性:」など）は続きのページにも付け直す。
function splitSpeechLine(line) {
  if (speechLinesNeeded(line) <= SPEECH_WINDOW_LINES) return [line];
  const label = (line.match(/^[^:：<]{1,4}[:：]/) ?? [""])[0];
  const sentences = line.slice(label.length).split(/(?<=[。！？][」』）]?)/).filter(Boolean);
  const out = [];
  let cur = "";
  sentences.forEach((sentence) => {
    if (cur && speechLinesNeeded(label + cur + sentence) > SPEECH_WINDOW_LINES) { out.push(label + cur); cur = sentence; }
    else cur += sentence;
  });
  if (cur) out.push(label + cur);
  return out;
}
function speechWindowPages(paragraphs) {
  const pages = [];
  paragraphs.forEach((paragraph) => {
    let page = [];
    let used = 0;
    paragraph.flatMap(splitSpeechLine).forEach((unit) => {
      const n = speechLinesNeeded(unit);
      if (page.length > 0 && used + n > SPEECH_WINDOW_LINES) { pages.push(page); page = []; used = 0; }
      page.push(unit);
      used += n;
    });
    if (page.length > 0) pages.push(page);
  });
  return pages;
}
// 窓の HTML。最後のページでなければ「続き」のボタンを付ける（呼ぶ側は last のときだけ操作を出す）。
//   onNext：ページを進めたあとの描き直し（既定は render。重ね画面のときは開き直す関数を渡す）。
function speechWindow(id, paragraphs, onNext = "render()") {
  const pages = speechWindowPages(paragraphs);
  const index = Math.min(speechWindowPage[id] ?? 0, pages.length - 1);
  const last = index >= pages.length - 1;
  return {
    last,
    html: `<div class="speech speech-window" data-window="${escapeHtml(id)}" data-page="${index + 1}/${pages.length}">${pages[index].join("<br>")}</div>`,
    more: last ? "" : `
      <div class="button-row" style="margin-top: 12px;">
        <button class="primary-button window-next" onclick="speechWindowNext('${escapeJsArg(id)}'); ${onNext}">続き ▼</button>
      </div>`
  };
}
function speechWindowNext(id) {
  speechWindowPage[id] = (speechWindowPage[id] ?? 0) + 1;
}

// 文字数の上限つきの入力欄（data-char-limit）。★ 変換中（IME）は切らず、確定したときに切る。
//   「あと〇字」の札（data-limit-hint の id）を一緒に書き換える。
function charLimitHintText(value, limit) {
  const rest = limit - [...value].length;
  return rest > 0 ? `あと${rest}字` : "ここまでです";
}
function enforceCharLimit(input) {
  const limit = Number(input.dataset.charLimit);
  if (!limit) return;
  // ★ 超えたぶんは「いま入れた字」（カーソルの直前）から削る。末尾を切ると、途中に足したときに最後の字が消えてしまう。
  const caret = input.selectionStart ?? input.value.length;
  const before = [...input.value.slice(0, caret)];
  const after = input.value.slice(caret);
  const over = before.length + [...after].length - limit;
  if (over > 0) {
    const kept = before.slice(0, Math.max(0, before.length - over)).join("");
    input.value = [...(kept + after)].slice(0, limit).join("");
    const pos = Math.min(kept.length, input.value.length);
    input.setSelectionRange(pos, pos);
  }
  const hint = input.dataset.limitHint && document.getElementById(input.dataset.limitHint);
  if (hint) hint.textContent = charLimitHintText(input.value, limit);
}
document.addEventListener("input", (e) => {
  if (e.target?.dataset?.charLimit && !e.isComposing) enforceCharLimit(e.target);
});
document.addEventListener("compositionend", (e) => {
  if (e.target?.dataset?.charLimit) enforceCharLimit(e.target);
});
let mockWeather = null;  // Mock検証用: null の場合は totalExpeditions ベースで自動生成
// Mock用：特殊裁定のフックを必ず引く（2026-10-14・EX-148）。時間加速と同じ扱いで、本番の値（hookChance）は変えない。
//   ミナ①の取引は1周に0.13回しか成立せず、実機で遊んでも出会えないため。出発時に遠征へ書く（報告書の乱数と同じく出発時に確定）。
let mockForceHooks = false;

function createInitialState() {
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    adventurers: structuredClone(masterAdventurers),
    quests: structuredClone(masterQuests),
    items: structuredClone(masterItems),
    reports: [],
    // ★ 同時遠征（2026-09-20・EX-138）。**単数の `expedition` から配列へ**。
    //   旧セーブは読み込み時に移し替える（`schemaVersion` は上げない＝EX-125 と同じ形）。
    expeditions: [],
    // 帰還の通知は行列で持つ（同時に2本帰っても片方が消えないように）
    activeResultReportIds: [],
    // ★ 休み（2026-12-09・P-054）。報告書を読み終えたあと、受付嬢が砂時計を返して始まる休憩。`null`＝休んでいない。
    //   形：{ startAt, durationMs（素の長さ。倍率は終わりの時刻を出すときに掛ける＝遠征と同じ流儀）, startSeen, endSeen }。
    //   旧セーブは `{ ...base, ...parsed }` で欠けが null で埋まる（`schemaVersion` は上げない＝EX-125 と同じ形）。
    rest: null,
    worldState: {
      daysPassed: 0,
      // ★ 遠征が1本でも走っている区間の起点（2026-09-20・EX-138）。0本→1本で置き、1本→0本で畳む。
      //   暦と行方不明の時計は**この区間の合計**で進む（重なった2本を二重に数えないため）。
      expeditionAnchorStart: null,
      totalReportsOpened: 0,
      totalExpeditions: 0,
      attachmentScore: 0,
      recordDensity: 0,
      anomalyPressure: 0,
      archiveSeed: Math.floor(Math.random() * 1000000)
    },
    selectedQuestId: null,
    selectedAdventurerIds: [],
    selectedSharedItems: [],
    selectedObsHolders: [],
    ecologyRecord: {},
    reportMemos: [],
    searchChain: null,
    demoSpeed: 1, // 体験版モードの時間加速倍率（1=等倍＝本番の見え方）
    // ★ 金と在庫（2026-09-23・EX-144）。値は data-money.js（すべて仮置き）。
    //   ★ 旧セーブは `{ ...base, ...parsed }` で欠けが埋まる（`schemaVersion` は上げない＝EX-125 と同じ形）。
    money: MONEY_RULES.initialMoney,
    moneyLedger: [], // 直近の出入り（新しいものが先頭）。ホームに出す
    moneyHistory: [], // 全部の出入り（古いものが先頭・上限なし。P-011）。畳まれた画面の帳簿がこれを読む
    // 借金：同時に抱えられるのは1つ（active）／ゲーム全体で2回まで（timesBorrowed）
    //   reliefLeft＝今の借入で受けられる救済の残り（2026-11-12・EX-173）。借入のたびに元に戻る
    debt: { active: null, timesBorrowed: 0, reliefLeft: 0 },
    moneyEvents: [], // 受付嬢の言葉（借入）。ホームで1件ずつ読む
    // 生態目録を渡した印（2026-10-23・EX-163 段階3）。{ at, read, legacy? }。★ 最初の枠が立った封の操作の中でだけ立てる。
    //   古いセーブ（この鍵が無く、面接を終えている）は読み込みで legacy を立てる＝目録を隠さない・一言も出さない。
    ecologyBook: null,
    abilities: {}, // 持っているアビリティ（固有依頼の報酬。EX-165 の追加）。{ [アビリティの id]: { adventurerId, at } }。感謝を読んだときに立てる
    bondChain: { started: false }, // 固有依頼の連鎖（2026-10-24・EX-165）。{ started, [連鎖の id]: { consultAt, consultRead, thanksAt, thanksRead, thanksReadAt } }
    receptionTalks: {}, // 序盤の受付嬢の会話（2026-10-24・EX-164）。{ sixOpen, firstSix } 各 { at, read }
    stickyDismissed: {}, // ホームの付箋を剝がした印（2026-10-23・EX-163）。区切りの id → true
    firstNameSeal: null, // 最初に名前の封をした直後の一言（2026-10-23）。{ name, at, read }。封の操作の中でだけ立てる
    trialEnd: null, // 体験版の終わりの合図（EX-158【3】。/trial/ のコピーだけが立てる）。{ at, read }
    stock: {},       // 在庫（品 id → 数）。★ 最初は空（2026-09-23・EX-144）
    gameOver: null,  // 運営不能（★ 記録の終わり方の一つ。「負け」ではない）
    player: { name: null, personality: null, personalityLabel: null, personalityTags: [], motive: null, interviewDone: false }
  };
}

// ── アイテムスロットヘルパー ──────────────────────────────────────────────────
// adventurerItemIds の値は新形式 [id1, id2] または旧形式 "id" の両方に対応する

function getAdvItemIds(adventurerItemIds, advId) {
  const val = adventurerItemIds[advId];
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(Boolean);
  return [val];
}

function getAllItemIds(adventurerItemIds) {
  return Object.values(adventurerItemIds).flatMap((v) => Array.isArray(v) ? v : (v ? [v] : [])).filter(Boolean);
}

function normalizeItemMap(raw) {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).map(([advId, val]) => [
      advId,
      Array.isArray(val) ? val : (val ? [val, null] : [null, null])
    ])
  );
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const base = createInitialState();
    const parsed = JSON.parse(raw);
    // schemaVersion 不在＝v2導入前の旧世代（既存の内容推定マイグレーションで受け入れる）。
    // 番号が合わない＝未知の世代なので初期化（モック段階の割り切り）。
    if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== STATE_SCHEMA_VERSION) {
      console.warn(`保存データの世代が異なるため初期化します（saved=${parsed.schemaVersion} / current=${STATE_SCHEMA_VERSION}）`);
      return createInitialState();
    }
    const merged = { ...base, ...parsed, worldState: { ...base.worldState, ...(parsed.worldState ?? {}) } };
    merged.schemaVersion = STATE_SCHEMA_VERSION;
    merged.quests = mergeMasterList(masterQuests);
    merged.items = mergeMasterList(masterItems);
    merged.adventurers = mergeAdventurerList(masterAdventurers, parsed.adventurers);
    // 旧形式 { advId: "itemId" } を新形式 { advId: ["itemId", null] } に正規化
    // 出撃の支給品の選択（2026-09-23・EX-144）。旧 `selectedAdventurerItems` は読まない（選び直してもらう）
    delete merged.selectedAdventurerItems;
    merged.selectedSharedItems = Array.isArray(parsed.selectedSharedItems) ? parsed.selectedSharedItems.filter((id) => typeof id === "string") : [];
    merged.selectedObsHolders = Array.isArray(parsed.selectedObsHolders) ? parsed.selectedObsHolders.filter((id) => typeof id === "string") : [];
    // 遠征：単数 → 配列へ（2026-09-20・EX-138。`schemaVersion` は上げない＝内容で吸収する）
    merged.expeditions = normalizeExpeditions(parsed);
    delete merged.expedition; // 旧キーは残さない（残すと次の保存で二重に書かれる）
    merged.activeResultReportIds = normalizeResultQueue(parsed);
    delete merged.activeResultReportId;
    merged.rest = normalizeRest(parsed.rest); // 休み（P-054）：形が崩れていたら休んでいないことにする
    // 生態目録：名前キー → id キーへ移し替える（2026-09-17・EX-117。`schemaVersion` は上げない）
    // ★ 旧キー `beastLog` からも拾う（2026-09-17・EX-125 で内部名を改めたため）。
    //   ⚠️ **新旧のどちらか一方しか無い**のが普通なので、新を優先して片方だけ読む。
    merged.ecologyRecord = migrateEcologyRecord(parsed.ecologyRecord ?? parsed.beastLog);
    delete merged.beastLog; // 旧キーは残さない（残すと次の保存で二重に書かれる）
    // 金（2026-09-23・EX-144）：形が崩れていたら既定へ戻す（`schemaVersion` は上げない）
    merged.debt = normalizeDebt(parsed.debt);
    if (!Array.isArray(merged.moneyLedger)) merged.moneyLedger = [];
    if (!Array.isArray(merged.moneyEvents)) merged.moneyEvents = [];
    if (!Number.isFinite(merged.money)) merged.money = MONEY_RULES.initialMoney;
    merged.moneyHistory = normalizeMoneyHistory(parsed, merged);
    merged.stock = normalizeStock(parsed.stock);
    // ★ 生態目録の解禁（EX-163）：鍵の無い古いセーブで面接を終えているなら、目録はもう見たことがある＝隠さない
    if (parsed.ecologyBook === undefined && parsed.player?.interviewDone) merged.ecologyBook = { at: null, read: true, legacy: true };
    // ★ 序盤の受付嬢の会話（EX-164）：鍵の無い古いセーブで、条件がもう満たされている会話は既読にする（言い出さない）
    if (parsed.receptionTalks === undefined) merged.receptionTalks = null;
    // 削除済みの observations 系統（体験版①）の残骸キーを落とす
    delete merged.observations;
    delete merged.lastObservationUpdate;
    return merged;
  } catch (error) {
    console.warn("保存データの読み込みに失敗したため初期化します", error);
    return createInitialState();
  }
}

// 旧セーブの単数 `expedition` を配列へ移し替える（2026-09-20・EX-138）。
// ★ 遠征中のまま保存された旧セーブでも、その遠征は**そのまま続きから畳める**。
function normalizeExpeditions(parsed) {
  if (Array.isArray(parsed?.expeditions)) return parsed.expeditions.filter(Boolean);
  return parsed?.expedition ? [parsed.expedition] : [];
}

// 金の全履歴（P-011）。鍵の無い古いセーブは、読める分（直近8行の帳簿）から起こし、
//   はじめの所持金から今の所持金までの差を「繰越」の1行にして先頭へ置く（＝合計はかならず所持金に合う）。
//   ★ 仮決め（作者・チャットの裁定待ち）。`schemaVersion` は上げない。
function normalizeMoneyHistory(parsed, merged) {
  if (Array.isArray(parsed?.moneyHistory)) {
    return parsed.moneyHistory.filter((row) => row && Number.isFinite(row.amount));
  }
  const rows = (Array.isArray(merged.moneyLedger) ? merged.moneyLedger : [])
    .filter((entry) => entry && Number.isFinite(entry.amount))
    .map((entry) => ({ amount: entry.amount, label: entry.label ?? "", detail: entry.detail ?? null, ref: null, questId: null }))
    .reverse(); // 帳簿は新しいものが先頭。履歴は古いものが先頭
  const money = Number.isFinite(merged.money) ? merged.money : MONEY_RULES.initialMoney;
  const carry = money - MONEY_RULES.initialMoney - rows.reduce((sum, row) => sum + row.amount, 0);
  if (carry !== 0) rows.unshift({ amount: carry, label: MONEY_RULES.texts.gameOverLedger.carry, detail: null, ref: null, questId: null, carry: true });
  return rows;
}

function normalizeDebt(raw) {
  const times = Number.isFinite(raw?.timesBorrowed) ? raw.timesBorrowed : 0;
  const a = raw?.active;
  const active = a && Number.isFinite(a.remaining) && a.remaining > 0
    ? { borrowed: Number.isFinite(a.borrowed) ? a.borrowed : a.remaining, remaining: a.remaining }
    : null;
  // ★ 救済の残り（EX-173）。鍵の無い古いセーブは、今の借入の回数がまるごと残っている扱い（借りたことが無ければ0）
  const reliefLeft = Number.isFinite(raw?.reliefLeft)
    ? Math.max(0, Math.min(MONEY_RULES.reliefPerBorrow, raw.reliefLeft))
    : (times > 0 ? MONEY_RULES.reliefPerBorrow : 0);
  return { active, timesBorrowed: times, reliefLeft };
}

// 休み（P-054）の保存の形を確かめる。崩れていたら null（休んでいない）
function normalizeRest(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (!Number.isFinite(raw.startAt) || !Number.isFinite(raw.durationMs) || raw.durationMs <= 0) return null;
  return { startAt: raw.startAt, durationMs: raw.durationMs, startSeen: !!raw.startSeen, endSeen: !!raw.endSeen };
}

// 帰還の通知（1件 → 行列）。★ 同時に2本帰ったとき、片方が黙って消えないようにする。
function normalizeResultQueue(parsed) {
  if (Array.isArray(parsed?.activeResultReportIds)) return parsed.activeResultReportIds.filter(Boolean);
  return parsed?.activeResultReportId ? [parsed.activeResultReportId] : [];
}

function mergeMasterList(masterList) {
  return masterList.map((masterItem) => ({ ...masterItem }));
}

function mergeAdventurerList(masterList, savedList = []) {
  const savedById = new Map((Array.isArray(savedList) ? savedList : []).map((item) => [item.id, item]));
  const savedKeys = ["favorite", "memo", "history", "status", "nickname", "injury", "missing"]; // injury: 負傷の持続（第3段階）／missing: 行方不明（EX-070）
  return masterList.map((masterItem) => {
    const saved = savedById.get(masterItem.id) ?? {};
    const savedFields = {};
    savedKeys.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(saved, key)) savedFields[key] = saved[key];
    });
    return {
      ...masterItem,
      ...savedFields,
      // 255スケール移行（2026-07-23）：旧スケール（全stat1〜5）のセーブはマスター初期値へ置換。
      // 旧値が新しい戦闘式に流入すると戦闘が成立しないため（成長分の破棄はモック段階の割り切り）。
      // ★ 性格値の分離（2026-07-31）：`stats` に取り込むのは**育つ6種だけ**にする。
      //   旧セーブの `stats` には性格値5種が混ざっているが、いま性格値は `tendencies`（1〜5・マスター側）
      //   なので、混ざったまま取り込むと使われない旧値が復活する。`schemaVersion` は上げない
      //   （内容で吸収できるため。上げると報告書も名前も全部消えるので、モックの記録を守る方を採った）。
      stats: isOldScaleStats(saved.stats) ? { ...masterItem.stats } : { ...masterItem.stats, ...pickGrowthStats(saved.stats) }
    };
  });
}

// セーブから取り込むのは育成6種だけ（性格値は tendencies へ移したので、旧セーブの残骸を入れない）
function pickGrowthStats(saved) {
  if (!saved || typeof saved !== "object") return {};
  const out = {};
  GROWTH_ELIGIBLE_STAT_KEYS.forEach((key) => {
    if (typeof saved[key] === "number") out[key] = saved[key];
  });
  return out;
}

function isOldScaleStats(stats) {
  if (!stats || typeof stats !== "object") return false;
  const values = Object.values(stats).filter((v) => typeof v === "number");
  return values.length > 0 && values.every((v) => v <= 5);
}

// 依頼種別→主成長stat（スライス10で配列化・捜索を追加）。戦闘は固定ログ依頼（畑・納屋）用＝行動ベース不可のため種別で2種。
const GROWTH_STAT_BY_CATEGORY = {
  戦闘: ["combat", "survival"],
  探索: ["exploration"],
  調査: ["investigation"],
  輸送: ["exploration"],
  保全: ["support"],
  生活: ["negotiation"],
  護衛: ["survival"],
  // ★ 2026-09-15（EX-104）に「救助」を「捜索」へ統合した。**この世界に「急を要する救出」は成立しない**
  //   （知られる前に死ぬ）ので、救助は常に捜索の結果にしかならない。別ジャンルにすると
  //   「探さずに助ける依頼」が要り、世界則と矛盾する。
  //   ⚠️ 統合で消したのは 救助＝["exploration","support"] の行。**support は引き継いでいない**
  //     （値を動かすかは別の裁定。統合の時点では振る舞いを変えない）。
  捜索: ["exploration", "investigation"],
  記録: ["investigation"]
};

// 成否補正（スライス10）：result文字列→3段階。
// ★ 2026-08-01（段階①）：この表は依頼データ（data-quests.js の outcomes）から作る。
//   結末の候補と段階の対応を2か所で持たないので、新しい依頼を足しても登録漏れが起きない。
const GROWTH_OUTCOME_TIER = { full: 1.0, partial: 0.85, fail: 0.7 };
// どの依頼にも属さない共通の結末だけをここに置く（工程エンジンの未達＝引き返し）。
const GROWTH_TIER_COMMON = { 引き返し: "fail" };
const GROWTH_TIER_BY_RESULT = buildGrowthTierByResult();

function buildGrowthTierByResult() {
  const table = { ...GROWTH_TIER_COMMON };
  // ★ この表は依頼をまたいで結末名を畳む。**同じ名前を別の段に置くと後勝ちで上書きされ、
  //   別の依頼の成長倍率が黙って変わる**（2026-09-13・EX-092 で実際に起こしかけた——
  //   夜道 v2 の昼を「異常なし」で partial に置き、辺境教会の巡回の full を潰していた）。
  //   ★ 沈黙させないために警告を出す。表の形は変えない。
  (window.masterQuests ?? []).forEach((quest) => {
    ["full", "partial", "fail"].forEach((tier) => {
      (quest.outcomes?.[tier] ?? []).forEach((name) => {
        if (table[name] && table[name] !== tier) {
          console.warn(`[結末名の衝突] 「${name}」が ${table[name]} と ${tier} の両方にあります（${quest.id}）。成長倍率が後勝ちで決まります。`);
        }
        table[name] = tier;
      });
    });
  });
  return table;
}

// 結末の候補。依頼データに無ければ空（＝呼び出し側で引き返しに落ちる）。
function questOutcomes(quest) {
  return quest?.outcomes ?? { full: [], partial: [], fail: [] };
}

// 生還補正（スライス10）：遠征単位でパーティ全員に適用。深手までは×1.0（被弾はsurvivalの学びそのもの。
// ここで減衰させると成長テンポの主変数が運になり「依頼選択で間接操作」の設計が壊れる）。
// missing は現状発火経路なし＝将来のロスト実装用の受け皿。
const GROWTH_SURVIVAL_MULT = { safe: 1.0, downed: 0.8, missing: 0.2 };
const GROWTH_MAIN_GAIN = 2.5;
const GROWTH_MICRO_GAIN = 0.3;

const GROWTH_STAT_LABELS = {
  combat: "戦い方",
  exploration: "探索",
  investigation: "調査",
  negotiation: "住民対応",
  support: "仲間を支えること",
  survival: "帰り道を確かめること"
};

const GROWTH_STAT_MAX = 255;

function growthStatsForCategory(category) {
  return GROWTH_STAT_BY_CATEGORY[category] ?? ["exploration"];
}

function humanGrowthLogText(name, statKey, rng) {
  if (statKey === "investigation") {
    return pickOne([
      `${name}は今回の依頼で、調査の勘を少しつかんだ。`,
      `${name}は、違和感を見落とさない目を少し養った。`
    ], rng);
  }
  const templates = {
    combat: `${name}は今回の遠征で、戦い方の勘を少しつかんだ。`,
    exploration: `${name}は今回の遠征で、探索の経験を少し積んだ。`,
    investigation: `${name}は今回の依頼で、調査の勘を少しつかんだ。`,
    negotiation: `${name}は今回の依頼で、住民対応の勘を少しつかんだ。`,
    support: `${name}は今回の依頼で、仲間を支える経験を少し積んだ。`,
    survival: `${name}は帰り道を確かめる経験を重ねた。`
  };
  return templates[statKey] ?? `${name}は今回の遠征で、${GROWTH_STAT_LABELS[statKey] ?? "遠征"}の経験を少し積んだ。`;
}

// 成長量の適用（スライス10・18章の式）：base×(1−現在値/255)×補正。性格値5種はここを通っても変化しない。
function applyGrowthGain(adv, statKey, base, mult) {
  if (!GROWTH_ELIGIBLE_STAT_KEYS.includes(statKey)) return 0;
  if (!adv.stats) adv.stats = {};
  const current = adv.stats[statKey] ?? 10;
  if (current >= GROWTH_STAT_MAX) return 0;
  const gain = base * (1 - current / GROWTH_STAT_MAX) * mult;
  if (gain <= 0) return 0;
  adv.stats[statKey] = Math.min(GROWTH_STAT_MAX, current + gain); // 内部は小数のまま持つ（表示はMath.floor）
  return adv.stats[statKey] - current;
}

// === 冒険者の過去（2026-09-24・EX-146） ===
// ★ 設計：DECISION_LOG 2026-09-24。文面と閾値は data-past.js（どちらも仮）。
// ★ 解放の条件は**その冒険者と遠征した回数**。`state.reports` から数える（新しい値を作らない。再出現・クールタイムと同じ形）。
//   ★ **関係値（親愛度）ができたら、この数え方を親愛度へ切り替える前提**（設計どおり。行方不明の {名前} と同じ保留）。
//   ★ 成功回数では数えない（却下済み）。未達の遠征も1回。
//   ⚠️ 定型報告書（ギルドの掃除）は数えない（実装側の判断）：ギルド内の仕事で遠征ではなく、報告書に合図の1行も足せないため。
function pastExpeditionCount(advId, reports = state.reports) {
  return (reports ?? []).filter((r) => !r?.hiddenTags?.fixedReport && (r?.adventurerIds ?? []).includes(advId)).length;
}

function pastUnlockedStages(advId, reports = state.reports) {
  const count = pastExpeditionCount(advId, reports);
  return (window.masterPastRules?.thresholds ?? []).filter((t) => count >= t).length;
}

// 段が開いた遠征の報告書の末尾に1行（★ 通知・バッジは出さない。報告書を読んだ人だけが気づく）。
//   帰還の処理の中で、**この報告書を棚に入れる前**に呼ぶ（この回を足した数で閾値を越えたかを見る）。
function appendPastSignalToReport(report, expedition) {
  if (!report?.logs || report?.hiddenTags?.fixedReport) return;
  const rules = window.masterPastRules;
  if (!rules) return;
  const lines = [];
  expedition.adventurerIds.forEach((advId) => {
    const adv = getAdventurer(advId);
    if (!adv || !window.masterAdventurerPasts?.[advId]) return;
    const before = pastUnlockedStages(advId, state.reports);
    const after = pastUnlockedStages(advId, [report, ...state.reports]);
    if (after <= before) return;
    const template = adv.species === "dog" ? rules.signal.dog : rules.signal.human;
    lines.push(template.replaceAll("{名前}", getDisplayName(adv)));
  });
  if (lines.length === 0) return;
  report.logs = [...report.logs, ...lines.map((text) => ({ kind: "afterglow", text }))];
}

// 名簿の詳細の「過去」。★ **未解放の段は出さない**（「まだある」ことも見せない）。1段も開いていなければ欄ごと出さない。
function adventurerPastHtml(adventurer) {
  const entries = window.masterAdventurerPasts?.[adventurer.id];
  const stages = pastUnlockedStages(adventurer.id);
  if (!Array.isArray(entries) || stages === 0) return "";
  const headings = window.masterPastRules.headings[adventurer.species === "dog" ? "dog" : "human"];
  return `
    <section class="adventurer-detail-section adventurer-past">
      <p class="meta-label">過去</p>
      ${entries.slice(0, stages).map((text, i) => `
        <div class="past-stage" data-past-stage="${i + 1}">
          <p class="past-heading">${escapeHtml(headings[i] ?? "")}</p>
          <p class="past-text">${escapeHtml(text)}</p>
        </div>`).join("")}
    </section>`;
}

// スライス10：2段成長式（主2.5＋微0.3重複／微0.3）×生還補正×成否補正をパーティ全員に適用する。
// 主成長セット＝依頼種別のstat ∪ 戦闘での行動stat（hiddenTags.battleGrowth）。エルシーは種別＋微成長のみ。
function appendGrowthLogToReport(report, expedition) {
  if (report?.hiddenTags?.fixedReport) return; // ★ 定型報告書（EX-064）には何も足さない（文は定型・可変は名前だけ）
  const quest = getQuest(expedition.questId);
  if (!quest || !report?.logs) return;
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean);
  const humans = humanMembers(party);
  if (humans.length === 0) return;

  // ★ 成長は「その回で実際に使った育成値」に従う（2026-08-06・EX-054）。
  //   工程が使った育成値は hiddenTags.fieldwork.stats に入っている（宣言がなければ
  //   ジャンル表由来の値がそのまま入る）。**ここを経由することで対応表が1つのままになる。**
  //   工程を通らない依頼（戦闘・夜道）は従来どおりジャンル表へフォールバックする。
  //   ★ 2026-09-13（EX-093）に、**工程エンジンを通らない依頼も同じ形で宣言できる**ようにした
  //     （`hiddenTags.growthStats`）。仕組みは EX-054 のまま——「その回で実際に使った育成値に従う」。
  //     鍵を1つ足しただけで、対応表は増えていない。
  //     ⚠️ `hiddenTags.fieldwork` を流用しない：あれは「工程エンジンを通った」ことの記録なので、
  //       通っていない依頼に書くと別の意味になる。
  //   ⚠️ `??` で繋がない：`growthStats: []`（空配列）を書くと `fieldwork.stats` が黙って捨てられる。
  const growthStats = report.hiddenTags?.growthStats;
  const declaredStats = Array.isArray(growthStats) && growthStats.length > 0
    ? growthStats
    : report.hiddenTags?.fieldwork?.stats;
  const categoryStats = Array.isArray(declaredStats) && declaredStats.length > 0
    ? declaredStats
    : growthStatsForCategory(quest.category);
  const battleGrowth = report.hiddenTags?.battleGrowth ?? null;
  const survivalMult = battleGrowth?.downed ? GROWTH_SURVIVAL_MULT.downed : GROWTH_SURVIVAL_MULT.safe;
  const outcomeMult = GROWTH_OUTCOME_TIER[GROWTH_TIER_BY_RESULT[report.result] ?? "full"];
  const mult = survivalMult * outcomeMult;

  // ★ 読了の判子のときに出す「上がった能力」（EX-157【3】）。名簿に出る整数（内部は小数・表示は Math.floor）が
  //   この遠征で上がった分だけを控える。★ 表示のための控えで、成長の式・値には触れない（成長は今までどおり帰還時に起きる）。
  const shownBefore = Object.fromEntries(party.map((adv) =>
    [adv.id, Object.fromEntries(GROWTH_ELIGIBLE_STAT_KEYS.map((key) => [key, Math.floor(adv.stats?.[key] ?? 10)]))]));
  let best = null; // 表示用：最も伸びた「人間」×stat（エルシーも成長するが、成長ログの主語は人間に限る）
  party.forEach((adv) => {
    const isDog = adv.species === "dog";
    const actionStats = (!isDog && battleGrowth?.actorStats?.[adv.id]) || [];
    const mainSet = new Set([...categoryStats, ...actionStats]);
    GROWTH_ELIGIBLE_STAT_KEYS.forEach((statKey) => {
      const base = mainSet.has(statKey) ? GROWTH_MAIN_GAIN + GROWTH_MICRO_GAIN : GROWTH_MICRO_GAIN;
      const gained = applyGrowthGain(adv, statKey, base, mult);
      if (!isDog && gained > 0 && (!best || gained > best.gained)) {
        best = { advId: adv.id, statKey, gained };
      }
    });
  });
  const shownGains = [];
  party.forEach((adv) => {
    GROWTH_ELIGIBLE_STAT_KEYS.forEach((key) => {
      const delta = Math.floor(adv.stats?.[key] ?? 10) - shownBefore[adv.id][key];
      if (delta > 0) shownGains.push({ advId: adv.id, statKey: key, delta });
    });
  });
  if (shownGains.length > 0) report.growthShown = shownGains; // 上がらなかった回は持たない（何も出さない）
  if (!best) return;

  const rng = makeRng((expedition.seed ?? 1) + 991);
  const chosen = getAdventurer(best.advId);
  const statKey = best.statKey;
  const line = humanGrowthLogText(getDisplayName(chosen), statKey, rng);
  report.growth = { advId: chosen.id, statKey };

  const logs = [...report.logs];
  const insertAt = logs.length > 0 && logs[logs.length - 1].kind === "afterglow" ? logs.length - 1 : logs.length;
  logs.splice(insertAt, 0, { kind: "drama", text: line });
  report.logs = logs;
}

function pickTwoHumans(party, rng) {
  const humans = humanMembers(party);
  if (humans.length < 2) return null;
  const pool = [...humans];
  const first = pool.splice(Math.floor(rng() * pool.length), 1)[0];
  const second = pickOne(pool, rng);
  return [first, second];
}

function banterCategoryKey(quest) {
  const category = quest.category;
  if (category === "輸送") return "探索";
  if (category === "記録") return "調査";
  return category;
}

function generatePartyBanterLog(party, quest, tensionValue, rng) {
  const pair = pickTwoHumans(party, rng);
  if (!pair || rng() > 0.65) return null;

  const [a, b] = pair;
  const na = getDisplayName(a);
  const nb = getDisplayName(b);
  const key = banterCategoryKey(quest);

  const pools = {
    探索: [
      `${na}が足跡を指すと、${nb}は少し先の草の倒れ方を見てうなずいた。`,
      `${na}が道の分岐で立ち止まると、${nb}は無言で先を見た。`,
      `${na}が目印を確かめると、${nb}は少し遅れて同じ方向へ足をそろえた。`
    ],
    保全: [
      `${na}が荷の位置を直すと、${nb}は「そっちの方が運びやすいな」と笑った。`,
      `${na}が作業の順番を口にすると、${nb}は頷いてから手を動かした。`,
      `${na}が足場を確かめると、${nb}はその間だけ周囲を見回した。`
    ],
    生活: [
      `${na}が荷の持ち方を変えると、${nb}は「そっちの方が楽だ」と短く言った。`,
      `${na}が段取りを確認すると、${nb}は黙って頷いた。`,
      `${na}が置き場所を指すと、${nb}は荷物をそちらへ寄せた。`
    ],
    調査: [
      `${na}が手元を確かめると、${nb}はその間だけ周囲の音を聞いていた。`,
      `${na}が立ち位置を変えると、${nb}は背後の物音に耳を澄ました。`,
      `${na}が少し先を見て足を止めると、${nb}は同じ方角を確かめた。`
    ],
    戦闘: [
      `${na}が前に出ようとすると、${nb}は短く「距離を残せ」と声をかけた。`,
      `${na}が間合いを詰めようとしたとき、${nb}は手のひらで制止した。`,
      `${na}が先へ踏み出すと、${nb}は横から足元だけを確かめた。`
    ],
    捜索: [
      `${na}が足跡を指すと、${nb}はその先の草むらを見た。`,
      `${na}が立ち止まって耳を澄ますと、${nb}は周囲の動きを確かめた。`,
      `${na}がゆっくり進むと、${nb}は後方から同じ間隔を保った。`
    ],
    護衛: [
      `${na}が歩幅を合わせると、${nb}は少し外側の道を選んだ。`,
      `${na}が立ち止まって後方を見ると、${nb}はそのまま前を見続けた。`,
      `${na}が道の曲がり角で足を止めると、${nb}は先を短く確かめた。`
    ]
  };

  const lines = pools[key] ?? pools["探索"];
  return quest.tensionBase != null && tensionValue != null
    ? pickTensionOne(lines, tensionValue, rng)
    : pickOne(lines, rng);
}

function insertDramaBeforeOutcome(logs, line) {
  let insertAt = logs.length;
  for (let i = logs.length - 1; i >= 0; i--) {
    if (logs[i].kind === "afterglow") insertAt = i;
  }
  if (insertAt > 0) insertAt -= 1;
  logs.splice(insertAt, 0, { kind: "drama", text: line });
}

function appendPartyBanterToReport(report, expedition) {
  if (report?.hiddenTags?.fixedReport) return; // ★ 定型報告書（EX-064）には何も足さない（文は定型・可変は名前だけ）
  const quest = getQuest(expedition.questId);
  if (!quest || !report?.logs) return;
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean);
  const rng = makeRng((expedition.seed ?? 1) + 553);
  const line = generatePartyBanterLog(party, quest, report.tensionValue ?? null, rng);
  if (!line) return;
  const logs = [...report.logs];
  insertDramaBeforeOutcome(logs, line);
  report.logs = logs;
}

function memberMentionCounts(party, logs) {
  return party.map((adv) => {
    const names = [getDisplayName(adv), adv.name].filter((n) => n && n.length > 0);
    let count = 0;
    for (const entry of logs) {
      const text = entry.text ?? "";
      if (names.some((n) => text.includes(n))) count += 1;
    }
    return { adv, count };
  });
}

function pickUnderrepresentedMember(party, logs, rng) {
  if (party.length < 2) return null;
  const tallies = memberMentionCounts(party, logs);
  const minCount = Math.min(...tallies.map((t) => t.count));
  const maxCount = Math.max(...tallies.map((t) => t.count));
  if (minCount === maxCount && minCount > 0) return null;
  const pool = tallies.filter((t) => t.count === minCount).map((t) => t.adv);
  return pickOne(pool, rng);
}

function generatePresenceLog(adv, quest, rng) {
  const name = getDisplayName(adv);
  if (adv.species === "dog") {
    return pickOne([
      `${name}は足元で鼻を鳴らし、帰り道の方を何度も振り返った。`,
      `${name}は同行者の足音に合わせ、少し後方を歩いていた。`,
      `${name}は立ち止まって風の匂いを確かめ、また足元に鼻先を寄せた。`,
      `${name}は門の方角を見て、しっぽを小さく振った。`
    ], rng);
  }

  const pools = {
    探索: [
      `${name}は一行の最後尾で、帰り道の足場を見ていた。`,
      `${name}は少し離れた場所で、足元の目印を確かめていた。`
    ],
    輸送: [
      `${name}は荷の振れ方を確かめ、紐の緩みがないか見ていた。`,
      `${name}は少し離れた場所で、足元の段差を確かめていた。`
    ],
    保全: [
      `${name}は荷の紐を結び直し、崩れないように肩へかけ直した。`,
      `${name}は作業の合間、周囲の音だけを静かに聞いていた。`
    ],
    生活: [
      `${name}は荷物の位置を直し、通り道を少し空けた。`,
      `${name}は少し離れた場所で、荷の持ち方を確かめていた。`
    ],
    調査: [
      `${name}は少し離れた場所で、手元の確認を続けていた。`,
      `${name}は一行の端で、周囲の静けさだけを確かめていた。`
    ],
    記録: [
      `${name}は少し離れた場所で、紙の乾き具合を確かめていた。`,
      `${name}は作業の合間、手元を一度だけ確かめていた。`
    ],
    戦闘: [
      `${name}は一行の後方で、退路の方を短く確かめていた。`,
      `${name}は武器の位置を直し、無言で間合いを保っていた。`
    ],
    捜索: [
      `${name}は少し離れた場所で、足跡の向きだけを見ていた。`,
      `${name}は一行の端で、周囲の物音に耳を澄ました。`
    ],
    護衛: [
      `${name}は一行の外側を歩き、帰り道の曲がり角を確かめていた。`,
      `${name}は声を出さず、後方の足音だけを聞いていた。`
    ]
  };

  const lines = pools[quest.category] ?? pools["探索"];
  return pickOne(lines, rng);
}

function appendPresenceLogToReport(report, expedition) {
  if (report?.hiddenTags?.fixedReport) return; // ★ 定型報告書（EX-064）には何も足さない（文は定型・可変は名前だけ）
  const quest = getQuest(expedition.questId);
  if (!quest || !report?.logs) return;
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean);
  const rng = makeRng((expedition.seed ?? 1) + 317);
  const adv = pickUnderrepresentedMember(party, report.logs, rng);
  if (!adv) return;
  const line = generatePresenceLog(adv, quest, rng);
  if (!line) return;
  const logs = [...report.logs];
  insertDramaBeforeOutcome(logs, line);
  report.logs = logs;
}

function saveState() {
  state.selectedQuestId = selectedQuestId;
  state.selectedAdventurerIds = selectedAdventurerIds;
  state.selectedSharedItems = selectedSharedItems;
  state.selectedObsHolders = selectedObsHolders;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ── 記録を綴じる（手動セーブ・2026-09-21・EX-141）────────────────────────────
// ★ オートセーブ（`saveState`）はこれまでどおり毎回上書きする。綴じるのは**戻る先**を別に取る操作。
// ★ **動かすのは「走っている時計」だけ**。就任日・報告書の作成日時・読了ハンコ・命名の確定印は
//   **記録された事実**なので、綴じても戻しても1ミリ秒も動かさない。
// ★ 時計は**絶対時刻ではなく残り時間（1倍の ms）で持つ**（裁定＝点6のA）。戻すときに現在時刻から組み直すので、
//   綴じる→戻す→また綴じる を繰り返してもずれが積まず、途中で加速倍率が変わっても進みぐあいが保たれる。
//   ⚠️ 絶対時刻をずらす方式にすると、錨を1つ数え漏らしただけで**沈黙して通る**（`missing.occurredAt` は実際に
//     一覧から漏れていた）。残り時間で持てば、組み直す側に書いた分だけが効く。
let bindNoticeText = null;        // ③⑦の1行。画面だけの一時状態で保存しない
let bindRestoreConfirmOpen = false; // 戻す前の確認を開いているか。同じく保存しない

function readBoundBooks() {
  try {
    const raw = localStorage.getItem(BOUND_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.books) ? parsed.books : [];
  } catch (_) {
    return [];
  }
}

function writeBoundBooks(books) {
  localStorage.setItem(BOUND_STORAGE_KEY, JSON.stringify({ books: books.slice(0, MAX_BOUND_BOOKS) }));
}

function latestBoundBook() {
  return readBoundBooks()[0] ?? null;
}

// 走っている時計を「残り時間」「積み上がった時間」に直して取り出す。
function captureClocks(now) {
  const speed = getDemoSpeed();
  const latestEnd = latestExpeditionRealEndMs();
  const expeditions = {};
  getExpeditions().forEach((expedition) => {
    // 残りを**1倍の ms** で持つ（`durationMs` と同じ単位）。進みぐあいは durationMs との比で決まる。
    expeditions[expedition.id] = Math.max(0, (expeditionRealEndMs(expedition) - now)) * speed;
  });
  const injuries = {};
  const missing = {};
  state.adventurers.forEach((adv) => {
    if (adv.injury?.level) injuries[adv.id] = getInjuryRemainingMs(adv, now);
    const m = adv.missing;
    if (m && m.anchorStart != null) missing[adv.id] = Math.max(0, Math.min(now, latestEnd || now) - m.anchorStart);
  });
  const anchor = state.worldState.expeditionAnchorStart;
  return { expeditions, injuries, missing, spanAccruedMs: anchor == null ? null : Math.max(0, now - anchor) };
}

// 取り出した時計を、いまの時刻から組み直す（戻すときに使う）。
function rebuildClocks(snapshot, clocks, now) {
  const speed = getDemoSpeed();
  (snapshot.expeditions ?? []).forEach((expedition) => {
    const remainingBase = clocks?.expeditions?.[expedition.id];
    if (typeof remainingBase !== "number") return;
    const elapsedBase = Math.max(0, (expedition.durationMs ?? 0) - remainingBase);
    expedition.startTime = now - elapsedBase / speed;
  });
  (snapshot.adventurers ?? []).forEach((adv) => {
    const remaining = clocks?.injuries?.[adv.id];
    if (adv.injury?.level && typeof remaining === "number") {
      const elapsedBase = Math.max(0, (adv.injury.recoverMs ?? 0) - remaining);
      adv.injury.injuredAt = now - elapsedBase / speed;
    }
    const accrued = clocks?.missing?.[adv.id];
    if (adv.missing && typeof accrued === "number") adv.missing.anchorStart = now - accrued;
    else if (adv.missing) adv.missing.anchorStart = null;
  });
  if (snapshot.worldState) {
    snapshot.worldState.expeditionAnchorStart =
      typeof clocks?.spanAccruedMs === "number" ? now - clocks.spanAccruedMs : null;
  }
  return snapshot;
}

// 綴じる。★ 画面に出るのは常に最新の1冊で、前の1冊は裏へ下がる（上書きの確認は出さない＝失われないため）。
function bindRecord() {
  const now = Date.now();
  saveState();
  const book = {
    boundAt: now,
    // 戻す側が世代を見られるようにしておく（読むときは `loadState` と同じ移行を通す）
    schemaVersion: STATE_SCHEMA_VERSION,
    meta: {
      daysPassed: state.worldState.daysPassed,
      reportCount: state.reports.length,
      expeditionCount: getExpeditions().length
    },
    clocks: captureClocks(now),
    snapshot: JSON.parse(JSON.stringify(state))
  };
  writeBoundBooks([book, ...readBoundBooks()]);
  bindNoticeText = "ここまでの記録を綴じた。";
  bindRestoreConfirmOpen = false;
  render();
}

// 戻す。★ 生データを代入せず、**オートセーブと同じ入口（`loadState`）を通す**——
//   内容で移し替える流儀（単数→配列・生態目録のキー移行・アイテム欄の正規化など）を綴じた記録も受け取れるように。
function restoreBoundRecord() {
  const books = readBoundBooks();
  const book = books[0];
  if (!book) return;
  const rebuilt = rebuildClocks(JSON.parse(JSON.stringify(book.snapshot)), book.clocks, Date.now());
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rebuilt));
  // ★ 使い切りにする（裏の1冊が表に出る）。そうしないと、戻った先でも詰んだときに遡れない。
  writeBoundBooks(books.slice(1));
  state = loadState();
  settleDeadEnd(); // 読み込んだとき（P-003）。保存はこのあと
  selectedQuestId = state.selectedQuestId ?? null;
  selectedAdventurerIds = state.selectedAdventurerIds ?? [];
  selectedSharedItems = state.selectedSharedItems ?? [];
  selectedObsHolders = state.selectedObsHolders ?? [];
  editingAdventurerId = null;
  bindRestoreConfirmOpen = false;
  delete speechWindowPage["gameOverReception"]; // 戻った先でまた運営不能になったとき、会話を最初から読ませる（バッジが先に消えない。P-035）
  bindNoticeText = `${stampDateText(book.boundAt)}に綴じた記録まで戻った。`;
  route = "home";
  saveState();
  render();
}

function openBindRestoreConfirm() {
  bindRestoreConfirmOpen = true;
  bindNoticeText = null;
  render();
}

function closeBindRestoreConfirm() {
  bindRestoreConfirmOpen = false;
  render();
}

function setRoute(nextRoute) {
  if (route === "notices") restMarkSeen(); // 受付嬢の窓を閉じる（P-054）：休みの一言を聞いた印。休みが終わっていれば片づける
  if (nextRoute === "home" && restArmed) { restArmed = false; restBegin(); } // 届いた報告書を読み終えてホームに戻った（P-054）
  route = nextRoute;
  editingAdventurerId = null;
  if (route !== "menu") bindNoticeText = null; // メニューを離れたら「綴じた／戻った」の一行は捨てる（P-035。居残らせない）
  roomMenu = null;
  roomNotice = ""; // ホームの窓の一言も、画面を移ったら捨てる（戻ってきたときに居残らせない）
  render();
  // ★ 画面を移ったら一番上から見せる（2026-10-23・作者の指摘）。前の画面のスクロール位置が残ると、
  //   移った先の頭が見えず、毎回上へ戻す手間がかかっていた。
  window.scrollTo(0, 0);
  screenBodyEl.scrollTop = 0; // 重ね窓の中も一番上から（P-033）
  if (APP_FRAME) resetAppFrameScroll(); // アプリ風の枠（P-045）：動くのは #app と帯
}

// 呼び名＝あだ名（プレイヤーが付けたもの）→ 呼び名（データの callName。本名が長い人だけ・5文字以内）→ 本名。
//   ★ 2026-10-24・EX-164：呼び名は5文字以内（エルネ・シェルカ→エルネ）。名簿の「本名」欄は name のまま。
function getDisplayName(adventurer) {
  return adventurer.nickname?.trim() || adventurer.callName || adventurer.name;
}

function isSoloParty(party) {
  return party.length === 1;
}

function partySubject(party) {
  const humans = humanMembers(party);
  if (humans.length >= 2) return "一行";
  if (humans.length === 1 && partyHasElsie(party)) {
    return `${getDisplayName(humans[0])}とエルシー`;
  }
  if (humans.length === 1) return getDisplayName(humans[0]);
  return isSoloParty(party) ? getDisplayName(party[0]) : "一行";
}

function isCompanionParty(party) {
  return humanMembers(party).length === 1 && partyHasElsie(party);
}

function isMultiHumanParty(party) {
  return humanMembers(party).length >= 2;
}

function isSoloHumanParty(party) {
  return humanMembers(party).length === 1 && !partyHasElsie(party);
}

// 人の行動の主語（EX-169）。エルシーは人の行動（受け取る・相談する・道具をまとめる・伝える…）をしないので、
//   人間1人＋エルシーでも人間の名前だけにする（partySubject は「X とエルシー」）。歩く・向かうなど犬も一緒にする行動は partySubject のまま
function partyActorSubject(party) {
  const humans = humanMembers(party);
  if (humans.length >= 2) return "一行";
  if (humans.length === 1) return getDisplayName(humans[0]);
  return partySubject(party);
}

function partyGroupLabel(party) {
  return partyActorSubject(party);
}

function usesSoloHumanStyle(party) {
  return isSoloHumanParty(party) || isCompanionParty(party);
}

function isHumanAdventurer(adv) {
  return adv != null && adv.species !== "dog";
}

function humanMembers(party) {
  return party.filter(isHumanAdventurer);
}

function supplyItemHolderAdv(party, adventurerItemIds, itemId) {
  for (const advId of Object.keys(adventurerItemIds)) {
    if (!getAdvItemIds(adventurerItemIds, advId).includes(itemId)) continue;
    const adv = getAdventurer(advId);
    if (adv && isHumanAdventurer(adv)) return adv;
  }
  return humanMembers(party)[0] ?? null;
}

function supplyItemHolderName(party, adventurerItemIds, itemId) {
  const adv = supplyItemHolderAdv(party, adventurerItemIds, itemId);
  return adv ? getDisplayName(adv) : getDisplayName(humanMembers(party)[0] ?? party[0]);
}

function partyHasElsie(party) {
  return party.some((a) => a.id === "adv_elsie");
}

// === 負傷の持続と回復（第3段階・2026-07-29） ==================================
// ★ 負傷の重さは「結末（stage）」ではなく「帰還時の個人HP率」で決める。
//   stage は物語の重さであって負傷の深さではない（実測：3つの stage で帰還時HP率がほぼ同じ。
//   特に stage重＝撤退は HP が高い）。閾値は既存の状態語（battleStatusWord）をそのまま流用する。
// ★ 負傷は戦闘の開始HPには影響させない。効くのは「出撃可否」と「回復待ち」だけ
//   （2026-07-29裁定Aで戦闘の数値は不変と確定しているため）。
// ★ 2026-07-29：状態語の深手がクリティカル基準になったので、重症もそれに従う。
//   閾値を流用する関係はそのまま＝深手なら重症、手負いなら軽症。
//   手当てで深手から持ち直していれば重症にはならない（包帯が効く）。
function injuryLevelFromHpRatio(hpRatio, gotCrit = false) {
  const word = battleStatusWord(hpRatio, 1, gotCrit);
  if (word === "健在") return null;
  return word === "手負い" ? "軽症" : "重症";
}

// 回復の残り。依頼と同じく素の値を保存し、比較時に倍率を掛ける（出発済みでも加速できる方式に合わせる）。
function getInjuryRemainingMs(adventurer, now = Date.now()) {
  const injury = adventurer?.injury;
  if (!injury || !injury.level) return 0;
  const total = injury.recoverMs ?? 0;
  const elapsed = (now - (injury.injuredAt ?? 0)) * getDemoSpeed();
  return Math.max(0, total - elapsed);
}

function getActiveInjury(adventurer, now = Date.now()) {
  return getInjuryRemainingMs(adventurer, now) > 0 ? adventurer.injury : null;
}

function isRefusingExpedition(adventurer, now = Date.now()) {
  return getActiveInjury(adventurer, now)?.level === "重症";
}

// 回復済みの負傷を落とす。時間が進むのは依頼中と回復中だけなので、描画のたびに現在時刻で判定する。
function clearRecoveredInjuries() {
  const now = Date.now();
  let changed = false;
  state.adventurers.forEach((adv) => {
    if (adv.injury && getInjuryRemainingMs(adv, now) <= 0) {
      adv.injury = null;
      changed = true;
    }
  });
  if (changed) saveState();
}

// 帰還時の個人HP率から負傷を確定する。HP率を持たない依頼（戦闘がない依頼）では何も起きない。
function applyInjuriesFromReport(report) {
  const ratios = report?.hiddenTags?.battleHpRatios;
  if (!ratios) return;
  const critIds = new Set(report?.hiddenTags?.battleCritIds ?? []);
  const now = Date.now();
  Object.entries(ratios).forEach(([advId, ratio]) => {
    const level = injuryLevelFromHpRatio(ratio, critIds.has(advId));
    if (!level) return;
    const adv = getAdventurer(advId);
    if (!adv) return;
    adv.injury = { level, injuredAt: now, recoverMs: window.masterRecoveryTimes[level] };
  });
}

// ★ 負傷の判定に渡すのは injuryHpRatio（2026-07-31）。
//   **合計被ダメが maxHp の 5% 未満なら無傷**、それ以上なら従来どおり帰還時のHP率。
//   「何も起きない日」がないと、起きた日が際立たないため。
// ★ 1発ごとに5%未満を捨てる作りにしていた時期がある（同日中に修正）。それだと
//   4%の被弾を8回受けた者＝32%を失った者まで無傷になり、報告書が「手負い」と書くのに
//   名簿が「無傷」と言う食い違いが出た。**取るに足らないかどうかは結果に対して判定する。**
function battleHpRatiosOf(battle) {
  if (!battle || !Array.isArray(battle.members)) return null;
  return Object.fromEntries(battle.members.map((m) => [
    m.id,
    m.injuryHpRatio ?? (m.maxHp > 0 ? Math.max(0, m.hp) / m.maxHp : 1)
  ]));
}

// 帰還時にクリティカル（＝深手）を抱えたままだった者。重症の判定に使う。
function battleCritIdsOf(battle) {
  if (!battle || !Array.isArray(battle.members)) return null;
  return battle.members.filter((m) => m.gotCrit).map((m) => m.id);
}

// ── 行方不明（2026-08-18・EX-070）─────────────────────────────────────────────
// 発生：戦闘が敗北（defeat／stalemate）で終わったとき、戦闘不能（downed）のままの者だけ（個人単位）。
// ★ エルシー同行時は発生しない（全員連れ帰る。撤退保証と同じ層＝「深い失敗を浅くする犬」の延長）。
// ★ 致命（人間全員 downed）は当面対象外＝現行の重症帰還のまま（報告者不在の文面設計が要るため、
//   対象に含めるかは実例が出てから再裁定）。
// 【体験版のみ】体験版では行方不明・死亡を起こさない前提（EX-101。経路は塞がず、起きる確率が極めて低いだけ）。製品版を縛らない。
function battleMissingIds(battle, party) {
  if (!battle) return [];
  if (battle.outcome !== "defeat" && battle.outcome !== "stalemate") return [];
  if (partyHasElsie(party)) return [];
  const downed = battle.members.filter((m) => m.downed);
  if (downed.length === 0 || downed.length === battle.members.length) return [];
  return downed.map((m) => m.id);
}

// 行方不明の行。★ 文面は仮置きの1文・抽選なし（乱数を消費しないので、出ない報告書に影響しない）。
function missingLineText(missingIds, party) {
  const names = missingIds
    .map((id) => { const adv = party.find((a) => a.id === id); return adv ? getDisplayName(adv) : null; })
    .filter(Boolean).join("と");
  return `退く途中で${names}の姿を見失った。立っている者だけでは戻って捜せず、${names}を連れ帰れなかった。`;
}

// ── 捜索の恩（隊商）（2026-12-18・P-062）──────────────────────────────────
// 隊商を取り戻した捜索（見つけた回＝`hiddenTags.searchSuccess === true`）に出ていた者を、
// そのあとの最初の隊商護衛の報告書の出発のところで、隊商の新入りが名指しする。
// ★ 新しい状態は持たない：誰が出たかは、取り戻した捜索の報告書（`adventurerIds`）から引く。
//   「そのあとの最初の護衛」かは、報告書の棚（新しい順）で護衛・捜索2件のうち**いちばん新しいもの**が
//   取り戻した捜索かどうかで決まる（護衛を1回挟んだ／隊商を失った（stage2 の見つからなかった回）なら出ない）。
// ★ 乱数を使わない（missingLineText と同じ考え）。出ない報告書の結果・本文には一切触れない。
// ★ 文面・話し手は仮（作者が書き直す）。直す場所はこの1か所：呼び名（speaker）と3つの文。
const CARAVAN_GRATITUDE = {
  speaker: "そばかすの商隊新入り",
  // 取り戻した者が今回の護衛にいる
  here: (speaker, names) => `出発の前、${speaker}が${names}の前で足を止めた。『あのときは、捜しに来てくれて』とだけ言って、頭を下げた。`,
  // 取り戻した者は今回の護衛にいない（名簿には居る）
  away: (speaker, names) => `出発の前、${speaker}に${names}のことを聞かれた。あのとき捜しに来てくれた礼を、伝えてほしいそうだ。`,
  // エルシーが取り戻した側にいて、今回の護衛にもいる
  dog: (speaker, name) => `${speaker}は干し肉を一切れ、${name}の前に置いていった。`
};

function recoveredCaravanFinderIds() {
  const chainQuestIds = ["quest_caravan_escort", "quest_caravan_search", "quest_caravan_lastchance"];
  const last = (state.reports ?? []).find((report) => chainQuestIds.includes(report.questId));
  if (!last || last.hiddenTags?.searchChain !== true || last.hiddenTags?.searchSuccess !== true) return [];
  return Array.isArray(last.adventurerIds) ? last.adventurerIds : [];
}

function caravanGratitudeLines(party) {
  const ids = recoveredCaravanFinderIds();
  if (ids.length === 0) return [];
  const { speaker } = CARAVAN_GRATITUDE;
  // 名簿にいる者だけ（行方不明・死亡は触れない）。エルシーは人の列に入れず、犬の行で扱う
  const finders = ids.filter((id) => id !== "adv_elsie").map(getAdventurer).filter((adv) => adv && !adv.missing);
  const here = finders.filter((adv) => party.some((member) => member.id === adv.id));
  const away = finders.filter((adv) => !here.includes(adv));
  const join = (list) => list.map(getDisplayName).join("と");
  const lines = [];
  if (here.length > 0) lines.push(CARAVAN_GRATITUDE.here(speaker, join(here)));
  if (away.length > 0) lines.push(CARAVAN_GRATITUDE.away(speaker, join(away)));
  const elsie = getAdventurer("adv_elsie");
  if (ids.includes("adv_elsie") && elsie && !elsie.missing && partyHasElsie(party)) lines.push(CARAVAN_GRATITUDE.dog(speaker, getDisplayName(elsie)));
  return lines;
}

function applyMissingFromReport(report) {
  const ids = report?.hiddenTags?.missingIds;
  if (!Array.isArray(ids) || ids.length === 0) return;
  const now = Date.now();
  ids.forEach((advId) => {
    const adv = getAdventurer(advId);
    if (!adv || adv.missing) return;
    // ★ 発生時点では時計を動かさない。起点はプレイヤーが判明した時（revealMissing）。
    adv.missing = { reportId: report.id, occurredAt: now, revealedAt: null, baseMs: 0, anchorStart: null };
    adv.status = "行方不明";
    delete adv.injury; // 手当てを受ける本人がいないので、負傷は持たない
  });
}

// ── 遠征の参照（2026-09-20・EX-138）───────────────────────────────────────
// ★ 遠征は**配列**。単数を前提にした書き方（`state.expedition`）はもう無い。
function getExpeditions() {
  return Array.isArray(state.expeditions) ? state.expeditions : [];
}

function getExpeditionById(id) {
  return getExpeditions().find((expedition) => expedition.id === id) ?? null;
}

function hasExpeditions() {
  return getExpeditions().length > 0;
}

// ★ いま走っている遠征のうち、**いちばん遅く終わるものの終了時刻**。
//   行方不明の時計は「遠征が1本でもある間」進むので、上限はここになる。
function latestExpeditionRealEndMs() {
  return getExpeditions().reduce((max, expedition) => Math.max(max, expeditionRealEndMs(expedition)), 0);
}

// その依頼が**いま出ている**か（2026-09-20・EX-138 の裁定2＝同じ依頼の二重出撃は禁止）。
// 待機中の冒険者の人数（2026-09-20・EX-139）。★ 本数の上限を外したので、
//   出せるかどうかを決めるのは**人数**になった。掲示板の帯はこれを出す。
function idleAdventurerCount() {
  return state.adventurers.filter((adv) => adv.status === "待機中").length;
}

function isQuestOnExpedition(questId) {
  return getExpeditions().some((expedition) => expedition.questId === questId);
}

// 捜索チェーンに関わる依頼（隊商護衛・捜索2件）は**同時に1本まで**（EX-138 の裁定b）。
// ★ 旗は依頼データが持つ（`chainSlot`）。id の直書きで分岐しない。
function isChainQuest(quest) {
  return quest?.chainSlot === true;
}

function chainSlotBusy() {
  return getExpeditions().some((expedition) => isChainQuest(getQuest(expedition.questId)));
}

// ── 遠征が1本でも走っている区間（2026-09-20・EX-138）────────────────────────
// ★ **0本→1本で起点を置き、1本→0本で畳む。** 暦と行方不明の時計はこの区間の合計で進む。
// ⚠️ 完了のたびに所要日数を足す形（1本前提）だと、**重なった2本を二重に数える**
//   （30分＋30分＋60分を並行させると暦は2日進むが、実際に過ぎたのは1日ぶん）。
function beginExpeditionSpan(startTime) {
  if (state.worldState.expeditionAnchorStart == null) state.worldState.expeditionAnchorStart = startTime;
}

// 最後の1本が畳まれたときに区間を確定する。★ まだ走っている遠征があれば何もしない。
// `advanceCalendar` が false のときは暦だけ進めない（依頼が消えた遠征の中断＝EX-097。
// あの回は「無かったことにする」ので暦を進めない）。
function closeExpeditionSpanIfIdle(realEnd, { advanceCalendar = true } = {}) {
  if (hasExpeditions()) return;
  const start = state.worldState.expeditionAnchorStart;
  state.worldState.expeditionAnchorStart = null;
  if (start == null) return;
  const span = Math.max(0, realEnd - start);
  // 暦：区間の実時間を倍率でゲーム内時間へ戻して日数にする。
  // ★ 1本だけのときは `durationMs / 倍率 × 倍率 ÷ 1日` ＝ その依頼の所要日数で、**旧実装と一致する**。
  if (advanceCalendar) {
    state.worldState.daysPassed += (span * getDemoSpeed()) / (REAL_MINUTES_PER_GAME_DAY * MS_PER_REAL_MINUTE);
  }
  // 行方不明の時計：同じ区間を積んで止める（2026-08-18・EX-070 の扱いを区間に読み替えたもの）。
  state.adventurers.forEach((adv) => {
    const m = adv.missing;
    if (!m || m.anchorStart == null) return;
    m.baseMs = (m.baseMs ?? 0) + Math.max(0, realEnd - m.anchorStart);
    m.anchorStart = null;
  });
}

// 時計：★ 進むのは「進行中の遠征が存在する間」だけ。遠征がなければ止まる。
// baseMs＝確定済みの行動時間、anchorStart＝いま進行中の区間の開始（絶対時刻）。
// ★ demo 倍率は掛けない。遠征の完了そのものは加速で早まるので、進む量は自然に短くなる。
function expeditionRealEndMs(expedition) {
  return expedition.startTime + expedition.durationMs / getDemoSpeed();
}

function missingElapsedMs(adv, now = Date.now()) {
  const m = adv?.missing;
  if (!m) return 0;
  let ms = m.baseMs ?? 0;
  // ★ 上限は「いま走っている遠征のうち、いちばん遅く終わるもの」（2026-09-20・EX-138）。
  if (m.anchorStart != null && hasExpeditions()) {
    ms += Math.max(0, Math.min(now, latestExpeditionRealEndMs()) - m.anchorStart);
  }
  return ms;
}

function missingStage(adv, now = Date.now()) {
  if (!adv?.missing) return null;
  const ratio = Math.min(1, missingElapsedMs(adv, now) / window.masterMissingClock.limitMs);
  const stages = window.masterMissingClock.stages;
  return stages.find((s) => ratio < s.upTo) ?? stages[stages.length - 1];
}

// 判明＝プレイヤーが報告書か名簿で見た時（2026-08-18 裁定）。★ 保存は呼び出し側が行う。
function revealMissing(adv, now = Date.now()) {
  const m = adv?.missing;
  if (!m || m.revealedAt != null || m.deadAt != null) return false;
  m.revealedAt = now;
  // 判明時に別の遠征が進行中ならそこから数え始める。無ければ次の遠征の開始時から（startExpedition）。
  if (hasExpeditions() && now < latestExpeditionRealEndMs()) m.anchorStart = now;
  return true;
}

// 期限が尽きたら死亡へ遷移する（★ 今回は遷移まで。追悼画面は作らない）。
function settleMissingDeaths(now = Date.now()) {
  let changed = false;
  state.adventurers.forEach((adv) => {
    const m = adv.missing;
    if (!m || m.deadAt != null) return;
    if (missingElapsedMs(adv, now) >= window.masterMissingClock.limitMs) {
      m.deadAt = now;
      m.anchorStart = null;
      adv.status = "死亡";
      changed = true;
    }
  });
  if (changed) saveState();
}

// 段階2・3の「{名前}」＝その者と最後に同じ遠征へ出ていた者（2026-09-11・EX-072）。
// ★ 新しい値は持たない。行方不明になった当の報告書の参加者データ（report.adventurerIds）から導く。
// ★ 自分自身と、自分も行方不明・死亡の者は候補から外す（「全員行方不明」で該当者が消えるのはこのため）。
// ★ 複数いるときは参加者順＝編成順の先頭を採る（固定順。関係値ができたらそこで選び直す）。
// 該当者がいなければ受付嬢の名前を入れる（仮置き）。
function missingCompanionName(adventurer) {
  const reportId = adventurer?.missing?.reportId;
  const report = reportId != null ? state.reports.find((r) => r.id === reportId) : null;
  const companion = (report?.adventurerIds ?? [])
    .filter((id) => id !== adventurer.id)
    .map(getAdventurer)
    .filter(Boolean)
    .find((a) => !a.missing);
  return companion ? getDisplayName(companion) : (window.masterReceptionist?.name ?? "受付嬢");
}

// ★ 数字の残り時間は出さない。段階（3つ）だけ出す。死亡後は状態ピルが「死亡」を出すので段階は消す。
// ★ 2026-09-11（EX-072）にピルからカード内の行へ移した。文言が語（バッジ）から文になったので、
//   右肩のピル列に押し込むと名前の欄を潰す（実測：名簿カードで「エルネ・シェルカ」が3行に折れた）。
//   状態そのものは既存の状態ピル「行方不明」が出しているので、ここで重ねる必要はない。
function missingStageHtml(adventurer) {
  const m = adventurer.missing;
  if (!m || m.deadAt != null) return "";
  const stage = missingStage(adventurer);
  if (!stage) return "";
  let html = `<p class="missing-stage-line">${escapeHtml(stage.label)}</p>`;
  if (stage.companionLine) {
    const line = stage.companionLine.replaceAll("{名前}", missingCompanionName(adventurer));
    html += `<p class="missing-companion-line">${escapeHtml(line)}</p>`;
  }
  return html;
}

function injuryBadgeHtml(adventurer) {
  const injury = getActiveInjury(adventurer);
  if (!injury) return "";
  const remain = formatRealDuration(getInjuryRemainingMs(adventurer) / getDemoSpeed());
  const cls = injury.level === "重症" ? "injury-severe" : "injury-light";
  return `<span class="status-pill ${cls}">${escapeHtml(injury.level)}／あと${escapeHtml(remain)}</span>`;
}

// 重症は本人が断る（ボタンは塞がない＝「命じれば行く。ただし重症なら断る」）。
function departRefusalMessage(adventurerIds) {
  const now = Date.now();
  const refusing = adventurerIds.map(getAdventurer).filter(Boolean).filter((a) => isRefusingExpedition(a, now));
  if (refusing.length === 0) return null;
  const names = refusing.map(getDisplayName).map(escapeHtml).join("、");
  return `${names}は深手が癒えていません。「……この身体では、足を引っ張ります」と断られました。`;
}

function expeditionBlockedMessage(adventurerIds) {
  if (adventurerIds.length === 0) return null;
  const party = adventurerIds.map(getAdventurer).filter(Boolean);
  // ★ 固有依頼は本人が必ず行く（EX-165）。いなければ出発できない（遠征中・負傷中なら、出られるまで待つ）
  const required = getQuest(selectedQuestId)?.requiresAdventurer;
  if (required && !adventurerIds.includes(required)) {
    const adv = getAdventurer(required);
    return `${adv ? getDisplayName(adv) : "依頼した本人"}が必ず行く依頼です。編成に入れてください。`;
  }
  // ★ 固有依頼は本人と人間もう1人以上で出す（EX-169・チャット側の仮の裁定）。エルシーは数えない。
  //   台本（確定稿）が「一行は、【本人】を先頭に…」「誰かが休もうと言いかけても」と複数の人を前提にしているため
  // ★ 本人がエルシーのときは「エルシーと人間1人以上」（EX-171。エルシーは人ではないので、人の数は1人から）
  if (required) {
    const requiredAdv = getAdventurer(required);
    const needHumans = requiredAdv && !isHumanAdventurer(requiredAdv) ? 1 : 2;
    if (humanMembers(party).length < needHumans) {
      const name = requiredAdv ? getDisplayName(requiredAdv) : "依頼した本人";
      return needHumans === 1
        ? `${name}と一緒に行く人が1人要る依頼です。`
        : `${name}のほかに、人がもう1人要る依頼です（エルシーは数えません）。`;
    }
  }
  const needsCompanion = party.filter((a) => a.canSolo === false);
  if (needsCompanion.length > 0 && party.length === needsCompanion.length) {
    if (party.length === 1 && party[0].id === "adv_elsie") {
      return "エルシーはひとりでの遠征には出せません。誰かと一緒に編成してください。";
    }
    return `${needsCompanion.map(getDisplayName).join("、")}はひとりでの遠征には出せません。誰かと一緒に編成してください。`;
  }
  return null;
}

function elsiePartyLogText(quest, party, rng, reportResult = null, avoidEar = false) {
  if (!partyHasElsie(party) || rng() > 0.70) return null;

  const pool = [
    "エルシーは小走りに駆け出し、前の方を睨みながら進んだ。",
    "エルシーは風の匂いを拾うと耳を立て、しばらくその方角を見ていた。",
    "帰り道、エルシーは何度も振り返りながら、最後は先頭で門をくぐった。",
    "エルシーの白い毛には草の種がいくつもついていたが、本人はどこか満足そうだった。"
  ];

  // ★ 2026-09-15（EX-104）に `category === "救助"` の条件を外した。救助というジャンルが無くなったため。
  //   残したのは**結末＝事実の側**（保護・発見）だけ。捜索3件のうち隊商チェーン2件は人を保護しないので、
  //   ジャンルで足すと合わない行が入る。
  if (reportResult === "保護" || reportResult === "発見") {
    pool.push("エルシーは負傷者のそばを離れず、袖口をくわえて引いた。");
  }

  if (isCompanionParty(party)) {
    const hname = getDisplayName(humanMembers(party)[0]);
    pool.push(
      `${hname}のそばをエルシーが歩いた。`,
      `${hname}とエルシーは一度立ち止まり、匂いを確かめてから歩き出した。`,
      `帰り道、エルシーは何度も振り返りながら、${hname}のそばを歩いた。`
    );
  }

  // ★ 夜道 v2（2026-09-13・EX-092）。結末で昼夜を見分ける（この関数は時間帯を受け取らないため）。
  if (quest.id === "quest_lingering_light") {
    if (reportResult === "昼に灯りは出ず") {
      pool.push(
        "エルシーは道端の匂いを一通り確かめ、何も見つけないまま戻ってきた。",
        "エルシーは昼の道を一度だけ往復し、あとは荷物のそばで伏せていた。"
      );
    } else {
      pool.push(
        "エルシーは灯りの方へ耳を向けたまま、一歩も近づこうとしなかった。",
        "エルシーは低く唸り、灯りと冒険者のあいだで足を止めた。",
        "エルシーは暗がりで列の最後尾を保ち、離れた者の匂いを追い続けた。"
      );
    }
  }

  if (quest.id === "quest_wedding_support") {
    pool.push(
      "エルシーは会場の端で伏せ、子どもたちに撫でられても静かにしていた。",
      "エルシーは年配の客の歩みに合わせて、廊下の先で立ち止まって待っていた。",
      "エルシーはおなかを撫でてほしそうに横になり、慎ましく前足を上げた。",
      "エルシーは宴会場の角で伏せ、出入りする足音を一つずつ確かめていた。"
    );
  }

  if (quest.id === "quest_letter") {
    pool.push(
      "エルシーは古い家の前で鼻を鳴らし、扉の隙間をしばらく嗅いでいた。",
      "エルシーは封筒を持つ手元を見上げ、歩き出すまで静かに待っていた。",
      "宛先の家が空き家だと分かると、エルシーは玄関先で一度だけ耳を立てた。"
    );
  }

  if (quest.id === "quest_old_bridge_repair") {
    pool.push(
      "エルシーは橋のたもとで耳を立て、水音と足音のする方を交互に見ていた。",
      "エルシーは岸の草むらで鼻を鳴らし、小川の匂いをしばらく追っていた。",
      "エルシーは橋のたもとで伏せ、作業の合図があるまで動かなかった。"
    );
  }

  if (quest.id === "quest_church_patrol") {
    pool.push(
      "エルシーは花壇の前で鼻を低くし、礼拝堂の方角だけを見ていた。",
      "エルシーは鐘楼の下で足を止め、風に揺れる鐘の音だけを耳にしていた。",
      "エルシーは礼拝堂の扉の方を一度見て、すぐに同行者のそばへ戻った。",
      "エルシーは境界の外側で立ち止まり、足跡の匂いを短く確かめた。",
      "エルシーは小さな灯りの方を見上げたが、吠えずに振り返った。"
    );
  }

  if (quest.id === "quest_herb_delivery") {
    pool.push(
      "エルシーは薬草の匂いが気になるのか、包みの近くで一度だけ鼻を鳴らした。",
      "エルシーは休むたびに荷物のそばで伏せ、出発の合図まで待っていた。",
      "エルシーは道中、何度も振り返りながら歩いた。"
    );
  }

  if (quest.id === "quest_missing_herbalist") {
    pool.push(
      "エルシーは草むらの前で鼻を低くし、同じ場所を何度も嗅いでいた。",
      "エルシーは森の入口で耳を立て、浅い草の揺れだけを追っていた。",
      "エルシーは捜索のあいだ、保護対象のそばから離れなかった。"
    );
  }

  if (quest.id === "quest_evening_market_escort") {
    pool.push(
      "エルシーは親子の少し後ろを歩き、子どもが立ち止まるたびに振り返った。",
      "エルシーは夕暮れの街道で耳を立て、近づく足音だけを確かめていた。",
      "エルシーは子どもの歩幅に合わせ、門の前までそばを離れなかった。"
    );
  }

  if (quest.id === "quest_old_stele_rubbing") {
    pool.push(
      "エルシーは石碑の足元を嗅いでから、道の方を見て耳を立てた。",
      "エルシーは拓本作業のあいだ、石碑から離れず伏せていた。",
      "エルシーは旧街道の分岐を見て、一度だけ低く唸った。"
    );
  }

  // ★ 条件から `category === "戦闘"` を外した（2026-09-13・EX-092）。ここの文は『なにか』＝
  //   畑・納屋の固有名を含むので、同じ category の依頼が増えると語彙が流れ込む
  //   （夜道 v2 の相手は「灯り」で、昼は交戦すらしない）。**依頼IDで名指しする。**
  if (quest.id === "quest_field_mystery" || quest.id === "quest_barn_bite") {
    pool.push(
      "エルシーは『なにか』が跳ねるたびに耳を立て、足元を小さく回って距離を取った。",
      "エルシーは低く唸りながら、『なにか』と冒険者の間に立とうとした。",
      "エルシーは吠えて相手の気を引いたが、決して前には出すぎなかった。",
      "エルシーは戦闘の間、短く吠えて相手の注意を引いていた。",
      "エルシーは前に出る者の陰に回り込み、吠えながら足元を走った。"
    );
  }

  if (quest.id === "quest_field_mystery") {
    pool.push(
      "エルシーは畝の間を駆け抜け、逃げる影の方角だけを追った。",
      "エルシーは畑の端で吠え、畝から離れようとする動きを後押しした。"
    );
  }

  if (quest.id === "quest_barn_bite") {
    pool.push(
      "エルシーは納屋の入口で鼻を鳴らし、床板の隙間をしばらく嗅いでいた。",
      "エルシーは納屋の角で低く唸り、藁の匂いを追っていた。"
    );
  }

  if (quest.category === "探索" || quest.category === "調査") {
    pool.push(
      "エルシーは草むらの前で立ち止まり、鼻先を低くして匂いを確かめた。",
      "エルシーは何もない場所で一度だけ低く唸った。",
      "エルシーは足跡を追うように数歩進み、すぐに振り返って冒険者を待った。"
    );
  }

  // ★ 隣の酒場への買い出しは、届け先がギルドそのもの。樽を届けたあとに「帰り道」と書くと順番が崩れる（EX-172【4】）。
  //   選んだ文を差し替えるだけにして、候補の数（＝乱数の引き方）は変えない。
  let line = pickOne(pool, rng);
  // ★ 本文にもうエルシーの耳の行があるときは、耳の行を重ねない（2026-11-11・作者の返事）。
  //   引いた位置から順に、耳の出ない文を選び直す（乱数は引かない・行数は変わらない）
  if (avoidEar && line?.includes("耳")) {
    const at = pool.indexOf(line);
    const alt = pool.map((_, k) => pool[(at + 1 + k) % pool.length]).find((t) => !t.includes("耳"));
    if (alt) line = alt;
  }
  if (quest.id === "quest_tavern_errand" && line?.startsWith("帰り道、")) {
    return line.replace("帰り道、", "樽を下ろしたあと、").replace("最後は先頭で門をくぐった", "最後は先頭で受付の脇へ向かった");
  }
  return line;
}

function withElsieLog(report, quest, party, rng) {
  if (!report || !partyHasElsie(party)) return report;
  const elsieName = getDisplayName(getAdventurer("adv_elsie") ?? { name: "エルシー" });
  const hasEar = (report.logs ?? []).some((l) => ((l.text ?? "").includes("エルシー") || (l.text ?? "").includes(elsieName)) && (l.text ?? "").includes("耳"));
  const line = elsiePartyLogText(quest, party, rng, report.result, hasEar);
  if (!line) return report;
  const logs = [...report.logs];
  const insertAt = logs.length > 0 && logs[logs.length - 1].kind === "afterglow" ? logs.length - 1 : logs.length;
  logs.splice(insertAt, 0, { kind: "drama", text: line });
  return { ...report, logs };
}

function getQuest(id) {
  return state.quests.find((quest) => quest.id === id);
}

function getItem(id) {
  return state.items.find((item) => item.id === id);
}

function getAdventurer(id) {
  return state.adventurers.find((adv) => adv.id === id);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// onclick の中の文字列リテラルに値を埋めるときに使う（2026-09-17・EX-116）。
// ⚠️ `escapeHtml` だけでは足りない。属性の中身はブラウザが先に実体参照を戻すので、
//    `&#039;` は `'` に戻り、**JS の文字列がそこで閉じてしまう**（実例：名前に `'` を入れると
//    生態目録のカードの「編集」が `missing ) after argument list` で死に、その記録は二度と開けなくなった）。
// ★ 順序が肝心：**先に JS のエスケープ、そのあと HTML のエスケープ**。
//    ⚠️ 逆にすると、HTML のエスケープで `'` が `&#039;` に化けたあとなので、
//    **JS のエスケープが `'` を見つけられない**（実測：`O'B & C` は
//    JS→HTML で `O\&#039;B &amp; C`、HTML→JS では `O&#039;B &amp; C` にしかならず、
//    後者はブラウザが復号した時点で裸の `'` に戻って文字列が閉じる）。
//    ※ `&` が二重に変換されるわけではない（2026-09-17 のセルフレビューで訂正）。
// ★ **シングルクォートの文字列リテラル専用**（`'...'`）。`"` とバックティックは
//    JS の側ではエスケープしていないので、`"..."` やテンプレートリテラルには使わない。
function escapeJsArg(value) {
  return escapeHtml(
    String(value ?? "")
      .replaceAll("\\", "\\\\")
      .replaceAll("'", "\\'")
      .replaceAll("\r", "\\r")
      .replaceAll("\n", "\\n")
  );
}

// 依頼が見つからない遠征を畳む（2026-09-14・EX-097）。**中断であって失敗ではない。**
// ★ 起きるのは**依頼を入れ替えたとき**——v2 へ作り直す／実験的な依頼を足して消す。
//   2026-09-14 の夜道 v1 の退避（EX-096）で実際に踏める形が残った。
// ★ 冒険者は失わせない（「プレイヤーを責めない」）。暦も進めない。報告書も作らない——
//   死んだ `questId` の報告書を残すと、解放条件（`getClearedQuestIds`）と報告メモに
//   その id が混ざり、**画面が落ちなくなる代わりに記録が汚れる**。
function abortExpeditionWithoutQuest(lost) {
  console.warn(`依頼 "${lost.questId}" が見つかりません。進行中の遠征を中断し、冒険者を待機中に戻しました。`);
  lost.adventurerIds.forEach((id) => {
    const adv = getAdventurer(id);
    if (adv && !adv.missing) adv.status = "待機中"; // ★ 行方不明者は「待機中」に戻さない
  });
  removeExpedition(lost.id);
  // ★ 行方不明の時計は、この遠征ぶんを積んでから止める（EX-070 の完了時と同じ扱い）。
  //   ⚠️ 暦は進めない——この回は**無かったことにする**のが EX-097 の扱い。
  closeExpeditionSpanIfIdle(Math.min(Date.now(), expeditionRealEndMs(lost)), { advanceCalendar: false });
  settleDeadEnd(); // 中断でも遠征費は払ったまま（P-003）
  saveState();
}

function removeExpedition(id) {
  state.expeditions = getExpeditions().filter((expedition) => expedition.id !== id);
}

// ★ 同時遠征（2026-09-20・EX-138）。**走っている遠征を1本ずつ見て、終わったものから畳む。**
//   ⚠️ 畳む途中で `state.expeditions` が変わるので、**複製を回す**。
//   ★ 順序は出発順（配列の順）で決まる。同じ瞬間に2本終わっても入れ替わらない。
function checkExpeditionCompletion() {
  if (!hasExpeditions()) return;
  getExpeditions().slice().forEach((expedition) => completeExpeditionIfDue(expedition));
}

function completeExpeditionIfDue(expedition) {
  if (!getExpeditionById(expedition.id)) return; // 既に畳まれている
  // ★ 依頼が引けない遠征は、所要時間を待たずにここで畳む（2026-09-14・EX-097）。
  //   放置すると `generateReport` が落ち、`render()` が毎秒失敗して**画面ごと出なくなる**。
  if (!getQuest(expedition.questId)) {
    abortExpeditionWithoutQuest(expedition);
    return;
  }
  // durationMs は素の値を保存し、比較時に倍率を掛ける（出発済みの遠征も加速できる）。
  const elapsed = (Date.now() - expedition.startTime) * getDemoSpeed();
  if (elapsed < expedition.durationMs) return;

  const report = generateReport(expedition);
  appendPresenceLogToReport(report, expedition);
  appendPartyBanterToReport(report, expedition);
  appendGrowthLogToReport(report, expedition);
  // ★ 過去の段が開いたら末尾に1行（2026-09-24・EX-146）。この回を足した数で見るので、棚に入れる前に呼ぶ。
  appendPastSignalToReport(report, expedition);
  // ★ 名前の参照化 第二段（2026-09-17・EX-121）。**全部の行が揃ってから**通す。
  //   在席ログ・掛け合い・成長ログも報告書の本文なので、足し終わったあとに置き換える。
  applyNamedTargetToReport(report);
  // ★ 報酬（2026-09-23・EX-144）。**報告書の生成が終わってから**帳簿につける（本文には触らない）。
  //   報告書には「この遠征で動いた金」だけを記録として残す（画面の帳簿は8行で流れるので）。
  //   ⚠️ 出発時の遠征費を持たない遠征（金の実装より前に出発した旧セーブ）は、報酬も0として畳む。
  const questForMoney = getQuest(expedition.questId);
  const feePaid = Number.isFinite(expedition.fee) ? expedition.fee : 0;
  const reward = Number.isFinite(expedition.fee) ? questReward(questForMoney, report.result, feePaid) : 0;
  report.money = { fee: feePaid, reward };
  receiveReward(reward, questForMoney?.title ?? null, expedition.id, expedition.questId);
  // ★ 在庫（2026-09-23・EX-144）：買い出しなら書き付けの品を買い、そうでなければ持ち出した品を棚へ戻す。
  settleShopping(expedition, report);
  returnItemsToStock(expedition, report);
  state.reports.unshift(report);

  // 隊商護衛失敗 → 捜索チェーン起動（state変異はここに集約する）
  if (report.hiddenTags?.caravan && (report.hiddenTags?.branch === "fail" || report.hiddenTags?.branch === "bail") && !state.searchChain) {
    state.searchChain = { stage: 1, sourceReportId: report.id };
  }

  // 捜索依頼の報告 → チェーンの進行・解決
  if (report.hiddenTags?.searchChain) {
    const { searchStage, searchSuccess } = report.hiddenTags;
    if (searchSuccess === true) {
      state.searchChain = null;
    } else if (searchStage === 1) {
      if (state.searchChain) state.searchChain.stage = 2;
    } else if (searchStage === 2) {
      state.searchChain = null;
      state.worldState.attachmentScore -= 2; // 隊商ロストの恒久ペナルティ
    }
  }

  // ★ 帰還の通知は行列に積む（2026-09-20・EX-138）。1件しか持たない形だと、
  //   **同時に2本帰ったときに片方の「帰還を確認する」が黙って消える**。
  if (!Array.isArray(state.activeResultReportIds)) state.activeResultReportIds = [];
  state.activeResultReportIds.push(report.id);
  applyInjuriesFromReport(report); // 負傷は依頼をまたいで残る（第3段階）
  applyMissingFromReport(report); // 行方不明は依頼をまたいで残る（EX-070）
  expedition.adventurerIds.forEach((id) => {
    const adv = getAdventurer(id);
    if (adv && !adv.missing) adv.status = "待機中"; // ★ 行方不明者は「待機中」に戻さない
  });
  removeExpedition(expedition.id);
  // ★ 暦と行方不明の時計は**区間の合計**で進む（2026-09-20・EX-138）。
  //   最後の1本が畳まれたときだけ確定し、まだ走っている遠征があれば区間は続く。
  closeExpeditionSpanIfIdle(expeditionRealEndMs(expedition));
  settleMissingDeaths();
  // ★ 金の出入りが済んだあと（掲示板を見られるようになる前）に行き止まりを見る（2026-11-23・P-003）
  settleDeadEnd();
  saveState();
}

// ── 記録員バッジ（2026-08-09・EX-065）──────────────────────────────────────
// ★ 常に画面の隅にあること自体が意味を持つ（裏設定側の終了条件）。数字も未読件数も付けない。
// ★ 出すのは「記録係の名前」と「就任の日付」だけ。気質など他の情報は出さない。

function getAppointedAt() {
  const value = state.player?.appointedAt;
  return typeof value === "number" ? value : null;
}

// 就任日は日付だけ出す（時刻は出さない）。読了ハンコと同じく Asia/Tokyo で固定する。
function appointedDateText() {
  const at = getAppointedAt();
  if (!at) return "";
  try {
    return new Date(at).toLocaleDateString("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric", month: "long", day: "numeric"
    });
  } catch (_) { return ""; }
}

// ★ バッジを「持っているか」（P-035・仮・作者未確認）。持っているのは、面接を終えて就任してから、運営不能で受付嬢が
//   「あ、記録員バッジは返却してくださいね。」（運営不能の最後の1ページ）を言うまで。
//   - 面接の途中（バッジを見せる場面を含む）は持っていない：所持は面接の終わりで確定する（interviewBadgeHtml の注）。
//   - 返却のあとは持っていない：言い終えたページを開いている間は出さない。ページは保存しない画面だけの状態なので、
//     読み込み直すと会話が最初から始まり、バッジも最後のページまで戻る（会話をやり直す形）。
//   ★ 持っていないあいだは、バッジも、システムメニューも、そこにある「記録を綴じる」も無い（綴じる入口はここだけ）。
function hasRecorderBadge() {
  if (state.player?.interviewDone !== true) return false;
  if (state.gameOver && gameOverReceptionLast()) return false;
  return true;
}

// システムメニュー（2026-12-04・P-035。★ 見出し・並びの文字は今ある語だけ。仮・作者未確認）
//   中身は2つ：記録員の紙片（記録員／名前／就任日。以前バッジの下に開いていた紙片と同じ）と、記録を綴じる（手動セーブ）。
//   ★ 「記録を綴じる」の入口はここだけ（ホームのペンの目次・ホームのカードからは外した）。綴じる処理（bindRecord）は変えていない。
//   ★ いつでも綴じられる（CURRENT_SPEC「記録を綴じる」）。以前ホームのカードは最初の報告書を開くまで出さなかったが、メニューの項目は常に出す。
//   ★ 2026-12-05・P-038（仮・作者未確認）：入口が右上のバッジから部屋のペンに替わった。上から 記録員の紙片／記録を綴じる／報告メモ。
//     報告メモは以前ペンの目次（吹き出し）にあった項目で、開く先は同じ（setRoute("observations")）。
//     バッジを持っていないとき（hasRecorderBadge が偽）は、紙片と記録を綴じるは出さず、報告メモだけ。
function renderSystemMenu() {
  const dateText = appointedDateText();
  const held = hasRecorderBadge();
  screenHost().innerHTML = `
    ${held ? `<section class="card system-menu-slip">
      <div class="card-body">
        <p class="recorder-badge-role">記録員</p>
        <p class="recorder-badge-name">${escapeHtml(state.player?.name ?? "記録員")}</p>
        <p class="recorder-badge-date">${dateText ? `就任　${escapeHtml(dateText)}` : ""}</p>
      </div>
    </section>
    ${bindCardHtml()}` : ""}
    <section class="card system-menu-memo">
      <div class="card-body">
        <button class="secondary-button" type="button" data-system-menu-memo onclick="setRoute('observations')">報告メモ</button>
      </div>
    </section>`;
}

// ── タイトル画面（P-042）。部屋の今の季節・時刻の絵を背景に、題名・ボタン1つ・（P-043 の）「ホーム画面に置く」の空き。★ 文字・帯・位置は仮 ──
//   背景は部屋の絵（assets/web/home）の今の層を1枚そのまま使う（新しい絵は作らない）。スマホ縦は左右が切れるので、受付嬢の位置（ROOM_RECEPTIONIST_CENTER）を中心にする。
//   直す場所：題名・ボタンの文字＝下の TITLE_TEXT／帯・位置＝style.css の .title-*
//   題名（作者 2026-12-07 23:04 確定。出し方は仮）：小さい行＝author、大きい行＝name。■■■■ は文字の「■」4つのまま（意味づけ・演出はしない）。地方名の置き場は作らない。
const TITLE_TEXT = { author: "西端ギルド記録員■■■■著", name: "地域の生態とその果てについて", start: "はじめる", resume: "つづきから" };
function titleBackgroundFile() {
  const season = roomSeasonNow();
  const W = roomWeights(season, roomHourNow());
  const t = ["morning", "noon", "evening"].reduce((best, k) => (W[k] > W[best] ? k : best), "noon");
  return roomLayerFiles(season, t).st;
}
function renderTitle() {
  const el = document.getElementById("titleScreen");
  if (!el) { titleOpen = false; return; } // 置き場が無ければ飛ばす（遊べなくならないように）
  if (el.dataset.ready === "1") return;
  el.dataset.ready = "1";
  el.innerHTML = `
    <img class="title-bg" src="${ROOM_ASSET_DIR}${titleBackgroundFile()}" alt="" draggable="false">
    <div class="title-band">
      <p class="title-author">${TITLE_TEXT.author}</p>
      <h1 class="title-name">${TITLE_TEXT.name}</h1>
      <button class="primary-button title-start" type="button">${TITLE_HAS_SAVE ? TITLE_TEXT.resume : TITLE_TEXT.start}</button>
      <div id="titleInstallSlot" class="title-install-slot" hidden></div>
    </div>`;
  el.querySelector(".title-start").addEventListener("click", closeTitle);
  renderInstallSlot(); // 「ホーム画面に置く」（P-043）。置ける端末のときだけ出す
  el.hidden = false;
  document.body.classList.add("title-open");
  el.querySelector(".title-start").focus({ preventScroll: true });
  startTitlePan(el);
}
// ── タイトルの背景を左右に往復させる（2026-12-09・P-052。★ 速さ・形は仮＝作者が見て決める）──
//   部屋の絵を画面の高さに合わせて置き（cover）、横にはみ出す分（--title-pan）だけ、左端から右端、右端から左端へ、を繰り返す。
//   動かすのは transform だけ（スクロール位置は動かさない）。速さ（片道の秒数）は style.css の --title-pan-duration の1か所。
//   はみ出さない画面（PC の広い画面など）では --title-pan が 0 になり、動かさない。動きを減らす設定の人にも CSS 側で動かさない（左端で止める）。
//   ★ 部屋の押せる枠・札は、タイトルの背景（絵の1枚）には元から無い。ここでも足さない。
function layoutTitleBg(el) {
  const img = el.querySelector(".title-bg");
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const cw = el.clientWidth, ch = el.clientHeight;
  if (!cw || !ch) return;
  const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight); // cover（今までと同じ。高さに合わせ、足りなければ幅に合わせる）
  const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
  const pan = +Math.max(0, w - cw).toFixed(2); // 横にはみ出す分（丸めない＝右端でちょうど画面の端に合う）
  img.style.width = w.toFixed(2) + "px";
  img.style.height = h.toFixed(2) + "px";
  img.style.top = ((ch - h) / 2).toFixed(2) + "px"; // 縦は真ん中（今までの object-position 50%）
  img.style.setProperty("--title-pan", pan + "px");
  img.classList.toggle("title-bg-pan", pan > 1);
}
let titlePanCleanup = null;
function startTitlePan(el) {
  if (titlePanCleanup) titlePanCleanup();
  const img = el.querySelector(".title-bg");
  if (!img) return;
  const apply = () => layoutTitleBg(el);
  window.addEventListener("resize", apply);
  img.addEventListener("load", apply);
  titlePanCleanup = () => { window.removeEventListener("resize", apply); img.removeEventListener("load", apply); titlePanCleanup = null; };
  apply(); // 絵が読み込み済みならすぐ。まだなら load で
}
// ── 「ホーム画面に置く」（2026-12-08・P-043。★ 文言はすべて仮＝作者未確認。ボタンの名前だけ作者の言葉）──
//   タイトル画面の #titleInstallSlot に出す。出し分け：
//   ・すでにホーム画面から開いている（standalone）→ 出さない
//   ・Android の Chrome など（beforeinstallprompt が来た）→ 押すとその案内を出す（使えるのは1回きり）
//   ・iPhone・iPad の Safari → 押すと「共有ボタン → ホーム画面に追加」の手順を出す（案内を呼ぶ道具が無いので、手順の文だけ）
//   ・どちらにも当たらない（PC・iPhone の Chrome など）→ 出さない
//   ★ beforeinstallprompt は app.js より先に来うるので、index.html の head が先に受けて預ける（window.__earlyInstallPrompt）。ここは起動時にそれを引き取り、あとから来る分は下の listener で受ける。
const TITLE_INSTALL_TEXT = {
  button: "ホーム画面に置く",
  iosSteps: "共有ボタン（四角から上向きの矢印）を押して、「ホーム画面に追加」を選んでください。",
  iosNote: "Safari で遊んだ記録は、ホーム画面から開くと引き継がれません。"
};
let installPromptEvent = window.__earlyInstallPrompt || null; // index.html の head が先に受けて預けたもの（app.js より先に来ていた分）
function isStandaloneDisplay() {
  try {
    return window.matchMedia?.("(display-mode: standalone)").matches === true || navigator.standalone === true;
  } catch (_) { return false; }
}
function isIosSafari() {
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPadOS はデスクトップ表示だと Macintosh を名のる
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua); // 他のブラウザ・アプリ内の表示は手順が違うので出さない
}
function installMode() {
  if (isStandaloneDisplay()) return null;
  if (installPromptEvent) return "prompt";
  return isIosSafari() ? "ios" : null;
}
function renderInstallSlot() {
  const slot = document.getElementById("titleInstallSlot");
  if (!slot || !titleOpen) return;
  const mode = installMode();
  if (!mode) { slot.hidden = true; slot.dataset.mode = ""; slot.replaceChildren(); return; }
  if (slot.dataset.mode === mode) { slot.hidden = false; return; } // 描き直さない（押し損じを防ぐ）
  slot.dataset.mode = mode;
  slot.innerHTML = mode === "ios"
    ? `<button class="secondary-button title-install" type="button" aria-expanded="false">${TITLE_INSTALL_TEXT.button}</button>
       <div class="title-install-guide" hidden><p>${TITLE_INSTALL_TEXT.iosSteps}</p><p>${TITLE_INSTALL_TEXT.iosNote}</p></div>`
    : `<button class="secondary-button title-install" type="button">${TITLE_INSTALL_TEXT.button}</button>`;
  const button = slot.querySelector(".title-install");
  if (mode === "ios") {
    const guide = slot.querySelector(".title-install-guide");
    button.addEventListener("click", () => {
      guide.hidden = !guide.hidden;
      button.setAttribute("aria-expanded", guide.hidden ? "false" : "true");
    });
  } else {
    button.addEventListener("click", async () => {
      const event = installPromptEvent;
      if (!event) return;
      installPromptEvent = null; // 案内を呼べるのは1回きり
      try { await event.prompt(); await event.userChoice; } catch (_) { /* 案内が出せなくても遊べる */ }
      renderInstallSlot();
    });
  }
  slot.hidden = false;
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault(); // ブラウザ自前の案内は出さない（出すのはタイトルのボタンだけ）
  installPromptEvent = event;
  renderInstallSlot();
});
window.addEventListener("appinstalled", () => { installPromptEvent = null; renderInstallSlot(); });

function closeTitle() {
  if (!titleOpen) return;
  titleOpen = false;
  if (titlePanCleanup) titlePanCleanup();
  const el = document.getElementById("titleScreen");
  if (el) { el.hidden = true; el.replaceChildren(); el.dataset.ready = ""; }
  document.body.classList.remove("title-open");
  render(); // 今までの最初の画面（面接・ホーム）
}

function render() {
  checkExpeditionCompletion();
  clearRecoveredInjuries(); // 回復はオフライン中も進む（絶対時刻で判定するため）
  settleMissingDeaths(); // 行方不明の期限切れ→死亡（EX-070。時計は遠征がある間だけ進んでいる）
  // タイトル画面（P-042）：上の3行（閉じている間の帰還・回復・行方不明）は今までどおり先に済ませてから、面接・ホームの前で止める。
  //   1秒ごとの描き直しで毎回作り直さない（renderTitle は出ていれば何もしない）
  if (titleOpen) { renderTitle(); return; }
  // P-038：メニューの入口は部屋のペンで、バッジを持っていなくても開ける（持っていないあいだは報告メモだけ。renderSystemMenu）。
  //   ただし面接の途中はホームを描かないので、ペンも無い（メニューも開けない）。
  if (route === "menu" && !state.player?.interviewDone) route = "home";

  // オープニング面接が未完なら、他の画面より先に面接シーンを出す（ゲート）。
  if (!state.player || !state.player.interviewDone) {
    renderInterview();
    scrollToInterviewWindowIfMoved();
    return;
  }

  // 見た目の「書類そのもの」を当てる画面（EX-154）。画面ごとに足していく。
  document.body.dataset.look = PAPER_LOOK_ROUTES.includes(route) ? "paper" : "";
  if (route !== "report") resetReportTyping(); // 報告書を離れたら文字送りの進みを捨てる（開き直したら最初から）
  if (route !== "report") stampedNowReportId = null; // 判子の直後の表示も、画面を離れたら捨てる
  if (route !== "home" && !screenOverlayOpen()) roomState.fadeArmed = true; // ホームを離れたら、次に開くとき受付嬢をフェードで出す（P-015）。重ね窓（P-033）のあいだは部屋が残るので離れていない

  // ★ 運営不能（P-050 の追記2）：受付嬢の窓が自動で開いて出る（押さなくても出る＝見落とさせない）。開くのは、運営不能になった最初にホームを描くとき1度だけ
  //   （閉じたあとは、受付嬢か吹き出しを押せばまた開く。閉じさせない形にすると、部屋を見られなくなる）
  if (!state.gameOver) gameOverWindowShown = false;
  else if (!gameOverWindowShown && route === "home") { gameOverWindowShown = true; noticeOpenId = null; route = "notices"; }
  syncScreenOverlay(); // 重ね窓を開ける・閉じる（P-033）。画面の描画より前に
  if (route === "home" || screenOverlayOpen()) renderHome(); // 窓が開いているときは部屋だけ（renderHome の先頭）
  if (screenOverlayJustClosed) { screenOverlayJustClosed = false; roomReturnedFromWindow(); }
  if (route === "quests") renderQuests();
  if (route === "adventurers") renderAdventurers();
  if (route === "observations") renderObservations();
  if (route === "ecology") renderEcologyRecord();
  if (route === "ledger") renderLedger();
  if (route === "reports") renderReports();
  if (route === "notices") renderNotices();
  if (route === "expeditions") renderExpeditions();
  if (route === "report") renderReportDetail(state.activeReportId);
  if (route === "result") renderResult(nextResultReportId());
  if (route === "menu") renderSystemMenu();
}

// 重ね窓の開け閉め（P-033）。★ 窓の位置（P-038）：帯を消したので、PC もスマホも画面いっぱいの上から（CSS の .screen-overlay）。
let screenOverlayWasOpen = false;
let screenOverlayJustClosed = false; // 窓を閉じた直後の1回（render が部屋を描いたあとで roomReturnedFromWindow を呼ぶ）
function syncScreenOverlay() {
  const open = screenOverlayOpen();
  if (screenOverlayWasOpen && !open) screenOverlayJustClosed = true;
  screenOverlayWasOpen = open;
  document.body.classList.toggle("screen-open", open);
  if (screenOverlayEl.hidden === open) screenOverlayEl.hidden = !open;
  if (!open) {
    if (screenBodyEl.firstChild) screenBodyEl.replaceChildren(); // 閉じたら中身を捨てる（ホームと二重に持たない）
    return;
  }
}
document.getElementById("screenClose")?.addEventListener("click", () => setRoute("home"));
screenOverlayEl?.addEventListener("click", (event) => { if (event.target === screenOverlayEl) setRoute("home"); }); // 窓の外（暗い所）
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !screenOverlayOpen()) return;
  if (document.querySelector(".ecology-record-overlay.open")) return; // 生態目録の編集ドロワーが先に閉じる
  setRoute("home");
});

// ★ 面接の段・ページが進んだら、会話の窓が見える位置まで動かす（2026-10-23・作者の指摘）。
//   1秒ごとの描き直しでは動かさない（段とページが変わったときだけ）。最初の描画でも動かさない。
let lastInterviewViewKey = null;
function scrollToInterviewWindowIfMoved() {
  const key = `${interviewStep}:${speechWindowPage[`iv${interviewStep}`] ?? 0}`;
  const moved = lastInterviewViewKey !== null && key !== lastInterviewViewKey;
  lastInterviewViewKey = key;
  if (!moved) return;
  document.querySelector(".speech-window")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
}

// ── 面接の受付嬢の立ち絵（2026-11-29・P-023。★ 出し分けは仮＝作者未確認）──────────────
//   絵は3枚（assets/portrait/）：a＝面接中・口あき／b＝面接中・口とじ／c＝採用です（笑顔・両手を合わせる）。
//   b は a の口だけを差し替えた絵なので、a と b を入れ替えると口パクになる。
//   ★ 会話の窓に文字送りは無い（1ページを丸ごと出す）ので、口パクは「ページが変わった直後に a を短く出して b に戻す」形にする。
//   ★ c に切り替えるのは台本の「合格です！」から（step 5 の2ページ目。「……いたしません！」の溜めのあとの行）。面接の終わりまで c のまま。
//   ★ 変えるのは面接の枠だけ。ほかの5画面の受付嬢の枠（.reception-portrait のまま）には入れない。
const INTERVIEW_PORTRAIT_FACES = ["a", "b", "c"]; // 面接の枠に置く顔の基本の3枚（表で別の顔を選んだときだけ、その顔も足す）

// ── 立ち絵の出し方の表（2026-12-04・P-037。★ 値と場面の分け方は仮＝相談チャットの仮決め・作者未確認）──────────────
//   顔が変わるときは「フェードアウト → フェードイン」。場面ごとに、出す顔・消える時間・出る時間・重ねるか・間（ミリ秒）を1か所の表に持つ。
//   ★ 作者は ?dev=1 のホームの「立ち絵の出し方」で数字を変えて見られる（変えた値は DEV 専用の鍵に残る。?dev=1 なしでは読まない・効かせない）。
//   ★ 口パク（a⇔b）はフェードにしない（今までどおり即入れ替え）。動きを減らす設定のときは、ゲームの中ではフェードせず即入れ替え。
//   from＝前に出ている顔（null＝何も出ていない。消える時間は効かない）。face＝出す顔（5枚から）。
//   overlap が真なら、消えるのと出るのを同時に始める（重ねる）。偽なら、消え終わって gap ミリ秒あけてから出る。
const PORTRAIT_FACE_FILES = {
  a: "uketsuke-interview-a.webp", b: "uketsuke-interview-b.webp", c: "uketsuke-interview-c.webp",
  smile: "uketsuke-smile.webp", think: "uketsuke-think.webp"
};
const PORTRAIT_FACE_LABELS = { a: "面接中・口あき", b: "面接中・口とじ", c: "採用です", smile: "通常の笑顔", think: "考える顔" };
const PORTRAIT_FADE = [
  { id: "enter", label: "面接で最初に出るとき", from: null, face: "a", out: 200, in: 250, overlap: false, gap: 0 },
  { id: "hired", label: "面接中 → 「合格です！」", from: "b" /* 口パクがあったときの前の顔。P-059 以降は enter の顔（fromOf） */, face: "c", out: 200, in: 250, overlap: false, gap: 0 }
];
const PORTRAIT_FADE_MAX_MS = 3000;
const PORTRAIT_FADE_DEV_KEY = "expeditionGuildLogMockDevPortraitFade" + STORAGE_SUFFIX;
function portraitFadeClean(v, base) {
  const ms = (x, d) => (Number.isFinite(x) ? Math.min(PORTRAIT_FADE_MAX_MS, Math.max(0, Math.round(x))) : d);
  return {
    face: Object.prototype.hasOwnProperty.call(PORTRAIT_FACE_FILES, v?.face) ? v.face : base.face,
    out: ms(v?.out, base.out),
    in: ms(v?.in, base.in),
    overlap: typeof v?.overlap === "boolean" ? v.overlap : base.overlap,
    gap: ms(v?.gap, base.gap)
  };
}
function loadPortraitFadeDev() {
  if (!DEV_MODE) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(PORTRAIT_FADE_DEV_KEY) || "{}");
    const out = {};
    for (const row of PORTRAIT_FADE) if (raw?.[row.id]) out[row.id] = portraitFadeClean(raw[row.id], row);
    return out;
  } catch (_) { return {}; }
}
let portraitFadeDev = loadPortraitFadeDev(); // id → { face, out, in, overlap, gap }（触った場面だけ）
function savePortraitFadeDev() {
  try {
    if (Object.keys(portraitFadeDev).length === 0) localStorage.removeItem(PORTRAIT_FADE_DEV_KEY);
    else localStorage.setItem(PORTRAIT_FADE_DEV_KEY, JSON.stringify(portraitFadeDev));
  } catch (_) { /* 私用モード等：画面の中だけで変える */ }
}
// 今の場面の値（表の値。?dev=1 で変えていれば、その値）
function portraitFadeNow(id) {
  const base = PORTRAIT_FADE.find((r) => r.id === id);
  const o = DEV_MODE ? portraitFadeDev[id] : null;
  return o ? { ...base, ...o } : base;
}
function setPortraitFadeDev(id, patch) {
  portraitFadeDev[id] = portraitFadeClean({ ...portraitFadeNow(id), ...patch }, PORTRAIT_FADE.find((r) => r.id === id));
  savePortraitFadeDev();
}
// フェードを流す。★ 枠の中の img（data-f が顔）の透明度に、inline の transition で動きを付ける。ゲームの面接の枠と ?dev=1 の見本の枠が同じこの関数を通る（描き方を2通り持たない）。
//   fromFace が null か toFace と同じなら、消える側は無い。戻り値＝全部が終わるまでのミリ秒。
//   keep が真（見本の枠）なら、終わっても最後の状態のまま。偽（面接の枠）なら inline を外し、data-face の規則に任せる（口パクの即入れ替えを邪魔しない）。
function portraitFadeRun(frame, imgSel, fromFace, toFace, spec, keep) {
  const imgs = {};
  frame.querySelectorAll(imgSel).forEach((i) => { imgs[i.dataset.f] = i; });
  clearTimeout(frame._pfTimer);
  const inn = imgs[toFace];
  if (!inn) return 0;
  const out = fromFace && fromFace !== toFace ? imgs[fromFace] : null;
  for (const i of Object.values(imgs)) { i.style.transition = "none"; i.style.opacity = i === out || (i === inn && fromFace === toFace) ? "1" : "0"; }
  void frame.offsetWidth; // 初めの状態を確かに確定させてから動かす（そうしないと動きが付かない）
  const outMs = out ? spec.out : 0;
  const inDelay = !out || spec.overlap ? 0 : outMs + spec.gap;
  const total = fromFace === toFace ? 0 : Math.max(outMs, inDelay + spec.in);
  if (out) { out.style.transition = `opacity ${outMs}ms linear 0ms`; out.style.opacity = "0"; }
  if (fromFace !== toFace) { inn.style.transition = `opacity ${spec.in}ms linear ${inDelay}ms`; inn.style.opacity = "1"; }
  frame.dataset.pfTotal = String(total);
  if (!keep) {
    frame._pfTimer = setTimeout(() => {
      for (const i of Object.values(imgs)) { i.style.removeProperty("transition"); i.style.removeProperty("opacity"); }
    }, total + 60);
  }
  return total;
}
// ★ P-059：面接の受付嬢の口パクをやめた（作者・2026-12-12）。false のあいだ、面接中の顔は表 PORTRAIT_FADE の "enter" の顔のまま「合格です！」まで変わらない（顔を決める所は表の1か所）。
//   true に戻すと、今までの口パク（ページが変わった直後に a を0.4秒出して b に戻す）に戻る。
const PORTRAIT_MOUTH_FLAP = false;
const INTERVIEW_MOUTH_OPEN_MS = 400; // a を出している長さ（カード：0.3〜0.5秒）
let interviewMouthViewKey = null; // 口パクを出した「段:ページ」の控え（描き直しでは動かさない）
let interviewMouthOpenUntil = 0;
let interviewMouthTimer = null;
// step 5 の台本（確定稿）。画面の本文と「合格です！」の位置の判定の両方がこれを読む（文は1か所だけ）。
//   ページの割り方は文の量で決まるので、c に切り替える位置は番号ではなく speechWindowPages の中身（「合格です！」を含むページ）で見る。
const INTERVIEW_STEP5_PARAGRAPHS = [
  ["それでは、面接の結果は後日郵送にてお送りを……いたしません！"],
  ["合格です！", "あなたのお人柄ならしっかりやっていただけると！わたしのカンがそう言ってます！", "人事権はわたしにありますので、文句なしです！"]
];
// 「合格です！」のページか、それより先か（面接の終わりまで）
function interviewIsHired() {
  if (interviewStep > 5) return true;
  if (interviewStep === 5) {
    const pages = speechWindowPages(INTERVIEW_STEP5_PARAGRAPHS);
    const at = Math.min(speechWindowPage["iv5"] ?? 0, pages.length - 1);
    const first = pages.findIndex((page) => page.some((unit) => unit.includes("合格です！")));
    if (first >= 0 && at >= first) return true; // 「合格です！」のページと、それより先のページ（人事権…）
  }
  return false;
}
let interviewEnterHeldKey = null; // 最初に出たときの「段:ページ」。そのページのあいだは、表の「最初に出るとき」の顔を出す（次のページから口パクの a／b）
function interviewViewKey() { return `${interviewStep}:${speechWindowPage[`iv${interviewStep}`] ?? 0}`; }
function interviewPortraitFace() {
  if (interviewIsHired()) return portraitFadeNow("hired").face;
  if (!PORTRAIT_MOUTH_FLAP) return portraitFadeNow("enter").face; // P-059：口パクなし。面接中は表の「最初に出るとき」の顔のまま
  if (interviewEnterHeldKey !== null && interviewEnterHeldKey === interviewViewKey()) return portraitFadeNow("enter").face;
  return interviewMouthOpenUntil > Date.now() ? "a" : "b";
}
let interviewShownFace = null;   // 前の描画で出していた顔（顔が変わるときの「前の顔」）。null＝まだ一度も出していない
let interviewShownHired = false;
let interviewFadeJob = null;     // いま画面の枠に付けたフェード { token, from, to, spec }
function interviewPortraitHtml() {
  const key = `${interviewStep}:${speechWindowPage[`iv${interviewStep}`] ?? 0}`;
  if (PORTRAIT_MOUTH_FLAP && interviewMouthViewKey !== null && key !== interviewMouthViewKey && !prefersReducedMotion()) {
    // 段・ページが変わった直後だけ口を開ける。400ms あとに、いま画面にある枠の印だけを b に戻す（描き直さない）
    interviewMouthOpenUntil = Date.now() + INTERVIEW_MOUTH_OPEN_MS;
    clearTimeout(interviewMouthTimer);
    interviewMouthTimer = setTimeout(() => {
      const frame = document.querySelector(".interview-portrait");
      if (frame && frame.dataset.face === "a") frame.dataset.face = "b";
    }, INTERVIEW_MOUTH_OPEN_MS);
  }
  interviewMouthViewKey = key;
  if (interviewShownFace === null) interviewEnterHeldKey = key; // 最初に出す顔（動きを減らす設定のときも、顔は表のとおり）
  const face = interviewPortraitFace();
  const hired = interviewIsHired();
  // 顔が変わるとき（最初に出る／「合格です！」へ）だけフェードする。口パク（a⇔b）は即入れ替え。動きを減らす設定のときは全部即入れ替え
  //   ★ 「前の顔」は、いま画面に出ている顔（描き直す前の枠の data-face）から取る。口パクの戻し（a→b）は枠の印だけを書き換えるので、控え（interviewShownFace）は a のまま残っていることがある
  const onScreen = document.querySelector(".interview-portrait")?.dataset.face ?? interviewShownFace;
  let scene = null;
  let from = null;
  if (!prefersReducedMotion()) {
    if (interviewShownFace === null) scene = "enter";
    else if (hired && !interviewShownHired && onScreen !== face) { scene = "hired"; from = onScreen; }
  }
  interviewShownFace = face;
  interviewShownHired = hired;
  interviewFadeJob = null;
  if (scene) {
    const token = `${scene}-${Date.now()}`;
    interviewFadeJob = { token, from, to: face, spec: portraitFadeNow(scene) };
    // 次の描画で枠が入ったあと、動きを始める（枠が入れ替わっていたら、その枠には付けない）
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const frame = document.querySelector(".interview-portrait");
      const job = interviewFadeJob;
      if (!frame || !job || frame.dataset.pf !== job.token) return;
      portraitFadeRun(frame, ".interview-face", job.from, job.to, job.spec, false);
    }));
  }
  const shown = new Set([...INTERVIEW_PORTRAIT_FACES, portraitFadeNow("enter").face, portraitFadeNow("hired").face]);
  const faces = Object.keys(PORTRAIT_FACE_FILES).filter((f) => shown.has(f));
  // フェードの始まりまで（動きが付くまで）の1コマが飛び出さないよう、初めの状態を inline で置いておく（前の顔が見えている／最初は何も見えていない）
  const startOpacity = (f) => (scene ? ` style="opacity:${f === from ? 1 : 0}"` : "");
  interviewBlinkSchedule(); // P-060：まばたきの時計（枠が描かれているあいだ回る。すでに回っていれば何もしない）
  return `<div class="reception-portrait interview-portrait" data-face="${face}"${scene ? ` data-pf="${interviewFadeJob.token}"` : ""} aria-hidden="true">${
    faces.map((f) => `<img class="interview-face" data-f="${f}" src="${WEB_ASSET_DIR}portrait/${PORTRAIT_FACE_FILES[f]}" alt="" draggable="false"${startOpacity(f)} />`).join("")
  }${PORTRAIT_BLINK.on ? `<img class="interview-blink" src="${WEB_ASSET_DIR}portrait/${PORTRAIT_BLINK.img}" alt="" draggable="false" />` : ""}</div>`;
}

// ★ P-060：面接の受付嬢の「まばたき」（試し・作者 2026-12-13）。口パク（PORTRAIT_MOUTH_FLAP）をやめて面接中の顔が止まったので、しゃべる感じは出さずに「生きている」感じだけ足す。
//   目を閉じた絵は顔 a の分しか無いので、まばたきするのは「いま顔 a を出している」ときだけ（enter の顔を b にした ?dev=1 のときはしない）。
//   フェード（enter・hired）の最中・「合格です！」（c）のあと・動きを減らす設定のときはしない。切り替えはフェードせず即入れ替え（枠の data-blink を付け外しするだけ）。
//   ★ 値は全部この表の1か所。止めるときは on を false に（口パクの値 PORTRAIT_MOUTH_FLAP とは別）。
const PORTRAIT_BLINK = {
  on: true,
  img: "uketsuke-interview-a-blink.webp", // 目を閉じた顔 a（assets/web/portrait/。作り方は tools/make-blink.py）
  minMs: 3000, maxMs: 7000,               // 次のまばたきまで（この間でばらつかせる）
  closedMs: 120,                          // 目を閉じている長さ
  doubleRate: 0.2,                        // 続けて2回する割合（5回に1回）
  doubleGapMs: 120                        // 2回続けるときの、目が開いている間
};
let interviewBlinkTimer = null;
// 枠が「いま、まばたきしてよい」状態か（顔 a が出ていて、フェードの最中でなく、動きを減らす設定でない）
function interviewBlinkAllowed(frame) {
  if (!PORTRAIT_BLINK.on || !frame || prefersReducedMotion()) return false;
  if (frame.dataset.face !== "a" || interviewIsHired()) return false;
  return ![...frame.querySelectorAll(".interview-face")].some((i) => i.style.opacity !== ""); // フェードの最中は顔の img に inline の opacity が付いている
}
function interviewBlinkClose(rounds) {
  const frame = document.querySelector(".interview-portrait");
  if (!interviewBlinkAllowed(frame)) return;
  frame.setAttribute("data-blink", "1");
  setTimeout(() => {
    document.querySelector(".interview-portrait")?.removeAttribute("data-blink");
    if (rounds > 1) setTimeout(() => interviewBlinkClose(rounds - 1), PORTRAIT_BLINK.doubleGapMs);
  }, PORTRAIT_BLINK.closedMs);
}
function interviewBlinkSchedule() {
  if (!PORTRAIT_BLINK.on || interviewBlinkTimer !== null) return;
  const B = PORTRAIT_BLINK;
  interviewBlinkTimer = setTimeout(() => {
    interviewBlinkTimer = null;
    if (!document.querySelector(".interview-portrait")) return; // 面接の枠が無い（面接のあと）なら止める。次に枠を描くとき interviewPortraitHtml が再び始める
    interviewBlinkClose(Math.random() < B.doubleRate ? 2 : 1);
    interviewBlinkSchedule();
  }, B.minMs + Math.random() * (B.maxMs - B.minMs));
}

function renderInterview() {
  const receptionCard = (body) => `
    <section class="card">
      <div class="card-body reception">
        ${interviewPortraitHtml()}
        <div style="flex: 1;">
          <p class="eyebrow">Guild Reception</p>
          <h3>受付嬢</h3>
          ${interviewWindowCut(body)}
        </div>
      </div>
    </section>
    ${interviewDevToolsHtml()}
  `;
  // 台本の文は会話の窓に出す（段落＝改ページ）。★ 最後のページまでは、窓より後ろ（入力欄・選択肢・次へ）を出さず「続き」だけ。
  if (speechWindowStep !== interviewStep) {
    Object.keys(speechWindowPage).filter((k) => k.startsWith("iv")).forEach((k) => delete speechWindowPage[k]);
    speechWindowStep = interviewStep;
  }
  let windowMore = "";
  const speech = (...paragraphs) => {
    const w = speechWindow(`iv${interviewStep}`, paragraphs);
    windowMore = w.more;
    return `${w.html}<!--/window-->`;
  };
  const interviewWindowCut = (body) => {
    const [head, rest = ""] = body.split("<!--/window-->");
    return windowMore ? head + windowMore : head + rest;
  };
  const next = (label = "次へ") => `
      <div class="button-row" style="margin-top: 16px;">
        <button class="primary-button" onclick="interviewNext()">${label}</button>
      </div>`;
  const name = escapeHtml(interviewDraft.name);

  if (interviewStep === 0) {
    app.innerHTML = receptionCard(`
      ${speech(
        ["ようこそ、西端ギルドへ！"],
        ["本日は記録員の面接にお越しいただきありがとうございます！", "よろしくお願いしますね！"]
      )}
      ${next("面接を始める")}
    `);
    return;
  }

  if (interviewStep === 1) {
    app.innerHTML = receptionCard(`
      ${speech([
        "こんなご時世に、西の端まで来てくれる方なんて、なかなかいなくて。",
        "あら、履歴書にお名前が書いてありませんね…",
        "すみません。あなたのことは何とお呼びすればよいでしょうか？"
      ])}
      <div class="form-row" style="margin-top: 14px;">
        <label for="interviewNameInput">お名前</label>
        <input id="interviewNameInput" type="text" data-char-limit="${PLAYER_NAME_MAX}" data-limit-hint="interviewNameHint" placeholder="${INTERVIEW_UNNAMED}" value="${interviewDraft.unnamed ? "" : name}" />
        <p class="muted" id="interviewNameHint">${charLimitHintText(interviewDraft.unnamed ? "" : interviewDraft.name, PLAYER_NAME_MAX)}</p>
      </div>
      <div class="button-row" style="margin-top: 14px;">
        <button class="primary-button" onclick="interviewSubmitName()">次へ</button>
      </div>
    `);
    const el = document.getElementById("interviewNameInput");
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") interviewSubmitName(); });
    }
    return;
  }

  if (interviewStep === 2) {
    // 無記名のときは名前の欄へ戻れる（台本の注記「そのまま進むと、以後『記録員さん』と呼ぶ」）。
    app.innerHTML = receptionCard(interviewDraft.unnamed
      ? `
      ${speech(["記録員さんでいいんですか？", "お名前は大事ですよ〜？"])}
      <div class="button-row" style="margin-top: 16px;">
        <button class="primary-button" onclick="interviewNext()">このまま進む</button>
        <button class="secondary-button" onclick="interviewBackToName()">名前を書く</button>
      </div>`
      : `
      ${speech([`${name}さん、とおっしゃるんですね！`, "よろしくお願いしますね！"])}
      ${next()}`);
    return;
  }

  if (interviewStep === 3) {
    app.innerHTML = receptionCard(`
      ${speech(["早速ですが、志望動機を教えてください！"])}
      <div class="button-row" style="margin-top: 16px; flex-wrap: wrap; gap: 10px;">
        ${INTERVIEW_MOTIVES.map((m, i) => `<button class="secondary-button" onclick="interviewPickMotive(${i})">${escapeHtml(m.label)}</button>`).join("")}
      </div>
    `);
    return;
  }

  if (interviewStep === 4) {
    const motive = INTERVIEW_MOTIVES[interviewDraft.motive] ?? INTERVIEW_MOTIVES[0];
    app.innerHTML = receptionCard(`${speech(motive.reply)}${next()}`);
    return;
  }

  if (interviewStep === 5) {
    app.innerHTML = receptionCard(`
      ${speech(...INTERVIEW_STEP5_PARAGRAPHS)}
      ${next()}
    `);
    return;
  }

  if (interviewStep === 6) {
    app.innerHTML = receptionCard(`
      ${speech(
        ["ギルドは福利厚生もしっかりしてますからね。有給、育休に加え、組合積立、10年以上のお勤めで退職金に色も着きますよ！"],
        ["末永くお勤めしてもらえるよう、わたしも精一杯サポートしますので、これからよろしくお願いしますね！"]
      )}
      ${next()}
    `);
    return;
  }

  if (interviewStep === 7) {
    app.innerHTML = receptionCard(`
      ${speech(["そして、こちらが<strong>記録員バッジ</strong>！", "正式なギルドの記録員である証です！無くしちゃダメですよ！"])}
      ${interviewBadgeHtml()}
      ${next()}
    `);
    return;
  }

  if (interviewStep === 8) {
    app.innerHTML = receptionCard(`
      ${speech([
        "……わたしの名前ですか？そうですね、申し遅れました！",
        "わたしの名前は<strong>アルメナ</strong>といいます！",
        `しっかり覚えてくださいね！${name}さん！わたしはしっかり覚えちゃいましたよ〜！`
      ])}
      ${next()}
    `);
    return;
  }

  if (interviewStep === 9) {
    // 【ドア音】は音を鳴らさず、1行の演出にする（作者の指示）。
    // ★ 話し手の表示は、名乗った（紹介された）あとの行から名前に切り替える（台本の決めごと）。
    //   切り替えのきっかけ：ガッド＝「あ！ガッドさん！」／ミナ・エルネ・ロウ＝本人の名乗りの行／エルシー＝「この子はエルシーっていいます。」。
    //   名乗りの行そのものは元の表示（男・女性など）のまま。今の台本ではガッド以外は名乗ったあとに話さない。
    app.innerHTML = receptionCard(`
      <p class="muted">（扉の音）</p>
      ${speech(
        ["男:よう、帰ったぜ。看板も掛けたし、だいたいサマになったんじゃないか？"],
        ["あ！ガッドさん！ありがとうございます！"],
        [`こちらは本日からここの記録員として配属された、${name}さんです！`],
        ["ガッド:おう！よろしくな！こう見えて料理が得意なんだぜ。", "だからか、みんなは鉄鍋って呼ぶけどな。"]
      )}
      ${next()}
    `);
    return;
  }

  if (interviewStep === 10) {
    app.innerHTML = receptionCard(`
      ${speech(
        ["女性:相変わらずうるさいわね…私はミナよ。配達をしてたわ。", "女性2:まあまあ、いつものことじゃないですか。私はエルネといいます。薬草に詳しいんですよ。何でも聞いてくださいね。"],
        ["男2:ようやく帰ってこれた…ぼ、ぼくはロウと言います…体が大きいことだけが取り柄です…"],
        ["犬:♪"],
        ["あら、しっぽブンブン振っちゃって。みんな集まってきて嬉しいのね。", "この子はエルシーっていいます。", "うちの優秀なギルド犬なんですよ〜"]
      )}
      ${next()}
    `);
    return;
  }

  if (interviewStep === 11) {
    // 【名簿に記録】：名簿の「記録員メモ」と同じ欄を、1人ぶんだけここに出す。保存も名簿と同じ処理（saveAdventurerMemo）。
    //   ★ 書かなくても「あとで」で進める。
    //   ★ 欄には名簿と同じく今の値を入れておく（空で保存すると既存のメモを消してしまうため）。
    const advs = state.adventurers ?? [];
    const first = advs[0] ?? {};
    app.innerHTML = receptionCard(`
      ${speech(["早速ですが、最初のお仕事です！", "皆さんのことを、<strong>名簿に記録</strong>してみましょう！"])}
      <div class="form-row" style="margin-top: 14px;">
        <label for="interviewMemoTarget">冒険者</label>
        <select id="interviewMemoTarget" onchange="interviewFillMemo()">
          ${advs.map((adv) => `<option value="${escapeHtml(adv.id)}">${escapeHtml(getDisplayName(adv))}</option>`).join("")}
        </select>
      </div>
      <div class="form-row">
        <label for="nicknameInput">あだ名</label>
        <input id="nicknameInput" data-char-limit="${NICKNAME_MAX}" data-limit-hint="nicknameHint" value="${escapeHtml(first.nickname ?? "")}" placeholder="例：ミナ、鉄鍋" />
        <p class="muted" id="nicknameHint">${charLimitHintText(first.nickname ?? "", NICKNAME_MAX)}</p>
      </div>
      <div class="form-row">
        <label for="memoInput">メモ</label>
        <textarea id="memoInput" placeholder="この冒険者について覚えておきたいこと">${escapeHtml(first.memo ?? "")}</textarea>
      </div>
      <div class="button-row" style="margin-top: 14px;">
        <button class="primary-button" onclick="interviewSaveMemo()">記録を保存</button>
        <button class="secondary-button" onclick="interviewSkipMemo()">あとで</button>
      </div>
    `);
    return;
  }

  if (interviewStep === 12) {
    // ★ 目的の一言（2026-10-23・EX-163。仮＝台本ページの「追補」）は「大事なお仕事です！」のあとに1段落で入れる。
    //   「あとで」の道にも入れる（名簿を飛ばした人にも目的が届くように。どちらの変種も仮）。
    // ★「あとで」を選んだときは、書いていないので「うまく出来ましたね」は出さない（仮の変種。作者確認で差し替え可）。
    app.innerHTML = receptionCard(`
      ${speech(
        interviewDraft.memoSaved
          ? ["うまく出来ましたね！これでトラブルがあっても記録を読むことで対処が可能になる、大事なお仕事です！"]
          : ["あとで書いてくださっても大丈夫ですよ！名簿は、いつでも書けますからね。", "記録を読むことでトラブルにも対処が可能になる、大事なお仕事です！"],
        INTERVIEW_PURPOSE_LINES,
        ["それでは、皆さん集まったことですし、お酒を買って祝賀会しましょう！今回はギルドの経費で落としちゃいましょう〜！"]
      )}
      ${next()}
    `);
    return;
  }

  app.innerHTML = receptionCard(`
    ${speech(["では、どなたかにお使いに行っていただきましょう！", "依頼掲示板で、内容に合った冒険者の方を選んで出発させましょう！"])}
    <div class="button-row" style="margin-top: 16px;">
      <button class="primary-button" onclick="interviewComplete()">はい</button>
    </div>
  `);
}

function interviewNext() {
  interviewStep += 1;
  render();
}

function interviewSubmitName() {
  const el = document.getElementById("interviewNameInput");
  const value = [...(el?.value ?? "").trim()].slice(0, PLAYER_NAME_MAX).join(""); // 入力欄でも止めているが、念のためここでも切る
  interviewDraft.unnamed = !value;
  interviewDraft.name = value || INTERVIEW_UNNAMED;
  interviewStep = 2;
  render();
}

function interviewBackToName() {
  interviewStep = 1;
  render();
}

function interviewPickMotive(index) {
  interviewDraft.motive = index; // 返事を選び、面接の終わりに id で保存する（EX-164）
  interviewStep = 4;
  render();
}

function interviewFillMemo() {
  const adv = getAdventurer(document.getElementById("interviewMemoTarget")?.value);
  if (!adv) return;
  document.getElementById("nicknameInput").value = adv.nickname ?? "";
  const hint = document.getElementById("nicknameHint");
  if (hint) hint.textContent = charLimitHintText(adv.nickname ?? "", NICKNAME_MAX);
  document.getElementById("memoInput").value = adv.memo ?? "";
}

function interviewSaveMemo() {
  const id = document.getElementById("interviewMemoTarget")?.value;
  if (id) saveAdventurerMemo(id);
  interviewDraft.memoSaved = true;
  interviewNext();
}

function interviewSkipMemo() {
  interviewDraft.memoSaved = false;
  interviewNext();
}

// 面接でバッジを渡す場面の絵。★ 2026-12-07・P-039：仮の線画（文字の入った丸）をやめ、記録員バッジの絵（assets/icons/recorder-badge.png）にした。
//   場所は台本の step 7（「そして、こちらが【記録員バッジ】！」）の1か所だけ。大きさ・位置は仮（作者未確認）。
//   ★ 演出だけで、バッジの所持・就任日は面接の終わりで確定する。
function interviewBadgeHtml() {
  return `
      <div class="interview-badge" aria-hidden="true">
        <img src="${WEB_ASSET_DIR}icons/recorder-badge.webp" alt="" width="256" height="256" draggable="false" />
      </div>`;
}

// 面接の画面の下の端の開発用の道具（2026-12-07・P-039）。★ ?dev=1 のときだけ出す（?dev=1 なしでは何も出さない）。
//   面接の途中でも最初に戻れる入口。処理はホームの下の道具の並びの「Mock初期化」と同じ resetMockData。
function interviewDevToolsHtml() {
  if (!DEV_MODE) return "";
  return `
    <div class="interview-dev-row">
      <button type="button" class="interview-dev-btn" data-interview-reset-mock onclick="resetMockData()">Mock初期化</button>
    </div>`;
}

function interviewComplete() {
  state.player = {
    name: interviewDraft.name || INTERVIEW_UNNAMED,
    // ★ 気質の選択は EX-162 で無くした。旧セーブと形を揃えるために欄だけ残す
    personality: null,
    personalityLabel: null,
    personalityTags: [],
    motive: INTERVIEW_MOTIVES[interviewDraft.motive]?.id ?? null, // 志望動機（EX-164）
    interviewDone: true,
    // 就任日（2026-08-09・EX-065）。バッジの表示にしか使わない。
    // ★ 面接を終えた瞬間＝就任なので、ここ以外では発行しない。
    appointedAt: Date.now()
  };
  saveState();
  interviewStep = 0;
  interviewMouthViewKey = null; // 立ち絵の口パクの控えも戻す（P-023。次に面接を始めたとき、最初の描画で口が動かない）
  clearTimeout(interviewMouthTimer);
  interviewDraft = { name: "", unnamed: false, motive: null, memoSaved: false };
  route = "home";
  render();
  window.scrollTo(0, 0); // 就任したらホームの頭から見せる
  if (APP_FRAME) resetAppFrameScroll(); // アプリ風の枠（P-045）
}

// 綴じるカード（2026-09-21・EX-141）。★ ホームに置く（出発・帰還と同じ画面なので「出す前に綴じる」が自然）。
//   ★ 出るのは**報告書を1通でも開いてから**——最初の綴じは「最初の仕事を終えて、初めて綴じる」
//     （面接直後だと中身がほぼ初期状態で、戻り先としての価値が無い）。
//   ⚠️ 判定は**開封**で見る。読了ハンコはプレイヤーが任意で押すものなので、
//     そちらで見ると押さない人には促しが永久に出ない。
//   ⚠️ 依頼 id では分岐しない（最初の報告書が何になっても成り立つ形にしてある）。
function bindRestoreConfirmHtml(book, unbound) {
  return `
        <div class="bind-confirm">
          <p>最後に綴じた記録（${escapeHtml(stampDateText(book.boundAt))}）まで戻ります。
          ここから先の記録 ${unbound}通は、綴じられていません。</p>
          <div class="button-row">
            <button class="primary-button" onclick="restoreBoundRecord()">戻る</button>
            <button class="secondary-button" onclick="closeBindRestoreConfirm()">やめる</button>
          </div>
        </div>`;
}

// 畳まれた画面の帳簿（2026-11-23・P-011。作者の裁定）。★ 赤字で畳まれたときも、行き止まりで畳まれたときも、同じ形。
//   `state.moneyHistory`（古いものが先頭）から、はじめの所持金→出入り→合計→収支 を組む。
//   ★ 同じ遠征（ref）の遠征費と報酬は、依頼の1行にまとめる（位置は出発＝遠征費を払った時点。まだ帰っていなければ報酬は「—」）。
//     借入・返済・買い出しは、それぞれ1行。★ はじめの所持金＋全行の和＝畳まれた時点の所持金（moneyLedgerSummary().sum で確かめる）。
//   ⚠️ 全履歴を持たない古いセーブは、読める分（直近の帳簿）＋「繰越」の1行（normalizeMoneyHistory）。
function moneyRowKind(row) {
  const L = MONEY_RULES.texts.gameOverLedger;
  if (row.carry) return "carry";
  if (row.label === L.reward) return "reward";
  if (row.label === "借入") return "borrow";
  if (row.label === "返済") return "repay";
  if (row.label === "買い出し") return "shopping";
  return "fee";
}

function moneyLedgerSummary() {
  const history = Array.isArray(state.moneyHistory) ? state.moneyHistory : [];
  const items = [];
  const byRef = new Map();
  const totals = { fee: 0, reward: 0, borrow: 0, repay: 0, shopping: 0, carry: 0 };
  history.forEach((row) => {
    const kind = moneyRowKind(row);
    totals[kind] += row.amount;
    if ((kind === "fee" || kind === "reward") && row.ref) {
      let item = byRef.get(row.ref);
      if (!item) {
        item = { type: "quest", ref: row.ref, title: row.detail ?? "", questId: row.questId ?? null, feeLabel: null, fee: null, reward: null };
        byRef.set(row.ref, item);
        items.push(item);
      }
      if (kind === "fee") { item.fee = (item.fee ?? 0) + row.amount; item.feeLabel = row.label; if (row.detail) item.title = row.detail; }
      else item.reward = (item.reward ?? 0) + row.amount;
      return;
    }
    items.push({ type: "plain", kind, label: row.label, detail: row.detail, amount: row.amount });
  });
  const money = Number.isFinite(state.money) ? state.money : 0;
  // 依頼の行：帰ってきた遠征（もう state.expeditions に無い）で報酬が無いものは 0。まだ出ているものは「—」
  items.forEach((item) => {
    if (item.type !== "quest") return;
    if (item.fee === null) item.fee = 0;
    item.pending = item.reward === null && !!getExpeditionById(item.ref);
    if (item.reward === null) item.reward = 0;
  });
  const sum = MONEY_RULES.initialMoney + Object.values(totals).reduce((a, b) => a + b, 0);
  return { start: MONEY_RULES.initialMoney, items, totals, money, sum };
}

function gameOverLedgerHtml() {
  const t = MONEY_RULES.texts;
  const L = t.gameOverLedger;
  const sum = moneyLedgerSummary();
  const signed = (n) => `${n > 0 ? "＋" : ""}${formatMoneyAmount(n)}`;
  const row = (label, value) => `<li><span class="game-over-ledger-label">${escapeHtml(label)}</span><span class="game-over-ledger-amount">${escapeHtml(value)}</span></li>`;
  const rows = [row(L.start, formatMoneyAmount(sum.start))];
  sum.items.forEach((item) => {
    if (item.type === "quest") {
      const label = `${item.title}　${item.feeLabel ?? questFeeLabel(getQuest(item.questId))} ${formatMoneyAmount(item.fee)}　${L.reward} ${item.pending ? L.notReturned : signed(item.reward)}`;
      rows.push(`<li class="game-over-ledger-quest"><span class="game-over-ledger-label">${escapeHtml(label)}</span><span class="game-over-ledger-amount">${escapeHtml(signed(item.fee + item.reward))}</span></li>`);
    } else {
      rows.push(row(`${item.label}${item.detail ? `（${item.detail}）` : ""}`, signed(item.amount)));
    }
  });
  rows.push(row(L.feeTotal, formatMoneyAmount(sum.totals.fee)));
  rows.push(row(L.rewardTotal, signed(sum.totals.reward)));
  if (sum.items.some((item) => item.kind === "borrow")) rows.push(row(L.borrowTotal, signed(sum.totals.borrow)));
  if (sum.items.some((item) => item.kind === "repay")) rows.push(row(L.repayTotal, formatMoneyAmount(sum.totals.repay)));
  if (sum.items.some((item) => item.kind === "shopping")) rows.push(row(L.shoppingTotal, formatMoneyAmount(sum.totals.shopping)));
  rows.push(row(L.balance, formatMoneyAmount(sum.money)));
  return `<ul class="game-over-ledger" data-game-over-ledger="1">${rows.join("")}<li class="game-over-ledger-end">${escapeHtml(t.gameOverEnd)}</li></ul>`;
}

// 運営不能の間の受付嬢の言葉（作者の稿）。1行＝会話の窓の1ページ。【主人公】はプレイヤー名（無記名は記録員）
function gameOverReceptionParagraphs() {
  const name = receptionTalkName();
  return MONEY_RULES.texts.gameOverReceptionLines.map((line) => [escapeHtml(line.replaceAll("【主人公】", name))]);
}
function gameOverReceptionWindowHtml() {
  const w = speechWindow("gameOverReception", gameOverReceptionParagraphs());
  return w.html + (w.last ? "" : w.more);
}
// 運営不能の受付嬢の言葉が、最後のページ（「あ、記録員バッジは返却してくださいね。」）まで進んだか。バッジの所持の判定に使う（P-035）
function gameOverReceptionLast() {
  const pages = speechWindowPages(gameOverReceptionParagraphs());
  return (speechWindowPage["gameOverReception"] ?? 0) >= pages.length - 1;
}

// 運営不能（2026-09-23・EX-144）。★ 記録の終わり方の一つで、「負け」ではない（設計ページ）。
//   ★ **直前からやり直せる**（細則5）＝EX-141 の「最後に綴じた記録まで戻る」が本番の入口になる。
//   ⚠️ 綴じた記録が1冊も無いときは戻り先が無い。そのときは**最初からやり直す**しかない（実装側の判断）。
function gameOverCardHtml() {
  if (!state.gameOver) return "";
  const books = readBoundBooks();
  const book = books[0] ?? null;
  const unbound = book ? Math.max(0, state.reports.length - (book.meta?.reportCount ?? 0)) : 0;
  const t = MONEY_RULES.texts;
  const action = book
    ? (bindRestoreConfirmOpen
      ? bindRestoreConfirmHtml(book, unbound)
      : `<div class="button-row"><button class="primary-button" onclick="openBindRestoreConfirm()">最後に綴じた記録まで戻る</button></div>`)
    : `<p class="muted">綴じた記録は一冊も無い。戻れる場所は、最初しかない。</p>
       <div class="button-row"><button class="primary-button" onclick="resetMockData()">最初からやり直す</button></div>`;
  return `
    <section class="card game-over-card">
      <div class="card-body">
        <p class="eyebrow">Ledger Closed</p>
        <h3>${escapeHtml(t.gameOverTitle)}</h3>
        ${gameOverLedgerHtml()}
        ${action}
      </div>
    </section>`;
}

// 受付嬢の言葉（借入）。★ 1件ずつ読む（帰還のカードと同じ流儀）。
function moneyEventCardHtml() {
  const event = Array.isArray(state.moneyEvents) ? state.moneyEvents[0] : null;
  if (!event) return "";
  return `
    <section class="card money-event-card" data-money-event="${escapeHtml(event.kind)}-${event.count}">
      <div class="card-body reception">
        <div class="reception-portrait" aria-hidden="true"></div>
        <div>
          <p class="eyebrow">Guild Purse</p>
          <h3>受付嬢</h3>
          <div class="speech">${escapeHtml(event.text ?? "")}</div>
          <div class="button-row" style="margin-top: 12px;">
            <button class="secondary-button" onclick="dismissMoneyEvent()">わかりました</button>
          </div>
        </div>
      </div>
    </section>`;
}

// 綴じるカードを出す条件。★ P-035：メニューの「記録を綴じる」は常に出す。この条件はホームの受付嬢の促し（bindPromptHtml）だけが使う
function bindCardShown() {
  return state.reports.some((report) => report.opened) || readBoundBooks().length > 0;
}

// ホームの受付嬢の促し（綴じる入口の外にある、文だけ）。★ P-035：綴じる入口はホームのカードからシステムメニュー（P-038 から入口は部屋のペン）へ移した。
//   促しの文は変えていない（場所を指す文ではない）。まだ一度も綴じていない間だけ。バッジを持っていないあいだ（綴じられない）は出さない。
//   ほかに、綴じた・戻ったの一行（bindNoticeText）が残っているときも、この枠に出す（戻った先がホームなので）。
function bindPromptShowsPrompt() {
  return hasRecorderBadge() && bindCardShown() && readBoundBooks().length === 0;
}
function bindPromptHtml() {
  if (!hasRecorderBadge()) return "";
  const prompt = bindPromptShowsPrompt() ? `
        <div class="speech">
          最初の報告書、お疲れさまでした。記録は、区切りのいいところで綴じておくといいですよ。<br />
          綴じておけば、あとで何かあっても、そこまでは戻れますから。
        </div>` : "";
  const notice = bindNoticeText ? `<p class="bind-notice">${escapeHtml(bindNoticeText)}</p>` : "";
  if (!prompt && !notice) return "";
  return `
      <section class="card" id="bindPrompt">
        <div class="card-body">${prompt}${notice}
        </div>
      </section>`;
}

// 記録を綴じる（システムメニューの中身。2026-12-04・P-035 でホームのカードから移した。綴じる処理・戻す処理は変えていない）
function bindCardHtml() {
  const books = readBoundBooks();
  const book = books[0] ?? null;
  const unbound = book ? Math.max(0, state.reports.length - (book.meta?.reportCount ?? 0)) : 0;
  // ③⑦ 記録係の行為なので地の文
  const notice = bindNoticeText ? `<p class="bind-notice">${escapeHtml(bindNoticeText)}</p>` : "";
  // ⑥ 戻す前の確認。★ 勝手に戻さない（「戻る／やめる」の2択を必ず出す）。
  //   ★ 運営不能のカードも同じ確認を出すので、そちらが開いている間はここに出さない（二重にしない）。
  const confirmBlock = bindRestoreConfirmOpen && book && !state.gameOver ? bindRestoreConfirmHtml(book, unbound) : "";
  // ★ 戻す側の入口は**加速中だけ**に出す Mock 用のボタン（「Mock用：扉の音を待たず…」と同じ流儀）。
  //   本番の入口は運営不能の判定で、そこは金の実装とセットで繋ぐ（2026-09-21 の裁定）。
  const mockRestore = getDemoSpeed() > 1 && book && !bindRestoreConfirmOpen
    ? `<button class="ghost-button" onclick="openBindRestoreConfirm()">Mock用：最後に綴じた記録まで戻る</button>`
    : "";
  return `
      <section class="card" id="bindCard">
        <div class="card-body">
          <div class="card-title">
            <div>
              <p class="eyebrow">Record Binding</p>
              <h3>記録を綴じる</h3>
            </div>
            ${book ? `<span class="status-pill">最後に綴じた記録 ${escapeHtml(stampDateText(book.boundAt))}</span>` : ""}
          </div>
          ${notice}
          <p class="muted">区切りのいいところで綴じておけば、そこまで戻れる。</p>
          <div class="button-row">
            <button class="primary-button" onclick="bindRecord()">記録を綴じる</button>
            ${mockRestore}
          </div>${confirmBlock}
        </div>
      </section>`;
}

// ── ホームの窓（2026-10-22・EX-161 段階1。2026-11-27・P-015 で背景を絵の層にした）──────────────────
//   ★ ホームは**横長の部屋1枚**（絵は 1368×677。縮めない・切らない・伸ばさない。2026-11-25 作者。3枚と ◀▶ はやめた）。
//     横長の画面（PC）：部屋のほぼ全体を一度に見せる。窓の高さは絵の比に合わせ、上限（仮・画面の高さの70%）に当たったら左右に余白。
//     縦長の画面（スマホ）：窓の高さは従来どおり（画面の高さの半分・最低280px）。絵を高さに合わせて置き、指でなぞって左右を見渡す（端で止まる）。
//   ★ 背景は assets/home の層：季節4つ（冬は扉を閉めた絵＝木漏れ日の層なし）＋夏だけ朝・昼・夕の3枚を時刻でなめらかに切り替える。
//     木漏れ日の層はゆっくり揺らし、雪は冬の窓の中だけ、落ち葉は秋に木から降らせる。受付嬢は透明度だけで出す（試作の値。作者が確定）。
//   ★ 季節と時刻の決め方は**仮・作者未確認**：端末の日付（3〜5月＝春・6〜8月＝夏・9〜11月＝秋・12〜2月＝冬）と端末の時刻
//     （7時＝朝・12時＝昼・17時＝夕。6時より前は朝、18時より後は夕のまま。夜の絵はまだ無い）。?dev=1 のときだけ変えられる。
//   ★ 見た目と導線だけ。遊びの仕組み・データは変えない。物は表（ROOM_OBJECTS）で持つ。
//   ★ 枠は「触れる物」だけに出す（枠の見せ方は .room-frame に集約＝後で差し替えやすい）。触れる範囲（.room-hit）は枠より大きい。
//   ★ 1秒ごとの再描画でも、背景（常設の窓＝roomView）は**外さずそのまま残す**：外すと揺れ・フェードが最初からやり直しになり、
//     スマホでなぞっている最中の指も切れる。ホームを離れて戻ったときだけ付け直し、揺れの位相・なぞった位置を戻す。
const ROOM_IMG_W = 1368;
const ROOM_IMG_H = 677;
// 触れる範囲は枠より大きい。★ 3枚だった頃の「枠の左右・上下に3%」＝絵全体では左右1%・上下3%（大きさを変えない）
const ROOM_HIT_MARGIN_X = 1;
const ROOM_HIT_MARGIN_Y = 3;
// act: 押したときの動作（無いものは「まだ用途が決まっていない」＝枠なし・反応なし）。show: 出す条件（無ければ常に）。
//   enabled: 触れる条件（偽のあいだは枠なし・反応なし。無ければ常に）。
//   位置は絵全体に対する％（x・w は横、y・h は縦）。★ 2026-11-27・P-017：**絵に物がある枠**（受付嬢・カウンター・本・掲示板・バックヤード・本棚）を、
//   絵（assets/home の土台の絵。季節が違っても物の位置は同じ）の物の上に合わせ直した（値は仮・目測。作者未確認）。
//   証・墓標は絵に物が無い（作者の判断待ち）。エルシーの場所・ペンは 2026-11-28・P-018 でパーツ（ROOM_PARTS）の絵の位置に合わせた。書類・書類の山は絵の手前の開いた本の上にある。どちらもこの回の対象外なので、
//   P-012 の3枚の値（M1 に合わせたもの）を横長1枚に換算したまま動かしていない（P-015）。
//   ★ 枠が重なるときは手前に見える物（受付嬢）を優先：本棚は受付嬢の左まで、カウンターは受付嬢の下から。
//   ★ 触れる範囲（.room-hit）は枠より大きく、重なるときは**あとに書いた物が手前**。本棚は掲示板より前に、受付嬢は本棚より後に書く。
// ── ホームのパーツ（2026-11-28・P-018）──────────────────────────────────────────
//   ★ 絵に描かれていない物は、部屋の絵に描き込まず、透明の絵を重ねる「パーツ」にする。**置き場所はこの表の数だけ**（あとで置き直せる）。
//   x・y＝絵の上の％（x は絵の真ん中・y は絵の下端）／w＝絵の幅の％（高さは絵の縦横比から決まる）／iw・ih＝パーツの絵の大きさ（px）。
//   季節にかかわらず同じ絵。夕方の色寄せは受付嬢と同じ（--ukf）。影は絵に焼き込まず、コードで描く（roomShadow）。
//   shadow：cx＝絵の中の「足元の真ん中」の横の位置（絵の幅に対する割合。ペンはインク壺が左寄り）・sw＝影の幅（パーツの幅に対する倍）・ar＝影の横縦比（大きいほど細長い）。
//   ★ 押せる枠のうち elsie と pen は、この表の絵の位置から決める（roomPartBox）。id を ROOM_OBJECTS と揃えてある。
//   値は仮（作者未確認）。初めの値は相談チャットが夏の昼の絵で目測した仮置き。寝床の y は 69.4→70.1：カウンターの枠（y43.3〜55.4）と枠が 0.6% 重なったため少し下げた。
const ROOM_PARTS = [
  { id: "elsie", img: "parts/elsie-bed.webp", iw: 403, ih: 294, x: 73.8, y: 70.1, w: 9.9, shadow: { cx: 0.5, sw: 1.05, ar: 3 } },  // エルシーの寝床（丸いもふもふ）。扉の前の陽だまり
  { id: "pen", img: "parts/pen.webp", iw: 300, ih: 452, x: 73.1, y: 94.5, w: 7, shadow: { cx: 0.3, sw: 0.65, ar: 4 } },         // ガラスのインク壺に長い羽根ペン。手前の机の右
  // 机の上の本2つ（P-055）。手前の机は空の絵（*-empty）で、物はパーツで置く。影は付けない（元の絵の影は机の帯に残っていない見込み。shadow が無いパーツは影の枠を作らない）。置かれる順は ROOM_DESK_ORDER
  { id: "book", img: "parts/desk-closed-book.webp", iw: 198, ih: 81, x: 20.18, y: 82.87, w: 14.47 },                           // 閉じた本（＝生態目録）。押せる枠は ROOM_OBJECTS の "book"（パーツの絵の位置から決める）
  { id: "openbook", img: "parts/desk-open-book.webp", iw: 595, ih: 167, x: 47.70, y: 100.00, w: 43.49 },                       // 開いた帳面（＝書類・書類の山の押せる枠の下の絵）。枠は "papers"・"pile" が今の位置のまま重なる
  { id: "hourglass", img: "parts/hourglass-stand.webp", iw: 326, ih: 489, x: 6, y: 87.5, w: 8, shadow: { cx: 0.5, sw: 0.85, ar: 3.5 } } // 砂時計（P-053）。根の台（ガラス無し）。ガラスと砂は ROOM_HOURGLASS・roomPartHtml。手前の机の左端（2026-12-12・P-057：作者が ?dev=1 で決めた値 x 6.0・y 87.5・w 8.0）
];
// パーツの絵の枠（押せる枠・絵の上の％）。絵の真ん中・下端を基準に、絵の縦横比から高さを出す
function roomPartBox(id) {
  const p = roomPartNow(ROOM_PARTS.find((q) => q.id === id));
  const h = p.w * (p.ih / p.iw) * (ROOM_IMG_W / ROOM_IMG_H);
  return { x: +(p.x - p.w / 2).toFixed(2), y: +(p.y - h).toFixed(2), w: p.w, h: +h.toFixed(2) };
}
// ── 机に物が置かれていく順（2026-12-09・P-055）──────────────────────────────────────
//   ★ 手前の机は最初は空で、ゲームの進み具合で物が置かれ、できることが増える（プレイヤーに渡す情報の量を調整する。作者）。**順はこの表1か所**。
//   値は仮・作者未確認（相談チャットの仮決め）。キーは ROOM_PARTS の id。置かれる前は、絵（パーツ）も押せる枠（ROOM_OBJECTS の show）も出さない。ただ出る（演出は作らない）。
//   ・ペン（システムメニューの入口）：最初から  ・砂時計（P-053）：最初の遠征を送り出したとき（遠征が出ている・または報告書が届いている）
//   ・開いた帳面（＝書類・書類の山）：最初の報告書が届いたとき  ・閉じた本（＝生態目録）：isEcologyBookShown()（最初の生き物に出会ったとき。EX-163 のまま）
//   ★ ?dev=1 のパーツの置き直し中（roomState.devEdit）だけは全部出す（まだ置かれていない物も、作者が動かせるように）。
const ROOM_DESK_ORDER = {
  pen: () => true,
  hourglass: () => getExpeditions().length > 0 || state.reports.length > 0,
  openbook: () => state.reports.length > 0,
  book: () => isEcologyBookShown()
};
function roomDeskShown(id) {
  if (DEV_MODE && roomState.devEdit) return true;
  const rule = ROOM_DESK_ORDER[id];
  return rule ? Boolean(rule()) : true;
}
// パーツの絵を今の置かれ方に合わせる（毎回の描き直しと、砂時計を返す直前から）。表に無いパーツは常に出す
function syncRoomDesk(el) {
  el.querySelectorAll(".room-part").forEach((n) => { n.hidden = !roomDeskShown(n.dataset.part); });
}
// ── ホームの砂時計（2026-12-09・P-053）──────────────────────────────────────────
//   ★ 台（根の枝の腕つき・ガラス無し）は ROOM_PARTS の "hourglass"。ガラス（上下の蓋・胴の帯・左右の軸つき）は台の上の別の層で、胴の帯の真ん中を軸に回る。
//   ★ 砂は絵に描かず、画面のコードで描く（SVG。ガラスの絵と同じ座標＝832×1248）。ガラスの絵の下に置く＝砂はガラス越しに見える。
//     上の砂＝残りの割合・下の砂＝過ぎた割合。遠征中は、くびれから細い筋が落ちる。遠征が無いときは全部下・筋なし。
//   ★ どの遠征の残りか：いちばん早く帰る遠征（終わりの時刻は expeditionRealEndMs＝体験版の倍率を含む）。
//   ★ 出発したら返る：遠征を送り出すと、ガラスが 180 度回り（flipMs）、回り終えたら新しい残りの量で落ちはじめる。台は動かない。
//     動きを減らす設定（prefers-reduced-motion）では回さず、すぐ新しい量にする。
//   ★ 押したときの動きはまだ作らない（押せる枠も出さない）。値はすべて仮・作者未確認（相談チャットの仮決め＋係の仮決め）。
//   ★ 置き直しは ?dev=1 のパーツの道具（P-019）で台ごと動く（ガラス・砂は台の箱の中の％で置いてある）。
const ROOM_HOURGLASS = {
  flipMs: 1200,                       // 返る時間（仮）
  glassImg: "parts/hourglass-glass.webp", glassIw: 195, glassIh: 293, // ガラスの絵（表示用の版。縦横比に使う）
  scale: 0.56,                        // ガラスを台に対して縮める倍率（元の絵のまま 1。仮。軸の先が台の受け金具に触れる値。見本の組み上がりは約 0.53）
  // 台の絵（832×1248）の中の、ガラスの軸の真ん中（腕の受け金具の高さ）
  standW: 832, standH: 1248, axleX: 415.5, axleY: 521,
  // ガラスの絵（832×1248）の中の、胴の帯の真ん中（回る軸）と、砂の形
  glassW: 832, glassH: 1248, pivotX: 415.5, pivotY: 619,
  sandColor: "#f2bf55", sandEdge: "#c48a2a", // 見本の砂の色（はちみつ色）に寄せる
  // 上の胴の内側の半幅（ガラスの絵の y ごと。縁の線の分を引いてある）。下の胴は pivotY を軸にした鏡
  bulb: [[205, 165.5], [215, 174.5], [225, 182], [235, 189], [245, 194.5], [255, 200], [265, 204.5], [275, 208.5], [285, 212], [295, 215], [305, 217.5], [315, 219.5], [325, 220.5], [335, 221.5], [345, 222.5], [355, 221.5], [365, 221], [375, 220], [385, 218], [395, 216], [405, 212.5], [415, 209.5], [425, 205.5], [435, 201], [445, 196], [455, 190], [465, 183.5], [475, 177], [485, 169], [495, 160], [505, 151], [515, 140.5], [525, 129.5], [535, 116.5], [545, 104], [555, 90], [565, 76.5], [575, 64.5], [585, 52], [592, 46]],
  streamW: 11                         // 落ちる筋の太さ（ガラスの絵の px）
};
// 上の胴の幅の表から、面積の累積（くびれから上へ）を一度だけ作る
const ROOM_HOURGLASS_AREA = (() => {
  const b = ROOM_HOURGLASS.bulb;
  const cum = new Array(b.length).fill(0); // cum[i]＝b[i] からくびれ（末尾）までの面積
  for (let i = b.length - 2; i >= 0; i--) cum[i] = cum[i + 1] + (b[i + 1][0] - b[i][0]) * (b[i][1] + b[i + 1][1]);
  return cum;
})();
// 上の胴で、くびれからの面積が frac（0〜1）になる高さ（上の胴の座標系の y）
function roomHourglassLevel(frac) {
  const b = ROOM_HOURGLASS.bulb, cum = ROOM_HOURGLASS_AREA;
  const want = Math.min(1, Math.max(0, frac)) * cum[0];
  for (let i = b.length - 2; i >= 0; i--) {
    if (want <= cum[i]) return b[i + 1][0] - (b[i + 1][0] - b[i][0]) * ((want - cum[i + 1]) / (cum[i] - cum[i + 1] || 1));
  }
  return b[0][0];
}
// 上の胴の座標系の y での内側の半幅
function roomHourglassHalf(y) {
  const b = ROOM_HOURGLASS.bulb;
  if (y <= b[0][0]) return b[0][1];
  for (let i = 0; i < b.length - 1; i++) {
    if (y <= b[i + 1][0]) return b[i][1] + (b[i + 1][1] - b[i][1]) * ((y - b[i][0]) / (b[i + 1][0] - b[i][0]));
  }
  return b[b.length - 1][1];
}
// 砂の SVG の中身。upper＝上の胴の砂の割合（0〜1）／stream＝くびれから筋を落とすか。★ 遠征の状態は読まない（呼ぶ側が決める）
function roomHourglassSandSvg(upper, stream) {
  const H = ROOM_HOURGLASS, cx = H.pivotX, mirror = 2 * H.pivotY;
  const r = Math.min(1, Math.max(0, upper));
  const f = 1 - r;
  const b = H.bulb, neck = b[b.length - 1][0];
  const fmt = (n) => n.toFixed(1);
  let out = "";
  // 上の砂：水面からくびれまで。左の縁を下りて、右の縁を上る
  if (r > 0.002) {
    const y0 = roomHourglassLevel(r);
    const left = [[y0, roomHourglassHalf(y0)], ...b.filter(([y]) => y > y0)];
    const d = left.map(([y, h]) => `${fmt(cx - h)},${fmt(y)}`).join(" L") + " L" + [...left].reverse().map(([y, h]) => `${fmt(cx + h)},${fmt(y)}`).join(" L") + " Z";
    out += `<path class="hg-up" d="M${d}" fill="${H.sandColor}" stroke="${H.sandEdge}" stroke-width="3" stroke-linejoin="round"/>`;
  }
  // 下の砂：底から水面まで（山なり）。下の胴は上の胴の鏡（y' = mirror − y）
  let peak = null;
  if (f > 0.002) {
    const yp = roomHourglassLevel(r);               // 鏡の座標（下の胴は上の胴の鏡）で、底（=205）から水面まで砂がある。底から数えた面積が f ＝ くびれから数えた面積が r
    const level = mirror - yp;                      // 実際の y（水面）
    const bump = Math.min(30, 150 * f, 150 * (1 - f)); // 山の高さ（空と満杯の近くでは無し）
    const hw = roomHourglassHalf(yp);
    // 左の縁を底から水面へ上がり、山をまたいで、右の縁を底へ下りる（底＝鏡の座標で小さい y）
    const edge = [...b.filter(([y]) => y < yp), [yp, hw]].map(([y, h]) => [mirror - y, h]).sort((a, c) => c[0] - a[0]);
    const L = edge.map(([y, h]) => `${fmt(cx - h)},${fmt(y)}`).join(" L");
    const R = [...edge].reverse().map(([y, h]) => `${fmt(cx + h)},${fmt(y)}`).join(" L");
    out += `<path class="hg-low" d="M${L} Q${fmt(cx)},${fmt(level - 2 * bump)} ${fmt(cx + hw)},${fmt(level)} L${R} Z" fill="${H.sandColor}" stroke="${H.sandEdge}" stroke-width="3" stroke-linejoin="round"/>`;
    peak = level - bump;
  }
  // 落ちる筋：くびれから、下の砂の山の頂へ（上に砂が残っているあいだだけ）
  if (stream && r > 0.002) {
    const y1 = peak ?? (mirror - roomHourglassLevel(0));
    out += `<line class="hg-stream" x1="${fmt(cx)}" y1="${fmt(neck + 6)}" x2="${fmt(cx)}" y2="${fmt(y1)}" stroke="${H.sandColor}" stroke-width="${H.streamW}" stroke-linecap="round"/>`;
  }
  return out;
}
// ── 砂時計の上の残り時間のゲージ（2026-12-12・P-058）────────────────────────────────
//   ★ いま遠征中の隊ごとに1本ずつ、砂時計の台の上に細い横棒を縦に重ねる。長さ＝残りの割合（減っていく）。数字は出さない（急かさない）。遠征が無ければ1本も出ない（休み・P-054 の砂でも出ない）。
//   ・並び：早く帰る隊が下（砂時計に近い）。本数は max まで（それを超えたら、早く帰る順に max 本だけ。残りは出さない）。
//   ・残りの割合の出し方は砂時計（roomHourglassRemain）と同じ：終わりの時刻は expeditionRealEndMs（体験版の倍率を含む）。
//   ★ 値はすべて仮・作者未確認（相談チャットの仮決め＋係の仮決め）。**大きさ・色・本数はこの表1か所**で直せる。w・h・gap・lift は「ゲージ全体の幅」ではなく、
//     w＝砂時計の台の幅に対する倍／h・gap＝ゲージの幅に対する倍（太さ・本どうしの間）／lift＝台の上端から浮かせる高さ（台の幅に対する倍）。部屋の大きさが変わっても比は変わらない。
const ROOM_GAUGE = {
  max: 6,                       // 同時に出す本数の上限（仮）
  w: 0.9, h: 0.06, gap: 0.04, lift: 0.03,
  fill: ROOM_HOURGLASS.sandColor, edge: ROOM_HOURGLASS.sandEdge, // 砂のはちみつ色に寄せる
  track: "rgba(58, 40, 22, .45)"                                // 空の部分（ガラスの外の薄い影色）
};
// 砂時計の部品の中に置く、ゲージの入れ物（中身は syncRoomGauges が毎回の描き直しで入れる）
function roomGaugesBoxHtml() {
  const G = ROOM_GAUGE;
  return `<div class="hg-gauges" aria-hidden="true" style="--g-w:${G.w * 100};--g-h:${G.h * 100};--g-gap:${G.gap * 100};--g-lift:${G.lift * 100};--g-fill:${G.fill};--g-edge:${G.edge};--g-track:${G.track}"></div>`;
}
// いま出すゲージの一覧（早く帰る順・max 本まで）。remain＝残りの割合（0〜1）
function roomGaugeList(now = Date.now()) {
  return getExpeditions()
    .map((e) => { const end = expeditionRealEndMs(e); return { id: e.id, end, remain: Math.min(1, Math.max(0, (end - now) / Math.max(1, e.durationMs / getDemoSpeed()))) }; })
    .sort((a, b) => a.end - b.end)
    .slice(0, ROOM_GAUGE.max);
}
// ゲージを今の遠征に合わせる（毎回の描き直しから）。★ 長さが同じなら DOM を作り直さない
function syncRoomGauges(el) {
  const box = el.querySelector('.room-part[data-part="hourglass"] .hg-gauges');
  if (!box) return;
  const list = roomGaugeList().map((g) => ({ id: g.id, pct: +(g.remain * 100).toFixed(1) }));
  const key = list.map((g) => `${g.id}:${g.pct}`).join("|");
  if (box.dataset.gKey === key) return;
  box.dataset.gKey = key;
  box.innerHTML = list.map((g) => `<i class="hg-gauge" data-expedition="${escapeHtml(g.id)}" data-remain="${g.pct}"><i class="hg-gauge-fill" style="width:${g.pct}%"></i></i>`).join("");
}
// パーツ1つ分の中身（部屋の絵の層）。砂時計だけ、台の上にガラスと砂を重ねる（ほかは絵1枚）
function roomPartHtml(p) {
  const img = `<img src="${ROOM_ASSET_DIR}${p.img}" alt="" draggable="false">`;
  if (p.id !== "hourglass") return img;
  const H = ROOM_HOURGLASS, s = H.scale;
  const left = (H.axleX - H.pivotX * s) / H.standW * 100, top = (H.axleY - H.pivotY * s) / H.standH * 100;
  return `${img}<div class="hg-glass" style="left:${left.toFixed(3)}%;top:${top.toFixed(3)}%;width:${(s * 100).toFixed(3)}%;transform-origin:${(H.pivotX / H.glassW * 100).toFixed(3)}% ${(H.pivotY / H.glassH * 100).toFixed(3)}%"><svg class="hg-sand" viewBox="0 0 ${H.glassW} ${H.glassH}" aria-hidden="true">${roomHourglassSandSvg(0, false)}</svg><img src="${ROOM_ASSET_DIR}${H.glassImg}" alt="" draggable="false"></div>${roomGaugesBoxHtml()}`;
}
// ── 休み（2026-12-09・P-054）────────────────────────────────────────────────────
//   遠征（＝作業の時間）を終えて報告書を読んだら、受付嬢が砂時計を返し、休みの砂が落ちる（ポモドーロの休憩。作者の望み）。★ 値・言葉はすべて仮・作者未確認。
//   ・始まる：届いた報告書を**初めて開いて**、閉じて（＝ホームに戻って）、ほかに遠征が出ていないとき。休んでいる最中なら、始め直さない。
//     ★「読み終えた」は「閉じた」で仮決め（ホームに戻る setRoute("home") で始まる。開いたまま別の画面へ行っても、ホームに戻ったとき始まる）。
//   ・長さ：data-time.js の masterRestTime.durationMs（5分・仮）。体験版の倍率は掛ける。砂は遠征と同じ見え方（色を変えない・絵は増やさない）。
//   ・何も止めない：休みの間も依頼を選んで送り出せる。送り出したら休みは終わり（restEnd）、砂時計は遠征の砂に返る（P-053）。
//   ・受付嬢の一言：休みの間は「始まり」、砂が落ちきったら「終わり」（まだ聞いていないとき）。★ 出し方は P-050 の吹き出し（印）と受付嬢の窓の一言に乗せる（新しい仕組みは作らない）。
//     窓を閉じると「聞いた」印が付く（始まり＝startSeen・終わり＝endSeen。終わりを聞いたら休みの記録を畳む）。何かを鳴らす・知らせを出すことはしない。
//   ・保存：state.rest（始めた時刻と長さ。終わりの時刻はそこから倍率を掛けて出す）。再読み込みしても続く。
const REST_TEXT = {
  start: "少し休みましょう。砂が落ちきるまで。",         // 休みの間、受付嬢の窓に出る一言（仮。話し手も仮）
  end: "お休み、おしまいです。次の依頼、見てみますか？"  // 砂が落ちきったあと、まだ聞いていないときに出る一言（仮）
};
let restArmed = false; // 届いた報告書を初めて開いた：ホームに戻ったとき休みを始める用意（画面を閉じたら消える＝再読み込みで消えてよい）
function restEndMs(rest = state.rest) { return rest.startAt + rest.durationMs / getDemoSpeed(); }
function restIsActive(now = Date.now()) { return !!state.rest && now < restEndMs(); }
function restBegin() {
  if (state.gameOver || hasExpeditions()) return; // ほかの遠征が出ていれば始めない（砂時計はその遠征の残りを見せたまま）
  if (restIsActive()) return;                      // 休んでいる最中の2通目では始め直さない
  state.rest = { startAt: Date.now(), durationMs: window.masterRestTime.durationMs, startSeen: false, endSeen: false };
  saveState();
  roomHourglassQueueFlip();                        // 砂時計が返る（P-053 の動きをそのまま）
}
function restEnd() { restArmed = false; state.rest = null; } // 送り出したとき（保存は呼び側）
// 受付嬢の窓の一言：休みの間は始まり／終わったあと聞いていなければ終わり／それ以外は null
function restLineText(now = Date.now()) {
  if (!state.rest) return null;
  if (now < restEndMs()) return REST_TEXT.start;
  return state.rest.endSeen ? null : REST_TEXT.end;
}
// 吹き出しを出すか：休みが始まって聞いていない／終わって聞いていない
function restNoticePending(now = Date.now()) {
  if (!state.rest) return false;
  return now < restEndMs() ? !state.rest.startSeen : !state.rest.endSeen;
}
// 受付嬢の窓を閉じた：休みの一言を聞いた印。終わりを聞いたら休みの記録を畳む
function restMarkSeen() {
  if (!state.rest) return;
  if (Date.now() < restEndMs()) state.rest.startSeen = true;
  else state.rest = null;
  saveState();
}
// いま砂時計が見せるもの：いちばん早く帰る遠征の残りの割合（0〜1）。遠征が無ければ休み（P-054）の残り。どちらも無ければ null
function roomHourglassRemain(now = Date.now()) {
  let best = null;
  for (const e of getExpeditions()) {
    const end = expeditionRealEndMs(e);
    if (best === null || end < best.end) best = { end, dur: e.durationMs / getDemoSpeed() };
  }
  // 遠征が1本も無いあいだ、休み（P-054）があれば休みの残りを見せる（休みは遠征を送り出すと終わるので、両方が並ぶことは無い）
  if (!best && state.rest) best = { end: restEndMs(), dur: state.rest.durationMs / getDemoSpeed() };
  if (!best) return null;
  return Math.min(1, Math.max(0, (best.end - now) / Math.max(1, best.dur)));
}
const roomHourglass = { pending: false, at: 0, flipping: false, timer: 0, until: 0 };
const ROOM_HOURGLASS_PENDING_MS = 10000; // 積んだ「返す」予約を持ち続ける長さ（窓がまだ無いとき用。古い予約で後から返さない）
// 出発したので、ホームの砂時計を返す（ホームに戻ったとき・roomHourglassStartPending が見る）
function roomHourglassQueueFlip() { roomHourglass.pending = true; roomHourglass.at = Date.now(); }
function roomHourglassStartPending() {
  if (!roomHourglass.pending || roomHourglass.flipping) return; // 返している間に積まれた分は、返し終わったあと（roomHourglassEndFlip）に始める
  // 返す相手（遠征）がもう無い、または予約が古い：捨てる
  if (roomHourglassRemain() === null || Date.now() - roomHourglass.at > ROOM_HOURGLASS_PENDING_MS) { roomHourglass.pending = false; return; }
  // ホームの窓・砂時計がまだ描かれていない：予約は残し、次の描き直しで始める
  if (!roomView?.isConnected) return;
  syncRoomDesk(roomView); // 最初の遠征で砂時計が机に置かれる回も、置いた直後から返せるように（隠れた絵の上では動きが始まらない。P-055）
  const node = roomView.querySelector('.room-part[data-part="hourglass"] .hg-glass');
  if (!node) return;
  roomHourglass.pending = false;
  if (prefersReducedMotion()) return; // すぐ新しい量にする（syncRoomHourglass が描く）
  const H = ROOM_HOURGLASS;
  const remain = roomHourglassRemain();
  roomHourglass.flipping = true;
  roomHourglass.until = performance.now() + H.flipMs + 40;
  // 回り終えたとき、上に新しい残り（remain）が来るように、返す前は鏡（上＝1−remain）を見せる
  node.style.transition = "none";
  node.style.transform = "rotate(0deg)";
  roomHourglassPaintSand(node.querySelector(".hg-sand"), roomHourglassSandSvg(1 - remain, false));
  void node.offsetWidth;
  node.style.transition = `transform ${H.flipMs}ms ease-in-out`;
  node.style.transform = "rotate(180deg)";
  clearTimeout(roomHourglass.timer);
  roomHourglass.timer = setTimeout(roomHourglassEndFlip, H.flipMs + 40);
}
// 返し終わり（タイマーから。タブが裏でタイマーが遅れたときは syncRoomHourglass からも呼ぶ）。★ 要素は閉包で持たず、そのときの窓から引き直す
function roomHourglassEndFlip() {
  clearTimeout(roomHourglass.timer);
  if (!roomHourglass.flipping) return;
  roomHourglass.flipping = false;
  const node = roomView?.querySelector('.room-part[data-part="hourglass"] .hg-glass');
  if (node) {
    node.style.transition = "none";
    node.style.transform = "";
    delete node.dataset.hgKey;
  }
  if (roomView?.isConnected) syncRoomHourglass(roomView);
  roomHourglassStartPending(); // 返している間に別の遠征が出ていれば、続けて返す
}
// 砂の SVG の中身を入れ替える。★ 落ちる筋（.hg-stream）が前も今もあるときは、筋の要素を残して長さだけ変える（作り直すと、毎秒ごとに破線の動きが最初からになって途切れる）
function roomHourglassPaintSand(svg, markup) {
  const t = document.createElement("template");
  t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`;
  const next = [...t.content.firstChild.childNodes];
  const newLine = next.find((n) => n.classList?.contains("hg-stream"));
  const oldLine = svg.querySelector(".hg-stream");
  if (newLine && oldLine) {
    oldLine.setAttribute("y2", newLine.getAttribute("y2"));
    [...svg.childNodes].forEach((n) => { if (n !== oldLine) n.remove(); });
    oldLine.before(...next.filter((n) => n !== newLine));
  } else {
    svg.replaceChildren(...next);
  }
}
// 砂を今の量に合わせる（毎回の描き直しと1分の時計から。量が変わったときだけ SVG を作り直す）
function syncRoomHourglass(el) {
  if (roomHourglass.flipping) { // 返っている間は触らない。ただし、タイマーが遅れて（タブが裏など）返し終わりの時刻を過ぎていたら、ここで終わらせる
    if (performance.now() > roomHourglass.until + 500) roomHourglassEndFlip();
    return;
  }
  const node = el.querySelector('.room-part[data-part="hourglass"] .hg-glass');
  if (!node) return;
  const remain = roomHourglassRemain();
  const key = remain === null ? "idle" : remain.toFixed(3);
  if (node.dataset.hgKey === key) return;
  node.dataset.hgKey = key;
  roomHourglassPaintSand(node.querySelector(".hg-sand"), remain === null ? roomHourglassSandSvg(0, false) : roomHourglassSandSvg(remain, remain > 0));
}
// ── ホームのエルシー（2026-12-03・P-030）──────────────────────────────────────────
//   ★ 出し分けと動き。**数はこの表（ROOM_ELSIE_POSES・ROOM_ELSIE）にまとめた**（あとで変えやすくする）。★ **値は全部仮・作者未確認**（相談チャットの仮決め＋縮尺・道すじは係の仮決め）。
//   ・ギルドにいる（status が「待機中」＝isElsieAtGuild）あいだは、寝床の上で丸まって寝ている（寝姿）。遠征中・行方不明・死亡のあいだは寝床だけ。
//   ・出発前：一行に入って出発を決めてホームに戻ると、寝床のまわりを走り回る（約3秒で2周・走る2枚を約140ミリ秒ごとに交互）→お座り約1秒→薄れて消える。
//   ・置いていかれた：エルシーを入れずに出発した直後（エルシーはギルドにいる）に、寝床の位置でため息を約4秒→寝姿。
//   ・帰還：帰還の報告を**初めて読んで**ホームに戻ると、出迎え約2秒（尾の揺れ＝絵の傾き）→後ろ姿で寝床へ約2秒→寝姿。間引きは無し（毎回）。
//   ・動きを減らす設定（prefers-reduced-motion）のときは、最後の姿だけ（走る・お座りは出ない＝寝床だけ／ため息・出迎えのあとは寝姿）。
//   ★ 描き方は新しく作らない：パーツと同じ（絵の上の％・下端が足元・影は roomShadow の値を使う）。エルシーの絵は寝床の「後ろ」と「前」の2枠を持ち、
//     寝床の向こう側を走るときだけ後ろの枠に出す（寝床に隠れる）。**寝床を ?dev=1 で置き直すと、寝姿・道すじも付いてくる**（寝床の今の位置が基準）。
//   ★ 縮尺は絵ごとに変える：7枚は絵の描かれ方（アップ・全身）がまちまちなので、寝床（幅 9.9%＝約55cm と見立てた）に対する体の大きさがそろうように w（部屋の幅に対する％）を決めた。
//     sw・ar・sa は影（パーツと同じ：幅の倍・横縦比・濃さの倍）。
const ROOM_ELSIE_POSES = {
  "run-a":     { img: "elsie/run-a.webp",     iw: 338, ih: 214,  w: 8.3, sw: 0.75, ar: 4,   sa: 0.8 },
  "run-b":     { img: "elsie/run-b.webp",     iw: 208, ih: 217,  w: 5.1, sw: 1.1,  ar: 3,   sa: 0.8 },
  "sigh":      { img: "elsie/sigh.webp",      iw: 293, ih: 114,  w: 7.2, sw: 1.0,  ar: 4,   sa: 0.5 },
  "greet":     { img: "elsie/greet.webp",     iw: 138, ih: 225, w: 3.4, sw: 1.3,  ar: 3,   sa: 1 },
  "rear-walk": { img: "elsie/rear-walk.webp", iw: 106, ih: 212, w: 2.6, sw: 1.4,  ar: 3,   sa: 1 },
  "sleep":     { img: "elsie/sleep.webp",     iw: 261, ih: 221,  w: 6.4, sw: 1.0,  ar: 3.5, sa: 0.5 },
  "sit":       { img: "elsie/sit.webp",       iw: 138, ih: 221, w: 3.4, sw: 1.3,  ar: 3,   sa: 1 }
};
const ROOM_ELSIE = {
  // 出発前
  runMs: 3000, runLaps: 2, runFrameMs: 140, sitMs: 1000, fadeMs: 600,
  // 寝床の大きさ（bw＝幅・bh＝高さ）に対する道すじ。sleepUp＝寝姿の足元が寝床の下端から上へ（bh の倍）／orbitUp＝走る道すじの中心／orbitRx・orbitRy＝その半径
  sleepUp: 0.22, orbitUp: 0.25, orbitRx: 0.95, orbitRy: 0.42,
  // 置いていかれた
  sighMs: 4000, sighBreathMs: 2000, sighBreath: 0.04,
  // 帰還
  greetMs: 2000, greetTiltMs: 400, greetTilt: 4, walkMs: 2000, walkWobbleMs: 500, walkWobble: 2
};
// シーンの長さ（合計。ミリ秒）
const ROOM_ELSIE_TOTAL = {
  depart: ROOM_ELSIE.runMs + ROOM_ELSIE.sitMs + ROOM_ELSIE.fadeMs,
  left: ROOM_ELSIE.sighMs,
  greet: ROOM_ELSIE.greetMs + ROOM_ELSIE.walkMs
};
const roomElsie = { scene: null, t0: 0, raf: 0, pending: null, preloaded: false };
// 寝床の今の位置から、寝姿・道すじの基準点を出す（寝床を ?dev=1 で動かしていれば、その値）
function roomElsieGeom() {
  const b = roomPartNow(ROOM_PARTS.find((q) => q.id === "elsie"));
  const bh = b.w * (b.ih / b.iw) * (ROOM_IMG_W / ROOM_IMG_H);
  const cy = b.y - bh * ROOM_ELSIE.orbitUp;
  const ry = bh * ROOM_ELSIE.orbitRy;
  return { cx: b.x, sleepY: b.y - bh * ROOM_ELSIE.sleepUp, cy, rx: b.w * ROOM_ELSIE.orbitRx, ry, frontY: cy + ry };
}
// シーン name の ms ミリ秒めの姿。null＝出ない。{ pose, x, y（足元・％）, flip, rot（度）, sy（縦の伸び縮み）, op（透明度）, behind（寝床の後ろの枠に出す） }
function roomElsieAt(name, ms) {
  const g = roomElsieGeom();
  const E = ROOM_ELSIE;
  const base = { flip: false, rot: 0, sy: 1, op: 1, behind: false };
  if (name === "rest") return { ...base, pose: "sleep", x: g.cx, y: g.sleepY };
  if (name === "depart") {
    if (ms < E.runMs) {
      const th = Math.PI / 2 - 2 * Math.PI * E.runLaps * (ms / E.runMs); // 寝床の手前から、画面では反時計まわり（手前の側を右へ走る）
      const sin = Math.sin(th);
      return { ...base, pose: Math.floor(ms / E.runFrameMs) % 2 === 0 ? "run-a" : "run-b", x: g.cx + g.rx * Math.cos(th), y: g.cy + g.ry * sin, flip: sin < 0, behind: sin < 0 };
    }
    if (ms < E.runMs + E.sitMs) return { ...base, pose: "sit", x: g.cx, y: g.frontY };
    if (ms < ROOM_ELSIE_TOTAL.depart) return { ...base, pose: "sit", x: g.cx, y: g.frontY, op: 1 - (ms - E.runMs - E.sitMs) / E.fadeMs };
    return null; // 一行と出かけたので、ホームにはいない
  }
  if (name === "left") {
    if (ms < E.sighMs) return { ...base, pose: "sigh", x: g.cx, y: g.sleepY, sy: 1 - E.sighBreath * (0.5 - 0.5 * Math.cos(2 * Math.PI * ms / E.sighBreathMs)) };
    return roomElsieAt("rest", 0);
  }
  if (name === "greet") {
    if (ms < E.greetMs) return { ...base, pose: "greet", x: g.cx, y: g.frontY, rot: E.greetTilt * Math.sin(2 * Math.PI * ms / E.greetTiltMs) };
    if (ms < ROOM_ELSIE_TOTAL.greet) {
      const u = (ms - E.greetMs) / E.walkMs;
      const k = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; // ゆっくり出て、ゆっくり着く
      return { ...base, pose: "rear-walk", x: g.cx, y: g.frontY + (g.sleepY - g.frontY) * k, rot: E.walkWobble * Math.sin(2 * Math.PI * (ms - E.greetMs) / E.walkWobbleMs) };
    }
    return roomElsieAt("rest", 0);
  }
  return null;
}
// 窓 el の中のエルシーの絵（後ろの枠・前の枠）を s のとおりに描く。★ el の外の状態は読まない・書かない（12通りの小さな窓でも使う）
function paintRoomElsie(el, s) {
  const slots = { back: el.querySelector('[data-elsie="back"]'), front: el.querySelector('[data-elsie="front"]') };
  if (!slots.back || !slots.front) return;
  for (const k of ["back", "front"]) {
    const n = slots[k];
    const on = !!s && (s.behind ? "back" : "front") === k;
    n.hidden = !on;
    if (!on) { n.dataset.pose = ""; continue; }
    const p = ROOM_ELSIE_POSES[s.pose];
    roomSetSrc(n.querySelector("img"), p.img);
    n.dataset.pose = s.pose;
    n.style.left = `${s.x.toFixed(2)}%`;
    n.style.top = `${s.y.toFixed(2)}%`;
    n.style.width = `${p.w}%`;
    n.style.opacity = String(+s.op.toFixed(3));
    n.style.setProperty("--scx", "0.5");
    n.style.setProperty("--sw", String(p.sw));
    n.style.setProperty("--sar", String(p.ar));
    n.querySelector(".room-shadow").style.opacity = String(p.sa);
    n.querySelector("img").style.transform = `scale(${s.flip ? -1 : 1}, ${s.sy}) rotate(${s.rot.toFixed(2)}deg)`;
  }
}
// ふだんの姿（シーンが動いていないとき）。ギルドにいれば寝姿、いなければ寝床だけ
function syncRoomElsie(el) {
  if (roomElsie.scene) return; // シーンの最中は roomElsieTick が描く
  paintRoomElsie(el, isElsieAtGuild() ? roomElsieAt("rest", 0) : null);
}
function roomElsieTick() {
  cancelAnimationFrame(roomElsie.raf);
  const name = roomElsie.scene;
  if (!name || !roomView) { roomElsie.scene = null; return; }
  const ms = performance.now() - roomElsie.t0;
  if (ms >= ROOM_ELSIE_TOTAL[name]) {
    roomElsie.scene = null;
    syncRoomElsie(roomView);
    return;
  }
  paintRoomElsie(roomView, roomElsieAt(name, ms));
  roomElsie.raf = requestAnimationFrame(roomElsieTick);
}
// シーンを頭から動かす（途中のシーンは捨てる）。動きを減らす設定のときは動かさず、最後の姿だけにする。
function roomElsiePlay(name) {
  if (!ROOM_ELSIE_TOTAL[name]) return;
  cancelAnimationFrame(roomElsie.raf);
  roomElsie.scene = null;
  if (!roomView) return;
  if (prefersReducedMotion()) { syncRoomElsie(roomView); return; }
  if (!roomElsie.preloaded) { // 走る・出迎えの絵は最初に動かすときに読み込む（ふだんは寝姿の1枚だけ）。起動後の先読み（startArtPreload。P-041）が間に合っていなくても、ここで先に取りにいく（済んでいれば同じ絵の再要求＝キャッシュから出る）
    roomElsie.preloaded = true;
    Object.values(ROOM_ELSIE_POSES).forEach((p) => { new Image().src = ROOM_ASSET_DIR + p.img; });
  }
  roomElsie.scene = name;
  roomElsie.t0 = performance.now();
  roomElsieTick();
}
// 出発・帰還の読み終えのあと、ホームを描くときに動かす（setHomeHtml）。置いていかれた・帰還の出迎えは、エルシーがギルドにいるときだけ。
function roomElsieQueue(name) { roomElsie.pending = name; }
function roomElsieStartPending() {
  const name = roomElsie.pending;
  roomElsie.pending = null;
  if (!name) return;
  if (name !== "depart" && !isElsieAtGuild()) return;
  roomElsiePlay(name);
}
// ── ?dev=1 のパーツ置き直し（2026-11-28・P-019）──────────────────────────────────
//   ★ 動かした値は**その端末の localStorage の DEV_MODE 専用の鍵**に残す（ゲームのセーブ＝STORAGE_KEY には混ぜない）。
//   ★ **?dev=1 なしでは読まない・効かせない**（roomPartNow が表の値をそのまま返す）。
//   ★ **ROOM_PARTS（コードの中の値）は書き換えない**。書き出すだけ（「今の値を写す」＝DEV_EXPORTS）。コードに入れるのは次のカード。
//   値は 0.1 刻みで持つ（画面で見た位置と、書き出す文の位置がずれない）。
const ROOM_DEV_SIZE_STEP = 0.5; // 「大きく」「小さく」の刻み（幅の％。仮）
const ROOM_DEV_PARTS_KEY = "expeditionGuildLogMockDevParts" + STORAGE_SUFFIX;
function loadRoomDevParts() {
  if (!DEV_MODE) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(ROOM_DEV_PARTS_KEY) || "{}");
    const out = {};
    for (const p of ROOM_PARTS) {
      const v = raw?.[p.id];
      if (v && [v.x, v.y, v.w].every(Number.isFinite)) out[p.id] = { x: v.x, y: v.y, w: v.w };
    }
    return out;
  } catch (_) { return {}; }
}
let roomDevParts = loadRoomDevParts(); // id → { x, y, w }（動かしたパーツだけ）
function saveRoomDevParts() {
  try {
    if (Object.keys(roomDevParts).length === 0) localStorage.removeItem(ROOM_DEV_PARTS_KEY);
    else localStorage.setItem(ROOM_DEV_PARTS_KEY, JSON.stringify(roomDevParts));
  } catch (_) { /* 私用モード等：画面の中だけで動かす */ }
}
// 今のパーツの値（表の値。?dev=1 で動かしていれば、その値）
function roomPartNow(p) {
  const o = DEV_MODE ? roomDevParts[p.id] : null;
  return o ? { ...p, x: o.x, y: o.y, w: o.w } : p;
}
function setRoomDevPart(id, patch) {
  const p = roomPartNow(ROOM_PARTS.find((q) => q.id === id));
  const r1 = (v) => Math.round(v * 10) / 10;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  roomDevParts[id] = {
    x: r1(clamp(patch.x ?? p.x, 0, 100)),
    y: r1(clamp(patch.y ?? p.y, 0, 100)),
    w: r1(clamp(patch.w ?? p.w, 2, 40))
  };
  saveRoomDevParts();
}
// 共通の出口「今の値を写す」。★ DEV_MODE の道具は、触った値をここに1つ足すだけで出口に載る（text が書き出す文）。出口のボタンは1つ。
const DEV_EXPORTS = [
  {
    id: "parts", title: "パーツの表（ROOM_PARTS）の x・y・w",
    text: () => ROOM_PARTS.map((p) => {
      const n = roomPartNow(p);
      const moved = n.x !== p.x || n.y !== p.y || n.w !== p.w;
      return `{ id: "${p.id}", x: ${n.x.toFixed(1)}, y: ${n.y.toFixed(1)}, w: ${n.w.toFixed(1)} },${moved ? "  // 動かした" : ""}`;
    }).join("\n")
  },
  {
    id: "portraitFade", title: "立ち絵の出し方の表（PORTRAIT_FADE）の face・out・in・overlap・gap（仮・作者未確認）",
    text: () => PORTRAIT_FADE.map((r) => {
      const n = portraitFadeNow(r.id);
      const moved = n.face !== r.face || n.out !== r.out || n.in !== r.in || n.overlap !== r.overlap || n.gap !== r.gap;
      return `{ id: "${r.id}", face: "${n.face}", out: ${n.out}, in: ${n.in}, overlap: ${n.overlap}, gap: ${n.gap} },  // ${r.label}${moved ? "（変えた）" : ""}`;
    }).join("\n")
  }
];
function devExportText() {
  return `// ?dev=1 の今の値（コードにはまだ入っていない）\n` + DEV_EXPORTS.map((e) => `// ${e.title}\n${e.text()}`).join("\n\n");
}
// 影の値（時刻と季節から。値は仮）。光は朝は右から・昼は真上・夕は左から（影は反対側へ伸びる）。朝夕は長く薄く、昼は短く濃く。冬は弱める。
//   dx＝影の真ん中のずれ（パーツの幅に対する倍。＋は右）／len＝影の長さの倍率／alpha＝濃さ（0〜1）
function roomShadow(hour, season) {
  const s = Math.max(-1, Math.min(1, (hour - 12) / 5)); // 7時＝-1（朝）・12時＝0（昼）・17時＝+1（夕）
  const a = Math.abs(s);
  return {
    dx: +(s * 0.45).toFixed(3),
    len: +(1 + 0.9 * a).toFixed(3),
    alpha: +((0.6 - 0.2 * a) * (season === "winter" ? 0.5 : 1)).toFixed(3)
  };
}
const ROOM_OBJECTS = [
  // ── 左 ──
  { id: "backyard", label: "バックヤード", x: 17, y: 20, w: 7, h: 32 }, // 絵の奥の暗いアーチ
  // ★ 本＝生態目録。最初の生き物に出会うまでは枠を付けず触れない（EX-163 段階3。enabled が偽のあいだは act が無い物と同じ扱い）
  //   P-055：本は机の上のパーツ（閉じた本）になり、押せる枠はパーツの絵の位置から決める（pen・elsie と同じ）。置かれる前（show が偽）は枠も無い（以前の enabled と同じ条件）
  { id: "book", label: "本", ...roomPartBox("book"), act: () => setRoute("ecology"), show: () => roomDeskShown("book") }, // 机の上の閉じた本
  // ── 真ん中 ──
  // ★ 本棚＝名簿類（2026-11-24 作者）。開く先は書類の吹き出しの「名簿」と同じ画面（入口が複数でも開く先は同じ）。新しい画面は作らない
  //   絵の奥の右の棚のうち、掲示板の右から受付嬢の左まで（受付嬢と重ならない範囲）
  { id: "shelf", label: "本棚", x: 47.7, y: 25, w: 10.3, h: 18.3, act: () => setRoute("adventurers") },
  { id: "board", label: "掲示板", x: 38.7, y: 27, w: 8.9, h: 13.5, act: () => setRoute("quests") }, // 木の幹に掛かった板
  // P-055：書類・書類の山は開いた帳面（パーツ "openbook"）の上にある。最初の報告書が届くまでは帳面ごと無い（枠の位置は変えていない）
  { id: "papers", label: "書類", x: 34.33, y: 84, w: 18.33, h: 12, act: () => toggleRoomMenu("papers"), show: () => roomDeskShown("openbook") },
  { id: "pile", label: "書類の山", x: 55.33, y: 84, w: 8.67, h: 12, act: () => openReportShelf(), show: () => roomDeskShown("openbook") },
  // ── 右 ──
  { id: "counter", label: "カウンター", x: 51.4, y: 43.3, w: 21.9, h: 12.1 }, // 絵の長いカウンター（天板から下。受付嬢の下から）
  { id: "receptionist", label: "受付嬢", x: 58, y: 34.3, w: 7, h: 9, act: () => tapReceptionist() }, // 絵の受付嬢（P-046：頭と肩の範囲。見える絵より少し大きめ。下端はカウンターの天板＝43.3%。今の値＝x 58, y 29.5, w 7.5, h 13.8）
  { id: "grave", label: "墓標", x: 82, y: 40, w: 4.67, h: 20, show: () => state.adventurers.some((a) => a.status === "死亡"), act: () => showRoomNotice("墓碑は準備中です。") },
  { id: "elsie", label: "エルシーの場所", ...roomPartBox("elsie"), act: () => tapRoomReaction("elsie") }, // 寝床のパーツの絵の位置（P-018。ROOM_PARTS から）
  { id: "pen", label: "ペン", ...roomPartBox("pen"), act: () => setRoute("menu") },                             // ペンのパーツの絵の位置（P-018。ROOM_PARTS から）。★ P-038：押すとシステムメニュー（重ね窓）が開く（以前は報告メモの吹き出し）
  // P-058：砂時計を押すと遠征中の画面（route "expeditions"）が開く。押せる枠は砂時計の台の絵の位置から決める（ペン・エルシー・本と同じ）。机に置かれる前（show が偽）は枠も無い。
  //   ★ 記録員バッジの入口だった「証」の枠は、この回で消した（バッジはシステムメニューの中だけ。作者）
  { id: "hourglass", label: "砂時計", ...roomPartBox("hourglass"), act: () => setRoute("expeditions"), show: () => roomDeskShown("hourglass") }
];
// 吹き出しの目次（段階2）。★ 中身は増減する前提で表にする。act は物と同じ「今ある画面を開く」だけ。
//   ★ 入口が複数でも開く先は同じ画面（名簿はナビからも書類からも同じ名簿の画面）。show：出す条件（無ければ常に）。
const ROOM_MENUS = {
  papers: [
    { id: "ledger", label: "帳簿", act: () => setRoute("ledger") },
    { id: "roster", label: "名簿", act: () => setRoute("adventurers") }
  ]
  // pen の吹き出し（報告メモ）は P-038 でやめた。ペンはシステムメニュー（renderSystemMenu）を開き、報告メモはその中に入れた
};
// タップの反応（段階3）。★ 文面は仮（チャット側が後で書き直す）。表で持ち、押すたびに順に替える（乱数は使わない）。
const ROOM_REACTIONS = {
  receptionist: ["はい、なんでしょう。", "記録員さん、今日もお疲れさまです。"],
  elsie: ["エルシーは尻尾を振った。", "撫でると、エルシーは目を細めた。"]
};
const roomReactionCount = {};
function tapRoomReaction(id) {
  const lines = ROOM_REACTIONS[id] ?? [];
  if (lines.length === 0) return;
  const n = roomReactionCount[id] ?? 0;
  roomReactionCount[id] = n + 1;
  showRoomNotice(lines[n % lines.length]);
}

let roomNotice = "";
let roomMenu = null; // 吹き出しを開いている物の id

// 背景の層（assets/home）。木漏れ日の層の揺れ：dur＝1往復の秒・dx＝横の振れ幅・gain＝明るさ（どれも試作の値）。冬は木漏れ日の層が無い。
const ROOM_ASSET_DIR = WEB_ASSET_DIR + "home/";
const ROOM_SEASON_FX = {
  spring: { dur: 10, dx: ".3%", gain: 1.6 },
  summer: { dur: 7, dx: ".45%", gain: 1.45 },
  autumn: { dur: 8, dx: ".8%", gain: 1.4 },
  winter: null
};
const ROOM_FADE_MS = 1600; // 受付嬢が出る時間（遅れ0.4秒＋1.2秒。試作の値）
const ROOM_FADE_DELAY_MS = 400;
// 受付嬢の絵の位置（絵全体に対する％。試作の値＝作者が確定）。ホームを最初に開いたとき、ここが見える位置から始める（仮）
// ★ P-046：受付嬢を小さく低くしたあとも、この値は旧い置き方（left 54.82・width 12.06）から計算したまま。新しい中心は 55.85 + 9.80 / 2 = 60.75 で 0.1 ポイントしか違わないので据え置いた（カードの「中心の横位置は今と同じ」）。
const ROOM_RECEPTIONIST_CENTER = 54.82 + 12.06 / 2;
// 知らせの吹き出し（P-050）の位置：受付嬢の真上。top＝吹き出しの下端（しっぽの先）の絵の上の％（絵の縦に対する。受付嬢の頭の上端は 34.3% のあたり）。大きさ・形は style.css の .room-notice-bubble（仮）
const ROOM_NOTICE_BUBBLE_TOP = 33.6;

// ── 次に押す物の目印（2026-12-03・P-032）────────────────────────────────────────────
//   ★ 作者の方針：世界観を崩さない。押せる物はどれも**淡い縁取りだけ**（今の白い枠と名前の札。明滅しない）。
//     **次に押すべき物にだけ**、窓からの柔らかい光だまり（木漏れ日の層と同じ色味）がゆっくり寄って重なる。
//     次の物が nudgeMs 押されなければ、その物の縁取りがゆっくり明滅を始める（押されるか、次の物が変わったら止める）。
//   ★ 「次」は、ホームの付箋（STICKY_NOTES）の段ごとに押す物を1つ対応させた表（ROOM_NEXT_BY_STICKY）で決める。付箋の文は変えない（台本の追補にある文）。
//     null＝強調なし（待つ段・終わった段）。押せない物（show／enabled が偽・act なし）のときも強調しない。付箋を剝がした（done も同じ）段は強調しない＝画面の付箋と食い違わない。
//   ★ 値は全部仮・作者未確認（相談チャットの仮決め＋大きさ・色・寄せ方は係の仮決め）。数はこの表にまとめた（あとで変えやすくする）。
//   動きを減らす設定（prefers-reduced-motion）：光だまりは寄らずに物の上で止めたまま重ね、明滅はしない（次の物は太い縁取り）。
const ROOM_NEXT_BY_STICKY = {
  afterInterview: "board",   // 次：依頼掲示板で、2つの依頼を出してみましょう
  departed: null,            // 出発しました。戻るまで、閉じていても大丈夫です（待つ段）
  returned: "pile",          // 次：届いた報告書を読んでみましょう（書類の山＝報告書の一覧の窓へ。文は「報告書」・物の名前は「書類の山」）
  firstCreature: "book",     // 次：生態目録に、観察を書き込んでみましょう
  canName: "book",           // 次：十分に観察できたら、名前に封をしてみましょう
  afterSeal: null            // 最初の封のあと（付箋なし）
};
const ROOM_NEXT = {
  nudgeMs: 8000,             // 次の物がこれだけ押されなければ、縁取りが明滅を始める
  nudgePeriodMs: 2500,       // 明滅の1周期
  poolMoveMs: 2600,          // 光だまりが寄る時間
  poolFadeMs: 1200,          // 光だまりが現れる・消える時間
  poolScale: 1.8,            // 光だまりの大きさ＝物の枠の何倍か
  poolMinW: 14, poolMinH: 28, // 光だまりの最小の大きさ（絵の幅・高さに対する％）
  poolFrom: { x: 97.5, y: 31 }, // 現れる場所＝右の壁の窓（絵の上の％）
  poolRgb: "255, 238, 190", poolAlpha: 0.5, // 色（木漏れ日と同じ暖かい白）と濃さ
  autoMarginPct: 2           // スマホで寄せるとき、物の左右に残す余白（絵の幅に対する％）
};

// 常設の窓。★ 外さずに使い回す（上の注）。roomState は描き直しをまたいで持つ値。
let roomView = null;
const roomState = {
  t0: performance.now(),        // 揺れの位相の基準
  particleT0: performance.now(), // 雪・落ち葉の位相の基準（作り直した時刻）
  particleSeason: null,
  fadeArmed: true,              // 次にホームを開いたとき受付嬢をフェードで出す（ホームを離れるたびに立て直す）
  fadeStart: null,
  scrollLeft: null,             // なぞった位置（null＝まだ決めていない）
  restoring: false,
  objectsHtml: null,
  devSeason: null,              // ?dev=1 の操作（null＝端末の日付・時刻のまま）
  devHour: null,
  devEdit: false,               // ?dev=1：パーツを置き直している間（P-019）
  devSel: null,                 // 選んでいるパーツの id
  devDrag: null,                // 引きずっている最中の指の記録
  nextId: null,                 // 次に押す物の id（P-032）
  nudge: false,                 // 次の物の縁取りが明滅している間
  nudgeTimer: 0,
  panArmed: false               // スマホ：次の物が画面の外なら自動で寄せてよい間（指・ホイールで動かしたら偽。ホームを開くたびに立て直す）
};

function roomSeasonNow() {
  if (DEV_MODE && roomState.devSeason) return roomState.devSeason;
  const m = new Date().getMonth() + 1;
  return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
}
function roomHourNow() {
  if (DEV_MODE && Number.isFinite(roomState.devHour)) return roomState.devHour;
  const d = new Date();
  return Math.min(18, Math.max(6, d.getHours() + d.getMinutes() / 60));
}
// 夏だけ朝・昼・夕を時刻で重ねる（7時＝朝・12時＝昼・17時＝夕）。ほかの季節は昼の1枚。
function roomWeights(season, hour) {
  if (season !== "summer") return { morning: 0, noon: 1, evening: 0 };
  if (hour <= 7) return { morning: 1, noon: 0, evening: 0 };
  if (hour < 12) { const n = (hour - 7) / 5; return { morning: 1 - n, noon: n, evening: 0 }; }
  if (hour < 17) { const e = (hour - 12) / 5; return { morning: 0, noon: 1 - e, evening: e }; }
  return { morning: 0, noon: 0, evening: 1 };
}
// 季節と時間帯（morning／noon／evening）の層の絵の名前。dp＝null は木漏れ日の層が無い（冬）。★ paintRoomLayers と先読み（artPreloadUrls）が同じこの関数を通る（P-041）
function roomLayerFiles(season, t) {
  // ★ P-055：手前の机を空にした版（*-empty）。元の絵（*-static・winter-orig）はそのまま残してある＝ここの名前を戻せば机に本が描かれた絵に戻る
  if (season === "winter") return { st: "winter-orig-empty.webp", dp: null };
  const key = season === "summer" && t !== "noon" ? `summer-${t}` : season;
  return { st: `${key}-static-empty.webp`, dp: `${key}-dapple.webp` };
}

// ── 絵の先読み（2026-12-07・P-041）────────────────────────────────────────────
//   最初の画面を描いて load が済んだあとに、これから要る絵を「すぐ要る順」に読み込んでおく。最初の画面の表示は遅らせない（load のあと・fetchPriority は low・同時に3枚まで）。
//   順：面接の立ち絵の3枚とバッジ → 今のホームの絵（背景・受付嬢・寝床・ペン・寝姿）→ 立ち絵の残り2枚 → ほかの季節・時刻の層 → エルシーの残りの絵。
//   ★ エルシーの絵（7枚）も先読みの末尾に入れる。ただし roomElsiePlay の「最初に動かすときに読む」（roomElsie.preloaded）は、先読みが間に合わないときの保険としてそのまま残す（旗は先読みでは立てない）。表示用の版（WEB_ASSET_DIR）だけを読む。
//   ★ 置き場所の無い絵（デフォルメの受付嬢）は読まない。
const ART_PRELOAD_PARALLEL = 3;
const artPreload = { started: false, queue: [], active: 0, images: [], urls: [], headCount: 0, loaded: 0 };
function artPreloadUrls() {
  const season = roomSeasonNow();
  const W = roomWeights(season, roomHourNow());
  const nowLayers = ["morning", "noon", "evening"].filter((t) => W[t] > 0).flatMap((t) => { const f = roomLayerFiles(season, t); return f.dp ? [f.st, f.dp] : [f.st]; });
  const otherLayers = ["spring", "summer", "autumn", "winter"].flatMap((se) => ["morning", "noon", "evening"].flatMap((t) => { const f = roomLayerFiles(se, t); return f.dp ? [f.st, f.dp] : [f.st]; }));
  const portrait = (f) => `${WEB_ASSET_DIR}portrait/${PORTRAIT_FACE_FILES[f]}`;
  const home = (name) => ROOM_ASSET_DIR + name;
  const interviewArt = [portrait("a"), portrait("b"), portrait("c"), `${WEB_ASSET_DIR}icons/recorder-badge.webp`];
  const homeArt = [...nowLayers.map(home), home("summer-uketsuke.webp"), ...ROOM_PARTS.map((p) => home(p.img)), home(ROOM_HOURGLASS.glassImg), home(ROOM_ELSIE_POSES.sleep.img)];
  // ★ タイトルの次に出る画面の絵を先頭に（P-042 追記2）：保存が無ければ面接（立ち絵 a・b・c とバッジ）、面接を終えていればホーム（今のホームの絵とエルシーの寝姿）。そのあとは P-041 の順
  const head = state.player?.interviewDone ? homeArt : interviewArt;
  const urls = [
    ...head,
    ...interviewArt,
    ...homeArt,
    portrait("smile"), portrait("think"),
    ...(PORTRAIT_BLINK.on ? [`${WEB_ASSET_DIR}portrait/${PORTRAIT_BLINK.img}`] : []), // P-060：目を閉じた顔 a。最初のまばたきは3秒以降＝先頭の組（a・b・c とバッジ）には入れない（枠の img は描画のときに自分で読み込み始める）
    ...otherLayers.map(home),
    ...Object.values(ROOM_ELSIE_POSES).map((p) => home(p.img))
  ];
  artPreload.headCount = new Set(head).size; // 先頭の何枚が「次の画面の絵」か（読み終えたら先に復号しておく）
  return [...new Set(urls)];
}
function artPreloadPump() {
  while (artPreload.active < ART_PRELOAD_PARALLEL && artPreload.queue.length) {
    const img = new Image();
    img.decoding = "async";
    img.fetchPriority = "low";
    artPreload.active++;
    const index = artPreload.images.length; // この絵が先頭から何枚目か
    const done = () => { artPreload.active--; artPreload.loaded++; artPreloadPump(); };
    // 次の画面の絵（先頭 headCount 枚）は、読み終えたら先に復号しておく（押したあとの最初の描画を軽くする。ほかの絵は復号しない＝メモリを使いすぎない）
    img.onload = () => { if (index < artPreload.headCount && img.decode) img.decode().catch(() => {}); done(); };
    img.onerror = done;
    img.src = artPreload.queue.shift();
    artPreload.images.push(img); // 持っておく（読み込みの途中で捨てられない）
  }
}
// タイトルのうしろで、次の画面を見えない形で先に組んでおく（P-042 追記2）。いまはホームの窓（roomView。setHomeHtml が最初に作るものと同じ）だけ。
//   ★ 保存・面接の進み・時計には触れない（窓は DOM を作るだけ。付けない）。面接はその場で HTML を組むだけなので、絵の先読みと復号に任せる。失敗してもゲームは止めない。
function prewarmNextScreen() {
  try {
    if (titleOpen && state.player?.interviewDone && !roomView) roomView = buildRoomView();
  } catch (error) { console.warn("次の画面の先組みに失敗（無視して続けます）", error); }
}
function startArtPreload() {
  if (artPreload.started) return;
  artPreload.started = true;
  artPreload.urls = artPreloadUrls();
  artPreload.queue = artPreload.urls.slice();
  artPreloadPump();
  prewarmNextScreen();
}
// ── Service Worker の登録（2026-12-08・P-043）。2回目からは assets/web の絵を端末から出す。中身・版の上げ方・外し方は sw.js の先頭。──
//   ★ http(s) のときだけ（file:// は対象外）。★ trial/ のコピーも登録しない（2026-12-09・P-047。scripts/make-trial.js で作り直した copy には sw.js が無く、登録を試みて 404 になるため。
//     ★ 本体の Service Worker は trial/ の下を素通しにするので、本体を開いたことのある端末でもコピーは今までどおり）。登録に失敗しても遊べる。
//   ★ ?sw=off：この端末の Service Worker とキャッシュを消して、この回は登録しない（外し方②）。
//   ★ 最初に開いたときは、Service Worker が効きはじめる前に読み込まれたものがあるので、絵の先読みの一覧・今のページ・js・css を渡して覚え直してもらう（2回目に端末から出すため）。
function registerServiceWorker() {
  if (IS_TRIAL_COPY || !("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return; // ★ trial/ は ?sw=off のときも何もしない（コピーは何も登録していない）
  let off = false;
  try { off = new URLSearchParams(location.search).get("sw") === "off"; } catch (_) { /* 既定どおり登録する */ }
  if (off) {
    navigator.serviceWorker.controller?.postMessage({ type: "disable" }); // 受け持ち中の SW に「何も覚えるな」（外している最中にキャッシュが作り直されないように）
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() => (window.caches ? caches.keys() : []))
      .then((names) => Promise.all(names.filter((n) => n.startsWith("guild-log-")).map((n) => caches.delete(n))))
      .catch(() => {});
    return;
  }
  navigator.serviceWorker.register("sw.js", { scope: "./" })
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      // 覚え直してもらうもの：絵の先読みの一覧／今開いているページ／読み込んだ js・css（通信が無いときに開けるように）
      const shell = performance.getEntriesByType("resource")
        .filter((e) => (e.initiatorType === "script" || e.initiatorType === "link") && /\.(js|css)$/.test(new URL(e.name).pathname))
        .map((e) => e.name);
      const urls = [location.href.split("#")[0], ...shell, ...artPreload.urls.map((u) => new URL(u, location.href).href)]; // 開けなくなると困るもの（ページ・js・css）を先に
      if (registration.active) registration.active.postMessage({ type: "cache-assets", urls });
    })
    .catch((error) => console.warn("Service Worker を登録できません（無視して続けます）", error));
}
function scheduleArtPreload() {
  const go = () => setTimeout(() => { registerServiceWorker(); startArtPreload(); }, 0); // ★ 順は入れ替えない：?sw=off のとき、絵を読みはじめる前に Service Worker を止める。登録の続きは非同期なので、先読みの一覧はそれまでに出来ている
  if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
}

// 雪と落ち葉の粒の値（乱数は使わず、番号から決める）
function roomPseudo(i, k) {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// エルシーの絵の枠（寝床の後ろ・前の2つ。ふだんは隠れている。描くのは paintRoomElsie）
function roomElsieSlotHtml(slot) {
  return `<div class="room-elsie" data-elsie="${slot}" hidden><i class="room-shadow"></i><img alt="" draggable="false"></div>`;
}
// 部屋の絵の層（背景・受付嬢・パーツ・粒）。常設の窓と、?dev=1 の「12通りを見る」の12枚が同じものを使う（P-022。描き方を2通り持たない）
function roomLayersHtml() {
  const groups = ["morning", "noon", "evening"].map((t) =>
    `<div class="room-tg" data-t="${t}" hidden><img class="room-st" alt="" draggable="false"><div class="room-sun"><img class="room-dp" alt="" draggable="false"></div></div>`).join("");
  return `
          ${groups}
          <img class="room-uk" src="${ROOM_ASSET_DIR}summer-uketsuke.webp" alt="" draggable="false">
          <div class="room-parts">${roomElsieSlotHtml("back")}${ROOM_PARTS.map((p0) => { const p = roomPartNow(p0); return `<div class="room-part" data-part="${p.id}" style="left:${p.x}%;top:${p.y}%;width:${p.w}%">${p.shadow ? `<i class="room-shadow" style="--scx:${p.shadow.cx};--sw:${p.shadow.sw};--sar:${p.shadow.ar}"></i>` : ""}${roomPartHtml(p)}</div>`; }).join("")}${roomElsieSlotHtml("front")}</div>
          <div class="room-fx"><div class="room-snowwin"></div></div>`;
}

function buildRoomView() {
  const el = document.createElement("section");
  el.className = "room-window";
  el.setAttribute("aria-label", "ギルドの中");
  el.innerHTML = `
    <div class="room-viewport">
      <div class="room-scroll" tabindex="0">
        <div class="room-stage moving">${roomLayersHtml()}
          <div class="room-pool" aria-hidden="true"></div>
          <div class="room-objects"></div>
        </div>
      </div>
      <p class="room-notice" role="status" hidden></p>
    </div>
    ${DEV_MODE ? `
    <div class="room-dev" data-room-dev>
      <div class="room-dev-row" role="group" aria-label="季節">
        ${[["auto", "自動"], ["spring", "春"], ["summer", "夏"], ["autumn", "秋"], ["winter", "冬"]].map(([k, l]) => `<button type="button" class="room-dev-btn" data-room-dev-season="${k}" aria-pressed="false">${l}</button>`).join("")}
      </div>
      <div class="room-dev-row">
        <label>時刻 <input type="range" class="room-dev-hour" min="6" max="18" step="0.25" value="12"></label>
        <output class="room-dev-hourout"></output>
        <button type="button" class="room-dev-btn" data-room-dev-now>いまの時刻</button>
      </div>
      <div class="room-dev-row" data-room-dev-parts>
        <button type="button" class="room-dev-btn" data-room-dev-edit aria-pressed="false">置き直す</button>
        <span data-room-dev-editonly hidden>
          <button type="button" class="room-dev-btn" data-room-dev-size="1" disabled>大きく</button>
          <button type="button" class="room-dev-btn" data-room-dev-size="-1" disabled>小さく</button>
          <button type="button" class="room-dev-btn" data-room-dev-reset>元に戻す</button>
        </span>
        <span class="room-dev-sel" role="status"></span>
      </div>
      <div class="room-dev-row" role="group" aria-label="エルシーの場面">
        <button type="button" class="room-dev-btn" data-room-dev-elsie="depart">エルシー：出発前（走る）</button>
        <button type="button" class="room-dev-btn" data-room-dev-elsie="left">エルシー：置いていかれた（ため息）</button>
        <button type="button" class="room-dev-btn" data-room-dev-elsie="greet">エルシー：帰還（出迎え）</button>
      </div>
      <div class="room-dev-row">
        <button type="button" class="room-dev-btn" data-room-dev-sheet>12通りを見る</button>
      </div>
      <details class="room-dev-pfade" data-pf-panel>
        <summary>立ち絵の出し方（面接の受付嬢の顔が変わるとき・仮）</summary>
        <div class="room-dev-row">
          <label>場面 <select data-pf-scene>${PORTRAIT_FADE.map((r) => `<option value="${r.id}">${r.label}</option>`).join("")}</select></label>
          <label>出す顔 <select data-pf-face>${Object.keys(PORTRAIT_FACE_FILES).map((f) => `<option value="${f}">${PORTRAIT_FACE_LABELS[f]}</option>`).join("")}</select></label>
        </div>
        <div class="room-dev-row">
          <label>消える（ms） <input type="number" class="room-dev-num" data-pf-out min="0" max="${PORTRAIT_FADE_MAX_MS}" step="50"></label>
          <label>出る（ms） <input type="number" class="room-dev-num" data-pf-in min="0" max="${PORTRAIT_FADE_MAX_MS}" step="50"></label>
          <label><input type="checkbox" data-pf-overlap> 重ねる（同時に始める）</label>
          <label>間（ms） <input type="number" class="room-dev-num" data-pf-gap min="0" max="${PORTRAIT_FADE_MAX_MS}" step="50"></label>
        </div>
        <div class="room-dev-row">
          <div class="pfade-sample" data-pf-sample aria-hidden="true"></div>
          <span class="room-dev-sel" data-pf-note role="status"></span>
          <button type="button" class="room-dev-btn" data-pf-replay>もう一度流す</button>
          <button type="button" class="room-dev-btn" data-pf-reset>元に戻す</button>
        </div>
      </details>
      <div class="room-dev-row">
        <button type="button" class="room-dev-btn" data-room-dev-copy>今の値を写す</button>
        <span class="room-dev-copystate" role="status"></span>
      </div>
      <textarea class="room-dev-out" readonly rows="6" hidden aria-label="今の値（選んでコピーできる）"></textarea>
      <div class="room-dev-row room-dev-foot">
        <button type="button" class="room-dev-btn" data-room-dev-reset-mock onclick="resetMockData()">Mock初期化</button>
        <span class="room-dev-version" data-room-dev-version>${assetVersionText()}</span>
      </div>
    </div>` : ""}`;
  el.querySelector(".room-scroll").addEventListener("scroll", (e) => {
    if (!roomState.restoring) roomState.scrollLeft = e.currentTarget.scrollLeft;
  });
  // 指・ホイール・キーで動かしたら、次の物への自動の寄せはそれ以上しない（P-032）。★ scroll では判定しない（自分で寄せた動きも scroll で届くため）
  for (const ev of ["pointerdown", "touchstart", "wheel", "keydown"]) el.querySelector(".room-scroll").addEventListener(ev, () => { roomState.panArmed = false; }, { passive: true });
  // 次の物の目印の数（P-032。ROOM_NEXT の表から）
  el.style.setProperty("--pool-move", `${ROOM_NEXT.poolMoveMs}ms`);
  el.style.setProperty("--pool-fade", `${ROOM_NEXT.poolFadeMs}ms`);
  el.style.setProperty("--pool-rgb", ROOM_NEXT.poolRgb);
  el.style.setProperty("--pool-a", String(ROOM_NEXT.poolAlpha));
  el.style.setProperty("--nudge-ms", `${ROOM_NEXT.nudgePeriodMs}ms`);
  if (DEV_MODE) {
    el.querySelectorAll("[data-room-dev-season]").forEach((b) => b.addEventListener("click", () => {
      roomState.devSeason = b.dataset.roomDevSeason === "auto" ? null : b.dataset.roomDevSeason;
      syncRoomView();
    }));
    el.querySelector(".room-dev-hour").addEventListener("input", (e) => { roomState.devHour = Number(e.currentTarget.value); syncRoomView(); });
    el.querySelector("[data-room-dev-now]").addEventListener("click", () => { roomState.devHour = null; syncRoomView(); });
    bindRoomDevParts(el);
    el.querySelector("[data-room-dev-sheet]").addEventListener("click", openRoomSheet);
    bindPortraitFadeDev(el);
    // エルシーの3つの場面をすぐ再生する（P-030。エルシーがギルドにいるかに関わらず頭から動かす。終わったあとは本当の状態の姿）
    el.querySelectorAll("[data-room-dev-elsie]").forEach((b) => b.addEventListener("click", () => roomElsiePlay(b.dataset.roomDevElsie)));
  }
  return el;
}

// 配信された app.js の版（2026-09-18・EX-136。2026-12-05・P-038 で画面左上の帯から ?dev=1 のホームの下の道具の並びの端へ移した）。
//   ★ 実機で「新しい版が来ているか」を目で確かめるためだけの表示。index.html の読み込み側が <html data-asset-version> に入れる（ETag か Last-Modified の末尾12文字）。
//   file:// では版が取れないので何も出ない（空）。
function assetVersionText() {
  try {
    const v = document.documentElement.getAttribute("data-asset-version");
    return v ? `版 ${escapeHtml(v)}` : "";
  } catch (_) { return ""; }
}

// ?dev=1 の「立ち絵の出し方」（P-037）。場面を選び、出す顔・時間を数字で変えると、すぐ小さな見本の枠で「前の顔 → 次の顔」を流す
//   （面接を最初からやり直さなくても見られる）。変えた値は DEV 専用の鍵に残り、「今の値を写す」に表の形で載る。
//   ★ 見本は「動きを減らす」設定でも流す（数字を見るための道具なので）。ゲームの面接の枠は、その設定のとき即入れ替え。
function bindPortraitFadeDev(el) {
  const panel = el.querySelector("[data-pf-panel]");
  const sample = panel.querySelector("[data-pf-sample]");
  const q = (sel) => panel.querySelector(sel);
  const scene = () => q("[data-pf-scene]").value;
  // P-059：口パクが無いので、「合格です！」へ変わる前に出ている顔は「最初に出るとき」の顔（表の from の値ではなく、いまの enter の顔）
  const fromOf = (id) => (id === "hired" && !PORTRAIT_MOUTH_FLAP ? portraitFadeNow("enter").face : PORTRAIT_FADE.find((r) => r.id === id).from);
  const show = () => {
    const row = portraitFadeNow(scene());
    q("[data-pf-face]").value = row.face;
    q("[data-pf-out]").value = String(row.out);
    q("[data-pf-in]").value = String(row.in);
    q("[data-pf-overlap]").checked = row.overlap;
    q("[data-pf-gap]").value = String(row.gap);
    const first = fromOf(scene()) === null; // 最初に出る場面は、消える顔が無い
    for (const sel of ["[data-pf-out]", "[data-pf-overlap]", "[data-pf-gap]"]) q(sel).disabled = first;
    q("[data-pf-note]").textContent = first ? "何も出ていない所から出る（消える時間・重ねる・間は効かない）" : `前の顔：${PORTRAIT_FACE_LABELS[fromOf(scene())]}${PORTRAIT_MOUTH_FLAP ? "（口パクは今までどおり即入れ替え）" : "（面接中の顔は変わらない）"}`;
  };
  const replay = () => {
    if (!sample.firstChild) {
      // 5枚の絵は、開いたときに初めて読み込む（開かないあいだはゲームに重さを足さない）
      sample.innerHTML = Object.keys(PORTRAIT_FACE_FILES).map((f) => `<img class="pfade-face" data-f="${f}" src="${WEB_ASSET_DIR}portrait/${PORTRAIT_FACE_FILES[f]}" alt="" draggable="false">`).join("");
    }
    const row = portraitFadeNow(scene());
    portraitFadeRun(sample, ".pfade-face", fromOf(scene()), row.face, row, true);
  };
  panel.addEventListener("toggle", () => { if (panel.open) { show(); replay(); } });
  q("[data-pf-scene]").addEventListener("change", () => { show(); replay(); });
  const change = (patch) => { setPortraitFadeDev(scene(), patch); replay(); };
  q("[data-pf-face]").addEventListener("change", (e) => change({ face: e.currentTarget.value }));
  q("[data-pf-out]").addEventListener("input", (e) => change({ out: e.currentTarget.valueAsNumber }));
  q("[data-pf-in]").addEventListener("input", (e) => change({ in: e.currentTarget.valueAsNumber }));
  q("[data-pf-overlap]").addEventListener("change", (e) => change({ overlap: e.currentTarget.checked }));
  q("[data-pf-gap]").addEventListener("input", (e) => change({ gap: e.currentTarget.valueAsNumber }));
  q("[data-pf-replay]").addEventListener("click", replay);
  q("[data-pf-reset]").addEventListener("click", () => {
    portraitFadeDev = {};
    savePortraitFadeDev();
    show();
    replay();
  });
}

// ?dev=1 のパーツ置き直し（P-019）。「置き直す」が入っているあいだ：パーツは指（とマウス）で引きずれ、押せる枠は働かない。
//   ★ スマホ：パーツの上で始めた指の動きはパーツを動かし（.room-edit .room-part は touch-action: none）、それ以外の所で始めた動きは今までどおり部屋を見渡す。
function bindRoomDevParts(el) {
  const stage = el.querySelector(".room-stage");
  const endDrag = (e) => {
    const d = roomState.devDrag;
    if (!d || (e && d.pid !== e.pointerId)) return;
    roomState.devDrag = null;
    roomState.objectsHtml = null; // 押せる枠（寝床・ペン）をパーツの新しい位置で作り直す
    updateRoomObjects();
    syncRoomView();
  };
  el.querySelectorAll(".room-part").forEach((n) => {
    n.addEventListener("pointerdown", (e) => {
      if (!roomState.devEdit) return;
      const p = roomPartNow(ROOM_PARTS.find((q) => q.id === n.dataset.part));
      roomState.devSel = p.id;
      roomState.devDrag = { id: p.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, x0: p.x, y0: p.y };
      try { n.setPointerCapture(e.pointerId); } catch (_) { /* 取れなくても動かせる */ }
      e.preventDefault();
      syncRoomView();
    });
    n.addEventListener("pointermove", (e) => {
      const d = roomState.devDrag;
      if (!d || d.pid !== e.pointerId) return;
      const r = stage.getBoundingClientRect();
      setRoomDevPart(d.id, { x: d.x0 + (e.clientX - d.sx) / r.width * 100, y: d.y0 + (e.clientY - d.sy) / r.height * 100 });
      syncRoomView();
    });
    n.addEventListener("pointerup", endDrag);
    n.addEventListener("pointercancel", endDrag);
  });
  el.querySelector("[data-room-dev-edit]").addEventListener("click", () => {
    roomState.devEdit = !roomState.devEdit;
    roomState.devSel = null;
    roomState.devDrag = null;
    roomMenu = null; // 開いている吹き出しは閉じる
    roomState.objectsHtml = null;
    render();
  });
  el.querySelectorAll("[data-room-dev-size]").forEach((b) => b.addEventListener("click", () => {
    if (!roomState.devSel) return;
    const p = roomPartNow(ROOM_PARTS.find((q) => q.id === roomState.devSel));
    setRoomDevPart(p.id, { w: p.w + Number(b.dataset.roomDevSize) * ROOM_DEV_SIZE_STEP });
    roomState.objectsHtml = null;
    updateRoomObjects();
    syncRoomView();
  }));
  el.querySelector("[data-room-dev-reset]").addEventListener("click", () => {
    roomDevParts = {};
    saveRoomDevParts();
    roomState.objectsHtml = null;
    updateRoomObjects();
    syncRoomView();
  });
  el.querySelector("[data-room-dev-copy]").addEventListener("click", async () => {
    const text = devExportText();
    const out = el.querySelector(".room-dev-out");
    const st = el.querySelector(".room-dev-copystate");
    out.hidden = false; // 写せない端末のために、同じ文を選べる欄にも出す
    out.value = text;
    out.focus();
    out.select();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
      try { ok = document.execCommand("copy"); } catch (__) { ok = false; }
    }
    st.textContent = ok ? "写しました" : "写せませんでした（下の欄から選んでコピーしてください）";
  });
}

function roomSetSrc(img, name) {
  const url = ROOM_ASSET_DIR + name;
  if (img.dataset.src !== url) { img.dataset.src = url; img.src = url; }
}

// 季節・時刻に合わせて絵の層・粒を整える。★ 揺れの位相は触らない（動いている最中に触ると跳ぶ）。
function syncRoomView() {
  const el = roomView;
  if (!el) return;
  const season = roomSeasonNow();
  const hour = roomHourNow();
  paintRoomLayers(el, season, hour);
  syncRoomDesk(el);
  syncRoomElsie(el);
  syncRoomHourglass(el);
  syncRoomGauges(el);
  const stage = el.querySelector(".room-stage");
  // パーツの置き直し中の印（?dev=1）
  const editing = DEV_MODE && roomState.devEdit;
  stage.classList.toggle("room-edit", editing);
  el.querySelectorAll(".room-part").forEach((n) => {
    n.classList.toggle("sel", editing && roomState.devSel === n.dataset.part);
  });
  if (roomState.particleSeason !== season) {
    roomState.particleSeason = season;
    roomState.particleT0 = performance.now();
    buildRoomParticles(el, season);
    setRoomParticleDelays(el);
  }
  if (DEV_MODE) {
    el.querySelectorAll("[data-room-dev-season]").forEach((b) => b.setAttribute("aria-pressed", String((roomState.devSeason ?? "auto") === b.dataset.roomDevSeason)));
    const H = Math.floor(hour);
    el.querySelector("[data-room-dev-edit]").setAttribute("aria-pressed", String(editing));
    el.querySelector("[data-room-dev-editonly]").hidden = !editing;
    el.querySelectorAll("[data-room-dev-size]").forEach((b) => { b.disabled = !roomState.devSel; });
    const selObj = ROOM_OBJECTS.find((o) => o.id === roomState.devSel);
    el.querySelector(".room-dev-sel").textContent = !editing ? "" : selObj ? `選んでいる：${selObj.label}` : "パーツを引きずって動かす（それ以外の所をなぞると見渡す）";
    el.querySelector(".room-dev-hour").value = String(hour);
    el.querySelector(".room-dev-hourout").textContent = `${H}:${String(Math.round((hour - H) * 60)).padStart(2, "0")}`;
  }
}

// 季節・時刻に合わせた絵の層（背景・木漏れ日・受付嬢の色寄せ・パーツの位置と影）を、窓 el の中に塗る。
//   ★ 常設の窓（syncRoomView）と、?dev=1 の「12通りを見る」の1枚1枚（P-022）が同じこの関数を通る。**el の外の状態（roomState など）は読まない・書かない。**
function paintRoomLayers(el, season, hour) {
  const winter = season === "winter";
  const W = roomWeights(season, hour);
  const stage = el.querySelector(".room-stage");
  const fx = ROOM_SEASON_FX[season];
  if (fx) {
    stage.style.setProperty("--dur", `${fx.dur}s`);
    stage.style.setProperty("--dx", fx.dx);
    stage.style.setProperty("--gain", String(fx.gain));
  }
  el.querySelectorAll(".room-tg").forEach((g) => {
    const t = g.dataset.t;
    g.style.opacity = String(W[t]);
    g.hidden = W[t] === 0;
    if (W[t] === 0) return;
    const files = roomLayerFiles(season, t);
    roomSetSrc(g.querySelector(".room-st"), files.st);
    const sun = g.querySelector(".room-sun");
    sun.hidden = winter;
    if (files.dp) roomSetSrc(g.querySelector(".room-dp"), files.dp);
  });
  // 受付嬢の色寄せ（夕方は暖かく少し暗く、朝は少し明るく。試作の値）
  const e = W.evening;
  const m = W.morning;
  stage.style.setProperty("--ukf", `brightness(${(1 - 0.22 * e + 0.04 * m).toFixed(2)}) sepia(${(0.45 * e).toFixed(2)}) saturate(${(1 + 0.3 * e - 0.15 * m).toFixed(2)})`);
  // パーツの影（時刻と季節で変わる）
  const sh = roomShadow(hour, season);
  stage.style.setProperty("--sh-dx", String(sh.dx));
  stage.style.setProperty("--sh-len", String(sh.len));
  stage.style.setProperty("--sh-a", String(sh.alpha));
  stage.dataset.season = season;
  stage.dataset.hour = String(hour);
  // パーツの位置（表の値。?dev=1 で動かしていれば、その値）
  el.querySelectorAll(".room-part").forEach((n) => {
    const p = roomPartNow(ROOM_PARTS.find((q) => q.id === n.dataset.part));
    n.style.left = `${p.x}%`;
    n.style.top = `${p.y}%`;
    n.style.width = `${p.w}%`;
  });
}

// 落ち葉（秋・木から）と雪（冬・窓の中だけ）。季節が替わったときだけ作り直す。
function buildRoomParticles(el, season) {
  const fx = el.querySelector(".room-fx");
  fx.querySelectorAll(".room-leaf").forEach((n) => n.remove());
  const win = el.querySelector(".room-snowwin");
  win.innerHTML = "";
  if (season === "autumn") {
    const colors = ["#c8501e", "#e0862a", "#a8381a", "#d9a02c"];
    for (let i = 0; i < 9; i++) {
      const n = document.createElement("i");
      n.className = "room-leaf";
      const dur = 7 + roomPseudo(i, 5) * 6;
      n.style.left = `${18 + roomPseudo(i, 1) * 48}%`;
      n.style.top = `${4 + roomPseudo(i, 2) * 20}%`;
      n.style.setProperty("--lc", colors[i % 4]);
      n.style.setProperty("--lx", `${(roomPseudo(i, 3) * 6 - 3).toFixed(1)}cqw`);
      n.style.animationDuration = `${dur.toFixed(1)}s`;
      n.dataset.dur = dur.toFixed(1);
      n.dataset.ph = (roomPseudo(i, 4) * 12).toFixed(1);
      fx.appendChild(n);
    }
  }
  if (season === "winter") {
    for (let i = 0; i < 26; i++) {
      const n = document.createElement("i");
      n.className = "room-flake";
      const dur = 4 + roomPseudo(i, 5) * 5;
      n.style.left = `${roomPseudo(i, 1) * 95}%`;
      n.style.width = `${4 + roomPseudo(i, 2) * 7}%`;
      n.style.setProperty("--sx", `${roomPseudo(i, 3) * 60 - 30}%`);
      n.style.animationDuration = `${dur.toFixed(1)}s`;
      n.dataset.dur = dur.toFixed(1);
      n.dataset.ph = (roomPseudo(i, 4) * 9).toFixed(1);
      win.appendChild(n);
    }
  }
}

// 付け直したとき（アニメーションが最初からやり直しになるとき）に、位相を元の続きへ合わせる。
function setRoomParticleDelays(el) {
  const now = performance.now();
  const swayDur = ROOM_SEASON_FX[roomSeasonNow()]?.dur;
  if (swayDur) {
    const d = -(((now - roomState.t0) / 1000) % swayDur);
    el.querySelectorAll(".room-dp").forEach((n) => { n.style.animationDelay = `${d.toFixed(3)}s`; });
  }
  el.querySelectorAll(".room-leaf, .room-flake").forEach((n) => {
    const dur = Number(n.dataset.dur);
    const d = -((((now - roomState.particleT0) / 1000) + Number(n.dataset.ph)) % dur);
    n.style.animationDelay = `${d.toFixed(3)}s`;
  });
}

// ── ?dev=1「12通りを見る」（2026-11-28・P-022）──────────────────────────────────
//   ★ 季節4つ × 朝・昼・夕（7・12・17時）の12枚の小さな窓を一度に並べる（季節が行・時刻が列）。部屋の絵は層とパーツに分けていくので、
//     組み合わせで崩れていないかを、1つずつ切り替えずに見るための道具。**?dev=1 なしでは出ない・開かない**。
//   ★ 常設の窓（roomView）の季節・時刻（roomState.devSeason／devHour）には触れない。12枚それぞれが paintRoomLayers に季節と時刻を直に渡す。
//   ★ 重ね窓は **document.body** に付ける（#app の外）。ホームは1秒ごとに描き直され、#app の中の roomView 以外は外されるため。
//   ★ 押せる枠・吹き出しは12枚には無い（働きは止まっている）。揺れ・フェードは無し、雪と落ち葉は止めた1コマを置く（撮るたびに同じ絵になる）。
//   ★ room-sheet.js（tools/）は、この一覧を開いて撮るだけ（同じ描き方を2通り持たない）。
const ROOM_SHEET_SEASONS = [["spring", "春"], ["summer", "夏"], ["autumn", "秋"], ["winter", "冬"]];
const ROOM_SHEET_TIMES = [[7, "朝"], [12, "昼"], [17, "夕"]];
let roomSheetEl = null;
function openRoomSheet() {
  if (!DEV_MODE || roomSheetEl) return;
  const el = document.createElement("div");
  el.className = "room-sheet";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "季節と時刻の12通り");
  const cells = ROOM_SHEET_SEASONS.flatMap(([season, sl]) => ROOM_SHEET_TIMES.map(([hour, tl]) =>
    `<figure class="room-mini" data-mini-season="${season}" data-mini-hour="${hour}"><div class="room-stage">${roomLayersHtml()}</div><figcaption>${sl}・${tl}</figcaption></figure>`)).join("");
  el.innerHTML = `
    <div class="room-sheet-head"><span>季節 × 時刻（12通り）</span><button type="button" class="room-dev-btn" data-room-sheet-close>閉じる</button></div>
    <div class="room-sheet-grid">${cells}</div>`;
  el.querySelectorAll(".room-mini").forEach((m) => {
    const season = m.dataset.miniSeason;
    paintRoomLayers(m, season, Number(m.dataset.miniHour));
    m.querySelector(".room-uk").className = "room-uk shown"; // 受付嬢はフェードなしで出す
    paintRoomElsie(m, roomElsieAt("rest", 0)); // エルシーはふだんの寝姿（P-030）
    buildRoomParticles(m, season);
    m.querySelectorAll(".room-leaf, .room-flake").forEach((n) => { // 止めた1コマ（番号から決まる位相）
      n.style.animationDelay = `${(-(Number(n.dataset.ph) % Number(n.dataset.dur))).toFixed(3)}s`;
    });
  });
  el.querySelector("[data-room-sheet-close]").addEventListener("click", closeRoomSheet);
  document.body.appendChild(el);
  roomSheetEl = el;
}
function closeRoomSheet() {
  if (roomSheetEl) roomSheetEl.remove();
  roomSheetEl = null;
}

// ホームの窓の中身（物の枠・吹き出し・一言）を今の状態に合わせる。背景の層には触らない。
function updateRoomObjects() {
  const el = roomView;
  const layer = el.querySelector(".room-objects");
  const html = roomObjectsHtml();
  if (html !== roomState.objectsHtml) { // 変わっていなければ触らない（押している最中の枠を作り直して、押しを落とさない）
    roomState.objectsHtml = html;
    layer.innerHTML = html;
  }
  const note = el.querySelector(".room-notice");
  if (note.textContent !== roomNotice) note.textContent = roomNotice;
  note.hidden = !roomNotice;
  syncRoomNext(); // 物の枠を作り直したあとでも、次の物の目印を付け直す（P-032）
}

// ── 次に押す物の目印（P-032）──────────────────────────────────────────────────────
// 次に押す物の id。付箋（STICKY_NOTES）の今の段から表（ROOM_NEXT_BY_STICKY）で引く。★ 画面の付箋と同じ段（剝がした・やり終えた段は null）
function roomNextObjectId() {
  const note = currentStickyNote();
  // ★ P-038（仮・作者未確認）：最初の綴じの促し（bindPromptShowsPrompt）が出ているあいだ、**付箋が貼られていなければ**ペンを次の物にする
  //   （付箋が貼られている段は付箋の段を先にする＝待つ段で押す物が無いときもペンは光らない）。
  //   光だまり・約8秒の明滅・数え直しは P-032 の作りがそのまま効く。最初の報告書を開くと「届いた報告書を読む」の付箋が済むので、そこからペンが次の物になる。
  if (!note) return bindPromptShowsPrompt() && roomObjectPushable(ROOM_OBJECTS.find((x) => x.id === "pen")) ? "pen" : null;
  const id = ROOM_NEXT_BY_STICKY[note.id] ?? null;
  return id && roomObjectPushable(ROOM_OBJECTS.find((x) => x.id === id)) ? id : null; // 押せる物だけ
}
function roomObjectPushable(o) {
  return !!o && !(o.show && !o.show()) && !!o.act && !(o.enabled && !o.enabled());
}
// 明滅までの数え直し（次の物が変わったとき・押したとき・ホームを開いたとき）。★ 時間は描き直しの回数に頼らない（遠征が無いと描き直しは60秒ごと）
function roomNextRestart() {
  clearTimeout(roomState.nudgeTimer);
  roomState.nudge = false;
  if (!roomState.nextId) return;
  roomState.nudgeTimer = setTimeout(() => {
    roomState.nudge = true;
    if (roomView?.isConnected) applyRoomNextClasses();
  }, ROOM_NEXT.nudgeMs);
}
function applyRoomNextClasses() {
  if (!roomView) return;
  for (const n of roomView.querySelectorAll(".room-hit")) {
    const isNext = n.dataset.roomObject === roomState.nextId;
    n.classList.toggle("next", isNext);
    n.classList.toggle("nudge", isNext && roomState.nudge);
  }
}
// 光だまり：次の物の真ん中に、ゆっくり寄って重なる。次の物が無いときは消える。最初は右の壁の窓から現れる
function paintRoomPool() {
  const pool = roomView?.querySelector(".room-pool");
  if (!pool) return;
  const found = roomState.nextId && ROOM_OBJECTS.find((x) => x.id === roomState.nextId);
  if (!found) { pool.classList.remove("on"); pool.dataset.target = ""; return; }
  const o = roomObjectBox(found);
  const N = ROOM_NEXT;
  const put = (cx, cy) => {
    pool.style.left = `${+cx.toFixed(2)}%`;
    pool.style.top = `${+cy.toFixed(2)}%`;
    pool.style.width = `${+Math.max(o.w * N.poolScale, N.poolMinW).toFixed(2)}%`;
    pool.style.height = `${+Math.max(o.h * N.poolScale, N.poolMinH).toFixed(2)}%`;
  };
  if (!pool.classList.contains("on") && !prefersReducedMotion()) { // 現れるとき：窓の位置に置いてから、物へ寄る
    pool.style.transition = "none";
    put(N.poolFrom.x, N.poolFrom.y);
    void pool.offsetWidth;
    pool.style.transition = "";
  }
  put(o.x + o.w / 2, o.y + o.h / 2);
  pool.classList.add("on");
  pool.dataset.target = roomState.nextId;
}
// スマホ：次の物が画面の外なら、見える位置まで寄せる（最小限）。指・ホイールで動かしたあとは寄せない（panArmed）
function roomPanToNext(smooth) {
  const found = roomState.nextId && ROOM_OBJECTS.find((x) => x.id === roomState.nextId);
  if (!found || !roomView) return;
  const scroller = roomView.querySelector(".room-scroll");
  const stageW = roomView.querySelector(".room-stage").offsetWidth;
  const view = scroller.clientWidth;
  if (stageW <= view + 1) return; // 全体が入っている（横長の画面）
  const o = roomObjectBox(found);
  const m = stageW * ROOM_NEXT.autoMarginPct / 100;
  const l = stageW * o.x / 100 - m;
  const r = stageW * (o.x + o.w) / 100 + m;
  let t = scroller.scrollLeft;
  if (r - l >= view) t = (l + r) / 2 - view / 2;
  else if (l < t) t = l;
  else if (r > t + view) t = r - view;
  t = Math.min(Math.max(0, t), stageW - view);
  if (Math.abs(t - scroller.scrollLeft) < 1) return;
  roomState.scrollLeft = t;
  scroller.scrollTo({ left: t, behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto" });
}
// 重ね窓を閉じて部屋に戻ったとき（P-033）。部屋は外れずに残っているので、ホームを開き直したときの扱い（setHomeHtml の付け直しの側）を
// ここで当てる：受付嬢をフェードで出し直し（P-015。ホームを開き直したとき1回）、明滅までを数え直し、スマホで次の物が画面の外なら寄せる（P-032）。
// なぞった位置・揺れの位相は部屋が残っているのでそのまま。
function roomReturnedFromWindow() {
  if (!roomView?.isConnected) return;
  const uk = roomView.querySelector(".room-uk");
  if (uk) {
    roomState.fadeArmed = false;
    roomState.fadeStart = performance.now();
    uk.className = "room-uk"; // 同じ class のままだとアニメーションが始まり直さない
    void uk.offsetWidth;
    uk.className = "room-uk fade";
    uk.style.animationDelay = `${(ROOM_FADE_DELAY_MS / 1000).toFixed(3)}s`;
  }
  roomNextRestart();
  applyRoomNextClasses();
  roomState.panArmed = false;
  roomPanToNext(false);
  roomState.panArmed = true;
}
function syncRoomNext() {
  if (!roomView) return;
  const id = roomNextObjectId();
  const changed = id !== roomState.nextId;
  roomState.nextId = id;
  if (changed) roomNextRestart();
  applyRoomNextClasses();
  paintRoomPool();
  if (changed && id && roomState.panArmed) roomPanToNext(true); // ホームを見ている途中で次の物が変わったとき（指で動かす前だけ）
}

// 押せる枠の位置。★ パーツ（ROOM_PARTS）と同じ id の物は、パーツの今の絵の位置から決める（P-018。?dev=1 で置き直したときも枠が付いてくる）
function roomObjectBox(o) {
  return ROOM_PARTS.some((p) => p.id === o.id) ? { ...o, ...roomPartBox(o.id) } : o;
}

function roomObjectsHtml() {
  const mx = ROOM_HIT_MARGIN_X;
  const my = ROOM_HIT_MARGIN_Y;
  return ROOM_OBJECTS.filter((o) => !o.show || o.show()).map(roomObjectBox).map((o) => o.act && (!o.enabled || o.enabled())
    ? `<button class="room-hit" type="button" data-room-object="${o.id}" style="left:${+(o.x - mx).toFixed(2)}%;top:${o.y - my}%;width:${+(o.w + mx * 2).toFixed(2)}%;height:${o.h + my * 2}%" onclick="tapRoomObject('${o.id}')"><span class="room-frame" style="inset:${+(my / (o.h + my * 2) * 100).toFixed(2)}% ${+(mx / (o.w + mx * 2) * 100).toFixed(2)}%">${o.label}</span></button>`
    : `<span class="room-thing" data-room-object="${o.id}" style="left:${o.x}%;top:${o.y}%;width:${o.w}%;height:${o.h}%">${o.label}</span>`).join("") + roomMenuHtml() + roomNoticeBubbleHtml();
}

function roomMenuHtml() {
  if (DEV_MODE && roomState.devEdit) return ""; // 置き直している間は吹き出しも出さない（P-019）
  const found = ROOM_OBJECTS.find((x) => x.id === roomMenu);
  const o = found && roomObjectBox(found);
  const items = (ROOM_MENUS[roomMenu] ?? []).filter((m) => !m.show || m.show());
  if (!o || items.length === 0) return "";
  // 吹き出しは窓の中（絵の上）に出す＝物と一緒になぞって動く。右寄りの物は右端をそろえる
  return `<div class="room-bubble" role="menu" style="${o.x > 70 ? `right:${+Math.max(100 - o.x - o.w, 1).toFixed(2)}%` : `left:${+Math.max(o.x, 1).toFixed(2)}%`};bottom:${100 - o.y + 2}%">${items.map((m) =>
    `<button class="room-bubble-item" type="button" role="menuitem" onclick="tapRoomMenuItem('${m.id}')">${m.label}</button>`).join("")}</div>`;
}

function toggleRoomMenu(id) {
  roomMenu = roomMenu === id ? null : id;
  render();
}

// ★ 項目は添字でなく id で引く（1秒ごとの再描画で条件が変わっても、押した項目がずれない）。
//   ★ 閉じるときは描き直さず吹き出しだけ外す（綴じるカードへのスクロールを再描画で途切れさせない）
function tapRoomMenuItem(id) {
  const item = (ROOM_MENUS[roomMenu] ?? []).find((m) => m.id === id);
  roomMenu = null;
  document.querySelector(".room-bubble")?.remove();
  roomState.objectsHtml = null; // 吹き出しを外したので、次の描き直しで物の枠を作り直す
  if (item?.act) item.act();
}

function tapRoomObject(id) {
  if (DEV_MODE && roomState.devEdit) return; // 置き直している間は、押せる枠の働き（吹き出し・画面の移動）を止める（P-019）
  const o = ROOM_OBJECTS.find((x) => x.id === id);
  if (id === roomState.nextId) { roomNextRestart(); applyRoomNextClasses(); } // 押したら明滅を止めて、数え直す（P-032）
  if (o?.act && (!o.enabled || o.enabled())) o.act();
}

function showRoomNotice(text) {
  roomNotice = text;
  render();
}

// ホームの html に窓を差し込む。★ 窓（roomView）がいまホームに付いていれば、**外さずに**まわりだけ入れ替える
//   （外すと揺れ・フェードがやり直しになり、スマホでなぞっている最中の指も切れる）。付いていなければ（ほかの画面から戻った）付け直し、
//   揺れの位相・なぞった位置を戻して、受付嬢をフェードで出す。
// アプリ風の枠（P-045）：部屋より下のカード類を入れる帯。★ 帯の要素は1つを使い回す（作り直すと、1秒ごとの描き直しのたびに動かした位置が先頭へ戻る）。中身だけを入れ替える。
let homeLowerEl = null;
function placeHomeLower(nodes) {
  if (!homeLowerEl) { homeLowerEl = document.createElement("div"); homeLowerEl.className = "home-lower"; }
  homeLowerEl.replaceChildren(...nodes);
  if (roomView.nextSibling !== homeLowerEl) roomView.after(homeLowerEl);
}
// 画面を移ったら一番上から見せる（setRoute と就任のあと）。アプリ風の枠では、動くのはページ（window）ではなく #app と帯
function resetAppFrameScroll() {
  app.scrollTop = 0;
  if (homeLowerEl) homeLowerEl.scrollTop = 0;
}
function setHomeHtml(html) {
  if (!roomView) roomView = buildRoomView();
  if (route === "home") roomHourglassStartPending(); // 出発したら砂時計が返る（P-053）。窓の中身を描く前に始める
  if (route === "home") roomElsieStartPending(); // 出発・帰還のあとの動き（P-030）。静かな姿を描く前に決めておく。★ 重ね窓が開いているあいだ（P-033）は始めない（窓の下で終わってしまう）。ホームに戻ったとき始まる
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const slot = [...tpl.content.childNodes].find((n) => n.id === "roomSlot");
  const attached = roomView.parentNode === app;
  if (attached && slot) {
    const before = [];
    const after = [];
    let seen = false;
    for (const n of [...tpl.content.childNodes]) {
      if (n === slot) { seen = true; continue; }
      (seen ? after : before).push(n);
    }
    for (const c of [...app.childNodes]) if (c !== roomView && c !== homeLowerEl) c.remove();
    roomView.before(...before);
    if (APP_FRAME) placeHomeLower(after); else roomView.after(...after);
    syncRoomView();
    updateRoomObjects();
    return;
  }
  if (slot) slot.replaceWith(roomView);
  app.replaceChildren(tpl.content);
  if (APP_FRAME && slot) { const kids = [...app.childNodes]; placeHomeLower(kids.slice(kids.indexOf(roomView) + 1)); }
  roomState.panArmed = false; // 窓の位置を戻すまでは寄せない（P-032）
  syncRoomView();
  updateRoomObjects();
  roomNextRestart(); // ホームを開いたので、明滅までを数え直す（P-032）
  applyRoomNextClasses();
  const scroller = roomView.querySelector(".room-scroll");
  roomState.restoring = true;
  if (roomState.scrollLeft === null) {
    // 最初は受付嬢が見える位置から（仮）。横長の画面で全体が入るなら 0 のまま
    const stageW = roomView.querySelector(".room-stage").offsetWidth;
    roomState.scrollLeft = Math.max(0, stageW * ROOM_RECEPTIONIST_CENTER / 100 - scroller.clientWidth / 2);
  }
  scroller.scrollLeft = roomState.scrollLeft;
  roomState.restoring = false;
  roomPanToNext(false); // 次の物が画面の外なら、見える位置まで寄せる（スマホ・ホームを開いたとき1回）。P-032
  roomState.panArmed = true;
  setRoomParticleDelays(roomView);
  const uk = roomView.querySelector(".room-uk");
  const now = performance.now();
  if (roomState.fadeArmed) { // ホームを開いたときに1回（ほかの画面から戻ったとき）
    roomState.fadeArmed = false;
    roomState.fadeStart = now;
  }
  const since = now - (roomState.fadeStart ?? -Infinity);
  if (since < ROOM_FADE_MS) {
    uk.className = "room-uk fade";
    uk.style.animationDelay = `${((ROOM_FADE_DELAY_MS - since) / 1000).toFixed(3)}s`;
  } else {
    uk.className = "room-uk shown";
    uk.style.animationDelay = "";
  }
}

// 端末の時刻に合わせた光の移り変わりを、遠征が無くて描き直しが走らないあいだも進める（1分ごと・仮）
setInterval(() => { if (roomView?.isConnected) syncRoomView(); }, 60000);

// ── ホームの付箋（2026-10-23・EX-163 段階2）──────────────────────────────────
// ★ 「次にすること」を1枚だけ貼る。件数・期限・点滅は出さない（急かさない）。タップで剝がせる。
// ★ 区切りは5つ（台本ページの「追補」）。どれも**今ある記録から読む**（新しく持つのは剝がした印だけ）：
//   面接のあと＝player.interviewDone ／ 出発＝酒場と掃除の両方を出した（遠征中か報告書あり） ／ 帰還＝報告書が1通でもある
//   ／ 最初の生き物＝生態目録の枠が1つでもある ／ 名前を付けられる＝命名の条件（7軸）を満たす枠がある
//   ／ 最初の封のあと＝nameConfirmedAt のある枠がある → 付箋は出さない。
// ★ 出すのは**いちばん先まで来た区切りの1枚だけ**。それをやり終えた（done）か剝がしたら、次の区切りまで何も貼らない。
//   ⚠️ 前の区切りに戻って貼り直さない（酒場だけ出した人に、あとで「2つの依頼を」が戻ってくるのを避ける）。
// ★ 文面は仮（作者が書き直す）。表で持つ。
const STICKY_NOTES = [
  { id: "afterInterview", text: "次：依頼掲示板で、2つの依頼を出してみましょう",
    reached: () => Boolean(state.player?.interviewDone), done: () => stickyFirstTwoDispatched() },
  { id: "departed", text: "出発しました。戻るまで、閉じていても大丈夫です",
    reached: () => stickyFirstTwoDispatched(), done: () => state.reports.length > 0 },
  { id: "returned", text: "次：届いた報告書を読んでみましょう",
    reached: () => state.reports.length > 0, done: () => state.reports.some((r) => r.opened) },
  { id: "firstCreature", text: "次：生態目録に、観察を書き込んでみましょう",
    reached: () => ecologyRecordEntries().length > 0, done: () => ecologyRecordEntries().some((e) => ecologyRecordFilledAxes(e).size > 0) },
  { id: "canName", text: "次：十分に観察できたら、名前に封をしてみましょう",
    reached: () => ecologyRecordEntries().some(canNameEcologyRecordEntry), done: () => false },
  { id: "afterSeal", text: null, // 最初の封のあとは貼らない（終わりの合図で足りる）
    reached: () => ecologyRecordEntries().some(isEcologyRecordNameConfirmed), done: () => true }
];
// 「2つの依頼」＝最初から並ぶ酒場と掃除（2026-10-23）。両方を出した（遠征中か、報告書が届いた）ら、次の区切り「出発」へ進む。
//   ★ 1本だけ出した人には「2つの依頼を」が残る（pr-review の指摘）。報告書が届けば「帰還」の区切りが先に来る。
const STICKY_FIRST_QUESTS = OPENING_FIRST_QUESTS;
function stickyFirstTwoDispatched() {
  return STICKY_FIRST_QUESTS.every((id) =>
    getExpeditions().some((e) => e.questId === id) || state.reports.some((r) => r.questId === id));
}
function currentStickyNote() {
  const note = [...STICKY_NOTES].reverse().find((n) => n.reached());
  if (!note || !note.text || note.done() || (state.stickyDismissed ?? {})[note.id]) return null;
  return note;
}
function stickyNoteHtml() {
  const note = currentStickyNote();
  if (!note) return "";
  return `
    <button class="sticky-note" type="button" data-sticky="${escapeHtml(note.id)}" aria-label="付箋（押すと剝がせます）" onclick="dismissStickyNote('${escapeJsArg(note.id)}')">${escapeHtml(note.text)}</button>`;
}
function dismissStickyNote(id) {
  state.stickyDismissed = { ...(state.stickyDismissed ?? {}), [id]: true };
  saveState();
  render();
}

// 届いた報告書の一覧（部屋の書類の山）を重ね窓で開く（P-049）。★ 新しい画面ではなく、ホームの下にあった報告書棚の欄の中身を、文も並びもそのまま窓に移した
function openReportShelf() {
  setRoute("reports");
}

function renderReports() {
  const latestReports = state.reports.slice(0, 3);
  screenHost().innerHTML = `
      <section class="card" id="reportShelf">
        <div class="card-body">
          <div class="card-title">
            <div>
              <p class="eyebrow">Reports</p>
              <h3>報告書棚</h3>
            </div>
          </div>
          <div class="content">
            ${latestReports.length === 0 ? `<div class="empty">まだ報告書は届いていません。</div>` : latestReports.map(reportCardHtml).join("")}
          </div>
        </div>
      </section>`;
}

// 遠征中の画面（2026-12-12・P-058）。砂時計を押すと重ね窓で開く。★ 今までホームの部屋の下に並んでいた「遠征中」のカード（expeditionProgressHtml）を、文も並びもそのまま移した。
//   遠征が1本も無いときは、一言だけ出す（文は仮・作者未確認。ここ1か所で直せる）。閉じる（戻る）のは今ある窓と同じ ×／窓の外／Esc（setRoute("home")）。
const EXPEDITIONS_TEXT = {
  empty: "いま遠征に出ている隊はありません。" // 仮
};
function renderExpeditions() {
  const list = getExpeditions();
  screenHost().innerHTML = list.length === 0
    ? `<section class="card" id="expeditionsEmpty"><div class="card-body"><div class="empty">${escapeHtml(EXPEDITIONS_TEXT.empty)}</div></div></section>`
    : `<div id="expeditionsList">${list.map(expeditionProgressHtml).join("")}</div>`;
}

function renderHome() {
  // 重ね窓（P-033）が開いているあいだは、部屋だけを残す（窓の下に札やカードを二重に持たない）。閉じると下の全体が戻る
  if (route !== "home") { setHomeHtml(`<div id="roomSlot"></div>`); return; }
  // ★ P-050：出来事の知らせ（帰還・お金の出来事・受付嬢の話・絆・生態目録の新着・綴じの促し・体験版の終わり）と受付嬢の欄は、部屋の下から消した。
  //   知らせは受付嬢の頭の上の吹き出し（印）で気づかせ、受付嬢を押すと重ね窓（route "notices"）で開く。ここでは、吹き出しを出すかの判定に使う一覧を組むだけ。
  //   ★ 同時遠征（2026-09-20・EX-138）の「帰った順に1枚ずつ」は、窓の中の帰還の項目が「N件」を出して、帰還の画面（result）へ進む形で引き継ぐ。
  homeNoticesNow = homeNotices();

  // ★ P-058：部屋の下の遠征中のカード（expeditionProgressHtml）も消した。遠征の進みは、砂時計の上のゲージ（ROOM_GAUGE）で見せ、砂時計を押すと
  //   遠征中の画面（route "expeditions"・renderExpeditions）で同じカードが開く。部屋の下には付箋だけが残る。
  setHomeHtml(`
    ${stickyNoteHtml()}
    <div id="roomSlot"></div>
  `);
}

// ── 出来事の知らせ（2026-12-09・P-050）────────────────────────────────────────────
//   部屋の下に出ていた知らせを、受付嬢（アルメナ）にまとめた。★ 知らせがあるとき、受付嬢の頭の上に吹き出し（印）が出る。
//   受付嬢（か吹き出し）を押すと、重ね窓（route "notices"）で「受付嬢の一言と2つのボタン」と「知らせの一覧」が開く。
//   一覧の各項目を押すと、今までの行き先へ進む（帰還は帰還の画面へ。ほかは今までホームに出ていたカードを、同じ中身のまま窓の中に出す。読み終えて閉じる操作も今のまま）。
//   ★ 出す条件・カードの中身・台本の文は変えていない（カードを作る関数 moneyEventCardHtml ほかをそのまま呼ぶ）。窓の見出し・項目の札は仮（下の表。ここだけ直せば変わる）。
//   ★ 並び順（仮）：帰還＞お金の出来事＞受付嬢の話＞絆＞生態目録の新着＞綴じの促し＞体験版の終わり。
//   ★ ギルドが畳まれた（運営不能）画面だけは知らせにまとめず、窓が自動で開いて出す（見落とさせない。render の gameOverWindowShown）。
const HOME_NOTICE_TEXT = {
  heading: "知らせ",                // 一覧の見出し（仮）
  back: "一覧にもどる",              // カードを開いているときの戻るボタン（仮）
  bubbleLabel: "知らせがあります（受付嬢）", // 吹き出しの読み上げの文（仮）
  bubbleMark: "…",                  // 吹き出しの印（仮）
  labels: { money: "お金の出来事", talk: "受付嬢の話", bond: "絆", ecology: "生態目録の新着", bind: "最初の綴じの促し", trialEnd: "体験版の終わり" } // 帰還の項目は今のカードの文（homeNotices）。仮
};
let noticeOpenId = null;      // 窓の中でカードを開いている知らせの id（null＝一覧）
let homeNoticesNow = [];      // 直近に組んだ知らせの一覧（吹き出しを出すかの判定に使う）
let gameOverWindowShown = false;
function homeNotices() {
  const list = [];
  // 帰還：今までのホームの2つの出し方（2件以上の帯／1件のカード）の文を、そのまま項目の札にする。押すと帰還の画面へ
  const returned = (Array.isArray(state.activeResultReportIds) ? state.activeResultReportIds : [])
    .map((id) => state.reports.find((r) => r.id === id))
    .filter(Boolean);
  if (returned.length > 0) {
    const quest = getQuest(returned[0].questId);
    list.push({ id: "return", order: 0, label: returned.length > 1
      ? `${returned.length}件の帰還が届いています。順に確認できます。`
      : `「${quest?.title ?? "遠征"}」の報告が届いています。`, go: "result" });
  }
  // ★ カードを作る順は今までのホームと同じ（お金→受付嬢の話→絆→生態目録→体験版の終わり→綴じ）：描画の中で状態を立てる関数があり、順を変えると立つ順が変わるため。並びは order で付け直す
  const cards = [
    ["money", 1, moneyEventCardHtml],
    ["talk", 2, receptionTalkCardHtml],
    ["bond", 3, bondHomeCardHtml],
    ["ecology", 4, ecologyBookCardHtml],
    ["trialEnd", 6, trialEndCardHtml],
    ["bind", 5, bindPromptHtml]
  ];
  for (const [id, order, fn] of cards) {
    const card = fn();
    if (card) list.push({ id, order, label: HOME_NOTICE_TEXT.labels[id], card });
  }
  return list.sort((x, y) => x.order - y.order);
}
// 受付嬢（と吹き出し）を押したとき：知らせ（か運営不能）があれば窓を開く。無ければ今までの反応（tapRoomReaction）のまま
function tapReceptionist() {
  if (DEV_MODE && roomState.devEdit) return; // 置き直している間は働かせない（P-019）
  homeNoticesNow = homeNotices();
  if (homeNoticesNow.length > 0 || state.gameOver || restNoticePending()) openHomeNotices(); // 休みの一言（P-054）も窓で聞く
  else tapRoomReaction("receptionist");
}
// 窓を開く。★ setRoute を通さない：setRoute は「綴じた／戻った」の一行（bindNoticeText）を捨てるので、窓の中の綴じの項目に出せなくなる。窓を閉じる（setRoute("home")）ときに捨てる
function openHomeNotices(id = null) {
  noticeOpenId = id;
  route = "notices";
  editingAdventurerId = null;
  roomMenu = null;
  roomNotice = "";
  render();
  window.scrollTo(0, 0);
  screenBodyEl.scrollTop = 0;
  if (APP_FRAME) resetAppFrameScroll();
}
function openHomeNotice(id) {
  if (route === "notices") { noticeOpenId = id; render(); screenBodyEl.scrollTop = 0; }
  else openHomeNotices(id);
}
function closeHomeNoticeCard() {
  noticeOpenId = null;
  render();
}
// 受付嬢の欄（今までホームの下にあったものをそのまま窓の頭に移した）：一言3種（未開封の報告書がある／遠征中／それ以外）・「依頼を選ぶ」「名簿を見る」。
//   運営不能のときは、受付嬢の言葉（作者の稿6行）を出し、「依頼を選ぶ」は出さない（今までと同じ）
function receptionWindowHtml() {
  const unopened = state.reports.filter((report) => !report.opened);
  const expeditions = getExpeditions();
  return `
      <section class="card" data-reception-window="1">
        <div class="card-body reception">
          <div class="reception-portrait" aria-hidden="true"></div>
          <div>
            <p class="eyebrow">Guild Reception</p>
            <h3>受付嬢</h3>
            ${state.gameOver ? gameOverReceptionWindowHtml() : `<div class="speech">
              ${unopened.length === 0 && restLineText() ? escapeHtml(restLineText()) : `${state.player?.name ? `${escapeHtml(state.player.name)}さん、` : ""}${unopened.length > 0
                ? `おかえりなさい。未開封の報告書が ${unopened.length} 通、届いています。落ち着いて、一通ずつ確認しましょう。`
                : expeditions.length > 1
                  ? `遠征中の一行が${expeditions.length}組あります。扉の音がしたら、わたしが報告書をお持ちしますね。`
                  : expeditions.length === 1
                  ? "遠征中の一行があります。扉の音がしたら、わたしが報告書をお持ちしますね。"
                  : "本日の依頼掲示板を確認できます。出発前の支給品も、忘れずに選んでくださいね。"}`}
            </div>`}
            <div class="button-row" style="margin-top: 16px;">
              ${state.gameOver ? "" : `<button class="primary-button" onclick="setRoute('quests')">依頼を選ぶ</button>`}
              <button class="secondary-button" onclick="setRoute('adventurers')">名簿を見る</button>
            </div>
          </div>
        </div>
      </section>`;
}
function renderNotices() {
  const list = homeNotices();
  homeNoticesNow = list;
  const open = noticeOpenId ? list.find((n) => n.id === noticeOpenId && n.card) : null;
  if (!open) noticeOpenId = null; // 読み終えてカードが無くなったら一覧へ戻る
  const body = open
    ? `${open.card}
      <div class="button-row home-notice-back"><button class="ghost-button" type="button" onclick="closeHomeNoticeCard()">${HOME_NOTICE_TEXT.back}</button></div>`
    : list.length === 0 ? "" : `
      <section class="card home-notices" data-home-notices="1">
        <div class="card-body">
          <h3>${HOME_NOTICE_TEXT.heading}</h3>
          <ul class="home-notice-list">${list.map((n) => `
            <li><button class="secondary-button notice-item" type="button" data-notice="${n.id}" onclick="${n.go ? `setRoute('${n.go}')` : `openHomeNotice('${n.id}')`}">${escapeHtml(n.label)}</button></li>`).join("")}
          </ul>
        </div>
      </section>`;
  screenHost().innerHTML = `${receptionWindowHtml()}${state.gameOver ? gameOverCardHtml() : ""}${body}`;
}
// 受付嬢の頭の上の吹き出し（印）。知らせ（か運営不能）があるあいだ出す。押すと受付嬢と同じ動き。大きさ・形は style.css の .room-notice-bubble（仮）
function roomNoticeBubbleHtml() {
  if (!(homeNoticesNow.length > 0 || state.gameOver || restNoticePending())) return "";
  return `<button class="room-notice-bubble" type="button" data-room-object="notice-bubble" aria-label="${HOME_NOTICE_TEXT.bubbleLabel}" style="left:${+ROOM_RECEPTIONIST_CENTER.toFixed(2)}%;top:${ROOM_NOTICE_BUBBLE_TOP}%" onclick="tapReceptionist()"><span aria-hidden="true">${HOME_NOTICE_TEXT.bubbleMark}</span></button>`;
}

// ギルドの財布（2026-09-23・EX-144）。★ 所持金と直近の出入りだけを出す。
//   ★ 置き場は帳簿（P-049：部屋の下の欄をやめた。入口は部屋の書類の「帳簿」）。当初はホーム（保留タスク「酒樽の代金」の指定＝報告書またはホーム）。
//     **報告書には入れない**——報告書は三人称の記録で、帳簿の数字を混ぜると記録の性格が変わる。
//   通貨の名前は未定なので数値だけ（設計ページ）。
function formatMoneyAmount(amount) {
  if (!Number.isFinite(amount)) return "0";
  return amount < 0 ? `−${Math.abs(amount)}` : `${amount}`;
}

function walletCardHtml() {
  const ledger = Array.isArray(state.moneyLedger) ? state.moneyLedger.slice(0, 5) : [];
  const money = Number.isFinite(state.money) ? state.money : 0;
  return `
    <section class="card wallet-card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Guild Purse</p>
            <h3>ギルドの財布</h3>
          </div>
          <span class="status-pill${money < 0 ? " danger" : ""}" data-money="${money}">所持金 ${formatMoneyAmount(money)}</span>
        </div>
        ${ledger.length === 0
          ? `<p class="muted">まだ出入りはありません。</p>`
          : `<ul class="wallet-ledger">${ledger.map((entry) => `
            <li class="${entry.amount < 0 ? "out" : "in"}">
              <span class="wallet-ledger-label">${escapeHtml(entry.label ?? "")}${entry.detail ? `<span class="muted">（${escapeHtml(entry.detail)}）</span>` : ""}</span>
              <span class="wallet-ledger-amount">${entry.amount > 0 ? "＋" : ""}${formatMoneyAmount(entry.amount)}</span>
            </li>`).join("")}</ul>`}
        ${stockLineHtml()}
      </div>
    </section>`;
}

// 棚（在庫）の1行（2026-09-23・EX-144）。★ 上限はギルドの持ち物の総数（持ち出している分も数える）。
function stockLineHtml() {
  const shelf = state.items.filter((item) => stockCount(item.id) > 0).map((item) => `${item.name}×${stockCount(item.id)}`);
  return `<p class="wallet-stock muted" data-stock-owned="${stockOwnedTotal()}">棚：${escapeHtml(shelf.length ? shelf.join("・") : "空")}（持ち物 ${stockOwnedTotal()}／${STOCK_LIMIT}）</p>`;
}

// 読了ハンコ（2026-08-06）。★ プレイヤーが手で押すもので、開封（`opened`）とは別。
//   `readStampAt` に押した時刻を持つだけ（`schemaVersion` 据え置き）。
//   ★ 未読件数のバッジは出さない。急かす表示にしないため、押した側だけが見える形にする。
function readStampDateText(report) {
  return stampDateText(report.readStampAt);
}

// 判子を押した日時の表示（読了ハンコと命名の確定印で同じ形にする）
function stampDateText(timestamp) {
  if (!timestamp) return "";
  try {
    return new Date(timestamp).toLocaleString("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit"
    });
  } catch (_) { return ""; }
}

function stampReport(id) {
  const report = state.reports.find((item) => item.id === id);
  if (!report || report.readStampAt) return; // 一度押したら押し直さない（消す操作は用意しない）
  report.readStampAt = Date.now();
  const hadFrames = ecologyRecordEntries().length > 0;
  ensureEcologyRecordFrame(report); // ★ 初遭遇＝読んだ時点。生態目録の枠はここで現れる（2026-09-17 の裁定3）
  // ★ 最初の枠が立った瞬間に、受付嬢が白紙の本を渡す（EX-163 段階3）。読み込み時の補完（backfill）では立てない
  if (!hadFrames && ecologyRecordEntries().length > 0 && !state.ecologyBook) state.ecologyBook = { at: Date.now(), read: false };
  // ★ 固有依頼の報告書に封をしたら、感謝の会話を立てる（EX-165。1度だけ）
  const bondEntry = bondEntryByQuest(report.questId);
  if (bondEntry?.thanks && !bondProgress(bondEntry.id).thanksAt) bondProgress(bondEntry.id).thanksAt = Date.now();
  stampedNowReportId = report.id; // ★ 判子を押した瞬間の表示（上がった能力）だけに使う。保存しない
  saveState();
  vibrateShort(40);
  render();
}

// 判子を押した直後だけ、その遠征で上がった能力を出す（EX-157【3】）。★ 表示だけ。画面を離れたら消える（保存しない）。
let stampedNowReportId = null;

// 端末の振動（短く）。★ 振動できない端末（iPhone の Safari など）では何もしない。
function vibrateShort(ms) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(ms);
  } catch (_) { /* 何もしない */ }
}

function stampGrowthHtml(report) {
  if (stampedNowReportId !== report.id || !Array.isArray(report.growthShown) || report.growthShown.length === 0) return "";
  const rows = report.growthShown.map((g) => {
    const adv = getAdventurer(g.advId);
    if (!adv) return "";
    return `<li><span class="who">${escapeHtml(getDisplayName(adv))}</span>　${escapeHtml(ROSTER_STAT_LABELS[g.statKey] ?? g.statKey)} ＋${g.delta}</li>`;
  }).filter(Boolean);
  return rows.length === 0 ? "" : `<ul class="paper-growth" aria-label="この遠征で上がった能力">${rows.join("")}</ul>`;
}

function reportCardHtml(report) {
  const quest = getQuest(report.questId);
  return `
    <article class="report-card ${report.opened ? "" : "unopened"} ${report.readStampAt ? "stamped" : ""}">
      <h3>${escapeHtml(report.title ?? quest?.title ?? "報告書")}</h3>
      <p>${escapeHtml(report.summary)}</p>
      <div class="button-row" style="margin-top: 14px;">
        <button class="small-button" onclick="openReport('${escapeJsArg(report.id)}')">${report.opened ? "読み返す" : "開封する"}</button>
      </div>
    </article>
  `;
}

function expeditionProgressHtml(expedition) {
  const quest = getQuest(expedition.questId);
  const elapsed = Math.max(0, Date.now() - expedition.startTime) * getDemoSpeed();
  const pct = Math.min(100, Math.floor((elapsed / expedition.durationMs) * 100));
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean).map(getDisplayName).join(" / ");

  return `
    <section class="card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Expedition in Progress</p>
            <h3>遠征中：${escapeHtml(questDisplayTitle(quest))}</h3>
          </div>
          <span class="status-pill away">遠征中</span>
        </div>
        <p class="muted">編成：${escapeHtml(party)}</p>
        <div class="progress-shell" style="margin: 14px 0;">
          <div class="progress-bar" style="width: ${pct}%"></div>
        </div>
        ${getDemoSpeed() > 1 ? `
        <div class="button-row">
          <button class="secondary-button" onclick="advanceTimeForMock('${escapeJsArg(expedition.id)}')">Mock用：扉の音を待たず報告書を届ける</button>
        </div>` : ""}
      </div>
    </section>
  `;
}

// 依頼の時間帯（2026-11-09・EX-172 の続き。DECISION_LOG「時間帯は依頼ごとに持つ（現実の時刻と切り離す）」）。
// ★ 端末の時刻は使わない。依頼データの `timesOfDay`（候補）から、依頼の id と遠征の回数で1つ決める（乱数は引かない）。
//   候補が1つなら固定。書いていない依頼（固有依頼）は4つの中から同じ形で選ぶ（報告書は時刻を読まない）。
const ALL_TIMES_OF_DAY = ["朝", "昼", "夕方", "夜"];
function questTimeOfDay(quest, count) {
  const list = Array.isArray(quest?.timesOfDay) && quest.timesOfDay.length > 0 ? quest.timesOfDay : ALL_TIMES_OF_DAY;
  if (list.length === 1) return list[0];
  let h = 0;
  for (const ch of String(quest?.id ?? "")) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return list[(h + Math.max(0, Math.floor(count ?? 0))) % list.length];
}

// 出発のときの条件。時間帯は依頼から（quest が無いときは null）、天気は遠征の回数から。
// ★ Mock の時間帯（?dev=1 の道具）が選ばれていれば、それが依頼の時間帯より優先する（検証用）。
function getCurrentConditions(quest = null) {
  const timeIcons = { 朝: "🌅", 昼: "☀", 夕方: "🌇", 夜: "🌙" };
  const timeOfDay = mockTimeOfDay ?? (quest ? questTimeOfDay(quest, state.worldState.totalExpeditions) : null);
  const timeIcon = timeIcons[timeOfDay] ?? "☀";
  const weathers = ["晴れ", "曇り", "小雨", "風が強い", "霧"];
  const weatherIdx = (state.worldState.totalExpeditions * 3 + state.worldState.archiveSeed) % weathers.length;
  const weather = mockWeather ?? weathers[weatherIdx];
  return { timeOfDay, timeIcon, weather };
}

function setMockTimeOfDay(t) {
  mockTimeOfDay = t;
  render();
}

function setMockWeather(w) {
  mockWeather = w;
  render();
}

function setMockForceHooks(on) {
  mockForceHooks = on === true;
  render();
}

// 依頼の解放判定（体験版②-3）。`unlockedBy` が指す依頼へ一度でも遠征していれば解放。
// 成否は問わない（失敗で行き止まりにすると「失敗も物語として進む」設計と矛盾するため）。
// ★ 解放状態は state.reports から都度導出している。将来「報告書を削除できる」ようにすると
//   解放が巻き戻るので、そのときはここを見直すこと（DECISION_LOG 参照）。
// ※ `hidden`（捜索チェーン専用＝掲示板には永久に並ばない）とは別概念。両方を並存させる。
// ★ `unlockedAfterCount`（2026-08-06）：達成した依頼の件数で開く。どの依頼かは問わない。
//   `unlockedBy` と別の条件として持ち、**両方あるときは両方満たしたときだけ開く**。
//   数えるのは `clearedQuestIds`＝**行った依頼の種類数**（同じ依頼を2回行っても1件）。
// ★ `unlockedBy` は配列でもよい（2026-10-23）：**指す依頼をすべて**行っていれば解放（酒場と掃除の両方で開く6件）。
function isQuestUnlocked(quest, clearedQuestIds) {
  if (typeof quest.unlockedAfterCount === "number" && clearedQuestIds.size < quest.unlockedAfterCount) return false;
  if (!quest.unlockedBy) return true;
  return [].concat(quest.unlockedBy).every((id) => clearedQuestIds.has(id));
}

// ★ 掃除の定型報告書で、エルシーがギルドにいたか（2026-09-21・EX-140【1】）。
//   ⚠️ EX-064 は「ギルド犬なので編成しなくても必ず出る」としたが、**当時は遠征が1本だった**。
//     同時遠征（EX-138）が入った今は、**別の遠征に出ている最中でも「陽だまりで眠った」と書かれる**
//     ＝報告書が嘘になる。裁定の更新：**掃除の時点で待機中なら出る。遠征中なら出さない。**
//   ★ 判定は出発時に書いた旗（`elsieAtGuild`）を優先し、無いとき（旧セーブ・直接呼び出し）だけ
//     現在の状態から導く（2026-09-20・EX-138 の `firstRunOfQuest` と同じ形）。
function isElsieAtGuild(expedition = null) {
  if (expedition && typeof expedition.elsieAtGuild === "boolean") return expedition.elsieAtGuild;
  const elsie = getAdventurer("adv_elsie");
  return !!elsie && elsie.status === "待機中";
}

function getClearedQuestIds() {
  return new Set(state.reports.map((report) => report.questId));
}

// ★ 再出現（2026-09-13・EX-093）。**倒していない間だけ掲示板に戻る**依頼のための判定。
//   依頼データの宣言 `reappearAfterCount: { min, max }` を持つ依頼にだけ効く（持たない依頼は素通り）。
//   ★ 間隔は**依頼の消化数**（`state.reports.length`）で測る。EX-049 で確定している
//     「クールタイムは消化数1〜3」の規格に合わせた（設計時の「雑に50」は 2026-09-13 に撤回済み）。
//   ★ 倒したかどうかは結末ラベルではなく `hiddenTags.battleOutcome === "victory"` で見る。
//     この依頼の `outcomes.full` には昼の空振りが入らないよう名前を分けてあるが、
//     **「倒した」は戦闘の事実であって結末の段ではない**ので、事実の側を見る。
//   ⚠️ 掲示板は1秒ごとに描き直されるので、**判定は乱数を使わない**（毎秒ちらつくため）。
//     必要な間隔は最後に行った回の位置から決めるので、同じ状態なら必ず同じ答えになる。
function questBoardVisibility(quest, reports) {
  // ★ 一度きり（2026-09-21・EX-140【3】）。**一度行ったら二度と掲示板に出ない**（酒場・掃除）。
  //   ★ 規則の優先順位は **一度きり → 再出現 → クールタイム**（クールタイムは `buildBoardQuests` 側）。
  //     一番強い規則なので最初に見る。⚠️ 順序を決めずに足すと、EX-093 と同じ取り違えが起きる。
  //   ★ 成否は問わない（解放の判定と同じ＝行った事実で数える）。
  if (quest.oneTime && reports.some((report) => report.questId === quest.id)) {
    return { visible: false, reason: "一度きり" };
  }
  const rule = quest.reappearAfterCount;
  if (!rule) return { visible: true };
  // ★ `state.reports` は **unshift**（新しいものが先頭・`app.js` の遠征完了処理）。
  //   ここを取り違えると「挑戦直後にすぐ戻り、以後は消化数と無関係に点滅する」という**逆の挙動**になる。
  //   2026-09-13（EX-093）の初版が実際にそうなっていた。
  // ★ 旧セーブ対策：v1 の報告書は同じ `questId` を持つが `battleOutcome` も `daylightMiss` も無い。
  //   v2 の挑戦だけを数える（v1 の記録を「挑戦」に数えると、旧セーブで待機に入ってしまう）。
  const fromV2 = (report) =>
    report.hiddenTags?.battleOutcome !== undefined || report.hiddenTags?.daylightMiss === true;
  const mine = [];
  reports.forEach((report, index) => { if (report.questId === quest.id && fromV2(report)) mine.push({ report, index }); });
  if (mine.length === 0) return { visible: true, reason: "未着手" };
  if (mine.some((m) => m.report.hiddenTags?.battleOutcome === "victory")) return { visible: false, reason: "解決済み" };
  const min = rule.min ?? 1;
  const max = rule.max ?? min;
  const span = Math.max(1, max - min + 1);
  const last = mine[0];                       // 先頭が最新の挑戦
  // ★ 必要数は「何回目の挑戦か」から決める。**添字は報告書が増えるたびに動く**ので使えない。
  const need = min + ((mine.length - 1) % span);
  const since = last.index;                   // その挑戦より新しい報告書の数＝挑戦後の消化数
  return { visible: since >= need, reason: since >= need ? "再出現" : "待機中", need, since };
}

// ── 掲示板の枠（2026-09-15・EX-102）─────────────────────────────────────────
// ★ 解放の深さ。`unlockedBy` を辿った段数で、初期公開と `unlockedAfterCount` だけの依頼は 0。
//   ★ 枠があふれたときは**浅い順**に出す（進行に要るものが先に出る）。
//   ⚠️ 環（循環参照）があっても止まらないよう、辿った id を覚えながら進む。
//   ★ `unlockedBy` が配列のときは、いちばん深い前提を辿る（2026-10-23）。
function questUnlockDepth(quest, seen = new Set()) {
  if (!quest || !quest.unlockedBy || seen.has(quest.id)) return 0;
  seen.add(quest.id);
  return 1 + Math.max(...[].concat(quest.unlockedBy).map((id) => questUnlockDepth(getQuest(id), new Set(seen))));
}

// ★ クールタイム。**一度行った依頼は引っ込み、消化数1〜3で戻る**（EX-049 の確定事項）。
//   ⚠️ 判定に乱数を使わない。掲示板は操作のたびに描き直され、遠征中は毎秒走るので、
//     乱数を引くと毎秒ちらつく（2026-09-13・EX-093 と同じ理由）。
//   ★ `state` を増やさない。必要数も経過数も `state.reports` から導く。
//   ★ 必要数は「何回目の実施か」で 1→2→3→1… と巡回する（再出現の規格に合わせた）。
function questCooldownState(quest, reports) {
  const rule = window.masterBoardRules?.cooldown;
  const mine = [];
  // ★ `reports` は unshift（新しいものが先頭）。添字がそのまま「その回より新しい報告書の数」になる。
  reports.forEach((report, index) => { if (report.questId === quest.id) mine.push(index); });
  if (mine.length === 0) return { ready: true, reason: "未着手", fresh: true, since: Infinity };
  if (!rule) return { ready: true, reason: "再掲", fresh: false, since: mine[0] };
  const min = rule.min ?? 1;
  const max = rule.max ?? min;
  const span = Math.max(1, max - min + 1);
  const need = min + ((mine.length - 1) % span);
  const since = mine[0];
  return { ready: since >= need, reason: since >= need ? "再掲" : "小休止", fresh: false, need, since };
}

// 掲示板に並べる依頼を決める。★ 並び順は「未消化 → 既消化」で、どちらも決定的。
//   - 未消化：**解放の浅い順**（同じ深さなら定義順）。進行に要るものが先に出る。
//   - 既消化：クールタイムが明けたものだけを、**久しく行っていない順**（同点は定義順）。
//   ★ 枠は `masterBoardRules.slots`。緊急依頼（捜索チェーン）は枠の外なので、ここには入れない。
function buildBoardQuests(clearedQuestIds, reports, { withRelief = true } = {}) {
  const slots = window.masterBoardRules?.slots;
  const candidates = state.quests
    // ★ 救済クエストは通常の候補に入れない（下で「直前」のときだけ先頭に入れる。2026-09-23・EX-144）
    .filter((quest) => !quest.hidden && !quest.relief && isQuestUnlocked(quest, clearedQuestIds)
      && questBoardVisibility(quest, reports).visible
      // ★ いま出ている依頼は並べない（2026-09-20・EX-138 の裁定2＝同じ依頼の二重出撃を禁止）。
      //   ⚠️ クールタイムは**帰ってきてから**効くので、出ている間はここで下ろさないと選べてしまう。
      && !isQuestOnExpedition(quest.id)
      // ★ チェーン系（隊商護衛・捜索2件）は同時1本まで（裁定b）。
      && !(isChainQuest(quest) && chainSlotBusy()))
    .map((quest, order) => ({ quest, order, cool: questCooldownState(quest, reports) }));
  const byOrder = (a, b) => a.order - b.order;
  const fresh = candidates.filter((c) => c.cool.fresh)
    .sort((a, b) => (questUnlockDepth(a.quest) - questUnlockDepth(b.quest)) || byOrder(a, b));
  const rested = candidates.filter((c) => !c.cool.fresh && c.cool.ready)
    .sort((a, b) => (b.cool.since - a.cool.since) || byOrder(a, b));
  const ordered = [...fresh, ...rested].map((c) => c.quest);
  // ★ 救済クエスト（2026-09-23・EX-144）：**運営不能の直前には必ず枠に入る**（先頭。枠の中なので6枚は越えない）。
  //   ★ 「必ず」なのでクールタイムを見ない。★ **直前にしか出さない（N＝∞）を 2026-11-12・EX-173 に確定**（「たまに出る」は取り下げ）。
  //   ★ **回数を使い切ったら、直前でも出ない**（借入1回につき `reliefPerBorrow` 回。その先の赤字は運営不能）。
  //   直前の判定は、救済を入れる前の掲示板で見る（救済が枠を1つ取って一番安い依頼を押し出しても、判定は動かさない）。
  let regular = typeof slots === "number" ? ordered.slice(0, slots) : ordered;
  // ★ 掲示板には稼げる依頼を必ず1つは並べる（2026-11-23・P-009。作者の裁定「ひとつはだす」）。
  //   枠の中に稼げる依頼が1つも無く、**解放済みで出せる**稼げる依頼があれば、遠征費の一番安い1つを入れる（同額は定義順）。
  //   ★ 出せる＝掲示板の候補（`candidates`）のうち、クールタイムの小休止だけは無視する。
  //     解放前・一度きりの済み・再出現の待機中／解決済み・いま出ている・チェーンの同時1本は、これまでどおり守る（出せない）。
  //   ★ 枠があふれるときは、枠の最後（＝一番優先度の低い依頼）を外して入れる（仮決め）。
  //   ★ 判定は救済を入れる前の枠で行い、ここで入れた依頼は「一番安い依頼」（`cheapestBoardFee`）にも数える
  //     ＝掲示板に見えている依頼と、直前・行き止まりの判定が食い違わない。
  //   ⚠️ 解放済みの稼げる依頼が1つも無い掲示板（はじめの酒場と掃除だけ）では、何も入れない。
  let forced = null;
  if (regular.every((quest) => !isBoardEarner(quest))) {
    forced = candidates.map((c) => c.quest).filter(isBoardEarner)
      .reduce((best, quest) => (best === null || questFee(quest) < questFee(best) ? quest : best), null);
    if (forced) {
      regular = typeof slots === "number" && regular.length >= slots ? [...regular.slice(0, slots - 1), forced] : [...regular, forced];
      ordered.splice(0, ordered.length, ...regular);
    }
  }
  if (withRelief && reliefLeft() > 0 && isOnBrinkOfClosing(regular)) {
    state.quests.filter((quest) => quest.relief && !isQuestOnExpedition(quest.id))
      .reverse().forEach((quest) => ordered.unshift(quest));
  }
  const board = typeof slots === "number" ? ordered.slice(0, slots) : ordered;
  // ⚠️ 救済が枠を1つ取って、入れた稼げる依頼が押し出されたら、枠の最後（救済でない側）に入れ直す
  if (forced && !board.includes(forced)) board[board.length - 1] = forced;
  return board;
}

function renderQuests() {
  // ★ 掲示板から消えた依頼を選んだままにしない（2026-09-13・EX-093／2026-09-15・EX-102 で枠あふれへ拡張）。
  //   ※ 通常の操作では `startExpedition` が選択を解除するのでここには来ない。
  //     効くのは**掲示板から消えた依頼が選択されたまま状態が復元されたとき**の掃除
  //     （消える理由は4つ：再出現の待機中／クールタイムの小休止／枠あふれ／
  //       ★ **いま出ている**＝2026-09-20・EX-138 の裁定2で、出撃中の依頼は掲示板から下ろす）。
  const clearedQuestIds = getClearedQuestIds();
  const boardQuests = buildBoardQuests(clearedQuestIds, state.reports);
  // ★ 頼まれごと（固有依頼。EX-165）は6枠の外に1枠。選択の掃除では枠の中と同じに扱う
  const bondQuest = bondBoardQuest();
  // ★ 緊急依頼（捜索・最後の手がかり）は `buildBoardQuests` の外で、掲示板の先頭に足す（下の unshift）。
  //   足す条件を**掃除より前**に決めておく（2026-12-17・P-061）。掃除のあとに決めていたので、
  //   緊急依頼を押すたびに「掲示板に無い」とみなされて選択が外れ、出発できなかった。
  //   ★ 出撃中・チェーンの枠がふさがっているときは掲示板に出ないので、掃除の対象のまま（今までどおり外れる）。
  const searchChain = state.searchChain;
  const urgentQuestId = searchChain ? (searchChain.stage === 2 ? "quest_caravan_lastchance" : "quest_caravan_search") : null;
  const urgentQuest = urgentQuestId ? getQuest(urgentQuestId) : null;
  const urgentOnBoard = !!urgentQuest && !isQuestOnExpedition(urgentQuest.id) && !chainSlotBusy();
  if (selectedQuestId) {
    const selected = getQuest(selectedQuestId);
    // ★ 枠あふれで落ちたものも掃除の対象（2026-09-15・EX-102）。表示判定だけを見ていると、
    //   枠から押し出された依頼が選ばれたまま残る。
    if (selected && !boardQuests.some((quest) => quest.id === selected.id) && selected.id !== bondQuest?.id
      && !(urgentOnBoard && selected.id === urgentQuest.id)) selectedQuestId = null;
  }
  const selectedQuest = getQuest(selectedQuestId);
  const expeditionBlock = expeditionBlockedMessage(selectedAdventurerIds);
  // ★ 同時遠征（2026-09-20・EX-138）：塞ぐのは**本数の上限・同じ依頼・チェーン系の重なり**の3つ。
  const questOnExpedition = selectedQuestId ? isQuestOnExpedition(selectedQuestId) : false;
  const chainBlocked = selectedQuest ? isChainQuest(selectedQuest) && chainSlotBusy() : false;
  const canStart = selectedQuestId && selectedAdventurerIds.length > 0
    && !questOnExpedition && !chainBlocked && !expeditionBlock && !state.gameOver;

  // ★ 時間帯は依頼ごと（2026-11-09）。帯には選んだ依頼の時間帯（出発で使うのと同じ関数・同じ回数）と天気を出す
  const cond = getCurrentConditions(selectedQuest);
  const timeOptions = ["朝", "昼", "夕方", "夜"];
  const weatherOptions = ["晴れ", "曇り", "小雨", "霧", "風が強い"];

  // ★ 掲示板から消えている理由のうち、**待機中だけ**を1行で出す（2026-09-14・EX-095）。
  //   「解決済み」は出さない——勝った回の結末文が既に言っているので、二度書かない。
  //   「戻ってきた」も出さない——**忘れた頃に掲示板にある**のが設計7の質感で、告知すると「イベント発生」になる。
  //   ★ `state` は1つも増やさない（毎回 `state.reports` から導く）。数字は出さない。
  //   ★ **クールタイムの小休止と枠あふれはここに出さない**（2026-09-15・EX-102 の裁定）。
  //     出すと毎回ずらずら並ぶうえ、「忘れた頃に掲示板にある」という質感が消える。
  //     この行が受け持つのは**再出現つきの依頼の待機中だけ**。
  const waitingQuests = state.quests.filter((quest) =>
    !quest.hidden && isQuestUnlocked(quest, clearedQuestIds)
    && questBoardVisibility(quest, state.reports).reason === "待機中");
  // ★ 緊急依頼も同じ規則で下ろす（2026-09-20・EX-138）。出ている間は掲示板に残さない。
  if (urgentOnBoard) boardQuests.unshift(urgentQuest);

  screenHost().innerHTML = `
    <div class="weather-bar">
      <span class="weather-bar-icon">${cond.timeIcon}</span>
      <span class="weather-bar-text">${cond.timeOfDay ? `時間帯：${cond.timeOfDay} / ` : ""}天気：${cond.weather}</span>
    </div>
    ${searchChain ? `
    <div class="weather-bar">
      <span class="weather-bar-icon">🚨</span>
      <span class="weather-bar-text">隊商を護り切れなかった。捜索に向かえる者を編成せよ。</span>
    </div>` : ""}
    ${waitingQuests.map((quest) => `
    <div class="weather-bar">
      <span class="weather-bar-icon">🕗</span>
      <span class="weather-bar-text">${escapeHtml(questDisplayTitle(quest))}の件は、まだ次の話が来ていない。</span>
    </div>`).join("")}
    ${DEV_MODE ? `
    <div class="mock-time-bar">
      <span class="mock-time-label">🔧 時間帯：</span>
      ${timeOptions.map((t) => `<button class="mock-time-btn${mockTimeOfDay === t ? " active" : ""}" onclick="setMockTimeOfDay('${t}')">${t}</button>`).join("")}
      ${mockTimeOfDay ? `<button class="mock-time-btn" onclick="setMockTimeOfDay(null)">依頼どおり</button>` : `<button class="mock-time-btn active" onclick="setMockTimeOfDay(null)">依頼どおり</button>`}
    </div>
    <div class="mock-time-bar">
      <span class="mock-time-label">🔧 天候：</span>
      ${weatherOptions.map((w) => `<button class="mock-time-btn${mockWeather === w ? " active" : ""}" onclick="setMockWeather('${w}')">${w}</button>`).join("")}
      ${mockWeather ? `<button class="mock-time-btn" onclick="setMockWeather(null)">自動</button>` : `<button class="mock-time-btn active" onclick="setMockWeather(null)">自動</button>`}
    </div>
    <div class="mock-time-bar">
      <span class="mock-time-label">🔧 特殊裁定：</span>
      <button class="mock-time-btn${mockForceHooks ? "" : " active"}" onclick="setMockForceHooks(false)">本番（約35%）</button>
      <button class="mock-time-btn${mockForceHooks ? " active" : ""}" onclick="setMockForceHooks(true)">必ず引く</button>
    </div>
    <div class="mock-time-bar">
      <span class="mock-time-label">🔧 時間加速：</span>
      ${DEMO_SPEED_OPTIONS.map((option) => `<button class="mock-time-btn${getDemoSpeed() === option.value ? " active" : ""}" onclick="setDemoSpeed(${option.value})">${option.label}</button>`).join("")}
    </div>
    ` : ""}
    <section class="card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Quest Board</p>
            <h3>依頼選択</h3>
          </div>
          ${idleAdventurerCount() > 0
            ? `<span class="status-pill good">出発可能（待機中 ${idleAdventurerCount()}人）</span>`
            : `<span class="status-pill away">待機中の冒険者がいません</span>`}
        </div>
        <div class="grid-3">
          ${boardQuests.map((quest) => questCardHtml(quest, quest.id === urgentQuestId)).join("")}
        </div>
      </div>
    </section>
    ${bondQuest ? `
    <section class="card" data-bond-board="1">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Request</p>
            <h3>頼まれごと</h3>
          </div>
        </div>
        <div class="grid-3">${questCardHtml(bondQuest)}</div>
      </div>
    </section>` : ""}

    <div class="grid-2">
      <section class="card">
        <div class="card-body">
          <div class="card-title">
            <div>
              <p class="eyebrow">Party</p>
              <h3>冒険者選択</h3>
            </div>
            <span class="status-pill">${selectedAdventurerIds.length}/${MAX_PARTY_SIZE}人</span>
          </div>
          <div class="content">
            ${state.adventurers.map(selectableAdventurerHtml).join("")}
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-body">
          <div class="card-title">
            <div>
              <p class="eyebrow">Supplies</p>
              <h3>${isShoppingQuest(selectedQuest) ? "買ってきてほしい物" : "支給品"}</h3>
            </div>
          </div>
          ${selectedAdventurerIds.length === 0
            ? `<div class="empty">冒険者を選択してください。</div>`
            : suppliesPanelHtml(selectedQuest)}
        </div>
      </section>
    </div>

    <section class="card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Dispatch</p>
            <h3>出発確認</h3>
          </div>
        </div>
        ${paperMetersHtml()}
        ${selectedQuest ? dispatchSummaryHtml(selectedQuest, state.gameOver ? "ギルドは畳まれている。もう誰も送り出せない。" : expeditionBlock) : `<div class="empty">まず依頼を選んでください。</div>`}
        <div class="button-row" style="margin-top: 16px;">
          <button class="primary-button" ${canStart ? "" : "disabled"} onclick="startExpedition()">遠征開始</button>
          <button class="ghost-button" onclick="clearSelections()">選択解除</button>
        </div>
      </div>
    </section>
  `;
}

function questCardHtml(quest, isUrgent = false) {
  const selected = selectedQuestId === quest.id;
  const tags = quest.tags ?? quest.recommended ?? [];
  return `
    <article class="quest-card ${selected ? "selected" : ""}" onclick="selectQuest('${escapeJsArg(quest.id)}')">
      <div class="card-title">
        <h3>${isUrgent ? "🚨 " : ""}${escapeHtml(questDisplayTitle(quest))}</h3>
        ${isUrgent ? `<span class="status-pill away">緊急</span>` : ""}
      </div>
      <p class="muted">${escapeHtml(quest.summary)}</p>
      <div class="kv">
        <span>分類</span><strong>${escapeHtml(quest.category ?? "遠征")}</strong>
        <span>危険度</span><strong>${escapeHtml(quest.danger)}</strong>
        <span>地域</span><strong>${escapeHtml(quest.area)}</strong>
        <span>所要時間</span><strong>${escapeHtml(formatQuestDuration(quest))}</strong>
        ${showsQuestObservationTarget(quest) ? `<span>観察対象</span><strong>${escapeHtml(questDisplayTarget(quest))}</strong>` : ""}
      </div>
      <div class="tags">${tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
    </article>
  `;
}

function selectableAdventurerHtml(adventurer) {
  const selected = selectedAdventurerIds.includes(adventurer.id);
  const disabled = adventurer.status !== "待機中";
  // ★ 2026-09-22・EX-142【3】：**全員 traits 3つ**を出す（2026-08-06 の裁定が未実装だった）。
  //   ⚠️ これまでは人間だけ気質（慎重・豪胆…）1つで、**気質を持たないエルシーだけ traits に落ちていた**。
  //   ★ 誰をどこへ出すかを決めるとき、プレイヤーが見たいのは適性。**欠点は文脈で長所になる**（掃除に潔癖症）。
  //   ★ 気質（`personality`）は**判定には今までどおり効く**（撤退の閾値など）。画面から外しただけで、役割は触っていない。
  const subtitle = adventurer.special
    ? `${escapeHtml(adventurer.job)}${adventurer.species === "dog" ? " / 犬" : ""}`
    : `${escapeHtml(adventurer.job)} / 前職：${escapeHtml(adventurer.background)}`;
  return `
    <article class="adventurer-card ${selected ? "selected" : ""}" onclick="toggleAdventurer('${escapeJsArg(adventurer.id)}')">
      <div class="card-title">
        <div>
          <h3>${adventurer.favorite ? "★ " : ""}${escapeHtml(getDisplayName(adventurer))}</h3>
          <p class="muted">${subtitle}</p>
        </div>
        <div class="status-pills">
          <span class="status-pill ${disabled ? "away" : ""}">${escapeHtml(adventurer.status)}</span>
          ${selected && selectedObsHolders.includes(adventurer.id) && !isShoppingQuest(getQuest(selectedQuestId)) ? `<span class="status-pill obs-holder-pill">📓 記録票</span>` : ""}
          ${injuryBadgeHtml(adventurer)}
        </div>
      </div>
      ${missingStageHtml(adventurer)}
      ${traitsTagsHtml(adventurer)}
      <p class="muted">${escapeHtml(adventurer.memo)}</p>
    </article>
  `;
}

function selectableItemHtml(item) {
  return `
    <article class="item-card">
      <h3>${escapeHtml(item.name)}</h3>
      <p class="muted">${escapeHtml(item.note)}</p>
      <div class="tags">${item.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
    </article>
  `;
}

// ★ 支給品の欄（2026-09-23・EX-144 裁定A）。**共有の荷**と**個人の記録票**を分けて見せる。
//   共有の荷＝パーティに渡す（誰に持たせるかは選ばない。使うのは語で選ばれた担い手）。容量はメンバーのスロットの合計。
//   記録票＝誰に書かせるかを選ぶ（持たせた人のスロットを1つ埋める）。★ **誰が持っているかが一目で分かる**こと。
//   買い出しのときは共有の荷が**欲しい物の書き付け**になり、半透明で並ぶ（まだ無い物。設計ページ「同じ枠に別の意味」）。
function suppliesPanelHtml(quest) {
  const shopping = isShoppingQuest(quest);
  const cap = suppliesCapacity(shopping);
  const full = selectedSharedItems.length >= cap;
  const ghost = shopping ? " item-wish is-ghost" : "";
  const chips = selectedSharedItems.map((itemId, i) =>
    `<button class="shared-chip${ghost}" onclick="removeSharedItem(${i})" title="外す">${escapeHtml(getItem(itemId)?.name ?? "")} ✕</button>`).join("");
  const addable = assignableItems(shopping);
  const obsItem = getItem(OBS_SHEET_ID);
  const showObs = !shopping && isPersonalItemUnlocked(obsItem);
  return `
    <div class="shared-load">
      <div class="shared-load-head">
        <strong>${shopping ? "書き付け（買ってきてほしい物）" : "共有の荷"}</strong>
        <span class="status-pill${full ? " away" : ""}" data-shared-count="${selectedSharedItems.length}" data-shared-cap="${cap}">${selectedSharedItems.length}/${cap}</span>
      </div>
      <p class="muted shared-load-note">${shopping
        ? "1人2枠。多く連れて行けば、多く頼める。"
        : "パーティに渡す。使うのは、その道具の扱いに長けた者。"}</p>
      <div class="shared-chips">${chips || `<span class="muted">${shopping ? "まだ何も書いていない。" : "まだ何も積んでいない。"}</span>`}</div>
      <div class="assign-items">
        ${addable.map((item) => {
          // 棚の残り（荷に積んだ分は引く）。★ 数だけ出す。金額は出さない
          const left = shopping ? null : stockCount(item.id) - selectedItemCount(item.id);
          return `<button class="item-assign-btn${ghost}" ${full ? "disabled" : ""}
            onclick="addSharedItem('${escapeJsArg(item.id)}')"
            title="${escapeHtml(item.note)}">${escapeHtml(item.name)}${left != null ? `<span class="item-left">×${left}</span>` : ""}</button>`;
        }).join("") || `<span class="muted">${escapeHtml(emptyStockText())}</span>`}
      </div>
    </div>
    ${showObs ? `
    <div class="obs-sheet-panel">
      <div class="shared-load-head">
        <strong>観察記録票（個人）</strong>
        <span class="status-pill" data-obs-count="${selectedObsHolders.length}">${selectedObsHolders.length}人</span>
      </div>
      <p class="muted shared-load-note">持たせた人が書き手になる。1人のスロットを1つ使う。何度でも持たせられる。</p>
      <div class="obs-sheet-rows">
        ${selectedAdventurerIds.map((advId) => {
          const adv = getAdventurer(advId);
          if (!adv) return "";
          const holding = selectedObsHolders.includes(advId);
          if (!canHoldObsSheet(adv)) {
            return `<div class="obs-sheet-row"><span>${escapeHtml(getDisplayName(adv))}</span><span class="muted">書かない</span></div>`;
          }
          const blocked = !holding && selectedSharedItems.length > cap - 1;
          return `<div class="obs-sheet-row${holding ? " holding" : ""}">
            <span>${holding ? "📓 " : ""}${escapeHtml(getDisplayName(adv))}</span>
            <button class="obs-sheet-btn${holding ? " selected" : ""}" data-adv="${escapeHtml(advId)}"
              onclick="toggleObsSheet('${escapeJsArg(advId)}')" ${blocked ? `disabled title="共有の荷を1つ減らすと持たせられる"` : ""}>${holding ? "記録票を持っている" : "記録票を持たせる"}</button>
          </div>`;
        }).join("")}
      </div>
    </div>` : ""}
  `;
}

// 積める品。買い出しは**買える品**（段で開いたもの）、それ以外は**棚に残っている品**。★ 記録票は並べない（個人の欄で選ぶ）
function assignableItems(shopping) {
  if (shopping) return shopItems();
  return state.items.filter((item) => !item.personal && stockCount(item.id) - selectedItemCount(item.id) > 0);
}

function emptyStockText() {
  return getClearedQuestIds().has("quest_caravan_escort")
    ? "棚に支給品がない。買い出しを頼めば増える。"
    : "ギルドの棚は、まだ空だ。";
}

function dispatchSummaryHtml(quest, expeditionBlock = null) {
  const party = selectedAdventurerIds.map(getAdventurer).filter(Boolean);
  const sharedNames = selectedSharedItems.map((iId) => getItem(iId)?.name).filter(Boolean);
  const sheetNames = isShoppingQuest(quest) ? [] : party.filter((adv) => selectedObsHolders.includes(adv.id)).map(getDisplayName);
  const itemsText = [
    sharedNames.length ? `${isShoppingQuest(quest) ? "" : "共有："}${sharedNames.map(escapeHtml).join("・")}` : null,
    sheetNames.length ? `記録票：${sheetNames.map(escapeHtml).join("・")}` : null
  ].filter(Boolean).join(" ／ ") || "なし";
  return `
    <div class="kv">
      <span>依頼</span><strong>${escapeHtml(questDisplayTitle(quest))}</strong>
      <span>分類</span><strong>${escapeHtml(quest.category ?? "遠征")}</strong>
      <span>編成</span><strong>${party.length ? party.map(getDisplayName).map(escapeHtml).join(" / ") : "未選択"}</strong>
      <span>${isShoppingQuest(quest) ? "頼む品" : "支給品"}</span><strong>${itemsText}</strong>
      <span>所要時間</span><strong>${escapeHtml(formatQuestDuration(quest))}</strong>
    </div>
    ${expeditionBlock ? `<p class="muted" style="margin-top: 12px;">${escapeHtml(expeditionBlock)}</p>` : ""}
    ${departRefusal ? `<p class="depart-refusal">${escapeHtml(departRefusal)}</p>` : ""}
  `;
}

function renderAdventurers() {
  // ★ 名簿を見た＝行方不明が判明した（2026-08-18・EX-070。バッジが見えるのがこの画面のため）。
  if (state.adventurers.some((adv) => revealMissing(adv))) saveState();
  const selected = editingAdventurerId ? getAdventurer(editingAdventurerId) : state.adventurers[0];
  if (!editingAdventurerId) editingAdventurerId = selected?.id;

  screenHost().innerHTML = `
    <div class="grid-2">
      <section class="card">
        <div class="card-body">
          <div class="card-title">
            <div>
              <p class="eyebrow">Roster</p>
              <h3>冒険者一覧</h3>
            </div>
          </div>
          <div class="content">
            ${state.adventurers.map((adv) => adventurerListCardHtml(adv)).join("")}
          </div>
        </div>
      </section>
      <section class="card">
        <div class="card-body" id="adventurerEditor">
          ${selected ? adventurerEditorHtml(selected) : `<div class="empty">冒険者がいません。</div>`}
        </div>
      </section>
    </div>
  `;
}

function adventurerListCardHtml(adventurer) {
  const selected = editingAdventurerId === adventurer.id;
  return `
    <article class="adventurer-card ${selected ? "selected" : ""}" onclick="editAdventurer('${escapeJsArg(adventurer.id)}')">
      <div class="card-title">
        <div>
          <h3>${adventurer.favorite ? "★ " : "☆ "}${escapeHtml(getDisplayName(adventurer))}</h3>
          <p class="muted">本名：${escapeHtml(adventurer.name)}</p>
        </div>
        <div class="status-pills">
          <span class="status-pill ${adventurer.status !== "待機中" ? "away" : ""}">${escapeHtml(adventurer.status)}</span>
          ${injuryBadgeHtml(adventurer)}
        </div>
      </div>
      ${missingStageHtml(adventurer)}
      <div class="tags">
        <span class="tag">${escapeHtml(adventurer.job)}</span>
        ${adventurer.species === "dog" ? `<span class="tag">犬</span>` : ""}
        <span class="tag">${escapeHtml(adventurer.background)}</span>
      </div>
      ${traitsTagsHtml(adventurer)}
      <p class="muted">${escapeHtml(adventurerRosterStatsLine(adventurer))}</p>
    </article>
  `;
}

// ★ 性格（traits）のタグ。編成カードと名簿カードで同じ形にする（2026-09-22・EX-142【3】）。
//   ★ **欠点の印は「点線の枠」と色**——詳細画面が既に使っている `trait-positive` / `trait-flaw` を
//     そのまま広げた（新しい方式を作らない）。★ **数字も通知の見た目にもしない。**
//   ★ **欠点は必ず最後**（データの並びがそうなっている）。位置も手がかりになる。
function traitsTagsHtml(adventurer) {
  const traits = adventurer.traits ?? [];
  if (traits.length === 0) return "";
  return `
      <div class="tags trait-tags">
        ${traits.map((trait) => `<span class="tag trait-${escapeHtml(trait.type ?? "neutral")}">${escapeHtml(trait.name)}</span>`).join("")}
      </div>`;
}

function traitsDisplayText(adventurer) {
  const traits = adventurer.traits ?? [];
  if (traits.length === 0) return adventurer.personality ?? "なし";
  return traits.map((trait) => trait.name).join(" / ");
}

const ROSTER_STAT_KEYS = ["combat", "exploration", "investigation", "negotiation", "support", "survival"];
const ROSTER_STAT_LABELS = {
  combat: "戦闘",
  exploration: "探索",
  investigation: "調査",
  negotiation: "交渉",
  support: "支援",
  survival: "生存"
};

function adventurerRosterStatsLine(adventurer) {
  const stats = adventurer.stats ?? {};
  const parts = ROSTER_STAT_KEYS.map((key) => `${ROSTER_STAT_LABELS[key]}${Math.floor(stats[key] ?? 10)}`); // 内部小数・表示整数
  return `任務能力：${parts.join(" / ")}`;
}

// ★ 性格値（tendencies）の一覧はここには置かない（2026-07-31）。
//   ログ生成側の4箇所が**それぞれ違う順序**で5つを並べており、その順序が pickOne の抽選と
//   同率時の選出結果を決めている。共通の配列にまとめると振る舞いが変わるので、まとめない。
//   値の定義は `data-adventurers.js` の `tendencies`（1〜5）が正本。

function adventurerRoleIntro(adventurer) {
  if (adventurer.memo?.trim()) return adventurer.memo.trim();
  if (adventurer.species === "dog") return "ギルド所属の犬。嗅覚と警戒で一行を支える。";
  const job = adventurer.job ?? "冒険者";
  const bg = adventurer.background ?? "";
  return bg ? `${job}。元は${bg}。` : job;
}

function adventurerTraitsDetailHtml(adventurer) {
  const traits = adventurer.traits ?? [];
  if (traits.length === 0) {
    return `<p class="muted">${escapeHtml(adventurer.personality ?? "なし")}</p>`;
  }
  return `
    <div class="tags adventurer-detail-traits">
      ${traits.map((trait) => `
        <span class="tag trait-${escapeHtml(trait.type ?? "neutral")}">${escapeHtml(trait.name)}</span>
      `).join("")}
    </div>
    <p class="muted trait-legend">点線で囲ったひとつが短所。出す先によっては長所にもなる。</p>
  `;
}

// ★ 性格値（tendencies）は数値をUIに出さない（2026-07-31）。育つ数値ではなく人柄なので、
//   名簿では特性ラベル（traits）と気質（personality）が担当する。数値は内部だけで使う。
function adventurerStatsDetailHtml(adventurer) {
  const stats = adventurer.stats ?? {};
  const mission = ROSTER_STAT_KEYS.map((key) => `${ROSTER_STAT_LABELS[key]}${Math.floor(stats[key] ?? 10)}`).join(" / ");
  return `
    <div class="kv adventurer-detail-stats">
      <span>任務能力</span><strong>${escapeHtml(mission)}</strong>
    </div>
  `;
}

function adventurerWeaponDetailHtml(adventurer) {
  if (adventurer.species === "dog") {
    return `<p class="muted">なし（ギルド犬。同行・警戒・嗅覚が主な役割）</p>`;
  }
  const weapon = adventurer.weapon;
  if (!weapon) return `<p class="muted">なし</p>`;
  const tags = (weapon.tags ?? []).join(" / ");
  return `
    <div class="kv adventurer-detail-gear">
      <span>名称</span><strong>${escapeHtml(weapon.name ?? "なし")}</strong>
      <span>種別</span><strong>${escapeHtml(weapon.type ?? "—")}</strong>
      <span>距離</span><strong>${escapeHtml(weapon.range ?? "—")}</strong>
      ${tags ? `<span>特徴</span><strong>${escapeHtml(tags)}</strong>` : ""}
    </div>
  `;
}

function adventurerAccessoryDetailHtml(adventurer) {
  const accessory = adventurer.accessory;
  if (!accessory) return `<p class="muted">なし</p>`;
  const tags = (accessory.tags ?? []).join(" / ");
  return `
    <div class="kv adventurer-detail-gear">
      <span>名称</span><strong>${escapeHtml(accessory.name ?? "なし")}</strong>
      <span>効果</span><strong>${escapeHtml(accessory.effect ?? "—")}</strong>
      ${tags ? `<span>特徴</span><strong>${escapeHtml(tags)}</strong>` : ""}
    </div>
  `;
}

function adventurerObsessionDetailHtml(adventurer) {
  const obsession = adventurer.obsession;
  if (!obsession) return `<p class="muted">なし</p>`;
  return `
    <div class="kv adventurer-detail-obsession">
      <span>執着</span><strong>${escapeHtml(obsession.label ?? "なし")}</strong>
      <span>根底</span><strong>${escapeHtml(obsession.core ?? "—")}</strong>
    </div>
  `;
}

function adventurerTaleHtml(adventurer) {
  if (adventurer.species === "dog") {
    const line = adventurer.obsession?.idleLine;
    return line
      ? `<p class="adventurer-tale-line">${escapeHtml(line)}</p>`
      : `<p class="muted">いまは誰かの足元で、出発を待っている。</p>`;
  }
  const line = adventurer.obsession?.positiveLine;
  return line ? `<p class="adventurer-tale-line">${escapeHtml(line)}</p>` : "";
}

function adventurerHistoryDetailHtml(adventurer) {
  const history = adventurer.history ?? [];
  if (history.length === 0) {
    return `<div class="empty">まだ遠征記録はありません。</div>`;
  }
  return `
    <div class="log-list adventurer-detail-history">
      ${history.slice(0, 8).map((line) => `<div class="log-line afterglow">${escapeHtml(line)}</div>`).join("")}
    </div>
  `;
}

function adventurerEditorHtml(adventurer) {
  const roleLabel = adventurer.species === "dog" ? "紹介" : "役割・紹介";
  const roleText = adventurer.species === "dog"
    ? adventurerRoleIntro(adventurer)
    : `${adventurer.job ?? "冒険者"} / ${adventurer.background ?? "—"} — ${adventurer.memo?.trim() || "記録員メモはまだありません。"}`;

  return `
    <div class="card-title">
      <div>
        <p class="eyebrow">Adventurer Detail v0.1</p>
        <h3>${escapeHtml(getDisplayName(adventurer))}</h3>
        <p class="muted">本名：${escapeHtml(adventurer.name)}</p>
      </div>
      <button class="small-button" onclick="toggleFavorite('${escapeJsArg(adventurer.id)}')">${adventurer.favorite ? "★ お気に入り" : "☆ お気に入り"}</button>
    </div>

    <section class="adventurer-detail-section">
      <p class="meta-label">${roleLabel}</p>
      <p class="adventurer-detail-intro">${escapeHtml(roleText)}</p>
    </section>

    <section class="adventurer-detail-section">
      <p class="meta-label">traits</p>
      ${adventurerTraitsDetailHtml(adventurer)}
    </section>

    <section class="adventurer-detail-section">
      <p class="meta-label">obsession</p>
      ${adventurerObsessionDetailHtml(adventurer)}
    </section>

    <section class="adventurer-detail-section">
      <p class="meta-label">stats</p>
      ${adventurerStatsDetailHtml(adventurer)}
    </section>

    <section class="adventurer-detail-section">
      <p class="meta-label">武器</p>
      ${adventurerWeaponDetailHtml(adventurer)}
    </section>

    <section class="adventurer-detail-section">
      <p class="meta-label">アクセサリー</p>
      ${adventurerAccessoryDetailHtml(adventurer)}
    </section>

    <section class="adventurer-detail-section">
      <p class="meta-label">${adventurer.species === "dog" ? "いまの様子" : "冒険譚"}</p>
      ${adventurerTaleHtml(adventurer)}
    </section>
    ${adventurerAbilitiesHtml(adventurer)}
    ${adventurerPastHtml(adventurer)}
    ${adventurerWishHtml(adventurer)}

    <section class="adventurer-detail-section">
      <p class="meta-label">履歴</p>
      ${adventurerHistoryDetailHtml(adventurer)}
    </section>

    <hr class="soft" />

    <p class="meta-label">記録員メモ</p>
    <div class="form-row">
      <label for="nicknameInput">あだ名</label>
      <input id="nicknameInput" data-char-limit="${NICKNAME_MAX}" data-limit-hint="nicknameHint" value="${escapeHtml(adventurer.nickname ?? "")}" placeholder="例：ミナ、鉄鍋" />
      <p class="muted" id="nicknameHint">${charLimitHintText(adventurer.nickname ?? "", NICKNAME_MAX)}</p>
    </div>
    <div class="form-row">
      <label for="memoInput">メモ</label>
      <textarea id="memoInput" placeholder="この冒険者について覚えておきたいこと">${escapeHtml(adventurer.memo ?? "")}</textarea>
    </div>
    <div class="button-row">
      <button class="primary-button" onclick="saveAdventurerMemo('${escapeJsArg(adventurer.id)}')">記録を保存</button>
    </div>
  `;
}

function renderObservations() {
  const memos = state.reportMemos ?? [];
  screenHost().innerHTML = `
    <section class="card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Field Notes Archive</p>
            <h3>報告メモ</h3>
          </div>
          <span class="status-pill">${memos.length}件</span>
        </div>
        <p class="muted" style="margin-bottom: 16px;">観察記録票を持った冒険者が依頼から持ち帰った一次記録です。生態目録を書くための素材置き場として使ってください。</p>
        ${memos.length === 0
          ? `<div class="empty">観察対象のある依頼に観察記録票を持たせて完了すると、冒険者ごとの記録がここに蓄積されます。</div>`
          : `<div class="memo-list">${memos.map(reportMemoCardHtml).join("")}</div>`}
      </div>
    </section>
  `;
}

function reportMemoCardHtml(memo) {
  let dateStr = "---";
  if (memo.createdAt) {
    try {
      dateStr = new Date(memo.createdAt).toLocaleString("ja-JP", {
        timeZone: "Asia/Tokyo",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (_) { dateStr = memo.createdAt.slice(0, 16).replace("T", " "); }
  }
  return `
    <article class="memo-card">
      <div class="memo-card-header">
        <div class="memo-card-meta">
          <span class="memo-target-badge">${escapeHtml(memo.targetName ?? "")}</span>
          <span class="memo-quest muted">${escapeHtml(memo.questTitle ?? "")}</span>
        </div>
        <div class="memo-card-actions">
          ${findEcologyRecordByTarget(memo.targetName) ? `<button class="small-button" onclick="openEcologyRecordByTarget('${escapeJsArg(memo.targetName ?? "")}')">生態目録を編集</button>` : ""}
        </div>
      </div>
      <p class="memo-author muted">${escapeHtml(memo.adventurerName ?? "")} ／ ${dateStr}</p>
      <p class="memo-text">「${escapeHtml(memo.text ?? "")}」</p>
    </article>
  `;
}

function observationNotesHtml(obsNotes) {
  return `
    <hr class="soft" />
    <p class="meta-label">観察記録票：${escapeHtml(obsNotes.target)}</p>
    <div class="obs-notes-grid">
      ${obsNotes.notes.map((n) => `
        <div class="obs-note-card">
          <p class="obs-note-author">${escapeHtml(n.name)}の記録</p>
          <p class="obs-note-text muted">「${escapeHtml(n.text)}」</p>
        </div>
      `).join("")}
    </div>
  `;
}

// ── 生態目録（旧「いきもの図鑑」）────────────────────────────────────────────
//
// ★ 2026-09-17・EX-123：**画面と文面の呼び名を「生態目録」に改めた。**
//   理由：**図がほとんど無い**のに図鑑と名のるのは、「報告書に嘘を書かない」という主題に反する。
//   「生態目録」は**作中に既にある言葉**（魔導図書館が求めてくる呼び名／タイトル案にも入っている）。
//
// ★ 2026-09-17・EX-125：**内部名も揃えた**（`beastLog` → `ecologyRecord` ／ `bl_*` → `er_*` ／
//   `BEAST_LOG_*` → `ECOLOGY_RECORD_*` ／ ルート名 `beastlog` → `ecology` ／ eyebrow も `Ecology Record`）。
//   ⚠️ **`beastLog` は「獣の記録」の意味で、植物も怪異も入る実態と合っていなかった。**
//   ★ **セーブのキーも移した**（`state.beastLog` → `state.ecologyRecord`。`schemaVersion` は上げない。
//   エントリの id 接頭辞 `bl_` も `er_` へ振り替える。`migrateEcologyRecord` が両方を吸収する）。
//   ※ EX-123 時点では据え置きにしていた。**作者1人でやり直しが効くうちが一番安い**という判断で改めた。
//
// ★ 2026-09-17・EX-117：**キーを id にし、SOAP 構造に作り直した。**
//   - 旧：`state.ecologyRecord[名前]`。**名前がキーだったので、改名すると別ページが生えた**。
//     ※ EX-116 で塞いだのは**属性への埋め込みのエスケープ**で、別の穴。こちらは
//       **名前を識別子に使っていたこと**そのものを直している。
//   - 新：`state.ecologyRecord[id]`。名前は**表示用の値**として持つ（冒険者のあだ名と同じ形）。
//     `target` は仮称で、依頼データの `observationTarget` と対応する**不変の値**。
//     命名で入るのは `name` の側（★命名そのものは次段。ここではまだ入口を作らない）。
//   - `schemaVersion` は上げない（内容で吸収できる。上げると報告書も名前も全部消える）。
//     前例3つ：`normalizeItemMap` ／ 生態目録の旧フィールド統合 ／ `readStampAt`。
//   - ★ 削除UIは作らない。改名で別ページが生えなくなったので、消す操作が要らなくなった。
//
// SOAP（2026-09-17 の裁定2）：
//   S 冒険者の証言       ＝**自動**（観察記録票で溜まった文。`state.reportMemos` から引く）
//   O 確かめられたこと   ＝**軸を選んで自由記述**（12軸。★同じ軸に複数件を許す）
//   A 推測               ＝自由記述
//   P 次に確かめたいこと ＝自由記述
//   ★ 備考は廃止し、外見・特徴は O に吸収した。

// O の軸（2026-09-17 の裁定2）。★ 12個。増減させるときは docs/CURRENT_SPEC.md も直すこと。
const ECOLOGY_RECORD_AXES = ["形", "色", "大きさ", "数", "動き", "痕跡", "匂い", "音", "環境", "時間", "食べるもの", "人への影響"];

// 分類の選択肢。★ `observationKind` からは自動で入れない——**分類はプレイヤーの仕事**
//   （2026-09-17 の裁定2）。空＝未分類で始まる。
// ★ 2026-11-23・P-007：作者の裁定で11語に差し替え（「菌類」「その他」は外した）。並び順は仮決め（作者は順を指定していない）。
//   「人」は、亜人を「人」に入れるかどうかの二択の受け皿（分類欄の中で選ぶ）。
const ECOLOGY_RECORD_CATEGORIES = ["獣", "鳥", "虫", "植物", "水棲", "家畜", "人", "魔物", "怪異", "石", "人工物"];
// （外した語の一覧 ECOLOGY_RECORD_REMOVED_CATEGORIES は、loadState() が読むので state の初期化より前に置いてある）

// ── 命名（2026-09-17・EX-118） ────────────────────────────────────────────
// ★ 解禁条件＝O が **12軸中7軸以上**埋まっていること（2026-09-17 の裁定1）。
//   ⚠️ **7は暫定。** 反ミームに必要な項目数が確定したら見直すこと。
//   ★ 数えるのは**軸の種類**であって件数ではない（同じ軸に3件書いても1軸）。
//   ★ 「移行前の記述」（`legacy`）は数えない——**旧セーブの逃がし先**で、軸に振っていないため。
// ★ 命名は**確定印**を押して確定し、以後は編集できない（裁定2）。読了ハンコとは**別の判子**。
//   確定前は何度でも書き直せる（下書きは `nameDraft` に残る）。確定で `name` に移る。
// ★ 答え合わせ（隠した語との照合）は**実装しない**（裁定3）。命名は自由入力のまま通す。
const ECOLOGY_RECORD_NAMING_AXES_REQUIRED = 7;

// 本文の入っている軸の**種類**を数える（同じ軸の複数件は1つに畳まれる）
function ecologyRecordFilledAxes(entry) {
  return new Set((entry.confirmed ?? []).filter((obs) => obs.text).map((obs) => obs.axis));
}

function canNameEcologyRecordEntry(entry) {
  return ecologyRecordFilledAxes(entry).size >= ECOLOGY_RECORD_NAMING_AXES_REQUIRED;
}

function isEcologyRecordNameConfirmed(entry) {
  return Boolean(entry.nameConfirmedAt);
}

function ecologyRecordEntries() {
  return Object.values(state.ecologyRecord ?? {});
}

function getEcologyRecordEntry(id) {
  return (state.ecologyRecord ?? {})[id] ?? null;
}

// ★ 引くのは**仮称**（`target`）が基本。改名しても同じページを指すため。
// ⚠️ **確定名でも引けるようにしてある**（2026-09-17・EX-121）。第二段で、命名後に生成された
//   報告書の観察記録票は**確定名**で書かれるので、そこから来る報告メモも確定名を持つ。
//   ここを仮称だけにすると、**命名後の証言が生態目録に載らなくなる**。
function findEcologyRecordByTarget(target) {
  if (!target) return null;
  return ecologyRecordEntries().find((entry) => entry.target === target || (entry.name && entry.name === target)) ?? null;
}

// 表示名＝命名済みならその名前、まだなら仮称（冒険者の `nickname` と同じ形）
function ecologyRecordDisplayName(entry) {
  return entry.name || entry.target;
}

function nextEcologyRecordId() {
  const used = state.ecologyRecord ?? {};
  let n = Object.keys(used).length + 1;
  while (used[`er_${n}`]) n++;
  return `er_${n}`;
}

// 旧セーブ（名前がキー）を id キーへ移し替える。★ `schemaVersion` は上げない。
// ⚠️ 旧5欄・備考・外見は**軸へ自動で振らない**。「移行前の記述」に丸ごと置いて、
//   どの軸のことかはプレイヤーが決める（分類を自動で入れないのと同じ理由）。
// ※ 仮称がどの依頼の `observationTarget` にも一致しないエントリ（旧実装で名前を書き換えて
//   できた残骸）も**落とさずに移す**。独立したページとして残り、S（証言）が空になるだけ。
function migrateEcologyRecord(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  let seq = 0;
  // ★ 旧 id 接頭辞 `bl_` を `er_` へ振り替える（2026-09-17・EX-125）。番号は変えない。
  //   ⚠️ id は**このオブジェクトの中でしか使われない**（報告書は仮称で引く）ので、振り替えても
  //   他とのつながりは切れない。
  const renameId = (id) => (typeof id === "string" && id.startsWith("bl_") ? `er_${id.slice(3)}` : id);
  Object.entries(raw).forEach(([key, val]) => {
    if (!val || typeof val !== "object") return;
    if (val.id && Array.isArray(val.confirmed)) {      // 移行済み（EX-117 の形）
      const moved = renameId(val.id);
      out[moved] = moved === val.id ? val : { ...val, id: moved };
      // 外した分類（菌類・その他）は未分類へ戻す（2026-11-23・P-007）
      if (ECOLOGY_RECORD_REMOVED_CATEGORIES.includes(out[moved].category)) out[moved] = { ...out[moved], category: "" };
      return;
    }
    seq += 1;
    let id = renameId(val.id) || `er_${seq}`;
    while (out[id]) { seq += 1; id = `er_${seq}`; }
    const legacy = [
      val.appearance          ? `【外見・特徴】${val.appearance}` : "",
      val.notes               ? `【備考】${val.notes}` : "",
      val.behavior            ? `【行動】${val.behavior}` : "",
      val.danger              ? `【危険性】${val.danger}` : "",
      val.effectiveMeasures   ? `【有効な対処】${val.effectiveMeasures}` : "",
      val.ineffectiveMeasures ? `【効かなかった対処】${val.ineffectiveMeasures}` : ""
    ].filter(Boolean).join("\n");
    out[id] = {
      id,
      target: val.target || key,
      name: null,           // 命名で入る表示名（確定印を押すまで null）
      nameDraft: "",        // 確定前の下書き（何度でも書き直せる）
      nameConfirmedAt: null,
      area: val.area || "",
      category: (val.category === "未分類" || ECOLOGY_RECORD_REMOVED_CATEGORIES.includes(val.category)) ? "" : (val.category || ""),
      confirmed: [],                  // O
      guess: "",                      // A
      nextCheck: val.nextCheck || "", // P（旧5欄の「次に確認したいこと」は意味が同じなので移す）
      legacy
    };
  });
  return out;
}

// ★ 生態目録の枠は**初遭遇で現れる**（2026-09-17 の裁定3）。初遭遇＝**読了ハンコを押した時点**。
//   帰還と同時にすると、読む前に見知らぬページが増える。
//   枠に入っているのは**仮称と遭遇地域だけ**——分類も観察も空で始まる（埋めるのはプレイヤー）。
function ensureEcologyRecordFrame(report) {
  const quest = getQuest(report.questId);
  if (!quest || !quest.observationTarget || quest.observationTarget === "なし") return null;
  // ⚠️ `observationNotes` が **null** なのは「**対象がいなかった**」回（定型報告書・昼の灯り・
  //    挑まずに引き返した回）。**記録票を持たせなかっただけの回は `notes` が空の配列**で、
  //    そちらは出会っている＝枠を立てる（2026-09-17・EX-117 で2つの null を分けた）。
  if (!report.observationNotes) return null;
  const existing = findEcologyRecordByTarget(quest.observationTarget);
  if (existing) return existing;
  const id = nextEcologyRecordId();
  state.ecologyRecord[id] = {
    id,
    target: quest.observationTarget,
    name: null,
    nameDraft: "",
    nameConfirmedAt: null,
    area: quest.area || "",
    category: "",
    confirmed: [],
    guess: "",
    nextCheck: "",
    legacy: ""
  };
  return state.ecologyRecord[id];
}

function backfillEcologyRecordFrames() {
  (state.reports ?? []).forEach((report) => { if (report.readStampAt) ensureEcologyRecordFrame(report); });
}

// S（冒険者の証言）＝自動。観察記録票で溜まった文をそのまま並べる。★ ここは書き換えられない。
// ⚠️ **仮称と確定名の両方で拾う**（2026-09-17・EX-121）。命名前の証言は仮称で、
//   命名後に届いた証言は確定名で保存されているため。
function ecologyRecordTestimonies(entry) {
  return (state.reportMemos ?? []).filter((memo) =>
    memo.targetName === entry.target || (entry.name && memo.targetName === entry.name));
}

function renderEcologyRecord() {
  const entries = ecologyRecordEntries();
  screenHost().innerHTML = `
    <section class="card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Ecology Record</p>
            <h3>生態目録</h3>
          </div>
          <span class="status-pill">${entries.length}件</span>
        </div>
        <p class="muted" style="margin-bottom: 12px;">報告書を読むと、出会ったものの枠が仮称のまま現れます。分類と観察はあなたが書きます。</p>
        ${entries.length === 0
          ? `<div class="empty">まだ記録はありません。<br>観察対象のいる依頼の報告書に読了の封をすると、枠が現れます。</div>`
          : `<div class="grid-2" style="margin-top: 4px;">${entries.map(ecologyRecordCardHtml).join("")}</div>`}
      </div>
    </section>
  `;
}

function ecologyRecordCardHtml(entry) {
  const confirmed = (entry.confirmed ?? []).filter((obs) => obs.text);
  const testimonies = ecologyRecordTestimonies(entry);
  return `
    <article class="ecology-record-card">
      <div class="card-title">
        <div>
          <h3>${escapeHtml(ecologyRecordDisplayName(entry))}${isEcologyRecordNameConfirmed(entry)
            ? `<span class="er-name-stamp small" aria-label="確定" title="${escapeHtml(stampDateText(entry.nameConfirmedAt))} に封をした">確<br />定</span>`
            : `<span class="er-tag">仮称</span>`}</h3>
          <p class="muted">${escapeHtml(entry.category || "分類未記入")} &middot; ${escapeHtml(entry.area || "地域未記入")}</p>
        </div>
        <button class="small-button" onclick="openEcologyRecordEditor('${escapeJsArg(entry.id)}')">編集</button>
      </div>
      <p class="muted er-card-counts">証言 ${testimonies.length}件 ／ 確かめられたこと ${confirmed.length}件</p>
      ${confirmed.length > 0 ? `
      <p class="meta-label">確かめられたこと</p>
      <ul class="er-axis-list">
        ${confirmed.map((obs) => `<li><span class="er-axis-tag">${escapeHtml(obs.axis)}</span>${escapeHtml(obs.text)}</li>`).join("")}
      </ul>` : ""}
      ${entry.guess     ? `<p class="meta-label">推測</p><p class="muted" style="white-space:pre-wrap">${escapeHtml(entry.guess)}</p>` : ""}
      ${entry.nextCheck ? `<p class="meta-label">次に確かめたいこと</p><p class="muted" style="white-space:pre-wrap">${escapeHtml(entry.nextCheck)}</p>` : ""}
      ${entry.legacy    ? `<p class="meta-label">移行前の記述</p><p class="muted" style="white-space:pre-wrap">${escapeHtml(entry.legacy)}</p>` : ""}
    </article>
  `;
}

// 仮称から開く（報告書・報告メモの「生態目録を編集」用）。★ 枠が無ければ何もしない——
//   枠を作るのは読了ハンコだけ（ここで作ると「初遭遇＝読了」が崩れる）。
function openEcologyRecordByTarget(targetName) {
  const entry = findEcologyRecordByTarget(targetName);
  if (entry) openEcologyRecordEditor(entry.id);
}

function openEcologyRecordEditor(id) {
  const entry = getEcologyRecordEntry(id);
  if (!entry) return;
  let overlay = document.getElementById("ecologyRecordOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "ecologyRecordOverlay";
    overlay.className = "ecology-record-overlay";
    document.body.appendChild(overlay);
  }
  overlay.innerHTML = ecologyRecordEditorHtml(entry);
  overlay.classList.add("open");
}

function closeEcologyRecordEditor() {
  const overlay = document.getElementById("ecologyRecordOverlay");
  if (overlay) overlay.classList.remove("open");
}

// ★ 画面の入力をエントリへ写す。書けるのはプレイヤーの欄だけ（分類・O・A・P・移行前の記述・
//   名前の下書き）。遭遇地域と確定済みの名前は自動欄なので、ここでは触らない。
function applyEcologyRecordForm(entry) {
  const val = (elId) => document.getElementById(elId)?.value ?? "";
  entry.category = val("er_category");
  entry.confirmed = Array.from(document.querySelectorAll("#er_obs_list .er-obs-row"))
    .map((row) => ({
      axis: row.querySelector("select").value,
      text: row.querySelector("textarea").value.trim()
    }))
    .filter((obs) => obs.text); // 空行は保存しない
  entry.guess = val("er_guess").trim();
  entry.nextCheck = val("er_next").trim();
  if (document.getElementById("er_legacy")) entry.legacy = val("er_legacy").trim();
  // 下書きの名前は確定前だけ拾う（確定後は入力そのものを出さない）
  if (!isEcologyRecordNameConfirmed(entry) && document.getElementById("er_name_draft")) {
    entry.nameDraft = val("er_name_draft").trim();
  }
}

function saveEcologyRecordEntry(id) {
  const entry = getEcologyRecordEntry(id);
  if (!entry) return;
  applyEcologyRecordForm(entry);
  saveState();
  closeEcologyRecordEditor();
  render();
}

// 確定印。★ 押すと名前が確定し、**二度と変えられない**（2026-09-17 の裁定2）。
// ★ 取り返しがつかないので、押す前に一度だけ確認を出す（実装側の判断。EX-118）。
//   ⚠️ 画面側の守り（解禁前はボタンを出さない）だけにしない——**ここでも条件を見る**。
function confirmEcologyRecordName(id) {
  const entry = getEcologyRecordEntry(id);
  if (!entry || isEcologyRecordNameConfirmed(entry)) return;
  if (!canNameEcologyRecordEntry(entry)) return;
  const draft = [...(document.getElementById("er_name_draft")?.value ?? "").trim()].slice(0, ECOLOGY_NAME_MAX).join("");
  if (!draft) return;
  if (!confirm(`「${draft}」で封をします。\n封をした名前は二度と変えられません。よろしいですか？`)) return;
  // ★ 先に書きかけの欄も保存する（確定だけ通って観察が消えるのを防ぐ）
  applyEcologyRecordForm(entry);
  entry.name = draft;
  entry.nameDraft = "";
  entry.nameConfirmedAt = Date.now();
  if (!state.firstNameSeal) state.firstNameSeal = { name: draft, at: entry.nameConfirmedAt, read: false };
  saveState();
  render();
  openEcologyRecordEditor(entry.id); // 確定した姿をそのまま見せる
  // ★ 命名の直後の一言は編集画面の一番上に出るので、上まで戻して見せる（2026-10-23・作者の指摘）
  const overlay = document.getElementById("ecologyRecordOverlay");
  if (overlay) { overlay.scrollTop = 0; overlay.querySelectorAll(".er-modal-box, .er-modal-body").forEach((el) => { el.scrollTop = 0; }); }
}

// O の1行（軸＋自由記述）。★ 行を足せば**同じ軸を何度でも選べる**——
//   観察は回を重ねるもので、別の遠征で見た「動き」を前の記述に上書きさせないため。
function ecologyRecordObservationRowHtml(obs) {
  const axis = obs?.axis || ECOLOGY_RECORD_AXES[0];
  return `
    <div class="er-obs-row">
      <select aria-label="軸">
        ${ECOLOGY_RECORD_AXES.map((a) => `<option value="${a}"${a === axis ? " selected" : ""}>${a}</option>`).join("")}
      </select>
      <textarea placeholder="確かめられたことを書く">${escapeHtml(obs?.text || "")}</textarea>
      <button class="ghost-button er-obs-remove" onclick="removeEcologyRecordObservationRow(this)">削除</button>
    </div>
  `;
}

function addEcologyRecordObservationRow() {
  const list = document.getElementById("er_obs_list");
  if (list) list.insertAdjacentHTML("beforeend", ecologyRecordObservationRowHtml(null));
}

function removeEcologyRecordObservationRow(button) {
  const row = button.closest(".er-obs-row");
  if (row) row.remove();
}

// ── 名前の参照化（第一段：題名・掲示板・生態目録。2026-09-17・EX-119／EX-120） ──
// ★ 確定した名前が及ぶのは**「今の状態」を出す画面だけ**——掲示板（カードの題名・観察対象欄・
//   待機中の帯）・遠征中・編成画面、そして生態目録。
// ⚠️ ★ **報告書には及ばせない**（2026-09-17・EX-120 の裁定。見出しも本文も当時の呼び方で閉じる）。
//   理由：命名より前の報告書で**見出しだけ確定名**にすると、**同じ紙の上で呼び名が割れる**。
//   ★ **第二段（本文・観察文・交戦ログ・敵の短縮名）でも揃わない**——第二段が及ぶのは
//   **これから生成される報告書**で、**過去の報告書は当時のまま**という裁定だから。
//   割れたままにするくらいなら、**報告書は一枚の記録として当時の呼び方で閉じる**。
// ⚠️ 生成済みの文字列（報告書の本文・報告メモ・冒険者の履歴）は元から書き換えていない。
//   ここは**描画のたびに引く**形なので、保存済みの文字列に触れない。
//
// ⚠️ 納屋だけ、題名の「噛」と観察対象の「嚙」で**字が違う**（U+565B ／ U+5699。EX-113 で判明した表記ゆれ）。
//   ★ データを揃えると**生成される本文まで変わる**（題名は出発の行と履歴に入る）ので、
//   ここは**別名**で吸収する。字を揃えるのは、生成の比較ができるときに別途。
//
// ★ **依頼ごとの「相手を指す呼び名」**（2026-09-17・EX-121）。題名と本文の置き換えの両方で使う。
//   ⚠️ **仮称そのものは本文にほとんど出ない。** 本文が実際に使っているのは短い呼び名のほう
//   （実測：畑と納屋は 「なにか」、夜道は 「灯り」。仮称「残る灯り」は本文に0回）。
//   ★ **長いものから順に置き換える**（納屋の「噛みつく「なにか」」が「なにか」で先に潰れないように）。
//   ⚠️ 夜道の 「灯り」 は**全70行を洗って、すべて相手を指していた**——一行が持つ明かりは
//   「ランタン」「明かり」「光の輪」と書き分けられている（EX-121 で実測）。
const QUEST_NAME_ALIASES = {
  quest_field_mystery: ["「なにか」"],
  quest_barn_bite: ["嚙みつく「なにか」", "噛みつく「なにか」", "「なにか」"],
  quest_lingering_light: ["灯り"]
};

// その依頼の相手を指す呼び名（長い順）。表に無ければ仮称そのものだけ。
function questNameAliases(quest) {
  const list = QUEST_NAME_ALIASES[quest?.id] ?? (quest?.observationTarget ? [quest.observationTarget] : []);
  return [...list].sort((a, b) => b.length - a.length);
}

// その依頼の観察対象に**確定した名前**があれば返す（無ければ null＝仮称のまま）
function namedTargetFor(quest) {
  const target = quest?.observationTarget;
  if (!target || target === "なし") return null;
  const entry = findEcologyRecordByTarget(target);
  return entry && isEcologyRecordNameConfirmed(entry) ? entry.name : null;
}

// 題名の表示（掲示板・報告書の見出し・遠征中・帰還カード）。確定前は仮称のまま。
function questDisplayTitle(quest) {
  if (!quest) return "";
  // ★ 題名に人の名前を含む固有依頼（EX-171「エルシーと過ごす一日」）：その人のあだ名で出す
  if (quest.titleNameOf) {
    const adv = getAdventurer(quest.titleNameOf);
    return adv ? quest.title.split(adv.name).join(getDisplayName(adv)) : quest.title;
  }
  const name = namedTargetFor(quest);
  if (!name) return quest.title;
  return questNameAliases(quest).reduce((title, alias) => title.split(alias).join(name), quest.title);
}

// 掲示板の観察対象欄。確定したら名前、まだなら仮称。
function questDisplayTarget(quest) {
  return namedTargetFor(quest) ?? quest?.observationTarget ?? "";
}

// ── 掲示板に観察対象を出すか（2026-09-18・EX-135）──────────────────────────
// ★ **遭遇したあとだけ出す。** 依頼を受ける前に「観察対象はなし」と書いてあると、
//   **行く前から何がいるか分かっていること**になる。掲示板は住民が貼った紙で、
//   **住民は何がいるかを知らない。**
// ★ 判定は `state.reports` から導く（`state` を増やさない。EX-093／EX-102／EX-131 と同じ形）。
// ★ **遭遇の印は `observationNotes` が null でないこと**（2026-09-17・EX-117 で分けた区別を使う）。
//   - `null` ＝ **対象がいなかった**回（定型報告書・昼の灯り・挑まずに引き返した回）
//   - `{ notes: [] }` ＝ 出会ったが記録票を持たせていなかった回。★ **これは遭遇に数える**
// ⚠️ 観察対象を持たない依頼（「なし」）は**遭遇そのものが起きない**ので、行はいつまでも出ない。
//   ★ これは規則をそのまま当てた結果で、例外を足してはいない。
function hasEncounteredQuestTarget(quest) {
  if (!quest || !quest.observationTarget || quest.observationTarget === "なし") return false;
  return (state.reports ?? []).some((report) => report.questId === quest.id && report.observationNotes);
}

// 掲示板に観察対象の行を出すか。★ **反ミームの対象は遭遇後も出さない**（2026-09-18・EX-135）。
// ★ 反ミームは**記録されない存在**なので、**掲示板に残らないこと自体が性質の表現**になる。
//   プレイヤーは**自分が遭遇したことすら掲示板からは読めない**（＝未遭遇と同じ見た目）。
// ⚠️ 伏せ字（■■■■）で出す案は採らない。**あれは記録の側の印であって掲示板の様式ではない**
//   （終盤設計と一緒に判断する）。
// ※ 現時点で `antiMemeticTarget` を持つ依頼は0件。仕組みだけ先に置いてある。
function showsQuestObservationTarget(quest) {
  if (quest?.antiMemeticTarget === true) return false;
  return hasEncounteredQuestTarget(quest);
}

// ── 名前の参照化 第二段（これから生成される報告書。2026-09-17・EX-121） ──────
// ★ **命名が確定したあとに生成された報告書だけ**が確定名になる。
//   - 命名前に生成済みの報告書は**1文字も変わらない**（保存された文字列にここは触れない）
//   - ★ **生成の出口で置き換えて、そのまま保存する**ので、あとで名前が変わっても過去の報告書は動かない
//   - こうして**一枚の中では必ず呼び名が揃う**（命名前は全部仮称／命名後は全部確定名）
// ⚠️ 置き換えるのは**本文が実際に使っている呼び名**（`questNameAliases`）。仮称そのものは本文にほとんど出ない。
function applyNamedTargetToReport(report) {
  const quest = getQuest(report?.questId);
  const name = namedTargetFor(quest);
  if (!name) return report;
  const aliases = questNameAliases(quest);
  const sub = (text) => (typeof text === "string"
    ? aliases.reduce((acc, alias) => acc.split(alias).join(name), text)
    : text);

  if (Array.isArray(report.logs)) report.logs = report.logs.map((line) => ({ ...line, text: sub(line.text) }));
  report.summary = sub(report.summary);
  report.highlight = sub(report.highlight);
  report.historyLine = sub(report.historyLine);
  if (report.adventurerHistoryLines) {
    report.adventurerHistoryLines = Object.fromEntries(
      Object.entries(report.adventurerHistoryLines).map(([id, line]) => [id, sub(line)]));
  }
  if (report.observationNotes) {
    report.observationNotes = {
      ...report.observationNotes,
      target: sub(report.observationNotes.target),
      notes: (report.observationNotes.notes ?? []).map((note) => ({ ...note, text: sub(note.text) }))
    };
  }
  return report;
}

// 交戦記録に出る敵の短縮名。★ その敵を出す依頼の観察対象に確定名があれば、そちらで書く（第二段）。
// ⚠️ 納屋の敵だけ `shortName` を持たない（交戦記録が「相手」になる既知の穴）。
//   命名が済んでいれば、そこにも名前が入る。
function enemyDisplayShortName(enemyRow, fallback) {
  if (!enemyRow) return fallback;
  const quest = (state.quests ?? []).find((q) => q.enemyId === enemyRow.id);
  return (quest && namedTargetFor(quest)) || enemyRow.shortName || fallback;
}

// 標本ラベルの名前欄。★ 3つの姿を持つ：確定済み（編集不可）／解禁済み（下書き＋確定印）／未解禁（軸の数だけ出す）。
function ecologyRecordNameSectionHtml(entry) {
  if (isEcologyRecordNameConfirmed(entry)) {
    return `
      <div class="er-form-row">
        <label>名前（確定済み）</label>
        <p class="er-static er-named">
          <span>${escapeHtml(ecologyRecordDisplayName(entry))}</span>
          <span class="er-name-stamp" aria-label="確定">確<br />定</span>
        </p>
        <p class="muted er-hint">${escapeHtml(stampDateText(entry.nameConfirmedAt))} に封をしました。名前はもう変えられません。</p>
      </div>`;
  }
  const filled = ecologyRecordFilledAxes(entry).size;
  const ready = canNameEcologyRecordEntry(entry);
  const gate = ready
    ? "名前を付けられます。"
    : `あと ${ECOLOGY_RECORD_NAMING_AXES_REQUIRED - filled} 軸で名前を付けられます。軸を書き足したら、いったん保存して開き直してください。`;
  return `
    <div class="er-form-row">
      <label for="er_name_draft">名前</label>
      <p class="er-static"><span>${escapeHtml(entry.target)}</span><span class="er-tag">仮称</span></p>
      <p class="muted er-hint">確かめられたことが ${filled} / ${ECOLOGY_RECORD_NAMING_AXES_REQUIRED} 軸（全12軸のうち）。${gate}</p>
      ${ready ? `
      <input id="er_name_draft" data-char-limit="${ECOLOGY_NAME_MAX}" data-limit-hint="er_name_hint" value="${escapeHtml(entry.nameDraft || "")}" placeholder="この生きものに名前を付ける" />
      <p class="muted er-hint" id="er_name_hint">${charLimitHintText(entry.nameDraft || "", ECOLOGY_NAME_MAX)}</p>
      <div class="button-row" style="margin-top: 8px;">
        <button class="secondary-button" onclick="confirmEcologyRecordName('${escapeJsArg(entry.id)}')">名前に封をする</button>
      </div>
      <p class="muted er-hint">⚠️ 封をすると名前が確定し、二度と変えられません。封をするまでは何度でも書き直せます（「生態目録に保存」で下書きが残ります）。</p>` : ""}
    </div>`;
}

function ecologyRecordEditorHtml(entry) {
  const testimonies = ecologyRecordTestimonies(entry);
  const sHtml = testimonies.length > 0 ? `
    <div class="obs-notes-grid">
      ${testimonies.map((memo) => `
        <div class="obs-note-card">
          <p class="obs-note-author">${escapeHtml(memo.adventurerName ?? "")}の記録 ／ ${escapeHtml(memo.questTitle ?? "")}</p>
          <p class="obs-note-text muted">「${escapeHtml(memo.text ?? "")}」</p>
        </div>
      `).join("")}
    </div>`
    : `<p class="muted">まだ証言はありません。観察記録票を持たせた遠征から届きます。</p>`;

  const currentCat = entry.category || "";
  const categorySelect = `<div class="er-form-row">
    <label for="er_category">分類</label>
    <select id="er_category">
      <option value=""${currentCat === "" ? " selected" : ""}>未分類</option>
      ${ECOLOGY_RECORD_CATEGORIES.map((c) => `<option value="${c}"${currentCat === c ? " selected" : ""}>${c}</option>`).join("")}
    </select>
  </div>`;

  const rows = (entry.confirmed ?? []).filter((obs) => obs.text);
  const txt = (id, label, value, placeholder) =>
    `<div class="er-form-row"><label for="${id}">${label}</label><textarea id="${id}" placeholder="${placeholder}">${escapeHtml(value || "")}</textarea></div>`;

  return `
    <div class="er-modal-box">
      <div class="er-modal-header">
        <h3>生態目録を編集</h3>
        <button class="ghost-button" onclick="closeEcologyRecordEditor()">✕ 閉じる</button>
      </div>
      <div class="er-modal-body">
        ${firstNameSealCardHtml(entry.id)}
        <div class="er-form">
          ${ecologyRecordNameSectionHtml(entry)}
          ${categorySelect}
          <div class="er-form-row">
            <label>遭遇地域</label>
            <p class="er-static">${escapeHtml(entry.area || "地域未記入")}</p>
          </div>

          <div class="er-form-row">
            <label>S 冒険者の証言（自動）</label>
            ${sHtml}
          </div>

          <div class="er-form-row">
            <label>O 確かめられたこと</label>
            <div id="er_obs_list" class="er-obs-list">${rows.map(ecologyRecordObservationRowHtml).join("")}</div>
            <button class="small-button" onclick="addEcologyRecordObservationRow()">＋ 軸を選んで書き足す</button>
          </div>

          ${txt("er_guess", "A 推測", entry.guess, "確かめられてはいないが、こう思う")}
          ${txt("er_next", "P 次に確かめたいこと", entry.nextCheck, "次の遠征で見てきてほしいこと")}
          ${entry.legacy ? txt("er_legacy", "移行前の記述（軸へ振り分けてください）", entry.legacy, "") : ""}

          <div class="button-row" style="margin-top: 18px;">
            <button class="primary-button" onclick="saveEcologyRecordEntry('${escapeJsArg(entry.id)}')">生態目録に保存</button>
            <button class="ghost-button" onclick="closeEcologyRecordEditor()">キャンセル</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderReportDetail(reportId) {
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) {
    setRoute("home");
    return;
  }
  const quest = getQuest(report.questId);
  const party = report.adventurerIds.map(getAdventurer).filter(Boolean).map(getDisplayName).join(" / ");
  const raidItems = report.adventurerItemIds;
  const items = raidItems && Object.keys(raidItems).length > 0
    ? report.adventurerIds.map((advId) => {
        const adv = getAdventurer(advId);
        const names = getAdvItemIds(raidItems, advId).map((iId) => getItem(iId)?.name).filter(Boolean);
        return adv && names.length > 0 ? `${getDisplayName(adv)}：${names.join("・")}` : null;
      }).filter(Boolean).join(" / ") || "なし"
    : report.itemIds?.map(getItem).filter(Boolean).map((i) => i.name).join(" / ") || "なし";

  // 文字送りの進み。★ 毎秒の再描画（遠征中）で DOM が作り直されても、続きから出す。
  if (reportTyping.id !== report.id) {
    clearTimeout(reportTyping.timer);
    reportTyping = {
      id: report.id, line: 0, ch: 0, timer: null,
      done: !!report.readStampAt || prefersReducedMotion() || report.logs.length === 0
    };
  }
  if (report.readStampAt && !reportTyping.done) finishReportTypingState(); // 押印済みなら（どの経路で押されても）全文を出す
  const typingDone = reportTyping.done;
  // ★ 固有依頼（5人の連鎖）の報告書には「出発時」を出さない（2026-11-01 の作者の決定・EX-172【3】）。
  //   固有依頼は1日の話として書いた確定稿で、出発の時刻と天気に縛らない。文は1字も変えない。
  const showDepartConditions = report.departConditions && !quest?.bond;
  const fieldRows = [
    ["地域", quest?.area],
    ["分類", quest?.category ?? "遠征"],
    ["編成", party],
    ["支給品", items],
    ...(showDepartConditions ? [["出発時", `${report.departConditions.timeOfDay} / ${report.departConditions.weather}`]] : []),
    ...(report.tensionLevel != null ? [["緊張度", `${report.tensionLevel}/5`]] : []),
    [quest?.category === "生活" ? "作業結果" : "結果", report.result]
  ];

  screenHost().innerHTML = `
    <section class="paper-sheet" data-report-id="${escapeHtml(report.id)}">
      <div class="paper-docno"><span>遠征報告書　開封済み</span><span>${todayLabelText()}</span></div>
      <h3 class="paper-title">${escapeHtml(report.title ?? quest?.title ?? "報告書")}</h3>
      <p class="paper-sub">${escapeHtml(paperWriterLabel())}</p>
      <dl class="paper-fields">
        ${fieldRows.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}
      </dl>
      <div class="paper-lines" aria-live="off">
        ${report.logs.map((entry, i) => reportLogLineHtml(entry, reportTypedCount(entry, i))).join("")}
      </div>
      <p class="paper-hint" id="reportSkipHint"${typingDone ? " hidden" : ""}>押すと全文を出します</p>
      ${report.observationNotes?.notes?.length > 0 ? observationNotesHtml(report.observationNotes) : ""}
      <div class="paper-foot">
        <p class="paper-hl">${report.highlight ? `「${escapeHtml(report.highlight)}」` : ""}</p>
        ${report.readStampAt ? `
        <div class="paper-hanko" aria-label="読了" title="${escapeHtml(readStampDateText(report))}">${HANKO_KIKKO_SVG}<div>読了<b>${stampMonthDay(report.readStampAt)}</b></div></div>` : `
        <button class="paper-stamp-btn" id="reportStampBtn"${typingDone ? "" : " disabled"} onclick="stampReport('${escapeJsArg(report.id)}')">読了の封をする</button>`}
      </div>
      ${stampGrowthHtml(report)}
    </section>
    ${ecologyBookCardHtml()}
    ${bondThanksOnReportHtml(report)}
    <div class="button-row paper-nav">
      <button class="primary-button" onclick="setRoute('home')">ギルドへ戻る</button>
      <button class="secondary-button" onclick="setRoute('observations')">報告メモを見る</button>
      <button class="secondary-button" onclick="setRoute('adventurers')">名簿にメモする</button>
      ${quest?.observationTarget && quest.observationTarget !== "なし" && findEcologyRecordByTarget(quest.observationTarget)
        ? `<button class="secondary-button" onclick="openEcologyRecordByTarget('${escapeJsArg(quest.observationTarget)}')">生態目録を編集</button>`
        : ""}
    </div>
  `;
  bindReportTypingSkip();
  scheduleReportTyping();
}

// ── 見た目：「書類そのもの」（2026-10-14・EX-154。DECISION_LOG「見た目の方向は A」）──────────
//   紙と打たれた文字と朱の判子。★ 見た目だけ（遊びの仕組み・データ・報告書の文面は変えない）。
//   ★ Unity で UI は全面に差し替える前提（2026-09-21）。作り込みすぎない＝移るのは方向で、この実装ではない。
//   ★ 画面ごとに足していく（PAPER_LOOK_ROUTES）。報告書を読む画面（段階1）→ 拠点＝home（段階2）→ 依頼掲示板＝quests → 帰還報告＝result → 冒険者名簿＝adventurers → 生態目録＝ecology → 報告メモ＝observations（EX-157）。
const PAPER_LOOK_ROUTES = ["report", "reports", "home", "quests", "result", "adventurers", "ecology", "observations", "ledger", "menu", "notices", "expeditions"];

// 封蝋（EX-159。2026-10-19 に朱の判子から替えた）。丸く垂れた蝋に、亀甲（六角）の押し跡。
//   ★ 色は朱（インクの3色は崩さない。戦闘の朱と封蝋の朱は同じ色）。陰影は同じ朱の明暗だけで付ける。
//   ★ 亀甲は仮の押し跡：将来ギルドの紋ができたら、それがそのまま封蝋の印になる（2026-10-14 の紋の構想）。
//   ※ 内部名（HANKO_KIKKO_SVG／paper-hanko／stampReport／readStampAt）は変えない。
const HANKO_KIKKO_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true">'
  + '<defs><radialGradient id="waxGrad" cx="38%" cy="32%" r="78%"><stop offset="0" stop-color="#d2594d"/><stop offset=".55" stop-color="#b8322a"/><stop offset="1" stop-color="#8c241d"/></radialGradient></defs>'
  + '<path d="M50 4 C72 2 92 17 95 40 C98 61 88 79 71 88 C65 92 64 99 57 98 C52 97 53 91 47 92 C27 94 6 80 4 58 C2 35 19 6 50 4 Z" fill="url(#waxGrad)"/>'
  + '<path d="M16 30 C22 17 36 9 50 8" fill="none" stroke="#e9877c" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>'
  + '<circle cx="50" cy="48" r="35" fill="none" stroke="#7a1f19" stroke-width="2" opacity=".5"/>'
  + '<polygon points="50,21 74,34.5 74,61.5 50,75 26,61.5 26,34.5" fill="none" stroke="#e07b70" stroke-width="1.2" opacity=".55" transform="translate(.9 1)"/>'
  + '<polygon points="50,21 74,34.5 74,61.5 50,75 26,61.5 26,34.5" fill="none" stroke="#6f1c16" stroke-width="2.4" stroke-linejoin="round" opacity=".75"/></svg>';

// 帳簿（EX-161 段階2）。★ ホームから外した計器（所持金・持ち物・在席）の置き場。未読件数は出さない。
function renderLedger() {
  screenHost().innerHTML = `
    ${paperMetersHtml()}
    ${walletCardHtml()}
    <div class="button-row" style="margin-top: 14px;">
      <button class="secondary-button" onclick="setRoute('home')">ギルドへ戻る</button>
    </div>`;
}

function paperMetersHtml() {
  // 在席の分母：★ 死亡は外し、行方不明は残す（2026-10-14・EX-155。体験版は死亡も行方不明も起きないので表示は変わらない）
  const roster = state.adventurers.filter((adv) => adv.status !== "死亡");
  const present = roster.filter((adv) => adv.status === "待機中").length;
  const money = Number.isFinite(state.money) ? state.money : 0;
  const gauges = [
    ["所持金", formatMoneyAmount(money)],
    ["持ち物", `${stockOwnedTotal()}／${STOCK_LIMIT}`], // ★ 値は持ち出し中も含めた総数（上限5）。ラベルだけ「棚」から改めた
    ["在席", `${present}／${roster.length}`]
  ];
  return `<div class="paper-meters">${gauges.map(([label, value]) => `<div class="paper-meter"><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>`;
}

// 日付は現実の日付を見出しの文字として出すだけ（ゲーム内の暦は画面に出さない仕様のまま。計器にもしない）
function todayLabelText() {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

function stampMonthDay(timestamp) {
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// 文字送り（一行ずつ出す）。★ どこを押しても飛ばせる／既読（読了の判子あり）は最初から全部出す。
//   ★ 行の文字は最初から全部 DOM に置き、まだ出していない分を透明にする（行の折り返しが送りの途中で動かない）。
let reportTyping = { id: null, line: 0, ch: 0, done: true, timer: null };
const REPORT_TYPE_CHARS = 2;
const REPORT_TYPE_STEP_MS = 28;
const REPORT_TYPE_LINE_PAUSE_MS = 260;
// 行の種類（生成側が付ける tag）。★ 色と振動は種別だけから引く（文面を探さない）。EX-157【2】
const REPORT_LINE_TAGS = ["battle", "crit", "weather"];
const REPORT_TYPE_CRIT_PAUSE_MS = 450; // クリティカルの行の前に置く、ほんの少しの間（飛ばしたときは置かない）
const REPORT_CRIT_VIBRATE_MS = 30;
let reportTypingSkipBound = false;

function resetReportTyping() {
  clearTimeout(reportTyping.timer);
  reportTyping = { id: null, line: 0, ch: 0, done: true, timer: null };
}

function reportTypedCount(entry, index) {
  const total = Array.from(entry.text).length;
  if (reportTyping.done || index < reportTyping.line) return total;
  return index === reportTyping.line ? Math.min(total, reportTyping.ch) : 0;
}

function reportLogLineHtml(entry, typedCount) {
  const chars = Array.from(entry.text);
  const tagClass = REPORT_LINE_TAGS.includes(entry.tag) ? ` tag-${entry.tag}` : ""; // 行の種類（EX-157【2】）。無い行・知らない値は墨のまま
  return `<div class="log-line ${entry.kind}${tagClass}"><span class="typed">${escapeHtml(chars.slice(0, typedCount).join(""))}</span><span class="untyped">${escapeHtml(chars.slice(typedCount).join(""))}</span></div>`;
}

function paintReportLine(lineEl, entry, typedCount, typing) {
  const chars = Array.from(entry.text);
  lineEl.querySelector(".typed").textContent = chars.slice(0, typedCount).join("");
  lineEl.querySelector(".untyped").textContent = chars.slice(typedCount).join("");
  lineEl.classList.toggle("typing", typing);
}

function scheduleReportTyping() {
  clearTimeout(reportTyping.timer);
  if (!reportTyping.done) reportTyping.timer = setTimeout(stepReportTyping, REPORT_TYPE_STEP_MS);
}

function stepReportTyping() {
  const st = reportTyping;
  if (st.done || route !== "report" || st.id !== state.activeReportId) return; // 画面を離れたら止める
  const report = state.reports.find((r) => r.id === st.id);
  const lineEls = screenBodyEl.querySelectorAll(".paper-lines .log-line");
  if (!report || lineEls.length !== report.logs.length) { finishReportTyping(); return; }
  const entry = report.logs[st.line];
  const total = Array.from(entry.text).length;
  if (st.ch === 0 && entry.tag === "crit") vibrateShort(REPORT_CRIT_VIBRATE_MS); // クリティカルの行が出るとき（文字送りで出るときだけ）
  st.ch = Math.min(total, st.ch + REPORT_TYPE_CHARS);
  const finishedLine = st.ch >= total;
  paintReportLine(lineEls[st.line], entry, st.ch, !finishedLine);
  if (!finishedLine) {
    st.timer = setTimeout(stepReportTyping, REPORT_TYPE_STEP_MS);
    return;
  }
  st.line += 1;
  st.ch = 0;
  if (st.line >= report.logs.length) { finishReportTyping(); return; }
  st.timer = setTimeout(stepReportTyping, REPORT_TYPE_LINE_PAUSE_MS + (report.logs[st.line].tag === "crit" ? REPORT_TYPE_CRIT_PAUSE_MS : 0));
}

// 進みだけを「済み」にする（DOM には触れない。描画前に使う）
function finishReportTypingState() {
  clearTimeout(reportTyping.timer);
  reportTyping.done = true;
}

function finishReportTyping() {
  const st = reportTyping;
  clearTimeout(st.timer);
  st.done = true;
  const report = state.reports.find((r) => r.id === st.id);
  const lineEls = screenBodyEl.querySelectorAll(".paper-lines .log-line");
  if (report && lineEls.length === report.logs.length) {
    report.logs.forEach((entry, i) => paintReportLine(lineEls[i], entry, Array.from(entry.text).length, false));
  }
  const hint = document.getElementById("reportSkipHint");
  if (hint) hint.hidden = true;
  const stampBtn = document.getElementById("reportStampBtn");
  if (stampBtn) stampBtn.disabled = false;
}

function bindReportTypingSkip() {
  if (reportTypingSkipBound) return;
  reportTypingSkipBound = true;
  screenBodyEl.addEventListener("click", (event) => {
    if (route !== "report" || reportTyping.done) return;
    if (event.target.closest("button, a")) return;
    finishReportTyping();
  });
}

function renderResult(reportId) {
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) {
    setRoute("home");
    return;
  }
  const quest = getQuest(report.questId);
  const party = report.adventurerIds.map(getAdventurer).filter(Boolean).map(getDisplayName).join(" / ");
  const branch = report.hiddenTags?.branch;
  const safetyLine = branch === "lost" ? "全員帰還・隊商は戻らず"
    : branch === "great_wound" || branch === "fail" || branch === "bail" || branch === "partial_loss" || branch === "partial_elsie" ? "負傷者あり"
    : "全員無事に帰還";
  const growth = report.growth;
  const growthAdv = growth ? getAdventurer(growth.advId) : null;

  screenHost().innerHTML = `
    <section class="card">
      <div class="card-body">
        <div class="card-title">
          <div>
            <p class="eyebrow">Homecoming</p>
            <h3>${escapeHtml(report.title ?? quest?.title ?? "帰還報告")}</h3>
          </div>
          <span class="status-pill good">帰還</span>
        </div>
        <div class="kv">
          <span>${quest?.category === "生活" ? "作業結果" : "結果"}</span><strong>${escapeHtml(report.result)}</strong>
          <span>概況</span><strong>${escapeHtml(report.summary)}</strong>
          <span>編成</span><strong>${escapeHtml(party)}</strong>
          <span>安否</span><strong>${escapeHtml(safetyLine)}</strong>
          ${growthAdv ? `<span>成長</span><strong>${escapeHtml(getDisplayName(growthAdv))} が ${escapeHtml(GROWTH_STAT_LABELS[growth.statKey] ?? growth.statKey)} の経験を積んだ</strong>` : ""}
        </div>
        ${report.highlight ? `
        <div class="highlight-box">
          <p class="eyebrow">今回のハイライト</p>
          <p class="highlight-text">「${escapeHtml(report.highlight)}」</p>
        </div>` : ""}
        <div class="button-row" style="margin-top: 18px;">
          <button class="primary-button" onclick="openReport('${escapeJsArg(report.id)}')">報告書を読む</button>
          <button class="secondary-button" onclick="returnFromResult('${escapeJsArg(report.id)}')">ギルドへ戻る</button>
        </div>
      </div>
    </section>
  `;
}

// リザルトを見終えたら「今回の帰還」通知を消す（案B・体験版①）。報告書を読んだ場合は openReport 側で消える。
// ★ 同時遠征（2026-09-20・EX-138）：消すのは**その1件だけ**。残っていれば次の帰還をそのまま出す。
function returnFromResult(reportId) {
  dismissResultReportId(reportId ?? nextResultReportId());
  saveState();
  setRoute(nextResultReportId() ? "result" : "home");
}

function selectQuest(id) {
  // ★ 買い出しとそれ以外では枠の意味が違う（書き付け／持ち物）。行き来したら枠を空ける（2026-09-23・EX-144）
  if (isShoppingQuest(getQuest(selectedQuestId)) !== isShoppingQuest(getQuest(id))) selectedSharedItems = [];
  selectedQuestId = id;
  departRefusal = null;
  saveState();
  render();
}

function toggleAdventurer(id) {
  const adv = getAdventurer(id);
  if (!adv || adv.status !== "待機中") return;
  departRefusal = null;
  if (selectedAdventurerIds.includes(id)) {
    selectedAdventurerIds = selectedAdventurerIds.filter((advId) => advId !== id);
    trimSuppliesToParty(); // 抜けた人の記録票と、減った容量からはみ出した荷を落とす
  } else {
    if (selectedAdventurerIds.length >= MAX_PARTY_SIZE) return;
    selectedAdventurerIds = [...selectedAdventurerIds, id];
  }
  saveState();
  render();
}

// 共有の荷に1つ足す。★ 容量（メンバーのスロットの合計−記録票の数）を越えない。
//   通常の依頼は棚に残っている物だけ／買い出しは買える品（段で開いたもの）を書き付けに置く。
function addSharedItem(itemId) {
  const shopping = isShoppingQuest(getQuest(selectedQuestId));
  const item = getItem(itemId);
  if (!item || item.personal) return;
  if (selectedSharedItems.length >= suppliesCapacity(shopping)) return;
  if (shopping) {
    if (!shopItems().some((i) => i.id === itemId)) return;
  } else if (stockCount(itemId) - selectedItemCount(itemId) <= 0) {
    return;
  }
  selectedSharedItems = [...selectedSharedItems, itemId];
  saveState();
  render();
}

function removeSharedItem(index) {
  selectedSharedItems = selectedSharedItems.filter((_, i) => i !== index);
  saveState();
  render();
}

// 記録票を持たせる／外す。★ 持たせると、その人のスロットが1つ埋まる（共有の荷の容量が1減る）。
//   ⚠️ 共有の荷が容量いっぱいのときは持たせられない（荷を減らしてから）。黙って荷を落とさない。
function toggleObsSheet(advId) {
  if (selectedObsHolders.includes(advId)) {
    selectedObsHolders = selectedObsHolders.filter((id) => id !== advId);
  } else {
    if (!selectedAdventurerIds.includes(advId) || !canHoldObsSheet(getAdventurer(advId))) return;
    if (selectedSharedItems.length > suppliesCapacity(false) - 1) return;
    selectedObsHolders = [...selectedObsHolders, advId];
  }
  saveState();
  render();
}

function suppliesCapacity(shopping) {
  return partyItemCapacity(selectedAdventurerIds, shopping ? [] : selectedObsHolders);
}

// 編成が変わったら、抜けた人の記録票を外し、容量からはみ出した共有の荷を後ろから落とす
function trimSuppliesToParty(shopping = isShoppingQuest(getQuest(selectedQuestId))) {
  selectedObsHolders = selectedObsHolders.filter((id) => selectedAdventurerIds.includes(id));
  const cap = suppliesCapacity(shopping);
  if (selectedSharedItems.length > cap) selectedSharedItems = selectedSharedItems.slice(0, cap);
}

// 共有の荷を棚の数に合わせる（足りない分は後ろから落とす。買い出しの書き付けから切り替えた直後など）
function trimSharedItemsToStock() {
  const left = {};
  selectedSharedItems = selectedSharedItems.filter((itemId) => {
    if (getItem(itemId)?.personal) return false;
    if (left[itemId] == null) left[itemId] = stockCount(itemId);
    if (left[itemId] > 0) { left[itemId] -= 1; return true; }
    return false;
  });
}

function clearSelections() {
  departRefusal = null;
  selectedQuestId = null;
  selectedAdventurerIds = [];
  selectedSharedItems = [];
  selectedObsHolders = [];
  saveState();
  render();
}

function startExpedition() {
  if (!selectedQuestId || selectedAdventurerIds.length === 0) return;
  // ★ 同時遠征（2026-09-20・EX-138／EX-139 で本数の上限を撤去）。
  //   ★ 塞ぐのは**矛盾が出る2つだけ**。本数は縛らない（人数が実質の上限）。
  const quest = getQuest(selectedQuestId);
  if (!quest) return;
  if (state.gameOver) return;                                   // 運営不能：ギルドは畳まれている
  if (isQuestOnExpedition(selectedQuestId)) return;            // 裁定2：同じ依頼の二重出撃は禁止
  if (isChainQuest(quest) && chainSlotBusy()) return;          // 裁定b：チェーン系は同時1本まで
  // ★ **出発の直前に status を見直す**（2026-09-20・EX-138）。
  //   ⚠️ これまでガードは画面側（編成カードの `disabled`）だけで、`startExpedition` は見ていなかった。
  //     2本目を組む操作が正規の経路になった以上、**選び終えてから状態が変わる**ことがある。
  const partyNow = selectedAdventurerIds.map(getAdventurer);
  if (partyNow.some((adv) => !adv || adv.status !== "待機中")) {
    selectedAdventurerIds = selectedAdventurerIds.filter((id) => getAdventurer(id)?.status === "待機中");
    trimSuppliesToParty();
    saveState();
    render();
    return;
  }
  if (expeditionBlockedMessage(selectedAdventurerIds)) return;
  // 重症は本人が断る。編成では選べる（バッジで見えている）ので、断られるのは強行したときだけ。
  const refusal = departRefusalMessage(selectedAdventurerIds);
  if (refusal) {
    departRefusal = refusal;
    render();
    return;
  }
  departRefusal = null;
  // ★ 在庫（2026-09-23・EX-144）。買い出しは枠を**書き付け**として持っていく（棚から出さない）。
  //   それ以外は、棚に無い物を枠から落としてから出す（買い出しの枠から切り替えた直後など）。
  const shoppingTrip = isShoppingQuest(quest);
  trimSuppliesToParty(shoppingTrip);
  if (!shoppingTrip) trimSharedItemsToStock();
  // ★ 共有の荷を使い手ごとに振り分ける（2026-09-23・EX-144 裁定A）。**編成順＝選んだ順**（同点の決め手）。
  //   status を変える前に作る（使い手の規則は人の状態を見ないが、順序を確定させておく）。
  const departingParty = selectedAdventurerIds.map(getAdventurer).filter(Boolean);
  const plan = shoppingTrip ? null : planExpeditionSupplies(departingParty, quest, selectedSharedItems,
    selectedObsHolders.filter((id) => canHoldObsSheet(getAdventurer(id))));
  const obsHolders = plan ? plan.obsHolders : [];
  const itemMap = plan ? plan.itemMap : {};
  if (plan) selectedSharedItems = plan.shared;
  selectedAdventurerIds.forEach((id) => {
    const adv = getAdventurer(id);
    if (adv) adv.status = "遠征中";
  });
  const departCond = getCurrentConditions(quest);
  state.worldState.totalExpeditions += 1;
  const expedition = {
    id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, // ★ 同じ瞬間の2本で衝突しない
    questId: selectedQuestId,
    adventurerIds: [...selectedAdventurerIds],
    adventurerItemIds: itemMap,
    itemIds: getAllItemIds(itemMap),
    startTime: Date.now(),
    durationMs: getQuestDurationMs(quest),
    seed: Math.floor(Math.random() * 1000000),
    departTimeOfDay: departCond.timeOfDay,
    departWeather: departCond.weather,
    // ★ 「初回か」は**出発時に確定してデータへ書く**（2026-09-20・EX-138）。
    //   ⚠️ 帰還時に `state.reports` を見る形だと、**同じ依頼を2本同時に出したとき両方が初回になる**。
    //     例外は例外としてデータに書く（`outcomeOverride` と同じ流儀）。
    firstRunOfQuest: isFirstRunOfQuest(quest),
    // ★ エルシーがギルドにいるか（2026-09-21・EX-140【1】）。掃除の定型報告書が読む。
    //   ここは status を「遠征中」に変えた**あと**なので、この遠征に連れ出した回は false になる
    //   （その回は報告書側が「編成に入っている」で拾う）。
    elsieAtGuild: isElsieAtGuild(),
    // ★ Mock用の「フックを必ず引く」は出発時に確定して書く（切り替えても出発済みの遠征は動かない）
    mockForceHooks
  };
  // ★ アビリティは出発のときに確定して書く（EX-165 の追加）。持っていなければ鍵ごと書かない
  const abilityIds = partyAbilityIds(expedition.adventurerIds);
  if (abilityIds.length > 0) expedition.abilities = abilityIds;
  // ★ 帰り道（ロウ。EX-171【3】）：遠出の依頼なら所要時間を縮める（出発のときに確定。勝ち負けには触らない）
  const wayHome = wayHomeFor(quest, expedition.adventurerIds.map(getAdventurer).filter(Boolean), expedition);
  if (wayHome) expedition.durationMs = Math.round(expedition.durationMs * wayHome.scale);
  // ★ 遠征費は出発した瞬間に引く（2026-09-23・EX-144）。**同時遠征は1本ずつ引いて判定する**（細則4）
  //   ——出発の操作が1本ずつなので、ここで引けば自然にそうなる。
  expedition.fee = questFee(quest);
  if (shoppingTrip) {
    expedition.shoppingList = [...selectedSharedItems];
  } else {
    // ★ 棚から出すのは共有の荷だけ（記録票は棚に無い＝ギルドに無限にある）
    expedition.sharedItemIds = [...selectedSharedItems];
    expedition.obsSheetHolders = [...obsHolders];
    expedition.sharedItemIds.forEach((itemId) => addStock(itemId, -1));
    expedition.stockDrawn = true; // 棚から出した印。帰還時に戻すのはこれがある遠征だけ
  }
  moveMoney(-expedition.fee, questFeeLabel(quest), quest.title, expedition.id, quest.id);
  // ★ 救済は受けた（出発した）ときに1回減る（2026-11-12・EX-173）。手ぶらで戻っても戻さない
  if (quest.relief && state.debt) state.debt.reliefLeft = Math.max(0, reliefLeft() - 1);
  // ★ 割り込む出発も許す（細則3。「可能だが推奨しない行動は縛らない」）。出発した瞬間に借金の判定。
  settleNegativeMoney();
  state.expeditions = [...getExpeditions(), expedition];
  // ★ 遠征が0本→1本になった瞬間が、暦と行方不明の時計の起点（2026-09-20・EX-138）。
  //   2本目の出発では起点を動かさない（区間は続いている）。
  beginExpeditionSpan(expedition.startTime);
  // ★ 判明済みの行方不明の時計は、遠征が始まった時から進む（2026-08-18・EX-070）。
  state.adventurers.forEach((adv) => {
    const m = adv.missing;
    if (m && m.deadAt == null && m.revealedAt != null && m.anchorStart == null) m.anchorStart = expedition.startTime;
  });
  selectedQuestId = null;
  selectedAdventurerIds = [];
  selectedSharedItems = [];
  selectedObsHolders = [];
  restEnd(); // 送り出したら休みは終わる（P-054。saveState の前に畳む）
  saveState();
  // ★ エルシーの動き（P-030）：一行に入っていれば出発前に走る。入れずに出発したときは置いていかれてため息（エルシーがギルドにいるときだけ。roomElsieStartPending が見る）
  roomElsieQueue(expedition.adventurerIds.includes("adv_elsie") ? "depart" : "left");
  roomHourglassQueueFlip(); // 砂時計が返る（P-053）
  setRoute("home");
}

// Mock用：扉の音を待たずに1本だけ畳む（2026-09-20・EX-138 で遠征ごとに受けるようにした）。
function advanceTimeForMock(expeditionId) {
  const expedition = expeditionId ? getExpeditionById(expeditionId) : getExpeditions()[0];
  if (!expedition) return;
  // ★ 巻き戻すのは**実時間ぶん**（`durationMs / 倍率`）。2026-09-20・EX-138。
  //   ⚠️ `durationMs` をそのまま引くと、加速中は**完了時刻が過去に飛びすぎて**暦と
  //     行方不明の時計の区間が0になる（区間で数える形にしたので、ここが効くようになった）。
  expedition.startTime = Date.now() - expedition.durationMs / getDemoSpeed();
  saveState();
  checkExpeditionCompletion();
  if (nextResultReportId()) {
    setRoute("result");
  } else {
    render();
  }
}

// 帰還の行列の先頭（2026-09-20・EX-138）。★ 棚に無い id は捨てる（報告書が消えた場合の掃除）。
function nextResultReportId() {
  const queue = Array.isArray(state.activeResultReportIds) ? state.activeResultReportIds : [];
  const alive = queue.filter((id) => state.reports.some((report) => report.id === id));
  if (alive.length !== queue.length) state.activeResultReportIds = alive;
  return alive[0] ?? null;
}

function dismissResultReportId(id) {
  if (!Array.isArray(state.activeResultReportIds)) return;
  state.activeResultReportIds = state.activeResultReportIds.filter((item) => item !== id);
}

function openReport(id) {
  const report = state.reports.find((item) => item.id === id);
  if (!report) return;
  if (!report.opened) {
    roomElsieQueue("greet"); // 帰還の報告を初めて読んだ：ホームに戻ったとき、エルシーが出迎える（P-030）
    restArmed = true;        // 休みの用意（P-054）：読み終えてホームに戻ったとき、ほかに遠征が出ていなければ休みが始まる
  }
  report.opened = true;
  // ★ 報告書を開いた＝行方不明が判明した（2026-08-18・EX-070。名簿で見たときと同じ扱い）。
  (report.hiddenTags?.missingIds ?? []).forEach((advId) => revealMissing(getAdventurer(advId)));
  if (!report.applied) {
    applyReport(report);
    report.applied = true;
  }
  dismissResultReportId(id); // 帰還通知を消化（案B。行列から1件だけ外す）
  state.activeReportId = id;
  saveState();
  setRoute("report");
}

function applyReport(report) {
  report.adventurerIds.forEach((id) => {
    const adv = getAdventurer(id);
    if (!adv) return;
    const line = report.adventurerHistoryLines?.[id] ?? report.historyLine;
    adv.history.unshift(line);
  });

  state.worldState.totalReportsOpened += 1;
  state.worldState.recordDensity += 1;
  state.worldState.attachmentScore += report.adventurerIds.length;
  // TODO: anomalyPressure はここで増やす（コアコンセプト10-4「記録の精度が反ミーム影響度に効く」の受け皿）

  // 観察記録票メモを時系列アーカイブに保存（1報告書につき1回のみ）
  if (report.observationNotes && report.observationNotes.notes && report.observationNotes.notes.length > 0) {
    if (!state.reportMemos) state.reportMemos = [];
    const alreadyAdded = state.reportMemos.some((m) => m.reportId === report.id);
    if (!alreadyAdded) {
      const quest = getQuest(report.questId);
      report.observationNotes.notes.forEach((note) => {
        state.reportMemos.push({
          id: `memo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          reportId: report.id,
          createdAt: report.createdAt ?? new Date().toISOString(),
          questId: report.questId,
          questTitle: quest?.title ?? report.questId,
          targetName: report.observationNotes.target,
          adventurerId: note.adventurerId,
          adventurerName: note.name,
          text: note.text
        });
      });
    }
  }
}

function editAdventurer(id) {
  editingAdventurerId = id;
  renderAdventurers();
}

function saveAdventurerMemo(id) {
  const adv = getAdventurer(id);
  if (!adv) return;
  const typed = document.getElementById("nicknameInput").value.trim();
  // ★ 入力欄でも止めているが、念のためここでも切る（EX-165）。打ち直さずに保存した古い長いあだ名は、そのまま残す
  const nextNickname = typed === (adv.nickname ?? "") ? typed : [...typed].slice(0, NICKNAME_MAX).join("");
  const nextMemo = document.getElementById("memoInput").value.trim();
  if (nextNickname !== adv.nickname && nextNickname) state.worldState.attachmentScore += 2;
  if (nextMemo !== adv.memo && nextMemo) {
    state.worldState.attachmentScore += 2;
    state.worldState.recordDensity += 1;
  }
  adv.nickname = nextNickname;
  adv.memo = nextMemo;
  saveState();
  renderAdventurers();
}

function toggleFavorite(id) {
  const adv = getAdventurer(id);
  if (!adv) return;
  adv.favorite = !adv.favorite;
  if (adv.favorite) state.worldState.attachmentScore += 2;
  saveState();
  renderAdventurers();
}

function makeRng(seed) {
  let value = (seed || 1) % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function pickOne(list, rng) {
  if (!list || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)];
}

function clampTension(value) {
  return Math.min(100, Math.max(0, value));
}

function computeTensionValue(quest, rng) {
  const base = quest.tensionBase ?? 50;
  const range = quest.tensionRange ?? 0;
  return clampTension(base + Math.floor(rng() * (range + 1)));
}

function tensionToLevel(value) {
  if (value < 20) return 1;
  if (value < 40) return 2;
  if (value < 60) return 3;
  if (value < 80) return 4;
  return 5;
}

function candidateText(entry) {
  return typeof entry === "string" ? entry : entry.text;
}

function tensionCandidateInRange(entry, tensionValue) {
  if (typeof entry === "string") return true;
  const min = entry.minTension ?? 0;
  const max = entry.maxTension ?? 100;
  return tensionValue >= min && tensionValue <= max;
}

// ── 出発時の条件で文の候補を絞る（2026-11-02・EX-172）──────────────────────────
// 候補に次の条件を書くと、合わない回にはその文を出さない（minTension／maxTension と同じ考え方）。
//   times    … 出発の時刻（["朝", "昼", "夕方", "夜"] のうち、出してよいもの）
//   weathers … 出発の天気（["晴れ", "曇り", "小雨", "風が強い", "霧"] のうち、出してよいもの）
//   reach    … 依頼の距離（"近場" か "遠出"。場所のタグ masterPlaces を引く）
//   例：{ text: "朝の光が差す中、…", times: ["朝"] }
// 条件を書いていない文（ただの文字列も）は、今までどおりいつでも出る。
// ★ なぜ：報告書の頭に「出発時：夜 / 霧」と出ているのに、本文が「朝の光」「小雨で」と書くと、報告書が嘘をつく。
function departFilterOf(quest, departConditions) {
  return {
    timeOfDay: departConditions?.timeOfDay ?? null,
    weather: departConditions?.weather ?? null,
    reach: questReach(quest)
  };
}

// その文が、今回の出発時の条件に合うか。条件が分からない回（古いセーブなど）は絞らない
function candidateFitsDepart(entry, depart) {
  if (!depart || typeof entry === "string" || entry == null) return true;
  if (entry.times && depart.timeOfDay && !entry.times.includes(depart.timeOfDay)) return false;
  if (entry.weathers && depart.weather && !entry.weathers.includes(depart.weather)) return false;
  if (entry.reach && depart.reach && entry.reach !== depart.reach) return false;
  return true;
}

// 候補から1つ選ぶ（出発時の条件つき）。
// ★ 乱数は必ず1回だけ引く（引く回数が変わると、そのあとの結末や行数まで動いてしまうため）。
//   1. 引いた文が条件に合えば、そのまま使う（＝食い違いの無い回は、今までと1字も変わらない）
//   2. 合わなければ、条件に合う文の中から、同じ乱数で選び直す
//   3. 合う文が1つも無いときだけ、fallback: true の文（代わりの文）から選ぶ。
//      代わりの文はふだんの抽選に入れない（入れると候補の数が変わり、食い違いの無い回の文まで動くため）
function pickFittingCandidate(list, depart, rng) {
  if (!list || list.length === 0) return null;
  const usual = list.filter((entry) => !entry?.fallback);
  const roll = rng();
  const first = usual[Math.floor(roll * usual.length)];
  if (candidateFitsDepart(first, depart)) return first;
  const fitting = usual.filter((entry) => candidateFitsDepart(entry, depart));
  const pool = fitting.length > 0
    ? fitting
    : list.filter((entry) => entry?.fallback && candidateFitsDepart(entry, depart));
  // 合う文が無いときは行を消さず、引いた文を出す。★ ただし食い違う文が出ているので、警告を残す
  //   （試験 depart-filter.spec.js が全依頼×時刻4×天気5で、ここに来る組が0件であることを確かめる）
  if (pool.length === 0) {
    console.warn(`出発時の条件に合う文がありません（${depart.timeOfDay} / ${depart.weather} / ${depart.reach}）：${candidateText(first)}`);
    return first;
  }
  return pool[Math.floor(roll * pool.length)];
}

// pickOne の代わりに使う（出発時の条件つき）。文を返す
function pickDepartOne(list, depart, rng) {
  const entry = pickFittingCandidate(list, depart, rng);
  return entry == null ? null : candidateText(entry);
}

// 乱数を引かずに、上から見て条件に合う最初の文を返す（結末文など、もともと1つに決まっている文で使う）
function firstFittingText(list, depart) {
  const entry = list.find((candidate) => candidateFitsDepart(candidate, depart)) ?? list[list.length - 1];
  return entry == null ? null : candidateText(entry);
}

// depart（出発時の条件）は任意。渡すと、条件に合わない文を候補から外す（EX-172）
function pickTensionOne(candidates, tensionValue, rng, depart = null) {
  if (!candidates || candidates.length === 0) return null;
  const pool = candidates.filter((entry) => tensionCandidateInRange(entry, tensionValue));
  const entry = pickFittingCandidate(pool.length > 0 ? pool : candidates, depart, rng);
  return entry ? candidateText(entry) : null;
}

function pickTensionLines(candidates, tensionValue, rng) {
  if (!candidates || candidates.length === 0) return null;
  const pool = candidates.filter((entry) => tensionCandidateInRange(entry, tensionValue));
  const entry = pickOne(pool.length > 0 ? pool : candidates, rng);
  if (!entry) return null;
  if (Array.isArray(entry)) return entry;
  if (entry.lines) return entry.lines;
  return [candidateText(entry)];
}

function pickMany(list, count, rng) {
  const pool = [...list];
  const picked = [];
  while (pool.length > 0 && picked.length < count) {
    picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return picked;
}

function hasPartyTrait(party, key, value) {
  return party.some((adv) => adv[key] === value);
}

function findByTrait(party, key, value) {
  const humans = humanMembers(party);
  const pool = humans.length > 0 ? humans : party;
  return pool.find((adv) => adv[key] === value) ?? pool[0];
}

function formatNames(party) {
  return party.map(getDisplayName).join("、");
}

// depart＝出発時の条件（EX-172）。「朝の光」の文は朝に出た回だけ
function generateWeatherLog(quest, party, weather, rng, depart = null) {
  const humans = humanMembers(party);
  const soloOnly = isSoloHumanParty(party);
  const companion = isCompanionParty(party);
  const group = partySubject(party);
  const leader = getDisplayName(pickOne(humans.length > 0 ? humans : party, rng));
  const careful = findByTrait(party, "personality", "慎重");
  const caregiver = findByTrait(party, "personality", "世話焼き");
  const brave = findByTrait(party, "personality", "豪胆");

  if (soloOnly) {
    const table = {
      晴れ: [
        { text: `朝の光が差す中、${leader}は出発前に装備をもう一度確かめ、足取り軽く歩き始めた。`, times: ["朝"] },
        // ★ 「視界が広く、遠くまで見渡し」は夜には成り立たないので、夜は下の代わりの文にする（EX-172）
        { text: `空はよく晴れていた。視界が広く、${leader}は遠くまで見渡しながら一人で進んだ。`, times: ["朝", "昼", "夕方"] },
        { text: `空はよく晴れ、星が出ていた。${leader}は足元を確かめながら歩いた。`, times: ["夜"], fallback: true }
      ],
      曇り: [
        `曇り空の下、${leader}は荷物を確かめてから歩き出した。天候が崩れる前に戻れるよう、足を止めずに進んだ。`,
        // ★ 「灰色の空」は夜には見えないので、朝・昼・夕方だけ（通読係の指摘・EX-172）
        { text: `灰色の空が広がっていた。${leader}は「雨にはならないはず」と呟きながら、荷造りを確かめてから歩き始めた。`, times: ["朝", "昼", "夕方"] }
      ],
      小雨: [
        `小雨の中、${leader}は外套の襟を立てて進んだ。紙の依頼書は湿りやすく、何度も手元を確認した。`,
        `細い雨が降り続いていた。${leader}は濡れやすいものを荷物の内側へ移し直した。`
      ],
      風が強い: [
        `風が強く、依頼書の端が何度も跳ねた。${leader}は荷紐を結び直し、風を避けるように低い道を選んだ。`,
        `道には乾いた葉が舞っていた。${leader}は顔を伏せながら、黙って歩き続けた。`
      ],
      霧: [
        `道には薄い霧がかかっていた。${leader}は足跡と轍を見比べ、急がずに進むことを選んだ。`,
        `霧で視界が悪い。${leader}は立ち止まって耳を澄ませ、足元を確かめてから歩き続けた。`
      ]
    };
    return pickDepartOne(table[weather] ?? table["晴れ"], depart, rng);
  }

  if (companion) {
    const table = {
      晴れ: [
        { text: `朝の光が差す中、${leader}は装備を確かめてから歩き始め、その足元をエルシーが小走りに追った。`, times: ["朝"] },
        { text: `空はよく晴れていた。${leader}は遠くまで見渡し、エルシーは足元から先を睨みながら進んだ。`, times: ["朝", "昼", "夕方"] },
        { text: `空はよく晴れ、星が出ていた。${leader}は足元を確かめながら歩き、エルシーはすぐ横を進んだ。`, times: ["夜"], fallback: true }
      ],
      曇り: [
        `曇り空の下、${leader}は荷造りを確かめ、エルシーも落ち着かずに匂いを嗅いでいた。`,
        { text: `灰色の空が広がっていた。${leader}は「雨にはならないはず」と呟きながら、足取りを整えて歩き始めた。`, times: ["朝", "昼", "夕方"] }
      ],
      小雨: [
        `小雨の中、${leader}は外套の襟を立てて進んだ。紙の依頼書は湿りやすく、エルシーは濡れた毛を何度も振るった。`,
        `細い雨が降り続いていた。${leader}は濡れやすいものを荷物の内側へ移し、エルシーは外套の裾の陰に入った。`
      ],
      風が強い: [
        `風が強く、依頼書の端が何度も跳ねた。${leader}は荷紐を結び直し、エルシーに寄る低い道を選んだ。`,
        `道には乾いた葉が舞っていた。${leader}は顔を伏せ、エルシーは足元を小走りに進んだ。`
      ],
      霧: [
        `道には薄い霧がかかっていた。${leader}は足跡と轍を見比べ、エルシーは立ち止まって耳を立てた。`,
        `霧で視界が悪い。${leader}は足元を確かめてから歩き続け、エルシーは背中に寄り添うように進んだ。`
      ]
    };
    return pickDepartOne(table[weather] ?? table["晴れ"], depart, rng);
  }

  const table = {
    晴れ: [
      { text: `朝の光が差す中、一行の足取りは軽く、${leader}は出発前に装備をもう一度確かめた。`, times: ["朝"] },
      { text: `空はよく晴れていた。視界が広く、${getDisplayName(careful)}は遠くまで見渡しながら進んだ。`, times: ["朝", "昼", "夕方"] },
      { text: `空はよく晴れ、星が出ていた。${getDisplayName(careful)}が足元を確かめながら先を歩いた。`, times: ["夜"], fallback: true }
    ],
    曇り: [
      `曇り空の下、${getDisplayName(careful)}は「雨になるかもしれない」と呟き、荷造りを確かめ直した。`,
      { text: `灰色の空が広がっていたが、風はなかった。${leader}は出発前に荷物の重さを確かめ、足取りを整えた。`, times: ["朝", "昼", "夕方"] }
    ],
    小雨: [
      `小雨の中、一行は濡れた道を足早に進んだ。紙の依頼書は湿りやすく、${getDisplayName(careful)}が何度も手元を確認した。`,
      `細い雨が降り続いていた。${getDisplayName(caregiver)}は仲間の荷物に布をかけ、濡れやすいものを内側へ移した。`
    ],
    風が強い: [
      `風が強く、依頼書の端が何度も跳ねた。${leader}は荷紐を結び直し、一行は風を避けるように低い道を選んだ。`,
      `道には乾いた葉が舞っていた。${getDisplayName(brave)}は笑っていたが、声は風に流されてほとんど聞こえなかった。`
    ],
    霧: [
      `道には薄い霧がかかっていた。${getDisplayName(careful)}は足跡と轍を見比べ、急がずに進むことを選んだ。`,
      `霧で視界が悪い。${getDisplayName(brave)}は先に進もうとしたが、仲間の声を聞いて歩幅を落とした。`
    ]
  };
  return pickDepartOne(table[weather] ?? table["晴れ"], depart, rng);
}

const questEventPools = {
  quest_letter: {
    roadEvents: ["ぬかるみ", "古い道標", "商人とのすれ違い", "封蝋の確認", "宛先の聞き込み", "犬の遠吠え"]
  },
  quest_herb: {
    roadEvents: ["湿った足跡", "倒木", "森喰い兎", "薬草袋の破れ", "泥被り茸の群生", "休憩地点"]
  },
  quest_signpost: {
    roadEvents: ["道標の傾き", "苔に隠れた文字", "旧道の分岐", "壊れた橋", "通行人の証言", "根元のゆるみ"]
  },
  // ★ 調査ジャンルの1件目（2026-09-15・EX-106）。⚠️ **未登録だと汎用フローが落ちて報告書が作れない。**
  //   ★ 名前だけ流用しても文は要る（未登録の名前は「〜について、短い確認を行った。」1行に落ちる）。
  quest_unknown_grass: {
    roadEvents: ["湿った足跡", "窪地の入口", "苔の色の違い", "倒木", "土の匂い", "群れの縁"]
  },
  quest_church_patrol: {
    roadEvents: ["柵の緩み", "鐘楼の確認", "墓地の灯り", "巡礼路の草", "礼拝堂の気配", "裏手の林"]
  }
};

const lifeQuestEventPools = {
  quest_wedding_support: {
    workEvents: ["長椅子の設営", "厨房の手伝い", "酒樽の運搬", "招待客の案内", "迷子対応", "夜間の見回り", "飾り紐の受け渡し"],
    // 書く順（式の前の支度 → 客が来てから → 夜）。★ workEvents の並びは変えない（変えると選ばれる工程が変わる）
    order: ["長椅子の設営", "飾り紐の受け渡し", "厨房の手伝い", "酒樽の運搬", "招待客の案内", "迷子対応", "夜間の見回り"]
  },
  quest_old_house_cleanup: {
    workEvents: ["壊れた家具の撤去", "床板の確認", "古い手紙の整理", "生活用品の確認", "近所の聞き取り", "茶器の梱包", "部屋割りの確認"]
  },
  // ★ 最初のクエスト（2026-08-05・EX-053）。工程は2つだけで、樽を担ぐ工程は別に1行出す。
  quest_tavern_errand: {
    workEvents: ["注文の伝達", "樽の受け取り", "台車の借り受け", "裏口までの搬入"],
    // ★ 手順に順番がある（用件を伝える→樽を受け取る→台車を借りる→裏口へ運び込む）。
    //   order：工程の行を書く順（選ぶ乱数は変えず、書く順だけを並べ替える）。
    //   arrivalStep：運び終えたときの工程。樽を担ぐ行・工程エンジンの行のあとに書く。
    //   ★ なぜ：選んだ順のまま書くと「用件を伝える前に樽が出る」「樽を受け取る前に裏口を通る」になっていた（EX-172【4】）
    order: ["注文の伝達", "樽の受け取り", "台車の借り受け", "裏口までの搬入"],
    arrivalStep: "裏口までの搬入"
  }
};

// ★ options.porridge：冬越えの粥が効いた回（EX-165 の追加）。休憩の行で「温かいものはない」と書かない
function roadEventText(quest, eventName, party, itemIds, rng, options = {}) {
  const humans = humanMembers(party);
  const soloAdv = humans[0] ?? party[0];
  const solo = isSoloHumanParty(party);
  const soloStyle = usesSoloHumanStyle(party);
  const group = partyGroupLabel(party);
  const scout = findByTrait(party, "job", "斥候");
  const herbalist = findByTrait(party, "job", "薬草師");
  const warrior = findByTrait(party, "job", "戦士");
  const post = findByTrait(party, "background", "郵便配達人");
  const has = (id) => itemIds.includes(id);
  const name = (adv) => getDisplayName(adv);
  // 2つ目の主語が前の主語と同じ人のときは省く（「ミナが枝を払い、ミナが探した」→「ミナが枝を払い、探した」。別の人のときは名前を出す）
  const sameOrName = (next, prev) => (next === prev ? "" : `${name(next)}が`);
  // 封蝋で「止めた側」。触ろうとした側（warrior）と同じ人にならないようにする（2026-10-21）。他にいなければ null（ひとり向けの文にする）
  const stopper = scout !== warrior ? scout : humans.find((adv) => adv !== warrior) ?? null;

  const generic = {
    ぬかるみ: [
      `ぬかるんだ坂道で${name(warrior)}が足を滑らせた。すぐに立ち上がったが、荷物の底には泥がついた。`,
      `${name(scout)}は泥に残った足跡を見て、同じ道を通った者がいると判断した。`
    ],
    古い道標: [
      `道の脇に古い道標が立っていた。文字は薄いが、まだ読める。${has("item_map") ? "古地図と照合すると、少しだけ表記が古いことが分かった。" : solo ? `${name(soloAdv)}は目印だけを報告書に写し取った。` : `${group}は目印だけを報告書に写し取った。`}`,
      `${name(scout)}は道標の根元を調べ、最近誰かが土を踏み固めた跡を見つけた。`
    ],
    商人とのすれ違い: [
      // ★ 「夕方には戻る」は、まだ夕方になっていない回（朝・昼に出た回）だけ（EX-172）
      { text: `途中で荷車を引く商人とすれ違った。商人は「その先の家なら、夕方には戻るはずだ」と教えてくれた。`, times: ["朝", "昼"] },
      `商人は手紙の宛名を見ても首をかしげたが、古い屋号だけは聞き覚えがあると言った。`
    ],
    封蝋の確認: [
      `${name(post)}は封蝋に触れず、光にかざして割れがないことだけを確認した。昔の癖が出たらしい。`,
      soloStyle || !stopper
        ? `${name(warrior)}は封蝋を確認しようとして、思いとどまった。光にかざして状態を見るだけにした。`
        : `封蝋は古いが、まだ保たれていた。${name(warrior)}は不用意に触ろうとして、${name(stopper)}に止められた。`
    ],
    宛先の聞き込み: [
      `宛先の家はすぐには見つからなかった。${name(scout)}は井戸端で聞き込みを行い、古い表札の場所を聞き出した。`,
      `${name(post)}は家の並びを見て、表通りより裏道に残っている家だと判断した。`
    ],
    犬の遠吠え: [
      `遠くで犬が吠えた。危険はなかったが、${solo ? name(soloAdv) : partySubject(party)}は少し歩く速度を上げた。`,
      `${name(warrior)}は得物に手を置いたが、吠え声はすぐに遠ざかった。`
    ],
    湿った足跡: [
      soloStyle
        ? `${name(scout)}は湿った足跡を見つけ、荷物を手元に引き寄せて周囲を確認した。小型の獣が近くを通った可能性がある。`
        : `${name(scout)}は湿った足跡を見つけ、荷物を一か所にまとめるよう合図した。小型の獣が近くを通った可能性がある。`,
      `泥の上に小さな足跡が残っていた。${name(herbalist)}は薬草袋の口を固く結び直した。`
    ],
    倒木: [
      soloStyle
        ? `倒木が道をふさいでいた。${name(warrior)}が枝を払い、自分で安全な迂回路を確かめた。`
        : `倒木が道をふさいでいた。${name(warrior)}が枝を払い、${sameOrName(scout, warrior)}安全な迂回路を探した。`,
      // ★ 見慣れない草で触れないことにした回（採取見送り）は採らない（2026-11-11・作者の返事 EX172-Q3）。候補の数は同じ
      options.result === "採取見送り"
        ? `古い倒木の裏側に、泥被り茸がいくつか生えていた。${name(herbalist)}は採らずに、生えている場所だけを書き留めた。`
        : `古い倒木の裏側に、泥被り茸がいくつか生えていた。${name(herbalist)}は無理に引き抜かず、根元の土ごと採取した。`
    ],
    森喰い兎: [
      `森喰い兎が薬草袋に飛びついた。${name(scout)}は短弓で牽制し、距離を取らせた。`,
      `草むらが揺れ、小さな影が荷袋へ走った。${name(warrior)}が足音で追い払い、袋の破れは最小限で済んだ。`
    ],
    薬草袋の破れ: [
      `薬草袋の縫い目が裂けかけていた。${has("item_bandage") ? "支給された包帯を荷紐の補修に使い、採集物を失わずに済んだ。" : solo ? `${name(soloAdv)}は外套の紐で応急処置をしたが、少量の葉を失った。` : `${group}は外套の紐で応急処置をしたが、少量の葉を失った。`}`,
      `${name(herbalist)}は袋の中身を並べ直し、香りの強い薬草を内側へ移した。`
    ],
    泥被り茸の群生: [
      `倒木の陰に泥被り茸が群生していた。${name(herbalist)}は香りの強い個体だけを選び、採り過ぎないよう数を控えた。`,
      `泥をかぶった茸ほど香りが強い。${name(herbalist)}はその違いを報告書の余白に書き残した。`
    ],
    休憩地点: [
      `${has("item_pot") ? `${name(herbalist)}は携帯鍋で薄いスープを作った。${soloStyle ? "温かさが足取りを少し軽くした。" : `${name(warrior)}は文句を言いながらも、最後まで飲み干した。`}` : soloStyle ? `${name(soloAdv)}は倒木のそばで短い休憩を取った。靴紐を結び直し、また歩き始めた。` : (options.porridge ? `${group}は倒木のそばで短い休憩を取った。靴紐を結び直す余裕はあった。` : `${group}は倒木のそばで短い休憩を取った。温かいものはないが、靴紐を結び直す余裕はあった。`)}`,
      `休憩中、${name(scout)}は森の音が途切れる場所を記録した。採集路としては使えそうだ。`
    ],
    道標の傾き: [
      soloStyle
        ? `道標は片側へ傾いていた。${name(warrior)}は支えながら、反対の手で根元の土を確認した。`
        : `道標は片側へ傾いていた。${name(warrior)}が支え、${sameOrName(scout, warrior)}根元の土を確認した。`,
      `傾いた道標は、近づいてみるとまだ読めた。文字の向きだけが少し怪しい。`
    ],
    苔に隠れた文字: [
      `苔に隠れた文字を、${name(scout)}が指先で慎重に落とした。地名はかろうじて読めた。`,
      soloStyle
        ? `文字の一部は苔で見えない。${name(warrior)}は強くこすろうとしたが、木が崩れそうなため思いとどまった。`
        : `文字の一部は苔で見えない。${name(warrior)}は強くこすろうとしたが、木が崩れそうだったため止められた。`
    ],
    旧道の分岐: [
      `${has("item_map") ? `古地図には、現在使われていない旧道の線が残っていた。${solo ? `${name(soloAdv)}は分岐を確認し、報告書に照合結果を残した。` : `${group}は分岐を確認し、報告書に照合結果を残した。`}` : `旧道らしき分岐があったが、手元の記録だけでは照合しきれなかった。次回は古地図が必要。`}`,
      `分岐の先は草に覆われていた。通行量は少ないが、完全に途絶えているわけではない。`
    ],
    壊れた橋: [
      soloStyle
        ? `小さな橋の板が一枚抜けていた。${name(warrior)}は端を踏みしめ、安全に渡れることを確かめてから渡った。`
        : `小さな橋の板が一枚抜けていた。${name(warrior)}が先に渡り、他の者の足場を確かめた。`,
      `橋は渡れたが、荷車には危ない。報告書には「徒歩なら可、荷運びは不可」と記録された。`
    ],
    通行人の証言: [
      `通行人は「最近、道標を直そうとした者がいた」と話した。名前までは分からない。`,
      `旅人から、雨の日だけ旧道を使う者がいると聞いた。理由はまだ分からない。`
    ],
    // ★ 調査ジャンルの1件目（2026-09-15・EX-106）。「湿った足跡」「倒木」は既存の文を流用する。
    //   ★ 文面は 2026-09-15・EX-108 でチャット側が本置き。
    窪地の入口: [
      `窪地の入口は、外より二歩ぶん暗かった。空気が止まっている。`,
      `足を踏み入れると、靴底が音を立てなくなった。土が柔らかい。`
    ],
    苔の色の違い: [
      `岩の苔が、片側だけ色を失っていた。境目はまっすぐではない。`,
      `色の抜けた苔を指で押すと、乾いた粉のようにこぼれた。`
    ],
    土の匂い: [
      `土の匂いが、途中から変わった。湿ったものではなく、粉っぽい。`,
      `${solo ? `${name(soloAdv)}は` : `${group}は`}匂いのことを二度書き留めた。うまく言葉にできていない。`
    ],
    群れの縁: [
      `草は一箇所にまとまって生えていた。縁のところで、ふつりと途切れている。`,
      `群れの縁を辿ると、輪のような形になっていた。誰かが植えたようにも見える。`
    ],
    根元のゆるみ: [
      `道標の根元は雨でゆるんでいた。${has("item_bandage") ? "包帯を仮の固定具として巻き、石を積んで補強した。" : solo ? `${name(soloAdv)}は石を積んで応急処置をした。` : `${group}は石を積んで応急処置をした。`}`,
      `${name(scout)}は根元の土を触り、次の雨でまた傾く可能性が高いと判断した。`
    ]
  };
  // ★ 出発時の条件に合わない文は外す（EX-172。options.depart が無ければ今までどおり）
  return pickDepartOne(generic[eventName] ?? [`${eventName}について、短い確認を行った。`], options.depart ?? null, rng);
}

// depart＝出発時の条件（EX-172）。合わない文は候補から外す
function workEventText(quest, eventName, party, itemIds, rng, depart = null) {
  const solo = isSoloHumanParty(party);
  const hasPost = humanMembers(party).some((a) => a.background === "郵便配達人");
  const caregiver = findByTrait(party, "personality", "世話焼き");
  const brave = findByTrait(party, "personality", "豪胆");
  const careful = findByTrait(party, "personality", "慎重");
  const post = findByTrait(party, "background", "郵便配達人");
  const guard = findByTrait(party, "background", "宿場の用心棒");
  const herbalist = findByTrait(party, "job", "薬草師");
  const name = (adv) => getDisplayName(adv);

  // ★ 最初のクエスト（2026-08-05・EX-053）。酒場は画面外の場所として、ログと会話の中にだけ出す。
  const tavernEvents = {
    注文の伝達: [
      `酒場の主人に用件を伝えた。「ああ、聞いてるよ。新しい記録員さんの分だろう」と、すぐに奥へ引っ込んだ。`,
      `${solo ? name(humanMembers(party)[0] ?? party[0]) : name(caregiver)}が用件を伝えると、主人は手を拭きながら「今日中でいいのかい」と聞き返した。`
    ],
    樽の受け取り: [
      `奥から出てきた樽は、思ったより小ぶりだった。主人が栓の締まりを一度確かめてから渡してきた。`,
      `主人は樽を土間まで転がしてきて、「これで足りるだろう」と言った。`
    ],
    台車の借り受け: [
      `酒場の台車を借りた。車輪が片方だけ鳴るので、道の段差でいちいち止まることになった。`,
      `台車は貸してもらえたが、返しに来る約束をひとつ追加で背負うことになった。`
    ],
    裏口までの搬入: [
      `ギルドの裏口は狭く、樽を横向きにしないと通らなかった。`,
      // 受付の脇へ置くのは結末の行のあと（工程の行は受け取りより前に出る。EX-169）
      `ギルドの裏口の段差を、先に確かめておいた。`
    ]
  };

  const weddingEvents = {
    長椅子の設営: [
      `${name(brave)}が長椅子を二脚まとめて担いで会場へ運んだ。通路をふさがない位置に置いてから、「まだあるか」と聞いた。`,
      `${name(careful)}は長椅子の向きと間隔を細かく調整した。年配の方が通りやすいよう、通路の幅も確かめていた。`
    ],
    厨房の手伝い: [
      `${name(caregiver)}は厨房で盛り付けと配膳の手伝いをした。料理人の手元を見てから動くので、邪魔にならずに済んでいた。`,
      `${name(herbalist)}は厨房の薬草束を見て、料理人に使い方を伝えた。「その葉は香り付けです」と一言言うと、温かく礼を言われた。`
    ],
    酒樽の運搬: [
      `${name(brave)}が重い酒樽を肩に担いで運んだ。「転がすより早い」と言いながら、先に着いていた。`,
      `酒樽の運搬は段差のある場所だけ気をつけた。${name(careful)}が傾きを確かめながら進んだおかげで、一滴もこぼれなかった。`
    ],
    招待客の案内: [
      hasPost
        ? `${name(post)}は席割りを一度見ただけで頭に入れ、招待客を迷わず席まで案内した。昔の仕事が自然に出ていた。`
        : `${name(careful)}は席次の札を一枚ずつ確かめながら、招待客を丁寧に席まで案内した。`,
      `${name(caregiver)}は年配の客に丁寧に声をかけ、細い廊下を一緒に歩いて席まで案内した。途中で少し話した。`
    ],
    迷子対応: [
      `子どもが席を離れて迷子になった。${name(caregiver)}がすぐに気づき、泣き出す前に見つけた。子どもは笑って親の元へ戻った。`,
      hasPost
        ? `迷子の子どもが「大きな木のそば」と言った。${name(post)}はその一言をもとに親を探し、すぐに見つけた。昔の癖だ。`
        : `${name(brave)}は迷子の子どもを抱き上げ、依頼人に声をかけて親のいる席まで連れて行った。子どもは泣かなかった。`
    ],
    夜間の見回り: [
      `${name(guard)}は会場の裏口と入口を順番に確認した。宿場仕事そのままの動きで、静かに一回りを済ませた。`,
      // ★ 「夜の見回り中」は夕方・夜に出た回だけ（朝・昼に出た回に出すと、出発時の時刻と食い違う。EX-172）
      { text: `夜の見回り中、${name(brave)}は外の縁台で眠りかけていた年配の客を見つけた。声をかけ、中の席へ案内した。`, times: ["夕方", "夜"] }
    ],
    飾り紐の受け渡し: [
      `飾り紐を花嫁の控え室まで届けた。${name(caregiver)}は袋を開けず、そっと両手で渡した。受け取った人が小さく頭を下げた。`,
      `${name(careful)}は飾り紐が折れないよう平らにして運んだ。渡した時、受け取った人がほっとした顔をした。`
    ]
  };

  const cleanupEvents = {
    壊れた家具の撤去: [
      `${name(brave)}が壊れた椅子と棚を中庭へ出した。まだ使えるものだけ脇に寄せ、あとは積み上げた。`,
      `古い戸棚は思ったより重かった。${name(careful)}が引き出しを抜いてから動かすよう提案し、作業が楽になった。`
    ],
    床板の確認: [
      `${name(careful)}は床板を一枚ずつ踏んで、軋む場所を報告書に記録した。危険な箇所には印をつけた。`,
      // ひとり（と犬）の編成では「他の者」がいない（EX-169）
      usesSoloHumanStyle(party)
        ? `床板の下が空洞になっている場所があった。${name(brave)}は先に踏んで確かめ、安全な場所だけを歩いた。`
        : `床板の下が空洞になっている場所があった。${name(brave)}が先に踏んで確かめ、他の者を安全な位置から歩かせた。`
    ],
    古い手紙の整理: [
      `古い手紙が数通出てきた。宛名の部分は雨染みで読めなかった。${name(post)}はそのまま袋に入れ、依頼人へ渡すことにした。封は開けなかった。`,
      `${name(careful)}は手紙を一枚ずつ確かめたが、差出人も宛名も判別できなかった。「誰かが大事にしていたものだと思います」と言い、別に包んだ。`
    ],
    生活用品の確認: [
      `棚の奥から古い生活用品が出てきた。誰かが確かに暮らしていた跡だった。${name(caregiver)}は使えるものと傷んでいるものを分け、積み直した。`,
      `割れた茶器や使い込まれた籠が出てきた。${name(herbalist)}は薬瓶らしきものも見つけたが、中身は空だった。`
    ],
    近所の聞き取り: [
      `近所の住民に話を聞いたが、この家に誰が住んでいたのかははっきり覚えていなかった。「ずいぶん前から人の出入りはなかった」とだけ言った。`,
      `${name(caregiver)}が話しかけると、住民は少し考えてから「古い家だから」と言った。それ以上のことは、誰も知らないようだった。`
    ],
    茶器の梱包: [
      `茶器の梱包は${name(careful)}が担当した。割れないよう布を間に挟み、重いものを下に積んだ。`,
      `${name(caregiver)}は茶器を一つずつ確かめながら包んだ。「これは随分古い」と一言言って、丁寧に扱った。`
    ],
    部屋割りの確認: [
      `間取りを確認しながら、どの部屋から片付けるかを${name(careful)}が決めた。窓のある部屋から進めることで、埃を外へ出しやすくした。`,
      `${name(guard)}は各部屋の出入口と窓の位置を確認した。宿場仕事の癖で、荷物の動線を先に把握する。`
    ]
  };

  const allEvents = { ...weddingEvents, ...cleanupEvents, ...tavernEvents };
  return pickDepartOne(allEvents[eventName] ?? [`${eventName}について、作業を行った。`], depart, rng);
}

function personalEventText(quest, party, rng, result = null) {
  const soloStyle = usesSoloHumanStyle(party);
  const candidates = [];
  humanMembers(party).forEach((adv) => {
    const name = getDisplayName(adv);
    if (adv.personality === "慎重") {
      candidates.push(`${name}はすぐには判断せず、報告書に残せる形で状況を整理してから${soloStyle ? "動いた" : "仲間に伝えた"}。`);
      candidates.push(`${name}は急ぐ必要のない場面だと判断し、確認を一つ増やした。結果的に、その一手で見落としが減った。`);
    }
    if (adv.personality === "豪胆") {
      candidates.push(`${name}は面倒な道を笑って進んだ。乱暴に見えるが、危ない場所では意外と慎重に足を置く。`);
      candidates.push(soloStyle
        ? `${name}は重い荷物を黙って背負い直した。疲れているのに、足取りは変わらなかった。`
        : `${name}は「帰ったら飯だな」と言って、重い荷物を背負い直した。疲れているのに気にしない。`);
    }
    if (adv.personality === "世話焼き") {
      if (!soloStyle) candidates.push(`${name}は休憩のたびに仲間の顔色を見ていた。報告書には書きにくいが、こういう気配りは遠征を安定させる。`);
      candidates.push(`${name}は汚れた道具をその場で拭き、帰還後の整理が楽になるようにしていた。`);
    }
    if (adv.background === "郵便配達人") {
      candidates.push(`${name}は道の曲がり方を見て、昔の配達路を思い出した。地図より早く、道筋を読んだ。`);
    }
    if (adv.background === "宿場の用心棒") {
      candidates.push(`${name}は休むとき、自然と背中を木や壁に預けて座った。昔の仕事の癖らしい。`);
    }
    if (adv.background === "村の調合係") {
      // ★ 草に関わる依頼（採集・植物・薬草）でだけ草をより分ける（2026-11-11・作者の返事）。ほかは同じ位置に別の文
      //   触れないことにした回（採取見送り）は草を手に取らない（2026-11-11・通読係の指摘）
      const grassQuest = (quest?.tags ?? []).some((t) => ["採集", "植物", "薬草"].includes(t)) && result !== "採取見送り";
      candidates.push(grassQuest
        ? `${name}は匂いと湿り気だけで、使える草と避ける草をより分けた。手つきに迷いがない。`
        : `${name}は休むたびに、荷の中の薬の包みを指で数え直した。手つきに迷いがない。`);
    }
  });
  return pickOne(candidates, rng);
}

function lifeQuestPersonalEventText(quest, party, rng, tensionValue = 50) {
  const soloStyle = usesSoloHumanStyle(party);
  const candidates = [];
  humanMembers(party).forEach((adv) => {
    const name = getDisplayName(adv);
    if (adv.personality === "慎重") {
      if (quest.id === "quest_wedding_support") {
        candidates.push(`${name}は依頼書の段取りを確認し、手順に抜けがないかを一つずつ確かめた。焦らず動く姿勢が、小さなミスを防いでいた。`);
        candidates.push(soloStyle
          ? `${name}は急いで雑にするより丁寧にやる方がよいと判断し、作業の順番を整えた。`
          : `${name}は「急いで雑にするより、ゆっくり丁寧にやった方が後が楽です」と言って、作業の順番を整えた。`);
        candidates.push({ text: `${name}は飾り付けの花びらを袖から払い、今日は何事もなく終わればいいと思った。`, maxTension: 35 });
      } else {
        candidates.push(`${name}は片付けた場所に何があったかを逐一メモした。捨てる前の記録が、依頼人の確認作業を助けた。`);
        candidates.push(soloStyle
          ? `${name}は判断に迷うものを勝手に捨てず、確認が必要なものとして別に積み分けた。`
          : `${name}は判断に迷うものを勝手に捨てず、「確認が必要なものは別にしておきます」と積み分けた。`);
      }
    }
    if (adv.personality === "豪胆") {
      if (quest.id === "quest_wedding_support") {
        candidates.push(`${name}は重い荷物を率先して引き受けた。こういう場所での控え方を、どこかで覚えてきたらしい。`);
        candidates.push(`${name}は段取りに口を出さず、言われたことを黙ってやり続けた。派手さはないが、確実だった。`);
        candidates.push({ text: `${name}は厨房の匂いに顔をほころばせ、「今日は戦いじゃない」と言って笑った。`, maxTension: 30 });
      } else {
        candidates.push(soloStyle
          ? `${name}は重い家具を次々と外へ運んだ。ひとりでも手を止めず、黙々と続けた。`
          : `${name}は重い家具を次々と外へ運んだ。仲間が確認を終えるまで、ちゃんと待っていた。`);
        candidates.push(`${name}は埃だらけの部屋でも文句を言わなかった。顔を袖で覆い、黙々と続けた。`);
      }
    }
    if (adv.personality === "世話焼き") {
      if (quest.id === "quest_wedding_support") {
        candidates.push(`${name}は会場全体を見渡し、困っている人がいないかを常に気にしていた。依頼書に書かれた仕事の外まで、自然と手が伸びていた。`);
        if (!soloStyle) candidates.push(`${name}は仲間が一息ついた時、「少し飲んでいいですよ」と水を渡した。自分が飲んだのは全員の後だった。`);
        candidates.push({ text: `${name}は招待客の笑い声を聞いて、肩の力が抜けた。`, maxTension: 28 });
      } else {
        candidates.push(`${name}は作業中も住民の話に耳を傾けた。報告書に書くほどのことではないが、依頼人が安心できる言葉をかけていた。`);
        candidates.push(soloStyle
          ? `${name}は自分の疲れを見ながら、こまめに手を止めて作業を続けた。無理をしない判断が、最後まで動けた理由だった。`
          : `${name}は片付けを進めながら、仲間の疲れ具合を見ていた。休憩のタイミングをうまく提案して、作業が安定した。`);
      }
    }
    if (adv.background === "郵便配達人") {
      candidates.push(`${name}は依頼人から受け取った書類の順番を崩さないよう気にしていた。紙を扱う仕事の癖が、こういう場所でも出る。`);
    }
    if (adv.background === "宿場の用心棒") {
      candidates.push(`${name}は作業の合間に自然と人の動きを見渡していた。誰がどこにいるかを常に把握しようとする癖は宿場仕事から来ている。`);
    }
    if (adv.background === "村の調合係") {
      if (quest.id !== "quest_wedding_support") {
        candidates.push(`${name}は古い薬草束や瓶を見て、素材かどうかを確かめた。「これは使えます」という一言が、いくつかのものを廃棄から救った。`);
      }
    }
  });
  if (quest.id === "quest_wedding_support") {
    candidates.push(
      { text: `会場の空気は軽く、誰も剣の話をしなかった。`, maxTension: 32 },
      { text: `作業の合間に、遠くで笑い声が聞こえた。`, maxTension: 35 }
    );
  }
  return quest.tensionBase != null
    ? pickTensionOne(candidates, tensionValue, rng)
    : pickOne(candidates, rng);
}

function statsPersonalityLog(party, rng, quest = null) {
  const humans = humanMembers(party);
  if (!humans.length) return null;
  const soloStyle = usesSoloHumanStyle(party);
  // ★ 近場の依頼（ギルドの隣の酒場など）では、遠出を前提にした行を出さない（2026-11-02）。
  //   「撤退路を頭に入れて」「道標の傾き」は、隣の店への買い出しでは起きないことなので嘘になる。
  //   行を候補から外すだけで、新しい文は足さない。
  const isNearby = questReach(quest) === "近場";
  const statKeys = ["memory", "caution", "courage", "kindness", "curiosity"];
  const chosen = pickOne(statKeys, rng);
  const best = humans.reduce((a, b) => ((b.tendencies?.[chosen] ?? 0) > (a.tendencies?.[chosen] ?? 0) ? b : a));
  const val = best.tendencies?.[chosen] ?? 0;
  if (val < 3) return null;
  const name = getDisplayName(best);
  const lines = {
    memory: [
      `${name}は、道中で気になった細部を手帳の端に書き留めていた。`,
      `${name}の報告書には、順番と向きまで細かく記録されていた。`,
      ...(isNearby ? [] : [`${name}は、道の向きと泥の跳ね方まで報告書に残していた。`])
    ],
    caution: [
      `${name}は、作業前に足場と帰り道を一つずつ確認した。`,
      `${name}は急がず、周囲の状況を確かめてから次の手順へ進んだ。`,
      ...(isNearby ? [] : [`${name}は撤退路を頭に入れてから動いた。報告書にもその手順が残っている。`])
    ],
    courage: [
      `${name}は、物音のした方へ迷わず一歩進んだ。`,
      `${name}は先頭に立ち、確認が必要な場所を率先して調べた。`,
      // ひとり（と犬）の編成では「他の者」がいない（EX-169）
      soloStyle ? `${name}は、足のすくみそうな場面でも躊躇わなかった。` : `${name}は、他の者が足を止めた場面でも躊躇わなかった。`
    ],
    kindness: soloStyle ? [
      `${name}は、疲れを感じたら早めに手を止め、自分のペースで作業を続けた。`,
      `${name}は、無理をせず確実に進める方を選んだ。報告書にはその判断が見える。`
    ] : [
      `${name}は、疲れた様子の者に声をかけてから作業へ戻った。`,
      `${name}は、荷物の多い者に無言で手を貸した。`,
      `${name}は、仲間の状態を確かめてから次の行動を決めた。`
    ],
    curiosity: [
      `${name}は、本筋とは関係ない小さな痕跡まで気にしていた。`,
      `${name}は、依頼の範囲外の場所を少し覗いた。報告書の余白にメモがある。`,
      `${name}は、気になったものを指さして立ち止まった。`
    ]
  };
  return pickOne(lines[chosen], rng);
}

function partyInteractionLog(party, quest, rng, tensionValue = 50) {
  if (humanMembers(party).length < 2) return [];

  const mina  = party.find((a) => a.id === "adv_mina");
  const gadd  = party.find((a) => a.id === "adv_gadd");
  const elne  = party.find((a) => a.id === "adv_elne");
  const row   = party.find((a) => a.id === "adv_row");
  const careful   = findByTrait(party, "personality", "慎重");
  const brave     = findByTrait(party, "personality", "豪胆");
  const caregiver = findByTrait(party, "personality", "世話焼き");
  const nm = (adv) => adv ? getDisplayName(adv) : null;

  // 汎用（依頼を問わず使える掛け合い）
  const general = [];
  if (mina && gadd) {
    general.push(`${nm(mina)}が足元の段差を指さすと、${nm(gadd)}は何も言わず荷物の持ち方を変えた。`);
    general.push(`${nm(mina)}が道順を読み上げ、${nm(gadd)}は黙って頷いてから歩き始めた。`);
    general.push(`${nm(gadd)}が重い荷物を引き受けているあいだ、${nm(mina)}は通り道に残った小物を拾い集めた。`);
    general.push(`${nm(gadd)}が「こっちは任せろ」と短く言うと、${nm(mina)}はその間に記録をまとめた。`);
  }
  if (mina && elne) {
    general.push(`${nm(mina)}が道順を読み上げ、${nm(elne)}は忘れ物の有無を確かめた。`);
    general.push(`${nm(mina)}が小さな違和感を記録している間、${nm(elne)}は確認を取った。`);
    general.push(`${nm(mina)}が気になった点を指すと、${nm(elne)}はそれを手早くメモした。`);
    general.push(`${nm(elne)}が「確認が取れました」と言うと、${nm(mina)}は報告書に一行書き加えた。`);
  }
  if (gadd && elne) {
    general.push(`${nm(elne)}が休憩を促すと、${nm(gadd)}は少し不満そうにしながらも腰を下ろした。`);
    general.push(`${nm(elne)}は${nm(gadd)}の手元を見て、包帯を使うほどではない傷だと判断した。`);
    general.push(`${nm(gadd)}が先に動き始め、${nm(elne)}がその後ろで小さな荷物をまとめた。`);
  }
  if (row && mina && quest.id !== "quest_wedding_support" && quest.id !== "quest_old_house_cleanup") {
    general.push(`${nm(row)}が前に立つ位置を選び、${nm(mina)}は退路がふさがっていないことを確認した。`);
  }
  if (row && gadd) {
    general.push(`${nm(gadd)}が先に動こうとしたとき、${nm(row)}は少し遅れてから同じ方向へ足をそろえた。`);
  }
  if (row && elne && quest.id !== "quest_wedding_support" && quest.id !== "quest_old_house_cleanup") {
    general.push(`${nm(row)}が荷物の前に立ち、${nm(elne)}は周囲に怪我人がいないかを確かめた。`);
  }
  if (careful && brave && careful.id !== brave.id) {
    general.push(`${nm(careful)}が確認を一つ増やすよう提案すると、${nm(brave)}は少しだけ足を止めた。`);
    if (quest.id !== "quest_wedding_support" && quest.id !== "quest_old_house_cleanup") {
      general.push(`${nm(brave)}が先に進もうとしたとき、${nm(careful)}が静かに制した。結果的にその判断が正しかった。`);
    }
  }
  if (caregiver && brave && caregiver.id !== brave.id) {
    general.push(`${nm(caregiver)}が${nm(brave)}の荷物の重さを気にして声をかけた。${nm(brave)}は「平気だ」と言いながら、少し荷を下げた。`);
  }
  if (caregiver && careful && caregiver.id !== careful.id) {
    general.push(`${nm(caregiver)}は${nm(careful)}の確認が終わるのを待ってから、次の場所へ移った。`);
  }

  // 依頼固有（依頼カテゴリ・IDに合う掛け合い）
  const contextual = [];
  if (quest.id === "quest_wedding_support") {
    if (gadd && elne) contextual.push(`${nm(elne)}が年配の客に声をかけると、${nm(gadd)}は通路を広く空けた。`);
    if (mina && elne) contextual.push(`${nm(mina)}が席順を確認し、${nm(elne)}が配膳の順番を整えた。`);
    if (mina && gadd) contextual.push(`${nm(gadd)}が重い荷物を運び、${nm(mina)}は置き場所を一つずつ確認した。`);
    if (elne && gadd) contextual.push(`${nm(gadd)}が長椅子を運ぶあいだ、${nm(elne)}は通り道に残った小物を拾い集めた。`);
    if (gadd && mina) contextual.push({ text: `${nm(gadd)}が酒樽を運びながら「今日は楽勝だ」と言い、${nm(mina)}は笑って受け流した。`, maxTension: 32 });
    if (mina && elne) contextual.push({ text: `${nm(mina)}が花の飾りを直し、${nm(elne)}はそれを見て小さく頷いた。`, maxTension: 35 });
  }
  if (quest.id === "quest_old_house_cleanup") {
    if (mina && gadd) contextual.push(`${nm(gadd)}が棚を動かし、${nm(mina)}は後ろに隠れていたものを取り出して確認した。`);
    if (elne && gadd) contextual.push(`${nm(gadd)}が重い家具を外へ運び、${nm(elne)}はそれを受け取って積み上げた。`);
    if (mina && elne) contextual.push(`${nm(elne)}が依頼人と話している間、${nm(mina)}は残置物のリストを書き続けた。`);
  }
  if (quest.id === "quest_letter") {
    if (mina && gadd) contextual.push(`${nm(mina)}が宛先を確認すると、${nm(gadd)}は周囲の様子を見渡した。`);
    if (elne) {
      const other = humanMembers(party).find((a) => a.id !== elne.id);
      if (other) contextual.push(`${nm(elne)}が近くの住人に声をかけ、${nm(other)}は少し離れた場所で待った。`);
    }
  }
  if (quest.id === "quest_herb" || quest.id === "quest_signpost") {
    if (mina && gadd) {
      contextual.push(`${nm(mina)}が足跡を見つけると、${nm(gadd)}は周囲に目を配った。`);
      contextual.push(`${nm(gadd)}が先に進みすぎたため、${nm(mina)}が小さく咳払いをした。`);
    }
    if (elne && gadd) contextual.push(`${nm(elne)}が足場を気にして立ち止まると、${nm(gadd)}はその場所を確かめた。`);
    if (mina && elne) contextual.push(`${nm(elne)}が足場を気にして立ち止まると、${nm(mina)}はその場所を記録した。`);
  }

  // 依頼固有を先に1つ（60%）、汎用を後に1つ（70%）まで追加
  const result = [];
  const pickLine = (list) => (quest.tensionBase != null ? pickTensionOne(list, tensionValue, rng) : pickOne(list, rng));
  if (contextual.length > 0 && rng() < 0.60) {
    const line = pickLine(contextual);
    if (line) result.push(line);
  }
  if (general.length > 0 && result.length < 2 && rng() < 0.70) {
    const line = pickLine(general);
    if (line) result.push(line);
  }
  return result;
}

function canUseItemInQuest(quest, itemId, weather = null) {
  const allowedByQuest = {
    quest_tavern_errand: ["item_bandage", "item_whistle"],
    quest_guild_cleanup: [], // ★ ギルド内なので支給品は選べない（持たせる判断が発生しない。EX-064）
    quest_shopping: [], // ★ 買い出しは持っていかない。枠は「欲しい物の書き付け」（2026-09-23・EX-144）
    quest_relief_odd_jobs: ["item_bandage"], // ★ 救済（2026-09-23・EX-144）。町なかの雑用。仮
    quest_bond_gadd: [], // ★ 固有依頼（EX-165）。定型の報告書なので支給品の行が出ない＝持たせる判断を作らない（意図して空）
    quest_bond_mina: [], // ★ 固有依頼（EX-167）。鉄鍋の頼まれごとと同じく定型の報告書なので意図して空
    quest_bond_elne: [], // ★ 固有依頼（EX-171）。定型の報告書なので意図して空
    quest_bond_row: [], // ★ 固有依頼（EX-171）。定型の報告書なので意図して空
    quest_bond_elsie: [], // ★ 固有依頼（EX-171）。定型の報告書なので意図して空

    quest_wedding_support: ["item_pot", "item_bandage"],
    quest_old_house_cleanup: ["item_whistle", "item_bandage", "item_oilcase"],
    quest_letter: ["item_map", "item_oilcase"],
    quest_herb: ["item_whistle", "item_map", "item_bandage", "item_obs_sheet", "item_pot"],
    quest_signpost: ["item_whistle", "item_map", "item_bandage", "item_obs_sheet", "item_pot"],
    quest_field_mystery: ["item_bandage", "item_whistle", "item_obs_sheet"],
    quest_barn_bite: ["item_bandage", "item_whistle", "item_lantern", "item_obs_sheet"],
    // ★ 夜道 v2 は包帯を許可しない（2026-09-13・裁定）。許可すると段階1の閾値が動く…のではなく、
    //   この依頼は battleAmbush で段階1を経ないため判断には効かないが、**戦闘中の手当てで
    //   結末分布が動く**ので、v1 どおりの3品に留める。
    quest_lingering_light: ["item_lantern", "item_obs_sheet", "item_map"],
    quest_old_bridge_repair: ["item_bandage", "item_whistle", "item_map", "item_pot", "item_lantern"],
    quest_church_patrol: ["item_bandage", "item_whistle", "item_map", "item_lantern", "item_pot"],
    quest_herb_delivery: ["item_oilcase", "item_map", "item_pot", "item_whistle", "item_lantern", "item_bandage"],
    // ★ 調査ジャンルの1件目（2026-09-15・EX-106）。★ **観察記録票は必須**（観察記録が主眼の依頼）。
    quest_unknown_grass: ["item_map", "item_oilcase", "item_pot", "item_obs_sheet"],
    quest_missing_herbalist: ["item_bandage", "item_whistle", "item_map", "item_lantern", "item_pot", "item_obs_sheet"],
    quest_evening_market_escort: ["item_lantern", "item_whistle", "item_map", "item_bandage", "item_pot"],
    quest_caravan_escort: ["item_bandage", "item_smoke", "item_whistle", "item_map", "item_lantern"],
    // ★ 捜索チェーンの2件は登録漏れで、許可リストが無いと全許可に落ちていた（2026-09-12・EX-084）。
    //   交戦しない依頼なので**煙幕は外し**、観察対象が「なし」なので**観察記録票も外す**。
    //   護衛の許可から煙幕を抜き、2〜3時間の遠出なので携帯鍋を足した形。
    quest_caravan_search: ["item_bandage", "item_whistle", "item_map", "item_lantern", "item_pot"],
    quest_caravan_lastchance: ["item_bandage", "item_whistle", "item_map", "item_lantern", "item_pot"],
    quest_old_stele_rubbing: ["item_obs_sheet", "item_map", "item_oilcase", "item_lantern", "item_bandage", "item_whistle", "item_pot"]
  };
  const allowed = allowedByQuest[quest.id];
  // ★ 既定は全禁止（2026-09-12・EX-085）。旧実装は許可リストが無ければ全許可だったため、
  //   **書き忘れが沈黙で通っていた**（隊商捜索チェーンの2件が実際に漏れ、煙幕まで許可されていた）。
  //   全禁止なら「その依頼だけ支給品の行が一切出ない」という目に見える欠落として現れる。
  //   ★ 切り替えた時点で全19依頼が許可リストを持っており、挙動は1件も変わっていない（11,400件で不一致0）。
  if (!allowed) return false;
  if (itemId === "item_oilcase" && weather !== "小雨" && quest.id === "quest_wedding_support") return false;
  return allowed.includes(itemId);
}

function supplyEventText(quest, party, adventurerItemIds, rng, weather = null) {
  const solo = isSoloHumanParty(party);
  const has = (id) => getAllItemIds(adventurerItemIds).includes(id);
  const holderAdv = (itemId) => supplyItemHolderAdv(party, adventurerItemIds, itemId) ?? humanMembers(party)[0] ?? party[0];
  const h = (itemId) => getDisplayName(holderAdv(itemId));

  // 所持者以外に長けた冒険者がいれば表示名を返す。いなければ null
  const expertFor = (itemId, checkers) => {
    const hAdv = holderAdv(itemId);
    for (const check of checkers) {
      const cand = check(party);
      if (cand && cand.id !== hAdv.id) return getDisplayName(cand);
    }
    return null;
  };

  const lines = [];

  if (has("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather)) {
    const expert = expertFor("item_bandage", [(p) => p.find((a) => a.job === "薬草師")]);
    if (expert && !solo) {
      lines.push(`${h("item_bandage")}は自分の荷から包帯を取り出した。手当ては${expert}が引き取り、素早く処置を終えた。`);
    } else {
      lines.push(`${h("item_bandage")}は自分の荷から包帯を取り出し、擦り傷に当てた。結び目は少し雑だったが、応急処置としては十分だった。`);
    }
    lines.push(`${h("item_bandage")}が持っていた包帯を荷紐の補修に使った。怪我のためではなかったが、役に立った。`);
  }
  if (has("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    const expert = expertFor("item_map", [(p) => p.find((a) => a.job === "斥候")]);
    if (expert && !solo) {
      lines.push(`${h("item_map")}は自分に預けられた古地図を広げた。${expert}が横から覗き込み、今の道との照合を手伝った。`);
    } else {
      lines.push(`${h("item_map")}は自分に預けられた古地図を広げ、道標の位置を確認した。迷う前に違和感に気づけたのが大きい。`);
    }
    lines.push(`古地図には、細い線で小道が描かれていた。${h("item_map")}はその線を目印に進んだ。`);
  }
  if (has("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather)) {
    if (solo) {
      lines.push(`視界が悪くなった時、${h("item_whistle")}は笛を短く吹いて自分の位置を確かめた。音の響き方で周囲の地形が分かる。`);
    } else {
      lines.push(`視界が悪くなった時、${h("item_whistle")}が笛を短く吹いた。音を聞いて全員が集まった。合流手段として報告書に記録された。`);
      lines.push(`${h("item_whistle")}が試しに笛を吹いたら、思ったより大きな音が出た。以後、合図は短く一回に決まった。`);
    }
  }
  if (has("item_pot") && canUseItemInQuest(quest, "item_pot", weather)) {
    const expert = expertFor("item_pot", [
      (p) => p.find((a) => a.background === "村の調合係"),
      (p) => p.find((a) => a.job === "薬草師")
    ]);
    const isLife = quest.category === "生活";
    if (expert && !solo) {
      lines.push(`${h("item_pot")}は自分に預けられていた携帯鍋を取り出した。火加減は${expert}が横から口を出し、簡単なスープができあがった。`);
    } else if (isLife) {
      lines.push(`${h("item_pot")}は携帯鍋で湯を沸かした。湯気のおかげで、冷えた手を温めながら作業を続けられた。`);
      lines.push(`${h("item_pot")}は携帯鍋を取り出し、作業の合間に温かい飲み物を用意した。短い休憩になった。`);
    } else {
      lines.push(`${h("item_pot")}は携帯鍋で湯を沸かした。採集物の泥を落とすのに使い、休憩が確認作業を兼ねた。`);
    }
    lines.push(`${h("item_pot")}が携帯鍋でスープを作った。${solo ? "帰り道の足取りが少し軽くなった。" : "評判は分かれたが、帰り道の足取りは少し軽くなった。"}`);
  }
  if (has("item_oilcase") && canUseItemInQuest(quest, "item_oilcase", weather)) {
    const expert = expertFor("item_oilcase", [(p) => p.find((a) => a.background === "郵便配達人")]);
    // ★ 工程エンジンと同じ源で判定する（2026-09-12・EX-082）。本文側だけ「小雨」に限ると、
    //   曇り・霧・風が強いでは工程エンジンが油紙を使っているのに「使わずに済んだ」と書いてしまう
    //   （手紙・廃屋で晴れ以外は 100% 食い違っていた）。候補の数が変わるだけで pickOne は1回のまま。
    const oilcaseWeatherLoad = weather == null
      ? 0
      : (FIELDWORK_TUNING.weatherLoad[weather] ?? FIELDWORK_TUNING.defaultWeatherLoad);
    const isRainy = oilcaseWeatherLoad > 0;
    if (isRainy) {
      if (expert && !solo) {
        lines.push(`${h("item_oilcase")}が持っていた油紙の手紙入れを、${expert}が依頼書の保護に使うよう提案した。紙は濡れずに済んだ。`);
      } else {
        lines.push(`${h("item_oilcase")}が持っていた油紙の手紙入れのおかげで、書きつけは濡れずに済んだ。`);
      }
      lines.push(`${h("item_oilcase")}は濡れた手で依頼書に触れないよう、油紙の上から内容を確認した。`);
    } else {
      lines.push(`${h("item_oilcase")}は油紙の手紙入れを荷物に忍ばせていた。今日は使わずに済んだが、あると心強い。`);
    }
  }
  if (has("item_obs_sheet") && canUseItemInQuest(quest, "item_obs_sheet", weather)) {
    lines.push(`${h("item_obs_sheet")}は観察記録票を上着の内側にしまっていた。帰還後に報告書へ転記するためだ。`);
  }
  if (lines.length === 0) return null;
  return pickOne(lines, rng);
}

// ---- 結末文（2026-08-01・段階2）----
// 文面は data-outcomes.js が持つ。ここでやるのは名札の差し替えと、決まった条件の選び分けだけ。
// ★ 条件は「式」ではなく名前の列挙にする。増やすときはこの表に1行足す（データ側に式を書かせない）。
// ★ ここにある名前だけがデータから呼べる。データ側に式を書かせないための入り口。
const OUTCOME_CONDITIONS = {
  エルシーがいる: (ctx) => partyHasElsie(ctx.party),
  古地図を持っている: (ctx) => (ctx.itemIds ?? []).includes("item_map"),
  ランタンを持っている: (ctx) => (ctx.itemIds ?? []).includes("item_lantern"),
  // ★ この2つ（夜である／ランタンを持っている）は、いま生きた依頼からは使われていない
  //   （2026-09-14・EX-096 で夜道 v1 を退避したため）。**未使用に見えても消さないこと**——
  //   `data-quests.js` の `masterQuestsRetired.quest.outcomeOverride` が参照している。
  夜である: (ctx) => ctx.timeOfDay === "夜",
  斥候かエルシーがいる: (ctx) => ctx.party.some((adv) => adv.job === "斥候") || partyHasElsie(ctx.party),
  人間が2人以上いる: (ctx) => isMultiHumanParty(ctx.party) // ひとり（と犬）の編成で「相談し」と書かない（EX-169）
};

// 結末を条件で直接決める依頼（工程や戦闘の結果を見ない例外）を、依頼データの outcomeOverride で表す。
// 上から順に見て、条件がすべて当てはまった最初のものを採る。どれにも当たらなければ default。
function overriddenOutcome(quest, ctx) {
  const override = quest?.outcomeOverride;
  if (!override) return null;
  const hit = (override.rules ?? []).find((rule) =>
    (rule.when ?? []).every((name) => OUTCOME_CONDITIONS[name] && OUTCOME_CONDITIONS[name](ctx)));
  return hit ? hit.outcome : override.default;
}

function outcomeSlotValues(quest, party) {
  const named = (key, value) => getDisplayName(findByTrait(party, key, value));
  return {
    "{一行}": partyActorSubject(party), // 結末の行は人の行動（受け取る・伝える・石を積む）なので、エルシーを主語に入れない（EX-169）
    "{一行と犬}": partySubject(party), // 歩く・回る・物を渡される側など、エルシーも一緒でよい行（「〇〇とエルシー」のまま）
    "{全員}": formatNames(party),
    "{斥候}": named("job", "斥候"),
    "{薬草師}": named("job", "薬草師"),
    "{戦士}": named("job", "戦士"),
    "{郵便配達人}": named("background", "郵便配達人"),
    "{世話焼き}": named("personality", "世話焼き"),
    "{慎重}": named("personality", "慎重"),
    "{依頼名}": quest?.title ?? ""
  };
}

// value の形は3つ：文字列／{ when, yes, no }（編成・支給品で分ける）／配列（出発時の条件で分ける。EX-172）。
//   配列のときは、上から見て出発時の条件（times・weathers・reach）に合う最初の文を使う。乱数は引かない。
function outcomeTextPart(value, party, itemIds, depart = null) {
  if (Array.isArray(value)) return firstFittingText(value, depart);
  if (typeof value !== "object" || value === null) return value;
  const test = OUTCOME_CONDITIONS[value.when];
  return test && test({ party, itemIds }) ? value.yes : value.no;
}

// 依頼の結末文を引く。鍵が無ければ fallbackKey（既定は最初の鍵）に落ちる。
// depart＝出発時の条件（任意。EX-172）。結末文が配列のときに、条件に合う文を選ぶのに使う
function questOutcomeText(questId, key, party, itemIds, fallbackKey, depart = null) {
  const table = window.masterOutcomeTexts?.[questId];
  if (!table) return null;
  const entry = table[key] ?? table[fallbackKey ?? Object.keys(table)[0]];
  if (!entry) return null;
  const quest = window.masterQuests.find((q) => q.id === questId);
  const slots = outcomeSlotValues(quest, party);
  // 同じ人が続けて主語になるとき（「{斥候}が…、{薬草師}が…」で両方が同じ名前）は、2つ目の主語を省く
  const dropRepeatedSubject = (text) => text.replace(/(\{[^}]+\})が([^、。{]*)、(\{[^}]+\})が/g, (m, x, mid, y) => (slots[x] !== undefined && slots[x] === slots[y] ? `${x}が${mid}、` : m));
  const fill = (text) => (typeof text === "string" ? dropRepeatedSubject(text).replace(/\{[^}]+\}/g, (m) => slots[m] ?? m) : text);
  return {
    result: entry.result,
    summary: fill(outcomeTextPart(entry.summary, party, itemIds, depart)),
    line: fill(outcomeTextPart(entry.line, party, itemIds, depart)),
    after: fill(outcomeTextPart(entry.after, party, itemIds, depart)),
    history: fill(outcomeTextPart(entry.history, party, itemIds, depart))
  };
}

function outcomeText(quest, party, itemIds, outcome, rng, depart = null) {
  return questOutcomeText(quest.id, outcome, party, itemIds, undefined, depart);
}

function lifeQuestOutcomeText(quest, party, itemIds, outcome, rng) {
  const fromData = questOutcomeText(quest.id, outcome, party, itemIds);
  if (fromData) return fromData;
  return {
    result: "成功",
    summary: "生活依頼を完了した。",
    line: `${partySubject(party)}は依頼を無事に終えた。`,
    after: `報告書は受付へ提出された。`,
    history: `${quest.title}：完了。`
  };
}

const REVIVE_MID_MEMORY_NOTE = false; // ★死蔵の分岐を止めている旗（下の memory === 3 を参照）

function generateRabbitNote(adv, rng) {
  const memory = adv.tendencies?.memory ?? 3;
  const isCareful = adv.personality === "慎重";
  const isBold = adv.personality === "豪胆";
  const isCaregiver = adv.personality === "世話焼き";
  const isPostman = adv.background === "郵便配達人";
  const isGuard = adv.background === "宿場の用心棒";
  const isCompounder = adv.background === "村の調合係";
  const isScout = adv.job === "斥候";
  const isHerbalist = adv.job === "薬草師";
  const isWarrior = adv.job === "戦士";

  if (memory >= 4) {
    if (isScout || isCareful) return pickOne([
      "耳の先が黒く、荷物袋の匂いに反応する。草むらへ逃げる際、後ろ脚で泥を跳ね上げた。こちらを追う様子はなかった。距離を保てば接触は避けられる。",
      "雨の中でも匂いへの反応は鋭かった。逃走方向は一定で、草むらの奥へ消えた。荷物の位置を変えれば被害は防げると思う。"
    ], rng);
    if (isHerbalist || isCompounder) return pickOne([
      "荷物袋を噛まれた冒険者がいたため、次回は袋の口を固く結ぶ必要がある。薬草の匂いに引き寄せられたかもしれない。",
      "薬草袋に噛みついた。香りの強い草が外側に出ていたのが原因と思われる。袋の口は必ず閉じること。"
    ], rng);
    if (isCaregiver) return pickOne([
      "仲間の袋を噛まれた。怪我はなかったが、次回は荷物の確認を出発前にしておきたい。追い払うのは容易だった。",
      "荷物袋に飛びついた。仲間に怪我はなし。ただし食べ物や薬草は外側に置かないこと。"
    ], rng);
    if (isPostman) return pickOne([
      "袋の匂いに反応して近づいてきた。宛先のある荷物は内側へ移した。追えば逃げるので危険度は低い。",
      "荷物袋を狙った。大事な荷物はなるべく内側に。追えば逃げる。前もって対策できる。"
    ], rng);
    return pickOne([
      "小型の獣。耳の先が黒い。荷物袋の匂いに反応して飛びついた。追えば逃げた。草むらの奥に消えた。",
      "荷物袋を噛もうとした。素早いが、追い払うのは難しくなかった。次回は荷物の位置に注意する。"
    ], rng);
  }

  // ★ 死蔵（2026-07-31 に明記）。1〜5スケール時代に書かれた分岐で、255スケール移行後は
  //   到達不能だった（memory が 12〜28 になったため）。性格値を1〜5へ戻すとそのままでは復活し、
  //   同一シードでの振る舞いが変わってしまうので、**到達不能のまま据え置く**。
  //   文言を活かすなら、条件を設計し直したうえで別タスクで有効化すること。
  if (REVIVE_MID_MEMORY_NOTE && memory === 3) {
    if (isBold || isGuard || isWarrior) return pickOne([
      "小さいが素早い。袋を狙う。追えば逃げる。大した危険はないが、荷物の管理には気をつけること。",
      "荷物袋に飛びついた小型の獣。追い払ったら逃げた。次も同じ対応でいい。"
    ], rng);
    return pickOne([
      "荷物袋に近づいてきた。追えば逃げた。草むらに隠れた。",
      "匂いに引き寄せられたようだ。そこまで大きな危険ではなかった。"
    ], rng);
  }

  if (isBold || isWarrior || isGuard) return pickOne([
    "小さい。噛む。袋を狙う。追えば逃げる。腹を空かせていたんだろう。",
    "弱い。追えば逃げる。荷物には注意。素手でも追い払える。"
  ], rng);

  return pickOne([
    "小さい獣がいた。袋を噛もうとした。すぐ逃げた。",
    "荷物をいたずらされた。危なくはなかった。"
  ], rng);
}

// ★ 段の順は「好奇心 → 記憶 → 既定」（2026-09-16・EX-109 の裁定2＝案a）。
//   ⚠️ 元は記憶が先で、**記憶と好奇心の両方が高い者（ミナ）が好奇心の段に永久に入らなかった**。
//   ★ 乱数の消費は変わらない（どちらの段も `pickOne` を1回引く）ので、変わるのは選ばれる文だけ。
function generateMysteryFieldNote(adv, rng) {
  const memory = adv.tendencies?.memory ?? 3;
  const curiosity = adv.tendencies?.curiosity ?? 3;
  const name = getDisplayName(adv);

  if (curiosity >= 4) {
    return pickOne([
      `${name}は「なにか」が逃げた後の草の倒れ方を気にしていた。巣穴か通り道が近くにあるかもしれない。`,
      `${name}は姿よりも痕跡を気にしていた。畑の外で同じ足跡を探したが、途中で途切れている。`
    ], rng);
  }
  if (memory >= 4) {
    return pickOne([
      `${name}は、耳の先が黒く、泥の跳ね方が左右で違っていたと記録している。足跡は畝の間から外側へ続いていた。`,
      `${name}の記録には、背丈は膝ほど、畑の柔らかい土を避けるように跳ねた、とある。正体は未確定。`
    ], rng);
  }
  return pickOne([
    `${name}は、小さな影が畑の外へ逃げたと記録した。特徴はまだ少ない。`,
    `${name}は、素早く跳ねる未同定の相手だったとだけ報告している。`
  ], rng);
}

// ★ 段の順は「好奇心 → 記憶 → 慎重 → 既定」（2026-09-16・EX-109 の裁定2＝案a）。
//   ★ 好奇心と記憶はどちらも `pickOne` を1回引くので、入れ替えても乱数の消費は変わらない
//     （慎重・既定は固定文で0回。**この2段には誰も移動しない**ので、そこも変わらない）。
function generateLingeringLightNote(adv, rng) {
  const memory = adv.tendencies?.memory ?? 3;
  const curiosity = adv.tendencies?.curiosity ?? 3;
  const caution = adv.tendencies?.caution ?? 3;
  const name = getDisplayName(adv);

  if (curiosity >= 4) {
    return pickOne([
      `${name}は灯りそのものより、消えた後の暗さを気にしていた。道の先に反射するものがあるのかもしれない。`,
      `${name}は灯りが揺れる間隔を気にしていた。風や人の手とは違う動きだった、と報告している。`
    ], rng);
  }
  if (memory >= 4) {
    return pickOne([
      `${name}は、灯りが道の右手、古い曲がり角の先で二度揺れてから消えたと記録している。足跡は増えていなかった。`,
      `${name}の記録では、灯りは人の腰ほどの高さに見え、近づくほど遠ざかったように見えた。位置の記録は次回調査に使える。`
    ], rng);
  }
  if (caution >= 4) {
    return `${name}は、帰り道の轍を見失わない位置で観察を止めた。安全な距離の記録として有用。`;
  }
  return `${name}は、小さな灯りが道の先に見え、しばらくして消えたと記録した。詳細は次回確認が必要。`;
}

// ★ 調査依頼「森の際に出た見慣れない草の確認」の専用分岐（2026-09-15・EX-108 の裁定 B）。
//   ★ 種別の既定（植物）ではなく専用にした理由：**この依頼は観察記録が主眼**で、
//     既定文は他の植物依頼にも効くので**固有名（灰かぶり）を出せない**。名が文に出ないと
//     命名の対象として立たない。
//   ★ 段の順は「好奇心 → 記憶 → 既定」（2026-09-16・EX-109 の裁定2＝案a）。
//   ★ 書き手の名前を文に入れる（2026-09-16・EX-109 の裁定4）。畑の「なにか」・残る灯りの2本と
//     種別既定が「{名前}は…」の形なので、ここだけ地の文にすると報告メモに文体の違う記録が並ぶ。
//     ⚠️ **森喰い兎の14文だけは地の文**（体験版①より前からある古い分岐。今回は触っていない）。
//   ★ どの段でも `pickOne` を必ず1回だけ引く（種別既定と同じ不変条件）。
function generateAshGrassNote(adv, rng, result = null) {
  const memory = adv.tendencies?.memory ?? 3;
  const curiosity = adv.tendencies?.curiosity ?? 3;
  const name = getDisplayName(adv);
  // ★ 本文で触れないことにした回（採取見送り）は、掘る・折る・指で触れる観察を書かない。
  //   素手で触れずに掘った回（標本確保）は、指で触れる観察だけ書かない（2026-11-09・作者の返事）。
  //   候補の数は同じ＝乱数の引き方は変わらない
  const noTouch = result === "採取見送り";
  const noBareHand = noTouch || result === "標本確保";

  if (curiosity >= 4) {
    return pickOne([
      `${name}は、日の当たる側と当たらない側で葉の色が違うことを気にしていた。同じ株なのに。`,
      noTouch
        ? `${name}は根元の土を見て、株どうしが土の中で繋がっているように見えると書いた。掘って確かめてはいない。`
        : `${name}は根を少し掘り、土の中で横に長く繋がっているのを確かめた。株ではなくひとつづきかもしれない。`
    ], rng);
  }
  if (memory >= 4) {
    return pickOne([
      noBareHand
        ? `${name}は、葉の裏の細かい粉を書き留めた。風が当たると、薄く白く舞った。`
        : `${name}は、葉の裏の細かい粉を書き留めた。触れると指に残り、払っても薄く白い。`,
      noTouch
        ? `${name}の記録では、茎は細く、中が空のように見える。触れていないので確かではない。`
        : `${name}の記録では、茎は中が空で、折っても音がしない。切り口はすぐに灰色になった。`
    ], rng);
  }
  return pickOne([
    `${name}は、全体に灰をかぶったような色だと書いた。背丈は膝より低い。`,
    `${name}は、窪地の湿った土にだけ生えていたと書き留めた。乾いた場所には一本も無かった。`
  ], rng);
}

// ★ 種別ごとの既定の観察文（2026-09-15・EX-105）。
//   ⚠️ **既定は「書けなかった」ではない。** 観察記録票を持って行った者が書いた紙なので、
//     「詳細な記録はできなかった」を既定にすると**票を持たせた回ほど嘘になる**（旧実装がそうだった）。
//   ★ 引くのは**対象の種別**（依頼データの `observationKind`）。生態目録の分類語と同じ語を使う。
//     1語だけなので**条件式をデータへ持ち出したことにはならない**
//     （2026-08-01 に却下された「依頼固有の34行を全部データに出す」とは別物）。
//   ★ 段の順は「好奇心 → 記憶 → 既定」（2026-09-16・EX-109 の裁定2＝案a）。
//   ⚠️ **文面は仮置き。** チャット側が書き直す前提で、まず穴を塞ぐために置いている。
const OBSERVATION_KIND_NOTES = {
  獣: {
    memory: [
      `{名前}は、体の大きさと毛の色、逃げた方角を書き留めた。足跡は途中で草むらに入って途切れている。`,
      `{名前}の記録には、鳴き声の高さと、近づいたときの距離の取り方が残っている。`
    ],
    curiosity: [
      `{名前}は姿よりも、餌にしていたものと通り道を気にしていた。次はそこを先に見ると早い。`,
      `{名前}は逃げたあとの草の倒れ方を確かめていた。ねぐらが近いかもしれない。`
    ],
    base: [
      `{名前}は、素早く動く獣だったとだけ書いた。特徴はまだ少ない。`,
      `{名前}は、姿を見た時間と場所を書き留めた。次に来たときの手掛かりにはなる。`
    ]
  },
  植物: {
    memory: [
      `{名前}は、葉の形と付き方、丈、生えていた場所の湿り具合を書き留めた。`,
      `{名前}の記録には、茎の色と切り口の匂い、群れの広がり方が残っている。`
    ],
    curiosity: [
      `{名前}は、そこだけに生えている理由を気にしていた。周りの土と日当たりを見比べている。`,
      `{名前}は虫が寄っているかを確かめていた。寄らないなら理由があるはず、と書いている。`
    ],
    base: [
      `{名前}は、見慣れない草だったとだけ書いた。丈と色は残してある。`,
      `{名前}は、生えていた場所を書き留めた。持ち帰りはしていない。`
    ]
  },
  // 種別が書かれていないときの受け皿。★ ここに落ちるのは `observationKind` の**付け忘れ**か、
  //   **この表に無い種別を書いたとき**。どちらも `scripts/check-observation-targets.js` が検出する。
  既定: {
    memory: [`{名前}は、見たままの形と大きさ、見つけた場所を書き留めた。`],
    curiosity: [`{名前}は、なぜそこに在るのかを気にして、周りの様子まで書いている。`],
    base: [`{名前}は、見たものの特徴を短く書き留めた。`]
  }
};

function generateKindObservationNote(target, adv, rng, kind) {
  const name = getDisplayName(adv);
  const table = OBSERVATION_KIND_NOTES[kind] ?? OBSERVATION_KIND_NOTES["既定"];
  const memory = adv.tendencies?.memory ?? 3;
  const curiosity = adv.tendencies?.curiosity ?? 3;
  // ★ 「好奇心 → 記憶 → 既定」の順（2026-09-16・EX-109 の裁定2＝案a）。
  //   ⚠️ 元は記憶が先で、**両方が高い者（ミナ）が好奇心の段に永久に入らなかった**。
  const pool = curiosity >= 4 ? table.curiosity : memory >= 4 ? table.memory : table.base;
  // ★ プールの長さに関わらず `pickOne` を必ず1回だけ引く（不変条件）。
  //   これが「種別を足しても既存の乱数列が動かない」根拠なので、崩さないこと。
  // ★ 差し込みは `{名前}` のプレースホルダ（行方不明の段階文言＝`masterMissingClock.stages` と同じ型）。
  return pickOne(pool, rng).replaceAll("{名前}", name);
}

function generateAdventurerObservationNote(target, adv, rng, kind, result = null) {
  if (target === "森喰い兎") return generateRabbitNote(adv, rng);
  if (target === "「なにか」") return generateMysteryFieldNote(adv, rng);
  if (target === "残る灯り") return generateLingeringLightNote(adv, rng);
  if (target === "灰かぶりのような『なにか』") return generateAshGrassNote(adv, rng, result);
  return generateKindObservationNote(target, adv, rng, kind);
}

function generateObservationNotes(quest, party, adventurerItemIds, rng, result = null) {
  if (!quest.observationTarget || quest.observationTarget === "なし") return null;
  // 観察記録票を所持している冒険者だけが記録を書ける
  const holders = party.filter((adv) =>
    isHumanAdventurer(adv) && getAdvItemIds(adventurerItemIds, adv.id).includes("item_obs_sheet")
  );
  // ★ 記録票を持たせなかった回は**空の配列**を返す（null にしない。2026-09-17・EX-117）。
  //   ⚠️ null は「**対象がいなかった**」の印で、報告書の組み立てが理由を添えて直書きするもの。
  //   両方を null にしていたので、**出会ったのに生態目録の枠が立たない**のと
  //   **いないのに枠が立つ**のを区別できなかった。文面は増えない（notes が空なら1行も出ない）。
  if (holders.length === 0) return { target: quest.observationTarget, notes: [] };
  const notes = holders.map((adv) => ({
    adventurerId: adv.id,
    name: getDisplayName(adv),
    text: generateAdventurerObservationNote(quest.observationTarget, adv, rng, quest.observationKind, result)
  }));
  return { target: quest.observationTarget, notes };
}

// 性格値（tendencies）で1人選ぶ。★ 読むのは stats ではなく tendencies（2026-07-31 に分離）。
function bestByTendency(party, key) {
  const humans = humanMembers(party);
  const pool = humans.length > 0 ? humans : party;
  return pool.reduce((best, adv) => ((adv.tendencies?.[key] ?? 0) > (best.tendencies?.[key] ?? 0) ? adv : best), pool[0]);
}

function battleSupplyEventText(quest, party, adventurerItemIds, rng) {
  const usableItems = getAllItemIds(adventurerItemIds).filter((itemId) => canUseItemInQuest(quest, itemId));
  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);
  const lines = [];

  if (usableItems.includes("item_bandage")) {
    lines.push(`${holderName("item_bandage")}は包帯を取り出し、畑の柵で擦った手を簡単に確かめた。処置は軽く済んだ。`);
  }
  if (usableItems.includes("item_whistle")) {
    lines.push(pickOne([
      `${holderName("item_whistle")}は笛を短く鳴らし、「なにか」を畑の外側へ追いやった。音に驚いた影は畝から離れた。`,
      `${holderName("item_whistle")}は笛を吹いた。音に驚いた「なにか」は外へ逃げた。`,
      `${holderName("item_whistle")}は笛を鳴らした。影は一瞬こちらへ向き直り、畝の向こうに引き寄せられたように見えた。`,
      `${holderName("item_whistle")}は笛を短く吹いたが、「なにか」は驚いて畑の端へ走り出した。`
    ], rng));
  }

  return lines.length > 0 ? pickOne(lines, rng) : null;
}

function battleEncounterText(rng) {
  return pickOne([
    `畑の畝の間から、「なにか」が跳ねるように飛び出した。`,
    `荒らされた畝の陰から、「なにか」が姿を見せた。`,
    `依頼人が指差した畝の先で、「なにか」が土を蹴って跳ねた。`
  ], rng);
}

function pickMysteryBehavior(rng) {
  return pickOne(["flee", "intimidate", "protect", "watch", "lure"], rng);
}

function battleOpponentEventText(behavior, rng) {
  const pools = {
    flee: [
      `「なにか」はこちらに気づくと、すぐ畝の陰へ身を寄せた。逃げ腰の動きだった。`,
      `小さな影は距離を取りながら、畑の端ばかりをちらちら見ていた。`,
      `「なにか」は近づくたびに一歩下がり、畑の外へ逃げる準備をしているようだった。`
    ],
    intimidate: [
      `「なにか」は低く身を伏せ、こちらへ向かって威嚇するように毛を逆立てた。`,
      `「なにか」は畝の上で足を止め、一歩も下がらずこちらを睨んでいた。`,
      `小さな影は畑の端まで踏み込むこちらに向かい、威嚇するように低い声を出した。`
    ],
    protect: [
      `「なにか」は荒らした畝の上を行き来し、踏み荒らされた苗の近くを離れなかった。`,
      `「なにか」は作物の間を低く跳ね、畝を守るようにこちらと距離を保っていた。`,
      `「なにか」は荒らした畝の上で足を止め、こちらが近づくたびに苗の方へ身を寄せた。`
    ],
    watch: [
      `「なにか」は逃げも威嚇もせず、こちらの動きだけを追うように姿勢を変えた。`,
      `「なにか」は畝の端で足を止め、こちらを観察しているかのように動きを減らした。`,
      `小さな影は距離を保ったまま、こちらの位置と動きだけを追っていた。`
    ],
    lure: [
      `「なにか」は畑の奥へ下がりながら、こちらを引き込むように畝の間をあけていた。`,
      `「なにか」は一歩下がるたびに奥へ逃げ道を見せ、こちらを畑の中へ誘い込もうとしていた。`,
      `「なにか」は畝の奥へ下がり、こちらが追いかけたくなる隙だけを残していた。`
    ]
  };
  return pickOne(pools[behavior] ?? pools.flee, rng);
}

function battleOpponentPushText(behavior, rng) {
  const pools = {
    flee: [
      `押し返すたび「なにか」は畝の陰へ身を縮め、外側ばかりを向いた。`,
      `「なにか」は抵抗を続けたが、逃げ腰の動きは畑の端へ向かっていた。`
    ],
    intimidate: [
      `「なにか」は低い仕草で威嚇してきたが、圧をかけられると位置を後退させた。`,
      `威嚇は続いたが、「なにか」の足は少しずつ畑の外側へ向いていた。`
    ],
    protect: [
      `「なにか」は荒らした畝の上で足を止め、こちらが近づくたびに苗を押し返すように動いた。`,
      `作物の近くでは「なにか」の動きが強くなり、追い払いは一歩ずつ進んだ。`
    ],
    watch: [
      `「なにか」は逃げずにこちらの動きだけを追い、一歩遅れて位置を変えた。`,
      `牽制の最中も「なにか」はこちらを観察するように、動きを小さく保っていた。`
    ],
    lure: [
      `「なにか」は畑の奥へ下がりながら、こちらを引き込むように畝の間を開けた。`,
      `追い返すたび「なにか」は一度奥へ下がり、畑の中で距離を稼いだ。`
    ]
  };
  return pickOne(pools[behavior] ?? pools.flee, rng);
}

function battleWeaponPushLine(adv, rng) {
  const name = getDisplayName(adv);
  const weapon = adv.weapon;
  if (!weapon) return null;
  const isRanged = weapon.range === "中距離";
  const isBlunt = weapon.type?.includes("鈍器");
  const isShield = weapon.type?.includes("盾");
  const isStaff = weapon.type?.includes("杖");

  if (isRanged) {
    return pickOne([
      `${name}は${weapon.name}で間合いを保ちながら、「なにか」の逃げ道を畑の外へ向けた。`,
      `${name}は${weapon.name}を構え、影が畝から出ないよう牽制した。`
    ], rng);
  }
  if (isBlunt) {
    return pickOne([
      `${name}は${weapon.name}で地面を叩き、音と圧で「なにか」を畑の端まで押し返した。`,
      `${name}は${weapon.name}を振り上げ、怯む「なにか」を畑の外側へ追いやった。`
    ], rng);
  }
  if (isShield) {
    return pickOne([
      `${name}は${weapon.name}で身を低く構え、「なにか」の進路を畑の外へ誘導した。`,
      `${name}は盾を畑の端に向け、小さな影が逃げる方角を狭めた。`
    ], rng);
  }
  if (isStaff) {
    return pickOne([
      `${name}は${weapon.name}で畝を示し、「なにか」が畑の外へ出る道だけを残した。`,
      `${name}は${weapon.name}を地面に向け、追い払いの合図のように一度打ち付けた。`
    ], rng);
  }
  return pickOne([
    `${name}は${weapon.name}を構え、「なにか」を畑の外へ追いやった。`,
    `${name}は${weapon.name}で牽制し、影の動きを畑の端へ向けた。`
  ], rng);
}

function battleOpponentRetreatText(behavior, rng) {
  const pools = {
    flee: [
      `「なにか」は畑の端へ向かう動きが強くなり、すぐ外へ消えかけた。`,
      `逃げ腰の影は、ついに畝から離れて畑の外側へ出た。`
    ],
    intimidate: [
      `威嚇は続いたが、「なにか」は外側へ開いた道を選び始めた。`,
      `「なにか」は最後に一歩踏み込もうとしたが、畑の外へ逃げる方角へ向きを変えた。`
    ],
    protect: [
      `「なにか」は畝から離れ、荒らした場所を振り返ってから畑の外へ出た。`,
      `作物の上から下りた「なにか」は、畑の端へ向かう動きに変わった。`
    ],
    watch: [
      `「なにか」は最後までこちらを見てから、畑の外へ消えた。`,
      `観察するように動いていた「なにか」は、ついに外側の逃げ道を選んだ。`
    ],
    lure: [
      `「なにか」は一度畑の奥へ引いたが、追い返されて外側の逃げ道を選んだ。`,
      `誘い込もうとする動きは続いたが、「なにか」は畑の端へ向かう方向も見せ始めた。`
    ]
  };
  return pickOne(pools[behavior] ?? pools.flee, rng);
}

function battleLanternOpponentText(party, adventurerItemIds, itemIds, isDim, rng) {
  if (!isDim || !itemIds.includes("item_lantern") || rng() < 0.55) return null;
  const holder = party.find((adv) => isHumanAdventurer(adv) && getAdvItemIds(adventurerItemIds, adv.id).includes("item_lantern"))
    ?? humanMembers(party)[0] ?? party[0];
  const name = getDisplayName(holder);
  return pickOne([
    `${name}がランタンを掲げると、「なにか」の輪郭が一瞬はっきり見えた。耳の先が黒い。`,
    `薄暗い畑の中、ランタンの光で「なにか」の背中の線だけが浮かび上がった。`,
    `ランタンの明かりが当たった瞬間、「なにか」は思わず動きを止め、輪郭だけがはっきりした。`
  ], rng);
}

function battleObsSheetMidBattleText(party, adventurerItemIds, behavior, rng) {
  const holder = party.find((adv) => isHumanAdventurer(adv) && getAdvItemIds(adventurerItemIds, adv.id).includes("item_obs_sheet"));
  if (!holder || rng() < 0.65) return null;
  const name = getDisplayName(holder);
  if (behavior === "watch") {
    return `${name}は観察記録票を開き、「なにか」がこちらを見る間だけ動きを書き留めた。`;
  }
  if (behavior === "intimidate") {
    return `${name}は観察記録票に、「なにか」の威嚇の仕草だけを短く書き留めた。`;
  }
  return pickOne([
    `${name}は観察記録票を開き、「なにか」の足跡の向きだけを書き留めた。`,
    `${name}は戦いの最中も観察記録票を手元に置き、影の大きさだけを控えめに記録した。`
  ], rng);
}

// 押し合い・牽制・追い払い（最大2行）
function battlePushRepelText(quest, party, adventurerItemIds, behavior, rng) {
  const lines = [];
  lines.push(battleOpponentPushText(behavior, rng));

  const roles = battleRoleDivisionText(party, rng);
  if (roles.length > 0) lines.push(roles[0]);

  const pusher = bestByTendency(party, "courage");
  const weaponLine = battleWeaponPushLine(pusher, rng);
  if (weaponLine && lines.length < 2) lines.push(weaponLine);

  if (lines.length < 2) {
    const supply = battleSupplyEventText(quest, party, adventurerItemIds, rng);
    if (supply) lines.push(supply);
  }

  if (lines.length === 0) {
    lines.push(`${getDisplayName(pusher)}は「なにか」を畑の外へ追い払うため、前に出た。`);
  }

  return lines.slice(0, 2);
}

function battleStatEventText(party, rng) {
  const humans = humanMembers(party);
  if (!humans.length) return null;
  const stat = pickOne(["courage", "caution", "kindness", "memory", "curiosity"], rng);
  const adv = bestByTendency(party, stat);
  const name = getDisplayName(adv);
  const solo = isSoloHumanParty(party);
  const other = humans.find((member) => member.id !== adv.id);
  const weapon = adv.weapon ?? null;
  const useWeapon = weapon != null && rng() < 0.55;
  const isRanged = weapon?.range === "中距離";
  const isBlunt = weapon?.type?.includes("鈍器");
  const isShield = weapon?.type?.includes("盾");

  if (useWeapon) {
    const weaponPools = {
      courage: isRanged
        ? [
            `${name}は${weapon.name}を手に、「なにか」の正面から間合いを詰めた。`,
            `${name}は${weapon.name}で「なにか」の退路を畑の外側へ向け、そのまま追いやった。`
          ]
        : isBlunt
          ? [
              `${name}は${weapon.name}を構え、怯まず前に踏み込んだ。`,
              `${name}は${weapon.name}で地面を一度叩き、「なにか」を畑の端まで押し返した。`
            ]
          : isShield
            ? [
                `${name}は${weapon.name}で身を低く構え、依頼人の前に立った。`,
                `${name}は盾を畑の端に向け、「なにか」の進路を外側へ誘導した。`
              ]
            : [
                `${name}は${weapon.name}を構え、怯まず前に踏み込んだ。`,
                `${name}は${weapon.name}で地面を一度叩き、「なにか」を畑の端まで押し返した。`
              ],
      caution: [
        `${name}は${weapon.name}を手に間合いを測り、逃げ道が外側を向くよう位置を変えた。`,
        `${name}は${weapon.name}を構えたまま急がず、「なにか」を端へ誘導した。`
      ],
      kindness: solo || !other
        ? [`${name}は${weapon.name}を手に、依頼人を先に退かせてから「なにか」に向き直った。`]
        : [`${name}は${weapon.name}を腰に、${getDisplayName(other)}と依頼人の位置をまず確かめた。`],
      memory: [
        `${name}は${weapon.name}を手に動きながら、「なにか」の跳び方と特徴を頭に記録していた。`,
        `${name}は${weapon.name}の持ち方を変えながら、逃げ方のパターンを観察した。`
      ],
      curiosity: [
        `${name}は${weapon.name}を持ちながら追いたがったが、依頼の目的を優先した。`,
        `${name}は${weapon.name}で足跡を示しながら、「なにか」の正体を考えていた。`
      ]
    };
    return pickOne(weaponPools[stat], rng);
  }

  // 武器なし / 武器非使用時の従来プール
  const pools = {
    courage: [
      `${name}は怯まず前に出て、鍬の柄で地面を強く叩いた。`,
      `${name}は「なにか」の目の前まで踏み込み、退路を畑の外側へ向けた。`,
      `${name}は躊躇なく前へ出た。「なにか」は一瞬だけ動きを止めた。`
    ],
    caution: [
      `${name}は間合いを測り、畑の外へ逃がす道を先に確かめた。深追いはしなかった。`,
      `${name}は「なにか」の動きを読みながら、逃げ道が外側を向くよう位置を変えた。`,
      `${name}は急がなかった。焦りが余分な被害を出すと判断したからだ。`
    ],
    kindness: solo || !other
      ? [
          `${name}は依頼人が畑に入らないよう手で制し、自分だけで畝の外側へ回り込んだ。`,
          `${name}は先に依頼人を畑の端まで下がらせてから、「なにか」に向き直った。`
        ]
      : [
          `${name}は依頼人と${getDisplayName(other)}の位置を確かめ、誰も畑の奥へ踏み込みすぎないようにした。`,
          `${name}は「なにか」よりも先に、踏み荒らされた苗と周囲の安全を確かめた。`
        ],
    memory: [
      `${name}は、耳の先が黒く、泥の跳ね方が妙だったと記録している。`,
      `${name}は「なにか」の跳び方と向き直る癖を観察しながら、頭の中に記録していた。`,
      `${name}は逃げ方のパターンを覚えながら、次の動きを読んで位置を変えた。`
    ],
    curiosity: [
      `${name}は「なにか」が逃げた後の足跡を気にしていた。正体はまだ分からない。`,
      `${name}は追いたかったが、まず畑の被害を止めることを優先した。`,
      `${name}は「なにか」の動きに見覚えがあると感じたが、今は確かめる場ではなかった。`
    ]
  };
  return pickOne(pools[stat], rng);
}

// アクセサリーを持つ冒険者がいれば、低確率で装備品の一文を返す
function battleAccessoryText(party, rng) {
  if (rng() < 0.65) return null; // 35%の確率で出す
  const adv = party.find((a) => a.accessory && isHumanAdventurer(a)) ?? null;
  if (!adv) return null;
  const name = getDisplayName(adv);
  const acc = adv.accessory;
  return pickOne([
    `${name}の${acc.name}が揺れた。それを一瞬確かめてから、次の動きを決めた。`,
    `${acc.name}がふと目に入った。いつもの遠征と変わらない装備だった。`
  ], rng);
}

// 戻り値は string[]。ソロは0〜1行、2人は1行、3人以上は同一冒険者重複なしで最大2行。
function battleRoleDivisionText(party, rng) {
  const humans = humanMembers(party);
  const mina = party.find((a) => a.id === "adv_mina");
  const gadd = party.find((a) => a.id === "adv_gadd");
  const elne = party.find((a) => a.id === "adv_elne");
  const row  = party.find((a) => a.id === "adv_row");
  const nm = (adv) => adv ? getDisplayName(adv) : null;

  if (isSoloHumanParty(party)) {
    if (rng() < 0.40) return []; // 60%の確率で出す
    const adv = humans[0];
    const name = getDisplayName(adv);
    const top = ["courage", "caution", "memory", "kindness", "curiosity"]
      .reduce((best, s) => (adv.tendencies?.[s] ?? 0) > (adv.tendencies?.[best] ?? 0) ? s : best, "courage");
    const soloLines = {
      courage:   `${name}は前に出て圧をかけながら、足元の安全と退路も確かめた。`,
      caution:   `${name}は間合いを測りながら、退路と逃げた先の方角を同時に確認した。`,
      memory:    `${name}は距離を保ちながら、「なにか」の動きと特徴を頭に記録し続けた。`,
      kindness:  `${name}は依頼人が近寄らないよう気を配りながら、自分で対処を進めた。`,
      curiosity: `${name}は正体を確かめたかったが、まず追い払いを優先した。`
    };
    return soloLines[top] ? [soloLines[top]] : [];
  }

  // 2人以上：各IDペアの候補を全部列挙する
  // 各エントリは [line, [advId, advId]] の形で冒険者IDを記録する
  const candidates = [];
  if (row && gadd) candidates.push([`${nm(gadd)}が前に圧をかけ、${nm(row)}は退路をふさがない位置でその横に立った。`, [gadd.id, row.id]]);
  if (row && mina) candidates.push([`${nm(row)}が仲間の前に立ち、${nm(mina)}はその背後で足跡と逃げた方角を記録した。`, [row.id, mina.id]]);
  if (row && elne) candidates.push([`${nm(row)}が畑の入口側を守り、${nm(elne)}は依頼人と苗の被害を確認した。`, [row.id, elne.id]]);
  if (gadd && mina) candidates.push([`${nm(gadd)}が前に出ると、${nm(mina)}はその背後で逃げ道の向きを記録した。`, [gadd.id, mina.id]]);
  if (gadd && elne) candidates.push([`${nm(gadd)}が畑の端まで「なにか」を押し返すあいだ、${nm(elne)}は依頼人を畑の外へ下がらせた。`, [gadd.id, elne.id]]);
  if (mina && elne) candidates.push([`${nm(mina)}が足跡の方角を確認し、${nm(elne)}は踏み荒らされた苗の被害を見渡した。`, [mina.id, elne.id]]);

  if (candidates.length === 0) {
    // ID に合致しない組み合わせ（フォールバック）
    const front = bestByTendency(party, "courage");
    const rest = humans.filter((a) => a.id !== front.id);
    if (rest.length > 0) {
      const rec = bestByTendency(rest, "memory");
      return [`${getDisplayName(front)}が前に出て距離を詰め、${getDisplayName(rec)}はその動きと「なにか」の反応を記録した。`];
    }
    return [];
  }

  // シャッフルして、使用済み冒険者IDが重複しない行を最大 (humans.length >= 3 ? 2 : 1) 行取る
  const maxLines = humans.length >= 3 ? 2 : 1;
  const shuffled = [...candidates].sort(() => rng() - 0.5);
  const picked = [];
  const usedIds = new Set();
  for (const [line, ids] of shuffled) {
    if (ids.every((id) => !usedIds.has(id))) {
      picked.push(line);
      ids.forEach((id) => usedIds.add(id));
    }
    if (picked.length >= maxLines) break;
  }
  return picked;
}

function battleObservationRecordText(party, adventurerItemIds, rng) {
  const holder = party.find((adv) => isHumanAdventurer(adv) && getAdvItemIds(adventurerItemIds, adv.id).includes("item_obs_sheet"));
  if (!holder) return null;
  const name = getDisplayName(holder);
  return pickOne([
    `${name}は観察記録票に、耳の先が黒かったことだけを書き添えている。`,
    `${name}は観察記録票に、足跡の向きと逃げた先を短く書き留めた。`,
    `報告書には、${name}の記録として泥の跳ね方と小さな足跡だけが残っている。`
  ], rng);
}

function battleOutcomeLines(party, adventurerItemIds, behavior, rng, tensionValue = 50) {
  const solo = isSoloHumanParty(party);
  const subject = partySubject(party);
  const humans = humanMembers(party);
  const statPool = humans.length > 0 ? humans : party;
  const hasObsSheet = statPool.some((adv) =>
    getAdvItemIds(adventurerItemIds, adv.id).includes("item_obs_sheet")
  );

  // 挙動に応じた結果（優先度：lure / watch を先に）
  if (behavior === "lure" && rng() < 0.55) {
    return pickOne([
      [`「なにか」は畑の奥まで一度引き込まれてから、外へ抜けていった。`, `追い払いはできたが、奥の畝にも新しい足跡が残っている。`],
      [`${subject}は誘い込みに乗らず、端から追い返した。「なにか」は畑の外へ出た。`, `畑の被害はそこで止まっている。`]
    ], rng);
  }
  if (behavior === "watch" && rng() < 0.50) {
    return pickOne([
      [`「なにか」は畑の外へ消えた。`, `正体は掴めないままだ。観察されていた側があるのか、報告書には見落としがあった気配だけが残っている。`],
      [`「なにか」は逃げ去った。`, hasObsSheet
        ? `観察記録票には動きは残ったが、正体を特定する情報は足りなかった。`
        : `こちらを見ていた相手の正体は、結局はっきりしなかった。`]
    ], rng);
  }
  if (behavior === "flee" && rng() < 0.45) {
    const actor = solo ? getDisplayName(humans[0]) : subject;
    return pickOne([
      [`「なにか」は逃げ腰のまま、畑の外へ消えていった。`, `畑の被害はそこで止まっている。依頼は無事に片づいた。`],
      [`${actor}は逃げ腰の「なにか」を畑の外まで追い払った。`, `畑の被害はそこで止まっている。`]
    ], rng);
  }

  // 最も高いパラメータで結果パターンを選ぶ
  const stats = ["caution", "courage", "memory", "curiosity", "kindness"];
  const dominant = stats.reduce((best, s) => {
    const bv = statPool.reduce((mx, a) => Math.max(mx, a.tendencies?.[best] ?? 0), 0);
    const sv = statPool.reduce((mx, a) => Math.max(mx, a.tendencies?.[s] ?? 0), 0);
    return sv > bv ? s : best;
  }, "courage");

  // パターン1：押し返し成功（courage 優位 or デフォルト）
  if (dominant === "courage") {
    return pickOne([
      [`「なにか」は畑の外へ逃げていった。`, `畑の被害はそこで止まっている。`],
      [`${subject}は「なにか」を畑の端まで強く押し返した。「なにか」は戻らなかった。`, `畑の被害はそこで止まっている。`]
    ], rng);
  }

  // パターン2：正体不明・記録優先（memory or curiosity 優位）
  if (dominant === "memory" || dominant === "curiosity") {
    const recorder = bestByTendency(party, dominant);
    const rname = getDisplayName(recorder);
    if (hasObsSheet) {
      // 観察記録票を持参している場合は記録済みの文体
      return pickOne([
        [`「なにか」は森の方へ逃げたが、正体は分からないままだった。`, `${rname}の観察記録票には、足跡と逃げた方角が書き留められている。`],
        [`「なにか」は道の外へ消えた。正体は未確定だが、足跡と逃げた方角は記録に残っている。`, `畑の被害はそこで止まっている。`]
      ], rng);
    } else {
      // 観察記録票を持っていない場合だけ「次回持参すべき」を出す
      return pickOne([
        [`「なにか」は森の方へ逃げたが、正体は分からないままだった。`, `${rname}は、次回は観察記録票を持参すべきだと報告書に書き添えている。`],
        [`「なにか」は道の外へ消えた。正体は未確定だが、足跡と逃げた方角は記録に残っている。`, `畑の被害はそこで止まっている。`]
      ], rng);
    }
  }

  // パターン3：深追いせず・安全確認優先（caution or kindness 優位）
  return pickTensionLines([
    [`${subject}は畑の外まで追い払ったところで足を止めた。`, `依頼は達成したが、巣や出どころの確認は次回に回された。`],
    [`「なにか」は畑の外へ出た。${solo ? "深追いはしなかった。" : `${partyActorSubject(party)}は深追いせず、その場で状況を確認した。`}`, `畑の被害はそこで止まっている。`],
    { lines: [`「なにか」は畑の外へ消えた。`, `深追いはせず、畑の奥の確認は次回に回された。`], minTension: 40, maxTension: 70 }
  ], tensionValue, rng);
}

function battleWithdrawalText(party, rng, tensionValue = 50) {
  if (rng() < 0.12) return null; // 約88%の確率で出す
  const stat = pickOne(["caution", "courage", "kindness", "memory", "curiosity"], rng);
  const adv = bestByTendency(party, stat);
  const name = getDisplayName(adv);
  const solo = isSoloHumanParty(party);
  const other = humanMembers(party).find((m) => m.id !== adv.id);

  const lines = {
    caution: [
      `${name}は深追いせず、「なにか」が畑の外へ出たところで足を止めた。`,
      `${name}は退路を確認してから引き返した。畑の中で見失うよりも、安全を取る判断だ。`,
      { text: `${name}は畝の奥まで踏み込まないよう、自分の位置を引き戻した。`, minTension: 40, maxTension: 70 }
    ],
    courage: [
      `${name}はもう一歩前に出ようとしたが、依頼は追い払いだと思い直してその場で止まった。`,
      `${name}は畑の外まで強く押し返したところで足を止めた。依頼は追い払いであって、討伐ではない。`
    ],
    kindness: solo || !other
      ? [
          `${name}は踏み荒らされた苗と怪我人がいないことを確認してから、作業を切り上げた。`,
          `${name}は依頼人の安全を先に確かめ、そこで引き返すことにした。`
        ]
      : [
          `${name}は${getDisplayName(other)}の無事を確かめてから、作業を切り上げた。`,
          `${name}は踏み荒らされた苗と怪我人の有無を確認し、そこで作業を切り上げた。`
        ],
    memory: [
      `${name}は追跡せず、足跡と逃げた方向を記録した。追いかけても得られる情報は少ないと判断した。`,
      `${name}は逃げた方角を記録し、追跡は次の依頼に回すべきだと判断した。`
    ],
    curiosity: [
      `${name}は追いたがったが、今回の依頼は畑の被害を止めることだと思い直した。`,
      `${name}は「なにか」の正体が気になったが、それは次回の仕事だとメモだけ残した。`,
      { text: `${name}は正体を確かめたかったが、畑の奥へ誘い込まれる動きには乗らなかった。`, minTension: 45, maxTension: 75 }
    ]
  };

  return pickTensionOne(lines[stat], tensionValue, rng);
}

function battleTensionReactionText(party, tensionValue, rng) {
  if (rng() < 0.45) return null;
  const adv = bestByTendency(party, tensionValue >= 55 ? "caution" : "courage");
  const name = getDisplayName(adv);
  return pickTensionOne([
    { text: `${name}は畝の間で位置を取り直し、依頼人の背後を空けた。`, minTension: 35, maxTension: 65 },
    { text: `${name}は短く息を吐き、次の一歩を決めた。`, minTension: 50, maxTension: 80 },
    { text: `${name}は冗談を言う余裕はなかった。`, minTension: 75 },
    { text: `${name}は笑う暇もなく、影の動きだけを追った。`, minTension: 80 }
  ], tensionValue, rng);
}

function generateBattleLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const behavior = pickMysteryBehavior(rng);
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const tensionValue = context.tensionValue ?? 50;
  const isNight = context.departConditions?.timeOfDay === "夜";
  const isDim = isNight || ["霧", "小雨"].includes(context.departConditions?.weather);

  const logs = [];
  // 1. 遭遇
  logs.push(battleEncounterText(rng));
  // 2. 相手の様子
  logs.push(battleOpponentEventText(behavior, rng));
  const lanternLine = battleLanternOpponentText(party, adventurerItemIds, itemIds, isDim, rng);
  if (lanternLine) logs.push(lanternLine);
  // 3. 冒険者の対応
  logs.push(battleStatEventText(party, rng));
  const tensionLine = battleTensionReactionText(party, tensionValue, rng);
  if (tensionLine) logs.push(tensionLine);
  // ★ 2026-07-31：結末は simulateBattle が決めるようになった。押し切れなかったときに
  //   「追い払った」文が出ないよう、ここから先は交戦できたかどうかで切る。
  const battleOutcome = context.battleOutcome ?? "victory";
  if (battleOutcome === "withdraw_first") return logs; // 挑まずに引き返した＝押し合いに入っていない
  // 4. 押し合い・牽制・追い払い
  battlePushRepelText(quest, party, adventurerItemIds, behavior, rng).forEach((line) => logs.push(line));
  const obsMid = battleObsSheetMidBattleText(party, adventurerItemIds, behavior, rng);
  if (obsMid) logs.push(obsMid);
  if (battleOutcome !== "victory") return logs; // 押し切れなかった＝相手が退く行と結果行は書かない
  // 4→5. 相手が退き始める
  logs.push(battleOpponentRetreatText(behavior, rng));
  // 5. 切り上げ判断
  const withdrawal = battleWithdrawalText(party, rng, tensionValue);
  if (withdrawal) logs.push(withdrawal);
  // 6. 結果
  const outcomeLines = battleOutcomeLines(party, adventurerItemIds, behavior, rng, tensionValue);
  outcomeLines.forEach((line) => logs.push(line));
  const observation = battleObservationRecordText(party, adventurerItemIds, rng);
  if (observation) logs.push(observation);
  return logs;
}

// 納屋の討伐依頼専用ログ（現場確認→敵の痕跡→遭遇→交戦→討伐判断→結果）
function generateBarnHuntLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const solo = isSoloHumanParty(party);
  const subject = partySubject(party);
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const tensionValue = context.tensionValue ?? 50;
  const hasLantern = itemIds.includes("item_lantern");
  const hasBandage = itemIds.includes("item_bandage");
  const hasWhistle = itemIds.includes("item_whistle");
  const logs = [];

  // 1. 現場確認
  logs.push(pickOne([
    `納屋の戸を開けると、藁の山と古い飼葉桶の陰に、引っかいたような傷跡が残っていた。`,
    `依頼人に案内された納屋は薄暗く、隅の木材には鋭い歯形がいくつも残っていた。`
  ], rng));

  // 2. 敵の痕跡
  logs.push(hasLantern
    ? pickOne([
        `ランタンの明かりを当てると、藁の上に乾いた跡と小さな足跡が浮かび上がった。`,
        `灯りで照らすと、飼葉桶の縁に細かい歯形がはっきり見えた。`
      ], rng)
    : pickOne([
        `薄暗い納屋の中では、足跡の細部までは見分けられなかった。気配だけが濃く残っていた。`,
        `手探りで確かめると、木材の表面がささくれるほど噛まれていた。`
      ], rng));

  // 3. 遭遇
  logs.push(pickTensionOne([
    `藁の山が大きく揺れ、「なにか」が低い唸り声とともに飛び出した。`,
    `飼葉桶の陰から、「なにか」が牙をむき出しにして姿を見せた。`,
    `物音に気づいた「なにか」が、こちらへ向き直り低く身構えた。`,
    { text: `唸り声だけが先に聞こえ、次の一瞬で「なにか」が飛び出した。`, minTension: 70 },
    { text: `暗い納屋の中で、牙の光だけが一瞬見えた。`, minTension: 80 }
  ], tensionValue, rng));

  // ★ 2026-07-31：結末は simulateBattle が決める。仕留められなかったときに「動きが止まった」が
  //   出ないよう、交戦できたか・押し切れたかでここから先を切る。
  const battleOutcome = context.battleOutcome ?? "victory";
  if (battleOutcome === "withdraw_first") return logs; // 挑まずに引き返した＝交戦していない

  // 4. 交戦
  const fighter = bestByTendency(party, "courage");
  const fname = getDisplayName(fighter);
  const weapon = fighter.weapon;
  if (weapon) {
    const isRanged = weapon.range === "中距離";
    const isBlunt = weapon.type?.includes("鈍器");
    const isShield = weapon.type?.includes("盾");
    const isStaff = weapon.type?.includes("杖");
    if (isRanged) {
      logs.push(`${fname}は${weapon.name}で間合いを取り、飛びかかってくる「なにか」を牽制した。`);
    } else if (isBlunt) {
      logs.push(`${fname}は${weapon.name}を振るい、「なにか」の突進を真正面から受け止めた。`);
    } else if (isShield) {
      logs.push(`${fname}は${weapon.name}で身を守りながら、「なにか」の牙を弾き返した。`);
    } else if (isStaff) {
      logs.push(`${fname}は${weapon.name}を構え、「なにか」の動きを止めようと足元を突いた。`);
    } else {
      logs.push(`${fname}は${weapon.name}を構え、「なにか」と正面から渡り合った。`);
    }
  } else {
    logs.push(`${fname}は怯まず前に出て、「なにか」と取っ組み合った。`);
  }
  const barnTensionLine = pickTensionOne([
    { text: `${fname}は言葉を減らし、武器だけを構え直した。`, minTension: 65 },
    { text: `誰も叫ばなかった。納屋の中は牙と息だけが残っていた。`, minTension: 80 }
  ], tensionValue, rng);
  if (barnTensionLine) logs.push(barnTensionLine);
  // ★ 包帯の行は、戦闘で実際に手当てがあったときだけ書く（2026-09-12・EX-082）。
  //   持っているだけで書くと、同じ報告書に「封を切られないまま戻ってきた」が並ぶ（実測12%）。
  //   抽選（rng）は条件の中で先に済ませるので、乱数の消費は変わらない。
  if (hasBandage && rng() < 0.5 && context.battleHealed === true) {
    logs.push(`牙が掠めた腕に、すぐ包帯が巻かれた。傷は浅かった。`);
  }
  if (!solo) {
    const mina = party.find((a) => a.id === "adv_mina");
    const gadd = party.find((a) => a.id === "adv_gadd");
    const elne = party.find((a) => a.id === "adv_elne");
    const row = party.find((a) => a.id === "adv_row");
    const nm = (adv) => (adv ? getDisplayName(adv) : null);
    const roleCandidates = [];
    if (gadd && row) roleCandidates.push(`${nm(gadd)}が正面で「なにか」を抑え、${nm(row)}は逃げ場をふさぐように戸口側へ回った。`);
    if (gadd && mina) roleCandidates.push(`${nm(gadd)}が押さえつけるあいだ、${nm(mina)}は隙を見て隙間を狙った。`);
    if (gadd && elne) roleCandidates.push(`${nm(gadd)}が前で受け止め、${nm(elne)}はすぐ手当てできるよう位置を整えた。`);
    if (row && elne) roleCandidates.push(`${nm(row)}が戸口をふさぎ、${nm(elne)}は仲間に怪我がないか確かめた。`);
    if (roleCandidates.length > 0) logs.push(pickOne(roleCandidates, rng));
  }
  if (hasWhistle && rng() < 0.4) {
    logs.push(`${solo ? fname : "誰か"}が短く笛を鳴らし、「なにか」の動きを一瞬乱した。`);
  }
  if (battleOutcome !== "victory") return logs; // 仕留められなかった＝討伐判断と結果行は書かない

  // 5. 討伐判断
  logs.push(pickTensionOne([
    solo
      ? `${fname}は追い払うだけでは依頼を終えられないと判断し、最後まで仕留めることを選んだ。`
      : `${partyActorSubject(party)}は「ここで終わらせる」と判断し、追い払いではなく仕留める方を選んだ。`,
    { text: solo
        ? `${fname}は一言も増やさず、最後の一撃だけを選んだ。`
        : `${partyActorSubject(party)}は短く合図を交わし、ここで終わらせる方を選んだ。`, minTension: 70 },
    { text: solo
        ? `${fname}は退路を確認してから、仕留める手だけを残した。`
        : `${partyActorSubject(party)}は退路を確かめたうえで、仕留める判断に踏み切った。`, minTension: 80 }
  ], tensionValue, rng));

  // 6. 結果
  logs.push(pickTensionOne([
    `「なにか」の動きが止まった。正体は分からないままだが、納屋を脅かしていた気配は消えた。`,
    { text: `「なにか」の動きが止まった。納屋に残っていた気配だけが、静かに薄れていった。`, minTension: 65 },
    { text: `動きが止まった。誰も正体までは言わなかった。`, minTension: 80 }
  ], tensionValue, rng));

  return logs;
}

// 戦闘依頼（畑の追い払い／納屋の討伐）の結末（2026-07-31）。
// ★ simulateBattle の outcome をそのまま結末に写す。データ（enemyId）とロジックが食い違っていた
//   状態を解消するためで、勝てば従来どおり、押し切れなければ中止・失敗になる。
// 戦闘依頼（畑の追い払い／納屋の討伐）の結末（2026-07-31）。
// ★ simulateBattle の outcome をそのまま結末に写す。データ（enemyId）とロジックが食い違っていた
//   状態を解消するためで、勝てば従来どおり、押し切れなければ中止・失敗になる。
//   文面は data-outcomes.js にある（2026-08-01・段階2）。
function questBattleOutcomeText(quest, battleOutcome, party) {
  const key = battleOutcome === "victory" ? "victory"
    : (battleOutcome === "withdraw_first" || battleOutcome === "withdraw_emergency") ? "withdraw"
      : "defeat";
  return questOutcomeText(quest.id, key, party, []);
}

// ★ 生きた呼び出しは v2 の昼ルート（`generateNightLightDayLogs`）1箇所だけで、**`isNight` は false 固定**。
//   つまり下の `if (hasLantern)` 以下（夜・ランタンあり／なし）は**いま到達しない**（2026-09-14・EX-096）。
//   ⚠️ **死蔵に見えても消さないこと**——夜道 v1 を戻すときに要る本文で、退避の一部として残している
//   （`data-quests.js` の `masterQuestsRetired` を参照）。
function lightInvestigationResponseText(party, isNight, hasLantern, rng) {
  const stat = pickOne(["caution", "memory", "curiosity", "courage", "kindness"], rng);
  const adv = bestByTendency(party, stat);
  const name = getDisplayName(adv);
  const solo = isSoloHumanParty(party);
  const other = humanMembers(party).find((member) => member.id !== adv.id);
  const withOther = !solo && other;

  if (!isNight) {
    if (stat === "memory") return `${name}は人の足跡と荷車の跡だけを記録した。灯りにつながる痕跡は見つからなかった。`;
    if (stat === "caution") return `${name}は道の曲がり角と帰り道を確認したが、昼の調査では危険な点はなかった。`;
    return `${name}は道端の草や古い轍を確かめた。異常と呼べるものは残っていなかった。`;
  }

  if (hasLantern) {
    if (stat === "caution") return `${name}はランタンの明かりを足元に落とし、帰り道の轍を見失わない位置で調査を止めた。`;
    if (stat === "memory") return `${name}は灯りが見えた位置と、消えた方角を報告書に書き込んだ。`;
    if (stat === "curiosity") return withOther
      ? `${name}は近づきたがったが、${getDisplayName(other)}が帰り道を示して距離を保たせた。`
      : `${name}は近づきたい気持ちを抑え、見える距離から灯りの揺れ方だけを観察した。`;
    if (stat === "courage") return `${name}は前に出ようとしたが、ランタンの届く範囲を越えないところで足を止めた。`;
    return withOther
      ? `${name}は${getDisplayName(other)}の足元を気にし、暗い方へ寄りすぎないよう位置を直した。`
      : `${name}は足元を確かめながら、無理に暗がりへ踏み込まない判断をした。`;
  }

  if (stat === "caution") return `${name}は足元と帰り道が不安定だと判断し、深追いを避けた。`;
  if (stat === "memory") return `${name}は灯りが見えた方角だけを記録し、接近調査は次回に回した。`;
  if (stat === "curiosity") return `${name}は灯りの正体を気にしていたが、暗さのためそれ以上は近づかなかった。`;
  if (stat === "courage") return `${name}は一歩前に出たが、足元が見えないためそこで止まった。`;
  return withOther
    ? `${name}は${getDisplayName(other)}の足元を確かめ、無理に進まないよう促した。`
    : `${name}は無理をせず、見える範囲の情報だけを持ち帰ることにした。`;
}

function bridgeRepairOutcomeText(outcome, party, rng) {
  return questOutcomeText("quest_old_bridge_repair", outcome, party, []);
}

function churchPatrolOutcomeText(outcome, party, rng, depart = null) {
  return questOutcomeText("quest_church_patrol", outcome, party, [], undefined, depart);
}

function generateChurchPatrolLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const weather = context.departConditions?.weather ?? "晴れ";
  const timeOfDay = context.departConditions?.timeOfDay ?? "昼";
  const tensionValue = context.tensionValue ?? 35;
  const pick = (list) => pickTensionOne(list, tensionValue, rng);
  const nm = (adv) => adv ? getDisplayName(adv) : null;
  const subject = partySubject(party);
  const scout = findByTrait(party, "job", "斥候");
  const row = party.find((a) => a.id === "adv_row");
  const mina = party.find((a) => a.id === "adv_mina");
  const elne = party.find((a) => a.id === "adv_elne");
  const careful = findByTrait(party, "personality", "慎重");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);
  const logs = [];

  logs.push(pick([
    `${quest.area}に着いた。道端の花壇は手入れされ、祈りの跡だけが静かに残っていた。`,
    `辺境教会の外縁へ向かうと、風に鐘の音が一度だけ届き、すぐに静けさに戻った。`,
    `${partyActorSubject(party)}は礼拝堂の扉を遠くから確かめ、柵の向こうから巡回を始めた。`
  ]));

  logs.push(pick([
    `花壇の土は湿り気がなく、最近まで水をやった跡が残っていた。`,
    `巡礼路の石畳には、古い足跡より新しい轍は見当たらなかった。`,
    `境界の外側には、野獣の足跡だけが薄く残っていた。`
  ]));

  if (weather === "小雨" || weather === "雨") {
    logs.push({ tag: "weather", text: pick([
      `小雨で巡礼路が滑りやすく、鐘楼の足元だけ念入りに確かめた。`,
      `雨に濡れた花壇の縁に、人の足跡は新しく残っていなかった。`
    ]) });
  } else if (weather === "霧") {
    logs.push({ tag: "weather", text: `霧の向こうで礼拝堂の灯りだけが、いつもより長く見えた。` });
  }

  const work = [];
  if (mina && isHumanAdventurer(mina)) work.push(`${nm(mina)}は柵の緩みと巡礼路の段差を順に確かめた。`);
  else if (scout && isHumanAdventurer(scout)) work.push(`${nm(scout)}は柵の緩みと巡礼路の段差を順に確かめた。`);

  if (row && isHumanAdventurer(row)) work.push(`${nm(row)}は鐘楼の足元と礼拝堂外縁の足場を見回った。`);
  else if (careful && isHumanAdventurer(careful) && !work.some((line) => line.includes(nm(careful)))) {
    work.push(`${nm(careful)}は鐘楼の足元と礼拝堂外縁の足場を見回った。`);
  }

  if (elne && isHumanAdventurer(elne)) work.push(`${nm(elne)}は花壇の周りと祈りの跡を、無理に触れずに確かめた。`);

  while (work.length > 2) work.splice(Math.floor(rng() * work.length), 1);
  work.forEach((line) => logs.push(line));

  if (timeOfDay === "夜" || timeOfDay === "夕方" || weather === "霧") {
    logs.push(pick([
      `外縁の道で、消えかけた灯りのような揺れが一度だけ見えた。近づく前に消えた。`,
      `夜明け前に見えたという話の場所で、${partyActorSubject(party)}は足元と帰り道だけを確かめた。`
    ]));
  }

  if (elsie) {
    logs.push(pick([
      `エルシーは花壇の前で足を止め、礼拝堂の方角だけを見ていた。`,
      `エルシーは鐘楼の下で立ち止まり、風に揺れる鐘の音だけを耳にしていた。`,
      `エルシーは境界の外側で鼻を低くし、足跡の匂いを短く確かめた。`,
      `エルシーは鐘楼の上の方を見上げたが、吠えずに振り返った。`
    ]));
  }

  if (itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    logs.push(`${holderName("item_map")}は地図で巡礼路と裏手の林の境界を確かめ、巡回順を決めた。`);
  }
  if (itemIds.includes("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather)) {
    logs.push(`${holderName("item_whistle")}は笛を短く吹き、外縁で迷子がいないか周囲に合図した。`);
  }
  if (itemIds.includes("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather)) {
    logs.push(`${holderName("item_bandage")}は柵の縛り目に包帯を巻き、緩みの目印にした。`);
  }
  if (itemIds.includes("item_pot") && canUseItemInQuest(quest, "item_pot", weather)) {
    logs.push(`${holderName("item_pot")}は花壇の脇で水を汲み、乾きかけた土を一度だけ潤した。`);
  }
  const isDim = timeOfDay === "夕方" || timeOfDay === "夜";
  if (itemIds.includes("item_lantern") && canUseItemInQuest(quest, "item_lantern", weather) && (isDim || weather === "霧")) {
    logs.push(`${holderName("item_lantern")}はランタンで巡礼路の段差と柵の緩みを照らし、無理に近づかず確認した。`);
  }

  logs.push(pick([
    `最後にもう一度、礼拝堂外縁と帰り道だけを確かめた。`,
    `大きな騒ぎのない静かな巡回だった。それでも、記録としては十分だった。`,
    `鐘は鳴らず、花の匂いだけが残ったまま、${subject}は門へ戻った。`
  ]));

  return logs;
}

function generateBridgeRepairLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const weather = context.departConditions?.weather ?? "晴れ";
  const tensionValue = context.tensionValue ?? 50;
  const pick = (list) => pickTensionOne(list, tensionValue, rng);
  const nm = (adv) => adv ? getDisplayName(adv) : null;
  const row = party.find((a) => a.id === "adv_row");
  const gadd = party.find((a) => a.id === "adv_gadd");
  const mina = party.find((a) => a.id === "adv_mina");
  const elne = party.find((a) => a.id === "adv_elne");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const warrior = findByTrait(party, "job", "戦士");
  const scout = findByTrait(party, "job", "斥候");
  const caregiver = findByTrait(party, "personality", "世話焼き");
  const careful = findByTrait(party, "personality", "慎重");
  const logs = [];

  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);

  logs.push(pick([
    `村はずれの小川に着くと、古い小橋の板が一枚浮いていた。`,
    `${quest.area}に着いた。古い小橋は手すりの一部が緩み、中央の板が沈んでいた。`
  ]));

  logs.push(pick([
    `水音は穏やかだったが、橋の中央だけ踏むと少し沈む。`,
    `小川の水音は低く、橋脚の根元にはぬかるんだ足跡が残っていた。`,
    `手すりの釘が二本抜けており、板の端が水面に近い。`
  ]));

  if (weather === "小雨" || weather === "雨") {
    logs.push({ tag: "weather", text: pick([
      `小雨で板が滑りやすく、岸のぬかるみも深かった。足場を確かめてから作業を始めた。`,
      `雨で手すりが濡れ、釘の緩みが目立った。急がず、一か所ずつ確認することにした。`
    ]) });
  } else if (weather === "風が強い") {
    logs.push({ tag: "weather", text: `風で古い手すりがきしむ。板を叩く前に、橋全体の揺れを確かめた。` });
  }

  const work = [];
  if (row) work.push(`${nm(row)}は先に橋へ乗らず、岸側から板の緩みを確かめた。`);
  else if (warrior && isHumanAdventurer(warrior)) work.push(`${nm(warrior)}は先に橋へ乗らず、岸側から板の緩みを確かめた。`);

  if (gadd) work.push(`${nm(gadd)}は傷んだ板を外し、使える釘だけを別に集めた。`);
  else if (warrior && isHumanAdventurer(warrior)) work.push(`${nm(warrior)}は傷んだ板を外し、手元の釘を確かめながら交換を進めた。`);

  if (mina) work.push(`${nm(mina)}は迂回路と通行人の足跡を確認し、修理中に人が渡らないよう声をかけた。`);
  else if (scout && isHumanAdventurer(scout)) work.push(`${nm(scout)}は迂回路と足跡を確かめ、作業中に橋へ近づかないよう手で制した。`);

  if (elne) work.push(`${nm(elne)}は作業後、手を擦った者がいないか確かめてから道具を片付けた。`);
  else if (caregiver && isHumanAdventurer(caregiver)) work.push(`${nm(caregiver)}は作業のあいだ、手すりに触れた者の手を確かめ、擦れがないか見た。`);

  if (careful && isHumanAdventurer(careful) && !work.some((line) => line.includes(nm(careful)))) {
    work.push(`${nm(careful)}は釘の抜けと板の反りを一つずつ記録しながら、足場の危ない場所に印を付けた。`);
  }

  while (work.length > 3) work.splice(Math.floor(rng() * work.length), 1);
  work.forEach((line) => logs.push(line));

  if (elsie) {
    logs.push(pick([
      `エルシーは橋のたもとで耳を立て、水音と足音のする方を交互に見ていた。`,
      `エルシーは岸の草むらで鼻を鳴らし、小川の匂いをしばらく追っていた。`,
      `エルシーは橋のたもとで伏せ、作業の合図があるまで動かなかった。`
    ]));
  }

  if (itemIds.includes("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather)) {
    const h = holderName("item_bandage");
    logs.push(pick([
      `${h}は包帯を板の仮止めに使い、緩んだ端を結んで目印にした。`,
      `${h}が持っていた包帯を手すりの当たりに巻き、作業中の目印に使った。`
    ]));
  }
  if (itemIds.includes("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather)) {
    logs.push(`${holderName("item_whistle")}は笛を短く吹き、通行人に橋を渡らないよう合図した。`);
  }
  if (itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    logs.push(`${holderName("item_map")}は古地図で旧道と迂回路を確かめ、修理中の誘導先を決めた。`);
  }
  if (itemIds.includes("item_pot") && canUseItemInQuest(quest, "item_pot", weather)) {
    logs.push(`${holderName("item_pot")}は携帯鍋で薄いお湯を沸かし、冷えた手を温めてから作業を再開した。`);
  }
  const isDim = context.departConditions?.timeOfDay === "夕方" || context.departConditions?.timeOfDay === "夜";
  if (itemIds.includes("item_lantern") && canUseItemInQuest(quest, "item_lantern", weather) && (isDim || weather === "霧")) {
    logs.push(`${holderName("item_lantern")}はランタンを橋下に落とし、腐った板の桁を照らして確認した。`);
  }

  logs.push(pick([
    `最後にもう一度、橋板の浮きと手すりの揺れを確認した。`,
    `作業を終えたあと、荷車を通す前に徒歩での確認を行った。`,
    `報告書用に、危ない板の位置だけ印をつけておいた。`
  ]));

  return logs;
}

function herbDeliveryOutcomeText(outcome, party, rng, depart = null) {
  return questOutcomeText("quest_herb_delivery", outcome, party, [], undefined, depart);
}

function generateHerbDeliveryLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const weather = context.departConditions?.weather ?? "晴れ";
  const tensionValue = context.tensionValue ?? 50;
  const pick = (list) => pickTensionOne(list, tensionValue, rng);
  const nm = (adv) => adv ? getDisplayName(adv) : null;
  const row = party.find((a) => a.id === "adv_row");
  const gadd = party.find((a) => a.id === "adv_gadd");
  const mina = party.find((a) => a.id === "adv_mina");
  const elne = party.find((a) => a.id === "adv_elne");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const scout = findByTrait(party, "job", "斥候");
  const herbalist = findByTrait(party, "job", "薬草師");
  const caregiver = findByTrait(party, "personality", "世話焼き");
  const careful = findByTrait(party, "personality", "慎重");
  const warrior = findByTrait(party, "job", "戦士");
  const logs = [];

  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);

  logs.push(pick([
    `調合所で受け取った薬草包みは、思ったより軽かったが、強く揺らすと中身が崩れそうだった。`,
    `村の調合所で包みを受け取った。結び目は丁寧だが、道中の揺れには弱そうだった。`
  ]));

  logs.push(pick([
    `${partyActorSubject(party)}は道すがら、納品書と宛先をもう一度確かめた。`,
    `出発前に、診療所の表札と街道の分岐をもう一度読み直した。`
  ]));

  if (weather === "小雨" || weather === "雨") {
    logs.push({ tag: "weather", text: pick([
      `小雨が降り始め、街道の端はぬかるんでいた。包みを胸の高さに抱え、歩幅を狭めた。`,
      `雨で荷紐が湿り、包みの外布に水気が移りやすかった。`
    ]) });
  } else if (weather === "風が強い") {
    logs.push({ tag: "weather", text: `風で包みの布がはためいた。歩くたびに荷が揺れないよう、手を添えて進んだ。` });
  } else if (weather === "霧") {
    logs.push({ tag: "weather", text: `霧で分岐が見えにくかったが、足元の轍を頼りに進んだ。` });
  } else {
    logs.push(pick([
      `街道は乾いていたが、橋の手前だけぬかるみが残っていた。`,
      `道中、荷車の轍と歩行者の足跡が混ざり、足場に注意が必要だった。`
    ]));
  }

  const work = [];
  if (mina) work.push(`${nm(mina)}は宛先の診療所と街道の分岐を確認し、遠回りでもぬかるみの少ない道を選んだ。`);
  else if (scout && isHumanAdventurer(scout)) work.push(`${nm(scout)}は分岐と迂回路を確かめ、荷が揺れにくい道を選んだ。`);

  if (elne) work.push(`${nm(elne)}は薬草包みの結び目を確かめ、湿気が入らないよう布をかけ直した。`);
  else if (herbalist && isHumanAdventurer(herbalist)) work.push(`${nm(herbalist)}は包みの結び目と乾き具合を確かめ、布の端を整えた。`);

  if (gadd) work.push(`${nm(gadd)}は荷を片側に寄せず、両手で抱えるようにして歩いた。`);
  else if (warrior && isHumanAdventurer(warrior)) work.push(`${nm(warrior)}は荷を両手で支え、段差のたびに足を止めた。`);

  if (row) work.push(`${nm(row)}は橋や段差の前で立ち止まり、荷物を持つ者が足を取られないよう先に足場を確かめた。`);
  else if (careful && isHumanAdventurer(careful) && !work.some((line) => line.includes(nm(careful)))) {
    work.push(`${nm(careful)}は段差の前で足場を確かめ、包みが揺れない位置を先に示した。`);
  }

  while (work.length > 3) work.splice(Math.floor(rng() * work.length), 1);
  work.forEach((line) => logs.push(line));

  if (elsie) {
    logs.push(pick([
      `エルシーは薬草の匂いが気になるのか、包みの近くで一度だけ鼻を鳴らした。`,
      `エルシーは休むたびに荷物のそばで伏せ、出発の合図まで待っていた。`,
      `エルシーは道中、何度も振り返りながら歩いた。`
    ]));
  }

  if (itemIds.includes("item_oilcase") && canUseItemInQuest(quest, "item_oilcase", weather)) {
    if (weather === "小雨" || weather === "雨") {
      logs.push({ tag: "weather", text: `小雨が降り始めたが、油紙の手紙入れに納品書をしまっていたため、文字は滲まなかった。` });
    } else {
      logs.push(`${holderName("item_oilcase")}は油紙の手紙入れに納品書をしまい、湿気からラベルを守った。`);
    }
  }
  if (itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    logs.push(`${holderName("item_map")}は古地図で街道と迂回路を確かめ、診療所への道筋を決めた。`);
  }
  if (itemIds.includes("item_pot") && canUseItemInQuest(quest, "item_pot", weather)) {
    logs.push(`${holderName("item_pot")}は携帯鍋で薄いお湯を沸かし、冷えた手を温めてから荷を抱え直した。`);
  }
  if (itemIds.includes("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather) && (weather === "霧" || weather === "風が強い")) {
    logs.push(`${holderName("item_whistle")}は笛を短く吹き、霧の中でも道から離れないよう合図した。`);
  }
  const isDim = context.departConditions?.timeOfDay === "夕方" || context.departConditions?.timeOfDay === "夜";
  if (itemIds.includes("item_lantern") && canUseItemInQuest(quest, "item_lantern", weather) && isDim) {
    logs.push(`${holderName("item_lantern")}はランタンで診療所の看板と足元を照らし、納品先を確かめた。`);
  }
  if (itemIds.includes("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather)) {
    logs.push(pick([
      `${holderName("item_bandage")}は緩んだ荷紐を包帯で補修し、包みが落ちないよう固定した。`,
      `${holderName("item_bandage")}が持っていた包帯を、擦れた指に当ててから荷を抱え直した。`
    ]));
  }

  logs.push(pick([
    `街道沿いの診療所に着いた。受付の戸は開いており、薬草の乾いた匂いが漂っていた。`,
    `診療所の前で立ち止まり、包みの結び目を最後にもう一度確かめた。`
  ]));

  return logs;
}

function missingHerbalistOutcomeText(outcome, party, rng) {
  return questOutcomeText("quest_missing_herbalist", outcome, party, []);
}

function generateMissingHerbalistLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const weather = context.departConditions?.weather ?? "晴れ";
  const timeOfDay = context.departConditions?.timeOfDay ?? "昼";
  const tensionValue = context.tensionValue ?? 50;
  const outcome = context.outcome ?? "保護";
  // 出発時の条件に合わない文（朝に出たのに「夕方になっても」など）は候補から外す（EX-172）
  const depart = departFilterOf(quest, context.departConditions);
  const pick = (list) => pickTensionOne(list, tensionValue, rng, depart);
  const nm = (adv) => adv ? getDisplayName(adv) : null;
  const row = party.find((a) => a.id === "adv_row");
  const gadd = party.find((a) => a.id === "adv_gadd");
  const mina = party.find((a) => a.id === "adv_mina");
  const elne = party.find((a) => a.id === "adv_elne");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const scout = findByTrait(party, "job", "斥候");
  const herbalist = findByTrait(party, "job", "薬草師");
  const careful = findByTrait(party, "personality", "慎重");
  const logs = [];

  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);

  logs.push(pick([
    // ★ 朝に出た回は「朝から」と書かない（まだ朝のうち。通読係の指摘・EX-172）。朝は下の代わりの文
    { text: `依頼人は、薬草採りが朝から戻っていないとだけ言った。持っていた袋の色と、向かった森の入口が報告書に記された。`, times: ["昼", "夕方", "夜"] },
    { text: `夕方になっても戻らない薬草採りのことを、依頼人は短く説明した。袋の色と採りに行った森の入口だけが手がかりだった。`, times: ["夕方", "夜"] },
    { text: `依頼人は、薬草採りが暗いうちに森へ出たまま戻っていないとだけ言った。持っていた袋の色と、向かった森の入口が報告書に記された。`, times: ["朝"], fallback: true }
  ]));

  logs.push(pick([
    `予定では、森の浅い場所だけを確認することになっていた。`,
    { text: `森の入口に着くと、昼の足跡と夕方のぬかるみが混ざっていた。`, times: ["夕方", "夜"] }
  ]));

  if (timeOfDay === "夕方" || timeOfDay === "夜") {
    // ★ 2文とも夕方の情景。夜に出た回は代わりの文にする（矛盾検査係の指摘・EX-172）
    logs.push(pick([
      { text: `木の影が長く、森の中は思ったより早く暗くなっていた。`, times: ["夕方"] },
      { text: `夕方の森は静かで、遠くの水音だけがはっきり聞こえた。`, times: ["夕方"] },
      { text: `夜の森は暗く、遠くの水音だけがはっきり聞こえた。`, times: ["夜"], fallback: true }
    ]));
  }

  logs.push(pick([
    `落ちていた薬草の束と、踏み荒らされた浅い足跡が見つかった。`,
    `ぬかるみに、小さな薬草袋の跡と、よろめいた足跡が残っていた。`,
    `森の浅瀬で、採取途中の薬草がいくつか落ちていた。`
  ]));

  if (weather === "小雨" || weather === "霧") {
    logs.push({ tag: "weather", text: pick([
      // ★ 霧の文は霧の回、小雨の文は小雨の回だけ（入れ替わって出ていた。EX-172）
      { text: `霧で視界が悪く、足跡の先が読みにくかった。`, weathers: ["霧"] },
      { text: `小雨で足跡が滲み、古いものと新しいものの区別に時間がかかった。`, weathers: ["小雨"] }
    ]) });
  }

  const work = [];
  if (mina) work.push(`${nm(mina)}は森の入口で足跡を確認し、まだ新しいものだけを追った。`);
  else if (scout && isHumanAdventurer(scout)) work.push(`${nm(scout)}は足跡の向きを確かめ、浅瀬へ続く新しい跡だけを追った。`);

  if (elne) work.push(`${nm(elne)}は落ちていた薬草を見て、採取中に急いで動いた可能性があると判断した。`);
  else if (herbalist && isHumanAdventurer(herbalist)) work.push(`${nm(herbalist)}は落ちた薬草の切り口を見て、慌てて移動した形跡があると考えた。`);

  if (row) work.push(`${nm(row)}は帰り道を見失わないよう、分岐ごとに目印を確認した。`);
  else if (careful && isHumanAdventurer(careful)) work.push(`${nm(careful)}は分岐のたびに帰路の目印を確かめ、深追いしない範囲を決めた。`);

  if (gadd) work.push(`${nm(gadd)}は声を出して呼びかけたが、返事がない場所では無理に奥へ踏み込まなかった。`);

  while (work.length > 3) work.splice(Math.floor(rng() * work.length), 1);
  work.forEach((line) => logs.push(line));

  if (elsie) {
    logs.push(pick([
      `エルシーは草むらの前で鼻を低くし、同じ場所を何度も嗅いでいた。`,
      `エルシーは足跡のそばで立ち止まり、耳だけを動かしていた。`,
      `エルシーは浅瀬の匂いを追い、一度だけ低く唸った。`
    ]));
  }

  if (itemIds.includes("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather)) {
    logs.push(`${holderName("item_whistle")}は森の中で笛を短く鳴らし、返事があるかしばらく待って確認した。`);
  }
  const isDim = timeOfDay === "夕方" || timeOfDay === "夜";
  if (itemIds.includes("item_lantern") && canUseItemInQuest(quest, "item_lantern", weather) && (isDim || weather === "霧")) {
    logs.push(`ランタンを灯したことで、ぬかるみに残った足跡の向きが分かった。`);
  }
  if (itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    logs.push(`${holderName("item_map")}は古地図で採草地と帰り道を確かめ、浅瀬への近道を避けた。`);
  }
  if (itemIds.includes("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather)) {
    logs.push(`${holderName("item_bandage")}は包帯をすぐ使えるよう、取り出しやすい位置に移しておいた。`);
  }
  if (itemIds.includes("item_pot") && canUseItemInQuest(quest, "item_pot", weather)) {
    logs.push(`${holderName("item_pot")}は休ませる場所を確保するため、携帯鍋で湯を沸かす準備だけしておいた。`);
  }
  if (itemIds.includes("item_obs_sheet") && canUseItemInQuest(quest, "item_obs_sheet", weather)) {
    logs.push(`${holderName("item_obs_sheet")}は観察記録票に、足跡の向きと落とし物の位置だけを書き留めた。`);
  }

  return logs;
}

function eveningEscortOutcomeText(outcome, party, rng) {
  return questOutcomeText("quest_evening_market_escort", outcome, party, []);
}

function generateEveningEscortLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const weather = context.departConditions?.weather ?? "晴れ";
  const timeOfDay = context.departConditions?.timeOfDay ?? "夕方";
  const tensionValue = context.tensionValue ?? 50;
  // 出発時の条件に合わない文（朝に出たのに「夕暮れ」など）は候補から外す（EX-172）
  const depart = departFilterOf(quest, context.departConditions);
  const pick = (list) => pickTensionOne(list, tensionValue, rng, depart);
  const nm = (adv) => adv ? getDisplayName(adv) : null;
  const row = party.find((a) => a.id === "adv_row");
  const gadd = party.find((a) => a.id === "adv_gadd");
  const mina = party.find((a) => a.id === "adv_mina");
  const elne = party.find((a) => a.id === "adv_elne");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const scout = findByTrait(party, "job", "斥候");
  const caregiver = findByTrait(party, "personality", "世話焼き");
  const careful = findByTrait(party, "personality", "慎重");
  const shield = findByTrait(party, "job", "見習い盾役");
  const logs = [];

  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);

  logs.push(pick([
    `夕市の片付けが始まる頃、依頼人の親子と合流した。荷物は思ったより多かった。`,
    `夕市の端で親子を待ち受けた。買い物袋は二つあり、子どもは少し疲れていた。`
  ]));

  logs.push(pick([
    { text: `帰り道と荷物の持ち方を確認し、暗くなる前に着く見込みを伝えた。`, times: ["朝", "昼", "夕方"] },
    `親は荷物の中身を簡単に説明し、町外れの家までの道を指さした。`
  ]));

  logs.push(pick([
    // ★ 時刻を書いた文は、その時刻に出た回だけ。どれも合わない回（朝・夜）は代わりの文にする（EX-172）
    { text: `夕暮れの街道は人の姿が少なくなり、店の灯りだけが遠くに残っていた。`, times: ["夕方"] },
    { text: `空はまだ明るいが、路地の影は早く深くなっていた。`, times: ["昼", "夕方"] },
    { text: `風のない夕方、街道は思ったより静かだった。`, maxTension: 55, times: ["夕方"], weathers: ["晴れ", "曇り", "小雨", "霧"] },
    { text: `街道は人の行き来が少なく、足音がよく響いた。`, fallback: true }
  ]));

  if (weather === "小雨" || weather === "霧") {
    logs.push({ tag: "weather", text: pick([
      // ★ 小雨の文は小雨の回、霧の文は霧の回だけ（入れ替わって出ていた。EX-172）
      { text: `小雨で石畳が滑りやすく、親は子どもの手を強く握った。`, weathers: ["小雨"] },
      { text: `霧で先の曲がり角が見えにくかったが、人の声はまだ聞こえていた。`, weathers: ["霧"] }
    ]) });
  }

  const work = [];
  if (mina) work.push(`${nm(mina)}は帰り道の分岐を確認し、人通りの残っている道を選んだ。`);
  else if (scout && isHumanAdventurer(scout)) work.push(`${nm(scout)}は分岐を確かめ、人の気配が残る道を選んだ。`);

  if (row) work.push(`${nm(row)}は親子の少し前を歩き、道幅が狭くなる場所では足を止めて待った。`);
  else if (shield && isHumanAdventurer(shield)) work.push(`${nm(shield)}は親子より半歩前を歩き、狭い道では先に足場を確かめた。`);

  if (gadd) work.push(`${nm(gadd)}は重い買い物袋を引き受けた。子どもはその大きな背中の後ろを歩いた。`);
  else if (row && isHumanAdventurer(row)) work.push(`${nm(row)}は重い袋を引き受け、子どもがつまずかないよう歩幅を合わせた。`);

  if (elne) work.push(`${nm(elne)}は子どもの歩幅に合わせ、急がせないように声をかけた。`);
  else if (caregiver && isHumanAdventurer(caregiver)) work.push(`${nm(caregiver)}は子どもの歩幅に合わせ、休みどころをこまめに確かめた。`);

  if (careful && isHumanAdventurer(careful) && !work.some((line) => line.includes(nm(careful)))) {
    // ★ 夜に出た回は、もう暗い（「暗くなる前に」と書かない。乱数は引かない。EX-172）
    work.push(firstFittingText([
      { text: `${nm(careful)}は暗くなる前に危ない坂を避け、明るい道を優先した。`, times: ["朝", "昼", "夕方"] },
      `${nm(careful)}は暗い坂を避け、灯りのある道を優先した。`
    ], depart));
  }

  while (work.length > 3) work.splice(Math.floor(rng() * work.length), 1);
  work.forEach((line) => logs.push(line));

  if (elsie) {
    logs.push(pick([
      `エルシーは親子の少し後ろを歩き、子どもが立ち止まるたびに振り返った。`,
      `エルシーは子どものそばを小走りに進み、門の前まで離れなかった。`,
      { text: `エルシーは夕暮れの足音に耳を立てながら、親子の後ろをついていった。`, times: ["夕方"] }
    ]));
  }

  const isDim = timeOfDay === "夕方" || timeOfDay === "夜";
  if (itemIds.includes("item_lantern") && canUseItemInQuest(quest, "item_lantern", weather) && (isDim || weather === "霧")) {
    logs.push(`ランタンを灯すと、ぬかるみと石段が見えやすくなった。`);
  }
  if (itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    logs.push(`${holderName("item_map")}は古地図で近道と安全な道を照らし合わせ、明るい方を選んだ。`);
  }
  if (itemIds.includes("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather)) {
    const whistleLine = pick([
      `笛は使わずに済んだが、合図の手段があるだけで親は少し安心したようだった。`,
      `${holderName("item_whistle")}は笛を手元に持ったまま歩いたが、鳴らす必要はなかった。`
    ]);
    // ★ 工程エンジンで笛が鳴った回は書かない（2026-09-12・EX-082）。同じ報告書に
    //   「短い笛の音ですぐ立て直した」と並ぶため。抽選は済ませてから落とすので乱数の消費は変わらない
    //   （EX-071 の樽と同じ形）。
    if (whistleLine && context.whistleUsed !== true) logs.push(whistleLine);
  }
  if (itemIds.includes("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather) && rng() < 0.45) {
    logs.push(`${holderName("item_bandage")}は子どもの擦れた膝に包帯を当て、歩きやすくしてから先へ進んだ。`);
  }
  if (itemIds.includes("item_pot") && canUseItemInQuest(quest, "item_pot", weather) && rng() < 0.40) {
    logs.push(`${holderName("item_pot")}は道端で携帯鍋を使い、子どもに温かい飲み物を渡した。`);
  }

  logs.push(pick([
    { text: `町外れの家が見えてきた。戸口の灯りが一つだけ点いていた。`, times: ["夕方", "夜"] },
    `家の前の石段が見えた。親は荷物の数を数え直し、一つも欠けていないことを確かめた。`
  ]));

  return logs;
}

// 隊商護衛（掴み体験）：戦闘エンジンの結果を3分岐のドラマ型ログに翻訳する。
// スライス10：成長の行動ベース判定用サマリー（人間のみ）。
// 撤退判断への参加はイベントに参加者リストがないため「生存人間全員」で近似（会敵時判断は必ず発生する）。
function caravanBattleGrowthSummary(battle, party) {
  if (!battle) return null;
  const actorStats = {};
  party.filter((a) => a.species !== "dog").forEach((a) => { actorStats[a.id] = ["survival"]; });
  battle.events.forEach((ev) => {
    if (ev.type === "deal" && actorStats[ev.attackerId] && !actorStats[ev.attackerId].includes("combat")) actorStats[ev.attackerId].push("combat");
    if (ev.type === "heal" && actorStats[ev.healerId] && !actorStats[ev.healerId].includes("support")) actorStats[ev.healerId].push("support");
  });
  return { downed: battle.members.some((m) => m.downed), actorStats };
}

function caravanEscortOutcomeText(branch, party, rng) {
  return questOutcomeText("quest_caravan_escort", branch, party, [], "fail");
}

function generateCaravanEscortLogs(quest, party, adventurerItemIds, rng, context = {}) {
  // 遭遇フリ（到着〜遭遇）のみ。交戦の blow-by-blow は generateCaravanBattleDramaLog（案D）へ分離。
  const tensionValue = context.tensionValue ?? 55;
  const pick = (list) => pickTensionOne(list, tensionValue, rng);
  const nm = (adv) => (adv ? getDisplayName(adv) : null);
  const scout = findByTrait(party, "job", "斥候");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const logs = [];

  logs.push(pick([
    `荷馬車の脇で隊商と合流した。商人は生活圏の外縁を抜ける道を指し、暗くなる前に通り抜けたいと言った。`,
    `隊商の荷は重く、外縁の街道は普段より人の姿が少なかった。商人は先を急ぎたがっていた。`
  ]));

  if (scout && isHumanAdventurer(scout)) {
    logs.push(`${nm(scout)}が少し先行し、道の曲がりと茂みの陰を先に確かめた。`);
  } else {
    logs.push(pick([
      `街道は外縁に近づくほど、両脇の茂みが深くなった。`,
      `外縁の風は乾いていて、遠くの物音がよく通った。`
    ]));
  }

  if (elsie) {
    logs.push(pick([
      `エルシーは荷馬車の前を歩きながら、途中で一度足を止めて茂みの奥へ鼻を向けた。`,
      `エルシーは低く唸り、街道の先の気配に耳を立てた。`
    ]));
  }

  logs.push(pick([
    `茂みが揺れ、街道の外れから野盗が現れて行く手を塞いだ。`,
    `荷を狙う野盗が、数を頼みに街道へ出てきた。`
  ]));

  // 末尾の1行は必ず遭遇（戦闘開始）の一文。色分け用に battle-start を付け、他は action。
  return logs.map((text, i) => (i === logs.length - 1
    ? { kind: "battle-start", tag: "battle", text } // ★ 交戦の始まりの行（EX-157【2】）。ここから朱の区間
    : { kind: "action", text }));
}

// 隊商護衛の交戦を events から「1行1アクション」のドラマログへ翻訳する（案D・スライス2）。
// ラウンド番号は出さず、動作＋結果＋括弧内の数値で語る。状態変化は文章に溶かす。エルシーはダメージ・状態行に出さない。
function generateCaravanBattleDramaLog(battle, party, rng) {
  if (!battle || !Array.isArray(battle.events) || battle.events.length === 0) return [];
  const random = rng ?? Math.random;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const enemyRow = Array.isArray(window.masterEnemies) ? window.masterEnemies.find((e) => e.id === battle.enemyId) : null;
  const enemyN = enemyDisplayShortName(enemyRow, enemyRow?.name ?? battle.enemyName ?? "相手");
  const jobById = {};
  party.forEach((a) => { jobById[a.id] = a.job; });
  const hasElsie = party.some((a) => a.id === "adv_elsie");
  const smokeHeld = battle.smoke?.held ?? false;
  // ★ 人間がひとりの回（エルシーは数えない）は「一行」「誰かが」「声が半分を超えた」と書かない（EX-169）。
  //   複数のときの文はそのまま（grp＝「一行」）。候補の数は変えないので抽選は変わらない
  const loneHuman = humanMembers(party).length === 1 ? humanMembers(party)[0] : null;
  const grp = loneHuman ? getDisplayName(loneHuman) : "一行";

  // ★ 変化のない被弾はラウンド単位で1行に畳む（2026-08-04・EX-052／裁定B）。
  //   EX-046 の「防げた瞬間」と同型＝変化のない事象を1行にまとめる形の、別の場所への適用。
  //   個別に書くと同じ行が1つの報告書に3〜5回並ぶ（被弾の 71.1% が状態も変えない削りだった）。
  //   畳んでも合計ダメージは書くので、消耗の蓄積は読める（撤退が唐突にならない）。
  const changedAt = new Set();
  battle.events.forEach((ev) => {
    if (ev.type === "status" && !ev.recovered) changedAt.add(`${ev.round}|${ev.targetId}`);
  });
  const isPlainTake = (ev) =>
    ev.type === "take" && !ev.crit && ev.strong !== true && !changedAt.has(`${ev.round}|${ev.targetId}`);
  const plainByRound = {};
  battle.events.forEach((ev, i) => {
    if (!isPlainTake(ev)) return;
    if (!plainByRound[ev.round]) plainByRound[ev.round] = { total: 0, firstIndex: i };
    plainByRound[ev.round].total += ev.damage;
  });
  const attritionLine = (total) => pick([
    `${enemyN}の攻めは止まず、${grp}はじりじりと削られていった（${grp}に合計${total}ダメージ）`,
    `決定打はない。それでも手数が多く、浅い傷が積み上がっていく（${grp}に合計${total}ダメージ）`,
    `${enemyN}は数で押してくる。細かい傷が重なった（${grp}に合計${total}ダメージ）`
  ]);

  // 深手の者の攻撃行は専用文（損耗が動作に出る書き方・メタ用語なし）。連続で同じ文は使わない。
  let lastWeakenedIdx = -1;
  const weakenedDealLine = (ev) => {
    const n = ev.damage, name = ev.attackerName;
    if (ev.strong === true) return `${name}は傷を押して、なお重い一撃を叩き込んだ！（${enemyN}に${n}ダメージ！）`;
    const variants = [
      `${name}の一撃は、さっきほどの重さがなかった（${enemyN}に${n}ダメージ）`,
      `${name}は傷を押して打ちかかった（${enemyN}に${n}ダメージ）`,
      `${name}は乱れた息のまま打ち込んだ（${enemyN}に${n}ダメージ）`
    ];
    let idx = Math.floor(random() * variants.length);
    if (idx === lastWeakenedIdx) idx = (idx + 1) % variants.length;
    lastWeakenedIdx = idx;
    return variants[idx];
  };

  // クリティカル（＝深手）の行。赤文字は既に報告書で使っている表現なので、新しい色を増やさない。
  const critDealLine = (ev) => ({
    kind: "status-grave",
    tag: "crit", // ★ クリティカルの行の印（EX-157【2】）。深手・戦闘不能の行（同じ kind）とはここで分かれる
    text: `${ev.attackerName}が渾身の一撃を叩き込んだ。致命の一撃を与えた！（${enemyN}に${ev.damage}ダメージ！）`
  });
  const critTakeLine = (ev) => ({
    kind: "status-grave",
    tag: "crit",
    text: `${enemyN}の刃が深く入った。${ev.targetName}が致命の一撃を受けた！（${ev.targetName}に${ev.damage}ダメージ！）`
  });

  const dealLine = (ev) => {
    if (ev.attackerStatus === "深手") return weakenedDealLine(ev);
    const n = ev.damage, big = ev.strong === true, name = ev.attackerName, job = jobById[ev.attackerId];
    // ★ 斥候の並打ちだけ候補が1文で、他の職（戦士2・盾役2・薬草師3）と不揃いだった。
    //   2026-08-04・EX-052 で他と同じ3文に揃えた。揃えるのが目的で、増やすのが目的ではない。
    if (job === "斥候") return big
      ? `${name}の矢が${enemyN}の胴を捉えた！（${enemyN}に${n}ダメージ！）`
      : pick([
        `${name}は間合いを取って矢を放ち、${enemyN}のひとりの肩を射抜いた（${enemyN}に${n}ダメージ）`,
        `${name}は素早く次の矢をつがえ、${enemyN}の脇腹を掠めた（${enemyN}に${n}ダメージ）`,
        `${name}は荷馬車の陰から狙いをつけ、${enemyN}の足を射た（${enemyN}に${n}ダメージ）`
      ]);
    if (job === "戦士") return big
      ? `${name}の一撃が${enemyN}をまとめて弾き飛ばした！（${enemyN}に${n}ダメージ！）`
      : pick([`${name}が踏み込み、${enemyN}を打ち据えた（${enemyN}に${n}ダメージ）`, `${name}が前へ出て、${enemyN}を弾き返した（${enemyN}に${n}ダメージ）`]);
    if (job === "見習い盾役") return big
      ? `${name}が盾ごと体当たりし、${enemyN}を押し崩した！（${enemyN}に${n}ダメージ！）`
      : pick([`${name}は盾で押し込み、${enemyN}の体勢を崩した（${enemyN}に${n}ダメージ）`, `${name}は突いてきた${enemyN}を打ち払った（${enemyN}に${n}ダメージ）`]);
    if (job === "薬草師") return pick([
      `${name}は慣れない手つきで棒を振るった（${enemyN}に${n}ダメージ）`,
      `${name}はおそるおそる棒を突き出した（${enemyN}に${n}ダメージ）`,
      `${name}は戦い慣れない様子で、それでも棒を振るった（${enemyN}に${n}ダメージ）`
    ]);
    return `${name}は${enemyN}へ打ちかかった（${enemyN}に${n}ダメージ${big ? "！" : ""}）`;
  };

  const finisherLine = (ev) => {
    const n = ev.damage, name = ev.attackerName, job = jobById[ev.attackerId];
    if (job === "斥候") return `${name}が最後の矢をつがえる。放たれた一射が決め手になった。${enemyN}は算を乱し、街道の奥へ引いていった（${enemyN}に${n}ダメージ！）`;
    if (job === "戦士") return `${name}の一撃で${enemyN}は総崩れになり、街道から姿を消した（${enemyN}に${n}ダメージ！）`;
    return `${name}の一撃が決め手になった。${enemyN}は算を乱して退いていった（${enemyN}に${n}ダメージ！）`;
  };

  const takeLine = (ev) => {
    const n = ev.damage, big = ev.strong === true, name = ev.targetName, job = jobById[ev.targetId];
    const frontish = job === "戦士" || job === "見習い盾役";
    if (frontish) return big
      ? `${name}はよろけた拍子に、${enemyN}の一撃をまともに受けた！（${name}に${n}ダメージ！）`
      : `${name}は前で受け止めたが、衝撃は殺しきれなかった（${name}に${n}ダメージ）`;
    return big
      ? `${name}は回り込まれ、${enemyN}の一撃をもらった！（${name}に${n}ダメージ！）`
      : `${name}はかすめる一撃を払い、浅く傷を負った（${name}に${n}ダメージ）`;
  };

  // 状態遷移行は色分け対象：手負い=status-hurt（橙）／深手・戦闘不能=status-grave（赤）／回復による戻り=battle-heal（緑）。
  const statusLine = (ev) => {
    const name = ev.targetName;
    if (ev.recovered) {
      if (ev.to === "手負い") return { kind: "battle-heal", text: `${name}の顔に血の気が戻った。まだ戦える。` };
      if (ev.to === "健在") return { kind: "battle-heal", text: `${name}の動きが軽くなった。もう案じることはない。` };
      return null;
    }
    if (ev.to === "手負い") return { kind: "status-hurt", text: pick([`${name}の息が上がってきた。`, `${name}の動きから、少しずつ精彩が失われていく。`]) };
    if (ev.to === "深手") return { kind: "status-grave", text: pick([`${name}の構えが崩れた。もう長くは保たない。`, `${name}は足を引きずり始めた。傷が深い。`]) };
    if (ev.to === "戦闘不能") return { kind: "status-grave", text: pick([`${name}は膝をつき、そのまま動けなくなった。`, `${name}が崩れ落ちた。もう立ち上がれない。`]) };
    return null;
  };

  // 回復行（スライス5）：supportの高い人間が包帯で手当てする。エルシーは施術者にならない。
  const healLine = (ev) => ({
    kind: "battle-heal",
    text: ev.self
      ? `${ev.healerName}は自分の傷に手早く包帯を巻いた（${ev.healerName}は${ev.amount}回復）（包帯消費：1）`
      : `${ev.healerName}は${ev.targetName}に駆け寄り、傷に包帯を巻いた（${ev.targetName}は${ev.amount}回復）（包帯消費：1）`
  });

  const retreatLines = (ev) => {
    const out = [];
    // ★段階2＝動揺（2026-07-30）。仲間が倒れて一行が揺れる。
    //   ここで決まるのは「引こうとなった」までで、実際に退くかは段階4（at:"resolve"）が決める。
    if (ev.at === "emergency") {
      const cname = ev.causeName ?? "仲間";
      const selfHit = loneHuman != null && cname === grp; // ひとりの回で、倒れたのが本人
      out.push(ev.causeTo === "戦闘不能"
        ? pick(selfHit
          ? [`${cname}は膝をつき、しばらく立てなかった。`, `${cname}が崩れ落ち、構えが解けた。`]
          : [`${cname}が倒れたのを見て、${grp}の動きが一瞬止まった。`, `${cname}が崩れ落ち、${grp}の足並みが乱れた。`])
        : pick(selfHit
          ? [`自分の傷を見て、${grp}の動きが一瞬止まった。`, `傷の深さに、${grp}の胸を迷いがよぎった。`]
          : loneHuman
            ? [`${cname}の傷を見て、${grp}の動きが一瞬止まった。`, `${cname}の傷の深さに、${grp}の胸を迷いがよぎった。`]
            : [`${cname}の傷を見て、${grp}の動きが一瞬止まった。`, `${cname}の傷の深さに、${grp}の間に迷いがよぎった。`]));
      out.push(ev.retreat
        ? pick(loneHuman
          ? [`これ以上は保たない――${grp}はそう判断した。`, `退くしかない、と${grp}は思った。`]
          : [`これ以上は人が保たない――誰かがそう口にした。`, `退こう、と誰かが言った。反論は出なかった。`])
        : pick(loneHuman
          ? [`それでも、荷馬車の前を空けるわけにはいかなかった。`, `${grp}は何も言わず、ただ持ち場に戻った。`]
          : [`それでも、荷馬車の前を空けるわけにはいかなかった。`, `誰も口には出さず、ただ持ち場に戻った。`]));
      return out;
    }
    // ★段階1＝接敵。挑まずに引き返す判断がここで下りる（負傷も報酬もなく帰る）。
    if (ev.at === "first") {
      if (!ev.retreat) {
        out.push(pick([
          `相手の数と構えを測り、押し切れると見て、${grp}は荷馬車の前に出た。`,
          loneHuman ? `やれる、と${grp}は短く呟いた。荷馬車の前に立った。` : `やれる、と誰かが短く言った。一行は荷馬車の前に並んだ。`
        ]));
        return out;
      }
      out.push(smokeHeld ? pick([
        `やり合う前に煙幕で視界を塞ぎ、${grp}は隊商を裏道へ回した。`,
        `数が多すぎると見て煙幕を焚き、隊商ごと道を変えた。`
      ]) : pick([
        `相手の構えを見て、これは${loneHuman ? "自分" : "自分たち"}の手には合わないと判断した。`,
        `倒し切る前にこちらが保たない――そう見て、${grp}は矛を収めた。`
      ]));
      return out;
    }
    // ★段階4＝相手を見て決める。撤退が成立するのはここだけ。
    // 条件2：毎ラウンド回るので、動きがないラウンドには何も書かない（「まだやれる」を並べない）。
    // 撤退に失敗したラウンドでは「退いた」と書かない（直後の失敗行が引き受ける）。
    if (ev.retreat && ev.succeeded === false) {
      return out;
    }
    if (ev.retreat) {
      out.push(smokeHeld ? pick([
        `これ以上は保たないと見て煙幕を焚き、${enemyN}の足が止まるうちに隊商を先へ急がせた。`,
        `煙が視界を塞ぐあいだに隊商を先に行かせ、${grp}は退いた。`
      ]) : pick([
        `これ以上は保たないと見て、隊商を先に行かせ、${grp}は退いた。`,
        `踏みとどまる限界だった。隊商を逃がし、${grp}は街道の外へ退いた。`
      ]));
      // 撤退成立時のみエルシーの囮（撤退フレーバー＝ダメージ・状態行ではない）。
      if (hasElsie) out.push(pick([
        `エルシーが${enemyN}の足元へ飛び込んで気を引き、${grp}が退く隙を作った。`,
        `エルシーが吠えながら囮になり、そのあいだに${grp}は街道の外へ逃れた。`
      ]));
    } else if (ev.afterShaken) {
      // ★「引こうとなったが留まった」。動揺と計算を分けた成果がここに出る。
      out.push(pick([
        `だが${enemyN}の動きが鈍くなっているのを見て、${grp}はもう一歩踏み込んだ。`,
        `退き際を探る目が、${enemyN}の崩れかけた構えに止まった。まだ押せる。`
      ]));
    }
    return out;
  };

  // ★論点4＝A（2026-07-30）。撤退まわりで「動いた瞬間」だけを書く。
  const voteLine = (ev) => (ev.milestone === "first"
    ? pick([`${ev.name}が、そろそろ引くべきだと口にした。`, `${ev.name}の目が、退路の方を一度だけ探った。`])
    : pick(loneHuman
      ? [`引くべきだという考えが、いつのまにか${grp}の中で勝っていた。`, `残るべき理由は、もう見つからなかった。`]
      : [`引くべきだという声が、いつのまにか半分を超えていた。`, `残るべきだと言う者は、もういなかった。`]));
  const faltererLine = () => pick([
    `${enemyN}の動きが目に見えて鈍くなった。`,
    `${enemyN}の息が上がり、間合いの詰め方が雑になってきた。`
  ]);
  const retreatFailedLine = () => pick([
    `退こうとしたが、${enemyN}は間合いを詰めてきた。引き際を見失い、戦いは続いた。`,
    `背を向けようとした${grp}に${enemyN}が食い下がり、退くことはできなかった。`,
    `退く合図は出たが、${enemyN}の追いが速く、隊列は街道に押し戻された。`
  ]);
  const supplyOutLine = (ev) => pick([
    `${ev.healerName}が、包帯はこれで最後だと短く告げた。`,
    `巻けるものは、もう残っていなかった。`
  ]);

  // victory時、最後の deal イベントをトドメ扱いにする。
  let killIndex = -1;
  if (battle.outcome === "victory") {
    for (let i = battle.events.length - 1; i >= 0; i--) {
      if (battle.events[i].type === "deal") { killIndex = i; break; }
    }
  }

  // エンジンはラウンド内を同時解決（与ダメ一括→被ダメ一括）で記録するため、
  // トドメ行（決着宣言）はイベント位置のまま出すと同ラウンドの被弾行より前に来てしまう。
  // 読み物としての決着は最後に置く：トドメ行だけ退避し、全戦闘行の末尾に付ける。
  // 戻り値は {kind, text} の配列。kind はログ行のCSSクラス（状態遷移行のみ色分け用の専用kind）。
  const lines = [];
  let finisher = null;
  battle.events.forEach((ev, i) => {
    if (ev.type === "deal") {
      if (i === killIndex) finisher = { kind: "action", text: finisherLine(ev) };
      else if (ev.crit) lines.push(critDealLine(ev));
      else lines.push({ kind: "action", text: dealLine(ev) });
    }
    else if (ev.type === "take") {
      // 変化のない削りは、そのラウンドの最初の1件の位置に集約行を1本だけ置く。
      if (isPlainTake(ev)) {
        const r = plainByRound[ev.round];
        if (r && r.firstIndex === i) lines.push({ kind: "action", text: attritionLine(r.total) });
      } else {
        lines.push(ev.crit ? critTakeLine(ev) : { kind: "action", text: takeLine(ev) });
      }
    }
    else if (ev.type === "heal") lines.push(healLine(ev));
    else if (ev.type === "status") { const s = statusLine(ev); if (s) lines.push(s); }
    else if (ev.type === "retreat") retreatLines(ev).forEach((l) => lines.push({ kind: "action", text: l }));
    else if (ev.type === "vote") lines.push({ kind: "action", text: voteLine(ev) });
    else if (ev.type === "enemy_falter") lines.push({ kind: "action", text: faltererLine() });
    else if (ev.type === "retreat_failed") lines.push({ kind: "action", text: retreatFailedLine() });
    else if (ev.type === "supply_out") lines.push({ kind: "action", text: supplyOutLine(ev) });
  });
  if (finisher) lines.push(finisher);
  return lines.map((line) => (line.tag ? line : { ...line, tag: "battle" })); // ★ 交戦の区間の行はすべて battle（クリティカルは crit のまま。EX-157【2】）
}

// 隊商捜索チェーン（護衛失敗の後日談）：斥候かエルシーがいれば手がかりを追える。

function generateCaravanSearchLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const tensionValue = context.tensionValue ?? 50;
  const stage = context.stage ?? 1;
  const found = context.found ?? false;
  const pick = (list) => pickTensionOne(list, tensionValue, rng);
  const nm = (adv) => (adv ? getDisplayName(adv) : null);
  const scout = party.find((a) => a.job === "斥候" && isHumanAdventurer(a));
  const elsie = party.find((a) => a.id === "adv_elsie");
  const logs = [];

  logs.push(pick(stage === 1 ? [
    `隊商が消えた街道の外れへ、急ぎ引き返した。荷馬車の轍と争った跡が残っていた。`,
    `商人と荷が消えた場所には、踏み荒らされた土と壊れた木箱の欠片が散らばっていた。`
  ] : [
    `最後の手がかりを頼りに、もう一度街道の外れを歩いた。残された時間は多くない。`,
    `前回追い切れなかった轍の先を、もう一度たどり直した。`
  ]));

  if (scout) {
    logs.push(`${nm(scout)}は轍と足跡を読み、野盗が向かった方角を絞り込んだ。`);
  }
  if (elsie) {
    logs.push(pick([
      `エルシーは荷馬車の匂いが残る地面に鼻を押し当て、迷わず一方向へ進み始めた。`,
      `エルシーは低く唸りながら、野盗の匂いを追って茂みの奥へ進んだ。`
    ]));
  }
  if (!scout && !elsie) {
    logs.push(pick([
      `手がかりになりそうな跡はいくつかあったが、どれを追うべきか一行だけでは判断がつかなかった。`,
      `轍は途中で他の道と交わり、追うべき方向を絞り込めなかった。`
    ]));
  }

  logs.push(found ? pick([
    `やがて轍は一つの方角にまとまり、争った跡の先に荷馬車の影が見えた。`,
    // 荷馬車を見つけるのは結末の行（data-outcomes.js）。ここでは見つけない（2回見つける重複。EX-169）
    `匂いと足跡は、同じ側道の奥へ続いていた。`
  ]) : pick([
    `手がかりは途中で途切れ、それ以上は追い切れなかった。`,
    `轍も匂いも、途中で他の痕跡に紛れて見失った。`
  ]));

  return logs;
}

function steleRubbingOutcomeText(outcome, party, rng) {
  return questOutcomeText("quest_old_stele_rubbing", outcome, party, []);
}

function generateSteleRubbingLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  const weather = context.departConditions?.weather ?? "晴れ";
  const timeOfDay = context.departConditions?.timeOfDay ?? "昼";
  const tensionValue = context.tensionValue ?? 50;
  const pick = (list) => pickTensionOne(list, tensionValue, rng);
  const nm = (adv) => adv ? getDisplayName(adv) : null;
  const row = party.find((a) => a.id === "adv_row");
  const gadd = party.find((a) => a.id === "adv_gadd");
  const mina = party.find((a) => a.id === "adv_mina");
  const elne = party.find((a) => a.id === "adv_elne");
  const elsie = party.find((a) => a.id === "adv_elsie");
  const scout = findByTrait(party, "job", "斥候");
  const herbalist = findByTrait(party, "job", "薬草師");
  const careful = findByTrait(party, "personality", "慎重");
  const logs = [];

  const holderName = (itemId) => supplyItemHolderName(party, adventurerItemIds, itemId);

  logs.push(pick([
    `${quest.area}に着いた。石碑は旧街道の分岐から少し外れた場所に立っていた。`,
    `旧街道脇の石碑は、半分ほど苔に覆われていた。`
  ]));

  logs.push(pick([
    `文字は残っていたが、端の数文字は欠けて読めなかった。`,
    `石碑の表面は湿気を帯びており、苔の下に浅い刻みが隠れていた。`,
    `風化した文字の一部は、もう判読できないほど薄れていた。`
  ]));

  logs.push(pick([
    `拓本用の紙を当てる前に、石碑の向きと周囲の地面を確認した。`,
    `無理に削らないよう、読める範囲だけを写し取る方針で作業を始めた。`
  ]));

  const work = [];
  if (mina) work.push(`${nm(mina)}は石碑の向きと、旧街道の分岐を地図と照合した。`);
  else if (scout && isHumanAdventurer(scout)) work.push(`${nm(scout)}は石碑の位置と旧街道の分岐を確かめ、地図の記載と照合した。`);

  if (elne) work.push(`${nm(elne)}は苔を無理に削らず、読める部分だけを丁寧に写し取った。`);
  else if (herbalist && isHumanAdventurer(herbalist)) work.push(`${nm(herbalist)}は苔に触れすぎず、読める文字だけを拓本に写した。`);

  if (row) work.push(`${nm(row)}は紙が風でずれないよう、石碑の下側を押さえていた。`);
  else if (careful && isHumanAdventurer(careful)) work.push(`${nm(careful)}は紙の端を押さえ、風で拓本がずれないよう支えた。`);

  if (gadd) work.push(`${nm(gadd)}は「削った方が早い」と言いかけたが、石が崩れそうなのを見て黙って手を引いた。`);

  if (careful && isHumanAdventurer(careful) && !work.some((line) => line.includes(nm(careful)))) {
    work.push(`${nm(careful)}は欠けた文字を補わず、読める範囲だけを報告書に残すよう促した。`);
  }

  while (work.length > 3) work.splice(Math.floor(rng() * work.length), 1);
  work.forEach((line) => logs.push(line));

  if (elsie) {
    logs.push(pick([
      `エルシーは石碑の足元を嗅いでから、道の方を見て耳を立てた。`,
      `エルシーは拓本作業のあいだ、石碑のそばで伏せて待っていた。`,
      `エルシーは旧街道の分岐を見て、一度だけ低く唸った。`
    ]));
  }

  if (itemIds.includes("item_obs_sheet") && canUseItemInQuest(quest, "item_obs_sheet", weather)) {
    logs.push(`${holderName("item_obs_sheet")}は観察記録票に、石碑の位置と文字の欠け方だけを書き留めた。`);
  }
  if (itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map", weather)) {
    logs.push(`${holderName("item_map")}は古地図で旧街道と石碑の位置を照合し、地名の読みを確かめた。`);
  }
  if (itemIds.includes("item_oilcase") && canUseItemInQuest(quest, "item_oilcase", weather)) {
    if (weather === "小雨" || weather === "雨") {
      logs.push({ tag: "weather", text: `油紙の手紙入れに写しをしまったため、小雨でも紙は濡れずに済んだ。` });
    } else {
      logs.push(`${holderName("item_oilcase")}は油紙の手紙入れに拓本とメモをしまい、湿気から守った。`);
    }
  }
  const isDim = timeOfDay === "夕方" || timeOfDay === "夜";
  if (itemIds.includes("item_lantern") && canUseItemInQuest(quest, "item_lantern", weather) && (isDim || weather === "霧")) {
    logs.push(`ランタンの光を斜めから当てると、昼には見えなかった浅い刻みが浮かび上がった。`);
  }
  if (itemIds.includes("item_bandage") && canUseItemInQuest(quest, "item_bandage", weather)) {
    logs.push(pick([
      `${holderName("item_bandage")}は風ではがれそうな紙の端を包帯で仮止めした。`,
      `${holderName("item_bandage")}は石に擦れた指に包帯を当て、作業を続けた。`
    ]));
  }
  if (itemIds.includes("item_whistle") && canUseItemInQuest(quest, "item_whistle", weather) && weather === "霧") {
    logs.push(`${holderName("item_whistle")}は霧の中でも合流できるよう、短く笛を吹いた。`);
  }
  if (itemIds.includes("item_pot") && canUseItemInQuest(quest, "item_pot", weather) && rng() < 0.35) {
    logs.push(`${holderName("item_pot")}は作業の合間に携帯鍋で薄いお湯を沸かし、冷えた手を温めた。`);
  }

  logs.push(pick([
    `拓本を乾かしながら、読めなかった箇所には何も書き足さなかった。`,
    `石碑の前に立ち直し、苔を削らなかったことだけをもう一度確かめた。`
  ]));

  return logs;
}

// ★ 夜道 v2 の本文（2026-09-13・EX-092）。**既存の戦闘ログは流用しない**——
//   `generateBattleLogs` は「薄暗い畑の中」など畑・納屋の語彙を持っているため。
//   固定文（ランタンが効いた瞬間）は抽選にしない。設計5「固定文を出して弱体化」に従う。
function generateNightLightDayLogs(quest, party, adventurerItemIds, rng) {
  const itemIds = getAllItemIds(adventurerItemIds);
  const hasMap = itemIds.includes("item_map") && canUseItemInQuest(quest, "item_map");
  const logs = [`昼の道には、人の足跡と荷車の跡が残っているだけだった。`];
  logs.push(lightInvestigationResponseText(party, false, itemIds.includes("item_lantern"), rng));
  if (hasMap) logs.push(`古地図と照らしても、道筋そのものに新しい変化は見つからなかった。`);
  logs.push(`依頼人は、やはり夜にだけ出るのだと言った。${partyActorSubject(party)}は日が落ちてから出直すことにした。`);
  return logs;
}

// ★ v2 の対応行。v1 の `lightInvestigationResponseText` は流用しない——あちらは
//   「近づくかどうかを選べる」前提の文（深追いを避けた／次回に回した）で、
//   **遭遇が判断を経由しない v2 では本文が嘘になる**（実際に交戦しているのに「避けた」と書かれる）。
function nightLightResponseText(party, hasLantern, rng) {
  const stat = pickOne(["caution", "memory", "curiosity", "courage", "kindness"], rng);
  const adv = bestByTendency(party, stat);
  const name = getDisplayName(adv);
  if (hasLantern) {
    if (stat === "memory") return `${name}は光が届く範囲を測りながら、灯りの動きを書き留めた。`;
    if (stat === "caution") return `${name}は帰り道の轍から目を離さず、光の輪の縁を保った。`;
    if (stat === "curiosity") return `${name}は灯りの芯を覗き込もうとして、明かりごと半歩踏み込んだ。`;
    if (stat === "courage") return `${name}は明かりを掲げたまま前に出て、灯りとの間に立った。`;
    return `${name}は列の後ろまで光が届くように、ランタンの角度を直した。`;
  }
  if (stat === "memory") return `${name}は見えたものだけを頭の中で数えた。書き留める手元すら見えなかった。`;
  if (stat === "caution") return `${name}は帰り道の方角だけを頼りに、後ろへ下がる足場を探した。`;
  if (stat === "curiosity") return `${name}は灯りの形を見極めようとしたが、輪郭は近づくほどほどけていった。`;
  if (stat === "courage") return `${name}は一歩前に出たが、足元が見えないためそこで止まった。`;
  return `${name}は仲間の位置を声で確かめながら、暗がりの中で列を保った。`;
}

function generateNightLightBattleLogs(quest, party, adventurerItemIds, rng, context = {}) {
  const logs = [];
  const itemIds = context.itemIds ?? getAllItemIds(adventurerItemIds);
  // ★ 判定は `battleWeakenedBy`（敵の弱体化）と同じ「持っているか」だけにする（2026-09-13・EX-092）。
  //   `canUseItemInQuest` を重ねると、許可リストからランタンを外したときに
  //   **本文は「手元に明かりはなく」なのに敵だけ弱くなる**という食い違いが起きる。
  const hasLantern = itemIds.includes("item_lantern");
  const battleOutcome = context.battleOutcome ?? "victory";

  logs.push(`夜道の先に、小さな灯りが一つ浮かんで見えた。`);
  // ★ 遭遇は判断を経由しない（battleAmbush）。近づいたのではなく、灯りの方が距離を詰めてくる。
  logs.push(`足を止める間もなく、灯りは${partySubject(party)}との距離を詰めてきた。`);
  if (hasLantern) {
    // ★ 固定文。弱体化が効いた回には必ず出る（抽選にしない）。
    logs.push(`${supplyItemHolderName(party, adventurerItemIds, "item_lantern")}がランタンを高く掲げた。光の輪の縁で、灯りは一度だけ身を縮めた。`);
  } else {
    logs.push(`手元に明かりはなく、灯りがどこまで近いのかも測れなかった。`);
  }
  logs.push(nightLightResponseText(party, hasLantern, rng));
  if (battleOutcome === "victory") {
    // ★ ランタンなしで押し切った回だけの1行（2026-09-13・EX-092）。これが無いと、
    //   唯一の行動描写が「後ろへ下がる足場を探した」のまま勝ってしまい、設計6の山場が消える。
    if (!hasLantern) logs.push(`明かりが無いまま、${partySubject(party)}は灯りの方へ踏み込んだ。暗がりは、もう足を止める理由にならなかった。`);
    logs.push(`灯りはしばらく揺れたあと、道の曲がり角の向こうで消えた。`);
  }
  return logs;
}

// ★ 支給品が実際に効いた id を工程の events から拾う（2026-08-04・EX-050）。
//   ハイライトの判定に使う。持っているだけで「使う場面があった」と書くと本文と食い違う。
function effectiveItemIds(fw) {
  if (!fw || !Array.isArray(fw.events)) return [];
  return [...new Set(fw.events.map((ev) => ev.itemId).filter(Boolean))];
}

// ★ 戦闘経路の同じもの（2026-08-04・EX-052）。EX-050 と同じ形で、報告書に実際に
//   出た支給品だけを返す。判定に効く quest.battleEffectiveItemIds とは別概念なので流用しない
//   （あちらは「撤退の判断に効く」で、持っているだけで効く）。
function effectiveBattleItemIds(battle) {
  if (!battle || !Array.isArray(battle.events)) return [];
  const ids = new Set();
  // 手当て＝包帯1消費。events に heal があるときだけ報告書に包帯の行が出る。
  if (battle.events.some((ev) => ev.type === "heal")) ids.add("item_bandage");
  // 煙幕は退くときに焚いたときだけ本文に出る（generateCaravanBattleDramaLog と同じ条件）。
  if (battle.smoke?.held && (battle.outcome === "withdraw_first" || battle.outcome === "withdraw_emergency")) {
    ids.add("item_smoke");
  }
  return [...ids];
}

// usedItemIds：実際に効いた支給品。配列で渡されたときだけ、支給品のハイライトを
// 「効いたときだけ」に絞る（2026-08-04・EX-050）。渡されない経路は従来どおり。
function generateHighlight(quest, party, itemIds, departConditions, result, rng, usedItemIds = null) {
  const itemWorked = (itemId) =>
    itemIds.includes(itemId) && (usedItemIds === null || usedItemIds.includes(itemId));
  const subject = partySubject(party);
  const isNight = departConditions?.timeOfDay === "夜";
  const isBattle = quest.category === "戦闘";
  const isInvestigation = quest.category === "調査";
  const humans = humanMembers(party);
  const pool = humans.length > 0 ? humans : party;

  // 武器・アクセサリー候補を先に準備する
  const front = pool.reduce((best, a) => (a.tendencies?.courage ?? 0) > (best.tendencies?.courage ?? 0) ? a : best, pool[0]);
  const frontName = getDisplayName(front);
  const frontWeapon = front.weapon ?? null;
  // アクセサリー持ちをランダムに1人取得
  const accAdvs = pool.filter((a) => a.accessory);
  const accAdv = accAdvs.length > 0 ? accAdvs[Math.floor(rng() * accAdvs.length)] : null;
  const accName = accAdv ? getDisplayName(accAdv) : null;
  const acc = accAdv?.accessory ?? null;
  // 執着持ちをランダムに1人取得
  const obsAdvs = pool.filter((a) => a.obsession);
  const obsAdv = obsAdvs.length > 0 ? obsAdvs[Math.floor(rng() * obsAdvs.length)] : null;
  const obsName = obsAdv ? getDisplayName(obsAdv) : null;
  const obs0 = obsAdv?.obsession ?? null;
  // 人間がひとりの回は soloPositiveLine（「最後尾の足音」の主がいない。EX-169）。抽選は変わらない
  const obs = obs0 && humanMembers(party).length === 1 && obs0.soloPositiveLine ? { ...obs0, positiveLine: obs0.soloPositiveLine } : obs0;

  if (quest.id === "quest_old_bridge_repair") {
    const row = party.find((a) => a.id === "adv_row");
    const rowName = row ? getDisplayName(row) : null;
    const lines = [
      `古い小橋は、少なくとも今夜は誰も落とさずに済みそうだ。`,
      `修理済みの板には、まだ新しい足跡が一つだけ残っていた。`
    ];
    if (rowName) lines.push(`${rowName}は最後にもう一度だけ橋板を踏み、沈まないことを確かめてから帰還した。`);
    return pickOne(lines, rng);
  }

  if (quest.id === "quest_herb_delivery") {
    const elne = party.find((a) => a.id === "adv_elne");
    const elneName = elne ? getDisplayName(elne) : null;
    // ★ 引き返した回は診療所に着いていないので、受領印・納品の行を出さない（2026-11-09・通読係の指摘）
    if ((GROWTH_TIER_BY_RESULT[result] ?? "full") === "fail") return `薬草包みは届けられず、そのまま持ち帰った。`;
    const lines = [
      `薬草包みは、最後までほどけなかった。`,
      `診療所の受領印は、少し滲んでいたが確かに押されていた。`
    ];
    if (elneName) lines.push(`${elneName}は納品が終わるまで、一度も包みから目を離さなかった。`);
    return pickOne(lines, rng);
  }

  if (quest.id === "quest_missing_herbalist") {
    const mina = party.find((a) => a.id === "adv_mina");
    const minaName = mina ? getDisplayName(mina) : null;
    // ★ 編成にいないエルシーを出さない／見つかっていない回に「無事」と書かない（2026-11-09・通読係の指摘）
    const found = result === "発見" || result === "保護";
    // 薬草袋が見つかるのは、本人が見つかった回と痕跡確認の回だけ（引き返しの回は袋も見つけていない）
    const bagFound = found || result === "痕跡確認";
    // ★ 本文に無い「エルシーが立ち止まった草むら」を書かない（2026-11-09・作者の返事）。
    //   落とした袋が残るのは痕跡確認の回だけ（見つかった回は本人が袋を持っている）。結末の文の「痕跡は浅瀬方向」に合わせる
    const lines = [
      ...(result === "痕跡確認" ? [`落とした薬草袋と足跡が、浅瀬の方向を示していた。`] : []),
      ...(found ? [`報告書には、無事という二文字がいつもより大きく見えた。`] : [])
    ];
    if (minaName) lines.push(`${minaName}は最後まで足跡を見失わなかった。`);
    if (result === "発見" || result === "保護") lines.push(`帰還した時、薬草採りは自分の袋だけは離さず持っていた。`);
    // 見つからず、エルシーもミナもいない回の受け皿（空のまま選ぶとハイライトが消える）
    if (lines.length === 0) lines.push(bagFound
      ? `落とした薬草袋と足跡の向きが、次の捜索の手がかりとして残った。`
      : `捜索は途中で切り上げ、次の機会に持ち越された。`);
    return pickOne(lines, rng);
  }

  if (quest.id === "quest_evening_market_escort") {
    const row = party.find((a) => a.id === "adv_row");
    const rowName = row ? getDisplayName(row) : null;
    // ★ 家に着かなかった回（引き返し）に「帰宅した子ども」「何も起きなかった」と書かない（2026-11-09・通読係の指摘）
    const arrived = (GROWTH_TIER_BY_RESULT[result] ?? "full") !== "fail";
    const lines = arrived ? [
      `何も起きなかった。それが今回の一番良い報告だった。`,
      `帰宅した子どもは、眠そうにしながらも買い物袋だけは離さなかった。`
    ] : [];
    if (arrived && rowName) lines.push(`${rowName}は最後まで、親子より半歩前を歩いていた。`);
    if (arrived && partyHasElsie(party)) lines.push(`エルシーは家の門につくまで、子どもの歩幅に合わせて何度も振り返った。`);
    // 引き返し、ロウもいない回の受け皿（空のまま選ぶとハイライトが消える）
    if (lines.length === 0) lines.push(`親子を無理に先へ進ませず、引き返した。それも報告の一つだった。`);
    return pickOne(lines, rng);
  }

  if (quest.id === "quest_old_stele_rubbing") {
    const elne = party.find((a) => a.id === "adv_elne");
    const elneName = elne ? getDisplayName(elne) : null;
    const lines = [
      `読めなかった文字を、読めないまま残した。それも記録だ。`,
      `拓本には、今は使われていない地名が一つだけ残っていた。`,
      `石碑はまだそこにある。報告書には、そう書かれていた。`
    ];
    if (elneName) lines.push(`${elneName}は最後まで、欠けた文字を勝手に補わなかった。`);
    return pickOne(lines, rng);
  }

  // ★ 夜道 v2 専用（2026-09-13・EX-092）。結末ごとに書き分ける——
  //   ここを汎用分岐に任せると、押し戻された回に「無事に戻ってきた」が出る。
  if (quest.id === "quest_lingering_light") {
    const tier = GROWTH_TIER_BY_RESULT[result] ?? "full";
    if (result === "昼に灯りは出ず") {
      const lines = [
        `昼の道はただの道だった。${subject}は日が落ちるのを待つことにした。`,
        `依頼人の言うとおり、昼には何も出なかった。それ自体が一つの記録になった。`
      ];
      return pickOne(lines, rng);
    }
    if (tier === "fail") {
      const lines = [
        `灯りは近づくほど遠ざかり、${subject}は道の外まで押し戻された。`,
        `明かりのない夜道で、距離も方角も測れなかった。それが今回分かったすべてだ。`
      ];
      if (obs) lines.push(`${obsName}【${obs.label}】— ${obs.idleLine}`);
      return pickOne(lines, rng);
    }
    if (tier === "partial") {
      const lines = [
        `${partyActorSubject(party)}は灯りに背を向けた。逃げたのではなく、今日はここまでだと決めた。`,
        `灯りは道に残ったままだ。見た、という事実だけを持ち帰った。`
      ];
      if (obs) lines.push(`${obsName}【${obs.label}】— ${obs.idleLine}`);
      return pickOne(lines, rng);
    }
    const lines = [
      `灯りが消えるまでの数秒を、${subject}は最後まで見ていた。`,
      `${frontName}は灯りの前から動かなかった。正体は分からないままだが、道は元に戻った。`
    ];
    if (acc) lines.push(`${accName}の${acc.name}は、夜の遠征でもいつも通りそこにあった。`);
    if (obs) lines.push(`${obsName}【${obs.label}】— ${obs.positiveLine}`);
    return pickOne(lines, rng);
  }

  // 夜の戦闘・調査依頼
  if (isNight && (isBattle || isInvestigation)) {
    // ★ 失敗した回に「無事に戻ってきた」を出さない（2026-09-13・EX-092）。
    //   この分岐は結末を見ていなかったので、夜の敗北でもこの1文が出ていた——実測で
    //   **夜の敗北・膠着 102件のうち 25件（24.5%）**。報告書に嘘を書かないのは隊商護衛で
    //   既に通した基準（2026-08-04・EX-052）で、ここだけ外れていた。
    //   ★ 判定は依頼データ由来（`quest.outcomes` のどの段に載っている結末か）で、新しい表は増やさない。
    //   ★ 2026-09-13 に「fail のときだけ」から「完遂できた回だけ」に広げた——中止（部分）の回にも
    //     この1行が出ており、昼の分岐を同じ形に直したときに夜だけ緩いままになっていた。
    const done = (GROWTH_TIER_BY_RESULT[result] ?? "full") === "full";
    const lines = [
      `夜の${quest.area}から戻った${partyActorSubject(party)}は、言葉を選ぶように報告書を書いた。`
    ];
    lines.push(done
      ? `夜に向かい、無事に戻ってきた。それだけで、今夜は十分だ。`
      : `夜の${quest.area}に、やり残したものがある。${partyActorSubject(party)}はそれを書いてから筆を置いた。`);
    if (frontWeapon) lines.push(`${frontName}は${frontWeapon.name}を手に夜道へ向かった。帰還したとき、それは少し傷ついていた。`);
    if (acc) lines.push(`${accName}の${acc.name}は、夜の遠征でもいつも通りそこにあった。`);
    // 執着：idleLine（夜の静けさに合う）
    if (obs) lines.push(`${obsName}【${obs.label}】— ${obs.idleLine}`);
    return pickOne(lines, rng);
  }

  // 戦闘依頼（夜以外）
  if (isBattle) {
    // ★ 結末を見る（2026-09-13・EX-092）。以前は `result === "討伐"` だけで討伐／追い払いを
    //   見分けており、**中止・失敗の回にも「追い払いは成功した」「それで十分だった」が出ていた**
    //   （実測で 討伐中止 33.2%／討伐失敗 31.3%）。隊商護衛で通した「報告書に嘘を書かない」
    //   （2026-08-04・EX-052）がここだけ外れていた。
    //   ★ 成否の判定は依頼データ由来（`quest.outcomes`）で、新しい表は増やさない。
    const done = (GROWTH_TIER_BY_RESULT[result] ?? "full") === "full";
    const isDefeat = result === "討伐";
    const lines = [
      `${frontName}は怯まず前に出た。それが今回の遠征で一番はっきりしたことだ。`
    ];
    if (done) {
      lines.push(isDefeat ? `「なにか」は仕留められた。ただし正体は、まだ誰も知らない。` : `追い払いは成功した。ただし正体は、まだ誰も知らない。`);
    } else {
      lines.push(`「なにか」は${quest.area}に残ったままだ。正体も、まだ誰も知らない。`);
    }
    if (frontWeapon) {
      lines.push(`${frontName}は${frontWeapon.name}を構え、${quest.area}の入口から最後まで動かなかった。`);
      if (done) {
        lines.push(isDefeat
          ? `${frontWeapon.name}が「なにか」の動きを止めた。それで十分だった。`
          : `${frontWeapon.name}が「なにか」の退路を${quest.area}の外へ向けた。それで十分だった。`);
      } else {
        lines.push(`${frontWeapon.name}は届かなかった。${quest.area}の入口から先へは進めていない。`);
      }
    }
    if (acc) lines.push(`${accName}の${acc.name}は、帰還後もしばらくその手元にあった。`);
    // 執着：positiveLine（行動として出た面）
    if (obs) lines.push(`${obsName}【${obs.label}】— ${obs.positiveLine}`);
    return pickOne(lines, rng);
  }

  // ★ 調査依頼「森の際に出た見慣れない草の確認」の専用分岐（2026-09-15・EX-108 の裁定）。
  //   ★ 汎用の調査文が「書面の情報より少し違っていた」＝**前情報がある前提**で、
  //     **前情報のない任務**というこの依頼の主眼と噛み合わないため、専用に分けた。
  //   ⚠️ 夜に出した回は上の「夜の戦闘・調査依頼」が先に返す（他の調査依頼と同じ扱い）。
  //   ★ 未達（引き返し）の回は別の2文にする（2026-09-16・EX-109 の裁定1）。**未達でも「書く」ことは
  //     起きている**ので、書けなかったことを書けなかったと書く側へ振る。判定は依頼データ由来の段
  //     （`GROWTH_TIER_BY_RESULT`）で、夜の分岐・戦闘の分岐と同じ形。新しい表は増やさない。
  //   ★ アクセサリー・執着の行は他の分岐と同じ形で足す（2026-09-16・EX-109 の裁定3）。
  if (quest.id === "quest_unknown_grass") {
    const failed = (GROWTH_TIER_BY_RESULT[result] ?? "full") === "fail";
    const lines = failed
      ? [
          `${subject}は草に触れないまま引き返した。見た形だけが手元に残っている。`,
          `確かめられなかったことを、確かめられなかったと書いた。`
        ]
      : [
          `${partyActorSubject(party)}は見たままを書いた。知っている草に似せて書かない、と決めていた。`,
          `報告書には名前が書かれていない。書けなかったのではなく、まだ無い。`
        ];
    if (acc) lines.push(`${accName}の${acc.name}が、調査の間ずっとそこにあった。小さなものが判断を支えることがある。`);
    if (obs) lines.push(`${obsName}【${obs.label}】— ${rng() < 0.5 ? obs.positiveLine : obs.idleLine}`);
    return pickOne(lines, rng);
  }

  // 調査依頼（夜以外）
  if (isInvestigation) {
    const lines = [
      `現地で確かめたことは、書面の情報より少し違っていた。それが今回の収穫だ。`,
      `調査は完了した。次に来るとき、また何かが変わっているかもしれない。`
    ];
    if (acc) lines.push(`${accName}の${acc.name}が、調査の間ずっとそこにあった。小さなものが判断を支えることがある。`);
    // 執着：positiveLine / idleLine どちらか
    if (obs) lines.push(`${obsName}【${obs.label}】— ${rng() < 0.5 ? obs.positiveLine : obs.idleLine}`);
    return pickOne(lines, rng);
  }

  // 支給品が役立った
  if (itemWorked("item_lantern") && isNight) {
    return `ランタンが暗がりで役立った。灯りがなければ、別の結果になっていたかもしれない。`;
  }
  if (itemWorked("item_bandage")) {
    return pickOne([
      `包帯を使う場面があった。大事には至らなかったが、持っていてよかった。`,
      `あの包帯がなかったら、帰りはもう少し遅くなっていただろう。`
    ], rng);
  }
  if (itemWorked("item_oilcase")) {
    return `油紙の手紙入れのおかげで、依頼の書類は濡れずに済んだ。`;
  }

  // 悪天候
  if (departConditions?.weather === "小雨" || departConditions?.weather === "霧") {
    // ★ 「足元の悪い中での遠征」「靴の泥」は、小雨で遠出した回だけ（2026-11-02）。
    //   霧では道はぬかるまないし、近場（ギルドの隣の酒場など）は「遠征」と書くほどの道のりがない。
    //   それ以外の回は「〜の中、出かけた」の1行だけにする（抽選は1回引くので、乱数の消費は変わらない）。
    const muddyTrip = departConditions.weather === "小雨" && questReach(quest) !== "近場";
    const weatherLines = [];
    if (muddyTrip) {
      // 「予定の仕事を終えた」は仕事を終えた回だけ（引き返し・護衛失敗などの回に出さない。EX-169）
      weatherLines.push((GROWTH_TIER_BY_RESULT[result] ?? "full") === "full"
        ? `足元の悪い中での遠征だった。それでも${subject}は、予定の仕事を終えた。`
        : `足元の悪い中での遠征だった。${partyActorSubject(party)}の靴は、帰り道まで泥を落とせなかった。`);
    }
    weatherLines.push(`${departConditions.weather}の中、${subject}は出かけた。帰還したとき、服はまだ乾いていなかった。`);
    return pickOne(weatherLines, rng);
  }

  // 結果別
  if (result === "成功" || result === "調査成功") {
    const lines = [
      `依頼は成功した。こういう積み重ねが、${subject}の評判をつくっていく。`,
      `問題なく完了した。報告書が棚に増えるのは、悪いことではない。`
    ];
    if (acc && rng() < 0.40) lines.push(`${accName}の${acc.name}が目に入った。今回も、その小さな頼りを信じていたのかもしれない。`);
    // 執着：低確率で positiveLine
    if (obs && rng() < 0.35) lines.push(`${obsName}【${obs.label}】— ${obs.positiveLine}`);
    return pickOne(lines, rng);
  }

  // 汎用フォールバック
  const fallback = [
    `今回の遠征で、${subject}はまた少し、この仕事を覚えた。`,
    `報告書が棚に収まった。${subject}の記録が、また一つ増えた。`,
    `遠征は終わった。次の依頼が、すでに掲示板に張り出されている。`
  ];
  if (acc && rng() < 0.30) fallback.push(`${accName}の${acc.name}は、今回も変わらずそこにあった。`);
  // 執着：低確率で idleLine（何もない道での癖として）
  if (obs && rng() < 0.30) fallback.push(`${obsName}【${obs.label}】— ${obs.idleLine}`);
  return pickOne(fallback, rng);
}

// --- 新規依頼追加用ヘルパー（既存依頼ブロックは未使用） ---

function buildSupplyDescLines(party, adventurerItemIds) {
  return party.map((adv) => {
    const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
    return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
  }).filter(Boolean);
}

function defaultNewQuestRoleNote(quest, adv) {
  const category = quest.category;
  if (category === "保全") {
    if (adv.job === "戦士") return "足場と板の交換で";
    if (adv.job === "見習い盾役") return "周囲からの確認で";
    if (adv.job === "斥候") return "巡回と通行確認で";
    if (adv.job === "薬草師") return "手当と片付けで";
    if (adv.personality === "慎重") return "丁寧な確認で";
    return "作業補助で";
  }
  if (category === "輸送") {
    if (adv.job === "薬草師") return "包みの管理で";
    if (adv.job === "斥候") return "道順と宛先確認で";
    if (adv.job === "見習い盾役") return "足場確認で";
    if (adv.job === "戦士") return "荷運びで";
    if (adv.personality === "慎重") return "丁寧な運搬で";
    return "輸送補助で";
  }
  if (category === "捜索") {
    if (adv.job === "斥候") return "足跡追跡で";
    if (adv.job === "薬草師") return "痕跡判断で";
    if (adv.job === "見習い盾役") return "帰路確認で";
    if (adv.job === "戦士") return "呼びかけと支援で";
    if (adv.personality === "慎重") return "慎重な捜索で";
    return "捜索補助で";
  }
  if (category === "護衛") {
    if (adv.job === "見習い盾役") return "前衛と足場確認で";
    if (adv.job === "斥候") return "道選びで";
    if (adv.job === "戦士") return "荷物運搬で";
    if (adv.job === "薬草師") return "気配りと付き添いで";
    if (adv.personality === "慎重") return "安全な道選びで";
    return "護衛補助で";
  }
  if (category === "記録") {
    if (adv.job === "薬草師") return "拓本と乾燥確認で";
    if (adv.job === "斥候") return "周囲警戒で";
    if (adv.personality === "慎重") return "丁寧な記録で";
    return "記録補助で";
  }
  if (category === "生活") {
    if (adv.personality === "世話焼き") return "気配りと補助で";
    if (adv.personality === "慎重") return "丁寧な確認で";
    if (adv.personality === "豪胆") return "力仕事で";
    return "一員として";
  }
  if (category === "戦闘") {
    if (adv.tendencies?.courage >= 4) return "前に出る判断で";
    if (adv.tendencies?.caution >= 4) return "慎重な距離取りで";
    if (adv.tendencies?.kindness >= 4) return "周囲への気配りで";
    return "戦闘に";
  }
  if (category === "調査") {
    if (adv.tendencies?.caution >= 4) return "慎重な距離取りで";
    if (adv.tendencies?.memory >= 4) return "記録役として";
    if (adv.tendencies?.kindness >= 4) return "周囲への気配りで";
    return "調査に";
  }
  if (adv.job === "斥候") return "確認役として";
  if (adv.job === "薬草師") return "採集と手当で";
  if (adv.job === "戦士") return "荷運びと警戒で";
  if (adv.personality === "慎重") return "丁寧な確認で";
  return "一行の一員として";
}

function buildSafeAdventurerHistoryLines(party, quest, context = {}) {
  const resultLabel = context.result ?? context.resultLabel ?? "";
  const elsieRoleNote = context.elsieRoleNote ?? (quest.category === "護衛" ? "鼻と付き添いで" : "鼻と警戒で");
  const roleNoteFor = context.roleNoteFor ?? ((adv) => defaultNewQuestRoleNote(quest, adv));
  const lines = {};
  party.forEach((adv) => {
    const displayName = getDisplayName(adv);
    const roleNote = adv.id === "adv_elsie" ? elsieRoleNote : roleNoteFor(adv);
    lines[adv.id] = `${quest.title}：${resultLabel}。${displayName}は${roleNote}記録に残った。`;
  });
  return lines;
}

// 報告書の id（2026-09-20・EX-138）。★ **ミリ秒だけでは足りない。**
// ⚠️ 同じ瞬間に2本の遠征を畳むと**同じ id の報告書が2通できる**。そうなると
//   `state.reports.find(...)` が先に見つけた方を返すので、**開封・読了ハンコ・報告メモの重複判定・
//   捜索チェーンの参照元（`sourceReportId`）が別の報告書を指す**。
// ★ 形は報告メモに前例がある（`memo_<ミリ秒>_<乱数>`）。そちらへ揃えた。
// ※ id は**引き当てにしか使っていない**（書式を読み解いている箇所は無い）。旧セーブの
//   接尾辞なしの id もそのまま引ける。
function newReportId() {
  return `report_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// 買い出しの報告書（2026-09-23・EX-144）。★★ 文面はすべて仮。チャット側が書き直す待ち。
//   ★ 書き付けを渡すのは**一番交渉の高い人間**（値引きを決めるのと同じ人。本文と帳簿が食い違わないように）。
//   ★ 人間がいなければ話が通せない（犬は伝えられない）＝手ぶらで戻る。乱数は引かない。
function generateShoppingReport(expedition, quest, party, logs, add, tensionValue, tensionLevel) {
  const humans = party.filter(isHumanAdventurer);
  const subject = partySubject(party);
  const wishNames = (expedition.shoppingList ?? []).map((id) => getItem(id)?.name).filter(Boolean);
  add("", `${subject}は「${quest.title}」のため、${quest.area}へ向かった。`);
  add("", `書き付け：${wishNames.length ? wishNames.join("・") : "なし"}。`);
  const negotiator = humans.reduce((best, a) => (!best || (a.stats?.negotiation ?? 0) > (best.stats?.negotiation ?? 0) ? a : best), null);
  const result = negotiator ? "買い付け" : "手ぶらで戻った";
  if (negotiator) {
    // 書き付けが空のとき（「書き付け：なし」）は渡さない（EX-169）
    add("action", wishNames.length
      ? `${getDisplayName(negotiator)}が書き付けを大将に渡すと、大将は品目を一つずつ読み上げてから荷を解いた。`
      : `${getDisplayName(negotiator)}は大将に声をかけたが、頼む品は書き付けに無かった。`);
    // 書き付けが空なら何も買わない（settleShopping）ので、品を受け取ったと書かない
    add("afterglow", wishNames.length ? `${partyActorSubject(party)}は品を受け取り、ギルドまで運び込んだ。` : `${partyActorSubject(party)}は何も受け取らずにギルドへ戻った。`);
  } else {
    add("action", `${subject}は広場まで行ったが、書き付けを渡せる者がいなかった。`);
    add("afterglow", `書き付けは、そのまま持ち帰られた。`);
  }
  return finalizeQuestReport({
    expedition,
    quest,
    party,
    logs,
    result,
    summary: negotiator ? (wishNames.length ? "隊商の大将に買い付けを頼み、品を受け取って戻った。" : "頼む品が無く、何も受け取らずに戻った。") : "書き付けを渡せず、手ぶらで戻った。",
    historyLine: negotiator ? `${quest.title}：買い付け。` : `${quest.title}：手ぶらで戻った。`,
    adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, { result }),
    tensionValue,
    tensionLevel,
    hiddenTags: { shopping: true }
  });
}

// 救済クエストの報告書（2026-09-23・EX-144）。★★ 文面はすべて仮。チャット側が書き直す待ち。
//   ★ 報酬の額は本文に書かない（金は報告書の生成の外）。必ず済ませて戻る（未達を持たない）。
function generateReliefReport(expedition, quest, party, logs, add, tensionValue, tensionLevel) {
  const subject = partySubject(party);
  const result = "小口の用を済ませた";
  add("", `${subject}は「${quest.title}」のため、${quest.area}へ向かった。`);
  add("action", `頼まれたのは、荷の積み替えと、戸口の修繕と、言付けがひとつ。どれも半日かからない用だった。`);
  add("afterglow", `依頼人は少ない謝礼を渡しながら、「助かったよ」と言った。`);
  return finalizeQuestReport({
    expedition,
    quest,
    party,
    logs,
    result,
    summary: "町の小さな用を片付けて戻った。謝礼は少ない。",
    historyLine: `${quest.title}：済ませた。`,
    adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, { result }),
    tensionValue,
    tensionLevel,
    hiddenTags: { relief: true }
  });
}

function finalizeQuestReport(options) {
  const {
    expedition,
    quest,
    party,
    logs,
    result,
    summary,
    historyLine,
    adventurerHistoryLines,
    departConditions = expedition.departTimeOfDay
      ? { timeOfDay: expedition.departTimeOfDay, weather: expedition.departWeather }
      : null,
    adventurerItemIds = expedition.adventurerItemIds ??
      Object.fromEntries((expedition.itemIds ?? []).map((iId, i) => [expedition.adventurerIds[i] ?? `anon_${i}`, iId])),
    itemIds = getAllItemIds(
      expedition.adventurerItemIds ??
        Object.fromEntries((expedition.itemIds ?? []).map((iId, i) => [expedition.adventurerIds[i] ?? `anon_${i}`, iId]))
    ),
    observationNotes, // ★ 既定を置かない（undefined＝「渡されなかった」と区別するため。2026-09-15・EX-105）
    hiddenTags = {},
    highlight = null,
    tensionValue = null,
    tensionLevel = null,
    rng = null,
    wrapElsie = false,
    usedItemIds = null
  } = options;

  // ★ 観察記録は**渡されなかったら生成する**（2026-09-15・EX-105）。
  //   既定を null にしていたせいで、この関数を使う3つの分岐（教会巡回・隊商護衛・捜索チェーン）は
  //   **観察対象を付けた瞬間に記録が1行も出ないまま黙って通る**状態だった。
  //   意図して出さないときは `observationNotes: null` を**明示的に**渡し、理由を添える。
  const resolvedObservationNotes = observationNotes !== undefined
    ? observationNotes
    : (rng ? generateObservationNotes(quest, party, adventurerItemIds, rng) : null);

  const report = {
    id: newReportId(),
    questId: quest.id,
    adventurerIds: expedition.adventurerIds,
    adventurerItemIds,
    itemIds,
    opened: false,
    applied: false,
    result,
    summary,
    historyLine,
    adventurerHistoryLines: adventurerHistoryLines ?? {},
    logs,
    observationNotes: resolvedObservationNotes,
    departConditions,
    highlight: highlight ?? (rng ? generateHighlight(quest, party, itemIds, departConditions, result, rng, usedItemIds) : null),
    hiddenTags: {
      recordDensityGain: 1 + logs.length,
      ...hiddenTags
    },
    createdAt: new Date().toISOString()
  };

  if (tensionValue != null) report.tensionValue = tensionValue;
  if (tensionLevel != null) report.tensionLevel = tensionLevel;
  // ★ 実際に効いた支給品を報告書に残す（2026-09-23・EX-144）。消耗品を棚へ戻すかの判定が読む。本文には触らない
  if (Array.isArray(usedItemIds)) report.usedItemIds = usedItemIds;

  if (wrapElsie && rng) return withElsieLog(report, quest, party, rng);
  return report;
}

// 定型報告書の文面（2026-08-18・EX-064）。★ 文はチャット側が書いたもので、ここでは変えない。
//   ★ 2026-09-21・EX-140【4】：⑥の「いつも机で書いてばかりの」を「着任したばかりで机にかじりつきの」へ
//     （チャット側の指示）。**2件目に出る依頼なので「いつも」が成立しない。**
//   ★ 抽選をしない（乱数を1つも引かない）。だからシード・天候・時間帯を変えても同じ報告書になる。
// 可変トークン：{参加者}＝記録係＋出した冒険者＋エルシーの名前列／{記録係}／{エルシー}／
//   historyPerAdventurer の {名前}＝その冒険者の表示名。
const RECEPTIONIST_REPORT_TEMPLATE = {
  logs: [
    // ★ 2026-09-22・EX-142【2】：「私、アルメナが」と名乗りを入れた（チャット側の指示）。
    //   ★ **これが受付嬢の最初の名乗り**（名乗りの演出は未実装で、名前は 2026-08-03 に確定していた）。
    { kind: "", text: "本日は遠征をお休みして、ギルドの大掃除を行いました。記録は僭越ながら、わたし、アルメナがつけております。" },
    { kind: "", text: "参加してくださったのは、{参加者}のみなさんです。" },
    { kind: "action", text: "窓を開け、床を掃き、掲示板の古い貼り紙を剥がしました。机の下からは、失くしたはずのペン先がふたつ出てきました。" },
    { kind: "action", text: "書棚の埃を払い、依頼書の綴りを年の順に並べ直しました。インク壺はみんなで磨いたので、どれも新品のように光っています。" },
    // ★ `needsElsie`：エルシーがギルドにいる回だけ出す行（2026-09-21・EX-140【1】）。
    { kind: "drama", needsElsie: true, text: "{エルシー}は雑巾を運ぶお手伝いをしてくれましたが、途中から陽だまりで眠ってしまいました。起こさないように、その一角だけ最後に掃除しました。" },
    { kind: "drama", text: "{記録係}さんは高いところの拭き掃除を引き受けてくださいました。着任したばかりで机にかじりつきのあなたの、良い気分転換になっていたら嬉しいです。" },
    { kind: "afterglow", text: "綺麗になったホールは、少しだけ広く見えます。明日からまた、ここで皆さんの帰りをお待ちします。" }
  ],
  // ★ 結末ラベルは依頼データの outcomes.full と同じ語にする（履歴・段階の判定が同じ表を見るため）。
  result: "おつかれさまでした",
  summary: "ギルドの大掃除。今日だけは、受付嬢が記録をつけました。",
  historyLine: "ギルドの大掃除が行われた。記録は受付嬢の手による。",
  historyPerAdventurer: "{名前}はギルドの掃除に加わった。",
  highlight: "報告書を書く側ではなく、書かれる側になった一日。"
};

// 報告書の生成の入口。★ 本体（generateReportBody）のあとに、アビリティの一行を足すだけの薄い包み（EX-171【3】。実装側の判断）。
//   ★ アビリティの一行は依頼ごとの分岐をまたいで同じ規則で足すので、各分岐に書かず出口で1回だけ足す。
//   ★ 報告書の乱数は引かない（行は出発の種で選ぶ）。アビリティを持たない遠征（expedition.abilities が無い）は何も足さない
//     ＝既存の報告書は1文字も動かない。
function generateReport(expedition) {
  const report = generateReportBody(expedition);
  avoidDoubleElsieEarLine(report, expedition);
  appendAbilityReportLines(report, expedition);
  return report;
}
// ★ エルシーの耳の行が1通に2回出ないように（2026-11-11・作者の返事）。特殊裁定のフック「足音を追う」の
//   「耳が、同じ方角へ何度も立った。」と、依頼ごとのエルシーの行（耳を立てる・耳を動かす）が並んだときだけ、
//   フックの行を同じ組のもう一方の文にする。乱数は引かない（抽選はもう済んでいる）
function avoidDoubleElsieEarLine(report, expedition) {
  const logs = report?.logs;
  if (!Array.isArray(logs)) return;
  const hook = (window.masterAdventurers ?? []).find((a) => a.id === "adv_elsie")?.obsession?.triggerTags?.find((t) => t.id === "elsie_trail");
  const elsie = getAdventurer("adv_elsie");
  if (!hook || !elsie || !(expedition?.adventurerIds ?? []).includes("adv_elsie")) return;
  const name = getDisplayName(elsie);
  const [other, ear] = hook.lines.map((t) => t.replaceAll("{名前}", name));
  const i = logs.findIndex((l) => l.text === ear);
  if (i < 0) return;
  const twice = logs.some((l, j) => j !== i && (l.text ?? "").includes(name) && (l.text ?? "").includes("耳"));
  if (twice) logs[i] = { ...logs[i], text: other };
}
// アビリティの一行（出口で足すもの）。★ 定型の報告書（固有依頼・掃除）には足さない（文を確定稿のまま保つ）。
function appendAbilityReportLines(report, expedition) {
  const owned = Array.isArray(expedition?.abilities) ? expedition.abilities : [];
  if (!report || owned.length === 0 || report.hiddenTags?.fixedReport) return;
  const quest = getQuest(expedition.questId);
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean);
  // ★ 置き場所：本文の「帰りの場面」（帰り道／帰還／報告書…で始まる最初の行）の手前。無ければ末尾。
  //   覚え書きは現地でしたことなので帰りの場面より前に。帰り道は帰りの場面の頭に置く。
  const logs = report.logs;
  let k = logs.findIndex((l, i) => i >= 2 && /^(帰り道|帰還|報告書)/.test(l.text ?? ""));
  if (k < 0) k = logs.length;
  // ★ 戦闘で倒れた本人（battleHpRatios が 0）には、したことの一行を書かない（倒れた人は帳面も先導もできない）
  const down = (adv) => report.hiddenTags?.battleHpRatios?.[adv.id] === 0;
  const notes = fieldNotesLine(quest, party, expedition, report);
  if (notes && !down(getAdventurer(window.masterAbilities.field_notes.adventurerId))) { logs.splice(k, 0, { kind: "action", text: notes }); k += 1; }
  const wayHome = wayHomeFor(quest, party, expedition);
  // ★ 本文に既に帰り道の場面（「帰り道」で始まる行）や、ロウが帰り道を確かめる行があれば書かない
  //   （先頭が2人になる・帰ったあとに道を確かめる・同じことを2度言う。通読係の指摘 2026-10-31）。効き目（所要時間）はそのまま
  const owner = getAdventurer(window.masterAbilities.way_home.adventurerId);
  const ownerName = owner ? getDisplayName(owner) : "";
  const hasWayHomeScene = logs.some((l) => /^帰り道/.test(l.text ?? "") || (ownerName && (l.text ?? "").includes(ownerName) && (l.text ?? "").includes("帰り道")));
  if (wayHome && !down(owner) && !hasWayHomeScene) logs.splice(k, 0, { kind: "action", text: wayHome.line });
}
// 帰り道（ロウ）：場所が「遠出」の依頼で、ロウが編成にいて、出発のときに持っていた回だけ。定型の報告書の依頼には効かせない。
//   効くなら { scale, line }（scale＝所要時間に掛ける倍率）、効かなければ null
function wayHomeFor(quest, party, expedition) {
  const ability = window.masterAbilities?.way_home;
  if (!ability || questReach(quest) !== "遠出" || quest.bond || quest.fixedReport) return null;
  if (!Array.isArray(expedition?.abilities) || !expedition.abilities.includes("way_home")) return null;
  const owner = party.find((adv) => adv.id === ability.adventurerId);
  if (!owner) return null;
  const text = party.length === 1 ? ability.soloLine : ability.line;
  return { scale: ability.durationScale ?? 1, line: text.replaceAll("【ロウ】", getDisplayName(owner)) };
}
// 覚え書き（エルネ）：観察対象のある依頼で、対象に出会った回（observationNotes が null でない）だけ。行は対象の種別で選ぶ
function fieldNotesLine(quest, party, expedition, report) {
  const ability = window.masterAbilities?.field_notes;
  if (!ability || !expedition.abilities.includes("field_notes")) return null;
  if (!quest?.observationTarget || quest.observationTarget === "なし" || !report.observationNotes) return null;
  const owner = party.find((adv) => adv.id === ability.adventurerId);
  if (!owner) return null;
  const table = ability.linesByKind ?? {};
  const line = table[quest.observationKind ?? ""] ?? table[""];
  return line ? line.replaceAll("【エルネ】", getDisplayName(owner)) : null;
}
function generateReportBody(expedition) {
  const quest = getQuest(expedition.questId);
  const party = expedition.adventurerIds.map(getAdventurer).filter(Boolean);
  const departConditions = expedition.departTimeOfDay
    ? { timeOfDay: expedition.departTimeOfDay, weather: expedition.departWeather }
    : null;
  // adventurerItemIds: 新形式。旧形式（itemIds配列）はアドベンチャラー順に割り当てて互換。
  const adventurerItemIds = expedition.adventurerItemIds ??
    Object.fromEntries((expedition.itemIds ?? []).map((iId, i) => [expedition.adventurerIds[i] ?? `anon_${i}`, iId]));
  // 新形式 [id1, id2] と旧形式 "id" の両方に対応して平坦化
  const itemIds = getAllItemIds(adventurerItemIds);
  const items = itemIds.map(getItem).filter(Boolean);
  // ★ 乱数は**出発時に確定した値だけ**から作る（2026-09-20・EX-138）。
  // ⚠️ 以前は `state.worldState.totalExpeditions * 37 + state.reports.length * 101` を混ぜていた。
  //   混ぜると**他の遠征の出発・帰還で本文が変わる**——同じ遠征でも、手元の報告書が1本増えただけ、
  //   2本目を出発させただけで別の文になる（2026-09-20・EX-137 の実測）。
  //   ★ **同時遠征を入れると、同じ瞬間に2本畳んだときの処理順でも入れ替わる。**
  //   ★ これは**検証（同一シードで不一致0）の前提そのもの**なので、同時遠征とは切り離して先に直した。
  // ★ `expedition.seed` は出発時に引いた乱数（`startExpedition`）。在席ログ・掛け合い・成長ログの3本は
  //   以前からこの値だけを見ている（`+991` / `+553` / `+317`）。**ここも同じ形に揃えた。**
  const rng = makeRng(expedition.seed);
  const tensionValue = quest.tensionBase != null ? computeTensionValue(quest, rng) : null;
  const tensionLevel = tensionValue != null ? tensionToLevel(tensionValue) : null;
  const tensionMeta = tensionLevel != null ? { tensionValue, tensionLevel } : {};
  const logs = [];
  // tag＝行の種類（battle／crit／weather。EX-157【2】）。無い行は墨のまま。
  //   依頼ごとの生成関数が返す文字列の並びには、天候の行だけ { text, tag } の形で混ぜてある（受け側でどちらも受ける）。
  const add = (kind, text, tag) => {
    if (text && typeof text === "object") { tag = text.tag ?? tag; text = text.text; }
    logs.push(tag ? { kind, text, tag } : { kind, text });
  };

  // ── 買い出し（2026-09-23・EX-144）──────────────────────────────────────
  // ★ `shopping` の旗で分岐する。★ 何を買えたか・いくら払ったかは**書かない**——
  //   金と在庫は報告書の生成の外（帰還時の `settleShopping`）で動く。本文は「頼みに行った」ことだけ。
  if (quest.shopping) return generateShoppingReport(expedition, quest, party, logs, add, tensionValue, tensionLevel);
  // ── 救済（2026-09-23・EX-144）。★ 文面は仮。乱数は引かない ──
  if (quest.relief) return generateReliefReport(expedition, quest, party, logs, add, tensionValue, tensionLevel);

  // ── 固有依頼（2026-10-24・EX-165）。★ 定型の報告書：文は data-bonds.js の確定稿のまま、可変は名前だけ。乱数は引かない ──
  //   ★ 【鉄鍋】は**作った時点の呼び名**で書いて閉じる（あとからあだ名を変えても、この報告書は変わらない）。
  //   ★ hiddenTags.fixedReport を立てる＝在席・掛け合い・成長ログ・過去の合図を足さない（文を確定稿のまま保つため）。
  //     そのぶん、この遠征は冒険者の過去の解放の回数にも数えない（掃除と同じ扱い。実装側の判断）。
  //   ⚠️ 仮：あらすじ＝本文の1行目、歴史の行＝「依頼名：済ませた。」（救済と同じ形）、ハイライトは無し。
  if (quest.bond) {
    const entry = bondChainEntries().find((e) => e.id === quest.bond);
    (entry?.reportLines ?? []).forEach((line) => add("", bondFill(line, entry)));
    // ★ 題名に人の名前を含む依頼（titleNameOf）は、作った時点のあだ名で閉じる（本文と同じ。見出しは report.title を読む）
    const title = questDisplayTitle(quest);
    const historyLine = `${title}：済ませた。`;
    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: questOutcomes(quest).full[0],
      summary: logs[0]?.text ?? title,
      ...(title !== quest.title ? { title } : {}),
      historyLine,
      adventurerHistoryLines: Object.fromEntries(party.map((adv) => [adv.id, historyLine])),
      logs,
      // ★ 観察記録を足さないのは意図（観察対象なしの定型の報告書。掃除と同じ扱い）
      observationNotes: null,
      departConditions,
      highlight: null,
      hiddenTags: { fixedReport: true, bond: quest.bond, recordDensityGain: 1 + logs.length },
      createdAt: new Date().toISOString()
    };
  }

  // ── 定型報告書（2026-08-18・EX-064）─────────────────────────────────────
  // ★ 本作で唯一、書き手が受付嬢になる例外。データの旗（fixedReport / reportAuthor）で分岐し、
  //   id のハードコードでは分岐しない。語彙の判定・工程エンジン・担い手の選出・緊張度・
  //   presence／掛け合い／成長ログのどれも使わない。文は定型で、可変部は参加者の名前だけ。
  if (quest.fixedReport) {
    // 参加者＝記録係＋出した冒険者＋エルシー。★ エルシーはギルド犬なので編成に入れていなくても名を連ねるが、
    //   ★ **別の遠征に出ている回は出さない**（2026-09-21・EX-140【1】。EX-064 の常駐をここで更新した）。
    const keeperName = state.player?.name ?? "記録員";
    const elsieName = getDisplayName(getAdventurer("adv_elsie") ?? { name: "エルシー" });
    const elsieInParty = party.some((adv) => adv.id === "adv_elsie");
    const elsiePresent = elsieInParty || isElsieAtGuild(expedition);
    const humanNames = party.filter((a) => isHumanAdventurer(a)).map((a) => getDisplayName(a));
    const participantNames = [keeperName, ...humanNames, ...(elsiePresent ? [elsieName] : [])].join("、");

    // ★★ 文面はチャット側が書く（EX-064・停止中）。下の各行は「差し替え待ちの印」であって仮文ではない。
    //   構造：{ kind, text } の配列。text の中の {参加者}｛記録係}{エルシー} を実名に置き換える。
    const template = RECEPTIONIST_REPORT_TEMPLATE;
    const fill = (text) => text
      .replaceAll("{参加者}", participantNames)
      .replaceAll("{記録係}", keeperName)
      .replaceAll("{エルシー}", elsieName);
    //   ★ いない回は**行ごと落とす**（名前だけ消すと文が壊れる）。落ちるのは `needsElsie` の1行だけ。
    template.logs.forEach((line) => {
      if (line.needsElsie && !elsiePresent) return;
      add(line.kind, fill(line.text), line.tag);
    });

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      adventurerHistoryLines[adv.id] = fill(template.historyPerAdventurer).replaceAll("{名前}", getDisplayName(adv));
    });

    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: template.result,
      summary: fill(template.summary),
      historyLine: fill(template.historyLine),
      adventurerHistoryLines,
      logs,
      // ★ 定型報告書には観察記録を足さない（2026-08-18・EX-064。文は定型で、可変は名前だけ）。
      //   ここが null なのは**意図**（2026-09-15・EX-105 で確認）。
      observationNotes: null,
      departConditions,
      highlight: fill(template.highlight),
      hiddenTags: { fixedReport: true, reportAuthor: quest.reportAuthor ?? null, recordDensityGain: 1 + logs.length },
      createdAt: new Date().toISOString()
    };
  }

  // ★ 夜道 v2（2026-09-13・EX-092）：昼は空振り、夜は交戦。
  //   ★ v1 の特殊裁定（outcomeOverride）は使わない。夜は通常の戦闘計算に乗せる。
  if (quest.id === "quest_lingering_light") {
    const departTimeOfDay = expedition.departTimeOfDay ?? "昼";
    const isNight = departTimeOfDay === "夜";

    if (!isNight) {
      const dayInfo = questOutcomeText(quest.id, "daylight", party, itemIds);
      const dayLogs = generateNightLightDayLogs(quest, party, adventurerItemIds, rng);
      dayLogs.forEach((text, index) => add(index === dayLogs.length - 1 ? "afterglow" : "action", text));
      return withElsieLog({
        id: newReportId(),
        questId: quest.id,
        adventurerIds: expedition.adventurerIds,
        adventurerItemIds,
        itemIds,
        opened: false,
        applied: false,
        result: dayInfo.result,
        summary: dayInfo.summary,
        historyLine: dayInfo.history,
        adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, {
          result: dayInfo.result,
          elsieRoleNote: "鼻と警戒で",
          roleNoteFor: () => "昼の確認に"
        }),
        logs,
        // ★ 昼は灯りが出ないので観察対象がいない。ここが null なのは**意図**（2026-09-15・EX-105 で確認）。
        observationNotes: null,
        departConditions,
        highlight: generateHighlight(quest, party, itemIds, departConditions, dayInfo.result, rng),
        // ★ 昼は交戦しないので combat を育てない（2026-09-13・EX-093 の裁定1）。
        //   「伸びる stat ＝ 使う stat」（2026-08-01 確定）。**無傷・10分で戦闘値が育つ経路を作ると、
        //   夜に挑まず昼を回すのが最適になり、設計6（育成で越える）が空洞化する。**
        hiddenTags: { investigation: true, timeOfDay: departTimeOfDay, daylightMiss: true, growthStats: ["investigation"], recordDensityGain: 1 + logs.length },
        ...tensionMeta,
        createdAt: new Date().toISOString()
      }, quest, party, rng);
    }

    const battle = simulateBattle(quest, party, itemIds, rng);
    const battleOutcome = battle ? battle.outcome : "victory";
    const missingIds = battleMissingIds(battle, party);
    const outcomeInfo = questBattleOutcomeText(quest, battleOutcome, party);
    const questLogs = generateNightLightBattleLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, battleOutcome });
    const dramaLines = [
      ...generateSimpleBattleDramaLog(battle, party, rng),
      ...battleDefenseHighlights(battle, party, rng),
      ...unusedSupplyLines(battle, party, adventurerItemIds, rng)
    ];
    if (battleOutcome === "victory") {
      questLogs.forEach((text, index) => {
        if (index === questLogs.length - 1) {
          dramaLines.forEach((line) => add(line.kind, line.text, line.tag));
          add("afterglow", text);
        } else {
          add("action", text);
        }
      });
    } else {
      questLogs.forEach((text) => add("action", text));
      dramaLines.forEach((line) => add(line.kind, line.text, line.tag));
      if (missingIds.length > 0) add("drama", missingLineText(missingIds, party));
      add("action", outcomeInfo.line);
      add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);
    }

    // ★ 夜は必ず観察記録が残る。**これが v2 の主眼**——v1 は「確認のみ」で生態目録に残っていたのに、
    //   段階1で引き返す形にすると残らなくなる（`withdraw_first` は観察記録を落とす）。
    //   battleAmbush で段階1を経ないので、押し戻された回でも灯りは見ている。
    const observationNotes = generateObservationNotes(quest, party, adventurerItemIds, rng);
    return withElsieLog({
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, {
        result: outcomeInfo.result,
        elsieRoleNote: "鼻と警戒で",
        roleNoteFor: (adv) =>
          adv.tendencies?.courage >= 4 ? "前に出る判断で" : adv.tendencies?.caution >= 4 ? "慎重な距離取りで" : adv.tendencies?.memory >= 4 ? "記録役として" : "夜道の調査に"
      }),
      logs,
      observationNotes,
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng),
      hiddenTags: {
        combat: true,
        investigation: true,
        timeOfDay: departTimeOfDay,
        // ★ 夜は交戦するので combat / survival（category「戦闘」と同じ）。昼と分けるために明示する。
        growthStats: ["combat", "survival"],
        target: "残る灯り",
        battleOutcome,
        battleHpRatios: battleHpRatiosOf(battle),
        battleCritIds: battleCritIdsOf(battle),
        ...(missingIds.length > 0 ? { missingIds } : {}),
        recordDensityGain: 1 + logs.length
      },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    }, quest, party, rng);
  }

  // 戦闘依頼（畑の追い払い／納屋の討伐）：2026-07-31 に simulateBattle へ接続した。
  // ★ enemyId を持ちながら戦闘経路を通っていなかった＝データとロジックの食い違いそのものだった。
  if (quest.id === "quest_field_mystery" || quest.id === "quest_barn_bite") {
    const hunt = quest.id === "quest_barn_bite";
    const battle = simulateBattle(quest, party, itemIds, rng);
    const battleOutcome = battle ? battle.outcome : "victory";
    const won = battleOutcome === "victory";
    const missingIds = battleMissingIds(battle, party); // 敗北時のみ非空（EX-070）
    const outcomeInfo = questBattleOutcomeText(quest, battleOutcome, party);

    const questLogs = hunt
      ? generateBarnHuntLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue, battleOutcome,
        // ★ 「使った」と書いてよいかの事実（2026-09-12・EX-082）。EX-052 の effectiveBattleItemIds と同じ考え方。
        battleHealed: Array.isArray(battle?.events) && battle.events.some((e) => e.type === "heal") })
      : generateBattleLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue, battleOutcome });
    // 交戦記録＋「防げた瞬間」＋「持たせたのに使わなかった支給品」。
    // ★ 畑は戦闘のチュートリアルなので、**うまく送れたときも理由が読める**ようにする（2026-07-31）。
    const dramaLines = [
      ...generateSimpleBattleDramaLog(battle, party, rng),
      ...battleDefenseHighlights(battle, party, rng),
      ...unusedSupplyLines(battle, party, adventurerItemIds, rng)
    ];
    if (won) {
      // 勝ったときの並びは従来どおり（最後の1行が余韻）。交戦記録はその手前に差し込む。
      questLogs.forEach((text, index) => {
        if (index === questLogs.length - 1) {
          dramaLines.forEach((line) => add(line.kind, line.text, line.tag));
          add("afterglow", text);
        } else {
          add("action", text);
        }
      });
    } else {
      questLogs.forEach((text) => add("action", text));
      dramaLines.forEach((line) => add(line.kind, line.text, line.tag));
      if (missingIds.length > 0) add("drama", missingLineText(missingIds, party)); // 連れ帰れなかった（EX-070）
      add("action", outcomeInfo.line);
      add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);
    }

    // 挑まずに引き返したときは相手を観察していない
    const observationNotes = battleOutcome === "withdraw_first"
      ? null
      : generateObservationNotes(quest, party, adventurerItemIds, rng);
    const adventurerHistoryLines = buildSafeAdventurerHistoryLines(party, quest, {
      result: outcomeInfo.result,
      elsieRoleNote: hunt ? "鼻と警戒で" : "吠えと警戒で",
      roleNoteFor: (adv) =>
        adv.tendencies?.courage >= 4 ? "前に出る判断で" : adv.tendencies?.caution >= 4 ? "慎重な距離取りで" : adv.tendencies?.kindness >= 4 ? "周囲への気配りで" : (hunt ? "討伐に" : "追い払いに")
    });

    return withElsieLog({
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      observationNotes,
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng),
      hiddenTags: {
        combat: true,
        target: hunt ? "嚙みつく「なにか」" : "「なにか」",
        battleOutcome,
        battleHpRatios: battleHpRatiosOf(battle),
        battleCritIds: battleCritIdsOf(battle),
        ...(missingIds.length > 0 ? { missingIds } : {}),
        recordDensityGain: 1 + logs.length
      },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    }, quest, party, rng);
  }

  // 保全依頼：辺境教会周辺の定期巡回
  if (quest.id === "quest_church_patrol") {
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const supplyDesc = buildSupplyDescLines(party, adventurerItemIds);
    add("", `支給品：${supplyDesc.length > 0 ? supplyDesc.join(" / ") : "なし"}。`);

    const patrolLogs = generateChurchPatrolLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue });
    // ★ 最後の1行は巡回の締め（「門へ戻った」など）。工程エンジンの行・結末の行（柵を結ぶ など）・結末の余白のあと、
    //   報告書のいちばん最後に書く（EX-172【4】）。余白と同じ種類（afterglow）にするのは、エルシーの行（withElsieLog）が
    //   最後の余白の前に入る作りなので、締めの行より前にエルシーの行が来るようにするため
    const closingLine = patrolLogs[patrolLogs.length - 1];
    patrolLogs.slice(0, -1).forEach((text) => add("action", text));
    field.logLines.forEach((line) => add(line.kind, line.text, line.tag));

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : churchPatrolOutcomeText(outcome, party, rng, departFilterOf(quest, departConditions));
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);
    // ★ 引き返した回は巡回を終えていないので「静かな巡回だった」と締めない（2026-11-11・通読係の指摘。抽選は済んでいる）
    add("afterglow", field.turnBack && closingLine.startsWith("大きな騒ぎのない静かな巡回だった")
      ? `巡回は途中で切り上げたが、見て回った場所だけは記録に残した。`
      : closingLine);

    return finalizeQuestReport({
      expedition,
      quest,
      party,
      logs,
      rng,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, { result: outcomeInfo.result }),
      departConditions,
      adventurerItemIds,
      itemIds,
      tensionValue,
      tensionLevel,
      hiddenTags: { preservation: true, outcome, ...fieldworkHiddenTags(field.fw) },
      usedItemIds: effectiveItemIds(field.fw),
      wrapElsie: true
    });
  }

  // 保全依頼：古い小橋の応急修理
  if (quest.id === "quest_old_bridge_repair") {
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const bridgeSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${bridgeSupplyDesc.length > 0 ? bridgeSupplyDesc.join(" / ") : "なし"}。`);

    const bridgeLogs = generateBridgeRepairLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue });
    bridgeLogs.forEach((text) => add("action", text));
    field.logLines.forEach((line) => add(line.kind, line.text, line.tag));

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : bridgeRepairOutcomeText(outcome, party, rng);
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      const displayName = getDisplayName(adv);
      const roleNote = adv.id === "adv_elsie" ? "鼻と警戒で"
        : adv.job === "戦士" ? "足場と板の交換で" : adv.job === "見習い盾役" ? "岸からの確認で"
          : adv.job === "斥候" ? "迂回路と通行確認で" : adv.job === "薬草師" ? "手当と片付けで"
            : adv.personality === "慎重" ? "丁寧な確認で" : "作業補助で";
      adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
    });

    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      // ★ 専用分岐でも観察記録の生成を呼ぶ（2026-09-15・EX-105）。null を直書きすると、
      //   この分岐を使う依頼に観察対象を付けた瞬間、**記録が1行も出ないまま黙って通る**。
      observationNotes: generateObservationNotes(quest, party, adventurerItemIds, rng),
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
      usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
      hiddenTags: { preservation: true, outcome, ...fieldworkHiddenTags(field.fw), recordDensityGain: 1 + logs.length },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    };
  }

  // 輸送依頼：薬草包みの納品
  if (quest.id === "quest_herb_delivery") {
    // 雨と油紙の効きは共通経路（天候の負荷と油紙の軽減）に移した（2026-07-31）
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const deliverySupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${deliverySupplyDesc.length > 0 ? deliverySupplyDesc.join(" / ") : "なし"}。`);

    const deliveryLogs = generateHerbDeliveryLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue });
    // ★ 最後の1行は診療所への到着。工程エンジンの行（道中）より先に書くと、着いたあとに道中が続く（EX-172【4】）
    const arrivalLine = deliveryLogs[deliveryLogs.length - 1];
    deliveryLogs.slice(0, -1).forEach((text) => add("action", text));
    field.logLines.forEach((line) => add(line.kind, line.text, line.tag));
    // 引き返した回は診療所に着いていないので、到着の行を書かない（抽選は済んでいる＝乱数の消費は同じ）
    if (!field.turnBack) add("action", arrivalLine);

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : herbDeliveryOutcomeText(outcome, party, rng, departFilterOf(quest, departConditions));
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      const displayName = getDisplayName(adv);
      const roleNote = adv.id === "adv_elsie" ? "鼻と警戒で"
        : adv.job === "薬草師" ? "包みの管理で" : adv.job === "斥候" ? "道順と宛先確認で"
          : adv.job === "見習い盾役" ? "足場確認で" : adv.job === "戦士" ? "荷運びで"
            : adv.personality === "慎重" ? "丁寧な運搬で" : "輸送補助で";
      adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
    });

    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      // ★ 専用分岐でも観察記録の生成を呼ぶ（2026-09-15・EX-105）。null を直書きすると、
      //   この分岐を使う依頼に観察対象を付けた瞬間、**記録が1行も出ないまま黙って通る**。
      observationNotes: generateObservationNotes(quest, party, adventurerItemIds, rng),
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
      usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
      hiddenTags: { transport: true, outcome, ...fieldworkHiddenTags(field.fw), recordDensityGain: 1 + logs.length },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    };
  }

  // 救助依頼：帰ってこない薬草採りの確認
  if (quest.id === "quest_missing_herbalist") {
    // 笛の効きは共通経路（はぐれかけた工程の立て直し）に移した（2026-07-31）
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const rescueSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${rescueSupplyDesc.length > 0 ? rescueSupplyDesc.join(" / ") : "なし"}。`);

    const rescueLogs = generateMissingHerbalistLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue, outcome });
    rescueLogs.forEach((text) => add("action", text));
    field.logLines.forEach((line) => add(line.kind, line.text, line.tag));

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : missingHerbalistOutcomeText(outcome, party, rng);
    add("action", outcomeInfo.line);
    if (partyHasElsie(party) && (outcome === "保護" || outcome === "発見")) {
      add("action", outcome === "保護"
        ? `帰り道、エルシーは何度も振り返りながら、保護した村人の歩みに合わせて進んだ。`
        : `帰り道、エルシーは何度も振り返りながら、見つけた村人のそばを離れなかった。`);
    }
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      const displayName = getDisplayName(adv);
      const roleNote = adv.id === "adv_elsie" ? "鼻と警戒で"
        : adv.job === "斥候" ? "足跡追跡で" : adv.job === "薬草師" ? "痕跡判断で"
          : adv.job === "見習い盾役" ? "帰路確認で" : adv.job === "戦士" ? "呼びかけと支援で"
            : adv.personality === "慎重" ? "慎重な捜索で" : "救助補助で";
      adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
    });

    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      // ★ 専用分岐でも観察記録の生成を呼ぶ（2026-09-15・EX-105）。null を直書きすると、
      //   この分岐を使う依頼に観察対象を付けた瞬間、**記録が1行も出ないまま黙って通る**。
      observationNotes: generateObservationNotes(quest, party, adventurerItemIds, rng),
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
      usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
      hiddenTags: { rescue: true, outcome, ...fieldworkHiddenTags(field.fw), recordDensityGain: 1 + logs.length },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    };
  }

  // 護衛依頼：夕市帰りの親子の付き添い
  if (quest.id === "quest_caravan_escort") {
    // ★ 冬越えの粥（遠出の戦闘）：撤退の閾値を一律で上げる。報告書に休みの場面が無いので行は足さない。
    const porridge = winterPorridgeFor(quest, party, expedition);
    const battle = simulateBattle(quest, party, itemIds, rng, porridge ? { retreatThresholdShift: porridge.retreatShift } : {});
    // 煙幕S1（2026-07-25）：煙幕による離脱は時点を問わず部分成功。完全成功は戦って勝つしかない。
    // 部分成功は捜索チェーンを発火させない（fail/bailのみが発火）。
    let branch;
    if (!battle) branch = "fail";
    else if (battle.outcome === "victory") branch = battle.stage === "軽" ? "great_light" : "great_wound";
    else if (battle.outcome === "withdraw_first" && battle.smoke.questContinues) branch = "partial_detour"; // 会敵回避＝遠回りの遅延
    else if (battle.outcome === "withdraw_first") branch = "avoid"; // ★段階1＝挑まずに引き返す（負傷なし・報酬なし。2026-07-30）
    else if (battle.outcome === "withdraw_emergency" && battle.smoke.held) branch = "partial_loss"; // 交戦離脱も煙幕で追撃を断てる
    else if (battle.outcome === "withdraw_emergency" && partyHasElsie(party)) branch = "partial_elsie"; // E2：エルシーの早い警告が退き際を整える
    else if (battle.outcome === "withdraw_emergency") branch = "bail"; // 荷を置いて退く（臨時判断による撤退）
    else branch = "fail";
    const missingIds = battleMissingIds(battle, party); // 敗北（fail）時のみ非空（EX-070）

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const caravanSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${caravanSupplyDesc.length > 0 ? caravanSupplyDesc.join(" / ") : "なし"}。`);
    // ★ 捜索の恩（2026-12-18・P-062）：隊商を取り戻したあと最初の護衛だけ、出発のところに名指しの行を出す。乱数は使わない
    caravanGratitudeLines(party).forEach((text) => add("action", text));

    const caravanLogs = generateCaravanEscortLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue });
    caravanLogs.forEach((line) => add(line.kind, line.text, line.tag));

    // 交戦ドラマログ（案D・スライス2）：events を1行1アクションで描画。結果ログより前に入れる。
    generateCaravanBattleDramaLog(battle, party, rng).forEach((line) => add(line.kind, line.text, line.tag));

    const outcomeInfo = caravanEscortOutcomeText(branch, party, rng);
    if (missingIds.length > 0) add("drama", missingLineText(missingIds, party)); // 連れ帰れなかった（EX-070）
    add("action", outcomeInfo.line);
    if (branch === "bail") add("action", `商人は荷の行方を目で追ったまま、しばらく口を開かなかった。`);
    if (branch === "partial_loss" || branch === "partial_elsie") add("action", `商人は減った荷を数え直し、それでも歩みを止めなかった。`);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    return finalizeQuestReport({
      expedition,
      quest,
      party,
      logs,
      rng,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, {
        result: outcomeInfo.result,
        elsieRoleNote: "鼻と警戒で",
        roleNoteFor: (adv) => {
          if (adv.job === "戦士") return "前衛で受け止め";
          if (adv.job === "見習い盾役") return "退路と足場確保で";
          if (adv.job === "斥候") return "先行偵察で";
          if (adv.job === "薬草師") return "手当てと後方支援で";
          if (adv.personality === "慎重") return "撤退判断で";
          return "隊商の護りで";
        }
      }),
      departConditions,
      adventurerItemIds,
      itemIds,
      // ★ 支給品のハイライトは、実際に効いたときだけ出す（2026-08-04・EX-052。EX-050 と同じ形）。
      usedItemIds: effectiveBattleItemIds(battle),
      tensionValue,
      tensionLevel,
      // battleHpRatios: 帰還時の個人HP率。負傷の確定に使う（第3段階）。エルシーは戦闘のHP管理外なので含まれない。
      hiddenTags: { escort: true, caravan: true, battleOutcome: battle ? battle.outcome : "no_enemy", branch, battleGrowth: caravanBattleGrowthSummary(battle, party), battleHpRatios: battleHpRatiosOf(battle), battleCritIds: battleCritIdsOf(battle), ...(missingIds.length > 0 ? { missingIds } : {}) },
      wrapElsie: true
    });
  }

  // 隊商捜索チェーン：護衛失敗の後日談（stage1＝緊急捜索／stage2＝最後の手がかり）
  if (quest.id === "quest_caravan_search" || quest.id === "quest_caravan_lastchance") {
    const stage = quest.id === "quest_caravan_search" ? 1 : 2;
    // ★ 結末（見つかるか）は編成で決まるまま据え置く（2026-07-31）。ロストは
    //   「最後のチャンスで不適切な編成を選んだときだけ」と確定済みで、天候や疲労で
    //   隊商を失わせるのはその確定事項を壊す。共通経路は消耗と工程ログにだけ効かせる。
    // ★ 結末は工程ではなく編成で決まる（2026-07-30 裁定）。その「どう決まるか」は
    //   依頼データの outcomeOverride が持つ（2026-08-01・段階3）。
    const searchOutcome = overriddenOutcome(quest, { party, itemIds });
    const found = searchOutcome !== quest.outcomeOverride.default;
    const porridge = winterPorridgeFor(quest, party, expedition);
    const beside = besideYouFor(quest, party, expedition);
    const fw = simulateFieldwork(quest, party, itemIds, rng, { weather: expedition.departWeather ?? "晴れ", ...(porridge ? { fatigueScale: porridge.scale } : {}),
      ...(beside ? { smallPartyExtraScale: beside.extraScale } : {}) });
    if (porridge?.line) fw.porridgeLine = porridge.line;
    if (beside?.line) fw.besideLine = beside.line;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const searchSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${searchSupplyDesc.length > 0 ? searchSupplyDesc.join(" / ") : "なし"}。`);

    const searchLogs = generateCaravanSearchLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue, stage, found });
    searchLogs.forEach((text) => add("action", text));
    if (fw.porridgeLine) add("action", fw.porridgeLine);
    if (fw.besideLine) add("action", fw.besideLine);
    fieldworkLogLines(fw, rng).forEach((line) => add(line.kind, line.text, line.tag));

    const outcomeInfo = questOutcomeText(quest.id, searchOutcome, party, itemIds);
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    return finalizeQuestReport({
      expedition,
      quest,
      party,
      logs,
      rng,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines: buildSafeAdventurerHistoryLines(party, quest, {
        result: outcomeInfo.result,
        elsieRoleNote: "鼻での追跡で",
        roleNoteFor: (adv) => {
          if (adv.job === "斥候") return "足跡の追跡で";
          if (adv.personality === "慎重") return "手がかりの見極めで";
          return "捜索の同行で";
        }
      }),
      departConditions,
      adventurerItemIds,
      itemIds,
      tensionValue,
      tensionLevel,
      hiddenTags: {
        searchChain: true,
        searchStage: stage,
        searchSuccess: found,
        ...fieldworkHiddenTags(fw),
        branch: found ? "recovered" : (stage === 2 ? "lost" : "fail")
      },
      usedItemIds: effectiveItemIds(fw),
      wrapElsie: true
    });
  }

  if (quest.id === "quest_evening_market_escort") {
    // 古地図の効きは共通経路（道の負荷の軽減）に移した（2026-07-31）
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const escortSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${escortSupplyDesc.length > 0 ? escortSupplyDesc.join(" / ") : "なし"}。`);

    const escortLogs = generateEveningEscortLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue,
      // ★ 「使わずに済んだ」と書いてよいかの事実（2026-09-12・EX-082）
      whistleUsed: (field.fw?.events ?? []).some((e) => e.itemId === "item_whistle") });
    // ★ 最後の1行は家に着いたところ。工程エンジンの行（道中）より先に書くと、着いたあとに道中が続く（EX-172【4】）
    const arrivalLine = escortLogs[escortLogs.length - 1];
    escortLogs.slice(0, -1).forEach((text) => add("action", text));
    field.logLines.forEach((line) => add(line.kind, line.text, line.tag));
    // 引き返した回は家に着いていないので、到着の行を書かない（抽選は済んでいる＝乱数の消費は同じ）
    if (!field.turnBack) add("action", arrivalLine);

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : eveningEscortOutcomeText(outcome, party, rng);
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      const displayName = getDisplayName(adv);
      const roleNote = adv.id === "adv_elsie" ? "鼻と付き添いで"
        : adv.job === "見習い盾役" ? "前衛と足場確認で" : adv.job === "斥候" ? "道選びで"
          : adv.job === "戦士" ? "荷物運搬で" : adv.job === "薬草師" ? "気配りと付き添いで"
            : adv.personality === "慎重" ? "安全な道選びで" : "護衛補助で";
      adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
    });

    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      // ★ 専用分岐でも観察記録の生成を呼ぶ（2026-09-15・EX-105）。null を直書きすると、
      //   この分岐を使う依頼に観察対象を付けた瞬間、**記録が1行も出ないまま黙って通る**。
      observationNotes: generateObservationNotes(quest, party, adventurerItemIds, rng),
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
      usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
      hiddenTags: { escort: true, outcome, ...fieldworkHiddenTags(field.fw), recordDensityGain: 1 + logs.length },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    };
  }

  // 記録依頼：古い石碑の拓本
  if (quest.id === "quest_old_stele_rubbing") {
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const soloAdv = isSoloHumanParty(party);
    add("", soloAdv
      ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
      : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
    const steleSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${steleSupplyDesc.length > 0 ? steleSupplyDesc.join(" / ") : "なし"}。`);

    const steleLogs = generateSteleRubbingLogs(quest, party, adventurerItemIds, rng, { itemIds, departConditions, tensionValue });
    steleLogs.forEach((text) => add("action", text));
    field.logLines.forEach((line) => add(line.kind, line.text, line.tag));

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : steleRubbingOutcomeText(outcome, party, rng);
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      const displayName = getDisplayName(adv);
      const roleNote = adv.id === "adv_elsie" ? "鼻と警戒で"
        : adv.job === "斥候" ? "位置照合で" : adv.job === "薬草師" ? "拓本と判読で"
          : adv.job === "見習い盾役" ? "紙の固定で" : adv.job === "戦士" ? "作業補助で"
            : adv.personality === "慎重" ? "保存優先の判断で" : "記録補助で";
      adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
    });

    return {
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      // ★ 専用分岐でも観察記録の生成を呼ぶ（2026-09-15・EX-105）。null を直書きすると、
      //   この分岐を使う依頼に観察対象を付けた瞬間、**記録が1行も出ないまま黙って通る**。
      observationNotes: generateObservationNotes(quest, party, adventurerItemIds, rng),
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
      usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
      hiddenTags: { record: true, outcome, ...fieldworkHiddenTags(field.fw), recordDensityGain: 1 + logs.length },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    };
  }

  // 生活依頼（lifeQuestEventPools に登録されているもの）は専用フローで生成
  if (lifeQuestEventPools[quest.id]) {
    const pool = lifeQuestEventPools[quest.id];
    const workEvents = pickMany(pool.workEvents, 3 + Math.floor(rng() * 2), rng);
    const field = resolveFieldwork(quest, party, itemIds, expedition.departWeather ?? "晴れ", rng, expedition);
    const outcome = field.outcome;

    const outcomeInfo = field.turnBack
      ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
      : lifeQuestOutcomeText(quest, party, itemIds, outcome, rng);
    // ★ 個人イベントは既存2件の書き分けしか持っていないので、新クエストでは出さない
    //   （出すと廃屋の文が流れ込む）。最初のクエストは短いままでよい。
    const personal = quest.id === "quest_tavern_errand"
      ? null
      : lifeQuestPersonalEventText(quest, party, rng, tensionValue ?? 50);
    // ★ 天候を渡す（2026-09-12・EX-082）。遠征依頼フローは渡していて、ここだけ抜けていた＝渡し忘れ。
    //   渡さないと油紙の分岐が常に「使わずに済んだ」側に落ちる（廃屋は小雨でも食い違っていた）。
    const supply = supplyEventText(quest, party, adventurerItemIds, rng, expedition.departWeather ?? "晴れ");
    const statsLog = statsPersonalityLog(party, rng, quest);
    const observationNotes = generateObservationNotes(quest, party, adventurerItemIds, rng);

    const arrivalLines = {
      quest_wedding_support: [
        `会場に着くと、すでに準備の真っ最中だった。依頼人の顔に安堵が浮かんだ。花の飾り付けはまだ途中だった。`,
        `町の小さな祝宴会場に着いた。外には招待客らしい人が少しずつ集まり始めていた。`
      ],
      quest_tavern_errand: [
        // ★ 「昼の支度」は朝・昼に出た回だけ（2026-11-02）。夕方・夜に出た回に出すと、
        //   報告書の頭にある「出発時：夜」と食い違う＝報告書が嘘をつく。
        //   差し替えは1行だけにして、候補の数（＝乱数の引き方）は変えない。
        //   夕方は店を開けたところ（最初の客）、夜はもう客でにぎわっている（通読係の指摘・EX-172）。
        ({
          夕方: `酒場はギルドの隣で、扉を開けると、もう最初の客が席についていた。`,
          夜: `酒場はギルドの隣で、扉を開けると、店はもう客でにぎわっていた。`
        })[departConditions?.timeOfDay] ?? `酒場はギルドの隣で、扉を開けるとまだ昼の支度の途中だった。`,
        `隣の酒場に入ると、床を拭いていた主人が顔を上げた。`
      ],
      quest_old_house_cleanup: [
        `町外れの家屋に着いた。戸は開いたまま、中は物が積み重なっていた。`,
        isMultiHumanParty(party)
          ? `古い家屋の前に立った。一行は外から中を見渡し、どこから手をつけるかを相談した。`
          : `古い家屋の前に立った。${partyActorSubject(party)}は外から中を見渡し、どこから手をつけるかを判断した。`
      ]
    };

    add("", `${partySubject(party)}が「${quest.title}」のため、${quest.area}へ向かった。`);
    const lifeSupplyDesc = party.map((adv) => {
      const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
      return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
    }).filter(Boolean);
    add("", `支給品：${lifeSupplyDesc.length > 0 ? lifeSupplyDesc.join(" / ") : "なし"}。`);
    add("", pickOne(arrivalLines[quest.id] ?? [`${quest.area}に到着した。`], rng));
    // 工程の行を作る。★ 乱数はこれまでどおり、選んだ順に引く（引く順を変えると、行の文まで入れ替わるため）
    const workLines = workEvents.map((eventName) => ({
      eventName,
      text: workEventText(quest, eventName, party, itemIds, rng, departFilterOf(quest, departConditions))
    }));
    // ★ 手順に順番がある依頼は、書く順だけを手順の並びにそろえる（EX-172【4】）
    if (pool.order) {
      workLines.sort((a, b) => pool.order.indexOf(a.eventName) - pool.order.indexOf(b.eventName));
    }
    // 運び終えたときの工程（arrivalStep）は、担ぐ行・工程エンジンの行のあとへ回す
    const arrivalStepLines = workLines.filter((work) => work.eventName === pool.arrivalStep);
    workLines.filter((work) => work.eventName !== pool.arrivalStep).forEach((work) => add("action", work.text));
    // ★ 樽を担ぐ工程は担ぎ手が変わると文が変わる（2026-08-05・EX-053）。
    let suppressSupportLine = false;
    if (quest.id === "quest_tavern_errand") {
      const barrel = tavernBarrelLine(field.fw, party, rng);
      if (barrel) add("action", barrel);
      // ★ 樽の行が出た回は工程固有文（「樽を担ぎ、休まず…」）を出さない（2026-08-18・EX-071）。
      //   同じ事実を二度書く二重行になるため。tendencies 分岐＝担ぎ手の性格が出る側を残す。
      //   ★ 汎用の衝突検知にはしない（樽の行と工程固有文の個別の衝突。2例目が出てから考える）。
      //   抽選（pickOne）は既に済んでいるので、ここで落としても乱数の消費は変わらない。
      suppressSupportLine = Boolean(barrel) && field.fw?.support?.label === "樽を担ぐ";
    }
    field.logLines.forEach((line) => {
      if (suppressSupportLine && line.support) return;
      add(line.kind, line.text, line.tag);
    });
    arrivalStepLines.forEach((work) => add("action", work.text));
    if (personal) add("drama", personal);
    if (supply) add("drama", supply);
    if (statsLog) add("drama", statsLog);
    add("action", outcomeInfo.line);
    add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

    const adventurerHistoryLines = {};
    party.forEach((adv) => {
      const displayName = getDisplayName(adv);
      const roleNote = adv.id === "adv_elsie" ? "鼻と警戒で"
        : adv.personality === "世話焼き" ? "気配りと補助で" : adv.personality === "慎重" ? "丁寧な確認で" : adv.personality === "豪胆" ? "力仕事で" : "一員として";
      adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
    });

    return withElsieLog({
      id: newReportId(),
      questId: quest.id,
      adventurerIds: expedition.adventurerIds,
      adventurerItemIds,
      itemIds,
      opened: false,
      applied: false,
      result: outcomeInfo.result,
      summary: outcomeInfo.summary,
      historyLine: outcomeInfo.history,
      adventurerHistoryLines,
      logs,
      observationNotes,
      departConditions,
      highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
      usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
      hiddenTags: { workEvents, outcome, ...fieldworkHiddenTags(field.fw), recordDensityGain: 1 + logs.length },
      ...tensionMeta,
      createdAt: new Date().toISOString()
    }, quest, party, rng);
  }

  // 遠征依頼フロー
  const pool = questEventPools[quest.id];

  const weather = expedition.departWeather ?? "晴れ";
  // 出発時の条件（時刻・天気・距離）。合わない文を候補から外すのに使う（EX-172）
  const depart = departFilterOf(quest, departConditions);
  const roadEvents = pickMany(pool.roadEvents, 2 + Math.floor(rng() * 2), rng);
  // 支給品と編成の効きは共通経路へ移した（2026-07-31）。油紙＝天候、古地図＝道の負荷、
  // 薬草師や配達人の腕＝その依頼で使う育成値、として工程の判定に入る。
  const field = resolveFieldwork(quest, party, itemIds, weather, rng, expedition);
  const outcome = field.outcome;

  const outcomeInfo = field.turnBack
    ? fieldworkTurnBackOutcomeText(quest, party, field.fw)
    : outcomeText(quest, party, itemIds, outcome, rng, depart);
  const personal = personalEventText(quest, party, rng, outcomeInfo.result);
  const supply = supplyEventText(quest, party, adventurerItemIds, rng, weather);
  const statsLog = statsPersonalityLog(party, rng, quest);
  // 結末（触れたかどうか）を観察記録に渡す（見慣れない草。2026-11-09）
  const observationNotes = generateObservationNotes(quest, party, adventurerItemIds, rng, outcomeInfo.result);

  const soloAdv = isSoloHumanParty(party);
  const companion = isCompanionParty(party);
  add("", soloAdv
    ? `${partySubject(party)}は「${quest.title}」のため、ひとりで${quest.area}へ向かった。`
    : `${partySubject(party)}は「${quest.title}」のため、${quest.area}へ向かった。`);
  const supplyDesc = party.map((adv) => {
    const advItems = getAdvItemIds(adventurerItemIds, adv.id).map((iId) => getItem(iId)?.name).filter(Boolean);
    return advItems.length > 0 ? `${getDisplayName(adv)}：${advItems.join("・")}` : null;
  }).filter(Boolean);
  add("", `編成：${formatNames(party)}。支給品：${supplyDesc.length > 0 ? supplyDesc.join(" / ") : "なし"}。`);
  add("", generateWeatherLog(quest, party, weather, rng, depart), "weather"); // ★ 天候の行の印（EX-157【2】）
  roadEvents.forEach((eventName) => add("action", roadEventText(quest, eventName, party, itemIds, rng, { porridge: field.porridge, depart, result: outcomeInfo.result })));
  field.logLines.forEach((line) => add(line.kind, line.text, line.tag));
  if (personal) add("drama", personal);
  if (supply) add("drama", supply);
  if (statsLog) add("drama", statsLog);
  add("action", outcomeInfo.line);
  add("afterglow", outcomeInfo.after, outcomeInfo.afterTag);

  const adventurerHistoryLines = {};
  party.forEach((adv) => {
    const displayName = getDisplayName(adv);
    const roleNote = adv.id === "adv_elsie" ? "鼻と警戒で"
      : adv.job === "斥候" ? "確認役として" : adv.job === "薬草師" ? "採集と手当で" : adv.job === "戦士" ? "荷運びと警戒で" : soloAdv ? "単独で" : companion ? "エルシーと同行で" : "一行の一員として";
    adventurerHistoryLines[adv.id] = `${quest.title}：${outcomeInfo.result}。${displayName}は${roleNote}記録に残った。`;
  });

  return withElsieLog({
    id: newReportId(),
    questId: quest.id,
    adventurerIds: expedition.adventurerIds,
    itemIds: expedition.itemIds,
    opened: false,
    applied: false,
    result: outcomeInfo.result,
    summary: outcomeInfo.summary,
    historyLine: outcomeInfo.history,
    adventurerHistoryLines,
    logs,
    adventurerItemIds,
    observationNotes,
    departConditions,
    highlight: generateHighlight(quest, party, itemIds, departConditions, outcomeInfo.result, rng, effectiveItemIds(field.fw)),
    usedItemIds: effectiveItemIds(field.fw), // 在庫の消耗品の判定が読む（2026-09-23・EX-144）
    hiddenTags: {
      weather,
      roadEvents,
      outcome,
      ...fieldworkHiddenTags(field.fw),
      recordDensityGain: 1 + logs.length
    },
    createdAt: new Date().toISOString()
  }, quest, party, rng);
}

// 就任日を持たない旧セーブの補完（2026-08-09・EX-065）。
// ★ 就任の時刻はこれまで記録していないので、既存の項目からは正確には導けない。
//   最古の報告書の作成日時が唯一の手がかり（就任後に書かれたものなので下限になる）で、
//   報告書もなければ、この読み込み時刻を就任日として置く。`schemaVersion` は上げない
//   （項目を1つ足しただけで、上げると報告書も名前も全部消えるため）。
if (state.player?.interviewDone && typeof state.player.appointedAt !== "number") {
  const times = state.reports
    .map((report) => Date.parse(report.createdAt ?? ""))
    .filter((t) => Number.isFinite(t));
  state.player.appointedAt = times.length > 0 ? Math.min(...times) : Date.now();
  saveState();
}

// 保存データを消して最初からやり直す（確認つき）。★ 2026-12-05・P-038：以前は画面上の「Mock初期化」ボタンを .click() で呼んでいたが、
//   帯を消したので処理そのものを関数にした。呼び口は2つ＝?dev=1 のホームの下の道具の並びの「Mock初期化」と、運営不能の「最初からやり直す」（?dev=1 なしでも動く）。
function resetMockData() {
  const ok = confirm("保存データを消して、最初からやり直しますか？");
  if (!ok) return;
  localStorage.removeItem(STORAGE_KEY);
  // ★ 綴じた記録も消す（2026-09-21・EX-141）。残すと、面接からやり直した直後に**前の人生の記録へ戻れて**しまう。
  localStorage.removeItem(BOUND_STORAGE_KEY);
  bindNoticeText = null;
  delete speechWindowPage["gameOverReception"]; // P-035
  // 面接の途中で押されても最初に戻るよう、面接の進みと立ち絵の控えも戻す（P-039。?dev=1 の面接の画面の「Mock初期化」から呼ぶため）
  interviewStep = 0;
  interviewDraft = { name: "", unnamed: false, motive: null, memoSaved: false };
  Object.keys(speechWindowPage).filter((k) => k.startsWith("iv")).forEach((k) => delete speechWindowPage[k]);
  speechWindowStep = -1;
  clearTimeout(interviewMouthTimer);
  interviewMouthViewKey = null;
  interviewMouthOpenUntil = 0;
  interviewEnterHeldKey = null;
  interviewShownFace = null;
  interviewShownHired = false;
  interviewFadeJob = null;
  bindRestoreConfirmOpen = false;
  state = createInitialState();
  selectedQuestId = null;
  selectedAdventurerIds = [];
  selectedSharedItems = [];
  selectedObsHolders = [];
  editingAdventurerId = null;
  route = "home";
  render();
}

// ★ 毎秒の再描画と初回描画は**このファイルの末尾**にある（2026-09-18・EX-130）。
//   ここに置いてはいけない——理由は末尾の注記を読むこと。
// === 戦闘エンジン（土台） =====================================================
// 隊商護衛の掴み体験に向けた内部エンジン。まだ報告書ログ生成には接続していない。
// 検証用: DevToolsコンソールで debugBattleSim() を実行する。
// 数値はすべて叩き台（docs/CURRENT_SPEC.md「戦闘システム」参照）。

const BATTLE_TUNING = {
  jobBaseHp: { "戦士": 95, "見習い盾役": 110, "斥候": 78, "薬草師": 72 },
  defaultJobBaseHp: 85,
  hpPerSurvival: 0.6,
  frontOrder: ["戦士", "見習い盾役", "斥候", "薬草師"],
  retreatJobBase: { "斥候": 50, "薬草師": 55, "見習い盾役": 65, "戦士": 80 },
  retreatJobDefault: 55,
  retreatPersonalityShift: { "慎重": -10, "豪胆": 10, "我慢強い": 10 },
  scoreElsieBonus: 10,
  // ★ 煙幕の判断ボーナス（旧 scoreSmokeBonus: 30）は 2026-07-31 に廃止。
  //   煙幕は撤退の成否（retreatSuccessSmokeBonus）と結末（partial_loss / partial_detour）にだけ効く。
  scoreEnemyLowHpPenalty: -25,
  enemyLowHpRatio: 0.2,
  // ★ 包帯（正確には quest.battleEffectiveItemIds の残り個数）が判断を継続寄りに倒す重み。
  //   2026-09-13 に -20 → -10（EX-090 で測り、EX-091 で実施）。★ 下げた理由は「包帯を判断から外す」
  //   ではなく **-20 が事実より楽観していた**こと——護衛では包帯1枚が勝率を 1.6%→6.0% しか動かさないのに、
  //   段階1の判断を「引き返す」から「挑む」へ反転させ、bail 48%/fail 45%/勝利 6% の戦いを作っていた。
  //   ★ 反転の境界は実測済み：**護衛は -18 以下で反転／納屋は -1 以下で反転**（接敵スコア 護衛 57→37・
  //   納屋 40→20、成立に要るスコアはどちらも 40）。-10 は -17〜-2 の窓の中で、
  //   **納屋の反転（勝率 64.4%＝妥当）を残したまま護衛の反転だけを消す**値。
  //   ⚠️ 0 にはしない。**「医療品を判断から外す」は 2026-07-31 に却下済み**（包帯は「勝つ手段がまだある」側）。
  scoreEffectiveItemPenalty: -10,
  frontDamageShare: 0.6,
  attackSqrtCombatCoef: 3.5,
  attackWeaponCoef: 2,
  // ★ guard のスケール（2026-07-30）。武器の guard は 0〜50 で持ち、被ダメから引くのはその 1/10。
  //   刻みを細かくするためだけの変更で、実効引き量（ミナ2/ガッド3/エルネ3/ロウ5）は据え置き。
  //   実効引き量が同じならバランスは変わらないことを実測で確認済み（軽・深手・ダメ0が誤差内一致）。
  //   ★ guard は成長しない。装備が決めるものなので、育つ数値とは別に扱う（詳細は DECISION_LOG）。
  guardScale: 0.1,
  // ★ power も guard と同じ流儀（2026-07-30）。武器の power は 0〜50 で持ち、与ダメ式に入るのは
  //   その 1/10。装備が決める値なので guard と揃えた。実効値（ミナ2/ガッド5/エルネ2/ロウ3）は据え置き。
  //   ★ power も成長しない（guard と同じ理由）。
  powerScale: 0.1,
  strongDealRatio: 1.08,
  strongTakeHpRatio: 0.12,
  varianceMin: 0.75,
  varianceMax: 1.25,
  maxRounds: 8,
  // ★ 撤退判断の4段階（2026-07-30）。段階1＝接敵で引く／段階2＝想定超過の被害（動揺）／
  //   段階3＝以後は毎ラウンド判定／段階4＝相手を見て決める。**撤退の最終決定は段階4だけ**。
  //   旧 R3 の定期判断は段階3に吸収して廃止した（実測で発火 0件だった）。
  // forecast＝「倒すまでのラウンド数 ÷ こちらが持たないラウンド数」。1.0 で互角、大きいほど絶望的。
  //   ★ これで初めて敵の threat と最大HPの絶対値が式に入る（旧式は敵HPの割合しか見ていなかった）。
  //   score = (比 − 1) × scale + offset。offset は閾値の最小（ミナ40）に合わせてある＝互角で誰も引かない。
  forecastScoreScale: 50,
  forecastScoreOffset: 40,
  forecastRatioCap: 6, // 絶望の度合いに上限を置く（スコアが桁で暴れないように）
  // 撤退は失敗しうる（失敗したら戦闘続行）。エルシーがいれば必ず成功する。
  retreatSuccessBase: 0.6,
  retreatSuccessSmokeBonus: 0.3,
  // 軽（浅手）判定の累積被ダメ閾値。軽＝「手負いはあったが浅く、手当てで戻した」（原設計の「軽傷で勝利」）。
  // ★ 0.30 の根拠（2026-07-31）：**状態語の「手負い」の定義を、一行全体に当てた量**。
  //   手負いは HP率 70% 以下＝3割を失ったとき。その定義をパーティ総量にそのまま伸ばして
  //   **「一行全員が手負いになる量を削られたら、もう浅手ではない」**とした。
  // ★★ 値の決め方が変わった。0.18/0.25/0.26 はいずれも**軽の割合を目標値に合わせるための逆算**で、
  //   その目標値（20〜30帯）の根拠が汚染されていたため 2026-07-31 に帯ごと取り下げた。
  //   **今の値は既存の定義から導いたもので、出てきた分布はそのまま受ける**（目標値は置かない）。
  lightWoundRatio: 0.30,
  healAmount: 15,
  // 損耗による与ダメ低下（状態語連動・段階的）。因果が読めることを最優先（2026-07-24）
  woundAttackMult: { "手負い": 0.8, "深手": 0.5 },
  // 臨時撤退判断（スライス9）：仲間が深手/不能になった動揺のショック補正と、1戦闘あたりの発火上限
  emergencyShock: { "深手": 30, "戦闘不能": 50 },
  emergencyCap: 2,
  // ★ クリティカル＝深手（2026-07-29）。深手を「累積」から「事件」に変える。
  //   HP率での深手判定はやめ、クリティカルを受けたこと自体を深手とする。1発で届くので
  //   連続ラウンド数を要さず、前衛の交代制（H1-a）と劇的な分岐が両立する。
  // ★ 上限は設けない。HP0 は死ではなく行方不明（捜索チェーン行き）なので、
  //   「2連続で即死しない」条件はもともと満たされている。上限を入れると
  //   意図的に殴られることが安全になり、自爆成長を許可してしまう。
  critRate: 0.05,
  critMultiplier: 2,
  // ★ 素ダメージが小さすぎる一撃はクリティカル判定をしない（2026-07-31）。
  //   「0ダメージの被弾では判定しない」の延長線で、**総ダメージは動かさない**
  //   （クリティカルに下限を入れて底上げする案は却下済み。底上げすると軽が下がり、
  //     lightWoundRatio の再調整が連鎖する）。
  // ★ 受け手の maxHp 比で持つ。「致命の一撃と呼べる重さか」は**受け手基準の不変量**なので、
  //   ロウ（125）とエルネ（79）で意味が変わってはいけない（2026-07-29「不変量は比率で持つ」）。
  //   敵の threat 比で持つ案は却下＝**致命かどうかを相手の都合で決めることになる**。
  // ★ 0.05 の根拠：4人編成では素ダメージに谷がある（前衛シェア0.6と後衛の頭割り0.4÷3の構造。
  //   threat38 なら後衛1〜4／前衛12〜26で、5〜11は0件）。0.05＝閾値3.95〜6.25 はその谷の中。
  //   0.08 まで上げると畑（threat16）の深手が0.7%になり、**低危険帯から危険が消える**ので採らない。
  // ★★ これで深手が 53% → 19% になるが、**下がったのではなく本来の値**。
  //   旧53%のうち 64.9% は「6ダメージの致命の一撃」＝後衛のかすり傷を深手に数えていた分。
  critMinHpRatio: 0.05
};

// ★ 依頼データの宣言 `battleWeakenedBy` で、支給品を持っているときだけ敵を弱くする
//   （2026-09-13・EX-092）。**特殊分岐ではなく宣言**なので、持たない依頼は今までどおり。
//   ねらいは「ランタンを通常の戦闘計算に乗せる」こと——そうすれば育成で越えられる形が自動的に
//   成立し、エンジンの外に特殊裁定を積まずに済む。
//   ⚠️ id / name / shortName は保つ（`battle.enemyId` から名前を引き直す箇所が3つある）。
function getEnemyForQuest(quest, heldItemIds) {
  if (!quest || !quest.enemyId || !Array.isArray(window.masterEnemies)) return null;
  const base = window.masterEnemies.find((e) => e.id === quest.enemyId) ?? null;
  if (!base) return null;
  const weaken = quest.battleWeakenedBy;
  if (!weaken || !Array.isArray(heldItemIds) || !heldItemIds.includes(weaken.itemId)) return base;
  return {
    ...base,
    hp: Math.max(1, Math.round(base.hp * (weaken.hp ?? 1))),
    threat: Math.max(1, Math.round(base.threat * (weaken.threat ?? 1)))
  };
}

// 前衛は毎ラウンド選び直す。HP率のもっとも高い者が前へ出る（H1-a・2026-07-29）。
// ★ 消耗した者を前に立たせ続けない＝「盾役が消耗したら次の者が前へ出る」。
//   以前は frontOrder の先頭固定で、倒れたときしか交代しなかったため負傷が前衛1人に集中していた。
// frontOrder は初期の立ち位置を決める役目として残す（1ラウンド目は全員HP率1.0なのでここで決まる）。
function pickBattleFront(fighters) {
  const alive = fighters.filter((f) => !f.downed);
  if (alive.length === 0) return null;
  const hpRatio = (f) => (f.maxHp > 0 ? Math.max(0, f.hp) / f.maxHp : 0);
  const sorted = [...alive].sort((a, b) => {
    const ah = hpRatio(a);
    const bh = hpRatio(b);
    if (ah !== bh) return bh - ah;
    const ai = BATTLE_TUNING.frontOrder.indexOf(a.job);
    const bi = BATTLE_TUNING.frontOrder.indexOf(b.job);
    const ar = ai === -1 ? 99 : ai;
    const br = bi === -1 ? 99 : bi;
    if (ar !== br) return ar - br;
    return (b.courage ?? 0) - (a.courage ?? 0);
  });
  return sorted[0];
}

// 「倒すまでのラウンド数」と「こちらが持たないラウンド数」の比（2026-07-30）。
// ★ これが「こいつに勝つ手段がもうない」の中身。1.0 で互角、1 を大きく超えると絶望的。
//   1ラウンドに通る被ダメは threat から生存者の guard 合計を引いた値で近似する
//   （実測と一致：野盗 38−13=25 に対し実測 25.0／大熊 46−13=33 に対し実測 33.0）。
// ★ 修正（2026-07-31）：「持たない」は**パーティ総HPと前衛の残り時間の短い方**で見る。
//   総HPだけで見ると前衛60%集中を無視するので、実際には前衛が先に崩れる編成を「やや不利」と
//   読んでしまう（ミナ+ガッドが比1.21なのに実際の勝率1.6〜16%だった）。
//   崩れるのは列であって総量ではない。「判断は常に正しい」を守るための精度修正。
function computeBattleForecast(fighters, enemyHpNow, enemy) {
  const alive = fighters.filter((f) => !f.downed);
  if (alive.length === 0) return { roundsToKill: Infinity, roundsToFall: 0, ratio: Infinity };
  const offense = alive.reduce((sum, f) => sum + f.attack * (BATTLE_TUNING.woundAttackMult[f.status] ?? 1), 0);
  const roundsToKill = offense > 0 ? Math.max(0, enemyHpNow) / offense : Infinity;
  const guardSum = alive.reduce((sum, f) => sum + f.weaponGuard, 0);
  const perRoundTake = Math.max(1, enemy.threat - guardSum);
  const allyHp = alive.reduce((sum, f) => sum + Math.max(0, f.hp), 0);
  const roundsToFallByHp = allyHp / perRoundTake;
  // 前衛が受ける取り分（他に人がいなければ全部その人に来る）
  const front = pickBattleFront(fighters);
  const frontShare = alive.length > 1 ? BATTLE_TUNING.frontDamageShare : 1;
  const frontTake = Math.max(1, enemy.threat * frontShare - (front?.weaponGuard ?? 0));
  const roundsToFrontFall = Math.max(0, front?.hp ?? 0) / frontTake;
  const roundsToFall = Math.min(roundsToFallByHp, roundsToFrontFall);
  const ratio = roundsToFall > 0 ? roundsToKill / roundsToFall : Infinity;
  return { roundsToKill, roundsToFall, roundsToFallByHp, roundsToFrontFall, ratio };
}

// 段階1（接敵）と段階4（相手を見て決める）の冷静な判断。相手の**残り**と相手の**強さ**の両方を見る。
// ★ 損耗は forecast の中（現在HP）に入っているので、旧式のように別項で足さない（二重計上を避ける）。
// ★ 医療系支給品は「残り個数」で効く（2026-07-30 裁定）。あるうちは粘り、使い切った瞬間に引く側へ倒れる。
// ★★ 一般則（2026-07-31 裁定）：**判断に入るのは「勝てるか」に関わるものだけ。
//    「逃げやすいか」は撤退の成否にだけ効く。** 人が撤退を決めるのは「勝つ手段がもうない」と
//    思ったときで、「逃げ道があるから逃げよう」ではない。
//   → 煙幕（逃げる手段）もエルシー（逃げる手段）も、段階1・段階4のどちらでも判断に入れない。
//     効くのは撤退の成否（`retreatSuccessSmokeBonus` / エルシーは必ず成功）と結末だけ。
//     判断に足していたときは、勝てる編成が煙幕を持っただけで離脱していた（1.3%→35.1%）。
//   ※ 段階2（動揺）のエルシー+10 は別（犬の警告＝本能。2026-07-24 の裁定のまま残す）。
//   ※ 包帯は「勝つ手段がまだある」側なので判断に入れてよい（継続寄り）。
function computeBattleResolveDecision(fighters, enemyHpNow, enemy, context, at = "resolve") {
  const alive = fighters.filter((f) => !f.downed);
  const forecast = computeBattleForecast(fighters, enemyHpNow, enemy);
  const enemyHpRatio = enemy.hp > 0 ? Math.max(0, enemyHpNow) / enemy.hp : 0;
  const capped = Math.min(forecast.ratio, BATTLE_TUNING.forecastRatioCap);
  let raw = (capped - 1) * BATTLE_TUNING.forecastScoreScale + BATTLE_TUNING.forecastScoreOffset;
  if ((context.medicalLeft ?? 0) > 0) raw += BATTLE_TUNING.scoreEffectiveItemPenalty; // 手当てできるからまだやれる
  if (enemyHpRatio <= BATTLE_TUNING.enemyLowHpRatio) raw += BATTLE_TUNING.scoreEnemyLowHpPenalty;
  const score = Math.round(raw);
  const votes = alive.map((f) => {
    const jobBase = BATTLE_TUNING.retreatJobBase[f.job] ?? BATTLE_TUNING.retreatJobDefault;
    const shift = BATTLE_TUNING.retreatPersonalityShift[f.personality] ?? 0;
    const threshold = jobBase + shift + (context.retreatThresholdShift ?? 0);
    return { id: f.id, name: f.name, threshold, score, retreat: score >= threshold };
  });
  const retreatCount = votes.filter((v) => v.retreat).length;
  // ★ 撤退の成立は「半数以上」（2026-07-31 裁定。4人→2票／3人→2票／2人→1票／1人→1票）。
  //   過半数だと2人編成で全員一致が要り、豪胆な戦士が1人いれば永久に引かない＝
  //   **少人数ほど危険なのに、少人数ほど引きにくくなる**という逆転が起きていた。
  //   半数以上なら人数が減るほど引きやすくなり、危険度と一致する。
  //   ★ 主題とも合う：1人が「もう無理だ」と言ったら引く（＝仲間を置いていく方向に寄せない）。
  //   ※ 2026-06-29 の「4人中3人以上」は4人編成だけを想定した保留付きの値で、この裁定が優先する。
  const needed = Math.ceil(alive.length / 2);
  return {
    score,
    votes,
    retreatCount,
    needed,
    retreat: retreatCount >= needed,
    roundsToKill: Math.round(forecast.roundsToKill * 100) / 100,
    roundsToFall: Math.round(forecast.roundsToFall * 100) / 100,
    ratio: Math.round(forecast.ratio * 100) / 100
  };
}

// stage（軽/中）は「累積被ダメ」基準（2026-07-23）：傷を負った事実は回復しても報告書に残す。
// 軽/中の対比軸は「深手が出たか」（2026-07-25裁定）：深手が出た戦闘は累積被ダメが浅くても軽にしない。
function battleStageLabel(outcome, woundRatio, hadDeepWound) {
  if (outcome === "victory") {
    return (woundRatio <= BATTLE_TUNING.lightWoundRatio && !hadDeepWound) ? "軽" : "中";
  }
  if (outcome === "withdraw_first") return "軽"; // 段階1＝挑まずに引き返す（負傷なし）
  if (outcome === "withdraw_emergency" || outcome === "stalemate") return "重";
  return "致命";
}

// 交戦記録用の状態語（案B・スライス1／2026-07-29 に深手の定義を差し替え）。
// 健在＝HP率70%超／手負い＝70%以下／戦闘不能＝HP0。
// ★ 深手だけは HP率ではなく「クリティカルを受けたか」で決まる（累積ではなく事件）。
//   35% の閾値は使わない。gotCrit を渡さない呼び出しでは深手にならない。
function battleStatusWord(hp, maxHp, gotCrit = false) {
  if (hp <= 0) return "戦闘不能";
  if (gotCrit) return "深手";
  return hp / maxHp > 0.70 ? "健在" : "手負い";
}

function simulateBattle(quest, party, itemIds, rng, options = {}) {
  // ⚠️ heldItems の宣言はこの下なので、ここでは引数をそのまま渡す（順番を入れ替えない）。
  const enemy = getEnemyForQuest(quest, Array.isArray(itemIds) ? itemIds : []);
  if (!enemy) return null;
  const random = rng ?? Math.random;
  const humans = party.filter((a) => a.species !== "dog");
  if (humans.length === 0) return null;
  const hasElsie = party.some((a) => a.species === "dog");
  const heldItems = Array.isArray(itemIds) ? itemIds : [];
  let bandages = heldItems.filter((id) => id === "item_bandage").length; // 包帯総数（エルシーは運び手：所持分も人間が使う）
  const hasSmoke = heldItems.includes("item_smoke");
  const effectiveIds = Array.isArray(quest.battleEffectiveItemIds) ? quest.battleEffectiveItemIds : [];
  // ★ 有効な支給品は「残り個数」で判断に効く（2026-07-30）。持っているだけの固定値ではない。
  let medicalLeft = heldItems.filter((id) => effectiveIds.includes(id)).length;
  const bandageIsEffective = effectiveIds.includes("item_bandage");
  const context = { hasElsie, hasSmoke, medicalLeft };
  // ★ 撤退の閾値に一律で足す値（冬越えの粥。EX-165 の追加2・改）。渡されたときだけ持つ（無ければ今の式のまま）
  if (typeof options.retreatThresholdShift === "number" && options.retreatThresholdShift !== 0) context.retreatThresholdShift = options.retreatThresholdShift;

  const fighters = humans.map((a) => {
    const combatStat = a.stats?.combat ?? 10;
    const survivalStat = a.stats?.survival ?? 10;
    // 保存値は 0〜50、与ダメ式に入るのはその 1/10（2026-07-30。guard と同じ流儀に揃えた）
    const weaponPower = (a.weapon?.power ?? 0) * BATTLE_TUNING.powerScale;
    // HP = job基礎値 + survival×0.6（2026-07-23 255スケール移行。盾役>戦士の序列）
    const maxHp = Math.round((BATTLE_TUNING.jobBaseHp[a.job] ?? BATTLE_TUNING.defaultJobBaseHp) + survivalStat * BATTLE_TUNING.hpPerSurvival);
    return {
      id: a.id,
      name: getDisplayName(a),
      job: a.job,
      personality: a.personality,
      courage: a.tendencies?.courage ?? 3, // 前衛選出の第3キー（同率のときだけ効く）
      combat: combatStat,
      support: a.stats?.support ?? 10,
      // 与ダメは平方根型：成長を実感しつつ終盤のインフレを圧縮する
      attack: Math.sqrt(combatStat) * BATTLE_TUNING.attackSqrtCombatCoef + weaponPower * BATTLE_TUNING.attackWeaponCoef,
      weaponPower,
      // 保存値は 0〜50、実際に引くのはその 1/10（2026-07-30。刻みを細かくするためのスケール）
      weaponGuard: (a.weapon?.guard ?? 0) * BATTLE_TUNING.guardScale,
      hp: maxHp,
      maxHp,
      downed: false,
      gotCrit: false, // クリティカルを受けたか。これが深手の定義（2026-07-29）
      taken: 0, // 合計被ダメ。これが maxHp の critMinHpRatio 未満なら負傷にしない（2026-07-31）
      status: "健在"
    };
  });

  const partyMaxHp = fighters.reduce((sum, f) => sum + f.maxHp, 0);
  let enemyHp = enemy.hp;
  const decisions = [];
  const roundLog = [];
  const events = []; // 交戦記録用イベント列（案B・スライス1）。既存ロジックからの派生記録のみ。
  let totalDamageTaken = 0; // 累積被ダメ（回復で戻さない総被弾）。stage判定の基準（2026-07-23）
  let emergencyCount = 0; // 段階2（動揺）の発火回数（emergencyCapまで）
  let shakenOnce = false; // 段階2が一度でも起きたか。以後は毎ラウンド段階4を回す（段階3）
  let retreatFailures = 0; // 撤退に失敗した回数（失敗したら戦闘続行）
  let voteSeen = false; // 撤退票が初めて出たか（ログの節目・条件2）
  let majoritySeen = false; // 撤退票が過半に達したか（ログの節目・条件2）
  let falterSeen = false; // 敵の勢いが落ちたことを一度書いたか
  let outcome = null;
  let rounds = 0;

  const allyRatio = () => fighters.reduce((sum, f) => sum + Math.max(0, f.hp), 0) / partyMaxHp;
  const enemyRatio = () => Math.max(0, enemyHp) / enemy.hp;
  const variance = () => BATTLE_TUNING.varianceMin + random() * (BATTLE_TUNING.varianceMax - BATTLE_TUNING.varianceMin);

  // 撤退票の変化は節目だけ書く（条件2・2026-07-30）。初めて出た／過半に達した、の2回だけ。
  const logVoteMilestone = (decision, round) => {
    const majorityNow = decision.retreat && !majoritySeen;
    // 初めて票が出た。ただし同じ判断で過半にも達したなら、そちらだけ書く（同趣旨の2行を並べない）。
    if (decision.retreatCount > 0 && !voteSeen) {
      voteSeen = true;
      if (!majorityNow) {
        const firstVoter = decision.votes.find((v) => v.retreat);
        events.push({ type: "vote", milestone: "first", round, name: firstVoter?.name ?? "誰か", count: decision.retreatCount, needed: decision.needed });
      }
    }
    if (majorityNow) {
      majoritySeen = true;
      events.push({ type: "vote", milestone: "majority", round, count: decision.retreatCount, needed: decision.needed });
    }
  };
  // 撤退の実行判定。失敗したら戦闘続行（エルシーがいれば必ず成功する）。
  const tryRetreat = () => {
    if (hasElsie) return true;
    const chance = BATTLE_TUNING.retreatSuccessBase + (hasSmoke ? BATTLE_TUNING.retreatSuccessSmokeBonus : 0);
    return random() < chance;
  };

  // ★段階1（接敵）：戦うか、挑まずに引き返すか。予想ラウンド数で判断する（2026-07-30 裁定・論点1=A）。
  // ★ `battleAmbush` の依頼は段階1を経ない（2026-09-13・EX-092）。**相手から仕掛けられるので
  //   「挑むかどうか」の判断がそもそも起きない。** 撤退は段階2〜4でこれまでどおり成立する。
  //   ⚠️ decisions / logVoteMilestone / events の3行ごと囲うこと。`first` を null にして if だけ
  //     書き替えると `logVoteMilestone(null)` と `first.ratio` で落ちる。
  //   ★ 副作用として `withdraw_first` が出なくなる＝観察記録の抑制（この下の報告書側）も外れる。
  //     夜道 v2 で生態目録が残るのはこれが理由。
  context.medicalLeft = medicalLeft;
  const ambush = quest.battleAmbush === true;
  let first = null;
  if (!ambush) {
    first = computeBattleResolveDecision(fighters, enemyHp, enemy, context, "first");
    decisions.push({ at: "first", ...first });
    logVoteMilestone(first, 0);
    events.push({ type: "retreat", at: "first", round: 0, retreat: first.retreat, ratio: first.ratio });
  }
  if (first && first.retreat) {
    outcome = "withdraw_first";
  } else {
    for (let round = 1; round <= BATTLE_TUNING.maxRounds; round++) {
      rounds = round;
      const alive = fighters.filter((f) => !f.downed);
      // 損耗DPS低下：状態語に応じて与ダメが段階的に落ちる（健在100%/手負い80%/深手50%）
      const offense = alive.reduce((sum, f) => sum + f.attack * (BATTLE_TUNING.woundAttackMult[f.status] ?? 1), 0);
      const dealt = Math.round(offense * variance());
      let dealtTotal = dealt;
      // 与ダメージを各人の攻撃寄与で按分（表示用の派生値。合計 dealt は既存計算のまま）。
      // クリティカルは1発ごとに判定し、上振れした分だけ合計にも足す（与える側も同じ発生率・同じ表記）。
      if (offense > 0 && dealt > 0) {
        alive.forEach((f) => {
          const effAttack = f.attack * (BATTLE_TUNING.woundAttackMult[f.status] ?? 1);
          const base = Math.round(dealt * (effAttack / offense));
          if (base > 0) {
            const crit = random() < BATTLE_TUNING.critRate;
            const personDealt = crit ? base * BATTLE_TUNING.critMultiplier : base;
            if (crit) dealtTotal += personDealt - base;
            // strong=自分の期待値（損耗後）より上振れした一撃。クリティカルとは別軸なので素の値で判定する。
            events.push({ type: "deal", round, attackerId: f.id, attackerName: f.name, damage: personDealt, crit, strong: !crit && base >= effAttack * BATTLE_TUNING.strongDealRatio, attackerStatus: f.status });
          }
        });
      }
      enemyHp -= dealtTotal;
      const front = pickBattleFront(fighters);
      const incoming = enemy.threat * variance();
      const others = alive.filter((f) => f.id !== front.id);
      const hits = [];
      let woundedThisRound = false;
      let crisis = null; // このラウンドで深手/戦闘不能になった最重度の者（臨時撤退判断のトリガー）
      alive.forEach((f) => {
        const frontShare = others.length > 0 ? BATTLE_TUNING.frontDamageShare : 1;
        const share = f.id === front.id
          ? incoming * frontShare
          : incoming * (1 - BATTLE_TUNING.frontDamageShare) / others.length;
        const base = Math.max(0, Math.round(share - f.weaponGuard));
        // ★ クリティカル＝深手。guard で削り切られた0ダメージの被弾では判定しない
        //   （傷を負っていないのに深手になるのを避ける）。
        // ★ 2026-07-31：その延長で、**その人にとって軽すぎる一撃でも判定しない**。
        //   かすり傷で「致命の一撃を受けた」と書かれ、重症で帰されるのを止めるため。
        // ★★ クリティカルは**1発あたり**で判定する。「その一撃が致命か」を見るので単発で正しい
        //    （負傷の下限は同じ 5% でも**累積**に当てる。適用する単位が違う。下の taken を参照）。
        const crit = base > 0 && base >= f.maxHp * BATTLE_TUNING.critMinHpRatio && random() < BATTLE_TUNING.critRate;
        const damage = crit ? base * BATTLE_TUNING.critMultiplier : base;
        if (crit) f.gotCrit = true;
        f.taken += damage; // 合計被ダメ（回復で戻さない）。負傷の下限判定に使う
        f.hp -= damage;
        if (f.hp <= 0) f.downed = true;
        hits.push({ id: f.id, damage, hp: Math.max(0, f.hp) });
        totalDamageTaken += damage;
        if (damage > 0) {
          events.push({ type: "take", round, targetId: f.id, targetName: f.name, damage, crit, strong: !crit && damage >= f.maxHp * BATTLE_TUNING.strongTakeHpRatio });
        }
        // 状態語は遷移した瞬間だけ記録する（健在→手負い→深手→戦闘不能）。
        const newStatus = battleStatusWord(f.hp, f.maxHp, f.gotCrit);
        if (newStatus !== f.status) {
          events.push({ type: "status", round, targetId: f.id, targetName: f.name, from: f.status, to: newStatus });
          f.status = newStatus;
          if (newStatus === "手負い" || newStatus === "深手") woundedThisRound = true;
          if (newStatus === "深手" && (!crisis || crisis.to !== "戦闘不能")) crisis = { name: f.name, to: "深手" };
          if (newStatus === "戦闘不能") crisis = { name: f.name, to: "戦闘不能" };
        }
      });
      roundLog.push({ round, dealt: dealtTotal, enemyHp: Math.max(0, enemyHp), frontId: front.id, hits });
      // 敵の勢いが落ちた瞬間（撤退を留める根拠になるので、報告書にも一度だけ書く）
      if (!falterSeen && enemyHp > 0 && enemyRatio() <= BATTLE_TUNING.enemyLowHpRatio) {
        falterSeen = true;
        events.push({ type: "enemy_falter", round });
      }
      if (enemyHp <= 0) {
        outcome = "victory";
        break;
      }
      if (fighters.every((f) => f.downed)) {
        outcome = "defeat";
        break;
      }
      // 回復（B案・スライス5）：このラウンドで手負い/深手が出たら、support最大の生存者が包帯1個で手当てする。
      // 勝敗が決したラウンドでは発動しない（上のbreakより後ろに置くことで保証）。1ラウンド1回まで。
      if (woundedThisRound && bandages > 0) {
        const standing = fighters.filter((f) => !f.downed);
        // ★ 巻く人＝共有の包帯の使い手（2026-09-23・EX-144 裁定A）。EX-074 の規則を**この場面の育成値（支援）**で当てる：
        //   包帯の語（手当て・留める）を持つ者に絞る（立っている中に0人なら全員）→ 支援が最大 → 同じなら編成順。
        //   fighters は人間だけ（犬は巻かない）。★ 手当ての量は巻く人で変わらない（変わるのは本文と、伸びる人）。
        const bandageActs = itemVocabActs("item_bandage");
        const spokenStanding = standing.filter((f) => hasVocabAct({ id: f.id }, bandageActs));
        const healerPool = spokenStanding.length > 0 ? spokenStanding : standing;
        const healer = [...healerPool].sort((a, b) => b.support - a.support)[0];
        const severity = { "深手": 2, "手負い": 1 };
        const target = [...standing].filter((f) => severity[f.status]).sort((a, b) => severity[b.status] - severity[a.status])[0];
        if (healer && target) {
          bandages -= 1;
          if (bandageIsEffective) medicalLeft = Math.max(0, medicalLeft - 1);
          const healed = Math.min(BATTLE_TUNING.healAmount, target.maxHp - target.hp);
          target.hp += healed;
          events.push({ type: "heal", round, healerId: healer.id, healerName: healer.name, targetId: target.id, targetName: target.name, amount: healed, self: healer.id === target.id });
          // ★ 手当てはクリティカルの深手からも持ち直させる（スライス8の「回復＝戦線を維持する」を保つ）。
          //   これで包帯が「重症で帰さないための道具」として意味を持つ。
          target.gotCrit = false;
          const backStatus = battleStatusWord(target.hp, target.maxHp, target.gotCrit);
          if (backStatus !== target.status) {
            events.push({ type: "status", round, targetId: target.id, targetName: target.name, from: target.status, to: backStatus, recovered: true });
            target.status = backStatus;
          }
          // ★ 使い切った瞬間を書く（論点3=A）。ここから先は「手当てできるから続ける」が効かなくなる。
          if (bandages === 0) events.push({ type: "supply_out", round, healerName: healer.name });
        }
      }
      // ★段階2＝想定超過の被害（スライス9の臨時判断をそのまま使う）：仲間が深手/戦闘不能になったラウンドの末、一行が動揺する。
      // 「動揺スコア」＝損耗＋ショック（＋エルシーの警告は本能なので維持）。
      // 道具や敵の残り体力のそろばん（包帯-20/煙幕+30/敵瀕死-25）は動揺時には働かない（2026-07-24 の裁定を維持）。
      // ★ ただし**ここで撤退は決まらない**（2026-07-30・論点2=B）。決まるのは「引こうとなった」までで、
      //   実際に退くかは直後の段階4（冷静に相手を見る）が決める。動揺と計算を別の層に分けている。
      let shakenThisRound = false;
      if (crisis && emergencyCount < BATTLE_TUNING.emergencyCap) {
        emergencyCount++;
        const shock = BATTLE_TUNING.emergencyShock[crisis.to] ?? 0;
        const emScore = Math.round((1 - allyRatio()) * 100) + shock + (hasElsie ? BATTLE_TUNING.scoreElsieBonus : 0);
        const standing = fighters.filter((f) => !f.downed);
        const yes = standing.filter((f) => emScore >= ((BATTLE_TUNING.retreatJobBase[f.job] ?? BATTLE_TUNING.retreatJobDefault) + (BATTLE_TUNING.retreatPersonalityShift[f.personality] ?? 0))).length;
        shakenThisRound = yes >= Math.ceil(standing.length / 2);
        decisions.push({ at: "emergency", score: emScore, retreat: shakenThisRound });
        events.push({ type: "retreat", at: "emergency", round, retreat: shakenThisRound, causeName: crisis.name, causeTo: crisis.to });
        shakenOnce = true; // ★段階3：ここから先は毎ラウンド判定になる
      }
      // ★段階4＝相手の様子を見て決める。段階2が一度起きたら以降は毎ラウンド回る（段階3）。
      // 撤退が成立するのはここだけ。「あと一撃で倒せる」ときは forecast と敵瀕死−25 が留める。
      if (shakenOnce) {
        context.medicalLeft = medicalLeft;
        const resolve = computeBattleResolveDecision(fighters, enemyHp, enemy, context);
        decisions.push({ at: "resolve", ...resolve });
        logVoteMilestone(resolve, round);
        // ★撤退は失敗しうる。成否をここで決めてからログに渡す（「退いた」と「退けなかった」を並べないため）。
        const succeeded = resolve.retreat ? tryRetreat() : false;
        events.push({ type: "retreat", at: "resolve", round, retreat: resolve.retreat, succeeded, afterShaken: shakenThisRound, ratio: resolve.ratio });
        if (resolve.retreat) {
          if (succeeded) { outcome = "withdraw_emergency"; break; }
          retreatFailures++; // 失敗したら戦闘続行（次ラウンドにもう一度判断する）
          events.push({ type: "retreat_failed", round });
        }
      }
    }
    if (!outcome) outcome = "stalemate";
  }

  const finalAllyRatio = allyRatio();
  const woundRatio = totalDamageTaken / partyMaxHp;
  const hadDeepWound = events.some((e) => e.type === "status" && (e.to === "深手" || e.to === "戦闘不能"));
  return {
    enemyId: enemy.id,
    enemyName: enemy.name,
    outcome,
    stage: battleStageLabel(outcome, woundRatio, hadDeepWound),
    damageTakenRatio: Math.round(woundRatio * 100) / 100,
    rounds,
    allyHpRatio: Math.round(finalAllyRatio * 100) / 100,
    enemyHpRatio: Math.round(enemyRatio() * 100) / 100,
    frontId: pickBattleFront(fighters)?.id ?? fighters[0].id,
    // injuryHpRatio＝負傷の判定に渡すHP率。合計被ダメが maxHp の critMinHpRatio 未満なら無傷（1.0）、
    // それ以上なら従来どおり帰還時のHP率。★「取るに足らない」を**結果に対して**判定する。
    members: fighters.map((f) => ({
      id: f.id,
      name: f.name,
      job: f.job,
      hp: Math.max(0, f.hp),
      maxHp: f.maxHp,
      downed: f.downed,
      gotCrit: f.gotCrit,
      taken: f.taken,
      injuryHpRatio: f.taken < f.maxHp * BATTLE_TUNING.critMinHpRatio
        ? 1
        : (f.maxHp > 0 ? Math.max(0, f.hp) / f.maxHp : 1)
    })),
    retreatFailures,
    decisions,
    roundLog,
    events,
    smoke: { held: hasSmoke, questContinues: hasSmoke && outcome === "withdraw_first" }
  };
}

window.debugBattleSim = function (questId = "quest_barn_bite", trials = 20, partyIds = null) {
  const quest = window.masterQuests.find((q) => q.id === questId);
  if (!quest) return console.warn(`依頼が見つかりません: ${questId}`);
  const ids = partyIds ?? ["adv_mina", "adv_gadd", "adv_elne", "adv_row"];
  const party = ids
    .map((id) => window.masterAdventurers.find((a) => a.id === id))
    .filter(Boolean);
  const tally = {};
  let lastResult = null;
  for (let i = 0; i < trials; i++) {
    lastResult = simulateBattle(quest, party, [], Math.random);
    if (!lastResult) return console.warn(`敵データがありません: ${quest.enemyId ?? "enemyId未設定"}`);
    const key = `${lastResult.outcome}（${lastResult.stage}）`;
    tally[key] = (tally[key] ?? 0) + 1;
  }
  console.log(`--- debugBattleSim: ${quest.title} × ${trials}回 / 編成: ${party.map((a) => getDisplayName(a)).join("、")} ---`);
  console.table(tally);
  console.log("最終試行の詳細:", lastResult);
  // スライス1の一時確認用：交戦イベント列を出力（表示はスライス2で実装）。
  if (lastResult.events) {
    console.log(`交戦イベント列（${lastResult.events.length}件）:`);
    console.table(lastResult.events);
  }
  return tally;
};
// === 戦闘エンジンここまで ====================================================

// === 非戦闘依頼の共通経路（工程エンジン） ====================================
// ★ なぜあるか（2026-07-29 裁定B／2026-07-31 論点1〜4=A）：
//   17件のうち戦闘を通るのは隊商護衛だけで、残りは候補配列から pickOne するだけだった。
//   編成も支給品も成否に届いていない＝依頼の性質ではなく実装都合で安全度が分かれていた。
// ★ 全件を simulateBattle に寄せる案は却下済み（手紙の配達に敵を作るのは設定を曲げている）。
//   非戦闘の「敵」は**天候と疲労の2つだけ**。道中の事故・時間帯・依頼固有の脅威は後回し。
// ★ 撤退判断は入れない（論点1=A）。**非戦闘には勝敗がない。** 撤退判断は
//   「こいつに勝つ手段がもうない」を判定する仕組みで、草むしりや配達には対応する概念がない。
//   「引き返す」は成果の程度なので、結末の格下げ（完遂→部分→未達）で表す。
//   ★ 共有しないことで、戦闘側の撤退を直しても非戦闘は動かない（切り分けが保てる）。
// ★ 判定入力は「その依頼で伸びる stat」（論点2=A）。GROWTH_STAT_BY_CATEGORY をそのまま使い、
//   **伸びる stat ＝ 使う stat** で一貫させる。対応表を2つ持たない（成長用と判定用で腐るため）。
//   これで exploration / investigation / negotiation が初めて判定入力になる。
// ★ 天候と疲労は別々に持つ（論点3=A）。畳むと「何のせいで失敗したか」が報告書に書けない。
// ★ ログは工程ログ型（論点4=A）。工程を2〜4回し、**動いた工程だけ**書く。
const FIELDWORK_TUNING = {
  phasesMin: 2,
  phasesMax: 4,
  // 天候＝依頼の難度に乗る固定値。遠征の間ずっと同じ重さでかかる。
  // ★ キーは実際の天候名と一致させる（2026-09-12・EX-083）。「強風」と書かれていたため表に当たらず、
  //   風が強い日は既定値4（＝曇りと同じ）で動いていた。意図の7が一度も効いていなかった。
  // ★ 未実装の天候は表に載せない（2026-09-12・EX-084）。載せたままだと「実装済みだが効いていない」のか
  //   「未実装」のか読めず、上の故障（強風）と同じ見た目になる。
  //   消した値は記録として残す：「雨上がり」＝3 ／ 「雨」＝11（将来この2つを実装するときの出発点）。
  weatherLoad: { "晴れ": 0, "曇り": 4, "風が強い": 7, "霧": 8, "小雨": 8 },
  defaultWeatherLoad: 4,
  // 危険度の基礎負荷。★ 育成値と同じ目盛りで置く（現状の値は 10〜28）。
  dangerLoad: { "低": 17, "中": 24, "高": 30 },
  defaultDangerLoad: 17,
  // 疲労＝**遠征中だけ**のカウンタ。工程をこなすごとに増える。ユニットの永続状態としては持たない。
  //   人数が少ないほど1人あたりの負担が重い（少人数の不利はここで出す）。
  fatigueBase: 3,
  fatigueSmallPartyExtra: 1.5,
  fatigueSetbackExtra: 3,
  // 工程が滞る確率＝ floor + (負荷 − 力量) ÷ scale。★ 乱数の閾値ではなく確率で置くのは、
  //   「力量が1上がると何%変わるか」がそのまま読めるようにするため（1/60 ＝ 育成値1でおよそ1.7%）。
  setbackFloor: 0.10,
  setbackScale: 60,
  setbackMin: 0.03,
  setbackMax: 0.6,
  // 支給品。ランタンは時間帯の話なので入れない（時間帯は後回しと確定済み）。観察記録票は記録用で判定に効かない。
  mapLoadRelief: 5,
  mapCategories: ["探索", "輸送", "捜索", "護衛", "記録"], // ★ 2026-09-15（EX-104）に「救助」を統合して落とした（捜索が既に入っている）
  potFatigueRelief: 6,
  oilcaseWeatherRelief: 0.5,
  whistleRecoverMax: 1,
  bandageStaminaBack: 14,
  // 消耗（＝負傷の元）。★ 1回の滞りでは負傷しない大きさにしてある（軽症の閾値は余力70%）。
  //   同じ者に2回続けて来たときだけ負傷する＝人数が多いほど散る（前衛集中は戦闘の話）。
  // ★ 下限を 0.5 に置いているので、非戦闘では構造的に軽症までしか出ない
  //   （重症になるのはクリティカルを受けたか HP0 のときだけで、どちらもここでは起こらない）。
  staminaHitMin: 12,
  staminaHitMax: 22,
  minStaminaRatio: 0.5,
  // ★ 結末の閾値は「滞った工程の比率」で置く（2026-09-11・EX-077）。絶対件数（旧 1／2 件）だと
  //   工程数と難度が癒着し、工程数を変えた瞬間に難度が別物になる（上限4→8 で完遂 71.3%→48.0%）。
  //   「4工程中2つ滞った」と「8工程中2つ滞った」が同じ結果になるのは、工程数を変えなくても既に歪み。
  setbackRatioPartial: 0.25,
  setbackRatioFail: 0.5,
  // ★ 未達には最低2件が要る＝**一度のつまずきでは未達にしない**。丸めの都合ではなく設計判断そのもの
  //   なので式に残す。効くのは2工程のときだけ（3工程以上は ceil(0.5×n) が既に2以上）。
  //   ★ 部分側に同じ下限は要らない（ceil(0.25×n) は n>=1 で常に1以上）。
  setbacksForFailMin: 2,
  // ★ 特殊裁定のフック（2026-10-14・EX-148 段階2）。候補が1本でもある遠征で、この確率で**1本だけ**引く。
  //   **仮の値**（制作の最後に調整する）。頻度は段階2の実測で見る。
  hookChance: 0.35,
  // ★ 段階3の試行（2026-10-14・EX-148）。false にすると取引は成立せず、段階2と同じ（文面だけ）になる。測定と試験で切り替える。
  hookTradeEnabled: true
};

// 依頼で使う stat の平均力量。★ その stat を一番持っている者が担当する、という読み方（最大値を採る）。
// エルシーも数えるのは、鼻と警戒が実際に工程の助けになるため（消耗は負わない＝下の workers から外す）。
// ★ statKeys を受け取る版（2026-08-06・EX-054）。工程ごとに参照する育成値を変えられるように
//   分けただけで、計算は元のまま。ジャンル表からの導出は下の fieldworkCapability が持つ。
// ★ humanOnly（2026-08-06・EX-056）：**担い手を選ぶときだけ**犬を外す。力量の合計は従来どおり
//   全員から採る（＝エルシーの鼻と警戒は工程を助けている、という既存の読みを崩さない）。
//   犬に「読む」「手当てを整える」等をさせないためで、除外するのは**名前が文に出る側**だけ。
function capabilityForStats(statKeys, party, options = {}) {
  const humanOnly = options.humanOnly === true;
  // ★ 判定用語彙のフィルタ（2026-09-11・EX-074。EX-061 から続く接続の第一段）。
  //   工程の行為（How）の語を持つ者だけを担い手の候補にする。
  //   ★ 力量（capability）には一切効かせない。絞るのは担い手＝名前が文に出る側だけ（EX-056 と同型）。
  //   ★ 向き（dir）は見ない。苦手（−）を持つ者も候補に残す
  //     （「苦手な人がやってしまった」報告書に価値があるため。− は文面の選択にだけ使う）。
  //   ★ 対象（What）は問わない。行為が一致すれば候補。
  //   ★ 語を持つ者が0人なら絞らない（現状どおり全員から選ぶ）。
  const acts = Array.isArray(options.acts) && options.acts.length > 0 ? options.acts : null;
  const eligible = party.filter((adv) => !humanOnly || isHumanAdventurer(adv));
  const spoken = acts ? eligible.filter((adv) => hasVocabAct(adv, acts)) : [];
  const candidates = spoken.length > 0 ? spoken : eligible;
  const holders = [];
  const total = statKeys.reduce((sum, key) => {
    let best = 0;
    party.forEach((adv) => {
      const value = adv.stats?.[key] ?? 0;
      if (value > best) best = value; // 力量はこれまでどおり（犬も数える・絞り込みの影響を受けない）
    });
    let holder = null;
    let holderValue = 0;
    candidates.forEach((adv) => {
      const value = adv.stats?.[key] ?? 0;
      if (value > holderValue) { holderValue = value; holder = adv; }
    });
    if (holder) holders.push({ key, adv: holder, value: holderValue });
    return sum + best;
  }, 0);
  // vocabFiltered＝語で実際に絞れたか（false なら語を持つ者が0人でフォールバックした）
  return { capability: statKeys.length > 0 ? total / statKeys.length : 0, holders, vocabFiltered: spoken.length > 0 };
}

// 工程の表を、回す工程数ぶんに**均等に間引いて**引く（2026-09-11・EX-078）。
// ★ 旧実装（steps[phase-1]＝先頭から N 行だけ読む）だと、表が工程数より長い依頼で
//   **末尾が永久に読まれなかった**（data-vocab.js の102行中32行＝18依頼中12依頼で、
//   到達不能な行にしか出ない行為の語があった）。均等間引きなら**始まりと終わりの行が必ず入る**。
// ★ quest.fieldworkSteps（育成値・humanOnly・label）と masterVocab.questSteps（acts）の
//   **両方に同じ写像を当てる**。片方だけ直すと、同じ phase が別々の工程を指す
//   （酒場は旧実装で既にそうなっていた＝宣言は「樽を担ぐ」なのに語は「樽を受け取る」の行）。
function fieldworkStepIndex(rowCount, phase, phases) {
  if (!(rowCount > 0)) return -1;
  const n = Math.max(1, phases || 1);
  // ★ 工程が1回だけ（または表が1行）のときはゼロ除算になるので先頭を返す。
  if (n <= 1 || rowCount === 1) return 0;
  const i = Math.round(((phase - 1) * (rowCount - 1)) / (n - 1));
  return Math.min(rowCount - 1, Math.max(0, i));
}

// 工程の行為の語。★ data-vocab.js の questSteps はその依頼の工程を順番に並べた表で、
//   工程エンジンが回す数ぶんを上の写像で間引いて引く。
//   宣言が無い／その位置に工程が無い／語が空 のときは null を返し、呼び出し側は絞らない。
function fieldworkStepActs(quest, phase, phases) {
  const steps = window.masterVocab?.questSteps?.[quest?.id];
  if (!Array.isArray(steps)) return null;
  const acts = steps[fieldworkStepIndex(steps.length, phase, phases)]?.acts;
  if (!Array.isArray(acts) || acts.length === 0) return null;
  return acts;
}

// その者がその行為の語を持っているか。★ 向き（dir）も対象（targets）も見ない。
function hasVocabAct(adventurer, acts) {
  const entries = window.masterVocab?.adventurers?.[adventurer?.id];
  if (!Array.isArray(entries)) return false;
  return entries.some((e) => Array.isArray(e.acts) && e.acts.some((a) => acts.includes(a)));
}

// 工程の宣言（quest.fieldworkSteps）を読む。宣言がなければ null を返し、
// 呼び出し側はジャンル表（GROWTH_STAT_BY_CATEGORY）へフォールバックする。
// ★ ジャンル表は廃止しない。宣言は「その工程だけ別の育成値を見る」ための上書き。
function fieldworkStepStats(quest, phase, phases) {
  const steps = Array.isArray(quest?.fieldworkSteps) ? quest.fieldworkSteps : null;
  if (!steps) return null;
  const step = steps[fieldworkStepIndex(steps.length, phase, phases)];
  if (!step) return null;
  if (Array.isArray(step.stats) && step.stats.length > 0) return step.stats;
  return step.stat ? [step.stat] : null;
}

// 「この工程の担い手は人間だけ」の宣言（2026-08-06・EX-056）。EX-054 の宣言の2つ目。
// ★ 工程ごと（`fieldworkSteps[i].humanOnly`）が優先。工程の宣言を持たない依頼は
//   依頼ごと（`quest.fieldworkHumanOnly`）で同じことを宣言する。**同じ鍵を2段で読むだけで、
//   対応表は増やさない**（工程を宣言していない依頼は全工程が同じ担い手のため、依頼単位で足りる）。
function fieldworkStepHumanOnly(quest, phase, phases) {
  const steps = Array.isArray(quest?.fieldworkSteps) ? quest.fieldworkSteps : null;
  const step = steps ? steps[fieldworkStepIndex(steps.length, phase, phases)] : null;
  if (step && typeof step.humanOnly === "boolean") return step.humanOnly;
  return quest?.fieldworkHumanOnly === true;
}

function fieldworkCapability(quest, party) {
  const statKeys = growthStatsForCategory(quest.category);
  // ★ 誰がその育成値の最大値を持っているかも返す（2026-08-04・EX-050）。
  //   「滞らなかったのは誰のおかげか」を書くために要る。新しい値は持たず、
  //   既に取っている最大値の持ち主を控えるだけ。capability の計算は変えていない。
  // ★ 依頼が「担い手は人間だけ」を宣言していれば、ここの持ち主からも犬を外す（2026-08-06・EX-056）。
  //   ここの持ち主は `fw.lead`／`fw.support`＝「効いた瞬間」の主語になる。
  return { statKeys, ...capabilityForStats(statKeys, party, { humanOnly: quest?.fieldworkHumanOnly === true }) };
}

function simulateFieldwork(quest, party, itemIds, rng, options = {}) {
  const random = rng ?? Math.random;
  const workers = party.filter((a) => isHumanAdventurer(a)); // 消耗を負うのは人間だけ（犬は工程の負傷対象にしない）
  if (workers.length === 0) return null;
  const { statKeys, capability, holders } = fieldworkCapability(quest, party);
  const held = Array.isArray(itemIds) ? itemIds : [];
  const events = [];

  const weather = options.weather ?? "晴れ";
  let weatherLoad = FIELDWORK_TUNING.weatherLoad[weather] ?? FIELDWORK_TUNING.defaultWeatherLoad;
  if (held.includes("item_oilcase") && weatherLoad > 0) {
    const relieved = Math.round(weatherLoad * FIELDWORK_TUNING.oilcaseWeatherRelief);
    events.push({ type: "item", itemId: "item_oilcase", weather });
    weatherLoad = relieved;
  }
  let baseLoad = FIELDWORK_TUNING.dangerLoad[quest.danger] ?? FIELDWORK_TUNING.defaultDangerLoad;
  if (held.includes("item_map") && FIELDWORK_TUNING.mapCategories.includes(quest.category)) {
    baseLoad = Math.max(0, baseLoad - FIELDWORK_TUNING.mapLoadRelief);
    events.push({ type: "item", itemId: "item_map" });
  }

  // ★ fatigueScale：冬越えの粥（EX-165 の追加）が効く回だけ 1 未満。それ以外は掛けない（既存の値を1桁も動かさない）
  // ★ smallPartyExtraScale：そばにいる（エルシー。EX-171【3】）が効く回だけ 1 未満。それ以外は掛けない
  const smallPartyExtra = typeof options.smallPartyExtraScale === "number"
    ? FIELDWORK_TUNING.fatigueSmallPartyExtra * options.smallPartyExtraScale
    : FIELDWORK_TUNING.fatigueSmallPartyExtra;
  const baseFatigueStep = FIELDWORK_TUNING.fatigueBase +
    smallPartyExtra * Math.max(0, MAX_PARTY_SIZE - party.length);
  const fatigueStep = typeof options.fatigueScale === "number" ? baseFatigueStep * options.fatigueScale : baseFatigueStep;
  let fatigue = 0;
  let potLeft = held.filter((id) => id === "item_pot").length;
  let whistleLeft = Math.min(FIELDWORK_TUNING.whistleRecoverMax, held.filter((id) => id === "item_whistle").length);
  let bandages = held.filter((id) => id === "item_bandage").length;
  const stamina = {};
  workers.forEach((adv) => { stamina[adv.id] = 100; });

  // ★ 工程数の決め方と宣言を切り離した（2026-08-13・EX-057）。
  //   `fieldworkPhases` があればその固定数（乱数を引かない）、無ければ従来どおり乱数 2〜4。
  //   `fieldworkSteps` は工程ごとの宣言（参照 stat・humanOnly）だけを持ち、**数は決めない**。
  //   ★ 宣言の要素数で数を決める形（EX-054）だと、乱数で数を決めている依頼に宣言を足した瞬間に
  //     工程数が固定され、不一致0を保てなかった（EX-057 の停止理由）。
  //   工程数より宣言が少ない依頼は、余った工程がジャンル表を見る（従来のフォールバックのまま）。
  const phasesMin = FIELDWORK_TUNING.phasesMin;
  const phasesMax = FIELDWORK_TUNING.phasesMax;
  const phases = typeof quest.fieldworkPhases === "number"
    ? Math.max(1, quest.fieldworkPhases)
    : phasesMin + Math.floor(random() * (phasesMax - phasesMin + 1));
  // その回で実際に見た育成値。★ 成長側はここを読む（対応表を2つに割らないため）。
  const usedStats = new Set();
  const stepLeads = [];
  let setbacks = 0;
  const causeCount = { weather: 0, fatigue: 0, skill: 0 };

  for (let phase = 1; phase <= phases; phase++) {
    // 携帯鍋：疲労が積もったところで一度だけ休憩を挟む
    if (potLeft > 0 && fatigue >= FIELDWORK_TUNING.potFatigueRelief) {
      potLeft -= 1;
      fatigue = Math.max(0, fatigue - FIELDWORK_TUNING.potFatigueRelief);
      events.push({ type: "rest", phase, itemId: "item_pot" });
    }
    const fatigueNow = Math.round(fatigue);
    const load = baseLoad + weatherLoad + fatigueNow;
    // ★ 工程ごとに参照する育成値を切り替える（2026-08-06・EX-054）。
    //   宣言がなければ冒頭で1回だけ計算した capability をそのまま使う（従来どおり）。
    const stepStats = fieldworkStepStats(quest, phase, phases);
    // ★ 工程の行為の語で担い手の候補を絞る（2026-09-11・EX-074）。
    //   育成値の宣言（stepStats）が無い依頼でも、語があればここで絞る＝工程単位で効く。
    const stepActs = fieldworkStepActs(quest, phase, phases);
    let stepCapability = capability;
    let phaseHolders = holders; // 宣言のない工程の担い手＝依頼単位の持ち主（humanOnly も依頼単位と同じ）
    let vocabFiltered = false;
    if (stepStats || stepActs) {
      const got = capabilityForStats(stepStats ?? statKeys, party, {
        humanOnly: fieldworkStepHumanOnly(quest, phase, phases), // 宣言が無ければ依頼単位に落ちる
        acts: stepActs
      });
      // ★ 力量は育成値の宣言があるときだけ差し替える。語だけのときは触らない
      //   （同じ育成値・同じパーティなら値は同じだが、滞りの判定に一切触れないことを構造で保証する）。
      if (stepStats) {
        stepCapability = got.capability;
        stepStats.forEach((k) => usedStats.add(k));
      }
      phaseHolders = got.holders;
      vocabFiltered = got.vocabFiltered;
    } else {
      // 宣言のない工程はジャンル表を見ている。★ 使ったものとして記録する
      //   （「伸びる stat ＝ 使う stat」。宣言と無宣言が混ざった依頼で漏れないように）。
      statKeys.forEach((k) => usedStats.add(k));
    }
    // ★ 担い手は全工程で控える（2026-08-13・EX-057）。宣言のある工程だけ控える形だと
    //   「効いた瞬間」が依頼単位の担い手（fw.support）しか読めず、per-step の humanOnly が
    //   どこにも効かなかった（EX-057 の停止理由の2つ目）。
    // ★ label と species も運ぶ（2026-08-18・EX-057）。文面の階層（工程固有＞種族固有＞基層）を
    //   選ぶための材料で、判定には使わない。
    const top = phaseHolders.reduce((best, h) => (best && best.value >= h.value ? best : h), null);
    if (top) {
      stepLeads.push({
        phase, statKey: top.key, id: top.adv.id, name: getDisplayName(top.adv), value: top.value,
        species: top.adv.species ?? null,
        label: (Array.isArray(quest.fieldworkSteps)
          ? quest.fieldworkSteps[fieldworkStepIndex(quest.fieldworkSteps.length, phase, phases)]?.label
          : null) ?? null,
        // ★ 語彙の接続の診断用（2026-09-11・EX-074）。判定には使わない。
        //   acts＝その工程の行為の語／vocabFiltered＝語で実際に絞れたか（false＝語を持つ者が0人）
        acts: stepActs ?? null,
        vocabFiltered
      });
    }
    const chance = Math.min(FIELDWORK_TUNING.setbackMax, Math.max(FIELDWORK_TUNING.setbackMin,
      FIELDWORK_TUNING.setbackFloor + (load - stepCapability) / FIELDWORK_TUNING.setbackScale));
    const stalled = random() < chance;
    fatigue += fatigueStep;
    if (!stalled) continue; // 動かなかった工程は書かない（論点4=A）
    // 笛：一度だけ、はぐれかけた工程を立て直す
    if (whistleLeft > 0) {
      whistleLeft -= 1;
      events.push({ type: "recover", phase, itemId: "item_whistle" });
      continue;
    }
    // 何のせいで滞ったか。★ ここを残すために天候と疲労を分けて持っている（論点3=A）。
    let cause = "skill";
    if (weatherLoad > 0 && weatherLoad >= fatigueNow) cause = "weather";
    else if (fatigueNow > 0) cause = "fatigue";
    causeCount[cause] += 1;
    setbacks += 1;
    fatigue += FIELDWORK_TUNING.fatigueSetbackExtra;
    const hitAdv = workers[Math.floor(random() * workers.length)]; // 前衛集中は戦闘の話。非戦闘では偏らせない
    const hit = Math.round(FIELDWORK_TUNING.staminaHitMin +
      random() * (FIELDWORK_TUNING.staminaHitMax - FIELDWORK_TUNING.staminaHitMin));
    stamina[hitAdv.id] = Math.max(FIELDWORK_TUNING.minStaminaRatio * 100, stamina[hitAdv.id] - hit);
    events.push({ type: "setback", phase, cause, weather, id: hitAdv.id, name: getDisplayName(hitAdv) });
    if (bandages > 0 && stamina[hitAdv.id] <= 70) {
      bandages -= 1;
      stamina[hitAdv.id] = Math.min(100, stamina[hitAdv.id] + FIELDWORK_TUNING.bandageStaminaBack);
      events.push({ type: "care", phase, itemId: "item_bandage", name: getDisplayName(hitAdv) });
    }
  }

  // ★ 比率で判定する（2026-09-11・EX-077）。切り上げ。現行の工程数は 2〜4 なので閾値は 1／2 のままで、
  //   現行の全依頼で恒等（5工程から分かれる）。★ ここは乱数を引かない位置なので、同一シードの結果は動かない。
  const partialAt = Math.ceil(FIELDWORK_TUNING.setbackRatioPartial * phases);
  const failAt = Math.max(FIELDWORK_TUNING.setbacksForFailMin,
    Math.ceil(FIELDWORK_TUNING.setbackRatioFail * phases));
  // ★ 初回だけの例外（2026-08-06 裁定／2026-09-18・EX-131）。呼び出し側が `noFail` を立てた回だけ、
  //   **未達を完遂へ引き上げる**（部分はそのまま）。立てるかどうかは依頼データの `firstRunNeverFails` と
  //   その依頼の実施歴で決まり、判断は `resolveFieldwork` が持つ（ここは state を見ない）。
  // ⚠️ **ここで乱数を引かないこと。** 引くと以降の並びが動いて、関係のない依頼の結果まで変わる。
  const rawTier = setbacks >= failAt ? "fail"
    : setbacks >= partialAt ? "partial" : "full";
  const tier = options.noFail && rawTier === "fail" ? "full" : rawTier;
  const mainCause = ["weather", "fatigue", "skill"].reduce((a, b) => (causeCount[b] > causeCount[a] ? b : a), "skill");
  // ★ 効いた瞬間（2026-08-04・EX-050）：一つも滞らなかったとき、誰の力量が支えたかを控える。
  //   戦闘の「防げた瞬間」と同じ考えで、**既にある事実を拾うだけ**。滞りが出た回は
  //   そちらが書くべき変化なので控えない（畑で「深手が出た戦闘では書かない」としたのと同じ）。
  // ★ 担い手は工程単位（stepLeads）から採る（2026-08-13・EX-057）。最も効いた（値が最大の）
  //   工程の担い手が主語になる。宣言のない依頼は全工程が同じ担い手なので、従来と同じ人が選ばれる。
  const topLead = stepLeads.reduce((best, s) => (best && best.value >= s.value ? best : s), null);
  const support = setbacks === 0 && topLead
    ? { statKey: topLead.statKey, id: topLead.id, name: topLead.name, value: topLead.value, species: topLead.species, label: topLead.label, alone: humanMembers(party).length === 1 }
    : null;
  // ★ lead は support と同じ持ち主を、滞りの有無によらず控えたもの（2026-08-05・EX-053）。
  //   「その工程を誰が担ったか」を書くために要る。新しい値は持たず、上で既に取っている最大値の持ち主を渡すだけ。
  const lead = topLead
    ? { statKey: topLead.statKey, id: topLead.id, name: topLead.name, value: topLead.value, species: topLead.species, label: topLead.label }
    : null;
  return {
    tier,
    setbacks,
    phases,
    support,
    lead,
    // ★ 工程ごとの担い手（宣言がある工程だけ入る）。書き分けに使う。
    stepLeads,
    // ★ その回で実際に使った育成値の和集合。宣言がなければジャンル表由来の値そのまま。
    //   成長側はここだけを読む（「伸びる stat ＝ 使う stat」を1つの表で保つ）。
    statKeys: [...usedStats],
    capability: Math.round(capability * 10) / 10,
    weather,
    weatherLoad,
    baseLoad,
    fatigue: Math.round(fatigue),
    mainCause: setbacks > 0 ? mainCause : null,
    turnedBack: tier === "fail",
    // 帰還時の余力率。負傷の確定は戦闘と同じ経路（applyInjuriesFromReport）に乗せる。
    hpRatios: Object.fromEntries(workers.map((adv) => [adv.id, stamina[adv.id] / 100])),
    events
  };
}

function fieldworkHpRatiosOf(fw) {
  return fw && fw.hpRatios ? fw.hpRatios : null;
}

// 工程ログ（論点4=A）：動いた瞬間だけを1行ずつ書く。順調だった工程は書かない。
function fieldworkLogLines(fw, rng) {
  if (!fw || !Array.isArray(fw.events)) return [];
  const lines = [];
  fw.events.forEach((ev) => {
    if (ev.type === "item" && ev.itemId === "item_map") {
      lines.push({ kind: "drama", text: `古地図と照らし合わせ、余計な回り道をせずに済んだ。` });
    } else if (ev.type === "item" && ev.itemId === "item_oilcase") {
      lines.push({ kind: "drama", tag: "weather", text: `油紙の包みが${ev.weather}を防ぎ、濡らさずに運べた。` });
    } else if (ev.type === "rest") {
      lines.push({ kind: "drama", text: `携帯鍋で湯を沸かし、短い休憩を挟んだ。息が戻った。` });
    } else if (ev.type === "recover") {
      lines.push({ kind: "drama", text: `一度は間が空きかけたが、短い笛の音ですぐ立て直した。` });
    } else if (ev.type === "setback") {
      // ★ 天候が原因の滞りは天候の行（EX-157【2】）。疲れ・不慣れが原因の行は印なし（墨）
      // ★ 同じ文が続けて2回出ないように（2026-11-09・通読係の指摘）。乱数は今までどおり1回引き、
      //   直前の行と同じ文になったときだけ、同じ組のもう一方の文にする（行数・乱数の消費は変わらない）
      const texts = fieldworkSetbackTexts(ev);
      let text = pickOne(texts, rng);
      if (lines.length > 0 && lines[lines.length - 1].text === text) text = texts.find((t) => t !== text) ?? text;
      lines.push(ev.cause === "weather"
        ? { kind: "action", tag: "weather", text }
        : { kind: "action", text });
    } else if (ev.type === "care") {
      lines.push({ kind: "drama", text: `${ev.name}の擦り傷に包帯が巻かれ、そのまま作業に戻った。` });
    }
  });
  // ★ 効いた瞬間は最も効いた1個だけ（2026-08-04・EX-050／論点3=A）。
  //   支給品が効いた行が既にあるならそれが「効いた瞬間」なので、重ねて書かない。
  //   `support: true` は「この行が効いた瞬間である」の印（2026-08-18・EX-071）。
  //   樽の行との二重行を呼び出し側で抑制するために見る。描画は kind/text しか読まない。
  if (fw.support && lines.length === 0) {
    lines.push({ kind: "action", text: pickOne(fieldworkSupportTexts(fw.support), rng), support: true });
  }
  return lines;
}

// 誰の力量が支えたか。育成値ごとに言い方を変えるだけで、新しい値は持たない。
// ★ 階層方式の初適用（2026-08-18・EX-057）。優先順位は 工程固有 > 種族固有 > 基層。
//   - 工程固有：宣言の label で引く（樽担ぎに警戒の文が続く文脈ずれを直すため）
//   - 種族固有＋基層：犬が担い手のときは基層＋犬固有のプールから選ぶ
//   ★ 人間の抽選は従来のまま。基層を人間のプールにも足すと、同じシードで選ばれる文が
//     変わってしまう（プールの数が変わると pickOne の割り付けがずれる）ため、
//     基層が実際に抽選へ乗るのは現状犬だけ。「誰でも成立する文」という位置づけは変えない。
function fieldworkSupportTexts(support) {
  const name = support.name;
  // ① 工程固有（宣言に label がある工程で、固有文があればそちらを優先）
  const stepTable = {
    "樽を担ぐ": [`${name}が樽を担ぎ、休まず酒場から運びきった。`]
  };
  if (support.label && stepTable[support.label]) return stepTable[support.label];
  // ② 種族固有（犬）＋基層。固有文の無い育成値は下の表（基層扱い）へ落ちる
  if (support.species === "dog") {
    const dogBase = {
      exploration: [`${name}が先んじて道を確かめ、一行は迷わずに済んだ。`]
    };
    const dogTable = {
      exploration: [
        `${name}が鼻先で道を確かめ、一行は迷わずに進んだ。`,
        `分かれ道では${name}が迷わず片方へ進み、それが正しかった。`,
        `${name}は時折立ち止まって風の匂いを嗅ぎ、進む先を変えた。遠回りに見えたが、帰りにその理由が分かった。`
      ]
    };
    const pool = [...(dogBase[support.statKey] ?? []), ...(dogTable[support.statKey] ?? [])];
    if (pool.length > 0) return pool;
  }
  const table = {
    exploration: [
      `${name}が道と目印を先に読み、どの工程も引き返さずに済んだ。`,
      `迷いそうな場所では${name}が先に立ち、一行は足を止めずに進んだ。`
    ],
    investigation: [
      `${name}が見落としを先に拾い、どの工程もやり直さずに済んだ。`,
      `${name}は確認の順番を崩さず、書き損じのないまま終えた。`
    ],
    negotiation: [
      `${name}が先に話を通しておいたので、どの工程も待たされずに済んだ。`,
      `${name}の口添えで話が早く、一行は手を止めずに済んだ。`
    ],
    support: [
      `${name}が道具と手当てを先回りで整え、どの工程も滞らなかった。`,
      `${name}が段取りを整えていたので、一行は手戻りなく進んだ。`
    ],
    survival: [
      `${name}が周囲を絶やさず見ていたので、どの工程も止まらずに済んだ。`,
      `${name}が先に危ない場所を潰しておき、一行は歩みを緩めずに済んだ。`
    ],
    combat: [
      `${name}が前を空けずにいたので、どの工程も邪魔されずに済んだ。`,
      `${name}が構えを解かずにいたおかげで、一行は手を止めずに済んだ。`
    ]
  };
  // 人間がひとりの回は「一行は」を外す（本人のほかに一行がいない。EX-169）。数は同じなので抽選は変わらない
  const lines = table[support.statKey] ?? [`${name}が手際よく進め、どの工程も滞らなかった。`];
  return support.alone ? lines.map((text) => text.replace("、一行は", "、")) : lines;
}

// ★ 樽を担ぐ工程（2026-08-05・EX-053）。担ぎ手は fieldworkCapability が返す持ち主（fw.lead）で決まり、
//   言い回しはその人の tendencies で変わる。新しい値も新しい判定も持たない（既にある事実を拾うだけ）。
function tavernBarrelLine(fw, party, rng) {
  // ★ 担ぎ手は「樽を担ぐ」工程が見る育成値（survival）の持ち主（2026-08-06・EX-054）。
  //   宣言が無かった頃は依頼ジャンルの持ち主（`fw.lead`）だったので、その経路は残す。
  const lead = fw?.stepLeads?.find((s) => s.statKey === "survival") ?? fw?.lead ?? null;
  const adv = lead ? party.find((a) => a.id === lead.id) : null;
  if (!adv) return null;
  const name = getDisplayName(adv);
  // エルシーは樽を担がない（人間の行動をさせない）。付き添う形にする。
  if (!isHumanAdventurer(adv)) {
    return pickOne([
      `${name}は樽の横をぴったり歩き、荷から離れなかった。`,
      `${name}は樽の匂いを一度だけ嗅ぎ、あとは黙って歩調を合わせた。`
    ], rng);
  }
  const t = adv.tendencies ?? {};
  if ((t.courage ?? 0) >= 5) {
    return pickOne([
      `${name}は樽を肩へ担ぎ上げ、そのまま歩き出した。重さの話は一度も出なかった。`,
      `${name}が樽を抱えると、酒場の主人が「そんな軽々と」と笑った。`
    ], rng);
  }
  if ((t.kindness ?? 0) >= 5) {
    return pickOne([
      `${name}は「割れたら台無しですから」と言って、樽の口を上に保ったまま運んだ。`,
      `${name}は樽を抱え直し、重い側を自分に寄せた。`
    ], rng);
  }
  if ((t.memory ?? 0) >= 5) {
    return pickOne([
      `${name}は樽の焼き印を写し取ってから担いだ。銘柄は報告書に残った。`,
      `${name}は担ぐ前に、樽の位置と本数を数え直した。`
    ], rng);
  }
  if ((t.courage ?? 0) >= 4) {
    return pickOne([
      `${name}は樽を背に回し、足場の悪いところだけ歩幅を狭めた。`,
      `${name}は樽を担ぎ、段差の手前で一度だけ声をかけた。`
    ], rng);
  }
  if ((t.caution ?? 0) >= 4) {
    return pickOne([
      `${name}は縄の結び目を確かめてから樽を持ち上げた。道中で緩むことはなかった。`,
      `${name}は樽を担ぐ前に、通る道の段差を先に見に行った。`
    ], rng);
  }
  return pickOne([
    `${name}は文句を言いながら樽を担ぎ、それでもギルドまで運び切った。`,
    `${name}は樽の重さに一度ふらついたが、持ち直して歩き出した。`
  ], rng);
}

function fieldworkSetbackTexts(ev) {
  if (ev.cause === "weather") {
    // ★ 天気の名前をそのまま文に差し込まない（「曇りに足元と手元を取られ」「風が強いに〜」と崩れていた。EX-172）。
    //   天気ごとに言い回しを持つ。どの天気も2文ずつ＝候補の数（乱数の引き方）は変えない。
    //   小雨・霧は前のままの文（崩れていなかった）。
    const byWeather = {
      曇り: [
        `曇り空で手元が暗く、${ev.name}の手が止まった。`,
        `曇りが続き、${ev.name}は同じ工程をやり直すことになった。`
      ],
      風が強い: [
        `強い風に足元と手元を取られ、${ev.name}の手が止まった。`,
        `風がやまず、${ev.name}は同じ工程をやり直すことになった。`
      ],
      小雨: [
        `小雨に足元と手元を取られ、${ev.name}の手が止まった。`,
        `小雨が続き、${ev.name}は同じ工程をやり直すことになった。`
      ],
      霧: [
        `霧に足元と手元を取られ、${ev.name}の手が止まった。`,
        `霧が続き、${ev.name}は同じ工程をやり直すことになった。`
      ]
    };
    return byWeather[ev.weather] ?? [
      `${ev.weather}に足元と手元を取られ、${ev.name}の手が止まった。`,
      `${ev.weather}が続き、${ev.name}は同じ工程をやり直すことになった。`
    ];
  }
  if (ev.cause === "fatigue") {
    return [
      `工程が長引き、${ev.name}の動きから精度が落ち始めた。`,
      `息が上がってきた頃、${ev.name}が手順をひとつ取りこぼした。`
    ];
  }
  return [
    `${ev.name}は勝手の分からない工程に手こずり、やり直しになった。`,
    `${ev.name}は思っていたより手間のかかる工程に足を止められた。`
  ];
}

// 結末の格下げ（論点1=A）。★ 段階ごとの候補は依頼データ（quest.outcomes）が持っている。
//   欲しい段階に候補が無ければ、その次に近い段階へ寄せる。
function pickOutcomeByTier(outcomes, tier, rng) {
  const order = tier === "full" ? ["full", "partial", "fail"]
    : tier === "partial" ? ["partial", "full", "fail"]
      : ["fail", "partial", "full"];
  const found = order.map((t) => outcomes[t] ?? []).find((list) => list.length > 0);
  return found ? pickOne(found, rng) : null;
}

// 未達の結末を持たない依頼のための共通の「引き返し」。個別に16通り書かず、1つで受ける。
function fieldworkOutcome(quest, fw, outcomes, rng) {
  if (fw && fw.tier === "fail" && (outcomes.fail ?? []).length === 0) {
    return { outcome: "引き返し", turnBack: true };
  }
  return { outcome: pickOutcomeByTier(outcomes, fw ? fw.tier : "full", rng), turnBack: false };
}

// その依頼を一度も行っていないか。★ `state` を増やさず `state.reports` から導く（EX-093／EX-102 と同じ形）。
//   遠征の完了処理は報告書を棚に載せる**前**に生成を回すので、ここに今回の回は入っていない。
function isFirstRunOfQuest(quest, expedition = null) {
  if (!quest) return false;
  // ★ 出発時に確定した旗があればそれを見る（2026-09-20・EX-138）。
  //   ⚠️ 帰還時に `state.reports` を見る形だと、**同じ依頼を2本同時に出したとき両方が初回**になる。
  //   ※ 旗を持たない遠征（旧セーブ・検証スクリプトが組んだもの）は従来どおり報告書から導く。
  if (typeof expedition?.firstRunOfQuest === "boolean") return expedition.firstRunOfQuest;
  return !(state.reports ?? []).some((report) => report.questId === quest.id);
}

// 各依頼の分岐から同じ形で呼ぶための入口。工程を回し、結末を格下げし、工程ログを作るまで。
function resolveFieldwork(quest, party, itemIds, weather, rng, expedition = null) {
  // ★ 初回だけの例外（2026-08-06 裁定／EX-131）。依頼データが `firstRunNeverFails` を持つ回だけ見る。
  //   ★ 「初回か」は出発時に確定した旗を優先する（2026-09-20・EX-138）。
  const noFail = quest?.firstRunNeverFails === true && isFirstRunOfQuest(quest, expedition);
  const porridge = winterPorridgeFor(quest, party, expedition);
  const beside = besideYouFor(quest, party, expedition);
  const fw = simulateFieldwork(quest, party, itemIds, rng, { weather, noFail, ...(porridge ? { fatigueScale: porridge.scale } : {}),
    ...(beside ? { smallPartyExtraScale: beside.extraScale } : {}) });
  // ★ 特殊裁定のフック（段階2＝文面／段階3の試行＝ミナ①・ロウ①だけ取引）。
  //   取引は結末の段と帰還時の負傷を動かすので、結末を選ぶ前に当てる。乱数は引かない（結末を選ぶ乱数の消費は変わらない）。
  const hook = drawFieldworkHook(quest, party, fw, expedition);
  let tradeLine = null;
  if (hook) {
    fw.hook = hook.id;
    tradeLine = applyHookTrade(hook, fw, expedition);
    fw.hookTrade = tradeLine != null; // ★ 負傷が増えなかった回（間に合う足）は "" が返る＝取引は成立・一行は出さない
  }
  const picked = fieldworkOutcome(quest, fw, questOutcomes(quest), rng);
  const logLines = fieldworkLogLines(fw, rng);
  if (beside?.line) logLines.unshift({ kind: "action", text: beside.line });
  if (porridge?.line) logLines.unshift({ kind: "action", text: porridge.line });
  if (hook) {
    logLines.push({ kind: "action", text: hook.text });
    if (tradeLine) logLines.push({ kind: "action", text: tradeLine });
  }
  return { fw, outcome: picked.outcome, turnBack: picked.turnBack, logLines, porridge: porridge != null };
}

// 特殊裁定のフックを引く（2026-10-14・EX-148 段階2。裁定: DECISION_LOG 2026-09-29「取引」＋EX148-Q1〜Q3）。
//   - 器は `obsession.triggerTags`（各人のフック定義）。引き金＝工程の語（行為×対象）＋依頼の属性。
//   - ★ 引けるのは**その工程の担い手だけ**（stepLeads の持ち主）。同じ〈手当て×人〉をミナとエルネが持っていても、
//     担い手は1人なので重ならない。`anyStep`＝どれかの工程の行を見る（依頼の tags だけで決めるフック）。
//     `inParty`（エルシー・Q4＝A）＝担い手でなくても編成にいれば引ける。語・属性の条件は同じ。
//   - ★ 1遠征につき最大1本。候補があれば hookChance で1回だけ抽選し、当たったら候補から1本選ぶ。
//   - ★ 乱数は**専用の乱数**（出発時のシードを混ぜて作る）。報告書の乱数を1回も引かないので、
//     結末・本文の並び・配分は同じシードで動かない。
//   - ★ 工程エンジンを通らない依頼（畑・納屋・護衛・夜道）には届かない（DECISION_LOG 2026-09-13 の制約）。
//   - 文面2通りのどちらかは種で選ぶ（報告書の履歴は読まない＝EX-138 の例外を作らない）。
function drawFieldworkHook(quest, party, fw, expedition) {
  if (!fw || !Array.isArray(fw.stepLeads) || fw.stepLeads.length === 0) return null;
  const steps = window.masterVocab?.questSteps?.[quest?.id];
  const questTags = Array.isArray(quest?.tags) ? quest.tags : [];
  const candidates = [];
  party.forEach((adv) => {
    const hooks = adv?.obsession?.triggerTags;
    if (!Array.isArray(hooks)) return;
    hooks.forEach((h) => {
      if (!h || typeof h !== "object") return;
      if (h.questTags && !h.questTags.some((t) => questTags.includes(t))) return;
      if (h.questCategory && quest.category !== h.questCategory) return;
      // ★ inParty（EX-148 Q4＝A）：その場にいて反応するフック（エルシー）は担い手でなくてよい。
      //   工程の語・依頼の属性の条件は同じ（読まれた工程の行を見る）。
      const carried = h.inParty ? fw.stepLeads : fw.stepLeads.filter((lead) => lead.id === adv.id);
      if (carried.length === 0) return;
      if (h.anyStep) { candidates.push({ adv, h }); return; }
      if (!Array.isArray(steps)) return;
      const hit = carried.some((lead) => {
        const row = steps[fieldworkStepIndex(steps.length, lead.phase, fw.phases)];
        if (!row) return false;
        return (h.steps ?? []).some((cond) =>
          (!cond.acts || cond.acts.some((a) => (row.acts ?? []).includes(a))) &&
          (!cond.targets || cond.targets.some((t) => (row.targets ?? []).includes(t))));
      });
      if (hit) candidates.push({ adv, h });
    });
  });
  if (candidates.length === 0) return null;
  // 専用の乱数：シードを混ぜて、報告書の乱数（makeRng(seed)）と相関させない
  const seed = (expedition?.seed ?? 1) | 0;
  let mixed = Math.imul(seed ^ 0x2f6b9a37, 0x45d9f3b) >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d) >>> 0;
  const hookRng = makeRng((mixed % 2147483646) + 1);
  hookRng();
  // Mock用の切り替え（出発時に遠征へ書いた旗）が立っている遠征だけ確率1。本番の値は変えない
  const chance = expedition?.mockForceHooks === true ? 1 : FIELDWORK_TUNING.hookChance;
  if (hookRng() >= chance) return null;
  const pick = candidates[Math.floor(hookRng() * candidates.length)];
  const name = getDisplayName(pick.adv);
  // 人間が本人ひとりの回は soloLines（「休むよう勧められても」の相手がいない。EX-169）。数は同じなので抽選は変わらない
  const alone = humanMembers(party).length === 1;
  const lines = (alone && pick.h.soloLines ? pick.h.soloLines : pick.h.lines).map((text) => text.replaceAll("{名前}", name));
  // 2通りのどちらかは種で選ぶ（EX-138：報告書の履歴は読まない）
  const text = lines[Math.floor(hookRng() * lines.length)];
  // 段階3の一行（取引が成立したときだけ使う）。2通りのどちらかは種で選ぶ
  const tradeText = pick.h.trade
    ? (alone && pick.h.trade.soloLines ? pick.h.trade.soloLines : pick.h.trade.lines).map((t) => t.replaceAll("{名前}", name))[Math.floor(hookRng() * pick.h.trade.lines.length)]
    : null;
  // アビリティ「間に合う足」の抽選に使う1回（EX-167【3】）。★ 最後に引くので、上の抽選の結果は動かない
  const easeRoll = hookRng();
  return { id: pick.h.id, text, adv: pick.adv, trade: pick.h.trade ?? null, tradeText, easeRoll };
}

// 取引の「本人の負傷が増える」側を軽くするアビリティ（間に合う足・EX-167【3】）。
//   出発のときに持っていて（expedition.abilities）、そのフックの持ち主が本人のときだけ。効くなら外れる割合、効かなければ 0
function hookCostEaseChance(hook, expedition) {
  const owned = Array.isArray(expedition?.abilities) ? expedition.abilities : [];
  const ability = owned.map((id) => window.masterAbilities?.[id])
    .find((a) => a && a.hook === hook.id && a.adventurerId === hook.adv.id);
  return ability?.selfInjurySkipChance ?? 0;
}

// 段階3の取引（試行・2026-10-14・EX-148）。ミナ①＝結末を一段上げる／本人の負傷を一段重く。ロウ①＝結末を一段下げる／全員の負傷を一段軽く。
//   ★ 取引は両側に意味があるときだけ成立する。片側が動かせないとき（既に完遂／既に未達／負傷の上限／誰も負傷していない）は
//     段階2と同じ文面だけで、結果は動かさない。
//   ★ 「一段軽く」は一段だけ（戦闘不能の0→軽症の側へ、軽症→無傷）。
//   ★ 負傷は「軽症」までしか上げない（体験版では行方不明・死亡を起こさない＝EX-101。非戦闘は軽症までという既存の上限とも揃う）。
//     【体験版のみ】軽症止まりは体験版の制限。製品版では重症まで上げてよい（`selfInjuryUp` と `HOOK_RATIO_LIGHT`）。
//   ★ 負傷の段は帰還時の個人HP率で決まる（injuryLevelFromHpRatio）。ここでは率を動かすだけで、新しい値は持たない。
//   成立したら fw を書き換えて、段階3の一行を返す。成立しなければ null。
const HOOK_RATIO_LIGHT = 0.69; // ≤0.70＝軽症
const HOOK_RATIO_HEALTHY = 0.71; // >0.70＝無傷
function applyHookTrade(hook, fw, expedition = null) {
  if (!hook.trade || !FIELDWORK_TUNING.hookTradeEnabled) return null;
  const ratios = fw.hpRatios ?? {};
  const injured = (id) => injuryLevelFromHpRatio(ratios[id] ?? 1, false) != null;
  const feasible = {
    tierUp: fw.tier !== "full",
    tierDown: fw.tier !== "fail",
    selfInjuryUp: ratios[hook.adv.id] != null && !injured(hook.adv.id),
    injuryDown: Object.keys(ratios).some(injured)
  };
  const { gain, cost } = hook.trade;
  if (!feasible[gain] || !feasible[cost]) return null;
  const apply = {
    tierUp: () => { fw.tier = fw.tier === "fail" ? "partial" : "full"; },
    tierDown: () => { fw.tier = fw.tier === "full" ? "partial" : "fail"; },
    // 【体験版のみ】ここで本人の負傷を軽症止まりにしている（製品版では重症まで上げてよい）
    selfInjuryUp: () => { fw.hpRatios = { ...fw.hpRatios, [hook.adv.id]: Math.min(ratios[hook.adv.id], HOOK_RATIO_LIGHT) }; },
    injuryDown: () => {
      fw.hpRatios = Object.fromEntries(Object.entries(ratios).map(([id, r]) => [id, injured(id) ? (r <= 0 ? HOOK_RATIO_LIGHT : Math.max(r, HOOK_RATIO_HEALTHY)) : r]));
    }
  };
  apply[gain]();
  // ★ 間に合う足（EX-167【3】）：本人の負傷が増える側だけ、抽選で外れる。外れた回は結果の一行を出さない（""）
  if (cost === "selfInjuryUp" && hook.easeRoll < hookCostEaseChance(hook, expedition)) {
    fw.hookEased = true;
    fw.turnedBack = fw.tier === "fail";
    return "";
  }
  apply[cost]();
  fw.turnedBack = fw.tier === "fail";
  return hook.tradeText;
}

// 報告書の裏に残す値。battleHpRatios は戦闘と同じ鍵で、負傷の確定は同じ経路に乗る。
function fieldworkHiddenTags(fw) {
  if (!fw) return {};
  return {
    fieldwork: {
      tier: fw.tier,
      setbacks: fw.setbacks,
      phases: fw.phases,
      cause: fw.mainCause,
      capability: fw.capability,
      stats: fw.statKeys,
      weatherLoad: fw.weatherLoad,
      fatigue: fw.fatigue,
      ...(fw.hook ? { hook: fw.hook, hookTrade: fw.hookTrade === true } : {}),
      ...(fw.hookEased ? { hookEased: true } : {}) // 間に合う足で本人の負傷が増えなかった（EX-167【3】）
    },
    battleHpRatios: fieldworkHpRatiosOf(fw)
  };
}

function fieldworkCauseWord(fw) {
  if (!fw || !fw.mainCause) return "続けられる状態ではなくなった";
  if (fw.mainCause === "weather") return `${fw.weather === "風が強い" ? "強い風" : fw.weather}が収まらなかった`;
  if (fw.mainCause === "fatigue") return "工程が長引き、消耗が重なった";
  return "手が足りず、工程が進まなかった";
}

function fieldworkTurnBackOutcomeText(quest, party, fw) {
  const reason = fieldworkCauseWord(fw);
  return {
    result: "引き返し",
    summary: `${reason}ため、${quest.area}での作業を途中で切り上げた。`,
    line: `これ以上は続けられないと見て、${partyActorSubject(party)}は道具をまとめ、来た道を引き返した。`,
    after: `報告書には「引き返し。${reason}」と記されている。`,
    afterTag: fw && fw.mainCause === "weather" ? "weather" : undefined, // ★ 天候が原因の引き返しは天候の行（EX-157【2】）
    history: `${quest.title}：引き返し。${reason}。`
  };
}

// 戦闘依頼の交戦記録（隊商護衛の drama ログとは別。あちらは隊商・荷馬車の文言を含むので分ける）。
// 動いた瞬間だけ書く方針は共通：決定的な一撃・状態の変化・手当て・退き際の4種に絞る。
function generateSimpleBattleDramaLog(battle, party, rng) {
  if (!battle || !Array.isArray(battle.events) || battle.events.length === 0) return [];
  const random = rng ?? Math.random;
  const enemyRow = Array.isArray(window.masterEnemies) ? window.masterEnemies.find((e) => e.id === battle.enemyId) : null;
  const enemyN = enemyDisplayShortName(enemyRow, "相手");
  const lines = [];
  battle.events.forEach((ev) => {
    if (ev.type === "deal" && ev.crit) {
      lines.push({ kind: "status-grave", tag: "crit", text: `${ev.attackerName}が渾身の一撃を叩き込んだ！（${enemyN}に${ev.damage}ダメージ！）` });
    } else if (ev.type === "deal" && ev.strong) {
      lines.push({ kind: "action", text: `${ev.attackerName}の一撃が深く入った（${enemyN}に${ev.damage}ダメージ！）` });
    } else if (ev.type === "take" && ev.crit) {
      lines.push({ kind: "status-grave", tag: "crit", text: `${enemyN}の牙が深く入った。${ev.targetName}が致命の一撃を受けた！（${ev.targetName}に${ev.damage}ダメージ！）` });
    } else if (ev.type === "status" && ev.recovered) {
      lines.push({ kind: "drama", text: `手当てが間に合い、${ev.targetName}は${ev.to}まで持ち直した。` });
    } else if (ev.type === "status" && (ev.to === "深手" || ev.to === "戦闘不能")) {
      lines.push({ kind: "status-grave", text: `${ev.targetName}が${ev.to}になった。` });
    } else if (ev.type === "heal") {
      lines.push({ kind: "drama", text: `${ev.healerName}が${ev.self ? "自分の傷" : `${ev.targetName}の傷`}に包帯を巻いた。` });
    } else if (ev.type === "retreat" && ev.at === "first" && ev.retreat) {
      lines.push({ kind: "action", text: `相手の構えを見て、${enemyN}に挑まずに引き返す判断をした。` });
    } else if (ev.type === "retreat" && ev.at === "resolve" && ev.retreat && ev.succeeded) {
      lines.push({ kind: "action", text: `これ以上は保たないと見て、${enemyN}から距離を取って退いた。` });
    } else if (ev.type === "retreat_failed") {
      lines.push({ kind: "action", text: `退こうとしたが、${enemyN}は間合いを詰めたまま離れなかった。` });
    }
  });
  // 行数が増えすぎないよう、決定打だけを残す（後ろの節目を優先して残す）
  const cap = 6;
  const kept = lines.length <= cap ? lines : lines.slice(lines.length - cap);
  return kept.map((line) => (line.tag ? line : { ...line, tag: "battle" })); // ★ 交戦の区間の行はすべて battle（EX-157【2】）
}

// ★ 防げた瞬間（2026-07-31・論点3=A）。
//   被害が出なかった戦闘は報告書に何も残らず、**「何も起きなかった」としか読めなかった**。
//   畑は戦闘のチュートリアルなので、**うまく送れたときも理由が読めないと学習にならない**。
// ★★ 全部は拾わない。**最も効いた1〜2個だけ**（2026-07-30 の「書くのは変化があったときだけ」を守る。
//    長くすることと、起きたこと全部を書くことは別）。
// ★ 新しい値は使わない。`roundLog` に既にある事実（0ダメージに抑えた被弾・前衛の交代）を拾うだけ。
function battleDefenseHighlights(battle, party, rng) {
  if (!battle || !Array.isArray(battle.roundLog) || battle.roundLog.length === 0) return [];
  // 深手や戦闘不能が出た戦闘では、そちらが「書くべき変化」なのでここは黙る
  const hadDeep = battle.events.some((e) => e.type === "status" && (e.to === "深手" || e.to === "戦闘不能"));
  if (hadDeep) return [];
  const random = rng ?? Math.random;
  const enemyRow = Array.isArray(window.masterEnemies) ? window.masterEnemies.find((e) => e.id === battle.enemyId) : null;
  const enemyN = enemyDisplayShortName(enemyRow, "相手");
  const memberById = Object.fromEntries(battle.members.map((m) => [m.id, m]));
  const advById = Object.fromEntries(party.map((a) => [a.id, a]));

  // guard で 0 に抑えた被弾の回数
  const blocked = {};
  battle.roundLog.forEach((r) => {
    r.hits.forEach((h) => { if (h.damage === 0) blocked[h.id] = (blocked[h.id] ?? 0) + 1; });
  });
  const frontIds = battle.roundLog.map((r) => r.frontId);
  const wasFront = new Set(frontIds);
  const nameOf = (id) => memberById[id]?.name ?? "誰か";
  const weaponOf = (id) => advById[id]?.weapon?.name ?? null;
  // 受け切った回数が最も多い者。前に立った者と後ろにいた者は書き分ける。
  const ranked = Object.keys(blocked).sort((a, b) => blocked[b] - blocked[a]);
  const frontBlocker = ranked.find((id) => wasFront.has(id));
  const rearBlocker = ranked.find((id) => !wasFront.has(id));

  const lines = [];
  if (frontBlocker) {
    // 前に立った当人が guard で受け切った＝装備がそのまま場面になっている
    const w = weaponOf(frontBlocker);
    lines.push({ kind: "drama", text: w
      ? `${nameOf(frontBlocker)}は${w}で受け、${enemyN}の一撃は通らなかった。`
      : `${nameOf(frontBlocker)}が正面で受け止め、${enemyN}の一撃は通らなかった。` });
  } else if (rearBlocker) {
    // ★ 誰が前を塞いだから後ろに届かなかったのかを、名前で結ぶ（編成の効果を因果で書く）
    const frontId = frontIds[frontIds.length - 1];
    const w = weaponOf(frontId);
    lines.push({ kind: "drama", text: w
      ? `${nameOf(frontId)}が${w}で前を塞いでいるあいだ、${nameOf(rearBlocker)}のところまで${enemyN}の牙は届かなかった。`
      : `${nameOf(frontId)}が前を塞いでいるあいだ、${nameOf(rearBlocker)}のところまで${enemyN}の牙は届かなかった。` });
  }
  // 前衛が入れ替わったこと自体が「編成が効いた瞬間」
  if (lines.length < 2 && new Set(frontIds).size >= 2) {
    const lastName = memberById[frontIds[frontIds.length - 1]]?.name ?? "次の者";
    lines.push({ kind: "drama", text: `消耗した者を下げ、${lastName}が前へ出た。順に前を代わったので、深い傷は誰にも残らなかった。` });
  }
  // 拾えるものが何もなかったときだけ、無傷そのものを書く。
  // ★ 本当に全員が無傷のときに限る（消耗して帰った者がいるのに「傷を負わず」と書かない）。
  if (lines.length === 0 && battleAllClean(battle)) {
    lines.push({ kind: "drama", text: pickOne([
      `誰も傷を負わずに戻ってきた。かすった跡が残っている者はいたが、手当てはいらなかった。`,
      `帰ってきた一行に、手当ての要る者はいなかった。`
    ], random) });
  }
  return lines.slice(0, 2).map((line) => ({ ...line, tag: "battle" })); // ★ 交戦の区間の行（EX-157【2】）
}

// 帰還後に負傷が1件も付かなかったか（名簿と同じ判定を使う）
function battleAllClean(battle) {
  if (!battle || !Array.isArray(battle.members)) return false;
  return battle.members.every((m) => !injuryLevelFromHpRatio(
    m.injuryHpRatio ?? (m.maxHp > 0 ? Math.max(0, m.hp) / m.maxHp : 1),
    m.gotCrit
  ));
}

// ★ 持たせたのに使わなかった支給品（2026-07-31・論点3=B）。
//   「使わなかった」と書くと読み物として弱いので、**物の状態**として書く
//   （遺品の設計と同じ形＝物の状態を書くと、使われ方が読める）。
// ★ 持たせていないものは書かない。そうすると**支給品を持たせた判断が正しかったか**の手がかりになる
//   （「要らなかった」も学習になる）。
function unusedSupplyLines(battle, party, adventurerItemIds, rng) {
  if (!battle) return [];
  // 挑まずに引き返した回は、そもそも道具の出番がない（要らなかった、とは書けない）
  if (!Array.isArray(battle.roundLog) || battle.roundLog.length === 0) return [];
  // ★ 誰かが傷を負って帰ったなら「要らなかった」ではない（道具は要ったが間に合わなかっただけ）。
  //   持たせた判断の手がかりとして書くので、本当に要らなかったときに限る。
  if (!battleAllClean(battle)) return [];
  const random = rng ?? Math.random;
  const held = getAllItemIds(adventurerItemIds);
  const lines = [];
  if (held.includes("item_bandage") && !battle.events.some((e) => e.type === "heal")) {
    const holder = supplyItemHolderName(party, adventurerItemIds, "item_bandage");
    lines.push({ kind: "drama", text: pickOne(holder ? [
      `包帯は封を切られないまま、${holder}の荷に戻ってきた。`,
      `${holder}の包帯は巻いた形のまま、結び目もほどかれずに戻ってきた。`
    ] : [
      `包帯は封を切られないまま戻ってきた。`,
      `包帯は巻いた形のまま、結び目もほどかれずに戻ってきた。`
    ], random) });
  }
  return lines;
}

window.debugFieldworkSim = function (questId = "quest_herb", trials = 200, partyIds = null, itemIds = [], weather = "晴れ") {
  const quest = window.masterQuests.find((q) => q.id === questId);
  if (!quest) return console.warn(`依頼が見つかりません: ${questId}`);
  const ids = partyIds ?? ["adv_mina", "adv_gadd", "adv_elne", "adv_row"];
  const party = ids.map((id) => window.masterAdventurers.find((a) => a.id === id)).filter(Boolean);
  const tally = { full: 0, partial: 0, fail: 0 };
  let injured = 0;
  let last = null;
  for (let i = 0; i < trials; i++) {
    last = simulateFieldwork(quest, party, itemIds, Math.random, { weather });
    if (!last) return console.warn("人間の冒険者がいません");
    tally[last.tier] += 1;
    if (Object.values(last.hpRatios).some((r) => r <= 0.7)) injured += 1;
  }
  console.log(`--- debugFieldworkSim: ${quest.title} × ${trials}回 / ${party.map((a) => getDisplayName(a)).join("、")} / ${weather} ---`);
  console.table({ ...tally, 負傷が出た回数: injured, 力量: last.capability, 使う値: last.statKeys.join("+") });
  console.log("最終試行の詳細:", last);
  return tally;
};
// === 非戦闘依頼の共通経路ここまで ============================================

// 休み（P-054）の砂を毎秒合わせる。★ 遠征が無いと毎秒の再描画（下）が走らないので、休みのあいだだけここで動かす。
//   砂が落ちきった瞬間だけ描き直す（吹き出しと窓の一言を「終わり」に切り替えるため）。
let restLastEnded = null;
setInterval(() => {
  if (!state.rest) { restLastEnded = null; return; }
  const ended = Date.now() >= restEndMs();
  // ★ 描き直すのはホームと受付嬢の窓のときだけ（吹き出しと窓の一言はそこでしか見えない）。ほかの画面（名簿の打ちかけのあだ名・メモなど）を毎秒の再描画で消さない。戻ったとき setRoute("home") の描き直しが拾う
  if (restLastEnded !== null && ended !== restLastEnded) { restLastEnded = ended; if (route === "home" || route === "notices") render(); return; }
  restLastEnded = ended;
  if (!ended && roomView?.isConnected) syncRoomHourglass(roomView);
}, 1000);

// === 起動（このファイルの最後） ===============================================
// ★ 毎秒の再描画と初回描画は**必ずここ＝評価がすべて終わったあと**に置く（2026-09-18・EX-130）。
//
// ⚠️ 以前はファイルの途中（掲示板の描画のすぐ後）にあり、**実機でフリーズを起こしていた**。
//   `render()` の1行目は `checkExpeditionCompletion()` なので、**遠征中のまま所要時間が過ぎた
//   セーブでページを開くと、初回描画がそのまま報告書の生成に入る**（「閉じている間に帰還していた」
//   経路）。そこから工程エンジンが `FIELDWORK_TUNING` に触れるが、**その宣言はもっと後ろにあって
//   まだ初期化されていない**ので ReferenceError になり、**app.js の評価がその行で止まる**。
//   止まると、それ以降の定数（`BATTLE_TUNING` / `FIELDWORK_TUNING` ほか）は
//   **そのページでは永久に未定義**になる。しかも `setInterval` は先に登録されているので生き残り、
//   **毎秒同じ例外を投げ続ける**——画面は遠征中のまま止まり、報告書は1件も作られず、
//   暦だけが毎秒進む（暦を進める行が報告書の生成より前にあるため）。
//   ★ **一度踏むとリロードするまで直らない。** 保存データを初期化して遊び直しても、
//     同じページなら定数は未定義のままなので、完了時に必ず同じ例外になる。
//
// ★ **だから新しい定数やエンジンを足すときも、この2文より前に置くこと。**
//   ここを動かすと同じ事故が戻る。
setInterval(() => {
  if (hasExpeditions()) render();
}, 1000);

// ★ セーブを読み込んだとき、行き止まりなら畳む（2026-11-23・P-003）。遠征が残っていれば何もしない
//   （それらの帰還は `render()` の先頭で畳まれ、そのあとの `completeExpeditionIfDue` が改めて見る）。
//   ⚠️ 必ずここ＝評価がすべて終わったあと（上の注意と同じ理由。掲示板の判定は後ろの定数に触る）。
if (settleDeadEnd()) saveState();

render();
scheduleArtPreload(); // 最初の画面を描いたあとに絵を先読みする（P-041。load のあと）
