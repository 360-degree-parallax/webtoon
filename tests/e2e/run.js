#!/usr/bin/env node
// 러프 툴 핵심 회귀 테스트(브라우저). 사용: node tests/e2e/run.js [이름 일부]
// 저장소 루트에서 정적 서버를 띄우고 Chromium으로 rough/index.html을 열어 주요 흐름을 확인함. 하나라도 실패하면 종료 코드 1
const {chromium} = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
      fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } if (f.endsWith(path.join('rough', 'pass.js'))) b = String(b).replace(/const PROXY = '[^']*'/, "const PROXY = ''"); /* 사이트 비번은 끔(worker/e2e.mjs가 따로 시험) */ r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); r.end(b); });
    }).listen(0, () => res(s));
  });
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const T = [];
const test = (name, fn) => T.push({name, fn});

// ---------- 시나리오 ----------
test('처음 열기: 오류 없음 · 단계 5개 · 씬 화면', async ({p, ev}) => {
  assert((await ev(() => [...document.querySelectorAll('.topnav [data-view]')].map(b => b.textContent.replace(/\d/g, '')).join(','))) === '설정집,구성,씬,콘티,편집', '상단 단계');
  assert(await ev(() => VIEW === 'write'), '첫 화면은 씬');
  assert((await ev(() => CUTS.length)) > 0, '컷이 있음');
});
test('설정집: 하위 탭 · 마지막 탭 기억 · 이동 바', async ({p, ev}) => {
  await p.click('.topnav [data-view=setbook]'); await p.waitForTimeout(300);
  assert(await ev(() => VIEW === 'chars'), '설정집 → 캐릭터');
  await p.click('#v-chars .sbtabs [data-view=world]'); await p.waitForTimeout(300);
  await p.click('.topnav [data-view=plan]'); await p.waitForTimeout(300);
  await p.click('.topnav [data-view=setbook]'); await p.waitForTimeout(300);
  assert(await ev(() => VIEW === 'world'), '마지막 하위 탭(세계관) 기억');
  await p.click('.stepnav .sn-next'); await p.waitForTimeout(300);
  assert(await ev(() => VIEW === 'plan'), '이동 바 다음 → 구성');
  await p.keyboard.press('Alt+Shift+ArrowRight'); await p.waitForTimeout(300);
  assert(await ev(() => VIEW === 'write'), 'Alt+Shift+→ → 씬');
});
test('씬 글 고치기 → 저장 → 다시 열어도 남음', async ({p, ev}) => {
  await ev(() => showView('write')); await p.waitForTimeout(400);
  const ta = await p.$('#cutlist li[data-i="0"] .cutin'); await ta.click(); await p.keyboard.press('End'); await p.keyboard.type(' 테스트문장');
  await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(2200);
  assert((await ev(() => SCENES[0].cuts[0])).includes('테스트문장'), '새로 고친 뒤에도 글이 남아 있음');
});
test('편집에서 지운 식자·컷이 씬 화면에 반영', async ({p, ev}) => {
  await ev(() => showView('webtoon')); await p.waitForTimeout(1500);
  const before = await ev(() => SCENES[0].cuts.length);
  await ev(() => RoughWS.deleteLetterEls([...document.querySelectorAll('#reader [data-slot-index]')].filter(g => pageKey(g) === '0:0').flatMap(g => [...g.querySelectorAll('[data-letter]')])));
  await ev(() => selectPageCut([...document.querySelectorAll('#reader [data-slot-index]')].find(g => pageKey(g) === '0:2'))); await p.keyboard.press('Delete'); await p.waitForTimeout(500);
  await p.click('.topnav [data-view=write]'); await p.waitForTimeout(600);
  assert((await ev(() => document.querySelectorAll('#cutlist li').length)) === before - 1, '씬 화면 컷 수가 줄어듦');
  assert(await ev(() => document.querySelector('#cutlist .cutin').value === SCENES[0].cuts[0]), '씬 화면 글 = 원고');
});
test('효과음 추천 칩 → 컷에 넣기', async ({p, ev}) => {
  await ev(() => showView('write')); await p.waitForTimeout(800);
  const li = await ev(() => [...document.querySelectorAll('#cutlist li')].find(l => l.querySelector('[data-sfxadd]'))?.dataset.i);
  assert(li != null, '추천 칩이 있는 컷');
  const w = await ev(i => document.querySelector(`#cutlist li[data-i="${i}"] [data-sfxadd]`).dataset.sfxadd, li);
  await p.click(`#cutlist li[data-i="${li}"] [data-sfxadd]`); await p.waitForTimeout(500);
  assert((await ev(i => CUTS[i], +li)).includes(`-${w}-`), '효과음이 글에 들어감');
});
test('쓰는 중 알림: 동작 2개 → 컷 나누기 · 그녀 → 누구', async ({p, ev}) => {
  await ev(() => showView('write')); await p.waitForTimeout(500);
  const n0 = await ev(() => CUTS.length);
  await ev(() => { const t = document.querySelector('#cutlist li[data-i="1"] .cutin'); t.value = '@나눔이가 문을 열고 방 안으로 들어선다.\n"다녀왔어."'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(900);
  assert(await ev(() => !!document.querySelector('#cutlist li[data-i="1"] [data-cutsplit]')), '동작 2개 알림');
  await p.click('#cutlist li[data-i="1"] [data-cutsplit]'); await p.waitForTimeout(700);
  assert((await ev(() => CUTS.length)) === n0 + 1, '컷이 하나 늘어남');
  const [a, b] = await ev(() => [CUTS[1], CUTS[2]]);
  assert(a === '@나눔이가 문을 열다.' && b.startsWith('@나눔이 방 안으로 들어선다.') && b.includes('다녀왔어'), '앞 컷은 …다., 뒤 컷은 같은 인물+대사: ' + JSON.stringify([a, b]));
  await ev(() => { const t = document.querySelector('#cutlist li[data-i="2"] .cutin'); t.value = '그는 창가에 선다.'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(900);
  assert(await ev(() => /나눔이/.test(document.querySelector('#cutlist li[data-i="2"] .readhint')?.textContent || '')), '그 → 앞 컷 인물로 읽음 알림');
});
test('설정집에 없는 인물 → 추가', async ({p, ev}) => {
  await ev(() => showView('write')); await p.waitForTimeout(500);
  const ta = await p.$('#cutlist li[data-i="1"] .cutin'); await ta.click(); await p.keyboard.press('End'); await p.keyboard.type(' @테스트인물은 웃는다.'); await p.waitForTimeout(900);
  await p.click('#cutlist li[data-i="1"] .newchar [data-sug]'); await p.waitForTimeout(400);
  assert(await ev(() => CHARS.some(c => c.name === '테스트인물')), '설정집에 추가됨');
});
test('편집: 효과선·배경 줄 → 수정 카드 · Esc로 풀기', async ({p, ev}) => {
  await ev(() => showView('webtoon')); await p.waitForTimeout(1500);
  await ev(() => { const st = pageSettings(true, '0:1'); st.transition = 2; st.materialLines = {focus: {kind: 'focus', x: .5, y: .5, angle: 0, color: '#27211e', density: 50}}; saveScenes(); renderWebtoon(); editTree(); });
  await p.click('#wtoc [data-tcut="0:1"]'); await p.waitForTimeout(300);
  await p.click('#wtoc [data-tlayer="0:1|line:focus"]'); await p.waitForTimeout(300);
  assert(await ev(() => document.querySelector('.lcard2')?.dataset.kind === 'line' && !document.querySelector('.lcard2').hidden), '효과선 카드');
  await p.click('.lcard2 [data-p=kind][data-v=speed]'); await p.waitForTimeout(300);
  assert(await ev(() => !!SCENES[0].pageEdits[1].materialLines.speed), '집중선 → 속도선');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  assert(await ev(() => !selectedLetter && !window.layerPart), 'Esc로 선택 풀림');
});
test('콘티 GPT(기본): 캐릭터 시트 참고 · 인물 없는 컷 · 컷마다 NovelAI로 바꾸기', async ({p, ev}) => {
  await ev(() => { CUTS.splice(0, CUTS.length, '빈 저택 복도에 달빛이 비친다. {설정}', '@에드가가 달리지 않고 뒤에서 @준을 끌어안는다. {중경}');
    delete SCENES[SCUR].gen; SCENES[SCUR].pageEdits = []; compute(false); showView('layout'); });
  await p.locator('#conti .ccard').nth(1).waitFor();
  const g = await ev(() => [...document.querySelectorAll('#conti .ccard')].map(c => ({ on: c.querySelector('.ct-gen [aria-pressed="true"]')?.dataset.v, pre: [...c.querySelectorAll('.ct-prompt pre')].map(x => x.textContent), refs: c.querySelector('.ct-refs')?.textContent || '' })));
  assert(g.every(x => x.on === 'gpt') && g.every(x => x.pre.length === 1), '기본은 GPT 프롬프트 하나');
  assert(/사람은 그리지 않음/.test(g[0].pre[0]) && !/■ 인물과 연기/.test(g[0].pre[0]), '인물 없는 컷');
  assert(/■ 인물과 연기/.test(g[1].pre[0]) && /hug from behind/.test(g[1].pre[0]) && /그리지 말 것: 에드가의 running/.test(g[1].pre[0]), '위치 관계·안 한 동작');
  const hasImg = await ev(() => ['에드가', '준'].map(n => !!IMG.char[n]));
  assert(hasImg.every((h, k) => h ? g[1].refs.includes(['에드가', '준'][k]) && /함께 올릴 캐릭터 시트/.test(g[1].refs) : /시트 없음/.test(g[1].refs)), '캐릭터 시트 안내: ' + g[1].refs);
  assert(!hasImg.some(Boolean) || /■ 참고 이미지/.test(g[1].pre[0]), '시트가 있으면 참고 이미지 지시');
  const sh = await ev(() => [...document.querySelectorAll('#conti .ct-sheet')].map(x => [x.dataset.sheet, x.querySelector('pre').textContent]));
  assert(sh.map(x => x[0]).sort().join() === '에드가,준' && sh.every(x => /character sheet/.test(x[1]) && /white background/.test(x[1])), '콘티 위 캐릭터 시트 프롬프트(나오는 인물만)');
  await ev(() => { delete IMG.char['준']; renderConti(); });
  await p.click('#conti [data-sheetslot="준"]').catch(() => {});
  await p.setInputFiles('#file', { name: 'jun.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await p.waitForTimeout(900);
  assert(await ev(() => !!IMG.char['준'] && /번 이미지 = 준/.test(gptOf(naiCuts()[1]))), '시트를 넣으면 GPT 컷에 참고 이미지로 연결');
  await p.click('#conti .ccard:nth-of-type(2) [data-ctgen="1"][data-v="nai"]'); await p.waitForTimeout(400);
  assert(await ev(() => genOf(1) === 'nai' && genOf(0) === 'gpt' && document.querySelectorAll('#conti .ccard')[1].querySelectorAll('.ct-prompt pre').length >= 2), '그 컷만 NovelAI');
  assert(/\[컷 1 · GPT\][\s\S]*\[컷 2 · NovelAI\]/.test(await ev(() => naiText())), '저장 파일에 컷마다 방식');
});
test('NovelAI 연결: 캐릭터 시트·NovelAI 컷을 바로 생성해 칸에 넣음', async ({p, ev}) => {
  const zip = require('zlib'); const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  // ZIP(저장 방식) 한 파일
  const name = Buffer.from('image_0.png'), crc = (b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xFFFFFFFF; for (const v of b) x = t[(x ^ v) & 0xFF] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; })(png);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(png.length, 18); lh.writeUInt32LE(png.length, 22); lh.writeUInt16LE(name.length, 26);
  const body = Buffer.concat([lh, name, png]); const sent = [];
  await p.route('https://image.novelai.net/**', route => { const r = route.request(); const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' };
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h });
    sent.push({ auth: r.headers()['authorization'], body: JSON.parse(r.postData()) }); return route.fulfill({ status: 200, headers: { ...h, 'content-type': 'application/zip' }, body }); });
  await ev(() => { CUTS.splice(0, CUTS.length, '@준이 창가에 선다. {중경}'); delete SCENES[SCUR].gen; SCENES[SCUR].pageEdits = []; delete IMG.char['준']; compute(false); showView('layout'); });
  await p.locator('#conti .ct-sheet').first().waitFor();
  await p.click('#conti [data-naigensheet="준"]'); await p.waitForSelector('#naikeydlg[open]');
  await p.fill('#naikin', 'pst-test'); await p.click('#naikeydlg [data-r=go]');
  await p.waitForFunction(() => !!IMG.char['준'], null, { timeout: 8000 });
  assert(sent.length === 1 && sent[0].auth === 'Bearer pst-test' && /character sheet/.test(sent[0].body.input) && sent[0].body.model === 'nai-diffusion-4-5-full', '시트 요청');
  await ev(() => renderConti());
  assert(await ev(() => IMG.char['준'].orig instanceof Blob && IMG.char['준'].oh === 1408 && !!document.querySelector('#conti [data-origdl="char"][data-k="준"]')), 'NovelAI 시트 원본 PNG 보관 · 원본 받기');
  await ev(() => { window._dl = []; window._ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window._dl.push([this.download, this.href.slice(0, 5)]); }; });
  await ev(() => document.querySelector('#conti [data-origdl="char"][data-k="준"]').click()); await p.waitForTimeout(200);
  const dl = await ev(() => { HTMLAnchorElement.prototype.click = window._ac; return window._dl; });
  assert(dl.length === 1 && /준-시트-960x1408\.png$/.test(dl[0][0]) && dl[0][1] === 'blob:', '원본 받기: 원본 PNG 파일 ' + JSON.stringify(dl));
  await p.click('#conti [data-ctgen="0"][data-v="nai"]'); await p.waitForTimeout(300);
  assert(await ev(() => /Anlas/.test(document.querySelector('#conti [data-naigencut="0"] .ct-cost')?.textContent || '') && NAI_REF === false), '캐릭터 참고 기본 끔 · 긴 쪽 1408이라 Anlas 표시');
  const sz = await ev(() => { const a = RoughNaiApi.size(896, 1088), b = RoughNaiApi.size(1009, 2048), c = RoughNaiApi.size(832, 1216); return [a, b, c]; });
  assert(sz.every(([w, h]) => Math.max(w, h) === 1408 && w % 64 === 0 && h % 64 === 0) && Math.abs(sz[1][0] / sz[1][1] - 0.49) < 0.03, 'NovelAI 크기: 긴 쪽 1408(64 배수) · 비율 유지 ' + JSON.stringify(sz));

  await p.click('#conti [data-nairef]'); await p.waitForTimeout(300);
  assert(await ev(() => NAI_REF === true && /Anlas/.test(document.querySelector('#conti [data-naigencut="0"] .ct-cost')?.textContent || '')), '캐릭터 참고 켜면 Anlas 표시');
  await p.click('#conti [data-naigencut="0"]');
  await p.waitForFunction(() => !!cutImg(SCUR, 0, state.panels[0]), null, { timeout: 8000 });
  const b2 = sent[1].body.parameters;
  assert(b2.v4_prompt.caption.char_captions.length === 1 && /^girl/.test(b2.v4_prompt.caption.char_captions[0].char_caption) && (b2.director_reference_images || []).length === 1, '컷 요청: 인물 칸 + 캐릭터 시트 참고');
  assert(b2.width % 64 === 0 && b2.height % 64 === 0, '64 배수 크기');
  assert(sent[0].body.input.includes('2::artist:bloodybeni::') && sent[0].body.input.includes('1::artist:soybean_(hisoybean),artist:wanke,artist:qianben_shan::') && /very aesthetic/.test(sent[0].body.input), '그림체(작가 태그)를 적은 그대로 붙임');
  assert(await ev(() => naiCopy(naiCuts()[0].o).includes('2::artist:96yottea::') && !gptOf(naiCuts()[0]).includes('artist:')), '복사본에는 그림체, GPT 프롬프트에는 없음');
});
test('콘티 프롬프트 수정: 저장 → 복사·저장 파일에 반영 · 자동으로 되돌리기', async ({p, ev}) => {
  await ev(() => { CUTS.splice(0, CUTS.length, '@준이 창가에 선다. {중경}', '빈 복도. {설정}'); delete SCENES[SCUR].gen; SCENES[SCUR].pageEdits = []; compute(false); showView('layout'); });
  await p.locator('#conti .ccard').first().waitFor();
  assert(await ev(() => document.querySelector('#conti [data-pe="0|gpt"]').textContent === '수정'), '버튼 이름 수정');
  await p.click('#conti .ccard:nth-of-type(1) [data-pe="0|gpt"]'); await p.waitForSelector('[data-pein="0|gpt"]');
  await p.fill('[data-pein="0|gpt"]', '직접 쓴 GPT 프롬프트'); await p.click('[data-pesave="0|gpt"]'); await p.waitForTimeout(300);
  assert(await ev(() => gptOf(naiCuts()[0]) === '직접 쓴 GPT 프롬프트' && /직접 쓴 GPT/.test(naiText()) && !!document.querySelector('#conti .ct-pe-on')), 'GPT 프롬프트 고침 반영');
  await p.click('#conti [data-ctgen="0"][data-v="nai"]'); await p.waitForTimeout(300);
  await p.click('#conti [data-pe="0|char|준"]'); await p.fill('[data-pein="0|char|준"]', 'girl, red dress'); await p.keyboard.press('Control+Enter'); await p.waitForTimeout(300);
  assert(await ev(() => naiCuts()[0].o.chars[0].prompt === 'girl, red dress' && naiCopy(naiCuts()[0].o).includes('girl, red dress')), '인물 칸 고침 → 복사본');
  await p.click('#conti [data-pereset="0|char|준"]'); await p.waitForTimeout(300);
  assert(await ev(() => naiCuts()[0].o.chars[0].prompt !== 'girl, red dress'), '자동으로 되돌림');
  assert(await ev(() => naiCuts()[1].o.edited !== true), '다른 컷은 그대로');
});
test('러프 원고 불러오기: 덩어리 나눔 → 분석 → 새 씬 → 콘티 GPT 프롬프트에 러프', async ({p, ev}) => {
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function analyzeRough(k,a){window._rparts=a.parts;return {cuts:[" +
    "{kind:'caption',blocks:['p1-2'],shot:'',angle:'',who:[],action:'',dialogs:[],sfx:[],caption:'제 4장',note:'',gradient:'',background:'있음',frame:'네모',effects:'',emphasis:false,props:[]}," +
    "{kind:'cut',blocks:['p1-1'],shot:'전신',angle:'아이레벨',who:['은휘'],action:'해바라기 밭에 뒷짐 지고 서 있다',dialogs:[{who:'은휘',text:'어때 마음에 들어?'}],sfx:['훅'],caption:'',note:'강조 컷. 옆모습.',gradient:'아래로',background:'있음',frame:'네모',effects:'',emphasis:true,props:['복숭아 꽃가지']}," +
    "{kind:'cut',blocks:['p1-3'],shot:'',angle:'하이앵글',who:['은휘'],action:'해바라기 밭을 가로질러 걷는다',dialogs:[],sfx:['저벅'],caption:'',note:'하이앵글, 풀 샷',gradient:'',background:'생략',frame:'사선',effects:'',emphasis:false,props:[]}],chars:[{name:'은휘',look:''}],model:'test'}}" +
    "export function explain(e){return String(e)}"}));
  // 흰 바탕에 컷 두 개(테두리 + 사람 모양) · 사이에 메모 글 한 줄
  const png = await ev(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 1200); g.strokeStyle = '#000'; g.lineWidth = 3;
    g.strokeRect(10, 50, 280, 400); g.beginPath(); g.arc(150, 150, 30, 0, 7); g.moveTo(150, 180); g.lineTo(150, 380); g.stroke();
    g.fillStyle = '#000'; g.font = '14px sans-serif'; g.fillText('강조 컷. 옆모습.', 90, 480);
    g.strokeRect(10, 600, 280, 500); g.beginPath(); g.arc(150, 760, 20, 0, 7); g.moveTo(150, 780); g.lineTo(150, 900); g.stroke(); return c.toDataURL('image/png').split(',')[1]; });
  await ev(() => { setKey('sk-test', 'session'); showView('write'); });
  await p.click('[data-act="roughimp"]'); await p.waitForSelector('#rimp:not([hidden])');
  await p.setInputFiles('#rimp [data-r="file"]', { name: 'rough-1.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await p.waitForSelector('#rimp .rimp-b');
  const kinds = await ev(() => RIMP.pages[0].seg.blocks.map(b => b.kind).join(','));
  assert(kinds === 'panel,text,panel', '덩어리: 그림 컷·글·그림 컷 → ' + kinds);
  await p.click('#rimp [data-r="analyze"]'); await p.waitForSelector('#rimp .rimp-cut');
  assert(await ev(() => window._rparts.length >= 1 && /p1-1 그림 컷/.test(window._rparts[0].label) && window._rparts[0].data.length > 100), 'Claude에 그림 조각과 덩어리 번호를 보냄');
  assert((await ev(() => document.querySelectorAll('#rimp .rimp-cut').length)) === 3, '컷 3개(식자 1 + 그림 2)');
  await p.fill('#rimp .rimp-cut[data-k="2"] [data-f="action"]', '해바라기 밭을 가로질러 천천히 걷는다');
  await p.click('#rimp [data-r="make"]'); await p.waitForTimeout(800);
  const sc = await ev(() => ({ cuts: SCENES[SCUR].cuts, pe: SCENES[SCUR].pageEdits, view: VIEW, rough: Object.keys(IMG.rough).filter(k => k.includes(SCENES[SCUR].id)).length }));
  assert(sc.cuts.length === 3 && sc.cuts[0] === '[제 4장]', '식자 컷: ' + sc.cuts[0]);
  assert(/^@은휘 해바라기 밭에 뒷짐 지고 서 있다 \{전신, 아이레벨, 하이라이트, 길이 [\d.]+/.test(sc.cuts[1]) && sc.cuts[1].includes('@은휘 "어때 마음에 들어?"') && sc.cuts[1].includes('-훅-'), '컷 글(씬 문법): ' + sc.cuts[1]);
  assert(sc.cuts[2].includes('천천히 걷는다') && sc.cuts[2].includes('하이앵글'), '표에서 고친 동작 반영');
  assert(sc.pe[1].rough.gradient === '아래로' && sc.pe[2].rough.background === '생략' && sc.rough === 2 && sc.view === 'layout', '러프 메모·러프 그림 저장, 콘티로 이동');
  await p.locator('#conti .ccard').nth(1).waitFor();
  const gp = await ev(() => gptOf(naiCuts()[1]));
  assert(/이 컷의 러프/.test(gp) && /그라데이션: 이 컷 아래쪽/.test(gp) && /작가 메모: 강조 컷/.test(gp), 'GPT 프롬프트에 러프 그림·메모·그라데이션');
  assert(await ev(() => !!document.querySelector('#conti .ccard:nth-of-type(2) a[download*="러프"]') && !!document.querySelector('#conti img.ct-rough')), '콘티에 러프 그림·저장 링크');
});
test('콘티 그림 작업 탭: 스케치 → SD 마감(§192 GPT 초안 없음 · 기본 프롬프트에 자세 끼우기) → 컷 그림', async ({p, ev}) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const name = Buffer.from('image_0.png'), crc = (b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xFFFFFFFF; for (const v of b) x = t[(x ^ v) & 0xFF] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; })(png);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(png.length, 18); lh.writeUInt32LE(png.length, 22); lh.writeUInt16LE(name.length, 26);
  const zip = Buffer.concat([lh, name, png]); const sent = [];
  await p.route('https://image.novelai.net/**', route => { const r = route.request(); const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h }); sent.push(JSON.parse(r.postData())); return route.fulfill({ status: 200, headers: { ...h, 'content-type': 'application/zip' }, body: zip }); });
  assert(await ev(() => { const r = document.getElementById('wreset'), d = document.getElementById('gDb'); return r && r.textContent.trim() === '전체 초기화' && r.nextElementSibling === d; }), '전체 초기화가 DB 왼쪽');
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function refineNai(k,pl,o){window._dcalls=(window._dcalls||0)+1;window._dpl=pl;window._dsk=(o.sketches||[]).map(x=>x.n+':'+x.media+':'+(x.data.length>20));return {cuts:pl.cuts.map(c=>({n:c.n,base:'AI draft base, '+c.n,chars:[],scene:''})),props:[],actions:[],places:[],model:'test'}}" +
    "export async function refineNaiCuts(k,pl,ns,o){window._dcalls=(window._dcalls||0)+1;window._donly=ns;window._dsk=(o.sketches||[]).map(x=>x.n+':'+x.media+(x.kind==='ref'?':ref':''));return {cuts:ns.map(n=>({n,base:'AI sketch base, '+n,chars:[],scene:''})),props:[],actions:[],places:[],model:'test'}}export function explain(e){return String(e)}"}));
  await ev(() => { setKey('sk-test', 'session'); CUTS.splice(0, CUTS.length, '@준이 창가에 앉아 있다. {중경}\n@준 "누구?"', '빈 복도. {설정}'); delete SCENES[SCUR].gen; SCENES[SCUR].pageEdits = []; delete AIN[SCENES[SCUR].id]; compute(false); NAIKEY = 'pst-test'; showView('layout'); });
  await p.click('#conti [data-cttab="draw"]'); await p.waitForSelector('#conti .dcard');
  assert(await ev(() => CT_TAB === 'draw' && localStorage.getItem('rough-ct-tab') === 'draw' && document.querySelectorAll('#conti .dcard').length === 2), '그림 작업 탭 · 기억');
  assert(await ev(() => !document.querySelector('#conti [data-dslot="0|draft"]') && !!document.querySelector('#conti [data-dslot="0|sketch"]') && !!document.querySelector('#conti [data-dslot="0|final"]') && !document.querySelector('#conti [data-dwdraft],#conti [data-dwall],#conti .dw-nadj,#conti [data-dwstr]') && document.querySelectorAll('#conti .dcard[data-ct="0"] .dw-slot').length === 2), '① 레퍼런스 · ③ SD 마감 두 칸만(§192 GPT 초안 없음)');
  assert(await ev(() => document.querySelector('#conti .dcard[data-ct="0"] [data-dslot="0|sketch"]').classList.contains('dw-next')), '스케치 칸이 비어 있고 다음 단계로 표시');
  await ev(() => { const sid = SCENES[SCUR].id; IMG.rough[roughId(sid, 1)] = { id: roughId(sid, 1), kind: 'rough', idx: 1, src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' }; renderConti(); });
  assert(await ev(() => !IMG.sketch[sketchId(SCENES[SCUR].id, 1)] && !!document.querySelector('#conti [data-dwrough="1"]')), '러프 그림이 있어도 스케치는 비어 있고 「러프 그림 쓰기」만');
  await ev(() => { delete IMG.rough[roughId(SCENES[SCUR].id, 1)]; renderConti(); });
  await ev(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 60, 80); g.strokeRect(10, 10, 40, 60); const b = await new Promise(ok => c.toBlob(ok)); await drawAttach(new File([b], 's.png', { type: 'image/png' }), '0|sketch'); });
  await p.waitForTimeout(700);
  assert(sent.length === 0 && await ev(() => !IMG.draft[draftId(SCENES[SCUR].id, 0)] && !window._dcalls && document.querySelector('#conti .dcard[data-ct="0"] .dw-fin').classList.contains('dw-next') && refMode(0) === 'sketch'), '스케치를 넣으면 NovelAI·Claude 없이 다음 단계는 SD 마감');
  // 캐릭터 SD 기본 프롬프트: 서 있는 기본 → 앉은 컷으로 바꿔 끼움 · §197 「정보」 탭(인페인트 뒤)으로 옮김 — 그림 작업 탭에는 없음
  assert(await ev(() => !document.querySelector('#conti [data-dwdet="base"],#conti [data-dwdet="guide"],#conti [data-dwdet="dict"]') && !!document.querySelector('#conti [data-dwdet="com"]') && [...document.querySelectorAll('#conti [data-cttab]')].map(b => b.dataset.cttab).join() === 'prompt,draw,inpaint,info'), '그림 작업 탭에는 공통 설정만 · 탭 끝에 「정보」');
  await p.click('#conti [data-cttab="info"]'); await p.waitForTimeout(200);
  assert(await ev(() => CT_TAB === 'info' && !!document.querySelector('#conti .dw-info [data-dwdet="base"]') && !!document.querySelector('#conti .dw-info [data-dwdet="guide"]') && !!document.querySelector('#conti .dw-info [data-dwdet="dict"]')), '정보 탭: 캐릭터 SD 기본 프롬프트 · SD 마감 가이드 · SD 사전');
  await p.fill('#conti [data-sdbase="준"][data-f="pos"]', '<lora:x:0.6> 1girl, solo, brown hair, tall, long legs, standing, relaxed posture, looking at viewer, light smile, white background, simple background,\nBREAK\nmaid, black dress, barefoot, visible ankles');
  await p.fill('#conti [data-sdbase="준"][data-f="neg"]', 'lowres, cropped, (head out of frame:1.3), sitting');
  await p.waitForTimeout(900);
  assert(await ev(() => document.querySelector('#conti [data-dwdet="base"]').open), '기본 프롬프트를 쓰는 중에 접히지 않음');
  await ev(() => { CT_TAB = 'draw'; renderConti(); });
  const sd = await ev(() => sdBuild(naiCuts()[0]));
  assert(sd.pos.startsWith('<lora:x:0.6> 1girl') && /\(sitting:1\.2\)/.test(sd.pos) && /cowboy shot/.test(sd.pos) && !/\bstanding\b|relaxed posture|long legs|\btall\b/.test(sd.pos) && /BREAK\nmaid, black dress/.test(sd.pos) && !/barefoot|visible ankles/.test(sd.pos), 'SD 포지티브: 자세 자리만 바꿈 → ' + sd.pos);
  assert(!/\bcropped\b/.test(sd.neg) && /\bstanding\b/.test(sd.neg) && !/\bsitting\b/.test(sd.neg) && /speech bubble/.test(sd.neg) && /head out of frame/.test(sd.neg), 'SD 네거티브: cropped 빼고 standing·글자 막기 → ' + sd.neg);
  assert(await ev(() => /\nNegative prompt: /.test(sdCopy(naiCuts()[0])) && !/누구/.test(sdCopy(naiCuts()[0]))), 'WebUI용 복사 형식 · 대사는 안 들어감');
  // SD 마감 프리셋(경우의 수): 추천 → 설정 통째로(PNG Info 꼴) → 다른 프리셋 고르기
  const pre = await ev(() => { const L = naiCuts(); return { a0: sdAuto(L[0]).id, a1: sdAuto(L[1]).id, info: sdInfo(L[0], sdpOf(L[0])), chips: document.querySelectorAll('#conti .dcard[data-ct="0"] [data-dwsdp]').length }; });
  assert(pre.a0 === 'upper' && pre.a1 === 'still' && pre.chips === 10, `프리셋 추천: 중경 단순 → ② · 인물 없음 → ⑨ (${pre.a0}, ${pre.a1})`);
  assert(/\nNegative prompt: .+\nSteps: 28, Sampler: Euler a, Schedule type: SGM Uniform, CFG scale: 5\.5, Size: \d+x\d+, Denoising strength: 0\.3, Hires upscale: 1\.2, Hires upscaler: R-ESRGAN 4x\+ Anime6B, ControlNet 0: "Module: lineart_anime, Model: cwd_controllnet_v2, Weight: 0\.55, .*Guidance End: 0\.45/.test(pre.info) && /<lora:checkpoint-e22_s286:0\.6>/.test(pre.info) && /ADetailer model: face_yolov8n\.pt,/.test(pre.info) && /ADetailer denoising strength: 0\.35,/.test(pre.info) && /ADetailer model 2nd: hand_yolov8n\.pt, ADetailer prompt 2nd: "<lora:[^"]*>, hand, /.test(pre.info) && /ADetailer prompt: "<lora:/.test(pre.info) && /ADetailer inpaint padding: 64,/.test(pre.info) && /ADetailer inpaint width 2nd: 1024/.test(pre.info), '② 설정 통째로: txt2img·Hires·ControlNet 0.55/0~0.45·LoRA·ADetailer 기본 켬(1st 얼굴 · 2nd 손 §194 · §203 LoRA · 1024 · 여유 64)');
  // §190 크게 보기: 단계(←→) · 컷(↑↓)
  const vw = await ev(async () => { const mk = c => { const v = document.createElement('canvas'); v.width = 40; v.height = 60; const g = v.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 40, 60); return { src: v.toDataURL() }; }; const sid = SCENES[SCUR].id, ks = sketchId(sid, 1); const s0 = IMG.sketch[ks]; IMG.sketch[ks] = s0 || mk('#fde'); renderConti(); const L = dwViewList(); document.querySelector('#conti .dw-zbtn[data-dwview="1|sketch"]').click(); const d = document.getElementById('dwview'), r = { open: d.open, a: JSON.stringify(DWV), L: L.length, tabs: d.querySelectorAll('.dwv-tabs button').length }; d.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); r.b = JSON.stringify(DWV); r.img = !!d.querySelector('.dwv-stage img'); d.close(); if (!s0) delete IMG.sketch[ks]; renderConti(); return r; });
  assert(vw.open && vw.a === '{"i":1,"k":"sketch"}' && vw.b === '{"i":0,"k":"sketch"}' && vw.img && vw.tabs === 2, '크게 보기: ① · ③ 두 단계 · ← 이전 컷 ' + JSON.stringify(vw));  // §191 콘티 인페인트: 마스크 부분만 · 원본 크기 그대로 · 콘티(③)에 넣기
  const ip = await ev(async () => { const v = document.createElement('canvas'); v.width = 600; v.height = 840; const g = v.getContext('2d'); g.fillStyle = '#cde'; g.fillRect(0, 0, 600, 840); const f = await new Promise(ok => v.toBlob(b => ok(new File([b], 'c.png', { type: 'image/png' })), 'image/png')); f.naiOrig = { w: 600, h: 840 }; await attachCut(f, 1);
    const api = SDCOM.api, st = SD_CONN.state, old = sdApi; let req = null; SDCOM.api = 'http://mock'; SD_CONN.state = 'ok';
    sdApi = async (path, body) => { if (path === '/sdapi/v1/img2img') { req = body; const c = document.createElement('canvas'); c.width = body.width; c.height = body.height; const x = c.getContext('2d'); x.fillStyle = '#f80'; x.fillRect(0, 0, c.width, c.height); return { images: [c.toDataURL().split(',')[1]] }; } return { completed: true }; };
    try { CT_TAB = 'inpaint'; renderConti(); await inpPick(1); const r = { w: INP.w, h: INP.h, view: !!document.querySelector('#conti .inp-view') }; INP.strokes.push({ m: 'b', r: 60, p: [[300, 400], [340, 420]] }); inpRedrawMask(); await inpGo();
      r.req = req && { full: req.inpaint_full_res, mask: !!req.mask, dn: req.denoising_strength, wh: [req.width, req.height] }; r.res = INP.res.length; { const c = document.createElement('canvas'); c.width = 600; c.height = 840; const g = c.getContext('2d'); g.drawImage(INP.res[0].im, 0, 0); r.px = [g.getImageData(320, 410, 1, 1).data[0], g.getImageData(40, 40, 1, 1).data[0]]; } r.unmask = [INP.strokes.length, (INP.lastMask || []).length, !!document.querySelector('#conti [data-inprestore]')]; document.querySelector('#conti [data-inprestore]').click(); r.restored = INP.strokes.length; await inpApply(); const c = dImg(1, 'final'); r.apply = [c.ow, c.oh, !!c.orig]; return r; }
    finally { sdApi = old; SDCOM.api = api; SD_CONN.state = st; CT_TAB = 'draw'; renderConti(); } });
  assert(ip.w === 600 && ip.h === 840 && ip.view && ip.req && ip.req.full && ip.req.mask && ip.req.dn === 0.45 && ip.res === 1 && ip.apply[0] === 600 && ip.apply[1] === 840 && ip.apply[2] && ip.px[0] === 255 && ip.px[1] === 204 && ip.unmask[0] === 0 && ip.unmask[1] === 1 && ip.unmask[2] && ip.restored === 1, '콘티 인페인트: 칠한 곳만 바뀜 · 끝나면 마스크 풀기(§196 되살리기) · 원본 크기 그대로 ③에 ' + JSON.stringify(ip));  // §189 세기 낮음/높음(프리셋 목록 대신) · 프리셋은 접힌 「프리셋 직접 고르기」 안
  // §193 인페인트 결과 → 다른 컷으로 내보내기(픽스처 컷이 2개라 1번 컷으로) · 되돌리기 · 파일로 받기 버튼
  const ix = await ev(async () => { const v = document.createElement('canvas'); v.width = 600; v.height = 840; v.getContext('2d').fillRect(0, 0, 600, 840); const b = await new Promise(ok => v.toBlob(ok)); const url = URL.createObjectURL(b), im = new Image(); im.src = url; await im.decode(); const had = !!dImg(0, 'final'); CT_TAB = 'inpaint'; renderConti(); await inpPick(1); INP.res = [{ blob: b, url, im }]; INP.pick = 0; renderConti();
    const r = { dl: !!document.querySelector('#conti [data-inpdl]'), btn: document.querySelector('#conti [data-inpapply]').textContent.trim() }; const s = document.querySelector('#conti [data-inpto]'); s.value = '0'; s.dispatchEvent(new Event('change', { bubbles: true })); const oc = window.confirm; window.confirm = () => true;
    try { await inpApply(); const c = dImg(0, 'final'); r.to = c && [c.ow, c.oh]; r.sent = INP.sent; r.undo = !!document.querySelector('#conti [data-inprevert]'); await inpRevert(); r.back = !!dImg(0, 'final') === had; } finally { window.confirm = oc; CT_TAB = 'draw'; renderConti(); } return r; });
  assert(ix.dl && /^컷으로 내보내기/.test(ix.btn) && ix.to && ix.to[0] === 600 && ix.to[1] === 840 && ix.sent === 0 && ix.undo && ix.back, '인페인트 결과 → 다른 컷(1번)으로 내보내기(원본 크기) · 되돌리기 ' + JSON.stringify(ix));
  // §202 인페인트 그림 직접 넣기: ③이 없는 컷에도 · 넣은 그림이 결과 1 → 바로 컷으로 내보내기 · 파일로 받기
  const iadd = await ev(async () => { const v = document.createElement('canvas'); v.width = 500; v.height = 700; const g = v.getContext('2d'); g.fillStyle = '#0f0'; g.fillRect(0, 0, 500, 700); const b = await new Promise(ok => v.toBlob(ok, 'image/png')); const f = new File([b], 'x.png', { type: 'image/png' });
    const n = naiCuts().length, j = naiCuts()[n - 1].i, had = !!dImg(j, 'final'); CT_TAB = 'inpaint'; renderConti(); const r = { btn: !!document.querySelector('#conti [data-inpadd]'), sel: document.querySelectorAll('#conti [data-inpaddto] option').length === n, drop: !!document.querySelector('#conti [data-inpdrop]') };
    await inpAddFile(f, j); r.tile = !!document.querySelector('#conti .inp-addtile') && !!document.querySelector('#conti .inp-tools [data-inpadd]'); r.wh = [INP.w, INP.h]; r.i = INP.i === j; r.res = INP.res.length; r.exp = !!document.querySelector('#conti [data-inpapply]') && !!document.querySelector('#conti [data-inpdl]'); r.strip = !!document.querySelector(`#conti [data-inpcut="${j}"]`);
    await inpApply(); const c = dImg(j, 'final'); r.cut = c && [c.ow, c.oh]; r.left = Object.keys(INP.file).length; return r; });
  assert(iadd.btn && iadd.tile && iadd.sel && iadd.drop && iadd.wh[0] === 500 && iadd.wh[1] === 700 && iadd.i && iadd.res === 1 && iadd.exp && iadd.strip && iadd.cut && iadd.cut[0] === 500 && iadd.left === 0, '인페인트 그림 직접 넣기 → 컷으로 내보내기 ' + JSON.stringify(iadd));
  // §198 인페인트 ADetailer: 기본 끔 · 1st 얼굴 / 2nd 손 · 세기
  const iad = await ev(() => { const a0 = { ...INP.ad }, x = naiCuts()[0]; INP.ad = { face: false, hand: false, dn: 0.35 }; const r = { off: inpAdArgs(x) }; INP.ad = { face: true, hand: true, dn: 0.4 }; const A = inpAdArgs(x); r.on = [A.args[0], A.args[1], A.args[2].ad_model, A.args[2].ad_denoising_strength, A.args[3].ad_model]; INP.ad = { face: false, hand: true, dn: 0.3 }; r.hand = inpAdArgs(x).args.slice(2).map(s => s.ad_model); r.box = [A.args[2].ad_inpaint_width, A.args[3].ad_inpaint_width, A.args[3].ad_inpaint_only_masked_padding]; r.lora = [sdAdLora('face', '<lora:a:0.6> <lora:b:0.2>, 1boy'), sdAdLora('<lora:a:0.6>, face', '<lora:a:0.6>, 1boy'), sdAdHand('<lora:a:0.6>').pos.startsWith('<lora:a:0.6>, hand')]; INP.ad = a0; return r; });
  assert(iad.off === null && JSON.stringify(iad.on) === '[true,false,"face_yolov8n.pt",0.4,"hand_yolov8n.pt"]' && JSON.stringify(iad.hand) === '["hand_yolov8n.pt"]' && JSON.stringify(iad.box) === '[1024,1024,64]' && iad.lora[0] === '<lora:a:0.6>, <lora:b:0.2>, face' && iad.lora[1] === '<lora:a:0.6>, face' && iad.lora[2], '인페인트 ADetailer: 끔이면 안 보냄 · 1st 얼굴 2nd 손 · §203 LoRA 붙임 · 1024 · 여유 64 ' + JSON.stringify(iad));
  // §204 PNG 정보로 세팅: tEXt parameters 읽기 → 툴 값과 비교 → 공통·컷에 적용(ControlNet 없음 → 세기 0 = 끔, Hires 끔)
  const meta = await ev(async () => { const v = document.createElement('canvas'); v.width = 8; v.height = 8; const b = new Uint8Array(await (await new Promise(ok => v.toBlob(ok, 'image/png'))).arrayBuffer());
    const info = '1boy, white hair, <lora:a:0.6>, smile\nNegative prompt: lowres, (bad hands:1.3)\nSteps: 30, Sampler: DPM++ 2M, Schedule type: Karras, CFG scale: 6, Seed: 1234, Size: 832x1216, Model hash: abc, Model: cwd_v1, VAE: cwd_vae_v1.safetensors, ADetailer model: face_yolov8s.pt, ADetailer prompt: "face, smile", ADetailer confidence: 0.3, ADetailer denoising strength: 0.4, Clip skip: 2, Version: f2.0';
    const enc = new TextEncoder(), kw = enc.encode('parameters\0'), tx = enc.encode(info), data = new Uint8Array(kw.length + tx.length); data.set(kw); data.set(tx, kw.length);
    const ch = new Uint8Array(12 + data.length), dv = new DataView(ch.buffer); dv.setUint32(0, data.length); ch.set(enc.encode('tEXt'), 4); ch.set(data, 8);
    const out = new Uint8Array(b.length + ch.length); out.set(b.subarray(0, 33)); out.set(ch, 33); out.set(b.subarray(33), 33 + ch.length);
    const f = new File([out], 'webui.png', { type: 'image/png' }), com0 = { ...SDCOM }; CT_TAB = 'draw'; renderConti(); const r = { ok: await sdMetaLoad(f) };
    r.panel = !!document.querySelector(`#conti .dcard [data-sdmeta="${SD_META.to}"]`) && !!document.querySelector('#conti .dcard .sdmeta') && !document.querySelector('#conti [data-dwcopy][data-k="all"]') && !document.querySelector('#conti .ct-head [data-sdmeta]'); r.diff = document.querySelectorAll('#conti .sdmeta-t tr.diff').length; r.cnNote = /ControlNet 없이/.test(document.querySelector('#conti .sdmeta-t')?.textContent || '');
    sdMetaApply('both'); const x = naiCuts().find(q => q.i === SD_META.to), P = sdpOf(x), pl = sdPayload(x, P, 'AA');
    r.com = [SDCOM.sampler, SDCOM.sched, SDCOM.steps, SDCOM.cfg, SDCOM.adModel]; r.pl = [pl.width, pl.height, pl.steps, pl.cfg_scale, !!pl.enable_hr, !!pl.alwayson_scripts.controlnet, pl.prompt.startsWith('1boy, white hair'), pl.seed];
    r.after = document.querySelectorAll('#conti .sdmeta-t tr.diff').length; r.adl = sdFin(x, P).adPos;
    for (const f2 of SD_CUT_F) setSdEdit(x.i, f2, null); setPromptEdit(x.i, 'sdpos', null, null); setPromptEdit(x.i, 'sdneg', null, null); setPromptEdit(x.i, 'sdad', null, null); Object.assign(SDCOM, com0); saveSdCom(); SD_META = null; renderConti(); return r; });
  assert(meta.ok && meta.panel && meta.diff >= 5 && meta.cnNote && JSON.stringify(meta.com) === '["DPM++ 2M","Karras",30,6,"face_yolov8s.pt"]' && JSON.stringify(meta.pl) === '[832,1216,30,6,false,false,true,-1]' && meta.after < meta.diff && /^<lora:a:0\.6>, face, smile$/.test(meta.adl), 'PNG 정보로 세팅: 읽기 · 비교 · 적용 ' + JSON.stringify(meta));
  // §208 컷 카드 「인페인트로」: 「프롬프트만」 자리 → 그 컷을 인페인트 탭에서 엶
  const winp = await ev(async () => { CT_TAB = 'draw'; renderConti(); const r = { old: !!document.querySelector('#conti [data-dwcopy][data-k="prompt"]') }; const b = document.querySelector('#conti .dcard [data-dwinp]'); r.btn = b?.textContent; const i = +b.dataset.dwinp; b.click(); r.tab = CT_TAB; r.cur = CT_CUR === i; await new Promise(ok => setTimeout(ok, 300)); r.inp = !!document.querySelector('#conti .inp, #conti .inp-drop'); CT_TAB = 'draw'; renderConti(); return r; });
  assert(!winp.old && winp.btn === '인페인트로' && winp.tab === 'inpaint' && winp.cur && winp.inp, '컷 카드 「인페인트로」 → 인페인트 탭: ' + JSON.stringify(winp));
  // §200 편집 컷 업스케일: 보이는 컷 모양(확대 ×2)대로 잘라 ×2 → ADetailer(img2img 건너뜀) → 원본이 키운 그림 · 되돌리기 / §201 컷 테두리 끄기(이 컷 · 모든 컷에)
  await ev(() => showView('webtoon')); await p.waitForTimeout(1500);
  const cup = await ev(async () => { const grp = () => [...document.querySelectorAll('#reader [data-slot-index]')].find(e => e.closest('section')?.dataset.pageScene == String(SCUR) && e.dataset.p === '1');
    const v = document.createElement('canvas'); v.width = 400; v.height = 400; const g = v.getContext('2d'); [['#f00', 0, 0], ['#0f0', 200, 0], ['#00f', 0, 200], ['#000', 200, 200]].forEach(([c, x, y]) => { g.fillStyle = c; g.fillRect(x, y, 200, 200); });
    const f = await new Promise(ok => v.toBlob(b => ok(new File([b], 'q.png', { type: 'image/png' })))); f.naiOrig = { w: 400, h: 400 }; await attachCut(f, 1); renderWebtoon(); await new Promise(r => setTimeout(r, 300));
    const r = {}, bd = () => grp().innerHTML.includes('stroke="#222"'); selectPageCut(null); r.b0 = bd(); selectPageCut(grp());
    document.querySelector('.ctxbar [data-ctx=border]').click(); await new Promise(q => setTimeout(q, 200)); selectPageCut(null); r.b1 = bd(); selectPageCut(grp());
    document.querySelector('.ctxbar [data-ctx=borderall]').click(); r.all = SCENES.every((_, si) => scenePanels(si).every((q, i) => !!pageSettings(false, `${si}:${cutSlot(q, i)}`)?.noBorder));
    document.querySelector('.ctxbar [data-ctx=border]').click(); document.querySelector('.ctxbar [data-ctx=borderall]').click(); r.none = SCENES.every((_, si) => scenePanels(si).every((q, i) => !pageSettings(false, `${si}:${cutSlot(q, i)}`)?.noBorder)); selectPageCut(grp());
    r.ctx = ['cutupk', 'cutupad', 'cutup'].every(k => document.querySelector(`.ctxbar [data-ctx=${k}]`));
    const key = pageKey(grp()); pageSettings(true, key).img = { s: 2, dx: 0, dy: 0 }; saveScenes(); renderWebtoon(); selectPageCut(grp());
    const c = await cutUpCrop(grp()); r.crop = [c.cv.width, c.cv.height, Math.round(c.box.sw), Math.round(c.box.sw / c.box.fw * 1000)];
    const api = SDCOM.api, st = SD_CONN.state, old = sdApi, ko = { ...CUTUP_OPT }; SDCOM.api = 'http://mock'; SD_CONN.state = 'ok'; r.calls = [];
    sdApi = async (path, body) => { r.calls.push(path); if (path === '/sdapi/v1/extra-single-image') { const im = new Image(); im.src = 'data:image/png;base64,' + body.image; await im.decode(); const q = document.createElement('canvas'); q.width = im.naturalWidth * body.upscaling_resize; q.height = im.naturalHeight * body.upscaling_resize; q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); return { image: q.toDataURL().split(',')[1] }; } if (path === '/sdapi/v1/img2img') { const a = body.alwayson_scripts.ADetailer.args; r.ad = [a[0], a[1], body.denoising_strength, a.length]; return { images: [body.init_images[0]] }; } return {}; };
    try { CUTUP_OPT.k = 2; CUTUP_OPT.ad = true; await cutUpGo(); const rec = IMG.cut[cutId(SCENES[SCUR].id, 1)]; r.rec = [rec.ow, rec.oh, rec.ow === c.cv.width * 2, rec.cutup]; r.zoom = pageView(key)?.img?.s || 1; r.undoBtn = !!document.querySelector('.ctxbar [data-ctx=cutupundo]');
      await cutUpUndo(); const r2 = IMG.cut[cutId(SCENES[SCUR].id, 1)]; r.undone = [r2.ow, !r2.cutup, pageView(key)?.img?.s]; }
    finally { sdApi = old; SDCOM.api = api; SD_CONN.state = st; Object.assign(CUTUP_OPT, ko); cutUpOptSave(); }
    return r; });
  assert(cup.b0 && !cup.b1 && cup.all && cup.none, '컷 테두리 끄기 · 모든 컷에 ' + JSON.stringify(cup));
  assert(cup.ctx && cup.crop[0] === cup.crop[2] && cup.calls.join() === '/sdapi/v1/extra-single-image,/sdapi/v1/img2img' && cup.ad[0] === true && cup.ad[1] === true && cup.ad[2] === 0 && cup.ad[3] === 4 && cup.rec[2] && cup.rec[3] === 1 && cup.zoom === 1 && cup.undoBtn && cup.undone[0] === 400 && cup.undone[1] && cup.undone[2] === 2, '편집 컷 업스케일(확대대로 자르기 · ×2 · ADetailer · 되돌리기) ' + JSON.stringify(cup));
  await ev(() => showView('layout')); await p.waitForTimeout(500);
  // §199 인페인트 업스케일: ×2 → 바탕·마스크·붓 자국이 같이 커짐 · 키운 그림 위에 인페인트 · 내보내면 키운 크기
  const iup = await ev(async () => { const v = document.createElement('canvas'); v.width = 600; v.height = 840; const g = v.getContext('2d'); g.fillStyle = '#cde'; g.fillRect(0, 0, 600, 840); const f = await new Promise(ok => v.toBlob(b => ok(new File([b], 'u.png', { type: 'image/png' })))); f.naiOrig = { w: 600, h: 840 }; await attachCut(f, 1);
    const api = SDCOM.api, st = SD_CONN.state, old = sdApi; SDCOM.api = 'http://mock'; SD_CONN.state = 'ok';
    sdApi = async (path, body) => { if (path === '/sdapi/v1/extra-single-image') { const im = new Image(); im.src = 'data:image/png;base64,' + body.image; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth * body.upscaling_resize; c.height = im.naturalHeight * body.upscaling_resize; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return { image: c.toDataURL().split(',')[1] }; } if (path === '/sdapi/v1/img2img') { const c = document.createElement('canvas'); c.width = body.width; c.height = body.height; const x = c.getContext('2d'); x.fillStyle = '#f80'; x.fillRect(0, 0, c.width, c.height); return { images: [c.toDataURL().split(',')[1]] }; } return { completed: true }; };
    try { CT_TAB = 'inpaint'; renderConti(); await inpPick(1); INP.strokes.push({ m: 'b', r: 60, p: [[300, 400], [340, 420]] }); inpRedrawMask(); await inpUpscale(2);
      const r = { wh: [INP.w, INP.h], up: INP.up, mask: [INP.mask.width, INP.mask.height], st: [INP.strokes[0].r, INP.strokes[0].p[0][0]], res: INP.res.length }; await inpGo();
      const c = document.createElement('canvas'); c.width = INP.w; c.height = INP.h; const x = c.getContext('2d'); x.drawImage(INP.res[INP.pick].im, 0, 0); r.px = [x.getImageData(640, 820, 1, 1).data[0], x.getImageData(50, 50, 1, 1).data[0]];
      const oc = window.confirm; window.confirm = () => true; await inpApply(); window.confirm = oc; const cf = dImg(1, 'final'); r.cut = [cf.ow, cf.oh, cf.up]; return r; }
    finally { sdApi = old; SDCOM.api = api; SD_CONN.state = st; INP.i = -1; CT_TAB = 'draw'; renderConti(); } });
  assert(JSON.stringify(iup.wh) === '[1200,1680]' && iup.up === 2 && JSON.stringify(iup.mask) === '[1200,1680]' && iup.st[0] === 120 && iup.st[1] === 600 && iup.res === 1 && iup.px[0] === 255 && iup.px[1] === 204 && JSON.stringify(iup.cut) === '[1200,1680,2]', '인페인트 업스케일 ×2 → 키운 그림 위 인페인트 → 내보내기 ' + JSON.stringify(iup));
  // §193 한글 → 단보루 태그: 번역 · 「한글로 태그」 칸 → 포지티브 끝 · 영역 「+ 추가」 칸 한글도
  const ko = await ev(async () => { await koLoad(); const T = s => koTranslate(s).text; const r = { n: (window.DANBOORU_KO || []).length, a: T('뒷모습, 벚꽃'), b: T('(감은 눈:1.2), 1boy'), c: T('교실 창가에 앉은 소녀') };
    const box = document.querySelector('#conti .ko-box[data-kocut="0"]'); r.box = !!box; const i = box.querySelector('.ko-in'); i.value = '노을, 역광'; i.dispatchEvent(new Event('input', { bubbles: true })); const to = box.querySelector('.ko-to'); if (to) to.value = ''; box.querySelector('.ko-go').click(); await new Promise(z => setTimeout(z, 400)); r.add = (sdEdit(0, 'sdadd') || {}).__끝; const x = naiCuts()[0]; r.pos = /sunset, backlighting/.test(sdFin(x, sdpOf(x)).pos); r.end = !!document.querySelector('#conti .dcard[data-ct="0"] .ko-end'); setSdEdit(0, 'sdadd', null); renderConti(); return r; });
  assert(ko.n > 20000 && ko.a === 'from behind, cherry blossoms' && ko.b === '(closed eyes:1.2), 1boy' && /sitting/.test(ko.c) && /1girl/.test(ko.c) && ko.box && ko.add === 'sunset, backlighting' && ko.pos && ko.end, '한글 → 단보루 태그 · 포지티브 끝에 붙음 ' + JSON.stringify(ko));
  const lv = await ev(async () => { const q = s => document.querySelector(s); const r = { box: !!q('#conti .dcard[data-ct="0"] .dw-lvs') }; q('#conti [data-sdlv="0"][data-f="w"][data-v="0.85"]').click(); await new Promise(z => setTimeout(z, 150)); r.w = sdEdit(0, 'sdcnw'); q('#conti [data-sdlv="0"][data-f="a"][data-v="0.3"]').click(); await new Promise(z => setTimeout(z, 150)); r.ad = sdAd(naiCuts()[0], sdpOf(naiCuts()[0])); r.on = q('#conti [data-sdlv="0"][data-f="w"][data-v="0.85"]').getAttribute('aria-checked'); for (const f of SD_TIP_F) setSdEdit(0, f, null); DW_OPEN.add('0|sdp'); renderConti(); return r; });
  assert(lv.box && lv.w === 0.85 && lv.on === 'true' && lv.ad.on && lv.ad.dn === 0.3, '세기: ControlNet 높음 0.85 · ADetailer 낮음 0.3(켬) ' + JSON.stringify(lv));
  await p.click('#conti .dcard[data-ct="0"] [data-dwsdp="0"][data-v="body"]'); await p.waitForTimeout(200);
  const b3 = await ev(() => { const x = naiCuts()[0]; return { id: sdpOf(x).id, info: sdInfo(x, sdpOf(x)), pressed: document.querySelector('#conti [data-dwsdp="0"][data-v="body"]').getAttribute('aria-pressed') }; });
  assert(b3.id === 'body' && b3.pressed === 'true' && /Hires upscale/.test(b3.info) && !/Denoising strength: 0\.6,/.test(b3.info) && /Weight: 0\.8,.*Guidance End: 0\.6/.test(b3.info) && /ADetailer model: face_yolov8n\.pt, ADetailer prompt: "1girl, face, .*brown hair/.test(b3.info) && /ADetailer denoising strength: 0\.4/.test(b3.info), '③ 고르면 선화 스케치라 txt2img + ControlNet 0.8 · ADetailer 켬(§192)');
  const b3r = await ev(() => { setSdEdit(0, 'dwref', 'ref'); const x = naiCuts()[0], P = sdpOf(x), r = { tab: P.tab, info: sdInfo(x, P) }; setSdEdit(0, 'dwref', null); return r; });
  assert(b3r.tab === 'img2img' && /Denoising strength: 0\.6,/.test(b3r.info) && !/Hires/.test(b3r.info), '① 레퍼런스면 ③은 img2img 0.6(바탕 그림)');
  const inp = await ev(() => sdInfo(naiCuts()[0], SDP_BY.faceinp));
  assert(/Size: 768x768, Denoising strength: 0\.5, Mask blur: 12, Inpaint area: Only masked, Masked area padding: 96, Masked content: original/.test(inp), '④ 얼굴 인페인트 값');
  await p.click('#conti [data-dwsdp="0"][data-v=""]').catch(() => {}); await ev(() => { setSdp(0, ''); renderConti(); });
  // 색이 있는 그림 → ① 레퍼런스(바탕 그림 · img2img) · 스케치/레퍼런스 버튼
  await ev(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 1200; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 600, 1200); gr.addColorStop(0, '#9ad'); gr.addColorStop(0.5, '#c9e'); gr.addColorStop(1, '#7c6'); g.fillStyle = gr; g.fillRect(0, 0, 600, 1200); const b = await new Promise(ok => c.toBlob(ok)); await drawAttach(new File([b], 'ref.png', { type: 'image/png' }), '0|sketch'); });
  await p.waitForTimeout(300);
  const rf = await ev(() => ({ color: IMG.sketch[sketchId(SCENES[SCUR].id, 0)].color, mode: refMode(0), label: document.querySelector('#conti .dcard[data-ct="0"] .dw-slot .dw-cap b').textContent, on: !document.querySelector('#conti [data-dwref]') && document.querySelector('#conti .dcard[data-ct="0"] .dw-mode').textContent, body: (setSdp(0, 'body'), sdpOf(naiCuts()[0]).tab) }));
  await ev(() => { setSdp(0, ''); renderConti(); });
  assert(sent.length === 0 && rf.color === true && rf.mode === 'ref' && rf.label === '① 레퍼런스' && rf.on === '색 그림 · 바탕 그림으로' && rf.body === 'img2img', '색이 있는 그림 → 레퍼런스(§195 이름은 늘 「① 레퍼런스」 · 버튼 없이 자동) · ③은 img2img ' + JSON.stringify(rf));
  assert(await ev(() => { IMG.sketch[sketchId(SCENES[SCUR].id, 0)].color = false; renderConti(); const r = refMode(0) === 'sketch' && (setSdp(0, 'body'), sdpOf(naiCuts()[0]).tab) === 'txt2img' && document.querySelector('#conti .dcard[data-ct="0"] .dw-cap b').textContent === '① 레퍼런스'; IMG.sketch[sketchId(SCENES[SCUR].id, 0)].color = true; return r; }), '선화 레퍼런스면 txt2img + ControlNet(이름은 그대로 ① 레퍼런스)');
  await ev(() => { setSdEdit(0, 'dwref', null); setSdp(0, ''); renderConti(); });
  // SD WebUI API: 연결 확인 → SD로 생성(txt2img 방식 A: 초벌 = ControlNet 이미지, Hires) → ③에 원본 PNG
  const sdReq = [];
  await p.route('http://sd.test:7860/**', route => { const r = route.request(), u = new URL(r.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h });
    const J = o => route.fulfill({ status: 200, headers: h, body: JSON.stringify(o) });
    if (u.pathname === '/sdapi/v1/options') return J({ sd_model_checkpoint: 'cwd_v1.safetensors [abc]' });
    if (u.pathname === '/controlnet/model_list') return J({ model_list: ['cwd_controllnet_v2 [1234]'] });
    if (u.pathname === '/sdapi/v1/scripts') return J({ txt2img: ['adetailer', 'controlnet'], img2img: ['adetailer'] });
    if (u.pathname === '/sdapi/v1/progress') return J({ progress: 0.5 });
    if (u.pathname === '/internal/progress') return J({ active: true, queued: false, completed: false, progress: 0.5, eta: 3 });
    if (u.pathname === '/sdapi/v1/interrupt') return J({});
    sdReq.push([u.pathname, JSON.parse(r.postData())]); if (u.pathname === '/sdapi/v1/extra-single-image') return J({ image: png.toString('base64') }); return J({ images: [png.toString('base64')] }); });
  await ev(() => { SDCOM.api = 'http://sd.test:7860'; saveSdCom(); renderConti(); });
  await ev(() => document.querySelector('#conti [data-sdcheck]').click()); await p.waitForFunction(() => SD_CONN.state === 'ok', null, { timeout: 5000 });
  assert(await ev(() => /연결됨/.test(SD_CONN.msg) && sdCnModel() === 'cwd_controllnet_v2 [1234]' && !!document.querySelector('#conti [data-sdgen="0"]') && !!document.querySelector('#conti [data-sdgenall]')), 'SD WebUI 연결 확인 · ControlNet 모델 이름(해시 포함) 맞춤');
  await ev(() => { setSdp(0, 'upper'); renderConti(); }); await ev(() => document.querySelector('#conti [data-sdgen="0"]').click());
  for (let k = 0; k < 60 && !sdReq.length; k++) await p.waitForTimeout(100); await p.waitForTimeout(400);
  const [sp, sb] = sdReq[0] || [];
  assert(sp === '/sdapi/v1/txt2img' && /^task\(rough-/.test(sb.force_task_id) && sb.enable_hr === true && sb.hr_scale === 1.2 && JSON.stringify(sb.hr_additional_modules) === '["Use same choices"]' && sb.hr_checkpoint_name === 'Use same checkpoint' && sb.sampler_name === 'Euler a' && sb.scheduler === 'SGM Uniform' && sb.cfg_scale === 5.5 && sb.alwayson_scripts.controlnet.args[0].model === 'cwd_controllnet_v2 [1234]' && sb.alwayson_scripts.controlnet.args[0].weight === 0.55 && sb.alwayson_scripts.controlnet.args[0].guidance_end === 0.45 && sb.alwayson_scripts.controlnet.args[0].image.length > 50 && !sb.alwayson_scripts.ADetailer && !sb.init_images && /\nNegative|lowres|text/.test(sb.negative_prompt), 'SD로 생성: ② 단순 상반신 → txt2img · Hires · ControlNet 0.55/0~0.45(초벌 이미지) · ADetailer 끔');
  assert(await ev(() => { const c = cutImg(SCUR, 0, state.panels[0]); return c && c.orig instanceof Blob && c.ow === 1 && c.oh === 1; }), 'SD 결과가 ③에 원본 PNG와 함께 들어감');
  await ev(() => { setSdp(0, 'body'); }); sdReq.length = 0; await ev(() => sdGen(0)); 
  assert(sdReq[0] && sdReq[0][0] === '/sdapi/v1/img2img' && sdReq[0][1].init_images.length === 1 && sdReq[0][1].denoising_strength === 0.6 && sdReq[0][1].alwayson_scripts.ADetailer.args[0] === true && sdReq[0][1].alwayson_scripts.ADetailer.args[2].ad_denoising_strength === 0.4 && sdReq[0][1].alwayson_scripts.ADetailer.args[2].ad_model === 'face_yolov8n.pt' && sdReq[0][1].alwayson_scripts.ADetailer.args[3].ad_model === 'hand_yolov8n.pt' && sdReq[0][1].alwayson_scripts.controlnet.args[0].weight === 0.8, '③ 반신~전신 → img2img 0.6 · ControlNet 0.8 · ADetailer 켬');
  // SD 마감 상세 설정(§179): 이 컷만 Weight·시작·끝·디노이즈·ADetailer·Steps·CFG·Seed → 요청과 설정 복사에 그대로
  await ev(() => renderConti());
  for (const [f, v] of [['sdcnw', '0.7'], ['sdcne', '0.5'], ['sddn', '0.65'], ['sdsteps', '30'], ['sdcfg', '6'], ['sdseed', '1234']]) await p.fill(`#conti [data-sdset="0"][data-f="${f}"]`, v).then(() => p.dispatchEvent(`#conti [data-sdset="0"][data-f="${f}"]`, 'change'));
  await p.click('#conti [data-sdseg="0"][data-f="sdad"][data-v="off"]'); await p.waitForTimeout(150);
  await p.click('#conti [data-sdsize="0"][data-l="1408"]'); await p.waitForTimeout(150);
  const sz = await ev(() => { const x = naiCuts()[0], a = sdSizeAuto(x, sdpOf(x)), s = sdSize(x, sdpOf(x)); return { a, s }; });
  assert(Math.max(...sz.s) === 1408 && sz.s.every(v => v % 8 === 0) && Math.abs(sz.s[0] / sz.s[1] - sz.a[0] / sz.a[1]) < 0.06, '크기: 긴 쪽 1408 · 비율 유지 · 8 배수(§180·§181) ' + JSON.stringify(sz));
  sdReq.length = 0; await ev(() => sdGen(0));
  const st = sdReq[0] && sdReq[0][1], stInfo = await ev(() => { const x = naiCuts()[0]; return sdInfo(x, sdpOf(x)); });
  assert(st && st.alwayson_scripts.controlnet.args[0].weight === 0.7 && st.alwayson_scripts.controlnet.args[0].guidance_end === 0.5 && st.denoising_strength === 0.65 && st.steps === 30 && st.cfg_scale === 6 && st.seed === 1234 && !st.alwayson_scripts.ADetailer && Math.max(st.width, st.height) === 1408 && /Steps: 30, .*CFG scale: 6, Seed: 1234, .*Denoising strength: 0\.65, .*Weight: 0\.7, .*Guidance End: 0\.5/.test(stInfo) && !/ADetailer model/.test(stInfo), 'SD 마감 상세 설정 → 요청 · 설정 통째로 복사 ' + JSON.stringify(st && { w: st.alwayson_scripts.controlnet.args[0].weight, dn: st.denoising_strength, steps: st.steps, seed: st.seed }));
  // §182 크게 뽑기: 「2048 + 2배」 → 약 100만 픽셀로 그리고 목표 크기까지 키움(txt2img는 Hires resize, img2img는 업스케일러) → 생성 후 2배
  await p.click('#conti [data-sdsize="0"][data-up2]'); await p.waitForTimeout(150);
  sdReq.length = 0; await ev(() => sdGen(0));
  const big = await ev(() => { const x = naiCuts()[0], P = sdpOf(x); return { L: sdPlan(x, P), tab: P.tab, help: document.querySelector('#conti .dw-sets .tds-help')?.textContent || '' }; }), b0 = sdReq[0] && sdReq[0][1], ex = sdReq.filter(r => r[0] === '/sdapi/v1/extra-single-image').map(r => r[1]);
  assert(big.L.big && big.L.up2 && Math.max(...big.L.out) === 2048 && b0 && b0.width * b0.height <= 1.1 * 1024 * 1024 && (big.tab === 'txt2img' ? b0.hr_resize_x === big.L.w && ex.length === 1 : ex.length === 2 && ex[0].upscaling_resize_w === big.L.w) && ex[ex.length - 1].upscaling_resize === 2 && /2배/.test(big.help), '2048 + 2배: 1MP로 그리고 키움 · 생성 후 2배 ' + JSON.stringify({ tab: big.tab, w: b0 && b0.width, h: b0 && b0.height, ex: ex.length }));
  await p.click('#conti [data-sdsetreset="0"]'); await p.waitForTimeout(150);
  assert(await ev(() => SD_CUT_F.every(f => sdEdit(0, f) == null) && sdpOf(naiCuts()[0]).cn[0] === 0.8), '「이 컷 설정 모두 처음으로」');
  // 결과 보고 조절하기 버튼(§176): 누르면 이 컷 값만 바꿔 다시 생성
  await ev(() => { DW_OPEN.add('0|t'); renderConti(); }); sdReq.length = 0;
  await p.click('#conti [data-sdtip="0"][data-j="0"]'); for (let k = 0; k < 60 && !sdReq.length; k++) await p.waitForTimeout(100); await p.waitForTimeout(300);
  assert(sdReq[0] && sdReq[0][1].denoising_strength === 0.65 && await ev(() => sdEdit(0, 'sddn') === 0.65 && !!document.querySelector('#conti [data-sdtipreset="0"]')), '「그림체가 덜 바뀜」 → 디노이즈 0.6 → 0.65로 다시 생성');
  assert(await ev(() => { const g = [...document.querySelectorAll('#conti .dcard[data-ct="0"] .dw-tipg>b')].map(b => b.textContent); return g.includes('그림체 · 디노이즈') && g.includes('구도 · ControlNet') && g.includes('얼굴 · ADetailer') && SD_TIPB.B.length >= 12; }), '결과 보고 조절하기: 묶음별 자세한 버튼(§189)');
  // 진행바(§178): 생성 중에는 ③ 칸에 SD % · 끝나면 사라짐
  assert(await ev(() => { SD_PROG.set(0, { p: 0.4, eta: 12 }); renderConti(); const t = document.querySelector('#conti [data-sdprog="0"]')?.textContent || ''; SD_PROG.delete(0); renderConti(); return /SD 40% · 약 12초 남음/.test(t) && !document.querySelector('#conti [data-sdprog="0"]'); }), 'SD 진행바(% · 남은 시간)');
  assert(await ev(() => { SD_PROG.set(0, { p: 0, st: 'queue', t0: Date.now() - 65000 }); SD_JOB.set(0, { tid: 'task(x)', ac: new AbortController() }); renderConti(); const e = document.querySelector('#conti [data-sdprog="0"]'), t = e?.textContent || ''; const r = /대기 중/.test(t) && /1분 5초/.test(t) && !!e.querySelector('.dw-indet') && !!e.querySelector('[data-sdcancel="0"]'); SD_PROG.set(0, { p: 0.99, st: 'fin', t0: Date.now() }); renderConti(); const f = /마무리 중/.test(document.querySelector('#conti [data-sdprog="0"]')?.textContent || ''); SD_PROG.delete(0); SD_JOB.delete(0); renderConti(); return r && f; }), 'SD 진행바: 대기 중 · 걸린 시간 · 멈추기 · 마무리 중(§187)');
  await ev(() => { setSdp(0, ''); SDCOM.api = ''; saveSdCom(); SD_CONN.state = ''; SD_CONN.msg = ''; });
  // SD 작업 DB(sd-db.js): 은휘 블록(영역별 고정 · 가공 없음) · 표정 블록 · 쓰지 말 태그 · 톤 · 정물 · 사전
  await ev(() => { CUTS.splice(0, CUTS.length, '@준이 창가에 앉아 턱을 괸다. {중경}', '@준 "들어와."\n@준이 웃는다. {클로즈업} {감정 기쁨}', '탁자 위의 찻잔. {디테일}'); compute(false); DW_OPEN.add('base'); CT_TAB = 'info'; renderConti(); });
  await p.waitForTimeout(200); await ev(() => { window._cf = window.confirm; window.confirm = () => true; }); await p.click('#conti [data-sdkit="준"]'); await ev(() => { window.confirm = window._cf; }); await p.waitForTimeout(300);
  const kit = await ev(() => naiCuts().map(x => { const P = sdpOf(x), f = sdFin(x, P); return { P: P.id, E: f.E?.id, ad: sdAd(x, P).on, pos: f.pos, neg: f.neg, adPos: f.adPos, slots: f.slots, fixed: f.fixed }; }));
  assert(kit[0].fixed && kit[0].slots && kit[0].pos.includes(kit[0].slots.화면 + ',\n' + kit[0].slots.동작 + ',\n\n') && !/:1\.2\)/.test(kit[0].slots.동작) && /white sleeve lining, white pants,\n\(yellow sash:1\.5\), \(flat cloth belt:1\.2\)/.test(kit[0].pos) && /^<lora:checkpoint-e22_s286:0\.6> <lora:checkpoint-e32_s352:0\.2>,\n1boy, male focus, solo, \(mature male:1\.3\),\n\n\(short hair/.test(kit[0].pos) && /natural eyes,\npale skin, lean muscular, collarbone, \(abs:0\.8\),\n\n/.test(kit[0].pos) && /,\n\nsunlight, dramatic lighting, dark, low key,\n\(cold colors:0\.8\), \(high contrast:0\.8\),\n\nwebtoon, korean webtoon/.test(kit[0].pos) && /newest,?$/.test(kit[0].pos), '은휘 블록: 영역별 고정 순서(§188 메인 프롬) · 화면·동작 줄 · 동작 가중치 없음 · 허리까지 의상 ' + JSON.stringify(kit[0].pos));
  assert(/^pink robe, \(text:1\.4\)/.test(kit[0].neg) && /\(black outlines:1\.8\), \(cel shading:1\.8\), \(yellow collar:1\.4\), yellow trim$/.test(kit[0].neg) && kit[0].neg === await ev(() => SD_DB.kit.eunhwi.neg.trim()) && await ev(() => !document.querySelector('#conti [data-sdbase="준"][data-f="pos"]') && document.querySelectorAll('#conti .dw-base .sd-row.var').length === 5 && !!document.querySelector('#conti [data-sdkitown="준"]')), '은휘 블록: 고정 네거티브 그대로(§186) · 영역 표(고정/컷마다) · 직접 고치기');
  await ev(() => { CT_TAB = 'draw'; renderConti(); });
  assert(kit[1].E === 'talk' && /\(open mouth:0\.8\)/.test(kit[1].slots.표정) && kit[1].neg === kit[0].neg && /\(open mouth:0\.8\)/.test(kit[1].adPos), '대사 컷 → 살짝 입 벌린 웃음 블록 · 네거티브는 고정 그대로');
  assert(kit[2].P === 'still' && /^<lora:checkpoint-e22_s286:0\.6>, no humans/.test(kit[2].pos) && !/e32_s352|soft lining|detailed hair depiction/.test(kit[2].pos) && /^\(1boy:1\.4\), \(1girl:1\.4\), person, human, hand/.test(kit[2].neg), '정물: no humans · 인물 LoRA·트리거 빼고 · 사람 막기');
  // §188 영역 끝에 컷별 추가(이 컷만) · 프롬프트 보기의 영역 표에 추가 칸
  const add = await ev(() => { const x = naiCuts()[0]; setSdEdit(x.i, 'sdadd', { 표정: '(blush:0.5),', 조명: ' moonlight ' }); const f = sdFin(x, sdpOf(x)), rows = sdPosRows(f.K, f.slots, x.i), other = sdFin(naiCuts()[1], sdpOf(naiCuts()[1])).pos; setSdEdit(x.i, 'sdadd', null); return { pos: f.pos, inputs: (rows.match(/data-sdadd=/g) || []).length, other }; });
  assert(/, \(blush:0\.5\),\n\n/.test(add.pos) && /\(high contrast:0\.8\), moonlight,\n\nwebtoon/.test(add.pos) && add.inputs === 13 && !/moonlight/.test(add.other), '영역별 추가: 그 영역 끝에 붙음 · 이 컷만 ' + JSON.stringify(add));
  const ban = await ev(() => { const b = sdBaseOf('준'); SDBASE['준'] = { kit: 'eunhwi', own: true, pos: b.pos.replace('{표정}', '{표정}, talking, peach'), neg: b.neg }; const x = naiCuts()[0]; return sdFin(x, sdpOf(x)); });
  assert(/open mouth, \(smile:1\.2\)/.test(ban.pos) && /pink blossoms/.test(ban.pos) && !/talking|\bpeach\b/.test(ban.pos) && ban.note.some(t => /쓰지 말 태그/.test(t)), '쓰지 말 태그 자동 교체(talking → open mouth, (smile:1.2) · peach → pink blossoms)');
  await p.selectOption('#conti [data-sdopt="0"][data-f="sdtone"]', 'vivid'); await p.waitForTimeout(200);
  const tone = await ev(() => { const x = naiCuts()[0]; return sdFin(x, sdpOf(x)); });
  assert(!/defined shading|colored lineart/.test(tone.pos) && !/overexposed|washed out|cel shading/.test(tone.neg), '톤 보정 「색이 쨍함」');
  assert(await ev(() => !document.querySelector('#conti [data-f="sdcomp"],#conti [data-f="naicomp"]') && !SD_DB.comp), '구도 블록 없음(§186)');
  await ev(() => { DW_OPEN.add('dict'); CT_TAB = 'info'; renderConti(); }); await p.click('#conti [data-sddt="ban"]'); await p.fill('#conti [data-sddq]', 'talking'); await p.waitForTimeout(600);
  assert(await ev(() => { const r = document.querySelectorAll('#conti .dw-dtbl tbody tr'); return r.length === 1 && /말풍선/.test(r[0].textContent) && document.activeElement.matches('[data-sddq]'); }), 'SD 사전: 탭 · 검색(입력 중 포커스 유지)');
  await ev(() => { CT_TAB = 'draw'; renderConti(); });
  assert(await ev(() => SD_DB.dict.length > 150 && Object.keys(SD_DB.kit.eunhwi.expr).length === 8), 'DB 내용');
  // 그림 작업에서도 컷 수정(샷·앵글·감정·길이·칸 높이)
  await p.click('#conti .dcard[data-ct="0"] [data-ctedit="0"]'); await p.waitForSelector('#conti .dcard[data-ct="0"] .ct-edit');
  await p.selectOption('#conti .dcard[data-ct="0"] .ct-edit select[data-ctf="shot"]', '전경'); await p.waitForTimeout(300);
  assert(await ev(() => state.panels[0].shot === '전경' && /\{[^}]*전경/.test(CUTS[0]) && !document.querySelector('#conti .dcard [data-dwregen]') && !document.querySelector('#conti .dcard [data-ctregen]')), '그림 작업에서 컷 샷 고치기 → 씬 글에 반영 · 초안 다시 만들기 버튼 없음');
  await ev(() => { CT_EDIT.clear(); });
  await ev(() => { delete SDBASE['준']; saveSdBase(); DW_DQ = ''; });
  await p.click('#conti [data-cttab="prompt"]'); await p.waitForTimeout(300);
  assert(await ev(() => CT_TAB === 'prompt' && !!document.querySelector('#conti .ccard:not(.dcard)')), '프롬프트 탭으로 돌아옴');
  await ev(() => { localStorage.setItem('rough-ct-tab', 'prompt'); });
});
test('레퍼런스 필터(인물 수·시선)', async ({p, ev}) => {
  await ev(() => showView('webtoon')); await p.waitForTimeout(1200);
  await ev(() => selectPageCut([...document.querySelectorAll('#reader [data-slot-index]')][0])); await ev(() => document.querySelector('[data-at="ref"]')?.click()); await p.waitForTimeout(600);
  const n = async () => +(await ev(() => document.querySelector('.rf-count')?.textContent || '0')).replace(/[^\d]/g, '');
  const all = await n(); await p.selectOption('select[data-f="np"]', '2'); await p.waitForTimeout(300); const two = await n();
  await p.selectOption('select[data-f="gz"]', 'L'); await p.waitForTimeout(300); const gz = await n();
  assert(all > two && two > gz && gz > 0, `필터가 줄어듦 ${all} > ${two} > ${gz}`);
});
test('콘티 NovelAI: 화면에 보이는 대상을 컷마다 다르게 구성', async ({p, ev}) => {
  await ev(() => {
    CUTS.splice(0, CUTS.length,
      '빈 저택 복도에 달빛이 비친다. {설정}\n@에드가 "(화면 밖)여기로 와."',
      '준의 청동 거울 표면만 보인다. {인서트}',
      '@준의 손끝이 거울에 닿는다. {인서트}',
      '복도 끝 멀리 @에드가가 서 있다. {설정}',
      '섬광과 집중선. {효과만}',
      '@준은 놀라 @에드가를 돌아본다. {클로즈업}',
    );
    AIN[SCENES[SCUR].id] = {sig: 'old', cuts: [{n: 1, base: '1boy, portrait', chars: []}]};
    SCENES[SCUR].gen = 'nai'; compute(false);
    showView('layout');
  });
  await p.locator('#conti .ccard').first().waitFor();
  const cards = await ev(() => [...document.querySelectorAll('#conti .ccard')].map(c => ({
    meta: c.querySelector('.ct-beat small').textContent,
    prompts: [...c.querySelectorAll('.ct-prompt pre')].map(pre => pre.textContent),
  })));
  assert(cards.length === 6, '컷 수');
  assert(cards[0].meta.startsWith('배경 ·') && /^(no humans, scenery).*hallway.*moonlight/.test(cards[0].prompts[0]) && cards[0].prompts.length === 1, '화면 밖 화자와 구형 프롬프트 제외');
  assert(/^no humans, mirror, object focus/.test(cards[1].prompts[0]) && cards[1].prompts[0].includes('bronze') && cards[1].prompts.length === 1, '소유자 없이 소품과 재질');
  assert(cards[2].prompts[0].startsWith('hands focus, head out of frame') && cards[2].prompts.length === 1, '신체 디테일에서 외형 전체 제외');
  assert(/^indoors, hallway, scenery, wide shot/.test(cards[3].prompts[0]) && /^boy, far away/.test(cards[3].prompts[1]), '장소 먼저, 인물은 원경');
  assert(cards[4].prompts[0].startsWith('no humans, abstract background, radial lines') && cards[4].prompts.length === 1, '효과만 표시');
  assert(cards[5].prompts.length === 3 && cards[5].prompts[0].includes('face focus'), '인물마다 개별 캐릭터 칸');
  assert(await ev(() => {
    const output = RoughNAI.refine(naiRuleCuts()[0].o, {
      base: '1boy, portrait, black hair, stone floor',
      chars: [{name: '에드가', cell: 'A1', prompt: '1boy'}],
    });
    return output.base.includes('stone floor') && !/1boy|portrait|black hair/.test(output.base) && !output.chars.length;
  }), 'Claude 결과에도 배경 컷 초점 유지');
});
test('콘티: 컷 프롬프트 생성 중·완료가 버튼에 보임', async ({p, ev}) => {
  // claude.js를 가짜로 바꿔 응답을 늦춤(실제 API 키 없이)
  let release; const gate = new Promise(r => release = r); let fail = false;
  await p.route('**/claude.js', async route => { await gate; route.fulfill({contentType: 'text/javascript', body: fail
    ? "export async function refineNai(){const e=new Error('x');e.status=500;throw e}export function explain(){return '서버 오류'}"
    : "export async function refineNai(k,p,{onStatus}){onStatus&&onStatus('Claude가 쓰는 중');return {cuts:p.cuts?p.cuts.map(()=>({p:'test'})):[],model:'test'}}export function explain(){return 'x'}"}); });
  await ev(() => { setKey('sk-test', 'session'); showView('layout'); }); await p.waitForTimeout(800);
  await p.click('#conti [data-act=nairefine]'); await p.click('#refinedlg [data-r=go]'); await p.waitForTimeout(200);
  assert((await p.textContent('#conti [data-act=nairefine]')).includes('생성 중'), '생성 중 표시');
  assert(await p.isDisabled('#conti [data-act=nairefine]'), '생성 중에는 버튼 잠김');
  assert((await p.textContent('#conti .ct-naist')).length > 0, '진행 글자');
  release(); await p.waitForTimeout(500);
  assert((await p.textContent('#conti [data-act=nairefine]')).includes('생성 완료'), '생성 완료 표시');
  assert((await p.textContent('#conti .ct-naist')).includes('만들었어요'), '완료 글자');
  await p.waitForTimeout(4300);
  assert((await p.textContent('#conti [data-act=nairefine]')).trim() === '컷 프롬프트 생성', '4초 뒤 원래대로');
});
test('콘티: 컷 지우기 → 씬·편집에 반영 · Ctrl+Z', async ({p, ev}) => {
  await ev(() => showView('layout')); await p.waitForTimeout(800);
  const before = await ev(() => SCENES[SCUR].cuts.slice()); const n = await ev(() => state.panels.length);
  const slot = await ev(() => cutSlot(state.panels[1], 1));
  await p.click('#conti .ccard[data-ct="1"] [data-ctdel]'); await p.waitForTimeout(500);
  const after = await ev(() => SCENES[SCUR].cuts.slice());
  assert(after.length === before.length - 1 && !after.includes(before[slot]), '원고에서 그 컷이 빠짐');
  assert((await ev(() => document.querySelectorAll('#conti .ccard').length)) < n, '콘티 카드가 줄어듦');
  await p.click('.topnav [data-view=write]'); await p.waitForTimeout(500);
  assert((await ev(() => document.querySelectorAll('#cutlist li').length)) === after.length, '씬 화면 컷 수 반영');
  await ev(() => showView('webtoon')); await p.waitForTimeout(1200);
  assert((await ev(() => SCENES[SCUR].cuts.length)) === after.length, '편집 화면도 같은 원고');
  await ev(() => showView('layout')); await p.waitForTimeout(500);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(600);
  assert(JSON.stringify(await ev(() => SCENES[SCUR].cuts)) === JSON.stringify(before), 'Ctrl+Z로 되돌림');
});
test('구성안 → 설정집 제안 창 → 고른 대로 추가', async ({p, ev}) => {
  await ev(() => setKey('sk-test', 'session'));
  const n0 = await ev(() => [CHARS.length, LORE.length]);
  // 가짜 Claude 응답: 엑스트라 하녀(캐릭터 제안)와 시장 상인들(세계관 제안), 이미 있는 에드가는 걸러져야 함
  await ev(() => { window._fake = { findEntities: async () => ({ items: [
    { name: '하녀1', suggest: 'char', where: '2번 씬 「마차 소리」 2컷 — 떠나냐고 묻는 하녀', reason: '대사가 있음', body: 'female', aliases: '', look: '갈색 단발, 하녀복', cat: 'term', keys: '', desc: '', tags: '' },
    { name: '시장 상인들', suggest: 'lore', where: '1번 씬 배경', reason: '배경 무리', body: 'other', aliases: '', look: '', cat: 'faction', keys: '상인', desc: '광장 시장의 상인들', tags: 'merchants' },
    { name: '에드가', suggest: 'char', where: 'x', reason: 'x', body: 'male', aliases: '', look: '', cat: 'term', keys: '', desc: '', tags: '' } ] }), explain: e => String(e) };
    suggestEntities({ cards: [{ n: 1, title: 't', cuts: ['a'] }] }, () => {}, window._fake); });
  await p.waitForSelector('#entdlg[open]');
  assert((await ev(() => document.querySelectorAll('#entdlg .entl li').length)) === 2, '이미 있는 인물은 빠지고 2개');
  await p.click('#entdlg [data-r=go]'); await p.waitForTimeout(300);
  const n1 = await ev(() => [CHARS.length, LORE.length, CHARS.some(c => c.name === '하녀1'), LORE.some(l => l.name === '시장 상인들' && l.cat === 'faction')]);
  assert(n1[0] === n0[0] + 1 && n1[1] === n0[1] + 1 && n1[2] && n1[3], '캐릭터 1명·세계관 1개 추가');
  await p.reload(); await p.waitForTimeout(2000);
  assert(await ev(() => CHARS.some(c => c.name === '하녀1')), '저장됨');
});
test('콘티: 컷 비율 기준(작품별) 바꾸면 칸 길이가 따라감', async ({p, ev}) => {
  await ev(() => showView('layout')); await p.waitForTimeout(1500);
  const med = async () => ev(() => { const h = state.panels.map(c => c.h).sort((a, b) => a - b); return h[Math.floor(h.length / 2)]; });
  await p.selectOption('#conti [data-ratioref]', '이두나!'); await p.waitForTimeout(400); const a = await med();
  await p.selectOption('#conti [data-ratioref]', '호수의 백조'); await p.waitForTimeout(400); const b = await med();
  assert(a < b, `넓은 작품(${a}) < 세로 긴 작품(${b})`);
  await p.reload(); await p.waitForTimeout(2500); await ev(() => showView('layout')); await p.waitForTimeout(800);
  assert((await p.inputValue('#conti [data-ratioref]')) === '호수의 백조', '고른 기준이 남음');
});
test('콘티: 컷 하나 상세 수정(샷·감정) · 이 컷만 프롬프트 다시 생성', async ({p, ev}) => {
  let req = null;
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function refineNaiCut(k,p,n,r){window._req={n,r};return {cut:{n,base:'REGEN base',chars:[]},model:'test'}}export function explain(e){return String(e)}"}));
  await ev(() => { setKey('sk-test', 'session'); showView('layout'); }); await p.waitForTimeout(800);
  await p.click('#conti .ccard[data-ct="1"] [data-ctedit]'); await p.waitForTimeout(200);
  assert(await ev(() => !!document.querySelector('#conti .ct-edit[data-i="1"]')), '수정 칸 열림');
  await p.selectOption('#conti .ct-edit[data-i="1"] [data-ctf=shot]', '디테일'); await p.waitForTimeout(400);
  assert(await ev(() => state.panels[1].shot === '디테일'), '샷 바뀜');
  await p.selectOption('#conti .ct-edit[data-i="1"] [data-ctf=emo]', '분노'); await p.waitForTimeout(400);
  assert(await ev(() => state.panels[1].emo === '분노'), '감정 바뀜');
  await p.fill('#conti .ct-edit[data-i="1"] textarea', '역광으로'); await p.click('#conti [data-ctregen="1"]'); await p.waitForTimeout(800);
  assert(await ev(() => window._req && window._req.n === 2 && window._req.r === '역광으로'), '이 컷 번호와 요청을 보냄');
  assert((await p.textContent('#conti .ct-edit[data-i="1"] .ct-edst')).includes('새로 만들었어요'), '완료 표시');
  await p.click('#conti [data-ctauto="1"]'); await p.waitForTimeout(400);
  assert(await ev(() => state.panels[1].shot !== '디테일' || !Object.keys(state.panels[1].lock).length), '엔진 값으로 되돌림');
});
test('컷 프롬프트 생성: DB 근거 전송 · 빠진 컷 다시 받기 · 자동 보정 표시', async ({p, ev}) => {
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function refineNai(k,pl){window._pl=pl;return {cuts:pl.cuts.slice(1).map(c=>({n:c.n,base:'AI base, \\\"대사\\\", AI base',chars:[]})),props:[],actions:[],places:[],model:'test'}}" +
    "export async function refineNaiCuts(k,pl,ns){window._retry=ns;return {cuts:ns.map(n=>({n,base:'AI retry',chars:[]})),props:[],actions:[],places:[],model:'test'}}export function explain(e){return String(e)}"}));
  await ev(() => { setKey('sk-test', 'session'); showView('write'); CUTS.splice(0, CUTS.length, '@준이 복도를 달린다.', '@준이 멈춘다.', '@준 "왜?"'); saveScenes(); renderCuts(); cutChanged(); });
  await p.waitForTimeout(700); await ev(() => showView('layout')); await p.waitForTimeout(600);
  await p.click('#conti [data-act=nairefine]'); await p.click('#refinedlg [data-r=go]'); await p.waitForTimeout(1500);
  const pl = await ev(() => window._pl);
  assert(pl && pl.cuts.every(c => 'dbRef' in c && 'ruleDropped' in c), 'DB 근거·규칙 해석이 같이 감');
  assert(pl.cuts.every(c => c.gen === 'gpt'), '컷마다 생성 방식(gen)을 같이 보냄');
  assert(pl.cuts.some(c => c.dbRef && c.dbRef.id && typeof c.dbRef.text === 'string'), 'DB 원본 컷 내용');
  assert(JSON.stringify(await ev(() => window._retry)) === '[1]', '빠진 1번 컷만 다시 받음');
  assert(await ev(() => naiCuts().every(x => x.o.ai)), '모든 컷이 Claude 결과');
  assert(await ev(() => !!document.querySelector('#conti .tag.fix')), '자동 보정 표시');
  assert(await ev(() => !/대사/.test(naiCuts()[1].o.base) && naiCuts()[1].o.base.split('AI base').length === 2), '한글·중복 태그를 뺌');
});
test('#소품: 처음 적은 형태로 세계관에 고정 → 콘티 모든 컷에 같은 태그', async ({p, ev}) => {
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function refineNai(k,pl){window._pl=pl;return {cuts:pl.cuts.map(c=>({n:c.n,base:'AI base',chars:[]})),props:[{name:'회중시계',tags:'gold pocket watch, rose engraving'}],model:'test'}}export function explain(e){return String(e)}"}));
  await ev(() => { setKey('sk-test', 'session'); showView('write');
    CUTS.splice(0, CUTS.length, '@에드가 #회중시계(금색, 뚜껑에 장미 문양)를 꺼낸다. {디테일}', '#회중시계가 바닥에 떨어진다', '@준 "그 시계…"');
    saveScenes(); renderCuts(); cutChanged(); });
  await p.waitForTimeout(700);
  const it = await ev(() => { const e = LORE.find(x => x.name === '회중시계'); return e && [e.cat, e.desc, e.tags]; });
  assert(it && it[0] === 'item' && it[1] === '금색, 뚜껑에 장미 문양' && !it[2], '세계관 물건으로 등록, 형태 고정');
  const hl = await ev(() => [!!document.querySelector('.cuthl .h-prop'), !!document.querySelector('.cutparse .propfix')]);
  assert(hl[0] && hl[1], '글 강조 · 고정 표시');
  assert(await ev(() => state.panels.length && state.panels[1].props?.[0]?.name === '회중시계' && !state.panels[0].act.includes('#')), '컷 글에서 소품 읽음');
  await ev(() => { CUTS[1] = '#회중시계(은색)가 바닥에 떨어진다'; saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(600);
  assert(await ev(() => LORE.find(x => x.name === '회중시계').desc === '금색, 뚜껑에 장미 문양' && !!document.querySelector('.cutparse .propclash')), '다른 형태는 경고만, 처음 형태 유지');
  await ev(() => showView('layout')); await p.waitForTimeout(600);
  await p.click('#conti [data-act=nairefine]'); await p.click('#refinedlg [data-r=go]'); await p.waitForTimeout(1200);
  const pl = await ev(() => window._pl && [window._pl.props, window._pl.cuts.map(c => c.props)]);
  assert(pl && pl[0].length === 1 && pl[0][0].look === '금색, 뚜껑에 장미 문양' && pl[1][0][0] === '회중시계' && pl[1][1][0] === '회중시계', 'Claude에 소품과 컷별 소품 전달');
  const r = await ev(() => [LORE.find(x => x.name === '회중시계').tags, naiRuleCuts().slice(0, 2).map(x => x.o.base), !!ainFor() && ainFor().stale]);
  assert(r[0] === 'gold pocket watch, rose engraving', 'Claude가 정한 태그를 설정집에 고정');
  assert(r[1].every(b => b.includes('gold pocket watch, rose engraving')), '두 컷 모두 같은 소품 태그');
  assert(r[2] === false, '태그 저장 뒤에도 생성 결과가 최신');
  assert(await ev(() => document.querySelectorAll('#conti .ct-prop').length >= 2), '콘티 카드에 고정 소품 표시');
});
test('요소별 레이어: 배경·인물·소품 프롬프트 따로 → 넣은 그림이 편집 레이어로', async ({p, ev}) => {
  await ev(() => { showView('write');
    CUTS.splice(0, CUTS.length, '@에드가가 복도 의자에 앉아 #회중시계(금색)를 꺼낸다.', '@에드가가 복도 끝을 바라본다.', '@준 "누구세요?"', '@에드가가 복도 끝을 바라본다.');
    saveScenes(); renderCuts(); cutChanged(); });
  await p.waitForTimeout(600);
  await ev(() => { LORE.find(x => x.name === '회중시계').tags = 'gold pocket watch'; showView('layout'); }); await p.waitForTimeout(500);
  await p.click('#conti [data-layermode]'); await p.waitForTimeout(400);
  const rowsOf = () => ev(() => [...document.querySelectorAll('#conti .ccard[data-ct="0"] .ly-row')].map(r => [r.dataset.ly, r.dataset.key, [...r.querySelectorAll('pre')].map(x => x.textContent).join(' || ')]));
  let rows = await rowsOf();
  assert(rows.map(r => r[0]).join() === 'prop,char,bg', '소품·인물·배경 줄');
  assert(!rows[0][2] && rows[1][2].includes('gold pocket watch') && !/gold pocket watch|clock/.test(rows[2][2]), '꺼내 든 소품은 인물 레이어에 녹여 넣음');
  const bg = rows[2][2], ch = rows[1][2];
  assert(bg.startsWith('no humans, scenery') && !/1boy/.test(bg), '배경: 사람 없이');
  assert(ch.includes('white background') && !/hallway/.test(ch), '인물: 흰 배경에 인물만');
  await p.selectOption('#conti .ccard[data-ct="0"] [data-lyatt]', 'bg'); await p.waitForTimeout(300);
  rows = await rowsOf();
  assert(rows[2][2].includes('gold pocket watch') && !rows[1][2].includes('gold pocket watch'), '배경에 넣기로 바꾸면 배경 프롬프트로');
  await p.selectOption('#conti .ccard[data-ct="0"] [data-lyatt]', 'layer'); await p.waitForTimeout(300);
  rows = await rowsOf(); const pr = rows[0][2];
  assert(pr.includes('gold pocket watch') && pr.includes('white background') && !rows[1][2].includes('gold pocket watch') && !rows[2][2].includes('gold pocket watch'), '따로 레이어: 설정집 태그 그대로, 인물·배경에서는 뺌');
  // 흰 바탕에 빨간 네모 그림을 만들어 넣기
  const mk = `(async()=>{const c=document.createElement('canvas');c.width=80;c.height=100;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,80,100);g.fillStyle='#c00';g.fillRect(20,20,40,60);const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],'x.png',{type:'image/png'})})()`;
  await ev(`(async()=>{await layerPut(await ${mk},0,'char','에드가');await layerPut(await ${mk},0,'prop','회중시계');await layerPut(await ${mk},0,'bg','')})()`);
  await p.waitForTimeout(400);
  const r = await ev(async () => { const sid = SCENES[SCUR].id, LP = layerPlan(SCUR), ed = SCENES[SCUR].pageEdits[LP[0].slot];
    const a = charOf(LP[0], LP[0].chars[0], sid), im = await loadImg(a.src), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    return { ov: (ed.overlays || []).map(v => v.layer + ':' + v.key), corner: g.getImageData(0, 0, 1, 1).data[3], mid: g.getImageData(Math.floor(im.width / 2), Math.floor(im.height / 2), 1, 1).data[3],
      bg: IMG.lybg[lybId(sid, 0)]?.layerBg != null, same: LP[0].bg.key === LP[1].bg.key, bg1: !!IMG.lybg[lybId(sid, 1)] }; });
  assert(r.ov.includes('char:에드가') && r.ov.includes('prop:회중시계'), '컷 소재에 인물·소품 레이어');
  assert(r.corner === 0 && r.mid === 255, '흰 배경만 투명');
  assert(r.bg && (!r.same || r.bg1), '배경 등록 · 같은 장소 컷은 같은 배경');
  assert(await ev(() => document.querySelectorAll('#conti .ccard[data-ct="0"] .ly-prev img').length === 3), '미리보기에 세 레이어');
  // 같은 자세(1·4번 컷)는 인물 그림 하나를 같이 씀, 다른 자세 컷은 '다른 컷 그림 쓰기'로 고를 수 있음
  await ev(`(async()=>{await layerPut(await ${mk},1,'char','에드가')})()`); await p.waitForTimeout(300);
  const sh = await ev(() => { const LP = layerPlan(SCUR), ov = k => (SCENES[SCUR].pageEdits[LP[k].slot]?.overlays || []).find(v => v.layer === 'char' && v.key === '에드가')?.asset;
    return { same: LP[1].chars[0].pose === LP[3].chars[0].pose, diff: LP[0].chars[0].pose !== LP[1].chars[0].pose, a1: ov(1), a3: ov(3), a0: ov(0) }; });
  assert(sh.same && sh.a1 && sh.a1 === sh.a3, '같은 자세 컷은 같은 인물 그림');
  assert(sh.diff && sh.a0 !== sh.a1, '다른 자세는 따로');
  assert(await ev(() => !!document.querySelector('#conti .ccard[data-ct="0"] [data-lypick]')), '다른 컷 그림 고르기');
  // 기본 크기: 그림 비율·칸 높이에 맞춤(인물은 샷별 높이, 칸 아래에 붙임)
  const fit = await ev(() => { const L = layerPlan(SCUR)[1], v = SCENES[SCUR].pageEdits[L.slot].overlays.find(o => o.layer === 'char'), a = IMG.overlay[v.asset], F = RoughLayerFit[L.p.shot];
    const hf = v.scale / 100 * a.h / a.w / L.p.h; return {auto: v.auto, hf, bottom: v.y / 100 + hf / 2, F, w: a.w, h: a.h}; });
  assert(fit.auto && fit.F && Math.abs(fit.bottom - (fit.F.bottom)) < .02 && (Math.abs(fit.hf - fit.F.h) < .02 || fit.hf < fit.F.h), `인물 레이어: DB 실측 높이·아래끝에 맞춤 (${JSON.stringify(fit)})`);
  assert(fit.w < 80 && fit.h < 100, '흰 여백을 지운 뒤 투명 여백도 잘라 냄');
  await ev(() => showView('webtoon')); await p.waitForTimeout(1200);
  // 편집: 레이어를 눌러 고르고 끌어서 옮김
  await ev(() => { if (!pageEditing) document.querySelector('#wedit').click(); }); await p.waitForTimeout(600);
  const ovSel = '[data-overlay-layer="char"]';
  await p.locator(ovSel).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  const bb = await p.locator(ovSel + ' image').first().boundingBox();
  const before = await ev(sel => { const g = document.querySelector(sel), grp = g.closest('[data-slot-index]'); return {key: pageKey(grp), i: +g.dataset.overlay}; }, ovSel);
  const x0 = await ev(b => pageSettings(true, b.key).overlays[b.i].x, before);
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2 + 40, bb.y + bb.height / 2, {steps: 5}); await p.mouse.up(); await p.waitForTimeout(500);
  const after = await ev(b => { const L = pageSettings(true, b.key).overlays[b.i]; return [L.x, L.auto, window.RoughOverlayPanel.index, pageSelection]; }, before);
  assert(after[0] > x0 && !after[1], '끌어서 옮기면 위치가 바뀌고 자동 크기 표시가 빠짐');
  assert(after[2] === before.i && after[3] === before.key, '누른 레이어가 이미지 패널에서 골라짐');
  assert(await ev(() => !document.querySelector('[data-layercut]')), '흰색 자동 투명 선택창 없음');
  // 크기: 모서리 손잡이 끌기 · 상단 「레이어 크기」
  assert(await ev(() => !!document.querySelector('.ovh [data-ovh="br"]') && !!document.querySelector('[data-ctx="ovscale"]')), '고른 레이어에 모서리 손잡이·상단 레이어 크기');
  const s0 = await ev(b => pageSettings(true, b.key).overlays[b.i].scale, before);
  const hb = await p.locator('.ovh [data-ovh="br"]').boundingBox();
  await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await p.mouse.down(); await p.mouse.move(hb.x + 60, hb.y + 60, {steps: 6}); await p.mouse.up(); await p.waitForTimeout(500);
  const s1 = await ev(b => pageSettings(true, b.key).overlays[b.i].scale, before);
  assert(s1 > s0, `모서리를 끌면 레이어가 커짐 (${s0}→${s1})`);
  await ev(() => { const r = document.querySelector('[data-ctx="ovscale"]'); r.value = 40; r.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForTimeout(400);
  assert(await ev(b => pageSettings(true, b.key).overlays[b.i].scale === 40, before), '상단 레이어 크기로 바꿈');
  assert(await ev(() => !!document.querySelector('[data-overlay-layer="char"][data-label^="인물 에드가"]') && !!document.querySelector('[data-overlay-layer="prop"]')), '편집 화면에 레이어로 그려짐');
  // 레이어를 끄면 편집·씬 미리보기가 한 컷 그림으로(레이어 배경이 한 컷 그림을 덮어쓰지 않음)
  const single = await ev(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 60; c.getContext('2d').fillStyle = '#0a0'; c.getContext('2d').fillRect(0, 0, 60, 60);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg')); await attachCut(new File([b], 's.jpg', {type: 'image/jpeg'}), 0); return IMG.cut[cutId(SCENES[SCUR].id, 0)].src; });
  await ev(() => setLayerMode(false)); await p.waitForTimeout(800);
  const off = await ev(() => [document.querySelectorAll('[data-overlay-layer]').length, document.querySelectorAll('[data-layer-bg]').length, cutImg(SCUR, 0, state.panels[0])?.src]);
  assert(off[0] === 0 && off[1] === 0 && off[2] === single, '끄면 레이어 없이 한 컷 그림');
  await ev(() => setLayerMode(true)); await p.waitForTimeout(800);
  const on = await ev(() => [document.querySelectorAll('[data-overlay-layer]').length, cutImg(SCUR, 0, state.panels[0])?.layerBg != null, IMG.cut[cutId(SCENES[SCUR].id, 0)].src]);
  assert(on[0] > 0 && on[1] && on[2] === single, '켜면 레이어 배경·레이어로, 한 컷 그림은 그대로 보관');
  await ev(() => setLayerMode(false));
});
test('회차마다 등장인물 따로 · 설정한 인물은 보관함에 자동 → 다른 회차에서 불러오기', async ({p, ev}) => {
  await ev(() => { CHARS.push({name: '리나', aliases: '', body: 'female', look: '은발 단발, 검은 망토'}); saveChars(); }); await p.waitForTimeout(900);
  const a = await ev(() => { const L = LIB.find(x => x.name === '리나'); return L && [L.look, (L.eps || []).length, LIB.some(x => x.name === '에드가')]; });
  assert(a && a[0] === '은발 단발, 검은 망토' && a[1] === 1 && a[2], '설정한 인물이 보관함에 자동으로(나온 회차 기록)');
  await ev(() => { CHARS.find(c => c.name === '리나').look = '은발 단발, 붉은 망토'; saveChars(); }); await p.waitForTimeout(900);
  assert(await ev(() => LIB.filter(x => x.name === '리나').length === 1 && LIB.find(x => x.name === '리나').look === '은발 단발, 붉은 망토'), '고치면 보관함도 갱신');
  const ep1 = await ev(() => RoughEpisodes.cur.id);
  await ev(() => { setTimeout(() => RoughEpisodes.add(), 0); }); await p.waitForTimeout(3000);
  assert(await ev(() => RoughEpisodes.cur.id) !== ep1, '새 회차');
  assert(await ev(() => CHARS.some(c => c.name === '리나')), '새 회차는 지금 인물로 시작');
  await ev(() => { CHARS.splice(CHARS.findIndex(c => c.name === '리나'), 1); CHARS.push({name: '카이', aliases: '', body: 'male', look: '흑발, 안경'}); saveChars(); }); await p.waitForTimeout(900);
  await ev(id => { setTimeout(() => RoughEpisodes.go(id), 0); }, ep1); await p.waitForTimeout(3000);
  const b = await ev(() => [RoughEpisodes.cur.id, CHARS.map(c => c.name)]);
  assert(b[0] === ep1 && b[1].includes('리나') && !b[1].includes('카이'), '1화로 돌아오면 1화 인물 그대로');
  assert(await ev(() => { const L = LIB.find(x => x.name === '카이'); return !!L && (L.eps || []).length === 1; }), '2화 인물도 보관함에');
  await ev(() => showView('chars')); await p.waitForTimeout(500);
  const kai = await ev(() => LIB.find(x => x.name === '카이').id);
  await p.click(`#libgrid [data-libuse="${kai}"]`); await p.waitForTimeout(400);
  assert(await ev(() => CHARS.some(c => c.name === '카이' && c.look === '흑발, 안경')), '보관함에서 이 회차로 불러오기');
});
test('레이어: 두 인물이 함께 나오면 각자 + 함께(상호작용) 레이어', async ({p, ev}) => {
  await ev(() => { showView('write'); CUTS.splice(0, CUTS.length, '@에드가가 @준을 껴안는다.', '@준이 창가에 서 있다.'); saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(700);
  await ev(() => { showView('layout'); setLayerMode(true); }); await p.waitForTimeout(500);
  const L = await ev(() => { const x = layerPlan(SCUR); return x.map(l => ({g: l.group && {names: l.group.names, blocks: l.group.blocks.map(b => b.text), inter: l.group.interact}, chars: l.chars.map(c => c.prompt)})); });
  assert(L[0].g && L[0].g.names.length === 2 && L[0].g.inter.includes('hug') && /1boy/.test(L[0].g.blocks[0]) && /1girl/.test(L[0].g.blocks[0]) && L[0].g.blocks.length === 3, '함께: 인원·상호작용 + 인물 칸 둘');
  assert(L[0].chars.length === 2 && L[0].chars.every(c => !/\bhug\b/.test(c)), '개별 인물에는 상호작용 태그 없음');
  assert(!L[1].g, '혼자 나오는 컷은 함께 레이어 없음');
  assert(await ev(() => !!document.querySelector('#conti .ccard[data-ct="0"] .ly-row[data-ly="group"]')), '콘티에 함께 줄');
  const mk = `(async()=>{const c=document.createElement('canvas');c.width=80;c.height=100;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,80,100);g.fillStyle='#c00';g.fillRect(20,20,40,60);const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],'x.png',{type:'image/png'})})()`;
  await ev(`(async()=>{const l=layerPlan(SCUR)[0];await layerPut(await ${mk},0,'char','준');await layerPut(await ${mk},0,'group',l.group.key)})()`); await p.waitForTimeout(400);
  const ov = await ev(() => (SCENES[SCUR].pageEdits[layerPlan(SCUR)[0].slot].overlays || []).map(v => v.layer + ':' + v.key));
  assert(ov.some(v => v.startsWith('group:')) && !ov.some(v => v.startsWith('char:')), '함께 그림을 넣으면 그 컷은 개별 인물 대신 함께 그림');
  await ev(() => setLayerMode(false));
});
test('레이어: 흰색 자동 투명(테두리 흰 배경 + 안쪽 완전 흰 빈틈, 작은 흰 점은 남김)', async ({p, ev}) => {
  const a = await ev(() => { const c = document.createElement('canvas'); c.width = 100; c.height = 100; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#c00'; g.fillRect(10, 10, 80, 80); g.fillStyle = '#fff'; g.fillRect(30, 30, 40, 40); g.fillRect(14, 14, 3, 3);
    g.fillStyle = '#f0eee8'; g.fillRect(75, 75, 10, 10);
    const d = whiteCutout(g.getImageData(0, 0, 100, 100), 100, 100), A = (x, y) => d.data[(y * 100 + x) * 4 + 3];
    return [A(3, 3), A(50, 50), A(15, 15), A(20, 20), A(80, 80)]; });
  assert(a[0] === 0, '테두리 흰 배경 투명');
  assert(a[1] === 0, '안쪽 완전 흰 빈틈도 투명');
  assert(a[2] === 255, '작은 흰 점(하이라이트)은 남김');
  assert(a[3] === 255 && a[4] === 255, '그림과 안쪽의 연한 색(완전 흰색 아님)은 남김');
});
test('레이어: 소품은 나온 컷에만 · 소품 중심 컷에도 인물 레이어', async ({p, ev}) => {
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function refineNai(k,pl){return {cuts:pl.cuts.map(c=>({n:c.n,base:'gold pocket watch, golden pocket watch with chain, indoors',chars:[]})),props:[],model:'test'}}export function explain(e){return String(e)}"}));
  await ev(() => { setKey('sk-test', 'session'); showView('write');
    CUTS.splice(0, CUTS.length, '@준이 #회중시계(금색)를 꺼낸다. {디테일}', '@준이 창가로 다가간다.', '@에드가가 책상 앞에 선다.');
    saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(700);
  await ev(() => { LORE.find(x => x.name === '회중시계').tags = 'gold pocket watch'; LORE.push({id: 'lbook', name: '책', cat: 'item', keys: '', desc: '낡은 책', tags: 'old book'}); showView('layout'); }); await p.waitForTimeout(500);
  await p.click('#conti [data-act=nairefine]'); await p.click('#refinedlg [data-r=go]'); await p.waitForTimeout(1200);
  await ev(() => setLayerMode(true)); await p.waitForTimeout(500);
  const r = await ev(() => layerPlan(SCUR).map(L => ({props: L.props.map(x => x.name), chars: L.chars.map(c => c.name), bg: L.bg.prompt, base: naiCuts()[L.i].o.base})));
  assert(r[0].chars.includes('준'), '소품 중심(디테일) 컷에도 인물 레이어');
  assert(r[0].props.join() === '회중시계' && !r[1].props.length && !r[2].props.length, '소품은 #으로 적은 컷에만(책상≠책)');
  assert(!/pocket watch/.test(r[1].base) && !/pocket watch/.test(r[2].base) && !/pocket watch/.test(r[1].bg), 'Claude가 옮겨 적은 소품 태그도 다른 컷에서 뺌');
  await ev(() => { const LP = layerPlan(SCUR), ed = SCENES[SCUR].pageEdits[LP[2].slot] ||= {}; ed.overlays = [{asset: 'overlay:x', layer: 'prop', key: '회중시계'}, {asset: 'overlay:mine'}]; syncLayers(SCUR); });
  assert(await ev(() => { const ov = SCENES[SCUR].pageEdits[layerPlan(SCUR)[2].slot].overlays; return ov.length === 1 && !ov[0].layer; }), '컷에 없는 소품 레이어는 빼고 직접 넣은 소재는 둠');
  await ev(() => setLayerMode(false));
});
test('프롬프트에 앵글×감정 · 감정 강도 가중치 · 씬 무드', async ({p, ev}) => {
  await ev(() => { showView('write'); CUTS.splice(0, CUTS.length, '밤, 복도. {설정}', '@에드가가 @준을 내려다본다. {로우앵글, 감정 결의}', '@준이 혼자 남아 고개를 떨군다. {하이앵글, 감정 쓸쓸}'); saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(700);
  await ev(() => showView('layout')); await p.waitForTimeout(500);
  const c = await ev(() => naiCuts().map(({p, o}) => [p.ang, p.emo, p.i, o.base, o.chars.map(x => x.prompt).join(' | ')]));
  assert(/from below/.test(c[1][3]) && /looking down at viewer|imposing|dramatic perspective/.test(c[1][3]), '로우앵글+결의: 위압 구도');
  assert(/from above/.test(c[2][3]) && /looking up|alone/.test(c[2][3]), '하이앵글+쓸쓸: 작고 외로운 구도');
  assert(c.every(x => !/\bbright\b|high key/.test(x[3])), '밤 장면에 밝은 톤 없음');
  const mood = await ev(() => sceneMoodOf(SCUR));
  await p.selectOption('#conti [data-scenemood]', '설렘'); await p.waitForTimeout(300);
  const c2 = await ev(() => naiCuts().map(({o}) => o.base));
  assert(c2.every(b => b.includes('warm colors') && b.includes('pastel colors')), '씬 무드를 고르면 모든 컷에 같은 색감');
  assert(await ev(() => naiPayload().sceneMood.emotion === '설렘'), 'Claude에도 씬 무드 전달');
  await p.selectOption('#conti [data-scenemood]', ''); await p.waitForTimeout(200);
  assert(await ev(() => !SCENES[SCUR].mood) && typeof mood === 'string', '자동으로 되돌림');
  await ev(() => { CUTS[1] = '@에드가가 @준을 내려다본다. {로우앵글, 감정 분노}'; saveScenes(); compute(false); });
  const strong = await ev(() => state.panels[1].i >= 2 ? /1\.(15|3)::/.test(naiCuts()[1].o.chars.map(x => x.prompt).join(' ')) : true);
  assert(strong, '강한 감정은 표정 가중치');
});
test('프롬프트에 동작: 달리기·칼 뽑기·무릎 꿇기 → 태그, 모르는 동작은 알림', async ({p, ev}) => {
  await ev(() => { showView('write'); CUTS.splice(0, CUTS.length, '@에드가가 나무 사이를 달린다. {전경}', '@에드가가 칼을 뽑아 든다.', '@준이 무릎을 꿇고 소리친다.', '@준이 조용히 숨을 고른다.'); saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(700);
  await ev(() => showView('layout')); await p.waitForTimeout(500);
  const c = await ev(() => naiCuts().map(({o}) => [o.chars.map(x => x.prompt).join(' | ') + ' ' + (o.layerCast || []).map(x => x.prompt).join(' | '), o.missAct]));
  assert(/\brunning\b/.test(c[0][0]), '달린다 → running');
  assert(/unsheathing|holding sword/.test(c[1][0]), '칼을 뽑는다 → unsheathing');
  assert(/kneeling/.test(c[2][0]) && /shouting/.test(c[2][0]), '무릎 꿇고 소리친다 → kneeling, shouting');
  assert(c[3][1] && await ev(() => !!document.querySelector('#conti .ccard[data-ct="3"] .ct-miss')), '사전에 없는 동작은 카드에 알림');
});
test('소품이 빛·연기의 출처로만 나오면 화면 밖(효과만) · 칩으로 직접 바꾸기', async ({p, ev}) => {
  await ev(() => { showView('write'); CUTS.splice(0, CUTS.length, '@준이 #조마경(둥근 청동 거울)을 들어 비춘다.', '#조마경에서 쏟아진 빛줄기가 @준의 등을 덮친다.', '@준이 #조마경을 떠올린다.'); saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(700);
  await ev(() => { LORE.find(x => x.name === '조마경').tags = 'bronze mirror, round mirror'; showView('layout'); }); await p.waitForTimeout(500);
  const c = await ev(() => naiCuts().map(({o}) => [o.base, (o.props || []).map(x => x.name).join(), (o.propsOff || []).map(x => x.why).join()]));
  assert(/bronze mirror/.test(c[0][0]) && c[0][1] === '조마경', '들고 비추면 보임');
  assert(!/mirror/.test(c[1][0]) && /light rays/.test(c[1][0]) && c[1][2] === 'source', '빛줄기의 출처면 거울은 빼고 빛만');
  assert(!/mirror/.test(c[2][0]) && c[2][2] === 'absent', '떠올리기만 하면 안 보임');
  assert(await ev(() => naiPayload().cuts[1].offscreen[0].name === '조마경' && !naiPayload().cuts[1].props.length), 'Claude에 화면 밖 소품 전달');
  await p.click('#conti .ccard[data-ct="1"] [data-propvis]'); await p.waitForTimeout(300);
  assert(await ev(() => /bronze mirror/.test(naiCuts()[1].o.base)), '칩을 누르면 화면에 보이게');
  await p.click('#conti .ccard[data-ct="1"] [data-propvis]'); await p.waitForTimeout(300);
  assert(await ev(() => !/mirror/.test(naiCuts()[1].o.base) && !SCENES[SCUR].pageEdits[1]?.propAttach), '다시 누르면 자동(글에서 판단)으로');
});
test('배운 동작: Claude가 옮긴 새 동작을 규칙 사전에 쌓음 · 자동 생성', async ({p, ev}) => {
  await p.route('**/claude.js', route => route.fulfill({contentType: 'text/javascript', body:
    "export async function refineNai(k,pl){window._calls=(window._calls||0)+1;window._pl=pl;return {cuts:pl.cuts.map(c=>({n:c.n,base:'AI',chars:[]})),props:[],actions:[{ko:'하늘을 우러르다',tags:'looking up at sky'},{ko:'Edgar',tags:'x'}],model:'test'}}export function explain(e){return String(e)}"}));
  await ev(() => { setKey('sk-test', 'session'); showView('write'); CUTS.splice(0, CUTS.length, '@준이 하늘을 우러른다.', '@준이 달린다.'); saveScenes(); renderCuts(); cutChanged(); }); await p.waitForTimeout(700);
  await ev(() => showView('layout')); await p.waitForTimeout(500);
  assert(await ev(() => !!naiCuts()[0].o.missAct && naiPayload().cuts[0].missingAction && /running/.test(naiPayload().cuts[1].ruleActions)), 'Claude에 규칙이 찾은 동작·못 찾은 동작 전달');
  await p.click('#conti [data-act=nairefine]'); await p.click('#refinedlg [data-r=go]'); await p.waitForTimeout(1200);
  const L = await ev(() => [LEARNED.map(x => x.ko), NAI.poseTags('리나가 하늘을 우러른 채 웃는다')]);
  assert(L[0].includes('하늘을 우러르다') && !L[0].includes('Edgar'), '새 동작만 배움(영문·고유명사 거름)');
  assert(L[1].includes('looking up at sky'), '배운 동작은 활용형까지 규칙 사전에');
  assert(await ev(() => document.querySelector('#conti [data-act="learned"]').textContent.includes('1')), '배운 동작 수 표시');
  // 자동 생성: 켜고 씬 글을 바꾸면 콘티에서 한 번 자동으로
  const c0 = await ev(() => window._calls);
  await p.click('#conti [data-naiauto]'); await ev(() => { CUTS[1] = '@준이 넘어진다.'; saveScenes(); compute(false); renderNai(); }); await p.waitForTimeout(2600);
  assert(await ev(c => window._calls === c + 1 && !ainFor().stale, c0), '자동 생성: 바뀐 씬을 한 번 만듦');
  await p.waitForTimeout(2000);
  assert(await ev(c => window._calls === c + 1, c0), '최신이면 다시 안 부름');
  await ev(() => { NAI_AUTO = false; localStorage.setItem('rough-nai-auto', '0'); });
  // 따로 보관: 파일로 내보내기 → 지운 뒤 가져오기
  await p.click('#conti [data-act="learned"]'); await p.waitForSelector('#learndlg[open]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#learndlg [data-r=exp]')]);
  const file = await dl.path(); const txt = require('fs').readFileSync(file, 'utf8');
  assert(JSON.parse(txt).type === 'rough-actions' && txt.includes('하늘을 우러르다'), '배운 동작 파일로 내보내기');
  await p.click('#learndlg [data-learndel="하늘을 우러르다"]'); await p.waitForTimeout(200);
  assert(await ev(() => !LEARNED.length && !NAI.poseTags('하늘을 우러른다').includes('looking up at sky')), '지우면 규칙 사전에서도 빠짐');
  await p.setInputFiles('#learndlg [data-r=imp]', file); await p.waitForTimeout(400);
  assert(await ev(() => LEARNED.some(x => x.ko === '하늘을 우러르다') && NAI.poseTags('하늘을 우러른다').includes('looking up at sky')), '파일에서 가져오기');
  assert(await ev(() => !!document.querySelector('#learndlg .hint code')), '도구에 넣는 방법 안내');
});
test('상단 저장(보관함)·초기화 → 불러오기로 되돌림', async ({p, ev}) => {
  const before = await ev(() => JSON.stringify(SCENES.map(s => s.cuts)));
  await p.click('#wdraft'); await p.fill('#drname', '테스트 저장'); await p.click('#draftdlg [data-dr=save]'); await p.waitForTimeout(500);
  assert((await ev(() => [...document.querySelectorAll('#draftdlg .drl li b')].map(b => b.textContent))).includes('테스트 저장'), '보관함에 생김');
  await p.click('#draftdlg [data-dr=x]');
  await p.click('#wreset'); await p.waitForTimeout(2500);
  assert(await ev(() => SCENES.length === 1 && SCENES[0].cuts.join('') === '' && CHARS.length === 0), '초기화됨');
  await p.click('#wdraft'); await p.waitForTimeout(400);
  const names = await ev(() => [...document.querySelectorAll('#draftdlg .drl li b')].map(b => b.textContent));
  assert(names.some(n => n.startsWith('초기화 전')), '초기화 전 자동 보관');
  await ev(() => [...document.querySelectorAll('#draftdlg .drl li')].find(li => li.querySelector('b').textContent === '테스트 저장').querySelector('[data-dr=load]').click());
  await p.waitForTimeout(2800);
  assert((await ev(() => JSON.stringify(SCENES.map(s => s.cuts)))) === before, '불러오면 원래 원고');
});
test('판정 화면: 큐·선택지 설명·그림 분석', async ({p, ev}) => {
  await p.click('#gReview'); await p.waitForTimeout(1500);
  assert(await ev(() => /\/\d{3,}/.test(document.querySelector('.rvn')?.textContent || '')), '판정 수');
  assert(await ev(() => !!document.querySelector('.rvdef')?.textContent), '선택지 설명');
  assert(await ev(() => !!document.querySelector('.rvwhy')), '모델 판단 문장');
});
test('초기화: 캐릭터·세계관·구성·씬 → 되돌리기', async ({p, ev}) => {
  await ev(() => showView('chars')); await p.waitForTimeout(300);
  const n0 = await ev(() => CHARS.length); assert(n0 > 0, '처음 등장인물');
  await p.click('#v-chars [data-reset=chars]'); await p.waitForTimeout(200);
  assert((await ev(() => CHARS.length)) === 0, '캐릭터 비움');
  assert((await ev(() => document.querySelector('#v-chars [data-reset]').textContent)) === '되돌리기', '되돌리기로 바뀜');
  await p.click('#v-chars [data-reset=chars]'); await p.waitForTimeout(200);
  assert((await ev(() => CHARS.length)) === n0, '캐릭터 되돌림');
  await ev(() => showView('world')); await p.waitForTimeout(300);
  await p.click('#v-world [data-reset=world]'); await p.waitForTimeout(200);
  assert(await ev(() => !WORLD.name && LORE.length === 0), '세계관 비움');
  await p.click('#v-world [data-reset=world]'); await p.waitForTimeout(200);
  assert(await ev(() => !!WORLD.name && LORE.length > 0), '세계관 되돌림');
  await ev(() => showView('plan')); await p.waitForTimeout(1200);
  await p.fill('#plan-form [name=cutCount]', '42'); await p.dispatchEvent('#plan-form', 'change'); await p.waitForTimeout(200);
  await p.click('#v-plan [data-reset=plan]'); await p.waitForTimeout(300);
  assert((await p.inputValue('#plan-form [name=cutCount]')) !== '42', '구성 설정 처음 상태');
  await p.click('#v-plan [data-reset=plan]'); await p.waitForTimeout(300);
  assert((await p.inputValue('#plan-form [name=cutCount]')) === '42', '구성 되돌림');
  await ev(() => showView('write')); await p.waitForTimeout(500);
  const before = await ev(() => JSON.stringify(SCENES.map(s => s.cuts)));
  await p.click('#v-write [data-reset=scenes]'); await p.waitForTimeout(600);
  assert(await ev(() => SCENES.length === 1 && SCENES[0].cuts.join('') === ''), '씬 비움');
  await p.click('#v-write [data-reset=scenes]'); await p.waitForTimeout(600);
  assert((await ev(() => JSON.stringify(SCENES.map(s => s.cuts)))) === before, '씬 되돌림');
  await p.reload(); await p.waitForTimeout(2200);
  assert((await ev(() => JSON.stringify(SCENES.map(s => s.cuts)))) === before, '되돌린 씬이 저장돼 있음');
});
test('구성: 다시 생성 → 방향 입력 칸 · Esc 닫기 · 적은 말 남음', async ({p, ev}) => {
  await ev(() => { const card = n => ({id: 'c' + n, n, title: n + '번 씬', cutCount: 2, cuts: ['컷 하나', '컷 둘'], locked: false, role: '', turn: '', ending: ''});
    localStorage.setItem('rough-composition-v1', JSON.stringify({mode: 'webtoon', webtoon: {form: {}, draft: {summary: '요약', cards: [card(1), card(2)]}}, marketing: {form: {}, draft: null}})); });
  await p.reload(); await p.waitForTimeout(2200); await ev(() => showView('plan')); await p.waitForTimeout(1500);
  await p.click('#pc-1 [data-do=regen]'); await p.waitForTimeout(200);
  assert(await ev(() => !!document.querySelector('#pc-1 .pc-ask textarea') && document.activeElement.matches('.pc-ask textarea')), '입력 칸이 열리고 커서가 감');
  await p.keyboard.press('Escape'); assert(await ev(() => !document.querySelector('.pc-ask')), 'Esc로 닫힘');
  await p.click('#pc-1 [data-do=regen]'); await p.keyboard.type('대사를 줄이고 반전으로'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  assert(await ev(() => !document.querySelector('.pc-ask')), 'Enter로 보냄');
  assert(await ev(() => JSON.parse(localStorage.getItem('rough-composition-v1')).webtoon.draft.cards[0].ask === '대사를 줄이고 반전으로'), '적은 말이 카드에 저장');
  await ev(() => document.querySelector('#keydlg, dialog[open]')?.close?.());
  await p.click('#pc-1 [data-do=regen]'); await p.waitForTimeout(200);
  assert((await p.inputValue('#pc-1 .pc-ask textarea')) === '대사를 줄이고 반전으로', '다음에 열면 채워져 있음');
});
test('다크 모드: 시스템 다크에서 data-scheme=dark', async ({b, url}) => {
  const p = await b.newPage({colorScheme: 'dark'}); await p.goto(url); await p.waitForTimeout(1200);
  assert(await p.evaluate(() => document.documentElement.dataset.scheme === 'dark'), 'data-scheme');
  await p.close();
});
test('저장 공간이 차면 IndexedDB로 → 다시 열 때 복원', async ({p, ev}) => {
  await ev(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rough-scenes') { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return o.call(this, k, v); }; SCENES[0].title = 'IDB테스트'; saveScenes(); flushScenes(); });
  await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(3000);
  assert(await ev(() => SCENES[0].title === 'IDB테스트'), 'IndexedDB에서 원고 복원');
});
test('씬 그림 캐시가 새로 그린 것과 같음(?sacheck)', async ({b, url}) => {
  const p = await b.newPage(); const warn = []; p.on('console', m => { if (/mismatch/.test(m.text())) warn.push(m.text()); });
  await p.goto(url + '?sacheck'); await p.waitForTimeout(2000); await p.evaluate(() => showView('webtoon')); await p.waitForTimeout(1500);
  await p.evaluate(() => { const st = pageSettings(true, '0:0'); st.gap = 120; saveScenes(); renderWebtoon(); renderWebtoon(); });
  await p.waitForTimeout(500); assert(!warn.length, warn.join(' / ')); await p.close();
});

// ---------- 실행 ----------
(async () => {
  const only = process.argv[2]; const srv = await serve(); const url = `http://localhost:${srv.address().port}/rough/index.html`;
  const b = await chromium.launch(); let fail = 0;
  for (const t of T.filter(t => !only || t.name.includes(only))) {
    const ctx = await b.newContext({viewport: {width: 1440, height: 900}}); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    const t0 = Date.now();
    try {
      await p.goto(url); await p.waitForTimeout(2200);
      await p.evaluate(() => localStorage.setItem('rough-coach', '{"start":1,"cut":1,"letter":1}'));
      await t.fn({p, b, url, ev: (f, a) => p.evaluate(f, a)});
      assert(!errs.length, '페이지 오류: ' + errs.join(' / '));
      console.log(`✓ ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    } catch (e) { fail++; console.log(`✗ ${t.name}\n    ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(fail ? `실패 ${fail}개` : '모두 통과'); process.exit(fail ? 1 : 0);
})();
