#!/usr/bin/env python3
"""画面が読む絵の「表示用の版」を、元の絵から作る（2026-12-07・P-041）。

使い方（リポジトリの直下で。何度でも作り直せる。出力は毎回上書き）:
    python3 tools/make-web-assets.py            # assets/web/ に作る
    python3 tools/make-web-assets.py --list     # 作らずに、どう縮めるかの表だけ出す

要るもの: Pillow（WebP つき）。外部の通信は無い。

■ 決まり
- 元の絵（assets/ の PNG・JPG）はそのまま残す。**画面が読むのは assets/web/ の WebP だけ**（app.js の WEB_ASSET_DIR）。
- 出力は元と同じ相対パス（assets/home/x.png → assets/web/home/x.webp）。透明のある絵は透過つき WebP。
- 幅の上限＝「表示の最大幅（CSS px）の2倍」（縦横比はそのまま。デフォルメだけは置き場所が無いので長辺の上限）。元より大きくはしない（元の絵が小さければそのまま）。
  表示の最大幅は「PC の広い画面（2560×1440・倍率1）」と「スマホ縦（幅390・倍率3）」のうち大きいほう。
  - 部屋の中の絵は、部屋の幅が PC 2560×1440 のとき最大（高さ 70vh×1368/677＝約2036px）。絵ごとの幅は app.js の表（ROOM_PARTS・ROOM_ELSIE_POSES）の w（部屋の幅に対する％）。
  - 面接の立ち絵は、枠の幅が PC で約180px・スマホで約120px。
- ★ app.js の表の iw／ih（縦横比に使う値）は、この出力の寸法に合わせる（tools/tests/current/web-assets.spec.js が合っているか見る）。
- 絵の見た目（色・切り抜き・位置）は変えない。縮める・WebP にするだけ。
- ★ 作り直して assets/web/ の絵が変わったら、sw.js の SW_VERSION を上げる（端末は絵を先にキャッシュから出す＝上げないと古い絵が残る。2026-12-08・P-043）。
  上げ忘れは試験が見張る（2026-12-09・P-047）：作り直したあと、SW_VERSION を上げ、`node tools/sw-fingerprint.js --write` で sw.js の指紋（ASSET_FINGERPRINT）を書き直す。

■ ホーム画面に置くアイコン（2026-12-08・P-043）も、ここで作る（assets/app-icons/ の PNG。★ assets/web/ には置かない＝あそこは「画面が読む WebP」だけ）。
- 元は assets/portrait/uketsuke-smile.png（元の大きい絵。assets/web の縮めた版ではない）。中心 (400, 335)・一辺 660px の正方形（x 70〜730・y 5〜665）で切り出し、
  下に紙の色 (239, 232, 216) を敷いて透明をなくし、512・192・180（iPhone 用）に縮める（作者が 2026-12-07 23:49 に4案から確定）。
- 丸く切る形（maskable）用は別に作る：同じ正方形を、一辺の 80% に縮めて紙の色の上に中央に置く（丸の安全域＝一辺の 80% の内側に顔とベレー帽を収める。仮決め）。
"""
import os
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "assets")
OUT = os.path.join(SRC, "web")

STAGE_MAX = 2036  # px。部屋の幅の最大（PC 2560×1440・倍率1 のとき 70vh×1368/677）

# (元の絵（assets/ からの相対パス）, 表示の最大幅（CSS px）または None＝縮めない, 品質)
# 品質は WebP の quality（透過のあるものは alpha_quality=100）。顔のある立ち絵は高めにして、ほくろを潰さない。
def room_w(pct):  # 部屋の幅に対する％ → CSS px
    return pct / 100 * STAGE_MAX


