// Service Worker の版の上げ忘れを見張る・trial/ を作り直したとき Service Worker を登録しない（2026-12-09・P-047）。
//
// ★ ①assets/web/ の全ファイルの指紋（tools/sw-fingerprint.js）が sw.js の ASSET_FINGERPRINT と合っている。
//   合わないとき＝絵を変えたのに SW_VERSION と指紋を直していない。sw.js は絵を端末のキャッシュから先に出す（cache-first）ので、
//   版を上げ忘れると端末は古い絵を出し続ける。
// ★ ②指紋が、絵を1枚変える・足す・消す・名前を変えるのどれでも変わる（試験の中で assets/web の写しをわざと変えて確かめる）。
// ★ ③scripts/make-trial.js で作り直した trial/ は Service Worker を登録しない（sw.js が trial/ の中にあっても。比べる相手として、
//   同じ中身を trial/ ではない名前で置くと登録されることも見る＝「登録しない」が sw.js の不在のせいではないことの確かめ）。
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect } = require("@playwright/test");
const { REPO } = require("../helpers/app");
const { fingerprint, readRecorded, WEB_DIR, SW_PATH } = require("../../sw-fingerprint");

test.describe("絵の指紋（P-047）", () => {
  test("assets/web の指紋が sw.js の ASSET_FINGERPRINT と合っている（絵を変えたら SW_VERSION を上げ、指紋を書き直す）", () => {
    const recorded = readRecorded(fs.readFileSync(SW_PATH, "utf8"));
    expect(recorded, 'sw.js に `const ASSET_FINGERPRINT = "…";` の行がある').not.toBeNull();
    expect(
      fingerprint(WEB_DIR),
      "assets/web の絵が変わっている。絵を変えたら ① sw.js の SW_VERSION を上げる ② `node tools/sw-fingerprint.js --write` で指紋を書き直す（上げないと端末は古い絵を出し続ける）"
    ).toBe(recorded);
  });

  test("指紋は、絵を1枚変える・足す・消す・名前を変える、のどれでも変わる（元に戻せば戻る）", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-web-"));
    try {
      const copy = path.join(tmp, "web");
      fs.cpSync(WEB_DIR, copy, { recursive: true });
      const base = fingerprint(copy);
      expect(base, "写しは元と同じ指紋").toBe(fingerprint(WEB_DIR));
      const files = [];
      const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
      walk(copy);
      files.sort();
      const target = files[0];
      const original = fs.readFileSync(target);

      // 1枚の中身を1バイトだけ変える
      const changed = Buffer.from(original);
      changed[changed.length - 1] ^= 0x01;
      fs.writeFileSync(target, changed);
      expect(fingerprint(copy), "中身を1バイト変えた").not.toBe(base);
      fs.writeFileSync(target, original);
      expect(fingerprint(copy), "元に戻した").toBe(base);

      // 足す
      const extra = path.join(copy, "extra.webp");
      fs.writeFileSync(extra, original);
      expect(fingerprint(copy), "1枚足した").not.toBe(base);
      fs.rmSync(extra);
      expect(fingerprint(copy), "足した分を消した").toBe(base);

      // 消す
      fs.rmSync(target);
      expect(fingerprint(copy), "1枚消した").not.toBe(base);
      fs.writeFileSync(target, original);

      // 同じ中身のまま名前を変える
      const renamed = path.join(path.dirname(target), "renamed-" + path.basename(target));
      fs.renameSync(target, renamed);
      expect(fingerprint(copy), "名前だけ変えた").not.toBe(base);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  test("指紋の道具：合っていれば終了コード0（比べるだけ。sw.js は書き換えない）", () => {
    const before = fs.readFileSync(SW_PATH, "utf8");
    const out = execFileSync("node", ["tools/sw-fingerprint.js"], { cwd: REPO }).toString();
    expect(out).toContain("一致しています");
    expect(fs.readFileSync(SW_PATH, "utf8")).toBe(before);
  });
});

// ── trial/ を作り直したとき、Service Worker を登録しない ──
const MOUNT = "/guild-log-mock/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webmanifest": "application/manifest+json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".txt": "text/plain; charset=utf-8" };

// root の下を /guild-log-mock/ として配る簡単な静的サーバ（GitHub Pages に似せる）。HEAD も応える（index.html の読み込みが HEAD で版を取るため）
function serve(root) {
  const s = { hits: [], server: null, base: "" };
  s.server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const rel = u.pathname.startsWith(MOUNT) ? decodeURIComponent(u.pathname.slice(MOUNT.length)) : null;
    const file = rel === null ? null : path.resolve(root, rel || "index.html");
    s.hits.push(`${req.method} ${rel}`);
    if (!file || !file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : fs.readFileSync(file));
  });
  return new Promise((resolve) => s.server.listen(0, "127.0.0.1", () => { s.base = `http://127.0.0.1:${s.server.address().port}${MOUNT}`; resolve(s); }));
}

async function openAndSettle(page, url) {
  await page.addInitScript(() => { window.__skipTitle = true; });
  await page.goto(url);
  // 登録は読み込みのあとの setTimeout(0)（絵の先読みと同じ場所）。先読みが始まったら、登録を試みる所は通り過ぎている
  await page.waitForFunction(() => typeof artPreload !== "undefined" && artPreload.started, null, { timeout: 30000 });
}
const regCount = (page) => page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length));

test.describe("trial/ の作り直しと Service Worker（P-047）", () => {
  test("make-trial で作り直した trial/ は、sw.js が中にあっても登録しない（同じ中身を別の名前で置くと登録される）", async ({ page }) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-trial-sw-"));
    const root = path.join(tmp, "site");
    let s;
    try {
      const trial = path.join(root, "trial");
      fs.mkdirSync(root, { recursive: true });
      execFileSync("node", ["scripts/make-trial.js", "--out", trial], { cwd: REPO });
      // 登録しないのが「sw.js が無いから」ではないことを見るため、sw.js を trial/ の中に置く（登録できる状態にしておく）
      fs.copyFileSync(path.join(REPO, "sw.js"), path.join(trial, "sw.js"));
      // 比べる相手：同じ中身を trial/ ではない名前で置く（こちらは登録される）
      fs.cpSync(trial, path.join(root, "copy"), { recursive: true });
      s = await serve(root);

      // 比べる相手が登録される＝この試験は「登録できる条件」で見ている
      await openAndSettle(page, s.base + "copy/index.html");
      await expect.poll(() => regCount(page), { timeout: 15000, message: "trial/ ではない名前では登録される（試験の前提）" }).toBe(1);
      expect(s.hits.some((h) => h === "GET copy/sw.js"), "比べる相手は sw.js を取りにいく").toBe(true);

      // 本題：作り直した trial/ は登録しない
      s.hits.length = 0;
      const errors = [];
      page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
      await openAndSettle(page, s.base + "trial/index.html");
      await page.waitForTimeout(1500); // 「しない」を見るので、登録を試みるなら済む時間は待つ
      const scopes = await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((rs) => rs.map((r) => r.scope)));
      expect(scopes.filter((u) => u.includes("/trial/")), "trial/ の scope に登録が無い").toEqual([]);
      expect(scopes.length, "登録は比べる相手の1つだけ").toBe(1);
      expect(s.hits.filter((h) => /sw\.js/.test(h)), "trial/ の読み込みで sw.js を取りにいかない").toEqual([]);
      expect(errors, errors.join("\n")).toEqual([]);
    } finally {
      if (s) s.server.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
