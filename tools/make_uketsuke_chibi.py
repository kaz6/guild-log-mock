#!/usr/bin/env python3
"""デフォルメのアルメナ（指し棒）を Krea の公開 URL から作る（2026-12-07 相談チャットの手順の写し）。
使い方: python3 tools/make_uketsuke_chibi.py assets/portrait
要るもの: Pillow, numpy, opencv-python-headless"""
import io, os, sys, urllib.request
import cv2
import numpy as np
from PIL import Image

SRC = "https://app-uploads.krea.ai/public/256a0e36-a892-4636-87d3-d738e0dcc343-image.png"

def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    with urllib.request.urlopen(SRC) as r:
        a = np.array(Image.open(io.BytesIO(r.read())).convert("RGBA"))
    bgr = cv2.cvtColor(a[:, :, :3], cv2.COLOR_RGB2BGR)
    m = np.zeros(bgr.shape[:2], np.uint8)
    cv2.circle(m, (772, 648), 6, 255, -1)   # 右目の下の点（ほくろの側ではない）
    cv2.circle(m, (1095, 705), 4, 255, -1)  # 左目の下の3つ目の小さい点（ほくろは2つ残す）
    bgr = cv2.inpaint(bgr, m, 5, cv2.INPAINT_TELEA)
    a[:, :, :3] = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    im = Image.fromarray(a)
    im = im.crop(im.getbbox())
    im.save(os.path.join(out_dir, "uketsuke-chibi-point.png"))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out")