TARGETS = [
    # 面接の受付嬢の立ち絵（枠は PC で約180px・スマホで約120px。余裕を見て200px 扱い＝400px まで）
    ("portrait/uketsuke-interview-a.png", 200, 90),
    ("portrait/uketsuke-interview-b.png", 200, 90),
    ("portrait/uketsuke-interview-c.png", 200, 90),
    ("portrait/uketsuke-interview-a-blink.png", 200, 90),  # まばたき（P-060。目を閉じた顔 a。tools/make-blink.py の出力）
    ("portrait/uketsuke-smile.png", 200, 90),
    ("portrait/uketsuke-think.png", 200, 90),
    # デフォルメの受付嬢（指し棒）。★ 置き場所がまだ無い（画面に出していない）ので、表示の幅が決まっていない。
    #   長辺 1200px までに仮決め（置き場所が決まったら、ここを直して作り直す）
    ("portrait/uketsuke-chibi-point.png", ("long", 1200), 90),
    # 記録員バッジ（面接でバッジを渡す場面で 96px・倍率3でも 288px。元が 256px なので縮めない）
    ("icons/recorder-badge.png", None, 90),
    # ホームの背景（元が 1368px。表示は最大 2036px＝縮めない）。木漏れ日の層は暗い所が多く、画面では明るさを1.4〜1.6倍にして重ねるので、軽くても品質を高めにする（92）
    ("home/spring-static.jpg", None, 85),
    ("home/summer-static.jpg", None, 85),
    ("home/summer-morning-static.jpg", None, 85),
    ("home/summer-evening-static.jpg", None, 85),
    ("home/autumn-static.jpg", None, 85),
    ("home/winter-orig.jpg", None, 85),
    # 手前の机を空にした版（P-055。tools/make-empty-desk.py の出力）。ホームとタイトルの背景はこちらを読む
    ("home/spring-static-empty.jpg", None, 85),
    ("home/summer-static-empty.jpg", None, 85),
    ("home/summer-morning-static-empty.jpg", None, 85),
    ("home/summer-evening-static-empty.jpg", None, 85),
    ("home/autumn-static-empty.jpg", None, 85),
    ("home/winter-orig-empty.jpg", None, 85),
    ("home/spring-dapple.jpg", None, 92),
    ("home/summer-dapple.jpg", None, 92),
    ("home/summer-morning-dapple.jpg", None, 92),
    ("home/summer-evening-dapple.jpg", None, 92),
    ("home/autumn-dapple.jpg", None, 92),
    # 部屋の中の受付嬢（部屋の幅の 12.06%）
    ("home/summer-uketsuke.png", room_w(12.06), 90),
    # 部屋のパーツ（app.js の ROOM_PARTS の w）
    ("home/parts/elsie-bed.png", room_w(9.9), 88),
    ("home/parts/pen.png", room_w(7), 88),
    # 机の上の本2つ（P-055）。閉じた本は ROOM_PARTS の w（14.47%）・開いた帳面は 43.49%。元が小さいので縮めない
    ("home/parts/desk-closed-book.png", room_w(14.47), 88),
    ("home/parts/desk-open-book.png", room_w(43.49), 88),
    # 砂時計（P-053）。台は ROOM_PARTS の w（8%）。ガラスは台の幅の約56%で置くので、余裕を見て60%の幅（部屋の幅の 4.8%）
    ("home/parts/hourglass-stand.png", room_w(8), 88),
    ("home/parts/hourglass-glass.png", room_w(8 * 0.6), 88),
    # ホームのエルシー（app.js の ROOM_ELSIE_POSES の w）
    ("home/elsie/run-a.png", room_w(8.3), 88),
    ("home/elsie/run-b.png", room_w(5.1), 88),
    ("home/elsie/sigh.png", room_w(7.2), 88),
    ("home/elsie/greet.png", room_w(3.4), 88),
    ("home/elsie/rear-walk.png", room_w(2.6), 88),
    ("home/elsie/sleep.png", room_w(6.4), 88),
    ("home/elsie/sit.png", room_w(3.4), 88),
]


