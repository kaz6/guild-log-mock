// 重ね窓（2026-12-03・P-033）。ホーム以外の画面は、部屋の絵の上に重ねる窓で開く。閉じると部屋に戻る。
// ★ 窓の大きさ・色・出方は仮＝作者未確認。ここで見るのは「開く／閉じる／部屋が残る／帯を隠さない」。画面の中身は見ない（変えていない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, seedClearedQuests } = require("../helpers/app");

const overlay = (page) => page.locator("#screenOverlay");

test.describe("重ね窓（P-033）", () => {
  test("部屋の物（掲示板・本棚・本）を押すと、対応の画面が重ね窓で開く。窓の下には部屋だけが残る", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await expect(overlay(page)).toBeHidden();
    await expect(page.locator("#screenBody")).toBeEmpty();
    await expect(page.locator("#reportShelf")).toHaveCount(1); // ホームの全体（下の報告書棚）は窓が閉じているときだけ

    await page.locator('[data-room-object="board"]').click({ force: true });
    expect(await page.evaluate(() => route)).toBe("quests");
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("#screenBody .quest-card").first()).toBeVisible(); // 画面の中身は窓の中
    await expect(page.locator("#app .quest-card")).toHaveCount(0);                // ホーム側（#app）には描かない
    await expect(page.locator("#app .room-stage")).toHaveCount(1);                // 部屋は下に残る
    await expect(page.locator("#reportShelf")).toHaveCount(0);                    // 札やカード類は二重に持たない
    await page.locator("#screenClose").click();

    await page.locator('[data-room-object="shelf"]').click({ force: true });
    expect(await page.evaluate(() => route)).toBe("adventurers");
    await expect(page.locator("#screenBody .adventurer-card").first()).toBeVisible();
    await page.locator("#screenClose").click();

    await page.evaluate(() => {
      state.ecologyRecord = { er_t: { id: "er_t", target: "森喰い兎", name: null, nameDraft: "", nameConfirmedAt: null, area: "", category: "", confirmed: [], guess: "", nextCheck: "", legacy: "" } };
      saveState(); render();
    });
    await page.locator('[data-room-object="book"]').click({ force: true });
    expect(await page.evaluate(() => route)).toBe("ecology");
    await expect(overlay(page)).toBeVisible();
    expect(await page.evaluate(() => document.getElementById("screenBody").innerText.length)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test("ペンの目次の「報告メモ」・書類の「帳簿」「名簿」も窓で開く", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="pen"]').click({ force: true });
    await page.locator(".room-bubble-item", { hasText: "報告メモ" }).click();
    expect(await page.evaluate(() => route)).toBe("observations");
    await expect(overlay(page)).toBeVisible();
    await page.locator("#screenClose").click();
    await page.locator('[data-room-object="papers"]').click({ force: true });
    await page.locator(".room-bubble-item", { hasText: "帳簿" }).click();
    expect(await page.evaluate(() => route)).toBe("ledger");
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("#screenBody .paper-meters")).toContainText("所持金");
    expect(errors).toEqual([]);
  });

  test("× ・窓の外（暗い所）・Esc のどれでも閉じて、部屋（ホーム）に戻る。部屋は作り直さない", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.evaluate(() => { document.querySelector(".room-stage").dataset.mark = "same"; });
    const closers = [
      () => page.locator("#screenClose").click(),
      () => page.locator("#screenOverlay").click({ position: { x: 4, y: 4 } }),
      () => page.keyboard.press("Escape")
    ];
    for (const [i, close] of closers.entries()) {
      await page.locator('[data-room-object="board"]').click({ force: true });
      await expect(overlay(page), `${i}: 開く`).toBeVisible();
      await close();
      await expect(overlay(page), `${i}: 閉じる`).toBeHidden();
      expect(await page.evaluate(() => route), `${i}: route`).toBe("home");
      await expect(page.locator("#screenBody"), `${i}: 中身を捨てる`).toBeEmpty();
      await expect(page.locator("#reportShelf"), `${i}: ホームの全体が戻る`).toHaveCount(1);
      expect(await page.evaluate(() => document.querySelector(".room-stage").dataset.mark), `${i}: 部屋を作り直さない`).toBe("same");
    }
    expect(errors).toEqual([]);
  });

  test("窓の中で別の画面へ移れる（setRoute）。窓の中の送りは一番上から", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="shelf"]').click({ force: true });
    await page.evaluate(() => { const b = document.getElementById("screenBody"); b.scrollTop = b.scrollHeight; });
    expect(await page.evaluate(() => document.getElementById("screenBody").scrollTop)).toBeGreaterThan(0);
    await page.evaluate(() => setRoute("quests")); // 2026-12-03・P-034：上のボタンをやめたので、画面の中のつながり（setRoute）で移る
    expect(await page.evaluate(() => route)).toBe("quests");
    await expect(overlay(page)).toBeVisible();
    expect(await page.evaluate(() => document.getElementById("screenBody").scrollTop)).toBe(0);
    await page.locator("#screenClose").click();
    await expect(overlay(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("報告書を読む画面も同じ窓で開く", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await seedClearedQuests(page, ["quest_tavern_errand"]);
    const rid = await page.evaluate(() => state.reports[0]?.id ?? null);
    expect(rid, "報告書が積まれていない").not.toBeNull();
    await page.evaluate((id) => { state.activeReportId = id; setRoute("report"); }, rid);
    await page.waitForTimeout(300);
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("#screenBody .paper-sheet").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(overlay(page)).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("窓が開いているあいだ、エルシーの出迎えは始まらない。部屋に戻ったときに始まる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.evaluate(() => { roomElsieQueue("greet"); setRoute("quests"); });
    await page.waitForTimeout(1300); // 1秒ごとの描き直しが走っても
    expect(await page.evaluate(() => ({ pending: roomElsie.pending, scene: roomElsie.scene }))).toEqual({ pending: "greet", scene: null });
    await page.evaluate(() => setRoute("home"));
    expect(await page.evaluate(() => roomElsie.scene)).toBe("greet");
    expect(errors).toEqual([]);
  });

  test("窓を閉じて部屋に戻ると、次の物の明滅は数え直しになる（P-032。部屋が外れずに残るので、戻るときに当てる）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.evaluate(() => { ROOM_NEXT.nudgeMs = 400; });
    await page.locator('[data-room-object="board"]').click({ force: true }); // 次の物（掲示板）を押す＝数え直しの起点
    await page.waitForTimeout(900);                                          // 窓の中で閾値をこえる
    expect(await page.evaluate(() => roomState.nudge), "窓の中で明滅の時間がたった").toBe(true);
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => roomState.nudge), "戻ったら数え直し（止まっている）").toBe(false);
    await expect(page.locator('[data-room-object="board"].nudge')).toHaveCount(0);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => roomState.nudge), "数え直した時間がたてば、また明滅する").toBe(true);
    expect(errors).toEqual([]);
  });

  test("窓を閉じて部屋に戻ると、受付嬢はまたフェードで出る（P-015「ホームを開いたとき1回」）。なぞった位置は戻らず残る", async ({ page }) => {
    const errors = await freshPage(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.waitForTimeout(300);
    await interview(page);
    await page.waitForTimeout(2300); // 最初のフェードが終わるまで
    await page.evaluate(() => { document.querySelector(".room-scroll").scrollLeft = 120; });
    await page.waitForTimeout(150);
    await page.evaluate(() => setRoute("quests"));
    await page.waitForTimeout(2300);
    await page.evaluate(() => setRoute("home"));
    const back = await page.evaluate(() => ({ left: document.querySelector(".room-scroll").scrollLeft, cls: document.querySelector(".room-uk").className, uk: Number(getComputedStyle(document.querySelector(".room-uk")).opacity) }));
    expect(back.left, "なぞった位置は残る").toBe(120);
    expect(back.cls).toContain("fade");
    expect(back.uk, "出し直しの始まり").toBeLessThan(1);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector(".room-uk")).opacity)).toBe("1");
    expect(errors).toEqual([]);
  });

  test("スマホの幅：窓が開いていても記録員の印を押すとメニューの窓に替わり、印は窓に隠れない（P-035）", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 844 }); // 帯が1段で低い幅（窓が帯へはみ出しやすい）
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="board"]').click({ force: true });
    await page.waitForTimeout(300);
    await page.locator("#recorderBadge").click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => route)).toBe("menu");
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      const b = document.getElementById("recorderBadge").getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { badgeHit: !!hit?.closest("#recorderBadge"), wTop: w.top, badgeBottom: b.bottom, slip: !!document.querySelector("#screenBody .recorder-badge-name") };
    });
    expect(m.badgeHit, "印が窓に隠れている").toBe(true);
    expect(m.slip, "紙片がメニューの中にある").toBe(true);
    await page.locator("#recorderBadge").click(); // もう一度押すと閉じる
    expect(await page.evaluate(() => route)).toBe("home");
    expect(errors).toEqual([]);
  });

  test("スマホの幅：窓は画面の下から出て高さは約8割。上の帯（題・記録員の印）は隠さない", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="board"]').click({ force: true });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      const side = document.querySelector(".sidebar").getBoundingClientRect();
      const b = document.getElementById("recorderBadge").getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { wTop: w.top, wBottom: w.bottom, wH: w.height, vh: window.innerHeight, sideBottom: side.bottom, badgeHit: !!hit?.closest("#recorderBadge") };
    });
    expect(m.wBottom).toBeCloseTo(m.vh, 0);                    // 下の端に付く
    expect(m.wH / m.vh).toBeGreaterThan(0.7);                  // 高さは画面の約8割
    expect(m.wH / m.vh).toBeLessThan(0.9);
    expect(m.wTop).toBeGreaterThanOrEqual(m.sideBottom - 1);   // 上の帯に重ならない
    expect(m.badgeHit, "記録員の印が窓に隠れていない").toBe(true);
    // 窓の中だけが下へ送れる（ページは動かない）
    expect(await page.evaluate(() => { const b = document.getElementById("screenBody"); return b.scrollHeight > b.clientHeight; })).toBe(true);
    expect(errors).toEqual([]);
  });

  test("窓の中の画面は縮まない：下の出発確認まで高さがあり、「遠征開始」が押せる位置に出る", async ({ page }) => {
    // ★ 窓の高さに押し込められた格子の行は、overflow:hidden のカードを高さ2pxまで潰す（実際に起きた）。grid-auto-rows: max-content で防ぐ
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = await freshPage(page);
    await interview(page);
    await page.evaluate(() => { setRoute("quests"); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { selectQuest("quest_tavern_errand"); selectedAdventurerIds = ["adv_mina"]; render(); });
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const kids = [...document.getElementById("screenBody").children];
      const last = kids[kids.length - 1];
      const b = [...document.querySelectorAll("#screenBody button")].find((x) => x.textContent.trim() === "遠征開始");
      b.scrollIntoView({ block: "center" });
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { tooThin: kids.filter((k) => k.getBoundingClientRect().height < 20).length, lastH: last.getBoundingClientRect().height, hitsButton: hit === b };
    });
    expect(m.tooThin, "高さがほぼ無い子がいる（潰れている）").toBe(0);
    expect(m.lastH).toBeGreaterThan(100);
    expect(m.hitsButton, "遠征開始が別の物に隠れている").toBe(true);
    expect(errors).toEqual([]);
  });

  test("PC の幅：窓は本文の側の真ん中。左の帯は隠さない", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="board"]').click({ force: true });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      const side = document.querySelector(".sidebar").getBoundingClientRect();
      const b = document.getElementById("recorderBadge").getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { wL: w.left, wR: w.right, wT: w.top, wB: w.bottom, sideR: side.right, vw: window.innerWidth, vh: window.innerHeight, badgeHit: !!hit?.closest("#recorderBadge") };
    });
    expect(m.wL).toBeGreaterThanOrEqual(m.sideR);
    expect(m.wR).toBeLessThanOrEqual(m.vw);
    expect(m.wT).toBeGreaterThan(0);
    expect(m.wB).toBeLessThan(m.vh);
    expect(Math.abs((m.wL + m.wR) / 2 - (m.sideR + m.vw) / 2)).toBeLessThan(2); // 本文の側の真ん中
    expect(m.badgeHit).toBe(true);
    expect(errors).toEqual([]);
  });
});
