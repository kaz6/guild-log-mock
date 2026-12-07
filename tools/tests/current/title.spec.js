// タイトル画面（2026-12-07・P-042）。★ 見た目・文字は仮。ここで見るのは「出る・文字が保存の有無で変わる・押すと今までの最初の画面・戻ってこない」。
//   試験は ふだん window.__skipTitle で飛ばす（helpers/app.js の skipTitle）。この試験は `?title=1` で出す。
const { test, expect } = require("@playwright/test");
const { PLAIN_URL, freshPage, interview } = require("../helpers/app");

const TITLE_URL = PLAIN_URL + "?title=1";

async function openTitle(page, { clear = true } = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
  await page.goto(TITLE_URL);
  if (clear) {
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
    await page.reload();
  }
  await page.waitForTimeout(400);
  return errors;
}

test("保存が無いとき：タイトルが出て「はじめる」。押すと今までの最初の画面（面接）になる", async ({ page }) => {
  const errors = await openTitle(page);
  const title = page.locator("#titleScreen");
  await expect(title).toBeVisible();
  await expect(title.getByRole("heading", { name: "地域の生態とその果てについて" })).toBeVisible();
  await expect(title.locator(".title-author")).toHaveText("西端ギルド記録員■■■■著"); // 小さい行（■ は文字のまま。P-042 追記2）
  const button = title.getByRole("button");
  await expect(button).toHaveCount(1);
  await expect(button).toHaveText("はじめる");
  // タイトルのあいだは面接もホームも描かない
  await expect(page.getByText("ようこそ、西端ギルドへ！")).toHaveCount(0);
  // 「ホーム画面に置く」の置き場所だけ空けてある（中身は P-043。この回では出さない）
  const slot = page.locator("#titleInstallSlot");
  await expect(slot).toBeHidden();
  expect(await slot.evaluate((el) => el.childElementCount + el.textContent.trim().length)).toBe(0);
  // 背景は部屋の絵（assets/web/home）
  expect(await title.locator(".title-bg").getAttribute("src")).toMatch(/^assets\/web\/home\/.+\.webp$/);

  await button.click();
  await page.waitForTimeout(300);
  await expect(title).toBeHidden();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible(); // 保存が無い＝面接から
  expect(errors).toEqual([]);
});

