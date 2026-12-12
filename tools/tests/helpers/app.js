// 画面を触るための共通処理（2026-09-22・EX-143）。
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..", "..");
// ★ 試験は ?dev=1 で開く（Mock の道具＝時間加速などを使うので。EX-158）。道具を隠した「テスターに渡す形」は PLAIN_URL。
const PLAIN_URL = `file://${REPO}/index.html`;
const URL = `${PLAIN_URL}?dev=1`;

// ★ **どのテストも必ずここから始める**（EX-143 の裁定）。
//   file:// は全テストで同じオリジンなので、消さないと前のテストの保存を踏む。
//   ⚠️ 使い捨ての動線ハーネスは、1つのブラウザで依頼を連続で回して
//     「遠征開始が押せない」で2回中断した（負傷と回復待ちが溜まったため）。
//     **1テスト＝1つまっさらな状態**にして、その形を構造的に避ける。
async function freshPage(page) {
  await skipTitle(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
  await page.goto(URL);
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* 私用モード等 */ } });
  await page.reload();
  await appReady(page);
  return errors;
}

// ★ 固定の時間待ちを「状態を待つ」に置き換えるための共通の待ち（2026-12-08・P-048）。
//   遅い CPU（クラウドの2コア）では、固定の 80〜450ms が足りずに、押す物がまだ無い・画面がまだ移っていない
//   形で次の操作に進み、試験が毎回違う所で落ちた。待つ相手は時間ではなく、アプリが持つ状態にする。
//   ⚠️ 時間そのものを確かめる試験（フェードの ms・約8秒の明滅・加速の速さ）の待ちは、ここで置き換えない（待ちが期待の一部）。

// ページが組み上がった（読み込みが済み、最初の描画が出ている）まで待つ。
async function appReady(page) {
  await page.waitForFunction(
    () => document.readyState === "complete" && typeof render === "function" && (document.getElementById("app")?.children.length ?? 0) > 0,
    undefined, { timeout: 30_000, polling: 50 });
  // 次の2コマ（描画の1巡）。ここまで来れば、起動直後の描き直しは済んでいる
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

// 面接・窓・画面の「どこまで進んだか」の印。押したあと、これが変わるまで待つ（描き直しが済んだ印）。
const VIEW_KEY = () => `${route}|${interviewStep}|${JSON.stringify(speechWindowPage)}`;
async function viewKey(page) { return page.evaluate(VIEW_KEY); }
async function waitViewChanged(page, before, timeout = 15_000) {
  await page.waitForFunction(`(${VIEW_KEY.toString()})() !== ${JSON.stringify(before)}`, undefined, { timeout, polling: 50 });
}

// ★ タイトル画面（2026-12-07・P-042）は試験では飛ばす。init script はこの page の以後の移動・リロードのすべてで効く
//   ＝freshPage を先に呼んでから goto(PLAIN_URL) する試験も、リロードする試験もそのまま動く。タイトルの試験だけ `?title=1` で出す。
//   freshPage を通らずに page.goto する試験は、goto の前にこれを呼ぶ。
async function skipTitle(page) {
  await page.addInitScript(() => { window.__skipTitle = true; });
}

// 面接を通す（2026-10-23・EX-162 で台本の確定稿に合わせた）。
//   名前 → 志望動機（返事だけ・保存しない）→ 名簿の記録は「あとで」で飛ばす。★ name を空にすると無記名（記録員）の道を通る。
//   ★ 台本の文は会話の窓に1ページずつ出る（続き ▼）。押す相手が出るまで「続き」をめくる。
async function interview(page, name = "カズ") {
  const turnUntil = async (locator) => {
    for (let i = 0; i < 10 && !(await locator.isVisible()); i++) {
      const before = await viewKey(page);
      await page.locator(".window-next").first().click();
      await waitViewChanged(page, before); // 固定の 80ms ではなく、ページが進んだ印を待つ（P-048）
    }
  };
  const click = async (text) => {
    const target = page.getByRole("button", { name: text, exact: true }).first();
    await turnUntil(target);
    const before = await viewKey(page);
    await target.click();
    await waitViewChanged(page, before); // 固定の 150ms ではなく、画面が移った印を待つ（P-048）
  };
  await click("面接を始める");
  const nameInput = page.locator("#interviewNameInput");
  await turnUntil(nameInput); // 名前の欄は窓の最後のページにだけ出る
  await nameInput.fill(name);
  await click("次へ");
  if (!name) await click("このまま進む"); else await click("次へ");
  await click("お金のため");
  for (let i = 0; i < 7; i++) await click("次へ"); // 返事 → 合格 → 福利厚生 → バッジ → 名乗り → 扉の音 → 皆の挨拶
  await click("あとで");
  await click("次へ");
  await click("はい");
  // 固定の 450ms ではなく、ホームの部屋が組み上がるまで待つ（P-048）
  await page.waitForFunction(() => route === "home" && interviewStep === 0 && !!document.querySelector(".room-stage"), undefined, { timeout: 15_000, polling: 50 });
}

// 掲示板に並んでいる依頼の題名。
function boardTitles(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".quest-card")].map((c) => c.querySelector("h3").innerText.replace("🚨 ", "")));
}

