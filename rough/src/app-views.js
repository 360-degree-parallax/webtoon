// 러프 툴 본체 6/6 — 보기 전환·프롬프트 시안·작화·데이터베이스·시작
// 원본 조각: tools/build_app.py가 6개를 순서대로 이어 rough/app.js를 만듦(사이트는 app.js 하나를 실음 — 조각끼리 불러올 때 서로 부르는 곳이 많아 따로 싣지 않음)
// ---------- 보기 전환 ----------
let VIEW='nai';
function showView(v){if(v==='nai')v='layout';
  // 콘티를 떠나면 '복사했어요' 표시와 붙여 넣기 대상 컷을 풂(돌아왔을 때 예전 복사 표시가 남지 않게)
  if(VIEW==='layout'&&v!=='layout')ctClearCopied();
  // 설정집 = 캐릭터 + 세계관(하위 탭). 상단 탭은 마지막으로 본 쪽을 엶
  if(v==='setbook'){try{v=localStorage.getItem('rough-setbook-sub')||'chars'}catch(_){v='chars'}}if(v==='chars'||v==='world'){try{localStorage.setItem('rough-setbook-sub',v)}catch(_){}}  // 작화는 콘티에 합침(예전 주소·저장된 화면 호환)
  if(!['chars','world','plan','write','layout','nai','webtoon','db'].includes(v))v='write';VIEW=v;document.querySelectorAll('.topnav [data-view]').forEach(b=>b.setAttribute('aria-selected',b.dataset.view===v||(b.dataset.view==='setbook'&&(v==='chars'||v==='world'))));
  ['chars','world','plan','write','layout','nai','webtoon','db'].forEach(k=>$('#v-'+k).hidden=k!==v);
  if(v==='write'||v==='layout'){try{ensureProps(SCENES.flatMap(s=>s.cuts||[]))}catch(_){}}
  if(v==='webtoon'&&LAYER_MODE){try{SCENES.forEach((_,si)=>syncLayers(si))}catch(e){console.warn('레이어 맞추기',e)}}  // 소품 그림은 모든 씬에 같은 한 장  // 구성에서 넘어온 씬의 #소품도 세계관에 고정
  if(v==='chars'){renderChars();renderLib()}if(v==='world')renderWorld();
  // 숨겨진 채 그려진 컷 글 칸은 높이가 0으로 잡혀 글이 안 보임 → 보일 때 다시 맞춤
  // 편집·콘티에서 바꾼 내용(지운 식자·컷·씬, 제목)을 씬 화면에 다시 반영 — 화면끼리 같은 원고를 봄
  if(v==='write'){if(SCUR>=SCENES.length)SCUR=Math.max(0,SCENES.length-1);CUTS=SCENES[SCUR].cuts;const t=$('#sctitle');if(document.activeElement!==t)t.value=SCENES[SCUR].title||'';
    try{renderCuts();renderSceneList();compute(false);renderSlots();renderSugg()}catch(e){console.warn(e)}}
  if(v==='write')requestAnimationFrame(()=>document.querySelectorAll('.cutin').forEach(grow));
  $('#gscbar').hidden=!['write','layout','nai','webtoon'].includes(v);$('#gDb').setAttribute('aria-pressed',v==='db');
  if(v==='webtoon'){renderWebtoon();refreshPageMaterials()}
  if(v==='webtoon'&&matchMedia('(max-width:760px)').matches&&window.RoughStudio?.fitWidth)requestAnimationFrame(()=>RoughStudio.fitWidth());
  edSwitch(v);$('#gundo').hidden=!(v==='write'||v==='layout');
  if(v!=='webtoon'&&materialMode)armMaterialLine('');
  if(v==='plan')openComposition();
  if(v==='layout')renderNai();if(v==='db')loadDB();
  scrollTo(0,0);try{localStorage.setItem('rough-view',v)}catch(_){}}
let compositionModule;
function openComposition(){
  if(compositionModule)return;
  compositionModule=Promise.all([import('./composition-ui.js'),import('./claude.js')]).then(([ui,claude])=>{
    ui.mountComposition($('#v-plan'),{
      getKey:()=>AIKEY,
      requestKey:callback=>openKey(callback),
      addScenes:addCompositionScenes,
      getStory:()=>({world:worldBrief(),lore:LORE.map(({name,keys,desc})=>({name,keywords:keys,desc})),
        cast:CHARS.map(({name,aliases,look})=>({name,aliases,look}))}),
      request:claude.requestComposition,
      reportError:claude.explain,
      onDraft:(draft,status)=>suggestEntities(draft,status,claude),
    });
  }).catch(()=>{
    compositionModule=null;
    $('#plan-status').textContent='구성 화면을 불러오지 못했어요. 탭을 다시 열어 주세요.';
  });
}
function addCompositionScenes(cards){
  const added=cards.filter(card=>!SCENES.some(scene=>scene.compositionId===card.id));
  if(!added.length){toast('이 구성안의 씬은 이미 추가했어요');return}
  const scenes=added.map(card=>({id:'s'+crypto.randomUUID(),compositionId:card.id,
    title:card.title.trim(),cuts:card.cuts.slice(),pageEdits:[]}));
  const first=SCENES.length;
  SCENES.push(...scenes);saveScenes();  // 붙인 뒤 저장(전에는 저장이 먼저라 새 씬이 다음 저장까지 안 남았음)
  switchScene(first);
  showView('write');
  toast(`구성안에서 ${scenes.length}개 씬을 추가했어요 · 왼쪽 씬 목록에서 골라 다듬어요`,2600);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)showView(b.dataset.view)});
{const _c=compute;compute=function(...a){_c(...a);if(VIEW==='layout')renderNai();else if(VIEW==='webtoon')renderWebtoon()}}
{const _r=renderSlots;renderSlots=function(...a){_r(...a);if(VIEW==='layout'){renderNai();renderTable()}else if(VIEW==='webtoon'&&!pageDrag&&!gapDrag&&!tailDrag)renderWebtoon()}}

// ---------- 프롬프트 시안 ----------
function copyText(t){navigator.clipboard?.writeText(t).then(()=>toast('프롬프트를 복사했어요'),()=>toast('복사가 막혀 있어요. 글을 직접 선택해 복사하세요'))}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='aikeyopen')openKey(null);
  else if(a==='nairefine')confirmRefine()
  else if(a==='keycancel')closeKey();
  else if(a==='keydel'){setKey('',null);closeKey();toast('키를 지웠어요')}
  else if(a==='keyshow'){const i=$('#kin'),show=i.type==='password';i.type=show?'text':'password';el.textContent=show?'숨기기':'보기';el.setAttribute('aria-pressed',show)}});
$('#filem').addEventListener('change',e=>{attachCuts(e.target.files,target&&target.kind==='cut'?+target.key:null);e.target.value=''});
renderKey();
const rerenderCuts=()=>{renderNai();if(VIEW==='layout'){renderTable();renderReading()}if(typeof edRecord==='function')edRecord()};
for(const el of [$('#ncards'),$('#tbl'),$('#conti')]){
  el.addEventListener('click',e=>{const d=e.target.closest('[data-delcut]');if(d){e.stopPropagation();const id=cutId(SCENES[SCUR].id,+d.dataset.delcut);delete IMG.cut[id];idb.del(id);rerenderCuts();return}
    const sh=e.target.closest('[data-sheetslot]');if(sh){e.stopPropagation();target={kind:'char',key:sh.dataset.sheetslot};$('#file').click();return}
    const s=e.target.closest('[data-cutslot]');if(s){target={kind:'cut',key:s.dataset.cutslot};$('#filem').click()}});
  el.addEventListener('keydown',e=>{const s=e.target.closest('[data-cutslot]');if(s&&(e.key==='Enter'||e.key===' ')){e.preventDefault();s.click()}});
  el.addEventListener('focusin',e=>{const sh=e.target.closest('[data-sheetslot]');if(sh){target={kind:'char',key:sh.dataset.sheetslot};return}const s=e.target.closest('[data-cutslot]');if(s)target={kind:'cut',key:s.dataset.cutslot}});
  el.addEventListener('dragover',e=>{const s=e.target.closest('[data-cutslot]');if(s){e.preventDefault();s.classList.add('over')}});
  el.addEventListener('dragleave',e=>{e.target.closest('[data-cutslot]')?.classList.remove('over')});
  el.addEventListener('dragover',e=>{const s=e.target.closest('[data-sheetslot]');if(s){e.preventDefault();s.classList.add('over')}});
  el.addEventListener('drop',e=>{const sh=e.target.closest('[data-sheetslot]');if(sh){e.preventDefault();e.stopPropagation();sh.classList.remove('over');const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(f)attach(f,{kind:'char',key:sh.dataset.sheetslot});return}
    const s=e.target.closest('[data-cutslot]');if(!s)return;e.preventDefault();s.classList.remove('over');attachCuts(e.dataTransfer.files,+s.dataset.cutslot)})}
// ---------- 작화 (NovelAI V4.5) ----------
const NAI=window.RoughNAI;
const NAI_STYLE_DEF='webtoon, korean webtoon, soft shading, flat color, thin lineart, muted colors, watercolor (medium)';
let NAISTYLE=NAI_STYLE_DEF;
try{NAISTYLE=localStorage.getItem('rough-nai-style')||NAI_STYLE_DEF}catch(_){}
// 그림체(NovelAI 작가 태그): 화풍과 따로, NovelAI 프롬프트 맨 끝에 적은 그대로(쉼표가 든 가중치 묶음 2::a,b:: 를 쪼개지 않게 태그 정리를 거치지 않음)
const NAI_ARTIST_DEF='cinematic lighting, 2::artist:bloodybeni::,2::artist:mery (yangmalgage)::,1::artist:soybean_(hisoybean),artist:wanke,artist:qianben_shan::,1.2::artist:blackbox(blackbox9158),artist:sukja::,0.8::artist:duckchuni,artist:dreaming_oor::,0.5::artist:zeka_(skzk_cm),artist:suwabe::,0.3::artist:zero_q_0q::year 2024, year 2025,-5::artist collaboration::,-5::unfinished::,defined jawline,close mouth, 2::artist:panni xing::, artist:mgong520, 2::artist:96yottea::, artist:nyte tyde, artist:seok98,';
let NAIARTIST=NAI_ARTIST_DEF;try{const v=localStorage.getItem('rough-nai-artist');if(v!=null)NAIARTIST=v}catch(_){}
const withArtist=t=>{const a=String(NAIARTIST||'').trim().replace(/,\s*$/,'');return a?String(t||'').replace(/,\s*$/,'')+', '+a:t};
function naiChars(){return CHARS.filter(c=>c.name.trim()).map(c=>({name:c.name.trim(),aliases:String(c.aliases||'').split(/[,·]/).map(a=>a.trim()).filter(Boolean),body:c.body||'female',look:c.look||''}))}
// 배운 동작: Claude가 컷 프롬프트를 만들며 새로 태그로 옮긴 동작(규칙 사전에 없던 것) → 이 브라우저에 쌓아 규칙 초안이 다음부터 바로 씀
var LEARNED=[];try{LEARNED=JSON.parse(localStorage.getItem('rough-learned-actions')||'[]')}catch(_){LEARNED=[]}
// 도구 내장 배운 동작(rough/learned-actions.json, tools/merge_learned.py로 합쳐 커밋) + 이 브라우저에서 배운 것(같은 낱말은 브라우저 것이 이김)
var LEARNED_BUILTIN=[];var LEARN_SKIP=[];  // 검사에서 걸러 낸 배운 동작(이 창에서만 보여 줌)
const applyLearned=()=>{const m=new Map();[...LEARNED_BUILTIN,...LEARNED].forEach(x=>m.set((x.kind==='place'?'@':'')+x.ko,x));NAI.useLearned([...m.values()].map(x=>[[x.ko],String(x.tags).split(',').map(t=>t.trim()).filter(Boolean),x.kind==='place'?'place':'']))};applyLearned();
fetch('learned-actions.json').then(r=>r.ok?r.json():null).then(d=>{if(d?.type==='rough-actions'&&Array.isArray(d.items)){LEARNED_BUILTIN=d.items.filter(x=>x&&x.ko&&x.tags);applyLearned();if(VIEW==='layout')renderNai()}}).catch(()=>{});
function learnActions(list,force){let n=0;for(const a of list||[]){const ko=String(a.ko||'').trim().slice(0,30),tags=String(a.tags||'').trim().slice(0,120),kind=a.kind==='place'?'place':'';
    if(!ko||!tags||ko.length<2||/[A-Za-z]/.test(ko)||(!force&&!kind&&NAI.poseTags(ko).length))continue;
    const chk=NAI.checkLearned?NAI.checkLearned(ko,tags,kind):{ok:true};if(!chk.ok){LEARN_SKIP=[{ko,tags,why:chk.why.join(' · ')},...LEARN_SKIP.filter(x=>x.ko!==ko)].slice(0,30);continue}
    const it=kind?{ko,tags,kind,at:Date.now()}:{ko,tags,at:Date.now()};const i=LEARNED.findIndex(x=>x.ko===ko&&(x.kind||'')===kind);if(i>=0)LEARNED[i]=it;else{LEARNED.push(it);n++}}
  if(n||force){try{localStorage.setItem('rough-learned-actions',JSON.stringify(LEARNED.slice(-500)))}catch(_){}applyLearned()}return n}
function learnedExport(){const items=LEARNED.map(({ko,tags,kind})=>kind?{ko,tags,kind}:{ko,tags});if(!items.length){toast('이 브라우저에서 배운 동작이 없어요');return}
  download('rough-actions.json',URL.createObjectURL(new Blob([JSON.stringify({type:'rough-actions',version:1,exported:new Date().toISOString(),items},null,1)],{type:'application/json'})));toast(`배운 동작 ${items.length}개를 파일로 내보냈어요`)}
async function learnedImport(file){try{const d=JSON.parse(await file.text());if(d.type!=='rough-actions'||!Array.isArray(d.items))throw new Error('배운 동작 파일이 아니에요');
  const before=LEARNED.length;learnActions(d.items,true);toast(`배운 동작을 가져왔어요 · 새로 ${LEARNED.length-before}개 (같은 낱말은 파일 것으로)`);return true}catch(e){toast('가져오지 못했어요: '+e.message);return false}}
function openLearned(){let d=$('#learndlg');if(!d){d=document.createElement('dialog');d.id='learndlg';d.className='keydlg';document.body.appendChild(d)}
  const draw=()=>{d.innerHTML=`<h3>배운 동작 ${LEARNED.length}개</h3><p class="hint">컷 프롬프트 생성 때 Claude가 규칙 사전에 없던 동작을 태그로 옮기면 여기 쌓이고, 다음부터 규칙 초안이 바로 써요(활용형까지).</p>
    <ul class="learnl">${LEARNED.slice().reverse().map(x=>`<li><b>${esc(x.ko)}</b>${x.kind==='place'?' <small>장소</small>':''} → <code>${esc(x.tags)}</code><button class="link" data-learndel="${esc(x.ko)}">지우기</button></li>`).join('')||'<li class="empty">이 브라우저에서 배운 동작이 아직 없어요</li>'}</ul>
    ${LEARN_SKIP.length?`<details class="learnb"><summary>걸러 낸 동작 ${LEARN_SKIP.length}개</summary><ul class="learnl">${LEARN_SKIP.map(x=>`<li><b>${esc(x.ko)}</b> → <code>${esc(x.tags)}</code> <small>${esc(x.why)}</small></li>`).join('')}</ul></details>`:''}
    ${LEARNED_BUILTIN.length?`<details class="learnb"><summary>도구에 내장된 동작 ${LEARNED_BUILTIN.length}개</summary><ul class="learnl">${LEARNED_BUILTIN.map(x=>`<li><b>${esc(x.ko)}</b> → <code>${esc(x.tags)}</code></li>`).join('')}</ul></details>`:''}
    <p class="hint">따로 보관: 파일로 내보내 다른 브라우저·기기에서 가져오기 · 도구에 넣기: 내보낸 파일을 <code>python3 tools/merge_learned.py 파일.json</code>으로 <code>rough/learned-actions.json</code>에 합쳐 커밋하면 모든 브라우저가 기본으로 써요 · 상단 「저장」 보관함과 작품 파일에도 함께 들어가요</p>
    <div class="acts"><button class="btn" data-r="exp">파일로 내보내기</button><label class="btn">가져오기<input type="file" accept="application/json,.json" data-r="imp" hidden></label><span class="grow"></span><button class="btn dark" data-r="x">닫기</button></div>`};
  d.onchange=async e=>{const f=e.target.closest('[data-r=imp]')?.files?.[0];if(!f)return;e.target.value='';if(await learnedImport(f)){draw();renderNai()}};
  draw();d.onclick=e=>{const x=e.target.closest('[data-learndel]');if(x){LEARNED=LEARNED.filter(v=>v.ko!==x.dataset.learndel);try{localStorage.setItem('rough-learned-actions',JSON.stringify(LEARNED))}catch(_){}applyLearned();draw();renderNai();return}
    if(e.target.closest('[data-r=exp]')){learnedExport();return}
    if(e.target.closest('[data-r=x]'))d.close()};d.showModal()}
