// 砂時計を押すと遠征中の画面へ／砂時計の上の残り時間のゲージ／「証」の枠と部屋の下の遠征中カードを消す（2026-12-12・P-058。★ 見た目・文・本数の上限はすべて仮＝作者未確認）。
// ★ ここで見るのは：
//   ・「証」（badge）の枠が無い／砂時計の押せる枠（机に置かれてから。ラベル「砂時計」）を押すと遠征中の画面（重ね窓）が開き、カードが出る／閉じるとホーム
//   ・遠征が無いときは一言だけ出る（文は EXPEDITIONS_TEXT・仮）
//   ・ゲージが遠征中の隊の数だけ出る（0本・1本・3本・7本出したら6本）／長さが残りの割合に合う（倍率を変えても）／早く帰る隊が下／時間が進むと短くなる
//   ・休みの砂（P-054）のときは出ない／ホームの部屋の下に遠征中のカードが無い／タイトル画面にゲージは出ない／?dev=1 で台を動かすとゲージも付いてくる
// ★ 固定の待ち（waitForTimeout）は使わない（P-056）。状態を待つ。
const { test, expect } = require("@playwright/test");
const { PLAIN_URL, freshPage, interview, departQuest, seedFirstReport } = require("../helpers/app");

test.use({ viewport: { width: 390, height: 844 } });

const PART = '.room-part[data-part="hourglass"]';
const gauges = (page) => page.locator(`${PART} .hg-gauge`);
const frame = (page) => page.locator('button[data-room-object="hourglass"]');

// 出ている遠征を、残りの割合 remains の本数にそろえる（所要時間は長く＝加速しても帰らない）。倍率 speed は ?dev=1 の道具（state.demoSpeed）
async function setExpeditions(page, remains, { speed = 1 } = {}) {
  await page.evaluate(([remains, speed]) => {
    state.demoSpeed = speed;
    const base = state.expeditions[0];
    state.expeditions = remains.map((r, i) => {
      const e = { ...base, id: i === 0 ? base.id : `${base.id}_g${i}`, durationMs: 3600000 * 24 };
      e.startTime = Date.now() - (e.durationMs / getDemoSpeed()) * (1 - r);
      return e;
    });
    saveState();
    syncRoomView();
  }, [remains, speed]);
}
// 出ているゲージの、長さ（残りの割合＝中の棒の幅÷入れ物の幅）と下端の高さ（画面の y）を、DOM の並びの順に
const gaugeGeometry = (page) => page.evaluate((sel) => [...document.querySelectorAll(`${sel} .hg-gauge`)].map((g) => {
  const f = g.querySelector(".hg-gauge-fill").getBoundingClientRect();
  const r = g.getBoundingClientRect();
  return { ratio: f.width / r.width, bottom: r.bottom, expedition: g.dataset.expedition };
}), PART);

// 遠征を1本出して、ホームの砂時計が机に置かれ、返る動きが終わるまで進める
async function departOne(page) {
  await departQuest(page, "ギルドの掃除", "等倍");
  await page.evaluate(() => setRoute("home"));
  await page.waitForFunction(() => !roomHourglass.flipping && !document.querySelector('.room-part[data-part="hourglass"]').hidden, undefined, { timeout: 8000, polling: 50 });
}

