// 러프 본체 9/9 — 콘티 「그림 작업」 탭: 글콘티 + 컷별 스케치 → NovelAI 초안(스케치 img2img) → Stable Diffusion(WebUI)으로 다듬기. 식자·대사는 그림에 넣지 않음
// - 이어서 하는 작업도 그대로: 지금 씬의 컷 글·Claude 컷 프롬프트·러프 불러오기 그림(IMG.rough)·컷 그림(IMG.cut)을 같은 자리에서 읽음
// - 스케치 = IMG.rough, NovelAI 초안 = IMG.draft, SD 완성 = IMG.cut(편집 화면이 쓰는 컷 그림)
// - 캐릭터 SD 기본 프롬프트(작가가 쓰던 WebUI 프롬프트 그대로) → 자세·표정·구도·배경 자리만 컷마다 바꿔 끼움
var CT_TAB='prompt';try{CT_TAB=localStorage.getItem('rough-ct-tab')||'prompt'}catch(_){}
var NAI_STR=0.7;try{const v=+localStorage.getItem('rough-nai-str');if(v>=0.3&&v<=0.95)NAI_STR=v}catch(_){}
var SDBASE={};try{SDBASE=JSON.parse(localStorage.getItem('rough-sd-base')||'{}')}catch(_){SDBASE={}}
const saveSdBase=()=>{try{localStorage.setItem('rough-sd-base',JSON.stringify(SDBASE))}catch(_){}};
function ctTabs(){const cur=CT_TAB||'prompt';return `<div class="ct-tabs" role="tablist" aria-label="콘티 보기">${[['prompt','프롬프트'],['draw','그림 작업']].map(([v,t])=>`<button type="button" role="tab" data-cttab="${v}" aria-selected="${cur===v}">${t}</button>`).join('')}</div>`}

