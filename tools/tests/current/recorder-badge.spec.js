// 記録員バッジの置き場所（2026-12-03・P-031）。左下に浮く札をやめ、題の帯（.brand）の右端に丸い印として置く。
// ★ 「常に画面にある」（DECISION_LOG 2026-08-09）は保つ。就任前は出さない（本当のオープニングには無い）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview } = require("../helpers/app");

test.describe("記録員バッジ（P-031）", () => {
  test("就任前は出ない。就任すると題の帯に丸い印が出る。左下に浮いた札は無い", async ({ page }) => {
    const errors = await freshPage(page);
    await expect(page.locator("#recorderBadgeRoot")).toBeHidden();
    await interview(page);
    const badge = page.locator("#recorderBadge");
    await expect(badge).toBeVisible();
    // 題の帯（.brand）の中にあり、固定配置（画面に浮く）ではない
    expect(await page.evaluate(() => !!document.querySelector(".brand #recorderBadgeRoot"))).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("recorderBadgeRoot")).position)).not.toBe("fixed");
    // 絵（recorder-badge.png）が丸い印として出ていて、読み込めている
    const img = badge.locator("img.recorder-badge-img");
    await expect(img).toHaveAttribute("src", "assets/icons/recorder-badge.png");
    expect(await img.evaluate((el) => el.complete && el.naturalWidth)).toBe(256);
    // 「記録員」の札の文字は印の上に出ない
    expect((await badge.innerText()).trim()).toBe("");
    expect(errors).toEqual([]);
  });

  test("どの画面でも題の帯に印がある。本文・名簿に重ならない", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    for (const route of ["home", "quests", "adventurers", "observations", "ecology"]) {
      await page.evaluate((r) => { setRoute(r); }, route);
      await page.waitForTimeout(150);
      await expect(page.locator("#recorderBadge"), route).toBeVisible();
      const overlap = await page.evaluate(() => {
        const b = document.getElementById("recorderBadge").getBoundingClientRect();
        const brand = document.querySelector(".brand").getBoundingClientRect();
        const content = document.getElementById("app").getBoundingClientRect();
        const inside = b.top >= brand.top - 1 && b.bottom <= brand.bottom + 1 && b.right <= brand.right + 1;
        const hitsContent = !(b.bottom <= content.top || b.top >= content.bottom || b.right <= content.left || b.left >= content.right);
        return { inside, hitsContent };
      });
      expect(overlap.inside, `${route}: 題の帯の中`).toBe(true);
      expect(overlap.hitsContent, `${route}: 本文に重ならない`).toBe(false);
    }
    expect(errors).toEqual([]);
  });

  test("押すとシステムメニュー（重ね窓）が開き、紙片（記録員／名前／就任日）と「記録を綴じる」がある。もう一度押すと閉じる（P-035）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page, "カズ");
    const overlay = page.locator("#screenOverlay");
    await expect(overlay).toBeHidden();
    await page.locator("#recorderBadge").click();
    await expect(overlay).toBeVisible();
    expect(await page.evaluate(() => route)).toBe("menu");
    await expect(page.locator("#recorderBadge")).toHaveAttribute("aria-expanded", "true");
    // 紙片：以前バッジの下に開いていたものと同じ（記録員／名前／就任日）
    const body = page.locator("#screenBody");
    await expect(body.locator(".recorder-badge-role")).toHaveText("記録員");
    await expect(body.locator(".recorder-badge-name")).toHaveText("カズ");
    await expect(body.locator(".recorder-badge-date")).toContainText("就任");
    // 記録を綴じる：メニューの中にある
    await expect(body.locator("#bindCard h3")).toHaveText("記録を綴じる");
    await expect(body.getByRole("button", { name: "記録を綴じる", exact: true })).toBeVisible();
    // メニューに足したのは紙片と綴じるだけ（設定・音・保存の消去などは無い）
    expect(await body.locator("section.card").count()).toBe(2);
    // 前の浮く紙片は無い
    expect(await page.evaluate(() => document.getElementById("recorderBadgeCard"))).toBe(null);
    // バッジは窓に隠れない。もう一度押すと閉じてホームへ
    await page.locator("#recorderBadge").click();
    await expect(overlay).toBeHidden();
    expect(await page.evaluate(() => route)).toBe("home");
    await expect(page.locator("#recorderBadge")).toHaveAttribute("aria-expanded", "false");
    // × ／ 窓の外 ／ Esc でも閉じる（ほかの重ね窓と同じ）
    await page.locator("#recorderBadge").click();
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await page.locator("#recorderBadge").click();
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => route)).toBe("home");
    // ほかの画面が開いているときに押すと、メニューに替わる
    await page.locator('[data-room-object="board"]').click({ force: true });
    expect(await page.evaluate(() => route)).toBe("quests");
    await page.locator("#recorderBadge").click();
    expect(await page.evaluate(() => route)).toBe("menu");
    expect(errors).toEqual([]);
  });

  test("メニューの「記録を綴じる」で綴じた日時が変わる。ホームのカード・ペンの目次には綴じる入口が無い（P-035）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    // 最初の報告書を開いたあと（以前はこのときだけホームに綴じるカードが出ていた）
    await page.evaluate(() => {
      const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 1, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
      r.id = "report_menu_bind"; r.opened = true;
      state.reports.unshift(r); render();
    });
    // ホーム：綴じるカードも、綴じるボタンも無い。ペンの目次は報告メモだけ
    await expect(page.locator("#bindCard")).toHaveCount(0);
    expect(await page.evaluate(() => [...document.querySelectorAll("#app button")].filter((b) => b.textContent.includes("記録を綴じる")).length)).toBe(0);
    await page.locator('[data-room-object="pen"]').click({ force: true });
    await expect(page.locator(".room-bubble-item")).toHaveText(["報告メモ"]);
    await page.locator('[data-room-object="pen"]').click({ force: true });
    // 受付嬢の促しの文はホームに残っている（文は変えていない）。ボタンは無い
    await expect(page.locator("#bindPrompt")).toContainText("最初の報告書、お疲れさまでした。記録は、区切りのいいところで綴じておくといいですよ。");
    await expect(page.locator("#bindPrompt")).toContainText("綴じておけば、あとで何かあっても、そこまでは戻れますから。");
    await expect(page.locator("#bindPrompt button")).toHaveCount(0);
    // メニューから綴じる
    expect(await page.evaluate(() => readBoundBooks().length)).toBe(0);
    await page.locator("#recorderBadge").click();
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
    await expect(page.locator("#bindPrompt")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("バッジを持っていないあいだ（面接の途中・運営不能で返却のあと）は、バッジも、メニューも、綴じる入口も無い（P-035）", async ({ page }) => {
    const errors = await freshPage(page);
    // 受け取る前（面接の途中）：バッジが無く、メニューへも行けない
    await expect(page.locator("#recorderBadgeRoot")).toBeHidden();
    expect(await page.evaluate(() => { setRoute("menu"); return route; })).not.toBe("menu");
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(false);
    await expect(page.getByRole("button", { name: "記録を綴じる" })).toHaveCount(0);
    // 就任したら出る
    await interview(page);
    await expect(page.locator("#recorderBadge")).toBeVisible();
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(true);
    // 運営不能：受付嬢の言葉を読み進める。最後のページ「あ、記録員バッジは返却してくださいね。」まではバッジを持っている
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "もう借りられないところで、また赤字になった" }; setRoute("home"); });
    for (let i = 0; i < 12; i++) {
      const next = page.locator('[data-window="gameOverReception"] ~ .button-row .window-next');
      if (!(await next.count())) break;
      await expect(page.locator("#recorderBadge"), `${i + 1}ページ目`).toBeVisible();
      await next.click();
    }
    await expect(page.locator('[data-window="gameOverReception"]')).toContainText("あ、記録員バッジは返却してくださいね。");
    // 返却のあと：バッジが無く、メニューを開く手段もない
    await expect(page.locator("#recorderBadgeRoot")).toBeHidden();
    expect(await page.evaluate(() => hasRecorderBadge())).toBe(false);
    expect(await page.evaluate(() => { setRoute("menu"); return route; })).toBe("home");
    await expect(page.locator("#screenOverlay")).toBeHidden();
    // 綴じる入口はどこにも無い（ホームにも、ペンの目次にも）
    await expect(page.getByRole("button", { name: "記録を綴じる" })).toHaveCount(0);
    await page.locator('[data-room-object="pen"]').click({ force: true });
    await expect(page.locator(".room-bubble-item")).toHaveText(["報告メモ"]);
    expect(errors).toEqual([]);
  });

  test("促しが出ているあいだ、約8秒たつとバッジの縁取りが明滅を始める。綴じたら止まる。動きを減らす設定では明滅しない（P-035 追記2・仮）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    const nudging = () => page.evaluate(() => document.getElementById("recorderBadge").classList.contains("nudge"));
    const openReport = () => page.evaluate(() => {
      const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 1, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
      r.id = "report_nudge"; r.opened = true;
      state.reports.unshift(r); render();
    });
    // 促しが無いあいだ（最初の報告書を開く前）は明滅しない。.glowing（OP 再演出の受け皿）は使わない
    await page.waitForTimeout(1200);
    expect(await nudging()).toBe(false);
    await openReport();
    await expect(page.locator("#bindPrompt")).toBeVisible();
    expect(await nudging(), "出始めはまだ").toBe(false);
    expect(await page.evaluate(() => document.getElementById("recorderBadge").classList.contains("glowing"))).toBe(false);
    // 約8秒（ROOM_NEXT.nudgeMs）たつと明滅を始める
    await page.waitForTimeout(8300);
    expect(await nudging()).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("recorderBadge")).animationName)).toBe("recorder-badge-nudge");
    // 押す（ホームを離れる）と止まり、ホームに戻ると数え直す
    await page.locator("#recorderBadge").click();
    expect(await nudging()).toBe(false);
    await page.locator("#screenClose").click();
    expect(await nudging(), "戻った直後は数え直し").toBe(false);
    // 綴じたら促しが消えて、明滅も出ない
    await page.locator("#recorderBadge").click();
    await page.getByRole("button", { name: "記録を綴じる", exact: true }).click();
    await page.locator("#screenClose").click();
    await expect(page.locator("#bindPrompt")).toHaveCount(0);
    await page.waitForTimeout(8300);
    expect(await nudging()).toBe(false);
    expect(errors).toEqual([]);
  });

  test("動きを減らす設定：明滅せず、太い縁取りのまま（P-035 追記2）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await freshPage(page);
    await interview(page);
    await page.evaluate(() => {
      const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 1, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
      r.id = "report_nudge_rm"; r.opened = true;
      state.reports.unshift(r); render();
    });
    await page.waitForTimeout(8300);
    const got = await page.evaluate(() => {
      const b = document.getElementById("recorderBadge");
      const cs = getComputedStyle(b);
      return { nudge: b.classList.contains("nudge"), anim: cs.animationName, shadow: cs.boxShadow };
    });
    expect(got.nudge).toBe(true);
    expect(got.anim).toBe("none");
    expect(got.shadow).not.toBe("none");
    expect(errors).toEqual([]);
  });

  test("運営不能になって、綴じた記録へ戻り、また運営不能になっても、会話は最初から。返却のページまでバッジは出ている（P-035）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    const readToEnd = async () => {
      for (let i = 0; i < 12; i++) {
        const next = page.locator('[data-window="gameOverReception"] ~ .button-row .window-next');
        if (!(await next.count())) break;
        await next.click();
      }
    };
    await page.locator("#recorderBadge").click();
    await page.getByRole("button", { name: "記録を綴じる", exact: true }).click(); // 戻り先を1冊作る
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "もう借りられないところで、また赤字になった" }; setRoute("home"); });
    await readToEnd();
    await expect(page.locator("#recorderBadgeRoot")).toBeHidden(); // 返却のあと
    await page.evaluate(() => { restoreBoundRecord(); }); // 綴じた記録まで戻る（運営不能でなくなる）
    await expect(page.locator("#recorderBadge")).toBeVisible();
    await page.evaluate(() => { state.gameOver = { at: Date.now(), reason: "また赤字になった" }; setRoute("home"); });
    // 2回目の運営不能：最初のページではバッジを持っている（前の会話の「最後のページ」が残っていない）
    await expect(page.locator('[data-window="gameOverReception"]')).toContainText("少し無駄遣いし過ぎちゃいましたかねぇ");
    await expect(page.locator("#recorderBadge")).toBeVisible();
    await readToEnd();
    await expect(page.locator("#recorderBadgeRoot")).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("スマホの幅でも題の帯に印があり、メニューは画面の中に収まる", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    const errors = await freshPage(page);
    await interview(page);
    await expect(page.locator("#recorderBadge")).toBeVisible();
    // 印そのものは本文（#app）に重ならない（スマホ幅は題の帯が本文の上に縦に並ぶ）
    for (const route of ["home", "adventurers"]) {
      await page.evaluate((r) => { setRoute(r); }, route);
      await page.waitForTimeout(150);
      const hits = await page.evaluate(() => {
        const b = document.getElementById("recorderBadge").getBoundingClientRect();
        const c = document.getElementById("app").getBoundingClientRect();
        return !(b.bottom <= c.top || b.top >= c.bottom || b.right <= c.left || b.left >= c.right);
      });
      expect(hits, `${route}: 印が本文に重ならない`).toBe(false);
    }
    // メニュー（重ね窓）は画面の中に収まり、印は窓に隠れない（P-035）
    await page.locator("#recorderBadge").click();
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const w = document.querySelector(".screen-window").getBoundingClientRect();
      const b = document.getElementById("recorderBadge").getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      const btn = [...document.querySelectorAll("#screenBody button")].find((x) => x.textContent.trim() === "記録を綴じる");
      btn.scrollIntoView({ block: "center" });
      const r = btn.getBoundingClientRect();
      const hitBtn = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { l: w.left, r: w.right, vw: window.innerWidth, badgeHit: !!hit?.closest("#recorderBadge"), btnHit: hitBtn === btn };
    });
    expect(m.l).toBeGreaterThanOrEqual(0);
    expect(m.r).toBeLessThanOrEqual(390);
    expect(m.badgeHit, "印が窓に隠れていない").toBe(true);
    expect(m.btnHit, "記録を綴じるが押せる位置にある").toBe(true);
    expect(errors).toEqual([]);
  });
});
