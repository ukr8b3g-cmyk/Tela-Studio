import {memoryFields,viggleRecipes,applyViggleRecipe,leaveRemake,guideFrames,validateChain} from './native-options.js';
import {referenceMode,audioRange,referenceOnly,hasAnchors} from './shot-inputs.js';
import {durationFrames,minSeconds,maxSeconds} from './duration.js';
import {openSetupPanel} from './setup-panel.js';
import {relocateModelPath,relocateModelLibrary} from './model-library.js';
import {text as tr,message,runName,shotCount,itemCount,applyLocale,locale} from './locale.js';
import {createTimeline} from './timeline.js';
import {createHistoryComparison} from './video-comparison.js';
import {planVideoAction} from './video-actions.js';
import {createLivePreview} from './live-preview.js';
import {editHistory,projectFiles,orderedQueue} from './editor.js';
import {dimensions,sourceVideoFrame,outputCanvas,videoGrid,videoAspectSource,videoGeometry,usesSteppe,steppeMultiplier,steppeModelId} from './resolution.js';
import {dwdSchedule,dwdCheckpoint,dwdAdapterFor,dwdNativeModel} from './dwd.js';
import {longSchedule} from './continuation.js';
import {explicitVramBudget,captureGenerationSettings,applyGenerationSettings,presetComponentFields,usesComponent,pausedPreset,keepRecipeCheckpoint,scheduleFor,samplerFor,fixedScheduleSteps,setSamplingSteps,shiftFor,singularityW4A8,presets,presetValues,flPikaSchedule,refPikaSchedule,generationPresets,isSpeedLora,generationLoraNames,samplerOptions,sigmaKnots,endpointImage} from './presets.js';
import {migrateX2Shot,x2Grid,x2Schedule,x2Weights,x2AttentionLabels} from './x2.js';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const button=(text,action,title)=>{const b=el('button','',text);b.type='button';b.onclick=action;if(title)b.title=title;return b;};
const opt=(select,value,text)=>select.add(new Option(text,value));
const storage='tela-studio-project-v1', shotDrag='application/x-tela-shot', assetDrag='application/x-tela-asset';
const defaultBudget=()=>explicitVramBudget(cfg.preferences.budget);
const labels=()=>({fl:tr('動画'),ref:tr('参照動画'),still:tr('静止画')});
const states=()=>({waiting:tr('待機中'),running:tr('生成中'),done:tr('完了'),failed:tr('失敗'),cancelled:tr('中止'),interrupted:tr('中断')});
let modelPresetId="",modelPresetShotId;
let cfg,assets,project,assetId=null,view=null,logId=null,jobs=[],submitted=new Set();
let historyVersion='',legacyJobs='',historyRequest=0,historyReceived=0;
let takes=new Map(),progressJob,queue=[];
const cancelling=new Set();
let codecDiagnosis;
const active=()=>project.shots.find(s=>s.id===project.active);
const edits=editHistory();let timeline;
const hasResult=j=>j.state==='done'&&j.outputAvailable!==false;
const selectedTake=s=>takes.get(s.adopted);
let livePreview;
function notice(t,error=false){$('notice').textContent=message(t);$('notice').classList.toggle('error',error);}
function guarded(fn){return async(...args)=>{try{await fn(...args);}catch(e){notice(e.message,true);const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);if(dialog){let error=dialog.querySelector('.dialogError');if(!error){error=el('p','dialogError');error.setAttribute('role','alert');dialog.prepend(error);}error.textContent=message(e.message);}}};}
async function api(route,body,signal){
  if(route==='/api/chain')body={...body,shots:body.shots.map(s=>({...s,livePreview:$('livePreview').checked}))};
  if(route==='/api/jobs'&&Array.isArray(body))body=body.map(s=>({...s,livePreview:$('livePreview').checked}));
  const init=body===undefined?{}:{method:'POST',headers:{'X-Tela-Studio':'1'},body:body instanceof File?body:JSON.stringify(body)};
  const res=await fetch(route,{...init,signal});const data=await res.json();if(!res.ok)throw Error(data.error||res.statusText);return data;
}
function defaults(mode,root){
  const shot={mode,model:'',lora:'',strength:1,steps:4,cfg:1,schedule:'engine'};
  if(mode==='fl'||mode==='ref'){
    const schedule=mode==='ref'?refPikaSchedule:flPikaSchedule;
    const {steps,sampler}=presets[schedule];
    Object.assign(shot,{schedule,steps,sampler});
    applyDefaultWeights(shot,root);
  }
  return shot;
}
function libraryFor(shot,legacy=false){
  return structuredClone(shot?.engineConfig||{modelRoot:(legacy&&cfg.preferences.modelRoot)||cfg.paths.defaultModels||cfg.paths.models,components:legacy?cfg.preferences.components||{}:{}});
}
function newShot(n,source=null,mode='fl'){
  const engineConfig=libraryFor(source),megapixels=.6,[width,height]=dimensions(16,9,megapixels);
  const shot={id:crypto.randomUUID(),name:tr('ショット ')+n,prompt:'',...defaults(mode,engineConfig.modelRoot),engineConfig,
    width,height,megapixels,ratioPreset:'16:9',autoImageSize:true,frames:durationFrames(5),requestedSeconds:5,seed:-1,
    budget:defaultBudget(),spark:true,attentionPrecision:'auto',audio:'generate',first:'',last:'',refs:[]};
  shot.autoMode=mode!=='still';
  if(source?.mode===mode){
    for(const key of ['model','lora','strength','method','extraLoras','steps','cfg','sampler','schedule','customSigmas',
      'videoShift','audioShift','x2Attention','attentionPrecision','presetSettings','chunked','windows','manualWeights',
      'audioPreset','speechClarity','performance','spark','crf','upscale','steppeScale']){
      if(source[key]!==undefined)shot[key]=structuredClone(source[key]);
    }
    if(source.remake){
      shot.remake=true;
      if(source.audio==='forced')shot.audio='forced';
      if(source.keyframeUntil!=null)shot.keyframeUntil=source.keyframeUntil;
    }
    if(shot.schedule===dwdSchedule||shot.schedule===longSchedule)shot.spark=source.spark??false;
  }
  return shot;
}
function fresh(){const s=newShot(1);return {format:'tela-studio',version:1,projectId:crypto.randomUUID(),hiddenMedia:[],active:s.id,shots:[s]};}
function firstProject(){
  const draft=fresh();
  if(cfg.example){
    Object.assign(draft.shots[0],cfg.example,{
      ratioPreset:'asset',followRatio:true
    });
  }
  return draft;
}
function readProject(raw){
  if(raw?.format!=='tela-studio'||raw.version!==1||!Array.isArray(raw.shots)||!raw.shots.length)throw Error(tr('Tela Studioのプロジェクトを選んでください。'));
  const ids=new Set();
  const shots=raw.shots.map(s=>{
    if(!s||typeof s.id!=='string'||ids.has(s.id)||!Object.hasOwn(labels(),s.mode)||!Array.isArray(s.refs)||!s.refs.every(id=>typeof id==='string'))throw Error(tr('ショットの形式を確認してください。'));
    for(const key of ['name','prompt','model','lora','audio','first','last'])if(typeof s[key]!=='string')throw Error(tr('設定が欠けています。'));
    const budget=explicitVramBudget(s.budget,defaultBudget());
    for(const key of ['width','height','steps','frames'])if(!Number.isSafeInteger(s[key]))throw Error(tr('数値設定を確認してください。'));
    if(!Number.isSafeInteger(s.seed)&&typeof s.seed!=='string')throw Error(tr('数値設定を確認してください。'));
    ids.add(s.id);
    const shot=relocateModelLibrary({strength:1,...migrateX2Shot(s),budget,engineConfig:libraryFor(s,true)},cfg.preferences.retiredModelRoots,cfg.paths.defaultModels);
    shot.autoMode=shot.mode!=='still';
    if(typeof shot.lmText?.other!=='string'||typeof shot.lmText?.usingAI!=='boolean')delete shot.lmText;
    for(const choice of [shot,...Object.values(shot.modeChoices||{})]){
      if(choice&&typeof choice==='object'){
        choice.schedule=scheduleFor(choice);
        if(fixedScheduleSteps(choice.schedule))setSamplingSteps(choice,choice.steps);
      }
      if(choice?.schedule===longSchedule&&!choice.presetSettings?.longBackend){
        choice.presetSettings={...choice.presetSettings,longBackend:'tela'};
      }
    }
    return shot;
  });
  return {...raw,shots,projectId:raw.projectId||shots[0].id,hiddenMedia:Array.isArray(raw.hiddenMedia)?raw.hiddenMedia:[],active:ids.has(raw.active)?raw.active:shots[0].id};
}
function persist(group=''){
  const snapshot=edits.note(project,group);
  if(!group){drawPresetStatus(active());drawPromptVersion(active());}
  if(cfg.preferences.autosave===false)return;
  try{localStorage.setItem(storage,snapshot);}
  catch{notice(tr('下書きを保存できません。ファイルに保存してください。'),true);}
}
function choose(select,items,value,empty){
  select.replaceChildren();if(empty)opt(select,'',empty);
  for(const text of items)opt(select,text,text);
  if(value&&!items.includes(value))opt(select,value,tr('未配置 · ')+value);
  select.value=value;
}
function fillSizes(){
  const s=active();
  $('width').value=s.width;$('height').value=s.height;
}
function fillDuration(){
  const s=active(),field=$('durationSeconds');
  const requested=s.requestedSeconds??Math.max(minSeconds,Number((s.frames/24).toFixed(2)));
  field.value=requested;
  const actual=Number((s.frames/24).toFixed(2));
  const summary=$('durationActual');
  summary.textContent=tr('生成尺')+' '+actual.toLocaleString(locale())+tr(' 秒');
  summary.hidden=actual===requested;
}
function preview(kind,id){
  livePreview?.hold();
  const v=$('viewer');v.replaceChildren();view={kind,id};
  const a=kind==='asset'?assets.get(id):takes.get(id);
  $('unassignTake').hidden=!(a?.removedFromHistory&&kind==='job'&&active()?.adopted===id);
  if(!a){v.append(el('span','empty',tr('素材または生成結果を選択')));$('viewLabel').textContent=tr('素材');return;}
  const video=kind==='asset'?a.kind==='video':a.mode!=='still';
  const node=el(kind==='asset'&&a.kind==='audio'?'audio':video?'video':'img');
  if(node.tagName!=='IMG'){node.controls=true;node.playsInline=true;node.preload='auto';}else node.alt=kind==='asset'?a.name:runName(a);
  node.src=kind==='asset'?'/media/'+id:'/jobs/'+id+'/result';v.append(node);if(video&&kind==='job')node.addEventListener('timeupdate',()=>{if(view?.id===id&&active()?.adopted===id)timeline?.syncVideo(active().id,node.currentTime);});
  $('viewLabel').textContent=kind==='asset'?tr('素材 · ')+a.name:(active().adopted===id?tr('ショットで使用中 · '):tr('生成結果 · '))+runName(a)+' · '+new Date(a.created).toLocaleTimeString(locale());
}
function previewShot(){
  const s=active(), id=assigned(s).find(key=>assets.get(key)?.kind!=='audio')||assigned(s)[0]||assetId;
  if(selectedTake(s))preview('job',s.adopted);else preview('asset',id);
}
function dragInfo(dt){
  if(dt.types.includes(shotDrag))return {kind:'shot',count:1};
  if(dt.types.includes(assetDrag)){
    const type=dt.types.find(t=>t.startsWith('application/x-tela-kind-'));
    return {kind:assets.get(dt.getData(assetDrag))?.kind||type?.slice('application/x-tela-kind-'.length),count:1};
  }
  if(!dt.types.includes('Files'))return {};
  const files=dt.files.length?[...dt.files]:[...dt.items].filter(i=>i.kind==='file');
  const kinds=new Set(files.map(f=>f.type?.split('/')[0]).filter(k=>k&&k!=='application'));
  return {kind:kinds.size>1?'mixed':[...kinds][0]||'file',count:files.length,files:true};
}
function bindDrop(node,fn,hint){
  const clear=()=>{node.classList.remove('over','insertBefore','insertAfter');delete node.dataset.dropLabel;};
  node.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();const info=dragInfo(e.dataTransfer),label=hint(info,e);
    if(!label){clear();e.dataTransfer.dropEffect='none';return;}
    e.dataTransfer.dropEffect=info.kind==='shot'?'move':'copy';node.classList.add('over');node.dataset.dropLabel=label;
  });
  node.addEventListener('dragleave',e=>{if(!node.contains(e.relatedTarget))clear();});
  node.addEventListener('drop',guarded(async e=>{e.preventDefault();e.stopPropagation();const info=dragInfo(e.dataTransfer),label=hint(info,e);clear();
    if(label)await fn(e.dataTransfer,e,info);else notice(tr('この場所には配置できません。'),true);
  }));
}
// Only translate generated frame labels. Original media filenames and
// custom shot titles are user data and must survive a locale switch.
function localFrame(asset){
  if(asset.frameSource)asset.name=runName(asset.frameSource)+' · '+tr('最終フレーム')+'.png';
  return asset;
}
function selectAsset(id){assetId=id;drawAssets();preview('asset',id);drawSlots();}
function drawAssets(){
  const box=$('assets');box.replaceChildren();
  const visible=[...assets.values()].filter(a=>!project.hiddenMedia.includes(a.id));$('assetCount').textContent=itemCount(visible.length);
  for(const a of visible){
    const b=button('',()=>selectAsset(a.id),a.name);b.className='ez-asset';b.classList.toggle('active',assetId===a.id);b.draggable=true;
    b.ondragstart=e=>{e.dataTransfer.setData(assetDrag,a.id);e.dataTransfer.setData('application/x-tela-kind-'+a.kind,'1');e.dataTransfer.effectAllowed='copy';};
    const n=el(a.kind==='audio'?'span':a.kind==='video'?'video':'img');if(a.kind==='audio'){n.className='audioIcon';n.textContent='♫';}else n.src='/media/'+a.id;n.draggable=false;
    if(a.kind==='video'){n.muted=true;n.preload='metadata';}else n.alt='';
    b.append(n,el('span','ez-asset-name',a.name));const wrap=el('div','assetWrap');const remove=button('×',()=>{if(project.shots.some(s=>uses(s,a.id))&&!confirm(tr('この素材をプロジェクトから外しますか？')))return;clearAsset(a.id);project.hiddenMedia.push(a.id);persist();drawEditor();previewShot();notice(tr('素材をプロジェクトから外しました。'));},tr('プロジェクトから外す · ')+a.name);remove.className='assetRemove';remove.setAttribute('aria-label',remove.title);wrap.append(b,remove);box.append(wrap);
  }
}
async function upload(files){
  const added=[];
  for(const file of files){notice(tr('素材を取り込み中 · ')+file.name);
    const a=await api('/api/media?name='+encodeURIComponent(file.name),file);assets.set(a.id,a);added.push(a.id);drawAssets();}
  if(added.length){selectAsset(added.at(-1));notice(added.length+tr(' 件の素材を追加しました。'));}
  return added;
}
async function droppedAssets(dt){
  if(dt.files.length)return await upload(Array.from(dt.files));
  const id=dt.getData(assetDrag);return assets.has(id)?[id]:[];
}
function resolveAutoMode(s){
  if(s.mode==='still')return;
  const refs=s.refs.filter(id=>assets.has(id));
  const mode=referenceMode(s,refs);
  if(mode!==s.mode){
    const oldPreset=presets[s.mode==='fl'?flPikaSchedule:refPikaSchedule];
    const knownModel=[oldPreset.model,oldPreset.int4Model].some(file=>baseName(file).toLowerCase()===baseName(s.model).toLowerCase());
    const manual=s.manualWeights||s.model&&!knownModel||s.lora&&!matchesPresetLora(s.lora,oldPreset)||s.extraLoras?.some(lora=>lora.file);
    s.mode=mode;
    if(isPikaSchedule(s.schedule))s.schedule=mode==='fl'?flPikaSchedule:refPikaSchedule;
    if(!manual)applyDefaultWeights(s);
    s.adopted='';
  }
}
function assign(s,role,ids){
  if(!ids.length||!project.shots.includes(s))return;
  if(role==='sound'){if(s.mode==='still'||ids.length!==1||!isSoundAsset(assets.get(ids[0])))throw Error(tr('音声に使う動画または音声ファイルを1件選んでください。'));s.sound=ids[0];s.audio='external';}
  else if(role!=='refs'&&ids.some(id=>assets.get(id)?.kind==='audio'))throw Error(tr('音声は参照素材または「音声の素材」に配置してください。'));
  else if(role==='pair'){if(ids.length!==2||ids.some(id=>assets.get(id)?.kind!=='image'))throw Error(tr('開始・終了に使う画像を2枚指定してください。'));[s.first,s.last]=ids;if(s.mode==='ref')s.firstForRef=s.lastForRef=true;}
  else if(role==='first'||role==='last'){
    if(ids.length!==1||assets.get(ids[0])?.kind!=='image')throw Error(tr('この枠には画像を1枚ずつ指定してください。'));
    s[role]=ids[0];if(s.mode==='ref')s[role+'ForRef']=true;
  }else{
    if(s.mode==='still'&&ids.some(id=>assets.get(id)?.kind!=='image'))throw Error(tr('静止画の参照素材には画像を指定してください。'));
    s.refs=[...new Set([...s.refs,...ids])];
  }
  resolveAutoMode(s);
  if(s.autoImageSize&&(role==='first'||role==='pair'||role==='refs'&&(s.mode==='ref'||s.autoMode)&&!s.followRatio)){
    Object.assign(s,{followRatio:true,ratioPreset:'asset',ratioAsset:videoAspectSource(s,assets),shelfRatio:false});
  }
  project.active=s.id;persist();drawEditor();timeline.startOf(s.id);if(s.followRatio)guarded(()=>followAspect(s))();preview('asset',ids.at(-1));notice(tr('素材をショットに配置しました。'));
}
function drawSlots(){
  const s=active(),box=$('slots');box.className='slots';box.replaceChildren();
  const roles=s.mode==='still'?[['refs',tr('参照画像')]]:
    [['first',tr('開始画像')],['last',tr('終了画像')],['refs',s.mode==='ref'?tr('参照素材'):tr('参照素材を追加')]];
  const names=referenceLabels(s);
  for(const [key,title] of roles){
    const slot=el('div','slot');slot.dataset.role=key;slot.append(el('strong','',title));
    if(key==='refs'&&s.mode!=='still')slot.querySelector('strong').title=tr('開始画像と終了画像を維持したまま、画像・動画・音声を参照できます。');
    const rows=el('div','items');
    const ids=key==='refs'?s.refs.filter(id=>s.mode!=='still'||assets.get(id)?.kind==='image'):(endpointImage(s,key)?[s[key]]:[]);
    for(const id of ids){
      const a=assets.get(id),row=el('div'),n=el('span','',[key==='refs'?names.get(id):'',a?.name||tr('素材が見つかりません')].filter(Boolean).join(' · '));
      n.title=n.textContent;if(a?.kind==='image'){const thumb=el('img','slotThumb');thumb.src='/media/'+id;thumb.alt='';row.append(thumb);}row.append(n,button('×',()=>{if(key==='refs')s.refs=s.refs.filter(x=>x!==id);else s[key]='';resolveAutoMode(s);persist();drawEditor();if(s.followRatio)guarded(()=>followAspect(s))();previewShot();},title+tr('から外す')));rows.append(row);
    }
    const kind=assets.get(assetId)?.kind,compatible=kind==='image'||key==='refs'&&s.mode!=='still'&&['video','audio'].includes(kind);
    const controls=el('div','slotButtons'),b=button(compatible?tr('選択素材を配置'):tr('ここにドロップ'),guarded(()=>assign(s,key,[assetId])));b.disabled=!compatible;controls.append(b);slot.append(rows,controls);
    bindDrop(slot,async dt=>assign(s,key,await droppedAssets(dt)),({kind,count})=>((kind==='image'||kind==='file')&&(key==='refs'||count<=1)||key==='refs'&&s.mode!=='still'&&['video','audio','mixed'].includes(kind))?title+tr('に配置'):'');box.append(slot);
  }
  aspectChoices();drawAdvanced();
}
const guideAudio=new Map();
function referenceLabels(shot){
  const result=new Map();
  const listed=shot.refs.filter(id=>assets.has(id));
  const videos=listed.filter(id=>assets.get(id).kind==='video');
  const missing=videos.filter(id=>!guideAudio.has(id));
  if(missing.length){
    for(const id of missing)guideAudio.set(id,null);
    void api('/api/guide-audio',{ids:missing}).then(data=>{
      for(const id of missing)guideAudio.set(id,data[id]===true);
      if(active()===shot)drawSlots();
    }).catch(()=>{});
  }
  const ready=videos.every(id=>guideAudio.get(id)!==null);
  let video=0,audio=0,picture=0;
  for(const id of videos){
    result.set(id,'<Video '+(++video)+'>'+(ready&&guideAudio.get(id)?' / <Audio '+(++audio)+'>':''));
  }
  for(const id of listed){
    if(assets.get(id).kind==='image')result.set(id,'<Picture '+(++picture)+'>');
    else if(assets.get(id).kind==='audio'&&ready){
      if(shot.audio==='external'&&shot.sound===id)result.set(id,tr('出力音声'));
      else result.set(id,'<Audio '+(++audio)+'>');
    }
  }
  return result;
}
function moveShot(id,to){
  const a=project.shots,from=a.findIndex(s=>s.id===id);if(from<0||to<0||to>=a.length)return;
  a.splice(to,0,a.splice(from,1)[0]);persist();drawEditor();
}
function cardPlacement(s,kind,count,right){
  if(kind==='audio')return s.mode!=='still'&&count===1?'sound':'';
  if(s.mode==='fl'){if(kind==='video'||kind==='mixed'||count>2)return 'refs';if(kind!=='image'&&kind!=='file')return '';if(count===2)return 'pair';
    return !s.first?'first':!s.last?'last':right?'last':'first';}
  if(kind==='image'||kind==='file'||s.mode==='ref'&&(kind==='video'||kind==='mixed'))return 'refs';
  return '';
}
const roleText={first:'開始画像',last:'終了画像',refs:'参照素材',pair:'開始・終了画像',sound:'外部音声'};
async function appendMedia(dt){
  const targetProject=project,ids=await droppedAssets(dt);if(project!==targetProject||!ids.length)return;
  if(ids.some(id=>!['image','video'].includes(assets.get(id)?.kind)))throw Error(tr('画像または動画をドロップしてください。'));
  const added=ids.map((id,index)=>{const s=newShot(project.shots.length+index+1,active(),assets.get(id).kind==='video'?'ref':'fl');
    if(assets.get(id).kind==='video'){s.refs=[id];}else s.first=id;return s;});
  project.shots.push(...added);project.active=added.at(-1).id;persist();drawEditor();timeline.startOf(project.active);previewShot();
}
function drawTimeline(){
  const s=active(),a=project.shots,idx=a.indexOf(s),box=$('timeline');box.replaceChildren();
  const duration=a.reduce((n,x)=>n+(x.mode==='still'?0:(takes.get(x.adopted)?.frames??x.frames)/24),0);
  $('total').textContent=shotCount(a.length)+' · '+tr('動画 ')+duration.toFixed(2)+tr(' 秒');$('summary').textContent=shotCount(a.length);$('position').textContent=(idx+1)+' / '+a.length;
  $('left').disabled=idx===0;$('right').disabled=idx===a.length-1;$('remove').disabled=a.length===1;
  $('editPins').textContent=tr('キーフレーム');$('editPins').disabled=s.mode==='still';
  $('editPins').title=tr('再生ヘッドの位置に画像を追加します。');
  $('continueShot').textContent=tr('前ショットから続ける');$('continueShot').disabled=s.mode==='still'||idx===0;
  $('continueShot').title=tr('前の動画の最終フレームを開始画像に使います。');
  $('bakeRefMod').textContent=tr('RefModを作成');
  for(const [i,x] of a.entries()){
    const b=button('',()=>{timeline.startOf(x.id);project.active=x.id;persist();drawEditor();previewShot();});b.className='shot';b.dataset.id=x.id;b.classList.toggle('active',s===x);b.draggable=true;
    const take=takes.get(x.adopted);
    const frames=()=>take?.frames??x.frames;
    if(x.mode==='still')b.style.width='130px';
    const sub=el('small','',(take?tr('使用中 · '):'')+(x.mode==='still'?tr('静止画'):(frames()/24).toFixed(2)+tr(' 秒')));
    b.title=runName(x)+' · '+sub.textContent+(take?tr('（次回生成の長さはショット編集で指定）'):'');
    b.append(el('strong','',String(i+1).padStart(2,'0')+'   '+runName(x)),sub);
    b.ondragstart=e=>{e.dataTransfer.setData(shotDrag,x.id);e.dataTransfer.effectAllowed='move';};
    const rightHalf=e=>e.clientX>=b.getBoundingClientRect().left+b.clientWidth/2;
    bindDrop(b,async(dt,e,info)=>{
      const right=rightHalf(e);
      if(info.kind==='shot'){const source=dt.getData(shotDrag),from=a.findIndex(v=>v.id===source);
        if(from<0||source===x.id)return;project.active=source;moveShot(source,i+(right?1:0)-(from<i?1:0));timeline.startOf(source);previewShot();return;}
      const ids=await droppedAssets(dt);if(!ids.length)return;
      const role=cardPlacement(x,assets.get(ids[0])?.kind,ids.length,right);if(!role)throw Error(tr('素材の種類と配置先を確認してください。'));assign(x,role,ids);
    },({kind,count},e)=>{
      const right=rightHalf(e);b.classList.toggle('insertBefore',kind==='shot'&&!right);b.classList.toggle('insertAfter',kind==='shot'&&right);
      if(kind==='shot')return right?tr('後ろへ移動'):tr('前へ移動');
      const role=cardPlacement(x,kind,count,right);return role?tr(roleText[role])+tr('に配置'):'';
    });
    if(x.mode!=='still'){
      const sample=assigned(x).find(id=>assets.get(id)?.kind==='image');
      if(!take&&sample){const film=el('span','sourceFilm');film.style.backgroundImage='url(/media/'+sample+')';b.prepend(film);}
      const previous=a.slice(0,i).findLast(other=>other.mode!=='still');
      if(!take)timeline.addHandles(b,x,previous&&!takes.has(previous.adopted)?previous:null,()=>{persist();drawEditor();});
      b.onclick=e=>{if(!e.detail){timeline.startOf(x.id);project.active=x.id;drawEditor();persist();previewShot();return;}timeline.seekAt(e.clientX);persist();};
    }
    box.append(b);
  }
  timeline?.paint();
}
function promptInputs(s){
  return JSON.stringify([s.mode,s.frames,s.width,s.height,endpointImage(s,'first'),endpointImage(s,'last'),
    s.mode!=='fl'?s.refs:[],s.keyframes,s.refmods,s.edit?.source,s.audio,s.sound,audioRange(s),s.promptOnly,s.keyframeUntil]);
}
function drawPromptVersion(s){
  const field=$('lmVersion');
  field.hidden=!s.lmText;
  $('lmAI').setAttribute('aria-pressed',String(!!s.lmText?.usingAI));
  $('lmSource').setAttribute('aria-pressed',String(!s.lmText?.usingAI));
  const attached=assigned(s).filter(id=>assets.get(id)?.kind==='image');
  const count=attached.length;
  $('lmInfo').textContent='LM Studio · '+(locale()==='ja'?(count?'割当 '+count+'枚':'テキスト'):(count?count+(count===1?' assigned image':' assigned images'):'Text only'));
  $('lmInfo').title=attached.map(id=>assets.get(id).name).join('\n')||tr('テキスト');
  $('lmChanged').hidden=!s.lmText||s.lmText.inputs===promptInputs(s);
}
function drawEditor(){
  const s=active();
  $('name').value=runName(s);
  drawPromptVersion(s);
  for(const k of ['prompt','steps','seed'])$(k).value=s[k];
  $('budget').value=explicitVramBudget(s.budget,defaultBudget());
  $('chunkField').hidden=s.mode==='still';$('chunked').checked=s.chunked===true;
  $('spark').checked=s.spark!==false;drawWeights(s);
  $('audioLabel').hidden=$('durationLabel').hidden=s.mode==='still';fillSizes();fillDuration();drawSlots();drawTimeline();drawAssets();drawHistory();drawProgress();
}
const baseName=name=>String(name||'').split(/[\\/]/).pop().replace(/\.safetensors$/i,'');
const checkpointNames=new Map([
  ['minimax_h3_fl2va_pruned_int8_convrot','Comfy-Org FL2VA INT8 ConvRot'],
  ['minimax_h3_ref2va_pruned_int8_convrot','Comfy-Org Ref2VA INT8 ConvRot'],
  ['minimax_h3_image_pruned_int8_convrot','Comfy-Org H3 Image INT8 ConvRot'],
  [singularityW4A8.replace(/\.safetensors$/i,'').toLowerCase(),'Singularity Ref2VA v1.3 W4A8 (ComfyUI)'],
  ['minimax-h3-fl2va-nvfp4','Sfumato FL2VA NVFP4'],
  ['minimax-h3-ref2va-nvfp4','Sfumato Ref2VA NVFP4'],
  ['minimax-h3-image-nvfp4','Sfumato H3 Image NVFP4'],
  ['minimax-h3-fl2va-int4','Sfumato FL2VA INT4 W4A8'],
  ['minimax-h3-ref2va-int4','Sfumato Ref2VA INT4 W4A8'],
  ['minimax-h3-image-int4','Sfumato H3 Image INT4 W4A8']
]);
const pickedSizes=new Map();
const isAbsoluteFile=file=>/^(?:[a-z]:|[\\/])/i.test(file||'');
function fileSize(bytes){
  if(!Number.isFinite(bytes)||bytes<=0)return '';
  return bytes>=1e9?(bytes/1e9).toFixed(2)+' GB':(bytes/1e6).toFixed(2)+' MB';
}
function weightLabel(file,bytes,fallback=baseName(file)){
  const label=checkpointNames.get(baseName(file).toLowerCase())??fallback;
  const size=fileSize(bytes);
  return size?label+' · '+size:label;
}
function savedCheckpoint(box,label,file,snapshot){
  if(!file)return line(box,label);
  const size=snapshot?.bytes;
  const exact=snapshot?.file||file;
  const name=weightLabel(file,size);
  line(box,label,checkpointNames.has(baseName(file).toLowerCase())||size?name+' — '+exact:exact);
}
const matchesPresetLora=(file,preset)=>Boolean(file&&preset?.lora&&baseName(file)===baseName(preset.lora));
function modelOptions(select,names,value,empty,sizes){
  if(isAbsoluteFile(value)&&!pickedSizes.has(value)){
    pickedSizes.set(value,undefined);
    const owner=active();
    api('/api/check-weight',{path:value,group:select.id==='comp-text-encoder'?'text_encoders':''}).then(({bytes})=>{
      pickedSizes.set(value,bytes);
      if(active()===owner)drawWeights(owner);
    }).catch(()=>{});
  }
  select.replaceChildren();select.classList.add('weightSelect');
  opt(select,'',empty||tr('モデルを選択'));
  for(const name of new Set([...names,...(value?[value]:[])])){
    const label=weightLabel(name,sizes?.[name]??pickedSizes.get(name),names.includes(name)?name.replace(/\.safetensors$/i,''):baseName(name));
    const notInLibrary=!names.includes(name)&&!/^(?:[a-z]:|[\\/])/i.test(name);
    opt(select,name,notInLibrary?tr('未配置 · ')+label:label);select.lastElementChild.title=name;
  }
  opt(select,'@file',tr('ファイルを開く…'));opt(select,'@browse',tr('パスを入力…'));select.value=value||'';select.dataset.previous=select.value;select.title=select.value;
}
function showModel(){
  const s=active(),external=s.schedule===x2Schedule;
  $('telaModelFields').hidden=false;
  const file=external?(presetValues(s).weights?.model??x2Weights.model):s.schedule===dwdSchedule?dwdCheckpoint(s):s.model;
  const bytes=catalogs.get(s.engineConfig.modelRoot)?.sizes?.diffusion_models?.[file]??pickedSizes.get(file);
  const rows=loraRows(s).filter(row=>row.file);
  const label=file?weightLabel(file,bytes):tr('モデルを選択');
  drawGenerationBrief(s);
  $('modelBrief').textContent=rows.length>1?label+' · LoRA ×'+rows.length:label;
  $('modelBrief').title=[file,...rows.map(row=>row.file+' × '+(row.strength??1)+' ('+(row.method||'branch')+')'),
    tr('使用モデルとLoRAを表示します。')].filter(Boolean).join('\n');
}
const dimensionsCache=new Map(),guideDurations=new Map();
async function mediaSize(a){
  if(dimensionsCache.has(a.id))return dimensionsCache.get(a.id);
  const size=await new Promise((resolve,reject)=>{
    const image=a.kind==='image',node=el(image?'img':'video');
    node[image?'onload':'onloadedmetadata']=()=>{
      if(!image)guideDurations.set(a.id,node.duration);
      resolve(image?[node.naturalWidth,node.naturalHeight]:[node.videoWidth,node.videoHeight]);
    };
    node.onerror=()=>reject(Error(tr('素材の幅と高さを読み取れません。')));node.preload='metadata';node.src='/media/'+a.id;
  });
  if(!size.every(n=>n>0))throw Error(tr('素材の寸法が不明です。'));
  dimensionsCache.set(a.id,size);return size;
}
function assigned(s){return [...new Set([endpointImage(s,'first'),endpointImage(s,'last'),...(s.mode==='fl'?[]:s.refs)])].filter(id=>assets.has(id)&&(s.mode!=='still'||assets.get(id).kind==='image'));}
function aspectChoices(){
  const select=$('aspectSource'),previous=select.value,s=active();
  const choices=[...new Set([...assigned(s),s.ratioAsset,s.aspect?.id,assetId,...assets.keys()].filter(id=>assets.has(id)&&!project.hiddenMedia.includes(id)&&assets.get(id).kind!=='audio'))];
  select.replaceChildren();for(const id of choices)opt(select,id,assets.get(id).name);
  if(s.followRatio&&choices.includes(ratioAsset(s)))select.value=ratioAsset(s);else if(assigned(s).includes(previous)||!assigned(s).length&&choices.includes(previous))select.value=previous;
  if(!choices.length)opt(select,'',tr('画像・動画を選択'));
  $('applyAspect').disabled=!choices.length;
  $('applyAspect').title=tr('素材の縦横比を引き継ぎ、MPはそのまま使います。');
  select.hidden=choices.length<2;
  $('megapixels').value=s.megapixels??Number((s.width*s.height/1e6).toFixed(4));
  $('ratioPreset').value=s.followRatio?'asset':s.ratioPreset||'current';
  if(!$('ratioPreset').value)$('ratioPreset').value='current';
  const valid=[s.width,s.height].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=16384);
  const frame=valid?outputCanvas(s.width,s.height,videoGrid(s),s.mode!=='still'):null;
  const brief=$('sizeBrief'),steppe=usesSteppe(s);
  if(cfg.standardEngineLabel)$('engineVersionLabel').textContent=steppe&&cfg.featureEngine
    ?'Tela v'+cfg.featureEngine.version+' · Steppe · '+cfg.featureEngine.cuda:cfg.standardEngineLabel;
  if(steppe&&cfg.featureEngine)$('steppeSetup').title='Tela v'+cfg.featureEngine.version+' · '+cfg.featureEngine.cuda;
  let geometry=null,geometryError='';
  const geometryShot=steppe&&!cfg.steppeMultipliers?{...s,steppeScale:2}:s;
  try{if(frame&&s.mode!=='still')geometry=videoGeometry(geometryShot,frame);}
  catch(error){geometryError=message(error.message);}
  brief.textContent=frame?frame.width+' × '+frame.height:'—';
  brief.title=geometry?tr('映像ラテント（幅 × 高さ × 時間）')+' '+geometry.latent.join(' × '):'';
  $('steppeDims').textContent=geometry&&steppe?tr('内部生成')+` ${geometry.width} × ${geometry.height}`+
    ` → Steppe ${geometry.renderWidth} × ${geometry.renderHeight} → `+tr('出力')+` ${frame.width} × ${frame.height}`:geometryError;
  const sizeNote=$('x2Size'),x2=s.schedule===x2Schedule;
  sizeNote.hidden=steppe||!frame||(!x2&&frame.renderWidth===frame.width&&frame.renderHeight===frame.height);
  if(!sizeNote.hidden){
    const g=s.mode==='still'?null:videoGeometry(s,frame);
    sizeNote.textContent=tr('内部生成 ')+(g?.width??frame.renderWidth)+' × '+(g?.height??frame.renderHeight)+(x2?tr('（X2で2倍）'):'');
    sizeNote.title=g?tr('映像ラテント（幅 × 高さ × 時間）')+' '+g.latent.join(' × '):'';
  }
  $('aspectInfo').hidden=!s.aspect;
  $('aspectInfo').textContent=s.aspect?tr('素材 ') + s.aspect.width+' × '+s.aspect.height:'';
}
async function useAspect(s,id,area,automatic){
  const [w,h]=await mediaSize(lookupAsset(id));
  if(automatic&&(!s.followRatio||ratioAsset(s)!==id))return;
  const frame=automatic&&s.mode!=='still'?sourceVideoFrame(w,h,s.megapixels,videoGrid(s)):null;
  const [width,height]=frame?[frame.width,frame.height]:dimensions(w,h,area/1e6,s.schedule===x2Schedule?x2Grid:32);
  if(Math.max(width,height)>16384)throw Error(tr('長辺が大きすぎます。小さいサイズを指定してください。'));
  Object.assign(s,{width,height,aspect:{id,width:w,height:h}});
  if(!automatic)s.followRatio=false;
  if(s===active()){fillSizes();aspectChoices();}persist();
}
function lookupAsset(id){const a=assets.get(id);if(!a)throw Error(tr('素材が見つかりません。'));return a;}
function ratioAsset(s){
  if(s.mode!=='still')return videoAspectSource(s,assets);
  return (s.shelfRatio&&assets.has(s.ratioAsset)||assigned(s).includes(s.ratioAsset))?s.ratioAsset:assigned(s)[0];
}
async function followAspect(s,required=false){
  const id=ratioAsset(s);
  if(!id){delete s.aspect;if(required)throw Error(locale()==='ja'?'「'+runName(s)+'」に比率を引き継ぐ素材を配置してください。':'Assign media to “'+runName(s)+'” to match its aspect ratio.');if(s===active())aspectChoices();return;}
  await useAspect(s,id,s.megapixels?s.megapixels*1e6:s.ratioArea||s.width*s.height,true);
}
function belongs(j,s){return j.shotId===s.id&&(!j.projectId||j.projectId===project.projectId);}
function clockText(ms){const t=Math.floor(Math.max(0,ms)/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');}
let historyFormat;
function historyFormats(){
  if(historyFormat?.language!==locale()){
    historyFormat={
      language:locale(),
      date:new Intl.DateTimeFormat(locale(),{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'}),
      seconds:new Intl.NumberFormat(locale(),{minimumFractionDigits:1,maximumFractionDigits:1})
    };
  }
  return historyFormat;
}
function generationTime(j){
  if(j.state!=='done'||j.mode==='sequence'||!Number.isFinite(j.started)||!Number.isFinite(j.ended)||j.ended<j.started)return '';
  const seconds=(j.ended-j.started)/1000;
  return historyFormats().seconds.format(seconds)+tr(' 秒');
}
function queueCounts(){
  const running=queue.filter(j=>j.state==='running').length;
  return {running,waiting:queue.length-running};
}
function queueCaption(running,waiting){
  return tr('実行中')+' '+running+' · '+tr('待機')+' '+waiting;
}
async function cancelJob(id){
  if(!id||cancelling.has(id))return;
  cancelling.add(id);drawProgress();
  try{await api('/jobs/'+id+'/cancel',{});}
  finally{
    try{await refresh();}
    finally{cancelling.delete(id);drawProgress();}
  }
}
function drawProgress(){
  const j=queue.find(j=>j.state==='running'),{running,waiting}=queueCounts();
  progressJob=j;
  livePreview?.update(j);
  const bar=$('phaseBar'),total=tr('キュー')+' '+queue.length,breakdown=queueCaption(running,waiting);
  if($('queueTotal').textContent!==total)$('queueTotal').textContent=total;
  if($('queueBreakdown').textContent!==breakdown)$('queueBreakdown').textContent=breakdown;
  $('cancelCurrent').disabled=!j||cancelling.has(j.id);
  $('cancelCurrent').title=(j?runName(j)+'\n':'')+tr('実行中の1件だけを中止します。待機中のショットは順番に生成します。');
  if(!j){const last=jobs.find(x=>x.ended&&x.projectId===project.projectId);bar.max=last?.live?.total||1;bar.value=last?.live?.current??(last?.state==='done'?1:0);bar.title=last?.live?tr('Telaの実ステップ'):'';$('phaseName').textContent=waiting?tr('生成待ち'):last?runName(last)+'　'+states()[last.state]+(last.live?'　'+last.live.current+' / '+last.live.total:''):tr('待機中');$('elapsed').textContent=tr('経過 ')+(last?.started?clockText(last.ended-last.started):'—');return;}
  const stage=j.observed;
  $('phaseName').textContent=runName(j)+'　'+(j.mode==='sequence'?tr('動画を連結中'):tr(j.live?.label)||(stage?.phase>1?tr(stage.label):j.preview?tr('映像を生成中'):tr(j.backendStage))||tr(stage?.label)||tr('モデル読込'));
  if(stage?.continuum){const c=stage.continuum,steps=c.total||j.steps;bar.max=c.chunks*steps;bar.value=((c.chunk-1)*steps)+(c.assembled?steps:c.current);$('phaseName').textContent=runName(j)+'　'+(locale()==='ja'?'チャンク ':'Chunk ')+c.chunk+'/'+c.chunks+' · '+(c.assembled?tr('出力仕上げ'):c.current+' / '+steps);}
  else if(Number.isFinite(j.apiProgress?.percent)){bar.max=100;bar.value=j.apiProgress.percent;bar.title=tr('Telaの進捗');$('phaseName').textContent+='　'+j.apiProgress.percent+'%';}
  else if(j.live){bar.max=j.live.total;bar.value=j.live.current;bar.title=tr('Telaの実ステップ');$('phaseName').textContent+='　'+j.live.current+' / '+j.live.total;}
  else if(stage?.phase>1){bar.max=stage.phases;bar.value=stage.phase-1;bar.title=tr('完了した工程数（全')+stage.phases+tr('工程）');}
  else{bar.removeAttribute('value');bar.title=tr('処理中');}
  drawElapsed();
}
function drawElapsed(){
  if(!progressJob)return;
  const elapsed=tr('経過 ')+clockText(Date.now()-(progressJob.started||progressJob.created));
  if($('elapsed').textContent!==elapsed)$('elapsed').textContent=elapsed;
}
function line(box,label,value){const row=el('div','dataLine');row.append(el('strong','',label),el('span','',value??tr('記録なし')));box.append(row);}
function peakVramText(peak){
  return peak.devices.map(gpu=>'GPU '+gpu.index+' · '+(gpu.usedMiB/1024).toFixed(2)+' GiB').join(' / ');
}
function componentLine(box,label,entry,choice,settingsRecorded){
  const {file,target,status}=entry||{};
  const source=choice||entry?.selection==='manual'?tr('手動指定'):settingsRecorded||entry?.selection==='auto'?tr('自動選択'):tr('選択方法の記録なし');
  const states={decoded:tr('デコードを確認'),encoded:tr('エンコードを確認'),resolved:tr('起動時の選択'),fromArgs:tr('実行引数とTelaの既定値'),cached:tr('キャッシュを再利用'),specified:tr('指定値')};
  if(status==='unused'){line(box,label,tr('この出力には未使用'));return;}
  const note=states[status]||tr('ファイル名の記録なし');
  const [open,close]=locale()==='ja'?['（','）']:[' (',')'];
  line(box,label,(file?file+' · ':'')+source+open+note+close+(target&&target!==file?tr('\nリンク先　')+target:''));
}
async function takeDetails(j){
  const d=await api('/jobs/'+j.id+'/details'),box=$('takeInfo'),s=d.shot;
  box.replaceChildren();box.append(el('h3','',runName(j)));
  if(d.error)line(box,tr('エラー'),message(d.error));
  if(d.outputAvailable===false)box.append(el('p','',tr('出力ファイルなし')));
  if(d.chainSource){
    const from=jobs.find(row=>row.id===d.chainSource);
    line(box,tr('前の最終フレーム'),[assets.get(d.chainFrame?.id)?.name||from&&runName(from),d.chainSource].filter(Boolean).join(' · '));
  }
  if(s.videoAction){
    const action=s.videoAction,source=jobs.find(item=>item.id===action.source);
    line(box,tr('元動画'),source?runName(source)+' · '+historyFormats().date.format(source.created):action.source);
    line(box,tr('処理'),tr(action.kind==='dub'?'音声再生成':'動画延長'));
    if(action.kind==='extend')line(box,tr('引き継ぎ'),bridgeLabel(action));
    line(box,tr('生成区間／保存結果'),action.renderFrames+' f / '+action.outputFrames+' f');
  }
  if(j.mode!=='sequence'){
    line(box,tr('保存先'),d.exported||d.outputPath);if(d.exportError)line(box,tr('追加保存エラー'),message(d.exportError));box.append(button(tr('保存先を開く'),guarded(()=>api('/jobs/'+j.id+'/folder',{}))));line(box,tr('生成方式'),d.backend==='comfy'?(d.continuation|| (d.shot.schedule===dwdSchedule?'pi-H3 DWD 1.5':'piFlow X2-Stream')):d.backend==='serve'?tr('モデルを常駐（tela serve）'):tr('ショットごとに起動'));
    if(d.backend==='comfy')line(box,locale()==='ja'?'エンジン':'Engine',locale()==='ja'?'過去のComfyUI生成':'Legacy ComfyUI generation');
    if(d.runtime)line(box,locale()==='ja'?'使用エンジン':'Engine executable',d.runtime);
    if(d.continuumBuild)line(box,locale()==='ja'?'エンジンのビルド':'Engine build',d.continuumBuild);
    if(d.continuation)line(box,tr('長尺方式'),tr(d.continuation));
    if(d.continuationReason)line(box,tr('長尺方式'),tr(d.continuationReason));
    if(d.continuationReport)line(box,tr('チャンクの実行記録'),d.continuationReport);
    if(d.residency)line(box,tr('常駐エンジン'),d.residency.reloaded?tr('VRAM解放後に再読み込み'):d.residency.reused?tr('起動済みのモデルを再利用'):tr('初回起動 ')+(d.residency.startupMs/1000).toFixed(1)+tr(' 秒'));
    if(d.backend==='comfy'){
      const record=d.comfy;
      if(record){
        if(s.schedule===dwdSchedule){
          const p=record.profile;
          line(box,tr('サンプラー／スケジュール'),p.sampler+' / '+p.schedule+' · '+p.steps+tr('ステップ'));
          line(box,tr('pi-Flow設定'),'raw t '+p.minRawT+'–'+p.maxRawT+tr(' · 最終ステップ倍率 ')+p.lastStepScale);
          line(box,tr('映像／音声Shift'),p.shiftVideo+'／'+p.shiftAudio);
          line(box,tr('密なAttention（設定）'),record.attention?.kitchenFallback?tr('PyTorch（Comfy Kitchenを使用できなかったため）'):p.denseAttention==='pytorch attention'?'PyTorch':'Comfy Kitchen INT8');
          line(box,'Sol Attention',p.sparseAttention==='off'?tr('オフ'):p.tau+' · '+Math.round(p.startPercent*100)+'–'+Math.round(p.endPercent*100)+'%'+(record.attention?.solObserved?tr('（ログで実行を確認）'):tr('（実行ログでの確認なし）')));
        }else if(record.attention){
          line(box,tr('Attentionの選択'),tr(x2AttentionLabels[record.attention.requested]));
          line(box,tr('実際のAttention'),tr(x2AttentionLabels[record.attention.actual]));
        }
        line(box,tr('実行ワークフロー'),tr(record.workflow));
        if(record.reused!==undefined)line(box,tr('常駐プロセス'),record.reused?tr('ComfyUIを再利用'):tr('ComfyUIを初回起動'));
        const weights=record.weights;
        savedCheckpoint(box,tr('生成モデル'),weights.model,d.checkpointFile);
        if(record.profile){
          line(box,tr('pi-H3バージョン'),record.profile.version);
          if(s.schedule===x2Schedule&&record.profile.sampler){
            const p=record.profile;
            line(box,tr('サンプラー／スケジュール'),p.sampler+' / '+p.schedule+' · '+p.steps+tr('ステップ'));
            line(box,tr('pi-Flow設定'),'raw t '+p.minRawT+'–'+p.maxRawT+tr(' · 最終ステップ倍率 ')+p.lastStepScale);
            line(box,tr('映像／音声Shift'),p.shiftVideo+'／'+p.shiftAudio);
          }
        }
        line(box,tr('pi-H3アダプター'),weights.adapter+' × '+weights.adapterStrength);
        line(box,tr('テキストエンコーダー'),weights.textEncoder);
        line(box,tr('動画VAE（エンコード）'),weights.encodeVae);
        if(s.schedule===dwdSchedule)line(box,tr('動画デコード'),record.profile.decoder);
        else line(box,tr(s.schedule===longSchedule?'動画VAE（デコード）':'動画VAE（X2デコード）'),weights.decodeVae);
        if(record.continuationReport){const details=el('details'),title=el('summary','',tr('チャンクの実行記録'));
          details.append(title,el('pre','',record.continuationReport));box.append(details);}
        if(weights.audioVae)line(box,tr('音声VAE'),weights.audioVae);
        line(box,tr('生成解像度'),(record.renderWidth??(s.schedule===x2Schedule?s.width/2:s.width))+' × '+(record.renderHeight??(s.schedule===x2Schedule?s.height/2:s.height)));
        line(box,tr('出力解像度'),record.width+' × '+record.height+' · '+record.frames+' f');
      }
    }else{
    const dwd=s.schedule===dwdSchedule,x2=s.schedule===x2Schedule,long=s.schedule===longSchedule;
    line(box,tr('モデルフォルダー'),s.engineConfig?.modelRoot);savedCheckpoint(box,tr('指定モデル'),dwd||x2||long?d.model:s.model,d.checkpointFile);
    if(!x2&&!long){for(const l of s.extraLoras||[])line(box,tr('追加LoRA'),l.file+' × '+l.strength+' ('+tr(l.method)+')');line(box,tr('指定LoRA'),s.lora?s.lora+' × '+(s.strength??1)+' ('+(s.method||'branch')+')':tr('なし'));}
    if(x2||long)line(box,tr('pi-H3アダプター'),d.lora+' × '+(presetValues(s).weights?.adapterStrength??1));
    for(const [label,entry,choice] of componentRows(d))componentLine(box,label,entry,choice,!!s.engineConfig);
    if(dwd&&d.componentHistory?.['dwd-adapter']?.status==='decoded')line(box,tr('動画デコード'),'DWD 1.5');
    if(j.live)line(box,tr('実ステップ'),j.live.current+' / '+j.live.total);
    if(j.apiProgress)line(box,tr('Telaの進捗'),[Number.isFinite(j.apiProgress.percent)?j.apiProgress.percent+'%':'',Number.isFinite(j.apiProgress.elapsed)?j.apiProgress.elapsed.toFixed(2)+tr(' 秒'):''].filter(Boolean).join(' · '));
    if(s.keyframes?.length)line(box,tr('中間キーフレーム'),s.keyframes.map(pin=>pin.frame+' · '+(assets.get(pin.id)?.name||pin.id)).join('\n'));
    for(const mod of s.refmods||[])line(box,'RefMod',mod.file+' × '+(mod.strength??1)+' · '+(mod.copies??1));
    if(s.edit)line(box,s.edit.facefix?'FaceFix':tr('部分再生成'),(assets.get(s.edit.mask)?.name||s.edit.mask)+' · '+s.edit.denoise);
    line(box,tr('ロード確認 · モデル'),d.observed?.model);line(box,tr('ロード確認 · LoRA'),d.observed?.lora||(j.live?tr('実ステップ表示ではCLIの個別ロードログが省略されます。'):tr('記録なし')));
    if(!d.componentHistory?.['video-vae-decode']?.file&&d.observed?.vae)line(box,tr('デコードVAE'),d.observed.vae);
    if(s.mode==='ref'){
      const codec=d.observed?.codecOpsd,requested=s.refTokens||'full';
      line(box,tr('参照トークン'),requested==='full'?tr('すべて'):requested==='codec'?'CodecOPSD':'PCRG');
      if(d.referenceLora){
        const {file,resolvedFile,strength}=d.referenceLora;
        savedCheckpoint(box,tr('参照LoRA'),file,d.referenceLora);
        if(resolvedFile&&resolvedFile!==file)line(box,tr('参照先'),resolvedFile);
        line(box,tr('強度'),String(strength));
      }
      if(requested==='codec'){
        line(box,tr('参照間引き'),tr(codec?'適用確認':'未確認'));
        if(codec){
          line(box,tr('参照画像トークン'),codec.imageKept+' / '+codec.imageTotal);
          line(box,tr('ガイド動画トークン'),codec.guideKept+' / '+codec.guideTotal);
        }
      }
    }
    line(box,tr('GPU・演算精度'),d.observed?.gpu);
    if(d.attention){
      const a=d.attention;
      const reason={size:tr('（生成サイズに応じて自動切替）'),steps:tr('（1ステップのため自動切替）'),fallback:tr('（TelaがDenseに切替）')};
      let used=tr('未確認');
      if(a.actual==='spark')used='Spark'+(a.sparse?' · '+a.sparse:'');
      else if(a.actual==='dense')used='Dense'+(a.dense?' · '+a.dense:'')+(reason[a.fallbackReason??a.evidence]??'');
      else if(a.evidence==='fallback')used=tr('Denseへの切替あり（Sparkの併用は未確認）');
      line(box,tr('実行時のAttention'),used);
      if(a.sparkSteps!==undefined)line(box,tr('Attentionの実行ステップ'),'Dense '+a.denseSteps+' / Spark '+a.sparkSteps);
      const requestedPrecision={fp4:'FP4',int8:'Dense INT8'}[a.precision]||tr('精度は自動');
      line(box,tr('指定したAttention'),(a.sparkRequested?tr('Spark自動'):tr('Denseを指定'))+' · '+requestedPrecision);
    }
    const option=name=>{
      const i=d.args?.indexOf(name)??-1;
      return i<0?undefined:d.args[i+1];
    };
    if(option('--remake')==='on')line(box,'Viggle Remake',tr('オン'));
    if(d.controlModel){
      savedCheckpoint(box,tr('制御モデル'),d.controlModel.file,d.controlModel);
      if(d.controlModel.resolvedFile!==d.controlModel.file)line(box,tr('参照先'),d.controlModel.resolvedFile);
      const c=s.controlNet;
      line(box,tr('制御画像・動画'),assets.get(c.media)?.name||c.media);
      line(box,tr('強度・適用範囲'),c.strength+' · '+c.start+' – '+c.end);
    }
    for(const [flag,label] of [['--encode-cache','エンコード再利用'],['--preload-codecs','コーデック常駐'],
      ['--residency','DiT配置'],['--refiner-residency','Refiner配置'],['--spill-dir','ディスク退避先']]){
      const value=option(flag);
      if(value!==undefined)line(box,tr(label)+' · '+tr('指定値'),tr(({on:'オン',off:'オフ',park:'RAM退避',keep:'VRAM保持',host:'RAM'})[value]||value));
    }
    if(option('--spark-warmup')!==undefined){
      const reuse=option('--spark-reblock-reuse');
      const items=['Warmup '+option('--spark-warmup'),'Top-K '+option('--spark-topk'),tr('最小トークン数')+' '+option('--spark-min-rows')];
      if(reuse)items.push(tr('ブロック再利用')+' '+tr(reuse==='on'?'オン':'オフ'));
      line(box,tr('Spark設定'),items.join(' · '));
    }
    const spectral=d.observed?.spectral;
    if(spectral){
      const [mode,...params]=spectral.requested.split(':');
      const setting=tr({on:'標準',speed:'高速',off:'オフ'}[mode]??mode);
      const detail=params.length===2?'Delta '+params[0]+' · '+tr('最小倍率')+' '+params[1]:params[0];
      line(box,tr('Spectral指定'),[setting,detail].filter(Boolean).join(' · '));
      if(spectral.actual!=='off')line(box,tr('Spectral実行'),tr({active:'適用確認',bypassed:'縮小なし'}[spectral.actual]??'未確認'));
      if(spectral.stages.length)line(box,tr('内部解像度の推移'),spectral.stages.map(r=>r.width+' × '+r.height).join(' → '));
      // The transition is logged after the zero-based sampler step completes.
      if(spectral.changes?.length)line(box,tr('解像度切替時の完了ステップ数'),spectral.changes.map(i=>i+1).join(' / '));
      if(spectral.refScales.some(scale=>scale<1))line(box,tr('参照倍率'),spectral.refScales.map(scale=>scale+'×').join(' → '));
      if(spectral.cacheDisabled)line(box,tr('キャッシュ自動解除'),'Spectral Tracing');
    }
    const qkvArg=d.args?.indexOf('--qkv-chunk')??-1;
    const qkvUsed=d.observed?.qkvChunk;
    if(qkvArg>=0||qkvUsed!==undefined){
      const qkvLabel=value=>{
        if(value==='off'||value===0)return tr('オフ');
        if(value==='on')return tr('オン');
        if(!value||value==='auto')return tr('自動');
        return tr('オン')+' · '+value;
      };
      line(box,tr('指定したQKV分割'),qkvLabel(qkvArg>=0?d.args[qkvArg+1]:'auto'));
      line(box,tr('実行時のQKV分割'),qkvUsed===undefined?tr('未確認'):qkvLabel(qkvUsed));
    }
    const sampler=d.args?.indexOf('--sampler');
    if(sampler>=0)line(box,tr('サンプラー'),samplerLabel(d.args[sampler+1]));
    if(sampler>=0||dwd||x2||long)line(box,tr('スケジューラー'),scheduleLabel(scheduleFor(s)));
    const shift=d.args?.indexOf('--shift');
    if(shift>=0)line(box,'Shift',d.args[shift+1]);
    if(s.mode!=='still'&&s.audio){
      const source=s.audio==='external'?assets.get(s.sound)?.name:s.audio==='forced'?tr('参照素材の音声'):
        s.audio==='none'?tr('音声なし'):generatedAudioLabel(s.audioPreset);
      line(box,tr('音声'),source);
      const range=audioRange(s);
      if(range)line(box,tr('音声の固定範囲'),range.startMs/1000+' – '+range.endMs/1000+' s');
      if(typeof d.speechClarityApplied==='boolean')line(box,tr('音声補正'),tr(d.speechClarityApplied?'オン':'オフ'));
    }
    for(const k of ['first','last']){const id=endpointImage(s,k);if(id)line(box,tr(k==='first'?'開始画像':'終了画像'),assets.get(id)?.name||tr('素材が見つかりません'));}
    if(hasAnchors(s)&&s.keyframeUntil)line(box,tr('キーフレーム解除（σ）'),String(s.keyframeUntil));
    for(const id of s.mode==='fl'?[]:s.refs||[]){
      const a=assets.get(id);if(!a)continue;
      if(a.kind==='audio'&&s.audio==='generate')line(box,tr('参照音声'),a.name);
      if(a.kind!=='audio')line(box,tr('参照方法'),a.name+' · '+tr(referenceOnly(s,id)?'テキストのみ':'映像＋テキスト'));
    }
    if(x2){
      const p=presetValues(s);line(box,tr('pi-Flow設定'),'raw t '+p.minRawT+'–'+p.maxRawT+tr(' · 最終ステップ倍率 ')+p.lastStepScale);
    }
    if(d.requestedSize&&(d.requestedSize.width!==s.width||d.requestedSize.height!==s.height))line(box,tr('指定寸法'),d.requestedSize.width+' × '+d.requestedSize.height);
    for(const f of d.referenceFrames??[])line(box,tr('参照画像の内部寸法'),f.width+' × '+f.height);
    if(x2&&d.geometry)line(box,tr('生成解像度'),d.geometry.width+' × '+d.geometry.height);
    if(d.upscale?.steps){
      const a=d.upscale;
      line(box,tr('アップスケール'),'Steppe '+(a.scale??2)+'× · '+a.steps);
      line(box,tr('内部生成'),a.input.join(' × '));
      if(a.decoded)line(box,'Steppe',a.decoded.join(' × '));
      line(box,'Steppe',a.resolvedFile||a.file);
      line(box,tr('Steppeの処理時間'),(a.elapsedMs/1000).toFixed(2)+tr(' 秒'));
    }
    if(d.sourceFrame){
      const {renderWidth,renderHeight}=d.sourceFrame;
      if(s.aspect?.id)line(box,tr('参照した素材寸法'),s.aspect.width+' × '+s.aspect.height);
      if(!d.upscale?.steps&&(renderWidth!==s.width||renderHeight!==s.height))line(box,tr('生成時の寸法'),renderWidth+' × '+renderHeight+tr('（端の余白を出力時に除去）'));
    }
    line(box,tr('出力'),s.width+'×'+s.height+' · '+(j.mode==='still'?tr('静止画'):s.frames+' f'));
    }
    if(d.geometry)line(box,tr('映像ラテント（幅 × 高さ × 時間）'),d.geometry.latent.join(' × '));
    if(j.mode!=='still'&&Number.isFinite(s.requestedSeconds))line(box,tr('目標秒数'),s.requestedSeconds+tr(' 秒'));
    line(box,tr('ステップ / シード'),s.steps+' / '+(d.seed??(s.seed===-1?tr('ランダム（実行値は未記録）'):s.seed)));
    line(box,tr('プロンプト'),s.prompt);
  }else line(box,tr('使用したテイク'),(d.sourceIds||[]).join('\n'));
  const duration=generationTime(d);
  if(duration)line(box,tr('生成時間'),duration);
  else if(d.started)line(box,tr('実行経過'),clockText((d.ended||Date.now())-d.started));
  if(d.peakVram?.devices?.length)line(box,tr('ピークVRAM（GPU全体）'),peakVramText(d.peakVram)+' · '+d.peakVram.intervalMs+' ms');
  if(d.observed?.renderMs)line(box,tr('Tela処理時間'),(d.observed.renderMs/1000).toFixed(1)+tr(' 秒'));
  const stages=d.observed?.stageSeconds;
  if(stages)line(box,tr('エンコード／DiT／VAE'),[stages.encode,stages.dit,stages.vae].map(t=>t.toFixed(2)+tr(' 秒')).join(' / '));
  if(d.observed?.enginePeakGiB!=null)line(box,tr('ピークVRAM（Tela報告値）'),d.observed.enginePeakGiB.toFixed(2)+' GiB');
  const {preparation,finishMs,blocks,promptCache}=d.observed??{};
  if(preparation&&finishMs!=null)line(box,tr('素材準備／出力処理'),[preparation.ms,finishMs].map(t=>(t/1000).toFixed(3)+tr(' 秒')).join(' / '));
  if(preparation?.imagesReused)line(box,tr('変換済み画像の再利用'),String(preparation.imagesReused));
  const parts=d.observed?.encodeParts;
  if(parts){
    // Tela logs placeholder states for absent sheets, guides and sounds.
    const names={prompt:'プロンプト',sheet:'参照画像',guide:'参照動画',sound:'音声',keyframes:'キーフレーム'};
    const activeParts=new Set(['prompt','keyframes']);
    for(const id of s.refs||[]){
      const kind=assets.get(id)?.kind;
      if(kind==='image')activeParts.add('sheet');
      if(kind==='video')activeParts.add('guide');
      if(kind==='audio')activeParts.add('sound');
    }
    if(s.audio==='external'||s.audio==='forced')activeParts.add('sound');
    const status=Object.entries(parts).filter(([key])=>activeParts.has(key)).map(([key,{hits,total}])=>
      tr(names[key])+' · '+(total>1?hits+' / '+total:tr(hits?'再利用':'新規計算'))+
      (key==='prompt'&&d.observed.promptDiskHit?' ('+tr('ディスク')+')':''));
    line(box,tr('エンコード再利用（実績）'),status.join('\n'));
  }else if(promptCache)line(box,tr('プロンプトキャッシュ'),tr(promptCache==='hit'?'再利用':'新規計算'));
  else if(s.performance?.encodeCache)line(box,tr('エンコード再利用（実績）'),tr('未確認'));
  if(blocks)line(box,tr('DiTブロック（常駐／転送）'),blocks.resident+' / '+blocks.streamed);
  if(d.observed?.codecDiskFallback)line(box,tr('コーデック読込'),tr(d.observed.codecDiskFallback==='host_ram_insufficient'?'ディスク（RAM不足）':'ディスク'));
  if(d.observed?.heapParks>0)line(box,tr('VRAM退避回数'),String(d.observed.heapParks));
  if(d.args?.length){const details=el('details');details.append(el('summary','',tr('実行引数')),el('pre','',JSON.stringify(d.request?{args:d.args,request:d.request}:d.args,null,2)));box.append(details);}
  if(j.mode!=='sequence'&&belongs(j,active())){
    if(s.videoAction){
      box.append(button(tr('設定を変更して再実行'),guarded(async()=>{
        const source=jobs.find(item=>item.id===s.videoAction.source);
        if(!source||!hasResult(source))throw Error(tr('生成結果が見つかりません。'));
        await openVideoAction(source,s.videoAction.kind,s);
        $('takeDialog').close();
      })));
    }
    box.append(button(tr('この設定を復元'),()=>{const target=active();const {id,projectId,adopted,modeChoices,videoAction,livePreview,...fields}=migrateX2Shot(s);
      if(target.mode!==s.mode)delete target.adopted;
      for(const key of ['keyframes','windows','windowPrompt','refWindows','refmods','customSigmas','performance','spark','edit','firstForRef','lastForRef','audioRange','promptOnly','keyframeUntil','remake','controlNet'])delete target[key];
      for(const key of ['requestedSeconds','chunked','manualWeights','extraLoras','method','mask','sound','audioPreset','speechClarity','refTokens','codecLora','refMegapixels','ratioAsset','shelfRatio','ratioPreset','megapixels','negative','sampler','schedule','videoShift','audioShift','presetSettings','x2Attention','upscale','steppeScale','cfg','crf','engineConfig','customTitle','copyCount'])delete target[key];Object.assign(target,{strength:1,autoImageSize:false,followRatio:false,aspect:null},fields);target.schedule=scheduleFor(target);target.engineConfig=libraryFor(target,true);Object.assign(target,relocateModelLibrary(target,cfg.preferences.retiredModelRoots,cfg.paths.defaultModels));if(d.seed!==undefined)target.seed=d.seed;
      if(target.schedule===longSchedule&&!target.presetSettings?.longBackend)target.presetSettings={...target.presetSettings,longBackend:'tela'};
      target.budget=explicitVramBudget(target.budget,defaultBudget());
      persist();drawEditor();$('takeDialog').close();notice(tr('ショットの生成設定を復元しました。'));}));
  }
  $('takeDialog').showModal();
}
const historyComparison=createHistoryComparison($('historyDialog'),drawHistory,
  (pair,signal)=>api('/api/compare-videos',pair,signal),()=>timeline.pause());
async function regenerateTake(j,control){
  control.disabled=true;
  clearGenerationError();
  try{
    const {shot,seed}=await api('/jobs/'+j.id+'/details');
    const [id]=await api('/api/jobs',[{...shot,budget:explicitVramBudget(shot.budget,defaultBudget()),seed:seed??shot.seed}]);
    logId=id;
    notice(tr('1 ショットをキューに追加しました。'));
    await refresh();
  }finally{control.disabled=false;}
}
async function removeHistory(j,control){
  if(!cfg.canRemoveHistory)throw Error(tr('履歴の削除にはStudioの再起動が必要です。'));
  const target=runName(j)+' · '+historyFormats().date.format(j.created);
  if(!confirm(target+'\n'+tr('履歴から削除しますか？ 出力ファイル、元の素材、ショットの割り当ては残ります。')))return;
  control.disabled=true;
  try{
    await api('/jobs/'+j.id+'/remove-history',{});
    await refresh();
  }finally{control.disabled=false;}
}
function runningPercent(j){
  return Number.isFinite(j.apiProgress?.percent)?' · '+j.apiProgress.percent+'%':'';
}
function drawHistory(refreshOnly=false){
  if(!$('historyDialog').open)return;
  const s=active(),scope=$('scope').value;
  const queueView=scope==='queue';
  $('historyTitle').textContent=tr(queueView?'生成キュー':'生成履歴');
  const items=queueView?queue:jobs.filter(j=>scope==='missing'?j.outputAvailable===false:j.outputAvailable!==false&&(scope==='all'||belongs(j,s)));
  historyComparison.beforeDraw(jobs,items);
  const box=$('jobs'),saved=new Map(),cards=[];
  // Completed cards keep their focus, thumbnail and comparison button during a queue update.
  // Scope, language, project and comparison-mode changes still draw their own controls.
  if(refreshOnly===true){
    for(const card of box.children)if(card.dataset.result)saved.set(card.dataset.result,card);
  }
  box.classList.toggle('queueView',queueView);
  const {running,waiting}=queueCounts();
  $('jobCount').textContent=itemCount(items.length)+(queueView?' · '+queueCaption(running,waiting):'');
  if(!items.length)cards.push(el('p','empty',tr(queueView?'キューは空です。':scope==='missing'?'出力ファイルがない履歴はありません。':'生成結果はここに自動保存されます。')));
  for(const [index,j] of items.entries()){
    const available=hasResult(j),existing=available&&saved.get(j.id);
    if(existing&&existing.classList.contains('used')===(s.adopted===j.id)){
      cards.push(existing);
      continue;
    }
    const card=el('article','resultCard');
    if(available)card.dataset.result=j.id;
    if(queueView)card.append(el('strong','queuePosition',String(index+1)));
    else if(j.outputAvailable!==false){
      const picture=button('',guarded(async()=>{logId=j.id;
        if(available){timeline.pause();preview('job',j.id);$('historyDialog').close();}else{$('logs').open=true;await loadLog();}}),runName(j)+tr('をプレビュー'));
      if(available){const img=el('img');img.alt=runName(j);img.loading='lazy';img.src='/jobs/'+j.id+'/thumbnail';picture.append(img);}else picture.textContent=states()[j.state];
      card.append(picture);
    }
    const status=j.outputAvailable===false?tr('出力ファイルなし'):available?tr('保存済み'):states()[j.state];
    const info=el('small','',historyFormats().date.format(j.created)+' · '+status);
    if(j.error)info.title=message(j.error);
    if(j.state==='running'){
      const percent=el('span','',runningPercent(j));
      percent.id='progress-'+j.id;
      info.append(percent);
    }
    const heading=el('div','resultHeading'),title=el('strong','',runName(j));
    title.title=title.textContent;heading.append(title);
    const specs=[];
    if(j.width&&j.height)specs.push(j.width+' × '+j.height);
    if(j.steps&&j.mode!=='sequence')specs.push(stepLabel(j.steps));
    if(specs.length)heading.append(el('small','',specs.join(' · ')));
    card.append(heading,info);
    const duration=generationTime(j);
    if(duration){
      const time=el('small','resultTime',tr('生成時間')+' '+duration);
      time.title=tr('生成開始から出力保存まで');
      card.append(time);
    }
    if(j.peakVram?.devices?.length){
      const peak=el('small','resultTime',tr('ピークVRAM')+' '+peakVramText(j.peakVram));
      peak.title=tr('GPU全体の使用量を250ミリ秒間隔で計測した最大値です。他のアプリの使用量も含みます。');
      card.append(peak);
    }
    const controls=el('div','takeControls');
    if(queueView)controls.append(button(tr('ログ'),guarded(async()=>{logId=j.id;$('logs').open=true;await loadLog();})));
    if(available&&belongs(j,s)&&j.mode===s.mode){const used=s.adopted===j.id;
      controls.append(button(used?tr('使用を解除'):tr('ショットで使用'),()=>{if(used)delete s.adopted;else s.adopted=j.id;persist();drawEditor();previewShot();}));if(used)card.classList.add('used');}
    if(j.state==='done'&&j.mode!=='sequence')controls.append(button(tr('再生成'),guarded(event=>regenerateTake(j,event.currentTarget)),tr('この履歴の設定とシードでキューに追加')));
    controls.append(button(tr('詳細'),guarded(()=>takeDetails(j))));
    if(available){
      const edits=el('div','takeEdits');
      if(j.mode!=='still'){
        edits.append(button(tr('動画延長'),guarded(()=>openVideoAction(j,'extend')),tr('動画の末尾から続きを生成し、元の動画とつないで別に保存します。')),
          button(tr('音声再生成'),guarded(()=>openVideoAction(j,'dub')),tr('映像をそのまま残し、プロンプトから音声だけを作り直します。')));
      }
      if(j.mode!=='sequence')edits.append(button(tr('部分再生成'),guarded(()=>openPartialEdit(j)),tr('マスクで指定した箇所を再生成します。')));
      controls.append(edits);
      const a=el('a','',tr('ダウンロード'));a.href='/jobs/'+j.id+'/result';a.download=runName(j)+(j.mode==='still'?'.png':'.mp4');controls.append(a);
    }else if(['running','waiting'].includes(j.state))controls.append(button(tr(j.state==='waiting'?'取り消し':'中止'),guarded(()=>cancelJob(j.id))));
    if(!['running','waiting'].includes(j.state)){
      const remove=button(tr('履歴から削除'),guarded(event=>removeHistory(j,event.currentTarget)),
        tr('履歴の一覧から削除します。出力ファイルと元の素材は残ります。'));
      remove.className='removeHistory';
      controls.append(remove);
    }
    card.append(controls);historyComparison.add(j,card);cards.push(card);
  }
  if(!saved.size)box.replaceChildren(...cards);
  else{
    const keep=new Set(cards);
    for(const child of [...box.children])if(!keep.has(child))child.remove();
    let cursor=box.firstChild;
    for(const card of cards){
      if(card===cursor)cursor=cursor.nextSibling;
      else box.insertBefore(card,cursor);
    }
  }
  historyComparison.sync();
}
function uses(s,id){return [s.first,s.last,s.sound,s.mask,s.controlNet?.media,s.edit?.mask,...s.refs,...(s.keyframes||[]).map(pin=>pin.id)].includes(id);}
function clearAsset(id){
  for(const s of project.shots){
    if(s.sound===id)s.sound='';if(s.mask===id)s.mask='';if(s.first===id)s.first='';if(s.last===id)s.last='';s.refs=s.refs.filter(x=>x!==id);resolveAutoMode(s);
    if(s.keyframes)s.keyframes=s.keyframes.filter(pin=>pin.id!==id);
    if(s.refWindows)delete s.refWindows[id];
    if(s.edit?.mask===id)delete s.edit;
    if(s.controlNet?.media===id)s.controlNet.media='';
    if(s.aspect?.id===id)delete s.aspect;if(s.ratioAsset===id)delete s.ratioAsset;
  }
  if(assetId===id)assetId=null;
}
function openMedia(only){
  const box=$('mediaRows');box.replaceChildren();
  for(const a of assets.values()){
    if(only&&a.id!==only)continue;
    const block=el('article','mediaEntry'),use=project.shots.filter(s=>uses(s,a.id));
    block.append(el('strong','',a.name),el('small','',use.length?tr('使用中 · ')+use.map(runName).join(locale()==='ja'?'、':', '):tr('このプロジェクトでは未配置')));
    const muted=project.hiddenMedia.includes(a.id),controls=el('div','takeControls');
    controls.append(button(muted?tr('再表示'):tr('プロジェクトから外す'),()=>{
      if(!muted&&use.length&&!confirm(tr('このプロジェクトの割り当ても外します。続けますか？')))return;
      if(muted)project.hiddenMedia=project.hiddenMedia.filter(id=>id!==a.id);else{clearAsset(a.id);project.hiddenMedia.push(a.id);}
      persist();drawEditor();previewShot();openMedia(only);
    }),button(tr('ディスクから削除…'),guarded(async()=>{
      if(!confirm((locale()==='ja'?'「':'“')+a.name+(locale()==='ja'?'':'”')+tr('」の取込コピーを削除しますか？ 保存済みの別プロジェクトからも使えなくなります。元ファイルは保持されます。')))return;
      try{await api('/media/'+a.id+'/delete',{});}catch(e){block.append(el('p','error',message(e.message)));return;}
      clearAsset(a.id);assets.delete(a.id);project.hiddenMedia=project.hiddenMedia.filter(id=>id!==a.id);persist();drawEditor();previewShot();openMedia();notice(tr('取込ファイルを削除しました。'));
    })));block.append(controls);box.append(block);
  }
  if(!box.children.length)box.append(el('p','',tr('素材はありません。')));
  if(!only){
    const shot=active(),files=catalogs.get(shot.engineConfig.modelRoot)?.refmods||[];
    if(files.length){
      const group=el('details');group.append(el('summary','','RefMod'));
      for(const file of files){
        const row=el('div','section'),name=el('span','',file.replace(/\.safetensors$/i,''));
        row.append(name,button(tr('ショットに追加'),()=>{
          (shot.refmods??=[]).push({file,strength:1,copies:1});persist();drawNativeSettings(shot);
        },tr('ショットにRefModを追加します。')));group.append(row);
      }
      box.append(group);
    }
  }
  if(!$('mediaDialog').open)$('mediaDialog').showModal();
}
const componentLabels=()=>({'dwd-adapter':tr('DWDアダプター'),'text-encoder':tr('テキストエンコーダー'),'plato-key':'Plato Key',videoVae:tr('動画VAE'),'image-vae':tr('画像VAE'),'audio-vae':tr('音声VAE')});

function componentRows(d){
  const {shot:s,componentHistory:record={}}=d,chosen=s.engineConfig?.components||{};
  const encode=record['video-vae'],decode=record['video-vae-decode'];
  const encodeChoice=chosen['video-vae'],decodeChoice=chosen['video-vae-decode'];
  const input=encode?.file||encodeChoice,output=decode?.file||decodeChoice;
  const separate=input&&output&&(input!==output||encode?.target&&decode?.target&&encode.target!==decode.target);
  return Object.entries({...componentLabels(),tokenizer:tr('トークナイザー')}).flatMap(([key,label])=>{
    if(key==='tokenizer'&&!record.tokenizer?.file)return [];
    if(key==='plato-key'&&!record[key]?.file&&!chosen[key])return [];
    if(key!=='tokenizer'&&!usesComponent(s,key==='videoVae'?'video-vae':key))return [];
    if(key!=='videoVae')return [[label,record[key],chosen[key]]];
    if(separate)return [[tr('動画VAE（エンコード）'),encode,encodeChoice],[tr('動画VAE（デコード）'),decode,decodeChoice]];
    return [[label,decode?.file?decode:encode||decode,chosen.videoVae||encodeChoice||decodeChoice]];
  });
}
const catalogs=new Map(),pendingScans=new Map(),pendingLibraries=new WeakMap();
const emptyCatalog={diffusion_models:[],loras:[],text_encoders:[],plato_keys:[],model_patches:[],vae:[],adapters:[],refmods:[]};
function scanLibrary(root){
  if(!pendingScans.has(root)){
    const request=api('/api/scan',{folder:root}).then(groups=>{catalogs.set(root,groups);return groups;}).finally(()=>pendingScans.delete(root));
    pendingScans.set(root,request);
  }
  return pendingScans.get(root);
}
function standardModels(groups,preset){
  const preferNvfp4=preset.mode==='fl'&&cfg.nativeBlackwell===true;
  const variants=preferNvfp4?[preset.model,preset.int4Model]:[preset.int4Model,preset.model];
  return variants.filter(Boolean).map(name=>groups.diffusion_models.find(file=>baseName(file).toLowerCase()===baseName(name).toLowerCase())).filter(Boolean);
}
function needsDefaultModel(shot){
  if(shot.manualWeights||shot.mode==='still'||shot.schedule===dwdSchedule||pausedPreset(shot))return false;
  const preset=presets[shot.mode==='ref'?refPikaSchedule:flPikaSchedule];
  // Earlier builds saved an absent INT4 recommendation as if it were a selected file.
  return !shot.model||baseName(shot.model)==='minimax-h3-ref2va-int4'||
    (shot.model===preset.int4Model&&shot.steps===25&&!shot.lora&&!shot.extraLoras?.some(lora=>lora.file));
}
function applyDefaultWeights(s,root=s.engineConfig.modelRoot){
  const groups=catalogs.get(root)||emptyCatalog;
  let preset=presets[refPikaSchedule],candidates=standardModels(groups,preset);
  if(!candidates.length&&s.mode==='fl'){
    preset=presets[flPikaSchedule];
    candidates=standardModels(groups,preset);
  }
  if(!candidates.length)return false;
  s.model=candidates.includes(s.model)?s.model:candidates[0]||'';
  const lora=s.model&&groups.loras.find(file=>matchesPresetLora(file,preset));
  Object.assign(s,{lora:lora||'',strength:1,method:'branch',extraLoras:[]});
  return true;
}
function fillMissingModel(shot){
  if(!needsDefaultModel(shot))return false;
  return applyDefaultWeights(shot);
}
function showComponentFile(select){
  select.closest('label').querySelector('.componentFileName').textContent=select.value.split(/[\\/]/).at(-1);
}
function loraRows(s){
  return [...(s.lora?[{file:s.lora,strength:s.strength??1,method:s.method||'branch'}]:[]),...(s.extraLoras||[])];
}
function matchingWeight(file,names){
  return names.find(name=>baseName(name).toLowerCase()===baseName(file).toLowerCase());
}
function dwdFiles(groups){
  return [...new Set([...groups.adapters,...groups.loras.filter(file=>/dwd/i.test(baseName(file)))])];
}
function writeLoraRows(s,rows){
  s.manualWeights=true;
  const files=rows.filter(l=>l.file),first=files.shift();
  Object.assign(s,{lora:first?.file||'',strength:first?.strength??1,method:first?.method||'branch',
    extraLoras:[...files,...rows.filter(l=>!l.file)]});
}
function fileAction(select,choice){
  select.value=choice;select.dispatchEvent(new Event('change',{bubbles:true}));
}
function fileButton(select){
  return button(tr('参照…'),()=>fileAction(select,'@file'),tr('ファイルを開く…'));
}
function drawLoras(s){
  const list=$('loraList'),rows=loraRows(s),catalog=catalogs.get(s.engineConfig.modelRoot),names=catalog?.loras||[];
  list.replaceChildren();
  if(!rows.length)list.append(el('small','',tr('LoRAなし')));
  for(const [index,lora] of rows.entries()){
    const row=el('div','loraItem'),fileField=el('label','',tr('LoRA')+' '+(index+1)),path=el('span','weightFile');
    const select=el('select'),strength=el('input'),method=el('select'),controls=el('div','loraControls');
    select.dataset.weightKind='lora';
    modelOptions(select,names,lora.file,tr('LoRAを選択'),catalog?.sizes?.loras);
    strength.type='number';strength.step='any';strength.value=lora.strength??1;
    for(const [value,label] of [['branch','追加適用（branch）'],['fold','重みに統合（fold）'],['ref','参照専用（ref）']])opt(method,value,tr(label));
    method.value=lora.method||'branch';
    const strengthField=el('label','',tr('強度')),methodField=el('label','',tr('LoRAの適用方式'));
    strengthField.append(strength);methodField.append(method);
    select.onchange=()=>{
      lora.file=select.value;writeLoraRows(s,rows);persist();drawEditor();
    };
    strength.onchange=()=>{
      if(!Number.isFinite(strength.valueAsNumber)){strength.value=lora.strength??1;return;}
      lora.strength=strength.valueAsNumber;writeLoraRows(s,rows);showModel();persist();
    };
    method.onchange=()=>{lora.method=method.value;writeLoraRows(s,rows);showModel();persist();};
    const remove=button(tr('外す'),()=>{
      rows.splice(index,1);writeLoraRows(s,rows);persist();drawEditor();$('addLora').focus();
    },tr('LoRAを外す'));
    const filename=el('small','componentFileName',lora.file?.split(/[\\/]/).at(-1));
    filename.setAttribute('aria-hidden','true');
    path.append(select,fileButton(select));fileField.classList.add('weightNameField');fileField.append(filename,path);controls.append(strengthField,methodField,remove);
    row.append(fileField,controls);list.append(row);
  }
}
const runWeightRecords=new Map();
function lastWeightRun(s){
  return jobs.find(j=>j.state==='done'&&j.mode!=='sequence'&&belongs(j,s));
}
function recordedWeightRows(d){
  const args=d.args||[],paths=[];
  for(let i=1;i+1<args.length;i+=2)if(args[i]==='--lora'&&args[i+1]!=='none')paths.push(args[i+1]);
  const weights=d.comfy?.weights;
  if(weights){
    const file=key=>weights.files?.[key]||weights[key];
    const names=[
      [tr('使用モデル'),'model'],[tr('pi-H3アダプター'),'adapter'],[tr('テキストエンコーダー'),'textEncoder'],
      [tr('動画VAE（エンコード）'),'encodeVae'],[tr('動画VAE（X2デコード）'),'decodeVae'],[tr('音声VAE'),'audioVae']
    ];
    return names.map(([label,key])=>[label,file(key)||tr('この出力には未使用')]);
  }
  const checkpoint=args.indexOf('--checkpoint');
  const rows=[[tr('使用モデル'),checkpoint>=0?args[checkpoint+1]:d.observed?.model||tr('実行ログに記録なし')]];
  rows.push([tr('LoRA'),paths.length?paths.join('\n'):d.observed?.lora&&d.observed.lora!=='none'?d.observed.lora:tr('なし')]);
  if(d.controlModel)rows.push([tr('制御モデル'),d.controlModel.file,d.controlModel.resolvedFile]);
  for(const [label,component] of componentRows(d)){
    const file=component?.status==='unused'?tr('この出力には未使用'):component?.file||tr('実行ログに記録なし');
    rows.push([label,file,component?.status==='unused'?'':component?.target]);
  }
  return rows;
}
function refreshRecordedWeights(s){
  const box=$('recordedWeights'),job=lastWeightRun(s);
  box.hidden=!job;
  if(!job){delete box.dataset.job;box.replaceChildren();return;}
  if(box.dataset.job!==job.id){box.dataset.job=job.id;box.replaceChildren();}
  if($('modelPanel').hidden)return;
  let request=runWeightRecords.get(job.id);
  if(!request){
    request=api('/jobs/'+job.id+'/details');
    runWeightRecords.set(job.id,request);
  }
  request.then(details=>{
    if(active()!==s||lastWeightRun(s)?.id!==job.id)return;
    const list=el('dl');
    for(const [label,file,target] of recordedWeightRows(details)){
      const value=el('dd','',file);
      value.title=target&&target!==file?file+'\n'+tr('リンク先')+' '+target:file;
      list.append(el('dt','',label),value);
    }
    box.replaceChildren(el('strong','',tr('前回の実行ファイル')),list);
  }).catch(()=>{
    runWeightRecords.delete(job.id);
    if(active()===s&&lastWeightRun(s)?.id===job.id)box.replaceChildren(el('small','',tr('実行ログに記録なし')));
  });
}
function drawModelPresets(){
  const select=$('modelPresetChoice'),records=cfg.preferences.modelPresets||[];
  if(modelPresetShotId!==active().id){modelPresetId='';modelPresetShotId=active().id;}
  select.replaceChildren();opt(select,'',tr('保存済みのモデル設定'));
  for(const record of records)opt(select,record.id,record.name);
  select.value=modelPresetId;$('deleteModelPreset').disabled=!select.value;
}
function savedNames(list,records){
  list.replaceChildren(...records.map(r=>new Option(r.name,r.name)));
}
function wireModelPresets(){
  const select=$('modelPresetChoice'),dialog=$('modelPresetDialog'),name=$('modelPresetName');
  const submit=$('modelPresetForm').querySelector('button[type="submit"]');
  const records=()=>cfg.preferences.modelPresets||[];
  const match=()=>records().find(r=>r.name===name.value.trim());
  let target;
  name.oninput=()=>{submit.textContent=tr(match()?'上書き':'保存');};
  $('saveModelPreset').onclick=()=>{
    target=active();
    dialog.querySelector('.dialogError')?.remove();
    savedNames($('savedModelNames'),records());
    name.value=records().find(r=>r.id===modelPresetId)?.name||'';name.oninput();
    dialog.showModal();name.select();
  };
  $('modelPresetForm').onsubmit=guarded(async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    if(pendingLibraries.has(target))await pendingLibraries.get(target);
    const existing=match();
    if(existing&&!confirm(tr('同名のモデル設定を上書きしますか？')+'\n'+existing.name))return;
    const {model,lora,strength,method,extraLoras,engineConfig}=captureGenerationSettings(target,{weights:true});
    submit.disabled=true;
    try{
      const result=await api('/api/model-presets',{name:name.value,id:existing?.id,revision:existing?.revision,
        weights:{model,lora,strength,method,extraLoras,engineConfig}});
      cfg.preferences.modelPresets=result.modelPresets;
      if(active()===target)modelPresetId=result.id;
      drawModelPresets();dialog.close();
    }finally{submit.disabled=false;}
  });
  select.onchange=()=>{
    modelPresetId=select.value;
    const record=(cfg.preferences.modelPresets||[]).find(p=>p.id===modelPresetId);
    if(record){
      const shot=active();
      const weights=relocateModelLibrary(structuredClone(record.weights),cfg.preferences.retiredModelRoots,cfg.paths.defaultModels);
      if(shot.presetSettings)delete shot.presetSettings.weights;
      Object.assign(shot,weights);
      shot.manualWeights=true;
      persist();drawEditor();
    }
    drawModelPresets();
  };
  $('deleteModelPreset').onclick=guarded(async()=>{
    const record=records().find(r=>r.id===modelPresetId);
    if(!record||!confirm(tr('選択したモデル設定を削除しますか？')+'\n'+record.name))return;
    const result=await api('/api/model-presets/delete',{id:record.id,revision:record.revision});
    cfg.preferences.modelPresets=result.modelPresets;modelPresetId='';drawModelPresets();
  });
}
function drawWeights(s){
  drawModelPresets();
  const root=s.engineConfig.modelRoot,groups=catalogs.get(root)||emptyCatalog;
  if(document.activeElement!==$('libRoot')&&!pendingLibraries.has(s))$('libRoot').value=root;
  if(!catalogs.has(root))scanLibrary(root).then(()=>{
    if(active().engineConfig.modelRoot===root){drawWeights(active());drawAdvanced();}
  }).catch(e=>{if(active().engineConfig.modelRoot===root)notice(e.message,true);});
  modelOptions($('model'),groups.diffusion_models,s.schedule===dwdSchedule?dwdCheckpoint(s):s.model,undefined,groups.sizes?.diffusion_models);
  drawLoras(s);
  const components=s.engineConfig.components||{};
  for(const key of Object.keys(componentLabels())){
    const role=key==='videoVae'?'video-vae':key;
    if(key==='dwd-adapter'){
      const select=$('comp-dwd-adapter');
      const visible=usesComponent(s,key);
      select.closest('label').hidden=!visible;
      if(visible){
        modelOptions(select,dwdFiles(groups),dwdAdapterFor(s),undefined,{...groups.sizes?.loras,...groups.sizes?.adapters});
        showComponentFile(select);
      }
      continue;
    }
    const group=key==='text-encoder'?'text_encoders':key==='plato-key'?'plato_keys':'vae';
    const select=$('comp-'+role);
    const legacyWeight=[dwdSchedule,longSchedule].includes(s.schedule)?s.presetSettings?.weights?.[presetComponentFields[role]]:null;
    const stored=key==='videoVae'?(components.videoVae||components['video-vae']||components['video-vae-decode']):components[key];
    const files=(groups[group]||[]).filter(file=>{
      if(group!=='vae')return true;
      const type=baseName(file).match(/(?:^|[_-])(video|audio|image|sol)[_-]vae(?:_|$)/i)?.[1].toLowerCase();
      return !type||(key==='videoVae'?type==='video'||type==='sol':type+'-vae'===key);
    });
    modelOptions(select,files,legacyWeight||stored,tr(key==='plato-key'?'なし':'自動（生成時に確定）'),groups.sizes?.[group]);
    if(key==='plato-key')select.closest('label').title=tr('小型Qwen3-VLと組み合わせる変換用の重みです。plato_keys から選びます。通常の32Bでは「なし」を選びます。');
    if(key==='text-encoder'){
      const folder=select.closest('label').querySelector('.encoderFolder');
      folder.textContent=tr('フォルダー…');
      folder.title=tr('分割されたQwen3-VLは、インデックスが入ったフォルダーごと選択します。');
    }
    showComponentFile(select);
    select.closest('label').hidden=!usesComponent(s,role);
  }
  showModel();refreshRecordedWeights(s);
}
let residentRead=0,residentAction=false,residentSnapshot=null;
function drawReleaseTime(){
  const t=$('stripTimer'),s=residentSnapshot;
  t.hidden=!s||s.state!=='loaded'||s.busy;
  if(!t.hidden){
    const seconds=Math.ceil((s.releaseAt-Date.now())/1000);
    t.textContent=s.error?tr('解放失敗'):s.releaseAt?(seconds>0?tr('解放まで ')+clockText(seconds*1000):tr('解放待ち')):s.idleMinutes?'':tr('自動解放オフ');
    t.title=message(s.error)||'';
    if(!t.textContent)t.hidden=true;
  }
}
function drawResidentStrip(s,label){
  residentSnapshot=s;drawReleaseTime();
  const base=file=>file.split(/[\\/]/).at(-1),loras=s?.loras||[],model=s?.model;
  const loraNames=loras.map(l=>base(l.file)+' × '+l.strength+' ('+tr(l.method)+')');
  const lm=s?.promptAssist,blocked=lm?.stage==='blocked';
  if(lm&&['loading','writing','releasing','blocked'].includes(lm.stage)){
    label=blocked?tr('LM Studio · 解放待ち'):'LM Studio';
  }
  $('lmOpen').classList.toggle('primary',blocked);
  if(blocked)$('lmOpen').title=tr('LM Studioで解放を再試行してください。');
  else $('lmOpen').title=tr('LM Studioで画像や文章からプロンプトの候補を作成します。');
  $('stripState').textContent=label;
  $('stripModel').textContent=model?base(model).replace(/\.safetensors$/i,''):'';
  $('stripModel').hidden=!model;
  const loraLabel=loras.length>1?'LoRA '+itemCount(loras.length):'LoRA';
  $('stripLora').textContent=model?loraLabel+' '+(loras.length?base(loras[0].file).replace(/\.safetensors$/i,''):tr('なし')):'';
  $('stripLora').hidden=!model;
  $('infoState').textContent=label;
  $('infoModel').textContent=model||'—';
  $('infoLoras').textContent=loras.length?loras.map(l=>l.file+' × '+l.strength+' ('+tr(l.method)+')').join('\n'):model?tr('なし'):'—';
  $('residentSummary').title=[label,model&&base(model),...loraNames].filter(Boolean).join('\n');
  const gpu=s?.gpu, gib=n=>(n/1024).toFixed(1);
  $('stripMemory').textContent=gpu?.length?(gpu.length>1?tr('全GPU合計 '):'VRAM ')+gib(gpu.reduce((n,d)=>n+d.usedMiB,0))+' GiB':'VRAM —';
  $('infoMemory').textContent=gpu?.length?gpu.map(d=>'GPU '+d.index+'　'+gib(d.usedMiB)+' / '+gib(d.totalMiB)+' GiB').join('\n'):tr('取得できません');
  $('stripMemory').title=tr('GPU全体の使用量（ほかのアプリを含む）\n')+$('infoMemory').textContent;
  for(const id of ['stripUnload','unloadResident']){
    const control=$(id);
    control.hidden=!s?.supportsUnload;
    control.disabled=residentAction||s?.busy||!['loaded','released'].includes(s?.state);
    control.title=s?.busy?tr('キューの完了後に解放できます。'):tr('常駐エンジンを終了し、VRAMとシステムメモリを解放します。次の生成時にモデルを読み込み直します。');
  }
  $('stripFree').disabled=residentAction||s?.state!=='loaded'||s.busy;
  $('stripFree').title=s?.busy?tr('キューの完了後に解放できます。'):tr('常駐モデルのVRAMを解放');
}
function positionResidentInfo(){
  const r=$('residentSummary').getBoundingClientRect(),info=$('residentInfo');
  info.style.top=(r.bottom+5)+'px';
  const viewport=document.documentElement.clientWidth,width=Math.min(460,viewport-16);
  info.style.left=Math.max(8,Math.min(r.left,viewport-width-8))+'px';
}

async function refreshResident(){
  const rev=++residentRead;
  try{
    const s=await api('/api/resident');
    if(rev!==residentRead)return;
    const labels={stopped:tr('常駐モデルなし'),starting:tr('エンジンを起動中'),loaded:tr('モデル常駐中'),releasing:tr('VRAMを解放中'),released:tr('VRAM解放済み'),reloading:tr('再読み込み・生成中'),stopping:tr('エンジンを終了中')};
    const short={stopped:tr('常駐なし'),starting:tr('読込中'),loaded:s.busy?tr('常駐・使用中'):tr('常駐'),releasing:tr('解放中'),released:tr('解放済み'),reloading:tr('再読込中'),stopping:tr('終了中')};
    drawResidentStrip(s,s.engine==='comfy'&&s.state==='loaded'?'ComfyUI '+short.loaded:short[s.state]||labels[s.state]);
    if(!$('quickBackend').disabled)$('quickBackend').value=s.backend||'serve';
    if(!$('settingsDialog').open)return;
    $('residentState').textContent=labels[s.state];
    $('residentWeights').hidden=s.state!=='loaded';
    const base=file=>file.split(/[\\/]/).at(-1);
    $('residentModel').textContent=s.model?base(s.model):'';$('residentModel').title=s.model||'';
    const loras=s.loras||[];
    $('residentLoras').replaceChildren(...loras.map(l=>{const row=el('div','',base(l.file)+' × '+l.strength+' ('+tr(l.method)+')');row.title=l.file;return row;}));
    if(!loras.length)$('residentLoras').textContent=tr('なし');
    $('freeResident').disabled=residentAction||s.state!=='loaded'||s.busy;
    let note='';
    if(s.error)note=tr('解放できませんでした。')+message(s.error);
    else if(s.busy)note=tr('キューの完了後に解放できます。');
    else if(s.state==='released'&&s.lastRelease)note=(s.lastRelease.reason==='idle'?tr('自動'):tr('手動'))+tr('で解放しました。');
    else if(s.releaseAt)note=tr('自動解放予定 ')+new Date(s.releaseAt).toLocaleTimeString(locale());
    $('residentNote').textContent=note;
  }catch(e){
    if(rev===residentRead){drawResidentStrip(null,tr('状態不明'));$('freeResident').disabled=true;$('residentWeights').hidden=true;$('residentState').textContent=tr('常駐状態を取得できません');$('residentNote').textContent=message(e.message);}
  }
}
function showLibrarySettings(p){
  $('language').value=p.language||'auto';$('backend').value=p.backend||'serve';$('idleMinutes').value=p.idleMinutes??0;$('exportDir').value=p.exportDir||'';$('outputMode').value=p.outputMode||'direct';$('outputSubfolder').value=p.outputSubfolder||'';$('outputSubfolderField').hidden=$('outputMode').value!=='subfolder';$('autoDraft').checked=p.autosave!==false;$('progressMode').value=p.progress||'steps';
}
function collectLibrarySettings(p){
  const minutes=$('idleMinutes').valueAsNumber;if(!Number.isSafeInteger(minutes)||minutes<0)throw Error(tr('待機時間は0以上の整数で指定してください。'));p.idleMinutes=minutes;p.backend=$('backend').value;p.exportDir=$('exportDir').value.trim();p.outputMode=$('outputMode').value;p.outputSubfolder=$('outputSubfolder').value.trim();p.autosave=$('autoDraft').checked;p.progress=$('progressMode').value;p.language=$('language').value;
}
const samplerLabel=value=>samplerOptions.find(([key])=>key===value)?.[1]||value;
const isPikaSchedule=schedule=>schedule===flPikaSchedule||schedule===refPikaSchedule;
function scheduleLabel(schedule){
  if(schedule==='engine')return tr('ステップ数・Shiftから計算');
  if(isPikaSchedule(schedule))return tr('Pika H3 Flex（6ステップ）');
  return tr(presetValues({schedule}).label||'保存済みのスケジュール');
}
function presetLora(shot,preset){
  const catalog=catalogs.get(shot.engineConfig.modelRoot);
  // A stale project may still name a removed relative file. Resolve the
  // available alternative rather than re-selecting that missing file.
  const current=loraRows(shot).map(row=>row.file).filter(file=>file&&
    (isAbsoluteFile(file)||!catalog||catalog.loras.includes(file)));
  const files=[...current,...(catalog?.loras||[])];
  return [preset.lora,...(preset.alternatives||[])].map(file=>matchingWeight(file,files)).find(Boolean);
}
function recipeEntries(){
  return [...Object.entries(generationPresets),...Object.entries(viggleRecipes),
    ...(cfg.localGenerationPresets||[]).map((preset,index)=>['local-'+index,preset])];
}
function selectedRecipe(shot,id){
  const recipe=recipeEntries().find(([key])=>key===id)?.[1];
  if(!recipe)return;
  const groups=catalogs.get(shot.engineConfig.modelRoot)||emptyCatalog;
  if(recipe.checkpoint){
    const names=[...groups.diffusion_models,...(isAbsoluteFile(shot.model)?[shot.model]:[])];
    if(Object.hasOwn(viggleRecipes,id)){
      const candidates=[recipe.checkpoint,recipe.alternate];
      const selected=names.includes(shot.model)&&candidates.some(name=>baseName(name).toLowerCase()===baseName(shot.model).toLowerCase());
      return {...recipe,model:selected?shot.model:candidates.map(name=>matchingWeight(name,names)).find(Boolean)};
    }
    return {...recipe,model:isAbsoluteFile(recipe.checkpoint)?recipe.checkpoint:matchingWeight(recipe.checkpoint,names)};
  }
  const flInt8=matchingWeight(dwdNativeModel,groups.diffusion_models);
  const flModel=standardModels(groups,presets[flPikaSchedule])[0]||flInt8;
  const refModel=standardModels(groups,presets[refPikaSchedule])[0];
  if(recipe.base==='auto'){
    const schedule=shot.mode==='ref'||!flModel&&refModel?refPikaSchedule:flPikaSchedule;
    return {...recipe,model:(schedule===refPikaSchedule?refModel:flModel)||(shot.remake?'':shot.model),
      lora:presets[schedule].lora,method:'branch',settings:{...recipe.settings,schedule}};
  }
  const matched=recipe.base==='ref'?refModel:recipe.base==='fl'?flInt8||flModel:undefined;
  const keep=!shot.remake&&keepRecipeCheckpoint(shot,recipe.base,groups.diffusion_models);
  return {...recipe,model:keep?shot.model:matched||(shot.remake?'':shot.model)};
}
function userRecipes(){return cfg.preferences.userGenerationPresets||[];}
function userRecipe(id=$('generationPreset').value){return userRecipes().find(r=>'user-'+r.id===id);}
function savedOptions(settings){
  return {weights:Object.hasOwn(settings,'model'),seed:Object.hasOwn(settings,'seed')};
}
function recipeBrief(s){
  const {videoShift,audioShift}=shiftFor(s);
  return [samplerLabel(samplerFor(s)),stepLabel(s.steps),'CFG '+(s.cfg??1),'Shift '+videoShift+' / '+audioShift].join(' · ');
}
function wireUserRecipes(){
  const dialog=$('generationPresetDialog'),name=$('generationPresetName'),submit=$('storeGenerationPreset');
  const weights=$('includePresetWeights'),seed=$('includePresetSeed');
  let target;
  const match=()=>userRecipes().find(r=>r.name===name.value.trim());
  name.oninput=()=>{submit.textContent=tr(match()?'上書き':'保存');};
  $('saveGenerationPreset').onclick=guarded(()=>{
    if(!cfg.canSaveGenerationPresets)throw Error(tr('生成プリセットの保存にはStudioの再起動が必要です。'));
    target=active();
    const record=userRecipe(),options=record?savedOptions(record.settings):{weights:!!target.model,seed:false};
    dialog.querySelector('.dialogError')?.remove();
    savedNames($('savedRecipeNames'),userRecipes());
    name.value=record?.name||'';name.oninput();
    weights.checked=options.weights;
    seed.checked=options.seed;
    $('savedRecipeBrief').textContent=recipeBrief(target);
    dialog.showModal();name.select();
  });
  $('generationPresetForm').onsubmit=guarded(async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    if(pendingLibraries.has(target))await pendingLibraries.get(target);
    const existing=match();
    if(existing&&!confirm(tr('同名の生成プリセットを上書きしますか？')+'\n'+existing.name))return;
    const settings=captureGenerationSettings(target,{weights:weights.checked,seed:seed.checked});
    submit.disabled=true;
    try{
      const result=await api('/api/generation-presets',{name:name.value,settings,id:existing?.id,revision:existing?.revision});
      cfg.preferences.userGenerationPresets=result.userGenerationPresets;
      dialog.close();
      if(active()===target){
        const id='user-'+result.id;
        drawGenerationPreset(target,id);
        appliedPreset={shotId:target.id,id,snapshot:recipeSnapshot(target)};
        drawPresetStatus(target);
      }else drawGenerationPreset(active());
      notice(tr('生成プリセットを保存しました。'));
    }finally{submit.disabled=false;}
  });
  $('deleteGenerationPreset').onclick=guarded(async()=>{
    const record=userRecipe();
    if(!record||!confirm(tr('選択した生成プリセットを削除しますか？')+'\n'+record.name))return;
    const result=await api('/api/generation-presets/delete',{id:record.id,revision:record.revision});
    cfg.preferences.userGenerationPresets=result.userGenerationPresets;
    drawGenerationPreset(active(),'');
  });
}
// Preset selection is a preview. These UI-only markers never change the shot.
let appliedPreset;
function recipeSnapshot(shot){
  const user=userRecipe();
  if(user)return JSON.stringify(captureGenerationSettings(shot,savedOptions(user.settings)));
  return JSON.stringify([shot.model,loraRows(shot),shot.engineConfig.components?.['dwd-adapter'],
    samplerFor(shot),scheduleFor(shot),shot.steps,shot.cfg??1,shiftFor(shot),shot.spark!==false,
    shot.attentionPrecision,shot.performance,shot.audio,shot.audioPreset,shot.speechClarity,shot.remake,shot.customSigmas]);
}
function drawPresetStatus(shot){
  const select=$('generationPreset'),status=$('presetStatus');
  status.hidden=!select.value||shot.id!==select.dataset.shotId||shot.mode==='still';
  if(status.hidden){status.textContent='';status.title='';return;}
  const applied=appliedPreset?.shotId===shot.id&&appliedPreset.id===select.value;
  const changed=applied&&appliedPreset.snapshot!==recipeSnapshot(shot);
  status.dataset.state=!applied?'pending':changed?'modified':'applied';
  status.textContent=tr(!applied?'未適用':changed?'変更あり':'適用済み');
  status.title=tr(!applied?'「適用」を押すまで現在の設定で生成します。':changed?
    '適用後に設定が変わりました。再び「適用」を押すとプリセットの値に戻ります。':'選んだプリセットの設定を反映しました。');
}
function finishPreset(shot){
  appliedPreset={shotId:shot.id,id:$('generationPreset').value,snapshot:recipeSnapshot(shot)};
  persist();drawEditor();
}
function drawGenerationPreset(shot,selection){
  const select=$('generationPreset'),action=$('applyGenerationPreset');
  const choice=selection??(select.dataset.shotId===shot.id?select.value:'');
  select.dataset.shotId=shot.id;
  $('generationPresetRow').hidden=shot.mode==='still';
  select.replaceChildren();
  opt(select,'',tr('プリセットを選択'));
  for(const [id,preset] of recipeEntries()){
    // A local recipe with a fixed checkpoint follows the active model folder.
    // Keep explicit absolute weights and downloadable built-ins available.
    if(id.startsWith('local-')&&preset.checkpoint&&catalogs.has(shot.engineConfig.modelRoot)&&
      !isAbsoluteFile(preset.checkpoint)&&!selectedRecipe(shot,id)?.model)continue;
    const label=locale()==='en'&&preset.labelEn?preset.labelEn:tr(preset.label);
    opt(select,id,id.startsWith('local-')?label+' · '+tr('ローカル'):label);
  }
  if(userRecipes().length){
    const group=el('optgroup');
    group.label=tr('ユーザープリセット');
    for(const r of userRecipes())group.append(new Option(r.name,'user-'+r.id));
    select.append(group);
  }
  select.value=choice;
  drawPresetStatus(shot);
  const user=userRecipe(choice);
  $('deleteGenerationPreset').hidden=!user;
  if(user){
    const s=user.settings;
    action.disabled=false;action.textContent=tr('適用');
    select.title=action.title=[user.name,recipeBrief(s),scheduleLabel(s.schedule),s.model,s.lora,
      ...(s.extraLoras||[]).map(row=>row.file),s.seed!=null?tr('シード')+' '+s.seed:''].filter(Boolean).join('\n');
    return;
  }
  const preset=selectedRecipe(shot,choice);
  const groups=catalogs.get(shot.engineConfig.modelRoot)||emptyCatalog;
  const needsAdapter=preset?.adapter&&!matchingWeight(preset.adapter,dwdFiles(groups));
  const lora=preset?.lora&&presetLora(shot,preset);
  const needsLora=preset?.lora&&!lora;
  const missingCheckpoint=preset?.checkpoint&&!preset.model;
  action.textContent=tr(needsAdapter&&!missingCheckpoint?'アダプターを取得…':needsLora?'LoRAを取得…':'適用');
  action.disabled=!preset;
  const help=tr('生成に使う設定の組み合わせを選びます。適用後も個別に変更できます。');
  const notes=preset?[
    locale()==='en'&&preset.helpEn?preset.helpEn:tr(preset.help||help),
    ...(/^anyflow2_h3_/i.test(preset.lora||'')?[tr('AnyFlowでは専用の4ステップLoRAを使います。適用時に他の高速化LoRAを外すか確認します。')]:[]),
    ...(cfg.accelerationDefaults&&preset.settings?.spark&&preset.settings.performance?.spectral==='off'?[tr('適用時はSparkがオン、Spectral Tracingがオフになります。')]:[]),
    [tr('モデル'),preset.model||preset.checkpoint||tr('未選択')].join(' · '),
    ...[lora||preset.lora,preset.adapter].filter(Boolean).map(file=>tr(file===preset.adapter?'DWDアダプター':'LoRA')+' · '+file),
  ]:[help];
  select.title=notes.join('\n');
  action.title=[needsAdapter&&!missingCheckpoint?tr('容量と保存先を確認してから、DWDアダプターをダウンロードできます。'):
    needsLora?tr('容量と保存先を確認してから、専用LoRAをダウンロードできます。'):'',...notes].filter(Boolean).join('\n');
}
function stepLabel(steps){
  return steps+(locale()==='en'?(steps===1?' step':' steps'):tr('ステップ'));
}
function drawGenerationBrief(s){
  const mode=cfg.accelerationDefaults&&s.performance?.spectral;
  const schedule=scheduleFor(s);
  const parts=[samplerLabel(samplerFor(s)),stepLabel(s.steps),s.spark===false?'Dense':'Spark',explicitVramBudget(s.budget,defaultBudget())];
  if(mode==='on'||mode==='speed')parts.push('Spectral '+tr(mode==='speed'?'高速':'標準'));
  const summary=$('generationBrief');
  const rows=loraRows(s).filter(row=>row.file),names=generationLoraNames(rows);
  const activeLabel=names.length>1?tr('高速化LoRAの重複')+' ×'+names.length:
    names[0]||(!rows.length?tr('LoRAなし'):'LoRA ×'+rows.length);
  summary.textContent=[activeLabel,...parts].join(' · ');
  summary.title=[summary.textContent,scheduleLabel(schedule),recipeBrief(s),
    ...rows.map(row=>row.file+' × '+(row.strength??1)+' ('+(row.method||'branch')+')'),
    names.length>1?tr('複数の高速化LoRAが選択されています。単独で比較するときは、モデル欄で使う1本だけを残してください。'):''
  ].filter(Boolean).join('\n');
}
function drawSamplerSettings(s){
  const schedule=scheduleFor(s),sampler=samplerFor(s);
  const samplerSelect=$('sampler'),scheduleSelect=$('samplingSchedule');
  samplerSelect.replaceChildren();scheduleSelect.replaceChildren();
  for(const [value,label] of samplerOptions)opt(samplerSelect,value,label);
  if(!samplerOptions.some(([value])=>value===sampler))opt(samplerSelect,sampler,samplerLabel(sampler));
  samplerSelect.value=sampler;
  const schedules=['engine','custom'];
  if(s.mode!=='still')schedules.push(s.mode==='ref'?refPikaSchedule:flPikaSchedule,'beta57','turbo8');
  for(const id of new Set([...schedules,schedule]))opt(scheduleSelect,id,scheduleLabel(id));
  scheduleSelect.value=schedule;
  const fixed=fixedScheduleSteps(schedule);
  $('sigmaField').hidden=schedule!=='custom';
  $('customSigmas').value=s.customSigmas||'';
  $('steps').value=s.steps;
  $('steps').title=fixed||schedule==='custom'?tr('回数を変えると「ステップ数・Shiftから計算」に切り替わります。モデル、LoRA、サンプラー、Shiftは保持します。'):tr('ノイズを除く反復回数です。');
  drawGenerationBrief(s);
  const box=$('presetParameters');
  box.hidden=s.mode==='still'||pausedPreset(s);if(box.hidden)return;
  for(const key of ['videoShift','audioShift']){
    const input=$('preset-'+key);
    input.value=shiftFor(s)[key];
    input.onchange=()=>{
      if(!input.validity.badInput&&input.value==='')delete s[key];
      else if(Number.isFinite(input.valueAsNumber)&&input.valueAsNumber>0)s[key]=input.valueAsNumber;
      else {input.value=shiftFor(s)[key];notice(tr('映像Shiftと音声Shiftは正の数で指定してください。'),true);return;}
      input.value=shiftFor(s)[key];
      drawGenerationBrief(s);persist();
    };
  }
}
const isSoundAsset=asset=>asset?.kind==='audio'||asset?.kind==='video';
const generatedAudioLabel=preset=>tr(preset==='speech'?'生成音声（発話向け）':'生成音声（標準）');
function drawAudioSettings(s){
  const select=$('audio'),sound=$('sound');
  select.replaceChildren();
  opt(select,'generate',generatedAudioLabel('standard'));
  opt(select,'generate-speech',generatedAudioLabel('speech'));
  opt(select,'external',tr('素材の音声を使う'));
  if(s.audio==='none'){opt(select,'none',tr('保存済み設定（音声なし）'));select.lastElementChild.disabled=true;}
  select.value=s.audio==='forced'?'external':s.audio;
  if(s.audio==='generate'&&s.audioPreset==='speech')select.value='generate-speech';
  $('speechClarityField').hidden=s.mode==='still'||s.audio!=='generate';
  $('speechClarity').checked=s.speechClarity===true;
  $('speechClarity').title=tr('生成後の声のこもりを軽くし、子音を聞き取りやすくします。');
  $('soundField').hidden=s.mode==='still'||select.value!=='external';
  const range=audioRange(s);
  $('soundSpanField').hidden=$('soundField').hidden;
  $('soundSpan').value=range?'part':'all';$('soundRange').hidden=!range;
  if(range){$('soundFrom').value=range.startMs/1000;$('soundTo').value=range.endMs/1000;}
  $('anchorField').hidden=!hasAnchors(s);$('anchorRelease').value=s.keyframeUntil??0;
  if($('soundField').hidden)return;
  sound.replaceChildren();opt(sound,'',tr('動画または音声ファイルを選択'));
  if(s.audio==='forced'||s.remake)opt(sound,'@reference',tr(s.remake?'元動画の音声':'保存済み設定（参照素材の音声）'));
  for(const a of assets.values())if(isSoundAsset(a)&&!project.hiddenMedia.includes(a.id))opt(sound,a.id,a.name);
  sound.value=s.audio==='forced'?'@reference':s.sound||'';
}
function drawAdvanced(){
  const upscaleShot=active();
  $('steppeField').hidden=upscaleShot.mode==='still';
  $('upscaleField').hidden=!cfg.steppe;
  $('upscale').value=usesSteppe(upscaleShot)?'steppe':'off';
  $('steppeSummary').hidden=!cfg.steppe||!usesSteppe(upscaleShot);
  $('steppeOptions').hidden=$('steppeSummary').hidden||!cfg.steppeMultipliers;
  $('steppeScale').value=upscaleShot.steppeScale??2;
  const s=active();$('negative').value=s.negative||'';$('cfgScale').value=s.cfg??1;$('crf').value=s.crf??16;
  $('nativeAttentionField').hidden=false;
  $('nativeAttention').value=s.attentionPrecision||'auto';
  $('videoQuality').hidden=s.mode==='still';
  $('crfLabel').textContent=tr('動画品質（CRF）');
  $('crf').title=tr('数値が小さいほど、MP4の圧縮劣化が少なくファイルが大きくなります。');
  drawGenerationPreset(s);
  drawSamplerSettings(s);
  drawAudioSettings(s);
  drawNativeSettings(s);
  const mask=$('mask');mask.replaceChildren();opt(mask,'',tr('なし'));
  for(const a of assets.values())if(['image','video'].includes(a.kind)&&!project.hiddenMedia.includes(a.id))opt(mask,a.id,a.name);
  mask.value=s.mask||'';
  $('refSizes').hidden=!s.refs?.length;$('refControls').hidden=s.mode==='fl';$('refTokens').closest('.two').hidden=s.mode!=='ref';$('refTokens').value=s.refTokens||'full';$('refSizes').replaceChildren();
  const codecActive=s.mode==='ref'&&s.refTokens==='codec';
  $('codecControls').hidden=!codecActive;
  if(codecActive){
    const select=$('codecLora'),catalog=catalogs.get(s.engineConfig.modelRoot);
    const manual=loraRows(s).find(row=>row.file&&row.method==='ref');
    const choices=(catalog?.loras||[]).filter(file=>/codecopsd/i.test(file)||file===s.codecLora);
    const defaults=choices.filter(file=>baseName(file).toLowerCase()==='codecopsd_minimax_h3_ref2va');
    const suggested=manual?.file||(defaults.length===1?defaults[0]:'');
    modelOptions(select,choices,s.codecLora||'',
      suggested?tr('自動')+' · '+weightLabel(suggested,catalog?.sizes?.loras?.[suggested]):tr('LoRAを選択'),catalog?.sizes?.loras);
    select.title=tr('CodecOPSD対応の参照LoRAを適用します。参照素材の重複を減らし、生成を軽くします。');
    select.onchange=()=>{s.codecLora=select.value;persist();};
    const status=$('codecStatus');
    status.textContent=tr('診断中…');
    const folder=s.engineConfig.modelRoot;
    const query=new URLSearchParams({folder,feature:usesSteppe(s)?'steppe':'codec'});
    if(cfg.preferences.standardEngine)query.set('engine',cfg.preferences.standardEngine);
    const key=query.toString();
    if(codecDiagnosis?.key!==key)codecDiagnosis={key,result:api('/api/doctor?'+key)};
    const diagnosis=codecDiagnosis;
    void diagnosis.result.then(d=>{
      if(codecDiagnosis!==diagnosis||active()!==s||s.refTokens!=='codec'||s.engineConfig.modelRoot!==folder)return;
      status.textContent=tr(d.media?.codec_gazer===true?'利用可':d.media?.codec_gazer===false?'要セットアップ':'未確認');
      status.title=tr(d.media?.codec_gazer===false?'CodecOPSD対応のTelaエンジンを選択してください。':'CodecOPSD対応状況');
    }).catch(()=>{
      if(codecDiagnosis!==diagnosis)return;
      codecDiagnosis=undefined;
      if(active()===s&&s.refTokens==='codec')status.textContent=tr('未確認');
    });
  }
  const refNames=referenceLabels(s);
  if(s.mode==='ref'||s.mode==='still')for(const id of s.refs){const a=assets.get(id);if(!a||!['image','video'].includes(a.kind))continue;
    const row=el('div','two');
    const label=el('label','',(refNames.get(id)?.split(' / ')[0]||'')+' · MP · '+a.name),input=el('input');label.title=tr(a.kind==='image'?'参照画像の解像度（MP） · ':'ガイド動画の解像度（MP） · ')+a.name;input.type='number';input.min='0';input.step='any';input.placeholder=tr('自動');input.value=s.refMegapixels?.[id]??'';
    input.onchange=()=>{s.refMegapixels??={};if(input.value)s.refMegapixels[id]=input.valueAsNumber;else delete s.refMegapixels[id];persist();};label.append(input);row.append(label);
    const method=el('label','',tr('参照方法')),select=el('select');
    method.title=tr('テキストのみでは、Telaのテキストエンコーダーだけに素材を渡します。映像の特徴を直接固定しないため、構図や動きが変わりやすくなります。');
    opt(select,'full',tr('映像＋テキスト'));opt(select,'prompt',tr('テキストのみ'));
    select.dataset.refId=id;select.value=referenceOnly(s,id)?'prompt':'full';
    select.onchange=()=>{
      if(select.value==='prompt'){s.promptOnly??={};s.promptOnly[id]=true;}
      else if(s.promptOnly){delete s.promptOnly[id];if(!Object.keys(s.promptOnly).length)delete s.promptOnly;}
      persist();drawPromptVersion(s);
    };
    method.append(select);row.append(method);
    if(s.chunked&&s.mode==='ref'){
      const scope=el('label','',tr('参照区間（0始まり）')), field=el('input');
      field.title=tr('例 0,2-4。空欄では全区間に適用します。');field.value=s.refWindows?.[id]||'';
      field.onchange=()=>{s.refWindows??={};s.refWindows[id]=field.value.trim().replace(/\s+/g,'');persist();};
      scope.append(field);row.append(scope);
    }
    $('refSizes').append(row);
  }

}
function drawAcceleration(shot){
  const steppe=usesSteppe(shot),custom=$('spectralSchedule').value==='custom';
  // Older running servers can serve updated HTML before their Node process restarts.
  const supported=!!cfg.accelerationDefaults;
  $('accelerationRestart').hidden=supported;
  $('spectral').parentElement.hidden=!supported;
  $('sparkTuning').hidden=!supported||!$('spark').checked;
  $('sparkReuseField').hidden=steppe;
  $('spectralTuning').hidden=!supported||$('spectral').value==='off';
  $('spectralDeltaField').hidden=$('spectralScaleField').hidden=custom;
  $('spectralStagesField').hidden=!custom;
}
function performanceFields(){
  return [...Object.keys(cfg.accelerationDefaults??{}),'qkvChunk','refCache','stepCache','stepCacheThreshold','cudaGraph','gpuLimit','ramBudget',...memoryFields];
}
const windowFields={windowFrames:'frames',windowOverlap:'overlap',windowBlend:'blend',windowRope:'rope'};
const manualFields={qkvChunk:['qkvRows','4096'],windowBlend:['windowBlendValue','warmup:4:5']};
function showSetting(field,value){
  const input=$(field);
  if(input.type==='checkbox'){input.checked=value;return;}
  if(!manualFields[field]){input.value=value;return;}
  const [id,initial]=manualFields[field],custom=$(id);
  const known=[...input.options].some(option=>option.value!=='custom'&&option.value===String(value));
  input.value=known?value:'custom';
  custom.closest('label').hidden=known;
  custom.value=known?initial:value;
}
function readSetting(field){
  const input=$(field);
  if(input.type==='checkbox')return input.checked;
  if(manualFields[field]&&input.value==='custom')return $(manualFields[field][0]).value.trim().toLowerCase();
  if(input.type==='number'&&input.value!=='')return input.valueAsNumber;
  return input.value.trim();
}
const guideIds=shot=>shot.refs.filter(id=>assets.get(id)?.kind==='video');
function drawRemake(shot){
  $('remakeSection').hidden=shot.mode==='still';
  $('remake').checked=!!shot.remake;
  $('remakeOptions').hidden=!shot.remake;
  if(!shot.remake)return;
  const videos=guideIds(shot),guide=videos.length===1?videos[0]:'';
  fillAssetChoices($('remakeGuide'),a=>a.kind==='video',guide);
  fillAssetChoices($('remakeImage'),a=>a.kind==='image'&&!shot.refs.includes(a.id));
  $('fitGuide').disabled=!guide;
  const images=shot.refs.filter(id=>assets.get(id)?.kind==='image').length;
  $('guideSummary').textContent=tr('動画')+' × '+videos.length+' · '+tr('参照画像')+' × '+images;
}
async function fitRemakeGuide(){
  const s=active(),id=$('remakeGuide').value;
  if(!id)return;
  const [w,h]=await mediaSize(lookupAsset(id));
  if(active()!==s||$('remakeGuide').value!==id||!s.remake)return;
  const frames=guideFrames(guideDurations.get(id)),frame=sourceVideoFrame(w,h,s.megapixels,videoGrid(s));
  Object.assign(s,{requestedSeconds:frames/24,frames,followRatio:true,ratioPreset:'asset',ratioAsset:id,
    shelfRatio:false,aspect:{id,width:w,height:h},width:frame.width,height:frame.height});
  delete s.adopted;
  persist();drawEditor();
}
const controlFields={controlFile:'file',controlMedia:'media',controlStrength:'strength',controlStart:'start',controlEnd:'end'};
const controlDefaults={enabled:false,file:'',media:'',strength:1,start:0,end:1};
function drawControlSettings(shot){
  const c={...controlDefaults,...shot.controlNet},groups=catalogs.get(shot.engineConfig.modelRoot)||emptyCatalog;
  $('controlEnabled').checked=c.enabled;
  $('controlState').textContent=c.enabled?tr('オン'):'';
  modelOptions($('controlFile'),groups.model_patches||[],c.file,tr('制御モデルを選択'),groups.sizes?.model_patches);
  $('controlFile').title=c.file||tr('モデルフォルダーの model_patches に置いたH3対応モデルを選びます。');
  fillAssetChoices($('controlMedia'),a=>a.kind==='image'||a.kind==='video',c.media);
  for(const [id,field] of Object.entries(controlFields))if($(id).type==='number')$(id).value=c[field]??'';
}
function wireModelFeatures(){
  $('browseSpill').onclick=guarded(async()=>{
    const s=active(),{path}=await api('/api/pick',{kind:'folder',start:$('spillDir').value||s.engineConfig.modelRoot});
    if(path&&s===active()){$('spillDir').value=path;$('spillDir').onchange();}
  });
  $('remake').onchange=()=>{
    const s=active();
    if($('remake').checked)s.remake=true;else delete s.remake;
    persist();drawAdvanced();
  };
  $('remakeGuide').onchange=()=>{
    const s=active(),id=$('remakeGuide').value;
    const unchanged=s.refs.filter(x=>assets.get(x)?.kind!=='video');
    s.refs=id?[id,...unchanged]:unchanged;
    if(s.ratioAsset&&!s.refs.includes(s.ratioAsset)&&!s.shelfRatio&&assets.get(s.ratioAsset)?.kind==='video')s.ratioAsset=id;
    resolveAutoMode(s);delete s.adopted;persist();drawEditor();
    if(id)preview('asset',id);
  };
  $('remakeImage').onchange=guarded(()=>{
    const id=$('remakeImage').value;
    if(id)assign(active(),'refs',[id]);
  });
  $('fitGuide').onclick=guarded(fitRemakeGuide);
  $('browseControl').onclick=()=>fileAction($('controlFile'),'@file');
  $('controlEnabled').onchange=()=>{
    const s=active();
    s.controlNet={...controlDefaults,...s.controlNet,enabled:$('controlEnabled').checked};
    persist();drawControlSettings(s);
  };
  for(const [id,key] of Object.entries(controlFields))$(id).onchange=()=>{
    const field=$(id),s=active();
    const value=field.type==='number'?(field.value===''?controlDefaults[key]:field.valueAsNumber):field.value;
    s.controlNet={...controlDefaults,...s.controlNet,[key]:value};
    if(field.type==='number')field.value=value;
    persist();
  };
}
function drawNativeSettings(shot){
  drawControlSettings(shot);
  drawRemake(shot);
  $('windowTab').hidden=shot.mode==='still';
  if($('windowTab').hidden&&!$('windowSettings').hidden)selectTab($('generationTab'));
  for(const [field,key] of Object.entries(windowFields))showSetting(field,shot.windows?.[key]??(key==='rope'?'local':''));
  $('windowPrompt').value=shot.windowPrompt||'';
  for(const field of performanceFields())showSetting(field,shot.performance?.[field]??cfg.accelerationDefaults?.[field]??'');
  drawAcceleration(shot);
  const files=catalogs.get(shot.engineConfig.modelRoot)?.refmods||[];
  const rows=$('refmodRows');rows.replaceChildren();
  $('addRefMod').disabled=!files.length;
  $('addRefMod').title=tr(files.length?'ショットにRefModを追加します。':'素材棚の「RefModを作成」で登録します。');
  for(const item of shot.refmods||[]){
    const row=el('div','refmodRow'),file=el('select');
    opt(file,'',tr('RefModを選択'));
    for(const name of new Set([...files,item.file].filter(Boolean)))opt(file,name,name.replace(/\.safetensors$/i,''));
    file.value=item.file;file.setAttribute('aria-label','RefMod');file.title=item.file;
    file.onchange=()=>{item.file=file.value;persist();file.title=item.file;};
    function numeric(key,caption,min,max,step){
      const label=el('label','',tr(caption)),input=el('input');input.type='number';input.min=min;input.max=max;input.step=step;
      input.value=item[key]??1;
      input.onchange=()=>{if(input.value&&input.checkValidity()){item[key]=input.valueAsNumber;persist();}else input.value=item[key]??1;};
      label.append(input);return label;
    }
    row.append(file,numeric('strength','強度',0,1,'any'),numeric('copies','複製数',1,10,1),button('×',()=>{
      shot.refmods=shot.refmods.filter(entry=>entry!==item);persist();drawNativeSettings(shot);
    },tr('RefModを外す')));
    rows.append(row);
  }
}
function fillAssetChoices(select,filter,value='',single=true){
  select.replaceChildren();
  if(single)opt(select,'',tr('素材を選択'));
  for(const a of assets.values())if(!project.hiddenMedia.includes(a.id)&&filter(a))opt(select,a.id,a.name);
  if(value)select.value=value;
}
function openPins(){
  const shot=active(),dialog=$('pinDialog');
  timeline.pause();
  $('pinFrame').max=shot.frames-1;
  $('pinFrame').value=Math.min(shot.frames-1,timeline.frameAtHead(shot.id));
  fillAssetChoices($('pinAsset'),a=>a.kind==='image',assetId);
  drawPins(shot);
  dialog.showModal();
}
function drawPins(shot){
  const rows=$('pinRows');rows.replaceChildren();
  for(const pin of shot.keyframes||[]){
    const row=el('div','section');
    const name=assets.get(pin.id)?.name||tr('素材が見つかりません');
    row.append(el('span','',pin.frame+' f · '+name),button('×',()=>{
      shot.keyframes=shot.keyframes.filter(item=>item!==pin);persist();drawTimeline();drawPins(shot);drawAudioSettings(shot);drawPromptVersion(shot);
    },tr('キーフレームを外す')));
    rows.append(row);
  }
}
async function continuePrevious(){
  const shot=active(),previous=project.shots[project.shots.indexOf(shot)-1];
  const take=previous?.mode!=='still'&&previous&&
    (selectedTake(previous)||jobs.find(j=>hasResult(j)&&belongs(j,previous)&&j.mode!=='still'));
  if(!take)throw Error(tr('前のショットの動画を先に生成してください。'));
  if(shot.first&&!confirm(tr('現在の開始画像を前ショットの最終フレームに置き換えますか？')))return;
  const asset=await api('/api/last-frame',{id:take.id});
  assets.set(asset.id,localFrame(asset));
  if(active()===shot){shot.firstForRef=shot.mode==='ref';assign(shot,'first',[asset.id]);}else drawAssets();
}
let videoEdit;
function bridgeLabel(a){
  return tr(a.bridgeAudio?'映像と音声':'映像のみ')+' '+a.overlap+' f';
}
function videoEditSettings(){
  return $('videoSettings').value==='current'?videoEdit.current:videoEdit.shot;
}
function videoRequest(){
  const {job,kind}=videoEdit;
  return {source:job.id,kind,...(kind==='extend'?{seconds:$('extendSeconds').valueAsNumber,bridgeAudio:$('bridgeAudio').checked}:{})};
}
function updateVideoPlan(){
  const target=$('videoPlan');
  try{
    const action=planVideoAction(videoRequest(),videoEdit.info);
    target.textContent=(action.kind==='extend'?tr('引き継ぎ')+' '+bridgeLabel(action)+' · ':tr('映像を保持')+' · ')+
      tr('保存尺')+' '+(action.outputFrames/24).toFixed(2)+tr(' 秒')+' ('+action.outputFrames+' f)';
    target.classList.remove('error');
    $('queueVideoAction').disabled=!!videoEdit.submitting;
  }catch(error){
    target.textContent=tr(error.message);
    target.classList.add('error');
    $('queueVideoAction').disabled=true;
  }
}
function drawVideoSettings(){
  const s=videoEditSettings();
  const model=(s.model||'').split(/[\\/]/).at(-1);
  const spec=[model,s.sampler==='lcm'?'LCM':s.sampler,stepLabel(s.steps),...[
    {file:s.lora,method:s.method},...(s.extraLoras||[])
  ].filter(l=>l.file&&l.method!=='ref').map(l=>l.file.split(/[\\/]/).at(-1))];
  if(s.performance?.spectral&&s.performance.spectral!=='off')spec.push('Spectral Tracing '+tr('オフ'));
  if(usesSteppe(s))spec.push('Steppe '+tr('オフ'));
  $('videoModel').textContent=spec.filter(Boolean).join(' · ');
  $('videoModel').title=tr('元動画の解像度を維持し、参照専用LoRA、Spectral Tracing、Steppeは使いません。');
  $('videoClarity').checked=!!s.speechClarity;
}
async function openVideoAction(job,kind,previous){
  const dialog=$('videoActionDialog');
  if(dialog.open)return;
  const [{shot,seed},info]=await Promise.all(['details','video-info'].map(action=>api('/jobs/'+job.id+'/'+action)));
  if(dialog.open||!$('historyDialog').open&&!$('takeDialog').open)return;
  const extend=kind==='extend';
  const current=structuredClone(active());
  videoEdit={job,kind,info,shot:previous||shot,current};
  const original=videoEdit.shot;
  const sourceSettings=!!original.model&&!pausedPreset(original);
  $('videoSettings').options[0].disabled=!sourceSettings;
  $('videoSettings').value=sourceSettings?'source':'current';
  $('videoActionTitle').textContent=tr(extend?'動画延長':'音声再生成');
  $('videoTitle').textContent=runName(job);
  $('videoStill').src='/jobs/'+job.id+'/thumbnail';
  $('videoSize').textContent=info.width+' × '+info.height+' · '+(info.frames/24).toFixed(2)+tr(' 秒')+' · '+info.frames+' f';
  $('videoPromptLabel').textContent=tr(extend?'続きのプロンプト':'音声プロンプト');
  $('videoPrompt').value=original.prompt??current.prompt??'';
  $('videoSeed').value=previous?.seed??seed??original.seed??current.seed??-1;
  $('videoExtension').hidden=!extend;
  $('extendSeconds').disabled=!extend;
  $('extendSeconds').value=previous?.videoAction?.seconds??5;
  const audio=info.hasAudio&&info.frames>=39;
  $('bridgeField').hidden=!audio;
  $('bridgeAudio').checked=audio&&previous?.videoAction?.bridgeAudio!==false;
  dialog.querySelector('.dialogError')?.remove();
  drawVideoSettings();updateVideoPlan();
  timeline.pause();
  dialog.showModal();
  $('videoPrompt').focus();
}
function wireVideoActions(){
  $('extendSeconds').oninput=$('bridgeAudio').onchange=updateVideoPlan;
  $('videoSettings').onchange=drawVideoSettings;
  $('videoActionForm').onsubmit=guarded(async event=>{
    event.preventDefault();
    const control=$('queueVideoAction');
    if(control.disabled||videoEdit.submitting)return;
    videoEdit.submitting=true;
    control.disabled=true;
    const edit=videoEdit;
    const {job}=edit,settings=videoEditSettings();
    const s={...settings,id:job.shotId,projectId:job.projectId,name:job.name,customTitle:job.customTitle,copyCount:job.copyCount,
      prompt:$('videoPrompt').value,seed:$('videoSeed').value,speechClarity:$('videoClarity').checked,
      videoAction:videoRequest()};
    const dialog=$('videoActionDialog');
    try{
      clearGenerationError();
      const [id]=await api('/api/jobs',[s]);
      submitted.add(id);logId=id;
      if(edit===videoEdit){dialog.close();$('historyDialog').close();}
      notice(tr('ショットをキューに追加しました。'));
      await refresh();
    }finally{
      edit.submitting=false;
      if(edit===videoEdit)updateVideoPlan();
    }
  });
}

let partialEdit;
async function openPartialEdit(job){
  const {shot}=await api('/jobs/'+job.id+'/details');
  delete shot.videoAction;
  partialEdit={job,shot};
  $('editSource').textContent=runName(job);
  $('editPrompt').value=shot.prompt;
  $('editStrength').value=.65;$('editFaceFix').checked=false;
  $('editKeepAudio').checked=false;$('editAudioField').hidden=job.mode==='still';
  fillAssetChoices($('editMask'),a=>a.kind==='image'||job.mode!=='still'&&a.kind==='video');
  $('historyDialog').close();timeline.pause();preview('job',job.id);
  $('editMediaDialog').showModal();
}
function wireNativeSettings(){
  wireVideoActions();
  wireModelFeatures();
  const pins=button(tr('キーフレーム'),openPins,tr('再生ヘッドの位置に画像を追加します。'));pins.id='editPins';
  const next=button(tr('前ショットから続ける'),guarded(continuePrevious),tr('前の動画の最終フレームを開始画像に使います。'));next.id='continueShot';
  $('chain').before(pins,next);
  const bake=button(tr('RefModを作成'),()=>{
    fillAssetChoices($('refModSources'),()=>true,assetId,false);
    $('refModName').value=assets.get(assetId)?.name.replace(/\.[^.]+$/,'')||'';
    $('bakeRefModStatus').textContent='';
    $('bakeRefModDialog').showModal();
  });
  bake.id='bakeRefMod';$('manageAssets').after(bake);
  $('pinForm').onsubmit=guarded(event=>{
    event.preventDefault();
    const shot=active(),id=$('pinAsset').value,frame=$('pinFrame').valueAsNumber;
    if(!Number.isInteger(frame)||frame<0||frame>=shot.frames||frame===0&&endpointImage(shot,'first')||frame===shot.frames-1&&endpointImage(shot,'last'))
      throw Error(tr('中間キーフレームの画像とフレーム位置を確認してください。'));
    shot.keyframes=[...(shot.keyframes||[]).filter(pin=>pin.frame!==frame),{id,frame}].sort((a,b)=>a.frame-b.frame);
    persist();drawTimeline();drawPins(shot);drawAudioSettings(shot);drawPromptVersion(shot);
  });
  $('addRefMod').onclick=()=>{
    const shot=active(),files=catalogs.get(shot.engineConfig.modelRoot)?.refmods||[];
    if(files.length){(shot.refmods??=[]).push({file:files[0],strength:1,copies:1});persist();drawNativeSettings(shot);}
  };
  $('bakeRefModForm').onsubmit=guarded(async event=>{
    event.preventDefault();
    const input=event.submitter,shot=active(),modelRoot=shot.engineConfig.modelRoot;
    input.disabled=true;$('bakeRefModStatus').textContent=tr('RefModを作成中');
    try{
      const answer=await api('/api/refmod',{name:$('refModName').value,modelRoot,
        ids:[...$('refModSources').selectedOptions].map(option=>option.value),megapixels:$('refModMp').valueAsNumber||undefined});
      await scanLibrary(modelRoot);
      drawNativeSettings(active());$('bakeRefModStatus').textContent=answer.file;
    }catch(error){$('bakeRefModStatus').textContent='';throw error;}
    finally{input.disabled=false;}
  });
  $('editMediaForm').onsubmit=guarded(async event=>{
    event.preventDefault();
    const control=event.submitter;control.disabled=true;
    try{
      const {job,shot}=partialEdit;
      const keepAudio=job.mode!=='still'&&$('editKeepAudio').checked;
      const edited={...shot,name:runName(job)+' · '+tr($('editFaceFix').checked?'FaceFix':'部分再生成'),customTitle:true,
        prompt:$('editPrompt').value,first:'',last:'',keyframes:[],followRatio:false,upscale:undefined,
        speechClarity:keepAudio?false:shot.speechClarity,
        edit:{source:job.id,mask:$('editMask').value,denoise:$('editStrength').valueAsNumber,facefix:$('editFaceFix').checked,keepAudio}};
      const [id]=await api('/api/jobs',[edited]);logId=id;
      $('editMediaDialog').close();notice(tr('ショットをキューに追加しました。'));await refresh();
    }finally{control.disabled=false;}
  });
  for(const [field,key] of Object.entries(windowFields))$(field).onchange=()=>{
    const shot=active(),settings=shot.windows??={},value=readSetting(field);
    if(value==='')delete settings[key];else settings[key]=value;
    shot.chunked??=true;
    persist();$('chunked').checked=shot.chunked;drawAdvanced();
  };
  $('windowPrompt').onchange=()=>{
    const shot=active();shot.windowPrompt=$('windowPrompt').value;
    if(shot.windowPrompt.trim())shot.chunked??=true;
    persist();$('chunked').checked=shot.chunked===true;drawAdvanced();
  };
  for(const field of performanceFields())$(field).onchange=()=>{
    const shot=active(),settings=shot.performance??={},value=readSetting(field);
    if(value==='')delete settings[field];else settings[field]=value;
    showSetting(field,settings[field]??cfg.accelerationDefaults?.[field]??'');
    if(field==='spectral'||field==='spectralSchedule')drawAcceleration(shot);
    if(field==='spectral')drawGenerationBrief(shot);
    persist();
  };
  for(const [field,[id]] of Object.entries(manualFields)){
    $(id).onchange=()=>$(field).onchange();
    $(field).addEventListener('change',()=>{
      if($(field).value==='custom'){$(id).focus();$(id).select();}
    });
  }
  $('customSigmas').onchange=guarded(()=>{
    const shot=active(),sigmas=$('customSigmas').value;
    try{
      const count=sigmaKnots(sigmas).length-1;
      shot.customSigmas=sigmas;shot.steps=count;
      persist();drawSamplerSettings(shot);
    }catch(error){
      $('customSigmas').value=shot.customSigmas??'';
      throw error;
    }
  });
}
function seekTimeline(s,seconds,play){
  const changed=project.active!==s.id;if(changed){project.active=s.id;drawEditor();}
  const take=selectedTake(s);const id=take?.id||assigned(s)[0],kind=take?'job':'asset';
  if(view?.id!==id||view?.kind!==kind)preview(kind,id);
  const v=$('viewer').querySelector('video');if(!v)return;
  const sync=()=>{if(view?.id!==id)return;const t=Math.max(0,Math.min(seconds,v.duration||seconds));if(Math.abs(v.currentTime-t)>(play?.18:.005))v.currentTime=t;if(play&&v.paused)v.play().catch(()=>{});if(!play)v.pause();};
  if(v.readyState)sync();else v.onloadedmetadata=sync;
}
function wireEditor(){
  const panel=$('promptSettings'),expanded=$('promptEditor');
  $('promptExpand').onclick=()=>{
    const next=panel.nextElementSibling,editor=$('prompt'),offset=editor.scrollTop;
    $('promptEditorName').textContent=runName(active());
    expanded.onclose=()=>{
      const scroll=editor.scrollTop;
      next.before(panel);$('promptExpand').focus({preventScroll:true});editor.scrollTop=scroll;
    };
    expanded.append(panel);expanded.showModal();editor.focus({preventScroll:true});editor.scrollTop=offset;
  };
  function selectPromptVersion(useAI){
    const shot=active(),previous=shot.lmText;
    if(!previous||useAI===previous.usingAI)return;
    edits.boundary();
    [shot.prompt,previous.other]=[previous.other,shot.prompt];
    previous.usingAI=!previous.usingAI;
    $('prompt').value=shot.prompt;persist();edits.boundary();
  }
  $('lmSource').onclick=()=>selectPromptVersion(false);
  $('lmAI').onclick=()=>selectPromptVersion(true);
  const launchAssistant=guarded(async(instructions=false)=>{
    if(!cfg.promptAssist)throw Error(tr('Studioの再起動が必要です。'));
    const {openPromptAssist}=await import('./prompt-assist.js');
    const current=active(),previous=current.prompt;
    const attached=assigned(current).filter(id=>assets.get(id)?.kind==='image');
    const available=[...assets.values()].filter(a=>a.kind==='image'&&!project.hiddenMedia.includes(a.id)).map(a=>a.id);
    const images=[...new Set([...attached,...available])].map(id=>assets.get(id));
    const roles=current.mode==='fl'?new Map():referenceLabels(current);
    const first=endpointImage(current,'first'),last=endpointImage(current,'last');
    for(const [id,label] of roles)if(referenceOnly(current,id)&&['image','video'].includes(assets.get(id)?.kind))roles.set(id,label+' (text encoder only)');
    if(first)roles.set(first,'opening frame'+(roles.has(first)?' / '+roles.get(first):''));
    if(last)roles.set(last,first===last?'opening and final frame':'final frame'+(roles.has(last)?' / '+roles.get(last):''));
    const inputs=promptInputs(current),source=current.lmText?.usingAI?current.lmText.other:previous;
    openPromptAssist({api,locale,shot:current,images,attached,preferred:attached[0],roles,source,instructionsOpen:instructions,apply:value=>{
      if(active()!==current||current.prompt!==previous||inputs!==promptInputs(current))return false;
      edits.boundary();current.lmText={other:source,usingAI:true,inputs};
      current.prompt=value;$('prompt').value=value;persist();edits.boundary();
      return true;
    }});
  });
  $('lmOpen').onclick=()=>launchAssistant();
  $('lmInstructions').onclick=()=>launchAssistant(true);
  const newHint=({kind})=>['image','video','file'].includes(kind)?tr('ショットを追加'):'';
  for(const id of ['addShot','appendDrop','timeline'])bindDrop($(id),appendMedia,newHint);
  $('appendDrop').onclick=()=>$('addShot').click();
  timeline=createTimeline({getShots:()=>project.shots,takeFor:selectedTake,seekTo:seekTimeline,audioName:s=>s.audio==='external'?assets.get(s.sound)?.name:'',wireAudio:(node,s)=>bindDrop(node,async dt=>assign(s,'sound',await droppedAssets(dt)),({kind,count})=>['audio','video','file'].includes(kind)&&count<=1?tr('このショットの音声に配置'):'')});timeline.bind(drawTimeline);edits.reset(project);
  wireNativeSettings();
  function loadDraft(raw){timeline.home();project=readProject(raw);edits.reset(project);assetId=null;persist();drawEditor();previewShot();}
  projectFiles({get:()=>project,load:loadDraft,fresh,notice,guard:guarded});
  for(const [key,label] of Object.entries(componentLabels())){
    const row=el('label','',label),select=el('select');row.dataset.componentLabel=key;select.id='comp-'+(key==='videoVae'?'video-vae':key);
    select.onchange=()=>{
      const shot=active(), config=shot.engineConfig;
      config.components??={};
      if(select.value)config.components[key]=select.value;
      else delete config.components[key];
      const overrides=shot.presetSettings?.weights;
      if(key==='videoVae'){
        delete config.components['video-vae'];
        delete config.components['video-vae-decode'];
        if(overrides){delete overrides.encodeVae;delete overrides.decodeVae;}
      }else if(overrides&&[dwdSchedule,longSchedule].includes(shot.schedule)){
        delete overrides[key==='dwd-adapter'?'adapter':presetComponentFields[key]];
      }
      showComponentFile(select);
      persist();
    };
    const filename=el('small','componentFileName');filename.setAttribute('aria-hidden','true');
    const field=el('span','weightFile');field.append(select,fileButton(select));
    if(key==='text-encoder'){
      const folder=button(tr('フォルダー…'),guarded(async()=>{
        const owner=active();
        const {path}=await api('/api/pick',{kind:'folder',start:owner.engineConfig.modelRoot});
        if(!path||owner!==active())return;
        const info=await api('/api/check-weight',{path,group:'text_encoders'});
        if(owner!==active())return;
        pickedSizes.set(path,info.bytes);
        if(![...select.options].some(o=>o.value===path))opt(select,path,weightLabel(path,info.bytes));
        fileAction(select,path);
      }));
      folder.className='encoderFolder';field.append(folder);
    }
    row.append(filename,field);$('components').append(row);
  }
  wireModelPresets();wireUserRecipes();
  $('changeRoot').onclick=()=>{$('folderPath').value=active().engineConfig.modelRoot;$('folderDialog').showModal();};
  $('browseRoot').onclick=guarded(async()=>{const r=await api('/api/pick',{kind:'folder',start:$('folderPath').value});if(r.path)$('folderPath').value=r.path;});
  function useLibrary(field){
    const shot=active(),config=shot.engineConfig,dialog=field.id==='folderPath';
    const path=field.value.trim().replace(/^"(.+)"$/,'$1');
    const root=relocateModelPath(path,cfg.preferences.retiredModelRoots,cfg.paths.defaultModels);
    const task=scanLibrary(root).then(()=>{
      if(pendingLibraries.get(shot)!==task||shot.engineConfig!==config||!project.shots.includes(shot))return;
      if(dialog&&(!$('folderDialog').open||active()!==shot))return;
      config.modelRoot=root;
      fillMissingModel(shot);
      persist();
      if(active()===shot){
        if(dialog)$('folderDialog').close();
        drawWeights(shot);drawAdvanced();
        notice(tr('モデル一覧を更新しました。'));
      }
    }).finally(()=>{
      if(pendingLibraries.get(shot)===task){
        pendingLibraries.delete(shot);
        if(active()===shot&&document.activeElement!==$('libRoot'))$('libRoot').value=shot.engineConfig.modelRoot;
      }
    });
    pendingLibraries.set(shot,task);
    return task;
  }
  $('libRoot').onkeydown=event=>{
    if(event.isComposing)return;
    if(event.key==='Escape')event.currentTarget.value=active().engineConfig.modelRoot;
    if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();event.currentTarget.blur();}
  };
  $('libRoot').onchange=guarded(()=>useLibrary($('libRoot')));
  $('applyRoot').onclick=guarded(()=>useLibrary($('folderPath')));
  $('rescan').onclick=guarded(()=>pendingLibraries.get(active())||useLibrary($('libRoot')));
  $('browseModel').onclick=()=>fileAction($('model'),'@file');
  $('modelBrief').onclick=()=>{selectTab($('modelTab'));$('modelTab').focus({preventScroll:true});};
  document.addEventListener('click',e=>{if(!e.target.closest('#fileMenu summary'))$('fileMenu').open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('fileMenu').open=false;});
  $('unassignTake').onclick=()=>{
    const s=active();
    if(s.adopted!==view?.id)return;
    delete s.adopted;persist();drawTimeline();previewShot();
  };
  $('historyOpen').onclick=()=>{$('historyDialog').showModal();drawHistory();};
  $('queued').onclick=guarded(async()=>{
    const previous=$('scope').value;
    $('scope').value='queue';
    $('historyDialog').showModal();drawHistory();
    $('historyDialog').addEventListener('close',()=>{
      if($('scope').value==='queue')$('scope').value=previous;
    },{once:true});
    await refresh();
  });
  const stop=$('cancelCurrent');
  let pressedJob;
  stop.onpointerdown=()=>{pressedJob=progressJob?.id;};
  stop.onclick=guarded(event=>{
    const id=event.detail&&pressedJob?pressedJob:progressJob?.id;
    pressedJob=null;
    if(id===progressJob?.id)return cancelJob(id);
  });
  $('showOutput').onclick=guarded(()=>api('/api/open-output',{}));
  $('outputMode').onchange=()=>{$('outputSubfolderField').hidden=$('outputMode').value!=='subfolder';};
  $('browseExport').onclick=guarded(async()=>{const r=await api('/api/pick',{kind:'folder',start:$('exportDir').value||cfg.paths.outputs});if(r.path)$('exportDir').value=r.path;});
  let picker=null;
  document.addEventListener('change',async e=>{const select=e.target;if(select.tagName!=='SELECT')return;
    if(!['@file','@browse'].includes(select.value)){select.dataset.previous=select.value;if(select.classList.contains('weightSelect'))select.title=select.value;return;}const native=select.value==='@file';e.stopImmediatePropagation();
    const owner=active();select.value=select.dataset.previous||'';picker=select;$('weightDialogTitle').textContent=select.dataset.weightKind==='lora'?tr('LoRAファイルを開く'):tr('モデルファイルを開く');$('manualPath').value='';$('pathError').textContent='';if(native){try{const r=await api('/api/pick',{kind:'model',start:/^(?:[a-z]:|[\\/])/i.test(select.value)?select.value:owner.engineConfig.modelRoot});if(r.path&&owner===active()&&select.isConnected){pickedSizes.set(r.path,r.bytes);if(![...select.options].some(o=>o.value===r.path))opt(select,r.path,weightLabel(r.path,r.bytes));select.value=r.path;select.dispatchEvent(new Event('change',{bubbles:true}));}return;}catch(e){$('pathError').textContent=message(e.message);}}$('pathDialog').showModal();
  },true);
  $('browseFile').onclick=guarded(async()=>{try{const r=await api('/api/pick',{kind:'model',start:$('manualPath').value||active().engineConfig.modelRoot});if(r.path)$('manualPath').value=r.path;}catch(e){$('pathError').textContent=message(e.message);}});
  $('usePath').onclick=guarded(async()=>{
    const select=picker,owner=active(),value=$('manualPath').value.trim();
    try{const info=await api('/api/check-weight',{path:value,group:select.id==='comp-text-encoder'?'text_encoders':''});pickedSizes.set(value,info.bytes);}catch(e){$('pathError').textContent=message(e.message);return;}
    if(!select?.isConnected||select!==picker||active()!==owner||!$('pathDialog').open)return;
    if(![...select.options].some(o=>o.value===value))opt(select,value,weightLabel(value,pickedSizes.get(value)));
    select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));$('pathDialog').close();
  });
  function travel(forward){const next=edits.travel(forward);if(!next)return;timeline.pause();project=next;persist();drawEditor();previewShot();}
  $('undo').onclick=()=>travel(false);$('redo').onclick=()=>travel(true);
  document.addEventListener('focusout',()=>edits.boundary());
  document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||document.querySelector('dialog[open]')||e.target.matches('input,textarea,[contenteditable=true]'))return;
    if(['z','y'].includes(e.key.toLowerCase())){e.preventDefault();travel(e.shiftKey||e.key.toLowerCase()==='y');}});
  $('addLora').onclick=()=>{
    const s=active();
    if(!(s.extraLoras||[]).some(l=>!l.file)){s.extraLoras??=[];s.extraLoras.push({file:'',strength:1,method:'branch'});}
    drawLoras(s);
    const select=$('loraList').querySelector('.loraItem:last-child select');
    if((catalogs.get(s.engineConfig.modelRoot)?.loras||[]).length)select.focus();
    else fileAction(select,'@browse');
  };
  $('chunked').onchange=()=>{active().chunked=$('chunked').checked;persist();drawAdvanced();};
  for(const id of ['sizeDetailsButton','negativePromptButton']){
    const trigger=$(id),panel=$(trigger.getAttribute('aria-controls'));
    trigger.onclick=()=>{
      panel.hidden=!panel.hidden;
      trigger.setAttribute('aria-expanded',String(!panel.hidden));
    };
  }
  for(const [id,key] of [['mask','mask'],['refTokens','refTokens'],['negative','negative'],['cfgScale','cfg'],['crf','crf'],['nativeAttention','attentionPrecision']]){
    $(id).onchange=()=>{const s=active();s[key]=['cfg','crf'].includes(key)?$(id).valueAsNumber:$(id).value;
      if(key==='refTokens'&&s.refTokens==='full')s.mask='';if(key==='mask'&&s.mask&&(!s.refTokens||s.refTokens==='full'))s.refTokens='pcrg';persist();drawAdvanced();};
  }
  $('audio').onchange=()=>{
    const s=active(),choice=$('audio').value;
    if(choice==='generate'||choice==='generate-speech'){
      const speech=choice==='generate-speech';
      Object.assign(s,{audio:'generate',audioPreset:speech?'speech':'standard',speechClarity:speech});
    }else if(choice==='external'&&s.remake&&!s.sound)s.audio='forced';
    else s.audio=choice;
    persist();drawEditor();
  };
  $('soundSpan').onchange=()=>{
    const s=active();
    if($('soundSpan').value==='part')s.audioRange={startMs:0,endMs:Math.floor(s.frames*1000/24)};
    else delete s.audioRange;
    persist();drawAudioSettings(s);drawPromptVersion(s);
  };
  for(const [id,key] of [['soundFrom','startMs'],['soundTo','endMs']]){
    $(id).onchange=()=>{
      const s=active(),range=audioRange(s);if(!range)return;
      const ms=Math.round($(id).valueAsNumber*1000);
      if(!Number.isSafeInteger(ms)||ms<0){$(id).value=range[key]/1000;notice(tr('固定する音声の終了時刻は開始時刻より後にしてください。'),true);return;}
      range[key]=ms;$(id).value=ms/1000;persist();drawPromptVersion(s);
    };
  }
  $('anchorRelease').onchange=()=>{
    const s=active(),input=$('anchorRelease'),value=input.value===''?0:input.valueAsNumber;
    if(!Number.isFinite(value)||value<0||value>1){input.value=s.keyframeUntil??0;notice(tr('キーフレームの解除しきい値は0〜1で指定してください。'),true);return;}
    s.keyframeUntil=value;input.value=value;persist();drawPromptVersion(s);
  };
  $('speechClarity').onchange=()=>{active().speechClarity=$('speechClarity').checked;persist();};
  $('sound').onchange=()=>{const s=active(),file=$('sound').value;s.audio=file==='@reference'?'forced':'external';s.sound=file==='@reference'?'':file;persist();drawTimeline();drawSlots();drawPromptVersion(s);};
  $('sampler').onchange=()=>{active().sampler=$('sampler').value;persist();drawAdvanced();};
  $('steps').onchange=guarded(()=>{
    const s=active(),steps=$('steps').valueAsNumber;
    if(!Number.isSafeInteger(steps)||steps<1){
      $('steps').value=s.steps;
      throw Error(tr('ステップ数は1以上の整数で指定してください。'));
    }
    setSamplingSteps(s,steps);
    persist();drawAdvanced();
  });
  $('samplingSchedule').onchange=guarded(()=>{
    const s=active(),schedule=$('samplingSchedule').value;
    const sigmas=s.customSigmas||'1, 0.7, 0.3, 0';
    const steps=schedule==='custom'?sigmaKnots(sigmas).length-1:fixedScheduleSteps(schedule)??s.steps;
    Object.assign(s,{sampler:samplerFor(s),...shiftFor(s),schedule,steps});
    delete s.presetSettings;
    if(schedule==='custom')s.customSigmas=sigmas;
    persist();drawEditor();
  });
  const resize=guarded(async()=>{const s=active(),mp=$('megapixels').valueAsNumber,ratio=$('ratioPreset').value;
    if(!Number.isFinite(mp)||mp<=0)throw Error(tr('画素数は正の値を入力してください。'));
    s.autoImageSize=false;s.megapixels=mp;s.ratioPreset=ratio;s.followRatio=ratio==='asset';
    if(s.followRatio&&$('aspectSource').value){
      s.ratioAsset=$('aspectSource').value;s.shelfRatio=!assigned(s).includes(s.ratioAsset);await followAspect(s);
    }else{
      const [w,h]=ratio==='asset'||ratio==='current'?(s.aspect?[s.aspect.width,s.aspect.height]:[s.width,s.height]):ratio.split(':').map(Number);
      [s.width,s.height]=dimensions(w,h,mp,s.schedule===x2Schedule?x2Grid:32);
      if(ratio!=='current')delete s.aspect;
    }
    fillSizes();aspectChoices();persist();});
  $('megapixels').onchange=$('ratioPreset').onchange=resize;
  $('mpChoices').onclick=async event=>{
    const value=event.target.closest('[data-mp]')?.dataset.mp;
    if(!value)return;
    $('megapixels').value=value;$('mpChoices').hidePopover();$('megapixels').focus();await resize();
  };
  $('aspectSource').onchange=()=>{if(active().followRatio)resize();};
  bindDrop($('soundField'),async dt=>{const shot=active();assign(shot,'sound',await droppedAssets(dt));},({kind,count})=>['file','audio','video'].includes(kind)&&count<=1?tr('音声に配置'):'');
}
function wireBoundaries(){
  const main=document.querySelector('main'),work=document.querySelector('.workspace');
  const left=document.querySelector('.ez-library'),right=document.querySelector('.ez-inspector'),track=document.querySelector('.ez-timeline');
  const fixed={libraryWidth:null,editorWidth:null,timelineHeight:null};
  function fit(){
    const available=work.clientWidth-14;
    if(available<645)return;
    const [minLeft,minRight,minPreview]=[132,260,208];
    const leftSize=left.getBoundingClientRect().width,rightSize=right.getBoundingClientRect().width;
    if(fixed.libraryWidth!==null&&fixed.editorWidth!==null){
      const library=Math.max(minLeft,Math.min(fixed.libraryWidth,available-minRight-minPreview));
      const editor=Math.max(minRight,Math.min(fixed.editorWidth,available-library-minPreview));
      work.style.setProperty('--library-width',library+'px');
      work.style.setProperty('--editor-width',editor+'px');
    }else if(fixed.libraryWidth!==null){
      work.style.setProperty('--library-width',Math.max(minLeft,Math.min(fixed.libraryWidth,available-rightSize-minPreview))+'px');
    }else if(fixed.editorWidth!==null){
      work.style.setProperty('--editor-width',Math.max(minRight,Math.min(fixed.editorWidth,available-leftSize-minPreview))+'px');
    }
    if(fixed.timelineHeight!==null){
      const remaining=main.clientHeight-(main.clientHeight-work.clientHeight-track.clientHeight)-150;
      const size=Math.max(106,Math.min(fixed.timelineHeight,remaining));
      track.style.setProperty('--timeline-height',size+'px');track.classList.add('resizedTimeline');
    }
  }
  for(const [id,key,pane,axis,sign] of [
    ['libraryBoundary','libraryWidth',left,'x',1],['editorBoundary','editorWidth',right,'x',-1],
    ['timelineBoundary','timelineHeight',track,'y',-1]
  ]){
    const handle=$(id),height=axis==='y',coord=height?'clientY':'clientX',dimension=height?'height':'width';
    let drag=null;
    const resize=value=>{fixed[key]=value;fit();handle.setAttribute('aria-valuenow',Math.round(pane.getBoundingClientRect()[dimension]));};
    handle.onpointerdown=e=>{
      if(e.button!==0||drag)return;
      e.preventDefault();handle.focus({preventScroll:true});handle.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,at:e[coord],size:pane.getBoundingClientRect()[dimension]};
    };
    handle.onpointermove=handle.onpointerup=e=>{if(drag?.id===e.pointerId)resize(drag.size+(e[coord]-drag.at)*sign);};
    handle.onlostpointercapture=()=>{drag=null;};
    handle.onkeydown=e=>{
      const keys=height?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
      if(!keys.includes(e.key))return;e.preventDefault();
      resize(pane.getBoundingClientRect()[dimension]+(e.key===keys[0]?-20:20)*sign);
    };
  }
  window.addEventListener('resize',fit);
}
function selectTab(tab){
  const list=tab.parentElement;
  for(const item of list.querySelectorAll('[role="tab"]')){
    const selected=item===tab;
    item.setAttribute('aria-selected',String(selected));
    item.tabIndex=selected?0:-1;
    $(item.getAttribute('aria-controls')).hidden=!selected;
  }
  if(list.id==='settingsTabs'){
    $('setupFeedback').hidden=tab.id!=='setupTab'&&tab.id!=='downloadTab';
    $('settingsDialog').querySelector('.preferencesBody').scrollTop=0;
    if(tab.id==='memoryTab'&&$('settingsDialog').open)void refreshResident();
  }else{
    if(tab.id==='modelTab')refreshRecordedWeights(active());
    // On a short screen, bring the selected settings into view without scrolling the page.
    const inspector=list.closest('.ez-inspector'),panel=$(tab.getAttribute('aria-controls'));
    const capacity=inspector.clientHeight-list.offsetHeight-16;
    const bottom=list.getBoundingClientRect().bottom+Math.min(panel.offsetHeight,capacity)+8;
    const overflow=bottom-inspector.getBoundingClientRect().bottom;
    if(overflow>0)inspector.scrollTop+=Math.ceil(overflow);
  }
}
function wireSettingsTabs(){
  for(const list of [$('shotTabs'),$('settingsTabs')]){
    for(const tab of list.querySelectorAll('[role="tab"]'))tab.onclick=()=>selectTab(tab);
    list.onkeydown=event=>{
      const tabs=[...list.querySelectorAll('[role="tab"]:not([hidden])')];
      const i=tabs.indexOf(event.target);
      if(i<0)return;
      const destinations={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
      const target=tabs[destinations[event.key]];
      if(!target)return;
      event.preventDefault();selectTab(target);target.focus();
    };
  }
}
function wireStudio(){
  wireSettingsTabs();
  $('scope').onchange=drawHistory;$('manageAssets').onclick=()=>openMedia();
  for(const close of document.querySelectorAll('dialog .close'))close.onclick=()=>close.closest('dialog').close();
  for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',()=>dialog.querySelector('.dialogError')?.remove());
  $('applyAspect').onclick=guarded(async()=>{const s=active();s.autoImageSize=false;
    s.ratioPreset='asset';s.followRatio=true;s.megapixels??=(s.width*s.height)/1e6;s.ratioAsset=$('aspectSource').value;s.shelfRatio=!assigned(s).includes(s.ratioAsset);
    await followAspect(s,true);});
  let editing,settingsSave=Promise.resolve();
  function saveStudioSettings(value){
    const task=settingsSave.then(async()=>{cfg.preferences=await api('/api/settings',value);});
    settingsSave=task.catch(()=>{});
    return task;
  }
  function drawPaths(){
    $('paths').textContent=tr('ショットのモデルフォルダー　')+active().engineConfig.modelRoot+tr('\n出力　')+cfg.paths.outputs+tr('\n素材　')+cfg.paths.media;
  }
  function showSetup(selectEngine,initialReview){
    openSetupPanel($('settingsDialog'),api,{
      selectEngine,initialReview,onEngineChanged:drawEngineOptions,
      modelRoot:active().engineConfig.modelRoot,
      onWeightsInstalled:async root=>{
        await scanLibrary(root);
        if(active().engineConfig.modelRoot===root)drawEditor();
      }
    });
  }
  const engineMenu=$('engineMenu');
  function drawEngineOptions(selection){
    const changed=cfg.preferences.standardEngine!==selection.id;
    cfg.preferences.standardEngine=selection.id;
    cfg.featureEngine=selection.options.find(option=>option.id===selection.id)?.feature;
    const engineLabel=option=>'Tela v'+option.version+' · '+(option.automatic?tr('自動')+' → ':'')+option.cuda;
    const current=selection.options.find(option=>option.id===selection.id);
    cfg.standardEngineLabel=current?engineLabel(current):'Tela';
    const menu=$('engineOptions');menu.replaceChildren();
    for(const option of selection.options){
      const title=engineLabel(option);
      const item=button(title+(option.ready?'':' · '+tr('未導入')),guarded(async()=>{
        if(!option.ready){engineMenu.hidePopover();showSettings(option.id);return;}
        const state=await api('/api/setup/engine',{id:option.id});
        if(engineMenu.matches(':popover-open'))engineMenu.hidePopover();
        drawEngineOptions(state);
        notice(tr('エンジンを切り替えました。次に投入するショットから適用されます。'));
      }));
      item.setAttribute('aria-pressed',String(option.id===selection.id));
      item.disabled=option.ready&&option.id===selection.id;
      menu.append(item);
    }
    if(changed)drawAdvanced();
    aspectChoices();
  }
  const refreshEngines=guarded(async()=>drawEngineOptions(await api('/api/setup/engine')));
  engineMenu.addEventListener('beforetoggle',event=>{
    if(event.newState!=='open')return;
    const anchor=$('engineMenuButton').getBoundingClientRect();
    engineMenu.style.top=anchor.bottom+4+'px';
    engineMenu.style.left=Math.max(12,Math.min(anchor.left,innerWidth-247))+'px';
    void refreshEngines();
  });
  void refreshEngines();
  function updateLanguage(choice){
    const previous=locale();
    applyLocale(choice,cfg.systemLocale);
    if(previous!==locale()){notice('');void refreshEngines();if($('settingsDialog').open)showSetup();}
    for(const a of assets.values())localFrame(a);
    const labels=componentLabels();
    for(const row of document.querySelectorAll('[data-component-label]')){
      row.firstChild.textContent=labels[row.dataset.componentLabel];
      const select=row.querySelector('select');
      if(select.dataset.autoTitle)select.title=labels[row.dataset.componentLabel];
      row.querySelector('.weightFile button').replaceWith(fileButton(row.querySelector('select')));
    }
    drawPaths();drawAssets();drawEditor();
    if(view)preview(view.kind,view.id);else previewShot();
    refreshResident();
  }
  function showSettings(engine,initialReview,page){
    const weights=initialReview?.modelIds?.some(id=>id.startsWith('loras/'));
    selectTab($(page||(weights?'downloadTab':engine||initialReview?'setupTab':'generalTab')));
    $('settingsDialog').querySelector('.dialogError')?.remove();
    editing={};showLibrarySettings(cfg.preferences);$('prefBudget').value=defaultBudget();
    drawPaths();showSetup(engine,initialReview);$('settingsDialog').showModal();refreshResident();
  }
  async function offerCodecSetup(automatic){
    const shot=active(),folder=shot.engineConfig.modelRoot;
    const state=await api('/api/setup/status?modelRoot='+encodeURIComponent(folder));
    if(shot!==active()||shot.refTokens!=='codec'||shot.engineConfig.modelRoot!==folder)return;
    const selected=state.engineOptions.find(option=>option.id===state.engine);
    const engine=usesSteppe(shot)?state.featureEngine:selected;
    const key='tela-studio-codec-setup-v2:'+folder+':'+(engine.packageId||engine.id);
    if(automatic&&localStorage.getItem(key))return;
    const codecModel='loras/codecopsd_minimax_h3_ref2va.safetensors';
    const ids=engine.ready?[]:[engine.packageId||engine.id];
    if(!state.tools.ffmpeg||!state.tools.ffprobe)ids.push('ffmpeg');
    const hasLora=shot.codecLora||loraRows(shot).some(row=>row.file&&row.method==='ref')||
      catalogs.get(folder)?.loras.some(file=>baseName(file).toLowerCase()==='codecopsd_minimax_h3_ref2va')||
      state.models.some(model=>model.id===codecModel&&model.present);
    const modelIds=hasLora?[]:[codecModel];
    if(!ids.length&&!modelIds.length){
      if(!automatic)showSettings(undefined,undefined,'downloadTab');
      return;
    }
    if($('settingsDialog').open)return;
    localStorage.setItem(key,'1');
    showSettings(undefined,{ids,modelIds});
  }
  $('generationPreset').onchange=()=>drawGenerationPreset(active());
  $('applyGenerationPreset').onclick=guarded(async()=>{
    const shot=active(),user=userRecipe();
    if(shot.mode==='still')return;
    if(user){
      let settings=user.settings;
      if(savedOptions(settings).weights){
        settings=relocateModelLibrary(structuredClone(settings),cfg.preferences.retiredModelRoots,cfg.paths.defaultModels);
        modelPresetId='';
      }
      applyGenerationSettings(shot,settings);
      finishPreset(shot);
      return;
    }
    const preset=selectedRecipe(shot,$('generationPreset').value);
    if(!preset)return;
    if(preset.knots&&Object.hasOwn(viggleRecipes,$('generationPreset').value)){
      if(!preset.model)throw Error(tr('Viggleの専用モデルを diffusion_models に置いて再読み込みしてください。')+' '+preset.checkpoint+' / '+preset.alternate);
      const reset=[...loraRows(shot).map(l=>l.file),shot.mask&&tr('参照マスク'),shot.refTokens==='codec'&&'CodecOPSD',
        shot.refTokens==='pcrg'&&'PCRG',shot.audio==='external'&&tr('音声の素材'),shot.speechClarity&&tr('声を明瞭にする'),
        shot.performance?.spectral&&shot.performance.spectral!=='off'&&'Spectral Tracing'].filter(Boolean);
      if(reset.length&&!confirm(tr('次の設定を外してViggleの専用モデルと元動画の音声に切り替えますか？')+'\n'+reset.join('\n')))return;
      modelPresetId='';applyViggleRecipe(shot,preset);
      finishPreset(shot);selectTab($('generationTab'));$('remakeGuide').focus();
      return;
    }
    if(preset.checkpoint&&!preset.model)throw Error(tr('モデルフォルダーにプリセットのチェックポイントがありません。')+' '+preset.checkpoint);
    if(preset.adapter){
      const groups=catalogs.get(shot.engineConfig.modelRoot)||emptyCatalog;
      const adapter=matchingWeight(preset.adapter,dwdFiles(groups));
      if(!adapter){
        showSettings(undefined,{ids:[],modelIds:['adapters/'+preset.adapter]});
        return;
      }
      const files=loraRows(shot).map(row=>row.file).filter(Boolean);
      const options=[shot.chunked&&tr('区間の継ぎ目補正'),usesSteppe(shot)&&'Steppe',
        shot.refTokens==='codec'&&'CodecOPSD',shot.refTokens==='pcrg'&&'PCRG',shot.mask&&tr('参照マスク')].filter(Boolean);
      if((files.length||options.length)&&!confirm(tr('次の設定をオフにしてDWDプリセットを適用しますか？')+'\n'+[...files,...options].join('\n')))return;
      modelPresetId='';
      leaveRemake(shot);
      writeLoraRows(shot,[]);
      Object.assign(shot,preset.settings,{model:preset.model,refTokens:'full',mask:''});
      shot.engineConfig.components={...shot.engineConfig.components,'dwd-adapter':adapter};
      delete shot.presetSettings;
      delete shot.upscale;
      finishPreset(shot);
      return;
    }
    if(shot.remake&&!preset.model)throw Error(tr('モデルフォルダーにプリセットのチェックポイントがありません。'));
    const adapter=preset.lora&&presetLora(shot,preset);
    if(preset.lora&&!adapter){
      showSettings(undefined,{ids:[],modelIds:['loras/'+preset.lora]});
      return;
    }
    const rows=loraRows(shot);
    const switching=rows.filter(row=>isSpeedLora(row)&&baseName(row.file).toLowerCase()!==baseName(adapter).toLowerCase());
    if(switching.length&&!confirm(tr('以下の高速化LoRAを外してプリセットを適用しますか？')+'\n'+
      switching.map(row=>row.file+' ('+(row.method||'branch')+')').join('\n')))return;
    if(switching.length||adapter){
      const keep=rows.filter(row=>!switching.includes(row)&&(row.method==='ref'||!adapter||baseName(row.file).toLowerCase()!==baseName(adapter).toLowerCase()));
      const method=preset.method||(/(?:^|[_-])(?:int8|bf16)(?:[_-]|$)/i.test(baseName(preset.model))?'fold':'branch');
      writeLoraRows(shot,adapter?[{file:adapter,strength:1,method},...keep]:keep);
    }
    leaveRemake(shot);
    const {performance,...settings}=preset.settings;
    Object.assign(shot,settings);
    if(performance)shot.performance={...shot.performance,...performance};
    if(preset.model||switching.length||adapter)modelPresetId='';
    if(preset.model){shot.model=preset.model;shot.manualWeights=true;}
    delete shot.presetSettings;
    finishPreset(shot);
  });
  $('codecSetup').onclick=guarded(()=>offerCodecSetup(false));
  async function offerSteppeSetup(automatic){
    const shot=active(),folder=shot.engineConfig.modelRoot;
    const key='tela-studio-steppe-setup-v1:'+folder;
    const state=await api('/api/setup/status?modelRoot='+encodeURIComponent(folder));
    if(active()!==shot||!usesSteppe(shot)||shot.engineConfig.modelRoot!==folder||$('settingsDialog').open)return;
    const engine=state.featureEngine;
    const ids=engine?.id&&!engine.ready?[engine.id]:[];
    const modelReady=state.models.some(entry=>entry.id===steppeModelId&&entry.present);
    const promptKey=key+':'+(engine?.cuda||'');
    if(automatic&&((!ids.length&&modelReady)||localStorage.getItem(promptKey)))return;
    localStorage.setItem(promptKey,'1');
    showSettings(undefined,{ids,modelIds:[steppeModelId]});
  }
  $('upscale').onchange=guarded(async()=>{
    const shot=active();
    if($('upscale').value==='steppe')shot.upscale='steppe';else delete shot.upscale;
    persist();drawAdvanced();aspectChoices();
    if(usesSteppe(shot))await offerSteppeSetup(true);
  });
  const setSteppeScale=guarded(value=>{
    const shot=active(),input=$('steppeScale');
    try{shot.steppeScale=steppeMultiplier(value);}
    finally{input.value=shot.steppeScale??2;}
    persist();aspectChoices();
  });
  $('steppeScale').onchange=event=>setSteppeScale(event.currentTarget.valueAsNumber);
  $('steppeChoices').onclick=event=>{
    const value=event.target.closest('[data-scale]')?.dataset.scale;
    if(value){$('steppeChoices').hidePopover();$('steppeScale').focus();void setSteppeScale(value);}
  };
  $('steppeSetup').onclick=guarded(()=>offerSteppeSetup(false));
  $('refTokens').addEventListener('change',guarded(event=>{
    if(event.target.value==='codec')return offerCodecSetup(true);
  }));
  $('settingsOpen').onclick=()=>showSettings();
  $('language').onchange=()=>{
    const choice=$('language').value;
    updateLanguage(choice);
    void saveStudioSettings({language:choice}).catch(error=>{
      if($('language').value===choice){$('language').value=cfg.preferences.language??'auto';updateLanguage($('language').value);}
      notice(error.message,true);
    });
  };
  $('prefBudget').onchange=guarded(async event=>{
    const field=event.currentTarget,budget=explicitVramBudget(field.value,defaultBudget());
    field.value=budget;
    try{await saveStudioSettings({budget});}
    finally{if(field.value===budget)field.value=defaultBudget();}
  });
  $('savePrefs').onclick=guarded(async()=>{
    await settingsSave;
    if(!$('idleMinutes').checkValidity()){
      selectTab($('memoryTab'));$('idleMinutes').focus();
    }
    editing.budget=explicitVramBudget($('prefBudget').value,defaultBudget());collectLibrarySettings(editing);
    await saveStudioSettings({...editing});
    updateLanguage(cfg.preferences.language);$('settingsDialog').close();
    if(!cfg.preferences.autosave)localStorage.removeItem(storage);else persist();
    notice(tr('設定を保存しました。'));
  });
  $('doctor').onclick=guarded(async()=>{$('diagnosis').textContent=tr('診断中…');try{const d=await api('/api/doctor?folder='+encodeURIComponent(active().engineConfig.modelRoot));$('diagnosis').textContent=JSON.stringify(d,null,2);}catch(e){$('diagnosis').textContent=message(e.message);}});
  $('backend').onchange=()=>{void refreshResident();};
  $('residentInfo').addEventListener('beforetoggle',e=>{if(e.newState==='open'){positionResidentInfo();void refreshResident();}});
  $('quickBackend').onchange=guarded(async()=>{
    const field=$('quickBackend'),backend=field.value;
    field.disabled=true;++residentRead;
    try{cfg.preferences=await api('/api/resident/mode',{backend});}
    finally{field.disabled=false;await refreshResident();}
  });
  window.addEventListener('resize',()=>{if($('residentInfo').matches(':popover-open'))positionResidentInfo();});
  const releaseModel=unload=>guarded(async()=>{
    if(residentAction)return;
    residentAction=true;$('freeResident').disabled=$('stripFree').disabled=true;++residentRead;
    if(residentSnapshot)drawResidentStrip({...residentSnapshot,state:unload?'stopping':'releasing',model:null,loras:[]},tr(unload?'終了中':'解放中'));
    try{await api(unload?'/api/resident/unload':'/api/resident/free',{});}finally{residentAction=false;await refreshResident();}
  });
  $('stripFree').onclick=$('freeResident').onclick=releaseModel(false);
  $('stripUnload').onclick=$('unloadResident').onclick=releaseModel(true);
  async function pollResident(){
    if(!document.hidden&&!residentAction)await refreshResident();
    setTimeout(pollResident,1500);
  }
  pollResident();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshResident();});
  setInterval(()=>{drawElapsed();drawReleaseTime();},500);
}
function wire(){
  const duration=$('durationSeconds'),choices=$('durationChoices'),menu=$('durationMenu');
  function commitDuration(seconds){
    const frames=durationFrames(seconds);
    if(frames===null){notice(tr('有効な秒数を入力してください。'),true);fillDuration();return;}
    const s=active();
    if(s.frames!==frames)delete s.adopted;
    s.requestedSeconds=seconds;s.frames=frames;
    notice('');persist();fillDuration();drawTimeline();aspectChoices();previewShot();
  }
  duration.onchange=()=>commitDuration(duration.valueAsNumber);
  duration.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const value=Number.isFinite(duration.valueAsNumber)?duration.valueAsNumber:active().frames/24;
    const next=Number((value+(e.key==='ArrowUp'?1:-1)).toFixed(6));
    commitDuration(Math.min(maxSeconds,Math.max(minSeconds,next)));
  };
  const budgetFields=['budget','prefBudget'];
  const budgetMenus=budgetFields.map(id=>[$(id+'Choices'),$(id+'Menu')]);
  for(const [popover,trigger] of [[choices,menu],[$('mpChoices'),$('mpMenu')],[$('steppeChoices'),$('steppeMenu')],...budgetMenus]){
    popover.addEventListener('beforetoggle',event=>{
      if(event.newState!=='open')return;
      const r=trigger.getBoundingClientRect(),below=innerHeight-r.bottom;
      popover.style.left=Math.max(8,Math.min(innerWidth-108,r.right-100))+'px';
      popover.style.top=below>=248?r.bottom+4+'px':'auto';
      popover.style.bottom=below>=248?'auto':innerHeight-r.top+4+'px';
    });
  }
  for(const id of budgetFields){
    const field=$(id),popover=$(id+'Choices');
    popover.addEventListener('beforetoggle',event=>{
      if(event.newState!=='open')return;
      popover.replaceChildren(...['4gb','6gb','8gb','10gb','12gb','16gb','24gb'].map(value=>
        button(value.replace('gb',' GB'),()=>{
          popover.hidePopover();
          field.value=value;
          field.dispatchEvent(new Event('change',{bubbles:true}));
          field.focus();
        })));
    });
  }
  choices.addEventListener('click',e=>{
    const preset=e.target.closest('[data-seconds]');
    if(!preset)return;
    commitDuration(Number(preset.dataset.seconds));choices.hidePopover();duration.focus();
  });
  $('budget').onchange=event=>{
    const field=event.currentTarget;
    field.value=active().budget=explicitVramBudget(field.value,defaultBudget());
    drawGenerationBrief(active());
    persist();
  };
  for(const k of ['name','prompt','model','seed','width','height','spark']){
    $(k).addEventListener(['name','prompt'].includes(k)?'input':'change',()=>{
      const s=active(),field=$(k);
      s[k]=k==='spark'?field.checked:['width','height'].includes(k)?field.valueAsNumber:field.value;
      if(k==='seed'&&/^-?[0-9]+$/.test(field.value.trim())&&Number.isSafeInteger(Number(field.value)))s.seed=Number(field.value);
      if(k==='name'){s.customTitle=true;delete s.copyCount;}
      if(k==='model'){
        s.manualWeights=true;
        if(s.schedule===dwdSchedule&&s.presetSettings?.weights)delete s.presetSettings.weights.model;
        drawEditor();
      }
      if(k==='spark'){drawAcceleration(s);drawGenerationBrief(s);}
      if(k==='width'||k==='height'){
        s.autoImageSize=false;s.followRatio=false;delete s.megapixels;delete s.ratioPreset;delete s.aspect;fillSizes();aspectChoices();
      }persist(['name','prompt'].includes(k)?s.id+k:'');if(k==='name')drawTimeline();
    });
  }
  $('addShot').onclick=()=>{const s=newShot(project.shots.length+1,active(),'fl');project.shots.push(s);project.active=s.id;persist();drawEditor();previewShot();};
  $('duplicate').onclick=()=>{const a=project.shots,s=structuredClone(active());s.id=crypto.randomUUID();s.name+=tr(' コピー');s.copyCount=(s.copyCount||0)+1;delete s.adopted;for(const choice of Object.values(s.modeChoices||{}))delete choice.adopted;a.splice(a.indexOf(active())+1,0,s);project.active=s.id;persist();drawEditor();};
  $('remove').onclick=()=>{const a=project.shots,i=a.indexOf(active());if(a.length<2)return;a.splice(i,1);project.active=a[Math.min(i,a.length-1)].id;persist();drawEditor();previewShot();};
  $('left').onclick=()=>moveShot(project.active,project.shots.indexOf(active())-1);$('right').onclick=()=>moveShot(project.active,project.shots.indexOf(active())+1);
  $('addMedia').onclick=()=>$('files').click();$('files').onchange=guarded(async()=>{const files=Array.from($('files').files);$('files').value='';await upload(files);});
  bindDrop(document.querySelector('.ez-library'),dt=>upload(Array.from(dt.files)),info=>info.files?tr('素材を追加'):'');
  window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>e.preventDefault());

  $('closeGenerationError').onclick=clearGenerationError;
  $('generationModelFolder').onclick=()=>{
    clearGenerationError();
    selectTab($('modelTab'));$('modelPaths').open=true;
    $('changeRoot').click();
  };
  $('render').onclick=guarded(()=>submit([active()]));$('all').onclick=guarded(()=>submit(project.shots));$('logs').ontoggle=guarded(loadLog);
  $('chain').onclick=guarded(openChain);
  $('chainForm').onsubmit=async event=>{
    event.preventDefault();
    const start=$('chainStart');
    if(start.disabled)return;
    start.disabled=true;
    const shots=videoShots(),links=[false,...[...$('chainRows').querySelectorAll('select')].map(select=>select.value==='previous')];
    try{
      validateChain(shots,links);
      await submit(shots,false,{links,join:$('chainJoin').checked});
      $('chainDialog').close();
    }catch(error){$('chainError').textContent=message(error.message);}
    finally{start.disabled=false;}
  };
  $('join').onclick=guarded(()=>submit(project.shots.filter(s=>s.mode!=='still'),true));
}
function clearGenerationError(){
  const alert=$('generationError');
  if(alert.matches(':popover-open'))alert.hidePopover();
}
function showGenerationError(error){
  const text=error||'生成に失敗しました。';
  $('generationErrorText').textContent=message(text);
  $('generationModelFolder').hidden=!(/ファイルが見つかりません。 .+\.safetensors|使用モデルを選んでください。|存在するフォルダーの絶対パス|モデルフォルダーまたはチェックポイント/.test(text));
  const alert=$('generationError');
  if(!alert.matches(':popover-open'))alert.showPopover();
}
const videoShots=()=>project.shots.filter(s=>s.mode!=='still');
function openChain(){
  const shots=videoShots();
  if(shots.length<2)throw Error(tr('連続生成には動画ショットを2つ以上選んでください。'));
  timeline.pause();
  const rows=$('chainRows');rows.replaceChildren();
  for(const [index,s] of shots.entries()){
    const row=el('div','chainRow'),label=el('span','',runName(s));
    const first=endpointImage(s,'first'),pin=s.keyframes?.find(p=>p.frame===0);
    const name=assets.get(first||pin?.id)?.name;
    const current=first||pin?name||tr('素材が見つかりません。'):tr('開始画像なし');
    label.title=label.textContent;row.append(label);
    if(!index){
      const source=el('span','',current);source.title=current;row.append(source);
    }else{
      const select=el('select');
      select.setAttribute('aria-label',runName(s)+' · '+tr('開始画像'));
      opt(select,'previous',tr('前の最終フレーム'));
      opt(select,'keep',current);
      select.value=first||pin?'keep':'previous';
      select.title=tr('この連続生成だけに適用します。プロジェクトの開始画像は変更しません。')+'\n'+current;
      row.append(select);
    }
    rows.append(row);
  }
  $('chainError').textContent='';$('chainJoin').checked=false;$('chainDialog').showModal();
}
async function submit(shots,joining=false,chain){
  clearGenerationError();
  $('render').disabled=$('all').disabled=$('chain').disabled=$('join').disabled=true;
  try{
    if(!joining){
      await Promise.all(shots.map(s=>pendingLibraries.get(s)));
      if(shots.some(pausedPreset))throw Error('この旧生成方式は保留中です。生成設定でスケジュールを選び直してください。');
      if(shots.some(s=>s.schedule!==dwdSchedule&&!s.model))throw Error('生成モデルを見つけられません。モデルフォルダーまたはチェックポイントを指定してください。');
      for(const s of shots)if(s.followRatio)await followAspect(s);
    }
    const batch=shots.map(({modeChoices,lmText,...s})=>({...s,budget:explicitVramBudget(s.budget,defaultBudget()),name:runName(s),projectId:project.projectId,refs:s.mode==='fl'?[]:s.mode==='still'?s.refs.filter(id=>assets.get(id)?.kind==='image'):s.refs}));
    const ids=chain?await api('/api/chain',{shots:batch,...chain}):await api(joining?'/api/sequence':'/api/jobs',batch);
    for(const id of ids)submitted.add(id);
    logId=ids[0];notice(joining?tr('動画の連結をキューに追加しました。'):shots.length+tr(' ショットをキューに追加しました。'));await refresh();
  }catch(error){showGenerationError(error.message);throw error;}finally{$('render').disabled=$('all').disabled=$('chain').disabled=$('join').disabled=false;}
}
async function loadLog(){if(logId&&$('logs').open){const id=logId;const {text}=await api('/jobs/'+id+'/log');if(logId===id)$('logText').textContent=text||tr('ログを待っています。');}}
async function refresh(){
  const request=++historyRequest;
  const data=await api('/api/jobs?since='+encodeURIComponent(historyVersion));
  // A manual refresh (enqueue/cancel) may finish before an older poll.
  if(request<historyReceived)return;
  historyReceived=request;
  if(Array.isArray(data)){
    // Existing servers can serve the updated UI until the next restart.
    historyVersion='';
    const signature=JSON.stringify(data);
    if(legacyJobs===signature)return loadLog();
    legacyJobs=signature;
  }else if(data.updates){
    for(const job of data.updates){
      const index=jobs.findIndex(j=>j.id===job.id);
      if(index<0){historyVersion='';continue;}
      jobs[index]=job;
      const slot=queue.findIndex(j=>j.id===job.id);
      if(slot>=0)queue[slot]=job;
      const percent=$('progress-'+job.id);
      if(percent&&percent.textContent!==runningPercent(job))percent.textContent=runningPercent(job);
    }
    if(data.updates.length)drawProgress();
    return loadLog();
  }else{
    legacyJobs='';
    historyVersion=data.version;
  }
  jobs=Array.isArray(data)?data:data.jobs;
  queue=orderedQueue(jobs,data.queue);
  let added=false;
  for(const {chainFrame} of jobs)if(chainFrame&&!assets.has(chainFrame.id)){
    assets.set(chainFrame.id,localFrame(chainFrame));added=true;
  }
  if(added){drawAssets();drawAdvanced();}
  const previous=takes;
  takes=new Map(jobs.filter(hasResult).map(j=>[j.id,j]));
  for(const take of data.playback||[])takes.set(take.id,{...take,removedFromHistory:true});
  if(logId&&!jobs.some(j=>j.id===logId)){
    logId=null;$('logs').open=false;$('logText').textContent=tr('履歴未選択');
  }
  for(const id of runWeightRecords.keys())if(!takes.has(id)||takes.get(id).removedFromHistory)runWeightRecords.delete(id);
  if(project.shots.some(s=>s.adopted&&previous.has(s.adopted)!==takes.has(s.adopted)))drawTimeline();
  drawProgress();drawHistory(true);refreshRecordedWeights(active());
  if(view?.kind==='job'){
    const now=takes.get(view.id);
    if(!now||now.removedFromHistory&&active().adopted!==view.id)previewShot();
    else $('unassignTake').hidden=!now.removedFromHistory;
  }
  for(const j of jobs){
    if(submitted.has(j.id)&&!['waiting','running'].includes(j.state)){
      submitted.delete(j.id);
      if(hasResult(j)&&(j.videoAction||active().id===j.shotId||j.mode==='sequence'))preview('job',j.id);
      if(hasResult(j)&&j.mode!=='sequence'&&!j.videoAction){const shot=project.shots.find(s=>belongs(j,s)&&s.mode===j.mode);if(shot&&!shot.adopted){shot.adopted=j.id;persist();drawTimeline();drawHistory(true);}}
      if(j.state==='failed'){logId=j.id;$('logs').open=true;showGenerationError(j.error);notice(runName(j)+tr(' の生成に失敗しました。生成ログを確認してください。'),true);}
      else if(hasResult(j))notice(j.exportError?tr('生成済み。指定先への保存に失敗しました。 ')+message(j.exportError):runName(j)+tr(' を保存しました。'));
    }
  }
  await loadLog();
}
await guarded(async()=>{
  cfg=await api('/api/config');applyLocale(cfg.preferences.language,cfg.systemLocale);assets=new Map(cfg.assets.map(a=>[a.id,localFrame(a)]));
  await scanLibrary(cfg.paths.defaultModels||cfg.paths.models).catch(()=>{});
  let initialExample=false;
  try{const raw=cfg.preferences.autosave===false?null:localStorage.getItem(storage);project=raw?readProject(JSON.parse(raw)):firstProject();initialExample=!raw&&!!cfg.example;}catch{project=fresh();notice(tr('下書きを読み込めませんでした。保存したプロジェクトを開いてください。'),true);}
  wire();wireBoundaries();wireStudio();wireEditor();drawAssets();drawEditor();
  if(initialExample)await guarded(()=>followAspect(active()))();
  await refresh();previewShot();
  livePreview=createLivePreview($('viewer'),$('livePreview'),(job,frame)=>
    runName(job)+' · '+tr('生成中')+(frame.steps>0?' '+frame.step+' / '+frame.steps:''));
  livePreview.update(progressJob);
  if(!sessionStorage.getItem('studio-media-setup-prompt')){
    api('/api/setup/status').then(({tools,vcRuntime,engineReady})=>{
      if(tools.ffmpeg&&tools.ffprobe&&vcRuntime.state!=='missing'&&engineReady)return;
      if(document.querySelector('dialog[open]'))return;
      sessionStorage.setItem('studio-media-setup-prompt','1');
      $('settingsOpen').click();selectTab($('setupTab'));
    }).catch(()=>{});
  }
  const poll=async()=>{try{await refresh();}catch(e){notice(tr('接続を確認してください。 ')+message(e.message),true);}finally{setTimeout(poll,progressJob&&$('livePreview').checked&&!document.hidden?520:1600);}};setTimeout(poll,1600);
})();