// ---------- SD(WebUI) 프롬프트 ----------
// 기본 프롬프트에서 컷마다 바뀌는 자리(자세·표정·시선·화면 범위·바탕)를 찾아 빼는 태그
const SD_SLOT=/^(standing|sitting|indian style|seiza|kneeling|squatting|lying|on back|on stomach|relaxed posture|upright posture|straight back|contrapposto|leaning (forward|back|on [\w ]+)|hands? on [\w' ]+|hands? (up|down|behind back|in pockets)|hand at [\w ]+|open hand|arms? (up|crossed|behind back|at sides)|crossed arms|walking|running|jumping|looking at (viewer|another)|looking (away|back|up|down|to the side)|facing (viewer|away)|(front|side|back) view|from (side|behind|above|below)|(light |gentle )?smile|smirk|grin|laughing|parted lips|closed mouth|open mouth|(half-)?closed eyes|expressionless|serious|(slight )?head tilt|cowboy shot|full body|upper body|lower body|portrait|close-up|wide shot|very wide shot|white background|simple background|grey background)$/i;
const SD_FEET=/^(barefoot|visible ankles|pants gathered at ankles|calf-length robe|feet|toes|ankles)$/i;
const sdName=t=>String(t).trim().replace(/^\(+|\)+$/g,'').replace(/:[\d.]+$/,'').trim().toLowerCase();
const SD_FRAME={설정:'very wide shot, full body',전경:'full body, wide shot',전신:'full body',중경:'cowboy shot',클로즈업:'portrait, close-up','효과 배경':'upper body',디테일:'close-up'};
const SD_ANG={하이앵글:'from above',로우앵글:'from below',탑뷰:'from above, top-down'};
const SD_NEG_TEXT='text, speech bubble, english text, watermark';
function sdSplit(t){return String(t||'').split(/\bBREAK\b/)}
function sdTags(s){return String(s||'').split(',').map(x=>x.trim()).filter(Boolean)}
// 컷의 자세·표정·구도·바탕 태그(글콘티 해석 + 샷·앵글 + 감정 + 장소 + 보이는 소품)
function sdCutTags(x){const o=x.o,p=x.p,who=(o.layerCast||[]).map(c=>c.name),main=o.who||who[0]||'';
  const act=uniqTags([...((o.read?.per||{})[main]||[]),...((o.read?.spatial)||[])]).filter(t=>!/^(motion blur)$/.test(t));
  const expr=(NAI.EXPR?.[p.emo]||[]).slice(0,3),frame=SD_FRAME[p.shot]||'cowboy shot',ang=SD_ANG[p.ang]||'',place=(o.place||[]).filter(t=>!/^(indoors|outdoors)$/.test(t));
  const props=(o.props||[]).flatMap(v=>sdTags(v.tags));
  return{act,expr,frame:sdTags(frame),ang:sdTags(ang),bg:place.length?place:['white background','simple background'],props,looking:act.some(t=>/^looking/.test(t))?[]:['looking at viewer']}}
const uniqTags=a=>{const s=new Set();return a.filter(t=>{const k=sdName(t);if(!k||s.has(k))return false;s.add(k);return true})};
// base: {pos, neg} 작가가 쓰던 WebUI 프롬프트 → 자리 바꿔 끼운 {pos, neg, note}
function sdBuild(x){const o=x.o,who=(o.layerCast||[]).map(c=>c.name),main=o.who||who[0]||'',B=SDBASE[main]||{},T=sdCutTags(x);
  const sitting=T.act.some(t=>/sitting|kneeling|squatting|seiza|indian style|lying/.test(t)),cropped=!T.frame.includes('full body');
  const cut=uniqTags([...T.act.map((t,k)=>k<2?`(${t}:1.2)`:t),...T.looking,...T.expr,...T.frame,...T.ang,...T.props,...T.bg]);
  const many=who.length>1,note=[];
  let pos,neg;
  if(B.pos&&B.pos.trim()){
    const parts=sdSplit(B.pos).map(s=>s.trim());
    const clean=s=>sdTags(s).filter(t=>!SD_SLOT.test(sdName(t))&&!(cropped&&SD_FEET.test(sdName(t)))&&!(sitting&&/^(tall|long legs)$/.test(sdName(t)))&&!(many&&/^solo$/.test(sdName(t))));
    if(/\{자세\}/.test(B.pos))pos=B.pos.replace(/\{자세\}/g,cut.join(', '));
    else{const first=clean(parts[0]);pos=[[...first,...cut].join(', '),...parts.slice(1).map(s=>clean(s).join(', '))].filter(Boolean).join('\nBREAK\n')}
    if(many){const others=who.filter(n=>n!==main).map(n=>`${n}: ${String(NAITAGS[n]||'').trim()||'(외형 태그 없음)'}`);pos+=`\nBREAK\n${others.map(s=>s.split(': ')[1]).join(', ')}`;note.push(`인물 ${who.length}명: 주인공 ${main} 기본 프롬프트 + 다른 인물 외형을 BREAK 뒤에 붙임 — 인물이 섞이면 WebUI Regional Prompter로 칸을 나누세요`)}
    const posNames=new Set(sdTags(pos.replace(/\n?BREAK\n?/g,',')).map(sdName));
    neg=uniqTags([...sdTags(B.neg||'').filter(t=>!(cropped&&/^cropped$/.test(sdName(t)))&&!posNames.has(sdName(t))),...(sitting?['standing']:[]),...sdTags(SD_NEG_TEXT)]).join(', ');
  }else{
    const chars=(o.chars||[]).map(c=>c.prompt).filter(Boolean);
    pos=uniqTags([...sdTags(o.base).filter(t=>!/^(negative space|no text)$/.test(sdName(t))),...chars.flatMap(sdTags),...cut,'masterpiece','best quality']).join(', ');
    neg=uniqTags(['lowres','bad anatomy','bad hands','extra digit','fewer digits','worst quality','bad quality','jpeg artifacts','signature',...(sitting?['standing']:[]),...sdTags(SD_NEG_TEXT)]).join(', ');
    note.push(main?`${main}의 SD 기본 프롬프트가 없어서 NovelAI 태그로 만들었어요 · 위 「캐릭터 SD 기본 프롬프트」에 쓰던 프롬프트를 붙이면 그 프롬프트에 자세만 바꿔 끼워요`:'인물 없는 컷');
  }
  const e=promptEditOf(x.i);if(e?.sdpos!=null)pos=e.sdpos;if(e?.sdneg!=null)neg=e.sdneg;
  return{pos,neg,note}}
const sdCopy=x=>{const s=sdBuild(x);return `${s.pos}\nNegative prompt: ${s.neg}`};  // WebUI 프롬프트 칸에 붙여 넣고 ↙(읽기) 누르면 네거티브까지 들어감

// ---------- 그림 칸 ----------
const dImg=(i,kind)=>{const sid=SCENES[SCUR].id;return kind==='sketch'?IMG.rough[roughId(sid,i)]:kind==='draft'?IMG.draft[draftId(sid,i)]:cutImg(SCUR,i,state.panels[i])};
async function drawAttach(file,key){const [i,kind]=String(key).split('|');const n=+i;if(!file||!file.type.startsWith('image/'))return;
  if(kind==='final'){await attachCuts([file],n);renderConti();return}
  const im=await shrink(file,1216),sid=SCENES[SCUR].id,id=kind==='sketch'?roughId(sid,n):draftId(sid,n),o={...im,id,kind:kind==='sketch'?'rough':'draft',idx:n};
  (kind==='sketch'?IMG.rough:IMG.draft)[id]=o;idb.put(o);toast(`${n+1}번 컷 ${kind==='sketch'?'스케치':'초안'}를 넣었어요`);renderConti()}
// 스케치를 NovelAI 크기(64 배수) 캔버스에 맞춰 넣은 PNG(흰 여백) — img2img 바탕 그림
async function sketchBase(src,w,h){const im=await new Promise((ok,no)=>{const x=new Image();x.onload=()=>ok(x);x.onerror=no;x.src=src});const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);
  const k=Math.min(w/im.naturalWidth,h/im.naturalHeight),iw=im.naturalWidth*k,ih=im.naturalHeight*k;g.drawImage(im,(w-iw)/2,(h-ih)/2,iw,ih);return c.toDataURL('image/png').split(',')[1]}
function draftOpts(x){const o=x.o,sz=window.RoughNaiApi?RoughNaiApi.size(o.size.w,o.size.h):[o.size.w,o.size.h];
  const opts=cutOpts(o,cutRefNames(o).map(()=>'x'));opts.prompt=sdTags(o.base).filter(t=>!/^(negative space)$/.test(sdName(t))).join(', ');opts.width=sz[0];opts.height=sz[1];opts.strength=NAI_STR;opts.image='x';return opts}
async function drawDraft(i){const x=naiCuts()[i],sk=dImg(i,'sketch');if(!x)return;if(!sk){toast('먼저 이 컷 스케치를 넣어 주세요');return}
  const opts=draftOpts(x);opts.image=await sketchBase(sk.src,opts.width,opts.height);
  opts.refs=window.RoughNaiApi?await Promise.all(cutRefNames(x.o).map(n=>RoughNaiApi.refImage(IMG.char[n].src))).catch(()=>[]):[];
  await naiRun('draft:'+i,opts,f=>drawAttach(f,`${i}|draft`))}
async function drawDraftAll(){const L=naiCuts(),todo=L.filter(x=>dImg(x.i,'sketch')&&!dImg(x.i,'draft'));if(!todo.length){toast('스케치가 있고 초안이 없는 컷이 없어요');return}
  for(const x of todo){await drawDraft(x.i);if(!dImg(x.i,'draft'))break}}  // NovelAI는 한 번에 하나 — 차례로, 실패하면 멈춤
async function drawUseDraft(i){const d=dImg(i,'draft');if(!d)return;const b=await (await fetch(d.src)).blob();await attachCuts([new File([b],`cut-${i+1}-draft.png`,{type:b.type||'image/png'})],i);toast(`${i+1}번 컷 그림을 NovelAI 초안으로 정했어요 · SD 완성을 넣으면 바꿔요`);renderConti()}
async function drawBulkSketch(files){const fs=[...files].filter(f=>f.type.startsWith('image/')).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));const n=state.panels.length;let k=0;
  for(const f of fs){while(k<n&&dImg(k,'sketch'))k++;if(k>=n)break;await drawAttach(f,`${k}|sketch`);k++}toast(`스케치 ${Math.min(fs.length,n)}장을 빈 컷에 차례로 넣었어요`)}

