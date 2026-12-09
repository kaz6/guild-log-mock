// 休み（ポモドーロの休憩。2026-12-09・P-054）。遠征（＝作業の時間）を終えて報告書を読んだら、受付嬢が砂時計を返し、休みの砂が落ちる。
//   ★ 長さ（5分）・受付嬢の言葉・「閉じたとき」に始めること、はすべて仮・作者未確認。ここで見るのは「始まる・始まらない・砂が合う・何も止めない・終わる・続く」。
//   見た目（砂時計の返り方・吹き出し）は P-053／P-050 の試験と、PR の写真で見る。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, departQuest, waitForReturn } = require("../helpers/app");

test.use({ viewport: { width: 390, height: 844 } });

const bubble = (page) => page.locator(".room-notice-bubble");
async function ready(page) {
  const errors = await freshPage(page);
  await interview(page);
  return errors;
}
// 遠征を1本出して、帰ってきた（読む前の）報告書の id を返す
async function returnedReport(page) {
  const { reportsBefore } = await departQuest(page, "ギルドの掃除", "60倍");
  await waitForReturn(page, reportsBefore);
  // 60倍で出したので、倍率を等倍に戻す（5分の休みが約5秒で終わってしまわないように）。倍率を見る試験は自分で変える
  return page.evaluate(() => { state.demoSpeed = 1; saveState(); return state.reports[0].id; });
}
// 報告書を開いて、閉じて（ホームへ戻って）、返す動きが終わるまで待つ
async function readAndClose(page, id) {
  await page.evaluate((i) => { openReport(i); setRoute("home"); }, id);
  await page.waitForFunction(() => route === "home" && !!document.querySelector(".room-stage"), undefined, { timeout: 15_000, polling: 50 });
}
const settled = (page) => page.waitForFunction(() => !roomHourglass.flipping && !roomHourglass.pending, undefined, { timeout: 8000, polling: 50 });
const remainNow = (page) => page.evaluate(() => roomHourglassRemain());
// 吹き出しは「ほかの知らせ（お金の出来事・受付嬢の話など）」でも出る。休みの吹き出しだけを見るために、ほかの知らせの有無を引いて数える
const othersCount = (page) => page.evaluate(() => homeNotices().length + (state.gameOver ? 1 : 0));
async function expectBubbleFromRestOnly(page, expected, message) {
  const others = await othersCount(page);
  await expect(bubble(page), message).toHaveCount(others > 0 || expected ? 1 : 0);
  expect(await page.evaluate(() => restNoticePending()), message).toBe(expected);
}