test.describe("砂時計を押すと遠征中の画面（P-058）", () => {
  test("「証」の枠は無い。砂時計の押せる枠は机に置かれてから（ラベル「砂時計」）。押すと遠征中の画面が重ね窓で開き、カードが出る。閉じるとホーム", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    expect(await page.evaluate(() => ROOM_OBJECTS.some((o) => o.id === "badge")), "証の枠は消えた").toBe(false);
    await expect(page.locator('[data-room-object="badge"]')).toHaveCount(0);
    await expect(frame(page), "机に置かれる前は枠も無い").toHaveCount(0);
    await departOne(page);
    await expect(page.locator('[data-room-object="badge"]')).toHaveCount(0);
    await expect(frame(page)).toHaveCount(1);
    await expect(frame(page).locator(".room-frame")).toHaveText("砂時計");
    // ホームの部屋の下に遠征中のカードは無い
    await expect(page.locator("#app .card")).toHaveCount(0);
    await expect(page.locator("#app .progress-bar")).toHaveCount(0);
    await frame(page).click({ force: true });
    expect(await page.evaluate(() => route)).toBe("expeditions");
    await expect(page.locator("#screenOverlay")).toBeVisible();
    await expect(page.locator("#screenBody #expeditionsList .card")).toHaveCount(1);
    await expect(page.locator("#screenBody #expeditionsList .card")).toContainText("遠征中：ギルドの掃除");
    await expect(page.locator("#screenBody #expeditionsList .card .progress-bar")).toHaveCount(1);
    await expect(page.locator("#screenBody #expeditionsEmpty")).toHaveCount(0);
    // 閉じる（今ある窓と同じ ×）
    await page.locator("#screenClose").click();
    expect(await page.evaluate(() => route)).toBe("home");
    await expect(page.locator("#screenOverlay")).toBeHidden();
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("遠征が1本も無いときに押すと、遠征中の画面を開いて一言だけ出す（文は EXPEDITIONS_TEXT・仮）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await seedFirstReport(page); // 砂時計は最初の報告書が届いたあとも机に置かれる（P-055）
    expect(await page.evaluate(() => hasExpeditions())).toBe(false);
    await expect(frame(page)).toHaveCount(1);
    await frame(page).click({ force: true });
    expect(await page.evaluate(() => route)).toBe("expeditions");
    await expect(page.locator("#screenBody #expeditionsEmpty")).toContainText("いま遠征に出ている隊はありません。");
    expect(await page.evaluate(() => EXPEDITIONS_TEXT.empty), "文は表の1か所").toBe("いま遠征に出ている隊はありません。");
    await expect(page.locator("#screenBody #expeditionsList")).toHaveCount(0);
    await expect(page.locator("#screenBody .card")).toHaveCount(1);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("遠征中の画面には、出ている遠征の数だけカードが出る（加速中は Mock 用ボタンも今のまま）。画面を開いたまま最後の1本が帰ると、一言の画面になる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departOne(page);
    await setExpeditions(page, [0.5, 0.3, 0.8], { speed: 60 }); // ?dev=1 の60倍（加速中は各カードに Mock 用のボタンが出る。部屋の下にあったときと同じ文・同じ働き）
    await frame(page).click({ force: true });
    await expect(page.locator("#screenBody #expeditionsList .card")).toHaveCount(3);
    await expect(page.locator("#screenBody #expeditionsList .card button", { hasText: "Mock用：扉の音を待たず報告書を届ける" })).toHaveCount(3);
    // 遠征を全部片づけると（画面は開いたまま）一言になる
    await page.evaluate(() => { state.expeditions = []; saveState(); render(); });
    await expect(page.locator("#screenBody #expeditionsEmpty")).toHaveCount(1);
    await expect(page.locator("#screenBody #expeditionsList")).toHaveCount(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
});

test.describe("砂時計の上のゲージ（P-058）", () => {
  test("ゲージは遠征中の隊の数だけ：0本・1本・3本・7本出したら6本（上限は ROOM_GAUGE.max）。数字は出さない", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await seedFirstReport(page); // 机に砂時計がある・遠征は無い
    expect(await page.evaluate(() => ROOM_GAUGE.max), "上限は表の1か所").toBe(6);
    await expect(gauges(page), "遠征が無ければ出ない").toHaveCount(0);
    await departOne(page);
    await expect(gauges(page), "1本").toHaveCount(1);
    await setExpeditions(page, [0.5, 0.3, 0.8]);
    await expect(gauges(page), "3本").toHaveCount(3);
    await setExpeditions(page, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
    await expect(gauges(page), "7本出したら6本").toHaveCount(6);
    // 6本は、早く帰る順の6本（残りが多い最後の1本は出さない）
    const ratios = (await gaugeGeometry(page)).map((g) => g.ratio);
    expect(Math.max(...ratios), "いちばん残りの多い隊（0.7）は出ない").toBeLessThan(0.65);
    // 数字は出さない（急かさない）
    expect(await page.locator(`${PART} .hg-gauges`).evaluate((el) => el.textContent.trim())).toBe("");
    await page.evaluate(() => { state.expeditions = []; saveState(); syncRoomView(); });
    await expect(gauges(page), "遠征が全部無くなれば消える").toHaveCount(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("長さは残りの割合に合う（倍率＝等倍・60倍・3600倍を変えても）。早く帰る隊が下（砂時計に近い）。時間が進むと短くなる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departOne(page);
    for (const speed of [1, 60, 3600]) {
      for (const remains of [[0.9], [0.5, 0.2], [0.15, 0.6, 0.95]]) {
        await setExpeditions(page, remains, { speed });
        const geo = await gaugeGeometry(page);
        const want = remains.slice().sort((a, b) => a - b); // 早く帰る（残りの少ない）順
        expect(geo.length, `${speed}倍 ${remains}：本数`).toBe(remains.length);
        geo.forEach((g, i) => expect(Math.abs(g.ratio - want[i]), `${speed}倍 ${remains}：${i}本目の長さ ${g.ratio.toFixed(3)}`).toBeLessThan(0.02));
        // DOM の並び＝早く帰る順。画面では、早く帰る隊ほど下（下端の y が大きい）
        for (let i = 1; i < geo.length; i++) expect(geo[i].bottom, `${speed}倍 ${remains}：${i - 1}本目の下に${i}本目が来ない`).toBeLessThan(geo[i - 1].bottom);
        // 砂時計の「いちばん早く帰る遠征」と同じ残り
        const rem = await page.evaluate(() => roomHourglassRemain());
        expect(Math.abs(rem - want[0]), `${speed}倍：砂時計の残りと先頭のゲージ`).toBeLessThan(0.02);
      }
    }
    // 時間が進むと短くなる（同じ遠征の開始を10%分だけ早める）
    await setExpeditions(page, [0.6]);
    const before = (await gaugeGeometry(page))[0].ratio;
    await page.evaluate(() => { const e = state.expeditions[0]; e.startTime -= (e.durationMs / getDemoSpeed()) * 0.1; syncRoomView(); });
    const after = (await gaugeGeometry(page))[0].ratio;
    expect(after, "短くなった").toBeLessThan(before - 0.05);
    // 残りが0なら空の棒（出ているあいだは1本として数える）
    await setExpeditions(page, [0]);
    expect((await gaugeGeometry(page))[0].ratio, "縁の1pxだけ").toBeLessThan(0.03);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("長さが変わらないときは DOM を作り直さない。長さが変わると同じ本数のまま合う", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departOne(page);
    await setExpeditions(page, [0.5]);
    await page.evaluate((sel) => { window.__gauge = document.querySelector(`${sel} .hg-gauge`); }, PART);
    await page.evaluate(() => syncRoomView());
    expect(await page.evaluate((sel) => document.querySelector(`${sel} .hg-gauge`) === window.__gauge, PART), "同じ長さなら同じ要素").toBe(true);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("休み（P-054）の砂のときは遠征が無いのでゲージは出ない（砂時計は休みの残りを見せる）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await seedFirstReport(page);
    await page.evaluate(() => { state.rest = { startAt: Date.now(), durationMs: 300000, startSeen: false, endSeen: false }; saveState(); syncRoomView(); });
    expect(await page.evaluate(() => roomHourglassRemain()), "砂時計は休みの残りを見せている").not.toBeNull();
    await expect(gauges(page)).toHaveCount(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("ゲージは砂時計の台の真上に、台と同じ真ん中で出る。?dev=1 で台を動かすと、ゲージも付いてくる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departOne(page);
    await setExpeditions(page, [0.5, 0.2]);
    const rel = () => page.evaluate((sel) => {
      const s = document.querySelector(`${sel} img`).getBoundingClientRect();
      const boxes = [...document.querySelectorAll(`${sel} .hg-gauge`)].map((g) => g.getBoundingClientRect());
      const left = Math.min(...boxes.map((b) => b.left)), right = Math.max(...boxes.map((b) => b.right)), bottom = Math.max(...boxes.map((b) => b.bottom));
      return { cx: ((left + right) / 2 - s.left) / s.width, w: (right - left) / s.width, above: (s.top - bottom) / s.width, standW: s.width };
    }, PART);
    const a = await rel();
    expect(Math.abs(a.cx - 0.5), "台と同じ真ん中").toBeLessThan(0.02);
    expect(a.w, "台の幅の9割（ROOM_GAUGE.w）").toBeGreaterThan(0.8);
    expect(a.w).toBeLessThan(1);
    expect(a.above, "台の上端より上").toBeGreaterThan(0);
    await page.evaluate(() => { setRoomDevPart("hourglass", { x: 40, y: 60, w: 10 }); roomState.objectsHtml = null; syncRoomView(); });
    const b = await rel();
    expect(b.standW, "台が大きくなった").toBeGreaterThan(a.standW);
    expect(Math.abs(b.cx - a.cx)).toBeLessThan(0.01);
    expect(Math.abs(b.w - a.w)).toBeLessThan(0.01);
    expect(Math.abs(b.above - a.above), "台に対する位置は同じ").toBeLessThan(0.01);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("タイトル画面にはゲージが出ない（遠征が保存に残っていても）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departOne(page);
    // freshPage の init script（タイトルを飛ばす）を持たない別のタブで、同じ保存を ?title=1 で開く
    const title = await page.context().newPage();
    title.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    await title.goto(PLAIN_URL + "?title=1");
    await expect(title.locator("#titleScreen")).toBeVisible();
    expect(await title.evaluate(() => hasExpeditions()), "遠征は保存に残っている").toBe(true);
    await expect(title.locator(".hg-gauge")).toHaveCount(0);
    await expect(title.locator(".hg-gauges")).toHaveCount(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });
});
