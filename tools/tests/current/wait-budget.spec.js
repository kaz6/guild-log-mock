// 固定の時間待ち（waitForTimeout）を増やさない見張り（2026-12-09・P-056）。数え方・一覧・直し方は tools/tests/wait-budget.js の頭を見る。
// ★ ブラウザは使わない（ファイルを数えるだけ）。
const { test, expect } = require("@playwright/test");
const { diff, countCalls } = require("../wait-budget");

test("固定の時間待ち（waitForTimeout）の数が、一覧（tools/tests/wait-budget.json）より増えていない", () => {
  const up = diff().filter((d) => d.now > d.listed);
  expect(
    up,
    "固定の待ちが増えた：" + up.map((d) => `${d.file}（いま${d.now}／一覧${d.listed}）`).join("、") +
      "。新しい試験では waitForTimeout を使わず、状態を待つ（helpers/app.js の appReady・waitViewChanged、expect.poll など）。" +
      "どうしても要るときは、理由をその行のコメントに書き、node tools/tests/wait-budget.js --write で一覧の数を上げる"
  ).toEqual([]);
});

test("一覧より減っていたら、一覧を書き直す（減らした分を一覧に残さない＝あとで増やせる余地を作らない）", () => {
  const down = diff().filter((d) => d.now < d.listed);
  expect(
    down,
    "固定の待ちが減った（よいこと）：" + down.map((d) => `${d.file}（いま${d.now}／一覧${d.listed}）`).join("、") +
      "。node tools/tests/wait-budget.js --write で一覧を書き直す"
  ).toEqual([]);
});

test("数え方：呼び出しの所だけ数え、コメントの中の言及は数えない", () => {
  // ★ この試験自身が数えられないように、名前を分けて組み立てる（ソースに呼び出しの形を書かない）
  const w = (n) => `page.${"waitFor" + "Timeout"}(${n})`;
  expect(countCalls(`await ${w(100)};\nawait ${w(200)};`)).toBe(2);
  expect(countCalls(`// await ${w(100)};\nconst x = 1; // ${w(5)}\n/* ${w(9)} */`)).toBe(0);
  expect(countCalls("// 固定の時間待ち（" + "waitFor" + "Timeout）は使わない")).toBe(0);
  expect(countCalls(`await ${w(1)};\n// 説明 ${w(2)}`)).toBe(1);
});
