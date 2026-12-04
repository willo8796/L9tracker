// v1.9.29 앱 설치(위젯 창)용 서비스 워커 — 저장(캐시)하지 않고 항상 네트워크에서 받음(데이터는 Firebase 실시간)
// v1.9.37 푸시 알림: 서버(Cloudflare Worker)가 보낸 보스 젠 알림을 앱이 꺼져 있어도 띄움, 누르면 보스 타이머 열기
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
self.addEventListener('push', e => {
  let d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(x){ d = {title: 'L9 보스', body: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.title || 'L9 보스 알림', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, icon: 'icon-192.png', badge: 'icon-192.png',
    vibrate: [200, 100, 200], requireInteraction: d.s === 0, data: {url: d.url || 'app.html#boss'},
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || 'app.html#boss', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    const w = ws.find(x => x.url.startsWith(self.registration.scope));
    if(w) return w.focus().then(c => c && c.navigate ? c.navigate(url).catch(() => c) : c);
    return self.clients.openWindow(url);
  }));
});
