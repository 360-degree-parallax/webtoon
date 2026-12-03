// 자동 생성: tools/build_app.py — 고치지 말고 rough/src/의 조각을 고친 뒤 다시 만드세요
// src/app-core.js → src/app-setbook.js → src/app-scene.js → src/app-edit.js → src/app-edit2.js → src/app-views.js → src/app-layers.js → src/app-import.js → src/app-draw.js → src/app-inpaint.js → src/app-ko.js
// 러프 툴 본체 1/6 — 공통: 계산·읽기·표·메뉴·그리기·식자·참고 이미지·프롬프트 내보내기
// 원본 조각: tools/build_app.py가 6개를 순서대로 이어 rough/app.js를 만듦(사이트는 app.js 하나를 실음 — 조각끼리 불러올 때 서로 부르는 곳이 많아 따로 싣지 않음)
// UX 시안(docs/ux-brief-plan.md): 기본은 채택안 C(컷 우선). ?ux=A(예전 화면) · B(문구 정리)는 사람 확인이 끝날 때까지 비교용으로 남김
const UX='C';document.documentElement.dataset.ux=UX;  // 화면 비교안(?ux=A/B/C)은 정리됨. 남은 코드 호환용 상수
const W=690;
// 식자 글꼴 5종: 연출 DB 컷(DN·GM·HC·HN·MD 말풍선 80장)을 보고 고름. 모두 OFL 웹 글꼴(jsDelivr, 쓰는 글자 조각만 받음)
const FONT_PRESETS={
  narrow:{name:'좁은 고딕',note:'GM·HC 대사',family:'"Pretendard Variable",Pretendard,sans-serif',weight:600,bold:800,ls:-1.6},
  batang:{name:'바탕',note:'HN 대사 · 기본',family:'"Gowun Batang","Noto Serif KR",serif',weight:400,bold:700,ls:-0.4},
  pen:{name:'손글씨',note:'혼잣말 · 메모',family:'"Nanum Pen Script",cursive',weight:400,bold:400,ls:0,size:1.4}};
// 글자 꾸밈(말풍선·나레이션 공통): 색 · 굵게 · 기울임 · 밑줄 → <text> 속성
// 글자 테두리: outline이 색이면 그 색, 'none'이면 없음, 비어 있으면 def(나레이션은 자동 대비색, 말풍선은 없음)
const textDeco=(edit,FP,baseW,k=1,def='')=>{const w=edit?.bold?(FP?.bold||800):edit?.bold===false?(FP?.weight||400):baseW;
  const o=edit?.outline==='none'?'':/^#[0-9a-f]{6}$/i.test(edit?.outline||'')?edit.outline:def;
  return ` font-weight="${w}"${edit?.italic?' font-style="italic"':''}${edit?.underline?' text-decoration="underline"':''}${o?` stroke="${o}" stroke-width="${(3.2*k).toFixed(1)}" stroke-linejoin="round" paint-order="stroke"`:''}`};
const fontPreset=id=>FONT_PRESETS[id]||null;
let PAGE_FONT='Pretendard,system-ui,sans-serif';let PAGE_PRESET='batang';try{const v=localStorage.getItem('rough-page-preset');if(v&&FONT_PRESETS[v])PAGE_PRESET=v}catch(_){}/* 모든 글씨 기본은 바탕 */try{PAGE_FONT=localStorage.getItem('rough-page-font')||PAGE_FONT}catch(_){}const $=s=>document.querySelector(s);const RE=window.RoughEngine;
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CUT_BASE='cuts/',FIX_BASE='cuts-fixed/'; // 원본 / 피그마에서 말풍선 정리한 수정본(같은 경로·같은 이름)
const LEN=[['짧게',.6],['보통',1],['길게',1.5],['아주 길게',2.2]];
const lenWord=h=>h<.7?'짧게':h<1.2?'보통':h<2?'길게':'아주 길게';
// 서사 형태 코드(DB·엔진 값 '끝 정점' 등)는 그대로 두고 화면에는 '하이라이트'로
const NARR_LABEL={'끝 정점':'끝 하이라이트','중간 정점':'중간 하이라이트','정점 선행':'하이라이트 먼저','정점 연속':'하이라이트 연속','무정점':'하이라이트 없음'};const narrLabel=s=>NARR_LABEL[s]||s;
const NARR={'끝 정점':'마지막 컷에서 터지는 장면','중간 정점':'가운데서 터지고 가라앉는 장면','정점 선행':'처음부터 터지고 수습하는 장면','정점 연속':'계속 몰아치는 장면','무정점':'큰 고비 없이 흐르는 장면'};
const CURVE={'상승':'감정이 점점 올라가요','하강':'감정이 점점 가라앉아요','산형':'감정이 올랐다 내려와요','골형':'가라앉았다 다시 올라요','평탄':'감정이 고르게 이어져요'};
const PART={narr:'서사 형태',curve:'감정 곡선',goal:'연출 목적',vng:'VNG 순서',count:'컷 수',trans:'컷 전환',tempo:'템포',dist:'거리 흐름',emo:'감정'};
let PATS=[],REFS=[],REF_ALL=0,CUTMETA={};
// 편집 화면에서 직접 고른 레퍼런스(pageEdits[컷].ref = 원본 컷 ID). 말풍선 많은 컷도 직접 고르면 씀
let REF_PICK={};
// 컷 경로는 ID에서 계산(DN-01-001 → DN/01/DN-01-001.jpg). 목록에는 WebP 썸네일
const cutFile=id=>/^[A-Z]{2}-\d{2}-\d{3}$/.test(id||'')?`${id.slice(0,2)}/${id.slice(3,5)}/${id}.jpg`:null;
const cutThumb=id=>{const f=cutFile(id);return f?'cuts/thumbs/'+f.replace(/\.jpg$/,'.webp'):null};
// 처음 열 때 받는 컷 목록: index.min.json(열 단위·필요한 필드만) → 객체로 펼침. 없으면 index.json
async function loadCutIndex(){
  try{const r=await fetch(CUT_BASE+'index.min.json');if(r.ok){const m=await r.json();
    return {note:m.note,items:m.rows.map(row=>{const o={};m.cols.forEach((k,i)=>{if(row[i]!==undefined&&row[i]!==null)o[k]=row[i]});
      o.source_cut=o.id;o.file=cutFile(o.id);o.work=m.works[o.id.slice(0,2)];o.thumb=cutThumb(o.id);delete o.id;return o})}}}catch(_){}
  try{const r=await fetch(CUT_BASE+'index.json');if(r.ok)return r.json()}catch(_){}
  return {items:[]}}
function pickRef(c,edits,i){const id=edits?.[cutSlot(c,i)]?.ref;return (id&&REF_PICK[id])||RE.suggestRef(c,REFS)}
const locks={};              // 문장(key) → {shot, ang, h}
const state={an:[],ranks:[],pick:[],panels:[],sel:-1,svg:''};

// ---------- compute ----------
function compute(resetPick){
  state.an=RE.analyzeCuts(CUTS,engineChars());
  if(resetPick||state.pick.length!==state.an.length)state.pick=state.an.map(()=>0);
  state.ranks=state.an.map(a=>RE.rank(a,PATS,12));
  state.panels=[];
  state.an.forEach((a,ci)=>{const r=state.ranks[ci][state.pick[ci]];if(!r)return;
    RE.layout(a,r.p).forEach(c=>{const L=locks[c.key]||{};c.auto={shot:c.shot,ang:c.ang,h:c.h,emo:c.emo};Object.assign(c,L);c.lock=L;c.chunk=ci;c.ref=pickRef(c,SCENES[SCUR]?.pageEdits,state.panels.length);state.panels.push(c)})});
  state.panels.forEach((c,i)=>c.side=i%2?'left':'right');
  if(state.sel>=state.panels.length)state.sel=-1;
  const n=state.panels.length;$('#count').textContent=n?`${n}컷`:'';$('#count').title=n?`${state.an.length}묶음 · ${$('#scmeta2')?.textContent||''}`:'';$('#pvsize').textContent=n?`${n}컷`:'';
  renderReading();renderTable();render();
  $('#pname').textContent=state.ranks.length?state.ranks.map((r,i)=>`${state.pick[i]+1}/${r.length}`).join(' · ')+'안':'—'}

// ---------- reading ----------
function renderReading(){
  if(!state.an.length){$('#reading').innerHTML='<p class="empty">장면을 적으면 여기서 판정 결과를 보여줘요.</p>';return}
  const blocks=state.an.map((a,ci)=>{const r=state.ranks[ci][state.pick[ci]];const p=r?.p;
    const top=r?Object.entries(r.parts).filter(([k,v])=>v>=.99).map(([k])=>PART[k]).slice(0,4).join('·'):'';
    return `<div class="read">${state.an.length>1?`<div class="chunkno">${ci+1}묶음 · ${a.beats.length}컷</div>`:''}
    <div class="sum">${esc(NARR[a.narr])}이에요. ${esc(CURVE[a.curve])}. ${p?`${esc(a.goal)}을 노려 <button class="dictlink" data-dict-open="${esc(p.name)}" title="연출 사전에서 보기">${esc(p.name)}</button>로 짰어요.`:''}</div>
    <dl class="kv">
      <div><dt>서사 형태</dt><dd>${esc(narrLabel(a.narr))}<small>${esc(a.narrWhy)}</small></dd></div>
      <div><dt>연출 목적</dt><dd>${esc(a.goal)}<small>${esc(a.goalWhy)}</small></dd></div>
      <div><dt>감정 곡선</dt><dd>${esc(a.curve)}<small>${a.beats.map(b=>b.i).join(' → ')}</small></dd></div>
      <div><dt>템포</dt><dd>${esc(a.tempo)}<small>목표 거리 ${esc(a.dist)}</small></dd></div>
      <div><dt>주된 전환</dt><dd>${esc(a.trans)}<small>VNG ${esc(a.vng)}</small></dd></div>
    </dl>
    ${p?`<div class="match"><span class="meter"><i style="width:${r.pct}%"></i></span><b>${r.pct}%</b> 참고 패턴 ${esc(p.src)}-${esc(p.id)} · ${esc(p.dist)} · ${esc(p.tempo)}<span class="why">${top?`${esc(top)} 일치`:''}</span></div>`:''}${altList(ci)}</div>`});
  // B·C: 씬 제목 + 컷 수·한 줄 요약 + [컷 순서 편집] [연출 근거]. 판정 카드는 연출 근거 안에
  const sc=SCENES[SCUR],n=state.panels.length,lines=state.an.map(a=>oneLine(a));
  $('#reading').innerHTML=`<div class="rhead"><h2 data-work>${esc(sc.title||'제목 없는 씬')}</h2><p>${n}컷 · ${state.an.length>1?lines.map((l,k)=>`${k+1}묶음 ${esc(l)}`).join(' / '):esc(lines[0])}</p><div class="btnrow"><button class="btn" data-view="write">컷 순서 편집</button><button class="btn" data-act="whytoggle" aria-expanded="${WHY_OPEN}">연출 근거</button><span class="btnsep" aria-hidden="true"></span><span class="chip" id="naistat2">이미지 ${cutCount(SCUR,state.panels)}/${n}</span><button class="btn" data-act="naiset" aria-expanded="false">작화 설정</button><button class="btn" data-act="nairefine">Claude로 다듬기</button><button class="btn" data-act="naimulti" title="파일 이름 순으로 빈 컷부터 채워요">그림 여러 장</button></div></div><div class="whybox"${WHY_OPEN?'':' hidden'}><p class="hint">컷 글에서 감정·하이라이트·연출 목적을 계산하고, 연출 DB ${PATS.length}묶음 중 가장 닮은 패턴으로 짰어요.</p>${blocks.join('')}</div>`}
// 서사 형태 코드 → 장면 한 줄(엔진 값은 그대로)
function oneLine(a){const k=(a.peaks?.[0]??-1)+1;return {'끝 정점':'마지막 컷에서 터뜨려요','중간 정점':`${k}번 컷에서 가장 세게 가요`,'정점 선행':'첫 컷부터 세게 열어요','정점 연속':'세게 몰아붙여요','무정점':'고르게 흘러가요'}[a.narr]||narrLabel(a.narr)}
let WHY_OPEN=false;
// 다른 후보: 같은 묶음의 2~4위 패턴, 누르면 그 패턴으로
function altList(ci){const rs=state.ranks[ci]||[],cur=state.pick[ci];const alt=rs.map((r,k)=>({r,k})).filter(x=>x.k!==cur).slice(0,3);
  return alt.length?`<div class="alts"><span>다른 후보</span>${alt.map(({r,k})=>`<button class="btn sm" data-act="pickalt" data-ci="${ci}" data-k="${k}">${esc(r.p.name||r.p.id)} <small>${esc(r.p.src)}-${esc(r.p.id)}</small> · ${r.pct}%</button>`).join('')}</div>`:''}

// ---------- table ----------
const gapWord=g=>g<0.13?'붙임':g<0.33?'보통':g<0.65?'쉼':'큰 쉼';
function renderTable(){
  if(!state.panels.length){$('#tbl').innerHTML='';return}
  const head=`<div class="tr head"><span></span><span>컷</span><span>구조</span><span>감정·강도</span><span>샷</span><span>앵글</span><span>길이</span><span class="ref">그림</span></div>`;const NC=OPENP.size?naiCuts():null;
  $('#tbl').innerHTML=head+state.panels.map((c,i)=>{const P=c.vng==='P';
    const v=(f,label,why)=>`<div><button class="val${c.lock[f]!==undefined?' lock':''}" data-f="${f}" data-i="${i}" title="${esc(why)}">${esc(label)}</button><div class="why">${esc(why)}</div></div>`;
    return `<div class="tr${i===state.sel?' on':''}" data-i="${i}">
      <button class="n" data-sel="${i}" aria-label="${i+1}번 컷 선택">${i+1}</button>
      <div class="beat" data-sel="${i}" data-work><b>${esc(c.act.replace(/["“][^"”]*["”]/,'').trim()||c.act)}</b><small>${esc([c.who,c.said&&`“${c.said}”`].filter(Boolean).join(' · '))}</small>${c.caption?`<span class="cap">${esc(c.caption)}</span>`:''}${(c.sfx||[]).map(x=>`<span class="cap sfx">-${esc(x)}-</span>`).join(' ')}<div class="rowacts"><button class="link" data-act="lprompt" data-i="${i}" aria-expanded="${OPENP.has(i)}">${OPENP.has(i)?'프롬프트 접기':'프롬프트'}</button>${c.ref?`<button class="link" data-ref="${i}" title="${esc(c.ref.label)}의 샷·앵글·길이를 이 컷에">레퍼런스 구도 입히기</button>`:''}</div></div>
      <div><span class="vng"><em class="${c.vng}">${c.vng}</em>${esc(c.role)}</span><div class="why">${esc(state.an[c.chunk].beats.find(b=>b.key===c.key)?.roleWhy||'')}</div></div>
      <div><span style="font-size:14px;font-weight:600">${esc(c.emo)}</span><div class="dots${P?' P':''}">${[1,2,3].map(k=>`<i class="${c.i>=k?'on':''}"></i>`).join('')}</div><div class="why">${esc(state.an[c.chunk].beats.find(b=>b.key===c.key)?.emoWhy||'')}</div></div>
      ${v('shot',c.shot,c.lock.shot!==undefined?'직접 고름':c.why.shot.slice(1).join(' · ')||c.why.shot[0])}
      ${v('ang',c.ang,c.lock.ang!==undefined?'직접 고름':c.why.ang.join(' · '))}
      <div>${v('h',lenWord(c.h),c.lock.h!==undefined?'직접 고름':c.why.h.slice(1).join(' · ')||c.why.h[0])}<div class="gapw" title="${esc(c.why.gap.join(' · '))}">↓ <b>${gapWord(c.gap)}</b> <span class="gwhy">${esc(c.why.gap.slice(1).join(' · '))}</span></div></div>
      ${artCell(c,i)}
    </div>${OPENP.has(i)&&NC?.[i]?`<div class="trnp" data-i="${i}">${naiPromptHTML(c,i,NC[i].o)}</div>`:''}`}).join('')}
// 콘티 줄의 그림 칸: 넣은 그림, 없으면 레퍼런스를 흐리게 + 누르거나 끌어다 놓아 등록
const OPENP=new Set();
function artCell(c,i){const im=cutImg(SCUR,i,c),lab=`${i+1}번 컷 그림 ${im?'바꾸기':'등록'}`;
  return `<div class="ref art"><div class="drop artd${im?' has':''}${im?.stale?' stale':''}" tabindex="0" role="button" data-cutslot="${i}" aria-label="${lab}" title="${im?'눌러서 바꾸기 · 파일을 끌어다 놓아도 돼요':'눌러서 그림 등록 · 파일을 끌어다 놓아도 돼요'}">${im?`<img src="${im.src}" alt="${i+1}번 컷"><button class="x" data-delcut="${i}" aria-label="${i+1}번 컷 그림 빼기">×</button>`:`${c.ref?`<img class="refimg" src="${c.ref.src}" alt="" loading="lazy">`:''}<span class="plus" aria-hidden="true">+</span>`}</div>${im?.stale?`<button class="link warn" data-act="nstale" data-i="${i}" title="그림을 넣은 뒤 원고가 바뀌었어요">변경 확인</button>`:''}</div>`}
const nblk=(t,sub,txt)=>`<div class="nf"><header><h4>${t}</h4><button class="btn" data-act="ncopy">복사</button></header><pre>${esc(txt)}</pre></div>`;
function naiPromptHTML(p,i,o){const S=o.settings;
  return `<div class="cmeta">${esc([p.who,p.shot,p.ang,p.emo].filter(Boolean).join(' · '))} · ${o.size.w} × ${o.size.h}${o.size.exact?'':' → 생성 후 '+esc(o.size.crop)}${o.ai?' · <span class="tag">Claude</span>':''}<button class="btn sm" data-act="ncopyall" data-i="${i}">전체 복사</button></div>
    ${nblk('기본 프롬프트','',o.base)}${o.dbNote?`<p class="dbnote">${esc(o.dbNote)}</p>`:''}
    ${o.chars.map((c,n)=>nblk(`캐릭터 ${n+1} · ${esc(c.name)}`,`위치 ${c.pos.cell}`,c.prompt)).join('')}
    <div class="nset"><div><b>해상도</b>${o.size.w} × ${o.size.h}</div><div><b>Steps · Guidance</b>${S.steps} · ${S.guidance}</div><div><b>Sampler</b>${S.sampler} · ${S.noise}</div><div><b>img2img</b>Strength ${S.strength} · Noise ${S.noiseImg}</div><div><b>캐릭터 위치</b>${o.chars.map(c=>`${esc(c.name)} ${c.pos.cell}`).join(' · ')||'인물 없음'}</div><div><b>레퍼런스</b>${o.charRef?`Character Reference: ${esc(o.charRef)}`:o.vibe?'Vibe Transfer: 장면 이미지':'없음'}</div></div>
    <div class="nbtns"><button class="btn" data-act="naibase" data-i="${i}">바탕 PNG (${o.size.w}×${o.size.h})</button>${o.charRef?`<button class="btn" data-act="nairef" data-n="${esc(o.charRef)}">캐릭터 레퍼런스 이미지</button>`:o.vibe?'<button class="btn" data-act="naivibe">장면 이미지</button>':''}</div>`}

// ---------- menu (override) ----------
let menuFor=null;
function openMenu(btn){const i=+btn.dataset.i,f=btn.dataset.f,c=state.panels[i];menuFor={i,f};
  const opts=f==='shot'?RE.SHOTS.map(s=>[s,s]):f==='ang'?RE.ANGLES.map(s=>[s,s]):LEN.map(([w,h])=>[w,h]);
  const cur=f==='h'?lenWord(c.h):c[f],auto=f==='h'?lenWord(c.auto.h):c.auto[f];
  $('#menu').innerHTML=opts.map(([l,v])=>`<button role="menuitemradio" aria-checked="${l===cur}" data-v="${v}">${esc(l)}${l===auto?'<small>자동</small>':''}</button>`).join('')+(c.lock[f]!==undefined?`<hr><button data-v="__auto">자동으로 되돌리기</button>`:'');
  const r=btn.getBoundingClientRect();const m=$('#menu');m.hidden=false;m.style.left=Math.min(innerWidth-m.offsetWidth-8,r.left+scrollX)+'px';m.style.top=(r.bottom+scrollY+4)+'px'}
function closeMenu(){$('#menu').hidden=true;menuFor=null}
$('#menu').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!menuFor)return;const mi=menuFor.i,c=state.panels[mi],f=menuFor.f;const L=locks[c.key]||(locks[c.key]={});
  if(b.dataset.v==='__auto')delete L[f];else L[f]=f==='h'?+b.dataset.v:b.dataset.v;closeMenu();state.sel=mi;compute(false)});
document.addEventListener('click',e=>{if(!e.target.closest('#menu')&&!e.target.closest('.val'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});

$('#tbl').addEventListener('click',e=>{const v=e.target.closest('.val');if(v){e.stopPropagation();state.sel=+v.dataset.i;markSel();openMenu(v);return}
  const t=e.target.closest('[data-ref]');if(t){const c=state.panels[+t.dataset.ref];const L=locks[c.key]||(locks[c.key]={});Object.assign(L,{shot:c.ref.shot,ang:c.ref.angle,h:c.ref.h_ratio});state.sel=+t.dataset.ref;compute(false);toast(`${state.sel+1}번 컷에 ${c.ref.label} 구도를 입혔어요`);return}
  const s=e.target.closest('[data-sel]');if(s){state.sel=+s.dataset.sel;markSel();reveal()}});
function markSel(){document.querySelectorAll('.tr[data-i]').forEach(r=>r.classList.toggle('on',+r.dataset.i===state.sel));render()}
$('#preview').addEventListener('click',e=>{const g=e.target.closest('[data-p]');if(!g)return;state.sel=+g.dataset.p;markSel();document.querySelector(`.tr[data-i="${state.sel}"]`)?.scrollIntoView({block:'center',behavior:'smooth'})});
function reveal(){const g=$(`#preview [data-p="${state.sel}"]`),c=$('#canvas');if(!g)return;const gr=g.getBoundingClientRect(),cr=c.getBoundingClientRect();if(gr.top<cr.top||gr.bottom>cr.bottom-90)c.scrollBy({top:gr.top-cr.top-20,behavior:'smooth'})}

// ---------- actions ----------
let tmr;
function toast(m,ms=1800){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),ms)}
function download(name,href){const a=document.createElement("a");a.href=href;a.download=name;document.body.appendChild(a);a.click();a.remove()}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='clear'){CUTS=[''];SCENES[SCUR].pageEdits=[];saveCuts();renderCuts();compute(true);document.querySelector('.cutin')?.focus()}
  else if(a==='whytoggle'){WHY_OPEN=!WHY_OPEN;renderReading()}
  else if(a==='pickalt'){state.pick[+el.dataset.ci]=+el.dataset.k;compute(false);toast(`「${state.ranks[+el.dataset.ci][+el.dataset.k].p.name}」 패턴으로 바꿨어요`)}
  else if(a==='next'||a==='prev'){state.pick=state.pick.map((v,i)=>{const n=state.ranks[i].length;return (v+(a==='next'?1:-1)+n)%n});compute(false);toast(`${state.pick[0]+1}번째로 닮은 패턴으로 바꿨어요`)}
  else if(a==='svg'&&state.svg){download('rough.svg',URL.createObjectURL(new Blob([state.svg],{type:'image/svg+xml'})));toast('SVG로 저장했어요')}
  else if(a==='png'&&state.svg){const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=img.width*2;c.height=img.height*2;const g=c.getContext('2d');g.scale(2,2);g.fillStyle='#fff';g.fillRect(0,0,img.width,img.height);g.drawImage(img,0,0);download('rough.png',c.toDataURL('image/png'))};img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(state.svg);toast('PNG로 저장했어요')}});
const THEMES=['','light','dark'];
try{const t=localStorage.getItem('rough-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}
$('#theme').onclick=()=>{const cur=document.documentElement.dataset.theme||'';const nx=THEMES[(THEMES.indexOf(cur)+1)%3];if(nx)document.documentElement.dataset.theme=nx;else delete document.documentElement.dataset.theme;try{localStorage.setItem('rough-theme',nx)}catch(_){}toast(nx===''?'시스템 테마':nx==='light'?'라이트 테마':'다크 테마')};

// ---------- drawing ----------
function rng(seed){let a=0;for(const c of seed)a=Math.imul(a^c.charCodeAt(0),16777619)>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function drawPanel(p,x,y,w,h,idx){const R=rng(p.act+idx),j=a=>(R()-.5)*a,st='#333';let o='';
  const L=(x1,y1,x2,y2,sw=2)=>`<path d="M${x1+j(2)} ${y1+j(2)}Q${(x1+x2)/2+j(4)} ${(y1+y2)/2+j(4)} ${x2+j(2)} ${y2+j(2)}" stroke="${st}" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
  const C=(cx,cy,r,sw=2)=>`<ellipse cx="${cx}" cy="${cy}" rx="${r*(1+j(.08))}" ry="${r*(1+j(.08))}" stroke="${st}" stroke-width="${sw}" fill="#fff"/>`;
  const dir=R()<.5?-1:1;
  const fig=(fx,g,s,full)=>{const hr=s*.11,hy=g-s+hr,ty=hy+hr+s*.15;let f=C(fx,hy,hr,2.4)+`<circle cx="${fx+dir*hr*.45}" cy="${hy}" r="${Math.max(1.5,hr*.12)}" fill="${st}"/>`;
    f+=L(fx,hy+hr,fx,ty+s*.25,2.4)+L(fx,ty,fx-s*.17,ty+s*.2)+L(fx,ty,fx+dir*s*.2,ty+s*.08);if(full)f+=L(fx,ty+s*.25,fx-s*.1,g)+L(fx,ty+s*.25,fx+s*.1,g);return f};
  const head=(cx,cy,r)=>C(cx,cy,r,3)+`<ellipse cx="${cx+dir*r*.4}" cy="${cy}" rx="${r*.08}" ry="${r*.12}" fill="${st}"/>`+L(cx-r*.6,cy+r*.95,cx-r*.9,cy+r*1.8,3)+L(cx+r*.6,cy+r*.95,cx+r*.9,cy+r*1.8,3);
  const n=(p.act.match(/,|와 |과 |둘|두 사람/g)||[]).length?2:1;
  if(p.ang==='하이앵글'||p.ang==='탑뷰')o+=`<path d="M${x} ${y+h} L${x+w/2} ${y+h*.35} L${x+w} ${y+h}" stroke="#bbb" stroke-dasharray="4 6" fill="none"/>`;
  if(p.ang==='로우앵글')o+=`<path d="M${x} ${y} L${x+w/2} ${y+h*.7} L${x+w} ${y}" stroke="#bbb" stroke-dasharray="4 6" fill="none"/>`;
  const gy=y+h*.88;
  if(p.shot==='설정'){const hz=y+h*.65;o+=L(x,hz,x+w,hz);for(let i=0;i<3;i++){const bw=w*(.15+R()*.1),bx=x+w*(.1+i*.3),bh=h*(.2+R()*.25);o+=`<rect x="${bx}" y="${hz-bh}" width="${bw}" height="${bh}" stroke="${st}" stroke-width="2" fill="none"/>`}}
  else if(p.shot==='전경'){const hz=y+h*.6;o+=L(x,hz,x+w,hz,1.5);const s=h*.35;for(let i=0;i<n;i++)o+=fig(x+w*(.4+i*.15),hz+h*.2,s,true)}
  else if(p.shot==='전신'){const s=h*.75;for(let i=0;i<n;i++)o+=fig(x+w*(n===1?.5:.38+i*.24),gy,s,true)}
  else if(p.shot==='중경'){const s=h*1.15;for(let i=0;i<n;i++)o+=fig(x+w*(n===1?.5:.32+i*.36),y+h+s*.3,s,false)}
  else if(p.shot==='클로즈업'){const r=Math.min(w,h)*.4;o+=head(x+w*.5+j(w*.15),y+h*.55,r)}
  else if(p.shot==='디테일'){const r=Math.min(w,h)*.35;o+=`<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${r*1.3}" ry="${r*.8}" stroke="${st}" stroke-width="3" fill="none"/>`+C(x+w/2,y+h/2,r*.35,3)}
  else{for(let i=0;i<20;i++){const a=i/20*Math.PI*2;o+=L(x+w/2+Math.cos(a)*w*.15,y+h/2+Math.sin(a)*h*.15,x+w/2+Math.cos(a)*w,y+h/2+Math.sin(a)*h,1)}o+=head(x+w/2,y+h/2,Math.min(w,h)*.2)}
  if(p.said){const bw=Math.min(w*.6,48+p.said.length*16),bh=64,bx=x+w-bw-16,by=y+16;o+=`<ellipse cx="${bx+bw/2}" cy="${by+bh/2}" rx="${bw/2}" ry="${bh/2}" fill="#fff" stroke="#333" stroke-width="2"/><text x="${bx+bw/2}" y="${by+bh/2+6}" font-size="18" text-anchor="middle" fill="#222">${esc(p.said.slice(0,16))}</text>`}
  return o}
// ---------- 식자·말풍선 (녹빛 레퍼런스 54장 분석 기준) ----------
// 말풍선: 크림색 바탕 + 손그림 느낌 잉크선, 패널 위쪽, 테두리를 걸치기도 함. 꼬리는 가늘고 길게 화자 쪽.
// 종류: 보통(타원) / 떨림(울퉁불퉁) / 외침(뾰족) / 생각(구름 + 작은 원) / 작게(작은 타원, 작은 글자)
// 식자: 장면 첫머리·시간 표시는 장식 상자(초록 계열 + 모서리 잎), 일반은 반투명 사각 상자, 여운 컷은 글자만. 아래 가운데.
// 기본 말풍선: 연출 DB 컷에서 가장 많이 쓰인 모양 — 흰 바탕 · 검은 실선 · 매끈한 타원 · 가는 꼬리
const LT={ink:'#161616',paper:'#ffffff',text:'#161616'};
const rngL=seed=>{let h=2166136261;for(const ch of String(seed))h=Math.imul(h^ch.charCodeAt(0),16777619);return()=>((h=Math.imul(h^(h>>>15),2246822507)^Math.imul(h^(h>>>13),3266489909))>>>0)/4294967296};
function wrapKo(t,max){const words=String(t).trim().split(/\s+/);const out=[];let cur='';for(const w of words){if(!cur)cur=w;else if((cur+' '+w).length<=max)cur+=' '+w;else{out.push(cur);cur=w}}if(cur)out.push(cur);
  return out.flatMap(l=>l.length>max+3?l.match(new RegExp(`.{1,${max}}`,'g')):[l])}
function wrapLetter(text,width,edited){
  return edited?text.split(/\r?\n/).flatMap(line=>line.trim()?wrapKo(line,width):['']):wrapKo(text,width);
}
function balloonKind(d,p){const n=d.note||'',t=d.text||'';
  if(/속으로|생각|독백|마음속/.test(n))return'thought';
  if(/작게|속삭|조용히|혼잣말|중얼/.test(n)||/^[.…·\s]+$/.test(t))return'small';
  if(/외치|소리치|버럭|화나|고함|비명/.test(n)||(/!/.test(t)&&(p.i>=2||/분노|놀람/.test(p.emo))))return'shout';
  if(/떨|당황|머뭇|더듬|놀라|울먹|당황해/.test(n)||/^…|^\.\.\./.test(t)||/당황|긴장/.test(p.emo))return'shaky';
  return'normal'}
function shapePath(cx,cy,rx,ry,kind,R){const pts=[];
  if(kind==='shout'){const n=16;for(let k=0;k<n*2;k++){const a=k/(n*2)*Math.PI*2,r=k%2?1:1.22+R()*.08;pts.push([cx+Math.cos(a)*rx*r,cy+Math.sin(a)*ry*r])}return'M'+pts.map(q=>q.map(v=>v.toFixed(1)).join(' ')).join(' L')+'Z'}
  if(kind==='thought'||kind==='shaky'){const n=kind==='thought'?9:14,amp=kind==='thought'?.16:.06;let d='';for(let k=0;k<=n;k++){const a=k/n*Math.PI*2,x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;
      if(!k){d=`M${x.toFixed(1)} ${y.toFixed(1)}`;continue}const am=(a+(k-1)/n*Math.PI*2)/2,o=1+amp*2+R()*amp;d+=` Q${(cx+Math.cos(am)*rx*o).toFixed(1)} ${(cy+Math.sin(am)*ry*o).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`}return d+'Z'}
  return `M${(cx-rx).toFixed(1)} ${cy.toFixed(1)} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(cx+rx).toFixed(1)} ${cy.toFixed(1)} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(cx-rx).toFixed(1)} ${cy.toFixed(1)}Z`}
const BALLOON_STYLES=[
  ['round-box','둥근 네모','M -1 0 C -1 -.69 -.74 -1 0 -1 C .77 -1 1 -.64 1 0 C 1 .72 .70 1 0 1 C -.72 1 -1 .72 -1 0Z',1.7],
  ['breath','거친 호흡','M -.07 -1 Q .02 -1.04 .1 -.96 L .91 -.57 Q 1 -.54 .97 -.37 L 1 .4 L .91 .68 L .04 .99 Q -.04 1.03 -.16 .98 L -.78 .84 L -.94 .44 Q -1.04 .13 -1 -.13 L -.94 -.42 Q -1 -.55 -.88 -.58Z',2.1],
  ['torn','찢어진 외침','M -.83 -.87 Q -.67 -.73 -.13 -.84 Q .33 -.87 .53 -1.12 Q .46 -.82 .65 -.94 Q .62 -.75 .81 -.96 Q .75 -.62 .84 -.14 Q .85 .07 .99 -.10 Q .88 .33 1 .76 Q .85 .62 .76 .70 Q .40 .84 .17 1.06 Q -.2 .87 -.48 .91 Q -.50 .71 -.60 .76 Q -.63 .62 -.85 .65 Q -.81 .36 -.86 .18 L -.97 -.44 Q -.85 -.29 -.83 -.87Z',2],
  ['phone','전화 · 겹선 육각','M 0 -1 L .92 -.5 L .92 .5 L 0 1 L -.92 .5 L -.92 -.5Z',1.4],
  ['hazy','아련한 생각 · 입자','M -1 0 A 1 1 0 1 0 1 0 A 1 1 0 1 0 -1 0Z',.8],
  ['radial','의미심장 · 집중선','M -1 0 A 1 1 0 1 0 1 0 A 1 1 0 1 0 -1 0Z',0],
  ['charcoal','분노 · 거친 원','M -.99 .03 C -1 -.54 -.57 -.99 -.02 -1 C .56 -.98 .99 -.54 .99 -.01 C 1 .58 .56 1 -.04 1 C -.61 .98 -.98 .54 -.99 .03Z',3.3],
  ['narration','나레이션 · 사각','M -1 -1 H 1 V 1 H -1Z',1.8],
  ['tight-wave','잘게 떨리는 원','',1.9],
  ['even','반듯한 각진 원','M -1 -.02 C -1 -.55 -.72 -.89 -.31 -.96 C .17 -1.07 .59 -1 .84 -.64 C 1 -.43 1.02 -.10 .99 .22 C .92 .73 .66 1 .05 1 C -.49 1 -.98 .83 -1 -.02Z',1.5],
  ['pressure','강한 필압 원','M -.99 -.09 C -.97 -.61 -.65 -1.02 -.08 -.99 C .44 -1.03 .91 -.60 .99 -.10 C 1.06 .49 .67 1.01 .09 1 C -.55 1.04 -1.01 .70 -.99 -.09Z',2.8],
  ['soft-wave','잔잔한 울퉁불퉁 원','M -.97 -.25 C -.86 -.56 -.55 -.99 -.21 -1 C .19 -1.04 .64 -.78 .84 -.50 C 1.05 -.28 1.03 .22 .87 .44 C .70 .67 .43 .96 .11 1 C -.22 1.04 -.51 .86 -.78 .65 C -1 .47 -1.06 .02 -.97 -.25Z',1.55],
  ['angular','각진 필압 원','M -.97 -.12 Q -.97 -.41 -.70 -.70 Q -.44 -1 -.29 -1 Q .21 -.99 .62 -.74 Q .94 -.52 .99 -.19 Q 1 .19 .89 .53 Q .84 .73 .54 .84 Q .13 1 -.22 .98 Q -.40 .94 -.58 .79 Q -.91 .51 -.97 -.12Z',2],
  ['whisper','속삭임 · 점선','M -1 0 C -1 -.55 -.75 -1 -.04 -1 C .62 -1 1 -.69 1 -.02 C 1 .60 .72 1 -.04 1 C -.67 1 -1 .63 -1 0Z',1.9],
  ['heavy-wave','크게 울퉁불퉁한 원','',2.5]
];
const balloonPreset=key=>BALLOON_STYLES.find(style=>style[0]===key);
const CAN_LINK=new Set(BALLOON_STYLES.slice(9).map(style=>style[0]));
const DRAW_RAYS=240;
function presetContour(style,R,linked){
  const [key,,path]=style;
  const polar=(a,r)=>[(Math.cos(a)*r).toFixed(3),(Math.sin(a)*r).toFixed(3)].join(' ');
  if(linked){
    const outline='M -.27 -1.70 C -.17 -1.69 -2.04 -2.06 -1.87 -.63 C -1.82 .12 -1.12 .49 -.38 .23 C -.62 1.03 -.29 1.70 .49 1.87 C 1.30 2.07 1.88 1.49 1.86 .75 C 1.85 .02 1.27 -.44 .32 -.20 C .54 -.85 .32 -1.51 -.27 -1.70Z';
    if(key==='even'||key==='pressure'||key==='whisper')return outline;
    if(key==='angular')return 'M -.3 -1.74 Q -1.29 -1.9 -1.84 -1 Q -2.01 -.36 -1.59 -.03 Q -1.12 .51 -.4 .21 Q -.5 .76 -.39 1.35 Q .02 1.8 .51 1.92 Q 1.41 2.02 1.84 1.29 Q 2.05 .62 1.57 .13 Q 1.12 -.35 .34 -.19 Q .49 -.88 -.3 -1.74Z';
    if(key==='heavy-wave')return 'M -.35 -1.77 Q -.53 -1.85 -.70 -1.76 Q -.89 -1.84 -1.01 -1.68 Q -1.25 -1.69 -1.33 -1.49 Q -1.59 -1.44 -1.62 -1.18 Q -1.88 -1.04 -1.82 -.87 Q -1.99 -.64 -1.81 -.45 Q -1.87 -.18 -1.61 -.04 Q -1.51 .23 -1.24 .23 Q -.97 .44 -.77 .31 Q -.55 .35 -.34 .20 Q -.59 .52 -.43 .67 Q -.56 .94 -.37 1.10 Q -.38 1.34 -.12 1.42 Q -.04 1.62 .23 1.67 Q .46 1.92 .68 1.80 Q .95 1.95 1.07 1.77 Q 1.39 1.82 1.47 1.55 Q 1.74 1.51 1.75 1.24 Q 1.97 1.12 1.82 .87 Q 1.99 .64 1.77 .47 Q 1.83 .21 1.58 .08 Q 1.50 -.15 1.22 -.17 Q .96 -.35 .72 -.21 Q .55 -.28 .36 -.19 Q .47 -.38 .36 -.51 Q .47 -.78 .32 -.88 Q .38 -1.23 .14 -1.35 Q .05 -1.62 -.17 -1.61Z';
    const wave=.12;
    return outline.replace(/-?(?:[0-9]*\.)?[0-9]+/g,n=>(Number(n)+(R()-.5)*wave).toFixed(3));
  }
  if(path)return path;
  const count=key==='tight-wave'?28:15;
  let d='M 1 0';
  for(let i=1;i<=count;i++){
    const a=i*Math.PI*2/count,r=key==='tight-wave'?(.958+R()*.088):(i%3?.92:1.07);
    d+=' Q '+polar(a-Math.PI/count,1+(R()-.5)*.22)+' '+(i===count?'1 0':polar(a,r));
  }
  return d+'Z';
}
function presetBalloon(style,cx,cy,rx,ry,k,R,linked){
  const [key,,,width]=style,path=presetContour(style,R,linked),weight=width*k;
  const polar=(a,r)=>`${(Math.cos(a)*r).toFixed(3)} ${(Math.sin(a)*r).toFixed(3)}`;
  const draw=(w,fill,extra='')=>`<path d="${path}" fill="${fill}" stroke="#161616" stroke-width="${w}" vector-effect="non-scaling-stroke" stroke-linejoin="round" ${extra}/>`;
  let outline=draw(weight,'#fff',key==='whisper'?'stroke-dasharray="4 3.5"':''),trim='';
  if(key==='phone'){
    outline=draw(0,'#fff');
    const verts=[[0,-1],[.92,-.5],[.92,.5],[0,1],[-.92,.5],[-.92,-.5]];
    for(let i=0;i<6;i++){
      const [x,y]=verts[i],[x2,y2]=verts[(i+1)%6],dx=x2-x,dy=y2-y;
      for(const inset of [-.033,0,.033]){
        const extend=.075,xx=-dy*inset,yy=dx*inset;
        const coords=[x-dx*extend+xx,y-dy*extend+yy,x2+dx*extend+xx,y2+dy*extend+yy].map(v=>v.toFixed(3));
        trim+='<path d="M '+coords.slice(0,2).join(' ')+' L '+coords.slice(2).join(' ')+'" stroke="#232323" stroke-width="'+(inset?weight*.55:weight*.8)+'" vector-effect="non-scaling-stroke"/>';
      }
    }
  }
  if(key==='radial'){
    for(let i=0;i<DRAW_RAYS;i++){
      const a=i*Math.PI*2/DRAW_RAYS+(R()-.5)*.013,r=1.18+R()*.37;
      trim+=`<path d="M ${polar(a-.007,.95)} L ${polar(a,r)} L ${polar(a+.007,.95)}Z" fill="#171717" opacity="${(.66+R()*.34).toFixed(2)}"/>`;
    }
    outline=trim+outline;trim='';
  }
  if(key==='hazy'||key==='charcoal'){
    const haze=key==='hazy';
    outline=draw(weight,'#fff',haze?'stroke-opacity=".18"':'stroke-opacity=".86"');
    for(let i=0;i<(haze?620:390);i++){
      const a=R()*Math.PI*2,r=1+(R()+R()-1)*(haze?.09:.04);
      const [x,y]=polar(a,r).split(' ');
      trim+=`<circle cx="${x}" cy="${y}" r="${(.003+R()*.011).toFixed(3)}" fill="#121212" opacity="${(R()*(haze?.27:.66)).toFixed(2)}"/>`;
    }
  }
  if(key==='pressure'||key==='angular')outline+=draw(weight*.68,'none','opacity=".54" stroke-dasharray="17 10 29 36 8 18" transform="translate(-.01 .009)"');
  const transform=`translate(${cx} ${cy}) scale(${rx} ${ry})`;
  return {body:`<g transform="${transform}">${outline+trim}</g>`,cover:`<path d="${path}" fill="#fff" transform="${transform}"/>`};
}
function balloonTail(meta,tip){
  const {rx,ry,k,kind,bx,by,ex,ey,tx,ty}=meta;
  const cx=meta.anchorX??meta.cx,cy=meta.anchorY??meta.cy;
  if(meta.showTail===false)return {svg:'',end:{x:ex,y:ey}};
  if(kind==='thought'){
    const end=tip||{x:cx+(tx-cx)*.45,y:cy+ry+(ty-cy-ry)*.45};
    const angle=Math.atan2(end.y-cy,end.x-cx);
    const start=tip?{x:cx+Math.cos(angle)*rx*.88,y:cy+Math.sin(angle)*ry*.88}:{x:cx,y:cy+ry};
    const svg=[1,2,3].map(n=>{
      const x=start.x+(end.x-start.x)*n/3,y=start.y+(end.y-start.y)*n/3;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(7.5-n*1.5)*k}" fill="${LT.paper}" stroke="${LT.ink}" stroke-width="${1.8*k}"/>`;
    }).join('');
    return {svg,end};
  }
  const end=tip||{x:ex,y:ey};
  const angle=Math.atan2(end.y-cy,end.x-cx);
  const x=tip?cx+Math.cos(angle)*rx*.84:bx,y=tip?cy+Math.sin(angle)*ry*.84:by;
  const w=(kind==='small'?6:10)*k,wx=tip?Math.sin(angle)*w:w,wy=tip?-Math.cos(angle)*w:0;
  const mx=(x+end.x)/2,my=(y+end.y)/2;
  const pair=(px,py)=>`${px.toFixed(1)} ${py.toFixed(1)}`;
  const path=`M${pair(x-wx,y-wy)} Q${pair(mx-wx*.4,my-wy*.4)} ${pair(end.x,end.y)} Q${pair(mx+wx*.6,my+wy*.6)} ${pair(x+wx,y+wy)}Z`;
  // 몸통 테두리는 안쪽 절반이 덮개(cover)에 가려 바깥 절반만 보임 → 꼬리도 같은 굵기로 긋고 그 위에 꼬리 면을 덮어 바깥 절반만 보이게(이전엔 꼬리만 두 배 굵어 보였음)
  const fill=meta.preset?'#fff':LT.paper;
  return {end,svg:`<path d="${path}" fill="${fill}" stroke="${meta.preset?'#161616':LT.ink}" stroke-width="${(meta.sw||2*k).toFixed(2)}" stroke-linejoin="round"${meta.preset==='whisper'?' stroke-dasharray="4 3.5"':''}/><path d="${path}" fill="${fill}" stroke="none"/>`};
}
function balloonTransform(meta,scale){
  return `translate(${meta.cx} ${meta.cy}) scale(${scale}) translate(${-meta.cx} ${-meta.cy})`;
}
function balloonTip(meta,offset){
  if(!Number.isFinite(offset?.x)||!Number.isFinite(offset?.y))return;
  return {x:meta.cx+offset.x,y:meta.cy+offset.y};
}
function tailTransform(end){return `translate(${end.x} ${end.y})`}
function balloonSVG(d,p,box,slot,R,edit,interactive){const preset=balloonPreset(edit?.style);
  const kind=preset?'normal':balloonKind(d,p),small=kind==='small',k=box.w/630;
  const punch=(d.text||'').length<=6&&p.i>=2&&kind!=='small';
  const linked=!!(preset&&CAN_LINK.has(preset[0])&&edit?.linked&&Array.from(d.text.trim()).length>1);
  const showTail=edit?.showTail??(!preset||linked);
  const edited=typeof edit?.text==='string';
  const lines=wrapLetter(d.text||'',small?10:9,edited);
  const midpoint=Math.ceil(lines.length/2);
  const groups=!linked?[preset||edited?lines:lines.slice(0,5)]:lines.length>1?
    [lines.slice(0,midpoint),lines.slice(midpoint)]:[lines[0].slice(0,Math.ceil(lines[0].length/2)),lines[0].slice(Math.ceil(lines[0].length/2))].map(line=>[line]);
  const rows=Math.max(...groups.map(group=>group.length));
  const nominal=(small?16:punch?26:21)*k;
  const FP=fontPreset(edit?.font)||fontPreset(PAGE_PRESET);
  const fs=(edited?Math.min(nominal,box.h*.5/(rows*1.4+2.6)):nominal)*(FP?.size||1),lh=fs*1.4;
  const tw=Math.max(...groups.flat().map(l=>l.length))*fs*.98,th=rows*lh;
  // bw·bh: 편집 화면 옆 손잡이로 늘린 가로·세로(px). 글자 크기는 그대로, 상자만
  // 상자를 줄여도 글이 밖으로 넘치지 않게 글 크기 + 여백을 최소로
  const rx=Math.max(tw/2+fs*.95,Math.max(tw/2+fs*1.5,fs*3.2)+(edit?.bw||0)/2);
  const aspect=preset?.[0]==='narration'?1.32:1.13;
  const ry=Math.max(th/2+fs*.8,Math.max(th/2+fs*1.3,fs*2.2,preset?rx/aspect:0)+(edit?.bh||0)/2);
  const ext=rx*(linked?1.9:preset?.[0]==='radial'?1.55:1);
  const side=d.who&&p.who&&d.who!==p.who?(p.side==='left'?'right':'left'):(p.side||'right');
  const cx=Math.min(Math.max(box.x+box.w*(slot%2?(side==='left'?.7:.3):(side==='left'?.3:.7)),box.x+ext+6),box.x+box.w-ext-6);
  const breakTop=box.frame&&slot===0&&box.y>60&&ry*2<box.h*.5;const cy=(breakTop?box.y+ry*.25:box.y+ry+14+slot*ry*1.55)+(linked?ry*.69:0);
  const tx=box.x+box.w*(side==='left'?.3:.7),ty=Math.min(box.y+box.h*.55,cy+ry+Math.max(40,box.h*.18));
  const anchorX=cx+(linked?.84*rx:0),anchorY=cy+(linked?.82*ry:0);
  const bx=linked?anchorX+.48*rx:cx+(tx-cx)*.2,by=anchorY+ry*.86,len=Math.hypot(tx-bx,ty-by)||1;
  const r=Math.min(1,(kind==='shout'?60:80)*k/len);
  const meta={cx,cy,anchorX,anchorY,rx,ry,k,kind,bx,by,tx,ty,showTail,preset:preset?.[0],sw:preset?(+preset[3]||2)*k:(small?1.8:2.2)*k,
    ex:linked?bx+.58*rx:bx+(tx-bx)*r,ey:linked?by+.38*ry:by+(ty-by)*r};
  const tail=balloonTail(meta,balloonTip(meta,edit?.tail));
  const path=preset?null:shapePath(cx,cy,rx,ry,kind,R),sw=(small?1.8:2.2)*k;
  const styled=preset?presetBalloon(preset,cx,cy,rx,ry,k,rngL((p.key||p.act)+slot),linked):null;
  const body=styled?.body||`<path d="${path}" fill="${LT.paper}" stroke="${LT.ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  // 꼬리 위에 몸통을 다시 덮어 이음새를 지움
  const cover=!showTail||kind==='thought'?'':styled?.cover||`<path d="${path}" fill="${LT.paper}" stroke="none"/>`;
  const serif=FP?` font-family='${FP.family}'`:preset?.[0]==='narration'?` font-family="${esc(PAGE_FONT)}"`:'';
  const autoW=['pressure','torn'].includes(preset?.[0])||punch?800:preset?.[0]==='whisper'?400:500;
  const weight=edit?.font&&FP?FP.weight:FP&&autoW===500?FP.weight:autoW;  // 직접 고른 글꼴이 우선, 아니면 모양·강도에 따른 굵기
  const text=groups.map((group,j)=>{
    const x=cx+(linked?(j?.85:-.76)*rx:0),y=cy+(linked?(j?.81:-.73)*ry:0);
    return group.map((l,n)=>`<text x="${x.toFixed(1)}" y="${(y-group.length*lh/2+lh*(n+.72)).toFixed(1)}" font-size="${fs.toFixed(1)}"${textDeco(edit,FP,weight,k)} text-anchor="middle" fill="${/^#[0-9a-f]{6}$/i.test(edit?.color||'')?edit.color:LT.text}"${serif} letter-spacing="${FP?FP.ls*k:-0.3}">${esc(l)}</text>`).join('');
  }).join('');
  const scale=edit?.scale||1;
  if(!interactive&&scale===1)return body+tail.svg+cover+text;
  const data=interactive?` class="balloon-art" data-balloon="${esc(JSON.stringify(meta))}"`:'';
  const suffix=interactive&&showTail?`<g class="tail-handle" data-tail-handle="" tabindex="0" role="button" aria-label="꼬리 끝점 · 방향키로 이동" transform="${tailTransform(tail.end)}"><circle r="8" fill="transparent" stroke="transparent" stroke-width="28" vector-effect="non-scaling-stroke"/><circle r="8" fill="#fff" stroke="#2d71f7" stroke-width="2" vector-effect="non-scaling-stroke"/><circle r="2.5" fill="#2d71f7"/></g>`:'';
  const tailArt=interactive?`<g data-tail-art="">${tail.svg}</g>`:tail.svg;
  return `<g${data} transform="${balloonTransform(meta,scale)}">${body+tailArt+cover+text+suffix}</g>`;
}
// 나레이션 기본: 연출 DB 나레이션 컷 471개에서 가장 많은 형태 — 상자 없이 글자만, 가운데 정렬(HN·MD·DN 대부분)
// 그림 위에서도 읽히게 흰 테두리를 얇게. 형태 「나레이션 · 사각」을 고르면 흰 사각 상자
function captionSVG(t,p,box,first,edit,n=0){
  const k=box.w/630,edited=typeof edit?.text==='string';
  const wrapped=wrapLetter(t,16,edited),lines=edited?wrapped:wrapped.slice(0,3);
  const FP=fontPreset(edit?.font)||fontPreset(PAGE_PRESET);
  const fs=(edited?Math.min(19*k,box.h*.48/(lines.length*1.5+1.6)):19*k)*(FP?.size||1),lh=fs*1.5;
  const tw=Math.max(...lines.map(l=>l.length))*fs,th=lines.length*lh;
  const bw=edit?.bw||0,bh=edit?.bh||0,w=Math.max(tw+fs*.8,tw+fs*2.6+bw),h=Math.max(th+fs*.6,th+fs*1.6+bh),x=box.x+(box.w-w)/2,y=box.y+box.h-h-Math.max(16,box.h*.06)-n*(h+10*k);  // 두 번째부터는 위로 쌓음
  const color=/^#[0-9a-f]{6}$/i.test(edit?.color||'')?edit.color:'#161616';
  const lum=parseInt(color.slice(1,3),16)*.299+parseInt(color.slice(3,5),16)*.587+parseInt(color.slice(5,7),16)*.114,halo=lum<140?'#ffffff':'#161616';
  const fam=FP?` font-family='${FP.family}' letter-spacing="${FP.ls*k}"`:` font-family="${esc(PAGE_FONT)}"`;
  const txt=def=>lines.map((l,i)=>`<text x="${(x+w/2).toFixed(1)}" y="${(y+(h-th-fs*1.6)/2+fs*.8+lh*(i+.75)).toFixed(1)}" font-size="${fs.toFixed(1)}"${textDeco(edit,FP,FP?FP.weight:600,k,def)} text-anchor="middle" fill="${color}"${fam}>${esc(l)}</text>`).join('');
  // 고르기·옮기기용 투명 상자(손잡이가 잡을 자리)
  const hit=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="transparent"/>`;
  if(edit?.style==='narration')return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#161616" stroke-width="${1.8*k}"/>`+txt('');
  return hit+txt(halo)}
function soundEffectSVG(text,box,side,index,position){
  const variant=position?.materialVariant||'A';
  const art=window.RoughMaterials.image(window.RoughMaterials.find(text),variant)||window.RoughSoundEffects?.match(text);
  const x=box.x+box.w*(variant==='D'||index%2?.5:side==='left'?.67:.33);
  const gap=box.before??0;
  const y=variant==='D'?box.y-gap/2+(gap<15?12:0):Math.min(box.y+box.h*.83,box.y+box.h*(.61+index*.12));
  if(art){
    const ratio=variant==='D'?Math.min(box.w*.15/art.width,Math.max(18,gap*.48)/art.height,49/art.height):
      Math.min(box.w*.27/art.width,box.h*.29/art.height,160/art.height);
    const w=(art.width*ratio).toFixed(2),h=(art.height*ratio).toFixed(2);
    // 색: 어두운 획은 고른 색, 흰 테두리는 흰색 그대로(밝기에 따라 섞음)
    const tint=/^#[0-9a-f]{6}$/i.test(position?.color||'')?position.color:'';let fdef='',fat='';
    if(tint){const c=[1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)/255),row=v=>`${((1-v)*.2126).toFixed(4)} ${((1-v)*.7152).toFixed(4)} ${((1-v)*.0722).toFixed(4)} 0 ${v.toFixed(4)}`,fid='sfxc'+tint.slice(1);
      fdef=`<filter id="${fid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${row(c[0])} ${row(c[1])} ${row(c[2])} 0 0 0 1 0"/></filter>`;fat=` filter="url(#${fid})"`}
    return `${fdef}<image x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" href="${art.src}"${fat}/>`;
  }
  const glyphs=Array.from(text.trim());
  if(!glyphs.length)return '';
  const size=Math.min(54*box.w/630,box.h*.18,box.w*.40/(glyphs.length*.79+.4));
  const step=size*.78;
  const glyphInk=/^#[0-9a-f]{6}$/i.test(position?.color||'')?position.color:'#171717';
  const letters=glyphs.map((char,i)=>{
    const dx=(i-(glyphs.length-1)/2)*step,dy=((i%3)-1)*size*.08,angle=[-4,2,-1][i%3];
    const transform=`translate(${dx} ${dy}) rotate(${angle}) skewX(-7)`;
    const base=`x="0" y="0" transform="${transform}"`;
    return `<text ${base} fill="none" stroke="${glyphInk}" stroke-width="${size*.15}" stroke-linejoin="round">${esc(char)}</text><text ${base} fill="${glyphInk}" stroke="#fff" stroke-width="${size*.09}" paint-order="stroke" stroke-linejoin="round">${esc(char)}</text>`;
  }).join('');
  return `<g transform="translate(${x} ${y}) rotate(-12)" font-family="Pretendard, Noto Sans KR, sans-serif" font-weight="900" font-size="${size}" text-anchor="middle" dominant-baseline="central">${letters}</g>`;
}
// 내보내기 때만 켬: 식자마다 그룹으로 감싸 레이어로 나눌 수 있게
let LAYER_TAGS=false;
function letterSVG(p,box,idx,positions,interactive,extras=[]){const R=rngL(p.key||p.act);const parts=[];let addWho='';
  const add=(key,label,source,draw)=>{
    const pos=positions?.[key],text=pos?.text??source;
    const move=Number.isFinite(pos?.x)&&Number.isFinite(pos?.y)?` transform="translate(${pos.x} ${pos.y})"`:'';
    const attrText=esc(text).replace(/\n/g,'&#10;');
    const who=key.startsWith('dialog-')?addWho:'';
    const access=interactive?` data-letter="${key}" data-letter-text="${attrText}"${who?` data-who="${esc(who)}"`:''} tabindex="0" aria-label="${label} ${attrText}"`:'';
    let svg=draw(text,pos);
    // 나레이션·효과음 크기(scale): 제 자리 가운데를 기준으로 키움. 말풍선은 balloonTransform이 따로 처리
    const lsc=+pos?.scale||1;if(!/^dialog/.test(key)&&lsc!==1)svg=`<g class="lsc" style="transform-box:fill-box;transform-origin:center;transform:scale(${lsc})">${svg}</g>`;
    // 회전(rot, 도): 제 자리 가운데 기준
    const rot=+pos?.rot||0;if(rot)svg=`<g class="lrot" style="transform-box:fill-box;transform-origin:center;transform:rotate(${rot}deg)">${svg}</g>`;
    // 겹침 순서(z): 값이 있으면 그 순서, 없으면 그린 순서
    const z=Number.isFinite(pos?.z)?pos.z:parts.length;
    let o='';o+=LAYER_TAGS?`<g data-layer="${label}" data-text="${attrText}"${move}>${svg}</g>`:move||access?`<g${move}${access}>${svg}</g>`:svg;
    parts.push({z,o});
  };
  (p.sfx||[]).forEach((text,n)=>add('effect-'+n,'효과음',text,(value,pos)=>soundEffectSVG(value,box,p.side,n,pos)));
  extras.forEach((item,n)=>add('material-'+item.id,'효과음',item.text,(value,pos)=>soundEffectSVG(value,box,p.side,n+(p.sfx?.length||0),pos)));
  // 나레이션은 컷마다 여러 개: 첫째 'caption', 둘째부터 'caption-1'…(예전 저장 위치와 호환)
  (p.captions||(p.caption?[p.caption]:[])).forEach((c,n)=>add(n?'caption-'+n:'caption','나레이션',c,(value,pos)=>captionSVG(value,p,box,idx===0&&!n,pos,n)));
  const ds=(p.dialogs||[]).filter(d=>d.text);if(!ds.length&&p.said)ds.push({who:p.who,text:p.said});
  ds.forEach((d,n)=>{
    addWho=d.who||'';add('dialog-'+n,'말풍선',d.text,(value,pos)=>balloonSVG({...d,text:value},p,box,n,R,pos,interactive));
  });
  return parts.map((x,i)=>({...x,i})).sort((a,b)=>a.z-b.z||a.i-b.i).map(x=>x.o).join('');
}
function cutSlot(p,i){const slot=/^#(\d+):/.exec(p.key||'');return slot?Number(slot[1]):i}
function defaultPageGap(p){return Math.round(p.gap*(W-60)*.45)+24}
const MAX_PAGE_GAP=1600;
const PAGE_BACKGROUNDS=[
  null,
  {name:'별빛',start:'#101621',mid:'#516b8b',stop:51,ink:'#b4dbff',marks:130},
  {name:'불씨',start:'#080708',mid:'#593029',stop:73,ink:'#ff635d',marks:112},
  {name:'장밋빛 파편',start:'#9e787d',mid:'#20151b',stop:55,ink:'#f8d3d7',marks:104},
  {name:'번진 잉크',start:'#0a0709',mid:'#50363c',stop:46,ink:'#c3a5a8',marks:115},
  {name:'흑백 입자',start:'#131313',mid:'#777777',stop:46,ink:'#ffffff',marks:350},
  {name:'수평 노이즈',start:'#08090c',mid:'#525252',stop:47,ink:'#ffffff',marks:290}
];
const PAGE_WHITE='#ffffff';
function pageBackground(edit){
  return /^#[\da-f]{6}$/i.test(edit?.background||'')?edit.background:PAGE_BACKGROUNDS[edit?.transition]?.start||PAGE_WHITE;
}
function transitionTexture(preset,id){
  const {ink,marks}=PAGE_BACKGROUNDS[preset],rand=rngL(id.split('-').at(-1)+':'+preset);
  let art='';
  if(preset===4||preset===5){
    art+=`<filter id="${id}-grain" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${preset===4?'.11 .36':'.68 .94'}" numOctaves="3" seed="${preset}"/><feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 .95 0 0 0 0 .95 5 0 0 0 -2.6"/></filter><rect width="690" height="240" opacity="${preset===4?.44:.67}" filter="url(#${id}-grain)"/>`;
  }
  if(preset<=3){
    art+=`<radialGradient id="${id}-halo"><stop stop-color="${ink}" stop-opacity=".72"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>`;
  }
  for(let i=0;i<marks;i++){
    const x=Math.round(rand()*690),t=rand(),scale=rand(),y=Math.round(240*(preset===2?Math.sqrt(t):t)),dim=(.13+rand()*.73).toFixed(2);
    if(preset===6){
      const dark=rand()<y/240;
      art+=`<rect x="${x}" y="${y}" width="${Math.round(2+scale*scale*39)}" height="${scale>.93?2:1}" fill="${dark?'#111111':ink}" opacity="${dim}"/>`;
    }else if(preset===2||preset===3){
      const r=(1+scale**3*(preset===2?8:12)).toFixed(1);
      if(scale>.94)art+=`<ellipse cx="${x}" cy="${y}" rx="${r*4}" ry="${r*2.3}" fill="url(#${id}-halo)" opacity=".6"/>`;
      art+=`<path d="M0 -1 L${r} -2 L2 ${r}Z" transform="translate(${x} ${y}) rotate(${Math.round(rand()*360)})" fill="${ink}" opacity="${dim}"/>`;
    }else{
      const r=(.55+scale**4*(preset===4?18:preset===5?1.25:2.8)).toFixed(1);
      if(preset===1&&scale>.94)art+=`<ellipse cx="${x}" cy="${y}" rx="${r*6}" ry="${r*3.6}" fill="url(#${id}-halo)"/>`;
      art+=`<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}" opacity="${dim}"/>`;
    }
  }
  return `<mask id="${id}-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="690" height="240"><linearGradient id="${id}-alpha" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".23" stop-color="#fff" stop-opacity=".85"/><stop offset=".63" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><rect width="690" height="240" fill="url(#${id}-alpha)"/></mask><g mask="url(#${id}-fade)">${art}</g>`;
}
// opt: {mid:'#rrggbb'|'none', stop:0~100, img:배경 이미지 id, imgOp:0~1} — 컷마다 전환의 중간색·위치와 배경 이미지를 덮어씀
function transitionSVG(from,to,preset,id,y,height,opt={}){
  const style=PAGE_BACKGROUNDS[preset],midC=opt.mid==='none'?null:(opt.mid||style?.mid),stop=opt.stop??style?.stop??50;
  const mid=midC?`<stop offset="${stop}%" stop-color="${midC}"/>`:'';
  const bgi=opt.img&&IMG.bg[opt.img];
  const fill=!mid&&!style&&from===to?from:`url(#${id})`;
  const gradient=fill===from?'':`<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${from}"/>${mid}<stop offset="1" stop-color="${to}"/></linearGradient>`;
  const pic=bgi?`<image data-bg-image="${esc(opt.img)}" href="${bgi.src}" width="690" height="240" preserveAspectRatio="xMidYMid slice" opacity="${opt.imgOp??1}" mask="url(#${id}-pfade)"/><mask id="${id}-pfade" maskUnits="userSpaceOnUse" x="0" y="0" width="690" height="240"><linearGradient id="${id}-pa" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><rect width="690" height="240" fill="url(#${id}-pa)"/></mask>`:'';
  return `<svg data-page-transition="1" y="${y}" width="${W}" height="${height}" viewBox="0 0 690 240" preserveAspectRatio="none" overflow="hidden">${gradient}<rect width="690" height="240" fill="${fill}"/>${style?transitionTexture(preset,id):''}${pic}</svg>`;
}
function gapMarkup(y,size,base,slot,i){
  return `<g data-page-gap="${i}" data-slot="${slot}" data-gap-size="${size}" data-gap-base="${base}" data-gap-y="${y}" role="slider" tabindex="0" aria-label="${i+1}컷과 ${i+2}컷 사이 간격" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="${MAX_PAGE_GAP}" aria-valuenow="${size}">
    <rect class="gap-area" width="${W}" y="${y}" height="${size}"/>
    <g class="gap-grip" transform="translate(${W/2} ${y+size/2})">
      <rect x="-64" y="-40" width="128" height="80" fill="transparent"/>
      <g class="gap-track">
        <path d="M-78 0H78" stroke="#2d71f7" stroke-width="2" stroke-dasharray="4 4"/>
        <rect x="-52" y="-17" width="104" height="34" rx="17" fill="#fff" stroke="#2d71f7"/>
        <path d="M-42 -3l4 -4 4 4M-42 3l4 4 4 -4" fill="none" stroke="#2d71f7" stroke-width="1.5"/>
        <text y="5" text-anchor="middle" fill="#234eab" font-size="15" font-weight="700">${size} px</text>
      </g>
    </g>
  </g>`;
}
// 패널 배치: 여러 컷을 이어 그릴 때 설정·효과 배경 컷은 좌우 끝까지(테두리 없음), 디테일 인서트는 좁게 번갈아
function panelBox(p,i,multi){const ws=W-60;if(!multi)return{x:30,w:ws,frame:true};
  if(p.shot==='설정'||p.shot==='효과 배경')return{x:0,w:W,frame:false};
  if(p.shot==='디테일'){const w=Math.round(ws*.72);return{x:p.side==='left'?30:30+ws-w,w,frame:true}}
  return{x:30,w:ws,frame:true}}
// 넣은 그림도 컷 비율로 맞추기(기본 켬): 칸 높이는 콘티의 컷 길이, 그림은 칸을 꽉 채우게 잘림. 컷마다 pageEdits.fit('ratio'|'img')로 따로 정할 수 있음
var FIT_RATIO=true;try{FIT_RATIO=localStorage.getItem('rough-fit-ratio')!=='0'}catch(_){}
const fitRatio=edit=>edit?.fit?edit.fit==='ratio':FIT_RATIO;
// 칸보다 그림이 세로로 길면 위쪽을 더 남기고(얼굴이 위에 있는 컷이 많음, 넘치는 부분의 25%만 위에서 자름), 가로로 길면 가운데
function fitImage(im,bx,y,bw,h){if(!im.w||!im.h)return `<image href="${im.src}" x="${bx}" y="${y}" width="${bw}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`;
  const ih=bw*im.h/im.w;if(ih>=h){const top=y-(ih-h)*.25;return `<image href="${im.src}" x="${bx}" y="${top.toFixed(1)}" width="${bw}" height="${ih.toFixed(1)}" preserveAspectRatio="none"/>`}
  const iw=h*im.w/im.h;return `<image href="${im.src}" x="${(bx-(iw-bw)/2).toFixed(1)}" y="${y}" width="${iw.toFixed(1)}" height="${h}" preserveAspectRatio="none"/>`}
function renderSVG(panels,sel=-1,pre='c',nums=true,imgs=null,clean=false,{edits,interactive=false,rough=false,sceneEnd=null}={}){let y=40,o='',gaps='',backgrounds='',defs='',lastEnd=null;const multi=panels.length>1;
  let prev=null,handles='',tightGaps='';
  panels.forEach((p,i)=>{const slot=cutSlot(p,i),edit=RoughGrammar.merge(edits?.[slot],p);const im=imgs&&imgs[i];const B=panelBox(p,i,multi);let bx=B.x,bw=B.w;let h=Math.round(im&&im.w&&!fitRatio(edit)?bw*im.h/im.w:p.h*bw);
    // 편집 화면에서 끌어 바꾼 칸 크기(x·폭·높이)
    if(edit?.frame){bx=edit.frame.x;bw=edit.frame.w;h=edit.frame.h}const on=i===sel;const blank=!!edit?.blank;const u=im||blank?null:underlay(p);
    // 코드로 그린 러프 그림은 쓰지 않음: 등록 이미지 → 원본 컷 레퍼런스(그림 영역만 잘라) → 빈 칸에 샷·앵글 표시
    let art=im?fitImage(im,bx,y,bw,h):'';
    if(u){const c=u.crop&&u.w?u.crop:null;const vb=c?`${(c[0]*u.w).toFixed(0)} ${(c[1]*u.h).toFixed(0)} ${((c[2]-c[0])*u.w).toFixed(0)} ${((c[3]-c[1])*u.h).toFixed(0)}`:null;
      art=c?`<svg x="${bx}" y="${y}" width="${bw}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice"><image href="${u.src}" width="${u.w}" height="${u.h}" opacity="${u.op}"${u.color?'':' filter="url(#gs)"'}/></svg>`:`<image href="${u.src}" x="${bx}" y="${y}" width="${bw}" height="${h}" preserveAspectRatio="xMidYMid slice" opacity="${u.op}"${u.color?'':' filter="url(#gs)"'}/>`}
    else if(!im&&!blank)art=`<text x="${bx+bw/2}" y="${y+h/2+6}" font-size="16" font-weight="600" text-anchor="middle" fill="#b6bac2">${esc(p.shot||'')} · ${esc(p.ang||'')}</text>`;
    // 빈 컷: 그림·테두리 없이 배경 위에 글만(나레이션·대사만 있는 쉼 컷). 편집 화면에서만 점선 자리 표시
    if(blank)art=interactive?`<rect x="${bx+1}" y="${y+1}" width="${bw-2}" height="${h-2}" fill="none" stroke="#9aa3b2" stroke-width="1.5" stroke-dasharray="6 6" data-blank-guide=""/><text x="${bx+bw-10}" y="${y+22}" font-size="13" font-weight="600" text-anchor="end" fill="#9aa3b2" data-blank-guide="">빈 컷</text>`:'';
    // (지금은 자동 칸이 늘 네모라 u.quad가 비어 있음 — 아래 편집 꼭짓점만 칸 모양을 바꿈)
    const box=[[bx,y],[bx+bw,y],[bx+bw,y+h],[bx,y+h]];
    let pts=u&&u.quad&&u.crop?u.quad.map(([qx,qy])=>[bx+(qx-u.crop[0])/(u.crop[2]-u.crop[0])*bw,y+(qy-u.crop[1])/(u.crop[3]-u.crop[1])*h]):null;
    // 편집 화면에서 꼭짓점을 끌어 바꾼 칸 모양(상자 모서리 기준 오프셋)
    if(Array.isArray(edit?.quad)&&edit.quad.length===4)pts=box.map(([cx,cy],k)=>[cx+edit.quad[k][0],cy+edit.quad[k][1]]);
    const fp=pts||(interactive?box:null),poly=fp?fp.map(q=>q.map(v=>v.toFixed(1)).join(',')).join(' '):null;
    const fdata=interactive?` data-frame='${JSON.stringify({x:bx,y,w:bw,h,q:(pts||box).map((q,k)=>[Math.round(q[0]-box[k][0]),Math.round(q[1]-box[k][1])])})}'${prev?` data-prev="${prev[0]}:${prev[1]}"`:''}`:'';
    const c=!clean&&!im&&!blank&&p.who&&charRef(p.who);const stroke=on?`stroke="#2d71f7" stroke-width="6"`:B.frame&&!blank&&!edit?.noBorder?`stroke="#222" stroke-width="3"`:'stroke="none"';
    const bounds={x:bx,y,w:bw,h};
    const base=defaultPageGap(p),size=edit?.gap??base;
    const maskId=`${pre}${i}-art-mask`,mask=RoughImageMaterials.maskSVG(edit?.artMask,maskId,bounds);
    const overlay=clean?{defs:'',art:''}:RoughImageMaterials.overlaysSVG((edit?.overlays||[]).map(v=>v&&v.layer&&!layerOn()?null:v),IMG.overlay,`${pre}${i}`,bounds,size,W);
    defs+=mask+overlay.defs;
    const frameFill=mask||blank?'fill="none" pointer-events="all"':'fill="#fff"';
    o+=`<g data-p="${i}"${interactive?` data-slot-index="${slot}"`: ''}${fdata}>${poly?`<polygon${interactive?' class="page-frame"':''} points="${poly}" ${frameFill} ${stroke}/><clipPath id="${pre}${i}"><polygon points="${poly}"/></clipPath>`:`<rect${interactive?' class="page-frame"':''} x="${bx}" y="${y}" width="${bw}" height="${h}" ${frameFill} ${stroke}/><clipPath id="${pre}${i}"><rect x="${bx}" y="${y}" width="${bw}" height="${h}"/></clipPath>`}<g data-cut-art="" clip-path="url(#${pre}${i})"${mask?` mask="url(#${maskId})"`: ''}><g data-art=""${im?.layerBg!=null&&im?.layerBg!==undefined&&'layerBg' in im?' data-layer-bg=""':''}${zoomTf(edit?.img,bx,y,bw,h)}>${art}</g></g>${overlay.art}`+
      (nums?`<circle cx="${bx+22}" cy="${y+22}" r="16" fill="${on?'#2d71f7':'#222'}"/><text x="${bx+22}" y="${y+28}" font-size="17" font-weight="700" text-anchor="middle" fill="#fff">${i+1}</text>`:'')+
      (c?`<rect x="${bx+12}" y="${y+h-50}" width="${40+p.who.length*24}" height="36" rx="18" fill="#fff" stroke="${c.color}" stroke-width="3"/><circle cx="${bx+32}" cy="${y+h-32}" r="7" fill="${c.color}"/><text x="${bx+46}" y="${y+h-24}" font-size="22" font-weight="700" fill="#222">${esc(p.who)}</text>`:'')+
      (!clean&&edit?.materialLines?`<g clip-path="url(#${pre}${i})" pointer-events="none">${Object.values(edit.materialLines).map(effect=>window.RoughMaterials.lineEffect(effect,{x:bx,y,w:bw,h},rngL((p.key||p.act)+effect.kind))).join('')}</g>`:'')+
      (clean?'':letterSVG(rough?{...p,dialogs:[],said:'',sfx:[]}:p,{x:bx,y,w:bw,h,frame:B.frame,before:prev?.[1]??40},i,edit?.letters,interactive,edit?.materialSounds))+`</g>`;
    if(interactive)handles+=frameHandles(pts||box,slot,i);
    y+=h;
    if(edits){
      const background=pageBackground(edit),next=panels[i+1];
      const end=next?pageBackground(RoughGrammar.merge(edits[cutSlot(next,i+1)],next)):(sceneEnd||PAGE_WHITE);if(!next)lastEnd=end;
      backgrounds+=`<g data-bg-panel="${i}"><rect y="${i?y-h:0}" width="${W}" height="${h+(i?0:40)}" fill="${background}"/>${transitionSVG(background,end,edit?.transition,`${pre}bg-${i}`,y,size,{mid:edit?.transMid,stop:edit?.transStop,img:edit?.bgImage,imgOp:edit?.bgImageOp})}</g>`;
    }
    if(interactive&&i<panels.length-1){
      const gap=gapMarkup(y,size,base,slot,i);
      if(size<20)tightGaps+=gap;else gaps+=gap;
    }
    prev=[slot,size];y+=size;
  });
  if(lastEnd&&lastEnd!==PAGE_WHITE)backgrounds+=`<rect data-scene-end="1" y="${y}" width="${W}" height="24" fill="${lastEnd}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y+24}" viewBox="0 0 ${W} ${y+24}" font-family="${esc(PAGE_FONT)}"><defs><filter id="gs"><feColorMatrix type="saturate" values="0"/></filter>${defs}</defs>${backgrounds}${gaps}${o}${tightGaps}${handles}</svg>`;
}
// 칸 안 그림 확대·이동(피그마 이미지 크롭처럼): 칸 가운데 기준 배율 s, 이동 dx·dy
function zoomTf(z,bx,y,bw,h){if(!z||!(z.s>1))return'';const cx=bx+bw/2,cy=y+h/2;
  return ` transform="translate(${(cx+(z.dx||0)).toFixed(1)} ${(cy+(z.dy||0)).toFixed(1)}) scale(${z.s.toFixed(3)}) translate(${(-cx).toFixed(1)} ${(-cy).toFixed(1)})"`}
// 칸 프레임 손잡이: 네 변(크기) + 네 꼭짓점(모양). 선택한 컷에만 보임
// 손잡이 안내 문구는 마우스를 올릴 때 붙임(컷마다 8개씩 늘 올려 두던 <title> 수백 개를 줄임)
document.addEventListener('pointerover',e=>{const h=e.target.closest?.('[data-fh]');if(!h||h.querySelector('title'))return;const k=h.dataset.fh;
  const t=document.createElementNS('http://www.w3.org/2000/svg','title');t.textContent=k.length===2?'끌어서 컷 확대·축소 · 더블클릭하면 모퉁이를 하나씩(프레임 모양)':(k==='t'||k==='b'?'위아래로 끌어 높이 조절':'좌우로 끌어 폭 조절');h.appendChild(t)});
function frameHandles(pts,slot,i){const E=[['t',0,1],['r',1,2],['b',2,3],['l',3,0]];
  return `<g class="frame-handles" data-fh-for="${slot}" data-p="${i}">`+E.map(([k,a,b])=>{const x=(pts[a][0]+pts[b][0])/2,y=(pts[a][1]+pts[b][1])/2,hz=k==='t'||k==='b';
    return `<rect data-fh="${k}" x="${(x-(hz?22:7)).toFixed(1)}" y="${(y-(hz?7:22)).toFixed(1)}" width="${hz?44:14}" height="${hz?14:44}" rx="7"/>`}).join('')+
    ['tl','tr','br','bl'].map((k,n)=>`<circle data-fh="${k}" cx="${pts[n][0].toFixed(1)}" cy="${pts[n][1].toFixed(1)}" r="10"/>`).join('')+`</g>`}
function render(){state.svg=renderSVG(state.panels,state.sel,'c',true,null,false,{rough:true});$('#preview').innerHTML=state.svg}


// ---------- reference images (캐릭터·장면) ----------
const IMG={char:{},scene:[],cut:{},rough:{},draft:{},sketch:{},lybg:{},lib:{},lore:{},world:null,wlib:{},bg:{},overlay:{}};let target=null,showUnder=true;
const idb=(()=>{let dbp=null;const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open('rough-refs',1);r.onupgradeneeded=()=>r.result.createObjectStore('refs',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
  const tx=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{const t=db.transaction('refs',mode);const st=t.objectStore('refs');const out=fn(st);t.oncomplete=()=>res(out&&out.result);t.onerror=()=>rej(t.error)}));
  return{getDoc:id=>tx('readonly',st=>st.get(id)).catch(()=>null),putDoc:o=>tx('readwrite',st=>st.put(o)).catch(()=>{}),all:()=>tx('readonly',st=>st.getAll()).then(r=>r.filter(x=>x.kind!=='doc')).catch(()=>[]),allDocs:()=>tx('readonly',st=>st.getAll()).then(r=>r.filter(x=>x.kind==='doc')).catch(()=>[]),put:o=>tx('readwrite',st=>st.put(o)).then(r=>{saveOk();return r}).catch(e=>{saveFail(e,'이미지')}),del:id=>tx('readwrite',st=>st.delete(id)).catch(()=>{})}})();
function shrink(file,max=768){return new Promise((res,rej)=>{const url=URL.createObjectURL(file);const im=new Image();im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);res({src:c.toDataURL('image/jpeg',.85),w:c.width,h:c.height,palette:palette(c)})};im.onerror=rej;im.src=url})}
// 팔레트: 48px로 줄여 색을 4비트로 묶고 많이 쓰인 순서, 서로 비슷한 색은 건너뜀
function palette(cv){const c=document.createElement('canvas');c.width=c.height=48;const g=c.getContext('2d');g.drawImage(cv,0,0,48,48);const d=g.getImageData(0,0,48,48).data;const cnt={};
  for(let k=0;k<d.length;k+=4){const key=(d[k]>>4)<<8|(d[k+1]>>4)<<4|(d[k+2]>>4);cnt[key]=(cnt[key]||0)+1}
  const cols=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).map(([k])=>{k=+k;return[((k>>8)&15)*17,((k>>4)&15)*17,(k&15)*17]});const out=[];
  for(const c1 of cols){if(out.every(c2=>Math.abs(c1[0]-c2[0])+Math.abs(c1[1]-c2[1])+Math.abs(c1[2]-c2[2])>90))out.push(c1);if(out.length===5)break}
  return out.map(([r,g2,b])=>'#'+[r,g2,b].map(v=>v.toString(16).padStart(2,'0')).join(''))}
function accent(pal){let best=pal[0]||'#2d71f7',bs=-1;for(const h of pal){const r=parseInt(h.slice(1,3),16),g=parseInt(h.slice(3,5),16),b=parseInt(h.slice(5,7),16);const mx=Math.max(r,g,b),mn=Math.min(r,g,b);const sat=mx?(mx-mn)/mx:0;const v=mx/255;const sc=sat*(v>.2&&v<.95?1:.3);if(sc>bs){bs=sc;best=h}}return best}
// 기본 예시(녹빛자정의 연인 · 공개 허락 받은 작품 컷에서 자름)에 어울리는 기본 사진: 처음 한 번만, 예시 인물·설정이 그대로이고 사진이 비어 있을 때.
// 지우면 다시 넣지 않음(rough-default-imgs). 데이터 URL로 저장해 작업 파일·내보내기에도 그대로 들어감
const DEFAULT_IMGS={char:{'에드가':'defaults/char-edgar.jpg','준':'defaults/char-jun.jpg'},lore:{'저택':'defaults/lore-mansion.jpg'},world:{'녹빛자정':'defaults/world-cover.jpg'}};
async function seedDefaultImages(){try{if(localStorage.getItem('rough-default-imgs'))return;localStorage.setItem('rough-default-imgs','1')}catch(_){return}
  const load=async url=>{const b=await (await fetch(url)).blob();return shrink(new File([b],url.split('/').pop(),{type:b.type||'image/jpeg'}))};let n=0;
  try{for(const [name,url] of Object.entries(DEFAULT_IMGS.char)){if(!CHARS.some(c=>c.name.trim()===name)||IMG.char[name])continue;const im=await load(url);const o={id:'char:'+name,kind:'char',name,...im};IMG.char[name]=o;await idb.put(o);n++}
    for(const e of LORE){const url=DEFAULT_IMGS.lore[e.name];if(!url||IMG.lore[e.id])continue;const im=await load(url);const o={id:'lore:'+e.id,kind:'loreimg',loreId:e.id,...im};IMG.lore[e.id]=o;await idb.put(o);n++}
    const wu=DEFAULT_IMGS.world[WORLD?.name];if(wu&&!IMG.world){const im=await load(wu);const o={id:'world:cover',kind:'worldimg',...im};IMG.world=o;await idb.put(o);n++}}catch(e){console.warn('기본 사진',e)}
  if(n){renderSlots();render();if(VIEW==='webtoon')renderWebtoon()}}
function charRef(name){const c=IMG.char[name];return c?{...c,color:accent(c.palette)}:null}
function sceneFor(p){const a=state.an[p.chunk];const text=a?a.beats.map(b=>b.act).join(' '):'';
  const lp=typeof loreHits==='function'&&loreHits(text).find(e=>e.cat==='place'&&IMG.lore[e.id]);if(lp)return{...IMG.lore[lp.id],id:'lore:'+lp.id,name:lp.name};
  if(!IMG.scene.length)return null;return IMG.scene.find(s=>s.name&&text.includes(s.name))||IMG.scene[p.chunk%IMG.scene.length]}
function underlay(p){if(!showUnder)return null;
  if(p.shot==='클로즈업'){const c=p.who&&IMG.char[p.who];if(c)return{src:c.src,op:.32}}
  if(['설정','전경','전신','중경','효과 배경'].includes(p.shot)){const sc=sceneFor(p);if(sc)return{src:sc.src,op:p.shot==='설정'||p.shot==='전경'?.38:.22}}
  // 직접 넣은 참고 이미지가 없으면 엔진이 고른 구도 레퍼런스를 컬러로 깔기
  // 자동 칸은 늘 네모: 레퍼런스가 사선 칸이어도 꼭짓점은 따라가지 않음(칸 모양은 편집 화면 꼭짓점 끌기로만)
  if(p.ref)return{src:p.ref.src,op:1,color:true,crop:p.ref.art,w:p.ref.w,h:p.ref.h,quad:null};
  return null}
function names(){return [...new Set([...CHARS.map(c=>c.name).filter(Boolean),...RE.parseCuts(CUTS,engineChars()).map(b=>b.who).filter(Boolean)])]}
function slotHTML(kind,key,ref,label,off){return `<div class="slot${off?' off':''}"><div class="drop${ref?' has':''}" tabindex="0" role="button" data-slot="${kind}" data-key="${esc(key)}" aria-label="${esc(label)} 이미지 ${ref?'바꾸기':'첨부'}">${ref?`<img src="${ref.src}" alt=""><button class="x" data-del="${kind}" data-key="${esc(key)}" aria-label="삭제">×</button>`:'+ 이미지'}</div>
  <div class="nm">${kind==='scene'&&ref?`<input value="${esc(ref.name)}" data-rename="${esc(key)}" aria-label="장면 이름">`:esc(label)}</div>${ref?`<div class="pal">${ref.palette.map(c=>`<i style="background:${c}" title="${c}"></i>`).join('')}</div>`:''}</div>`}
function renderBgs(){if(!$('#bgs'))return;$('#bgs').innerHTML=IMG.scene.map(r=>slotHTML('scene',r.id,r,r.name,false)).join('')+slotHTML('scene','__new',null,'배경 추가',false)}
function renderRefSum(){const ns=CHARS.map(c=>c.name.trim()).filter(Boolean);const el=$('#refsum');if(!el)return;
  el.innerHTML=ns.map(n=>`<span class="av" title="${esc(n)}${IMG.char[n]?'':' · 이미지 없음'}" style="${IMG.char[n]?'':`background:${avBg(n)}`}">${IMG.char[n]?`<img src="${IMG.char[n].src}" alt="${esc(n)}">`:esc(n.slice(0,1))}</span>`).join('')+
    `<span>인물 이미지 ${ns.filter(n=>IMG.char[n]).length}/${ns.length} · 배경 ${IMG.scene.length}장</span><button class="btn" data-view="write">씬에서 편집</button>`}
function renderSlotsLite(){renderBgs();renderRefSum();renderCastSum();if(typeof renderWorldSum==='function')renderWorldSum();if(!$('#v-world').hidden)renderWorld();$('#under').hidden=false}
function renderSlots(){renderChars();renderSlotsLite()}
async function attach(file,slot){if(!file||!file.type.startsWith('image/'))return;const im=await shrink(file);
  if(slot.kind==='lore'){const o={id:'lore:'+slot.key,kind:'loreimg',loreId:slot.key,...im};IMG.lore[slot.key]=o;idb.put(o);toast('설정 항목 이미지를 넣었어요');renderSlots();render();return}
  if(slot.kind==='world'){const o={id:'world:cover',kind:'worldimg',...im};IMG.world=o;idb.put(o);toast('세계관 대표 이미지를 넣었어요');renderSlots();render();return}
  if(slot.kind==='char'){const o={id:'char:'+slot.key,kind:'char',name:slot.key,...im};if(file.naiOrig){o.orig=file;o.ow=file.naiOrig.w;o.oh=file.naiOrig.h}IMG.char[slot.key]=o;idb.put(o);toast(`${slot.key} 캐릭터 이미지를 연결했어요`);if(typeof autoLibSoon==='function')autoLibSoon()}
  else{const id=slot.key==='__new'?'scene:'+Date.now():slot.key;const old=IMG.scene.find(r=>r.id===id);const o={id,kind:'scene',name:old?.name||file.name.replace(/\.[^.]+$/,'').slice(0,20)||`장면 ${IMG.scene.length+1}`,...im};
    if(old)Object.assign(old,o);else IMG.scene.push(o);idb.put(o);toast('장면 이미지를 넣었어요')}
  renderSlots();render()}
$('#file').addEventListener('change',e=>{if(target)attach(e.target.files[0],target);e.target.value=''});
const slotsEl=[$('#bgs')].filter(Boolean);
slotsEl.forEach(el=>{
  el.addEventListener('click',e=>{const d=e.target.closest('[data-del]');if(d){e.stopPropagation();if(d.dataset.del==='char'){delete IMG.char[d.dataset.key];idb.del('char:'+d.dataset.key)}else{IMG.scene=IMG.scene.filter(r=>r.id!==d.dataset.key);idb.del(d.dataset.key)}renderSlots();render();return}
    const s=e.target.closest('[data-slot]');if(s){target={kind:s.dataset.slot,key:s.dataset.key};$('#file').click()}});
  el.addEventListener('keydown',e=>{const s=e.target.closest('[data-slot]');if(s&&(e.key==='Enter'||e.key===' ')){e.preventDefault();s.click()}});
  el.addEventListener('focusin',e=>{const s=e.target.closest('[data-slot]');if(s)target={kind:s.dataset.slot,key:s.dataset.key}});
  el.addEventListener('dragover',e=>{const s=e.target.closest('[data-slot]');if(s){e.preventDefault();s.classList.add('over')}});
  el.addEventListener('dragleave',e=>{e.target.closest('[data-slot]')?.classList.remove('over')});
  el.addEventListener('drop',e=>{const s=e.target.closest('[data-slot]');if(!s)return;e.preventDefault();s.classList.remove('over');const files=[...e.dataTransfer.files].filter(f=>f.type.startsWith('image/'));
    if(s.dataset.slot==='scene'&&s.dataset.key==='__new')files.forEach((f,k)=>setTimeout(()=>attach(f,{kind:'scene',key:'__new'}),k*30));else attach(files[0],{kind:s.dataset.slot,key:s.dataset.key})});
  el.addEventListener('change',e=>{const r=e.target.closest('[data-rename]');if(!r)return;const o=IMG.scene.find(x=>x.id===r.dataset.rename);if(o){o.name=r.value.trim()||o.name;idb.put(o);render()}});
});
document.addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));if(!f)return;e.preventDefault();if(target&&target.kind==='dslot'&&typeof drawAttach==='function'){drawAttach(f,target.key);return}if(VIEW==='layout'&&!(target&&(target.kind==='cut'||target.kind==='char'))&&CT_CUR>=0)target={kind:'cut',key:String(CT_CUR)};if(VIEW==='layout'&&!(target&&(target.kind==='cut'||target.kind==='char'))){toast('그림을 넣을 컷의 \'전체 복사\'를 먼저 누르거나 컷을 골라 주세요');return}if(target&&target.kind==='cut'){attachCuts([f],+target.key);return}attach(f,target||{kind:'scene',key:'__new'})});
try{showUnder=localStorage.getItem('rough-under')!=='0'}catch(_){}$('#under').setAttribute('aria-pressed',showUnder);
$('#under').onclick=()=>{showUnder=!showUnder;$('#under').setAttribute('aria-pressed',showUnder);try{localStorage.setItem('rough-under',showUnder?'1':'0')}catch(_){}render()};
idb.all().then(rows=>{for(const r of rows){if(r.kind==='char')IMG.char[r.name]=r;else if(r.kind==='layerbg')IMG.lybg[r.id]=r;else if(r.kind==='rough')IMG.rough[r.id]=r;else if(r.kind==='draft')IMG.draft[r.id]=r;else if(r.kind==='sketch')IMG.sketch[r.id]=r;
  // 예전에 레이어 배경을 한 컷 그림 자리에 넣었던 것은 레이어 배경 자리로 옮김(한 컷 그림과 따로)
  else if(r.kind==='cutimg'&&'layerBg' in r){const o={...r,id:r.id.replace(/^cut:/,'lyb:'),kind:'layerbg'};IMG.lybg[o.id]=o;idb.put(o);idb.del(r.id)}
  else if(r.kind==='cutimg')IMG.cut[r.id]=r;else if(r.kind==='libimg')IMG.lib[r.libId]=r;else if(r.kind==='loreimg')IMG.lore[r.loreId]=r;else if(r.kind==='worldimg')IMG.world=r;else if(r.kind==='wlibimg')IMG.wlib[r.libId]=r;else if(r.kind==='bgimg')IMG.bg[r.id]=r;else if(r.kind==='overlay')IMG.overlay[r.id]=r;else if(r.kind==='scene'||!r.kind)IMG.scene.push(r)}IMG.scene.sort((a,b)=>a.id.localeCompare(b.id));renderSlots();render();if(VIEW==='webtoon')renderWebtoon();seedDefaultImages()});

// ---------- prompt export ----------
const RP=window.RoughPrompt;
function sigOf(o){const t=JSON.stringify(o);let h=0;for(let k=0;k<t.length;k++)h=(h*31+t.charCodeAt(k))|0;return h.toString(36)}
let AIKEY='';
try{AIKEY=localStorage.getItem('rough-ai-key')||sessionStorage.getItem('rough-ai-key')||''}catch(_){}
// API 키 보안 입력창: Claude 키 형식만 받고, 저장 전에 Anthropic에 확인
const SP=window.SitePass,SP_KEY=SP?SP.SENTINEL:'pass:site',isPassKey=k=>k===SP_KEY;
// 중계 서버 모드(pass.js의 PROXY가 있음): Claude·NovelAI 키는 Cloudflare에만. 키 입력 버튼을 숨기고, 쓸 때 출입증이 없으면 사이트 비번만 물음
const SV=!!SP?.on;if(SV){AIKEY=SP_KEY;document.documentElement.classList.add('sv')}
const needKey=()=>!AIKEY||(isPassKey(AIKEY)&&!SP?.valid());
const maskKey=k=>isPassKey(k)?'사이트 비번':k?`${k.slice(0,7)}…${k.slice(-4)}`:'';
function setKey(k,keep){if(SV){if(!k)SP.logout();AIKEY=SP_KEY;renderKey();return}if(!k&&isPassKey(AIKEY))SP?.logout();if(isPassKey(k)){AIKEY=k;renderKey();return}AIKEY=k;try{localStorage.removeItem('rough-ai-key');sessionStorage.removeItem('rough-ai-key');if(k)(keep==='session'?sessionStorage:localStorage).setItem('rough-ai-key',k)}catch(_){}renderKey()}
function renderKey(){const on=!!AIKEY;document.querySelectorAll('.pkey').forEach(e=>e.classList.toggle('ok',on));document.querySelectorAll('[data-keyst]').forEach(e=>{e.textContent=on?maskKey(AIKEY):'API 키 없음';e.classList.toggle('on',on)});document.querySelectorAll('[data-keybtn]').forEach(e=>e.textContent=on?'키 변경':'API 키 입력');$('#keydel').hidden=!on}
let keyThen=null;
// 사이트 비번(중계 서버)이 켜져 있으면 키 창 대신 비번 창부터. '내 API 키 쓰기'를 고르면 키 창
function openKey(then=null,msg=''){if(SV){if(SP.valid()){then?.();return}SP.prompt(msg).then(ok=>{if(!ok)return;AIKEY=SP_KEY;if(typeof passApply==='function')passApply();toast('사이트 비번으로 들어왔어요');then?.()});return}
  if(SP?.on&&!AIKEY&&!SP.valid()){SP.prompt(msg).then(ok=>{if(ok&&passApply()&&AIKEY){toast('사이트 비번으로 들어왔어요');then?.()}else openKeyDlg(then,msg)});return}openKeyDlg(then,msg)}
function openKeyDlg(then=null,msg=''){keyThen=then;const i=$('#kin');i.value='';i.type='password';i.removeAttribute('aria-invalid');document.querySelector('[data-act=keyshow]').textContent='보기';$('#kerr').textContent=msg;$('#keyok').disabled=false;$('#keyok').textContent='확인하고 저장';
  let keep='local';try{if(sessionStorage.getItem('rough-ai-key'))keep='session'}catch(_){}document.querySelector(`#keyform [name=keep][value=${keep}]`).checked=true;$('#keydlg').showModal();setTimeout(()=>i.focus(),30)}
function closeKey(){$('#kin').value='';$('#keydlg').close()}
$('#keydlg').addEventListener('close',()=>{$('#kin').value=''});
$('#keyform').addEventListener('submit',async e=>{e.preventDefault();const i=$('#kin'),k=i.value.trim().replace(/\s+/g,''),err=t=>{$('#kerr').textContent=t;i.setAttribute('aria-invalid','true');i.focus()};
  if(!k)return err('키를 입력해 주세요');
  if(!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k))return err(k.startsWith('sk-ant-admin')?'관리자 키는 쓸 수 없어요. 일반 API 키를 넣어주세요':'Claude API 키 형식이 아니에요 (sk-ant-로 시작)');
  if(k.startsWith('sk-ant-admin'))return err('관리자 키는 쓸 수 없어요. 일반 API 키를 넣어주세요');
  i.removeAttribute('aria-invalid');$('#kerr').textContent='';$('#keyok').disabled=true;$('#keyok').textContent='확인 중…';
  let mod;try{mod=await import('./claude.js');await mod.check(k)}catch(ex){$('#keyok').disabled=false;$('#keyok').textContent='확인하고 저장';return err(mod?mod.explain(ex):'Claude 모듈을 불러오지 못했어요')}
  const keep=document.querySelector('#keyform [name=keep]:checked').value;setKey(k,keep);closeKey();toast(keep==='session'?'키를 연결했어요 (탭을 닫으면 지워져요)':'키를 연결했어요');if(keyThen){const f=keyThen;keyThen=null;f()}});
function cutHead(p,i){return `${i+1}. ${p.who?p.who+' · ':''}${p.shot}·${p.ang}·${p.emo} ${p.i}${p.vng==='P'?' · 하이라이트':''}`}
// 컷 이미지: 씬 id + 컷 순서로 저장, 글이 바뀌면 sig로 표시
const cutId=(sid,i)=>`cut:${sid}:${i}`,lybId=(sid,i)=>`lyb:${sid}:${i}`,roughId=(sid,i)=>`rough:${sid}:${i}`,draftId=(sid,i)=>`draft:${sid}:${i}`,sketchId=(sid,i)=>`sketch:${sid}:${i}`;  // sketch: 그림 작업 탭에 작가가 넣은 스케치(러프 불러오기 그림과 따로, 처음엔 비어 있음)  // draft: 그림 작업 탭의 NovelAI 초안  // rough: 러프 원고에서 잘라 온 그 컷 그림(구도 참고)
// 컷 그림: 요소별 레이어로 뽑기를 켜면 레이어 배경(IMG.lybg), 끄면 한 컷 그림(IMG.cut) — 편집·씬 미리보기·콘티가 모두 이걸 봄
const layerOn=()=>typeof LAYER_MODE!=='undefined'&&!!LAYER_MODE;
function cutImg(si,i,p){const r=(layerOn()?IMG.lybg:IMG.cut)[(layerOn()?lybId:cutId)(SCENES[si].id,i)];if(!r)return null;return{...r,stale:!!(p&&r.sig!==p.key)}}
// 컷 이미지는 패널 번호로, 컷 글·편집값은 컷 순번으로 저장돼 있음.
// 컷을 옮기거나 끼우거나 지우는 작업(mutate)은 {옛 순번: 새 순번(지우면 -1)} 표를 돌려주고,
// 여기서 등록 이미지를 같은 컷의 새 패널 번호로 옮김. 글이 그대로면 '글이 바뀜'도 안 붙음
function panelsOf(si){const out=[];RE.analyzeCuts(SCENES[si].cuts,engineChars()).forEach(a=>{const r=RE.rank(a,PATS,1)[0];if(r)RE.layout(a,r.p).forEach(c=>out.push(c))});return out}
// 한 컷 그림(IMG.cut)과 요소별 레이어 배경(IMG.lybg)을 같은 규칙으로 옮김
function remapCuts(si,mutate){const sc=SCENES[si];
  const before=si===SCUR&&state.panels.length?state.panels:panelsOf(si),recs=[],seen={};
  const STORES=[[IMG.cut,cutId],[IMG.lybg,lybId],[IMG.rough,roughId],[IMG.draft,draftId],[IMG.sketch,sketchId]];
  before.forEach((p,n)=>{const s=cutSlot(p,n),o=(seen[s]=(seen[s]||0)+1)-1;STORES.forEach(([M,idf],k)=>{const r=M[idf(sc.id,n)];if(r)recs.push({r,s,o,k,fresh:r.sig===p.key})})});
  const map=mutate();if(!map||!recs.length)return;
  const after=panelsOf(si),bySlot={};after.forEach((p,n)=>(bySlot[cutSlot(p,n)]??=[]).push(n));
  const moved=[],used=[new Set(),new Set()];let lost=0;
  for(const x of recs){const ns=map[x.s]??x.s;if(ns<0)continue;const l=bySlot[ns]||[];const t=[l[x.o],...l].find(v=>v!=null&&!used[x.k].has(v));
    if(t==null){if(x.k===0)lost++;continue}used[x.k].add(t);moved.push([x.k,{...x.r,id:STORES[x.k][1](sc.id,t),idx:t,sig:x.fresh?after[t].key:x.r.sig}])}
  for(const x of recs){delete STORES[x.k][0][x.r.id];idb.del(x.r.id)}
  for(const [k,o] of moved){STORES[k][0][o.id]=o;idb.put(o)}
  if(lost)toast(`이미지 ${lost}장은 이어 붙일 컷이 없어 뺐어요`,3000)}
const moveMap=(n,f)=>Object.fromEntries([...Array(n).keys()].map(k=>[k,f(k)]));
function cutCount(si,ps){return ps.filter((p,i)=>cutImg(si,i,p)).length}
async function attachCut(file,i){if(!file||!file.type.startsWith('image/'))return;const p=state.panels[+i];if(!p)return;const im=await shrink(file,1380);
  const o={id:cutId(SCENES[SCUR].id,+i),kind:'cutimg',scene:SCENES[SCUR].id,idx:+i,sig:p.key,src:im.src,w:im.w,h:im.h};if(file.naiOrig){o.orig=file;o.ow=file.naiOrig.w;o.oh=file.naiOrig.h;if(file.naiOrig.up)o.up=file.naiOrig.up}IMG.cut[o.id]=o;await idb.put(o)}
// NovelAI로 만든 그림은 원본(PNG, 긴 쪽 ≈1400)을 record.orig에 같이 둠 → 「원본 받기」
const origBtn=(store,key,r)=>r&&r.orig instanceof Blob?`<button type="button" class="link ct-orig" data-origdl="${store}" data-k="${esc(key)}" title="원본 PNG${r.ow?` ${r.ow}×${r.oh}`:''}을 받아요">원본 받기${r.ow?` <small>${r.ow}×${r.oh}${r.up?' · 2배':''}</small>`:''}</button>${r.up?'':naiBusyBtn(`up:${store}:${key}`,'2배 키우기',`data-naiup="${store}" data-k="${esc(key)}" data-naigenkey="up:${esc(store)}:${esc(key)}"`).replace('class="tpill','class="tpill ct-up').replace(/title="[^"]*"/,'title="NovelAI 업스케일로 원본을 가로·세로 2배로 키워요 · Anlas가 들어요 · 화면 그림은 그대로, 원본 받기가 2배 크기로"')}`:'';
// NovelAI 업스케일로 원본을 정확히 2배로: 입력이 1024×1024 픽셀을 넘으면 줄여서 4배로 키운 뒤 2배 크기로 맞춤(NovelAI 업스케일 입력 한도)
const NAI_UP_MAX=1024*1024;
async function naiUp(store,key){const M=store==='char'?IMG.char:store==='draft'?IMG.draft:IMG.cut,r=M[key];if(!r)return;
  const src=r.orig instanceof Blob?r.orig:await (await fetch(r.src)).blob(),im=await createImageBitmap(src),W=im.width,H=im.height,TW=W*2,TH=H*2;
  let iw=W,ih=H,scale=2;if(W*H>NAI_UP_MAX){const k=Math.sqrt(NAI_UP_MAX/(W*H));iw=Math.max(8,Math.floor(W*k/8)*8);ih=Math.max(8,Math.floor(H*k/8)*8);scale=4}
  const c=document.createElement('canvas');c.width=iw;c.height=ih;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,iw,ih);const b64=c.toDataURL('image/png').split(',')[1];
  await naiRun(`up:${store}:${key}`,{upscale:{image:b64,width:iw,height:ih,scale}},async f=>{const big=await createImageBitmap(f);let out=f;
    if(big.width!==TW||big.height!==TH){const d=document.createElement('canvas');d.width=TW;d.height=TH;const h=d.getContext('2d');h.imageSmoothingQuality='high';h.drawImage(big,0,0,TW,TH);out=await new Promise(ok=>d.toBlob(ok,'image/png'))}
    const rec=M[key];if(!rec)return;rec.orig=new File([out],`${key}-x2.png`,{type:'image/png'});rec.ow=TW;rec.oh=TH;rec.up=2;await idb.put(rec);toast(`2배로 키웠어요 · ${TW}×${TH} · 원본 받기로 받아요`,2600);if(typeof renderConti==='function'&&VIEW==='layout')renderConti()})}
function origDownload(store,key){const r=(store==='char'?IMG.char:store==='draft'?IMG.draft:IMG.cut)[key];if(!r||!(r.orig instanceof Blob)){toast('원본이 없어요 · NovelAI로 만든 그림만 원본을 받을 수 있어요');return}
  const u=URL.createObjectURL(r.orig),a=document.createElement('a');a.href=u;a.download=`${(SCENES[SCUR]?.title||'webtoon').replace(/[\\/:*?"<>|]+/g,'').slice(0,30)}-${store==='char'?key+'-시트':(r.idx!=null?`컷${r.idx+1}`:'컷')+(store==='draft'?'-초안':'')}-${r.ow||''}x${r.oh||''}.png`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
document.addEventListener('click',e=>{const u=e.target.closest('[data-naiup]');if(u){e.preventDefault();e.stopPropagation();naiUp(u.dataset.naiup,u.dataset.k);return}const b=e.target.closest('[data-origdl]');if(!b)return;e.preventDefault();e.stopPropagation();origDownload(b.dataset.origdl,b.dataset.k)},true);
async function attachCuts(files,from){files=[...files].filter(f=>f.type.startsWith('image/')).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  // 칸을 지정하면 그 컷부터 차례로 덮어쓰고, 지정하지 않으면 빈 컷만 앞에서부터 채운다
  const slots=from!=null?state.panels.map((_,k)=>k).filter(k=>k>=from):state.panels.map((p,k)=>cutImg(SCUR,k,p)?-1:k).filter(k=>k>=0);
  let n=0;for(const f of files){if(n>=slots.length)break;await attachCut(f,slots[n]);n++}
  rerenderCuts();if(n)toast(`컷 이미지 ${n}장을 등록했어요`);if(files.length>n)setTimeout(()=>toast(`남은 컷보다 이미지가 많아 ${files.length-n}장은 건너뛰었어요`),1600)}


// ---------- data ----------
// 러프 툴 본체 2/6 — 설정집: 인물·캐릭터 보관함·세계관
// 원본 조각: tools/build_app.py가 6개를 순서대로 이어 rough/app.js를 만듦(사이트는 app.js 하나를 실음 — 조각끼리 불러올 때 서로 부르는 곳이 많아 따로 싣지 않음)
// ---------- 인물 설정 ----------
const NOTP=/하늘|거리|배경|풍경|장소|정원|복도|방$|집$|도시|건물|골목|숲|바다|교실/;
let CHARS=[];
const DEFAULT_CHARS=[{name:'에드가',aliases:'',body:'male',look:'저택의 수석 하인. 늘 존댓말을 쓰고 표정 변화가 적다. 감정을 드러내지 않으려 하지만 준 앞에서는 말끝이 흐려진다. 생각할 때 장갑 낀 손끝을 만지는 버릇이 있다. 키가 크고 자세가 곧다.'},{name:'준',aliases:'',body:'female',look:'저택에 들어온 지 얼마 안 된 하녀. 밝고 말이 빠르며 감정이 얼굴에 그대로 드러난다. 실수가 잦지만 금방 털고 일어난다. 에드가를 어려워하면서도 자꾸 말을 건다.'}];
// 기본 인물의 외형 태그(NovelAI) — 처음 열었을 때만 채움
const DEFAULT_TAGS={'에드가':'black hair, short hair, slicked back hair, green eyes, tall, butler, black tailcoat, white bowtie, white gloves','준':'brown hair, long hair, ponytail, brown eyes, maid, maid headdress, black dress, white apron'};
// 예전 기본 문구(외형을 글로 적던 시절)를 손대지 않았으면 새 특징 문구로 바꾸고 태그를 채운다
const OLD_DEFAULT_LOOK={'에드가':['금발 짧은 머리, 초록 눈, 검은 연미복과 흰 장갑을 낀 하인','검은 머리를 넘긴 짧은 머리, 초록 눈, 검은 연미복과 흰 나비넥타이 차림의 하인'],'준':['밤색 머리를 하나로 묶은 하녀, 갈색 눈, 앞치마 차림']};
let FRESH_CHARS=false;
try{const v=localStorage.getItem('rough-chars');FRESH_CHARS=!v;CHARS=v?JSON.parse(v):DEFAULT_CHARS.map(c=>({...c}))}catch(_){FRESH_CHARS=true;CHARS=DEFAULT_CHARS.map(c=>({...c}))}
const OLD_DEFAULT_HIT=[];CHARS.forEach(c=>{if((OLD_DEFAULT_LOOK[c.name]||[]).includes(c.look)){c.look=DEFAULT_CHARS.find(d=>d.name===c.name).look;OLD_DEFAULT_HIT.push(c.name)}});
function saveChars(){try{localStorage.setItem('rough-chars',JSON.stringify(CHARS))}catch(_){}if(typeof autoLibSoon==='function')autoLibSoon()}
function engineChars(){try{syncPropNames()}catch(_){}return CHARS.filter(c=>c.name.trim()).map(c=>({name:c.name.trim(),aliases:String(c.aliases||'').split(/[,·]/).map(x=>x.trim()).filter(Boolean)}))}
// 등장인물 카드 (캐릭터챗 프로필 카드 형태) + 프로필 편집 창
var NAITAGS;try{NAITAGS=JSON.parse(localStorage.getItem('rough-nai-tags')||'{}')}catch(_){NAITAGS={}}
const saveNaiTags=()=>{try{localStorage.setItem('rough-nai-tags',JSON.stringify(NAITAGS))}catch(_){}};
{const fill=n=>{if(DEFAULT_TAGS[n]&&!NAITAGS[n])NAITAGS[n]=DEFAULT_TAGS[n]};if(FRESH_CHARS)CHARS.forEach(c=>fill(c.name));OLD_DEFAULT_HIT.forEach(fill);if(FRESH_CHARS||OLD_DEFAULT_HIT.length){saveNaiTags();saveChars()}}
const hueOf=n=>{let h=0;for(const ch of String(n))h=(h*31+ch.charCodeAt(0))%360;return h};
const avBg=n=>`hsl(${hueOf(n)} 32% 52%)`;
function charTags(c){return (NAITAGS[c.name]??window.RoughNAI.lookTags(c.look).join(', ')).split(',').map(t=>t.trim()).filter(Boolean)}
function charStat(name){const bs=RE.parseCuts(CUTS,engineChars());return{cuts:bs.filter(b=>b.who===name||(b.act||'').includes(name)).length,lines:bs.reduce((a,b)=>a+(b.dialogs||[]).filter(d=>d.who===name).length,0)}}
// 외형 칸 예시: NovelAI 태그 형태(성별에 맞춰)
const tagEx=c=>c.body==='male'?'예: 1boy, black hair, short hair, slicked back hair, green eyes, tall, tailcoat, white bowtie':'예: 1girl, brown hair, long hair, ponytail, brown eyes, maid, apron, white headdress';
function charCard(c,i){const n=c.name.trim(),im=n&&IMG.char[n],st=n?charStat(n):{cuts:0,lines:0};
  return `<article class="cedit" data-ci="${i}" data-old="${esc(n)}">
    <div class="ce-side"><div class="drop ce-img${im?' has':''}" data-cimg tabindex="0" role="button" aria-label="${esc(n||'캐릭터')} 대표 이미지" style="${im?'':`background:${avBg(n||'?')}`}">${im?`<img src="${im.src}" alt=""><button class="x" data-cimgdel aria-label="이미지 지우기">×</button>`:`<span class="ini">${esc((n||'?').slice(0,1))}</span><small>+ 대표 이미지</small>`}</div>
      ${im?`<div class="pal">${im.palette.map(h=>`<i style="background:${h}" title="${h}"></i>`).join('')}</div>`:''}</div>
    <div class="ce-f">
      <div class="ce-top"><input class="ce-name" data-ck="name" value="${esc(c.name)}" maxlength="20" placeholder="이름" aria-label="이름" spellcheck="false"><div class="seg3">${[['female','여자'],['male','남자']].map(([v,l])=>`<button type="button" data-cbody="${v}" aria-pressed="${c.body===v}">${l}</button>`).join('')}</div><span class="cbadge" data-badge></span></div>
      <label class="cf"><span>다른 호칭 <small>쉼표로 구분 · 줄글에서 같은 인물로 찾아요</small></span><input data-ck="aliases" value="${esc(c.aliases||'')}" placeholder="예: 도련님, 에드" spellcheck="false"></label>
      <label class="cf"><span>외형 <small>NovelAI 태그 · 쉼표로 구분 · 비우면 특징 글에서 자동으로 만들어요</small></span><textarea class="ce-tags" data-ck="tags" rows="3" placeholder="${esc(tagEx(c))}" spellcheck="false">${esc(NAITAGS[n]??'')}</textarea></label>
      <label class="cf cf-big"><span>특징 <small data-cnt>${(c.look||'').length}/1000</small></span><textarea data-ck="look" rows="9" maxlength="1000" placeholder="성격, 말투, 버릇, 관계, 태그로 다 못 담는 외형 특징(흉터·분위기·체격) 등을 자유롭게">${esc(c.look||'')}</textarea></label>
      <div class="ce-foot"><span class="cstat">이 씬 ${st.cuts}컷 · 대사 ${st.lines}</span>${n?(INFER_BUSY.has(n)?'<span class="ce-infer busy">외형 추론 중…</span>':`<button type="button" class="link ce-infer" data-act="charinfer" title="구성안·씬 글에서 이 인물이 나오는 대목을 읽고 비어 있는 외형 태그·특징을 채워요">글에서 외형 추론</button>`):''}<span class="grow"></span><button type="button" class="btn" data-act="librevert" hidden>보관함 버전으로</button><button type="button" class="btn" data-act="libsave">보관함에 저장</button><button type="button" class="btn" data-act="chdel">작품에서 빼기</button></div>
    </div></article>`}
function updateCard(i){const el=document.querySelector(`#chars .cedit[data-ci="${i}"]`),c=CHARS[i];if(!el||!c)return;const st=libState(c);
  const bd=el.querySelector('[data-badge]');bd.textContent=st==='same'?'보관함과 같음':st==='diff'?'보관함과 다름':'';bd.className='cbadge'+(st==='diff'?' diff':'');bd.hidden=!st;
  const sv=el.querySelector('[data-act=libsave]');sv.textContent=st?'보관함 갱신':'보관함에 저장';sv.disabled=st==='same';el.querySelector('[data-act=librevert]').hidden=st!=='diff';
  el.querySelector('[data-cnt]').textContent=`${(c.look||'').length}/1000`;el.querySelector('[data-ck=tags]').placeholder=tagEx(c);
  const n=c.name.trim();if(!IMG.char[n]){const d=el.querySelector('[data-cimg]');d.style.background=avBg(n||'?');const ini=d.querySelector('.ini');if(ini)ini.textContent=(n||'?').slice(0,1)}}
function updateCastStat(){const k=CHARS.filter(c=>libState(c)==='same').length,d=CHARS.filter(c=>libState(c)==='diff').length;$('#castst').textContent=`${CHARS.length}명 · 보관함 저장 ${k}${d?` · 보관함과 다름 ${d}`:''}`}
function renderChars(){
  $('#chars').innerHTML=CHARS.map(charCard).join('')+`<button class="ccadd" data-act="addchar">+ 새 캐릭터</button>`;
  CHARS.forEach((_,i)=>updateCard(i));updateCastStat();renderSugg();renderCastSum();if(!$('#v-chars').hidden)renderLib()}
// 설정집에 없는 인물: 말하는 사람 + 글 속 @이름(조사 뗌). 다른 호칭으로 등록된 이름은 같은 인물로 침
const JOSA_RE=/(이|가|은|는|을|를|의|에게|께|와|과|도|만|랑|이랑|한테|에게서|이가|님)$/;
function knownNames(){const s=new Set();engineChars().forEach(c=>{s.add(c.name);c.aliases.forEach(a=>s.add(a))});return s}
function mentionNames(text){return [...String(text||'').matchAll(/@([가-힣A-Za-z0-9_]{1,12})/g)].map(m=>{let n=m[1];const k=knownNames();if(k.has(n))return n;const b=n.replace(JOSA_RE,'');return b&&k.has(b)?b:(b.length>=1?b:n)})}
function unknownNames(texts){const k=knownNames();return [...new Set([...RE.parseCuts(texts,engineChars()).map(b=>b.who),...texts.flatMap(t=>mentionNames(t))])].filter(n=>n&&!k.has(n)&&!NOTP.test(n))}
function renderSugg(){const found=unknownNames(CUTS);
  $('#sugg').innerHTML=found.length?`글에서 찾은 인물 ${found.map(n=>`<button data-sug="${esc(n)}">+ ${esc(n)}</button>`).join('')}`:''}
function renderCastSum(){const el=$('#castsum');if(!el)return;const cs=CHARS.filter(c=>c.name.trim());
  el.innerHTML=cs.length?cs.map(c=>{const n=c.name.trim(),im=IMG.char[n],st=charStat(n);return `<div class="castbox${st.cuts?'':' off'}" title="${esc(c.look||n)}"><span class="av" style="${im?'':`background:${avBg(n)}`}">${im?`<img src="${im.src}" alt="">`:esc(n.slice(0,1))}</span><span class="cb"><b>${esc(n)}</b><small>${st.cuts?`${st.cuts}컷 · 대사 ${st.lines}`:'이 씬에 없음'}</small></span></div>`}).join(''):'<p class="insp-note">아직 인물이 없어요</p>'}
// ---------- 캐릭터 보관함: 작품과 상관없이 이 브라우저에 남는 캐릭터 목록 ----------
// 회차의 인물은 보관함 항목과 c.lib로 연결된다. 이름과 특징·태그·사진 중 하나를 정하면 자동으로 보관함에 들어가고 고치면 따라 갱신(autoLib)
let LIB=[];try{LIB=JSON.parse(localStorage.getItem('rough-lib')||'[]')}catch(_){LIB=[]}
let LIBQ='',LIBG='';
const saveLib=()=>{try{localStorage.setItem('rough-lib',JSON.stringify(LIB))}catch(_){toast('저장 공간이 부족해요')}};
const libOf=c=>c&&c.lib&&LIB.find(x=>x.id===c.lib);
const castTags=c=>(NAITAGS[c.name.trim()]??'').trim();
function libState(c){const L=libOf(c);if(!L)return'';const n=c.name.trim();const imC=IMG.char[n]?.src||'',imL=IMG.lib[L.id]?.src||'';
  return L.name===n&&(L.aliases||'')===(c.aliases||'')&&L.body===c.body&&(L.look||'')===(c.look||'')&&(L.tags||'')===castTags(c)&&imC===imL?'same':'diff'}
function libSave(i,quiet){const c=CHARS[i],n=c.name.trim();if(!n){toast('이름을 먼저 정해 주세요');return}
  let L=libOf(c);if(!L){L={id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)};LIB.unshift(L);c.lib=L.id}
  Object.assign(L,{name:n,aliases:c.aliases||'',body:c.body,look:c.look||'',tags:castTags(c),at:Date.now()});
  const im=IMG.char[n];if(im){const o={...im,id:'lib:'+L.id,kind:'libimg',libId:L.id,name:n};IMG.lib[L.id]=o;idb.put(o)}else if(IMG.lib[L.id]){delete IMG.lib[L.id];idb.del('lib:'+L.id)}
  saveLib();saveChars();if(!quiet)toast(`${n}을(를) 보관함에 저장했어요`);renderChars()}
// 자동 보관: 이름과 특징·태그·사진 중 하나라도 정한 인물은 캐릭터 보관함에 자동으로 넣고, 고치면 보관함도 따라 갱신(회차가 달라도 불러 쓸 수 있게)
//   보관함에 같은 이름이 있으면: 특징이 같으면 그 항목에 연결, 다르면 별도 항목(같은 이름의 다른 인물·다른 회차 버전). 특징이 아직 비었으면 기다림
//   L.eps: 이 인물이 나온 회차 id 목록(보관함 카드에 '1화 · 3화'로)
var AUTOLIB_T=0;function autoLibSoon(){clearTimeout(AUTOLIB_T);AUTOLIB_T=setTimeout(autoLib,500)}
const curEp=()=>window.RoughEpisodes?.cur||null;
function autoLib(){let ch=false,ci=false;const ep=curEp()?.id;
  for(const c of CHARS){const n=c.name.trim();if(!n)continue;const tags=castTags(c),look=(c.look||'').trim(),im=IMG.char[n];if(!look&&!tags&&!im)continue;
    let L=libOf(c);
    if(!L){const same=LIB.find(x=>x.name===n&&x.body===c.body&&(x.look||'').trim()===look);if(same){L=same;c.lib=L.id;ci=true}
      else{L={id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),auto:1};LIB.unshift(L);c.lib=L.id;ci=true}}
    const next={name:n,aliases:c.aliases||'',body:c.body,look:c.look||'',tags};
    if(Object.keys(next).some(k=>(L[k]||'')!==next[k])){Object.assign(L,next,{at:Date.now()});ch=true}
    if(ep&&!(L.eps||[]).includes(ep)){(L.eps||=[]).push(ep);ch=true}
    const li=IMG.lib[L.id];if(im&&li?.src!==im.src){const o={...im,id:'lib:'+L.id,kind:'libimg',libId:L.id,name:n};IMG.lib[L.id]=o;idb.put(o);ch=true}}
  if(ch)saveLib();if(ci)try{localStorage.setItem('rough-chars',JSON.stringify(CHARS))}catch(_){}
  if((ch||ci)&&typeof VIEW!=='undefined'&&VIEW==='chars')renderLib()}
const epTitles=L=>{const list=window.RoughEpisodes?.list||[];return (L.eps||[]).map(id=>list.find(e=>e.id===id)?.title).filter(Boolean)};
function libApply(L,c){const old=c.name.trim();Object.assign(c,{name:L.name,aliases:L.aliases||'',body:L.body,look:L.look||'',lib:L.id});
  if(old&&old!==L.name){delete NAITAGS[old];if(IMG.char[old]){delete IMG.char[old];idb.del('char:'+old)}}
  if(L.tags)NAITAGS[L.name]=L.tags;else delete NAITAGS[L.name];saveNaiTags();
  const im=IMG.lib[L.id];if(im){const o={...im,id:'char:'+L.name,kind:'char',name:L.name};delete o.libId;IMG.char[L.name]=o;idb.put(o)}else if(IMG.char[L.name]){delete IMG.char[L.name];idb.del('char:'+L.name)}}
function libUse(id){const L=LIB.find(x=>x.id===id);if(!L)return;
  if(CHARS.some(c=>c.lib===id)){toast('이미 이 회차에 있어요');return}
  const same=CHARS.findIndex(c=>c.name.trim()===L.name);
  if(same>=0&&!confirm(`이 회차에 이미 '${L.name}'이(가) 있어요. 보관함 버전으로 바꿀까요?`))return;
  const c=same>=0?CHARS[same]:{name:'',aliases:'',body:'female',look:''};if(same<0)CHARS.push(c);libApply(L,c);
  saveChars();compute(false);renderSlots();toast(`${L.name}을(를) 이 회차에 넣었어요`)}
function renderLib(){const el=$('#libgrid');if(!el)return;const q=LIBQ.trim().toLowerCase();
  const list=LIB.filter(L=>(!LIBG||L.body===LIBG)&&(!q||[L.name,L.aliases,L.look,L.tags].join(' ').toLowerCase().includes(q)));
  document.querySelectorAll('#libg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.g===LIBG));
  el.innerHTML=list.length?list.map(L=>{const im=IMG.lib[L.id],inCast=CHARS.some(c=>c.lib===L.id);
    return `<div class="lcard${inCast?' in':''}"><span class="av" style="${im?'':`background:${avBg(L.name)}`}">${im?`<img src="${im.src}" alt="">`:esc(L.name.slice(0,1))}</span>
      <div style="min-width:0"><b>${esc(L.name)}</b><small>${L.body==='male'?'남자':'여자'}${L.aliases?` · ${esc(L.aliases)}`:''}${epTitles(L).length?` · <span class="lep">${esc(epTitles(L).join(' · '))}</span>`:''}</small><div class="ll">${esc(L.look||L.tags||'외형 없음')}</div></div>
      <div class="la"><button class="lx" data-libdel="${L.id}">삭제</button><small>${new Date(L.at).toLocaleDateString('ko-KR')} 저장</small>${inCast?'<span class="status">이 회차에 있음</span>':`<button class="btn dark" data-libuse="${L.id}">이 회차에 넣기</button>`}</div></div>`}).join(''):
    `<p class="empty" style="padding:8px 0">${LIB.length?'검색 결과가 없어요':'아직 보관함이 비어 있어요. 캐릭터에 이름과 특징(또는 태그·사진)을 정하면 자동으로 여기 들어와요.'}</p>`}
function libExport(){if(!LIB.length){toast('보관함이 비어 있어요');return}
  const data={type:'rough-characters',version:1,exported:new Date().toISOString(),characters:LIB.map(L=>({...L,image:IMG.lib[L.id]?{src:IMG.lib[L.id].src,w:IMG.lib[L.id].w,h:IMG.lib[L.id].h,palette:IMG.lib[L.id].palette}:null}))};
  download('rough-characters.json',URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})));toast(`캐릭터 ${LIB.length}명을 파일로 내보냈어요`)}
async function libImport(file){try{const d=JSON.parse(await file.text());if(d.type!=='rough-characters'||!Array.isArray(d.characters))throw new Error('캐릭터 파일이 아니에요');let n=0;
  for(const x of d.characters){if(!x||!x.name)continue;const L={id:String(x.id||('c'+Date.now().toString(36)+n)),name:String(x.name).slice(0,20),aliases:String(x.aliases||''),body:x.body==='male'?'male':'female',look:String(x.look||'').slice(0,1000),tags:String(x.tags||''),at:+x.at||Date.now()};
    const i=LIB.findIndex(y=>y.id===L.id);if(i>=0)LIB[i]=L;else LIB.push(L);
    if(x.image&&typeof x.image.src==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(x.image.src)){const o={id:'lib:'+L.id,kind:'libimg',libId:L.id,name:L.name,src:x.image.src,w:+x.image.w||0,h:+x.image.h||0,palette:Array.isArray(x.image.palette)?x.image.palette.filter(h=>/^#[0-9a-f]{6}$/i.test(h)).slice(0,5):[]};IMG.lib[L.id]=o;idb.put(o)}n++}
  saveLib();renderLib();renderChars();toast(`캐릭터 ${n}명을 가져왔어요`)}catch(e){toast('가져오지 못했어요: '+e.message)}}
$('#libq').addEventListener('input',e=>{LIBQ=e.target.value;renderLib()});
$('#libg').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;LIBG=b.dataset.g;renderLib()});
$('#libgrid').addEventListener('click',e=>{const u=e.target.closest('[data-libuse]');if(u){libUse(u.dataset.libuse);return}
  const d=e.target.closest('[data-libdel]');if(d){const L=LIB.find(x=>x.id===d.dataset.libdel);if(!L||!confirm(`보관함에서 '${L.name}'을(를) 지울까요? 작품에 넣은 인물은 그대로 남아요.`))return;
    LIB=LIB.filter(x=>x.id!==L.id);if(IMG.lib[L.id]){delete IMG.lib[L.id];idb.del('lib:'+L.id)}CHARS.forEach(c=>{if(c.lib===L.id)delete c.lib});saveLib();saveChars();renderChars();toast('보관함에서 지웠어요')}});
$('#libfile').addEventListener('change',e=>{const f=e.target.files[0];if(f)libImport(f);e.target.value=''});
function renameChar(oldN,newN){if(!oldN||oldN===newN)return;
  if(IMG.char[oldN]&&!IMG.char[newN]){const o={...IMG.char[oldN],id:'char:'+newN,name:newN};delete IMG.char[oldN];idb.del('char:'+oldN);IMG.char[newN]=o;idb.put(o)}
  if(NAITAGS[oldN]!=null&&NAITAGS[newN]==null){NAITAGS[newN]=NAITAGS[oldN];delete NAITAGS[oldN];saveNaiTags()}}
// 캐릭터 카드에서 바로 고침: 글자 입력 중에는 카드 전체를 다시 그리지 않고 표시만 갱신
let ctmr;const cardOf=e=>{const el=e.target.closest('.cedit');return el?+el.dataset.ci:-1};
$('#chars').addEventListener('input',e=>{const k=e.target.dataset.ck,i=cardOf(e);if(!k||i<0)return;const c=CHARS[i];
  if(k==='tags'){const v=e.target.value.trim(),n=c.name.trim();if(v)NAITAGS[n]=v;else delete NAITAGS[n];saveNaiTags()}else c[k]=e.target.value;
  saveChars();updateCard(i);updateCastStat();clearTimeout(ctmr);ctmr=setTimeout(()=>{compute(false);renderSugg();renderCastSum();renderSlotsLite()},400)});
$('#chars').addEventListener('change',e=>{if(e.target.dataset.ck!=='name')return;const el=e.target.closest('.cedit'),i=+el.dataset.ci,n=CHARS[i].name.trim();renameChar(el.dataset.old,n);el.dataset.old=n;compute(false);renderSlots()});
$('#chars').addEventListener('focusin',e=>{const i=cardOf(e);if(i>=0&&CHARS[i].name.trim())target={kind:'char',key:CHARS[i].name.trim()}});
$('#chars').addEventListener('click',e=>{const i=cardOf(e);if(i<0)return;const c=CHARS[i],n=c.name.trim();
  const b=e.target.closest('[data-cbody]');if(b){c.body=b.dataset.cbody;saveChars();b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));updateCard(i);updateCastStat();compute(false);return}
  if(e.target.closest('[data-cimgdel]')){e.stopPropagation();if(IMG.char[n]){delete IMG.char[n];idb.del('char:'+n);renderSlots();render()}return}
  if(e.target.closest('[data-cimg]')){if(!n){toast('이름을 먼저 정해 주세요');e.target.closest('.cedit').querySelector('[data-ck=name]').focus();return}target={kind:'char',key:n};$('#file').click();return}
  const a=e.target.closest('[data-act]');if(!a)return;const k=a.dataset.act;
  if(k==='charinfer'){if(n)inferChars([n]);return}
  if(k==='libsave')libSave(i);
  else if(k==='librevert'){const L=libOf(c);if(L){libApply(L,c);saveChars();compute(false);renderSlots();toast('보관함 버전으로 되돌렸어요')}}
  else if(k==='chdel'){if(!confirm(`${n||'이 캐릭터'}을(를) 이 작품에서 뺄까요?${c.lib?' 보관함에는 남아 있어요.':' 보관함에 저장하지 않았다면 다시 불러올 수 없어요.'}`))return;if(IMG.char[n]){delete IMG.char[n];idb.del('char:'+n)}CHARS.splice(i,1);saveChars();compute(false);renderSlots();toast('작품에서 뺐어요')}});
$('#chars').addEventListener('keydown',e=>{if(e.target.matches('[data-cimg]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click()}});
for(const ev of ['dragover','dragleave','drop'])$('#chars').addEventListener(ev,e=>{const d=e.target.closest('[data-cimg]');if(!d)return;e.preventDefault();d.classList.toggle('over',ev==='dragover');
  if(ev==='drop'){const i=cardOf(e),n=i>=0&&CHARS[i].name.trim();const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(!n){toast('이름을 먼저 정해 주세요');return}if(f)attach(f,{kind:'char',key:n})}});
const focusCard=i=>setTimeout(()=>{const el=document.querySelector(`#chars .cedit[data-ci="${i}"]`);if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.querySelector(CHARS[i].name.trim()?'[data-ck=tags]':'[data-ck=name]').focus({preventScroll:true})}},30);
function addCharFromSugg(name){CHARS.push({name,aliases:'',body:CHARS.filter(c=>c.body==='female').length>CHARS.filter(c=>c.body==='male').length?'male':'female',look:''});saveChars();renderSugg();renderCastSum?.();renderParse?.();
  if(AIKEY){toast(`설정집에 「${name}」을 추가했어요 · 구성·씬 글로 외형을 추론하는 중…`,2600);inferChars([name],{fresh:true})}else toast(`설정집에 「${name}」을 추가했어요 · API 키를 넣으면 구성·씬 글로 외형을 채워 드려요`,3000)}
// ---------- 새 인물 외형 추론: 구성안·씬 글에서 그 인물이 나오는 대목을 모아 Claude에게 ----------
// 비어 있는 칸만 채움(작가가 이미 적은 태그·특징은 그대로). fresh면 방금 넣은 인물이라 성별도 추론값으로
const INFER_BUSY=new Set();
function planBrief(){try{const o=JSON.parse(localStorage.getItem('rough-composition-v1')||'null'),w=o?.webtoon;if(!w)return null;
  return{prompt:String(w.form?.prompt||'').slice(0,2000),cards:(w.draft?.cards||[]).map(c=>({n:c.n,title:c.title||'',purpose:c.purpose||'',cuts:(c.cuts||[])}))}}catch(_){return null}}
function mentionsOf(name,plan){const hit=t=>String(t||'').includes(name),out=[];
  SCENES.forEach((sc,si)=>(sc.cuts||[]).forEach((c,k)=>{if(hit(c)){const prev=sc.cuts[k-1],next=sc.cuts[k+1];out.push(`[씬 ${si+1} ${sc.title||''} · ${k+1}컷] ${[prev&&'(앞) '+String(prev).replace(/\n/g,' / '),String(c).replace(/\n/g,' / '),next&&'(뒤) '+String(next).replace(/\n/g,' / ')].filter(Boolean).join(' ‖ ')}`)}}));
  (plan?.cards||[]).forEach(cd=>(cd.cuts||[]).forEach((c,k)=>{if(hit(c))out.push(`[구성 ${cd.n}번 「${cd.title}」 ${k+1}컷] ${String(c).replace(/\n/g,' / ')}`)}));
  return out.slice(0,40).map(s=>s.slice(0,400))}
async function inferChars(names,{fresh=false,hints={}}={}){names=names.filter(n=>n&&!INFER_BUSY.has(n));if(!names.length)return;if(needKey()){openKey(()=>inferChars(names,{fresh}));return}
  names.forEach(n=>INFER_BUSY.add(n));if(VIEW==='chars')renderChars();
  const plan=planBrief(),payload={world:worldBrief(),cast:CHARS.filter(c=>c.name.trim()&&!names.includes(c.name.trim())).map(c=>({name:c.name.trim(),gender:c.body,tags:charTags(c).join(', ')})),
    plan:plan&&{prompt:plan.prompt,cards:plan.cards.map(({n,title,purpose})=>({n,title,purpose}))},chars:names.map(n=>({name:n,mentions:mentionsOf(n,plan),...(hints[n]?{note:hints[n]}:{})}))};
  let mod;try{mod=await import('./claude.js');const r=await mod.inferChars(AIKEY,payload);let k=0;
    for(const x of r.chars){const c=CHARS.find(c=>c.name.trim()===x.name.trim());if(!c)continue;
      if(fresh&&x.body)c.body=x.body;if(!String(c.look||'').trim()&&x.look)c.look=x.look.trim();if(NAITAGS[c.name.trim()]==null&&x.tags){NAITAGS[c.name.trim()]=x.tags.trim();ARTGEN.chars[c.name.trim()]=x.tags.trim()}k++}
    saveChars();saveNaiTags();try{localStorage.setItem('rough-art-gen',JSON.stringify(ARTGEN))}catch(_){}
    toast(k?`${names.join(', ')} 외형을 구성·씬 글로 채웠어요 · 설정집에서 확인해 주세요`:'채울 외형을 찾지 못했어요',2800)}
  catch(err){console.warn(err?.status||err);toast('외형을 추론하지 못했어요 · '+(mod?mod.explain(err):'Claude 모듈을 불러오지 못했어요'),3000);for(const n of names){const c=CHARS.find(c=>c.name.trim()===n);if(c&&!String(c.look||'').trim()&&hints[n]){c.look=hints[n];saveChars()}}if(err?.status===401){setKey('',null);openKey(()=>inferChars(names,{fresh,hints}))}}
  finally{names.forEach(n=>INFER_BUSY.delete(n));if(VIEW==='chars')renderChars();if(VIEW==='layout')renderNai?.()}}
$('#cutlist').addEventListener('click',e=>{const b=e.target.closest('.newchar [data-sug]');if(b){e.preventDefault();addCharFromSugg(b.dataset.sug)}
  const q=e.target.closest('[data-propadd]');if(q){e.preventDefault();ensureProps([CUTS[+q.dataset.propadd]]);renderParse();compute(false)}});
$('#sugg').addEventListener('click',e=>{const b=e.target.closest('[data-sug]');if(!b)return;CHARS.push({name:b.dataset.sug,aliases:'',body:CHARS.filter(c=>c.body==='female').length>CHARS.filter(c=>c.body==='male').length?'male':'female',look:''});saveChars();compute(false);renderSlots();showView('chars');focusCard(CHARS.length-1)});
document.addEventListener('click',e=>{const a=e.target.closest('[data-act]');if(!a||a.closest('#chars .cedit'))return;const k=a.dataset.act;
  if(k==='addchar'){CHARS.push({name:'',aliases:'',body:'female',look:''});saveChars();renderChars();focusCard(CHARS.length-1)}
  else if(k==='libsaveall'){let n=0;CHARS.forEach((c,i)=>{if(c.name.trim()&&libState(c)!=='same'){libSave(i,true);n++}});toast(n?`${n}명을 보관함에 저장했어요`:'모두 보관함과 같아요')}
  else if(k==='libexport')libExport();
  else if(k==='libimport')$('#libfile').click()});

// ---------- 세계관: 개요 + 설정 항목(로어북) + 보관함 ----------
// 캐릭터챗 사이트의 세계관·로어북 구성을 따름: 개요(이름·장르·시대·분위기·한줄 소개·상세 설정)와
// 키워드로 불려 나오는 항목(장소·세력·물건·용어·역사·규칙). 컷 글에 이름이나 키워드가 나오면 그 컷에 적용.
const LORE_CAT={place:['장소','#5b8def'],faction:['세력·조직','#c2410c'],item:['물건','#a16207'],term:['용어·개념','#7c3aed'],history:['역사·사건','#0f766e'],rule:['규칙·체계','#be185d']};
var WORLD,LORE,WLIB;
try{WORLD=JSON.parse(localStorage.getItem('rough-world')||'null')}catch(_){}
if(!WORLD)WORLD={name:'녹빛자정',genre:'로맨스 판타지, 빅토리아풍',era:'19세기 말을 닮은 가상의 왕국',tone:'잔잔하고 서정적, 은근한 긴장',summary:'오래된 저택의 하인들 사이에서 벌어지는 비밀과 연정',detail:'',tags:'victorian, 19th century'};
try{LORE=JSON.parse(localStorage.getItem('rough-lore')||'null')}catch(_){}
if(!Array.isArray(LORE))LORE=[{id:'l1',name:'저택',cat:'place',keys:'복도, 대저택, 저택 안',desc:'왕도 외곽의 오래된 대저택. 긴 복도와 샹들리에, 밤이면 촛불만 켠다.',tags:'mansion, long hallway, candlelight, wooden floor'}];
try{WLIB=JSON.parse(localStorage.getItem('rough-wlib')||'[]')}catch(_){WLIB=[]}
let LORECAT='',WLIBQ='',WLIBC='';
const saveWorld=()=>{try{localStorage.setItem('rough-world',JSON.stringify(WORLD));localStorage.setItem('rough-lore',JSON.stringify(LORE))}catch(_){}};
const saveWlib=()=>{try{localStorage.setItem('rough-wlib',JSON.stringify(WLIB))}catch(_){toast('저장 공간이 부족해요')}};
const loreKeys=e=>[e.name,...String(e.keys||'').split(/[,·]/)].map(x=>x.trim()).filter(x=>x.length>=1);
function loreHits(text){text=String(text||'');return LORE.filter(e=>e.name&&loreKeys(e).some(k=>text.includes(k)))}
function loreTagList(e){return String(e.tags||'').split(',').map(t=>t.trim()).filter(Boolean)}
// #소품 고정: 컷 글의 #이름(형태)를 세계관 '물건' 항목으로 등록하고, 그 뒤로는 설정집 형태·태그·이미지를 모든 컷에 똑같이 씀
//   형태는 처음 적은 것이 고정(설정집에서만 바꿈). 괄호 없는 #이름은 입력칸을 벗어날 때·프롬프트를 만들 때 등록
function syncPropNames(){RE.PROP_NAMES=LORE.filter(e=>e.name).flatMap(loreKeys)}
function propOf(name){const hit=LORE.filter(e=>e.name&&loreKeys(e).includes(name));return hit.find(e=>e.cat==='item')||hit[0]||null}
function ensureProps(texts,{withLookOnly=false,quiet=false}={}){syncPropNames();const added=[],filled=[];
  for(const t of texts)for(const {name,look} of RE.props(t)){if(!name||(withLookOnly&&!look))continue;const e=propOf(name);
    if(!e){const it={id:'l'+Date.now().toString(36)+added.length,name,cat:'item',keys:'',desc:look,tags:'',prop:1};LORE.push(it);added.push(it);syncPropNames()}
    else if(look&&!String(e.desc||'').trim()){e.desc=look;filled.push(e)}}
  if(added.length||filled.length){saveWorld();if(typeof VIEW!=='undefined'&&VIEW==='world')renderWorld();renderWorldSum();
    if(!quiet)toast(`소품 ${[...added,...filled].map(e=>'◆'+e.name).join(' ')}의 형태를 세계관 물건에 고정했어요`,2600)}
  return{added,filled}}
// 컷 하나에 나오는 고정 소품: #표시한 것 + 글에 세계관 물건 '이름'이 낱말로 나온 것(키워드·부분 일치는 안 씀 — '책'이 '책상'에 붙거나 흔한 키워드로 엉뚱한 컷에 소품이 들어가지 않게)
const PROP_JOSA='(?:은|는|이|가|을|를|의|에|도|만|과|와|로|으로|에서|에게|랑|이랑|까지|처럼)?';
function nameHit(text,name){return new RegExp('(^|[^가-힣A-Za-z0-9])'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+PROP_JOSA+'(?![가-힣A-Za-z0-9])').test(text)}
function propsFor(p){const out=[],seen=new Set(),put=e=>{if(!e||seen.has(e.id))return;seen.add(e.id);out.push({name:e.name,look:String(e.desc||'').trim(),tags:loreTagList(e).join(', '),img:!!IMG.lore[e.id],id:e.id})};
  (p.props||[]).forEach(x=>put(propOf(x.name)));const t=[p.act,p.caption].join(' ');LORE.filter(e=>e.cat==='item'&&e.name&&nameHit(t,e.name)).forEach(put);return out}
// 컷에 없는 소품의 태그는 그 컷 프롬프트에서 뺌(Claude가 앞뒤 컷 소품을 옮겨 적어도). 정확히 같은 태그 + 소품의 첫 태그(사물 이름)를 품은 태그
// 소품 첫 태그의 사물 이름 부분: 세 낱말 이상이면 끝 두 낱말(gold pocket watch→pocket watch), 두 낱말이면 끝 낱말(old book→book)
function propHead(t){const w=String(t||'').toLowerCase().trim().split(/\s+/);return w.length>=3?w.slice(-2).join(' '):w.length===2?w[1]:w[0]||''}
function stripForeignProps(L){const items=LORE.filter(e=>e.cat==='item'&&e.name&&loreTagList(e).length);if(!items.length)return L;
  return L.map(x=>{const mine=new Set((x.o.props||[]).map(v=>v.name)),bad=items.filter(e=>!mine.has(e.name));if(!bad.length)return x;
    const exact=new Set(bad.flatMap(e=>loreTagList(e).map(t=>t.toLowerCase()))),heads=bad.map(e=>propHead(loreTagList(e)[0])).filter(h=>h.length>=4);
    const f=t=>String(t||'').split(',').map(v=>v.trim()).filter(v=>v&&!exact.has(v.toLowerCase())&&!heads.some(h=>v.toLowerCase().includes(h))).join(', ');
    return{...x,o:{...x.o,base:f(x.o.base),chars:x.o.chars.map(c=>({...c,prompt:f(c.prompt)})),layerCast:(x.o.layerCast||[]).map(c=>({...c,prompt:f(c.prompt)}))}}})}
// 컷 글에 적은 형태가 설정집과 다르면 알려 줌(설정집 형태가 이김)
function propClash(t){return RE.props(t).map(x=>({...x,e:propOf(x.name)})).filter(x=>x.look&&x.e&&String(x.e.desc||'').trim()&&x.e.desc.trim()!==x.look)}
function worldBrief(){const w=WORLD;return{name:w.name||'',genre:w.genre||'',era:w.era||'',tone:w.tone||'',summary:w.summary||'',detail:(w.detail||'').slice(0,1500),tags:w.tags||''}}
const WF=['name','genre','era','tone','summary','detail','tags'],LF=['name','cat','keys','desc','tags'];
const wlibOf=x=>x&&x.lib&&WLIB.find(y=>y.id===x.lib);
function wState(x,kind){const L=wlibOf(x);if(!L)return'';const F=kind==='world'?WF:LF;const imX=(kind==='world'?IMG.world:IMG.lore[x.id])?.src||'',imL=IMG.wlib[L.id]?.src||'';
  return F.every(f=>(L[f]||'')===(x[f]||''))&&imX===imL?'same':'diff'}
function loreStat(e){const bs=RE.parseCuts(CUTS,engineChars());return bs.filter(b=>loreKeys(e).some(k=>[b.act,b.caption,...(b.dialogs||[]).map(d=>d.text)].join(' ').includes(k))).length}
const imgBox=(im,label,attr,cls='')=>`<div class="drop ce-img${cls}${im?' has':''}" ${attr} tabindex="0" role="button" aria-label="${esc(label)}" style="${im?'':`background:${avBg(label)}`}">${im?`<img src="${im.src}" alt=""><button class="x" data-wimgdel aria-label="이미지 지우기">×</button>`:`<span class="ini">${esc((label||'?').slice(0,1))}</span><small>+ 이미지</small>`}</div>${im?`<div class="pal">${im.palette.map(h=>`<i style="background:${h}" title="${h}"></i>`).join('')}</div>`:''}`;
const libBtns=()=>`<span class="grow"></span><button type="button" class="btn" data-act="wrevert" hidden>보관함 버전으로</button><button type="button" class="btn" data-act="wsave">보관함에 저장</button>`;
function worldRow(){const w=WORLD;
  // 세계관을 뺀 상태(0개): 빈 자리 + 새로 만들기 · 보관함에서 고르기
  if(w.off)return `<div class="wnone"><b>세계관이 없어요</b><span>세계관 없이도 씬·콘티를 만들 수 있어요. 필요하면 새로 만들거나 아래 보관함에서 골라 넣어요.</span><button type="button" class="btn dark" data-act="wnew">+ 새 세계관</button></div>`;
  return `<article class="cedit" data-wk="world"><div class="ce-side">${imgBox(IMG.world,w.name||'세계관','data-wimg="world"',' cover')}</div>
  <div class="ce-f"><div class="ce-top"><input class="ce-name" data-wf="name" value="${esc(w.name||'')}" maxlength="30" placeholder="세계관 이름" aria-label="세계관 이름" spellcheck="false"><span class="cbadge" data-badge hidden></span></div>
    <div class="ce-grid2"><label class="cf"><span>장르 <small>쉼표로 구분</small></span><input data-wf="genre" value="${esc(w.genre||'')}" placeholder="예: 로맨스 판타지, 미스터리"></label>
      <label class="cf"><span>시대·배경</span><input data-wf="era" value="${esc(w.era||'')}" placeholder="예: 19세기 말 가상의 왕국"></label>
      <label class="cf"><span>분위기·톤</span><input data-wf="tone" value="${esc(w.tone||'')}" placeholder="예: 잔잔하고 서정적"></label>
      <label class="cf"><span>한줄 소개 <small data-cnt="summary">${(w.summary||'').length}/80</small></span><input data-wf="summary" maxlength="80" value="${esc(w.summary||'')}" placeholder="이 세계를 한 문장으로"></label></div>
    <label class="cf"><span>상세 설정 <small data-cnt="detail">${(w.detail||'').length}/3000</small></span><textarea data-wf="detail" rows="5" maxlength="3000" placeholder="역사, 사회 구조, 계급, 기술·마법 수준, 금기, 일상 풍경 등">${esc(w.detail||'')}</textarea></label>
    <label class="cf"><span>NovelAI 태그 <small>모든 컷의 기본 프롬프트에 붙어요</small></span><input data-wf="tags" value="${esc(w.tags||'')}" placeholder="victorian, 19th century" spellcheck="false"></label>
    <div class="ce-foot"><span class="cstat">설정 항목 ${LORE.length}개</span>${libBtns()}<button type="button" class="btn" data-act="wdel">작품에서 빼기</button></div></div></article>`}
function loreRow(e,i){const c=LORE_CAT[e.cat]||LORE_CAT.place,n=loreStat(e);return `<article class="cedit" data-li="${i}"><div class="ce-side">${imgBox(IMG.lore[e.id],e.name||c[0],`data-wimg="lore"`)}</div>
  <div class="ce-f"><div class="ce-top"><input class="ce-name" data-lf="name" value="${esc(e.name||'')}" maxlength="30" placeholder="항목 이름" aria-label="항목 이름" spellcheck="false"><select class="ce-sel" data-lf="cat" aria-label="분류">${Object.entries(LORE_CAT).map(([k,v])=>`<option value="${k}"${e.cat===k?' selected':''}>${v[0]}</option>`).join('')}</select><span class="cbadge" data-badge hidden></span></div>
    <label class="cf"><span>키워드 <small>쉼표로 구분 · 이름이나 이 단어가 컷 글에 나오면 적용</small></span><input data-lf="keys" value="${esc(e.keys||'')}" placeholder="예: 복도, 대저택" spellcheck="false"></label>
    <label class="cf"><span>${e.cat==='item'?'형태 <small>(고정) 컷 글에 #'+esc(e.name||'이름')+'으로 쓰면 이 형태·태그·이미지가 모든 컷에 똑같이 들어가요</small> ':'설명 '}<small data-cnt="desc">${(e.desc||'').length}/1000</small></span><textarea data-lf="desc" rows="3" maxlength="1000" placeholder="${e.cat==='item'?'색·재질·모양·크기 예: 금색 회중시계, 뚜껑에 장미 문양, 낡은 은색 체인':'생김새, 역할, 얽힌 사연, 규칙'}">${esc(e.desc||'')}</textarea></label>
    <label class="cf"><span>NovelAI 태그 <small>이 항목이 나오는 컷의 기본 프롬프트에 붙어요</small></span><input data-lf="tags" value="${esc(e.tags||'')}" placeholder="mansion, long hallway" spellcheck="false"></label>
    <div class="ce-foot"><span class="cstat"><i class="catdot" style="background:${c[1]}"></i>${c[0]}${e.prop?' · #소품에서 등록':''} · 이 씬 ${n}컷에 등장</span>${libBtns()}<button type="button" class="btn" data-act="ldel">작품에서 빼기</button></div></div></article>`}
function updateWRow(el){const isW=el.dataset.wk==='world',x=isW?WORLD:LORE[+el.dataset.li];if(!x)return;const st=wState(x,isW?'world':'lore');
  const bd=el.querySelector('[data-badge]');bd.textContent=st==='same'?'보관함과 같음':st==='diff'?'보관함과 다름':'';bd.className='cbadge'+(st==='diff'?' diff':'');bd.hidden=!st;
  const sv=el.querySelector('[data-act=wsave]');sv.textContent=st?'보관함 갱신':'보관함에 저장';sv.disabled=st==='same';el.querySelector('[data-act=wrevert]').hidden=st!=='diff';
  el.querySelectorAll('[data-cnt]').forEach(c=>{const f=c.dataset.cnt;c.textContent=`${(x[f]||'').length}/${f==='summary'?80:f==='detail'?3000:1000}`})}
function renderWorld(){if(!$('#worldov'))return;$('#worldov').innerHTML=worldRow();
  $('#lorecat').innerHTML=[['','전체'],...Object.entries(LORE_CAT).map(([k,v])=>[k,v[0]])].map(([k,l])=>`<button data-lc="${k}" aria-pressed="${LORECAT===k}">${l}${k?` ${LORE.filter(e=>e.cat===k).length}`:` ${LORE.length}`}</button>`).join('');
  const rows=LORE.map((e,i)=>[e,i]).filter(([e])=>!LORECAT||e.cat===LORECAT);
  $('#lore').innerHTML=rows.map(([e,i])=>loreRow(e,i)).join('')+`<button class="ccadd" data-act="loreadd">+ 새 설정 항목${LORECAT?` (${LORE_CAT[LORECAT][0]})`:''}</button>`;
  document.querySelectorAll('#worldov .cedit,#lore .cedit').forEach(updateWRow);
  const k=LORE.filter(e=>wState(e,'lore')==='same').length;$('#lorest').textContent=`항목 ${LORE.length}개 · 보관함 저장 ${k}`;renderWlib();renderWorldSum()}
function renderWorldSum(){const el=$('#worldsum');if(!el)return;if(WORLD.off&&!LORE.length){el.innerHTML='<span class="wl">세계관 없음</span>';return}const w=WORLD,bits=[w.genre,w.era].filter(Boolean).join(' · ');
  el.innerHTML=`<span class="av" style="${IMG.world?'':`background:${avBg(w.name||'?')}`}">${IMG.world?`<img src="${IMG.world.src}" alt="">`:esc((w.name||'?').slice(0,1))}</span><span class="wl" title="${esc([w.name,bits,w.summary].filter(Boolean).join(' · '))}"><b>${esc(w.name||'이름 없음')}</b>${bits?` · ${esc(bits)}`:''} · 설정 ${LORE.length}개${LORE.length?` (${LORE.map(e=>esc(e.name)).join(', ')})`:''}</span><button class="btn" data-view="world">세계관 페이지에서 편집</button>`}
// 보관함: 개요(kind world)와 항목(kind lore)을 함께 보관
function wlibSave(x,kind,quiet){const nm=(x.name||'').trim();if(!nm){toast('이름을 먼저 정해 주세요');return}
  let L=wlibOf(x);if(!L){L={id:'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),kind};WLIB.unshift(L);x.lib=L.id}
  for(const f of kind==='world'?WF:LF)L[f]=x[f]||'';L.kind=kind;L.at=Date.now();
  const im=kind==='world'?IMG.world:IMG.lore[x.id];if(im){const o={...im,id:'wlib:'+L.id,kind:'wlibimg',libId:L.id};delete o.loreId;IMG.wlib[L.id]=o;idb.put(o)}else if(IMG.wlib[L.id]){delete IMG.wlib[L.id];idb.del('wlib:'+L.id)}
  saveWlib();saveWorld();if(!quiet)toast(`${nm}을(를) 보관함에 저장했어요`)}
function wlibApply(L,x,kind){delete x.off;for(const f of kind==='world'?WF:LF)x[f]=L[f]||'';x.lib=L.id;const im=IMG.wlib[L.id];
  if(kind==='world'){if(im){const o={...im,id:'world:cover',kind:'worldimg'};delete o.libId;IMG.world=o;idb.put(o)}else if(IMG.world){IMG.world=null;idb.del('world:cover')}}
  else{if(im){const o={...im,id:'lore:'+x.id,kind:'loreimg',loreId:x.id};delete o.libId;IMG.lore[x.id]=o;idb.put(o)}else if(IMG.lore[x.id]){delete IMG.lore[x.id];idb.del('lore:'+x.id)}}}
function wlibUse(id){const L=WLIB.find(x=>x.id===id);if(!L)return;
  if(L.kind==='world'){if(WORLD.lib===id){toast('이미 이 작품의 세계관이에요');return}if((WORLD.name||WORLD.detail)&&!confirm(`지금 세계관 개요를 '${L.name}'(으)로 바꿀까요? 설정 항목은 그대로예요.`))return;wlibApply(L,WORLD,'world')}
  else{if(LORE.some(e=>e.lib===id)){toast('이미 이 작품에 있어요');return}const e={id:'l'+Date.now().toString(36)};LORE.push(e);wlibApply(L,e,'lore')}
  saveWorld();renderWorld();compute(false);renderSlotsLite();toast(`${L.name}을(를) 작품에 넣었어요`)}
function renderWlib(){const el=$('#wlibgrid');if(!el)return;const q=WLIBQ.trim().toLowerCase();
  $('#wlibc').innerHTML=[['','전체'],['world','세계관'],...Object.entries(LORE_CAT).map(([k,v])=>[k,v[0]])].map(([k,l])=>`<button data-wc="${k}" aria-pressed="${WLIBC===k}">${l}</button>`).join('');
  const list=WLIB.filter(L=>(!WLIBC||(WLIBC==='world'?L.kind==='world':L.kind==='lore'&&L.cat===WLIBC))&&(!q||[L.name,L.keys,L.desc,L.genre,L.summary,L.detail,L.tags].join(' ').toLowerCase().includes(q)));
  el.innerHTML=list.length?list.map(L=>{const im=IMG.wlib[L.id],used=L.kind==='world'?WORLD.lib===L.id:LORE.some(e=>e.lib===L.id),c=L.kind==='world'?['세계관','#334155']:(LORE_CAT[L.cat]||LORE_CAT.place);
    return `<div class="lcard${used?' in':''}"><span class="av sq" style="${im?'':`background:${avBg(L.name)}`}">${im?`<img src="${im.src}" alt="">`:esc((L.name||'?').slice(0,1))}</span>
      <div style="min-width:0"><b>${esc(L.name)}</b><small><i class="catdot" style="background:${c[1]}"></i>${c[0]}${L.kind==='world'&&L.genre?` · ${esc(L.genre)}`:L.keys?` · ${esc(L.keys)}`:''}</small><div class="ll">${esc((L.kind==='world'?L.summary||L.detail:L.desc)||L.tags||'설명 없음')}</div></div>
      <div class="la"><button class="lx" data-wlibdel="${L.id}">삭제</button><small>${new Date(L.at).toLocaleDateString('ko-KR')} 저장</small>${used?'<span class="status">이 작품에서 사용 중</span>':`<button class="btn dark" data-wlibuse="${L.id}">작품에 넣기</button>`}</div></div>`}).join(''):
    `<p class="empty" style="padding:8px 0">${WLIB.length?'검색 결과가 없어요':'아직 비어 있어요. 위 개요나 항목에서 \'보관함에 저장\'을 누르면 여기 쌓여요.'}</p>`}
function wlibExport(){if(!WLIB.length){toast('보관함이 비어 있어요');return}
  const data={type:'rough-world',version:1,exported:new Date().toISOString(),items:WLIB.map(L=>({...L,image:IMG.wlib[L.id]?{src:IMG.wlib[L.id].src,w:IMG.wlib[L.id].w,h:IMG.wlib[L.id].h,palette:IMG.wlib[L.id].palette}:null}))};
  download('rough-world.json',URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})));toast(`세계관 보관함 ${WLIB.length}개를 파일로 내보냈어요`)}
async function wlibImport(file){try{const d=JSON.parse(await file.text());if(d.type!=='rough-world'||!Array.isArray(d.items))throw new Error('세계관 파일이 아니에요');let n=0;
  for(const x of d.items){if(!x||!x.name)continue;const kind=x.kind==='world'?'world':'lore';const L={id:String(x.id||('w'+Date.now().toString(36)+n)),kind,at:+x.at||Date.now()};
    for(const f of kind==='world'?WF:LF)L[f]=String(x[f]||'').slice(0,f==='detail'?3000:1000);if(kind==='lore'&&!LORE_CAT[L.cat])L.cat='place';
    const i=WLIB.findIndex(y=>y.id===L.id);if(i>=0)WLIB[i]=L;else WLIB.push(L);
    if(x.image&&typeof x.image.src==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(x.image.src)){const o={id:'wlib:'+L.id,kind:'wlibimg',libId:L.id,src:x.image.src,w:+x.image.w||0,h:+x.image.h||0,palette:Array.isArray(x.image.palette)?x.image.palette.filter(h=>/^#[0-9a-f]{6}$/i.test(h)).slice(0,5):[]};IMG.wlib[L.id]=o;idb.put(o)}n++}
  saveWlib();renderWorld();toast(`${n}개를 가져왔어요`)}catch(e){toast('가져오지 못했어요: '+e.message)}}
// 바로 고치기 이벤트
{const root=$('#v-world');let wt;
  const rowOf=e=>e.target.closest('#worldov .cedit,#lore .cedit');
  const itemOf=el=>el.dataset.wk==='world'?[WORLD,'world']:[LORE[+el.dataset.li],'lore'];
  root.addEventListener('input',e=>{const el=rowOf(e);if(!el)return;const f=e.target.dataset.wf||e.target.dataset.lf;if(!f)return;const [x]=itemOf(el);x[f]=e.target.value;saveWorld();updateWRow(el);
    clearTimeout(wt);wt=setTimeout(()=>{compute(false);renderWorldSum()},400)});
  root.addEventListener('change',e=>{const el=rowOf(e);if(!el)return;if(e.target.dataset.lf==='cat'||e.target.dataset.lf==='name'||e.target.dataset.lf==='keys')renderWorld()});
  root.addEventListener('focusin',e=>{const el=rowOf(e);if(!el)return;target=el.dataset.wk==='world'?{kind:'world',key:'cover'}:{kind:'lore',key:LORE[+el.dataset.li].id}});
  root.addEventListener('click',e=>{const lc=e.target.closest('[data-lc]');if(lc){LORECAT=lc.dataset.lc;renderWorld();return}
    const wc=e.target.closest('[data-wc]');if(wc){WLIBC=wc.dataset.wc;renderWlib();return}
    const u=e.target.closest('[data-wlibuse]');if(u){wlibUse(u.dataset.wlibuse);return}
    const dl=e.target.closest('[data-wlibdel]');if(dl){const L=WLIB.find(x=>x.id===dl.dataset.wlibdel);if(!L||!confirm(`보관함에서 '${L.name}'을(를) 지울까요? 작품에 넣은 내용은 그대로 남아요.`))return;
      WLIB=WLIB.filter(x=>x.id!==L.id);if(IMG.wlib[L.id]){delete IMG.wlib[L.id];idb.del('wlib:'+L.id)}if(WORLD.lib===L.id)delete WORLD.lib;LORE.forEach(x=>{if(x.lib===L.id)delete x.lib});saveWlib();saveWorld();renderWorld();toast('보관함에서 지웠어요');return}
    const a=e.target.closest('[data-act]'),k=a&&a.dataset.act;
    if(k==='wnew'){WORLD={name:'',genre:'',era:'',tone:'',summary:'',detail:'',tags:''};saveWorld();renderWorld();setTimeout(()=>document.querySelector('#worldov [data-wf=name]')?.focus(),30);return}
    if(k==='wdel'){if(!confirm(`세계관 「${WORLD.name||'이름 없음'}」을(를) 이 작품에서 뺄까요?${WORLD.lib?' 보관함에는 남아 있어요.':' 보관함에 저장하지 않았다면 다시 불러올 수 없어요.'} 설정 항목은 그대로예요.`))return;
      if(IMG.world){IMG.world=null;idb.del('world:cover')}WORLD={off:true};saveWorld();renderWorld();render?.();compute(false);toast('세계관을 작품에서 뺐어요');return}
    if(k==='loreadd'){const it={id:'l'+Date.now().toString(36),name:'',cat:LORECAT||'place',keys:'',desc:'',tags:''};LORE.push(it);saveWorld();renderWorld();setTimeout(()=>{const r=document.querySelector(`#lore .cedit[data-li="${LORE.length-1}"]`);if(r){r.scrollIntoView({behavior:'smooth',block:'center'});r.querySelector('[data-lf=name]').focus({preventScroll:true})}},30);return}
    if(k==='wlibsaveall'){let n=0;if((WORLD.name||'').trim()&&wState(WORLD,'world')!=='same'){wlibSave(WORLD,'world',true);n++}LORE.forEach(x=>{if((x.name||'').trim()&&wState(x,'lore')!=='same'){wlibSave(x,'lore',true);n++}});renderWorld();toast(n?`${n}개를 보관함에 저장했어요`:'모두 보관함과 같아요');return}
    if(k==='wlibexport'){wlibExport();return}if(k==='wlibimport'){$('#wlibfile').click();return}
    const el=rowOf(e);if(!el)return;const [x,kind]=itemOf(el);
    if(e.target.closest('[data-wimgdel]')){e.stopPropagation();if(kind==='world'){if(IMG.world){IMG.world=null;idb.del('world:cover')}}else if(IMG.lore[x.id]){delete IMG.lore[x.id];idb.del('lore:'+x.id)}renderWorld();render();return}
    if(e.target.closest('[data-wimg]')){target=kind==='world'?{kind:'world',key:'cover'}:{kind:'lore',key:x.id};$('#file').click();return}
    if(k==='wsave'){wlibSave(x,kind);renderWorld()}
    else if(k==='wrevert'){const L=wlibOf(x);if(L){wlibApply(L,x,kind);saveWorld();renderWorld();compute(false);toast('보관함 버전으로 되돌렸어요')}}
    else if(k==='ldel'){if(!confirm(`${x.name||'이 항목'}을(를) 이 작품에서 뺄까요?${x.lib?' 보관함에는 남아 있어요.':''}`))return;if(IMG.lore[x.id]){delete IMG.lore[x.id];idb.del('lore:'+x.id)}LORE.splice(+el.dataset.li,1);saveWorld();renderWorld();compute(false);toast('작품에서 뺐어요')}});
  root.addEventListener('keydown',e=>{if(e.target.matches('[data-wimg]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.target.click()}});
  for(const ev of ['dragover','dragleave','drop'])root.addEventListener(ev,e=>{const d=e.target.closest('[data-wimg]');if(!d)return;e.preventDefault();d.classList.toggle('over',ev==='dragover');
    if(ev==='drop'){const el=rowOf(e);const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(!f||!el)return;attach(f,el.dataset.wk==='world'?{kind:'world',key:'cover'}:{kind:'lore',key:LORE[+el.dataset.li].id})}});
  $('#wlibq').addEventListener('input',e=>{WLIBQ=e.target.value;renderWlib()});
  $('#wlibfile').addEventListener('change',e=>{const f=e.target.files[0];if(f)wlibImport(f);e.target.value=''});}

// ---------- 설정집 빈 칸 채우기 ----------
// 채워진 캐릭터·세계관·설정 항목 + 구성안 + 씬 글을 근거로 Claude가 빈 칸만 제안 → 고른 것만 넣음(채워진 칸은 건드리지 않음)
let FILL_BUSY=false;
function fillPayload(){const plan=planBrief();
  const scenes=SCENES.map(sc=>({title:sc.title||'',cuts:(sc.cuts||[]).filter(c=>String(c).trim()).map(c=>String(c).slice(0,300))}));
  let budget=14000;for(const sc of scenes){sc.cuts=sc.cuts.filter(c=>(budget-=c.length)>0)}
  return{chars:CHARS.filter(c=>c.name.trim()).map(c=>({name:c.name.trim(),gender:c.body,aliases:c.aliases||'',tags:NAITAGS[c.name.trim()]??'',look:c.look||''})),
    world:WORLD.off?null:Object.fromEntries(WF.map(f=>[f,WORLD[f]||''])),
    lore:LORE.map(e=>({name:e.name||'',category:LORE_CAT[e.cat]?.[0]||e.cat||'',keys:e.keys||'',desc:e.desc||'',tags:e.tags||''})).filter(e=>e.name),
    plan:plan&&{prompt:plan.prompt,cards:plan.cards.map(({n,title,purpose})=>({n,title,purpose}))},scenes}}
const FILL_LABEL={aliases:'다른 호칭',tags:'외형 태그',look:'특징',name:'이름',genre:'장르',era:'시대',tone:'분위기',summary:'요약',detail:'자세한 설정',keys:'키워드',desc:'설명'};
async function fillSetbook(){if(FILL_BUSY)return;if(needKey()){openKey(fillSetbook);return}
  const empty=fillPayload();const holes=empty.chars.some(c=>!c.tags||!c.look)||(empty.world&&WF.some(f=>!empty.world[f]))||empty.lore.some(e=>!e.keys||!e.desc||!e.tags);
  if(!holes){toast('비어 있는 칸이 없어요');return}
  FILL_BUSY=true;fillBtns();let mod;
  try{mod=await import('./claude.js');const r=await mod.fillSetbook(AIKEY,empty,{onStatus:t=>fillBtns(t)});const rows=[];
    for(const x of r.chars||[]){const c=CHARS.find(c=>c.name.trim()===String(x.name).trim());if(!c)continue;const n=c.name.trim();
      if(!String(c.aliases||'').trim()&&x.aliases?.trim())rows.push({who:n,f:'aliases',v:x.aliases.trim(),put:v=>{c.aliases=v}});
      if(NAITAGS[n]==null&&x.tags?.trim())rows.push({who:n,f:'tags',v:x.tags.trim(),put:v=>{NAITAGS[n]=v;ARTGEN.chars[n]=v}});
      if(!String(c.look||'').trim()&&x.look?.trim())rows.push({who:n,f:'look',v:x.look.trim(),put:v=>{c.look=v}})}
    if(r.world&&!WORLD.off)for(const f of WF){const v=String(r.world[f]||'').trim();if(v&&!String(WORLD[f]||'').trim())rows.push({who:'세계관',f,v,put:v=>{WORLD[f]=v}})}
    for(const x of r.lore||[]){const e=LORE.find(e=>(e.name||'').trim()===String(x.name).trim());if(!e)continue;
      for(const f of ['keys','desc','tags']){const v=String(x[f]||'').trim();if(v&&!String(e[f]||'').trim())rows.push({who:'설정 · '+e.name,f,v,put:v=>{e[f]=v}})}}
    if(!rows.length){toast('채울 값을 찾지 못했어요');return}fillDialog(rows)}
  catch(err){console.warn(err?.status||err);toast('빈 칸을 채우지 못했어요 · '+(mod?mod.explain(err):'Claude 모듈을 불러오지 못했어요'),3000);if(err?.status===401){setKey('',null);openKey(fillSetbook)}}
  finally{FILL_BUSY=false;fillBtns()}}
function fillBtns(t){document.querySelectorAll('[data-act="sbfill"]').forEach(b=>{b.disabled=FILL_BUSY;b.textContent=FILL_BUSY?(t&&/쓰는 중/.test(t)?t.replace('Claude가 ',''):'채우는 중…'):'빈 칸 채우기'})}
function fillDialog(rows){let d=$('#filldlg');if(!d){d=document.createElement('dialog');d.id='filldlg';d.className='keydlg artdlg filldlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>설정집 빈 칸 채우기</h3><p>채워진 설정과 구성·씬 글을 근거로 비어 있던 칸만 제안했어요. 고친 뒤 체크한 것만 넣어요.</p>
  <div class="artcmp">${rows.map((x,n)=>`<label class="artrow fillrow"><input type="checkbox" data-n="${n}" checked><b>${esc(x.who)} · ${FILL_LABEL[x.f]||x.f}</b><textarea data-fv="${n}" rows="${x.v.length>80?3:1}" spellcheck="false">${esc(x.v)}</textarea></label>`).join('')}</div>
  <div class="btnrow"><button class="btn" data-r="no">취소</button><button class="btn dark" data-r="go">넣기</button></div>`;
  d.onclick=e=>{if(e.target.closest('textarea'))return;const k=e.target.closest('[data-r]')?.dataset.r;if(!k)return;
    if(k==='go'){let n=0;d.querySelectorAll('input[data-n]:checked').forEach(i=>{const x=rows[+i.dataset.n],v=d.querySelector(`[data-fv="${i.dataset.n}"]`).value.trim();if(v){x.put(v);n++}});
      saveChars();saveNaiTags();saveWorld();try{localStorage.setItem('rough-art-gen',JSON.stringify(ARTGEN))}catch(_){}
      if(VIEW==='chars')renderChars();if(VIEW==='world')renderWorld();try{compute(false)}catch(_){}toast(n?`설정집 빈 칸 ${n}개를 채웠어요`:'넣은 것이 없어요')}
    d.close()};d.showModal()}
document.addEventListener('click',e=>{if(e.target.closest('[data-act="sbfill"]'))fillSetbook()});
// 러프 툴 본체 3/6 — 씬: @ 자동완성·씬 목록·컷 입력·해석 줄·효과음 추천
// 원본 조각: tools/build_app.py가 6개를 순서대로 이어 rough/app.js를 만듦(사이트는 app.js 하나를 실음 — 조각끼리 불러올 때 서로 부르는 곳이 많아 따로 싣지 않음)
// ---------- @ 자동완성 ----------
const mbox=document.createElement('div');mbox.className='menu';mbox.id='mbox';mbox.setAttribute('role','listbox');mbox.hidden=true;document.body.appendChild(mbox);
let mSel=0,mList=[],mStart=-1;
function caretXY(ta,pos){const cs=getComputedStyle(ta),d=document.createElement('div');
  for(const k of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','paddingTop','paddingLeft','paddingRight','borderTopWidth','borderLeftWidth','boxSizing'])d.style[k]=cs[k];
  Object.assign(d.style,{position:'absolute',visibility:'hidden',whiteSpace:'pre-wrap',wordWrap:'break-word',width:ta.clientWidth+'px',left:'-9999px',top:'0'});
  d.textContent=ta.value.slice(0,pos);const sp=document.createElement('span');sp.textContent='​';d.appendChild(sp);document.body.appendChild(d);
  const r=ta.getBoundingClientRect(),x=r.left+sp.offsetLeft,y=r.top+sp.offsetTop-ta.scrollTop+parseFloat(cs.lineHeight||20);d.remove();return [x,y]}
let TA=null;
function mentionQuery(){const ta=TA;if(!ta)return null;if(ta.selectionStart!==ta.selectionEnd)return null;const pos=ta.selectionStart;const m=ta.value.slice(0,pos).match(/(^|[^가-힣A-Za-z0-9_])@([가-힣A-Za-z0-9_]*)$/);return m?{q:m[2],start:pos-m[2].length-1,pos}:null}
function showMbox(){const mq=mentionQuery();const cs=CHARS.filter(c=>c.name.trim());
  mList=mq?cs.filter(c=>{const n=c.name.trim();if(n===mq.q)return false;return n.startsWith(mq.q)||String(c.aliases||'').split(/[,·]/).some(a=>a.trim()&&a.trim().startsWith(mq.q)&&mq.q)}).map(c=>c.name.trim()):[];if(!mList.length){mbox.hidden=true;return}
  mStart=mq.start;mSel=Math.min(mSel,mList.length-1);
  mbox.innerHTML=mList.map((n,i)=>{const c=CHARS.find(c=>c.name.trim()===n)||{},im=IMG.char[n];return `<button role="option" data-mi="${i}" aria-checked="${i===mSel}" class="mopt"><i class="av" style="${im?'':`background:${avBg(n)}`}">${im?`<img src="${im.src}" alt="">`:esc(n.slice(0,1))}</i><span><b>@${esc(n)}</b><small>${esc([c.body==='male'?'남자':'여자',c.aliases?`다른 호칭 ${c.aliases}`:'',(c.look||'').slice(0,24)].filter(Boolean).join(' · '))}</small></span></button>`}).join('');
  mbox.hidden=false;const [x,y]=caretXY(TA,mq.pos);mbox.style.left=Math.min(innerWidth-mbox.offsetWidth-8,x+scrollX)+'px';mbox.style.top=(y+scrollY+4)+'px'}
function pickMention(i){const ta=TA;const name=mList[i];if(!name)return;const pos=ta.selectionStart;
  ta.value=ta.value.slice(0,mStart)+'@'+name+ta.value.slice(pos);const c=mStart+name.length+1;ta.setSelectionRange(c,c);ta.focus();mbox.hidden=true;ta.dispatchEvent(new Event('input',{bubbles:true}))}
// 컷 칸 (컷별 입력)
// 초기 예시: 연출 DB 742묶음에서 가장 많이 쓰인 두 연출 — Delayed Reveal(123묶음, HN-05-G07 79%)과
// Reaction Framing(110묶음, GM-02-G02 71%)이 엔진 1순위로 잡히고, 레퍼런스가 말풍선 적은 원본 컷으로 나오는 두 씬(2026-11-22 기준)
const DEFAULT_SCENES=[{"title": "창밖의 장미", "cuts": ["밤, 하녀 방. 창문을 두드리는 소리.\n-똑똑-\n[그날 밤]", "이 시간에 누구지? @준 고개를 갸우뚱한다.", "@준 촛불을 들고 창가로 다가간다.", "@준 천천히 커튼을 걷는다.", "창밖에 서 있는 @에드가. 장미 한 송이를 들고 있다.\n@에드가 \"떠나기 전에 꼭 할 말이 있었어.\"", "@준 귀가 빨개져 시선을 피한다.\n[두근]"]}, {"title": "마차 소리", "cuts": ["새벽, 안개 낀 저택 앞마당. 마차가 서 있다.\n[다음 날 새벽]", "하녀1 \"에드가 님, 정말 가시는 거예요?\"", "@에드가 대답 없이 가방을 싣는다.", "@준 계단 위에서 그 모습을 내려다본다.", "@준 화들짝 놀라 계단을 뛰어 내려간다.\n@준 \"에드가!\"", "@에드가 천천히 돌아본다.\n-덜컹-"]}];
const DEFAULT_CUTS=DEFAULT_SCENES[0].cuts;
// 작품 = 씬 목록. 씬 = {id,title,cuts,pageEdits}
let SCENES,SCUR=0;
let LS_SCENES_MISSING=false;try{const raw=localStorage.getItem('rough-scenes');LS_SCENES_MISSING=!raw;SCENES=JSON.parse(raw||'null')}catch(_){}
if(!Array.isArray(SCENES)||!SCENES.length){let old=null;try{old=JSON.parse(localStorage.getItem('rough-cuts')||'null')}catch(_){}
  SCENES=old?[{id:'s'+Date.now(),title:'씬 1',cuts:old,pageEdits:[]}]:DEFAULT_SCENES.map((d,k)=>({id:'s'+Date.now()+k,title:d.title,cuts:d.cuts.slice(),pageEdits:[]}));try{localStorage.setItem('rough-scenes',JSON.stringify(SCENES))}catch(_){}}
SCENES.forEach(sc=>{if(!Array.isArray(sc.pageEdits))sc.pageEdits=[]});
try{SCUR=Math.min(SCENES.length-1,Math.max(0,+localStorage.getItem('rough-scene-cur')||0))}catch(_){}
let CUTS=SCENES[SCUR].cuts;
// 저장은 모아서: 편집 한 번마다 원고 전체를 문자열로 바꿔 쓰던 것을 0.4초 동안 모아 한 번만(끌기·입력 중 버벅임 줄임)
// 원고는 IndexedDB(큰 저장소)에도 같이 씀. 브라우저 기본 저장 공간(5MB 안팎)이 차면 기본 저장 칸을 비우고 IndexedDB만 씀 → 다음에 열 때 거기서 불러옴
let SAVE_T=0,SAVE_DIRTY=false,LS_FULL_TOLD=false;
function saveScenes(){SP_FRESH=null;SCENES[SCUR].cuts=CUTS;SAVE_DIRTY=true;clearTimeout(SAVE_T);SAVE_T=setTimeout(flushScenes,400);return true}
function docEp(){try{return (JSON.parse(localStorage.getItem('rough-episodes')||'null')||{}).cur||''}catch(_){return ''}}
function flushScenes(){clearTimeout(SAVE_T);SAVE_T=0;if(!SAVE_DIRTY||window.ROUGH_NOSAVE)return true;SAVE_DIRTY=false;const json=JSON.stringify(SCENES),at=Date.now();
  idb.putDoc({id:'doc:rough-scenes',kind:'doc',ep:docEp(),at,cur:SCUR,json});
  try{localStorage.setItem('rough-scenes',json);localStorage.setItem('rough-scene-cur',SCUR);saveOk();if(typeof autoSnapshot==='function')autoSnapshot();return true}
  catch(e){if(/quota/i.test(e?.name+e?.message)){try{localStorage.removeItem('rough-scenes');localStorage.setItem('rough-scene-cur',SCUR)}catch(_){}
      if(!LS_FULL_TOLD){LS_FULL_TOLD=true;toast('브라우저 기본 저장 공간이 가득 차서 원고를 큰 저장소(IndexedDB)에 저장해요',3200)}if(typeof autoSnapshot==='function')autoSnapshot();return true}
    saveFail(e,'원고');return false}}
addEventListener('pagehide',flushScenes);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushScenes()});
// 기본 저장 칸에 원고가 없고 IndexedDB에 같은 회차 원고가 있으면 그것으로(가득 차서 옮겨 둔 경우)
if(LS_SCENES_MISSING)idb.getDoc('doc:rough-scenes').then(d=>{if(!d||!d.json||(d.ep||'')!==docEp())return;let arr;try{arr=JSON.parse(d.json)}catch(_){return}if(!Array.isArray(arr)||!arr.length)return;
  arr.forEach(sc=>{if(!Array.isArray(sc.pageEdits))sc.pageEdits=[]});SCENES.splice(0,SCENES.length,...arr);SCUR=Math.min(arr.length-1,Math.max(0,d.cur||0));CUTS=SCENES[SCUR].cuts;SP_CACHE?.clear?.();
  try{switchScene(SCUR);if(typeof VIEW!=='undefined'&&VIEW==='webtoon')renderWebtoon()}catch(e){console.warn(e)}toast('큰 저장소(IndexedDB)에서 원고를 불러왔어요')});
// 저장 실패: '저장됨' 대신 실패를 계속 보여 주고, 처음 한 번 알림. 다음 저장이 성공하면 풀림
let SAVE_FAIL=null;
function saveFail(e,what){const first=!SAVE_FAIL;SAVE_FAIL={at:Date.now(),what};saveFailLabel();
  if(first)toast(`${what}를 저장하지 못했어요. 브라우저 저장 공간이 꽉 찼거나 막혀 있어요. 지금 편집 중인 내용은 이 탭을 닫으면 사라질 수 있어요.`,6000)}
function saveOk(){if(!SAVE_FAIL)return;SAVE_FAIL=null;document.querySelectorAll('.edsave').forEach(el=>el.classList.remove('fail'));if(typeof scSaveLabel==='function')scSaveLabel();if(typeof edSaveLabel==='function')edSaveLabel();toast('다시 저장됐어요')}
function saveFailLabel(){document.querySelectorAll('.edsave').forEach(el=>{el.textContent=`저장 안 됨 · ${SAVE_FAIL.what}`;el.title='브라우저 저장 공간이 부족하거나 막혀 있어요';el.classList.add('fail','on')})}
function cutEdits(){const edits=SCENES[SCUR].pageEdits;edits.length=CUTS.length;return edits}
function saveCuts(){saveScenes();renderSceneList()}
function sceneLabel(sc,i){return `씬 ${i+1} · ${sc.title||'제목 없는 씬'}`}
function renderSceneList(){
  const canDelete=SCENES.length>1;
  $('#scenelist').innerHTML=SCENES.map((sc,i)=>`<li><button data-scene="${i}" aria-current="${i===SCUR}"><span class="sn">${i+1}</span><span style="min-width:0"><span class="st">${esc(sc.title||'제목 없는 씬')}</span><br><small>${sc.cuts.filter(c=>c.trim()).length}컷</small></span></button>${canDelete?`<button class="scene-delete" type="button" data-scene-delete="${i}" aria-label="${esc(sceneLabel(sc,i))} 삭제" title="씬 삭제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>`:''}</li>`).join('');
  $('#scount').textContent=`${SCENES.length}개`;
  document.querySelectorAll('[data-scbar]').forEach(el=>el.innerHTML=`<button class="ib" data-scmove="-1" aria-label="이전 씬"${SCUR?'':' disabled'}>‹</button><select data-scsel aria-label="씬 고르기">${SCENES.map((sc,i)=>`<option value="${i}"${i===SCUR?' selected':''}>${esc(sceneLabel(sc,i))}</option>`).join('')}</select><button class="ib" data-scmove="1" aria-label="다음 씬"${SCUR<SCENES.length-1?'':' disabled'}>›</button><span>${SCENES[SCUR].cuts.filter(c=>c.trim()).length}컷</span>`);
}
function switchScene(i){if(i<0||i>=SCENES.length)return;saveScenes();if(i!==SCUR&&typeof ctClearCopied==='function')ctClearCopied();SCUR=i;CUTS=SCENES[i].cuts;saveScenes();
  $('#sctitle').value=SCENES[i].title||'';renderCuts();renderSceneList();state.sel=-1;compute(true);renderSlots();renderSugg();
}
function deleteScene(index){
  const scene=SCENES[index];
  if(SCENES.length<=1||!scene)return;
  if(!confirm(`${sceneLabel(scene,index)}을(를) 삭제할까요?`))return;
  saveScenes();
  const active=SCENES[SCUR];
  SCENES.splice(index,1);
  const remainingIndex=SCENES.indexOf(active);
  SCUR=remainingIndex>=0?remainingIndex:Math.min(index,SCENES.length-1);
  CUTS=SCENES[SCUR].cuts;
  switchScene(SCUR);
  document.querySelector(`#scenelist [data-scene="${SCUR}"]`)?.focus({preventScroll:true});
  toast('씬을 삭제했어요');
}
function grow(t){t.style.height='auto';t.style.height=(t.scrollHeight+2)+'px';const h=t.previousElementSibling;
  if(h?.classList.contains('cuthl')&&!h._m&&t.offsetWidth){const cs=getComputedStyle(t);for(const k of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','wordSpacing','wordBreak','lineBreak','textIndent','tabSize','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','fontKerning','textRendering'])h.style[k]=cs[k];h.style.borderStyle='solid';h.style.borderColor='transparent';h.style.boxSizing=cs.boxSizing;h._m=1}}
function renderCuts(){if(!CUTS.length)CUTS=[''];
  const firstEmpty=CUTS.findIndex(c=>!String(c).trim());
  $('#cutlist').innerHTML=CUTS.map((c,i)=>`<li data-i="${i}"><span class="cn" title="끌어서 순서 바꾸기">${i+1}</span><div class="cutbox"><div class="cuthl" aria-hidden="true">${cutHL(c)}</div><textarea class="cutin" rows="1" spellcheck="false" aria-label="${i+1}번 컷" placeholder="${(i===firstEmpty?'@준 창가로 다가간다. {클로즈업}&#10;@준 &quot;누구세요?&quot;':'')}">${esc(c)}</textarea></div><span class="tools"><button data-cut="up" aria-label="위로" title="위로">↑</button><button data-cut="down" aria-label="아래로" title="아래로">↓</button><button data-cut="del" aria-label="삭제" title="삭제">×</button></span><div class="cutparse" data-parse></div></li>`).join('');
  document.querySelectorAll('.cutin').forEach(grow);renderParse()}
// 글 위 강조: 문법을 입력칸 글자 뒤에 바로 칠함(배경만 칠해 글자 위치는 입력칸 그대로). 대사 줄·나레이션 줄은 줄 전체, 효과음·연출·@인물은 그 부분만
const HL_TOK=/(\{[^{}\n]*\})|((?:^|(?<=\s))(-{1,3})[^\s-][^-\n]{0,10}?\3(?=\s|$|[.,!?]))|(@[^\s"“”.,!?{}()]+)|((?<![가-힣A-Za-z0-9_&#])#[가-힣A-Za-z_][가-힣A-Za-z0-9_]{0,19}(?:\([^()\n]{1,160}\))?)/g;
const HL_DLG=/^(?:@[^\s"“]+\s*)?["“].*["”]\s*[.!?…]*$/,HL_MIX=/["“][^"”]+["”]/;
const dirBad=t=>!!t.trim()&&RoughGrammar.derive({dir:RE.readDirs([t])}).unknown.length>0;
// {…} 안을 항목별로: 못 읽은 항목만 빨갛게
const dirHL=tok=>`<i class="h-dir">{${tok.slice(1,-1).split(/([,，·\/])/).map((x,k)=>k%2?esc(x):dirBad(x)?`<i class="bad">${esc(x)}</i>`:esc(x)).join('')}}</i>`;
function cutHL(text){return String(text??'').split('\n').map(line=>{const bare=line.replace(/\{[^{}\n]*\}/g,'').replace(/(^|\s)-{1,3}[^\s-][^-\n]{0,10}?-{1,3}(?=\s|$|[.,!?])/g,'$1').trim();
    const kind=!bare?'':HL_DLG.test(bare)?'dlg':/^\[.*\]$/.test(bare)?'cap':HL_MIX.test(bare)?'mix':'act';
    let o='',last=0;line.replace(HL_TOK,(m,d,sfx,_dash,at,pr,off)=>{o+=esc(line.slice(last,off));last=off+m.length;
      o+=d?dirHL(d):sfx?`<i class="h-sfx">${esc(m)}</i>`:pr?`<i class="h-prop">${esc(m)}</i>`:`<i class="h-who">${esc(m)}</i>`;return m});
    o+=esc(line.slice(last));return `<div class="hl-${kind||'empty'}">${o||'<br>'}</div>`}).join('')}
function syncHL(t){const h=t.previousElementSibling;if(h?.classList.contains('cuthl'))h.innerHTML=cutHL(t.value)}
// 대사와 줄글 나누기: 한 줄에 묘사와 "대사"가 섞여 있으면 입력칸을 벗어날 때 대사를 @인물 "대사" 줄로 떼어 냄
function splitMixed(text){let n=0;const out=String(text||'').split('\n').flatMap(line=>{const dirs=line.match(/\{[^{}\n]*\}/g)||[],bare=line.replace(/\{[^{}\n]*\}/g,'').trim();
    if(!HL_MIX.test(bare)||HL_DLG.test(bare)||/^\[.*\]$/.test(bare))return[line];
    const who=(bare.match(/@([^\s"“”.,!?{}()]+)/)||[])[1]||'',qs=[...bare.matchAll(/["“]([^"”]+)["”]/g)].map(m=>m[1].trim()).filter(Boolean);
    let prose=bare.replace(/["“][^"”]*["”]\s*(하고|라고|하며|라며|며)?/g,' ').replace(/\s+/g,' ').trim();
    if(new RegExp('^@'+who.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[.,]?$').test(prose))prose='';n++;
    return[...(prose||dirs.length?[[prose,...dirs].filter(Boolean).join(' ')]:[]),...qs.map(q=>`${who?'@'+who+' ':''}"${q}"`)]});
  return{text:out.join('\n'),n}}
// 컷 아래 해석 줄: 글에 칠해지지 않는 것만(읽은 주인공 · 말풍선 자동 모양 · 세계관 항목)
function renderParse(){const bs=RE.parseCuts(CUTS,engineChars());const by={};bs.forEach(b=>{const m=/^#(\d+):/.exec(b.key||'');if(m)by[+m[1]]=b});let nd=0,nc=0,ns=0;
  document.querySelectorAll('#cutlist li').forEach(li=>{const i=+li.dataset.i,b=by[i],el=li.querySelector('[data-parse]');if(!el)return;if(!b||!CUTS[i].trim()){el.innerHTML='';return}
    const av=n=>{const im=IMG.char[n];return `<i class="av" style="${im?'':`background:${avBg(n)}`}">${im?`<img src="${im.src}" alt="">`:esc(n.slice(0,1))}</i>`};const out=[];

    nd+=(b.dialogs||[]).filter(d=>d.text).length;nc+=(b.captions||[]).length;ns+=(b.sfx||[]).length;
    {const D=b.dir||{},g=RoughGrammar.derive(b);
      const st=g.edit?.letters&&Object.entries(g.edit.letters).filter(([key,v])=>v.style&&/^dialog/.test(key)).map(([,v])=>balloonPreset(v.style)?.[1].split(' · ')[0]).filter(Boolean);
}
    if(typeof loreHits==='function'){const pr=new Set((b.props||[]).map(x=>propOf(x.name)?.id).filter(Boolean));
      loreHits(RE.stripProps(CUTS[i])).forEach(e=>out.push(`<span${pr.has(e.id)?' class="propfix" title="#소품: 모든 컷에서 이 형태로 고정'+(e.desc?' — '+esc(e.desc):' · 형태는 세계관에서 적어 주세요')+'"':''}>◆ ${esc(e.name)}${pr.has(e.id)?'<small>고정</small>':''}</span>`));
      const nw=(b.props||[]).filter(x=>!propOf(x.name));if(nw.length)out.push(`<span class="newchar"><small>새 소품</small>${nw.map(x=>`<button type="button" data-propadd="${i}" title="세계관 물건에 「${esc(x.name)}」 고정${x.look?' — '+esc(x.look):''}">+ ◆${esc(x.name)}</button>`).join('')}</span>`);
      propClash(CUTS[i]).forEach(x=>out.push(`<span class="propclash" title="설정집 형태로 고정돼요. 바꾸려면 세계관 페이지에서 고쳐 주세요">◆ ${esc(x.name)}: 적은 형태와 설정집이 달라요 — 설정집 「${esc(x.e.desc.slice(0,40))}」</span>`))}
    {const un=unknownNames([CUTS[i]]);if(un.length)out.push(`<span class="newchar"><small>설정집에 없음</small>${un.map(n=>`<button type="button" data-sug="${esc(n)}" title="설정집 캐릭터에 「${esc(n)}」 추가">+ ${esc(n)}</button>`).join('')}</span>`)}
    // 쓰는 중 알림: 그/그녀를 누구로 읽었는지 · 동작은 있는데 누가 하는지 모름 · 한 컷에 동작 2개(앞 동작은 그림에서 빠짐 → 컷 나누기)
    const NR=window.RoughNAI;if(NR&&NR.readAction&&(b.actText||'').trim()){const t=b.actText.trim(),names=engineChars().map(c=>c.name).filter(Boolean),ra=NR.readAction(t,names,b.who||'');
      if(b.whoGuess)out.push(`<span class="readhint" title="'그·그녀'를 앞 컷에 나온 인물로 읽었어요 · 다른 사람이면 @이름으로 적어 주세요"><small>그·그녀</small>→ ${esc(b.who)}</span>`);
      else if(!b.who&&names.length&&NR.poseTags(t).length&&!ra.crowd.length)out.push(`<span class="readhint warn" title="동작은 읽었는데 누가 하는지 몰라요 · @이름으로 적으면 그 인물 프롬프트에 들어가요"><small>누가?</small>@이름을 붙여 주세요</span>`);
      const sq=ra.dropped.find(d=>d.why==='seq'&&d.last&&/고$/.test(d.word));
      if(sq)out.push(`<span class="readhint"><small>동작 2개</small>「${esc(sq.word)}」 앞 동작은 그림에서 빠져요 <button type="button" data-cutsplit="${i}" data-w="${esc(sq.word)}" title="「${esc(sq.word)}」 뒤에서 컷을 둘로 나눠요 · Ctrl+Z로 되돌리기">컷 나누기</button></span>`)}
    // 효과음 추천: 효과음이 없는 컷에만, 눌러서 바로 넣기(sfx-rec.js)
    if(window.RoughSfxRec&&!(b.sfx||[]).length){const emo=(state.panels||[]).find(p=>String(p.key||'').startsWith('#'+i+':'))?.emo;
      const rs=RoughSfxRec.recommend(CUTS[i],emo,3);if(rs.length)out.push(`<span class="sfxrec"><small>효과음</small>${rs.map(r=>`<button type="button" data-sfxadd="${esc(r.word)}" data-i="${i}" title="${esc(r.why)} 때문에 추천 · ${esc(r.cat)}">+ ${esc(r.word)}</button>`).join('')}</span>`)}
    el.innerHTML=out.join('')});
  const m=$('#scmeta2');if(m)m.textContent=`대사 ${nd} · 식자 ${nc} · 효과음 ${ns}`}
const cutChanged=()=>{saveCuts();scSaved();clearTimeout(tmr);tmr=setTimeout(()=>{ensureProps(CUTS,{withLookOnly:true});compute(true);renderSlots();renderSugg();renderParse()},350)};
let scSavedAt=0;function scSaved(){scSavedAt=Date.now();scSaveLabel()}
function scSaveLabel(){const el=$('#scsave');if(!el)return;if(SAVE_FAIL){saveFailLabel();return}if(!scSavedAt)return;const s=Math.round((Date.now()-scSavedAt)/1000);el.textContent=s<5?'저장됨 · 방금':s<60?`저장됨 · ${s}초 전`:`저장됨 · ${Math.round(s/60)}분 전`;el.classList.add('on')}
setInterval(scSaveLabel,5000);
$('#cutlist').addEventListener('input',e=>{const t=e.target.closest('.cutin');if(!t)return;CUTS[+t.closest('li').dataset.i]=t.value;grow(t);syncHL(t);cutChanged();mSel=0;showMbox()});
$('#cutlist').addEventListener('focusin',e=>{const t=e.target.closest('.cutin');if(t)TA=t});
$('#cutlist').addEventListener('focusout',e=>{const t=e.target.closest('.cutin');if(!t)return;if(ensureProps([t.value]).added.length)renderParse();const r=splitMixed(t.value);if(!r.n||r.text===t.value)return;
  if(typeof edRecord==='function'){edRecord();edLast=0}  // 나누기 전 글을 따로 한 단계로
  t.value=r.text;CUTS[+t.closest('li').dataset.i]=t.value;grow(t);syncHL(t);cutChanged();toast(`대사를 따로 줄로 나눴어요 (${r.n}줄) · 묘사와 대사는 줄을 나눠 써요 · Ctrl+Z로 되돌리기`,2400)});
$('#cutlist').addEventListener('click',e=>{const b=e.target.closest('[data-cut]');if(e.target.closest('.cutin'))showMbox();if(!b)return;cutAct(+b.closest('li').dataset.i,b.dataset.cut)});
// 컷 위·아래·지우기(버튼과 Ctrl+Shift+↑/↓ 공용, 포스타입 블록 이동과 같은 키)
function cutAct(i,k){
  const edits=cutEdits();
  const n=CUTS.length,j=k==='up'?i-1:i+1;if(k!=='del'&&(j<0||j>=n))return;
  remapCuts(SCUR,()=>{if(k==='del'){CUTS.splice(i,1);edits.splice(i,1);return moveMap(n,x=>x===i?-1:x>i?x-1:x)}
    [CUTS[i],CUTS[j]]=[CUTS[j],CUTS[i]];[edits[i],edits[j]]=[edits[j],edits[i]];return moveMap(n,x=>x===i?j:x===j?i:x)});
  renderCuts();cutChanged();return k==='del'?null:j}
$('#cutlist').addEventListener('keydown',e=>{const t=e.target.closest('.cutin');if(!t||!(e.ctrlKey||e.metaKey)||!e.shiftKey||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;
  e.preventDefault();const pos=t.selectionStart,j=cutAct(+t.closest('li').dataset.i,e.key==='ArrowUp'?'up':'down');if(j==null)return;
  const nt=document.querySelector(`#cutlist li[data-i="${j}"] .cutin`);if(nt){nt.focus();try{nt.setSelectionRange(pos,pos)}catch(_){}}});
// Ctrl+S: 자동 저장이지만 손버릇대로 눌러도 "저장됨"을 보여 줌
document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey||e.key.toLowerCase()!=='s')return;e.preventDefault();
  try{saveScenes()}catch(_){}const el=VIEW==='webtoon'?$('#edsave'):$('#scsave');if(el){el.textContent='저장됨 · 방금';el.classList.add('on')}toast('저장했어요 · 따로 누르지 않아도 자동으로 저장돼요',1600)});
$('#cutlist').addEventListener('keydown',e=>{const t=e.target.closest('.cutin');if(!t)return;
  if(!mbox.hidden){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mSel=(mSel+(e.key==='ArrowDown'?1:-1)+mList.length)%mList.length;showMbox()}
    else if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();pickMention(mSel)}else if(e.key==='Escape'){mbox.hidden=true}return}
  if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();const i=+t.closest('li').dataset.i,n=CUTS.length;remapCuts(SCUR,()=>{cutEdits().splice(i+1,0,null);CUTS.splice(i+1,0,'');return moveMap(n,x=>x>i?x+1:x)});renderCuts();cutChanged();document.querySelectorAll('.cutin')[i+1]?.focus()}});
$('#cutlist').addEventListener('focusout',()=>setTimeout(()=>{mbox.hidden=true},150));
document.addEventListener('click',e=>{const a=e.target.closest('[data-act]')?.dataset.act;if(!a)return;
  if(a==='addcut'){CUTS.push('');renderCuts();saveCuts();const l=document.querySelectorAll('.cutin');l[l.length-1]?.focus()}
  if(a==='prose'){$('#prosein').value='';$('#pdlg2').showModal()}
  if(a==='prosecancel')$('#pdlg2').close();
  if(a==='prosego'){const c=RE.proseToCuts($('#prosein').value,engineChars()).filter(x=>x.trim());if(c.length){CUTS=c;SCENES[SCUR].pageEdits=[];renderCuts();cutChanged();toast(`${c.length}컷으로 나눴어요`)}$('#pdlg2').close()}});
// 넣기 도구막대: 마지막으로 쓰던 컷 칸의 커서 자리에 형식을 넣음
// 효과음 넣기: 그 컷 글 끝 새 줄에 -단어-
function addSfx(i,w){const ta=document.querySelector(`#cutlist li[data-i="${i}"] .cutin`);if(!ta)return;ta.value=ta.value.replace(/\s*$/,'')+`\n-${w}-`;ta.dispatchEvent(new Event('input',{bubbles:true}));toast(`효과음 「${w}」을 넣었어요`)}
$('#cutlist').addEventListener('mousedown',e=>{if(e.target.closest('[data-sfxadd]'))e.preventDefault()});
$('#cutlist').addEventListener('click',e=>{const b=e.target.closest('[data-sfxadd]');if(!b)return;addSfx(+b.dataset.i,b.dataset.sfxadd)});
// 컷 나누기(쓰는 중 알림): 「…고」 뒤에서 둘로 — 앞 컷은 '…다.'로 끝내고, 뒤 컷은 같은 인물(@이름)로 시작, 그 뒤 줄(대사 등)은 뒤 컷으로
function splitCutAt(i,w){const lines=String(CUTS[i]||'').split('\n'),k=lines.findIndex(l=>l.includes(w+' '));if(k<0)return;
  const L=lines[k],at=L.indexOf(w+' '),head=L.slice(0,at)+w.replace(/고$/,'다.'),rest=L.slice(at+w.length+1).trim(),who=(head.match(/@[^\s"“.,!?{}()]+/)||[''])[0].replace(/(이|가|은|는|도)$/,'');
  const a=[...lines.slice(0,k),head].join('\n'),b2=[(who&&!/^@/.test(rest)?who+' ':'')+rest,...lines.slice(k+1)].join('\n');
  if(typeof edRecord==='function'){edRecord();edLast=0}
  const n=CUTS.length;remapCuts(SCUR,()=>{cutEdits().splice(i+1,0,null);CUTS[i]=a;CUTS.splice(i+1,0,b2);return moveMap(n,x=>x>i?x+1:x)});renderCuts();cutChanged();toast('컷을 둘로 나눴어요 · Ctrl+Z로 되돌리기',2000)}
$('#cutlist').addEventListener('mousedown',e=>{if(e.target.closest('[data-cutsplit]'))e.preventDefault()});
$('#cutlist').addEventListener('click',e=>{const b=e.target.closest('[data-cutsplit]');if(b)splitCutAt(+b.dataset.cutsplit,b.dataset.w)});
// 효과음 고르기 창: 이 컷 추천 + 분류별 전체(615개) + 빈 효과음
function sfxPicker(btn,ta){let pop=$('#sfxpick');if(!pop){pop=document.createElement('div');pop.id='sfxpick';pop.className='sfxpick';document.body.appendChild(pop);
    document.addEventListener('mousedown',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!e.target.closest('[data-ins="sfx"]'))pop.hidden=true});
    pop.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});
    pop.addEventListener('input',e=>{if(e.target.id==='sfxq'){const q=e.target.value.trim();pop.querySelectorAll('.sp-cat').forEach(c=>{let n=0;c.querySelectorAll('[data-sfxw]').forEach(b=>{const ok=!q||b.dataset.sfxw.includes(q)||c.dataset.cat.includes(q);b.hidden=!ok;n+=ok});c.hidden=!n})}});
    pop.addEventListener('click',e=>{const b=e.target.closest('[data-sfxw],[data-sfxblank]');if(!b)return;const t=pop._ta;if(!t)return;
      if(b.dataset.sfxblank!=null){const a=t.selectionStart;t.value=t.value.slice(0,a)+' --'+t.value.slice(a);t.setSelectionRange(a+2,a+2);t.focus()}
      else{const i=+t.closest('li').dataset.i;addSfx(i,b.dataset.sfxw)}
      pop.hidden=true;t.dispatchEvent(new Event('input',{bubbles:true}))})}
  pop._ta=ta;const i=+ta.closest('li').dataset.i,emo=(state.panels||[]).find(p=>String(p.key||'').startsWith('#'+i+':'))?.emo,rec=RoughSfxRec.recommend(ta.value,emo,6);
  pop.innerHTML=`<div class="sp-top"><input id="sfxq" placeholder="효과음·분류 찾기 (예: 문, 두근, 비)" autocomplete="off"><button type="button" class="btn sm" data-sfxblank>빈 효과음</button></div>`+
    (rec.length?`<div class="sp-rec"><b>${i+1}컷 추천</b>${rec.map(r=>`<button type="button" data-sfxw="${esc(r.word)}" title="${esc(r.why)} 때문에">${esc(r.word)}<small>${esc(r.why)}</small></button>`).join('')}</div>`:'')+
    `<div class="sp-all">${RoughSfxRec.categories().map(([c,ws])=>`<div class="sp-cat" data-cat="${esc(c)}"><h6>${esc(c)}</h6>${ws.map(w=>`<button type="button" data-sfxw="${esc(w)}">${esc(w)}</button>`).join('')}</div>`).join('')}</div>`;
  pop.hidden=false;const r=btn.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(innerWidth-428,r.left))+'px';pop.style.top=(r.bottom+6)+'px';setTimeout(()=>pop.querySelector('#sfxq')?.focus(),0)}
document.querySelector('.scins').addEventListener('mousedown',e=>{if(e.target.closest('[data-ins]'))e.preventDefault()});
document.querySelector('.scins').addEventListener('click',e=>{const b=e.target.closest('[data-ins]');if(!b)return;
  let t=TA&&document.body.contains(TA)?TA:null;if(!t){const l=document.querySelectorAll('.cutin');t=l[l.length-1]}if(!t)return;t.focus();
  if(b.dataset.ins==='sfx'&&window.RoughSfxRec&&t.selectionStart===t.selectionEnd){RoughSfxRec.ready().then(()=>sfxPicker(b,t));return}
  const a=t.selectionStart,z=t.selectionEnd,sel=t.value.slice(a,z),k=b.dataset.ins;const nl=a>0&&t.value[a-1]!=='\n'?'\n':'';
  const sp=a>0&&!/\s/.test(t.value[a-1])?' ':'';
  const [pre,post]=k==='caption'?[nl+'[',']']:k==='sfx'?[' -','- ']:k==='prop'?[sp+'#','']:[nl+'@',''];
  t.value=t.value.slice(0,a)+pre+sel+post+t.value.slice(z);const c=a+pre.length+sel.length;t.setSelectionRange(c,c);TA=t;
  t.dispatchEvent(new Event('input',{bubbles:true}))});
// 연출 넣기 메뉴: 누르면 지금 줄 끝에 {…}. 같은 줄에 이미 {…}가 있으면 그 안에 쉼표로 이어 붙임
const DIR_MENU=[['샷',['설정','전경','전신','중경','클로즈업','디테일','효과 배경']],['앵글',['아이레벨','하이앵글','로우앵글','탑뷰']],
  ['감정',['감정 설렘','감정 긴장','감정 놀람','감정 분노','감정 당황','감정 쓸쓸','감정 결의','감정 다정','감정 기쁨','감정 의아','감정 냉담','감정 회상','감정 개그','감정 평온']],
  ['NovelAI 초점',Object.keys(window.RoughNAI.FOCUS)],
  ['칸 길이·간격',['짧게','길게','아주 길게','붙임','쉼','큰 쉼','하이라이트']],['그림',['확대 1.5','확대 2','집중선','집중선 진하게','속도선 가로','속도선 위로']],
  ['배경',['배경 검정','배경 흰색','배경 노을',...PAGE_BACKGROUNDS.filter(Boolean).map(b=>'배경 '+b.name),'씬 끝 흰색','씬 끝 유지']],['말풍선',['속삭임','외침','생각','전화','분노','숨','떨림','의미심장']]];
{const btn=document.querySelector('[data-dirmenu]'),pop=document.createElement('div');pop.className='dirpop';pop.hidden=true;pop.setAttribute('role','menu');
  pop.innerHTML=DIR_MENU.map(([h,xs])=>`<div class="dirg"><b>${h}</b><div>${xs.map(x=>`<button type="button" role="menuitem" data-dir="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`).join('')+'<p class="hint">말풍선 모양은 대사 줄에 넣으면 그 대사만, 다른 줄에 넣으면 컷의 모든 대사에. 대사 메모 (속삭이며)도 알아들어요.</p><div class="dirfoot"><button type="button" class="btn sm" data-dirguide>문법 전체 보기</button><button type="button" class="btn sm" data-dircopy title="ChatGPT·Claude 등에 붙여 넣으면 이 문법으로 씬을 써 줘요">AI용 문법 설명 복사</button></div>';
  document.body.appendChild(pop);const close=()=>{pop.hidden=true;btn.setAttribute('aria-expanded','false')};
  btn.addEventListener('mousedown',e=>e.preventDefault());
  btn.addEventListener('click',()=>{if(!pop.hidden){close();return}const r=btn.getBoundingClientRect();pop.hidden=false;pop.style.top=r.bottom+6+'px';pop.style.left=Math.max(8,Math.min(innerWidth-pop.offsetWidth-8,r.left))+'px';btn.setAttribute('aria-expanded','true')});
  pop.addEventListener('mousedown',e=>e.preventDefault());
  pop.addEventListener('click',e=>{if(e.target.closest('[data-dircopy]')){copyText(RoughGrammar.GUIDE+'\n\n위 문법으로 웹툰 씬을 컷 단위로 써 줘. 컷마다 행동 묘사 한 줄 + 필요하면 대사·나레이션·효과음 줄, 연출 지시 {…}는 의도가 분명한 곳에만.');close();return}
    if(e.target.closest('[data-dirguide]')){close();openGrammarGuide();return}
    const b=e.target.closest('[data-dir]');if(!b)return;let t=TA&&document.body.contains(TA)?TA:null;if(!t){const l=document.querySelectorAll('.cutin');t=l[l.length-1]}if(!t)return;t.focus();
    const v=t.value,a=t.selectionStart,ls=v.lastIndexOf('\n',a-1)+1,le=(v.indexOf('\n',a)+1||v.length+1)-1,ln=v.slice(ls,le),tok=b.dataset.dir;
    const m=ln.match(/\{([^{}]*)\}\s*$/);const nl=m?ln.slice(0,m.index)+`{${m[1].trim()}, ${tok}}`:(ln.trim()?ln.replace(/\s*$/,'')+' ':'')+`{${tok}}`;
    t.value=v.slice(0,ls)+nl+v.slice(le);const c=ls+nl.length;t.setSelectionRange(c,c);TA=t;t.dispatchEvent(new Event('input',{bubbles:true}));if(!e.shiftKey)close()});
  document.addEventListener('click',e=>{if(!pop.hidden&&!e.target.closest('.dirpop,[data-dirmenu]'))close()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden)close()})}
function openGrammarGuide(){let d=$('#gramdlg');if(!d){d=document.createElement('dialog');d.id='gramdlg';d.className='keydlg gramdlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>씬 문법</h3><pre>${esc(RoughGrammar.GUIDE)}</pre><div class="acts"><button class="btn" data-g="copy">AI용으로 복사</button><button class="btn dark" data-g="x">닫기</button></div>`;
  d.onclick=e=>{const k=e.target.closest('[data-g]')?.dataset.g;if(k==='copy')copyText(RoughGrammar.GUIDE);if(k==='x')d.close()};d.showModal()}
// 컷 번호를 끌어서 순서 바꾸기
{const L=$('#cutlist');let from=-1;
  L.addEventListener('mousedown',e=>{const n=e.target.closest('.cn');if(n)n.closest('li').draggable=true});
  L.addEventListener('dragstart',e=>{const li=e.target.closest('li');if(!li)return;from=+li.dataset.i;li.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(from))});
  L.addEventListener('dragover',e=>{const li=e.target.closest('li');if(from<0||!li)return;e.preventDefault();L.querySelectorAll('.dropbefore').forEach(x=>x.classList.remove('dropbefore'));li.classList.add('dropbefore')});
  L.addEventListener('dragend',()=>{from=-1;L.querySelectorAll('li').forEach(x=>{x.draggable=false;x.classList.remove('dragging','dropbefore')})});
  L.addEventListener('drop',e=>{const li=e.target.closest('li');if(from<0||!li)return;e.preventDefault();let to=+li.dataset.i;if(to===from)return;
    const edits=cutEdits(),n=CUTS.length,f=from;if(to>f)to--;remapCuts(SCUR,()=>{const ord=[...Array(n).keys()];ord.splice(f,1);ord.splice(to,0,f);const [c]=CUTS.splice(f,1),[ed]=edits.splice(f,1);CUTS.splice(to,0,c);edits.splice(to,0,ed);return Object.fromEntries(ord.map((o,k)=>[o,k]))});from=-1;renderCuts();cutChanged();toast('컷 순서를 바꿨어요')});}
renderCuts();renderChars();renderSceneList();
mbox.addEventListener('mousedown',e=>{const b=e.target.closest('[data-mi]');if(b){e.preventDefault();pickMention(+b.dataset.mi)}});
// 러프 툴 본체 4/6 — 편집: 씬 그림·프레임·그림 확대·작업 파일·대사 교정·분할 내보내기
// 원본 조각: tools/build_app.py가 6개를 순서대로 이어 rough/app.js를 만듦(사이트는 app.js 하나를 실음 — 조각끼리 불러올 때 서로 부르는 곳이 많아 따로 싣지 않음)
// ---------- 씬 · 편집 ----------
$('#sctitle').value=SCENES[SCUR].title||'';
$('#sctitle').addEventListener('input',e=>{SCENES[SCUR].title=e.target.value;saveScenes();renderSceneList()});
document.addEventListener('click',e=>{const t=e.target;
  const remove=t.closest('[data-scene-delete]');if(remove){deleteScene(Number(remove.dataset.sceneDelete));return}
  const sb=t.closest('[data-scene]');if(sb){switchScene(+sb.dataset.scene);return}
  const mv=t.closest('[data-scmove]');if(mv){switchScene(SCUR+(+mv.dataset.scmove));return}
  const a=t.closest('[data-act]')?.dataset.act;
  if(a==='addscene'){saveScenes();SCENES.push({id:'s'+Date.now(),title:'',cuts:[''],pageEdits:[]});switchScene(SCENES.length-1);$('#sctitle').focus()}
  if(a==='adddemo'){saveScenes();const first=SCENES.length;SCENES.push(...DEFAULT_SCENES.map((d,k)=>({id:'s'+Date.now()+k,title:d.title,cuts:d.cuts.slice(),pageEdits:[]})));switchScene(first);toast('예시 씬 2개를 추가했어요')}
  if(a==='pjsave'){closeXMenu();saveProject()}
  if(a==='pjload'){closeXMenu();loadProjectPick()}
  if(a==='pjhist'){closeXMenu();openHistory()}
  if(a==='wslice'){closeXMenu();confirmArtCheck().then(ok=>{if(ok)openSliceDialog()})}
  if(a==='wsave'||a==='wsvg'||a==='wpsd'){closeXMenu();const st=t=>$('#wst').textContent=t;
    confirmArtCheck().then(ok=>{if(!ok)return;const run=a==='wsave'?saveWebtoon():a==='wsvg'?RoughExport.exportSVG(st):RoughExport.exportPSD(st);
    Promise.resolve(run).then(()=>{if(VIEW!=='webtoon')toast($('#wst').textContent)}).catch(err=>{console.error(err);if(VIEW!=='webtoon')toast('내보내기 실패: '+(err.message||err));st(a==='wsave'?'소재 또는 이미지를 불러오지 못했어요. 다시 저장해 주세요.':'내보내기 실패: '+(err.message||err))})})}
  if(t.closest('#wexport')){const m=$('#wxmenu'),open=m.hidden;m.hidden=!open;$('#wexport').setAttribute('aria-expanded',open);if(open)m.querySelector('button').focus()}
  else if(!t.closest('#wxmenu'))closeXMenu()});
function closeXMenu(){const m=$('#wxmenu');if(m&&!m.hidden){m.hidden=true;$('#wexport').setAttribute('aria-expanded','false')}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#wxmenu').hidden){closeXMenu();$('#wexport').focus()}});
document.addEventListener('change',e=>{if(e.target.matches('[data-scsel]'))switchScene(+e.target.value)});
const WMODE='final';  // 편집 화면은 늘 완성본(등록 그림, 없으면 레퍼런스). 완성본/러프 전환은 뺌
// 작품 제목: 상단 바(로고 옆)와 편집 화면 큰 제목 두 곳에서 같은 값을 고침. 기본은 '새 작품 1'(예전 예시 문구도 기본으로 바꿈)
const OLD_SAMPLE_TITLE='녹빛자정의 연인 · 예시',DEF_TITLE='새 작품 1';
const TITLE_ELS=()=>['#gtitle','#wtitle'].map(q=>$(q)).filter(Boolean);
{let v=DEF_TITLE;try{const s=localStorage.getItem('rough-work-title');if(s!=null&&s!==OLD_SAMPLE_TITLE)v=s}catch(_){}TITLE_ELS().forEach(el=>el.value=v)}
function workTitleAuto(){return DEF_TITLE}
function workTitle(){return ($('#gtitle')?.value||$('#wtitle')?.value||'').trim()||DEF_TITLE}
// 상단 입력칸은 글자 수만큼 폭을 맞춤
function fitTitle(el){el.style.width=Math.min(380,Math.max(90,(el.value||el.placeholder).length*17+28))+'px'}
function syncWorkTitle(src){TITLE_ELS().forEach(el=>{if(src&&el!==src&&el.value!==src.value)el.value=src.value;el.placeholder=DEF_TITLE;el.title='작품 제목 · 눌러서 고쳐요(저장 이름·내보내기 파일 이름에도 쓰여요)'});const g=$('#gtitle');if(g)fitTitle(g);document.title=workTitle()}
TITLE_ELS().forEach(el=>{el.addEventListener('input',e=>{try{localStorage.setItem('rough-work-title',e.target.value)}catch(_){}syncWorkTitle(e.target)});
  el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur()}});el.addEventListener('blur',e=>{if(!e.target.value.trim()){e.target.value=DEF_TITLE;try{localStorage.setItem('rough-work-title',DEF_TITLE)}catch(_){}syncWorkTitle(e.target)}})});
syncWorkTitle();
// 다른 씬의 컷 계산은 글·고른 레퍼런스·고정값이 같으면 다시 돌리지 않음(레이어 패널·씬 경계 색이 컷마다 불러 무거웠음)
var SP_CACHE=new Map(),SP_FRESH=null;  // SP_FRESH: 이번 작업 안에서 이미 확인한 씬(같은 작업 안에서 수백 번 불려 확인 비용도 컸음)
function spStale(){SP_FRESH=null}
function scenePanels(i){if(i===SCUR)return state.panels;const sc=SCENES[i];if(!sc)return [];
  if(SP_FRESH?.has(i)&&SP_CACHE.has(i))return SP_CACHE.get(i).v;if(!SP_FRESH){SP_FRESH=new Set();queueMicrotask(spStale)}SP_FRESH.add(i);
  const refs=Array.from(sc.pageEdits||[],e=>e?.ref||0);while(refs.length&&!refs.at(-1))refs.pop();  // 빈 칸이 늘기만 해도 다시 계산하던 것 막기
  // 컷 비율 기준(RE.RATIO)·작가 취향(RE.PREFS)도 키에 넣음: 콘티에서 비율을 바꾸면 다른 씬도 새로 계산(예전엔 지금 씬만 바뀌고 다른 씬은 옛 길이로 남았음)
  const ck=JSON.stringify([sc.cuts,refs,locks,engineChars(),REFS.length,PATS.length,RE.RATIO?.label||'',RE.RATIO?.all||0,RE.PREFS||0]),hit=SP_CACHE.get(i);if(hit&&hit.k===ck)return hit.v;
  const out=_scenePanels(i);SP_CACHE.set(i,{k:ck,v:out});return out}
// 처음 편집 화면을 열 때 기다리지 않게: 쉬는 틈에 다른 씬 컷 계산을 미리 해 둠
(function warmScenes(i=0){if(typeof PATS==='undefined'||!PATS.length||typeof SCENES==='undefined')return setTimeout(warmScenes,600,i);if(i>=SCENES.length)return;
  (window.requestIdleCallback||(f=>setTimeout(f,50)))(()=>{try{scenePanels(i)}catch(_){}warmScenes(i+1)},{timeout:3000})})();
function _scenePanels(i){const an=RE.analyzeCuts(SCENES[i].cuts,engineChars());const out=[];
  an.forEach((a,ci)=>{const r=RE.rank(a,PATS,1)[0];if(!r)return;RE.layout(a,r.p).forEach(c=>{const L=locks[c.key]||{};Object.assign(c,L);c.lock=L;c.chunk=ci;c.ref=pickRef(c,SCENES[i].pageEdits,out.length);out.push(c)})});out.forEach((c,k)=>c.side=k%2?'left':'right');return out}
// 씬 끝 색(sc.endTo): 'next'(기본) 다음 씬 첫 컷 배경으로 이어감 · 'white' 흰색으로 · 'hold' 마지막 컷 색 유지. 마지막 씬은 기본이 흰색
function sceneEndColor(i,ps){const sc=SCENES[i],mode=sc.endTo||ps.map(p=>RoughGrammar.fromText(p)?.endTo).filter(Boolean).at(-1)||'next';
  if(mode==='hold'){const last=ps.at(-1);return last?pageBackground(RoughGrammar.merge(sc.pageEdits?.[cutSlot(last,ps.length-1)],last)):PAGE_WHITE}
  if(mode==='white'||i>=SCENES.length-1)return PAGE_WHITE;
  for(let k=i+1;k<SCENES.length;k++){const nps=scenePanels(k);if(nps.length)return pageBackground(RoughGrammar.merge(SCENES[k].pageEdits?.[cutSlot(nps[0],0)],nps[0]))}
  return PAGE_WHITE}
// 완성본: 등록한 컷 이미지를 쓰고, 없는 컷은 러프
// 씬 그림 캐시: 씬 글·편집값·컷 결과·그림 목록·전역 설정이 그대로면 지난 SVG를 다시 씀
// (편집 한 번에 모든 씬 SVG를 새로 만들던 비용 — 70컷 기준 ~80ms). ?sacheck 로 열면 매번 새로 그려 견줘 봄
const SA_CACHE=new Map();let SA_G='',SA_ON=false;
function imgSig(){const out=[];const rec=v=>v?(typeof v==='string'?v.length+v.slice(-16):(v.id||'')+':'+(v.src?v.src.length+v.src.slice(-16):'')+':'+(v.op??'')+(v.at||'')):'';
  for(const [k,b] of Object.entries(IMG)){if(!b)continue;if(Array.isArray(b))out.push(k+b.map(rec).join(','));else if(b.src)out.push(k+rec(b));else out.push(k+Object.entries(b).map(([n,v])=>n+'='+rec(v)).join(','))}return out.join('|')}
function saGlobal(){try{return JSON.stringify([typeof PAGE_FONT!=='undefined'?PAGE_FONT:'',typeof PAGE_PRESET!=='undefined'?PAGE_PRESET:'',typeof showUnder!=='undefined'?showUnder:'',CHARS,typeof LORE!=='undefined'?LORE:'',imgSig(),window.RoughMaterials?.artVer,typeof SFX_TYPE!=='undefined'?SFX_TYPE:''])}catch(_){return Math.random()+''}}
const SA_CHECK=/[?&]sacheck/.test(location.search);
function sceneArt(i,ps,pre,interactive=false){
  const sc=SCENES[i],end=sceneEndColor(i,ps);let k;
  try{k=JSON.stringify([SA_G,ps,sc.pageEdits,pre,interactive,end,WMODE==='final'?ps.map((p,n)=>{const im=cutImg(i,n,p);return im?[im.src?.length,im.src?.slice(-16),im.stale,im.crop,im.x,im.y,im.s]:0}):0])}catch(_){k=null}
  if(!SA_ON)return _sceneArt(i,ps,pre,interactive);  // 편집 화면 그리기에서만 캐시(내보내기·버전 비교 등은 늘 새로)
  const hit=k&&SA_CACHE.get(i);if(hit&&hit.k===k&&!SA_CHECK)return hit.v;
  const v=_sceneArt(i,ps,pre,interactive);
  if(SA_CHECK&&hit&&hit.k===k&&hit.v.svg!==v.svg){let d=0;while(hit.v.svg[d]===v.svg[d])d++;console.warn('sceneArt cache mismatch',i,hit.v.svg.slice(Math.max(0,d-160),d+80),' ||| ',v.svg.slice(Math.max(0,d-160),d+80))}
  if(k)SA_CACHE.set(i,{k,v});return v}
function _sceneArt(i,ps,pre,interactive=false){
  const imgs=WMODE==='final'?ps.map((p,k)=>cutImg(i,k,p)||null):null;
  const n=imgs?.filter(Boolean).length||0;
  return {kind:n?(n===ps.length?'img':'mix'):'rough',n,
    svg:renderSVG(ps,-1,pre,false,imgs,false,{edits:SCENES[i].pageEdits,interactive,sceneEnd:sceneEndColor(i,ps)})};
}
let pageEditing=true,pageSelection='',pageDrag=null;
// 그림 편집 모드(피그마 이미지 크롭처럼): 그림을 더블클릭하면 그 컷에서만 Ctrl+휠이 그림 확대로 동작
let cropKey='';
const ART_LABEL={img:'',mix:'일부 러프',rough:'러프'};
// 완성본 점검: 이미지를 한 장이라도 올린 원고에서, 이미지가 없는 컷(러프로 나감)과 이미지 등록 뒤 글이 바뀐 컷을 모음
function artCheck(){const miss=[],stale=[];let imgs=0;
  SCENES.forEach((sc,si)=>scenePanels(si).forEach((p,n)=>{const im=cutImg(si,n,p),it={si,n,key:`${si}:${cutSlot(p,n)}`};if(SCENES[si].pageEdits?.[cutSlot(p,n)]?.blank)return;if(!im)miss.push(it);else{imgs++;if(im.stale)stale.push(it)}}));
  return{miss,stale,imgs,list:[...stale,...miss].sort((a,b)=>a.si-b.si||a.n-b.n)}}
let ACHK=0;
function renderArtCheck(){const el=$('#artcheck');if(!el)return;const c=artCheck();
  if(WMODE!=='final'||!c.imgs||!c.list.length){el.hidden=true;return}
  el.hidden=false;el.innerHTML=`<span>완성본 점검</span>${c.miss.length?`<b>이미지 없음 ${c.miss.length}컷</b><span>(러프로 나가요)</span>`:''}${c.stale.length?`<b>글이 바뀜 ${c.stale.length}컷</b><span>(그림이 예전 글 기준)</span>`:''}<button class="btn" data-achk="1">다음 확인 ›</button>`}
function jumpArtCheck(){const c=artCheck();if(!c.list.length)return;const it=c.list[ACHK++%c.list.length];
  const g=[...pageReader.querySelectorAll('[data-slot-index]')].find(x=>pageKey(x)===it.key);if(g){selectPageCut(g);g.scrollIntoView({block:'center',behavior:'smooth'})}
  toast(`씬 ${it.si+1} · ${it.n+1}번째 컷 — ${c.stale.includes(it)?'글이 바뀐 뒤 그림이 그대로예요':'이미지가 없어 러프로 나가요'}`,2600)}
document.addEventListener('click',e=>{if(e.target.closest('[data-achk]'))jumpArtCheck()});
// 내보내기 전에 한 번 묻기(이미지를 올린 원고만). 돌려주는 값: true면 그대로 진행
function confirmArtCheck(){const c=artCheck();if(!c.imgs||!c.list.length)return Promise.resolve(true);
  return new Promise(res=>{let d=$('#achkdlg');if(!d){d=document.createElement('dialog');d.id='achkdlg';d.className='keydlg';document.body.appendChild(d)}
    d.innerHTML=`<h3>내보내기 전에 확인해 주세요</h3><p>${c.miss.length?`이미지가 없는 컷 <b>${c.miss.length}개</b>는 러프 그림으로 들어가요.<br>`:''}${c.stale.length?`이미지를 올린 뒤 글이 바뀐 컷 <b>${c.stale.length}개</b>는 예전 그림이 그대로 들어가요.`:''}</p><div class="acts"><button class="btn" data-r="check">먼저 확인하기</button><button class="btn dark" data-r="go">그대로 내보내기</button></div>`;
    d.onclick=e=>{const r=e.target.closest('[data-r]')?.dataset.r;if(!r)return;d.close();if(r==='go')res(true);else{res(false);if(VIEW!=='webtoon')showView('webtoon');ACHK=0;setTimeout(jumpArtCheck,150)}};
    d.oncancel=()=>res(false);d.showModal();d.querySelector('[data-r="go"]').focus()})}
// 씬 안에서도 바뀐 부분만: 새 씬을 만들어 두고 SVG 바로 아래 요소(컷 묶음·배경·간격)를 하나씩 견줘 다른 것만 바꿔 끼움.
// 그대로인 컷은 그림을 다시 읽지 않아 빠름. 구조(요소 수·종류)가 다르면 씬 통째로
function patchSection(os,html){const t=document.createElement('template');t.innerHTML=html;const ns=t.content.firstElementChild;if(!ns){os.replaceWith(t.content);return}
  const oc=[...os.children],nc=[...ns.children];if(oc.length!==nc.length||oc.some((c,k)=>c.tagName!==nc[k].tagName)){os.replaceWith(ns);return}
  for(const a of ns.attributes)if(os.getAttribute(a.name)!==a.value)os.setAttribute(a.name,a.value);
  oc.forEach((o,k)=>{const n=nc[k];if(o.tagName.toLowerCase()!=='svg'){if(o.outerHTML!==n.outerHTML)o.replaceWith(n);return}
    const ok=[...o.children],nk=[...n.children];if(ok.length!==nk.length||ok.some((c,j)=>c.tagName!==nk[j].tagName)){o.replaceWith(n);return}
    for(const a of [...o.attributes])if(!n.hasAttribute(a.name))o.removeAttribute(a.name);for(const a of n.attributes)if(o.getAttribute(a.name)!==a.value)o.setAttribute(a.name,a.value);
    ok.forEach((x,j)=>{if(x.outerHTML!==nk[j].outerHTML)x.replaceWith(nk[j])})})}
function renderWebtoon(){syncWorkTitle();SP_FRESH=null;SA_G=saGlobal();SA_ON=true;try{return _renderWebtoon()}finally{SA_ON=false}}
function _renderWebtoon(){if(!PATS.length){refreshPageTools();$('#reader').innerHTML='<p class="empty">패턴을 불러오는 중이에요</p>';return}
  let cuts=0,imgd=0;const parts=SCENES.map((sc,i)=>{const ps=scenePanels(i);cuts+=ps.length;imgd+=cutCount(i,ps);const art=ps.length?sceneArt(i,ps,`w${i}_`,pageEditing):null;
    const body=!ps.length?'<p class="empty">아직 컷이 없어요</p>':art.svg;
    const lab=art&&WMODE==='final'?(art.kind==='mix'?`이미지 ${art.n}/${ps.length}컷 · 나머지 러프`:ART_LABEL[art.kind]):'';
    return `<section id="ws-${i}" data-page-scene="${i}" style="scroll-margin-top:200px"><div class="scn"><span>${esc(sceneLabel(sc,i))}${lab?' · '+lab:''}</span></div>${body}</section>`});
  // 바뀐 씬만 갈아 끼움(작업 중인 씬은 끌기 미리보기가 남지 않게 늘 새로). 70컷이면 화면 전체를 다시 만드는 데 0.1초 넘게 걸렸음
  const R=$('#reader'),olds=[...R.querySelectorAll(':scope>section')],prev=R._parts,act=pageSelection?+pageSelection.split(':')[0]:-1;
  if(prev&&prev.length===parts.length&&olds.length===parts.length&&olds.every((el,i)=>el.id==='ws-'+i)){
    parts.forEach((h,i)=>{if(h===prev[i]&&i!==act)return;patchSection(olds[i],h)})}
  else R.innerHTML=parts.join('');
  R._parts=parts;
  refreshPageTools();
  $('#wstat').textContent=`씬 ${SCENES.length}개 · 컷 ${cuts}개${imgd?` · 이미지 ${imgd}컷 등록`:''}`;renderArtCheck();
  // 레이어 패널은 바로 뒤 editTree가 씬별로 바뀐 것만 고쳐 그림(여기서 통째로 덮으면 매번 처음부터 다시 그려야 했음)
}
$('#wtoc').addEventListener('click',e=>{const a=e.target.closest('[data-toc]');if(!a)return;e.preventDefault();document.getElementById('ws-'+a.dataset.toc)?.scrollIntoView({behavior:'smooth'})});
const pageReader=$('#reader'),pageCut=$('#wcut');
let gapDrag=null,tailDrag=null,selectedLetter=null;
function pageKey(group){return group.closest('section').dataset.pageScene+':'+group.dataset.slotIndex}
function pageSettings(create=false,key=pageSelection){
  const [scene,slot]=key.split(':').map(Number);
  const edits=SCENES[scene].pageEdits;
  if(create&&!edits[slot])edits[slot]={};
  return edits[slot];
}
// 화면에 그려지는 값 = 씬 글 {…}에서 나온 값 + 직접 고친 값. 편집 도구는 이걸 보여 주고,
// 글에서 나온 값을 고칠 때는 pageAdopt로 직접 고친 값에 먼저 옮긴 뒤 바꿈(안 그러면 고칠 대상이 없거나 글 값이 다시 이김)
function pagePanel(key=pageSelection){if(!key)return null;const [si,slot]=key.split(':').map(Number);return scenePanels(si).find((p,i)=>cutSlot(p,i)===slot)||null}
function pageView(key=pageSelection){if(!key)return null;return RoughGrammar.merge(pageSettings(false,key),pagePanel(key))||null}
function pageAdopt(field,key=pageSelection){const v=pageView(key)?.[field],st=pageSettings(true,key);if(v==null)return st;const cp=x=>JSON.parse(JSON.stringify(x));
  if(st[field]==null)st[field]=cp(v);else if(typeof v==='object'&&typeof st[field]==='object')for(const k of Object.keys(v))if(st[field][k]==null)st[field][k]=cp(v[k]);return st}
function refreshPageTools(){
  const previous=selectedLetter&&{key:pageKey(selectedLetter.closest('[data-slot-index]')),letter:selectedLetter.dataset.letter};
  selectLetter(null);
  $('#wtools').hidden=!pageEditing;
  if(!pageEditing)return;
  const groups=[...pageReader.querySelectorAll('[data-slot-index]')];
  pageCut.replaceChildren(...groups.map(group=>new Option(
    `씬 ${Number(group.closest('section').dataset.pageScene)+1} · ${Number(group.dataset.p)+1}컷`,pageKey(group))));
  const group=groups.find(group=>pageKey(group)===pageSelection)||groups[0];
  selectPageCut(group);
  if(group&&previous?.key===pageKey(group))selectLetter(group.querySelector(`[data-letter="${previous.letter}"]`));
}
function selectPageCut(group){
  if(selectedLetter?.closest('[data-slot-index]')!==group)selectLetter(null);
  const buttons=[pageCut,$('#wletterreset')];
  buttons.forEach(el=>el.disabled=!group);
  $('#wbackground').hidden=!group;
  if(!group){pageSelection='';return}
  pageSelection=pageKey(group);
  pageCut.value=pageSelection;
  refreshBackgroundTools();
  pageReader.querySelector('.cut-selected')?.classList.remove('cut-selected');
  pageReader.querySelectorAll('.frame-handles.sel').forEach(h=>h.classList.remove('sel'));
  pageReader.querySelector('[data-slot-index].sel')?.classList.remove('sel');group.classList.add('sel');
  group.querySelector('.page-frame').classList.add('cut-selected');handlesOf(group)?.classList.add('sel');showZoom(pageView()?.img?.s||1);
}
const backgroundColor=$('#wbgcolor'),backgroundPresets=$('#wbgpresets');
const BG_THUMB=[];window.bgThumbSVG=i=>BG_THUMB[i]||'';
backgroundPresets.innerHTML=PAGE_BACKGROUNDS.map((preset,i)=>{
  const name=preset?`${i}. ${preset.name}`:'기본 그라디언트';
  const raw=preset?transitionSVG(preset.start,PAGE_WHITE,i,`bg-thumb-${i}`,0,240):'';BG_THUMB[i]=raw;
  // 그림 한 장(img)으로: 썸네일 SVG 요소 수백 개가 화면에 늘 올라가 있던 것(약 1,100개)을 버튼마다 1개로
  const thumb=raw?`<img alt="" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw.includes('xmlns=')?raw:raw.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"'))}">`:'';
  return `<button type="button" data-bg-preset="${i}" aria-label="${name}" title="${name}" aria-pressed="false">${thumb}<span>${i||'기본'}</span></button>`;
}).join('');
function refreshBackgroundTools(){
  const edit=pageSettings();
  backgroundColor.value=pageBackground(edit);
  backgroundPresets.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.bgPreset)===(edit?.transition||0)));
  refreshTransTools();
  // 씬의 마지막 컷을 고르면 '씬 끝 색'을 보여 줌
  const row=$('#wsceneendrow'),[si,slot]=(pageSelection||'').split(':').map(Number),ps=pageSelection?scenePanels(si):[];
  const isLast=ps.length&&cutSlot(ps.at(-1),ps.length-1)===slot;row.hidden=!isLast;
  if(isLast){const sel=$('#wsceneend');sel.value=SCENES[si].endTo||'next';sel.options[0].textContent=si<SCENES.length-1?'다음 씬 첫 컷 색으로 이어감':'흰색으로 (마지막 씬)'}
}
// 전환 중간색·위치
function refreshTransTools(){const e=pageView(),st=PAGE_BACKGROUNDS[e?.transition];const on=e?.transMid?e.transMid!=='none':!!st;
  $('#wtmidon').checked=on;$('#wtmid').value=/^#/.test(e?.transMid||'')?e.transMid:(st?.mid||'#808080');$('#wtmid').disabled=!on;
  const sv=e?.transStop??st?.stop??50;$('#wtstop').value=sv;$('#wtstopv').textContent=sv+'%';$('#wtstop').disabled=!on;
  $('#wbgimgs').innerHTML=Object.values(IMG.bg).sort((a,b)=>a.at-b.at).map(r=>`<button type="button" data-bgimg="${r.id}" aria-pressed="${e?.bgImage===r.id}" title="${esc(r.name||'배경 이미지')}"><img src="${r.src}" alt=""><span data-bgimg-del="${r.id}" title="목록에서 지우기">×</span></button>`).join('')+`<button type="button" class="add" data-bgimg-add title="PNG·JPG를 배경 소재로 추가">+ 이미지</button>`+(e?.bgImage?`<button type="button" class="add" data-bgimg-off>빼기</button>`:'');
  $('#wbgoprow').hidden=!e?.bgImage;$('#wbgop').value=Math.round((e?.bgImageOp??1)*100)}
const setEdit=(f)=>{if(!pageSelection)return;f(pageSettings(true));saveScenes();renderWebtoon();refreshTransTools()};
$('#wtmidon').addEventListener('change',e=>setEdit(x=>{if(e.target.checked)x.transMid=$('#wtmid').value;else x.transMid='none'}));
$('#wtmid').addEventListener('change',e=>setEdit(x=>x.transMid=e.target.value));
$('#wtstop').addEventListener('input',e=>{$('#wtstopv').textContent=e.target.value+'%'});
$('#wtstop').addEventListener('change',e=>setEdit(x=>x.transStop=+e.target.value));
$('#wbgop').addEventListener('change',e=>setEdit(x=>x.bgImageOp=+e.target.value/100));
$('#wbgimgs').addEventListener('click',async e=>{
  const del=e.target.closest('[data-bgimg-del]');if(del){e.stopPropagation();const id=del.dataset.bgimgDel;if(!confirm('이 배경 이미지를 목록에서 지울까요? 쓰고 있는 컷에서는 빠져요.'))return;delete IMG.bg[id];idb.del(id);SCENES.forEach(sc=>(sc.pageEdits||[]).forEach(x=>{if(x?.bgImage===id)delete x.bgImage}));saveScenes();renderWebtoon();refreshTransTools();return}
  if(e.target.closest('[data-bgimg-off]')){setEdit(x=>{delete x.bgImage;delete x.bgImageOp});return}
  if(e.target.closest('[data-bgimg-add]')){const f=document.createElement('input');f.type='file';f.accept='image/*';f.multiple=true;f.onchange=async()=>{let last=null;
    for(const file of f.files){const im=await shrink(file,1380);const o={id:'bg:'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),kind:'bgimg',name:file.name,src:im.src,w:im.w,h:im.h,at:Date.now()};IMG.bg[o.id]=o;await idb.put(o);last=o.id}
    if(last&&pageSelection)setEdit(x=>x.bgImage=last);else refreshTransTools()};f.click();return}
  const b=e.target.closest('[data-bgimg]');if(b)setEdit(x=>x.bgImage=b.dataset.bgimg)});
// 씬 팔레트: 이 씬에서 쓰는 배경색을 모아 한 번에 바꿈(배경색·전환 중간색, 식자에 색 값이 있으면 그것도)
$('#wpalette').addEventListener('click',()=>{if(!pageSelection)return;const si=+pageSelection.split(':')[0],sc=SCENES[si],ps=scenePanels(si);
  const used=new Map(),add=(c,w)=>{if(!/^#[\da-f]{6}$/i.test(c||''))return;c=c.toLowerCase();used.set(c,(used.get(c)||[]).concat(w))};
  ps.forEach((p,n)=>{const e=sc.pageEdits?.[cutSlot(p,n)];add(pageBackground(e),'배경');if(/^#/.test(e?.transMid||''))add(e.transMid,'중간색');Object.values(e?.letters||{}).forEach(l=>{add(l?.color,'식자');add(l?.fill,'말풍선')})});
  let d=$('#paldlg');if(!d){d=document.createElement('dialog');d.id='paldlg';d.className='keydlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>씬 색 한 번에 바꾸기 · ${esc(sceneLabel(sc,si))}</h3><p class="hint">이 씬에서 쓰는 색이에요. 오른쪽 색을 바꾸면 같은 색을 쓰는 컷 배경과 전환 중간색이 함께 바뀌어요.</p><ul class="pall">${[...used].map(([c,w])=>`<li><span class="sw" style="background:${c}"></span><code>${c}</code><small>${[...new Set(w)].join('·')} ${w.length}곳</small><span>→</span><input type="color" value="${c}" data-from="${c}"></li>`).join('')||'<li>바꿀 색이 없어요</li>'}</ul><div class="acts"><button class="btn" data-r="x">닫기</button><button class="btn dark" data-r="go">바꾸기</button></div>`;
  d.onclick=e=>{const r=e.target.closest('[data-r]')?.dataset.r;if(!r)return;if(r==='go'){const map=Object.fromEntries([...d.querySelectorAll('[data-from]')].filter(i=>i.value.toLowerCase()!==i.dataset.from).map(i=>[i.dataset.from,i.value]));
      const sw=c=>map[(c||'').toLowerCase()];let n=0;
      ps.forEach((p,k)=>{const slot=cutSlot(p,k),e=sc.pageEdits[slot]||(sc.pageEdits[slot]={});const bg=pageBackground(e);if(sw(bg)){e.background=sw(bg);n++}if(sw(e.transMid)){e.transMid=sw(e.transMid);n++}
        Object.values(e.letters||{}).forEach(l=>{if(!l)return;if(sw(l.color)){l.color=sw(l.color);n++}if(sw(l.fill)){l.fill=sw(l.fill);n++}})});
      if(n){saveScenes();renderWebtoon();refreshBackgroundTools()}toast(n?`${n}곳의 색을 바꿨어요 (Ctrl+Z로 되돌리기)`:'바뀐 색이 없어요')}d.close()};
  d.showModal()});
$('#wsceneend').addEventListener('change',e=>{if(!pageSelection)return;const si=+pageSelection.split(':')[0];SCENES[si].endTo=e.target.value;saveScenes();renderWebtoon()});
backgroundColor.addEventListener('change',()=>{
  if(!pageSelection)return;
  pageSettings(true).background=backgroundColor.value;
  saveScenes();renderWebtoon();
});
backgroundPresets.addEventListener('click',e=>{
  const preset=e.target.closest('[data-bg-preset]');
  if(!pageSelection||!preset)return;
  pageSettings(true).transition=Number(preset.dataset.bgPreset);
  saveScenes();renderWebtoon();
});
$('#wbgreset').addEventListener('click',()=>{
  if(!pageSelection)return;
  const edit=pageSettings();
  if(edit){delete edit.background;delete edit.transition;delete edit.transMid;delete edit.transStop;delete edit.bgImage;delete edit.bgImageOp}
  saveScenes();renderWebtoon();
});
$('#wedit').addEventListener('click',e=>{
  pageEditing=!pageEditing;
  if(!pageEditing)armMaterialLine('');
  e.currentTarget.setAttribute('aria-pressed',!pageEditing);
  e.currentTarget.textContent=pageEditing?'미리보기':'편집으로';
  $('#v-webtoon').classList.toggle('preview',!pageEditing);
  renderWebtoon();
});
pageCut.addEventListener('change',()=>{
  const group=[...pageReader.querySelectorAll('[data-slot-index]')].find(g=>pageKey(g)===pageCut.value);
  selectPageCut(group);
  group?.scrollIntoView({block:'center'});
});
$('#wletterreset').addEventListener('click',()=>{
  if(!pageSelection)return;
  const settings=pageSettings();
  if(settings?.letters){
    settings.letters=Object.fromEntries(Object.entries(settings.letters)
      .filter(([,entry])=>typeof entry?.text==='string')
      .map(([key,{text}])=>[key,{text}]));
  }
  saveScenes();renderWebtoon();
});
function letterPosition(letter){return {x:0,y:0,...pageView()?.letters?.[letter.dataset.letter]}}
function moveLetter(letter,position){letter.setAttribute('transform',`translate(${position.x} ${position.y})`)}
function saveLetter(letter,position){
  const settings=pageSettings(true);
  (settings.letters||={})[letter.dataset.letter]={...settings.letters?.[letter.dataset.letter],...position};
  saveScenes();
}
function pagePoint(svg,e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())}
const balloonSize=$('#wballoonsize'),balloonValue=$('#wballoonvalue');
const letterTextForm=$('#wlettertextform'),letterMemo=$('#wlettermemo'),letterOriginal=$('#wletteroriginal');
function selectLetter(letter){
  if(selectedLetter===letter)return;
  selectedLetter?.classList.remove('balloon-selected','letter-selected');
  selectedLetter=letter||null;
  const art=letter?.querySelector('[data-balloon]');
  const caption=/^caption/.test(letter?.dataset.letter||'');
  $('#wballoon').hidden=!art;
  $('#wballoonstyletools').hidden=!art&&!caption;
  letterTextForm.hidden=!letter;
  if(!letter)return;
  letter.classList.add(art?'balloon-selected':'letter-selected');
  const edit=letterPosition(letter);
  const effect=isEffectLetter(letter);
  $('#wlettertextlabel').textContent=caption?'나레이션 문구':effect?'효과음 문구':'말풍선 문구';
  letterMemo.value=letter.dataset.letterText||'';
  letterMemo.setCustomValidity('');
  letterOriginal.disabled=typeof edit.text!=='string';
  if(art||caption)showBalloonStyle(edit,caption,art);
  if(art)showBalloonSize(edit.scale||1);
}
letterTextForm.addEventListener('submit',e=>{
  e.preventDefault();
  if(!selectedLetter)return;
  const effect=isEffectLetter(selectedLetter);
  const text=effect?letterMemo.value.trim().replace(/\s+/g,' '):letterMemo.value.trim();
  if(!text){
    letterMemo.setCustomValidity('문구를 입력해 주세요.');
    letterMemo.reportValidity();
    return;
  }
  saveLetter(selectedLetter,{text});
  renderWebtoon();
  if(effect)refreshPageMaterials();
});
letterMemo.addEventListener('input',()=>letterMemo.setCustomValidity(''));
letterMemo.addEventListener('keydown',e=>{
  if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();letterTextForm.requestSubmit()}
});
letterOriginal.addEventListener('click',()=>{
  const edit=selectedLetter&&pageView()?.letters?.[selectedLetter.dataset.letter];
  if(typeof edit?.text!=='string')return;
  const effect=isEffectLetter(selectedLetter);
  delete edit.text;
  saveScenes();renderWebtoon();
  if(effect)refreshPageMaterials();
});
const balloonStyle=$('#wballoonstyle'),balloonLinked=$('#wballoonlinked'),balloonTailToggle=$('#wballoontail');
const styleOptions=styles=>styles.map(([key,label],i)=>`<option value="${key}">${i+1}. ${label}</option>`).join('');
function showBalloonStyle(edit,caption,art){
  balloonStyle.innerHTML='<option value="auto">자동 · 기존 식자</option>'+
    (caption?'<option value="narration">나레이션 · 사각</option>':
      `<optgroup label="용도별 · 자료 1">${styleOptions(BALLOON_STYLES.slice(0,9))}</optgroup><optgroup label="외곽선별 · 자료 2">${styleOptions(BALLOON_STYLES.slice(9))}</optgroup>`);
  const preset=balloonPreset(edit.style);
  balloonStyle.value=preset?.[0]||'auto';
  const linked=!caption&&CAN_LINK.has(balloonStyle.value);
  $('#wballoonlinklabel').hidden=!linked;
  balloonLinked.checked=linked&&!!edit.linked;
  $('#wballoontaillabel').hidden=caption;
  balloonTailToggle.checked=caption?false:JSON.parse(art.dataset.balloon).showTail!==false;
  const extent=balloonLinked.checked?12:17;
  $('#wballoonswatch').innerHTML=preset?`<svg viewBox="-29 -29 58 58">${presetBalloon(preset,0,0,extent,extent,.85,rngL(preset[0]),balloonLinked.checked).body}</svg>`:'';
}
function updateBalloonStyle(edit){
  if(!selectedLetter)return;
  saveLetter(selectedLetter,edit);
  renderWebtoon();
  const input=edit.style?balloonStyle:'linked' in edit?balloonLinked:balloonTailToggle;
  input.focus({preventScroll:true});
}
balloonStyle.addEventListener('change',()=>updateBalloonStyle({style:balloonStyle.value}));
balloonLinked.addEventListener('change',()=>updateBalloonStyle({linked:balloonLinked.checked}));
balloonTailToggle.addEventListener('change',()=>updateBalloonStyle({showTail:balloonTailToggle.checked}));
function showBalloonSize(scale){
  balloonSize.value=Math.round(scale*100);
  balloonValue.textContent=`${balloonSize.value}%`;
}
function showTail(art,meta,offset){
  const tail=balloonTail(meta,balloonTip(meta,offset));
  art.querySelector('[data-tail-art]').innerHTML=tail.svg;
  art.querySelector('[data-tail-handle]')?.setAttribute('transform',tailTransform(tail.end));
}
balloonSize.addEventListener('input',()=>{
  if(!selectedLetter?.querySelector('[data-balloon]'))return;
  const scale=Number(balloonSize.value)/100;
  const art=selectedLetter.querySelector('[data-balloon]');
  art.setAttribute('transform',balloonTransform(JSON.parse(art.dataset.balloon),scale));
  showBalloonSize(scale);
  saveLetter(selectedLetter,{scale});
});
$('#wballoonreset').addEventListener('click',()=>{
  if(!selectedLetter)return;
  const art=selectedLetter.querySelector('[data-balloon]'),meta=JSON.parse(art.dataset.balloon);
  art.setAttribute('transform',balloonTransform(meta,1));
  showTail(art,meta,null);
  showBalloonSize(1);
  saveLetter(selectedLetter,{scale:1,tail:null});
});
function startTailDrag(letter,art,e){
  const meta=JSON.parse(art.dataset.balloon),initial=letterPosition(letter).tail;
  tailDrag={letter,art,meta,initial,id:e.pointerId,start:pagePoint(art,e),end:balloonTail(meta,balloonTip(meta,initial)).end};
  pageReader.setPointerCapture(e.pointerId);
}
pageReader.addEventListener('focusin',e=>{
  const letter=e.target.closest('[data-letter]');
  if(!pageEditing||!letter)return;
  selectPageCut(letter.closest('[data-slot-index]'));
  selectLetter(letter);
});
function gapLayout(gap){
  const svg=gap.ownerSVGElement,index=Number(gap.dataset.pageGap);
  const following=[...svg.querySelectorAll('[data-slot-index],[data-page-gap],[data-bg-panel],[data-fh-for]')]
    .filter(el=>Number(el.dataset.p??el.dataset.pageGap??el.dataset.bgPanel)>index)
    .map(el=>[el,Number(el.dataset.shift||0)]);
  const transition=svg.querySelector(`[data-bg-panel="${index}"] > [data-page-transition]`);
  const cut=svg.querySelector(`[data-p="${index}"][data-slot-index]`);
  const clip=cut?.querySelector('clipPath');
  const overflow=clip?[...svg.querySelectorAll(`[data-overlay-overflow="${CSS.escape(clip.id)}"] > rect`)]:[];
  return {gap,svg,following,transition,overflow,frameHeight:cut?JSON.parse(cut.dataset.frame).h:0,size:Number(gap.dataset.gapSize),height:svg.viewBox.baseVal.height,
    y:Number(gap.dataset.gapY),key:gap.closest('section').dataset.pageScene+':'+gap.dataset.slot};
}
function resizeGap(layout,size){
  const {gap,svg,following,transition,y}=layout,delta=size-layout.size,height=layout.height+delta;
  gap.dataset.gapSize=String(size);
  gap.setAttribute('aria-valuenow',size);
  gap.querySelector('.gap-area').setAttribute('height',size);
  transition?.setAttribute('height',size);
  layout.overflow.forEach(rect=>rect.setAttribute('height',layout.frameHeight+size));
  gap.querySelector('.gap-grip').setAttribute('transform',`translate(${W/2} ${y+size/2})`);
  gap.querySelector('text').textContent=`${size} px`;
  following.forEach(([el,offset])=>{
    el.dataset.shift=String(offset+delta);
    el.setAttribute('transform',`translate(0 ${offset+delta})`);
  });
  svg.setAttribute('height',height);
  svg.setAttribute('viewBox',`0 0 ${W} ${height}`);
}
function saveGap(layout,reset=false){
  const settings=pageSettings(!reset,layout.key);
  if(reset){if(settings)delete settings.gap}
  else settings.gap=Number(layout.gap.dataset.gapSize);
  saveScenes();
}
function clampGap(size){return Math.max(0,Math.min(MAX_PAGE_GAP,Math.round(size)))}
// 고른 것 전부 풀기(식자·여러 식자·컷·여러 컷·씬·그림 편집·프레임 모양) — 컷 사이 여백을 끌 때 손잡이·상황 막대가 가리지 않게
function clearAllSelection(){window.RoughWS?.clearMulti?.();window.RoughStudio?.clearMC?.();if(window.RoughStudio?.selScene!=null)window.RoughStudio.selectScene(null);
  if(typeof cropKey!=='undefined'&&cropKey)window.RoughStudio?.setCrop?.(null);if(typeof frameShapeKey!=='undefined'&&frameShapeKey)setFrameShape(null);
  selectLetter(null);window.layerPart=null;selectPageCut(null);
  pageReader.querySelector('.cut-selected')?.classList.remove('cut-selected');pageReader.querySelectorAll('.frame-handles.sel').forEach(h=>h.classList.remove('sel'));pageReader.querySelectorAll('[data-slot-index].sel').forEach(g=>g.classList.remove('sel'));
  if(typeof editTree==='function')editTree();window.RoughWS?.renderCtx?.()}
function startGapDrag(gap,e){
  clearAllSelection();
  const layout=gapLayout(gap);
  e.preventDefault();
  gap.focus({preventScroll:true});
  gapDrag={...layout,id:e.pointerId,clientY:e.clientY,scale:W/layout.svg.getBoundingClientRect().width};
  gap.setPointerCapture(e.pointerId);
}
pageReader.addEventListener('dblclick',e=>{
  const gap=e.target.closest('[data-page-gap]');
  if(!pageEditing||!gap||gapDrag)return;
  const layout=gapLayout(gap);
  resizeGap(layout,Number(gap.dataset.gapBase));
  saveGap(layout,true);
  if(hasLeadSounds())renderWebtoon();
});
pageReader.addEventListener('pointerdown',e=>{
  if(!pageEditing||e.button!==0||pageDrag||gapDrag||tailDrag||frameDrag||artDrag||materialDrag)return;
  if(materialMode){startMaterialLine(e);return}
  const gap=e.target.closest('[data-page-gap]');
  if(gap){
    if(e.pointerType!=='touch'||e.target.closest('.gap-grip'))startGapDrag(gap,e);
    return;
  }
  const fh=e.target.closest('[data-fh]');
  if(fh){const hs=fh.closest('[data-fh-for]');startFrameDrag(hs.ownerSVGElement.querySelector(`[data-slot-index="${hs.dataset.fhFor}"]`),fh,e);return}
  const group=e.target.closest('[data-slot-index]');
  if(!group)return;
  const was=pageSelection===pageKey(group);
  selectPageCut(group);
  const letter=e.target.closest('[data-letter]');
  selectLetter(letter);
  if(!letter){if((pageView()?.img?.s||1)>1&&e.target.closest('[data-art]'))startArtDrag(group,e);return}  // 확대한 그림은 처음 누를 때부터 바로 끌기
  e.preventDefault();
  const handle=e.target.closest('[data-tail-handle]');
  if(handle){
    handle.focus({preventScroll:true});
    startTailDrag(letter,handle.closest('[data-balloon]'),e);
    return;
  }
  letter.focus({preventScroll:true});
  const svg=letter.ownerSVGElement;
  pageDrag={letter,svg,id:e.pointerId,start:pagePoint(svg,e),initial:letterPosition(letter),...(window.RoughDrag?.begin(letter,e)||{})};
  pageReader.setPointerCapture(e.pointerId);
});
pageReader.addEventListener('pointermove',e=>{
  if(frameDrag?.id===e.pointerId){moveFrame(e);return}
  if(artDrag?.id===e.pointerId){const pt=pagePoint(artDrag.svg,e);setZoom(artDrag.group,{...artDrag.z0,dx:artDrag.z0.dx+pt.x-artDrag.start.x,dy:artDrag.z0.dy+pt.y-artDrag.start.y});return}
  if(tailDrag?.id===e.pointerId){
    const {art,meta,start,end}=tailDrag,point=pagePoint(art,e);
    tailDrag.offset={x:Math.round(end.x+point.x-start.x-meta.cx),y:Math.round(end.y+point.y-start.y-meta.cy)};
    showTail(art,meta,tailDrag.offset);
    return;
  }
  if(gapDrag?.id===e.pointerId){
    const next=clampGap(gapDrag.size+(e.clientY-gapDrag.clientY)*gapDrag.scale*2);
    resizeGap(gapDrag,next);
    return;
  }
  if(pageDrag?.id!==e.pointerId)return;
  const {svg,letter,start,initial}=pageDrag;
  const point=pagePoint(svg,e);
  let dx=point.x-start.x,dy=point.y-start.y;
  if(!pageDrag.moved&&Math.hypot(e.clientX-(pageDrag.cx??e.clientX),e.clientY-(pageDrag.cy??e.clientY))<3)return;  // 3px 안은 클릭
  pageDrag.moved=true;
  if(window.RoughDrag)[dx,dy]=window.RoughDrag.adjust(pageDrag,dx,dy,e);  // Shift: 가로·세로 고정, 맞춤선 붙기
  pageDrag.position={x:Math.round(initial.x+dx),y:Math.round(initial.y+dy)};
  moveLetter(letter,pageDrag.position);
  (pageDrag.multi||[]).forEach(m=>moveLetter(m.letter,{x:Math.round(m.initial.x+dx),y:Math.round(m.initial.y+dy)}));
});
pageReader.addEventListener('pointerup',e=>{
  if(materialDrag?.id===e.pointerId){finishMaterialLine(e);return}
  if(frameDrag?.id===e.pointerId){saveFrame();return}
  if(artDrag?.id===e.pointerId){const g=artDrag.group;artDrag=null;saveZoom(g);return}
  if(tailDrag?.id===e.pointerId){
    if(tailDrag.offset)saveLetter(tailDrag.letter,{tail:tailDrag.offset});
    tailDrag=null;
    return;
  }
  if(gapDrag?.id===e.pointerId){
    const changed=Number(gapDrag.gap.dataset.gapSize)!==gapDrag.size;
    if(changed)saveGap(gapDrag);
    gapDrag=null;
    if(changed&&hasLeadSounds())renderWebtoon();
    return;
  }
  if(pageDrag?.id!==e.pointerId)return;
  const pd=pageDrag;pageDrag=null;
  if(window.RoughDrag){window.RoughDrag.end(pd);return}
  if(pd.position)saveLetter(pd.letter,pd.position);
});
pageReader.addEventListener('lostpointercapture',e=>{
  if(materialDrag?.id===e.pointerId){materialDrag=null;return}
  if(frameDrag?.id===e.pointerId){showFrame(frameDrag.group,frameDrag.f0);frameDrag=null;return}
  if(artDrag?.id===e.pointerId){setZoom(artDrag.group,artDrag.z0);artDrag=null;return}
  if(tailDrag?.id===e.pointerId){
    showTail(tailDrag.art,tailDrag.meta,tailDrag.initial);
    tailDrag=null;
    return;
  }
  if(gapDrag?.id===e.pointerId){
    resizeGap(gapDrag,gapDrag.size);
    gapDrag=null;
    return;
  }
  if(pageDrag?.id!==e.pointerId)return;
  if(pageDrag.ended)return;
  moveLetter(pageDrag.letter,pageDrag.initial);(pageDrag.multi||[]).forEach(m=>moveLetter(m.letter,m.initial));window.RoughDrag?.hideGuides();
  pageDrag=null;
});
pageReader.addEventListener('keydown',e=>{
  const gap=e.target.closest('[data-page-gap]');
  if(pageEditing&&gap&&!gapDrag&&!pageDrag&&!tailDrag){
    const layout=gapLayout(gap),n=e.shiftKey?16:4;
    const value={ArrowUp:layout.size+n,ArrowDown:layout.size-n,Home:0,End:MAX_PAGE_GAP,Escape:Number(gap.dataset.gapBase)}[e.key];
    if(value!==undefined){
      e.preventDefault();
      resizeGap(layout,clampGap(value));
      saveGap(layout,e.key==='Escape');
      if(hasLeadSounds()){renderWebtoon();document.querySelector('#ws-'+layout.key.split(':')[0]+' [data-page-gap="'+gap.dataset.pageGap+'"]')?.focus({preventScroll:true})}
    }
    return;
  }
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  const letter=e.target.closest('[data-letter]');
  if(!pageEditing||!letter||!step||pageDrag||gapDrag||tailDrag)return;
  e.preventDefault();
  selectPageCut(letter.closest('[data-slot-index]'));
  const pos=letterPosition(letter),n=e.shiftKey?16:4;
  const handle=e.target.closest('[data-tail-handle]');
  if(handle){
    const art=handle.closest('[data-balloon]'),meta=JSON.parse(art.dataset.balloon);
    const {end}=balloonTail(meta,balloonTip(meta,pos.tail));
    const offset={x:end.x-meta.cx+n*step[0],y:end.y-meta.cy+n*step[1]};
    showTail(art,meta,offset);saveLetter(letter,{tail:offset});
    return;
  }
  const next={x:pos.x+n*step[0],y:pos.y+n*step[1]};
  moveLetter(letter,next);saveLetter(letter,next);
});
// ---------- 칸 프레임 끌기: 변 = 크기, 꼭짓점 = 모양 ----------
let frameDrag=null;
const framePts=f=>[[f.x,f.y],[f.x+f.w,f.y],[f.x+f.w,f.y+f.h],[f.x,f.y+f.h]].map((c,k)=>[c[0]+f.q[k][0],c[1]+f.q[k][1]]);
function showFrame(group,f){const pts=framePts(f),str=pts.map(q=>q.map(v=>v.toFixed(1)).join(',')).join(' ');
  group.querySelector('.page-frame')?.setAttribute('points',str);group.querySelector('clipPath polygon')?.setAttribute('points',str);
  const old=handlesOf(group);if(old){const sh=old.getAttribute('transform');old.outerHTML=frameHandles(pts,group.dataset.slotIndex,group.dataset.p);const nw=handlesOf(group);nw.classList.add('sel');if(sh)nw.setAttribute('transform',sh)}}
function handlesOf(group){return group.ownerSVGElement.querySelector(`[data-fh-for="${group.dataset.slotIndex}"]`)}
// 프레임 모양 모드: 컷을 더블클릭하면 켜짐(모퉁이를 하나씩 끌어 사선 칸). 꺼져 있으면 모퉁이 = 컷 확대·축소
let frameShapeKey=null;
function setFrameShape(key){frameShapeKey=key||null;markFrameShape();window.RoughWS?.renderCtx?.();if(key)window.RoughWS?.flash?.('프레임 모양 바꾸기 · 모퉁이를 하나씩 끌어요 · Esc 끝내기')}
// 프레임 기울기(°) — 양수 = 오른쪽이 내려감. 모퉁이를 안쪽으로만 옮겨 칸이 위아래 칸을 침범하지 않게
function frameAngles(g){const f=JSON.parse(g.dataset.frame),q=f.q||[[0,0],[0,0],[0,0],[0,0]],a=v=>Math.round(Math.atan(v/f.w)*180/Math.PI);
  return {top:q[1][1]>0?a(q[1][1]):q[0][1]>0?-a(q[0][1]):0,bot:q[3][1]<0?a(-q[3][1]):q[2][1]<0?-a(-q[2][1]):0}}
function setFrameAngles(top,bot){const g=pageReader.querySelector('[data-slot-index].sel');if(!g)return;const f=JSON.parse(g.dataset.frame);
  const d=x=>Math.min(f.h*.35,Math.abs(Math.tan(x*Math.PI/180)*f.w));const q=[[0,0],[0,0],[0,0],[0,0]];
  top=Math.max(-30,Math.min(30,Math.round(+top||0)));bot=Math.max(-30,Math.min(30,Math.round(+bot||0)));
  if(top>0)q[1][1]=Math.round(d(top));else if(top<0)q[0][1]=Math.round(d(top));
  if(bot>0)q[3][1]=-Math.round(d(bot));else if(bot<0)q[2][1]=-Math.round(d(bot));
  const set=pageSettings(true);if(!top&&!bot)delete set.quad;else set.quad=q;saveScenes();renderWebtoon();markFrameShape()}
function markFrameShape(){pageReader.querySelectorAll('.frame-handles').forEach(h=>{const g=h.ownerSVGElement?.querySelector(`[data-slot-index="${h.dataset.fhFor}"]`);h.classList.toggle('shape',!!g&&!!frameShapeKey&&pageKey(g)===frameShapeKey)})}
function startFrameDrag(group,fh,e){e.preventDefault();e.stopPropagation();selectPageCut(group);selectLetter(null);
  const f0=JSON.parse(group.dataset.frame);
  frameDrag={group,k:fh.dataset.fh,f0,f:structuredClone(f0),id:e.pointerId,start:pagePoint(group.ownerSVGElement,e),moved:false,shape:frameShapeKey===pageKey(group)};
  pageReader.setPointerCapture(e.pointerId)}
function moveFrame(e){const d=frameDrag,pt=pagePoint(d.group.ownerSVGElement,e),dx=pt.x-d.start.x,dy=pt.y-d.start.y,f0=d.f0,f=structuredClone(f0),MINW=80,MINH=60;
  if(d.k==='l'){f.x=Math.max(0,Math.min(f0.x+f0.w-MINW,f0.x+dx));f.w=f0.x+f0.w-f.x}
  else if(d.k==='r')f.w=Math.max(MINW,Math.min(W-f0.x,f0.w+dx));
  else if(d.k==='b')f.h=Math.max(MINH,f0.h+dy);
  else if(d.k==='t'){const lim=d.group.dataset.prev?-Number(d.group.dataset.prev.split(':')[1]):-f0.h;const ddy=Math.max(lim,Math.min(f0.h-MINH,dy));f.y=f0.y+ddy;f.h=f0.h-ddy}
  else if(!d.shape){// 모퉁이: 컷 전체를 비율대로 확대·축소(맞은편 모퉁이 고정)
    const r=d.k.includes('r'),b=d.k.includes('b'),sx=(f0.w+(r?dx:-dx))/f0.w,sy=(f0.h+(b?dy:-dy))/f0.h;
    let sc=Math.max(MINW/f0.w,MINH/f0.h,(sx+sy)/2);if(r)sc=Math.min(sc,(W-f0.x)/f0.w);else sc=Math.min(sc,(f0.x+f0.w)/f0.w);
    if(!b&&d.group.dataset.prev){const lim=-Number(d.group.dataset.prev.split(':')[1]);sc=Math.min(sc,(f0.h-lim)/f0.h)}
    f.w=Math.round(f0.w*sc);f.h=Math.round(f0.h*sc);if(!r)f.x=f0.x+f0.w-f.w;if(!b)f.y=f0.y+f0.h-f.h;
    f.q=f0.q.map(q=>q.map(v=>Math.round(v*sc)))}
  else{const n=['tl','tr','br','bl'].indexOf(d.k),c=[[f0.x,f0.y],[f0.x+f0.w,f0.y],[f0.x+f0.w,f0.y+f0.h],[f0.x,f0.y+f0.h]][n];
    const ax=Math.max(0,Math.min(W,c[0]+f0.q[n][0]+dx)),ay=c[1]+f0.q[n][1]+dy;f.q[n]=[Math.round(ax-c[0]),Math.round(ay-c[1])]}
  d.f=f;d.moved=Math.abs(dx)+Math.abs(dy)>1;showFrame(d.group,f)}
function saveFrame(){const d=frameDrag;frameDrag=null;if(!d.moved)return;const {f,f0,k,group}=d;
  const key=pageKey(group),scene=group.closest('section').dataset.pageScene,set=pageSettings(true,key);
  set.frame={x:Math.round(f.x),w:Math.round(f.w),h:Math.round(f.h)};
  if((k.length===2&&d.shape)||Array.isArray(set.quad))set.quad=f.q.map(q=>q.map(Math.round));
  // 윗변(또는 위쪽 모퉁이로 확대)을 끌면 바로 위 칸과의 간격을 그만큼 줄이거나 늘려 아랫변은 그대로
  if((k==='t'||(!d.shape&&(k==='tl'||k==='tr')))&&group.dataset.prev){const [ps,size]=group.dataset.prev.split(':').map(Number);pageSettings(true,scene+':'+ps).gap=clampGap(size+(f.y-f0.y))}
  saveScenes();renderWebtoon();markFrameShape()}
// ---------- 칸 안 그림 확대·이동 ----------
let artDrag=null,zoomTimer=0;const ZMAX=5;
function zoomOf(group){const z=pageView(pageKey(group))?.img;return {s:1,dx:0,dy:0,...z}}
function clampZoom(group,z){const f=JSON.parse(group.dataset.frame),s=Math.max(1,Math.min(ZMAX,z.s)),mx=f.w*(s-1)/2,my=f.h*(s-1)/2;
  return {s,dx:Math.max(-mx,Math.min(mx,z.dx)),dy:Math.max(-my,Math.min(my,z.dy))}}
function setZoom(group,z){z=clampZoom(group,z);const f=JSON.parse(group.dataset.frame),el=group.querySelector('[data-art]');
  const tf=zoomTf(z,f.x,f.y,f.w,f.h);if(tf)el.setAttribute('transform',tf.slice(12,-1));else el.removeAttribute('transform');
  group._z=z;if(pageSelection===pageKey(group))showZoom(z.s);return z}
function saveZoom(group){const z=group._z;if(!z)return;const set=pageSettings(true,pageKey(group));
  // 씬 글에 {확대 …}가 있으면 1배로 줄인 것도 남겨야 글 값이 다시 이기지 않음
  if(z.s<=1.001){if(RoughGrammar.fromText(pagePanel(pageKey(group)))?.img)set.img={s:1,dx:0,dy:0};else delete set.img}else set.img={s:+z.s.toFixed(3),dx:Math.round(z.dx),dy:Math.round(z.dy)};saveScenes()}
function startArtDrag(group,e){e.preventDefault();artDrag={group,svg:group.ownerSVGElement,z0:zoomOf(group),start:pagePoint(group.ownerSVGElement,e),id:e.pointerId};pageReader.setPointerCapture(e.pointerId)}
// 커서 아래 점이 그대로 있도록 확대
function zoomAt(group,s2,pt){const z=group._z||zoomOf(group),f=JSON.parse(group.dataset.frame),cx=f.x+f.w/2,cy=f.y+f.h/2;
  const c=pt||{x:cx+z.dx,y:cy+z.dy},k=s2/z.s;
  return setZoom(group,{s:s2,dx:c.x-cx-k*(c.x-cx-z.dx),dy:c.y-cy-k*(c.y-cy-z.dy)})}
pageReader.addEventListener('wheel',e=>{if(!pageEditing||!(e.ctrlKey||e.metaKey))return;const group=e.target.closest('[data-slot-index]');if(!group||cropKey!==pageKey(group))return;
  e.preventDefault();if(pageSelection!==pageKey(group))selectPageCut(group);
  const z=group._z||zoomOf(group);zoomAt(group,Math.max(1,Math.min(ZMAX,z.s*Math.exp(-e.deltaY*(Math.abs(e.deltaY)<20?.012:.002)))),pagePoint(group.ownerSVGElement,e));
  clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>saveZoom(group),300)},{passive:false});
// 확대할 수 있는 순간(고른 컷의 그림 위에 마우스가 있을 때) 커서 옆에 안내 말풍선
const zoomTip=document.createElement('div');zoomTip.className='zoomtip';zoomTip.setAttribute('role','tooltip');zoomTip.hidden=true;
const MODK=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent)?'⌘':'Ctrl';
zoomTip.innerHTML=`<kbd>${MODK}</kbd> + 휠로 이미지를 확대하거나 축소할 수 있어요`;document.body.appendChild(zoomTip);
let tipQuiet=false;
function hideTip(){zoomTip.hidden=true}
pageReader.addEventListener('pointermove',e=>{
  const art=e.pointerType==='mouse'&&pageEditing&&!tipQuiet&&!(artDrag||frameDrag||pageDrag||gapDrag||tailDrag)&&!e.target.closest('[data-letter]')&&e.target.closest('[data-slot-index].sel [data-art]');
  if(!art){hideTip();return}
  const gk=pageKey(art.closest('[data-slot-index]')),crop=cropKey===gk,shape=frameShapeKey===gk,tipMode=crop?'crop':shape?'shape':'enter';
  if(zoomTip.dataset.mode!==tipMode){zoomTip.dataset.mode=tipMode;zoomTip.innerHTML=crop?`<kbd>${MODK}</kbd> + 휠로 확대·축소 · 끌어서 이동 · <kbd>Esc</kbd> 끝내기`:shape?'모퉁이를 하나씩 끌어 프레임 모양을 바꿔요 · <kbd>Esc</kbd> 끝내기':'더블클릭하면 프레임 모양을 바꿀 수 있어요'}
  zoomTip.hidden=false;
  const x=Math.min(e.clientX+10,innerWidth-zoomTip.offsetWidth-8),y=Math.min(e.clientY+24,innerHeight-zoomTip.offsetHeight-8);
  zoomTip.style.transform=`translate(${x}px,${y}px)`});
pageReader.addEventListener('pointerleave',()=>{hideTip();tipQuiet=false});
pageReader.addEventListener('pointerdown',hideTip,true);
// 한 번 확대하면 그 컷에서 마우스를 뗄 때까지 다시 띄우지 않음
pageReader.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){hideTip();tipQuiet=true}},{passive:true});
pageReader.addEventListener('pointerout',e=>{if(!e.relatedTarget?.closest?.('[data-slot-index].sel'))tipQuiet=false});
const zoomRange=$('#wzoom');
function showZoom(s){zoomRange.value=Math.round(s*100);$('#wzoomvalue').textContent=zoomRange.value+'%'}
const selGroup=()=>[...pageReader.querySelectorAll('[data-slot-index]')].find(g=>pageKey(g)===pageSelection);
zoomRange.addEventListener('input',()=>{const g=selGroup();if(g)zoomAt(g,zoomRange.value/100)});
zoomRange.addEventListener('change',()=>{const g=selGroup();if(g)saveZoom(g)});
$('#wzoomreset').addEventListener('click',()=>{const g=selGroup();if(!g)return;setZoom(g,{s:1,dx:0,dy:0});saveZoom(g)});
// 씬 전체 맞춤(#6): 고른 컷의 폭·좌우 위치 또는 아래 간격을 같은 씬의 다른 컷에 한 번에
function sceneGroups(si){return [...pageReader.querySelectorAll(`section[data-page-scene="${si}"] [data-slot-index]`)]}
$('#wfitw').addEventListener('click',()=>{if(!pageSelection)return;const si=pageSelection.split(':')[0],cur=sceneGroups(si).find(g=>pageKey(g)===pageSelection);if(!cur)return;const f0=JSON.parse(cur.dataset.frame);let n=0;
  for(const g of sceneGroups(si)){if(g===cur)continue;const f=JSON.parse(g.dataset.frame),set=pageSettings(true,pageKey(g));set.frame={x:Math.round(f0.x),w:Math.round(f0.w),h:Math.round(f.h)};delete set.quad;n++}
  saveScenes();renderWebtoon();toast(`${n}컷의 폭·좌우 위치를 맞췄어요 (Ctrl+Z로 되돌리기)`)});
$('#wfitgap').addEventListener('click',()=>{if(!pageSelection)return;const si=pageSelection.split(':')[0],gs=sceneGroups(si),cur=gs.find(g=>pageKey(g)===pageSelection);if(!cur)return;
  const size=pageSettings()?.gap??Number(pageReader.querySelector(`section[data-page-scene="${si}"] [data-page-gap][data-slot="${pageSelection.split(':')[1]}"]`)?.dataset.gapSize);
  if(!Number.isFinite(size)){toast('이 컷은 아래 간격이 없어요(씬 마지막 컷)');return}let n=0;
  gs.slice(0,-1).forEach(g=>{if(g===cur)return;pageSettings(true,pageKey(g)).gap=size;n++});
  saveScenes();renderWebtoon();toast(`${n}곳의 간격을 ${size}px로 맞췄어요 (Ctrl+Z로 되돌리기)`)});
// 시퀀스 템플릿(#31): 연속한 컷의 레이아웃 값(글·레퍼런스·식자 제외)을 저장해 다른 자리에 붙임
const TPL_KEYS=['frame','quad','gap','background','transition','transMid','transStop','bgImage','bgImageOp','materialLines','artMask','overlays'];
const tplLoad=()=>{try{return JSON.parse(localStorage.getItem('rough-seq-templates')||'[]')}catch(_){return[]}};
const tplSave=t=>{try{localStorage.setItem('rough-seq-templates',JSON.stringify(t))}catch(e){saveFail(e,'템플릿')}};
function refreshTpl(){const t=tplLoad();$('#wtplsel').innerHTML=t.length?t.map((x,i)=>`<option value="${i}">${esc(x.name)} · ${x.cuts.length}컷</option>`).join(''):'<option value="">저장한 템플릿 없음</option>';$('#wtplapply').disabled=!t.length}
refreshTpl();
$('#wtplsave').addEventListener('click',()=>{if(!pageSelection)return;const [si,slot]=pageSelection.split(':').map(Number),gs=sceneGroups(si),k0=gs.findIndex(g=>pageKey(g)===pageSelection);if(k0<0)return;
  const max=gs.length-k0,n=Math.round(+prompt(`이 컷부터 몇 컷을 저장할까요? (1~${max})`,Math.min(5,max)));if(!(n>=1))return;
  const name=prompt('템플릿 이름',`${sceneLabel(SCENES[si],si)} ${k0+1}~${k0+Math.min(n,max)}컷`);if(!name)return;
  const cuts=gs.slice(k0,k0+n).map(g=>{const e=pageSettings(false,pageKey(g))||{},f=JSON.parse(g.dataset.frame);const o={};TPL_KEYS.forEach(k=>{if(e[k]!=null)o[k]=structuredClone(e[k])});o.frame??={x:Math.round(f.x),w:Math.round(f.w),h:Math.round(f.h)};return o});
  const t=tplLoad();t.push({name,cuts,at:Date.now()});tplSave(t);refreshTpl();$('#wtplsel').value=t.length-1;toast(`템플릿 「${name}」을 저장했어요 · ${cuts.length}컷`)});
$('#wtplapply').addEventListener('click',()=>{if(!pageSelection)return;const tp=tplLoad()[+$('#wtplsel').value];if(!tp)return;const [si]=pageSelection.split(':').map(Number),gs=sceneGroups(si),k0=gs.findIndex(g=>pageKey(g)===pageSelection);if(k0<0)return;
  const tg=gs.slice(k0,k0+tp.cuts.length);tg.forEach((g,k)=>{const e=pageSettings(true,pageKey(g));TPL_KEYS.forEach(key=>delete e[key]);Object.assign(e,structuredClone(tp.cuts[k]))});
  saveScenes();renderWebtoon();toast(`「${tp.name}」을 ${tg.length}컷에 적용했어요${tg.length<tp.cuts.length?` (씬에 남은 컷이 ${tg.length}개라 나머지는 건너뜀)`:''} · Ctrl+Z로 되돌리기`,3000)});
$('#wframereset').addEventListener('click',()=>{if(!pageSelection)return;const set=pageSettings();if(set){delete set.frame;delete set.quad}saveScenes();renderWebtoon()});
function loadImg(src){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=src})}
async function saveWebtoon(){const st=t=>$('#wst').textContent=t;st('이미지 만드는 중');
  await loadPageMaterials();
  const items=[];for(let i=0;i<SCENES.length;i++){const ps=scenePanels(i);if(!ps.length)continue;const art=await RoughExport.inlineSceneSVG(i);
    items.push({i,im:await loadImg('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art.svg))})}
  if(!items.length){st('저장할 컷이 없어요');return}
  const LABEL=56,total=items.reduce((a,x)=>a+LABEL+x.im.height*W/x.im.width,0);
  const draw=(list,name)=>{const H=Math.round(list.reduce((a,x)=>a+LABEL+x.im.height*W/x.im.width,0));const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);let y=0;
    for(const x of list){g.fillStyle='#8a8f98';g.font='600 15px Pretendard, sans-serif';g.textAlign='center';g.fillText(sceneLabel(SCENES[x.i],x.i),W/2,y+34);y+=LABEL;const h=x.im.height*W/x.im.width;g.drawImage(x.im,0,y,W,h);y+=h}
    return new Promise(res=>c.toBlob(bl=>{download(name,URL.createObjectURL(bl));res()},'image/png'))};
  const base=(workTitle()||'webtoon').replace(/[\\/:*?"<>|]/g,'_');
  if(total<=30000){await draw(items,`${base}.png`);st('이미지로 저장했어요')}else{for(const x of items)await draw([x],`${base}-씬${x.i+1}.png`);st(`길어서 씬별 ${items.length}장으로 저장했어요`)}}

// ---------- 작업 파일: localStorage의 rough-* 설정(AI 키 제외) + IndexedDB 이미지(rough-refs)를 한 JSON으로 ----------
const PJ_SKIP=new Set(['rough-ai-key']);
async function saveProject(){const local={};for(let k=0;k<localStorage.length;k++){const key=localStorage.key(k);if(key.startsWith('rough-')&&!PJ_SKIP.has(key))local[key]=localStorage.getItem(key)}
  flushScenes();local['rough-scenes']=JSON.stringify(SCENES);local['rough-scene-cur']=String(SCUR);  // 기본 저장 공간이 차서 IndexedDB에만 있어도 빠지지 않게
  for(const r of (await idb.allDocs()))if(r.json&&r.id.startsWith('doc:rough-ep:')&&local[r.id.slice(4)]==null)local[r.id.slice(4)]=r.json;
  const images=(await idb.all()).filter(r=>!/^(snap|save):/.test(String(r.id)));
  const data={format:'rough-project',version:1,savedAt:new Date().toISOString(),title:workTitle(),scenes:SCENES.length,local,images};
  const base=(workTitle()||'webtoon').replace(/[\\/:*?"<>|]/g,'_'),blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  download(`${base}-${new Date().toISOString().slice(0,10)}.rough.json`,URL.createObjectURL(blob));
  toast(`작업 파일을 저장했어요 · 씬 ${SCENES.length}개 · 이미지 ${images.length}장 · ${(blob.size/1048576).toFixed(1)}MB`,3500)}
function loadProjectPick(){const f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=()=>f.files[0]&&loadProject(f.files[0]);f.click()}
async function loadProject(file){let d;try{d=JSON.parse(await file.text())}catch(_){toast('작업 파일을 읽지 못했어요');return}
  if(d?.format!=='rough-project'||!d.local){toast('러프 툴 작업 파일이 아니에요');return}
  if(!confirm(`「${d.title||'제목 없음'}」(${(d.savedAt||'').slice(0,16).replace('T',' ')} 저장 · 씬 ${d.scenes||'?'}개 · 이미지 ${(d.images||[]).length}장)으로 지금 작업을 바꿀까요?\n지금 작업은 사라지니 필요하면 먼저 '작업 파일 저장'을 해 두세요.`))return;
  window.ROUGH_NOSAVE=true;for(const r of await idb.allDocs())await idb.del(r.id);  // 불러온 원고가 다시 덮이지 않게
  try{const keep=localStorage.getItem('rough-ai-key');const old=[];for(let k=0;k<localStorage.length;k++){const key=localStorage.key(k);if(key.startsWith('rough-')&&!PJ_SKIP.has(key))old.push(key)}
    old.forEach(k=>localStorage.removeItem(k));for(const [k,v] of Object.entries(d.local))if(k.startsWith('rough-')&&!PJ_SKIP.has(k))localStorage.setItem(k,v);if(keep)localStorage.setItem('rough-ai-key',keep)}
  catch(e){saveFail(e,'작업 파일');return}
  for(const r of await idb.all())if(!/^(snap|save):/.test(String(r.id)))await idb.del(r.id);
  for(const r of d.images||[])if(r&&r.id)await idb.put(r);
  toast('불러왔어요. 화면을 다시 열어요');setTimeout(()=>location.reload(),600)}
// 이전 버전: 원고(씬·편집값)를 10분에 한 번 IndexedDB에 남김(회차마다 최근 30개). 이미지는 그대로 두고 원고만 되돌림
// 비교: 고른 버전과 지금을 나란히 그리고, 글이 바뀐 컷을 목록으로
let snapAt=0;
const epId=()=>window.RoughEpisodes?.cur?.id||'';
function autoSnapshot(force,label){const now=Date.now();if(!force&&now-snapAt<600000)return Promise.resolve();snapAt=now;
  const o={id:'snap:'+now,kind:'snap',at:now,ep:epId(),label:label||'',title:workTitle(),scenes:JSON.stringify(SCENES)};
  return idb.put(o).then(async()=>{const snaps=(await idb.all()).filter(r=>r.kind==='snap'&&(r.ep||'')===o.ep).sort((a,b)=>b.at-a.at);for(const r of snaps.slice(30))idb.del(r.id)})}
const snapSum=j=>{try{const a=JSON.parse(j);return `씬 ${a.length}개 · 컷 ${a.reduce((n,sc)=>n+sc.cuts.filter(c=>c.trim()).length,0)}개`}catch(_){return''}};
// 다른 원고를 잠깐 그려 보기: 지금 원고를 건드리지 않게 씬 목록을 바꿔 끼웠다가 되돌림
function renderScenesOf(arr){const keep=SCENES.slice(),keepCur=SCUR,keepCache=new Map(SP_CACHE);const out=[];
  try{SCENES.splice(0,SCENES.length,...arr);SCUR=-1;SP_CACHE.clear();SP_FRESH=null;
    arr.forEach((sc,i)=>{const ps=scenePanels(i);out.push(ps.length?sceneArt(i,ps,`v${i}_${Math.random().toString(36).slice(2,6)}_`,false).svg:'<p class="empty">컷 없음</p>')})}
  finally{SCENES.splice(0,SCENES.length,...keep);SCUR=keepCur;SP_CACHE.clear();keepCache.forEach((v,k)=>SP_CACHE.set(k,v));SP_FRESH=null}
  return out}
function diffScenes(oldArr,newArr){const rows=[],n=Math.max(oldArr.length,newArr.length);
  for(let i=0;i<n;i++){const A=oldArr[i]?.cuts||[],B=newArr[i]?.cuts||[],m=Math.max(A.length,B.length);
    for(let k=0;k<m;k++){const x=String(A[k]??'').trim(),y=String(B[k]??'').trim();if(x!==y)rows.push({i,k,kind:!x?'추가':!y?'삭제':'수정',x,y})}
    const ea=JSON.stringify(oldArr[i]?.pageEdits||[]),eb=JSON.stringify(newArr[i]?.pageEdits||[]);if(ea!==eb&&!rows.some(r=>r.i===i))rows.push({i,k:-1,kind:'편집',x:'',y:''})}
  return rows}
async function openCompare(r){let d=$('#cmpdlg');if(!d){d=document.createElement('dialog');d.id='cmpdlg';d.className='cmpdlg';document.body.appendChild(d)}
  const old=JSON.parse(r.scenes),A=renderScenesOf(old),B=SCENES.map((sc,i)=>{const ps=scenePanels(i);return ps.length?sceneArt(i,ps,`c${i}_`,false).svg:'<p class="empty">컷 없음</p>'});
  const rows=diffScenes(old,SCENES),cut=s=>esc(s.replace(/\s+/g,' ').slice(0,60));
  d.innerHTML=`<header><h3>버전 비교</h3><span class="hint">${new Date(r.at).toLocaleString()}${r.label?' · '+esc(r.label):''} ↔ 지금</span><button class="btn" data-cmp="restore">이 버전으로 되돌리기</button><button class="btn" data-cmp="x">닫기</button></header>
    <div class="cmpdiff">${rows.length?`<b>바뀐 곳 ${rows.length}</b><ul>${rows.slice(0,60).map(x=>`<li><i class="k-${x.kind}">${x.kind}</i>씬 ${x.i+1}${x.k>=0?` · ${x.k+1}컷`:' · 배치·식자'}${x.k>=0?`<span><s>${cut(x.x)}</s> → ${cut(x.y)}</span>`:''}</li>`).join('')}</ul>`:'<b>글은 같아요</b> · 배치·식자만 달라졌을 수 있어요'}</div>
    <div class="cmpcols"><div class="cmpcol" data-side="a"><h4>그때</h4>${A.map((svg,i)=>`<section><div class="scn">${esc(sceneLabel(old[i],i))}</div>${svg}</section>`).join('')}</div>
    <div class="cmpcol" data-side="b"><h4>지금</h4>${B.map((svg,i)=>`<section><div class="scn">${esc(sceneLabel(SCENES[i],i))}</div>${svg}</section>`).join('')}</div></div>`;
  const [ca,cb]=d.querySelectorAll('.cmpcol');let lock=false;const sync=(x,y)=>x.addEventListener('scroll',()=>{if(lock)return;lock=true;y.scrollTop=x.scrollTop/(x.scrollHeight-x.clientHeight||1)*(y.scrollHeight-y.clientHeight);requestAnimationFrame(()=>lock=false)});sync(ca,cb);sync(cb,ca);
  d.onclick=e=>{const b=e.target.closest('[data-cmp]');if(!b)return;if(b.dataset.cmp==='x'){d.close();return}if(b.dataset.cmp==='restore'){d.close();restoreSnap(r)}};
  d.showModal()}
async function restoreSnap(r){if(!confirm(`${new Date(r.at).toLocaleString()} 원고로 되돌릴까요? 지금 상태는 기록에 남겨 둬요.`))return;await autoSnapshot(true,'되돌리기 전');
  const arr=JSON.parse(r.scenes);SCENES.splice(0,SCENES.length,...arr);SCUR=Math.min(SCUR,SCENES.length-1);CUTS=SCENES[SCUR].cuts;saveScenes();renderSceneList();renderCuts();compute(true);if(VIEW==='webtoon')renderWebtoon();$('#histdlg')?.close();toast('이전 버전으로 되돌렸어요')}
async function openHistory(){const ep=epId(),snaps=(await idb.all()).filter(r=>r.kind==='snap'&&(!r.ep||r.ep===ep)).sort((a,b)=>b.at-a.at);
  let d=$('#histdlg');if(!d){d=document.createElement('dialog');d.id='histdlg';d.className='keydlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>이전 버전${window.RoughEpisodes?` · ${esc(RoughEpisodes.cur.title)}`:''}</h3><p class="hint">원고(씬·컷 글·편집값)를 10분에 한 번 이 브라우저에 남겨요(회차마다 최근 30개). 「비교」로 지금과 나란히 보고, 되돌리기 전에 지금 상태도 남겨 둬요. 컷 이미지는 바뀌지 않아요.</p>
    <div class="snapnow"><input id="snaplabel" placeholder="이름 (예: 1차 수정 전)" maxlength="30"><button class="btn" data-snapnow>지금 버전 남기기</button></div>
    ${snaps.length?`<ul class="histl">${snaps.map(r=>`<li><span>${new Date(r.at).toLocaleString()}${r.label?` · <b>${esc(r.label)}</b>`:''}<small>${esc(snapSum(r.scenes))}</small></span><button class="btn" data-cmpsnap="${r.id}">비교</button><button class="btn" data-snap="${r.id}">이 버전으로</button></li>`).join('')}</ul>`:'<p class="empty">아직 남은 기록이 없어요. 편집하면 10분마다 생겨요.</p>'}<div class="acts"><button class="btn" data-r="x">닫기</button></div>`;
  d.onclick=async e=>{if(e.target.closest('[data-r]')){d.close();return}
    if(e.target.closest('[data-snapnow]')){await autoSnapshot(true,$('#snaplabel').value.trim());toast('지금 버전을 남겼어요');openHistory();return}
    const c=e.target.closest('[data-cmpsnap]');if(c){const r=snaps.find(x=>x.id===c.dataset.cmpsnap);if(r)openCompare(r);return}
    const b=e.target.closest('[data-snap]');if(!b)return;const r=snaps.find(x=>x.id===b.dataset.snap);if(r)restoreSnap(r)};
  if(!d.open)d.showModal()}
window.RoughVersions={openHistory,openCompare,snapshot:autoSnapshot};

// ---------- 대사 교정(#19): 모든 씬의 대사·나레이션·효과음 줄을 한 화면에서 고치고, 찾아 바꾸기 ----------
// 줄 끝의 연출 지시 {…}는 post에 남겨 고쳐도 그대로
const PROOF_RE=[[/^(\s*(?:@\S+\s*)?(?:\([^)]*\)\s*)?["“])(.*?)(["”]\s*(?:\{[^{}\n]*\}\s*)*)$/,'대사'],[/^(\s*\[)(.*?)(\]\s*(?:\{[^{}\n]*\}\s*)*)$/,'나레이션'],[/^(\s*-{1,3})([^-].*?)(-{1,3}\s*(?:\{[^{}\n]*\}\s*)*)$/,'효과음']];
function proofLines(){const out=[];SCENES.forEach((sc,si)=>sc.cuts.forEach((c,ci)=>String(c).split('\n').forEach((l,li)=>{for(const [re,kind] of PROOF_RE){const m=l.match(re);if(m){out.push({si,ci,li,kind,pre:m[1],text:m[2],post:m[3],who:(l.match(/@(\S+)/)||[])[1]||''});break}}})));return out}
function openProof(){let d=$('#proofdlg');if(!d){d=document.createElement('dialog');d.id='proofdlg';d.className='proofdlg';document.body.appendChild(d)}
  const draw=()=>{const L=proofLines(),q=d.querySelector('#pfq')?.value||'';const over=SCENES.map(sc=>(sc.pageEdits||[]).reduce((n,e)=>n+Object.values(e?.letters||{}).filter(x=>typeof x?.text==='string').length,0));
    let last=-1;d.querySelector('.pfl').innerHTML=L.map((x,k)=>{const head=x.si!==last?`<li class="pfh">${esc(sceneLabel(SCENES[x.si],x.si))}${over[x.si]?` <small>· 편집 화면에서 직접 고친 문구 ${over[x.si]}개는 그 화면에서 우선해 보여요</small>`:''}</li>`:'';last=x.si;
      const hit=q&&x.text.includes(q);return head+`<li${hit?' class="hit"':''}><span class="pfk">${x.ci+1}컷 · ${x.kind}${x.who?' · '+esc(x.who):''}</span><input data-pf="${k}" value="${esc(x.text)}" spellcheck="true" lang="ko"></li>`}).join('')||'<li class="empty">대사·나레이션·효과음 줄이 없어요</li>';
    d.querySelector('#pfn').textContent=`${L.length}줄${q?` · "${q}" ${L.filter(x=>x.text.includes(q)).length}줄`:''}`;d._L=L};
  d.innerHTML=`<h3>대사 교정 <small id="pfn"></small></h3><div class="pfbar"><input id="pfq" placeholder="찾기"><input id="pfr" placeholder="바꿀 말"><button class="btn" data-pfall>모두 바꾸기</button></div><ul class="pfl"></ul><div class="acts"><span class="hint">칸을 고치면 바로 원고에 반영돼요 · Ctrl+Z로 되돌리기(편집 화면)</span><button class="btn dark" data-r="x">닫기</button></div>`;
  draw();
  d.addEventListener('change',e=>{const i=e.target.closest('[data-pf]');if(!i)return;const x=d._L[+i.dataset.pf],sc=SCENES[x.si],lines=String(sc.cuts[x.ci]).split('\n');lines[x.li]=x.pre+i.value.replace(/\n/g,' ')+x.post;sc.cuts[x.ci]=lines.join('\n');if(x.si===SCUR)CUTS=sc.cuts;saveScenes();d._dirty=true;draw()});
  d.querySelector('#pfq').addEventListener('input',draw);
  d.addEventListener('click',e=>{if(e.target.closest('[data-r]')){d.close();return}if(!e.target.closest('[data-pfall]'))return;const q=$('#pfq').value,r=$('#pfr').value;if(!q)return;let n=0;
    for(const x of d._L){if(!x.text.includes(q))continue;const sc=SCENES[x.si],lines=String(sc.cuts[x.ci]).split('\n');lines[x.li]=x.pre+x.text.split(q).join(r)+x.post;sc.cuts[x.ci]=lines.join('\n');n++}
    if(n){CUTS=SCENES[SCUR].cuts;saveScenes();d._dirty=true}toast(`${n}줄을 바꿨어요`);draw()});
  d.onclose=()=>{if(d._dirty){d._dirty=false;renderCuts();compute(false);if(VIEW==='webtoon')renderWebtoon()}};
  d.showModal();d.querySelector('#pfq').focus()}
$('#wproof').addEventListener('click',openProof);

// ---------- 연재용 분할 내보내기: 폭·한 장 최대 높이·형식을 정해 여러 장(ZIP)으로. 씬 제목 없이 이어 붙이고, 컷 사이 여백(한 줄이 모두 같은 색)에서 자름 ----------
const SLICE_DEF={w:690,h:1280,fmt:'jpg',q:92,gap:0,title:false,smart:true};
function sliceOpts(){try{return{...SLICE_DEF,...JSON.parse(localStorage.getItem('rough-slice')||'{}')}}catch(_){return{...SLICE_DEF}}}
function openSliceDialog(){const o=sliceOpts();let d=$('#slicedlg');if(!d){d=document.createElement('dialog');d.id='slicedlg';d.className='keydlg';document.body.appendChild(d)}
  d.innerHTML=`<h3>연재용 분할 내보내기</h3><p class="hint">연재처 규격(폭·한 장 최대 높이)에 맞춰 넣어 주세요. 결과는 순서대로 이름 붙은 이미지 ZIP이에요.</p>
  <div class="slicef"><label>폭(px)<input type="number" name="w" min="300" max="2000" step="10" value="${o.w}"></label>
  <label>한 장 최대 높이(px)<input type="number" name="h" min="300" max="20000" step="10" value="${o.h}"></label>
  <label>형식<select name="fmt"><option value="jpg"${o.fmt==='jpg'?' selected':''}>JPG</option><option value="png"${o.fmt==='png'?' selected':''}>PNG</option></select></label>
  <label>JPG 품질<input type="number" name="q" min="50" max="100" value="${o.q}"></label>
  <label>씬 사이 간격(px)<input type="number" name="gap" min="0" max="3000" step="10" value="${o.gap}"></label>
  <label class="chk"><input type="checkbox" name="smart"${o.smart?' checked':''}> 컷 사이 여백에서 자르기(그림·말풍선을 가르지 않게)</label>
  <label class="chk"><input type="checkbox" name="title"${o.title?' checked':''}> 씬 제목 넣기(검수본용)</label></div>
  <p class="hint" id="slicest"></p><div class="acts"><button class="btn" data-r="x">닫기</button><button class="btn dark" data-r="go">내보내기</button></div>`;
  d.onclick=async e=>{const r=e.target.closest('[data-r]')?.dataset.r;if(!r)return;if(r==='x'){d.close();return}
    const f=k=>d.querySelector(`[name=${k}]`),num=(k,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(+f(k).value||SLICE_DEF[k])));
    const opt={w:num('w',300,2000),h:num('h',300,20000),fmt:f('fmt').value,q:num('q',50,100),gap:num('gap',0,3000),smart:f('smart').checked,title:f('title').checked};
    try{localStorage.setItem('rough-slice',JSON.stringify(opt))}catch(_){}
    const st=t=>{$('#slicest').textContent=t;$('#wst').textContent=t};e.target.disabled=true;
    try{await exportSlices(opt,st)}catch(err){console.error(err);st('내보내기 실패: '+(err.message||err))}finally{e.target.disabled=false}};
  d.showModal()}
// 한 줄이 모두 같은 색(±6)인지
function rowFlat(data,w,y){const i0=y*w*4,r=data[i0],g=data[i0+1],b=data[i0+2];for(let x=1;x<w;x++){const i=i0+x*4;if(Math.abs(data[i]-r)>6||Math.abs(data[i+1]-g)>6||Math.abs(data[i+2]-b)>6)return false}return true}
async function exportSlices(o,st){st('이미지 만드는 중');await loadPageMaterials();
  const items=[];for(let i=0;i<SCENES.length;i++){if(!scenePanels(i).length)continue;st(`씬 ${i+1}/${SCENES.length} 그리는 중`);const art=await RoughExport.inlineSceneSVG(i);
    items.push({i,im:await loadImg('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art.svg))})}
  if(!items.length){st('저장할 컷이 없어요');return}
  // 전체 세로 배치(출력 좌표)
  const LABEL=o.title?Math.round(56*o.w/W):0;let y=0;const lay=items.map((x,k)=>{if(k)y+=o.gap;const t=y;y+=LABEL;const h=Math.round(x.im.height*o.w/x.im.width),it={...x,t,y,h};y+=h;return it});const total=y;
  const paint=(g,y0,hh)=>{g.fillStyle='#fff';g.fillRect(0,0,o.w,hh);
    for(const x of lay){if(x.y+x.h<y0&&x.t+LABEL<y0)continue;if(x.t>y0+hh)break;
      if(LABEL){g.fillStyle='#8a8f98';g.font=`600 ${Math.round(15*o.w/W)}px Pretendard, sans-serif`;g.textAlign='center';g.fillText(sceneLabel(SCENES[x.i],x.i),o.w/2,x.t-y0+LABEL*0.6)}
      g.drawImage(x.im,0,x.y-y0,o.w,x.h)}};
  const files=[],ext=o.fmt==='png'?'png':'jpg',type=o.fmt==='png'?'image/png':'image/jpeg',base=(workTitle()||'webtoon').replace(/[\\/:*?"<>|]/g,'_');
  let y0=0,n=0,hard=0;
  while(y0<total){let hh=Math.min(o.h,total-y0);const c=document.createElement('canvas');c.width=o.w;c.height=hh;const g=c.getContext('2d');paint(g,y0,hh);
    if(o.smart&&y0+hh<total){const data=g.getImageData(0,0,o.w,hh).data,lo=Math.floor(hh*0.4);let cut=-1;
      for(let yy=hh-1;yy>=lo;yy--)if(rowFlat(data,o.w,yy)){cut=yy+1;break}
      // 아래쪽 60% 안에 여백이 없으면(키 큰 컷) 더 위의 여백까지 봄: 장이 짧아져도 그림을 가르지 않는 쪽이 우선
      if(cut<0)for(let yy=lo-1;yy>=Math.floor(hh*0.05);yy--)if(rowFlat(data,o.w,yy)){cut=yy+1;break}
      if(cut>0&&cut<hh){const c2=document.createElement('canvas');c2.width=o.w;c2.height=cut;c2.getContext('2d').drawImage(c,0,0);hh=cut;c.width=0;
        files.push({name:`${base}_${String(++n).padStart(3,'0')}.${ext}`,data:new Uint8Array(await (await new Promise(r=>c2.toBlob(r,type,o.q/100))).arrayBuffer())});y0+=hh;st(`${n}장째 · ${Math.round(y0/total*100)}%`);continue}
      if(cut!==hh)hard++}
    files.push({name:`${base}_${String(++n).padStart(3,'0')}.${ext}`,data:new Uint8Array(await (await new Promise(r=>c.toBlob(r,type,o.q/100))).arrayBuffer())});y0+=hh;st(`${n}장째 · ${Math.round(y0/total*100)}%`)}
  const z=await RoughExport._zip(files);download(`${base}-연재용-${o.w}x${o.h}.zip`,URL.createObjectURL(z));
  st(`${n}장으로 나눠 저장했어요 · 전체 ${o.w}×${total}px${hard?` · 한 장 높이보다 긴 컷이라 그림 위에서 자른 곳 ${hard}군데`:''}`);return{n,total,hard,names:files.map(f=>f.name)}}

// ---------- 저장(임시 보관함)·초기화 ----------
// 저장: 지금 작업(씬·편집값·캐릭터·세계관·구성·작업 제목 등 rough-* 값)을 이름 붙여 이 브라우저에 보관. 그림 파일은 그대로 두고 가리키는 값만
// 불러오기 전·초기화 전에는 지금 상태를 자동으로 한 칸 보관해 되돌릴 수 있게
function workLocal(){flushScenes();const local={};for(let k=0;k<localStorage.length;k++){const key=localStorage.key(k);if(key.startsWith('rough-')&&!PJ_SKIP.has(key)&&!/^rough-(theme|coach|view)$/.test(key))local[key]=localStorage.getItem(key)}
  local['rough-scenes']=JSON.stringify(SCENES);local['rough-scene-cur']=String(SCUR);return local}
async function saveDraft(name){const now=Date.now(),title=workTitle();
  const o={id:'save:'+now,kind:'save',at:now,name:name||`${title||'작업'} · ${new Date(now).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}`,title,sum:snapSum(JSON.stringify(SCENES))+` · 인물 ${CHARS.length}명`,local:workLocal()};
  await idb.put(o);return o}
async function loadDraft(r){if(!confirm(`「${r.name}」을(를) 불러올까요?\n지금 작업은 '불러오기 전'으로 보관함에 남겨 둬요.`))return;
  await saveDraft('불러오기 전 · 자동 보관');window.ROUGH_NOSAVE=true;
  for(const d of await idb.allDocs())await idb.del(d.id);  // IndexedDB에 남은 원고 사본이 다시 덮지 않게
  const keep=localStorage.getItem('rough-ai-key'),old=[];for(let k=0;k<localStorage.length;k++){const key=localStorage.key(k);if(key.startsWith('rough-')&&!PJ_SKIP.has(key)&&!/^rough-(theme|coach|view)$/.test(key))old.push(key)}
  old.forEach(k=>localStorage.removeItem(k));for(const [k,v] of Object.entries(r.local||{}))localStorage.setItem(k,v);if(keep)localStorage.setItem('rough-ai-key',keep);
  toast('불러왔어요. 화면을 다시 열어요');setTimeout(()=>location.reload(),500)}
async function openDrafts(){let d=$('#draftdlg');if(!d){d=document.createElement('dialog');d.id='draftdlg';d.className='keydlg draftdlg';document.body.appendChild(d)}
  const list=(await idb.all()).filter(r=>r.kind==='save').sort((a,b)=>b.at-a.at);
  d.innerHTML=`<h3>저장</h3><p>지금 작업을 이 브라우저 보관함에 저장해요. 씬·편집값·캐릭터·세계관·구성까지 함께. 다른 기기로 옮길 땐 내보내기의 '작업 파일 저장'.</p>
    <div class="drnew"><input id="drname" placeholder="이름 (비우면 날짜로)" aria-label="저장 이름"><button class="btn dark" data-dr="save">지금 저장</button></div>
    <h4 class="drh">보관함 <small>${list.length}개</small></h4>
    <ol class="drl">${list.length?list.map(r=>`<li><div><b>${esc(r.name)}</b><small>${new Date(r.at).toLocaleString('ko-KR')} · ${esc(r.sum||'')}</small></div><button class="btn" data-dr="load" data-id="${r.id}">불러오기</button><button class="link" data-dr="del" data-id="${r.id}">삭제</button></li>`).join(''):'<li class="empty">아직 저장한 작업이 없어요</li>'}</ol>
    <div class="acts"><button class="btn" data-dr="x">닫기</button></div>`;
  d.onclick=async e=>{const b=e.target.closest('[data-dr]');if(!b)return;const k=b.dataset.dr,r=list.find(x=>x.id===b.dataset.id);
    if(k==='x'){d.close();return}
    if(k==='save'){const o=await saveDraft($('#drname').value.trim());toast(`「${o.name}」 저장했어요`);openDrafts();return}
    if(k==='load'&&r){d.close();loadDraft(r);return}
    if(k==='del'&&r){if(!confirm(`「${r.name}」을(를) 보관함에서 지울까요?`))return;await idb.del(r.id);openDrafts()}};
  if(!d.open)d.showModal();setTimeout(()=>$('#drname')?.focus(),0)}
async function resetAll(){if(!confirm('작업 전체를 처음 상태로 비울까요?\n씬·편집값·캐릭터·세계관·구성이 모두 비워져요. 지금 상태는 저장 보관함에 \'초기화 전\'으로 남겨 둬요.'))return;
  await saveDraft('초기화 전 · 자동 보관');window.ROUGH_NOSAVE=true;
  for(const d of await idb.allDocs())await idb.del(d.id);
  try{localStorage.setItem('rough-scenes',JSON.stringify([{id:'s'+Date.now(),title:'씬 1',cuts:[''],pageEdits:[]}]));localStorage.setItem('rough-scene-cur','0');
    localStorage.setItem('rough-chars','[]');localStorage.setItem('rough-world',JSON.stringify({name:'',genre:'',era:'',tone:'',summary:'',detail:'',tags:''}));localStorage.setItem('rough-lore','[]');
    ['rough-composition-v1','rough-ai-nai','rough-work-title','rough-art-gen','rough-nai-tags'].forEach(k=>localStorage.removeItem(k))}catch(e){saveFail(e,'초기화');return}
  toast('처음 상태로 비웠어요. 화면을 다시 열어요 · 저장 보관함에서 되돌릴 수 있어요',2400);setTimeout(()=>location.reload(),600)}
$('#wdraft')?.addEventListener('click',openDrafts);$('#wreset')?.addEventListener('click',resetAll);
// 러프 툴 본체 5/6 — 편집 보강: 목차 트리·속성·실행 취소·저장 표시
// 원본 조각: tools/build_app.py가 6개를 순서대로 이어 rough/app.js를 만듦(사이트는 app.js 하나를 실음 — 조각끼리 불러올 때 서로 부르는 곳이 많아 따로 싣지 않음)
// ---------- 편집 화면 보강: 목차 트리 · 속성 패널 · 실행 취소 · 자동 저장 표시 (포스타입·노션 에디터 참고) ----------
function editTree(){const el=$('#wtoc');if(!el)return;const groups=[...pageReader.querySelectorAll('[data-slot-index]')];const by={};
  groups.forEach(g=>{const sc=+g.closest('section').dataset.pageScene;(by[sc]||=[]).push(g)});
  el.innerHTML=SCENES.map((sc,i)=>{const ps=scenePanels(i),gs=by[i]||[];
    return `<a class="tsc" href="#ws-${i}" data-toc="${i}">${esc(sceneLabel(sc,i))}</a>`+gs.map(g=>{const k=pageKey(g),p=ps[+g.dataset.p]||{};const has=!!cutImg(i,+g.dataset.p,p);
      return `<button class="tcut" data-tcut="${esc(k)}" aria-current="${k===pageSelection}"><i class="${has?'on':''}" title="${has?'이미지 등록됨':'러프'}"></i>${+g.dataset.p+1}컷<small>${esc(p.shot||'')}</small></button>`}).join('')}).join('')}
const isEffectLetter=letter=>/^(?:effect|material)-/.test(letter.dataset.letter);
const materialCatalog=window.RoughMaterials;
const materialSearch=$('#wmaterial-search'),materialQuery=$('#wmaterial-query');
const materialResult=$('#wmaterial-result'),materialVariants=$('#wmaterial-variants');
let materialMode='',materialDrag=null,materialRows=[],materialRefresh=0;
let materialFavorites;
try{materialFavorites=new Set(JSON.parse(localStorage.getItem('rough-material-favorites')||'[]'))}
catch{materialFavorites=new Set()}
const materialStatus=message=>{$('#wmaterial-status').textContent=message};
const materialLabel={A:'흰 테두리',B:'계단형',C:'가는 펜선',D:'컷 전 선행음'};
function hasLeadSounds(){
  return SCENES.some(sc=>sc.pageEdits.some(edit=>Object.values(edit?.letters||{}).some(item=>item.materialVariant==='D')));
}
async function loadPageMaterials(){
  materialRows=await materialCatalog.ready();
  const used=new Map();
  SCENES.forEach((sc,scene)=>{
    scenePanels(scene).forEach((p,i)=>{
      const edit=sc.pageEdits[cutSlot(p,i)],add=(word,key)=>{
        const entry=materialCatalog.find(edit?.letters?.[key]?.text??word);
        if(entry)used.set(entry.id+'|'+(edit?.letters?.[key]?.materialVariant||'A'),[entry,edit?.letters?.[key]?.materialVariant||'A']);
      };
      p.sfx?.forEach((word,n)=>add(word,'effect-'+n));
      edit?.materialSounds?.forEach(item=>add(item.text,'material-'+item.id));
    });
  });
  // 원고에 쓴 타입 그림만(타입 바꾸기 버튼을 열 때 나머지를 받음)
  await Promise.all([...used.values()].map(([entry,variant])=>materialCatalog.load(entry,variant).catch(()=>{})));
}
function refreshPageMaterials(){
  const ticket=++materialRefresh;
  loadPageMaterials().then(()=>{
    if(ticket!==materialRefresh||VIEW!=='webtoon')return;
    filterMaterials();
    if(!(materialDrag||frameDrag||artDrag||pageDrag||gapDrag||tailDrag)&&PATS.length)renderWebtoon();
    else refreshSelectedMaterial();
  }).catch(()=>materialStatus('소재를 불러오지 못했어요. 다시 편집 탭을 열어 주세요.'));
}
function filterMaterials(){
  const query=materialQuery.value.normalize('NFKC').trim();
  const previous=materialResult.value;
  const starred=$('#wmaterial-starred').checked;
  const choices=materialRows.filter(row=>(!starred||materialFavorites.has(row.id))&&
    (!query||row.word.normalize('NFKC').includes(query)||row.category.includes(query)));
  materialResult.replaceChildren(...choices.map(row=>new Option(row.word+' · '+row.category,row.id)));
  if(choices.some(row=>row.id===previous))materialResult.value=previous;
  refreshMaterialFavorite();
}
function refreshMaterialFavorite(){
  const id=materialResult.value,star=materialFavorites.has(id),button=$('#wmaterial-fav');
  button.setAttribute('aria-pressed',star);
  button.textContent=star?'★ 즐겨찾기':'☆ 즐겨찾기';
  button.disabled=!id;
  $('#wmaterial-add').disabled=!id;
}
$('#wmaterial-import').addEventListener('click',()=>$('#wmaterial-zip').click());
$('#wmaterial-zip').addEventListener('change',async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  const button=$('#wmaterial-import');button.disabled=true;
  materialStatus('효과음 ZIP을 읽는 중이에요.');
  try{
    materialRows=await materialCatalog.install(file);
    await loadPageMaterials();
    if(VIEW==='webtoon'){filterMaterials();renderWebtoon();materialSearch.open=true}
    materialStatus(materialRows.length+'개 효과음을 불러왔어요.');
  }catch(error){materialStatus(error?.message||'효과음 ZIP을 불러오지 못했어요.')}
  finally{button.disabled=false}
});
materialQuery.addEventListener('input',filterMaterials);
$('#wmaterial-starred').addEventListener('change',filterMaterials);
materialResult.addEventListener('change',refreshMaterialFavorite);
$('#wmaterial-fav').addEventListener('click',()=>{
  const id=materialResult.value;if(!id)return;
  if(materialFavorites.has(id))materialFavorites.delete(id);else materialFavorites.add(id);
  try{localStorage.setItem('rough-material-favorites',JSON.stringify([...materialFavorites]))}catch{}
  filterMaterials();
});
$('#wmaterial-add').addEventListener('click',async()=>{
  const entry=materialCatalog.entry(materialResult.value),key=pageSelection;
  if(!entry||!key)return;
  try{await materialCatalog.load(entry)}catch{materialStatus('효과음 이미지를 불러오지 못했어요.');return}
  if(VIEW!=='webtoon'||pageSelection!==key||!pageEditing)return;
  const settings=pageSettings(true,key);
  const id=crypto.randomUUID();
  (settings.materialSounds||=[]).push({id,text:entry.word});
  saveScenes();renderWebtoon();
  const letter=pageReader.querySelector('[data-letter="material-'+id+'"]');
  if(letter)selectLetter(letter);
  materialStatus(entry.word+' 효과음을 넣었어요.');
});
async function refreshSelectedMaterial(){
  const selected=selectedLetter;
  materialVariants.hidden=true;
  $('#wmaterial-remove-sfx').hidden=!selected?.dataset.letter.startsWith('material-');
  if(!selected||!isEffectLetter(selected))return;
  try{
    if(!materialRows.length)materialRows=await materialCatalog.ready();
    if(selected!==selectedLetter)return;
    const entry=materialCatalog.find(selected.dataset.letterText);
    if(!entry)return;
    await materialCatalog.load(entry);
    if(selected!==selectedLetter)return;
    const current=letterPosition(selected).materialVariant||'A';
    materialVariants.innerHTML=materialCatalog.variants.map(v=>{
      const art=materialCatalog.image(entry,v);
      return `<button class="btn sm" type="button" data-material-variant="${v}" aria-pressed="${current===v}"><img src="${art.src}" alt=""><small>${v} · ${materialLabel[v]}</small></button>`;
    }).join('');
    materialVariants.hidden=false;
  }catch{materialStatus('시안 이미지를 불러오지 못했어요.')}
}
materialVariants.addEventListener('click',e=>{
  const variant=e.target.closest('[data-material-variant]')?.dataset.materialVariant;
  if(!variant||!selectedLetter||!isEffectLetter(selectedLetter))return;
  saveLetter(selectedLetter,{materialVariant:variant});
  renderWebtoon();
  materialStatus(variant==='D'?'효과음을 컷 앞 여백에 넣었어요.':'효과음 시안을 바꿨어요.');
});
$('#wmaterial-remove-sfx').addEventListener('click',()=>{
  const key=selectedLetter?.dataset.letter,settings=pageSelection&&pageSettings();
  if(!key?.startsWith('material-')||!settings?.materialSounds)return;
  settings.materialSounds=settings.materialSounds.filter(item=>'material-'+item.id!==key);
  if(settings.letters)delete settings.letters[key];
  selectLetter(null);saveScenes();renderWebtoon();
});
function armMaterialLine(kind){
  materialMode=kind;
  if(kind)pageReader.dataset.materialMode=kind;else delete pageReader.dataset.materialMode;
  document.querySelectorAll('[data-material-line]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.materialLine===kind)));
  materialStatus(kind==='focus'?'컷 안에서 강조할 지점을 누르세요.':kind==='speed'?'컷 안에서 움직임 방향으로 드래그하세요.':'');
  if(kind&&matchMedia('(max-width:760px)').matches){
    $('#wtools').classList.remove('open');$('#wsheet').setAttribute('aria-expanded','false');
  }
}
document.querySelectorAll('[data-material-line]').forEach(button=>button.addEventListener('click',()=>{
  const kind=button.dataset.materialLine;
  armMaterialLine(materialMode===kind?'':kind);
}));
function startMaterialLine(e){
  const group=e.target.closest('[data-slot-index]');
  if(!group)return;
  const frame=JSON.parse(group.dataset.frame),point=pagePoint(group,e);
  if(point.x<frame.x||point.x>frame.x+frame.w||point.y<frame.y||point.y>frame.y+frame.h)return;
  e.preventDefault();
  selectPageCut(group);selectLetter(null);
  materialDrag={id:e.pointerId,group,frame,point,kind:materialMode};
  pageReader.setPointerCapture(e.pointerId);
}
function finishMaterialLine(e){
  const {group,frame,point,kind}=materialDrag;
  materialDrag=null;
  const end=pagePoint(group,e),dx=end.x-point.x,dy=end.y-point.y;
  if(kind==='speed'&&Math.hypot(dx,dy)<8){materialStatus('방향을 표시할 만큼 더 길게 끌어 주세요.');return}
  const settings=pageSettings(true,pageKey(group));
  const lines=(settings.materialLines||={}),current=lines[kind];
  lines[kind]={kind,x:(point.x-frame.x)/frame.w,y:(point.y-frame.y)/frame.h,
    angle:Math.atan2(dy,dx),color:current?.color||'#27211e',density:current?.density||50};
  $('#wmaterial-line-kind').value=kind;
  saveScenes();armMaterialLine('');renderWebtoon();
  // 한 번 넣으면 선택 도구로 돌아감(도구가 남아 있어 다음 클릭마다 효과선이 또 들어가던 문제)
  window.RoughWS?.setTool?.('select');
  materialStatus(kind==='focus'?'집중선을 넣었어요.':'속도선을 넣었어요.');
}
function showMaterialLine(){
  const lines=pageSelection&&pageView()?.materialLines;
  const existing=Object.keys(lines||{}),select=$('#wmaterial-line-kind');
  $('#wmaterial-line-edit').hidden=!existing.length;
  if(!existing.length)return;
  [...select.options].forEach(o=>o.disabled=!existing.includes(o.value));
  if(!existing.includes(select.value))select.value=existing[0];
  $('#wmaterial-color').value=lines[select.value].color;
  $('#wmaterial-density').value=lines[select.value].density;
}
$('#wmaterial-line-kind').addEventListener('change',showMaterialLine);
for(const prop of ['color','density']){
  $('#wmaterial-'+prop).addEventListener('change',e=>{
    const kind=$('#wmaterial-line-kind').value,line=pageSelection&&pageView()?.materialLines?.[kind]&&pageAdopt('materialLines').materialLines[kind];
    if(!line)return;
    line[prop]=prop==='density'?Number(e.target.value):e.target.value;
    saveScenes();renderWebtoon();
  });
}
$('#wmaterial-delete').addEventListener('click',()=>{
  // 글에서 나온 효과선도 같이 지우도록 레이어 Delete와 같은 길로
  if(!pageSelection||!pageView()?.materialLines)return;const kd=$('#wmaterial-line-kind').value;
  if(window.RoughWS?.deletePart){RoughWS.deletePart(pageSelection,'line:'+kd);return}
  const lines=pageSettings()?.materialLines;if(lines){delete lines[kd];saveScenes();renderWebtoon()}
});
function inspector(){const L=!!selectedLetter,C=!!pageSelection;$('#wsec-letter').hidden=!L;$('#wsec-cut').hidden=!C;$('#wempty').hidden=L;
  $('#wmaterials').hidden=!pageEditing||!C;materialSearch.hidden=!C||!materialRows.length;showMaterialLine();
  $('#wsheett').textContent=L?`에셋 · ${$('#wlettertextlabel').textContent.replace(' 문구','')}`:C?`에셋 · ${pageCut.selectedOptions[0]?.textContent||'컷'}`:'에셋';if(L&&matchMedia('(max-width:760px)').matches){$('#wtools').classList.add('open');$('#wsheet').setAttribute('aria-expanded','true')}
  document.querySelectorAll('#wtoc .tcut').forEach(b=>b.setAttribute('aria-current',b.dataset.tcut===pageSelection))}
{const _sl=selectLetter;selectLetter=function(...a){const r=_sl(...a);inspector();refreshSelectedMaterial();return r}}
{const _sc=selectPageCut;selectPageCut=function(...a){const r=_sc(...a);inspector();return r}}
{const _rw=renderWebtoon;renderWebtoon=function(...a){const r=_rw(...a);editTree();inspector();return r}}
$('#wlayers').addEventListener('click',()=>{const o=$('#v-webtoon').classList.toggle('showlayers');$('#wlayers').setAttribute('aria-expanded',o)});
$('#wtoc').addEventListener('click',e=>{if(e.target.closest('[data-tcut]')&&matchMedia('(max-width:760px)').matches){$('#v-webtoon').classList.remove('showlayers');$('#wlayers').setAttribute('aria-expanded',false)}},true);
$('#wsheet').addEventListener('click',()=>{const o=$('#wtools').classList.toggle('open');$('#wsheet').setAttribute('aria-expanded',o)});
$('#wtoc').addEventListener('click',e=>{const b=e.target.closest('[data-tcut]');if(!b)return;e.preventDefault();pageCut.value=b.dataset.tcut;pageCut.dispatchEvent(new Event('change'))});
// 실행 취소: 편집 화면에서 저장될 때마다 이전 상태(씬별 pageEdits)를 쌓음. 연속 드래그는 0.6초 단위로 묶음
const UNDO=[],REDO=[];let edSnap=null,edLast=0,edRestoring=false,edSavedAt=0;
// 등록 이미지 위치도 기록(m: [패널 번호, 이미지 uid, sig]). 그림 자체는 IMG_POOL에 두고 uid로만 가리킴 → 컷 순서를 되돌리면 이미지도 제자리로
const IMG_POOL=new Map();let imgUid=0;
function imgPlace(sc){return Object.values(IMG.cut).filter(r=>r.scene===sc.id).map(r=>{if(!r.uid)r.uid='u'+Date.now().toString(36)+'-'+(imgUid++);IMG_POOL.set(r.uid,r);return[r.idx,r.uid,r.sig]}).sort((a,b)=>a[0]-b[0])}
function imgRestore(sc,m){const cur=imgPlace(sc);if(JSON.stringify(cur)===JSON.stringify(m))return false;
  Object.values(IMG.cut).filter(r=>r.scene===sc.id).forEach(r=>{delete IMG.cut[r.id];idb.del(r.id)});
  for(const [n,uid,sig] of m){const r=IMG_POOL.get(uid);if(!r)continue;const o={...r,id:cutId(sc.id,n),idx:n,sig};IMG.cut[o.id]=o;idb.put(o)}
  return true}
// 씬 목록 자체(추가·삭제·순서)도 되돌릴 수 있게 씬 id·나머지 속성(r)도 기록
const edState=()=>JSON.stringify(SCENES.map(sc=>{const {cuts,pageEdits,endTo,...r}=sc;return {c:sc.cuts,e:sc.pageEdits||[],m:imgPlace(sc),t:sc.endTo||'',id:sc.id,r}}));
function edButtons(){$('#wundo').disabled=$('#gundo-b').disabled=!UNDO.length;$('#wredo').disabled=$('#gredo-b').disabled=!REDO.length}
function edRestore(json){edRestoring=true;const arr=JSON.parse(json);let text=false;
  // 씬 목록이 달라졌으면(지운 씬 되살리기 등) 목록부터 맞춤
  if(arr.every(v=>v&&v.id)&&(arr.length!==SCENES.length||arr.some((v,i)=>SCENES[i]?.id!==v.id))){const byId=new Map(SCENES.map(sc=>[sc.id,sc]));const cur=SCENES[SCUR]?.id;
    SCENES.splice(0,SCENES.length,...arr.map(v=>byId.get(v.id)||{...v.r,cuts:v.c.slice(),pageEdits:v.e}));const k=SCENES.findIndex(sc=>sc.id===cur);SCUR=k>=0?k:Math.min(SCUR,SCENES.length-1);CUTS=SCENES[SCUR].cuts;text=true;
    if(typeof renderSceneList==='function')renderSceneList()}
  SCENES.forEach((sc,i)=>{const v=arr[i];if(!v){sc.pageEdits=[];return}if(Array.isArray(v)){sc.pageEdits=v;return}
  if(JSON.stringify(sc.cuts)!==JSON.stringify(v.c)){sc.cuts.splice(0,sc.cuts.length,...v.c);text=true}sc.pageEdits=v.e||[];if(v.m)imgRestore(sc,v.m);if('t' in v){if(v.t)sc.endTo=v.t;else delete sc.endTo}});saveScenes();edRestoring=false;edSnap=json;if(text&&typeof compute==='function')compute(false);renderWebtoon();edButtons()}
// 원고(쓰기)·콘티·편집 화면 모두 같은 기록을 씀. 쓰기 화면은 타자 묶음을 길게(1.5초)
const UNDO_VIEWS=['webtoon','layout','write'];
function edRecord(){if(typeof VIEW==='undefined'||!UNDO_VIEWS.includes(VIEW)||edRestoring)return;const cur=edState();
  if(edSnap!==null&&cur!==edSnap){const now=Date.now();if(now-edLast>(VIEW==='write'?1500:600)||!UNDO.length)UNDO.push(edSnap);if(UNDO.length>100)UNDO.shift();REDO.length=0;edLast=now;edSavedAt=now;edSaveLabel()}
  edSnap=cur;edButtons()}
{const _ss=saveScenes;saveScenes=function(...a){edRecord();return _ss(...a)}}
// 되돌리기 기록은 화면(씬·콘티·편집)마다 따로: 화면을 떠날 때 그 화면 기록을 보관하고 돌아오면 다시 꺼냄.
// 기록은 작업 전체 상태라서, 떠나 있는 동안 다른 화면에서 원고가 바뀌었으면 그 화면의 예전 기록은 버림(다른 화면에서 한 일을 되돌리지 않게)
const ED_HIST={};let ED_VIEW=null;
function edSwitch(v){const nv=UNDO_VIEWS.includes(v)?v:null;if(nv===ED_VIEW&&edSnap!==null)return;const cur=edState();
  if(ED_VIEW)ED_HIST[ED_VIEW]={U:UNDO.slice(),R:REDO.slice(),at:edSnap??cur};
  UNDO.length=0;REDO.length=0;const h=nv&&ED_HIST[nv];if(h&&h.at===cur){UNDO.push(...h.U);REDO.push(...h.R)}
  ED_VIEW=nv;edSnap=cur;edLast=0;edButtons()}
// 되돌린 뒤 지금 화면 다시 그리기
function edRefresh(){if(VIEW==='write'){renderCuts();compute(false)}else if(VIEW==='layout'){compute(false);rerenderCuts()}}
function edSaveLabel(){const el=$('#edsave');if(!el)return;if(SAVE_FAIL){saveFailLabel();return}if(!edSavedAt){el.textContent='자동 저장';el.classList.remove('on');return}
  const s=Math.round((Date.now()-edSavedAt)/1000);el.textContent=s<5?'저장됨 · 방금':s<60?`저장됨 · ${s}초 전`:`저장됨 · ${Math.round(s/60)}분 전`;el.classList.add('on')}
setInterval(edSaveLabel,5000);
function edUndo(){if(!UNDO.length)return;REDO.push(edState());edRestore(UNDO.pop());edRefresh();edButtons()}
function edRedo(){if(!REDO.length)return;UNDO.push(edState());edRestore(REDO.pop());edRefresh();edButtons()}
$('#wundo').addEventListener('click',edUndo);$('#wredo').addEventListener('click',edRedo);
$('#gundo-b').addEventListener('click',edUndo);$('#gredo-b').addEventListener('click',edRedo);
document.addEventListener('keydown',e=>{if(typeof VIEW==='undefined'||!UNDO_VIEWS.includes(VIEW))return;const typing=e.target.closest('input,textarea,select,[contenteditable]');
  // 글 칸 안에서는 브라우저 자체 실행 취소(타자 단위)를 그대로 씀
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='z'&&!typing){e.preventDefault();e.shiftKey?edRedo():edUndo();return}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'&&!typing){e.preventDefault();edRedo();return}
  if(VIEW!=='webtoon')return;
  if(e.key==='Escape'&&materialMode){armMaterialLine('');return}
  if(e.key==='Escape'&&!typing&&selectedLetter){selectLetter(null);document.activeElement?.blur?.()}});
// Esc = 고른 것 모두 풀기(식자·여러 식자·컷·여러 컷·씬·그림 편집·프레임 모양). 메뉴·창이 열려 있으면 그걸 먼저 닫고,
// 글칸에 커서가 있으면 먼저 글칸에서 나오고(한 번 더 누르면 풀림), 넣기 도구를 들고 있으면 먼저 선택 도구로
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||typeof VIEW==='undefined'||VIEW!=='webtoon')return;
  const t=e.target,typing=t&&t.closest&&t.closest('input,textarea,select,[contenteditable]'),cm=document.querySelector('.cmenu');
  const busy=typing||(cm&&!cm.hidden)||document.querySelector('dialog[open]')||(document.querySelector('.readmode')&&!document.querySelector('.readmode').hidden)||gapDrag||document.querySelector('.tcpop')||(window.RoughWS&&RoughWS.tool!=='select');
  if(busy)return;setTimeout(()=>clearAllSelection(),0)},true);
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

// ---------- 요소별 레이어: 컷 하나를 배경 · 인물마다 · 함께 나오는 장면으로 따로 뽑아 겹침 ----------
// 프롬프트는 RoughNAI.layers. 배경은 레이어 배경 자리(IMG.lybg, layerBg=같이 쓰는 키 — 한 컷 그림 IMG.cut과 따로), 인물·함께·(따로 고른)소품은 흰 배경을 지운 PNG를
// 편집 이미지 소재(pageEdits[slot].overlays, layer·key 표시)로 겹쳐 편집에서 레이어로 옮기고 PSD에서도 레이어 하나씩.
//   고정: 배경은 같은 씬·같은 장소·앵글 컷끼리, 인물·함께는 같은 자세면 씬·컷을 넘어 한 장, 따로 고른 소품은 모든 씬이 한 장
//   소품은 기본으로 녹여 넣음(든 인물 레이어 또는 배경). 컷마다 pageEdits[slot].propAttach[이름] = 'auto'|'bg'|'layer'|'char:이름'
//   함께 레이어에 그림을 넣으면 그 컷에서는 함께 그림을 쓰고 그 인물들의 개별 레이어는 뺌
// 인물·함께·소품 그림은 늘 흰색 자동 투명(배경 레이어는 그대로)
const LAYER_CUT=true;
// 레이어 기본 크기·위치: 연출 DB 실측(rough/layer-fit.js — 샷별 주인물 상자의 칸 대비 높이·아래끝·가로 중심, 두 명이면 왼쪽·오른쪽)
//   그림 비율과 칸 높이(컷 세로/가로 = p.h)로 폭(%)을 계산. 인물 그림은 넣을 때 투명 여백을 잘라 내서(보이는 인물 = 그림 상자) 실측과 같은 기준
const LAYER_HF={설정:.26,전경:.45,전신:.74,중경:.67,클로즈업:.88,디테일:.99,SD:.63,'화면 인서트':.61,'효과 배경':.55};
function fitLayer(x,a,L){if(!a?.w||!a?.h)return{x:x.x,y:x.y,scale:x.scale};const r=L.p.h||1;
  if(x.kind==='prop'){const hf=Math.min(.9,(x.scale/100)*(a.h/a.w)/r);return{x:x.x,y:x.y,scale:Math.round(Math.min(140,hf*r*(a.w/a.h)*100))}}
  const F=(window.RoughLayerFit||{})[L.p.shot]||{},chars=L.chars.length,pair=chars>=2&&F.pair;
  let hf=(pair?F.pair.h:F.h)??LAYER_HF[L.p.shot]??.67,bottom=(pair?F.pair.bottom:F.bottom)??.98,cx=x.x;
  if(x.kind==='group'){hf=Math.min(1,F.h??hf);cx=50}
  else if(pair&&chars===2){const k=L.chars.findIndex(c=>c.key===x.key);cx=Math.round((k===0?F.pair.left:F.pair.right)*100)}
  else if(chars===1&&F.x!=null)cx=Math.round(F.x*100);
  // 폭이 칸보다 너무 넓어지면(가로로 긴 그림) 폭 기준으로 줄임
  let w=hf*r*(a.w/a.h)*100;if(w>(x.kind==='group'?100:95)){w=x.kind==='group'?100:95;hf=w/100*(a.h/a.w)/r}
  return{x:cx,y:Math.round((bottom-hf/2)*1000)/10,scale:Math.max(8,Math.round(w))}}
function setLayerMode(on){LAYER_MODE=!!on;try{localStorage.setItem('rough-layer-mode',on?'1':'0')}catch(_){}if(on)SCENES.forEach((_,si)=>syncLayers(si));renderConti();
  // 편집·씬 미리보기도 바로 바꿈(켜면 레이어 배경+인물·소품 레이어, 끄면 한 컷 그림)
  try{SA_CACHE?.clear?.()}catch(_){}if(typeof rerenderCuts==='function')rerenderCuts();if(typeof render==='function')render();if(VIEW==='webtoon')renderWebtoon();window.RoughOverlayPanel?.refresh?.();
  toast(on?'요소별 레이어로 뽑아요 · 편집·씬 미리보기도 레이어 그림으로 보여요':'컷 한 장으로 뽑아요 · 편집·씬 미리보기도 한 컷 그림으로 보여요(레이어 그림은 그대로 남아 있어요)',2600)}
// 장면 하나의 컷마다 레이어 설계(지금 씬은 Claude가 다듬은 프롬프트, 다른 씬은 규칙 초안)
function layerPlan(si){const cur=si===SCUR,ps=cur?state.panels:panelsOf(si);if(!ps.length)return[];
  const L=cur?naiCuts():(()=>{const chars=naiChars(),ctx={chars,style:NAISTYLE,tags:NAITAGS,refs:{char:n=>!!IMG.char[n]},worldTags:WORLD.tags||'',sceneMood:sceneMoodOf(si,ps),propVis:propVisOf(si),loreTags:p=>loreHits(p.act||'').filter(e=>e.cat!=='item').flatMap(e=>loreTagList(e)),props:propsFor};return ps.map((p,i)=>({p,i,o:NAI.cut(p,i,ps,ctx)}))})();
  const eds=SCENES[si].pageEdits||[];
  return L.map(({p,i,o})=>{const slot=cutSlot(p,i);return{p,i,slot,...NAI.layers(o,p,{style:NAISTYLE,i,attach:nm=>(eds[slot]?.propAttach||{})[nm]||'auto'})}})}
// 인물은 자세 키(pose)가 같으면 어느 씬·컷이든 같은 그림. 자세 키가 없던 예전 그림은 그 컷에서만
const layerAsset=(kind,key,sid,slot,pose)=>{const A=Object.values(IMG.overlay).filter(a=>a.layer&&a.layer.kind===kind&&a.layer.key===key);if(kind==='prop')return A[0];
  return A.find(a=>pose&&a.layer.pose===pose)||A.find(a=>!a.layer.pose&&a.layer.scene===sid&&a.layer.slot===slot)};
const charOf=(L,x,sid)=>layerAsset(x.kind,x.key,sid,L.slot,x.pose);
const layerItem=(L,kind,key)=>kind==='group'?(L.group&&L.group.key===key?L.group:null):(kind==='char'?L.chars:L.props).find(v=>v.key===key);
// 이 씬에서 같은 자세 인물 그림을 같이 쓰는 컷 수
const poseShare=x=>layerPlan(SCUR).filter(L=>x.kind==='group'?L.group?.pose===x.pose:L.chars.some(c=>c.pose===x.pose)).length;
const layerBgOf=(si,key)=>Object.values(IMG.lybg).find(r=>r.scene===SCENES[si].id&&r.layerBg===key);
// 등록한 레이어 그림을 컷에 맞춰 둠: 같은 키 배경을 빈 컷에 복사, 인물·소품 소재를 컷 소재 목록에 추가(이미 있으면 그림만 바꿈, 위치·크기는 그대로)
function syncLayers(si){const sc=SCENES[si];if(!sc)return 0;const plan=layerPlan(si);let n=0;sc.pageEdits||=[];
  for(const L of plan){const id=lybId(sc.id,L.i),cur=IMG.lybg[id];
    if(L.bg.shared&&(!cur||cur.layerBg)){const src=layerBgOf(si,L.bg.key);if(src&&(!cur||cur.src!==src.src||cur.layerBg!==L.bg.key)){const o={...src,id,idx:L.i,sig:L.p.key};IMG.lybg[id]=o;idb.put(o);n++}}
    const ga=L.group&&charOf(L,L.group,sc.id),covered=new Set(ga?L.group.names:[]),chars=L.chars.filter(x=>!covered.has(x.key)),seps=L.props.filter(x=>x.sep);
    const want=[...(ga?[[L.group,ga]]:[]),...chars.map(x=>[x,charOf(L,x,sc.id)]),...seps.map(x=>[x,layerAsset('prop',x.key)])].filter(([,a])=>a);
    // 이 컷에 맞지 않는 레이어는 뺌(글에서 사라진 인물·소품, 녹여 넣기로 바꾼 소품, 함께 그림이 대신하는 개별 인물). 직접 넣은 소재(layer 없음)는 그대로
    const ok=new Set([...(ga?['group:'+L.group.key]:[]),...chars.map(x=>'char:'+x.key),...seps.map(x=>'prop:'+x.key)]),cur0=sc.pageEdits[L.slot]?.overlays;
    if(cur0?.some(v=>v.layer&&!ok.has(v.layer+':'+v.key))){sc.pageEdits[L.slot].overlays=cur0.filter(v=>!v.layer||ok.has(v.layer+':'+v.key));n++}
    if(!want.length)continue;const ed=sc.pageEdits[L.slot]||={},ov=ed.overlays||=[];
    for(const [x,a] of want){const has=ov.find(v=>v.layer===x.kind&&v.key===x.key);
      // 새로 놓을 때·자동 크기 그대로인데 그림이 바뀌면 그림 비율에 맞춰 크기·위치를 다시. 편집에서 옮기거나 키운 레이어(auto 없음)는 그대로
      if(has){if(has.asset!==a.id){has.asset=a.id;if(has.auto)Object.assign(has,fitLayer(x,a,L));n++}}else{ov.push({asset:a.id,layer:x.kind,key:x.key,...fitLayer(x,a,L),auto:1});n++}}}
  if(n)saveScenes();return n}
// 흰 배경 지우기(인물·함께·소품 레이어, 배경 레이어는 그대로)
//   1) 테두리에서 이어진 밝고 채도 낮은 픽셀(거의 흰색) → 투명
//   2) 완전 흰색(#fafafa 이상·무채색) 덩어리는 테두리와 떨어져 있어도 투명(팔과 몸 사이·두 인물 사이 빈틈 등).
//      단 아주 작은 덩어리(눈 하이라이트·작은 반사광, 그림 넓이의 0.05% 또는 60픽셀 미만)는 남김
//   3) 지운 곳과 맞닿은 경계는 밝기에 따라 반투명으로 부드럽게
function whiteCutout(d,w,h){const px=d.data,N=w*h,seen=new Uint8Array(N),near=k=>{const r=px[k*4],g=px[k*4+1],b=px[k*4+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);return mn>=228&&mx-mn<=22},
    pure=k=>{const r=px[k*4],g=px[k*4+1],b=px[k*4+2];return Math.min(r,g,b)>=250&&Math.max(r,g,b)-Math.min(r,g,b)<=6};
  const st=[];for(let x=0;x<w;x++){st.push(x,(h-1)*w+x)}for(let y=0;y<h;y++){st.push(y*w,y*w+w-1)}
  while(st.length){const k=st.pop();if(seen[k]||!near(k))continue;seen[k]=1;const x=k%w;
    if(x>0)st.push(k-1);if(x<w-1)st.push(k+1);if(k>=w)st.push(k-w);if(k<N-w)st.push(k+w)}
  const minA=Math.max(60,Math.round(N*.0005)),mark=new Uint8Array(N);
  for(let s0=0;s0<N;s0++){if(seen[s0]||mark[s0]||!pure(s0))continue;const reg=[];const q=[s0];mark[s0]=1;
    while(q.length){const k=q.pop();reg.push(k);const x=k%w;for(const j of [x>0?k-1:-1,x<w-1?k+1:-1,k>=w?k-w:-1,k<N-w?k+w:-1])if(j>=0&&!mark[j]&&!seen[j]&&pure(j)){mark[j]=1;q.push(j)}}
    if(reg.length>=minA)for(const k of reg)seen[k]=1}
  for(let k=0;k<N;k++)if(seen[k])px[k*4+3]=0;
  for(let k=0;k<N;k++){if(seen[k])continue;const x=k%w;let e=0;
    if(x>0&&seen[k-1])e++;if(x<w-1&&seen[k+1])e++;if(k>=w&&seen[k-w])e++;if(k<N-w&&seen[k+w])e++;
    if(e){const l=Math.min(px[k*4],px[k*4+1],px[k*4+2]);px[k*4+3]=Math.min(px[k*4+3],l>200?Math.round(255*(1-(l-200)/55)*.9+20):255-e*25)}}
  return d}
async function layerPNG(file,label,cut){const url=URL.createObjectURL(file);try{const im=await loadImg(url);const k=Math.min(1,1536/Math.max(im.naturalWidth,im.naturalHeight));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));const g=c.getContext('2d');g.drawImage(im,0,0,c.width,c.height);
  if(cut){const d=whiteCutout(g.getImageData(0,0,c.width,c.height),c.width,c.height);g.putImageData(d,0,0);
    // 투명 여백 잘라 내기(보이는 인물·물건 = 그림 상자 → 레이어 크기가 실측 인물 크기와 같은 기준). 2% 여유
    let x0=c.width,y0=c.height,x1=-1,y1=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d.data[(y*c.width+x)*4+3]>24){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    if(x1>=x0&&y1>=y0&&(x1-x0+1)*(y1-y0+1)<c.width*c.height*.97){const pad=Math.round(Math.max(c.width,c.height)*.02);x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(c.width-1,x1+pad);y1=Math.min(c.height-1,y1+pad);
      const k2=document.createElement('canvas');k2.width=x1-x0+1;k2.height=y1-y0+1;k2.getContext('2d').drawImage(c,x0,y0,k2.width,k2.height,0,0,k2.width,k2.height);return{id:'overlay:'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),kind:'overlay',name:label,src:k2.toDataURL('image/png'),w:k2.width,h:k2.height}}}
  return{id:'overlay:'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),kind:'overlay',name:label,src:c.toDataURL('image/png'),w:c.width,h:c.height}}finally{URL.revokeObjectURL(url)}}
// 레이어 그림 넣기: kind bg|char|prop, i=지금 씬 컷 번호
async function layerPut(file,i,kind,key){if(!file||!file.type.startsWith('image/'))return;const L=layerPlan(SCUR)[i];if(!L)return;const sid=SCENES[SCUR].id;
  if(kind==='bg'){const im=await shrink(file,1380);const o={id:lybId(sid,i),kind:'layerbg',scene:sid,idx:i,sig:L.p.key,src:im.src,w:im.w,h:im.h,layerBg:L.bg.shared?L.bg.key:''};IMG.lybg[o.id]=o;await idb.put(o);
    // 같은 키(같은 장소·앵글)로 이미 배경을 같이 쓰던 컷도 새 배경으로
    if(L.bg.shared)for(const r of Object.values(IMG.lybg))if(r.scene===sid&&r.layerBg===L.bg.key&&r.id!==o.id){r.src=o.src;r.w=o.w;r.h=o.h;idb.put(r)}}
  else{const x=layerItem(L,kind,key);if(!x)return;const old=kind==='prop'?layerAsset(kind,key):charOf(L,x,sid);
    const a=await layerPNG(file,x.label,LAYER_CUT);a.layer=kind==='prop'?{kind,key}:{kind,key,pose:x.pose,scene:sid,slot:L.slot};
    IMG.overlay[a.id]=a;await idb.put(a);if(old){delete IMG.overlay[old.id];idb.del(old.id)}}
  const n=syncLayers(SCUR);if(kind!=='bg')SCENES.forEach((_,si)=>{if(si!==SCUR)syncLayers(si)});
  renderConti();if(typeof rerenderCuts==='function')rerenderCuts();
  toast(kind==='bg'?`배경을 넣었어요${L.bg.shared?` · 같은 장소 컷 ${layerPlan(SCUR).filter(x=>x.bg.shared&&x.bg.key===L.bg.key).length}개가 같이 써요`:''}`:kind==='prop'?`소품 「${key}」 그림을 넣었어요 · 이 소품이 나오는 모든 컷에 같은 그림이 들어가요`:`${i+1}번 컷 ${kind==='group'?'함께':'인물'} 「${kind==='group'?L.group.names.join('·'):key}」 레이어를 넣었어요${(()=>{const x=layerItem(L,kind,key),k=x?poseShare(x):1;return k>1?` · 같은 자세 ${k}컷이 같이 써요`:''})()}${kind==='group'?' · 이 컷은 개별 인물 대신 함께 그림을 써요':''}${LAYER_CUT?' · 흰 배경을 지웠어요':''}`,2600)}
function layerDel(i,kind,key){const L=layerPlan(SCUR)[i];if(!L)return;const sid=SCENES[SCUR].id;
  if(kind==='bg'){const r=IMG.lybg[lybId(sid,i)];if(r)for(const x of Object.values(IMG.lybg))if(x.id===r.id||(r.layerBg&&x.scene===sid&&x.layerBg===r.layerBg)){delete IMG.lybg[x.id];idb.del(x.id)}}
  else{const x=layerItem(L,kind,key),a=kind==='prop'?layerAsset(kind,key):(x&&charOf(L,x,sid));if(a){delete IMG.overlay[a.id];idb.del(a.id)}
    SCENES.forEach(sc=>(sc.pageEdits||[]).forEach(ed=>{if(ed?.overlays)ed.overlays=ed.overlays.filter(v=>!(v.layer===kind&&v.key===key&&(!a||v.asset===a.id)))}));saveScenes()}
  SCENES.forEach((_,si)=>syncLayers(si));renderConti();if(typeof rerenderCuts==='function')rerenderCuts()}
// 소품 넣는 곳 바꾸기(컷마다)
function setPropAttach(i,name,v){const L=layerPlan(SCUR)[i];if(!L)return;const E=SCENES[SCUR].pageEdits||=[],ed=E[L.slot]||=({});
  const m=ed.propAttach||={};if(!v||v==='auto')delete m[name];else m[name]=v;if(!Object.keys(m).length)delete ed.propAttach;saveScenes();syncLayers(SCUR);renderConti();
  toast(`${i+1}번 컷 소품 「${name}」: ${v==='layer'?'따로 레이어로 뽑아요':v==='hide'?'화면 밖 — 소품은 빼고 나온 효과만':v==='bg'?'배경 프롬프트에 넣어요':v?.startsWith('char:')?v.slice(5)+' 레이어에 넣어요':'자동으로 정해요(들고 있으면 인물, 아니면 배경)'}`,2400)}
// 콘티 카드: 겹친 미리보기 + 레이어 줄(그림 칸 · 프롬프트 복사)
function layerPreview(L,o){const sid=SCENES[SCUR].id,bg=IMG.lybg[lybId(sid,L.i)],ed=(SCENES[SCUR].pageEdits||[])[L.slot],ov=(ed?.overlays||[]).filter(v=>IMG.overlay[v.asset]);
  return `<div class="ly-prev" style="aspect-ratio:${o.size.w}/${o.size.h}">${bg?`<img class="ly-bg" src="${bg.src}" alt="">`:'<span class="ly-empty">배경 없음</span>'}${ov.map(v=>`<img class="ly-ov" src="${IMG.overlay[v.asset].src}" alt="" style="left:${v.x??50}%;top:${v.y??50}%;width:${v.scale??100}%">`).join('')}</div>`}
function layerRows(L,o,dim){const sid=SCENES[SCUR].id,bg=IMG.lybg[lybId(sid,L.i)],share=L.bg.shared?layerPlan(SCUR).filter(x=>x.bg.shared&&x.bg.key===L.bg.key).length:1;
  const slotB=(x,im)=>`<div class="drop ly-slot${im?' has':''}" tabindex="0" role="button" data-lyslot="${L.i}" aria-label="${esc(x.label)} 그림 ${im?'바꾸기':'넣기'}">${im?`<img src="${im.src}" alt=""><button class="x" data-lydel="${L.i}" aria-label="${esc(x.label)} 그림 빼기">×</button>`:'<span>+</span>'}</div>`;
  const head=(x,meta)=>`${esc(x.label)} <small>${x.size.w}×${x.size.h}${meta?' · '+meta:''}</small>`;
  const row=(kind,x,im,meta,extra='')=>`<div class="ly-row" data-ly="${kind}" data-key="${esc(x.key)}">${slotB(x,im)}
    <div class="ly-main">${x.blocks?`<div class="ly-gh">${head(x,meta)}</div>${x.blocks.map(b=>ctBlk(b.title,b.text,dim)).join('')}`:ctBlk(head(x,meta),x.prompt,dim)}${extra}</div></div>`;
  const pickOther=x=>{const other=Object.values(IMG.overlay).filter(a=>a.layer?.kind===x.kind&&a.layer.key===x.key&&a.layer.pose!==x.pose);
    return other.length?`<select class="ly-pick" data-lypick="${L.i}" aria-label="${esc(x.label)}의 다른 컷 그림 쓰기"><option value="">다른 컷 그림 쓰기…</option>${other.map((a,n)=>`<option value="${esc(a.id)}">${esc(x.kind==='group'?x.names.join('·'):x.name)} 그림 ${n+1}${a.layer.slot!=null?` (${a.layer.scene===sid?'이 씬 ':''}${a.layer.slot+1}번 컷)`:''}</option>`).join('')}</select>`:''};
  const att=x=>{const v=((SCENES[SCUR].pageEdits||[])[L.slot]?.propAttach||{})[x.name]||'auto',now=x.at.to==='char'?`${x.at.name} 레이어에 녹여 넣어요`:x.at.to==='bg'?'배경에 녹여 넣어요':'따로 레이어';
    return `<div class="ly-row ly-prop" data-ly="prop" data-key="${esc(x.key)}">${x.sep?slotB(x,layerAsset('prop',x.key)):`<div class="ly-slot ly-melt" aria-hidden="true">◆</div>`}<div class="ly-main"><div class="ly-gh">${esc(x.label)} <small>${esc(now)}${x.needsTags?' · 태그는 컷 프롬프트 생성 때 정해져요':''}</small>
      <select class="ly-att" data-lyatt="${L.i}" aria-label="소품 ${esc(x.name)} 넣는 곳"><option value="auto"${v==='auto'?' selected':''}>자동</option>${L.chars.map(c=>`<option value="char:${esc(c.name)}"${v==='char:'+c.name?' selected':''}>${esc(c.name)}에게</option>`).join('')}<option value="bg"${v==='bg'?' selected':''}>배경에</option><option value="layer"${v==='layer'?' selected':''}>따로 레이어</option><option value="hide">화면 밖(효과만)</option></select></div>${x.sep?ctBlk(head(x,'모든 컷에 같은 그림'),x.prompt,dim):''}</div></div>`};
  const ga=L.group&&charOf(L,L.group,sid);
  return `<div class="ct-layers"><div class="ct-ph"><span>요소별 레이어</span><small>위에서부터 아래 레이어 · 편집에서 위치·크기를 옮겨요</small></div>
    ${L.props.map(att).join('')}${(L.propsOff||[]).map(x=>`<div class="ly-row ly-prop" data-ly="prop" data-key="${esc(x.name)}"><div class="ly-slot ly-melt off" aria-hidden="true">◇</div><div class="ly-main"><div class="ly-gh">소품 ${esc(x.name)} <small>화면 밖${x.emit.length?' · '+esc(x.emit.join(', '))+'만':''}</small><button type="button" class="link" data-propvis="${L.i}" data-name="${esc(x.name)}">화면에 보이게</button></div></div></div>`).join('')}
    ${L.group?row('group',L.group,ga,`${L.group.interact.length?esc(L.group.interact.join(', '))+' · ':''}${poseShare(L.group)>1?`같은 자세 ${poseShare(L.group)}컷이 같이 씀 · `:''}넣으면 이 컷은 개별 인물 대신 이 그림`,pickOther(L.group)):''}
    ${L.chars.map(x=>{const k=poseShare(x);return row('char',x,charOf(L,x,sid),`${ga&&L.group.names.includes(x.key)?'함께 그림을 쓰는 중 · ':''}${x.holds.length?'◆'+esc(x.holds.join('·'))+' 듦 · ':''}${k>1?`같은 자세 ${k}컷이 같이 씀 · `:''}위치 ${x.x}·${x.y} · 폭 ${x.scale}%`,pickOther(x))}).join('')}
    ${row('bg',L.bg,bg,L.bg.shared?`같은 장소 ${share}컷이 같이 씀`:'이 컷만')}</div>`}
{const el=$('#conti');let pick=null;const fi=document.createElement('input');fi.type='file';fi.accept='image/*';fi.hidden=true;document.body.appendChild(fi);
  const who=e=>{const r=e.target.closest('.ly-row'),k=r?.querySelector('[data-lyslot],[data-lyatt],[data-lypick]');return r&&k?[+(k.dataset.lyslot??k.dataset.lyatt??k.dataset.lypick),r.dataset.ly,r.dataset.key]:null};
  el.addEventListener('click',e=>{if(e.target.closest('[data-layermode]')||e.target.closest('[data-layercut]'))return;
    const d=e.target.closest('[data-lydel]');if(d){e.stopPropagation();const w=who(e);if(w)layerDel(...w);return}
    const s=e.target.closest('[data-lyslot]');if(s){e.stopPropagation();pick=who(e);fi.click()}});
  el.addEventListener('keydown',e=>{const s=e.target.closest?.('[data-lyslot]');if(s&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pick=who(e);fi.click()}});
  fi.addEventListener('change',()=>{const f=fi.files[0];fi.value='';if(f&&pick)layerPut(f,...pick)});
  el.addEventListener('dragover',e=>{if(e.target.closest('[data-lyslot]'))e.preventDefault()});
  el.addEventListener('drop',e=>{const s=e.target.closest('[data-lyslot]');if(!s)return;e.preventDefault();e.stopPropagation();const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));const w=who(e);if(f&&w)layerPut(f,...w)},true);
  // 다른 컷 그림 쓰기: 그 그림을 이 컷 자세 키로도 등록(같은 자세 컷도 함께)
  el.addEventListener('change',e=>{const s=e.target.closest('[data-lypick]');if(!s||!s.value)return;const w=who(e),src=IMG.overlay[s.value];if(!w||!src)return;layerReuse(w[0],w[1],w[2],src)});
  el.addEventListener('change',e=>{const s=e.target.closest('[data-lyatt]');if(!s)return;const r=s.closest('.ly-row');setPropAttach(+s.dataset.lyatt,r.dataset.key,s.value)});
  el.addEventListener('change',e=>{if(e.target.matches('[data-layermode]'))setLayerMode(e.target.checked);
  })}
// 편집 화면: 레이어(이미지 소재)를 눌러 고르고, 끌어서 옮기고, 네 모서리 손잡이·상단 「레이어 크기」·Alt+휠로 크기를 바꿈
//   고른 레이어는 OV_SEL={key:'씬:컷', i:소재 번호}. 다시 그려도 골라 둔 채로(손잡이 포함). 다른 곳을 누르면 풀림
var OV_SEL=null;
const ovG=()=>{if(!OV_SEL)return null;const [si,sl]=OV_SEL.key.split(':');return pageReader.querySelector(`section[data-page-scene="${si}"] [data-slot-index="${sl}"] [data-overlay="${OV_SEL.i}"]`)};
const ovBox=g=>{const v=(g?.dataset.ovBox||'').split(',').map(Number);return v.length===6?{x:v[0],y:v[1],w:v[2],h:v[3],bw:v[4],bh:v[5]}:null};
const ovLayer=()=>OV_SEL&&pageSettings(true,OV_SEL.key).overlays?.[OV_SEL.i];
function ovMark(){pageReader.querySelectorAll('.ov-pick.on').forEach(x=>x.classList.remove('on'));pageReader.querySelectorAll('.ovh').forEach(x=>x.remove());
  const g=ovG();if(!g){if(OV_SEL&&!pageReader.querySelector(`[data-overlay]`))OV_SEL=null;return}g.classList.add('on');const b=ovBox(g),svg=g.ownerSVGElement;if(!b||!svg)return;
  const NS='http://www.w3.org/2000/svg',h=document.createElementNS(NS,'g');h.setAttribute('class','ovh');h.dataset.ovhFor=OV_SEL.key+'#'+OV_SEL.i;
  h.innerHTML=`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="#2d71f7" stroke-width="2" stroke-dasharray="6 4" pointer-events="none"/>`+
    [['tl',b.x,b.y],['tr',b.x+b.w,b.y],['bl',b.x,b.y+b.h],['br',b.x+b.w,b.y+b.h]].map(([k,x,y])=>`<rect data-ovh="${k}" x="${x-8}" y="${y-8}" width="16" height="16" rx="3" fill="#fff" stroke="#2d71f7" stroke-width="2.5" style="cursor:${k==='tl'||k==='br'?'nwse':'nesw'}-resize"/>`).join('');
  svg.appendChild(h)}
function ovSelect(key,i){OV_SEL={key,i:+i};ovMark();window.RoughOverlayPanel?.select(+i);window.dispatchEvent(new Event('rough-ov-select'))}
// 크기 바꾸기(가운데 기준). commit=false면 화면만, true면 저장하고 다시 그림
window.RoughOverlayScale=(v,commit)=>{const L=ovLayer(),g=ovG();if(!L)return;const s0=L.scale??100;v=Math.max(5,Math.min(300,Math.round(v)));
  if(!commit&&g){const b=ovBox(g),k=v/s0,cx=b.x+b.w/2,cy=b.y+b.h/2;g.firstElementChild.setAttribute('transform',`translate(${cx} ${cy}) scale(${k}) translate(${-cx} ${-cy}) rotate(${L.angle||0} ${cx} ${cy})`);return}
  L.scale=v;delete L.auto;saveScenes();renderWebtoon()};
// 다시 그린 뒤에도 고른 레이어·손잡이 유지
{const orig=renderWebtoon;renderWebtoon=function(...a){const r=orig.apply(this,a);try{ovMark()}catch(_){}return r}}
{let drag=null;
  pageReader.addEventListener('pointerdown',e=>{if(!pageEditing||e.button!==0||materialMode)return;
    const hd=e.target.closest('[data-ovh]');
    if(hd&&OV_SEL){const g=ovG(),b=ovBox(g),L=ovLayer();if(!g||!b||!L)return;e.preventDefault();e.stopPropagation();const svg=g.ownerSVGElement,pt=pagePoint(svg,e),cx=b.x+b.w/2,cy=b.y+b.h/2;
      drag={id:e.pointerId,mode:'size',svg,cx,cy,d0:Math.hypot(pt.x-cx,pt.y-cy)||1,s0:L.scale??100};pageReader.setPointerCapture(e.pointerId);return}
    const ov=e.target.closest('[data-overlay]');
    if(!ov){if(OV_SEL&&!e.target.closest('.ovh')){OV_SEL=null;ovMark();window.RoughOverlayPanel?.select(-1);window.dispatchEvent(new Event('rough-ov-select'))}return}
    const group=ov.closest('[data-slot-index]');if(!group)return;e.preventDefault();e.stopPropagation();
    selectPageCut(group);selectLetter(null);const i=+ov.dataset.overlay,key=pageKey(group);ovSelect(key,i);
    const b=ovBox(ov),svg=ov.ownerSVGElement,L=pageSettings(true,key).overlays?.[i];if(!L||!b)return;
    drag={id:e.pointerId,mode:'move',svg,key,i,start:pagePoint(svg,e),x0:L.x??50,y0:L.y??50,bw:b.bw,bh:b.bh,inner:ov.firstElementChild,tf:ov.firstElementChild.getAttribute('transform')||'',moved:false};
    pageReader.setPointerCapture(e.pointerId)},true);
  pageReader.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;const pt=pagePoint(drag.svg,e);
    if(drag.mode==='size'){drag.v=drag.s0*Math.hypot(pt.x-drag.cx,pt.y-drag.cy)/drag.d0;window.RoughOverlayScale(drag.v,false);const o=document.querySelector('.cb-mid [data-ctx=ovscale]');if(o){o.value=Math.round(drag.v);o.nextElementSibling&&(o.nextElementSibling.textContent=Math.round(drag.v)+'%')}return}
    const dx=pt.x-drag.start.x,dy=pt.y-drag.start.y;if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;drag.inner.setAttribute('transform',`translate(${dx} ${dy}) ${drag.tf}`);drag.dx=dx;drag.dy=dy},true);
  const end=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;try{pageReader.releasePointerCapture(e.pointerId)}catch(_){}
    if(d.mode==='size'){if(d.v)window.RoughOverlayScale(d.v,true);return}
    if(!d.moved){window.RoughOverlayPanel?.refresh();return}
    const L=pageSettings(true,d.key).overlays?.[d.i];if(!L)return;
    L.x=Math.round((d.x0+d.dx/d.bw*100)*10)/10;L.y=Math.round((d.y0+d.dy/d.bh*100)*10)/10;delete L.auto;saveScenes();renderWebtoon();window.RoughOverlayPanel?.select(d.i)};
  pageReader.addEventListener('pointerup',end,true);pageReader.addEventListener('pointercancel',end,true);
  // Alt+휠로도 크기
  pageReader.addEventListener('wheel',e=>{if(!pageEditing||!e.altKey)return;const ov=e.target.closest('[data-overlay]');if(!ov)return;const group=ov.closest('[data-slot-index]');if(!group)return;e.preventDefault();
    const key=pageKey(group),i=+ov.dataset.overlay;if(!OV_SEL||OV_SEL.key!==key||OV_SEL.i!==i){selectPageCut(group);ovSelect(key,i)}
    const L=ovLayer();if(L)window.RoughOverlayScale((L.scale??100)*(e.deltaY<0?1.05:1/1.05),true)},{passive:false})}

async function layerReuse(i,kind,key,src){const L=layerPlan(SCUR)[i],x=L&&layerItem(L,kind,key);if(!x)return;const sid=SCENES[SCUR].id,old=charOf(L,x,sid);
  const a={...src,id:'overlay:'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),layer:{kind,key,pose:x.pose,scene:sid,slot:L.slot}};
  IMG.overlay[a.id]=a;await idb.put(a);if(old){delete IMG.overlay[old.id];idb.del(old.id)}SCENES.forEach((_,si)=>syncLayers(si));renderConti();if(typeof rerenderCuts==='function')rerenderCuts();
  toast(`${i+1}번 컷 「${key}」에 고른 그림을 썼어요${poseShare(x)>1?` · 같은 자세 ${poseShare(x)}컷도 함께`:''}`,2400)}
// 러프 본체 8/8 — 러프 원고 불러오기: 컷 그림 + 연출 메모가 같이 그려진 러프(세로 긴 그림 여러 장)를 읽어 새 씬으로
// 1) 그림을 넣으면 그림만으로 컷·글·회색 면 덩어리를 나눔(rough-import.js, 바로 보임)
// 2) 「분석」 → Claude가 덩어리 번호와 그림을 같이 보고 컷마다 샷·앵글·인물·동작·대사·효과음·메모·그라데이션(claude.js analyzeRough)
// 3) 표에서 고치고 「새 씬으로 만들기」 → 컷 글(씬 문법) + 컷마다 러프 메모(pageEdits[컷].rough) + 잘라 낸 러프 그림(IMG.rough) → 콘티로
const RIMP={pages:[],cuts:null,busy:false,msg:''};
const RIMP_SHOTS=['설정','전경','전신','중경','클로즈업','디테일','효과 배경'],RIMP_ANGS=['아이레벨','하이앵글','로우앵글','탑뷰'];
function rimpEl(){let el=$('#rimp');if(el)return el;el=document.createElement('section');el.id='rimp';el.className='rimp';el.hidden=true;el.setAttribute('aria-label','러프 원고 불러오기');document.body.appendChild(el);
  el.addEventListener('click',rimpClick);el.addEventListener('change',rimpChange);el.addEventListener('input',rimpInput);
  el.addEventListener('dragover',e=>{if(e.target.closest('.rimp-drop')){e.preventDefault();e.target.closest('.rimp-drop').classList.add('over')}});
  el.addEventListener('dragleave',e=>e.target.closest('.rimp-drop')?.classList.remove('over'));
  el.addEventListener('drop',e=>{const d=e.target.closest('.rimp-drop');if(!d)return;e.preventDefault();d.classList.remove('over');rimpAdd(e.dataTransfer.files)});
  return el}
function openRoughImport(){const el=rimpEl();el.hidden=false;document.body.classList.add('rimp-on');rimpRender();setTimeout(()=>el.querySelector('.rimp-close')?.focus(),0)}
function closeRoughImport(){const el=$('#rimp');if(el)el.hidden=true;document.body.classList.remove('rimp-on')}
async function rimpAdd(files){const fs=[...files].filter(f=>f.type.startsWith('image/')).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));if(!fs.length)return;
  RIMP.msg='그림을 읽는 중…';rimpRender();
  for(const f of fs){const src=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(f)});
    try{const im=await RoughImport.loadImage(src);RIMP.pages.push({name:f.name,src,im,seg:RoughImport.segment(im)})}catch(e){toast(`${f.name}: ${e.message}`)}}
  RIMP.cuts=null;RIMP.msg='';rimpRender()}
// 그림만으로 컷 나누기(Claude 없이): 그림 컷 덩어리마다 컷 하나, 바로 아래 글 덩어리는 메모로
function rimpFallback(){const cuts=[];RIMP.pages.forEach((pg,pi)=>{const bl=pg.seg.blocks;bl.forEach((b,k)=>{if(b.kind==='text')return;
  cuts.push({kind:'cut',blocks:[`p${pi+1}-${b.id}`],shot:'',angle:'',who:[],action:'',dialogs:[],sfx:[],caption:'',note:'',gradient:'',background:'있음',frame:'네모',effects:'',emphasis:false,props:[]})})});
  RIMP.cuts=cuts;RIMP.msg=`그림만으로 ${cuts.length}컷으로 나눴어요 · 동작·대사는 비어 있어요(분석하면 채워져요)`;rimpRender()}
async function rimpAnalyze(){if(RIMP.busy||!RIMP.pages.length)return;if(needKey()){openKey(rimpAnalyze);return}
  RIMP.busy=true;RIMP.msg='Claude에 보내는 중…';rimpRender();
  try{const parts=[];RIMP.pages.forEach((pg,pi)=>RoughImport.chunks(pg.im,pg.seg).forEach((ch,ci)=>{const bs=pg.seg.blocks.filter(b=>ch.blocks.includes(b.id));
      parts.push({label:`[${pi+1}장 · 조각 ${ci+1}] 위→아래 덩어리: ${bs.map(b=>`p${pi+1}-${b.id} ${b.kind==='panel'?'그림 컷':b.kind==='text'?'글':'회색 면'}(세로 ${Math.round((b.y0-ch.y0)/(ch.y1-ch.y0)*100)}~${Math.round((b.y1-ch.y0)/(ch.y1-ch.y0)*100)}%)`).join(', ')||'없음'}`,data:ch.data})}));
    const mod=await import('./claude.js');const r=await mod.analyzeRough(AIKEY,{parts,chars:CHARS.map(c=>c.name.trim()).filter(Boolean)},{onStatus:t=>{RIMP.msg=t;const m=$('#rimp .rimp-msg');if(m)m.textContent=t}});
    RIMP.cuts=r.cuts.filter(c=>c.kind==='caption'?c.caption:(c.blocks||[]).length);RIMP.newChars=r.chars||[];RIMP.msg=`${RIMP.cuts.length}컷을 읽었어요 · 표에서 고친 뒤 새 씬으로 만들어 주세요`}
  catch(err){console.warn(err);RIMP.msg='분석하지 못했어요 · '+(err?.message||err)}
  finally{RIMP.busy=false;rimpRender()}}
const rimpBlock=id=>{const m=/^p(\d+)-(\d+)$/.exec(id||'');if(!m)return null;const pg=RIMP.pages[+m[1]-1];const b=pg?.seg.blocks.find(x=>x.id===+m[2]);return b?{pg,b}:null};
// 컷의 덩어리들을 합친 영역(같은 장 안)
function rimpBox(c){const bs=(c.blocks||[]).map(rimpBlock).filter(Boolean);if(!bs.length)return null;const pg=bs[0].pg,same=bs.filter(x=>x.pg===pg).map(x=>x.b);
  return{pg,b:{y0:Math.min(...same.map(b=>b.y0)),y1:Math.max(...same.map(b=>b.y1)),x0:Math.min(...same.map(b=>b.x0)),x1:Math.max(...same.map(b=>b.x1))}}}
function rimpCrop(c){const x=rimpBox(c);return x?RoughImport.crop(x.pg.im,x.b,768,4):''}
// 컷 → 씬 문법 글(@인물 동작 {샷, 앵글, 길이, 간격} / @인물 "대사" / -효과음- / [식자])
function rimpScript(c,next){const L=[];if(c.caption)L.push(`[${c.caption.trim()}]`);if(c.kind==='caption')return L.join('\n');
  let act=String(c.action||'').trim();const who=(c.who||[]).map(n=>n.trim()).filter(Boolean);
  // 글에 나온 이름은 @이름으로, 안 나온 인물은 앞에 @이름을 붙임(엔진이 화면에 보이는 인물로 읽게)
  const miss=[];who.forEach(n=>{if(act.includes(n))act=act.replace(n,'@'+n);else miss.push('@'+n)});if(miss.length)act=miss.join(' ')+' '+act;
  const x=rimpBox(c),h=x?(x.b.y1-x.b.y0)/Math.max(1,x.b.x1-x.b.x0):1,nb=next&&rimpBox(next),gap=x&&nb&&nb.pg===x.pg?(nb.b.y0-x.b.y1)/x.pg.w:null;
  const dirs=[c.shot,c.angle,c.emphasis&&'하이라이트',`길이 ${Math.max(.45,Math.min(2.4,h)).toFixed(2)}`,gap==null?'':gap>.6?'큰 쉼':gap>.3?'쉼':gap<.06?'붙임':''].filter(Boolean);
  L.push(`${act||(who.length?'@'+who[0]:'(동작 없음)')}${dirs.length?` {${dirs.join(', ')}}`:''}`.trim());
  (c.dialogs||[]).forEach(d=>{if(d.text)L.push(`${d.who?'@'+d.who.trim()+' ':''}"${d.text.trim()}"`)});
  (c.sfx||[]).forEach(s=>{if(s.trim())L.push(`-${s.trim().replace(/-/g,'')}-`)});
  return L.join('\n')}
async function rimpMake(){const cuts=RIMP.cuts||[];if(!cuts.length)return;
  const sid='s'+Date.now(),first=cuts.find(c=>(c.who||[]).length)?.who[0]||'';
  const texts=cuts.map((c,k)=>rimpScript(c,cuts[k+1]));
  const pageEdits=cuts.map(c=>c.kind==='caption'?null:{rough:{note:c.note||'',background:c.background||'',frame:c.frame||'',gradient:c.gradient||'',effects:c.effects||'',props:c.props||[]}});
  saveScenes();SCENES.push({id:sid,title:`러프 불러오기${first?' · '+first:''}`,cuts:texts,pageEdits});saveScenes();
  cuts.forEach((c,k)=>{if(c.kind==='caption')return;const src=rimpCrop(c);if(!src)return;const o={id:roughId(sid,k),kind:'rough',idx:k,src};IMG.rough[o.id]=o;idb.put(o)});
  // 설정집에 없는 인물은 씬 화면의 '설정집에 없음' 칩으로 추가 제안(여기서는 외형 메모만 넘김)
  RIMP.lastChars=RIMP.newChars||[];closeRoughImport();switchScene(SCENES.length-1);
  toast(`러프에서 ${cuts.length}컷짜리 새 씬을 만들었어요 · 콘티에서 컷마다 러프 그림과 함께 프롬프트가 나와요`,3200);
  if(typeof showView==='function')showView('layout')}
function rimpRender(){const el=rimpEl();const P=RIMP.pages,C=RIMP.cuts;
  const opt=(arr,v)=>['',...arr].map(x=>`<option value="${esc(x)}"${x===(v||'')?' selected':''}>${x||'—'}</option>`).join('');
  el.innerHTML=`<div class="rimp-in"><header class="rimp-h"><div><h2>러프 원고 불러오기</h2><p>컷 그림과 연출 메모가 같이 그려진 러프(세로로 긴 그림)를 넣으면 컷 나눔·샷·앵글·대사·메모·그라데이션을 읽어 새 씬으로 만들어요. 콘티에서는 컷마다 러프 그림을 구도 참고로 붙인 프롬프트가 나와요.</p></div><button type="button" class="btn rimp-close" data-r="close" aria-label="닫기">닫기</button></header>
    <div class="rimp-body"><div class="rimp-pages">
      <label class="rimp-drop drop" tabindex="0"><input type="file" accept="image/*" multiple hidden data-r="file"><b>+</b> 러프 그림 넣기<small>여러 장이면 파일 이름 순서대로 · 끌어다 놓아도 돼요</small></label>
      ${P.map((pg,pi)=>`<figure class="rimp-page"><figcaption>${pi+1}장 · ${esc(pg.name)} <button type="button" class="link" data-r="delpage" data-i="${pi}">빼기</button></figcaption><div class="rimp-pv" style="aspect-ratio:${pg.seg.w}/${pg.seg.h}"><img src="${pg.src}" alt="">${pg.seg.blocks.map(b=>`<i class="rimp-b ${b.kind}" style="top:${b.y0/pg.seg.h*100}%;height:${(b.y1-b.y0)/pg.seg.h*100}%;left:${b.x0/pg.seg.w*100}%;width:${(b.x1-b.x0)/pg.seg.w*100}%" title="p${pi+1}-${b.id} ${b.kind==='panel'?'그림 컷':b.kind==='text'?'글(메모)':'회색 면'}"><em>p${pi+1}-${b.id}</em></i>`).join('')}</div></figure>`).join('')}
      ${P.length?`<p class="hint">파랑 = 그림 컷 · 주황 = 글(연출 메모) · 보라 = 회색 면. 덩어리는 그림만 보고 나눈 것이라 분석 때 Claude가 메모와 함께 다시 판단해요.</p>`:''}
    </div><div class="rimp-cuts">
      <div class="rimp-act"><button type="button" class="tpill${RIMP.busy?' busy':''}" data-r="analyze"${!P.length||RIMP.busy?' disabled':''}>${RIMP.busy?'<i class="spin" aria-hidden="true"></i>분석 중…':'Claude로 분석'}</button><button type="button" class="btn" data-r="fallback"${!P.length||RIMP.busy?' disabled':''}>그림만으로 컷 나누기</button><span class="rimp-msg" aria-live="polite">${esc(RIMP.msg)}</span></div>
      ${C?`<ol class="rimp-list">${C.map((c,k)=>{const src=c.kind==='caption'?'':rimpCrop(c);return `<li class="rimp-cut" data-k="${k}">
        <div class="rimp-thumb">${src?`<img src="${src}" alt="">`:`<span>${c.kind==='caption'?'식자만':'그림 없음'}</span>`}<small>${k+1}</small></div>
        <div class="rimp-f">${c.kind==='caption'?`<label>식자 <input data-f="caption" value="${esc(c.caption)}"></label>`:`
          <div class="rimp-row"><label>샷 <select data-f="shot">${opt(RIMP_SHOTS,c.shot)}</select></label><label>앵글 <select data-f="angle">${opt(RIMP_ANGS,c.angle)}</select></label><label>인물 <input data-f="who" value="${esc((c.who||[]).join(', '))}" placeholder="이름, 이름"></label></div>
          <label>동작 <input data-f="action" value="${esc(c.action)}" placeholder="이 컷에서 하는 일"></label>
          <label>대사 <textarea data-f="dialogs" rows="${Math.max(1,(c.dialogs||[]).length)}" placeholder="이름: 대사 (한 줄에 하나)">${esc((c.dialogs||[]).map(d=>`${d.who?d.who+': ':''}${d.text}`).join('\n'))}</textarea></label>
          <div class="rimp-row"><label>효과음 <input data-f="sfx" value="${esc((c.sfx||[]).join(', '))}"></label><label>식자 <input data-f="caption" value="${esc(c.caption)}"></label></div>
          <div class="rimp-row"><label>배경 <select data-f="background">${opt(['있음','생략','효과','어둠'],c.background).replace('<option value="">—</option>','')}</select></label><label>칸 <select data-f="frame">${opt(['네모','사선','테두리 없음'],c.frame).replace('<option value="">—</option>','')}</select></label><label>그라데이션 <select data-f="gradient">${opt(['아래로','위로','양쪽'],c.gradient)}</select></label><label class="rimp-ck"><input type="checkbox" data-f="emphasis"${c.emphasis?' checked':''}> 강조</label></div>
          <label>메모 <input data-f="note" value="${esc(c.note)}" placeholder="러프에 적힌 연출 메모"></label>`}
          <div class="rimp-row rimp-ops"><button type="button" class="link" data-r="up" data-k="${k}">위로</button><button type="button" class="link" data-r="del" data-k="${k}">빼기</button><code>${esc(rimpScript(c,C[k+1]).split('\n')[(c.caption&&c.kind!=='caption')?1:0]||'')}</code></div></div></li>`}).join('')}</ol>
      <div class="rimp-foot"><span>${C.length}컷</span><button type="button" class="tpill" data-r="make"${C.length?'':' disabled'}>새 씬으로 만들기</button></div>`:P.length?'<p class="empty">「Claude로 분석」을 누르면 컷마다 샷·앵글·인물·동작·대사·메모를 읽어요. 키가 없으면 「그림만으로 컷 나누기」로 컷만 나눌 수 있어요.</p>':'<p class="empty">왼쪽에 러프 그림을 넣어 주세요.</p>'}
    </div></div></div>`}
function rimpClick(e){const b=e.target.closest('[data-r]');if(!b)return;const r=b.dataset.r,k=+b.dataset.k;
  if(r==='close')closeRoughImport();else if(r==='analyze')rimpAnalyze();else if(r==='fallback')rimpFallback();else if(r==='make')rimpMake();
  else if(r==='delpage'){RIMP.pages.splice(+b.dataset.i,1);RIMP.cuts=null;rimpRender()}
  else if(r==='del'){RIMP.cuts.splice(k,1);rimpRender()}else if(r==='up'&&k>0){const c=RIMP.cuts;[c[k-1],c[k]]=[c[k],c[k-1]];rimpRender()}}
function rimpSet(t){const li=t.closest('.rimp-cut'),f=t.dataset.f;if(!li||!f)return;const c=RIMP.cuts[+li.dataset.k];
  if(f==='who'||f==='sfx')c[f]=t.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean);
  else if(f==='dialogs')c.dialogs=t.value.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const m=/^([^:：]{1,12})[:：]\s*(.*)$/.exec(l);return m?{who:m[1].trim(),text:m[2]}:{who:'',text:l}});
  else if(f==='emphasis')c.emphasis=t.checked;else c[f]=t.value;
  const code=li.querySelector('code');if(code)code.textContent=rimpScript(c,RIMP.cuts[+li.dataset.k+1]).split('\n')[(c.caption&&c.kind!=='caption')?1:0]||''}
function rimpChange(e){if(e.target.matches('[data-r="file"]')){rimpAdd(e.target.files);e.target.value='';return}rimpSet(e.target)}
function rimpInput(e){if(e.target.matches('input[data-f],textarea[data-f]'))rimpSet(e.target)}
document.addEventListener('click',e=>{if(e.target.closest('[data-act="roughimp"]'))openRoughImport()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#rimp')?.hidden&&!document.querySelector('dialog[open]'))closeRoughImport()});
if(/[?&]import\b/.test(location.search))setTimeout(openRoughImport,800);
// 러프 본체 9/9 — 콘티 「그림 작업」 탭: 글콘티 + 컷별 ① 스케치 → ③ Stable Diffusion(WebUI) 마감(§192 GPT 초안 단계 없앰 · SD만). 식자·대사는 그림에 넣지 않음
// - 이어서 하는 작업도 그대로: 지금 씬의 컷 글·Claude 컷 프롬프트·러프 불러오기 그림(IMG.rough)·컷 그림(IMG.cut)을 같은 자리에서 읽음
// - 스케치 = IMG.sketch(처음엔 비어 있음 · 러프 불러오기 그림은 「러프 그림 쓰기」로 옮겨 올 수 있음), GPT 초안 = IMG.draft, SD 완성 = IMG.cut(편집 화면이 쓰는 컷 그림)
// - 캐릭터 SD 기본 프롬프트(작가가 쓰던 WebUI 프롬프트 그대로) → 자세·표정·구도·배경 자리만 컷마다 바꿔 끼움
// - SD 마감 프리셋(은휘 작업 가이드의 경우의 수 ①~⑩): 컷마다 추천 → 「설정 통째로 복사」를 WebUI 프롬프트 칸에 붙여 넣고 ↙ 누르면 값이 채워짐
var CT_TAB='prompt';try{CT_TAB=localStorage.getItem('rough-ct-tab')||'prompt'}catch(_){}
var NAI_STR=0.7;try{const v=+localStorage.getItem('rough-nai-str');if(v>=0.3&&v<=0.95)NAI_STR=v}catch(_){}
var NAI_REF_STR=0.35;try{const v=+localStorage.getItem('rough-nai-refstr');if(v>=0.1&&v<=0.9)NAI_REF_STR=v}catch(_){}  // 레퍼런스(색이 있는 초안)를 넣은 컷의 img2img 세기 — 낮을수록 그림을 그대로
var SDBASE={};try{SDBASE=JSON.parse(localStorage.getItem('rough-sd-base')||'{}')}catch(_){SDBASE={}}
const saveSdBase=()=>{try{localStorage.setItem('rough-sd-base',JSON.stringify(SDBASE))}catch(_){}};
function ctTabs(){const cur=CT_TAB||'prompt';return `<div class="ct-tabs" role="tablist" aria-label="콘티 보기">${[['prompt','프롬프트'],['draw','그림 작업'],['inpaint','인페인트'],['info','정보']].map(([v,t])=>`<button type="button" role="tab" data-cttab="${v}" aria-selected="${cur===v}">${t}</button>`).join('')}</div>`}

// ---------- SD 공통 세팅(사내 공통값 · 은휘 가이드 기준, 작성자 기억 기준 — 팀 확인 후 확정 필요) ----------
const SD_COM_DEF={api:'',ckpt:'cwd_v1.safetensors',vae:'cwd_vae_v1.safetensors',sampler:'Euler a',sched:'SGM Uniform',steps:28,cfg:5.5,hrUp:'R-ESRGAN 4x+ Anime6B',hrScale:1.2,hrDn:0.3,cnMod:'lineart_anime',cnModel:'cwd_controllnet_v2',adModel:'face_yolov8n.pt',adConf:0.6,adModel2:'hand_yolov8n.pt',adConf2:0.5,adDn2:0.35,adHand:'hand, (detailed fingers:1.1), five fingers',adHandNeg:'(extra fingers:1.3), (fused fingers:1.3), (missing fingers:1.2), (bad hands:1.3), extra hands',
  loras:'<lora:checkpoint-e22_s286:0.6>, <lora:checkpoint-e32_s352:0.2>',
  neg:(window.SD_DB&&SD_DB.kit&&SD_DB.kit.eunhwi&&SD_DB.kit.eunhwi.neg)||'(text:1.4), (speech bubble:1.4), letters, lowres, bad anatomy, (bad hands:1.3), (worst quality, bad quality:1.2), jpeg artifacts, signature, watermark',
  adNeg:'(eyeliner:1.2), (smoky eyes:1.2), makeup, (glossy lips:1.2), (white eyelashes:1.3), (fang:1.3), (evil smile:1.2), expressionless, (constricted pupils:1.2), green eyes, multicolored eyes, heterochromia, (shadow on face:1.1), (branch:1.4), (flower:1.4), facial mark, mole, realistic, lowres',
  adTail:'soft color, soft lining, (thin lineart:1.1), masterpiece, best quality'};
var SDCOM={...SD_COM_DEF};try{Object.assign(SDCOM,JSON.parse(localStorage.getItem('rough-sd-com')||'{}'))}catch(_){}
const saveSdCom=()=>{const d={};for(const k in SDCOM)if(String(SDCOM[k])!==String(SD_COM_DEF[k]))d[k]=SDCOM[k];try{localStorage.setItem('rough-sd-com',JSON.stringify(d))}catch(_){}};
const SD_COM_F=[['ckpt','Checkpoint'],['vae','VAE'],['sampler','Sampling method'],['sched','Schedule type'],['steps','Steps'],['cfg','CFG Scale'],['hrUp','Hires 업스케일러'],['hrScale','Hires 배율'],['hrDn','Hires 디노이즈'],['cnMod','ControlNet 전처리기'],['cnModel','ControlNet 모델'],['adModel','ADetailer 1st 모델(얼굴)'],['adConf','ADetailer 1st confidence'],['adModel2','ADetailer 2nd 모델(손)'],['adConf2','ADetailer 2nd confidence'],['adDn2','ADetailer 2nd 디노이즈']];

// ---------- SD 마감 프리셋(경우의 수) ----------
// cn = [Weight, 시작, 끝] · dn = img2img 디노이즈 · ad = ADetailer 기본 · inp = 인페인트(blur·padding·크기) · post = 후보정(완성 그림에 한 번 더)
const SDP=[
  {id:'face',no:'①',name:'얼굴 클로즈업',way:'방식 A',tab:'txt2img',cn:[0.5,0,0.4],cnR:'0.45~0.5 / 0~0.35~0.4',ad:true,adDn:0.3,hires:true,when:'클로즈업·옆모습 클로즈업처럼 얼굴이 크게 나오는 컷. 초벌의 얼굴은 버리고 구도만 빌려 SD가 새로 그림'},
  {id:'upper',no:'②',name:'단순 상반신',way:'방식 A',tab:'txt2img',cn:[0.55,0,0.45],cnR:'0.55 / 0~0.45',ad:true,adDn:0.35,hires:true,when:'팔짱·손가락 쉿처럼 손 동작이 단순한 상반신'},
  {id:'body',no:'③',name:'반신~전신·소품',way:'방식 B',tab:'img2img',cn:[0.8,0,0.6],cnR:'0.8 / 0~0.55~0.6',dn:0.6,dnR:'0.6~0.65',ad:true,adDn:0.4,when:'얼굴이 작은 반신~전신, 꽃가지·손 뻗기처럼 소품·손 동작이 중요한 컷. 초벌 구성은 살리고 그림체만 크게 바꿈'},
  {id:'hand',no:'⑧',name:'손 클로즈업',way:'방식 B',tab:'img2img',cn:[0.85,0,0.6],cnR:'0.85 / 0~0.6',dn:0.6,dnR:'0.55~0.65',ad:true,adDn:0.35,when:'손이 크게 나오는 컷'},
  {id:'still',no:'⑨',name:'정물·배경',way:'방식 B',tab:'img2img',cn:[0.85,0,0.8],cnR:'0.85 / 0~0.8',dn:0.35,ad:false,when:'인물 없는 소품·배경 컷'},
  {id:'faceinp',no:'④',name:'얼굴만 다시 그리기',way:'인페인트',tab:'inpaint',cn:[0.5,0,0.4],cnR:'0.5 / 0~0.4 (얼굴 각도 고정)',dn:0.5,dnR:'0.5 · 덜 바뀌면 0.55 · 각도가 틀어지면 0.45',ad:false,inp:{blur:12,pad:96,size:768},post:true,when:'③ 결과에서 몸·배경은 좋은데 얼굴이 캐릭터 같지 않을 때. ADetailer로는 잘 안 바뀌고 0.6까지 올리면 얼굴이 납작해짐'},
  {id:'eye',no:'⑤',name:'눈',way:'인페인트',tab:'inpaint',dn:0.3,ad:false,inp:{blur:4,pad:48,size:768},post:true,when:'눈색·속눈썹만 고칠 때. 한 눈씩'},
  {id:'mouth',no:'⑥',name:'입',way:'인페인트',tab:'inpaint',dn:0.35,dnR:'0.35~0.4',ad:false,inp:{blur:4,pad:96,size:512},post:true,sketch:true,when:'입 모양을 바꿀 때. Inpaint sketch로 입 모양을 그려서'},
  {id:'neck',no:'⑦',name:'목 이음새',way:'인페인트',tab:'inpaint',dn:0.3,ad:false,inp:{blur:8,pad:96,size:768},post:true,when:'픽셀 유동화 뒤 목 이음새'},
  {id:'merge',no:'⑩',name:'합성 마무리',way:'img2img',tab:'img2img',dn:0.2,dnR:'0.15~0.25',ad:false,post:true,when:'인물과 배경을 합친 뒤 SD로 다시 섞을 때. 마무리는 편집 툴에서'}];
const SDP_BY=Object.fromEntries(SDP.map(p=>[p.id,p]));
const SD_TAB={txt2img:'txt2img',img2img:'img2img',inpaint:'img2img · Inpaint'};
const SD_HAND=/(holding|reaching|grabbing|pointing|outstretched|carrying|hand on (?!(own )?hips?)|hands? (up|out|together|forward)|offering|handing|touching|writing|drinking|eating|picking)/;
const SD_TOUCHFACE=/(hand on (own )?(chin|cheek|face|mouth)|finger to (own )?(mouth|lips)|shushing|chin rest|head rest|covering (own )?(mouth|face)|hand to (own )?mouth|hand on own face)/;
const SD_BACK=/(from behind|facing away|back view|from side|profile)/;
// 컷에 맞는 프리셋 추천 → {id, why}
function sdAuto(x){const o=x.o,p=x.p,who=(o.layerCast||[]).map(c=>c.name),T=sdCutTags(x),act=T.act.join(', ');
  if(!who.length)return{id:'still',why:'인물이 없는 컷'};
  if(p.shot==='디테일')return SD_HAND.test(act)?{id:'hand',why:'손 동작 디테일 컷'}:{id:'face',why:'디테일(가까운) 컷'};
  if(p.shot==='클로즈업')return{id:'face',why:'얼굴이 크게 나오는 클로즈업'};
  if(p.shot==='중경'||p.shot==='효과 배경')return SD_HAND.test(act)||T.props.length?{id:'body',why:'상반신이지만 소품·손 동작이 중요한 컷'}:{id:'upper',why:'손 동작이 단순한 상반신'};
  return{id:'body',why:'얼굴이 작게 나오는 반신~전신 컷'}}
const sdpKey=i=>cutIdxOf(state.panels[i]);
const sdpPick=i=>{const k=sdpKey(i);return k<0?null:(SCENES[SCUR].pageEdits||[])[k]?.sdp||null};
function setSdp(i,id){const k=sdpKey(i);if(k<0)return;const E=SCENES[SCUR].pageEdits||=[],ed=E[k]||=({});if(id)ed.sdp=id;else delete ed.sdp;for(const f of SD_PRESET_F)delete ed[f];saveScenes()}
// 프리셋 + 컷마다 SD 마감 「상세 설정」·「결과 보고 조절하기」로 바꾼 값 — 프리셋에 딸린 값(ControlNet·디노이즈)은 프리셋을 바꾸면 지움
//   sdcnw·sdcns·sdcne = ControlNet Weight·시작·끝 · sddn = 디노이즈 · sdhrdn = Hires 디노이즈 / sdad(on|off)·sdaddn = ADetailer · sdsteps·sdcfg·sdseed = 컷마다 Steps·CFG·Seed
var SD_PRESET_F=['sdcnw','sdcns','sdcne','sddn','sdhrdn'],SD_CUT_F=[...SD_PRESET_F,'sdad','sdaddn','sdsteps','sdcfg','sdseed','sdw','sdh','sdup2','sdhr'];
// §192 SD만: ①이 선화 스케치면 img2img 프리셋(③⑧⑨)도 txt2img + ControlNet(방식 A)으로 — 선화를 바탕 그림으로 쓰면 선이 그대로 남아서. 색이 있는 레퍼런스면 바탕 그림(img2img) 그대로
const sdpLine=(x,P)=>P&&P.tab==='img2img'&&!P.post&&refMode(x.i)!=='ref'?{...P,tab:'txt2img',hires:true,dn:undefined,dnR:undefined,way:'방식 A',line:true,when:`${P.when} · ① 레퍼런스가 선화라 ControlNet으로 선만 따라 새로 그려요`}:P;
const sdpBase=x=>sdpLine(x,SDP_BY[sdpPick(x.i)]||SDP_BY[sdAuto(x).id]);
const sdpOf=x=>{const R=sdpOf0(x),h=sdEdit(x.i,'sdhr');let o=h&&R.tab==='txt2img'?{...R,hires:h==='on'}:R;if(o.cn&&!(+o.cn[0]>0))o={...o,cn:null,cnOff:true};return o};  // §204 Hires 켜기/끄기 · ControlNet 세기 0 = 끔
const sdpOf0=x=>{const B=sdpBase(x),e=f=>sdEdit(x.i,f),w=e('sdcnw'),s=e('sdcns'),en=e('sdcne'),d=e('sddn');if(w==null&&s==null&&en==null&&d==null)return B;
  return{...B,...(B.cn?{cn:[w!=null?+w:B.cn[0],s!=null?+s:B.cn[1],en!=null?+en:B.cn[2]]}:{}),...(d!=null&&B.dn!=null?{dn:+d}:{})}};
// 공통 세팅 + 이 컷만 바꾼 Steps·CFG·Seed·Hires 디노이즈
const sdComOf=x=>{const e=f=>sdEdit(x.i,f),o={...SDCOM,seed:-1};for(const [f,k] of [['sdsteps','steps'],['sdcfg','cfg'],['sdseed','seed'],['sdhrdn','hrDn']]){const v=e(f);if(v!=null)o[k]=+v}return o};

// ---------- SD(WebUI) 프롬프트 ----------
// 기본 프롬프트에서 컷마다 바뀌는 자리(자세·표정·시선·화면 범위·바탕)를 찾아 빼는 태그
const SD_SLOT=/^(standing|sitting|indian style|seiza|kneeling|squatting|lying|on back|on stomach|relaxed posture|upright posture|straight back|contrapposto|leaning (forward|back|on [\w ]+)|hands? on [\w' ]+|hands? (up|down|behind back|in pockets)|hand at [\w ]+|open hand|arms? (up|crossed|behind back|at sides)|crossed arms|walking|running|jumping|looking at (viewer|another)|looking (away|back|up|down|to the side)|facing (viewer|away)|(front|side|back) view|from (side|behind|above|below)|(light |gentle )?smile|smirk|grin|laughing|parted lips|closed mouth|open mouth|(half-)?closed eyes|expressionless|serious|(slight )?head tilt|cowboy shot|full body|upper body|lower body|portrait|close-up|wide shot|very wide shot|white background|simple background|grey background)$/i;
const SD_FEET=/^(barefoot|visible ankles|pants gathered at ankles|calf-length robe|feet|toes|ankles)$/i;
const sdName=t=>String(t).trim().replace(/^\(+|\)+$/g,'').replace(/:[\d.]+$/,'').trim().toLowerCase();
const SD_FRAME={설정:'very wide shot, full body',전경:'full body, wide shot',전신:'full body',중경:'cowboy shot',클로즈업:'portrait, close-up','효과 배경':'upper body',디테일:'close-up'};
const SD_ANG={하이앵글:'from above',로우앵글:'from below',탑뷰:'from above, top-down'};
const SD_NEG_TEXT='text, speech bubble, english text, watermark';
const SD_BG_OFF=['scenery','gradient background','black background','dark background'];
function sdSplit(t){return String(t||'').split(/\bBREAK\b/)}
function sdTags(s){return String(s||'').split(',').map(x=>x.trim()).filter(Boolean)}
const uniqTags=a=>{const s=new Set();return a.filter(t=>{const k=sdName(t);if(!k||s.has(k))return false;s.add(k);return true})};
// ---------- SD 작업 DB(rough/sd-db.js) — 블록·구도·표정·상황별 네거티브·정물·쓰지 말 태그·톤 ----------
const SDK=()=>window.SD_DB||{};
const kitOf=name=>{const k=SDBASE[name]?.kit;return k&&SDK().kit?.[k]||null};
// 영역별 고정(§183): 블록 인물은 저장한 글 대신 늘 블록의 영역 순서(sections) 그대로 + 블록 네거티브 · 「직접 고치기」(own)면 저장한 글
const kitTpl=K=>K.sections?K.sections.map(s=>s?`${s[1]},`:'').join('\n'):`${K.front},\n{구도}, {표정},\n${K.face},\n{의상},\n${K.back}`;
// §186 영역 표: 고정(블록 글 그대로) · 컷마다(화면·동작·표정·의상·소품·배경) — slots가 없으면 무엇이 들어가는지 설명
const SD_SLOT_DESC={화면:'화면 범위 · 앵글 (컷 글) — 예: cowboy shot, straight-on, eye level',동작:'동작 · 시선 (컷 글) · 소품 칸이 없으면 보이는 소품도 — 예: reaching towards viewer, outstretched arm',표정:'표정 블록(컷 감정) · 없으면 감정 태그',의상:'상반신 · 허리까지 보이면 바지·허리띠 추가 · 전신은 전신 블록',소품:'보이는 소품이 있을 때만',배경:'장소 · 없으면 white background, simple background',구도:'화면 범위 · 앵글 · 동작 · 시선 (컷 글)'};
// §188 i(컷 번호)를 주면 영역마다 「추가」 칸 — 적은 태그는 그 영역 끝에 붙음(이 컷만)
function sdPosRows(K,slots,i){const add=i!=null?sdAddOf(i):{};return `<div class="sd-rows" role="table" aria-label="포지티브 영역">${K.sections.map(s=>{if(!s)return '';const m=String(s[1]).match(/^\{(.+)\}$/),k=m?.[1],v=k?(slots?slots[k]:''):s[1];
  return `<div class="sd-row${k?' var':''}" role="row"><span class="sd-rl" role="cell">${esc(s[0])}</span><span class="sd-rb" role="cell">${k?'컷마다':'고정'}</span><span class="sd-rv" role="cell">${k?(slots?(v?esc(v):'<i>없음 · 이 줄은 빠져요</i>'):`<i>${esc(SD_SLOT_DESC[k]||'')}</i>`):esc(v)}${i!=null?`<input type="text" class="sd-add${add[s[0]]?' on':''}" data-sdadd="${i}" data-k="${esc(s[0])}" value="${esc(add[s[0]]||'')}" placeholder="+ 추가 (이 컷만 · ${esc(s[0])} 끝에 붙어요)" aria-label="${esc(s[0])}에 추가할 태그" spellcheck="false">`:''}</span></div>`}).join('')}</div>`}
// 컷별 영역 추가 태그 {영역 이름: '태그, 태그'} — 앞뒤 쉼표는 정리
function sdAddOf(i){const a=sdEdit(i,'sdadd')||{},o={};for(const k in a){const v=String(a[k]||'').trim().replace(/^,+|,+$/g,'').trim();if(v)o[k]=v}return o}
const sdBaseOf=nm=>{const B=SDBASE[nm]||{},K=kitOf(nm);return K&&!B.own?{...B,pos:kitTpl(K),neg:K.neg,fixed:true}:B};
const anyKit=()=>Object.values(SDBASE).map(b=>b&&b.kit&&SDK().kit?.[b.kit]).find(Boolean)||null;
const sdEdit=(i,f)=>{const k=cutIdxOf(state.panels[i]);return k<0?null:(SCENES[SCUR].pageEdits||[])[k]?.[f]??null};
function setSdEdit(i,f,v){const k=cutIdxOf(state.panels[i]);if(k<0)return;const E=SCENES[SCUR].pageEdits||=[],ed=E[k]||=({});if(v==null)delete ed[f];else ed[f]=v;saveScenes()}
// 태그 하나씩 바꾸기(쉼표·줄바꿈·BREAK 모양은 그대로) — fn(태그) → 글 / null(빼기)
function sdMapTags(str,fn){return String(str||'').replace(/[^,\n]+/g,tok=>{const t=tok.trim();if(!t||t==='BREAK'||/^<lora:/.test(t))return tok;const r=fn(t);return r==null?'':(tok.match(/^\s*/)[0]+r)}).replace(/(,[ \t]*){2,}/g,', ').replace(/^\s*,\s*|,\s*$/g,'').replace(/,[ \t]*\n/g,',\n').replace(/\n[ \t]*,/g,'\n')}  // 빈 줄(영역 구분)은 그대로
// 구도 블록은 없앰(§186) — {구도}는 컷 글에서 읽은 화면 범위·앵글·시선·동작 태그만
const sdCompOf=()=>null;
// 표정 블록(블록을 쓰는 인물만): 컷 감정 → 블록, 그 인물 대사가 있으면 입 벌린 웃음(pageEdits[컷].sdexpr로 바꿈)
function sdExprOf(x,main,key='sdexpr'){const K=kitOf(main);if(!K)return null;const v=sdEdit(x.i,key);let id=v!=null?v:(K.exprByEmo?.[x.p.emo]||'');
  if(v==null&&id&&(x.p.dialogs||[]).some(d=>d.who===main)&&(id==='playful'||id==='closed'))id='talk';return id&&K.expr[id]?{id,...K.expr[id]}:null}
const SD_FRAMETAG=/^(upper body|portrait|close-up|cowboy shot|full body|wide shot|very wide shot)$/;
// 컷의 자세·표정·구도·바탕 태그(글콘티 해석 + 샷·앵글 + 감정 + 장소 + 보이는 소품)
function sdCutTags(x){const o=x.o,p=x.p,who=(o.layerCast||[]).map(c=>c.name),main=o.who||who[0]||'';
  const act=uniqTags([...((o.read?.per||{})[main]||[]),...((o.read?.spatial)||[])]).filter(t=>!/^(motion blur)$/.test(t));
  const expr=(NAI.EXPR?.[p.emo]||[]).slice(0,3),frame=SD_FRAME[p.shot]||'cowboy shot',ang=SD_ANG[p.ang]||'',place=(o.place||[]).filter(t=>!/^(indoors|outdoors)$/.test(t));
  const props=(o.props||[]).flatMap(v=>sdTags(v.tags));
  if(!who.length)return{act:[],expr:[],frame:sdTags(frame).filter(t=>!/^(full body|cowboy shot|upper body|portrait)$/.test(t)),ang:sdTags(ang),bg:place.length?place:['white background','simple background'],place,props,looking:[]};
  return{act,expr,frame:sdTags(frame),ang:sdTags(ang),bg:place.length?place:['white background','simple background'],place,props,looking:act.some(t=>/^looking/.test(t))?[]:['looking at viewer']}}
// base: {pos, neg} 작가가 쓰던 WebUI 프롬프트 → 자리 바꿔 끼운 {pos, neg, note}. 캐릭터 네거티브가 비면 공통 네거티브
// 자리표: {자세}(컷 태그 전부) · {구도}(동작·화면·앵글·시선) · {표정}(표정 블록 또는 감정 태그) · {의상}(블록 인물: 화면 범위별 의상)
function sdBuild(x){const o=x.o,who=(o.layerCast||[]).map(c=>c.name),main=o.who||who[0]||'',B=sdBaseOf(main),T=sdCutTags(x),K=kitOf(main),C=sdCompOf(x,T),E=sdExprOf(x,main);
  const sitting=T.act.some(t=>/sitting|kneeling|squatting|seiza|indian style|lying/.test(t))||/sitting/.test(C?.pos||''),cropped=!T.frame.includes('full body');
  const compTags=C?sdTags(C.pos):[],exprTags=E?sdTags(E.pos):T.expr,frame=compTags.some(t=>SD_FRAMETAG.test(sdName(t)))?[]:T.frame;
  const actW=T.act.map((t,k)=>k<2?`(${t}:1.2)`:t),looking=compTags.some(t=>/^looking|^facing/.test(sdName(t)))?[]:T.looking;
  const cut=uniqTags([...compTags,...actW,...looking,...exprTags,...frame,...T.ang,...T.props,...T.bg]);
  const many=who.length>1,note=[];
  let pos,slots=null;
  if(B.pos&&B.pos.trim()){
    const parts=sdSplit(B.pos).map(s=>s.trim());
    const clean=s=>sdTags(s).filter(t=>!SD_SLOT.test(sdName(t))&&!(cropped&&SD_FEET.test(sdName(t)))&&!(sitting&&/^(tall|long legs)$/.test(sdName(t)))&&!(many&&/^solo$/.test(sdName(t))));
    if(/\{(구도|화면|동작|표정|의상|소품|배경)\}/.test(B.pos)){
      const hasProp=/\{소품\}/.test(B.pos),comp=uniqTags([...compTags,...actW,...looking,...frame,...T.ang,...(hasProp?[]:T.props)]).join(', ');
      // §186 {화면}=화면 범위·앵글(cowboy shot, straight-on, eye level) · {동작}=동작·시선 — 둘 다 컷 글에서
      const scr=uniqTags([...frame,...T.ang]).join(', '),act=uniqTags([...(B.fixed?T.act:actW),...looking,...(hasProp?[]:T.props)]).join(', ');  // 고정 블록은 동작에 가중치를 붙이지 않음
      const full=T.frame.includes('full body')||/full body/.test(C?.pos||''),cow=T.frame.includes('cowboy shot')||/cowboy shot/.test(C?.pos||'');
      const wear=K?.costume?(full?K.costume.full:cow?`${K.costume.upper}, ${K.costume.waist}`:K.costume.upper):'';
      slots={화면:scr,동작:act,표정:uniqTags(exprTags).join(', '),의상:wear,소품:uniqTags(T.props).join(', '),배경:T.bg.join(', ')};  // 장소가 없으면 white background, simple background
      if(B.fixed&&K?.sections){  // §186 고정 블록은 칸만 채우고 그대로(겹친 태그 지우기 등 가공 없음) · §188 영역 끝에 컷별 「추가」
        const add=sdAddOf(x.i);
        pos=K.sections.map(s=>{if(!s)return '';const m=String(s[1]).match(/^\{(.+)\}$/),v=String((m?slots[m[1]]:s[1])||'').replace(/,\s*$/,'');const l=[v,add[s[0]]].filter(Boolean).join(', ');return l?`${l},`:null})
          .filter(l=>l!=null).join('\n').replace(/\n{3,}/g,'\n\n').trim();  // 빈 자리 줄(소품 없음 등)은 뺌
      }else{
        pos=B.pos.replace(/\{자세\}|\{구도\}/g,comp);for(const k in slots)pos=pos.replace(new RegExp(`\\{${k}\\}`,'g'),slots[k]);
        pos=pos.split('\n').filter(l=>!/^\s*,\s*$/.test(l)).join('\n');  // 빈 자리 줄(소품 없음 등)은 뺌
        const seen=new Set(),dd=t=>{const n=sdName(t);if((many&&n==='solo')||(sitting&&/^(tall|long legs)$/.test(n))||seen.has(n))return null;seen.add(n);return t};  // 블록끼리 겹친 태그는 앞의 것만
        pos=pos.split('\n').map(l=>{if(!l.trim())return '';const r=sdMapTags(l,dd).trim();return r?(/,\s*$/.test(l)?`${r},`:r):null}).filter(l=>l!=null).join('\n').replace(/\n{3,}/g,'\n\n').trim();  // 줄(영역)·빈 줄 그대로
      }
      if(C)note.push(`구도 블록 「${C.label}」${C.note?` — ${C.note}`:''}`);if(E)note.push(`표정 블록 「${E.label}」${E.note?` — ${E.note}`:''}`);
    }else if(/\{자세\}/.test(B.pos))pos=B.pos.replace(/\{자세\}/g,cut.join(', '));
    else{const first=clean(parts[0]);pos=[[...first,...cut].join(', '),...parts.slice(1).map(s=>clean(s).join(', '))].filter(Boolean).join('\nBREAK\n')}
    if(many){const others=who.filter(n=>n!==main).map(n=>String(NAITAGS[n]||'').trim()).filter(Boolean);if(others.length)pos+=`\nBREAK\n${others.join(', ')}`;note.push(`인물 ${who.length}명 — ${main} 기본 프롬프트에 다른 인물 외형을 BREAK 뒤로 붙였어요. 인물이 섞이면 Regional Prompter로 칸을 나누세요`)}
  }else{
    const chars=(o.chars||[]).map(c=>c.prompt).filter(Boolean);
    pos=uniqTags([...sdTags(o.base).filter(t=>!/^(negative space|no text)$/.test(sdName(t))),...chars.flatMap(sdTags),...cut,'masterpiece','best quality']).join(', ');
    if(main)note.push(`${main}의 SD 기본 프롬프트가 없어서 NovelAI 태그로 만들었어요. 위 「캐릭터 SD 기본 프롬프트」에 쓰던 프롬프트를 붙이면 자세만 바꿔 끼워요`);
    if(C)note.push(`구도 블록 「${C.label}」을 넣었어요${C.note?` — ${C.note}`:''}`);
  }
  {const ex=sdAddOf(x.i).__끝;if(ex)pos=B.fixed?`${pos.replace(/[,\s]+$/,'')},\n${ex},`:`${pos.replace(/[,\s]+$/,'')}, ${ex}`}  // §193 「한글로 태그」·직접 추가한 포지티브 끝 태그(이 컷만)
  let posList=sdTags(pos.replace(/\n?BREAK\n?/g,',')).map(sdName);
  if(!B.fixed&&posList.some(t=>/^looking (away|back|up|down|to the side|at another)/.test(t))&&!/looking at viewer/.test(C?.pos||'')){pos=sdMapTags(pos,t=>sdName(t)==='looking at viewer'?null:t);posList=posList.filter(t=>t!=='looking at viewer')}
  const posNames=new Set(posList),flower=posList.some(t=>/blossom|flower|branch|petal/.test(t));
  const baseNeg=B.neg&&B.neg.trim()?B.neg:SDCOM.neg;
  // 상황별 줄은 맨 앞에(표정 블록 · 꽃이 나오는 컷)
  const front=[...sdTags(E?.neg),...sdTags(C?.neg),...(flower?sdTags('(peach:1.3), fruit, (falling petals:1.3), floating petals'):[])];
  let neg=uniqTags([...front,...sdTags(baseNeg.replace(/\n/g,',')).filter(t=>!(cropped&&/^cropped$/.test(sdName(t)))&&!(flower&&/^(flower|petals)$/.test(sdName(t)))),...(sitting?['standing']:[]),...sdTags(SD_NEG_TEXT)]).filter(t=>!posNames.has(sdName(t))&&!sdClash(sdName(t),posList)).join(', ');
  if(B.fixed)neg=String(B.neg).trim();  // §186 고정 네거티브는 작가 글 그대로(앞에 붙이기 · 겹친 태그 빼기 없음)
  const e=promptEditOf(x.i);if(e?.sdpos!=null)pos=e.sdpos;if(e?.sdneg!=null)neg=e.sdneg;
  return{pos,neg,note,C,E,K,slots,fixed:!!B.fixed,edited:e?.sdpos!=null||e?.sdneg!=null}}
// 네거티브 태그가 포지티브의 다른 이름 태그와 부딪히면 뺌(예: headwear ↔ maid headdress)
const SD_CLASH={headwear:/(headdress|headwear|\bhat\b|\bcap\b|bonnet|hood|crown|tiara|veil|hairband)/,'hair ornament':/(hair (ornament|ribbon|flower|clip|bow)|hairpin|scrunchie)/,jewelry:/(earring|necklace|\bring\b|bracelet|jewel|pendant|brooch)/,
  flower:/(flower|rose|petal|bouquet)/,petals:/(petal|rose|flower)/,blush:/(blush|embarrass)/,tears:/(tear|crying)/,sweat:/sweat/};
const sdClash=(n,pos)=>{const r=SD_CLASH[n];return !!r&&pos.some(t=>t!==n&&r.test(t))};
const sdLoras=person=>{const off=new Set(Object.values(SDK().kit||{}).flatMap(k=>(k.loras||[]).filter(l=>l.person).map(l=>l.file)));return(String(SDCOM.loras||'').match(/<lora:[^>]+>/g)||[]).filter(l=>person!==false||!off.has(l.slice(6).replace(/:[\d.]+>$/,'')))};
const withLoras=(pos,person)=>{const add=sdLoras(person).filter(l=>!pos.includes(l.replace(/:[\d.]+>$/,':')));return add.length?`${pos}, ${add.join(', ')}`:pos};
// 쓰지 말 태그 → 대신 쓸 태그(DB banned) · 블록 인물 전용 줄은 블록 인물에만
function sdBan(str,scope,kitOn,hits){const L=(SDK().banned||[]).filter(b=>b[4]&&(b[3]===scope||b[3]==='all')&&(!b[5]||kitOn)).map(b=>({re:new RegExp(b[4],'i'),to:b[2],tag:b[0]}));if(!L.length)return str;
  return sdMapTags(str,t=>{const n=sdName(t),b=L.find(b=>b.re.test(n));if(!b)return t;hits.push(`${n} → ${b.to&&!/^(빼기|쓰지)/.test(b.to)?b.to:'뺌'}`);return !b.to||/^(빼기|쓰지)/.test(b.to)?null:b.to})}
// 톤 보정(하얗게 뜸 · 색이 쨍함) — pageEdits[컷].sdtone
function sdToneApply(pos,neg,id){const T=SDK().tone?.[id];if(!T)return{pos,neg};const rw=t=>{const n=sdName(t);return T.reweight&&T.reweight[n]!=null?`(${n}:${T.reweight[n]})`:t};
  const rmP=new Set(T.posRemove||[]),rmN=new Set(T.negRemove||[]);
  pos=sdMapTags(pos,t=>rmP.has(sdName(t))?null:rw(t));neg=sdMapTags(neg,t=>rmN.has(sdName(t))?null:rw(t));
  const pn=new Set(sdTags(pos.replace(/\n/g,',')).map(sdName)),nn=new Set(sdTags(neg.replace(/\n/g,',')).map(sdName));
  const ap=(T.posAdd||[]).filter(t=>!pn.has(sdName(t))),an=(T.negAdd||[]).filter(t=>!nn.has(sdName(t)));
  return{pos:ap.length?`${pos}, ${ap.join(', ')}`:pos,neg:an.length?`${neg}, ${an.join(', ')}`:neg}}
// 인물 얼굴 태그(머리·눈·피부·성별) — ADetailer·눈·목 프롬프트에
function sdFace(name){const src=String(sdBaseOf(name).pos||NAITAGS[name]||'').replace(/<[^>]+>/g,',').replace(/\bBREAK\b|\{[^}]*\}/g,',');
  const tags=sdTags(src).filter(t=>!/^</.test(t)&&/(hair|eyes|pupils|eyelashes|bangs|ahoge|skin|^mature|handsome|beautiful)/.test(sdName(t))&&!/(ornament|ribbon|clip|band|accessory|headdress|hat)/.test(sdName(t)));
  const g=sdTags(src).map(sdName).find(t=>/^(1boy|1girl|boy|girl)$/.test(t))||'';
  return{tags,gender:g?(/boy/.test(g)?'1boy':'1girl'):'',male:/boy/.test(g)||/\b(male|man)\b/.test(src)}}
// §194 ADetailer 2nd(손) 프롬프트 — 그림체 꼬리를 붙여 손만 다시 그림
// §203 ADetailer 품질: 얼굴·손 다시 그리기에도 본 프롬프트의 LoRA를 붙임(없으면 그림체·얼굴이 원본과 달라짐) · 칸마다 1024 정사각으로 · 둘레 여유 64
const SD_AD_PAD=64,sdPosLoras=pos=>String(pos||'').match(/<lora:[^>]+>/gi)||[];
const sdAdLora=(ad,pos)=>{const L=[...new Set(sdPosLoras(pos))].filter(l=>!String(ad||'').toLowerCase().includes(l.toLowerCase()));return L.length?[...L,ad].filter(Boolean).join(', '):ad};
const sdAdHand=pos=>({pos:sdAdLora([SDCOM.adHand,SDCOM.adTail].filter(Boolean).join(', '),pos),neg:SDCOM.adHandNeg||''});
const sdAdBox=()=>({ad_inpaint_only_masked:true,ad_inpaint_only_masked_padding:SD_AD_PAD,ad_use_inpaint_width_height:true,ad_inpaint_width:SD_AD_RES,ad_inpaint_height:SD_AD_RES});
// ADetailer 켜기·끄기 판단 → {on, dn, why}
// ADetailer: 컷에서 직접 켬/끔·세기를 정했으면 그 값, 아니면 자동 판단
function sdAd(x,P){const a=sdAdAuto(x,P),v=sdEdit(x.i,'sdad'),dn=sdEdit(x.i,'sdaddn'),d0=a.dn||P.adDn||0.4;
  if(v==='off')return{on:false,why:'직접 끔'};if(v==='on')return{on:true,dn:dn!=null?+dn:d0,why:'직접 켬'};
  return a.on&&dn!=null?{...a,dn:+dn}:a}
function sdAdAuto(x,P){const T=sdCutTags(x),s=[...T.act,...T.ang].join(', '),many=(x.o.layerCast||[]).length>1,who=(x.o.layerCast||[]).map(c=>c.name),C=sdCompOf(x,T),E=sdExprOf(x,x.o.who||who[0]||'');
  if(P.ad&&(C?.adOff||E?.adOff))return{on:false,why:`「${(C?.adOff?C:E).label}」이라 끔`};
  if(P.ad&&SD_TOUCHFACE.test(s))return{on:false,why:'손이 얼굴에 닿는 컷이라 끔(손가락이 뭉개짐)'};
  if(P.ad&&SD_BACK.test(s))return{on:false,why:'뒷모습·옆모습이라 끔(엉뚱한 곳을 얼굴로 잡음)'};
  if(P.ad)return{on:true,dn:P.adDn||0.4,why:`기본 켬 · 1st 얼굴(${SDCOM.adModel})${SDCOM.adModel2?` · 2nd 손(${SDCOM.adModel2})`:''}${many?' · 인물 여러 명':''}`};
  if(many&&(P.id==='face'||P.id==='upper'))return{on:false,why:'인물이 여럿이라 얼굴이 작으면 켜기(0.35)'};
  return{on:false,why:''}}
// 프리셋에 맞춘 최종 프롬프트 → {pos, neg, adPos, adNeg, note}
function sdFin(x,P){const b=sdBuild(x),o=x.o,who=(o.layerCast||[]).map(c=>c.name),main=o.who||who[0]||'',T=sdCutTags(x),F=sdFace(main),K=b.K,E=b.E,S=SDK().still;
  const propNames=uniqTags(T.props.map(t=>sdName(t).split(/\s+/).slice(-1)[0]).filter(Boolean));let pos=promptEditOf(x.i)?.sdpos!=null?b.pos:withLoras(b.pos,who.length?undefined:false),neg=b.neg;/* §205 직접 고친(PNG에서 가져온) 포지티브는 공통 LoRA를 더 붙이지 않음 */const note=[...b.note],hits=[];
  const tail=sdTags(SDCOM.adTail),exprTags=E?sdTags(E.pos):T.expr;
  if(P.id==='faceinp'){
    if(T.place.length)pos=uniqTags([...pos.split(/,\s*/).filter(t=>!/^(white background|simple background)$/.test(sdName(t))),...T.place]).join(', ');
    else note.push('뒤 블록의 white background, simple background를 실제 배경 태그(예: blue sky, outdoors)로 바꾸세요');
    const keep=neg.split(/,\s*/).filter(t=>!SD_BG_OFF.includes(sdName(t)));
    neg=[...(F.male?['(beard:1.4)','(facial hair:1.4)','stubble']:[]),...keep,...propNames.map(t=>`(${t}:1.3)`)].join(', ');
  }else if(P.id==='eye'||P.id==='mouth'||P.id==='neck'){
    const eye=F.tags.filter(t=>/(eyes|pupils|eyelashes)/.test(sdName(t))),skin=F.tags.filter(t=>/skin/.test(sdName(t)));
    const mouth=exprTags.filter(t=>/(mouth|smile|lips|teeth|grin|frown|pout)/.test(sdName(t)));
    const core=K?.inpaint&&P.id!=='mouth'?sdTags(K.inpaint[P.id]):P.id==='eye'?['face',...eye,'thin eyelashes','natural eyes']:P.id==='mouth'?['face',...(mouth.length?mouth:K?.inpaint?sdTags(K.inpaint.mouth).slice(1):['closed mouth'])]:['neck','collarbone',...skin,'smooth skin'];
    pos=[...sdLoras(),...uniqTags([...core,...tail])].join(', ');neg=K?.adNeg||SDCOM.adNeg;
    if(P.id==='mouth')note.push('close-up, mouth 태그는 쓰지 않아요(입술이 두 겹으로 겹침)');
  }else if(!who.length&&S&&(anyKit()||P.id==='still')&&!b.edited){
    // 정물·배경: no humans로 시작, 그림체 고정 태그(인물용 soft lining·detailed hair depiction 빼고), 네거티브 앞에 사람 막기
    const KK=anyKit(),style=KK?sdTags(KK.back).filter(t=>!S.styleOmit.includes(sdName(t))&&!(T.place.length&&/^(white background|simple background)$/.test(sdName(t)))):['masterpiece','best quality'];
    pos=uniqTags([...sdTags(S.front.replace(/^(<lora:[^>]+>)\s*/,'$1, ')),...T.frame,...T.ang,...T.props,...T.place,...style]).join(', ');
    neg=uniqTags([...sdTags(S.negFront),...sdTags(neg)]).filter(t=>!/^(scenery)$/.test(sdName(t))||!/scenery/.test(pos)).join(', ');
    note.push('정물·배경: no humans로 시작, 인물용 LoRA(e32)와 soft lining·detailed hair depiction은 빼고, 네거티브 앞에 사람 막기');
    {const ex=sdAddOf(x.i).__끝;if(ex)pos=`${pos.replace(/[,\s]+$/,'')}, ${ex}`}  // §193 정물·배경도 끝 태그
  }
  if(!b.fixed&&(P.id==='hand'||b.C?.id==='hand'||b.C?.id==='reach')){const hn=sdTags('(extra fingers:1.3), (fused fingers:1.3), extra hands, long nails'),have=new Set(sdTags(neg).map(sdName));neg=[...hn.filter(t=>!have.has(sdName(t))),neg].join(', ')}
  if(!b.edited){if(!b.fixed){pos=sdBan(pos,'pos',!!K,hits);neg=sdBan(neg,'neg',!!K,hits)}const tn=sdEdit(x.i,'sdtone');if(tn){const r=sdToneApply(pos,neg,tn);pos=r.pos;neg=r.neg;note.push(`톤 보정 「${SDK().tone[tn].label}」 — ${SDK().tone[tn].note}`)}}
  if(hits.length)note.push(`쓰지 말 태그를 바꿨어요: ${uniqTags(hits).join(' · ')}`);
  const comp=T.act.filter(t=>/(head tilt|from side|profile|looking (up|down|away|back))/.test(t)),angAd=T.ang.some(t=>/from below/.test(t))?['looking up']:[];
  let adPos=K?.adPos?sdMapTags(K.adPos.replace(/\{구도\}/g,uniqTags([...comp,...angAd]).join(', ')).replace(/\{표정\}/g,uniqTags(exprTags).join(', ')),t=>t):uniqTags([F.gender,'face',...comp,...angAd,...F.tags,...exprTags,...tail].filter(Boolean)).join(', ');
  const adNames=new Set(sdTags(adPos).map(sdName));
  const adNeg=uniqTags([...sdTags(K?.adNeg||SDCOM.adNeg),...propNames.map(t=>`(${t}:1.4)`)]).filter(t=>!adNames.has(sdName(t))).join(', ');
  const e=promptEditOf(x.i);if(e?.sdad!=null)adPos=e.sdad;adPos=sdAdLora(adPos,pos);  // §205 직접 고친 ADetailer 프롬프트에도 본 프롬프트 LoRA(없을 때만)
  return{pos,neg,adPos,adNeg,note,C:b.C,E,K,slots:b.slots,fixed:b.fixed}}
// 크기: 컷에서 직접 정했으면(sdw·sdh, 64 배수) 그 값, 아니면 자동(인페인트 정사각 · 레퍼런스 비율 · 컷 비율)
const sdSize=(x,P)=>{const w=sdEdit(x.i,'sdw'),h=sdEdit(x.i,'sdh');return w!=null&&h!=null?[+w,+h]:sdSizeAuto(x,P)};
const sdSizeAuto=(x,P)=>{if(P.inp)return[P.inp.size,P.inp.size];if(typeof refMode==='function'&&refMode(x.i)==='ref'){const d=draftDim(x),k=Math.sqrt(1024*1024/(d[0]*d[1])),sn=v=>Math.max(64,Math.round(v*k/64)*64);return[sn(d[0]),sn(d[1])]}return[x.o.size.w,x.o.size.h]};  // 레퍼런스 컷은 초벌(레퍼런스) 비율 · SDXL 64 배수
// 그리는 계획: SDXL은 약 100만 픽셀에서 잘 그림 — 목표가 그보다 많이 크면(긴 쪽 1536 넘거나 175만 픽셀 넘음) 그 크기로 바로 그리면 몸이 늘어나고 깨짐.
//   → 약 100만 픽셀(같은 비율)로 그리고 키움: txt2img는 Hires로 목표 크기까지(hr_resize) · img2img는 WebUI 업스케일러로 목표 크기까지
//   작은 크기는 예전 그대로(txt2img Hires는 공통 배율 1.2). up2 = 생성 뒤 2배 키우기(업스케일러)
const SD_NATIVE=1024*1024,SD_AD_RES=1024; // ADetailer 얼굴을 그림 전체 크기가 아니라 1024로 다시 그림(큰 그림에서 얼굴 깨짐 방지)
function sdPlan(x,P){const[w,h]=sdSize(x,P),C=sdComOf(x),up2=sdEdit(x.i,'sdup2')==='on',big=!P.inp&&(Math.max(w,h)>1536||w*h>1.75*SD_NATIVE);
  if(!big)return{w,h,bw:w,bh:h,big:false,hr:P.hires?{scale:+C.hrScale}:null,post:null,up2,out:P.hires?[Math.round(w*C.hrScale/8)*8,Math.round(h*C.hrScale/8)*8]:[w,h]};
  const k=Math.sqrt(SD_NATIVE/(w*h)),r8=v=>Math.max(256,Math.round(v*k/8)*8),bw=r8(w),bh=r8(h);
  return P.tab==='txt2img'?{w,h,bw,bh,big:true,hr:{rx:w,ry:h},post:null,up2,out:[w,h]}:{w,h,bw,bh,big:true,hr:null,post:[w,h],up2,out:[w,h]}}
const sdQ=s=>'"'+String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\s*\n\s*/g,' ')+'"';
// WebUI 생성 정보(PNG Info와 같은 꼴) — 프롬프트 칸에 붙여 넣고 ↙(Read generation parameters) 누르면 값이 칸에 들어감
function sdInfo(x,P){const C=sdComOf(x),f=sdFin(x,P),ad=sdAd(x,P),L=sdPlan(x,P);
  const a=[`Steps: ${C.steps}`,`Sampler: ${C.sampler}`,`Schedule type: ${C.sched}`,`CFG scale: ${C.cfg}`,...(C.seed>=0?[`Seed: ${C.seed}`]:[]),`Size: ${L.bw}x${L.bh}`];
  if(L.hr&&L.hr.rx)a.push(`Denoising strength: ${C.hrDn}`,`Hires resize: ${L.hr.rx}x${L.hr.ry}`,`Hires upscaler: ${C.hrUp}`);
  else if(P.hires)a.push(`Denoising strength: ${C.hrDn}`,`Hires upscale: ${C.hrScale}`,`Hires upscaler: ${C.hrUp}`);else if(P.dn!=null)a.push(`Denoising strength: ${P.dn}`);
  if(P.inp)a.push(`Mask blur: ${P.inp.blur}`,'Inpaint area: Only masked',`Masked area padding: ${P.inp.pad}`,'Masked content: original');
  if(P.cn)a.push(`ControlNet 0: "Module: ${C.cnMod}, Model: ${C.cnModel}, Weight: ${P.cn[0]}, Resize Mode: Crop and Resize, Guidance Start: ${P.cn[1]}, Guidance End: ${P.cn[2]}, Pixel Perfect: True, Control Mode: Balanced"`);
  if(ad.on)a.push(`ADetailer model: ${C.adModel}`,`ADetailer prompt: ${sdQ(f.adPos)}`,`ADetailer negative prompt: ${sdQ(f.adNeg)}`,`ADetailer confidence: ${C.adConf}`,'ADetailer mask only top k largest: 1',`ADetailer denoising strength: ${ad.dn}`,'ADetailer inpaint only masked: True',`ADetailer inpaint padding: ${SD_AD_PAD}`,'ADetailer use inpaint width height: True',`ADetailer inpaint width: ${SD_AD_RES}`,`ADetailer inpaint height: ${SD_AD_RES}`,...(C.adModel2?[`ADetailer model 2nd: ${C.adModel2}`,`ADetailer prompt 2nd: ${sdQ(sdAdHand(f.pos).pos)}`,`ADetailer negative prompt 2nd: ${sdQ(sdAdHand().neg)}`,`ADetailer confidence 2nd: ${C.adConf2}`,`ADetailer denoising strength 2nd: ${C.adDn2}`,'ADetailer inpaint only masked 2nd: True',`ADetailer inpaint padding 2nd: ${SD_AD_PAD}`,'ADetailer use inpaint width height 2nd: True',`ADetailer inpaint width 2nd: ${SD_AD_RES}`,`ADetailer inpaint height 2nd: ${SD_AD_RES}`]:[]));
  return `${f.pos}\nNegative prompt: ${f.neg}\n${a.join(', ')}`}
const sdCopy=x=>{const s=sdBuild(x);return `${s.pos}\nNegative prompt: ${s.neg}`};  // 프롬프트만(포지티브 + 네거티브)
const sdCopyP=(x,P)=>{const f=sdFin(x,P);return `${f.pos}\nNegative prompt: ${f.neg}`};
// 할 일(직접 해야 하는 것) — 은휘 작업 가이드 순서
function sdTodo(x,P,ad){const d=P.id==='merge'?'③ 컷 그림':'① 레퍼런스',[w,h]=sdSize(x,P),C=SDCOM;
  const paste=`<b>C</b> 키(설정 통째로 복사) → <b>${SD_TAB[P.tab]}</b> 프롬프트 칸에 붙여 넣고 <b>↙</b>`,adL=ad.on?'':'<b>ADetailer 끄기</b> 확인';
  if(P.tab==='txt2img')return[paste,`ControlNet 칸에 <b>${d}</b> 직접 올리기 (t2i는 꼭)`,`Enable · Pixel Perfect · ${esc(C.cnMod)} · ${esc(C.cnModel)} 확인 → 💥로 선화 확인`,`크기 ${w}×${h} (초벌 비율과 같게)`,adL,'생성 → 결과를 ③ SD 마감에 Ctrl+V'].filter(Boolean);
  if(P.id==='faceinp')return['Inpaint 탭에 <b>③ 방식 B 결과</b> 올리기','얼굴과 앞머리 안쪽만 마스크 — 목·옷깃·머리 윗선은 빼기(칠하면 머리 둘레에 밝은 원)',paste,'ControlNet Enable · 이미지 칸은 비워 두기','<b>ADetailer 끄기</b> · LoRA 이름 확인','생성 → ③ SD 마감에 Ctrl+V'];
  if(P.id==='eye')return['Inpaint 탭에 완성 그림 올리기','<b>한 눈씩</b> 마스크',paste,'ControlNet·ADetailer 끄기','생성 → ③ SD 마감에 Ctrl+V'];
  if(P.id==='mouth')return['<b>Inpaint sketch</b> 탭에 완성 그림 올리기','입 모양을 직접 그리고 마스크',paste,'ControlNet·ADetailer 끄기','생성 → ③ SD 마감에 Ctrl+V'];
  if(P.id==='neck')return['픽셀 유동화 뒤 그림을 Inpaint 탭에 올리기','목 이음새만 마스크',paste,'ControlNet·ADetailer 끄기','생성 → ③ SD 마감에 Ctrl+V'];
  if(P.id==='merge')return['인물·배경을 합친 그림을 img2img에 올리기',paste,'ControlNet·<b>ADetailer 끄기</b>','생성 → 마무리는 편집 툴에서'];
  if(refMode(x.i)==='ref'&&P.tab==='img2img'&&!P.post)return[`img2img 탭에 <b>${d}</b> 올리기`,paste,'레퍼런스 컷: 그림을 살리려면 디노이즈를 0.45~0.5로 낮추고 ControlNet Weight 0.85',adL,'생성 → 결과를 ③ SD 마감에 Ctrl+V'].filter(Boolean);
  return[`img2img 탭에 <b>${d}</b> 올리기`,paste,'ControlNet Enable (이미지 칸을 비우면 img2img 원본을 씀) → 💥로 선화 확인',adL,'생성 → 결과를 ③ SD 마감에 Ctrl+V'].filter(Boolean)}
const SD_TIP={A:['구도가 초벌과 너무 다름 → Weight 올리기','그림이 뻣뻣하거나 초벌의 어색함이 남음 → Weight 내리기','초벌 인체가 어색함 → Weight 0.3~0.4로 SD에게 맡기기'],
  B:['그림체가 덜 바뀜 → 디노이즈 올리기','구도가 무너짐 → Weight 올리기(0.7~0.8)','그림이 뻣뻣함 → Weight 내리기'],
  inp:['그림체가 덜 바뀜 → 디노이즈 +0.05','각도가 틀어짐 → 디노이즈 −0.05','파일 이름의 스텝이 1이 아니면 그림 전체가 다시 그려진 것']};
// 「결과 보고 조절하기」 버튼(§189 자세히): [증상, 버튼 글, 바꿀 값, 더할 값 또는 '=값', 묶음] — 누르면 이 컷 값만 바꾸고 SD가 연결돼 있으면 바로 다시 생성
//   w = ControlNet Weight · d = 디노이즈(img2img) · h = Hires 디노이즈(txt2img) · a = ADetailer 얼굴 세기(꺼져 있으면 켬)
var SD_TIP_F=['sdcnw','sddn','sdhrdn','sdad','sdaddn'];
const SD_TIPG={w:'구도 · ControlNet',d:'그림체 · 디노이즈',h:'디테일 · Hires',a:'얼굴 · ADetailer'};
const SD_TIP_FACE=[['얼굴이 캐릭터 같지 않음','ADetailer +0.05','a',0.05],['얼굴이 많이 다름 · 눈색이 틀림','ADetailer +0.1','a',0.1],['얼굴이 납작하거나 떠 보임','ADetailer −0.05','a',-0.05],['얼굴이 몸과 따로 놂','ADetailer −0.1','a',-0.1]];
const SD_TIPB={A:[['구도가 초벌과 너무 다름','Weight +0.1','w',0.1],['구도가 조금 다름','Weight +0.05','w',0.05],['그림이 뻣뻣하거나 초벌의 어색함이 남음','Weight −0.1','w',-0.1],['조금 뻣뻣함','Weight −0.05','w',-0.05],['초벌 인체가 어색함','Weight 0.35 · SD에게 맡기기','w','=0.35'],
    ['선·디테일이 뭉개짐','Hires 디노이즈 +0.05','h',0.05],['키우면서 얼굴·옷이 바뀜','Hires 디노이즈 −0.05','h',-0.05],...SD_TIP_FACE],
  B:[['그림체가 덜 바뀜','디노이즈 +0.05','d',0.05],['그림체가 거의 안 바뀜','디노이즈 +0.1','d',0.1],['옷·소품·배경이 레퍼런스와 달라짐','디노이즈 −0.05','d',-0.05],['레퍼런스와 완전히 달라짐','디노이즈 −0.1','d',-0.1],
    ['구도가 무너짐','Weight +0.05','w',0.05],['구도가 크게 무너짐','Weight +0.1','w',0.1],['그림이 뻣뻣함','Weight −0.1','w',-0.1],['레퍼런스 선이 그대로 비침','Weight −0.15','w',-0.15],...SD_TIP_FACE],
  inp:[['그림체가 덜 바뀜','디노이즈 +0.05','d',0.05],['각도가 틀어짐','디노이즈 −0.05','d',-0.05],['거의 안 바뀜','디노이즈 +0.1','d',0.1],['경계가 티 남 · 너무 많이 바뀜','디노이즈 −0.1','d',-0.1]]};
const sdTipKind=P=>P.tab==='txt2img'?'A':P.tab==='inpaint'?'inp':'B';
const sdTipOk=(P,f)=>f==='w'?!!P.cn:f==='h'?!!P.hires:f==='a'?P.tab!=='inpaint':P.tab!=='txt2img'&&P.dn!=null;
// 값 하나의 지금·기본·저장 칸·범위
function sdKnob(x,P,f){const B=sdpBase(x),A=sdAdAuto(x,P),ad=sdAd(x,P),a0=A.dn||P.adDn||0.4;
  return f==='w'?{cur:P.cn[0],base:B.cn[0],key:'sdcnw',lo:0.1,hi:1.2,name:'Weight'}:f==='h'?{cur:sdComOf(x).hrDn,base:+SDCOM.hrDn,key:'sdhrdn',lo:0.05,hi:0.8,name:'Hires 디노이즈'}
    :f==='a'?{cur:ad.on?ad.dn:a0,base:a0,key:'sdaddn',lo:0.1,hi:0.7,name:'ADetailer',on:ad.on,auto:A.on}:{cur:P.dn,base:B.dn,key:'sddn',lo:0.05,hi:1,name:'디노이즈'}}
function sdKnobSet(i,K,nv){setSdEdit(i,K.key,nv===K.base?null:nv);if(K.key==='sdaddn')setSdEdit(i,'sdad',K.auto?null:'on')}
function sdTipApply(i,j){const x=naiCuts()[i];if(!x)return;const P=sdpOf(x),[sym,lab,f,v]=SD_TIPB[sdTipKind(P)][j]||[];if(!f||!sdTipOk(P,f))return;
  const K=sdKnob(x,P,f),nv=Math.round(Math.min(K.hi,Math.max(K.lo,typeof v==='string'?+v.slice(1):K.cur+v))*100)/100;
  sdKnobSet(i,K,nv);CT_CUR=i;
  const can=sdBase()&&SD_CONN.state==='ok'&&P.tab!=='inpaint'&&!SD_BUSY.has(i)&&!!(P.id==='merge'?dImg(i,'final'):dImg(i,'sketch'));
  toast(`${i+1}번 컷 ${K.name} ${f==='a'&&!K.on?'끔':K.cur} → ${nv}${f==='a'&&!K.on?' (켬)':''}${can?' · 다시 생성해요':' · 「설정 통째로 복사」에도 이 값이 들어가요'}`,2600);
  if(can)sdGen(i);else renderConti()}
// §189 세기 고르기: 디노이즈 · ControlNet · ADetailer를 낮음/높음으로(프리셋 목록 대신) — 누른 값은 「상세 설정」 슬라이더와 같은 칸
const SD_LV={d:[0.45,0.65],h:[0.25,0.4],w:[0.5,0.85],a:[0.3,0.45]};
function sdLvHtml(x,P,ad){const i=x.i,R=[],busy=SD_BUSY.has(i);
  const btn=(f,v,t,on,tip)=>`<button type="button" role="radio" data-sdlv="${i}" data-f="${f}" data-v="${v}" aria-checked="${on}" title="${esc(tip)}"${busy?' disabled':''}>${t}</button>`;
  const line=(lab,f,cur,base,lohi,why)=>{const[lo,hi]=SD_LV[f],eq=v=>Math.abs(cur-v)<0.001;
    R.push(`<div class="dw-lv" role="radiogroup" aria-label="${esc(lab)}"><span class="dw-lvl">${lab}</span>${btn(f,lo,`낮음 <small>${lo}</small>`,eq(lo),lohi[0])}${btn(f,hi,`높음 <small>${hi}</small>`,eq(hi),lohi[1])}<small class="dw-lvn">${eq(lo)||eq(hi)?'':`지금 ${cur}`}${cur!==base?` · 프리셋 ${base} <button type="button" class="link" data-sdlv="${i}" data-f="${f}" data-v="">되돌리기</button>`:''}${why?` · ${why}`:''}</small></div>`)};
  if(P.tab!=='txt2img'&&P.dn!=null){const K=sdKnob(x,P,'d');line('디노이즈','d',K.cur,K.base,['바탕 그림을 더 살려요','그림체가 더 많이 바뀌어요'])}
  else if(P.hires){const K=sdKnob(x,P,'h');line('디노이즈','h',K.cur,K.base,['Hires에서 선명하게만','Hires에서 더 다시 그려요'],'Hires')}
  if(P.cn){const K=sdKnob(x,P,'w');line('ControlNet','w',K.cur,K.base,['SD가 더 자유롭게','레퍼런스 구도를 더 따라요'])}
  if(P.tab!=='inpaint'){const A=sdAdAuto(x,P),a0=A.dn||P.adDn||0.4,[lo,hi]=SD_LV.a,eq=v=>ad.on&&Math.abs(ad.dn-v)<0.001,v=sdEdit(i,'sdad');
    R.push(`<div class="dw-lv" role="radiogroup" aria-label="ADetailer"><span class="dw-lvl">ADetailer</span>${btn('a','off','끔',!ad.on,'얼굴을 다시 그리지 않아요')}${btn('a',lo,`낮음 <small>${lo}</small>`,eq(lo),'얼굴을 살짝 다듬어요')}${btn('a',hi,`높음 <small>${hi}</small>`,eq(hi),'얼굴을 더 많이 다시 그려요')}<small class="dw-lvn">${ad.on&&!eq(lo)&&!eq(hi)?`지금 ${ad.dn}`:''}${v!=null||sdEdit(i,'sdaddn')!=null?`${ad.on&&!eq(lo)&&!eq(hi)?' · ':''}자동은 ${A.on?`켬 ${a0}`:'끔'} <button type="button" class="link" data-sdlv="${i}" data-f="a" data-v="">되돌리기</button>`:''}</small></div>`)}
  return R.length?`<div class="dw-lvs" role="group" aria-label="${i+1}번 컷 세기"><div class="dw-lvh"><b>세기</b><small>이 컷만 · 결과를 보고 더 자세히는 아래 「결과 보고 조절하기」</small></div>${R.join('')}</div>`:''}
function sdLvSet(i,f,v){const x=naiCuts()[i];if(!x)return;const P=sdpOf(x);CT_CUR=i;
  if(f==='a'){if(v===''){setSdEdit(i,'sdad',null);setSdEdit(i,'sdaddn',null)}else if(v==='off'){setSdEdit(i,'sdad','off');setSdEdit(i,'sdaddn',null)}else sdKnobSet(i,sdKnob(x,P,'a'),+v)}
  else{const K=sdKnob(x,P,f);if(v==='')setSdEdit(i,K.key,null);else sdKnobSet(i,K,+v)}
  renderConti()}

// ---------- SD WebUI API(그림 작업 「SD로 생성」) ----------
// 주소: 공통 세팅의 「WebUI API 주소」(브라우저에 저장) 또는 rough/serve.py --sd 주소 중계(/sd-proxy). https 사이트는 http WebUI를 브라우저가 막아서 중계를 씀
var SD_CONN={state:'',msg:'',model:'',cn:[],ad:false,proxy:false,target:''},SD_BUSY=new Map();
(async()=>{if(location.protocol!=='http:')return;try{const r=await fetch('/sd-proxy/__ping');if(r.ok){const j=await r.json();SD_CONN.proxy=true;SD_CONN.target=j.target||'';if(typeof VIEW!=='undefined'&&VIEW==='layout')renderConti()}}catch(_){}})();
const sdBase=()=>SD_CONN.proxy?'/sd-proxy':String(SDCOM.api||'').trim().replace(/\/+$/,'').replace(/\/sdapi\/v1$/,'');
const sdMixed=()=>!SD_CONN.proxy&&location.protocol==='https:'&&/^http:/i.test(SDCOM.api||'')&&!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(SDCOM.api||'');
async function sdApi(path,body,signal){const b=sdBase();if(!b)throw new Error('공통 세팅에 WebUI API 주소를 넣어 주세요');let r;
  try{r=await fetch(b+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal})}
  catch(e){if(e.name==='AbortError')throw e;throw new Error(sdMixed()?'https 사이트에서는 브라우저가 http WebUI 주소를 막아요 · 내 컴퓨터에서 python3 rough/serve.py --sd 주소 로 열어 주세요':'WebUI에 닿지 못했어요 · WebUI를 --api로 켰는지, 다른 주소에서 부르면 --cors-allow-origins도 켰는지 확인해 주세요')}
  if(!r.ok){const t=await r.text().catch(()=>'');throw new Error(`WebUI 오류 ${r.status}${t?' · '+t.replace(/\s+/g,' ').slice(0,160):''}`)}return r.json()}
async function sdCheck(){SD_CONN.state='busy';SD_CONN.msg='연결 확인 중…';renderConti();
  try{const o=await sdApi('/sdapi/v1/options');SD_CONN.model=o.sd_model_checkpoint||'';
    try{const m=await sdApi('/controlnet/model_list');SD_CONN.cn=m.model_list||[]}catch(_){SD_CONN.cn=[]}
    try{const sc=await sdApi('/sdapi/v1/scripts');SD_CONN.ad=[...(sc.txt2img||[]),...(sc.img2img||[])].some(n=>/adetailer/i.test(n))}catch(_){SD_CONN.ad=false}
    const warn=[],ck=String(SDCOM.ckpt||'').replace(/\.safetensors$/,'');if(ck&&SD_CONN.model&&!SD_CONN.model.includes(ck))warn.push(`체크포인트가 ${SD_CONN.model}이에요(공통 세팅 ${SDCOM.ckpt}) — 툴은 바꾸지 않아요`);
    if(!SD_CONN.cn.length)warn.push('ControlNet 모델 목록을 못 받았어요');else if(!SD_CONN.cn.some(m=>m.startsWith(SDCOM.cnModel)))warn.push(`ControlNet 모델 ${SDCOM.cnModel}이 목록에 없어요`);if(!SD_CONN.ad)warn.push('ADetailer를 못 찾았어요');
    SD_CONN.state='ok';SD_CONN.msg=`연결됨 · ${SD_CONN.model||'모델 ?'}${warn.length?' · '+warn.join(' · '):''}`}
  catch(e){SD_CONN.state='err';SD_CONN.msg=e.message}renderConti()}
const sdCnModel=()=>{const w=String(SDCOM.cnModel||'');return SD_CONN.cn.find(m=>m===w)||SD_CONN.cn.find(m=>m.startsWith(w))||w};
async function imgB64(src){const b=src instanceof Blob?src:await (await fetch(src)).blob();return await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.readAsDataURL(b)})}
// 컷 프리셋 → WebUI API 요청(txt2img = 방식 A: 초벌은 ControlNet 이미지로 · img2img = 방식 B: 초벌을 init + ControlNet) — 「설정 통째로 복사」와 같은 값
function sdPayload(x,P,b64){const C=sdComOf(x),f=sdFin(x,P),ad=sdAd(x,P),L=sdPlan(x,P);
  const pl={prompt:f.pos,negative_prompt:f.neg,steps:+C.steps,sampler_name:C.sampler,scheduler:C.sched,cfg_scale:+C.cfg,width:L.bw,height:L.bh,seed:+C.seed,batch_size:1,n_iter:1,send_images:true,save_images:false,alwayson_scripts:{}};
  if(P.tab==='txt2img'){if(L.hr&&L.hr.rx)Object.assign(pl,{enable_hr:true,hr_upscaler:C.hrUp,hr_resize_x:L.hr.rx,hr_resize_y:L.hr.ry,denoising_strength:+C.hrDn,hr_second_pass_steps:0});
    else if(P.hires)Object.assign(pl,{enable_hr:true,hr_upscaler:C.hrUp,hr_scale:+C.hrScale,denoising_strength:+C.hrDn,hr_second_pass_steps:0})}
  else Object.assign(pl,{init_images:[b64],denoising_strength:P.dn,resize_mode:1});
  // Forge: Hires를 켤 때 hr_additional_modules가 없으면 500(argument of type 'NoneType' is not iterable) — 「같은 것 쓰기」 값을 함께 보냄(A1111은 모르는 칸을 무시)
  // 샘플러는 'Use same sampler'를 API가 거절(bad sampler name)해서 첫 패스와 같은 이름을 그대로 보냄 — 작가 WebUI(Forge)에서 확인
  if(pl.enable_hr)Object.assign(pl,{hr_checkpoint_name:'Use same checkpoint',hr_additional_modules:['Use same choices'],hr_sampler_name:pl.sampler_name,hr_scheduler:pl.scheduler});
  if(P.cn)pl.alwayson_scripts.controlnet={args:[{enabled:true,module:C.cnMod,model:sdCnModel(),weight:P.cn[0],guidance_start:P.cn[1],guidance_end:P.cn[2],pixel_perfect:true,resize_mode:'Crop and Resize',control_mode:'Balanced',image:b64}]};
  if(ad.on)pl.alwayson_scripts.ADetailer={args:[true,false,{ad_model:C.adModel,ad_prompt:f.adPos,ad_negative_prompt:f.adNeg,ad_confidence:+C.adConf,ad_mask_k_largest:1,ad_denoising_strength:ad.dn,...sdAdBox()},...(C.adModel2?[{ad_model:C.adModel2,ad_prompt:sdAdHand(f.pos).pos,ad_negative_prompt:sdAdHand().neg,ad_confidence:+C.adConf2,ad_denoising_strength:+C.adDn2,...sdAdBox()}]:[])]};  // §194 1st 얼굴 · 2nd 손
  return pl}
const pngSize=u8=>u8.length>24&&u8[1]===80?[(u8[16]<<24|u8[17]<<16|u8[18]<<8|u8[19])>>>0,(u8[20]<<24|u8[21]<<16|u8[22]<<8|u8[23])>>>0]:[0,0];
async function sdGen(i){const x=naiCuts()[i];if(!x)return;const P=sdpOf(x),src=P.id==='merge'?dImg(i,'final'):dImg(i,'sketch');
  if(P.tab==='inpaint'){toast('인페인트 프리셋은 마스크가 필요해서 WebUI에서 직접 해 주세요 · 「설정 통째로 복사」를 쓰세요',3200);return false}
  if(!src){toast(P.id==='merge'?'먼저 ③ SD 마감 그림이 있어야 해요':'먼저 ① 레퍼런스를 넣어 주세요');return false}if(SD_BUSY.has(i))return false;
  const tid=`task(rough-${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)})`,ac=new AbortController();
  SD_BUSY.set(i,'보내는 중');SD_PROG.set(i,{p:0,eta:0,st:'send',t0:Date.now()});SD_JOB.set(i,{tid,ac,st:'send'});renderConti();let poll,ok=false;
  try{const b64=await imgB64(src.orig instanceof Blob?src.orig:src.src),pl=sdPayload(x,P,b64);pl.force_task_id=tid;
    poll=setInterval(()=>sdPoll(i,tid),1000);
    const r=await sdApi(P.tab==='txt2img'?'/sdapi/v1/txt2img':'/sdapi/v1/img2img',pl,ac.signal);let img=(r.images||[])[0];if(!img)throw new Error('WebUI가 그림을 돌려주지 않았어요');
    const L=sdPlan(x,P);clearInterval(poll);
    if(L.post){sdUpBusy(i,`${L.post[0]}×${L.post[1]}로 키우는 중`);img=await sdExtras(img,{resize_mode:1,upscaling_resize_w:L.post[0],upscaling_resize_h:L.post[1],upscaling_crop:true})}
    if(L.up2){sdUpBusy(i,'2배로 키우는 중');img=await sdExtras(img,{resize_mode:0,upscaling_resize:2})}
    const bin=Uint8Array.from(atob(img),c=>c.charCodeAt(0)),[w,h]=pngSize(bin),f=new File([bin],`cut-${i+1}-sd.png`,{type:'image/png'});f.naiOrig={w,h,...(L.up2?{up:2}:{})};
    await attachCuts([f],i);ok=true;toast(`${i+1}번 컷 ${P.no} ${P.name}로 SD 마감 그림을 ③에 넣었어요 · ${w}×${h}`)}
  catch(e){if(e.name==='AbortError')toast(`${i+1}번 컷 SD 생성을 멈췄어요`);else toast(e.message,4500)}finally{clearInterval(poll);SD_BUSY.delete(i);SD_PROG.delete(i);SD_JOB.delete(i);renderConti()}return ok}
// §187 진행률은 이 요청의 작업 ID(force_task_id)로 /internal/progress에서 — 예전에는 WebUI 전체 진행률이라 다른 작업이 100%가 되면 내 작업은 줄 서 있는데도 100%에 멈춘 것처럼 보였음
// 단계: send(보내는 중) → queue(앞 작업 기다림) → run(그리는 중, 99%까지) → fin(Hires·ADetailer 마무리·그림 받는 중). /internal/progress가 없으면 전체 진행률로(99%까지)
var SD_JOB=new Map();
async function sdPoll(i,tid){const J=SD_JOB.get(i);if(!J||J.tid!==tid)return;const old=SD_PROG.get(i)||{p:0,t0:Date.now()};let st,p=old.p,eta=0,info='';
  try{const g=await sdApi('/internal/progress',{id_task:tid,id_live_preview:-1,live_preview:false});
    if(g.completed){st='fin';p=Math.max(p,.99)}else if(g.active){p=Math.max(p,Math.min(.99,+g.progress||0));eta=+g.eta||0;st=p>=.99?'fin':'run'}else if(g.queued){st='queue';info=String(g.textinfo||'').replace(/<[^>]+>/g,'').trim()}else st=old.st==='send'?'send':old.st||'send'}
  catch(_){try{const g=await sdApi('/sdapi/v1/progress?skip_current_image=true');p=Math.max(p,Math.min(.99,+g.progress||0));eta=+g.eta_relative||0;st=p>=.99?'fin':'run'}catch(__){return}}
  if(!SD_JOB.has(i)||SD_JOB.get(i).tid!==tid)return;J.st=st;
  SD_PROG.set(i,{...old,p,eta,st,info});SD_BUSY.set(i,st==='queue'?'대기 중':st==='fin'?'마무리 중':st==='run'?`생성 중 ${Math.round(p*100)}%`:'보내는 중');
  const el=document.querySelector(`[data-sdgen="${i}"]`);if(el)el.innerHTML=`<i class="spin" aria-hidden="true"></i>${SD_BUSY.get(i)}`;sdProgPaint(i)}
// 멈추기: 이 작업이 그리는 중이면 WebUI 중단(그 작업만), 줄 서 있으면 차례가 왔을 때 중단 — 다른 사람 작업은 건드리지 않음
async function sdCancel(i){const J=SD_JOB.get(i);if(!J)return;const{tid,ac}=J;ac.abort();
  for(let k=0;k<300;k++){let g;try{g=await sdApi('/internal/progress',{id_task:tid,id_live_preview:-1,live_preview:false})}catch(_){return}
    if(g.completed)return;if(g.active){try{await sdApi('/sdapi/v1/interrupt',{})}catch(_){}return}if(!g.queued&&k>3)return;await new Promise(z=>setTimeout(z,2000))}}
// WebUI 업스케일러(Extras · 공통 세팅의 Hires upscaler, 무료) — 그림을 다시 그리지 않고 키우기만 해서 깨지지 않음
async function sdExtras(b64,o){const r=await sdApi('/sdapi/v1/extra-single-image',{image:b64,upscaler_1:SDCOM.hrUp,upscaler_2:'None',extras_upscaler_2_visibility:0,...o});if(!r||!r.image)throw new Error('WebUI 업스케일러가 그림을 돌려주지 않았어요');return r.image}
function sdUpBusy(i,t){SD_BUSY.set(i,t);SD_PROG.set(i,{p:1,eta:0,t});const el=document.querySelector(`[data-sdgen="${i}"]`);if(el)el.innerHTML=`<i class="spin" aria-hidden="true"></i>${t}`;sdProgPaint(i)}
// ③ SD 결과를 WebUI 업스케일러로 가로·세로 2배(원본을 바꿈 · 화면 그림은 그대로 · 원본 받기가 2배 크기)
async function sdUp2(i){const sid=SCENES[SCUR].id,id=cutId(sid,i),r=IMG.cut[id];if(!r||SD_BUSY.has(i))return;if(!(sdBase()&&SD_CONN.state==='ok')){toast('먼저 SD WebUI 「연결 확인」을 해 주세요');return}
  try{sdUpBusy(i,'2배로 키우는 중');renderConti();const b64=await imgB64(r.orig instanceof Blob?r.orig:r.src),out=await sdExtras(b64,{resize_mode:0,upscaling_resize:2});
    const bin=Uint8Array.from(atob(out),c=>c.charCodeAt(0)),[w,h]=pngSize(bin),rec=IMG.cut[id];if(!rec)return;rec.orig=new File([bin],`cut-${i+1}-sd-x2.png`,{type:'image/png'});rec.ow=w;rec.oh=h;rec.up=2;await idb.put(rec);toast(`${i+1}번 컷을 2배로 키웠어요 · ${w}×${h} · 원본 받기로 받아요`,2800)}
  catch(e){toast(e.message,4500)}finally{SD_BUSY.delete(i);SD_PROG.delete(i);renderConti()}}
// ③ 「SD로 2배 키우기」 — WebUI가 연결돼 있으면 NovelAI 2배(유료 Anlas) 대신 이 버튼
function sdUp2Btn(i,fi,ob){if(fi.up||!(sdBase()&&SD_CONN.state==='ok'))return ob;const b=SD_BUSY.has(i);
  return ob.replace(/<button[^>]*data-naiup[\s\S]*?<\/button>/,'')+`<button type="button" class="tpill ct-up" data-sdup2="${i}"${b?' disabled':''} title="WebUI 업스케일러(${esc(SDCOM.hrUp)})로 가로·세로 2배 · 무료 · 원본 받기가 2배 크기가 돼요">SD로 2배 키우기</button>`}
async function sdGenAll(){const todo=naiCuts().filter(x=>dImg(x.i,'sketch')&&!dImg(x.i,'final')&&sdpOf(x).tab!=='inpaint').map(x=>x.i);if(!todo.length){toast('레퍼런스가 있고 SD 마감이 없는 컷이 없어요');return}
  if(RUN_ALL.sd)return;RUN_ALL.sd={k:0,n:todo.length};try{for(const i of todo){RUN_ALL.sd.cur=i;if(!(await sdGen(i)))break;RUN_ALL.sd.k++}}finally{RUN_ALL.sd=null;renderConti()}}  // WebUI는 한 번에 하나 — 차례로, 실패하면 멈춤
// ---------- SD 마감 「상세 설정」 — 이 컷만 바꾸는 값(비우면 프리셋·공통 세팅 값) · 바꾸면 「SD로 생성」·「설정 통째로 복사」에 그대로 들어감 ----------
// 토스 디자인 시스템 느낌으로: 카드 안 섹션(크기 · ControlNet · 디노이즈 · ADetailer · 생성) · 값은 큰 숫자 + 슬라이더 · 범위·비율은 그림으로 보여 줌
function sdSetHtml(x,P,ad){const i=x.i,B=sdpBase(x),C=sdComOf(x),e=f=>sdEdit(i,f),[w,h]=sdSize(x,P),[aw,ah]=sdSizeAuto(x,P),adA=sdAdAuto(x,P);
  const chg=f=>e(f)!=null,dot=f=>chg(f)?'<i class="tds-dot" aria-label="바꿈"></i>':'';
  const num=(f,val,def,step,min,max,lab)=>`<input class="tds-num" type="number" data-sdset="${i}" data-f="${f}" value="${val}" step="${step}" min="${min}" max="${max}" placeholder="${def}" inputmode="decimal" aria-label="${esc(lab)}">`;
  const rng=(f,val,step,min,max,lab)=>`<input class="tds-rng" type="range" data-sdrng="${i}" data-f="${f}" value="${val}" step="${step}" min="${min}" max="${max}" aria-label="${esc(lab)}" style="--v:${((val-min)/(max-min)*100).toFixed(1)}%">`;
  const row=(f,lab,val,def,step,min,max,lo,hi,tip)=>`<div class="tds-row${chg(f)?' on':''}" title="${esc(tip||'')}"><div class="tds-rowh"><span>${lab}${dot(f)}</span>${num(f,val,def,step,min,max,lab)}</div>${rng(f,val,step,min,max,lab)}<div class="tds-ends"><small>${lo}</small><small>${chg(f)?`기본 ${def}`:''}</small><small>${hi}</small></div></div>`;
  const sec=(t,sub,body)=>`<section class="tds-sec"><header><b>${t}</b>${sub?`<small>${sub}</small>`:''}</header>${body}</section>`;
  const S=[];
  // 크기 — 비율 미리보기 · 너비·높이(64 배수) · 긴 쪽 빠른 선택 · Hires 후 크기
  const mx=Math.max(w,h),bw=Math.round(w/mx*84),bh=Math.round(h/mx*84),L=Math.max(w,h),PL=sdPlan(x,P),up2=PL.up2,[ow,oh]=PL.out;
  const chip=l=>`<button type="button" class="tds-chip" data-sdsize="${i}" data-l="${l}" aria-pressed="${!chg('sdw')&&!chg('sdh')?false:L===l&&!(l===2048&&up2)}">긴 쪽 ${l}</button>`;
  const how=PL.big?(PL.hr?`깨지지 않게 약 ${PL.bw}×${PL.bh}로 먼저 그리고 Hires로 ${w}×${h}까지 다시 그리며 키워요`:`깨지지 않게 약 ${PL.bw}×${PL.bh}로 그리고 업스케일러로 ${w}×${h}까지 키워요`):PL.hr?`Hires 후 ${ow}×${oh}`:`${w}×${h}로 바로 그려요`;
  const sizeHelp=`${how}${up2?` → 2배 ${ow*2}×${oh*2}`:''} · 긴 쪽 3000까지 · 8 배수로 맞춰요`;
  const up2Row=`<div class="tds-up2"><button type="button" class="tds-chip" data-sdseg="${i}" data-f="sdup2" data-v="${up2?'':'on'}" aria-pressed="${up2}" title="WebUI 업스케일러(${esc(SDCOM.hrUp)})로 가로·세로 2배 · 다시 그리지 않아 그림은 그대로">생성 후 2배 키우기${up2?` · ${ow*2}×${oh*2}`:''}</button><button type="button" class="tds-chip" data-sdsize="${i}" data-l="2048" data-up2="on" aria-pressed="${L===2048&&up2}" title="긴 쪽 2048로 뽑고 2배로 키워요(긴 쪽 4096)">2048 + 2배</button></div>`;
  S.push(sec('크기',`${SD_TAB[P.tab]}${P.way&&/방식/.test(P.way)?` · ${P.way}`:''}`,`<div class="tds-size${chg('sdw')?' on':''}"><div class="tds-frame" aria-hidden="true"><i style="width:${bw}px;height:${bh}px"><span>${w}×${h}</span></i></div><div class="tds-sizef"><div class="tds-wh"><label><small>너비</small>${num('sdw',w,aw,8,256,3000,'너비')}</label><span>×</span><label><small>높이</small>${num('sdh',h,ah,8,256,3000,'높이')}</label></div><div class="tds-chips"><button type="button" class="tds-chip" data-sdsize="${i}" data-l="" aria-pressed="${!chg('sdw')}">자동 ${aw}×${ah}</button>${[1024,1408,2048,3000].map(chip).join('')}</div>${up2Row}<small class="tds-help">${sizeHelp}</small></div></div>`));
  // ControlNet — Weight 슬라이더 · 시작~끝 구간을 스텝 막대에 그려 줌
  if(P.cn){const[cw,cs,ce]=P.cn;
    S.push(sec('ControlNet',`${esc(SDCOM.cnMod)} · 레퍼런스 선을 얼마나 따를지`,row('sdcnw','Weight',cw,B.cn[0],0.05,0,1.5,'자유롭게','레퍼런스 그대로','높이면 초벌 구도를 더 따르고, 낮추면 SD가 더 자유롭게 그려요')+
      `<div class="tds-row${chg('sdcns')||chg('sdcne')?' on':''}"><div class="tds-rowh"><span>적용 구간${dot('sdcns')||dot('sdcne')}</span><span class="tds-pair">${num('sdcns',cs,B.cn[1],0.05,0,1,'ControlNet 시작')}<span>~</span>${num('sdcne',ce,B.cn[2],0.05,0,1,'ControlNet 끝')}</span></div><div class="tds-span" aria-hidden="true"><i style="left:${cs*100}%;width:${Math.max(0,(ce-cs)*100)}%"></i></div><div class="tds-ends"><small>첫 스텝</small><small>${Math.round(cs*C.steps)}~${Math.round(ce*C.steps)} / ${C.steps} 스텝에 적용</small><small>마지막 스텝</small></div></div>`))}
  // 디노이즈
  const dn=[];if(P.tab!=='txt2img'&&B.dn!=null)dn.push(row('sddn','디노이즈',P.dn,B.dn,0.05,0,1,'바탕 유지','많이 바뀜','높이면 그림체가 더 많이 바뀌고, 낮추면 바탕 그림을 더 살려요'));
  if(P.hires)dn.push(row('sdhrdn','Hires 디노이즈',C.hrDn,SDCOM.hrDn,0.05,0,1,'선명하게만','다시 그림','Hires fix 두 번째 패스 디노이즈'));
  if(dn.length)S.push(sec('디노이즈','',dn.join('')));
  // ADetailer — 세그먼트(자동·켬·끔) · 세기
  const av=e('sdad')||'',seg=(v,t)=>`<button type="button" role="radio" data-sdseg="${i}" data-f="sdad" data-v="${v}" aria-checked="${av===v}">${t}</button>`;
  S.push(sec('ADetailer',esc(ad.why||''),`<div class="tds-seg" role="radiogroup" aria-label="ADetailer">${seg('',`자동 · ${adA.on?'켬':'끔'}`)}${seg('on','켬')}${seg('off','끔')}</div>${ad.on?row('sdaddn','얼굴 다시 그리기',ad.dn,adA.dn||P.adDn||0.4,0.05,0,1,'살짝','많이','얼굴을 다시 그리는 세기'):''}${ad.on?(()=>{const F=sdFin(x,P);return `<details class="tds-adp"><summary>${esc(SDCOM.adModel)} · 얼굴을 ${SD_AD_RES}×${SD_AD_RES}로 다시 그려요 · 프롬프트 보기</summary><small>포지티브</small><p>${esc(F.adPos)}</p><small>네거티브</small><p>${esc(F.adNeg)}</p><small>포지티브는 「프롬프트」 보기의 ADetailer 칸에서 고쳐요</small></details>`})():''}`));
  // 생성 — Steps · CFG · Seed
  S.push(sec('생성',`${esc(SDCOM.sampler)} · ${esc(SDCOM.sched)} · 모델·샘플러는 SD 공통 세팅에서`,`<div class="tds-trio"><label class="${chg('sdsteps')?'on':''}"><small>Steps${dot('sdsteps')}</small>${num('sdsteps',C.steps,SDCOM.steps,1,1,150,'Steps')}</label><label class="${chg('sdcfg')?'on':''}"><small>CFG${dot('sdcfg')}</small>${num('sdcfg',C.cfg,SDCOM.cfg,0.5,1,30,'CFG')}</label><label class="${chg('sdseed')?'on':''}"><small>Seed${dot('sdseed')}</small><span class="tds-seed">${num('sdseed',C.seed,-1,1,-1,4294967295,'Seed')}<button type="button" class="tds-chip" data-sdsetclr="${i}" data-f="sdseed" title="-1 · 매번 랜덤">랜덤</button></span></label></div>`));
  const any=SD_CUT_F.some(chg);
  return `<div class="dw-sets tds" role="group" aria-label="${i+1}번 컷 SD 상세 설정"><div class="dw-setsh"><b>상세 설정</b><small>이 컷만 바뀌어요 · 「SD로 생성」·「설정 통째로 복사」에 그대로 들어가요</small>${any?`<button type="button" class="tds-txtbtn" data-sdsetreset="${i}">모두 처음으로</button>`:''}</div>${S.join('')}</div>`}
// 상세 설정 값 저장(숫자 칸·슬라이더 공통) — 기본값과 같거나 비우면 지움 · 크기는 너비·높이를 함께
function sdSetSave(i,f,raw,lo,hi){const x=naiCuts()[i];if(!x)return;CT_CUR=i;const v=String(raw).trim();
  if(f==='sdw'||f==='sdh'){const P=sdpOf(x),[aw,ah]=sdSizeAuto(x,P),[cw,ch]=sdSize(x,P);let n=v===''?null:Math.round(Math.min(3000,Math.max(256,+v))/8)*8;
    let W=f==='sdw'?(n??aw):cw,H=f==='sdh'?(n??ah):ch;if(W===aw&&H===ah){setSdEdit(i,'sdw',null);setSdEdit(i,'sdh',null)}else{setSdEdit(i,'sdw',W);setSdEdit(i,'sdh',H)}renderConti();return}
  const n=v===''?null:Math.min(hi,Math.max(lo,+v)),P=sdpBase(x),C=SDCOM,ad=sdAdAuto(x,P);
  const def={sdcnw:P.cn?.[0],sdcns:P.cn?.[1],sdcne:P.cn?.[2],sddn:P.dn,sdhrdn:C.hrDn,sdaddn:ad.dn||P.adDn||0.4,sdsteps:C.steps,sdcfg:C.cfg,sdseed:-1}[f];
  setSdEdit(i,f,n==null||!isFinite(n)||n===+def?null:(f==='sdsteps'||f==='sdseed'?Math.round(n):Math.round(n*100)/100));renderConti()}
// 긴 쪽 빠른 선택: 자동 크기 비율 그대로 긴 쪽을 l로(64 배수) · l이 없으면 자동
function sdSizeLong(i,l){const x=naiCuts()[i];if(!x)return;const[aw,ah]=sdSizeAuto(x,sdpOf(x));CT_CUR=i;
  if(!l){setSdEdit(i,'sdw',null);setSdEdit(i,'sdh',null)}else{const k=l/Math.max(aw,ah),r=v=>Math.min(3000,Math.max(256,Math.round(v*k/8)*8));setSdEdit(i,'sdw',r(aw));setSdEdit(i,'sdh',r(ah))}renderConti()}
// ---------- 진행바 — SD는 WebUI 진행률(/progress)·남은 시간, NovelAI는 진행률을 주지 않아 움직이는 막대 · 「모든 컷」은 k/n컷 ----------
var SD_PROG=new Map(),RUN_ALL={sd:null,nai:null};
const sdEta=s=>s>=60?`약 ${Math.floor(s/60)}분 ${Math.round(s%60)}초 남음`:s>=1?`약 ${Math.round(s)}초 남음`:'';
function sdProgHtml(i){const g=SD_PROG.get(i);if(!g)return'';const pc=Math.round(g.p*100),et=g.p>0?sdEta(g.eta):'',el=g.t0?Math.round((Date.now()-g.t0)/1000):0,ela=el>=60?`${Math.floor(el/60)}분 ${el%60}초`:`${el}초`;
  const ind=!g.t&&(g.st==='queue'||g.st==='fin'||g.st==='send'||(!g.st&&!g.p)),stop=SD_JOB.has(i)?`<button type="button" class="link dw-pstop" data-sdcancel="${i}" title="그리는 중이면 WebUI에서 이 작업만 멈추고, 줄 서 있으면 차례가 왔을 때 멈춰요">멈추기</button>`:'';
  const txt=g.t?esc(g.t):g.st==='queue'?`대기 중 · WebUI에서 앞 작업이 끝나길 기다려요${g.info?` (${esc(g.info.slice(0,40))})`:''}`:g.st==='fin'?'마무리 중 · Hires·ADetailer · 그림 받는 중':g.st==='run'||(!g.st&&g.p>0)?`SD ${pc}%${et?` · ${et}`:''}`:'보내는 중';
  return `<div class="dw-pbar" data-sdprog="${i}"><div class="ct-prog${ind?' dw-indet':''}" role="progressbar" aria-label="${i+1}번 컷 SD 생성"${ind?'':` aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"`}><i${ind?'':` style="width:${pc}%"`}></i></div><span>${txt}${g.t0?` · ${ela}`:''}</span>${stop}</div>`}
function sdProgPaint(i){const el=document.querySelector(`[data-sdprog="${i}"]`);if(el)el.outerHTML=sdProgHtml(i)}
const naiProgHtml=(i,what)=>`<div class="dw-pbar"><div class="ct-prog dw-indet" role="progressbar" aria-label="${i+1}번 컷 ${what}"><i></i></div><span>${what}</span></div>`;
function runAllHtml(){return['sd','nai'].map(k=>{const r=RUN_ALL[k];if(!r)return'';const pc=Math.round(r.k/r.n*100),t=k==='sd'?'모든 컷 SD 마감':'모든 컷 GPT 초안';
  return `<div class="ct-progw dw-allbar"><b>${t}</b><div class="ct-prog" role="progressbar" aria-label="${t}" aria-valuemin="0" aria-valuemax="${r.n}" aria-valuenow="${r.k}"><i style="width:${pc}%"></i></div><span>${r.k}/${r.n}컷${r.cur!=null?` · 지금 ${r.cur+1}번 컷`:''}</span></div>`}).join('')}

// ---------- 그림 칸 ----------
const dImg=(i,kind)=>{const sid=SCENES[SCUR].id;return kind==='sketch'?IMG.sketch[sketchId(sid,i)]:kind==='draft'?IMG.draft[draftId(sid,i)]:cutImg(SCUR,i,state.panels[i])};
// ① 칸 그림이 색이 있는 초안(레퍼런스)인지 선화 스케치인지: 채도 있는 화소가 12% 넘으면 레퍼런스
async function imgIsColor(src){try{const im=await new Promise((ok,no)=>{const x=new Image();x.onload=()=>ok(x);x.onerror=no;x.src=src});const c=document.createElement('canvas');c.width=c.height=48;const g=c.getContext('2d');g.drawImage(im,0,0,48,48);const d=g.getImageData(0,0,48,48).data;let n=0;
  for(let k=0;k<d.length;k+=4){const r=d[k],gg=d[k+1],b=d[k+2],mx=Math.max(r,gg,b),mn=Math.min(r,gg,b);if(mx>40&&(mx-mn)/mx>0.22&&mx-mn>28)n++}return n/(48*48)>0.12}catch(_){return false}}
const refMode=i=>{const v=sdEdit(i,'dwref');if(v)return v;const r=dImg(i,'sketch');return r&&r.color?'ref':'sketch'};
async function drawAttach(file,key,auto){const [i,kind]=String(key).split('|');const n=+i;if(!file||!file.type.startsWith('image/'))return;
  if(kind==='final'){await attachCuts([file],n);renderConti();return}
  const im=await shrink(file,1216),sid=SCENES[SCUR].id,id=kind==='sketch'?sketchId(sid,n):draftId(sid,n),o={...im,id,kind,idx:n};if(kind==='sketch'){o.color=await imgIsColor(im.src);if(sdEdit(n,'dwref'))setSdEdit(n,'dwref',null)}if(kind==='draft'&&file.naiOrig){o.orig=file;o.ow=file.naiOrig.w;o.oh=file.naiOrig.h}
  (kind==='sketch'?IMG.sketch:IMG.draft)[id]=o;idb.put(o);renderConti();
  // GPT 초안은 자동으로 만들지 않음(Anlas가 들어서) — 「초안 만들기」·「모든 컷 GPT 초안」을 눌러야 만듦
  if(kind==='sketch'){if(auto!==false)toast(`${n+1}번 컷 레퍼런스를 넣었어요 · ${o.color?'색이 있는 그림이라 바탕 그림으로':'선화라 ControlNet으로 선을 따라'} 그려요 · 「SD로 생성」을 눌러 주세요`,2800)}else toast(`${n+1}번 컷 초안을 넣었어요`)}
// 스케치를 NovelAI 크기(64 배수) 캔버스에 맞춰 넣은 PNG(흰 여백) — img2img 바탕 그림
async function sketchBase(src,w,h){const im=await new Promise((ok,no)=>{const x=new Image();x.onload=()=>ok(x);x.onerror=no;x.src=src});const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);
  const k=Math.min(w/im.naturalWidth,h/im.naturalHeight),iw=im.naturalWidth*k,ih=im.naturalHeight*k;g.drawImage(im,(w-iw)/2,(h-ih)/2,iw,ih);return c.toDataURL('image/png').split(',')[1]}
// 레퍼런스 컷은 레퍼런스 그림 비율로 만듦(흰 여백이 낮은 세기에서 그대로 남지 않게) · 스케치는 컷 비율
const draftDim=x=>{const r=dImg(x.i,'sketch');return refMode(x.i)==='ref'&&r&&r.w&&r.h?[r.w,r.h]:[x.o.size.w,x.o.size.h]};
function draftOpts(x){const o=x.o,dd=draftDim(x),sz=window.RoughNaiApi?RoughNaiApi.size(dd[0],dd[1]):dd;
  const opts=cutOpts(o,cutRefNames(o).map(()=>'x'));opts.prompt=sdTags(o.base).filter(t=>!/^(negative space)$/.test(sdName(t))).join(', ');opts.width=sz[0];opts.height=sz[1];
  const st=sdEdit(x.i,'naistr');opts.strength=st!=null?+st:refMode(x.i)==='ref'?NAI_REF_STR:NAI_STR;opts.image='x';naiAdjust(x,opts);return opts}
// ---------- GPT 초안 조절(컷마다): 표정 블록(블록 인물) · 톤 · 세기 — SD 블록을 NovelAI 문법으로 바꿔 넣음 ----------
// SD → NovelAI: LoRA·LoRA 트리거·BREAK 빼기, (태그:1.2) → 1.2::태그::, 문장형 태그는 painterly로, NovelAI가 모르는 SD 전용 말은 뺌
const NAI_SDONLY=/^(symmetrical face|head straight|shoulders level|natural fabric drape|soft hem|male focus)$/;
const nName=t=>String(t).trim().replace(/^-?[\d.]+::(.+?)::$/,'$1').replace(/^[{\[]+|[}\]]+$/g,'').replace(/^\((.+):[\d.]+\)$/,'$1').replace(/^\(+|\)+$/g,'').trim().toLowerCase();
function naiFromSd(str){const trig=new Set(Object.values(SDK().kit||{}).flatMap(k=>(k.loras||[]).flatMap(l=>sdTags(l.trigger))).map(t=>t.toLowerCase()));
  return sdTags(String(str||'').replace(/<lora:[^>]+>/g,',').replace(/\bBREAK\b/g,',').replace(/\n/g,',')).map(t=>{const m=t.match(/^\((.+):([\d.]+)\)$/),name=(m?m[1]:t.replace(/^\(+|\)+$/g,'')).trim(),w=m?+m[2]:1,n=name.toLowerCase();
    if(/^emphasize a blend/.test(n))return'painterly, anime coloring';if(trig.has(n)||NAI_SDONLY.test(n))return null;return w!==1?`${w}::${name}::`:name}).filter(Boolean).flatMap(sdTags)}
const naiUniq=a=>{const s=new Set();return a.filter(t=>{const n=nName(t);if(!n||s.has(n))return false;s.add(n);return true})};
function naiAdjust(x,opts){const o=x.o,T=sdCutTags(x),who=(o.layerCast||[]).map(c=>c.name),main=o.who||who[0]||'',K=kitOf(main);
  const C=null,E=sdExprOf(x,main,'naiexpr'),tn=sdEdit(x.i,'naitone'),TN=tn&&SDK().tone?.[tn];
  let P=sdTags(opts.prompt),N=sdTags(String(opts.negative||'').replace(/\n/g,','));
  if(C){P=naiUniq([...P,...naiFromSd(C.pos)]);N=naiUniq([...naiFromSd(C.neg),...N])}
  if(K&&opts.chars&&opts.chars.length){const ci=Math.max(0,(o.chars||[]).findIndex(c=>c.name===main)),ch=opts.chars[ci];
    if(ch){const full=T.frame.includes('full body'),cow=T.frame.includes('cowboy shot'),wear=K.costume?(full?K.costume.full:cow?`${K.costume.upper}, ${K.costume.waist}`:K.costume.upper):'';
      const look=naiFromSd(`${K.face}, ${wear}`).filter(t=>!/barefoot|visible ankles|pants gathered/.test(nName(t))||full);
      ch.prompt=naiUniq([...sdTags(ch.prompt).slice(0,1).filter(t=>/^(boy|girl|1boy|1girl)$/.test(nName(t))),...look,...(E?naiFromSd(E.pos):[]),...sdTags(ch.prompt)]).join(', ')}}
  if(E&&!K)P=naiUniq([...P,...naiFromSd(E.pos)]);if(E)N=naiUniq([...naiFromSd(E.neg),...N]);
  if(TN){const rmP=new Set(TN.posRemove||[]),rmN=new Set(TN.negRemove||[]),rw=t=>{const n=nName(t);return TN.reweight&&TN.reweight[n]!=null?`${TN.reweight[n]}::${n}::`:t};
    P=naiUniq([...P.filter(t=>!rmP.has(nName(t))).map(rw),...naiFromSd((TN.posAdd||[]).join(', '))]);N=naiUniq([...N.filter(t=>!rmN.has(nName(t))).map(rw),...naiFromSd((TN.negAdd||[]).join(', '))])}
  opts.prompt=P.join(', ');opts.negative=N.join(', ');opts.adj={C,E,TN,K:!!K};return opts}
var DW_ADJ=new Set();  // 조절을 바꾼 뒤 아직 다시 안 만든 컷
// Claude 추론은 GPT 초안 단계에서 한 번만: 기존 컷 프롬프트 생성(규칙 해석 + DB 근거 → Claude)을 모든 컷 NovelAI 방식으로 돌려 태그를 받음
// 그 뒤 SD 마감은 이 결과를 가공만 함(sdBuild·sdFin — 추론 없음)
var DW_INFER=false,DW_INFER_FAIL='';
const drawSig=()=>SCENES[SCUR].id+':'+sigOf(naiPayload());
// 스케치 서명: 스케치를 바꾸면 그 컷만 다시 읽음(Claude 결과 컷에 sk로 남김)
const skSig=i=>{const x=dImg(i,'sketch');return x?`${x.id}:${x.src.length}:${x.src.slice(-24)}:${refMode(i)}`:''};
async function sketchJpeg(src,max=768){const im=await new Promise((ok,no)=>{const x=new Image();x.onload=()=>ok(x);x.onerror=no;x.src=src});const k=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',0.85).split(',')[1]}
function drawAiState(){const ai=ainFor(),idx=state.panels.map((p,i)=>i);if(!ai)return{need:true,why:'none'};if(ai.stale)return{need:true,why:'stale',at:ai.at};
  const cut=i=>ai.cuts.find(c=>c.n===i+1),miss=idx.filter(i=>!cut(i)||!String(cut(i).base||'').trim()),sk=idx.filter(i=>skSig(i)&&cut(i)?.sk!==skSig(i));
  return{need:miss.length+sk.length>0,why:miss.length?'gpt':sk.length?'sketch':'ok',at:ai.at,miss,sk}}
// 결과가 살아 있으면(씬 글 그대로) 스케치가 새로 들어온 컷·태그가 빈 컷만 다시 읽고, 아니면 씬 전체를 읽음. 스케치가 있는 컷은 스케치 그림을 같이 보냄
async function drawInfer(then,force){const A=drawAiState();if(!force&&!A.need)return true;if(!force&&DW_INFER_FAIL===drawSig())return true;  // 한 번 실패하면 다음 누름은 규칙 초안으로
  if(needKey()){openKey(then);return false}if(DW_INFER)return false;DW_INFER=true;renderConti();
  const part=!force&&(A.why==='gpt'||A.why==='sketch')?[...new Set([...(A.miss||[]),...(A.sk||[])])].sort((a,b)=>a-b):null;
  const withSk=state.panels.map((p,i)=>i).filter(i=>dImg(i,'sketch')&&(!part||part.includes(i)));let sketches=[];
  try{sketches=await Promise.all(withSk.map(async i=>({n:i+1,kind:refMode(i),data:await sketchJpeg(dImg(i,'sketch').src,refMode(i)==='ref'?1024:768),media:'image/jpeg'})))}catch(_){sketches=[]}
  const ok=await naiRefine({gen:'nai',merge:true,then,sketches,skSig:Object.fromEntries(withSk.map(i=>[i+1,skSig(i)])),only:part?part.map(i=>i+1):null});
  DW_INFER=false;if(!ok){DW_INFER_FAIL=drawSig();toast('Claude 추론을 못 했어요 · 한 번 더 누르면 규칙 초안 프롬프트로 만들어요',3200)}else DW_INFER_FAIL='';renderConti();return ok}
async function drawDraft(i,noInfer){if(!dImg(i,'sketch')){toast('먼저 이 컷 스케치를 넣어 주세요');return}DW_ADJ.delete(i);
  if(!noInfer){const ok=await drawInfer(()=>drawDraft(i));if(!ok&&DW_INFER_FAIL!==drawSig())return}
  const x=naiCuts()[i],sk=dImg(i,'sketch');if(!x)return;
  const opts=draftOpts(x);opts.image=await sketchBase(sk.src,opts.width,opts.height);
  opts.refs=window.RoughNaiApi?await Promise.all(cutRefNames(x.o).map(n=>RoughNaiApi.refImage(IMG.char[n].src))).catch(()=>[]):[];
  const run=naiRun('draft:'+i,opts,f=>drawAttach(f,`${i}|draft`));if(VIEW==='layout')renderConti();await run;if(VIEW==='layout')renderConti()}
async function drawDraftAll(){const todo=state.panels.map((p,i)=>i).filter(i=>dImg(i,'sketch')&&!dImg(i,'draft'));if(!todo.length){toast('스케치가 있고 초안이 없는 컷이 없어요');return}
  if(RUN_ALL.nai)return;const ok=await drawInfer(drawDraftAll);if(!ok&&DW_INFER_FAIL!==drawSig())return;
  RUN_ALL.nai={k:0,n:todo.length};try{for(const i of todo){RUN_ALL.nai.cur=i;renderConti();await drawDraft(i,true);if(!dImg(i,'draft'))break;RUN_ALL.nai.k++}}finally{RUN_ALL.nai=null;renderConti()}}  // NovelAI는 한 번에 하나 — 차례로, 실패하면 멈춤
// 「이 컷 수정」에서: 요청·바꾼 값으로 그 컷만 Claude가 다시 읽고(스케치 함께) GPT 초안 다시
async function drawRegenCut(i,req){setCtNote(i,req);if(!dImg(i,'sketch')){toast('먼저 이 컷 스케치를 넣어 주세요');return}if(needKey()){openKey(()=>drawRegenCut(i,req));return}if(DW_INFER)return;
  DW_INFER=true;renderConti();let sketches=[];try{sketches=[{n:i+1,kind:refMode(i),data:await sketchJpeg(dImg(i,'sketch').src,refMode(i)==='ref'?1024:768),media:'image/jpeg'}]}catch(_){}
  const ok=await naiRefine({gen:'nai',merge:true,only:[i+1],sketches,skSig:{[i+1]:skSig(i)},then:()=>drawRegenCut(i,req)});DW_INFER=false;renderConti();if(ok)await drawDraft(i,true)}
async function drawUseDraft(i){const d=dImg(i,'draft');if(!d)return;const b=d.orig instanceof Blob?d.orig:await (await fetch(d.src)).blob(),f=new File([b],`cut-${i+1}-draft.png`,{type:b.type||'image/png'});if(d.orig instanceof Blob)f.naiOrig={w:d.ow,h:d.oh,up:d.up};await attachCuts([f],i);toast(`${i+1}번 컷 그림을 GPT 초안으로 정했어요 · SD 완성을 넣으면 바꿔요`);renderConti()}
async function drawUseRough(i){const r=IMG.rough[roughId(SCENES[SCUR].id,i)];if(!r)return;const b=await (await fetch(r.src)).blob();await drawAttach(new File([b],`cut-${i+1}-rough.png`,{type:b.type||'image/png'}),`${i}|sketch`)}
async function drawBulkSketch(files){const fs=[...files].filter(f=>f.type.startsWith('image/')).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));const n=state.panels.length;let k=0;
  for(const f of fs){while(k<n&&dImg(k,'sketch'))k++;if(k>=n)break;await drawAttach(f,`${k}|sketch`,false);k++}toast(`레퍼런스 ${Math.min(fs.length,n)}장을 빈 컷에 넣었어요 · 「모든 컷 SD 마감」을 누르면 차례로 만들어요`,2600)}

// ---------- 화면 ----------
var DW_OPEN=new Set(),DW_SHUT=new Set();  // 펼친·접은 칸(다시 그려도 유지)
// §190 크게 보기 — 컷마다 ① 스케치 · ③ SD 마감을 화면 가득. ←→ 단계(끝에서 다음·이전 컷으로) · ↑↓·J K 컷 · 1 2 단계 · Esc 닫기
const DWV_K=[['sketch','① 레퍼런스'],['final','③ SD 마감']];
var DWV=null;
function dwViewList(){return naiCuts().map(x=>x.i).filter(i=>DWV_K.some(([k])=>dImg(i,k)))}
function dwViewOpen(i,k){const L=dwViewList();if(!L.length){toast('아직 크게 볼 그림이 없어요');return}
  if(!L.includes(i))i=L.find(n=>n>=i)??L[L.length-1];if(!k||!dImg(i,k))k=[...DWV_K].reverse().find(([q])=>dImg(i,q))[0];
  let d=document.getElementById('dwview');if(!d){d=document.createElement('dialog');d.id='dwview';d.className='dwv';d.setAttribute('aria-label','그림 크게 보기');document.body.appendChild(d);
    d.addEventListener('click',e=>{const t=e.target;const b=t.closest('[data-dwv]');if(b){const[a,q]=b.dataset.dwv.split('|');if(a==='x')return d.close();if(a==='s')return dwViewStep(+q);if(a==='c')return dwViewCut(+q);DWV={i:+a,k:q};return dwViewDraw()}
      if(t===d||t.classList.contains('dwv-stage'))d.close()});
    d.addEventListener('keydown',e=>{const k=e.key;if(k==='ArrowRight'||k==='ArrowLeft'){e.preventDefault();dwViewStep(k==='ArrowRight'?1:-1)}else if(k==='ArrowDown'||k==='ArrowUp'||k==='j'||k==='k'||k==='J'||k==='K'||k==='PageDown'||k==='PageUp'){e.preventDefault();dwViewCut(/Down|j|J/.test(k)?1:-1)}
      else if(k>='1'&&k<=String(DWV_K.length)){const q=DWV_K[+k-1][0];if(dImg(DWV.i,q)){DWV.k=q;dwViewDraw()}}e.stopPropagation()});
    d.addEventListener('close',()=>{if(DWV){CT_CUR=DWV.i;DWV=null;if(CT_TAB==='draw'){renderConti();document.querySelector(`#conti .dcard[data-ct="${CT_CUR}"]`)?.scrollIntoView({block:'nearest'})}}})}
  DWV={i,k};dwViewDraw();if(!d.open)d.showModal()}
// 단계 넘기기: 이 컷의 다음 그림 → 없으면 다음 컷의 첫 그림
function dwViewStep(dir){const L=dwViewList(),all=L.flatMap(i=>DWV_K.filter(([k])=>dImg(i,k)).map(([k])=>[i,k])),n=all.findIndex(([i,k])=>i===DWV.i&&k===DWV.k),m=all[n+dir];if(!m)return;DWV={i:m[0],k:m[1]};dwViewDraw()}
// 컷 넘기기: 같은 단계 그림이 있으면 그것, 없으면 그 컷의 가장 나중 단계
function dwViewCut(dir){const L=dwViewList(),n=L.indexOf(DWV.i),i=L[n+dir];if(i==null)return;DWV={i,k:dImg(i,DWV.k)?DWV.k:[...DWV_K].reverse().find(([q])=>dImg(i,q))[0]};dwViewDraw()}
function dwViewDraw(){const d=document.getElementById('dwview');if(!d||!DWV)return;const {i,k}=DWV,L=dwViewList(),n=L.indexOf(i),im=dImg(i,k),p=state.panels[i]?.p||naiCuts().find(x=>x.i===i)?.p||{};
  const lab=DWV_K.find(q=>q[0]===k)[1],all=L.flatMap(c=>DWV_K.filter(([q])=>dImg(c,q)).map(([q])=>c+q)),pos=all.indexOf(i+k);
  d.innerHTML=`<header class="dwv-top"><b>컷 ${i+1}</b><small>${n+1} / ${L.length}컷</small><div class="dwv-tabs" role="tablist">${DWV_K.map(([q,t],j)=>`<button type="button" role="tab" data-dwv="${i}|${q}" aria-selected="${q===k}"${dImg(i,q)?'':' disabled'}><kbd>${j+1}</kbd>${t}</button>`).join('')}</div><span class="dwv-act">${esc(p.act||'')}</span><button type="button" class="dwv-x" data-dwv="x" aria-label="닫기 (Esc)">✕</button></header>
    <div class="dwv-stage"><button type="button" class="dwv-nav l" data-dwv="s|-1"${pos<=0?' disabled':''} aria-label="이전 그림 (←)">‹</button><img src="${im.src}" alt="${i+1}번 컷 ${lab}"><button type="button" class="dwv-nav r" data-dwv="s|1"${pos>=all.length-1?' disabled':''} aria-label="다음 그림 (→)">›</button></div>
    <footer class="dwv-strip">${L.map(c=>`<div class="dwv-cut${c===i?' cur':''}"><small>${c+1}</small>${DWV_K.map(([q,t])=>{const m=dImg(c,q);return m?`<button type="button" data-dwv="${c}|${q}" aria-pressed="${c===i&&q===k}" title="컷 ${c+1} ${t}"><img src="${m.src}" alt=""></button>`:''}).join('')}</div>`).join('')}</footer>
    <p class="dwv-help">← → 단계 · ↑ ↓ 컷 · 1 2 단계 · Esc 닫기</p>`;
  d.querySelector('.dwv-cut.cur')?.scrollIntoView({block:'nearest',inline:'center'});d.querySelector('.dwv-x').focus({preventScroll:true})}
const dwDet=(key,sum,body,open)=>`<details class="dw-det" data-dwdet="${esc(key)}"${(open&&!DW_SHUT.has(key))||DW_OPEN.has(key)?' open':''}><summary>${sum}</summary><div class="dw-detb">${body}</div></details>`;
function sdGuide(){const row=p=>`<tr><td><b>${p.no} ${p.name}</b></td><td>${SD_TAB[p.tab]}</td><td>${p.cnR||'—'}</td><td>${p.dnR||(p.dn!=null?p.dn:p.hires?'— (Hires '+SDCOM.hrDn+')':'—')}</td><td>${p.ad?'켬':'끔'}</td></tr>`;
  return `<div class="dw-guide"><h5>방식 나누기</h5><ul><li><b>방식 A · txt2img + ControlNet</b> — 얼굴이 큰 컷. 초벌의 얼굴은 버리고 구도만 빌려 SD가 새로 그림</li><li><b>방식 B · img2img + 높은 디노이즈 + ControlNet</b> — 반신~전신. 의상·배경·색감은 살리고 그림체를 크게 바꿈, 구도는 ControlNet이 붙잡음</li><li>낮은 디노이즈만으로는 그림체가 거의 안 바뀌고, 높은 디노이즈만 주면 구도가 무너짐</li></ul>
    <h5>경우의 수</h5><div class="dw-tblw"><table class="dw-tbl"><thead><tr><th>프리셋</th><th>탭</th><th>ControlNet (Weight / 구간)</th><th>디노이즈</th><th>ADetailer</th></tr></thead><tbody>${SDP.map(row).join('')}</tbody></table></div>
    <h5>ADetailer</h5><ul><li>기본 켬 — 1st 얼굴(face_yolov8n.pt) · 2nd 손(hand_yolov8n.pt). 모델·confidence·손 프롬프트는 「공통 설정」에서, 2nd 모델 칸을 비우면 얼굴만</li><li>끄기: 이미 잘 나온 클로즈업, 뒷모습·옆모습, 손이 얼굴에 닿는 컷(턱 괴기·쉿)</li><li>얼굴이 너무 바뀜 → 디노이즈 내리기 · 엉뚱한 곳을 잡음 → confidence 올리기 · 못 찾음 → 내리기</li></ul>
    <h5>Detail Daemon</h5><ul><li>밋밋할 때·화려한 의상·배경 컷은 켬, 깔끔한 웹툰풍·피부가 지글거릴 때는 Detail Amount를 0 가까이</li><li>Active를 체크해야 작동 · 낮은 디노이즈 img2img에서는 효과가 거의 없음</li></ul>
    <h5>Hires. fix</h5><ul><li>R-ESRGAN 4x+ Anime6B · 1.2배 · 디노이즈 0.3 — 외곽선이 진하고 애니메이션 느낌이 강하면 Lanczos · 디노이즈 0.35</li></ul>
    <h5>비교표 뽑기</h5><ul><li>Script → X/Y/Z plot · Seed 고정(♻️) · X type을 Denoising, 값 0.3, 0.35, 0.4, 0.5 · 끝나면 Script를 None으로</li></ul>
    <h5>자주 하는 실수</h5><ul><li>ControlNet Enable 체크 안 함</li><li>체크포인트와 ControlNet 모델 계열이 다름(SDXL엔 SDXL용)</li><li>참고 그림과 생성 크기 비율이 달라 잘리거나 찌그러짐</li><li>Figma·편집 툴에서 내보낸 PNG는 생성 정보가 지워짐 — SD 원본은 따로 보관</li><li>lineart_anime 선이 너무 진하면 lineart_realistic이나 lineart_anime_denoise</li><li>LoRA 이름이 틀리면 적용이 안 돼 그림체가 달라짐</li></ul>
    <p class="dw-note">값은 은휘 작업 가이드 기준이에요. 사내 공통값은 「작성자 기억 기준 · 팀 확인 후 확정 필요」 상태예요.</p></div>`}
// SD 사전(rough/sd-db.js) 찾아보기 — 탭 · 검색 · 태그 누르면 복사
var DW_DT='tag',DW_DQ='';
const SD_DTABS=[['tag','태그 사전'],['block','블록'],['ban','쓰지 말 태그'],['neg','상황별 네거티브'],['cn','ControlNet'],['sd','SD 항목'],['syn','문법']];
function sdDictRows(){const D=SDK(),K=Object.values(D.kit||{})[0]||{},cp=t=>t?`<code class="dw-cp" data-sdcp="${esc(t)}" title="눌러서 복사">${esc(t)}</code>`:'';
  switch(DW_DT){
    case'tag':return{h:['분류','태그','효과','쓰는 이유','주의'],r:(D.dict||[]).map(d=>[d[0],cp(d[1]),d[2],d[3],d[4]])};
    case'block':return{h:['블록','포지티브','네거티브에 추가','메모'],r:[['공통 앞',cp(K.front),'',''],['공통 뒤',cp(K.back),'',''],['얼굴',cp(K.face),'',K.faceNote||''],...(K.faceParts||[]).map(f=>['얼굴 · '+f[0],cp(f[1]),'',f[2]]),
      ...Object.values(K.expr||{}).map(e=>['표정 · '+e.label,cp(e.pos),cp(e.neg),e.note||'']),['의상 · 상반신',cp(K.costume?.upper),'',''],['의상 · 허리까지(뒤에 추가)',cp(K.costume?.waist),'',''],['의상 · 전신 상세',cp(K.costume?.full),'',''],
      ...(K.costumeParts||[]).map(c=>['의상 · '+c[0],cp(c[1]),'',c[2]]),...(K.costumeFix||[]).map(c=>['의상 · '+c[0],cp(c[1]),cp(c[2]),c[3]]),
      ...(D.props||[]).map(p=>['소품 · '+p[0],cp(p[1]),cp(p[2]),p[3]]),
      ['정물·배경 시작',cp(D.still?.front),cp(D.still?.negFront),'그림체 고정 태그는 공통 뒤에서 soft lining, detailed hair depiction 빼고'],...(D.still?.targets||[]).map(t=>['정물·배경 · '+t[0],cp(t[1]),cp(t[2]),'']),
      ['ADetailer',cp(K.adPos),cp(K.adNeg),'{구도}·{표정}은 컷마다'],['인페인트 · 눈',cp(K.inpaint?.eye),'','한 눈씩 / padding 48 / blur 4 / 0.3 / 768'],['인페인트 · 입',cp(K.inpaint?.mouth),'','Inpaint sketch / padding 96 / 0.35~0.4 / 512'],['인페인트 · 목',cp(K.inpaint?.neck),'','padding 96 / blur 8 / 0.3']]};
    case'ban':return{h:['쓰지 말 태그','생기는 문제','대신 쓸 것','자동 교체'],r:(D.banned||[]).map(b=>[esc(b[0]),b[1],b[2]?cp(b[2]):'빼기',b[4]?(b[5]?'블록 인물만':'예'):'—'])};
    case'neg':return{h:['상황','맨 앞에 추가','빼기'],r:(D.situNeg||[]).map(n=>[n[0],cp(n[1]),n[2]])};
    case'cn':return{h:['항목','의미'],r:[...(D.controlnet?.items||[]).map(c=>[c[0],c[1]]),...(D.controlnet?.types||[]).map(c=>['Control Type · '+c[0],c[1]])]};
    case'sd':return{h:['단계','항목','한 줄 설명','쓰는 법 · 팁'],r:(D.sdItems||[]).map(x=>x)};
    case'syn':return{h:['문법','뜻','메모'],r:[...(D.syntax||[]).map(x=>[cp(x[0]),x[1],x[2]]),['원칙','',D.principle||''],...(K.rules||[]).map(r=>['원칙','',r]),['Hires 다른 값','',K.hires?.alt||''],['눈 밑 점','',K.mole||''],['색만 아쉬울 때','',K.colorTip||''],...(K.exprTips||[]).map(t=>['표정 조절','',t]),...(D.still?.notes||[]).map(t=>['정물·배경','',t])]};
  }return{h:[],r:[]}}
function sdDictView(){const {h,r}=sdDictRows(),q=DW_DQ.trim().toLowerCase(),plain=s=>String(s).replace(/<[^>]+>/g,''),rows=q?r.filter(x=>x.some(c=>plain(c).toLowerCase().includes(q))):r;
  return `<div class="dw-dict"><div class="dw-dtabs" role="tablist">${SD_DTABS.map(([k,t])=>`<button type="button" class="dw-chip" data-sddt="${k}" aria-pressed="${DW_DT===k}">${t}</button>`).join('')}</div>
    <input class="dw-dq" type="search" data-sddq value="${esc(DW_DQ)}" placeholder="찾기 (예: smirk, 손, ADetailer)" aria-label="SD 사전 찾기"><p class="dw-note">${rows.length}줄 · 태그를 누르면 복사돼요 · ${esc(SDK().src||'')}</p>
    <div class="dw-tblw"><table class="dw-tbl dw-dtbl"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr>${x.map(c=>`<td>${/^<code/.test(String(c))?c:esc(String(c||''))}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${h.length}">찾는 줄이 없어요</td></tr>`}</tbody></table></div></div>`}
// §197 「정보」 탭(인페인트 뒤): 캐릭터 SD 기본 프롬프트 · SD 마감 가이드 · SD 사전을 한곳에(그림 작업 탭에서 옮겨 옴)
function drawInfoView(L){const sc=SCENES[SCUR],names=[...new Set(L.flatMap(x=>(x.o.layerCast||[]).map(c=>c.name)))];
  const base=`<p class="dw-note">쓰던 WebUI 프롬프트(로라 · 외형 · BREAK 옷 묶음)와 네거티브를 그대로 붙여 넣으세요. 컷마다 자세·표정·시선·화면 범위·바탕만 바꿔 끼워요. 끼울 자리는 <code>{자세}</code>(컷 태그 전부) 또는 <code>{구도}</code> · <code>{표정}</code> · <code>{의상}</code>으로 나눠 적어도 돼요.</p>
    ${names.map(nm=>`<div class="dw-base"><b>${esc(nm)}${Object.entries(SDK().kit||{}).map(([k,K])=>SDBASE[nm]?.kit===k?`<small class="dw-kiton">${esc(K.name)} 블록${SDBASE[nm].own?' · 직접 고침':' · 영역별 고정'}</small>${SDBASE[nm].own?`<button type="button" class="link" data-sdkitfix="${esc(nm)}" title="적은 글을 버리고 블록 영역 순서로 다시 고정해요">영역 고정으로</button>`:`<button type="button" class="link" data-sdkitown="${esc(nm)}" title="고정된 글을 복사해 직접 고쳐요 · 구도·표정 블록은 그대로">직접 고치기</button>`}`:`<button type="button" class="link dw-kitbtn" data-sdkit="${esc(nm)}" data-kit="${k}" title="공통 앞 + {구도} + {표정} + 얼굴 + {의상} + 공통 뒤 블록으로 채워요 · 컷마다 구도·표정·의상만 바뀌어요">${esc(K.name)} 블록으로 채우기</button>`).join('')}</b>${sdBaseOf(nm).fixed?sdPosRows(kitOf(nm),null):`<textarea data-sdbase="${esc(nm)}" data-f="pos" spellcheck="false" placeholder="포지티브 (로라·외형·옷·화질)" rows="4">${esc(sdBaseOf(nm).pos||'')}</textarea>`}<textarea data-sdbase="${esc(nm)}" data-f="neg" spellcheck="false" placeholder="네거티브 (비우면 공통 네거티브)"${sdBaseOf(nm).fixed?' readonly rows="8"':' rows="2"'}>${esc(sdBaseOf(nm).neg||'')}</textarea></div>`).join('')||'<p class="empty">이 씬에 나오는 인물이 없어요</p>'}`;
  const nb=names.filter(nm=>sdBaseOf(nm).pos).length;
  return `<div class="ct-head"><div class="ct-hrow"><h2 data-work>정보</h2></div><p class="ct-sub">${esc(sc.title||'제목 없는 씬')} · 캐릭터 SD 기본 프롬프트 · SD 마감 가이드 · SD 사전</p></div>
    <div class="dw-panels dw-info">${dwDet('base',`<b>캐릭터 SD 기본 프롬프트</b><span>${nb}/${names.length}명${names.length&&nb<names.length?' · 비어 있으면 NovelAI 태그로':''}</span>`,base,true)}${dwDet('guide','<b>SD 마감 가이드</b><span>방식 A·B · 경우의 수 · ADetailer · 자주 하는 실수</span>',sdGuide())}${SDK().dict?dwDet('dict',`<b>SD 사전</b><span>태그 ${SDK().dict.length}개 · 블록 · 쓰지 말 태그 · ControlNet · SD 항목</span>`,sdDictView()):''}</div>`}
function drawView(L){const sc=SCENES[SCUR],names=[...new Set(L.flatMap(x=>(x.o.layerCast||[]).map(c=>c.name)))],n=L.length;
  const nS=L.filter(x=>dImg(x.i,'sketch')).length,nF=L.filter(x=>dImg(x.i,'final')).length,pct=Math.round(nF/n*100);
  const C=SDCOM,comSum=`<b>SD 공통 세팅</b><span>${esc(C.sampler)} · ${esc(C.sched)} · ${C.steps} steps · CFG ${C.cfg} · ${esc(C.cnMod)}</span>`;
  const com=`<label class="dw-comt"><span>WebUI API 주소 <small>예: http://192.168.0.10:7860 · WebUI를 --api로 켜 두기 · 이 브라우저에만 저장</small></span><span class="dw-apirow"><input data-sdcom="api" value="${esc(String(C.api||''))}" placeholder="${SD_CONN.proxy?'serve.py 중계 사용 중':'http://주소:7860'}" spellcheck="false"${SD_CONN.proxy?' disabled':''}><button type="button" class="tpill" data-sdcheck${SD_CONN.state==='busy'?' disabled':''}>연결 확인</button></span></label>
    <p class="dw-note">${SD_CONN.proxy?`serve.py 중계 사용 중 → ${esc(SD_CONN.target)} · `:''}${SD_CONN.msg?esc(SD_CONN.msg):'연결하면 컷마다 「SD로 생성」으로 WebUI에서 바로 만들어 ③에 넣어요'}${sdMixed()?' · <b>https 사이트에서는 http WebUI를 브라우저가 막아요 — 내 컴퓨터에서 <code>python3 rough/serve.py --sd 주소</code>로 열어 주세요</b>':''}</p>
    <div class="dw-com">${SD_COM_F.map(([k,t])=>`<label><span>${t}</span><input data-sdcom="${k}" value="${esc(String(C[k]))}" spellcheck="false"></label>`).join('')}</div>
    <label class="dw-comt"><span>LoRA <small>프롬프트에 없을 때만 붙여요</small></span><textarea rows="2" data-sdcom="loras" spellcheck="false">${esc(C.loras)}</textarea></label>
    <label class="dw-comt"><span>공통 네거티브 <small>캐릭터 네거티브가 비었을 때 써요 · 포지티브에 있는 태그는 자동으로 빼요</small></span><textarea rows="6" data-sdcom="neg" spellcheck="false">${esc(C.neg)}</textarea></label>
    <label class="dw-comt"><span>ADetailer 네거티브 <small>컷 소품은 (소품:1.4)로 자동 추가</small></span><textarea rows="3" data-sdcom="adNeg" spellcheck="false">${esc(C.adNeg)}</textarea></label>
    <label class="dw-comt"><span>ADetailer · 인페인트 그림체 꼬리</span><textarea rows="2" data-sdcom="adTail" spellcheck="false">${esc(C.adTail)}</textarea></label>
    <label class="dw-comt"><span>ADetailer 2nd(손) 포지티브 <small>${esc(C.adModel2||'2nd 끔')} · 그림체 꼬리가 뒤에 붙어요</small></span><textarea rows="2" data-sdcom="adHand" spellcheck="false">${esc(C.adHand)}</textarea></label>
    <label class="dw-comt"><span>ADetailer 2nd(손) 네거티브</span><textarea rows="2" data-sdcom="adHandNeg" spellcheck="false">${esc(C.adHandNeg)}</textarea></label>
    <p class="dw-note">체크포인트·VAE는 붙여 넣기로 바꾸지 않아요(모델을 다시 불러와서) — WebUI에서 맞는지 눈으로 확인하세요. <button type="button" class="link" data-sdcomreset>기본값으로</button></p>`;
  const head=`<div class="ct-head"><div class="ct-hrow"><h2 data-work>${esc(sc.title||'제목 없는 씬')}</h2><span class="grow"></span><label class="link dw-bulk" title="파일 이름 순서대로 레퍼런스가 빈 컷에 차례로 들어가요">레퍼런스 여러 장 넣기<input type="file" accept="image/*" multiple hidden data-dwbulk></label></div>
    <div class="ct-ratio"><label>컷 비율 기준 <select data-ratioref aria-label="컷 비율 기준">${ratioOptions()}</select></label><small>식자·대사는 그림에 넣지 않아요</small></div>
    ${sdBase()?`<p class="dw-ai${SD_CONN.state==='ok'?' ok':''}">SD WebUI: ${SD_CONN.state==='ok'?`<b>연결됨</b> · ${esc(SD_CONN.model||'')}`:SD_CONN.state==='err'?`<span class="ct-warn">${esc(SD_CONN.msg)}</span>`:SD_CONN.state==='busy'?'확인 중…':'연결 확인 전'} <button type="button" class="link" data-sdcheck>연결 확인</button>${SD_CONN.state==='ok'?` <button type="button" class="tpill" data-sdgenall${RUN_ALL.sd?' disabled':''}>모든 컷 SD 마감</button>`:''}</p>`:''}
    ${runAllHtml()}
    <p class="ct-sub">${nF===n?'모든 컷을 SD로 마감했어요':`레퍼런스 ${nS} · 완성 ${nF} — ${!nS?'컷마다 ① 레퍼런스를 넣고 「SD로 생성」을 눌러 주세요 · 프롬프트는 자동으로 만들어요':nS>nF?'레퍼런스를 넣은 컷은 「SD로 생성」으로 바로 마감해요':'고칠 곳은 「인페인트」 탭에서'}`}</p>
    <div class="ct-progw"><div class="ct-prog" role="progressbar" aria-label="SD 완성 컷" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${nF}"><i style="width:${pct}%"></i></div><span>${nF}/${n}</span></div></div>
    <nav class="ct-nav" aria-label="컷 이동"><div class="ct-dots">${L.map(({i})=>{const f=dImg(i,'final'),s=dImg(i,'sketch');return `<button type="button" class="ct-dot${f?' on':''}${i===CT_CUR?' cur':''}" data-ctgo="${i}" title="${i+1}번 컷 · ${f?'완성':s?'레퍼런스까지':'비어 있음'}">${f?'✓':i+1}</button>`}).join('')}</div>
      <label class="ct-filter"><span>안 끝난 컷만</span><input type="checkbox" role="switch" data-ctempty${CT_EMPTY?' checked':''}><i aria-hidden="true"></i></label>
      <button type="button" class="tpill dw-vbtn" data-dwview="" title="컷마다 레퍼런스·SD 마감을 크게 넘겨 봐요 · ←→ 단계 · ↑↓ 컷">크게 보기</button>
      <span class="ct-keys" title="J·K 다음·이전 컷 · C 지금 컷 SD 설정 통째로 복사 · Ctrl+V 복사한 컷 ③에 붙여 넣기"><span><kbd>J</kbd><kbd>K</kbd>이동</span><span><kbd>C</kbd>설정 복사</span><span><kbd>Ctrl</kbd><kbd>V</kbd>붙여 넣기</span></span></nav>
    <div class="dw-panels">${dwDet('com',comSum,com)}</div>`;  // §197 캐릭터 SD 기본 프롬프트 · SD 마감 가이드 · SD 사전은 「정보」 탭으로
  L.forEach(({i})=>{const r=dImg(i,'sketch');if(r&&r.color===undefined){r.color=null;imgIsColor(r.src).then(c=>{r.color=c;idb.put(r);if(c&&CT_TAB==='draw')renderConti()})}});
  return head+L.map(x=>{const {p,i,o}=x,sk=dImg(i,'sketch'),fi=dImg(i,'final');
    const auto=sdAuto(x),P=sdpOf(x),ad=sdAd(x,P),f=sdFin(x,P),[w,h]=sdSize(x,P),picked=!!sdpPick(i);
    const busy=false,next=!sk?'sketch':!fi?'sd':'',rough=IMG.rough[roughId(SCENES[SCUR].id,i)];
    // ① 스케치는 작가가 넣음 · ③은 SD 마감 결과(「SD로 생성」 또는 WebUI에서 만든 그림을 받아 두는 칸) — §192 ② GPT 초안 단계 없음
    const ph={sketch:['<b>+</b>레퍼런스를 넣어 주세요','눌러서 고르기 · 끌어다 놓기 · Ctrl+V · 선화든 색 그림이든'],final:['SD 마감 결과','아래 SD 마감대로 WebUI에서 만든 그림 · Ctrl+V로 받아요']};
    const slot=(kind,label,im,extra)=>{const nx=next===kind,up=!(busy&&kind==='draft');return `<div class="dw-slot${nx?' dw-next':''}">${im?`<button type="button" class="dw-zbtn" data-dwview="${i}|${kind}" title="크게 보기 · ←→ 단계 · ↑↓ 컷" aria-label="${i+1}번 컷 ${label} 크게 보기"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 2h4v4M6 14H2v-4M14 2 9.5 6.5M2 14l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`:''}<div class="drop dw-drop${im?' has':''}${nx?' dw-next':''}${up?'':' dw-auto'}${busy&&kind==='draft'?' busy':''}" style="aspect-ratio:${o.size.w}/${o.size.h}"${up?` tabindex="0" role="button" data-dslot="${i}|${kind}" aria-label="${i+1}번 컷 ${label} ${im?'바꾸기':'넣기'}"`:''}>${im?`<img src="${im.src}" alt="${i+1}번 컷 ${label}">`:`<span class="ct-plus${nx?' dw-ask':''}">${ph[kind][0]}<small>${ph[kind][1]}</small></span>`}</div><div class="dw-cap"><b>${label}</b>${nx&&kind==='sketch'?'<span class="dw-nx">여기부터</span>':''}${extra||''}</div></div>`};
    const chip=q=>`<button type="button" class="dw-chip" data-dwsdp="${i}" data-v="${q.id}" aria-pressed="${q.id===P.id}" title="${esc(q.when)}">${q.no} ${q.name}${q.id===auto.id?' <small>추천</small>':''}</button>`;
    const spec=[['탭',`${SD_TAB[P.tab]}${P.way&&/방식/.test(P.way)?` <small>${P.way}</small>`:''}`],['ControlNet',P.cn?`${P.cn[0]} <small>/ ${P.cn[1]}~${P.cn[2]}</small>`:'끔'],['디노이즈',P.hires?`— <small>Hires ${SDCOM.hrDn}</small>`:P.dn!=null?String(P.dn):'—'],['ADetailer',ad.on?`켬 <small>${ad.dn}</small>`:'끔'],['크기',`${w}×${h}`],...(P.inp?[['마스크',`blur ${P.inp.blur} <small>· padding ${P.inp.pad}</small>`]]:[])];
    const pk=`${i}|p`,tip=P.tab==='txt2img'?SD_TIP.A:P.tab==='inpaint'?SD_TIP.inp:SD_TIP.B,peIn=PE_OPEN.startsWith(`${i}|sd`),own=!P.post||P.id==='faceinp';
    return `<article class="ccard dcard${i===CT_CUR?' cur':''}" data-ct="${i}"${CT_EMPTY&&fi?' hidden':''}>
      <header><b class="ct-no">컷 ${i+1}</b><div class="ct-beat"><p data-work>${esc(p.act)}</p>${(p.dialogs||[]).length?`<span class="dw-dlg">${esc(p.dialogs.map(d=>`${d.who?d.who+' ':''}"${d.text}"`).join(' · '))} <small>그림에 안 넣음 · 표정 근거</small></span>`:''}<small>${esc([p.shot,p.ang,p.emo].filter(Boolean).join(' · '))} · ${o.size.w}×${o.size.h}</small></div><button type="button" class="ct-edbtn" data-ctedit="${i}" aria-expanded="${CT_EDIT.has(i)}" title="이 컷의 샷·앵글·감정·길이·칸 높이를 고쳐요 · 씬·편집·NovelAI·SD 프롬프트가 모두 같은 값을 봐요">${CT_EDIT.has(i)?'수정 닫기':'이 컷 수정'+(ctNote(i).trim()||['shot','ang','emo','h'].some(f=>p.dir&&p.dir[f]!=null)?' •':'')}</button><button type="button" class="ct-del" data-ctdel="${i}" title="이 컷을 씬에서 지워요 · Ctrl+Z로 되돌리기" aria-label="${i+1}번 컷 지우기">지우기</button></header>
      ${CT_EDIT.has(i)?ctEditor(p,i).replace(/<button type="button" class="tpill[^"]*" data-ctregen="\d+"[^>]*>[\s\S]*?<\/button>/,'').replace('컷 프롬프트 생성(씬 전체)에도 같이 보내요','SD 프롬프트에 바로 들어가요'):''}
      <div class="dw-imgs">${slot('sketch','① 레퍼런스',sk,sk?`<small class="dw-mode" title="선화는 ControlNet으로 선만 따라 새로 그리고(txt2img), 색이 있는 그림은 바탕 그림으로 써서 색·옷·배경·빛까지 따라요(img2img) · 자동으로 골라요">${refMode(i)==='ref'?'색 그림 · 바탕 그림으로':'선화 · 선만 따라'}</small>`:!sk&&rough?`<button type="button" class="link" data-dwrough="${i}" title="러프 원고에서 잘라 온 이 컷 그림을 레퍼런스로 써요">러프 그림 쓰기</button>`:'')}${slot('final','③ SD 마감',fi,`${sdProgHtml(i)}${fi?`<small>편집 화면이 이 그림을 써요</small>${sdUp2Btn(i,fi,origBtn('cut',cutId(SCENES[SCUR].id,i),fi))}`:''}`)}</div>
      <section class="dw-fin${next==='sd'?' dw-next':''}" aria-label="${i+1}번 컷 SD 마감">
        <div class="dw-fh"><div><h4>SD 마감 <span class="dw-pn">${P.no} ${P.name}</span>${next==='sd'?' <span class="dw-nx">다음 단계</span>':''}</h4><p>${picked&&P.id!==auto.id?`직접 고름 · 추천은 ${SDP_BY[auto.id].no} ${SDP_BY[auto.id].name} <button type="button" class="link" data-dwsdp="${i}" data-v="">추천으로</button>`:`추천 — ${esc(auto.why)}`}</p></div>
          <div class="dw-copy">${sdBase()?(()=>{const b=SD_BUSY.get(i),no=P.tab==='inpaint'||!(P.id==='merge'?fi:sk);return `<button type="button" class="tpill done${b?' busy':''}" data-sdgen="${i}"${b||no?' disabled':''} title="${P.tab==='inpaint'?'인페인트는 「인페인트」 탭에서':no?(P.id==='merge'?'먼저 ③ 그림이 있어야 해요':'먼저 ① 레퍼런스를 넣어 주세요'):`WebUI API로 ${P.no} ${P.name} 설정 그대로 ①에서 만들어 ③에 넣어요`}">${b?`<i class="spin" aria-hidden="true"></i>${esc(b)}`:'SD로 생성'}</button>`})():''}<label class="tpill${sdBase()?'':' done'}" data-sdmetadrop title="WebUI에서 만든 PNG를 넣으면 생성 정보(PNG Info)를 읽어 이 컷 값과 비교하고 그대로 세팅해요 · 끌어 놓아도 돼요"><span class="lg">PNG 메타 </span>세팅<input type="file" accept="image/png,image/jpeg,image/webp" hidden data-sdmeta="${i}"></label><button type="button" class="tpill" data-dwinp="${i}" title="이 컷을 「인페인트」 탭에서 열기 · 프롬프트 복사는 C 키">인페인트로</button></div>${SD_META&&SD_META.to===i?sdMetaView():''}</div>
        ${sdLvHtml(x,P,ad)}
        ${(()=>{const end=sdAddOf(i).__끝,secs=f.fixed&&f.K?.sections?f.K.sections.filter(Boolean).map(s=>s[0]):[];  // §193 한글로 태그 넣기 — 블록 인물은 영역을 골라서
          return koBox(` data-kocut="${i}"`,'예: 뒷모습, 벚꽃, 바람에 날리는 머리',[...secs.map(k=>`<option value="${esc(k)}"${k==='동작'?' selected':''}>${esc(k)} 끝</option>`),`<option value="">포지티브 끝</option>`].join(''))+(end?`<p class="ko-end">포지티브 끝에 붙인 태그: <code>${esc(end)}</code> <button type="button" class="link" data-koendclr="${i}">지우기</button></p>`:'')})()}
        ${dwDet(`${i}|sdp`,`<b>프리셋 직접 고르기</b><span>보통은 안 건드려도 돼요 · 방식(txt2img·img2img)·후보정</span>`,`<div class="dw-chips" role="group" aria-label="컷 프리셋">${SDP.filter(q=>!q.post).map(chip).join('')}</div>
        <div class="dw-chips post" role="group" aria-label="후보정 프리셋"><span>후보정</span>${SDP.filter(q=>q.post).map(chip).join('')}</div>`)}
        <div class="dw-opts">${(()=>{const main=o.who||(o.layerCast||[])[0]?.name||'',K=kitOf(main),ev=sdEdit(i,'sdexpr'),ea=K?K.exprByEmo?.[p.emo]||'':'',tv=sdEdit(i,'sdtone')||'';
          const opt=(v,t,cur)=>`<option value="${v}"${v===cur?' selected':''}>${esc(t)}</option>`;
          return (K?`<label><span>표정 블록</span><select data-sdopt="${i}" data-f="sdexpr">${opt('__auto','자동 · '+(K.expr[ea]?.label||'웃지 않음(감정 태그)'),ev==null?'__auto':'')}${opt('','감정 태그 그대로',ev==null?'__auto':ev)}${Object.entries(K.expr).map(([k,e])=>opt(k,e.label,ev==null?'__auto':ev)).join('')}</select></label>`:'')
            +`<label><span>톤 보정</span><select data-sdopt="${i}" data-f="sdtone">${opt('','기본',tv)}${Object.entries(SDK().tone||{}).map(([k,t])=>opt(k,t.label,tv)).join('')}</select></label>`})()}</div>
        ${sdSetHtml(x,P,ad)}
        <p class="dw-why">${esc(P.when)}${ad.why?` · ADetailer: ${esc(ad.why)}`:''}</p>
        <ol class="dw-todo">${sdTodo(x,P,ad).map(t=>`<li>${t}</li>`).join('')}</ol>
        ${f.note.map(t=>`<p class="ct-refs">${esc(t)}</p>`).join('')}
        ${dwDet(pk,'<b>프롬프트 보기 · 수정</b><span>포지티브 · 네거티브 · ADetailer</span>',`${f.fixed&&f.K?.sections?sdPosRows(f.K,f.slots,i):''}${gptBlk('포지티브',f.pos,own?`${i}|sdpos`:'')}${gptBlk('네거티브',f.neg,own?`${i}|sdneg`:'')}${gptBlk(`ADetailer 포지티브 <small>${ad.on?'설정 복사에 들어가요':'이 프리셋은 ADetailer 끔'}</small>`,f.adPos,`${i}|sdad`)}${gptBlk('ADetailer 네거티브',f.adNeg)}`,peIn)}
        ${(()=>{const kd=sdTipKind(P),adj=SD_TIP_F.some(f=>sdEdit(i,f)!=null),busy=SD_BUSY.has(i);
          const now=['w','d','h','a'].filter(f=>sdTipOk(P,f)&&SD_TIPB[kd].some(b=>b[2]===f)).map(f=>{const K=sdKnob(x,P,f);return f==='a'&&!K.on?'ADetailer <b>끔</b>':`${K.name} <b>${K.cur}</b>${K.cur!==K.base?` <small>(프리셋 ${K.base})</small>`:''}`}).join(' · ');
          const groups=['w','d','h','a'].map(g=>{const bs=SD_TIPB[kd].map((b,j)=>[b,j]).filter(([b])=>b[2]===g);if(!bs.length||!sdTipOk(P,g))return '';
            return `<div class="dw-tipg"><b>${SD_TIPG[g]}</b><div class="dw-chips dw-tipbtns">${bs.map(([[sym,lab],j])=>`<button type="button" class="tpill" data-sdtip="${i}" data-j="${j}"${busy?' disabled':''} title="${esc(sym)} → ${esc(lab)} · 이 컷만 바꾸고 SD가 연결돼 있으면 바로 다시 생성"><span>${esc(sym)}</span> <b>${esc(lab)}</b></button>`).join('')}</div></div>`}).join('');
          const rng=P.cnR?`ControlNet 범위 ${P.cnR}${P.dnR?` · 디노이즈 ${P.dnR}`:''}`:P.dnR?`디노이즈 ${P.dnR}`:'';
          return dwDet(`${i}|t`,`<b>결과 보고 조절하기</b>${now?`<span>${now}</span>`:''}`,`<div class="dw-tipgs" role="group" aria-label="${i+1}번 컷 결과 보고 조절하기">${groups}${adj?`<button type="button" class="link" data-sdtipreset="${i}">프리셋 값으로</button>`:''}</div>${rng||kd==='inp'?`<p class="dw-note">${rng?`권장 ${rng}`:''}${kd==='inp'?`${rng?' · ':''}${esc(tip[2])}`:''}</p>`:''}`)})()}
      </section>
    </article>`}).join('')+(CT_EMPTY&&nF===n?'<p class="empty ct-alldone">모든 컷을 마감했어요</p>':'')}
// ---------- 이벤트 ----------
(function(){const el=$('#conti');if(!el)return;
  const rerenderKeep=()=>{const a=document.activeElement,sel=a&&a.matches('[data-sdbase],[data-sdcom],[data-sddq]')?[a.dataset.sdbase?`[data-sdbase="${CSS.escape(a.dataset.sdbase)}"][data-f="${a.dataset.f}"]`:a.matches('[data-sddq]')?'[data-sddq]':`[data-sdcom="${a.dataset.sdcom}"]`,a.selectionStart]:null;renderConti();if(sel){const b=document.querySelector('#conti '+sel[0]);if(b){b.focus();try{b.setSelectionRange(sel[1],sel[1])}catch(_){}}}};
  el.addEventListener('click',e=>{const t=e.target;
    const wi=t.closest('[data-dwinp]');if(wi){const i=+wi.dataset.dwinp,has=!!inpSrcOf(i);CT_CUR=i;CT_TAB='inpaint';try{localStorage.setItem('rough-ct-tab',CT_TAB)}catch(_){}  // §208 컷 카드 → 인페인트
      if(has&&!INP.busy&&INP.i!==i)INP.i=-1;renderConti();if(!has)toast(`${i+1}번 컷은 ③ 그림이 없어요 · 인페인트에서 그림을 넣어 주세요`,3200);return}
    const tab=t.closest('[data-cttab]');if(tab){CT_TAB=tab.dataset.cttab;try{localStorage.setItem('rough-ct-tab',CT_TAB)}catch(_){}renderConti();return}
    const sl=t.closest('[data-dslot]');if(sl){target={kind:'dslot',key:sl.dataset.dslot};const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=()=>inp.files[0]&&drawAttach(inp.files[0],sl.dataset.dslot);inp.click();return}
    const d=t.closest('[data-dwdraft]');if(d){e.stopPropagation();drawDraft(+d.dataset.dwdraft);return}
    if(t.closest('[data-dwall]')){e.stopPropagation();drawDraftAll();return}
    if(t.closest('[data-dwinfer]')){drawInfer(()=>drawInfer(null,true),true);return}
    const u=t.closest('[data-dwuse]');if(u){drawUseDraft(+u.dataset.dwuse);return}
    const rg2=t.closest('[data-dwregen]');if(rg2){e.stopPropagation();const i=+rg2.dataset.dwregen;drawRegenCut(i,rg2.closest('.ct-edit')?.querySelector('textarea')?.value.trim()||'');return}
    const nr=t.closest('[data-naistrreset]');if(nr){const i=+nr.dataset.naistrreset;setSdEdit(i,'naistr',null);if(dImg(i,'draft'))DW_ADJ.add(i);renderConti();return}
    const rf=t.closest('[data-dwref]');if(rf){const i=+rf.dataset.dwref,v=rf.dataset.v;if(refMode(i)===v)return;const r=dImg(i,'sketch');setSdEdit(i,'dwref',(r&&r.color?'ref':'sketch')===v?null:v);CT_CUR=i;renderConti();toast(v==='ref'?`${i+1}번 컷 ①을 레퍼런스(바탕 그림 · img2img)로 써요`:`${i+1}번 컷 ①을 선화 스케치(ControlNet · txt2img)로 써요`,2600);return}
    const rg=t.closest('[data-dwrough]');if(rg){drawUseRough(+rg.dataset.dwrough);return}
    const s=t.closest('[data-dwsdp]');if(s){const i=+s.dataset.dwsdp;CT_CUR=i;setSdp(i,s.dataset.v);renderConti();return}
    const kb=t.closest('[data-sdkit]');if(kb){const nm=kb.dataset.sdkit,K=SDK().kit?.[kb.dataset.kit];if(!K)return;const had=SDBASE[nm]?.pos;if(had&&!confirm(`${nm}의 SD 기본 프롬프트를 ${K.name} 블록으로 바꿀까요? 지금 적은 프롬프트는 지워져요`))return;
      SDBASE[nm]={kit:kb.dataset.kit};saveSdBase();DW_OPEN.add('base');renderConti();toast(`${nm}: ${K.name} 블록으로 영역별 고정했어요 · 컷마다 구도·표정·소품·의상·배경만 바뀌어요`,2600);return}
    const ko=t.closest('[data-sdkitown]');if(ko){const nm=ko.dataset.sdkitown,b=sdBaseOf(nm);SDBASE[nm]={...SDBASE[nm],pos:b.pos,neg:b.neg,own:true};saveSdBase();renderConti();toast(`${nm}: 고정된 글을 복사했어요 · 이제 직접 고칠 수 있어요`,2400);return}
    const kf=t.closest('[data-sdkitfix]');if(kf){const nm=kf.dataset.sdkitfix;if(!confirm(`${nm}: 직접 고친 글을 버리고 영역별 고정으로 돌아갈까요?`))return;SDBASE[nm]={kit:SDBASE[nm].kit};saveSdBase();renderConti();return}
    const dt=t.closest('[data-sddt]');if(dt){DW_DT=dt.dataset.sddt;DW_OPEN.add('dict');renderConti();return}
    const dc=t.closest('[data-sdcp]');if(dc){copyText(dc.dataset.sdcp);return}
    if(t.closest('[data-sdcheck]')){sdCheck();return}
    const sg=t.closest('[data-sdgen]');if(sg){CT_CUR=+sg.dataset.sdgen;sdGen(+sg.dataset.sdgen);return}
    if(t.closest('[data-sdgenall]')){sdGenAll();return}
    const vw=t.closest('[data-dwview]');if(vw){const[a,k]=vw.dataset.dwview.split('|');dwViewOpen(a===''?CT_CUR:+a,k);return}
    const ke=t.closest('[data-koendclr]');if(ke){const i=+ke.dataset.koendclr,a={...(sdEdit(i,'sdadd')||{})};delete a.__끝;setSdEdit(i,'sdadd',Object.keys(a).length?a:null);renderConti();return}
    const lv=t.closest('[data-sdlv]');if(lv){sdLvSet(+lv.dataset.sdlv,lv.dataset.f,lv.dataset.v);return}
    const tb=t.closest('[data-sdtip]');if(tb){sdTipApply(+tb.dataset.sdtip,+tb.dataset.j);return}
    const sg2=t.closest('[data-sdseg]');if(sg2){const i=+sg2.dataset.sdseg;CT_CUR=i;setSdEdit(i,sg2.dataset.f,sg2.dataset.v||null);renderConti();return}
    const sz=t.closest('[data-sdsize]');if(sz){if(sz.dataset.up2)setSdEdit(+sz.dataset.sdsize,'sdup2','on');sdSizeLong(+sz.dataset.sdsize,+sz.dataset.l||0);return}
    const u2=t.closest('[data-sdup2]');if(u2){sdUp2(+u2.dataset.sdup2);return}
    const scn=t.closest('[data-sdcancel]');if(scn){scn.disabled=true;scn.textContent='멈추는 중…';sdCancel(+scn.dataset.sdcancel);return}
    const sc=t.closest('[data-sdsetclr]');if(sc){const i=+sc.dataset.sdsetclr;CT_CUR=i;setSdEdit(i,sc.dataset.f,null);renderConti();return}
    const sr=t.closest('[data-sdsetreset]');if(sr){const i=+sr.dataset.sdsetreset;for(const f of SD_CUT_F)setSdEdit(i,f,null);CT_CUR=i;renderConti();toast(`${i+1}번 컷 SD 설정을 프리셋·공통 세팅 값으로 돌렸어요`);return}
    const tr=t.closest('[data-sdtipreset]');if(tr){const i=+tr.dataset.sdtipreset;for(const f of SD_TIP_F)setSdEdit(i,f,null);CT_CUR=i;renderConti();toast(`${i+1}번 컷을 프리셋 값으로 돌렸어요`);return}
    if(t.closest('[data-sdcomreset]')){SDCOM={...SD_COM_DEF,api:SDCOM.api};saveSdCom();renderConti();toast('SD 공통 세팅을 기본값으로 돌렸어요');return}
    const c=t.closest('[data-dwcopy]');if(c){const i=+c.dataset.dwcopy,x=naiCuts()[i],P=sdpOf(x),all=c.dataset.k==='all';copyText(all?sdInfo(x,P):sdCopyP(x,P));CT_CUR=i;target={kind:'dslot',key:`${i}|final`};
      toast(all?`${i+1}번 컷 ${P.no} ${P.name} 설정을 복사했어요 · WebUI ${SD_TAB[P.tab]} 프롬프트 칸에 붙여 넣고 ↙ · 마감 그림은 Ctrl+V로 ③에`:`${i+1}번 컷 SD 프롬프트를 복사했어요 · 완성 그림을 Ctrl+V로 붙여 넣으면 ③에 들어가요`,3200);return}});
  el.addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('[data-dwdet]'))return;const k=d.dataset.dwdet;if(d.open){DW_OPEN.add(k);DW_SHUT.delete(k)}else{DW_OPEN.delete(k);DW_SHUT.add(k)}},true);
  el.addEventListener('focusin',e=>{const sl=e.target.closest('[data-dslot]');if(sl)target={kind:'dslot',key:sl.dataset.dslot}});
  el.addEventListener('dragover',e=>{const s=e.target.closest('[data-dslot]');if(s){e.preventDefault();s.classList.add('over')}});
  el.addEventListener('dragleave',e=>e.target.closest('[data-dslot]')?.classList.remove('over'));
  el.addEventListener('drop',e=>{const s=e.target.closest('[data-dslot]');if(!s)return;e.preventDefault();e.stopPropagation();s.classList.remove('over');const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(f)drawAttach(f,s.dataset.dslot)});
  el.addEventListener('change',e=>{const t=e.target;if(t.matches('[data-dwbulk]')){drawBulkSketch(t.files);t.value='';return}
    if(t.matches('[data-sdadd]')){const i=+t.dataset.sdadd,k=t.dataset.k;koField(t.value.trim()).then(r=>{const a={...(sdEdit(i,'sdadd')||{})};CT_CUR=i;if(r.text.trim())a[k]=r.text.trim();else delete a[k];setSdEdit(i,'sdadd',Object.keys(a).length?a:null);if(r.hits.length||r.miss.length)toast(koNote(r),3200);renderConti()});return}  // §193 한글은 단보루 태그로
    if(t.matches('[data-sdset],[data-sdrng]')){sdSetSave(+(t.dataset.sdset??t.dataset.sdrng),t.dataset.f,t.value,+t.min,+t.max);return}
    if(t.matches('[data-sdopt]')){const i=+t.dataset.sdopt,v=t.value,f=t.dataset.f;CT_CUR=i;setSdEdit(i,f,v==='__auto'||(/tone$/.test(f)&&!v)?null:v);if(/^nai/.test(f)&&dImg(i,'draft'))DW_ADJ.add(i);renderConti();return}
    if(t.matches('[data-ctf],[data-ctfit]')&&CT_TAB==='draw'){const i=+t.closest('.ct-edit')?.dataset.i;if(i>=0&&dImg(i,'draft')){DW_ADJ.add(i);renderConti()}}
    if(t.matches('[data-naistrc]')){const i=+t.dataset.naistrc;CT_CUR=i;setSdEdit(i,'naistr',+t.value);if(dImg(i,'draft'))DW_ADJ.add(i);renderConti();return}
    if(t.matches('[data-dwstr]')){NAI_STR=+t.value;try{localStorage.setItem('rough-nai-str',String(NAI_STR))}catch(_){}renderConti()}
    if(t.matches('[data-dwrefstr]')){NAI_REF_STR=+t.value;try{localStorage.setItem('rough-nai-refstr',String(NAI_REF_STR))}catch(_){}renderConti()}});
  el.addEventListener('input',e=>{const t=e.target;
    if(t.matches('[data-sdrng]')){const r=t.closest('.tds-row'),n=r&&r.querySelector('.tds-num');if(n)n.value=t.value;t.style.setProperty('--v',((t.value-t.min)/(t.max-t.min)*100).toFixed(1)+'%');return}
    if(t.matches('[data-naistrc]')){const b=t.parentElement.querySelector('b');if(b)b.textContent=(+t.value).toFixed(2);return}
    if(t.matches('[data-dwstr],[data-dwrefstr]')){const b=t.parentElement.querySelector('b');if(b)b.textContent=(+t.value).toFixed(2);return}
    if(t.matches('[data-sdbase]')){const n=t.dataset.sdbase,f=t.dataset.f;SDBASE[n]||={};SDBASE[n][f]=t.value;if(!SDBASE[n].pos&&!SDBASE[n].neg)delete SDBASE[n];saveSdBase();clearTimeout(window._sdb);window._sdb=setTimeout(rerenderKeep,700);return}
    if(t.matches('[data-sddq]')){DW_DQ=t.value;clearTimeout(window._sdb);window._sdb=setTimeout(rerenderKeep,350);return}
    if(t.matches('[data-sdcom]')){const k=t.dataset.sdcom,num=typeof SD_COM_DEF[k]==='number';SDCOM[k]=num&&t.value.trim()!==''&&!isNaN(+t.value)?+t.value:t.value;saveSdCom();clearTimeout(window._sdb);window._sdb=setTimeout(rerenderKeep,700)}});
})();

// ---------- §204 PNG 정보로 세팅 — WebUI가 PNG에 적어 둔 생성 정보(PNG Info)를 읽어 툴 값과 비교하고 그대로 세팅 ----------
// PNG: tEXt / iTXt(압축 포함) 「parameters」 · JPEG·WebP: EXIF UserComment(UNICODE·ASCII)
async function pngInfoText(file){const u8=new Uint8Array(await file.arrayBuffer()),lat=a=>new TextDecoder('latin1').decode(a),utf=a=>new TextDecoder('utf-8').decode(a);
  if(u8[0]===0x89&&u8[1]===0x50){const dv=new DataView(u8.buffer);let p=8;const out={};
    while(p+12<=u8.length){const len=dv.getUint32(p),type=lat(u8.subarray(p+4,p+8)),d=u8.subarray(p+8,p+8+len);
      if(type==='tEXt'){const z=d.indexOf(0);if(z>0)out[lat(d.subarray(0,z))]=utf(d.subarray(z+1))}
      else if(type==='iTXt'){const z=d.indexOf(0),cf=d[z+1],z2=d.indexOf(0,z+3),z3=d.indexOf(0,z2+1);let t=d.subarray(z3+1);
        if(cf===1&&typeof DecompressionStream!=='undefined'){try{t=new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())}catch(_){t=new Uint8Array()}}
        out[lat(d.subarray(0,z))]=utf(t)}
      else if(type==='IEND')break;p+=12+len}
    return out.parameters||out.Parameters||Object.values(out).find(v=>/Steps: \d/.test(v))||''}
  // JPEG·WebP: UserComment
  const find=(m)=>{outer:for(let k=0;k<u8.length-m.length;k++){for(let j=0;j<m.length;j++)if(u8[k+j]!==m.charCodeAt(j))continue outer;return k}return -1};
  let k=find('UNICODE\0');if(k>=0){const a=u8.subarray(k+8,Math.min(u8.length,k+8+200000));let t='';for(let j=0;j+1<a.length;j+=2){const c=a[j]<<8|a[j+1];if(!c)break;t+=String.fromCharCode(c)}
    if(!/Steps: \d/.test(t)){t='';for(let j=0;j+1<a.length;j+=2){const c=a[j]|a[j+1]<<8;if(!c)break;t+=String.fromCharCode(c)}}if(/Steps: \d/.test(t))return t}
  k=find('ASCII\0\0\0');if(k>=0){const a=u8.subarray(k+8);const z=a.indexOf(0);const t=utf(a.subarray(0,z<0?Math.min(a.length,200000):z));if(/Steps: \d/.test(t))return t}
  return ''}
// A1111 parse_generation_parameters 와 같은 규칙
const SD_RE_PARAM=/\s*(\w[\w \-/]+):\s*("(?:\\.|[^\\"])+"|[^,]*)(?:,|$)/g;
function sdKV(s){const kv={};for(const m of String(s||'').matchAll(SD_RE_PARAM)){let v=m[2].trim();if(v.length>1&&v[0]==='"'&&v.endsWith('"')){try{v=JSON.parse(v)}catch(_){v=v.slice(1,-1)}}kv[m[1].trim()]=v}return kv}
function sdParseInfo(t){const lines=String(t||'').replace(/\r/g,'').trim().split('\n');let last=lines.length>1||/Steps: \d/.test(lines[0]||'')?lines[lines.length-1]:'';
  if((last.match(SD_RE_PARAM)||[]).length<3)last='';else lines.pop();const pos=[],neg=[];let inNeg=false;
  for(const l of lines){if(l.startsWith('Negative prompt:')){inNeg=true;neg.push(l.slice(16).trim())}else(inNeg?neg:pos).push(l)}
  const kv=sdKV(last),cn=kv['ControlNet 0']||kv['ControlNet']?sdKV(kv['ControlNet 0']||kv['ControlNet']):null;
  return{pos:pos.join('\n').trim(),neg:neg.join('\n').trim(),kv,cn,ok:!!last}}
const sdNoExt=s=>String(s||'').replace(/\s*\[[0-9a-f]+\]\s*$/i,'').replace(/\.(safetensors|ckpt|pt|pth)$/i,'').trim();
const sdHires=kv=>!!(kv['Hires upscale']||kv['Hires resize']||kv['Hires upscaler']);
// 툴이 지금 이 컷으로 보낼 값(설정 통째로 복사와 같은 글)을 같은 규칙으로 읽어 비교
function sdMetaRows(M,x){const P=sdpOf(x),T=sdParseInfo(sdInfo(x,P)),a=M.kv,b=T.kv,ac=M.cn||{},bc=T.cn||{},C=SDCOM,rows=[];
  const add=(k,va,vb,note)=>rows.push({k,a:va??'',b:vb??'',same:String(va??'').trim().toLowerCase()===String(vb??'').trim().toLowerCase(),note:note||''});
  add('Checkpoint',sdNoExt(a.Model),sdNoExt(C.ckpt),'툴은 WebUI에 불러 둔 모델을 그대로 씀(값은 확인용)');if(a.VAE||a['Module 1'])add('VAE',sdNoExt(a.VAE||a['Module 1']),sdNoExt(C.vae),'툴은 WebUI 설정을 그대로 씀');
  if(a['Clip skip'])add('Clip skip',a['Clip skip'],'(WebUI 설정)','툴은 보내지 않음 → WebUI 설정값');
  for(const k of['Steps','Sampler','Schedule type','CFG scale','Size'])add(k,a[k],b[k]);
  add('Hires',sdHires(a)?`${a['Hires upscale']?'×'+a['Hires upscale']:a['Hires resize']||''} · ${a['Hires upscaler']||''}`:'끔',sdHires(b)?`${b['Hires upscale']?'×'+b['Hires upscale']:b['Hires resize']||''} · ${b['Hires upscaler']||''}`:'끔');
  add('Denoising strength',a['Denoising strength'],b['Denoising strength']);
  add('ControlNet',M.cn?`${ac.Module||''} · ${sdNoExt(ac.Model)} · ${ac.Weight} (${ac['Guidance Start']}~${ac['Guidance End']})`:'끔',T.cn?`${bc.Module||''} · ${sdNoExt(bc.Model)} · ${bc.Weight} (${bc['Guidance Start']}~${bc['Guidance End']})`:'끔',M.cn?'':'원본은 ControlNet 없이 그림 — 툴은 ① 레퍼런스 선을 따라감');
  add('ADetailer 1st',a['ADetailer model']?`${a['ADetailer model']} · ${a['ADetailer denoising strength']||''}`:'끔',b['ADetailer model']?`${b['ADetailer model']} · ${b['ADetailer denoising strength']||''}`:'끔');
  add('ADetailer 2nd',a['ADetailer model 2nd']?`${a['ADetailer model 2nd']} · ${a['ADetailer denoising strength 2nd']||''}`:'끔',b['ADetailer model 2nd']?`${b['ADetailer model 2nd']} · ${b['ADetailer denoising strength 2nd']||''}`:'끔');
  if(a.Seed)add('Seed',a.Seed,b.Seed||'-1(무작위)','같은 그림을 다시 뽑으려면 시드도 같게');
  const tg=s=>new Set(sdTags(s).map(sdName)),pa=tg(M.pos),pb=tg(T.pos),na=tg(M.neg),nb=tg(T.neg);
  const only=(A,B)=>[...A].filter(t=>!B.has(t));
  return{rows,tags:{posA:only(pa,pb),posB:only(pb,pa),negA:only(na,nb),negB:only(nb,na)},T}}
var SD_META=null;  // {name,info,M,to,seed}
async function sdMetaLoad(file,to){const t=await pngInfoText(file);if(!t){toast('이 그림에서 생성 정보를 못 찾았어요 · WebUI가 저장한 PNG 원본을 넣어 주세요(캡처·다시 저장한 그림은 정보가 없어요)',4500);return false}
  const M=sdParseInfo(t);if(!M.ok){toast('생성 정보 모양을 읽지 못했어요',3500);return false}
  SD_META={name:file.name||'그림',info:t,M,to:to!=null&&to>=0?to:CT_CUR>=0?CT_CUR:0,seed:false};CT_CUR=SD_META.to;renderConti();
  setTimeout(()=>document.querySelector('#conti .sdmeta')?.scrollIntoView({block:'nearest'}),50);return true}
function sdMetaView(){if(!SD_META)return '';const L=naiCuts();if(!L.length)return '';const x=L.find(q=>q.i===SD_META.to)||L[0];SD_META.to=x.i;const R=sdMetaRows(SD_META.M,x),nd=R.rows.filter(r=>!r.same).length;
  const tagl=(a,c)=>a.length?`<span class="${c}">${a.slice(0,40).map(esc).join(', ')}${a.length>40?` … 외 ${a.length-40}`:''}</span>`:'<small>없음</small>';
  return `<section class="sdmeta" aria-label="PNG 생성 정보 비교"><header><b>PNG 생성 정보</b><small>${esc(SD_META.name)} · 다른 값 ${nd}개</small><span class="grow"></span><button type="button" class="link" data-sdmetaclose>닫기</button></header>
    <label class="sdmeta-to"><span>비교할 컷</span><select data-sdmetato>${L.map(q=>`<option value="${q.i}"${q.i===x.i?' selected':''}>${q.i+1}번 컷</option>`).join('')}</select></label>
    <table class="sdmeta-t"><thead><tr><th>항목</th><th>원본 PNG</th><th>지금 툴</th></tr></thead><tbody>${R.rows.map(r=>`<tr class="${r.same?'':'diff'}"><th>${esc(r.k)}</th><td>${esc(String(r.a))}</td><td>${esc(String(r.b))}${r.note&&!r.same?`<small>${esc(r.note)}</small>`:''}</td></tr>`).join('')}</tbody></table>
    <details class="sdmeta-tags"${R.tags.posA.length+R.tags.posB.length?' open':''}><summary>프롬프트 태그 차이 · 원본에만 ${R.tags.posA.length} · 툴에만 ${R.tags.posB.length} / 네거티브 원본에만 ${R.tags.negA.length} · 툴에만 ${R.tags.negB.length}</summary>
      <p><b>원본에만</b> ${tagl(R.tags.posA,'a')}</p><p><b>툴에만</b> ${tagl(R.tags.posB,'b')}</p><p><b>네거티브 원본에만</b> ${tagl(R.tags.negA,'a')}</p><p><b>네거티브 툴에만</b> ${tagl(R.tags.negB,'b')}</p></details>
    <div class="sdmeta-go"><label class="inp-chk"><input type="checkbox" data-sdmetaseed${SD_META.seed?' checked':''}> 시드도 똑같이(같은 그림 다시 뽑기)</label><span class="grow"></span>
      <button type="button" class="tpill" data-sdmetaapply="com" title="Sampler·Schedule·Steps·CFG·Hires·ControlNet 전처리기/모델·ADetailer 모델 — 모든 컷에">공통 세팅에 적용</button>
      <button type="button" class="tpill" data-sdmetaapply="cut" title="프롬프트·네거티브·크기·Steps·CFG·Hires 켜기/끄기·ControlNet 세기(없으면 끔)·ADetailer 켜기/세기/프롬프트 — 이 컷만">${x.i+1}번 컷에 적용</button>
      <button type="button" class="tpill done" data-sdmetaapply="both">둘 다 적용</button></div></section>`}
function sdMetaApply(mode){if(!SD_META)return;const{M,to:i}=SD_META,a=M.kv,c=M.cn,C=SDCOM,hr=sdHires(a),num=v=>v!==''&&v!=null&&!isNaN(+v);const done=[];
  if(mode!=='cut'){const set=(k,v)=>{if(v==null||v==='')return;C[k]=typeof SD_COM_DEF[k]==='number'&&num(v)?+v:v};
    if(a.Model)set('ckpt',/\.(safetensors|ckpt)$/i.test(a.Model)?a.Model:a.Model+'.safetensors');if(a.VAE)set('vae',a.VAE);
    set('sampler',a.Sampler);set('sched',a['Schedule type']);set('steps',a.Steps);set('cfg',a['CFG scale']);
    if(hr){set('hrUp',a['Hires upscaler']);if(a['Hires upscale'])set('hrScale',a['Hires upscale']);set('hrDn',a['Denoising strength'])}
    if(c){set('cnMod',c.Module);if(c.Model)set('cnModel',sdNoExt(c.Model))}
    if(a['ADetailer model']){set('adModel',a['ADetailer model']);set('adConf',a['ADetailer confidence'])}
    if(a['ADetailer model 2nd']){set('adModel2',a['ADetailer model 2nd']);set('adConf2',a['ADetailer confidence 2nd']);set('adDn2',a['ADetailer denoising strength 2nd'])}
    saveSdCom();done.push('공통 세팅')}
  if(mode!=='com'){const se=(f,v)=>setSdEdit(i,f,v);
    if(M.pos)setPromptEdit(i,'sdpos',null,M.pos);if(M.neg)setPromptEdit(i,'sdneg',null,M.neg);
    const sz=String(a.Size||'').match(/^(\d+)x(\d+)$/);if(sz){se('sdw',+sz[1]);se('sdh',+sz[2])}
    if(num(a.Steps))se('sdsteps',+a.Steps);if(num(a['CFG scale']))se('sdcfg',+a['CFG scale']);
    se('sdhr',hr?'on':'off');if(hr&&num(a['Denoising strength']))se('sdhrdn',+a['Denoising strength']);else if(!hr&&num(a['Denoising strength']))se('sddn',+a['Denoising strength']);
    if(c){se('sdcnw',num(c.Weight)?+c.Weight:null);se('sdcns',num(c['Guidance Start'])?+c['Guidance Start']:null);se('sdcne',num(c['Guidance End'])?+c['Guidance End']:null)}else se('sdcnw',0);
    if(a['ADetailer model']){se('sdad','on');if(num(a['ADetailer denoising strength']))se('sdaddn',+a['ADetailer denoising strength']);if(a['ADetailer prompt'])setPromptEdit(i,'sdad',null,a['ADetailer prompt'])}else se('sdad','off');
    se('sdseed',SD_META.seed&&num(a.Seed)?+a.Seed:null);done.push(`${i+1}번 컷`)}
  CT_CUR=i;renderConti();toast(`PNG 생성 정보를 ${done.join(' · ')}에 넣었어요 · 표에서 남은 차이를 확인하세요`,3500)}
document.addEventListener('change',e=>{const t=e.target;if(!t.closest?.('#conti'))return;
  if(t.matches('[data-sdmeta]')){const f=t.files?.[0],i=t.dataset.sdmeta;t.value='';if(f)sdMetaLoad(f,i===''?null:+i);return}
  if(t.matches('[data-sdmetato]')){if(SD_META){SD_META.to=+t.value;renderConti()}return}
  if(t.matches('[data-sdmetaseed]')){if(SD_META)SD_META.seed=t.checked}});
document.addEventListener('click',e=>{const t=e.target;if(!t.closest?.('#conti .sdmeta'))return;
  if(t.closest('[data-sdmetaclose]')){SD_META=null;renderConti();return}
  const ap=t.closest('[data-sdmetaapply]');if(ap)sdMetaApply(ap.dataset.sdmetaapply)});
// 그림 작업 화면에 PNG를 끌어 놓을 때 「PNG 정보로 세팅」 칸 위면 읽기
document.addEventListener('drop',e=>{const z=e.target.closest?.('#conti .sdmeta,#conti [data-sdmetadrop]');if(!z)return;const f=[...(e.dataTransfer?.files||[])][0];if(!f)return;e.preventDefault();e.stopPropagation();const n=z.querySelector('[data-sdmeta]')?.dataset.sdmeta;sdMetaLoad(f,n?+n:SD_META?.to)},true);
document.addEventListener('dragover',e=>{if(e.target.closest?.('#conti .sdmeta,#conti [data-sdmetadrop]'))e.preventDefault()});

// ---------- §191 콘티 인페인트 탭 — 컷 그림에 마스크를 칠하고 WebUI로 그 부분만 다시 그림 · 크기는 원본 그대로 · 결과는 콘티 ③(컷 그림)에 ----------
// 흐름: 컷 고르기 → 붓으로 마스크 → 프롬프트·디노이즈 → 「인페인트」(WebUI img2img · Only masked) → 후보 중 고르기 → 「콘티에 넣기」
// 크기: 원본(record.orig가 있으면 그 크기, 없으면 화면 그림 크기) 그대로. WebUI는 마스크 둘레만 약 1MP로 그리고, 받은 그림을 원본 크기로 맞춘 뒤
//       마스크 밖은 원본 픽셀을 그대로 둠(가장자리는 마스크 흐림만큼 섞음)
var INP={i:-1,src:null,img:null,w:0,h:0,mask:null,strokes:[],redo:[],tool:'brush',size:40,show:true,
  prompt:null,neg:null,dn:0.45,blur:8,pad:48,res:[],pick:-1,busy:false,tid:'',prog:'',prev:null,cmp:false,t0:0};
// §198 인페인트에도 ADetailer(1st 얼굴 · 2nd 손) — 기본 끔 · 고른 값은 이 브라우저에 기억. 결과는 칠한 곳만 합성하니 ADetailer도 칠한 곳 안에서만 남음
INP.ad={face:false,hand:false,dn:0.35};try{Object.assign(INP.ad,JSON.parse(localStorage.getItem('rough-inp-ad')||'{}'))}catch(_){}
const inpAdSave=()=>{try{localStorage.setItem('rough-inp-ad',JSON.stringify(INP.ad))}catch(_){}};
// WebUI ADetailer args: [켬, img2img 건너뛰기 안 함, 1st…, 2nd…]
function inpAdArgs(x){const A=INP.ad,C=SDCOM,sl=[];if(!A.face&&!A.hand)return null;
  if(A.face&&C.adModel){let f=null;try{f=x?sdFin(x,sdpOf(x)):null}catch(_){}sl.push({ad_model:C.adModel,ad_prompt:sdAdLora(f?.adPos||'',INP.prompt||f?.pos),ad_negative_prompt:f?.adNeg||C.adNeg||'',ad_confidence:+C.adConf,ad_mask_k_largest:1,ad_denoising_strength:+A.dn,...sdAdBox()})}  // §203 LoRA · 1024
  if(A.hand&&C.adModel2){const h=sdAdHand(INP.prompt);sl.push({ad_model:C.adModel2,ad_prompt:h.pos,ad_negative_prompt:h.neg,ad_confidence:+C.adConf2,ad_denoising_strength:+A.dn,...sdAdBox()})}
  return sl.length?{args:[true,false,...sl]}:null}
// §199 인페인트 업스케일: 고른 결과(없으면 원본)를 WebUI 업스케일러(공통 세팅 Hires upscaler · Extras)로 키움 → 키운 그림이 바탕 + 결과 1이 됨
const INP_UP=[1.5,2,4],INP_UP_MAX=8192;
async function inpUpscale(k){if(INP.busy||!INP.img)return;if(!(sdBase()&&SD_CONN.state==='ok')){toast('먼저 SD WebUI 「연결 확인」을 해 주세요');return}
  const R=INP.res[INP.pick],src=R?R.im:INP.img,ow=INP.w,cv=document.createElement('canvas');cv.width=INP.w;cv.height=INP.h;cv.getContext('2d').drawImage(src,0,0,INP.w,INP.h);
  if(INP.res.length>1&&!confirm(`${R?`결과 ${INP.pick+1}`:'원본'}을 ×${k}로 키울까요? 다른 결과 후보는 정리돼요`))return;
  INP.busy=true;INP.tid='';INP.prog=`×${k}로 키우는 중`;INP.t0=Date.now();renderConti();
  try{const out=await sdExtras(cv.toDataURL('image/png').split(',')[1],{resize_mode:0,upscaling_resize:k}),bin=Uint8Array.from(atob(out),c=>c.charCodeAt(0)),blob=new Blob([bin],{type:'image/png'}),url=URL.createObjectURL(blob),im=await inpLoadImg(url);
    const sx=im.naturalWidth/ow,sc=st=>({...st,r:st.r*sx,p:st.p.map(([a,b])=>[a*sx,b*sx])});INP.w=im.naturalWidth;INP.h=im.naturalHeight;
    INP.strokes=INP.strokes.map(sc);INP.redo=INP.redo.map(sc);if(INP.lastMask)INP.lastMask=INP.lastMask.map(sc);INP.size=Math.max(2,Math.round(INP.size*sx));
    const m=document.createElement('canvas');m.width=INP.w;m.height=INP.h;INP.mask=m;inpRedrawMask();
    INP.img=im;INP.res=[{im,url,blob,dn:`×${k}`}];INP.pick=0;INP.basek=undefined;INP.up=Math.round((INP.up||1)*k*100)/100;
    toast(`×${k}로 키웠어요 · ${INP.w}×${INP.h} · 「컷으로 내보내기」로 컷 그림에, 이어서 칠하면 키운 그림 위에 인페인트`,3200)}
  catch(e){toast(e.message,4500)}finally{INP.busy=false;INP.prog='';renderConti()}}
const INP_DN=[[0.3,'낮음','모양은 그대로 · 색·선만'],[0.45,'중간','보통'],[0.6,'높음','모양까지 바꿈']];
// 이 컷의 원본 그림: ③ SD 마감(콘티 컷 그림)
// §202 직접 넣은 그림(INP.file · 컷 id별 · 이 창에서만)이 있으면 그것을 먼저 — ③이 없는 컷도 인페인트
INP.file={};const inpFileKey=i=>cutId(SCENES[SCUR].id,i);
const inpSrcOf=i=>{const u=INP.file[inpFileKey(i)];if(u)return u;const f=dImg(i,'final');return f?{rec:f,kind:'final'}:null};
const inpCuts=()=>naiCuts().filter(x=>inpSrcOf(x.i));
// 그림 직접 넣기(파일 고르기 · 끌어 놓기 · 붙여넣기) → 그 컷의 인페인트 바탕 + 결과 1(「넣은 그림」)로 · 바로 「컷으로 내보내기」·「파일로 받기」 가능
async function inpAddFile(file,i){if(!file||!/^image\//.test(file.type)){toast('그림 파일만 넣을 수 있어요');return}if(INP.busy)return;
  if(i==null||i<0)i=INP.i>=0?INP.i:(naiCuts()[0]?.i??-1);if(i<0){toast('먼저 씬에서 컷을 만들어 주세요');return}
  const url=URL.createObjectURL(file);let im;try{im=await inpLoadImg(url)}catch(e){toast(e.message);return}
  const blob=file.type==='image/png'?file:await new Promise(ok=>{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);c.toBlob(ok,'image/png')});
  INP.file[inpFileKey(i)]={rec:{src:url,orig:blob},kind:'file'};CT_CUR=i;
  Object.assign(INP,{i,src:INP.file[inpFileKey(i)],img:im,w:im.naturalWidth,h:im.naturalHeight,strokes:[],redo:[],res:[{im,url,blob,dn:'넣은 그림'}],pick:0,basek:undefined,lastMask:null,up:null,prev:null,prevAt:null,sent:null,to:null,prompt:null,neg:null,cmp:false});
  const m=document.createElement('canvas');m.width=INP.w;m.height=INP.h;INP.mask=m;INP.size=Math.max(8,Math.round(Math.min(INP.w,INP.h)/24));renderConti();
  toast(`${i+1}번 컷에 그림을 넣었어요 · ${INP.w}×${INP.h} · 칠해서 인페인트하거나 바로 「컷으로 내보내기」·「파일로 받기」`,3200)}
const inpAddBtn=(i,t)=>`<button type="button" class="tpill" data-inpadd="${i}"${INP.busy?' disabled':''} title="내 컴퓨터의 그림을 이 창에 넣어요 · 끌어 놓기 · Ctrl+V도 돼요">${t}</button>`;
const inpFileInput='<input type="file" accept="image/*" data-inpfile hidden>';
function inpLoadImg(src){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error('그림을 읽지 못했어요'));im.src=src instanceof Blob?URL.createObjectURL(src):src})}
// 컷 고르기 — 마스크·후보는 컷마다 새로
async function inpPick(i){if(INP.busy)return;const s=inpSrcOf(i);if(!s)return;CT_CUR=i;
  Object.assign(INP,{i,src:s,img:null,strokes:[],redo:[],res:[],pick:-1,lastMask:null,up:null,prev:null,prevAt:null,sent:null,to:null,prompt:null,neg:null,cmp:false});renderConti();
  try{const im=await inpLoadImg(s.rec.orig instanceof Blob?s.rec.orig:s.rec.src);if(INP.i!==i)return;INP.img=im;INP.w=im.naturalWidth;INP.h=im.naturalHeight;
    const m=document.createElement('canvas');m.width=INP.w;m.height=INP.h;INP.mask=m;INP.size=Math.max(8,Math.round(Math.min(INP.w,INP.h)/24));renderConti()}catch(e){toast(e.message)}}
function inpView(L){const C=inpCuts(),A=naiCuts();
  if(!A.length)return '<p class="empty">컷이 없어요 · 씬에서 컷을 먼저 만들어 주세요</p>';
  if(!C.length){const j=(A.find(x=>x.i===CT_CUR)||A[0]).i;return `<section class="inp" aria-label="콘티 인페인트">${inpFileInput}
    <div class="inp-drop" data-inpdrop><b>인페인트할 그림이 없어요</b><p>「그림 작업」에서 ③ SD 마감을 만들거나, 고칠 그림을 바로 넣어 주세요 · 끌어 놓기 · Ctrl+V도 돼요</p>
      <label class="inp-to"><span>넣을 컷</span><select data-inpaddto aria-label="그림을 넣을 컷">${A.map(q=>`<option value="${q.i}"${q.i===j?' selected':''}>${q.i+1}번 컷</option>`).join('')}</select></label>${inpAddBtn(j,'그림 넣기')}</div></section>`}
  if(INP.i<0||!inpSrcOf(INP.i)){const j=C.find(x=>x.i===CT_CUR)||C[0];setTimeout(()=>{if(INP.i<0||!inpSrcOf(INP.i))inpPick(j.i)});return '<p class="empty">그림을 여는 중…</p>'}
  const i=INP.i,x=naiCuts().find(q=>q.i===i),P=x?sdpOf(x):null,f=x?sdFin(x,P):null,K=x?kitOf(x.o.who||(x.o.layerCast||[])[0]?.name||''):null;
  if(INP.prompt==null&&f)INP.prompt=f.pos;if(INP.neg==null&&f)INP.neg=f.neg;
  const con=sdBase()&&SD_CONN.state==='ok',has=INP.strokes.some(s=>s.m==='b'),R=INP.res[INP.pick];
  const strip=`<div class="inp-cuts" role="listbox" aria-label="인페인트할 컷">${C.map(q=>{const s=inpSrcOf(q.i);return `<button type="button" role="option" data-inpcut="${q.i}" aria-selected="${q.i===i}"${INP.busy?' disabled':''} title="컷 ${q.i+1}${s.kind==='draft'?' · ② 초안(③ 없음)':s.kind==='file'?' · 직접 넣은 그림':''}"><img src="${s.rec.src}" alt=""><small>${q.i+1}${s.kind==='draft'?' 초안':s.kind==='file'?' 넣음':''}</small></button>`}).join('')}<button type="button" class="inp-addtile" data-inpadd="${i}"${INP.busy?' disabled':''} title="내 컴퓨터의 그림을 넣어요 · 머리 줄에서 넣을 컷을 고를 수 있어요 · 끌어 놓기 · Ctrl+V도 돼요"><b>＋</b><small>그림 넣기</small></button></div>`;
  const quick=[['cut','컷 프롬프트',f?.pos],...(K?.inpaint?[['eye','눈',K.inpaint.eye],['mouth','입',K.inpaint.mouth],['neck','목 이음새',K.inpaint.neck]]:[])].filter(q=>q[2]);
  const dnb=INP_DN.map(([v,t,ti])=>`<button type="button" role="radio" data-inpdn="${v}" aria-checked="${Math.abs(INP.dn-v)<.001}" title="${ti}">${t} <small>${v}</small></button>`).join('');
  const res=INP.res.length?`<div class="inp-res"><b>결과 ${INP.res.length}개</b><div class="inp-resl">${INP.res.map((r,k)=>`<button type="button" data-inpres="${k}" aria-pressed="${k===INP.pick}" title="결과 ${k+1} · 디노이즈 ${r.dn}"><img src="${r.url}" alt="결과 ${k+1}"></button>`).join('')}<button type="button" data-inpres="-1" aria-pressed="${INP.pick<0}" title="원본">원본</button></div></div>`:'';
  const add=`<span class="inp-add"><select data-inpaddto aria-label="그림을 넣을 컷"${INP.busy?' disabled':''}>${A.map(q=>`<option value="${q.i}"${q.i===i?' selected':''}>${q.i+1}번 컷${inpSrcOf(q.i)?'':' (그림 없음)'}</option>`).join('')}</select>${inpAddBtn(i,'그림 넣기')}</span>`;
  return `<section class="inp" aria-label="콘티 인페인트" data-inpdrop>${inpFileInput}
    <div class="inp-head"><div><h3>콘티 인페인트</h3><p>고칠 곳을 붓으로 칠하면 그 부분만 다시 그려요 · 크기는 원본 그대로 <b>${INP.w||'…'}×${INP.h||'…'}</b> · 결과는 이 컷의 콘티 그림(③)으로 들어가요</p></div>${con?'':`<p class="inp-warn">SD WebUI가 연결돼 있지 않아요 · 「그림 작업」 탭 맨 위 SD 공통 세팅에서 「연결 확인」</p>`}${add}</div>
    ${strip}
    <div class="inp-body">
      <div class="inp-canvasw"><div class="inp-tools" role="toolbar" aria-label="마스크 도구">${inpAddBtn(i,'＋ 그림 넣기')}
          <span class="inp-seg" role="radiogroup" aria-label="붓"><button type="button" role="radio" data-inptool="brush" aria-checked="${INP.tool==='brush'}" title="칠하기 (B)">붓</button><button type="button" role="radio" data-inptool="erase" aria-checked="${INP.tool==='erase'}" title="지우기 (E)">지우개</button></span>
          <label class="inp-size"><span>크기</span><input type="range" min="2" max="${Math.max(60,Math.round(Math.min(INP.w,INP.h)/4)||300)}" value="${INP.size}" data-inpsize aria-label="붓 크기(원본 픽셀)"><b>${INP.size}</b></label>
          <button type="button" class="tpill" data-inpundo${INP.strokes.length?'':' disabled'} title="되돌리기 (Ctrl+Z)">되돌리기</button><button type="button" class="tpill" data-inpredo${INP.redo.length?'':' disabled'} title="다시 (Ctrl+Shift+Z)">다시</button><button type="button" class="tpill" data-inpclear${INP.strokes.length?'':' disabled'}>마스크 지우기</button>${INP.lastMask&&INP.lastMask.length?`<button type="button" class="tpill" data-inprestore title="방금 인페인트한 마스크를 다시 칠해요">마스크 되살리기</button>`:''}
          <label class="inp-chk"><input type="checkbox" data-inpshow${INP.show?' checked':''}> 마스크 보기</label>
          ${INP.res.length?`<button type="button" class="tpill" data-inpcmp aria-pressed="${INP.cmp}" title="누르고 있는 동안 원본">원본과 비교</button>`:''}</div>
        <div class="inp-stage" data-inpstage style="aspect-ratio:${INP.w||3}/${INP.h||4};width:min(100%,calc(78vh*${INP.w||3}/${INP.h||4}))">${INP.img?'':'<i class="dw-spin" aria-hidden="true"></i>'}</div>
        <p class="inp-hint">칠한 곳(빨강)만 다시 그려요 · 조금 넉넉히 칠하면 이음새가 자연스러워요 · B 붓 · E 지우개 · [ ] 크기</p></div>
      <div class="inp-side">
        <div class="inp-sec"><header><b>프롬프트</b><span class="inp-quick">${quick.map(([k,t])=>`<button type="button" class="link" data-inpq="${k}">${t}</button>`).join(' · ')}</span></header>
          ${koBox(' data-koinp','예: 감은 눈, 미소, 손가락')}<textarea data-inpf="prompt" rows="7" spellcheck="false" aria-label="인페인트 포지티브" placeholder="한글로 적어도 칸을 벗어나면 태그로 바꿔요">${esc(INP.prompt||'')}</textarea>
          <details><summary>네거티브</summary><textarea data-inpf="neg" rows="5" spellcheck="false" aria-label="인페인트 네거티브">${esc(INP.neg||'')}</textarea></details></div>
        <div class="inp-sec"><header><b>디노이즈</b><small>${INP.dn}</small></header><div class="inp-seg inp-dn" role="radiogroup" aria-label="디노이즈">${dnb}</div>
          <input type="range" min="0.1" max="0.9" step="0.05" value="${INP.dn}" data-inprng="dn" aria-label="디노이즈">
          <div class="inp-two"><label><small>마스크 흐림</small><input type="number" min="0" max="64" value="${INP.blur}" data-inpnum="blur"></label><label><small>둘레 여유(px)</small><input type="number" min="0" max="256" value="${INP.pad}" data-inpnum="pad"></label></div></div>
        <div class="inp-sec inp-ad"><header><b>ADetailer</b><small>${INP.ad.face||INP.ad.hand?`켬 · ${INP.ad.dn}`:'끔'}</small></header>
          <div class="inp-adc"><label class="inp-chk" title="${esc(SDCOM.adModel||'')} · 컷 얼굴 프롬프트로"><input type="checkbox" data-inpad="face"${INP.ad.face?' checked':''}${SDCOM.adModel?'':' disabled'}> 1st 얼굴 <small>${esc(SDCOM.adModel||'모델 없음')}</small></label><label class="inp-chk" title="${esc(SDCOM.adModel2||'')} · 손 프롬프트로"><input type="checkbox" data-inpad="hand"${INP.ad.hand?' checked':''}${SDCOM.adModel2?'':' disabled'}> 2nd 손 <small>${esc(SDCOM.adModel2||'모델 없음')}</small></label></div>
          <label class="inp-adn"><small>세기</small><input type="range" min="0.1" max="0.7" step="0.05" value="${INP.ad.dn}" data-inpadn aria-label="ADetailer 디노이즈"${INP.ad.face||INP.ad.hand?'':' disabled'}><b>${INP.ad.dn}</b></label>
          <p class="inp-note">인페인트한 뒤 얼굴·손을 한 번 더 다듬어요 · 칠한 곳 안의 얼굴·손만 바뀌어요(밖은 원본 그대로)</p></div>
        <div class="inp-sec inp-up"><header><b>업스케일</b><small>${esc(SDCOM.hrUp||'')}${INP.up&&INP.up>1?` · 지금 ×${INP.up}`:''}</small></header>
          <div class="inp-seg" role="group" aria-label="업스케일 배율">${INP_UP.map(k=>{const ok=con&&INP.img&&!INP.busy&&INP.w*k<=INP_UP_MAX&&INP.h*k<=INP_UP_MAX;return `<button type="button" data-inpup="${k}"${ok?'':' disabled'} title="${INP.w&&ok?`${Math.round(INP.w*k)}×${Math.round(INP.h*k)}로`:!con?'SD WebUI 연결 확인이 필요해요':`가로·세로 ${INP_UP_MAX}px까지`}">×${k}</button>`}).join('')}</div>
          <p class="inp-note">${R?'고른 결과':'원본'}을 다시 그리지 않고 키워요(WebUI 업스케일러) · 키운 그림 위에 이어서 칠하고 인페인트할 수 있어요 · 「컷으로 내보내기」는 키운 크기 그대로</p></div>
        <div class="inp-go">${INP.busy?`<button type="button" class="tpill busy" disabled><i class="spin" aria-hidden="true"></i>${esc(INP.prog||'보내는 중')}</button><button type="button" class="link" data-inpstop>멈추기</button>`:`<button type="button" class="tpill done" data-inpgo${con&&has&&INP.img?'':' disabled'} title="${!con?'SD WebUI 연결 확인이 필요해요':!has?'먼저 고칠 곳을 칠해 주세요':'마스크 부분만 다시 그려요'}">인페인트${INP.res.length?' 한 번 더':''}</button>`}</div>
        ${res}
        ${INP.res.length?`<div class="inp-apply"><b>내보내기</b><div class="inp-exp"><button type="button" class="tpill dw-go" data-inpapply${INP.pick<0||INP.busy?' disabled':''} title="고른 결과를 컷 그림(③ SD 마감 · 편집 화면이 쓰는 그림)으로 · 원본 크기 그대로">컷으로 내보내기 <small>${INP.w}×${INP.h}</small></button><label class="inp-to"><span>→</span><select data-inpto aria-label="내보낼 컷">${naiCuts().map(q=>`<option value="${q.i}"${q.i===(INP.to??i)?' selected':''}>${q.i+1}번 컷${q.i===i?' (이 컷)':dImg(q.i,'final')?' · 그림 바꿈':' · 빈 칸'}</option>`).join('')}</select></label></div><div class="inp-exp2"><button type="button" class="link" data-inpdl${INP.pick<0?' disabled':''} title="고른 결과를 PNG 파일로(원본 크기)">파일로 받기</button>${R?`<button type="button" class="link" data-inpbase title="이 결과 위에 이어서 칠하고 다시 인페인트">이 결과로 이어서</button>`:''}</div></div>`:''}
        ${INP.sent!=null?`<p class="inp-undo">${INP.sent+1}번 컷으로 내보냈어요 <button type="button" class="link" data-inpshow-cut="${INP.sent}">그림 작업에서 보기</button>${INP.prev?` · <button type="button" class="link" data-inprevert>내보내기 전으로 되돌리기</button>`:''}</p>`:''}
      </div></div></section>`}
// 캔버스는 다시 그려도 유지(INP.view) — renderConti 뒤에 자리만 옮겨 붙임
function inpMount(){const st=document.querySelector('#conti [data-inpstage]');if(!st||!INP.img)return;
  let v=INP.view;if(!v){v=document.createElement('canvas');v.className='inp-view';INP.view=v;inpBindDraw(v)}
  v.width=INP.w;v.height=INP.h;st.innerHTML='';st.appendChild(v);const cur=document.createElement('div');cur.className='inp-cursor';cur.hidden=true;st.appendChild(cur);INP.cur=cur;inpPaint()}
// 화면: (비교 중이면 원본) 결과 또는 원본 + 빨간 마스크
function inpPaint(){const v=INP.view;if(!v||!INP.img)return;const g=v.getContext('2d'),R=!INP.cmp&&INP.res[INP.pick];g.clearRect(0,0,v.width,v.height);
  g.drawImage(R?R.im:INP.img,0,0,INP.w,INP.h);if(INP.show&&INP.mask){g.globalAlpha=.45;g.drawImage(INP.mask,0,0);g.globalAlpha=1}}
function inpRedrawMask(){const m=INP.mask;if(!m)return;const g=m.getContext('2d');g.clearRect(0,0,m.width,m.height);for(const s of INP.strokes)inpStroke(g,s,0)}
function inpStroke(g,s,from){g.save();g.globalCompositeOperation=s.m==='e'?'destination-out':'source-over';g.strokeStyle=g.fillStyle='#ff3b30';g.lineWidth=s.r;g.lineCap=g.lineJoin='round';
  const p=s.p;if(p.length===1||from>=p.length-1&&p.length<2){g.beginPath();g.arc(p[0][0],p[0][1],s.r/2,0,7);g.fill()}else{g.beginPath();const a=Math.max(0,from-1);g.moveTo(p[a][0],p[a][1]);for(let k=a+1;k<p.length;k++)g.lineTo(p[k][0],p[k][1]);g.stroke()}g.restore()}
function inpBindDraw(v){let cur=null;const pt=e=>{const b=v.getBoundingClientRect();return[(e.clientX-b.left)*INP.w/b.width,(e.clientY-b.top)*INP.h/b.height]};
  const cursor=e=>{const c=INP.cur;if(!c)return;const b=v.getBoundingClientRect(),d=INP.size*b.width/INP.w;c.hidden=false;c.style.width=c.style.height=d+'px';c.style.left=(e.clientX-b.left-d/2)+'px';c.style.top=(e.clientY-b.top-d/2)+'px';c.classList.toggle('e',INP.tool==='erase')};
  v.addEventListener('pointerdown',e=>{if(INP.busy||e.button>0)return;e.preventDefault();v.setPointerCapture(e.pointerId);if(INP.pick>=0&&INP.res[INP.pick]){/* 결과를 보며 칠해도 마스크는 같은 자리 */}
    cur={m:INP.tool==='erase'?'e':'b',r:INP.size,p:[pt(e)]};INP.strokes.push(cur);INP.redo=[];inpStroke(INP.mask.getContext('2d'),cur,0);inpPaint()});
  v.addEventListener('pointermove',e=>{cursor(e);if(!cur)return;cur.p.push(pt(e));inpStroke(INP.mask.getContext('2d'),cur,cur.p.length-1);inpPaint()});
  const end=()=>{if(!cur)return;cur=null;inpToolsSync()};v.addEventListener('pointerup',end);v.addEventListener('pointercancel',end);v.addEventListener('pointerleave',()=>{if(INP.cur)INP.cur.hidden=true})}
// 버튼 상태만 고침(캔버스·글 칸은 그대로)
function inpToolsSync(){const q=s=>document.querySelector('#conti '+s),has=INP.strokes.some(s=>s.m==='b'),con=sdBase()&&SD_CONN.state==='ok';
  const u=q('[data-inpundo]');if(u)u.disabled=!INP.strokes.length;const r=q('[data-inpredo]');if(r)r.disabled=!INP.redo.length;const c=q('[data-inpclear]');if(c)c.disabled=!INP.strokes.length;const g=q('[data-inpgo]');if(g)g.disabled=!(con&&has&&INP.img)}
// WebUI로 보낼 흑백 마스크(칠한 곳 흰색)와 칠한 범위
function inpMaskBW(){const m=INP.mask,c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);
  const t=document.createElement('canvas');t.width=m.width;t.height=m.height;const h=t.getContext('2d');h.drawImage(m,0,0);h.globalCompositeOperation='source-in';h.fillStyle='#fff';h.fillRect(0,0,t.width,t.height);g.drawImage(t,0,0);
  const d=m.getContext('2d').getImageData(0,0,m.width,m.height).data;let x0=m.width,y0=m.height,x1=-1,y1=-1;for(let y=0;y<m.height;y+=2)for(let x=0;x<m.width;x+=2)if(d[(y*m.width+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  return{c,box:x1<0?null:[x0,y0,x1,y1]}}
// 마스크 둘레(여유 포함)의 비율로 약 1MP — SDXL이 깨지지 않는 크기로 그 부분만 그림
function inpRes(box){const pw=Math.max(64,box[2]-box[0]+INP.pad*2),ph=Math.max(64,box[3]-box[1]+INP.pad*2),k=Math.sqrt(1024*1024/(pw*ph)),r=v=>Math.max(256,Math.min(1536,Math.round(v*k/8)*8));return[r(pw),r(ph)]}
async function inpGo(){if(INP.busy||!INP.img)return;const{c,box}=inpMaskBW();if(!box){toast('먼저 고칠 곳을 칠해 주세요');return}
  const x=naiCuts().find(q=>q.i===INP.i),C=x?sdComOf(x):SDCOM,[w,h]=inpRes(box),tid=`task(rough-inp-${Date.now().toString(36)})`;
  const base=INP.res[INP.basek]?.im||INP.img,cv=document.createElement('canvas');cv.width=INP.w;cv.height=INP.h;cv.getContext('2d').drawImage(base,0,0,INP.w,INP.h);
  const pl={prompt:INP.prompt||'',negative_prompt:INP.neg||'',steps:+C.steps,sampler_name:C.sampler,scheduler:C.sched,cfg_scale:+C.cfg,seed:-1,batch_size:1,n_iter:1,width:w,height:h,
    init_images:[cv.toDataURL('image/png').split(',')[1]],mask:c.toDataURL('image/png').split(',')[1],denoising_strength:+INP.dn,mask_blur:+INP.blur,inpainting_fill:1,inpaint_full_res:true,inpaint_full_res_padding:+INP.pad,
    inpainting_mask_invert:0,resize_mode:0,send_images:true,save_images:false,force_task_id:tid,alwayson_scripts:{}};
  {const ad=inpAdArgs(x);if(ad)pl.alwayson_scripts.ADetailer=ad}  // §198
  INP.busy=true;INP.tid=tid;INP.prog='보내는 중';INP.t0=Date.now();renderConti();const poll=setInterval(inpPoll,1000);
  try{const r=await sdApi('/sdapi/v1/img2img',pl);const b=(r.images||[])[0];if(!b)throw new Error('WebUI가 그림을 돌려주지 않았어요');
    const im=await inpLoadImg('data:image/png;base64,'+b),out=await inpCompose(base,im);INP.res.push({...out,dn:INP.dn});INP.pick=INP.res.length-1;INP.lastMask=INP.strokes.slice();INP.strokes=[];INP.redo=[];inpRedrawMask();toast(`인페인트 결과 ${INP.res.length} · ${INP.w}×${INP.h} 그대로 · 칠한 곳만 바뀌었어요 · 마스크는 풀었어요(「마스크 되살리기」로 다시)`,3200)}  // §196 끝나면 마스크 풀기(결과는 이미 합성됨)
  catch(e){toast(INP.stop?'인페인트를 멈췄어요':e.message,4500)}finally{clearInterval(poll);INP.busy=false;INP.stop=false;INP.prog='';renderConti()}}
// 받은 그림을 원본 크기로 맞추고 마스크 밖은 바탕(원본) 픽셀 그대로 — 가장자리만 마스크 흐림만큼 섞음
async function inpCompose(base,im){const W=INP.w,H=INP.h,o=document.createElement('canvas');o.width=W;o.height=H;const g=o.getContext('2d');g.drawImage(base,0,0,W,H);
  const t=document.createElement('canvas');t.width=W;t.height=H;const h=t.getContext('2d');h.drawImage(im,0,0,W,H);h.globalCompositeOperation='destination-in';h.filter=INP.blur?`blur(${INP.blur/2}px)`:'none';h.drawImage(INP.mask,0,0);
  g.drawImage(t,0,0);const blob=await new Promise(ok=>o.toBlob(ok,'image/png')),url=URL.createObjectURL(blob),out=await inpLoadImg(url);return{im:out,url,blob}}
async function inpPoll(){if(!INP.busy)return;let t='';try{const g=await sdApi('/internal/progress',{id_task:INP.tid,id_live_preview:-1,live_preview:false});t=g.completed?'마무리 중':g.active?`그리는 중 ${Math.round(Math.min(.99,+g.progress||0)*100)}%`:g.queued?'대기 중 · 앞 작업 기다림':'보내는 중'}catch(_){t='그리는 중'}
  const s=Math.round((Date.now()-INP.t0)/1000);INP.prog=`${t} · ${s}초`;const b=document.querySelector('#conti .inp-go .tpill.busy');if(b)b.innerHTML=`<i class="spin" aria-hidden="true"></i>${esc(INP.prog)}`}
async function inpStop(){if(!INP.busy)return;INP.stop=true;try{const g=await sdApi('/internal/progress',{id_task:INP.tid,id_live_preview:-1,live_preview:false});if(g.active)await sdApi('/sdapi/v1/interrupt',{})}catch(_){}}
// 콘티(③ 컷 그림)에 넣기 — 원본 크기 PNG를 record.orig로, 화면 그림은 줄여서 · 넣기 전 그림은 기억해서 되돌리기
async function inpApply(){const R=INP.res[INP.pick];if(!R)return;const i=INP.to??INP.i,old=dImg(i,'final');if(i!==INP.i&&old&&!confirm(`${i+1}번 컷 그림을 이 결과로 바꿀까요? (내보내기 전 그림은 「되돌리기」로 돌릴 수 있어요)`))return;
  INP.prev=old?{...old}:{none:true};const f=new File([R.blob],`cut-${i+1}-inpaint.png`,{type:'image/png'});const up=INP.up?Math.round((INP.src?.rec?.up||1)*INP.up*100)/100:old?.up;f.naiOrig={w:INP.w,h:INP.h,...(up?{up}:{})};
  await attachCut(f,i);delete INP.file[inpFileKey(i)];if(typeof rerenderCuts==='function')rerenderCuts();toast(`${i+1}번 컷으로 내보냈어요 · ${INP.w}×${INP.h} · 그림 작업 ③ · 편집 화면에서 써요`,3000);INP.sent=i;INP.prevAt=i;if(i!==INP.i){INP.to=null;renderConti();return}
  const s=inpSrcOf(i);INP.src=s;INP.img=R.im;INP.res=[];INP.pick=-1;INP.basek=undefined;INP.strokes=[];INP.redo=[];inpRedrawMask();renderConti()}
async function inpRevert(){const p=INP.prev,i=INP.prevAt??INP.i;if(!p)return;if(!confirm(`${i+1}번 컷 그림을 내보내기 전으로 되돌릴까요?`))return;
  const id=cutId(SCENES[SCUR].id,i);if(p.none){delete IMG.cut[id];idb.del(id)}else{IMG.cut[id]=p;await idb.put(p)}INP.prev=null;INP.sent=null;if(typeof rerenderCuts==='function')rerenderCuts();if(i!==INP.i){renderConti();toast('되돌렸어요');return}const j=i;INP.i=-1;await inpPick(j);toast('되돌렸어요')}
document.addEventListener('click',e=>{const t=e.target;if(!t.closest||!t.closest('#conti .inp'))return;
  const c=t.closest('[data-inpcut]');if(c){inpPick(+c.dataset.inpcut);return}
  const ad=t.closest('[data-inpadd]');if(ad){const sel=document.querySelector('#conti [data-inpaddto]'),fi=document.querySelector('#conti [data-inpfile]');INP.addTo=sel?+sel.value:+ad.dataset.inpadd;if(fi){fi.value='';fi.click()}return}
  const ub=t.closest('[data-inpup]');if(ub){inpUpscale(+ub.dataset.inpup);return}
  const tl=t.closest('[data-inptool]');if(tl){INP.tool=tl.dataset.inptool;document.querySelectorAll('#conti [data-inptool]').forEach(b=>b.setAttribute('aria-checked',b===tl));return}
  if(t.closest('[data-inpundo]')){const s=INP.strokes.pop();if(s)INP.redo.push(s);inpRedrawMask();inpPaint();inpToolsSync();return}
  if(t.closest('[data-inpredo]')){const s=INP.redo.pop();if(s)INP.strokes.push(s);inpRedrawMask();inpPaint();inpToolsSync();return}
  if(t.closest('[data-inprestore]')){INP.strokes=[...INP.strokes,...(INP.lastMask||[])];INP.redo=[];inpRedrawMask();inpPaint();inpToolsSync();return}
  if(t.closest('[data-inpclear]')){INP.redo=INP.strokes.slice();INP.strokes=[];inpRedrawMask();inpPaint();inpToolsSync();return}
  const q=t.closest('[data-inpq]');if(q){const x=naiCuts().find(z=>z.i===INP.i),K=x&&kitOf(x.o.who||(x.o.layerCast||[])[0]?.name||''),k=q.dataset.inpq;INP.prompt=k==='cut'?sdFin(x,sdpOf(x)).pos:K?.inpaint?.[k]||'';renderConti();return}
  const d=t.closest('[data-inpdn]');if(d){INP.dn=+d.dataset.inpdn;renderConti();return}
  if(t.closest('[data-inpgo]')){inpGo();return}if(t.closest('[data-inpstop]')){inpStop();return}
  const r=t.closest('[data-inpres]');if(r){INP.pick=+r.dataset.inpres;renderConti();return}
  if(t.closest('[data-inpapply]')){inpApply();return}
  if(t.closest('[data-inpdl]')){const R=INP.res[INP.pick];if(!R)return;const a=document.createElement('a'),u=URL.createObjectURL(R.blob);a.href=u;a.download=`컷${INP.i+1}-인페인트-${INP.w}x${INP.h}.png`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return}
  const sc=t.closest('[data-inpshow-cut]');if(sc){CT_CUR=+sc.dataset.inpshowCut;CT_TAB='draw';try{localStorage.setItem('rough-ct-tab','draw')}catch(_){}renderConti();document.querySelector(`#conti .dcard[data-ct="${CT_CUR}"]`)?.scrollIntoView({block:'start'});return}if(t.closest('[data-inprevert]')){inpRevert();return}
  if(t.closest('[data-inpbase]')){INP.basek=INP.pick;INP.img=INP.res[INP.pick].im;INP.res=[];INP.pick=-1;INP.strokes=[];INP.redo=[];inpRedrawMask();renderConti();toast('이 결과 위에 이어서 칠해요 · 「콘티에 넣기」 전까지 콘티 그림은 그대로');return}});
document.addEventListener('pointerdown',e=>{const b=e.target.closest?.('#conti [data-inpcmp]');if(!b)return;INP.cmp=true;inpPaint();const up=()=>{INP.cmp=false;inpPaint();removeEventListener('pointerup',up)};addEventListener('pointerup',up)});
document.addEventListener('input',e=>{const t=e.target;if(!t.closest||!t.closest('#conti .inp'))return;
  if(t.matches('[data-inpf]')){INP[t.dataset.inpf]=t.value;return}
  if(t.matches('[data-inpsize]')){INP.size=+t.value;const b=t.parentNode.querySelector('b');if(b)b.textContent=t.value;return}
  if(t.matches('[data-inprng]')){INP.dn=Math.round(+t.value*100)/100;const s=t.closest('.inp-sec');s.querySelector('header small').textContent=INP.dn;s.querySelectorAll('[data-inpdn]').forEach(b=>b.setAttribute('aria-checked',Math.abs(+b.dataset.inpdn-INP.dn)<.001));return}
  if(t.matches('[data-inpnum]')){INP[t.dataset.inpnum]=Math.max(0,+t.value||0);return}
  if(t.matches('[data-inpshow]')){INP.show=t.checked;inpPaint()}});
document.addEventListener('change',e=>{const t=e.target;if(!t.closest||!t.closest('#conti .inp'))return;
  if(t.matches('[data-inpfile]')){const f=t.files?.[0];if(f)inpAddFile(f,INP.addTo);return}  // §202
  if(t.matches('[data-inpaddto]')){INP.addTo=+t.value;return}
  if(t.matches('[data-inpto]')){INP.to=+t.value===INP.i?null:+t.value;return}
  if(t.matches('[data-inpad]')){INP.ad[t.dataset.inpad]=t.checked;inpAdSave();renderConti();return}
  if(t.matches('[data-inpadn]')){INP.ad.dn=Math.round(+t.value*100)/100;inpAdSave();renderConti();return}
  if(t.matches('[data-inpf]')&&koHas(t.value)){const f=t.dataset.inpf;koField(t.value).then(r=>{INP[f]=r.text;t.value=r.text;toast(koNote(r),3200)})}});  // §193 한글로 적으면 칸을 벗어날 때 태그로
// §202 그림 끌어 놓기 · 붙여넣기(인페인트 탭에서)
document.addEventListener('dragover',e=>{const z=e.target.closest?.('#conti [data-inpdrop]');if(!z||![...(e.dataTransfer?.types||[])].includes('Files'))return;e.preventDefault();z.classList.add('drag')});
document.addEventListener('dragleave',e=>{const z=e.target.closest?.('#conti [data-inpdrop]');if(z&&!z.contains(e.relatedTarget))z.classList.remove('drag')});
document.addEventListener('drop',e=>{const z=e.target.closest?.('#conti [data-inpdrop]');if(!z)return;const f=[...(e.dataTransfer?.files||[])].find(x=>/^image\//.test(x.type));z.classList.remove('drag');if(!f)return;e.preventDefault();const sel=document.querySelector('#conti [data-inpaddto]');inpAddFile(f,sel?+sel.value:INP.i)});
document.addEventListener('paste',e=>{if(typeof CT_TAB==='undefined'||CT_TAB!=='inpaint'||!document.querySelector('#conti .inp')||e.target.closest?.('input,textarea,[contenteditable]'))return;
  const f=[...(e.clipboardData?.items||[])].find(x=>x.kind==='file'&&/^image\//.test(x.type))?.getAsFile();if(!f)return;e.preventDefault();const sel=document.querySelector('#conti [data-inpaddto]');inpAddFile(f,sel?+sel.value:INP.i)});
// 단축키: B 붓 · E 지우개 · [ ] 크기 · Ctrl+Z 되돌리기
document.addEventListener('keydown',e=>{if(typeof CT_TAB==='undefined'||CT_TAB!=='inpaint'||!document.querySelector('#conti .inp')||e.target.closest?.('input,textarea,select,[contenteditable],dialog'))return;const k=e.key;
  if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='z'){e.preventDefault();e.stopPropagation();document.querySelector(e.shiftKey?'#conti [data-inpredo]':'#conti [data-inpundo]')?.click();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(k==='b'||k==='e'){document.querySelector(`#conti [data-inptool="${k==='b'?'brush':'erase'}"]`)?.click();e.stopPropagation()}
  else if(k==='['||k===']'){INP.size=Math.max(2,Math.round(INP.size*(k===']'?1.2:1/1.2)));const r=document.querySelector('#conti [data-inpsize]');if(r){r.value=INP.size;r.parentNode.querySelector('b').textContent=INP.size}e.stopPropagation()}},true);

// ---------- §200 편집 컷 업스케일 — 지금 보이는 컷(프레임 크기 · 그림 맞추기 · 확대·이동)대로 잘라서 WebUI로 한 번 키움 ----------
// 잘린 그림이 그 컷 그림(원본)이 되고 확대는 1배로 → 화면은 그대로, 픽셀만 커짐. ADetailer를 켜면 키운 그림에 얼굴(1st)·손(2nd)을 한 번 더(img2img는 건너뜀)
// 사선 프레임은 칸을 감싸는 네모로 자름(모양은 프레임이 그대로 잘라 보여 줌) · 레이어 모드는 아직 안 됨 · 키우기 전 그림은 「되돌리기」로
const CUTUP_PREV=new Map();var CUTUP_OPT={k:2,ad:false};try{Object.assign(CUTUP_OPT,JSON.parse(localStorage.getItem('rough-cutup')||'{}'))}catch(_){}
const cutUpOptSave=()=>{try{localStorage.setItem('rough-cutup',JSON.stringify(CUTUP_OPT))}catch(_){}const k=$('#wcutupk'),a=$('#wcutupad');if(k)k.value=String(CUTUP_OPT.k);if(a)a.checked=!!CUTUP_OPT.ad};
// 편집 도구 막대(컷을 고르면 나오는 줄)에 넣을 칸 — 그림이 있는 컷만
function cutUpCtx(){const g=selGroup(),c=g&&cutUpRec(g);if(!c?.rec||layerOn())return '';return `<span class="cb-up"><select data-ctx="cutupk" aria-label="업스케일 배율">${[1.5,2,4].map(k=>`<option value="${k}"${+CUTUP_OPT.k===k?' selected':''}>×${k}</option>`).join('')}</select><label class="cb" title="키운 뒤 얼굴(1st)·손(2nd)을 ADetailer로 한 번 더"><input type="checkbox" data-ctx="cutupad"${CUTUP_OPT.ad?' checked':''}> ADetailer</label><button class="cb" data-ctx="cutup" title="지금 보이는 컷 모양대로 잘라서 WebUI 업스케일러로 키워요">잘라서 업스케일</button>${CUTUP_PREV.has(c.id)?'<button class="cb" data-ctx="cutupundo">업스케일 되돌리기</button>':''}</span>`}
function cutUpRec(group){const [si]=pageKey(group).split(':').map(Number),i=+group.dataset.p,sc=SCENES[si];if(!sc)return null;const id=cutId(sc.id,i);return{si,i,id,rec:IMG.cut[id]}}
// 보이는 영역 → 원본 픽셀 네모 {sx,sy,sw,sh,OW,OH}
function cutUpBox(group,rec,OW,OH){const f=JSON.parse(group.dataset.frame),bx=f.x,y=f.y,bw=f.w,h=f.h,z=zoomOf(group),s=z.s>1?z.s:1,dx=s>1?z.dx||0:0,dy=s>1?z.dy||0:0;
  const W=rec.w||OW,H=rec.h||OH;let ix,iy,iw,ih;const fh=bw*H/W;if(fh>=h){ix=bx;iw=bw;ih=fh;iy=y-(fh-h)*.25}else{ih=h;iw=h*W/H;ix=bx-(iw-bw)/2;iy=y}  // fitImage와 같음
  const cx=bx+bw/2,cy=y+h/2,ux=X=>cx+(X-cx-dx)/s,uy=Y=>cy+(Y-cy-dy)/s;  // zoomTf 거꾸로
  const X0=ux(bx),X1=ux(bx+bw),Y0=uy(y),Y1=uy(y+h);return{sx:(X0-ix)/iw*OW,sy:(Y0-iy)/ih*OH,sw:(X1-X0)/iw*OW,sh:(Y1-Y0)/ih*OH,fw:bw,fh:h}}
async function cutUpCrop(group){const c=cutUpRec(group);if(!c||!c.rec)throw new Error('이 컷에는 넣은 그림이 없어요');const im=await inpLoadImg(c.rec.orig instanceof Blob?c.rec.orig:c.rec.src),OW=im.naturalWidth,OH=im.naturalHeight,b=cutUpBox(group,c.rec,OW,OH);
  const cw=Math.max(8,Math.round(b.sw)),ch=Math.max(8,Math.round(b.sh)),cv=document.createElement('canvas');cv.width=cw;cv.height=ch;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cw,ch);g.drawImage(im,b.sx,b.sy,b.sw,b.sh,0,0,cw,ch);return{...c,cv,box:b,OW,OH}}
// ADetailer만(img2img 건너뜀): 키운 그림 그대로 얼굴·손만 다시
async function cutUpAd(b64,W,H,si,i){const C=SDCOM,sl=[];let f=null;if(si===SCUR){const x=naiCuts().find(q=>q.i===i);try{f=x?sdFin(x,sdpOf(x)):null}catch(_){}}
  if(C.adModel)sl.push({ad_model:C.adModel,ad_prompt:f?.adPos||['face',C.adTail].filter(Boolean).join(', '),ad_negative_prompt:f?.adNeg||C.adNeg||'',ad_confidence:+C.adConf,ad_mask_k_largest:0,ad_denoising_strength:0.35,...sdAdBox()});
  if(C.adModel2){const hp=sdAdHand(f?.pos);sl.push({ad_model:C.adModel2,ad_prompt:hp.pos,ad_negative_prompt:hp.neg,ad_confidence:+C.adConf2,ad_denoising_strength:+C.adDn2,...sdAdBox()})}
  if(!sl.length)return b64;const r8=v=>Math.max(64,Math.round(v/8)*8);
  const r=await sdApi('/sdapi/v1/img2img',{init_images:[b64],prompt:f?.pos||'',negative_prompt:f?.neg||'',steps:+C.steps,sampler_name:C.sampler,scheduler:C.sched,cfg_scale:+C.cfg,seed:-1,width:r8(W),height:r8(H),denoising_strength:0,resize_mode:0,send_images:true,save_images:false,alwayson_scripts:{ADetailer:{args:[true,true,...sl]}}});
  const o=(r.images||[])[0];if(!o)throw new Error('ADetailer가 그림을 돌려주지 않았어요');return o}
async function cutUpGo(){const group=selGroup(),st=$('#wcutupst'),go=$('#wcutupgo');if(!group)return;if(layerOn()){toast('레이어 모드에서는 아직 안 돼요 · 레이어를 끄고 해 주세요');return}
  if(!(sdBase()&&SD_CONN.state==='ok')){toast('먼저 SD WebUI 「연결 확인」을 해 주세요(콘티 → 그림 작업 맨 위)');return}
  const k=+CUTUP_OPT.k||2,ad=!!CUTUP_OPT.ad,key=pageKey(group);if(go)go.disabled=true;$('.ctxbar [data-ctx=cutup]')?.setAttribute('disabled','');
  const say=t=>{if(st)st.textContent=t;window.RoughWS?.flash?.(t)};
  try{say('컷 모양대로 자르는 중');const c=await cutUpCrop(group),W=Math.round(c.cv.width*k),H=Math.round(c.cv.height*k);if(W>8192||H>8192)throw new Error(`너무 커요(${W}×${H}) · 배율을 낮춰 주세요`);
    say(`×${k}로 키우는 중`);let b64=await sdExtras(c.cv.toDataURL('image/png').split(',')[1],{resize_mode:0,upscaling_resize:k});
    if(ad){say('ADetailer로 얼굴·손 다듬는 중');b64=await cutUpAd(b64,W,H,c.si,c.i)}
    const im=await inpLoadImg('data:image/png;base64,'+b64),o=document.createElement('canvas');o.width=W;o.height=H;o.getContext('2d').drawImage(im,0,0,W,H);  // ADetailer가 8배수로 바꾼 크기도 정확히 맞춤
    const blob=await new Promise(ok=>o.toBlob(ok,'image/png')),file=new File([blob],`cut-${c.i+1}-up${k}.png`,{type:'image/png'}),sm=await shrink(file,1380),set=pageSettings(true,key);
    CUTUP_PREV.set(c.id,{rec:{...c.rec},img:set.img?{...set.img}:undefined,key});
    Object.assign(c.rec,{src:sm.src,w:sm.w,h:sm.h,orig:file,ow:W,oh:H,up:Math.round((c.rec.up||1)*k*100)/100,cutup:1});await idb.put(c.rec);
    if(RoughGrammar.fromText(pagePanel(key))?.img)set.img={s:1,dx:0,dy:0};else delete set.img;saveScenes();renderWebtoon();
    if(st)st.textContent=`${W}×${H} · 원본 받기로 받아요`;toast(`컷을 보이는 모양대로 잘라 ×${k}로 키웠어요${ad?' · ADetailer 적용':''} · ${W}×${H}`,3200)}
  catch(e){if(st)st.textContent='';toast(e.message,4500)}finally{if(go)go.disabled=false;cutUpSync();window.RoughWS?.renderCtx?.()}}
async function cutUpUndo(){const group=selGroup();if(!group)return;const c=cutUpRec(group),pv=c&&CUTUP_PREV.get(c.id);if(!pv)return;
  IMG.cut[c.id]=pv.rec;await idb.put(pv.rec);const set=pageSettings(true,pv.key);if(pv.img)set.img=pv.img;else delete set.img;CUTUP_PREV.delete(c.id);saveScenes();renderWebtoon();const st=$('#wcutupst');if(st)st.textContent='';toast('업스케일 전으로 되돌렸어요');cutUpSync();window.RoughWS?.renderCtx?.()}
function cutUpSync(){const g=selGroup(),c=g&&cutUpRec(g),go=$('#wcutupgo'),un=$('#wcutupundo'),bd=$('#wborder');if(bd){const nb=!!pageView()?.noBorder;bd.setAttribute('aria-pressed',nb);bd.textContent=nb?'테두리 켜기':'테두리 끄기'}if(!go)return;const con=sdBase()&&SD_CONN.state==='ok';
  go.disabled=!c?.rec||layerOn();go.title=!c?.rec?'이 컷에는 넣은 그림이 없어요':!con?'SD WebUI 연결 확인이 필요해요(콘티 → 그림 작업)':'지금 보이는 컷 모양대로 잘라서 WebUI 업스케일러로 키워요';if(un)un.hidden=!(c&&CUTUP_PREV.has(c.id))}
cutUpOptSave();$('#wcutupk')?.addEventListener('change',e=>{CUTUP_OPT.k=+e.target.value;cutUpOptSave()});$('#wcutupad')?.addEventListener('change',e=>{CUTUP_OPT.ad=e.target.checked;cutUpOptSave()});
// §201 컷 테두리 끄기(이 컷 · 모든 컷에) — pageEdits.noBorder, 그림·여백은 그대로 선만 안 그림(내보내기도)
function cutBorder(all){const key=pageSelection;if(!key)return;let on;if(all){on=!!pageView()?.noBorder;SCENES.forEach((_,si)=>scenePanels(si).forEach((p,i)=>{const st=pageSettings(true,`${si}:${cutSlot(p,i)}`);if(on)st.noBorder=true;else delete st.noBorder}))}else{const st=pageSettings(true,key);on=!st.noBorder;if(on)st.noBorder=true;else delete st.noBorder}
  saveScenes();renderWebtoon();cutUpSync();window.RoughWS?.renderCtx?.();toast(`${all?'모든 컷':'이 컷'} 테두리를 ${on?'껐어요':'켰어요'}`)}
$('#wborder')?.addEventListener('click',()=>cutBorder(false));$('#wborderall')?.addEventListener('click',()=>cutBorder(true));
$('#wcutupgo')?.addEventListener('click',cutUpGo);$('#wcutupundo')?.addEventListener('click',cutUpUndo);
{const _spc=selectPageCut;selectPageCut=function(g){_spc(g);try{cutUpSync()}catch(_){}}}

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
