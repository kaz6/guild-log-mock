// 面接の受付嬢の立ち絵（2026-11-29・P-023）。
//
// ★ 絵は3枚（a＝面接中・口あき／b＝面接中・口とじ／c＝採用です）。面接の画面の枠（.interview-portrait）にだけ重ねて置き、
//   data-face の1枚だけ見せる。ほかの画面の受付嬢の枠は今のまま（立ち絵を入れない）。
// ★ P-059：口パク（段・ページが変わった直後に a を短く出して b に戻す）はやめた。面接中の顔は、表 PORTRAIT_FADE の「最初に出るとき」の顔のまま変わらない。
//   c に切り替わるのは台本の「合格です！」を含むページから（ページ番号ではなく窓の中身で見る）。面接の終わりまで c のまま。
// ★ P-060：まばたき（試し）。顔 a を出している間だけ、目を閉じた絵（.interview-blink）が data-blink のあいだ出る。時間は page.clock を止めて進めて確かめる（waitForTimeout は足さない）。
// ★ 時間に頼る確認は poll で待つ（決め打ちの sleep にしない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, interviewFaceTrail } = require("../helpers/app");

const face = (page) => page.locator(".interview-portrait").getAttribute("data-face");
const FACES = ["a", "b", "c"];

// 続き ▼ を押して、目当ての文を含むページまで進める（押すたびに見えている窓の文を返す）
async function turnTo(page, re) {
  for (let i = 0; i < 12; i++) {
    const text = await page.locator(".speech-window").innerText();
    if (re.test(text)) return text;
    await page.locator(".window-next").first().click();
  }
  throw new Error(`窓をめくっても出ない: ${re}`);
}
async function clickButton(page, name) {
  const target = page.getByRole("button", { name, exact: true }).first();
  for (let i = 0; i < 10 && !(await target.isVisible()); i++) await page.locator(".window-next").first().click();
  await target.click();
}
// 面接を「合格です！」の直前（step 5 の1ページ目）まで進める
async function toBeforeHired(page) {
  await clickButton(page, "面接を始める");
  const input = page.locator("#interviewNameInput");
  for (let i = 0; i < 10 && !(await input.isVisible()); i++) await page.locator(".window-next").first().click();
  await input.fill("カズ");
  await clickButton(page, "次へ");
  await clickButton(page, "次へ");
  await clickButton(page, "お金のため");
  await clickButton(page, "次へ");
}

