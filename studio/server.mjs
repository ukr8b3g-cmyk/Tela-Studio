import {durationFrames,maxVideoFrames} from './duration.js';
import {compareVideos} from './server-video-comparison.mjs';
import {snapshotComponents,snapshotLoggedComponents,componentHistory} from './component-history.mjs';
import {ComfyStream,comfyWeights} from './comfy-stream.mjs';
import {dwdSchedule,dwdModel,dwdNativeModel,dwdAdapter} from './dwd.js';
import {presets,presetValues,beta57Knots,flPikaSchedule,refPikaSchedule,flPikaKnots} from './presets.js';
import {migrateX2Shot,x2Grid,x2Schedule,x2AttentionFor,x2AttentionResult,x2WorkingSize,x2Knots} from './x2.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID,randomInt} from 'node:crypto';
import {inspectRenderLog,nativeAttentionPlan,nativeAttentionResult} from './render-log.mjs';
import {Resident,servePlan} from './resident.mjs';
import {longSchedule,longModel,longVideoVae,longAudioVae,longTextEncoder,longBackendFor,dwdBackendFor,longLabel,longWindows,continuumPlan,dwdRuntimeHint} from './continuation.js';
import {pipeline} from 'node:stream/promises';
import {roles,scan,weight,directory,pick,reveal,copyOutput} from './files.mjs';
import {captureHud} from './render-log.mjs';
import {sourceVideoFrame,outputCanvas,videoCanvas,videoGrid,videoAspectSource,videoGeometry} from './resolution.js';

const studio = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(studio);
const media = path.join(root, 'media'), outputs = path.join(root, 'outputs');
const models = process.env.TELA_MODELS || path.join(root, 'models');
const cache = path.join(root, 'cache');
const executable=process.platform==='win32'?'tela.exe':'tela';
const exe=process.env.TELA_BIN||path.join(root,'engine','bin',executable);
const nvfp4Exe=process.env.TELA_NVFP4_BIN||path.join(root,'engine','nvfp4','bin',executable);
const x2Exe=process.env.TELA_X2_BIN||path.join(root,'engine','x2','bin',executable);
const dwdWindowExe=process.env.TELA_DWD_WINDOW_BIN||path.join(root,'engine','dwd-windowed','bin',executable);
const dwdWindowed=!!fs.statSync(dwdWindowExe,{throwIfNoEntry:false})?.isFile();
const nativeX2=!!fs.statSync(x2Exe,{throwIfNoEntry:false})?.isFile();
const nvfp4TextEncoder='qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors';
const exampleDir=path.join(root,'examples');
const exampleImage=path.join(exampleDir,'first-shot.webp');
const examplePrompt=path.join(exampleDir,'first-shot.txt');
const exampleAsset={id:'e8108355-1be9-4a33-b74c-30eca449cad8',name:'first-shot.webp',ext:'.webp',kind:'image'};
const newLibrary=!fs.existsSync(media);
for (const d of [media, outputs, cache,...(process.env.TELA_MODELS?[]:[models])]) fs.mkdirSync(d, {recursive:true});
const port = Number(process.env.TELA_STUDIO_PORT || 8876);
const host = '127.0.0.1:' + port;
const url = 'http://' + host;
const idPattern = /^[a-f0-9-]{36}$/;
const mime = {'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime'};
const assets = new Map(), jobs = new Map();
Object.assign(mime,{'.wav':'audio/wav','.mp3':'audio/mpeg','.flac':'audio/flac','.m4a':'audio/mp4','.ogg':'audio/ogg'});
const resident=new Resident(exe,root,cache);
const comfy=new ComfyStream({root:process.env.TELA_COMFY_ROOT,python:process.env.TELA_COMFY_PYTHON,
  site:process.env.TELA_COMFY_SITE,cache:path.join(cache,'triton')});
let working = false, current = null;
const readJSON = file => JSON.parse(fs.readFileSync(file,'utf8'));
function save(file, value) {
  fs.writeFileSync(file+'.tmp',JSON.stringify(value,null,2));
  fs.renameSync(file+'.tmp',file);
}
if(newLibrary&&fs.existsSync(exampleImage)&&fs.existsSync(examplePrompt)){
  fs.copyFileSync(exampleImage,path.join(media,exampleAsset.id+exampleAsset.ext));
  save(path.join(media,exampleAsset.id+'.json'),exampleAsset);
}
function fail(message, status=400) { throw Object.assign(new Error(message),{status}); }
const jobDir = id => path.join(outputs,id);
const jobSave = j => save(path.join(jobDir(j.id),'job.json'), j);
const exec = promisify(execFile);
const nativeBlackwell=await exec('nvidia-smi',['--query-gpu=index,uuid,compute_cap','--format=csv,noheader,nounits'],{windowsHide:true,timeout:2500})
  .then(({stdout})=>{
    const selected=process.env.CUDA_VISIBLE_DEVICES?.split(',')[0].trim();
    const devices=stdout.trim().split(/\r?\n/).map(line=>line.split(',').map(value=>value.trim()));
    const device=selected?devices.find(([index,uuid])=>index===selected||uuid?.startsWith(selected)):devices[0];
    return /^\d+\.\d+$/.test(device?.[2])?device[2].startsWith('12.'):null;
  }).catch(()=>null);
