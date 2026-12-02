// 중계 서버 시험: node worker/test.mjs (Cloudflare 없이 Node 내장 fetch·crypto로 돌림, 바깥 API는 가짜)
import assert from 'node:assert/strict';
import worker, { _test } from './worker.js';

const ORIGIN = 'https://360-degree-parallax.github.io';
const env = { SITE_PASSWORD: 'correct horse battery', TOKEN_SECRET: 'x'.repeat(40), ANTHROPIC_API_KEY: 'sk-ant-test-secret', NOVELAI_TOKEN: 'pst-test-secret' };
const calls = [];
globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response(url.includes('novelai') ? 'PK-zip' : '{"id":"msg"}', { status: 200, headers: { 'content-type': url.includes('novelai') ? 'application/zip' : 'application/json', 'request-id': 'req_1' } }); };

const req = (path, { method = 'GET', body, headers = {}, origin = ORIGIN } = {}) =>
  worker.fetch(new Request('https://parallax-api.example.workers.dev' + path, { method, body: body && JSON.stringify(body), headers: { ...(origin ? { origin } : {}), 'content-type': 'application/json', ...headers } }), env);
const err = async r => (await r.json()).error.type;
let ok = 0; const t = async (name, f) => { await f(); ok++; console.log('✓', name); };