test.describe("休み（P-054）", () => {
  test("休んでいないあいだ：state.rest は null・砂時計は全部下・吹き出しなし。長さは data-time.js の1か所（5分）", async ({ page }) => {
    const errors = await ready(page);
    expect(await page.evaluate(() => state.rest)).toBeNull();
    expect(await remainNow(page)).toBeNull();
    await expect(bubble(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.masterRestTime.durationMs)).toBe(5 * 60 * 1000);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("届いた報告書を初めて読んで閉じると休みが始まる：砂時計が返り、返し終えたら満杯（残り1）から落ちる。吹き出しが出る。保存される", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    // 読む前・読んでいるあいだは始まらない
    expect(await page.evaluate(() => state.rest)).toBeNull();
    await page.evaluate((i) => openReport(i), id);
    expect(await page.evaluate(() => state.rest), "読んでいるあいだは始まらない").toBeNull();
    await page.evaluate(() => setRoute("home"));
    await page.waitForFunction(() => route === "home" && !!document.querySelector(".room-stage"), undefined, { timeout: 15_000, polling: 50 });
    const rest = await page.evaluate(() => state.rest);
    expect(rest).not.toBeNull();
    expect(rest.durationMs).toBe(5 * 60 * 1000);
    expect(rest.startSeen).toBe(false);
    // 砂時計が返る（P-053 の動き）→ 返し終えたら満杯
    expect(await page.evaluate(() => roomHourglass.flipping || roomHourglass.pending), "返している").toBe(true);
    await settled(page);
    expect(await remainNow(page)).toBeGreaterThan(0.97);
    await expect(page.locator('.room-part[data-part="hourglass"] .hg-stream')).toHaveCount(1);
    // 吹き出しが出る
    await expectBubbleFromRestOnly(page, true, "休みが始まって聞いていない");
    // 保存されている
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(STORAGE_KEY)).rest);
    expect(saved?.startAt).toBe(rest.startAt);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("読み返し（もう開いた報告書）では始まらない。休んでいる最中の2通目では始め直さない", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    const first = await page.evaluate(() => state.rest.startAt);
    // 読み返し：休みを畳んでから読み返しても始まらない
    await page.evaluate(() => { state.rest = null; saveState(); });
    await readAndClose(page, id);
    expect(await page.evaluate(() => state.rest), "読み返しでは始まらない").toBeNull();
    // 始め直さない：休んでいる最中に restBegin を呼んでも、時刻は動かない
    await page.evaluate(() => restBegin());
    const again = await page.evaluate(() => state.rest.startAt);
    await page.evaluate(() => restBegin());
    expect(await page.evaluate(() => state.rest.startAt), "休み中に始め直さない").toBe(again);
    expect(again).toBeGreaterThanOrEqual(first);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("ほかの遠征が出ていれば始まらない（砂時計はその遠征の残りを見せたまま）", async ({ page }) => {
    const errors = await ready(page);
    // 掃除と買い出しを2本出し、掃除だけ帰らせる（買い出しは長くして残す）。★ 等倍で出す（60倍だと掃除が出ている間に帰ってしまう）
    const a = await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction(() => document.querySelector(".room-stage") && route === "home", undefined, { timeout: 15_000, polling: 50 });
    await departQuest(page, "隣の酒場に買い出し", "等倍");
    await page.waitForFunction(() => state.expeditions.length === 2, undefined, { timeout: 15_000, polling: 50 });
    await page.evaluate(() => {
      const [first, second] = state.expeditions;
      second.durationMs = 3600000 * 24; second.startTime = Date.now();
      advanceTimeForMock(first.id);
    });
    await page.waitForFunction(() => state.expeditions.length === 1 && state.reports.length >= 1, undefined, { timeout: 15_000, polling: 50 });
    const id = await page.evaluate(() => state.reports[0].id);
    await readAndClose(page, id);
    expect(await page.evaluate(() => state.rest), "ほかの遠征が出ているので始めない").toBeNull();
    expect(await page.evaluate(() => state.expeditions.length)).toBe(1);
    const r = await remainNow(page);
    expect(r, "砂時計は残った遠征の残りを見せる").toBeGreaterThan(0.9);
    expect(a.picked).toBeTruthy();
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("休みの砂：残りの割合が時間に合う（倍率を掛ける）。5分の休みは 60倍で約5秒", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    await settled(page);
    for (const [speed, frac] of [[1, 0.6], [60, 0.3]]) { // ★ 3600倍は5分の休みが約0.08秒＝評価の遅れで外れるので見ない（倍率の掛け方は60倍で見える）
      const r = await page.evaluate(([speed, frac]) => {
        state.demoSpeed = speed;
        state.rest.startAt = Date.now() - (state.rest.durationMs / getDemoSpeed()) * (1 - frac);
        syncRoomView();
        return roomHourglassRemain();
      }, [speed, frac]);
      expect(Math.abs(r - frac), `${speed}倍 残り${frac}`).toBeLessThan(0.01);
    }
    // 終わりの時刻は、始めた時刻と長さと倍率から出る
    const ends = await page.evaluate(() => { state.demoSpeed = 60; return [restEndMs(), state.rest.startAt + state.rest.durationMs / 60]; });
    expect(ends[0]).toBe(ends[1]);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("休みは何も止めない：休みの間も依頼を選んで送り出せる。送り出したら休みは終わり、砂時計は遠征の砂になる", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    await settled(page);
    expect(await page.evaluate(() => state.rest)).not.toBeNull();
    await departQuest(page, "隣の酒場に買い出し", "等倍");
    expect(await page.evaluate(() => state.rest), "送り出したら休みは終わる").toBeNull();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem(STORAGE_KEY)).rest), "保存も畳まれる").toBeNull();
    expect(await page.evaluate(() => state.expeditions.length)).toBe(1);
    await page.waitForFunction(() => route === "home" && !!document.querySelector(".room-stage"), undefined, { timeout: 15_000, polling: 50 });
    // 砂時計は遠征の残りを見せる（P-053）
    await settled(page);
    expect(await remainNow(page)).toBeGreaterThan(0);
    expect(await remainNow(page)).toBeLessThanOrEqual(1);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("受付嬢の一言：始まりは吹き出しから窓で聞く（窓を閉じたら吹き出しが消える）。休みの間は窓にも始まりが出る。新しい仕組みは作らない（窓は P-050 のまま）", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    await settled(page);
    await bubble(page).click({ force: true });
    await page.waitForFunction(() => route === "notices", undefined, { timeout: 15_000, polling: 50 });
    const speech = page.locator('[data-reception-window] .speech');
    await expect(speech).toHaveText("少し休みましょう。砂が落ちきるまで。");
    // 窓を閉じる＝聞いた
    await page.evaluate(() => setRoute("home"));
    await page.waitForFunction(() => route === "home" && !!document.querySelector(".room-stage"), undefined, { timeout: 15_000, polling: 50 });
    expect(await page.evaluate(() => state.rest.startSeen)).toBe(true);
    await expectBubbleFromRestOnly(page, false, "聞いたら休みの吹き出しは消える");
    expect(await page.evaluate(() => state.rest), "休みは続いている").not.toBeNull();
    // 休みのあいだに受付嬢の窓を開き直せば、始まりがまた出る（受付嬢の一言は窓の頭。未開封の報告書があるときは、そちらを先に言う）
    await page.evaluate(() => openHomeNotices());
    await expect(page.locator('[data-reception-window] .speech')).toHaveText("少し休みましょう。砂が落ちきるまで。");
    await page.evaluate(() => setRoute("home"));
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("5分（倍率を掛けた時間）で終わり、終わりの一言が出る。聞いたら休みは畳まれる。音・知らせは出さない", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    await settled(page);
    // 窓を一度閉じて聞いた状態にしておく（終わりで吹き出しがまた出ることを見る）
    await page.evaluate(() => { openHomeNotices(); setRoute("home"); });
    await expectBubbleFromRestOnly(page, false, "聞いた");
    // 砂が落ちきる時刻まで進める（毎秒の見回りが描き直す）
    await page.evaluate(() => { state.rest.startAt = Date.now() - state.rest.durationMs / getDemoSpeed() + 1500; });
    await page.waitForFunction(() => Date.now() >= restEndMs(), undefined, { timeout: 8000, polling: 100 });
    await page.waitForFunction(() => restNoticePending(), undefined, { timeout: 5000, polling: 100 });
    await expectBubbleFromRestOnly(page, true, "終わったら吹き出しがまた出る");
    expect(await remainNow(page)).toBe(0);
    await expect(page.locator('.room-part[data-part="hourglass"] .hg-stream')).toHaveCount(0);
    await bubble(page).click({ force: true });
    await page.waitForFunction(() => route === "notices", undefined, { timeout: 15_000, polling: 50 });
    await expect(page.locator('[data-reception-window] .speech')).toHaveText("お休み、おしまいです。次の依頼、見てみますか？");
    expect(await page.evaluate(() => state.rest?.endSeen), "窓にいるあいだはまだ畳まない").toBe(false);
    await page.evaluate(() => setRoute("home"));
    await page.waitForFunction(() => route === "home" && !!document.querySelector(".room-stage"), undefined, { timeout: 15_000, polling: 50 });
    expect(await page.evaluate(() => state.rest), "終わりを聞いたら休みは畳まれる").toBeNull();
    await expectBubbleFromRestOnly(page, false, "終わりを聞いたら休みの吹き出しは消える");
    // 音を鳴らさない・通知を出さない
    expect(await page.evaluate(() => document.querySelectorAll("audio").length)).toBe(0);
    expect(await page.evaluate(() => typeof Notification === "undefined" ? "none" : Notification.permission)).not.toBe("granted");
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("再読み込みしても休みが続く：残りが合い、窓には始まりの一言", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    await settled(page);
    const startAt = await page.evaluate(() => { state.rest.startAt = Date.now() - 60 * 1000; saveState(); return state.rest.startAt; });
    await page.reload();
    await page.waitForFunction(() => document.readyState === "complete" && typeof render === "function" && !!document.querySelector(".room-stage"), undefined, { timeout: 30_000, polling: 50 });
    expect(await page.evaluate(() => state.rest?.startAt)).toBe(startAt);
    const r = await remainNow(page);
    expect(r, "1分たった5分の休み＝残り約0.8").toBeGreaterThan(0.75);
    expect(r).toBeLessThan(0.85);
    await expect(bubble(page)).toHaveCount(1);
    await page.evaluate(() => openHomeNotices());
    await expect(page.locator('[data-reception-window] .speech')).toHaveText("少し休みましょう。砂が落ちきるまで。");
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("古いセーブ（休みの鍵が無い）・崩れた鍵は、休んでいないことになる", async ({ page }) => {
    const errors = await ready(page);
    for (const bad of [undefined, null, "x", { startAt: "a" }, { startAt: 1, durationMs: -5 }]) {
      await page.evaluate((bad) => {
        const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (bad === undefined) delete s.rest; else s.rest = bad;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      }, bad);
      await page.reload();
      await page.waitForFunction(() => document.readyState === "complete" && typeof render === "function" && !!document.querySelector(".room-stage"), undefined, { timeout: 30_000, polling: 50 });
      expect(await page.evaluate(() => state.rest), JSON.stringify(bad)).toBeNull();
      expect(await remainNow(page)).toBeNull();
    }
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("動きを減らす設定では、返す動きなしで休みの砂に切り替わる（満杯・筋は静止）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await ready(page);
    const id = await returnedReport(page);
    await readAndClose(page, id);
    expect(await page.evaluate(() => roomHourglass.flipping), "回さない").toBe(false);
    await page.waitForFunction(() => roomHourglassRemain() > 0.97, undefined, { timeout: 5000, polling: 50 });
    const t = await page.evaluate(() => document.querySelector('.room-part[data-part="hourglass"] .hg-glass').style.transform);
    expect(t === "" || t === "none" || t === "rotate(0deg)").toBe(true);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("運営不能（畳まれたギルド）では始まらない", async ({ page }) => {
    const errors = await ready(page);
    const id = await returnedReport(page);
    await page.evaluate((i) => { openReport(i); state.gameOver = true; restBegin(); }, id);
    expect(await page.evaluate(() => state.rest)).toBeNull();
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
});
