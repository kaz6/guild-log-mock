// 立ち絵の出し方（2026-12-04・P-037。★ 値と場面の分け方は仮＝作者未確認）。
//
// ★ 面接の受付嬢の顔が変わるとき（最初に出る／「合格です！」へ）は、フェードアウト → フェードイン。
//   場面ごとの出す顔・消える時間・出る時間・重ねるか・間は、1か所の表（PORTRAIT_FADE）に持つ。
//   ?dev=1 のホームの「立ち絵の出し方」で数字を変えると、すぐ小さな見本の枠で流れる。変えた値は DEV 専用の鍵（ゲームのセーブとは別）に残り、
//   「今の値を写す」に表の形で載る。?dev=1 なしでは道具は出ず、置いた値も効かない。
// ★ P-059：口パク（a⇔b）はやめた。面接中の顔は「最初に出るとき」の顔のまま、「合格です！」まで変わらない。動きを減らす設定のときは、ゲームの中ではフェードせず即入れ替え。
// ★ 時間に頼る確認は poll で待つ（決め打ちの sleep にしない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, interviewFaceTrail, PLAIN_URL } = require("../helpers/app");

const frame = (page) => page.locator(".interview-portrait");
const face = (page) => frame(page).getAttribute("data-face");

// 保存の鍵に値を置いて、読み直す（?dev=1 のまま）
async function putDev(page, table) {
  await page.evaluate((t) => localStorage.setItem(PORTRAIT_FADE_DEV_KEY, JSON.stringify(t)), table);
  await page.reload();
  await page.waitForTimeout(120);
}
async function turnToHired(page) {
  for (let i = 0; i < 40 && (await face(page)) !== "c"; i++) {
    const next = page.locator(".window-next").first();
    if (await next.isVisible()) { await next.click(); continue; }
    const named = page.locator("#interviewNameInput");
    if (await named.isVisible()) await named.fill("カズ");
    for (const name of ["面接を始める", "次へ", "お金のため"]) {
      const b = page.getByRole("button", { name, exact: true }).first();
      if (await b.isVisible()) { await b.click(); break; }
    }
    await page.waitForTimeout(60);
  }
  expect(await face(page)).toBe("c");
}
async function openPanel(page) {
  await page.locator("[data-pf-panel] summary").click();
  await expect(page.locator("[data-pf-sample] .pfade-face")).toHaveCount(5);
}
const total = (page) => page.locator("[data-pf-sample]").getAttribute("data-pf-total");

