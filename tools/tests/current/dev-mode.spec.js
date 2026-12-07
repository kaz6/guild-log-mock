// Mock の道具は既定では出さない。?dev=1 のときだけ出す（EX-158：外部のテスターに渡す版）。
const { test, expect } = require("@playwright/test");
const { PLAIN_URL, URL: DEV_URL, REPO, interview, skipTitle } = require("../helpers/app");
const http = require("http");
const fs = require("fs");
const nodePath = require("path");

async function open(page, url) {
  await skipTitle(page); // タイトル画面は飛ばす（P-042）
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
  await page.goto(url);
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
  await page.goto(url);
  await page.waitForTimeout(400);
  return errors;
}

const ROUTES = ["home", "quests", "adventurers", "observations", "ecology"];
// 画面に出ている「Mock」の語と、検証用の道具の文言
const DEV_WORDS = /Mock|🔧|時間加速|特殊裁定|3600倍|60倍|検証/;

test.describe("Mock の道具を隠す（EX-158）", () => {
  test("既定（?dev なし）：どの画面にも Mock の道具が出ない。タイトルも素のまま", async ({ page }) => {
    const errors = await open(page, PLAIN_URL);
    expect(await page.evaluate(() => document.body.innerText), "面接の画面").not.toMatch(DEV_WORDS);
    await interview(page);
    for (const r of ROUTES) {
      await page.evaluate((route) => setRoute(route), r);
      await page.waitForTimeout(250);
      const text = await page.evaluate(() => document.body.innerText);
      expect(text, `${r}：検証用の語が画面に出ている`).not.toMatch(DEV_WORDS);
      expect(await page.locator(".mock-time-bar").count(), `${r}：切り替えの帯`).toBe(0);
    }
    expect(await page.title()).toBe("遠征ギルドログ");
    // 2026-12-05・P-038：Mock初期化・版は画面左上の帯から ?dev=1 のホームの下の道具の並びへ移した。?dev なしでは並びごと無い
    await page.evaluate(() => setRoute("home"));
    await expect(page.locator("#resetButton")).toHaveCount(0);
    await expect(page.locator("[data-room-dev-reset-mock], [data-room-dev-version], .room-dev")).toHaveCount(0);
    await expect(page.locator("[data-dev-only]:visible")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("保存に加速が残っていても、?dev なしでは等倍で動く（隠すだけでなく効かせない）", async ({ page }) => {
    await open(page, DEV_URL);
    await interview(page);
    await page.evaluate(() => { setDemoSpeed(3600); });
    expect(await page.evaluate(() => getDemoSpeed())).toBe(3600);
    await page.goto(PLAIN_URL);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => state.demoSpeed), "保存には残っている").toBe(3600);
    expect(await page.evaluate(() => getDemoSpeed()), "?dev なしでは等倍").toBe(1);
    await page.evaluate(() => setRoute("quests"));
    await page.waitForTimeout(250);
    expect(await page.locator(".mock-time-bar").count()).toBe(0);
  });

  test("?dev=1：今までどおり道具が出る（時間加速・時間帯・天候・特殊裁定・Mock初期化・版）。Mock初期化と版はホームの下の道具の並びの最後の1行（P-038）", async ({ page }) => {
    const errors = await open(page, DEV_URL);
    await interview(page);
    // ホームの下の道具の並び：最後の1行に Mock初期化（左）と 版（右の端）
    await expect(page.locator("[data-room-dev-reset-mock]")).toBeVisible();
    await expect(page.locator("[data-room-dev-reset-mock]")).toHaveText("Mock初期化");
    const foot = await page.evaluate(() => {
      const row = document.querySelector(".room-dev-foot");
      const btn = row.querySelector("[data-room-dev-reset-mock]").getBoundingClientRect();
      const ver = row.querySelector("[data-room-dev-version]");
      const dev = [...document.querySelectorAll(".room-dev > *")];
      return { last: dev[dev.length - 1] === row, verText: ver.textContent, verRight: ver.getBoundingClientRect().right, btnLeft: btn.left, rowRight: row.getBoundingClientRect().right };
    });
    expect(foot.last, "道具の並びの最後の1行").toBe(true);
    expect(foot.btnLeft).toBeLessThan(foot.verRight);
    // 版：HTTP で配ったときだけ <html data-asset-version> から「版 ＜12文字＞」（file:// では版が取れず空）
    expect(foot.verText).toBe("");
    await page.evaluate(() => { document.documentElement.setAttribute("data-asset-version", "abc123def456"); });
    expect(await page.evaluate(() => assetVersionText())).toBe("版 abc123def456");
    // Mock初期化：確認のあと保存が消えて面接に戻る
    page.once("dialog", (d) => d.dismiss());
    await page.locator("[data-room-dev-reset-mock]").click();
    expect(await page.evaluate(() => state.player?.interviewDone === true), "やめるなら消えない").toBe(true);
    page.once("dialog", (d) => d.accept());
    await page.locator("[data-room-dev-reset-mock]").click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => state.player?.interviewDone === true)).toBe(false);
    await interview(page);
    await page.evaluate(() => setRoute("quests"));
    await page.waitForTimeout(250);
    const text = await page.evaluate(() => document.body.innerText);
    for (const w of ["時間加速", "特殊裁定", "時間帯", "天候", "3600倍"]) expect(text, w).toContain(w);
    expect(await page.locator(".mock-time-bar").count()).toBe(4);
    expect(await page.title()).toContain("Mock");
    expect(errors).toEqual([]);
  });
  test("HTTP で配ると、?dev=1 のホームの下の道具の並びの端に「版 ＜12文字＞」が出る。?dev なしでは出ない（P-038）", async ({ page }) => {
    // 配信元が返す検証子（ETag）の末尾12文字が版になる（index.html の読み込み側。GitHub Pages と同じ形を、手元の小さなサーバで作る）
    const server = http.createServer((req, res) => {
      const file = nodePath.join(REPO, decodeURIComponent(req.url.split("?")[0]).replace(/^\/$/, "/index.html"));
      if (!file.startsWith(REPO) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" }[nodePath.extname(file)] ?? "application/octet-stream";
      res.writeHead(200, { "Content-Type": type, ETag: `"deadbeef${nodePath.basename(file).length}0123456789ab"` });
      res.end(req.method === "HEAD" ? undefined : fs.readFileSync(file));
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      const base = `http://127.0.0.1:${server.address().port}/index.html`;
      const missing = [];
      page.on("response", (r) => { if (r.status() === 404) missing.push(new URL(r.url()).pathname); });
      const errors = await open(page, `${base}?dev=1`);
      await interview(page);
      const ver = await page.locator("[data-room-dev-version]").textContent();
      expect(ver).toMatch(/^版 [A-Za-z0-9]{12}$/);
      expect(await page.evaluate(() => document.documentElement.getAttribute("data-asset-version"))).toHaveLength(12);
      expect(await page.evaluate(() => document.body.innerText)).not.toContain("今回の検証");
      expect(missing.filter((p) => p !== "/favicon.ico"), "見つからない読み込みは favicon だけ").toEqual([]);
      expect(errors.filter((x) => !/favicon|404/.test(x))).toEqual([]);
      // ?dev なし：道具の並びごと出ない
      await page.goto(base);
      await page.waitForTimeout(400);
      await expect(page.locator("[data-room-dev-version], .room-dev")).toHaveCount(0);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
