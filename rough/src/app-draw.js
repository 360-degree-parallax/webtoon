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
