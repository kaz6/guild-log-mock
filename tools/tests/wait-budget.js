// 試験の「決まった時間だけ待つ」（waitForTimeout）の数え上げ（2026-12-09・P-056）。
//
// ★ なぜ：固定の待ちは、遅い CPU（クラウドの2コア）で足りずに、全件の中で1回だけ落ちる揺れを作る（P-046・P-054）。
//   いまある約220か所を一度に替えるのは重いので、①これ以上増やさない ②替えたら一覧の数を下げる、で縮めていく。
// ★ 一覧：tools/tests/wait-budget.json（ファイル → いまの数）。一覧に無いファイルは 0 とみなす（新しいファイルにいきなり書かせない）。
// ★ 数えるのは呼び出しの所（`.waitForTimeout(`）だけ。コメントの中の言及は数えない（数えると、説明を書くたびに落ちる）。
// ★ 使い方：
//   node tools/tests/wait-budget.js           … いまの数と一覧の差を表示する（差があれば終了コード1）
//   node tools/tests/wait-budget.js --write   … 一覧を、いまの数で書き直す（替えて減らしたとき。増やすときも同じ手順だが、理由をその行のコメントに書くこと）
//   検査の本体は current/wait-budget.spec.js（npm test の中で走る）
// 外部の依存は無い（node の標準だけ）。
const fs = require("fs");
const path = require("path");

const ROOT = __dirname; // tools/tests
const LIST = path.join(ROOT, "wait-budget.json");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "fixtures") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".js")) out.push(p);
  }
  return out;
}

// コメント（/* … */ と行の // 以降）を外してから数える
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "$1")).join("\n");
}

function countCalls(src) {
  return (stripComments(src).match(/\.waitForTimeout\s*\(/g) || []).length;
}

function current() {
  const r = {};
  for (const f of walk(ROOT).sort()) {
    const n = countCalls(fs.readFileSync(f, "utf8"));
    if (n > 0) r[path.relative(ROOT, f).split(path.sep).join("/")] = n;
  }
  return r;
}

function listed() {
  return JSON.parse(fs.readFileSync(LIST, "utf8"));
}

// 差の一覧：{ file, now, listed }。一覧より増えた・減った・一覧に無いファイル
function diff() {
  const now = current();
  const lst = listed();
  const files = [...new Set([...Object.keys(now), ...Object.keys(lst)])].sort();
  return files.map((file) => ({ file, now: now[file] ?? 0, listed: lst[file] ?? 0 })).filter((d) => d.now !== d.listed);
}

module.exports = { current, listed, diff, countCalls, LIST };

if (require.main === module) {
  if (process.argv.includes("--write")) {
    const now = current();
    fs.writeFileSync(LIST, JSON.stringify(now, null, 2) + "\n");
    console.log(`一覧を書き直した：${Object.keys(now).length} ファイル／合計 ${Object.values(now).reduce((a, b) => a + b, 0)} か所`);
  } else {
    const d = diff();
    if (d.length === 0) { console.log("固定の時間待ちの数は一覧のとおり"); process.exit(0); }
    for (const x of d) console.log(`${x.file}：いま ${x.now}／一覧 ${x.listed}`);
    process.exit(1);
  }
}
