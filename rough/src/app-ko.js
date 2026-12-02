
// ---------- §193 한글 → 단보루 태그 번역 — 그림 작업(영역 「+ 추가」 칸 · 「한글로 태그 넣기」)과 인페인트 프롬프트 ----------
// 사전: ① sd-db.js 은휘 태그 사전(작가가 고른 태그 · 먼저) ② rough/danbooru-ko.js(단보루 태그 한국어 DB, tools/fetch_danbooru_tags.py) — 처음 쓸 때만 불러옴
// 규칙: 쉼표로 나눈 조각마다 — 한글이 없으면 그대로 · (한글:1.2) 가중치는 유지 · 한국어 이름이 같으면 → 키워드가 같으면 → 띄어 쓴 낱말마다 → 못 찾으면 그대로 두고 알려 줌
var KO_IDX=null,KO_LOAD=null;
const koHas=s=>/[가-힣]/.test(s);
const koNorm=s=>String(s||'').toLowerCase().replace(/[\s·_\-]+/g,'');
function koLoad(){if(KO_IDX)return Promise.resolve(KO_IDX);if(KO_LOAD)return KO_LOAD;
  KO_LOAD=new Promise(ok=>{const done=()=>{KO_IDX=koBuild();ok(KO_IDX)};if(window.DANBOORU_KO)return done();const s=document.createElement('script');s.src='danbooru-ko.js';s.onload=done;s.onerror=()=>{toast('단보루 태그 DB(danbooru-ko.js)를 못 불러왔어요 · 은휘 태그 사전만 써요');done()};document.head.appendChild(s)});return KO_LOAD}
function koBuild(){const name=new Map(),kw=new Map(),put=(M,k,v)=>{if(!k||!/[a-z0-9]/i.test(v.t))return;const o=M.get(k);if(!o||v.n>o.n)M.set(k,v)};
  const base=new Map();
  for(const r of window.DANBOORU_KO||[]){const v={t:r[0],ko:r[1],n:r[5]||0};put(name,koNorm(r[1]),v);const b=r[1].replace(/\s*\([^)]*\)\s*$/,'');if(b!==r[1])put(base,koNorm(b),v);if(r[3]!==1){const w0=String(r[2]||'').split(',')[0];put(kw,koNorm(w0),v)}}  // 키워드는 맨 앞 하나만(뒤쪽은 연상어라 엉뚱해짐) · 작품·캐릭터 이름은 키워드로 안 맞춤
  for(const[k,v]of base)if(!name.has(k))name.set(k,v);  // 「브이 (손동작)」 → 「브이」도
  // 은휘 태그 사전은 우선(게시물 수 대신 아주 큰 값) — 「효과」 칸의 쉼표 조각을 이름으로
  for(const d of SDK().dict||[]){if(/네거티브/.test(d[0]))continue;const tags=sdTags(d[1]),ws=String(d[2]||'').split(/[,·]/);if(!tags.length)continue;ws.forEach((w,j)=>put(name,koNorm(w),{t:tags[ws.length===tags.length?j:0],ko:w,n:1e12,own:true}))}  // 네거티브 묶음은 빼고 · 한글 조각 수 = 태그 수면 짝 맞춤
  for(const[k,t]of Object.entries(KO_FIX))put(name,koNorm(k),{t,ko:k,n:1e13,own:true})
  return{name,kw}}
const koEsc=t=>t.replace(/([()])/g,'\\$1');  // SD에서 괄호는 가중치 문법이라 태그 안 괄호는 \( \)
// 흔한 낱말인데 DB 이름이 달라 엉뚱하게 맞던 것(직접 고름)
const KO_FIX={소녀:'1girl',소년:'1boy',여자:'1girl',남자:'1boy','여자 둘':'2girls','남자 둘':'2boys',머리:'hair',머리카락:'hair',앉은:'sitting',앉아:'sitting',앉기:'sitting','서 있는':'standing',서있는:'standing',누운:'lying',누워:'lying',걷는:'walking',뛰는:'running',달리는:'running',우는:'crying',웃는:'smile',흩날림:'floating hair','흩날리는 머리':'floating hair','바람에 날리는 머리':'floating hair, wind','비 오는':'rain',비오는:'rain',노을:'sunset',석양:'sunset',창가:'window',창가에:'by window',든:'holding',들고:'holding',놀란:'surprised','놀란 표정':'surprised',화난:'angry','화난 표정':'angry',슬픈:'sad','슬픈 표정':'sad',무표정:'expressionless','손가락 브이':'v'};
const KO_JOSA=/(에서|으로|에게|을|를|이|가|은|는|의|에|로|와|과|도|한|된|인)$/;
function koOne(ph,loose=true){const I=KO_IDX,k=koNorm(ph);if(!k)return null;const j=k.length>2?k.replace(KO_JOSA,''):k.replace(/(을|를|에|의)$/,'');return I.name.get(k)||(loose?I.kw.get(k):null)||(j&&j!==k?I.name.get(j)||(loose?I.kw.get(j):null):null)||null}
// 띄어 쓴 구절: 왼쪽부터 가장 긴 낱말 묶음(최대 4)을 이름으로 맞추고, 낱말 하나만 남으면 키워드까지
function koWords(s,hits,miss){const w=s.split(/\s+/),out=[];for(let a=0;a<w.length;){if(!koHas(w[a])){out.push(w[a++]);continue}let got=null,e=a;
    for(let b=Math.min(w.length,a+4);b>a;b--){const q=koOne(w.slice(a,b).join(' '),b-a===1);if(q){got=q;e=b;break}}
    if(got){hits.push([w.slice(a,e).join(' '),got.t]);out.push(got.own?got.t:koEsc(got.t));a=e}else{miss.push(w[a]);out.push(w[a]);a++}}
  return out.join(', ')}
