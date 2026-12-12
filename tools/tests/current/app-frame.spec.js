// アプリ風の枠（2026-12-08・P-045。★ 形はすべて仮＝作者未確認）。
// URL に ?app=1 を付けると、この端末に覚えて、アプリのような枠（ページ全体は動かさず、動くのは各画面の中身の1か所だけ）で開く。?app=0 で今の形に戻る。
// ★ ここで見るのは「枠が付く／外れる」「ページ全体が動かない」「ホームは部屋の下の帯だけが動き、1秒ごとの描き直しをまたいで位置が残る」
//   「報告書は窓の中だけが動く」「切り替えないときは今の形（ページ全体が動く）」。見た目（色・文字・絵）は見ない（変えていない）。
// ★ 開き方は ?dev=1 なし（作者が開く形）。道具の並び（?dev=1）は部屋の下に高く出るので、その組み合わせは見ない。
const { test, expect } = require("@playwright/test");
const { freshPage, interview, seedClearedQuests, departQuest, PLAIN_URL, URL } = require("../helpers/app");

test.use({ viewport: { width: 390, height: 844 } });

const frame = (page) => page.evaluate(() => document.documentElement.hasAttribute("data-app-frame"));
const pageScroll = (page) => page.evaluate(() => ({
  over: document.documentElement.scrollHeight - innerHeight,
  bodyOver: document.body.scrollHeight - innerHeight
}));

// 出ている遠征を n 個複製して、部屋の下の進捗のカードを増やす（保存に残す）
const copyExpeditions = (page, n) => page.evaluate((n) => {
  const base = state.expeditions[0];
  for (let i = 0; i < n; i++) state.expeditions.push({ ...base, id: `${base.id}_copy${i}` });
  saveState();
}, n);
// 面接を終えて、ホームを ?app=1 で開き直す（保存は残る）。
// ★ P-050：知らせと受付嬢の欄が部屋の下から消えて、部屋の下に残るのは遠征中の進捗だけになった。帯が動く形（帯の中身が帯より高い）を見る試験は、
//   progress に遠征を足して（出発して、同じ遠征を複製して）進捗のカードを並べる。
async function homeInFrame(page, progress = 0) {
  const errors = await freshPage(page);
  await interview(page);
  if (progress > 0) {
    await departQuest(page, "買い出し", "等倍"); // 等倍なので、このテストのあいだ遠征は帰らない
    await copyExpeditions(page, progress);
  }
  await page.goto(`${PLAIN_URL}?app=1`);
  await page.waitForTimeout(500);
  return errors;
}

test("?app=1 で枠が付き、覚える。引数なしで開き直しても効いている。?app=0 で外れ、そのあとも外れたまま", async ({ page }) => {
  const errors = await freshPage(page);
  expect(await frame(page), "最初（切り替えない）").toBe(false);
  await page.goto(`${PLAIN_URL}?app=1`);
  expect(await frame(page), "?app=1").toBe(true);
  expect(await page.evaluate(() => /viewport-fit=cover/.test(document.querySelector('meta[name="viewport"]').content)), "枠のときだけ viewport-fit=cover").toBe(true);
  await page.goto(PLAIN_URL);
  expect(await frame(page), "引数なしで開き直し").toBe(true);
  await page.reload();
  expect(await frame(page), "リロード").toBe(true);
  await page.goto(`${PLAIN_URL}?app=0`);
  expect(await frame(page), "?app=0").toBe(false);
  expect(await page.evaluate(() => /viewport-fit/.test(document.querySelector('meta[name="viewport"]').content)), "外れたら viewport-fit も付かない").toBe(false);
  await page.goto(PLAIN_URL);
  expect(await frame(page), "?app=0 のあと引数なし").toBe(false);
  expect(errors).toEqual([]);
});

