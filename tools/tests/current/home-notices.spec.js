// 出来事の知らせを受付嬢（アルメナ）にまとめる（2026-12-09・P-050。★ 形・文・並びはすべて仮＝作者未確認）。
// 部屋の下に出ていた知らせ（帰還・お金の出来事・受付嬢の話・絆・生態目録の新着・最初の綴じの促し・体験版の終わり）と受付嬢の欄は消え、
// 知らせがあるとき受付嬢の頭の上に吹き出しが出る。受付嬢（か吹き出し）を押すと重ね窓が開き、一覧の項目から今までの行き先へ進む。
// ★ ここで見るのは：吹き出しの出る・出ない／押すと窓／項目から今の行き先／知らせが無いときの受付嬢の反応は今のまま／部屋の下が空／運営不能は窓が自動で開く。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, departQuest } = require("../helpers/app");

test.use({ viewport: { width: 390, height: 844 } });

const bubble = (page) => page.locator(".room-notice-bubble");
// 吹き出しは上下に動く（クリックの「静止待ち」に合わない）ので、押すときは force で押す
const tapBubble = (page) => bubble(page).click({ force: true });
const tapReceptionist = (page) => page.locator('button[data-room-object="receptionist"]').click({ force: true });
// 受付嬢の窓の外側（部屋の下）に何があるか：#app の中の、部屋と付箋以外
const belowRoom = (page) => page.evaluate(() => [...document.querySelectorAll("#app > :not(.room-window):not(.sticky-note):not(#roomSlot)")]
  .flatMap((el) => el.classList.contains("home-lower") ? [...el.children] : [el])
  .map((el) => el.className || el.tagName));
async function ready(page) {
  const errors = await freshPage(page);
  await interview(page);
  return errors;
}
const noticeIds = (page) => page.locator("[data-home-notices] [data-notice]").evaluateAll((els) => els.map((e) => e.dataset.notice));