// ★ 解放状態だけを先に作る（本物の報告書を積む）。
//   ⚠️ 偽の形の行を入れない——報告書棚も掲示板も同じ配列を読むので、
//     形が足りないと描画側が落ちて「実装の不具合」に見える。
async function seedClearedQuests(page, questIds) {
  await page.evaluate((ids) => {
    ids.forEach((id, i) => {
      const r = generateReport({
        questId: id,
        adventurerIds: ["adv_mina"],
        adventurerItemIds: {},
        seed: 100 + i,
        departTimeOfDay: "昼",
        departWeather: "晴れ",
        startTime: 0,
        durationMs: 1,
      });
      r.id = `report_seed_${i}`;
      r.questId = id;
      state.reports.unshift(r);
    });
    saveState();
  }, questIds);
  await page.reload();
  await page.waitForTimeout(400);
}

// 掲示板から題名で1件選び、冒険者1人と支給品（あれば）を付けて出発する。
// speed … "等倍" / "60倍" / "3600倍"
async function departQuest(page, title, speed = "60倍") {
  await page.evaluate(() => setRoute("quests"));
  await page.waitForTimeout(400);
  const picked = await page.evaluate((t) => {
    const cards = [...document.querySelectorAll(".quest-card")];
    const i = cards.findIndex((c) => c.querySelector("h3").innerText.includes(t));
    if (i < 0) return null;
    cards[i].click();
    return cards[i].querySelector("h3").innerText;
  }, title);
  if (!picked) throw new Error(`掲示板に「${title}」がありません。並んでいるのは: ${(await boardTitles(page)).join(" / ")}`);
  await page.waitForTimeout(250);

  const chosen = await page.evaluate(() => {
    const free = [...document.querySelectorAll(".adventurer-card")]
      .filter((c) => /待機中/.test(c.innerText) && !/エルシー/.test(c.innerText));
    if (!free.length) return null;
    free[0].click();
    return (free[0].innerText.split("\n").find((l) => l.trim()) || "").trim();
  });
  if (!chosen) throw new Error("待機中の冒険者がいません（まっさらな状態から始めていない可能性）");
  await page.waitForTimeout(250);

  const item = page.locator(".item-assign-btn").first();
  if (await item.count()) { await item.click(); await page.waitForTimeout(250); }

  await page.getByText(speed, { exact: true }).first().click();
  await page.waitForTimeout(150);
  const reportsBefore = await page.evaluate(() => state.reports.length);
  const start = page.getByRole("button", { name: "遠征開始" });
  await start.click();
  return { picked, chosen, reportsBefore };
}

