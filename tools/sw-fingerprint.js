#!/usr/bin/env node
// assets/web/ の全ファイルの「指紋」（中身のハッシュをまとめた1つの値）を数えて、sw.js に書いてある値と比べる／書き直す（2026-12-09・P-047）。
//
//   node tools/sw-fingerprint.js          今の指紋と sw.js の値を比べる（食い違えば終了コード1）
//   node tools/sw-fingerprint.js --write  sw.js の ASSET_FINGERPRINT の行を、今の指紋に書き直す
//
// ★ 何のためか：sw.js は assets/web/ の絵を「端末のキャッシュから先に出す」（cache-first）ので、絵を変えたのに
//   SW_VERSION を上げ忘れると、端末は古い絵を出し続ける。上げ忘れを人の記憶に頼らず、試験（sw-fingerprint.spec.js）で見張る。
//   ★ 絵を変えたら：① sw.js の SW_VERSION を上げる ② このスクリプトを --write で回す（指紋を書き直す）。
//   ★ 指紋の中身：assets/web/ の全ファイルを相対パス（/ 区切り）の順に並べ、「パス＋中身の sha256」を連ねたものの sha256 の先頭16桁。
//     中身を変える・足す・消す・名前を変える、のどれでも変わる。
// ★ 外部依存ゼロ（Node の組み込みだけ）。試験からは require で使う（fingerprint / readRecorded）。
"use strict";
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const WEB_DIR = path.join(ROOT, "assets", "web");
const SW_PATH = path.join(ROOT, "sw.js");
const LINE_RE = /^const ASSET_FINGERPRINT = "([0-9a-f]*)";$/m;

function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(full, base));
    else out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out;
}

// dir の下の全ファイルの指紋（16桁）
function fingerprint(dir = WEB_DIR) {
  const all = crypto.createHash("sha256");
  for (const rel of listFiles(dir).sort()) {
    const h = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, ...rel.split("/")))).digest("hex");
    all.update(`${rel}\t${h}\n`);
  }
  return all.digest("hex").slice(0, 16);
}

// sw.js の文字列に書いてある指紋。無ければ null
function readRecorded(swText) {
  const m = LINE_RE.exec(swText);
  return m ? m[1] : null;
}

module.exports = { fingerprint, readRecorded, listFiles, WEB_DIR, SW_PATH };

if (require.main === module) {
  const now = fingerprint();
  const text = fs.readFileSync(SW_PATH, "utf8");
  const recorded = readRecorded(text);
  if (recorded === null) { console.error('sw.js に `const ASSET_FINGERPRINT = "…";` の行がありません'); process.exit(2); }
  if (process.argv.includes("--write")) {
    if (recorded === now) { console.log(`指紋は書き直し済みです（${now}）`); process.exit(0); }
    fs.writeFileSync(SW_PATH, text.replace(LINE_RE, `const ASSET_FINGERPRINT = "${now}";`));
    console.log(`sw.js の ASSET_FINGERPRINT を書き直しました: ${recorded} → ${now}`);
    console.log("★ SW_VERSION は上がっていますか？ 絵を変えたのに版を上げないと、端末は古い絵を出し続けます。");
    process.exit(0);
  }
  console.log(`assets/web の指紋 ${now}／sw.js の値 ${recorded}`);
  if (recorded !== now) { console.error("食い違っています。絵を変えたなら SW_VERSION を上げ、`node tools/sw-fingerprint.js --write` で指紋を書き直す"); process.exit(1); }
  console.log("一致しています");
}