test("切り替えないとき（既定）は今の形：ホームはページ全体が動き、部屋の下の物は帯に入らない", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  await page.goto(URL); // ★ P-050：部屋の下に高く出る物が無くなったので、道具の並び（?dev=1）の高さで「ページ全体が動く」を見る
  await page.waitForTimeout(500);
  expect(await frame(page)).toBe(false);
  expect((await pageScroll(page)).over, "ページ全体が動く（今の形）").toBeGreaterThan(100);
  expect(await page.locator(".home-lower").count()).toBe(0);
  expect(errors).toEqual([]);
});

// ★ P-058：遠征中のカードも部屋の下から消えた（砂時計の上のゲージと、砂時計を押して開く遠征中の画面へ）ので、部屋の下の帯（.home-lower）には何も入らない。
//   以前の「帯の中だけが動く・描き直しをまたいでも位置が戻らない」は、同じ見方を**遠征中の画面（重ね窓）の中**に移した（合格の基準は同じ：ページ全体は動かず、中だけが動き、1秒ごとの描き直しで位置が戻らない）。
test("?app=1 のホーム：ページ全体は動かない。部屋の下の帯は空で、部屋と付箋は動かない（遠征中のカードは部屋の下に無い）", async ({ page }) => {
  const errors = await homeInFrame(page, 3);
  expect(await frame(page)).toBe(true);
  expect(await page.evaluate(() => getExpeditions().length), "遠征は4本出ている").toBe(4);
  const s = await pageScroll(page);
  expect(s.over, "ページ全体の高さ＝画面の高さ").toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo(0, 9999));
  expect(await page.evaluate(() => window.scrollY), "ページ自体は動かない").toBe(0);
  const lower = page.locator("#app > .home-lower");
  await expect(lower).toHaveCount(1);
  expect(await lower.evaluate((el) => el.children.length), "帯は空（カードは遠征中の画面へ移った）").toBe(0);
  expect(await page.locator("#app .card").count(), "部屋の下にカードは無い").toBe(0);
  expect(await page.locator("#app > .room-window").count(), "部屋は帯の外（動かない側）").toBe(1);
  expect(errors).toEqual([]);
});

