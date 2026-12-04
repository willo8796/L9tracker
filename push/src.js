/* L9 보스 푸시 알림 서버 (Cloudflare Worker, v1.9.37)
   1분마다(cron) 길드 기록(Firebase)을 읽어 보스 젠 30 · 10 · 5분 전 · 등장 때 구독한 폰에 웹 푸시.
   KV(SUBS): 'subs' = {id: {s: 구독, st: [단계], at}}, 'vapid' = 이 서버의 알림 서명 키(처음 실행 때 스스로 만듦), 'fb' = Firebase 익명 로그인 토큰 */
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
