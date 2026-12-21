/* 보스 타이머 저장소 · 동기화 (v1.8.0)
   BT.store : get / set / del / subscribe  (기본 = localStorage 'l9boss.v1')
   백엔드 인터페이스 : start({data(all), rec(sec,key,rec), status(state,msg)}) · write(sec,key,rec) · log(text) · stop()
     - makeFirebase : Firebase Realtime Database (공식 modular API, 필요할 때만 gstatic 에서 동적 import)
     - makeMock     : 시험용 가짜 백엔드 (BroadcastChannel + localStorage) — 주소에 ?btmock 이 있을 때만 화면에서 고를 수 있음
   데이터 모양 (섹션 → 키 → 기록, 기록마다 ts = 마지막 수정 시각, del:1 = 삭제 표시)
     cuts{보스id_시각ms:{b,t,kind,part[]}} · members{id:{n,o}} · sales{키:{item,dia,wk,t}} · seolja{d_기간_멤버 · e_기간_멤버:{s}}(v1.9.8 썰자 · 기타 다이아) · locks{기간:{on}} · settings{이름:{v}} · shots{사진id:{c 컷키,w,h,z}}
   증빙 사진 데이터는 IndexedDB 'l9boss-img' + (Firebase) shotimg/<코드>/<사진id>/<f|t> */
