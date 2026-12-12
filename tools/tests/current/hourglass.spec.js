// ホームの砂時計（2026-12-09・P-053）。台（ROOM_PARTS の "hourglass"）の上に、ガラス（絵・回る）と砂（コードで描く SVG）を重ねる。
//   遠征の残りを砂で見せる（いちばん早く帰る遠征。体験版の倍率を含む）。出発するとガラスが返る。★ 位置・大きさ・速さ・返す時間は仮・作者未確認。
//   ここで見るのは「出る・量が合う・返る・動かせる・タイトルに出ない」。見た目（砂の色・隙間）は写真で見る。
const { test, expect } = require("@playwright/test");
const { PLAIN_URL, freshPage, interview, departQuest, seedFirstReport } = require("../helpers/app");

const PART = '.room-part[data-part="hourglass"]';
// 砂の量（上の砂・下の砂の面積の、満杯に対する割合）を DOM の SVG から数える（上は直線だけの多角形＝正確。下は山の曲線を端点でなぞるので近似）
const sandFractions = (page) => page.evaluate((sel) => {
  const area = (d) => {
    const n = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    let a = 0;
    for (let i = 0; i < n.length; i += 2) { const j = (i + 2) % n.length; a += n[i] * n[j + 1] - n[j] * n[i + 1]; }
    return Math.abs(a) / 2;
  };
  const up = document.querySelector(`${sel} .hg-sand .hg-up`);
  const low = document.querySelector(`${sel} .hg-sand .hg-low`);
  // 満杯の上の砂（remain=1）の面積。作って数える（表示には使わない）
  const t = document.createElement("div"); t.innerHTML = `<svg>${roomHourglassSandSvg(1, false)}</svg>`;
  const full = area(t.querySelector(".hg-up").getAttribute("d"));
  return {
    up: up ? area(up.getAttribute("d")) / full : 0,
    low: low ? area(low.getAttribute("d").replace(/Q/, "L")) / full : 0,
    stream: document.querySelectorAll(`${sel} .hg-stream`).length,
    hasUp: !!up, hasLow: !!low
  };
}, PART);

// 遠征を1本出して、その遠征の残りを r に合わせる（所要時間は長く＝加速しても帰らない）。倍率 speed（?dev=1 の道具）
async function setRemain(page, r, { speed = 1, index = 0 } = {}) {
  await page.evaluate(([r, speed, index]) => {
    state.demoSpeed = speed;
    const e = state.expeditions[index];
    e.durationMs = 3600000 * 24;
    const real = e.durationMs / getDemoSpeed();
    e.startTime = Date.now() - real * (1 - r);
    syncRoomView();
  }, [r, speed, index]);
}

