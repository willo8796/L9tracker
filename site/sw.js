// v1.9.29 앱 설치(위젯 창)용 서비스 워커 — 저장(캐시)하지 않고 항상 네트워크에서 받음(데이터는 Firebase 실시간)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
