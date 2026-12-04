#!/usr/bin/env python3
"""受付嬢の立ち絵5枚を、Krea の公開 URL の絵から作り直す（2026-12-04 相談チャットが作った手順の写し）。

使い方: python3 tools/make_uketsuke_portraits.py <出力フォルダ>
要るもの: Pillow, numpy, scipy, opencv-python-headless

材料（どれも Krea の公開 URL。作者が Krea で生成）:
  SHEET : 4人の表情を並べた元の絵（B の絵柄）
  BROW  : 左端の人の眉だけを傾けさせた絵（ここからは眉の帯だけを使う）
  MOUTH : 左端の人の口を V の形にさせた絵（ここからは口の所だけを使う）
"""
import io
import os
import sys
import urllib.request

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SHEET = "https://app-uploads.krea.ai/public/458cd3dd-0a50-49cf-ad9e-f188e9af04ea-image.png"
BROW = "https://app-uploads.krea.ai/public/140f3d4f-d89d-40cb-9a77-6681f256994b.png"
MOUTH = "https://app-uploads.krea.ai/public/479e4c27-9a0a-4aff-b530-93633f5918da.png"

CANVAS_W, CANVAS_H, TOP = 820, 1412, 18  # 5枚とも同じ台。元の絵での高さをそのまま保つ


def fetch(url):
    with urllib.request.urlopen(url) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGBA")


def inpaint(arr, circles, radius):
    bgr = cv2.cvtColor(arr[:, :, :3], cv2.COLOR_RGB2BGR)
    mask = np.zeros(bgr.shape[:2], np.uint8)
    for (x, y, r) in circles:
        cv2.circle(mask, (x, y), r, 255, -1)
    bgr = cv2.inpaint(bgr, mask, radius, cv2.INPAINT_TELEA)
    arr[:, :, :3] = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    return arr


def figures(sheet_arr):
    """4人を、左から順に、それぞれの画素の印（bool の配列）で返す"""
    lab, n = ndimage.label(ndimage.binary_dilation(sheet_arr[:, :, 3] > 20, iterations=3))
    sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
    ids = list(np.argsort(sizes)[::-1][:4] + 1)
    ids.sort(key=lambda k: np.where(lab == k)[1].min())
    return [lab == k for k in ids]


def place(arr, sel):
    a = arr.copy()
    a[~sel, 3] = 0
    ys, xs = np.where(sel)
    fig = Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    can = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    can.alpha_composite(fig, (CANVAS_W // 2 - fig.width // 2, int(ys.min()) - TOP))
    return can


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    sheet = fetch(SHEET)
    brow = fetch(BROW)
    mouth = fetch(MOUTH)
    base = np.array(sheet)
    sels = figures(base)

    # 面接中・口あき：眉の帯だけを貼る（まぶたにかからない高さまで）
    m = Image.new("L", sheet.size, 0)
    d = ImageDraw.Draw(m)
    d.rectangle((262, 350, 430, 424), fill=255)
    d.rectangle((430, 350, 542, 405), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(3))
    a = np.array(Image.composite(brow, sheet, m))
    a = inpaint(a, [(306, 481, 5), (509, 453, 3)], 5)  # ほくろでない点を消す（左目の下に2つ残す）
    sub = a[400:420, 350:372, :3].astype(int).sum(axis=2)  # 眉の内側の端に出た黒い点
    y, x = np.unravel_index(sub.argmin(), sub.shape)
    a = inpaint(a, [(350 + int(x), 400 + int(y), 4)], 4)

    # 面接中・口とじ：口の所だけ V の口を貼る（口以外は口あきと同じ画素）
    mm = Image.new("L", sheet.size, 0)
    ImageDraw.Draw(mm).ellipse((355, 522, 490, 608), fill=255)
    mm = mm.filter(ImageFilter.GaussianBlur(6))
    b = np.array(Image.composite(mouth, Image.fromarray(a), mm))

    # 採用です：ほくろが1つしかないので、同じ点を写して2つにする
    h = base.copy().astype(float)
    cx, cy, r, tx, ty = 1205, 427, 7, 1199, 443
    patch = h[cy - r:cy + r + 1, cx - r:cx + r + 1, :3]
    lum = patch.mean(axis=2)
    bgl = np.median(lum)
    w = np.clip((bgl - lum) / (bgl - lum.min()), 0, 1)[..., None]
    dst = h[ty - r:ty + r + 1, tx - r:tx + r + 1, :3]
    h[ty - r:ty + r + 1, tx - r:tx + r + 1, :3] = dst * (1 - w) + patch * w
    h = h.astype(np.uint8)

    # 通常の笑顔：3つ目の小さい点を消す
    s = inpaint(base.copy(), [(1929, 456, 4)], 5)

    outs = {
        "uketsuke-interview-a.png": (a, sels[0]),
        "uketsuke-interview-b.png": (b, sels[0]),
        "uketsuke-interview-c.png": (h, sels[1]),
        "uketsuke-smile.png": (s, sels[2]),
        "uketsuke-think.png": (base, sels[3]),
    }
    for name, (arr, sel) in outs.items():
        place(arr, sel).save(os.path.join(out_dir, name))
        print(name)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out")
