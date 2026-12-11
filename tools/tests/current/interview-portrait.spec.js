// 面接の受付嬢の立ち絵（2026-11-29・P-023）。
//
// ★ 絵は3枚（a＝面接中・口あき／b＝面接中・口とじ／c＝採用です）。面接の画面の枠（.interview-portrait）にだけ重ねて置き、
//   data-face の1枚だけ見せる。ほかの画面の受付嬢の枠は今のまま（立ち絵を入れない）。
// ★ 会話の窓に文字送りは無いので、口パクは「段・ページが変わった直後に a を短く出して b に戻す」。
//   c に切り替わるのは台本の「合格です！」を含むページから（ページ番号ではなく窓の中身で見る）。面接の終わりまで c のまま。
//   prefers-reduced-motion のときは a を出さない（b のまま）。
// ★ 時間に頼る確認は poll で待つ（決め打ちの sleep にしない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview } = require("../helpers/app");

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

  test("口パク：ページが変わった直後だけ a、すぐ b に戻る。描き直しだけでは a にならない", async ({ page }) => {
    await freshPage(page);
    expect(await face(page), "最初のページ（P-057：表の enter の顔）").toBe("a");
    await page.locator(".window-next").first().click(); // 続き ▼（ページが変わる）
    expect(await face(page), "ページが変わった直後").toBe("a");
    await expect.poll(() => face(page), { timeout: 3000 }).toBe("b");
    // 同じページのまま描き直しても（render）口は動かない
    await page.evaluate(() => render());
    expect(await face(page)).toBe("b");
  });

  test("c に切り替わるのは台本の「合格です！」のページから。その前は b、そのあとは面接の終わりまで c", async ({ page }) => {
    await freshPage(page);
    await toBeforeHired(page);
    // 「……いたしません！」の溜めのページ（合格です！の1つ前）
    const before = await page.locator(".speech-window").innerText();
    expect(before).toContain("いたしません！");
    expect(before).not.toContain("合格です");
    await expect.poll(() => face(page), { timeout: 3000 }).toBe("b");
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

  test("prefers-reduced-motion のときは口パクしない（ページが変わっても a は出ない）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await freshPage(page);
    const sampled = [];
    for (let i = 0; i < 2; i++) {
      await page.locator(".window-next").first().isVisible() && await page.locator(".window-next").first().click();
      for (let k = 0; k < 6; k++) { sampled.push(await face(page)); await page.waitForTimeout(60); }
    }
    expect(sampled.length).toBeGreaterThan(0);
    expect(sampled.filter((f) => f === "a"), "a は一度も出ない").toEqual([]);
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
});