// 자동 생성: 켜면 API 키가 있을 때 콘티에서 그 씬 프롬프트가 없거나 예전 것이면 Claude로 한 번 만듦(씬 글이 바뀌면 다시)
var NAI_AUTO=false;try{NAI_AUTO=localStorage.getItem('rough-nai-auto')==='1'}catch(_){}
let NAI_AUTO_T=0,NAI_AUTO_TRIED='';
function naiAutoSoon(){if(!NAI_AUTO||needKey()||naiBusy||VIEW!=='layout'||!state.panels.length)return;const a=ainFor();if(a&&!a.stale)return;
  const sig=SCENES[SCUR].id+':'+sigOf(naiPayload());if(NAI_AUTO_TRIED===sig)return;clearTimeout(NAI_AUTO_T);NAI_AUTO_T=setTimeout(()=>{if(VIEW!=='layout'||naiBusy)return;NAI_AUTO_TRIED=sig;naiRefine()},1500)}
// 씬 무드: 씬에 직접 정한 값(SCENES[i].mood) 또는 컷 감정에서 자동(강도 가중 30% 넘는 감정)
const sceneMoodOf=(si,ps)=>SCENES[si]?.mood||NAI.sceneMood(ps||(si===SCUR?state.panels:panelsOf(si)));
// 소품 보이기(컷마다): pageEdits[slot].propAttach[이름] — 'hide'=화면 밖, 'show'·'bg'·'char:…'·'layer'=보임, 없으면 글에서 추론(NAI.propPresence)
const propVisOf=si=>(p,nm)=>{const k=cutIdxOf(p),v=k<0?null:((SCENES[si].pageEdits||[])[k]?.propAttach||{})[nm];return v==='hide'?'hide':v&&v!=='auto'?'show':'auto'};
function togglePropVis(i,nm){const p=state.panels[i],k=cutIdxOf(p);if(k<0)return;const o=naiCuts()[i]?.o,on=!!o?.props?.some(x=>x.name===nm);
  const E=SCENES[SCUR].pageEdits||=[],ed=E[k]||=({}),m=ed.propAttach||={},cur=m[nm];
  if(cur==='hide'||cur==='show'||(cur&&cur!=='auto'&&!on))delete m[nm];else m[nm]=on?'hide':'show';if(!Object.keys(m).length)delete ed.propAttach;
  saveScenes();if(LAYER_MODE)syncLayers(SCUR);renderNai();const now=naiCuts()[i]?.o?.props?.some(x=>x.name===nm);
  toast(`${i+1}번 컷 「${nm}」: ${now?'화면에 보여요':'화면 밖 — 소품은 빼고 나온 효과만'}${m[nm]?'':' (글에서 자동으로 판단)'}`,2400)}
function naiRuleCuts(){const ps=state.panels,chars=naiChars(),sc=ps.length?sceneFor(ps[0]):null;
  const ctx={chars,style:NAISTYLE,tags:NAITAGS,refs:{char:n=>!!IMG.char[n],scene:!!sc},worldTags:WORLD.tags||'',sceneMood:sceneMoodOf(SCUR,ps),propVis:propVisOf(SCUR),loreTags:p=>loreHits(p.act||'').filter(e=>e.cat!=='item').flatMap(e=>loreTagList(e)),props:propsFor};return ps.map((p,i)=>({p,i,o:NAI.cut(p,i,ps,ctx)}))}
// Claude 다듬기(NovelAI): 결과는 씬별로 입력 서명과 함께 저장, 기본/Claude 전환
let NAIVIEW='ai',AIN={};try{AIN=JSON.parse(localStorage.getItem('rough-ai-nai')||'{}')}catch(_){}
// 컷 생성 방식: 'gpt'(기본 — NovelAI로 만든 캐릭터 시트를 참고 이미지로 GPT가 컷 전체를 그림) · 'nai'(NovelAI로 컷까지). 씬 기본값 + 컷마다 바꾸기(pageEdits[컷].gen)
const genOf=i=>{const p=state.panels[i],k=cutIdxOf(p),v=k<0?null:(SCENES[SCUR].pageEdits||[])[k]?.gen;return v||SCENES[SCUR].gen||'gpt'};
function setGen(i,v){const p=state.panels[i],k=cutIdxOf(p);if(k<0)return;const E=SCENES[SCUR].pageEdits||=[],ed=E[k]||=({});if(v===(SCENES[SCUR].gen||'gpt'))delete ed.gen;else ed.gen=v;saveScenes();renderConti()}
const sheetNames=()=>naiChars().filter(c=>IMG.char[c.name]).map(c=>c.name);
function gptOf(x,L){{const e=promptEditOf(x.i);if(e&&e.gpt!=null)return e.gpt}const ps=state.panels,ref=dbRefOf(x.p);
  return RP.cut(x.p,x.i,ps,{chars:naiChars(),style:NAISTYLE,nai:x.o,refNames:sheetNames().filter(n=>(x.o.layerCast||[]).some(c=>c.name===n)),props:propsFor,dbRef:ref&&{...ref,text:CUTTEXT?.get(ref.id)||''},sceneMood:sceneMoodOf(SCUR),an:state.an.map(a=>a&&{narr:narrLabel(a.narr),goal:a.goal}),rough:roughOf(x.i)}).natural}
// 러프 원고에서 온 컷: 메모(pageEdits[컷].rough) + 잘라 둔 러프 그림(IMG.rough)
function roughOf(i){const k=cutIdxOf(state.panels[i]),m=k<0?null:(SCENES[SCUR].pageEdits||[])[k]?.rough,img=IMG.rough[roughId(SCENES[SCUR].id,i)];return m||img?{...(m||{}),img:!!img}:null}
// 연출 DB 근거: 이 컷 구도가 따른 실제 웹툰 컷(패턴의 원본 컷 ID → 샷·앵글은 패턴에서, 내용 글은 db/cut-text.json에서 생성 때만 읽음)
let PATCUT=null,CUTTEXT=null;
function dbRefOf(p){if(!p?.src)return null;if(!PATCUT){PATCUT=new Map();(PATS||[]).forEach(x=>(x.cuts||[]).forEach(c=>c.id&&PATCUT.set(c.id,c)))}
  const c=PATCUT.get(p.src);return{id:p.src,shot:c?.shot||'',angle:c?.ang||''}}
async function loadCutText(){if(CUTTEXT)return;try{const r=await fetch('db/cut-text.json');const d=r.ok?await r.json():null;CUTTEXT=new Map((d?.rows||[]).map(x=>[x[0],String(x[1]||'').slice(0,120)]))}catch(_){CUTTEXT=new Map()}}
// 컷마다 생성 방식(gpt/nai)을 보낼 때만 붙임(서명에는 안 넣음 — 방식을 바꿔도 만든 결과가 '예전 것'이 되지 않게)
const withGen=(pl,force)=>({...pl,cuts:pl.cuts.map(c=>({...c,gen:force||genOf(c.n-1)}))});
const withDb=pl=>({...pl,cuts:pl.cuts.map(c=>c.dbRef?{...c,dbRef:{...c.dbRef,text:CUTTEXT?.get(c.dbRef.id)||''}}:c)});
function naiPayload(){const L=naiRuleCuts(),chars=naiChars();
  const sceneText=L.map(({p})=>[p.act,p.caption,...(p.dialogs||[]).map(d=>d.text)].join(' ')).join(' ');
  return{format:2,title:SCENES[SCUR].title||'',sceneMood:{emotion:sceneMoodOf(SCUR),tags:(NAI.SCENE_MOOD[sceneMoodOf(SCUR)]||[]).join(', ')},world:worldBrief(),lore:loreHits(sceneText).map(e=>({name:e.name,category:LORE_CAT[e.cat]?.[0]||e.cat,keywords:e.keys||'',description:(e.desc||'').slice(0,600),tags:loreTagList(e).join(', ')})),props:(()=>{const m=new Map();L.forEach(({p,o})=>propsFor(p).filter(x=>(o.props||[]).some(v=>v.name===x.name)).forEach(x=>m.set(x.name,{name:x.name,look:x.look,tags:x.tags})));return[...m.values()]})(),style:NAISTYLE,chars:chars.filter(c=>L.some(({o})=>o.chars.some(x=>x.name===c.name))).map(c=>({name:c.name,gender:c.body==='male'?'male':'female',tags:NAITAGS[c.name]??NAI.lookTags(c.look).join(', '),look:c.look})),
    cuts:L.map(({p,i,o})=>{const a=state.an[p.chunk];return{n:i+1,size:`${o.size.w}x${o.size.h}`,focus:o.mode,shot:p.shot,angle:p.ang,emotion:p.emo,intensity:p.i,peak:p.vng==='P',role:p.vng+' '+(p.role||''),trans:p.trans||'',gapAfter:RP.gapTag(p.gap??0.3),who:p.who||'',action:p.act,ruleActions:((o.read&&o.read.per[p.who])||NAI.poseTags(p.act)).join(', '),ruleRead:o.read?{byChar:Object.fromEntries(Object.entries(o.read.per).map(([k,v])=>[k,v.join(', ')])),crowd:o.read.crowd.join(', '),together:o.read.spatial.join(', '),whoGuess:o.read.whoGuess}:null,rulePlace:(o.place||[]).join(', '),missingAction:o.missAct||'',ruleDropped:((o.read&&o.read.dropped)||[]).map(d=>`${d.who||'?'}: ${d.tags.join(', ')} (${({neg:'안 함',try:'하려다 맒',cond:'가정',con:'대조 앞 절'})[d.why]||d.why})`).join(' / '),dbRef:dbRefOf(p),dbNote:o.dbNote||'',props:(o.props||[]).map(x=>x.name),offscreen:(o.propsOff||[]).map(x=>({name:x.name,show:x.emit.join(', ')||'없음'})),
      dialogs:(p.dialogs||[]).map(d=>({who:d.who||'',note:d.note||'',text:d.text})),caption:p.caption||'',sfx:p.sfx||[],story:a?[narrLabel(a.narr),a.goal,state.ranks[p.chunk]?.[state.pick[p.chunk]]?.p?.name].filter(Boolean).join(' · '):'',draft:{base:o.base,chars:o.chars.map(c=>({name:c.name,cell:c.pos.cell,prompt:c.prompt}))}}})}}
function ainFor(){const r=AIN[SCENES[SCUR].id];if(!r||!state.panels.length)return null;return{...r,stale:r.sig!==sigOf(naiPayload())}}
// 프롬프트 직접 고치기: 컷마다 pageEdits[컷].prompt = {base, chars:{이름:글}, gpt} — 있으면 자동 프롬프트 대신 이 글(복사·저장·생성 모두)
const promptEditOf=i=>{const k=cutIdxOf(state.panels[i]);return k<0?null:(SCENES[SCUR].pageEdits||[])[k]?.prompt||null};
function setPromptEdit(i,f,name,v){const k=cutIdxOf(state.panels[i]);if(k<0)return;const E=SCENES[SCUR].pageEdits||=[],ed=E[k]||=({}),pe=ed.prompt||={};
  if(f==='char'){pe.chars||={};if(v==null)delete pe.chars[name];else pe.chars[name]=v;if(!Object.keys(pe.chars).length)delete pe.chars}else if(v==null)delete pe[f];else pe[f]=v;
  if(!Object.keys(pe).length)delete ed.prompt;saveScenes()}
function applyPromptEdit(x){const e=promptEditOf(x.i);if(!e)return x;const o={...x.o,edited:true};
  if(e.base!=null)o.base=e.base;if(e.chars)o.chars=o.chars.map(c=>e.chars[c.name]!=null?{...c,prompt:e.chars[c.name]}:c);return{...x,o}}
function naiCuts(){return naiCutsAuto().map(applyPromptEdit)}
function naiCutsAuto(){const L=naiRuleCuts(),ai=NAIVIEW==='ai'&&ainFor();if(!ai||ai.stale)return stripForeignProps(L);
  const byCut=new Map(ai.cuts.map(c=>[c.n,c]));if(!CUTTEXT)loadCutText().then(()=>{if(VIEW==='layout')renderConti()});
  return stripForeignProps(L.map(x=>{const a=NAI.audit?NAI.audit(x.o,byCut.get(x.i+1)):{result:byCut.get(x.i+1),fixes:[]};const o=a.result&&typeof a.result.base==='string'?NAI.refine(x.o,a.result):x.o;return{...x,o:{...o,fixes:a.fixes}}}))}
const CT_EDIT=new Set(),CT_BUSY=new Set();
const CT_EMOS=['평온','개그','설렘','기쁨','다정','당황','의아','놀람','긴장','냉담','분노','쓸쓸','회상','결의'];
let naiBusy=false,NAI_MSG='',NAI_ERR=false,NAI_DONE=0;
// 컷 프롬프트 생성 상태: 콘티 머리의 버튼·상태 글자에 바로 보임(생성 중 → 생성 완료 4초 → 원래대로). 실패하면 빨간 글자로 이유
function naiBtnSync(){const done=!naiBusy&&NAI_DONE&&Date.now()-NAI_DONE<4000;
  document.querySelectorAll('[data-act="nairefine"]').forEach(b=>{b.disabled=naiBusy;b.classList.toggle('busy',naiBusy);b.classList.toggle('done',!!done);b.setAttribute('aria-busy',naiBusy?'true':'false');
    b.innerHTML=naiBusy?'<i class="spin" aria-hidden="true"></i>생성 중…':done?'✓ 생성 완료':'컷 프롬프트 생성'});
  document.querySelectorAll('.ct-naist').forEach(x=>{x.textContent=NAI_MSG;x.classList.toggle('err',NAI_ERR)})}
// 작화 설정 값의 출처: 자동(외형 규칙)·생성(Claude)·직접(작가가 고침)
var ARTGEN;try{ARTGEN=JSON.parse(localStorage.getItem('rough-art-gen')||'{}')}catch(_){ARTGEN={}}ARTGEN.chars||={};
function artSrc(name,v){if(NAITAGS[name]==null)return '자동';if(ARTGEN.chars[name]===v)return '생성';return ''}
let artBusy=false;
async function artGen(){if(artBusy)return;const chars=naiChars().filter(c=>!/^(나|너|모두|사람들)$/.test(c.name));
  if(!chars.length&&!worldBrief()?.name){toast('캐릭터나 세계관을 먼저 적어 주세요');return}
  if(needKey()){openKey(artGen);return}
  const st=t=>{const e=$('#artst');if(e)e.textContent=t};artBusy=true;const btn=document.querySelector('[data-act="artgen"]');if(btn)btn.disabled=true;
  const payload={world:worldBrief(),style:NAISTYLE===NAI_STYLE_DEF?'':NAISTYLE,chars:chars.map(c=>({name:c.name,gender:c.body==='male'?'male':'female',look:c.look||'',tags:NAITAGS[c.name]??NAI.lookTags(c.look).join(', ')}))};
  let mod;try{mod=await import('./claude.js');const r=await mod.genArt(AIKEY,payload,{onStatus:st});st('');artCompare(r,chars)}
  catch(err){console.error(err?.status||err?.name||'error');const m=mod?mod.explain(err):'Claude 모듈을 불러오지 못했어요';st(m);if(err?.status===401){setKey('',null);openKey(artGen,m)}}
  finally{artBusy=false;if(btn)btn.disabled=false}}