test("?app=1 の遠征中の画面：ページ全体は動かず、窓の中だけが動く。1秒ごとの描き直し（本物のタイマー）をまたいでも、窓の中の位置が戻らない", async ({ page }) => {
  const errors = await freshPage(page);
  await interview(page);
  await departQuest(page, "買い出し", "等倍"); // ?dev=1 で出発する（加速の道具があるので）。等倍なので、このテストのあいだ遠征は帰らない
  await copyExpeditions(page, 6); // 窓の中が窓より高くなる数のカードを並べる
  await page.goto(`${PLAIN_URL}?app=1`);      // 作者が開く形（?dev なし）。遠征は保存に残っている＝毎秒 render() が走る
  await page.waitForFunction(() => hasExpeditions() && !!document.querySelector('button[data-room-object="hourglass"]'), undefined, { timeout: 15_000, polling: 50 });
  await page.locator('button[data-room-object="hourglass"]').click({ force: true }); // 砂時計を押して遠征中の画面を開く
  await expect(page.locator("#screenBody #expeditionsList .card")).toHaveCount(7);
  expect((await pageScroll(page)).over, "ページ全体は動かない").toBeLessThanOrEqual(0);
  const dims = await page.evaluate(() => { const b = document.getElementById("screenBody"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
  expect(dims.sh, "窓の中のカードが窓より高い（窓の中だけで動かせる）").toBeGreaterThan(dims.ch);
  // 描き直しが本当に走っていることの確認：窓の中のカードの要素が、数秒のうちに作り直される
  await page.evaluate(() => { window.__probeCard = document.querySelector("#screenBody #expeditionsList .card"); document.getElementById("screenBody").scrollTop = 150; });
  const moved = await page.evaluate(() => document.getElementById("screenBody").scrollTop);
  expect(moved, "窓の中が動く").toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY), "ページは動かない").toBe(0);
  await page.waitForFunction(() => window.__probeCard !== document.querySelector("#screenBody #expeditionsList .card"), undefined, { timeout: 10_000, polling: 100 }); // タイマー（1秒）が回って作り直された
  expect(await page.evaluate(() => document.getElementById("screenBody").scrollTop), "それでも位置は残る").toBe(moved);
  expect(errors).toEqual([]);
});

test("?app=1 の報告書：ページ全体は動かず、窓の中の本文だけが動く。閉じるとホームへ戻る", async ({ page }) => {
  const errors = await homeInFrame(page);
  await seedClearedQuests(page, ["quest_tavern_errand"]);
  await page.goto(`${PLAIN_URL}?app=1`);
  await page.waitForTimeout(500);
  const id = await page.evaluate(() => state.reports[0].id);
  await page.evaluate((i) => { state.activeReportId = i; setRoute("report"); }, id);
  await page.waitForTimeout(400);
  await expect(page.locator("#screenOverlay")).toBeVisible();
  expect((await pageScroll(page)).over, "ページ全体は動かない").toBeLessThanOrEqual(0);
  const dims = await page.evaluate(() => { const b = document.getElementById("screenBody"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
  expect(dims.sh, "窓の中の本文が窓より高い").toBeGreaterThan(dims.ch);
  await page.evaluate(() => { document.getElementById("screenBody").scrollTop = 300; });
  expect(await page.evaluate(() => document.getElementById("screenBody").scrollTop), "窓の中が動く").toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY), "ページは動かない").toBe(0);
  await page.locator("#screenClose").click();
  expect(await page.evaluate(() => route)).toBe("home");
  await expect(page.locator("#app > .home-lower")).toHaveCount(1);
  expect((await pageScroll(page)).over).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("?app=1 の掲示板：窓の中だけが動く。ページ全体は動かない", async ({ page }) => {
  const errors = await homeInFrame(page);
  await page.evaluate(() => setRoute("quests"));
  await page.waitForTimeout(300);
  expect((await pageScroll(page)).over).toBeLessThanOrEqual(0);
  await page.evaluate(() => { document.getElementById("screenBody").scrollTop = 500; });
  expect(await page.evaluate(() => document.getElementById("screenBody").scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(errors).toEqual([]);
});

test("?app=1 の面接とタイトル：ページ全体は動かない（面接は #app の中が動く）", async ({ page }) => {
  const errors = await freshPage(page);
  await page.goto(`${PLAIN_URL}?app=1`);
  await page.waitForTimeout(500);
  expect(await frame(page)).toBe(true);
  await expect(page.locator(".speech-window")).toBeVisible(); // 面接
  expect((await pageScroll(page)).over, "面接").toBeLessThanOrEqual(0);
  // 面接を最後まで進めたホームの形は上で見た。ここでは窓が画面の外に出る低い画面でも、ページは動かず #app の中が動くこと
  await page.setViewportSize({ width: 390, height: 520 });
  await page.waitForTimeout(200);
  expect((await pageScroll(page)).over, "低い画面の面接").toBeLessThanOrEqual(0);
  // タイトル（?title=1 で出す）
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${PLAIN_URL}?app=1&title=1`);
  await page.waitForTimeout(500);
  await expect(page.locator("#titleScreen")).toBeVisible();
  expect((await pageScroll(page)).over, "タイトル").toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("?app=1 の横向き（844×390）：ページ全体は動かず、#app の中が動く（部屋は今の高さのまま）", async ({ page }) => {
  const errors = await homeInFrame(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  expect((await pageScroll(page)).over).toBeLessThanOrEqual(0);
  const dims = await page.evaluate(() => { const a = document.getElementById("app"); return { sh: a.scrollHeight, ch: a.clientHeight }; });
  expect(dims.sh, "横向きでは部屋が高く、#app の中が動く").toBeGreaterThan(dims.ch);
  expect(errors).toEqual([]);
});
