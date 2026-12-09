// タイトル画面（2026-12-07・P-042）。★ 見た目・文字は仮。ここで見るのは「出る・文字が保存の有無で変わる・押すと今までの最初の画面・戻ってこない」。
//   試験は ふだん window.__skipTitle で飛ばす（helpers/app.js の skipTitle）。この試験は `?title=1` で出す。
const { test, expect } = require("@playwright/test");
const { PLAIN_URL, freshPage, interview } = require("../helpers/app");

const TITLE_URL = PLAIN_URL + "?title=1";

async function openTitle(page, { clear = true } = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
  await page.goto(TITLE_URL);
  if (clear) {
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
    await page.reload();
  }
  await page.waitForTimeout(400);
  return errors;
}

test("保存が無いとき：タイトルが出て「はじめる」。押すと今までの最初の画面（面接）になる", async ({ page }) => {
  const errors = await openTitle(page);
  const title = page.locator("#titleScreen");
  await expect(title).toBeVisible();
  await expect(title.getByRole("heading", { name: "地域の生態とその果てについて" })).toBeVisible();
  await expect(title.locator(".title-author")).toHaveText("西端ギルド記録員■■■■著"); // 小さい行（■ は文字のまま。P-042 追記2）
  const button = title.getByRole("button");
  await expect(button).toHaveCount(1);
  await expect(button).toHaveText("はじめる");
  // タイトルのあいだは面接もホームも描かない
  await expect(page.getByText("ようこそ、西端ギルドへ！")).toHaveCount(0);
  // 「ホーム画面に置く」の置き場所だけ空けてある（中身は P-043。この回では出さない）
  const slot = page.locator("#titleInstallSlot");
  await expect(slot).toBeHidden();
  expect(await slot.evaluate((el) => el.childElementCount + el.textContent.trim().length)).toBe(0);
  // 背景は部屋の絵（assets/web/home）
  expect(await title.locator(".title-bg").getAttribute("src")).toMatch(/^assets\/web\/home\/.+\.webp$/);

  await button.click();
  await page.waitForTimeout(300);
  await expect(title).toBeHidden();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible(); // 保存が無い＝面接から
  expect(errors).toEqual([]);
});