test("保存があるとき：「つづきから」。押すと今までどおりホームに入り、タイトルは戻ってこない", async ({ page }) => {
  await freshPage(page); // 飛ばして面接を終え、保存を作る
  await interview(page, "カズ");
  expect(await page.evaluate(() => route)).toBe("home");

  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.goto(TITLE_URL); // init script（飛ばす）より ?title=1 が勝つ
  await page.waitForTimeout(400);
  const title = page.locator("#titleScreen");
  await expect(title).toBeVisible();
  await expect(title.getByRole("button")).toHaveText("つづきから");
  expect(await page.evaluate(() => state.player.interviewDone)).toBe(true); // 保存は読めている（裏の状態は壊れていない）

  await title.getByRole("button").click();
  await page.waitForTimeout(300);
  await expect(title).toBeHidden();
  expect(await page.evaluate(() => route)).toBe("home");
  await expect(page.locator(".room-window")).toBeVisible();

  // ゲームの中を巡っても、毎秒の描き直しが走っても、タイトルは出ない
  await page.evaluate(() => setRoute("quests"));
  await page.waitForTimeout(300);
  await page.evaluate(() => setRoute("home"));
  await page.waitForTimeout(1300);
  await expect(title).toBeHidden();
  expect(await page.evaluate(() => titleOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test("タイトルが出ているあいだに描き直しが走っても、ボタンを作り直さない（押し損じを防ぐ）", async ({ page }) => {
  await openTitle(page);
  await page.evaluate(() => { document.querySelector("#titleScreen .title-start").dataset.mark = "same"; });
  await page.evaluate(() => { render(); render(); });
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => document.querySelector("#titleScreen .title-start")?.dataset.mark)).toBe("same");
});

test("保存の有無はタイトルが出る前に決まる：裏で保存が書かれても、初回の人の文字は変わらない", async ({ page }) => {
  await openTitle(page);
  await page.evaluate(() => saveState()); // タイトルの裏で保存が走った（初回の人）
  await page.evaluate(() => { render(); });
  await expect(page.locator("#titleScreen .title-start")).toHaveText("はじめる");
});

test("試験の飛ばし方：__skipTitle があれば（リロードしても）出さない", async ({ page }) => {
  await freshPage(page);
  await expect(page.locator("#titleScreen")).toBeHidden();
  await page.reload();
  await page.waitForTimeout(300);
  await expect(page.locator("#titleScreen")).toBeHidden();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible();
});

// ── P-042 追記2：タイトルの次に出る画面を、タイトルのあいだに先に用意しておく ──
test("先読みの先頭は『次に出る画面』の絵：保存が無ければ面接の立ち絵 a・b・c とバッジ", async ({ page }) => {
  await openTitle(page);
  await page.waitForFunction(() => artPreload.started);
  const r = await page.evaluate(() => ({ urls: artPreload.urls, head: artPreload.headCount }));
  expect(r.head).toBe(4);
  expect(r.urls.slice(0, 4).map((u) => u.split("/").pop())).toEqual([
    "uketsuke-interview-a.webp", "uketsuke-interview-b.webp", "uketsuke-interview-c.webp", "recorder-badge.webp"]);
  // 面接のあとのホームの絵もそのあとに並ぶ（今までの順は保つ。重複なし）
  expect(r.urls).toContain("assets/web/home/summer-uketsuke.webp");
  expect(new Set(r.urls).size).toBe(r.urls.length);
  // 面接の前はホームの窓を組まない
  expect(await page.evaluate(() => roomView)).toBeNull();
});

test("保存があるとき：先読みの先頭はホームの絵とエルシーの寝姿。ホームの窓を先に組む（付けない・保存は動かさない）", async ({ page }) => {
  await freshPage(page);
  await interview(page, "カズ");
  await page.goto(TITLE_URL);
  await page.waitForFunction(() => artPreload.started);
  const before = await page.evaluate(() => localStorage.getItem("expeditionGuildLogMockV011"));
  const r = await page.evaluate(() => ({ urls: artPreload.urls, head: artPreload.headCount, sleep: ROOM_ELSIE_POSES.sleep.img, built: !!roomView, attached: !!roomView?.isConnected }));
  expect(r.urls[0]).toMatch(/^assets\/web\/home\//); // 面接の立ち絵ではなくホームの絵から
  expect(r.urls.slice(0, r.head)).toContain("assets/web/home/" + r.sleep);
  expect(r.urls.slice(0, r.head).some((u) => u.includes("uketsuke-interview"))).toBe(false);
  expect(r.built, "タイトルのうしろでホームの窓を組んでおく").toBe(true);
  expect(r.attached, "まだ画面には付けない").toBe(false);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => localStorage.getItem("expeditionGuildLogMockV011")), "先組みで保存が動いた").toBe(before);
  // 押すと、先に組んだ窓がそのまま付く（作り直さない）
  await page.evaluate(() => { roomView.dataset.mark = "prewarmed"; });
  await page.locator("#titleScreen .title-start").click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => ({ mark: roomView.dataset.mark, attached: roomView.isConnected, route }))).toEqual({ mark: "prewarmed", attached: true, route: "home" });
});

test("先読みが済んでいなくても、押せばすぐ次の画面が出る（待たせない）", async ({ page }) => {
  await openTitle(page);
  await page.route("**/assets/web/**", (route) => route.abort()); // 絵の読み込みは全部失敗する形でも
  await page.locator("#titleScreen .title-start").click();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible({ timeout: 2000 });
});
