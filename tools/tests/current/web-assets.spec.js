// 画面が読む絵は「表示用の版」（assets/web/ の WebP）だけ・起動後の先読み（2026-12-07・P-041）。
//
// ★ 元の大きい絵（assets/ の PNG・JPG）はリポジトリに残すが、画面は読まない。作り直しは `python3 tools/make-web-assets.py`。
// ★ ここで見るのは機械で見られる3つ：①読んだ絵が全部 assets/web/ の下で1枚300KB以下／②app.js の表（ROOM_PARTS・ROOM_ELSIE_POSES）の
//   iw・ih が絵の寸法と合っている（縦横比に使うので）／③表示の最大幅の2倍の解像度がある（元の絵が小さいときは元のまま）。
//   ★ 見た目（顔の目印・縁のにじみ）は機械では見られない＝PR の前後の画像で人が見る。
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { REPO, freshPage, interview } = require("../helpers/app");

const WEB = path.join(REPO, "assets", "web");
const KB300 = 300 * 1024;

// 元の絵の寸法（PNG は IHDR・JPEG は SOF から）。元の絵が無ければ null
function originalSize(rel) {
  for (const ext of ["png", "jpg"]) {
    const f = path.join(REPO, "assets", `${rel}.${ext}`);
    if (!fs.existsSync(f)) continue;
    const b = fs.readFileSync(f);
    if (ext === "png") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

// 起動したあと、先読みが終わるまで待つ
async function waitPreload(page) {
  await page.waitForFunction(() => artPreload.started && artPreload.queue.length === 0 && artPreload.active === 0, null, { timeout: 30000 });
}

test.describe("表示用の絵と先読み（P-041）", () => {
  test("assets/web の WebP は全部300KB以下。元の絵が残っている", async () => {
    const files = [];
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
    walk(WEB);
    expect(files.length).toBeGreaterThanOrEqual(26);
    for (const f of files) {
      expect(f.endsWith(".webp"), f).toBe(true);
      expect(fs.statSync(f).size, `${path.relative(REPO, f)} のサイズ`).toBeLessThanOrEqual(KB300);
      const rel = path.relative(WEB, f).replace(/\.webp$/, "");
      expect(originalSize(rel), `${rel}：元の絵（assets/ の PNG・JPG）が残っている`).not.toBeNull();
    }
  });

  test("起動から面接・ホーム・エルシーの動き・立ち絵の道具まで、読んだ絵は全部 assets/web の下（元の絵は読まない）", async ({ page }) => {
    const seen = new Set();
    page.on("request", (r) => { const m = r.url().match(/\/assets\/(.+?)(\?|$)/); if (m) seen.add(decodeURIComponent(m[1])); });
    const errors = await freshPage(page);
    await interview(page);
    await page.waitForTimeout(600);
    await waitPreload(page);
    await page.evaluate(() => { for (const k of ["depart", "left", "greet"]) { try { roomElsiePlay?.(k); } catch (_) { /* 見たいのは読んだ絵だけ */ } } });
    await page.waitForTimeout(300);
    expect(seen.size, "絵を1枚以上読んでいる").toBeGreaterThan(10);
    for (const u of seen) expect(u.startsWith("web/"), `読んだ絵：assets/${u}`).toBe(true);
    expect(errors).toEqual([]);
  });

  test("表の iw・ih は絵の寸法そのもの（縦横比に使う）。元の絵との縦横比のずれも1%以内", async ({ page }) => {
    await freshPage(page);
    const rows = await page.evaluate(async () => {
      const entries = [...ROOM_PARTS.map((p) => ({ id: `parts/${p.id}`, img: p.img, iw: p.iw, ih: p.ih })),
        ...Object.entries(ROOM_ELSIE_POSES).map(([k, p]) => ({ id: `elsie/${k}`, img: p.img, iw: p.iw, ih: p.ih })),
        { id: "parts/hourglass-glass", img: ROOM_HOURGLASS.glassImg, iw: ROOM_HOURGLASS.glassIw, ih: ROOM_HOURGLASS.glassIh }]; // 砂時計のガラス（P-053）
      const out = [];
      for (const e of entries) {
        const im = new Image();
        im.src = ROOM_ASSET_DIR + e.img;
        await im.decode();
        out.push({ ...e, nw: im.naturalWidth, nh: im.naturalHeight });
      }
      return out;
    });
    expect(rows.length).toBe(13); // 部屋のパーツ5（寝床・ペン・本2つ（P-055）・砂時計の台）＋砂時計のガラス1＋エルシー7
    for (const r of rows) {
      expect([r.iw, r.ih], `${r.id}：表の iw・ih と WebP の寸法`).toEqual([r.nw, r.nh]);
      const o = originalSize("home/" + r.img.replace(/\.webp$/, ""));
      expect(o, `${r.id}：元の絵`).not.toBeNull();
      expect(Math.abs(r.nw / r.nh / (o.w / o.h) - 1), `${r.id}：元の絵との縦横比のずれ`).toBeLessThan(0.01);
    }
  });

  test("表示の最大幅の2倍の解像度がある（PC 2560×1440 の部屋と面接の枠。元の絵が小さいときは元のまま）", async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await freshPage(page);
    // 面接の枠（立ち絵）
    const faces = await page.evaluate(() => [...document.querySelectorAll(".interview-face")].map((i) => ({ src: i.getAttribute("src"), w: i.getBoundingClientRect().width, nw: i.naturalWidth })));
    expect(faces.length).toBeGreaterThanOrEqual(3);
    for (const f of faces) {
      const o = originalSize(f.src.replace(/^assets\/web\//, "").replace(/\.webp$/, ""));
      expect(f.nw, `${f.src}（枠 ${Math.round(f.w)}px）`).toBeGreaterThanOrEqual(Math.min(o.w, 2 * f.w) - 1);
    }
    await interview(page);
    await page.waitForTimeout(600);
    const stage = await page.evaluate(() => document.querySelector(".room-stage").getBoundingClientRect().width);
    expect(stage, "部屋の幅は PC 2560×1440 で約2036px（作るときの前提 STAGE_MAX）").toBeGreaterThan(2000);
    expect(stage).toBeLessThan(2070);
    const rows = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll(".room-stage > .room-uk, .room-stage .room-part img, .room-stage .room-elsie img, .room-stage .room-tg:not([hidden]) .room-st")]
        .filter((i) => i.getAttribute("src") && i.getBoundingClientRect().width > 0);
      return imgs.map((i) => ({ src: i.getAttribute("src"), w: i.getBoundingClientRect().width, nw: i.naturalWidth }));
    });
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const r of rows) {
      const o = originalSize(r.src.replace(/^assets\/web\//, "").replace(/\.webp$/, ""));
      expect(r.nw, `${r.src}（表示 ${Math.round(r.w)}px）`).toBeGreaterThanOrEqual(Math.min(o.w, 2 * r.w) - 1);
    }
    // 今は見えていないエルシーの絵（7枚）も、表の w（部屋の幅に対する％）から同じ基準で見る
    const poses = await page.evaluate(async () => {
      const out = [];
      for (const [k, p] of Object.entries(ROOM_ELSIE_POSES)) { const im = new Image(); im.src = ROOM_ASSET_DIR + p.img; await im.decode(); out.push({ k, img: p.img, w: p.w, nw: im.naturalWidth }); }
      return out;
    });
    for (const p of poses) {
      const o = originalSize("home/" + p.img.replace(/\.webp$/, ""));
      expect(p.nw, `エルシー ${p.k}（表示 ${Math.round((p.w / 100) * stage)}px）`).toBeGreaterThanOrEqual(Math.min(o.w, 2 * (p.w / 100) * stage) - 2);
    }
  });

  test("先読み：最初の画面を描いたあとに始まり、面接の立ち絵・今のホームの絵・エルシーの絵まで全部読み込む。置き場所の無い絵は読まない", async ({ page }) => {
    const errors = await freshPage(page);
    await waitPreload(page);
    const r = await page.evaluate(() => ({
      urls: artPreload.urls,
      imgs: artPreload.images.map((i) => ({ src: i.getAttribute("src") ?? i.src, ok: i.complete && i.naturalWidth > 0 })),
      elsie: roomElsie.preloaded
    }));
    expect(r.elsie, "roomElsiePlay の「最初に動かすときに読む」はそのまま残る（先読みでは旗を立てない＝先読みが間に合わなくても保険が働く）").toBe(false);
    expect(r.imgs.length).toBe(r.urls.length);
    expect(r.imgs.every((i) => i.ok), "読み込めなかった絵が無い").toBe(true);
    const names = r.urls.map((u) => u.replace(/^assets\/web\//, ""));
    for (const need of ["portrait/uketsuke-interview-a.webp", "portrait/uketsuke-interview-c.webp", "icons/recorder-badge.webp", "home/summer-uketsuke.webp",
      "home/parts/elsie-bed.webp", "home/parts/pen.webp", "home/parts/desk-closed-book.webp", "home/parts/desk-open-book.webp", "home/parts/hourglass-stand.webp", "home/parts/hourglass-glass.webp", "home/elsie/sleep.webp", "home/elsie/run-a.webp", "home/elsie/greet.webp", "home/elsie/sit.webp"]) {
      expect(names, need).toContain(need);
    }
    expect(names.filter((n) => /-static-empty\.webp$|winter-orig-empty\.webp$/.test(n)).length, "背景は4季節ぶん（夏は朝・昼・夕の3枚）＝6枚").toBe(6);
    expect(names.filter((n) => /-dapple\.webp$/.test(n)).length, "木漏れ日の層は冬を除く5枚").toBe(5);
    expect(names.some((n) => n.includes("chibi")), "置き場所の無いデフォルメは先読みしない").toBe(false);
    // すぐ要る絵（面接の立ち絵 a・b・c とバッジ）が先頭
    expect(names.slice(0, 4)).toEqual(["portrait/uketsuke-interview-a.webp", "portrait/uketsuke-interview-b.webp", "portrait/uketsuke-interview-c.webp", "icons/recorder-badge.webp"]);
    expect(errors).toEqual([]);
  });

  test("先読みは最初の画面を遅らせない：絵を読み込み始めるのは load のあと（それまでは app.js が new Image() を作らない）", async ({ page }) => {
    await page.addInitScript(() => {
      const O = window.Image;
      window.__imageAt = [];
      window.Image = function (...a) { window.__imageAt.push(document.readyState); return new O(...a); };
      window.Image.prototype = O.prototype;
    });
    await freshPage(page);
    await waitPreload(page);
    const at = await page.evaluate(() => window.__imageAt);
    expect(at.length, "先読みの絵を作った").toBeGreaterThan(20);
    expect(new Set(at), "どれも読み込みが済んだあと（readyState が complete）").toEqual(new Set(["complete"]));
  });
});
