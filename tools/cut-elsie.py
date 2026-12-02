#!/usr/bin/env python3
"""ホームのエルシーの絵7枚を、Krea の2枚の絵から切り出す（P-029。2026-12-03）。

何をしたか（追えるように残す。使い捨ての道具だが、再実行すれば同じ7枚になる）:
  1. 不透明度（alpha）が20を超える画素を「姿」とみなす
  2. その画素を3画素ふくらませ（8近傍×3回）、つながったかたまりごとに番号を付ける
  3. かたまりを面積の大きい順に「姿の数」だけ選び、左（重心の x）から順に並べる
  4. それぞれを、元の画素のまま（ふくらませた範囲の外は透明に）余白なしで切り出す
  5. A（走る2枚・ため息）は左右を反転する（右向きにし、茶の斑を右の腰に合わせるため）。B は反転しない
絵を描き直す・塗り直す・拡大縮小はしない（切り出しと反転だけ）。

使い方:
  python3 tools/cut-elsie.py <A.png> <B.png> <出力先ディレクトリ>
  （A: https://gen.krea.ai/images/provenance/8096f26b-08ad-4c1d-9558-dc3421575c05/0-b2922bae1fa1.png
   B: https://app-uploads.krea.ai/public/88506e0a-02b5-4ee7-a343-24215301021a-image.png）
  出力: run-a.png run-b.png sigh.png（A・反転）／greet.png rear-walk.png sleep.png sit.png（B）
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ALPHA_MIN = 20     # これを超える画素を姿とみなす
GROW = 3           # ふくらませる画素数

def cut(path, names, flip):
    im = Image.open(path).convert("RGBA")
    a = np.array(im)
    mask = a[..., 3] > ALPHA_MIN
    grown = ndi.binary_dilation(mask, structure=np.ones((3, 3), bool), iterations=GROW)
    lab, n = ndi.label(grown, structure=np.ones((3, 3), bool))
    areas = ndi.sum(grown, lab, index=range(1, n + 1))
    order = sorted(range(1, n + 1), key=lambda i: -areas[i - 1])[:len(names)]
    if len(order) != len(names):
        sys.exit(f"{path}: 姿が {len(order)} 個しか無い（{len(names)} 個の想定）")
    cx = {i: ndi.center_of_mass(grown, lab, i)[1] for i in order}
    order.sort(key=lambda i: cx[i])
    print(f"{os.path.basename(path)}: かたまり {n} 個、面積の大きい順に選んだ {len(names)} 個の面積 =",
          [int(areas[i - 1]) for i in sorted(order, key=lambda i: -areas[i - 1])])
    out = {}
    for name, i in zip(names, order):
        piece = a.copy()
        piece[lab != i, 3] = 0                      # 別の姿の画素は透明にする
        ys, xs = np.nonzero(piece[..., 3] > 0)
        crop = piece[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        img = Image.fromarray(crop, "RGBA")
        if flip:
            img = img.transpose(Image.FLIP_LEFT_RIGHT)
        out[name] = img
    return out

def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    a_path, b_path, outdir = sys.argv[1:]
    os.makedirs(outdir, exist_ok=True)
    pieces = {}
    pieces.update(cut(a_path, ["run-a", "run-b", "sigh"], flip=True))
    pieces.update(cut(b_path, ["greet", "rear-walk", "sleep", "sit"], flip=False))
    for name, img in pieces.items():
        img.save(os.path.join(outdir, name + ".png"), optimize=True)
        print(f"{name}.png {img.size[0]}x{img.size[1]}")

if __name__ == "__main__":
    main()
