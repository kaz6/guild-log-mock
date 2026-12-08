// システムメニューと部屋のペン（2026-12-05・P-038。前身は記録員バッジの試験＝P-031／P-035）。
// 画面上の帯（✦・題・記録員バッジ）を消し、メニューの入口を部屋のペンにした。
// ★ 「入口は部屋のペン／帯もバッジも画面のどこにも無い／持っていないあいだは報告メモだけ／最初の綴じの促しはペンを指す」を見る。
//   ★ 「記録を綴じる」の入口はメニューだけ（ホームのカード・ペンの吹き出しには無い）という P-035 の決まりは保つ。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, openNotice } = require("../helpers/app");
// 最初の綴じの促し（#bindPrompt）は、P-050 で部屋の下から受付嬢の窓の知らせになった。窓を開いて数え、閉じてホームへ戻す（開かずに「無い」を見ると、出ていても素通りする）
const bindPromptCount = async (page) => {
  await openNotice(page, "bind");
  const n = await page.locator("#bindPrompt").count();
  await page.evaluate(() => setRoute("home"));
  return n;
};

const BAND = ["#recorderBadge", "#recorderBadgeRoot", ".sidebar", ".topbar", ".brand", "#viewTitle", "#resetButton"];
const bandCount = (page) => page.evaluate((sels) => sels.map((s) => document.querySelectorAll(s).length), BAND);
const openReport = (page, id) => page.evaluate((rid) => {
  const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 1, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
  r.id = rid; r.opened = true;
  state.reports.unshift(r); render();
}, id);
const penClick = (page) => page.locator('[data-room-object="pen"]').click({ force: true });
const penState = (page) => page.evaluate(() => {
  const b = document.querySelector('[data-room-object="pen"]');
  const f = b?.querySelector(".room-frame");
  return { next: b?.classList.contains("next") ?? false, nudge: b?.classList.contains("nudge") ?? false, anim: f ? getComputedStyle(f).animationName : null, pool: document.querySelector(".room-pool")?.dataset.target ?? "" };
});

