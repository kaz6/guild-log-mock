// 「ホーム画面に置く」と Service Worker（2026-12-08・P-043）。★ 名前・アイコン・文言はすべて仮。
//   ここで見るのは機械で見られるもの：①manifest とアイコンの形／②Service Worker が登録され、絵は端末から先に出る・index.html などは通信が先・
//   版を変えると古いキャッシュが消える・trial/ は素通し・外せる（KILL_SWITCH・?sw=off）／③タイトルのボタンの出し分け。
//   ★ 実機（Android・iPhone）でホーム画面に置けるか・アイコンから開けるかは機械では見られない＝報告の「作者が見るもの」。
//   ★ Service Worker は file:// では動かないので、②は試験の中で http のサーバを立てる（GitHub Pages と同じく /guild-log-mock/ の下に置く）。
//     ふだんの試験（file://）は、Service Worker に一切触れない。
const fs = require("fs");
const http = require("http");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { REPO, PLAIN_URL } = require("../helpers/app");

const MOUNT = "/guild-log-mock/";
// ★ 版を置き換える試験は、sw.js の今の SW_VERSION の行を読んで使う（版を上げても、置き換えが空振りして試験が落ちないように。2026-12-09・P-047）
const SW_VERSION_LINE = fs.readFileSync(path.join(REPO, "sw.js"), "utf8").match(/^const SW_VERSION = "[^"]*"/m)[0];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webmanifest": "application/manifest+json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".json": "application/json" };

// GitHub Pages に似せた静的サーバ。★ assets/web は HTTP キャッシュさせない（ゼロ回なら Service Worker のキャッシュだけが理由と言える）。それ以外は max-age=600（本番と同じ）。
function startServer() {
  const s = { down: false, hits: [], replace: [], delay: {}, override: {}, assetCacheControl: "no-store", server: null, base: "" };
  s.server = http.createServer((req, res) => {
    if (s.down) { req.socket.destroy(); return; }
    const u = new URL(req.url, "http://x");
    if (!u.pathname.startsWith(MOUNT)) { res.writeHead(404); res.end(); return; }
    let rel = decodeURIComponent(u.pathname.slice(MOUNT.length)) || "index.html";
    const file = path.resolve(REPO, rel);
    if (!file.startsWith(REPO + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { s.hits.push(`${req.method} ${rel} 404`); res.writeHead(404); res.end(); return; }
    s.hits.push(`${req.method} ${rel}`);
    if (s.delay[rel]) { setTimeout(() => respond(req, res, rel, file, s), s.delay[rel]); return; }
    respond(req, res, rel, file, s);
  });
  return new Promise((resolve) => s.server.listen(0, "127.0.0.1", () => { s.base = `http://127.0.0.1:${s.server.address().port}${MOUNT}`; resolve(s); }));
}
function respond(req, res, rel, file, s) {
  let body = s.override[rel] || fs.readFileSync(file);
  if (rel === "sw.js" || rel === "index.html") {
    let text = body.toString("utf8");
    for (const [from, to] of s.replace) if (text.includes(from)) text = text.split(from).join(to);
    body = Buffer.from(text, "utf8");
  }
  const etag = `"${body.length.toString(16)}-${require("crypto").createHash("md5").update(body).digest("hex").slice(0, 8)}"`;
  const headers = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", ETag: etag, "Cache-Control": rel.startsWith("assets/web/") ? s.assetCacheControl : "max-age=600" };
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers); res.end(); return; }
  res.writeHead(200, headers);
  res.end(req.method === "HEAD" ? undefined : body);
}
const getHits = (s, re) => s.hits.filter((h) => re.test(h));

