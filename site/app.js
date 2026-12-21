'use strict';
/* v1.9.46 홈 화면(설치한 앱)으로 열면 보스 타이머 전체 화면부터 — 예전에 위젯(#wg)으로 설치한 앱도 처음 열 때 전체 화면으로 */
try{ if((matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) && location.hash === '#wg' && !sessionStorage.getItem('l9start')) history.replaceState(null, '', location.pathname + location.search + '#boss'); sessionStorage.setItem('l9start', '1'); }catch(e){}
/* 로드나인 캐릭터 추적기 — 웹 화면 (GitHub 웹 · 내 PC 프로그램 공용) */
const VERSION = '1.9.59';
const DEFAULT_PLAYLIST = 'PLa0HLtbB3Lvw';
const AUTO_HOUR = 12;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf = n => (n === null || n === undefined || n === '' || Number.isNaN(n)) ? '--' : Number(n).toLocaleString('ko-KR');
const pad2 = n => String(n).padStart(2, '0');
const NODES = '<i class="nd tl"></i><i class="nd tr"></i><i class="nd bl"></i><i class="nd br"></i>';
const PHOS = [['blue','파랑','#7cc4ff'],['green','초록','#6effaa'],['amber','주황','#ffbe64'],['red','빨강','#ff6969'],['purple','보라','#c096ff'],['yellow','노랑','#ffe14d']];
// 월드 파일 열 순서 (crawler.py COLS) + 마지막에 월드 코드
const C = {n:0,s:1,j:2,mc:3,ml:4,mr:5,bp:6,bwr:7,bsr:8,ach:9,sp:10,g:11,m1c:12,m1l:13,m2c:14,m2l:15,w:16};
// 마스터리 현황 표시 순서
const DEFAULT_MASTERIES = [['Mastery_Hand','맨손'],['Mastery_Sword','검과 방패'],['Mastery_WarDrum','워드럼'],['Mastery_QuarterStaff','전투봉'],['Mastery_BattleShield','전투 방패'],['Mastery_TwohandedSword','대검'],['Mastery_Scythe','사이드'],['Mastery_Staff','지팡이'],['Mastery_DualDagger','단검'],['Mastery_Bow','활'],['Mastery_CrossBow','석궁']];

/* ------------------------------------------------------------ 저장소 (이 브라우저에만 저장) */
const SKEY = 'l9tracker.v6';
function freshStore(){ return {v:1, tracked:[], mastery:{}, integ:{}, imported:false, expr:[], gnote:{}, memos:{}}; }
// v1.4.0: 캐릭터 메모 — 추적 중이면 tracked[].memo, 아니면 memos['월드|이름'] (추적 추가 · 해제 때 서로 옮김)
function memoGet(k){ const t = ST.tracked.find(x => key(x.w, x.n) === k); return t ? (t.memo || '') : ((ST.memos || {})[k] || ''); }
function memoSet(k, v){
  v = String(v || '').slice(0, 20000);
  const t = ST.tracked.find(x => key(x.w, x.n) === k);
  if(!ST.memos) ST.memos = {};
  if(t){ if(v.trim()) t.memo = v; else delete t.memo; delete ST.memos[k]; }
  else if(v.trim()) ST.memos[k] = v; else delete ST.memos[k];
}
function memoMoveOut(t){ if(t && t.memo && t.memo.trim()){ if(!ST.memos) ST.memos = {}; ST.memos[key(t.w, t.n)] = t.memo; } }
function memoBox(k, rows, label){
  const v = memoGet(k);
  return `<div class="tmemo-box"><label>${label || '메모'}</label><div class="memo-in"><textarea class="memo" maxlength="20000" data-memo="${esc(k)}" rows="${rows || 2}" placeholder="이 캐릭터에 대한 메모 (이 브라우저에만 저장 · Ctrl+Enter로 등록)">${esc(v)}</textarea>
    <div class="memo-bar"><span class="memo-st" data-memost="${esc(k)}">${v ? '등록됨' : ''}</span><button type="button" class="btn pri memo-save" data-act="memo-save" data-k="${esc(k)}">등록</button></div></div></div>`;
}
// v0.9.9: 즐겨찾기 기능 삭제 → 메모가 있던 즐겨찾기는 추적 캐릭터 메모로 옮김 (추적 안 하던 캐릭터는 추적에 추가)
function migrateFav(){
  const fs = ST.fav; if(!fs) return false;
  for(const f of fs){
    const memo = (f.memo || '').trim(); if(!memo) continue;
    let t = ST.tracked.find(x => x.w === f.w && x.n === f.n);
    if(!t){ t = {w: f.w, n: f.n, added: f.added || todayKST()}; ST.tracked.push(t); }
    if(!t.memo) t.memo = memo; else if(!t.memo.includes(memo)) t.memo += '\n' + memo;
  }
  delete ST.fav; return true;
}
// 저장값·백업 파일 검증 (v1.4.1): 허용된 키만, 형식이 맞는 항목만 복사 — 나머지는 버리고 개수를 돌려줌
const RE_DATE = /^\d{4}-\d{2}-\d{2}$/, RE_AT = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/, RE_ID = /^[a-z0-9_-]{1,40}$/i, RE_MC = /^Mastery_[A-Za-z0-9]{1,40}$/;
const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const isStr = (v, max) => typeof v === 'string' && v.length <= max;
const badKey = k => k === '__proto__' || k === 'constructor' || k === 'prototype';
const isInt = v => typeof v === 'number' && Number.isInteger(v);
const CTRL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
const inR = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const LIM = {tracked: 5000, ev: 50, expr: 2000, gnote: 2000, integ: 500, mastery: 500, calib: 500};
function cleanStore(j){
  let drop = 0;
  const out = freshStore();
  if(!isObj(j)) return {st: out, drop: 1};
  out.imported = j.imported === true;
  const SUR_RE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;   // 짝 없는 서로게이트
  const okChar = t => isObj(t) && isInt(t.w) && t.w >= 0 && t.w <= 9999 && isStr(t.n, 40) && !t.n.includes('|') && !SUR_RE.test(t.n) && t.n.replace(CTRL_RE, '').trim() && (t.memo == null || typeof t.memo === 'string');
  for(const t of Array.isArray(j.tracked) ? j.tracked : []){
    if(!okChar(t)){ drop++; continue; }
    if(out.tracked.length >= LIM.tracked){ drop++; continue; }
    const o = {w: t.w, n: t.n.replace(CTRL_RE, '').trim(), added: isStr(t.added, 10) && RE_DATE.test(t.added) ? t.added : '', ev: []};
    if(t.memo) o.memo = t.memo.slice(0, 20000);   // 너무 길면 버리지 않고 값만 자름
    for(const e of Array.isArray(t.ev) ? t.ev.slice(-LIM.ev * 4) : []){
      if(isObj(e) && isStr(e.d, 10) && RE_DATE.test(e.d) && typeof e.kind === 'string' && typeof e.before === 'string' && typeof e.after === 'string') o.ev.push({d: e.d, kind: e.kind.slice(0, 30), before: e.before.slice(0, 80), after: e.after.slice(0, 80)}); else drop++;
    }
    o.ev = o.ev.slice(-LIM.ev);   // 이력은 최근 것부터 남김 (오래된 순으로 쌓임)
    out.tracked.push(o);
  }
  // 옛 버전의 즐겨찾기 (migrateFav 가 추적 메모로 옮김)
  if(Array.isArray(j.fav)) out.fav = j.fav.filter(f => okChar(f)).slice(0, LIM.tracked).map(f => ({w: f.w, n: f.n.replace(CTRL_RE, '').trim(), memo: (f.memo || '').slice(0, 20000), added: isStr(f.added, 10) && RE_DATE.test(f.added) ? f.added : ''}));
  if(isObj(j.mastery)) for(const [k, v] of Object.entries(j.mastery)){
    if(badKey(k) || k.length > 80 || !isObj(v) || Object.keys(out.mastery).length >= LIM.mastery){ drop++; continue; }
    const m = {};
    for(const [code, x] of Object.entries(v)){
      if(RE_MC.test(code) && isObj(x) && isInt(x.l) && x.l >= 0 && x.l <= 1000 && isStr(x.d, 10) && RE_DATE.test(x.d)) m[code] = {l: x.l, d: x.d}; else drop++;
    }
    out.mastery[k] = m;
  }
  if(isObj(j.integ)) for(const [k, v] of Object.entries(j.integ)){
    if(badKey(k) || k.length > 80 || !Array.isArray(v) || Object.keys(out.integ).length >= LIM.integ){ drop++; continue; }
    out.integ[k] = v.filter(x => { const ok = isObj(x) && isStr(x.d, 10) && RE_DATE.test(x.d) && inR(x.l, 0, 100000) && (x.p == null || inR(x.p, 0, 1000)); if(!ok) drop++; return ok; })
      .slice(-LIM.integ).map(x => ({d: x.d, l: x.l, p: x.p == null ? null : x.p}));
  }
  for(const r of Array.isArray(j.expr) ? j.expr : []){
    if(out.expr.length >= LIM.expr){ drop++; continue; }
    if(isObj(r) && typeof r.id === 'string' && RE_ID.test(r.id) && typeof r.place === 'string' && inR(r.exp, 0, 1e15) && inR(r.secs, 1, 1e7) && isStr(r.at, 19) && RE_AT.test(r.at))
      out.expr.push({id: r.id, place: r.place.slice(0, 100), exp: r.exp, secs: r.secs, at: r.at}); else drop++;
  }
  let gnTotal = 0;
  if(isObj(j.gnote)) for(const [k, v] of Object.entries(j.gnote)){
    if(badKey(k) || k.length > 80 || !Array.isArray(v) || gnTotal >= LIM.gnote){ drop++; continue; }
    out.gnote[k] = v.slice(0, LIM.gnote - gnTotal).filter(x => { const ok = isObj(x) && typeof x.id === 'string' && RE_ID.test(x.id) && typeof x.t === 'string' && isStr(x.at, 19); if(!ok) drop++; return ok; })
      .map(x => ({id: x.id, t: x.t.slice(0, 20000), at: x.at}));
    gnTotal += out.gnote[k].length;
  }
  if(isObj(j.memos)){
    let n = 0;
    for(const [k, v] of Object.entries(j.memos)){
      if(n >= LIM.tracked){ drop++; break; }
      if(typeof k !== 'string' || !/^\d{1,4}\|[^|\u0000-\u001f]{1,40}$/.test(k) || typeof v !== 'string' || SUR_RE.test(k)){ drop++; continue; }
      if(v.trim()){ out.memos[k] = v.slice(0, 20000); n++; }
    }
  }
  if(Array.isArray(j.calib)) out.calib = j.calib.filter(x => isObj(x) && isStr(x.k, 80) && inR(x.sum, 0, 11000) && inR(x.v, 0, 10000)).slice(0, LIM.calib).map(x => ({k: x.k, sum: x.sum, v: x.v}));
  if(isObj(j.lvc)){
    const w = {};
    if(isObj(j.lvc.w)) for(const [k, v] of Object.entries(j.lvc.w)) if(/^\d{1,2}[lp]$/.test(k) && (typeof v === 'string' || typeof v === 'number') && String(v).length <= 12) w[k] = String(v);
    out.lvc = {my: isStr(j.lvc.my, 40) ? j.lvc.my : '', op: isStr(j.lvc.op, 40) ? j.lvc.op : '', w, opw: isStr(j.lvc.opw, 200) ? j.lvc.opw : ''};
  }
  return {st: out, drop};
}
// 시작할 때 정리하면서 항목을 버렸으면: 정리 결과를 저장하기 전에 원본을 한 번 보관해 둠
let LOAD_NOTE = '';
function cleanLoaded(s, raw){
  const cl = cleanStore(s);
  if(cl.drop > 0){
    try{ if(localStorage.getItem(SKEY + '.bak') === null) localStorage.setItem(SKEY + '.bak', raw != null ? raw : JSON.stringify(s)); }catch(e){}
    LOAD_NOTE = `${cl.drop}개 항목을 정리했습니다 (원본은 ${SKEY}.bak 에 보관)`;
  }
  return cl.st;
}
function loadStore(){
  try{ const raw = localStorage.getItem(SKEY), s = JSON.parse(raw || 'null'); if(s && s.v === 1) return cleanLoaded(s, raw); }catch(e){}
  return freshStore();
}
let ST = loadStore(); migrateFav();
function memoSaveFrom(el){
  const box = el.closest('.memo-in'), ta = box?.querySelector('textarea[data-memo]'); if(!ta) return;
  const k = ta.dataset.memo; memoSet(k, ta.value); saveStore();
  const v = memoGet(k);
  document.querySelectorAll(`[data-memo="${CSS.escape(k)}"]`).forEach(x => { if(x !== ta) x.value = v; });
  document.querySelectorAll(`[data-memost="${CSS.escape(k)}"]`).forEach(x => { x.textContent = v ? '등록됨' : ''; x.classList.remove('dirty'); });
  toast(v ? '메모를 등록했습니다' : '메모를 지웠습니다');
}
document.addEventListener('keydown', e => { if((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target?.dataset?.memo){ e.preventDefault(); memoSaveFrom(e.target); } });
function persisted(){ const o = Object.assign({}, ST); delete o.cur; delete o.recent; return o; }
function saveStore(){
  try{ localStorage.setItem(SKEY, JSON.stringify(persisted())); }catch(e){ if(!SYNC.on) toast('브라우저에 저장하지 못했습니다 — [백업 저장]으로 보관하세요'); }
  if(SYNC.on){ clearTimeout(SYNC.t); SYNC.t = setTimeout(() => syncPush({store: persisted()}), 400); }
}
// 내 PC 프로그램: 기록을 프로그램 폴더(data\\store.json)에도 저장 — 창(브라우저)이 바뀌어도 그대로
const SYNC = {on: false, t: null, pt: null};
function syncPush(body){ fetch('api/store', {method:'POST', headers:{'Content-Type':'application/json', 'X-L9':'1'}, body: JSON.stringify(body)}).catch(() => {}); }
// 내 PC 프로그램과 주고받는 설정 키 (이 목록에 있는 것만)
const PREF_KEYS = ['l9trsel', 'l9trf', 'l9trtab', 'l9scope', 'l9rank', 'l9cgtab', 'l9toptab', 'l9bgmList', 'l9bgmVol', 'l9bgmMini', 'l9bgmShuf', 'l9bgmAuto', 'l9phos'];
function prefsNow(){ const o = {}; try{ for(const k of PREF_KEYS){ const v = localStorage.getItem(k); if(v !== null && v.length <= 2000) o[k] = v; } }catch(e){} return o; }
// 저장값은 믿지 않고 항목별로 형식·범위를 확인해서 복사: s=문자열(최대 길이) · n=정수(최소, 최대) · e=허용 값 목록
function lsJson(k, st){ try{ const v = JSON.parse((st || localStorage).getItem(k) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }catch(e){ return {}; } }
function pickVals(src, spec, base){
  const o = Object.assign({}, base);
  for(const k of Object.keys(spec)){
    const [t, a, b] = spec[k], v = src[k];
    if(t === 's'){ if(typeof v === 'string' && v.length <= a) o[k] = v; }
    else if(t === 'n'){ if(typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b) o[k] = Math.trunc(v); }
    else if(t === 'e'){ if(a.includes(v)) o[k] = v; }
  }
  return o;
}
function lsEnum(k, ok, d){ const v = lsGet(k, d); return ok.includes(v) ? v : d; }
function lsGet(k, d){ try{ const v = localStorage.getItem(k); return v === null ? d : v; }catch(e){ return d; } }
function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} if(SYNC.on){ clearTimeout(SYNC.pt); SYNC.pt = setTimeout(() => syncPush({prefs: prefsNow()}), 600); } }
const key = (w, n) => `${w}|${n}`;

/* ------------------------------------------------------------ 데이터 */
const D = {meta:null, worlds:{}, hist:{}, moves:null, local:null, gen:'', sortCache:{}, quick:null};
const CRC = (() => { const t = new Uint32Array(256); for(let i=0;i<256;i++){ let c=i; for(let k=0;k<8;k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i]=c>>>0; } return t; })();
function crc32(str){ const b = new TextEncoder().encode(str); let c = 0xFFFFFFFF; for(const x of b) c = CRC[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/* ------------------------------------------------------------ 데이터 잠금 (v1.4.0)
   웹에 올린 데이터는 seal.py 로 암호화돼 있음 (data/key.json 이 있으면). 입장 화면(index.html)에서 비밀번호로 꺼낸
   데이터 키를 sessionStorage(또는 '로그인 유지' 때 localStorage)의 l9key 에 두고 여기서 파일을 풂.
   내 PC 프로그램 데이터는 암호화하지 않음 (key.json 없음). */
const SEAL = {on: false, key: null, kid: ''};
const SEAL_MAGIC = [76, 57, 69, 49];   // "L9E1"
function sealStored(){
  for(const st of [sessionStorage, localStorage]){
    try{ const v = JSON.parse(st.getItem('l9key') || 'null'); if(v && typeof v.k === 'string' && typeof v.kid === 'string') return v; }catch(e){}
  }
  return null;
}
function sealForget(){ for(const st of [sessionStorage, localStorage]){ try{ st.removeItem('l9key'); }catch(e){} } }
function sealGate(){ location.replace('index.html' + (/^#[a-z]{1,12}$/.test(location.hash) ? location.hash : '')); }
function b64bytes(s){ const b = atob(s), u = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
async function sealInit(){
  let kj = null;
  try{ const r = await fetch('data/key.json?t=' + Date.now(), {cache: 'no-store'}); if(r.ok) kj = await r.json(); }catch(e){}
  if(!kj || typeof kj.kid !== 'string'){ SEAL.on = false; return true; }   // 잠기지 않은 데이터 (내 PC 등)
  SEAL.on = true; SEAL.kid = kj.kid;
  const v = sealStored();
  if(!v || v.kid !== kj.kid){ sealForget(); sealGate(); return false; }   // 비밀번호가 바뀌었거나 입장 전
  try{ SEAL.key = await crypto.subtle.importKey('raw', b64bytes(v.k), 'AES-GCM', false, ['decrypt']); }
  catch(e){ sealForget(); sealGate(); return false; }
  return true;
}
async function readData(r){
  const u = new Uint8Array(await r.arrayBuffer());
  if(u.length > 17 && SEAL_MAGIC.every((x, i) => u[i] === x)){
    if(!SEAL.key){ sealGate(); throw new Error('잠긴 데이터입니다'); }
    let plain;
    try{ plain = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: u.slice(5, 17), additionalData: new Uint8Array(SEAL_MAGIC)}, SEAL.key, u.slice(17))); }
    catch(e){ sealForget(); sealGate(); throw new Error('데이터를 풀지 못했습니다'); }
    if(u[4] & 1) plain = new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return JSON.parse(new TextDecoder().decode(plain));
  }
  return JSON.parse(new TextDecoder().decode(u));
}
async function getJSON(path){
  const r = await fetch(path + '?t=' + encodeURIComponent(D.gen || Date.now()), {cache:'no-cache'});
  if(!r.ok) throw new Error('데이터를 불러오지 못했습니다 (' + path + ' ' + r.status + ')');
  return readData(r);
}
async function loadMeta(){
  let m = null;
  try{ const r = await fetch('data/meta.json?t=' + Date.now(), {cache:'no-store'}); if(r.ok) m = await readData(r); }catch(e){}
  if(!m){ D.meta = null; return null; }
  if(!D.meta || m.generated !== D.meta.generated){ D.worlds = {}; D.hist = {}; D.moves = null; D.sortCache = {}; D.gev = null; D.chg = null; D.stl = null; }
  D.meta = m; D.gen = m.generated;
  return m;
}
function world(wc){
  wc = Number(wc);
  if(!D.worlds[wc]) D.worlds[wc] = getJSON(`data/chars/${wc}.json`).then(j => {
    j.byName = new Map();
    for(const r of j.rows){ r[C.w] = wc; j.byName.set(r[C.n], r); }
    return j;
  }).catch(e => { delete D.worlds[wc]; throw e; });
  return D.worlds[wc];
}
// 수집 기준 (crawler.py 의 WORLD_RULES 와 같게 유지)
const WORLD_GROUPS = {'구월드': ['울란', '디엔', '린드리스'], '신월드': ['가르바나', '디나페리', '하칸']};
const GROUP_RULE = {'구월드': '전투력 17만 이상', '신월드': '서버별 전투력 상위 500위'};
function ruleTxt(g){ return GROUP_RULE[g]; }
function critText(){ return (D.meta?.worlds || []).some(w => w.rule) ? `구월드 ${ruleTxt('구월드')} · 신월드 ${ruleTxt('신월드').replace('서버별 전투력 ', '서버별 ')} 기준` : '서버별 전투력 1,000위 안 캐릭터 기준'; }
const CRIT_SHORT = () => (D.meta?.worlds || []).some(w => w.rule) ? '수집 기준' : '서버 전투력 1,000위';
const readyWorlds = () => (D.meta?.worlds || []).filter(w => w.ready !== false && w.count > 0);
async function allWorlds(){ return Promise.all(readyWorlds().map(w => world(w.code))); }
async function loadQuick(){
  if(!D.local){ D.quick = null; return null; }
  try{ const r = await fetch('data/quick.json?t=' + Date.now(), {cache:'no-store'}); D.quick = r.ok ? await readData(r) : null; }catch(e){ D.quick = null; }
  return D.quick;
}
function histShard(i){
  if(!D.hist[i]) D.hist[i] = getJSON(`data/hist/${pad2(i)}.json`).catch(() => ({}));
  return D.hist[i];
}
async function histOf(k){ if(!D.meta) return null; const sh = await histShard(crc32(k) % (D.meta.shards || 64)); return sh[k] || null; }
async function moves(){ if(!D.moves) D.moves = getJSON('data/moves.json').then(trLegalMoves).catch(() => []); return D.moves; }
// v1.3.0: 수집기가 이전 기간 확인을 하기 전(2026-11-17 전)에 만든 연결 중 이전 기간 밖에 월드 · 서버가 바뀐 것은 따라가지 않음
function trLegalMoves(l){
  if(!Array.isArray(l)) return [];
  const W = trWins(null), since = dayNum('2026-11-17');
  return l.filter(m => {
    if(!m || m.d >= since || !['확실', '유력'].includes(m.lv) || !m.from || !m.to) return true;
    const fw = m.from[0], tw = m.to[0], fs = (m.fs || [0])[0], ts = (m.ts || [0])[0];
    if(fw !== tw) return !!trWinOf(W, 2, m.d - TR_GRACE, m.d, wName(fw), wName(tw));
    if(fs && ts && fs !== ts) return !!trWinOf(W, 3, m.d - TR_GRACE, m.d, wName(fw));
    return true;
  });
}

const wName = wc => (D.meta?.worlds || []).find(w => w.code === Number(wc))?.name || (D.wlist || []).find(w => w[0] === Number(wc))?.[1] || String(wc);
const jobName = j => typeof j === 'string' ? j : ((D.meta?.jobs || [])[j] ?? '--');
const mcode = i => typeof i === 'string' ? i : (i == null || i < 0) ? null : (D.meta?.mcodes || [])[i] || null;
function masteryList(){
  const extra = (D.meta?.mcodes || []).filter(c => !DEFAULT_MASTERIES.some(x => x[0] === c));
  return DEFAULT_MASTERIES.concat(extra.map(c => [c, D.meta?.mnames?.[c] || c.replace('Mastery_', '')]));
}
const mname = c => c ? ((DEFAULT_MASTERIES.find(x => x[0] === c) || masteryList().find(x => x[0] === c) || [0, c.replace('Mastery_', '')])[1]) : '--';
function dayStr(n){ const e = new Date((D.meta?.epoch || '2024-01-01') + 'T00:00:00Z'); e.setUTCDate(e.getUTCDate() + n); return e.toISOString().slice(0, 10); }
function todayKST(){ return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
function serverLabel(s){ return s ? `${pad2(s)}서버` : ''; }

/* ------------------------------------------------------------ 공통 화면 도구 */
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3400); }
// v1.9.35 방금 띄운 알림 끝에 버튼 하나 (되돌리기 등) — 8초
function toastAct(label, act){ const t = $('#toast'); if(!t.classList.contains('on')) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'btchip tact'; b.dataset.act = act; b.textContent = label; t.appendChild(b); clearTimeout(t._h); t._h = setTimeout(() => { t.classList.remove('on'); b.remove(); }, 8000); }
// 줄바꿈 정리: ' · ' 구분점이 줄 맨 앞에 오지 않도록 앞 칸을 붙는 공백으로
const NB = h => String(h).replace(/ · /g, '\u00a0· ');
function showDlg(title, html, buttons, plain){
  $('#rTitle').innerHTML = title;
  $('#rLines').className = plain ? 'dlgbody' : 'lines';
  $('#rLines').innerHTML = NB(html);
  const df = $('#dlgR .df');
  df.innerHTML = (buttons || []).map(b => `<button type="button" class="btn ${b.pri ? 'pri' : ''}" data-dlg="${esc(b.id)}">${esc(b.label)}</button>`).join('') + '<button class="btn" value="ok">닫기</button>';
  df.onclick = e => { const b = e.target.closest('[data-dlg]'); if(!b) return; const f = (buttons || []).find(x => x.id === b.dataset.dlg); $('#dlgR').close(); f && f.run(); };
  $('#dlgR').showModal();
}
function showLines(title, lines){ showDlg(esc(title), (lines || []).map(l => '<div>' + esc(l) + '</div>').join('') || '<div>결과 없음</div>'); }
function delta(c, p, invert){
  if(c == null || p == null) return '';
  const d = c - p; if(!d) return '';
  const good = invert ? d < 0 : d > 0;
  return `<span class="d ${good ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d).toLocaleString('ko-KR')}</span>`;
}
function seg(act, cur, opts){ return `<div class="seg">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`; }
function row(lb, v, cls = ''){ return `<div class="row"><span class="lb">${lb}</span><span class="v ${cls}">${v}</span></div>`; }
function blank(title, msg){ return `<div class="blank fr">${NODES}<h2 class="g">${title}</h2><p>${msg}<span class="blink">_</span></p></div>`; }

/* 한글 단위 (조 · 억 · 만) */
function krNum(n){
  if(n == null || !isFinite(n)) return '--';
  const neg = n < 0; n = Math.round(Math.abs(n));
  if(n < 10000) return (neg ? '-' : '') + n.toLocaleString('ko-KR');
  const units = [[1e12, '조'], [1e8, '억'], [1e4, '만']];
  const parts = []; let rest = n;
  for(const [u, l] of units){ const q = Math.floor(rest / u); if(q){ parts.push(q.toLocaleString('ko-KR') + l); rest -= q * u; } }
  if(rest && n < 1e6) parts.push(rest.toLocaleString('ko-KR'));
  return (neg ? '-' : '') + parts.slice(0, 2).join(' ');
}
function krShort(n){
  if(n == null || !isFinite(n)) return '--';
  const a = Math.abs(n);
  if(a >= 1e12) return (n / 1e12).toFixed(a >= 1e13 ? 1 : 2).replace(/\.?0+$/, '') + '조';
  if(a >= 1e8) return (n / 1e8).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + '억';
  if(a >= 1e4) return (a >= 1e6 ? Math.round(n / 1e4).toLocaleString('ko-KR') : (n / 1e4).toFixed(1).replace(/\.0$/, '')) + '만';
  return Math.round(n).toLocaleString('ko-KR');
}

/* ------------------------------------------------------------ 그래프 */
function scope(pts){
  pts = pts.filter(p => p.v !== null && p.v !== undefined);
  if(!pts.length) return '<div class="nodata">기록 없음</div>';
  const W = 380, H = 128, L = 6, R = W - 6, T = 10, B = H - 22;
  const vs = pts.map(p => p.v); let lo = Math.min(...vs), hi = Math.max(...vs);
  const minR = Math.max(2, Math.abs(hi) * .01); if(hi - lo < minR){ const m = (hi + lo) / 2; hi = m + minR / 2; lo = m - minR / 2; }
  const n = pts.length;
  const xy = pts.map((p, i) => [L + (R - L) * (n > 1 ? i / (n - 1) : .5), T + (B - T) * (1 - (p.v - lo) / (hi - lo))]);
  let grid = '';
  for(let i = 0; i <= 12; i++){ const x = L + (R - L) * i / 12; grid += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${B}" stroke="rgba(var(--c),${i % 3 ? '.10' : '.22'})"/>`; }
  for(let i = 0; i <= 4; i++){ const y = T + (B - T) * i / 4; grid += `<line x1="${L}" x2="${R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(var(--c),${i === 2 ? '.28' : '.12'})"/>`; }
  const line = xy.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
  const dots = xy.map(([x, y], i) => `<rect x="${(x - 1.6).toFixed(1)}" y="${(y - 1.6).toFixed(1)}" width="3.2" height="3.2" fill="#fff"><title>${esc(pts[i].d)} · ${nf(pts[i].v)}</title></rect>`).join('');
  const [lx, ly] = xy[n - 1];
  return `<svg class="osc" viewBox="0 0 ${W} ${H}" role="img">
    <rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="rgba(var(--c),.03)" stroke="rgba(var(--c),.35)"/>${grid}
    <polyline class="trace" points="${line}" fill="none" stroke="rgba(var(--c),1)" stroke-width="2.2" stroke-linejoin="round"/>
    <polyline points="${line}" fill="none" stroke="#fff" stroke-width=".9" stroke-linejoin="round" opacity=".9"/>${dots}
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5" fill="none" stroke="#fff" opacity=".8"/>
    <text x="${L}" y="${H - 5}" class="ax">${esc(pts[0].d.slice(5))}</text>
    <text x="${R}" y="${H - 5}" class="ax" text-anchor="end">${esc(pts[n - 1].d.slice(5))}</text>
    <text x="${(L + R) / 2}" y="${H - 5}" class="ax" text-anchor="middle">${n}일</text></svg>`;
}
function readout(vals, invert){
  const v = vals.filter(x => x !== null && x !== undefined); if(!v.length) return '';
  const last = v[v.length - 1], w = v.length > 7 ? v[v.length - 8] : v[0];
  const d7 = last - w, good = invert ? d7 < 0 : d7 > 0;
  return `<div class="readout"><span>최저 <b>${nf(Math.min(...v))}</b></span><span>최고 <b>${nf(Math.max(...v))}</b></span><span>7일 <b class="${d7 ? (good ? 'up' : 'dn') : ''}">${d7 > 0 ? '+' : ''}${nf(d7)}</b></span></div>`;
}
/* 세로 막대 분포도 */
function vhist(bins, fmtLabel, unit, color){
  if(!bins.length) return '<div class="nodata">데이터 없음</div>';
  const W = 560, H = 210, L = 56, R = W - 8, T = 10, B = H - 34;
  const mx = Math.max(...bins.map(b => b.c), 1);
  const bw = (R - L) / bins.length;
  let g = '';
  for(let i = 0; i <= 4; i++){ const y = T + (B - T) * i / 4; g += `<line x1="${L}" x2="${R}" y1="${y}" y2="${y}" stroke="rgba(var(--c),.12)"/><text x="${L - 6}" y="${y + 4}" class="ax" text-anchor="end">${nf(Math.round(mx * (1 - i / 4)))}</text>`; }
  const step = Math.ceil(bins.length / 8);
  const bars = bins.map((b, i) => {
    const h = (B - T) * b.c / mx, x = L + i * bw + 1;
    const lab = i % step === 0 ? `<text x="${(x + bw / 2 - 1).toFixed(1)}" y="${B + 15}" class="ax" text-anchor="middle">${esc(fmtLabel(b.lo))}</text>` : '';
    return `<rect class="hbr" ${color ? `style="fill:${color}"` : ''} x="${x.toFixed(1)}" y="${(B - h).toFixed(1)}" width="${Math.max(bw - 2, 1).toFixed(1)}" height="${h.toFixed(1)}"><title>${esc(fmtLabel(b.lo))} ~ ${esc(fmtLabel(b.hi))}${unit || ''} · ${nf(b.c)}명</title></rect>${lab}`;
  }).join('');
  return `<svg class="osc hist" viewBox="0 0 ${W} ${H}" role="img"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="rgba(var(--c),.03)" stroke="rgba(var(--c),.35)"/>${g}${bars}</svg>`;
}
function niceStep(range, n){ const raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))); for(const m of [1, 2, 2.5, 5, 10]) if(m * p >= raw) return m * p; return 10 * p; }
function binsOf(vals, n){
  vals = vals.filter(v => v != null); if(!vals.length) return [];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const step = niceStep(hi - lo || 1, n);
  lo = Math.floor(lo / step) * step;
  const k = Math.max(1, Math.floor((hi - lo) / step) + 1);
  const bins = Array.from({length:k}, (_, i) => ({lo: lo + i * step, hi: lo + (i + 1) * step - 1, c: 0}));
  for(const v of vals) bins[Math.min(k - 1, Math.floor((v - lo) / step))].c++;
  return bins;
}
function hbars(rows, opt = {}){
  if(!rows.length) return '<div class="nodata">데이터 없음</div>';
  const mx = Math.max(...rows.map(r => r.c), 1), tot = rows.reduce((a, r) => a + r.c, 0);
  return (opt.head ? `<div class="hb hbh"><span></span><span></span><span class="c">${opt.head[0]}</span><span class="a">${opt.head[1] || ''}</span></div>` : '')
    + rows.map(r => `<div class="hb" title="${esc(r.nm)} · ${nf(r.c)}명 (${(r.c / tot * 100).toFixed(1)}%)"><span class="nm">${esc(r.nm)}</span><span class="tr"><b style="width:${(r.c / mx * 100).toFixed(1)}%${opt.color ? ';background:' + opt.color : ''}"></b></span><span class="c">${nf(r.c)}</span><span class="a">${r.a != null ? esc(r.a) : (r.c / tot * 100).toFixed(1) + '%'}</span></div>`).join('');
}
function spBands(sps){
  if(!sps.length) return [];
  const lo = Math.floor(Math.min(...sps) / 50) * 50, hi = Math.max(...sps);
  const out = [];
  for(let a = lo; a <= hi; a += 50) out.push({nm: `${a} ~ ${a + 49}`, c: sps.filter(v => v >= a && v < a + 50).length});
  return out.reverse();
}

/* ============================================================ 통합 레벨 추정 */
// 게임의 공식이 공개되지 않아, 실제 게임 화면 값(마스터리 11종 합계 → 통합 레벨)으로 맞춘 추정치.
// 기본 2개 기준점 + 사용자가 [마스터리 입력]에서 통합 레벨을 직접 넣을 때마다 기준점이 늘어 정확해짐.
const INTEG_AUTO = true;    // v1.2.0: 계산식 확인 (통합레벨 계산기와 같은 방식)
const INTEG_BASE = [{sum: 653, v: 113.1405}, {sum: 631, v: 104.4605}];
function integFit(){
  const pts = INTEG_BASE.concat((ST.calib || []).filter(p => p.sum > 11 && p.v > 0));
  const n = pts.length, mx = pts.reduce((a, p) => a + p.sum, 0) / n, my = pts.reduce((a, p) => a + p.v, 0) / n;
  const sxx = pts.reduce((a, p) => a + (p.sum - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p.sum - mx) * (p.v - my), 0);
  const a = sxx ? sxy / sxx : 0.3945;
  return {a, b: my - a * mx, n};
}
function integEstimate(sum){
  const f = integFit(), v = Math.max(1, f.a * sum + f.b);
  return {sum, v, l: Math.floor(v), p: (v - Math.floor(v)) * 100, n: f.n};
}

/* ============================================================ 내 캐릭터 */
function siteMasteries(rowv, date){
  const out = {};
  if(!rowv) return out;
  for(const [ci, li] of [[C.mc, C.ml], [C.m1c, C.m1l], [C.m2c, C.m2l]]){
    const c = mcode(rowv[ci]), l = rowv[li];
    if(c && l) if(!out[c] || l > out[c].level) out[c] = {level:l, date, source:'사이트'};
  }
  return out;
}
function mergeM(a, b){ // 더 최근 날짜 우선, 같은 날이면 높은 값
  const out = Object.assign({}, a);
  for(const [c, m] of Object.entries(b)){ const o = out[c]; if(!o || m.date > o.date || (m.date === o.date && m.level >= o.level)) out[c] = m; }
  return out;
}
async function followMoves(){
  // 닉네임 변경 · 월드 이전 자동 추적: 최신 목록에 없으면 이동 연결표를 따라감 (추적 캐릭터 + 01. 캐릭터)
  const list = ST.tracked.concat(ST.cur ? [ST.cur] : []);
  if(!D.meta || !list.length) return [];
  const mv = await moves(), notes = [];
  for(const t of list){
    if(!readyWorlds().some(w => w.code === t.w)) continue;
    const j = await world(t.w).catch(() => null);
    if(!j || j.byName.has(t.n) || D.quick?.rows?.[key(t.w, t.n)]) continue;
    let w = t.w, n = t.n, hops = 0, found = null;
    while(hops++ < 5){
      const m = mv.filter(x => x.from[0] === w && x.from[1] === n && (!x.lv || x.lv === '확실')).pop();
      if(!m) break;
      [w, n] = m.to; found = m;
    }
    if(found){
      const ok = key(t.w, t.n), nk = key(w, n);
      if(t !== ST.cur && ST.tracked.some(x => key(x.w, x.n) === nk)) continue;
      if(t !== ST.cur) notes.push(`${wName(t.w)} ${t.n} → ${wName(w)} ${n} (일치도 ${found.score}%)`);
      if(ST.mastery[ok]){ ST.mastery[nk] = ST.mastery[ok]; delete ST.mastery[ok]; }
      if(ST.integ[ok]){ ST.integ[nk] = ST.integ[ok]; delete ST.integ[ok]; }
      if(ST.cur && t !== ST.cur && ST.cur.w === t.w && ST.cur.n === t.n){ ST.cur.w = w; ST.cur.n = n; }
      t.w = w; t.n = n;
    }
  }
  saveStore(); saveSession();
  return notes;
}
// 유력 후보로 직접 바꾸기 (추적 · 메모 · 입력한 마스터리를 새 캐릭터로 옮김)
function applyMove(ow, on, w, n){
  ow = Number(ow); w = Number(w);
  const ok = key(ow, on), nk = key(w, n);
  const t = ST.tracked.find(x => x.w === ow && x.n === on);
  if(t && ST.tracked.some(x => key(x.w, x.n) === nk)) ST.tracked = ST.tracked.filter(x => x !== t);
  else if(t){ t.w = w; t.n = n; }
  if(ST.mastery[ok] && !ST.mastery[nk]){ ST.mastery[nk] = ST.mastery[ok]; delete ST.mastery[ok]; }
  if(ST.integ[ok] && !ST.integ[nk]){ ST.integ[nk] = ST.integ[ok]; delete ST.integ[ok]; }
  if(ST.cur && ST.cur.w === ow && ST.cur.n === on){ ST.cur = {w, n}; }
  if(TRSEL === ok){ TRSEL = nk; lsSet('l9trsel', nk); }
  saveStore(); saveSession();
}
async function buildCards(list){
  const out = [];
  for(const t of (list || ST.tracked)){
    const k = key(t.w, t.n);
    const wr = readyWorlds().some(w => w.code === t.w);
    const j = wr ? await world(t.w).catch(() => null) : null;
    let r = j ? j.byName.get(t.n) || null : null;
    const qr = D.quick?.rows?.[k];
    if(qr && (!r || (D.quick.date && D.quick.date > (j?.date || '')))){ r = qr.slice(); r[C.w] = t.w; }
    if(!r && D.local) r = (await rowOf(t.w, t.n))?.r || null;
    let h = D.meta ? await histOf(k) : null;
    const qh = D.quick?.hist?.[k];
    if(qh){
      if(!h) h = qh;
      else { const days = new Set(h.p.map(p => p[0])); h = Object.assign({}, h, {p: h.p.concat(qh.p.filter(p => !days.has(p[0]))).sort((a, b) => a[0] - b[0]), e: h.e.concat(qh.e)}); }
    }
    const series = (h?.p || []).map(p => ({d: dayStr(p[0]), bp: p[1], ach: p[2], ml: p[3], mr: p[4], sp: p[5], mc: mcode(p[6])}));
    let ms = {};
    for(const s of series) if(s.mc && s.ml) ms = mergeM(ms, {[s.mc]: {level: s.ml, date: s.d, source: '사이트'}});
    if(r) ms = mergeM(ms, siteMasteries(r, (D.quick?.rows?.[k] && D.quick.date) || D.meta?.date || todayKST()));
    const man = ST.mastery[k] || {};
    ms = mergeM(ms, Object.fromEntries(Object.entries(man).map(([c, m]) => [c, {level: m.l, date: m.d, source: '직접 입력'}])));
    const integs = (ST.integ[k] || []).slice().sort((a, b) => a.d < b.d ? -1 : 1);
    const ev = (h?.e || []).map(e => ({d: dayStr(e[0]), kind: e[1], before: e[2], after: e[3], score: e[4]}))
      .concat((t.ev || []).map(e => ({d: e.d, kind: e.kind, before: e.before, after: e.after, score: null, manual: true})))
      .sort((a, b) => a.d < b.d ? 1 : -1);
    const last = series[series.length - 1], prev = series.length > 1 ? series[series.length - 2] : null;
    const allM = INTEG_AUTO && masteryList().slice(0, 11).every(([code]) => ms[code]?.level);
    const est = allM ? (() => { const e = lvRange(masteryList().slice(0, 11).map(([code]) => ms[code].level), 3000); return e && {l: e.top[0], p: null, lo: e.min, hi: e.max, pr: e.top[1]}; })() : null;
    const mLast = allM ? masteryList().slice(0, 11).map(([code]) => ms[code].date).sort().pop() : null;
    const ri = await rnIndex().catch(() => null);
    const rnIn = ri ? (ri.byTo.get(k) || []) : [], rnOut = ri ? ri.byFrom.get(k) || null : null;
    out.push({t, k, r, h, series, last, prev, ms, integ: integs[integs.length - 1] || null, integs, ev, est, mLast, rnIn, rnOut});
  }
  return out;
}
let CARDS = [];
function mcell(c, code, name){
  const m = c.ms[code], r = c.r;
  const isEq = r ? [mcode(r[C.m1c]), mcode(r[C.m2c])].includes(code) : false;
  const isRep = r && mcode(r[C.mc]) === code;
  const old = m && (Date.parse(todayKST()) - Date.parse(m.date)) / 864e5 > 14;
  const cap = isEq ? '장착 중' : (m ? m.source : '미입력');
  return `<div role="button" tabindex="0" class="m ${isEq ? 'eq' : ''} ${m ? '' : 'none'} ${old ? 'old' : ''}" data-act="medit" data-k="${esc(c.k)}" data-code="${esc(code)}"
      title="${esc(name)} — ${m ? esc(m.date + ' · ' + m.source) + ' · 클릭해서 수정' : '클릭해서 레벨 입력'}">
    ${isRep ? '<span class="tag">대표</span>' : ''}
    <div class="mt">${esc(name)}</div><div class="mv">${m ? esc(m.level) : '--'}</div><div class="hint">+ 입력</div>
    <div class="md">${m ? esc(m.date.slice(5)) : '&nbsp;'}</div><div class="mc">${esc(cap)}</div></div>`;
}
function print(seed){
  let s = '';
  for(let i = 0; i < 9; i++){
    const rx = 8 + i * 6.5, ry = 12 + i * 8.2, gap = (seed * 7 + i * 13) % 40 + 10;
    s += `<ellipse cx="60" cy="62" rx="${rx}" ry="${ry}" fill="none" stroke="rgba(var(--c),.9)" stroke-width="1.6" stroke-dasharray="${40 + i * 9} ${gap}" transform="rotate(${(seed * 11 + i * 17) % 30 - 15} 60 62)"/>`;
  }
  return `<svg width="120" height="124" viewBox="0 0 120 124">${s}</svg>`;
}
function subject(c, idx, mode){
  const trk = mode === 'track', tracked = ST.tracked.some(t => key(t.w, t.n) === c.k);
  const r = c.r, L = c.last, P = c.prev, it = c.integ;
  const ok = !!r;
  const job = r ? jobName(r[C.j]) : (c.h ? jobName(c.h.j) : '직업 미확인');
  let h = `<section class="subj fr" id="card-${idx}">${NODES}
  <div class="bar">
    <span class="sid g"><em>${trk ? '추적 ' + pad2(idx + 1) : '캐릭터'}</em><b class="cname">${esc(c.t.n)}</b></span>
    <div class="acts">
      ${D.local ? `<button data-act="quick1" data-k="${esc(c.k)}">조회</button>` : ''}
      <button data-act="mastery" data-k="${esc(c.k)}">마스터리 입력</button>
      ${trk ? `<button data-act="edit" data-k="${esc(c.k)}">닉네임/월드</button>` : (tracked ? `<button data-act="gotrack" data-k="${esc(c.k)}">✓ 추적 중 · 추적에서 보기</button>` : `<button data-act="track" data-w="${c.t.w}" data-n="${esc(c.t.n)}">+ 추적 추가</button>`)}
      <button data-act="rankof" data-k="${esc(c.k)}">랭킹에서 보기</button>
      ${trk ? `<button data-act="del" data-k="${esc(c.k)}">추적 해제</button>` : ''}
    </div>
    <div class="dots" title="검색됨 · 일별 기록 · 통합 레벨"><i class="${ok ? 'on' : ''}"></i><i class="${c.series.length ? 'on' : ''}"></i><i class="${it ? 'on' : ''}"></i></div>
  </div>`;
  h += memoBox(c.k, 2);
  if((D.meta || D.quick) && !ok) h += `<div class="alert" data-miss="${esc(c.k)}">${esc(wName(c.t.w))}에서 검색되지 않습니다 — ${CRIT_SHORT()} 밖이거나 닉네임 변경·월드 이전 가능성 <span class="cands-msg"></span></div>`;
  const useEst = c.est && (!it || (c.mLast && c.mLast > it.d));
  const shown = useEst ? {l: c.est.l, p: c.est.p, d: c.mLast} : it;
  const pct = shown && shown.p != null && shown.p !== '' ? Number(shown.p) : null;
  const blocks = Array.from({length:20}, (_, i) => `<i class="${pct != null && i < Math.round(pct / 5) ? 'on' : ''}"></i>`).join('');
  const bp = r ? r[C.bp] : L?.bp;
  h += `<div class="dossier"><div class="scan">
    <div class="viz body"><img src="body.gif" alt=""><i class="brk a"></i><i class="brk b"></i><i class="brk c"></i><i class="brk e"></i><div class="job">${esc(job)}</div></div>
    <div class="big"><div class="lb">전투력</div><div class="v">${nf(bp)}${delta(L?.bp, P?.bp)}</div></div>
    <div class="big amb"><div class="lb">통합 레벨${useEst ? ' <span class="est">자동 계산 · 추정</span>' : ''}</div><div class="v">${shown ? shown.l : '--'}${pct != null ? `<small>${pct.toFixed(2)}%</small>` : ''}</div>
      <div class="blocks">${blocks}</div><div class="s">${useEst ? `마스터리 11종 레벨로 계산 · 경험치 % 모름 → ${c.est.lo === c.est.hi ? c.est.lo : c.est.lo + '~' + c.est.hi} 중 ${c.est.l} 가능성 ${Math.round(c.est.pr * 100)}%` : it ? esc(it.d) + ' 게임 화면 입력' : '마스터리 입력에서 기록하세요'}</div></div>
  </div>`;
  const lastOf = k => c.ev.find(x => x.kind === k);
  const pn = lastOf('닉네임 변경'), pg = lastOf('길드 변경');
  h += '<div class="rows">';
  h += row('닉네임', (pn ? `<span class="prevv">이전 ${esc(pn.before)}</span>` : '') + `<b class="cname">${esc(c.t.n)}</b>`);
  h += row('월드', esc(wName(c.t.w)) + ' ' + serverLabel(r ? r[C.s] : c.h?.s));
  h += row('직업', esc(job));
  h += row('길드', (pg ? `<span class="prevv">이전 ${esc(pg.before || '없음')}</span>` : '') + (r && r[C.g] && readyWorlds().length ? `<a class="glink" data-act="guildgo" data-w="${c.t.w}" data-s="${r[C.s]}" data-g="${esc(r[C.g])}" title="길드원 보기">${esc(r[C.g])}</a>` : esc(r ? (r[C.g] || '--') : (c.h?.g || '--'))));
  h += row('마스터리', r ? `${esc(mname(mcode(r[C.mc])))} <span class="dg" style="font-size:26px">${nf(r[C.ml])}</span>${delta(L?.ml, P?.ml)}` : '--');
  h += row('마스터리 랭크', r ? `#${nf(r[C.mr])}${delta(L?.mr, P?.mr, true)}` : '--', 'dg');
  h += row('전투력 순위', r ? `월드 <span class="dg rk-n">#${nf(r[C.bwr])}</span> · 서버 <span class="dg rk-n">#${nf(r[C.bsr])}</span>` : '--');
  h += row('전문화', r ? `${nf(r[C.sp])}${delta(L?.sp, P?.sp)}` : '--', 'dg');
  h += row('업적점수', r ? `${nf(r[C.ach])}${delta(L?.ach, P?.ach)}` : '--', 'dg');
  h += row('마지막 기록', L ? esc(L.d) : '----', 'dg');
  const hasData = D.meta || D.quick;
  h += row('상태', !hasData ? (D.local ? '[조회]를 누르세요' : '데이터 없음') : (ok ? '정상' : '검색 안됨'), !hasData ? '' : (ok ? 'ok' : 'bad'));
  h += '</div></div>';

  const ML = masteryList();
  const known = ML.filter(([code]) => c.ms[code]).length;
  h += `<div class="sec">마스터리 현황 <small>확인 ${known}/${ML.length} · 칸을 누르면 바로 입력 · 밝은 칸 = 장착 중</small></div><div class="mgrid">`;
  for(const [code, name] of ML) h += mcell(c, code, name);
  h += '</div>';

  const sr = c.series;
  h += '<div class="sec">일별 통계</div><div class="scopes">';
  for(const [t, k, inv] of [['전투력', 'bp', false], ['업적점수', 'ach', false], ['마스터리 레벨', 'ml', false], ['마스터리 랭크', 'mr', true], ['전문화', 'sp', false]]){
    const vals = sr.map(s => s[k]);
    const last = sr.length ? vals[vals.length - 1] : null, prev = sr.length > 1 ? vals[vals.length - 2] : null;
    h += `<div class="scope"><div class="sh"><span class="lb">${t}</span><span class="cv">${nf(last)}${delta(last, prev, inv)}</span></div>${scope(sr.map(s => ({d: s.d, v: s[k]})))}${readout(vals, inv)}</div>`;
  }
  if(c.integs.length){
    const vals = c.integs.map(s => Number(s.l)), last = vals[vals.length - 1], prev = vals.length > 1 ? vals[vals.length - 2] : null;
    h += `<div class="scope"><div class="sh"><span class="lb">통합 레벨</span><span class="cv" style="color:var(--amb)">${nf(last)}${delta(last, prev)}</span></div>${scope(c.integs.map(s => ({d: s.d, v: Number(s.l)})))}${readout(vals)}</div>`;
  }
  h += '</div>';
  if(sr.length){
    h += `<details><summary>표로 보기</summary><div class="tbl"><table><tr><th>기준일</th><th>전투력</th><th>업적점수</th><th>대표 마스터리</th><th>랭크</th><th>전문화</th></tr>`
      + sr.slice().reverse().map(s => `<tr><td>${esc(s.d)}</td><td class="num">${nf(s.bp)}</td><td class="num">${nf(s.ach)}</td><td>${esc(mname(s.mc))} ${nf(s.ml)}</td><td class="num">${nf(s.mr)}</td><td class="num">${nf(s.sp)}</td></tr>`).join('')
      + '</table></div></details>';
  }
  return h + charHistory(c) + '</section>';
}

/* 종합 현황 */
const PAL = ['#ffffff', '#ffd27a', '#7dffb0', '#ff8ad8', '#8ae8ff', '#ff9a6b', '#c3a6ff', '#f4ff7a'];
let OVK = 'bp';
const OVDEF = {bp:'전투력', ach:'업적점수', ml:'마스터리', sp:'전문화'};
function multi(k){
  // 가로 막대: 값이 큰 순 최대 20명 · 막대 = 현재 값, 밝은 끝부분 = 최근 7일 증가분
  const all = CARDS.filter(c => c.series.some(s => s[k] != null));
  if(!all.length) return '<div class="nodata">기록이 쌓이면 표시됩니다</div>';
  const pts = c => c.series.filter(s => s[k] != null);
  const rows = all.map((c, i) => { const v = pts(c), last = v[v.length - 1][k], old = (v.length > 7 ? v[v.length - 8] : v[0])[k]; return {c, last, old, ci: i}; })
    .sort((a, b) => b.last - a.last).slice(0, 20);
  const vals = rows.flatMap(r => [r.last, r.old]);
  const mx = Math.max(...vals), mn = Math.min(...vals);
  let lo = mn - (mx - mn) * .25 - Math.abs(mx) * .01; if(lo < 0 || mn <= 0) lo = 0;
  const pct = v => Math.max(1.5, (v - lo) / (mx - lo || 1) * 100);
  return `<div class="hbx">${rows.map((r, i) => { const d = r.last - r.old, up = d > 0;
      const base = pct(Math.min(r.old, r.last)), top = pct(r.last);
      return `<div class="hbx-r" title="${esc(r.c.t.n)} · 현재 ${nf(r.last)} · 7일 ${d >= 0 ? '+' : ''}${nf(d)}">
        <span class="no">${i + 1}</span><span class="nm">${esc(r.c.t.n)}</span>
        <span class="tr"><b class="base" style="width:${(up ? base : top).toFixed(1)}%"></b>${up ? `<b class="gain" style="left:${base.toFixed(1)}%;width:${(top - base).toFixed(1)}%"></b>` : ''}</span>
        <span class="v">${nf(r.last)}</span><span class="dd ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d ? (d > 0 ? '▲' : '▼') + Math.abs(d).toLocaleString('ko-KR') : '-'}</span></div>`; }).join('')}</div>
    <div class="legend"><span><i style="background:rgba(var(--c),.55)"></i>현재 값</span><span><i style="background:var(--up)"></i>최근 7일 증가분</span>
      <span class="sub">막대는 ${esc(krShort(lo))}부터 시작${all.length > rows.length ? ` · 상위 ${rows.length}명 표시 (전체 ${all.length}명)` : ''}</span></div>`;
}
function gains(){
  const rows = CARDS.filter(c => c.series.length).map(c => { const v = c.series.map(s => s.bp).filter(x => x != null); if(!v.length) return null;
    const last = v[v.length - 1], w = v.length > 7 ? v[v.length - 8] : v[0]; return {n: c.t.n, g: last - w}; }).filter(Boolean).sort((a, b) => b.g - a.g);
  if(!rows.length) return '<div class="nodata">기록 없음</div>';
  const mx = Math.max(...rows.map(r => Math.abs(r.g)), 1);
  return `<div class="bars bars2" style="--rows:${Math.ceil(rows.length / 2)}">` + rows.map(r => `<div class="bar-r"><span class="nm">${esc(r.n)}</span><span class="tr"><b class="${r.g < 0 ? 'neg' : ''}" style="width:${(Math.abs(r.g) / mx * 100).toFixed(1)}%"></b></span><span class="vv ${r.g > 0 ? 'up' : (r.g < 0 ? 'dn' : '')}">${r.g > 0 ? '+' : ''}${nf(r.g)}</span></div>`).join('') + '</div>';
}
function board(){
  const cs = CARDS.filter(c => c.r).slice().sort((a, b) => (b.r[C.bp] || 0) - (a.r[C.bp] || 0));
  if(!cs.length) return '<div class="nodata">기록 없음</div>';
  return '<div class="tbl" style="margin-top:0"><table class="lb-t"><tr><th>순위</th><th style="text-align:left">캐릭터</th><th>전투력</th><th>마스터리</th><th>전문화</th><th>통합 레벨</th></tr>'
    + cs.map((c, i) => `<tr><td class="rk2 num">${i + 1}</td><td>${esc(c.t.n)}<div style="font-size:11px;color:var(--dim)">${esc(wName(c.t.w))} ${serverLabel(c.r[C.s])}</div></td><td class="num">${nf(c.r[C.bp])}${delta(c.last?.bp, c.prev?.bp)}</td><td style="text-align:center">${esc(mname(mcode(c.r[C.mc])))} <span class="dg" style="font-size:19px">${nf(c.r[C.ml])}</span></td><td class="num">${nf(c.r[C.sp])}${delta(c.last?.sp, c.prev?.sp)}</td><td class="num" style="color:var(--amb)">${c.integ ? c.integ.l : '--'}</td></tr>`).join('')
    + '</table></div>';
}
function ulog(){
  const runs = (D.meta?.runs || []).slice().reverse().slice(0, 8);
  if(!runs.length) return `<div class="ulog">아직 수집 기록이 없습니다. 매일 ${pad2(AUTO_HOUR)}:00쯤 자동으로 수집합니다.</div>`;
  return '<div class="ulog">' + runs.map(u => `<div><span style="color:var(--dim)">${esc(u.at.slice(5, 16).replace('T', ' '))}</span><span class="md ${u.mode === '자동' ? 'auto' : ''}">${esc(u.mode)}</span>기준 ${esc(u.date.slice(5))} · 캐릭터 <b class="up">${nf(u.ok)}</b>${u.fail ? ` · 실패 <b class="dn">${u.fail}</b>` : ''}${u.moves ? ` · 이동 ${u.moves}` : ''}</div>`).join('') + '</div>';
}
function overview(){
  return `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">종합 현황</span>
      <span style="margin-left:auto;font-size:12px;color:var(--dim)">데이터 기준일 ${esc(D.meta?.date || '----')} · 매일 ${pad2(AUTO_HOUR)}:05쯤 자동 수집 · 새벽 05:00 재확인</span></div>
    <div class="ovgrid">
      <div style="grid-column:1/-1;border-right:0"><div class="ovh"><span class="t">최근 7일 전투력 증가</span></div>${gains()}</div>
      <div style="grid-column:1/-1;border-right:0"><div class="ovh"><span class="t">수집 기록</span></div>${ulog()}</div>
      <div style="grid-column:1/-1;border-right:0;border-bottom:0"><div class="ovh"><span class="t">전투력 순위</span></div>${board()}</div>
    </div></section>`;
}
/* ============================================================ 닉네임 · 변경 이력 정리 (v1.8.2)
   rn 줄을 '예전 캐릭터(월드 + 예전 닉네임)' 단위로 묶음: 확실이 있으면 확실 하나만, 없으면 유력 후보들(점수순, 같은 후보 하나로) */
function rnGroups(rn){
  const m = new Map();
  for(const x of rn || []){
    const k = x[2] + '|' + x[4];
    let g = m.get(k);
    if(!g) m.set(k, g = {k, fw: x[2], fs: x[3], fn: x[4], fg: x[5], d: x[0], sure: null, likely: []});
    g.d = Math.max(g.d, x[0]);
    if(x[1] === 0){ if(!g.sure || x[0] > g.sure[0]) g.sure = x; }
    else if(!g.likely.some(y => y[6] === x[6] && y[8] === x[8])) g.likely.push(x);
  }
  for(const g of m.values()){
    g.likely.sort((a, b) => (b[12] || 0) - (a[12] || 0) || b[0] - a[0]);
    if(g.sure) g.likely = g.likely.filter(y => !(y[6] === g.sure[6] && y[8] === g.sure[8]));
  }
  return [...m.values()];
}
let RNG = null, RNG_SRC = null;
async function rnIndex(){
  const ch = await changes();
  if(!ch?.rn) return null;
  if(RNG_SRC !== ch.rn){
    const groups = rnGroups(ch.rn), byTo = new Map(), byFrom = new Map();
    for(const g of groups){
      byFrom.set(g.k, g);
      for(const x of g.sure ? [g.sure] : g.likely){
        const now = rnNow(x); if(!now) continue;
        const tk = now.w + '|' + now.n;
        (byTo.get(tk) || byTo.set(tk, []).get(tk)).push({g, x, sure: x[1] === 0});
      }
    }
    RNG = {groups, byTo, byFrom}; RNG_SRC = ch.rn;
  }
  return RNG;
}
function rnTarget(x){ const now = rnNow(x); return now ? `<a class="nmlink" data-act="char" data-w="${now.w}" data-n="${esc(now.n)}"><b>${esc(now.n)}</b></a>` : `<b>${esc(x[8])}</b> <small class="sub">(지금 안 보임)</small>`; }
function rnPlace(w, s, g){ return `${esc(wName(w))}${s ? ' ' + serverLabel(s) : ''}${g ? ' · ' + esc(g) : ''}`; }
// 캐릭터 화면: 변경 이력 (닉네임 흐름 · 이동 · 길드 · 직업)
function charHistory(c){
  const ev = c.ev || [];
  const names = ev.filter(x => x.kind === '닉네임 변경').slice().reverse();          // 오래된 → 최근
  // 오래돼 캐릭터 기록에서 밀려난 '확실' 닉네임 변경도 닉네임 이력(rn)에서 되살림
  for(const r of c.rnIn || []) if(r.sure && !names.some(n => n.before === r.g.fn && n.after === r.x[8]))
    names.push({d: dayStr(r.x[0]), kind: '닉네임 변경', before: r.g.fn, after: r.x[8], score: r.x[12] || null});
  names.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  for(let i = names.length - 1; i > 0; i--) if(names[i].before === names[i - 1].before && names[i].after === names[i - 1].after) names.splice(i, 1);
  const moves = ev.filter(x => x.kind === '월드 이전' || x.kind === '서버 변경');
  const guilds = ev.filter(x => x.kind === '길드 변경');
  const jobs = ev.filter(x => x.kind === '직업 변경');
  const etc = ev.filter(x => !['닉네임 변경', '월드 이전', '서버 변경', '길드 변경', '직업 변경'].includes(x.kind));
  const inL = (c.rnIn || []).filter(r => !r.sure && !names.some(n => n.before === r.g.fn));
  const outL = c.rnOut;
  const curG = c.r ? (c.r[C.g] || '') : (c.h?.g || '');
  const dd = d => `<span class="hd" title="${esc(d)}">${esc(String(d).slice(5))}</span>`;
  const sc = x => x.manual ? '<span class="hn">직접 변경</span>' : x.score ? `<span class="hn">일치 ${esc(x.score)}%</span>` : '';
  // 닉네임 흐름: 첫 이름 → … → 지금 이름
  const chain = names.length ? [`<li class="nfirst"><b class="old">${esc(names[0].before)}</b><span class="sub">처음 기록된 이름</span></li>`]
      .concat(names.map(x => `<li>${dd(x.d)}<span class="arrow">→</span><b>${esc(x.after)}</b><span class="cfb c1">확실</span>${sc(x)}</li>`)) : [];
  const nameBlock = `<div class="hblk"><div class="hbh">닉네임 <b>${names.length}</b>회 변경 <small>지금 <b>${esc(c.t.n)}</b></small></div>
      ${chain.length ? `<ol class="nchain">${chain.join('')}</ol>` : '<div class="empty">기록된 닉네임 변경 없음</div>'}
      ${inL.length ? `<div class="hsub">예전 이름 후보 <span class="cfb c2">유력</span> <small>같은 캐릭터일 가능성이 높지만 확정 못 한 것</small></div>
        <ul class="hl">${inL.slice(0, 5).map(r => `<li>${dd(dayStr(r.x[0]))}<b class="old">${esc(r.g.fn)}</b> <small>${rnPlace(r.g.fw, r.g.fs, r.g.fg)}</small><span class="hn">${r.x[12] ? `일치 ${esc(r.x[12])}%` : ''}${r.g.likely.length > 1 ? ` · 후보 ${r.g.likely.length}명 중` : ''}</span></li>`).join('')}</ul>` : ''}
    </div>`;
  const list = (rows, f) => rows.length ? `<ul class="hl">${rows.map(f).join('')}</ul>` : '<div class="empty">없음</div>';
  const moveBlock = `<div class="hblk"><div class="hbh">월드 · 서버 이동 <b>${moves.length}</b>회</div>${list(moves, x => `<li>${dd(x.d)}<span class="kt k-${esc(x.kind.split(' ')[0])}">${esc(x.kind)}</span><span class="old">${esc(x.before)}</span><span class="arrow">→</span><b>${esc(x.after)}</b>${sc(x)}</li>`)}</div>`;
  const guildBlock = `<div class="hblk"><div class="hbh">길드 <b>${guilds.length}</b>회 변경 <small>지금 <b>${esc(curG || '없음')}</b></small></div>${list(guilds, x => `<li>${dd(x.d)}<span class="old">${esc(x.before || '없음')}</span><span class="arrow">→</span><b>${esc(x.after || '없음')}</b></li>`)}</div>`;
  const outBlock = outL && (outL.sure || outL.likely.length) ? `<div class="hblk hwarn"><div class="hbh">이 이름의 다음 행방</div>
      ${outL.sure ? `<div class="hl1">${dd(dayStr(outL.sure[0]))} → ${rnTarget(outL.sure)} <small>${rnPlace(outL.sure[6], outL.sure[7], outL.sure[9])}</small> <span class="cfb c1">확실</span></div>`
        : `<div class="hl1">후보 ${outL.likely.length}명 <span class="cfb c2">유력</span></div><ul class="hl">${outL.likely.slice(0, 3).map(x => `<li>${dd(dayStr(x[0]))}→ ${rnTarget(x)} <small>${rnPlace(x[6], x[7], x[9])}</small>${x[12] ? `<span class="hn">일치 ${esc(x[12])}%</span>` : ''}</li>`).join('')}</ul>`}</div>` : '';
  const jobBlock = jobs.length ? `<details class="hjob"><summary>직업 변경 ${jobs.length}회 <small>(직업은 언제든 바꿀 수 있어 접어 둠 · 최근 ${esc(jobs[0].after || '')})</small></summary>
      <ul class="hl">${jobs.map(x => `<li>${dd(x.d)}<span class="old">${esc(x.before || '-')}</span><span class="arrow">→</span>${esc(x.after || '-')}</li>`).join('')}</ul></details>` : '';
  const etcBlock = etc.length ? `<ul class="hl">${etc.map(x => `<li>${dd(x.d)}<span class="kt">${esc(x.kind)}</span><span class="old">${esc(x.before || '')}</span><span class="arrow">→</span>${esc(x.after || '')}</li>`).join('')}</ul>` : '';
  const since = c.series[0]?.d || c.t.added || '';
  return `<div class="sec hsec">변경 이력 <small>매일 수집 때 자동 기록${since ? ` · 기록 시작 ${esc(since)}` : ''}</small></div>
    <div class="hwrap">${outBlock}${nameBlock}${moveBlock}${guildBlock}</div>${jobBlock || etcBlock ? `<div class="hwrap2">${jobBlock}${etcBlock}</div>` : ''}`;
}

const BACKUP_NOTE = `<div class="note fr" style="margin-top:14px">추적 · 메모 · 직접 입력한 마스터리는 <b>이 브라우저</b>에 저장됩니다. 다른 기기로 옮기거나 보관하려면
     <button class="mini-btn" data-act="backup">백업 저장</button> <button class="mini-btn" data-act="restore">백업 불러오기</button></div>`;
// 검색한 캐릭터·최근 본 캐릭터는 이번 접속(탭) 동안만 기억 — 새로 접속하면 첫 화면은 비어 있음
// (추적 · 메모 · 경험치 기록은 그대로 저장)
function saveSession(){ try{ sessionStorage.setItem('l9session', JSON.stringify({cur: ST.cur || null, recent: ST.recent || []})); }catch(e){} }
function loadSession(){
  const x = lsJson('l9session', sessionStorage);
  const one = c => c && typeof c === 'object' && Number.isInteger(c.w) && c.w >= 0 && c.w <= 999999 && typeof c.n === 'string' && c.n && c.n.length <= 40 ? {w: c.w, n: c.n} : null;
  ST.cur = one(x.cur); ST.recent = Array.isArray(x.recent) ? x.recent.slice(0, 8).map(one).filter(Boolean) : [];
}
function setCur(w, n){
  ST.cur = {w: Number(w), n};
  ST.recent = [{w: Number(w), n}].concat((ST.recent || []).filter(x => !(x.w === Number(w) && x.n === n))).slice(0, 8);
  saveSession();
}
async function pageMy(){
  await followMoves().then(n => n.length && showLines('닉네임 변경 · 월드 이전을 따라갔습니다', n));
  if(!ST.cur) return blank('캐릭터를 검색하세요', '상단의 [ 검색 ]에서 캐릭터를 찾으면 이곳에 정보가 표시됩니다 · 랭킹에서 캐릭터를 눌러도 됩니다') + BACKUP_NOTE;
  CARDS = await buildCards([ST.cur]);
  const rec = (ST.recent || []).filter(x => !(x.w === ST.cur.w && x.n === ST.cur.n));
  setTimeout(fillMissCands, 0);
  return `<div class="recent fr">${rec.length ? `<span class="lbl">최근 본 캐릭터</span>${rec.map(x => `<button class="chip" data-act="setcur" data-w="${Number(x.w)}" data-n="${esc(x.n)}"><b>${esc(x.n)}</b> <small>${esc(wName(x.w))}</small></button>`).join('')}` : '<span class="lbl">검색한 캐릭터 1명이 표시됩니다</span>'}
      <button class="btn myreset" data-act="my-reset" title="표시 중인 캐릭터와 최근 본 캐릭터를 지웁니다 (추적 · 메모는 그대로)">화면 초기화</button></div>`
    + subject(CARDS[0], 0, 'main') + BACKUP_NOTE;
}
let TRSEL = lsGet('l9trsel', ''); if(TRSEL.length > 100) TRSEL = '';
// 목록의 [해제] 버튼이 [모두 해제] 버튼 가운데에 오도록 맞춤 (화면 폭이 달라도)
function alignTrBar(){
  const bar = document.querySelector('.trbar'), tbl = document.querySelector('.trk');
  if(!bar || !tbl) return;
  // 버튼 3개를 가장 넓은 버튼 너비로 통일
  const bs = [...bar.querySelectorAll('.btn')]; bs.forEach(x => x.style.width = '');
  const Z = window.L9_ZOOM || 1;   // 화면 비율(fit.js) — 화면 좌표를 CSS 크기로 바꿀 때 나눔
  const w = Math.max(...bs.map(x => x.offsetWidth)); bs.forEach(x => x.style.width = Math.ceil(w) + 'px');
  // 목록의 [해제] 버튼을 [모두 해제] 가운데로
  const btn = bar.querySelector('[data-act=tr-delall]'), row = tbl.querySelector('[data-act=del]');
  if(!btn || !row) return;
  const cell = row.closest('td'), cur = parseFloat(getComputedStyle(cell).paddingRight) || 0;
  const b = btn.getBoundingClientRect(), r = row.getBoundingClientRect();
  const diff = ((r.left + r.right) / 2 - (b.left + b.right) / 2) / Z;
  if(Math.abs(diff) > .5) tbl.style.setProperty('--delpad', Math.max(0, cur + diff) + 'px');
}
window.addEventListener('resize', () => alignTrBar());
const TRF = pickVals(lsJson('l9trf'), {q: ['s', 100], g: ['s', 100], w: ['n', 0, 999999], sort: ['e', ['add', 'bp', 'ml', 'sp', 'name', 'guild']], page: ['n', 0, 100000], gq: ['s', 100], gsort: ['e', ['n', 'avg', 'max', 'name']]}, {q: '', g: '', w: 0, sort: 'add'});   // 추적 목록 찾기 · 필터
function saveTRF(){ lsSet('l9trf', JSON.stringify(TRF)); }
const TRVIEW = {keys: []};   // 지금 화면에 보이는 (필터 적용된) 추적 캐릭터
let TRTAB = lsEnum('l9trtab', ['list', 'guild', 'ov', 'detail'], 'list');
if(!['list', 'guild', 'ov', 'detail'].includes(TRTAB)) TRTAB = 'list';
function setTrTab(v){ TRTAB = v; lsSet('l9trtab', v); }
// 길드별: 추적 캐릭터를 길드로 묶어 보기
function trGuildTab(gl){
  const q = (TRF.gq || '').trim();
  const groups = new Map();
  for(const c of CARDS){ const g = trGuild(c) || '-'; if(!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
  let rows = [...groups].map(([g, l]) => {
    const bps = l.map(c => (c.r ? c.r[C.bp] : c.last?.bp) || 0), mls = l.map(c => (c.r ? c.r[C.ml] : c.last?.ml) || 0).filter(Boolean);
    const ws = [...new Set(l.map(c => wName(c.t.w) + (c.r ? ' ' + serverLabel(c.r[C.s]) : '')))];
    return {g, l: l.slice().sort((a, b) => ((b.r ? b.r[C.bp] : b.last?.bp) || 0) - ((a.r ? a.r[C.bp] : a.last?.bp) || 0)), n: l.length,
      avg: bps.length ? Math.round(bps.reduce((a, b) => a + b, 0) / bps.length) : 0, max: Math.max(0, ...bps), ml: mls.length ? Math.round(mls.reduce((a, b) => a + b, 0) / mls.length) : 0, ws};
  });
  if(q) rows = rows.filter(x => (x.g === '-' ? '길드 없음' : x.g).includes(q) || x.l.some(c => c.t.n.includes(q)));
  const by = {n: (a, b) => b.n - a.n || b.avg - a.avg, avg: (a, b) => b.avg - a.avg, max: (a, b) => b.max - a.max, name: (a, b) => (a.g === '-' ? '힣' : a.g).localeCompare(b.g === '-' ? '힣' : b.g, 'ko')}[TRF.gsort || 'n'];
  rows.sort(by);
  return `<section class="ov fr">${NODES}<div class="bar"><span class="sid g">길드별 추적 캐릭터</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">${rows.length}개 길드 · 길드를 누르면 그 길드원만 목록에서 보기</span></div>
    <div class="ctrls"><input class="q" data-in="tr-gq" value="${esc(TRF.gq || '')}" placeholder="길드명 · 캐릭터명 찾기">
      <span class="lbl">정렬</span>${seg('tr-gsort', TRF.gsort || 'n', [['n', '인원'], ['avg', '평균 전투력'], ['max', '최고 전투력'], ['name', '길드명']])}</div>
    ${rows.length ? `<div class="trgl">${rows.map(x => `<div class="trg">
      <div class="trgh" data-act="tr-gopen" data-g="${esc(x.g)}"><div><b>${x.g === '-' ? '길드 없음' : esc(x.g)}</b><div class="sub">${esc(x.ws.slice(0, 2).join(', '))}${x.ws.length > 2 ? ` 외 ${x.ws.length - 2}` : ''}</div></div>
        <div class="trgs"><span><small>인원</small><b>${x.n}</b></span><span><small>평균 전투력</small><b>${nf(x.avg)}</b></span><span><small>최고</small><b>${nf(x.max)}</b></span><span class="hide-s"><small>평균 마스터리</small><b>${nf(x.ml)}</b></span></div></div>
      <div class="trgm">${x.l.slice(0, 12).map(c => `<button class="chip" data-act="trsel" data-k="${esc(c.k)}"><b>${esc(c.t.n)}</b> <small>${nf((c.r ? c.r[C.bp] : c.last?.bp) || 0)}</small></button>`).join('')}${x.l.length > 12 ? `<button class="chip" data-act="tr-gopen" data-g="${esc(x.g)}">+ ${x.l.length - 12}명 더 (목록에서 보기)</button>` : ''}</div></div>`).join('')}</div>`
      : '<div class="empty" style="padding:14px 16px">찾는 길드가 없습니다</div>'}</section>`;
}
function trGuild(c){ return c.r ? (c.r[C.g] || '') : (c.h?.g || ''); }
function trFilter(cards){
  const q = TRF.q.trim().toLowerCase();
  let v = cards.filter(c => (!TRF.w || c.t.w === TRF.w)
    && (!TRF.g || (TRF.g === '-' ? !trGuild(c) : trGuild(c) === TRF.g))
    && (!q || c.t.n.toLowerCase().includes(q) || trGuild(c).toLowerCase().includes(q) || (c.t.memo || '').toLowerCase().includes(q)));
  const bp = c => (c.r ? c.r[C.bp] : c.last?.bp) || 0, ml = c => (c.r ? c.r[C.ml] : c.last?.ml) || 0, sp = c => (c.r ? c.r[C.sp] : c.last?.sp) || 0;
  const by = {bp: (a, b) => bp(b) - bp(a), ml: (a, b) => ml(b) - ml(a) || bp(b) - bp(a), sp: (a, b) => sp(b) - sp(a),
    name: (a, b) => a.t.n.localeCompare(b.t.n, 'ko'), guild: (a, b) => (trGuild(a) || '힣').localeCompare(trGuild(b) || '힣', 'ko') || bp(b) - bp(a)}[TRF.sort];
  return by ? v.slice().sort(by) : v;
}
const TRCHK = new Set();   // 추적 목록에서 선택한 캐릭터
async function pageTrack(){
  await followMoves().then(n => n.length && showLines('닉네임 변경 · 월드 이전을 따라갔습니다', n));
  if(!ST.tracked.length) return blank('추적 중인 캐릭터가 없습니다', '[ 검색 ] 또는 랭킹에서 캐릭터를 열고 [+ 추적 추가]를 누르세요') + BACKUP_NOTE;
  CARDS = await buildCards();
  // 이전 세탁 의심 대상(이전 후 캐릭터)인 추적 캐릭터 표시
  const ldTo = new Map(); for(const x of ((await changes().catch(() => null))?.launder || [])) if(x?.to) { const t = x.now || x.to, kk = key(t.w, t.n), o = ldTo.get(kk); if(!o || x.d > o.d) ldTo.set(kk, x); }
  let sel = CARDS.findIndex(c => c.k === TRSEL); if(sel < 0) sel = 0;
  const lastCh = c => c.ev.find(x => x.kind === '닉네임 변경' || x.kind === '길드 변경');
  for(const k of [...TRCHK]) if(!CARDS.some(c => c.k === k)) TRCHK.delete(k);
  const view = trFilter(CARDS); TRVIEW.keys = view.map(c => c.k);
  const allOn = view.length && view.every(c => TRCHK.has(c.k));
  const gm = new Map(); for(const c of CARDS){ const g = trGuild(c) || '-'; gm.set(g, (gm.get(g) || 0) + 1); }
  const gl = [...gm].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  if(TRF.g && !gm.has(TRF.g)) TRF.g = '';
  const wl = [...new Set(CARDS.map(c => c.t.w))];
  const filtered = view.length !== CARDS.length;
  // 소메뉴: 목록 · 길드별 · 종합 현황 · 상세 (한 화면에 다 펼치지 않음)
  const TP = 20, pages = Math.max(1, Math.ceil(view.length / TP));
  TRF.page = Math.min(Math.max(0, TRF.page || 0), pages - 1);
  const pv = view.slice(TRF.page * TP, TRF.page * TP + TP);
  const selC = CARDS[sel];
  const tabs = `<div class="trtabs fr">${[['list', '캐릭터 목록', CARDS.length + '명'], ['guild', '길드별', (gl.length) + '개'], ['ov', '종합 현황', ''], ['detail', '상세', selC ? selC.t.n : '']].map(([v, l, n]) =>
    `<button class="${TRTAB === v ? 'on' : ''}" data-act="tr-tab" data-v="${v}">${l}${n ? `<small>${esc(n)}</small>` : ''}</button>`).join('')}</div>`;
  const list = `<section class="ov fr">${NODES}<div class="bar"><span class="sid g">추적 캐릭터 관리</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">${filtered ? `${view.length} / ${CARDS.length}명` : `${CARDS.length}명`} · 줄을 누르면 상세 화면으로</span></div>
    <div class="ctrls trf"><input class="q" data-in="tr-q" value="${esc(TRF.q)}" placeholder="캐릭터명 · 길드명 · 메모 찾기">
      <span class="lbl">길드</span><select data-ch="tr-g"><option value="">전체 (${CARDS.length})</option>${gl.map(([g, n]) => `<option value="${esc(g)}" ${g === TRF.g ? 'selected' : ''}>${g === '-' ? '길드 없음' : esc(g)} (${n})</option>`).join('')}</select>
      ${wl.length > 1 ? `<span class="lbl">월드</span><select data-ch="tr-w"><option value="0">전체</option>${wl.map(w => `<option value="${w}" ${w === TRF.w ? 'selected' : ''}>${esc(wName(w))}</option>`).join('')}</select>` : ''}
      <span class="lbl">정렬</span><select data-ch="tr-sort">${[['add', '추가한 순'], ['bp', '전투력'], ['ml', '대표 마스터리'], ['sp', '전문화'], ['name', '캐릭터명'], ['guild', '길드명']].map(([v, l]) => `<option value="${v}" ${v === TRF.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${filtered || TRF.q || TRF.g || TRF.w ? '<button class="btn" data-act="tr-freset">필터 초기화</button>' : ''}</div>
    <div class="ctrls trbar"><span class="lbl">선택 <b class="hi">${TRCHK.size}</b> 명</span>
      <button class="btn" data-act="tr-delsel" ${TRCHK.size ? '' : 'disabled'}>선택 해제${TRCHK.size ? ` (${TRCHK.size}명)` : ''}</button>
      <button class="btn" data-act="tr-chknone" ${TRCHK.size ? '' : 'disabled'}>선택 취소</button>
      <span class="sp"></span>
      <button class="btn" data-act="tr-delall">모두 해제 (${CARDS.length}명)</button></div>
    <div class="tbl" style="margin:0;border:0"><table class="rk trk"><tr><th class="chk"><button class="cb ${allOn ? 'on' : ''}" data-act="tr-chkall" title="${filtered ? '보이는 캐릭터 모두 선택' : '모두 선택'}">${allOn ? '✓' : ''}</button></th><th>#</th><th class="l">캐릭터</th><th class="hide-s l">길드</th><th>대표 마스터리</th><th>전투력</th><th>전문화</th><th class="hide-s">직업</th><th class="l">최근 변경</th><th></th></tr>
    ${view.length ? '' : `<tr><td colspan="10" class="emptyrow">찾는 캐릭터가 없습니다 — 검색어나 길드 필터를 바꿔 보세요</td></tr>`}
    ${pv.map((c, i) => { const r = c.r, lc = lastCh(c);
      return `<tr class="rkrow ${c === CARDS[sel] ? 'mine' : ''} ${TRCHK.has(c.k) ? 'chk' : ''}" data-act="trsel" data-k="${esc(c.k)}"><td class="chk"><button class="cb ${TRCHK.has(c.k) ? 'on' : ''}" data-act="tr-chk" data-k="${esc(c.k)}" title="선택">${TRCHK.has(c.k) ? '✓' : ''}</button></td><td class="no">${TRF.page * TP + i + 1}</td>
        <td class="l"><div class="nm">${esc(c.t.n)}</div><div class="sub">${esc(wName(c.t.w))} ${r ? serverLabel(r[C.s]) : ''}</div>${ldTo.has(c.k) ? `<div class="trld">${ldBadge(ldTo.get(c.k).level, '이전 · 세탁 의심 ')}</div>` : ''}${c.t.memo ? `<div class="trmemo" title="${esc(c.t.memo)}">메모 · ${esc(c.t.memo.split('\n')[0])}</div>` : ''}</td>
        <td class="hide-s l">${esc(r ? (r[C.g] || '-') : '--')}</td>
        <td>${r ? `<span class="big" style="font-size:19px">${nf(r[C.ml])}</span><div class="sub">${esc(mname(mcode(r[C.mc])))}</div>` : '--'}</td>
        <td><span class="big" style="font-size:19px">${nf(r ? r[C.bp] : c.last?.bp)}</span>${delta(c.last?.bp, c.prev?.bp)}</td>
        <td><span class="big" style="font-size:19px">${nf(r ? r[C.sp] : c.last?.sp)}</span>${delta(c.last?.sp, c.prev?.sp)}</td>
        <td class="hide-s">${r ? esc(jobName(r[C.j])) : '--'}</td>
        <td class="l">${lc ? `<span class="kt k-${esc(lc.kind.split(' ')[0])}">${esc(lc.kind)}</span> <span class="sub" style="display:inline">${esc(lc.d.slice(5))}</span>` : '<span class="sub">없음</span>'}</td>
        <td><button class="mini-btn" data-act="del" data-k="${esc(c.k)}">해제</button></td></tr>`; }).join('')}
    </table></div>
    ${pages > 1 ? `<div class="pager"><button class="btn" data-act="tr-page" data-p="0" ${TRF.page ? '' : 'disabled'}>처음</button><button class="btn" data-act="tr-page" data-p="${TRF.page - 1}" ${TRF.page ? '' : 'disabled'}>이전</button>
      <span class="pi">${TRF.page + 1} / ${pages} 쪽 · ${TRF.page * TP + 1}~${Math.min(view.length, TRF.page * TP + TP)}번째</span>
      <button class="btn" data-act="tr-page" data-p="${TRF.page + 1}" ${TRF.page < pages - 1 ? '' : 'disabled'}>다음</button><button class="btn" data-act="tr-page" data-p="${pages - 1}" ${TRF.page < pages - 1 ? '' : 'disabled'}>끝</button></div>` : ''}
    </section>`;
  let body = '';
  if(TRTAB === 'guild') body = trGuildTab(gl);
  else if(TRTAB === 'ov') body = overview();
  else if(TRTAB === 'detail'){
    const dl = view.length ? view : CARDS, di = Math.max(0, dl.indexOf(selC));
    const nav = `<div class="trdnav fr"><button class="btn" data-act="tr-step" data-k="${esc(dl[(di - 1 + dl.length) % dl.length].k)}" ${dl.length > 1 ? '' : 'disabled'}>◀ 이전</button>
      <select data-ch="tr-pick">${dl.map(c => `<option value="${esc(c.k)}" ${c === selC ? 'selected' : ''}>${esc(c.t.n)} · ${esc(wName(c.t.w))}${trGuild(c) ? ' · ' + esc(trGuild(c)) : ''}</option>`).join('')}</select>
      <button class="btn" data-act="tr-step" data-k="${esc(dl[(di + 1) % dl.length].k)}" ${dl.length > 1 ? '' : 'disabled'}>다음 ▶</button>
      <span class="sub">${di + 1} / ${dl.length}${dl === view && filtered ? ' (필터 적용)' : ''}</span></div>`;
    body = nav + subject(selC, sel, 'track');
  }
  else body = list;
  setTimeout(fillMissCands, 0); if(TRTAB === 'list') setTimeout(alignTrBar, 0);
  return tabs + body + BACKUP_NOTE;
}
async function fillMissCands(){
  const els = document.querySelectorAll('[data-miss]'); if(!els.length || !readyWorlds().length) return;
  const ws = await allWorlds();
  els.forEach(el => {
    const [w, n] = el.dataset.miss.split('|');
    const c = [];
    for(const j of ws) for(const r of j.rows){ const nm = r[C.n];
      if((nm === n && r[C.w] !== Number(w)) || (nm.startsWith(n) && /^\d+$/.test(nm.slice(n.length)))) c.push(`${wName(r[C.w])} ${nm}`); }
    el.querySelector('.cands-msg').textContent = c.length ? ' · 후보: ' + c.slice(0, 5).join(', ') + ' — [닉네임/월드]로 바꿀 수 있습니다' : '';
  });
  const mv = await moves();
  els.forEach(el => {
    const [w, n] = el.dataset.miss.split('|');
    const l = mv.filter(m => m.lv === '유력' && m.from[0] === Number(w) && m.from[1] === n).slice(-3);
    if(!l.length) return;
    const box = document.createElement('div'); box.className = 'likely';
    box.innerHTML = NB(`<b class="cfb c2">유력</b> 월드 · 서버 이전 또는 닉네임 변경으로 보이는 캐릭터가 있습니다 (단정할 수 없어 자동으로 옮기지 않았습니다)`
      + l.map(m => `<div class="lk"><span><b>${esc(m.to[1])}</b> ${esc(wName(m.to[0]))} ${m.ts?.[0] ? serverLabel(m.ts[0]) : ''} · ${esc(m.ts?.[1] || '길드 없음')} · 일치도 ${m.score}%${m.n > 1 ? ` · 후보 ${m.n}명` : ''} · ${esc(dayStr(m.d).slice(5))}</span>
        <button class="mini-btn" data-act="mv-apply" data-ow="${w}" data-on="${esc(n)}" data-w="${m.to[0]}" data-n="${esc(m.to[1])}">이 캐릭터로 바꾸기</button></div>`).join(''));
    el.after(box);
  });
}

/* 마스터리 칸 바로 입력 */
function startMEdit(el){
  if(el.classList.contains('editing')) return;
  document.querySelectorAll('.m.editing').forEach(x => cancelMEdit(x));
  const c = CARDS.find(x => x.k === el.dataset.k), code = el.dataset.code, m = c.ms[code];
  el.classList.add('editing'); el._html = el.innerHTML;
  el.querySelector('.mv').innerHTML = `<input class="min" type="number" min="1" max="300" inputmode="numeric" value="${m ? esc(m.level) : ''}" aria-label="${esc(mname(code))} 레벨">`;
  el.querySelector('.md').textContent = 'Enter 저장';
  el.querySelector('.hint')?.remove();
  const inp = el.querySelector('.min');
  inp.focus(); inp.select();
  inp.addEventListener('keydown', e => {
    if(e.key === 'Enter'){ e.preventDefault(); saveMEdit(el, inp.value); }
    else if(e.key === 'Escape'){ e.preventDefault(); cancelMEdit(el); }
  });
  inp.addEventListener('blur', () => setTimeout(() => { if(el.classList.contains('editing')) saveMEdit(el, inp.value); }, 120));
  inp.addEventListener('click', e => e.stopPropagation());
}
function cancelMEdit(el){ if(!el.classList.contains('editing')) return; el.classList.remove('editing'); el.innerHTML = el._html; }
async function saveMEdit(el, val){
  const k = el.dataset.k, code = el.dataset.code, c = CARDS.find(x => x.k === k), m = c?.ms[code];
  val = String(val).trim();
  if(!val || !/^\d+$/.test(val) || Number(val) < 1 || (m && Number(val) === m.level)){ cancelMEdit(el); return; }
  el.classList.remove('editing');
  (ST.mastery[k] ||= {})[code] = {l: Number(val), d: todayKST()};
  saveStore();
  await render();
  document.querySelector(`.m[data-k="${CSS.escape(k)}"][data-code="${CSS.escape(code)}"]`)?.classList.add('flash');
  toast(`${k.split('|')[1]} · ${mname(code)} ${val} 저장했습니다`);
}

/* ============================================================ 범위 선택 (랭킹 · TOP 20 · 통계 공용) */
const SC = pickVals(lsJson('l9scope'), {scope: ['e', ['all', 'world', 'server']], w: ['n', 0, 999999], s: ['n', 0, 999999]}, {scope:'all', w:null, s:0});
function saveSC(){ lsSet('l9scope', JSON.stringify(SC)); }
function partialNote(){
  const m = D.meta; if(!m?.partial && !readyWorlds().some(w => w.stale)) return '';
  const rw = readyWorlds(), c = D.local?.crawl;
  const run = c?.running ? ` · 진행 ${nf(c.done)}/${nf(c.total)}` : '';
  const stale = rw.filter(w => w.stale).map(w => w.name);
  return `<div class="note">전체 수집 ${m.partial ? '진행 중' : '일부 실패'}: <b>${rw.filter(w => !w.stale).length}/${m.worlds.length}</b> 월드 완료${run}${stale.length ? ` · ${esc(stale.join(', '))}은(는) 이전 기준일 데이터` : ''} — 끝난 월드부터 바로 표시됩니다</div>`;
}
function scopeCtrls(){
  const ws = readyWorlds();
  if(SC.w == null || !ws.find(w => w.code === SC.w)) SC.w = ws[0]?.code;
  const sv = ws.find(w => w.code === SC.w)?.servers || [];
  if(!sv.includes(SC.s)) SC.s = sv[0] || 0;
  return `<span class="lbl">범위</span>${seg('sc-scope', SC.scope, [['all', '전체 월드'], ['world', '월드'], ['server', '서버']])}
    ${SC.scope !== 'all' ? `<select data-ch="sc-w">${ws.map(w => `<option value="${esc(w.code)}" ${w.code === SC.w ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select>` : ''}
    ${SC.scope === 'server' ? `<select data-ch="sc-s">${sv.map(s => `<option value="${s}" ${s === SC.s ? 'selected' : ''}>${serverLabel(s)}</option>`).join('')}</select>` : ''}`;
}
async function scopeRows(){
  if(SC.scope === 'all') return (await allWorlds()).flatMap(j => j.rows);
  const j = await world(SC.w);
  return SC.scope === 'server' ? j.rows.filter(r => r[C.s] === SC.s) : j.rows;
}
function scopeName(){ return SC.scope === 'all' ? '전체 월드' : wName(SC.w) + (SC.scope === 'server' ? ' ' + serverLabel(SC.s) : ''); }
const byBp = (a, b) => (b[C.bp] || 0) - (a[C.bp] || 0) || (b[C.ml] || 0) - (a[C.ml] || 0);
const byMl = (a, b) => (b[C.ml] || 0) - (a[C.ml] || 0) || (b[C.bp] || 0) - (a[C.bp] || 0);
async function sorted(by, job){
  const ck = [by, SC.scope, SC.w, SC.s, job].join('/');
  if(!D.sortCache[ck]){
    let rows = await scopeRows();
    if(job !== '' && job != null) rows = rows.filter(r => r[C.j] === Number(job));
    D.sortCache[ck] = rows.slice().sort(by === 'ml' ? byMl : byBp);
  }
  return D.sortCache[ck];
}
const isTracked = r => ST.tracked.some(t => t.w === r[C.w] && t.n === r[C.n]);

/* ============================================================ 랭킹 */
const RK = pickVals(lsJson('l9rank'), {by: ['e', ['ml', 'bp']], job: ['s', 40], q: ['s', 100], page: ['n', 0, 100000]}, {by:'ml', job:'', q:'', page:0});
const PAGE = 50;
async function pageRank(){
  if(!readyWorlds().length) return noData();
  const list = await sorted(RK.by, RK.job);
  const q = RK.q.trim();
  const view = q ? list.map((r, i) => [r, i]).filter(([r]) => r[C.n].includes(q) || (r[C.g] || '').includes(q)) : list.map((r, i) => [r, i]);
  const pages = Math.max(1, Math.ceil(view.length / PAGE));
  RK.page = Math.min(RK.page, pages - 1);
  const slice = view.slice(RK.page * PAGE, RK.page * PAGE + PAGE);
  const mine = list.map((r, i) => [r, i]).filter(([r]) => isTracked(r));
  const jobs = D.meta.jobs.map((j, i) => [i, j]).filter(([, j]) => j && j !== '-').sort((a, b) => a[1].localeCompare(b[1], 'ko'));
  let h = `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">랭킹 <em style="margin-left:10px">${esc(scopeName())}</em></span>
      <span style="margin-left:auto;font-size:12px;color:var(--dim)">기준일 ${esc(D.meta.date)} · ${nf(list.length)}명 · ${critText()}</span></div>
    ${partialNote()}<div class="ctrls"><span class="lbl">기준</span>${seg('rk-by', RK.by, [['ml', '대표 마스터리'], ['bp', '전투력']])}
      ${scopeCtrls()}
      <span class="lbl">직업</span><select data-ch="rk-job"><option value="">전체</option>${jobs.map(([i, j]) => `<option value="${i}" ${String(i) === String(RK.job) ? 'selected' : ''}>${esc(j)}</option>`).join('')}</select>
      <span class="sp"></span><input class="q" data-in="rk-q" value="${esc(RK.q)}" placeholder="닉네임 · 길드 찾기"></div>`;
  if(mine.length) h += `<div class="ctrls"><span class="lbl">추적 캐릭터</span><div class="chips">${mine.map(([r, i]) => `<button class="chip" data-act="rk-goto" data-i="${i}">${esc(r[C.n])}<b>${i + 1}위</b></button>`).join('')}</div></div>`;
  h += `<div class="tbl" style="margin:0;border:0"><table class="rk rkm"><tr><th>순위</th><th class="l">캐릭터</th><th class="hide-s">직업</th><th>대표 마스터리</th><th>전투력</th><th>전문화</th><th class="hide-s">업적점수</th><th class="hide-s l">길드</th><th></th></tr>`;
  h += slice.map(([r, i]) => rankRow(r, i)).join('') || `<tr><td colspan="9" class="emptyrow">찾는 캐릭터가 없습니다</td></tr>`;
  h += '</table></div>';
  h += `<div class="pager"><button class="btn" data-act="rk-page" data-p="0" ${RK.page ? '' : 'disabled'}>처음</button><button class="btn" data-act="rk-page" data-p="${RK.page - 1}" ${RK.page ? '' : 'disabled'}>이전</button>
    <span class="pi">${RK.page + 1} / ${pages} 쪽 · ${nf(view.length)}명</span>
    <button class="btn" data-act="rk-page" data-p="${RK.page + 1}" ${RK.page < pages - 1 ? '' : 'disabled'}>다음</button><button class="btn" data-act="rk-page" data-p="${pages - 1}" ${RK.page < pages - 1 ? '' : 'disabled'}>끝</button></div></section>`;
  return h;
}
function rankRow(r, i){
  const t = i < 3 ? 't' + (i + 1) : '';
  const main = RK.by === 'ml'
    ? `<td><span class="big">${nf(r[C.ml])}</span><div class="sub">${esc(mname(mcode(r[C.mc])))}</div></td><td><span class="dg" style="font-size:19px">${nf(r[C.bp])}</span></td>`
    : `<td><span class="dg" style="font-size:19px">${nf(r[C.ml])}</span><div class="sub">${esc(mname(mcode(r[C.mc])))}</div></td><td><span class="big">${nf(r[C.bp])}</span></td>`;
  return `<tr class="rkrow ${isTracked(r) ? 'mine' : ''}" data-act="char" data-w="${r[C.w]}" data-n="${esc(r[C.n])}" id="rk-${i}">
    <td class="no ${t}">${i + 1}</td><td class="l"><div class="nm">${esc(r[C.n])}</div><div class="sub">${esc(wName(r[C.w]))} ${serverLabel(r[C.s])}</div></td>
    <td class="hide-s">${esc(jobName(r[C.j]))}</td>${main}<td class="dg" style="font-size:18px">${nf(r[C.sp])}</td><td class="hide-s dg" style="font-size:18px">${nf(r[C.ach])}</td><td class="hide-s l">${esc(r[C.g] || '-')}</td>
    <td style="white-space:nowrap">      ${isTracked(r) ? '<span class="sub">추적 중</span>' : `<button class="mini-btn" data-act="track" data-w="${r[C.w]}" data-n="${esc(r[C.n])}">+ 추적</button>`}</td></tr>`;
}
async function rowOf(w, n){
  // 수집 데이터 → 바로 조회 기록 → (내 PC) 사이트 실시간 조회
  w = Number(w);
  if(readyWorlds().some(x => x.code === w)){ const j = await world(w).catch(() => null); const r = j?.byName.get(n); if(r) return {r, date: j.date || D.meta?.date}; }
  const q = D.quick?.rows?.[key(w, n)]; if(q){ const r = q.slice(); r[C.w] = w; return {r, date: D.quick.date}; }
  const lk = key(w, n);
  if(D.local){
    if(!(lk in (D.live ||= {}))){
      try{ const j = await localApi('api/char?world=' + w + '&name=' + encodeURIComponent(n)); D.live[lk] = j.row ? Object.assign(j.row.slice(), {[C.w]: w}) : null; D.liveDate = j.date; }
      catch(e){ return null; }
    }
    if(D.live[lk]) return {r: D.live[lk], date: D.liveDate || todayKST()};
  }
  return null;
}
function kv(k, v, cls = ''){ return `<div class="k">${k}</div><div class="v ${cls}">${v}</div>`; }
async function charDialog(w, n){
  w = Number(w);
  const got = await rowOf(w, n);
  if(!got){ toast(`${n}: 정보를 찾지 못했습니다`); return; }
  const r = got.r, tm = ST.tracked.find(t => t.w === w && t.n === n), tracked = !!tm;
  // 변경 이력 (닉네임 흐름 · 이동 · 길드 · 이전 이름 후보) — 캐릭터 화면과 같은 정리
  let hx = '';
  try{ const [c] = await buildCards([tm || {w, n, ev: []}]); if(c) hx = `<div class="dlghist">${charHistory(c)}</div>`; }catch(e){}
  const html = `<div class="kv">
      ${kv('월드', esc(wName(w)) + ' ' + serverLabel(r[C.s]))}${kv('직업', esc(jobName(r[C.j])))}${kv('길드', (r[C.g] ? `<a class="glink" data-act="guildgo" data-w="${w}" data-s="${r[C.s]}" data-g="${esc(r[C.g])}" title="길드원 보기">${esc(r[C.g])}</a>` : '--'))}
      ${kv('대표 마스터리', `${esc(mname(mcode(r[C.mc])))} <b class="dg">${nf(r[C.ml])}</b>`)}
      ${kv('장착 무기', `${esc(mname(mcode(r[C.m1c])))} ${nf(r[C.m1l])} · ${esc(mname(mcode(r[C.m2c])))} ${nf(r[C.m2l])}`)}
      ${kv('마스터리 랭크', '#' + nf(r[C.mr]), 'dg')}${kv('전투력', nf(r[C.bp]), 'dg')}
      ${kv('전투력 순위', `월드 <b class="dg">#${nf(r[C.bwr])}</b> · 서버 <b class="dg">#${nf(r[C.bsr])}</b>`)}
      ${kv('업적점수', nf(r[C.ach]), 'dg')}${kv('전문화', nf(r[C.sp]), 'dg')}</div>
    <div style="margin:14px 0 0">${memoBox(key(w, n), 3)}</div>${hx}`;
  showDlg(`<b class="cname">${esc(n)}</b> <small>${esc(got.date || '')} 기준</small>`, html, [
    {id:'main', label:'캐릭터에서 보기', run:() => { $('#dlgAdd').open && $('#dlgAdd').close(); setCur(w, n); if(route() !== 'my') location.hash = '#my'; else render(); }},
    tracked ? {id:'go', label:'추적에서 보기', pri:true, run:() => { TRSEL = key(w, n); lsSet('l9trsel', TRSEL); setTrTab('detail'); location.hash = '#track'; }}
            : {id:'add', label:'+ 추적 추가', pri:true, run:() => { $('#dlgAdd').open && $('#dlgAdd').close(); track(w, n); }}], true);
}
function track(w, n){
  w = Number(w);
  if(ST.tracked.some(t => t.w === w && t.n === n)){ toast('이미 추적 중입니다'); return; }
  if(ST.tracked.length >= LIM.tracked){ toast(`추적은 최대 ${LIM.tracked}명까지입니다`); return; }
  const mk = key(w, n), mo = (ST.memos || {})[mk];
  ST.tracked.push(Object.assign({w, n, added: todayKST(), ev: []}, mo ? {memo: mo} : {})); if(mo) delete ST.memos[mk]; saveStore();
  toast(`${n} 추적을 시작합니다 — [추적]에서 관리합니다`);
  if(D.local) quickRun([[w, n]], true); else render();
}
async function quickRun(chars, announce){
  try{
    const r = await localApi('api/quick', {chars, save_list: false});
    localApi('api/tracked', {chars: ST.tracked.map(t => [t.w, t.n])}).catch(() => {});
    await loadQuick();
    if(announce) toast(r.lines?.[0] || '조회했습니다');
    return r;
  }catch(e){ toast('조회 실패: ' + e.message); }
  finally{ await render(); }
}

/* ============================================================ 길드 */
// 길드는 월드 · 서버별로 따로 (같은 이름이라도 서버가 다르면 다른 길드)
const gkey = (w, s, g) => `${w}|${s}|${g}`;
const gLabel = g => `${wName(g.w)} ${serverLabel(g.s)}`;
async function guildIndex(){
  if(!D.sortCache.guilds){
    const idx = new Map();
    for(const j of await allWorlds()) for(const r of j.rows){
      if(!r[C.g]) continue;
      const k = gkey(r[C.w], r[C.s], r[C.g]);
      let g = idx.get(k); if(!g){ g = {k, w: r[C.w], s: r[C.s], g: r[C.g], rows: []}; idx.set(k, g); }
      g.rows.push(r);
    }
    for(const g of idx.values()){ g.rows.sort(byBp); g.avg = g.rows.reduce((a, r) => a + (r[C.bp] || 0), 0) / g.rows.length; }
    D.sortCache.guilds = idx;
  }
  return D.sortCache.guilds;
}
async function findGuilds(q, w, sv){
  const idx = await guildIndex(), out = [];
  for(const g of idx.values()) if((!w || g.w === w) && (!sv || g.s === sv) && g.g.includes(q)) out.push(g);
  return out.sort((a, b) => (b.g === q) - (a.g === q) || b.rows.length - a.rows.length || b.avg - a.avg);
}
// 길드 화면 상태는 이번 접속(탭) 동안만 기억
const GS = (() => { const x = pickVals(lsJson('l9guild', sessionStorage), {q: ['s', 100], sel: ['s', 200], per: ['e', [7, 30, 999]]}, {q: '', sel: null, per: 30}); if(x.sel && x.sel.split('|').length !== 3) x.sel = null; return x; })();
function saveGS(){ try{ sessionStorage.setItem('l9guild', JSON.stringify(GS)); }catch(e){} }
function openGuild(k){ GS.sel = k; saveGS(); if(route() !== 'guild') location.hash = '#guild'; else { render().then(() => $('#gdetail')?.scrollIntoView({block:'start'})); } }
async function gevents(){ if(!D.gev) D.gev = getJSON('data/gevents.json').catch(() => []); return D.gev; }
function nameHist(e){
  if(!e.names?.length) return '<span class="sub">-</span>';
  return e.names.map(x => `<div class="nh"><span class="old">${esc(x[1])}</span><span class="arrow">→</span><b>${esc(x[2])}</b> <span class="sub" style="display:inline">${esc(dayStr(x[0]).slice(5))}</span></div>`).join('');
}
function moveTable(list, kind){
  if(!list.length) return `<div class="empty" style="padding:12px 16px">${kind === 'in' ? '신규 가입' : '탈퇴'} 기록 없음</div>`;
  return `<div class="tbl" style="margin:0;border:0"><table class="rk gmv"><tr><th>날짜</th><th class="l">캐릭터 (현재 닉네임)</th><th>전투력</th><th>대표 마스터리</th><th class="l">${kind === 'in' ? '이전 길드' : '옮긴 길드'}</th><th class="l">닉네임 변경</th></tr>
    ${list.map(e => `<tr class="${e.seen ? 'rkrow' : ''}" ${e.seen ? `data-act="char" data-w="${e.w}" data-n="${esc(e.n)}"` : ''}>
      <td class="dg" style="font-size:16px">${esc(dayStr(e.d).slice(5))}</td>
      <td class="l"><div class="nm">${esc(e.n)}</div>${e.seen ? '' : '<div class="sub">현재 수집 기준 밖</div>'}</td>
      <td><span class="big" style="font-size:18px">${nf(e.bp)}</span></td>
      <td><span class="big" style="font-size:18px">${nf(e.ml)}</span><div class="sub">${esc(mname(e.mc))}</div></td>
      <td class="l">${(kind === 'in' ? e.from : e.to) ? `<b class="gprev">${esc(kind === 'in' ? e.from : e.to)}</b>` : '<span class="sub">길드 없음</span>'}</td>
      <td class="l">${nameHist(e)}</td></tr>`).join('')}</table></div>`;
}
// 길드 코멘트 (ST.gnote — 이 브라우저에 저장, 백업 · 내 PC 동기화에 포함)
const GCD = {};   // 입력 중인 코멘트 (다시 그려도 유지)
function nowKST(){ return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' '); }
function guildComments(g){
  const l = ((ST.gnote || {})[g.k] || []).slice().reverse().sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0);   // 같은 분이면 나중에 쓴 것 먼저
  return `<div class="sec">코멘트 <small>${nf(l.length)}개 · 최신 순 · 이 브라우저에만 저장됩니다 (다른 기기로 옮기려면 [캐릭터] · [추적] 아래 [백업 저장])</small></div>
    <div class="gcm"><div class="gcm-in"><textarea class="memo" maxlength="20000" id="gcmText" data-gk="${esc(g.k)}" rows="2" placeholder="이 길드에 대한 코멘트 입력 (Ctrl+Enter로 추가)">${esc(GCD[g.k] || '')}</textarea>
      <button class="btn pri" data-act="gc-add" data-k="${esc(g.k)}">코멘트 추가</button></div>
    ${l.length ? `<ul class="gcm-l">${l.map(c => `<li><div class="gcm-h"><span class="dg">${esc(c.at)}</span><button class="mini-btn" data-act="gc-del" data-k="${esc(g.k)}" data-id="${esc(c.id)}">삭제</button></div><div class="gcm-t">${esc(c.t)}</div></li>`).join('')}</ul>` : '<div class="empty gcm-e">아직 코멘트가 없습니다</div>'}</div>`;
}
function addGComment(k){
  const ta = $('#gcmText'), t = (ta?.value || '').trim();
  if(!t){ toast('코멘트를 입력하세요'); ta?.focus(); return false; }
  ST.gnote ||= {};
  (ST.gnote[k] ||= []).push({id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t, at: nowKST()});
  delete GCD[k]; saveStore(); return true;
}
// 길드원이 월드 · 서버를 옮겼거나 행방 불명인 경우 (변경 이력 data/changes.json 의 launder · gone)
const LDLV = {'높음': 3, '보통': 2, '낮음': 1};
function ldBadge(level, pre = '세탁 의심 '){ return level ? `<span class="ldb l${LDLV[level] || 1}">${esc(pre + level)}</span>` : ''; }
async function guildLaunder(g){
  const ch = await changes().catch(() => null);
  if(!ch) return '';
  // 같은 길드원이 유력 후보 여러 명으로 나오면 한 줄로 (확실 · 일치도 높은 것 우선) · 유력 후보가 있는 길드원은 행방 불명에서 뺌
  const best = new Map();
  for(const x of (ch.launder || []).filter(x => x.from && x.to && x.from.g === g.g && x.from.w === g.w && x.from.s === g.s)){
    const fk = key(x.from.w, x.from.n), o = best.get(fk);
    if(!o || (x.lv === '확실') > (o.lv === '확실') || (x.lv === o.lv && (x.score ?? 0) > (o.score ?? 0))) best.set(fk, Object.assign({}, x, {cands: (o?.cands || 0) + 1}));
    else o.cands = (o.cands || 1) + 1;
  }
  const mv = [...best.values()].sort((a, b) => b.d - a.d);
  const gone = (ch.gone || []).filter(x => x.g === g.g && x.w === g.w && x.s === g.s && !best.has(key(x.w, x.n))).sort((a, b) => b.last - a.last || (b.bp || 0) - (a.bp || 0));
  if(!mv.length && !gone.length) return '';
  const mvT = mv.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk gmv gld"><tr><th>날짜</th><th class="l">이전 닉네임</th><th class="l">옮긴 곳</th><th>단계</th></tr>
    ${mv.map(x => `<tr class="${x.seen ? 'rkrow' : ''}" ${x.seen ? `data-act="char" data-w="${(x.now || x.to).w}" data-n="${esc((x.now || x.to).n)}"` : ''}><td class="dg" style="font-size:16px">${esc(dayStr(x.d).slice(5))}</td>
      <td class="l"><span class="nm">${esc(x.from.n)}</span></td>
      <td class="l"><b>${esc(x.to.n)}</b>${x.now && x.now.n !== x.to.n ? `<div class="sub">지금 이름 · <b>${esc(x.now.n)}</b></div>` : ''}<div class="sub">${esc(wName(x.to.w))} ${serverLabel(x.to.s)} · ${esc(x.to.g || '길드 없음')}</div></td>
      <td>${ldBadge(x.level, '')}${x.lv === '유력' ? `<div><span class="cfb c2">유력${x.cands > 1 ? ` · 후보 ${x.cands}명` : ''}</span></div>` : ''}</td></tr>`).join('')}</table></div>`
    : '<div class="empty" style="padding:12px 16px">옮긴 길드원 없음</div>';
  const goT = gone.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk gmv gld"><tr><th>마지막 확인</th><th class="l">캐릭터</th><th>전투력</th><th>대표 마스터리</th></tr>
    ${gone.map(x => `<tr><td class="dg" style="font-size:16px">${esc(dayStr(x.last).slice(5))}</td><td class="l"><span class="nm">${esc(x.n)}</span><div class="sub">${esc(x.j || '')}</div></td>
      <td><span class="big" style="font-size:18px">${nf(x.bp)}</span></td><td><span class="big" style="font-size:18px">${nf(x.ml)}</span><div class="sub">${esc(mname(x.mc))}</div></td></tr>`).join('')}</table></div>`
    : '<div class="empty" style="padding:12px 16px">행방 불명 길드원 없음</div>';
  return `<div class="sec">최근 이전 · 행방 불명 길드원 <small>월드 · 서버를 옮겼거나 사라진 길드원 · 자세한 내용은 [변경 이력]</small></div>
    <div class="hpanels gpanels">
      <div class="hpanel ${mv.length ? 'has' : ''}"><div class="hp-h"><span>옮긴 길드원</span><b class="cnt">${mv.length}명</b></div>${mvT}</div>
      <div class="hpanel ${gone.length ? 'has' : ''}"><div class="hp-h"><span>행방 불명 길드원</span><b class="cnt">${gone.length}명</b></div>${goT}</div>
    </div>`;
}
async function pageGuild(){
  if(!readyWorlds().length) return noData();
  const hits = GS.q ? await findGuilds(GS.q) : [];
  let h = `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">길드</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">기준일 ${esc(D.meta.date)} · ${critText()}</span></div>
    <div class="ctrls"><span class="lbl">길드명</span><input class="q" id="gq" value="${esc(GS.q)}" placeholder="길드명 입력 (일부만 입력해도 됨)" style="width:260px">
      <button class="btn pri" data-act="g-find">찾기</button><button class="btn" data-act="g-reset">초기화</button></div>`;
  if(GS.q){
    h += `<div class="sec">검색 결과 <small>${nf(hits.length)}개 · 길드를 누르면 길드 정보</small></div>`
      + (hits.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk glist"><tr><th class="l">길드명</th><th>월드</th><th>서버</th><th>인원</th><th>평균 전투력</th><th>최고 전투력</th></tr>
        ${hits.slice(0, 100).map(g => `<tr class="rkrow ${g.k === GS.sel ? 'mine' : ''}" data-act="g-open" data-k="${esc(g.k)}"><td class="l"><span class="nm">${esc(g.g)}</span>${(ST.gnote?.[g.k] || []).length ? `<span class="cfb c3 gcb">코멘트 ${ST.gnote[g.k].length}</span>` : ''}</td>
          <td>${esc(wName(g.w))}</td><td>${serverLabel(g.s)}</td><td><span class="big" style="font-size:19px">${nf(g.rows.length)}</span></td>
          <td><span class="big" style="font-size:19px">${nf(Math.round(g.avg))}</span></td><td><span class="big" style="font-size:19px">${nf(g.rows[0][C.bp])}</span></td></tr>`).join('')}</table></div>`
        : '<div class="empty" style="padding:14px 16px">찾는 길드가 없습니다 — 길드원이 모두 수집 기준 밖이면 검색되지 않습니다.</div>');
  }
  h += '</section>';
  if(!GS.sel) return h + (GS.q ? '' : blank('길드명을 검색하세요', '길드명을 입력하고 [찾기] → 목록에서 길드를 누르면 길드원 · 가입 · 탈퇴 정보가 표시됩니다'));
  const g = (await guildIndex()).get(GS.sel);
  if(!g) return h + blank('길드를 찾을 수 없습니다', '길드 이름이 바뀌었거나 길드원이 모두 수집 기준 밖입니다');
  const rows = g.rows, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const bps = rows.map(r => r[C.bp] || 0), mls = rows.map(r => r[C.ml]).filter(v => v != null), sps = rows.map(r => r[C.sp]).filter(v => v != null);
  const jm = new Map(); for(const r of rows) jm.set(r[C.j], (jm.get(r[C.j]) || 0) + 1);
  const wm = new Map(); for(const r of rows){ const c = mcode(r[C.mc]); if(c) wm.set(c, (wm.get(c) || 0) + 1); }
  // 가입 · 탈퇴
  const ev = await gevents(), today = Math.max(...ev.map(e => e.d), 0);
  const inP = e => GS.per >= 999 || e.d > today - GS.per;
  const same = e => e.w === g.w && e.s === g.s;
  const joins = ev.filter(e => same(e) && e.to === g.g && inP(e)), leaves = ev.filter(e => same(e) && e.from === g.g && inP(e));
  const untracked = rows.filter(r => !isTracked(r)).length;
  const kpis = [['길드원 (명)', nf(rows.length), esc(gLabel(g))], ['신규 가입 (명)', nf(joins.length), GS.per >= 999 ? '전체 기록' : `최근 ${GS.per}일`], ['탈퇴 (명)', nf(leaves.length), GS.per >= 999 ? '전체 기록' : `최근 ${GS.per}일`],
    ['평균 전투력', nf(Math.round(avg(bps))), '최고 ' + nf(bps[0])], ['평균 대표 마스터리', avg(mls) ? avg(mls).toFixed(1) : '--', '최고 ' + nf(Math.max(...mls))],
    ['평균 전문화', avg(sps) ? avg(sps).toFixed(1) : '--', '최고 ' + nf(Math.max(...sps))]];
  h += `<section class="ov fr" id="gdetail">${NODES}
    <div class="bar"><span class="sid g"><b class="cname">${esc(g.g)}</b><em style="margin-left:10px">${esc(gLabel(g))}</em></span></div>
    <div class="kpis">${kpis.map(([l, v, s2]) => `<div class="kpi"><div class="lb">${l}</div><div class="v">${v}</div><div class="s">${s2}</div></div>`).join('')}</div>
    <div class="sec hsec">가입 · 탈퇴 기록 ${seg('g-per', GS.per, [[7, '7일'], [30, '30일'], [999, '전체']])}</div>
    <div class="note">수집 대상 캐릭터의 길드가 바뀐 날을 기록합니다 (매일 수집 기준, 최근 45일). 수집 기준 밖으로 밀려난 길드원은 탈퇴로 잡히지 않습니다. 닉네임 변경은 바뀐 뒤 이름으로 이어서 보여줍니다.</div>
    <div class="hpanels gpanels">
      <div class="hpanel ${joins.length ? 'has' : ''}"><div class="hp-h"><span>신규 가입</span><b class="cnt">${joins.length}명</b></div>${moveTable(joins, 'in')}</div>
      <div class="hpanel ${leaves.length ? 'has' : ''}"><div class="hp-h"><span>탈퇴</span><b class="cnt">${leaves.length}명</b></div>${moveTable(leaves, 'out')}</div>
    </div>
    ${await guildLaunder(g)}
    ${guildComments(g)}
    <div class="sgrid">
      <div><div class="st">직업 구성</div>${hbars([...jm].map(([j, c]) => ({nm: jobName(j), c})).sort((a, b) => b.c - a.c), {head: ['인원', '비율'], color: '#6effa8'})}</div>
      <div><div class="st">대표 마스터리 무기</div>${hbars([...wm].map(([c, n]) => ({nm: mname(c), c: n})).sort((a, b) => b.c - a.c), {head: ['인원', '비율'], color: '#ff7ac8'})}</div>
    </div>
    <div class="sec">길드원 <small>${nf(rows.length)}명 · 전투력 순 · 이름을 누르면 캐릭터 정보</small></div>
    <div class="tbl" style="margin:0;border:0"><table class="rk gmt"><tr><th>#</th><th class="l">캐릭터</th><th class="hide-s">직업</th><th>대표 마스터리</th><th>전투력</th><th class="hide-s">서버 순위</th><th class="hide-s">업적점수</th><th class="hide-s">전문화</th>
      <th class="act">${untracked ? `<button class="mini-btn all" data-act="g-trackall" data-k="${esc(g.k)}">+ 길드원 모두 추적 (${untracked}명)</button>` : '<span class="sub">✓ 모두 추적 중</span>'}</th></tr>
    ${rows.map((r, i) => `<tr class="rkrow ${isTracked(r) ? 'mine' : ''}" data-act="char" data-w="${r[C.w]}" data-n="${esc(r[C.n])}"><td class="no ${i < 3 ? 't' + (i + 1) : ''}">${i + 1}</td>
      <td class="l"><div class="nm">${esc(r[C.n])}</div><div class="sub">${esc(wName(r[C.w]))} ${serverLabel(r[C.s])}</div></td><td class="hide-s">${esc(jobName(r[C.j]))}</td>
      <td><span class="big" style="font-size:19px">${nf(r[C.ml])}</span><div class="sub">${esc(mname(mcode(r[C.mc])))}</div></td>
      <td><span class="big" style="font-size:19px">${nf(r[C.bp])}</span></td><td class="hide-s dg" style="font-size:17px">#${nf(r[C.bsr])}</td>
      <td class="hide-s dg" style="font-size:17px">${nf(r[C.ach])}</td><td class="hide-s dg" style="font-size:17px">${nf(r[C.sp])}</td>
      <td class="act">
        ${isTracked(r) ? '<span class="sub">추적 중</span>' : `<button class="mini-btn" data-act="track" data-w="${r[C.w]}" data-n="${esc(r[C.n])}">+ 추적</button>`}</td></tr>`).join('')}
    </table></div></section>`;
  return h;
}

/* ============================================================ 변경 이력 */
const CG = (() => {
  const x = pickVals(lsJson('l9chg', sessionStorage), {per: ['n', 1, 9999], kind: ['n', -1, 99], w: ['n', 0, 999999], s: ['n', 0, 999999], q: ['s', 100], cf: ['n', 0, 99],
    sort: ['e', ['d', 'kind', 'name', 'world', 'server', 'bp', 'ml', 'sp']], dir: ['e', [1, -1]], ld: ['e', ['', '높음', '보통', '낮음']], lcf: ['n', 0, 99], mcf: ['n', 0, 99], mk: ['n', -1, 99],
    msort: ['e', ['d', 'bp']], gsort: ['e', ['d', 'bp']], gw: ['e', ['', '기준선 근처', '이전 기간', '닉변·삭제 추정']], ak: ['e', ['', '사라진 캐릭터', '다른 캐릭터의 예전 이름', '같은 월드 현재 캐릭터']]}, {});
  return Object.assign({per: 7, kind: -1, w: 0, s: 0, q: '', page: 0, mv: 24, cf: 0, sort: 'd', dir: -1, ld: '', lcf: 0, mcf: 0, mk: -1, msort: 'd', gsort: 'd', gw: '', ak: ''}, x, {page: 0, mv: 24, asm: 24, ldm: 24, gom: 50}); })();
function saveCG(){ try{ sessionStorage.setItem('l9chg', JSON.stringify({per: CG.per, kind: CG.kind, w: CG.w, s: CG.s, q: CG.q, cf: CG.cf, sort: CG.sort, dir: CG.dir, ld: CG.ld, lcf: CG.lcf, mcf: CG.mcf, mk: CG.mk, msort: CG.msort, gsort: CG.gsort, gw: CG.gw, ak: CG.ak})); }catch(e){} }
function cfBadge(c, n, sc){ return c === 1 ? '<span class="cfb c1" title="이 캐릭터로 확실히 이어 붙였습니다">확실</span>' : c === 2 ? `<span class="cfb c2" title="비슷한 캐릭터 — 확실하지 않아 이어 붙이지 않았습니다">유력${n > 1 ? ` · 후보 ${n}명` : ''}</span>` : ''; }
const CK = ['닉네임 변경', '길드 변경', '월드 이전', '서버 이전'];
async function changes(){ if(!D.chg) D.chg = getJSON('data/changes.json').then(trLegalize).catch(() => null); return D.chg; }
// v1.3.0: 월드/서버 이전은 공지된 이전 기간에만 가능. 수집기(v1.3.0~)가 만든 데이터에는 windows 가 들어 있고 이미 걸러져 있음.
// 예전 데이터(windows 없음)는 아래 확인된 일정으로 화면에서 거름. 일정 출처: 스토브 공지사항 '월드/서버 이전 사전 안내'
const TR_OLD3 = ['린드리스', '울란', '디엔'], TR_NEW2 = ['가르바나', '디나페리'];
const TR_SEED = [
  {s: '2026-11-25', e: '2026-11-28', world: TR_OLD3, server: TR_NEW2, id: '14630114'},
  {s: '2026-10-14', e: '2026-10-17', world: TR_OLD3, server: TR_NEW2, id: '14570860'},
  {s: '2026-09-02', e: '2026-09-05', world: TR_OLD3, server: TR_NEW2, id: '14438523'},
  {s: '2026-07-22', e: '2026-07-25', world: TR_OLD3, server: TR_NEW2, id: '13993310'},
  {s: '2026-06-10', e: '2026-06-13', world: TR_OLD3, server: TR_NEW2, id: '13525538'},
  {s: '2026-05-06', e: '2026-05-08', world: [], server: ['디나페리'], id: '13178687'}];
const TR_GRACE = 1;   // 날짜 하나만 아는 기록은 [날짜-1, 날짜]로 확인 → 기간 끝난 다음 날 수집분까지 인정 (수집기와 같음)
function dayNum(iso){ return Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2024, 0, 1)) / 864e5); }
function trWins(ch){ return ((ch && ch.windows && ch.windows.length) ? ch.windows : TR_SEED).map(w => ({...w, sn: dayNum(w.s), en: dayNum(w.e)})); }
// 날짜 d0~d1 사이에 열린 이전 기간이 있고 대상이면 그 기간을 돌려줌. kind 2 월드 이전(wa→wb 이름), 3 서버 이전(wa 이름)
function trWinOf(W, kind, d0, d1, wa, wb){
  for(const w of W){ if(w.sn > d1 || w.en < d0) continue;
    if(kind === 2 ? (w.world.includes(wa) && (!wb || w.world.includes(wb))) : w.server.includes(wa)) return w; }
  return null;
}
// v1.4.3: 예전 수집 데이터의 행방 불명(why 없음)은 구월드 17만 기준으로 화면에서 정리 (수집기 v1.4.3~ 는 수집기가 함)
const OLD_LINE = 170000, OLD_WORLDS = ['울란', '디엔', '린드리스'];
function goneLegacy(ch){
  if(!ch || !Array.isArray(ch.gone) || ch.gone.some(x => x && x.why) || ch.gone_below != null) return ch;
  let below = 0;
  ch.gone = ch.gone.filter(x => {
    const old = OLD_WORLDS.includes(wName(x.w));
    if(old && (x.bp || 0) < OLD_LINE * 0.97){ below++; return false; }
    x.why = old && (x.bp || 0) < OLD_LINE * 1.03 ? '기준선 근처' : '닉변·삭제 추정';
    return true;
  });
  ch.gone_below = below; ch.gone_total = Math.max(0, (ch.gone_total || 0) - below);
  return ch;
}
function trLegalize(ch){
  goneLegacy(ch);
  if(!ch || ch.windows) return ch;      // 수집기가 이미 거른 데이터
  const W = trWins(null); let n = 0;
  const wn = v => typeof v === 'number' ? wName(v) : v;
  const ok = (kind, d, wa, wb) => !!trWinOf(W, kind, d - TR_GRACE, d, wn(wa), wb == null ? null : wn(wb));
  // 변경 목록: [날짜, 종류, 월드, 서버, 닉네임, 이전, 이후, ..., 확실도(12)] — 유력 월드 이전은 이전/이후 칸이 '월드 NN서버 · 이름' 형식
  const wOf = t => (String(t).match(/^(\S+)/) || [])[1] || '';
  const badDay = new Set();   // 기간 밖 월드 이전으로 이어 붙인 날 → 그날 같은 캐릭터의 닉네임 · 길드 · 서버 변경도 제외
  ch.list = (ch.list || []).filter(x => {
    let good = true;
    if(x[1] === 2) good = x[12] === 2 ? ok(2, x[0], wOf(x[5]), wOf(x[6])) : ok(2, x[0], x[5], x[6]);
    else if(x[1] === 3) good = ok(3, x[0], x[2]);
    if(!good){ n++; if(x[1] === 2 && x[12] !== 2) badDay.add(x[0] + '|' + x[2] + '|' + x[4]); }
    return good;
  });
  if(badDay.size){
    ch.list = ch.list.filter(x => !(x[12] !== 2 && badDay.has(x[0] + '|' + x[2] + '|' + x[4])) || (n++, false));
    ch.names = (ch.names || []).map(([w, nm, l, seen]) => [w, nm, l.filter(e => !badDay.has(e[0] + '|' + w + '|' + nm)), seen]).filter(x => x[2].length);
  }
  ch.moved = (ch.moved || []).map(m => {
    if(m.lv === '유력'){ const e = m.e[0]; return (e[1] === 2 ? ok(2, e[0], e[2], e[3]) : ok(3, e[0], m.w)) ? m : null; }
    const bd = new Set(m.e.filter(e => e[1] === 2 && !ok(2, e[0], e[2], e[3])).map(e => e[0]));
    const e = m.e.filter(e => !bd.has(e[0]) && (e[1] === 3 ? ok(3, e[0], m.w) : true));
    if(!e.some(e => e[1] >= 2)) return null;
    const last = Math.max(...e.filter(e => e[1] >= 2).map(e => e[0]));
    return {...m, e, last};
  }).filter(Boolean);
  ch.launder = (ch.launder || []).filter(x => !x || !x.from || !x.to ? false
    : x.from.w !== x.to.w ? ok(2, x.d, x.from.w, x.to.w) : ok(3, x.d, x.from.w));
  ch.illegal = n; ch.trLegacy = true;
  return ch;
}
// 평시 / 이전 기간 상태: 이전 기간(끝난 뒤 14일까지 — 사라졌다 나타난 캐릭터를 잇는 기간)이면 이전 · 세탁 의심, 평시엔 닉네임 변경 확인
const TR_LINK_DAYS = 14;
function trMode(ch){
  const W = trWins(ch), t = ch.date;
  const act = W.find(w => w.sn <= t && w.en >= t - TR_LINK_DAYS), next = W.filter(w => w.sn > t).sort((a, b) => a.sn - b.sn)[0];
  return {act, next, now: !!act && t <= act.en};
}
const STOVE = id => `https://page.onstove.com/l9/global/view/${encodeURIComponent(id)}`;
function trModeBar(ch){
  const {act, next, now} = trMode(ch), cal = ch.trinfo?.calendar;
  const lk = w => w.id ? ` <a href="${STOVE(w.id)}" target="_blank" rel="noopener">공지</a>` : '';
  const main = act ? `<span class="cfb c1">${now ? '이전 기간 진행 중' : '이전 기간 반영 중'}</span> ${trWinLabel(act)}${lk(act)} — 월드 · 서버 이전과 <b>세탁 의심</b>을 찾습니다${now ? '' : ' (기간 끝난 뒤 14일까지 늦게 나타난 캐릭터도 이어 붙임)'}`
    : `<span class="cfb c3">평시</span> 이전 기간이 아니라 <b>닉네임 변경</b>만 찾습니다 (월드 · 서버가 다른 캐릭터와는 잇지 않음)`;
  return `<div class="note trmode">${main}${next && next !== act ? ` · 다음 이전 기간 <b>${trWinLabel(next)}</b>${lk(next)}` : ''}${cal?.id ? ` · <a href="${STOVE(cal.id)}" target="_blank" rel="noopener">${esc(cal.t.replace(/\s*\(.*\)$/, ''))}</a>` : ''}</div>`;
}
function trWinLabel(w){ return `${w.s.slice(5).replace('-', '/')}~${w.e.slice(5).replace('-', '/')}`; }
function trWinNote(ch){
  const W = trWins(ch).slice(0, 4), today = ch.date;
  const row = w => `<div class="trwin ${w.sn <= today && today <= w.en ? 'now' : w.sn > today ? 'next' : ''}"><b>${trWinLabel(w)}</b>${w.sn > today ? ' <span class="cfb c2">예정</span>' : w.sn <= today && today <= w.en ? ' <span class="cfb c1">진행 중</span>' : ''}
    <span class="sub" style="display:inline">${w.world.length ? '월드 이전 ' + esc(w.world.join(' · ')) : ''}${w.world.length && w.server.length ? ' / ' : ''}${w.server.length ? '서버 이전 ' + esc(w.server.join(' · ')) : ''}</span>${lk(w)}</div>`;
  const lk = w => w.id ? ` <a href="${STOVE(w.id)}" target="_blank" rel="noopener">공지</a>` : '';
  return `<div class="note trwins"><b>월드 · 서버 이전은 공지된 이전 기간에만 가능</b>합니다. 이 기간(+다음 날 수집분)에 대상 월드 · 서버에서 옮긴 것만 이전으로 인정하고, 기간 밖에 월드 · 서버가 달라 보이는 경우는 같은 캐릭터로 잇지 않습니다 (같은 이름을 다른 캐릭터가 쓰게 된 경우 등).
    ${W.map(row).join('')}${ch.illegal ? `<div class="sub">이전 기간 밖이라 제외한 기록 ${nf(ch.illegal)}건</div>` : ''}</div>`;
}
// 세탁 의심 이유 (화면 문장)
function ldReasons(x, W){
  const r = [], f = x.from, t = x.to, wch = f.w !== t.w;
  const win = wch ? trWinOf(W, 2, x.d - 1, x.d, wName(f.w), wName(t.w)) : trWinOf(W, 3, x.d - 1, x.d, wName(f.w));
  const at = `${dayStr(x.d).slice(5)}${win ? ` (이전 기간 ${trWinLabel(win)})` : ''}`;
  r.push(wch ? `${at} <b>월드 이전</b> — ${esc(wName(f.w))} ${f.s ? serverLabel(f.s) : ''} → ${esc(wName(t.w))} ${t.s ? serverLabel(t.s) : ''}`
    : `${at} <b>서버 이전</b> — ${esc(wName(f.w))} ${serverLabel(f.s)} → ${serverLabel(t.s)}`);
  if(f.n !== t.n) r.push(`<b>닉네임 변경</b> — ${esc(f.n)} → ${esc(t.n)} (이전과 동시에 이름을 바꿔 찾기 어렵게 함)`);
  const fg = (f.g || '').trim(), tg = (t.g || '').trim();
  if(fg !== tg) r.push(`<b>길드 변경</b> — ${fg ? esc(fg) : '길드 없음'} → ${tg ? esc(tg) : '길드 없음'}`);
  if((x.flags || []).includes('의상 변경')) r.push('<b>의상 변경</b> — 이전 전후 겉모습(의상)이 다름');
  if((x.flags || []).includes('기준 밖에서 발견')) r.push('<b>수집 기준 밖에서 발견</b> — 옮긴 뒤 랭킹 기준 밖 자리에서 찾음 (눈에 덜 띄는 곳으로 옮김)');
  if(x.hops >= 2) r.push(`<b>반복</b> — 최근 45일 동안 이전 · 닉네임 변경을 ${nf(x.hops)}번 한 캐릭터`);
  if(x.now && (x.now.n !== t.n || x.now.w !== t.w)) r.push(`이후에도 다시 바뀜 — 지금 ${esc(wName(x.now.w))} · ${esc(x.now.n)}`);
  r.push(x.lv === '확실' ? '같은 캐릭터 판정: <b>확실</b> (업적점수 · 무기별 마스터리 · 전문화 · 전투력이 맞는 캐릭터가 한 명뿐이거나 점수 차이가 뚜렷함)'
    : `같은 캐릭터 판정: <b>유력</b>${x.nc > 1 ? ` (후보 ${nf(x.nc)}명` : ' ('}${x.score != null ? `${x.nc > 1 ? ' · ' : ''}일치도 ${esc(x.score)}%` : ''}) — 다른 캐릭터일 수 있음`);
  return r;
}

function ckBadge(k){ return `<span class="ckb ck${k}">${CK[k]}</span>`; }
function ckFromTo(k, a, b){
  const f = v => v ? esc(v) : '<span class="sub" style="display:inline">없음</span>';
  return `<span class="old">${f(a)}</span><span class="arrow">→</span><b>${f(b)}</b>`;
}
function chgTrackBtn(w, n, seen){
  if(!seen) return '<span class="sub">수집 기준 밖</span>';
  const t = ST.tracked.some(x => x.w === w && x.n === n);
  return (t ? '<span class="sub">추적 중</span>' : `<button class="mini-btn" data-act="track" data-w="${w}" data-n="${esc(n)}">+ 추적</button>`);
}
async function oldNameNote(q, ch, wf){
  const hits = [];
  for(const [w, n, l, seen] of ch.names || []) for(const e of l) if(e[1] && e[1].includes(q) && (!wf || w === wf)) hits.push({w, cur: n, old: e[1], d: e[0], seen});
  if(!hits.length) return '';
  hits.sort((a, b) => b.d - a.d);
  const out = [];
  for(const x of hits.slice(0, 8)){
    let holder = null;
    if(readyWorlds().some(v => v.code === x.w)){ const j = await world(x.w).catch(() => null); const r = j?.byName.get(x.old); if(r) holder = r; }
    out.push(`<div class="onr"><span><b class="hit">${esc(x.old)}</b> <span class="sub" style="display:inline">${esc(wName(x.w))}</span> 은(는) 예전 닉네임 → 지금 <a class="nmlink" ${x.seen ? `data-act="char" data-w="${x.w}" data-n="${esc(x.cur)}"` : ''}><b>${esc(x.cur)}</b></a> <span class="sub" style="display:inline">(${esc(dayStr(x.d).slice(5))} 변경)</span></span>
      ${holder ? `<span class="onr-o"><span class="cfb c2">주의</span> 지금 <b>${esc(x.old)}</b> 이름은 <b>다른 캐릭터</b>가 쓰는 중 · ${serverLabel(holder[C.s])} · ${esc(holder[C.g] || '길드 없음')} · ${esc(jobName(holder[C.j]))} · 전투력 ${nf(holder[C.bp])} <a class="nmlink" data-act="char" data-w="${x.w}" data-n="${esc(x.old)}">보기</a></span>`
        : `<span class="onr-o sub">지금 이 이름을 쓰는 캐릭터는 수집 기준 안에 없음</span>`}</div>`);
  }
  return `<div class="oldnote"><div class="sub">찾는 이름이 <b>다른 캐릭터의 예전 닉네임</b>이기도 합니다 — 같은 이름이라도 지금 그 이름을 쓰는 캐릭터와 다른 캐릭터일 수 있습니다</div>${out.join('')}</div>`;
}
// 이전 세탁 의심 · 행방 불명 (수집기가 만든 launder · gone — 예전 데이터에는 없음)
const LDFLAGS = ['월드 이전', '서버 이전', '닉네임 변경', '길드 변경', '의상 변경', '기준 밖에서 발견'];
function ldPlace(p, o){
  // o: 비교 대상 (이전 전) — 바뀐 부분 강조
  const hl = (on, v) => on ? `<mark class="ldc">${v}</mark>` : v;
  const ws = `${esc(wName(p.w))}`, sv = p.s ? serverLabel(p.s) : '';
  const g = p.g ? esc(p.g) : '<span class="sub" style="display:inline">길드 없음</span>';
  if(!o) return `${ws} ${sv} · <span class="old">${esc(p.n)}</span> · ${g}`;
  return `${hl(o.w !== p.w, ws)} ${hl(o.w !== p.w || o.s !== p.s, sv)} · ${hl(o.n !== p.n, `<b>${esc(p.n)}</b>`)} · ${hl((o.g || '') !== (p.g || ''), g)}`;
}
// v1.3.0: 변경 이력 소메뉴 — 변경 목록 · 이전 추적 · 세탁 의심 · 행방 불명 · 연관 추정 (한 화면에 다 펼치지 않음)
const CGTABS = [['list', '변경 목록'], ['moved', '이전 추적'], ['ld', '세탁 의심'], ['gone', '행방 불명'], ['assoc', '연관 추정']];
let CGTAB = lsGet('l9cgtab', 'list'); if(typeof CGTAB !== 'string') CGTAB = 'list';
if(!CGTABS.some(t => t[0] === CGTAB)) CGTAB = 'list';
function setCgTab(v){ CGTAB = v; lsSet('l9cgtab', v); }
function cgResetFilters(){ Object.assign(CG, {per: 7, kind: -1, w: 0, s: 0, q: '', cf: 0, ld: '', lcf: 0, mcf: 0, mk: -1, msort: 'd', gsort: 'd', gw: '', ak: ''}); cgResetMore(); saveCG(); }
function cgResetMore(){ CG.page = 0; CG.mv = 24; CG.asm = 24; CG.ldm = 24; CG.gom = 50; }
const cgNote = (html, open) => `<details class="note cgnote" ${open ? 'open' : ''}><summary>이 화면 설명</summary><div>${html}</div></details>`;
const cgMore = (act, n, unit) => n > 0 ? `<div class="pager"><button class="btn" data-act="${act}">더 보기 (${nf(n)}${unit} 남음)</button></div>` : '';
// 이전 세탁 의심 · 행방 불명 (수집기가 만든 launder · gone — 예전 데이터에는 없음)
function launderData(ch, {inP, inWS, q}){
  if(!Array.isArray(ch.launder) && !Array.isArray(ch.gone)) return null;   // 예전 수집 데이터
  const ok = x => x && x.from && x.to;
  let ld = (ch.launder || []).filter(x => ok(x) && inP(x.d) && (inWS(x.from.w, x.from.s) || inWS(x.to.w, x.to.s)));
  if(q) ld = ld.filter(x => [x.from.n, x.to.n, x.now?.n, x.from.g, x.to.g].some(v => (v || '').includes(q)));
  if(CG.lcf) ld = ld.filter(x => (x.lv === '확실' ? 1 : 2) === CG.lcf);
  const lc = {'높음': 0, '보통': 0, '낮음': 0}, seenFrom = new Set();
  for(const x of [...ld].sort((a, b) => (LDLV[b.level] || 0) - (LDLV[a.level] || 0))){ const fk = key(x.from.w, x.from.n) + '|' + x.d; if(seenFrom.has(fk)) continue; seenFrom.add(fk); if(x.level in lc) lc[x.level]++; }
  if(CG.ld) ld = ld.filter(x => x.level === CG.ld);
  ld.sort((a, b) => (LDLV[b.level] || 0) - (LDLV[a.level] || 0) || b.d - a.d || (b.score ?? -1) - (a.score ?? -1));
  let gone = (ch.gone || []).filter(x => (CG.per >= 999 || x.last >= ch.date - CG.per) && inWS(x.w, x.s));
  if(q) gone = gone.filter(x => (x.n || '').includes(q) || (x.g || '').includes(q));
  const gc = {'기준선 근처': 0, '이전 기간': 0, '닉변·삭제 추정': 0}; for(const x of gone) if(x.why in gc) gc[x.why]++;
  if(CG.gw) gone = gone.filter(x => x.why === CG.gw);
  gone.sort(CG.gsort === 'bp' ? (a, b) => (b.bp || 0) - (a.bp || 0) || b.last - a.last : (a, b) => b.last - a.last || (b.bp || 0) - (a.bp || 0));
  return {ld, lc, gone, gc};
}
function ldTab(L, perLbl, ch){
  if(!L) return '<div class="empty" style="padding:14px 16px">예전 수집 데이터에는 이전 세탁 의심 기록이 없습니다</div>';
  const {ld, lc} = L, W = trWins(ch);
  const stat = x => [['전투력', nf(x.bp)], ['대표 마스터리', x.mc ? `${esc(mname(x.mc))} ${nf(x.ml)}` : nf(x.ml)], ['전문화', nf(x.sp)], ['업적점수', nf(x.ach)]]
    .map(([l, v]) => `<span><small>${l}</small> <b class="dg">${v}</b></span>`).join('');
  const card = x => {
    const fl = (x.flags || []).filter(f => LDFLAGS.includes(f));
    return `<div class="mvcard ldcard lv${LDLV[x.level] || 1} ${x.seen ? 'rkrow' : ''} ${x.lv === '유력' ? 'lk2' : ''}" ${x.seen ? `data-act="char" data-w="${(x.now || x.to).w}" data-n="${esc((x.now || x.to).n)}"` : ''}>
      <div class="mvlv">${ldBadge(x.level)}${cfBadge(x.lv === '확실' ? 1 : 2, x.nc)}<span class="sub" style="display:inline"> ${esc(dayStr(x.d).slice(5))} 확인${x.score != null ? ` · 일치도 ${esc(x.score)}%` : ''}</span></div>
      <div class="ldft"><div class="ldr"><span class="ldk">이전 전</span><span class="ldv">${ldPlace(x.from)}</span></div>
        <div class="ldr"><span class="ldk">이전 후</span><span class="ldv">${ldPlace(x.to, x.from)}</span></div>
        ${x.now && (x.now.n !== x.to.n || x.now.w !== x.to.w) ? `<div class="ldr"><span class="ldk">지금</span><span class="ldv">${esc(wName(x.now.w))} · <b>${esc(x.now.n)}</b></span></div>` : ''}</div>
      <div class="ldwhy"><div class="sub">의심 이유 · ${ldBadge(x.level, '')} 단계</div><ul>${ldReasons(x, W).map(t => `<li>${t}</li>`).join('')}</ul></div>
      <div class="ldstat">${stat(x)}</div>
      <div class="mvf">${x.hops >= 2 ? `<span class="ldhop">이전 · 닉변 ${nf(x.hops)}회</span>` : ''}${chgTrackBtn((x.now || x.to).w, (x.now || x.to).n, x.seen)}</div></div>`;
  };
  const LVN = {'높음': '이전 + 닉네임 변경 + 길드나 의상까지 변경, 또는 최근 이전 · 닉네임 변경을 2번 이상', '보통': '이전 + 닉네임 변경', '낮음': '닉네임은 그대로 두고 이전 + 길드 변경'};
  return cgNote(`월드 · 서버를 옮기면서 <b>닉네임 · 길드 · 의상</b>을 바꾼 캐릭터입니다. 단계는 함께 바꾼 정도입니다.
      ${Object.entries(LVN).map(([l, t]) => `<div class="ldn">${ldBadge(l, '')} ${t}</div>`).join('')}
      <b class="cfb c1">확실</b> <b class="cfb c2">유력</b>은 이전 전후가 <b>같은 캐릭터라는 판정</b>의 확실도입니다 (유력: 후보가 여럿이거나 일부 값이 다름). 이전 전 또는 이전 후의 월드 · 서버가 위 필터에 맞으면 표시합니다.`)
    + trWinNote(ch) + `<div class="kpis ldk3">${Object.keys(lc).map(l => `<div class="kpi"><div class="lb">${ldBadge(l)} (명)</div><div class="v">${nf(lc[l])}</div><div class="s">${esc(perLbl)}${CG.w ? ' · ' + esc(wName(CG.w)) : ''}</div></div>`).join('')}</div>
    <div class="ctrls"><span class="lbl">단계</span>${seg('cg-ld', CG.ld, [['', '전체'], ['높음', '높음'], ['보통', '보통'], ['낮음', '낮음']])}
      <span class="lbl">확실도</span>${seg('cg-lcf', CG.lcf, [[0, '전체'], [1, '확실'], [2, '유력']])}</div>
    <div class="sec">세탁 의심 목록 <small>${nf(ld.length)}명 · 단계 높은 순 · 카드를 누르면 캐릭터 정보</small></div>
    ${ld.length ? `<div class="mvgrid ldgrid">${ld.slice(0, CG.ldm).map(card).join('')}</div>${cgMore('cg-ldmore', ld.length - CG.ldm, '명')}`
      : '<div class="empty" style="padding:14px 16px">조건에 맞는 이전 세탁 의심 캐릭터가 없습니다</div>'}`;
}
function goneTab(L, ch){
  if(!L) return '<div class="empty" style="padding:14px 16px">예전 수집 데이터에는 행방 불명 기록이 없습니다</div>';
  const {gone, gc} = L;
  const WHY = {'기준선 근처': 'c2', '이전 기간': 'c1', '닉변·삭제 추정': 'c3'};
  return cgNote(`공식 사이트 목록(서버별 전투력 1,000위까지)에서 <b>이름이 사라졌는데 아직 이어 붙일 캐릭터를 찾지 못한</b> 캐릭터입니다. 사라진 뒤 <b>14일 동안</b> 같은 캐릭터를 계속 찾습니다.<br>
      마지막 전투력이 <b>수집 기준 아래</b>(구월드 17만 · 신월드 서버 500위 컷의 97% 미만)였던 캐릭터는 매크로 · 저레벨 정리일 가능성이 커서 목록에서 뺐습니다${ch.gone_below ? ` (${nf(ch.gone_below)}명)` : ''}.<br>
      <b class="cfb c2">기준선 근처</b> 1,000위 밖으로 밀려났을 수 있음 &nbsp; <b class="cfb c1">이전 기간</b> 이전 기간 중이라 옮긴 캐릭터일 수 있음 &nbsp; <b class="cfb c3">닉변·삭제 추정</b> 기준보다 충분히 높았는데 사라짐 — 닉네임을 바꿨거나 캐릭터를 지운 경우`)
    + `<div class="ctrls"><span class="lbl">이유</span>${seg('cg-gw', CG.gw, [['', '전체'], ...Object.keys(gc).map(k => [k, `${k} ${nf(gc[k])}`])])}
      <span class="lbl">정렬</span>${seg('cg-gsort', CG.gsort, [['d', '마지막 확인 최근 순'], ['bp', '전투력 높은 순']])}</div>
    <div class="sec">행방 불명 목록 <small>${nf(gone.length)}명${ch.gone_total > (ch.gone || []).length ? ` · 전체 ${nf(ch.gone_total)}명 중 최근 ${nf((ch.gone || []).length)}명만 보관` : ''}</small></div>
    ${gone.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk gone"><tr><th>마지막 확인</th><th>이유</th><th class="l">캐릭터</th><th class="cgws">월드</th><th class="cgws">서버</th><th class="l hide-s">길드</th><th class="hide-s">직업</th><th>전투력</th><th>대표 마스터리</th><th>전문화</th></tr>
      ${gone.slice(0, CG.gom).map(x => `<tr><td class="dg" style="font-size:16px">${esc(dayStr(x.last).slice(5))}</td><td>${x.why ? `<span class="cfb ${WHY[x.why] || 'c3'}">${esc(x.why)}</span>` : '<span class="sub">-</span>'}</td>
        <td class="l"><div class="nm">${esc(x.n)}${x.sw ? ' <small class="sub" style="display:inline" title="계정 매매 · 닉네임 맞바꾸기 등으로 지금 이 이름은 다른 캐릭터가 씀">(이름 넘겨줌)</small>' : ''}</div><div class="sub msub">${esc(wName(x.w))} ${serverLabel(x.s)}${x.g ? ' · ' + esc(x.g) : ''}</div></td>
        <td class="cgws">${esc(wName(x.w))}</td><td class="cgws dg" style="font-size:16px">${x.s ? pad2(x.s) : '--'}</td>
        <td class="l hide-s">${x.g ? esc(x.g) : '<span class="sub">-</span>'}</td><td class="hide-s">${esc(x.j || '--')}</td>
        <td><span class="big" style="font-size:18px">${nf(x.bp)}</span></td><td><span class="dg" style="font-size:17px">${nf(x.ml)}</span><div class="sub">${esc(mname(x.mc))}</div></td>
        <td><span class="dg" style="font-size:17px">${nf(x.sp)}</span></td></tr>`).join('')}</table></div>${cgMore('cg-gomore', gone.length - CG.gom, '명')}`
      : '<div class="empty" style="padding:14px 16px">조건에 맞는 행방 불명 캐릭터가 없습니다</div>'}`;
}
function assocTab(as){
  const AK = [['', '전체'], ['사라진 캐릭터', '사라진 캐릭터'], ['다른 캐릭터의 예전 이름', '예전 이름'], ['같은 월드 현재 캐릭터', '현재 캐릭터']];
  return cgNote(`닉네임을 바꾼 캐릭터의 <b>새 이름</b>이 다른 캐릭터의 이름과 비슷한 경우입니다. 예를 들어 A가 B 캐릭터를 사서 A와 관련된 이름(원래 이름, 번호만 붙인 이름 등)으로 바꾼 경우를 찾습니다.
      비교 대상: 최근 30일 안에 <b>사라진 캐릭터</b> · 다른 캐릭터가 <b>예전에 쓰던 이름</b> · 같은 월드의 <b>현재 캐릭터</b>(3글자 이상).
      <b>이름만 비교한 것이라 같은 사람이라는 근거가 되지 않습니다. 참고용으로만 보세요.</b>`, true)
    + `<div class="ctrls"><span class="lbl">비교 대상</span>${seg('cg-ak', CG.ak, AK)}</div>
    <div class="sec">연관 추정 목록 <small>${nf(as.length)}건 · 참고용</small></div>
    ${as.length ? `<div class="asgrid">${as.slice(0, CG.asm).map(a => `<div class="ascard">
        <div class="ash ${a.seen ? 'rkrow' : ''}" ${a.seen ? `data-act="char" data-w="${a.w}" data-n="${esc(a.n)}"` : ''}><div><span class="sub" style="display:inline">${esc(dayStr(a.d).slice(5))} 닉네임 변경</span>
          <div class="nh"><span class="old">${esc(a.old)}</span><span class="arrow">→</span><b>${esc(a.n)}</b></div>
          <div class="sub">${esc(wName(a.w))} ${serverLabel(a.s)} · ${esc(a.g || '길드 없음')}</div></div>
          <div class="mvr"><span class="big" style="font-size:18px">${nf(a.bp)}</span><div class="sub">전투력</div></div></div>
        <div class="asrel"><div class="sub">비슷한 이름</div>${a.rel.map(r => `<div class="asr"><span class="cfb c3">${esc(r.why)}</span>
          <b>${esc(r.n)}</b> <span class="sub" style="display:inline">${esc(r.kind)}${r.now ? ` (지금 이름: ${esc(r.now)})` : ''} · ${esc(wName(r.w))} ${r.s ? serverLabel(r.s) : ''}${r.g ? ' · ' + esc(r.g) : ''}${r.kind === '사라진 캐릭터' ? ` · 마지막 ${esc(dayStr(r.d).slice(5))}` : ''}${r.bp ? ' · ' + nf(r.bp) : ''}</span></div>`).join('')}</div></div>`).join('')}</div>${cgMore('cg-asmore', as.length - CG.asm, '건')}`
      : '<div class="empty" style="padding:14px 16px">조건에 맞는 연관 추정 닉네임 변경이 없습니다</div>'}`;
}
function movedTab(mv, ch){
  return cgNote(`월드나 서버를 옮긴 캐릭터를 자동으로 따라가서, 옮긴 뒤 <b>닉네임과 길드가 어떻게 바뀌었는지</b> 순서대로 보여줍니다. 별도로 등록할 필요 없이 이전이 확인되면 자동으로 이 목록에 들어옵니다.<br>
      <b class="cfb c1">확실</b> 업적점수 · 무기별 마스터리 · 전문화 · 전투력이 맞는 캐릭터가 한 명뿐(또는 점수 차이가 뚜렷함)이라 같은 캐릭터로 이어 붙임 (직업 · 무기는 자유롭게 바꿀 수 있어 보지 않음) &nbsp;
      <b class="cfb c2">유력</b> 비슷하지만 후보가 여럿이거나 일부 값이 달라 단정할 수 없음 (추적은 자동으로 옮기지 않고, [추적]에서 직접 바꿀 수 있음)`)
    + trWinNote(ch) + `<div class="ctrls"><span class="lbl">이전 종류</span>${seg('cg-mk', CG.mk, [[-1, '전체'], [2, '월드 이전'], [3, '서버 이전']])}
      <span class="lbl">확실도</span>${seg('cg-mcf', CG.mcf, [[0, '전체'], [1, '확실'], [2, '유력']])}
      <span class="lbl">정렬</span>${seg('cg-msort', CG.msort, [['d', '최근 순'], ['bp', '전투력 순']])}</div>
    <div class="sec">이전 캐릭터 목록 <small>${nf(mv.length)}명 · 카드를 누르면 캐릭터 정보</small></div>
    ${mv.length ? `<div class="mvgrid">${mv.slice(0, CG.mv).map(m => {
      const ev = m.e.slice().sort((a, b) => a[0] - b[0] || (b[1] >= 2) - (a[1] >= 2) || a[1] - b[1]);
      return `<div class="mvcard ${m.seen ? 'rkrow' : ''} ${m.lv === '유력' ? 'lk2' : ''}" ${m.seen ? `data-act="char" data-w="${m.w}" data-n="${esc(m.n)}"` : ''}>
        <div class="mvlv">${m.lv === '유력' ? `<span class="cfb c2">유력${m.nc > 1 ? ` · 후보 ${m.nc}명` : ''}</span><span class="sub" style="display:inline"> 일치도 ${m.score}% · 확실하지 않아 이어 붙이지 않음</span>` : '<span class="cfb c1">확실</span><span class="sub" style="display:inline"> 같은 캐릭터로 이어 붙임</span>'}</div>
        ${m.lv === '유력' && m.from ? `<div class="sub">이전 전: ${esc(wName(m.from[0]))} ${m.from[2] ? serverLabel(m.from[2]) : ''} · <b>${esc(m.from[1])}</b> · ${esc(m.from[3] || '길드 없음')}</div>` : ''}
        <div class="mvh"><div><div class="nm">${esc(m.n)}</div><div class="sub">${esc(wName(m.w))} ${serverLabel(m.s)} · ${m.g ? esc(m.g) : '길드 없음'}</div></div>
          <div class="mvr"><span class="big" style="font-size:20px">${nf(m.bp)}</span><div class="sub">전투력</div></div></div>
        <ol class="tl">${ev.map(e => `<li><span class="dg">${esc(dayStr(e[0]).slice(5))}</span>${ckBadge(e[1])}<span class="nh">${ckFromTo(e[1], e[2], e[3])}</span></li>`).join('')}</ol>
        <div class="mvf">${chgTrackBtn(m.w, m.n, m.seen)}</div></div>`; }).join('')}</div>${cgMore('cg-more', mv.length - CG.mv, '명')}`
      : '<div class="empty" style="padding:14px 16px">조건에 맞는 월드 · 서버 이전 캐릭터가 없습니다</div>'}`;
}
const CGSORT = [['d', '날짜'], ['kind', '종류'], ['name', '캐릭터명'], ['world', '월드'], ['server', '서버'], ['bp', '전투력'], ['ml', '대표 마스터리'], ['sp', '전문화']];
const CGDIR0 = {d: -1, kind: 1, name: 1, world: 1, server: 1, bp: -1, ml: -1, sp: -1};   // 처음 고를 때 방향
// (v1.8.0) 이전 기간 정산 요약 — data/settle.json (없거나 비어 있으면 표시 안 함)
async function settleData(){ if(!D.stl) D.stl = getJSON('data/settle.json').catch(() => null); return D.stl; }
function settleBox(v){
  if(!v || !v.phase || v.phase === '끝' && !(v.merged_total || v.missing)) return '';
  const win = v.win && v.win[0] ? `${esc(String(v.win[0]).slice(5))} ~ ${esc(String(v.win[1]).slice(5))}` : '';
  if(v.phase === '기간 중') return `<div class="stlbox"><div class="stlh"><span class="cfb c2">이전 기간 중</span> ${win} · 월드 · 서버를 옮긴 연결은 <b>잠정(유력)</b>으로만 표시하고, 기간이 끝나고 데이터가 갱신되면 <b>정산</b>에서 다시 판별합니다${v.pending ? ` · 지금 잠정 ${nf(v.pending)}건` : ''}</div></div>`;
  const ph = {'신선도 대기': '데이터 갱신 확인 중', '드라이런': '정산 미리 보기(아직 적용 안 함)', '적용': '정산 적용', '적용 대기': '정산 적용 대기', '유력까지': '확정 보류 — 유력까지만', '끝': '정산 끝'}[v.phase] || v.phase;
  const lk = (v.likely || []).map(r => `<div class="stlr"><span class="old">${esc(r.from[1])}</span> <small>${esc(wName(r.from[0]))}${r.from[2] ? ' ' + serverLabel(r.from[2]) : ''} · ${esc(r.from[3] || '길드 없음')}</small> → <a class="nmlink" data-act="char" data-w="${r.to[0]}" data-n="${esc(r.to[1])}"><b>${esc(r.to[1])}</b></a> <small>${esc(wName(r.to[0]))}${r.to[2] ? ' ' + serverLabel(r.to[2]) : ''} · ${esc(r.to[3] || '길드 없음')}</small>${r.all ? ' <span class="cfb c2">이름 · 길드 · 의상 모두 바뀜</span>' : ''} <small class="sub">· ${esc(r.why || '')}${r.n > 1 ? ` · 후보 ${r.n}명` : ''}</small></div>`).join('');
  return `<div class="stlbox"><div class="stlh"><span class="cfb ${v.phase === '적용' || v.phase === '끝' ? 'c1' : 'c2'}">${esc(ph)}</span> 이전 기간 ${win}
      · 확정 <b>${nf(v.merged_total || 0)}</b>건 · 직접 확인 <b>${nf(v.nlikely || 0)}</b>건 · 행방 불명 <b>${nf(v.missing || 0)}</b>명 <small class="sub">(사라진 ${nf(v.G || 0)} · 기간 중 처음 보인 ${nf(v.J || 0)})</small></div>
    ${(v.reasons || []).length ? `<div class="stlw">${v.reasons.map(esc).join('<br>')}</div>` : ''}
    ${lk ? `<details class="stld"><summary>직접 확인할 후보 상위 ${nf((v.likely || []).length)}건 (이름 · 길드 · 의상이 모두 바뀐 것 먼저)</summary>${lk}</details>` : ''}
    ${(v.sus || []).length ? `<details class="stld"><summary>낮음(의심) 후보 ${nf(v.sus.length)}건 — 1등은 아니지만 이름 · 길드 · 의상이 모두 다른 수치 유사 캐릭터</summary>${v.sus.map(r => `<div class="stlr"><span class="old">${esc(r.from[1])}</span> <small>${esc(wName(r.from[0]))}</small> → <a class="nmlink" data-act="char" data-w="${r.to[0]}" data-n="${esc(r.to[1])}">${esc(r.to[1])}</a> <small>${esc(wName(r.to[0]))} · 전투력 ${nf(r.bp || 0)}</small></div>`).join('')}</details>` : ''}
  </div>`;
}
async function pageChg(){
  if(!readyWorlds().length) return noData();
  const ch = await changes();
  if(!ch) return `<section class="ov fr">${NODES}<div class="bar"><span class="sid g">변경 이력</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">기준일 ${esc(D.meta.date)} · ${critText()}</span></div>
    <div class="note">변경 이력은 v0.9.0 이후 첫 자동 수집부터 기록됩니다. 전날 수집 결과와 비교하므로 이틀 이상 수집되면 표시됩니다.</div></section>`;
  const today = ch.date, per = CG.per;
  const amap = new Map((ch.assoc || []).map(a => [a.d + '|' + key(a.w, a.n), a]));
  const th = (k, l, cls = '') => `<th class="${cls} sortable ${CG.sort === k ? 'on' : ''}" data-act="cg-sorth" data-v="${k}" title="눌러서 정렬">${l}${CG.sort === k ? (CG.dir < 0 ? ' ▼' : ' ▲') : ''}</th>`;
  const assocOf = x => x[1] === 0 ? amap.get(x[0] + '|' + key(x[2], x[4])) : null;
  const inP = d => per >= 999 || d > today - per;
  const q = CG.q.trim();
  const ws = readyWorlds(), svs = CG.w ? (ws.find(w => w.code === CG.w)?.servers || []) : [];
  if(!svs.includes(CG.s)) CG.s = 0;
  const inWS = (w, sv) => (!CG.w || w === CG.w) && (!CG.s || sv === CG.s);
  // 이전 닉네임: 캐릭터(월드|현재 닉네임) → 예전 닉네임들
  const olds = new Map(); for(const [w, n, l] of ch.names || []) olds.set(key(w, n), l);
  const oldNames = (w, n) => (olds.get(key(w, n)) || []).map(e => e[1]).filter(Boolean);
  const qm = x => { const o = oldNames(x[2], x[4]); return x[4].includes(q) || String(x[5]).includes(q) || String(x[6]).includes(q) || (x[7] || '').includes(q) || o.some(v => v.includes(q)); };
  const perLbl = per === 1 ? '최근 수집일' : per >= 999 ? `전체 (최근 ${ch.days}일)` : `최근 ${per}일`;
  // --- 소메뉴마다 목록 (건수를 소메뉴에 같이 보여주려고 먼저 계산) ---
  const base = ch.list.filter(x => inP(x[0]) && inWS(x[2], x[3]));
  const cnt = [0, 0, 0, 0]; let lk = 0; for(const x of base){ if(x[12] === 2) lk++; else cnt[x[1]]++; }
  let view = base.filter(x => (CG.kind < 0 || x[1] === CG.kind) && (!CG.cf || x[12] === CG.cf));
  if(q) view = view.filter(qm);
  let mv = (ch.moved || []).filter(m => inP(m.last) && ((inWS(m.w, m.s)) || (!CG.s && m.e.some(e => e[1] === 2 && (e[2] === wName(CG.w) || e[3] === wName(CG.w))))));
  if(q) mv = mv.filter(m => m.n.includes(q) || (m.g || '').includes(q) || m.e.some(e => String(e[2]).includes(q) || String(e[3]).includes(q)) || oldNames(m.w, m.n).some(v => v.includes(q)));
  if(CG.mk >= 2) mv = mv.filter(m => m.e.some(e => e[1] === CG.mk));
  if(CG.mcf) mv = mv.filter(m => (m.lv === '유력' ? 2 : 1) === CG.mcf);
  mv = mv.slice().sort(CG.msort === 'bp' ? (a, b) => (b.bp || 0) - (a.bp || 0) : (a, b) => (b.last || 0) - (a.last || 0) || (b.bp || 0) - (a.bp || 0));
  let as = (ch.assoc || []).filter(a => inP(a.d) && (inWS(a.w, a.s) || a.rel.some(r => inWS(r.w, r.s))));
  if(q) as = as.filter(a => a.n.includes(q) || a.old.includes(q) || (a.g || '').includes(q) || a.rel.some(r => r.n.includes(q) || (r.now || '').includes(q) || (r.g || '').includes(q)));
  if(CG.ak) as = as.map(a => ({...a, rel: a.rel.filter(r => r.kind === CG.ak)})).filter(a => a.rel.length);
  const L = launderData(ch, {inP, inWS, q});
  const N = {list: view.length, moved: mv.length, ld: L ? L.ld.length : null, gone: L ? L.gone.length : null, assoc: as.length};
  const tabs = `<div class="trtabs cgtabs fr">${CGTABS.map(([v, l]) =>
    `<button class="${CGTAB === v ? 'on' : ''}" data-act="cg-tab" data-v="${v}">${l}<small>${N[v] == null ? '-' : nf(N[v]) + (v === 'list' || v === 'assoc' ? '건' : '명')}</small></button>`).join('')}</div>`;
  const dirty = per !== 7 || CG.w || CG.q || CG.kind >= 0 || CG.cf || CG.ld || CG.lcf || CG.mcf || CG.mk >= 0 || CG.ak || CG.gw;
  const head = `<div class="bar"><span class="sid g">변경 이력 · ${esc((CGTABS.find(t => t[0] === CGTAB) || CGTABS[0])[1])}</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">기준일 ${esc(D.meta.date)} · ${critText()}</span></div>
    <div class="ctrls cgcom"><span class="lbl">기간</span>${seg('cg-per', per, [[1, '최근 수집일'], [7, '7일'], [30, '30일'], [999, '전체']])}
      <span class="sp"></span><input class="q" data-in="cg-q" value="${esc(CG.q)}" placeholder="닉네임(이전 닉네임 포함) · 길드 찾기">
      ${dirty ? '<button class="btn" data-act="cg-reset" title="모든 소메뉴의 필터를 처음 상태로">필터 초기화</button>' : ''}</div>
    <div class="ctrls cgwsf"><span class="lbl">월드</span>${seg('cg-wb', CG.w, [[0, '전체'], ...ws.map(w => [w.code, w.name])])}</div>
    ${CG.w ? `<div class="ctrls cgwsf"><span class="lbl">서버</span>${seg('cg-sb', CG.s, [[0, '전체'], ...svs.map(v => [v, pad2(v)])])}</div>` : ''}`;
  let body = '';
  if(CGTAB === 'moved') body = movedTab(mv, ch);
  else if(CGTAB === 'ld') body = ldTab(L, perLbl, ch);
  else if(CGTAB === 'gone') body = goneTab(L, ch);
  else if(CGTAB === 'assoc') body = assocTab(as);
  else {
    // 예전 수집기로 만든 기록에는 전문화 · 업적점수가 없어서 지금 수집 데이터로 채움
    if(view.some(x => x[15] === undefined)){
      const rows = new Map(); for(const j of await allWorlds()) for(const r of j.rows) rows.set(key(r[C.w], r[C.n]), r);
      for(const x of ch.list){ if(x[15] !== undefined) continue; const r = rows.get(key(x[2], x[4])); x[15] = r ? r[C.sp] : null; x[16] = r ? r[C.ach] : null; if(r && x[9] == null){ x[9] = r[C.ml]; x[10] = mcode(r[C.mc]); } }
    }
    const SV = {d: x => x[0], kind: x => x[1], name: x => x[4], world: x => wName(x[2]), server: x => x[3] || 0, bp: x => x[8], ml: x => x[9], sp: x => x[15]};
    const sv = SV[CG.sort] || SV.d, dir = CG.dir || -1;
    view = view.map((x, i) => [x, i]).sort(([a, i], [b, j]) => {
      const va = sv(a), vb = sv(b);
      if(va == null && vb == null) return i - j; if(va == null) return 1; if(vb == null) return -1;
      const c = typeof va === 'string' ? va.localeCompare(vb, 'ko') : va - vb;
      return c ? c * dir : (b[0] - a[0]) || i - j;
    }).map(([x]) => x);
    const pages = Math.max(1, Math.ceil(view.length / PAGE)); CG.page = Math.min(CG.page, pages - 1);
    const slice = view.slice(CG.page * PAGE, CG.page * PAGE + PAGE);
    body = cgNote(`매일 자동 수집 때 <b>전날 수집 결과와 비교</b>해 닉네임 · 길드 · 월드 · 서버가 바뀐 캐릭터를 바로 기록합니다. 공식 사이트가 하루 한 번(10~12시) 갱신되므로 하루 단위로 쌓입니다.
      닉네임을 바꾸거나 월드를 옮긴 캐릭터는 업적점수 · 무기별 마스터리 · 전문화 · 전투력이 이어지는 캐릭터를 찾아 자동으로 이어 붙입니다 (직업이 바뀌어도 찾음).`)
    + `<div class="kpis">${CK.map((l, i) => `<div class="kpi"><div class="lb">${l} (명)</div><div class="v">${nf(cnt[i])}</div><div class="s">${esc(perLbl)}${CG.w ? ' · ' + esc(wName(CG.w)) : ''}</div></div>`).join('')}
      <div class="kpi"><div class="lb">유력 후보 (건)</div><div class="v" style="color:var(--amb)">${nf(lk)}</div><div class="s">확실하지 않아 이어 붙이지 않음</div></div></div>
    <div class="ctrls"><span class="lbl">종류</span>${seg('cg-kind', CG.kind, [[-1, '전체'], [0, '닉네임'], [1, '길드'], [2, '월드 이전'], [3, '서버 이전']])}
      <span class="lbl">확실도</span>${seg('cg-cf', CG.cf, [[0, '전체'], [1, '확실'], [2, '유력']])}
      <span class="lbl">정렬</span><select data-ch="cg-sort">${CGSORT.map(([v, l]) => `<option value="${v}" ${v === CG.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn cgdir" data-act="cg-dir" title="오름차순 / 내림차순 바꾸기">${dir < 0 ? '내림차순 ▼' : '오름차순 ▲'}</button></div>
    ${q ? await oldNameNote(q, ch, CG.w) : ''}
    <div class="sec" id="cglist">변경 목록 <small>${nf(view.length)}건 · ${esc((CGSORT.find(x => x[0] === CG.sort) || CGSORT[0])[1])} ${dir < 0 ? '내림차순' : '오름차순'} · 표 제목을 눌러도 정렬 · 줄을 누르면 캐릭터 정보</small></div>
    <div class="tbl" style="margin:0;border:0"><table class="rk chg"><tr>${th('d', '날짜', 'cgd')}${th('kind', '종류')}${th('name', '캐릭터 (현재)', 'l')}${th('world', '월드', 'cgws')}${th('server', '서버', 'cgws')}<th class="l">이전 → 이후</th><th class="l hide-s">현재 길드</th>${th('bp', '전투력')}${th('ml', '대표 마스터리', 'hide-s')}${th('sp', '전문화')}<th class="hide-s">업적점수</th><th></th></tr>
    ${slice.map(x => `<tr class="${x[11] ? 'rkrow' : ''}" ${x[11] ? `data-act="char" data-w="${x[2]}" data-n="${esc(x[4])}"` : ''}>
      <td class="dg cgd" style="font-size:16px">${esc(dayStr(x[0]).slice(5))}</td><td><span class="mdate dg">${esc(dayStr(x[0]).slice(5))}</span>${ckBadge(x[1])}${cfBadge(x[12], x[13], x[14])}</td>
      <td class="l"><div class="nm">${esc(x[4])}</div><div class="sub msub">${esc(wName(x[2]))} ${serverLabel(x[3])}</div>${(() => { const o = oldNames(x[2], x[4]).filter(v => v !== x[5] || x[1] !== 0); return o.length ? `<div class="oldnm">이전 닉네임 · ${o.map(v => `<span class="${q && v.includes(q) ? 'hit' : ''}">${esc(v)}</span>`).join(', ')}</div>` : ''; })()}${assocOf(x) ? `<div class="sub"><span class="cfb c3">연관 추정 ${assocOf(x).rel.length}</span></div>` : ''}</td>
      <td class="cgws">${esc(wName(x[2]))}</td><td class="cgws dg" style="font-size:16px">${x[3] ? pad2(x[3]) : '--'}</td>
      <td class="l nh">${ckFromTo(x[1], x[5], x[6])}</td><td class="l hide-s">${x[7] ? esc(x[7]) : '<span class="sub">-</span>'}</td>
      <td><span class="big" style="font-size:18px">${nf(x[8])}</span></td><td class="hide-s"><span class="dg" style="font-size:17px">${nf(x[9])}</span><div class="sub">${esc(mname(x[10]))}</div></td>
      <td><span class="dg" style="font-size:17px">${nf(x[15])}</span></td><td class="hide-s"><span class="dg" style="font-size:17px">${nf(x[16])}</span></td>
      <td style="white-space:nowrap">${chgTrackBtn(x[2], x[4], x[11])}</td></tr>`).join('') || '<tr><td colspan="12" class="emptyrow">이 조건에 맞는 변경이 없습니다</td></tr>'}
    </table></div>
    ${pages > 1 ? `<div class="pager"><button class="btn" data-act="cg-page" data-p="0" ${CG.page ? '' : 'disabled'}>처음</button><button class="btn" data-act="cg-page" data-p="${CG.page - 1}" ${CG.page ? '' : 'disabled'}>이전</button>
      <span class="pi">${CG.page + 1} / ${pages} 쪽</span>
      <button class="btn" data-act="cg-page" data-p="${CG.page + 1}" ${CG.page < pages - 1 ? '' : 'disabled'}>다음</button><button class="btn" data-act="cg-page" data-p="${pages - 1}" ${CG.page < pages - 1 ? '' : 'disabled'}>끝</button></div>` : ''}`;
  }
  const stl = settleBox(await settleData());
  return tabs + `<section class="ov fr" id="cgtop">${NODES}${head}${stl}${trModeBar(ch)}${body}</section>`;
}

/* ============================================================ 통합레벨 계산기 */
// 게임 클라이언트 데이터(Mastery_Level · Mastery_PvPLevelAdjust)에서 가져온 값.
// 통합 레벨 = 무기 11종 누적 경험치를 모두 더해 무기와 같은 경험치 곡선에 넣은 레벨 (최대 130).
// 검증: 게임 표시 114 · 17.04% ↔ 계산 114 · 17.03%
const LV_PVP = [[-20,-2500,-2000,-2000,-5000],[-19,-2400,-1900,-1900,-4500],[-18,-2300,-1800,-1800,-4000],[-17,-2200,-1700,-1700,-3900],[-16,-2100,-1600,-1600,-3800],[-15,-2000,-1500,-1500,-3700],[-14,-1900,-1400,-1400,-3600],[-13,-1800,-1300,-1300,-3500],[-12,-1700,-1200,-1200,-3400],[-11,-1600,-1100,-1100,-3300],[-10,-1500,-1000,-1000,-3200],[-9,-1400,-900,-900,-3000],[-8,-1300,-800,-800,-2800],[-7,-1200,-700,-700,-2400],[-6,-1100,-600,-600,-2000],[-5,-1000,-500,-500,-1500],[-4,-900,-400,-400,-1000],[-3,-800,-300,-300,-500],[-2,-700,0,0,-200],[-1,-500,0,0,0],[0,0,0,0,0],[1,50,0,0,0],[2,100,0,0,100],[3,150,0,0,150],[4,200,0,0,200],[5,250,0,0,250],[6,300,0,0,300],[7,350,0,0,350],[8,400,0,0,400],[9,450,0,0,450],[10,500,0,0,500],[11,550,0,0,550],[12,600,0,0,600],[13,650,0,0,650],[14,700,0,0,700],[15,750,0,0,750],[16,800,0,0,800],[17,850,0,0,850],[18,900,0,0,900],[19,950,0,0,950],[20,1000,0,0,1000]]; // [레벨 차이, 명중, 치명타, 피해량, 상태이상] 단위 1/100 %
const LV_EXP = ["22","80","120","168","280","420","637","788","893","1120","1415","1590","1874","2214","2693","3260","4164","5058","6256","7360","11981","13200","15034","17261","20276","26924","33370","40392","49018","59520","122204","158400","212475","291411","372082","630694","870265","1145205","1492885","1670760","4216212","5096520","6089078","7405609","7904150","9684589","12446269","15568936","19324899","20714400","43867980","51700275","60463260","72105877","79091130","95376453","120654425","148764712","182556860","216928530","386305266","448457764","512851909","597640499","695999804","820769378","1004859286","1204381483","1443601142","1724956884","2420234593","2737919653","3086787623","3525526445","4006718521","4597613348","5451362025","6243781376","7186180252","8296726219","13120101166","15195392772","17487569176","20273580227","23280103643","26888882452","31991576376","36673262153","42153898306","48519114818","56909531662","64076307902","86049044105","120468661747","192749858795","308399774072","524279615923","891275347069","1515168090017","2419200000000","2851200000000","3317760000000","3818880000000","4354560000000","4924800000000","5529600000000","6168960000000","6842880000000","7551360000000","8294400000000","9072000000000","9884160000000","10730880000000","11612160000000","12528000000000","13478400000000","14463360000000","15482880000000","16536960000000","194758275825026","356961292206976","713201643936026","1151331339798630","1751212248444150","2472372673173620","3572232191216350","4900102914588620","6463353436631740","8268480000000000","21597569177581500","41648619007943400","72983285703294800","108408897023830000","146876506977166000","187768299918505000","230676043964005000","276811252756806000","332173503308167000","398608203969801000","398608203969801000"]; // 레벨별 다음 레벨까지 필요 경험치 (1~140)
const LV_MAX = 130;
const LV_E = LV_EXP.map(s => BigInt(s));
const LV_CUM = [0n]; LV_E.forEach((e, i) => LV_CUM.push(LV_CUM[i] + e));
const LV_EN = LV_E.map(Number), LV_CN = LV_CUM.map(Number);
const lvAdj = d => { const r = LV_PVP[Math.max(-20, Math.min(20, d)) + 20]; return {d: r[0], hit: r[1], crit: r[2], dmg: r[3], mez: r[4]}; };
const lvOfN = t => { let L = 1; while(L < LV_MAX && LV_CN[L] <= t) L++; return L; };
function lvWeaponCum(lv, p){ lv = Math.max(1, Math.min(140, Math.floor(lv))); p = Math.max(0, Math.min(100, p || 0));
  return LV_CUM[lv - 1] + (LV_E[lv - 1] * BigInt(Math.round(p * 1e6))) / 100000000n; }
// 레벨 + 경험치 % → 통합 레벨 · %
function lvExact(list){
  let tot = 0n, any = false;
  for(const [lv, p] of list) if(lv >= 1){ any = true; tot += lvWeaponCum(lv, p); }
  if(!any) return null;
  let L = 1; while(L < LV_MAX && LV_CUM[L] <= tot) L++;
  const pr = L >= LV_MAX ? 100 : Number((tot - LV_CUM[L - 1]) * 10000n / LV_E[L - 1]) / 100;
  return {l: L, p: pr};
}
// 레벨만 알 때(경험치 % 모름): 각 무기 경험치 0~100%를 고르게 가정해 나올 수 있는 통합 레벨 분포
function lvRange(levels, N = 20000){
  levels = levels.filter(l => l >= 1 && l <= 140);
  if(!levels.length) return null;
  let mn = 0, mx = 0; for(const l of levels){ mn += LV_CN[l - 1]; mx += LV_CN[l]; }
  const h = {};
  for(let k = 0; k < N; k++){ let t = 0; for(const l of levels) t += LV_CN[l - 1] + LV_EN[l - 1] * Math.random(); const L = lvOfN(t); h[L] = (h[L] || 0) + 1; }
  const dist = Object.entries(h).map(([L, c]) => [+L, c / N]).sort((a, b) => a[0] - b[0]);
  const top = dist.reduce((a, b) => b[1] > a[1] ? b : a);
  return {min: lvOfN(mn), max: lvOfN(mx - 1), dist, top, n: levels.length};
}
const lvPct = v => v === 0 ? '0%' : (v < 0 ? '−' : '+') + Number((Math.abs(v) / 100).toFixed(2)) + '%';
const lvSgn = d => d > 0 ? '+' + d : d < 0 ? '−' + (-d) : '0';
const lvCls = v => v < 0 ? 'neg' : v > 0 ? 'pos' : 'zero';
function lvState(){ return (ST.lvc ||= {my: '', op: '', w: {}, opw: ''}); }
// 추적 캐릭터의 마스터리 (사이트 + 직접 입력) → 무기별 레벨
async function lvLevelsOf(k){
  const c = (await buildCards()).find(x => x.k === k);
  if(!c) return null;
  return masteryList().slice(0, 11).map(([code]) => c.ms[code]?.level || 0);
}
function pageLvl(){
  const S = lvState();
  const opts = ST.tracked.map(t => `<option value="${esc(key(t.w, t.n))}">${esc(t.n)} · ${esc(wName(t.w))}</option>`).join('');
  const pick = id => ST.tracked.length ? `<select id="${id}" class="lvpick"><option value="">추적 캐릭터에서 불러오기</option>${opts}</select>` : '';
  const ws = masteryList().slice(0, 11);
  return `<div class="lvwrap">
  <section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">통합레벨 계산기</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">PvP 통합 레벨 차이 보정</span></div>
    <div class="note">통합 레벨 차이에 따라 <b>피해량 · 치명타 · 명중 · 상태이상 성공률</b>이 보정됩니다. 피해량은 <b>3레벨 낮을 때부터 −3%</b>, 1레벨마다 −1%씩 커져 20레벨 이상 낮으면 <b>−20%</b>입니다. 레벨이 높은 쪽은 피해량 보너스가 없고 명중 · 상태이상만 조금 오릅니다.</div>
    <div class="lvcalc">
      <div class="lvin"><label for="lv-my">내 통합 레벨</label><input id="lv-my" type="number" inputmode="numeric" min="1" max="130" placeholder="1~130" value="${esc(S.my)}"></div>
      <div class="lvdiff"><span>레벨 차이</span><b id="lv-diff">-</b></div>
      <div class="lvin"><label for="lv-op">상대 통합 레벨</label><input id="lv-op" type="number" inputmode="numeric" min="1" max="130" placeholder="1~130" value="${esc(S.op)}"></div>
    </div>
    <div class="lvstatus" id="lv-status">레벨을 입력하세요</div>
    <div class="lvres"><div class="lvcol"><div class="lvh">내가 공격할 때</div><div id="lv-r1"></div></div><div class="lvcol"><div class="lvh">상대가 공격할 때</div><div id="lv-r2"></div></div></div>
  </section>
  <div class="lvhelpers">
    <section class="ov fr">${NODES}
      <div class="bar"><span class="sid g">내 통합 레벨 계산</span></div>
      <div class="lvbody">
        <p class="hint2">게임 마스터리 창의 무기별 <b>레벨</b>과 <b>경험치 %</b>를 넣으세요. 안 쓴 무기는 비워 두면 됩니다.</p>
        ${pick('lv-pick1')}
        <div class="lvwh"><span>무기</span><span>레벨</span><span>경험치 %</span></div>
        ${ws.map(([code, name], i) => `<div class="lvwr"><span>${esc(name)}</span><input type="number" inputmode="numeric" min="1" max="140" data-lvw="${i}" data-f="l" placeholder="Lv" value="${esc(S.w[i + 'l'] ?? '')}"><input type="number" inputmode="decimal" min="0" max="100" step="0.01" data-lvw="${i}" data-f="p" placeholder="%" value="${esc(S.w[i + 'p'] ?? '')}"></div>`).join('')}
        <div class="lvout"><div><div class="sub">통합 레벨</div><div class="lvv" id="lv-mine">-</div></div>
          <div class="lvbtns"><button class="btn" data-act="lv-wclear">비우기</button><button class="btn pri" data-act="lv-apply1" id="lv-apply1" disabled>내 레벨에 적용</button></div></div>
      </div>
    </section>
    <section class="ov fr">${NODES}
      <div class="bar"><span class="sid g">상대 통합 레벨 추정</span></div>
      <div class="lvbody">
        <p class="hint2">상대는 경험치 %를 모르니 <b>무기 레벨만</b> 넣으세요 (공백이나 쉼표로 구분, 11개까지). 각 무기의 경험치를 0~100% 고르게 가정해 나올 수 있는 통합 레벨과 확률을 계산합니다.</p>
        ${pick('lv-pick2')}
        <input id="lv-opw" class="lvtxt" type="text" autocomplete="off" placeholder="예: 110 107 100 95 89 54 50 47 1 1 1" value="${esc(S.opw)}">
        <div id="lv-est"></div>
        <div class="lvout"><div><div class="sub">가장 가능성 높은 레벨</div><div class="lvv" id="lv-estv">-</div></div>
          <div class="lvbtns"><button class="btn pri" data-act="lv-apply2" id="lv-apply2" disabled>상대 레벨에 적용</button></div></div>
      </div>
    </section>
  </div>
  <section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">레벨 차이별 보정</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">가로: 내 통합 레벨 − 상대 통합 레벨 (공격하는 쪽 기준)</span></div>
    <div class="lvlegend"><span><i class="c-dmg"></i>피해량 · 치명타</span><span><i class="c-hit"></i>명중</span><span><i class="c-mez"></i>상태이상</span></div>
    <div id="lv-chart"><svg id="lv-svg" role="img" aria-label="레벨 차이별 보정 그래프"></svg><div id="lv-tip"></div></div>
    <details class="lvdet"><summary>전체 보정표 (−20 ~ +20)</summary><div class="tbl" style="margin:0;border:0;max-height:420px;overflow:auto"><table class="rk lvtbl"><tr><th>레벨 차이</th><th>피해량</th><th>치명타</th><th>명중</th><th>상태이상</th></tr>
      ${LV_PVP.map(r => `<tr data-lvd="${r[0]}"><td class="dg">${lvSgn(r[0])}</td>${[r[3], r[2], r[1], r[4]].map(v => `<td class="${lvCls(v)}">${lvPct(v)}</td>`).join('')}</tr>`).join('')}</table></div></details>
    <div class="note" style="border-top:1px solid var(--line2)">출처: 게임 클라이언트 데이터 (Mastery_Level · Mastery_PvPLevelAdjust). 통합 레벨은 무기 11종의 누적 경험치를 합쳐 무기와 같은 경험치 곡선으로 계산합니다 (최대 130). 게임 표시 114 · 17.04% ↔ 계산 114 · 17.03%로 확인했습니다. 실제 판정은 서버에서 하므로 다를 수 있습니다.</div>
  </section></div>`;
}
let LVCUR = null;
function lvRows(a){
  return [['피해량', a.dmg], ['치명타', a.crit], ['명중', a.hit], ['상태이상 성공률', a.mez]]
    .map(([n, v]) => `<div class="lvrow"><span>${n}</span><b class="${lvCls(v)}">${lvPct(v)}</b></div>`).join('');
}
function lvCalc(){
  const S = lvState(), cl = v => { v = parseInt(v); return isNaN(v) ? NaN : Math.max(1, Math.min(LV_MAX, v)); };
  S.my = $('#lv-my').value; S.op = $('#lv-op').value; saveStore();
  const my = cl(S.my), op = cl(S.op);
  if(isNaN(my) || isNaN(op)){
    $('#lv-diff').textContent = '-'; $('#lv-status').textContent = '레벨을 입력하세요'; $('#lv-status').className = 'lvstatus';
    const z = lvRows({dmg: 0, crit: 0, hit: 0, mez: 0}).replace(/>0%</g, '>-<'); $('#lv-r1').innerHTML = z; $('#lv-r2').innerHTML = z;
    LVCUR = null; lvChart(); lvMark(); return;
  }
  const d = my - op; LVCUR = d;
  const a = lvAdj(d), b = lvAdj(-d);
  let msg, c = '';
  if(d === 0){ msg = '같은 레벨 · 보정 없음'; }
  else if(a.dmg < 0){ msg = `내가 주는 피해 ${lvPct(a.dmg)}`; c = 'neg'; }
  else if(b.dmg < 0){ msg = `상대가 주는 피해 ${lvPct(b.dmg)}`; c = 'pos'; }
  else if(d < 0){ msg = `피해량 보정 없음 · 내 명중 ${lvPct(a.hit)}`; c = 'neg'; }
  else { msg = `피해량 보정 없음 · 상대 명중 ${lvPct(b.hit)}`; c = 'pos'; }
  $('#lv-diff').textContent = lvSgn(d); $('#lv-status').textContent = msg; $('#lv-status').className = 'lvstatus ' + c;
  $('#lv-r1').innerHTML = lvRows(a); $('#lv-r2').innerHTML = lvRows(b);
  lvChart(); lvMark();
}
let LVMINE = null, LVEST = null, LVT = 0;
function lvMine(){
  const S = lvState(); S.w ||= {};
  const list = [];
  document.querySelectorAll('[data-lvw]').forEach(inp => { S.w[inp.dataset.lvw + inp.dataset.f] = inp.value; });
  for(let i = 0; i < 11; i++){ const lv = parseFloat(S.w[i + 'l']), p = parseFloat(S.w[i + 'p']); if(!isNaN(lv)) list.push([lv, isNaN(p) ? 0 : p]); }
  saveStore();
  const r = lvExact(list); LVMINE = r ? r.l : null;
  $('#lv-mine').innerHTML = r ? (r.l >= LV_MAX ? `${r.l}<small>최대</small>` : `${r.l}<small>${r.p.toFixed(2)}%</small>`) : '-';
  $('#lv-apply1').disabled = !r;
}
function lvEst(){
  const S = lvState(); S.opw = $('#lv-opw').value; saveStore();
  const ol = (S.opw.match(/\d+/g) || []).map(Number).filter(n => n >= 1 && n <= 140).slice(0, 11);
  const o = $('#lv-est');
  if(!ol.length){ LVEST = null; o.innerHTML = ''; $('#lv-estv').textContent = '-'; $('#lv-apply2').disabled = true; return; }
  const e = lvRange(ol); LVEST = e;
  const mp = e.top[1];
  o.innerHTML = `<div class="lvrange">입력 ${e.n}개 · 나올 수 있는 범위 <b>${e.min === e.max ? e.min : e.min + ' ~ ' + e.max}</b></div><div class="lvbars">`
    + e.dist.map(([L, p]) => `<div class="lvbar ${L === e.top[0] ? 'top' : ''}"><span>${L}</span><div class="tr"><i style="width:${(p / mp * 100).toFixed(1)}%"></i></div><em>${(p * 100).toFixed(1)}%</em></div>`).join('') + '</div>';
  $('#lv-estv').innerHTML = `${e.top[0]}<small>${(e.top[1] * 100).toFixed(0)}%</small>`;
  $('#lv-apply2').disabled = false;
}
function lvMark(){
  const cd = LVCUR == null ? null : Math.max(-20, Math.min(20, LVCUR));
  document.querySelectorAll('.lvtbl tr[data-lvd]').forEach(tr => tr.classList.toggle('mine', cd != null && +tr.dataset.lvd === cd));
}
function lvChart(){
  const box = $('#lv-chart'), svg = $('#lv-svg'), tip = $('#lv-tip'); if(!box) return;
  const cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue(n).trim() || '#9ad';
  const SER = [{k: 'dmg', n: '피해량 · 치명타', c: '#ff6b6b', w: 2.5}, {k: 'hit', n: '명중', c: col('--hi'), w: 2}, {k: 'mez', n: '상태이상', c: col('--amb'), w: 2}];
  const W = Math.max(260, (box.clientWidth || 620) - 20), H = W < 500 ? 230 : 290, m = {l: W < 500 ? 42 : 50, r: 12, t: 12, b: 28};   // 20 = #lv-chart 좌우 여백
  const NS = 'http://www.w3.org/2000/svg', el = (t, a, p) => { const e = document.createElementNS(NS, t); for(const k in a) e.setAttribute(k, a[k]); p && p.append(e); return e; };
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.innerHTML = '';
  const ymin = -5000, ymax = 1000, x = d => m.l + (d + 20) / 40 * (W - m.l - m.r), y = v => m.t + (ymax - v) / (ymax - ymin) * (H - m.t - m.b);
  const dim = col('--dim'), line = col('--line2');
  for(let v = -5000; v <= 1000; v += 1000){ el('line', {x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: v === 0 ? dim : line, 'stroke-opacity': v === 0 ? .8 : .5}, svg);
    el('text', {x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end', fill: dim, 'font-size': 11}, svg).textContent = (v < 0 ? '−' + (-v / 100) : v / 100) + '%'; }
  for(let d = -20; d <= 20; d += 5) el('text', {x: x(d), y: H - 8, 'text-anchor': 'middle', fill: dim, 'font-size': 11}, svg).textContent = lvSgn(d);
  if(LVCUR != null){ const cd = Math.max(-20, Math.min(20, LVCUR));
    el('line', {x1: x(cd), x2: x(cd), y1: m.t, y2: H - m.b, stroke: col('--hi'), 'stroke-width': 1.5, 'stroke-dasharray': '3 3'}, svg);
    SER.forEach(s => el('circle', {cx: x(cd), cy: y(lvAdj(cd)[s.k]), r: 4.5, fill: s.c}, svg)); }
  SER.forEach(s => el('path', {d: LV_PVP.map((r, i) => (i ? 'L' : 'M') + x(r[0]).toFixed(1) + ',' + y(lvAdj(r[0])[s.k]).toFixed(1)).join(''), fill: 'none', stroke: s.c, 'stroke-width': s.w, 'stroke-linejoin': 'round'}, svg));
  const vl = el('line', {y1: m.t, y2: H - m.b, stroke: dim, visibility: 'hidden'}, svg);
  const dots = SER.map(s => el('circle', {r: 4, fill: s.c, visibility: 'hidden'}, svg));
  const ov = el('rect', {x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent'}, svg);
  const move = e => { const r = svg.getBoundingClientRect(), cx = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) * (W / (r.width || W));
    const d = Math.max(-20, Math.min(20, Math.round((cx - m.l) / (W - m.l - m.r) * 40 - 20))), a = lvAdj(d);
    vl.setAttribute('x1', x(d)); vl.setAttribute('x2', x(d)); vl.setAttribute('visibility', 'visible');
    SER.forEach((s, i) => { dots[i].setAttribute('cx', x(d)); dots[i].setAttribute('cy', y(a[s.k])); dots[i].setAttribute('visibility', 'visible'); });
    tip.innerHTML = `<b>레벨 차이 ${lvSgn(d)}</b>` + SER.map(s => `<div class="r"><span style="color:${s.c}">${s.n}</span><b class="${lvCls(a[s.k])}">${lvPct(a[s.k])}</b></div>`).join('');
    tip.style.display = 'block'; const tw = tip.offsetWidth; let lx = x(d) + 12; if(lx + tw > W) lx = x(d) - tw - 12; tip.style.left = Math.max(0, lx) + 'px'; tip.style.top = (m.t + 4) + 'px'; };
  const hide = () => { tip.style.display = 'none'; vl.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); };
  ov.addEventListener('mousemove', move); ov.addEventListener('mouseleave', hide);
  ov.addEventListener('touchstart', move, {passive: true}); ov.addEventListener('touchmove', move, {passive: true}); ov.addEventListener('touchend', hide);
}
function initLvl(){
  if(!$('#lv-my')) return;
  $('#lv-my').addEventListener('input', lvCalc); $('#lv-op').addEventListener('input', lvCalc);
  document.querySelectorAll('[data-lvw]').forEach(i => i.addEventListener('input', lvMine));
  $('#lv-opw').addEventListener('input', () => { clearTimeout(LVT); LVT = setTimeout(lvEst, 150); });
  const pk = async (id, fn) => { const s = $('#' + id); if(!s) return; s.addEventListener('change', async () => { if(!s.value) return; const l = await lvLevelsOf(s.value); s.value = ''; if(l) fn(l); }); };
  pk('lv-pick1', l => { l.forEach((v, i) => { const a = document.querySelector(`[data-lvw="${i}"][data-f="l"]`); a.value = v || ''; }); lvMine(); toast('마스터리 레벨을 불러왔습니다 — 경험치 %를 넣으면 더 정확합니다'); });
  pk('lv-pick2', l => { $('#lv-opw').value = l.filter(v => v > 0).join(' '); lvEst(); const miss = 11 - l.filter(v => v > 0).length; toast(miss ? `${11 - miss}개 무기 레벨을 불러왔습니다 (모르는 ${miss}개는 빠짐)` : '무기 11개 레벨을 불러왔습니다'); });
  lvMine(); lvEst(); lvCalc();
}
let LVRT = 0; addEventListener('resize', () => { clearTimeout(LVRT); LVRT = setTimeout(() => { if($('#lv-chart')) lvChart(); }, 150); });


/* ============================================================ 사용 설명서 */
function pageHelp(){
  const ws = D.meta?.worlds || [];
  const oldW = WORLD_GROUPS['구월드'].join(' · '), newW = WORLD_GROUPS['신월드'].join(' · ');
  const sec = (t, body) => `<section class="ov fr help">${NODES}<div class="bar"><span class="sid g">${t}</span></div><div class="hlpb">${body}</div></section>`;
  return `<div class="helpwrap">`
  + sec('데이터 수집 기준', `
    <p>이 사이트의 모든 정보는 공식 홈페이지 <b>캐릭터 정보</b>(l9.onstove.com)에서 검색되는 값을 모은 것입니다. 공식 사이트에서는 서버별 전투력 1,000위 안 캐릭터만 검색되며, 그중 아래 기준에 맞는 캐릭터를 수집합니다.</p>
    <table class="htbl"><tr><th>구분</th><th>월드</th><th>수집 기준</th></tr>
      <tr><td><b>구월드</b></td><td>${esc(oldW)}</td><td><b>${esc(ruleTxt('구월드'))}</b> 캐릭터</td></tr>
      <tr><td><b>신월드</b></td><td>${esc(newW)}</td><td><b>${esc(ruleTxt('신월드'))}</b></td></tr></table>
    <ul><li>기준보다 조금 낮은 캐릭터도 매일 함께 확인하고, 기준 밖 캐릭터는 7일에 한 번씩 다시 확인해서 기준을 넘으면 바로 포함합니다.</li>
      <li>기준 밖 캐릭터는 랭킹 · 통계 · 검색에 나오지 않습니다. 추적 중인 캐릭터가 기준 밖으로 밀려나면 "검색되지 않습니다"로 표시됩니다.</li></ul>`)
  + sec('갱신 시간', `
    <p>공식 사이트는 <b>매일 10~12시</b>에 전날 기준 데이터로 갱신됩니다. 이 사이트는 <b>10~12시에 기록된 그 데이터를 바탕으로</b> 수집하므로, 화면의 <b>기준일은 어제 날짜</b>입니다.</p>
    <ul><li>자동 수집: 매일 <b>12:05</b> (공식 사이트 갱신이 늦은 날은 12:35 · 13:05 · 14:05에 다시 확인)</li>
      <li>새벽 <b>05:00</b>에도 한 번 더 확인합니다. 전날 수집이 실패했으면 이때 다시 수집하고, 이미 수집했으면 바로 끝납니다.</li>
      <li>수집 전에 상위 캐릭터 값이 어제와 그대로인지 확인해서, 공식 사이트가 아직 갱신되지 않았으면 옛 데이터를 저장하지 않고 다음 시간에 다시 시도합니다.</li>
      <li>수집에는 1~2시간 정도 걸리고, 끝나면 사이트가 자동으로 바뀝니다. 그동안에는 전날 데이터가 보입니다.</li>
      <li>일별 기록 · 변경 이력은 최근 45일까지 보관합니다.</li></ul>`)
  + sec('메뉴', `
    <dl class="hdl">
      <dt>캐릭터</dt><dd>[검색]으로 찾은 캐릭터 1명의 정보 — 전투력 · 업적 · 마스터리 · 전문화 일별 그래프, 마스터리 11종 입력, 통합 레벨, 변경 내역. [화면 초기화]로 표시 중인 캐릭터와 최근 본 캐릭터를 지웁니다(추적 · 메모는 그대로).</dd>
      <dt>길드</dt><dd>길드명으로 찾기 → 월드 · 서버별 길드 목록. 길드원 수, 신규 가입 · 탈퇴(7일/30일/전체), 평균 전투력 · 마스터리 · 전문화, 직업 구성, 길드원 표, [+ 길드원 모두 추적]. 월드 · 서버를 옮긴 길드원과 행방 불명 길드원도 보여줍니다. 길드마다 <b>코멘트</b>를 남길 수 있습니다(이 브라우저에만 저장 · 백업에 포함).</dd>
      <dt>랭킹</dt><dd>대표 마스터리 또는 전투력 순위 — 전체 월드 / 월드 / 서버, 직업 필터, 닉네임 · 길드 찾기. 전문화 레벨도 함께 표시합니다.</dd>
      <dt>TOP 20</dt><dd>대표 마스터리 TOP 20과 전투력 TOP 20.</dd>
      <dt>통계</dt><dd>캐릭터 수 · 평균 · 최고, 전투력 · 마스터리 · 전문화 분포, 직업 · 무기 통계, 서버별 비교, 순위 컷.</dd>
      <dt>변경 이력</dt><dd>위쪽 소메뉴로 <b>변경 목록</b> · <b>이전 추적</b> · <b>세탁 의심</b> · <b>행방 불명</b> · <b>연관 추정</b>을 나눠 봅니다(소메뉴에 건수 표시). 기간 · 월드 · 서버 · 찾기는 모든 소메뉴에 같이 적용되고, 소메뉴마다 종류 · 확실도 · 단계 · 비교 대상 · 정렬 필터가 따로 있습니다. 각 화면 설명은 [이 화면 설명]을 눌러 펼칩니다. 월드 · 서버 이전은 스토브 공지에 나온 <b>이전 기간</b>(+다음 날 수집분)에 대상 월드 · 서버에서 옮긴 것만 인정합니다. 일정은 월초(주요 일정 캘린더) · 평시 7일마다 · 이전 기간 7일 전부터 매일 공지사항으로 확인합니다. 평시에는 닉네임 변경만, 이전 기간에는 이전 · 세탁 의심까지 찾습니다(위쪽 상태 표시). 세탁 의심 카드에는 <b>의심 이유</b>(이전 · 닉네임 · 길드 · 의상 변경, 반복 횟수, 같은 캐릭터 판정)가 적혀 있습니다. 변경 목록은 매일 수집 때 닉네임 · 길드 · 월드 · 서버가 바뀐 캐릭터 목록(최근 수집일 / 7일 / 30일 / 전체). 이전 추적에는 월드 · 서버를 옮긴 캐릭터를 자동으로 따라가서 옮긴 뒤 닉네임 · 길드 변화를 보여줍니다. 이어 붙인 결과는 <b>확실</b> / <b>유력</b>으로 구분합니다. 월드 · 서버 필터, 이전 닉네임으로도 찾기(지금 그 이름을 쓰는 다른 캐릭터와 구분 표시), 캐릭터를 산 뒤 관련 닉네임으로 바꾼 경우를 찾는 <b>닉네임 연관 추정(참고)</b>, 월드 · 서버를 옮기며 닉네임 · 길드 · 의상을 바꾼 <b>이전 세탁 의심</b>과 <b>행방 불명</b> 캐릭터 목록이 있습니다.</dd>
      <dt>드랍율</dt><dd>게임 클라이언트 데이터로 만든 몬스터 드랍표 · 상자 내용물 확률표입니다. 아이템 · 몬스터 · 상자 · 사냥터 이름으로 찾고 출처(몬스터/상자), 등급 · 사냥터 · 몬스터 구분으로 좁힐 수 있습니다. 아이템을 누르면 드랍율이 가장 높은 몬스터, 1,000마리당 기대 개수가 가장 많은 몬스터(몬스터 효율), 일반 · 정예를 고르게 잡을 때 가장 많이 나오는 사냥터(사냥터 효율)를 보여 줍니다. 게임 패치 뒤에는 bat\\4_드랍DB만들기.bat 로 다시 만들어 올리세요.</dd>
      <dt>경험치 계산기</dt><dd>사냥 결과 창 캡처를 끌어다 놓거나 Ctrl+V로 붙여넣으면 사냥터 · 사냥 시간 · M 경험치를 읽어 1분당 · 1시간당 경험치를 기록하고, 가장 효율 좋은 사냥터를 ★로 표시합니다. 사냥터 이름 앞뒤에 잘못 읽힌 글자는 자동으로 떼어냅니다. 잘못 읽은 기록은 [수정]으로 고칠 수 있습니다.</dd>
      <dt>통합레벨 계산기</dt><dd>내 · 상대 통합 레벨을 넣으면 PvP 레벨 차이 보정(피해량 · 치명타 · 명중 · 상태이상)을 보여줍니다. 무기 11종 레벨 · 경험치 %로 내 통합 레벨을 계산하고, 상대는 무기 레벨만으로 나올 수 있는 통합 레벨과 확률을 추정합니다. 추적 캐릭터의 마스터리를 불러올 수 있습니다.</dd>
      <dt>추적</dt><dd>추적 등록한 캐릭터 관리 — 위쪽 소메뉴로 <b>캐릭터 목록</b>(20명씩 쪽 넘김) · <b>길드별</b>(길드로 묶어 인원 · 평균/최고 전투력, 누르면 그 길드원만 목록) · <b>종합 현황</b> · <b>상세</b>(이전/다음으로 넘겨 보기)를 나눠 봅니다. 캐릭터명 · 길드명 찾기, 길드 · 월드 필터와 정렬, 목록 · 종합 현황 · 상세, 닉네임 · 길드 변경 이력, 여러 명 선택 해제.</dd>
    </dl>`)
  + sec('캐릭터 추적 방식 (닉네임 변경 · 월드 · 서버 이전)', `
    <p>공식 사이트에는 캐릭터 고유 번호가 없어서, 매일 수집 때 <b>어제 있다가 오늘 사라진 캐릭터</b>와 <b>오늘 처음 보이는 캐릭터</b>의 수치를 비교해 같은 캐릭터를 찾습니다.</p>
    <table class="htbl"><tr><th>비교 항목</th><th>같은 캐릭터로 보는 범위</th></tr>
      <tr><td>직업 · 무기 종류</td><td>보지 않음 (언제든 자유롭게 바꿀 수 있음)</td></tr>
      <tr><td>업적점수</td><td>줄지 않고 하루 1% 이내로 늘어남 (실제로는 대부분 하루 0.1% 안팎)</td></tr>
      <tr><td>마스터리</td><td>무기 종류와 상관없이 레벨 묶음(높은 순 3개)으로 비교 — 가장 높은 레벨이 2 넘게 낮아지거나 많이 오르면, 또는 3개 중 2개 이상이 어긋나면 다른 캐릭터 (1개는 마스터리 체인지 등으로 봐줌)</td></tr>
      <tr><td>비교할 값이 없는 캐릭터</td><td>업적점수 · 전문화 · 마스터리가 모두 비어 있으면 전투력만으로는 가릴 수 없어, 이름이 닮은 경우에만 유력 후보로 표시</td></tr>
      <tr><td>유력 후보 겹침</td><td>한 캐릭터는 점수 높은 2건까지만 유력 후보로 표시 (같은 캐릭터가 여러 줄 나오지 않게)</td></tr>
      <tr><td>전문화</td><td>줄지 않고 하루 2 이내로 오름</td></tr>
      <tr><td>전투력</td><td>−40% ~ +5%(하루 1%씩 더) — 장비 교체로 크게 떨어지기도 함</td></tr>
      <tr><td>서버 · 월드</td><td>이전 기간이 아니면 같아야 함</td></tr></table>
    <p class="mut">실측(가르바나 전투력 20만 이상 371명, 이틀 간격): 위 범위로 370명이 자기 자신만 찾았고, 다른 캐릭터와 겹친 4명도 점수 1등이 모두 본인이었습니다.</p>
    <ul><li><b>확실</b>: 위 범위에 맞는 캐릭터가 <b>서로 한 명뿐</b>이거나, 여럿이어도 서로 1등이고 2등과 점수 차이가 뚜렷할 때 같은 캐릭터로 이어 붙입니다. 이름 · 월드 · 서버 · 직업이 모두 바뀌어도 찾습니다. 추적 · 메모도 새 이름으로 자동으로 옮겨집니다.</li>
      <li><b>이름 넘겨받기</b>: 계정 매매 · 닉네임 맞바꾸기로 <b>다른 캐릭터가 같은 이름</b>을 쓰게 되면(업적점수 · 전문화가 줄어드는 등) 예전 기록을 떼어 내 '<b>이름(예전)</b>'으로 두고, 예전 캐릭터의 새 이름을 찾아 이어 붙입니다.</li>
      <li>업적점수가 0인 캐릭터는 비교할 값이 적어 <b>유력</b>으로만 표시합니다.</li>
      <li><b>유력</b>: 맞는 후보가 여럿이거나 일부 값이 조금 다를 때는 단정하지 않고 [변경 이력]에 유력으로만 표시합니다. 추적 중인 캐릭터라면 [추적] 화면에 후보가 나오고 [이 캐릭터로 바꾸기]로 직접 옮길 수 있습니다.</li>
      <li>사라진 뒤 <b>14일 안</b>에 다시 나타나면 이어 붙입니다. 옮긴 곳에서 수집 기준(구월드 17만 · 신월드 500위) 밖이면 기준 안으로 들어온 날 찾습니다.</li></ul>`)
  + sec('월드 · 서버 이전 세탁 추적', `
    <p>월드 · 서버를 옮기면서 닉네임 · 길드 · 의상까지 바꿔 다른 캐릭터처럼 보이게 하는 경우(세탁)를 찾아 [변경 이력]의 <b>이전 세탁 의심</b>에 보여줍니다.</p>
    <ul><li>위 비교 항목에 더해 <b>의상(코스튬)</b> 정보도 비교합니다.</li>
      <li>사라진 캐릭터는 <b>14일 동안</b> 옮긴 곳을 찾습니다. 수집 기준 밖으로 옮겨도 새로 나타난 캐릭터는 <b>모두</b> 비교합니다.</li>
      <li>한 번 이전이 확인된 캐릭터는 <b>30일 동안</b> 수집 기준과 관계없이 계속 수집합니다.</li>
      <li>세탁 의심 단계: ${ldBadge('높음', '')} 이전 + 닉네임 변경 + 길드나 의상까지 변경, 또는 최근 이전 · 닉네임 변경을 2번 이상 · ${ldBadge('보통', '')} 이전 + 닉네임 변경 · ${ldBadge('낮음', '')} 닉네임은 그대로 두고 이전 + 길드 변경. 이전만 하고 아무것도 안 바꾼 캐릭터는 넣지 않습니다. 확실 / 유력은 같은 캐릭터라는 판정의 확실도입니다.</li>
      <li><b>행방 불명</b>: 사라졌지만 14일 안에 같은 캐릭터를 아직 찾지 못한 캐릭터입니다. 삭제됐거나 순위 밖으로 밀려난 경우일 수도 있습니다.</li></ul>`)
  + sec('알아둘 점', `
    <ul><li>추적 · 메모 · 마스터리 입력 · 경험치 기록은 <b>이 브라우저에만</b> 저장됩니다. 다른 기기로 옮기려면 [캐릭터] · [추적] 아래 [백업 저장] / [백업 불러오기]를 쓰세요.</li>
      <li>닉네임 변경은 업적점수 · 무기별 마스터리 · 전문화 · 전투력이 이어지는 캐릭터가 확실할 때만 자동으로 연결합니다(잘못 연결 방지). 못 따라가면 [추적]의 [닉네임/월드]로 직접 바꾸세요.</li>
      <li>공식 공개 API가 아니라 공식 사이트가 쓰는 데이터를 이용합니다. 공식 사이트가 바뀌면 수정이 필요할 수 있습니다.</li>
      <li>버전 ${VERSION}</li></ul>`)
  + `</div>`;
}

/* ============================================================ TOP 20 */
let TOPTAB = lsEnum('l9toptab', ['ml', 'bp'], 'ml');   // 휴대폰: TOP 20 두 순위 중 보이는 쪽
async function pageTop(){
  if(!readyWorlds().length) return noData();
  const [bp, ml] = await Promise.all([sorted('bp', ''), sorted('ml', '')]);
  const podium = (list, by) => {
    const p = list.slice(0, 3), order = [0, 1, 2];
    return `<div class="podium">${order.map(i => p[i] ? `<button class="podi p${i + 1}" data-act="char" data-w="${p[i][C.w]}" data-n="${esc(p[i][C.n])}">
      <div class="pn">${i + 1}</div><div class="pnm">${esc(p[i][C.n])}</div><div class="pw">${esc(wName(p[i][C.w]))} ${serverLabel(p[i][C.s])} · ${esc(jobName(p[i][C.j]))}</div>
      <div class="pv">${by === 'bp' ? nf(p[i][C.bp]) : nf(p[i][C.ml])}</div><div class="psub">${by === 'bp' ? '전투력' : esc(mname(mcode(p[i][C.mc])))}</div></button>` : '<div></div>').join('')}</div>`;
  };
  const table = (list, by) => `<div class="toplist"><table class="rk">` + list.slice(3, 20).map((r, k) => {
    const i = k + 3;
    return `<tr class="rkrow ${isTracked(r) ? 'mine' : ''}" data-act="char" data-w="${r[C.w]}" data-n="${esc(r[C.n])}"><td class="no">${i + 1}</td>
      <td class="l"><div class="nm">${esc(r[C.n])}</div><div class="sub">${esc(wName(r[C.w]))} ${serverLabel(r[C.s])} · ${esc(jobName(r[C.j]))}</div></td>
      <td class="tv"><span class="big">${by === 'bp' ? nf(r[C.bp]) : nf(r[C.ml])}</span><div class="sub">${by === 'bp' ? '전투력' : esc(mname(mcode(r[C.mc])))}</div></td></tr>`;
  }).join('') + '</table></div>';
  return `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">TOP 20 탑랭커 <em style="margin-left:10px">${esc(scopeName())}</em></span>
      <span style="margin-left:auto;font-size:12px;color:var(--dim)">기준일 ${esc(D.meta.date)}</span></div>
    ${partialNote()}<div class="ctrls">${scopeCtrls()}</div>
    <div class="toptab">${seg('top-tab', TOPTAB, [['ml', '대표 마스터리 TOP 20'], ['bp', '전투력 TOP 20']])}</div>
    <div class="tops" data-tab="${esc(TOPTAB)}">
      <div class="tml"><div class="sec tsec" style="border-top:0"><span class="tbadge">마스터리</span>대표 마스터리 TOP 20 <small>같은 레벨이면 전투력 순</small></div>${podium(ml, 'ml')}${table(ml, 'ml')}</div>
      <div class="tbp"><div class="sec tsec" style="border-top:0"><span class="tbadge">전투력</span>전투력 TOP 20</div>${podium(bp, 'bp')}${table(bp, 'bp')}</div>
    </div></section>`;
}

/* ============================================================ 통계 */
async function pageStats(){
  if(!readyWorlds().length) return noData();
  const rows = await scopeRows();
  if(!rows.length) return blank('데이터가 없습니다', '다른 범위를 선택하세요');
  const bps = rows.map(r => r[C.bp]).filter(v => v != null).sort((a, b) => b - a);
  const mls = rows.map(r => r[C.ml]).filter(v => v != null);
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const med = bps.length ? bps[Math.floor(bps.length / 2)] : null;
  const sps = rows.map(r => r[C.sp]).filter(v => v != null), spMed = sps.length ? sps.slice().sort((a, b) => a - b)[Math.floor(sps.length / 2)] : null;
  const kpis = [['캐릭터 수', nf(rows.length), '명'], ['평균 전투력', nf(Math.round(avg(bps))), '중앙값 ' + nf(med)], ['최고 전투력', nf(bps[0]), ''],
    ['평균 대표 마스터리', avg(mls) ? avg(mls).toFixed(1) : '--', '최고 ' + nf(Math.max(...mls))], ['평균 전문화', sps.length ? avg(sps).toFixed(1) : '--', '최고 ' + nf(Math.max(...sps)) + ' · 중앙값 ' + nf(spMed)],
    ['직업 수', nf(new Set(rows.map(r => r[C.j])).size), '']];
  // 직업 통계
  const jm = new Map();
  for(const r of rows){ const o = jm.get(r[C.j]) || {c:0, bp:0, ml:0}; o.c++; o.bp += r[C.bp] || 0; o.ml += r[C.ml] || 0; jm.set(r[C.j], o); }
  const jobRows = [...jm].map(([j, o]) => ({nm: jobName(j), c: o.c})).sort((a, b) => b.c - a.c);
  // 대표 무기
  const wm = new Map();
  for(const r of rows){ const c = mcode(r[C.mc]); if(!c) continue; const o = wm.get(c) || {c:0, ml:0}; o.c++; o.ml += r[C.ml] || 0; wm.set(c, o); }
  const wRows = [...wm].map(([c, o]) => ({nm: mname(c), c: o.c})).sort((a, b) => b.c - a.c);
  // 서버별 비교 (월드 범위일 때만)
  let cmp = '';
  if(SC.scope === 'world'){
    const m = new Map(); for(const r of rows){ const o = m.get(r[C.s]) || {c:0, bp:0}; o.c++; o.bp += r[C.bp] || 0; m.set(r[C.s], o); }
    cmp = hbars([...m].sort((a, b) => a[0] - b[0]).map(([s, o]) => ({nm: serverLabel(s), c: o.c, a: krShort(o.bp / o.c)})), {head: ['인원', '평균 전투력']});
  }
  // 순위 컷
  const cuts = [1, 10, 50, 100, 300, 500, 1000, 3000, 5000, 10000].filter(n => n <= bps.length);
  const mlsS = mls.slice().sort((a, b) => b - a);
  const cutT = `<table class="cuts"><tr><th>순위</th>${cuts.map(n => `<th style="text-align:center">${nf(n)}위</th>`).join('')}</tr>
    <tr><td>전투력</td>${cuts.map(n => `<td class="num">${nf(bps[n - 1])}</td>`).join('')}</tr>
    <tr><td>대표 마스터리</td>${cuts.map(n => `<td class="num">${nf(mlsS[n - 1])}</td>`).join('')}</tr></table>`;
  return `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">통계 <em style="margin-left:10px">${esc(scopeName())}</em></span>
      <span style="margin-left:auto;font-size:12px;color:var(--dim)">기준일 ${esc(D.meta.date)} · ${critText()}</span></div>
    ${partialNote()}<div class="ctrls">${scopeCtrls()}</div>
    <div class="kpis">${kpis.map(([l, v, s]) => `<div class="kpi"><div class="lb">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('')}</div>
    <div class="sgrid">
      <div><div class="st">전투력 인원 분포 <small>막대에 마우스를 올리면 구간·인원</small></div>${vhist(binsOf(bps, 18), v => krShort(v), '', '#5ec8ff')}</div>
      <div><div class="st">대표 마스터리 레벨 분포</div>${vhist(binsOf(mls, 16), v => String(v), '레벨', '#ffc857')}</div>
      <div><div class="st">전문화 레벨 분포</div>${vhist(binsOf(sps, 16), v => String(v), '레벨', '#c3a6ff')}</div>
      <div><div class="st">전문화 레벨 구간</div>${hbars(spBands(sps), {head: ['인원', '비율'], color: '#c3a6ff'})}</div>
      <div><div class="st">직업 통계</div>${hbars(jobRows, {head: ['인원', '비율'], color: '#6effa8'})}</div>
      <div><div class="st">대표 마스터리 무기</div>${hbars(wRows, {head: ['인원', '비율'], color: '#ff7ac8'})}</div>
      ${cmp ? `<div class="full"><div class="st">서버별 비교</div>${cmp}</div>` : ''}
      <div class="full"><div class="st">순위 컷</div><div class="tbl" style="margin:0">${cutT}</div></div>
    </div></section>`;
}

/* ============================================================ 경험치 계산기 */
// 캡처 1장 = 기록 1개 (사냥터 · 사냥 시간 · M 경험치). 기록은 이 브라우저에 저장.
const EX = {queue: [], edit: null, chart: 'ph'};
const expRecs = () => (ST.expr ||= []);
function fmtDur(secs){
  secs = Math.round(secs || 0);
  const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60;
  return [h ? h + '시간' : '', m ? m + '분' : '', s ? s + '초' : ''].filter(Boolean).join(' ') || '0초';
}
function expStats(){
  const by = new Map();
  for(const r of expRecs()){
    const bp = basePlace(r.place);
    const o = by.get(bp) || {place: bp, exp: 0, secs: 0, n: 0, best: 0};
    o.exp += r.exp; o.secs += r.secs; o.n++; o.best = Math.max(o.best, r.exp / r.secs * 3600);
    by.set(bp, o);
  }
  const places = [...by.values()].map(o => ({...o, ph: o.exp / o.secs * 3600, pm: o.exp / o.secs * 60})).sort((a, b) => b.ph - a.ph);
  return {places, best: places[0] || null};
}
function expBars(places, k){
  if(!places.length) return '<div class="nodata">기록이 쌓이면 표시됩니다</div>';
  const mx = Math.max(...places.map(p => p[k]), 1);
  return places.map((p, i) => `<div class="hb eb ${i === 0 ? 'top' : ''}" title="${esc(p.place)} · ${p.n}회 · ${fmtDur(p.secs)}">
    <span class="nm">${i === 0 ? '★ ' : ''}${esc(p.place)}</span><span class="tr"><b style="width:${(p[k] / mx * 100).toFixed(1)}%"></b></span>
    <span class="c">${esc(krShort(p[k]))}</span><span class="a">${p.n}회</span></div>`).join('');
}
function expTrend(k){
  const rs = expRecs().slice().sort((a, b) => a.at < b.at ? -1 : 1);
  if(!rs.length) return '<div class="nodata">기록이 쌓이면 표시됩니다</div>';
  const best = expStats().best?.place;
  const W = 760, H = 230, L = 64, R = W - 10, T = 14, B = H - 40;
  const vals = rs.map(r => r.exp / r.secs * (k === 'ph' ? 3600 : 60));
  const mx = Math.max(...vals) * 1.1 || 1;
  const bw = Math.min(46, (R - L) / rs.length);
  const places = [...new Set(rs.map(r => basePlace(r.place)))];
  const sameDay = new Set(rs.map(r => r.at.slice(0, 10))).size === 1;
  let g = '';
  for(let i = 0; i <= 4; i++){ const y = T + (B - T) * i / 4; g += `<line x1="${L}" x2="${R}" y1="${y}" y2="${y}" stroke="rgba(var(--c),.12)"/><text x="${L - 6}" y="${y + 4}" class="ax" text-anchor="end">${esc(krShort(mx * (1 - i / 4)))}</text>`; }
  const bars = rs.map((r, i) => {
    const v = vals[i], h = (B - T) * v / mx, x = L + i * ((R - L) / rs.length) + ((R - L) / rs.length - bw) / 2;
    const col = PAL[places.indexOf(basePlace(r.place)) % PAL.length];
    return `<rect x="${x.toFixed(1)}" y="${(B - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${col}" opacity="${basePlace(r.place) === best ? 1 : .7}"><title>${esc(r.at.slice(5, 16).replace('T', ' '))} · ${esc(r.place)} · ${esc(krNum(v))}</title></rect>
      ${rs.length <= 14 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${B + 14}" class="ax" text-anchor="middle">${esc(sameDay ? r.at.slice(11, 16) : r.at.slice(5, 10))}</text>` : ''}`;
  }).join('');
  return `<svg class="osc" viewBox="0 0 ${W} ${H}" role="img"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="rgba(var(--c),.03)" stroke="rgba(var(--c),.35)"/>${g}${bars}</svg>
    <div class="legend">${places.map((p, i) => `<span><i style="background:${PAL[i % PAL.length]}"></i>${esc(p)}${p === best ? ' ★' : ''}</span>`).join('')}</div>`;
}
// 예전에 잘못 읽힌 사냥터 이름('심연 1층')을 알려진 이름('태고의 심연 1층')으로 고침
function fixExpPlaces(){
  let ch = false;
  for(const r of expRecs()){ const b = basePlace(r.place), v = cleanPlace(b);
    if(v !== b && PLACES.includes(v)){ r.place = v + r.place.slice(b.length); ch = true; } }
  if(ch) saveStore();
}
function pageExp(){
  fixExpPlaces();
  const {places, best} = expStats();
  const rs = expRecs().slice().sort((a, b) => a.at < b.at ? 1 : -1);
  const e = EX.edit ? expRecs().find(r => r.id === EX.edit) : null;
  const kk = EX.chart, kl = kk === 'ph' ? '1시간당' : '1분당';
  return `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">경험치 계산기</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">사냥 결과 캡처 → 사냥터 · 1분당 · 1시간당 경험치 (M 경험치 기준)</span></div>
    <div class="expg">
      <div>
        <button class="drop" data-act="exp-file" id="expDrop"><b>사냥 결과 캡처를 여기에 끌어다 놓기</b><br>또는 <b>Ctrl + V</b> 붙여넣기 · 누르면 파일 선택 (여러 장 가능)<br><span style="font-size:11px">사냥터 · 사냥 시간 · M 경험치를 읽어 자동으로 기록합니다</span></button>
        ${EX.queue.length ? `<div class="shots">${EX.queue.map((s, i) => `<div class="shot ${s.ok ? 'ok' : s.fail ? 'bad' : ''}"><img src="${s.url}" alt="캡처 ${i + 1}"><div class="cap"><span>${esc(s.state)}</span></div></div>`).join('')}</div>` : ''}
        <div class="sec" style="margin:14px -16px 12px;border-bottom:1px solid var(--line2)">${e ? '기록 수정' : '직접 입력'} <small>캡처를 잘못 읽었으면 표에서 [수정]</small></div>
        <div class="efields">
          <div class="f"><label>사냥터</label><input id="exPlace" value="${esc(e?.place || '')}" placeholder="예: 그림자 숲"></div>
          <div class="f"><label>획득 경험치 (M)</label><input id="exGain" inputmode="decimal" value="${e ? esc(e.exp) : ''}" placeholder="예: 678,513,354 또는 6.8억"></div>
        </div>
        <div class="f" style="margin-top:10px"><label>사냥 시간</label>
          <div class="tsplit"><input id="exH" inputmode="numeric" value="${e ? Math.floor(e.secs / 3600) || '' : ''}" placeholder="시간"><input id="exM" inputmode="numeric" value="${e ? Math.floor(e.secs % 3600 / 60) || '' : ''}" placeholder="분"><input id="exS" inputmode="numeric" value="${e ? e.secs % 60 || '' : ''}" placeholder="초"></div></div>
        <div style="display:flex;gap:8px;margin-top:6px">${e ? `<button class="btn pri" data-act="exp-save">수정 저장</button><button class="btn" data-act="exp-cancel">취소</button>` : `<button class="btn pri" data-act="exp-save">기록 추가</button>`}<button class="btn" data-act="exp-reset">초기화</button></div>
      </div>
      <div>
        <div class="ebox main best"><div class="lb">가장 효율 좋은 사냥터</div>
          ${best ? `<div class="kr">★ ${esc(best.place)}</div><div class="raw" style="color:var(--ink)">1시간당 <b class="hi">${esc(krNum(best.ph))}</b></div><div class="raw" style="color:var(--ink)">1분당 <b class="hi">${esc(krNum(best.pm))}</b></div>
            <div class="raw">${best.n}회 · 합계 ${fmtDur(best.secs)} · 획득 ${esc(krShort(best.exp))}</div>${places.length > 1 ? `<div class="raw">2위 ${esc(places[1].place)}보다 ${((best.ph / places[1].ph - 1) * 100).toFixed(1)}% 높음</div>` : ''}`
            : '<div class="kr" style="font-size:18px;color:var(--dim)">캡처를 올리면 계산합니다</div>'}</div>
        <div class="st" style="margin-top:16px">사냥터별 ${kl} 경험치 <small>사냥 시간 가중 평균</small>${seg('exp-chart', kk, [['ph', '1시간당'], ['pm', '1분당']])}</div>
        ${expBars(places, kk)}
      </div>
    </div>
    <div class="sec">기록 <small>${rs.length}건 · 최신순</small>${rs.length ? '<button class="mini-btn" data-act="exp-clearall" style="margin-left:10px">전체 삭제</button>' : ''}</div>
    <div class="tbl" style="margin:0;border:0"><table class="rk extbl"><tr><th>날짜</th><th class="l">사냥터</th><th>사냥 시간</th><th>획득 경험치</th><th>1분당</th><th>1시간당</th><th></th></tr>
      ${rs.map(r => { const ph = r.exp / r.secs * 3600, pm = r.exp / r.secs * 60, top = best && basePlace(r.place) === best.place;
        return `<tr class="${top ? 'mine' : ''}"><td class="dg" style="font-size:16px">${esc(r.at.slice(5, 16).replace('T', ' '))}</td><td class="l"><span class="nm">${esc(r.place)}</span></td>
          <td>${fmtDur(r.secs)}</td><td>${esc(krNum(r.exp))}</td><td><span class="big" style="font-size:18px">${esc(krNum(pm))}</span></td><td><span class="big">${esc(krNum(ph))}</span></td>
          <td style="white-space:nowrap"><button class="mini-btn" data-act="exp-edit" data-id="${esc(r.id)}">수정</button> <button class="mini-btn" data-act="exp-del" data-id="${esc(r.id)}">삭제</button></td></tr>`; }).join('')
        || '<tr><td colspan="7" class="emptyrow">아직 기록이 없습니다</td></tr>'}</table></div>
    <div class="sec">기록별 ${kl} 경험치 <small>색 = 사냥터 · ★ = 가장 효율 좋은 사냥터</small></div>
    <div style="padding:14px 16px">${expTrend(kk)}</div>
  </section>`;
}
function parseNum(s){
  s = String(s || '').replace(/[,\s]/g, '').trim(); if(!s) return null;
  let m = s.match(/^(-?\d+(?:\.\d+)?)(조|억|만)?$/);
  if(m){ return Number(m[1]) * ({'조':1e12, '억':1e8, '만':1e4}[m[2]] || 1); }
  let total = 0, ok = false;
  for(const [u, v] of [['조', 1e12], ['억', 1e8], ['만', 1e4]]){ const x = s.match(new RegExp('(\\d+(?:\\.\\d+)?)' + u)); if(x){ total += Number(x[1]) * v; ok = true; s = s.replace(x[0], ''); } }
  if(ok){ if(/^\d+$/.test(s)) total += Number(s); return total; }
  return null;
}
/* 사냥 결과 캡처 글자 → {place, secs, exp} */
function parseExpText(text){
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
  const out = {place: '', secs: 0, exp: null};
  for(const l of lines){
    const t = l.replace(/\s+/g, '');
    if(!out.secs && /\d+(시간|분|초)/.test(t) && !/exp/i.test(t)){
      const h = t.match(/(\d+)시간/), m = t.match(/(\d+)분/), s = t.match(/(\d+)초/);
      out.secs = (h ? +h[1] * 3600 : 0) + (m ? +m[1] * 60 : 0) + (s ? +s[1] : 0);
      continue;
    }
    if(out.exp == null && /e\s*x\s*p/i.test(l)){
      const x = l.replace(/^.*?e\s*x\s*p/i, '').match(/\d[\d,.\s]*\d|\d/);
      if(x) out.exp = Number(x[0].replace(/\D/g, ''));
      continue;
    }
    if(!out.place && /[가-힣]{2,}/.test(l) && !/(분|초|시간)\s*\d|\d\s*(분|초)/.test(l)){
      const m = l.match(/[가-힣][가-힣A-Za-z0-9 ()·'-]*[가-힣A-Za-z0-9)]/);
      if(m) out.place = m[0].trim();
    }
  }
  if(out.exp > 1e15) out.exp = null;     // 말이 안 되는 큰 숫자는 인식 실패로 처리
  if(out.secs > 1e7) out.secs = 0;
  if(out.exp == null){ // "Exp" 글자를 못 읽은 경우: (0.0238%) 처럼 % 가 붙은 첫 숫자
    for(const l of lines){ const x = l.match(/(\d[\d,.]{3,})\s*\(\s*[\d.]+\s*%/); if(x){ out.exp = Number(x[1].replace(/\D/g, '')); break; } }
    if(out.exp > 1e15) out.exp = null;
  }
  return out;
}
let TESS = null;
function loadTess(){
  if(TESS) return TESS;
  TESS = new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F'; s.crossOrigin = 'anonymous';
    s.onload = async () => { try{ ok(await Tesseract.createWorker('kor+eng')); }catch(e){ bad(e); } };
    s.onerror = () => bad(new Error('글자 인식 도구를 불러오지 못했습니다 (인터넷 연결 확인)'));
    document.head.appendChild(s);
  });
  TESS.catch(() => { TESS = null; });
  return TESS;
}
async function scaled(file, k){
  const img = await createImageBitmap(file);
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
/* 캡처에서 읽은 사냥터 이름 정리: 아이콘 등이 글자로 잘못 읽혀 앞뒤에 붙는 한 글자('이 어둠의 숲')를 떼고,
   이미 기록한 사냥터 이름으로 끝나면 그 이름으로 맞춤 */
function cleanPlace(p){
  let t = String(p || '').replace(/[|_~`'"·.,:;!?<>\[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim();
  let parts = t.split(' ');
  while(parts.length > 1 && parts[0].length === 1 && parts.slice(1).join('').length >= 2) parts.shift();
  while(parts.length > 1 && parts[parts.length - 1].length === 1 && !/[가-힣]/.test(parts[parts.length - 1])) parts.pop();
  t = parts.join(' ').replace(/^[^가-힣A-Za-z]+/, '').trim();
  t = t.replace(/(\d)\s*[충총증]$/, '$1층').replace(/(\d)\s*[충총증](\s)/, '$1층$2');   // '1충' → '1층' (자주 틀리는 글자)
  const sp = x => x.replace(/\s/g, '');
  const T = sp(t);
  const known = [...new Set(expRecs().map(r => basePlace(r.place)).concat(PLACES))].filter(x => x && x !== '알 수 없는 사냥터').sort((a, b) => b.length - a.length);
  for(const k of PLACES){ if(T === sp(k)) return k; }
  if(T.length >= 3){ const l = PLACES.filter(k => sp(k).endsWith(T)); if(l.length === 1) return l[0]; }   // 알려진 이름의 뒷부분만 읽힘
  for(const k of known){ if(T === sp(k)) return k; }                                      // 띄어쓰기만 다름
  for(const k of known){ if(T.endsWith(sp(k)) && T.length - sp(k).length <= 3) return k; }  // 앞에 잡글자
  // 앞부분을 못 읽음 ('심연 1층' → '태고의 심연 1층'): 그렇게 끝나는 사냥터가 하나뿐일 때만
  if(T.length >= 3){ const l = PLACES.concat(known).filter((k, i, a) => a.indexOf(k) === i && sp(k).endsWith(T) && sp(k) !== T); if(l.length === 1) return l[0]; }
  for(const k of known){ if(T.length >= 4 && lev(T, sp(k)) <= 1) return k; }               // 한 글자 틀림
  return t;
}
// 알려진 사냥터 이름 (캡처에서 일부만 읽혔을 때 맞춰 줌). 기록한 사냥터 이름도 함께 씀
const PLACES = ['태고의 심연 1층', '태고의 심연 2층', '에르바노크', '그림자 숲'];
function lev(a, b){ const m = a.length, n = b.length; if(Math.abs(m - n) > 1) return 9; const d = Array.from({length: m + 1}, (_, i) => [i]); for(let j = 1; j <= n; j++) d[0][j] = j;
  for(let i = 1; i <= m; i++) for(let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
// 두 번 읽은 결과 중 더 나은 사냥터 이름: 알려진 이름과 맞는 쪽 → 한글이 더 많은 쪽
function bestPlace(list){
  const c = list.filter(Boolean).map(x => ({raw: x, v: cleanPlace(x)}));
  if(!c.length) return '';
  const known = new Set(PLACES.concat(expRecs().map(r => basePlace(r.place))));
  const hit = c.filter(x => known.has(x.v)); if(hit.length) return hit.sort((a, b) => b.v.length - a.v.length)[0].v;
  return c.sort((a, b) => (b.v.match(/[가-힣]/g) || []).length - (a.v.match(/[가-힣]/g) || []).length)[0].v;
}
const basePlace = p => String(p || '').replace(/-\d+$/, '');
function uniqPlace(p){
  // 같은 사냥터를 다시 올리면 '그림자 숲-1', '그림자 숲-2' … 로 번호를 붙여 따로 기록
  p = basePlace(p.trim());
  const used = new Set(expRecs().map(r => r.place));
  if(!used.has(p)) return p;
  let i = 1; while(used.has(`${p}-${i}`)) i++;
  return `${p}-${i}`;
}
function addRec(place, exp, secs){
  const r = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19), place: uniqPlace(cleanPlace(place) || '알 수 없는 사냥터').slice(0, 100), exp, secs};
  expRecs().push(r); saveStore(); return r;
}
async function addShots(files){
  files = [...files].filter(f => f.type.startsWith('image/')).slice(0, 10);
  if(!files.length) return;
  if(route() !== 'exp') location.hash = '#exp';
  const items = files.map(f => ({url: URL.createObjectURL(f), file: f, state: '읽는 중…'}));
  EX.queue = items.concat(EX.queue).slice(0, 12);
  await render();
  let w;
  try{ w = await loadTess(); }catch(e){ items.forEach(s => { s.state = '읽기 실패 — 직접 입력'; s.fail = true; }); toast(e.message); render(); return; }
  for(const s of items){
    try{
      // 원본과 2배 확대본을 모두 읽어서 더 정확한 쪽을 씀 (사냥터 이름 앞부분이 빠지는 경우 대비)
      const p1 = parseExpText((await w.recognize(s.file)).data.text);
      const p2 = parseExpText((await w.recognize(await scaled(s.file, 2))).data.text);
      const p = {exp: p1.exp || p2.exp, secs: p1.secs || p2.secs, place: bestPlace([p1.place, p2.place])};
      if(p.exp && p.secs){
        const r = addRec(p.place, p.exp, p.secs);
        s.ok = true; s.state = `${r.place} · 시간당 ${krShort(p.exp / p.secs * 3600)}`;
      } else {
        s.fail = true; s.state = '일부만 읽음 — 아래 칸 확인 후 [기록 추가]';
        EX.edit = null; EX.pre = p;
      }
    }catch(e){ s.fail = true; s.state = '읽기 실패 — 직접 입력'; }
    await render();
    if(EX.pre){ const p = EX.pre; EX.pre = null; if(p.place) $('#exPlace').value = cleanPlace(p.place); if(p.exp) $('#exGain').value = p.exp.toLocaleString('ko-KR');
      if(p.secs){ $('#exH').value = Math.floor(p.secs / 3600) || ''; $('#exM').value = Math.floor(p.secs % 3600 / 60) || ''; $('#exS').value = p.secs % 60 || ''; } }
  }
  const okN = items.filter(s => s.ok).length;
  if(okN) toast(`${okN}건을 기록했습니다`);
}
function expSave(){
  const place = $('#exPlace').value.trim(), exp = parseNum($('#exGain').value);
  const secs = (Number($('#exH').value) || 0) * 3600 + (Number($('#exM').value) || 0) * 60 + (Number($('#exS').value) || 0);
  if(!exp || exp <= 0){ toast('획득 경험치를 입력하세요'); return; }
  if(!secs){ toast('사냥 시간을 입력하세요'); return; }
  if(EX.edit){ const r = expRecs().find(x => x.id === EX.edit); if(r){ r.place = place || r.place; r.exp = exp; r.secs = secs; } EX.edit = null; saveStore(); toast('수정했습니다'); }
  else { addRec(place, exp, secs); toast(`기록했습니다 — 1시간당 ${krNum(exp / secs * 3600)}`); }
  render();
}

/* ============================================================ 화면 그리기 */
function noData(){
  const c = D.local?.crawl;
  if(c?.running){
    const pct = c.total ? Math.floor(c.done / c.total * 100) : 0;
    return blank('전체 캐릭터 수집 중', `${esc(c.phase || '')} · ${nf(c.done)}/${nf(c.total)}명 (${pct}%) — 첫 월드가 끝나면 (약 15~25분) 바로 표시됩니다.<br>그동안 [캐릭터]와 [검색]은 지금 바로 쓸 수 있습니다`);
  }
  if(D.local) return blank('랭킹 · 통계 데이터가 아직 없습니다', `[갱신하기]를 누르면 전체 캐릭터 수집을 시작합니다. 월드 하나가 끝날 때마다 (약 15~25분) 바로 표시됩니다${c?.msg ? '<br>' + esc(c.msg) : ''}`);
  return blank('아직 수집된 데이터가 없습니다', '첫 수집이 끝나면 표시됩니다. 매일 12시쯤 자동으로 수집합니다');
}
function route(){ const r = (location.hash || '#my').slice(1); return ['my', 'guild', 'rank', 'top', 'stats', 'chg', 'names', 'drop', 'boss', 'exp', 'lvl', 'track', 'help', 'wg'].includes(r) ? r : r === 'fav' ? 'track' : 'my'; }
let RENDERING = null;
/* ============================================================ 드랍율 (v1.6.0 몬스터, v1.7.0 상자 추가)
   data/drops.json — dropdb.py 로 만든 작은 파일. 몬스터 드랍 줄(d)과 상자 내용물 줄(b)을 한 줄 번호로 다룸:
   줄 번호 i < G.nm 이면 몬스터 줄, 그 밖은 상자 줄 (G.u = d 뒤에 b 를 이어 붙인 5칸 배열).
   효율: 몬스터 = 1,000마리당 기대 개수(드랍율 × 평균 수량), 사냥터 = 그 사냥터 몬스터를 고르게 잡을 때 1,000마리당 기대 개수,
   상자 = 1,000개 열 때 기대 개수 */
const DR = (() => {
  const x = pickVals(lsJson('l9drop', sessionStorage), {q: ['s', 60], by: ['e', ['', 'item', 'mon', 'map']], map: ['n', -1, 9999], tier: ['n', -1, 99],
    gs: ['s', 20], sort: ['e', ['rate', 'grade', 'name', 'src']], item: ['n', -1, 999999], view: ['e', ['src', 'map']], eb: ['e', ['hunt', 'all']], sk: ['e', ['', 'mon', 'box']], tab: ['e', ['all', 'ab']], abt: ['s', 10], abw: ['e', ['', 'both', 'boss', 'hunt']], abi: ['n', -1, 999999]}, {});
  return Object.assign({q: '', by: '', map: -1, tier: -1, gs: '', sort: 'rate', item: -1, view: 'src', eb: 'hunt', sk: '', tab: 'all', abt: '', abw: '', abi: -1}, x, {more: 60, dmore: 40});
})();
function saveDR(){ try{ sessionStorage.setItem('l9drop', JSON.stringify({q: DR.q, by: DR.by, map: DR.map, tier: DR.tier, gs: DR.gs, sort: DR.sort, item: DR.item, view: DR.view, eb: DR.eb, sk: DR.sk, tab: DR.tab, abt: DR.abt, abw: DR.abw, abi: DR.abi})); }catch(e){} }
let DROPS = null, DROPS_ERR = '';
async function loadDrops(){
  if(DROPS || DROPS_ERR) return DROPS;
  try{
    const j = await getJSON('data/drops.json');
    if(!j || j.v !== 1 || !Array.isArray(j.d) || !Array.isArray(j.items) || !Array.isArray(j.mons)) throw new Error('드랍 데이터 형식이 맞지 않습니다');
    const b = Array.isArray(j.b) ? j.b : [], boxes = Array.isArray(j.boxes) ? j.boxes : [];
    const nm = Math.floor(j.d.length / 5), u = j.d.concat(b), n = Math.floor(u.length / 5);
    const byItem = new Map(), mapMons = new Array(j.maps.length).fill(0), mapHunt = new Array(j.maps.length).fill(0), hunt = new Set(['일반', '정예'].map(t => j.tiers.indexOf(t)));
    for(let i = 0; i < n; i++){ const ii = u[i * 5 + 1]; let a = byItem.get(ii); if(!a) byItem.set(ii, a = []); a.push(i); }
    for(const m of j.mons) for(const p of m[4] || []) if(p >= 0 && p < mapMons.length){ mapMons[p]++; if(hunt.has(m[3])) mapHunt[p]++; }
    const lower = s => String(s || '').toLowerCase().replace(/\s+/g, '');   // 띄어쓰기 무시 검색
    DROPS = Object.assign(j, {u, nm, n, boxes, byItem, mapMons, mapHunt, hunt, itemL: j.items.map(it => lower(it[1])), monL: j.mons.map(m => lower(m[1])), boxL: boxes.map(x => lower(x[1])), mapL: j.maps.map(lower)});
  }catch(e){ DROPS_ERR = /404/.test(e.message || '') ? 'none' : (e.message || String(e)); }
  return DROPS;
}
const GRADE_C = ['#c9d3dc', '#7dffb0', '#6cb8ff', '#d39bff', '#ffb35c', '#ff6b6b'];
function dropBase(G){   // 드랍표 기준 날짜 · 게임 버전
  const m = /(20\d\d)[-./ ]?(\d{1,2})[-./ ]?(\d{1,2})/.exec(G.date || G.ver || '');
  let d = '';
  if(m){ const dt = new Date(+m[1], +m[2] - 1, +m[3]); d = `${m[1]}-${pad2(+m[2])}-${pad2(+m[3])}(${'일월화수목금토'[dt.getDay()]}) 업데이트`; }
  return {d, gv: G.gv || '', made: G.made || ''};
}
function gradeTag(G, gi){ return `<span class="drg" style="color:${GRADE_C[gi] || 'var(--ink)'}">${esc(G.grades[gi] || '')}</span>`; }
function rateStr(r){ return r >= 100 ? nf(Math.round(r * 10) / 10) + '%' : r >= 1 ? r.toFixed(2).replace(/\.?0+$/, '') + '%' : r >= 0.001 ? r.toPrecision(3).replace(/\.?0+$/, '') + '%' : r >= 0.0001 ? r.toPrecision(2).replace(/\.?0+$/, '') + '%' : '0.0001% 미만'; }
function oneIn(r, unit){ if(r >= 100) return '매번'; const k = 100 / r; return k >= 1e8 ? '사실상 없음' : '약 ' + (k >= 100 ? nf(Math.round(k)) : k.toFixed(k < 10 ? 1 : 0)) + (unit || '마리'); }
function oneInT(r, unit){ const s = oneIn(r, unit); return r >= 100 ? '매번 나옴' : s === '사실상 없음' ? s : s + '당 1번'; }
function amtStr(a, b){ return a === b ? nf(a) : nf(a) + '~' + nf(b); }
const isBox = (G, i) => i >= G.nm;
const srcOf = (G, i) => G.u[i * 5];                 // 몬스터 번호 또는 상자 번호
const rateOf = (G, i) => G.u[i * 5 + 2];
function expPer(G, i){ const o = i * 5; return G.u[o + 2] / 100 * (G.u[o + 3] + G.u[o + 4]) / 2; }   // 1마리 · 1개당 기대 개수
function expStr(v){ return v >= 100 ? nf(Math.round(v)) : v >= 0.01 ? v.toFixed(2).replace(/\.?0+$/, '') : v > 0 ? '0.01 미만' : '0'; }
const condBox = (G, i) => isBox(G, i) && !!G.boxes[srcOf(G, i)][4];
const unitOf = (G, i) => isBox(G, i) ? '개' : '마리';
function srcMaps(G, i){ return isBox(G, i) ? [] : (G.mons[srcOf(G, i)][4] || []); }
function srcNameL(G, i){ return isBox(G, i) ? G.boxL[srcOf(G, i)] : G.monL[srcOf(G, i)]; }
function dropRowOk(G, i, q){
  const box = isBox(G, i);
  if(DR.sk === 'mon' && box || DR.sk === 'box' && !box) return false;
  if(box && (DR.map >= 0 || DR.tier >= 0)) return false;           // 사냥터 · 몬스터 구분을 고르면 몬스터만
  if(!box){
    const m = G.mons[srcOf(G, i)];
    if(DR.map >= 0 && !(m[4] || []).includes(DR.map)) return false;
    if(DR.tier >= 0 && m[3] !== DR.tier) return false;
  }
  if(q && DR.by === 'mon' && !srcNameL(G, i).includes(q)) return false;
  if(q && DR.by === 'map' && !srcMaps(G, i).some(p => G.mapL[p].includes(q))) return false;
  return true;
}
function dropSearch(G){
  const q = DR.q.toLowerCase().replace(/\s+/g, ''), gs = new Set(DR.gs.split(',').filter(Boolean).map(Number)), out = [];
  for(const [ii, rows] of G.byItem){
    const it = G.items[ii];
    if(gs.size && !gs.has(it[2])) continue;
    const nameHit = !q || G.itemL[ii].includes(q);
    if(DR.by === 'item' && !nameHit) continue;
    let src = rows.filter(i => dropRowOk(G, i, q));
    if(q && DR.by === '' && !nameHit) src = src.filter(i => srcNameL(G, i).includes(q) || srcMaps(G, i).some(p => G.mapL[p].includes(q)));
    if(!src.length) continue;
    // 최고 확률: '조건 지급 의심' 상자는 확률을 믿기 어려우므로 다른 출처가 있으면 그쪽에서 고름
    const sure = src.filter(i => !condBox(G, i)), pool = sure.length ? sure : src;
    let best = pool[0], nb = 0; for(const i of pool) if(rateOf(G, i) > rateOf(G, best)) best = i;
    for(const i of src) if(isBox(G, i)) nb++;
    out.push({ii, it, src, best, rate: rateOf(G, best), nb, nmo: src.length - nb});
  }
  const s = DR.sort;
  out.sort(s === 'grade' ? (a, b) => b.it[2] - a.it[2] || b.rate - a.rate : s === 'name' ? (a, b) => a.it[1].localeCompare(b.it[1], 'ko') : s === 'src' ? (a, b) => b.src.length - a.src.length || b.rate - a.rate : (a, b) => b.rate - a.rate || b.it[2] - a.it[2]);
  return out;
}
function mapEff(G, src){
  // 사냥터별: 이 아이템을 주는 몬스터의 기대 개수 합 ÷ 그 사냥터의 몬스터 종류 수 (고르게 잡을 때 1마리당). 상자는 제외
  const m = new Map(), all = DR.eb === 'all';
  for(const i of src){
    if(isBox(G, i)) continue;
    const mo = G.mons[srcOf(G, i)], e = expPer(G, i);
    if(!all && !G.hunt.has(mo[3])) continue;      // 기본: 보스 · 네임드처럼 가끔 나오는 몬스터는 사냥터 효율에서 뺌
    for(const p of mo[4] || []){ if(G.maps[p] === '기타') continue; let o = m.get(p); if(!o) m.set(p, o = {p, sum: 0, n: 0, best: i}); o.sum += e; o.n++; if(e > expPer(G, o.best)) o.best = i; }
  }
  return [...m.values()].map(o => Object.assign(o, {tot: (all ? G.mapMons : G.mapHunt)[o.p], eff: o.sum / Math.max(1, (all ? G.mapMons : G.mapHunt)[o.p])})).sort((a, b) => b.eff - a.eff);
}
function srcTitle(G, i){   // 출처 이름 + 설명
  const s = srcOf(G, i);
  if(isBox(G, i)){ const x = G.boxes[s]; return `<span class="drk box">상자</span>${esc(x[1])} <span class="sub" style="display:inline">${esc(G.grades[x[2]] || '')} · ${nf(x[3])}칸 추첨</span>${x[4] ? '<span class="cfb c2" title="모든 칸이 100%인 상자 — 직업 · 조건에 따라 하나만 지급될 가능성이 큼. 확률을 그대로 믿지 마세요">조건 지급 의심</span>' : ''}`; }
  const m = G.mons[s]; return `<span class="drk mon">몬스터</span>${esc(m[1])} <span class="sub" style="display:inline">Lv.${m[2]} · ${esc(G.tiers[m[3]] || '')}</span>`;
}
function srcWhere(G, i){ if(isBox(G, i)) return '<span class="sub">상자를 열 때</span>'; const p = srcMaps(G, i); return p.length ? p.map(x => esc(G.maps[x])).join(', ') : '<span class="sub">사냥터 정보 없음</span>'; }
function srcShort(G, i){ return esc((isBox(G, i) ? G.boxes : G.mons)[srcOf(G, i)][1]); }
function kv(txt, unit){   // KPI 값: 숫자는 큰 숫자 글꼴, 단위 · 글자는 작게 (글꼴이 섞여 줄이 어긋나지 않게)
  const m = /^([0-9.,%~\-]+)(.*)$/.exec(String(txt));
  if(!m) return `<span class="u">${esc(txt)}</span>`;
  const w = m[2].trim(), rest = (w === '미만' && unit ? unit + ' 미만' : w + (unit || '')).trim();
  return esc(m[1]) + (rest ? `<span class="u">${esc(rest)}</span>` : '');
}
function nu(txt){ return kv(txt).replace('<span class="u">', '<span class="u2">'); }   // 표 칸: 숫자 뒤 '미만' 같은 글자는 작게
function dropDetail(G, r){
  const it = r.it, src = r.src.slice(), eff = mapEff(G, src);
  const mons = src.filter(i => !isBox(G, i)), bx = src.filter(i => isBox(G, i));
  const pick = (a, f) => a.length ? a.reduce((x, i) => f(i) > f(x) ? i : x, a[0]) : -1;
  const bestMon = pick(mons, i => expPer(G, i));
  const bxOk = bx.filter(i => !G.boxes[srcOf(G, i)][4]), bestBox = pick(bxOk.length ? bxOk : bx, i => rateOf(G, i));
  src.sort((a, b) => rateOf(G, b) - rateOf(G, a));
  const top = eff[0], all = r.src.length < (G.byItem.get(r.ii) || []).length;
  const kp = [
    ['최고 확률', kv(rateStr(r.rate)), `${srcShort(G, r.best)} · ${oneInT(r.rate, unitOf(G, r.best))}${condBox(G, r.best) ? ' · 조건 지급 의심' : ''}`],
    ['몬스터 효율 1위', bestMon >= 0 ? kv(expStr(expPer(G, bestMon) * 1000), '개') : '--', bestMon >= 0 ? `${srcShort(G, bestMon)} · 1,000마리당 기대 개수` : '몬스터는 주지 않음'],
    ['사냥터 효율 1위', top ? kv(expStr(top.eff * 1000), '개') : '--', top ? `${esc(G.maps[top.p])} · ${DR.eb === 'all' ? '전체' : '일반 · 정예'} 고르게 1,000마리 잡을 때` : (!mons.length ? '몬스터는 주지 않음' : DR.eb === 'all' ? '사냥터 정보 없음' : '일반 · 정예는 주지 않음')],
    ['상자 1위', bestBox >= 0 ? kv(rateStr(rateOf(G, bestBox))) : '--', bestBox >= 0 ? `${srcShort(G, bestBox)} · ${oneInT(rateOf(G, bestBox), '개')}${G.boxes[srcOf(G, bestBox)][4] ? ' · 조건 지급 의심' : ''}` : '상자에서는 나오지 않음'],
    ['나오는 곳', kv(nf(src.length), '곳'), `몬스터 ${nf(mons.length)}${G.boxes.length ? ` · 상자 ${nf(bx.length)}` : ''}${eff.length ? ` · 사냥터 ${nf(eff.length)}` : ''}`]];
  if(!G.boxes.length) kp.splice(3, 1);   // 상자 없는 드랍표(몬스터 전용)
  const srcT = `<div class="tbl" style="margin:0;border:0"><table class="rk drt"><tr><th class="l">출처</th><th class="l">어디서</th><th>확률</th><th>몇 번당 1번</th><th class="hide-s">한 번에</th><th>1,000번당 기대 개수</th></tr>
    ${src.slice(0, DR.dmore).map(i => { const o = i * 5, d = G.u, hot = i === bestMon || i === bestBox; return `<tr${hot ? ' class="drbest"' : ''}><td class="l">${srcTitle(G, i)}${i === bestMon ? '<span class="cfb c1">몬스터 효율 1위</span>' : i === bestBox ? '<span class="cfb c1">상자 1위</span>' : ''}</td><td class="l drmap">${srcWhere(G, i)}</td>
      <td><b class="dg">${nu(rateStr(d[o + 2]))}</b></td><td>${oneIn(d[o + 2], unitOf(G, i))}</td><td class="hide-s">${amtStr(d[o + 3], d[o + 4])}개</td><td class="dg">${nu(expStr(expPer(G, i) * 1000))}</td></tr>`; }).join('')}</table></div>
    ${cgMore('dr-dmore', src.length - DR.dmore, '곳')}
    <div class="sub" style="padding:8px 16px">몬스터는 1마리 처치, 상자는 1개 열기 기준입니다. '조건 지급 의심' 상자는 모든 칸이 100%라 직업 · 조건에 따라 그중 하나만 받을 가능성이 커서 표의 확률을 그대로 믿으면 안 됩니다.</div>`;
  const mapT = eff.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk drt"><tr><th>순위</th><th class="l">사냥터</th><th>효율 (1,000마리당)</th><th>드랍 몬스터</th><th class="l">가장 잘 주는 몬스터</th><th>그 몬스터 드랍율</th></tr>
    ${eff.map((o, k) => `<tr${k === 0 ? ' class="drbest"' : ''}><td class="dg">${k + 1}</td><td class="l">${esc(G.maps[o.p])}${k === 0 ? '<span class="cfb c1">효율 1위</span>' : ''}</td><td><b class="dg">${nu(expStr(o.eff * 1000))}</b><span class="u2">개</span></td>
      <td>${nf(o.n)} / ${nf(o.tot)}종</td><td class="l">${srcTitle(G, o.best)}</td><td class="dg">${nu(rateStr(rateOf(G, o.best)))}</td></tr>`).join('')}</table></div>
    <div class="sub" style="padding:8px 16px">효율 = 그 사냥터에 나오는 ${DR.eb === 'all' ? '모든' : '일반 · 정예'} 몬스터 종류를 고르게 잡는다고 볼 때 1,000마리당 기대 개수입니다 (몬스터 수 · 리젠 속도는 반영하지 않음). 출현 장소가 '기타'(이벤트 던전 등)이거나 사냥터 정보가 없는 몬스터(${nf(mons.filter(i => { const p = srcMaps(G, i); return !p.length || p.every(x => G.maps[x] === '기타'); }).length)}종)${G.boxes.length ? '와 상자' : ''}는 출처별 표에만 있습니다.</div>`
    : `<div class="empty" style="padding:14px 16px">${!mons.length ? '몬스터는 이 아이템을 주지 않습니다 (상자에서만 나옴) — 출처별 표를 보세요' : DR.eb === 'all' ? '이 아이템을 주는 몬스터의 사냥터 정보가 없습니다' : '일반 · 정예 몬스터는 이 아이템을 주지 않습니다 (보스 · 네임드 · 기타만) — 위에서 <b>보스 · 네임드 포함</b>을 누르거나 출처별 표를 보세요'}</div>`;
  return `<div class="drdet">
    <div class="sec">${esc(it[1])} ${gradeTag(G, it[2])} <small>아이템 ID ${it[0]}</small><button class="btn" data-act="dr-close" style="margin-left:auto">목록으로</button></div>
    ${all ? `<div class="sub" style="padding:8px 16px;color:var(--amb)">위에서 고른 조건(출처 · 사냥터 · 몬스터 구분 · 이름 검색)에 맞는 곳만으로 계산했습니다 (${nf(r.src.length)} / ${nf((G.byItem.get(r.ii) || []).length)}곳). 전체를 보려면 [조건 지우기] 후 다시 여세요.</div>` : ''}
    <div class="kpis drkpis${kp.length === 4 ? ' k4' : ''}">${kp.map(([l, v, s]) => `<div class="kpi"><div class="lb">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('')}</div>
    <div class="ctrls"><span class="lbl">보기</span>${seg('dr-view', DR.view, [['src', `출처별 ${nf(src.length)}`], ['map', `사냥터별 효율 ${nf(eff.length)}`]])}
      ${DR.view === 'map' ? `<span class="lbl">사냥터 효율 계산</span>${seg('dr-eb', DR.eb, [['hunt', '일반 · 정예만'], ['all', '보스 · 네임드 포함']])}` : ''}</div>
    ${DR.view === 'map' ? mapT : srcT}</div>`;
}
/* 어빌리티 북: 보스 · 네임드 출처와 일반 · 정예(몹) 출처를 나란히 */
const AB_RE = /^어빌리티\s*:/, abType = n => (/\[([^\]]+)\]\s*$/.exec(n) || [])[1] || '';
function abRows(G){
  const out = [];
  for(const [ii, rows] of G.byItem){
    const it = G.items[ii]; if(!AB_RE.test(it[1])) continue;
    const mons = rows.filter(i => !isBox(G, i)); if(!mons.length) continue;
    const hunt = mons.filter(i => G.hunt.has(G.mons[srcOf(G, i)][3])).sort((a, b) => rateOf(G, b) - rateOf(G, a));
    const boss = mons.filter(i => !G.hunt.has(G.mons[srcOf(G, i)][3])).sort((a, b) => rateOf(G, b) - rateOf(G, a));
    out.push({ii, it, t: abType(it[1]), src: rows, hunt, boss, best: [...hunt, ...boss].reduce((x, i) => rateOf(G, i) > rateOf(G, x) ? i : x, mons[0]), nb: rows.length - mons.length, nmo: mons.length});
  }
  for(const r of out) r.rate = rateOf(G, r.best);
  return out;
}
function abCell(G, a){
  if(!a.length) return '';
  const i = a[0], m = G.mons[srcOf(G, i)];
  return `<div class="abs"><b>${esc(m[1])}</b> <span class="sub" style="display:inline">Lv.${m[2]} · ${esc(G.tiers[m[3]] || '')}</span></div>
    <div class="sub drmap">${srcWhere(G, i)}</div><div><b class="dg">${nu(rateStr(rateOf(G, i)))}</b> <span class="sub" style="display:inline">${oneInT(rateOf(G, i), '마리')}</span>${a.length > 1 ? `<span class="cfb c3">+${nf(a.length - 1)}곳</span>` : ''}</div>`;
}
function pageAb(G){
  const all = abRows(G), q = DR.q.toLowerCase().replace(/\s+/g, '');
  const types = [...new Set(all.map(r => r.t).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  if(DR.abt && !types.includes(DR.abt)) DR.abt = '';
  const nBoth = all.filter(r => r.hunt.length && r.boss.length).length, nHunt = all.filter(r => r.hunt.length).length, nBoss = all.filter(r => !r.hunt.length).length;
  let res = all.filter(r => (!DR.abt || r.t === DR.abt)
    && (DR.abw === 'both' ? r.hunt.length && r.boss.length : DR.abw === 'hunt' ? r.hunt.length : DR.abw === 'boss' ? !r.hunt.length : true)
    && (!q || G.itemL[r.ii].includes(q) || r.src.some(i => !isBox(G, i) && (srcNameL(G, i).includes(q) || srcMaps(G, i).some(p => G.mapL[p].includes(q))))));
  res.sort((a, b) => (b.hunt.length ? 1 : 0) - (a.hunt.length ? 1 : 0) || (b.hunt.length ? rateOf(G, b.hunt[0]) - rateOf(G, a.hunt[0]) : 0) || b.rate - a.rate || a.it[1].localeCompare(b.it[1], 'ko'));
  const sel = DR.abi >= 0 ? all.find(r => r.ii === DR.abi) : null;
  if(DR.abi >= 0 && !sel){ DR.abi = -1; saveDR(); }
  const kp = [['몬스터가 주는 북', kv(nf(all.length), '종'), '보스 · 네임드 · 일반 · 정예 전체'], ['일반 · 정예도 줌', kv(nf(nHunt), '종'), `그중 보스 · 네임드도 주는 것 ${nf(nBoth)}종`],
    ['보스 · 네임드만', kv(nf(nBoss), '종'), '일반 · 정예 몬스터는 주지 않음'], ['드랍 몬스터', kv(nf(new Set(all.flatMap(r => r.src.filter(i => !isBox(G, i)).map(i => srcOf(G, i)))).size), '종'), '어빌리티 북을 1종 이상 주는 몬스터']];
  const ctrls = `<div class="ctrls"><input class="q" data-in="dr-q" value="${esc(DR.q)}" placeholder="어빌리티 · 몬스터 · 사냥터 이름" style="width:240px">
      <span class="lbl">나오는 곳</span>${seg('ab-w', DR.abw, [['', '전체 ' + all.length], ['both', '보스 · 몹 둘 다 ' + nBoth], ['hunt', '몹에서도 ' + nHunt], ['boss', '보스 · 네임드만 ' + nBoss]])}</div>
    <div class="ctrls"><span class="lbl">종류</span>${seg('ab-t', DR.abt, [['', '전체'], ...types.map(t => [t, t])])}
      ${DR.q || DR.abt || DR.abw ? '<button class="btn" data-act="ab-reset">조건 지우기</button>' : ''}</div>`;
  const list = res.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk drt abt"><tr><th class="l">어빌리티 북</th><th class="hide-s">종류</th><th class="l">일반 · 정예 몬스터 (최고 확률)</th><th class="l">보스 · 네임드 (최고 확률)</th><th class="hide-s">나오는 곳</th></tr>
      ${res.map(r => `<tr class="rkrow" data-act="ab-item" data-v="${r.ii}" tabindex="0"><td class="l"><b style="color:${GRADE_C[r.it[2]] || ''}">${esc(r.it[1].replace(AB_RE, '').replace(/\s*\[[^\]]+\]\s*$/, '').trim())}</b><div class="sub">${gradeTag(G, r.it[2])}<span class="show-s"> · ${esc(r.t)}</span></div></td><td class="hide-s">${esc(r.t)}</td>
        <td class="l">${r.hunt.length ? abCell(G, r.hunt) : '<span class="sub">일반 · 정예는 주지 않음</span>'}</td><td class="l">${r.boss.length ? abCell(G, r.boss) : '<span class="sub">보스 · 네임드는 주지 않음</span>'}</td>
        <td class="hide-s">${r.hunt.length ? `몹 ${nf(r.hunt.length)}` : ''}${r.hunt.length && r.boss.length ? '<br>' : ''}${r.boss.length ? `보스 ${nf(r.boss.length)}` : ''}</td></tr>`).join('')}</table></div>`
    : '<div class="empty" style="padding:14px 16px">조건에 맞는 어빌리티 북이 없습니다</div>';
  return `<div class="kpis drkpis k4">${kp.map(([l, v, s]) => `<div class="kpi"><div class="lb">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('')}</div>
    ${sel ? dropDetail(G, Object.assign({}, sel, {src: sel.src.slice()})) : `${ctrls}<div class="sec">어빌리티 북 <small>${nf(res.length)}종</small></div>${list}
    <div class="sub" style="padding:8px 16px">몹 = 일반 · 정예 몬스터, 보스 = 보스 · 네임드${G.tiers.includes('기타') ? ' · 기타' : ''}. 칸마다 가장 잘 주는 몬스터 1곳을 보여 주며, 북을 누르면 모든 출처와 사냥터별 효율이 나옵니다. 여기 없는 어빌리티 북은 몬스터가 주지 않습니다 (상점 · 제작 · 상자 등).</div>`}`;
}
async function pageDrop(){
  const G = await loadDrops();
  if(!G) return blank('드랍율 데이터가 없습니다', DROPS_ERR === 'none'
    ? (D.local ? '프로그램 폴더에서 4_드랍DB만들기.bat 를 실행해 data\\web\\data\\drops.json 을 만드세요' : '저장소 site 폴더에 drops.l9e 를 올리면 다음 배포부터 보입니다 (사용 설명서 참고)')
    : esc(DROPS_ERR));
  if(!G.boxes.length && DR.sk){ DR.sk = ''; saveDR(); }
  const tabs = `<div class="ctrls drtab">${seg('dr-tab', DR.tab, [['all', '전체 드랍율'], ['ab', '어빌리티 북']])}</div>`;
  const res = dropSearch(G);
  const sel = DR.item >= 0 ? res.find(r => r.ii === DR.item) : null;
  const gs = new Set(DR.gs.split(',').filter(Boolean).map(Number));
  const mapOpts = G.maps.map((m, i) => [i, m]).sort((a, b) => a[1].localeCompare(b[1], 'ko'));
  const ng = Math.min(G.grades.length, 6);
  const ctrls = `<div class="ctrls"><input class="q" data-in="dr-q" value="${esc(DR.q)}" placeholder="${G.boxes.length ? '아이템 · 몬스터 · 상자 · 사냥터 이름' : '아이템 · 몬스터 · 사냥터 이름'}" style="width:240px">
      <span class="lbl">찾는 곳</span>${seg('dr-by', DR.by, [['', '전체'], ['item', '아이템'], ['mon', G.boxes.length ? '몬스터 · 상자' : '몬스터'], ['map', '사냥터']])}
      <span class="sp"></span><span class="lbl">정렬</span><select data-ch="dr-sort">${[['rate', '확률 높은 순'], ['grade', '등급 높은 순'], ['src', '나오는 곳 많은 순'], ['name', '이름 순']].map(([v, l]) => `<option value="${v}"${DR.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="ctrls">${G.boxes.length ? `<span class="lbl">출처</span>${seg('dr-sk', DR.sk, [['', '전체'], ['mon', '몬스터'], ['box', '상자']])}` : ''}
      <span class="lbl">등급</span><div class="seg">${G.grades.slice(0, ng).map((g, i) => `<button data-act="dr-g" data-v="${i}" class="${gs.has(i) ? 'on' : ''}" style="${gs.has(i) ? '' : `color:${GRADE_C[i] || ''}`}">${esc(g)}</button>`).join('')}</div>
      ${DR.sk === 'box' ? '' : `<span class="lbl">사냥터</span><select data-ch="dr-map"><option value="-1">전체</option>${mapOpts.map(([i, m]) => `<option value="${i}"${DR.map === i ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>
      <span class="lbl">몬스터</span><select data-ch="dr-tier"><option value="-1">전체</option>${G.tiers.map((t, i) => `<option value="${i}"${DR.tier === i ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`}
      ${DR.q || DR.by || DR.map >= 0 || DR.tier >= 0 || DR.gs || DR.sk ? '<button class="btn" data-act="dr-reset">조건 지우기</button>' : ''}</div>`;
  const list = res.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk drt"><tr><th class="l">아이템</th><th>등급</th><th>최고 확률</th><th class="l">가장 잘 나오는 곳</th><th class="l hide-s">어디서</th><th>나오는 곳</th></tr>
      ${res.slice(0, DR.more).map(r => `<tr class="rkrow" data-act="dr-item" data-v="${r.ii}" tabindex="0"><td class="l"><b style="color:${GRADE_C[r.it[2]] || ''}">${esc(r.it[1])}</b></td><td>${gradeTag(G, r.it[2])}</td>
        <td><b class="dg">${nu(rateStr(r.rate))}</b><div class="sub">${oneInT(r.rate, unitOf(G, r.best))}</div></td><td class="l">${srcTitle(G, r.best)}</td><td class="l hide-s drmap">${srcWhere(G, r.best)}</td>
        <td>${r.nmo ? `몬스터 ${nf(r.nmo)}` : ''}${r.nmo && r.nb ? '<br>' : ''}${r.nb ? `상자 ${nf(r.nb)}` : ''}</td></tr>`).join('')}</table></div>
      ${cgMore('dr-more', res.length - DR.more, '개')}`
    : `<div class="empty" style="padding:14px 16px">조건에 맞는 아이템이 없습니다${G.boxes.length ? '' : ' (이 드랍표에는 상자 내용물이 없습니다)'}</div>`;
  const b0 = dropBase(G);
  return `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">드랍율</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">몬스터 ${nf(G.mons.length)}종${G.boxes.length ? ` · 상자 ${nf(G.boxes.length)}종` : ''} · 아이템 ${nf(G.items.length)}종</span></div>
    <div class="drbase"><span>드랍표 기준 <b>${esc(b0.d || G.ver || '알 수 없음')}</b></span>${b0.gv ? `<span>게임 버전 <b>${esc(b0.gv)}</b></span>` : ''}<span>출처 <b>로드나인 PC 클라이언트 데이터</b></span>${b0.made ? `<span class="sub">표 만든 날 ${esc(b0.made)}</span>` : ''}</div>
    ${cgNote(`아이템 · 몬스터 · 상자 · 사냥터 이름으로 찾고, 출처(몬스터/상자) · 등급 · 사냥터 · 몬스터 구분으로 좁힐 수 있습니다. 아이템을 누르면 어디서 가장 잘 나오는지 보여 줍니다.
      <br><b>몬스터 드랍율</b> = 1마리 처치당 기대 획득 횟수(%) — 낮을 때는 드랍 확률과 같고, 골드처럼 여러 번 나오는 항목은 100%를 넘을 수 있습니다.
      <br><b>상자 확률</b> = 상자 1개를 열 때 나올 확률(%) — 여러 칸에서 나오면 합산, 100%를 넘으면 기대 개수. '조건 지급 의심' 상자는 직업 · 조건에 따라 하나만 받을 수 있어 확률을 그대로 믿으면 안 됩니다.
      <br><b>몬스터 효율</b> = 1,000마리 잡을 때 기대 개수(드랍율 × 평균 수량). <b>사냥터 효율</b> = 그 사냥터 몬스터를 고르게 1,000마리 잡을 때 기대 개수 — 기본은 늘 사냥하는 일반 · 정예만 (보스 · 네임드는 가끔 나오므로 따로 고를 수 있음).
      <br>${esc(G.note || '이벤트 한정 드랍 · 레벨 차이 보정 · 서버 보정은 반영하지 않았습니다')}. 게임 패치 뒤에는 데이터를 다시 만들어야 합니다.`)}
    ${tabs}
    ${DR.tab === 'ab' ? pageAb(G) : `${ctrls}
    ${sel ? dropDetail(G, sel) : `<div class="sec">검색 결과 <small>${nf(res.length)}개</small></div>${list}`}`}
  </section>`;
}

/* ============================================================ 보스 타이머 (v1.9.0)
   data/bosses.json(게임 보스 일정) + 기록(컷 · 참여자 · 판매)은 BT.store(boss-sync.js) — 기본 localStorage 'l9boss.v1', 설정에서 Firebase 로 길드원과 공유.
   계산은 boss-core.js(BTC) 의 순수 함수: 다음 젠 · 남은 시간 · 빠른 컷 해석 · 다이아 분배.
   이 기기만 쓰는 설정(알림 · 즐겨찾기 · 동기화 선택)은 localStorage 'l9boss.cfg'. 화면 상태(탭 · 정렬 · 기간)는 sessionStorage 'l9bossui'. */
const BX = window.BTC, BS = window.BT;
const BCFG = BS.loadCfg();
const BTAB = [['timer', '타이머'], ['part', '참여도'], ['shot', '증빙 사진'], ['dia', '다이아 분배'], ['set', '설정']];
const BTS = (() => {
  const x = pickVals(lsJson('l9bossui', sessionStorage), {tab: ['e', BTAB.map(t => t[0])], sort: ['e', ['next', 'name', 'fav']], f: ['e', ['all', 'time', 'week', 'fav', 'today']], q: ['s', 40],
    per: ['e', ['this', 'last', 'range']], from: ['s', 10], to: ['s', 10], pk: ['e', ['all', 'week', 'other']], open: ['s', 12]}, {});
  return Object.assign({tab: 'timer', sort: 'next', f: 'all', q: '', per: 'this', from: '', to: '', pk: 'all', open: '', li: -1, qc: '', mem: false, pq: '', ps: 'list', p0: 0, sf: 'all', ds: 'total', d0: 1, sq: '', sty: 'time', shid: 0, fopen: null, pv: 'day', pm: 'boss', day: '', tv: 'all', tday: '', tdf: 'all', shf: 'all', xq: ''}, x);
})();
function saveBTS(){ try{ sessionStorage.setItem('l9bossui', JSON.stringify({tab: BTS.tab, sort: BTS.sort, f: BTS.f, q: BTS.q, per: BTS.per, from: BTS.from, to: BTS.to, pk: BTS.pk, open: BTS.open})); }catch(e){} }
const BTD = {boss: [], by: new Map(), err: '', date: '', p: null, ready: false};
let BSTORE = null, BTI = null, BTSIG = '', BDLG = null;
const BT_TITLE = document.title, BT_NOTIFIED = new Set();
const BT_ST = {wait: '대기', soon: '곧 등장', present: '등장 중', late: '지남', none: '기록 없음', noresp: '간격 필요', done: '처치함', unk: '미확인'};
const BT_ENDING = {time: '일반', week: '요일', chain: '공허'};   // v1.9.11 이름: 시간 → 일반, 연계 → 공허
const btMock = () => BCFG.sync === 'mock' && /btmock/.test(location.search);
const btDev = () => { let d = ''; try{ d = sessionStorage.getItem('l9bossdev') || ''; if(!d){ d = Math.random().toString(36).slice(2, 8); sessionStorage.setItem('l9bossdev', d); } }catch(e){} return d; };

function btClean(b){
  if(!isObj(b) || !isInt(b.id) || !isStr(b.name, 40) || !b.name) return null;
  const num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  const o = {id: b.id, name: b.name, alias: isStr(b.alias, 20) ? b.alias : '', lvl: isInt(b.lvl) ? b.lvl : null, cat: ['field', 'destroyer', 'guild', 'etc'].includes(b.cat) ? b.cat : 'etc',
    type: ['time', 'week', 'chain'].includes(b.type) ? b.type : 'time', respawn: num(b.respawn) || null, sched: [], after: null, map: isStr(b.map, 40) ? b.map : '',
    mon: isInt(b.mon) ? b.mon : null, mons: (Array.isArray(b.mons) ? b.mons : [b.mon]).filter(isInt).slice(0, 4), img: isStr(b.img, 60) && /^img\/boss\/[0-9A-Za-z_-]+\.webp$/.test(b.img) ? b.img : null,
    rew: (Array.isArray(b.rew) ? b.rew : []).filter(isInt).slice(0, 8), rewn: (Array.isArray(b.rewn) ? b.rewn : []).map(x => isStr(x, 40) ? x : '').slice(0, 8), note: isStr(b.note, 200) ? b.note : ''};
  for(const s of Array.isArray(b.sched) ? b.sched.slice(0, 30) : []) if(isObj(s) && isInt(s.d) && s.d >= 0 && s.d <= 6 && isStr(s.t, 5) && BX.hm(s.t) !== null) o.sched.push({d: s.d, t: s.t, end: isStr(s.end, 5) && BX.hm(s.end) !== null ? s.end : null});
  if(isObj(b.after) && isInt(b.after.boss)) o.after = {boss: b.after.boss, delay: num(b.after.delay) || 0, window: num(b.after.window) || null, text: isStr(b.after.text, 80) ? b.after.text : ''};
  if(o.type === 'chain' && !o.after) o.type = 'time';
  return o;
}
// 타이머에서 뺀 보스 (v1.9.3 사용자 요청: 매일 12:00 · 20:00 파괴자 라탄 · 파르토 · 네드라). bosses.json 을 다시 만들어도 계속 빠짐
// v1.9.49 사용자 요청: 이카루시아 · 모티 · 네바 · 루쿠스 · 자르하갈(+ 각 공허의 …) · 셀페리온 · 바르카인 도 뺌 (bosses.json 에서도 지움 — 알림 서버도 같은 파일을 읽음)
const BT_EXCLUDE = new Set([3001, 3002, 3003, 2001, 2009, 2002, 2010, 2003, 2011, 2004, 2012, 2005, 2013, 2007, 2015]);
// v1.9.49 같이 등장하는 보스는 하나로: 네스트라(1040) → 헬레나(1039) '헬레나 · 네스트라'. 예전 네스트라 기록도 헬레나 쪽으로 셈
const BT_MERGE = new Map([[1040, 1039]]);
const btMergeName = new Map([[1039, ['헬레나 · 네스트라', 'ㅎㄹㄴ ㄴㅅㅌㄹ']]]);
async function btLoad(){
  if(BTD.p) return BTD.p;
  BTD.p = (async () => {
    await btGuildFix();
    try{
      const j = await getJSON('boss/bosses.json');
      if(!j || j.v !== 1 || !Array.isArray(j.bosses)) throw new Error('보스 데이터 형식이 맞지 않습니다');
      BTD.boss = j.bosses.slice(0, 500).map(btClean).filter(b => b && !BT_EXCLUDE.has(b.id) && !BT_MERGE.has(b.id)); BTD.date = isStr(j.date, 10) ? j.date : '';
      for(const b of BTD.boss){ const m = btMergeName.get(b.id); if(m){ b.name = m[0]; b.alias = m[1]; } }   // bosses.json 을 다시 만들어도 묶음 유지
      BTD.by = new Map(BTD.boss.map(b => [b.id, b]));
    }catch(e){ BTD.err = /404/.test(e.message || '') ? 'none' : (e.message || String(e)); }
    BTD.ready = true;
  })();
  return BTD.p;
}
/* v1.9.13 길드 고정: 사이트에 boss/guild.json {code, fb} 이 있으면 길드원은 아무것도 입력하지 않아도 그 길드로 자동 연결.
   (Firebase 웹 설정값은 원래 공개용 — 판매 · 정산은 운영진 계정 + 보안 규칙으로 막힘.) 내 PC 시험 주소(localhost)에서는 ?btfix=1 일 때만 */
let BT_FIX = null;
/* ---------- v1.9.37 폰 · PC 푸시 알림 (앱 · 화면이 꺼져 있어도): Cloudflare Worker(개발자료/푸시알림서버)가 1분마다 길드 기록을 보고 젠 30 · 10 · 5분 전 · 등장에 보냄 */
const PUSH_URL = 'https://l9-push.whddnr8796.workers.dev';
const PUSH = {st: 'init', steps: [30, 10, 5, 0], busy: false, err: ''};   // st: init | none(지원 안 함) | ios(홈 화면 앱에서만) | off | on | denied
try{ const j = JSON.parse(localStorage.getItem('l9push') || 'null'); if(j && Array.isArray(j.steps)) PUSH.steps = [30, 10, 5, 0].filter(n => j.steps.includes(n)); }catch(e){}
const pushSave = () => { try{ localStorage.setItem('l9push', JSON.stringify({steps: PUSH.steps})); }catch(e){} };
const pushB64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while(s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
async function pushApi(path, body){ const r = await fetch(PUSH_URL + path, body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}); const j = await r.json().catch(() => ({})); if(!r.ok) throw new Error(j.error || ('서버 ' + r.status)); return j; }
async function pushSub(){ const reg = await navigator.serviceWorker.ready; return {reg, sub: await reg.pushManager.getSubscription()}; }
async function pushCheck(){
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if(!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost'){ PUSH.st = 'none'; return; }
  if(!('PushManager' in window) || !('Notification' in window)){ PUSH.st = ios && !standalone ? 'ios' : 'none'; return; }
  if(Notification.permission === 'denied'){ PUSH.st = 'denied'; return; }
  try{ const {sub} = await pushSub(); PUSH.st = sub ? 'on' : 'off';
    // v1.9.50 앱을 열 때마다 서버에 다시 등록 — 서버가 지웠거나(만료 · 재설치) 놓친 기기도 저절로 다시 받게
    if(sub) pushApi('/sub', {sub: sub.toJSON(), steps: PUSH.steps, kind: BCFG.kind || 'all'}).catch(() => {});
  }catch(e){ PUSH.st = 'off'; }
}
async function pushOn(){
  if(PUSH.busy) return; PUSH.busy = true; PUSH.err = '';
  try{
    const perm = await Notification.requestPermission();
    if(perm !== 'granted'){ PUSH.st = perm === 'denied' ? 'denied' : 'off'; toast('알림 권한을 허용해야 받을 수 있습니다'); return; }
    const {reg} = await pushSub(), {key} = await pushApi('/vapid');
    let sub = await reg.pushManager.getSubscription();
    if(!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: pushB64(key)});
    await pushApi('/sub', {sub: sub.toJSON(), steps: PUSH.steps, kind: BCFG.kind || 'all'});
    PUSH.st = 'on'; toast('푸시 알림을 켰습니다 — 앱을 닫아도 보스 젠 알림이 옵니다');
  }catch(e){ PUSH.err = e.message || String(e); toast('알림을 켜지 못했습니다 — ' + PUSH.err); }
  finally{ PUSH.busy = false; }
}
async function pushOff(){
  if(PUSH.busy) return; PUSH.busy = true;
  try{ const {sub} = await pushSub(); if(sub){ await pushApi('/unsub', {endpoint: sub.endpoint}).catch(() => {}); await sub.unsubscribe(); } PUSH.st = 'off'; toast('푸시 알림을 껐습니다'); }
  catch(e){ toast('끄지 못했습니다 — ' + e.message); } finally{ PUSH.busy = false; }
}
async function pushTest(){
  try{ const {sub} = await pushSub(); if(!sub){ PUSH.st = 'off'; toast('먼저 [알림 받기]를 누르세요'); return; } const j = await pushApi('/test', {endpoint: sub.endpoint}); toast(j.status < 300 ? '시험 알림을 보냈습니다 — 몇 초 안에 옵니다' : '보내기 실패 (' + j.status + ') — [끄기] 후 다시 [알림 받기]'); }
  catch(e){ toast('시험 알림 실패 — ' + e.message); }
}
async function pushSteps(){ pushSave(); if(PUSH.st !== 'on') return; try{ const {sub} = await pushSub(); if(sub) await pushApi('/sub', {sub: sub.toJSON(), steps: PUSH.steps, kind: BCFG.kind || 'all'}); toast('푸시 알림 설정을 바꿨습니다'); }catch(e){ toast('저장 실패 — ' + e.message); } }
// 푸시 알림 칸 (타이머 설정 › 알림, 위젯)
function pushHtml(compact){
  if(PUSH.st === 'init'){ pushCheck().then(() => { if(PUSH.st !== 'init') render(); }); return compact ? '' : '<div class="ctrls pushc"><span class="lbl">푸시 알림</span><span class="sub">확인 중…</span></div>'; }
  const stepBox = [30, 10, 5, 0].map(n => `<label class="bthk"><input type="checkbox" data-ch="push-step" value="${n}" ${PUSH.steps.includes(n) ? 'checked' : ''}> ${n ? n + '분 전' : '등장'}</label>`).join('');
  const st = {none: '이 브라우저는 지원하지 않습니다', ios: '아이폰 · 아이패드는 Safari에서 [공유 › 홈 화면에 추가]한 앱으로 열어야 켤 수 있습니다', denied: '알림 차단됨 — 폰 · 브라우저 설정에서 이 사이트(앱) 알림을 허용한 뒤 새로고침', off: '꺼짐', on: '<b class="pushon">켜짐</b>'}[PUSH.st] || '';
  const btn = PUSH.st === 'on' ? `<button class="btchip" data-act="push-test">시험 알림</button><button class="btchip del" data-act="push-off">끄기</button>` : PUSH.st === 'off' ? `<button class="btn pri pushbtn" data-act="push-on">🔔 알림 받기</button>` : '';
  if(compact) return PUSH.st === 'on' ? `<div class="wgpush"><span class="sub">🔔 푸시 알림 켜짐 (${PUSH.steps.map(n => n ? n + '분' : '등장').join(' · ')})</span><span class="sp"></span>${btn}</div>`
    : PUSH.st === 'off' ? `<div class="wgpush">${btn}<span class="sub">앱 · 화면이 꺼져 있어도 젠 30 · 10 · 5분 전 · 등장 알림</span></div>` : `<div class="wgpush"><span class="sub">🔔 ${st}</span></div>`;
  return `<div class="ctrls pushc"><span class="lbl">푸시 알림</span><span>${st}</span>${btn}<span class="lbl">시점</span>${stepBox}</div>
      <p class="hint2"><b>앱을 닫거나 폰 화면이 꺼져 있어도</b> 오는 알림입니다(오늘 젠되는 보스 — 기록이 있는 일반 보스 · 요일보스 · 공허 보스, 숨긴 보스 제외). 기기마다 [알림 받기]를 한 번 누르면 됩니다. 아이폰은 홈 화면에 추가한 앱(iOS 16.4 이상)에서만 됩니다.</p>`;
}
async function btGuildFix(){
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
  if(local && !/btfix=1/.test(location.search)) return;
  try{
    const r = await fetch('boss/guild.json', {cache: 'no-store'}); if(!r.ok) return;
    const j = await r.json(); if(!j || typeof j.code !== 'string' || !/^[A-Za-z0-9_-]{4,40}$/.test(j.code) || !j.fb) return;
    const fb = typeof j.fb === 'string' ? j.fb : JSON.stringify(j.fb);
    BS.parseFbConfig(fb);                                   // 형식 확인 (틀리면 예외 → 고정 안 함)
    BT_FIX = {code: j.code, fb};
    if(BCFG.sync !== 'firebase' || BCFG.code !== j.code || BCFG.fb !== fb){ BCFG.sync = 'firebase'; BCFG.code = j.code; BCFG.fb = fb; BS.saveCfg(BCFG); if(BSTORE) btConnect(); }
  }catch(e){}
}
/* ---------- v1.9.58 접속 기록 · 차단 (운영진만 보는 [접속 기록] 탭)
   사이트를 열면 · 보스 타이머가 길드 공유에 붙으면 · 기록(컷 · 수정 · 삭제 …)을 하면 알림 서버 /hit 로 알림 → 서버가 IP 를 붙여 Firebase sec/<길드>/log 에.
   차단: 운영진이 IP · 기기를 막으면 /hit 이 blocked 를 돌려줘 이 화면을 막음. 기기 차단은 그 기기의 길드 계정(uid)도 막아 Firebase 보안 규칙이 읽기 · 쓰기를 거부. */
const L9DEV = (() => { try{ let v = localStorage.getItem('l9dev'); if(!v || !/^[A-Za-z0-9_-]{8,40}$/.test(v)){ v = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); localStorage.setItem('l9dev', v); } return v; }catch(e){ return ''; } })();
let L9BLK = (() => { try{ return localStorage.getItem('l9blk') === '1'; }catch(e){ return false; } })();
function l9BlockScreen(){
  if(document.body && document.body.dataset.l9blk) return;
  try{ BSTORE && BSTORE.disconnect && BSTORE.disconnect(); }catch(e){}
  try{ document.body.dataset.l9blk = '1'; }catch(e){}
  document.title = '접근할 수 없습니다';
  document.body.innerHTML = '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0f14;color:#9fb3c8;font:15px/1.6 sans-serif;text-align:center;padding:24px"><div><div style="font-size:20px;color:#e6edf3;margin-bottom:8px">접근할 수 없습니다</div>이 기기에서는 사이트를 이용할 수 없습니다.</div></div>';
}
async function l9Hit(ev, extra){
  if(!L9DEV || (location.protocol !== 'https:' && location.hostname !== 'localhost')) return null;
  try{
    const uid = BSTORE && BSTORE.uid ? BSTORE.uid() : '';
    const r = await fetch(PUSH_URL + '/hit', {method: 'POST', keepalive: true, headers: {'Content-Type': 'text/plain'}, body: JSON.stringify(Object.assign({ev, dev: L9DEV, uid, pg: (location.hash || '#').slice(1, 20)}, extra || {}))});
    const j = await r.json(); if(!j || typeof j.blocked !== 'boolean') return null;
    if(typeof j.ik === 'string') L9ACT.ik = j.ik;   // 내 IP 키 (운영진이 자기 IP 를 막지 못하게)
    if(j.blocked){ if(!L9BLK){ L9BLK = true; try{ localStorage.setItem('l9blk', '1'); }catch(e){} } l9BlockScreen(); }
    else if(L9BLK){ L9BLK = false; try{ localStorage.removeItem('l9blk'); }catch(e){} location.reload(); }
    return j;
  }catch(e){ return null; }
}
function l9Boot(){
  if(L9BLK) l9BlockScreen();
  let last = 0; try{ last = Number(localStorage.getItem('l9open')) || 0; }catch(e){}
  const open = Date.now() - last > 30 * 60e3;   // 같은 기기는 30분에 한 번만 '열기' 기록(차단 확인은 매번)
  if(open) try{ localStorage.setItem('l9open', String(Date.now())); }catch(e){}
  l9Hit(open ? 'open' : 'chk');
  setInterval(() => { if(document.visibilityState === 'visible') l9Hit('chk'); }, 3 * 60e3);
}
// 기록한 일: 모아서 8초 뒤 한 번에
const L9ACT = {q: [], t: null, boss: false, ik: ''};
function l9ActDesc(sec, key, rec, del){
  if(sec === 'cuts'){ const c = del ? bd().cuts[key] : rec, m = /^(\d+)_(\d+)$/.exec(key), b = BTD.by && BTD.by.get(Number(c && c.b || m && m[1])), t = Number(c && c.t || m && m[2]);
    return `${b ? b.name : '보스'} ${t ? BX.mdStr(t) + ' ' + BX.hmStr(t) : ''}${del ? ' 삭제' : c && c.kind === 'miss' ? ' 놓침' : c && c.kind === 'unk' ? ' 미확인' : ''}`.trim(); }
  return ({members: '길드원', sales: '판매', seolja: '썰자', locks: '잠금', settings: '설정', shots: '증빙 사진'}[sec] || sec) + (del ? ' 삭제' : '');
}
function l9Act(sec, key, rec, del){
  if(!btShared()) return;
  L9ACT.q.push({s: sec, k: key, d: del ? 1 : 0, x: l9ActDesc(sec, key, rec, del).slice(0, 60)});
  if(L9ACT.q.length > 40) L9ACT.q = L9ACT.q.slice(-40);
  clearTimeout(L9ACT.t); L9ACT.t = setTimeout(l9ActFlush, 8000);
}
function l9ActFlush(){ clearTimeout(L9ACT.t); while(L9ACT.q.length){ const acts = L9ACT.q.splice(0, 25); l9Hit('act', {acts}); } }
window.addEventListener('pagehide', l9ActFlush);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden') l9ActFlush(); });
function btStoreInit(){
  if(BSTORE) return BSTORE;
  BSTORE = BS.createStore({key: btMock() ? 'l9boss.v1.m.' + btDev() : 'l9boss.v1'});
  { const set0 = BSTORE.set.bind(BSTORE), del0 = BSTORE.del.bind(BSTORE);   // v1.9.58 기록한 일 → 접속 기록
    BSTORE.set = (sec, key, f) => { const ok = set0(sec, key, f); if(ok) l9Act(sec, key, f, false); return ok; };
    BSTORE.del = (sec, key) => { const ok = del0(sec, key); if(ok) l9Act(sec, key, null, true); return ok; }; }
  let t = null;
  let errAt = 0;
  // v1.9.52 다른 사람 기록이 들어왔는데 그 순간 입력 중이면 안 그리고 끝나던 것 → 한가해질 때까지 기다렸다 그림 (위젯도)
  const redraw = () => { if(route() !== 'boss' && route() !== 'wg') return; if(btBusy()){ t = setTimeout(redraw, 700); return; } render(); };
  BSTORE.subscribe(() => { const st = BSTORE.status; if(st.state === 'online' && !L9ACT.boss && BSTORE.uid()){ L9ACT.boss = true; l9Hit('boss'); } if(st.errAt && st.errAt !== errAt){ errAt = st.errAt; toast(st.err); } clearTimeout(t); t = setTimeout(redraw, 60); });
  btConnect();
  return BSTORE;
}
function btConnect(){
  try{
    if(BCFG.sync === 'firebase' && BCFG.code && BCFG.fb) BSTORE.connect(BS.makeFirebase(BS.parseFbConfig(BCFG.fb), BCFG.code), 'firebase');
    else if(btMock() && BCFG.code) BSTORE.connect(BS.makeMock(BCFG.code), 'mock');
    else BSTORE.disconnect();
  }catch(e){ BSTORE.setStatus('offline', e.message); }
}
// v1.9.52 손가락이 화면에 닿은 직후(0.7초)엔 다시 그리지 않음 — 폰에서 [컷]을 누르는 사이 목록이 새로 그려져 눌림이 사라지던 것
let BT_PTR = 0; document.addEventListener('pointerdown', () => { BT_PTR = Date.now(); }, true);
const btBusy = () => busyUI() || document.activeElement?.tagName === 'TEXTAREA' || Date.now() - BT_PTR < 700;
const bd = () => BSTORE.get();
const bset = (name, d) => { const r = bd().settings[name]; return r && !r.del ? r.v : d; };
const bsetSave = (name, v) => BSTORE.set('settings', name, {v});
const btRid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
const btHidden = b => bset('hide_' + b.id, 0) === 1;
const btVisible = () => BTD.boss.filter(b => !btHidden(b));
const btResp = b => { const v = bset('resp_' + b.id, ''); return typeof v === 'number' && v > 0 ? v : b.respawn; };
function btMembers(){ return Object.entries(bd().members).filter(([k, r]) => !r.del).map(([id, r]) => ({id, n: r.n, o: r.o})).sort((a, b) => a.o - b.o || a.n.localeCompare(b.n, 'ko')); }
// v1.9.27 처치 [저장] = 잠금: 참여자 목록(part) 안에 숨은 표시 '__lk' 로 저장(서버 규칙 그대로, 길드원 누구나 저장 · 해제). 화면 · 계산에는 빼고 넘김
const BT_LK = '__lk';
const btLkOf = r => Array.isArray(r?.part) && r.part.includes(BT_LK);
const btPartOf = r => (Array.isArray(r?.part) ? r.part : []).filter(x => x !== BT_LK);
function btCuts(){ return Object.entries(bd().cuts).filter(([k, r]) => !r.del).map(([k, r]) => Object.assign({k}, r, {b: BT_MERGE.get(r.b) || r.b, part: btPartOf(r), lk: btLkOf(r)})); }
function btCutGet(k){ const r = k ? bd().cuts[k] : null; return r && !r.del ? Object.assign({k}, r, {b: BT_MERGE.get(r.b) || r.b, part: btPartOf(r), lk: btLkOf(r)}) : null; }
const btLkToast = () => toast('저장(잠김)된 기록입니다 — [해제]한 뒤 고치세요');
const btSale = k => { const r = bd().sales[k]; return r && !r.del ? r : null; };
const btIsWk = c => BTD.by.get(c.b)?.type === 'week';   // v1.9.6: 분배 구분은 보스 종류로 (요일보스 / 그 외)
const btPin = () => { const v = bset('pin', ''); return typeof v === 'string' ? v : ''; };
// 운영진: 길드 공유(Firebase · 시험 서버)면 운영진 계정 로그인 여부(보안 규칙으로 실제로 막힘), 이 기기만 쓰면 예전처럼 PIN 화면 잠금
const btShared = () => BSTORE && BSTORE.status.mode !== 'local';
const btAdmin = () => btShared() ? !!BSTORE.status.admin : (!btPin() || (() => { try{ return sessionStorage.getItem('l9bossadm') === '1'; }catch(e){ return false; } })());
const btPinHash = p => String(crc32('l9boss|' + BCFG.code + '|' + p));
// 정산 확정 = 길드원은 못 고침, 운영진은 확정 뒤에도 고칠 수 있음
const btRO = t => btLocked(t) && !btAdmin();
// 이름 검색: 완성된 글자가 있으면 그대로 포함 검색(김숭이 ≠ 긁숭이), 자음만 쳤을 때만 초성 검색
function btNameHit(name, q){ const qn = String(q || '').replace(/\s+/g, '').toLowerCase(); if(!qn) return true; const n = String(name || '').replace(/\s+/g, '').toLowerCase(); return n.includes(qn) || (/^[ㄱ-ㅎ]+$/.test(qn) && BX.chosung(n).includes(qn)); }
function btLocked(t){ for(const [k, r] of Object.entries(bd().locks)){ if(r.del || !r.on) continue; const p = BX.parseKey(k); if(p && t >= p.startMs && t <= p.endMs) return true; } return false; }
function btPeriod(){ const now = Date.now(); if(BTS.per === 'last') return BX.weekRange(now, -1); if(BTS.per === 'range') return BX.rangeOf(BTS.from, BTS.to) || BX.weekRange(now, 0); return BX.weekRange(now, 0); }
const btNm = b => b ? b.name : '(알 수 없는 보스)';
const btAbbr = b => !b ? '?' : (b.alias && !/^[ㄱ-ㅎ]+$/.test(b.alias) ? b.alias : b.name.replace(/\s+/g, '').slice(0, 4));

/* ---------- 상태 계산 */
const btTReset = () => { const v = Number(bset('tReset', 0)); return Number.isFinite(v) && v > 0 ? v : 0; };   // v1.9.8 타이머 초기화 시각 (이 시각까지의 기록은 타이머 계산에서 뺌, 기록 자체는 남음)
function btRows(now){
  const by = new Map(), tr = btTReset();
  // v1.9.17: 초기화 뒤에 등록 · 수정한 기록(ts > 초기화 시각)은 처치 시각이 초기화 전이어도 반영(디스코드 기록 옮기기)
  for(const c of btCuts()){ if(c.t <= tr && !(c.ts > tr)) continue; let a = by.get(c.b); if(!a) by.set(c.b, a = []); a.push(c); }
  return btVisible().map(b => {
    const resp = btResp(b), own = by.get(b.id) || [];
    return {b, resp, st: BX.bossStatus(b, own, b.after ? by.get(b.after.boss) || [] : [], resp, now), last: BX.lastRec(own, true), any: BX.lastRec(own, false)};
  });
}
function btRemain(st, now){
  if(st.state === 'wait' || st.state === 'soon') return BX.fmtDur(st.at - now);
  if(st.state === 'present') return '+' + BX.fmtDur(now - st.at);
  if(st.state === 'late') return '+' + BX.fmtDur(st.late != null ? st.late : now - st.at);
  return '--';
}
const btFav = id => BCFG.fav.includes(id);
function btKind(b, resp){
  if(b.type === 'time') return resp ? `리젠 ${BX.fmtMin(resp)}` : '리젠 간격 미입력';
  if(b.type === 'week') return BX.schedText(b.sched) || '일정 없음';
  return b.after.text || '다른 보스 처치 뒤 등장';
}
/* v1.9.20 안장 · 신화 보스 표시: 안장 = 주요 보상 이름 또는 드랍표에 '안장', 신화 = 드랍표에 신화 등급 아이템 (드랍표는 불러온 뒤 다시 그림) */
let BT_TAGS = null;
function btTagsCalc(G){
  const m = new Map(), gm = G ? G.grades.indexOf('신화') : -1;
  let mi = null, byMon = null;
  if(G){ mi = new Map(G.mons.map((x, i) => [x[0], i])); byMon = new Map(); for(let i = 0; i < G.nm; i++){ const s = G.u[i * 5]; let a = byMon.get(s); if(!a) byMon.set(s, a = []); a.push(i); } }
  for(const b of BTD.boss){
    const all = G ? b.mons.filter(x => mi.has(x)).flatMap(x => byMon.get(mi.get(x)) || []).map(i => G.items[G.u[i * 5 + 1]]) : [];   // v1.9.49 묶은 보스(헬레나 · 네스트라)는 두 몬스터 드랍 모두
    const sad = (b.rewn || []).some(n => /안장/.test(n)) || all.some(it => /안장/.test(it[1])), myth = gm >= 0 && all.some(it => it[2] === gm);
    if(sad || myth) m.set(b.id, {sad, myth});
  }
  return m;
}
function btTags(){ if(!BT_TAGS){ BT_TAGS = btTagsCalc(null); loadDrops().then(G => { if(G){ BT_TAGS = btTagsCalc(G); if(route() === 'boss' && BTS.tab === 'timer' && !btBusy()) render(); } }).catch(() => {}); } return BT_TAGS; }
function btTagHtml(b){ const t = btTags().get(b.id); return t ? `${t.sad ? '<span class="btg sad" title="안장이 나오는 보스">안장</span>' : ''}${t.myth ? '<span class="btg myth" title="신화 등급 아이템이 나오는 보스">신화</span>' : ''}` : ''; }
function btTagCls(b){ const t = btTags().get(b.id); return t ? `${t.sad ? ' tg-sad' : ''}${t.myth ? ' tg-myth' : ''}` : ''; }
function btImg(b){ return b.img ? `<img class="bimg" src="${esc(b.img)}" alt="" loading="lazy" width="48" height="48">` : `<span class="bimg ph">${esc(b.name.slice(0, 1))}</span>`; }
document.addEventListener('error', e => { const i = e.target; if(i && i.tagName === 'IMG' && i.classList.contains('bimg')){ const s = document.createElement('span'); s.className = 'bimg ph'; s.textContent = '?'; i.replaceWith(s); } }, true);

/* ---------- 컷 기록 만들기 */
/* ---------- v1.9.35 되돌리기: 컷 · 등록 · 수정 · 삭제 바로 전 상태를 기억했다가 [되돌리기]로 복원 (처치 · 판매 기록, 사진 연결) */
let BTUNDO = null;   // {label, at, ops: [[섹션, 키, 이전 값 | null]]}
function btSnap(){ const d = bd(); return {cuts: Object.assign({}, d.cuts), sales: Object.assign({}, d.sales || {}), shots: Object.assign({}, d.shots || {})}; }
function btUndoMark(before, label){
  const d = bd(), ops = [], live = r => r && !r.del ? r : null;
  for(const sec of ['cuts', 'sales']){ const A = before[sec], B = d[sec] || {};
    for(const k of new Set([...Object.keys(A), ...Object.keys(B)])) if(A[k] !== B[k] && (live(A[k]) || live(B[k]))) ops.push([sec, k, live(A[k])]); }
  for(const [k, r] of Object.entries(d.shots || {})){ const p = before.shots[k]; if(live(p) && live(r) && p !== r) ops.push(['shots', k, p]); }   // 사진이 다른 처치로 옮겨간 것만 (지운 사진은 못 살림)
  if(!ops.length) return;
  BTUNDO = {label, at: Date.now(), ops}; return true;
}
const btUndoToast = () => { if(BTUNDO && Date.now() - BTUNDO.at < 3000) toastAct('↶ 되돌리기', 'bt-undo'); };
function btUndoRun(){
  const u = BTUNDO; if(!u){ toast('되돌릴 작업이 없습니다'); return false; }
  for(const [sec, k, prev] of u.ops){
    if(prev){ const f = Object.assign({}, prev); delete f.ts; delete f.del; BSTORE.set(sec, k, f); }
    else if(bd()[sec]?.[k] && !bd()[sec][k].del) BSTORE.del(sec, k);
  }
  BTUNDO = null; toast(`되돌렸습니다 — ${u.label} 전으로`); return true;
}
const btUndoChip = () => BTUNDO && Date.now() - BTUNDO.at < 30 * 60e3 ? `<button class="btchip" data-act="bt-undo" title="${esc(BX.fmtAt(BTUNDO.at))}에 한 '${esc(BTUNDO.label)}'을(를) 취소하고 그 전 상태로">↶ 되돌리기 <small>${esc(BTUNDO.label)}</small></button>` : '';
function btCutAdd(bossId, t, kind, part){
  if(btRO(t)) throw new Error('정산 확정된 기간입니다 — 설정이 아니라 [다이아 분배]에서 확정을 풀어야 합니다');
  BSTORE.set('cuts', `${bossId}_${t}`, {b: bossId, t, kind, part: part || []});
  return `${bossId}_${t}`;
}
function btMissBase(r){ return r && (r.st.state === 'present' || r.st.state === 'late') ? r.st.at : null; }

/* ---------- 빠른 컷 */
/* ---------- 디스코드 대화 붙여넣기 (v1.9.4): 디스코드에서 대화를 복사해 빠른 컷 칸에 붙이면 글을 올린 시각으로 컷 */
const BT_DC_TIME = /^(?:(오늘|어제|Today|Yesterday)|(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\.?)?\s*(?:at\s+)?(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})\s*(AM|PM|오전|오후)?$/i;
function btDcTime(s, now){
  const m = BT_DC_TIME.exec(String(s).trim()); if(!m) return null;
  let h = +m[6]; const mi = +m[7], ap = (m[5] || m[8] || '').toUpperCase();
  if(h > 23 || mi > 59) return null;
  if(ap === '오후' || ap === 'PM'){ if(h < 12) h += 12; } else if((ap === '오전' || ap === 'AM') && h === 12) h = 0;
  let base = BX.kstMidnight(now);
  if(/어제|yesterday/i.test(m[1] || '')) base -= 86400e3;
  else if(m[2]){ const d = BX.ymdMs(`${m[2]}-${String(m[3]).padStart(2, '0')}-${String(m[4]).padStart(2, '0')}`); if(d === null) return null; base = d; }
  return {t: base + (h * 60 + mi) * 60e3, dated: !!(m[1] || m[2])};
}
// 반환: null(디스코드 형식 아님) 또는 {items:[{line, t}], skip}
function btDiscordLines(text, now){
  const lines = String(text || '').split(/\r?\n/);
  let isDc = false, cur = null, skip = 0; const items = [];
  for(let raw of lines){
    let line = raw.trim(); if(!line) continue;
    let mh = /^(.{1,40}?)\s+[—–-]\s+(.+)$/.exec(line), tt = mh ? btDcTime(mh[2], now) : null;
    if(tt){ isDc = true; cur = tt.t; continue; }                       // "닉네임 — 오늘 오전 12:49"
    const mb = /^\[([^\]]{3,30})\]\s*(.*)$/.exec(line);                 // "[오전 12:50] 내용" · "[오전 12:50] 닉네임: 내용"
    if(mb){ const t2 = btDcTime(mb[1], now); if(t2){ isDc = true; cur = cur !== null && !t2.dated ? BX.kstMidnight(cur) + (t2.t - BX.kstMidnight(t2.t)) : t2.t; line = mb[2].replace(/^[^:：\s][^:：]{0,30}[:：]\s*/, ''); if(!line) continue; } }
    if(/(^|\s)(ㅋ+|컷|ㅁ|멍|\?|미확인|ㅁㅎㅇ)$/.test(line) || /\S(ㅋ|컷)$/.test(line)) items.push({line, t: cur});
    else skip++;
  }
  return isDc ? {items, skip} : null;
}
function btQParse(text, now){
  const vis = btVisible(), rows = btRows(now), out = [], dc = btDiscordLines(text, now);
  out.dc = dc ? dc.skip : -1;
  const items = dc ? dc.items : String(text || '').split(/\r?\n/).map(line => ({line, t: null}));
  for(const it of items){
    const line = it.line, r = BX.parseQuickLine(line, vis, it.t !== null ? Math.max(it.t, now) : now); if(!r) continue;
    if(r.ok && it.t !== null){   // 디스코드: 글 올린 시각 기준 (줄에 시각이 있으면 그 날의 그 시각)
      if(r.hasTime){ let t = BX.kstMidnight(it.t) + (r.t - BX.kstMidnight(r.t)); if(t > it.t + 60e3) t -= 86400e3; r.t = t; } else r.t = it.t;
      r.hasTime = true; r.dc = true;
    }
    if(r.ok && r.kind === 'miss'){
      const base = btMissBase(rows.find(x => x.b.id === r.boss.id));
      if(base === null){ out.push({ok: false, raw: r.raw, err: '멍은 젠 시각이 지난 보스에만 쓸 수 있습니다'}); continue; }
      r.t = base;
    }
    out.push(r);
  }
  return out;
}
function btQRewrite(line, boss){
  const tok = line.trim().split(/\s+/); let last = tok.pop();
  if(!/^(ㅋ+|컷|ㅁ|멍)$/.test(last)) last = 'ㅋ';
  return (/^(\d{4}|\d{1,2}:\d{2})$/.test(tok[0] || '') ? tok[0] + ' ' : '') + boss.name.replace(/\s+/g, '') + ' ' + last;
}
function btQPreview(){
  const el = $('#btQp'); if(!el) return;
  const lines = String(BTS.qc).split(/\r?\n/).filter(l => l.trim()), now = Date.now(), res = btQParse(BTS.qc, now);
  const head = res.dc >= 0 ? `<div class="dc">디스코드 대화로 읽음 · 컷 · 미확인 ${res.length}줄${res.dc ? ` · 다른 대화 ${res.dc}줄은 건너뜀` : ''} · 글 올린 시각으로 기록</div>` : '';
  el.innerHTML = head + res.map((r, i) => r.ok
    ? `<div class="ok"><b>${esc(r.boss.name)}</b> ${r.kind === 'miss' || r.kind === 'unk' ? '미확인' : '컷'} <span class="sub">${r.hasTime || r.kind === 'miss' ? BX.fmtAt(r.t) : '지금'}</span></div>`
    : `<div class="bad">${esc(r.raw)} <span class="sub">${esc(r.err)}</span>${(r.cand || []).map(c => `<button type="button" class="mini-btn" data-act="bt-qpick" data-i="${i}" data-v="${c.id}">${esc(c.name)}</button>`).join('')}</div>`).join('') || '';
  el._lines = lines;
}
async function btQRun(){
  const now = Date.now(), res = btQParse(BTS.qc, now); if(!res.length){ toast('입력한 줄이 없습니다'); return; }
  const snap = btSnap();
  let n = 0, errs = [];
  const keep = [];
  let dup = 0; const cs = btCuts();
  for(const r of res){
    if(!r.ok){ keep.push(r.raw); continue; }
    if(cs.some(c => c.b === r.boss.id && Math.abs(c.t - r.t) < 3 * 60e3) || bd().cuts[`${r.boss.id}_${r.t}`]){ dup++; continue; }   // 같은 보스 3분 안 기록은 이미 있음 (참여자 지우지 않게)
    try{ btCutAdd(r.boss.id, r.t, r.kind, []); n++; cs.push({b: r.boss.id, t: r.t}); }catch(e){ keep.push(r.raw); errs.push(e.message); }
  }
  BTS.qc = keep.join('\n');
  btUndoMark(snap, `빠른 컷 ${n}건`);
  await render();
  toast(`${n}건 기록했습니다` + (dup ? ` · 이미 있는 ${dup}건 건너뜀` : '') + (keep.length ? ` · 못 알아본 ${keep.length}줄은 남겨 두었습니다` : '') + (errs.length ? ' · ' + errs[0] : '')); btUndoToast();
}

/* ---------- 젠 시각 빠른 입력 (v1.9.19): 한 줄에 '젠 시각 + 보스' — 일반(리젠) 보스만, 처치 = 젠 − 리젠 으로 기록 */
const BT_QG_TIME = /^(\d{4}|\d{1,2}:\d{2})(젠)?$/, BT_QG_DAY = /^(오늘|어제|그제|내일)$/, BT_QG_DATE = /^(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2})\.?$/;
function btQGLine(line, vis, now){
  const raw = String(line || '').trim(); if(!raw) return null;
  const tok = raw.split(/\s+/).filter(x => !/^(젠|ㅈ|젠시각|젠시간)$/.test(x));
  let tm = null, dw = null, dt = null; const rest = [];
  for(const x of tok){
    if(tm === null && BT_QG_TIME.test(x)) tm = BT_QG_TIME.exec(x)[1];
    else if(dw === null && dt === null && BT_QG_DAY.test(x)) dw = x;
    else if(dt === null && dw === null && BT_QG_DATE.test(x)) dt = x;
    else rest.push(x);
  }
  if(tm === null) return {ok: false, raw, err: '젠 시각(예: 2130, 21:30)이 없습니다'};
  const q = rest.join(''); if(!q) return {ok: false, raw, err: '보스 이름이 없습니다'};
  const m = BX.matchBoss(q, vis);
  if(!m.best.length) return {ok: false, raw, err: '알 수 없는 보스'};
  if(m.best.length > 1) return {ok: false, raw, err: '여러 보스에 해당', cand: m.best.slice(0, 6)};
  const boss = m.best[0], resp = boss.type === 'time' ? btResp(boss) : 0;
  if(!resp) return {ok: false, raw, err: `${boss.name}: 요일 · 공허 보스는 젠 시각이 일정으로 정해져 있어 젠 등록을 못 합니다`};
  const g = btParseGenText(`${dw ? dw + ' ' : dt ? dt + ' ' : ''}${tm}`, now, resp);
  if(g === null) return {ok: false, raw, err: '시각이 올바르지 않습니다'};
  const t = g - resp * 60e3;
  if(t > now + 5 * 60e3) return {ok: false, raw, err: `처치 시각(${BX.fmtAt(t)})이 아직 오지 않았습니다 — 날짜를 확인하세요`};
  return {ok: true, raw, boss, g, t};
}
function btQGParse(text, now){ const vis = btVisible(); return String(text || '').split(/\r?\n/).map(l => btQGLine(l, vis, now)).filter(Boolean); }
function btQGPreview(){
  const el = $('#btQgp'); if(!el) return;
  const res = btQGParse(BTS.qg, Date.now());
  el.innerHTML = res.map((r, i) => r.ok
    ? `<div class="ok"><b>${esc(r.boss.name)}</b> 젠 <span class="sub">${BX.fmtAt(r.g)}</span> → 처치 <span class="sub">${BX.fmtAt(r.t)}</span></div>`
    : `<div class="bad">${esc(r.raw)} <span class="sub">${esc(r.err)}</span>${(r.cand || []).map(c => `<button type="button" class="mini-btn" data-act="bt-qgpick" data-i="${i}" data-v="${c.id}">${esc(c.name)}</button>`).join('')}</div>`).join('');
}
async function btQGRun(){
  const now = Date.now(), res = btQGParse(BTS.qg, now); if(!res.length){ toast('입력한 줄이 없습니다'); return; }
  const snap = btSnap();
  let n = 0, dup = 0; const keep = [], errs = [], cs = btCuts();
  for(const r of res){
    if(!r.ok){ keep.push(r.raw); continue; }
    if(cs.some(c => c.b === r.boss.id && Math.abs(c.t - r.t) < 3 * 60e3)){ dup++; continue; }   // 같은 보스 3분 안 기록은 이미 있음
    try{ btCutAdd(r.boss.id, r.t, 'cut', []); n++; cs.push({b: r.boss.id, t: r.t}); }catch(e){ keep.push(r.raw); errs.push(e.message); }
  }
  BTS.qg = keep.join('\n');
  btUndoMark(snap, `젠 시각 ${n}건 등록`);
  await render();
  toast(`젠 시각 ${n}건 등록했습니다` + (dup ? ` · 이미 있는 ${dup}건 건너뜀` : '') + (keep.length ? ` · 못 알아본 ${keep.length}줄은 남겨 두었습니다` : '') + (errs.length ? ' · ' + errs[0] : '')); btUndoToast();
}

/* ---------- 컷 창 (참여자 체크 · 시각 수정 · 판매 입력) */
function btLastPart(bossId, exceptKey, before){
  const cs = btCuts().filter(c => c.kind === 'cut' && c.k !== exceptKey && c.t < before).sort((a, b) => b.t - a.t);
  return (cs.find(c => c.b === bossId) || cs[0] || {part: []}).part;
}
// v1.9.35 [등록] 창 맨 위: 이 보스의 최근 기록 (처치 · 젠 시각 + 등록한 때) — 잘못 누른 것 확인 · 지우기 · 그 기록 열기
let BT_HP = {b: 0, p: 0};
const BT_MOB = () => { try{ return matchMedia('(max-width: 640px)').matches; }catch(e){ return false; } };   // v1.9.44 좁은 화면(폰)   // v1.9.40 최근 기록 쪽수 (3건씩)
function btHistHtml(bossId, curKey){
  const b = BTD.by.get(bossId), cs = btCuts().filter(c => c.b === bossId).sort((x, y) => y.t - x.t);
  if(!cs.length) return '';
  if(BT_HP.b !== bossId) BT_HP = {b: bossId, p: 0};
  const pages = Math.ceil(cs.length / 3); BT_HP.p = Math.min(Math.max(0, BT_HP.p), pages - 1);
  const list = cs.slice(BT_HP.p * 3, BT_HP.p * 3 + 3), off = BT_HP.p * 3;
  const resp = b && b.type === 'time' ? btResp(b) : 0;
  const row = (c, j) => { const i = off + j, ro = btRO(c.t) || c.lk, cur = c.k === curKey, miss = c.kind === 'miss' || c.kind === 'unk';
    return `<li class="${cur ? 'cur' : ''}${i === 0 ? ' last' : ''}"><span class="ht"><b>${esc(BX.fmtAt(c.t))}</b> ${miss ? '미확인' : '처치'}${resp && !miss ? ` <small>→ 젠 ${esc(BX.fmtAt(c.t + resp * 60e3))}</small>` : ''}</span>
      <span class="hm sub">${c.ts ? '등록 ' + esc(BX.fmtAt(c.ts)) : ''}${miss ? '' : ` · 참여 ${c.part.length}명`}${c.lk ? ' · 잠김' : ''}${cur ? ' · <b>지금 고치는 기록</b>' : ''}</span>
      <span class="hb">${cur ? '' : `<button type="button" class="btchip" data-act="bt-cedit" data-k="${esc(c.k)}"${ro ? ' disabled' : ''}>열기</button>`}<button type="button" class="btchip del" data-act="bt-hdel" data-k="${esc(c.k)}"${i === 0 ? ' data-last="1"' : ''}${ro ? ' disabled' : ''}>${i === 0 && cs.length > 1 ? '지우고 이전으로' : '삭제'}</button></span></li>`; };
  return `<details class="cstep bthist" open><summary class="csh"><b>이 보스 최근 기록</b><span class="sub">${cs.length}건 · 최신순 — 잘못 눌렀으면 맨 위 기록을 [지우고 이전으로]</span></summary>
    <ul>${list.map(row).join('')}</ul>${pages > 1 ? `<div class="hpg"><button type="button" class="btchip" data-act="bt-hpg" data-v="-1"${BT_HP.p ? '' : ' disabled'}>‹ 최근</button><span class="sub">${BT_HP.p + 1} / ${pages}쪽 · ${off + 1}~${off + list.length}번째</span><button type="button" class="btchip" data-act="bt-hpg" data-v="1"${BT_HP.p < pages - 1 ? '' : ' disabled'}>이전 ›</button></div>` : ''}${btUndoChip()}</details>`;
}
function btOpenCut(bossId, key, presetT){
  const ex = key ? bd().cuts[key] : null, b = BTD.by.get(bossId), now = Date.now(), sale = key ? btSale(key) : null;
  if(key && !ex) return;
  if(key && btRO(ex.t)){ toast('정산 확정된 기간의 기록입니다'); return; }
  if(key && btLkOf(ex)){ btLkToast(); return; }
  const mem = btMembers(), t = ex ? ex.t : (presetT || now), sel = new Set(ex ? ex.part : []);
  const kind = ex ? ex.kind : 'cut', resp = b && b.type === 'time' ? btResp(b) : 0;
  BDLG = {b: bossId, key, kind, resp, add: [], rm: new Set()};
  $('#bTitle').innerHTML = `${esc(btNm(b))} <small>${ex ? (kind === 'miss' || kind === 'unk' ? '미확인 기록 고치기' : '처치 기록 고치기') : '처치 등록'}</small>`;
  $('#bBody').innerHTML = `
    <div class="cstep"><div class="csh"><i>1</i><b>${kind === 'miss' || kind === 'unk' ? '미확인 표시한 시각' : '처치 시각'}</b><span class="sub">실제로 잡은 시각으로 바꿀 수 있습니다</span></div>
      <div class="ctxt"><input id="btTx" data-in="bt-tx" autocomplete="off" placeholder="시간 직접 입력 — 예: 0049 · 00:49 · 어제 2350 · 12/01 2130" aria-label="시간 직접 입력"><span id="btTxM" class="sub">글자로 쓰거나, 아래 날짜 · 시각 칸을 눌러 고르세요</span></div>
      <div class="ctime"><input type="date" id="btTd" data-ch="bt-ct" value="${BX.ymd(t)}" aria-label="날짜"><input type="time" id="btTt" data-ch="bt-ct" value="${BX.hmStr(t)}" step="60" aria-label="시각">
        <div class="cadj"><button type="button" class="btchip" data-act="bt-tadj" data-v="now">지금</button>${[-1, -5, -10, -30].map(m => `<button type="button" class="btchip" data-act="bt-tadj" data-v="${m}">${m}분</button>`).join('')}<button type="button" class="btchip" data-act="bt-tadj" data-v="1">+1분</button></div></div>
      ${resp && kind === 'cut' ? `<div class="cgen"><div class="csh"><b>보스 젠 시각 등록</b><span class="sub">젠 시각을 넣으면 리젠 ${esc(BX.fmtMin(resp))}을 거꾸로 계산해 처치 시각을 맞춥니다</span></div>
        <div class="ctxt"><input id="btGx" data-in="bt-gx" autocomplete="off" placeholder="젠 시각 직접 입력 — 예: 2130 · 21:30 · 내일 0130 · 12/02 0130" aria-label="젠 시각 직접 입력"><span id="btGxM" class="sub">날짜를 안 쓰면 오늘</span></div>
        <div class="ctime"><input type="date" id="btNd" data-ch="bt-gt" value="${BX.ymd(Date.now())}" aria-label="젠 날짜"><input type="time" id="btNt" data-ch="bt-gt" value="" step="60" aria-label="젠 시각">
          <span class="lbl">→ 처치 시각</span><b id="btNx"></b></div></div>` : ''}</div>
    ${kind === 'miss' || kind === 'unk' ? (ex ? `<div class="cstep"><button type="button" class="btchip" data-act="bt-tocut">이 기록을 '처치(컷)'로 바꾸기</button></div>` : '') : `<div class="cstep"><div class="csh"><i>2</i><b>참여자 체크</b><span class="sub"><b id="btPc">${sel.size}</b> / ${mem.length}명 · 이름을 누르면 체크</span></div>
      <div class="btpbar"><button type="button" class="btchip" data-act="bt-pall">전체 선택</button><button type="button" class="btchip" data-act="bt-pnone">전체 해제</button><button type="button" class="btchip" data-act="bt-plast">지난번 참여자 불러오기</button></div>
      ${mem.length ? `<div class="btpl">${mem.map(m => `<label class="bck"><input type="checkbox" value="${esc(m.id)}" data-ch="bt-pc"${sel.has(m.id) ? ' checked' : ''}><span>${esc(m.n)}</span></label>`).join('')}</div>` : '<div class="sub">길드원 명단이 비어 있습니다 — [참여도] 탭 아래 [길드원 명단 편집]에서 먼저 추가하세요</div>'}</div>
    <div class="cstep"><div class="csh"><i>3</i><b>증빙 스크린샷</b><span class="sub">참여자 확인용 · 여러 장 · 캡처 후 <kbd>Ctrl</kbd>+<kbd>V</kbd> 로 붙여넣어도 됨</span></div>
      <div class="shg" id="btShD"></div></div>
    `}`;
  $('#bBody').insertAdjacentHTML('beforeend', btHistHtml(bossId, key));   // v1.9.36 '이 보스 최근 기록'은 증빙 스크린샷 아래
  $('#bFoot').innerHTML = `<button class="btn" value="cancel">취소</button>${ex ? '<button type="button" class="btn" data-act="bt-cdel">기록 삭제</button>' : ''}<button type="button" class="btn pri" data-act="bt-csave">저장</button>`;
  if(!$('#dlgB').open) $('#dlgB').showModal();
  btNxShow(); btDlgShots(); $('#btShD')?.setAttribute('data-drop', 'dlg');
}
// '0049' · '00:49' · '어제 2350' · '12/01 2130' · '2026-12-01 21:30' → 시각 (날짜를 안 쓰면 오늘, 앞으로 5분 넘으면 어제)
function btParseTimeText(txt, now){
  const s = String(txt || '').trim(); if(!s) return null;
  const m = /^(?:(오늘|어제|그제)\s*)?(?:(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2})\.?\s+)?(\d{1,2}):?(\d{2})$/.exec(s);
  if(!m) return null;
  const h = +m[5], mi = +m[6]; if(h > 23 || mi > 59) return null;
  let day;
  if(m[4]){ const y = m[2] ? +m[2] : +BX.ymd(now).slice(0, 4); day = BX.ymdMs(`${y}-${String(m[3]).padStart(2, '0')}-${String(m[4]).padStart(2, '0')}`); if(day === null) return null; if(!m[2] && day > now) day = BX.ymdMs(`${y - 1}-${String(m[3]).padStart(2, '0')}-${String(m[4]).padStart(2, '0')}`); }
  else day = BX.kstMidnight(now) - (m[1] === '어제' ? 1 : m[1] === '그제' ? 2 : 0) * 86400e3;
  let t = day + (h * 60 + mi) * 60e3;
  if(!m[1] && !m[4] && t > now + 5 * 60e3) t -= 86400e3;
  return t;
}
function btDlgT(){ return BX.fromInput(`${$('#btTd')?.value}T${$('#btTt')?.value}`); }
function btDlgSetT(t){ if($('#btTd')){ $('#btTd').value = BX.ymd(t); $('#btTt').value = BX.hmStr(t); btNxShow(); } }
function btNxShow(){   // v1.9.15 젠 시각 칸 ↔ 처치 시각 (젠 = 처치 + 리젠)
  const e = $('#btNx'); if(!e || !BDLG?.resp) return; const t = btDlgT();
  e.textContent = t === null ? '시각을 확인하세요' : BX.fmtAt(t);
}   // v1.9.18: 젠 칸은 처치 시각을 따라가지 않음 — 날짜는 오늘로 시작, 시각을 넣을 때만 처치 시각을 거꾸로 계산
function btGenSet(g){   // 젠 시각 g → 처치 시각 = g − 리젠
  if(!BDLG?.resp || g === null) return; const t = g - BDLG.resp * 60e3;
  $('#btTd').value = BX.ymd(t); $('#btTt').value = BX.hmStr(t); btNxShow();
  const m = $('#btTxM'); if(m){ m.textContent = '젠 시각에서 계산함'; m.className = 'sub ok'; } if($('#btTx')) $('#btTx').value = '';
}
// 젠 시각 글자: '2130' · '21:30' · '내일 0130' · '어제 2350' · '12/02 0130' → 시각. 날짜를 안 쓰면 오늘, 그러면 처치 시각이 미래(5분 넘게)가 될 때 하루 전
function btParseGenText(txt, now, resp){
  const s = String(txt || '').trim(); if(!s) return null;
  const m = /^(?:(오늘|어제|그제|내일)\s*)?(?:(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2})\.?\s+)?(\d{1,2}):?(\d{2})$/.exec(s);
  if(!m) return null;
  const h = +m[5], mi = +m[6]; if(h > 23 || mi > 59) return null;
  let day;
  if(m[4]){ const y = m[2] ? +m[2] : +BX.ymd(now).slice(0, 4); day = BX.ymdMs(`${y}-${String(m[3]).padStart(2, '0')}-${String(m[4]).padStart(2, '0')}`); if(day === null) return null; }
  else day = BX.kstMidnight(now) + ({'어제': -1, '그제': -2, '내일': 1}[m[1]] || 0) * 86400e3;
  let g = day + (h * 60 + mi) * 60e3;
  if(!m[1] && !m[4] && g - resp * 60e3 > now + 5 * 60e3) g -= 86400e3;
  return g;
}
const btPcCount = () => { const n = document.querySelectorAll('#bBody .bck input:checked').length; const e = $('#btPc'); if(e) e.textContent = n; };
function btCutSave(){
  const t = btDlgT(); if(t === null){ toast('날짜와 시각을 확인하세요'); return; }
  if(t > Date.now() + 5 * 60e3){ toast('앞으로 올 시각은 기록할 수 없습니다'); return; }
  const part = [...document.querySelectorAll('#bBody .bck input:checked')].map(i => i.value);
  const {b, key, kind} = BDLG;
  if(btRO(t)){ toast('정산 확정된 기간입니다'); return; }
  const nk = `${b}_${t}`, snap = btSnap();
  if(key && nk !== key){ const s = btSale(key); BSTORE.del('cuts', key); if(s){ BSTORE.del('sales', key); BSTORE.set('sales', nk, {item: s.item, dia: s.dia, wk: s.wk}); }
    for(const sh of btShotsOf(key)) BSTORE.set('shots', sh.id, {c: nk, w: sh.w, h: sh.h, z: sh.z}); }   // 사진은 처치 기록을 따라감
  BSTORE.set('cuts', nk, {b, t, kind, part});
  const add = BDLG.add || [], rm = [...(BDLG.rm || [])];
  for(const id of rm) btShotDel(id);
  btUndoMark(snap, `${btNm(BTD.by.get(b))} ${key ? '기록 수정' : (kind === 'miss' || kind === 'unk' ? '미확인 등록' : '컷')}`);
  $('#dlgB').close(); toast(`${btNm(BTD.by.get(b))} ${BX.fmtAt(t)} ${kind === 'miss' || kind === 'unk' ? '미확인' : '처치'} 기록${kind === 'miss' || kind === 'unk' ? '' : ` · 참여 ${part.length}명`}${add.length ? ` · 사진 ${add.length}장 올리는 중` : ''}`); render();
  btUndoToast();
  if(add.length && kind === 'cut') btShotSave(nk, add);
}

/* ---------- 증빙 사진 (v1.9.8): 처치 기록마다 스크린샷 여러 장
   정보(shots 섹션: 어느 처치 · 크기)는 길드 기록과 함께 공유, 사진 데이터는 BSTORE.imgPut / imgGet 으로 따로(볼 때만 읽음).
   [등록] 창 · 참여도 일자별 체크판 · 증빙 사진 탭 세 곳에서 같은 사진을 보고 올리고 지움 */
const BT_SHOT_MAX = 12;
const BTIMG = new Map(), BTIMGQ = new Set();
function btShotAll(){ return Object.entries(bd().shots || {}).filter(([k, r]) => !r.del).map(([id, r]) => Object.assign({id}, r)).sort((a, b) => a.ts - b.ts); }
function btShotsOf(ck){ return ck ? btShotAll().filter(x => x.c === ck) : []; }
function btShotCount(){ const m = new Map(); for(const x of btShotAll()) m.set(x.c, (m.get(x.c) || 0) + 1); return m; }
const btShotCan = ck => { const c = bd().cuts[ck]; return !!c && !c.del && !btRO(c.t) && !btLkOf(c); };
// 사진 줄이기: 원본은 긴 변 1920px webp(글자 읽히게), 미리보기는 360px
async function btImgPrep(file){
  if(!file || !/^image\//.test(file.type)) throw new Error('사진 파일이 아닙니다');
  if(file.size > 40e6) throw new Error('사진이 너무 큽니다 (40MB 이하)');
  let src = null, url = null;
  try{ src = await createImageBitmap(file); }
  catch(e){ url = URL.createObjectURL(file); src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('사진을 읽지 못했습니다')); i.src = url; }); }
  const W = src.width || src.naturalWidth, H = src.height || src.naturalHeight;
  const enc = (max, q) => { const k = Math.min(1, max / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); let d = c.toDataURL('image/webp', q); if(!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', q); return d; };
  let f = enc(1920, 0.82); if(f.length > 900e3) f = enc(1600, 0.72); if(f.length > 1400e3) f = enc(1280, 0.6);
  const t = enc(360, 0.7);
  try{ src.close && src.close(); }catch(e){} if(url) URL.revokeObjectURL(url);
  return {f, t, w: W, h: H, z: f.length};
}
async function btShotSave(ck, items){
  let ok = 0;
  for(const it of items){
    const id = 's' + btRid();
    try{ BTIMG.set(id + 't', it.t); await BSTORE.imgPut(id, 't', it.t); await BSTORE.imgPut(id, 'f', it.f); BSTORE.set('shots', id, {c: ck, w: it.w, h: it.h, z: it.z}); ok++; }
    catch(e){ toast('사진 올리기 실패 — ' + (e.message || e)); BSTORE.imgDel(id); }
  }
  if(ok) toast(`증빙 사진 ${ok}장을 올렸습니다`);
  if(route() === 'boss' && !btBusy()) render();
}
async function btShotPrepAll(files, room){
  files = [...files].filter(f => /^image\//.test(f.type));
  if(!files.length){ toast('사진 파일이 없습니다'); return []; }
  if(files.length > room){ toast(`한 처치에 사진은 ${BT_SHOT_MAX}장까지 — ${room}장만 넣습니다`); files = files.slice(0, Math.max(0, room)); }
  const out = [];
  for(const f of files){ try{ out.push(await btImgPrep(f)); }catch(e){ toast(e.message); } }
  return out;
}
// 바로 올리기 (참여도 · 증빙 사진 탭)
async function btShotFiles(ck, files){
  if(!btShotCan(ck)){ toast(!bd().cuts[ck] ? '처치 기록이 없습니다' : btLkOf(bd().cuts[ck]) ? '저장(잠김)된 기록입니다 — [해제]한 뒤 고치세요' : '정산 확정된 기간입니다 — 운영진만 고칠 수 있습니다'); return; }
  const items = await btShotPrepAll(files, BT_SHOT_MAX - btShotsOf(ck).length);
  if(items.length){ toast(`사진 ${items.length}장 올리는 중…`); await btShotSave(ck, items); }
}
const BTKSEL = new Set();   // 참여도 일자별: 선택 삭제할 처치 키
const BTKMEM = new Set();   // v1.9.22 여러 처치에 한 번에 넣을 참여자
// 처치 기록 지우기: 같은 키의 판매 · 증빙 사진도 함께 (v1.9.11)
function btCutDelete(k){ const sh = btShotsOf(k); BSTORE.del('cuts', k); if(btSale(k)) BSTORE.del('sales', k); sh.forEach(x => btShotDel(x.id)); if(BTS.dk === k) BTS.dk = ''; }
function btShotDel(id){ BSTORE.del('shots', id); BTIMG.delete(id + 't'); BSTORE.imgDel(id); }
// 받는 곳: 'dlg' = [등록] 창(저장할 때 올림) · 컷 키 = 바로 올림
async function btShotIn(files, target){
  files = [...files].filter(f => /^image\//.test(f.type)); if(!files.length) return;
  if(target === 'dlg'){
    if(!BDLG) return;
    const items = await btShotPrepAll(files, BT_SHOT_MAX - btShotsOf(BDLG.key).filter(x => !BDLG.rm.has(x.id)).length - BDLG.add.length);
    BDLG.add.push(...items); btDlgShots(); if(items.length) toast(`사진 ${items.length}장 — [저장]을 누르면 올라갑니다`); return;
  }
  if(target) return btShotFiles(target, files);
  toast('사진을 붙일 처치를 먼저 고르세요 — [등록] 창, 참여도 › 일자별, 증빙 사진 탭');
}
function btPasteTarget(){
  if($('#dlgB')?.open) return $('#btShD') ? 'dlg' : null;
  if(route() !== 'boss') return null;
  if(BTS.tab === 'part' && BTS.pv !== 'week' && BTS.dk && bd().cuts[BTS.dk]) return BTS.dk;
  if(BTS.tab === 'shot' && BTS.shk && bd().cuts[BTS.shk] && !bd().cuts[BTS.shk].del) return BTS.shk;
  return null;
}
function btThumb(x, edit, ctx){
  const src = BTIMG.get(x.id + 't');
  return `<span class="sht"><button type="button" class="shi" data-act="bt-shview" data-id="${esc(x.id)}" title="크게 보기"><img data-shot="${esc(x.id)}"${src ? ` src="${src}"` : ''} alt="증빙 사진"></button>${edit ? `<button type="button" class="shx" data-act="${ctx === 'dlg' ? 'bt-shrm' : 'bt-shdel'}" data-v="${esc(x.id)}" data-id="${esc(x.id)}" aria-label="사진 삭제" title="삭제">✕</button>` : ''}</span>`;
}
const btShAdd = (ctx, ck, label = '사진 추가') => `<label class="shadd" title="사진 고르기 · 캡처 후 Ctrl+V 로 붙여넣기도 됨"><input type="file" accept="image/*" multiple data-ch="bt-shfile"${ctx === 'dlg' ? ' data-ctx="dlg"' : ` data-c="${esc(ck)}"`} hidden><b>+</b><span>${label}</span></label>`;
function btShotHydrate(root){
  (root || document).querySelectorAll('img[data-shot]:not([src])').forEach(img => {
    const id = img.dataset.shot, c = BTIMG.get(id + 't'); if(c){ img.src = c; return; }
    img.closest('.shi')?.classList.add('ld');
    if(BTIMGQ.has(id)) return; BTIMGQ.add(id);
    BSTORE.imgGet(id, 't').then(d => { BTIMGQ.delete(id); if(d) BTIMG.set(id + 't', d);
      document.querySelectorAll(`img[data-shot="${CSS.escape(id)}"]`).forEach(i => { const b = i.closest('.shi'); b?.classList.remove('ld'); if(d) i.src = d; else b?.classList.add('miss'); }); });
  });
}
function btDlgShots(){
  const box = $('#btShD'); if(!box || !BDLG) return;
  const c = BDLG.key ? bd().cuts[BDLG.key] : null, ro = c && btRO(c.t);
  const ex = btShotsOf(BDLG.key).filter(x => !BDLG.rm.has(x.id)), n = ex.length + BDLG.add.length;
  box.innerHTML = ex.map(x => btThumb(x, !ro, 'dlg')).join('') + BDLG.add.map((x, i) => `<span class="sht new"><button type="button" class="shi" data-act="bt-shpv" data-v="${i}" title="크게 보기"><img src="${x.t}" alt="새 사진"></button><button type="button" class="shx" data-act="bt-shrm" data-v="p${i}" aria-label="빼기" title="빼기">✕</button><em>저장하면 올라감</em></span>`).join('')
    + (ro ? '' : n < BT_SHOT_MAX ? btShAdd('dlg') : '') + (BDLG.rm.size ? `<span class="sub shrm">사진 ${BDLG.rm.size}장은 저장하면 지워집니다</span>` : '');
  btShotHydrate(box);
}
// 크게 보기 (원본은 이때만 내려받음)
function btShotView(id, src){
  let d = $('#dlgShot');
  if(!d){ d = document.createElement('dialog'); d.id = 'dlgShot'; d.className = 'shv'; document.body.appendChild(d); d.addEventListener('click', e => { if(e.target === d) d.close(); }); }
  const x = id ? btShotAll().find(z => z.id === id) : null, c = x ? bd().cuts[x.c] : null;
  if(id && !x){ d.open && d.close(); return; }
  const inDlg = $('#dlgB')?.open && BDLG && x && x.c === BDLG.key;
  const list = x ? btShotsOf(x.c).filter(z => !inDlg || !BDLG.rm.has(z.id)) : [], i = list.findIndex(z => z.id === id);
  const b = c ? BTD.by.get(c.b) : null, edit = x && c && !c.del && !btRO(c.t);
  const nm = c ? `${btNm(b)}_${BX.ymd(c.t)}_${BX.hmStr(c.t).replace(':', '')}` : '증빙';
  d.innerHTML = `<div class="shvh"><b>${x ? `${esc(btNm(b))} <span class="sub">${c ? BX.fmtAt(c.t) : ''} · 참여 ${c ? c.part.length : 0}명</span>` : '새 사진 (저장 전)'}</b>${list.length > 1 ? `<span class="sub">${i + 1} / ${list.length}</span>` : ''}<span class="sp"></span>
    ${list.length > 1 ? `<button type="button" class="btchip" data-act="bt-shview" data-id="${esc(list[(i - 1 + list.length) % list.length].id)}">‹ 이전</button><button type="button" class="btchip" data-act="bt-shview" data-id="${esc(list[(i + 1) % list.length].id)}">다음 ›</button>` : ''}
    <a class="btchip" id="btShDl" download="${esc(nm)}.webp" hidden>원본 저장</a>${edit ? `<button type="button" class="btchip del" data-act="${inDlg ? 'bt-shrm' : 'bt-shdel'}" data-v="${esc(id)}" data-id="${esc(id)}">삭제</button>` : ''}<button type="button" class="btchip" data-act="bt-shclose">닫기 ✕</button></div>
    <div class="shvb"><img id="btShImg" alt="증빙 사진" src="${src || BTIMG.get(id + 't') || ''}"><span class="sub" id="btShMsg">${src ? '' : '원본을 불러오는 중…'}</span></div>`;
  if(!d.open) d.showModal();
  if(id && !src) BSTORE.imgGet(id, 'f').then(f => { if(!d.open || !$('#btShImg')) return;
    if(f){ $('#btShImg').src = f; const a = $('#btShDl'); a.href = f; a.download = `${nm}.${/^data:image\/jpeg/.test(f) ? 'jpg' : 'webp'}`; a.hidden = false; $('#btShMsg').textContent = ''; }
    else $('#btShMsg').textContent = '원본을 불러오지 못했습니다 (올리는 중이거나 지워진 사진)'; });
}

/* ---------- 타이머 탭 (v1.9.2: 목록 보기 · 상태 요약 · 필터 · 정렬) */
const BT_LV = [['', '레벨 전체'], ['a', 'Lv. ~89'], ['b', 'Lv. 90~99'], ['c', 'Lv. 100~139'], ['d', 'Lv. 140 이상']];
const BT_SORT = [['next', '다음 젠'], ['name', '이름'], ['lvl', '레벨'], ['map', '지역'], ['last', '최근 컷']];
const BT_STF = [['all', '전체'], ['now', '등장 중'], ['soon', '1시간 이내'], ['today', '오늘'], ['late', '지남'], ['none', '기록 없음']];
const BTF_DEF = {st: 'all', ty: 'all', lv: '', fav: 0, sort: 'next', dir: 1, favtop: 0, view: 'list', col: ''};   // v1.9.21 '기록 없음' 묶음도 펼친 상태가 기본
const BTF = pickVals(lsJson('l9bossf'), {st: ['e', BT_STF.map(x => x[0])], ty: ['e', ['all', 'time', 'week', 'chain']], lv: ['e', BT_LV.map(x => x[0])], fav: ['n', 0, 1],
  sort: ['e', BT_SORT.map(x => x[0])], dir: ['n', -1, 1], favtop: ['n', 0, 1], view: ['e', ['list', 'card']], col: ['s', 40]}, BTF_DEF);
if(!BTF.dir) BTF.dir = 1;
try{ if(localStorage.getItem('l9bossf.v') !== '2'){ BTF.col = BTF.col.split(',').filter(k => k && k !== 'none').join(','); localStorage.setItem('l9bossf.v', '2'); localStorage.setItem('l9bossf', JSON.stringify(BTF)); } }catch(e){}   // v1.9.21 예전 기본값(접힘)으로 저장된 기기도 한 번 펼침
function saveBTF(){ try{ localStorage.setItem('l9bossf', JSON.stringify(BTF)); }catch(e){} }
const BT_HOUR = 3600e3;
function btLvBand(l){ return l == null ? '' : l < 90 ? 'a' : l < 100 ? 'b' : l < 140 ? 'c' : 'd'; }
// 상태 묶음: now 등장 중 · soon 1시간 이내 · today 오늘 안 · late 지남 · none 기록 없음/끝남 · wait 그 밖(내일 이후)
function btBucket(st, now){
  if(st.state === 'present') return 'now';
  if(st.state === 'late') return 'late';
  if((st.state === 'wait' || st.state === 'soon') && isFinite(st.at)) return st.at - now <= BT_HOUR ? 'soon' : BX.isToday(st, now) ? 'today' : 'wait';
  return 'none';
}
function btInSt(r, f, now){
  const k = btBucket(r.st, now);
  return f === 'all' || k === f || (f === 'today' && (k === 'now' || k === 'soon'));
}
function btWhen(r){
  const {b, st} = r;
  if(st.state === 'late') return `지난 젠 ${BX.fmtAt(st.at)}${st.proj ? ` · 다음 예상 ${BX.fmtAt(st.proj)}` : ''}`;
  if(isFinite(st.at)) return `${st.state === 'present' ? '젠' : '다음 젠'} ${BX.fmtAt(st.at)}`;
  if(st.state === 'done') return '다음 등장은 연결된 보스를 처치한 뒤';
  if(st.state === 'noresp') return '설정 탭에서 리젠 간격을 입력하세요';
  if(st.state === 'unk') return `젠 시각 모름 (${BX.fmtAt(st.base)} 미확인 표시) — 잡으면 [컷]`;
  return b.type === 'chain' ? '연결된 보스 처치 기록 없음' : b.type === 'time' ? '컷을 누르면 다음 젠을 계산합니다' : '일정 없음';
}
function btActs(r, small){
  const b = r.b, miss = btMissBase(r) !== null && b.type !== 'week', open = BTS.open === String(b.id), wk = b.type === 'week';
  // v1.9.12: [멍] 없앰(= 미확인), 순서 컷 · 등록 · 전리품 · 미확인 — 요일보스는 맨 끝 [미확인] 자리만 비어 가운데 빈칸이 안 생김
  const gap = small ? '<span class="bt-ns" aria-hidden="true"></span>' : '';
  return `<button class="btn pri" data-act="bt-cutnow" data-v="${b.id}" title="지금 시각으로 바로 처치 기록">컷</button><button class="btn" data-act="bt-edit" data-v="${b.id}" title="처치 시각 · 참여자 · 증빙 사진 등록 (지난 기록 고치기 포함)">등록</button>${b.mon || b.rew.length ? `<button class="btn${open ? ' on' : ''}" data-act="bt-loot" data-v="${b.id}">${small ? (open ? '접기' : '전리품') : (open ? '전리품 접기' : '전리품')}</button>` : gap}${wk ? gap : `<button class="btn${r.st.state === 'unk' ? ' on' : ''}" data-act="bt-unk" data-v="${b.id}" title="놓쳤거나 젠 시각을 모를 때 — 다음에 잡으면 [컷]">미확인</button>`}`;
}
function btCard(r, now){
  const {b, st, resp} = r, fav = btFav(b.id);
  return `<div class="btc s-${st.state}${BX.isToday(st, now) ? ' td' : ''}${BTS.open === String(b.id) ? ' open' : ''}${btTagCls(b)}" data-bid="${b.id}">
    <div class="btc-h">${btImg(b)}<div class="btc-t"><div class="nm"><b>${esc(b.name)}</b>${btTagHtml(b)}<span class="cfb c3">${BT_ENDING[b.type]}</span></div>
      <div class="sub">${b.lvl ? `Lv.${b.lvl}` : ''}${b.map ? `${b.lvl ? ' · ' : ''}${esc(b.map)}` : ''}</div></div>
      <button class="fav${fav ? ' on' : ''}" data-act="bt-fav" data-v="${b.id}" title="즐겨찾기" aria-label="즐겨찾기">${fav ? '★' : '☆'}</button></div>
    <div class="btc-n"><span class="btb s-${st.state}">${BT_ST[st.state]}</span><span class="btc-r" data-bt-at="${b.id}">${btRemain(st, now)}</span></div>
    <div class="btc-w sub">${esc(btWhen(r))}</div>
    <div class="btc-k sub">${esc(btKind(b, resp))}${r.last ? ` · 마지막 컷 ${BX.mdStr(r.last.t)} ${BX.hmStr(r.last.t)}` : ''}</div>
    <div class="btc-a">${btActs(r)}</div>
    ${BTS.open === String(b.id) ? `<div class="btc-l" id="btLoot${b.id}">전리품을 불러오는 중<span class="blink">_</span></div>` : ''}</div>`;
}
// 목록 보기 열 이름 (v1.9.11): 줄마다 같은 칸에 같은 정보
function btRowHead(){ return `<div class="btrh" aria-hidden="true"><span></span><span></span><span>보스 · 레벨 · 지역</span><span>젠 방식 · 마지막 컷</span><span>상태</span><span>다음 젠까지 · 젠 시각</span><span class="ah"><i>컷</i><i>등록</i><i>전리품</i><i>미확인</i></span></div>`; }
function btRow(r, now){
  const {b, st, resp} = r, fav = btFav(b.id), bk = btBucket(st, now), open = BTS.open === String(b.id);
  const at = st.state === 'late' ? `지난 젠 ${BX.fmtAt(st.at)}` : isFinite(st.at) ? BX.fmtAt(st.at) : '';
  const td = BX.isToday(st, now) || (b.type === 'week' && st.last && BX.ymd(st.last.start) === BX.ymd(now));
  return `<div class="btr s-${st.state} k-${bk}${td ? ' td' : ''}${open ? ' open' : ''}${btTagCls(b)}" data-bid="${b.id}">
    <button class="fav${fav ? ' on' : ''}" data-act="bt-fav" data-v="${b.id}" title="즐겨찾기" aria-label="즐겨찾기">${fav ? '★' : '☆'}</button>
    ${btImg(b)}
    <div class="btr-n"><div class="nm"><b>${esc(b.name)}</b>${btTagHtml(b)}<span class="ty t-${b.type}">${BT_ENDING[b.type]}</span>${td ? `<span class="tdg">${BX.isToday(st, now) ? '오늘 젠' : `오늘 ${BX.hmStr(st.last.start)} 젠 지남`}</span>` : ''}</div>
      <div class="sub">${b.lvl ? `Lv.${b.lvl}` : ''}${b.map ? `${b.lvl ? ' · ' : ''}${esc(b.map)}` : ''}</div></div>
    <div class="btr-k" title="${esc(btKind(b, resp))}"><div class="kt">${esc(btKind(b, resp))}</div><div class="sub">${st.state === 'unk' ? `<span style="color:var(--amb)">${esc(btWhen(r))}</span>` : r.last ? `<button class="lcut" data-act="bt-cedit" data-k="${esc(r.last.k)}" title="마지막 처치 시각 · 참여자 고치기">마지막 컷 ${BX.mdStr(r.last.t)} ${BX.hmStr(r.last.t)} ✎</button>` : st.state === 'none' || st.state === 'noresp' || st.state === 'done' ? esc(btWhen(r)) : ''}</div></div>
    <div class="btr-s"><span class="btb s-${st.state}">${BT_ST[st.state]}</span></div>
    <div class="btr-c"><span class="btr-r" data-bt-at="${b.id}">${btRemain(st, now)}</span><div class="sub at">${esc(at) || '&nbsp;'}</div></div>
    <div class="btr-a">${btActs(r, true)}</div>
    ${open ? `<div class="btc-l" id="btLoot${b.id}">전리품을 불러오는 중<span class="blink">_</span></div>` : ''}</div>`;
}
// 상태 말고 나머지 조건(검색 · 종류 · 레벨 · 즐겨찾기)
function btBase(rows){
  const qn = String(BTS.q).replace(/\s+/g, '').toLowerCase();
  return rows.filter(r => (BTF.ty === 'all' || r.b.type === BTF.ty) && (!BTF.lv || btLvBand(r.b.lvl) === BTF.lv) && (!BTF.fav || btFav(r.b.id))
    && (!qn || btNameHit(r.b.name, qn) || (r.b.alias || '').toLowerCase().includes(qn) || (r.b.map || '').replace(/\s+/g, '').toLowerCase().includes(qn)));
}
function btSortRows(rows){
  const d = BTF.dir, ko = (a, b) => String(a || '').localeCompare(String(b || ''), 'ko');
  const cmp = BTF.sort === 'name' ? (a, b) => ko(a.b.name, b.b.name) * d
    : BTF.sort === 'lvl' ? (a, b) => ((a.b.lvl == null) - (b.b.lvl == null)) || ((a.b.lvl || 0) - (b.b.lvl || 0)) * d || ko(a.b.name, b.b.name)
    : BTF.sort === 'map' ? (a, b) => (!a.b.map - !b.b.map) || ko(a.b.map, b.b.map) * d || ko(a.b.name, b.b.name)
    : BTF.sort === 'last' ? (a, b) => (!a.last - !b.last) || ((b.last ? b.last.t : 0) - (a.last ? a.last.t : 0)) * d || ko(a.b.name, b.b.name)
    : (a, b) => BX.cmpStatus(a.st, b.st) * d;
  return rows.sort((a, b) => (BTF.favtop ? (btFav(b.b.id) ? 1 : 0) - (btFav(a.b.id) ? 1 : 0) : 0) || cmp(a, b));
}
function btFilter(rows, now){ return btSortRows(btBase(rows).filter(r => btInSt(r, BTF.st, now))); }
const btFiltered = () => BTF.st !== 'all' || BTF.ty !== 'all' || BTF.lv || BTF.fav || String(BTS.q).trim();
const BT_GRP = [['now', '지금 등장 중'], ['soon', '1시간 이내'], ['late', '지남 — 컷 또는 미확인으로 정리'], ['today', '오늘'], ['wait', '내일 이후'], ['none', '기록 없음 · 미확인 — 잡으면 [컷]']];
const btCol = k => BTF.col.split(',').includes(k);
function btTimer(now){
  const all = btRows(now), base = btBase(all.slice()), rows = btSortRows(base.filter(r => btInSt(r, BTF.st, now)));
  BTSIG = all.map(r => r.b.id + btBucket(r.st, now) + r.st.state).join();
  const cnt = k => base.filter(r => btInSt(r, k, now)).length;
  const next = all.filter(r => (r.st.state === 'wait' || r.st.state === 'soon') && isFinite(r.st.at)).sort((a, b) => a.st.at - b.st.at)[0];
  const quick = `<div class="btq"><div class="btq-r"><span class="btqk cut">컷 입력</span><textarea id="btQ" data-in="bt-qc" rows="1" spellcheck="false" aria-label="빠른 컷" placeholder="${BT_MOB() ? 'ㅂㅇ ㅋ · 0049 ㄹㄹㅂ ㅋ · ㅂㅇ ?' : '빠른 입력 — ㅂㅇ ㅋ(컷) · 0049 ㄹㄹㅂ ㅋ(그 시각) · ㅂㅇ ?(미확인, ㅁ도 됨) · 디스코드 대화를 통째로 붙여넣어도 됨   Enter 실행'}">${esc(BTS.qc)}</textarea>
      <button class="btn pri btqb" data-act="bt-qrun">컷 등록</button></div><div class="btqp" id="btQp"></div>
    <div class="btq-r btq-g"><span class="btqk gen">젠 입력</span><textarea id="btQg" data-in="bt-qg" rows="1" spellcheck="false" aria-label="젠 시각 빠른 입력" placeholder="${BT_MOB() ? '2130 ㅂㅇ · 내일 0130 ㄹㄹㅂ' : '젠 시각 입력 — 2130 ㅂㅇ · ㅂㅇ 21:30 · 내일 0130 ㄹㄹㅂ · 12/02 0700 베나 (일반 보스만)   Enter 실행'}">${esc(BTS.qg || '')}</textarea>
      <button class="btn gen btqb" data-act="bt-qgrun">젠 등록</button></div><div class="btqp" id="btQgp"></div>${pushHtml(true)}</div>`;   // v1.9.44 타이머 화면에도 [🔔 알림 받기]
  const tiles = `<div class="btsum">${next ? `<div class="btnx"><span class="lb">다음 젠</span><b>${esc(next.b.name)}</b><span class="r" data-bt-at="${next.b.id}">${btRemain(next.st, now)}</span><span class="sub">${BX.hmStr(next.st.at)}${next.b.map ? ' · ' + esc(next.b.map) : ''}</span></div>` : ''}
    <div class="btst">${BT_STF.map(([k, l]) => { const n = cnt(k); return `<button class="btt k-${k}${BTF.st === k ? ' on' : ''}${n ? '' : ' z'}" data-act="bt-st" data-v="${k}"><b>${nf(n)}</b><span>${l}</span></button>`; }).join('')}</div></div>`;
  const mob = window.matchMedia('(max-width:640px)').matches, fopen = BTS.fopen === null ? !mob : BTS.fopen;
  const nf2 = (BTF.ty !== 'all') + !!BTF.lv + !!BTF.fav + (BTF.sort !== 'next' || BTF.dir < 0) + !!BTF.favtop;
  // v1.9.47 폰: 보스 검색칸은 접힌 '필터 · 정렬' 밖에 항상 보이게
  const ctrls = `${mob ? `<div class="ctrls btqs"><input class="q" type="search" data-in="bt-q" value="${esc(BTS.q)}" placeholder="🔍 보스 검색 — 이름 · 초성 · 지역" aria-label="보스 검색"></div>` : ''}<details class="btfd"${fopen ? ' open' : ''}><summary>필터 · 정렬${nf2 ? ` <b>${nf2}</b>` : ''}</summary><div class="ctrls btf">${mob ? '' : `<input class="q" data-in="bt-q" value="${esc(BTS.q)}" placeholder="보스 이름 · 초성 · 지역" style="width:190px">`}
    ${seg('bt-f', BTF.ty, [['all', '종류 전체'], ['time', '일반'], ['week', '요일'], ['chain', '공허']])}
    <select data-ch="bt-lv" aria-label="레벨대">${BT_LV.map(([v, l]) => `<option value="${v}"${BTF.lv === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <button class="btchip${BTF.fav ? ' on' : ''}" data-act="bt-favf" aria-pressed="${BTF.fav ? 'true' : 'false'}">★ 즐겨찾기만</button>
    <span class="sp"></span><span class="lbl">정렬</span><select data-ch="bt-sortsel" aria-label="정렬 기준">${BT_SORT.map(([v, l]) => `<option value="${v}"${BTF.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <button class="btchip" data-act="bt-dir" title="정렬 방향 바꾸기">${BTF.dir > 0 ? '↑ 오름' : '↓ 내림'}</button>
    <button class="btchip${BTF.favtop ? ' on' : ''}" data-act="bt-favtop" aria-pressed="${BTF.favtop ? 'true' : 'false'}">★ 먼저</button>
    ${seg('bt-view', BTF.view, [['list', '목록'], ['card', '카드']])}</div></details>
    <div class="btfc"><span>보스 ${nf(all.length)}종 중 <b>${nf(rows.length)}</b>종</span>${btFiltered() ? '<button class="btchip" data-act="bt-freset">조건 지우기 ✕</button>' : ''}
      <span class="sp"></span><button class="btchip" data-act="bt-disc" title="앞으로 3시간 젠 목록을 디스코드에 붙여넣을 글로 복사">3시간 젠 복사</button><button class="btchip" data-act="bt-tcopy0" title="오늘 하루 시간표를 글로 복사 — 카톡 · 디스코드에 붙여넣기">오늘 시간표 복사</button></div>`;
  let list;
  if(BTS.tv === 'day') return btTimerTop() + btTimerDay(now);
  if(!rows.length) list = `<div class="empty" style="padding:18px 16px">조건에 맞는 보스가 없습니다 ${btFiltered() ? '<button class="btchip" data-act="bt-freset">조건 지우기 ✕</button>' : ''}</div>`;
  else if(BTF.view === 'card') list = `<div class="btgrid">${rows.map(r => btCard(r, now)).join('')}</div>`;
  else if(BTF.sort === 'next' && BTF.dir > 0 && !BTF.favtop){
    list = '<div class="btlist">' + btRowHead() + BT_GRP.map(([k, l]) => { const g = rows.filter(r => btBucket(r.st, now) === k);
      const col = btCol(k) && BTF.st === 'all' && !String(BTS.q).trim();
      return g.length ? `<button class="btgh k-${k}" data-act="bt-grp" data-v="${k}" aria-expanded="${col ? 'false' : 'true'}"><i>${col ? '▸' : '▾'}</i><b>${l}</b><span>${g.length}</span>${col ? '<em>눌러서 펼치기</em>' : ''}</button>${col ? '' : g.map(r => btRow(r, now)).join('')}` : ''; }).join('') + '</div>';
  } else list = `<div class="btlist">${btRowHead()}${rows.map(r => btRow(r, now)).join('')}</div>`;
  return btTimerTop() + quick + tiles + ctrls + list;
}
/* ---------- 타이머 보기 바꾸기 · 초기화 (v1.9.8) */
// v1.9.14 초기화 전 백업 — 저장 못 하면 false (초기화 안 함)
let BTBAK = null;
async function btBak(kind, label, n, payload){
  try{ toast('백업 저장 중…'); await BSTORE.bakPut(kind, label, n, payload); BTBAK = null; return true; }
  catch(e){ toast('백업을 저장하지 못해 초기화를 멈췄습니다 — ' + (e.message || e) + (btShared() ? ' (Firebase 보안 규칙을 최신으로 게시했는지 확인)' : '')); return false; }
}
async function btBakRestore(r){
  let d; try{ d = JSON.parse(r.d); }catch(e){ toast('백업 내용을 읽지 못했습니다'); return; }
  const when = BX.fmtAt(r.at);
  if(r.kind === 'timer'){
    if(!confirm(`${when} 타이머 초기화 전으로 되돌릴까요?`)) return;
    if(d.prev > 0) bsetSave('tReset', d.prev); else if(bd().settings.tReset && !bd().settings.tReset.del) BSTORE.del('settings', 'tReset');
    toast('타이머 초기화를 되돌렸습니다'); render(); return;
  }
  if(r.kind === 'part' || r.kind === 'partall'){
    const list = (d.cuts || []).filter(x => { const c = bd().cuts[x.k]; return c && !c.del && Array.isArray(x.part); });
    if(!list.length){ toast('되살릴 처치 기록이 없습니다 (처치가 삭제됨)'); return; }
    if(!confirm(`${when} '${r.label}' 전의 참여 체크를 되살릴까요?\n\n처치 ${list.length}건 — 지금 체크된 것은 그대로 두고 백업의 체크를 더합니다.`)) return;
    let n = 0; for(const x of list){ const c = bd().cuts[x.k]; const u = [...new Set([...c.part, ...x.part])]; if(u.length !== c.part.length){ BSTORE.set('cuts', x.k, {b: c.b, t: c.t, kind: c.kind, part: u}); n++; } }
    toast(`참여 체크 ${n}건을 되살렸습니다`); render(); return;
  }
  if(r.kind === 'dia'){
    if(!btAdmin()){ toast('다이아 분배 백업은 운영진만 되살릴 수 있습니다'); return; }
    if(!confirm(`${when} '${r.label}' 전의 판매 내역 · 썰자 · 기타 지급을 되살릴까요?`)) return;
    const put = (sec, k, rec) => { if(!rec || rec.del) return; const o = Object.assign({}, rec); delete o.ts; delete o.del; BSTORE.set(sec, k, o); };
    (d.sales || []).forEach(([k, rec]) => put('sales', k, rec)); (d.seolja || []).forEach(([k, rec]) => put('seolja', k, rec));
    if(d.etn && d.etn.v && d.pkey) bsetSave('etn_' + d.pkey, d.etn.v);
    toast('다이아 분배를 되살렸습니다'); render(); return;
  }
}
function btBakSec(){
  const L = BTBAK && BTBAK.list || [], K = {timer: '타이머', part: '참여', partall: '참여 전체', dia: '다이아'};
  const body = !BTBAK ? '<div class="ctrls"><button class="btn" data-act="bt-bakload">백업 목록 불러오기</button></div>'
    : BTBAK.loading ? '<p class="hint2">불러오는 중…</p>'
    : L.length ? `<div class="tbl" style="margin:0"><table class="rk drt"><tr><th class="l">초기화한 때</th><th>종류</th><th class="l">내용</th><th>건수</th><th>저장 위치</th><th></th></tr>${L.map(r => `<tr><td class="l">${BX.fmtAt(r.at)}</td><td>${esc(K[r.kind] || r.kind)}</td><td class="l">${esc(r.label || '')}</td><td>${nf(r.n || 0)}</td><td class="sub">${r.srv ? '서버' : ''}${r.srv && r.here ? ' · ' : ''}${r.here ? '이 기기' : ''}</td><td><button class="btchip" data-act="bt-bakrest" data-v="${esc(r.id)}"${r.kind === 'dia' && !btAdmin() ? ' disabled title="운영진만"' : ''}>되살리기</button></td></tr>`).join('')}</table></div><div class="ctrls"><button class="btchip" data-act="bt-bakload">다시 불러오기</button></div>`
    : `<p class="hint2">${BTBAK.err ? '불러오지 못했습니다 — ' + esc(BTBAK.err) : '아직 백업이 없습니다'}</p><div class="ctrls"><button class="btchip" data-act="bt-bakload">다시 불러오기</button></div>`;
  return `<p class="hint2">타이머 · 참여 · 다이아 초기화를 하면 그 전 상태가 자동으로 백업됩니다${btShared() ? ' (길드 서버와 이 기기에 저장 — 길드원 모두 볼 수 있음)' : ' (이 기기에 저장)'}. [되살리기]로 되돌릴 수 있고, 백업이 저장되지 않으면 초기화도 하지 않습니다.</p>${body}`;
}
function btResetBtn(scope, title){ const lb = scope === 'timer' ? '타이머 초기화' : scope === 'part' ? (BTS.pv === 'week' ? '이 기간 참여 초기화' : '이 날 참여 초기화') : '이 기간 분배 초기화';
  return `<button class="btchip del rst" data-act="bt-rst" data-v="${scope}" title="${esc(title)}${scope === 'dia' && !btAdmin() ? ' (운영진만)' : ' — 초기화 전 상태는 자동 백업'}">${lb}</button>`; }
function btTimerTop(){
  const tr = btTReset();
  return `<div class="ctrls btpv btvt"><span class="lbl">보기</span>${seg('bt-tv', BTS.tv, [['all', '전체 보기'], ['day', '날짜별 보기']])}<span class="sp"></span>
    ${tr ? `<span class="sub rstn"><span class="rstt" title="그 뒤에 등록한 기록은 반영">${BX.fmtAt(tr)}에 초기화함<span class="rstx"> (그 뒤에 등록한 기록은 반영)</span></span> <button class="btchip" data-act="bt-rst-undo">되돌리기</button></span>` : ''}${btUndoChip()}${btResetBtn('timer', '모든 보스를 기록 없음으로 (처치 · 참여 · 사진 기록은 남음)')}</div>`;
}
/* ---------- 타이머 › 날짜별 보기 (v1.9.8): 고른 날의 처치 기록 + 요일보스 일정 + 시간 보스 예상 젠을 시각순으로 */
function btTDayKey(){ return /^\d{4}-\d{2}-\d{2}$/.test(BTS.tday || '') ? BTS.tday : BX.ymd(Date.now()); }
function btTimerItems(day, now){
  const st = BX.ymdMs(day), en = st + 86400e3 - 1, t0 = BX.kstMidnight(now), dowN = new Date(st + 9 * 3600e3).getUTCDay();
  const items = [], rows = new Map(btRows(now).map(r => [r.b.id, r]));
  for(const c of btCuts()){ if(c.t < st || c.t > en) continue; const b = BTD.by.get(c.b); if(!b || btHidden(b)) continue; items.push({t: c.t, b, kind: c.kind, c}); }
  for(const b of btVisible()){
    if(b.type === 'week'){
      for(const sc of b.sched){ if(sc.d !== dowN) continue; const t = st + BX.hm(sc.t) * 60e3;
        const hit = items.find(x => x.c && !x.slot && x.b.id === b.id && x.t >= t - 30 * 60e3 && x.t <= t + 12 * 3600e3);
        if(hit) hit.slot = t; else items.push({t, b, kind: t > now ? 'plan' : 'nolog'}); }
      continue;
    }
    const r = rows.get(b.id); if(!r || en < t0) continue;          // 지난 날짜는 기록만
    let x = r.st.at; if(!isFinite(x)) continue;
    const resp = b.type === 'time' ? r.resp : 0;
    if(x < st){ if(!resp) continue; x += Math.ceil((st - x) / (resp * 60e3)) * resp * 60e3; }
    for(let i = 0; x <= en && i < 48; i++){
      if(!items.some(y => y.c && y.b.id === b.id && Math.abs(y.t - x) < 20 * 60e3)) items.push({t: x, b, kind: x === r.st.at && x <= now ? 'due' : 'pred', st: r.st});
      if(!resp) break; x += resp * 60e3;
    }
  }
  return items.sort((a, b) => a.t - b.t || a.b.name.localeCompare(b.b.name, 'ko'));
}
// 카톡 · 디스코드에 붙여넣을 하루 보스 시간표 (v1.9.10)
function btDayText(day, now){
  const items = btTimerItems(day, now), dm = BX.ymdMs(day), dow = BX.DOW[new Date(dm + 9 * 3600e3).getUTCDay()], today = BX.ymd(now);
  const where = b => b.map ? ` (${b.map})` : '';
  const up = items.filter(x => !x.c && x.kind !== 'nolog' && (x.t > now || x.kind === 'due'));
  const done = items.filter(x => x.c && x.kind === 'cut'), miss = items.filter(x => x.c && (x.kind === 'miss' || x.kind === 'unk')), nolog = items.filter(x => x.kind === 'nolog');
  const L = [`[로드나인 보스 시간표] ${BX.mdStr(dm)}(${dow})${day === today ? ` · ${BX.hmStr(now)} 기준` : ''}`];
  if(up.length){ L.push('', day > today ? '▶ 예정' : '▶ 앞으로');
    for(const x of up) L.push(`${BX.hmStr(x.t)} ${x.b.name}${where(x.b)}${x.kind === 'pred' ? ' · 예상' : x.kind === 'due' ? ` · ${BT_ST[x.st.state]}` : ''}`); }
  if(done.length){ L.push('', `✔ 처치 ${done.length}건`); L.push(done.map(x => `${BX.hmStr(x.t)} ${x.b.name}`).join(' / ')); }
  if(miss.length) L.push('', `? 미확인 ${miss.length}건: ` + miss.map(x => `${BX.hmStr(x.t)} ${x.b.name}`).join(' / '));
  if(nolog.length) L.push('', `? 기록 없음 ${nolog.length}건: ` + nolog.map(x => `${BX.hmStr(x.t)} ${x.b.name}`).join(' / '));
  if(L.length === 1) L.push('예정된 젠도 기록도 없습니다');
  if(day >= today) L.push('', '※ 예상 = 일반 · 공허 보스의 마지막 컷 + 리젠 간격으로 계산 (컷이 늦으면 바뀜)');
  return L.join('\n');
}
function btTimerDay(now){
  const day = btTDayKey(), st = BX.ymdMs(day), today = BX.ymd(now), dow = BX.DOW[new Date(st + 9 * 3600e3).getUTCDay()], maxDay = BX.ymd(now + 14 * 86400e3);
  const all = btTimerItems(day, now), cnt = btShotCount(), q = String(BTS.q || '').trim();
  const hitQ = x => !q || btNameHit(x.b.name, q) || (x.b.alias || '').includes(q) || (x.b.map || '').includes(q);
  const items = all.filter(x => hitQ(x) && (BTS.tdf === 'all' || (BTS.tdf === 'rec') === !!x.c));
  const n = k => all.filter(x => x.kind === k).length, nRec = all.filter(x => x.c).length;
  const nav = `<div class="btday"><button class="btchip" data-act="bt-tdg" data-v="-1" aria-label="전날">‹<span class="ml"> 전날</span></button>
    <input type="date" data-ch="bt-tday" value="${day}" max="${maxDay}" aria-label="날짜"><b class="dw">${dow}요일</b>
    <button class="btchip" data-act="bt-tdg" data-v="1"${day >= maxDay ? ' disabled' : ''} aria-label="다음날"><span class="ml">다음날 </span>›</button>${day !== today ? '<button class="btchip" data-act="bt-tdg" data-v="0">오늘</button>' : ''}
    <button class="btchip on" data-act="bt-tcopy" title="이 날 시간표를 글로 복사 — 카톡 · 디스코드에 붙여넣기">시간표 복사 (카톡 · 디스코드)</button><span class="sp"></span><span class="dstat">처치 <b>${n('cut')}</b> · 멍 <b>${n('miss')}</b>${n('unk') ? ` · 미확인 <b>${n('unk')}</b>` : ''} · ${day < today ? `기록 없음 <b class="${n('nolog') ? 'w' : 'ok'}">${n('nolog')}</b>` : `예정 <b>${n('plan') + n('pred') + n('due')}</b>`}</span></div>
    <div class="ctrls btf"><input class="q" data-in="bt-q" value="${esc(BTS.q)}" placeholder="보스 이름 · 초성 · 지역" style="width:190px">${seg('bt-tdf', BTS.tdf, [['all', `전체 ${all.length}`], ['rec', `기록 ${nRec}`], ['plan', `예정 · 기록 없음 ${all.length - nRec}`]])}
      <span class="sp"></span><span class="sub">예상 젠은 마지막 컷 + 리젠 간격으로 계산 · 지난 날은 기록과 요일보스 일정만</span></div>`;
  const B = {cut: ['present', '처치'], miss: ['none', '미확인'], unk: ['none', '미확인'], plan: ['wait', '예정'], pred: ['wait', '예상'], nolog: ['none', '기록 없음']};
  let nowDone = day !== today;
  const row = x => {
    const b = x.b, c = x.c, nsh = c ? cnt.get(c.k) || 0 : 0;
    const [cls, lb] = x.kind === 'due' ? [x.st.state, BT_ST[x.st.state]] : B[x.kind];
    let line = '';
    if(!nowDone && x.t > now){ nowDone = true; line = `<div class="tdnow"><span>지금 ${BX.hmStr(now)}</span></div>`; }
    const info = c ? (x.kind === 'cut' ? `참여 <b>${c.part.length}</b>명${nsh ? ` · 사진 <b>${nsh}</b>장` : ' · 사진 없음'}${x.slot ? ` · 젠 ${BX.hmStr(x.slot)}` : ''}` : '젠 시각 모름 · 놓침 표시')
      : x.kind === 'nolog' ? '이 날 처치 기록이 없습니다' : x.t > now ? `${BX.fmtDur(x.t - now)} 남음` : x.kind === 'due' ? `젠 ${BX.fmtDur(now - x.t)} 지남` : '';
    const act = c ? `<button class="btn" data-act="bt-cedit" data-k="${esc(c.k)}">수정</button>${x.kind === 'cut' ? `<button class="btn" data-act="bt-shgo" data-c="${esc(c.k)}" title="참여도 › 일자별에서 체크">참여</button>` : '<span class="bt-ns"></span>'}<button class="btn del" data-act="bt-kdel" data-c="${esc(c.k)}" title="이 기록 삭제 (참여 · 사진 포함)"${btRO(c.t) ? ' disabled' : ''}>삭제</button>`
      : x.t <= now ? `<button class="btn pri" data-act="bt-tslot" data-v="${b.id}" data-t="${x.t}" title="이 젠을 처치한 기록 등록">등록</button><span class="bt-ns"></span><span class="bt-ns"></span>` : '';
    return line + `<div class="tdr k-${x.kind}${c ? ' rec' : ''}"><span class="tm">${BX.hmStr(x.t)}</span>${btImg(b)}
      <div class="nm"><div><b>${esc(b.name)}</b><span class="ty t-${b.type}">${BT_ENDING[b.type]}</span></div><div class="sub">${b.lvl ? `Lv.${b.lvl}` : ''}${b.map ? `${b.lvl ? ' · ' : ''}${esc(b.map)}` : ''}</div></div>
      <div class="stt"><span class="btb s-${cls}">${lb}</span><span class="sub">${info}</span></div><div class="act">${act}</div></div>`;
  };
  const body = items.length ? `<div class="tdl"><div class="tdh" aria-hidden="true"><span>시각</span><span></span><span>보스 · 레벨 · 지역</span><span>상태 · 내용</span><span class="ah"><i>수정 · 등록</i><i>참여</i><i>삭제</i></span></div>${items.map(row).join('')}${!nowDone && items.length ? `<div class="tdnow"><span>지금 ${BX.hmStr(now)}</span></div>` : ''}</div>`
    : `<div class="empty" style="padding:20px 16px">${all.length ? '조건에 맞는 항목이 없습니다' : `${day} — 기록도 예정된 젠도 없습니다`}</div>`;
  return nav + body;
}

/* ---------- 증빙 사진 탭 (v1.9.8): 기간 안 처치마다 사진 보기 · 올리기 */
/* ---------- v1.9.58 [접속 기록] 탭 (길드 공유 + 운영진 로그인일 때만 보임) */
function btLogOk(){ return btShared() && btAdmin(); }
function btTabs(){ return btLogOk() ? [...BTAB, ['log', '접속 기록']] : BTAB; }
const BTLOG = {rows: null, blk: null, memo: null, n: 300, f: 'all', q: '', busy: false, err: '', at: 0, pg: 0};
// v1.9.59 메모: IP · 기기에 '누구인지' 이름을 붙임 (운영진만, sec/<길드>/memo/{ip,d}/<키> = {n, at})
function btLogWho(r){ const M = BTLOG.memo || {}, ip = r.ik && M.ip && M.ip[r.ik], d = r.dev && M.d && M.d[r.dev]; return ip ? {n: ip.n, by: 'ip'} : d ? {n: d.n, by: 'd'} : null; }
function l9Ua(ua){
  ua = String(ua || '');
  const am = /Android[^;)]*;\s*(?:[a-z]{2}[-_][A-Za-z]{2};\s*)?([^;)]+?)(?:\s+Build\/|\))/.exec(ua), model = am && am[1] && am[1] !== 'K' ? ' ' + am[1].slice(0, 18) : '';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' + model : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /KAKAOTALK/i.test(ua) ? '카카오톡' : /NAVER\(inapp/i.test(ua) ? '네이버앱' : /Whale/.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Edg\//.test(ua) ? '엣지' : /Discord/i.test(ua) ? '디스코드' : /CriOS|Chrome\//.test(ua) ? '크롬' : /Firefox|FxiOS/.test(ua) ? '파이어폭스' : /Safari/.test(ua) ? '사파리' : /bot|crawl|spider|curl|python|axios|node/i.test(ua) ? '자동 프로그램' : '';
  return [os, br].filter(Boolean).join(' · ') || (ua ? ua.slice(0, 40) : '알 수 없음');
}
const l9Short = v => String(v || '').slice(0, 6);
async function btLogLoad(force){
  if(BTLOG.busy || (!force && BTLOG.rows && Date.now() - BTLOG.at < 60e3)) return;
  BTLOG.busy = true; BTLOG.err = '';
  try{
    const [raw, blk, memo] = await Promise.all([BSTORE.sec('secLog', BTLOG.n), BSTORE.sec('secBlk'), BSTORE.sec('secMemo').catch(() => ({}))]);
    BTLOG.memo = {ip: memo.ip || {}, d: memo.d || {}};
    BTLOG.rows = Object.entries(raw).map(([id, r]) => { let acts = []; try{ acts = r.acts ? JSON.parse(r.acts) : []; }catch(e){} return Object.assign({id}, r, {acts: Array.isArray(acts) ? acts : []}); }).sort((a, b) => b.t - a.t);
    BTLOG.blk = {u: blk.u || {}, ip: blk.ip || {}, d: blk.d || {}}; BTLOG.at = Date.now();
    // 60일 지난 기록은 운영진이 열 때 지움
    BSTORE.sec('secOld', Date.now() - 60 * 864e5).then(o => { const ids = Object.keys(o || {}); if(ids.length) return BSTORE.sec('secDel', ids); }).catch(() => {});
  }catch(e){ BTLOG.err = /permission/i.test(e && (e.code || e.message) || '') ? '읽기 권한이 없습니다 — 운영진 로그인이 풀렸는지 확인하세요' : '불러오지 못했습니다 — 길드 공유에 연결된 뒤 [새로 고침] (' + (e && (e.code || e.message) || '') + ')'; }
  finally{ BTLOG.busy = false; setTimeout(() => { if(route() === 'boss' && BTS.tab === 'log') render(); }, 30); }
}
function btLogBlocked(r){ const B = BTLOG.blk || {}; return !!((r.ik && B.ip && B.ip[r.ik]) || (r.dev && B.d && B.d[r.dev]) || (r.uid && B.u && B.u[r.uid])); }
function btLogTab(){
  if(!btLogOk()) return `<div class="empty" style="padding:24px">운영진만 볼 수 있습니다.</div>`;
  if(!BTLOG.rows && !BTLOG.err){ btLogLoad(); return `<div class="empty" style="padding:24px">접속 기록을 불러오는 중…</div>`; }
  if(BTLOG.err && !BTLOG.rows) return `<div class="empty" style="padding:24px">${esc(BTLOG.err)} <button class="btn" data-act="bt-logre">다시</button></div>`;
  const B = BTLOG.blk || {u: {}, ip: {}, d: {}}, q = BTLOG.q.trim().toLowerCase();
  let rows = BTLOG.rows || [];
  if(BTLOG.f === 'act') rows = rows.filter(r => r.acts && r.acts.length);
  else if(BTLOG.f === 'cut') rows = rows.filter(r => r.acts && r.acts.some(a => a.s === 'cuts'));
  else if(BTLOG.f === 'blk') rows = rows.filter(r => r.bl || btLogBlocked(r));
  if(q) rows = rows.filter(r => [r.ip, r.cc, r.ct, r.as, l9Ua(r.ua), r.dev, r.uid, (btLogWho(r) || {}).n, ...(r.acts || []).map(a => a.x)].some(v => String(v || '').toLowerCase().includes(q)));
  const PER = 50, pages = Math.max(1, Math.ceil(rows.length / PER)); BTLOG.pg = Math.min(BTLOG.pg, pages - 1);
  const view = rows.slice(BTLOG.pg * PER, BTLOG.pg * PER + PER);
  const evl = {open: '사이트 열기', boss: '보스 타이머 접속', act: '기록', blk: '차단된 접속'};
  const row = r => {
    const ib = r.ik && B.ip[r.ik], db = (r.dev && B.d[r.dev]) || (r.uid && B.u[r.uid]);
    const acts = (r.acts || []).map(a => `<span class="lgact${a.s === 'cuts' ? ' cut' : ''}">${esc(a.x || a.s)}</span>`).join('');
    return `<div class="lgr${r.bl || ib || db ? ' bl' : ''}">
      <div class="lgt"><b>${BX.mdStr(r.t)} ${BX.hmStr(r.t)}</b><small>${esc(evl[r.ev] || r.ev || '')}</small></div>
      <div class="lgip">${(w => w ? `<span class="lgwho${w.by === 'd' ? ' d' : ''}" title="${w.by === 'd' ? '이 기기에 붙인 메모' : '이 IP 에 붙인 메모'}">${esc(w.n)}</span>` : '')(btLogWho(r))}<b class="mono">${esc(r.ip)}</b><small>${esc([r.cc, r.ct, r.as].filter(Boolean).join(' · '))}</small></div>
      <div class="lgdv"><b>${esc(l9Ua(r.ua))}</b><small class="mono" title="기기 ${esc(r.dev)} · 계정 ${esc(r.uid)}">기기 ${esc(l9Short(r.dev))}${r.uid ? ' · 계정 ' + esc(l9Short(r.uid)) : ''}</small></div>
      <div class="lgac">${acts || '<span class="sub">—</span>'}</div>
      <div class="lgbt"><button class="btn" data-act="bt-logmemo" data-k="${esc(r.ik || '')}" data-d="${esc(r.dev || '')}" data-ip="${esc(r.ip || '')}">메모</button>${r.ik ? `<button class="btn${ib ? ' on' : ''}" data-act="bt-logblk" data-t="ip" data-k="${esc(r.ik)}" data-ip="${esc(r.ip)}">${ib ? 'IP 차단 해제' : 'IP 차단'}</button>` : ''}${r.dev ? `<button class="btn${db ? ' on' : ''}" data-act="bt-logblk" data-t="d" data-k="${esc(r.dev)}" data-u="${esc(r.uid || '')}">${db ? '기기 차단 해제' : '기기 차단'}</button>` : ''}</div></div>`;
  };
  const bl = [...Object.entries(B.ip).map(([k, v]) => ['ip', k, v]), ...Object.entries(B.d).map(([k, v]) => ['d', k, v]), ...Object.entries(B.u).filter(([k]) => !Object.values(B.d).some(v => v && v.note && v.note.includes(k))).map(([k, v]) => ['u', k, v])];
  const blHtml = bl.length ? bl.sort((a, b) => (b[2].at || 0) - (a[2].at || 0)).map(([t, k, v]) => `<div class="lgbl"><span class="btchip">${t === 'ip' ? 'IP' : t === 'd' ? '기기' : '계정'}</span><b class="mono">${esc(t === 'ip' ? (v.note || k).split(' · ')[0] : l9Short(k))}</b><small>${v.at ? BX.mdStr(v.at) + ' ' + BX.hmStr(v.at) : ''}${v.note ? ' · ' + esc(v.note) : ''}</small><button class="btn" data-act="bt-logunb" data-t="${t}" data-k="${esc(k)}">해제</button></div>`).join('') : '<div class="sub">차단한 IP · 기기가 없습니다.</div>';
  return `<div class="lgwrap">
    <div class="ctrls lgf">${seg('bt-logf', BTLOG.f, [['all', '전체'], ['act', '기록한 것만'], ['cut', '컷만'], ['blk', '차단']])}
      <input class="q" type="search" data-in="bt-logq" value="${esc(BTLOG.q)}" placeholder="IP · 보스 · 기기 · 지역 검색">
      ${seg('bt-logn', String(BTLOG.n), [['300', '최근 300'], ['1000', '1000'], ['3000', '3000']])}
      <button class="btn" data-act="bt-logre">${BTLOG.busy ? '불러오는 중…' : '새로 고침'}</button></div>
    ${BTLOG.err ? `<div class="hint2" style="color:var(--amb)">${esc(BTLOG.err)}</div>` : ''}
    <details class="lgbls"${bl.length ? ' open' : ''}><summary>차단 목록 <small>${bl.length}건</small></summary>${blHtml}</details>
    ${(() => { const M = BTLOG.memo || {ip: {}, d: {}}, ms = [...Object.entries(M.ip).map(([k, v]) => ['ip', k, v]), ...Object.entries(M.d).map(([k, v]) => ['d', k, v])].sort((a, b) => String(a[2].n).localeCompare(String(b[2].n), 'ko'));
      return `<details class="lgbls lgmemo"><summary>메모 <small>${ms.length}건 · 누구인지 적어 둔 IP · 기기</small></summary>${ms.length ? ms.map(([t, k, v]) => `<div class="lgbl"><span class="btchip">${t === 'ip' ? 'IP' : '기기'}</span><b>${esc(v.n)}</b><small class="mono">${esc(t === 'ip' ? k.replace(/^v6_/, '').replace(/[_-]/g, t === 'ip' && !k.startsWith('v6_') ? '.' : ':') + (k.startsWith('v6_') ? '::/64' : '') : l9Short(k))}</small><button class="btn" data-act="bt-logmemo1" data-t="${t}" data-k="${esc(k)}" data-n="${esc(v.n)}">수정</button><button class="btn" data-act="bt-logmemo0" data-t="${t}" data-k="${esc(k)}">지우기</button></div>`).join('') : '<div class="sub">아직 메모가 없습니다 — 기록 줄의 [메모] 로 붙입니다.</div>'}</details>`; })()}
    <div class="sec">접속 기록 <small>${nf(rows.length)}건${BTLOG.at ? ' · ' + BX.hmStr(BTLOG.at) + ' 기준' : ''} · 60일 보관</small></div>
    <div class="lglist">${view.length ? view.map(row).join('') : '<div class="empty" style="padding:18px">기록이 없습니다</div>'}</div>
    ${pages > 1 ? `<div class="ctrls lgpg"><button class="btn" data-act="bt-logpg" data-v="${BTLOG.pg - 1}"${BTLOG.pg ? '' : ' disabled'}>‹ 이전</button><span class="sub">${BTLOG.pg + 1} / ${pages}</span><button class="btn" data-act="bt-logpg" data-v="${BTLOG.pg + 1}"${BTLOG.pg < pages - 1 ? '' : ' disabled'}>다음 ›</button></div>` : ''}
  </div>`;
}
async function btLogBlock(t, k, on, b){
  const B = BTLOG.blk || {u: {}, ip: {}, d: {}}, noteOf = (tt, kk) => (B[tt] && B[tt][kk] && B[tt][kk].note) || '';
  if(on){   // 운영진 자신을 막으면 되돌릴 화면에 들어올 수 없음 → 막음
    const me = BSTORE.uid();
    if(t === 'ip' && L9ACT.ik && k === L9ACT.ik){ toast('지금 이 기기의 IP 입니다 — 자기 자신은 차단할 수 없습니다'); return; }
    if(t === 'd' && (k === L9DEV || (b && b.dataset.u && b.dataset.u === me))){ toast('지금 이 기기(운영진 계정)입니다 — 자기 자신은 차단할 수 없습니다'); return; }
  }
  try{
    if(!on && t === 'd'){ const m = /계정 ([A-Za-z0-9_-]+)/.exec(noteOf('d', k)); await BSTORE.sec('secBlkSet', 'd', k, false); if(m) await BSTORE.sec('secBlkSet', 'u', m[1], false); }
    else if(!on && t === 'u'){ const m = /기기 ([A-Za-z0-9_-]+)/.exec(noteOf('u', k)); await BSTORE.sec('secBlkSet', 'u', k, false); if(m) await BSTORE.sec('secBlkSet', 'd', m[1], false); }
    else if(t === 'd'){
      const uid = b && b.dataset.u || '';
      await BSTORE.sec('secBlkSet', 'd', k, on, uid ? '계정 ' + uid : '');
      if(uid) await BSTORE.sec('secBlkSet', 'u', uid, on, '기기 ' + k);
    }else if(t === 'ip') await BSTORE.sec('secBlkSet', 'ip', k, on, (b && b.dataset.ip || k));
    else await BSTORE.sec('secBlkSet', t, k, on, '');
    toast(on ? '차단했습니다 — 그 기기는 다음 확인 때(사이트를 열 때 · 열려 있으면 몇 분 안에) 막힙니다' : '차단을 풀었습니다 — 그 기기는 다음 확인 때 다시 열립니다');
  }catch(e){ toast('실패 — ' + (e && (e.code || e.message) || '')); }
  BTLOG.at = 0; await btLogLoad(true);
}
function btShotTab(){
  const p = btPeriod(), cuts = btPeriodCuts(p, 'all'), cnt = btShotCount(), now = Date.now();
  const withN = cuts.filter(c => cnt.get(c.k)).length, tot = cuts.reduce((a, c) => a + (cnt.get(c.k) || 0), 0);
  const shty = BTS.shty === 'week' || BTS.shty === 'other' ? BTS.shty : 'all', isW = c => btIsWk(c), nW = cuts.filter(isW).length;   // v1.9.27 전체 / 요일보스 / 일반 보스
  const view = cuts.filter(c => (shty === 'all' || (shty === 'week') === isW(c)) && (BTS.shf === 'has' ? cnt.get(c.k) : BTS.shf === 'none' ? !cnt.get(c.k) : true));
  if(!cuts.some(c => c.k === BTS.shk)) BTS.shk = (view[0] || {}).k || '';
  const head = `${btPeriodCtrls()}<div class="ctrls btf"><span class="lbl">보스</span>${seg('bt-shty', shty, [['all', `전체 ${cuts.length}`], ['week', `요일보스 ${nW}`], ['other', `일반 보스 ${cuts.length - nW}`]])}<span class="lbl">사진</span>${seg('bt-shf', BTS.shf, [['all', `전체 처치 ${cuts.length}`], ['has', `사진 있음 ${withN}`], ['none', `사진 없음 ${cuts.length - withN}`]])}
    <span class="sp"></span><span class="sub">사진 <b>${nf(tot)}</b>장 · 카드를 고르고 캡처를 <kbd>Ctrl</kbd>+<kbd>V</kbd> 하거나 사진을 끌어다 놓으면 바로 올라갑니다</span></div>`;
  if(!view.length) return head + `<div class="empty" style="padding:20px 16px">${cuts.length ? '조건에 맞는 처치가 없습니다' : '이 기간에 처치 기록이 없습니다 — 타이머에서 [컷] 또는 [등록]'}</div>`;
  const days = new Map(); for(const c of view){ const d = BX.ymd(c.t); if(!days.has(d)) days.set(d, []); days.get(d).push(c); }
  const card = c => { const b = BTD.by.get(c.b), sh = btShotsOf(c.k), ed = btShotCan(c.k), on = c.k === BTS.shk;
    return `<div class="shc${on ? ' on' : ''}${sh.length ? '' : ' empty0'}" data-drop="${esc(c.k)}"><div class="shch"><button class="shct" data-act="bt-shsel" data-c="${esc(c.k)}" aria-pressed="${on}" title="고르면 Ctrl+V 붙여넣기가 이 처치로 들어갑니다">
      <b class="t">${BX.hmStr(c.t)}</b>${btImg(b)}<span class="nm"><b>${esc(btNm(b))}</b><small>${c.lk ? '🔒 저장됨 · ' : ''}참여 ${c.part.length}명 · 사진 ${sh.length}장${on ? ' · 붙여넣기 대상' : ''}</small></span></button>
      <button class="btchip" data-act="bt-cedit" data-k="${esc(c.k)}">수정</button><button class="btchip" data-act="bt-shgo" data-c="${esc(c.k)}">참여 체크 ›</button></div>
      <div class="shg">${sh.map(x => btThumb(x, ed, 'cut')).join('')}${ed && sh.length < BT_SHOT_MAX ? btShAdd('cut', c.k) : ''}${!ed && !sh.length ? `<span class="sub">사진 없음 (${c.lk ? '저장됨 — 참여 체크에서 [해제]' : '정산 확정'})</span>` : ''}</div></div>`; };
  return head + [...days].map(([d, cs]) => { const dm = BX.ymdMs(d); return `<div class="shday"><b>${BX.mdStr(dm)}(${BX.DOW[new Date(dm + 9 * 3600e3).getUTCDay()]})</b><span class="sub">처치 ${cs.length}건 · 사진 ${cs.reduce((a, c) => a + (cnt.get(c.k) || 0), 0)}장</span></div><div class="shcs">${cs.map(card).join('')}</div>`; }).join('');
}
async function btFillLoot(){
  const id = Number(BTS.open); const el = $('#btLoot' + id); if(!el) return;
  const b = BTD.by.get(id), G = await loadDrops();
  if(!G){ el.innerHTML = '<span class="sub">드랍표가 없습니다 (드랍율 메뉴 참고)</span>'; return; }
  if(!G.monIdx){
    G.monIdx = new Map(G.mons.map((m, i) => [m[0], i])); G.itemIdx = new Map(G.items.map((it, i) => [it[0], i])); G.byMon = new Map();
    for(let i = 0; i < G.nm; i++){ const s = G.u[i * 5]; let a = G.byMon.get(s); if(!a) G.byMon.set(s, a = []); a.push(i); }
  }
  const mis = b.mons.map(x => G.monIdx.get(x)).filter(x => x !== undefined);
  const rewI = new Set(b.rew.map(x => G.itemIdx.get(x)).filter(x => x !== undefined));
  // v1.9.32 신화 등 높은 등급은 확률이 낮아 '확률 높은 60개'에서 늘 밀려남 → 주요 보상 · 신화를 맨 위에 항상, 그다음 확률순 + 등급 고르기
  const gM = G.grades.indexOf('신화'), grOf = r => G.items[r.ii][2];
  const all = mis.flatMap(m => G.byMon.get(m) || []).map(i => ({i, ii: G.u[i * 5 + 1], rate: rateOf(G, i)}));
  const gcnt = new Map(); for(const r of all) gcnt.set(grOf(r), (gcnt.get(grOf(r)) || 0) + 1);
  const lg = Number.isInteger(BTS.lg) && gcnt.has(BTS.lg) ? BTS.lg : -1;
  const pri = r => rewI.has(r.ii) ? 2 : grOf(r) === gM ? 1 : 0;
  const rows = all.filter(r => lg < 0 || grOf(r) === lg).sort((x, y) => pri(y) - pri(x) || y.rate - x.rate);
  const nTop = rows.filter(r => pri(r) > 0).length, lim = Math.max(60, nTop + 30);
  const gseg = all.length ? `<div class="ctrls btlg"><span class="lbl">등급</span>${seg('bt-lg', String(lg), [['-1', `전체 ${all.length}`], ...[...gcnt.keys()].sort((a, b) => b - a).map(g => [String(g), `${G.grades[g]} ${gcnt.get(g)}`])])}</div>` : '';
  const rewTxt = b.rew.map((x, k) => { const ii = G.itemIdx.get(x); return ii !== undefined ? esc(G.items[ii][1]) : esc(b.rewn[k] || '아이템 ' + x); });
  let detail = '';
  if(BTS.li >= 0 && G.byItem.get(BTS.li)){
    const src = (G.byItem.get(BTS.li) || []).slice(), best = src.reduce((x, i) => rateOf(G, i) > rateOf(G, x) ? i : x, src[0]);
    detail = dropDetail(G, {ii: BTS.li, it: G.items[BTS.li], src, best, rate: rateOf(G, best)});
  }
  el.innerHTML = `${rewTxt.length ? `<div class="btrw"><span class="lbl">주요 보상</span> ${rewTxt.map(x => `<span class="cfb c1">${x}</span>`).join('')}</div>` : ''}${gseg}
    ${rows.length ? `<div class="tbl" style="margin:6px 0 0"><table class="rk drt"><tr><th class="l">아이템</th><th>확률</th><th class="hide-s">개수</th></tr>
      ${rows.slice(0, lim).map(r => `<tr class="rkrow${rewI.has(r.ii) ? ' drbest' : ''}" data-act="bt-item" data-v="${r.ii}" tabindex="0"><td class="l"><b style="color:${GRADE_C[G.items[r.ii][2]] || ''}">${esc(G.items[r.ii][1])}</b> ${gradeTag(G, G.items[r.ii][2])}</td>
      <td><b class="dg">${nu(rateStr(r.rate))}</b></td><td class="hide-s">${amtStr(G.u[r.i * 5 + 3], G.u[r.i * 5 + 4])}개</td></tr>`).join('')}</table></div>${rows.length > lim ? `<div class="sub" style="padding:6px 0">${nTop ? '주요 보상 · 신화 전부 + ' : ''}확률 높은 순으로 ${nf(lim)}개까지 표시 (전체 ${nf(rows.length)}개 — 위 [등급]으로 거르거나 드랍율 메뉴)</div>` : ''}`
      : `<div class="sub" style="padding:6px 0">${!mis.length ? '드랍표에 이 보스의 몬스터가 없습니다' : '드랍 목록이 없습니다'}</div>`}${detail ? `<div class="btdet">${detail}</div>` : ''}`;
  el.innerHTML = NB(el.innerHTML);
}
function btDiscord(){
  const now = Date.now(), end = now + 3 * 3600e3, rows = btRows(now).filter(r => (r.st.state === 'present') || (isFinite(r.st.at) && r.st.at > now && r.st.at <= end && r.st.state !== 'late')).sort((a, b) => a.st.at - b.st.at);
  const head = `[보스 젠] ${BX.mdStr(now)} ${BX.hmStr(now)} 기준 · 앞으로 3시간`;
  return rows.length ? head + '\n' + rows.map(r => `${r.st.state === 'present' ? '등장 중' : BX.hmStr(r.st.at)} ${r.b.name}${r.b.lvl ? ' Lv.' + r.b.lvl : ''}${r.b.map ? ' · ' + r.b.map : ''}`).join('\n') : head + '\n젠 예정인 보스가 없습니다';
}
async function copyText(t){
  try{ await navigator.clipboard.writeText(t); return true; }catch(e){}
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
  let ok = false; try{ ok = document.execCommand('copy'); }catch(e){} a.remove(); return ok;
}

/* ---------- 알림 · 탭 제목 · 1초 갱신 */
function btBeep(){
  try{ const A = new (window.AudioContext || window.webkitAudioContext)(), t0 = A.currentTime;
    for(const k of [0, 0.28]){ const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; o.connect(g); g.connect(A.destination); g.gain.setValueAtTime(.12, t0 + k); g.gain.exponentialRampToValueAtTime(.001, t0 + k + .22); o.start(t0 + k); o.stop(t0 + k + .24); }
    setTimeout(() => A.close(), 900); }catch(e){}
}
/* ---------- v1.9.39 음성 안내: "21시 30분 카테나 10분 전 입니다." / 1분 이하 · 등장은 "… 곧 등장입니다." (브라우저 음성 합성, 한국어 목소리) */
function btSpeakText(b, at, mins){ const d = new Date(at + 9 * 3600e3), h = d.getUTCHours(), m = d.getUTCMinutes(); const tm = `${h}시${m ? ' ' + m + '분' : ''}`;
  return mins <= 1 ? `${tm} ${b.name} 곧 등장입니다.` : `${tm} ${b.name} ${mins}분 전 입니다.`; }
// v1.9.41 한국어 목소리: 자연스러운 순 (신경망 'Natural' > 온라인 목소리 > 구글 > 기기 기본)
const btVoiceScore = v => /natural|neural/i.test(v.name) ? 4 : /online/i.test(v.name) || v.localService === false ? 3 : /google/i.test(v.name) ? 2 : 1;   // 온라인(서버) 목소리가 기기 기본(예: Microsoft Heami)보다 자연스러움
// v1.9.43 기본 목소리 = Kyuri (사용자 지정, 있으면 맨 앞) → 없으면 자연스러운 순
function btKoVoices(){ try{ return (window.speechSynthesis?.getVoices() || []).filter(x => /^ko/i.test(x.lang)).sort((a, b) => (/kyuri/i.test(b.name) ? 9 : btVoiceScore(b)) - (/kyuri/i.test(a.name) ? 9 : btVoiceScore(a))); }catch(e){ return []; } }
let BT_VCH = false;
function btVoiceWatch(){ if(BT_VCH || !window.speechSynthesis) return; BT_VCH = true; try{ speechSynthesis.addEventListener('voiceschanged', () => { if(route() === 'boss' && BTS.tab === 'set') render(); }); }catch(e){} }
function btSpeak(text){
  try{ const S = window.speechSynthesis; if(!S || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.05; u.volume = 1;
    const vs = btKoVoices(), v = vs.find(x => x.name === BCFG.vname) || vs[0]; if(v) u.voice = v;
    S.speak(u); return true; }catch(e){ return false; }
}
// 알림 소리: 설정이 음성 안내면 읽어 주고(안 되면 알림음), 아니면 알림음
function btAlertSound(b, at, mins){ if(BCFG.voice === 'voice' && btSpeak(btSpeakText(b, at, mins))) return; btBeep(); }
// 알림 대상 (전체 · 요일보스 · 일반 보스) — 공허 보스는 일반 쪽
// v1.9.42 알림에서 빼는 보스 (사용자 요청: 라탄 · 파르토 · 네드라 와 공허의 라탄 · 파르토 · 네드라) — 서버(푸시)도 같은 목록
const BT_NOALERT = new Set([3001, 3002, 3003, 3025, 3026, 3027]);
const btKindOk = b => !BT_NOALERT.has(b.id) && (BCFG.kind === 'week' ? b.type === 'week' : BCFG.kind === 'time' ? b.type !== 'week' : true);
/* ---------- v1.9.20 화면 알림: 접속해 있을 때 10 / 5 / 1분 전 — 화면 깜빡임 · 가운데 팝업 (이 기기 설정) */
const BT_SCR = new Set(), BT_POP = new Map();
function btFlash(){
  if(!BCFG.flash) return;
  let el = document.getElementById('btFlash'); if(el) el.remove();
  el = document.createElement('div'); el.id = 'btFlash'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el);
  setTimeout(() => el.remove(), 3300);
}
function btPopDraw(now){
  let el = document.getElementById('btPop');
  for(const [k, x] of BT_POP) if(now - x.at > 2 * 60e3) BT_POP.delete(k);
  if(!BT_POP.size){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement('div'); el.id = 'btPop'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', '보스 젠 알림'); document.body.appendChild(el); }
  const list = [...BT_POP.values()].sort((a, b) => a.at - b.at);
  el.innerHTML = `<div class="bpw"><div class="bph"><b>보스 젠 알림</b><span class="sub">${BX.fmtAt(now)}</span></div>
    ${list.map(x => `<div class="bpr${x.at <= now ? ' on' : ''}">${btImg(x.b)}<div class="bpn"><b>${esc(x.b.name)}</b>${btTagHtml(x.b)}<div class="sub">${BX.hmStr(x.at)} 젠${x.b.map ? ' · ' + esc(x.b.map) : ''}</div></div>
      <div class="bpt">${x.at > now ? BX.fmtDur(x.at - now) : '젠!'}<small>${x.at > now ? `${x.step}분 알림` : '등장'}</small></div></div>`).join('')}
    <div class="bpf"><button class="btn pri" data-act="bt-popok">확인</button></div></div>`;
}
function btScrAlert(r, step, now){
  const k = r.b.id + '_' + r.st.at;
  BT_POP.set(k, {b: r.b, at: r.st.at, step});
  btFlash(); if(BCFG.pop) btPopDraw(now); else BT_POP.clear();
  if(BCFG.sound && !BCFG.notify) btAlertSound(r.b, r.st.at, step);
}
function btScrCheck(pool, now){
  const steps = (BCFG.steps || []).slice().sort((a, b) => a - b); if(!steps.length || (!BCFG.flash && !BCFG.pop)) return;
  for(const r of pool){
    if(!(r.st.state === 'wait' || r.st.state === 'soon')) continue;
    const d = r.st.at - now; if(!(d > 0)) continue;
    const step = steps.find(n => d <= n * 60e3); if(step === undefined) continue;
    const k = r.b.id + '_' + r.st.at + '_' + step; if(BT_SCR.has(k)) continue;
    for(const n of steps) if(n >= step) BT_SCR.add(r.b.id + '_' + r.st.at + '_' + n);   // 늦게 열었으면 가장 가까운 단계 하나만
    if(BT_SCR.size > 1200) BT_SCR.clear();
    btScrAlert(r, step, now);
  }
}
function btTick(){
  if(!BSTORE || !BTD.boss.length) return;
  const now = Date.now(), rows = btRows(now), map = new Map(rows.map(r => [r.b.id, r]));
  if((route() === 'boss' && BTS.tab === 'timer') || route() === 'wg'){
    document.querySelectorAll('[data-bt-at]').forEach(e => { const r = map.get(Number(e.dataset.btAt)); if(r) e.textContent = btRemain(r.st, now); });
    if(rows.map(r => r.b.id + btBucket(r.st, now) + r.st.state).join() !== BTSIG && !btBusy()) render();
  }
  const pool = rows.filter(r => (!BCFG.fav.length || btFav(r.b.id)) && btKindOk(r.b));
  btScrCheck(pool, now); if(BT_POP.size) btPopDraw(now);
  if(BCFG.notify){
    for(const r of pool){
      const d = r.st.at - now;
      if((r.st.state === 'wait' || r.st.state === 'soon') && d > 0 && d <= BCFG.pre * 60e3){
        const k = r.b.id + '_' + r.st.at; if(BT_NOTIFIED.has(k)) continue; BT_NOTIFIED.add(k); if(BT_NOTIFIED.size > 400) BT_NOTIFIED.clear();
        if(BCFG.sound) btAlertSound(r.b, r.st.at, Math.max(1, Math.ceil(d / 60e3)));
        try{ if('Notification' in window && Notification.permission === 'granted') { const ttl = `${r.b.name} 젠 ${Math.max(1, Math.ceil(d / 60e3))}분 전`; new Notification(ttl, {body: `${ttl}\n${BX.hmStr(r.st.at)} 젠${r.b.map ? ' · ' + r.b.map : ''}`, tag: k}); } }catch(e){}
      }
    }
  }
  const nx = pool.filter(r => (r.st.state === 'wait' || r.st.state === 'soon') && isFinite(r.st.at)).sort((a, b) => a.st.at - b.st.at)[0];
  if(L9BLK) return;
  document.title = nx && (BCFG.notify || route() === 'boss' || route() === 'wg') ? `${BX.fmtDur(nx.st.at - now).replace(/^(\d+일 )?/, '$1')} ${nx.b.name} · ${BT_TITLE}` : BT_TITLE;
}
async function btBoot(){ await btLoad(); if(BTD.err) return; btStoreInit(); if(!BTI) BTI = setInterval(btTick, 1000); }

/* ---------- 참여도 탭 */
function btPeriodCtrls(){
  const p = btPeriod();
  return `<div class="ctrls"><span class="lbl">기간</span>${seg('bt-per', BTS.per, [['this', '이번 주'], ['last', '지난 주'], ['range', '날짜 범위']])}
    ${BTS.per === 'range' ? `<input type="date" data-ch="bt-from" value="${esc(BTS.from)}" style="width:auto"> ~ <input type="date" data-ch="bt-to" value="${esc(BTS.to)}" style="width:auto">` : ''}
    <span class="sub">${p.from} ~ ${p.to} (금~목 · 매주 금요일 초기화)</span>${btLocked(p.startMs) || btLocked(p.endMs) ? '<span class="cfb c2">정산 확정됨</span>' : ''}</div>`;
}
function btPeriodCuts(p, pk){
  return btCuts().filter(c => c.kind === 'cut' && c.t >= p.startMs && c.t <= p.endMs && (pk === 'all' || (pk === 'week') === btIsWk(c))).sort((a, b) => a.t - b.t);
}
const btCsv = rows => rows.map(r => r.map(v => { if(typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) v = "'" + v; v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
const btTsv = rows => rows.map(r => r.map(v => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
function btPartData(){
  const p = btPeriod(), cuts = btPeriodCuts(p, BTS.pall ? 'all' : 'week'), mem = btMembers();   // v1.9.23 요일보스만 (v1.9.24 [일반 보스도 보기])
  const head = ['길드원', ...cuts.map(c => `${BX.mdStr(c.t)} ${BX.hmStr(c.t)} ${btNm(BTD.by.get(c.b))}`), '합계'];
  const rows = mem.map(m => { const v = cuts.map(c => c.part.includes(m.id) ? 1 : ''); return [m.n, ...v, v.filter(Boolean).length]; });
  return {p, cuts, mem, table: [head, ...rows]};
}
/* ---------- 참여 순위 (v1.9.7): 맨 위, 접기 · 이름 찾기, '참여/처치' 분수 */
function btRank(mem, cntOf, total, title, opt = {}){
  const rows = mem.map(m => ({m, n: cntOf(m.id)})).sort((a, b) => b.n - a.n || a.m.n.localeCompare(b.m.n, 'ko'));
  if(!rows.length) return '';
  const mob = window.matchMedia('(max-width:640px)').matches, q = String(BTS.dq || '').trim();
  const top = Math.max(1, rows[0].n), open = BTS.drk === undefined ? !mob : BTS.drk === 1, all = open && (!mob || BTS.drkAll);
  const tops = rows.filter(r => r.n === rows[0].n && r.n), meHit = q ? rows.find(r => btNameHit(r.m.n, q)) : null;
  const summary = rows[0].n ? `1위 ${esc(tops[0].m.n)}${tops.length > 1 ? ` 외 ${tops.length - 1}명` : ''} ${nf(rows[0].n)}/${nf(total)}` : '아직 참여 체크 없음';
  let rk = 0, prev = -1;
  const li = rows.map((r, i) => { if(r.n !== prev){ rk = i + 1; prev = r.n; } return {r, rk}; });
  const shown = !open ? [] : all ? li : li.slice(0, 3);
  return `<section class="btrk"><div class="btrkh2"><button class="rkt" data-act="bt-drk" aria-expanded="${open}"><i>${open ? '▾' : '▸'}</i><b>${esc(title)}</b></button><small>${open ? `처치 ${nf(total)}건 기준 · 참여 많은 순` : `${summary}${meHit ? ` · ${esc(meHit.m.n)} ${nf(meHit.n)}/${nf(total)}` : ''} · 눌러서 펼치기`}</small>
      <span class="sp"></span>${opt.find === false || !open ? '' : `<input class="q rkq" data-in="bt-dq" value="${esc(q)}" placeholder="내 이름 찾기" aria-label="이름 찾기">`}</div>
    ${open ? `<ol class="btrank${BTS.drkAll ? ' all' : ''}">${shown.map(({r, rk}) => `<li class="${r.n ? '' : 'z'}${rk <= 3 && r.n ? ' t' + rk : ''}${q && btNameHit(r.m.n, q) ? ' hit' : ''}"><span class="rk">${r.n ? rk : '-'}</span><span class="nm">${esc(r.m.n)}</span>
      <span class="bar"><i style="width:${(r.n / top * 100).toFixed(1)}%"></i></span><b>${nf(r.n)}<small>/${nf(total)}</small></b><span class="pc">${total ? Math.round(r.n / total * 100) : 0}%</span></li>`).join('')}</ol>
      ${!all ? `<button class="btchip rkall" data-act="bt-drkall">전체 ${rows.length}명 보기 ▾</button>` : mob ? (rows.length > 3 ? '<button class="btchip rkall" data-act="bt-drkall">상위 3명만 ▴</button>' : '') : rows.length > 9 ? `<button class="btchip rkall" data-act="bt-drkall">${BTS.drkAll ? '줄이기 ▴' : `전체 ${rows.length}명 보기 ▾`}</button>` : ''}` : ''}</section>`;
}
/* ---------- 참여도: 일자별 기록 · 체크 (v1.9.7 전면 개편) — 왼쪽 처치 목록 · 오른쪽 선택한 처치 체크판 */
// 처치를 고른 뒤: 목록 · 띠에서 선택 항목이 보이게
function btDayFocus(){ requestAnimationFrame(() => { document.querySelector('.dkr.on')?.scrollIntoView({block: 'nearest'}); document.querySelector('.dkc.on')?.scrollIntoView({block: 'nearest', inline: 'center'}); }); }
function btDayKey(){ const today = BX.ymd(Date.now()); return /^\d{4}-\d{2}-\d{2}$/.test(BTS.day || '') ? BTS.day : today; }
// v1.9.23 참여 체크는 요일보스만 (일반 · 공허 보스 참여는 분배에서 빠짐)
// v1.9.27 일자별: '하루' 또는 '기간'(BTS.dmode = 'range', BTS.dfrom ~ BTS.dto)
function btDayRange(){
  if(BTS.dmode !== 'range'){ const d = btDayKey(), st = BX.ymdMs(d); return {range: false, st, en: st + 86400e3 - 1, from: d, to: d, label: d}; }
  const now = Date.now(), today = BX.ymd(now), w = BX.weekRange(now, 0), ok = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '');
  let from = ok(BTS.dfrom) ? BTS.dfrom : w.from, to = ok(BTS.dto) ? BTS.dto : (w.to > today ? today : w.to); if(from > to){ const x = from; from = to; to = x; }
  BTS.dfrom = from; BTS.dto = to;
  return {range: true, st: BX.ymdMs(from), en: BX.ymdMs(to) + 86400e3 - 1, from, to, label: `${from} ~ ${to}`};
}
function btDayCuts(){ const r = btDayRange(); return btCuts().filter(c => c.kind === 'cut' && c.t >= r.st && c.t <= r.en && (BTS.pall || btIsWk(c))).sort((a, b) => a.t - b.t); }
function btDayTab(){
  const day = btDayKey(), st = BX.ymdMs(day), today = BX.ymd(Date.now()), R = btDayRange(), rg = R.range, tlab = c => rg ? `${BX.mdStr(c.t)} ${BX.hmStr(c.t)}` : BX.hmStr(c.t);
  const mem = btMembers(), cuts = btDayCuts(), ids = new Set(mem.map(m => m.id));
  const dow = BX.DOW[new Date(st + 9 * 3600e3).getUTCDay()], wk = BX.weekRange(st + 12 * 3600e3, 0);
  const pn = c => c.part.filter(id => ids.has(id)).length, todo = cuts.filter(c => !pn(c));
  if(!cuts.some(c => c.k === BTS.dk)) BTS.dk = (todo[0] || cuts[cuts.length - 1] || {}).k || '';
  const nav = `<div class="btday">${seg('bt-dmode', rg ? 'range' : 'day', [['day', '하루'], ['range', '기간']])}${rg
    ? `<input type="date" data-ch="bt-dfrom" value="${R.from}" max="${today}" aria-label="시작 날짜"><span class="lbl">~</span><input type="date" data-ch="bt-dto" value="${R.to}" max="${today}" aria-label="끝 날짜">
      <button class="btchip" data-act="bt-drq" data-v="w0">이번 주</button><button class="btchip" data-act="bt-drq" data-v="w-1">지난 주</button><button class="btchip" data-act="bt-drq" data-v="d7">최근 7일</button>`
    : `<button class="btchip" data-act="bt-dayg" data-v="-1" aria-label="전날">‹<span class="ml"> 전날</span></button>
    <input type="date" data-ch="bt-day" value="${day}" aria-label="날짜"><b class="dw">${dow}요일</b>
    <button class="btchip" data-act="bt-dayg" data-v="1"${day >= today ? ' disabled' : ''} aria-label="다음날"><span class="ml">다음날 </span>›</button>${day !== today ? '<button class="btchip" data-act="bt-dayg" data-v="0">오늘</button>' : ''}`}
    <span class="sp"></span>${btPallBtn()}<span class="dstat">${BTS.pall ? '처치' : '요일보스 처치'} <b>${cuts.length}</b>건 · 체크 <b class="${todo.length ? 'w' : 'ok'}">${cuts.length - todo.length}</b>/${cuts.length}</span>${rg ? '' : `<span class="dwk">주간 ${esc(wk.from.slice(5))}(금)~${esc(wk.to.slice(5))}(목)</span>`}</div>`;
  const vis = btVisible().filter(b => BTS.pall || b.type === 'week').sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const add = `<div class="btdadd" id="btDadd"><span class="lbl">빠진 요일보스 처치 추가</span><select id="btAddB" aria-label="보스"><option value="">보스 선택</option>${vis.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>
    ${rg ? `<input type="date" id="btAddD" value="${R.to}" max="${today}" aria-label="처치 날짜">` : ''}<input type="time" id="btAddT" step="60" value="${(rg ? R.to : day) === today ? BX.hmStr(Date.now()) : '12:00'}" aria-label="처치 시각"><button class="btn" data-act="bt-dadd">추가하고 참여자 체크</button></div>`;
  if(!mem.length) return nav + `<div class="empty" style="padding:14px 16px">길드원 명단이 비어 있습니다 — 아래 [길드원 명단 편집]에서 ${btAdmin() ? '먼저 추가하세요' : '운영진이 먼저 추가해야 합니다'}</div>` + add;
  if(!cuts.length) return nav + `<div class="empty" style="padding:22px 16px">${R.label} ${BTS.pall ? '' : '요일보스 '}처치 기록이 없습니다 — 타이머 탭에서 [컷]하면 여기에 생깁니다${BTS.pall ? '' : ' (참여 체크는 요일보스만 · 일반 보스 기록은 [일반 보스도 보기])'}</div>` + add;
  const cnt = id => cuts.filter(c => c.part.includes(id)).length;
  const sel = cuts.find(c => c.k === BTS.dk), si = cuts.indexOf(sel), b = BTD.by.get(sel.b), n = pn(sel), ro = btRO(sel.t), lk = sel.lk, dis = ro || lk ? ' disabled' : '', q = String(BTS.dq || '').trim();
  const nextTodo = todo.find(c => c.t > sel.t) || todo[0];
  const list = (BTS.du ? todo : cuts), shc = btShotCount(), shs = btShotsOf(sel.k);
  const rowsHtml = list.map(c => { const i = cuts.indexOf(c), bb = BTD.by.get(c.b), k = pn(c);
    return `<button class="dkr${c.k === sel.k ? ' on' : ''}${k ? '' : ' todo'}" data-act="bt-ksel" data-c="${esc(c.k)}"><span class="no">${i + 1}</span><span class="t">${tlab(c)}</span><span class="nm">${shc.get(c.k) ? `<span class="shn" title="증빙 사진 ${shc.get(c.k)}장">사진${shc.get(c.k)}</span> ` : ''}${esc(btNm(bb))}</span><span class="pc">${c.lk ? '<span class="lkm" title="저장됨(잠김)">🔒</span>' : ''}${k ? `${k}명` : '! 체크 필요'}</span></button>`; }).join('') || '<div class="sub" style="padding:12px">체크 안 된 처치가 없습니다 ✓</div>';
  const board = `<div class="dkb" id="btDkb"><div class="dkstep">① 처치 고르기 → ② 참여자 · 사진 넣기 → ③ <b>[저장]</b>(잠금)<span class="ml"> → 다음 처치</span></div>
      <div class="dkh"><button class="btchip" data-act="bt-ksel" data-c="${esc((cuts[si - 1] || {}).k || '')}"${si ? '' : ' disabled'} aria-label="이전 처치">‹ 이전</button>
        <span class="ix">${si + 1}<small>/${cuts.length}</small></span><b class="t">${tlab(sel)}</b>${lk ? '<span class="cfb c3 lkb">🔒 저장됨</span>' : ''}${b?.img ? `<img class="bimg" src="${esc(b.img)}" alt="" width="40" height="40">` : ''}
        <span class="nmw"><b class="n">${esc(btNm(b))}</b><span class="ty">${b ? (b.type === 'week' ? '요일보스 · 분배 요일보스 몫으로 셈' : BT_ENDING[b.type] + ' 보스 · 분배에는 안 셈 (기록용)') : ''}</span></span>
        <span class="sp"></span><span class="cnt">참여 <b>${n}</b>/${mem.length}명</span>
        <button class="btchip" data-act="bt-ksel" data-c="${esc((cuts[si + 1] || {}).k || '')}"${si < cuts.length - 1 ? '' : ' disabled'} aria-label="다음 처치">다음 ›</button>
        ${nextTodo && nextTodo.k !== sel.k ? `<button class="btchip on nx" data-act="bt-ksel" data-c="${esc(nextTodo.k)}">다음 미체크 ›</button>` : ''}</div>
      <div class="dkq"><span class="lbl">한 번에</span><button class="btchip" data-act="bt-kall" data-c="${esc(sel.k)}"${dis}>모두 참여 <kbd>A</kbd></button><button class="btchip" data-act="bt-klast" data-c="${esc(sel.k)}"${dis}>지난번과 같게 <kbd>L</kbd></button><button class="btchip del" data-act="bt-knone" data-c="${esc(sel.k)}"${dis || (n ? '' : ' disabled')}>모두 해제</button>
        <button class="btchip dkselm-m" data-act="bt-kselm">여러 개 선택</button><span class="sp"></span><button class="btchip${BTS.dauto ? ' on' : ''}" data-act="bt-dautot" aria-pressed="${!!BTS.dauto}" title="켜면 [모두 참여] · [지난번과 같게]를 누른 뒤 다음 처치로 넘어감">자동 다음 처치: <b>${BTS.dauto ? '켜짐' : '꺼짐'}</b></button>${ro ? '<span class="cfb c2">정산 확정 — 운영진만 수정</span>' : ''}</div>
      <div class="dkg" role="group" aria-label="참여한 길드원">${mem.map(m => { const on = sel.part.includes(m.id); return `<button class="pchk${on ? ' on' : ''}${q && btNameHit(m.n, q) ? ' hit' : ''}" data-act="bt-pt" data-c="${esc(sel.k)}" data-m="${esc(m.id)}" aria-pressed="${on}" title="${esc(m.n)}"${dis}><i>${on ? '✓' : ''}</i><span>${esc(m.n)}</span></button>`; }).join('')}</div>
      <div class="dksh" data-drop="${esc(sel.k)}"><div class="dkshh"><b>증빙 사진</b><span class="sub">${shs.length}장 · 캡처 후 <kbd>Ctrl</kbd>+<kbd>V</kbd> 로 바로 붙여넣기 · 끌어다 놓기</span></div>
        <div class="shg">${shs.map(x => btThumb(x, !ro && !lk, 'cut')).join('')}${!ro && !lk && shs.length < BT_SHOT_MAX ? btShAdd('cut', sel.k) : ''}${(ro || lk) && !shs.length ? '<span class="sub">사진 없음</span>' : ''}</div></div>
      <div class="dkf"><span class="sub">이 처치:</span><button class="btchip" data-act="bt-cedit" data-k="${esc(sel.k)}"${dis}>시각 수정</button><button class="btchip del" data-act="bt-kdel" data-c="${esc(sel.k)}"${dis}>삭제</button>
        <span class="sub keys">키보드: ↑↓ 처치 · A 모두 · L 지난번 · N 다음 미체크</span><span class="sp"></span>
        ${lk ? `<span class="sub">저장됨 — 고치려면 [해제]</span><button class="btn dklk off" data-act="bt-kunlock" data-c="${esc(sel.k)}"${ro ? ' disabled' : ''}>해제</button>` : `<button class="btn pri dklk" data-act="bt-klock" data-c="${esc(sel.k)}"${ro ? ' disabled' : ''} title="참여자 · 사진을 확정하고 잠급니다">저장</button>`}</div></div>`;
  const sm = !!BTS.kselm, nsel = list.filter(c => BTKSEL.has(c.k)).length;
  // v1.9.22 선택 모드: 고른 처치 여러 건에 참여자를 한 번에
  const selCuts = list.filter(c => BTKSEL.has(c.k)), kmm = BTS.kmm === 'set' ? 'set' : 'add', nm0 = mem.filter(m => BTKMEM.has(m.id)).length;
  const multi = `<div class="dkb dkm"><div class="dkstep">① 왼쪽에서 처치 여러 개 체크 → ② 참여한 이름 누르기 → ③ <b>[선택한 처치에 넣기]</b></div>
      <div class="dkh"><b class="n">선택한 처치 ${selCuts.length}건</b><span class="sp"></span><span class="cnt">고른 사람 <b>${nm0}</b>/${mem.length}명</span></div>
      <div class="dkmc">${selCuts.length ? selCuts.map(c => `<span class="cfb c3">${BX.hmStr(c.t)} ${esc(btNm(BTD.by.get(c.b)))}${pn(c) ? ` · ${pn(c)}명` : ''}</span>`).join('') : '<span class="sub">왼쪽 목록에서 처치를 체크하세요</span>'}</div>
      <div class="dkq"><span class="lbl">한 번에</span><button class="btchip" data-act="bt-kmall">모두 고르기</button><button class="btchip" data-act="bt-kmlast"${selCuts.length ? '' : ' disabled'} title="선택한 첫 처치의 보스를 지난번에 잡은 참여자">지난번과 같게</button><button class="btchip del" data-act="bt-kmnone"${nm0 ? '' : ' disabled'}>모두 해제</button></div>
      <div class="dkg" role="group" aria-label="넣을 길드원">${mem.map(m => { const on = BTKMEM.has(m.id); return `<button class="pchk${on ? ' on' : ''}${q && btNameHit(m.n, q) ? ' hit' : ''}" data-act="bt-kmt" data-m="${esc(m.id)}" aria-pressed="${on}" title="${esc(m.n)}"><i>${on ? '✓' : ''}</i><span>${esc(m.n)}</span></button>`; }).join('')}</div>
      <div class="dkf dkmf"><span class="lbl">넣는 방식</span>${seg('bt-kmm', kmm, [['add', '추가 (이미 체크된 사람 유지)'], ['set', '바꾸기 (고른 사람만 남김)']])}
        <span class="sp"></span><button class="btn pri" data-act="bt-kmapply"${selCuts.length && (nm0 || kmm === 'set') ? '' : ' disabled'}>선택한 처치 ${selCuts.length}건에 넣기</button></div></div>`;
  const rowsSel = !sm ? rowsHtml : list.map(c => { const i = cuts.indexOf(c), on = BTKSEL.has(c.k), ro2 = btRO(c.t) || c.lk;
    return `<label class="dkrs${on ? ' on' : ''}${ro2 ? ' ro' : ''}"><input type="checkbox" data-ch="bt-kck" value="${esc(c.k)}"${on ? ' checked' : ''}${ro2 ? ` disabled title="${c.lk ? '저장(잠김)됨 — [해제] 후' : '정산 확정 — 운영진만'}"` : ''}><span class="no">${i + 1}</span><span class="t">${tlab(c)}</span><span class="nm">${esc(btNm(BTD.by.get(c.b)))}</span><span class="pc">${pn(c) ? `${pn(c)}명` : '0명'}</span></label>`; }).join('');
  const head = sm ? `<div class="dklh sel"><b>선택 ${nsel}건</b><span class="sp"></span><button class="btchip" data-act="bt-kselall">${nsel === list.length && list.length ? '선택 해제' : '전체 선택'}</button><button class="btchip del" data-act="bt-kseldel"${nsel ? '' : ' disabled'}>선택 삭제</button><button class="btchip" data-act="bt-kselm">완료</button></div>`
    : `<div class="dklh"><b>처치 목록</b><span class="sp"></span><button class="btchip${BTS.du ? ' on' : ''}" data-act="bt-du" aria-pressed="${!!BTS.du}">미체크만 (${todo.length})</button><button class="btchip" data-act="bt-kselm" title="여러 처치를 골라 한 번에 참여자 넣기 · 삭제">여러 개 선택</button></div>`;
  const left = `<div class="dkl">${head}<div class="dkls" id="btKl">${rowsSel}</div>${sm ? '' : '<button class="btchip dkadd" data-act="bt-dkadd">+ 빠진 처치 추가</button>'}</div>`;
  const strip = `<div class="dks" id="btKs">${list.map(c => { const i = cuts.indexOf(c), k = pn(c); return `<button class="dkc${c.k === sel.k ? ' on' : ''}${k ? '' : ' todo'}" data-act="bt-ksel" data-c="${esc(c.k)}"><span>${i + 1} · ${tlab(c)}</span><b>${esc(btNm(BTD.by.get(c.b)))}</b><small>${c.lk ? '🔒' : ''}${k ? '✓' + k : '! 0'}</small></button>`; }).join('')}</div>`;
  return nav + btRank(mem, cnt, cuts.length, rg ? `${R.from.slice(5)} ~ ${R.to.slice(5)} 참여 순위` : `${day.slice(5)}(${dow}) 참여 순위`)
    + `<div class="dk${sm ? ' selm' : ''}">${left}${strip}${sm ? multi : board}</div>` + add;
}
// v1.9.24 참여도 [일반 보스도 보기]: 평소 요일보스만, 켜면 일반 · 공허 처치와 참여자도 보고 고침 (분배는 그대로 요일보스만)
function btPallBtn(){ return `<button class="btchip${BTS.pall ? ' on' : ''}" data-act="bt-pall" aria-pressed="${!!BTS.pall}" title="분배는 요일보스만 계산합니다">${BTS.pall ? '일반 보스도 보는 중 — 요일보스만 보기' : '일반 보스도 보기'}</button>`; }
function btPartTab(){
  const views = `<div class="ctrls btpv"><span class="lbl">보기</span>${seg('bt-pv', BTS.pv, [['day', '일자별 기록 · 체크'], ['week', '기간 표']])}${BTS.pv === 'week' ? seg('bt-pm', BTS.pm, [['boss', '처치별'], ['date', '날짜별 합계']]) : ''}<span class="sp"></span>${btResetBtn('part', BTS.pv === 'week' ? '보고 있는 기간의 참여 체크를 모두 해제' : '고른 날의 참여 체크를 모두 해제')}<button class="btchip del rst" data-act="bt-rst" data-v="partall" title="모든 날짜의 참여 체크를 모두 해제 — 초기화 전 상태는 자동 백업">전체 참여 초기화</button></div>`;
  if(BTS.pv !== 'week') return views + btDayTab() + btMemBox();
  return views + btWeekTab() + btMemBox();
}
function btMemBox(){
  const mem = btMembers();
  if(!btAdmin()) return `<details class="note cgnote"${BTS.mem ? ' open' : ''}><summary>길드원 명단 (${mem.length}명) — 운영진만 편집</summary><div><p class="hint2">${mem.map(m => esc(m.n)).join(' · ') || '비어 있음'}</p><button class="btchip" data-act="bt-gotoadm">운영진 로그인으로</button></div></details>`;
  return `<details class="note cgnote"${BTS.mem ? ' open' : ''}><summary>길드원 명단 편집 (${mem.length}명)</summary><div>
    <div class="f"><label>여러 명 한 번에 추가 (줄 · 쉼표 · 탭으로 구분)</label><textarea class="memo" id="btMnew" rows="3" placeholder="엑셀에서 이름 열을 복사해 붙여넣기"></textarea></div>
    <div class="btpbar"><button class="btn" data-act="bt-madd">추가</button><button class="btn" data-act="bt-msort">명단을 이름순으로 정렬</button></div>
    ${mem.length ? `<div class="btml">${mem.map((m, i) => `<div class="btmr"><input data-ch="bt-mname" data-id="${esc(m.id)}" value="${esc(m.n)}" maxlength="20" aria-label="이름">
      <button class="mini-btn" data-act="bt-mup" data-id="${esc(m.id)}"${i ? '' : ' disabled'}>위</button><button class="mini-btn" data-act="bt-mdown" data-id="${esc(m.id)}"${i < mem.length - 1 ? '' : ' disabled'}>아래</button>
      <button class="mini-btn" data-act="bt-mdel" data-id="${esc(m.id)}">삭제</button></div>`).join('')}</div>` : ''}</div></details>`;
}
function btWeekTab(){
  const {p, cuts, mem} = btPartData(), lock = btLocked(p.startMs);
  const cnt = new Map(mem.map(m => [m.id, cuts.filter(c => c.part.includes(m.id)).length]));
  let view = mem.filter(m => btNameHit(m.n, BTS.pq) && (!BTS.p0 || cnt.get(m.id) > 0));
  if(BTS.ps === 'name') view.sort((a, b) => a.n.localeCompare(b.n, 'ko'));
  else if(BTS.ps === 'most') view.sort((a, b) => cnt.get(b.id) - cnt.get(a.id) || a.n.localeCompare(b.n, 'ko'));
  else if(BTS.ps === 'least') view.sort((a, b) => cnt.get(a.id) - cnt.get(b.id) || a.n.localeCompare(b.n, 'ko'));
  const zero = mem.filter(m => !cnt.get(m.id)).length;
  const head = cuts.map(c => `<th class="bt-ch" data-act="bt-cedit" data-k="${esc(c.k)}" title="${esc(btNm(BTD.by.get(c.b)))} ${BX.hmStr(c.t)} · 눌러서 시각 · 참여자 수정"><span class="d">${BX.mdStr(c.t)}</span><span class="n">${esc(btAbbr(BTD.by.get(c.b)))}</span></th>`).join('');
  const body = view.map(m => { const n = cnt.get(m.id), pct = cuts.length ? Math.round(n / cuts.length * 100) : 0;
    return `<tr${n ? '' : ' class="z"'}><td class="l bt-nm">${esc(m.n)}</td>${cuts.map(c => `<td class="bt-c${c.part.includes(m.id) ? ' on' : ''}" data-act="bt-pt" data-c="${esc(c.k)}" data-m="${esc(m.id)}">${c.part.includes(m.id) ? '1' : ''}</td>`).join('')}<td class="bt-sum bt-sx">${n ? `${n}<small>${pct}%</small>` : '<span class="sub">-</span>'}</td></tr>`; }).join('');
  const foot = `<tr class="bt-tot"><td class="l bt-nm">참여 인원</td>${cuts.map(c => `<td class="bt-sum">${c.part.filter(id => mem.some(m => m.id === id)).length}</td>`).join('')}<td class="bt-sum bt-sx"></td></tr>`;
  let H = head, Bd = body, F = foot;
  if(BTS.pm === 'date'){   // 날짜별 합계: 열 = 날짜, 칸 = 그 날 참여 횟수 (누르면 그 날 일자별 기록으로)
    const days = []; for(let d = BX.ymdMs(p.from); d <= p.endMs && days.length < 62; d += 86400e3) days.push(d);
    const dayOf = t => Math.floor((t - BX.ymdMs(p.from)) / 86400e3);
    H = days.map(d => `<th class="bt-ch" data-act="bt-goday" data-v="${BX.ymd(d)}" title="이 날 기록 · 체크 보기"><span class="d">${BX.mdStr(d)}</span><span class="n">${BX.DOW[new Date(d + 9 * 3600e3).getUTCDay()]} · ${cuts.filter(c => dayOf(c.t) === days.indexOf(d)).length}건</span></th>`).join('');
    Bd = view.map(m => { const n = cnt.get(m.id);
      return `<tr${n ? '' : ' class="z"'}><td class="l bt-nm">${esc(m.n)}</td>${days.map((d, i) => { const k = cuts.filter(c => dayOf(c.t) === i && c.part.includes(m.id)).length, tot = cuts.filter(c => dayOf(c.t) === i).length;
        return `<td class="bt-c bt-dc${k ? ' on' : ''}" data-act="bt-goday" data-v="${BX.ymd(d)}" title="${esc(m.n)} ${BX.mdStr(d)} 참여 ${k}/${tot}">${k ? k : (tot ? '<span class="sub">0</span>' : '')}</td>`; }).join('')}<td class="bt-sum bt-sx">${n ? n : '<span class="sub">-</span>'}</td></tr>`; }).join('');
    F = `<tr class="bt-tot"><td class="l bt-nm">처치 수</td>${days.map((d, i) => `<td class="bt-sum">${cuts.filter(c => dayOf(c.t) === i).length || ''}</td>`).join('')}<td class="bt-sum bt-sx">${cuts.length}</td></tr>`;
  }
  return `${btPeriodCtrls()}${mem.length && cuts.length ? btRank(mem, id => cnt.get(id) || 0, cuts.length, `${p.from.slice(5)} ~ ${p.to.slice(5)} 참여 순위`) : ''}<div class="ctrls btf">${btPallBtn()}
    <input class="q" data-in="bt-pq" value="${esc(BTS.pq)}" placeholder="길드원 이름 · 초성" style="width:160px">
    <span class="lbl">정렬</span><select data-ch="bt-psort" aria-label="길드원 정렬">${[['list', '명단 순서'], ['name', '이름순'], ['most', '참여 많은 순'], ['least', '참여 적은 순']].map(([v, l]) => `<option value="${v}"${BTS.ps === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <button class="btchip${BTS.p0 ? ' on' : ''}" data-act="bt-p0" aria-pressed="${BTS.p0 ? 'true' : 'false'}">참여 없는 길드원 숨기기${zero ? ` (${zero}명)` : ''}</button>
    <span class="sp"></span><button class="btchip" data-act="bt-pcopy">엑셀 붙여넣기용 복사</button><button class="btchip" data-act="bt-pcsv">CSV 저장</button></div>
    ${mem.length && cuts.length ? `<div class="btfc"><span>처치 <b>${nf(cuts.length)}</b>건 · 길드원 <b>${nf(view.length)}</b>${view.length !== mem.length ? ` / ${nf(mem.length)}` : ''}명</span><span class="sp"></span><span>${BTS.pm === 'date' ? '칸 · 날짜를 누르면 그 날 기록에서 체크' : '칸 = 눌러서 참여 / 해제 · 열 머리 = 시각 · 참여자 수정'}${lock ? ' · <b style="font-family:inherit;font-size:inherit;color:var(--amb)">정산 확정된 기간은 잠김</b>' : ''}</span></div>
      <div class="tbl bt-tbl bt-scr" style="margin:0;border:0"><table class="bt-t"><thead><tr><th class="l bt-nm">길드원</th>${H}<th class="bt-sx">합계</th></tr></thead><tbody>${Bd || `<tr><td class="l bt-nm sub">맞는 길드원 없음</td><td colspan="${cuts.length + 1}"></td></tr>`}${F}</tbody></table></div>`
      : `<div class="empty" style="padding:14px 16px">${!mem.length ? '길드원 명단이 비어 있습니다 — 아래 [길드원 명단 편집]에서 추가하세요' : '이 기간에 요일보스 처치 기록이 없습니다 (타이머 탭에서 컷)'}</div>`}`;
}

/* ---------- 다이아 분배 탭 (v1.9.23): 판매 합계(금고 뗀 뒤) → 요일보스 참여 50%(참여 횟수 비례) · 썰자 · 기타 25%(사람마다 직접 입력) · 길드원 전체 25%(명단 인원 똑같이)
   저장 키: shWk = 요일보스 %, shOt = 길드원 전체 %, 썰자 · 기타 = 나머지. 일반 · 공허 보스 참여는 분배에 쓰지 않음 */
function btShares(){ const n = k => { const v = Number(bset(k, NaN)); return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null; };
  const wk = n('shWk') ?? 50, ot0 = n('shOt') ?? 25, ot = Math.min(ot0, 100 - wk);
  return {wk, ot, pw: wk, po: ot, pd: 100 - wk - ot, cut: ot0 > ot}; }
const btEtName = p => { const v = bset('etn_' + p.key, ''); return typeof v === 'string' && v.trim() ? v.trim().slice(0, 20) : '기타'; };
function btSaleList(p){
  const out = [], cuts = bd().cuts;
  for(const [k, r] of Object.entries(bd().sales)){
    if(!r || r.del) continue;
    const c = cuts[k] && !cuts[k].del ? cuts[k] : null, t = typeof r.t === 'number' ? r.t : c ? c.t : null;
    if(t === null || (r.dia == null && !r.item)) continue;
    if(p && (t < p.startMs || t > p.endMs)) continue;
    out.push({k, t, item: r.item || (c ? btNm(BTD.by.get(c.b)) + ' 판매' : ''), dia: r.dia, old: !!c});
  }
  return out.sort((a, b) => b.t - a.t);
}
function btDiaData(){
  const p = btPeriod(), mem = btMembers(), ids = new Set(mem.map(m => m.id)), cuts = btPeriodCuts(p, 'all'), sales = btSaleList(p), sh = btShares();
  const direct = {}, get = (pre, id) => { const r = bd().seolja[`${pre}_${p.key}_${id}`]; return r && !r.del ? r.s : 0; };
  for(const m of mem){ const se = get('d', m.id), et = get('e', m.id); if(se || et) direct[m.id] = {se, et}; }
  const recs = cuts.map(c => ({part: c.part.filter(id => ids.has(id)), dia: 0, wk: btIsWk(c)})).concat(sales.map(x => ({part: [], dia: x.dia == null ? 0 : x.dia, wk: false})));
  const vault = Number(bset('vault', 0)) / 100;
  const r = BX.distribute({recs, members: mem.map(m => m.id), vault, shares: sh, direct});
  r.sum.nWk = cuts.filter(btIsWk).length; r.sum.nOt = cuts.length - r.sum.nWk; r.sum.unpriced = 0;
  return {p, mem, cuts, sales, direct, r, sh, vault, etn: btEtName(p)};
}
function btDiaTable(d){
  const nm = new Map(d.mem.map(m => [m.id, m.n])), rows = d.r.rows.slice().sort((a, b) => b.total - a.total || (nm.get(a.id) || '').localeCompare(nm.get(b.id) || '', 'ko'));
  const S = d.r.sum, sum = k => d.r.rows.reduce((q, x) => q + x[k], 0);
  return [['순위', '길드원', '받을 다이아', `요일보스 몫(${d.sh.pw}%)`, '썰자', d.etn, `전체 분배(${d.sh.po}%)`, '요일보스 참여'], ...rows.map((x, i) => [i + 1, nm.get(x.id) || '', x.total, x.a, x.se, x.et, x.g, x.wk]),
    ['', '합계', S.paid, sum('a'), S.totSe, S.totEt, sum('g'), S.totWk],
    ['', '판매 합계', S.total], ['', '길드 금고', S.vault], ['', `썰자 · ${d.etn} 몫(${d.sh.pd}%)`, S.dPool], ['', `길드원 전체 몫(${d.sh.po}%)`, S.gPool], ['', `썰자 · ${d.etn} 직접 지급`, S.direct], ['', '잔여(이월)', S.rem]];
}
// 판매 아이템 검색: 드랍 DB(게임 아이템 이름)에서 고르기 — 없는 이름도 그대로 적을 수 있음
let BTSLQ = 0;
async function btSlSuggest(q){
  const box = $('#btSlS'), my = ++BTSLQ; if(!box) return;
  const qn = String(q || '').toLowerCase().replace(/\s+/g, ''); if(qn.length < 1){ box.hidden = true; return; }
  const G = await loadDrops(); if(my !== BTSLQ || !G){ box.hidden = true; return; }
  const hit = []; for(let i = 0; i < G.items.length && hit.length < 40; i++) if(G.itemL[i].includes(qn)) hit.push(i);
  hit.sort((a, b) => (G.itemL[a].startsWith(qn) ? 0 : 1) - (G.itemL[b].startsWith(qn) ? 0 : 1) || G.itemL[a].length - G.itemL[b].length);
  const seen = new Set(), list = hit.filter(i => !seen.has(G.items[i][1]) && seen.add(G.items[i][1])).slice(0, 10);
  box.innerHTML = list.length ? list.map(i => `<button type="button" data-act="bt-slpick" data-v="${esc(G.items[i][1])}">${gradeTag(G, G.items[i][2])} ${esc(G.items[i][1])}</button>`).join('') : '<div class="sub">게임 아이템 목록에 없음 — 적은 그대로 저장됩니다</div>';
  box.hidden = false;
}
function btAdminNote(){ return btAdmin() ? '' : `<div class="btadm"><b>운영진만 입력할 수 있습니다.</b> 길드원은 결과만 볼 수 있어요. ${btShared() ? '운영진은 [설정 › 운영진 로그인]에서 비밀번호로 로그인하세요.' : '운영진은 [설정 › 운영진 PIN]에서 잠금을 푸세요.'} <button class="btchip" data-act="bt-gotoadm">운영진 로그인으로</button></div>`; }
function btDiaTab(){
  const d = btDiaData(), adm = btAdmin(), lock = btLocked(d.p.startMs) && btLocked(d.p.endMs), S = d.r.sum, nm = new Map(d.mem.map(m => [m.id, m.n]));
  const nDir = Object.keys(d.direct).length, ro = !adm || btRO(d.p.startMs), dis = ro ? ' disabled' : '';
  const steps = `<div class="btstep">
    <button data-act="bt-step" data-v="1" class="${d.sales.length ? 'ok' : ''}"><i>1</i><span><b>판매 내역</b><small>${d.sales.length ? `${nf(d.sales.length)}건 · ${nf(S.total)} 다이아` : '아직 없음 — 거래소에서 판 것을 적으세요'}</small></span></button>
    <button data-act="bt-step" data-v="2" class="${nDir ? 'ok' : ''}"><i>2</i><span><b>썰자 · ${esc(d.etn)} 지급</b><small>${nDir ? `${nf(nDir)}명 · ${nf(S.direct)} / ${nf(S.dPool)} 다이아` : `몫 ${nf(S.dPool)} 다이아 · 입력 없음`}</small></span></button>
    <button data-act="bt-step" data-v="3" class="${lock ? 'ok' : ''}"><i>3</i><span><b>분배 결과</b><small>지급 ${nf(S.paid)} · 잔여 ${nf(S.rem)}${lock ? ' · 확정됨 ✓' : ''}</small></span></button></div>`;
  const today = BX.ymd(Date.now()), inP = today >= d.p.from && today <= d.p.to;
  const form = !adm ? '' : `<div class="btsadd"><div class="slq"><input id="btSlI" data-in="bt-slq" maxlength="60" autocomplete="off" placeholder="판매한 아이템 — 이름을 치면 게임 아이템 목록에서 고를 수 있어요" aria-label="판매 아이템"><div class="slsug" id="btSlS" hidden></div></div>
      <span class="diaw"><input id="btSlD" inputmode="numeric" placeholder="0" aria-label="받은 다이아" class="dia" data-in="bt-comma"><span>다이아</span></span>
      <input type="date" id="btSlT" value="${inP ? today : d.p.to}" aria-label="판매 날짜">
      <button class="btn pri" data-act="bt-sladd">추가</button></div>`;
  const sdis = adm ? '' : ' disabled';
  // v1.9.51 판매 내역: 5건씩 쪽 나눔 + 날짜 조회(그 날 판매 — 보고 있는 기간과 상관없이)
  const sq = /^\d{4}-\d{2}-\d{2}$/.test(BTS.sld || '') ? BTS.sld : '', src = sq ? btSaleList(null).filter(x => BX.ymd(x.t) === sq) : d.sales;
  const spn = Math.max(1, Math.ceil(src.length / 5)); BTS.slp = Math.min(Math.max(0, BTS.slp | 0), spn - 1);
  const pg = src.slice(BTS.slp * 5, BTS.slp * 5 + 5), sTot = src.reduce((a, x) => a + (x.dia || 0), 0);
  const slf = `<div class="ctrls slf"><span class="lbl">날짜 조회</span><input type="date" data-ch="bt-sld" value="${sq}" aria-label="판매 날짜 조회" style="width:auto">${sq ? '<button class="btchip" data-act="bt-sld0">전체 보기</button>' : ''}<span class="sub">${sq ? `${sq} 판매 ${nf(src.length)}건 · ${nf(sTot)} 다이아 (보고 있는 기간과 상관없이)` : `이 기간 ${nf(src.length)}건 · 최신순 5건씩`}</span></div>`;
  const spg = spn > 1 ? `<div class="hpg slpg"><button type="button" class="btchip" data-act="bt-slpg" data-v="-1"${BTS.slp ? '' : ' disabled'}>‹ 최근</button><span class="sub">${BTS.slp + 1} / ${spn}쪽 · ${BTS.slp * 5 + 1}~${BTS.slp * 5 + pg.length}번째</span><button type="button" class="btchip" data-act="bt-slpg" data-v="1"${BTS.slp < spn - 1 ? '' : ' disabled'}>이전 ›</button></div>` : '';
  const list = slf + (src.length ? `<div class="btsll">${pg.map(x => `<div class="slr"><input type="date" class="d" data-ch="bt-sldate" data-k="${esc(x.k)}" value="${BX.ymd(x.t)}" aria-label="판매 날짜"${sdis}>
      <input class="it" data-ch="bt-slitem" data-k="${esc(x.k)}" value="${esc(x.item)}" maxlength="60" aria-label="판매 아이템"${sdis}>
      <span class="diaw"><input class="dia" data-ch="bt-sldia" data-k="${esc(x.k)}" data-in="bt-comma" inputmode="numeric" value="${x.dia != null ? nf(x.dia) : ''}" aria-label="받은 다이아"${sdis}><span>다이아</span></span>
      ${adm ? `<button class="btchip del" data-act="bt-sldel" data-k="${esc(x.k)}">삭제</button>` : ''}</div>`).join('')}
    ${spg}<div class="slr tot"><span class="d">${sq ? '그 날 합계' : '합계'}</span><span class="it sub">${nf(src.length)}건</span><span class="diaw"><b class="dg">${nf(sq ? sTot : S.total)}</b><span>다이아</span></span></div></div>`
    : `<div class="empty" style="padding:12px 16px">${sq ? `${sq} 판매 내역이 없습니다` : '이 기간 판매 내역이 없습니다'}</div>`);
  // 2. 썰자 · 기타: 길드원 | 썰자 다이아 | 기타 다이아 | 합 — 한 줄씩 같은 칸에 맞춤
  const xq = String(BTS.xq || '').trim(), xs = d.mem.filter(m => btNameHit(m.n, xq) && (!BTS.x0 || d.direct[m.id]));
  const dv = (id, k) => { const v = d.direct[id]?.[k]; return v ? nf(v) : ''; };
  const dir = d.mem.length ? `<div class="btdir">
      <div class="dxbar"><input class="q" data-in="bt-xq" value="${esc(xq)}" placeholder="길드원 이름 찾기" aria-label="길드원 이름 찾기"><button class="btchip${BTS.x0 ? ' on' : ''}" data-act="bt-x0" aria-pressed="${!!BTS.x0}">입력한 사람만 (${nDir})</button>
        <span class="sp"></span><span class="sub">숫자를 쓰고 칸을 벗어나면 저장 · 비우면 0</span></div>
      <div class="dxh"><span class="n">길드원</span><span class="v">썰자 <small>(다이아)</small></span><span class="v">${adm && !ro ? `<label class="etnw" title="항목 이름을 바꿀 수 있어요 (예: 공성 보상)"><input class="etn" data-ch="bt-etn" value="${esc(d.etn)}" maxlength="20" aria-label="기타 항목 이름"><i>✎</i></label>` : esc(d.etn)} <small>(다이아)</small></span><span class="v s">합</span></div>
      ${xs.map(m => { const x = d.direct[m.id]; return `<div class="dxr${x ? ' has' : ''}"><span class="n">${esc(m.n)}</span>
        <span class="v"><span class="diaw"><input class="dia" data-ch="bt-dir" data-k="d" data-m="${esc(m.id)}" data-in="bt-comma" inputmode="numeric" value="${dv(m.id, 'se')}" placeholder="0" aria-label="${esc(m.n)} 썰자 다이아"${dis}><span>다이아</span></span></span>
        <span class="v"><span class="diaw"><input class="dia" data-ch="bt-dir" data-k="e" data-m="${esc(m.id)}" data-in="bt-comma" inputmode="numeric" value="${dv(m.id, 'et')}" placeholder="0" aria-label="${esc(m.n)} ${esc(d.etn)} 다이아"${dis}><span>다이아</span></span></span>
        <span class="v s">${x ? `<b class="dg">${nf((x.se || 0) + (x.et || 0))}</b>` : '<span class="sub">-</span>'}</span></div>`; }).join('') || '<div class="sub" style="padding:10px 12px">맞는 길드원이 없습니다</div>'}
      <div class="dxr tot"><span class="n">합계</span><span class="v"><span class="tv">${nf(S.totSe)}</span></span><span class="v"><span class="tv">${nf(S.totEt)}</span></span><span class="v s"><b class="dg">${nf(S.direct)}</b></span></div></div>
      ${S.over ? `<div class="btwarn">썰자 · ${esc(d.etn)} 지급 합계(${nf(S.direct)})가 썰자 · ${esc(d.etn)} 몫(${d.sh.pd}% = ${nf(S.dPool)})보다 ${nf(S.direct - S.dPool)} 많습니다 — 요일보스 · 전체 분배 몫은 그대로이고 잔여가 그만큼 줄어듭니다</div>` : `<div class="hint2" style="padding:6px 16px">썰자 · ${esc(d.etn)} 몫(${d.sh.pd}%) ${nf(S.dPool)} 중 입력 ${nf(S.direct)} · 남은 ${nf(S.dPool - S.direct)} (쓰지 않으면 잔여로 이월)</div>`}`
    : '<div class="empty" style="padding:14px 16px">길드원 명단이 비어 있습니다 — [참여도] 탭에서 추가하세요</div>';
  const isZ = x => !x.wk && !x.total, nz = d.r.rows.filter(isZ).length;
  const rows = d.r.rows.filter(x => !BTS.d0 || !isZ(x)), ko = (a, b) => (nm.get(a.id) || '').localeCompare(nm.get(b.id) || '', 'ko');
  rows.sort(BTS.ds === 'name' ? ko : BTS.ds === 'part' ? (a, b) => b.wk - a.wk || ko(a, b) : BTS.ds === 'score' ? (a, b) => (b.se + b.et) - (a.se + a.et) || ko(a, b) : (a, b) => b.total - a.total || ko(a, b));
  const num = v => v ? nf(v) : '<span class="sub">-</span>';
  const pool = (l, v, n) => `<div><span>${l}</span><b>${nf(v)}</b><small>${n}</small></div>`;
  const pools = `<div class="btpool">${pool(`요일보스 참여 몫 ${d.sh.pw}%`, S.aPool, `요일보스 참여 ${nf(S.totWk)}회로 나눔`)}${pool(`썰자 · ${esc(d.etn)} 몫 ${d.sh.pd}%`, S.dPool, `썰자 ${nf(S.totSe)} · ${esc(d.etn)} ${nf(S.totEt)} 입력 · ${S.over ? `<span style="color:var(--amb)">${nf(S.direct - S.dPool)} 초과</span>` : `남은 ${nf(S.dPool - S.direct)}`}`)}${pool(`길드원 전체 몫 ${d.sh.po}%`, S.gPool, `${nf(S.nMem)}명 × ${nf(S.gEach)} 똑같이`)}${S.vault ? pool('길드 금고', S.vault, `${Math.round(d.vault * 100)}% 먼저 뗌`) : ''}</div>`;
  const res = `${pools}<div class="ctrls btf"><span class="lbl">정렬</span><select data-ch="bt-dsort" aria-label="결과 정렬">${[['total', '받을 다이아 많은 순'], ['name', '이름순'], ['part', '요일보스 참여 많은 순'], ['score', '썰자 · 기타 많은 순']].map(([v, l]) => `<option value="${v}"${BTS.ds === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btchip${BTS.d0 ? ' on' : ''}" data-act="bt-d0" aria-pressed="${BTS.d0 ? 'true' : 'false'}">받을 것 없는 사람 숨기기${nz ? ` (${nz}명)` : ''}</button>
      <span class="sp"></span><button class="btchip" data-act="bt-dcopy">결과 복사</button><button class="btchip" data-act="bt-dcsv">CSV 저장</button></div>
    ${rows.length ? `<div class="tbl" style="margin:0;border:0"><table class="rk drt btres"><tr><th>순위</th><th class="l">길드원</th><th class="tot">받을 다이아</th><th>요일보스 몫</th><th>썰자</th><th>${esc(d.etn)}</th><th>전체 분배</th><th class="hide-s">요일보스 참여</th></tr>
      ${rows.map((x, i) => `<tr${isZ(x) ? ' class="z"' : ''}><td class="sub">${i + 1}</td><td class="l">${esc(nm.get(x.id) || '')}</td><td class="tot"><b class="dg">${nf(x.total)}</b></td><td>${num(x.a)}</td><td>${num(x.se)}</td><td>${num(x.et)}</td><td>${num(x.g)}</td><td class="hide-s sub">${num(x.wk)}</td></tr>`).join('')}</table></div>` : '<div class="empty" style="padding:14px 16px">나눌 대상이 없습니다 — 참여 기록과 판매 내역을 입력하세요</div>'}
    <div class="bttot"><div><span>판매 합계</span><b>${nf(S.total)}</b></div><div><span>지급 합계</span><b>${nf(S.paid)}</b></div><div><span>길드 금고</span><b>${nf(S.vault)}</b></div><div><span>잔여 (이월)</span><b class="${S.rem < 0 ? 'bad' : ''}">${nf(S.rem)}</b></div>
      <div class="lk">${adm ? `<button class="btn${lock ? '' : ' pri'}" data-act="bt-lock">${lock ? '정산 확정 풀기' : '정산 확정'}</button>${lock ? '<span class="sub">확정 뒤에도 운영진은 고칠 수 있습니다</span>' : ''}` : `<span class="sub">${lock ? '정산 확정됨' : '정산 확정은 운영진만'}</span>`}</div></div>`;
  return `${btPeriodCtrls()}<div class="ctrls btpv"><span class="sub">판매 합계${d.vault ? ' − 금고' : ''} → 요일보스 참여 ${d.sh.pw}% · 썰자 · ${esc(d.etn)} ${d.sh.pd}%(직접 입력) · 길드원 전체 ${d.sh.po}%</span><span class="sp"></span>${btResetBtn('dia', '보고 있는 기간의 판매 내역 · 썰자 · 기타 지급을 모두 지움')}</div>${btAdminNote()}${steps}
    <div class="sec" id="btS1"><span class="stn">1</span>판매 내역 <small>거래소에서 판 아이템과 받은 다이아(수수료 뺀 실수령) · 이 기간 요일보스 처치 ${nf(S.nWk)}건</small></div>${form}${list}
    <div class="sec" id="btS2"><span class="stn">2</span>썰자 · ${esc(d.etn)} 지급 <small>사람마다 줄 다이아를 직접 입력 — 판매 합계의 ${d.sh.pd}%(${nf(S.dPool)}) 안에서 나갑니다${adm && !ro ? ` · '${esc(d.etn)}' 칸 이름은 눌러서 바꿀 수 있어요` : ''}</small></div>${dir}
    <div class="sec" id="btS3"><span class="stn">3</span>분배 결과 <small>판매 합계${S.vault ? ' − 금고' : ''} ${nf(S.total - S.vault)} → 요일보스 참여 ${d.sh.pw}% = ${nf(S.aPool)}(참여 횟수 비례) · 썰자 · ${esc(d.etn)} ${d.sh.pd}% = ${nf(S.dPool)}(직접 입력) · 길드원 전체 ${d.sh.po}% = ${nf(S.gPool)}(${nf(S.nMem)}명 똑같이) · 내림 · 비율은 [설정]에서</small></div>${res}`;
}

/* ---------- 설정 탭 */
// v1.9.56 [다시 연결]: 공유 모드인데 온라인이 아닐 때만 보임 — Firebase 를 처음부터 다시 붙임(새 연결 · 익명 로그인 다시)
function btReconnBtn(cls = ''){ const s = BSTORE?.status; return s && s.mode !== 'local' && s.state !== 'online' ? `<button class="btn btreconn ${cls}" data-act="bt-reconn" title="길드 공유 서버(Firebase)에 다시 연결합니다">↻ 다시 연결</button>` : ''; }
let BT_RC = 0;
function btReconnect(){
  if(Date.now() - BT_RC < 3000) return; BT_RC = Date.now();
  toast('길드 공유 서버에 다시 연결하는 중…');
  if(!BSTORE.kick()) btConnect();   // v1.9.57 지금 연결을 바로 다시 붙임(실패 표시 지움 + https 보조 읽기), 연결이 없으면 새로
  setTimeout(() => { const s = BSTORE.status; toast(s.state === 'online' ? '연결됐습니다 — 기록을 다시 맞췄습니다' : '아직 연결되지 않았습니다 — 와이파이/데이터를 확인하고 다시 누르거나 앱을 껐다 켜 주세요'); }, 12000);
}
function btSyncLabel(){
  const s = BSTORE.status;
  if(s.mode === 'local') return '이 기기에만 저장';
  const nm = s.mode === 'mock' ? '시험용 가짜 서버' : 'Firebase';
  return s.state === 'online' ? `${nm} 공유 중${s.msg ? ' (' + s.msg + ')' : ''} · 길드 코드 ${BCFG.code}` : s.state === 'connecting' ? `${nm} 연결 중` : `${nm} 오프라인${s.msg ? ' — ' + s.msg : ''} (기록은 이 기기에 저장됨)`;
}
function btSetTab(){
  const adm = btAdmin(), dis = adm ? '' : ' disabled', s = BSTORE.status, hasPin = !!btPin();
  const syncOpts = [['local', '이 기기만'], ['firebase', 'Firebase 공유'], ...(btMock() ? [['mock', '시험용']] : [])];
  const open = (k, def) => ((BTS.sec || {})[k] ?? def) ? ' open' : '';
  const sec = (k, def, title, sum, body) => `<details class="btsec" data-k="${k}"${open(k, def)}><summary><b>${title}</b><span>${sum}</span></summary><div class="btsb">${body}</div></details>`;
  const lockNote = adm ? '' : `<p class="hint2" style="color:var(--amb)">운영진만 고칠 수 있습니다 (아래 [${btShared() ? '운영진 로그인' : '운영진 PIN'}]).</p>`;
  const nHide = BTD.boss.filter(btHidden).length, nResp = BTD.boss.filter(b => typeof bset('resp_' + b.id, '') === 'number').length;
  const tc = t => BTD.boss.filter(b => b.type === t).length;
  const q = String(BTS.sq).replace(/\s+/g, '').toLowerCase(), qc = BX.chosung(BTS.sq);
  const bl = BTD.boss.filter(b => (BTS.sty === 'all' || b.type === BTS.sty) && (!BTS.shid || btHidden(b) || typeof bset('resp_' + b.id, '') === 'number') && btNameHit(b.name, BTS.sq));
  const boss = bl.map(b => { const v = bset('resp_' + b.id, ''), ch = typeof v === 'number', cur = ch ? v : b.respawn; return `<tr class="${ch || btHidden(b) ? 'chg' : ''}"><td class="l"><b>${esc(b.name)}</b> <span class="sub">${b.lvl ? 'Lv.' + b.lvl : ''}</span></td><td>${BT_ENDING[b.type]}</td>
    <td>${b.type === 'time' ? `<input data-ch="bt-resp" data-id="${b.id}" inputmode="numeric" value="${ch ? v : ''}" placeholder="${b.respawn || '입력'}" style="width:80px;text-align:right"${dis}> <span class="sub">분${cur ? ` = ${esc(BX.fmtMin(cur))}` : ''}</span>` : `<span class="sub">${esc(btKind(b, 0))}</span>`}</td>
    <td><label class="bthk"><input type="checkbox" data-ch="bt-hide" data-id="${b.id}" ${btHidden(b) ? 'checked' : ''}${dis}> 숨김</label></td></tr>`; }).join('');
  const perm = 'Notification' in window ? (Notification.permission === 'granted' ? '허용' : Notification.permission === 'denied' ? '차단됨' : '아직 묻지 않음') : '지원 안 함';
  return sec('noti', true, '알림', `${BCFG.notify ? `켜짐 · ${BCFG.pre}분 전${BCFG.sound ? ' · 소리' : ''}` : '꺼짐'} · 화면 ${BCFG.flash || BCFG.pop ? [BCFG.flash ? '깜빡임' : '', BCFG.pop ? '팝업' : ''].filter(Boolean).join(' · ') + ' ' + ((BCFG.steps || []).join(' · ') || '-') + '분 전' : '꺼짐'} · 이 기기만`, `
      <div class="ctrls"><span class="lbl">알림 대상</span>${seg('bt-akind', BCFG.kind || 'all', [['all', '전체 보스'], ['week', '요일 보스'], ['time', '일반 보스']])}<span class="sub">화면 · 소리 · 브라우저 · 푸시 알림 모두 (일반 보스 = 시간 보스 · 공허 보스)</span></div>
      <div class="ctrls"><span class="lbl">소리 종류</span>${seg('bt-voice', BCFG.voice === 'voice' ? 'voice' : 'beep', [['beep', '알림음'], ['voice', '음성 안내']])}${BCFG.voice === 'voice' ? (btVoiceWatch(), (() => { const vs = btKoVoices(); return vs.length ? `<select data-ch="bt-vname" aria-label="목소리">${[['', `기본 (${esc(vs[0].name)})`], ...vs.map(v => [v.name, `${v.name}${btVoiceScore(v) >= 3 ? ' ★ 자연스러움' : ''}`])].map(([k, l]) => `<option value="${esc(k)}"${(BCFG.vname || '') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>` : '<span class="sub">이 브라우저에 한국어 목소리가 없습니다</span>'; })()) : ''}<button class="btchip" data-act="bt-voicetest">들어 보기</button><span class="sub">음성 안내: "21시 30분 보스이름 10분 전 입니다." · 1분 전 · 등장은 "… 곧 등장입니다." (사이트 · 위젯을 열어 둔 동안)</span></div>
      ${pushHtml(false)}
      <div class="ctrls"><span class="lbl">젠 알림</span>${seg('bt-notify', BCFG.notify ? '1' : '0', [['1', '켜기'], ['0', '끄기']])}<span class="lbl">소리</span>${seg('bt-sound', BCFG.sound ? '1' : '0', [['1', '켜기'], ['0', '끄기']])}
      <span class="lbl">미리</span><select data-ch="bt-pre">${[1, 3, 5, 10, 15, 30].map(n => `<option value="${n}"${BCFG.pre === n ? ' selected' : ''}>${n}분 전</option>`).join('')}</select></div>
      <p class="hint2">브라우저 알림 권한: ${perm} · 즐겨찾기(★)가 있으면 즐겨찾기 보스만 알립니다.</p>
      <div class="ctrls"><span class="lbl">화면 알림</span><span class="lbl">깜빡임</span>${seg('bt-flash', BCFG.flash ? '1' : '0', [['1', '켜기'], ['0', '끄기']])}<span class="lbl">가운데 팝업</span>${seg('bt-pop', BCFG.pop ? '1' : '0', [['1', '켜기'], ['0', '끄기']])}
      <span class="lbl">알림 시점</span>${[10, 5, 1].map(n => `<label class="bthk"><input type="checkbox" data-ch="bt-step" value="${n}" ${(BCFG.steps || []).includes(n) ? 'checked' : ''}> ${n}분 전</label>`).join('')}
      <button class="btchip" data-act="bt-scrtest">시험해 보기</button></div>
      <p class="hint2">이 사이트를 열어 두면(다른 메뉴를 보고 있어도) 젠 10 · 5 · 1분 전에 화면을 깜빡이고 가운데에 알림 창을 띄웁니다. 위 '젠 알림'(브라우저 알림)과 따로 켜고 끕니다.</p>`)
    + (() => { const sh = btShares(); return sec('ratio', true, '분배 비율', `요일보스 ${sh.pw}% · 썰자 · 기타 ${sh.pd}%(직접 입력) · 길드원 전체 ${sh.po}% · 금고 ${esc(bset('vault', 0))}%`, `${lockNote}
      <p class="hint2">판매 합계(금고를 뗀 뒤)를 나눕니다 — <b>요일보스 참여</b> 몫은 요일보스 참여 횟수에 비례, <b>길드원 전체</b> 몫은 명단의 모든 길드원에게 똑같이, 남는 % 는 <b>썰자 · 기타</b> 몫으로 [다이아 분배]에서 사람마다 직접 입력합니다(쓰지 않은 만큼은 잔여로 이월). 일반 · 공허 보스 참여는 분배에 쓰지 않습니다.</p>
      <div class="ctrls"><span class="lbl">요일보스 참여</span><input data-ch="bt-sh" data-k="shWk" inputmode="numeric" value="${sh.wk}" style="width:60px;text-align:right"${dis}>
      <span class="lbl">%</span><span class="lbl" style="margin-left:14px">길드원 전체</span><input data-ch="bt-sh" data-k="shOt" inputmode="numeric" value="${sh.ot}" style="width:60px;text-align:right"${dis}>
      <span class="lbl">%</span><b style="margin-left:6px">→ 썰자 · 기타 몫 ${sh.pd}%</b>${sh.cut ? `<span class="sub" style="color:var(--amb)">합이 100% 를 넘어 길드원 전체를 ${sh.po}% 로 계산합니다</span>` : ''}</div>
      <div class="ctrls"><span class="lbl">판매 합계에서 길드 금고로 먼저 뗄 몫</span><input data-ch="bt-vault" inputmode="numeric" value="${esc(bset('vault', 0))}" style="width:60px;text-align:right"${dis}> %</div>`); })()
    + sec('boss', false, '보스별 설정', `리젠 간격 수정 ${nResp} · 숨긴 보스 ${nHide}`, `${lockNote}
      <div class="ctrls btf"><input class="q" data-in="bt-sq" value="${esc(BTS.sq)}" placeholder="보스 이름 · 초성" style="width:160px">
        ${seg('bt-sty', BTS.sty, [['time', `일반 ${tc('time')}`], ['week', `요일 ${tc('week')}`], ['chain', `공허 ${tc('chain')}`], ['all', `전체 ${BTD.boss.length}`]])}
        <button class="btchip${BTS.shid ? ' on' : ''}" data-act="bt-shid" aria-pressed="${BTS.shid ? 'true' : 'false'}">바꾼 것만 (${nResp + nHide})</button></div>
      <p class="hint2">일반 보스는 리젠 간격(분)을 입력하면 게임 데이터 값 대신 씁니다 (비우면 기본값). 숨긴 보스는 타이머 목록에서 빠집니다.</p>
      ${bl.length ? `<div class="tbl" style="margin:0"><table class="rk drt btbs"><tr><th class="l">보스</th><th>종류</th><th>리젠 간격 · 일정</th><th>숨기기</th></tr>${boss}</table></div>` : '<div class="empty">맞는 보스가 없습니다</div>'}`)
    + sec('bak', false, '초기화 백업 · 되살리기', '초기화 전 상태 자동 저장', btBakSec())
    + sec('sync', s.mode === 'local' || s.state !== 'online', '길드 공유 (동기화)', esc(btSyncLabel()), `
      <div class="ctrls">${BT_FIX ? '<span class="lbl">연결 상태</span>' : `<span class="lbl">저장 방식</span>${seg('bt-sync', BCFG.sync, syncOpts)}`}<span class="btb s-${s.state === 'online' ? 'present' : s.state === 'offline' ? 'late' : 'none'}">${esc(btSyncLabel())}</span>${btReconnBtn()}</div>
      ${BT_FIX ? `<p class="hint2"><b>이 사이트는 길드 코드 ${esc(BT_FIX.code)} 에 자동으로 연결됩니다.</b> 길드원은 따로 입력할 것이 없습니다. (길드 코드 · 연결 정보는 사이트의 boss/guild.json 에서 정합니다)</p>` : BCFG.sync === 'local' ? '<p class="hint2">지금은 이 브라우저에만 기록합니다. 길드원과 같이 쓰려면 [Firebase 공유]를 고르세요 (설정 방법: 프로그램 폴더의 보스타이머_Firebase설정).</p>' : `<div class="btcfg">
      <div class="f"><label>길드 코드 (4~40자 영문 · 숫자 · - _) — 길드원이 같은 코드를 입력하면 같은 기록을 봅니다</label><input id="btCode" value="${esc(BCFG.code)}" maxlength="40" autocomplete="off"></div>
      <div class="f"><label>Firebase 설정값 (콘솔의 firebaseConfig 를 그대로 붙여넣기)</label><textarea class="memo" id="btFb" rows="4" spellcheck="false" placeholder='{ "apiKey": "...", "databaseURL": "https://...firebasedatabase.app", ... }'>${esc(BCFG.fb)}</textarea></div>
      <div class="btpbar"><button class="btn pri" data-act="bt-sconn">저장하고 연결</button><button class="btn" data-act="bt-sdisc">연결 끊기</button></div>
      <p class="hint2">길드 코드를 아는 사람은 누구나 보고 고칠 수 있습니다. 코드는 길드원에게만 알리세요.</p></div>`}`)
    + (btShared() ? sec('pin', !adm, '운영진 로그인', adm ? '로그인됨 — 판매 · 정산 · 설정을 고칠 수 있음' : '길드원 모드 — 보스 타이머 · 참여 체크만', `
      <div class="ctrls">${adm ? '<button class="btn" data-act="bt-alogout">운영진 로그아웃</button>' : '<input id="btApw" type="password" placeholder="운영진 비밀번호" autocomplete="current-password" style="width:200px"><button class="btn pri" data-act="bt-alogin">로그인</button>'}</div>
      <p class="hint2"><b>운영진 로그인은 이 창에서만 유지됩니다 — 창(탭)을 닫으면 자동으로 로그아웃</b>되고, 다시 열면 비밀번호를 다시 넣어야 합니다.</p>
      <p class="hint2">길드원은 로그인 없이 보스 타이머 · 컷 · 참여 체크를 함께 씁니다. 판매 내역 · 썰자 점수 · 정산 확정 · 분배 비율 · 길드원 명단 · 보스별 설정은 운영진 계정으로 로그인해야 고칠 수 있고, Firebase 보안 규칙이 실제로 막습니다.</p>
      <p class="hint2">운영진 계정 만들기(한 번만): Firebase 콘솔 › Authentication › 로그인 방법에서 <b>이메일/비밀번호</b>를 켜고, 사용자 탭에서 이메일 <b class="sel">${esc(BS.adminEmail(BCFG.code))}</b> · 운영진 비밀번호(6자 이상)로 사용자를 추가하세요. 운영진끼리 이 비밀번호를 공유합니다.</p>`)
    : sec('pin', hasPin && !adm, '운영진 PIN', hasPin ? (adm ? '설정됨 · 잠금 해제 상태' : '잠김 — PIN 필요') : '없음 (누구나 운영진)', `
      <div class="ctrls">${hasPin && !adm ? '<input id="btPinIn" type="password" inputmode="numeric" placeholder="PIN" style="width:110px"><button class="btn pri" data-act="bt-unlock">잠금 해제</button>' : ''}
      ${adm ? `<input id="btPinNew" type="password" inputmode="numeric" placeholder="새 PIN (4자 이상)" style="width:150px"><button class="btn" data-act="bt-pinset">${hasPin ? 'PIN 바꾸기' : 'PIN 만들기'}</button>${hasPin ? '<button class="btn" data-act="bt-pinoff">PIN 끄기</button><button class="btn" data-act="bt-lockadm">다시 잠그기</button>' : ''}` : ''}</div>
      <p class="hint2">이 기기만 쓰는 모드의 화면 잠금입니다. 길드원과 함께 쓰려면 [길드 공유]로 연결한 뒤 운영진 계정으로 로그인하세요 — 그때는 판매 · 정산을 운영진만 고칠 수 있게 실제로 막힙니다.</p>`));
}

/* ---------- 쪽 */
/* ---------- v1.9.29 위젯 모드 (app.html#wg): 같은 코드 · 같은 Firebase 데이터로 보스 타이머만 작게 — 앱 설치(manifest · sw.js)로 작은 창 */
let BTW = {n: 10, fav: 0};
try{ Object.assign(BTW, JSON.parse(localStorage.getItem('l9wg') || '{}')); }catch(e){}
const btwSave = () => { try{ localStorage.setItem('l9wg', JSON.stringify(BTW)); }catch(e){} };
let BT_INSTALL = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); BT_INSTALL = e; if(route() === 'wg') render(); });
// v1.9.31 위젯 배경음악 버튼: 같은 플레이어(BG) — 자동 재생이 소리 꺼진 채 시작됐으면 '소리 켜기'
function wgBgmLabel(){ return BG.apiFailed ? '♪ 연결 안 됨' : BG.playing ? (BG.muted ? '♪ 소리 켜기' : '♪ 끄기') : '♪ 켜기'; }
// [등록] = 처치 시각 · 젠 시각 등록 창: 지금 타이머를 정한 마지막 기록을 고침 (리젠 두 번 넘게 지난 오래된 기록이면 새 기록을 시각 지정해 추가)
function btEditOpen(id){
  const r = btRows(Date.now()).find(x => x.b.id === id), rec = r?.any;
  // v1.9.53 요일보스는 '이번 등장'의 기록만 고침(지난주 기록을 열던 것 — 링고르), 잠긴(저장된) 기록은 열지 않고 새 기록으로
  const now = Date.now(), lastStart = r?.st?.last?.start ?? (r?.st?.state === 'present' ? r.st.at : null);
  const cur = !rec ? false : r.b.type === 'week' ? (lastStart != null && rec.t >= lastStart - 30 * 60e3) : r.b.type === 'chain' ? now - rec.t < 24 * 3600e3 : (!r.resp || now - rec.t < 2 * r.resp * 60e3);
  const fresh = cur && !btRO(rec.t) && !btCutGet(rec.k)?.lk;
  if(fresh) btOpenCut(id, rec.k); else btOpenCut(id);
}
// v1.9.34 상단 [위젯]: 작은 창으로 열기 · 앱(바탕화면/작업표시줄/홈 화면)으로 추가
function wgAddDlg(){
  const url = new URL('app.html#wg', location.href).href;
  const mob = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent), ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const inApp = matchMedia('(display-mode: standalone)').matches;
  const how = BT_INSTALL ? '<div>[위젯 추가]를 누르면 바탕화면 · 작업표시줄(휴대폰은 홈 화면)에 <b>L9 보스</b>가 생기고, 열면 보스 타이머(전체 화면)로 뜹니다. 작은 위젯은 [위젯 열기]로.</div>'
    : inApp ? '<div>지금 위젯(앱)으로 열려 있습니다 — 이미 추가돼 있어요.</div>'
    : ios ? '<div>아이폰 · 아이패드: Safari에서 [위젯 열기] → 아래 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>.</div>'
    : mob ? '<div>휴대폰: [위젯 열기] → 브라우저 메뉴(⋮) → <b>홈 화면에 추가</b>(또는 앱 설치).</div>'
    : '<div>PC: [위젯 열기] → 주소창 오른쪽 <b>설치(모니터 모양) 아이콘</b> 또는 메뉴(⋮) › <b>앱으로 설치</b> / 엣지는 메뉴 › 앱 › 이 사이트를 앱으로 설치. 이미 설치했다면 바탕화면 · 시작 메뉴의 <b>L9 보스</b>를 여세요.</div>';
  const btns = [];
  if(BT_INSTALL) btns.push({id: 'inst', label: '홈 화면 · 바탕화면에 추가', pri: true, run: async () => { const e = BT_INSTALL; BT_INSTALL = null; try{ e.prompt(); const c = await e.userChoice; toast(c && c.outcome === 'accepted' ? '위젯을 추가했습니다 — 바탕화면 · 시작 메뉴의 L9 보스' : '위젯 추가를 취소했습니다'); }catch(x){ toast('이 브라우저에서는 바로 추가할 수 없습니다 — [위젯 열기] 후 메뉴에서 설치하세요'); } }});
  btns.push({id: 'open', label: '위젯 열기 (작은 창)', pri: !BT_INSTALL, run: () => { const w = window.open(url, 'l9wg', mob ? '' : 'popup,width=440,height=780'); if(!w) location.href = url; }});
  showDlg('보스 타이머 위젯', '<div>보스 타이머만 작게 보는 화면입니다. 사이트와 <b>같은 데이터</b>라서 위젯에서 컷 · 등록하면 바로 반영됩니다.</div>' + how, btns, true);
}
async function pageWidget(){
  await btLoad();
  if(BTD.err) return blank('보스 데이터가 없습니다', esc(BTD.err));
  btStoreInit(); if(!BTI) BTI = setInterval(btTick, 1000);
  const now = Date.now(), all = btRows(now);
  BTSIG = all.map(r => r.b.id + btBucket(r.st, now) + r.st.state).join();
  const ord = {present: 0, late: 1, soon: 2, wait: 3};
  const rows = all.filter(r => r.st.state in ord && (!BTW.fav || btFav(r.b.id)))
    .sort((a, b) => (ord[a.st.state] < 2 ? ord[a.st.state] : 2) - (ord[b.st.state] < 2 ? ord[b.st.state] : 2) || (a.st.at || 0) - (b.st.at || 0));
  const list = BTW.n ? rows.slice(0, BTW.n) : rows, nx = rows.find(r => r.st.state === 'wait' || r.st.state === 'soon');
  const stl = {present: '등장 중', late: '지남', soon: '곧', wait: ''};
  const row = r => `<div class="wgr s-${r.st.state}${btTagCls(r.b)}">${btImg(r.b)}<div class="wgn"><b>${esc(r.b.name)}</b>${btTagHtml(r.b)}<small>${r.b.map ? esc(r.b.map) : ''}</small></div>
      <div class="wgt"><b data-bt-at="${r.b.id}">${btRemain(r.st, now)}</b><small>${stl[r.st.state] ? stl[r.st.state] + ' · ' : ''}${isFinite(r.st.at) ? BX.hmStr(r.st.at) + (BX.isToday(r.st, now) ? '' : ' ' + BX.mdStr(r.st.at)) : ''}</small></div>
      <button class="btn${r.st.state === 'present' || r.st.state === 'late' ? ' pri' : ''} wgc" data-act="bt-cut" data-v="${r.b.id}">컷</button><button class="btn wgc" data-act="bt-edit" data-v="${r.b.id}" title="처치 시각 · 젠 시각 등록 / 고치기">등록</button></div>`;
  const inst = BT_INSTALL ? '<button class="btchip" data-act="wg-install" title="이 위젯을 앱으로 설치(작은 창)">앱 설치</button>' : '';
  return `<section class="wg fr">
    <div class="wgh"><b class="wgl">L9 보스</b><span class="sub">${esc(btSyncLabel())}</span>${btReconnBtn('sm')}<span class="sp"></span>${inst}<button class="btchip wgbgm${BG.playing && !BG.muted ? ' on' : ''}" id="wgBgm" data-act="bgm-play" title="배경음악 재생 / 일시정지 (전체 사이트와 같은 재생목록 · 음량)">${wgBgmLabel()}</button><button class="btchip" data-act="bgm-next" title="배경음악 다음 곡" aria-label="다음 곡">⏭</button><button class="btchip" data-act="wg-full" title="전체 사이트의 보스 타이머">전체 화면</button></div>
    ${nx ? `<div class="wgnx">다음 젠 <b>${esc(nx.b.name)}</b> <span class="cd" data-bt-at="${nx.b.id}">${btRemain(nx.st, now)}</span> <small>${BX.hmStr(nx.st.at)}</small></div>` : ''}
    <div class="wgq"><textarea id="btQ" data-in="bt-qc" rows="1" spellcheck="false" aria-label="빠른 컷" placeholder="빠른 컷 — ㅂㅇ ㅋ · 0049 ㄹㄹㅂ ㅋ">${esc(BTS.qc || '')}</textarea></div><div class="btqp" id="btQp"></div>${pushHtml(true)}${BTUNDO ? `<div class="wgundo">${btUndoChip()}</div>` : ''}
    <div class="wgreg"><select id="wgRegB" aria-label="등록할 보스"><option value="">보스 골라서 등록 (처치 · 젠 시각)…</option>${[['week', '요일보스'], ['time', '일반 보스'], ['chain', '공허 보스']].map(([t, lab]) => { const bs = btVisible().filter(b => b.type === t).sort((a, b) => a.name.localeCompare(b.name, 'ko')); return bs.length ? `<optgroup label="${lab}">${bs.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select><button class="btn" data-act="wg-reg">등록</button></div>
    <div class="wgf">${seg('wg-n', String(BTW.n), [['6', '6개'], ['10', '10개'], ['20', '20개'], ['0', '전체']])}<button class="btchip${BTW.fav ? ' on' : ''}" data-act="wg-fav">★ 즐겨찾기만</button></div>
    <div class="wgl2">${list.length ? list.map(row).join('') : `<div class="empty" style="padding:18px">${BTW.fav ? '즐겨찾기한 보스 중 ' : ''}다음 젠이 잡힌 보스가 없습니다 — 컷을 등록하면 나옵니다</div>`}</div>
    <div class="wgft sub">컷 · 참여 · 사진 · 알림은 전체 사이트와 같은 데이터로 바로 저장됩니다 · 알림 설정은 [전체 화면] › 설정</div></section>`;
}
async function pageBoss(){
  await btLoad();
  if(BTD.err) return blank('보스 데이터가 없습니다', BTD.err === 'none' ? 'boss/bosses.json 이 없습니다' : esc(BTD.err));
  btStoreInit(); if(!BTI) BTI = setInterval(btTick, 1000);
  if(BTS.open && BTS.tab === 'timer') await loadDrops();
  const now = Date.now();
  if(BTS.tab === 'log' && !btLogOk()) BTS.tab = 'timer';
  const body = BTS.tab === 'part' ? btPartTab() : BTS.tab === 'shot' ? btShotTab() : BTS.tab === 'dia' ? btDiaTab() : BTS.tab === 'set' ? btSetTab() : BTS.tab === 'log' ? btLogTab() : btTimer(now);
  setTimeout(() => { if(BTS.tab === 'timer'){ btQPreview(); btQGPreview(); if(BTS.open) btFillLoot(); } btShotHydrate(); }, 0);
  return `<section class="ov fr btpg">${NODES}
    <div class="bar"><span class="sid g">보스 타이머</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">${esc(btSyncLabel())} · 보스 ${nf(BTD.boss.length)}종${BTD.date ? ' · 데이터 ' + esc(BTD.date) : ''}</span>${btReconnBtn()}</div>
    <div class="ctrls drtab">${seg('bt-tab', BTS.tab, btTabs())}</div>${body}</section>`;
}

/* ---------- 눌렀을 때 · 바꿨을 때 */
let BTDIRTY = false;
function btSaleUpdate(k, patch){
  const c = bd().cuts[k]; if(!c || c.del) return;
  if(btRO(c.t)){ toast('정산 확정된 기간입니다'); BTDIRTY = true; return; }
  const cur = btSale(k) || {item: '', dia: null, wk: null};
  BSTORE.set('sales', k, Object.assign({item: cur.item, dia: cur.dia, wk: cur.wk}, patch)); BTDIRTY = true;
}
function btMemberSet(list){ list.forEach((m, i) => { if(m.o !== i) BSTORE.set('members', m.id, {n: m.n, o: i}); }); }
// 운영진만 하는 동작 (길드 공유에서는 Firebase 보안 규칙도 같은 범위를 막음: sales · seolja · locks · settings · members)
const BT_ADM_ACTS = new Set(['bt-madd', 'bt-msort', 'bt-mup', 'bt-mdown', 'bt-mdel', 'bt-sladd', 'bt-sldel', 'bt-lock']);   // v1.9.14 타이머 · 참여 초기화는 누구나 (다이아 초기화는 안에서 운영진 확인)
const BT_ADM_CH = new Set(['bt-mname', 'bt-dir', 'bt-etn', 'bt-sh', 'bt-ratio', 'bt-vault', 'bt-resp', 'bt-hide', 'bt-slitem', 'bt-sldia', 'bt-sldate']);
async function btAct(act, b){
  const v = b.dataset.v, id = Number(v), need = () => { if(btAdmin()) return true; toast(btShared() ? '운영진 로그인이 필요합니다 (설정 › 운영진 로그인)' : '운영진 PIN 이 필요합니다 (설정 탭)'); return false; };
  const redo = async () => { await render(); };
  if(BT_ADM_ACTS.has(act) && !need()) return;
  switch(act){
    case 'bt-tab': BTS.tab = v; saveBTS(); await redo(); if(v === 'log') btLogLoad(); break;
    case 'bt-logf': BTLOG.f = v; BTLOG.pg = 0; await redo(); break;
    case 'bt-logn': BTLOG.n = Number(v) || 300; BTLOG.pg = 0; if(BTLOG.busy) setTimeout(() => btLogLoad(true), 1500); else await btLogLoad(true); break;
    case 'bt-logre': await btLogLoad(true); break;
    case 'bt-logpg': BTLOG.pg = Math.max(0, Number(v) || 0); await redo(); document.querySelector('.lgwrap')?.scrollIntoView({block: 'start'}); break;
    case 'bt-logblk': { if(!btLogOk()) break; const t = b.dataset.t, k = b.dataset.k, on = !b.classList.contains('on');
      if(on && !confirm(t === 'ip' ? `IP ${b.dataset.ip} 를 차단할까요?\n\n이 IP 로 접속하는 모든 기기에서 사이트가 막힙니다(같은 와이파이 · 같은 통신망의 다른 사람도 막힐 수 있음).` : `이 기기(${l9Short(k)})를 차단할까요?\n\n그 기기의 사이트 화면과 길드 기록 읽기 · 쓰기가 막힙니다.`)) break;
      await btLogBlock(t, k, on, b); break; }
    case 'bt-logmemo': { if(!btLogOk()) break; const ik = b.dataset.k, dv = b.dataset.d, M = BTLOG.memo || {ip: {}, d: {}}, cur = (ik && M.ip[ik] && M.ip[ik].n) || (dv && M.d[dv] && M.d[dv].n) || '';
      const n = prompt(`이 접속은 누구인가요?\n\nIP ${b.dataset.ip}${dv ? '\n기기 ' + l9Short(dv) : ''}\n\n이름을 적으면 이 IP 와 이 기기에 함께 붙습니다 (비우면 지움 · 40자까지)`, cur);
      if(n === null) break;
      try{ if(ik) await BSTORE.sec('secMemoSet', 'ip', ik, n); if(dv) await BSTORE.sec('secMemoSet', 'd', dv, n); toast(n.trim() ? `메모했습니다 — ${n.trim().slice(0, 40)}` : '메모를 지웠습니다'); }
      catch(e){ toast('메모 실패 — ' + (e && (e.code || e.message) || '')); }
      BTLOG.at = 0; await btLogLoad(true); break; }
    case 'bt-logmemo1': case 'bt-logmemo0': { if(!btLogOk()) break; let n = '';
      if(act === 'bt-logmemo1'){ const v = prompt('이름 (비우면 지움 · 40자까지)', b.dataset.n || ''); if(v === null) break; n = v; }
      try{ await BSTORE.sec('secMemoSet', b.dataset.t, b.dataset.k, n); toast(n.trim() ? '메모를 고쳤습니다' : '메모를 지웠습니다'); }catch(e){ toast('메모 실패 — ' + (e && (e.code || e.message) || '')); }
      BTLOG.at = 0; await btLogLoad(true); break; }
    case 'bt-logunb': if(!btLogOk()) break; await btLogBlock(b.dataset.t, b.dataset.k, false, null); break;
    case 'bt-gotoadm': BTS.tab = 'set'; (BTS.sec ||= {}).pin = true; saveBTS(); await redo(); document.querySelector('.btsec[data-k="pin"]')?.scrollIntoView({block: 'center'}); $('#btApw')?.focus(); $('#btPinIn')?.focus(); break;
    case 'bt-alogin': { const pw = $('#btApw').value; if(!pw){ toast('비밀번호를 입력하세요'); break; } b.disabled = true; try{ await BSTORE.adminLogin(pw); toast('운영진으로 로그인했습니다'); }catch(e){ toast(e.message); } b.disabled = false; await redo(); break; }
    case 'bt-alogout': try{ await BSTORE.adminLogout(); toast('로그아웃했습니다 — 길드원 모드'); }catch(e){ toast(e.message); } await redo(); break;
    case 'bt-slpick': { const i = $('#btSlI'); if(i){ i.value = b.dataset.v; $('#btSlS').hidden = true; $('#btSlD')?.focus(); } break; }
    case 'bt-f': BTF.ty = v; saveBTF(); await redo(); break;
    case 'bt-st': BTF.st = BTF.st === v ? 'all' : v; saveBTF(); await redo(); break;
    case 'bt-favf': BTF.fav = BTF.fav ? 0 : 1; saveBTF(); await redo(); break;
    case 'bt-favtop': BTF.favtop = BTF.favtop ? 0 : 1; saveBTF(); await redo(); break;
    case 'bt-dir': BTF.dir = -BTF.dir; saveBTF(); await redo(); break;
    case 'bt-view': BTF.view = v; saveBTF(); await redo(); break;
    case 'bt-grp': { const c = new Set(BTF.col.split(',').filter(Boolean)); c.has(v) ? c.delete(v) : c.add(v); BTF.col = [...c].join(','); saveBTF(); await redo(); break; }
    case 'bt-freset': Object.assign(BTF, {st: 'all', ty: 'all', lv: '', fav: 0}); BTS.q = ''; saveBTF(); saveBTS(); await redo(); break;
    case 'bt-pk': BTS.pk = v; saveBTS(); await redo(); break;
    case 'bt-p0': BTS.p0 = BTS.p0 ? 0 : 1; await redo(); break;
    case 'bt-kdel': { const c = bd().cuts[b.dataset.c]; if(!c || c.del) break; if(btRO(c.t)){ toast('정산 확정된 기간입니다'); break; } if(btLkOf(c)){ btLkToast(); break; }
      { const nsh = btShotsOf(b.dataset.c), what = c.kind === 'miss' || c.kind === 'unk' ? '미확인' : '처치'; if(confirm(`${btNm(BTD.by.get(c.b))} ${BX.fmtAt(c.t)} ${what} 기록을 삭제할까요?${c.kind === 'cut' ? `\n참여 체크${nsh.length ? ` · 증빙 사진 ${nsh.length}장` : ''}도 함께 지워집니다.` : ''}`)){ const snap = btSnap(); btCutDelete(b.dataset.c); btUndoMark(snap, `${btNm(BTD.by.get(c.b))} ${BX.hmStr(c.t)} 기록 삭제`); toast('삭제했습니다'); btUndoToast(); await redo(); } } break; }
    case 'bt-kselm': BTS.kselm = !BTS.kselm; BTKSEL.clear(); BTKMEM.clear(); await redo(); break;
    case 'bt-kmt': { const m = b.dataset.m; BTKMEM.has(m) ? BTKMEM.delete(m) : BTKMEM.add(m); await redo(); break; }
    case 'bt-kmall': btMembers().forEach(m => BTKMEM.add(m.id)); await redo(); break;
    case 'bt-kmnone': BTKMEM.clear(); await redo(); break;
    case 'bt-kmlast': { const c = btDayCuts().find(x => BTKSEL.has(x.k)); if(!c) break; const lp = btLastPart(c.b, c.k, c.t); if(!lp.length){ toast('불러올 지난 참여자가 없습니다'); break; } BTKMEM.clear(); lp.forEach(m => BTKMEM.add(m)); await redo(); break; }
    case 'bt-kmapply': {
      const cs = btDayCuts().filter(c => BTKSEL.has(c.k) && !btRO(c.t) && !c.lk), ids = btMembers().map(m => m.id).filter(id => BTKMEM.has(id)), set = BTS.kmm === 'set'; if(!cs.length){ toast('넣을 수 있는 처치가 없습니다 (저장 · 정산 확정된 처치는 빠짐)'); break; }
      if(set){ const lose = cs.reduce((a, c) => a + c.part.filter(x => !BTKMEM.has(x)).length, 0); if(lose && !confirm(`[바꾸기] 고른 ${ids.length}명만 남기고, 처치 ${cs.length}건에서 체크 ${lose}개가 해제됩니다. 계속할까요?`)) break; }
      for(const c of cs){ const part = set ? ids.slice() : c.part.concat(ids.filter(x => !c.part.includes(x))); BSTORE.set('cuts', c.k, {b: c.b, t: c.t, kind: c.kind, part}); }
      toast(`처치 ${cs.length}건에 ${ids.length}명을 ${set ? '바꿔' : '추가해'} 넣었습니다`); BTKSEL.clear(); BTKMEM.clear(); BTS.kselm = false; await redo(); break;
    }
    case 'bt-kselall': { const cs = btDayCuts().filter(c => !btRO(c.t) && !c.lk); if(cs.every(c => BTKSEL.has(c.k))) BTKSEL.clear(); else cs.forEach(c => BTKSEL.add(c.k)); await redo(); break; }
    case 'bt-kseldel': {
      const cs = btDayCuts().filter(c => BTKSEL.has(c.k) && !btRO(c.t) && !c.lk); if(!cs.length) break;
      const np = cs.reduce((a, c) => a + c.part.length, 0), ns = cs.reduce((a, c) => a + btShotsOf(c.k).length, 0);
      if(!confirm(`고른 처치 ${cs.length}건을 삭제할까요?\n\n${cs.slice(0, 8).map(c => `· ${BX.hmStr(c.t)} ${btNm(BTD.by.get(c.b))}`).join('\n')}${cs.length > 8 ? `\n· … 외 ${cs.length - 8}건` : ''}\n\n참여 체크 ${np}개${ns ? ` · 증빙 사진 ${ns}장` : ''}도 함께 지워집니다. 되돌릴 수 없습니다.`)) break;
      { const snap = btSnap(); cs.forEach(c => btCutDelete(c.k)); btUndoMark(snap, `처치 ${cs.length}건 삭제`); } BTKSEL.clear(); BTS.kselm = false; toast(`처치 ${cs.length}건을 삭제했습니다`); btUndoToast(); await redo(); break;
    }
    case 'bt-slpg': BTS.slp = (BTS.slp | 0) + (Number(v) || 0); await redo(); break;
    case 'bt-sld0': BTS.sld = ''; BTS.slp = 0; await redo(); break;
    case 'bt-sladd': {
      if(!btAdmin()){ toast('운영진만 입력할 수 있습니다'); break; }
      const item = ($('#btSlI').value || '').trim().slice(0, 60), ds = ($('#btSlD').value || '').replace(/[,\s]/g, ''), day = $('#btSlT').value;
      if(!/^\d+$/.test(ds)){ toast('받은 다이아를 숫자로 입력하세요'); $('#btSlD').focus(); break; }
      const p = btPeriod(), now = Date.now(); let t = BX.ymdMs(day); if(t === null){ toast('날짜를 확인하세요'); break; }
      t = BX.ymd(now) === day ? now : t + 12 * 3600e3;
      BSTORE.set('sales', 's' + btRid(), {item: item || '판매', dia: Number(ds), t});
      toast(t < p.startMs || t > p.endMs ? `판매 내역 추가 — ${day} 는 보고 있는 기간 밖이라 그 주 정산에 들어갑니다` : `판매 내역 추가 · ${nf(Number(ds))} 다이아`); await redo(); break;
    }
    case 'bt-sldel': { const k2 = b.dataset.k, r2 = bd().sales[k2]; if(!r2) break; if(!btAdmin()){ toast('운영진만 지울 수 있습니다'); break; } if(confirm(`'${r2.item || '판매'}' ${r2.dia != null ? nf(r2.dia) + ' 다이아' : ''} 내역을 삭제할까요?`)){ BSTORE.del('sales', k2); await redo(); } break; }
    case 'bt-pv': BTS.pv = v; await redo(); break;
    case 'bt-pm': BTS.pm = v; await redo(); break;
    case 'bt-goday': BTS.pv = 'day'; BTS.day = v; await redo(); window.scrollTo({top: ($('#main').offsetTop || 0) - 10}); break;
    case 'bt-dayg': { const today = BX.ymd(Date.now()); BTS.day = v === '0' ? today : BX.ymd(BX.ymdMs(btDayKey()) + Number(v) * 86400e3 + 3600e3); if(BTS.day > today) BTS.day = today; await redo(); break; }
    case 'bt-ksel': if(b.dataset.c){ BTS.dk = b.dataset.c; await redo(); btDayFocus(); } break;
    case 'bt-du': BTS.du = BTS.du ? 0 : 1; await redo(); break;
    case 'bt-pall': BTS.pall = BTS.pall ? 0 : 1; BTKSEL.clear(); await redo(); break;
    case 'bt-klock': case 'bt-kunlock': {   // v1.9.27 처치 저장(잠금) · 해제
      const c = btCutGet(b.dataset.c); if(!c) break; if(btRO(c.t)){ toast('정산 확정된 기간입니다'); break; }
      const on = act === 'bt-klock'; BSTORE.set('cuts', c.k, {b: c.b, t: c.t, kind: c.kind, part: on ? c.part.concat([BT_LK]) : c.part});
      if(on){ const cs = btDayCuts(), i = cs.findIndex(x => x.k === c.k), nx = cs.slice(i + 1).find(x => !x.lk) || cs.find(x => !x.lk && x.k !== c.k); toast(`저장했습니다 — ${btNm(BTD.by.get(c.b))} ${BX.hmStr(c.t)} 기록이 잠겼습니다${nx ? ' · 다음 처치로' : ''}`); if(nx && BTS.pv !== 'week' && BTS.tab === 'part'){ BTS.dk = nx.k; await redo(); btDayFocus(); break; } }
      else toast('해제했습니다 — 다시 고칠 수 있습니다');
      await redo(); break;
    }
    case 'bt-dmode': BTS.dmode = v === 'range' ? 'range' : 'day'; BTKSEL.clear(); await redo(); break;
    case 'bt-drq': { const now = Date.now(), today = BX.ymd(now);
      if(v === 'w0' || v === 'w-1'){ const w = BX.weekRange(now, v === 'w0' ? 0 : -1); BTS.dfrom = w.from; BTS.dto = w.to > today ? today : w.to; }
      else { BTS.dto = today; BTS.dfrom = BX.ymd(BX.ymdMs(today) - (Number(v.slice(1)) - 1) * 86400e3 + 3600e3); }
      BTS.dmode = 'range'; await redo(); break; }
    case 'bt-shty': BTS.shty = v; await redo(); break;
    case 'bt-kmm': BTS.kmm = v === 'set' ? 'set' : 'add'; await redo(); break;
    case 'bt-dautot': BTS.dauto = BTS.dauto ? 0 : 1; await redo(); break;
    case 'bt-drk': { const mob = window.matchMedia('(max-width:640px)').matches, open = BTS.drk === undefined ? !mob : BTS.drk === 1; BTS.drk = open ? 0 : 1; await redo(); break; }
    case 'bt-drkall': BTS.drkAll = BTS.drkAll ? 0 : 1; await redo(); break;
    case 'bt-dkadd': document.getElementById('btDadd')?.scrollIntoView({block: 'center'}); $('#btAddB')?.focus(); break;
    case 'bt-kall': case 'bt-knone': case 'bt-klast': {
      const c = btCutGet(b.dataset.c); if(!c) break; if(btRO(c.t)){ toast('정산 확정된 기간입니다'); break; } if(c.lk){ btLkToast(); break; }
      const part = act === 'bt-kall' ? btMembers().map(m => m.id) : act === 'bt-knone' ? [] : btLastPart(c.b, b.dataset.c, c.t).slice();
      if(act === 'bt-klast' && !part.length){ toast('불러올 지난 참여자가 없습니다'); break; }
      if(act === 'bt-knone' && c.part.length >= 5 && !confirm(`${c.part.length}명 체크를 모두 해제할까요?`)) break;
      BSTORE.set('cuts', b.dataset.c, {b: c.b, t: c.t, kind: c.kind, part});
      if(BTS.dauto && act !== 'bt-knone' && BTS.pv !== 'week'){ const cs = btDayCuts(), i = cs.findIndex(x => x.k === b.dataset.c); if(cs[i + 1]){ BTS.dk = cs[i + 1].k; await redo(); btDayFocus(); } }
      break;
    }
    case 'bt-dadd': {
      const id2 = Number($('#btAddB').value), hm = $('#btAddT').value;
      if(!id2){ toast('보스를 고르세요'); break; }
      const t = BX.fromInput(`${$('#btAddD')?.value || btDayKey()}T${hm}`); if(t === null){ toast('시각을 확인하세요'); break; }
      if(t > Date.now() + 5 * 60e3){ toast('앞으로 올 시각은 기록할 수 없습니다'); break; }
      btOpenCut(id2, null, t); break;
    }
    case 'bt-d0': BTS.d0 = BTS.d0 ? 0 : 1; await redo(); break;
    case 'bt-sf': BTS.sf = v; await redo(); break;
    case 'bt-sty': BTS.sty = v; await redo(); break;
    case 'bt-shid': BTS.shid = BTS.shid ? 0 : 1; if(BTS.shid) BTS.sty = 'all'; await redo(); break;
    case 'bt-step': { const el = document.getElementById('btS' + v); if(el?.tagName === 'DETAILS') el.open = true; el?.scrollIntoView({behavior: 'smooth', block: 'start'}); break; }
    case 'bt-per': BTS.per = v; if(v === 'range' && !BX.rangeOf(BTS.from, BTS.to)){ const p = BX.weekRange(Date.now(), 0); BTS.from = p.from; BTS.to = p.to; } saveBTS(); await redo(); break;
    case 'bt-fav': BCFG.fav = btFav(id) ? BCFG.fav.filter(x => x !== id) : BCFG.fav.concat([id]); BS.saveCfg(BCFG); await redo(); break;
    case 'bt-cut': btOpenCut(id); break;
    case 'wg-n': BTW.n = Number(v) || 0; btwSave(); await redo(); break;
    case 'wg-fav': BTW.fav = BTW.fav ? 0 : 1; btwSave(); await redo(); break;
    case 'wg-full': { const u = 'app.html#boss'; if(matchMedia('(display-mode: standalone)').matches) window.open(u, '_blank'); else location.hash = '#boss'; break; }
    case 'wg-install': if(BT_INSTALL){ BT_INSTALL.prompt(); try{ await BT_INSTALL.userChoice; }catch(e){} BT_INSTALL = null; await redo(); } break;
    case 'bt-cutnow': case 'bt-unk': {
      const now = Date.now(), kind = act === 'bt-cutnow' ? 'cut' : 'unk', bo = BTD.by.get(id);
      const dup = btCuts().find(c => c.b === id && c.kind === kind && now - c.t < 3 * 60e3);
      if(dup){ toast(`${btNm(bo)} — 방금(${BX.hmStr(dup.t)}) 기록했습니다. 고치려면 [등록]`); break; }
      try{ btCutAdd(id, now, kind, []); }catch(e){ toast(e.message); break; }
      toast(kind === 'cut' ? `${btNm(bo)} ${BX.hmStr(now)} 컷 — 시각 · 참여자 · 사진은 [등록] 또는 [참여도]에서` : `${btNm(bo)} 젠 시각 미확인으로 표시 — 다음에 잡으면 [컷]`);
      await redo(); break;
    }
    case 'bt-edit': btEditOpen(id); break;
    case 'wg-reg': { const x = Number($('#wgRegB')?.value); if(!x){ toast('등록할 보스를 고르세요'); $('#wgRegB')?.focus(); break; } btEditOpen(x); break; }   // v1.9.33 위젯: 목록에 없는 보스도 등록
    case 'bt-cedit': { const c = bd().cuts[b.dataset.k]; if(c) btOpenCut(c.b, b.dataset.k); break; }
    case 'bt-miss': {
      const r = btRows(Date.now()).find(x => x.b.id === id), base = btMissBase(r);
      if(base === null){ toast('젠 시각이 지난 보스에만 쓸 수 있습니다'); break; }
      btCutAdd(id, base, 'miss', []); toast(`${r.b.name} 멍 처리 — 다음 젠이 한 번 뒤로 넘어갑니다`); await redo(); break;
    }
    case 'bt-loot': BTS.open = BTS.open === v ? '' : v; BTS.li = -1; BTS.lg = -1; saveBTS(); await redo(); break;
    case 'bt-item': BTS.li = id; DR.dmore = 40; await redo(); break;
    case 'bt-lg': BTS.lg = Number(v); await redo(); break;   // v1.9.32 전리품 등급 고르기
    case 'bt-qrun': await btQRun(); break;
    case 'bt-qgrun': await btQGRun(); break;
    case 'bt-qpick': { const lines = BTS.qc.split(/\r?\n/).filter(l => l.trim()), bo = BTD.by.get(id), i = Number(b.dataset.i); if(bo && lines[i] !== undefined){ lines[i] = btQRewrite(lines[i], bo); BTS.qc = lines.join('\n'); $('#btQ').value = BTS.qc; btQPreview(); } break; }
    case 'bt-qgpick': { const lines = String(BTS.qg || '').split(/\r?\n/).filter(l => l.trim()), bo = BTD.by.get(id), i = Number(b.dataset.i);
      if(bo && lines[i] !== undefined){ const r = btQGLine(lines[i], btVisible(), Date.now()); const keepT = lines[i].trim().split(/\s+/).filter(x => BT_QG_TIME.test(x) || BT_QG_DAY.test(x) || BT_QG_DATE.test(x));
        lines[i] = [...keepT, bo.name.replace(/\s+/g, '')].join(' '); BTS.qg = lines.join('\n'); $('#btQg').value = BTS.qg; btQGPreview(); } break; }
    case 'bt-disc': toast(await copyText(btDiscord()) ? '앞으로 3시간 젠 목록을 복사했습니다' : '복사하지 못했습니다'); break;
    // 컷 창
    case 'bt-pall': case 'bt-pnone': document.querySelectorAll('#bBody .bck input').forEach(i => { i.checked = act === 'bt-pall'; }); btPcCount(); break;
    case 'bt-plast': { const t = btDlgT() ?? Date.now(), l = new Set(btLastPart(BDLG.b, BDLG.key, t)); document.querySelectorAll('#bBody .bck input').forEach(i => { i.checked = l.has(i.value); }); btPcCount(); if(!l.size) toast('불러올 지난 참여자가 없습니다'); break; }
    case 'bt-csave': btCutSave(); break;
    case 'bt-undo': { const u = BTUNDO; if(!u){ toast('되돌릴 작업이 없습니다'); await redo(); break; }
      if(!confirm(`'${u.label}' (${BX.fmtAt(u.at)})을(를) 취소하고 그 전 상태로 되돌릴까요?`)) break;
      $('#toast').classList.remove('on'); btUndoRun(); if($('#dlgB').open) $('#dlgB').close(); await redo(); break; }
    case 'bt-hpg': { BT_HP.p += Number(v) || 0; const el = $('#bBody .bthist'); if(el) el.outerHTML = btHistHtml(BDLG.b, BDLG.key); break; }
    case 'bt-hdel': {   // v1.9.35 [등록] 창 › 이 보스 최근 기록 › 삭제 (가장 최근 기록을 지우면 타이머가 그 전 기록 기준으로)
      const k = b.dataset.k, c = bd().cuts[k]; if(!c || c.del) break;
      if(btRO(c.t)){ toast('정산 확정된 기간의 기록입니다'); break; } if(btLkOf(c)){ btLkToast(); break; }
      const nsh = btShotsOf(k).length;
      if(!confirm(`${btNm(BTD.by.get(c.b))} ${BX.fmtAt(c.t)} 기록을 지울까요?${b.dataset.last ? '\n타이머는 그 전 기록 기준으로 돌아갑니다.' : ''}${nsh ? `\n(증빙 사진 ${nsh}장도 지워지며, 되돌리기로 사진은 살아나지 않습니다)` : ''}`)) break;
      const snap = btSnap(); btCutDelete(k); btUndoMark(snap, `${btNm(BTD.by.get(c.b))} ${BX.hmStr(c.t)} 기록 삭제`);
      btEditOpen(c.b); toast('지웠습니다' + (b.dataset.last ? ' — 타이머가 그 전 기록 기준으로 돌아갔습니다' : '')); btUndoToast(); await redo(); break; }
    // 증빙 사진
    case 'bt-shview': btShotView(b.dataset.id); break;
    case 'bt-shpv': { const it = BDLG?.add[Number(v)]; if(it) btShotView(null, it.f); break; }
    case 'bt-shclose': $('#dlgShot')?.close(); break;
    case 'bt-shrm': { if(!BDLG) break; if(String(v).startsWith('p')) BDLG.add.splice(Number(v.slice(1)), 1); else BDLG.rm.add(v); $('#dlgShot')?.open && $('#dlgShot').close(); btDlgShots(); break; }
    case 'bt-shdel': { const x = btShotAll().find(z => z.id === b.dataset.id); if(!x) break; if(!btShotCan(x.c)){ btLkOf(bd().cuts[x.c]) ? btLkToast() : toast('정산 확정된 기간입니다 — 운영진만 고칠 수 있습니다'); break; }
      if(!confirm('이 증빙 사진을 삭제할까요?\n길드원 모두에게서 지워집니다.')) break; btShotDel(x.id); $('#dlgShot')?.open && $('#dlgShot').close(); toast('사진을 삭제했습니다'); await redo(); break; }
    case 'bt-shsel': BTS.shk = b.dataset.c; await redo(); break;
    case 'bt-tv': BTS.tv = v; await redo(); break;
    case 'bt-tdf': BTS.tdf = v; await redo(); break;
    case 'bt-tcopy0': toast(await copyText(btDayText(BX.ymd(Date.now()), Date.now())) ? '오늘 시간표를 복사했습니다 — 카톡 · 디스코드 채팅창에 붙여넣으세요' : '복사하지 못했습니다'); break;
    case 'bt-tcopy': toast(await copyText(btDayText(btTDayKey(), Date.now())) ? '시간표를 복사했습니다 — 카톡 · 디스코드 채팅창에 붙여넣으세요' : '복사하지 못했습니다'); break;
    case 'bt-tdg': { const today = BX.ymd(Date.now()), mx = BX.ymd(Date.now() + 14 * 86400e3); BTS.tday = v === '0' ? today : BX.ymd(BX.ymdMs(btTDayKey()) + Number(v) * 86400e3 + 3600e3); if(BTS.tday > mx) BTS.tday = mx; await redo(); break; }
    case 'bt-tslot': { const t = Number(b.dataset.t); btOpenCut(id, null, Math.min(isFinite(t) ? t : Date.now(), Date.now())); break; }
    case 'bt-bakload': BTBAK = {loading: true, list: []}; render(); try{ BTBAK = {list: await BSTORE.bakList()}; }catch(e){ BTBAK = {list: [], err: e.message}; } render(); break;
    case 'bt-bakrest': { const r = (BTBAK && BTBAK.list || []).find(x => x.id === v); if(r) await btBakRestore(r); break; }
    case 'bt-rst-undo': if(confirm('타이머 초기화를 되돌릴까요?\n초기화 전 기록으로 다시 계산합니다.')){ BSTORE.del('settings', 'tReset'); toast('되돌렸습니다'); await redo(); } break;
    case 'bt-rst': {
      if(v === 'timer'){
        if(!confirm('보스 타이머를 초기화할까요?\n\n모든 보스가 \'기록 없음\'으로 돌아갑니다.\n처치 · 참여 · 증빙 사진 기록은 지워지지 않고, [되돌리기]로 되살릴 수 있습니다.')) break;
        if(!await btBak('timer', '타이머 초기화', 1, {prev: btTReset()})) break;
        bsetSave('tReset', Date.now()); toast('보스 타이머를 초기화했습니다 (백업 저장됨) — 잡으면 [컷]'); await redo(); break;
      }
      if(v === 'part'){
        const wk = BTS.pv === 'week', p = btPeriod(), cs = (wk ? btPeriodCuts(p, 'all') : btDayCuts()).filter(c => c.part.length && !c.lk);   // v1.9.27 저장(잠김)된 처치는 그대로
        const lab = wk ? `${p.from} ~ ${p.to}` : btDayRange().label;
        if(!cs.length){ toast(`${lab} — 지울 참여 체크가 없습니다`); break; }
        if(!confirm(`${lab} 참여도를 초기화할까요?\n\n처치 ${cs.length}건의 참여 체크(${cs.reduce((a, c) => a + c.part.length, 0)}개)를 모두 해제합니다.\n처치 기록과 증빙 사진은 남습니다. 되돌릴 수 없습니다.`)) break;
        if(!await btBak('part', `참여 초기화 ${lab}`, cs.length, {cuts: cs.map(c => ({k: c.k, part: c.part}))})) break;
        for(const c of cs) BSTORE.set('cuts', c.k, {b: c.b, t: c.t, kind: c.kind, part: []});
        toast(`참여 체크 ${cs.length}건을 초기화했습니다 (백업 저장됨 — 설정 › 초기화 백업에서 되살리기)`); await redo(); break;
      }
      if(v === 'partall'){
        const cs = btCuts().filter(c => c.part.length && !c.lk);   // v1.9.27 저장(잠김)된 처치는 그대로
        if(!cs.length){ toast('지울 참여 체크가 없습니다 (저장된 처치는 [해제] 후)'); break; }
        const days = new Set(cs.map(c => BX.ymd(c.t))).size;
        if(!confirm(`참여도를 전체 초기화할까요?\n\n모든 날짜(${days}일) · 처치 ${cs.length}건의 참여 체크(${cs.reduce((a, c) => a + c.part.length, 0)}개)를 모두 해제합니다.\n정산 확정된 기간도 포함됩니다. 처치 기록과 증빙 사진은 남습니다.`)) break;
        if(!confirm('정말 전체 초기화할까요?\n(초기화 전 상태는 백업으로 저장되어 설정 › 초기화 백업에서 되살릴 수 있습니다)')) break;
        if(!await btBak('partall', `전체 참여 초기화 (${days}일)`, cs.length, {cuts: cs.map(c => ({k: c.k, part: c.part}))})) break;
        for(const c of cs) BSTORE.set('cuts', c.k, {b: c.b, t: c.t, kind: c.kind, part: []});
        BSTORE.log('part reset all'); toast(`참여 체크 ${cs.length}건을 전체 초기화했습니다`); await redo(); break;
      }
      if(v === 'dia'){
        if(!btAdmin()){ toast('다이아 분배 초기화는 운영진만 할 수 있습니다 (설정 › 운영진 로그인)'); break; }
        const p = btPeriod(), sl = btSaleList(p), dk = Object.keys(bd().seolja).filter(k => !bd().seolja[k].del && (k.startsWith(`d_${p.key}_`) || k.startsWith(`e_${p.key}_`)));
        if(!sl.length && !dk.length){ toast(`${p.from} ~ ${p.to} — 지울 판매 · 썰자 · 기타 기록이 없습니다`); break; }
        if(!confirm(`${p.from} ~ ${p.to} 다이아 분배를 초기화할까요?\n\n판매 내역 ${sl.length}건, 썰자 · 기타 지급 ${dk.length}건을 지웁니다.\n참여 기록은 남습니다. 되돌릴 수 없습니다.`)) break;
        if(!btAdmin()){ toast('다이아 분배 초기화는 운영진만 할 수 있습니다 (설정 › 운영진 로그인)'); break; }
        if(!await btBak('dia', `분배 초기화 ${p.from} ~ ${p.to}`, sl.length + dk.length, {sales: sl.map(x => [x.k, bd().sales[x.k]]), seolja: dk.map(k => [k, bd().seolja[k]]), etn: bd().settings['etn_' + p.key] || null, pkey: p.key})) break;
        sl.forEach(x => BSTORE.del('sales', x.k)); dk.forEach(k => BSTORE.del('seolja', k)); if(bd().settings['etn_' + p.key]) BSTORE.del('settings', 'etn_' + p.key);
        toast('다이아 분배를 초기화했습니다'); await redo(); break;
      }
      break;
    }
    case 'bt-shf': BTS.shf = v; await redo(); break;
    case 'bt-x0': BTS.x0 = BTS.x0 ? 0 : 1; await redo(); break;
    case 'bt-shgo': BTS.tab = 'part'; BTS.pv = 'day'; BTS.dk = b.dataset.c; { const c = bd().cuts[b.dataset.c]; if(c) BTS.day = BX.ymd(c.t); } saveBTS(); await redo(); btDayFocus(); window.scrollTo({top: ($('#main').offsetTop || 0) - 10}); break;
    case 'bt-tocut': { const t = btDlgT(); if(t === null) break; BDLG.kind = 'cut'; btCutSave(); break; }
    case 'bt-tadj': { const cur = btDlgT() ?? Date.now(); btDlgSetT(v === 'now' ? Date.now() : cur + Number(v) * 60e3); break; }
    case 'bt-nxset': { const n = BX.fromInput(`${$('#btNd').value}T${$('#btNt').value}`); if(n === null){ toast('다음 젠 시각을 확인하세요'); break; } btDlgSetT(n - BDLG.resp * 60e3); toast('처치 시각을 ' + BX.fmtAt(n - BDLG.resp * 60e3) + ' 로 맞췄습니다'); break; }
    case 'bt-cdel': {
      if(!confirm('이 기록을 삭제할까요?' + (btShotsOf(BDLG.key).length ? '\n(증빙 사진도 함께 지워지며, 되돌리기로 사진은 살아나지 않습니다)' : ''))) break;
      const snap = btSnap(), nsh = btShotsOf(BDLG.key); BSTORE.del('cuts', BDLG.key); if(btSale(BDLG.key)) BSTORE.del('sales', BDLG.key); nsh.forEach(x => btShotDel(x.id)); $('#dlgB').close(); btUndoMark(snap, `${btNm(BTD.by.get(BDLG.b))} 기록 삭제`); toast('삭제했습니다' + (nsh.length ? ` (사진 ${nsh.length}장 포함)` : '')); btUndoToast(); await redo(); break;
    }
    // 참여도
    case 'bt-pt': {
      const c = btCutGet(b.dataset.c), m = b.dataset.m; if(!c) break;
      if(btRO(c.t)){ toast('정산 확정된 기간입니다'); break; } if(c.lk){ btLkToast(); break; }
      const part = c.part.includes(m) ? c.part.filter(x => x !== m) : c.part.concat([m]);
      BSTORE.set('cuts', b.dataset.c, {b: c.b, t: c.t, kind: c.kind, part}); break;
    }
    case 'bt-madd': {
      const names = ($('#btMnew').value || '').split(/[\r\n,\t]+/).map(s => s.trim().slice(0, 20)).filter(Boolean), mem = btMembers(), have = new Set(mem.map(m => m.n));
      let o = mem.length, n = 0; BTS.mem = true;
      for(const nm of names){ if(have.has(nm) || mem.length + n >= 300) continue; have.add(nm); BSTORE.set('members', 'm' + btRid(), {n: nm, o: o++}); n++; }
      toast(n ? `${n}명을 추가했습니다` + (names.length - n ? ` (이미 있는 이름 ${names.length - n}명 제외)` : '') : '추가할 새 이름이 없습니다'); await redo(); break;
    }
    case 'bt-msort': { BTS.mem = true; const l = btMembers().sort((a, c) => a.n.localeCompare(c.n, 'ko')); l.forEach((m, i) => { m.o = -1; }); btMemberSet(l); await redo(); break; }
    case 'bt-mup': case 'bt-mdown': {
      BTS.mem = true; const l = btMembers(), i = l.findIndex(m => m.id === b.dataset.id), j = act === 'bt-mup' ? i - 1 : i + 1;
      if(i < 0 || j < 0 || j >= l.length) break; [l[i], l[j]] = [l[j], l[i]]; l.forEach(m => { m.o = -1; }); btMemberSet(l); await redo(); break;
    }
    case 'bt-mdel': { const m = btMembers().find(x => x.id === b.dataset.id); BTS.mem = true; if(m && confirm(`${m.n} 님을 명단에서 지울까요?\n(이미 기록된 참여는 표에서 보이지 않게 됩니다)`)){ BSTORE.del('members', m.id); await redo(); } break; }
    case 'bt-pcopy': toast(await copyText(btTsv(btPartData().table)) ? '엑셀에 붙여넣을 수 있게 복사했습니다' : '복사하지 못했습니다'); break;
    case 'bt-pcsv': { const d = btPartData(); download(`보스참여도_${d.p.from}_${d.p.to}.csv`, '﻿' + btCsv(d.table), 'text/csv;charset=utf-8'); break; }
    case 'bt-dcopy': toast(await copyText(btTsv(btDiaTable(btDiaData()))) ? '결과를 복사했습니다' : '복사하지 못했습니다'); break;
    case 'bt-dcsv': { const d = btDiaData(); download(`다이아분배_${d.p.from}_${d.p.to}.csv`, '﻿' + btCsv(btDiaTable(d)), 'text/csv;charset=utf-8'); break; }
    case 'bt-lock': {
      if(!need()) break;
      const p = btPeriod(), on = btLocked(p.startMs) && btLocked(p.endMs);
      const nS = on ? 1 : btSaleList(p).length;
      if(!confirm(on ? `${p.from} ~ ${p.to} 정산 확정을 풀까요?` : `${p.from} ~ ${p.to} 정산을 확정할까요?\n${nS ? '' : '이 기간 판매 내역이 없습니다.\n'}확정하면 길드원은 이 기간의 처치 · 참여 · 사진 기록을 고칠 수 없습니다 (운영진은 계속 고칠 수 있음).`)) break;
      BSTORE.set('locks', p.key, {on: on ? 0 : 1}); BSTORE.log((on ? 'unlock ' : 'lock ') + p.key); await redo(); break;
    }
    // 설정
    case 'bt-sync': BCFG.sync = v; BS.saveCfg(BCFG); await redo(); break;
    case 'bt-sconn': {
      const code = ($('#btCode').value || '').trim(), fb = ($('#btFb').value || '').trim();
      if(BCFG.sync === 'local'){ toast('위에서 Firebase 공유를 고른 뒤 누르세요'); break; }
      if(!/^[A-Za-z0-9_-]{4,40}$/.test(code)){ toast('길드 코드는 4~40자의 영문 · 숫자 · - _ 입니다'); break; }
      if(BCFG.sync === 'firebase'){ try{ BS.parseFbConfig(fb); }catch(e){ toast(e.message); break; } }
      BCFG.code = code; BCFG.fb = fb; BS.saveCfg(BCFG); btConnect(); toast('연결을 시도합니다'); await redo(); break;
    }
    case 'bt-reconn': btReconnect(); await redo(); break;
    case 'bt-sdisc': BCFG.sync = 'local'; BS.saveCfg(BCFG); btConnect(); toast('이 기기에만 저장합니다 (기록은 그대로 남습니다)'); await redo(); break;
    case 'bt-notify': BCFG.notify = v === '1'; BS.saveCfg(BCFG); if(BCFG.notify && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); await redo(); break;
    case 'bt-flash': BCFG.flash = v === '1'; BS.saveCfg(BCFG); await redo(); break;
    case 'bt-pop': BCFG.pop = v === '1'; BS.saveCfg(BCFG); await redo(); break;
    case 'bt-popok': BT_POP.clear(); btPopDraw(Date.now()); break;
    case 'push-on': await pushOn(); await redo(); break;
    case 'push-off': if(!confirm('이 기기의 푸시 알림을 끌까요?')) break; await pushOff(); await redo(); break;
    case 'push-test': await pushTest(); break;
    case 'bt-scrtest': { const now = Date.now(), b0 = BTD.boss.find(x => btTags().get(x.id)) || BTD.boss[0]; BT_POP.set('test', {b: b0, at: now + 5 * 60e3, step: 5}); btFlash(); btPopDraw(now); if(BCFG.sound) btAlertSound(b0, now + 5 * 60e3, 5); break; }
    case 'bt-voice': BCFG.voice = v === 'voice' ? 'voice' : 'beep'; BS.saveCfg(BCFG); if(BCFG.voice === 'voice'){ const b0 = BTD.boss.find(x => x.type === 'week') || BTD.boss[0], at = Math.ceil((Date.now() + 10 * 60e3) / 60e3) * 60e3; if(!btSpeak(btSpeakText(b0, at, 10))) toast('이 브라우저는 음성 안내를 지원하지 않습니다 — 알림음으로 울립니다'); } else btBeep(); await redo(); break;
    case 'bt-voicetest': { const b0 = BTD.boss.find(x => x.type === 'week') || BTD.boss[0], at = Math.ceil((Date.now() + 10 * 60e3) / 60e3) * 60e3; if(BCFG.voice === 'voice'){ btSpeak(btSpeakText(b0, at, 10)); btSpeak(btSpeakText(b0, at, 1)); } else btBeep(); break; }
    case 'bt-akind': BCFG.kind = ['week', 'time'].includes(v) ? v : 'all'; BS.saveCfg(BCFG); pushSteps(); await redo(); break;
    case 'bt-sound': BCFG.sound = v === '1'; BS.saveCfg(BCFG); if(BCFG.sound) btAlertSound(BTD.boss[0], Math.ceil((Date.now() + 10 * 60e3) / 60e3) * 60e3, 10); await redo(); break;
    case 'bt-unlock': if(btPinHash($('#btPinIn').value.trim()) === btPin()){ try{ sessionStorage.setItem('l9bossadm', '1'); }catch(e){} await redo(); } else toast('PIN 이 맞지 않습니다'); break;
    case 'bt-lockadm': try{ sessionStorage.removeItem('l9bossadm'); }catch(e){} await redo(); break;
    case 'bt-pinset': { if(!need()) break; const p = $('#btPinNew').value.trim(); if(p.length < 4){ toast('PIN 은 4자 이상입니다'); break; } bsetSave('pin', btPinHash(p)); try{ sessionStorage.setItem('l9bossadm', '1'); }catch(e){} toast('PIN 을 저장했습니다 — 길드원 모두에게 적용됩니다'); await redo(); break; }
    case 'bt-pinoff': if(need() && confirm('PIN 을 끌까요? 누구나 운영진 기능을 쓸 수 있게 됩니다.')){ bsetSave('pin', ''); await redo(); } break;
  }
}
function btChange(e){
  const t = e.target, ch = t.dataset.ch, adm = btAdmin(), val = t.value, num = () => { const s = String(val).replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? Number(s) : null; };
  if(BT_ADM_CH.has(ch) && !adm){ toast(btShared() ? '운영진 로그인이 필요합니다 (설정 › 운영진 로그인)' : '운영진 PIN 이 필요합니다 (설정 탭)'); render(); return; }
  switch(ch){
    case 'bt-kck': { if(t.checked) BTKSEL.add(t.value); else BTKSEL.delete(t.value); render(); break; }
    case 'bt-shfile': { const fs = [...(t.files || [])]; t.value = ''; if(t.dataset.c) BTS.shk = t.dataset.c; btShotIn(fs, t.dataset.ctx === 'dlg' ? 'dlg' : t.dataset.c); break; }
    case 'bt-pc': btPcCount(); break;
    case 'bt-ct': if($('#btNt')) $('#btNt').value = ''; if($('#btTxM')?.textContent === '젠 시각에서 계산함'){ $('#btTxM').textContent = ''; } btNxShow(); break;   // v1.9.18 처치 시각을 직접 바꾸면 젠 시각 칸은 비움
    case 'bt-gt': btGenSet(BX.fromInput(`${$('#btNd').value}T${$('#btNt').value}`)); break;   // v1.9.15 젠 날짜 · 시각 칸을 바꾸면 처치 시각을 거꾸로 계산
    case 'bt-dauto': BTS.dauto = t.checked ? 1 : 0; break;
    case 'bt-tday': if(/^\d{4}-\d{2}-\d{2}$/.test(val)){ const mx = BX.ymd(Date.now() + 14 * 86400e3); BTS.tday = val > mx ? mx : val; render(); } break;
    case 'bt-dfrom': case 'bt-dto': if(/^\d{4}-\d{2}-\d{2}$/.test(val)){ const today = BX.ymd(Date.now()), x = val > today ? today : val; if(act === 'bt-dfrom') BTS.dfrom = x; else BTS.dto = x; if(BTS.dfrom && BTS.dto && BTS.dfrom > BTS.dto){ const tmp = BTS.dfrom; BTS.dfrom = BTS.dto; BTS.dto = tmp; } render(); } break;
    case 'bt-day': if(/^\d{4}-\d{2}-\d{2}$/.test(val)){ const today = BX.ymd(Date.now()); BTS.day = val > today ? today : val; render(); } break;
    case 'bt-lv': BTF.lv = val; saveBTF(); render(); break;
    case 'bt-psort': BTS.ps = val; render(); break;
    case 'bt-dsort': BTS.ds = val; render(); break;
    case 'bt-sortsel': BTF.sort = val; BTF.dir = 1; saveBTF(); render(); break;
    case 'bt-sld': BTS.sld = val; BTS.slp = 0; render(); break;   // v1.9.51 판매 날짜 조회
    case 'bt-from': case 'bt-to': BTS[ch === 'bt-from' ? 'from' : 'to'] = val; BTS.per = 'range'; saveBTS(); render(); break;
    case 'bt-mname': { const m = btMembers().find(x => x.id === t.dataset.id), n = val.trim().slice(0, 20); BTS.mem = true; if(m && n && n !== m.n) BSTORE.set('members', m.id, {n, o: m.o}); else t.value = m ? m.n : ''; break; }
    case 'bt-swk': btSaleUpdate(t.dataset.c, {wk: val === '1'}); break;
    case 'bt-slitem': case 'bt-sldia': case 'bt-sldate': {
      const k2 = t.dataset.k, r2 = bd().sales[k2]; if(!r2 || r2.del) break;
      if(!btAdmin()){ toast('운영진만 고칠 수 있습니다'); render(); break; }
      const tt = typeof r2.t === 'number' ? r2.t : bd().cuts[k2]?.t; if(tt != null && btRO(tt)){ toast('정산 확정된 기간입니다'); break; }
      const o = {item: r2.item, dia: r2.dia, wk: r2.wk}; if(typeof r2.t === 'number') o.t = r2.t;
      if(ch === 'bt-slitem') o.item = val.trim().slice(0, 60);
      else if(ch === 'bt-sldate'){ const d0 = BX.ymdMs(val); if(d0 === null){ toast('날짜를 확인하세요'); break; } o.t = d0 + 12 * 3600e3; }
      else { const n = num(); if(n === null){ toast('다이아는 숫자만 입력하세요'); t.value = r2.dia ?? ''; break; } o.dia = n; }
      BSTORE.set('sales', k2, o); BTDIRTY = true; break;
    }
    case 'bt-sitem': btSaleUpdate(t.dataset.c, {item: val.trim().slice(0, 60)}); break;
    case 'bt-sdia': { const n = num(); if(val.trim() && n === null){ toast('다이아는 숫자만 입력하세요'); t.value = btSale(t.dataset.c)?.dia ?? ''; break; } btSaleUpdate(t.dataset.c, {dia: n}); t.closest('.btkc')?.classList.toggle('sold', n !== null); break; }
    case 'bt-dir': {     // v1.9.8 썰자(d) · 기타(e) 다이아 직접 입력
      const p = btPeriod(); if(btRO(p.startMs)){ toast('정산 확정된 기간입니다'); break; }
      const n = num(), k = `${t.dataset.k === 'e' ? 'e' : 'd'}_${p.key}_${t.dataset.m}`;
      if(val.trim() && n === null){ toast('다이아는 0 이상의 숫자만 입력하세요'); render(); break; }
      if(!n){ if(bd().seolja[k] && !bd().seolja[k].del) BSTORE.del('seolja', k); } else BSTORE.set('seolja', k, {s: Math.min(n, 1e9)}); BTDIRTY = true; break;
    }
    case 'bt-etn': { const p = btPeriod(), v2 = val.trim().slice(0, 20); if(!v2 || v2 === '기타'){ if(bd().settings['etn_' + p.key]) BSTORE.del('settings', 'etn_' + p.key); } else bsetSave('etn_' + p.key, v2); BTDIRTY = true; break; }
    case 'bt-resp': { if(!adm) break; const n = num(); bsetSave('resp_' + t.dataset.id, n && n > 0 ? n : ''); BTDIRTY = true; break; }
    case 'bt-hide': if(adm) bsetSave('hide_' + t.dataset.id, t.checked ? 1 : 0); break;
    case 'bt-sh': { if(!adm) break; const n = Math.min(100, Math.max(0, Math.round(Number(String(val).replace(/[%\s]/g, '')) || 0))); bsetSave(t.dataset.k, n); render(); break; }
    case 'bt-ratio': case 'bt-vault': { if(!adm) break; const n = Math.min(100, Math.max(0, Math.round(Number(String(val).replace(/[%\s]/g, '')) || 0))); bsetSave(ch === 'bt-ratio' ? 'ratio' : 'vault', n); t.value = n; BTDIRTY = true; break; }
    case 'bt-step': BCFG.steps = [...document.querySelectorAll('[data-ch="bt-step"]:checked')].map(i => Number(i.value)); BS.saveCfg(BCFG); break;
    case 'bt-pre': BCFG.pre = Number(val) || 5; BS.saveCfg(BCFG); break;
  }
}
document.addEventListener('focusout', () => { if(!BTDIRTY) return; setTimeout(() => { if(BTDIRTY && route() === 'boss' && !btBusy()){ BTDIRTY = false; render(); } }, 150); });
document.addEventListener('toggle', e => { if(route() !== 'boss') return; const c = e.target.classList; if(c?.contains('cgnote')) BTS.mem = e.target.open; else if(c?.contains('btfd')) BTS.fopen = e.target.open; else if(c?.contains('btsec') && e.target.dataset.k) (BTS.sec ||= {})[e.target.dataset.k] = e.target.open; }, true);

/* ============================================================ 닉네임 이력 (v1.8.0)
   changes.json 의 rn: [날짜, 판정(0 확실 · 1 유력), 전 월드, 전 서버, 전 닉네임, 전 길드, 후 월드, 후 서버, 후 닉네임, 후 길드, 지금 닉네임, 지금 월드]
   변경 전 닉네임 · 변경 후 닉네임 · 그때 길드를 보고, 예전 닉네임으로 지금 캐릭터를 찾음 */
const NM = Object.assign({q: '', by: '', w: 0, s: 0, lv: -1, more: 100}, pickVals(lsJson('l9names', sessionStorage), {q: ['s', 40], by: ['e', ['', 'old', 'new', 'guild']], w: ['n', 0, 99], s: ['n', 0, 99], lv: ['n', -1, 1]}, {}));
function saveNM(){ try{ sessionStorage.setItem('l9names', JSON.stringify({q: NM.q, by: NM.by, w: NM.w, s: NM.s, lv: NM.lv})); }catch(e){} }
// v1.9.54 월드 · 서버 필터: 변경 전 자리나 변경 후(후보) 자리 중 하나라도 맞으면 보여 줌
function nmPlaceOk(g){ if(!NM.w) return true; const ok = (w, s) => w === NM.w && (!NM.s || s === NM.s); return ok(g.fw, g.fs) || (g.sure ? [g.sure] : g.likely).some(x => ok(x[6], x[7])); }
function rnNow(x){ return x[10] === '?' ? null : {w: x[10] ? x[11] : x[6], n: x[10] || x[8]}; }
function rnWhere(w, s, g){ return `${esc(wName(w))}${s ? ' ' + serverLabel(s) : ''} · ${g ? esc(g) : '<span class="sub" style="display:inline">길드 없음</span>'}`; }
function rnMatch(x, q, by){
  if(!q) return true;
  const o = x[4].includes(q), n = x[8].includes(q) || (x[10] && x[10] !== '?' && x[10].includes(q)), g = (x[5] || '').includes(q) || (x[9] || '').includes(q);
  return by === 'old' ? o : by === 'new' ? n : by === 'guild' ? g : o || n || g;
}
function gMatch(g, q, by){
  if(!q) return true;
  const rows = g.sure ? [g.sure] : g.likely;
  const o = g.fn.includes(q), n = rows.some(x => x[8].includes(q) || (x[10] && x[10] !== '?' && x[10].includes(q))), gg = (g.fg || '').includes(q) || rows.some(x => (x[9] || '').includes(q));
  return by === 'old' ? o : by === 'new' ? n : by === 'guild' ? gg : o || n || gg;
}
// 묶음 정렬: 정확히 같은 이름 → 확실 → 최근
function gSort(q){ return (a, b) => (q ? (b.fn === q) - (a.fn === q) : 0) || (!!b.sure - !!a.sure) || b.d - a.d; }
// 묶음 한 줄 (닉네임 이력 · 검색 공용)
function gCard(g, q, opt = {}){
  const hl = t => q && t.includes(q) ? `<b class="hit">${esc(t)}</b>` : `<b>${esc(t)}</b>`;
  const x = g.sure || g.likely[0];
  const mv = x && x[6] !== g.fw ? '월드 이전' : x && x[7] && g.fs && x[7] !== g.fs ? '서버 이전' : '';
  const nowTxt = r => { const now = rnNow(r); return !now ? '<span class="sub">지금 안 보임</span>' : r[10] ? `<span class="sub">그 뒤 또 바꿈 → 지금</span> <a class="nmlink" data-act="char" data-w="${now.w}" data-n="${esc(now.n)}"><b>${esc(now.n)}</b></a>` : ''; };
  const tgt = r => { const now = rnNow(r); const nm = `${hl(r[8])}`; return now && !r[10] ? `<a class="nmlink" data-act="char" data-w="${now.w}" data-n="${esc(now.n)}">${nm}</a>` : nm; };
  let body;
  if(g.sure){
    const r = g.sure;
    body = `<div class="gto">${tgt(r)} <span class="cfb c1">확실</span> ${nowTxt(r)}<div class="sub">${rnWhere(r[6], r[7], r[9])}${mv ? ' · ' + mv : ''}</div></div>`;
  } else {
    const L = g.likely, top = L.slice(0, opt.open ? L.length : 2);
    body = `<div class="gto"><span class="cfb c2">유력</span> <span class="sub" style="display:inline">${L.length > 1 ? `후보 ${L.length}명 · 일치도 높은 순` : '후보 1명'}</span>
      <ul class="gcand">${top.map(r => `<li>${tgt(r)} <small>${rnWhere(r[6], r[7], r[9])}</small>${r[12] ? `<span class="hn">일치 ${esc(r[12])}%</span>` : ''} ${nowTxt(r)}</li>`).join('')}</ul>
      ${L.length > top.length ? `<button class="btn sm" data-act="nm-open" data-k="${esc(g.k)}">후보 ${L.length - top.length}명 더 보기</button>` : ''}</div>`;
  }
  return `<div class="gcard ${g.sure ? 'sure' : 'lk'}"><div class="gd">${esc(dayStr(g.d).slice(5))}</div>
    <div class="gfrom"><span class="gtag">변경 전</span>${hl(g.fn)}<div class="sub">${rnWhere(g.fw, g.fs, g.fg)}</div></div><div class="arrow">→</div>${body}</div>`;
}
const NMOPEN = new Set();
async function pageNames(){
  const ri = await rnIndex();
  if(!ri) return blank('닉네임 이력이 아직 없습니다', '다음 수집(v1.8.0 수집기)부터 만들어집니다');
  const G = ri.groups, q = NM.q.trim();
  const ws = [...new Set(G.flatMap(g => [g.fw, ...(g.sure ? [g.sure] : g.likely).map(x => x[6])]))].sort((a, b) => a - b);
  const ss = NM.w ? [...new Set(G.flatMap(g => [g.fw === NM.w ? g.fs : 0, ...(g.sure ? [g.sure] : g.likely).map(x => x[6] === NM.w ? x[7] : 0)]))].filter(Boolean).sort((a, b) => a - b) : [];
  if(NM.s && !ss.includes(NM.s)) NM.s = 0;
  const list = G.filter(g => (NM.lv < 0 || (NM.lv === 0 ? !!g.sure : !g.sure)) && nmPlaceOk(g) && gMatch(g, q, NM.by)).sort(gSort(q));
  const nSure = G.filter(g => g.sure).length;
  return `<section class="ov fr">${NODES}
    <div class="bar"><span class="sid g">닉네임 이력</span><span style="margin-left:auto;font-size:12px;color:var(--dim)">최근 ${nf(MOVE_DAYS_UI)}일 · 캐릭터 ${nf(G.length)}명 (확실 ${nf(nSure)} · 유력 ${nf(G.length - nSure)})</span></div>
    ${cgNote(`예전 닉네임 하나당 <b>한 줄</b>로 정리했습니다. 왼쪽이 <b>변경 전 닉네임</b>(그때 월드 · 서버 · 길드), 오른쪽이 <b>지금 그 캐릭터</b>입니다. 이름을 누르면 캐릭터 정보가 열립니다.
      <br><b>확실</b> = 같은 캐릭터로 확정, 확실이 있으면 다른 후보는 숨깁니다. <b>유력</b> = 확정 못 해 후보를 일치도 높은 순으로 보여 줍니다 (2명까지, 나머지는 '더 보기').`)}
    <div class="ctrls"><input class="q nmq" data-in="nm-q" value="${esc(NM.q)}" placeholder="닉네임 · 길드 이름">
      <span class="lbl">찾는 곳</span>${seg('nm-by', NM.by, [['', '전체'], ['old', '변경 전 닉네임'], ['new', '변경 후 · 지금 닉네임'], ['guild', '길드']])}</div>
    <div class="ctrls nmf"><label class="nmsel"><span class="lbl">월드</span><select data-ch="nm-w"><option value="0">전체 월드</option>${ws.map(w => `<option value="${w}"${NM.w === w ? ' selected' : ''}>${esc(wName(w))}</option>`).join('')}</select></label>
      <label class="nmsel"><span class="lbl">서버</span><select data-ch="nm-s"${NM.w ? '' : ' disabled title="월드를 먼저 고르세요"'}><option value="0">${NM.w ? '전체 서버' : '월드 먼저'}</option>${ss.map(v => `<option value="${v}"${NM.s === v ? ' selected' : ''}>${serverLabel(v)}</option>`).join('')}</select></label>
      <span class="lbl nmlv">판정</span>${seg('nm-lv', String(NM.lv), [['-1', '전체'], ['0', '확실'], ['1', '유력']])}
      ${NM.q || NM.by || NM.w || NM.lv >= 0 ? '<button class="btn" data-act="nm-reset">조건 지우기</button>' : ''}</div>
    <div class="sec">닉네임을 바꾼 캐릭터 <small>${nf(list.length)}명${NM.w ? ` · ${esc(wName(NM.w))}${NM.s ? ' ' + serverLabel(NM.s) : ''}` : ''}</small></div>
    ${list.length ? `<div class="glist">${list.slice(0, NM.more).map(g => gCard(g, q, {open: NMOPEN.has(g.k)})).join('')}</div>${cgMore('nm-more', list.length - NM.more, '명')}`
      : `<div class="empty" style="padding:14px 16px">${q ? `'${esc(q)}' 이(가) 들어간 닉네임 변경 기록이 없습니다` : '기록이 없습니다'}</div>`}
  </section>`;
}

const MOVE_DAYS_UI = 60;
async function render(){
  if(L9BLK){ l9BlockScreen(); return; }   // v1.9.58 차단된 기기
  if(RENDERING){ RENDERING.again = true; return RENDERING.p; }
  const st = {again: false};
  st.p = (async () => {
    do{
      st.again = false;
      const r = route();
      document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
      const na = document.querySelector('#nav a.on'), nv = $('#nav');   // 휴대폰: 선택한 메뉴가 보이도록 가로 스크롤
      if(na && nv.scrollWidth > nv.clientWidth) nv.scrollTo({left: na.offsetLeft - (nv.clientWidth - na.offsetWidth) / 2, behavior: 'smooth'});
      document.body.classList.toggle('wmode', r === 'wg');   // v1.9.29 위젯 모드: 머리 · 메뉴 · 배경음악 숨김
      renderStatus(); renderTicker();
      let html = '';
      try{
        html = r === 'wg' ? await pageWidget() : r === 'rank' ? await pageRank() : r === 'top' ? await pageTop() : r === 'stats' ? await pageStats() : r === 'exp' ? pageExp() : r === 'lvl' ? pageLvl() : r === 'track' ? await pageTrack() : r === 'guild' ? await pageGuild() : r === 'chg' ? await pageChg() : r === 'names' ? await pageNames() : r === 'drop' ? await pageDrop() : r === 'boss' ? await pageBoss() : r === 'help' ? pageHelp() : await pageMy();
      }catch(e){ html = blank('불러오기 오류', esc(e.message || e)); }
      const focus = document.activeElement?.dataset?.in;
      const pos = focus ? document.activeElement.selectionStart : 0;
      const keepS = ['btKl', 'btKs'].map(id => { const el = document.getElementById(id); return el ? [id, el.scrollTop, el.scrollLeft] : null; }).filter(Boolean);   // 처치 목록 스크롤 유지
      const actM = document.activeElement?.dataset?.act === 'bt-pt' ? document.activeElement.dataset.m : null;   // 이름 버튼 키보드 포커스 유지
      $('#main').innerHTML = NB(html);
      for(const [id, tp, lf] of keepS){ const el = document.getElementById(id); if(el){ el.scrollTop = tp; el.scrollLeft = lf; } }
      if(!keepS.length){ const ks = document.getElementById('btKs'), on = ks && ks.querySelector('.dkc.on'); if(on) ks.scrollLeft = on.offsetLeft - (ks.clientWidth - on.offsetWidth) / 2; const kl = document.getElementById('btKl'), r2 = kl && kl.querySelector('.dkr.on'); if(r2 && r2.offsetTop > kl.clientHeight) kl.scrollTop = r2.offsetTop - kl.clientHeight / 2; }
      if(actM) document.querySelector(`.dkg [data-act="bt-pt"][data-m="${CSS.escape(actM)}"]`)?.focus({preventScroll: true});
      if(r === 'lvl') initLvl();
      if(focus){ const el = document.querySelector(`[data-in="${focus}"]`); if(el){ el.focus(); el.setSelectionRange(pos, pos); } }
    }while(st.again);
  })();
  RENDERING = st;
  try{ await st.p; } finally { RENDERING = null; }
}
function renderStatus(){
  const m = D.meta, L = D.local;
  let crawl = '';
  if(L?.crawl?.running){
    const c = L.crawl, pct = c.total ? c.done / c.total * 100 : 0;
    crawl = `<span>수집 중 <b>${nf(c.done)}/${nf(c.total)}</b><i class="prog"><b style="width:${pct.toFixed(1)}%"></b></i></span>`;
  }
  $('#status').innerHTML = `<span class="s-sys">시스템 <b>정상</b><span class="blink">_</span></span>`
    + `<span>데이터 기준일 <b>${esc(m?.date || '----')}</b></span>`
    + `<span>전체 캐릭터 <b>${m ? nf(m.worlds.reduce((a, w) => a + w.count, 0)) + '명' : '--'}</b></span>`
    + `<span>추적 <b>${ST.tracked.length}명</b></span>`
    + crawl
    + `<span class="s-auto">자동 수집 <b>매일 ${pad2(AUTO_HOUR)}:${D.local ? '00' : '05'} · 05:00</b></span>`
    + `<span class="s-ver">${D.local ? '내 PC' : '웹'} · 버전 <b>${VERSION}</b></span>`;
}
function renderTicker(){
  if(!$('#ticker')) return;
  const items = CARDS.filter(c => c.r).map(c => {
    const d = c.prev && c.last ? c.last.bp - c.prev.bp : 0;
    return `<span class="tk"><span class="n">${esc(c.t.n)}</span>${esc(wName(c.t.w))}<b>${nf(c.r[C.bp])}</b>${d ? `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d).toLocaleString('ko-KR')}</span>` : ''}${esc(mname(mcode(c.r[C.mc])))} ${nf(c.r[C.ml])}</span>`;
  });
  const seq = items.length ? items.join('') : '<span class="tk">캐릭터를 추가하면 이곳에 전투력이 흐릅니다</span><span class="tk">랭킹 · TOP 20 · 통계 · 경험치 계산기는 위 메뉴에서</span>';
  let rep = seq; while(rep.length < 4000) rep += seq;
  $('#ticker').innerHTML = rep + rep;
}

/* ============================================================ 갱신하기 */
async function localApi(path, body){
  const opt = body === undefined ? {} : {method:'POST', headers:{'Content-Type':'application/json', 'X-L9':'1'}, body: JSON.stringify(body)};
  const r = await fetch(path, opt); let j = {}; try{ j = await r.json(); }catch(e){}
  if(!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
}
const busyUI = () => !!(document.querySelector('dialog[open]') || document.querySelector('.m.editing') || ['INPUT', 'SELECT'].includes(document.activeElement?.tagName));
let POLLT = null, WASRUN = false;
async function pollLocal(){
  clearTimeout(POLLT);
  try{ D.local = await localApi('api/local'); }catch(e){ POLLT = setTimeout(pollLocal, 8000); return; }
  renderStatus();
  const btn = $('#btnRefresh'), c = D.local.crawl || {};
  if(c.running){
    if(!btn.disabled) btn.innerHTML = '<span class="spin"></span>수집 중';
    const wd = c.worlds_done || 0;
    if(!WASRUN || wd !== D.lastWd){
      D.lastWd = wd; await loadMeta();
      if(!busyUI()) render();
    } else if(['rank', 'top', 'stats'].includes(route()) && !readyWorlds().length && !busyUI()) render();
  } else if(!WASRUN && D.ready){
    // 수집 중이 아닐 때도 데이터 파일이 바뀌었는지 확인 (data 폴더를 붙여넣은 경우 바로 반영)
    const old = D.meta?.generated; await loadMeta();
    if(D.meta?.generated !== old){ toast(`새 데이터를 불러왔습니다 (기준일 ${D.meta?.date || '-'})`); if(!busyUI()) render(); }
  }
  if(!c.running && WASRUN){
    if(!btn.disabled) btn.textContent = '갱신하기';
    const old = D.meta?.generated; await loadMeta();
    if(D.meta?.generated !== old) toast(`새 데이터를 불러왔습니다 (기준일 ${D.meta.date})`);
    else if(c.msg) toast(c.msg);
    if(!busyUI()) render();
  }
  WASRUN = !!c.running;
  POLLT = setTimeout(pollLocal, c.running ? 2500 : 6000);
}
async function doRefresh(btn){
  if(D.local){
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>조회 중';
    try{
      const r = await localApi('api/refresh', {chars: ST.tracked.map(t => [t.w, t.n])});
      await loadQuick(); await loadMeta(); await render();
      showLines('갱신 결과', [...(r.lines || []).map(l => '추적 캐릭터 · ' + l), r.message || ''].filter(Boolean));
      if(r.state === 'started' || r.state === 'running') pollLocal();
    }catch(e){ toast('갱신 실패: ' + e.message); }
    finally{ btn.disabled = false; if(!D.local?.crawl?.running) btn.textContent = '갱신하기'; }
    return;
  }
  const old = D.meta?.generated;
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>갱신 중';
  try{ await loadMeta(); }finally{ btn.disabled = false; btn.textContent = '갱신하기'; }
  if(!D.meta) toast('아직 수집된 데이터가 없습니다');
  else if(D.meta.generated !== old) toast(`새 데이터를 불러왔습니다 (기준일 ${D.meta.date})`);
  else if(!D.local) toast(`최신 데이터입니다 (기준일 ${D.meta.date}) — 매일 12시쯤 자동으로 새로 수집합니다`);
  await render();
}

/* ============================================================ 대화상자 */
async function addWorlds(){
  if(D.local){
    try{ D.wlist = (await localApi('api/worlds')).worlds; return D.wlist; }catch(e){}
  }
  return (D.meta?.worlds || []).map(w => [w.code, w.name]);
}
let SMODE = 'char';
// 검색 결과 (모든 월드에서 한 번에 찾고, 월드 · 서버로 좁힘)
const SR = {q: '', hits: [], w: 0, s: 0, lim: 100, tok: 0};
async function setSearchMode(m){
  SMODE = m; SR.tok++;
  $('#sTab').querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === m));
  $('#sLabel').textContent = m === 'guild' ? '길드명' : m === 'old' ? '변경 전 닉네임' : '캐릭터 명';
  $('#addName').placeholder = m === 'guild' ? '예: 별빛' : m === 'old' ? '예전에 쓰던 닉네임' : '예: 스타일러';
  $('#sHint').innerHTML = NB(m === 'old'
    ? '예전 닉네임으로 지금 캐릭터를 찾습니다 (최근 60일 닉네임 변경 · 월드 이전 기록). 예전 이름별로 한 줄씩 묶어 보여 주고, 확실하지 않으면 후보를 일치도 순으로 보여 줍니다. 이름을 누르면 그 캐릭터가 [캐릭터]에 표시됩니다. 전체 목록은 메뉴 [닉네임 이력].'
    : m === 'guild'
    ? '모든 월드에서 한 번에 찾습니다. 길드명을 입력하고 [찾기] → 월드 · 서버로 좁힌 뒤 길드를 누르면 [길드]에 정보가 표시됩니다.<br>' + critText() + '입니다.'
    : '모든 월드에서 한 번에 찾습니다. 캐릭터 명 일부만 입력하고 [찾기] → 월드 · 서버로 좁힌 뒤 캐릭터를 누르면 [캐릭터]에 표시됩니다.<br>' + critText().replace(' 기준', '') + ' 캐릭터만 검색됩니다.');
  SR.q = ''; SR.hits = []; SR.w = 0; SR.s = 0; SR.lim = 100;
  $('#sFil').hidden = true; $('#sFil').innerHTML = '';
  $('#cands').innerHTML = m === 'guild' && !readyWorlds().length ? '<span style="color:var(--dim);font-size:12px">길드 검색은 전체 수집 데이터가 있어야 합니다 — 첫 수집이 끝나면 쓸 수 있습니다.</span>' : '';
  if($('#addName').value.trim()) await findNames();
  $('#addName').focus();
}
async function openAdd(mode){
  if((mode || 'char') === 'char'){
    const ws = await addWorlds();
    if(!ws.length && !readyWorlds().length){ toast(D.local ? '게임 사이트에 연결할 수 없습니다 — 인터넷 연결을 확인하세요' : '아직 수집된 데이터가 없어 찾을 수 없습니다'); return; }
  }
  $('#addName').value = '';
  await setSearchMode(mode || 'char');
  $('#dlgAdd').showModal(); $('#addName').focus();
}
const SEMPTY = t => `<span style="color:var(--dim);font-size:12px">${t}</span>`;
async function findNames(){
  const q = $('#addName').value.trim(); if(!q) return;
  const tok = ++SR.tok, mode = SMODE;   // 늦게 온 이전 검색 결과가 새 결과를 덮지 않도록
  SR.q = q; SR.w = 0; SR.s = 0; SR.lim = SMODE === 'old' ? 15 : 100; SR.hits = [];
  $('#sFil').hidden = true;
  $('#cands').innerHTML = '<span class="spin"></span>찾는 중';
  try{
    if(SMODE === 'old'){
      const ri = await rnIndex();
      if(tok !== SR.tok || mode !== SMODE) return;
      SR.hits = (ri?.groups || []).filter(g => g.fn.includes(q)).sort(gSort(q)).map(g => ({w: g.fw, s: g.fs, g}));
    } else if(SMODE === 'guild'){
      const gh = (await findGuilds(q)).map(g => ({w: g.w, s: g.s, g}));
      if(tok !== SR.tok || mode !== SMODE) return;
      SR.hits = gh;
    } else {
      // 1) 수집 데이터 (준비된 모든 월드)
      const hits = [];
      for(const j of await allWorlds()) for(const r of j.rows) if(r[C.n].includes(q)) hits.push({w: r[C.w], s: r[C.s], n: r[C.n], r});
      hits.sort((a, b) => (b.r[C.bp] || 0) - (a.r[C.bp] || 0));
      // 2) 내 PC
      if(D.local){
        // 수집 기준 밖 캐릭터도 찾도록 모든 월드를 사이트에서 이름만 실시간 조회해 수집 데이터에 없는 이름을 덧붙임
        const have = new Set(hits.map(x => key(x.w, x.n)));
        const rest = (await addWorlds()).map(w => Number(w[0]));
        const got = await Promise.all(rest.map(wc => localApi('api/names?world=' + wc + '&q=' + encodeURIComponent(q)).then(r => [wc, r.names || []]).catch(() => [wc, null])));
        if(!hits.length && got.length && got.every(([, l]) => l === null)) throw new Error('게임 사이트에 연결할 수 없습니다');
        for(const [wc, l] of got) for(const n of l || []) if(!have.has(key(wc, n))) hits.push({w: wc, s: 0, n, r: null});
      }
      if(tok !== SR.tok || mode !== SMODE) return;
      SR.hits = hits;
    }
    drawCands();
  }catch(e){ if(tok === SR.tok) $('#cands').textContent = '오류: ' + e.message; }
}
function drawCands(){
  const all = SR.hits, guild = SMODE === 'guild';
  if(!all.length){
    $('#sFil').hidden = true;
    $('#cands').innerHTML = SEMPTY(guild ? '찾는 길드가 없습니다 — 길드원이 모두 수집 기준 밖이면 검색되지 않습니다.' : SMODE === 'old' ? '이 닉네임에서 바뀐 기록이 없습니다 (최근 60일). 지금도 그 이름을 쓰면 [캐릭터] 탭에서 찾으세요.' : '후보 없음 — 수집 기준 밖이면 검색되지 않습니다.');
    return;
  }
  // 월드별 · 서버별 개수
  const wc = new Map(); for(const x of all) wc.set(x.w, (wc.get(x.w) || 0) + 1);
  if(SR.w && !wc.has(SR.w)){ SR.w = 0; SR.s = 0; }
  const inW = all.filter(x => !SR.w || x.w === SR.w);
  const sc = new Map(); if(SR.w) for(const x of inW) if(x.s) sc.set(x.s, (sc.get(x.s) || 0) + 1);
  if(SR.s && !sc.has(SR.s)) SR.s = 0;
  const view = inW.filter(x => !SR.s || x.s === SR.s);
  const order = [...wc.keys()].sort((a, b) => wc.get(b) - wc.get(a) || a - b);
  const chip = (attr, v, cur, label, n) => `<button type="button" class="chip ${v === cur ? 'on' : ''}" ${attr}="${v}">${esc(label)} <small>${nf(n)}</small></button>`;
  $('#sFil').innerHTML = NB(`<div class="sfr"><span class="lbl">월드</span><div class="chips">${chip('data-sw', 0, SR.w, '전체', all.length)}${order.map(w => chip('data-sw', w, SR.w, wName(w), wc.get(w))).join('')}</div></div>`
    + (SR.w && sc.size ? `<div class="sfr"><span class="lbl">서버</span><div class="chips">${chip('data-ss', 0, SR.s, '전체', inW.length)}${[...sc.keys()].sort((a, b) => a - b).map(s => chip('data-ss', s, SR.s, serverLabel(s), sc.get(s))).join('')}</div></div>` : ''));
  $('#sFil').hidden = false;
  const gn = ST.gnote || {};
  const item = SMODE === 'old'
    ? x => gCard(x.g, SR.q, {open: NMOPEN.has(x.g.k)})
    : guild
    ? x => { const g = x.g, nc = (gn[g.k] || []).length; return `<button type="button" data-g="${esc(g.k)}"><b>${esc(g.g)}</b> <small style="color:var(--dim)">${esc(gLabel(g))} · ${nf(g.rows.length)}명 · 평균 ${krShort(g.avg)}</small>${nc ? `<span class="cfb c3">코멘트 ${nc}</span>` : ''}</button>`; }
    : x => `<button type="button" data-w="${Number(x.w)}" data-n="${esc(x.n)}">${esc(x.n)} <small style="color:var(--dim)">${esc(wName(x.w))}${x.r ? ` ${serverLabel(x.r[C.s])} · ${esc(x.r[C.g] || '길드 없음')} · ${krShort(x.r[C.bp])}` : ' · 수집 데이터에 없음 (누르면 사이트에서 조회)'}</small></button>`;
  $('#cands').innerHTML = NB((SMODE === 'old' ? `<div class="glist sg">${view.slice(0, SR.lim).map(item).join('')}</div>` : view.slice(0, SR.lim).map(item).join(''))
    + (view.length > SR.lim ? `<button type="button" class="smore" data-more="1">더 보기 (${nf(view.length - SR.lim)}${guild ? '개' : '명'} 남음)</button>` : ''));
}
function cardOf(k){ return CARDS.find(c => c.k === k); }
function openMastery(k){
  const c = cardOf(k); if(!c) return;
  $('#dlgM').dataset.k = k;
  $('#mTitle').innerHTML = '마스터리 입력 <small>' + esc(c.t.n) + '</small>';
  $('#mDate').value = todayKST();
  $('#mForm').innerHTML = masteryList().map(([code, name]) => { const m = c.ms[code];
    return `<div class="f"><label>${esc(name)}</label><input data-code="${esc(code)}" inputmode="numeric" value="${m ? esc(m.level) : ''}"><small>${m ? esc(m.date + ' ' + m.source) : '미입력'}</small></div>`; }).join('');
  $('#mInteg').value = c.integ ? c.integ.l : '';
  $('#mPct').value = c.integ && c.integ.p != null ? c.integ.p : '';
  $('#dlgM').showModal();
}
function openEdit(k){
  const c = cardOf(k); if(!c) return;
  $('#dlgE').dataset.k = k;
  $('#eWorld').innerHTML = (D.meta?.worlds || [{code: c.t.w, name: wName(c.t.w)}]).map(w => `<option value="${esc(w.code)}" ${w.code === c.t.w ? 'selected' : ''}>${esc(w.name)}</option>`).join('');
  $('#eName').value = c.t.n;
  $('#dlgE').showModal();
}

/* 백업 · 엑셀 */
function download(name, text, type){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
async function exportCsv(){
  if(!ST.tracked.length){ toast('추적 중인 캐릭터가 없습니다'); return; }
  const CARDS = await buildCards();
  const q = v => { if(typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) v = "'" + v; v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [['기준일', '월드', '닉네임', '직업', '전투력', '업적점수', '대표 마스터리', '마스터리 레벨', '마스터리 랭크', '전문화'].join(',')];
  for(const c of CARDS){ const job = c.r ? jobName(c.r[C.j]) : (c.h ? jobName(c.h.j) : '');
    for(const s of c.series) lines.push([s.d, wName(c.t.w), c.t.n, job, s.bp, s.ach, mname(s.mc), s.ml, s.mr, s.sp].map(q).join(',')); }
  lines.push('', ['닉네임', '무기', '레벨', '확인일', '출처'].join(','));
  for(const c of CARDS) for(const [code, m] of Object.entries(c.ms)) lines.push([c.t.n, mname(code), m.level, m.date, m.source].map(q).join(','));
  lines.push('', ['닉네임', '통합 레벨', '%', '입력일'].join(','));
  for(const c of CARDS) for(const it of c.integs) lines.push([c.t.n, it.l, it.p, it.d].map(q).join(','));
  download(`로드나인_추적기록_${todayKST()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}

/* ============================================================ 배경음악 (열면 자동 재생) */
// 음악 버튼 아이콘: 글자 기호(⏸ ⏭)는 아이폰에서 이모티콘으로 바뀌어 그림으로 그림
const ICO = {play: `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>`, pause: `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>`, up: `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10.5l5-5 5 5z" fill="currentColor"/></svg>`, down: `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5.5l5 5 5-5z" fill="currentColor"/></svg>`};
const BG = {player:null, ready:false, playing:false, shuffle:false, list:DEFAULT_PLAYLIST, vol:40, mini:true, auto:true, muted:false, apiFailed:false};
function parseList(s){ s = (s || '').trim(); const m = s.match(/[?&]list=([A-Za-z0-9_-]+)/); if(m) return m[1]; return /^[A-Za-z0-9_-]{10,}$/.test(s) ? s : null; }
function bgmUI(){
  const box = $('#bgm');
  box.classList.toggle('playing', BG.playing); box.classList.toggle('mini', BG.mini); box.classList.toggle('muted', BG.muted && BG.playing);
  $('#bgmPlay').innerHTML = $('#bgmPlay2').innerHTML = BG.playing ? ICO.pause : ICO.play;
  $('#bgmFold').innerHTML = BG.mini ? ICO.up : ICO.down;
  $('#bgmShuf').classList.toggle('on', BG.shuffle);
  $('#bgmAuto').classList.toggle('on', BG.auto);
  const w = $('#wgBgm'); if(w){ w.textContent = wgBgmLabel(); w.classList.toggle('on', !!(BG.playing && !BG.muted)); }
}
function bgmTitle(){
  let t = ''; try{ t = BG.player.getVideoData().title || ''; }catch(e){}
  $('#bgmSong').innerHTML = `<span>${esc(t || (BG.playing ? '재생 중' : '재생 버튼을 눌러 시작하세요'))}${BG.muted && BG.playing ? ' (소리 꺼짐)' : ''}</span>`;
}
function bgmCreate(){
  if(!window.YT || !YT.Player) return;
  if(BG.player){ try{ BG.player.destroy(); }catch(e){} $('.ytbox').innerHTML = '<div id="ytp"></div>'; }
  BG.ready = false;
  BG.player = new YT.Player('ytp', {
    width:'100%', height:'100%',
    playerVars:{listType:'playlist', list:BG.list, rel:0, playsinline:1, modestbranding:1, origin:location.origin},
    events:{
      onReady:() => { BG.ready = true; BG.player.setVolume(BG.vol); if(BG.shuffle) BG.player.setShuffle(true); $('#bgmMsg').textContent = ''; bgmTitle();
        if(BG.autoplay || BG.auto){ BG.autoplay = false; bgmAutoplay(); } },
      onStateChange:e => { BG.playing = e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.BUFFERING; bgmUI(); bgmTitle(); },
      onError:e => { $('#bgmMsg').textContent = '재생할 수 없는 곡이라 다음 곡으로 넘어갑니다 (오류 ' + e.data + ')'; try{ BG.player.nextVideo(); }catch(_){} }
    }
  });
}
function bgmAutoplay(){
  // 소리 있는 자동 재생이 막히면 소리를 끈 채 재생하고, 화면을 처음 누를 때 소리를 켬
  try{ BG.player.unMute(); BG.player.playVideo(); }catch(e){ return; }
  setTimeout(() => {
    if(!BG.ready) return;
    const s = BG.player.getPlayerState();
    if(s !== 1 && s !== 3){ BG.player.mute(); BG.muted = true; BG.player.playVideo(); bgmUI(); setTimeout(bgmTitle, 800); }
  }, 1600);
}
function bgmUnlock(){
  if(!BG.muted || !BG.ready) return;
  try{ BG.player.unMute(); BG.player.setVolume(BG.vol); if(!BG.playing) BG.player.playVideo(); }catch(e){}
  BG.muted = false; bgmUI(); bgmTitle();
}
window.onYouTubeIframeAPIReady = bgmCreate;
function bgmInit(){
  BG.list = lsGet('l9bgmList', DEFAULT_PLAYLIST); if(!/^[A-Za-z0-9_-]{10,80}$/.test(BG.list)) BG.list = DEFAULT_PLAYLIST;
  BG.vol = Number(lsGet('l9bgmVol', 40)); if(!Number.isFinite(BG.vol)) BG.vol = 40; BG.vol = Math.min(100, Math.max(0, BG.vol)); BG.mini = lsGet('l9bgmMini', '1') === '1';
  BG.shuffle = lsGet('l9bgmShuf', '0') === '1'; BG.auto = lsGet('l9bgmAuto', '1') === '1';
  $('#bgmVol').value = BG.vol; $('#bgmList').value = 'https://www.youtube.com/playlist?list=' + BG.list;
  bgmUI();
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
  s.onerror = () => { BG.apiFailed = true; $('#bgmMsg').textContent = '유튜브에 연결할 수 없습니다. 인터넷 연결을 확인하세요.'; $('#bgmSong').innerHTML = '<span>연결 안 됨</span>'; };
  document.head.appendChild(s);
}
function bgmToggle(){
  if(BG.apiFailed){ BG.mini = false; bgmUI(); toast('유튜브에 연결할 수 없습니다'); return; }
  if(!BG.ready){ BG.autoplay = true; toast('플레이어를 불러오는 중입니다'); return; }
  if(BG.muted){ bgmUnlock(); return; }
  if(BG.playing) BG.player.pauseVideo(); else BG.player.playVideo();
}
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, e => { if(!e.target.closest?.('[data-act="bgm-play"]')) bgmUnlock(); }, true));
$('#bgmVol').addEventListener('input', e => { BG.vol = Number(e.target.value); lsSet('l9bgmVol', BG.vol); if(BG.ready) BG.player.setVolume(BG.vol); });
$('#bgmList').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); document.querySelector('[data-act="bgm-load"]').click(); } });

/* ============================================================ 색상 */
function setPhos(p){
  const f = PHOS.find(x => x[0] === p) || PHOS[0];
  document.documentElement.dataset.phos = f[0];
  $('#btnPhos').textContent = '색상 · ' + f[1];
  $('#palbox').innerHTML = PHOS.map(([k, l, c]) => `<button class="sw ${k === f[0] ? 'on' : ''}" data-act="phos" data-v="${k}"><i style="background:${c};color:${c}"></i>${l}</button>`).join('');
  lsSet('l9phos', f[0]);
}

/* ============================================================ 이벤트 */
/* v1.9.30 초기화 · 조건 지우기 버튼: 잘못 누르지 않게 확인 창 (이미 자체 확인이 있는 보스 타이머 초기화 · 경험치 초기화 등은 그대로) */
const RESET_ASK = {
  'my-reset': '캐릭터 화면을 초기화할까요?\n\n표시 중인 캐릭터와 최근 본 캐릭터 목록이 지워집니다.\n(추적 · 메모 기록은 그대로입니다)',
  'g-reset': '길드 검색을 초기화할까요?\n검색어와 고른 길드가 지워집니다.',
  'cg-reset': '필터를 초기화할까요?\n모든 소메뉴의 필터가 처음 상태로 돌아갑니다.',
  'tr-freset': '추적 목록 필터를 초기화할까요?\n검색어 · 길드 · 서버 조건이 지워집니다.',
  'nm-reset': '닉네임 이력 검색 조건을 모두 지울까요?',
  'dr-reset': '드랍율 검색 조건을 모두 지울까요?',
  'ab-reset': '검색 조건을 모두 지울까요?',
  'bt-freset': '보스 목록 조건(상태 · 종류 · 레벨 · 즐겨찾기 · 검색어)을 모두 지울까요?',
  'lv-wclear': '통합레벨 계산기의 입력 칸을 모두 비울까요?'
};
document.addEventListener('click', async ev => {
  if(!ev.target.closest('#pal')) $('#pal').classList.remove('open');
  const b = ev.target.closest('[data-act]'); if(!b) return;
  const act = b.dataset.act, k = b.dataset.k;
  if(RESET_ASK[act] && !b.disabled && !confirm(RESET_ASK[act])) return;   // v1.9.30 초기화 · 지우기 버튼은 한 번 더 확인
  try{
    if(act === 'refresh') await doRefresh(b);
    else if(act === 'add') await openAdd(route() === 'guild' ? 'guild' : 'char');
    else if(act === 'export') await exportCsv();
    else if(act === 'pal') $('#pal').classList.toggle('open');
    else if(act === 'phos'){ setPhos(b.dataset.v); $('#pal').classList.remove('open'); }
    else if(act === 'quick1'){
      const c = cardOf(k); if(!c) return;
      b.disabled = true; b.innerHTML = '<span class="spin"></span>조회 중';
      const r = await quickRun([[c.t.w, c.t.n]]);
      if(r) showLines('조회 결과', r.lines);
    }
    else if(act === 'mastery') openMastery(k);
    else if(act === 'medit') startMEdit(b);
    else if(act === 'edit') openEdit(k);
    else if(act === 'rankof'){
      const c = cardOf(k); if(c?.r){ SC.scope = 'server'; SC.w = c.t.w; SC.s = c.r[C.s]; saveSC(); RK.q = ''; RK.page = 0; }
      location.hash = '#rank';
      if(c?.r){ await render(); const list = await sorted(RK.by, RK.job); const i = list.indexOf(c.r); if(i >= 0){ RK.page = Math.floor(i / PAGE); await render(); document.getElementById('rk-' + i)?.scrollIntoView({block:'center'}); } }
    }
    else if(act === 'del'){
      const c = cardOf(k);
      if(c && confirm(`${c.t.n} 추적을 해제할까요? (직접 입력한 마스터리 기록은 남습니다)`)){
        memoMoveOut(ST.tracked.find(t => key(t.w, t.n) === k));
        ST.tracked = ST.tracked.filter(t => key(t.w, t.n) !== k); saveStore(); await render(); toast('추적을 해제했습니다 (메모는 남습니다)');
      }
    }
    else if(act === 'memo-save'){ memoSaveFrom(b); }
    else if(act === 'ovk'){ OVK = b.dataset.v; render(); }
    else if(act === 'backup') download(`로드나인_추적기_백업_${todayKST()}.json`, JSON.stringify(ST, null, 1), 'application/json');
    else if(act === 'restore') $('#fileBackup').click();
    // 범위 · 랭킹
    else if(act === 'sc-scope'){ SC.scope = b.dataset.v; saveSC(); RK.page = 0; render(); }
    else if(act === 'rk-by'){ RK.by = b.dataset.v; RK.page = 0; lsSet('l9rank', JSON.stringify({by: RK.by})); render(); }
    else if(act === 'top-tab'){ TOPTAB = b.dataset.v; lsSet('l9toptab', TOPTAB); await render(); }
    else if(act === 'my-reset'){ ST.cur = null; ST.recent = []; saveSession(); await render(); window.scrollTo({top: 0}); toast('캐릭터 화면을 초기화했습니다 (추적 · 메모는 그대로)'); }
    else if(act === 'cg-wb' || act === 'cg-sb'){ const v = Number(b.dataset.v); if(act === 'cg-wb'){ CG.w = v; CG.s = 0; } else CG.s = v; CG.page = 0; CG.mv = 24; CG.asm = 24; CG.ldm = 24; CG.gom = 50; saveCG(); await render(); }
    else if(act === 'cg-per'){ CG.per = Number(b.dataset.v); CG.page = 0; CG.mv = 24; CG.asm = 24; CG.ldm = 24; CG.gom = 50; saveCG(); await render(); }
    else if(act === 'cg-sorth'){ if(CG.sort === b.dataset.v) CG.dir = -(CG.dir || -1); else { CG.sort = b.dataset.v; CG.dir = CGDIR0[CG.sort] || -1; } CG.page = 0; saveCG(); await render(); }
    else if(act === 'cg-dir'){ CG.dir = -(CG.dir || -1); CG.page = 0; saveCG(); await render(); }
    else if(act === 'cg-cf'){ CG.cf = Number(b.dataset.v); CG.page = 0; saveCG(); await render(); }
    else if(act === 'cg-kind'){ CG.kind = Number(b.dataset.v); CG.page = 0; saveCG(); await render(); }
    else if(act === 'cg-page'){ CG.page = Math.max(0, Number(b.dataset.p)); await render(); document.getElementById('cglist')?.scrollIntoView({block: 'start'}); }
    else if(act === 'cg-more'){ CG.mv += 24; await render(); }
    else if(act === 'cg-ld'){ CG.ld = b.dataset.v; CG.ldm = 24; saveCG(); await render(); }
    else if(act === 'cg-ldmore'){ CG.ldm += 24; await render(); }
    else if(act === 'cg-gomore'){ CG.gom += 50; await render(); }
    else if(act === 'cg-asmore'){ CG.asm += 24; await render(); }
    else if(act === 'cg-tab'){ setCgTab(b.dataset.v); CG.page = 0; await render(); }
    else if(act === 'cg-reset'){ cgResetFilters(); await render(); }
    else if(act === 'cg-lcf'){ CG.lcf = Number(b.dataset.v); CG.ldm = 24; saveCG(); await render(); }
    else if(act === 'cg-mcf'){ CG.mcf = Number(b.dataset.v); CG.mv = 24; saveCG(); await render(); }
    else if(act === 'cg-mk'){ CG.mk = Number(b.dataset.v); CG.mv = 24; saveCG(); await render(); }
    else if(act === 'cg-msort'){ CG.msort = b.dataset.v; CG.mv = 24; saveCG(); await render(); }
    else if(act === 'nm-by'){ NM.by = b.dataset.v; NM.more = 100; saveNM(); await render(); }
    else if(act === 'nm-lv'){ NM.lv = Number(b.dataset.v); NM.more = 100; saveNM(); await render(); }
    else if(act === 'nm-reset'){ Object.assign(NM, {q: '', by: '', w: 0, s: 0, lv: -1, more: 100}); saveNM(); await render(); }
    else if(act === 'nm-more'){ NM.more += 200; await render(); }
    else if(act === 'dr-by'){ DR.by = b.dataset.v; DR.more = 60; DR.item = -1; saveDR(); await render(); }
    else if(act === 'dr-g'){ const s = new Set(DR.gs.split(',').filter(Boolean)); s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); DR.gs = [...s].sort().join(','); DR.more = 60; DR.item = -1; saveDR(); await render(); }
    else if(act === 'dr-reset'){ Object.assign(DR, {q: '', by: '', map: -1, tier: -1, gs: '', sk: '', item: -1, more: 60}); saveDR(); await render(); }
    else if(act === 'dr-sk'){ DR.sk = b.dataset.v; if(DR.sk === 'box'){ DR.map = -1; DR.tier = -1; } DR.more = 60; DR.item = -1; saveDR(); await render(); }
    else if(act === 'dr-item'){ DR.item = Number(b.dataset.v); DR.dmore = 40; saveDR(); await render(); window.scrollTo({top: ($('#main').offsetTop || 0) - 10}); }
    else if(act.startsWith('bt-') || act.startsWith('wg-') || act.startsWith('push-')) await btAct(act, b);
    else if(act === 'dr-close'){ BTS.li = -1; if(DR.tab === 'ab') DR.abi = -1; else DR.item = -1; saveDR(); await render(); }
    else if(act === 'dr-tab'){ DR.tab = b.dataset.v; DR.q = ''; saveDR(); await render(); }
    else if(act === 'ab-item'){ DR.abi = Number(b.dataset.v); DR.dmore = 40; saveDR(); await render(); window.scrollTo({top: ($('#main').offsetTop || 0) - 10}); }
    else if(act === 'ab-w'){ DR.abw = b.dataset.v; DR.abi = -1; saveDR(); await render(); }
    else if(act === 'ab-t'){ DR.abt = b.dataset.v; DR.abi = -1; saveDR(); await render(); }
    else if(act === 'ab-reset'){ Object.assign(DR, {q: '', abt: '', abw: '', abi: -1}); saveDR(); await render(); }
    else if(act === 'dr-eb'){ DR.eb = b.dataset.v; saveDR(); await render(); }
    else if(act === 'dr-view'){ DR.view = b.dataset.v; saveDR(); await render(); }
    else if(act === 'dr-more'){ DR.more += 60; await render(); }
    else if(act === 'dr-dmore'){ DR.dmore += 60; await render(); }
    else if(act === 'cg-gw'){ CG.gw = b.dataset.v; CG.gom = 50; saveCG(); await render(); }
    else if(act === 'cg-gsort'){ CG.gsort = b.dataset.v; CG.gom = 50; saveCG(); await render(); }
    else if(act === 'cg-ak'){ CG.ak = b.dataset.v; CG.asm = 24; saveCG(); await render(); }
    else if(act === 'rk-page'){ RK.page = Math.max(0, Number(b.dataset.p)); await render(); window.scrollTo({top: $('#main').offsetTop - 10}); }
    else if(act === 'rk-goto'){ const i = Number(b.dataset.i); RK.q = ''; RK.page = Math.floor(i / PAGE); await render(); document.getElementById('rk-' + i)?.scrollIntoView({block:'center'}); }
    else if(act === 'track'){ ev.stopPropagation(); track(b.dataset.w, b.dataset.n); }
    else if(act === 'nm-open'){ NMOPEN.add(b.dataset.k); await render(); }
    else if(act === 'char') charDialog(Number(b.dataset.w), b.dataset.n);
    else if(act === 'g-find'){ GS.q = ($('#gq')?.value || '').trim(); GS.sel = null; const hs = GS.q ? await findGuilds(GS.q) : []; if(hs.length === 1) GS.sel = hs[0].k; saveGS(); await render(); if(GS.sel) $('#gdetail')?.scrollIntoView({behavior:'smooth', block:'start'}); }
    else if(act === 'g-open'){ GS.sel = k; saveGS(); await render(); $('#gdetail')?.scrollIntoView({behavior:'smooth', block:'start'}); }
    else if(act === 'g-reset'){ GS.q = ''; GS.sel = null; saveGS(); await render(); $('#gq')?.focus(); }
    else if(act === 'g-per'){ GS.per = Number(b.dataset.v); saveGS(); render(); }
    else if(act === 'gc-add'){ if(addGComment(k)){ await render(); toast('코멘트를 추가했습니다'); } }
    else if(act === 'gc-del'){
      const l = ST.gnote?.[k] || [], c = l.find(x => x.id === b.dataset.id);
      if(c && confirm(`이 코멘트를 삭제할까요?\n\n${c.t.slice(0, 80)}`)){ ST.gnote[k] = l.filter(x => x !== c); if(!ST.gnote[k].length) delete ST.gnote[k]; saveStore(); await render(); toast('코멘트를 삭제했습니다'); }
    }
    else if(act === 'g-trackall'){
      const g = (await guildIndex()).get(k); if(!g) return;
      const add = g.rows.filter(r => !isTracked(r));
      if(!add.length){ toast('이미 모두 추적 중입니다'); return; }
      if(ST.tracked.length + add.length > LIM.tracked){ toast(`추적은 최대 ${LIM.tracked}명까지입니다 (지금 ${ST.tracked.length}명 · 추가하려는 ${add.length}명)`); return; }
      if(!confirm(`${g.g} (${gLabel(g)}) 길드원 ${add.length}명을 모두 추적할까요?`)) return;
      for(const r of add) ST.tracked.push({w: r[C.w], n: r[C.n], added: todayKST(), ev: []});
      saveStore(); if(D.local) localApi('api/tracked', {chars: ST.tracked.map(t => [t.w, t.n])}).catch(() => {});
      toast(`${add.length}명을 추적에 추가했습니다 — [추적]에서 관리합니다`); render();
    }
    else if(act === 'guildgo'){ ev.preventDefault(); if($('#dlgR').open) $('#dlgR').close(); GS.q = b.dataset.g; openGuild(gkey(b.dataset.w, b.dataset.s, b.dataset.g)); }
    else if(act === 'setcur'){ setCur(b.dataset.w, b.dataset.n); await render(); window.scrollTo({top: 0}); }
    else if(act === 'tr-chk'){ TRCHK.has(k) ? TRCHK.delete(k) : TRCHK.add(k); render(); }
    else if(act === 'mv-apply'){ if(!confirm(`${b.dataset.on} → ${b.dataset.n} (${wName(b.dataset.w)}) 로 바꿀까요?\n추적 · 메모 · 입력한 마스터리가 함께 옮겨집니다.`)) return; applyMove(b.dataset.ow, b.dataset.on, b.dataset.w, b.dataset.n); toast('바꿨습니다'); await render(); }
    else if(act === 'lv-apply1'){ if(LVMINE){ $('#lv-my').value = LVMINE; lvCalc(); $('#lv-my').scrollIntoView({behavior: 'smooth', block: 'center'}); } }
    else if(act === 'lv-apply2'){ if(LVEST){ $('#lv-op').value = LVEST.top[0]; lvCalc(); $('#lv-op').scrollIntoView({behavior: 'smooth', block: 'center'}); } }
    else if(act === 'lv-wclear'){ document.querySelectorAll('[data-lvw]').forEach(i => i.value = ''); lvMine(); }
    else if(act === 'tr-freset'){ Object.assign(TRF, {q: '', g: '', w: 0}); saveTRF(); render(); }
    else if(act === 'tr-chkall'){ const all = TRVIEW.keys.length ? TRVIEW.keys : ST.tracked.map(t => key(t.w, t.n)); if(all.every(x => TRCHK.has(x))) TRCHK.clear(); else all.forEach(x => TRCHK.add(x)); render(); }
    else if(act === 'tr-chknone'){ TRCHK.clear(); render(); }
    else if(act === 'tr-delsel' || act === 'tr-delall'){
      const keys = act === 'tr-delall' ? ST.tracked.map(t => key(t.w, t.n)) : [...TRCHK];
      if(!keys.length) return;
      if(!confirm(act === 'tr-delall' ? `추적 중인 ${keys.length}명을 모두 해제할까요?\n(직접 입력한 마스터리·통합 레벨 기록과 메모는 남습니다)` : `선택한 ${keys.length}명의 추적을 해제할까요?\n(직접 입력한 마스터리·통합 레벨 기록과 메모는 남습니다)`)) return;
      const ks = new Set(keys);
      for(const t of ST.tracked) if(ks.has(key(t.w, t.n))) memoMoveOut(t);
      ST.tracked = ST.tracked.filter(t => !ks.has(key(t.w, t.n))); TRCHK.clear(); saveStore();
      if(D.local) localApi('api/tracked', {chars: ST.tracked.map(t => [t.w, t.n])}).catch(() => {});
      await render(); toast(`${keys.length}명의 추적을 해제했습니다`);
    }
    else if(act === 'trsel'){ TRSEL = k; lsSet('l9trsel', k); setTrTab('detail'); await render(); document.querySelector('.trtabs')?.scrollIntoView({behavior:'smooth', block:'start'}); }
    else if(act === 'tr-tab'){ setTrTab(b.dataset.v); await render(); }
    else if(act === 'tr-page'){ TRF.page = Number(b.dataset.p); await render(); document.querySelector('.trtabs')?.scrollIntoView({block:'start'}); }
    else if(act === 'tr-step'){ TRSEL = b.dataset.k; lsSet('l9trsel', TRSEL); await render(); }
    else if(act === 'tr-gopen'){ TRF.g = b.dataset.g; TRF.q = ''; TRF.page = 0; saveTRF(); setTrTab('list'); await render(); }
    else if(act === 'tr-gsort'){ TRF.gsort = b.dataset.v; saveTRF(); await render(); }
    else if(act === 'gotrack'){ TRSEL = k; lsSet('l9trsel', k); setTrTab('detail'); location.hash = '#track'; await render(); }
    // 경험치
    else if(act === 'exp-file') $('#fileShot').click();
    else if(act === 'exp-save') expSave();
    else if(act === 'exp-cancel'){ EX.edit = null; render(); }
    else if(act === 'exp-edit'){ EX.edit = b.dataset.id; await render(); window.scrollTo({top: $('#main').offsetTop - 10}); $('#exGain')?.focus(); }
    else if(act === 'exp-del'){ if(confirm('이 기록을 삭제할까요?')){ ST.expr = expRecs().filter(r => r.id !== b.dataset.id); if(EX.edit === b.dataset.id) EX.edit = null; saveStore(); render(); } }
    else if(act === 'exp-clearall'){ if(confirm(`경험치 기록 ${expRecs().length}건을 모두 삭제할까요?`)){ ST.expr = []; EX.edit = null; EX.queue = []; saveStore(); render(); } }
    else if(act === 'exp-chart'){ EX.chart = b.dataset.v; render(); }
    else if(act === 'exp-reset'){
      if(confirm('경험치 계산기를 초기화할까요?\n입력 칸, 올린 캡처, 기록 ' + expRecs().length + '건이 모두 지워집니다.')){
        ST.expr = []; EX.edit = null; EX.queue = []; saveStore(); await render(); toast('초기화했습니다');
      }
    }
    // 음악
    else if(act === 'bgm-play') bgmToggle();
    else if(act === 'bgm-next'){ if(BG.ready) BG.player.nextVideo(); }
    else if(act === 'bgm-prev'){ if(BG.ready) BG.player.previousVideo(); }
    else if(act === 'bgm-fold'){ BG.mini = !BG.mini; lsSet('l9bgmMini', BG.mini ? '1' : '0'); bgmUI(); }
    else if(act === 'bgm-auto'){ BG.auto = !BG.auto; lsSet('l9bgmAuto', BG.auto ? '1' : '0'); bgmUI(); toast(BG.auto ? '열면 자동 재생: 켬' : '열면 자동 재생: 끔'); }
    else if(act === 'bgm-shuffle'){ BG.shuffle = !BG.shuffle; lsSet('l9bgmShuf', BG.shuffle ? '1' : '0'); if(BG.ready){ BG.player.setShuffle(BG.shuffle); if(BG.shuffle && BG.playing) BG.player.nextVideo(); } bgmUI(); toast(BG.shuffle ? '무작위 재생 켬' : '무작위 재생 끔'); }
    else if(act === 'bgm-load'){
      const l = parseList($('#bgmList').value); if(!l){ toast('재생목록 주소를 확인하세요 (list= 가 들어간 주소)'); return; }
      BG.list = l; lsSet('l9bgmList', l); BG.autoplay = true; bgmCreate(); toast('재생목록을 바꿨습니다');
    }
    else if(act === 'wgadd') wgAddDlg();   // v1.9.34 상단 [위젯]
    else if(act === 'lock'){ if(!confirm('이 기기에서 잠그고 입장 화면으로 이동합니다.\n(이 기기의 추적·메모 기록은 지우지 않습니다)')) return; sealForget(); location.replace('index.html'); }
    else if(act === 'quit'){
      if(confirm('프로그램을 종료할까요?')){
        try{ await localApi('api/quit', {}); }catch(e){}
        try{ if(BG.ready) BG.player.stopVideo(); }catch(e){}
        document.querySelector('.wrap').innerHTML = '<div class="closed"><div><h2 class="g">프로그램을 종료했습니다</h2><p style="color:var(--dim)">이 탭을 닫아도 됩니다.</p></div></div>';
        $('#bgm').remove();
      }
    }
  }catch(e){ toast(e.message || String(e)); }
});
document.addEventListener('change', e => {
  const t = e.target.dataset?.ch; if(!t) return;
  if(t === 'bt-vname'){ BCFG.vname = e.target.value || ''; BS.saveCfg(BCFG); try{ speechSynthesis.cancel(); }catch(x){} const b0 = BTD.boss.find(x => x.type === 'week') || BTD.boss[0]; btSpeak(btSpeakText(b0, Math.ceil((Date.now() + 10 * 60e3) / 60e3) * 60e3, 10)); return; }
  if(t === 'push-step'){ const v = Number(e.target.value); PUSH.steps = [30, 10, 5, 0].filter(n => n === v ? e.target.checked : PUSH.steps.includes(n)); pushSteps(); return; }
  if(t.startsWith('bt-')){ btChange(e); return; }
  if(t === 'sc-w'){ SC.w = Number(e.target.value); SC.s = 0; saveSC(); RK.page = 0; render(); }
  else if(t === 'sc-s'){ SC.s = Number(e.target.value); saveSC(); RK.page = 0; render(); }
  else if(t === 'rk-job'){ RK.job = e.target.value; RK.page = 0; render(); }
  else if(t === 'tr-g'){ TRF.g = e.target.value; TRF.page = 0; saveTRF(); render(); }
  else if(t === 'tr-pick'){ TRSEL = e.target.value; lsSet('l9trsel', TRSEL); render(); }
  else if(t === 'tr-w'){ TRF.w = Number(e.target.value); TRF.page = 0; saveTRF(); render(); }
  else if(t === 'tr-sort'){ TRF.sort = e.target.value; saveTRF(); render(); }
  else if(t === 'cg-w'){ CG.w = Number(e.target.value); CG.s = 0; CG.page = 0; CG.mv = 24; CG.asm = 24; CG.ldm = 24; CG.gom = 50; saveCG(); render(); }
  else if(t === 'nm-w'){ NM.w = Number(e.target.value); NM.s = 0; NM.more = 100; saveNM(); render(); }
  else if(t === 'nm-s'){ NM.s = Number(e.target.value); NM.more = 100; saveNM(); render(); }
  else if(t === 'dr-sort'){ DR.sort = e.target.value; DR.more = 60; saveDR(); render(); }
  else if(t === 'dr-map'){ DR.map = Number(e.target.value); DR.more = 60; DR.item = -1; saveDR(); render(); }
  else if(t === 'dr-tier'){ DR.tier = Number(e.target.value); DR.more = 60; DR.item = -1; saveDR(); render(); }
  else if(t === 'cg-sort'){ CG.sort = e.target.value; CG.dir = CGDIR0[CG.sort] || -1; CG.page = 0; saveCG(); render(); }
  else if(t === 'cg-s'){ CG.s = Number(e.target.value); CG.page = 0; CG.mv = 24; CG.asm = 24; CG.ldm = 24; CG.gom = 50; saveCG(); render(); }
});
let QT = null;
// 날짜 · 시각 칸: 글자 말고 칸 아무 데나 눌러도 고르기 창이 열리게 (v1.9.7)
document.addEventListener('click', e => {
  const el = e.target;
  if(el instanceof HTMLInputElement && /^(date|time|datetime-local|month)$/.test(el.type) && !el.disabled && !el.readOnly && typeof el.showPicker === 'function'){ try{ el.showPicker(); }catch(err){} }
});
// 일자별 기록 키보드: ↑↓/J K 처치 이동 · A 모두 참여 · L 지난번과 같게 · N 다음 미체크
document.addEventListener('keydown', e => {
  if(route() !== 'boss' || BTS.tab !== 'part' || BTS.pv === 'week' || e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target; if(tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) || document.querySelector('dialog[open]')) return;
  const cs = btDayCuts(); if(!cs.length) return; const i = Math.max(0, cs.findIndex(c => c.k === BTS.dk)), k = e.key.toLowerCase();
  const go = j => { if(cs[j]){ e.preventDefault(); BTS.dk = cs[j].k; render().then(btDayFocus); } };
  const click = sel => { const el = document.querySelector(sel); if(el && !el.disabled){ e.preventDefault(); el.click(); } };
  if(k === 'arrowdown' || k === 'j') go(i + 1); else if(k === 'arrowup' || k === 'k') go(i - 1);
  else if(k === 'a') click('.dkq [data-act="bt-kall"]'); else if(k === 'l') click('.dkq [data-act="bt-klast"]');
  else if(k === 'n'){ const ids = new Set(btMembers().map(m => m.id)), todo = cs.filter(c => !c.part.some(id => ids.has(id))); const nx = todo.find(c => c.t > cs[i].t) || todo[0]; if(nx) go(cs.indexOf(nx)); }
});
document.addEventListener('input', e => {
  if(e.target.dataset?.in === 'tr-gq'){ TRF.gq = e.target.value; clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'tr-q'){ TRF.q = e.target.value; TRF.page = 0; saveTRF(); clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'cg-q'){ CG.q = e.target.value; cgResetMore(); clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.id === 'gcmText') GCD[e.target.dataset.gk] = e.target.value;
  if(e.target.dataset?.in === 'nm-q'){ NM.q = e.target.value; NM.more = 100; saveNM(); clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'dr-q'){ DR.q = e.target.value; DR.more = 60; DR.item = -1; DR.abi = -1; saveDR(); clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'bt-logq'){ BTLOG.q = e.target.value; BTLOG.pg = 0; clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'bt-q'){ BTS.q = e.target.value; saveBTS(); clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'bt-comma'){ const el = e.target, raw = el.value.replace(/[^\d]/g, '').slice(0, 13), at = el.value.length - el.selectionStart; el.value = raw ? Number(raw).toLocaleString('ko-KR') : ''; const pos = Math.max(0, el.value.length - at); el.setSelectionRange(pos, pos); }
  if(e.target.dataset?.in === 'bt-slq') btSlSuggest(e.target.value);
  if(e.target.dataset?.in === 'bt-tx'){ const t = btParseTimeText(e.target.value, Date.now()), msg = $('#btTxM');
    if(!e.target.value.trim()){ msg.textContent = '글자로 쓰거나, 아래 날짜 · 시각 칸을 눌러 고르세요'; msg.className = 'sub'; }
    else if(t === null){ msg.textContent = '알아볼 수 없는 형식 — 예: 0049, 00:49, 어제 2350'; msg.className = 'sub bad'; }
    else { btDlgSetT(t); msg.textContent = '→ ' + BX.fmtAt(t); msg.className = 'sub ok'; } }
  if(e.target.dataset?.in === 'bt-gx'){ const g = btParseGenText(e.target.value, Date.now(), BDLG?.resp || 0), msg = $('#btGxM');
    if(!e.target.value.trim()){ msg.textContent = '날짜를 안 쓰면 오늘'; msg.className = 'sub'; }
    else if(g === null){ msg.textContent = '알아볼 수 없는 형식 — 예: 2130, 21:30, 내일 0130'; msg.className = 'sub bad'; }
    else { $('#btNd').value = BX.ymd(g); $('#btNt').value = BX.hmStr(g); btGenSet(g); msg.textContent = '젠 ' + BX.fmtAt(g); msg.className = 'sub ok'; } }
  if(e.target.dataset?.in === 'bt-dq'){ BTS.dq = e.target.value; clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'bt-xq'){ BTS.xq = e.target.value; clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'bt-pq'){ BTS.pq = e.target.value; clearTimeout(QT); QT = setTimeout(render, 250); }
  if(e.target.dataset?.in === 'bt-sq'){ BTS.sq = e.target.value; clearTimeout(QT); QT = setTimeout(render, 250); }
  // v1.9.52 폰 한글 자판: Enter 가 keydown(229 · 조합 중)으로 와서 실행이 안 되고 줄바꿈만 들어가던 것 → 끝에 줄바꿈이 들어오면 실행
  if((e.target.id === 'btQ' || e.target.id === 'btQg') && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph' || (e.inputType === 'insertText' && e.data === '\n'))){
    const t = e.target, v = t.value;
    if(t.selectionStart === v.length && /\n$/.test(v) && v.trim()){ t.value = v.replace(/\n+$/, ''); if(t.id === 'btQ'){ BTS.qc = t.value; btQRun(); } else { BTS.qg = t.value; btQGRun(); } return; }
  }
  if(e.target.dataset?.in === 'bt-qc'){ BTS.qc = e.target.value; btQPreview(); }
  if(e.target.dataset?.in === 'bt-qg'){ BTS.qg = e.target.value; btQGPreview(); }
  if(e.target.dataset?.in === 'rk-q'){ RK.q = e.target.value; RK.page = 0; clearTimeout(QT); QT = setTimeout(render, 250); }
  const mk = e.target.dataset?.memo;
  if(mk){ const st = e.target.closest('.memo-in')?.querySelector('.memo-st'); if(st){ const dirty = e.target.value !== memoGet(mk); st.textContent = dirty ? '등록 안 됨' : (e.target.value ? '등록됨' : ''); st.classList.toggle('dirty', dirty); } }
});
let MT = null;
document.addEventListener('keydown', e => {
  const m = e.target.closest && e.target.closest('.m[data-act="medit"]');
  if(m && e.target === m && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); startMEdit(m); }
  if(e.key === 'Enter' && e.target.closest?.('.efields,.tsplit')){ e.preventDefault(); expSave(); }
  if(e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'gcmText'){ e.preventDefault(); document.querySelector('[data-act="gc-add"]')?.click(); }
  if(e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target.id === 'btQ'){ e.preventDefault(); btQRun(); }
  if(e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target.id === 'btQg'){ e.preventDefault(); btQGRun(); }
  if(e.key === 'Enter' && e.target.id === 'gq'){ e.preventDefault(); document.querySelector('[data-act="g-find"]')?.click(); }
});
window.addEventListener('hashchange', () => { window.scrollTo({top: 0}); render(); });
// 위로 가기 버튼: 화면을 내리면 나타나서 오른쪽에 따라다님
window.addEventListener('scroll', () => { $('#toTop').classList.toggle('on', window.scrollY > 300); }, {passive: true});
$('#toTop').addEventListener('click', () => window.scrollTo({top: 0, behavior: 'smooth'}));
// 경험치 캡처: 붙여넣기 · 끌어다 놓기
document.addEventListener('paste', e => {
  const files = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
  if(!files.length) return;
  e.preventDefault();
  if(route() === 'boss' || $('#dlgB')?.open) btShotIn(files, btPasteTarget());   // 보스 타이머: 증빙 사진 (v1.9.8)
  else addShots(files);
});
// 보스 타이머 증빙 사진: 사진 칸(.shg[data-drop])에 끌어다 놓기
const btDropAt = e => e.target.closest?.('[data-drop]');
document.addEventListener('dragover', e => { if(route() === 'exp'){ e.preventDefault(); $('#expDrop')?.classList.add('over'); } else { const z = btDropAt(e); if(z){ e.preventDefault(); z.classList.add('over'); } } });
document.addEventListener('dragleave', e => { if(!e.relatedTarget) $('#expDrop')?.classList.remove('over'); btDropAt(e)?.classList.remove('over'); });
document.addEventListener('drop', e => {
  const z = btDropAt(e); if(z){ e.preventDefault(); z.classList.remove('over'); btShotIn(e.dataTransfer.files, z.dataset.drop); return; }
  if(route() !== 'exp') return; e.preventDefault(); $('#expDrop')?.classList.remove('over'); addShots(e.dataTransfer.files); });
$('#fileShot').addEventListener('change', e => { addShots(e.target.files); e.target.value = ''; });
$('#fileBackup').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if(!f) return;
  try{
    const j = JSON.parse(await f.text());
    if(!j || j.v !== 1 || !Array.isArray(j.tracked)) throw new Error('백업 파일 형식이 아닙니다');
    if(!confirm(`백업을 불러오면 지금 기록(추적 ${ST.tracked.length}명)을 바꿉니다. 계속할까요?`)) return;
    const cl = cleanStore(j);
    ST = cl.st; migrateFav(); loadSession(); saveStore(); await render();
    toast(`백업을 불러왔습니다 (추적 ${ST.tracked.length}명)` + (cl.drop ? ` · 형식이 맞지 않는 항목 ${cl.drop}개는 버렸습니다` : ''));
  }catch(err){ toast('불러오기 실패: ' + err.message); }
});
// 대화상자 버튼
$('#btnFind').onclick = findNames;
$('#addName').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); findNames(); } });
$('#sTab').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if(b) setSearchMode(b.dataset.st); });
$('#sFil').addEventListener('click', e => {
  const b = e.target.closest('[data-sw],[data-ss]'); if(!b) return;
  if(b.dataset.sw !== undefined){ SR.w = Number(b.dataset.sw); SR.s = 0; } else SR.s = Number(b.dataset.ss);
  SR.lim = 100; drawCands(); $('#cands').scrollTop = 0; });
$('#cands').addEventListener('click', e => {
  if(e.target.closest('[data-more]')){ SR.lim += 100; drawCands(); return; }
  const ob = e.target.closest('[data-act="nm-open"]');
  if(ob){ e.stopPropagation(); NMOPEN.add(ob.dataset.k); drawCands(); return; }
  if(e.target.closest('[data-act]')) e.stopPropagation();   // 캐릭터 이름 링크: 아래에서 열고 문서 전체 처리기는 건너뜀
  const gb = e.target.closest('[data-g]');
  if(gb){ openGuild(gb.dataset.g); $('#dlgAdd').close(); return; }
  const b = e.target.closest('[data-n]'); if(!b) return;
  const w = Number(b.dataset.w), n = b.dataset.n;
  setCur(w, n); $('#dlgAdd').close();
  if(route() !== 'my') location.hash = '#my'; else { render(); window.scrollTo({top: 0}); }
  if(D.local) quickRun([[w, n]]); });
$('#btnMOk').onclick = async () => {
  const k = $('#dlgM').dataset.k, d = $('#mDate').value || todayKST();
  const c = cardOf(k); let n = 0;
  document.querySelectorAll('#mForm input').forEach(i => { const v = i.value.trim();
    if(/^\d+$/.test(v) && (!c.ms[i.dataset.code] || c.ms[i.dataset.code].level !== Number(v))){ (ST.mastery[k] ||= {})[i.dataset.code] = {l: Number(v), d}; n++; } });
  const il = $('#mInteg').value.trim(), ip = $('#mPct').value.trim();
  if(/^\d+$/.test(il)){
    const arr = (ST.integ[k] ||= []).filter(x => x.d !== d);
    arr.push({d, l: Number(il), p: ip === '' ? null : Number(ip)}); ST.integ[k] = arr; n++;
    // 마스터리 11종이 모두 있으면 추정 기준점으로 저장
    const lv = {}; for(const [code] of masteryList().slice(0, 11)) lv[code] = c.ms[code]?.level;
    document.querySelectorAll('#mForm input').forEach(i => { if(/^\d+$/.test(i.value.trim())) lv[i.dataset.code] = Number(i.value.trim()); });
    if(Object.values(lv).every(Boolean)){
      const sum = Object.values(lv).reduce((a, b) => a + b, 0), v = Number(il) + (ip === '' ? 0 : Number(ip) / 100);
      ST.calib = (ST.calib || []).filter(x => x.k !== k).concat([{k, sum, v}]);
    }
  }
  saveStore(); $('#dlgM').close(); await render(); toast(`저장했습니다 (${n}건)`);
};
$('#btnEOk').onclick = async () => {
  const k = $('#dlgE').dataset.k, t = ST.tracked.find(x => key(x.w, x.n) === k);
  const w = Number($('#eWorld').value), n = $('#eName').value.trim();
  if(!t || !n) return;
  const nk = key(w, n);
  if(nk !== k && ST.tracked.some(x => key(x.w, x.n) === nk)){ toast('이미 추적 중인 캐릭터입니다'); return; }
  const d = todayKST(); t.ev ||= [];
  if(w !== t.w) t.ev.push({d, kind: '월드 이전', before: wName(t.w), after: wName(w)});
  if(n !== t.n) t.ev.push({d, kind: '닉네임 변경', before: t.n, after: n});
  if(ST.mastery[k] && nk !== k){ ST.mastery[nk] = ST.mastery[k]; delete ST.mastery[k]; }
  if(ST.integ[k] && nk !== k){ ST.integ[nk] = ST.integ[k]; delete ST.integ[k]; }
  t.w = w; t.n = n; saveStore(); $('#dlgE').close(); await render(); toast('변경했습니다');
};

/* ============================================================ 시작 */
async function importLegacy(){
  // 내 PC 프로그램 0.5 이하에서 쓰던 기록(추적 캐릭터 · 직접 입력 마스터리 · 통합 레벨)을 한 번 가져옴
  if(!D.local || ST.imported) return;
  try{
    const r = await localApi('api/legacy');
    let n = 0;
    for(const c of r.chars || []){
      const k = key(c.world_code, c.name);
      if(ST.tracked.length < LIM.tracked && !ST.tracked.some(t => key(t.w, t.n) === k)){ ST.tracked.push({w: c.world_code, n: c.name, added: c.created || todayKST(), ev: []}); n++; }
      for(const [code, m] of Object.entries(c.masteries || {})) if(m.source !== '사이트') (ST.mastery[k] ||= {})[code] = {l: m.level, d: m.date};
      if(c.integ?.length) ST.integ[k] = c.integ.map(x => ({d: x.date, l: x.level, p: x.pct}));
    }
    ST.imported = true; saveStore();
    if(n) toast(`이전 버전 기록을 가져왔습니다 (캐릭터 ${n}명)`);
  }catch(e){}
}
// 뒤로 가기 캐시(bfcache)로 돌아왔을 때 입장 키가 지워졌으면 다시 입장 화면으로
window.addEventListener('pageshow', e => { if(e.persisted && SEAL.on && !sealStored()) location.replace('index.html'); });
(async function start(){
  try{ const r = await fetch('api/hello', {cache:'no-store'}); if(r.ok){ const j = await r.json(); if(j.app === 'l9tracker') D.local = {version: j.version}; } }catch(e){}
  if(D.local){
    // 프로그램 폴더에 저장된 기록·설정 불러오기 (없으면 지금 브라우저 기록을 올림)
    try{
      const j = await localApi('api/store');
      if(j.store && j.store.v === 1){ ST = cleanLoaded(j.store); migrateFav(); }
      else if(ST.tracked.length || (ST.expr || []).length) syncPush({store: persisted()});
      if(migrateFav()) saveStore();
      for(const [k, v] of Object.entries(j.prefs || {})){ if(typeof v !== 'string' || v.length > 2000 || !PREF_KEYS.includes(k)) continue; try{ localStorage.setItem(k, v); }catch(e){} }
      SYNC.on = true;
      if(!j.prefs) syncPush({prefs: prefsNow()});
    }catch(e){}
  }
  if(!D.local && !(await sealInit())) return;   // 웹: 입장 비밀번호 확인 전이면 입장 화면으로
  if(SEAL.on){ const b = $('#btnLock'); if(b) b.hidden = false; }
  if(LOAD_NOTE){ toast(LOAD_NOTE); LOAD_NOTE = ''; }
  loadSession(); saveStore();   // 예전에 저장된 '검색한 캐릭터' 기록은 지움
  setPhos(lsGet('l9phos', 'blue'));
  bgmInit();
  if(D.local){
    $('#btnQuit').hidden = false;
    setInterval(() => { fetch('api/ping', {method:'POST', headers:{'X-L9':'1'}}).catch(() => {}); }, 15000);
    await importLegacy();
    await pollLocal();
    await loadQuick();
  }
  if(BCFG.notify) btBoot();
  l9Boot();
  await loadMeta(); D.ready = true;
  await render();
  if(D.local && (ST.tracked.length || ST.cur)){
    // 오늘 아직 조회하지 않은 추적 캐릭터는 열자마자 바로 조회 (몇 초)
    localApi('api/quick', {chars: ST.tracked.map(t => [t.w, t.n]).concat(ST.cur ? [[ST.cur.w, ST.cur.n]] : []), stale_only: true, save_list: false})
      .then(r => { localApi('api/tracked', {chars: ST.tracked.map(t => [t.w, t.n])}).catch(() => {}); return r; })
      .then(async r => { if(!r.skipped){ await loadQuick(); if(!busyUI()) render(); } }).catch(() => {});
  }
  // 30분마다 새 데이터 확인 (입력 중이면 건너뜀)
  setInterval(async () => {
    if(document.querySelector('dialog[open]') || document.querySelector('.m.editing') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    const old = D.meta?.generated; await loadMeta(); await loadQuick(); if(D.meta?.generated !== old) render();
  }, 30 * 60e3);
})();

/* v1.9.29 앱 설치(위젯 창): 서비스 워커 등록 · 설치된 위젯 창은 처음 한 번 작은 크기로 */
try{ if('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); }catch(e){}
try{ if(location.hash === '#wg' && matchMedia('(display-mode: standalone)').matches && !localStorage.getItem('l9wgsize')){ localStorage.setItem('l9wgsize', '1'); window.resizeTo(440, 820); } }catch(e){}
