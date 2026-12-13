#!/usr/bin/env python3
"""面接の受付嬢の「まばたき」の絵（目を閉じた顔 a）を作る（2026-12-13・相談チャットが書いて回した）。

- Krea（GPT Image 2.6 Flare）で「目だけ閉じて」と頼んだ絵（GEN）は、絵の全体が少しずれて描き直される。
  特徴点（ORB）で元の絵 uketsuke-interview-a.png に重ね合わせ（アフィン）、両目のまわりの楕円だけを元の絵に重ねる。
- 左目の下のほくろ2つは、元の絵のまま残す（重ねる範囲から抜く）。
- 元の絵は書き換えない。出力は assets/portrait/uketsuke-interview-a-blink.png。

使い方：python3 tools/make-blink.py   （リポジトリの根で。pip install pillow numpy opencv-python-headless）
"""
import io
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "portrait" / "uketsuke-interview-a.png"
OUT = ROOT / "assets" / "portrait" / "uketsuke-interview-a-blink.png"
GEN = "https://app-uploads.krea.ai/public/99a014ae-7ee6-416e-b47b-88edeee884f6-image.png"

# 元の絵（820×1412）の px。目のまわりの楕円（中心・半径・傾き）と、残すほくろ
EYES = [((322, 424), (64, 34), 0), ((490, 414), (62, 32), -4)]
MOLES = [(524, 438), (516, 455)]
FEATHER = 5


def flat_gray(im):
    bg = Image.new("RGBA", im.size, (230, 222, 205, 255))
    bg.alpha_composite(im)
    return cv2.cvtColor(np.asarray(bg.convert("RGB")), cv2.COLOR_RGB2GRAY)


def main():
    a = Image.open(SRC).convert("RGBA")
    with urllib.request.urlopen(GEN) as r:
        g = Image.open(io.BytesIO(r.read())).convert("RGBA")
    orb = cv2.ORB_create(8000)
    ka, da = orb.detectAndCompute(flat_gray(a), None)
    kg, dg = orb.detectAndCompute(flat_gray(g), None)
    matches = sorted(cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(dg, da), key=lambda x: x.distance)[:1500]
    src = np.float32([kg[x.queryIdx].pt for x in matches])
    dst = np.float32([ka[x.trainIdx].pt for x in matches])
    M, inliers = cv2.estimateAffine2D(src, dst, ransacReprojThreshold=4)
    W, H = a.size
    gw = cv2.warpAffine(np.asarray(g), M, (W, H), flags=cv2.INTER_LANCZOS4).astype(np.float32)
    A = np.asarray(a).astype(np.float32)

    m = np.zeros((H, W), np.float32)
    for (c, r, ang) in EYES:
        cv2.ellipse(m, c, r, ang, 0, 360, 1, -1)
    m = cv2.GaussianBlur(m, (0, 0), FEATHER)
    for (x, y) in MOLES:
        keep = np.ones((H, W), np.float32)
        cv2.circle(keep, (x, y), 9, 0, -1)
        m *= cv2.GaussianBlur(keep, (0, 0), 2.5)

    out = A * (1 - m[..., None]) + gw * m[..., None]
    out[..., 3] = A[..., 3]
    Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(OUT)
    print(f"{OUT.relative_to(ROOT)}  重ね合わせの一致点 {int(inliers.sum())}/{len(matches)}")


if __name__ == "__main__":
    main()