function pngSize(file) {
  const b = fs.readFileSync(file);
  expect(b.slice(1, 4).toString(), `${file} は PNG`).toBe("PNG");
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

async function openOnServer(page, s, query = "") {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
  await page.addInitScript(() => { window.__skipTitle = true; }); // タイトルは飛ばす（ここで見たいのは Service Worker）
  await page.goto(s.base + query);
  return errors;
}
// 先読みが終わり、Service Worker が受け持ちはじめ、先読みの一覧とページ・js・css が全部キャッシュに入るまで待つ
//   ★ waitForFunction に async 関数を渡すと、返った Promise が真と扱われて即座に通る（覚え終わる前に先へ進む）。expect.poll で真偽を取る。
async function waitCached(page) {
  await page.waitForFunction(() => typeof artPreload !== "undefined" && artPreload.started && artPreload.queue.length === 0 && artPreload.active === 0, null, { timeout: 30000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
  await expect.poll(() => page.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith("guild-log-"));
    if (names.length !== 1) return "キャッシュが " + names.length + " 個";
    const have = new Set((await (await caches.open(names[0])).keys()).map((k) => k.url));
    const missing = artPreload.urls.map((u) => new URL(u, location.href).href).filter((u) => !have.has(u));
    const shell = have.has(location.href.split("#")[0]) && [...have].some((u) => /\/app\.js(\?|$)/.test(u)) && [...have].some((u) => /\/style\.css(\?|$)/.test(u)); // 開いたページ・js・css も覚えた
    return missing.length === 0 && shell ? "ok" : `未 ${missing.length} 枚／ページ・js・css ${shell ? "ok" : "未"}`;
  }), { timeout: 30000, message: "覚え終わるまで" }).toBe("ok");
}
const swInfo = (page) => page.evaluate(async () => ({
  regs: (await navigator.serviceWorker.getRegistrations()).length,
  caches: (await caches.keys()).sort()
}));

test.describe("manifest とアイコン（P-043）", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, "manifest.webmanifest"), "utf8"));

  test("manifest：名前・standalone・相対パス・アイコン（192・512・丸く切る形）", async () => {
    expect(manifest.name).toBe("西端ギルド記録員■■■■著：地域の生態とその果てについて");
    expect(manifest.short_name).toBe("西端ギルド");
    expect(manifest.display).toBe("standalone");
    // 相対パス（GitHub Pages の /guild-log-mock/ の下で動く。先頭が / の絶対パスにしない）
    for (const k of ["start_url", "scope", "id"]) expect(manifest[k], k).toMatch(/^\.\//);
    for (const icon of manifest.icons) expect(icon.src, icon.src).not.toMatch(/^(\/|https?:)/);
    const by = (size, purpose) => manifest.icons.find((i) => i.sizes === `${size}x${size}` && i.purpose === purpose);
    expect(by(192, "any")).toBeTruthy();
    expect(by(512, "any")).toBeTruthy();
    expect(by(512, "maskable")).toBeTruthy();
    for (const icon of manifest.icons) {
      const f = path.join(REPO, icon.src);
      expect(fs.existsSync(f), icon.src).toBe(true);
      const side = Number(icon.sizes.split("x")[0]);
      expect(pngSize(f), icon.src).toEqual({ w: side, h: side });
    }
    // iPhone 用（180）
    expect(pngSize(path.join(REPO, "assets/app-icons/apple-touch-icon.png"))).toEqual({ w: 180, h: 180 });
  });

  test("index.html から manifest と iPhone 用のアイコンへリンクしている", async () => {
    const html = fs.readFileSync(path.join(REPO, "index.html"), "utf8");
    expect(html).toMatch(/<link rel="manifest" href="manifest\.webmanifest"/);
    expect(html).toMatch(/<link rel="apple-touch-icon" href="assets\/app-icons\/apple-touch-icon\.png"/);
    expect(html).toMatch(/<meta name="apple-mobile-web-app-title" content="西端ギルド"/);
  });

  test("サーバ越しに manifest が読めて、start_url と scope が /guild-log-mock/ の下になる", async ({ page }) => {
    const s = await startServer();
    try {
      await page.goto(s.base);
      const r = await page.evaluate(async () => {
        const href = document.querySelector('link[rel="manifest"]').href;
        const res = await fetch(href);
        const m = await res.json();
        return { href, type: res.headers.get("content-type"), start: new URL(m.start_url, href).pathname, scope: new URL(m.scope, href).pathname, icon: new URL(m.icons[0].src, href).href };
      });
      expect(r.type).toContain("manifest+json");
      expect(r.start).toBe(MOUNT);
      expect(r.scope).toBe(MOUNT);
      expect((await page.request.get(r.icon)).status()).toBe(200);
    } finally { s.server.close(); }
  });
});

