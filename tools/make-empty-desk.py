#!/usr/bin/env python3
"""手前の机を空にした部屋の絵（季節・時刻ごと）と、机の上の小物2つ（閉じた本・開いた帳面）を作る（2026-12-09・P-055）。

- 空の机：Krea（GPT Image 2.6 Flare）で「手前の机の本2冊を消して」と頼んだ絵（下の GEN）の、机の帯（下の約3割）だけを
  元の絵に重ねる。生成は絵の全体を少し描き直すので、帯の外は元の絵のまま。帯の色は、本の外の机の色に合わせる（平均と広がり）。
  継ぎ目は 24px でなじませる。
- 小物：夏の静止の絵（summer-static.jpg）から、背景を外す道具（rembg・isnet-general-use）で切り出す。
  切り出した位置（元の絵の px）を表示する（ROOM_PARTS の x・y・w に使う）。
- 元の絵は消さない・書き換えない。出力は *-empty.jpg と parts/desk-*.png。

使い方：python3 tools/make-empty-desk.py   （リポジトリの根で。pip install pillow numpy rembg[cpu]）
"""
import io
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
HOME = ROOT / "assets" / "home"

# 元の絵 → 空の机の生成（相談チャットが 2026-12-09 に Krea で作った）
GEN = {
    "spring-static": "https://app-uploads.krea.ai/public/34254147-2dc0-46b1-8263-0cc37cd12f7d-image.png",
    "summer-static": "https://app-uploads.krea.ai/public/175d876d-f848-4f6e-a8b0-f2da88915a8e-image.png",
    "summer-morning-static": "https://app-uploads.krea.ai/public/7c023d0e-fb50-47aa-99d9-3f5aadce95d0-image.png",
    "summer-evening-static": "https://app-uploads.krea.ai/public/ae77e02f-11b0-4d85-867a-a8151801d65b-image.png",
    "autumn-static": "https://app-uploads.krea.ai/public/74bca296-7e59-426d-a754-227dc0463e7f-image.png",
    "winter-orig": "https://app-uploads.krea.ai/public/46b946df-471e-472c-a6bf-49bbcdf5dbb9-image.png",
}
STRIP_TOP = 0.70  # 机の帯の上端（絵の高さに対する割合）
FEATHER = 24      # 継ぎ目をなじませる幅（px）
# 本のある所（元の絵 1368×677 の px）。色合わせではここを除く。切り出しもこの箱から
BOOK_BOXES = {
    "desk-closed-book": (175, 480, 375, 575),
    "desk-open-book": (355, 510, 950, 677),
}
COLOR_EXCLUDE = [(165, 470, 385, 585), (345, 500, 960, 677)]


def fetch(url):
    with urllib.request.urlopen(url) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def make_empty(name, url):
    src = HOME / f"{name}.jpg"
    a = Image.open(src).convert("RGB")
    b = fetch(url).resize(a.size, Image.LANCZOS)
    W, H = a.size
    y0 = int(H * STRIP_TOP)
    A = np.asarray(a, float)
    B = np.asarray(b, float)
    mask = np.zeros((H, W), bool)
    mask[y0:] = True
    for (x0, y_0, x1, y1) in COLOR_EXCLUDE:
        mask[y_0:y1, x0:x1] = False
    B2 = B.copy()
    for c in range(3):
        ma, sa = A[..., c][mask].mean(), A[..., c][mask].std()
        mb, sb = B[..., c][mask].mean(), B[..., c][mask].std()
        B2[..., c] = (B[..., c] - mb) * (sa / sb) + ma
    B2 = np.clip(B2, 0, 255)
    m = np.clip((np.arange(H) - y0) / FEATHER, 0, 1)[:, None, None]
    C = A * (1 - m) + B2 * m
    out = HOME / f"{name}-empty.jpg"
    Image.fromarray(C.astype("uint8")).save(out, quality=92)
    print(f"{out.relative_to(ROOT)}  机の外の差 {np.abs(C[mask] - A[mask]).mean():.1f}")


def cut_books():
    from rembg import new_session, remove

    a = Image.open(HOME / "summer-static.jpg").convert("RGB")
    W, H = a.size
    session = new_session("isnet-general-use")
    for name, (x0, y0, x1, y1) in BOOK_BOXES.items():
        r = remove(a.crop((x0, y0, x1, y1)), session=session)
        bb = r.getbbox()
        r = r.crop(bb)
        out = HOME / "parts" / f"{name}.png"
        r.save(out)
        L, T, R, B = x0 + bb[0], y0 + bb[1], x0 + bb[2], y0 + bb[3]
        print(
            f"{out.relative_to(ROOT)}  {r.width}x{r.height}px  元の絵の px：左{L} 上{T} 右{R} 下{B}"
            f"  ROOM_PARTS：x（真ん中）{(L + R) / 2 / W * 100:.2f} y（下端）{B / H * 100:.2f} w {(R - L) / W * 100:.2f}"
        )


if __name__ == "__main__":
    for n, u in GEN.items():
        make_empty(n, u)
    if "--no-books" not in sys.argv:
        cut_books()