// 바로 덮어쓰지 않고 지금/제안을 나란히: 작가가 직접 고친 값은 기본으로 체크 해제
function artCompare(r,chars){let d=$('#artdlg');if(!d){d=document.createElement('dialog');d.id='artdlg';d.className='keydlg artdlg';document.body.appendChild(d)}
  const rows=[{k:'style',name:'화풍 태그',cur:NAISTYLE,next:(r.style||'').trim(),on:NAISTYLE===NAI_STYLE_DEF||ARTGEN.style===NAISTYLE}];
  for(const x of r.chars||[]){const c=chars.find(c=>c.name===x.name);if(!c)continue;const cur=NAITAGS[c.name]??NAI.lookTags(c.look).join(', ');rows.push({k:'c:'+c.name,name:c.name,cur,next:(x.tags||'').trim(),on:artSrc(c.name,cur)!==''})}
  d.innerHTML=`<h3>작화 프롬프트 제안</h3><p>체크한 것만 바꿔요. 직접 고친 값은 체크를 풀어 두었어요.</p><div class="artcmp">${rows.map((x,n)=>`<label class="artrow"><input type="checkbox" data-n="${n}"${x.on&&x.next&&x.next!==x.cur?' checked':''}${!x.next||x.next===x.cur?' disabled':''}><b>${esc(x.name)}</b><span class="was">${esc(x.cur||'(비어 있음)')}</span><span class="now">${esc(x.next||'(제안 없음)')}</span></label>`).join('')}</div><div class="btnrow"><button class="btn" data-r="no">취소</button><button class="btn dark" data-r="go">적용</button></div>`;
  d.onclick=e=>{const k=e.target.closest('[data-r]')?.dataset.r;if(!k)return;
    if(k==='go'){let n=0;d.querySelectorAll('input[data-n]:checked').forEach(i=>{const x=rows[+i.dataset.n];n++;
        if(x.k==='style'){NAISTYLE=x.next;ARTGEN.style=x.next;try{localStorage.setItem('rough-nai-style',NAISTYLE)}catch(_){}}
        else{const nm=x.k.slice(2);NAITAGS[nm]=x.next;ARTGEN.chars[nm]=x.next}});
      saveNaiTags();try{localStorage.setItem('rough-art-gen',JSON.stringify(ARTGEN))}catch(_){}$('#naistyle').value=NAISTYLE;renderNai();toast(n?`작화 프롬프트 ${n}개를 바꿨어요 · 컷 프롬프트 생성을 다시 누르면 컷에도 반영돼요`:'바꾼 것이 없어요',2600)}
    d.close()};d.showModal()}
// 컷별 지시사항: 씬마다 컷 번호로 저장. 컷 프롬프트 생성(씬 전체)에도 note로 같이 보냄(서명에는 넣지 않음 — 지시만 적어도 '예전 것' 표시가 뜨지 않게)
var CTNOTE;try{CTNOTE=JSON.parse(localStorage.getItem('rough-ct-note')||'{}')}catch(_){CTNOTE={}}
const ctNote=i=>(CTNOTE[SCENES[SCUR].id]||{})[i]||'';
function setCtNote(i,v){const sid=SCENES[SCUR].id,m=CTNOTE[sid]||={};if(v.trim())m[i]=v;else delete m[i];if(!Object.keys(m).length)delete CTNOTE[sid];try{localStorage.setItem('rough-ct-note',JSON.stringify(CTNOTE))}catch(_){}}
const withNotes=pl=>({...pl,cuts:pl.cuts.map(c=>{const n=ctNote(c.n-1).trim();return n?{...c,note:n}:c})});
// opt.gen: 모든 컷을 이 방식으로(그림 작업 탭 NovelAI 초안 = 'nai') · opt.merge: 지금 결과에 컷별로 덮어씀(GPT 장면 지시 등 다른 칸은 남김) · 성공하면 true
async function naiRefine(opt={}){if(naiBusy)return false;if(!state.panels.length){toast('컷이 없어요');return}if(ensureProps(CUTS).added.length)compute(false);
  if(needKey()){if(opt.then)openKey(opt.then);else openKey(naiRefine);return false}const st=t=>{$('#naist').textContent=t;NAI_MSG=t;naiBtnSync()};naiBusy=true;NAI_ERR=false;NAI_DONE=0;$('#naibtn').disabled=true;st('Claude에 보내는 중… 컷이 많으면 1분 안팎 걸려요');const sid=SCENES[SCUR].id,payload=naiPayload();
  let mod;try{mod=await import('./claude.js');await loadCutText();const send=withGen(withDb(withNotes(payload)),opt.gen),sk=opt.sketches||[],r=opt.only?await mod.refineNaiCuts(AIKEY,send,opt.only,{onStatus:st,sketches:sk,why:'작가가 이 컷들에 스케치를 새로 넣었다.'}):await mod.refineNai(AIKEY,send,{onStatus:st,sketches:sk});
    {const got=new Set((r.cuts||[]).map(c=>c.n)),miss=send.cuts.map(c=>c.n).filter(n=>!opt.only||opt.only.includes(n)).filter(n=>!got.has(n));if(miss.length&&mod.refineNaiCuts){try{st(`빠진 컷 ${miss.join(', ')}번을 한 번 더 받는 중`);const r2=await mod.refineNaiCuts(AIKEY,send,miss,{onStatus:st,sketches:sk});r.cuts=[...(r.cuts||[]),...r2.cuts];r.props=[...(r.props||[]),...r2.props];r.actions=[...(r.actions||[]),...r2.actions];r.places=[...(r.places||[]),...r2.places]}catch(e){console.warn(e)}}}const np=savePropTags(r.props),nl=learnActions([...(r.actions||[]),...(r.places||[]).map(x=>({...x,kind:'place'}))]);if(nl)setTimeout(()=>toast(`새 동작 ${nl}개를 배웠어요 · 다음부터 규칙 초안에도 들어가요`,2400),2800);
    {const prev=opt.merge&&AIN[sid]&&AIN[sid].sig===sigOf(payload)?AIN[sid].cuts||[]:[],byN=new Map(prev.map(c=>[c.n,c]));const cuts=(r.cuts||[]).map(c=>opt.skSig&&opt.skSig[c.n]?{...c,sk:opt.skSig[c.n]}:c).map(c=>{const o=byN.get(c.n);if(!o)return c;const m={...o,...c};if(!c.scene&&o.scene)m.scene=o.scene;return m});prev.forEach(c=>{if(!cuts.some(x=>x.n===c.n))cuts.push(c)});
    AIN[sid]={sig:sigOf(np?naiPayload():payload),cuts,model:r.model,at:Date.now(),...(opt.gen?{draw:Date.now()}:{})};}try{localStorage.setItem('rough-ai-nai',JSON.stringify(AIN))}catch(_){}
    NAIVIEW='ai';naiBusy=false;NAI_DONE=Date.now();st(`컷 ${r.cuts?.length||''}개 프롬프트를 만들었어요 · ${new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}`);setTimeout(naiBtnSync,4100);toast('컷 프롬프트를 만들었어요 · 카드마다 바뀐 프롬프트를 확인해 주세요',2600);if(SCENES[SCUR].id===sid&&VIEW==='layout'){renderNai();renderTable()}return true}
  catch(err){console.error(err?.status||err?.name||'error');const m=mod?mod.explain(err):'Claude 모듈을 불러오지 못했어요';naiBusy=false;NAI_ERR=true;st('생성하지 못했어요 · '+m);if(opt.gen)toast('Claude 추론을 못 했어요 · '+m,3200);if(err?.status===401){setKey('',null);openKey(opt.then||naiRefine,m)}return false}finally{naiBusy=false;$('#naibtn').disabled=false;naiBtnSync()}}
