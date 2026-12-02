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
})(typeof window !== 'undefined' ? window : globalThis);
