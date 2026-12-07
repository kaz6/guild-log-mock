// 面接の開発用の「Mock初期化」と、バッジを渡す場面の絵（2026-12-07・P-039）。
//
// ★ Mock初期化は ?dev=1 のときだけ面接の画面の下の端に出る（?dev なしでは出ない）。処理はホームの下の道具の並びと同じ resetMockData。
// ★ バッジの絵（assets/web/icons/recorder-badge.webp。元の絵は assets/icons/recorder-badge.png）は台本の step 7（「そして、こちらが【記録員バッジ】！」）の1か所だけ。
const { test, expect } = require("@playwright/test");
const { freshPage, skipTitle, PLAIN_URL } = require("../helpers/app");

async function clickButton(page, name) {
  const target = page.getByRole("button", { name, exact: true }).first();
  for (let i = 0; i < 10 && !(await target.isVisible()); i++) await page.locator(".window-next").first().click();
  await target.click();
  await page.waitForTimeout(120);
}
// 面接を step 7（バッジを渡す場面）まで進める（名前 → 志望動機 → 返事 → 合格 → 福利厚生 → バッジ）
async function toBadge(page) {
  await clickButton(page, "面接を始める");
  const input = page.locator("#interviewNameInput");
  for (let i = 0; i < 10 && !(await input.isVisible()); i++) await page.locator(".window-next").first().click();
  await input.fill("カズ");
  await clickButton(page, "次へ");
  await clickButton(page, "次へ");
  await clickButton(page, "お金のため");
  for (let i = 0; i < 3; i++) await clickButton(page, "次へ"); // 返事 → 合格 → 福利厚生
  await expect.poll(() => page.evaluate(() => interviewStep)).toBe(7);
}

test.describe("面接の Mock初期化とバッジの絵（P-039）", () => {
  test("?dev=1：面接の最初の画面から Mock初期化が出て、立ち絵・会話の窓の下（カードの外）にある", async ({ page }) => {
    const errors = await freshPage(page);
    const btn = page.locator("[data-interview-reset-mock]");
    await expect(btn).toHaveCount(1);
    await expect(btn).toHaveText("Mock初期化");
    const pos = await page.evaluate(() => {
      const b = document.querySelector("[data-interview-reset-mock]").getBoundingClientRect();
      const c = document.querySelector(".card").getBoundingClientRect();
      return { btnTop: b.top, cardBottom: c.bottom };
    });
    expect(pos.btnTop, "カード（立ち絵・文）より下").toBeGreaterThanOrEqual(pos.cardBottom);
    expect(errors).toEqual([]);
  });

  test("?dev=1：面接の途中で Mock初期化を押すと最初に戻る。やめるなら戻らない", async ({ page }) => {
    await freshPage(page);
    await toBadge(page);
    page.once("dialog", (d) => d.dismiss());
    await page.locator("[data-interview-reset-mock]").click();
    expect(await page.evaluate(() => interviewStep), "やめるなら進みは変わらない").toBe(7);
    page.once("dialog", (d) => d.accept());
    await page.locator("[data-interview-reset-mock]").click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => state.player?.interviewDone === true)).toBe(false);
    // 面接の最初（「面接を始める」）に戻っている
    expect(await page.evaluate(() => interviewStep)).toBe(0);
    await expect(page.locator(".speech-window")).toContainText("ようこそ、西端ギルドへ！");
    await clickButton(page, "面接を始める"); // 窓をめくっていくと「面接を始める」が出る（step 0 の画面）
    expect(await page.evaluate(() => interviewStep)).toBe(1);
  });

  test("?dev なし：面接の画面に Mock初期化は出ない（どの step でも）", async ({ page }) => {
    await skipTitle(page); // タイトル画面は飛ばす（P-042）
    await page.goto(PLAIN_URL);
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
    await page.goto(PLAIN_URL);
    await page.waitForTimeout(400);
    await expect(page.locator("[data-interview-reset-mock]")).toHaveCount(0);
    await toBadge(page);
    await expect(page.locator("[data-interview-reset-mock]")).toHaveCount(0);
    expect(await page.evaluate(() => document.body.innerText)).not.toContain("Mock");
  });

  test("step 7（バッジを渡す場面）にだけ記録員バッジの絵が出る。読み込めている。ほかの step には出ない", async ({ page }) => {
    const errors = await freshPage(page);
    await expect(page.locator(".interview-badge")).toHaveCount(0);
    await toBadge(page);
    const img = page.locator(".interview-badge img");
    await expect(img).toHaveCount(1);
    expect(await img.getAttribute("src")).toBe("assets/web/icons/recorder-badge.webp");
    const info = await img.evaluate((e) => ({ w: e.naturalWidth, h: e.naturalHeight, bw: e.getBoundingClientRect().width }));
    expect(info.w, "読み込めている").toBe(256);
    expect(info.h).toBe(256);
    expect(info.bw, "小さく出る").toBeLessThanOrEqual(120);
    // 台本の文はこのまま（絵を足しただけ）
    expect(await page.locator(".speech-window").innerText()).toContain("記録員バッジ");
    // 次の step（名乗り）には出ない
    await clickButton(page, "次へ");
    await expect(page.locator(".interview-badge")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
