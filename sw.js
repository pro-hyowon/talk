// 끼리톡 서비스 워커 — 앱 화면 캐시(오프라인에서도 열림) + 푸시 알림 수신·클릭 처리
const CACHE = 'kkiritalk-v1.63';
// v1.58: 그림 이모티콘은 버전이 바뀌어도 그대로 두는 별도 저장소 (그림이 바뀌면 이 이름의 숫자를 올림)
const STK_CACHE = 'kkiritalk-stickers-1';
const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/api.js',
  './js/config.js',
  './js/icons.js',
  './js/stickers.js',
  './js/stickers-img.js',
  './js/season.js',               // v1.63: 날씨·기념일 꾸미기         // v1.58: 그림 이모티콘 목록 (그림 파일은 쓸 때 받아 둠)
  './js/qr.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './sounds/kkitok.mp3',          // v1.23: 끼톡 알림음
  './sounds/kkitok-melody.mp3',
  './js/vendor/supabase.js',      // v1.28: 외부 CDN 대신 앱에 포함
  './fonts/GmarketSansMedium.woff2',
  './fonts/GmarketSansBold.woff2',
];

// v1.37: 앱 화면 파일은 설치(업데이트)할 때 한 번에 받아 두고, 켤 때는 휴대폰에 저장된 것을 바로 씀 → 빨리 열림
//   (예전: 켤 때마다 인터넷에서 전부 다시 받아서 1초 가까이 걸림. 새 버전은 이 파일의 CACHE 이름이 바뀌면 전부 새로 받음)
const SHELL_PATHS = new Set(SHELL.map((p) => new URL(p, self.registration.scope).pathname));

self.addEventListener('install', (e) => {
  // v1.37: 휴대폰의 HTTP 캐시를 거치지 않고 서버에서 새로 받음. 하나라도 실패하거나 다른 주소로 넘겨지면 설치를 멈추고
  //   지금 버전을 그대로 씀 (반쯤 섞인 버전이 저장되지 않게) — 다음에 켤 때 다시 시도
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map(async (u) => {
    const res = await fetch(new Request(u, { cache: 'reload' }));
    if (!res.ok || res.redirected) throw new Error('앱 파일을 받지 못했어요: ' + u);
    await c.put(u, res);
  }))).then(() => self.skipWaiting(), (err) => caches.delete(CACHE).then(() => { throw err; })));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== STK_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // v1.37: 앱 화면 파일(같은 버전 묶음) → 저장해 둔 것 먼저, 없으면 인터넷
  if (url.origin === self.location.origin && SHELL_PATHS.has(url.pathname)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true })
      .then((hit) => hit || (req.mode === 'navigate' ? c.match('./index.html') : null)))
      .then((hit) => hit || fetch(req))
      .catch(() => fetch(req)));
    return;
  }

  // v1.58: 그림 이모티콘(stickers/…) → 한 번 받으면 휴대폰에 두고 바로 씀 (안 바뀌는 그림)
  if (url.origin === self.location.origin && url.pathname.startsWith('/stickers/')) {
    e.respondWith(caches.open(STK_CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && !res.redirected) c.put(req, res.clone());
      return res;
    }))).catch(() => fetch(req)));
    return;
  }

  // 그 밖의 같은 사이트 파일(약관·아이콘 등): 항상 최신을 먼저 받고, 안 되면(오프라인) 캐시 사용
  //   v1.27: 신호가 약해 4초 넘게 응답이 없으면 저장해 둔 것을 먼저 보여 줌 (첫 화면에서 멈춰 있지 않게)
  if (url.origin === self.location.origin) {
    const net = fetch(req).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    });
    const fallback = () => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'));
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const finish = (r) => { if (!done) { done = true; resolve(r); } };
      const t = setTimeout(() => { caches.match(req, { ignoreSearch: true }).then((hit) => { if (hit) finish(hit); }); }, 4000);
      net.then((res) => { clearTimeout(t); finish(res); }).catch(() => { clearTimeout(t); finish(fallback()); });
    }));
    return;
  }

  // 그 외(Supabase 서버 통신 등)는 건드리지 않음 (v1.28: 글꼴·라이브러리는 이제 앱에 포함 — 외부 CDN 없음)
});