await t('다른 사이트에서 온 요청은 막음', async () => {
  const r = await req('/login', { method: 'POST', body: { password: env.SITE_PASSWORD }, origin: 'https://evil.example' });
  assert.equal(r.status, 403); assert.equal(r.headers.get('access-control-allow-origin'), null);
});
await t('사전 요청(OPTIONS)에 CORS 헤더', async () => {
  const r = await req('/anthropic/v1/messages', { method: 'OPTIONS' });
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(r.headers.get('access-control-allow-headers'), /x-site-pass/);
});
await t('사전 요청: 브라우저가 묻는 헤더(SDK의 x-stainless-* 등)를 모두 허용', async () => {
  const asked = 'x-stainless-helper, x-stainless-helper-method, x-stainless-arch, x-stainless-lang, x-stainless-os, x-stainless-package-version, x-stainless-retry-count, x-stainless-runtime, x-stainless-runtime-version, x-stainless-timeout, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access, x-api-key, content-type, x-site-pass';
  const r = await req('/anthropic/v1/messages', { method: 'OPTIONS', headers: { 'access-control-request-method': 'POST', 'access-control-request-headers': asked } });
  const allow = r.headers.get('access-control-allow-headers').split(',').map(s => s.trim());
  for (const h of asked.split(', ')) assert.ok(allow.includes(h), '허용 안 됨: ' + h);
  const bad = await req('/login', { method: 'OPTIONS', headers: { 'access-control-request-headers': 'x-ok, bad header!, ' + 'y'.repeat(80) } });
  assert.ok(!/bad header|yyyy/.test(bad.headers.get('access-control-allow-headers')), '이상한 헤더 이름은 거름');
});
await t('설정이 덜 되면 503', async () => {
  const r = await worker.fetch(new Request('https://w.dev/login', { method: 'POST', headers: { origin: ORIGIN } }), { ...env, TOKEN_SECRET: 'short' });
  assert.equal(r.status, 503);
});
await t('틀린 비번 401, 시도 제한 429', async () => {
  _test.tries.clear();
  for (let i = 0; i < 5; i++) assert.equal((await req('/login', { method: 'POST', body: { password: 'nope' + i } })).status, 401);
  const r = await req('/login', { method: 'POST', body: { password: env.SITE_PASSWORD } });
  assert.equal(r.status, 429);
  _test.tries.clear();
});
let token;
await t('맞는 비번 → 출입증 + 켜진 서비스', async () => {
  const r = await req('/login', { method: 'POST', body: { password: env.SITE_PASSWORD } });
  assert.equal(r.status, 200);
  const j = await r.json(); token = j.token;
  assert.deepEqual(j.services, { claude: true, nai: true });
  assert.ok(j.exp > Date.now() + 29 * 864e5);
  assert.ok(!JSON.stringify(j).includes('secret'), '응답에 키가 없어야 함');
});
await t('출입증 없으면 401', async () => {
  assert.equal(await err(await req('/session')), 'pass_required');
  assert.equal((await req('/session', { headers: { 'x-site-pass': token.slice(0, -2) + 'AA' } })).status, 401);
});
await t('비번을 바꾸면 예전 출입증 무효', async () => {
  assert.equal(await _test.verify({ ...env, SITE_PASSWORD: 'new pass' }, token), null);
  assert.ok(await _test.verify(env, token));
});
await t('만료된 출입증 무효', async () => {
  const old = await _test.issue(env, Date.now() - 40 * 864e5);
  assert.equal(await _test.verify(env, old.token), null);
});
await t('Claude 중계: 키를 붙이고 브라우저 키는 버림', async () => {
  calls.length = 0;
  const r = await req('/anthropic/v1/messages', { method: 'POST', body: { model: 'claude-opus-5-5', max_tokens: 1000, messages: [] }, headers: { 'x-site-pass': token, 'x-api-key': 'site-pass', 'anthropic-version': '2023-06-01', 'anthropic-beta': 'b1' } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN); assert.equal(r.headers.get('request-id'), 'req_1');
  const c = calls[0]; assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(c.init.headers.get('x-api-key'), env.ANTHROPIC_API_KEY); assert.equal(c.init.headers.get('anthropic-beta'), 'b1');
  assert.equal(c.init.headers.get('x-site-pass'), null);
});
await t('Claude 중계: 모델·max_tokens·경로 제한', async () => {
  const H = { 'x-site-pass': token };
  assert.equal((await req('/anthropic/v1/messages', { method: 'POST', body: { model: 'claude-other', max_tokens: 10 }, headers: H })).status, 400);
  assert.equal((await req('/anthropic/v1/messages', { method: 'POST', body: { model: 'claude-opus-5-5', max_tokens: 999999 }, headers: H })).status, 400);
  assert.equal((await req('/anthropic/v1/files', { headers: H })).status, 404);
  assert.equal((await req('/anthropic/v1/models/claude-opus-5-5', { headers: H })).status, 200);
  assert.equal((await req('/anthropic/v1/models/claude-other', { headers: H })).status, 404);
});
await t('Claude 중계: 큰 본문도 앞부분만 보고 빨리 통과(무료 요금제 CPU 10ms)', async () => {
  calls.length = 0;
  const big = 'x'.repeat(6 << 20);
  const t0 = performance.now();
  const r = await req('/anthropic/v1/messages', { method: 'POST', body: { model: 'claude-opus-5-5', max_tokens: 64000, messages: [{ role: 'user', content: big + ' "model": "claude-other", "max_tokens": 999999' }] }, headers: { 'x-site-pass': token } });
  const ms = performance.now() - t0;
  assert.equal(r.status, 200); assert.equal(calls.length, 1);
  assert.equal(calls[0].init.body.byteLength > 6 << 20, true, '본문 그대로 전달');
  console.log(`   (6MB 본문 처리 ${ms.toFixed(1)}ms, 가짜 전달 포함)`);
  const nested = await req('/anthropic/v1/messages', { method: 'POST', body: { messages: [{ content: 'say \\"model\\": \\"claude-opus-5-5\\"' }], model: 'claude-other', max_tokens: 10 }, headers: { 'x-site-pass': token } });
  assert.equal(nested.status, 400, '글 안의 \\"model\\"에 속지 않음');
});
await t('안에서 오류가 나도 CORS 헤더가 붙은 502', async () => {
  const saved = globalThis.fetch; globalThis.fetch = async () => { throw new Error('boom'); };
  try {
    const r = await req('/anthropic/v1/models/claude-opus-5-5', { headers: { 'x-site-pass': token } });
    assert.equal(r.status, 502); assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
    assert.match((await r.json()).error.message, /boom/);
  } finally { globalThis.fetch = saved; }
});
await t('NovelAI 중계: 토큰을 붙임', async () => {
  calls.length = 0;
  const r = await req('/nai/ai/generate-image', { method: 'POST', body: { input: 'x' }, headers: { 'x-site-pass': token } });
  assert.equal(r.status, 200); assert.equal(await r.text(), 'PK-zip');
  assert.equal(calls[0].url, 'https://image.novelai.net/ai/generate-image');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ' + env.NOVELAI_TOKEN);
});
await t('NovelAI 업스케일 중계: api.novelai.net로', async () => {
  calls.length = 0;
  const r = await req('/nai/ai/upscale', { method: 'POST', body: { image: 'x', width: 8, height: 8, scale: 2 }, headers: { 'x-site-pass': token } });
  assert.equal(r.status, 200);
  assert.equal(calls[0].url, 'https://api.novelai.net/ai/upscale');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ' + env.NOVELAI_TOKEN);
  const bad = await req('/nai/ai/augment-image', { method: 'POST', body: {}, headers: { 'x-site-pass': token } });
  assert.equal(bad.status, 404);
});
await t('키가 없는 서비스는 꺼짐', async () => {
  const e2 = { ...env, NOVELAI_TOKEN: '' };
  const r = await worker.fetch(new Request('https://w.dev/nai/ai/generate-image', { method: 'POST', body: '{}', headers: { origin: ORIGIN, 'x-site-pass': token } }), e2);
  assert.equal(r.status, 503);
});
console.log(`중계 서버 시험 ${ok}개 통과`);