let gpuSample=null,gpuPending=null,gpuNextRead=0;
async function gpuMemory(){
  if(Date.now()<gpuNextRead)return gpuSample;
  if(!gpuPending){
    gpuPending=exec('nvidia-smi',['--query-gpu=index,memory.used,memory.total','--format=csv,noheader,nounits'],{windowsHide:true,timeout:2500})
      .then(({stdout})=>{
        const devices=stdout.trim().split(/\r?\n/).map(row=>{
          const m=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*$/.exec(row);
          if(!m||+m[3]<=0)throw Error('No GPU memory reading');
          return {index:+m[1],usedMiB:+m[2],totalMiB:+m[3]};
        });
        gpuSample=devices;gpuNextRead=Date.now()+2000;
      }).catch(()=>{gpuSample=null;gpuNextRead=Date.now()+15000;}).finally(()=>{gpuPending=null;});
  }
  await gpuPending;return gpuSample;
}
// Finish or roll back an interrupted deletion before reading the material index.
for(const file of fs.readdirSync(media).filter(f=>f.endsWith('.json.deleting'))){
  const pending=path.join(media,file),a=readJSON(pending);
  if(fs.existsSync(path.join(media,a.id+a.ext)))fs.renameSync(pending,pending.slice(0,-'.deleting'.length));
  else fs.unlinkSync(pending);
}
const thumbnails=new Map();
async function thumbnail(j,strip=false){
  const key=j.id+(strip?'strip':'thumb'),base=strip?'filmstrip':'preview';
  const file=path.join(jobDir(j.id),base+'.jpg');
  if(fs.existsSync(file))return file;
  if(!thumbnails.has(key)){
    const tmp=path.join(jobDir(j.id),base+'-new.jpg');
    const source=path.join(jobDir(j.id),j.shot.mode==='still'?'result.png':'result.mp4');
    const filter=strip?'fps='+144/Math.max(j.shot.frames,1)+':start_time=0,scale=120:68:force_original_aspect_ratio=decrease,pad=120:68:(ow-iw)/2:(oh-ih)/2,tile=6x1':'scale=144:90:force_original_aspect_ratio=decrease';
    const task=exec('ffmpeg',['-nostdin','-v','error','-y','-i',source,'-frames:v','1','-vf',filter,'-q:v','6',tmp],{windowsHide:true})
      .then(()=>{fs.renameSync(tmp,file);return file;}).finally(()=>thumbnails.delete(key));
    thumbnails.set(key,task);
  }
  return thumbnails.get(key);
}
const settingsFile=path.join(root,'studio-settings.json');
let preferences=fs.existsSync(settingsFile)?readJSON(settingsFile):{modes:{},budget:'auto'};
let idleSince=null,releaseTimer=null,releaseDeadline=null,releaseError='';
function queueBusy(){
  return working||[...jobs.values()].some(j=>j.state==='waiting');
}
function residency(){
  const info=comfy.status()||resident.status();
  return {...info,busy:queueBusy(),releaseAt:info.state==='loaded'?releaseDeadline:null,error:releaseError};
}
function clearReleaseTimer(){
  clearTimeout(releaseTimer);releaseTimer=null;releaseDeadline=null;
}
async function freeResident(reason){
  if(queueBusy())fail('キューの完了後にVRAMを解放できます。',409);
  clearReleaseTimer();releaseError='';
  try{if(comfy.worker)await comfy.stop();else await resident.release(reason);gpuNextRead=0;}
  catch(e){releaseError=e.message;throw e;}
  return residency();
}
function scheduleRelease(){
  clearReleaseTimer();
  if(!preferences.idleMinutes||preferences.backend!=='serve'||idleSince===null||queueBusy()||residency().state!=='loaded')return;
  releaseDeadline=idleSince+preferences.idleMinutes*60000;
  const remaining=releaseDeadline-Date.now();
  releaseTimer=setTimeout(()=>{
    if(Date.now()<releaseDeadline){scheduleRelease();return;}
    if(!queueBusy())void freeResident('idle').catch(()=>{ /* exposed by the status API */ });
  },Math.max(0,Math.min(remaining,2147483647)));
  releaseTimer.unref();
}
const evidence=new Map();
const usesDwdB=s=>s.schedule===dwdSchedule&&dwdBackendFor(s,dwdWindowed)==='tela'&&longWindows(s.frames,s.steps).args.length>0;
const trimVideo=s=>s.schedule===longSchedule||usesDwdB(s);
const isComfy=s=>(s.schedule===x2Schedule&&!nativeX2)||(s.schedule===longSchedule&&longBackendFor(s)==='continuum');
function attentionFor(shot){
  if(shot.schedule!==x2Schedule)return nativeAttentionPlan(shot);
  const [width,height]=x2WorkingSize(shot);
  return nativeAttentionPlan({...shot,width,height,spark:x2AttentionFor(shot)==='spark'});
}
function comfyModelConfig(s){
  const dwd=s.schedule===dwdSchedule, long=s.schedule===longSchedule, custom=presetValues(s).weights??{};
  const library=s.engineConfig?.modelRoot||models, worker=path.join(comfy.root,'models');
  const entries=[['model','diffusion_models',long?library:dwd?models:worker,long?longModel:dwd?dwdModel:comfyWeights.model],
    ['adapter','loras',long?library:dwd?models:worker,dwd||long?dwdAdapter:comfyWeights.adapter],
    ['textEncoder','text_encoders',long?library:worker,long?longTextEncoder:comfyWeights.textEncoder],['encodeVae','vae',long?library:worker,long?longVideoVae:comfyWeights.encodeVae]];
  if(s.audio==='generate'||long)entries.push(['audioVae','vae',long?library:worker,long?longAudioVae:comfyWeights.audioVae]);
  if(!dwd)entries.push(['decodeVae','vae',long?library:worker,long?(custom.encodeVae||longVideoVae):comfyWeights.decodeVae]);
  const weights={adapterStrength:custom.adapterStrength??1},paths={},targets={};
  for(const [role,group,base,initial] of entries){
    const override=custom[role];
    const selectedBase=override?library:base;
    const folder=group==='loras'&&(dwd||long||override)&&!(override&&path.isAbsolute(override))&&fs.statSync(path.join(selectedBase,'adapters',override||initial),{throwIfNoEntry:false})?.isFile()?'adapters':group;
    const file=weight(selectedBase,folder,override||initial);
    weights[role]=path.basename(file);
    (paths[group]??=[]).push(path.dirname(file));
    targets[role]={group,file};
  }
  for(const [role,{group,file}] of Object.entries(targets)){
    const found=paths[group].find(folder=>fs.statSync(path.join(folder,weights[role]),{throwIfNoEntry:false})?.isFile());
    if(!found||path.resolve(found,weights[role])!==file)fail('同名のモデルファイルを区別できません。別名で指定してください。');
  }
  for(const group in paths)paths[group]=[...new Set(paths[group])];
  const customModels=entries.some(([role])=>Boolean(custom[role]));
  if(!dwd&&!long&&!customModels)weights.decodeVae=comfyWeights.decodeVae;
  return {modelPaths:dwd||long||customModels?paths:undefined,
    customWeights:{...weights,files:Object.fromEntries(Object.entries(targets).map(([k,{file}])=>[k,fs.realpathSync(file)]))}};
}
function validatePreset(s){
  const p=presetValues(s),x2=s.schedule===x2Schedule;
  const number=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  if((s.schedule!==dwdSchedule&&!(x2?['euler','heun']:['euler','lcm']).includes(p.sampler))||![p.videoShift,p.audioShift].every(v=>number(v,.01,100)))fail('サンプラーとShiftの値を確認してください。');
  if(x2&&(!number(p.minRawT,0,1)||!number(p.maxRawT,0,1)||p.minRawT>=p.maxRawT||!number(p.lastStepScale,.01,10)||!number(p.weights?.adapterStrength??1,-100,100)))fail('pi-Flowとアダプター強度を確認してください。');
  return p;
}
function checkpointInfo(file){
  if(!file)return undefined;
  const stat=fs.statSync(file,{throwIfNoEntry:false});
  if(!stat?.isFile())return undefined;
  return {file,bytes:stat.size};
}
function configuration(){
  const checkpoints=catalog('diffusion_models'), loras=catalog('loras');
  const sizes={};
  for(const [group,names] of [['diffusion_models',checkpoints],['loras',loras]]){
    for(const name of names)sizes[name]=fs.statSync(path.resolve(preferences.modelRoot||models,group,name)).size;
  }
  const example=assets.has(exampleAsset.id)&&fs.existsSync(examplePrompt)?{first:exampleAsset.id,prompt:fs.readFileSync(examplePrompt,'utf8').trim()}:undefined;
  return {dwdWindowed,systemLocale:Intl.DateTimeFormat().resolvedOptions().locale,nativeBlackwell,nativeX2,continuumConfigured:comfy.configured,x2Stream:nativeX2||comfy.configured,x2Weights:comfyWeights,models:checkpoints,loras,sizes,encoders:catalog('text_encoders'),vaes:catalog('vae'),assets:[...assets.values()],example,preferences,paths:{defaultModels:models,models:preferences.modelRoot||models,outputs,media}};
}
function savePreferences(value){
  // Keep legacy library settings only for projects saved before each shot stored its library.
  if(!['auto','6gb','8gb','12gb','16gb','24gb'].includes(value.budget))fail('VRAM予算を確認してください。');
  const backend=value.backend??preferences.backend??'cli';
  if(!['cli','serve'].includes(backend))fail('生成方式を確認してください。');
  const idleMinutes=integer(value.idleMinutes??preferences.idleMinutes??0,0,Math.floor((Number.MAX_SAFE_INTEGER-Date.now())/60000),'自動解放までの分数');
  const language=value.language??preferences.language??'auto';
  if(!['auto','en','ja'].includes(language))fail('表示言語を選んでください。');
  const next={...preferences,language,backend,idleMinutes,budget:value.budget,exportDir:value.exportDir?directory(value.exportDir):'',autosave:value.autosave!==false,progress:value.progress!=='log'?'steps':'log'};
  save(settingsFile,next);preferences=next;scheduleRelease();if(backend==='cli'&&!working)void Promise.all([resident.stop(),comfy.stop()]);return next;
}
for (const file of fs.readdirSync(media).filter(f=>f.endsWith('.json'))) {
  const a = readJSON(path.join(media,file)); assets.set(a.id,a);
}
for (const id of fs.readdirSync(outputs).filter(i=>idPattern.test(i))) {
  const file = path.join(jobDir(id),'job.json');
  if (!fs.existsSync(file)) continue;
  const j=readJSON(file);
  jobs.set(id,j);
}
function catalog(group) {
  return scan(preferences.modelRoot||models,group);
}
function lookup(id) {
  const a=assets.get(id);
  if (!a) fail('素材が見つかりません。素材を追加し直してください。');
  return a;
}
const mediaPath = a => path.join(media,a.id+a.ext);
function integer(value,min,max,label) {
  if (!Number.isSafeInteger(value)||value<min||value>max) fail(label+'の値を確認してください。');
  return value;
}
function safetensorsHeader(file){
  const fd=fs.openSync(file,'r');
  try{
    const size=Buffer.alloc(8);
    if(fs.readSync(fd,size,0,8,0)!==8)return null;
    const length=Number(size.readBigUInt64LE());
    if(length<2||length>16*1024*1024)return null;
    const bytes=Buffer.alloc(length);
    if(fs.readSync(fd,bytes,0,length,8)!==length)return null;
    try{return JSON.parse(bytes.toString('utf8'));}catch{return null;}
  }finally{fs.closeSync(fd);}
}
function isNvfp4TextEncoder(file){
  // Comfy AWQ stores two FP4 values per byte, with an FP8 block scale and an FP32 global scale.
  const header=safetensorsHeader(file),q='model.layers.0.self_attn.q_proj';
  return header?.[q+'.weight']?.dtype==='U8'&&header?.[q+'.weight_scale']?.dtype==='F8_E4M3'&&
    header?.[q+'.weight_scale_2']?.dtype==='F32'&&Array.isArray(header?.['model.embed_tokens.weight']?.shape);
}
function adapterWeight(library,name){
  const group=fs.statSync(path.resolve(library,'adapters',name),{throwIfNoEntry:false})?.isFile()?'adapters':'loras';
  return weight(library,group,name);
}
function runtimeFor(args){
  return args.includes('text=nvfp4a8')&&fs.statSync(nvfp4Exe,{throwIfNoEntry:false})?.isFile()?nvfp4Exe:exe;
}
function makeArgs(s,dir,prepared={},attentionPlan=attentionFor(s)) {
  if (!['fl','ref','still'].includes(s.mode)) fail('生成モードを選んでください。');
  const library=s.engineConfig?.modelRoot||preferences.modelRoot||models;
  const dwd=s.schedule===dwdSchedule,x2=s.schedule===x2Schedule,long=s.schedule===longSchedule;
  if((dwd||x2||long)&&s.mode!=='fl')fail('このスケジュールは動画用です。');
  const preset=dwd||x2||long?validatePreset(s):null;
  const selected=preset?.weights??{};
  const model=x2?selected.model||comfyWeights.model:dwd?selected.model||dwdNativeModel:long?selected.model||longModel:s.model;
  if(!model)fail('使用モデルを選んでください。');
  const checkpoint=weight(library,'diffusion_models',model);
  if (typeof s.prompt!=='string'||!s.prompt.trim()) fail('プロンプトを入力してください。');
  const [width,height]=x2?x2WorkingSize(s):[s.width,s.height];
  if(x2&&preset.sampler!=='euler')fail('TelaのX2ではEulerサンプラーを選んでください。');
  for (const n of [width,height]) if(integer(n,32,16384,'解像度')%32) fail('幅と高さは32の倍数で指定してください。');
  integer(s.seed,-1,2147483647,'シード'); integer(s.steps,1,2147483647,'ステップ数');
  if(s.mode!=='still') {integer(s.frames,5,maxVideoFrames,'フレーム数'); if((s.frames-5)%17) fail('フレーム数は5、22、39…から選んでください。');}
  if(!['auto','6gb','8gb','12gb','16gb','24gb'].includes(s.budget)) fail('VRAM設定を確認してください。');
  if(!Array.isArray(s.refs)) fail('参照素材を確認してください。');
  const refs=s.refs.map(lookup);
  const videos=refs.filter(a=>a.kind==='video');
  if(videos.length>1 || (s.mode==='still'&&videos.length)) fail('ガイド動画は参照動画モードで1本まで指定できます。');
  if(s.mode!=='still'&&!['generate','none','forced','external'].includes(s.audio)) fail('音声設定を確認してください。');
  if(refs.some(a=>a.kind==='audio'))fail('音声は外部音声欄に配置してください。');
  if(s.mode!=='still'&&s.audio==='forced'&&!videos.length) fail('ガイド音声を使うにはガイド動画が必要です。');
  let audio=s.mode==='still'?'none':s.audio;
  if(audio==='external'){const a=lookup(s.sound);if(a.kind!=='audio')fail('外部音声ファイルを選んでください。');audio=mediaPath(a);}
  const dwdB=usesDwdB(s);
  const windows=(long&&longBackendFor(s)==='tela')||dwdB?longWindows(s.frames,s.steps):null;
  const args=['render','--models',library,'--checkpoint',checkpoint,'--lora','none','--sampler',dwd||x2||long?'piflow':'euler','--cfg',String(s.cfg??1),'--steps',String(s.steps),'--size',width+'x'+height,'--frames',String(windows?.renderFrames??(s.mode==='still'?1:s.frames)),'--seed',String(s.seed),'--vram-budget',s.budget,'--spark',attentionPlan.sparkEnabled?'on':'off','--audio',audio];
  if(windows)args.push(...windows.args);
  if(dwdB&&/int8/i.test(path.basename(checkpoint)))args.push('--quant','dit=int8');
  if(dwdB&&s.attentionPrecision!=='fp4')args.push('--quant','attn-dense=int8');
  if(long){
    if(!Number.isFinite(selected.adapterStrength??1))fail('LoRAの強度・適用方式を確認してください。');
    args.push('--lora',adapterWeight(library,selected.adapter||dwdAdapter)+':'+(selected.adapterStrength??1)+':fold');
    if(/int8/i.test(path.basename(checkpoint)))args.push('--quant','dit=int8');
    if(s.attentionPrecision!=='fp4')args.push('--quant','attn-dense=int8');
  }
  if(s.attentionPrecision==='fp4')args.push('--quant','attn=fp4');
  if(!Number.isFinite(s.cfg??1))fail('CFGを確認してください。');
  if(x2)args.push('--lora',adapterWeight(library,selected.adapter||comfyWeights.adapter)+':'+(selected.adapterStrength??1)+':fold','--knots',x2Knots(s.steps,preset));
  for(const l of (dwd||x2||long?[]:[{file:s.lora,strength:s.strength,method:s.method},...(s.extraLoras||[])]).filter(l=>l.file)){
    const strength=l.strength??1,method=l.method||'branch';
    if(!Number.isFinite(strength)||!['branch','fold','ref'].includes(method))fail('LoRAの強度・適用方式を確認してください。');
    args.push('--lora',weight(library,'loras',l.file)+':'+strength+':'+method);
  }
  const legacy=s.mode==='fl'&&s.steps===8&&/turbo_8step/i.test(s.lora)?'turbo8':s.mode==='ref'&&s.steps===6&&/pika_h3_flex/i.test(s.lora)?'pika6':'engine';
  const schedule=s.schedule??legacy;
  if(schedule==='turbo8'||schedule==='pika6'){
    if(s.steps!==(schedule==='turbo8'?8:6))fail('ステップ数と選択したスケジュールの長さを合わせてください。');
    args.push('--knots',schedule==='turbo8'?'1.0,0.976744,0.947368,0.909091,0.857143,0.782609,0.666667,0.461538,0.0':'1.0,0.972973,0.923077,0.8,0.571429,0.333333,0.0');
  }
  if(schedule===flPikaSchedule||schedule===refPikaSchedule){
    const {mode,steps}=presets[schedule];
    if(s.mode!==mode||s.steps!==steps)fail('このPikaスケジュールは対応する生成モードの6ステップで使います。');
    const p=validatePreset(s);
    args[args.indexOf('--sampler')+1]=p.sampler;
    args.push('--knots',flPikaKnots(p.videoShift),'--shift',p.videoShift+'/'+p.audioShift);
  }
  if(schedule==='beta57'){
    if(s.mode==='still')fail('Beta57は動画用です。');
    const p=validatePreset(s);
    args[args.indexOf('--sampler')+1]=p.sampler;
    args.push('--knots',beta57Knots(s.steps,p.videoShift),'--shift',p.videoShift+'/'+p.audioShift);
  }
  if(s.negative?.trim())args.push('--prompt-neg','@'+path.join(dir,'negative.txt'));
  if(s.mode==='ref'&&s.refTokens&&s.refTokens!=='full'){
    if(!['codec','pcrg'].includes(s.refTokens))fail('参照トークン設定を確認してください。');
    args.push('--ref-tokens',s.refTokens);
    if(s.mask){const a=lookup(s.mask);if(a.kind==='audio')fail('画像か動画のマスクを選んでください。');args.push('--ref-mask',mediaPath(a));}
  }else if(s.mode==='ref'&&s.mask)fail('参照マスクにはCodecまたはPCRGを選んでください。');
  if(s.mode==='fl'){
    if(dwd||x2||long)args.push('--shift',preset.videoShift+'/'+preset.audioShift);
    else if(schedule!==flPikaSchedule&&schedule!=='beta57')args.push('--shift','6/3');
    for(const [key,flag] of [['first','--first-frame'],['last','--last-frame']]) if(s[key]) {
      const a=lookup(s[key]); if(a.kind!=='image') fail('開始・終了には画像を選んでください。');
      args.push(flag,prepared[key]||mediaPath(a));
    }
  }else for(const a of refs){
    const mp=s.refMegapixels?.[a.id];
    if(mp!=null&&(!Number.isFinite(mp)||mp<=0))fail('参照解像度を確認してください。');
    args.push('--ref',prepared.refs?.get(a.id)??(mediaPath(a)+(a.kind==='image'&&mp?':'+mp+'mp':'')));
  }
  const components={...(s.engineConfig?.components??preferences.components)};
  if(long){
    components['text-encoder']=selected.textEncoder||longTextEncoder;
    components['video-vae']=selected.encodeVae||longVideoVae;
    components['video-vae-decode']=selected.decodeVae||components['video-vae'];
    if(s.audio!=='none')components['audio-vae']=selected.audioVae||longAudioVae;
  }
  if(dwd||x2){
    for(const [field,role] of [['textEncoder','text-encoder'],['encodeVae','video-vae'],['audioVae','audio-vae']]){
      if(selected[field])components[role]=selected[field];
    }
    if(dwd)args.push('--dwd-adapter',adapterWeight(library,selected.adapter||components['dwd-adapter']||dwdAdapter));
    delete components['dwd-adapter'];
    delete components['video-vae-decode'];
    delete components['image-vae'];
    if(x2){
      const decoder=weight(library,'vae',selected.decodeVae||comfyWeights.decodeVae.replaceAll('\\','/'));
      const projection=safetensorsHeader(decoder)?.['decoder.proj_out.weight']?.shape;
      if(projection?.length!==2||projection[0]!==12288||projection[1]!==2048)fail('X2 Detail用の動画VAEを選んでください。');
      components['video-vae-decode']=decoder;
    }
  }
  const encoders=path.join(library,'text_encoders');
  if(nativeBlackwell!==false&&!components['text-encoder']&&(x2||fs.statSync(nvfp4Exe,{throwIfNoEntry:false})?.isFile())&&
      fs.statSync(path.join(encoders,nvfp4TextEncoder),{throwIfNoEntry:false})?.isFile()){
    components['text-encoder']=nvfp4TextEncoder;
  }
  for(const [key,group] of Object.entries(roles))if(components[key]){
    const file=weight(library,group,components[key]);
    args.push('--'+key,file);
    if(key==='text-encoder'&&isNvfp4TextEncoder(file))args.push('--quant','text=nvfp4a8');
  }
  if(components.tokenizer)args.push('--tokenizer',directory(components.tokenizer));
  if(s.mode==='still'){if(!components['image-vae'])args.push('--image-vae','auto');}
  else if(!dwd&&!components['video-vae-decode']&&!components['video-vae'])args.push('--quant','vae-video-dec=int8');
  if(s.mode!=='still'){integer(s.crf??16,0,51,'CRF');args.push('--crf',String(s.crf??16));}
  return [...args,'--prompt','@'+path.join(dir,'prompt.txt'),'-o',path.join(dir,s.mode==='still'?'result.png':'result.mp4')];
}
function comfyInputs(s,prepared={}){
  const dwd=s.schedule===dwdSchedule,long=s.schedule===longSchedule;
  if(s.mode!=='fl')fail('このスケジュールは動画用です。');
  integer(s.steps,1,long?4096:200,'ステップ数');
  if(long&&!continuumPlan(s.frames))fail('Continuum V3.9は30秒×16チャンクまでです。長い動画にはTelaを選んでください。');
  validatePreset(s);
  if(!dwd&&!long&&!['spark','dense'].includes(x2AttentionFor(s)))fail('X2で使うAttentionを選んでください。');
  if(!comfy.configured)fail('ComfyUI環境を確認し、「Start Tela Studio.cmd」から起動してください。');
  if(typeof s.prompt!=='string'||!s.prompt.trim())fail('プロンプトを入力してください。');
  if(!['none','generate'].includes(s.audio))fail('音声は生成音声か音声なしを選んでください。');
  const grid=dwd||long?32:x2Grid;
  for(const n of [s.width,s.height])if(integer(n,grid,16384,'出力解像度')%grid)fail('生成幅と高さは'+grid+'の倍数で指定してください。');
  integer(s.frames,5,maxVideoFrames,'フレーム数');if((s.frames-5)%17)fail('フレーム数は5、22、39…から選んでください。');
  integer(s.seed,-1,2147483647,'シード');
  const mediaInput=key=>{
    const a=lookup(s[key]);
    if(a.kind!=='image')fail('開始・終了に画像を指定してください。');
    return prepared[key]?{file:prepared[key],mime:'image/png'}:{file:mediaPath(a),mime:mime[a.ext]};
  };
  if(!long&&!s.first)fail('このpi-H3スケジュールには開始画像が必要です。');
  return {first:s.first?mediaInput('first'):null,last:s.last?mediaInput('last'):null,...comfyModelConfig(s)};
}
async function mediaDimensions(a,signal){
  const {stdout}=await exec('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,sample_aspect_ratio:stream_side_data=rotation','-of','json',mediaPath(a)],{windowsHide:true,signal});
  const video=JSON.parse(stdout).streams[0];
  if(!video)fail('素材の幅と高さを読み取れません。');
  const rotation=video.side_data_list?.find(item=>Number.isFinite(item.rotation))?.rotation??0;
  const [sarWidth,sarHeight]=String(video.sample_aspect_ratio??'1:1').split(':').map(Number);
  const displayWidth=sarWidth>0&&sarHeight>0?Math.round(video.width*sarWidth/sarHeight):video.width;
  return Math.abs(rotation)%180===90?[video.height,displayWidth]:[displayWidth,video.height];
}
async function planSourceFrame(s,dimensionReads){
  if(s.mode==='still'){
    const frame=outputCanvas(s.width,s.height,32,false);
    return frame.renderWidth!==frame.width||frame.renderHeight!==frame.height?frame:null;
  }
  if(!['fl','ref'].includes(s.mode))return null;
  const grid=videoGrid(s);
  const a=s.followRatio&&assets.get(videoAspectSource(s,assets));
  if(!a){
    const frame=videoCanvas(s.width,s.height,grid);
    Object.assign(s,{width:frame.width,height:frame.height});
    return trimVideo(s)||frame.renderWidth!==frame.width||frame.renderHeight!==frame.height?frame:null;
  }
  if(!dimensionReads.has(a.id))dimensionReads.set(a.id,mediaDimensions(a));
  const [width,height]=await dimensionReads.get(a.id);
  const frame=sourceVideoFrame(width,height,s.megapixels,grid);
  Object.assign(s,{width:frame.width,height:frame.height,aspect:{id:a.id,width,height}});
  return frame;
}
function renderShot(s,frame){
  return frame?{...s,width:frame.renderWidth,height:frame.renderHeight}:s;
}
async function paddedInputs(s,frame,dir,signal,temporary){
  const prepared={refs:new Map()};
  const {width,height,renderWidth,renderHeight,left,top}=frame;
  const right=renderWidth-width-left,bottom=renderHeight-height-top;
  const filter=[
    'scale='+width+':'+height+':force_original_aspect_ratio=increase',
    'format=rgb24','crop='+width+':'+height,
    'pad='+renderWidth+':'+renderHeight+':'+left+':'+top,
    'fillborders=left='+left+':right='+right+':top='+top+':bottom='+bottom+':mode=smear'
  ].join(',');
  async function prepare(asset,name){
    const file=path.join(dir,name+'.png');
    temporary.push(file);
    await exec('ffmpeg',['-nostdin','-v','error','-i',mediaPath(asset),'-vf',filter,'-frames:v','1',file],{windowsHide:true,signal});
    return file;
  }
  if(s.mode==='fl'){
    for(const key of ['first','last'])if(s[key])prepared[key]=await prepare(lookup(s[key]),'render-'+key);
  }else if(s.mode==='ref'){
    for(const [index,id] of s.refs.entries()){
      const asset=lookup(id);
      // Explicit MP and differently framed references keep Tela's independent sizing.
      if(asset.kind!=='image'||s.refMegapixels?.[id]||prepared.refs.has(id))continue;
      const [refWidth,refHeight]=s.aspect?.id===id?[s.aspect.width,s.aspect.height]:await mediaDimensions(asset,signal);
      if(Math.abs(refWidth*height/refHeight-width)>2)continue;
      const file=await prepare(asset,'render-ref-'+index);
      prepared.refs.set(id,file+':'+renderWidth+'x'+renderHeight);
    }
  }
  return prepared;
}
async function finishSourceVideo(input,output,frame,s,signal){
  const {width,height,left,top}=frame;
  const long=trimVideo(s);
  const sar=long&&s.followRatio&&s.aspect?s.aspect.width*height/(s.aspect.height*width):1;
  if(input!==output){
    await exec('ffmpeg',['-nostdin','-v','error','-i',input,'-map','0:v:0','-map','0:a:0?',
      '-vf','crop='+width+':'+height+':'+left+':'+top+':exact=1,setsar='+sar+':max=65535'+(long?',trim=end_frame='+s.frames+',setpts=PTS-STARTPTS':''),
      ...(long?['-t',(s.frames/24).toFixed(6)]:[]),
      '-c:v','libx264','-crf',String(s.crf??16),'-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart',output],
      {windowsHide:true,signal});
  }
  const {stdout}=await exec('ffprobe',['-v','error','-show_streams','-of','json',output],{windowsHide:true,signal});
  const streams=JSON.parse(stdout).streams;
  const video=streams.find(stream=>stream.codec_type==='video');
  const [sarWidth,sarHeight]=String(video?.sample_aspect_ratio?.replace('N/A','1:1')||'1:1').split(':').map(Number);
  if(video?.width!==width||video.height!==height||Number(video.nb_frames)!==s.frames||
    !(Math.abs(sarWidth/sarHeight-sar)<.00005))throw Error('生成動画の寸法またはフレーム数が設定と一致しません。');
  if(s.audio!=='none'&&!streams.some(stream=>stream.codec_type==='audio'))throw Error('生成動画に音声がありません。');
}
function renderRequest(raw){
  const s={...migrateX2Shot(raw)};
  if(s.mode!=='still'&&s.requestedSeconds!=null){
    const frames=durationFrames(s.requestedSeconds);
    if(frames===null)fail('有効な秒数を入力してください。');
    s.frames=frames;
  }
  return s;
}
async function enqueue(shots) {
  if(!Array.isArray(shots)||!shots.length) fail('ショットを追加してください。');
  const dimensionReads=new Map();
  const batch=await Promise.all(shots.map(async raw=>{
    const s=renderRequest(raw);
    s.engineConfig=s.engineConfig?{modelRoot:directory(s.engineConfig.modelRoot),components:{...s.engineConfig.components}}:{modelRoot:preferences.modelRoot||models,components:{...preferences.components}};
    const id=randomUUID(),external=isComfy(s);
    const requestedSize={width:s.width,height:s.height};
    const sourceFrame=await planSourceFrame(s,dimensionReads);
    if(external)comfyInputs(renderShot(s,sourceFrame));else makeArgs(renderShot(s,sourceFrame),jobDir(id));
    return {id,backend:external?'comfy':preferences.backend||'cli',created:Date.now(),state:'waiting',shot:s,requestedSize,sourceFrame,geometry:s.mode==='still'?undefined:videoGeometry(s,sourceFrame),seedUsed:s.seed===-1?randomInt(2147483648):s.seed};
  }));
  for(const j of batch){
    fs.mkdirSync(jobDir(j.id)); fs.writeFileSync(path.join(jobDir(j.id),'prompt.txt'),j.shot.prompt,'utf8');
    if(j.shot.negative?.trim())fs.writeFileSync(path.join(jobDir(j.id),'negative.txt'),j.shot.negative,'utf8');
    j.exportDir=preferences.exportDir||'';j.progress=preferences.progress||'steps';jobSave(j); jobs.set(j.id,j);
  }
  setImmediate(run); return batch.map(j=>j.id);
}
function sequence(shots) {
  if(!Array.isArray(shots)||!shots.length)fail('連結する動画ショットがありません。');
  const finished=[...jobs.values()].filter(j=>j.state==='done'&&['fl','ref'].includes(j.shot.mode)&&fs.existsSync(path.join(jobDir(j.id),'result.mp4'))).sort((a,b)=>b.created-a.created);
  const sourceIds=shots.map(s=>{
    if(!['fl','ref'].includes(s.mode))fail('動画ショットを選んでください。');
    const takes=finished.filter(j=>j.shot.id===s.id&&(!j.shot.projectId||j.shot.projectId===s.projectId));
    const take=s.adopted?takes.find(j=>j.id===s.adopted):takes.find(j=>j.shot.mode===s.mode);
    if(!take)fail(s.adopted?'このショットで使用中の動画が見つかりません。履歴から選び直してください。':'「'+s.name+'」に連結できる生成済み動画がありません。');
    return take.id;
  });
  const j={id:randomUUID(),created:Date.now(),state:'waiting',shot:{id:randomUUID(),projectId:shots[0].projectId,name:'タイムライン · '+shots.length+' ショット',mode:'sequence'},sourceIds};
  j.exportDir=preferences.exportDir||'';fs.mkdirSync(jobDir(j.id));jobSave(j);jobs.set(j.id,j);setImmediate(run);return [j.id];
}
async function joinArgs(j){
  const args=['-hide_banner','-loglevel','warning','-nostdin'],filters=[],inputs=[];
  let width,height;
  for(const [i,id] of j.sourceIds.entries()){
    const file=path.join(jobDir(id),'result.mp4');
    const {stdout}=await exec('ffprobe',['-v','error','-show_streams','-of','json',file],{windowsHide:true});
    const tracks=JSON.parse(stdout).streams,v=tracks.find(t=>t.codec_type==='video'), audio=tracks.some(t=>t.codec_type==='audio');
    if(!v||!Number.isFinite(Number(v.duration))||Number(v.duration)<=0)throw Error('動画の長さを読み取れません。');
    if(!i){width=v.width;height=v.height;}
    args.push('-i',file);
    filters.push('['+i+':v]scale='+width+':'+height+':force_original_aspect_ratio=decrease:force_divisible_by=2,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,format=yuv420p,setpts=PTS-STARTPTS[v'+i+']');
    const sound=audio?'['+i+':a:0]aresample=48000,aformat=channel_layouts=stereo,apad':'anullsrc=r=48000:cl=stereo';
    filters.push(sound+',atrim=duration='+Number(v.duration)+',asetpts=PTS-STARTPTS[a'+i+']');
    inputs.push('[v'+i+'][a'+i+']');
  }
  filters.push(inputs.join('')+'concat=n='+inputs.length+':v=1:a=1[outv][outa]');
  const script=path.join(jobDir(j.id),'concat.txt');fs.writeFileSync(script,filters.join(';\n'));
  return [...args,'-/filter_complex',script,'-map','[outv]','-map','[outa]','-c:v','libx264','-crf','16','-c:a','aac','-movflags','+faststart',path.join(jobDir(j.id),'result.mp4')];
}
async function run(){
  if(working)return; working=true;
  clearReleaseTimer();idleSince=null;releaseError='';
  try{
    for(const j of jobs.values()) if(j.state==='waiting'){
      const dir=jobDir(j.id),temporary=[]; let log,attentionPlan;
      const {sourceFrame}=j;
      const padded=sourceFrame&&(trimVideo(j.shot)||sourceFrame.width!==sourceFrame.renderWidth||sourceFrame.height!==sourceFrame.renderHeight);
      try{
        j.state='running';j.started=Date.now(); jobSave(j);
        const joining=j.shot.mode==='sequence';
        const resultFile=path.join(dir,j.shot.mode==='still'?'result.png':'result.mp4');
        const external=j.backend==='comfy';
        const renderFile=padded?path.join(dir,j.shot.mode==='still'?'render-grid.png':'render-grid.mp4'):resultFile;
        if(padded)temporary.push(renderFile);
        const raster=new AbortController();
        if(padded)current={id:j.id,cancel:()=>raster.abort()};
        const prepared=padded?await paddedInputs(j.shot,sourceFrame,dir,raster.signal,temporary):undefined;
        const s=renderShot(j.shot,sourceFrame);
        if(!external&&!joining)attentionPlan=attentionFor(s);
        const args=external?[]:joining?await joinArgs(j):makeArgs({...s,seed:j.seedUsed??s.seed},dir,prepared,attentionPlan);
        if(padded&&!external)args[args.length-1]=renderFile;
        const serving=!joining&&j.backend==='serve';
        const hud=!external&&!joining&&!serving&&j.progress==='steps'&&!trimVideo(s);
        if(hud)args.splice(1,0,'--preview','on');
        const dwdB=usesDwdB(s);
        const runtime=dwdB?dwdWindowExe:!external&&s.schedule===x2Schedule?x2Exe:runtimeFor(args);
        if(s.schedule===dwdSchedule){
          j.continuation=dwdB?'tela':'none';
          if(!dwdWindowed&&!s.presetSettings?.longBackend)j.continuationReason=dwdRuntimeHint;
        }
        if(!joining&&!external)j.runtime=runtime;
        if(prepared?.refs.size)j.referenceFrames=[...prepared.refs.keys()].map(id=>({id,width:sourceFrame.renderWidth,height:sourceFrame.renderHeight}));
        const checkpoint=args.indexOf('--checkpoint');
        if(checkpoint!==-1)j.checkpointFile=checkpointInfo(args[checkpoint+1]);
        j.args=args;jobSave(j);
        if(j.state==='cancelled')continue;
        log=fs.openSync(path.join(dir,'render.log'),'a');
        let code=0;
        if(external){
          const controller=new AbortController();
          current={id:j.id,cancel:()=>controller.abort()};
          const pending=path.join(dir,'comfy-output.part.mp4');
          try{
            await resident.stop();
            controller.signal.throwIfAborted();
            const dwd=s.schedule===dwdSchedule,long=s.schedule===longSchedule;
            const inputs=comfyInputs(s,prepared);
            j.checkpointFile=checkpointInfo(inputs.customWeights.files.model);
            const details=await comfy.render({id:j.id,shot:s,seed:j.seedUsed,...inputs,file:pending,
              signal:controller.signal,log:text=>fs.writeSync(log,text),onState:label=>{j.backendStage=label;}});
            const {stdout}=await exec('ffprobe',['-v','error','-show_streams','-of','json',pending],{windowsHide:true});
            const tracks=JSON.parse(stdout).streams;
            const video=tracks.find(t=>t.codec_type==='video');
            if(!video||video.width!==s.width||video.height!==s.height||(long?Number(video.nb_frames)<j.shot.frames:Number(video.nb_frames)!==j.shot.frames)||video.r_frame_rate!=='24/1')
              throw Error('ComfyUIの出力解像度・フレーム数が設定と一致しません。');
            if(j.shot.audio==='generate'&&!tracks.some(t=>t.codec_type==='audio'))throw Error('ComfyUIの出力に音声がありません。');
            controller.signal.throwIfAborted();
            fs.renameSync(pending,renderFile);
            const logText=fs.readFileSync(path.join(dir,'render.log'),'utf8');
            const attention=dwd?{solObserved:/BlockSparseAttention: sparse/i.test(logText),
              denseObserved:/BlockSparseAttention: dense/i.test(logText),kitchenFallback:/Attention backend .* is unavailable/i.test(logText)}
              :long?null:x2AttentionResult(x2AttentionFor(j.shot),logText);
            j.comfy={...details,attention,width:j.shot.width,height:j.shot.height,renderWidth:dwd||long?video.width:video.width/2,renderHeight:dwd||long?video.height:video.height/2,frames:long?j.shot.frames:Number(video.nb_frames),fps:24};
          }finally{
            if(!j.comfy||preferences.backend!=='serve')await comfy.stop();
            if(fs.existsSync(pending))fs.rmSync(pending);
          }
        }else if(serving){
          await comfy.stop();
          if(j.state==='cancelled')continue;
          const plan=servePlan(args,j.shot), controller=new AbortController();
          current={id:j.id,cancel:()=>controller.abort()};
          j.request=plan.body;j.args=['serve',...plan.options];jobSave(j);
          j.resident=await resident.render(plan,j.shot.engineConfig.modelRoot,controller.signal,
            line=>fs.writeSync(log,line+'\n'),label=>{j.backendStage=label;},runtime);
          j.args=j.resident.args;
        }else{
          if(!joining){await Promise.all([comfy.stop(),resident.stop()]);j.componentFiles=await snapshotComponents(runtime,args);jobSave(j);}
          if(j.state==='cancelled')continue;
          const child=spawn(joining?'ffmpeg':runtime,args,{cwd:root,windowsHide:true,stdio:['ignore',log,hud?'pipe':log],env:{...process.env,TELA_CACHE:cache,TELA_MODELS:j.shot.engineConfig?.modelRoot||models,TELA_PREVIEW_PROTO:'text'}});
          if(hud)captureHud(child.stderr,line=>fs.writeSync(log,line+'\n'),event=>{j.live=event;});
          current={id:j.id,cancel:()=>child.kill()};
          code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});
        }
        if(j.state!=='cancelled'){
          if(code!==0||!fs.statSync(renderFile,{throwIfNoEntry:false})?.size) throw Error('Tela exit '+code);
          if(sourceFrame){
            current={id:j.id,cancel:()=>raster.abort()};
            if(j.shot.mode==='still'){
              const {width,height,left,top}=sourceFrame;
              await exec('ffmpeg',['-nostdin','-v','error','-i',renderFile,'-vf','format=rgba,crop='+width+':'+height+':'+left+':'+top+':exact=1','-frames:v','1',resultFile],{windowsHide:true,signal:raster.signal});
            }else await finishSourceVideo(renderFile,resultFile,sourceFrame,j.shot,raster.signal);
            if(j.state==='cancelled')continue;
          }else if(!external&&s.schedule===x2Schedule){
            await finishSourceVideo(renderFile,resultFile,{width:s.width,height:s.height},j.shot,raster.signal);
          }
          j.state='done';
          if(j.exportDir){try{j.exported=copyOutput(j,dir,j.exportDir);}catch(e){j.exportError=e.message;}}
        }
      }catch(e){if(j.state!=='cancelled'){j.state='failed';j.error=e.message;}}
      finally{
        if(log!==undefined)fs.closeSync(log);
        for(const file of temporary)fs.rmSync(file,{force:true});
        if(sourceFrame&&j.state!=='done')fs.rmSync(path.join(dir,j.shot.mode==='still'?'result.png':'result.mp4'),{force:true});
        current=null;j.ended=Date.now();
        if(j.backend!=='comfy'&&j.shot.mode!=='sequence'){
          const report=logSample(j.id);
          j.observed=inspectRenderLog(report);
          if(trimVideo(j.shot))j.continuationReport=[...new Set(report.split(/\r?\n/).filter(line=>/^(context_window|dwd_windowed) /.test(line)))].join('\n');
          if(j.state==='done')j.componentFiles=snapshotLoggedComponents(j.resident?.componentFiles??j.componentFiles,report);
          if(j.resident){
            j.observed.model||=j.resident.model;j.observed.lora||=j.resident.lora;
            j.observed.gpu=j.resident.gpu;j.observed.renderMs=j.resident.result.wall_ms;
          }
          if(j.state==='done')j.attention=nativeAttentionResult(j.shot,report,j.observed.gpu,attentionPlan,j.resident?.version??j.observed.version);
        }
        jobSave(j);
      }
    }
  }finally{working=false;idleSince=Date.now();if(preferences.backend!=='serve')await Promise.all([resident.stop(),comfy.stop()]);else scheduleRelease();}
}
function serveFile(req,res,file,type){
  const stat=fs.statSync(file,{throwIfNoEntry:false});
  if(!stat?.isFile())fail('ファイルが見つかりません。',404);
  const size=stat.size; let start=0,end=size-1,status=200;
  if(req.headers.range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(!m||(!m[1]&&!m[2]))fail('Range',416);
    if(m[1]){start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
    else start=Math.max(0,size-Number(m[2]));
    if(start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return;}
    res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);status=206;
  }
  res.writeHead(status,{'Content-Length':size?end-start+1:0,'Content-Type':type,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'});
  if(!size||req.method==='HEAD')return res.end();
  const stream=fs.createReadStream(file,{start,end});res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
}
async function jsonBody(req){
  const chunks=[];let n=0;for await(const b of req){n+=b.length;if(n>8*1024**2)fail('データが大きすぎます。',413);chunks.push(b);}
  try{return JSON.parse(Buffer.concat(chunks));}catch{fail('JSON形式を確認してください。');}
}
function recentLogs(id){
  const file=path.join(jobDir(id),'render.log');
  if(!fs.existsSync(file))return '';
  const fd=fs.openSync(file,'r');
  try{const size=fs.fstatSync(fd).size, buf=Buffer.alloc(Math.min(size,14000));fs.readSync(fd,buf,0,buf.length,size-buf.length);return buf.toString('utf8').replace(/\x1b\[[0-9;?]*[a-zA-Z]/g,'');}finally{fs.closeSync(fd);}
}
function logSample(id){
  const file=path.join(jobDir(id),'render.log');
  if(!fs.existsSync(file))return '';
  const fd=fs.openSync(file,'r');
  try{const len=Math.min(fs.fstatSync(fd).size,16384),buf=Buffer.alloc(len);fs.readSync(fd,buf,0,len,0);return buf.toString('utf8')+'\n'+recentLogs(id);}finally{fs.closeSync(fd);}
}
function summary(j){
  let observed=j.observed;
  if(!observed&&j.backend!=='comfy'&&j.shot.mode!=='sequence'&&j.state!=='waiting'){
    if(j.state==='running')observed=inspectRenderLog(logSample(j.id));
    else{if(!evidence.has(j.id))evidence.set(j.id,inspectRenderLog(logSample(j.id)));observed=evidence.get(j.id);}
  }
  const s=j.shot;
  const dwd=s.schedule===dwdSchedule,x2=s.schedule===x2Schedule,oldComfy=j.backend==='comfy';
  const long=s.schedule===longSchedule, weights=dwd||x2||long?presetValues(s).weights??{}:{};
  const model=oldComfy?j.comfy?.weights.model??weights.model??(dwd?dwdModel:long?longModel:comfyWeights.model):dwd?weights.model||dwdNativeModel:x2?weights.model||comfyWeights.model:long?weights.model||longModel:s.model;
  const lora=oldComfy?j.comfy?.weights.adapter??weights.adapter??(dwd||long?dwdAdapter:comfyWeights.adapter):dwd?weights.adapter||s.engineConfig?.components?.['dwd-adapter']||dwdAdapter:x2?weights.adapter||comfyWeights.adapter:long?weights.adapter||dwdAdapter:s.lora;
  const continuation=long?longLabel(longBackendFor(s)):dwd?longLabel(j.continuation??'none'):undefined;
  return {id:j.id,backend:j.backend||'cli',checkpointFile:j.checkpointFile,continuation,continuationReason:j.continuationReason,continuationReport:j.continuationReport,backendStage:j.backendStage,shotId:s.id,projectId:s.projectId,name:s.name,customTitle:s.customTitle,copyCount:s.copyCount,mode:s.mode,state:j.state,created:j.created,started:j.started,ended:j.ended,error:j.error,model,lora,extraLoras:dwd&&!oldComfy?[]:s.extraLoras,strength:dwd&&!oldComfy?1:s.strength??1,frames:s.frames,width:j.comfy?.width??s.width,height:j.comfy?.height??s.height,steps:s.steps,seed:j.seedUsed,observed,live:j.live,exported:j.exported,exportError:j.exportError};
}
const server=http.createServer(async(req,res)=>{
  const reply=obj=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(obj));};
  try{
    if(req.headers.host!==host)fail('Host',403);
    const u=new URL(req.url,url), p=u.pathname, post=req.method==='POST';
    if(post&&(req.headers.origin!==url||req.headers['x-tela-studio']!=='1'))fail('Origin',403);
    if(!post&&!['GET','HEAD'].includes(req.method))fail('Method',405);
    res.setHeader('Cache-Control','no-store');
    if(!post&&p==='/api/config')return reply(configuration());
    if(!post&&p==='/api/resident'){
      const gpu=await gpuMemory();
      return reply({...residency(),gpu,idleMinutes:preferences.idleMinutes||0});
    }
    if(post&&p==='/api/resident/free')return reply(await freeResident('manual'));
    if(post&&p==='/api/pick'){
      const {kind,start}=await jsonBody(req),file=await pick(kind,start);
      return reply({path:file,bytes:kind==='model'?checkpointInfo(file)?.bytes:undefined});
    }
    if(post&&p==='/api/check-weight'){
      const data=await jsonBody(req);if(!path.isAbsolute(data.path||''))fail('絶対パスを指定してください。');
      const file=weight(models,'',data.path);
      return reply({path:file,bytes:checkpointInfo(file)?.bytes});
    }
    if(post&&p==='/api/scan'){
      const {folder}=await jsonBody(req),dir=directory(folder);
      const sizes={},groups={};
      for(const group of ['diffusion_models','loras','text_encoders','vae','adapters']){
        sizes[group]=Object.create(null);
        groups[group]=scan(dir,group,sizes[group]);
      }
      return reply({...groups,sizes});
    }
    if(post&&p==='/api/open-output'){await reveal(preferences.exportDir||outputs);return reply({ok:true});}
    if(post&&p==='/api/settings')return reply(savePreferences(await jsonBody(req)));
    if(!post&&p==='/api/doctor'){
      const {stdout}=await exec(exe,['doctor','--json','--models',directory(u.searchParams.get('folder')||preferences.modelRoot||models)],{cwd:root,windowsHide:true,env:{...process.env,TELA_CACHE:cache}});
      return reply(JSON.parse(stdout));
    }
    if(!post&&p==='/api/jobs')return reply([...jobs.values()].reverse().sort((a,b)=>b.created-a.created).map(summary));
    if(post&&p==='/api/sequence')return reply(sequence(await jsonBody(req)));
    if(post&&p==='/api/jobs')return reply(await enqueue(await jsonBody(req)));
    if(post&&p==='/api/compare-videos')return reply(await compareVideos(root,outputs,jobs,await jsonBody(req)));
    if(post&&p==='/api/media'){
      const name=path.basename(u.searchParams.get('name')||''), ext=path.extname(name).toLowerCase();
      if(!mime[ext])fail('対応する画像・動画・音声ファイルを選んでください。');
      const a={name,ext,id:randomUUID(),kind:mime[ext].split('/')[0]};
      const file=mediaPath(a);
      try{await pipeline(req,fs.createWriteStream(file,{flags:'wx'}));if(!fs.statSync(file).size)fail('素材が空です。');save(path.join(media,a.id+'.json'),a);}
      catch(e){fs.rmSync(file,{force:true});throw e;}
      assets.set(a.id,a);return reply(a);
    }
    const [,section,id,action]=p.split('/');
    if(post&&section==='media'&&action==='delete'){
      const a=lookup(id);
      const used=[...jobs.values()].filter(j=>[j.shot.first,j.shot.last,j.shot.sound,j.shot.mask,...(j.shot.refs||[])].includes(id));
      if(used.length)fail('生成履歴で使用中です。プロジェクトの素材棚から外せます。',409);
      // Removing the index first prevents a failed file operation leaving a selectable broken asset.
      const metadata=path.join(media,id+'.json');
      fs.renameSync(metadata,metadata+'.deleting');
      try{fs.unlinkSync(mediaPath(a));}catch(e){fs.renameSync(metadata+'.deleting',metadata);throw e;}
      assets.delete(id);fs.unlinkSync(metadata+'.deleting');return reply({ok:true});
    }
    if(!post&&section==='media'&&assets.has(id)){const a=lookup(id);return serveFile(req,res,mediaPath(a),mime[a.ext]);}
    if(section==='jobs'&&jobs.has(id)){
      const j=jobs.get(id);
      if(!post&&action==='filmstrip'&&j.state==='done'&&['fl','ref'].includes(j.shot.mode))return serveFile(req,res,await thumbnail(j,true),'image/jpeg');
      if(post&&action==='folder'){await reveal(j.exported&&fs.existsSync(j.exported)?path.dirname(j.exported):jobDir(id));return reply({ok:true});}
      if(!post&&action==='thumbnail'&&j.state==='done')return serveFile(req,res,await thumbnail(j),'image/jpeg');
      if(!post&&action==='details')return reply({comfy:j.comfy,componentHistory:j.backend==='comfy'||j.shot.mode==='sequence'?undefined:componentHistory(j,logSample(j.id)),shot:j.shot,requestedSize:j.requestedSize,referenceFrames:j.referenceFrames,attention:j.attention,sourceFrame:j.sourceFrame,geometry:j.geometry,runtime:j.runtime,args:j.args,request:j.request,residency:j.resident&&{reused:j.resident.reused,reloaded:j.resident.reloaded,startupMs:j.resident.startupMs,pid:j.resident.pid},sourceIds:j.sourceIds,...summary(j)});
      if(!post&&action==='log')return reply({text:recentLogs(id)});
      if(!post&&action==='result'&&j.state==='done')return serveFile(req,res,path.join(jobDir(id),j.shot.mode==='still'?'result.png':'result.mp4'),j.shot.mode==='still'?'image/png':'video/mp4');
      if(post&&action==='cancel'&&['running','waiting'].includes(j.state)){j.state='cancelled';if(current?.id===id)current.cancel();jobSave(j);return reply({ok:true});}
    }
    const files={'/':['index.html','text/html; charset=utf-8'],'/ui.js':['ui.js','text/javascript; charset=utf-8'],'/studio.css':['studio.css','text/css'],'/ez.css':['ez.css','text/css']};
    for(const f of ['timeline.js','editor.js','resolution.js','x2.js','dwd.js','continuation.js','presets.js','duration.js','locale.js','en.js','video-comparison.js'])files['/'+f]=[f,'text/javascript; charset=utf-8'];
    if(!post&&Object.hasOwn(files,p)){const [f,t]=files[p];return serveFile(req,res,path.join(studio,f),t);}
    fail('見つかりません。',404);
  }catch(e){if(!res.headersSent){res.statusCode=e.status||500;reply({error:e.message});}else res.destroy();}
});
server.on('error',e=>{console.error(e.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{console.log('Tela Studio  '+url+'   (Ctrl+C to stop)');
  for(const j of jobs.values())if(['running','waiting'].includes(j.state)){j.state='interrupted';jobSave(j);}
  if(process.argv.includes('--open')){const cmd=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler']:process.platform==='darwin'?['open']:['xdg-open'];const browser=spawn(cmd[0],[...cmd.slice(1),url],{windowsHide:true,stdio:'ignore'});browser.on('error',()=>console.log(url));browser.unref();}
});
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,async()=>{current?.cancel();server.close();await Promise.all([resident.stop(),comfy.stop()]);process.exit(0);});
process.on('exit',()=>{resident.worker?.child.kill();comfy.worker?.child.kill();});

