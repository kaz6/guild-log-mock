// 対比較の基準スナップショットを作り直す（2026-09-22・EX-143）。
//
// ★★ **裁定（2026-09-22）で決めた規則**
//   1. **基準を更新するときは単独のコミットにする**（実装の差分に混ぜない）
//   2. **何が動いたかを報告に書く**（依頼 × 項目の件数）。このスクリプトが差分を出すので、
//      その出力をそのまま報告に貼ること
//   3. ★ **中身を見ずに更新しない。** 意図した変更と件数が合わないなら、それは事故
//
// 使い方： npm run test:update-baseline
//          npm run test:update-baseline -- --quest <依頼ID>[,<依頼ID>…]   ★ 依頼ごとに作り直す（P-028）
//
// ★ 依頼ごとの作り直し（2026-12-03・P-028）
//   報告書の文を依頼ごとに書き直していくとき、**全体の基準を毎回作り直すと、ほかの依頼の変化まで基準に混ざる**。
//   `--quest` を付けると、その依頼の行だけを回して入れ替え、**ほかの依頼の行は1字も変えない**
//   （入れ替えの規則は helpers/baseline-merge.js。試験は current/baseline-merge.spec.js）。
//   ⚠️ 項目（FIELDS）を増やしたときは使えない（行ごとに項目がそろわなくなる）。先に全体を作り直す。
//   ⚠️ 規則1〜3はこの口でも同じ（単独のコミット／動いた件数を報告に書く／中身を見ずに更新しない）。
const fs = require("fs");
const { sweep, compare } = require("../sweep");
const { sweepAll, FIELDS, KEY_FIELDS, BASELINE_PATH } = require("./helpers/axes");
const { mergeQuestRows } = require("./helpers/baseline-merge");

// `--quest a,b` と `--quest a --quest b` のどちらも受ける。
function parseQuests(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--quest") { out.push(...String(argv[++i] ?? "").split(",")); continue; }
    if (a.startsWith("--quest=")) { out.push(...a.slice("--quest=".length).split(",")); continue; }
    console.error(`知らない引数です: ${a}（使えるのは --quest <依頼ID>）`);
    process.exit(1);
  }
  return out.map((q) => q.trim()).filter(Boolean);
}

(async () => {
  const quests = parseQuests(process.argv.slice(2));
  const oldBaseline = fs.existsSync(BASELINE_PATH) ? JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8")) : null;

  if (quests.length) {
    if (!oldBaseline) { console.error("★ 前の基準がありません。--quest は前の基準があるときだけ使えます（先に全体を作る）。"); process.exit(1); }
    const known = new Set(oldBaseline.rows.map((r) => r.quest));
    const unknown = quests.filter((q) => !known.has(q));
    if (unknown.length) { console.error(`★ 基準にない依頼です: ${unknown.join(", ")}（依頼 ID を確かめてください）`); process.exit(1); }
    const oldItems = oldBaseline.項目 ?? FIELDS;
    const lacking = FIELDS.filter((f) => !oldItems.includes(f));
    if (lacking.length) { console.error(`★ 前の基準に無い項目があります（${lacking.join(", ")}）。項目を増やしたときは、先に全体を作り直してください（--quest なし）。`); process.exit(1); }
  }

  const fresh = await sweepAll(sweep, quests);
  const bad = fresh.filter((r) => r.error);
  if (bad.length) {
    console.error(`★ 生成に失敗した組が ${bad.length} 件あります。基準は更新しません。`);
    console.error(bad.slice(0, 3));
    process.exit(1);
  }
  // 依頼ごとの作り直しは、古い基準のうち指定した依頼の行だけを入れ替える（ほかは同じ行のまま）
  const rows = quests.length ? mergeQuestRows(oldBaseline.rows, fresh, quests) : fresh;

  if (oldBaseline) {
    const old = oldBaseline;
    // ★ 古い基準に無かった項目（新しく足した項目）は「動いた」に数えない。別に数えて出す。
    const oldItems = old.項目 ?? FIELDS;
    const added = FIELDS.filter((f) => !oldItems.includes(f));
    const r = compare(old.rows, rows, { fields: FIELDS, keyFields: KEY_FIELDS, by: (row) => (row.supplies ? `${row.quest}（支給品）` : row.quest) });
    console.log(`前の基準との差（${old.rows.length} 組 → ${rows.length} 組）${quests.length ? `　★ 依頼ごとの作り直し：${quests.join(", ")}` : ""}`);
    console.log(`  対応が取れなかった行: ${r.missing}`);
    const moved = oldItems.filter((f) => FIELDS.includes(f) && r.diff[f] > 0);
    FIELDS.filter((f) => oldItems.includes(f)).forEach((f) => {
      if (r.diff[f] > 0) {
        const inner = Object.entries(r.by[f]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(" / ");
        console.log(`  ${f}: ${r.diff[f]} 件　(${inner})`);
      }
    });
    if (moved.length === 0) console.log(`  今ある項目（${oldItems.filter((f) => FIELDS.includes(f)).join(" / ")}）: 動いた件数は 0`);
    if (added.length) console.log(`  ★ 新しく足した項目: ${added.join(" / ")}（全 ${rows.length} 組に値が入る。動いた件数には数えない）`);
    // ★ 差が0なら**書かない**。生成日時だけが変わったファイルをコミットすると、
    //   「基準を更新したコミット」が中身の無いものになり、**単独コミットの規則が形骸化する**。
    if (moved.length === 0 && r.missing === 0 && old.rows.length === rows.length && added.length === 0) {
      console.log("  ★ 差は0件。基準は書き直しません（生成日時も据え置き）。");
      return;
    }
  } else {
    console.log("前の基準がありません（初回の生成）。");
  }

  fs.writeFileSync(BASELINE_PATH, JSON.stringify({
    // ★ 依頼ごとの作り直しでは日時を据え置く（全体を作った日時のまま。行の入れ替えだけが差分になる）
    生成日時: quests.length ? oldBaseline.生成日時 : new Date().toISOString(),
    説明: "対比較の基準。★ 生成物。手で直さない。作り直しは npm run test:update-baseline（単独コミットにして、動いた件数を報告に書くこと）。依頼ごとは -- --quest <依頼ID>",
    件数: rows.length,
    項目: FIELDS,
    rows,
  }));
  console.log(`書き出しました: ${BASELINE_PATH}（${rows.length} 組 / ${(fs.statSync(BASELINE_PATH).size / 1024 / 1024).toFixed(1)} MB）`);
})().catch((e) => { console.error(e); process.exit(1); });