test("保存があるとき：「つづきから」。押すと今までどおりホームに入り、タイトルは戻ってこない", async ({ page }) => {
  await freshPage(page); // 飛ばして面接を終え、保存を作る
  await interview(page, "カズ");
  expect(await page.evaluate(() => route)).toBe("home");

  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.goto(TITLE_URL); // init script（飛ばす）より ?title=1 が勝つ
  await page.waitForTimeout(400);
  const title = page.locator("#titleScreen");
  await expect(title).toBeVisible();
  await expect(title.getByRole("button")).toHaveText("つづきから");
  expect(await page.evaluate(() => state.player.interviewDone)).toBe(true); // 保存は読めている（裏の状態は壊れていない）

  await title.getByRole("button").click();
  await page.waitForTimeout(300);
  await expect(title).toBeHidden();
  expect(await page.evaluate(() => route)).toBe("home");
  await expect(page.locator(".room-window")).toBeVisible();

  // ゲームの中を巡っても、毎秒の描き直しが走っても、タイトルは出ない
  await page.evaluate(() => setRoute("quests"));
  await page.waitForTimeout(300);
  await page.evaluate(() => setRoute("home"));
  await page.waitForTimeout(1300);
  await expect(title).toBeHidden();
  expect(await page.evaluate(() => titleOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test("タイトルが出ているあいだに描き直しが走っても、ボタンを作り直さない（押し損じを防ぐ）", async ({ page }) => {
  await openTitle(page);
  await page.evaluate(() => { document.querySelector("#titleScreen .title-start").dataset.mark = "same"; });
  await page.evaluate(() => { render(); render(); });
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => document.querySelector("#titleScreen .title-start")?.dataset.mark)).toBe("same");
});

test("保存の有無はタイトルが出る前に決まる：裏で保存が書かれても、初回の人の文字は変わらない", async ({ page }) => {
  await openTitle(page);
  await page.evaluate(() => saveState()); // タイトルの裏で保存が走った（初回の人）
  await page.evaluate(() => { render(); });
  await expect(page.locator("#titleScreen .title-start")).toHaveText("はじめる");
});

test("試験の飛ばし方：__skipTitle があれば（リロードしても）出さない", async ({ page }) => {
  await freshPage(page);
  await expect(page.locator("#titleScreen")).toBeHidden();
  await page.reload();
  await page.waitForTimeout(300);
  await expect(page.locator("#titleScreen")).toBeHidden();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible();
});

// ── P-042 追記2：タイトルの次に出る画面を、タイトルのあいだに先に用意しておく ──
test("先読みの先頭は『次に出る画面』の絵：保存が無ければ面接の立ち絵 a・b・c とバッジ", async ({ page }) => {
  await openTitle(page);
  await page.waitForFunction(() => artPreload.started);
  const r = await page.evaluate(() => ({ urls: artPreload.urls, head: artPreload.headCount }));
  expect(r.head).toBe(4);
  expect(r.urls.slice(0, 4).map((u) => u.split("/").pop())).toEqual([
    "uketsuke-interview-a.webp", "uketsuke-interview-b.webp", "uketsuke-interview-c.webp", "recorder-badge.webp"]);
  // 面接のあとのホームの絵もそのあとに並ぶ（今までの順は保つ。重複なし）
  expect(r.urls).toContain("assets/web/home/summer-uketsuke.webp");
  expect(new Set(r.urls).size).toBe(r.urls.length);
  // 面接の前はホームの窓を組まない
  expect(await page.evaluate(() => roomView)).toBeNull();
});

test("保存があるとき：先読みの先頭はホームの絵とエルシーの寝姿。ホームの窓を先に組む（付けない・保存は動かさない）", async ({ page }) => {
  await freshPage(page);
  await interview(page, "カズ");
  await page.goto(TITLE_URL);
  await page.waitForFunction(() => artPreload.started);
  const before = await page.evaluate(() => localStorage.getItem("expeditionGuildLogMockV011"));
  const r = await page.evaluate(() => ({ urls: artPreload.urls, head: artPreload.headCount, sleep: ROOM_ELSIE_POSES.sleep.img, built: !!roomView, attached: !!roomView?.isConnected }));
  expect(r.urls[0]).toMatch(/^assets\/web\/home\//); // 面接の立ち絵ではなくホームの絵から
  expect(r.urls.slice(0, r.head)).toContain("assets/web/home/" + r.sleep);
  expect(r.urls.slice(0, r.head).some((u) => u.includes("uketsuke-interview"))).toBe(false);
  expect(r.built, "タイトルのうしろでホームの窓を組んでおく").toBe(true);
  expect(r.attached, "まだ画面には付けない").toBe(false);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => localStorage.getItem("expeditionGuildLogMockV011")), "先組みで保存が動いた").toBe(before);
  // 押すと、先に組んだ窓がそのまま付く（作り直さない）
  await page.evaluate(() => { roomView.dataset.mark = "prewarmed"; });
  await page.locator("#titleScreen .title-start").click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => ({ mark: roomView.dataset.mark, attached: roomView.isConnected, route }))).toEqual({ mark: "prewarmed", attached: true, route: "home" });
});

test("先読みが済んでいなくても、押せばすぐ次の画面が出る（待たせない）", async ({ page }) => {
  await openTitle(page);
  await page.route("**/assets/web/**", (route) => route.abort()); // 絵の読み込みは全部失敗する形でも
  await page.locator("#titleScreen .title-start").click();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible({ timeout: 2000 });
});