test.describe("面接の受付嬢の立ち絵（P-023）", () => {
  test("面接の画面に立ち絵の3枚が出る（読み込めている）。最初のページは表の「最初に出るとき」の顔（a）の1枚だけが見える（P-057）", async ({ page }) => {
    const errors = await freshPage(page);
    await expect(page.locator(".interview-portrait .interview-face")).toHaveCount(3);
    // ★ P-048：最初に出るときのフェード（200+250ms）が終わって、inline が外れるまで待つ（以前は freshPage の固定 400ms がこれを兼ねていた）
    await expect.poll(() => page.locator(".interview-portrait .interview-face").evaluateAll((els) => els.map((e) => e.getAttribute("style") || "")), { timeout: 5000 }).toEqual(["", "", ""]);
    const sizes = await page.locator(".interview-portrait .interview-face").evaluateAll((els) =>
      els.map((e) => ({ f: e.dataset.f, w: e.naturalWidth, h: e.naturalHeight, op: getComputedStyle(e).opacity })));
    expect(sizes.map((s) => s.f)).toEqual(FACES);
    // ★ 画面が読むのは表示用の版（assets/web/ の WebP・400×689。P-041）。元の絵は 820×1412。比はほぼ同じ（枠は 820:1412 のまま）
    sizes.forEach((s) => { expect(s.w, `${s.f} の幅`).toBe(400); expect(s.h, `${s.f} の高さ`).toBe(689); expect(Math.abs(s.w / s.h / (820 / 1412) - 1), `${s.f} の縦横比のずれ`).toBeLessThan(0.001); });
    expect(await face(page), "最初のページ（P-057：表の enter の顔）").toBe("a");
    expect(sizes.filter((s) => s.op === "1").map((s) => s.f), "見えているのは1枚だけ").toEqual(["a"]);
    // 基本の枠の「受付」の文字（::after）は立ち絵では出ない
    expect(await page.locator(".interview-portrait").evaluate((el) => getComputedStyle(el, "::after").content)).toBe("none");
    expect(errors).toEqual([]);
  });

  test("口パクしない（P-059）：ページを送っても顔は最初のページと同じ。描き直しても同じ（1ページ目と3ページ目が同じ顔）", async ({ page }) => {
    await freshPage(page);
    expect(await face(page), "最初のページ（P-057：表の enter の顔）").toBe("a");
    await page.evaluate(() => render());
    expect(await face(page), "描き直しても同じ").toBe("a");
    // 「合格です！」の手前まで、ページを送るたびの顔を集める（面接の最初から終わりの手前まで）
    const trail = await interviewFaceTrail(page);
    expect(trail.length, "いくつものページ（1ページ目と3ページ目を含む）を見た").toBeGreaterThan(5);
    expect(new Set(trail), "どのページも同じ顔（口パクの a が混ざらない）").toEqual(new Set(["a"]));
  });

  test("c に切り替わるのは台本の「合格です！」のページから。その前は面接中の顔（a）、そのあとは面接の終わりまで c", async ({ page }) => {
    await freshPage(page);
    await toBeforeHired(page);
    // 「……いたしません！」の溜めのページ（合格です！の1つ前）
    const before = await page.locator(".speech-window").innerText();
    expect(before).toContain("いたしません！");
    expect(before).not.toContain("合格です");
    expect(await face(page), "その前は面接中の顔のまま（P-059：口パクなし。表の enter の顔）").toBe("a");
    // 「合格です！」を含むページ
    await turnTo(page, /合格です！/);
    expect(await face(page)).toBe("c");
    // その先のページも c（面接のこのあとの画面を、最後まで見て回る）
    const seen = new Set();
    for (let guard = 0; guard < 40; guard++) {
      seen.add(await face(page));
      const next = page.locator(".window-next").first();
      if (await next.isVisible()) { await next.click(); continue; }
      const go = page.getByRole("button", { name: "次へ", exact: true });
      if (await go.first().isVisible()) { await go.first().click(); continue; }
      const later = page.getByRole("button", { name: "あとで", exact: true });
      if (await later.isVisible()) { await later.click(); continue; }
      const done = page.getByRole("button", { name: "はい", exact: true });
      if (await done.isVisible()) break; // 面接の最後の画面
      throw new Error("面接の画面が進まない");
    }
    expect([...seen], "合格のあとは c だけ").toEqual(["c"]);
    expect(await face(page), "最後の画面").toBe("c");
  });

  test("prefers-reduced-motion のときも顔は変わらない（ページが変わっても、最初の顔のまま）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await freshPage(page);
    const trail = await interviewFaceTrail(page);
    expect(trail.length).toBeGreaterThan(5);
    expect(new Set(trail), "どのページも同じ顔（表の enter の顔）").toEqual(new Set(["a"]));
  });

  test("ほかの画面の受付嬢の枠は今のまま（面接のあとのホーム・名簿などに立ち絵は出ない）", async ({ page }) => {
    await freshPage(page);
    await interview(page);
    for (const r of ["home", "quests", "adventurers", "observations"]) {
      await page.evaluate((route) => setRoute(route), r);
      await page.waitForTimeout(150);
      expect(await page.locator(".interview-portrait, .interview-face").count(), r).toBe(0);
    }
    // 面接のあとに出る受付嬢の枠（会話・生態目録など）も、立ち絵の印を持たない
    expect(await page.evaluate(() => [...document.querySelectorAll(".reception-portrait")].filter((e) => e.querySelector("img")).length)).toBe(0);
  });

  test("スマホの幅（390px）でも枠に全身が入り、顔が切れない", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await freshPage(page);
    await page.locator(".window-next").first().click();
    const box = await page.locator(".interview-portrait").evaluate((el) => {
      const r = el.getBoundingClientRect();
      const img = el.querySelector(".interview-face[data-f='b']").getBoundingClientRect();
      return { w: r.width, h: r.height, iw: img.width, ih: img.height };
    });
    // 枠の比が絵の比（820:1412）に合っている（contain で余白が出ない＝顔が切れも潰れもしない）
    expect(Math.abs(box.w / box.h - 820 / 1412)).toBeLessThan(0.02);
    expect(box.iw).toBeLessThanOrEqual(box.w + 1);
    expect(box.ih).toBeLessThanOrEqual(box.h + 1);
  });

  // ── P-060：まばたき（試し）──────────────────────────────────────────────
  //   時計は page.clock で止めて進める（読み込みの前に install。★ install のあとも時間は流れるので、pauseAt で止めてから数える）。
  //   枠の data-blink の付け外しを、ページの中の MutationObserver が「偽の時計の Date.now()」つきで控える（試験側の往復の遅れに左右されない）。
  async function blinkClockPage(page, rand) {
    await page.addInitScript((r) => { if (r !== null) Math.random = () => r; }, rand ?? null);
    await page.clock.install();
    return freshPage(page);
  }
  async function pauseClock(page) {
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 50);
  }
  //   ★ 枠そのものではなく body の下ぜんぶを見る（描き直しで枠が入れ替わっても、新しい枠の付け外しを取りこぼさない。「しない」の試験が、見張りが外れただけで通らないように）。
  async function watchBlink(page) {
    await page.evaluate(() => {
      window.__blinkLog = [];
      window.__blinkObserver?.disconnect();
      window.__blinkObserver = new MutationObserver((records) => {
        for (const r of records) window.__blinkLog.push([Date.now(), r.target.hasAttribute("data-blink")]);
      });
      window.__blinkObserver.observe(document.body, { attributes: true, attributeFilter: ["data-blink"], subtree: true });
    });
  }
  // 見張りの終わりに、枠がまだ面接の枠として画面にあること（「しない」の試験が、枠が消えたせいで空のまま通らないように）
  const blinkFrameAlive = (page) => expect(page.locator(".interview-portrait")).toHaveCount(1);
  const blinkLog = (page) => page.evaluate(() => window.__blinkLog);

  test("まばたきの絵は枠に1枚（顔の3枚とは別）。ふだんは見えず、data-blink のあいだ顔 a の上に出る（P-060）", async ({ page }) => {
    await freshPage(page);
    await expect.poll(() => page.locator(".interview-portrait .interview-face").evaluateAll((els) => els.map((e) => e.getAttribute("style") || "")), { timeout: 5000 }).toEqual(["", "", ""]);
    await expect(page.locator(".interview-portrait .interview-blink")).toHaveCount(1);
    await expect(page.locator(".interview-portrait .interview-face"), "顔の絵は今までどおり3枚").toHaveCount(3);
    const info = (extra) => page.locator(".interview-portrait").evaluate((frame, extraAttr) => {
      if (extraAttr) frame.setAttribute("data-blink", "1"); else frame.removeAttribute("data-blink");
      const b = frame.querySelector(".interview-blink");
      const a = frame.querySelector(".interview-face[data-f='a']");
      return { w: b.naturalWidth, h: b.naturalHeight, blinkOp: getComputedStyle(b).opacity, aOp: getComputedStyle(a).opacity, blinkAfterA: !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) };
    }, extra);
    const closed = await info(true);
    expect([closed.w, closed.h], "表示用の版（顔と同じ 400×689）").toEqual([400, 689]);
    expect(closed.blinkOp, "まばたき中は目を閉じた絵が見える").toBe("1");
    expect(closed.blinkAfterA, "顔 a より手前（あとに置く）").toBe(true);
    expect((await info(false)).blinkOp, "ふだんは見えない").toBe("0");
    // 先読みの一覧には入っている。ただし先頭の組（次に出る画面の絵）には入れない（先頭は a・b・c とバッジのまま）
    await page.waitForFunction(() => artPreload.started);
    const pre = await page.evaluate(() => ({ urls: artPreload.urls, head: artPreload.headCount }));
    const at = pre.urls.findIndex((u) => u.endsWith("uketsuke-interview-a-blink.webp"));
    expect(at, "先読みに入っている").toBeGreaterThanOrEqual(0);
    expect(at, "先頭の組には入れない").toBeGreaterThanOrEqual(pre.head);
  });

  test("まばたきは3〜7秒に1回、目を閉じるのは120ms（偽の時計で進める。値を決め打ちにして1回の長さと間隔を確かめる）", async ({ page }) => {
    await blinkClockPage(page, 0.5); // wait＝3000+0.5×4000＝5000ms・5回に1回の続けて2回にはならない
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(60_000);
    const log = await blinkLog(page);
    expect(log.length, "60秒のあいだに何回か（開け閉めで2行ずつ）").toBeGreaterThanOrEqual(2 * 10);
    for (let i = 0; i + 1 < log.length; i += 2) { // 最後の1行は、止めたのが閉じている途中のとき開く行が無い
      expect(log[i][1], "閉じる").toBe(true);
      expect(log[i + 1][1], "開く").toBe(false);
      expect(log[i + 1][0] - log[i][0], "閉じている長さ").toBe(120);
      if (i >= 2) expect(log[i][0] - log[i - 2][0], "まばたきの間隔").toBe(5000);
    }
  });

  test("ときどき続けて2回（値を 0 にして必ず2回にする）。2回の間は開く", async ({ page }) => {
    await blinkClockPage(page, 0); // wait＝3000・0<0.2 なので必ず2回
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(10_000);
    const log = await blinkLog(page);
    expect(log.length).toBeGreaterThanOrEqual(8);
    const t0 = log[0][0];
    expect(log.slice(0, 4).map(([t, on]) => [t - t0, on]), "閉じる→開く→閉じる→開く（120・120・120ms）").toEqual([[0, true], [120, false], [240, true], [360, false]]);
    expect(log[4][0] - t0, "次の組は wait（3000ms）あと").toBe(3000);
  });

  test("ばらつく：ふつうの乱数では、まばたきの間隔が 3〜7秒のあいだにおさまる（初めの何回かは同じでない）", async ({ page }) => {
    await blinkClockPage(page, null);
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(120_000);
    const log = await blinkLog(page);
    // 組の頭（閉じる行のうち、直前の開く行から 300ms 以上あいたもの）の間隔
    const starts = log.filter(([, on], i) => on && (i === 0 || log[i][0] - log[i - 1][0] > 300)).map(([t]) => t);
    expect(starts.length, "120秒で十数回").toBeGreaterThanOrEqual(15);
    const gaps = starts.slice(1).map((t, i) => t - starts[i]);
    for (const g of gaps) { expect(g).toBeGreaterThanOrEqual(3000); expect(g).toBeLessThanOrEqual(7000); }
    expect(new Set(gaps).size, "間隔がばらつく").toBeGreaterThan(3);
    for (let i = 0; i < log.length - 1; i++) if (log[i][1]) expect(log[i + 1][0] - log[i][0], "閉じている長さ").toBe(120);
  });

  test("まばたきしない：enter の顔を b にした（?dev=1）ときは出ない。a に戻すと出る", async ({ page }) => {
    await blinkClockPage(page, 0.5);
    await page.evaluate(() => { setPortraitFadeDev("enter", { face: "b" }); render(); });
    expect(await face(page), "enter の顔が b").toBe("b");
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(30_000);
    expect(await blinkLog(page), "b のあいだはまばたきしない").toEqual([]);
    await blinkFrameAlive(page);
    await page.evaluate(() => { setPortraitFadeDev("enter", { face: "a" }); render(); });
    await watchBlink(page);
    await page.clock.runFor(30_000);
    expect((await blinkLog(page)).length, "a に戻すとまばたきする").toBeGreaterThanOrEqual(2);
  });

  test("まばたきしない：動きを減らす設定（prefers-reduced-motion）のとき", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await blinkClockPage(page, 0.5);
    expect(await face(page)).toBe("a");
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(30_000);
    expect(await blinkLog(page)).toEqual([]);
    await blinkFrameAlive(page);
  });

  test("まばたきしない：フェードの最中（顔の img に inline の opacity があるあいだ）。「合格です！」（c）のあとも止まる", async ({ page }) => {
    await blinkClockPage(page, 0.5);
    await expect.poll(() => page.locator(".interview-portrait .interview-face").evaluateAll((els) => els.map((e) => e.style.opacity)), { timeout: 5000 }).toEqual(["", "", ""]); // 最初に出るときのフェードが終わるまで
    // フェードの最中の印（inline の opacity）を付けると、閉じない。外すと閉じる
    const tryClose = () => page.evaluate(() => { const f = document.querySelector(".interview-portrait"); f.removeAttribute("data-blink"); interviewBlinkClose(1); return f.hasAttribute("data-blink"); });
    await page.evaluate(() => { document.querySelector(".interview-face[data-f='a']").style.opacity = "0.5"; });
    expect(await tryClose(), "フェードの最中").toBe(false);
    await page.evaluate(() => { document.querySelector(".interview-face[data-f='a']").style.removeProperty("opacity"); });
    expect(await tryClose(), "フェードが終わった（顔 a）").toBe(true);
    // 「合格です！」へ進める（フェードが終わるのを、顔の img の inline が外れるまで待つ）
    await toBeforeHired(page);
    await turnTo(page, /合格です！/);
    expect(await face(page)).toBe("c");
    await expect.poll(() => page.locator(".interview-portrait .interview-face").evaluateAll((els) => els.map((e) => e.getAttribute("style") || "")), { timeout: 5000 }).toEqual(["", "", ""]);
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(30_000);
    expect(await blinkLog(page), "c のあいだはまばたきしない").toEqual([]);
    await blinkFrameAlive(page);
  });

  test("止め方：PORTRAIT_BLINK.on を false にすると、まばたきの絵も出さず、まばたきもしない", async ({ page }) => {
    await blinkClockPage(page, 0.5);
    await page.evaluate(() => { PORTRAIT_BLINK.on = false; render(); });
    await expect(page.locator(".interview-portrait .interview-blink")).toHaveCount(0);
    await pauseClock(page);
    await watchBlink(page);
    await page.clock.runFor(30_000);
    expect(await blinkLog(page)).toEqual([]);
    await blinkFrameAlive(page);
  });

  test("面接のあと（枠が無い画面）にまばたきの絵・時計は残らない。ほかの画面の受付嬢にまばたきの絵は入らない", async ({ page }) => {
    await freshPage(page);
    await interview(page);
    await expect(page.locator(".interview-blink")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => interviewBlinkTimer), { timeout: 15_000 }).toBeNull(); // 次の時計が来たとき、枠が無ければ止まる（最長7秒）
  });
});
