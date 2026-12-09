// 途中のセーブの互換（2026-10-23）。
//
// ★ 固定の時間待ち（waitForTimeout）は使わない（P-056）。待つ相手は時間ではなく、画面・state の状態（expect.poll／appReady）。
//   遅い CPU（クラウドの2コア）で、固定の 200〜500ms が足りずに、全件の中で1回だけ落ちたことがある（P-054。単独では通る）。
// ★ テスターは配布中の /trial/（本体 166b95d の凍結コピー）で途中まで遊んでいる。セーブは端末の
//   `expeditionGuildLogMockV011_trial` に残る。trial/ を作り直すと、そのセーブを新しい版が読む。
// ★ ここでは「166b95d の /trial/ で作ったセーブ」3種（fixtures/saves/）を、いまの本体から作った /trial/ のコピーで開き、
//   エラーなく開く／面接をやり直させない／依頼が出せる／報告書が読める／生態目録を隠さない、を確かめる。
//   ⚠️ fixtures は作り直さない（配布中の版で作ったことに意味がある）。配布の版が変わったら、その版で3種を足す。
const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { REPO, skipTitle, appReady } = require("../helpers/app");

const KEY = "expeditionGuildLogMockV011_trial";
const SAVES = ["after-interview", "after-six", "after-name-seal"];
let tmp, trialUrl;
test.beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guild-compat-"));
  const dest = path.join(tmp, "trial");
  execFileSync("node", ["scripts/make-trial.js", "--out", dest], { cwd: REPO });
  trialUrl = `file://${dest}/index.html`;
});
test.afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

for (const name of SAVES) {
  test(`166b95d の /trial/ のセーブ（${name}）を、いまの版で開ける`, async ({ page }) => {
    await skipTitle(page);
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
    const save = fs.readFileSync(path.join(REPO, "tools/tests/fixtures/saves", `trial-166b95d-${name}.json`), "utf8");
    await page.goto(trialUrl);
    await page.evaluate(({ k, v }) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(JSON.parse(v))); }, { k: KEY, v: save });
    await page.reload();
    await appReady(page); // 固定の 500ms ではなく、ページが組み上がった印を待つ（P-056）

    // 面接をやり直させない
    const home = await page.evaluate(() => document.body.innerText);
    expect(home, "面接に戻された").not.toContain("ようこそ、西端ギルドへ！");
    expect(await page.evaluate(() => state.player.interviewDone)).toBe(true);

    // 序盤の受付嬢の会話（EX-164）：もう過ぎた会話を言い出さない
    // ★ P-050：会話のカードは受付嬢の窓の中の知らせになった。窓で「受付嬢の話」を開いてから、カードが無いことを見る（開かないと、出ていても見えず素通りする）
    await page.evaluate(() => openHomeNotice("talk"));
    if (name !== "after-interview") await expect(page.locator('[data-reception-talk="sixOpen"]'), "6件が開いたあとのセーブで①を言い出した").toHaveCount(0);
    if (name === "after-name-seal") await expect(page.locator("[data-reception-talk]"), "名前の封のあとのセーブで会話を言い出した").toHaveCount(0);

    // 報告書が読める（全部）
    const reportIds = await page.evaluate(() => state.reports.map((r) => r.id));
    if (name !== "after-interview") expect(reportIds.length, "報告書が無い（fixture が変わった？）").toBeGreaterThan(0);
    for (const id of reportIds) {
      await page.evaluate((x) => openReport(x), id);
      await expect(page.locator(".paper-sub").first(), `報告書 ${id} が開けない`).toBeVisible();
    }

    // 生態目録を隠さない（ホームの本から開け、名前の封をした記録はそのまま）。2026-12-03・P-034：上のボタンをやめたので、本の枠で見る
    await page.evaluate(() => setRoute("home"));
    await expect(page.locator('button[data-room-object="book"]')).toHaveCount(1);
    await page.evaluate(() => setRoute("ecology"));
    await expect.poll(() => page.evaluate(() => route), { message: "生態目録の画面に移れない" }).toBe("ecology");
    const named = await page.evaluate(() => Object.values(state.ecologyRecord ?? {}).filter((e) => e.nameConfirmedAt).map((e) => e.name));
    if (name === "after-name-seal") expect(named, "名前の封をした記録が無い（fixture が変わった？）").toEqual(["ふくみみ"]);
    for (const n of named) await expect(page.locator("body")).toContainText(n);

    // 依頼が出せる（掲示板の先頭の依頼に、待機中の人間を1人出す）
    await page.evaluate(() => setRoute("quests"));
    await expect.poll(() => page.evaluate(() => document.querySelectorAll(".quest-card h3").length), { message: "掲示板が空" }).toBeGreaterThan(0);
    await page.locator(".quest-card").first().click();
    const freeCount = () => page.evaluate(() => [...document.querySelectorAll(".adventurer-card")].filter((c) => /待機中/.test(c.innerText) && !/エルシー/.test(c.innerText)).length);
    await expect.poll(freeCount, { message: "待機中の冒険者が選べない" }).toBeGreaterThan(0);
    await page.evaluate(() => {
      const free = [...document.querySelectorAll(".adventurer-card")].filter((c) => /待機中/.test(c.innerText) && !/エルシー/.test(c.innerText));
      free[0]?.click();
    });
    const before = await page.evaluate(() => (state.expeditions ?? []).length);
    await page.getByRole("button", { name: "遠征開始" }).click(); // 押せる（有効になる）まで Playwright が待つ
    await expect.poll(() => page.evaluate(() => (state.expeditions ?? []).length), { message: "遠征が出せない" }).toBe(before + 1);

    // リロードしても残る
    await page.reload();
    await appReady(page);
    expect(await page.evaluate(() => state.player.interviewDone)).toBe(true);
    expect(errors).toEqual([]);
  });
}
