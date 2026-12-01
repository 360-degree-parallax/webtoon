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
