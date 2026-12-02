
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
  if(A.face&&C.adModel){let f=null;try{f=x?sdFin(x,sdpOf(x)):null}catch(_){}sl.push({ad_model:C.adModel,ad_prompt:f?.adPos||'',ad_negative_prompt:f?.adNeg||C.adNeg||'',ad_confidence:+C.adConf,ad_mask_k_largest:1,ad_denoising_strength:+A.dn,ad_inpaint_only_masked:true,ad_inpaint_only_masked_padding:32})}
  if(A.hand&&C.adModel2){const h=sdAdHand();sl.push({ad_model:C.adModel2,ad_prompt:h.pos,ad_negative_prompt:h.neg,ad_confidence:+C.adConf2,ad_denoising_strength:+A.dn,ad_inpaint_only_masked:true,ad_inpaint_only_masked_padding:32})}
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
const inpSrcOf=i=>{const f=dImg(i,'final');return f?{rec:f,kind:'final'}:null};
const inpCuts=()=>naiCuts().filter(x=>inpSrcOf(x.i));
function inpLoadImg(src){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error('그림을 읽지 못했어요'));im.src=src instanceof Blob?URL.createObjectURL(src):src})}
// 컷 고르기 — 마스크·후보는 컷마다 새로
async function inpPick(i){if(INP.busy)return;const s=inpSrcOf(i);if(!s)return;CT_CUR=i;
  Object.assign(INP,{i,src:s,img:null,strokes:[],redo:[],res:[],pick:-1,lastMask:null,up:null,prev:null,prevAt:null,sent:null,to:null,prompt:null,neg:null,cmp:false});renderConti();
  try{const im=await inpLoadImg(s.rec.orig instanceof Blob?s.rec.orig:s.rec.src);if(INP.i!==i)return;INP.img=im;INP.w=im.naturalWidth;INP.h=im.naturalHeight;
    const m=document.createElement('canvas');m.width=INP.w;m.height=INP.h;INP.mask=m;INP.size=Math.max(8,Math.round(Math.min(INP.w,INP.h)/24));renderConti()}catch(e){toast(e.message)}}
