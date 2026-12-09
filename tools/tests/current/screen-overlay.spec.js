// 重ね窓（2026-12-03・P-033）。ホーム以外の画面は、部屋の絵の上に重ねる窓で開く。閉じると部屋に戻る。
// ★ 窓の大きさ・色・出方は仮＝作者未確認。ここで見るのは「開く／閉じる／部屋が残る」（2026-12-05・P-038：帯を消したので、帯を隠さない検査は要らなくなった）。画面の中身は見ない（変えていない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, seedClearedQuests, seedFirstReport } = require("../helpers/app");

const overlay = (page) => page.locator("#screenOverlay");

test.describe("重ね窓（P-033）", () => {
  test("部屋の物（掲示板・本棚・本）を押すと、対応の画面が重ね窓で開く。窓の下には部屋だけが残る", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await expect(overlay(page)).toBeHidden();
    await expect(page.locator("#screenBody")).toBeEmpty();
    await expect(page.locator("#app .sticky-note")).toHaveCount(1); // ホームの全体（部屋の上の付箋）は窓が閉じているときだけ（P-050：部屋の下の受付嬢の欄は消えたので、付箋で見る）

    await page.locator('[data-room-object="board"]').click({ force: true });
    expect(await page.evaluate(() => route)).toBe("quests");
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("#screenBody .quest-card").first()).toBeVisible(); // 画面の中身は窓の中
    await expect(page.locator("#app .quest-card")).toHaveCount(0);                // ホーム側（#app）には描かない
    await expect(page.locator("#app .room-stage")).toHaveCount(1);                // 部屋は下に残る
    await expect(page.locator("#app .sticky-note")).toHaveCount(0);                 // 札やカード類は二重に持たない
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

  test("ペン→システムメニューの「報告メモ」・書類の「帳簿」「名簿」も窓で開く（ペンはメニューの窓を開く＝P-038）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="pen"]').click({ force: true });
    expect(await page.evaluate(() => route)).toBe("menu");
    await expect(overlay(page)).toBeVisible();
    await page.locator("[data-system-menu-memo]").click();
    expect(await page.evaluate(() => route)).toBe("observations");
    await expect(overlay(page)).toBeVisible();
    await page.locator("#screenClose").click();
    await seedFirstReport(page); // 書類は開いた帳面の上＝最初の報告書が届いてから（P-055）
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
      await expect(page.locator("#app .sticky-note"), `${i}: ホームの全体が戻る`).toHaveCount(1);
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

  test("窓が開いていても、ペンは窓の下になる＝メニューへは窓を閉じてから（帯もバッジも無い。P-038）", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 844 });
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="board"]').click({ force: true });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.querySelectorAll("#recorderBadge, .sidebar, .topbar").length)).toBe(0);
    // 窓の外（暗い所）を押すと閉じて、ペンを押すとメニューの窓が開く
    await page.mouse.click(5, 5);
    expect(await page.evaluate(() => route)).toBe("home");
    await page.locator('[data-room-object="pen"]').click({ force: true });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => route)).toBe("menu");
    expect(await page.evaluate(() => !!document.querySelector("#screenBody .recorder-badge-name"))).toBe(true); // 紙片がメニューの中にある
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    expect(errors).toEqual([]);
  });

  test("スマホの幅：窓は画面の下から出て高さは約8割。帯が無いので窓の上は部屋が見える", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="board"]').click({ force: true });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      return { wTop: w.top, wBottom: w.bottom, wH: w.height, vh: window.innerHeight };
    });
    expect(m.wBottom).toBeCloseTo(m.vh, 0);                    // 下の端に付く
    expect(m.wH / m.vh).toBeGreaterThan(0.7);                  // 高さは画面の約8割
    expect(m.wH / m.vh).toBeLessThan(0.9);
    expect(m.wTop, "窓の上に部屋が見える").toBeGreaterThan(40);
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

  test("PC の幅：窓は画面の真ん中（左の帯が無いので、横は画面全体の真ん中）", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = await freshPage(page);
    await interview(page);
    await page.locator('[data-room-object="board"]').click({ force: true });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      return { wL: w.left, wR: w.right, wT: w.top, wB: w.bottom, vw: window.innerWidth, vh: window.innerHeight };
    });
    expect(m.wL).toBeGreaterThanOrEqual(0);
    expect(m.wR).toBeLessThanOrEqual(m.vw);
    expect(m.wT).toBeGreaterThan(0);
    expect(m.wB).toBeLessThan(m.vh);
    expect(Math.abs((m.wL + m.wR) / 2 - m.vw / 2)).toBeLessThan(2); // 画面の真ん中
    expect(errors).toEqual([]);
  });

  // ── P-049：部屋の絵と同じ行き先の欄を、ホームの下から無くした ──
  test("書類の山：届いた報告書の一覧が重ね窓で開く（直近3通・開封する／読み返す・まだ届いていません）。ホームの下に報告書棚は無い", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    // 何も届いていないとき（文は欄のときのまま）
    await expect(page.locator("#reportShelf"), "ホームの下に報告書棚の欄が残っている").toHaveCount(0);
    // ★ P-055：書類の山は最初の報告書が届くまで置かれていない（枠が無い）。何も届いていない窓の中身は route で直に開いて確かめる
    await expect(page.locator('[data-room-object="pile"]'), "報告書が届く前は書類の山の枠が無い").toHaveCount(0);
    await page.evaluate(() => setRoute("reports"));
    expect(await page.evaluate(() => route)).toBe("reports");
    await expect(overlay(page)).toBeVisible();
    await expect(page.locator("#screenBody #reportShelf")).toContainText("報告書棚");
    await expect(page.locator("#screenBody .empty")).toHaveText("まだ報告書は届いていません。");
    await expect(page.locator("#app #reportShelf"), "窓の中だけ。ホーム側（#app）には描かない").toHaveCount(0);
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await expect(overlay(page)).toBeHidden();
    await expect(page.locator("#screenBody")).toBeEmpty();

    // 4通届いたら新しい順に3通だけ。未開封は「開封する」・開封済みは「読み返す」
    await seedClearedQuests(page, ["quest_tavern_errand", "quest_guild_cleanup", "quest_herb", "quest_signpost"]);
    await page.evaluate(() => { state.reports.forEach((r, i) => { r.opened = i === 1; }); saveState(); render(); });
    await page.locator('[data-room-object="pile"]').click({ force: true });
    await expect(page.locator("#screenBody .report-card")).toHaveCount(3);
    expect(await page.locator("#screenBody .report-card button").allInnerTexts()).toEqual(["開封する", "読み返す", "開封する"]);
    expect(await page.evaluate(() => [...document.querySelectorAll("#screenBody .report-card h3")].map((e) => e.innerText)))
      .toEqual(await page.evaluate(() => state.reports.slice(0, 3).map((r) => r.title ?? getQuest(r.questId)?.title ?? "報告書")));
    // 読了の封蝋（.stamped）も窓の中で出る（欄のときと同じ。CSS は #app に限っていない）
    await page.evaluate(() => { state.reports[1].readStampAt = Date.now(); saveState(); render(); });
    await expect(page.locator("#screenBody .report-card.stamped")).toHaveCount(1);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector("#screenBody .report-card.stamped"), "::after").content)).toBe('"読了"');
    // 「開封する」を押すと、その報告書を読む画面が同じ窓で開く
    await page.locator("#screenBody .report-card button").first().click();
    expect(await page.evaluate(() => route)).toBe("report");
    await expect(overlay(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("部屋の下：ギルドの財布の欄は無い（所持金と棚は帳簿の窓にある）。受付嬢の欄も無い（P-050）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await page.evaluate(() => { state.moneyLedger = [{ amount: -30, label: "酒樽の代金" }]; saveState(); render(); });
    await seedFirstReport(page); // 書類は開いた帳面の上＝最初の報告書が届いてから（P-055）
    await expect(page.locator("#app .wallet-card")).toHaveCount(0);
    await expect(page.locator("#app [data-money]")).toHaveCount(0);
    await expect(page.locator("#app .wallet-stock")).toHaveCount(0);
    await expect(page.locator("#app .reception")).toHaveCount(0); // 受付嬢の欄は P-050 で窓へ移した（受付嬢を押して開く窓の中。home-notices.spec.js）
    await page.locator('[data-room-object="papers"]').click({ force: true });
    await page.locator(".room-bubble-item", { hasText: "帳簿" }).click();
    await expect(page.locator("#screenBody .wallet-card [data-money]")).toHaveCount(1);
    await expect(page.locator("#screenBody .wallet-ledger")).toContainText("酒樽の代金");
    await expect(page.locator("#screenBody .wallet-stock")).toHaveCount(1); // 棚の1行（在庫）も帳簿の窓へ
    expect(errors).toEqual([]);
  });
});
