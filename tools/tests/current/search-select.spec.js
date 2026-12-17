// 捜索の依頼（隊商護衛に失敗したあと）を掲示板で選んで出発できる（2026-12-17・P-061）。
//   不具合：緊急依頼（quest_caravan_search／quest_caravan_lastchance）は buildBoardQuests の外で掲示板の先頭に足すので、
//   選択の掃除（掲示板に無い依頼は選択を外す）が先に走ると、押すたびに選択が外れて出発できなかった。
//   ここで見るのは「選んだまま残る・出発できる」と、掃除の目的（出ていないものは外れる）が壊れていないこと。
const { test, expect } = require("@playwright/test");
const { freshPage, interview } = require("../helpers/app");

// 捜索を起こす（stage 1 か 2）。まっさらな状態から面接を終えて、掲示板を開く
async function openBoardWithSearch(page, stage) {
  await page.evaluate((stage) => { state.searchChain = { stage, sourceReportId: "r_test" }; saveState(); setRoute("quests"); render(); }, stage);
  await expect(page.locator(".quest-card").first()).toBeVisible();
}

const URGENT = { 1: "quest_caravan_search", 2: "quest_caravan_lastchance" };

for (const stage of [1, 2]) {
  test(`stage ${stage}：緊急依頼を押すと選んだまま残り、冒険者を選べば「遠征開始」が押せる`, async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page, "カズ");
    await openBoardWithSearch(page, stage);
    // 緊急の依頼が掲示板の先頭に出ている
    const first = page.locator(".quest-card").first();
    await expect(first.locator("h3")).toContainText("🚨");
    await first.click();
    // 押したあとの描き直しを経ても、選んだまま
    await expect(page.locator(".quest-card.selected h3")).toContainText("🚨");
    expect(await page.evaluate(() => selectedQuestId)).toBe(URGENT[stage]);
    // 冒険者を選ぶ（エルシー以外の待機中）
    await page.locator(".adventurer-card", { hasText: "待機中" }).filter({ hasNotText: "エルシー" }).first().click();
    await expect(page.getByRole("button", { name: "遠征開始" })).toBeEnabled();
    expect(await page.evaluate(() => selectedQuestId)).toBe(URGENT[stage]);
    // 実際に出発できる
    await page.getByRole("button", { name: "遠征開始" }).click();
    await expect.poll(() => page.evaluate(() => state.expeditions.map((e) => e.questId))).toEqual([URGENT[stage]]);
    expect(errors).toEqual([]);
  });
}

test("緊急依頼が出撃中なら、選択は外れる（掲示板に出ていないので。今までどおり）", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page, "カズ");
  await openBoardWithSearch(page, 1);
  await page.locator(".quest-card").first().click();
  await page.locator(".adventurer-card", { hasText: "待機中" }).filter({ hasNotText: "エルシー" }).first().click();
  await page.getByRole("button", { name: "遠征開始" }).click();
  await expect.poll(() => page.evaluate(() => state.expeditions.map((e) => e.questId))).toEqual(["quest_caravan_search"]);
  // 出撃中の緊急依頼が選ばれたまま復元された形を作って、描き直す
  await page.evaluate(() => { setRoute("quests"); selectedQuestId = "quest_caravan_search"; render(); });
  expect(await page.evaluate(() => selectedQuestId)).toBeNull();
  expect(await page.evaluate(() => isQuestOnExpedition("quest_caravan_search"))).toBe(true);
  expect(errors).toEqual([]);
});

test("捜索が起きていないとき（searchChain が無い）は、緊急依頼を選んだまま復元しても外れる", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page, "カズ");
  await page.evaluate(() => { state.searchChain = null; setRoute("quests"); selectedQuestId = "quest_caravan_search"; render(); });
  expect(await page.evaluate(() => selectedQuestId)).toBeNull();
  await page.evaluate(() => { state.searchChain = { stage: 1, sourceReportId: "r_test" }; selectedQuestId = "quest_caravan_lastchance"; render(); });
  // stage 1 のときの緊急依頼は「捜索」。stage 2 の依頼（最後の手がかり）は掲示板に出ていないので外れる
  expect(await page.evaluate(() => selectedQuestId)).toBeNull();
  expect(errors).toEqual([]);
});

test("ほかの依頼の掃除は今のまま：掲示板に無い依頼は、捜索が起きていても外れる／掲示板にある依頼は残る", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page, "カズ");
  await openBoardWithSearch(page, 1);
  // 初回の掲示板に無い依頼（解放前）
  const offBoard = await page.evaluate(() => {
    const ids = [...document.querySelectorAll(".quest-card")].length;
    const clearedIds = getClearedQuestIds();
    const onBoard = buildBoardQuests(clearedIds, state.reports).map((q) => q.id);
    return state.quests.find((q) => !q.hidden && !onBoard.includes(q.id) && q.id !== "quest_caravan_search")?.id ?? null;
  });
  expect(offBoard).not.toBeNull();
  await page.evaluate((id) => { selectedQuestId = id; render(); }, offBoard);
  expect(await page.evaluate(() => selectedQuestId)).toBeNull();
  // 掲示板にある通常の依頼は選んだまま残る
  const onBoardId = await page.evaluate(() => buildBoardQuests(getClearedQuestIds(), state.reports)[0].id);
  await page.evaluate((id) => { selectedQuestId = id; render(); }, onBoardId);
  expect(await page.evaluate(() => selectedQuestId)).toBe(onBoardId);
  expect(errors).toEqual([]);
});