$('#naiview').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;NAIVIEW=b.dataset.v;renderNai()});
// 전체 복사: 기본 프롬프트와 캐릭터 프롬프트만, 각 줄 끝에 쉼표, 빈 줄로 구분
// 같은 태그가 두 번 들어가면(예: 1girl, 1girl) 한 번만
const tagDedup=t=>{const seen=new Set();return String(t).split(',').map(x=>x.trim()).filter(x=>x&&!seen.has(x.toLowerCase())&&seen.add(x.toLowerCase())).join(', ')};
const naiCopy=o=>[withArtist(tagDedup(o.base)),...o.chars.map(c=>tagDedup(c.prompt))].map(t=>t.replace(/,\s*$/,'')+',').join('\n\n');
const cutCopy=(x)=>genOf(x.i)==='gpt'?gptOf(x):naiCopy(x.o);
// 저장: 설명 없이 프롬프트만(컷 하나 = 기본 + 인물 프롬프트를 빈 줄로, 컷 사이는 빈 줄 두 개)
function naiText(){return naiCuts().map(x=>`[컷 ${x.i+1} · ${genOf(x.i)==='gpt'?'GPT':'NovelAI'}]\n`+cutCopy(x)).join('\n\n\n')+'\n'}
function renderNai(){if(VIEW==='layout')setTimeout(renderConti);$('#naistyle').value!==NAISTYLE&&document.activeElement!==$('#naistyle')&&($('#naistyle').value=NAISTYLE);
  const chars=naiChars().filter(c=>!/^(나|너|모두|사람들)$/.test(c.name));
  $('#naichars').innerHTML=chars.length?chars.map(c=>{const v=NAITAGS[c.name]??NAI.lookTags(c.look).join(', '),src=artSrc(c.name,v),im=IMG.char[c.name];
    return `<div class="naichar"><span class="av" style="${im?'':`background:${avBg(c.name)}`}">${im?`<img src="${im.src}" alt="">`:esc(c.name.slice(0,1))}</span><b>${esc(c.name)}${src?`<em class="art-src${src==='자동'?' auto':''}">${src}</em>`:''}</b><input data-naitag="${esc(c.name)}" value="${esc(v)}" spellcheck="false" aria-label="${esc(c.name)} 태그" placeholder="예: 1girl, brown hair, ponytail, maid"><button class="link" data-act="sheetcopy" data-n="${esc(c.name)}" title="NovelAI로 이 인물의 캐릭터 시트(흰 배경·전신·정면/옆/뒤)를 뽑는 프롬프트 · 뽑은 그림을 캐릭터 이미지로 넣으면 GPT 컷에 참고로 붙어요">시트 프롬프트</button><button class="link naidel" data-act="naireset" data-n="${esc(c.name)}" title="이 인물 태그 지우기 · 비우면 특징 글에서 자동으로 만들어요"${NAITAGS[c.name]==null?' hidden':''}>지우기</button></div>`}).join(''):'<p class="empty">캐릭터 페이지에 인물을 넣어주세요.</p>';
  {const e=$('#artstylesrc');if(e){const t=NAISTYLE===NAI_STYLE_DEF?'기본':ARTGEN.style===NAISTYLE?'생성':'';e.textContent=t;e.className='art-src'+(t==='기본'?' auto':'')}}
  const ps=state.panels,sc=ps.length?sceneFor(ps[0]):null;
  $('#nairefs').innerHTML=chars.map(c=>`<span class="${IMG.char[c.name]?'on':'off'}">${IMG.char[c.name]?'●':'○'} ${esc(c.name)} 캐릭터 이미지 ${IMG.char[c.name]?'있음 → Character Reference':'없음'}</span>`).join('')+`<span class="${sc?'on':'off'}">${sc?'●':'○'} 장면 이미지 ${sc?'있음 → Vibe Transfer':'없음'}</span><button class="btn" data-view="write">씬에서 이미지 등록</button>`;
  const ai=ainFor();$('#naiview').hidden=!ai;document.querySelectorAll('#naiview button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===NAIVIEW));
  if(ai&&!naiBusy)$('#naist').textContent=ai.stale?'현재 초안을 표시해요. Claude로 다시 다듬을 수 있어요':`다듬은 결과 · ${new Date(ai.at).toLocaleString()}`;
  if(!ps.length){$('#ncards').innerHTML='<p class="empty">씬 단계에서 컷을 적어주세요.</p>';$('#naicount').textContent='';return}
  $('#naicount').textContent=`이미지 ${cutCount(SCUR,ps)}/${ps.length}`;if($('#naistat2'))$('#naistat2').textContent=`이미지 ${cutCount(SCUR,ps)}/${ps.length}`;
  const blk=(t,sub,txt)=>`<div class="nf"><header><h4>${t}</h4><button class="btn" data-act="ncopy">복사</button></header><pre>${esc(txt)}</pre></div>`;
  $('#ncards').innerHTML=naiCuts().map(({p,i,o})=>{const im=cutImg(SCUR,i,p),S=o.settings;
    return naiCardC(p,i,o,im,blk);
  }).join('')}
// 콘티 = 컷마다 [그림 넣기 | NovelAI 프롬프트]. 그 밖의 연출 설정·전체 미리보기는 이 화면에서 뺌(연출은 씬 글 {…}로)
// 콘티 작업 상태: 그림 없는 컷만 보기 · 복사한 컷(붙여 넣기 대상) · 지금 컷(J/K)
var CT_EMPTY=false,CT_CUR=-1,CT_COPIED=new Set();
function ctClearCopied(){CT_COPIED.clear();if(target&&target.kind==='cut')target=null}
// 프롬프트 칸: 모든 컷에 똑같이 붙는 화풍 태그는 흐리게(복사에는 그대로 들어감)
// 프롬프트 칸: 모든 컷에 똑같이 붙는 화풍 태그는 흐리게(복사에는 그대로 들어감)
// NovelAI 바로 생성: 영구 API 토큰(pst-…)은 이 브라우저에만 저장. 캐릭터 시트·NovelAI 방식 컷을 툴에서 바로 만들어 칸에 넣음
var NAIKEY='';try{NAIKEY=localStorage.getItem('rough-nai-key')||sessionStorage.getItem('rough-nai-key')||''}catch(_){}
if(SV)NAIKEY=SP_KEY;  // 중계 서버 모드: NovelAI도 Cloudflare 토큰으로
// 캐릭터 참고(Precise Reference)는 Anlas가 드는 기능이라 기본은 끔(Opus 무료 생성 조건에서 벗어남). 콘티 「캐릭터 참고」로 켬
var NAI_REF=false;try{NAI_REF=localStorage.getItem('rough-nai-ref')==='1'}catch(_){}
const NAI_GEN=new Map();  // 'sheet:이름' | 'cut:번호' → 상태 글
function setNaiKey(k,keep){NAIKEY=k;if(isPassKey(k))return;try{localStorage.removeItem('rough-nai-key');sessionStorage.removeItem('rough-nai-key');if(k)(keep?localStorage:sessionStorage).setItem('rough-nai-key',k)}catch(_){}}
// 사이트 비번: 출입증이 있으면 키를 넣지 않은 쪽(Claude·NovelAI)을 중계 서버로. 출입증이 사라지면(만료·비번 바뀜) 되돌림
function passApply(){if(!SP?.valid())return false;if(!AIKEY&&SP.has('claude'))AIKEY=SP_KEY;if(!NAIKEY&&SP.has('nai'))NAIKEY=SP_KEY;renderKey();if(VIEW==='layout')renderConti();return true}
if(SP?.on)setTimeout(()=>{SP.onChange(s=>{if(s||SV)return;if(isPassKey(AIKEY))AIKEY='';if(isPassKey(NAIKEY))NAIKEY='';renderKey();if(VIEW==='layout')renderConti()});
  if(SV&&!SP.valid()){let skip=false;try{skip=sessionStorage.getItem('pass-skip')==='1'}catch(_){}if(!skip)setTimeout(()=>SP.prompt().then(ok=>{if(ok){passApply();toast('사이트 비번으로 들어왔어요')}else try{sessionStorage.setItem('pass-skip','1')}catch(_){}}),400);return}
  if(!passApply()&&!AIKEY){let skip=false;try{skip=sessionStorage.getItem('pass-skip')==='1'}catch(_){}
    if(!skip)setTimeout(()=>SP.prompt().then(ok=>{if(ok&&passApply())toast('사이트 비번으로 들어왔어요');else try{sessionStorage.setItem('pass-skip','1')}catch(_){}}),400)}},0)
function openNaiKey(then){let d=$('#naikeydlg');if(!d){d=document.createElement('dialog');d.id='naikeydlg';d.className='keydlg';document.body.appendChild(d)}
  const viaPass=isPassKey(NAIKEY);
  d.innerHTML=`<h3>NovelAI 연결</h3>${viaPass?'<p><b>사이트 비번으로 연결됨</b> · 내 토큰을 넣으면 그 토큰을 써요</p>':''}<p>NovelAI 웹사이트 → 계정 설정(User Settings) → Account → <b>Get Persistent API Token</b>에서 받은 토큰(pst-…)을 넣어 주세요. 토큰은 이 브라우저에만 저장되고, 그림을 만들 때 NovelAI에만 보내요.</p>
    <p class="hint">공식 문서로 공개된 API가 아니라 NovelAI 웹사이트가 쓰는 주소를 불러요. 그림마다 Anlas가 쓰여요(Opus 구독은 1024×1024·28단계 이하 한 장 무료, 캐릭터 참고를 붙이면 +5). 배포 페이지에서 브라우저가 막으면 <code>python3 rough/serve.py</code>로 열어 주세요.</p>
    <input id="naikin" type="password" placeholder="pst-…" value="${viaPass?'':esc(NAIKEY)}" autocomplete="off" spellcheck="false" aria-label="NovelAI 토큰">
    <label class="ct-fit"><input type="checkbox" id="naikeep" checked> 이 브라우저에 기억</label>
    <label class="ct-fit"><input type="checkbox" id="nairef"${NAI_REF?' checked':''}> 컷을 만들 때 캐릭터 시트를 캐릭터 참고로 붙이기(유료 · Opus 무료 생성에서 빠짐)</label>
    <div class="btnrow">${NAIKEY&&!viaPass?'<button class="btn" data-r="del">토큰 지우기</button>':''}<span class="grow"></span><button class="btn" data-r="no">닫기</button><button class="btn dark" data-r="go">저장</button></div>`;
  d.onclick=e=>{const k=e.target.closest('[data-r]')?.dataset.r;if(!k)return;
    if(k==='go'){const v=$('#naikin').value.trim()||(viaPass?SP_KEY:'');setNaiKey(v,$('#naikeep').checked);NAI_REF=$('#nairef').checked;try{localStorage.setItem('rough-nai-ref',NAI_REF?'1':'0')}catch(_){}d.close();renderConti();toast(v?'NovelAI를 연결했어요':'토큰을 비웠어요');if(v&&then)then();return}
    if(k==='del'){setNaiKey('');d.close();renderConti();toast('NovelAI 토큰을 지웠어요');return}d.close()};d.showModal();setTimeout(()=>$('#naikin').focus(),0)}
const naiBusyBtn=(key,label,attr)=>{const st=NAI_GEN.get(key);return `<button type="button" class="tpill${st?' busy':''}" ${attr}${st?' disabled':''} title="NovelAI로 바로 만들어 칸에 넣어요${SV?' · 사이트 비번(Cloudflare 중계)으로':NAIKEY?'':' · 처음엔 NovelAI 토큰을 넣어요'}">${st?`<i class="spin" aria-hidden="true"></i>${esc(st)}`:label}</button>`};
async function naiRun(key,opts,done){if(NAI_GEN.has(key))return;const again=()=>naiRun(key,opts,done);
  if(SV&&!SP.valid()){SP.prompt().then(ok=>{if(ok){passApply();again()}});return}
  if(!NAIKEY){if(SP?.on&&!SP.valid()){SP.prompt().then(ok=>{if(ok&&passApply()&&NAIKEY)again();else openNaiKey(again)});return}openNaiKey(again);return}
  const API=window.RoughNaiApi;if(!API){toast('NovelAI 모듈을 불러오지 못했어요');return}
  const st=t=>{NAI_GEN.set(key,t);const b=document.querySelector(`[data-naigenkey="${CSS.escape(key)}"]`);if(b)b.innerHTML=`<i class="spin" aria-hidden="true"></i>${esc(t)}`};
  NAI_GEN.set(key,'준비 중');renderConti();
  try{if(opts.upscale){st('업스케일 중');const blob=await API.upscale(NAIKEY,opts.upscale,{onStatus:st});await done(new File([blob],key.replace(/[^\w가-힣]+/g,'-')+'.png',{type:'image/png'}));return}
    const c=API.cost(API.payload(opts));st(`생성 중 · ${costTxt(c)}`);const blob=await API.generate(NAIKEY,opts,{onStatus:st}),pp=API.payload(opts).parameters,f=new File([blob],key.replace(/[^\w가-힣]+/g,'-')+'.png',{type:'image/png'});f.naiOrig={w:pp.width,h:pp.height};await done(f);toast('NovelAI 그림을 넣었어요')}
  catch(err){console.warn(err);toast(err.message||'NovelAI 생성 실패',4200);if(err.status===401){if(err.pass||SV)SP?.prompt(err.message).then(ok=>ok&&passApply());else openNaiKey()}}
  finally{NAI_GEN.delete(key);if(VIEW==='layout')renderConti()}}
// 예상 비용 표시: Opus 무료 조건(1024×1024 이하·28단계·1장·캐릭터 참고 없음)이면 「Opus 무료」, 아니면 「약 n Anlas」
const naiCost=opts=>{try{return window.RoughNaiApi?RoughNaiApi.cost(RoughNaiApi.payload(opts)):null}catch(_){return null}};
const costTxt=c=>!c?'':c.opusFree?'Opus 무료':`약 ${c.anlas} Anlas`;
const costLabel=c=>!c?'':` <small class="ct-cost${c.opusFree?' free':''}">${c.opusFree?'<span class="lg">Opus </span>무료':`<span class="lg">약 </span>${c.anlas} Anlas`}</small>`;
const sheetOpts=n=>{const c=naiChars().find(x=>x.name===n)||{name:n},sp=NAI.sheetPrompt(c,NAITAGS[n]??NAI.lookTags(c.look).join(', '),NAISTYLE);return{prompt:sp.base,artist:NAIARTIST,negative:sp.uc,width:832,height:1216,ucPreset:true}};
const cutRefNames=o=>NAI_REF?(o.chars||[]).map(c=>c.name).filter(n=>IMG.char[n]).slice(0,1):[];
const cutOpts=(o,refs)=>{const S=o.settings||{};return{prompt:o.base,artist:NAIARTIST,negative:o.uc||'',chars:(o.chars||[]).map(c=>({prompt:c.prompt,x:c.pos?.x,y:c.pos?.y})),width:o.size.w,height:o.size.h,steps:S.steps,scale:S.guidance,sampler:S.sampler,noise:S.noise,rescale:S.rescale,refs}};
async function naiGenSheet(n){const c=naiChars().find(x=>x.name===n)||{name:n},sp=NAI.sheetPrompt(c,NAITAGS[n]??NAI.lookTags(c.look).join(', '),NAISTYLE);
  await naiRun('sheet:'+n,sheetOpts(n),f=>attach(f,{kind:'char',key:n}))}
async function naiGenCut(i){const x=naiCuts()[i];if(!x)return;const o=x.o,S=o.settings||{};
  const refs=window.RoughNaiApi?await Promise.all(cutRefNames(o).map(n=>RoughNaiApi.refImage(IMG.char[n].src))).catch(()=>[]):[];
  await naiRun('cut:'+i,cutOpts(o,refs),f=>attachCuts([f],i))}
// 콘티 맨 위 캐릭터 시트(NovelAI): GPT로 만드는 컷에 나오는 인물마다 시트 프롬프트 + 시트 그림 칸(넣으면 그 인물 캐릭터 이미지 = GPT 참고 이미지)
function sheetSection(L){const names=[...new Set(L.filter(x=>genOf(x.i)==='gpt').flatMap(x=>(x.o.layerCast||[]).map(c=>c.name)))];if(!names.length)return '';
  const chars=naiChars(),miss=names.filter(n=>!IMG.char[n]);
  return `<details class="ct-sheets"${miss.length?' open':''}><summary><b>캐릭터 시트 (NovelAI)</b> <span>${miss.length?`<span class="ct-warn">${miss.length}명 시트 없음 — GPT 컷 전에 먼저 만들어 넣어 주세요</span>`:`${names.length}명 모두 시트 있음 · GPT 컷에 참고 이미지로 함께 올려요`}</span></summary>
    <p class="hint">NovelAI에 아래 프롬프트를 넣어 인물마다 시트(흰 배경·전신 정면·옆·뒤)를 뽑고, 그 그림을 칸에 넣거나(Ctrl+V도 됨) 끌어다 놓으세요. 넣은 시트는 이 인물이 나오는 모든 GPT 컷 프롬프트에 「n번 이미지」로 연결돼요.</p>
    <div class="ct-sheetl">${names.map(n=>{const c=chars.find(x=>x.name===n)||{name:n},sp=NAI.sheetPrompt(c,NAITAGS[n]??NAI.lookTags(c.look).join(', '),NAISTYLE),im=IMG.char[n];
      return `<div class="ct-sheet" data-sheet="${esc(n)}"><div class="drop ct-sheetimg${im?' has':''}" data-sheetslot="${esc(n)}" tabindex="0" role="button" aria-label="${esc(n)} 캐릭터 시트 ${im?'바꾸기':'넣기'}">${im?`<img src="${im.src}" alt="${esc(n)} 시트">`:'<span class="ct-plus"><b>+</b>시트 넣기</span>'}</div>
        <div class="ct-sheetp"><div class="ct-ph"><b>${esc(n)}</b>${im?'<span class="tag">시트 있음</span>':''}${origBtn('char',n,im)}<button class="tpill" data-act="sheetcopy" data-n="${esc(n)}">시트 프롬프트 복사</button>${naiBusyBtn('sheet:'+n,'NovelAI로 생성'+costLabel(naiCost(sheetOpts(n))),`data-naigensheet="${esc(n)}" data-naigenkey="sheet:${esc(n)}"`)}</div>${ctBlk('기본 프롬프트',withArtist(sp.base))}${ctBlk('제외 태그 <small>Undesired Content</small>',sp.uc)}</div></div>`}).join('')}</div></details>`}
// GPT 프롬프트: 문장 글이라 태그처럼 쪼개거나 흐리게 하지 않고 그대로, 길면 칸 안에서 스크롤
function gptBlk(title,txt,ek){if(ek&&PE_OPEN===ek)return peEditor(title,txt,ek,true);return `<div class="nf ct-gptb"><header><h4>${title}${ek?peBadge(ek):''}</h4>${ek?peBtns(ek):''}<button class="btn" data-act="ncopy">복사</button></header><pre class="ct-gpt">${esc(txt)}</pre></div>`}
// 고치기 칸: 저장·취소, 자동으로(고친 것 지우기)
let PE_OPEN='';
const peParse=ek=>{const [i,f,...n]=ek.split('|');return{i:+i,f,name:n.join('|')}};
const peEdited=ek=>{const {i,f,name}=peParse(ek),e=promptEditOf(i);return !!e&&(f==='char'?e.chars?.[name]!=null:e[f]!=null)};
const peBadge=ek=>peEdited(ek)?' <span class="ct-pe-on" title="직접 수정한 프롬프트 · 자동으로 누르면 원래대로">직접 수정</span>':'';
const peBtns=ek=>`<button class="btn" data-pe="${esc(ek)}">수정</button>${peEdited(ek)?`<button class="btn" data-pereset="${esc(ek)}" title="수정한 것을 지우고 자동 프롬프트로">자동으로</button>`:''}`;
function peEditor(title,txt,ek,big){return `<div class="nf ct-pe"><header><h4>${title}</h4></header><textarea class="ct-pein" data-pein="${esc(ek)}" rows="${big?14:4}" spellcheck="false" aria-label="프롬프트 수정">${esc(txt)}</textarea><div class="ct-peact"><button class="btn" data-pecancel>취소</button><button class="btn dark" data-pesave="${esc(ek)}">저장</button></div></div>`}
function ctBlk(title,txt,dim,ek){if(ek&&PE_OPEN===ek)return peEditor(title,txt,ek,false);const tags=String(txt||'').split(/,\s*/);
  const html=tags.map((t,k)=>{const sep=k<tags.length-1?', ':'';return dim&&dim.has(t.trim().toLowerCase())?`<span class="ct-dim">${esc(t)}${sep}</span>`:esc(t)+sep}).join('');
  return `<div class="nf"><header><h4>${title}${ek?peBadge(ek):''}</h4>${ek?peBtns(ek):''}<button class="btn" data-act="ncopy">복사</button></header><pre>${html}</pre></div>`}
var LAYER_MODE=false;try{LAYER_MODE=localStorage.getItem('rough-layer-mode')==='1'}catch(_){}
function renderConti(){const el=$('#conti');if(!el)return;const ps=state.panels,sc=SCENES[SCUR];
  if(!ps.length){el.innerHTML='<p class="empty">씬 단계에서 컷을 적어주세요.</p>';return}
  const L=naiCuts(),done=cutCount(SCUR,ps),ai=ainFor(),dim=new Set(String(NAISTYLE||'').split(',').map(t=>t.trim().toLowerCase()).filter(Boolean));
  if(typeof CT_TAB!=='undefined'&&CT_TAB==='draw'){el.innerHTML=ctTabs()+drawView(L);return}  // 그림 작업 탭(app-draw.js)
  if(typeof CT_TAB!=='undefined'&&CT_TAB==='info'&&typeof drawInfoView==='function'){el.innerHTML=ctTabs()+drawInfoView(L);return}  // §197 정보 탭
  if(typeof CT_TAB!=='undefined'&&CT_TAB==='inpaint'&&typeof inpView==='function'){el.innerHTML=ctTabs()+inpView(L);inpMount();return}  // 콘티 인페인트 탭(app-inpaint.js · §191)
  const has=L.map(({p,i})=>!!cutImg(SCUR,i,p));
  const n=ps.length,pct=Math.round(done/n*100);
  // 버튼: 작화 프롬프트 생성(작화 설정 카드) · 컷 프롬프트 생성(여기). 여러 장 넣기는 그림 칸에 여러 장 끌어다 놓기로
  const head=`<div class="ct-head"><div class="ct-hrow"><h2 data-work>${esc(sc.title||'제목 없는 씬')}</h2><span class="grow"></span>${SV?'':`<button class="link" data-act="naikey" title="NovelAI 영구 API 토큰으로 캐릭터 시트·NovelAI 컷을 툴에서 바로 만들어요">${NAIKEY?'NovelAI 연결됨':'NovelAI 연결'}</button>`}<button class="link" data-act="naidown" title="이 씬 모든 컷 프롬프트를 txt로">프롬프트 저장</button><label class="ct-auto" title="켜면 API 키가 있을 때 이 씬 프롬프트가 없거나 씬 글이 바뀐 뒤 콘티에 오면 Claude로 자동으로 만들어요(씬마다 한 번)"><input type="checkbox" data-naiauto${NAI_AUTO?' checked':''}> 자동</label><button class="link" data-act="learned" title="Claude가 새로 옮겨 규칙 사전에 더한 동작 · 파일로 내보내기·가져오기">배운 동작 ${LEARNED.length+LEARNED_BUILTIN.filter(x=>!LEARNED.some(y=>y.ko===x.ko)).length}</button><button class="tpill" data-act="nairefine">컷 프롬프트 생성</button></div><div class="ct-ratio"><label title="이 씬 컷의 기본 생성 방식 · 컷마다 바꿀 수 있어요">컷 생성 <select data-scgen aria-label="이 씬 컷 생성 방식"><option value="gpt"${(sc.gen||'gpt')==='gpt'?' selected':''}>GPT (캐릭터 시트 참고)</option><option value="nai"${sc.gen==='nai'?' selected':''}>NovelAI</option></select></label><label class="ct-nairef" title="NovelAI 컷을 만들 때 캐릭터 시트를 캐릭터 참고(Precise Reference)로 붙여 얼굴·옷을 고정해요 · Anlas가 들고 Opus 무료 생성에서 빠져요"><input type="checkbox" data-nairef${NAI_REF?' checked':''}> 캐릭터 참고 <small>유료</small></label><label>컷 비율 기준 <select data-ratioref aria-label="컷 비율 기준">${ratioOptions()}</select></label><small>${ratioNote()}</small><label class="ct-fit" title="켜면 그림을 넣은 컷도 칸 높이를 컷 비율로 두고 그림을 칸에 꽉 채워 잘라요 · 끄면 넣은 그림 비율대로 칸 높이가 바뀌어요"><input type="checkbox" data-fitratio${FIT_RATIO?' checked':''}> 넣은 그림도 컷 비율로 맞추기</label><label class="ct-fit" title="씬 전체에 같은 색감·조명을 깔아요 · 자동은 컷 감정(강도 가중)에서 정해요"><span>씬 무드</span> <select data-scenemood aria-label="씬 무드"><option value=""${sc.mood?'':' selected'}>자동 · ${esc(NAI.sceneMood(ps))}</option>${Object.keys(NAI.SCENE_MOOD).map(k=>`<option value="${k}"${sc.mood===k?' selected':''}>${k}</option>`).join('')}</select></label><label class="ct-fit ct-lymode" title="컷 한 장 대신 배경·인물·소품 프롬프트를 따로 만들고, 넣은 그림을 레이어로 겹쳐요 · 배경은 같은 장소 컷끼리, 소품은 모든 컷이 한 장을 같이 써서 모양이 고정돼요"><input type="checkbox" data-layermode${LAYER_MODE?' checked':''}> 요소별 레이어로 뽑기</label></div><p class="ct-naist" aria-live="polite"></p>${NAISTYLE===NAI_STYLE_DEF&&!Object.keys(ARTGEN.chars).length?'<p class="ct-hint">작화 프롬프트를 먼저 만들면 컷마다 화풍이 맞춰져요</p>':''}
    <p class="ct-sub">${done===n?'모든 컷에 그림을 넣었어요':done?`그림 ${n-done}장만 더 넣으면 돼요`:'컷마다 프롬프트를 복사해 그림을 만들고 넣어 주세요'}${ai?(ai.stale?' · <span class="ct-warn">현재 초안을 표시 중이에요 · 컷 프롬프트를 다시 생성할 수 있어요</span>':' · 생성한 컷 프롬프트예요'):''}</p>
    <div class="ct-progw"><div class="ct-prog" role="progressbar" aria-label="그림 넣은 컷" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div><span>${done}/${n}</span></div>
</div>
    <nav class="ct-nav" aria-label="컷 이동"><div class="ct-dots">${L.map(({i})=>`<button type="button" class="ct-dot${has[i]?' on':''}${i===CT_CUR?' cur':''}" data-ctgo="${i}" title="${i+1}번 컷 · ${has[i]?'그림 있음':'그림 없음'}">${has[i]?'✓':i+1}</button>`).join('')}</div>
      <label class="ct-filter"><span>빈 컷만</span><input type="checkbox" role="switch" data-ctempty${CT_EMPTY?' checked':''}><i aria-hidden="true"></i></label>
      <span class="ct-keys" title="J·K 다음·이전 컷 · C 지금 컷 프롬프트 복사 · Ctrl+V 복사한 컷에 그림 붙여 넣기"><span><kbd>J</kbd><kbd>K</kbd>이동</span><span><kbd>C</kbd>복사</span><span><kbd>Ctrl</kbd><kbd>V</kbd>붙여 넣기</span></span></nav>`;
  const LP=LAYER_MODE?layerPlan(SCUR):null;
  el.innerHTML=(typeof ctTabs==='function'?ctTabs():'')+head+sheetSection(L)+L.map(({p,i,o})=>{const im=cutImg(SCUR,i,p),ref=p.ref,rgImg=IMG.rough[roughId(SCENES[SCUR].id,i)];
    return `<article class="ccard${CT_COPIED.has(i)?' copied':''}${i===CT_CUR?' cur':''}" data-ct="${i}"${CT_EMPTY&&im?' hidden':''}>
      <header><b class="ct-no">컷 ${i+1}</b><div class="ct-beat"><p data-work>${esc(p.act)}</p>${(o.props||[]).length||(o.propsOff||[]).length?`<span class="ct-props">${(o.props||[]).map(x=>`<button type="button" class="ct-prop${x.tags?'':' notag'}" data-propvis="${i}" data-name="${esc(x.name)}" title="고정 소품 · 화면에 보임${x.forced?'(직접 정함)':''} · ${esc(x.look||'형태 미정')}${x.tags?' · '+esc(x.tags):' · 태그는 컷 프롬프트 생성 때 Claude가 한 번 정해 고정해요'} · 누르면 화면 밖으로">◆${esc(x.name)}</button>`).join('')}${(o.propsOff||[]).map(x=>`<button type="button" class="ct-prop off" data-propvis="${i}" data-name="${esc(x.name)}" title="${x.why==='source'?'글에서 이 소품은 나온 것(빛·연기 등)의 출처로만 나와 화면에서 뺐어요':x.why==='absent'?'글에서 언급만 돼 화면에서 뺐어요':x.why==='said'?'대사·식자에만 나오고 행동 글에는 없어서 화면에서 뺐어요':'직접 화면 밖으로 정했어요'} · 누르면 화면에 보이게">◆${esc(x.name)} <small>화면 밖${x.emit.length?' · '+esc(x.emit[0])+'만':''}</small></button>`).join('')}</span>`:''}${o.missAct?`<span class="ct-miss" title="동작 사전에 없는 동작이에요 · 「컷 프롬프트 생성」을 누르면 Claude가 동작을 태그로 옮겨요 · 또는 이 컷 수정에서 요청을 적어 이 컷만 다시 만들 수 있어요">동작 태그를 못 찾았어요 · 컷 프롬프트 생성으로 채워요</span>`:''}<small>${esc([o.focus,p.shot,p.ang,p.emo].filter(Boolean).join(' · '))} · ${o.size.w}×${o.size.h}${o.size.exact?'':` <span class="ct-crop" title="생성 후 ${esc(o.size.crop)}">자르기</span>`}</small></div>${o.ai?'<span class="tag">Claude</span>':''}${o.ai&&(o.fixes||[]).length?`<span class="tag fix" title="Claude 결과에서 규칙과 어긋난 부분을 고쳤어요:&#10;${esc(o.fixes.join('\n'))}">자동 보정 ${o.fixes.length}</span>`:''}<button type="button" class="ct-edbtn" data-ctedit="${i}" aria-expanded="${CT_EDIT.has(i)}" title="이 컷의 구도·감정·길이를 고치고 프롬프트를 이 컷만 다시 만들어요">${CT_EDIT.has(i)?'수정 닫기':'이 컷 수정'+(ctNote(i).trim()||['shot','ang','emo','h'].some(f=>p.dir&&p.dir[f]!=null)?' •':'')}</button><button type="button" class="ct-del" data-ctdel="${i}" title="이 컷을 씬에서 지워요 · 씬·편집에도 반영 · Ctrl+Z로 되돌리기" aria-label="${i+1}번 컷 지우기">지우기</button></header>
      ${CT_EDIT.has(i)?ctEditor(p,i):''}
      <div class="ct-body">
        ${LP?`<div class="ct-art">${layerPreview(LP[i],o)}</div>${layerRows(LP[i],o,dim)}`:`<div class="ct-art"><div class="drop ct-drop${im?' has':''}" style="aspect-ratio:${o.size.w}/${o.size.h}" tabindex="0" role="button" data-cutslot="${i}" aria-label="${i+1}번 컷 그림 ${im?'바꾸기':'넣기'}">${im?`<img src="${im.src}" alt="${i+1}번 컷"><span class="ct-swap" aria-hidden="true">그림 바꾸기</span><button class="x" data-delcut="${i}" aria-label="${i+1}번 컷 그림 빼기">×</button>`:`${rgImg?`<img class="ct-ref ct-rough" src="${rgImg.src}" alt="${i+1}번 컷 러프">`:ref?`<img class="ct-ref" src="${ref.thumb||ref.src}" alt="">`:''}<span class="ct-plus"><b>+</b>그림 넣기<small>${CT_COPIED.has(i)?'Ctrl+V로 붙여 넣기':'끌어다 놓아도 돼요'}</small></span>`}</div></div>
        <div class="ct-prompt"><div class="ct-ph"><span class="ct-gen" role="group" aria-label="${i+1}번 컷 생성 방식">${['gpt','nai'].map(v=>`<button type="button" data-ctgen="${i}" data-v="${v}" aria-pressed="${genOf(i)===v}" title="${v==='gpt'?'GPT 이미지로 컷 전체를 그려요 · 캐릭터 시트를 참고 이미지로 함께 올려요':'NovelAI로 컷을 그려요 · 캐릭터는 잘 나오지만 상황 표현은 약해요'}">${v==='gpt'?'GPT':'NovelAI'}</button>`).join('')}</span><button class="tpill${CT_COPIED.has(i)?' done':''}" data-act="ncopyall" data-i="${i}">${CT_COPIED.has(i)?'✓ 복사<span class="lg">했어요</span>':'<span class="lg">프롬프트 </span>복사'}</button>${genOf(i)==='nai'?naiBusyBtn('cut:'+i,'<span class="lg">NovelAI로 </span>생성'+costLabel(naiCost(cutOpts(o,cutRefNames(o).map(()=>'x')))),`data-naigencut="${i}" data-naigenkey="cut:${i}"`):''}${origBtn('cut',cutId(SCENES[SCUR].id,i),im)}</div>
          ${genOf(i)==='gpt'?(()=>{const rs=sheetNames().filter(n=>(o.layerCast||[]).some(c=>c.name===n)),miss=(o.layerCast||[]).map(c=>c.name).filter(n=>!rs.includes(n));
            return `<p class="ct-refs">${rs.length?`함께 올릴 캐릭터 시트: ${rs.map((n,k)=>`<b>${k+1}. ${esc(n)}</b>`).join(' ')}`:''}${rgImg?`${rs.length?' · ':''}<b>${rs.length+1}. 러프</b> <a class="link" download="컷${i+1}-러프.jpg" href="${rgImg.src}">러프 저장</a>`:''}${miss.length?`${rs.length?' · ':''}<span class="ct-warn">시트 없음: ${miss.map(esc).join('·')} — 작화 설정에서 캐릭터 시트를 먼저 만들면 얼굴이 고정돼요</span>`:''}</p>`+gptBlk('GPT 이미지 프롬프트',gptOf({p,i,o}),`${i}|gpt`)})()
          :`${ctBlk('기본 프롬프트',o.base,dim,`${i}|base`)}${o.chars.map((c,n)=>ctBlk(`캐릭터 ${n+1} · ${esc(c.name)} <small>위치 ${c.pos.cell}</small>`,c.prompt,dim,`${i}|char|${c.name}`)).join('')}${o.uc?ctBlk('제외 태그 <small>Undesired Content에 추가 · 넓은 샷이 얼굴로 당겨지지 않게</small>',o.uc,dim):''}`}</div>`}
      </div></article>`}).join('')+(CT_EMPTY&&done===ps.length?'<p class="empty ct-alldone">모든 컷에 그림이 있어요</p>':'')}
// 콘티에서 샷·앵글·감정 바꾸기: 컷 글의 {…} 연출 지시로 적음 → 씬 글·판정·러프·프롬프트·편집이 모두 같은 값을 봄
const CT_DIR={shot:['샷'],ang:['앵글'],emo:['감정'],h:['길이']};
const panelVal=(p,f)=>f==='h'?lenWord(p.h):p[f];
const cutIdxOf=p=>{const m=String(p?.key||'').match(/^#(\d+):/);return m?+m[1]:-1};
// 같은 종류의 지시는 글 전체에서 지우고, 값이 있으면 첫 줄 끝 {…}에 이어 붙임
function writeDir(text,f,val){const cat=x=>{const d=RE.readDirs([x]);return !!d[f]};
  let lines=String(text||'').split('\n').map(l=>l.replace(/\{([^{}\n]*)\}/g,(m,inner)=>{const ts=inner.split(/[,，·\/]/).map(x=>x.trim()).filter(Boolean).filter(x=>!cat(x));return ts.length?`{${ts.join(', ')}}`:''}).replace(/[ \t]{2,}/g,' ').replace(/\s+$/,''));
  if(val){const tok=f==='emo'?'감정 '+val:f==='h'?'길이 '+val:val;let k=lines.findIndex(l=>l.trim());if(k<0){lines=[`{${tok}}`];k=0}else{const l=lines[k],m=l.match(/\{([^{}]*)\}\s*$/);lines[k]=m?l.slice(0,m.index)+`{${m[1].trim()}, ${tok}}`:l+` {${tok}}`}}
  return lines.join('\n')}
function setCutDir(i,f,val){const p=state.panels[i],k=cutIdxOf(p);if(!p||k<0||CUTS[k]==null)return;
  const next=writeDir(CUTS[k],f,val);if(next===CUTS[k])return;if(locks[p.key])delete locks[p.key][f];
  CUTS[k]=next;saveScenes();compute(false);renderNai();
  const now=state.panels[i];toast(`${i+1}번 컷 ${CT_DIR[f][0]}: ${val?val:'자동 · '+(now?panelVal(now,f):'')}${ainFor()?.cuts?.some(c=>c.n===i+1)?' · 이 컷 다시 생성을 누르면 프롬프트에 반영돼요':''}`,2600)}
function ctGo(i,smooth=true){const L=state.panels.length;if(!L)return;i=Math.max(0,Math.min(L-1,i));CT_CUR=i;
  $('#conti').querySelectorAll('.ccard').forEach(c=>c.classList.toggle('cur',+c.dataset.ct===i));$('#conti').querySelectorAll('.ct-dot').forEach(d=>d.classList.toggle('cur',+d.dataset.ctgo===i));
  const c=$('#conti').querySelector(`.ccard[data-ct="${i}"]`);if(c&&!c.hidden)c.scrollIntoView({block:'start',behavior:smooth?'smooth':'auto'})}
{const el=$('#conti');
  el.addEventListener('click',e=>{const x=e.target.closest('[data-ctdel]');if(x){e.stopPropagation();contiDelete(+x.dataset.ctdel);return}});
  el.addEventListener('click',e=>{const x=e.target.closest('[data-ctedit]');if(x){e.stopPropagation();const i=+x.dataset.ctedit;CT_EDIT.has(i)?CT_EDIT.delete(i):CT_EDIT.add(i);renderConti();return}
    const g=e.target.closest('[data-ctregen]');if(g){e.stopPropagation();const i=+g.dataset.ctregen;contiRegenCut(i,g.closest('.ct-edit')?.querySelector('textarea')?.value.trim()||'');return}
    const a=e.target.closest('[data-ctauto]');if(a){e.stopPropagation();ctAuto(+a.dataset.ctauto)}});
  // 샷·앵글·감정·길이: 컷 글에 {…}로 적어 씬 글·편집·다시 열기에도 남음
  el.addEventListener('change',e=>{const s=e.target.closest('[data-ctf]');if(!s)return;setCutDir(+s.closest('.ct-edit').dataset.i,s.dataset.ctf,s.value)});
  el.addEventListener('change',e=>{if(!e.target.matches('[data-ctfit]'))return;const i=+e.target.closest('.ct-edit').dataset.i,k=cutIdxOf(state.panels[i]);if(k<0)return;setCutFit(k,e.target.value);renderConti();toast(`${i+1}번 컷 칸 높이: ${e.target.value==='ratio'?'컷 비율':e.target.value==='img'?'넣은 그림 비율':'작품 설정대로'}`)});
  el.addEventListener('change',e=>{if(!e.target.matches('[data-fitratio]'))return;setFitRatio(e.target.checked)});
  el.addEventListener('change',e=>{if(!e.target.matches('[data-naiauto]'))return;NAI_AUTO=e.target.checked;try{localStorage.setItem('rough-nai-auto',NAI_AUTO?'1':'0')}catch(_){}
    toast(NAI_AUTO?(AIKEY?'자동 생성 켬 · 이 씬 프롬프트가 없거나 예전 것이면 곧 Claude로 만들어요':'자동 생성 켬 · API 키를 넣으면 시작해요'):'자동 생성 끔 · 「컷 프롬프트 생성」을 눌러 만들어요',2400);if(NAI_AUTO){NAI_AUTO_TRIED='';naiAutoSoon()}});
  el.addEventListener('click',e=>{if(e.target.closest('[data-act="learned"]')){e.stopPropagation();openLearned()}});
  el.addEventListener('click',e=>{const b=e.target.closest('[data-propvis]');if(!b)return;e.stopPropagation();togglePropVis(+b.dataset.propvis,b.dataset.name)});
  el.addEventListener('change',e=>{if(!e.target.matches('[data-nairef]'))return;NAI_REF=e.target.checked;try{localStorage.setItem('rough-nai-ref',NAI_REF?'1':'0')}catch(_){}renderConti();toast(NAI_REF?'캐릭터 참고를 켰어요 · NovelAI 컷마다 Anlas가 들어요':'캐릭터 참고를 껐어요 · 조건이 맞으면 Opus 무료로 생성돼요',2400)});
  el.addEventListener('change',e=>{if(!e.target.matches('[data-scgen]'))return;const v=e.target.value;if(v==='gpt')delete SCENES[SCUR].gen;else SCENES[SCUR].gen=v;saveScenes();renderConti();toast(v==='gpt'?'이 씬 컷을 GPT로 만들어요 · 캐릭터 시트를 참고 이미지로 함께 올려 주세요':'이 씬 컷을 NovelAI로 만들어요',2200)});
  el.addEventListener('click',e=>{const t=e.target,op=t.closest('[data-pe]'),rs=t.closest('[data-pereset]'),sv=t.closest('[data-pesave]'),cn=t.closest('[data-pecancel]');
    if(op){e.stopPropagation();PE_OPEN=op.dataset.pe;renderConti();setTimeout(()=>{const a=document.querySelector(`[data-pein="${CSS.escape(PE_OPEN)}"]`);if(a){a.focus();a.setSelectionRange(a.value.length,a.value.length)}},0);return}
    if(cn){e.stopPropagation();PE_OPEN='';renderConti();return}
    if(sv){e.stopPropagation();const ek=sv.dataset.pesave,{i,f,name}=peParse(ek),v=document.querySelector(`[data-pein="${CSS.escape(ek)}"]`)?.value??'';setPromptEdit(i,f,name,v.trim());PE_OPEN='';renderConti();toast('프롬프트를 수정했어요 · 복사·저장·생성에 이 글을 써요');return}
    if(rs){e.stopPropagation();const {i,f,name}=peParse(rs.dataset.pereset);setPromptEdit(i,f,name,null);renderConti();toast('자동 프롬프트로 되돌렸어요');return}});
  el.addEventListener('keydown',e=>{const a=e.target.closest('[data-pein]');if(!a)return;if(e.key==='Escape'){e.preventDefault();PE_OPEN='';renderConti()}else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();a.closest('.ct-pe').querySelector('[data-pesave]').click()}});
  el.addEventListener('click',e=>{const b=e.target.closest('[data-ctgen]');if(!b)return;e.stopPropagation();setGen(+b.dataset.ctgen,b.dataset.v)});
  el.addEventListener('click',e=>{const s=e.target.closest('[data-naigensheet]'),c=e.target.closest('[data-naigencut]'),k=e.target.closest('[data-act="naikey"]');
    if(s){e.stopPropagation();naiGenSheet(s.dataset.naigensheet)}else if(c){e.stopPropagation();naiGenCut(+c.dataset.naigencut)}else if(k){e.stopPropagation();openNaiKey()}});
  el.addEventListener('change',e=>{if(!e.target.matches('[data-scenemood]'))return;const v=e.target.value;if(v)SCENES[SCUR].mood=v;else delete SCENES[SCUR].mood;saveScenes();renderNai();
    const m=sceneMoodOf(SCUR);toast(`씬 무드: ${v?m:'자동 · '+m}${(NAI.SCENE_MOOD[m]||[]).length?' — '+NAI.SCENE_MOOD[m].join(', '):''} · 모든 컷 프롬프트에 들어가요`,2600)});
  el.addEventListener('click',e=>{const d=e.target.closest('[data-ctgo]');if(d){if(CT_EMPTY&&$('#conti').querySelector(`.ccard[data-ct="${d.dataset.ctgo}"]`)?.hidden){CT_EMPTY=false;renderConti()}ctGo(+d.dataset.ctgo);return}
    const c=e.target.closest('.ccard');if(c){CT_CUR=+c.dataset.ct;el.querySelectorAll('.ct-dot').forEach(x=>x.classList.toggle('cur',+x.dataset.ctgo===CT_CUR));el.querySelectorAll('.ccard').forEach(x=>x.classList.toggle('cur',x===c))}
    const a=e.target.closest('[data-act="ncopyall"]');if(a){const i=+a.dataset.i;CT_COPIED.add(i);CT_CUR=i;target={kind:'cut',key:String(i)};setTimeout(renderConti,0);toast(`${i+1}번 컷 프롬프트를 복사했어요 · 생성한 그림을 Ctrl+V로 붙여 넣으면 이 컷에 들어가요`,2600)}});
  el.addEventListener('change',e=>{if(e.target.matches('[data-ctempty]')){CT_EMPTY=e.target.checked;renderConti()}});
  el.addEventListener('input',e=>{const n=e.target.dataset.ctnote;if(n!=null)setCtNote(+n,e.target.value)});
  el.addEventListener('keydown',e=>{const n=e.target.dataset?.ctnote;if(n!=null&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();(typeof CT_TAB!=='undefined'&&CT_TAB==='draw'?drawRegenCut:contiRegenCut)(+n,e.target.value.trim())}});
  document.addEventListener('keydown',e=>{if(VIEW!=='layout'||e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target;if(t.closest&&t.closest('input,textarea,select,[contenteditable],dialog'))return;if(!$('#naidrawer')?.hidden)return;
    const k=e.key.toLowerCase(),vis=[...$('#conti').querySelectorAll('.ccard:not([hidden])')].map(c=>+c.dataset.ct);if(!vis.length)return;
    if(k==='j'||k==='k'){e.preventDefault();const p=vis.indexOf(CT_CUR);const n=p<0?(k==='j'?0:vis.length-1):Math.max(0,Math.min(vis.length-1,p+(k==='j'?1:-1)));ctGo(vis[n])}
    else if(k==='c'){e.preventDefault();const i=CT_CUR>=0?CT_CUR:vis[0];if(typeof CT_TAB!=='undefined'&&CT_TAB==='draw'){const x=naiCuts()[i];if(x){copyText(sdInfo(x,sdpOf(x)));toast(`${i+1}번 컷 SD 설정을 통째로 복사했어요(PNG Info 꼴) · WebUI 프롬프트 칸에 붙여 넣고 ↙`)}}else $('#conti').querySelector(`[data-act="ncopyall"][data-i="${i}"]`)?.click()}})}
// C안 카드: 번호·장면 한 줄·썸네일과 [이미지 등록|교체] [프롬프트]. 프롬프트·생성 설정은 펼쳐서
function naiCardC(p,i,o,im,blk){const S=o.settings,no=String(i+1).padStart(2,'0');
  const state=im?(im.stale?`<span class="tag warn">그림 등록 후 원고가 바뀜</span>`:''):'';
  const acts=im?.stale?`<button class="btn sm dark" data-act="nstale" data-i="${i}">변경 확인</button>`:`<button class="btn sm${im?'':' dark'}" data-cutslot="${i}">${im?'교체':'이미지 등록'}</button>`;
  return `<div class="pcard cut c"><div class="drop${im?' has':''}" tabindex="0" role="button" data-cutslot="${i}" aria-label="${i+1}번 컷 이미지 ${im?'바꾸기':'등록'}">${im?`<img src="${im.src}" alt="${i+1}번 컷"><button class="x" data-delcut="${i}" aria-label="삭제">×</button>`:'<span aria-hidden="true">+</span>'}</div>
  <div class="cbody"><h3><b>${no}</b> <span data-work>${esc(p.act)}</span></h3>${state}
  <div class="cacts">${acts}<button class="btn sm" data-act="nprompt" aria-expanded="false">프롬프트</button></div>
  <div class="nprompt" hidden><div class="cmeta">${esc([o.focus,p.shot,p.ang,p.emo].filter(Boolean).join(' · '))} · ${o.size.w} × ${o.size.h}${o.size.exact?'':' → 생성 후 '+esc(o.size.crop)}<button class="btn sm" data-act="ncopyall">전체 복사</button></div>
    ${blk('기본 프롬프트','',o.base)}${o.dbNote?`<p class="dbnote">${esc(o.dbNote)}</p>`:''}
    ${o.chars.map((c,n)=>blk(`캐릭터 ${n+1} · ${esc(c.name)}`,`위치 ${c.pos.cell}`,c.prompt)).join('')}${o.uc?blk('제외 태그','Undesired Content에 추가',o.uc):''}
    <div class="nset"><div><b>해상도</b>${o.size.w} × ${o.size.h}</div><div><b>Steps · Guidance</b>${S.steps} · ${S.guidance}</div><div><b>Sampler</b>${S.sampler} · ${S.noise}</div><div><b>img2img</b>Strength ${S.strength} · Noise ${S.noiseImg}</div><div><b>캐릭터 위치</b>${o.chars.map(c=>`${esc(c.name)} ${c.pos.cell}`).join(' · ')||'캐릭터 칸 없음'}</div><div><b>레퍼런스</b>${o.charRef?`Character Reference: ${esc(o.charRef)}`:o.vibe?'Vibe Transfer: 장면 이미지':'없음'}</div></div>
    <div class="nbtns"><button class="btn" data-act="naibase" data-i="${i}">바탕 PNG (${o.size.w}×${o.size.h})</button>${o.charRef?`<button class="btn" data-act="nairef" data-n="${esc(o.charRef)}">캐릭터 레퍼런스 이미지</button>`:o.vibe?'<button class="btn" data-act="naivibe">장면 이미지</button>':''}</div></div>
  </div></div>`}
// 변경 확인: 이미지 등록 때 원고와 지금 원고 비교 → 그림 그대로 쓰기(경고 끄기) 또는 교체
function openStale(i){const p=state.panels[i],r=IMG.cut[cutId(SCENES[SCUR].id,i)];if(!p||!r)return;const strip=k=>String(k||'').replace(/^#\d+:/,'');
  let d=$('#staledlg');if(!d){d=document.createElement('dialog');d.id='staledlg';d.className='keydlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>${i+1}번 컷 · 원고가 바뀌었어요</h3><div class="stalecmp"><div><small>그림을 등록할 때</small><p>${esc(strip(r.sig))}</p></div><div><small>지금</small><p>${esc(strip(p.key))}</p></div></div><img src="${r.src}" alt="" style="max-width:100%;max-height:220px;display:block;margin:8px auto;border-radius:6px"><div class="acts"><button class="btn" data-r="x">닫기</button><button class="btn" data-r="swap">교체</button><button class="btn dark" data-r="keep">그림 그대로 쓰기</button></div>`;
  d.onclick=e=>{const k=e.target.closest('[data-r]')?.dataset.r;if(!k)return;d.close();
    if(k==='keep'){r.sig=p.key;idb.put(r);rerenderCuts();if(VIEW==='webtoon')renderWebtoon();toast('이 그림을 지금 원고에 맞는 것으로 표시했어요')}
    if(k==='swap'){target={kind:'cut',key:String(i)};$('#filem').click()}};
  d.showModal()}
// Claude 실행 확인: 실행·전송을 정하는 자리에서 모델과 보내는 내용을 보여 줌
function confirmRefine(){let d=$('#refinedlg');if(!d){d=document.createElement('dialog');d.id='refinedlg';d.className='keydlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>컷 프롬프트 생성</h3><p>컷의 초점을 유지하면서 장면의 재질·조명·구도와 등장인물의 동작을 구체화해요.</p><ul class="refinel"><li><b>모델</b>Claude Opus 5.5 (내 API 키)</li><li><b>보내는 것</b>이 씬의 컷 글 · 인물 태그 · 화풍 태그</li><li><b>보내지 않는 것</b>이미지 · 다른 씬</li><li><b>API 키</b>${AIKEY?'입력됨':'없음 — 먼저 입력해 주세요'}</li></ul><div class="acts"><button class="btn" data-r="x">닫기</button>${AIKEY?'':'<button class="btn" data-r="key">API 키 입력</button>'}<button class="btn dark" data-r="go"${AIKEY?'':' disabled'}>실행</button></div>`;
  d.onclick=e=>{const k=e.target.closest('[data-r]')?.dataset.r;if(!k)return;d.close();if(k==='key')openKey(null);if(k==='go')naiRefine()};d.showModal()}
// C안: 설정 섹션을 '작화 설정' 서랍으로 옮기고, 위에 상태·도구 막대
// 작화 설정 서랍(화풍·인물 태그·장면 이미지·Claude 다듬기): 콘티 화면에 붙임. 작화 단계는 콘티에 합침
// 작화 설정: 콘티 맨 위에 늘 펼쳐 둠(작품 전체에 걸리는 값이라 컷보다 위계가 높음). 화풍 태그 → 인물 태그
{const card=document.createElement('section');card.className='artcard';card.id='artcard';card.setAttribute('aria-label','작화 설정');
  card.innerHTML='<div class="art-h"><h2>작화 설정</h2><span class="art-scope">작품 전체</span><span class="grow"></span><button class="tpill" data-act="artgen">작화 프롬프트 생성</button></div><p class="art-st" id="artst" aria-live="polite"></p>';
  card.appendChild($('#nsec-style'));card.appendChild($('#nsec-chars'));
  // 쓰지 않는 옛 섹션은 숨겨 두기(다른 코드가 id로 찾음)
  const hold=document.createElement('div');hold.hidden=true;['#nsec-refs','#nsec-imgs','#nsec-ai'].forEach(q=>{const x=$(q);if(x)hold.appendChild(x)});hold.querySelector('#nsec-ai')?.appendChild($('#naiview'));card.appendChild(hold);
  $('#conti').before(card)}
// img2img 바탕: 이 컷의 러프를 NovelAI 해상도로 (밑그림 레퍼런스 사진은 빼고 선만)
// img2img 바탕: 이 컷의 원본 레퍼런스(그림 영역만, 흑백)를 NovelAI 해상도로. 레퍼런스가 없으면 만들지 않음
async function naiBase(i){const p=state.panels[i];if(!p)return;if(!p.ref){toast('이 컷은 맞는 레퍼런스가 없어 바탕 PNG를 만들 수 없어요');return}
  const o=NAI.cut(p,i,state.panels,{chars:naiChars(),style:NAISTYLE,tags:NAITAGS,refs:{}});const r=p.ref,im=await loadImg(r.src);const a=r.art||[0,0,1,1];
  const sx=a[0]*im.width,sy=a[1]*im.height,sw=(a[2]-a[0])*im.width,sh=(a[3]-a[1])*im.height;
  const c=document.createElement('canvas');c.width=o.size.w;c.height=o.size.h;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.filter='grayscale(1)';
  const k=Math.max(c.width/sw,c.height/sh),dw=sw*k,dh=sh*k;g.drawImage(im,sx,sy,sw,sh,(c.width-dw)/2,(c.height-dh)/2,dw,dh);
  c.toBlob(b=>{download(`${sceneLabel(SCENES[SCUR],SCUR).replace(/[\\/:*?"<>|]/g,'_')}-컷${i+1}-바탕-${r.source_cut}-${o.size.w}x${o.size.h}.png`,URL.createObjectURL(b));toast(`바탕 PNG를 저장했어요 (${r.source_cut})`)},'image/png')}
function dataUrlDownload(name,src){fetch(src).then(r=>r.blob()).then(b=>download(name,URL.createObjectURL(b)))}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='nstale'){openStale(+el.dataset.i);return}
  if(a==='lprompt'){const i=+el.dataset.i;OPENP.has(i)?OPENP.delete(i):OPENP.add(i);renderTable();return}
  if(a==='nprompt'){const c=el.closest('.pcard'),b=c.querySelector('.nprompt');b.hidden=!b.hidden;el.setAttribute('aria-expanded',!b.hidden);el.textContent=b.hidden?'프롬프트':'프롬프트 접기';return}
  if(a==='ncopy')copyText(el.closest('.nf').querySelector('pre').textContent);
  else if(a==='ncopyall'){const i=+(el.dataset.i??el.closest('.pcard').querySelector('[data-cutslot]').dataset.cutslot);copyText(cutCopy(naiCuts()[i]))}
  else if(a==='sheetcopy'){const c=naiChars().find(x=>x.name===el.dataset.n);if(c){target={kind:'char',key:c.name};const sp=NAI.sheetPrompt(c,NAITAGS[c.name]??NAI.lookTags(c.look).join(', '),NAISTYLE);copyText(withArtist(sp.base)+'\n\n제외 태그: '+sp.uc);toast(`${c.name} 캐릭터 시트 프롬프트를 복사했어요 · NovelAI로 뽑은 그림을 캐릭터 이미지로 넣으면 GPT 컷에 참고로 붙어요`,2800)}}
  else if(a==='artgen')artGen();
  else if(a==='naidown'){download(`${sceneLabel(SCENES[SCUR],SCUR)}-prompts.txt`,URL.createObjectURL(new Blob([naiText()],{type:'text/plain'})));toast('txt로 저장했어요')}
  else if(a==='naimulti'){target=null;$('#filem').click()}
  else if(a==='naibase')naiBase(+el.dataset.i);
  else if(a==='nairef'){const r=IMG.char[el.dataset.n];if(r)dataUrlDownload(`${el.dataset.n}-character-reference.jpg`,r.src)}
  else if(a==='naivibe'){const sc=state.panels.length&&sceneFor(state.panels[0]);if(sc)dataUrlDownload(`${sc.name||'scene'}-vibe.jpg`,sc.src)}
  else if(a==='naireset'){delete NAITAGS[el.dataset.n];saveNaiTags();renderNai();toast(`${el.dataset.n} 태그를 지웠어요 · 특징 글에서 자동으로 만들어요`)}});
$('#naichars').addEventListener('change',e=>{const t=e.target.closest('[data-naitag]');if(!t)return;NAITAGS[t.dataset.naitag]=t.value.trim();saveNaiTags();renderNai()});
$('#naistyle').value=NAISTYLE;
$('#naiartist').value=NAIARTIST;$('#naiartist').addEventListener('input',e=>{NAIARTIST=e.target.value;try{localStorage.setItem('rough-nai-artist',NAIARTIST)}catch(_){}clearTimeout(window._nart);window._nart=setTimeout(renderNai,300)});
$('#naistyle').addEventListener('input',e=>{NAISTYLE=e.target.value;try{localStorage.setItem('rough-nai-style',NAISTYLE)}catch(_){}clearTimeout(window._nst);window._nst=setTimeout(renderNai,300)});

// ---------- 데이터베이스 ----------
let DBBASE='cuts/',DB=null,DBM={},dbSheet='컷표',dbLimit=200,dbSel=-1,dbF={work:'',ep:'',q:''};
const DB_ORDER=['작품 정보','컷표','장면','5컷 리듬','코드표','명경 1화 컷표','명경 1화 묶음','작업 방법'];
const LONG=/내용|메모|원문|대사|의도|리듬 한 줄|설명|비고|상태|연출명 설명/;
async function loadDB(){if(DB===null){$('#dbscroll').innerHTML='<p class="empty" style="padding:24px">불러오는 중</p>';
    for(const u of ['db/db.json','../cuts/db/db.json']){try{const r=await fetch(u);if(!r.ok)continue;DB=await r.json();break}catch(_){}}if(!DB)DB=false
    DBBASE='cuts/';DBM=new Proxy({},{get:(_,id)=>typeof id==='string'?cutFile(id):undefined});}
  renderDB()}
function dbImgId(sheet,cols,row){const g=n=>row[cols.indexOf(n)];
  if(cols.includes('컷ID'))return g('컷ID');if(sheet==='5컷 리듬')return String(g('컷 범위')||'').split('~')[0];if(sheet==='장면')return String(g('전환점 컷')||'').split(/[~,]/)[0].trim();return null}
function dbRows(){const t=DB[dbSheet];const c=t.columns;const wi=c.indexOf('작품'),ei=c.indexOf('화'),q=dbF.q.trim().toLowerCase();
  return t.rows.map((r,i)=>[r,i]).filter(([r])=>(wi<0||!dbF.work||r[wi]===dbF.work)&&(ei<0||!dbF.ep||String(r[ei])===dbF.ep)&&(!q||r.join(' ').toLowerCase().includes(q)))}
function renderDB(){
  if(DB===false){$('#dbtabs').innerHTML='';$('#dbfilter').innerHTML='';$('#dbscroll').innerHTML='<p class="empty" style="padding:24px">DB 파일(rough/db/db.json)을 읽지 못했어요. <code>python3 rough/serve.py</code>로 열어주세요.</p>';return}
  if(!DB[dbSheet])dbSheet=DB_ORDER.find(n=>DB[n]);
  $('#dbdesc').textContent=`웹툰 연출 DB 시트를 그대로 조회해요. 시트 리비전 ${DB.__meta?.revision??''} · 내보낸 날 ${DB.__meta?.exported??''}`;
  $('#dbtabs').innerHTML=DB_ORDER.filter(n=>DB[n]).map(n=>`<button data-s="${esc(n)}" aria-pressed="${n===dbSheet}">${esc(n)}<small>${DB[n].rows.length}</small></button>`).join('');
  const t=DB[dbSheet],c=t.columns,wi=c.indexOf('작품'),ei=c.indexOf('화');
  const works=wi<0?[]:[...new Set(t.rows.map(r=>r[wi]).filter(Boolean))];
  const eps=ei<0?[]:[...new Set(t.rows.filter(r=>wi<0||!dbF.work||r[wi]===dbF.work).map(r=>String(r[ei])).filter(x=>x&&x!=='null'))].sort((a,b)=>a-b);
  $('#dbfilter').innerHTML=(works.length?`<select data-f="work"><option value="">작품 전체</option>${works.map(w=>`<option${w===dbF.work?' selected':''}>${esc(w)}</option>`).join('')}</select>`:'')+
    (eps.length?`<select data-f="ep"><option value="">화 전체</option>${eps.map(x=>`<option value="${x}"${x===dbF.ep?' selected':''}>${x}화</option>`).join('')}</select>`:'')+
    `<input data-f="q" type="search" placeholder="검색 (내용·감정·연출명…)" value="${esc(dbF.q)}"><span class="status" id="dbcount"></span>`;
  renderDBTable()}
function renderDBTable(){const t=DB[dbSheet],c=t.columns,rows=dbRows();const showImg=rows.some(([r])=>DBM[dbImgId(dbSheet,c,r)]);
  $('#dbcount').textContent=`${rows.length}행`;
  const cell=(v,col)=>{if(v===null||v===undefined)return'<td></td>';const s=String(v);return LONG.test(col)?`<td class="long" title="${esc(s)}">${esc(s.length>90?s.slice(0,90)+'…':s)}</td>`:`<td>${esc(s)}</td>`};
  $('#dbscroll').innerHTML=`<table class="db"><thead><tr>${showImg?'<th></th>':''}${c.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,dbLimit).map(([r,i])=>{const id=dbImgId(dbSheet,c,r);
    return `<tr data-i="${i}"${i===dbSel?' class="on"':''}>${showImg?`<td>${DBM[id]?`<img loading="lazy" src="${cutThumb(id)}" onerror="this.onerror=null;this.src='${DBBASE}${DBM[id]}'" alt="">`:''}</td>`:''}${r.map((v,k)=>cell(v,c[k])).join('')}</tr>`}).join('')}</tbody></table>`+(rows.length>dbLimit?`<button class="more" data-act="dbmore">${rows.length-dbLimit}행 더 보기</button>`:'')}
function renderDBSide(i){const t=DB[dbSheet],c=t.columns,r=t.rows[i];const id=dbImgId(dbSheet,c,r);
  const cm=CUTMETA[id],FIT={ok:'그림 위주 · 레퍼런스로 씀',partial:'말풍선 위주·그림이 덜 차지 · 레퍼런스 제외',multi:'여러 칸 섞임·잘림 · 레퍼런스 제외'};
  $('#dbside').innerHTML=(cm?`<div class="dbpair"><figure><img src="${CUT_BASE}${cm.file}" alt="${esc(id)} 원본"><figcaption>원본 · cuts/</figcaption></figure>${cm.fixed?`<figure><img src="${FIX_BASE}${cm.fixed}" alt="${esc(id)} 수정본"><figcaption>피그마 수정본 · cuts-fixed/</figcaption></figure>`:''}</div><p class="dbmeta">칸 모양 <b>${cm.frame==='slant'?'사선':'사각'}</b> · ${cm.fixed?'피그마 수정본 · 레퍼런스로 씀':FIT[cm.fit]||''}</p>`:DBM[id]?`<img src="${DBBASE}${DBM[id]}" alt="${esc(id)}">`:'')+`<dl>${c.map((h,k)=>r[k]===null||r[k]===undefined||r[k]===''?'':`<dt>${esc(h)}</dt><dd>${esc(r[k])}</dd>`).join('')}</dl>`}
$('#dbtabs').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(!b)return;dbSheet=b.dataset.s;dbLimit=200;dbSel=-1;dbF={work:dbF.work,ep:'',q:''};renderDB();$('#dbside').innerHTML='<p class="empty" style="padding:0">행을 누르면 자세히 보여요</p>'});
$('#dbfilter').addEventListener('input',e=>{const f=e.target.dataset.f;if(!f)return;dbF[f]=e.target.value;if(f==='work')dbF.ep='';dbLimit=200;if(f==='q'){clearTimeout(renderDB.t);renderDB.t=setTimeout(renderDBTable,200)}else renderDB()});
$('#dbscroll').addEventListener('click',e=>{const tr=e.target.closest('tr[data-i]');if(tr){dbSel=+tr.dataset.i;document.querySelectorAll('table.db tr.on').forEach(x=>x.classList.remove('on'));tr.classList.add('on');renderDBSide(dbSel)}
  if(e.target.closest('[data-act="dbmore"]')){dbLimit+=300;renderDBTable()}});
try{const v=localStorage.getItem('rough-view');setTimeout(()=>showView(v||'write'),0)}catch(_){setTimeout(()=>showView('write'),0)}

Promise.all([
  fetch('patterns.json').then(r=>r.json()),
  loadCutIndex(),
]).then(([pt,cuts])=>{
  PATS=pt.patterns;{const el=document.getElementById('patcount');if(el)el.textContent=PATS.length.toLocaleString()}
  // 그림 위주 컷만 레퍼런스로(말풍선 위주·덜 차지·여러 칸 섞인 컷은 자동 판정으로 제외)
  REFS=cuts.items.filter(g=>g.fit==='ok'||g.fixed).map(g=>({...g,kind:'cut',src:g.fixed?FIX_BASE+g.fixed:CUT_BASE+g.file,label:`${g.source_cut} ${g.shot}·${g.angle}${g.frame==='slant'?' · 사선 칸':''}${g.fixed?' · 수정본':''}`}));REF_ALL=cuts.items.length;CUTMETA=Object.fromEntries(cuts.items.map(g=>[g.source_cut,g]));REF_PICK=Object.fromEntries(cuts.items.filter(g=>g.art).map(g=>[g.source_cut,{...g,kind:'cut',src:g.fixed?FIX_BASE+g.fixed:CUT_BASE+g.file,label:`${g.source_cut} ${g.shot}·${g.angle}`,picked:true}]));
  compute(true);if(VIEW==='webtoon')refreshPageMaterials()}).catch(()=>{$('#reading').innerHTML='<p class="empty">패턴을 불러오지 못했어요. python3 rough/serve.py 로 열어주세요.</p>'});
// 학습 모델 7개(합계 약 4MB): 첫 화면이 뜬 뒤(load + 한가할 때) 중요한 순서로 하나씩 불러와 붙임.
// 붙을 때마다 다시 계산하지 않고 잠깐 모았다가 한 번만 계산. 못 불러오면 규칙 판정 그대로
{const Q=[['ratio-profiles.js',()=>applyRatio()],['shot-model.js',()=>window.RoughShot?.shot&&RE.useShotModel(window.RoughShot)],
  ['feel-model.js',()=>window.RoughFeel?.vocab&&RE.useFeelModel(window.RoughFeel)],
  ['angle-model.js',()=>window.RoughAngle?.ang&&RE.useAngleModel(window.RoughAngle)],
  ['layout-model.js',()=>window.RoughLayoutModel?.h&&RE.useLayoutModel(window.RoughLayoutModel)],
  ['rank-model.js',()=>window.RoughRank?.vocab&&RE.useRankModel(window.RoughRank)],
  ['bundle-model.js',()=>window.RoughBundle?.fields&&RE.useBundleModel(window.RoughBundle)],
  ['ref-text.js',()=>window.RoughRefText?.refs&&RE.useRefText(window.RoughRefText)]];
 let dirty=false,tm=0;const flush=()=>{tm=0;if(dirty&&PATS.length){dirty=false;compute(false)}};
 const idle=f=>window.requestIdleCallback?requestIdleCallback(f,{timeout:1500}):setTimeout(f,50);
 const next=()=>{const it=Q.shift();if(!it){flush();return}
  const s=document.createElement('script');s.src=it[0];
  s.onload=()=>{try{if(it[1]())dirty=true}catch(e){console.warn(it[0],e)}clearTimeout(tm);tm=setTimeout(flush,400);idle(next)};
  s.onerror=()=>idle(next);document.head.appendChild(s)};
 const go=()=>idle(next);document.readyState==='complete'?go():addEventListener('load',go,{once:true})}

// ---------- 초기화(설정집 캐릭터·세계관 / 구성 / 씬) ----------
// 각 화면 맨 아래 작은 글자 버튼. 확인 뒤 비우고, 8초 동안 같은 자리가 '되돌리기'가 됨(씬은 Ctrl+Z로도 되돌림)
{const RESET={
  chars:{ask:'이 회차 등장인물을 모두 지울까요? 캐릭터 보관함은 그대로예요.',done:'등장인물을 비웠어요',
    snap:()=>JSON.stringify(CHARS),apply:()=>{CHARS=[];saveChars();renderChars()},restore:v=>{CHARS=JSON.parse(v);saveChars();renderChars()}},
  world:{ask:'세계관 개요와 설정 항목을 모두 지울까요? 세계관 보관함은 그대로예요.',done:'세계관을 비웠어요',
    snap:()=>JSON.stringify({w:WORLD,l:LORE}),apply:()=>{WORLD={name:'',genre:'',era:'',tone:'',summary:'',detail:'',tags:''};LORE=[];saveWorld();renderWorld()},
    restore:v=>{const o=JSON.parse(v);WORLD=o.w;LORE=o.l;saveWorld();renderWorld()}},
  plan:{ask:'지금 유형의 구성 설정과 구성안을 처음 상태로 되돌릴까요?',done:'구성을 처음 상태로 되돌렸어요',
    snap:()=>{try{return localStorage.getItem('rough-composition-v1')}catch(_){return null}},
    apply:()=>$('#v-plan').dispatchEvent(new CustomEvent('plan-load',{detail:null})),
    restore:v=>$('#v-plan').dispatchEvent(new CustomEvent('plan-load',{detail:v?JSON.parse(v):{}}))},
  scenes:{ask:'모든 씬을 지우고 빈 씬 하나로 시작할까요? 컷 글과 편집 내용이 함께 지워져요.',done:'씬을 비웠어요 · Ctrl+Z로 되돌릴 수 있어요',
    snap:()=>edState(),
    apply:()=>{SCENES.splice(0,SCENES.length,{id:'s'+Date.now(),title:'씬 1',cuts:[''],pageEdits:[]});SCUR=0;CUTS=SCENES[0].cuts;$('#sctitle').value='씬 1';saveCuts();renderCuts();compute(false)},
    restore:v=>{edRestore(v);CUTS=SCENES[SCUR].cuts;$('#sctitle').value=SCENES[SCUR].title||'';renderSceneList();renderCuts();compute(false)}}};
 const LAST={};
 document.addEventListener('click',e=>{const b=e.target.closest('[data-reset]');if(!b)return;const k=b.dataset.reset,R=RESET[k];if(!R)return;
  const back=()=>{b.textContent='초기화';b.classList.remove('undo');delete LAST[k]};
  if(LAST[k]){clearTimeout(LAST[k].t);try{R.restore(LAST[k].v);toast('되돌렸어요')}catch(err){console.warn(err);toast('되돌리지 못했어요')}back();return}
  if(!confirm(R.ask))return;const v=R.snap();
  try{R.apply()}catch(err){console.warn(err);toast('초기화하지 못했어요');return}
  toast(R.done,2400);b.textContent='되돌리기';b.classList.add('undo');LAST[k]={v,t:setTimeout(back,8000)}})}
// 콘티를 다시 그려도 컷 프롬프트 생성 상태(생성 중·완료·오류)가 유지되게
{const _rc=renderConti;renderConti=function(...a){const r=_rc(...a);naiBtnSync();return r}}

// 콘티에서 컷 지우기: 씬 화면(cutAct)·편집 화면(deleteCut)과 같은 경로(remapCuts)를 써서 그림·편집값이 같이 따라가고,
// 원고(SCENES)를 바꾸므로 씬·편집 화면에도 그대로 반영. 실행 취소 기록에 남아 Ctrl+Z로 되돌림
function contiDelete(i){const p=state.panels[i];if(!p)return;const slot=cutSlot(p,i);
  if(CUTS.length<=1){toast('씬의 마지막 컷은 지울 수 없어요');return}
  const same=state.panels.filter((q,k)=>cutSlot(q,k)===slot).length;
  const txt=String(CUTS[slot]||'').split('\n')[0].slice(0,40);
  if(!confirm(`${i+1}번 컷을 지울까요?${same>1?`\n같은 글에서 나온 컷 ${same}개가 함께 지워져요.`:''}\n「${txt}」\n씬·편집 화면에서도 지워져요. Ctrl+Z로 되돌릴 수 있어요.`))return;
  const n=CUTS.length,edits=cutEdits();
  remapCuts(SCUR,()=>{CUTS.splice(slot,1);edits.splice(slot,1);return moveMap(n,x=>x===slot?-1:x>slot?x-1:x)});
  saveCuts();compute(false);CT_CUR=Math.min(i,Math.max(0,state.panels.length-1));CT_COPIED.clear();renderConti();
  toast(`${i+1}번 컷을 지웠어요 · 씬·편집에도 반영돼요 · Ctrl+Z로 되돌리기`,2600)}

// ---------- 구성안 → 설정집 제안 ----------
// 구성안 생성이 끝나면 Claude가 설정집에 없는 인물(엑스트라 포함)·장소·물건을 찾고, 어디에 넣을지 물어봄. 고른 것만 바로 추가
async function suggestEntities(draft,status,claude){if(!AIKEY||!draft?.cards?.length)return;
  const payload={cast:CHARS.map(c=>({name:c.name,aliases:c.aliases||''})),lore:LORE.map(l=>({name:l.name,keys:l.keys||''})),world:worldBrief(),
    cards:draft.cards.map(c=>({n:c.n,title:c.title||'',cuts:c.cuts||[]}))};
  status?.('구성안을 만들었어요 · 설정집에 없는 인물·설정을 찾는 중…');
  try{const r=await claude.findEntities(AIKEY,payload,{onStatus:()=>{}});
    const have=new Set(CHARS.flatMap(c=>[c.name,...String(c.aliases||'').split(',')]).map(x=>x.trim()).filter(Boolean).concat(LORE.map(l=>l.name.trim())));
    const items=(r.items||[]).filter(x=>x.name&&!have.has(x.name.trim()));
    status?.(items.length?`구성안을 만들었어요 · 설정집에 없는 것 ${items.length}개를 찾았어요`:'구성안을 만들었어요 · 설정집에 더할 것은 없어요');
    if(items.length)entityDialog(items)}
  catch(err){console.warn(err);status?.('구성안을 만들었어요 · 인물·설정 찾기는 실패했어요('+claude.explain(err)+')')}}
function entityDialog(items){let d=$('#entdlg');if(!d){d=document.createElement('dialog');d.id='entdlg';d.className='keydlg entdlg';document.body.appendChild(d)}
  const CAT=k=>(LORE_CAT[k]||['설정'])[0];
  d.innerHTML=`<h3>설정집에 추가할까요?</h3><p>구성안에 나오지만 설정집에 없는 것을 Claude가 찾았어요. 고른 대로 바로 추가돼요.</p>
  <ol class="entl">${items.map((x,n)=>`<li><div class="enth"><b>${esc(x.name)}</b><small>${esc(x.where)}</small></div>
    <p class="entr">${esc(x.reason)}</p><p class="entd">${x.suggest==='lore'?`${esc(CAT(x.cat))} · ${esc(x.desc)}`:esc(x.look)}</p>
    <div class="seg3 entc" role="radiogroup" aria-label="${esc(x.name)} 추가 위치">${[['char','캐릭터로'],['lore','세계관에'],['skip','추가 안 함']].map(([v,l])=>`<button type="button" data-n="${n}" data-v="${v}" aria-pressed="${x.suggest===v}">${l}</button>`).join('')}</div></li>`).join('')}</ol>
  <div class="acts"><button class="btn" data-r="x">나중에</button><button class="btn dark" data-r="go">선택대로 추가</button></div>`;
  const pick=items.map(x=>x.suggest);
  d.onclick=e=>{const b=e.target.closest('[data-v]');if(b){pick[+b.dataset.n]=b.dataset.v;b.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));return}
    const k=e.target.closest('[data-r]')?.dataset.r;if(!k)return;
    if(k==='go'){let nc=0,nl=0;const added=[],hints={};items.forEach((x,n)=>{const v=pick[n];
        if(v==='char'){CHARS.push({name:x.name.trim(),aliases:x.aliases||'',body:x.body==='male'?'male':'female',look:''});added.push(x.name.trim());if(x.look)hints[x.name.trim()]=`구성 정리 메모(외형): ${x.look}${x.where?` · 나오는 곳: ${x.where}`:''}`;nc++}
        else if(v==='lore'){LORE.push({id:'l'+Date.now().toString(36)+n,name:x.name.trim(),cat:LORE_CAT[x.cat]?x.cat:'term',keys:x.keys||'',desc:x.desc||'',tags:x.tags||''});nl++}});
      if(nc){saveChars();if(VIEW==='chars')renderChars()}if(nl){saveWorld();if(VIEW==='world')renderWorld()}
      if(nc||nl){try{compute(false)}catch(_){}toast([nc&&`캐릭터 ${nc}명`,nl&&`세계관 항목 ${nl}개`].filter(Boolean).join(' · ')+`를 설정집에 추가했어요${added.length?' · 캐릭터 외형을 구성·씬 글로 추론하는 중…':''}`,2600)}
      if(added.length)inferChars(added,{hints})}
    d.close()};
  d.showModal()}