// 글 하나 → {text, hits:[[한글, 태그]], miss:[한글]}
function koTranslate(str){const hits=[],miss=[];
  const out=String(str||'').split(/(,|\n)/).map(seg=>{if(seg===','||seg==='\n'||!koHas(seg))return seg;const lead=seg.match(/^\s*/)[0];let s=seg.trim(),w=null;
    const m=s.match(/^\((.+):([\d.]+)\)$/);if(m){s=m[1].trim();w=m[2]}
    let r=koOne(s),res;
    if(r)res=r.own?r.t:koEsc(r.t),hits.push([s,r.t]);  // 은휘 사전·직접 고른 태그는 이미 SD 문법이라 그대로
    else res=koWords(s,hits,miss);
    return lead+(w?`(${res}:${w})`:res)}).join('');
  return{text:out,hits,miss}}
const koNote=r=>[r.hits.length?`번역 ${r.hits.slice(0,6).map(([a,b])=>`${a}→${b}`).join(' · ')}${r.hits.length>6?` 외 ${r.hits.length-6}개`:''}`:'',r.miss.length?`못 찾음: ${r.miss.join(', ')} (영어로 적어 주세요)`:''].filter(Boolean).join(' · ');
// 입력 칸 글을 번역해서 바꿈 → 바뀐 글(한글이 없으면 그대로)
async function koField(v){if(!koHas(v))return{text:v,hits:[],miss:[]};await koLoad();return koTranslate(v)}
// 「한글로 태그 넣기」 칸: 쓰는 동안 미리보기
function koBox(attrs,ph,targets){return `<div class="ko-box"${attrs}><span class="ko-lab">한글로 태그</span><input type="text" class="ko-in" placeholder="${esc(ph)}" spellcheck="false" aria-label="한글로 적으면 단보루 태그로 바꿔요">${targets?`<select class="ko-to" aria-label="넣을 자리">${targets}</select>`:''}<button type="button" class="tpill ko-go" disabled>넣기</button><small class="ko-pv" aria-live="polite"></small></div>`}
let koT=0;
document.addEventListener('input',e=>{const t=e.target;if(!t.matches?.('.ko-in'))return;const box=t.closest('.ko-box'),pv=box.querySelector('.ko-pv'),go=box.querySelector('.ko-go');go.disabled=!t.value.trim();clearTimeout(koT);
  koT=setTimeout(async()=>{const r=await koField(t.value);box._ko=r;pv.textContent=t.value.trim()?(r.text.trim()?`→ ${r.text.trim()}`:'')+(r.miss.length?` · 못 찾음: ${r.miss.join(', ')}`:''):''},180)});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches?.('.ko-in')){e.preventDefault();e.target.closest('.ko-box').querySelector('.ko-go').click()}});
document.addEventListener('click',async e=>{const b=e.target.closest?.('.ko-go');if(!b)return;const box=b.closest('.ko-box'),inp=box.querySelector('.ko-in'),v=inp.value.trim();if(!v)return;
  const r=await koField(v),tags=r.text.split(',').map(x=>x.trim()).filter(Boolean).join(', ');if(!tags)return;
  const to=box.querySelector('.ko-to')?.value||'';
  if(box.dataset.kocut!=null){const i=+box.dataset.kocut;CT_CUR=i;const a={...(sdEdit(i,'sdadd')||{})},k=to||'__끝';a[k]=[a[k],tags].filter(Boolean).join(', ');setSdEdit(i,'sdadd',a);toast(`${i+1}번 컷 ${k==='__끝'?'포지티브 끝':k}에 넣었어요 · ${tags}${r.miss.length?` · 못 찾음: ${r.miss.join(', ')}`:''}`,3000);renderConti()}
  else if(box.dataset.koinp!=null){INP.prompt=[String(INP.prompt||'').replace(/[,\s]+$/,''),tags].filter(Boolean).join(', ');toast(`인페인트 프롬프트에 넣었어요 · ${tags}${r.miss.length?` · 못 찾음: ${r.miss.join(', ')}`:''}`,3000);renderConti()}});