(function(root){
'use strict';
const BC = root.BTC;
const SECTIONS = ['cuts', 'members', 'sales', 'seolja', 'locks', 'settings', 'shots'];
const FB_VER = '10.14.1';
let FB_APPN = 0;   // 다시 연결할 때 같은 이름 앱이 겹치지 않게
const RE_KEY = /^[A-Za-z0-9_-]{1,64}$/;
const isInt = v => typeof v === 'number' && Number.isInteger(v);
const str = (v, n) => typeof v === 'string' ? v.slice(0, n).replace(/[\u0000-\u001f\u007f]/g, '') : '';

/* 들어오는 기록(다른 기기 · 저장소)은 믿지 않고 형식을 확인해서 복사 */
function cleanRec(sec, key, r){
  if(!RE_KEY.test(key) || !r || typeof r !== 'object' || Array.isArray(r)) return null;
  const ts = isInt(r.ts) && r.ts > 0 && r.ts < 4e12 ? r.ts : 0;
  if(!ts) return null;
  if(r.del) return {del: 1, ts};
  let o = null;
  if(sec === 'cuts'){
    if(!isInt(r.b) || !isInt(r.t) || r.t < 0 || r.t > 4e12) return null;
    const part = Array.isArray(r.part) ? [...new Set(r.part.filter(x => typeof x === 'string' && RE_KEY.test(x)))].slice(0, 300) : [];
    o = {b: r.b, t: r.t, kind: r.kind === 'miss' || r.kind === 'unk' ? r.kind : 'cut', part};
  }else if(sec === 'members'){
    const n = str(r.n, 20).trim(); if(!n) return null;
    o = {n, o: isInt(r.o) ? r.o : 0};
  }else if(sec === 'sales'){
    o = {item: str(r.item, 60), dia: isInt(r.dia) && r.dia >= 0 && r.dia < 1e13 ? r.dia : null, wk: r.wk === true ? true : r.wk === false ? false : null};
    if(isInt(r.t) && r.t > 0 && r.t < 4e12) o.t = r.t;   // v1.9.6 판매 내역(보스와 무관한 한 줄): 판매 시각
  }else if(sec === 'seolja'){
    if(!isInt(r.s) || r.s < 0 || r.s > 1e9) return null;
    o = {s: r.s};
  }else if(sec === 'locks'){
    o = {on: r.on ? 1 : 0};
  }else if(sec === 'shots'){       // v1.9.8 증빙 사진 정보 (사진 데이터는 따로: imgPut / imgGet)
    if(typeof r.c !== 'string' || !RE_KEY.test(r.c)) return null;
    const n = v => isInt(v) && v > 0 && v < 1e8 ? v : 0;
    o = {c: r.c, w: n(r.w), h: n(r.h), z: n(r.z)};
  }else if(sec === 'settings'){
    const v = typeof r.v === 'number' && Number.isFinite(r.v) ? r.v : str(r.v, 80);
    o = {v};
  }else return null;
  o.ts = ts; return o;
}

/* 증빙 사진 데이터: 이 기기 IndexedDB 에 보관(캐시) + 길드 공유면 서버에도 (필요할 때만 읽음) */
const IDB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => {
    if(!root.indexedDB) return rej(new Error('IndexedDB 없음'));
    const r = root.indexedDB.open('l9boss-img', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, f) => open().then(db => new Promise((res, rej) => { const t = db.transaction('img', mode), q = f(t.objectStore('img')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
  return {get: k => tx('readonly', s => s.get(k)).catch(() => null), put: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)).catch(() => null)};
})();

function emptyData(){ const d = {}; for(const s of SECTIONS) d[s] = {}; return d; }

/* ---------------------------------------------------------------- 저장소 */
function createStore(opt){
  const lsKey = opt.key || 'l9boss.v1';
  let data = emptyData(), backend = null, lastTs = 0;
  const subs = new Set();
  const status = {mode: 'local', state: 'local', msg: '', admin: false, err: '', errAt: 0};
  const lsGet = () => { try{ return localStorage.getItem(lsKey); }catch(e){ return null; } };
  let saveT = null;
  const saveNow = () => { try{ localStorage.setItem(lsKey, JSON.stringify(Object.assign({v: 1}, data))); }catch(e){} };
  const save = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 0); };
  const notify = () => { for(const f of subs) try{ f(); }catch(e){} };
  function load(){
    data = emptyData();
    try{
      const j = JSON.parse(lsGet() || 'null');
      if(j && j.v === 1) for(const s of SECTIONS) for(const [k, r] of Object.entries(j[s] || {})){ if(Object.keys(data[s]).length > 20000) break; const c = cleanRec(s, k, r); if(c) data[s][k] = c; }
    }catch(e){}
  }
  load();
  const stamp = () => (lastTs = Math.max(Date.now(), lastTs + 1));
  function merge(sec, key, rec){
    const c = cleanRec(sec, key, rec); if(!c) return false;
    const cur = data[sec][key], m = BC.mergeRec(cur, c);
    if(m === cur) return false;
    data[sec][key] = m; if(m.ts > lastTs) lastTs = m.ts; return true;
  }
  const api = {
    status, SECTIONS,
    get: () => data,
    subscribe(f){ subs.add(f); return () => subs.delete(f); },
    set(sec, key, fields){          // 새 값 기록 (ts 는 여기서 붙임)
      const rec = Object.assign({}, fields, {ts: stamp()});
      if(!merge(sec, key, rec)) return false;
      save(); backend && backend.write(sec, key, data[sec][key]); notify(); return true;
    },
    del(sec, key){                  // 삭제 표시(tombstone)만 남김 — 다른 기기에서 되살아나지 않게
      if(!data[sec][key]) return false;
      const rec = {del: 1, ts: stamp()}; data[sec][key] = rec;
      save(); backend && backend.write(sec, key, rec); notify(); return true;
    },
    applyRemote(sec, key, rec){ if(SECTIONS.includes(sec) && merge(sec, key, rec)){ save(); notify(); return true; } return false; },
    applyRemoteAll(all, upload){    // 전체 스냅샷 반영 + (처음 연결 · 재연결 때) 내 쪽이 더 새로운 것은 올림
      let ch = false;
      all = all && typeof all === 'object' ? all : {};
      for(const s of SECTIONS){
        const rem = all[s] && typeof all[s] === 'object' ? all[s] : {};
        for(const [k, r] of Object.entries(rem)) if(merge(s, k, r)) ch = true;
        if(upload && backend && (!ADMIN_SECS.includes(s) || status.admin || status.mode === 'local')) for(const [k, r] of Object.entries(data[s])){ const x = cleanRec(s, k, rem[k]); if(!x || r.ts > x.ts) backend.write(s, k, r); }
      }
      if(ch){ save(); notify(); }
      return ch;
    },
    setStatus(state, msg){ if(status.state !== state || status.msg !== (msg || '')){ status.state = state; status.msg = msg || ''; notify(); } },
    async connect(be, mode){
      api.disconnect();
      backend = be; status.mode = mode; api.setStatus('connecting', '');
      try{
        await be.start({
          data: all => { if(backend === be) api.applyRemoteAll(all, true); },
          rec: (s, k, r) => { if(backend === be) api.applyRemote(s, k, r); },
          status: (st, m) => { if(backend === be) api.setStatus(st, m); },
          admin: on => { if(backend === be && status.admin !== !!on){ status.admin = !!on; notify(); } },
          err: m => { if(backend === be){ status.err = m; status.errAt = Date.now(); notify(); } },
        });
      }catch(e){ if(backend === be){ api.setStatus('offline', (e && e.message) || String(e)); } }
    },
    kick(){ return !!(backend && backend.kick && backend.kick()); },
    uid(){ return backend && backend.uid ? backend.uid() : ''; },
    sec(op, ...a){ if(!backend || !backend[op]) return Promise.reject(new Error('길드 공유(Firebase)에서만 됩니다')); return backend[op](...a); },
    disconnect(){ if(backend){ try{ backend.stop(); }catch(e){} backend = null; } status.mode = 'local'; status.state = 'local'; status.msg = ''; status.admin = false; },
    async adminLogin(pw){ if(!backend || !backend.adminLogin) throw new Error('길드 공유(Firebase)에 연결된 뒤 로그인할 수 있습니다'); await backend.adminLogin(pw); },
    async adminLogout(){ if(backend && backend.adminLogout) await backend.adminLogout(); },
    log(text){ backend && backend.log && backend.log(text); },
    // 증빙 사진: which = 'f'(원본 크기) · 't'(작은 미리보기)
    imgScope: () => backend && backend.scope ? backend.scope : 'local',
    async imgPut(id, which, d){
      const sc = api.imgScope();
      try{ await IDB.put(`${sc}/${id}/${which}`, d); }catch(e){ if(!backend || !backend.imgPut) throw new Error('이 브라우저에 사진을 저장하지 못했습니다'); }
      if(backend && backend.imgPut) await backend.imgPut(id, which, d);
    },
    async imgGet(id, which){
      const sc = api.imgScope(), k = `${sc}/${id}/${which}`;
      let d = await IDB.get(k); if(d) return d;
      if(backend && backend.imgGet){ d = await backend.imgGet(id, which).catch(() => null); if(d){ IDB.put(k, d).catch(() => {}); return d; } }
      if(sc !== 'local'){ d = await IDB.get(`local/${id}/${which}`); if(d && backend && backend.imgPut){ backend.imgPut(id, which, d).catch(() => {}); IDB.put(k, d).catch(() => {}); } }   // 이 기기만 쓰다가 공유로 바꾼 경우: 올려 줌
      return d || null;
    },
    async imgDel(id){
      const sc = api.imgScope();
      for(const w of ['f', 't']){ IDB.del(`${sc}/${id}/${w}`); IDB.del(`local/${id}/${w}`); }
      if(backend && backend.imgDel) await backend.imgDel(id).catch(() => {});
    },
    // v1.9.14 초기화 전 백업 (길드 공유면 서버, 이 기기만이면 localStorage) — 실패하면 예외 → 초기화하지 않음
    async bakPut(kind, label, n, payload){
      const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const rec = {at: Date.now(), kind: String(kind).slice(0, 20), label: String(label).slice(0, 120), n: n | 0, d: JSON.stringify(payload)};
      if(rec.d.length > 900000) throw new Error('백업이 너무 큽니다');
      const lk = 'l9boss.bak.' + api.imgScope();       // 이 기기에도 사본 (최근 30개)
      try{ const a = JSON.parse(localStorage.getItem(lk) || '{}') || {}; a[id] = rec; const ks = Object.keys(a).sort(); while(ks.length > 30) delete a[ks.shift()]; localStorage.setItem(lk, JSON.stringify(a)); }catch(e){ if(!backend || !backend.bakPut) throw new Error('이 브라우저에 백업을 저장하지 못했습니다'); }
      if(backend && backend.bakPut) await backend.bakPut(id, rec);
      return id;
    },
    async bakList(){
      const m = new Map();
      try{ const a = JSON.parse(localStorage.getItem('l9boss.bak.' + api.imgScope()) || '{}') || {}; for(const [id, r] of Object.entries(a)) m.set(id, Object.assign({id, here: true}, r)); }catch(e){}
      if(backend && backend.bakList){ try{ for(const r of await backend.bakList()) m.set(r.id, Object.assign({}, m.get(r.id), r, {srv: true})); }catch(e){} }
      return [...m.values()].sort((a, b) => b.at - a.at);
    },
    reload(){ load(); notify(); },
  };
  return api;
}

/* ---------------------------------------------------------------- 시험용 가짜 백엔드 (BroadcastChannel) */
const MOCK_ADMIN_PW = 'test-admin';      // 시험용 가짜 서버의 운영진 비밀번호
const ADMIN_SECS = ['sales', 'seolja', 'locks', 'settings', 'members'];   // 운영진만 쓰는 곳 (Firebase 보안 규칙과 같게)
const OPEN_SETTINGS = ['tReset'];      // v1.9.14 settings 중 길드원 누구나 쓰는 것 (타이머 초기화)
function makeMock(code, opt){
  opt = opt || {}; let admin = false;
  const dbKey = 'l9boss.mockdb.' + code;
  let ch = null, h = null, onSt = null;
  const readDb = () => { try{ return JSON.parse(localStorage.getItem(dbKey) || '{}') || {}; }catch(e){ return {}; } };
  return {
    kind: 'mock', scope: 'mock.' + code,     // 사진은 같은 브라우저의 IndexedDB 를 탭끼리 같이 씀
    async start(handlers){
      h = handlers; if(opt.delay) await new Promise(r => setTimeout(r, opt.delay));
      ch = new BroadcastChannel('l9boss-mock-' + code);
      ch.onmessage = () => setTimeout(() => h && h.data(readDb()), opt.latency || 20);
      onSt = e => { if(e.key === dbKey) h && h.data(readDb()); };
      addEventListener('storage', onSt);
      h.status('online', '시험용 가짜 서버');
      try{ admin = sessionStorage.getItem('l9boss.mockadm.' + code) === '1'; }catch(e){}
      h.admin && h.admin(admin);
      h.data(readDb());
    },
    write(sec, key, rec){
      if(opt.offline && opt.offline()) return;
      if(ADMIN_SECS.includes(sec) && !admin && !(sec === 'settings' && OPEN_SETTINGS.includes(key))){ setTimeout(() => { h && h.err && h.err('권한 없음 — 운영진만 고칠 수 있는 항목입니다 (설정 › 운영진 로그인)'); h && h.data(readDb()); }, 10); return; }   // 보안 규칙 흉내
      const db = readDb(); (db[sec] ||= {});
      db[sec][key] = BC.mergeRec(db[sec][key], rec);
      try{ localStorage.setItem(dbKey, JSON.stringify(db)); }catch(e){}
      ch && ch.postMessage({s: sec, k: key});
    },
    log(){},
    async bakPut(id, rec){ const k = 'l9boss.mockbak.' + code; let a = {}; try{ a = JSON.parse(localStorage.getItem(k) || '{}') || {}; }catch(e){} if(a[id]) throw new Error('이미 있음'); a[id] = rec; localStorage.setItem(k, JSON.stringify(a)); },
    async bakList(){ try{ const a = JSON.parse(localStorage.getItem('l9boss.mockbak.' + code) || '{}') || {}; return Object.entries(a).map(([id, r]) => Object.assign({id}, r)); }catch(e){ return []; } },
    async adminLogin(pw){ if(pw !== MOCK_ADMIN_PW) throw new Error('비밀번호가 맞지 않습니다'); admin = true; try{ sessionStorage.setItem('l9boss.mockadm.' + code, '1'); }catch(e){} h && h.admin && h.admin(true); },
    async adminLogout(){ admin = false; try{ sessionStorage.removeItem('l9boss.mockadm.' + code); }catch(e){} h && h.admin && h.admin(false); },
    stop(){ h = null; try{ ch && ch.close(); }catch(e){} ch = null; if(onSt) removeEventListener('storage', onSt); },
  };
}

/* ---------------------------------------------------------------- Firebase Realtime Database */
function parseFbConfig(text){
  text = String(text || '').trim(); if(!text) throw new Error('설정값이 비어 있습니다');
  const m = /\{[\s\S]*\}/.exec(text); if(!m) throw new Error('{ … } 형태의 설정값이 아닙니다');
  let s = m[0], o;
  try{ o = JSON.parse(s); }
  catch(e){
    s = s.replace(/(^|[\s,{])\/\/[^\n]*/g, '$1').replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*([}\]])/g, '$1');
    try{ o = JSON.parse(s); }catch(e2){ throw new Error('설정값을 읽지 못했습니다 (Firebase 콘솔의 firebaseConfig 를 그대로 붙여넣으세요)'); }
  }
  const out = {};
  for(const k of ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) if(typeof o[k] === 'string' && o[k].length < 200) out[k] = o[k];
  if(!out.apiKey) throw new Error('apiKey 가 없습니다');
  if(!out.databaseURL || !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(out.databaseURL)) throw new Error('databaseURL 이 없거나 올바르지 않습니다 (Realtime Database 를 만들어야 합니다)');
  return out;
}
// 운영진 계정 이메일 (Firebase Authentication 에 이 이메일 · 운영진 비밀번호로 사용자 1명을 만듦, 보안 규칙도 이 이메일만 판매 · 정산 쓰기 허용)
const adminEmail = code => `admin.${String(code).toLowerCase()}@l9boss.app`;
/* v1.9.57 '오프라인' 근본 원인: 웹소켓이 한 번이라도 끊기면(폰 화면 꺼짐 · 와이파이↔데이터 전환 · 다시 연결 중 끊김) Firebase 가
   localStorage 'firebase:previous_websocket_failure'=true 를 남기고, 그 뒤로는 롱폴링(<script src=…firebasedatabase.app/.lp>)으로 먼저 붙는데
   이 사이트 보안 정책(CSP script-src)이 그 스크립트를 막아 영영 연결되지 않았음(새로고침해도 그대로). → 웹소켓만 쓰게 하고 표시를 지움.
   그래도 웹소켓이 안 붙는 망이면 REST(https, CSP 허용)로 읽고 써서 계속 공유(보조 연결). */