// ---------- 컷 비율 기준(상용 웹툰 실측) ----------
// rough/ratio-profiles.js: 연출 DB 9작품의 그림 상자 높이/폭(샷별 10·50·90%). 기본은 전체 평균, 작품을 고르면 그 작품 비율로, '엔진 그대로'는 끔
function ratioRef(){try{return localStorage.getItem('rough-ratio-ref')||'__all'}catch(_){return '__all'}}
function applyRatio(){const R=window.RoughRatio;if(!R)return false;const k=ratioRef();
  if(k==='off'){RE.useRatio(null);return true}const P=R[k]||R.__all;RE.useRatio(P,k==='__all'||!R[k]?'상용 평균':k);return true}
function ratioOptions(){const R=window.RoughRatio||{},k=ratioRef(),o=(v,l)=>`<option value="${esc(v)}"${v===k?' selected':''}>${esc(l)}</option>`;
  return o('__all','상용 웹툰 평균 (9작품)')+Object.keys(R).filter(w=>w!=='__all').sort().map(w=>o(w,`${w} 비율 (중앙 ${R[w].all[1]})`)).join('')+o('off','엔진 그대로')}
function ratioNote(){const R=window.RoughRatio,k=ratioRef();if(!R)return '';if(k==='off')return '엔진이 정한 길이를 그대로 써요';const P=R[k]||R.__all;
  return `세로/가로 중앙 ${P.all[1]} · 보통 ${P.all[0]}~${P.all[2]} · 샷마다 그 작품 실측에 맞춰요`}