// ── P-052：タイトルの背景の部屋を、左右にゆっくり往復させる（★ 速さ・形は仮。作者がスマホで見て決める）──
//   動きは CSS アニメーション（transform）なので、試験は Web Animations API で時刻を指して位置を読む（40秒待たない）。
const PHONE = { width: 390, height: 844 }; // スマホ縦。絵（約2:1）は高さに合わせると横にはみ出す

async function bgState(page) {
  return page.evaluate(() => {
    const img = document.querySelector("#titleScreen .title-bg");
    const cs = getComputedStyle(img);
    const r = img.getBoundingClientRect();
    return {
      cls: img.classList.contains("title-bg-pan"),
      pan: parseFloat(img.style.getPropertyValue("--title-pan")),
      name: cs.animationName, dur: cs.animationDuration, ease: cs.animationTimingFunction,
      dir: cs.animationDirection, iter: cs.animationIterationCount,
      anims: img.getAnimations().length,
      left: r.left, right: r.right, vw: document.documentElement.clientWidth, h: r.height, vh: window.innerHeight
    };
  });
}
async function bgAt(page, ms) { // 往復の ms ミリ秒目の絵の左端・右端
  return page.evaluate((t) => {
    const img = document.querySelector("#titleScreen .title-bg");
    const a = img.getAnimations()[0];
    a.pause(); a.currentTime = t;
    const r = img.getBoundingClientRect();
    return { left: r.left, right: r.right };
  }, ms);
}

test("P-052 スマホ縦：背景が横にはみ出す分だけ、片道40秒で左右に往復する（左端から始まり、端で向きが変わる）", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const errors = await openTitle(page);
  const s = await bgState(page);
  expect(s.cls).toBe(true);
  expect(s.pan).toBeGreaterThan(300); // 高さに合わせた絵は幅より広い
  expect(s.name).toBe("title-pan");
  expect(s.dur).toBe("40s"); // 速さの仮（片道）。直す場所は style.css の --title-pan-duration の1か所
  expect(s.ease).toBe("ease-in-out"); // 端では少しゆっくり止まって折り返す
  expect(s.dir).toBe("alternate");
  expect(s.iter).toBe("infinite");
  expect(Math.abs(s.h - s.vh), "絵は画面の高さに合わせる").toBeLessThan(2);

  const T = 40000;
  const start = await bgAt(page, 0);
  expect(start.left, "左端（奥のアーチ側）から始まる").toBeCloseTo(0, 1);
  const end = await bgAt(page, T);
  expect(end.right, "右端まで行く").toBeCloseTo(s.vw, 1);
  expect(end.left).toBeLessThan(-300);
  const back = await bgAt(page, 2 * T);
  expect(back.left, "右端まで行ったら左端へ戻る").toBeCloseTo(0, 1);
  const mid = await bgAt(page, T + T / 2);
  expect(mid.left, "戻る道の途中（ease-in-out の真ん中）").toBeCloseTo(end.left / 2, 0);
  // 端の手前と手前（折り返しの前後）：右端より外へ行かない。折り返しの前は左へ進み、折り返しのあとは右へ戻る
  const before = await bgAt(page, T - 3000), after = await bgAt(page, T + 3000);
  expect(before.left).toBeGreaterThan(end.left);
  expect(after.left).toBeGreaterThan(end.left);
  const before2 = await bgAt(page, T - 6000);
  expect(before2.left, "折り返しの前は左へ進んでいる").toBeGreaterThan(before.left);
  const after2 = await bgAt(page, T + 6000);
  expect(after2.left, "折り返しのあとは右へ戻っている").toBeGreaterThan(after.left);
  for (const t of [0, 5000, T / 2, T, T + 5000, 2 * T, 2.5 * T]) { // どの時刻も、絵が画面を覆っている（隙間が出ない）
    const p = await bgAt(page, t);
    expect(p.left).toBeLessThanOrEqual(0.5);
    expect(p.right).toBeGreaterThanOrEqual(s.vw - 0.5);
  }
  expect(errors).toEqual([]);
});