test.describe("ホームの砂時計（P-053）", () => {
  test("部屋のパーツとして出る：台とガラスは別の層。ガラスは台の箱の中の％で置いてある。押せる枠は机に置かれてから（P-058）。遠征が無いときは砂は全部下・筋なし", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await expect(page.locator(PART)).toHaveCount(1);
    const info = await page.evaluate((sel) => {
      const part = document.querySelector(sel);
      const imgs = [...part.querySelectorAll("img")];
      return { n: imgs.length, loaded: imgs.map((i) => [i.complete, i.naturalWidth > 0]), srcs: imgs.map((i) => i.getAttribute("src")),
        glassInside: !!part.querySelector(".hg-glass img"), standFirst: part.querySelector("img").parentElement === part };
    }, PART);
    expect(info.n).toBe(2);
    expect(info.srcs[0]).toContain("hourglass-stand");
    expect(info.srcs[1]).toContain("hourglass-glass");
    expect(info.loaded.every(([c, ok]) => c && ok)).toBe(true);
    expect(info.standFirst, "台の絵が先（partInfo は最初の img を見る）").toBe(true);
    // 押せる枠は P-058 で付いた（押すと遠征中の画面。expedition-gauge.spec.js が見る）。机に置かれる前は枠も無い
    await expect(page.locator('[data-room-object="hourglass"]')).toHaveCount(0);
    expect(await page.evaluate(() => ROOM_OBJECTS.some((o) => o.id === "hourglass"))).toBe(true);
    // 遠征なし＝全部下
    const f = await sandFractions(page);
    expect(f.hasUp, "上の砂なし").toBe(false);
    expect(f.hasLow, "下の砂あり").toBe(true);
    expect(f.low).toBeGreaterThan(0.95);
    expect(f.stream, "筋なし").toBe(0);
    expect(await page.evaluate(() => roomHourglassRemain())).toBeNull();
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("遠征中は残りの割合に合う：上の砂＝残り・下の砂＝過ぎた分。倍率（等倍・60倍・3600倍）を変えても合う。筋が落ちる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction(() => !roomHourglass.flipping, undefined, { timeout: 5000 });
    for (const speed of [1, 60, 3600]) {
      for (const r of [0.9, 0.5, 0.15]) {
        await setRemain(page, r, { speed });
        const rem = await page.evaluate(() => roomHourglassRemain());
        expect(Math.abs(rem - r), `${speed}倍 残り${r} の roomHourglassRemain`).toBeLessThan(0.01);
        const f = await sandFractions(page);
        expect(Math.abs(f.up - r), `${speed}倍 残り${r}：上の砂の割合 ${f.up.toFixed(3)}`).toBeLessThan(0.03);
        expect(Math.abs(f.low - (1 - r)), `${speed}倍 残り${r}：下の砂の割合 ${f.low.toFixed(3)}`).toBeLessThan(0.12);
        expect(f.stream, `${speed}倍 残り${r}：筋`).toBe(1);
      }
    }
    // 残りがほぼ無いと上の砂は消え、筋も止まる
    await setRemain(page, 0.0, { speed: 1 });
    const end = await sandFractions(page);
    expect(end.hasUp).toBe(false);
    expect(end.stream).toBe(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("量が変わっても落ちる筋の要素は作り直さない（作り直すと破線の動きが毎秒途切れる）", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction(() => !roomHourglass.flipping, undefined, { timeout: 5000 });
    await setRemain(page, 0.8);
    await page.evaluate((sel) => { window.__line = document.querySelector(`${sel} .hg-stream`); }, PART);
    await setRemain(page, 0.4);
    const r = await page.evaluate((sel) => ({ same: document.querySelector(`${sel} .hg-stream`) === window.__line, n: document.querySelectorAll(`${sel} .hg-stream`).length, y2: Number(window.__line.getAttribute("y2")) }), PART);
    expect(r.same, "同じ要素").toBe(true);
    expect(r.n).toBe(1);
    expect(r.y2, "長さ（下の砂の山の頂）は新しい量に合う").toBeGreaterThan(700);
    const f = await sandFractions(page);
    expect(Math.abs(f.up - 0.4)).toBeLessThan(0.03);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("2本出したら、早く帰るほうの残りを見せる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction(() => !roomHourglass.flipping, undefined, { timeout: 5000 });
    // 1本目：残り 0.8（長さ A）。2本目：残り 0.3（早く帰る。長さは違う）
    await page.evaluate(() => {
      state.demoSpeed = 1;
      const a = state.expeditions[0];
      a.durationMs = 3600000 * 10; a.startTime = Date.now() - a.durationMs * 0.2;
      const b = { ...a, id: "exp_second_test", durationMs: 3600000 * 2, startTime: Date.now() - 3600000 * 2 * 0.7 };
      state.expeditions = [a, b];
      syncRoomView();
    });
    const rem = await page.evaluate(() => roomHourglassRemain());
    expect(Math.abs(rem - 0.3), "早く帰る2本目の残り").toBeLessThan(0.01);
    const f = await sandFractions(page);
    expect(Math.abs(f.up - 0.3)).toBeLessThan(0.03);
    // 順番を逆にしても同じ（並びで決めない）
    await page.evaluate(() => { state.expeditions = [...state.expeditions].reverse(); syncRoomView(); });
    expect(Math.abs((await page.evaluate(() => roomHourglassRemain())) - 0.3)).toBeLessThan(0.01);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("出発するとガラスが返る（180度・約1.2秒）。台は動かない。回り終えたら新しい残りで落ちはじめる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    // ★ P-055：最初の遠征を送り出すまで砂時計は机に置かれていない（隠れている）。置かれた直後から返す＝最初の遠征の出発でも返る
    expect(await page.evaluate((sel) => document.querySelector(sel).hidden, PART), "出発の前は置かれていない").toBe(true);
    await departQuest(page, "ギルドの掃除", "等倍");
    // 返っている最中
    await page.waitForFunction(() => roomHourglass.flipping, undefined, { timeout: 5000 });
    expect(await page.evaluate((sel) => document.querySelector(sel).hidden, PART), "置かれた直後から返している").toBe(false);
    const before = await page.evaluate((sel) => { const r = document.querySelector(`${sel} img`).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)); }, PART);
    const mid = await page.evaluate((sel) => { const g = document.querySelector(`${sel} .hg-glass`); return { t: g.style.transform, tr: g.style.transition }; }, PART);
    expect(mid.t).toBe("rotate(180deg)");
    expect(mid.tr).toContain("1200ms");
    const stand = await page.evaluate((sel) => { const r = document.querySelector(`${sel} img`).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)); }, PART);
    expect(stand, "台は動かない").toEqual(before);
    // 回り終えた：返す前に戻した向き（transform なし）・新しい残り（ほぼ満杯）で筋が落ちる
    await page.waitForFunction(() => !roomHourglass.flipping, undefined, { timeout: 5000 });
    const done = await page.evaluate((sel) => document.querySelector(`${sel} .hg-glass`).style.transform, PART);
    expect(done).toBe("");
    const standAfter = await page.evaluate((sel) => { const r = document.querySelector(`${sel} img`).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)); }, PART);
    expect(standAfter, "返し終わっても台は動かない").toEqual(before);
    await page.waitForFunction((sel) => !!document.querySelector(`${sel} .hg-sand .hg-up`), PART, { timeout: 5000 });
    const f = await sandFractions(page);
    expect(f.up, "出発したばかり＝ほぼ全部上").toBeGreaterThan(0.9);
    expect(f.stream).toBe(1);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("返す予約：遠征がもう無ければ捨てる／窓が無いあいだは残す／返している間に積まれた分は返し終わりに続けて返す／タイマーが遅れても返し終わりの時刻を過ぎれば終わらせる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    // ① 遠征が無い：予約は捨てる（返さない）
    await page.evaluate(() => { roomHourglassQueueFlip(); roomHourglassStartPending(); });
    expect(await page.evaluate(() => [roomHourglass.pending, roomHourglass.flipping])).toEqual([false, false]);
    // ② 遠征があり、窓が無い（接続されていない）：予約は残る。窓が戻れば始まる
    await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction(() => !roomHourglass.flipping, undefined, { timeout: 5000 });
    const kept = await page.evaluate(() => {
      const saved = roomView; roomView = null;
      roomHourglassQueueFlip(); roomHourglassStartPending();
      const a = [roomHourglass.pending, roomHourglass.flipping];
      roomView = saved;
      return a;
    });
    expect(kept, "窓が無いあいだは予約が残り、返してもいない").toEqual([true, false]);
    await page.evaluate(() => roomHourglassStartPending());
    expect(await page.evaluate(() => [roomHourglass.pending, roomHourglass.flipping])).toEqual([false, true]);
    // ③ 返している間に積む：返し終わりに続けて返す（予約は残り、終わった直後にまた返し始める）
    await page.evaluate(() => roomHourglassQueueFlip());
    expect(await page.evaluate(() => roomHourglass.pending)).toBe(true);
    await page.waitForFunction(() => roomHourglass.flipping === false || roomHourglass.pending === false, undefined, { timeout: 5000 });
    await page.waitForFunction(() => roomHourglass.pending === false && roomHourglass.flipping, undefined, { timeout: 5000 }); // 続けて返し始めた
    // ④ タイマーが遅れた（裏のタブ）：返し終わりの時刻を過ぎていれば、砂の同期が終わらせる
    await page.evaluate(() => { clearTimeout(roomHourglass.timer); roomHourglass.until = performance.now() - 1000; syncRoomHourglass(roomView); });
    const end = await page.evaluate((sel) => ({ flipping: roomHourglass.flipping, t: document.querySelector(`${sel} .hg-glass`).style.transform }), PART);
    expect(end).toEqual({ flipping: false, t: "" });
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("返る直前の砂は、回り終えた姿の鏡（上下を入れ替えたもの）。遠征が無かったなら＝下に全部、が回って上に全部になる", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction(() => roomHourglass.flipping, undefined, { timeout: 5000 });
    const f = await sandFractions(page);
    expect(f.hasUp, "返す前は、全部下（遠征が無かったときの姿と同じ）").toBe(false);
    expect(f.low).toBeGreaterThan(0.9);
    expect(f.stream, "返っている間は筋なし").toBe(0);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("動きを減らす設定では回さず、すぐ新しい量になる", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await freshPage(page);
    await interview(page);
    await departQuest(page, "ギルドの掃除", "等倍");
    await page.waitForFunction((sel) => !!document.querySelector(`${sel} .hg-sand .hg-up`), PART, { timeout: 5000 });
    const r = await page.evaluate((sel) => { const g = document.querySelector(`${sel} .hg-glass`); return { t: g.style.transform, tr: g.style.transition, flipping: roomHourglass.flipping }; }, PART);
    expect(r.t).toBe("");
    expect(r.tr).toBe("");
    expect(r.flipping).toBe(false);
    const f = await sandFractions(page);
    expect(f.up).toBeGreaterThan(0.9);
    // 筋は止まって静止（動きを減らす）
    const anim = await page.evaluate(() => getComputedStyle(document.querySelector(".hg-stream")).animationName);
    expect(anim).toBe("none");
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("?dev=1 のパーツの道具で動かせる：台ごと動き、ガラスは台に対して同じ位置のまま", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await seedFirstReport(page); // 砂時計は最初の遠征を送り出すか報告書が届くまで机に置かれない（P-055。隠れた絵は測れない）
    const rel = () => page.evaluate((sel) => {
      const s = document.querySelector(`${sel} img`).getBoundingClientRect();
      const g = document.querySelector(`${sel} .hg-glass img`).getBoundingClientRect();
      return { sx: (s.left + s.right) / 2, sw: s.width, gx: ((g.left + g.right) / 2 - s.left) / s.width, gy: ((g.top + g.bottom) / 2 - s.top) / s.height, gw: g.width / s.width };
    }, PART);
    const a = await rel();
    await page.evaluate(() => { setRoomDevPart("hourglass", { x: 40, y: 60, w: 10 }); roomState.objectsHtml = null; syncRoomView(); });
    const st = await page.evaluate(() => { const p = roomPartNow(ROOM_PARTS.find((q) => q.id === "hourglass")); return { x: p.x, y: p.y, w: p.w }; });
    expect(st).toEqual({ x: 40, y: 60, w: 10 });
    const b = await rel();
    expect(b.sw, "幅が変わった").toBeGreaterThan(a.sw);
    expect(Math.abs(b.gx - a.gx)).toBeLessThan(0.005);
    expect(Math.abs(b.gy - a.gy)).toBeLessThan(0.005);
    expect(Math.abs(b.gw - a.gw)).toBeLessThan(0.005);
    // 書き出しにも載る（「今の値を写す」）
    expect(await page.evaluate(() => devExportText())).toContain('id: "hourglass"');
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("ガラスは台の腕の間に収まる：ガラスの軸の真ん中が、台の受け金具の高さの真ん中に来る", async ({ page }) => {
    const errors = await freshPage(page);
    await interview(page);
    await seedFirstReport(page); // 砂時計は最初の遠征を送り出すか報告書が届くまで机に置かれない（P-055。隠れた絵は測れない）
    const r = await page.evaluate((sel) => {
      const s = document.querySelector(`${sel} img`).getBoundingClientRect();
      const g = document.querySelector(`${sel} .hg-glass img`).getBoundingClientRect();
      const H = ROOM_HOURGLASS;
      // ガラスの絵の中の軸（pivot）の画面位置
      const px = g.left + g.width * (H.pivotX / H.glassW), py = g.top + g.height * (H.pivotY / H.glassH);
      return { dx: (px - (s.left + s.width * (H.axleX / H.standW))) / s.width, dy: (py - (s.top + s.height * (H.axleY / H.standH))) / s.height };
    }, PART);
    expect(Math.abs(r.dx)).toBeLessThan(0.005);
    expect(Math.abs(r.dy)).toBeLessThan(0.005);
    expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
  });

  test("タイトル画面（P-052）には出さない", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    await page.goto(PLAIN_URL + "?title=1");
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
    await page.reload();
    await page.waitForTimeout(400);
    await expect(page.locator("#titleScreen")).toBeVisible();
    await expect(page.locator(PART)).toHaveCount(0);
    await expect(page.locator(".hg-glass")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