test.describe("立ち絵の出し方（P-037）", () => {
  test("表は1か所：場面は2つ（最初に出る／「合格です！」）、初めの値は 消える200・出る250・重ねない・間0", async ({ page }) => {
    await freshPage(page);
    const table = await page.evaluate(() => PORTRAIT_FADE.map((r) => ({ ...r })));
    expect(table.map((r) => r.id)).toEqual(["enter", "hired"]);
    for (const r of table) expect([r.out, r.in, r.overlap, r.gap], r.id).toEqual([200, 250, false, 0]);
    expect(table.map((r) => r.face)).toEqual(["a", "c"]); // P-057：最初に出る顔は a（作者が ?dev=1 で決めた）
  });

  test("?dev なしでは道具が出ず、置いた値も効かない（顔は5枚のうち使う3枚だけ読む）", async ({ page }) => {
    await freshPage(page);
    await page.evaluate(() => localStorage.setItem(PORTRAIT_FADE_DEV_KEY, JSON.stringify({ hired: { face: "think", out: 2500, in: 2500, overlap: true, gap: 900 } })));
    await page.goto(PLAIN_URL);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => JSON.stringify(portraitFadeNow("hired")))).toBe(await page.evaluate(() => JSON.stringify(PORTRAIT_FADE[1])));
    await expect(frame(page).locator(".interview-face")).toHaveCount(3);
    // 面接を終えてホームを出しても、道具は無い（?dev なし）
    await interview(page);
    await expect(page.locator(".room-window")).toHaveCount(1);
    await expect(page.locator("[data-pf-panel], [data-pf-sample], .room-dev")).toHaveCount(0);
  });

  test("?dev=1 のホームに「立ち絵の出し方」が出る。開くと5枚の見本が読まれ、最初の場面が流れる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await expect(page.locator("[data-pf-panel]")).toHaveCount(1);
    await expect(page.locator("[data-pf-sample] .pfade-face"), "開くまで絵は読まない").toHaveCount(0);
    await openPanel(page);
    const sizes = await page.locator("[data-pf-sample] .pfade-face").evaluateAll((els) => els.map((e) => [e.dataset.f, e.naturalWidth, e.naturalHeight]));
    expect(sizes.map((s) => s[0])).toEqual(["a", "b", "c", "smile", "think"]);
    sizes.forEach((s) => { expect(s[1]).toBe(400); expect(s[2]).toBe(689); }); // 表示用の版（assets/web/ の WebP。元の絵は 820×1412。P-041）
    expect(await page.locator("[data-pf-scene] option").allInnerTexts()).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test("数字を変えるとすぐ反映：見本のフェードの長さが変わる（重ねる・間も）。変えた値は「今の値を写す」に出る", async ({ page }) => {
    await freshPage(page);
    await interview(page);
    await openPanel(page);
    await page.locator("[data-pf-scene]").selectOption("hired");
    await expect.poll(() => total(page)).toBe("450"); // 消える200 → 出る250
    await page.locator("[data-pf-out]").fill("800");
    await expect.poll(() => total(page)).toBe("1050");
    expect(await page.locator("[data-pf-sample] .pfade-face[data-f='a']").evaluate((e) => getComputedStyle(e).transitionDuration), "前の顔（面接中の顔＝最初に出るときの顔 a）が消える。P-059").toBe("0.8s");
    expect(await page.locator("[data-pf-sample] .pfade-face[data-f='c']").evaluate((e) => getComputedStyle(e).transitionDelay), "出るのは消えたあと").toBe("0.8s");
    await page.locator("[data-pf-gap]").fill("100");
    await expect.poll(() => total(page)).toBe("1150");
    await page.locator("[data-pf-overlap]").check();
    await expect.poll(() => total(page), "重ねると同時に始まる").toBe("800");
    expect(await page.locator("[data-pf-sample] .pfade-face[data-f='c']").evaluate((e) => getComputedStyle(e).transitionDelay)).toBe("0s");
    await page.locator("[data-pf-face]").selectOption("smile");
    await expect.poll(() => page.locator("[data-pf-sample] .pfade-face[data-f='smile']").evaluate((e) => getComputedStyle(e).transitionDuration)).toBe("0.25s");

    await page.locator("[data-room-dev-copy]").click();
    const text = await page.locator(".room-dev-out").inputValue();
    expect(text).toContain("立ち絵の出し方の表（PORTRAIT_FADE）");
    expect(text).toContain('{ id: "enter", face: "a", out: 200, in: 250, overlap: false, gap: 0 },');
    expect(text).toContain('{ id: "hired", face: "smile", out: 800, in: 250, overlap: true, gap: 100 },');
    expect(text).toContain("（変えた）");
    expect(text, "パーツの表も同じ出口に並ぶ").toContain("ROOM_PARTS");
  });

  test("最初に出る場面は消える顔が無い（消える・重ねる・間は触れない）。「もう一度流す」と「元に戻す」", async ({ page }) => {
    await freshPage(page);
    await interview(page);
    await openPanel(page);
    await expect(page.locator("[data-pf-scene]")).toHaveValue("enter");
    for (const s of ["[data-pf-out]", "[data-pf-overlap]", "[data-pf-gap]"]) await expect(page.locator(s), s).toBeDisabled();
    await page.locator("[data-pf-in]").fill("600");
    await expect.poll(() => total(page)).toBe("600");
    await page.locator("[data-pf-replay]").click();
    await expect.poll(() => total(page)).toBe("600");
    await page.locator("[data-pf-reset]").click();
    await expect.poll(() => total(page)).toBe("250");
    await expect(page.locator("[data-pf-in]")).toHaveValue("250");
  });

  test("変えた値はその端末に残る（リロードしても同じ）。ゲームのセーブには混ざらない", async ({ page }) => {
    await freshPage(page);
    await interview(page);
    await openPanel(page);
    await page.locator("[data-pf-scene]").selectOption("hired");
    await page.locator("[data-pf-in]").fill("700");
    await expect.poll(() => total(page)).toBe("900");
    await page.reload();
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => portraitFadeNow("hired").in)).toBe(700);
    const save = await page.evaluate(() => localStorage.getItem(STORAGE_KEY) || "");
    expect(save).not.toContain("hired");
    expect(save).not.toContain("PortraitFade");
  });

  test("ゲームの面接：「合格です！」へ変わるときは、表の値でフェードする（c が出るのは消えたあと）。終わったら inline が外れる", async ({ page }) => {
    await freshPage(page);
    await putDev(page, { hired: { face: "c", out: 600, in: 300, overlap: false, gap: 200 } });
    await turnToHired(page);
    const f = frame(page);
    await expect(f).toHaveAttribute("data-pf", /^hired-/);
    // 動きは次の描画で付く
    await expect.poll(() => f.getAttribute("data-pf-total")).toBe("1100"); // 600 + 200 + 300
    const c = f.locator(".interview-face[data-f='c']");
    const a = f.locator(".interview-face[data-f='a'], .interview-face[data-f='b']");
    expect(await c.evaluate((e) => { const cs = getComputedStyle(e); return [cs.transitionDuration, cs.transitionDelay]; })).toEqual(["0.3s", "0.8s"]);
    expect(await a.evaluateAll((els) => els.filter((e) => getComputedStyle(e).transitionDuration === "0.6s").length), "前の顔（面接中の顔）が600ms で消える").toBe(1);
    // 終わったら inline が外れ、data-face の規則だけで c が見える
    await expect.poll(() => c.evaluate((e) => e.getAttribute("style") || ""), { timeout: 5000 }).toBe("");
    expect(await c.evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  });

  test("「合格です！」へ変わるとき、消えるのは画面に出ていた面接中の顔（表の enter の顔）。ほかの顔には動きを付けない（P-059：口パクなし）", async ({ page }) => {
    await freshPage(page);
    // 面接中の顔を b にしておく（enter＝b）。口パクがあれば、ページを送るたびに a が出るので、b のまま「合格です！」へ行けない
    await putDev(page, { enter: { face: "b", out: 200, in: 250, overlap: false, gap: 0 }, hired: { face: "c", out: 700, in: 300, overlap: false, gap: 0 } });
    // 「いたしません！」のページまで進める
    for (let i = 0; i < 40; i++) {
      const text = await page.locator(".speech-window").innerText().catch(() => "");
      if (/いたしません！/.test(text) && !/合格です/.test(text)) break;
      const next = page.locator(".window-next").first();
      if (await next.isVisible()) { await next.click(); continue; }
      const named = page.locator("#interviewNameInput");
      if (await named.isVisible()) await named.fill("カズ");
      for (const name of ["面接を始める", "次へ", "お金のため"]) { const b = page.getByRole("button", { name, exact: true }).first(); if (await b.isVisible()) { await b.click(); break; } }
      await expect(page.locator(".speech-window, #interviewNameInput, button").first()).toBeVisible();
    }
    expect(await face(page), "合格の前も、面接中の顔（enter の b）のまま").toBe("b");
    await page.locator(".window-next").first().click(); // 「合格です！」のページへ
    await expect(frame(page)).toHaveAttribute("data-pf", /^hired-/);
    await expect.poll(() => frame(page).getAttribute("data-pf-total")).toBe("1000");
    const dur = (f) => frame(page).locator(`.interview-face[data-f='${f}']`).evaluate((e) => getComputedStyle(e).transitionDuration);
    expect(await dur("b"), "消えるのは b").toBe("0.7s");
    expect(await dur("a"), "a には動きを付けない").toBe("0s");
    // 動きの付く前の1コマも、見えているのは b（a ではない）
    expect(await frame(page).locator(".interview-face[data-f='a']").evaluate((e) => getComputedStyle(e).opacity)).toBe("0");
  });

  test("ゲームの面接：最初に出るときも表の値でフェードイン（最初は何も出ていない所から）", async ({ page }) => {
    await freshPage(page);
    await putDev(page, { enter: { face: "b", out: 200, in: 1500, overlap: false, gap: 0 } });
    const f = frame(page);
    await expect(f).toHaveAttribute("data-pf", /^enter-/);
    await expect.poll(() => f.getAttribute("data-pf-total")).toBe("1500");
    const b = f.locator(".interview-face[data-f='b']");
    await expect.poll(() => b.evaluate((e) => parseFloat(getComputedStyle(e).opacity)), { timeout: 5000 }).toBe(1);
  });

  test("口パクしない（P-059）：面接中の顔を b にすると、ページを送っても b のまま（a は出ない）。動きも付かない", async ({ page }) => {
    await freshPage(page);
    await putDev(page, { enter: { face: "b", out: 200, in: 250, overlap: false, gap: 0 } });
    // 最初のフェードが終わって inline が外れるまで待つ
    await expect.poll(() => frame(page).locator(".interview-face").evaluateAll((els) => els.map((e) => e.getAttribute("style") || "")), { timeout: 5000 }).toEqual(["", "", ""]);
    const trail = await interviewFaceTrail(page); // 「合格です！」の手前まで、ページを送るたびの顔
    expect(trail.length).toBeGreaterThan(5);
    expect(new Set(trail), "どのページも b（a は出ない）").toEqual(new Set(["b"]));
    expect(await face(page), "「合格です！」のページで初めて c").toBe("c"); // 動き（フェード）が付くのは、この変わり目だけ
  });

  test("動きを減らす設定のときは、フェードせず即入れ替え（最初も「合格です！」も）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await freshPage(page);
    await expect(frame(page)).not.toHaveAttribute("data-pf", /./);
    expect(await frame(page).locator(".interview-face").evaluateAll((els) => els.map((e) => e.getAttribute("style") || ""))).toEqual(["", "", ""]);
    expect(await frame(page).locator(".interview-face[data-f='a']").evaluate((e) => getComputedStyle(e).opacity)).toBe("1"); // P-057：最初の顔は表の enter（a）
    await turnToHired(page);
    await expect(frame(page)).not.toHaveAttribute("data-pf", /./);
    expect(await frame(page).locator(".interview-face[data-f='c']").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  });

  test("表で別の顔（通常の笑顔）を選ぶと、ゲームの枠にもその顔が足される。選ばなければ基本の3枚だけ", async ({ page }) => {
    await freshPage(page);
    await expect(frame(page).locator(".interview-face")).toHaveCount(3);
    await putDev(page, { hired: { face: "smile", out: 200, in: 250, overlap: false, gap: 0 } });
    await expect(frame(page).locator(".interview-face")).toHaveCount(4);
    // 「合格です！」まで進める（顔の名前が c ではなく smile になる）
    for (let i = 0; i < 40 && (await face(page)) !== "smile"; i++) {
      const next = page.locator(".window-next").first();
      if (await next.isVisible()) await next.click(); else {
        const named = page.locator("#interviewNameInput");
        if (await named.isVisible()) await named.fill("カズ");
        for (const name of ["面接を始める", "次へ", "お金のため"]) { const b = page.getByRole("button", { name, exact: true }).first(); if (await b.isVisible()) { await b.click(); break; } }
      }
      await page.waitForTimeout(60);
    }
    expect(await face(page)).toBe("smile");
    // フェードが終わって inline が外れたあとも、その顔が見えている（ほかは透明）
    const op = (f) => frame(page).locator(`.interview-face[data-f='${f}']`).evaluate((e) => getComputedStyle(e).opacity);
    await expect.poll(() => op("smile"), { timeout: 5000 }).toBe("1");
    // ★ P-048：inline を外すのは動きが終わった60ms あとの時計（portraitFadeRun）。動きが終わった瞬間（opacity が 1 になった瞬間）には、まだ付いている。外れるまで待つ
    await expect.poll(() => frame(page).locator(".interview-face[data-f='smile']").evaluate((e) => e.getAttribute("style") || ""), { timeout: 5000 }).toBe("");
    for (const f of ["a", "b", "c"]) await expect.poll(() => op(f), { message: f, timeout: 5000 }).toBe("0");
  });

  test("「最初に出るとき」の顔を表で変えると、ゲームの最初のページにその顔が出る。次のページ以降も、その顔のまま（P-059：口パクなし）", async ({ page }) => {
    await freshPage(page);
    await putDev(page, { enter: { face: "think", out: 200, in: 300, overlap: false, gap: 0 } });
    await expect(frame(page).locator(".interview-face")).toHaveCount(4);
    expect(await face(page)).toBe("think");
    await expect.poll(() => frame(page).locator(".interview-face[data-f='think']").evaluate((e) => getComputedStyle(e).opacity), { timeout: 5000 }).toBe("1");
    // 同じページのまま描き直しても、その顔のまま
    await page.evaluate(() => render());
    expect(await face(page)).toBe("think");
    await page.locator(".window-next").first().click();
    expect(await face(page), "次のページ：顔は変わらない").toBe("think");
  });

  test("動きを減らす設定でも、最初の顔は表のとおり（フェードだけしない）", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await freshPage(page);
    await putDev(page, { enter: { face: "smile", out: 200, in: 250, overlap: false, gap: 0 } });
    expect(await face(page)).toBe("smile");
    await expect(frame(page)).not.toHaveAttribute("data-pf", /./);
    expect(await frame(page).locator(".interview-face[data-f='smile']").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  });
});
