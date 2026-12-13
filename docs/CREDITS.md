# CREDITS.md

> 外部の素材（書体・アイコン・効果音・BGM・画像）の「作者・入手先・ライセンス・クレジットの要否」を書く表（CLAUDE.md の決まり）。
> 素材を足すときは、ここに1行足す。★ このリポジトリは公開なので、置く前に再配布の扱いを確かめる。

| 素材 | 置き場所 | 作者・作り方 | 入手先 | ライセンス | クレジット |
|---|---|---|---|---|---|
| 拠点の背景と受付嬢の絵（季節4つ・夏の朝／昼／夕・木漏れ日の層・受付嬢の切り抜き） | `assets/home/` | 作者が Krea で生成（2026-11-25〜27）。手前の机を空にした版（`*-empty.jpg` 6枚。2026-12-09・P-055・相談チャットが Krea の GPT Image 2.6 Flare で机の帯だけ生成して元の絵に重ねた。作り方は `tools/make-empty-desk.py`。元の絵は残してある） | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |
| ホームのパーツ（エルシーの寝床・ペンとインク壺）と記録員バッジのアイコン | `assets/home/parts/`・`assets/icons/recorder-badge.png` | 作者の Krea で生成（2026-11-27〜28。寝床は作者のエルシーの設定画を元にした。相談チャットが切り出し、部屋に合わせて暖色に寄せ、寝床の影を外した） | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |
| 受付嬢の立ち絵5枚（面接中・口あき／口とじ／採用です／通常の笑顔／頬に指で考える） | `assets/portrait/uketsuke-interview-a.png`・`-b.png`・`-c.png`・`uketsuke-smile.png`・`uketsuke-think.png`（作り方は `tools/make_uketsuke_portraits.py`） | 作者が Krea で生成（GPT Image 2.6 Flare と Ideogram 4.6 Precise・2026-12-04。相談チャットが、Krea の公開 URL の3枚の絵から切り出し、眉と口の貼り込み・ほくろの直しをした） | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |
| 受付嬢の立ち絵（目を閉じた顔 a。面接のまばたき用） | `assets/portrait/uketsuke-interview-a-blink.png`（作り方は `tools/make-blink.py`。元の顔 a は書き換えない） | 目を閉じた顔 a・2026-12-13・P-060。相談チャットが Krea（GPT Image 2.6 Flare）で目だけ生成して、元の顔 a の両目のまわりに重ねた（ほくろは元の絵のまま） | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |
| ホームのエルシーの絵7枚（走る2枚・ため息・出迎え・後ろ姿・丸まって寝る・お座り） | `assets/home/elsie/`（切り出しは `tools/cut-elsie.py`） | 作者が Krea で生成（GPT Image 2.6 Flare・2026-12-03。相談チャットが生成。2枚の絵から姿を切り出し、走る2枚とため息だけ左右を反転した。描き直し・拡大縮小はしていない） | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |
| ホームの砂時計の絵2枚（台＝根の枝の腕つき・ガラス無し／ガラス＝上下の蓋・胴の帯・左右の軸つき・砂無し） | `assets/home/parts/hourglass-stand.png`・`hourglass-glass.png`（元の大きさのまま） | 作者の Krea で生成（GPT Image 2.6 Flare・2026-12-09。相談チャットが生成。背景は透過。描き直しはしていない。砂は絵に無く、画面のコードで描く） | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |
| 机の上の本2つ（閉じた本・開いた帳面。パーツ） | `assets/home/parts/desk-closed-book.png`・`desk-open-book.png`（作り方は `tools/make-empty-desk.py`） | 作者が Krea で生成した夏の昼の背景（`assets/home/summer-static.jpg`）の机の本を、背景を外す道具（rembg・isnet-general-use）で切り出した（2026-12-09・P-055。描き直しはしていない） | 作者 | 作者の権利。**Krea の利用規約は未確認**（切り出しに使った rembg は MIT） | 不要（仮） |
| デフォルメのアルメナ（指し棒を掲げる絵・チュートリアル用。まだどこにも出していない） | `assets/portrait/uketsuke-chibi-point.png`（作り方は `tools/make_uketsuke_chibi.py`） | 作者のラフをもとに、作者が Krea で生成（GPT Image 2.6 Flare・2026-12-07）。相談チャットが、ほくろでない点を2つ消した | 作者 | 作者の権利。**Krea の利用規約は未確認** | 不要（仮） |

- `assets/app-icons/` は、受付嬢の立ち絵（`assets/portrait/uketsuke-smile.png`）の顔まわりを切り出して `tools/make-web-assets.py` で作った**ホーム画面に置くアイコン**（PNG・192／512／180／丸く切る形。2026-12-08・P-043）。出典・ライセンス・クレジットの要否は元の絵と同じ。
- `assets/web/` は、上の絵から `tools/make-web-assets.py` で作った**表示用の版**（縮小した WebP。2026-12-07・P-041）。出典・ライセンス・クレジットの要否は元の絵と同じ。
- 2026-11-27・P-015 で作成。表の「不要（仮）」「規約は未確認」は、作者が確かめるまで仮のまま。
