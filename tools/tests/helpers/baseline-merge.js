// 基準スナップショットの「依頼ごとの作り直し」の入れ替え（2026-12-03・P-028）。
//
// ★ 指定した依頼の行だけを新しい行に入れ替え、**ほかの依頼の行は同じ参照のまま返す**
//   （＝書き出しても1字も変わらない）。update-baseline.js と、その試験（baseline-merge.spec.js）が読む。
// ★ 入れ替えの前提：新しい行の組（依頼 × 編成 × seed × 支給品）が、古い行のその依頼の組と**ぴったり同じ**こと。
//   片方にしか無い組があれば**黙って通さず落とす**（軸が変わったのに依頼ごとの作り直しで済ませる事故を防ぐ）。

// 行を対応づける鍵。axes.js の KEY_FIELDS（quest / partyIndex / seed / supplies）と同じ列を使う。
function rowKey(r) {
  return `${r.quest}|${r.partyIndex}|${r.seed}|${r.supplies ?? ""}`;
}

function mergeQuestRows(oldRows, newRows, quests) {
  const targets = new Set(quests);
  const fresh = new Map();
  for (const r of newRows) {
    if (!targets.has(r.quest)) throw new Error(`指定していない依頼の行が混ざっています: ${r.quest}`);
    const k = rowKey(r);
    if (fresh.has(k)) throw new Error(`同じ鍵の行が2つあります: ${k}`);
    fresh.set(k, r);
  }
  const used = new Set();
  const merged = oldRows.map((r) => {
    if (!targets.has(r.quest)) return r; // ★ 同じ参照のまま（触らない）
    const k = rowKey(r);
    const n = fresh.get(k);
    if (!n) throw new Error(`古い基準のこの組が、新しい行にありません: ${k}`);
    used.add(k);
    return n;
  });
  const extra = [...fresh.keys()].filter((k) => !used.has(k));
  if (extra.length) throw new Error(`新しい行にだけある組があります（軸が変わったなら全体を作り直す）: ${extra.slice(0, 3).join(", ")}（${extra.length} 件）`);
  return merged;
}

module.exports = { rowKey, mergeQuestRows };