test.describe("Service Worker（P-043）", () => {
  test("登録される（スコープは /guild-log-mock/）。絵は2回目から端末から出る（サーバに聞きにいかない）・index.html などは通信が先", async ({ page }) => {
    const s = await startServer();
    try {
      const errors = await openOnServer(page, s);
      await waitCached(page);
      const scope = await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.scope));
      expect(scope).toBe(s.base);

      // 2回目：絵（assets/web）はサーバに1回も聞きにいかない。index.html・js・css は聞きにいく（通信が先）
      s.hits.length = 0;
      await page.goto(s.base);
      await page.waitForFunction(() => typeof artPreload !== "undefined" && artPreload.started && artPreload.queue.length === 0 && artPreload.active === 0, null, { timeout: 30000 });
      await page.waitForTimeout(500);
      expect(getHits(s, /^GET assets\/web\//), "絵はサーバに聞きにいかない").toEqual([]);
      expect(await page.evaluate(() => navigator.serviceWorker.controller !== null), "2回目は Service Worker が受け持っている").toBe(true);
      expect(getHits(s, /^GET app\.js$/).length, "app.js は通信が先").toBeGreaterThan(0);
      expect(getHits(s, /^GET style\.css$/).length, "style.css は通信が先").toBeGreaterThan(0);
      expect(getHits(s, /^GET index\.html$/).length, "index.html は通信が先").toBeGreaterThan(0);
      expect(getHits(s, / 404$/).filter((h) => !/favicon\.ico/.test(h)), "404 は favicon.ico だけ（ファイルが無いだけで無害）").toEqual([]);
      expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
    } finally { s.server.close(); }
  });

  test("index.html が変わったら、max-age が残っていても次に開いたときに届く（更新が届かない事故を防ぐ）", async ({ page }) => {
    const s = await startServer();
    try {
      await openOnServer(page, s);
      await waitCached(page);
      await page.goto(s.base);
      expect(await page.evaluate(() => document.querySelector('meta[name="x-test"]')?.content ?? null)).toBeNull();
      s.replace = [['<meta name="theme-color"', '<meta name="x-test" content="v2" /><meta name="theme-color"']];
      await page.goto(s.base);
      expect(await page.evaluate(() => document.querySelector('meta[name="x-test"]')?.content ?? null)).toBe("v2");
    } finally { s.server.close(); }
  });

  test("電波が無いとき：覚えたもので開ける（確かめた範囲＝開いて画面が組み上がる）", async ({ page }) => {
    const s = await startServer();
    try {
      await openOnServer(page, s);
      await waitCached(page);
      s.down = true; // サーバが応えない
      await page.goto(s.base);
      await page.waitForFunction(() => typeof render === "function" && document.querySelector("#app")?.children.length > 0, null, { timeout: 15000 });
      await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible();
    } finally { s.down = false; s.server.close(); }
  });

  test("版を変えると、古い版のキャッシュが消える（ほかの名前のキャッシュは消さない）", async ({ page }) => {
    const s = await startServer();
    try {
      s.replace = [[SW_VERSION_LINE, 'const SW_VERSION = "test-a"']];
      await openOnServer(page, s);
      await waitCached(page);
      await page.evaluate(() => caches.open("other-app-cache").then((c) => c.put("/x", new Response("x"))));
      expect((await swInfo(page)).caches).toEqual(["guild-log-test-a", "other-app-cache"]);

      s.replace = [[SW_VERSION_LINE, 'const SW_VERSION = "test-b"']];
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      // 古い版は消える。ほかの名前のものは残る（新しい版のキャッシュは、何かを覚えるまで作られない）
      await expect.poll(async () => (await swInfo(page)).caches, { timeout: 15000 }).toEqual(["other-app-cache"]);
      await page.goto(s.base); // 新しい版の Service Worker が受け持ち、新しい版のキャッシュに覚える
      await expect.poll(async () => (await swInfo(page)).caches, { timeout: 15000 }).toEqual(["guild-log-test-b", "other-app-cache"]);
    } finally { s.server.close(); }
  });

  test("絵を差し替えて版を上げたとき、端末の HTTP キャッシュ（max-age）に残った古い絵ではなく、確かめた新しい絵を覚える", async ({ page }) => {
    const s = await startServer();
    try {
      s.assetCacheControl = "max-age=600"; // 本番（GitHub Pages）と同じ。端末の HTTP キャッシュが古い絵を持ちうる
      s.replace = [[SW_VERSION_LINE, 'const SW_VERSION = "test-a"']];
      await openOnServer(page, s);
      await waitCached(page);
      const FILE = "assets/web/portrait/uketsuke-interview-a.webp";
      s.override[FILE] = Buffer.from("NEW-IMAGE-BYTES"); // 絵を差し替えた
      s.replace = [[SW_VERSION_LINE, 'const SW_VERSION = "test-b"']]; // 版を上げた
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      await expect.poll(async () => (await swInfo(page)).caches, { timeout: 15000 }).not.toContain("guild-log-test-a");
      await page.goto(s.base);
      await expect.poll(() => page.evaluate(async (file) => {
        const c = await caches.open("guild-log-test-b");
        const hit = await c.match(new URL(file, location.href).href, { ignoreVary: true });
        return hit ? await hit.text() : "（まだ）";
      }, FILE), { timeout: 15000 }).toBe("NEW-IMAGE-BYTES");
    } finally { s.server.close(); }
  });

  test("trial/ の下は素通し（覚えない）", async ({ page }) => {
    const s = await startServer();
    try {
      await openOnServer(page, s);
      await waitCached(page);
      const status = await page.evaluate(() => fetch("trial/FROZEN.txt").then((r) => r.status));
      expect(status).toBe(200);
      const urls = await page.evaluate(async () => {
        const out = [];
        for (const n of await caches.keys()) for (const k of await (await caches.open(n)).keys()) out.push(k.url);
        return out;
      });
      expect(urls.some((u) => u.includes("/trial/")), "trial/ は覚えない").toBe(false);
      expect(urls.length, "ふだんのものは覚えている").toBeGreaterThan(10);
    } finally { s.server.close(); }
  });

  test("外せる①：KILL_SWITCH を true にして配信すると、端末の Service Worker が自分を外してキャッシュを消す", async ({ page }) => {
    const s = await startServer();
    try {
      await openOnServer(page, s);
      await waitCached(page);
      expect((await swInfo(page)).regs).toBe(1);
      s.replace = [["const KILL_SWITCH = false;", "const KILL_SWITCH = true;"]];
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      await expect.poll(() => swInfo(page), { timeout: 15000 }).toEqual({ regs: 0, caches: [] });
    } finally { s.server.close(); }
  });

  test("外せる②：?sw=off を付けて開くと、その端末の Service Worker とキャッシュが消え、この回は登録しない", async ({ page }) => {
    const s = await startServer();
    try {
      await openOnServer(page, s);
      await waitCached(page);
      await page.goto(s.base + "?sw=off");
      await expect.poll(() => swInfo(page), { timeout: 15000 }).toEqual({ regs: 0, caches: [] });
      await page.waitForTimeout(800);
      expect((await swInfo(page)).regs, "この回は登録しない").toBe(0);
    } finally { s.server.close(); }
  });
});