// 서버에서 보낸 알림(Web Push) 받기
const isAppleWebKit = /Safari/.test(self.navigator.userAgent) && !/Chrome|Chromium|CriOS|Android|Edg/.test(self.navigator.userAgent);
// v1.46: PC(컴퓨터) — 끼리톡 창이 화면에 보여도 다른 프로그램을 쓰는 중이면 컴퓨터 알림을 띄움 (앱도 같은 기준)
const isDesk = !/Android|iPhone|iPad|iPod|Mobile/i.test(self.navigator.userAgent);
const inUse = (w) => (isDesk ? !!w.focused : w.visibilityState === 'visible');
// v1.46: PC 대화방 창(./?w=room&r=<방ID>)인지
const roomOfWin = (w) => { try { const u = new URL(w.url); return u.searchParams.get('w') === 'room' ? (u.searchParams.get('r') || '').toLowerCase() : ''; } catch { return ''; } };

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    // 앱 화면을 보고 있으면 앱 안의 알림으로 충분 (아이폰은 규정상 항상 표시)
    // v1.33: '알림 테스트'는 앱을 보고 있어도 띄움 (알림이 오는지 확인하는 용도)
    const isTest = d.tag === 'kkiri-test';
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { try { w.postMessage({ type: 'push' }); } catch { /* 무시 */ } }   // v1.42: 열린 화면이 바로 다시 확인 (비밀번호 찾기 승인 등)
    if (!isTest && !isAppleWebKit && wins.some(inUse)) return;
    // v1.56: 기기가 꺼져 있다가 켜지며 늦게 도착한 알림은 띄우지 않음 (그사이 다른 기기에서 읽었을 수 있음 · 앱을 열면 안 읽은 수로 보임)
    //   PC 15분, 휴대폰 1시간. 아이폰(사파리)은 규정상 받은 알림을 모두 띄워야 해서 제외
    const age = typeof d.ts === 'number' ? Date.now() - d.ts : 0;
    if (!isTest && !isAppleWebKit && age > (isDesk ? 15 : 60) * 60000) return;
    await self.registration.showNotification(d.title || '끼리톡', {
      body: d.body || '새 메시지가 도착했습니다.',
      tag: d.tag || 'minitalk',
      renotify: true,
      icon: './icons/icon-192.png',
      badge: './icons/badge-72.png',
      data: { url: isTest ? './' : (d.url || './') },
    });
  })());
});

// 브라우저가 알림 구독을 갱신했을 때: 새로 구독하고 열린 앱에 알려 서버에 다시 저장
self.addEventListener('pushsubscriptionchange', (e) => {
  const opts = e.oldSubscription && e.oldSubscription.options;
  if (!opts) return;
  e.waitUntil(
    self.registration.pushManager.subscribe(opts)
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((wins) => wins.forEach((w) => w.postMessage({ type: 'resubscribed' })))
      .catch(() => {}),
  );
});

// 알림을 누르면 앱을 열고 해당 대화방으로 이동
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  const hash = new URL(target).hash;
  e.waitUntil((async () => {
    const wins = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((w) => w.url.startsWith(self.registration.scope));
    // v1.46: PC — 그 대화방 창이 열려 있으면 그 창을 앞으로, 아니면 끼리톡(목록) 창이 먼저 처리
    const rm = /^#\/room\/([0-9a-f-]{36})$/i.exec(hash);
    if (rm) {
      const rid = rm[1].toLowerCase();
      const rw = wins.find((w) => roomOfWin(w) === rid);
      if (rw) { try { await rw.focus(); return; } catch { /* 아래로 */ } }
      // v1.55: PC — 그 대화방을 별도의 창으로 엶 (끼리톡 목록 창 안에서 열리지 않게)
      if (isDesk) {
        try {
          const nw = await self.clients.openWindow(new URL(`./?w=room&r=${rid}#/room/${rid}`, self.registration.scope).href);
          if (nw) return;
        } catch { /* 열지 못하면 예전처럼 */ }
      }
    }
    wins.sort((a, b) => (roomOfWin(a) ? 1 : 0) - (roomOfWin(b) ? 1 : 0));
    const w = wins[0];
    if (w) {
      await w.focus();
      w.postMessage({ type: 'open', hash });
      return;
    }
    await self.clients.openWindow(target);
  })());
});
