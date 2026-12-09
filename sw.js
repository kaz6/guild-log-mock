// 遠征ギルドログの Service Worker（2026-12-08・P-043）。
//
// ★ 目的は「2回目からは絵を端末から出す」ことと、ホーム画面に置けること。通信が無くても遊べることの保証ではない。
//
// ★ 振り分け（同じ出どころの GET だけ。HEAD・Range・別オリジンは触らない）
//   - assets/web/ の絵（WebP）……端末のキャッシュを先に出す（cache-first）。無ければ取りにいって覚える。
//   - それ以外（index.html・js・css・manifest）……通信を先に試す（network-first。★ 更新が届かない事故を防ぐため、
//     端末の HTTP キャッシュを使わず毎回問い合わせる＝変わっていなければ 304 で軽い）。電波が無いときだけ覚えたものを出す。
//   - trial/ の下……素通し（respondWith しない。テスター用の凍結コピーに触らない）。
//   ★ index.html の読み込み（app.js ほか）は HEAD で版を取るので、HEAD は触らない（Cache API は HEAD を覚えられない）。
//
// ★★ 版の上げ方：
//   assets/web/ の絵を変えたら（★ 同じ名前のまま中身を変えたときは特に）、下の SW_VERSION を変える。
//   cache-first なので、版を変えないと、端末は古い絵を出し続ける。版を変えると sw.js が変わった扱いになり、
//   端末が新しい Service Worker に入れ替わって、古い版のキャッシュを activate で全部消す。
//   index.html・js・css は network-first なので、版を上げなくても更新は届く。
//   ★ 上げ忘れは試験が見張る（2026-12-09・P-047）：下の ASSET_FINGERPRINT は assets/web/ の全ファイルの指紋で、
//     絵を変えると今の指紋と食い違って試験（sw-fingerprint.spec.js）が落ちる。直し方は ① SW_VERSION を上げる
//     ② `node tools/sw-fingerprint.js --write` で指紋を書き直す。（この値は sw.js の動きには使わない。試験が読むだけ）
//
// ★★ 外し方（端末に残るので、「ファイルを消す」だけでは外れない）：
//   ① 全員の端末から外す：下の KILL_SWITCH を true にして配信する。端末が次に sw.js を取りにきたとき、
//      この SW が自分のキャッシュを全部消して、自分を登録から外す（画面は再読み込みしない）。
//      そのあと app.js の registerServiceWorker の呼び出しを消す（先に消すと、端末の SW は外れないまま残る）。
//   ② 1台だけ外す：その端末で URL の末尾に ?sw=off を付けて開く（app.js の registerServiceWorker。キャッシュも消す）。
const SW_VERSION = "2026-12-09-2";
const ASSET_FINGERPRINT = "4f6a805e8987f61d";
const KILL_SWITCH = false;

const CACHE_PREFIX = "guild-log-";
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;

// ページから「無効にして」と言われたあと（?sw=off。app.js）は、何も受け持たず、何も覚えない（外している最中の読み込みで、消したキャッシュが作り直されないように）
let disabled = false;

// このファイルの置き場所（＝スコープの根。GitHub Pages では /guild-log-mock/）。★ 絶対パスは書かない
const BASE_PATH = new URL("./", self.location).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // 古い版のキャッシュを消す（版が変わったとき）。KILL_SWITCH のときは自分の版のも含めて全部
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith(CACHE_PREFIX) && (KILL_SWITCH || n !== CACHE_NAME))
      .map((n) => caches.delete(n)));
    if (KILL_SWITCH) {
      await self.registration.unregister();
      return;
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (KILL_SWITCH || disabled) return;
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_PATH)) return;
  const rel = url.pathname.slice(BASE_PATH.length);
  if (rel.startsWith("trial/")) return; // 素通し
  event.respondWith(rel.startsWith("assets/web/") ? cacheFirst(req) : networkFirst(req));
});

// ページからの「これを先に覚えておいて」（app.js の registerServiceWorker。絵の先読みの一覧と、開いたページ・js・css）。
// ★ 最初に開いたときは、Service Worker が効きはじめる前に読み込まれたものがあるので、2回目に端末から出せる（電波が無くても開ける）よう、ここで覚え直す。
//   端末の HTTP キャッシュに残っていれば、通信は増えない。scope の外・別オリジン・trial/ は覚えない。
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === "disable") {
    disabled = true;
    event.waitUntil(deleteOurCaches());
    return;
  }
  if (KILL_SWITCH || disabled || data.type !== "cache-assets" || !Array.isArray(data.urls)) return;
  event.waitUntil(cacheAssets(data.urls));
});

async function deleteOurCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX)).map((n) => caches.delete(n)));
}

async function cacheAssets(urls) {
  const cache = await caches.open(CACHE_NAME);
  for (const u of urls) { // 1枚ずつ（ページが今読んでいるものの邪魔をしない）
    try {
      const url = new URL(u, self.location);
      if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_PATH) || url.pathname.startsWith(BASE_PATH + "trial/")) continue;
      if (await cache.match(url.href, { ignoreVary: true })) continue; // もう覚えている
      const res = await fetch(url.href, { cache: "no-cache" }); // 端末の HTTP キャッシュに古い版が残っていないか確かめてから覚える（変わっていなければ 304＝通信は増えない）
      if (!res.ok || disabled) continue;
      await cache.put(url.href, res);
      if (!url.pathname.startsWith(BASE_PATH + "assets/web/")) await dropOlderVersions(cache, url.href);
    } catch (_) { /* 覚えられなくても遊べる */ }
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  // 覚えるものは、端末の HTTP キャッシュ（GitHub Pages は max-age=600）に残った古い版ではなく、確かめた新しいものにする（変わっていなければ 304）
  const res = await fetch(req.url, { cache: "no-cache" });
  if (res.ok && !disabled) cache.put(req, res.clone()).catch(() => {});
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    // 作り直した要求（URL から）：ナビゲーションの要求のままだと、cache の指定を足せないため
    const res = await fetch(req.url, { cache: "no-cache" });
    if (res.ok) {
      if (!disabled) {
        await cache.put(req.url, res.clone());
        await dropOlderVersions(cache, req.url);
      }
      return res;
    }
    if (res.status >= 500) { // サーバが不調のときは、覚えたものがあればそれを出す
      const hit = await findOffline(cache, req);
      if (hit) return hit;
    }
    return res;
  } catch (error) { // 電波が無い
    const hit = await findOffline(cache, req);
    if (hit) return hit;
    throw error;
  }
}

// 通信が失敗したときに出すもの。同じパスで版のクエリ（?v=…）だけ違うものも探す。ページの開き直しは index.html を探す
async function findOffline(cache, req) {
  const hit = await cache.match(req.url, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  if (req.mode === "navigate") return cache.match(BASE_PATH + "index.html", { ignoreSearch: true, ignoreVary: true });
  return undefined;
}

// 同じパスで版のクエリだけ違う古いものを消す（?v=… が変わるたびに増えないように）
async function dropOlderVersions(cache, href) {
  const keep = new URL(href);
  const keys = await cache.keys();
  await Promise.all(keys.filter((k) => {
    const u = new URL(k.url);
    return u.pathname === keep.pathname && u.search !== keep.search;
  }).map((k) => cache.delete(k)));
}
