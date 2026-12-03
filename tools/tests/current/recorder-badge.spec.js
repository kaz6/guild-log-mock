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

  test("押すと紙片（記録員／名前／就任日）が開き、もう一度押すと閉じる。画面を移ると閉じる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page, "カズ");
    const card = page.locator("#recorderBadgeCard");
    await expect(card).toBeHidden();
    await page.locator("#recorderBadge").click();
    await expect(card).toBeVisible();
    // 紙片が切れずに画面の中にある（サイドバーの端で隠れない）
    const cardBox = await card.boundingBox();
    const vp = page.viewportSize();
    expect(cardBox.x).toBeGreaterThanOrEqual(0);
    expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(vp.width);
    expect(await page.evaluate(() => { const r = document.getElementById("recorderBadgeCard").getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && document.getElementById("recorderBadgeCard").contains(e); })).toBe(true);
    await expect(card.locator(".recorder-badge-role")).toHaveText("記録員");
    await expect(card.locator(".recorder-badge-name")).toHaveText("カズ");
    await expect(card.locator(".recorder-badge-date")).toContainText("就任");
    await page.locator("#recorderBadge").click();
    await expect(card).toBeHidden();
    await page.locator("#recorderBadge").click();
    await expect(card).toBeVisible();
    await page.evaluate(() => { setRoute("quests"); });
    await expect(card).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("スマホの幅でも題の帯に印があり、紙片は画面の中に収まる", async ({ page }) => {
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
    await page.locator("#recorderBadge").click();
    const box = await page.locator("#recorderBadgeCard").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });
});
