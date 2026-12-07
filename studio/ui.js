import {durationFrames,minSeconds,maxSeconds} from './duration.js';
import {text as tr,message,runName,shotCount,itemCount,applyLocale,locale} from './locale.js';
import {createTimeline} from './timeline.js';
import {createHistoryComparison} from './video-comparison.js';
import {editHistory,projectFiles} from './editor.js';
import {dimensions,sourceVideoFrame,outputCanvas,videoGrid,videoAspectSource,videoGeometry} from './resolution.js';
import {dwdSchedule,dwdNativeModel,dwdAdapter} from './dwd.js';
import {longSchedule,longModel,longVideoVae,longAudioVae,longTextEncoder,longBackendFor,dwdBackendFor,dwdRuntimeHint,dwdContinuumHint} from './continuation.js';
import {presets,presetValues,applyPreset,flPikaSchedule,refPikaSchedule} from './presets.js';
import {migrateX2Shot,x2Grid,x2Schedule,x2AttentionFor,x2AttentionLabels} from './x2.js';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const button=(text,action,title)=>{const b=el('button','',text);b.type='button';b.onclick=action;if(title)b.title=title;return b;};
const opt=(select,value,text)=>select.add(new Option(text,value));
const storage='tela-studio-project-v1', shotDrag='application/x-tela-shot', assetDrag='application/x-tela-asset';
const labels=()=>({fl:tr('動画'),ref:tr('参照動画'),still:tr('静止画')});
const states=()=>({waiting:tr('待機中'),running:tr('生成中'),done:tr('完了'),failed:tr('失敗'),cancelled:tr('中止'),interrupted:tr('中断')});
let cfg,assets,project,assetId=null,view=null,logId=null,lastJobs='',jobs=[],customSize=false,submitted=new Set();
const active=()=>project.shots.find(s=>s.id===project.active);
const edits=editHistory();let timeline;
const selectedTake=s=>jobs.find(j=>j.id===s.adopted&&j.state==='done');
function notice(t,error=false){$('notice').textContent=message(t);$('notice').classList.toggle('error',error);}
function guarded(fn){return async(...args)=>{try{await fn(...args);}catch(e){notice(e.message,true);const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);if(dialog){let error=dialog.querySelector('.dialogError');if(!error){error=el('p','dialogError');error.setAttribute('role','alert');dialog.prepend(error);}error.textContent=message(e.message);}}};}
async function api(route,body,signal){
  const init=body===undefined?{}:{method:'POST',headers:{'X-Tela-Studio':'1'},body:body instanceof File?body:JSON.stringify(body)};
  const res=await fetch(route,{...init,signal});const data=await res.json();if(!res.ok)throw Error(data.error||res.statusText);return data;
}
function defaults(mode,root){
  const shot={mode,model:'',lora:'',strength:1,steps:mode==='still'?6:25,schedule:'engine'};
  if(mode==='fl'||mode==='ref')applyLibraryPreset(shot,mode==='fl'?flPikaSchedule:refPikaSchedule,root);
  return shot;
}
function libraryFor(shot,legacy=false){
  return structuredClone(shot?.engineConfig||{modelRoot:(legacy&&cfg.preferences.modelRoot)||cfg.paths.defaultModels||cfg.paths.models,components:legacy?cfg.preferences.components||{}:{}});
}
function newShot(n,source=null,mode='fl'){
  const engineConfig=libraryFor(source);
  const shot={id:crypto.randomUUID(),name:tr('ショット ')+n,prompt:'',...defaults(mode,engineConfig.modelRoot),engineConfig,
    width:736,height:416,megapixels:.3,ratioPreset:'16:9',autoImageSize:true,frames:durationFrames(5),requestedSeconds:5,seed:-1,
    budget:cfg.preferences.budget,spark:true,attentionPrecision:'auto',audio:'generate',first:'',last:'',refs:[]};
  shot.autoMode=mode!=='still'&&(!source||source.autoMode===true);
  if(source?.mode===mode){
    for(const key of ['model','lora','strength','method','extraLoras','steps','schedule','x2Attention','attentionPrecision','presetSettings']){
      if(source[key]!==undefined)shot[key]=structuredClone(source[key]);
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
      width:384,height:504,megapixels:.193536,ratioPreset:'asset',followRatio:true,seed:42
    });
  }
  return draft;
}
function readProject(raw){
  if(raw?.format!=='tela-studio'||raw.version!==1||!Array.isArray(raw.shots)||!raw.shots.length)throw Error(tr('Tela Studioのプロジェクトを選んでください。'));
  const ids=new Set();
  const shots=raw.shots.map(s=>{
    if(!s||typeof s.id!=='string'||ids.has(s.id)||!Object.hasOwn(labels(),s.mode)||!Array.isArray(s.refs)||!s.refs.every(id=>typeof id==='string'))throw Error(tr('ショットの形式を確認してください。'));
    for(const key of ['name','prompt','model','lora','budget','audio','first','last'])if(typeof s[key]!=='string')throw Error(tr('設定が欠けています。'));
    for(const key of ['width','height','steps','frames','seed'])if(!Number.isSafeInteger(s[key]))throw Error(tr('数値設定を確認してください。'));
    ids.add(s.id);return {strength:1,...migrateX2Shot(s),engineConfig:libraryFor(s,true)};
  });
  return {...raw,shots,projectId:raw.projectId||shots[0].id,hiddenMedia:Array.isArray(raw.hiddenMedia)?raw.hiddenMedia:[],active:ids.has(raw.active)?raw.active:shots[0].id};
}
function persist(group=''){edits.note(project,group);if(cfg.preferences.autosave===false)return;try{localStorage.setItem(storage,JSON.stringify(project));}catch{notice(tr('下書きを保存できません。ファイルに保存してください。'),true);}}
function choose(select,items,value,empty){
  select.replaceChildren();if(empty)opt(select,'',empty);
  for(const text of items)opt(select,text,text);
  if(value&&!items.includes(value))opt(select,value,tr('未配置 · ')+value);
  select.value=value;
}
const sizes=[[768,448],[448,768],[512,320],[640,640],[960,544],[1280,736],[736,1280],[1024,1024]];
function fillSizes(){
  const s=active(),size=s.width+'x'+s.height;
  const step=s.schedule===x2Schedule?x2Grid:32;
  const presets=step===x2Grid?[...sizes.filter(([w,h])=>w%step===0&&h%step===0),[640,1024],[1024,640]]:sizes;
  $('size').replaceChildren();for(const [w,h] of presets)opt($('size'),w+'x'+h,w+' × '+h);
  for(const id of ['width','height'])$(id).step=$(id).min='1';
  opt($('size'),'asset',tr('割り当て素材の比率に追従'));opt($('size'),'custom',tr('カスタム'));customSize=customSize||!presets.some(([w,h])=>w===s.width&&h===s.height);
  $('size').value=s.followRatio?'asset':customSize?'custom':size;$('dimensions').hidden=s.followRatio;
  $('width').value=s.width;$('height').value=s.height;
}
function fillDuration(){
  const s=active(),field=$('durationSeconds');
  const requested=s.requestedSeconds??Math.max(minSeconds,Number((s.frames/24).toFixed(2)));
  field.value=requested;
  const output=(s.frames/24).toLocaleString(locale(),{maximumFractionDigits:2});
  $('durationActual').textContent=tr('生成尺')+' '+output+tr(' 秒');
}
function preview(kind,id){
  const v=$('viewer');v.replaceChildren();view={kind,id};
  const a=kind==='asset'?assets.get(id):jobs.find(j=>j.id===id);
  if(!a){v.append(el('span','empty',tr('素材または生成結果を選択')));$('viewLabel').textContent=tr('素材');return;}
  const video=kind==='asset'?a.kind==='video':a.mode!=='still';
  const node=el(kind==='asset'&&a.kind==='audio'?'audio':video?'video':'img');
  if(node.tagName!=='IMG'){node.controls=true;node.playsInline=true;node.preload='auto';}else node.alt=kind==='asset'?a.name:runName(a);
  node.src=kind==='asset'?'/media/'+id:'/jobs/'+id+'/result';v.append(node);if(video&&kind==='job')node.addEventListener('timeupdate',()=>{if(view?.id===id&&active()?.adopted===id)timeline?.syncVideo(active().id,node.currentTime);});
  $('viewLabel').textContent=kind==='asset'?tr('素材 · ')+a.name:(active().adopted===id?tr('ショットで使用中 · '):tr('生成結果 · '))+runName(a)+' · '+new Date(a.created).toLocaleTimeString(locale());
}
function previewShot(){
  const s=active(), id=(s.mode==='fl'?s.first||s.last:s.refs[0])||assetId;
  if(s.adopted&&jobs.some(j=>j.id===s.adopted&&j.state==='done'))preview('job',s.adopted);else preview('asset',id);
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
  if(!s.autoMode)return;
  const inputs=s.mode==='fl'?[s.first,...s.refs]:s.refs;
  const refs=[...new Set(inputs.filter(id=>assets.has(id)))];
  const mode=refs.length>1||refs.some(id=>assets.get(id).kind==='video')?'ref':'fl';
  if(mode==='ref')s.refs=refs;
  else{
    s.first=refs[0]||'';
    s.refs=[];
  }
  if(mode!==s.mode){
    const spark=s.spark;
    applyLibraryPreset(s,mode==='fl'?flPikaSchedule:refPikaSchedule);
    s.spark=spark;
    s.adopted='';
  }
}
function assign(s,role,ids){
  if(!ids.length||!project.shots.includes(s))return;
  if(role==='sound'){if(s.mode==='still'||ids.length!==1||assets.get(ids[0])?.kind!=='audio')throw Error(tr('動画ショットに音声を1件配置してください。'));s.sound=ids[0];s.audio='external';}
  else if(ids.some(id=>assets.get(id)?.kind==='audio'))throw Error(tr('生成設定の「外部音声」で指定してください。'));
  else if(role==='pair'){if(ids.length!==2||ids.some(id=>assets.get(id)?.kind!=='image'))throw Error(tr('開始・終了に使う画像を2枚指定してください。'));[s.first,s.last]=ids;}
  else if(role==='first'||role==='last'){
    if(ids.length!==1||assets.get(ids[0])?.kind!=='image')throw Error(tr('この枠には画像を1枚ずつ指定してください。'));
    s[role]=ids[0];
  }else{
    const next=[...new Set([...s.refs,...ids])],videos=next.filter(id=>assets.get(id)?.kind==='video');
    if((s.mode==='still'&&ids.some(id=>assets.get(id)?.kind==='video'))||videos.length>1)throw Error(tr('参照画像と、参照動画モードではガイド動画1本を指定できます。'));
    s.refs=next;
  }
  resolveAutoMode(s);
  if(s.autoImageSize&&(role==='first'||role==='pair'||role==='refs'&&(s.mode==='ref'||s.autoMode)&&!s.followRatio)){
    Object.assign(s,{followRatio:true,ratioPreset:'asset',ratioAsset:videoAspectSource(s,assets),shelfRatio:false});
    delete s.megapixels;
  }
  project.active=s.id;persist();drawEditor();timeline.startOf(s.id);if(s.followRatio)guarded(()=>followAspect(s))();preview('asset',ids.at(-1));notice(tr('素材をショットに配置しました。'));
}
function drawSlots(){
  const s=active(),box=$('slots');box.className='slots';box.replaceChildren();
  const roles=s.mode==='fl'?[['first',tr('開始画像')],['last',tr('終了画像')],...(s.autoMode?[['refs',tr('参照素材を追加')]]:[])]:[['refs',s.mode==='still'?tr('参照画像'):tr('参照画像・ガイド動画')]];
  for(const [key,title] of roles){
    const slot=el('div','slot');slot.dataset.role=key;slot.append(el('strong','',title));
    const rows=el('div','items');let pic=0;
    const ids=key==='refs'?s.refs.filter(id=>s.mode!=='still'||assets.get(id)?.kind!=='video'):(s[key]?[s[key]]:[]);
    for(const id of ids){
      const a=assets.get(id),row=el('div'),n=el('span','',(key==='refs'?(a?.kind==='video'?'〈Video 1〉':'〈Picture '+(++pic)+'〉'):'')+(a?.name||tr('素材が見つかりません')));
      n.title=n.textContent;if(a?.kind==='image'){const thumb=el('img','slotThumb');thumb.src='/media/'+id;thumb.alt='';row.append(thumb);}row.append(n,button('×',()=>{if(key==='refs')s.refs=s.refs.filter(x=>x!==id);else s[key]='';resolveAutoMode(s);persist();drawEditor();if(s.followRatio)guarded(()=>followAspect(s))();previewShot();},title+tr('から外す')));rows.append(row);
    }
    const kind=assets.get(assetId)?.kind,compatible=kind==='image'||key==='refs'&&(s.mode==='ref'||s.autoMode)&&kind==='video';
    const controls=el('div','slotButtons'),b=button(compatible?tr('選択素材を配置'):tr('ここにドロップ'),guarded(()=>assign(s,key,[assetId])));b.disabled=!compatible;controls.append(b);slot.append(rows,controls);
    bindDrop(slot,async dt=>assign(s,key,await droppedAssets(dt)),({kind,count})=>((kind==='image'||kind==='file')&&(key==='refs'||count<=1)||key==='refs'&&(s.mode==='ref'||s.autoMode)&&(kind==='video'||kind==='mixed'))?title+tr('に配置'):'');box.append(slot);
  }
  aspectChoices();drawAdvanced();
}
function moveShot(id,to){
  const a=project.shots,from=a.findIndex(s=>s.id===id);if(from<0||to<0||to>=a.length)return;
  a.splice(to,0,a.splice(from,1)[0]);persist();drawEditor();
}
function cardPlacement(s,kind,count,right){
  if(kind==='audio')return s.mode!=='still'&&count===1?'sound':'';
  if(s.mode==='fl'){if(s.autoMode&&(kind==='video'||kind==='mixed'||count>1))return 'refs';if(kind!=='image'&&kind!=='file')return '';if(count===2)return 'pair';if(count>2)return '';
    return !s.first?'first':!s.last?'last':right?'last':'first';}
  if(kind==='image'||kind==='file'||s.mode==='ref'&&(kind==='video'||kind==='mixed'))return 'refs';
  return '';
}
const roleText={first:tr('開始画像'),last:tr('終了画像'),refs:tr('参照素材'),pair:tr('開始・終了画像'),sound:tr('外部音声')};
async function appendMedia(dt){
  const targetProject=project,ids=await droppedAssets(dt);if(project!==targetProject||!ids.length)return;
  if(ids.some(id=>!['image','video'].includes(assets.get(id)?.kind)))throw Error(tr('画像または動画をドロップしてください。'));
  const added=ids.map((id,index)=>{const s=newShot(project.shots.length+index+1,active(),assets.get(id).kind==='video'?'ref':'fl');
    if(assets.get(id).kind==='video'){s.refs=[id];}else s.first=id;return s;});
  project.shots.push(...added);project.active=added.at(-1).id;persist();drawEditor();timeline.startOf(project.active);previewShot();
}
function drawTimeline(){
  const s=active(),a=project.shots,idx=a.indexOf(s),box=$('timeline');box.replaceChildren();
  const takes=new Map(jobs.filter(j=>j.state==='done').map(j=>[j.id,j]));
  const duration=a.reduce((n,x)=>n+(x.mode==='still'?0:(takes.get(x.adopted)?.frames??x.frames)/24),0);
  $('total').textContent=shotCount(a.length)+' · '+tr('動画 ')+duration.toFixed(2)+tr(' 秒');$('summary').textContent=shotCount(a.length);$('position').textContent=(idx+1)+' / '+a.length;
  $('left').disabled=idx===0;$('right').disabled=idx===a.length-1;$('remove').disabled=a.length===1;
  for(const [i,x] of a.entries()){
    const b=button('',()=>{timeline.startOf(x.id);project.active=x.id;customSize=false;persist();drawEditor();previewShot();});b.className='shot';b.dataset.id=x.id;b.classList.toggle('active',s===x);b.draggable=true;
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
      const role=cardPlacement(x,kind,count,right);return role?roleText[role]+tr('に配置'):'';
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
function drawMode(s){
  const select=$('mode');
  select.options[0].textContent=s.autoMode?tr('自動（')+(s.mode==='ref'?'Ref2VA':'FL2VA')+(locale()==='ja'?'）':')'):tr('自動');
  select.value=s.autoMode?'auto':s.mode;
}
function drawEditor(){
  const s=active();
  $('name').value=runName(s);
  for(const k of ['prompt','steps','seed','budget','audio'])$(k).value=s[k];
  drawMode(s);
  $('spark').checked=s.spark!==false;drawWeights(s);
  $('audioLabel').hidden=$('durationLabel').hidden=s.mode==='still';fillSizes();fillDuration();drawSlots();drawTimeline();drawAssets();drawHistory();
}
const baseName=name=>String(name||'').split(/[\\/]/).pop().replace(/\.safetensors$/i,'');
const checkpointNames=new Map([
  ['minimax_h3_fl2va_pruned_int8_convrot','Comfy-Org FL2VA INT8 ConvRot'],
  ['minimax_h3_ref2va_pruned_int8_convrot','Comfy-Org Ref2VA INT8 ConvRot'],
  ['minimax_h3_image_pruned_int8_convrot','Comfy-Org H3 Image INT8 ConvRot'],
  ['prism_dmad_pdmd_int8','OliviaRossi PRISM DMAD＋PDMD INT8'],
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
    api('/api/check-weight',{path:value}).then(({bytes})=>{
      pickedSizes.set(value,bytes);
      if(active()===owner){drawWeights(owner);drawExternalWeights(owner);}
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
  const s=active(),external=[x2Schedule,dwdSchedule,longSchedule].includes(s.schedule);
  $('telaModelFields').hidden=external;$('externalModelFields').hidden=!external;
  const file=external?(presetValues(s).weights?.model??(s.schedule===dwdSchedule?dwdNativeModel:s.schedule===longSchedule?longModel:cfg.x2Weights.model)):s.model;
  const bytes=catalogs.get(s.engineConfig.modelRoot)?.sizes?.diffusion_models?.[file]??pickedSizes.get(file);
  $('modelBrief').textContent=file?weightLabel(file,bytes):tr('モデルを選択');
  $('modelBrief').title=file||'';
}
const dimensionsCache=new Map();
async function mediaSize(a){
  if(dimensionsCache.has(a.id))return dimensionsCache.get(a.id);
  const size=await new Promise((resolve,reject)=>{
    const image=a.kind==='image',node=el(image?'img':'video');
    node[image?'onload':'onloadedmetadata']=()=>resolve(image?[node.naturalWidth,node.naturalHeight]:[node.videoWidth,node.videoHeight]);
    node.onerror=()=>reject(Error(tr('素材の幅と高さを読み取れません。')));node.preload='metadata';node.src='/media/'+a.id;
  });
  if(!size.every(n=>n>0))throw Error(tr('素材の寸法が不明です。'));
  dimensionsCache.set(a.id,size);return size;
}
function assigned(s){return (s.mode==='fl'?[s.first,s.last]:s.refs).filter(id=>assets.has(id)&&(s.mode!=='still'||assets.get(id).kind==='image'));}
function aspectChoices(){
  const select=$('aspectSource'),previous=select.value,s=active();
  const choices=[...new Set([...assigned(s),s.ratioAsset,s.aspect?.id,assetId].filter(id=>assets.has(id)&&assets.get(id).kind!=='audio'))];
  select.replaceChildren();for(const id of choices)opt(select,id,assets.get(id).name);
  if(s.followRatio&&choices.includes(ratioAsset(s)))select.value=ratioAsset(s);else if(assigned(s).includes(previous)||!assigned(s).length&&choices.includes(previous))select.value=previous;
  if(!choices.length)opt(select,'',tr('画像・動画を選択'));
  $('applyAspect').disabled=!choices.length;
  $('megapixels').value=s.megapixels??Number((s.width*s.height/1e6).toFixed(4));
  $('ratioPreset').value=s.followRatio?'asset':s.ratioPreset||'current';
  const valid=[s.width,s.height].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=16384);
  const frame=valid?outputCanvas(s.width,s.height,videoGrid(s),s.mode!=='still'):null;
  $('sizeBrief').textContent=frame?frame.width+' × '+frame.height:'—';
  const sizeNote=$('x2Size'),x2=s.schedule===x2Schedule;
  sizeNote.hidden=!frame||(!x2&&frame.renderWidth===frame.width&&frame.renderHeight===frame.height);
  if(!sizeNote.hidden){
    const g=s.mode==='still'?null:videoGeometry(s,frame);
    sizeNote.textContent=tr('内部生成 ')+(g?.width??frame.renderWidth)+' × '+(g?.height??frame.renderHeight)+(x2?tr('（X2で2倍）'):'');
    sizeNote.title=g?tr('映像ラテント（幅 × 高さ × 時間）')+' '+g.latent.join(' × '):'';
  }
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
  if(s===active()){customSize=true;fillSizes();aspectChoices();}persist();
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
function drawProgress(){
  const j=jobs.find(j=>j.state==='running'),waiting=jobs.filter(j=>j.state==='waiting').length;
  const bar=$('phaseBar');$('queued').textContent=tr('待機 ')+itemCount(waiting);
  if(!j){const last=jobs.find(x=>x.ended&&x.projectId===project.projectId);bar.max=last?.live?.total||1;bar.value=last?.live?.current??(last?.state==='done'?1:0);bar.title=last?.live?tr('Telaの実ステップ'):'';$('phaseName').textContent=waiting?tr('生成待ち'):last?runName(last)+'　'+states()[last.state]+(last.live?'　'+last.live.current+' / '+last.live.total:''):tr('待機中');$('elapsed').textContent=tr('経過 ')+(last?.started?clockText(last.ended-last.started):'—');return;}
  const stage=j.observed;
  $('phaseName').textContent=runName(j)+'　'+(j.mode==='sequence'?tr('動画を連結中'):tr(j.live?.label)||(stage?.phase>1?tr(stage.label):tr(j.backendStage))||tr(stage?.label)||tr('モデル読込'));
  if(j.live){bar.max=j.live.total;bar.value=j.live.current;bar.title=tr('Telaの実ステップ');$('phaseName').textContent+='　'+j.live.current+' / '+j.live.total;}
  else if(stage?.phase>1){bar.max=stage.phases;bar.value=stage.phase-1;bar.title=tr('完了した工程数（全')+stage.phases+tr('工程）');}
  else{bar.removeAttribute('value');bar.title=tr('処理中');}
  $('elapsed').textContent=tr('経過 ')+clockText(Date.now()-(j.started||j.created));
}
function line(box,label,value){const row=el('div','dataLine');row.append(el('strong','',label),el('span','',value??tr('記録なし')));box.append(row);}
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
  if(j.mode!=='sequence'){
    line(box,tr('保存先'),d.exported||cfg.paths.outputs+' / '+j.id);if(d.exportError)line(box,tr('追加保存エラー'),message(d.exportError));box.append(button(tr('保存先を開く'),guarded(()=>api('/jobs/'+j.id+'/folder',{}))));line(box,tr('生成方式'),d.backend==='comfy'?(d.continuation|| (d.shot.schedule===dwdSchedule?'pi-H3 DWD 1.5':'piFlow X2-Stream')):d.backend==='serve'?tr('モデルを常駐（tela serve）'):tr('ショットごとに起動'));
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
    if(!dwd&&!x2&&!long){for(const l of s.extraLoras||[])line(box,tr('追加LoRA'),l.file+' × '+l.strength+' ('+tr(l.method)+')');line(box,tr('指定LoRA'),s.lora?s.lora+' × '+(s.strength??1)+' ('+(s.method||'branch')+')':tr('なし'));}
    if(x2||long)line(box,tr('pi-H3アダプター'),d.lora+' × '+(presetValues(s).weights?.adapterStrength??1));
    for(const [key,label] of Object.entries({...componentLabels(),tokenizer:tr('トークナイザー')})){
      const choice=s.engineConfig?.components?.[key];
      if(key!=='dwd-adapter'||dwd||choice)componentLine(box,label,d.componentHistory?.[key],choice,!!s.engineConfig);
    }
    if(dwd&&d.componentHistory?.['dwd-adapter']?.status==='decoded')line(box,tr('動画デコード'),'DWD 1.5');
    if(j.live)line(box,tr('実ステップ'),j.live.current+' / '+j.live.total);
    line(box,tr('ロード確認 · モデル'),d.observed?.model);line(box,tr('ロード確認 · LoRA'),d.observed?.lora||(j.live?tr('実ステップ表示ではCLIの個別ロードログが省略されます。'):tr('記録なし')));
    line(box,tr('デコードVAE'),d.observed?.vae);line(box,tr('GPU・演算精度'),d.observed?.gpu);
    if(d.attention){
      const a=d.attention;
      const reason={size:tr('（生成サイズに応じて自動切替）'),steps:tr('（1ステップのため自動切替）'),fallback:tr('（TelaがDenseに切替）')};
      let used=tr('未確認');
      if(a.actual==='spark')used='Spark'+(a.sparse?' · '+a.sparse:'')+(a.sparkSteps===undefined?tr('（初期ステップはDense）'):'');
      else if(a.actual==='dense')used='Dense'+(a.dense?' · '+a.dense:'')+(reason[a.fallbackReason??a.evidence]??'');
      else if(a.evidence==='fallback')used=tr('Denseへの切替あり（Sparkの併用は未確認）');
      line(box,tr('実行時のAttention'),used);
      if(a.sparkSteps!==undefined)line(box,tr('Attentionの実行ステップ'),'Dense '+a.denseSteps+' / Spark '+a.sparkSteps);
      line(box,tr('指定したAttention'),(a.sparkRequested?tr('Spark自動'):tr('Denseを指定'))+' · '+(a.precision==='fp4'?'FP4':tr('精度は自動')));
    }
    const sampler=d.args?.indexOf('--sampler');
    if(sampler>=0)line(box,tr('サンプラー'),d.args[sampler+1]);
    if(dwd||x2||presets[s.schedule]?.mode||s.schedule==='beta57'){
      const p=presetValues(s);line(box,tr('スケジュール'),tr(p.label)+' · Shift '+p.videoShift+'／'+p.audioShift);
      if(x2)line(box,tr('pi-Flow設定'),'raw t '+p.minRawT+'–'+p.maxRawT+tr(' · 最終ステップ倍率 ')+p.lastStepScale);
    }
    if(d.requestedSize&&(d.requestedSize.width!==s.width||d.requestedSize.height!==s.height))line(box,tr('指定寸法'),d.requestedSize.width+' × '+d.requestedSize.height);
    for(const f of d.referenceFrames??[])line(box,tr('参照画像の内部寸法'),f.width+' × '+f.height);
    if(x2&&d.geometry)line(box,tr('生成解像度'),d.geometry.width+' × '+d.geometry.height);
    if(d.sourceFrame){
      const {renderWidth,renderHeight}=d.sourceFrame;
      if(s.aspect?.id)line(box,tr('参照した素材寸法'),s.aspect.width+' × '+s.aspect.height);
      if(renderWidth!==s.width||renderHeight!==s.height)line(box,tr('生成時の寸法'),renderWidth+' × '+renderHeight+tr('（端の余白を出力時に除去）'));
    }
    line(box,tr('出力'),s.width+'×'+s.height+' · '+(j.mode==='still'?tr('静止画'):s.frames+' f'));
    }
    if(d.geometry)line(box,tr('映像ラテント（幅 × 高さ × 時間）'),d.geometry.latent.join(' × '));
    if(j.mode!=='still'&&Number.isFinite(s.requestedSeconds))line(box,tr('目標秒数'),s.requestedSeconds+tr(' 秒'));
    line(box,tr('ステップ / シード'),s.steps+' / '+(d.seed??(s.seed===-1?tr('ランダム（実行値は未記録）'):s.seed)));
    line(box,tr('プロンプト'),s.prompt);
  }else line(box,tr('使用したテイク'),(d.sourceIds||[]).join('\n'));
  if(d.started)line(box,tr('実行経過'),clockText((d.ended||Date.now())-d.started));
  if(d.observed?.renderMs)line(box,tr('Tela処理時間'),(d.observed.renderMs/1000).toFixed(1)+tr(' 秒'));
  if(d.args?.length){const details=el('details');details.append(el('summary','',tr('実行引数')),el('pre','',JSON.stringify(d.request?{args:d.args,request:d.request}:d.args,null,2)));box.append(details);}
  if(j.mode!=='sequence'&&belongs(j,active())){
    box.append(button(tr('この設定を復元'),()=>{const target=active();const {id,projectId,adopted,modeChoices,...fields}=migrateX2Shot(s);
      if(target.mode!==s.mode)delete target.adopted;
      for(const key of ['requestedSeconds','extraLoras','method','mask','sound','refTokens','refMegapixels','ratioAsset','shelfRatio','ratioPreset','megapixels','negative','schedule','presetSettings','x2Attention','cfg','crf','engineConfig','customTitle','copyCount'])delete target[key];Object.assign(target,{strength:1,autoImageSize:false,followRatio:false,aspect:null},fields);target.engineConfig=libraryFor(target,true);if(d.seed!==undefined)target.seed=d.seed;
      persist();customSize=false;drawEditor();$('takeDialog').close();notice(tr('ショットの生成設定を復元しました。'));}));
  }
  $('takeDialog').showModal();
}
const historyComparison=createHistoryComparison($('historyDialog'),drawHistory,
  (pair,signal)=>api('/api/compare-videos',pair,signal),()=>timeline.pause());
function drawHistory(){
  if(!$('historyDialog').open)return;
  historyComparison.beforeDraw(jobs);
  const s=active(),items=$('scope').value==='all'?jobs:jobs.filter(j=>belongs(j,s));
  const box=$('jobs');box.replaceChildren();$('jobCount').textContent=itemCount(items.length);
  if(!items.length)box.append(el('p','empty',tr('生成結果はここに自動保存されます。')));
  for(const j of items){
    const card=el('article','resultCard'),picture=button('',guarded(async()=>{logId=j.id;
      if(j.state==='done'){timeline.pause();preview('job',j.id);$('historyDialog').close();}else{$('logs').open=true;await loadLog();}}),runName(j)+tr('をプレビュー'));
    if(j.state==='done'){const img=el('img');img.alt=runName(j);img.loading='lazy';img.src='/jobs/'+j.id+'/thumbnail';picture.append(img);}else picture.textContent=states()[j.state];
    card.append(picture,el('strong','',runName(j)),el('small','',new Date(j.created).toLocaleString(locale())+' · '+(j.state==='done'?tr('保存済み'):states()[j.state])));
    const controls=el('div','takeControls');
    if(j.state==='done'){
      if(belongs(j,s)&&j.mode===s.mode){const used=s.adopted===j.id;
        controls.append(button(used?tr('使用を解除'):tr('ショットで使用'),()=>{if(used)delete s.adopted;else s.adopted=j.id;persist();drawEditor();previewShot();}));if(used)card.classList.add('used');}
      const a=el('a','',tr('ダウンロード'));a.href='/jobs/'+j.id+'/result';a.download=runName(j)+(j.mode==='still'?'.png':'.mp4');controls.append(a);
    }else if(['running','waiting'].includes(j.state))controls.append(button(tr('中止'),guarded(async()=>{await api('/jobs/'+j.id+'/cancel',{});await refresh();})));
    controls.append(button(tr('詳細'),guarded(()=>takeDetails(j))));card.append(controls);historyComparison.add(j,card);box.append(card);
  }
  historyComparison.sync();
}
function uses(s,id){return [s.first,s.last,s.sound,s.mask,...s.refs].includes(id);}
function clearAsset(id){
  for(const s of project.shots){
    if(s.sound===id)s.sound='';if(s.mask===id)s.mask='';if(s.first===id)s.first='';if(s.last===id)s.last='';s.refs=s.refs.filter(x=>x!==id);resolveAutoMode(s);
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
  if(!$('mediaDialog').open)$('mediaDialog').showModal();
}
const componentLabels=()=>({'text-encoder':tr('テキストエンコーダー'),'video-vae':tr('動画VAE（エンコード）'),'video-vae-decode':tr('動画VAE（デコード）'),'image-vae':tr('画像VAE'),'audio-vae':tr('音声VAE'),'dwd-adapter':tr('DWDアダプター')});
const catalogs=new Map(),pendingScans=new Map();
const emptyCatalog={diffusion_models:[],loras:[],text_encoders:[],vae:[],adapters:[]};
function scanLibrary(root){
  if(!pendingScans.has(root)){
    const request=api('/api/scan',{folder:root}).then(groups=>{catalogs.set(root,groups);return groups;}).finally(()=>pendingScans.delete(root));
    pendingScans.set(root,request);
  }
  return pendingScans.get(root);
}
function applyLibraryPreset(s,id,root=s.engineConfig.modelRoot){
  const preset=presets[id];
  const selected=s.model;
  applyPreset(s,id);
  if(!preset.mode)return true;
  const groups=catalogs.get(root)||emptyCatalog;
  const variants=cfg.nativeBlackwell===true?[preset.model,preset.int4Model]:[preset.int4Model,...(cfg.nativeBlackwell===null?[preset.model]:[])];
  const candidates=variants.map(name=>groups.diffusion_models.find(file=>baseName(file)===baseName(name))).filter(Boolean);
  s.model=candidates.includes(selected)?selected:candidates[0]||'';
  const lora=groups.loras.find(file=>matchesPresetLora(file,preset));
  if(s.model&&lora){s.lora=lora;return true;}
  Object.assign(s,{lora:'',schedule:'engine',steps:25,presetSettings:{}});
  return false;
}
function loraRows(s){
  return [...(s.lora?[{file:s.lora,strength:s.strength??1,method:s.method||'branch'}]:[]),...(s.extraLoras||[])];
}
function writeLoraRows(s,rows){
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
      const previous=lora.file;
      if(index===0&&matchesPresetLora(previous,presets[s.schedule])&&select.value!==previous){
        s.schedule='engine';s.presetSettings={};
      }
      lora.file=select.value;writeLoraRows(s,rows);s.autoMode=false;persist();drawEditor();
    };
    strength.onchange=()=>{
      if(!Number.isFinite(strength.valueAsNumber)){strength.value=lora.strength??1;return;}
      lora.strength=strength.valueAsNumber;writeLoraRows(s,rows);persist();
    };
    method.onchange=()=>{lora.method=method.value;writeLoraRows(s,rows);persist();};
    const remove=button(tr('外す'),()=>{
      if(index===0&&matchesPresetLora(lora.file,presets[s.schedule])){s.schedule='engine';s.presetSettings={};}
      rows.splice(index,1);writeLoraRows(s,rows);s.autoMode=false;persist();drawEditor();$('addLora').focus();
    },tr('LoRAを外す'));
    path.append(select,fileButton(select));fileField.append(path);controls.append(strengthField,methodField,remove);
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
  const labels={...componentLabels(),tokenizer:tr('トークナイザー')};
  for(const [key,label] of Object.entries(labels)){
    const component=d.componentHistory?.[key];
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
  if(!$('modelPanel').open)return;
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
function drawWeights(s){
  const root=s.engineConfig.modelRoot,groups=catalogs.get(root)||emptyCatalog;
  $('libRoot').value=root;
  $('tokenizerPath').value=s.engineConfig.components?.tokenizer||'';
  if(!catalogs.has(root))scanLibrary(root).then(()=>{
    if(active().engineConfig.modelRoot===root){drawWeights(active());drawAdvanced();}
  }).catch(e=>{if(active().engineConfig.modelRoot===root)notice(e.message,true);});
  modelOptions($('model'),groups.diffusion_models,s.model,undefined,groups.sizes?.diffusion_models);
  drawLoras(s);
  for(const key of Object.keys(componentLabels())){
    const group=key==='text-encoder'?'text_encoders':key==='dwd-adapter'?'adapters':'vae';
    modelOptions($('comp-'+key),groups[group]||[],s.engineConfig.components?.[key],key==='dwd-adapter'?tr('指定なし'):tr('自動（生成時に確定）'),groups.sizes?.[group]);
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
  $('language').value=p.language||'auto';$('backend').value=p.backend||'cli';$('idleMinutes').value=p.idleMinutes??0;$('residentPanel').open=$('backend').value==='serve';$('exportDir').value=p.exportDir||'';$('autoDraft').checked=p.autosave!==false;$('progressMode').value=p.progress||'steps';
}
function collectLibrarySettings(p){
  const minutes=$('idleMinutes').valueAsNumber;if(!Number.isSafeInteger(minutes)||minutes<0)throw Error(tr('待機時間は0以上の整数で指定してください。'));p.idleMinutes=minutes;p.backend=$('backend').value;p.exportDir=$('exportDir').value.trim();p.autosave=$('autoDraft').checked;p.progress=$('progressMode').value;p.language=$('language').value;
}
function drawPresetEditor(s){
  const box=$('presetParameters'),choice=$('presetChoice');
  const choices=Object.entries(presets).filter(([id])=>s.mode!=='still'&&
    (presets[id].mode||s.mode==='fl'&&(id===longSchedule||id===dwdSchedule||id===x2Schedule&&cfg.x2Stream)));
  const selected=choice.value;
  choice.replaceChildren();opt(choice,'',tr('プリセットを選択'));
  const standard=el('optgroup');standard.label=tr('Tela標準');
  for(const [id,preset] of choices){
    if(preset.mode)standard.append(new Option(tr(preset.label),id));
    else opt(choice,id,tr(preset.label));
  }
  if(standard.children.length)choice.insertBefore(standard,choice.children[1]||null);
  choice.value=choices.some(([id])=>id===selected)?selected:choices.some(([id])=>id===s.schedule)?s.schedule:'';
  $('applyPreset').disabled=!choice.value;
  const p=presetValues(s),co=s.schedule===x2Schedule,dwd=s.schedule===dwdSchedule,long=s.schedule===longSchedule;
  box.hidden=!presets[s.schedule];if(box.hidden){drawExternalWeights(s);return;}
  const row=$('presetParametersBody');row.replaceChildren();
  function field(label,key,value,write,options){
    const wrap=el('label','',label);
    const input=el(options?'select':'input');
    input.id='preset-'+key;
    if(options){for(const [v,name] of options)opt(input,v,tr(name));input.value=value;}
    else{input.type='number';input.step='any';input.value=value;}
    input.onchange=()=>{write(options?input.value:input.valueAsNumber);persist();};
    wrap.append(input);row.append(wrap);
  }
  const set=(key,value)=>{(s.presetSettings??={})[key]=value;};
  if(!dwd&&!long)field(tr('サンプラー'),'sampler',p.sampler,v=>set('sampler',v),co&&cfg.nativeX2?[['euler','Euler']]:[['euler','Euler'],co?['heun','Heun']:['lcm','LCM']]);
  for(const [key,label] of [['videoShift',tr('映像Shift')],['audioShift',tr('音声Shift')],...(co?[['minRawT',tr('開始 raw t')],['maxRawT',tr('最大 raw t')],['lastStepScale',tr('最終ステップ倍率')]]:[])]){
    field(label,key,p[key],v=>set(key,v));
  }
  drawExternalWeights(s);
}
function drawExternalWeights(s){
  const dwd=s.schedule===dwdSchedule,long=s.schedule===longSchedule, row=$('externalModelFields');
  row.replaceChildren();
  if(!dwd&&!long&&s.schedule!==x2Schedule)return;
  const groups=catalogs.get(s.engineConfig.modelRoot)||emptyCatalog,p=presetValues(s);
  const current=p.weights??{}, initial=cfg.x2Weights, components=s.engineConfig.components??{};
  const usesTela=dwd||cfg.nativeX2;
  const choices=[
    ['model',tr('使用モデル'),groups.diffusion_models,dwd?dwdNativeModel:long?longModel:initial.model],
    ['adapter',tr('pi-H3アダプター'),[...groups.adapters,...groups.loras],dwd?components['dwd-adapter']||dwdAdapter:long?dwdAdapter:initial.adapter],
    ['textEncoder',tr('テキストエンコーダー'),groups.text_encoders,long?longTextEncoder:usesTela?components['text-encoder']:initial.textEncoder],
    ['encodeVae',tr('動画VAE（エンコード）'),groups.vae,long?longVideoVae:usesTela?components['video-vae']:initial.encodeVae],
    ...(!dwd?[['decodeVae',tr(long?'動画VAE（デコード）':'動画VAE（X2デコード）'),groups.vae,long?current.encodeVae||longVideoVae:initial.decodeVae]]:[]),
    ['audioVae',tr('音声VAE'),groups.vae,long?longAudioVae:usesTela?components['audio-vae']:initial.audioVae]
  ];
  const saveWeight=(key,value)=>{
    const weights=(s.presetSettings??={}).weights??={};
    if(value==='')delete weights[key];else weights[key]=value;
    persist();showModel();
  };
  for(const [key,label,options,defaultFile] of choices){
    const wrap=el('label','',label),path=el('span','weightFile'),select=el('select');
    const sizes=key==='model'?groups.sizes?.diffusion_models:key==='textEncoder'?groups.sizes?.text_encoders:
      key==='adapter'?{...groups.sizes?.loras,...groups.sizes?.adapters}:groups.sizes?.vae;
    select.id='preset-'+key;modelOptions(select,options,current[key],defaultFile?tr('既定 · ')+weightLabel(defaultFile,sizes?.[defaultFile]??pickedSizes.get(defaultFile)):tr('自動（生成時に確定）'),sizes);
    if(!current[key])select.title=defaultFile||'';
    select.onchange=()=>{saveWeight(key,select.value);select.title=select.value||defaultFile||'';};
    path.append(select,fileButton(select));wrap.append(path);row.append(wrap);
  }
  if(dwd)return;
  const strengthLabel=el('label','',tr('アダプター強度')),strength=el('input');
  strength.type='number';strength.step='any';strength.value=current.adapterStrength??1;
  strength.onchange=()=>{if(Number.isFinite(strength.valueAsNumber))saveWeight('adapterStrength',strength.valueAsNumber);};
  strengthLabel.append(strength);row.append(strengthLabel);

}
function drawAdvanced(){
  const s=active();$('negative').value=s.negative||'';$('cfgScale').value=s.cfg??1;$('crf').value=s.crf??16;
  let legacyOption=$('schedule').querySelector('[data-legacy]');
  if(s.schedule==='beta57'&&!legacyOption){
    legacyOption=new Option(tr('保存済みのスケジュール'),'beta57');legacyOption.dataset.legacy='';legacyOption.hidden=true;$('schedule').add(legacyOption);
  }
  if(s.schedule!=='beta57')legacyOption?.remove();
  else legacyOption.textContent=tr('保存済みのスケジュール');
  $('schedule').value=s.schedule??(s.steps===8&&/turbo_8step/i.test(s.lora)?'turbo8':s.steps===6&&/pika_h3_flex/i.test(s.lora)?'pika6':'engine');
  for(const option of $('schedule').options)if(option.value.startsWith('piflow'))option.disabled=s.mode!=='fl'||(option.value===x2Schedule&&!cfg.x2Stream);
  for(const id of [flPikaSchedule,refPikaSchedule])$('schedule').querySelector('[value="'+id+'"]').disabled=s.mode!==presets[id].mode;
  const x2=s.schedule===x2Schedule;
  const long=s.schedule===longSchedule,dwd=s.schedule===dwdSchedule;
  const backend=$('longBackend'),reason=$('longBackendReason');
  backend.closest('label').hidden=!long&&!dwd;
  backend.disabled=dwd&&!cfg.dwdWindowed;
  backend.querySelector('[value=continuum]').disabled=dwd;
  backend.value=dwd?dwdBackendFor(s,cfg.dwdWindowed):longBackendFor(s);
  const needsComfy=long&&backend.value==='continuum'&&!cfg.continuumConfigured;
  reason.hidden=!dwd&&!needsComfy;
  reason.textContent=dwd?tr(cfg.dwdWindowed?dwdContinuumHint:dwdRuntimeHint):needsComfy?tr('Continuum V3.9にはComfyUIの設定が必要です。READMEの導入手順をご確認ください。'):'';
  const usesComfy=x2&&!cfg.nativeX2||long&&backend.value==='continuum';
  $('x2AttentionField').hidden=!x2;$('telaSparkField').hidden=x2||usesComfy;$('nativeAttentionField').hidden=usesComfy;
  $('nativeAttention').value=s.attentionPrecision||'auto';
  $('steps').readOnly=false;
  $('cfgScale').closest('label').hidden=usesComfy;
  $('negative').closest('label').hidden=usesComfy;
  $('budget').closest('label').hidden=usesComfy;
  $('crfLabel').textContent=tr(usesComfy?'余白除去時のCRF':'動画品質（CRF）');
  $('crf').title=tr(usesComfy?'Studioが余白を除去してMP4を再エンコードする場合に適用します。':'数値が小さいほど、MP4の圧縮劣化が少なくファイルが大きくなります。');
  drawPresetEditor(s);
  $('x2Attention').value=x2AttentionFor(s);
  $('soundField').hidden=s.mode==='still'||s.audio!=='external';$('refControls').hidden=s.mode!=='ref';
  for(const [id,allowed] of [['sound',['audio']],['mask',['image','video']]]){
    const select=$(id);select.replaceChildren();opt(select,'',id==='mask'?tr('なし'):tr('音声素材を選択'));
    for(const a of assets.values())if(allowed.includes(a.kind)&&!project.hiddenMedia.includes(a.id))opt(select,a.id,a.name);
    select.value=s[id]||'';
  }
  $('refSizes').hidden=!s.refs?.length;$('refControls').hidden=s.mode==='fl';$('refTokens').closest('.two').hidden=s.mode!=='ref';$('refTokens').value=s.refTokens||'full';$('refSizes').replaceChildren();
  if(s.mode==='ref'||s.mode==='still')for(const id of s.refs){const a=assets.get(id);if(a?.kind!=='image')continue;
    const label=el('label','',tr('参照画像の解像度（MP） · ')+a.name),input=el('input');input.type='number';input.min='.01';input.step='.01';input.placeholder=tr('自動');input.value=s.refMegapixels?.[id]??'';
    input.onchange=()=>{s.refMegapixels??={};if(input.value)s.refMegapixels[id]=input.valueAsNumber;else delete s.refMegapixels[id];persist();};label.append(input);$('refSizes').append(label);
  }

}
function seekTimeline(s,seconds,play){
  const changed=project.active!==s.id;if(changed){project.active=s.id;customSize=false;drawEditor();}
  const take=selectedTake(s);const id=take?.id||assigned(s)[0],kind=take?'job':'asset';
  if(view?.id!==id||view?.kind!==kind)preview(kind,id);
  const v=$('viewer').querySelector('video');if(!v)return;
  const sync=()=>{if(view?.id!==id)return;const t=Math.max(0,Math.min(seconds,v.duration||seconds));if(Math.abs(v.currentTime-t)>(play?.18:.005))v.currentTime=t;if(play&&v.paused)v.play().catch(()=>{});if(!play)v.pause();};
  if(v.readyState)sync();else v.onloadedmetadata=sync;
}
function wireEditor(){
  const newHint=({kind})=>['image','video','file'].includes(kind)?tr('ショットを追加'):'';
  for(const id of ['addShot','appendDrop','timeline'])bindDrop($(id),appendMedia,newHint);
  $('appendDrop').onclick=()=>$('addShot').click();
  timeline=createTimeline({getShots:()=>project.shots,takeFor:selectedTake,seekTo:seekTimeline,audioName:s=>s.audio==='external'?assets.get(s.sound)?.name:'',wireAudio:(node,s)=>bindDrop(node,async dt=>assign(s,'sound',await droppedAssets(dt)),({kind,count})=>['audio','file'].includes(kind)&&count<=1?tr('このショットの外部音声に配置'):'')});timeline.bind(drawTimeline);edits.reset(project);
  function loadDraft(raw){timeline.home();project=readProject(raw);edits.reset(project);assetId=null;customSize=false;persist();drawEditor();previewShot();}
  projectFiles({get:()=>project,load:loadDraft,fresh,notice,guard:guarded});
  for(const [key,label] of Object.entries(componentLabels())){
    const row=el('label','',label),select=el('select');row.dataset.componentLabel=key;select.id='comp-'+key;
    select.onchange=()=>{const config=active().engineConfig;config.components??={};if(select.value)config.components[key]=select.value;else delete config.components[key];persist();};
    const field=el('span','weightFile');field.append(select,fileButton(select));row.append(field);$('components').append(row);
  }
  $('tokenizerPath').onchange=()=>{const config=active().engineConfig;config.components??={};const folder=$('tokenizerPath').value.trim();if(folder)config.components.tokenizer=folder;else delete config.components.tokenizer;persist();};
  $('pickTokenizer').onclick=guarded(async()=>{const shot=active();const r=await api('/api/pick',{kind:'folder',start:$('tokenizerPath').value||shot.engineConfig.modelRoot});
    if(r.path&&active()===shot){$('tokenizerPath').value=r.path;$('tokenizerPath').dispatchEvent(new Event('change'));}});
  $('changeRoot').onclick=()=>{$('folderPath').value=active().engineConfig.modelRoot;$('folderDialog').showModal();};
  $('browseRoot').onclick=guarded(async()=>{const r=await api('/api/pick',{kind:'folder',start:$('folderPath').value});if(r.path)$('folderPath').value=r.path;});
  function fillMissingModel(shot){if(!shot.model&&shot.schedule==='engine'&&shot.mode!=='still')applyLibraryPreset(shot,shot.mode==='fl'?flPikaSchedule:refPikaSchedule);}
  $('applyRoot').onclick=guarded(async()=>{const shot=active(),root=$('folderPath').value.trim();await scanLibrary(root);if(active()!==shot||!$('folderDialog').open)return;shot.engineConfig.modelRoot=root;fillMissingModel(shot);persist();drawEditor();$('folderDialog').close();});
  $('rescan').onclick=guarded(async()=>{const shot=active();await scanLibrary(shot.engineConfig.modelRoot);if(active()===shot){fillMissingModel(shot);persist();drawWeights(shot);drawAdvanced();notice(tr('モデル一覧を更新しました。'));}});
  $('browseModel').onclick=()=>fileAction($('model'),'@file');
  $('modelPanel').ontoggle=()=>{if($('modelPanel').open)refreshRecordedWeights(active());};
  document.addEventListener('click',e=>{if(!e.target.closest('#fileMenu summary'))$('fileMenu').open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('fileMenu').open=false;});
  $('historyOpen').onclick=()=>{$('historyDialog').showModal();drawHistory();};
  $('showOutput').onclick=guarded(()=>api('/api/open-output',{}));
  $('browseExport').onclick=guarded(async()=>{const r=await api('/api/pick',{kind:'folder',start:$('exportDir').value||cfg.paths.outputs});if(r.path)$('exportDir').value=r.path;});
  let picker=null;
  document.addEventListener('change',async e=>{const select=e.target;if(select.tagName!=='SELECT')return;
    if(!['@file','@browse'].includes(select.value)){select.dataset.previous=select.value;if(select.classList.contains('weightSelect'))select.title=select.value;return;}const native=select.value==='@file';e.stopImmediatePropagation();
    const owner=active();select.value=select.dataset.previous||'';picker=select;$('weightDialogTitle').textContent=select.dataset.weightKind==='lora'?tr('LoRAファイルを開く'):tr('モデルファイルを開く');$('manualPath').value='';$('pathError').textContent='';if(native){try{const r=await api('/api/pick',{kind:'model',start:/^(?:[a-z]:|[\\/])/i.test(select.value)?select.value:owner.engineConfig.modelRoot});if(r.path&&owner===active()&&select.isConnected){pickedSizes.set(r.path,r.bytes);if(![...select.options].some(o=>o.value===r.path))opt(select,r.path,weightLabel(r.path,r.bytes));select.value=r.path;select.dispatchEvent(new Event('change',{bubbles:true}));}return;}catch(e){$('pathError').textContent=message(e.message);}}$('pathDialog').showModal();
  },true);
  $('browseFile').onclick=guarded(async()=>{try{const r=await api('/api/pick',{kind:'model',start:$('manualPath').value||active().engineConfig.modelRoot});if(r.path)$('manualPath').value=r.path;}catch(e){$('pathError').textContent=message(e.message);}});
  $('usePath').onclick=guarded(async()=>{
    const select=picker,owner=active(),value=$('manualPath').value.trim();
    try{const info=await api('/api/check-weight',{path:value});pickedSizes.set(value,info.bytes);}catch(e){$('pathError').textContent=message(e.message);return;}
    if(!select?.isConnected||select!==picker||active()!==owner||!$('pathDialog').open)return;
    if(![...select.options].some(o=>o.value===value))opt(select,value,weightLabel(value,pickedSizes.get(value)));
    select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));$('pathDialog').close();
  });
  function travel(forward){const next=edits.travel(forward);if(!next)return;timeline.pause();project=next;customSize=false;persist();drawEditor();previewShot();}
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
  $('presetChoice').onchange=()=>{$('applyPreset').disabled=!$('presetChoice').value;};
  $('applyPreset').onclick=guarded(async()=>{
    const s=active(),id=$('presetChoice').value;if(!presets[id])return;
    const mode=presets[id].mode;
    if(mode&&mode!==s.mode){
      if(mode==='ref'&&!s.refs.length&&s.first)s.refs=[s.first];
      if(mode==='fl'&&!s.first)s.first=s.refs.find(id=>assets.get(id)?.kind==='image')||'';
      changeMode(s,mode,true);
    }
    const root=s.engineConfig.modelRoot;
    if(!catalogs.has(root))await scanLibrary(root);
    if(active()!==s||s.engineConfig.modelRoot!==root)return;
    s.autoMode=false;const available=applyLibraryPreset(s,id);persist();drawEditor();previewShot();
    if(s.followRatio&&ratioAsset(s))await followAspect(s);
    notice(available?tr('プリセットを適用しました。ショットごとに設定を変更できます。'):tr('プリセットのファイルがありません。モデルとLoRAは個別に選べます。'));
  });
  $('longBackend').onchange=()=>{
    const s=active();if(s.schedule!==longSchedule&&!(s.schedule===dwdSchedule&&cfg.dwdWindowed))return;
    (s.presetSettings??={}).longBackend=$('longBackend').value;
    persist();drawAdvanced();
  };
  for(const [id,key] of [['sound','sound'],['mask','mask'],['refTokens','refTokens'],['negative','negative'],['cfgScale','cfg'],['crf','crf'],['schedule','schedule'],['x2Attention','x2Attention'],['nativeAttention','attentionPrecision']]){
    $(id).onchange=()=>{const s=active(),previousSchedule=s.schedule;s[key]=['cfg','crf'].includes(key)?$(id).valueAsNumber:$(id).value;
      if(key==='schedule'){
        s.autoMode=false;drawMode(s);
        if(s.schedule!==previousSchedule&&presets[s.schedule])s.presetSettings={};
        const steps=presets[s.schedule]?.steps??{turbo8:8,pika6:6,piflow2:2,piflow4:4}[s.schedule];
        if(presets[s.schedule]?.mode)s.cfg=1;
        if((s.schedule===dwdSchedule||s.schedule===longSchedule)&&s.schedule!==previousSchedule){$('spark').checked=s.spark=false;$('cfgScale').value=s.cfg=1;}
        if(steps){s.steps=steps;$('steps').value=steps;}
        fillSizes();aspectChoices();showModel();
      }
      if(key==='sound')drawTimeline();if(key==='refTokens'&&s.refTokens==='full')s.mask='';if(key==='mask'&&s.mask&&(!s.refTokens||s.refTokens==='full'))s.refTokens='pcrg';persist();drawAdvanced();};
  }
  const resize=guarded(async()=>{const s=active(),mp=$('megapixels').valueAsNumber,ratio=$('ratioPreset').value;
    if(!Number.isFinite(mp)||mp<=0)throw Error(tr('画素数は正の値を入力してください。'));
    s.autoImageSize=false;s.megapixels=mp;s.ratioPreset=ratio;s.followRatio=ratio==='asset';
    if(s.followRatio){s.ratioAsset=$('aspectSource').value;s.shelfRatio=!assigned(s).includes(s.ratioAsset);await followAspect(s);}
    else{const [w,h]=ratio==='current'?(s.aspect?[s.aspect.width,s.aspect.height]:[s.width,s.height]):ratio.split(':').map(Number);[s.width,s.height]=dimensions(w,h,mp,s.schedule===x2Schedule?x2Grid:32);if(ratio!=='current')delete s.aspect;}
    customSize=true;fillSizes();aspectChoices();persist();});
  $('megapixels').onchange=$('ratioPreset').onchange=resize;
  $('aspectSource').onchange=()=>{if(active().followRatio)resize();};
  bindDrop($('soundField'),async dt=>{const shot=active();assign(shot,'sound',await droppedAssets(dt));},({kind,count})=>['file','audio'].includes(kind)&&count<=1?tr('外部音声に配置'):'');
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
function wireStudio(){
  $('scope').onchange=drawHistory;$('manageAssets').onclick=()=>openMedia();
  for(const close of document.querySelectorAll('dialog .close'))close.onclick=()=>close.closest('dialog').close();
  for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',()=>dialog.querySelector('.dialogError')?.remove());
  $('applyAspect').onclick=guarded(async()=>{const s=active();s.autoImageSize=false;
    s.ratioPreset='asset';s.followRatio=true;s.ratioAsset=$('aspectSource').value;s.shelfRatio=!assigned(s).includes(s.ratioAsset);
    await followAspect(s,true);});
  let editing,languageSave=Promise.resolve();
  $('prefBudget').innerHTML=$('budget').innerHTML;
  function drawPaths(){
    $('paths').textContent=tr('ショットのモデルフォルダー　')+active().engineConfig.modelRoot+tr('\n出力　')+cfg.paths.outputs+tr('\n素材　')+cfg.paths.media;
  }
  function updateLanguage(choice){
    const previous=locale();
    applyLocale(choice,cfg.systemLocale);
    if(previous!==locale())notice('');
    for(const row of document.querySelectorAll('[data-component-label]'))row.firstChild.textContent=componentLabels()[row.dataset.componentLabel];
    for(const id of ['budget','prefBudget'])$(id).querySelector('[value="auto"]').textContent=tr('自動');
    drawPaths();drawEditor();
    if(view)preview(view.kind,view.id);else previewShot();
    refreshResident();
  }
  $('settingsOpen').onclick=()=>{
    editing={};showLibrarySettings(cfg.preferences);$('prefBudget').value=cfg.preferences.budget;
    drawPaths();$('settingsDialog').showModal();refreshResident();
  };
  $('language').onchange=()=>{
    const choice=$('language').value;
    updateLanguage(choice);
    languageSave=languageSave.then(async()=>{
      cfg.preferences=await api('/api/settings',{...cfg.preferences,language:choice});
    }).catch(error=>{
      if($('language').value===choice){$('language').value=cfg.preferences.language??'auto';updateLanguage($('language').value);}
      notice(error.message,true);
    });
  };
  $('savePrefs').onclick=guarded(async()=>{
    await languageSave;
    editing.budget=$('prefBudget').value;collectLibrarySettings(editing);
    cfg.preferences=await api('/api/settings',editing);
    updateLanguage(cfg.preferences.language);$('settingsDialog').close();
    if(!cfg.preferences.autosave)localStorage.removeItem(storage);else persist();
    notice(tr('設定を保存しました。'));
  });
  $('doctor').onclick=guarded(async()=>{$('diagnosis').textContent=tr('診断中…');try{const d=await api('/api/doctor?folder='+encodeURIComponent(active().engineConfig.modelRoot));$('diagnosis').textContent=JSON.stringify(d,null,2);}catch(e){$('diagnosis').textContent=message(e.message);}});
  $('backend').onchange=()=>{if($('backend').value==='serve')$('residentPanel').open=true;};
  $('residentPanel').ontoggle=()=>{if($('residentPanel').open)refreshResident();};
  $('residentInfo').addEventListener('beforetoggle',e=>{if(e.newState==='open')positionResidentInfo();});
  window.addEventListener('resize',()=>{if($('residentInfo').matches(':popover-open'))positionResidentInfo();});
  $('stripFree').onclick=$('freeResident').onclick=guarded(async()=>{
    if(residentAction)return;
    residentAction=true;$('freeResident').disabled=$('stripFree').disabled=true;++residentRead;
    if(residentSnapshot)drawResidentStrip({...residentSnapshot,state:'releasing',model:null,loras:[]},tr('解放中'));
    try{await api('/api/resident/free',{});}finally{residentAction=false;await refreshResident();}
  });
  async function pollResident(){
    if(!document.hidden&&!residentAction)await refreshResident();
    setTimeout(pollResident,1500);
  }
  pollResident();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshResident();});
  setInterval(()=>{drawProgress();drawReleaseTime();},500);
}
function changeMode(s,mode,keepSize=false){
  s.modeChoices??={};
  const keys=['extraLoras','schedule','presetSettings','method','model','lora','strength','steps','adopted','spark','cfg'];
  s.modeChoices[s.mode]=Object.fromEntries(keys.filter(key=>s[key]!==undefined).map(key=>[key,structuredClone(s[key])]));
  Object.assign(s,{adopted:'',extraLoras:[],presetSettings:undefined,method:'branch'},defaults(mode,s.engineConfig.modelRoot),s.modeChoices[mode]);
  if(!keepSize&&s.autoImageSize&&s.followRatio&&(mode==='still'||!ratioAsset(s))){
    Object.assign(s,{width:736,height:416,megapixels:.3,ratioPreset:'16:9',followRatio:false});
    delete s.aspect;delete s.ratioAsset;
  }
  if(mode!=='ref'&&s.audio==='forced')s.audio='generate';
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
  choices.addEventListener('beforetoggle',e=>{
    if(e.newState!=='open')return;
    const r=menu.getBoundingClientRect(),below=window.innerHeight-r.bottom;
    choices.style.left=Math.max(8,r.right-100)+'px';
    choices.style.top=below>=248?r.bottom+4+'px':'auto';
    choices.style.bottom=below>=248?'auto':window.innerHeight-r.top+4+'px';
  });
  choices.addEventListener('click',e=>{
    const preset=e.target.closest('[data-seconds]');
    if(!preset)return;
    commitDuration(Number(preset.dataset.seconds));choices.hidePopover();duration.focus();
  });
  for(const v of ['auto','6gb','8gb','12gb','16gb','24gb'])opt($('budget'),v,v==='auto'?tr('自動'):v.replace('gb',' GB'));
  for(const k of ['name','prompt','model','audio','budget','steps','seed','width','height','spark']){
    $(k).addEventListener(['name','prompt'].includes(k)?'input':'change',()=>{
      const s=active(),previousModel=s.model;s[k]=k==='spark'?$(k).checked:['width','height','steps','seed'].includes(k)?Number($(k).value):$(k).value;
      if(k==='name'){s.customTitle=true;delete s.copyCount;}
      if(k==='model'){
        const preset=presets[s.schedule];
        if(previousModel!==s.model&&preset?.mode&&![preset.model,preset.int4Model].some(file=>baseName(file)===baseName(s.model))){
          if([preset.model,preset.int4Model].some(file=>baseName(file)===baseName(previousModel))&&matchesPresetLora(s.lora,preset))writeLoraRows(s,s.extraLoras||[]);
          s.schedule='engine';s.presetSettings={};
        }
        s.autoMode=false;drawEditor();
      }
      if(k==='steps'&&presets[s.schedule])s.presetSettings??={};
      if(k==='width'||k==='height'){
        s.autoImageSize=false;customSize=true;delete s.megapixels;delete s.ratioPreset;delete s.aspect;fillSizes();aspectChoices();
      }persist(['name','prompt'].includes(k)?s.id+k:'');if(k==='name')drawTimeline();if(k==='audio'){drawAdvanced();drawTimeline();}if(k==='steps')showModel();
    });
  }
  $('mode').onchange=()=>{
    const s=active(),mode=$('mode').value;
    s.autoMode=mode==='auto';
    if(s.autoMode){
      if(s.mode==='still')changeMode(s,'fl',true);
      resolveAutoMode(s);
      const spark=s.spark;
      applyLibraryPreset(s,s.mode==='ref'?refPikaSchedule:flPikaSchedule);
      s.spark=spark;
    }else changeMode(s,mode);
    persist();drawEditor();previewShot();if(s.followRatio)guarded(()=>followAspect(s))();
  };
  $('size').onchange=guarded(async()=>{const s=active();s.autoImageSize=false;s.followRatio=$('size').value==='asset';if(s.followRatio){s.ratioAsset=assigned(s)[0];s.shelfRatio=false;s.ratioArea=s.megapixels?s.megapixels*1e6:s.width*s.height;persist();await followAspect(s);fillSizes();return;}delete s.megapixels;delete s.ratioPreset;delete s.ratioAsset;delete s.shelfRatio;delete active().aspect;$('aspectInfo').textContent='';customSize=$('size').value==='custom';
    if(!customSize){[s.width,s.height]=$('size').value.split('x').map(Number);}
    fillSizes();aspectChoices();persist();});
  $('addShot').onclick=()=>{const s=newShot(project.shots.length+1,active(),active().autoMode?'fl':active().mode);project.shots.push(s);project.active=s.id;customSize=false;persist();drawEditor();previewShot();};
  $('duplicate').onclick=()=>{const a=project.shots,s=structuredClone(active());s.id=crypto.randomUUID();s.name+=tr(' コピー');s.copyCount=(s.copyCount||0)+1;delete s.adopted;for(const choice of Object.values(s.modeChoices||{}))delete choice.adopted;a.splice(a.indexOf(active())+1,0,s);project.active=s.id;persist();drawEditor();};
  $('remove').onclick=()=>{const a=project.shots,i=a.indexOf(active());if(a.length<2)return;a.splice(i,1);project.active=a[Math.min(i,a.length-1)].id;persist();drawEditor();previewShot();};
  $('left').onclick=()=>moveShot(project.active,project.shots.indexOf(active())-1);$('right').onclick=()=>moveShot(project.active,project.shots.indexOf(active())+1);
  $('addMedia').onclick=()=>$('files').click();$('files').onchange=guarded(async()=>{const files=Array.from($('files').files);$('files').value='';await upload(files);});
  bindDrop(document.querySelector('.ez-library'),dt=>upload(Array.from(dt.files)),info=>info.files?tr('素材を追加'):'');
  window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>e.preventDefault());

  $('render').onclick=guarded(()=>submit([active()]));$('all').onclick=guarded(()=>submit(project.shots));$('logs').ontoggle=guarded(loadLog);
  $('join').onclick=guarded(()=>submit(project.shots.filter(s=>s.mode!=='still'),true));
}
async function submit(shots,joining=false){
  $('render').disabled=$('all').disabled=$('join').disabled=true;
  try{
    for(const s of shots)if(!joining&&s.followRatio)await followAspect(s);
    const batch=shots.map(({modeChoices,...s})=>({...s,name:runName(s),projectId:project.projectId,refs:s.mode==='fl'?[]:s.mode==='still'?s.refs.filter(id=>assets.get(id)?.kind!=='video'):s.refs}));
    const ids=await api(joining?'/api/sequence':'/api/jobs',batch);for(const id of ids)submitted.add(id);logId=ids[0];notice(joining?tr('動画の連結をキューに追加しました。'):ids.length+tr(' ショットをキューに追加しました。'));await refresh();
  }finally{$('render').disabled=$('all').disabled=$('join').disabled=false;}
}
async function loadLog(){if(logId&&$('logs').open){const id=logId;const {text}=await api('/jobs/'+id+'/log');if(logId===id)$('logText').textContent=text||tr('ログを待っています。');}}
async function refresh(){
  const next=await api('/api/jobs');const takesChanged=project.shots.some(s=>s.adopted&&selectedTake(s)?.id!==next.find(j=>j.id===s.adopted&&j.state==='done')?.id);
  jobs=next;const sig=JSON.stringify(jobs);if(takesChanged)drawTimeline();
  drawProgress();
  if(lastJobs!==sig){lastJobs=sig;drawHistory();refreshRecordedWeights(active());
    for(const j of jobs){
      if(submitted.has(j.id)&&!['waiting','running'].includes(j.state)){
        submitted.delete(j.id);
        if(j.state==='done'&&(active().id===j.shotId||j.mode==='sequence'))preview('job',j.id);
        if(j.state==='done'&&j.mode!=='sequence'){const shot=project.shots.find(s=>belongs(j,s)&&s.mode===j.mode);if(shot&&!shot.adopted){shot.adopted=j.id;persist();drawTimeline();drawHistory();}}
        if(j.state==='failed'){logId=j.id;$('logs').open=true;notice(runName(j)+tr(' の生成に失敗しました。生成ログを確認してください。'),true);}
        else if(j.state==='done')notice(j.exportError?tr('生成済み。追加の自動保存に失敗しました。 ')+message(j.exportError):runName(j)+tr(' を保存しました。'));
      }
    }
  }await loadLog();
}
await guarded(async()=>{
  cfg=await api('/api/config');applyLocale(cfg.preferences.language,cfg.systemLocale);assets=new Map(cfg.assets.map(a=>[a.id,a]));
  await scanLibrary(cfg.paths.defaultModels||cfg.paths.models).catch(()=>{});
  try{const raw=cfg.preferences.autosave===false?null:localStorage.getItem(storage);project=raw?readProject(JSON.parse(raw)):firstProject();}catch{project=fresh();notice(tr('下書きを読み込めませんでした。保存したプロジェクトを開いてください。'),true);}
  wire();wireBoundaries();wireStudio();wireEditor();drawAssets();drawEditor();await refresh();previewShot();
  const poll=async()=>{try{await refresh();}catch(e){notice(tr('接続を確認してください。 ')+message(e.message),true);}finally{setTimeout(poll,1600);}};setTimeout(poll,1600);
})();