const WS_FAIL_KEY = 'firebase:previous_websocket_failure';
function clearWsFail(){ for(const st of [root.localStorage, root.sessionStorage]) try{ st && st.removeItem(WS_FAIL_KEY); }catch(e){} }
function makeFirebase(config, code){
  let app, db, offs = [], dead = false, api = null, AU = null, auth = null, H = null, A_ = null, conn = false;
  const root = `guilds/${code}`, email = adminEmail(code);
  let restOk = false, restFail = 0, permAt = 0, putQ = Promise.resolve(), putN = 0;
  const permErr = () => { const now = Date.now(); if(now - permAt > 60000){ permAt = now; H && H.err && H.err('권한 없음 — 운영진만 고칠 수 있는 항목입니다 (설정 › 운영진 로그인)'); } };
  // https 쓰기는 한 줄로 차례대로(밀린 기록이 많아도 한꺼번에 수백 개를 보내지 않게). 같은 키가 이미 대기 중이면 마지막 값만 보냄
  const putWait = new Map();
  const restPut = (path, rec) => {
    if(putWait.has(path)){ putWait.set(path, rec); return; }
    if(putN > 400) return;   // 너무 많이 밀리면 더 쌓지 않음(대기표에도 안 남김) — 기록은 이 기기에 있고 다시 붙을 때 맞춰 올라감
    putWait.set(path, rec); putN++;
    // 차례가 왔을 때 실시간이 이미 붙어 있으면 보내지 않음 — 다시 붙을 때 서버 값과 비교해 더 새것만 올리므로(늦은 https 쓰기가 더 새 값을 덮지 않게)
    putQ = putQ.then(() => { const r = putWait.get(path); putWait.delete(path); return dead || conn ? null : restReq('PUT', path, r); })
      .catch(e => { if(e && e.code === 'PERMISSION_DENIED') permErr(); }).finally(() => { putN--; });
  };
  const dbUrl = String(config.databaseURL || '').replace(/\/+$/, '');
  // REST: 로그인 토큰을 붙여 https 로 읽기 · 쓰기 (보안 규칙은 실시간 연결과 똑같이 적용됨). 10초 넘으면 실패로
  const restReq = async (method, path, body, ms = 10000) => {
    if(!auth || !auth.currentUser) throw new Error('로그인 전');
    if(!/^https:\/\/[a-z0-9.-]+\.(firebasedatabase\.app|firebaseio\.com)$/i.test(dbUrl)) throw new Error('databaseURL 형식');
    const tok = await auth.currentUser.getIdToken();
    const ctl = typeof AbortController === 'function' ? new AbortController() : null; const tm = ctl && setTimeout(() => ctl.abort(), ms);
    try{
      const r = await fetch(`${dbUrl}/${path}.json?auth=${encodeURIComponent(tok)}`, {method, cache: 'no-store', signal: ctl ? ctl.signal : undefined, headers: body !== undefined ? {'Content-Type': 'application/json'} : undefined, body: body !== undefined ? JSON.stringify(body) : undefined});
      if(r.status === 401 || r.status === 403){ const e = new Error('permission_denied'); e.code = 'PERMISSION_DENIED'; throw e; }
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return method === 'GET' ? await r.json() : null;
    }finally{ tm && clearTimeout(tm); }
  };
  const admSess = on => { const k = 'l9boss.fbadm.' + code; try{ if(on === true) sessionStorage.setItem(k, '1'); else if(on === false) sessionStorage.removeItem(k); return sessionStorage.getItem(k) === '1'; }catch(e){ return false; } };
  return {
    kind: 'firebase', scope: 'fb.' + code,
    // v1.9.57 처음 붙기(모듈 받기 · 익명 로그인)가 실패해도 끝내지 않음 — 망이 돌아오거나 화면이 다시 보이면 · 아니면 점점 길게(최대 30초) 다시 시도
    async start(h){
      H = h; let n = 0;
      for(;;){
        try{ await this._init(h); return; }
        catch(e){
          if(dead) return; n++;
          const bad = n >= 3 && document.visibilityState === 'visible';
          h.status(bad ? 'offline' : 'connecting', (bad ? '연결 못 함 — ' + ((e && (e.code || e.message)) || '') + ' · ' : '') + '자동으로 다시 시도 중 (기록은 이 기기에 저장됨)');
          await new Promise(res => { let t = null; const go = () => { clearTimeout(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', vis); res(); };
            const vis = () => { if(document.visibilityState === 'visible') go(); };
            t = setTimeout(go, Math.min(30000, 2000 * 2 ** Math.min(n - 1, 4))); window.addEventListener('online', go); document.addEventListener('visibilitychange', vis); this._wake = go; });
          this._wake = null; if(dead) return;
        }
      }
    },
    async _init(h){
      const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
      const [A, AU_, DB] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js')]);
      if(dead) return;
      A_ = A; clearWsFail(); try{ DB.forceWebSockets(); }catch(e){}
      AU = AU_; if(!app) app = A.initializeApp(config, 'l9boss-' + code + '-' + (++FB_APPN)); auth = AU.getAuth(app);   // 다시 시도 때는 같은 앱을 씀(연결 · 익명 사용자 늘지 않게)
      if(auth.authStateReady) await auth.authStateReady();
      // v1.9.9 운영진 로그인은 이 탭(창)에서만: 창을 닫으면 풀림. 예전 버전처럼 브라우저에 남아 있던 운영진 로그인은 여기서 정리
      if(auth.currentUser && auth.currentUser.email === email && !admSess()){ await AU.signOut(auth).catch(() => {}); }
      if(!auth.currentUser){ await AU.setPersistence(auth, AU.browserLocalPersistence).catch(() => {}); await AU.signInAnonymously(auth); }      // 길드원: 익명 로그인 (계정 없이 이 기기를 구분)
      db = DB.getDatabase(app);
      api = DB;
      // v1.9.14 읽기 권한이 잠깐 끊겨도(로그인 바뀜 · 저장된 로그인 만료) 다시 붙음 — 예전엔 permission_denied 한 번이면 끝까지 '오프라인'
      let rootOff = null, retry = 0, rt = null, rtOk = false, everOk = false;
      const listen = () => {
        if(dead) return; clearTimeout(rt); if(rootOff){ try{ rootOff(); }catch(e){} rootOff = null; }
        rootOff = DB.onValue(DB.ref(db, root), snap => { retry = 0; rtOk = true; everOk = true; show(); h.data(snap.val() || {}); }, async e => {
          rtOk = false;
          rootOff = null; if(dead) return;
          // v1.9.57 포기하지 않음(예전: 6번 실패하면 끝까지 오프라인). 로그인 토큰을 새로 받아 계속 다시 붙임 — 그동안은 REST 보조 연결이 읽어 줌
          retry++; show();
          clearTimeout(rt); rt = setTimeout(async () => { if(dead) return; try{ if(!auth.currentUser) await AU.signInAnonymously(auth); else await auth.currentUser.getIdToken(true); }catch(e2){} listen(); }, Math.min(30000, 1000 * 2 ** Math.min(retry, 5)));
        });
      };
      let switching = false;
      offs.push(AU.onAuthStateChanged(auth, async u => {
        h.admin && h.admin(!!(u && u.email === email));
        if(dead) return;
        if(!u){ if(!switching){ await AU.signInAnonymously(auth).catch(() => {}); } return; }   // 로그아웃 순간 → 익명으로 다시 (그 뒤 다시 불림)
        retry = 0; listen();                                                              // 로그인 사용자가 바뀔 때마다 읽기 다시 붙임
      }));
      offs.push(() => { if(rootOff) rootOff(); clearTimeout(rt); });
      this._sw = v => { switching = v; };
      // v1.9.48 폰: 화면이 꺼지거나 앱이 뒤로 가면 연결이 끊기고, 돌아와도 한참 '오프라인' — 화면이 다시 보이면 · 망이 돌아오면 바로 다시 붙임
      let downAt = Date.now(), badAt = Date.now(), kick = 0, wd = null, restAt = 0, restBusy = false;
      // v1.9.57 다시 붙이기: 실패 표시를 지우고 끊었다 붙임. 예전엔 6초마다 끊었다 붙여 느린 폰 망에선 연결 도중 끊기를 되풀이했음 → 15초 간격
      const reconnect = (why, force) => {
        if(dead || conn || !db) return; const now = Date.now(); if(!force && now - kick < 15000) return; kick = now;
        clearWsFail();
        try{ DB.goOffline(db); DB.goOnline(db); }catch(e){}
        if(!auth.currentUser) AU.signInAnonymously(auth).catch(() => {});
      };
      this._kick = () => { if(!conn){ downAt = downAt || Date.now(); reconnect('button', true); } else if(!rtOk){ retry = 0; listen(); } restPoll(true); };
      const show = () => { if(dead) return; if(conn && rtOk){ badAt = 0; h.status('online', ''); return; }
        if(restOk){ badAt = 0; h.status('online', '보조 연결'); return; }
        const now = Date.now(); if(!badAt) badAt = now; const down = now - badAt;   // 완전히 붙지 않은 지 얼마나 됐나(연결은 됐는데 기록을 아직 못 받은 때도 포함)
        h.status(down < 20000 || document.visibilityState !== 'visible' ? 'connecting' : 'offline', down < 20000 ? '연결 중…' : '연결 끊김 — 기록은 이 기기에 저장되고 연결되면 올라갑니다 (자동으로 다시 시도 중)'); };
      // REST 보조 연결: 실시간 연결이 8초 넘게 안 되면 https 로 직접 읽음(쓰기는 write() 가 같이 보냄) — 실시간이 붙으면 저절로 멈춤
      const restPoll = async force => {
        if(dead || (conn && rtOk) || restBusy) return; const now = Date.now();
        if(!force && (now - downAt < 8000 || now - restAt < (restOk ? 12000 : 8000) || document.visibilityState !== 'visible')) return;
        restBusy = true; restAt = now;
        try{
          const j = await restReq('GET', root, undefined, 25000);
          if(dead || (conn && rtOk)) return;
          restOk = true; restFail = 0; h.data(j || {}); show();
        }catch(e){ restFail++; if(restFail >= 2) restOk = false; show(); }
        finally{ restBusy = false; }
      };
      let wasDown = false;
      offs.push(DB.onValue(DB.ref(db, '.info/connected'), s => { conn = !!s.val();
        if(!conn){ downAt = downAt || Date.now(); if(everOk) wasDown = true; }
        else { downAt = 0; restOk = false; restFail = 0;
          // 끊긴 사이 이 기기에서 쓴 기록(https 로도 못 올린 것)을 다시 붙자마자 맞춰 올림 — 서버 값이 그대로면 onValue 가 다시 안 불리므로 한 번 직접 읽음
          //   (DB.get 은 리스너 캐시를 돌려줄 수 있어 https 로 서버 값을 직접 읽음 — 그 사이 다른 사람이 고친 더 새 값을 덮지 않게)
          if(wasDown){ wasDown = false; restReq('GET', root, undefined, 15000).then(j => { if(!dead) h.data(j || {}); }).catch(() => { DB.get(DB.ref(db, root)).then(sn => { if(!dead) h.data(sn.val() || {}); }).catch(() => {}); }); } }
        show(); }));
      let hidAt = 0;
      const onWake = ev => {
        if(ev && ev.type === 'pagehide'){ hidAt = hidAt || Date.now(); return; }
        if(document.visibilityState !== 'visible'){ if(ev && ev.type === 'visibilitychange') hidAt = Date.now(); return; }
        const long = hidAt && Date.now() - hidAt > 60000; hidAt = 0;
        // 1분 넘게 화면이 꺼져 있었으면 '연결됨'이라고 믿지 않고 한 번 새로 붙임(폰에서 죽은 연결을 몇십 초 동안 모르는 경우)
        if(long && conn){ try{ clearWsFail(); DB.goOffline(db); DB.goOnline(db); }catch(e){} }
        else if(!conn){ downAt = downAt || Date.now(); reconnect('wake', true); restPoll(true); }
        show(); };
      ['visibilitychange', 'pageshow', 'pagehide', 'focus', 'online'].forEach(ev => (ev === 'visibilitychange' ? document : window).addEventListener(ev, onWake));
      offs.push(() => ['visibilitychange', 'pageshow', 'pagehide', 'focus', 'online'].forEach(ev => (ev === 'visibilitychange' ? document : window).removeEventListener(ev, onWake)));
      wd = setInterval(() => { if(dead) return; if(conn && rtOk) return; if(document.visibilityState === 'visible'){ if(!conn && Date.now() - downAt > 12000) reconnect('watchdog'); restPoll(false); } show(); }, 4000);
      offs.push(() => clearInterval(wd));
    },
    write(sec, key, rec){
      if(!api || !db) return;
      // v1.9.57 실시간이 끊겨 있으면 https 로 바로 올림. 실시간 대기열에는 넣지 않음 — 나중에 늦게 올라가 그 사이 다른 사람이 고친 더 새 기록을 덮지 않게.
      //   https 도 실패하면 기록은 이 기기에 남고, 다음에 서버 기록을 받을 때(applyRemoteAll upload) 내 것이 더 새것이면 그때 올라감
      if(!conn){ restPut(`${root}/${sec}/${key}`, rec); return; }
      api.set(api.ref(db, `${root}/${sec}/${key}`), rec).catch(e => { console.warn('보스 타이머 쓰기 실패', e && e.code); H && H.err && H.err(/permission/i.test(e && (e.code || e.message) || '') ? '권한 없음 — 운영진만 고칠 수 있는 항목입니다 (설정 › 운영진 로그인)' : '저장 실패 — ' + (e && e.code || '')); });
    },
    // 증빙 사진 데이터: shotimg/<길드코드>/<사진id>/<f|t> = {d: 'data:image/…', ts} — 길드 기록(guilds/…)과 따로 두어 필요할 때만 읽음
    async imgPut(id, which, d){ if(!api || !db) throw new Error('아직 연결되지 않았습니다');
      if(!conn){ await restReq('PUT', `shotimg/${code}/${id}/${which}`, {d, ts: Date.now()}, 45000); return; }   // v1.9.57 끊겨 있을 땐 https 로 (실시간 대기열에 큰 사진이 쌓이지 않게)
      await api.set(api.ref(db, `shotimg/${code}/${id}/${which}`), {d, ts: Date.now()}); },
    async imgGet(id, which){ if(!api || !db) return null;
      if(!conn){ const v = await restReq('GET', `shotimg/${code}/${id}/${which}`).catch(() => null); return v && typeof v.d === 'string' && v.d.startsWith('data:image/') ? v.d : null; }   // v1.9.57 끊겨 있을 땐 https 로
      const s = await api.get(api.ref(db, `shotimg/${code}/${id}/${which}`)); const v = s.val(); return v && typeof v.d === 'string' && v.d.startsWith('data:image/') ? v.d : null; },
    async imgDel(id){ if(!api || !db) return;
      if(!conn){ await Promise.all(['f', 't'].map(w => restReq('DELETE', `shotimg/${code}/${id}/${w}`).catch(() => {}))); return; }
      await Promise.all(['f', 't'].map(w => api.remove(api.ref(db, `shotimg/${code}/${id}/${w}`)).catch(() => {}))); },
    async adminLogin(pw){
      if(!auth) throw new Error('아직 연결되지 않았습니다');
      try{ await AU.setPersistence(auth, AU.browserSessionPersistence); await AU.signInWithEmailAndPassword(auth, email, pw); admSess(true); }
      catch(e){ const c = e && e.code || ''; if(auth && !auth.currentUser) await AU.signInAnonymously(auth).catch(() => {});
        throw new Error(/wrong-password|invalid-credential|invalid-login/.test(c) ? '비밀번호가 맞지 않습니다' : /user-not-found/.test(c) ? `운영진 계정이 없습니다 — Firebase 에 ${email} 사용자를 만드세요` : /operation-not-allowed/.test(c) ? 'Firebase 에서 이메일/비밀번호 로그인을 켜야 합니다' : /too-many/.test(c) ? '너무 많이 틀렸습니다 — 잠시 뒤 다시' : '로그인 실패 ' + c); }
    },
    async adminLogout(){ if(!auth) return; admSess(false); this._sw && this._sw(true); try{ await AU.signOut(auth); await AU.setPersistence(auth, AU.browserLocalPersistence).catch(() => {}); await AU.signInAnonymously(auth); } finally { this._sw && this._sw(false); } },
    // v1.9.14 초기화 전 백업: backup/<코드>/<id> = {at, kind, label, n, d(JSON 글)} — 길드 기록과 따로, 만들기만(덮어쓰기 금지)
    async bakPut(id, rec){ if(!api || !db) throw new Error('아직 연결되지 않았습니다');
      if(!conn){ await restReq('PUT', `backup/${code}/${id}`, rec); return; }
      await api.set(api.ref(db, `backup/${code}/${id}`), rec); },
    async bakList(){ if(!api || !db) return [];
      if(!conn){ const v = await restReq('GET', `backup/${code}`).catch(() => null) || {}; return Object.entries(v).slice(-40).map(([id, r]) => Object.assign({id}, r)); } const s = await api.get(api.query(api.ref(db, `backup/${code}`), api.orderByKey(), api.limitToLast(40))); const v = s.val() || {}; return Object.entries(v).map(([id, r]) => Object.assign({id}, r)); },
    log(text){ if(api && db && !conn){ restReq('POST', `${root}/log`, {t: Date.now(), x: String(text).slice(0, 80)}).catch(() => {}); return; }
      if(api && db) api.set(api.push(api.ref(db, `${root}/log`)), {t: Date.now(), x: String(text).slice(0, 80)}).catch(() => {}); },
    // v1.9.57 [다시 연결] 버튼 — 같은 연결로 즉시 다시 붙이기 + REST 로 바로 읽기
    // v1.9.58 접속 기록 · 차단 (운영진만 — 보안 규칙이 sec/<길드> 읽기 · 차단 쓰기를 운영진에게만 허용)
    uid(){ return auth && auth.currentUser ? auth.currentUser.uid : ''; },
    async secLog(n){ if(!api || !db) throw new Error('아직 연결되지 않았습니다'); const s = await api.get(api.query(api.ref(db, `sec/${code}/log`), api.orderByKey(), api.limitToLast(n))); return s.val() || {}; },
    async secOld(before){ if(!api || !db) return {}; const s = await api.get(api.query(api.ref(db, `sec/${code}/log`), api.orderByChild('t'), api.endAt(before), api.limitToFirst(300))); return s.val() || {}; },
    async secDel(ids){ if(!api || !db) return; const u = {}; for(const id of ids) if(/^[A-Za-z0-9_-]{1,64}$/.test(id)) u[`sec/${code}/log/${id}`] = null; if(Object.keys(u).length) await api.update(api.ref(db), u); },
    async secMemo(){ if(!api || !db) throw new Error('아직 연결되지 않았습니다'); const s = await api.get(api.ref(db, `sec/${code}/memo`)); return s.val() || {}; },
    async secMemoSet(t, k, n){ if(!api || !db) throw new Error('아직 연결되지 않았습니다'); if(!/^(ip|d)$/.test(t) || !/^[A-Za-z0-9_-]{1,64}$/.test(k)) throw new Error('형식'); const r = api.ref(db, `sec/${code}/memo/${t}/${k}`); n = String(n || '').trim().slice(0, 40); if(n) await api.set(r, {n, at: Date.now()}); else await api.remove(r); },
    async secBlk(){ if(!api || !db) throw new Error('아직 연결되지 않았습니다'); const s = await api.get(api.ref(db, `sec/${code}/blk`)); return s.val() || {}; },
    async secBlkSet(t, k, on, note){ if(!api || !db) throw new Error('아직 연결되지 않았습니다'); if(!/^(u|ip|d)$/.test(t) || !/^[A-Za-z0-9_-]{1,64}$/.test(k)) throw new Error('형식'); const r = api.ref(db, `sec/${code}/blk/${t}/${k}`); if(on) await api.set(r, {at: Date.now(), note: String(note || '').slice(0, 80)}); else await api.remove(r); },
    kick(){ if(this._kick){ this._kick(); return true; } if(this._wake){ this._wake(); return true; } return false; },   // 아직 처음 붙기 전이면 대기를 깨워 바로 다시 시도
    stop(){ dead = true; if(this._wake) this._wake(); for(const f of offs) try{ f(); }catch(e){} offs = []; const d = db, a = app, D = api; api = null; db = null;
      try{ if(d && D) D.goOffline(d); }catch(e){}                 // v1.9.57 예전엔 끊어도 이전 연결이 살아 남아 연결 수만 늘었음
      try{ if(a && A_) A_.deleteApp(a).catch(() => {}); }catch(e){} },
  };
}

/* ---------------------------------------------------------------- 이 기기 설정 (동기화하지 않음) */
const CFG_KEY = 'l9boss.cfg';
function loadCfg(){
  const d = {sync: 'local', code: '', fb: '', pre: 5, sound: true, notify: false, fav: [], flash: true, pop: true, steps: [10, 5, 1], voice: 'beep', kind: 'all'};   // v1.9.39 소리 종류(알림음 · 음성 안내) · 알림 대상(전체 · 요일 · 일반)   // v1.9.20 화면 알림(깜빡임 · 가운데 팝업 · 10/5/1분)
  try{
    const j = JSON.parse(localStorage.getItem(CFG_KEY) || 'null') || {};
    if(['local', 'firebase', 'mock'].includes(j.sync)) d.sync = j.sync;
    if(typeof j.code === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(j.code)) d.code = j.code;
    if(typeof j.fb === 'string' && j.fb.length < 2000) d.fb = j.fb;
    if(Number.isInteger(j.pre) && j.pre >= 1 && j.pre <= 120) d.pre = j.pre;
    d.sound = j.sound !== false; d.notify = j.notify === true; d.flash = j.flash !== false; d.pop = j.pop !== false;
    if(typeof j.vname === 'string' && j.vname.length < 200) d.vname = j.vname;   // v1.9.41 고른 목소리
    if(j.voice === 'voice') d.voice = 'voice'; if(['week', 'time'].includes(j.kind)) d.kind = j.kind;
    if(Array.isArray(j.steps)) d.steps = [10, 5, 1].filter(n => j.steps.includes(n));
    if(Array.isArray(j.fav)) d.fav = j.fav.filter(x => Number.isInteger(x)).slice(0, 500);
  }catch(e){}
  return d;
}
function saveCfg(c){ try{ localStorage.setItem(CFG_KEY, JSON.stringify(c)); }catch(e){} }

root.BT = {SECTIONS, ADMIN_SECS, OPEN_SETTINGS, adminEmail, cleanRec, createStore, makeMock, makeFirebase, parseFbConfig, loadCfg, saveCfg, CFG_KEY};
if(typeof module !== 'undefined' && module.exports) module.exports = root.BT;
})(typeof window !== 'undefined' ? window : globalThis);
