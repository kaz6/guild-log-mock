// 基準の「依頼ごとの作り直し」の入れ替え（2026-12-03・P-028）。
//
// ★ ブラウザを使わない（小さな見本の行だけで、入れ替えの規則を確かめる）。
//   実物の基準での確かめ（別の依頼の行が1字も動かない）は、PR の報告に書いた手順で行った。
const { test, expect } = require("@playwright/test");
const { mergeQuestRows, rowKey } = require("../helpers/baseline-merge");

const row = (quest, seed, body, extra = {}) => ({ seed, partyIndex: 0, quest, body, ...extra });

test("指定した依頼の行だけが入れ替わり、ほかの行は同じ参照のまま残る", () => {
  const old = [row("a", 1, "旧"), row("a", 2, "旧"), row("b", 1, "旧"), row("b", 2, "旧")];
  const fresh = [row("a", 1, "新"), row("a", 2, "新")];
  const merged = mergeQuestRows(old, fresh, ["a"]);
  expect(merged.map((r) => r.body)).toEqual(["新", "新", "旧", "旧"]);
  expect(merged[2]).toBe(old[2]); // ★ 同じ参照＝書き出しても1字も変わらない
  expect(merged[3]).toBe(old[3]);
  expect(merged.length).toBe(old.length);
});

test("行の並びは古い基準のまま（入れ替えで順番が動かない）", () => {
  const old = [row("b", 1, "旧"), row("a", 1, "旧"), row("b", 2, "旧"), row("a", 2, "旧")];
  const fresh = [row("a", 2, "新"), row("a", 1, "新")]; // 新しい側の並びが違っても
  const merged = mergeQuestRows(old, fresh, ["a"]);
  expect(merged.map((r) => `${r.quest}${r.seed}${r.body}`)).toEqual(["b1旧", "a1新", "b2旧", "a2新"]);
});

test("支給品の軸の行（supplies 列つき）も鍵が区別される", () => {
  const old = [row("a", 1, "旧"), row("a", 1, "旧", { supplies: "応急" })];
  const fresh = [row("a", 1, "新"), row("a", 1, "新", { supplies: "応急" })];
  expect(rowKey(old[0])).not.toBe(rowKey(old[1]));
  expect(mergeQuestRows(old, fresh, ["a"]).map((r) => r.body)).toEqual(["新", "新"]);
});

test("新しい行に足りない組があれば黙って通さず落とす", () => {
  const old = [row("a", 1, "旧"), row("a", 2, "旧")];
  expect(() => mergeQuestRows(old, [row("a", 1, "新")], ["a"])).toThrow(/新しい行にありません/);
});

test("新しい行にだけある組（軸が変わった）も落とす", () => {
  const old = [row("a", 1, "旧")];
  expect(() => mergeQuestRows(old, [row("a", 1, "新"), row("a", 9, "新")], ["a"])).toThrow(/新しい行にだけある組/);
});

test("指定していない依頼の行が新しい側に混ざっていたら落とす", () => {
  const old = [row("a", 1, "旧"), row("b", 1, "旧")];
  expect(() => mergeQuestRows(old, [row("a", 1, "新"), row("b", 1, "新")], ["a"])).toThrow(/指定していない依頼/);
});

test("複数の依頼を同時に入れ替えられる", () => {
  const old = [row("a", 1, "旧"), row("b", 1, "旧"), row("c", 1, "旧")];
  const merged = mergeQuestRows(old, [row("a", 1, "新"), row("c", 1, "新")], ["a", "c"]);
  expect(merged.map((r) => r.body)).toEqual(["新", "旧", "新"]);
  expect(merged[1]).toBe(old[1]);
});