// ---------- 화면 ----------
function drawView(L){const sc=SCENES[SCUR],names=[...new Set(L.flatMap(x=>(x.o.layerCast||[]).map(c=>c.name)))];
  const nS=L.filter(x=>dImg(x.i,'sketch')).length,nD=L.filter(x=>dImg(x.i,'draft')).length,nF=L.filter(x=>dImg(x.i,'final')).length;
  const head=`<div class="ct-head"><div class="ct-hrow"><h2 data-work>${esc(sc.title||'제목 없는 씬')}</h2><span class="grow"></span><label class="link dw-bulk" title="파일 이름 순서대로 스케치가 빈 컷에 차례로 들어가요">스케치 여러 장 넣기<input type="file" accept="image/*" multiple hidden data-dwbulk></label>${naiBusyBtn('draftall','모든 컷 NovelAI 초안','data-dwall data-naigenkey="draftall"')}</div>
    <div class="ct-ratio"><label title="높을수록 스케치에서 멀어지고 NovelAI가 더 많이 그려요">초안 세기 <input type="range" min="0.4" max="0.9" step="0.05" value="${NAI_STR}" data-dwstr> <b>${NAI_STR.toFixed(2)}</b></label><small>스케치 ${nS}/${L.length} · 초안 ${nD} · 완성 ${nF} · 식자·대사는 그림에 넣지 않아요</small></div></div>
  <details class="ct-sheets dw-sd"${names.some(n=>!SDBASE[n]?.pos)?' open':''}><summary><b>캐릭터 SD 기본 프롬프트 (WebUI)</b> <span>${names.filter(n=>SDBASE[n]?.pos).length}/${names.length}명</span></summary>
    <p class="hint">쓰던 WebUI 프롬프트(로라 · 외형 · BREAK 옷 묶음)와 네거티브를 그대로 붙여 넣으세요. 컷마다 자세·표정·시선·화면 범위·바탕 태그만 바꿔 끼우고 나머지는 그대로 둬요. 끼울 자리를 정하려면 포지티브에 <code>{자세}</code>를 적어 두세요.</p>
    ${names.map(n=>`<div class="dw-base"><b>${esc(n)}</b><textarea rows="5" data-sdbase="${esc(n)}" data-f="pos" spellcheck="false" placeholder="포지티브 (로라·외형·옷·화질)">${esc(SDBASE[n]?.pos||'')}</textarea><textarea rows="3" data-sdbase="${esc(n)}" data-f="neg" spellcheck="false" placeholder="네거티브">${esc(SDBASE[n]?.neg||'')}</textarea></div>`).join('')||'<p class="empty">이 씬에 나오는 인물이 없어요</p>'}</details>`;
  return head+L.map(x=>{const {p,i,o}=x,sk=dImg(i,'sketch'),dr=dImg(i,'draft'),fi=dImg(i,'final'),sd=sdBuild(x),c=naiCost(draftOpts(x));
    const slot=(kind,label,im,extra)=>`<div class="dw-slot"><div class="drop dw-drop${im?' has':''}" style="aspect-ratio:${o.size.w}/${o.size.h}" tabindex="0" role="button" data-dslot="${i}|${kind}" aria-label="${i+1}번 컷 ${label} ${im?'바꾸기':'넣기'}">${im?`<img src="${im.src}" alt="${i+1}번 컷 ${label}">`:`<span class="ct-plus"><b>+</b>${label}<small>끌어다 놓기·Ctrl+V</small></span>`}</div><div class="dw-cap"><b>${label}</b>${extra||''}</div></div>`;
    return `<article class="ccard dcard${i===CT_CUR?' cur':''}" data-ct="${i}">
      <header><b class="ct-no">컷 ${i+1}</b><div class="ct-beat"><p data-work>${esc(p.act)}</p>${(p.dialogs||[]).length?`<span class="dw-dlg">${esc(p.dialogs.map(d=>`${d.who?d.who+' ':''}"${d.text}"`).join(' · '))} <small>(그림에 안 넣음 · 표정 근거)</small></span>`:''}<small>${esc([p.shot,p.ang,p.emo].filter(Boolean).join(' · '))} · ${o.size.w}×${o.size.h}</small></div></header>
      <div class="dw-imgs">${slot('sketch','① 스케치',sk)}${slot('draft','② NovelAI 초안',dr,`${naiBusyBtn('draft:'+i,'초안 만들기'+costLabel(c),`data-dwdraft="${i}" data-naigenkey="draft:${i}"${sk?'':' disabled'}`)}${dr?`<button type="button" class="link" data-dwuse="${i}" title="이 초안을 편집 화면의 컷 그림으로">컷 그림으로</button>`:''}`)}${slot('final','③ SD 완성',fi,'<small>편집 화면이 이 그림을 써요</small>')}</div>
      <div class="ct-prompt dw-sdp"><div class="ct-ph"><span>Stable Diffusion (WebUI)</span><button class="tpill" data-dwcopy="${i}" title="포지티브 + Negative prompt 줄 — WebUI 프롬프트 칸에 붙여 넣고 ↙ 버튼으로 나눠 넣기"><span class="lg">WebUI용 </span>복사</button></div>
        ${sd.note.map(t=>`<p class="ct-refs">${esc(t)}</p>`).join('')}
        ${gptBlk('포지티브',sd.pos,`${i}|sdpos`)}${gptBlk('네거티브',sd.neg,`${i}|sdneg`)}
        <p class="dw-set">권장: img2img에 <b>② 초안</b>을 넣고 Denoising 0.35~0.5 · ControlNet <b>Lineart(anime)</b>에 ① 스케치 0.6(끝 0.8) · 자세가 흔들리면 <b>OpenPose</b> 0.8 · 크기 ${o.size.w}×${o.size.h}</p></div>
    </article>`}).join('')}
