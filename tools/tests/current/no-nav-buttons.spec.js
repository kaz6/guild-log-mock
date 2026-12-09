// 上の5つの切り替えボタンをやめた（2026-12-03・P-034）。部屋の物が入り口。
// ★ ここで見るのは「ボタンが無い／題の帯と記録員の印も無い（2026-12-05・P-038 で消した）／部屋の物から全部の画面に行ける／ホームへは × で戻れる」。
//   画面の中身・文・値は変えていない（見ない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, seedFirstReport } = require("../helpers/app");

const overlay = (page) => page.locator("#screenOverlay");

test("上のボタン（ギルド・依頼掲示板・冒険者名簿・報告メモ・生態目録）が無い。題の帯も記録員の印も無い（P-038）", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  const count = () => page.evaluate(() => ({
    nav: document.querySelectorAll(".main-nav, .nav-button, [data-route]").length,
    title: document.querySelector(".brand h1")?.textContent ?? null,
    band: document.querySelectorAll(".sidebar, .topbar, .brand, #viewTitle").length,
    badge: document.getElementById("recorderBadge") !== null
  }));
  expect(await count(), "ホーム").toEqual({ nav: 0, title: null, band: 0, badge: false });
  await page.locator('[data-room-object="board"]').click({ force: true });
  await expect(overlay(page)).toBeVisible();
  expect(await count(), "窓が開いているとき").toEqual({ nav: 0, title: null, band: 0, badge: false });
  expect(errors).toEqual([]);
});

test("部屋の物から、掲示板・名簿・生態目録・報告メモ・帳簿の全部の画面に行ける。× でホームへ戻れる", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  await page.evaluate(() => {
    // 生態目録は最初の生き物に出会うまで本の枠が出ない（EX-163）。出会った体にする
    state.ecologyRecord = { er_t: { id: "er_t", target: "森喰い兎", name: null, nameDraft: "", nameConfirmedAt: null, area: "", category: "", confirmed: [], guess: "", nextCheck: "", legacy: "" } };
    saveState(); render();
  });
  await seedFirstReport(page); // 書類は開いた帳面の上＝最初の報告書が届いてから（P-055）
  const open = async (label, step, expected) => {
    await step();
    expect(await page.evaluate(() => route), label).toBe(expected);
    await expect(overlay(page), `${label}: 窓`).toBeVisible();
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route), `${label}: × でホーム`).toBe("home");
    await expect(overlay(page), `${label}: 閉じる`).toBeHidden();
  };
  await open("掲示板", () => page.locator('[data-room-object="board"]').click({ force: true }), "quests");
  await open("本棚", () => page.locator('[data-room-object="shelf"]').click({ force: true }), "adventurers");
  await open("本", () => page.locator('[data-room-object="book"]').click({ force: true }), "ecology");
  await open("ペン→メニュー", () => page.locator('[data-room-object="pen"]').click({ force: true }), "menu");
  await open("ペン→メニュー→報告メモ", async () => {
    await page.locator('[data-room-object="pen"]').click({ force: true });
    await page.locator("[data-system-menu-memo]").click();
  }, "observations");
  await open("書類→帳簿", async () => {
    await page.locator('[data-room-object="papers"]').click({ force: true });
    await page.locator(".room-bubble-item", { hasText: "帳簿" }).click();
  }, "ledger");
  await open("書類→名簿", async () => {
    await page.locator('[data-room-object="papers"]').click({ force: true });
    await page.locator(".room-bubble-item", { hasText: "名簿" }).click();
  }, "adventurers");
  expect(errors).toEqual([]);
});
