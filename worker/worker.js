/* parallax-api — 사이트 비번 하나로 Claude·NovelAI를 쓰게 해 주는 중계 서버(Cloudflare Worker)
   - API 키는 Cloudflare에 비밀값(Secret)으로만 둔다. 브라우저·저장소·이 코드 어디에도 키 값이 없다
   - 첫 접속에서 사이트 비번을 확인하면 서명한 출입증을 준다. 이후 요청은 출입증만 붙여 오고, 여기서 키를 붙여 전달한다
   - 정해 둔 출처(사이트 주소)·경로·모델만 전달한다

   비밀값(대시보드 → Worker → Settings → Variables and Secrets, 또는 wrangler secret put):
     SITE_PASSWORD      사이트 비번
     TOKEN_SECRET       출입증 서명용 아무 긴 글(32자 이상). 바꾸면 모든 출입증이 무효
     ANTHROPIC_API_KEY  Claude API 키 (없으면 Claude 중계 꺼짐)
     NOVELAI_TOKEN      NovelAI 영구 API 토큰 pst-… (없으면 NovelAI 중계 꺼짐)
   설정값(선택, Variables):
     ALLOWED_ORIGINS    쉼표로 구분한 사이트 주소. 기본: 아래 DEFAULT_ORIGINS
     ALLOWED_MODELS     쉼표로 구분한 Claude 모델. 기본: claude-opus-5-5
     MAX_TOKENS         max_tokens 상한. 기본: 64000
     PASS_DAYS          출입증 유효 일수. 기본: 30
   선택 바인딩: LOGIN_LIMITER (Rate Limiting) — 있으면 비번 시도를 IP마다 제한(없으면 이 인스턴스 안에서만 제한) */

const DEFAULT_ORIGINS = ['https://360-degree-parallax.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000'];
const ANTHROPIC = 'https://api.anthropic.com';
const NOVELAI = 'https://image.novelai.net';
const NAI_PATHS = { '/ai/generate-image': NOVELAI, '/ai/upscale': 'https://api.novelai.net' };  // 중계하는 NovelAI 경로 → 주소(업스케일은 api.novelai.net)
const enc = new TextEncoder();

const list = (v, d) => (v ? String(v).split(',').map(s => s.trim()).filter(Boolean) : d);
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function hmac(keyText, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(keyText), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
function sameBytes(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }
// 출입증 서명 키는 TOKEN_SECRET과 비번에서 만든다 → 비번을 바꾸면 예전 출입증이 모두 무효
const signKey = env => `${env.TOKEN_SECRET}\nv1\n${env.SITE_PASSWORD}`;

async function issue(env, now = Date.now()) {
  const days = Math.min(Math.max(+env.PASS_DAYS || 30, 1), 365);
  const exp = now + days * 864e5;
  const body = b64u(enc.encode(JSON.stringify({ v: 1, exp })));
  return { token: `${body}.${b64u(await hmac(signKey(env), body))}`, exp };
}
async function verify(env, token, now = Date.now()) {
  const m = /^([\w-]+)\.([\w-]+)$/.exec(token || '');
  if (!m) return null;
  let sig, data;
  try { sig = unb64u(m[2]); data = JSON.parse(new TextDecoder().decode(unb64u(m[1]))); } catch (_) { return null; }
  if (!sameBytes(sig, await hmac(signKey(env), m[1]))) return null;
  if (!(data.exp > now)) return null;
  return data;
}
// 비번 비교: 길이·내용이 새지 않게 HMAC끼리 비교
async function passwordOk(env, given) {
  const k = `${env.TOKEN_SECRET}\npw`;
  return sameBytes(await hmac(k, String(given || '')), await hmac(k, env.SITE_PASSWORD));
}

// 비번 시도 제한: 바인딩이 있으면 그걸, 없으면 이 인스턴스 메모리(분당 5번)
const tries = new Map();
async function allowLogin(env, ip, now = Date.now()) {
  if (env.LOGIN_LIMITER?.limit) { try { return (await env.LOGIN_LIMITER.limit({ key: 'login:' + ip })).success; } catch (_) {} }
  const t = (tries.get(ip) || []).filter(x => now - x < 60e3);
  if (t.length >= 5) { tries.set(ip, t); return false; }
  t.push(now); tries.set(ip, t);
  if (tries.size > 5000) tries.clear();
  return true;
}

// 허용 헤더: 브라우저가 사전 요청(OPTIONS)에서 묻는 헤더를 그대로 허용(Anthropic SDK가 버전마다 x-stainless-* 헤더를 더 붙임).
// 권한은 헤더가 아니라 출입증(x-site-pass)으로 확인하므로 넓게 허용해도 안전함
const BASE_HEADERS = 'content-type, x-site-pass, x-api-key, authorization, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access, accept';
function cors(origin, asked = '') {
  const want = String(asked).toLowerCase().split(',').map(s => s.trim()).filter(h => /^[a-z0-9-]{1,64}$/.test(h)).slice(0, 40);
  return {
    'Access-Control-Allow-Origin': origin, Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': [...new Set([...BASE_HEADERS.split(', '), ...want])].join(', '),
    'Access-Control-Expose-Headers': 'request-id, retry-after',
    'Access-Control-Max-Age': '86400',
  };
}
const json = (status, obj, h = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...h } });
// Anthropic SDK가 읽는 오류 모양으로 돌려줌(화면에 message가 그대로 보임)
const fail = (status, type, message, h) => json(status, { type: 'error', error: { type, message } }, h);