// ---------- 이벤트 ----------
(function(){const el=$('#conti');if(!el)return;
  el.addEventListener('click',e=>{const t=e.target;
    const tab=t.closest('[data-cttab]');if(tab){CT_TAB=tab.dataset.cttab;try{localStorage.setItem('rough-ct-tab',CT_TAB)}catch(_){}renderConti();return}
    const sl=t.closest('[data-dslot]');if(sl){target={kind:'dslot',key:sl.dataset.dslot};const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=()=>inp.files[0]&&drawAttach(inp.files[0],sl.dataset.dslot);inp.click();return}
    const d=t.closest('[data-dwdraft]');if(d){e.stopPropagation();drawDraft(+d.dataset.dwdraft);return}
    if(t.closest('[data-dwall]')){e.stopPropagation();drawDraftAll();return}
    const u=t.closest('[data-dwuse]');if(u){drawUseDraft(+u.dataset.dwuse);return}
    const c=t.closest('[data-dwcopy]');if(c){const i=+c.dataset.dwcopy;copyText(sdCopy(naiCuts()[i]));CT_CUR=i;target={kind:'dslot',key:`${i}|final`};toast(`${i+1}번 컷 SD 프롬프트를 복사했어요 · 완성 그림을 Ctrl+V로 붙여 넣으면 ③에 들어가요`,2600);return}});
  el.addEventListener('focusin',e=>{const sl=e.target.closest('[data-dslot]');if(sl)target={kind:'dslot',key:sl.dataset.dslot}});
  el.addEventListener('dragover',e=>{const s=e.target.closest('[data-dslot]');if(s){e.preventDefault();s.classList.add('over')}});
  el.addEventListener('dragleave',e=>e.target.closest('[data-dslot]')?.classList.remove('over'));
  el.addEventListener('drop',e=>{const s=e.target.closest('[data-dslot]');if(!s)return;e.preventDefault();e.stopPropagation();s.classList.remove('over');const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(f)drawAttach(f,s.dataset.dslot)});
  el.addEventListener('change',e=>{const t=e.target;if(t.matches('[data-dwbulk]')){drawBulkSketch(t.files);t.value='';return}
    if(t.matches('[data-dwstr]')){NAI_STR=+t.value;try{localStorage.setItem('rough-nai-str',String(NAI_STR))}catch(_){}renderConti()}});
  el.addEventListener('input',e=>{const t=e.target;if(t.matches('[data-dwstr]')){const b=t.parentElement.querySelector('b');if(b)b.textContent=(+t.value).toFixed(2);return}
    if(t.matches('[data-sdbase]')){const n=t.dataset.sdbase,f=t.dataset.f;SDBASE[n]||={};SDBASE[n][f]=t.value;if(!SDBASE[n].pos&&!SDBASE[n].neg)delete SDBASE[n];saveSdBase();clearTimeout(window._sdb);window._sdb=setTimeout(()=>{const a=document.activeElement,sel=a&&a.matches('[data-sdbase]')?[a.dataset.sdbase,a.dataset.f,a.selectionStart]:null;renderConti();if(sel){const b=document.querySelector(`[data-sdbase="${CSS.escape(sel[0])}"][data-f="${sel[1]}"]`);if(b){b.focus();b.setSelectionRange(sel[2],sel[2])}}},700)}});
})();
