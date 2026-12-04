/* L9 보스 푸시 알림 서버 (Cloudflare Worker, v1.9.37)
   1분마다(cron) 길드 기록(Firebase)을 읽어 보스 젠 30 · 10 · 5분 전 · 등장 때 구독한 폰에 웹 푸시.
   KV(SUBS): 'subs' = {id: {s: 구독, st: [단계], at}}, 'vapid' = 이 서버의 알림 서명 키(처음 실행 때 스스로 만듦), 'fb' = Firebase 익명 로그인 토큰 */
/* ---- boss-core.js (사이트와 같은 계산) */
/* 보스 타이머 계산 (v1.8.0) — 화면과 무관한 순수 함수만. 시각은 모두 한국 시간(KST) 기준.
   브라우저에서는 window.BTC, node 에서는 require() 로 읽음. */
(function(root){
'use strict';
const KST = 9 * 3600e3, MIN = 60e3, DAY = 864e5;
const WEEK_GRACE = 10;     // 요일보스: 사라지는 시각이 없을 때 등장 중으로 보는 시간(분)
const TIME_PRESENT = 10;   // 시간보스: 젠 시각 뒤 '등장 중'으로 보는 시간(분), 넘기면 '지남'
const SOON = 10;           // 곧 등장(분)
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

const p2 = n => String(n).padStart(2, '0');
const kstDate = ms => new Date(ms + KST);                      // getUTC* 로 읽으면 KST 시각
const kstDow = ms => kstDate(ms).getUTCDay();
const kstMidnight = ms => Math.floor((ms + KST) / DAY) * DAY - KST;
function ymd(ms){ const d = kstDate(ms); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; }
function hmStr(ms){ const d = kstDate(ms); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
function mdStr(ms){ const d = kstDate(ms); return `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}`; }
function fmtAt(ms){ return `${mdStr(ms)}(${DOW[kstDow(ms)]}) ${hmStr(ms)}`; }
function toInput(ms){ return `${ymd(ms)}T${hmStr(ms)}`; }      // datetime-local 값 (KST)
function fromInput(s){
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(String(s || '').trim());
  if(!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - KST;
  return Number.isFinite(t) ? t : null;
}
function hm(s){ const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); if(!m) return null; const h = +m[1], mi = +m[2]; return h > 23 || mi > 59 ? null : h * 60 + mi; }

/* ---- 남은 시간 표시 */
function fmtDur(ms){
  const s = Math.floor(Math.abs(ms) / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (d ? d + '일 ' : '') + `${p2(h)}:${p2(m)}:${p2(x)}`;
}
function fmtMin(min){   // 리젠 간격 표시 (분 → '3시간 30분')
  if(!(min > 0)) return '';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`;
}

/* ---- 요일보스: 이번 주 · 다음 주 일정 만들기 (d: 0=일 … 6=토) */
function weekOcc(sched, now){
  const out = [], base = kstMidnight(now), dow = kstDow(now);
  for(const s of Array.isArray(sched) ? sched : []){
    const d = Number(s && s.d), t = hm(s && s.t);
    if(!Number.isInteger(d) || d < 0 || d > 6 || t === null) continue;
    const e = s.end ? hm(s.end) : null;
    for(const w of [-1, 0, 1]){
      const day0 = base + ((d - dow) + 7 * w) * DAY, start = day0 + t * MIN;
      let end;
      if(e === null) end = start + WEEK_GRACE * MIN;
      else end = day0 + e * MIN + (e <= t ? DAY : 0);   // 자정을 넘기면 다음 날
      out.push({start, end, d, t: s.t, hasEnd: e !== null});
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
function weekState(sched, now, soon = SOON, rec = null){
  const occ = weekOcc(sched, now);
  if(!occ.length) return {state: 'none', at: Infinity};
  const act = occ.find(o => o.start <= now && now < o.end);
  const last = [...occ].reverse().find(o => o.start <= now) || null;
  // v1.9.26 등장 중인 회차에 컷 · 미확인 기록이 있으면(시작 5분 전부터) 그 회차는 끝난 것 → 다음 일정으로
  if(act && !(rec && rec.t >= act.start - 5 * MIN)) return {state: 'present', at: act.start, end: act.end, last};
  const nx = occ.find(o => o.start > now);
  return {state: nx.start - now <= soon * MIN ? 'soon' : 'wait', at: nx.start, end: nx.end, last};
}

/* ---- 시간보스: 컷 기준. rec = 가장 늦은 기록 {t, kind:'cut'|'miss'} (멍이면 t 는 놓친 '예정 젠' 시각) */
function timeState(rec, respMin, now, soon = SOON){
  if(!rec) return {state: 'none', at: Infinity};
  if(rec.kind === 'unk') return {state: 'unk', at: Infinity, base: rec.t};   // 젠 시각 모름 (미확인)
  if(!(respMin > 0)) return {state: 'noresp', at: Infinity, base: rec.t};
  const gap = respMin * MIN, next = rec.t + gap;
  if(now < next) return {state: next - now <= soon * MIN ? 'soon' : 'wait', at: next, end: null, base: rec.t};
  if(now < next + TIME_PRESENT * MIN) return {state: 'present', at: next, end: next + TIME_PRESENT * MIN, base: rec.t};
  const k = Math.max(1, Math.ceil((now + 1 - next) / gap));
  return {state: 'late', at: next, proj: next + k * gap, late: now - next, base: rec.t};
}

/* ---- 연계보스: 연결된 보스의 최근 '처치'(컷) 기록 기준 등장 창. own = 이 보스의 가장 늦은 기록 */
function chainState(parentCut, own, delayMin, windowMin, now, soon = SOON){
  if(!parentCut) return {state: 'none', at: Infinity};
  const ws = parentCut.t + (delayMin > 0 ? delayMin : 0) * MIN, we = windowMin > 0 ? ws + windowMin * MIN : null;
  if(own && own.t >= parentCut.t) return own.kind === 'unk' ? {state: 'unk', at: Infinity, base: own.t} : {state: 'done', at: Infinity, start: ws, end: we, base: parentCut.t};
  if(now < ws) return {state: ws - now <= soon * MIN ? 'soon' : 'wait', at: ws, end: we, base: parentCut.t};
  if(we === null || now < we) return {state: 'present', at: ws, end: we, base: parentCut.t};
  return {state: 'late', at: ws, end: we, late: now - we, base: parentCut.t};
}

/* 한 보스의 상태. cuts = 이 보스의 기록(삭제 안 된 것, 컷+멍), parentCuts = 연결 보스의 기록, resp = 리젠 간격(분, 설정 우선) */
function lastRec(list, cutOnly){
  let r = null;
  for(const c of list || []) if((!cutOnly || (c.kind !== 'miss' && c.kind !== 'unk')) && (!r || c.t > r.t)) r = c;
  return r;
}
function bossStatus(boss, cuts, parentCuts, resp, now, soon = SOON){
  if(boss.type === 'week') return Object.assign({type: 'week'}, weekState(boss.sched, now, soon, lastRec(cuts, false)));
  if(boss.type === 'chain'){
    const a = boss.after || {};
    return Object.assign({type: 'chain'}, chainState(lastRec(parentCuts, true), lastRec(cuts, false), a.delay, a.window, now, soon));
  }
  return Object.assign({type: 'time'}, timeState(lastRec(cuts, false), resp, now, soon));
}
/* 정렬 순서: 등장 중 → 대기(빠른 순) → 지남 → 없음 · 끝남 */
const ORDER = {present: 0, soon: 1, wait: 1, late: 2, unk: 3, noresp: 3, none: 3, done: 4};
function cmpStatus(a, b){
  const x = ORDER[a.state] ?? 3, y = ORDER[b.state] ?? 3;
  if(x !== y) return x - y;
  const ax = isFinite(a.at) ? a.at : 1e18, bx = isFinite(b.at) ? b.at : 1e18;
  return x === 2 ? bx - ax : ax - bx;
}
/* '오늘' 필터: 오늘(KST) 안에 젠 시작이 있거나 지금 등장 중 */
function isToday(st, now){
  if(st.state === 'present') return true;
  if(!isFinite(st.at)) return false;
  const a = kstMidnight(now);
  return st.at >= a && st.at < a + DAY;
}

/* ---- 기간 (월요일 시작) */
function ymdMs(s){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) - KST : null; }
const WEEK_START = 5;   // 참여도 · 정산 주간 시작 요일 (5 = 금요일, 매주 금요일 00:00 초기화)
function weekRange(now, off = 0){
  const dow = kstDow(now), s = kstMidnight(now) - ((dow - WEEK_START + 7) % 7) * DAY + off * 7 * DAY;
  return mkRange(s, s + 7 * DAY - 1);
}
function mkRange(startMs, endMs){ return {startMs, endMs, from: ymd(startMs), to: ymd(endMs), key: ymd(startMs).replace(/-/g, '') + '-' + ymd(endMs).replace(/-/g, '')}; }
function rangeOf(from, to){
  const a = ymdMs(from), b = ymdMs(to);
  if(a === null || b === null || b < a) return null;
  return mkRange(a, b + DAY - 1);
}
function parseKey(k){   // '20261123-20261129' → {startMs, endMs}
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{4})(\d{2})(\d{2})$/.exec(k || '');
  return m ? rangeOf(`${m[1]}-${m[2]}-${m[3]}`, `${m[4]}-${m[5]}-${m[6]}`) : null;
}

/* ---- 다이아 분배 (기간 단위, 순수 함수)
   recs : [{part:[멤버id], dia:정수|null, wk:true|false}]  — 기간 안 처치 기록(멍 제외), wk = 요일보스 여부
   members : 멤버 id 목록, scores : {id: 썰자 점수}
   ratio : 그 외 보스 판매액 중 썰자 몫 비율(0~1), vault : 요일보스 판매액 중 길드 금고로 떼는 비율(0~1)
   규칙: A(요일보스 합) − 금고 → 요일보스 참여 횟수 비례. B(그 외 합) × ratio → 썰자 점수 비례, B × (1−ratio) → 그 외 참여 횟수 비례.
   모두 내림, 남는 다이아는 rem(잔여)로 이월. 계산은 BigInt 로 해서 큰 금액도 정확. */
const mulDiv = (a, b, c) => Number(BigInt(a) * BigInt(b) / BigInt(c));
const clamp01 = v => { v = Number(v); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0; };
const toInt = v => { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? v : 0; };
// shares 가 있으면 (v1.9.7) 판매 합계 전체를 [요일보스 참여 · 썰자 점수 · 그 외 보스 참여] 비율(%)로 나눔 — 예: {wk: 50, se: 25, ot: 25}
// 없으면 예전 방식(요일보스 판매 → 요일보스 참여, 그 외 판매 → 썰자 ratio / 그 외 참여)
function distribute({recs, members, scores, ratio, vault, shares, direct}){
  const bp = Math.round(clamp01(ratio) * 10000), vb = Math.round(clamp01(vault) * 10000);
  const row = new Map();
  const get = id => { let r = row.get(id); if(!r) row.set(id, r = {id, wk: 0, oc: 0, score: 0, a: 0, s: 0, g: 0, se: 0, et: 0, total: 0}); return r; };
  for(const id of members || []) get(id);
  let A = 0, B = 0, unpriced = 0, nWk = 0, nOt = 0;
  for(const rc of recs || []){
    const dia = rc.dia == null ? (unpriced++, 0) : toInt(rc.dia);
    rc.wk ? (A += dia, nWk++) : (B += dia, nOt++);
    for(const id of new Set(rc.part || [])){ const r = get(id); rc.wk ? r.wk++ : r.oc++; }
  }
  for(const [id, s] of Object.entries(scores || {})){ const v = toInt(s); if(v && row.has(id)) row.get(id).score = v; }
  const rows = [...row.values()];
  let vaultAmt, aPool, sPool, gPool, D = 0, over = false, dPool = 0;
  if(direct){
    // v1.9.15/1.9.23: 판매 합계(금고를 뗀 뒤) R 의 wk% → 요일보스 참여(횟수 비례), ot% → 길드원 전체(명단 인원 똑같이)
    // 남는 (100 − wk − ot)% 는 썰자 · 기타 몫 — 사람마다 직접 입력한 다이아가 이 몫에서 나감, 쓰고 남으면 잔여(이월)
    const T = A + B, pc = v => Math.max(0, Math.min(100, toInt(v)));
    vaultAmt = mulDiv(T, vb, 10000);
    for(const [id, d] of Object.entries(direct || {})){ const r = row.get(id); if(!r || !d) continue; r.se = toInt(d.se); r.et = toInt(d.et); D += r.se + r.et; }
    const R = T - vaultAmt, wk = pc(shares ? shares.wk : 50), ot = Math.min(pc(shares ? shares.ot : 25), 100 - wk);
    aPool = mulDiv(R, wk, 100); gPool = mulDiv(R, ot, 100); sPool = 0;
    dPool = R - aPool - gPool; over = D > dPool;
  } else if(shares){
    const T = A + B, pc = v => Math.max(0, Math.min(100, toInt(v)));
    vaultAmt = mulDiv(T, vb, 10000); const R = T - vaultAmt;
    aPool = mulDiv(R, pc(shares.wk), 100); sPool = mulDiv(R, pc(shares.se), 100); gPool = mulDiv(R, pc(shares.ot), 100);
  } else {
    vaultAmt = mulDiv(A, vb, 10000); aPool = A - vaultAmt;
    sPool = mulDiv(B, bp, 10000); gPool = mulDiv(B, 10000 - bp, 10000);
  }
  const mset = new Set(members || []), nMem = mset.size, gEach = direct && nMem ? Math.floor(gPool / nMem) : 0;
  const totWk = rows.reduce((x, r) => x + r.wk, 0), totOc = rows.reduce((x, r) => x + r.oc, 0), totScore = rows.reduce((x, r) => x + r.score, 0);
  for(const r of rows){
    r.a = totWk ? mulDiv(aPool, r.wk, totWk) : 0;
    r.s = totScore ? mulDiv(sPool, r.score, totScore) : 0;
    r.g = direct ? (nMem && mset.has(r.id) ? gEach : 0) : totOc ? mulDiv(gPool, r.oc, totOc) : 0;   // v1.9.23 직접 입력 방식: 그 외 몫 = 길드원 전체(명단) 똑같이
    r.total = r.a + r.s + r.g + r.se + r.et;
  }
  const paid = rows.reduce((x, r) => x + r.total, 0);
  const totSe = rows.reduce((x, r) => x + r.se, 0), totEt = rows.reduce((x, r) => x + r.et, 0);
  return {rows, sum: {A, B, total: A + B, vault: vaultAmt, aPool, sPool, gPool, totWk, totOc, totScore, totSe, totEt, direct: D, dPool, over, nMem, gEach, paid, rem: A + B - vaultAmt - paid, unpriced, nWk, nOt,
    // 몫은 있는데 받을 사람이 없어 통째로 잔여가 된 경우
    idle: {a: aPool > 0 && !totWk, s: sPool > 0 && !totScore, g: gPool > 0 && (direct ? !nMem : !totOc)}}};
}


/* ---- 표시용 문구: 고정 보스 '월·금 12:30', 매일이면 '매일 12:00·20:00' */
const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];
function schedText(sched){
  const byT = new Map();
  for(const s of Array.isArray(sched) ? sched : []){
    const d = Number(s && s.d); if(!Number.isInteger(d) || d < 0 || d > 6 || hm(s.t) === null) continue;
    const t = s.t.length === 4 ? '0' + s.t : s.t; if(!byT.has(t)) byT.set(t, new Set()); byT.get(t).add(d);
  }
  const byDays = new Map();
  for(const t of [...byT.keys()].sort()){
    const ds = byT.get(t), label = ds.size === 7 ? '매일' : DOW_ORDER.filter(d => ds.has(d)).map(d => DOW[d]).join('·');
    if(!byDays.has(label)) byDays.set(label, []); byDays.get(label).push(t);
  }
  return [...byDays].map(([l, ts]) => `${l} ${ts.join('·')}`).join(' / ');
}

/* ---- 빠른 컷 입력 (디스코드 봇 방식): "ㅂㅇ ㅋ" · "비오렌트 ㅋ" · "0049 ㄹㄹㅂ ㅋ" */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const noSp = s => String(s || '').replace(/\s+/g, '').toLowerCase();
function chosung(s){
  let o = '';
  for(const ch of noSp(s)){ const c = ch.charCodeAt(0); o += c >= 0xAC00 && c <= 0xD7A3 ? CHO[Math.floor((c - 0xAC00) / 588)] : ch; }
  return o;
}
const isJamo = s => /^[ㄱ-ㅎ]+$/.test(s);
/* 보스 목록에서 q 에 맞는 후보. 가장 좋은 단계에 하나면 확정, 여럿이면 애매함 */
function matchBoss(q, bosses){
  q = noSp(q); if(!q) return {best: [], rank: 9};
  const jamo = isJamo(q);
  let best = [], br = 9;
  for(const b of bosses){
    const nm = noSp(b.name), al = noSp(b.alias), cn = chosung(b.name);
    let r = 9;
    if(al && al === q || nm === q) r = 0;
    else if(al && al.startsWith(q)) r = 1;
    else if(nm.startsWith(q)) r = 2;
    else if(nm.includes(q)) r = 3;
    else if(jamo && cn.startsWith(q)) r = 4;
    else if(jamo && cn.includes(q)) r = 5;
    if(r < br){ br = r; best = []; }
    if(r === br && r < 9) best.push(b);
  }
  // v1.9.24 못 찾으면: 입력 안에 보스 이름(줄임말 · 초성)이 통째로 들어 있는 보스 — 하나면 그 보스, 여럿이면 후보
  if(!best.length && q.length >= 2){
    // v1.9.25: 이름 · 줄임말 · 초성을 모두 봄 — '남작 슈라이어' 는 남작(브라우드모어) + 슈라이어 두 보스라 후보로 보여 주고 고르게 함
    for(const b of bosses){ const nm = noSp(b.name), al = noSp(b.alias), cn = chosung(b.name); if((nm.length >= 2 && q.includes(nm)) || (al && al.length >= 2 && q.includes(al)) || (jamo && cn.length >= 2 && q.includes(cn))) best.push(b); }
    // 두 개 이상 들어 있으면(한 줄에 보스 둘) 후보로 보여 주고 고르게 함
    if(best.length) br = 6;
  }
  return {best, rank: br};
}
/* 한 줄 해석. 반환 {ok, boss, t, kind} | {ok:false, err, cand?} */
function parseQuickLine(line, bosses, now){
  const raw = String(line || '').trim(); if(!raw) return null;
  let tok = raw.split(/\s+/), kind = null;
  const last = tok[tok.length - 1];
  if(/^(ㅋ+|컷)$/.test(last)) kind = 'cut'; else if(/^(\?|미확인|ㅁㅎㅇ|ㅁ|멍)$/.test(last)) kind = 'unk';   // v1.9.12 멍 = 미확인
  else if(tok.length > 1 && /(ㅋ|컷)$/.test(last) && !/^(ㅋ|컷)$/.test(last)){ kind = 'cut'; tok[tok.length - 1] = last.replace(/(ㅋ|컷)$/, ''); }
  if(!kind) return {ok: false, raw, err: '끝에 ㅋ(컷) · ?(미확인)이 없습니다'};
  if(/^(ㅋ+|컷|ㅁ|멍|\?|미확인|ㅁㅎㅇ)$/.test(last)) tok.pop();
  let t = now, hasTime = false;
  if(tok.length && /^(\d{4}|\d{1,2}:\d{2})$/.test(tok[0])){
    const m = tok[0].includes(':') ? tok[0].split(':') : [tok[0].slice(0, 2), tok[0].slice(2)];
    const h = +m[0], mi = +m[1];
    if(h > 23 || mi > 59) return {ok: false, raw, err: '시각이 올바르지 않습니다'};
    t = kstMidnight(now) + (h * 60 + mi) * MIN; if(t > now) t -= DAY;   // 지금보다 미래면 어제
    hasTime = true; tok.shift();
  }
  const q = tok.join('');
  if(!q) return {ok: false, raw, err: '보스 이름이 없습니다'};
  const r = matchBoss(q, bosses);
  if(!r.best.length) return {ok: false, raw, err: '알 수 없는 보스'};
  if(r.best.length > 1) return {ok: false, raw, err: '여러 보스에 해당', cand: r.best.slice(0, 6)};
  return {ok: true, raw, boss: r.best[0], t, kind, hasTime};
}

/* ---- 동기화 병합: 마지막 수정 시각(ts)이 큰 쪽이 이김, 같으면 문자열 비교로 모든 기기가 같은 쪽을 고름 */
function mergeRec(a, b){
  if(!a) return b; if(!b) return a;
  const x = a.ts || 0, y = b.ts || 0;
  if(x !== y) return x > y ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

const api = {WEEK_START, KST, MIN, DAY, SOON, WEEK_GRACE, TIME_PRESENT, DOW, p2, kstDow, kstMidnight, ymd, hmStr, mdStr, fmtAt, toInput, fromInput, hm, fmtDur, fmtMin,
  weekOcc, weekState, timeState, chainState, lastRec, bossStatus, cmpStatus, isToday, ymdMs, weekRange, rangeOf, parseKey, distribute, mergeRec, schedText, chosung, matchBoss, parseQuickLine};
if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.BTC = api;
})(globalThis);

const BTC = globalThis.BTC;

const SITE = 'https://willo8796.github.io/L9tracker/';
const GUILD = 'monkey123';
const FB = {key: 'AIzaSyBb7gX44AtPyVBuQaGv4Nixtkhk1FgL52A', db: 'https://l9-boss-aa5fa-default-rtdb.asia-southeast1.firebasedatabase.app'};
const STEPS = [30, 10, 5, 0], MAX_SUBS = 300;
const ORIGINS = ['https://willo8796.github.io', 'http://localhost:8811'];

const te = new TextEncoder();
const b64u = buf => { let s = ''; for(const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while(s.length % 4) s += '='; const r = atob(s), o = new Uint8Array(r.length); for(let i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; };
const cat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0), o = new Uint8Array(n); let p = 0; for(const x of a){ o.set(x, p); p += x.length; } return o; };
async function hmac(key, data){ const k = await crypto.subtle.importKey('raw', key, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }

/* ---- VAPID 키 (없으면 만들어 KV에) */
let VAP = null;
async function vapid(env){
  if(VAP) return VAP;
  let v = await env.SUBS.get('vapid', 'json');
  if(!v){
    const kp = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
    v = {pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk: await crypto.subtle.exportKey('jwk', kp.privateKey)};
    await env.SUBS.put('vapid', JSON.stringify(v));
  }
  VAP = {pub: v.pub, key: await crypto.subtle.importKey('jwk', v.jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']), jwt: new Map()};
  return VAP;
}
async function vapidAuth(v, endpoint){
  const aud = new URL(endpoint).origin, now = Math.floor(Date.now() / 1000), c = v.jwt.get(aud);
  if(c && c.exp - now > 3600) return c.h;
  const exp = now + 12 * 3600;
  const un = b64u(te.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'}))) + '.' + b64u(te.encode(JSON.stringify({aud, exp, sub: 'mailto:l9boss@users.noreply.github.com'})));
  const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, v.key, te.encode(un));
  const h = `vapid t=${un}.${b64u(sig)}, k=${v.pub}`; v.jwt.set(aud, {h, exp}); return h;
}
/* ---- 내용 암호화 (RFC 8291 aes128gcm) */
async function encrypt(sub, text){
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const kp = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: uaKey}, kp.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = await hmac(prkKey, cat(te.encode('WebPush: info\0'), ua, as, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16)), prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, k, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([65]), as, ct);
}
async function push(env, sub, msg, ttl = 900){
  const v = await vapid(env);
  const body = await encrypt(sub, JSON.stringify(msg));
  const r = await fetch(sub.endpoint, {method: 'POST', body, headers: {'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: 'high', Topic: (msg.tag || 'l9').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'l9', Authorization: await vapidAuth(v, sub.endpoint)}});
  return r.status;
}

/* ---- Firebase 읽기 (익명 로그인) */
let FBT = null;
async function fbToken(env){
  const now = Date.now();
  if(FBT && FBT.exp - now > 120e3) return FBT.id;
  let t = FBT || await env.SUBS.get('fb', 'json');
  if(t && t.exp - now > 120e3){ FBT = t; return t.id; }
  const hd = {Referer: SITE, 'Content-Type': 'application/json'};
  let j = null;
  if(t && t.rt){
    const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${FB.key}`, {method: 'POST', headers: {Referer: SITE, 'Content-Type': 'application/x-www-form-urlencoded'}, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(t.rt)});
    if(r.ok){ const x = await r.json(); j = {id: x.id_token, rt: x.refresh_token, exp: now + Number(x.expires_in) * 1000}; }
  }
  if(!j){
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.key}`, {method: 'POST', headers: hd, body: JSON.stringify({returnSecureToken: true})});
    if(!r.ok) throw new Error('firebase login ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const x = await r.json(); j = {id: x.idToken, rt: x.refreshToken, exp: now + Number(x.expiresIn) * 1000};
  }
  FBT = j; await env.SUBS.put('fb', JSON.stringify(j)); return j.id;
}
async function fbGet(env, path){
  const tok = await fbToken(env);
  const r = await fetch(`${FB.db}/guilds/${GUILD}/${path}.json?auth=${encodeURIComponent(tok)}`);
  if(!r.ok) throw new Error('firebase read ' + path + ' ' + r.status);
  return (await r.json()) || {};
}
let BOSS = null;
async function bosses(){
  if(BOSS && Date.now() - BOSS.t < 3600e3) return BOSS.list;
  const r = await fetch(SITE + 'boss/bosses.json', {cf: {cacheTtl: 600}});
  const j = await r.json(); BOSS = {t: Date.now(), list: j.bosses || []}; return BOSS.list;
}

/* ---- 지금부터 다음 1분 사이에 울릴 알림 (now = 이번 실행 시각) */
async function upcoming(env, now, span){
  const [list, cutsRaw, setRaw] = await Promise.all([bosses(), fbGet(env, 'cuts'), fbGet(env, 'settings')]);
  const set = k => { const r = setRaw[k]; return r && !r.del ? r.v : undefined; };
  const trv = Number(set('tReset') || 0), tr = trv > 0 ? trv : 0;
  const by = new Map();
  for(const r of Object.values(cutsRaw)){ if(!r || r.del || !Number.isFinite(r.t)) continue; if(r.t <= tr && !(r.ts > tr)) continue; let a = by.get(r.b); if(!a) by.set(r.b, a = []); a.push(r); }
  const out = [];
  for(const b of list){
    if(set('hide_' + b.id) === 1) continue;
    const rv = set('resp_' + b.id), resp = typeof rv === 'number' && rv > 0 ? rv : b.respawn;
    const st = BTC.bossStatus(b, by.get(b.id) || [], b.after ? by.get(b.after.boss) || [] : [], resp, now);
    if(!['wait', 'soon', 'present'].includes(st.state) || !Number.isFinite(st.at)) continue;
    for(const s of STEPS){
      const T = st.at - s * 60e3;
      if(T > now - 60e3 && T <= now - 60e3 + span) out.push({b, at: st.at, s});
    }
  }
  return out;
}
const msgOf = x => ({
  title: x.s ? `${x.b.name} 젠 ${x.s}분 전` : `${x.b.name} 등장!`,
  body: `${BTC.hmStr(x.at)} 젠${x.b.map ? ' · ' + x.b.map : ''}${x.b.type === 'week' ? ' · 요일보스' : ''}`,
  tag: `b${x.b.id}_${Math.round(x.at / 60e3)}`, url: 'app.html#boss', s: x.s,
});

async function getSubs(env){ return (await env.SUBS.get('subs', 'json')) || {}; }
async function run(env, now){
  const subs = await getSubs(env), ids = Object.keys(subs);
  if(!ids.length) return {sent: 0, alerts: 0};
  const al = await upcoming(env, now, 60e3);
  let sent = 0, gone = [];
  for(const x of al){
    const m = msgOf(x);
    for(const id of ids){
      const s = subs[id]; if(!(s.st || STEPS).includes(x.s)) continue;
      try{ const code = await push(env, s.s, m); if(code === 404 || code === 410) gone.push(id); else if(code < 300) sent++; }catch(e){}
    }
  }
  if(gone.length){ const cur = await getSubs(env); for(const id of new Set(gone)) delete cur[id]; await env.SUBS.put('subs', JSON.stringify(cur)); }
  return {sent, alerts: al.length, gone: gone.length};
}

/* ---- HTTP: 구독 · 해지 · 시험 */
const cors = req => { const o = req.headers.get('Origin'); return {'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin'}; };
const J = (req, o, st = 200) => new Response(JSON.stringify(o), {status: st, headers: Object.assign({'Content-Type': 'application/json; charset=utf-8'}, cors(req))});
const subId = async ep => b64u(await crypto.subtle.digest('SHA-256', te.encode(ep))).slice(0, 22);
const okSub = s => s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string';

export default {
  async fetch(req, env){
    const u = new URL(req.url);
    if(req.method === 'OPTIONS') return new Response(null, {headers: cors(req)});
    try{
      if(u.pathname === '/vapid') return J(req, {key: (await vapid(env)).pub});
      if(u.pathname === '/sub' && req.method === 'POST'){
        const j = await req.json(); if(!okSub(j.sub)) return J(req, {error: 'bad subscription'}, 400);
        const st = Array.isArray(j.steps) ? STEPS.filter(s => j.steps.includes(s)) : STEPS;
        const subs = await getSubs(env), id = await subId(j.sub.endpoint);
        if(!subs[id] && Object.keys(subs).length >= MAX_SUBS) return J(req, {error: 'full'}, 429);
        subs[id] = {s: {endpoint: j.sub.endpoint, keys: {p256dh: j.sub.keys.p256dh, auth: j.sub.keys.auth}}, st, at: Date.now()};
        await env.SUBS.put('subs', JSON.stringify(subs));
        return J(req, {ok: true, id, steps: st});
      }
      if(u.pathname === '/unsub' && req.method === 'POST'){
        const j = await req.json(), subs = await getSubs(env), id = await subId(String(j.endpoint || ''));
        if(subs[id]){ delete subs[id]; await env.SUBS.put('subs', JSON.stringify(subs)); }
        return J(req, {ok: true});
      }
      if(u.pathname === '/state' && req.method === 'POST'){
        const j = await req.json(), subs = await getSubs(env), s = subs[await subId(String(j.endpoint || ''))];
        return J(req, {on: !!s, steps: s ? s.st : null, n: Object.keys(subs).length});
      }
      if(u.pathname === '/test' && req.method === 'POST'){
        const j = await req.json(), subs = await getSubs(env), s = subs[await subId(String(j.endpoint || ''))];
        if(!s) return J(req, {error: 'not subscribed'}, 404);
        const code = await push(env, s.s, {title: 'L9 보스 알림 시험', body: '이렇게 알림이 옵니다 — 보스 젠 30 · 10 · 5분 전 · 등장', tag: 'l9test', url: 'app.html#boss'}, 120);
        return J(req, {status: code});
      }
      if(u.pathname === '/next'){   // 앞으로 몇 시간 안에 울릴 알림 (확인용)
        const now = Date.now(), h = Math.min(24, Number(u.searchParams.get('h')) || 3);
        const al = await upcoming(env, now, h * 3600e3);
        return J(req, al.sort((a, b) => (a.at - a.s * 60e3) - (b.at - b.s * 60e3)).map(x => ({ring: BTC.fmtAt(x.at - x.s * 60e3), ...msgOf(x)})));
      }
      return J(req, {ok: true, name: 'L9 보스 푸시 알림', subs: Object.keys(await getSubs(env)).length});
    }catch(e){ return J(req, {error: String(e && e.message || e)}, 500); }
  },
  async scheduled(ev, env, ctx){ ctx.waitUntil(run(env, ev.scheduledTime).catch(e => console.log('run error', e && e.message))); },
};
