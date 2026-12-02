// 対比較が「帰還後に足す行」まで見ていること（2026-12-03・P-028）。
//
// ★ 背景：対比較の基準は `generateReport` だけを通していた。帰還の処理（`completeExpeditionIfDue`）が
//   そのあとに足す行（在席・掛け合い・成長・過去の合図）と名前の置き換えは、変わっても不一致0のまま素通りした
//   （P-027 の報告6）。基準に `nAfter`・`bodyAfter` を足し、sweep の `afterReturn` がそれらを作る。
// ★ 弱点：sweep は帰還の処理を**自前で並べ直している**。app.js 側で足す行が増えても sweep が知らなければ、
//   また素通りする。→ 1つ目の試験が、app.js の帰還の処理と sweep の並びを**文字で突き合わせて**、ずれたら落とす。
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { BASELINE_PATH } = require("../helpers/axes");

const ROOT = path.join(__dirname, "..", "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

// 区間（開始の行〜終わりの行）の中で、`name(<第一引数>` の形で始まる文の名前を、書かれた順に返す。
function callsBetween(source, startMarker, endMarker, firstArg) {
  const start = source.indexOf(startMarker);
  expect(start, `開始の行が見つかりません: ${startMarker}`).toBeGreaterThanOrEqual(0);
  const end = source.indexOf(endMarker, start);
  expect(end, `終わりの行が見つかりません: ${endMarker}`).toBeGreaterThan(start);
  const segment = source.slice(start, end + endMarker.length);
  const re = new RegExp(`^\\s*(\\w+)\\(${firstArg}\\b`, "gm");
  const names = [];
  let m;
  while ((m = re.exec(segment))) names.push(m[1]);
  return names;
}

test("sweep が並べる帰還後の処理が、app.js の帰還の処理（completeExpeditionIfDue）と同じ順で同じ", () => {
  const app = callsBetween(read("app.js"), "const report = generateReport(expedition);", "applyNamedTargetToReport(report);", "report");
  const sweepSrc = callsBetween(read("tools/sweep.js"), "appendPresenceLogToReport(after", "applyNamedTargetToReport(after);", "after");
  // 見つからないまま一致してしまう（両方空）のを防ぐ
  expect(app.length, "app.js の帰還の処理から呼び出しを1つも拾えなかった").toBeGreaterThanOrEqual(5);
  expect(sweepSrc, "sweep.js の afterReturn の並びが、app.js の帰還の処理とずれている。足した行があるなら sweep.js にも同じ順で足し、基準を作り直す").toEqual(app);
});

test("基準の帰還後の2項目が働いている（帰還後に行が足されている組が大多数）", () => {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  expect(baseline.項目).toEqual(expect.arrayContaining(["nAfter", "bodyAfter"]));
  const grown = baseline.rows.filter((r) => r.nAfter > r.n);
  expect(grown.length, "帰還後に行が足された組がほとんど無い＝afterReturn が働いていない").toBeGreaterThan(baseline.rows.length / 2);
  // 定型の報告書（掃除・固有依頼）は帰還後に何も足さない＝帰還前と同じ（旗で外れる）
  const fixed = baseline.rows.filter((r) => r.quest === "quest_guild_cleanup");
  expect(fixed.length).toBeGreaterThan(0);
  expect(fixed.every((r) => r.nAfter === r.n && r.bodyAfter === r.body)).toBe(true);
});
