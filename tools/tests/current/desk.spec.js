// 手前の机は最初は空で、ゲームの進み具合で物が置かれていく（2026-12-09・P-055）。★ 順・位置は仮・作者未確認。
//   置かれる順は app.js の ROOM_DESK_ORDER（1か所の表）：ペン＝最初から／砂時計＝最初の遠征を送り出したとき／開いた帳面（書類・書類の山）＝最初の報告書が届いたとき／閉じた本（生態目録）＝最初の生き物に出会ったとき。
//   置かれる前は絵（パーツ）も押せる枠も出さない。ただ出る（演出は作らない）。背景の絵は手前の机を空にした版（*-empty）で、タイトル画面も同じ。
const { test, expect } = require("@playwright/test");
const { PLAIN_URL, freshPage, interview, departQuest } = require("../helpers/app");

const SEASONS = ["spring", "summer", "autumn", "winter"];

// 見えている（hidden でない）パーツの id
const shownParts = (page) => page.evaluate(() => [...document.querySelectorAll(".room-part")].filter((n) => !n.hidden).map((n) => n.dataset.part));
// 押せる枠（button）・枠だけ（span）の物の id
const objectIds = (page) => page.evaluate(() => [...document.querySelectorAll(".room-objects [data-room-object]")].map((n) => `${n.tagName.toLowerCase()}:${n.dataset.roomObject}`));

async function seedFirstReport(page) {
  await page.evaluate(() => {
    const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 1, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
    r.id = "report_desk_seed"; r.opened = true;
    state.reports.unshift(r); saveState(); render();
  });
}
async function seedFirstCreature(page) {
  await page.evaluate(() => {
    state.ecologyRecord = { er_t: { id: "er_t", target: "森喰い兎", name: null, nameDraft: "", nameConfirmedAt: null, area: "", category: "", confirmed: [], guess: "", nextCheck: "", legacy: "" } };
    saveState(); render();
  });
}

test("順の表は1か所：ペン→砂時計→開いた帳面→閉じた本。表に無い物（寝床）は常に出る", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  expect(await page.evaluate(() => Object.keys(ROOM_DESK_ORDER))).toEqual(["pen", "hourglass", "openbook", "book"]);
  // 表で決まる物のパーツ・押せる枠は、表の外では決めていない（ROOM_OBJECTS の show は roomDeskShown 経由）
  expect(await page.evaluate(() => ROOM_OBJECTS.filter((o) => o.show && /roomDeskShown/.test(String(o.show))).map((o) => o.id).sort())).toEqual(["book", "papers", "pile"]);
  expect(errors).toEqual([]);
});

test("始めたばかり（遠征なし・報告なし・生き物なし）：机にはペンしか無い。書類・書類の山・本は枠も無い", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  expect(await shownParts(page)).toEqual(["elsie", "pen"]); // 寝床（エルシーの場所）は机の物ではない
  const ids = await objectIds(page);
  expect(ids).toContain("button:pen");
  for (const id of ["papers", "pile", "book"]) expect(ids.filter((x) => x.endsWith(":" + id)), `${id}：まだ置かれていない`).toEqual([]);
  // 見た目：机の上に絵として見える物が、帯の外（部屋の絵）には無いこと＝背景は空の机の版
  expect(await page.locator('.room-tg:not([hidden]) .room-st').first().getAttribute("src")).toMatch(/-empty\.webp$/);
  expect(errors).toEqual([]);
});