test("P-052 実時間でも動く：時間をおくと位置が変わる（速さは1か所の値で変わる）", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openTitle(page);
  await page.evaluate(() => { document.getElementById("titleScreen").style.setProperty("--title-pan-duration", "6s"); }); // 速さを1か所の値で変えられる
  const a = await page.evaluate(() => document.querySelector("#titleScreen .title-bg").getBoundingClientRect().left);
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => document.querySelector("#titleScreen .title-bg").getBoundingClientRect().left);
  expect(b, "左へ（絵が右へ動いて見える）動いた").toBeLessThan(a - 20);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("#titleScreen .title-bg")).animationDuration)).toBe("6s");
});

test("P-052 画面の向きや大きさが変わっても、はみ出す分を取り直す（覆ったまま）", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openTitle(page);
  const before = await bgState(page);
  await page.setViewportSize({ width: 600, height: 844 });
  await page.waitForTimeout(150);
  const after = await bgState(page);
  expect(after.pan, "画面が広くなればはみ出す分は減る").toBeLessThan(before.pan);
  expect(after.pan).toBeGreaterThan(100);
  const end = await bgAt(page, 40000);
  expect(end.right).toBeCloseTo(after.vw, 1);
});

test("P-052 横にはみ出さない広い画面では動かさない", async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 600 }); // 絵（約2:1）より横長
  await openTitle(page);
  const s = await bgState(page);
  expect(s.cls).toBe(false);
  expect(s.pan).toBe(0);
  expect(s.name).toBe("none");
  expect(s.anims).toBe(0);
  expect(s.left).toBeCloseTo(0, 1);
  expect(s.right).toBeCloseTo(s.vw, 1);
});

test("P-052 動きを減らす設定では動かさず、左端で止める", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(PHONE);
  await openTitle(page);
  const s = await bgState(page);
  expect(s.pan).toBeGreaterThan(300); // はみ出しはあるが
  expect(s.name).toBe("none");
  expect(s.anims).toBe(0);
  expect(s.left, "左端で止まる").toBeCloseTo(0, 1);
  await page.waitForTimeout(800);
  expect((await bgState(page)).left).toBeCloseTo(0, 1);
});

test("P-052 タイトルの背景に部屋の札・押せる枠は出ない。押しても何も起きない", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openTitle(page);
  expect(await page.evaluate(() => document.querySelectorAll("[data-room-object], .room-hit, .room-thing, .room-frame").length)).toBe(0);
  expect(await page.locator("#titleScreen button").count()).toBe(1); // 「はじめる」だけ（置ける端末の「ホーム画面に置く」は別）
  await page.mouse.click(60, 120); // 背景の上のほう
  await page.mouse.click(330, 700); // 背景の下のほう
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => titleOpen)).toBe(true);
  await expect(page.locator("#titleScreen")).toBeVisible();
});

test("P-052 題名の帯とボタンは動かない：背景が動いても同じ位置で、押せる", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openTitle(page);
  const pos = () => page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n)); };
    return { band: r("#titleScreen .title-band"), name: r("#titleScreen .title-name"), start: r("#titleScreen .title-start") };
  });
  const first = await pos();
  await bgAt(page, 25000);
  expect(await pos()).toEqual(first);
  const nameBox = await page.locator("#titleScreen .title-name").boundingBox();
  expect(nameBox.x).toBeGreaterThanOrEqual(0);
  expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(PHONE.width + 1); // 題名が画面からはみ出さない
  await page.locator("#titleScreen .title-start").click();
  await expect(page.getByText("ようこそ、西端ギルドへ！").first()).toBeVisible({ timeout: 2000 });
  expect(await page.evaluate(() => titlePanCleanup)).toBeNull(); // 閉じたら大きさの見張りを外す
});
