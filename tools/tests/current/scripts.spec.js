// `scripts/` の検査と構文チェックを、テストから**子プロセスで**呼ぶ（2026-09-22・EX-143）。
//
// ★ なぜ子プロセスか：`scripts/` は**外部依存ゼロ**という性質を持つ（EX-086 の裁定A）。
//   require で取り込むとテスト側の都合が混ざるので、`node scripts/…` をそのまま起動して
//   終了コードと出力だけを見る。**こうすればテストから使っても scripts/ の性質は崩れない。**
const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { REPO } = require("../helpers/app");

function run(args) {
  return execFileSync("node", args, { cwd: REPO, encoding: "utf8", timeout: 60_000 });
}

// ★ データは手で並べず、リポジトリ直下の data-*.js を全部拾う（2026-10-11）。
//   手書きの7本のときは data-outcomes.js／data-vocab.js が漏れていた。ファイルが増えても漏れない。
//   ⚠ node --check は1回に1ファイルしか見ない（2つ目以降は引数扱い）ので、1本ずつ起動する。
const DATA_FILES = fs.readdirSync(REPO).filter((f) => /^data-.*\.js$/.test(f)).sort();

test("構文チェックが通る（app.js と data-*.js 全部）", () => {
  expect(DATA_FILES.length, "data-*.js が1本も見つからない").toBeGreaterThan(0);
  expect(() => run(["--check", "app.js"])).not.toThrow();
  DATA_FILES.forEach((f) => expect(() => run(["--check", f]), f).not.toThrow());
});

test("観察記録の穴が0件（scripts/check-observation-targets.js）", () => {
  // ★ この検査は沈黙して落ちる2つの穴（専用分岐も種別も無い／理由なしの null 直書き）を見る。
  //   依頼を足したときの書き忘れは、ここでしか気づけない。
  const out = run(["scripts/check-observation-targets.js"]);
  expect(out, out).toContain("問題は見つかりませんでした（0件）");
});

test("正本の写し・照合の2本（scripts/save-notion-backup.js, check-decision-log-sections.js）が動く", () => {
  // ★ 正本が壊れた事故（2026-10-20・EX-158）の対策③④。外部依存ゼロ。照合は「欠けがあれば終了コード1」なので、出力だけを見る
  ["scripts/save-notion-backup.js", "scripts/check-decision-log-sections.js"].forEach((f) => expect(() => run(["--check", f]), f).not.toThrow());
  let out;
  try { out = run(["scripts/check-decision-log-sections.js"]); } catch (e) { out = e.stdout; }
  expect(out, out).toContain("正本の節");
  expect(out, out).toContain("写しの重複（見出しも本文も同じ節）: 0件"); // 二重取り込み（2026-10-20）を拾う検査。今の写しに重複は無い
  expect(() => run(["scripts/save-notion-backup.js"])).toThrow(); // 引数なしは使い方を出して止まる
});

test("Unity 移植の一覧（scripts/gen-port-list.js）が【本実装で】と【体験版のみ】の両方を拾う", () => {
  // ★ 小さな見本の文で確かめる（P-026）。--sample は読むだけで何も書かない（docs/UNITY_PORT_LIST.md を触らない）。
  //   本番の出力は生成日時が毎回変わる生成物なので、試験からは書かせない。
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "port-list-"));
  const sample = path.join(dir, "sample.md");
  fs.writeFileSync(sample, [
    "## 見本の節",
    "### 理由",
    "- 【本実装で】見本A：Unity で作る | 縦線入り",
    "- 【**体験版のみ**】見本B：太字の括弧でも拾う",
    "- 【体験版のみ】見本C：ふつうの括弧",
    "- 印の無い行 見本D は拾わない",
    "- 【本実装で】【体験版のみ】見本E：両方の印がある行は両方の表に出る"
  ].join("\n"));
  expect(() => run(["--check", "scripts/gen-port-list.js"])).not.toThrow();
  const out = run(["scripts/gen-port-list.js", "--sample", sample]);
  // 見本Eは両方の印を含む＝件数は 2＋3＝5 でも、行は A・B・C・E の4行（重ねて数えない）
  expect(out, out).toContain("印の付いた行は全 4 行（【本実装で】2件・【体験版のみ】3件");
  ["見本A", "見本B", "見本C", "見本E"].forEach((w) => expect(out, w).toContain(w));
  expect(out).not.toContain("見本D");
  expect(out, "縦線は表を壊さないよう \\| で出す").toContain("\\| 縦線入り");
  expect(out).toContain("これは生成物であって正本ではない");
  // 節の見出しは「## 節」を主にして、小見出し（### 理由）は添える（小見出しだけにしない）
  expect(out, out).toContain("## 見本の節 ／ ### 理由");
});