test("遠征を送り出すと砂時計が置かれる。報告書が届くと開いた帳面と書類・書類の山の枠が出る。生き物に会うと本が出る。置かれる前は枠が無い", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  // ② 砂時計：最初の遠征を送り出したとき
  await departQuest(page, "ギルドの掃除", "等倍");
  await page.evaluate(() => setRoute("home"));
  await expect.poll(() => shownParts(page)).toEqual(["elsie", "pen", "hourglass"]);
  expect((await objectIds(page)).filter((x) => /:(papers|pile|book)$/.test(x))).toEqual([]);
  // ③ 開いた帳面：最初の報告書が届いたとき（遠征はそのまま）
  await seedFirstReport(page);
  expect(await shownParts(page)).toEqual(["elsie", "pen", "openbook", "hourglass"]);
  const ids = await objectIds(page);
  expect(ids).toContain("button:papers");
  expect(ids).toContain("button:pile");
  expect(ids.filter((x) => x.endsWith(":book"))).toEqual([]); // 本はまだ
  // ④ 閉じた本：最初の生き物に出会ったとき（今の条件 isEcologyBookShown のまま）
  await seedFirstCreature(page);
  expect(await shownParts(page)).toEqual(["elsie", "pen", "book", "openbook", "hourglass"]);
  expect(await objectIds(page)).toContain("button:book");
  expect(errors).toEqual([]);
});

test("報告書が1通あるだけでも砂時計は置かれたまま（遠征が帰ったあと・再読み込みのあとも消えない）", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  expect(await shownParts(page)).toEqual(["elsie", "pen"]);
  await seedFirstReport(page);
  await page.reload();
  await expect.poll(() => shownParts(page)).toEqual(["elsie", "pen", "openbook", "hourglass"]);
  expect(errors).toEqual([]);
});

test("季節・時刻を切り替えても、机は空のまま（背景は全部 *-empty。本のパーツだけが机の上に出る）", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  const files = await page.evaluate(() => {
    const out = [];
    for (const s of ["spring", "summer", "autumn", "winter"]) for (const t of ["morning", "noon", "evening"]) out.push(roomLayerFiles(s, t).st);
    return [...new Set(out)];
  });
  expect(files.length).toBe(6);
  for (const f of files) expect(f, "背景の絵は空の机の版").toMatch(/-empty\.webp$/);
  for (const season of SEASONS) {
    await page.evaluate((s) => { roomState.devSeason = s; roomState.devHour = 12; syncRoomView(); }, season);
    expect(await shownParts(page), season).toEqual(["elsie", "pen"]);
  }
  expect(errors).toEqual([]);
});

test("元の絵（*-static.jpg・winter-orig.jpg）は消していない（roomLayerFiles を戻せば本が描かれた絵に戻る）", async () => {
  const fs = require("fs");
  const path = require("path");
  const { REPO } = require("../helpers/app");
  for (const n of ["spring-static", "summer-static", "summer-morning-static", "summer-evening-static", "autumn-static", "winter-orig"]) {
    expect(fs.existsSync(path.join(REPO, "assets/home", n + ".jpg")), n + ".jpg").toBe(true);
    expect(fs.existsSync(path.join(REPO, "assets/home", n + "-empty.jpg")), n + "-empty.jpg").toBe(true);
    expect(fs.existsSync(path.join(REPO, "assets/web/home", n + "-empty.webp")), n + "-empty.webp").toBe(true);
  }
});

test("パーツの置き直し（?dev=1）の間は、置かれていない物も全部出す（作者が動かせるように）", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  expect(await shownParts(page)).toEqual(["elsie", "pen"]);
  await page.locator("[data-room-dev-edit]").click();
  expect(await shownParts(page)).toEqual(["elsie", "pen", "book", "openbook", "hourglass"]);
  await page.locator("[data-room-dev-edit]").click();
  expect(await shownParts(page)).toEqual(["elsie", "pen"]);
  expect(errors).toEqual([]);
});

test("タイトル画面（P-052）の背景も空の机の絵。タイトルに部屋の物（パーツ・札）は出ない", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.goto(PLAIN_URL + "?title=1");
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
  await page.reload();
  await page.waitForTimeout(400);
  const title = page.locator("#titleScreen");
  await expect(title).toBeVisible();
  expect(await title.locator(".title-bg").getAttribute("src")).toMatch(/-empty\.webp$/);
  expect(await title.locator(".room-part, [data-room-object]").count()).toBe(0);
  expect(errors).toEqual([]);
});