async function readBody(req, max) {
  const len = +req.headers.get('content-length') || 0;
  if (len > max) return { tooBig: true };
  const buf = await req.arrayBuffer();
  if (buf.byteLength > max) return { tooBig: true };
  return { buf };
}

async function toAnthropic(req, env, path, h) {
  if (!env.ANTHROPIC_API_KEY) return fail(503, 'not_configured', 'Claude 중계가 꺼져 있어요(ANTHROPIC_API_KEY 없음)', h);
  const models = list(env.ALLOWED_MODELS, ['claude-opus-5-5']);
  const getModel = /^\/v1\/models(\/[\w.-]+)?$/.exec(path);
  const post = path === '/v1/messages' || path === '/v1/messages/count_tokens';
  if (!(req.method === 'GET' && getModel) && !(req.method === 'POST' && post)) return fail(404, 'not_found', '중계하지 않는 경로예요', h);
  let body;
  if (req.method === 'POST') {
    const r = await readBody(req, 8 << 20);
    if (r.tooBig) return fail(413, 'too_large', '요청이 너무 커요(8MB 넘음)', h);
    // 본문 전체를 JSON으로 풀지 않음: 무료 요금제는 요청마다 CPU 10ms라 큰 장면 자료를 풀면 한도를 넘어 CORS 없는 오류가 남.
    // SDK·사이트 코드는 model·max_tokens를 맨 앞에 보내므로 앞 8KB에서 최상위 키(따옴표가 이스케이프되지 않은 것)만 찾음
    const head = new TextDecoder().decode(new Uint8Array(r.buf, 0, Math.min(r.buf.byteLength, 8192)));
    if (!/^\s*\{/.test(head)) return fail(400, 'invalid_request_error', 'JSON이 아니에요', h);
    const model = /(?<!\\)"model"\s*:\s*"([^"\\]{1,100})"/.exec(head)?.[1];
    if (!models.includes(model)) return fail(400, 'invalid_request_error', `이 중계는 ${models.join(', ')}만 써요(model은 본문 앞쪽에)`, h);
    const cap = +env.MAX_TOKENS || 64000;
    const maxTok = +(/(?<!\\)"max_tokens"\s*:\s*(\d{1,9})/.exec(head)?.[1] || 0);
    if (path === '/v1/messages' && !(maxTok > 0 && maxTok <= cap)) return fail(400, 'invalid_request_error', `max_tokens는 1~${cap}(본문 앞쪽에)`, h);
    body = r.buf;
  } else if (getModel[1] && !models.includes(getModel[1].slice(1))) return fail(404, 'not_found', '중계하지 않는 모델이에요', h);
  const fwd = new Headers({ 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': req.headers.get('anthropic-version') || '2023-06-01' });
  for (const k of ['content-type', 'anthropic-beta', 'accept']) { const v = req.headers.get(k); if (v) fwd.set(k, v); }
  const url = new URL(req.url);
  const r = await fetch(ANTHROPIC + path + url.search, { method: req.method, headers: fwd, body });
  return relay(r, h, ['content-type', 'request-id', 'retry-after', 'cache-control']);
}

async function toNovelAI(req, env, path, h) {
  if (!env.NOVELAI_TOKEN) return fail(503, 'not_configured', 'NovelAI 중계가 꺼져 있어요(NOVELAI_TOKEN 없음)', h);
  if (req.method !== 'POST' || !NAI_PATHS[path]) return fail(404, 'not_found', '중계하지 않는 경로예요', h);
  const r = await readBody(req, 24 << 20);
  if (r.tooBig) return fail(413, 'too_large', '요청이 너무 커요(24MB 넘음)', h);
  const res = await fetch(NAI_PATHS[path] + path, { method: 'POST', body: r.buf, headers: {
    'Content-Type': 'application/json', Authorization: `Bearer ${env.NOVELAI_TOKEN}`, Origin: 'https://novelai.net', Referer: 'https://novelai.net/' } });
  return relay(res, h, ['content-type', 'content-disposition', 'retry-after']);
}

function relay(r, h, keep) {
  const out = new Headers(h);
  for (const k of keep) { const v = r.headers.get(k); if (v) out.set(k, v); }
  return new Response(r.body, { status: r.status, headers: out });
}

export default {
  // 안에서 오류가 나도 CORS 헤더를 붙여 돌려줌 → 브라우저에 '네트워크 오류' 대신 실제 원인이 보임
  async fetch(req, env) {
    try { return await handle(req, env); }
    catch (e) {
      const origin = req.headers.get('origin') || '';
      const ok = list(env.ALLOWED_ORIGINS, DEFAULT_ORIGINS).includes(origin);
      return fail(502, 'proxy_error', `중계 서버 오류: ${String(e?.message || e).slice(0, 200)}`, ok ? cors(origin) : {});
    }
  },
};

async function handle(req, env) {
  {
    const url = new URL(req.url);
    const origin = req.headers.get('origin') || '';
    const allowed = list(env.ALLOWED_ORIGINS, DEFAULT_ORIGINS);
    if (!allowed.includes(origin)) return fail(403, 'forbidden_origin', '허용하지 않은 사이트에서 온 요청이에요');
    const h = cors(origin, req.headers.get('access-control-request-headers'));
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (!env.SITE_PASSWORD || !env.TOKEN_SECRET || String(env.TOKEN_SECRET).length < 32)
      return fail(503, 'not_configured', '중계 서버 설정이 끝나지 않았어요(SITE_PASSWORD · 32자 이상 TOKEN_SECRET)', h);
    const services = { claude: !!env.ANTHROPIC_API_KEY, nai: !!env.NOVELAI_TOKEN };

    if (url.pathname === '/login') {
      if (req.method !== 'POST') return fail(405, 'method', 'POST만 돼요', h);
      const ip = req.headers.get('cf-connecting-ip') || 'unknown';
      if (!(await allowLogin(env, ip))) return fail(429, 'rate_limited', '비번을 너무 여러 번 틀렸어요. 1분 뒤 다시 해 주세요', h);
      let pw = ''; try { pw = (await req.json()).password; } catch (_) {}
      if (!(await passwordOk(env, pw))) { await new Promise(r => setTimeout(r, 400)); return fail(401, 'wrong_password', '비번이 맞지 않아요', h); }
      return json(200, { ...(await issue(env)), services }, h);
    }

    const pass = await verify(env, req.headers.get('x-site-pass'));
    if (!pass) return fail(401, 'pass_required', '사이트 비번 출입증이 없거나 만료됐어요. 비번을 다시 넣어 주세요', h);
    if (url.pathname === '/session') return json(200, { ok: true, exp: pass.exp, services }, h);
    if (url.pathname.startsWith('/anthropic/')) return toAnthropic(req, env, url.pathname.slice('/anthropic'.length), h);
    if (url.pathname.startsWith('/nai/')) return toNovelAI(req, env, url.pathname.slice('/nai'.length), h);
    return fail(404, 'not_found', '없는 경로예요', h);
  }
}

export const _test = { issue, verify, passwordOk, tries };