document.addEventListener('change',e=>{const s=e.target.closest('[data-ratioref]');if(!s)return;try{localStorage.setItem('rough-ratio-ref',s.value)}catch(_){}
  applyRatio();compute(false);if(VIEW==='layout'){renderNai();renderConti()}const R=window.RoughRatio;
  toast(s.value==='off'?'컷 길이를 엔진 그대로 써요':`컷 비율을 ${s.value==='__all'?'상용 웹툰 평균':s.value}에 맞췄어요 · 편집 화면에도 반영돼요`,2400)});

// ---------- 콘티 컷 하나 상세 수정 ----------
// 샷·앵글·감정·길이를 이 컷만 바꾸고(컷 글의 {…} 지시로 저장 → 씬·편집·다시 열기에도 남음), 작가 요청(씬별 저장)을 적어 프롬프트를 이 컷만 Claude로 다시 만듦
function ctEditor(p,i){const L=p.dir||{},has=f=>L[f]!==undefined&&L[f]!==null,sel=(f,list,cur,auto,lab)=>`<label><span>${lab}</span><select data-ctf="${f}" class="${has(f)?'set':''}"><option value="">${has(f)?'↺ 자동으로':`자동 · ${esc(cur??'')}`}</option>${list.map(([l,v])=>`<option value="${esc(v)}"${has(f)&&String(L[f])===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
  const busy=CT_BUSY.has(i);
  return `<div class="ct-edit" data-i="${i}"><div class="ct-edrow">${sel('shot',RE.SHOTS.map(x=>[x,x]),p.shot,p.auto?.shot,'샷')}${sel('ang',RE.ANGLES.map(x=>[x,x]),p.ang,p.auto?.ang,'앵글')}${sel('emo',CT_EMOS.map(x=>[x,x]),p.emo,p.auto?.emo||p.emo,'감정')}${sel('h',LEN.map(([w,h])=>[w,h]),lenWord(p.h),p.auto?lenWord(p.auto.h):'','길이')}<label><span>칸 높이</span><select data-ctfit><option value="">작품 설정 · ${FIT_RATIO?'컷 비율':'그림 비율'}</option><option value="ratio"${cutEdits()[cutIdxOf(p)]?.fit==='ratio'?' selected':''}>컷 비율(그림은 잘라서 채움)</option><option value="img"${cutEdits()[cutIdxOf(p)]?.fit==='img'?' selected':''}>넣은 그림 비율</option></select></label>
    ${['shot','ang','emo','h'].some(has)?`<button type="button" class="link" data-ctauto="${i}">엔진 값으로</button>`:''}</div>
    <label class="ct-edreq"><span>프롬프트 요청 <small>씬별로 저장 · 컷 프롬프트 생성(씬 전체)에도 같이 보내요</small></span><textarea rows="2" data-ctnote="${i}" maxlength="500" placeholder="예: 비 오는 밤, 역광, 손에 든 편지를 강조 · Ctrl+Enter로 다시 생성">${esc(ctNote(i))}</textarea></label>
    <div class="ct-edact"><span class="ct-edst" aria-live="polite">${esc(CT_MSG[i]||'')}</span><span class="grow"></span><button type="button" class="tpill${busy?' busy':''}" data-ctregen="${i}"${busy?' disabled':''}>${busy?'<i class="spin" aria-hidden="true"></i>생성 중…':'이 컷 프롬프트 다시 생성'}</button></div></div>`}
const CT_MSG={};
// 엔진 값으로: 이 컷 글의 샷·앵글·감정·길이 지시를 모두 지움
function ctAuto(i){const p=state.panels[i],k=cutIdxOf(p);if(!p||k<0)return;let x=CUTS[k];for(const f of ['shot','ang','emo','h'])x=writeDir(x,f,'');delete locks[p.key];if(x!==CUTS[k]){CUTS[k]=x;saveScenes()}compute(false);renderNai();toast('이 컷을 엔진 값으로 되돌렸어요')}
// Claude가 지은 소품 태그: 설정집에 태그가 비어 있는 소품만 저장 → 그 뒤로 모든 컷·씬에 같은 태그(고정)
function savePropTags(list){let n=0;for(const x of list||[]){const e=propOf(x.name),t=String(x.tags||'').trim();if(e&&t&&!loreTagList(e).length){e.tags=t;n++}}if(n){saveWorld();if(VIEW==='world')renderWorld()}return n}
async function contiRegenCut(i,req){if(CT_BUSY.has(i))return;if(needKey()){openKey(()=>contiRegenCut(i,req));return}
  setCtNote(i,req);CT_BUSY.add(i);CT_MSG[i]='Claude에 보내는 중…';renderConti();const sid=SCENES[SCUR].id,payload=naiPayload();
  let mod;try{mod=await import('./claude.js');await loadCutText();const r=await mod.refineNaiCut(AIKEY,withGen(withDb(payload)),i+1,req,{onStatus:t=>{CT_MSG[i]=t;const x=$('#conti')?.querySelector(`.ct-edit[data-i="${i}"] .ct-edst`);if(x)x.textContent=t}});
    const wasFresh=prev0=>prev0&&!ainFor()?.stale,prev=AIN[sid],fresh=wasFresh(prev);savePropTags(r.props);learnActions([...(r.actions||[]),...(r.places||[]).map(x=>({...x,kind:'place'}))]);
    const cuts=(fresh?prev.cuts:[]).filter(c=>c.n!==i+1).concat([r.cut]);
    AIN[sid]={sig:sigOf(naiPayload()),cuts,model:r.model,at:Date.now()};try{localStorage.setItem('rough-ai-nai',JSON.stringify(AIN))}catch(_){}
    NAIVIEW='ai';CT_MSG[i]=`✓ ${i+1}번 컷 프롬프트를 새로 만들었어요`;toast(CT_MSG[i],2200)}
  catch(err){console.warn(err);CT_MSG[i]='생성하지 못했어요 · '+(mod?mod.explain(err):'Claude 모듈을 불러오지 못했어요');if(err?.status===401){setKey('',null);openKey(()=>contiRegenCut(i,req))}}
  finally{CT_BUSY.delete(i);if(SCENES[SCUR].id===sid&&VIEW==='layout'){renderNai();renderConti()}}}

// 넣은 그림도 컷 비율로 맞추기: 작품 전체 설정 / 컷 하나(pageEdits.fit)
function setFitRatio(on){FIT_RATIO=!!on;try{localStorage.setItem('rough-fit-ratio',on?'1':'0')}catch(_){}SA_CACHE?.clear?.();if(VIEW==='layout')renderConti();if(VIEW==='webtoon')renderWebtoon();render?.();
  toast(on?'그림을 넣은 컷도 컷 비율로 맞춰요 · 그림은 칸에 꽉 채워 잘려요(편집에서 끌어 위치 조정)':'그림을 넣은 컷은 그림 비율대로 칸 높이를 정해요',2600)}
function setCutFit(slot,v,si=SCUR){const sc=SCENES[si];if(!sc)return;const e=sc.pageEdits||(sc.pageEdits=[]);if(v){(e[slot]||(e[slot]={})).fit=v}else if(e[slot])delete e[slot].fit;saveScenes();SA_CACHE?.clear?.()}
// 자동 생성: 콘티를 그릴 때마다 확인(켰을 때만, 씬마다 한 번)
{const _rc=renderConti;renderConti=function(...a){const r=_rc.apply(this,a);try{naiAutoSoon()}catch(_){}return r}}
