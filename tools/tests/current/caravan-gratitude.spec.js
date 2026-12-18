// 捜索の恩（隊商）（2026-12-18・P-062）。
//   隊商を取り戻した捜索に出ていた者を、そのあと最初の護衛の報告書の出発のところで、隊商の新入りが名指しする。
//   ★ 新しい状態は持たない（棚の報告書から引く）。★ 乱数を使わない＝ほかの報告書の結果・本文は変わらない。
//   文面・呼び名は仮（CARAVAN_GRATITUDE の1か所）なので、ここでは「呼び名と名前が入った行が出る／出ない」を見る。
const { test, expect } = require("@playwright/test");
const { freshPage, interview } = require("../helpers/app");

const ESCORT = "quest_caravan_escort";

// 護衛の報告書を作って、行と結果を返す。recovery は棚（state.reports）に先に積む「捜索の報告書」の形。
//   棚は新しい順なので、shelf の先頭が一番新しい。報告書は生成のたびに本物の形（generateReport の出力）に hiddenTags を足して作る。
function escortRun(page, { party, shelf = [], seed = 7, missing = [] }) {
  return page.evaluate(({ party, shelf, seed, missing, ESCORT }) => {
    state.reports = shelf.map((s, i) => ({
      id: `r_fake_${i}`, questId: s.questId, adventurerIds: s.adventurerIds, opened: true, logs: [],
      hiddenTags: s.hiddenTags ?? {}
    }));
    missing.forEach((id) => { const adv = getAdventurer(id); if (adv) adv.missing = { reportId: "r_x", occurredAt: 0, revealedAt: null, baseMs: 0, anchorStart: null }; });
    const r = generateReport({ questId: ESCORT, adventurerIds: party, adventurerItemIds: {}, seed, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
    return {
      texts: r.logs.map((l) => l.text), result: r.result, summary: r.summary, tags: r.hiddenTags.branch,
      speaker: CARAVAN_GRATITUDE.speaker,
      names: Object.fromEntries(["adv_mina", "adv_gadd", "adv_elne", "adv_row", "adv_elsie"].map((id) => [id, getAdventurer(id) ? getDisplayName(getAdventurer(id)) : null]))
    };
  }, { party, shelf, seed, missing, ESCORT });
}

const recovered = (ids, extra = {}) => ({ questId: "quest_caravan_search", adventurerIds: ids, hiddenTags: { searchChain: true, searchStage: 1, searchSuccess: true, branch: "recovered", ...extra } });
const gratitudeLines = (run) => run.texts.filter((t) => t.includes(run.speaker));

test.describe("捜索の恩（隊商）", () => {
  test("取り戻した者が今回の護衛にいる：出発のところに、呼び名と名前の入った一行が出る（支給品の行のすぐあと）", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const run = await escortRun(page, { party: ["adv_mina", "adv_gadd"], shelf: [recovered(["adv_mina"])] });
    const lines = gratitudeLines(run);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(run.names.adv_mina);
    expect(lines[0]).toContain("足を止めた");
    // 「支給品：…」の次の行
    const supply = run.texts.findIndex((t) => t.startsWith("支給品："));
    expect(supply).toBeGreaterThanOrEqual(0);
    expect(run.texts[supply + 1]).toBe(lines[0]);
    expect(errors).toEqual([]);
  });

  test("取り戻した者が今回の護衛にいない（名簿にはいる）：『伝えてほしい』の一行が出る。2人なら「◯◯と△△」", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const run = await escortRun(page, { party: ["adv_elne", "adv_row"], shelf: [recovered(["adv_mina", "adv_gadd"])] });
    const lines = gratitudeLines(run);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`${run.names.adv_mina}と${run.names.adv_gadd}のことを聞かれた`);
    expect(errors).toEqual([]);
  });

  test("いる者といない者が混ざる：2行（いる／いない）が出る", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const run = await escortRun(page, { party: ["adv_mina", "adv_elne"], shelf: [recovered(["adv_mina", "adv_gadd"])] });
    const lines = gratitudeLines(run);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain(run.names.adv_mina);
    expect(lines[1]).toContain(`${run.names.adv_gadd}のことを聞かれた`);
    expect(errors).toEqual([]);
  });

  test("エルシーが取り戻した側にいて今回もいる：犬の行が出る。今回いなければ犬には触れない", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const withDog = await escortRun(page, { party: ["adv_mina", "adv_elsie"], shelf: [recovered(["adv_mina", "adv_elsie"])] });
    const dogLine = gratitudeLines(withDog).find((t) => t.includes("干し肉"));
    expect(dogLine).toContain(withDog.names.adv_elsie);
    const noDog = await escortRun(page, { party: ["adv_mina", "adv_gadd"], shelf: [recovered(["adv_mina", "adv_elsie"])] });
    expect(gratitudeLines(noDog).some((t) => t.includes("干し肉"))).toBe(false);
    expect(gratitudeLines(noDog)).toHaveLength(1); // 人の行だけ
    // エルシーだけが取り戻した側：人の行は無く、犬の行だけ（今回いるとき）
    const onlyDog = await escortRun(page, { party: ["adv_mina", "adv_elsie"], shelf: [recovered(["adv_elsie"])] });
    expect(gratitudeLines(onlyDog)).toHaveLength(1);
    expect(gratitudeLines(onlyDog)[0]).toContain("干し肉");
    expect(errors).toEqual([]);
  });

  test("取り戻したあと最初の護衛だけ：護衛を1回挟んだ棚では出ない", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const escortDone = { questId: ESCORT, adventurerIds: ["adv_mina"], hiddenTags: { caravan: true, branch: "great_light" } };
    const run = await escortRun(page, { party: ["adv_mina", "adv_gadd"], shelf: [escortDone, recovered(["adv_mina"])] });
    expect(gratitudeLines(run)).toHaveLength(0);
    // 護衛のあいだに別の依頼があっても、護衛・捜索以外は数えない（取り戻した捜索が一番新しい）
    const between = await escortRun(page, { party: ["adv_mina", "adv_gadd"], shelf: [{ questId: "quest_barn_bite", adventurerIds: ["adv_row"] }, recovered(["adv_mina"])] });
    expect(gratitudeLines(between)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("取り戻せなかった（見つからなかった回）・捜索が起きていない棚では出ない", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const lostStage2 = { questId: "quest_caravan_lastchance", adventurerIds: ["adv_mina"], hiddenTags: { searchChain: true, searchStage: 2, searchSuccess: false, branch: "lost" } };
    const failStage1 = { questId: "quest_caravan_search", adventurerIds: ["adv_mina"], hiddenTags: { searchChain: true, searchStage: 1, searchSuccess: false, branch: "fail" } };
    for (const shelf of [[lostStage2], [failStage1], [], [{ questId: ESCORT, adventurerIds: ["adv_mina"], hiddenTags: { caravan: true, branch: "fail" } }]]) {
      const run = await escortRun(page, { party: ["adv_mina", "adv_gadd"], shelf });
      expect(gratitudeLines(run)).toHaveLength(0);
    }
    // 2段目で辛くも取り戻した（lastchance・searchSuccess true）は出る
    const lastchanceOk = { questId: "quest_caravan_lastchance", adventurerIds: ["adv_gadd"], hiddenTags: { searchChain: true, searchStage: 2, searchSuccess: true, branch: "recovered" } };
    const ok = await escortRun(page, { party: ["adv_mina", "adv_gadd"], shelf: [lastchanceOk, failStage1] });
    expect(gratitudeLines(ok)).toHaveLength(1);
    expect(ok.texts.find((t) => t.includes(ok.speaker))).toContain(ok.names.adv_gadd);
    expect(errors).toEqual([]);
  });

  test("取り戻した者が名簿にいない（行方不明・死亡）：その者には触れない。全員いなければ一行も出ない", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const some = await escortRun(page, { party: ["adv_elne", "adv_row"], shelf: [recovered(["adv_mina", "adv_gadd"])], missing: ["adv_mina"] });
    const someLines = gratitudeLines(some);
    expect(someLines).toHaveLength(1);
    expect(someLines[0]).toContain(some.names.adv_gadd);
    expect(someLines[0]).not.toContain(some.names.adv_mina);
    const none = await escortRun(page, { party: ["adv_elne", "adv_row"], shelf: [recovered(["adv_mina"])], missing: ["adv_mina"] });
    expect(gratitudeLines(none)).toHaveLength(0);
    expect(errors).toEqual([]);
  });

  test("ほかの報告書は変わらない：同じ種で、名指しの行を除けば本文・結果・要約が一致する（乱数を使わない）", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const party = ["adv_mina", "adv_gadd", "adv_elsie"];
    for (const seed of [1, 2, 3, 5, 8, 13, 21, 34]) {
      const plain = await escortRun(page, { party, seed, shelf: [] });
      const grateful = await escortRun(page, { party, seed, shelf: [recovered(["adv_mina", "adv_elsie"])] });
      expect(gratitudeLines(plain), `seed ${seed}`).toHaveLength(0);
      const gl = gratitudeLines(grateful);
      expect(gl.length, `seed ${seed}`).toBeGreaterThan(0);
      expect(grateful.texts.filter((t) => !gl.includes(t)), `seed ${seed}：名指しの行を除いた本文`).toEqual(plain.texts);
      expect(grateful.result).toBe(plain.result);
      expect(grateful.summary).toBe(plain.summary);
      expect(grateful.tags).toBe(plain.tags);
    }
    expect(errors).toEqual([]);
  });

  test("本物の捜索の報告書（generateReport の出力）から引ける：取り戻した回の編成が、次の護衛で名指しされる", async ({ page }) => {
    const errors = await freshPage(page); await interview(page);
    const run = await page.evaluate((ESCORT) => {
      const party = ["adv_mina", "adv_gadd"];
      let found = null;
      for (let seed = 1; seed <= 400 && !found; seed++) {
        const r = generateReport({ questId: "quest_caravan_search", adventurerIds: party, adventurerItemIds: {}, seed, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
        if (r.hiddenTags.searchSuccess === true) found = r;
      }
      if (!found) return { found: false };
      state.reports = [found];
      const next = generateReport({ questId: ESCORT, adventurerIds: ["adv_mina", "adv_elne"], adventurerItemIds: {}, seed: 4, departTimeOfDay: "昼", departWeather: "晴れ", startTime: 0, durationMs: 1 });
      return { found: true, texts: next.logs.map((l) => l.text), speaker: CARAVAN_GRATITUDE.speaker, mina: getDisplayName(getAdventurer("adv_mina")), gad: getDisplayName(getAdventurer("adv_gadd")) };
    }, ESCORT);
    expect(run.found, "取り戻す捜索の報告書が作れた").toBe(true);
    const lines = run.texts.filter((t) => t.includes(run.speaker));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain(run.mina);
    expect(lines[1]).toContain(run.gad);
    expect(errors).toEqual([]);
  });
});