function inpView(L){const C=inpCuts();
  if(!C.length)return '<p class="empty">인페인트할 그림이 없어요 · 「그림 작업」에서 ③ SD 마감을 먼저 만들어 주세요</p>';
  if(INP.i<0||!inpSrcOf(INP.i)){const j=C.find(x=>x.i===CT_CUR)||C[0];setTimeout(()=>inpPick(j.i));return '<p class="empty">그림을 여는 중…</p>'}
  const i=INP.i,x=naiCuts().find(q=>q.i===i),P=x?sdpOf(x):null,f=x?sdFin(x,P):null,K=x?kitOf(x.o.who||(x.o.layerCast||[])[0]?.name||''):null;
  if(INP.prompt==null&&f)INP.prompt=f.pos;if(INP.neg==null&&f)INP.neg=f.neg;
  const con=sdBase()&&SD_CONN.state==='ok',has=INP.strokes.some(s=>s.m==='b'),R=INP.res[INP.pick];
  const strip=`<div class="inp-cuts" role="listbox" aria-label="인페인트할 컷">${C.map(q=>{const s=inpSrcOf(q.i);return `<button type="button" role="option" data-inpcut="${q.i}" aria-selected="${q.i===i}"${INP.busy?' disabled':''} title="컷 ${q.i+1}${s.kind==='draft'?' · ② 초안(③ 없음)':''}"><img src="${s.rec.src}" alt=""><small>${q.i+1}${s.kind==='draft'?' 초안':''}</small></button>`}).join('')}</div>`;
  const quick=[['cut','컷 프롬프트',f?.pos],...(K?.inpaint?[['eye','눈',K.inpaint.eye],['mouth','입',K.inpaint.mouth],['neck','목 이음새',K.inpaint.neck]]:[])].filter(q=>q[2]);
  const dnb=INP_DN.map(([v,t,ti])=>`<button type="button" role="radio" data-inpdn="${v}" aria-checked="${Math.abs(INP.dn-v)<.001}" title="${ti}">${t} <small>${v}</small></button>`).join('');
  const res=INP.res.length?`<div class="inp-res"><b>결과 ${INP.res.length}개</b><div class="inp-resl">${INP.res.map((r,k)=>`<button type="button" data-inpres="${k}" aria-pressed="${k===INP.pick}" title="결과 ${k+1} · 디노이즈 ${r.dn}"><img src="${r.url}" alt="결과 ${k+1}"></button>`).join('')}<button type="button" data-inpres="-1" aria-pressed="${INP.pick<0}" title="원본">원본</button></div></div>`:'';
  return `<section class="inp" aria-label="콘티 인페인트">
    <div class="inp-head"><div><h3>콘티 인페인트</h3><p>고칠 곳을 붓으로 칠하면 그 부분만 다시 그려요 · 크기는 원본 그대로 <b>${INP.w||'…'}×${INP.h||'…'}</b> · 결과는 이 컷의 콘티 그림(③)으로 들어가요</p></div>${con?'':`<p class="inp-warn">SD WebUI가 연결돼 있지 않아요 · 「그림 작업」 탭 맨 위 SD 공통 세팅에서 「연결 확인」</p>`}</div>
    ${strip}
    <div class="inp-body">
      <div class="inp-canvasw"><div class="inp-tools" role="toolbar" aria-label="마스크 도구">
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
  await attachCut(f,i);if(typeof rerenderCuts==='function')rerenderCuts();toast(`${i+1}번 컷으로 내보냈어요 · ${INP.w}×${INP.h} · 그림 작업 ③ · 편집 화면에서 써요`,3000);INP.sent=i;INP.prevAt=i;if(i!==INP.i){INP.to=null;renderConti();return}
  const s=inpSrcOf(i);INP.src=s;INP.img=R.im;INP.res=[];INP.pick=-1;INP.basek=undefined;INP.strokes=[];INP.redo=[];inpRedrawMask();renderConti()}
async function inpRevert(){const p=INP.prev,i=INP.prevAt??INP.i;if(!p)return;if(!confirm(`${i+1}번 컷 그림을 내보내기 전으로 되돌릴까요?`))return;
  const id=cutId(SCENES[SCUR].id,i);if(p.none){delete IMG.cut[id];idb.del(id)}else{IMG.cut[id]=p;await idb.put(p)}INP.prev=null;INP.sent=null;if(typeof rerenderCuts==='function')rerenderCuts();if(i!==INP.i){renderConti();toast('되돌렸어요');return}const j=i;INP.i=-1;await inpPick(j);toast('되돌렸어요')}
document.addEventListener('click',e=>{const t=e.target;if(!t.closest||!t.closest('#conti .inp'))return;
  const c=t.closest('[data-inpcut]');if(c){inpPick(+c.dataset.inpcut);return}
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
  if(t.matches('[data-inpto]')){INP.to=+t.value===INP.i?null:+t.value;return}
  if(t.matches('[data-inpad]')){INP.ad[t.dataset.inpad]=t.checked;inpAdSave();renderConti();return}
  if(t.matches('[data-inpadn]')){INP.ad.dn=Math.round(+t.value*100)/100;inpAdSave();renderConti();return}
  if(t.matches('[data-inpf]')&&koHas(t.value)){const f=t.dataset.inpf;koField(t.value).then(r=>{INP[f]=r.text;t.value=r.text;toast(koNote(r),3200)})}});  // §193 한글로 적으면 칸을 벗어날 때 태그로
// 단축키: B 붓 · E 지우개 · [ ] 크기 · Ctrl+Z 되돌리기
document.addEventListener('keydown',e=>{if(typeof CT_TAB==='undefined'||CT_TAB!=='inpaint'||!document.querySelector('#conti .inp')||e.target.closest?.('input,textarea,select,[contenteditable],dialog'))return;const k=e.key;
  if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='z'){e.preventDefault();e.stopPropagation();document.querySelector(e.shiftKey?'#conti [data-inpredo]':'#conti [data-inpundo]')?.click();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(k==='b'||k==='e'){document.querySelector(`#conti [data-inptool="${k==='b'?'brush':'erase'}"]`)?.click();e.stopPropagation()}
  else if(k==='['||k===']'){INP.size=Math.max(2,Math.round(INP.size*(k===']'?1.2:1/1.2)));const r=document.querySelector('#conti [data-inpsize]');if(r){r.value=INP.size;r.parentNode.querySelector('b').textContent=INP.size}e.stopPropagation()}},true);
