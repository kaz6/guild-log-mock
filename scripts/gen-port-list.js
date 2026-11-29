#!/usr/bin/env node
// Unity 移植の一覧を、印から生成する（2026-11-29・P-026）。
//
// なぜこれがあるか：「本実装で作る」ものを手で一覧にすると、書き忘れと古さが必ず出る。
// 印を本文に付けておけば、一覧は拾うだけで作れる（gen-quest-table.js と同じ考え方）。
//   印なし      ＝体験版で作る
//   【体験版のみ】＝体験版にだけある制限。本実装で外す（既存・2026-10-14）
//   【本実装で】  ＝Unity への移植で作る
//
// 使い方：
//   node scripts/gen-port-list.js                → docs/UNITY_PORT_LIST.md を書き出す（生成物）
//   node scripts/gen-port-list.js --candidates   → 上に加えて、過去の分の候補の表
//                                                   docs/archive/port-candidates-<今日>.md を書き出す
//   node scripts/gen-port-list.js --sample <file> → <file> だけを読み、表を標準出力に出す（何も書かない。試験用）
//
// 拾う場所：docs/DECISION_LOG.md・docs/CURRENT_SPEC.md・コード（*.js）。
//   コードは tools/・node_modules・.git を除く。
//   ★ 仮決め：trial/ も除く（体験版のコピー。app.js などの複製なので、入れると同じ行が二重に出る）。
//   ★ 仮決め：このスクリプト自身も除く（印の語を説明に書いているため、自分を拾ってしまう）。
// 括弧のゆれ：【印】・【**印**】（太字）・[印] を同じものとして拾う。
//
// ★ 候補の表は「振り分けしない」。作者が決める（このスクリプトは語を含む行を機械で拾うだけ）。
// ★ 外部依存ゼロ（scripts/ の決まり。EX-086）。

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");

// ── 印 ────────────────────────────────────────────────────────────────
// 括弧の直後に ** が付いてもよい（CURRENT_SPEC は【**体験版のみ**】と太字で書いている）。
const MARKS = [
  { key: "本実装で", re: /[【\[]\**\s*本実装で/ },
  { key: "体験版のみ", re: /[【\[]\**\s*体験版のみ/ }
];

// 過去の分の候補を拾う語
const CANDIDATE_WORDS = ["本編", "製品版", "本実装", "Unity", "体験版では", "体験版に入れない"];

// ── 読み込み ─────────────────────────────────────────────────────────
const SKIP_DIRS = new Set(["node_modules", ".git", "tools", "trial"]);
const SELF = path.join("scripts", "gen-port-list.js");

function listJsFiles(dir, out = []) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((ent) => {
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) listJsFiles(path.join(dir, ent.name), out);
      return;
    }
    if (!ent.name.endsWith(".js")) return;
    const rel = path.relative(root, path.join(dir, ent.name));
    if (rel === SELF) return;
    out.push(rel);
  });
  return out;
}

