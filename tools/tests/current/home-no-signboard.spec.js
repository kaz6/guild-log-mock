// ホームの上の看板（「西端ギルド／遠征報告受付」の枠）を出さない（2026-12-08・P-044）。
// ★ 看板が消えたぶん、付箋が一番上に来て、部屋の絵がその下に続く（重ならない）。
const { test, expect } = require("@playwright/test");
const { freshPage, interview } = require("../helpers/app");

test("ホームに看板が出ない：付箋が最上部で、部屋の絵が付箋の下に重ならず続く", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  await page.evaluate(() => setRoute("home"));
  await page.waitForTimeout(300);

  expect(await page.locator(".paper-signboard").count(), "看板の枠が無い").toBe(0);
  expect(await page.getByText("遠征報告受付", { exact: true }).count(), "看板の文字が無い").toBe(0);

  const note = await page.locator(".sticky-note").boundingBox();
  const room = await page.locator(".room-stage").boundingBox();
  expect(note, "付箋がある").not.toBeNull();
  expect(room, "部屋の絵がある").not.toBeNull();
  expect(room.y, "部屋の絵は付箋より下").toBeGreaterThanOrEqual(note.y + note.height - 1);
  expect(errors, "コンソールに赤エラーが無い").toEqual([]);
});