test.describe("システムメニューと部屋のペン（P-038）", () => {
  test("帯もバッジも画面のどこにも無い（面接の前後・どの画面でも）。画面の題の語も出ない", async ({ page }) => {
    const errors = await freshPage(page);
    expect(await bandCount(page), "面接の画面").toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(await page.evaluate(() => document.body.innerText)).not.toContain("Record Keeper Desk");
    await interview(page);
    expect(await bandCount(page), "ホーム").toEqual([0, 0, 0, 0, 0, 0, 0]);
    for (const r of ["quests", "adventurers", "observations", "ecology", "ledger", "menu"]) {
      await page.evaluate((x) => { setRoute(x); }, r);
      await page.waitForTimeout(150);
      expect(await bandCount(page), r).toEqual([0, 0, 0, 0, 0, 0, 0]);
      const text = await page.evaluate(() => document.body.innerText);
      expect(text, `${r}：帯の語`).not.toContain("Record Keeper Desk");
      expect(text, `${r}：今回の検証`).not.toContain("今回の検証");
    }
    // 窓は画面の上いっぱいから（帯の分の余白が無い）
    const top = await page.evaluate(() => document.querySelector(".screen-overlay").getBoundingClientRect().top);
    expect(top).toBe(0);
    expect(errors).toEqual([]);
  });

  test("ペンを押すとシステムメニュー（重ね窓）が開く。上から 記録員の紙片／記録を綴じる／報告メモ。吹き出しは出ない。もう一度押す・×・窓の外・Esc で閉じる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page, "カズ");
    const overlay = page.locator("#screenOverlay");
    await expect(overlay).toBeHidden();
    await expect(page.locator('button[data-room-object="pen"]')).toHaveCount(1);
    await penClick(page);
    await expect(overlay).toBeVisible();
    expect(await page.evaluate(() => route)).toBe("menu");
    await expect(page.locator(".room-bubble")).toHaveCount(0);
    const body = page.locator("#screenBody");
    await expect(body.locator(".recorder-badge-role")).toHaveText("記録員");
    await expect(body.locator(".recorder-badge-name")).toHaveText("カズ");
    await expect(body.locator(".recorder-badge-date")).toContainText("就任");
    await expect(body.locator("#bindCard h3")).toHaveText("記録を綴じる");
    await expect(body.getByRole("button", { name: "記録を綴じる", exact: true })).toBeVisible();
    await expect(body.locator("[data-system-menu-memo]")).toHaveText("報告メモ");
    // 並びは 紙片 → 記録を綴じる → 報告メモ。メニューに足したのはこの3つだけ（設定・音・保存の消去などは無い）
    expect(await body.locator("section.card").count()).toBe(3);
    expect(await body.locator("section.card").evaluateAll((els) => els.map((e) => e.classList.contains("system-menu-slip") ? "slip" : e.id === "bindCard" ? "bind" : e.classList.contains("system-menu-memo") ? "memo" : "?"))).toEqual(["slip", "bind", "memo"]);
    // 閉じ方：× ／ 窓の外 ／ Esc
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await penClick(page);
    await page.mouse.click(5, 5);
    expect(await page.evaluate(() => route), "窓の外").toBe("home");
    await penClick(page);
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => route)).toBe("home");
    // 報告メモを押すと報告メモの画面（ペンの目次にあったときと同じ先）に替わり、× でホームへ
    await penClick(page);
    await body.locator("[data-system-menu-memo]").click();
    expect(await page.evaluate(() => route)).toBe("observations");
    await expect(overlay).toBeVisible();
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    expect(errors).toEqual([]);
  });

  test("メニューの「記録を綴じる」で綴じた日時が変わる。ホームのカード・ペンには綴じる入口が無い（P-035）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await openReport(page, "report_menu_bind");
    // ホーム：綴じるカードも、綴じるボタンも無い。ペンの吹き出しも無い
    await expect(page.locator("#bindCard")).toHaveCount(0);
    expect(await page.evaluate(() => [...document.querySelectorAll("#app button")].filter((b) => b.textContent.includes("記録を綴じる")).length)).toBe(0);
    await expect(page.locator(".room-bubble")).toHaveCount(0);
    // 受付嬢の促しの文はホームに残っている（文は変えていない）。ボタンは無い
    await openNotice(page, "bind"); // P-050：受付嬢の窓の知らせ
    await expect(page.locator("#bindPrompt")).toContainText("最初の報告書、お疲れさまでした。記録は、区切りのいいところで綴じておくといいですよ。");
    await expect(page.locator("#bindPrompt")).toContainText("綴じておけば、あとで何かあっても、そこまでは戻れますから。");
    await expect(page.locator("#bindPrompt button")).toHaveCount(0);
    await page.evaluate(() => setRoute("home"));
    // メニューから綴じる
    expect(await page.evaluate(() => readBoundBooks().length)).toBe(0);
    await penClick(page);
    await expect(page.locator("#bindCard .status-pill")).toHaveCount(0);
    await page.getByRole("button", { name: "記録を綴じる", exact: true }).click();
    const first = await page.evaluate(() => readBoundBooks().map((b) => b.boundAt));
    expect(first.length).toBe(1);
    await expect(page.locator("#bindCard .status-pill")).toContainText("最後に綴じた記録");
    await expect(page.locator("#bindCard .bind-notice")).toHaveText("ここまでの記録を綴じた。");
    expect(await page.evaluate(() => route), "綴じてもメニューは開いたまま").toBe("menu");
    // もう一度綴じると日時が進み、前の1冊は裏へ下がる（綴じる処理は変えていない）
    await page.waitForTimeout(20);
    await page.getByRole("button", { name: "記録を綴じる", exact: true }).click();
    const second = await page.evaluate(() => readBoundBooks().map((b) => b.boundAt));
    expect(second.length).toBe(2);
    expect(second[0]).toBeGreaterThan(first[0]);
    expect(second[1]).toBe(first[0]);
    // 閉じてホームへ戻ると、綴じた一行は捨てられ、促し（一度も綴じていない間だけ）も消える
    await page.locator("#screenClose").click();
    expect(await bindPromptCount(page), "促しは消えた").toBe(0);
    expect(errors).toEqual([]);
  });

  test("バッジを持っていないあいだ（面接の途中・運営不能で返却のあと）：メニューは報告メモだけ。紙片も綴じる入口も無い（P-038。入口はペンのまま）", async ({ page }) => {
    const errors = await freshPage(page);
    // 面接の途中：持っていない。ホームも描かないので、ペンもメニューも無い
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(false);
    await page.evaluate(() => { setRoute("menu"); });
    await expect(page.locator("#screenOverlay")).toBeHidden();
    await expect(page.getByRole("button", { name: "記録を綴じる" })).toHaveCount(0);
    await page.evaluate(() => { setRoute("home"); });
    // 就任したら持つ
    await interview(page);
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(true);
    // 運営不能：受付嬢の言葉を読み進める。最後のページ「あ、記録員バッジは返却してくださいね。」まではバッジを持っている
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "もう借りられないところで、また赤字になった" }; setRoute("home"); });
    for (let i = 0; i < 12; i++) {
      const next = page.locator('[data-window="gameOverReception"] ~ .button-row .window-next');
      if (!(await next.count())) break;
      expect(await page.evaluate(() => hasRecorderBadge()), `${i + 1}ページ目`).toBe(true);
      await next.click();
    }
    await expect(page.locator('[data-window="gameOverReception"]')).toContainText("あ、記録員バッジは返却してくださいね。");
    // 返却のあと：持っていない。ペンは押せて、メニューは報告メモだけ
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(false);
    await expect(page.getByRole("button", { name: "記録を綴じる" })).toHaveCount(0);
    // P-050：運営不能の受付嬢の言葉は、自動で開いた受付嬢の窓の中で読む。読み終えたら窓を閉じて、部屋のペンを押す
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await penClick(page);
    await expect(page.locator("#screenOverlay")).toBeVisible();
    expect(await page.evaluate(() => route)).toBe("menu");
    const body = page.locator("#screenBody");
    await expect(body.locator("section.card")).toHaveCount(1);
    await expect(body.locator("[data-system-menu-memo]")).toHaveText("報告メモ");
    await expect(body.locator(".recorder-badge-role")).toHaveCount(0);
    await expect(body.locator("#bindCard")).toHaveCount(0);
    await expect(body.getByRole("button", { name: "記録を綴じる" })).toHaveCount(0);
    await body.locator("[data-system-menu-memo]").click();
    expect(await page.evaluate(() => route)).toBe("observations");
    expect(errors).toEqual([]);
  });

  test("最初の綴じの促しが出ているあいだ、ペンに光だまりが寄り、約8秒押されないと縁取りが明滅する。押すと数え直し、綴じたら止まる（P-038・仮）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    // 付箋が貼られているあいだは付箋の段を先にする（面接のあとは掲示板）
    expect(await penState(page)).toMatchObject({ next: false, pool: "board" });
    await openReport(page, "report_nudge");
    await page.evaluate(() => { state.stickyDismissed = {}; render(); });
    // 最初の報告書を開いた直後：「届いた報告書を読んでみましょう」は済み、促しが出ていて、ペンが次の物
    expect(await page.evaluate(() => currentStickyNote()?.id ?? null)).toBeNull();
    expect(await bindPromptCount(page), "促しが出ている").toBe(1);
    expect(await penState(page)).toMatchObject({ next: true, nudge: false, pool: "pen" });
    const cfg = await page.evaluate(() => ({ ms: ROOM_NEXT.nudgeMs, period: ROOM_NEXT.nudgePeriodMs }));
    expect(cfg).toEqual({ ms: 8000, period: 2500 });
    // 約8秒たつと明滅（ペンの縁取りだけ）
    await page.waitForTimeout(cfg.ms + 900);
    expect(await penState(page)).toMatchObject({ next: true, nudge: true, anim: "room-nudge" });
    // 押す（メニューが開く）→ 閉じて戻ると数え直し
    await penClick(page);
    expect(await page.evaluate(() => route)).toBe("menu");
    await page.locator("#screenClose").click();
    await page.waitForTimeout(300);
    expect(await penState(page), "戻った直後は数え直し").toMatchObject({ next: true, nudge: false });
    // 綴じたら促しが消え、ペンの目印も出ない
    await penClick(page);
    await page.getByRole("button", { name: "記録を綴じる", exact: true }).click();
    await page.locator("#screenClose").click();
    expect(await bindPromptCount(page), "促しは消えた").toBe(0);
    await page.waitForTimeout(300);
    expect(await penState(page)).toMatchObject({ next: false, nudge: false, pool: "" });
    expect(errors).toEqual([]);
  });

  test("付箋が貼られている段は付箋を先にする。促しが出ていても、付箋の段のあいだはペンを光らせない", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await openReport(page, "report_sticky_first");
    // 生態目録に最初の生き物が出た段（付箋「生態目録に、観察を書き込んでみましょう」）。促しはまだ出ている
    await page.evaluate(() => {
      state.ecologyRecord = { er_t: { id: "er_t", target: "森喰い兎", name: null, nameDraft: "", nameConfirmedAt: null, area: "", category: "", confirmed: [], guess: "", nextCheck: "", legacy: "" } };
      state.stickyDismissed = {}; saveState(); render();
    });
    expect(await page.evaluate(() => currentStickyNote()?.id ?? null)).toBe("firstCreature");
    expect(await bindPromptCount(page), "促しが出ている").toBe(1);
    expect(await penState(page)).toMatchObject({ next: false, pool: "book" });
    // 付箋を剝がすと、促しが出ているのでペンが次の物
    await page.locator(".sticky-note").click();
    await page.waitForTimeout(300);
    expect(await penState(page)).toMatchObject({ next: true, pool: "pen" });
    expect(errors).toEqual([]);
  });

  test("動きを減らす設定：ペンは明滅せず、太い縁取りのまま（P-038）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await freshPage(page);
    await interview(page);
    await openReport(page, "report_nudge_rm");
    await page.waitForTimeout(400);
    expect(await penState(page)).toMatchObject({ next: true, pool: "pen" });
    await page.evaluate(() => { ROOM_NEXT.nudgeMs = 300; roomNextRestart(); });
    await page.waitForTimeout(800);
    const got = await page.evaluate(() => {
      const f = document.querySelector('[data-room-object="pen"] .room-frame');
      return { nudge: document.querySelector('[data-room-object="pen"]').classList.contains("nudge"), anim: getComputedStyle(f).animationName, border: getComputedStyle(f).borderTopWidth };
    });
    expect(got.nudge).toBe(true);
    expect(got.anim).toBe("none");
    expect(got.border).toBe("3px");
    expect(errors).toEqual([]);
  });

  test("運営不能になって、綴じた記録へ戻り、また運営不能になっても、会話は最初から。返却のページまで紙片と綴じる入口がメニューにある（P-035）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    const readToEnd = async () => {
      for (let i = 0; i < 12; i++) {
        const next = page.locator('[data-window="gameOverReception"] ~ .button-row .window-next');
        if (!(await next.count())) break;
        await next.click();
      }
    };
    await penClick(page);
    await page.getByRole("button", { name: "記録を綴じる", exact: true }).click(); // 戻り先を1冊作る
    await page.locator("#screenClose").click();
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "もう借りられないところで、また赤字になった" }; setRoute("home"); });
    await readToEnd();
    expect(await page.evaluate(() => hasRecorderBadge()), "返却のあと").toBe(false);
    await page.evaluate(() => { restoreBoundRecord(); }); // 綴じた記録まで戻る（運営不能でなくなる）
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(true);
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "また赤字になった" }; setRoute("home"); });
    // 2回目の運営不能：最初のページではバッジを持っている（前の会話の「最後のページ」が残っていない）
    await expect(page.locator('[data-window="gameOverReception"]')).toContainText("少し無駄遣いし過ぎちゃいましたかねぇ");
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(true);
    await readToEnd();
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(false);
    expect(errors).toEqual([]);
  });

  test("運営不能の「最初からやり直す」は、?dev=1 なし（Mock初期化のボタンが画面に無い）でも動く", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    // ?dev=1 を外して開き直す（保存は残る）
    await page.goto(require("../helpers/app").PLAIN_URL);
    await page.waitForTimeout(400);
    await expect(page.locator("#resetButton")).toHaveCount(0);
    await expect(page.locator("[data-room-dev-reset-mock]")).toHaveCount(0);
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "もう借りられないところで、また赤字になった" }; saveState(); setRoute("home"); });
    // 綴じた記録が無い：最初しかない
    await expect(page.locator(".game-over-card")).toContainText("綴じた記録は一冊も無い");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "最初からやり直す", exact: true }).click();
    await page.waitForTimeout(400);
    // 保存が消えて、面接に戻る
    expect(await page.evaluate(() => state.player?.interviewDone === true)).toBe(false);
    expect(await page.evaluate(() => state.gameOver ? true : false)).toBe(false);
    await expect(page.locator(".speech-window").first()).toBeVisible(); // 面接の会話の窓（最初から）
    expect(errors).toEqual([]);
  });

  test("スマホの幅：帯は無く、メニューは画面の中に収まり、「記録を綴じる」が押せる位置にある", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    const errors = await freshPage(page);
    await interview(page);
    expect(await bandCount(page)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    await penClick(page);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      const btn = [...document.querySelectorAll("#screenBody button")].find((x) => x.textContent.trim() === "記録を綴じる");
      btn.scrollIntoView({ block: "center" });
      const r = btn.getBoundingClientRect();
      const hitBtn = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { l: w.left, r: w.right, t: w.top, b: w.bottom, vw: window.innerWidth, vh: window.innerHeight, btnHit: hitBtn === btn };
    });
    expect(m.l).toBeGreaterThanOrEqual(0);
    expect(m.r).toBeLessThanOrEqual(390);
    expect(m.b, "下の端に付く").toBeCloseTo(m.vh, 0);
    expect(m.btnHit, "記録を綴じるが押せる位置にある").toBe(true);
    expect(errors).toEqual([]);
  });
});