// 行ごとに { file, line, text, heading } を作る。見出しは md だけ。
// ★ 節（`#`・`##`＝DECISION_LOG なら「## 日付: 決めたこと」の1件）を主にして、その中の小見出し
//   （`###` 以下＝「理由」「却下した案」など）は「／」で添える。小見出しだけを出すと、
//   どの決定の行か分からない（P-026 の相談役の指摘）。
function readLines(file) {
  const abs = path.isAbsolute(file) ? file : path.join(root, file);
  const rel = path.isAbsolute(file) ? path.basename(file) : file;
  const isMd = rel.endsWith(".md");
  let section = "";
  let sub = "";
  let inFence = false;
  return fs.readFileSync(abs, "utf8").split("\n").map((text, i) => {
    if (isMd) {
      if (/^```/.test(text)) inFence = !inFence;
      else if (!inFence) {
        const h = text.match(/^(#{1,6}) +(.+?)\s*$/);
        if (h) {
          if (h[1].length <= 2) { section = `${h[1]} ${h[2]}`; sub = ""; }
          else sub = `${h[1]} ${h[2]}`;
        }
      }
    }
    return { file: rel, line: i + 1, text, heading: sub ? `${section} ／ ${sub}` : section, fenced: inFence };
  });
}

// ── 表 ───────────────────────────────────────────────────────────────
function cell(s) {
  return String(s).replace(/\|/g, "\\|").replace(/\r/g, "").trim();
}

function whereOf(row) {
  const loc = `${row.file}:${row.line}`;
  return row.heading ? `${loc}（${cell(row.heading)}）` : loc;
}

function markTable(title, rows) {
  const lines = [];
  lines.push(`## ${title}（${rows.length}件）`);
  lines.push("");
  if (rows.length === 0) {
    lines.push("（該当なし）");
    lines.push("");
    return lines;
  }
  lines.push("| 印 | 中身（その行の文） | どこにあるか |");
  lines.push("| --- | --- | --- |");
  rows.forEach((row) => lines.push(`| ${cell(row.mark)} | ${cell(row.text)} | ${whereOf(row)} |`));
  lines.push("");
  return lines;
}

function stamp() {
  // 実行する端末の時刻ではなく、作者の時刻（JST）で出す
  // ★ 書式文字列に頼らず、部品から組む（ICU の版で区切りが変わっても、ファイル名の日付が壊れないように）
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tokyo", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function today() {
  return stamp().slice(0, 10);
}

// ── 拾う ─────────────────────────────────────────────────────────────
function collectMarks(rows) {
  const picked = [];
  rows.forEach((row) => {
    MARKS.forEach((m) => {
      if (m.re.test(row.text)) picked.push({ ...row, mark: `【${m.key}】` });
    });
  });
  return picked;
}

function renderList(rows, notes) {
  const out = [];
  out.push(`> 生成日時: ${stamp()}`);
  out.push("> **これは生成物であって正本ではない。正は DECISION_LOG・CURRENT_SPEC・コードに付いた印。** 内容が古いと思ったら手で直さず、`node scripts/gen-port-list.js` で生成し直すこと。");
  out.push("");
  notes.forEach((n) => out.push(n));
  if (notes.length) out.push("");
  const honjitsu = rows.filter((r) => r.mark === "【本実装で】");
  const trial = rows.filter((r) => r.mark === "【体験版のみ】");
  // ★ 両方の印を含む行は、両方の表に1件ずつ出る。「行」の数は重ねずに数える
  const lineCount = new Set(rows.map((r) => `${r.file}:${r.line}`)).size;
  out.push(`印の付いた行は全 ${lineCount} 行（【本実装で】${honjitsu.length}件・【体験版のみ】${trial.length}件。両方の印を含む行は両方の表に出るので、件数の合計は行数と一致しないことがある）。印なし＝体験版で作る。`);
  out.push("");
  out.push(...markTable("【本実装で】＝Unity への移植で作る", honjitsu));
  out.push(...markTable("【体験版のみ】＝体験版にだけある制限（本実装で外す）", trial));
  return out.join("\n") + "\n";
}

function lastDecisionHeading(rows) {
  const heads = rows.filter((r) => /^## /.test(r.text) && !r.fenced);
  return heads.length ? heads[heads.length - 1].text.replace(/^## /, "").trim() : "（見出しが無い）";
}

// ── 候補（過去の分）─────────────────────────────────────────────────
function collectCandidates(rows) {
  const picked = [];
  rows.forEach((row) => {
    const words = CANDIDATE_WORDS.filter((w) => row.text.includes(w));
    if (words.length === 0) return;
    // 見出し行そのものは、見出しの列に自分を出す
    picked.push({ ...row, words, heading: row.heading || "" });
  });
  return picked;
}

function renderCandidates(picked) {
  const out = [];
  out.push(`> 生成日時: ${stamp()}`);
  out.push("> **これは生成物であって正本ではない。** `scripts/gen-port-list.js --candidates` が、DECISION_LOG と CURRENT_SPEC から語を含む行を機械で拾っただけ。**振り分けはしていない（作者が決める）。** 印の付いた行（【本実装で】【体験版のみ】）も、語を含めば拾う。");
  out.push("");
  const perWord = CANDIDATE_WORDS.map((w) => `${w}＝${picked.filter((r) => r.words.includes(w)).length}`);
  out.push(`全 ${picked.length} 行（行ごとに1回数える。語ごとの行数：${perWord.join("・")}）`);
  out.push("");
  out.push("| 拾った語 | 行の文 | 節の見出し |");
  out.push("| --- | --- | --- |");
  picked.forEach((r) => {
    out.push(`| ${r.words.join("・")} | ${cell(r.text)} | ${r.file}:${r.line}（${cell(r.heading || "見出しより前")}） |`);
  });
  return { text: out.join("\n") + "\n", perWord };
}

// ── main ─────────────────────────────────────────────────────────────
function main() {
  const args = process.argv.slice(2);

  const sampleIdx = args.indexOf("--sample");
  if (sampleIdx >= 0) {
    const file = args[sampleIdx + 1];
    if (!file) throw new Error("--sample にはファイルを渡す");
    process.stdout.write(renderList(collectMarks(readLines(file)), []));
    return;
  }

  const decision = readLines("docs/DECISION_LOG.md");
  const spec = readLines("docs/CURRENT_SPEC.md");
  const code = listJsFiles(root).sort().flatMap((f) => readLines(f));

  const marks = [...collectMarks(decision), ...collectMarks(spec), ...collectMarks(code)];
  const notes = [
    `repo の docs/DECISION_LOG.md（Notion の正本の写し）の最後の見出し：${lastDecisionHeading(decision)}。★ 写しが遅れていると、それより新しい節の印はここに出ない`
  ];
  fs.writeFileSync(path.join(root, "docs", "UNITY_PORT_LIST.md"), renderList(marks, notes));
  const hon = marks.filter((r) => r.mark === "【本実装で】").length;
  const tri = marks.filter((r) => r.mark === "【体験版のみ】").length;
  const lines = new Set(marks.map((r) => `${r.file}:${r.line}`)).size;
  console.log(`docs/UNITY_PORT_LIST.md を書き出した：【本実装で】${hon}件・【体験版のみ】${tri}件（${lines}行）。DECISION_LOG の写しの最後の見出し：${lastDecisionHeading(decision)}`);

  if (args.includes("--candidates")) {
    const picked = collectCandidates([...decision, ...spec]);
    const { text, perWord } = renderCandidates(picked);
    const dest = path.join(root, "docs", "archive", `port-candidates-${today()}.md`);
    fs.writeFileSync(dest, text);
    console.log(`${path.relative(root, dest)} を書き出した：${picked.length}行（語ごと：${perWord.join("・")}）`);
  }
}

main();