def target_size(w, h, limit):
    """元の寸法 (w, h) と上限から、出力の寸法を決める。元より大きくはしない。縮めるのは、上限が元の9割に満たないときだけ。"""
    if limit is None:
        return w, h
    if isinstance(limit, tuple):  # ("long", px)＝長辺の上限
        long_cap = limit[1]
        scale = long_cap / max(w, h)
    else:  # 表示の最大幅（CSS px）の2倍まで＝幅の上限
        scale = (2 * limit) / w
    if scale >= 0.9:
        return w, h
    return max(1, round(w * scale)), max(1, round(h * scale))


# ホーム画面のアイコン（P-043）。元の絵・切り出しの正方形・紙の色
ICON_SRC = "portrait/uketsuke-smile.png"
ICON_BOX = (70, 5, 730, 665)  # 中心 (400, 335)・一辺 660px
ICON_PAPER = (239, 232, 216)
ICON_OUT = os.path.join(SRC, "app-icons")
# (出力名, 一辺 px, 絵を一辺の何割に収めるか)
ICONS = [
    ("icon-512.png", 512, 1.0),
    ("icon-192.png", 192, 1.0),
    ("apple-touch-icon.png", 180, 1.0),
    ("icon-maskable-512.png", 512, 0.8),
]


def make_icons(list_only):
    im = Image.open(os.path.join(SRC, ICON_SRC))
    im.load()
    face = im.convert("RGBA").crop(ICON_BOX)
    paper = Image.new("RGBA", face.size, ICON_PAPER + (255,))
    flat = Image.alpha_composite(paper, face).convert("RGB")  # 透明をなくす（紙の色を敷く）
    os.makedirs(ICON_OUT, exist_ok=True)
    for name, side, fill in ICONS:
        inner = max(1, round(side * fill))
        art = flat.resize((inner, inner), Image.LANCZOS)
        canvas = Image.new("RGB", (side, side), ICON_PAPER)
        offset = (side - inner) // 2
        canvas.paste(art, (offset, offset))
        out = os.path.join(ICON_OUT, name)
        if not list_only:
            canvas.save(out, "PNG", optimize=True)
        kb = os.path.getsize(out) / 1024 if os.path.exists(out) else float("nan")
        print(f"app-icons/{name:28} {side:>4}x{side:<4} 絵は一辺の {fill:.0%} {kb:7.1f}KB")


def main():
    list_only = "--list" in sys.argv
    rows = []
    for rel, limit, quality in TARGETS:
        src = os.path.join(SRC, rel)
        im = Image.open(src)
        im.load()
        w, h = im.size
        nw, nh = target_size(w, h, limit)
        out_rel = os.path.splitext(rel)[0] + ".webp"
        out = os.path.join(OUT, out_rel)
        if not list_only:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            img = im.convert("RGBA" if "A" in im.getbands() else "RGB")
            if (nw, nh) != (w, h):
                img = img.resize((nw, nh), Image.LANCZOS)  # RGBA は Pillow が内部で乗算済みアルファに直して縮める
            img.save(out, "WEBP", quality=quality, method=6, alpha_quality=100)
        kb_old = os.path.getsize(src) / 1024
        kb_new = os.path.getsize(out) / 1024 if os.path.exists(out) else float("nan")
        rows.append((rel, (w, h), (nw, nh), kb_old, kb_new))
    print(f"{'元の絵':44} {'元の寸法':>11} {'出力の寸法':>11} {'元KB':>7} {'新KB':>7}")
    for rel, a, b, ko, kn in rows:
        flag = "  ★300KB超" if kn > 300 else ""
        print(f"{rel:44} {a[0]:>5}x{a[1]:<5} {b[0]:>5}x{b[1]:<5} {ko:7.0f} {kn:7.0f}{flag}")
    print(f"合計 {sum(r[3] for r in rows):.0f} KB → {sum(r[4] for r in rows):.0f} KB")
    make_icons(list_only)


if __name__ == "__main__":
    main()