// 帰還を待ち、報告書が読める画面まで進める。
// ★ 「帰還を確認する」の**有無で判定しない**。あのボタンはホームの帰還カードにしか出ないので、
//   どの画面で完了したかで出たり出なかったりする（④-b で実際に出なかった）。
//   ★ 判定は**状態**で行う——遠征が1本も残っておらず、報告書が1通増えていること。
async function waitForReturn(page, reportsBefore, timeoutMs = 30_000) {
  await page.waitForFunction(
    (before) => (state.expeditions ?? []).length === 0 && state.reports.length > before,
    reportsBefore,
    { timeout: timeoutMs, polling: 200 }
  );
  const back = page.getByRole("button", { name: "帰還を確認する" }).first();
  if (await back.count()) {
    await back.click();
  } else {
    await page.evaluate(() => setRoute("result"));
  }
  await page.waitForTimeout(600);
}

// ★ 手前の机は最初は空（P-055）。開いた帳面（＝書類・書類の山の押せる枠）と砂時計は最初の報告書が届いてから、閉じた本（＝生態目録）は最初の生き物に出会ってから置かれる。
//   書類・書類の山・本・砂時計を触る試験は、先にこれで置く（本物の報告書・生態目録の枠を積む。どちらも保存して描き直す。報告書は「開封済み」）。
async function seedFirstReport(page, id = "report_desk_seed") {
  await page.evaluate((rid) => {
    const r = generateReport({ questId: "quest_tavern_errand", adventurerIds: ["adv_mina"], adventurerItemIds: {}, seed: 1, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
    r.id = rid; r.opened = true;
    state.reports.unshift(r); saveState(); render();
  }, id);
}
async function seedFirstCreature(page) {
  await page.evaluate(() => {
    state.ecologyRecord = { er_t: { id: "er_t", target: "森喰い兎", name: null, nameDraft: "", nameConfirmedAt: null, area: "", category: "", confirmed: [], guess: "", nextCheck: "", legacy: "" } };
    saveState(); render();
  });
}

// ★ 出来事の知らせ（P-050）は、部屋の下のカードではなく、受付嬢の窓（route "notices"）の中に出る。
//   知らせのカードを見る・押す試験は、先にこれで窓の中でその知らせを開く（id は app.js の homeNotices：return／money／talk／bond／ecology／bind／trialEnd）。
//   ★ 画面の押し方（吹き出し→一覧→項目）は home-notices.spec.js で確かめている。ここは近道（開く先は同じ）。
async function openNotice(page, id) {
  await page.evaluate((i) => openHomeNotice(i), id);
  await page.waitForFunction(() => route === "notices" && !!document.querySelector("#screenBody .card"), undefined, { timeout: 15_000, polling: 50 });
}

// 面接を「合格です！」のページの手前まで進めながら、各ページで見えている立ち絵の顔（.interview-portrait の data-face）を集める（P-059：口パクの有無を、ページをまたいで見る）。
//   ページを送った直後の顔を取る（以前の口パクは、ここで a が出て 400ms 後に b に戻った）。待ちは入れない（描画は同期）。
async function interviewFaceTrail(page) {
  const trail = [];
  for (let i = 0; i < 60; i++) {
    const text = await page.locator(".speech-window").innerText().catch(() => "");
    if (/合格です！/.test(text)) return trail;
    trail.push(await page.locator(".interview-portrait").getAttribute("data-face"));
    const next = page.locator(".window-next").first();
    if (await next.isVisible()) { await next.click(); continue; }
    const named = page.locator("#interviewNameInput");
    if (await named.isVisible()) await named.fill("カズ");
    let pressed = false;
    for (const name of ["面接を始める", "次へ", "お金のため"]) {
      const b = page.getByRole("button", { name, exact: true }).first();
      if (await b.isVisible()) { await b.click(); pressed = true; break; }
    }
    if (!pressed) throw new Error("面接の画面が進まない");
  }
  throw new Error("「合格です！」まで着かない");
}

module.exports = { interviewFaceTrail, appReady, seedFirstReport, seedFirstCreature, openNotice, REPO, URL, PLAIN_URL, skipTitle, freshPage, interview, boardTitles, seedClearedQuests, departQuest, waitForReturn };