test.describe("吹き出しと窓", () => {
  test("知らせが無いと吹き出しは出ない。受付嬢を押すと今までの反応（窓は開かない）", async ({ page }) => {
    const errors = await ready(page);
    await expect(bubble(page)).toHaveCount(0);
    await tapReceptionist(page);
    await expect(page.locator(".room-notice")).toContainText("はい、なんでしょう。");
    expect(await page.evaluate(() => route)).toBe("home");
    await expect(page.locator("#screenOverlay")).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("知らせがあると吹き出しが出る：48×48 以上・受付嬢の真上・本棚の枠より手前。動きを減らす設定では動かさない", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.ecologyBook = { at: Date.now(), read: false }; saveState(); render(); });
    await expect(bubble(page)).toHaveCount(1);
    const g = await page.evaluate(() => {
      const b = document.querySelector(".room-notice-bubble").getBoundingClientRect();
      const r = document.querySelector('button[data-room-object="receptionist"]').getBoundingClientRect();
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      return { w: b.width, h: b.height, dx: Math.abs(cx - (r.left + r.width / 2)), above: b.bottom <= r.top + r.height * 0.4, topmost: document.elementFromPoint(cx, cy)?.closest(".room-notice-bubble") != null, rw: r.width };
    });
    expect(g.w, "幅").toBeGreaterThanOrEqual(48);
    expect(g.h, "高さ").toBeGreaterThanOrEqual(48);
    expect(g.dx, "受付嬢の真上（横のずれ）").toBeLessThan(Math.max(20, g.rw));
    expect(g.above, "受付嬢の頭の上").toBe(true);
    expect(g.topmost, "ほかの枠（本棚・掲示板）より手前").toBe(true);
    // 動き：既定では動く。動きを減らす設定では動かさない
    expect(await bubble(page).evaluate((el) => getComputedStyle(el).animationName), "既定は動く").not.toBe("none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await bubble(page).evaluate((el) => getComputedStyle(el).animationName), "動きを減らす設定では動かさない").toBe("none");
    expect(errors).toEqual([]);
  });

  test("吹き出しは部屋の層の中（なぞって動く）。リロードしても知らせが残っていれば出る", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.ecologyBook = { at: Date.now(), read: false }; saveState(); render(); });
    expect(await page.evaluate(() => !!document.querySelector(".room-stage .room-objects .room-notice-bubble"))).toBe(true);
    await page.reload();
    await expect(bubble(page)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("受付嬢を押すと窓が開く：受付嬢の一言と2つのボタン＋知らせの一覧。項目→カード（今までと同じ中身）→読み終えたら一覧へ戻り、知らせが無くなると吹き出しが消える", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.ecologyBook = { at: Date.now(), read: false }; saveState(); render(); });
    await tapReceptionist(page);
    expect(await page.evaluate(() => route)).toBe("notices");
    await expect(page.locator("#screenOverlay")).toBeVisible();
    // 受付嬢の欄（今までホームの下にあった一言とボタン）
    await expect(page.locator("#screenBody [data-reception-window] .speech")).toContainText("本日の依頼掲示板を確認できます。出発前の支給品も、忘れずに選んでくださいね。");
    await expect(page.locator("#screenBody [data-reception-window]").getByRole("button", { name: "依頼を選ぶ" })).toBeVisible();
    await expect(page.locator("#screenBody [data-reception-window]").getByRole("button", { name: "名簿を見る" })).toBeVisible();
    expect(await noticeIds(page)).toEqual(["ecology"]);
    // 項目 → 今までホームに出ていたカード（同じ中身）
    await page.locator('[data-notice="ecology"]').click();
    await expect(page.locator("#screenBody [data-ecology-book]")).toHaveCount(1);
    await expect(page.locator("#screenBody [data-ecology-book]")).toContainText("あ、新しい生き物ですね！");
    for (let i = 0; i < 5 && await page.locator("[data-ecology-book] .window-next").isVisible(); i++) await page.locator("[data-ecology-book] .window-next").click();
    await page.locator("[data-ecology-book]").getByRole("button", { name: "わかりました" }).click();
    await expect(page.locator("[data-ecology-book]")).toHaveCount(0);
    await expect(page.locator("[data-home-notices]"), "知らせが無くなったので一覧も出ない").toHaveCount(0);
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await expect(bubble(page), "知らせが無くなったので吹き出しも消える").toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("吹き出しを押しても受付嬢と同じ動き。窓の中の「依頼を選ぶ」「名簿を見る」は今の行き先へ進む", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.ecologyBook = { at: Date.now(), read: false }; saveState(); render(); });
    await tapBubble(page);
    expect(await page.evaluate(() => route)).toBe("notices");
    await page.locator("#screenBody [data-reception-window]").getByRole("button", { name: "依頼を選ぶ" }).click();
    expect(await page.evaluate(() => route)).toBe("quests");
    await page.evaluate(() => setRoute("home"));
    await tapBubble(page);
    await page.locator("#screenBody [data-reception-window]").getByRole("button", { name: "名簿を見る" }).click();
    expect(await page.evaluate(() => route)).toBe("adventurers");
    expect(errors).toEqual([]);
  });

  test("窓の中の受付嬢の一言3種：未開封の報告書がある／遠征中／それ以外（文は今のまま）", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.ecologyBook = { at: Date.now(), read: false }; saveState(); });
    const speech = async () => { await page.evaluate(() => { setRoute("home"); openHomeNotices(); }); return page.locator("#screenBody [data-reception-window] .speech").innerText(); };
    expect(await speech()).toContain("本日の依頼掲示板を確認できます。");
    await page.evaluate(() => { const r = generateReport({ questId: "quest_guild_cleanup", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 5, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 }); r.opened = false; state.reports.unshift(r); saveState(); });
    expect(await speech()).toContain("おかえりなさい。未開封の報告書が 1 通、届いています。落ち着いて、一通ずつ確認しましょう。");
    await page.evaluate(() => { state.reports[0].opened = true; saveState(); });
    await departQuest(page, "買い出し", "等倍");
    expect(await speech()).toContain("遠征中の一行があります。扉の音がしたら、わたしが報告書をお持ちしますね。");
    expect(errors).toEqual([]);
  });

  test("知らせの並び（仮）：帰還＞お金の出来事＞受付嬢の話＞絆＞生態目録の新着＞綴じの促し＞体験版の終わり", async ({ page }) => {
    const errors = await ready(page);
    // 組み合わせは実際に出る形で作る：お金の出来事＋生態目録の新着＋綴じの促し（最初の報告書を開いたあと）
    await page.evaluate(() => {
      const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 5, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
      r.opened = true; state.reports.unshift(r);
      state.ecologyBook = { at: Date.now(), read: false };
      state.moneyEvents = [{ kind: "borrow", count: 1, text: "（試験用のお金の出来事）" }];
      saveState();
    });
    await page.evaluate(() => { setRoute("home"); openHomeNotices(); });
    expect(await noticeIds(page)).toEqual(["money", "ecology", "bind"]);
    // 札は仮の表（HOME_NOTICE_TEXT）の文＝1か所で直せる
    expect(await page.locator("[data-home-notices] [data-notice]").allInnerTexts()).toEqual(["お金の出来事", "生態目録の新着", "最初の綴じの促し"]);
    // 並びの表そのもの（帰還は別に作る。ほかの4つは実際に出る組み合わせが少ないので、表で見る）
    expect(await page.evaluate(() => Object.keys(HOME_NOTICE_TEXT.labels))).toEqual(["money", "talk", "bond", "ecology", "bind", "trialEnd"]);
    expect(errors).toEqual([]);
  });

  test("お金の出来事の項目：カードは今のまま（data-money-event・文・「わかりました」）", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.moneyEvents = [{ kind: "borrow", count: 1, text: "（試験用のお金の出来事）" }]; saveState(); render(); });
    await expect(bubble(page)).toHaveCount(1);
    await tapReceptionist(page);
    await page.locator('[data-notice="money"]').click();
    await expect(page.locator("#screenBody .money-event-card .speech")).toHaveText("（試験用のお金の出来事）");
    await page.locator(".money-event-card").getByRole("button", { name: "わかりました" }).click();
    await expect(page.locator(".money-event-card")).toHaveCount(0);
    expect(await page.evaluate(() => state.moneyEvents.length)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("帰還の項目：帰還が届いたら吹き出しが出て、項目から帰還の画面（result）へ進む。2件以上は件数の札", async ({ page }) => {
    const errors = await ready(page);
    const { reportsBefore } = await departQuest(page, "買い出し", "60倍");
    await page.waitForFunction((b) => (state.expeditions ?? []).length === 0 && state.reports.length > b, reportsBefore, { timeout: 30_000, polling: 200 });
    await page.evaluate(() => setRoute("home"));
    await expect(bubble(page)).toHaveCount(1);
    await tapReceptionist(page);
    expect(await noticeIds(page)).toContain("return");
    await expect(page.locator('[data-notice="return"]')).toContainText("の報告が届いています。");
    // 2件のとき（同時遠征）の札
    await page.evaluate(() => { const id = state.activeResultReportIds[0]; state.activeResultReportIds = [id, id]; render(); });
    await expect(page.locator('[data-notice="return"]')).toContainText("2件の帰還が届いています。順に確認できます。");
    await page.evaluate(() => { state.activeResultReportIds = [state.activeResultReportIds[0]]; render(); });
    await page.locator('[data-notice="return"]').click();
    expect(await page.evaluate(() => route)).toBe("result");
    expect(errors).toEqual([]);
  });

  test("最初の綴じの促しの項目：文は今のまま、ボタンは無い（#bindPrompt）", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 5, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 }); r.opened = true; state.reports.unshift(r); saveState(); render(); });
    expect(await page.evaluate(() => hasRecorderBadge() && bindPromptShowsPrompt()), "最初の報告書を開いたあと・まだ綴じていない").toBe(true);
    await expect(bubble(page)).toHaveCount(1);
    await tapReceptionist(page);
    await page.locator('[data-notice="bind"]').click();
    await expect(page.locator("#bindPrompt")).toContainText("最初の報告書、お疲れさまでした。記録は、区切りのいいところで綴じておくといいですよ。");
    await expect(page.locator("#bindPrompt button")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("部屋の下", () => {
  test("遠征も知らせも無いとき、部屋の下には何も残らない（付箋は部屋の上に残る）", async ({ page }) => {
    const errors = await ready(page);
    expect(await belowRoom(page)).toEqual([]);
    await expect(page.locator("#app .reception")).toHaveCount(0);
    await expect(page.locator("#app .card")).toHaveCount(0);
    await expect(page.locator(".sticky-note")).toHaveCount(1);
    // 知らせがあっても、部屋の下には出ない（吹き出しだけ）
    await page.evaluate(() => { state.ecologyBook = { at: Date.now(), read: false }; saveState(); render(); });
    expect(await belowRoom(page)).toEqual([]);
    await expect(page.locator("#app [data-ecology-book]")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("遠征中のカードも部屋の下から消えた（P-058）：部屋の下は空。遠征中の画面は砂時計を押して開く（expedition-gauge.spec.js）", async ({ page }) => {
    const errors = await ready(page);
    await departQuest(page, "買い出し", "等倍");
    await page.evaluate(() => setRoute("home"));
    expect(await page.evaluate(() => hasExpeditions()), "遠征は出ている").toBe(true);
    await expect(page.locator("#app .card")).toHaveCount(0);
    expect(await belowRoom(page)).toEqual([]);
    await expect(page.locator("#app .reception")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("運営不能（ギルドが畳まれた画面）", () => {
  test("運営不能になると窓が自動で開く：受付嬢の言葉（作者の稿）と畳まれたカード。「依頼を選ぶ」は出ない。閉じたあとも吹き出しで開き直せる", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.gameOver = true; saveState(); render(); });
    expect(await page.evaluate(() => route), "押さなくても出る").toBe("notices");
    await expect(page.locator("#screenOverlay")).toBeVisible();
    await expect(page.locator("#screenBody .game-over-card")).toHaveCount(1);
    await expect(page.locator("#screenBody [data-reception-window] .speech-window")).toHaveCount(1);
    await expect(page.locator("#screenBody [data-reception-window]").getByRole("button", { name: "依頼を選ぶ" })).toHaveCount(0);
    // 閉じても、また勝手には開かない。吹き出しが出ていて、押すと開き直る
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => route)).toBe("home");
    await expect(bubble(page)).toHaveCount(1);
    await tapBubble(page);
    expect(await page.evaluate(() => route)).toBe("notices");
    await expect(page.locator("#screenBody .game-over-card")).toHaveCount(1);
    // 部屋の下には畳まれたカードを出さない
    await page.locator("#screenClose").click();
    await expect(page.locator("#app .game-over-card")).toHaveCount(0);
    // 運営不能が解けたら、次にまた運営不能になったときは自動で開く
    await page.evaluate(() => { state.gameOver = false; saveState(); render(); });
    await page.evaluate(() => { state.gameOver = true; saveState(); render(); });
    expect(await page.evaluate(() => route)).toBe("notices");
    expect(errors).toEqual([]);
  });

  test("リロードしても、運営不能のままなら窓が自動で開く", async ({ page }) => {
    const errors = await ready(page);
    await page.evaluate(() => { state.gameOver = true; saveState(); });
    await page.reload();
    await page.waitForFunction(() => route === "notices", undefined, { timeout: 15_000 });
    await expect(page.locator("#screenBody .game-over-card")).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