test.describe("タイトルの「ホーム画面に置く」の出し分け（P-043）", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
  const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1";
  const IPADOS_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";

  async function openTitle(browser, { userAgent, standalone, legacyStandalone, touch } = {}) {
    const context = await browser.newContext(userAgent ? { userAgent } : {});
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
    await page.addInitScript(({ standalone, legacyStandalone, touch }) => {
      if (standalone) {
        const orig = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : orig(q));
      }
      if (legacyStandalone) Object.defineProperty(navigator, "standalone", { get: () => true });
      if (touch) Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
    }, { standalone, legacyStandalone, touch });
    await page.goto(PLAIN_URL + "?title=1");
    await page.waitForTimeout(400);
    return { page, context, errors };
  }
  // ブラウザが送る beforeinstallprompt を模す（prompt の呼ばれた回数を数える）
  const fireInstallPrompt = (page) => page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    event.prompt = () => { window.__promptCalls = (window.__promptCalls || 0) + 1; return Promise.resolve(); };
    event.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  const slotState = (page) => page.evaluate(() => {
    const slot = document.getElementById("titleInstallSlot");
    return { hidden: slot.hidden, empty: slot.childElementCount + slot.textContent.trim().length === 0 };
  });

  test("PC など（どれにも当たらない）：出さない", async ({ browser }) => {
    const { page, context, errors } = await openTitle(browser);
    expect(await slotState(page)).toEqual({ hidden: true, empty: true });
    expect(errors).toEqual([]);
    await context.close();
  });

  test("Android の Chrome など（beforeinstallprompt が来る）：ボタンが出て、押すと案内を1回だけ呼ぶ", async ({ browser }) => {
    const { page, context, errors } = await openTitle(browser);
    expect(await fireInstallPrompt(page), "ブラウザ自前の案内は止める").toBe(true);
    const button = page.locator("#titleInstallSlot .title-install");
    await expect(button).toBeVisible();
    await expect(button).toHaveText("ホーム画面に置く");
    await button.click();
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.__promptCalls)).toBe(1);
    expect(await slotState(page), "案内を呼んだあとはボタンを下げる").toEqual({ hidden: true, empty: true });
    expect(await page.evaluate(() => titleOpen), "タイトルはそのまま").toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  });

  test("iPhone の Safari：ボタンが出て、押すと「共有ボタン → ホーム画面に追加」と「記録は引き継がれません」の手順が出る（もう一度押すと閉じる）", async ({ browser }) => {
    const { page, context, errors } = await openTitle(browser, { userAgent: IPHONE });
    const button = page.locator("#titleInstallSlot .title-install");
    await expect(button).toHaveText("ホーム画面に置く");
    const guide = page.locator("#titleInstallSlot .title-install-guide");
    await expect(guide).toBeHidden();
    await button.click();
    await expect(guide).toBeVisible();
    await expect(guide).toContainText("共有ボタン");
    await expect(guide).toContainText("ホーム画面に追加");
    await expect(guide).toContainText("Safari で遊んだ記録は、ホーム画面から開くと引き継がれません");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await button.click();
    await expect(guide).toBeHidden();
    expect(errors).toEqual([]);
    await context.close();
  });

  test("iPadOS の Safari（デスクトップ表示で Macintosh を名のる・タッチあり）も同じ。タッチの無い Mac の Safari は出さない", async ({ browser }) => {
    const ipad = await openTitle(browser, { userAgent: IPADOS_DESKTOP, touch: true });
    await expect(ipad.page.locator("#titleInstallSlot .title-install")).toBeVisible();
    await ipad.context.close();
    const mac = await openTitle(browser, { userAgent: IPADOS_DESKTOP });
    expect(await slotState(mac.page)).toEqual({ hidden: true, empty: true });
    await mac.context.close();
  });

  test("iPhone の Chrome（CriOS）：出さない（手順が違うので）", async ({ browser }) => {
    const { page, context } = await openTitle(browser, { userAgent: IPHONE_CHROME });
    expect(await slotState(page)).toEqual({ hidden: true, empty: true });
    await context.close();
  });

  test("すでにホーム画面から開いている（standalone）：iPhone でも beforeinstallprompt が来ても出さない", async ({ browser }) => {
    const a = await openTitle(browser, { userAgent: IPHONE, standalone: true });
    expect(await slotState(a.page)).toEqual({ hidden: true, empty: true });
    await a.context.close();
    const b = await openTitle(browser, { userAgent: IPHONE, legacyStandalone: true }); // iPhone の古い印（navigator.standalone）
    expect(await slotState(b.page)).toEqual({ hidden: true, empty: true });
    await b.context.close();
    const c = await openTitle(browser, { standalone: true });
    await fireInstallPrompt(c.page);
    expect(await slotState(c.page)).toEqual({ hidden: true, empty: true });
    await c.context.close();
  });
  test("イベントが app.js より先に来ても取りこぼさない（app.js の応答が遅いあいだに来る・2回目以降の開き方）", async ({ browser }) => {
    const s = await startServer();
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      s.delay["app.js"] = 2500; // ローダーは HEAD も待つ＝app.js が動くのはその後
      await page.goto(s.base + "?title=1", { waitUntil: "domcontentloaded" });
      expect(await page.evaluate(() => typeof renderTitle), "この時点では app.js はまだ").toBe("undefined");
      await page.evaluate(() => {
        const event = new Event("beforeinstallprompt", { cancelable: true });
        event.prompt = () => { window.__promptCalls = (window.__promptCalls || 0) + 1; return Promise.resolve(); };
        event.userChoice = Promise.resolve({ outcome: "accepted" });
        window.dispatchEvent(event);
      });
      const button = page.locator("#titleInstallSlot .title-install");
      await expect(button).toBeVisible({ timeout: 15000 }); // app.js が動いてタイトルを作ったとき、預けたイベントを引き取ってボタンが出る
      await button.click();
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => window.__promptCalls)).toBe(1);
    } finally { await context.close(); s.server.close(); }
  });
});
