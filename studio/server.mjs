import {durationFrames,maxVideoFrames} from './duration.js';
import {compareVideos} from './server-video-comparison.mjs';
import {createJobHistory} from './job-history.mjs';
import {createInputCache} from './input-cache.mjs';
import {freemem} from 'node:os';
import {referenceOnly,anchorArgs,soundMode} from './shot-inputs.js';
import {createPromptAssistant,handOffTela} from './prompt-assist.mjs';
import {snapshotComponents,snapshotLoggedComponents,componentHistory} from './component-history.mjs';
import {dwdSchedule,dwdAdapter,dwdCheckpoint,dwdAdapterFor} from './dwd.js';
import {defaultVramBudget,explicitVramBudget,captureGenerationSettings,presets,presetValues,presetComponentFields,usesComponent,pausedPreset,scheduleFor,samplerFor,setSamplingSteps,samplingArgs,shiftFor,samplersWithHistory,renderPrompt,endpointImage} from './presets.js';
import {migrateX2Shot,x2Schedule,x2Weights} from './x2.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID,randomInt} from 'node:crypto';
import {inspectRenderLog,nativeAttentionResult,spectralResult,captureHud} from './render-log.mjs';
import {gpuQuery,monitorVram,readGpuRow} from './vram-monitor.mjs';
import {createInterface} from 'node:readline';
import {generatedAudioArgs,usesSpeechClarity} from './generated-audio.mjs';
import {accelerationArgs,accelerationDefaults} from './acceleration.js';
import {Resident,servePlan} from './resident.mjs';
import {historyVideoShot,historyVideoArgs} from './video-actions.js';
import {cliPreviewFilter} from './cli-preview.mjs';
import {historyVideoInfo,prepareHistoryVideo,finishHistoryVideo} from './history-media.mjs';
import {longSchedule,longBackendFor,longLabel,longWindowArgs} from './continuation.js';
import {pipeline} from 'node:stream/promises';
import {roles,scan,weight,directory,encoderBytes,pick,reveal,outputFile,publishOutput} from './files.mjs';
import {nativeArgs,encoderArgs} from './native-plan.mjs';
import {validateChain,linkedShot} from './native-options.js';
import {RuntimeSetup,runtimeDir,runtimeStatus,availableModels} from './setup.mjs';
import {vcRuntimeStatus,installVcRuntime} from './vc-runtime.mjs';
import {relocateModelLibrary,relocateModelPath} from './model-library.js';
import {sourceVideoFrame,outputCanvas,videoCanvas,videoGrid,videoAspectSource,videoGeometry,usesSteppe,steppeModelId} from './resolution.js';

const studio = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(studio);
const dataRoot=process.env.TELA_STUDIO_DATA_ROOT?path.resolve(process.env.TELA_STUDIO_DATA_ROOT):root;
const localPresetsFile=path.join(dataRoot,'studio-local-presets.json');
let localGenerationPresets=[];
if(fs.existsSync(localPresetsFile)){
  try{
    const entries=JSON.parse(fs.readFileSync(localPresetsFile,'utf8'));
    localGenerationPresets=entries.filter(p=>p&&typeof p.label==='string'&&p.settings&&typeof p.settings==='object');
  }catch(error){console.warn('Studio local presets:',error.message);}
}
const localModelDownloads=localGenerationPresets.flatMap(p=>typeof p.adapter==='string'?['adapters/'+p.adapter]:[]);
const setup=new RuntimeSetup(dataRoot,localModelDownloads);
const managedBin=(id,name)=>path.join(runtimeDir(dataRoot,id),'bin',name);
const inheritedPath=process.env.PATH||'';
function refreshMediaPath(){
  const dirs=[path.dirname(managedBin('ffmpeg','ffmpeg.exe')),path.join(root,'tools','ffmpeg','bin')];
  process.env.PATH=[...dirs.filter(d=>fs.existsSync(path.join(d,'ffmpeg.exe'))||fs.existsSync(path.join(d,'ffprobe.exe'))),inheritedPath].join(path.delimiter);
}
refreshMediaPath();
function mediaCommand(name){
  const windows=process.platform==='win32';
  const filename=windows?name+'.exe':name;
  const search=(process.env.PATH||'').split(path.delimiter);
  if(windows)search.unshift(process.cwd());
  for(const dir of search){
    const file=path.resolve(dir.replace(/^"|"$/g,''),filename);
    try{
      if(!fs.statSync(file).isFile())continue;
      fs.accessSync(file,fs.constants.X_OK);
      return file;
    }catch{ /* continue on PATH */ }
  }
  return filename;
}
async function mediaTools(){
  refreshMediaPath();
  const entries=await Promise.all(['ffmpeg','ffprobe'].map(async name=>{
    const file=mediaCommand(name);
    try{
      const {stdout}=await exec(file,['-version'],{windowsHide:true,timeout:4000});
      const dir=path.dirname(file);
      const source=!path.relative(dir,path.dirname(managedBin('ffmpeg',name+'.exe')))?'studio':
        !path.relative(dir,path.join(root,'tools','ffmpeg','bin'))?'portable':'path';
      const version=stdout.split(/\r?\n/,1)[0].match(/version (\S+)/)?.[1];
      return [name,{file,version,source}];
    }catch{return [name,null];}
  }));
  return Object.fromEntries(entries);
}
const media = path.join(dataRoot, 'media'), outputs = path.join(dataRoot, 'outputs'), jobStorage=path.join(dataRoot,'.jobs');
const models = process.env.TELA_MODELS || path.join(dataRoot, 'models');
const cache = path.join(dataRoot, 'cache');
const executable=process.platform==='win32'?'tela.exe':'tela';
const defaultEngine='tela063';
const cuda13Engine=defaultEngine+'-cu134';
const cuda128Engine=defaultEngine+'-cu128';
const defaultBackend='serve';
const nvfp4TextEncoder='qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors';
const exampleDir=path.join(root,'examples');
const exampleImage=path.join(exampleDir,'first-shot.webp');
const examplePrompt=path.join(exampleDir,'first-shot.txt');
const exampleAsset={id:'e8108355-1be9-4a33-b74c-30eca449cad8',name:'first-shot.webp',ext:'.webp',kind:'image'};
const newLibrary=!fs.existsSync(media);
for (const d of [media, outputs, jobStorage, cache,...(process.env.TELA_MODELS?[]:[models])]) fs.mkdirSync(d, {recursive:true});
const port = Number(process.env.TELA_STUDIO_PORT || 8876);
const host = '127.0.0.1:' + port;
const url = 'http://' + host;
const idPattern = /^[a-f0-9-]{36}$/;
const mime = {'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime'};
const assets = new Map(), jobs = new Map();
Object.assign(mime,{'.wav':'audio/wav','.mp3':'audio/mpeg','.flac':'audio/flac','.m4a':'audio/mp4','.ogg':'audio/ogg'});
let working = false, current = null;
const readJSON = file => JSON.parse(fs.readFileSync(file,'utf8'));
function save(file, value) {
  const tmp=file+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(value,null,2));
  // Windows readers can briefly lock a freshly written job. Preserve atomic
  // replacement and the order of successive state saves, even on a retry.
  for(let delay=10;;delay*=2){
    try{fs.renameSync(tmp,file);return;}
    catch(error){
      if(process.platform!=='win32'||delay>80||!['EPERM','EACCES','EBUSY'].includes(error.code))throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,delay);
    }
  }
}
if(newLibrary&&fs.existsSync(exampleImage)&&fs.existsSync(examplePrompt)){
  fs.copyFileSync(exampleImage,path.join(media,exampleAsset.id+exampleAsset.ext));
  save(path.join(media,exampleAsset.id+'.json'),exampleAsset);
}
function fail(message, status=400) { throw Object.assign(new Error(message),{status}); }
const legacyJobs=new Set();
const jobDir=id=>path.join(legacyJobs.has(id)?outputs:jobStorage,id);
const publishedPath=j=>j.outputName&&j.outputDir&&path.basename(j.outputName)===j.outputName?path.join(j.outputDir,j.outputName):null;
const resultPath=j=>publishedPath(j)??path.join(jobDir(j.id),outputFile(j));
function resultAvailable(j){
  try{return fs.statSync(resultPath(j),{throwIfNoEntry:false})?.isFile()===true;}
  catch{return false;}
}
const historyFeed=createJobHistory({jobs,resultPath,resultAvailable,summary});
function jobSave(j){
  historyFeed.invalidate(j);
  save(path.join(jobDir(j.id),'job.json'),j);
}
const exec = promisify(execFile);
const nativeBlackwell=await exec('nvidia-smi',['--query-gpu=index,uuid,compute_cap','--format=csv,noheader,nounits'],{windowsHide:true,timeout:2500})
  .then(({stdout})=>{
    const selected=process.env.CUDA_VISIBLE_DEVICES?.split(',')[0].trim();
    const devices=stdout.trim().split(/\r?\n/).map(line=>line.split(',').map(value=>value.trim()));
    const device=selected?devices.find(([index,uuid])=>index===selected||uuid?.startsWith(selected)):devices[0];
    return /^\d+\.\d+$/.test(device?.[2])?device[2].startsWith('12.'):null;
  }).catch(()=>null);
const driverCuda=await exec('nvidia-smi',[],{windowsHide:true,timeout:2500})
  .then(({stdout})=>/\bCUDA (?:UMD )?Version\s*:\s*(\d+\.\d+)/i.exec(stdout)?.[1]??null).catch(()=>null);
const autoCudaEngine=Number(driverCuda?.split('.')[0])>=13?cuda13Engine:cuda128Engine;
const engineChoices=[defaultEngine,cuda13Engine,cuda128Engine];
const resident=new Resident(runtimeFor(defaultEngine),root,cache);
function enginePackage(id){
  const selected=id===cuda13Engine||id===cuda128Engine?id:autoCudaEngine;
  return selected===cuda13Engine?defaultEngine:cuda128Engine;
}
function steppeRuntimeFor(engine,assets=runtimeStatus(dataRoot)){
  const dependency=enginePackage(engine),cuda=dependency===defaultEngine?'cu134':'cu128';
  const asset=assets.find(item=>item.id==='steppe0518-'+cuda);
  return {id:asset.id,exe:path.join(asset.directory,'bin',executable),version:asset.version,cuda,
    ready:asset.ready&&assets.some(item=>item.id===dependency&&item.ready),dependency};
}
let gpuSample=null,gpuPending=null,gpuNextRead=0,jobMonitor=null;
async function gpuMemory(){
  const live=jobMonitor?.current(gpuSample);
  if(live)return live;
  if(Date.now()<gpuNextRead)return gpuSample;
  if(!gpuPending){
    gpuPending=exec('nvidia-smi',gpuQuery,{windowsHide:true,timeout:2500})
      .then(({stdout})=>{
        const devices=stdout.trim().split(/\r?\n/).map(readGpuRow).filter(Boolean);
        if(!devices.length)throw Error('No GPU memory reading');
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
  if(!resultAvailable(j))fail('出力ファイルが見つかりません。',404);
  const key=j.id+(strip?'strip':'thumb'),base=strip?'filmstrip':'preview';
  const file=path.join(jobDir(j.id),base+'.jpg');
  if(fs.existsSync(file))return file;
  if(!thumbnails.has(key)){
    const tmp=path.join(jobDir(j.id),base+'-new.jpg');
    const source=resultPath(j);
    const filter=strip?'fps='+144/Math.max(j.shot.frames,1)+':start_time=0,scale=120:68:force_original_aspect_ratio=decrease,pad=120:68:(ow-iw)/2:(oh-ih)/2,tile=6x1':'scale=144:90:force_original_aspect_ratio=decrease';
    const task=exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-y','-i',source,'-frames:v','1','-vf',filter,'-q:v','6',tmp],{windowsHide:true})
      .then(()=>{fs.renameSync(tmp,file);return file;}).finally(()=>thumbnails.delete(key));
    thumbnails.set(key,task);
  }
  return thumbnails.get(key);
}
const settingsFile=path.join(dataRoot,'studio-settings.json');
let preferences=fs.existsSync(settingsFile)?readJSON(settingsFile):{modes:{}};
// Preserve a manual CUDA choice when migrating from the previous Windows packages.
if(typeof preferences.standardEngine==='string')
  preferences.standardEngine=preferences.standardEngine.replace(/^tela0518(?=-|$)/,defaultEngine);
if(!engineChoices.includes(preferences.standardEngine))preferences.standardEngine=defaultEngine;
try{preferences.budget=vramBudget(explicitVramBudget(preferences.budget));}
catch{preferences.budget=defaultVramBudget;}
let idleSince=null,releaseTimer=null,releaseDeadline=null,releaseError='';
function queueBusy(){
  return working||[...jobs.values()].some(j=>j.state==='waiting');
}
function residency(){
  const info=resident.status();
  return {...info,supportsUnload:true,promptAssist:assistant.status(),busy:queueBusy(),releaseAt:info.state==='loaded'?releaseDeadline:null,error:releaseError};
}
function clearReleaseTimer(){
  clearTimeout(releaseTimer);releaseTimer=null;releaseDeadline=null;
}
async function freeResident(reason,unload=false){
  if(queueBusy())fail('キューの完了後にVRAMを解放できます。',409);
  clearReleaseTimer();releaseError='';
  try{
    if(unload)await resident.stop();
    else await resident.release(reason);
    gpuNextRead=0;
  }
  catch(e){releaseError=e.message;throw e;}
  return residency();
}
function scheduleRelease(){
  clearReleaseTimer();
  if(!preferences.idleMinutes||(preferences.backend??defaultBackend)!=='serve'||idleSince===null||queueBusy()||residency().state!=='loaded')return;
  releaseDeadline=idleSince+preferences.idleMinutes*60000;
  const remaining=releaseDeadline-Date.now();
  releaseTimer=setTimeout(()=>{
    if(Date.now()<releaseDeadline){scheduleRelease();return;}
    if(!queueBusy())void freeResident('idle').catch(()=>{ /* exposed by the status API */ });
  },Math.max(0,Math.min(remaining,2147483647)));
  releaseTimer.unref();
}
const evidence=new Map();
let liveFrame=null; // One transient PNG for the single active render. Never write it to job.json.
const standardWindows=s=>['fl','ref'].includes(s.mode)&&s.chunked===true;
const trimVideo=s=>s.schedule===longSchedule||(standardWindows(s)&&longWindowArgs(s.frames,s.steps,s.windows).length>0);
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
  return {promptAssist:true,steppe:true,steppeMultipliers:true,accelerationDefaults,localGenerationPresets,canSaveGenerationPresets:true,canRemoveHistory:true,
    systemLocale:Intl.DateTimeFormat().resolvedOptions().locale,nativeBlackwell,models:checkpoints,loras,sizes,encoders:catalog('text_encoders'),vaes:catalog('vae'),assets:[...assets.values()],example,preferences,paths:{defaultModels:models,models:preferences.modelRoot||models,outputs,media}};
}
function outputFolder(settings){
  const root=settings.exportDir||outputs;
  return settings.outputMode==='subfolder'&&settings.outputSubfolder?path.join(root,settings.outputSubfolder):root;
}
function vramBudget(value){
  const budget=typeof value==='string'?value.trim().toLowerCase():null;
  if(!budget||['auto','0','off','none','undefined'].includes(budget))return 'auto';
  const match=/^((?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?)\s*(gb|gib|mb|mib)$/.exec(budget);
  if(!match||!Number.isFinite(Number(match[1]))||Number(match[1])<=0)fail('予算は12gb、7230mbなどの形式で入力してください。');
  return match[1]+match[2];
}
function savePreferences(value){
  // Keep legacy library settings only for projects saved before each shot stored its library.
  const budget=vramBudget(explicitVramBudget(value.budget,preferences.budget));
  const backend=value.backend??preferences.backend??defaultBackend;
  if(!['cli','serve'].includes(backend))fail('生成方式を確認してください。');
  const idleMinutes=integer(value.idleMinutes??preferences.idleMinutes??0,0,Math.floor((Number.MAX_SAFE_INTEGER-Date.now())/60000),'自動解放までの分数');
  const language=value.language??preferences.language??'auto';
  if(!['auto','en','ja'].includes(language))fail('表示言語を選んでください。');
  const outputMode=value.outputMode??preferences.outputMode??'direct';
  if(!['direct','subfolder'].includes(outputMode))fail('保存方法を選んでください。');
  const outputSubfolder=String(value.outputSubfolder??preferences.outputSubfolder??'').trim();
  if(outputMode==='subfolder'&&(!outputSubfolder||/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(outputSubfolder)||
    /^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(outputSubfolder)))fail('使用できるフォルダー名を入力してください。');
  const exportDir=value.exportDir===undefined?(preferences.exportDir??''):value.exportDir?directory(value.exportDir):'';
  const next={...preferences,language,backend,idleMinutes,budget,exportDir,outputMode,outputSubfolder,
    autosave:(value.autosave??preferences.autosave)!==false,progress:(value.progress??preferences.progress)==='log'?'log':'steps'};
  return writePreferences(next);
}
function writePreferences(next){
  save(settingsFile,next);preferences=next;scheduleRelease();
  if(next.backend==='cli'&&!working)void resident.stop();
  return next;
}
for (const file of fs.readdirSync(media).filter(f=>f.endsWith('.json'))) {
  const a = readJSON(path.join(media,file)); assets.set(a.id,a);
}
for(const parent of [jobStorage,outputs]){
  for(const id of fs.readdirSync(parent).filter(name=>idPattern.test(name))){
    if(jobs.has(id))continue;
    const file=path.join(parent,id,'job.json');
    if(!fs.existsSync(file))continue;
    const job=readJSON(file);
    if(job.id!==id)continue;
    if(parent===outputs)legacyJobs.add(id);
    jobs.set(id,job);
  }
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
let parkedWorker,parkTimer;
function expireParkedWorker(){
  clearTimeout(parkTimer);
  const worker=parkedWorker;
  if(!worker||worker!==resident.worker||resident.status().state!=='released'){parkedWorker=null;return;}
  parkTimer=setTimeout(()=>{
    if(parkedWorker!==worker||resident.worker!==worker||resident.status().state!=='released')return;
    if(queueBusy())return expireParkedWorker();
    parkedWorker=null;
    void resident.stop().catch(e=>{releaseError=e.message;});
  },120000);
  parkTimer.unref();
}
const assistant=createPromptAssistant({
  releaseTela:async options=>{
    const result=await handOffTela(resident,options,freemem);
    parkedWorker=result==='parked'?resident.worker:null;
    gpuNextRead=0;
    return result;
  },
  frame:async(id,signal,edge)=>{
    const asset=assets.get(id);
    if(asset?.kind!=='image')fail('lm-image');
    try{
      const {stdout}=await exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-i',mediaPath(asset),
        '-frames:v','1','-vf',"scale='min("+edge+",iw)':'min("+edge+",ih)':force_original_aspect_ratio=decrease",
        '-q:v','2','-f','image2pipe','-vcodec','mjpeg','pipe:1'],{windowsHide:true,encoding:'buffer',maxBuffer:8*1024**2,signal});
      if(stdout.length)return stdout;
    }catch{/* Do not expose a private file path or FFmpeg command in the browser. */}
    fail('lm-image');
  }
});
function completedOutput(id){
  const job=jobs.get(id);
  if(!job||job.state!=='done'||!resultAvailable(job))fail('生成結果が見つかりません。',404);
  return job;
}
function historyVideoFile(id){
  const job=completedOutput(id);
  if(!['fl','ref','sequence'].includes(job.shot.mode))fail('履歴の動画を選択してください。');
  return resultPath(job);
}
async function videoSource(id){
  const file=historyVideoFile(id);
  try{return await historyVideoInfo(mediaCommand('ffprobe'),file);}
  catch(error){
    if(!error.cmd)fail(error.message);
    fail('履歴の動画を読み込めません。保存先とFFprobeを確認してください。');
  }
}
async function previousFrame(id,signal){
  const job=completedOutput(id);
  if(job.shot.mode==='still')fail('動画の生成結果を選んでください。');
  const {name,mode,customTitle,copyCount}=job.shot;
  const a={id:randomUUID(),name:(name||'Shot')+' · Last Frame.png',kind:'image',ext:'.png',
    frameSource:{id,name,mode,customTitle,copyCount}};
  const file=mediaPath(a);
  try{
    // Reversing only the tail keeps memory bounded and selects the final decoded frame.
    try{
      await exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-sseof','-1','-i',resultPath(job),'-map','0:v:0','-vf','reverse','-frames:v','1',file],{windowsHide:true,signal});
    }catch(error){
      if(signal?.aborted||error.code==='ENOENT')throw error;
      fs.rmSync(file,{force:true});
    }
    if(!fs.statSync(file,{throwIfNoEntry:false})?.size){
      fs.rmSync(file,{force:true});
      await exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-i',resultPath(job),'-map','0:v:0','-f','image2','-update','1',file],{windowsHide:true,signal});
    }
    if(!fs.statSync(file,{throwIfNoEntry:false})?.size)fail('最終フレームを読み取れません。');
    signal?.throwIfAborted();
    save(path.join(media,a.id+'.json'),a);assets.set(a.id,a);
    return a;
  }catch(error){fs.rmSync(file,{force:true});throw error;}
}
function hasAudioTrack(file){
  return exec(mediaCommand('ffprobe'),['-v','error','-select_streams','a:0','-show_entries','stream=index','-of','csv=p=0',file],{windowsHide:true})
    .then(({stdout})=>Boolean(stdout.trim()));
}
const keepsSourceAudio=s=>s.mode!=='still'&&s.edit?.keepAudio===true;
const audioStreams=new Map();
async function guideHasAudio(id){
  const a=lookup(id);
  if(a.kind!=='video')return false;
  if(!audioStreams.has(id)){
    const check=hasAudioTrack(mediaPath(a)).catch(error=>{audioStreams.delete(id);throw error;});
    audioStreams.set(id,check);
  }
  return audioStreams.get(id);
}
function performanceArgs(settings={}){
  const args=[];
  if(settings.qkvChunk!==undefined&&settings.qkvChunk!==''){
    const value=String(settings.qkvChunk).trim().toLowerCase(),rows=Number(value);
    if(!['off','auto'].includes(value)&&(!Number.isSafeInteger(rows)||rows<=0||rows%64!==0))
      fail('QKV分割の行数は64の正の倍数で指定してください。');
    args.push('--qkv-chunk',Number.isFinite(rows)?String(rows):value);
  }
  for(const [key,flag,pattern] of [
    ['refCache','--ref-cache',/^(?:off|auto|dna(?::\d+(?:,\d+)*)?)$/],
    ['stepCache','--step-cache',/^(?:off|reuse|tea|taylor|reuse\+tea|reuse\+taylor|liteca)$/],
    ['cudaGraph','--cuda-graph',/^(?:off|on|auto)$/]
  ])if(settings[key]){
    if(typeof settings[key]!=='string'||!pattern.test(settings[key]))fail('高速化設定を確認してください。');
    args.push(flag,settings[key]);
  }
  if(settings.stepCacheThreshold!==undefined){
    if(!Number.isFinite(settings.stepCacheThreshold)||settings.stepCacheThreshold<0)fail('Step Cacheのしきい値を確認してください。');
    args.push('--step-cache-thresh',String(settings.stepCacheThreshold));
  }
  if(settings.gpuLimit!==undefined&&settings.gpuLimit!==''){
    const value=String(settings.gpuLimit).trim().toLowerCase().replace(/(\d)\s*%$/,'$1');
    if(!/^(?:auto|off|[1-9]\d|100)$/.test(value))
      fail('GPU負荷上限は10〜100、auto、offのいずれかを指定してください。');
    args.push('--gpu-limit',value);
  }
  if(settings.ramBudget)args.push('--ram-budget',vramBudget(settings.ramBudget));
  return args;
}
async function bakeRefMod({ids,name,modelRoot,megapixels}){
  const library=directory(modelRoot||preferences.modelRoot||models);
  if(!Array.isArray(ids)||!ids.length||ids.length>256||typeof name!=='string'||!name.trim())
    fail('RefModの名前と素材を指定してください。');
  const sources=ids.map(lookup);
  if(megapixels!=null&&(!Number.isFinite(megapixels)||megapixels<=0))fail('画素数は正の値を入力してください。');
  if(assistant.blocks())fail('lm-release',409);
  if(working||assistant.status().stage!=='idle')fail('生成が終わってからRefModを作成してください。',409);
  const engine=runtimeFor(preferences.standardEngine);
  if(!fs.statSync(engine,{throwIfNoEntry:false})?.isFile())fail('Telaエンジンをセットアップしてください。');
  working=true;clearReleaseTimer();
  const controller=new AbortController();
  current={cancel:()=>controller.abort()};
  const folder=path.join(library,'refmods');
  const display=name.trim(),stem=display.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,100);
  const file=stem+'-'+randomUUID().slice(0,8)+'.safetensors', target=path.join(folder,file);
  const work=path.join(folder,'studio-'+randomUUID()+'.tmp.safetensors');
  try{
    await resident.stop();
    fs.mkdirSync(folder,{recursive:true});
    const args=['refmod','--models',library,'--name',display,...sources.flatMap(a=>['--ref',mediaPath(a)])];
    if(megapixels!=null)args.push('--size',megapixels+'mp');
    await exec(engine,[...args,'-o',work],{cwd:root,env:runtimeEnv(engine),windowsHide:true,signal:controller.signal});
    if(!fs.statSync(work,{throwIfNoEntry:false})?.size)throw Error('RefModファイルを保存できませんでした。');
    fs.renameSync(work,target);
    return {file,bytes:fs.statSync(target).size};
  }finally{
    fs.rmSync(work,{force:true});
    current=null;working=false;void run();
  }
}
function integer(value,min,max,label) {
  if (!Number.isSafeInteger(value)||value<min||value>max) fail(label+'の値を確認してください。');
  return value;
}
function renderSeed(value){
  const raw=value==null?'':typeof value==='number'&&Number.isSafeInteger(value)||typeof value==='string'?String(value).trim().toLowerCase():null;
  if(raw===''||raw==='-1'||raw==='random')return -1;
  const digits=raw?.replace(/^0+(?=[0-9])/,'');
  if(!digits||!/^[0-9]{1,20}$/.test(digits)||BigInt(digits)>0xffffffffffffffffn)fail('シードの値を確認してください。');
  const number=Number(digits);
  return Number.isSafeInteger(number)?number:digits;
}
function adapterWeight(library,name){
  const group=fs.statSync(path.resolve(library,'adapters',name),{throwIfNoEntry:false})?.isFile()?'adapters':'loras';
  return weight(library,group,name);
}
function runtimeFor(engine){return managedBin(enginePackage(engine),executable);}
function runtimeEnv(runtime,feature){
  const officialBins=[defaultEngine,cuda128Engine].map(id=>path.dirname(managedBin(id,executable)));
  const selectedBin=feature?path.dirname(managedBin(feature.dependency,executable)):path.dirname(runtime);
  const privateBins=new Set(officialBins.map(bin=>bin.toLowerCase()));
  const inherited=(process.env.PATH||'').split(path.delimiter).filter(dir=>dir&&
    !privateBins.has(path.resolve(dir.replace(/^"|"$/g,'')).toLowerCase()));
  return {...process.env,PATH:[selectedBin,...inherited].join(path.delimiter)};
}
async function engineDoctor(runtime,library,feature){
  try{
    const {stdout}=await exec(runtime,['doctor','--json','--models',library],{
      cwd:root,windowsHide:true,timeout:10000,env:{...runtimeEnv(runtime,feature),TELA_CACHE:cache}
    });
    return JSON.parse(stdout);
  }catch(error){
    // Doctor uses status 1 for findings such as an empty model folder.
    if(error.code===1&&error.stdout?.trimStart().startsWith('{')){
      const report=JSON.parse(error.stdout);
      if(report.ok===false&&report.media)return report;
    }
    throw error;
  }
}
function makeArgs(s,dir,prepared={}) {
  if (!['fl','ref','still'].includes(s.mode)) fail('生成モードを選んでください。');
  const library=s.engineConfig?.modelRoot||preferences.modelRoot||models;
  const dwd=s.schedule===dwdSchedule,long=s.schedule===longSchedule;
  if(dwd&&s.mode==='still'||long&&s.mode!=='fl')fail('このスケジュールは動画用です。');
  const preset=dwd||long?presetValues(s):null;
  const selected=preset?.weights??{};
  const model=dwd?dwdCheckpoint(s):long?selected.model||s.model:s.model;
  if(!model)fail('使用モデルを選んでください。');
  const checkpoint=weight(library,'diffusion_models',model);
  const {width,height}=s;
  for (const n of [width,height]) if(integer(n,32,16384,'解像度')%32) fail('幅と高さは32の倍数で指定してください。');
  integer(s.steps,1,2147483647,'ステップ数');
  if(s.mode!=='still') {integer(s.frames,5,maxVideoFrames,'フレーム数'); if((s.frames-5)%17) fail('フレーム数は5、22、39…から選んでください。');}
  if(!Array.isArray(s.refs)) fail('参照素材を確認してください。');
  const refs=s.refs.map(lookup);
  if(s.mode==='still'&&refs.some(a=>a.kind!=='image'))fail('静止画の参照素材には画像を指定してください。');
  if(s.mode!=='still'&&!['generate','none','forced','external'].includes(s.audio)) fail('音声設定を確認してください。');
  if(s.mode!=='still'&&s.audio==='forced'&&!refs.some(a=>a.kind==='video'||a.kind==='audio'))fail('参照素材の音声を使うには動画か音声を配置してください。');
  let audio,audioSource;
  try{audio=soundMode(s);}catch(error){fail(error.message);}
  if(s.mode!=='still'&&s.audio==='external'){
    const asset=assets.get(s.sound);
    if(!asset||!['audio','video'].includes(asset.kind))fail('音声に使う動画または音声ファイルを1件選んでください。');
    audioSource=prepared.audio||mediaPath(asset);
  }
  const windowArgs=(long&&longBackendFor(s)==='tela')||standardWindows(s)?longWindowArgs(s.frames,s.steps,s.windows):[];
  const sampler=samplerFor(s),{videoShift,audioShift}=shiftFor(s),cfg=s.cfg??1;
  if(typeof sampler!=='string'||!sampler.trim()||![videoShift,audioShift].every(n=>Number.isFinite(n)&&n>0))fail('サンプラーとShiftの値を確認してください。');
  if(!Number.isFinite(cfg))fail('CFGを確認してください。');
  if(dwd&&cfg>1)fail('DWD 1.5ではCFGを1以下にしてください。');
  if(dwd&&windowArgs.length)
    fail('DWD 1.5は単一パスに対応します。区間の継ぎ目補正をオフにしてください。');
  if(windowArgs.length){
    if(cfg>1)fail('区間の継ぎ目補正を使うにはCFGを1以下にしてください。現在のCFGを使う場合は区間の継ぎ目補正をオフにしてください。');
    const [blend,seq]=windowArgs[windowArgs.indexOf('--window-blend')+1].split(':');
    const averagedTail=blend==='average'||blend==='auto'&&refs.some(a=>a.kind==='video')||
      blend==='warmup'&&(Number(seq)>0?Number(seq)<s.steps:s.steps>1);
    if(samplersWithHistory.has(sampler)&&averagedTail)
      fail('複数ステップのこのサンプラーで区間をつなぐには、継ぎ方をPinにしてください。');
    if(s.mode==='ref'&&(['codec','pcrg'].includes(s.refTokens)||s.mask)&&refs.some(a=>a.kind==='video'))
      fail('ガイド動画で区間の継ぎ目補正を使うには、参照トークンを「すべて」にして参照マスクを外してください。現在の参照設定を使う場合は区間の継ぎ目補正をオフにしてください。');
  }
  // Tela aligns the final window to the requested length. --last-frame uses that final frame.
  const args=['render','--models',library,'--checkpoint',checkpoint,'--lora','none','--sampler',sampler,'--cfg',String(cfg),'--size',width+'x'+height,'--frames',String(s.mode==='still'?1:s.frames),'--seed',String(s.seed),'--vram-budget',vramBudget(explicitVramBudget(s.budget,preferences.budget)),'--audio',audio];
  if(audioSource)args.push('--audio',audioSource);
  args.push(...windowArgs);
  try{args.push(...anchorArgs(s,windowArgs.length>0));}catch(error){fail(error.message);}
  try{args.push(...accelerationArgs(s,sampler,windowArgs.length>0));}
  catch(error){fail(error.message);}
  args.push(...performanceArgs(s.performance));
  try{args.push(...nativeArgs(s,library,refs,lookup,mediaPath,windowArgs.length>0));}
  catch(error){fail(error.message);}
  if(long){
    if(!Number.isFinite(selected.adapterStrength??1))fail('LoRAの強度・適用方式を確認してください。');
    args.push('--lora',adapterWeight(library,selected.adapter||dwdAdapter)+':'+(selected.adapterStrength??1)+':fold');
  }
  if((dwd||long)&&/int8/i.test(path.basename(checkpoint)))args.push('--quant','dit=int8');
  if(s.attentionPrecision==='int8'||long&&s.attentionPrecision!=='fp4')args.push('--quant','attn-dense=int8');
  if(s.attentionPrecision==='fp4')args.push('--quant','attn=fp4');
  const loras=(long?[]:[{file:s.lora,strength:s.strength,method:s.method},...(s.extraLoras||[])]).filter(l=>l.file);
  if(s.mode==='ref'&&s.refTokens==='codec'){
    const referenceLoras=loras.filter(l=>l.method==='ref');
    if(s.codecLora){
      const selected=weight(library,'loras',s.codecLora);
      if(!referenceLoras.length)loras.push({file:selected,strength:1,method:'ref'});
      else if(!referenceLoras.some(l=>fs.realpathSync(weight(library,'loras',l.file))===fs.realpathSync(selected)))
        fail('CodecOPSD用の参照LoRAを1つ選択してください。');
    }else if(!referenceLoras.length){
      const candidates=scan(library,'loras').filter(file=>path.basename(file).toLowerCase()==='codecopsd_minimax_h3_ref2va.safetensors');
      if(candidates.length===1)loras.push({file:candidates[0],strength:1,method:'ref'});
    }
    const effective=loras.filter(l=>l.method==='ref');
    if(effective.length!==1||(effective[0].strength??1)<=0)fail('CodecOPSD用の参照LoRAを1つ選択してください。');
  }
  for(const l of loras){
    const strength=l.strength??1,method=l.method||'branch';
    if(!Number.isFinite(strength)||!['branch','fold','ref'].includes(method))fail('LoRAの強度・適用方式を確認してください。');
    args.push('--lora',weight(library,'loras',l.file)+':'+strength+':'+method);
  }
  if(s.mode!=='still'||s.videoShift!=null||s.audioShift!=null)args.push('--shift',videoShift+'/'+audioShift);
  if(s.schedule==='beta57'&&s.mode==='still')fail('Beta57は動画用です。');
  args.push(...samplingArgs(s));
  if(s.negative?.trim())args.push('--prompt-neg','@'+path.join(dir,'negative.txt'));
  if(s.mode==='ref'&&s.refTokens&&s.refTokens!=='full'){
    if(!['codec','pcrg'].includes(s.refTokens))fail('参照トークン設定を確認してください。');
    args.push('--ref-tokens',s.refTokens);
    if(s.mask){const a=lookup(s.mask);if(a.kind==='audio')fail('画像か動画のマスクを選んでください。');args.push('--ref-mask',mediaPath(a));}
  }else if(s.mode==='ref'&&s.mask)fail('参照マスクにはCodecまたはPCRGを選んでください。');
  if(s.mode!=='still'){
    for(const [key,flag] of [['first','--first-frame'],['last','--last-frame']]) if(endpointImage(s,key)) {
      // Preflight a queued link before its source video exists. This marker
      // cannot be supplied via JSON. The real run resolves the extracted PNG.
      if(key==='first'&&prepared.chainPreview)continue;
      const a=lookup(endpointImage(s,key)); if(a.kind!=='image') fail('開始・終了には画像を選んでください。');
      args.push(flag,prepared[key]||mediaPath(a));
    }
  }
  const pins=[];
  for(const a of s.mode==='fl'?[]:refs){
    if(audioSource&&a.id===s.sound&&a.kind==='audio')continue;
    const mp=s.refMegapixels?.[a.id];
    if(mp!=null&&(!Number.isFinite(mp)||mp<=0))fail('参照解像度を確認してください。');
    const scope=s.chunked?s.refWindows?.[a.id]:'';
    if(scope&&(a.kind==='audio'||typeof scope!=='string'||!/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(scope)))fail('参照素材の区間番号を確認してください。');
    const promptOnly=a.kind!=='audio'&&referenceOnly(s,a.id);
    args.push('--ref',(prepared.refs?.get(a.id)??(mediaPath(a)+(mp?':'+mp+'mp':'')))+(scope?':w'+scope:'')+(promptOnly?':prompt':''));
    if(a.kind==='image')pins.push('none');
  }
  const keyframes=s.keyframes??[],usedFrames=new Set();
  if(!Array.isArray(keyframes)||keyframes.length&&s.mode==='still')fail('中間キーフレームは動画用です。');
  for(const {id,frame} of keyframes){
    const a=lookup(id);
    if(a.kind!=='image'||!Number.isSafeInteger(frame)||frame<0||frame>=s.frames||usedFrames.has(frame)||frame===0&&endpointImage(s,'first')||frame===s.frames-1&&endpointImage(s,'last'))
      fail('中間キーフレームの画像とフレーム位置を確認してください。');
    usedFrames.add(frame);
    args.push('--ref',prepared.keyframes?.get(id)||mediaPath(a));
    pins.push(String(frame));
  }
  if(keyframes.length)args.push('--pins',pins.join(','));
  if(s.refmods!==undefined&&!Array.isArray(s.refmods))fail('RefModの設定を確認してください。');
  for(const {file,strength=1,copies=1} of s.refmods||[]){
    if(!Number.isFinite(strength)||strength<0||strength>1||!Number.isInteger(copies)||copies<1||copies>10)
      fail('RefModの強度と複製数を確認してください。');
    args.push('--refmod',weight(library,'refmods',file)+':'+strength+':'+copies);
  }
  if(s.edit){
    const {source,mask,denoise=.65,facefix=false}=s.edit,job=completedOutput(source),asset=lookup(mask);
    if(!['image','video'].includes(asset.kind)||s.mode==='still'&&(job.shot.mode!=='still'||asset.kind!=='image')||
       s.mode!=='still'&&job.shot.mode==='still'||!Number.isFinite(denoise)||denoise<0||denoise>1)
      fail('部分再生成の素材と強度を確認してください。');
    if(usesSteppe(s)||facefix&&(endpointImage(s,'first')||endpointImage(s,'last')||keyframes.length))
      fail('部分再生成のSteppe、またはFaceFixのキーフレームをオフにしてください。');
    args.push('--canvas',resultPath(job),'--mask',mediaPath(asset),'--denoise',String(denoise));
    if(facefix)args.push('--facefix','on');
  }
  if(s.videoAction)args.push(...historyVideoArgs(s.videoAction,prepared.historyVideo||historyVideoFile(s.videoAction.source)));
  const components={...(s.engineConfig?.components??preferences.components)};
  if(components.videoVae){
    components['video-vae']=components.videoVae;
    components['video-vae-decode']=components.videoVae;
  }
  if(dwd||long){
    for(const [role,field] of Object.entries(presetComponentFields))if(selected[field])components[role]=selected[field];
  }
  if(dwd)args.push('--dwd-adapter',adapterWeight(library,dwdAdapterFor(s)));
  const encoders=path.join(library,'text_encoders');
  if(nativeBlackwell!==false&&!components['text-encoder']&&fs.existsSync(runtimeFor(s.engineConfig?.standardEngine))&&
      fs.statSync(path.join(encoders,nvfp4TextEncoder),{throwIfNoEntry:false})?.isFile()){
    components['text-encoder']=nvfp4TextEncoder;
  }
  for(const [key,group] of Object.entries(roles))if(key!=='dwd-adapter'&&components[key]&&usesComponent(s,key)){
    const file=weight(library,group,components[key]);
    args.push('--'+key,file);
    if(key==='text-encoder'){
      const plato=components['plato-key'];
      try{args.push(...encoderArgs(file,plato&&weight(library,'plato_keys',plato)));}
      catch(error){fail(error.message);}
    }
  }
  if(s.mode==='still'){if(!components['image-vae'])args.push('--image-vae','auto');}
  else if(!dwd&&!components['video-vae-decode']&&!components['video-vae'])args.push('--quant','vae-video-dec=int8');
  if(s.mode!=='still'){integer(s.crf??16,0,51,'CRF');args.push('--crf',String(s.crf??16));}
  // Tela rejects an empty argument and strips whitespace from @files. A literal space supplies no prompt text.
  const prompt=renderPrompt(s).trim()?'@'+path.join(dir,'prompt.txt'):' ';
  return [...args,'--prompt',prompt,'-o',path.join(dir,s.mode==='still'?'result.png':'result.mp4')];
}
const inputCache=createInputCache();
async function mediaDimensions(a,signal){
  const file=mediaPath(a);
  return inputCache.dimensions(file,signal,()=>probeDimensions(file,signal));
}
async function probeDimensions(file,signal){
  const {stdout}=await exec(mediaCommand('ffprobe'),['-v','error','-select_streams','v:0','-show_entries','stream=width,height,sample_aspect_ratio:stream_side_data=rotation','-of','json',file],{windowsHide:true,signal});
  const video=JSON.parse(stdout).streams[0];
  if(!video)fail('素材の幅と高さを読み取れません。');
  const rotation=video.side_data_list?.find(item=>Number.isFinite(item.rotation))?.rotation??0;
  const [sarWidth,sarHeight]=String(video.sample_aspect_ratio??'1:1').split(':').map(Number);
  const displayWidth=sarWidth>0&&sarHeight>0?Math.round(video.width*sarWidth/sarHeight):video.width;
  return Math.abs(rotation)%180===90?[video.height,displayWidth]:[displayWidth,video.height];
}
async function planSourceFrame(s,dimensionReads,previous){
  if(s.mode==='still'){
    const frame=outputCanvas(s.width,s.height,32,false);
    return frame.renderWidth!==frame.width||frame.renderHeight!==frame.height?frame:null;
  }
  if(!['fl','ref'].includes(s.mode))return null;
  const grid=videoGrid(s);
  if(previous&&s.followRatio&&(!s.ratioAsset||s.ratioAsset===s.first)){
    const {width,height}=previous.shot;
    const frame=sourceVideoFrame(width,height,s.megapixels,grid);
    Object.assign(s,{width:frame.width,height:frame.height,aspect:{width,height}});
    return frame;
  }
  const a=s.followRatio&&assets.get(videoAspectSource(s,assets));
  if(!a){
    const frame=videoCanvas(s.width,s.height,grid);
    Object.assign(s,{width:frame.width,height:frame.height});
    return usesSteppe(s)||trimVideo(s)||frame.renderWidth!==frame.width||frame.renderHeight!==frame.height?frame:null;
  }
  if(!dimensionReads.has(a.id))dimensionReads.set(a.id,mediaDimensions(a));
  const [width,height]=await dimensionReads.get(a.id);
  const frame=sourceVideoFrame(width,height,s.megapixels,grid);
  Object.assign(s,{width:frame.width,height:frame.height,aspect:{id:a.id,width,height}});
  return frame;
}
function renderShot(s,frame,geometry){
  if(s.videoAction)s={...s,frames:s.videoAction.renderFrames};
  if(geometry?.input){
    const {width,height}=geometry;
    return {...s,width,height};
  }
  return frame?{...s,width:frame.renderWidth,height:frame.renderHeight}:s;
}
async function paddedInputs(s,frame,dir,signal,temporary){
  const prepared={refs:new Map(),reused:0};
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
    const input=mediaPath(asset),ffmpeg=mediaCommand('ffmpeg');
    const convert=()=>exec(ffmpeg,['-nostdin','-v','error','-i',input,'-vf',filter,'-frames:v','1',file],{windowsHide:true,signal});
    if(asset.kind!=='image')await convert();
    else if(await inputCache.prepare(input,ffmpeg+'\0'+filter,file,signal,convert))prepared.reused++;
    return file;
  }
  for(const key of ['first','last'])if(endpointImage(s,key))prepared[key]=await prepare(lookup(endpointImage(s,key)),'render-'+key);
  if(s.keyframes?.length){
    prepared.keyframes=new Map();
    for(const {id} of s.keyframes)if(!prepared.keyframes.has(id))prepared.keyframes.set(id,await prepare(lookup(id),'render-pin-'+prepared.keyframes.size));
  }
  if(s.mode==='ref'){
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
function outputSar(frame,s){
  if(s.videoAction)return s.videoAction.sar;
  return frame&&trimVideo(s)&&s.followRatio&&s.aspect
    ?s.aspect.width*frame.height/(s.aspect.height*frame.width):1;
}
async function finishSourceVideo(input,output,frame,s,signal,soundtrack){
  const {width,height}=frame??s;
  const long=frame&&trimVideo(s);
  const sar=outputSar(frame,s);
  if(input!==output){
    const crop=frame?.crop??frame,filters=[];
    if(crop&&(long||crop.width!==frame.renderWidth||crop.height!==frame.renderHeight)){
      filters.push('crop='+crop.width+':'+crop.height+':'+crop.left+':'+crop.top+':exact=1');
    }
    if(crop&&(crop.width!==width||crop.height!==height)){
      filters.push('scale='+width+':'+height+':flags=lanczos:force_original_aspect_ratio=increase:force_divisible_by=2',
        'crop='+width+':'+height+':exact=1');
    }
    if(filters.length)filters.push('setsar='+sar+':max=65535');
    if(long)filters.push('trim=end_frame='+s.frames,'setpts=PTS-STARTPTS');
    const videoArgs=filters.length?[
      '-vf',filters.join(','),
      '-c:v','libx264','-crf',String(s.crf??16),'-pix_fmt','yuv420p'
    ]:['-c:v','copy'];
    const durationArgs=long||!soundtrack&&usesSpeechClarity(s)?['-t',(s.frames/24).toFixed(6)]:[];
    // Keep the original soundtrack independent of the model's audio conditioning.
    const audioInputs=soundtrack?['-i',soundtrack]:[];
    const audioArgs=soundtrack?['-map','1:a:0','-c:a','copy']:['-map','0:a:0?',...generatedAudioArgs(s)];
    await exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-i',input,...audioInputs,'-map','0:v:0',
      ...durationArgs,...videoArgs,...audioArgs,'-movflags','+faststart',output],
      {windowsHide:true,signal});
  }
}
async function validateVideoOutput(file,frame,s,signal){
  const probe=(args)=>exec(mediaCommand('ffprobe'),['-v','error',...args,'-of','json',file],{windowsHide:true,signal})
    .then(({stdout})=>JSON.parse(stdout).streams);
  const streams=await probe(['-show_streams']);
  const video=streams.find(stream=>stream.codec_type==='video'&&!stream.disposition?.attached_pic);
  const {width,height}=frame??s;
  const ratio=value=>{const [num,den]=String(value??'').split(/[/:]/).map(Number);return num/den;};
  const sar=ratio(video?.sample_aspect_ratio);
  const fps=ratio(video?.avg_frame_rate)||ratio(video?.r_frame_rate);
  let count=Number(video?.nb_frames);
  if(video&&!Number.isSafeInteger(count))
    count=Number((await probe(['-select_streams',String(video.index),'-count_frames','-show_entries','stream=nb_read_frames']))[0]?.nb_read_frames);
  if(video?.width!==width||video.height!==height||count!==s.frames||
    !(Math.abs((sar||1)-outputSar(frame,s))<.00005)||!(Math.abs(fps-24)<.01))
    fail('生成動画の寸法、フレーム数、またはフレームレートが設定と一致しません。');
  const hasAudio=streams.some(stream=>stream.codec_type==='audio');
  if(!hasAudio&&(keepsSourceAudio(s)||s.audio!=='none'))fail('生成動画に音声がありません。');
  if(hasAudio&&!keepsSourceAudio(s)&&s.audio==='none')fail('音声なしの設定ですが、生成動画に音声が含まれています。');
}
function renderRequest(raw){
  const s={...migrateX2Shot(raw)};
  s.budget=vramBudget(explicitVramBudget(s.budget,preferences.budget));
  if(usesSteppe(s)&&s.schedule===dwdSchedule)fail('Steppe 2倍には対応するTelaの動画VAE生成が必要です。');
  s.seed=renderSeed(s.seed);
  s.prompt??='';
  if(typeof s.prompt!=='string')fail('プロンプトは文字列で指定してください。');
  if(s.windowPrompt!==undefined&&typeof s.windowPrompt!=='string')fail('プロンプトは文字列で指定してください。');
  if(pausedPreset(s))fail('この旧生成方式は保留中です。');
  try{setSamplingSteps(s,s.steps);}catch(error){fail(error.message);}
  if(s.mode!=='still'&&s.requestedSeconds!=null){
    const frames=durationFrames(s.requestedSeconds);
    if(frames===null)fail('有効な秒数を入力してください。');
    s.frames=frames;
  }
  return s;
}
async function enqueue(shots,chain) {
  if(chain){
    try{validateChain(shots,chain.links);}catch(error){fail(error.message);}
  }
  if(!Array.isArray(shots)||!shots.length) fail('ショットを追加してください。');
  const dimensionReads=new Map();
  const codecChecks=new Map(),soundtrackChecks=new Map();
  const selectedEngine=preferences.standardEngine||defaultEngine;
  const standardEngine=selectedEngine===defaultEngine?autoCudaEngine:selectedEngine;
  const outputDir=outputFolder(preferences);
  const steppe=steppeRuntimeFor(standardEngine);
  const plans=[];
  async function plan(raw,index){
    const previous=chain?.links[index]?await plans[index-1]:null;
    if(raw.videoAction){
      const source=await videoSource(raw.videoAction.source);
      try{raw=historyVideoShot(raw,source);}catch(error){fail(error.message);}
    }
    const s=relocateModelLibrary(renderRequest(raw),preferences.retiredModelRoots,models);
    s.engineConfig=s.engineConfig?{modelRoot:directory(s.engineConfig.modelRoot),components:{...s.engineConfig.components}}:{modelRoot:preferences.modelRoot||models,components:{...preferences.components}};
    s.engineConfig.standardEngine=standardEngine;
    if(usesSteppe(s)&&!steppe.ready)fail('現在のCUDAビルドに対応するSteppeエンジンをセットアップしてください。');
    const id=randomUUID();
    const requestedSize={width:s.width,height:s.height};
    const sourceFrame=await planSourceFrame(s,dimensionReads,previous);
    if(previous){
      // Replace only the queued copy. Leave the project and any explicit
      // starting frame on the timeline untouched.
      if(s.ratioAsset===s.first)delete s.ratioAsset;
      delete s.first;
      delete s.firstForRef;
    }
    let geometry;
    try{if(s.mode!=='still')geometry=videoGeometry(s.videoAction?{...s,frames:s.videoAction.renderFrames}:s,sourceFrame);}
    catch(error){fail(error.message);}
    const preview=previous?linkedShot(s,'@previous'):s;
    makeArgs(renderShot(preview,sourceFrame,geometry),jobDir(id),{chainPreview:!!previous});
    if(keepsSourceAudio(s)){
      const file=resultPath(completedOutput(s.edit.source));
      if(!soundtrackChecks.has(file))soundtrackChecks.set(file,hasAudioTrack(file));
      if(!await soundtrackChecks.get(file))fail('元の動画に保持できる音声トラックがありません。');
    }
    const steppeFile=usesSteppe(s)?path.join(s.engineConfig.modelRoot,steppeModelId):null;
    if(steppeFile&&!fs.statSync(steppeFile,{throwIfNoEntry:false})?.isFile())fail('Steppeの重みをセットアップしてください。');
    if(s.mode==='ref'&&s.refTokens==='codec'){
      const library=s.engineConfig.modelRoot;
      const runtime=steppeFile?steppe.exe:runtimeFor(standardEngine);
      const key=JSON.stringify([runtime,library]);
      if(!codecChecks.has(key))codecChecks.set(key,engineDoctor(runtime,library,steppeFile?steppe:undefined));
      const diagnosis=await codecChecks.get(key);
      if(diagnosis.media?.codec_gazer===false)fail('CodecOPSD対応のTelaエンジンを選択してください。');
    }
    return {id,outputDir,standardEngine,...(previous?{chainSource:previous.id}:{}),backend:preferences.backend??defaultBackend,created:Date.now(),state:'waiting',shot:s,requestedSize,sourceFrame,geometry,seedUsed:s.seed===-1?randomInt(2147483648):s.seed,
      ...(steppeFile?{upscale:{file:steppeFile,resolvedFile:fs.realpathSync(steppeFile)}}:{})};
  }
  for(const [index,raw] of shots.entries())plans.push(plan(raw,index));
  const batch=await Promise.all(plans);
  for(const j of batch){
    fs.mkdirSync(jobDir(j.id)); fs.writeFileSync(path.join(jobDir(j.id),'prompt.txt'),renderPrompt(j.shot),'utf8');
    if(j.shot.negative?.trim())fs.writeFileSync(path.join(jobDir(j.id),'negative.txt'),j.shot.negative,'utf8');
    j.progress=preferences.progress||'steps';jobSave(j); jobs.set(j.id,j);
  }
  const ids=batch.map(j=>j.id);
  if(chain?.join===true)ids.push(createSequence(shots,[...ids]));
  setImmediate(run);return ids;
}
function sequence(shots) {
  if(!Array.isArray(shots)||!shots.length)fail('連結する動画ショットがありません。');
  const finished=[...jobs.values()].filter(j=>j.state==='done'&&['fl','ref'].includes(j.shot.mode)&&resultAvailable(j)).sort((a,b)=>b.created-a.created);
  const sourceIds=shots.map(s=>{
    if(!['fl','ref'].includes(s.mode))fail('動画ショットを選んでください。');
    const takes=finished.filter(j=>j.shot.id===s.id&&(!j.shot.projectId||j.shot.projectId===s.projectId));
    const take=s.adopted?takes.find(j=>j.id===s.adopted):takes.find(j=>!j.removedFromHistory&&j.shot.mode===s.mode);
    if(!take)fail(s.adopted?'このショットで使用中の動画が見つかりません。履歴から選び直してください。':'「'+s.name+'」に連結できる生成済み動画がありません。');
    return take.id;
  });
  const id=createSequence(shots,sourceIds);
  setImmediate(run);return [id];
}
function createSequence(shots,sourceIds){
  const j={id:randomUUID(),created:Date.now(),state:'waiting',shot:{id:randomUUID(),projectId:shots[0].projectId,name:'タイムライン · '+shots.length+' ショット',mode:'sequence'},sourceIds};
  j.outputDir=outputFolder(preferences);fs.mkdirSync(jobDir(j.id));jobSave(j);jobs.set(j.id,j);return j.id;
}
async function joinArgs(j){
  const args=['-hide_banner','-loglevel','warning','-nostdin'],filters=[],inputs=[];
  let width,height;
  for(const [i,id] of j.sourceIds.entries()){
    const file=resultPath(jobs.get(id));
    const {stdout}=await exec(mediaCommand('ffprobe'),['-v','error','-show_streams','-of','json',file],{windowsHide:true});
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
  if(working||closing||assistant.blocks())return; working=true;
  clearReleaseTimer();idleSince=null;releaseError='';
  try{
    for(const j of jobs.values()) if(j.state==='waiting'){
      if(closing||assistant.beforeJob(j.id))break;
      const dependencies=j.chainSource?[j.chainSource]:j.sourceIds;
      if(dependencies?.some(id=>jobs.get(id)?.state!=='done'||!resultAvailable(jobs.get(id)))){
        j.state='cancelled';j.ended=Date.now();
        j.error='前の動画が未完了または見つからないため、後続の処理を中止しました。';
        jobSave(j);continue;
      }
      const dir=jobDir(j.id),temporary=[]; let log,stopVram,report,finishing;
      const {sourceFrame}=j;
      const speechClarity=usesSpeechClarity(j.shot);
      try{
        const steppe=j.upscale?j.geometry:null;
        const inputFrame=steppe?.input??sourceFrame;
        const finishFrame=steppe?.finish??sourceFrame;
        const soundtrack=keepsSourceAudio(j.shot)?resultPath(completedOutput(j.shot.edit.source)):null;
        const padded=inputFrame&&(trimVideo(j.shot)||inputFrame.width!==inputFrame.renderWidth||inputFrame.height!==inputFrame.renderHeight);
        const crop=finishFrame?.crop??finishFrame;
        const action=j.shot.videoAction;
        const sourceMovie=action&&historyVideoFile(action.source);
        const actionFrame=action&&(sourceFrame||videoCanvas(j.shot.width,j.shot.height));
        const finish=action||padded||speechClarity||soundtrack||(crop&&(crop.width!==finishFrame.width||crop.height!==finishFrame.height));
        j.state='running';j.started=Date.now(); jobSave(j);
        const joining=j.shot.mode==='sequence';
        if(!joining)jobMonitor=stopVram=monitorVram();
        const resultFile=path.join(dir,j.shot.mode==='still'?'result.png':'result.mp4');
        const renderFile=finish?path.join(dir,j.shot.mode==='still'?'render-grid.png':'render-grid.mp4'):resultFile;
        if(renderFile!==resultFile)temporary.push(renderFile);
        const raster=new AbortController();
        const audioVideo=j.shot.audio==='external'&&assets.get(j.shot.sound)?.kind==='video';
        if(padded||audioVideo||action||j.chainSource)current={id:j.id,cancel:()=>raster.abort()};
        if(j.chainSource){
          const asset=await previousFrame(j.chainSource,raster.signal);
          j.shot=linkedShot(j.shot,asset.id);
          if(j.shot.aspect&&!j.shot.aspect.id){
            j.shot.aspect.id=asset.id;
            j.shot.ratioAsset=asset.id;
          }
          jobSave(j);
        }
        const prepared=padded&&!action?await paddedInputs(j.shot,inputFrame,dir,raster.signal,temporary):{};
        if(action){
          const target=path.join(dir,'history-input.mp4');
          temporary.push(target);
          prepared.historyVideo=await prepareHistoryVideo(mediaCommand('ffmpeg'),sourceMovie,target,actionFrame,action,raster.signal);
        }
        if(audioVideo){
          prepared.audio=path.join(dir,'render-audio.wav');temporary.push(prepared.audio);
          try{await exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-i',mediaPath(lookup(j.shot.sound)),'-map','0:a:0','-ar','32000','-ac','2',prepared.audio],{windowsHide:true,signal:raster.signal});}
          catch(error){if(/matches no streams|does not contain any stream/i.test(error.stderr||''))fail('選んだ動画に音声トラックがありません。');throw error;}
        }
        if(!joining)j.preparation={ms:Date.now()-j.started,imagesReused:prepared.reused??0};
        const s=renderShot(j.shot,sourceFrame,j.geometry);
        const args=joining?await joinArgs(j):makeArgs({...s,seed:j.seedUsed??s.seed},dir,prepared);
        if(renderFile!==resultFile)args[args.length-1]=renderFile;
        const serving=!joining&&j.backend==='serve';
        // The terminal HUD suppresses spectral stage messages in v0.6.3.
        const tracing=!joining&&args.includes('--spectral')&&args[args.indexOf('--spectral')+1]!=='off';
        const hud=!joining&&!serving&&!tracing&&j.progress==='steps'&&!trimVideo(s);
        if(hud||tracing&&!serving)args.splice(1,0,'--preview',hud?'on':'off');
        const codec=!joining&&s.mode==='ref'&&s.refTokens==='codec';
        const featureRuntime=j.upscale?steppeRuntimeFor(j.standardEngine):undefined;
        if(featureRuntime&&!featureRuntime.ready)fail('現在のCUDAビルドに対応するSteppeエンジンをセットアップしてください。');
        const runtime=featureRuntime?featureRuntime.exe:runtimeFor(j.standardEngine);
        const env={...runtimeEnv(runtime,featureRuntime),TELA_STEPPE_WEIGHTS:j.upscale?.resolvedFile||''};
        if(codec){
          const referenceLora=args.filter((_,i)=>args[i-1]==='--lora').find(value=>value.endsWith(':ref'));
          const [,file,strength]=/^(.*):([^:]+):ref$/.exec(referenceLora);
          j.referenceLora={...checkpointInfo(file),resolvedFile:fs.realpathSync(file),strength:Number(strength),method:'ref'};
        }
        if(s.schedule===longSchedule||standardWindows(s))j.continuation=args.includes('--window-frames')?'tela':'none';
        if(s.schedule===dwdSchedule)j.continuation='none';
        if(!joining)j.runtime=runtime;
        if(s.controlNet?.enabled){
          const file=weight(s.engineConfig.modelRoot,'model_patches',s.controlNet.file);
          j.controlModel={...checkpointInfo(file),resolvedFile:fs.realpathSync(file)};
        }
        if(prepared.refs?.size)j.referenceFrames=[...prepared.refs.keys()].map(id=>({id,width:inputFrame.renderWidth,height:inputFrame.renderHeight}));
        const checkpoint=args.indexOf('--checkpoint');
        if(checkpoint!==-1)j.checkpointFile=checkpointInfo(args[checkpoint+1]);
        j.args=args;jobSave(j);
        if(j.state==='cancelled')continue;
        log=fs.openSync(path.join(dir,'render.log'),'a');
        let code=0;
        if(serving){
          if(j.state==='cancelled')continue;
          const plan=servePlan(args,j.shot), controller=new AbortController();
          if(j.referenceLora)plan.referenceLoraTarget=j.referenceLora.resolvedFile;
          current={id:j.id,cancel:()=>controller.abort()};
          j.request=plan.body;j.args=['serve',...plan.options];jobSave(j);
          j.resident=await resident.render(plan,j.shot.engineConfig.modelRoot,controller.signal,
            line=>fs.writeSync(log,line+'\n'),label=>{j.backendStage=label;},runtime,env,true,
            progress=>{j.apiProgress=progress;},
            frame=>{
              if(j.state==='running'&&!controller.signal.aborted)liveFrame={id:j.id,...frame};
            });
          j.args=j.resident.args;
        }else{
          if(!joining){await resident.stop();j.componentFiles=await snapshotComponents(runtime,args,env);jobSave(j);}
          if(j.state==='cancelled')continue;
          const pictures=hud&&s.livePreview===true&&!j.upscale&&s.mode!=='still'&&action?.kind!=='dub';
          const child=spawn(joining?mediaCommand('ffmpeg'):runtime,args,{cwd:root,windowsHide:true,stdio:['ignore',log,hud?'pipe':log],env:{...env,TELA_CACHE:cache,TELA_MODELS:j.shot.engineConfig?.modelRoot||models,TELA_PREVIEW_PROTO:pictures?'kitty':'text',...(pictures?{NO_COLOR:''}:{})}});
          if(hud)captureHud(child.stderr,line=>fs.writeSync(log,line+'\n'),event=>{j.live=event;},pictures?cliPreviewFilter(frame=>{
            if(j.state==='running')liveFrame={id:j.id,...frame,step:j.live?.current,steps:j.live?.total};
          }):undefined);
          current={id:j.id,cancel:()=>child.kill()};
          code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});
        }
        if(j.state!=='cancelled'){
          if(code!==0||!fs.statSync(renderFile,{throwIfNoEntry:false})?.size){
            const diagnostic=!joining&&code!==0?recentLogs(j.id).trimEnd().split(/\r?\n/).findLast(line=>/^tela: /i.test(line)):'';
            throw Error(diagnostic||'Tela exit '+code);
          }
          if(!joining)finishing=Date.now();
          if(j.upscale){
            const observed=inspectRenderLog(logSample(j.id)).steppe;
            if(!observed||observed.input[0]!==s.width||observed.input[1]!==s.height||observed.decoded[0]!==s.width*2||observed.decoded[1]!==s.height*2)
              fail('Steppeの実行と出力寸法を確認できませんでした。');
            Object.assign(j.upscale,observed,{scale:steppe.scale,output:[j.shot.width,j.shot.height]});
          }
          if(!joining){
            current={id:j.id,cancel:()=>raster.abort()};
            if(j.shot.mode==='still'){
              if(sourceFrame){
                const {width,height,left,top}=sourceFrame;
                await exec(mediaCommand('ffmpeg'),['-nostdin','-v','error','-i',renderFile,'-vf','format=rgba,crop='+width+':'+height+':'+left+':'+top+':exact=1','-frames:v','1',resultFile],{windowsHide:true,signal:raster.signal});
              }
            }else{
              if(action)await finishHistoryVideo(mediaCommand('ffmpeg'),sourceMovie,renderFile,resultFile,actionFrame,j.shot,raster.signal);
              else if(finish)await finishSourceVideo(renderFile,resultFile,finishFrame,j.shot,raster.signal,soundtrack);
              await validateVideoOutput(resultFile,finishFrame,j.shot,raster.signal);
            }
            if(j.state==='cancelled')continue;
          }
          // Finish async log reads before publishing a completed job to history.
          if(!joining){
            report=await finalLog(j.id);
            if(j.state==='cancelled')continue;
          }
          if(s.audio==='generate'&&s.mode!=='still')j.speechClarityApplied=!soundtrack&&speechClarity;
          try{j.outputName=await publishOutput(j,resultFile);}
          catch(e){j.exportError=e.message;}
          if(j.state==='cancelled'){
            if(publishedPath(j))fs.rmSync(publishedPath(j),{force:true});
            delete j.outputName;
          }else j.state='done';
        }
      }catch(e){if(j.state!=='cancelled'){j.state='failed';j.error=e.message;}}
      finally{
        if(liveFrame?.id===j.id)liveFrame=null;
        if(stopVram){jobMonitor=null;j.peakVram=stopVram();gpuNextRead=0;}
        if(log!==undefined)fs.closeSync(log);
        for(const file of temporary)fs.rmSync(file,{force:true});
        if((sourceFrame||speechClarity||['fl','ref'].includes(j.shot.mode))&&j.state!=='done')fs.rmSync(path.join(dir,j.shot.mode==='still'?'result.png':'result.mp4'),{force:true});
        current=null;j.ended=Date.now();
        if(j.backend!=='comfy'&&j.shot.mode!=='sequence'){
          report??=logSample(j.id);
          j.observed=inspectRenderLog(report);
          if(j.preparation)j.observed.preparation=j.preparation;
          if(finishing&&j.state==='done')j.observed.finishMs=j.ended-finishing;
          if(trimVideo(j.shot))j.continuationReport=[...new Set(report.split(/\r?\n/).filter(line=>/^(context_window|dwd_windowed) /.test(line)))].join('\n');
          if(j.state==='done')j.componentFiles=snapshotLoggedComponents(j.resident?.componentFiles??j.componentFiles,report);
          if(j.resident){
            j.observed.model||=j.resident.model;j.observed.lora||=j.resident.lora;
            j.observed.gpu=j.resident.gpu;j.observed.renderMs=j.resident.result.wall_ms??j.observed.renderMs;
          }
          j.observed.spectral=spectralResult(j.args,report);
          if(j.state==='done')j.attention=nativeAttentionResult(j.shot,report,j.observed.gpu);
        }
        jobSave(j);
      }
    }
    if(!closing)await assistant.process();
  }finally{
    idleSince=Date.now();
    try{if((preferences.backend??defaultBackend)!=='serve')await resident.stop();}
    finally{
      working=false;
      if(parkedWorker)expireParkedWorker();
      if(!closing&&!assistant.blocks()&&(queueBusy()||assistant.status().stage==='waiting'))setImmediate(run);
      else scheduleRelease();
    }
  }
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
// Read the completed job once. Keep stage messages from the middle of long logs.
async function finalLog(id){
  const file=path.join(jobDir(id),'render.log');
  try{
    if((await fs.promises.stat(file)).size<=512*1024)return await fs.promises.readFile(file,'utf8');
    const lines=createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
    const events=[],relevant=/\b(?:spectral|spectral_trace|spark_fallback|spark_skipped|execution_step|context_window|dwd_windowed|codec_opsd|steppe)\b/;
    for await(const line of lines){
      if(relevant.test(line))events.push(line);
    }
    const sample=logSample(id).split(/\r?\n/).filter(line=>!relevant.test(line));
    return sample.concat(events).join('\n');
  }catch{return logSample(id);}
}
function logSample(id){
  const file=path.join(jobDir(id),'render.log');
  if(!fs.existsSync(file))return '';
  const fd=fs.openSync(file,'r');
  try{const len=Math.min(fs.fstatSync(fd).size,16384),buf=Buffer.alloc(len);fs.readSync(fd,buf,0,len,0);return buf.toString('utf8')+'\n'+recentLogs(id);}finally{fs.closeSync(fd);}
}
function summary(j,outputAvailable=j.state==='done'?resultAvailable(j):undefined){
  let observed=j.observed;
  if(!observed&&j.backend!=='comfy'&&j.shot.mode!=='sequence'&&j.state!=='waiting'){
    if(j.state==='running'){const sample=logSample(j.id);observed=inspectRenderLog(sample);}
    else{if(!evidence.has(j.id))evidence.set(j.id,inspectRenderLog(logSample(j.id)));observed=evidence.get(j.id);}
  }
  const s=j.shot;
  const dwd=s.schedule===dwdSchedule,x2=s.schedule===x2Schedule,oldComfy=j.backend==='comfy';
  const long=s.schedule===longSchedule, weights=dwd||x2||long?presetValues(s).weights??{}:{};
  const model=oldComfy?j.comfy?.weights?.model??weights.model??(dwd||long?s.model:x2Weights.model):dwd?dwdCheckpoint(s):x2?weights.model||x2Weights.model:long?weights.model||s.model:s.model;
  const lora=oldComfy?j.comfy?.weights.adapter??weights.adapter??(dwd||long?dwdAdapter:x2Weights.adapter):dwd?dwdAdapterFor(s):x2?weights.adapter||x2Weights.adapter:long?weights.adapter||dwdAdapter:s.lora;
  const continuation=standardWindows(s)||long||x2&&j.continuation?longLabel(j.continuation??s.presetSettings?.longBackend??longBackendFor(s)):dwd?longLabel(j.continuation??'none'):undefined;
  const preview=j.state==='running'&&liveFrame?.id===j.id?
    {seq:liveFrame.seq,step:liveFrame.step,steps:liveFrame.steps}:undefined;
  const chainFrame=j.chainSource?assets.get(s.first):undefined;
  return {id:j.id,chainSource:j.chainSource,chainFrame,preview,videoAction:s.videoAction?.kind,backend:j.backend||'cli',checkpointFile:j.checkpointFile,continuation,continuationReason:j.continuationReason,continuationReport:j.continuationReport,backendStage:j.backendStage,shotId:s.id,projectId:s.projectId,name:s.name,customTitle:s.customTitle,copyCount:s.copyCount,mode:s.mode,state:j.state,outputAvailable,created:j.created,started:j.started,ended:j.ended,error:j.error,model,lora,extraLoras:s.extraLoras,strength:dwd&&!oldComfy?1:s.strength??1,frames:s.frames,width:j.comfy?.width??s.width,height:j.comfy?.height??s.height,steps:s.steps,seed:j.seedUsed,observed,peakVram:j.peakVram,live:j.live,apiProgress:j.apiProgress,exported:j.exported,exportError:j.exportError};
}
function engineSelection(assets=runtimeStatus(dataRoot)){
  const options=engineChoices.map(id=>{
    const packageId=enginePackage(id),asset=assets.find(item=>item.id===packageId);
    return {id,packageId,version:asset.version,ready:asset.ready,cuda:packageId===defaultEngine?'cu134':'cu128',
      automatic:id===defaultEngine,feature:steppeRuntimeFor(id,assets)};
  });
  return {id:preferences.standardEngine,defaultEngine,driverCuda,options};
}
const server=http.createServer(async(req,res)=>{
  const reply=obj=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(obj));};
  try{
    if(req.headers.host!==host)fail('Host',403);
    const u=new URL(req.url,url), p=u.pathname, post=req.method==='POST';
    if(post&&(req.headers.origin!==url||req.headers['x-tela-studio']!=='1'))fail('Origin',403);
    if(!post&&!['GET','HEAD'].includes(req.method))fail('Method',405);
    res.setHeader('Cache-Control','no-store');
    if(!post&&p==='/api/setup/status'){
      const setupLibrary=u.searchParams.has('modelRoot')?directory(relocateModelPath(u.searchParams.get('modelRoot'),preferences.retiredModelRoots,models)):preferences.modelRoot||models;
      const toolInfo=await mediaTools();
      const tools=Object.fromEntries(Object.entries(toolInfo).map(([name,info])=>[name,!!info]));
      const node={file:process.execPath,version:process.version,
        source:path.relative(path.join(dataRoot,'runtime','node',process.versions.node),path.dirname(process.execPath))?'path':'studio'};
      const assets=runtimeStatus(dataRoot),selection=engineSelection(assets);
      return reply({assets,tools,toolInfo:{node,...toolInfo},vcRuntime:vcRuntimeStatus(),engine:selection.id,defaultEngine,
        engineOptions:selection.options,driverCuda:selection.driverCuda,featureEngine:steppeRuntimeFor(selection.id,assets),
        engineReady:selection.options.some(option=>option.id===selection.id&&option.ready),
        models:availableModels(setupLibrary,localModelDownloads),modelRoot:setupLibrary,operation:setup.active||null});
    }
    if(post&&p==='/api/setup/vc-runtime')return reply(await installVcRuntime());
    if(!post&&p==='/api/setup/engine')return reply(engineSelection());
    if(post&&p==='/api/setup/engine'){
      const {id}=await jsonBody(req);
      const selected=engineSelection().options.find(option=>option.id===id);
      if(!selected)fail('Invalid engine');
      if(!selected.ready)fail('Install Tela v'+selected.version+' first');

      const next={...preferences,standardEngine:id};save(settingsFile,next);preferences=next;
      return reply(engineSelection());
    }
    if(post&&p==='/api/setup/plan'){const {assets,offline,modelIds,modelRoot,repair}=await jsonBody(req);return reply(setup.plan(assets,offline,modelIds,modelIds?.length&&modelRoot?directory(relocateModelPath(modelRoot,preferences.retiredModelRoots,models)):preferences.modelRoot||models,repair===true));}
    if(post&&p==='/api/setup/apply')return reply(setup.apply((await jsonBody(req)).planId));
    if(post&&p==='/api/setup/remove-download'){
      const {id,modelRoot,kind}=await jsonBody(req);
      const library=directory(relocateModelPath(modelRoot,preferences.retiredModelRoots,models));
      const checkQueue=()=>{if(queueBusy())fail('生成キューが空になってから保存済みファイルを削除してください。',409);};
      if(kind==='complete')checkQueue();
      return reply(await setup.removeModelDownload(id,library,kind,checkQueue));
    }
    const setupOp=/^\/api\/setup\/operations\/([a-f0-9-]{36})(\/cancel)?$/.exec(p);
    if(setupOp){const op=setup.operations.get(setupOp[1]);if(!op)fail('Setup operation not found',404);
      if(post&&setupOp[2])setup.cancel(op.id);else if(post||setupOp[2])fail('Method',405);return reply(op);}
    if(!post&&p==='/api/config')return reply(configuration());
    if(!post&&p==='/api/resident'){
      const gpu=await gpuMemory();
      return reply({...residency(),gpu,idleMinutes:preferences.idleMinutes||0,backend:preferences.backend??defaultBackend});
    }
    if(post&&p==='/api/prompt-assist/models')return reply(await assistant.list((await jsonBody(req)).port));
    if(!post&&p==='/api/prompt-assist/status')return reply({...assistant.status(),multipleImages:true,ramHandoff:true});
    if(post&&p==='/api/prompt-assist/release'){
      await assistant.retry();gpuNextRead=0;setImmediate(run);return reply(assistant.status());
    }
    if(post&&p==='/api/prompt-assist'){
      const input=await jsonBody(req);
      if(res.destroyed||closing)return;
      const before=[...jobs.values()].filter(j=>j.state==='waiting').map(j=>j.id);
      const ticket=assistant.submit(input,before);
      res.once('close',ticket.cancel);
      setImmediate(run);
      try{const result=await ticket.result;if(!res.destroyed)return reply(result);}
      finally{res.off('close',ticket.cancel);gpuNextRead=0;}
      return;
    }
    if(post&&p==='/api/resident/mode'){
      const {backend}=await jsonBody(req);
      if(!['cli','serve'].includes(backend))fail('生成方式を確認してください。');
      return reply(writePreferences({...preferences,backend}));
    }
    if(post&&p==='/api/resident/free')return reply(await freeResident('manual'));
    if(post&&p==='/api/resident/unload')return reply(await freeResident('manual',true));
    if(post&&p==='/api/pick'){
      const {kind,start}=await jsonBody(req),file=await pick(kind,start);
      return reply({path:file,bytes:kind==='model'?checkpointInfo(file)?.bytes:undefined});
    }
    if(post&&p==='/api/check-weight'){
      const data=await jsonBody(req);if(!path.isAbsolute(data.path||''))fail('絶対パスを指定してください。');
      let file;
      try{file=weight(models,data.group==='text_encoders'?'text_encoders':'',data.path);}
      catch(error){fail(error.message);}
      return reply({path:file,bytes:fs.statSync(file).isDirectory()?encoderBytes(file):checkpointInfo(file)?.bytes});
    }
    if(post&&p==='/api/scan'){
      const {folder}=await jsonBody(req);
      let dir;
      try{dir=directory(relocateModelPath(folder,preferences.retiredModelRoots,models));}
      catch(error){fail(error.message);}
      const sizes={},groups={};
      for(const group of ['diffusion_models','loras','text_encoders','plato_keys','model_patches','vae','adapters','refmods']){
        sizes[group]=Object.create(null);
        groups[group]=scan(dir,group,sizes[group]);
      }
      return reply({...groups,sizes});
    }
    if(post&&(p==='/api/generation-presets'||p==='/api/generation-presets/delete')){
      const {name,id,settings,revision}=await jsonBody(req);
      const records=preferences.userGenerationPresets||[];
      const existing=records.find(r=>r.id===id);
      const remove=p.endsWith('/delete');
      if((remove||id!==undefined)&&(!existing||revision!==existing.revision))
        fail('生成プリセットが変更されています。画面を更新してください。',409);
      const recordId=existing?.id||randomUUID();
      let userGenerationPresets;
      if(remove){
        userGenerationPresets=records.filter(r=>r.id!==recordId);
      }else{
        const label=typeof name==='string'?name.trim():'';
        if(!label)fail('プリセット名を入力してください。');
        if(records.some(r=>r.name===label&&r.id!==recordId))fail('同じ名前の生成プリセットがあります。',409);
        if(!settings||typeof settings.sampler!=='string'||typeof settings.schedule!=='string'||
          !Number.isSafeInteger(settings.steps)||settings.steps<1||
          ![settings.cfg,settings.videoShift,settings.audioShift].every(Number.isFinite))fail('生成設定を確認してください。');
        const weights=Object.hasOwn(settings,'model'),seed=Object.hasOwn(settings,'seed');
        if(weights&&(typeof settings.model!=='string'||!settings.engineConfig?.modelRoot||
          !Array.isArray(settings.extraLoras)))fail('モデル設定を確認してください。');
        const record={id:recordId,revision:randomUUID(),name:label,settings:captureGenerationSettings(settings,{weights,seed})};
        userGenerationPresets=existing?records.map(r=>r.id===recordId?record:r):[...records,record];
      }
      const next={...preferences,userGenerationPresets};
      save(settingsFile,next);preferences=next;
      return reply({userGenerationPresets,id:recordId});
    }
    if(post&&(p==='/api/model-presets'||p==='/api/model-presets/delete')){
      const {name,id,revision,weights}=await jsonBody(req);
      const records=preferences.modelPresets||[],remove=p.endsWith('/delete');
      const existing=records.find(r=>r.id===id);
      // Legacy model setups have no revision until their first update.
      if((remove||id!==undefined)&&(!existing||existing.revision!==revision))
        fail('モデル設定が変更されています。画面を更新してください。',409);
      const recordId=existing?.id||randomUUID();
      let modelPresets;
      if(remove){
        modelPresets=records.filter(r=>r.id!==recordId);
      }else{
        const label=typeof name==='string'?name.trim():'';
        if(!label)fail('モデル設定の名前を入力してください。');
        if(records.some(r=>r.name===label&&r.id!==recordId))fail('同じ名前のモデル設定があります。',409);
        if(typeof weights?.model!=='string'||!weights.model)fail('使用モデルを選んでください。');
        const engineConfig=weights.engineConfig;
        if(!engineConfig?.modelRoot||!Array.isArray(weights.extraLoras))fail('モデル設定を確認してください。');
        const record={id:recordId,revision:randomUUID(),name:label,weights:{
          model:weights.model,lora:weights.lora||'',extraLoras:weights.extraLoras,
          strength:weights.strength??1,method:weights.method||'branch',engineConfig
        }};
        modelPresets=existing?records.map(r=>r.id===recordId?record:r):[...records,record];
      }
      const next={...preferences,modelPresets};save(settingsFile,next);preferences=next;
      return reply({modelPresets,id:recordId});
    }
    if(post&&p==='/api/open-output'){const folder=outputFolder(preferences);fs.mkdirSync(folder,{recursive:true});await reveal(folder);return reply({ok:true});}
    if(post&&p==='/api/settings')return reply(savePreferences(await jsonBody(req)));
    if(!post&&p==='/api/doctor'){
      const selection=engineSelection();
      const id=u.searchParams.get('engine')||selection.id;
      if(!selection.options.some(option=>option.id===id&&option.ready))fail('Invalid engine');
      const feature=u.searchParams.get('feature')==='steppe'?steppeRuntimeFor(id):undefined;
      if(feature&&!feature.ready)return reply({media:{codec_gazer:false}});
      const library=directory(u.searchParams.get('folder')||preferences.modelRoot||models);
      return reply(await engineDoctor(feature?.exe||runtimeFor(id),library,feature));
    }
    if(!post&&p==='/api/jobs')return reply(historyFeed.read(u.searchParams.get('since')));
    if(post&&p==='/api/chain'){
      const {shots,links,join}=await jsonBody(req);
      return reply(await enqueue(shots,{links,join}));
    }
    if(post&&p==='/api/sequence')return reply(sequence(await jsonBody(req)));
    if(post&&p==='/api/jobs')return reply(await enqueue(await jsonBody(req)));
    if(post&&p==='/api/last-frame')return reply(await previousFrame((await jsonBody(req)).id));
    if(post&&p==='/api/refmod')return reply(await bakeRefMod(await jsonBody(req)));
    if(post&&p==='/api/guide-audio'){
      const {ids}=await jsonBody(req);
      if(!Array.isArray(ids))fail('参照素材を確認してください。');
      return reply(Object.fromEntries(await Promise.all(ids.map(async id=>[id,await guideHasAudio(id)]))));
    }
    if(post&&p==='/api/compare-videos')return reply(await compareVideos(root,jobs,await jsonBody(req),j=>({directory:j.outputName?j.outputDir:legacyJobs.has(j.id)?outputs:jobStorage,file:resultPath(j)})));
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
      const used=[...jobs.values()].filter(j=>!j.removedFromHistory&&[j.shot.first,j.shot.last,j.shot.sound,j.shot.mask,j.shot.controlNet?.media,j.shot.edit?.mask,...(j.shot.refs||[]),...(j.shot.keyframes||[]).map(key=>key.id)].includes(id));
      if(used.length)fail('生成履歴で使用中です。プロジェクトの素材棚から外せます。',409);
      // Removing the index first prevents a failed file operation leaving a selectable broken asset.
      const metadata=path.join(media,id+'.json');
      fs.renameSync(metadata,metadata+'.deleting');
      try{fs.unlinkSync(mediaPath(a));}catch(e){fs.renameSync(metadata+'.deleting',metadata);throw e;}
      inputCache.forget(mediaPath(a));assets.delete(id);fs.unlinkSync(metadata+'.deleting');return reply({ok:true});
    }
    if(!post&&section==='media'&&assets.has(id)){const a=lookup(id);return serveFile(req,res,mediaPath(a),mime[a.ext]);}
    if(section==='jobs'&&jobs.has(id)){
      const j=jobs.get(id);
      if(!post&&action==='video-info')return reply(await videoSource(id));
      if(!post&&action==='preview'){
        res.setHeader('Cache-Control','no-store');
        if(j.state!=='running'||liveFrame?.id!==id)fail('プレビュー画像がありません。',404);
        res.writeHead(200,{'Content-Type':'image/png','Content-Length':liveFrame.bytes.length,
          'X-Tela-Preview-Seq':String(liveFrame.seq)});
        return res.end(liveFrame.bytes);
      }
      if(!post&&action==='filmstrip'&&j.state==='done'&&['fl','ref'].includes(j.shot.mode))return serveFile(req,res,await thumbnail(j,true),'image/jpeg');
      if(post&&action==='folder'){await reveal(j.exported&&fs.existsSync(j.exported)?path.dirname(j.exported):path.dirname(resultPath(j)));return reply({ok:true});}
      if(!post&&action==='thumbnail'&&j.state==='done')return serveFile(req,res,await thumbnail(j),'image/jpeg');
      if(!post&&action==='details')return reply({controlModel:j.controlModel,comfy:j.comfy,continuumBuild:j.continuumBuild,continuationResult:j.continuationResult,componentHistory:j.backend==='comfy'||j.shot.mode==='sequence'?undefined:componentHistory(j,logSample(j.id)),shot:j.shot,requestedSize:j.requestedSize,referenceFrames:j.referenceFrames,referenceLora:j.referenceLora,upscale:j.upscale,speechClarityApplied:j.speechClarityApplied,attention:j.attention,sourceFrame:j.sourceFrame,geometry:j.geometry,runtime:j.runtime,args:j.args,request:j.request,residency:j.resident&&{reused:j.resident.reused,reloaded:j.resident.reloaded,startupMs:j.resident.startupMs,pid:j.resident.pid},sourceIds:j.sourceIds,outputPath:resultPath(j),...summary(j)});
      if(!post&&action==='log')return reply({text:recentLogs(id)});
      if(!post&&action==='result'&&j.state==='done')return serveFile(req,res,resultPath(j),j.shot.mode==='still'?'image/png':'video/mp4');
      if(post&&action==='remove-history'){
        if(current?.id===id||['waiting','running'].includes(j.state))fail('処理中の項目は中止後に履歴から削除できます。',409);
        if(!j.removedFromHistory){
          // History membership is independent of output files and timeline references.
          const removed={...j,removedFromHistory:true};
          jobSave(removed);
          jobs.set(id,removed);
          evidence.delete(id);
        }
        return reply({ok:true});
      }
      if(post&&action==='cancel'){
        // A click arriving just after completion must never affect the next job.
        if(!['running','waiting'].includes(j.state))return reply({ok:true,state:j.state});
        j.state='cancelled';
        if(current?.id===id)current.cancel();
        jobSave(j);
        return reply({ok:true,state:j.state});
      }
    }
    const files={'/':['index.html','text/html; charset=utf-8'],'/ui.js':['ui.js','text/javascript; charset=utf-8'],'/studio.css':['studio.css','text/css'],'/ez.css':['ez.css','text/css']};
    for(const f of ['native-options.js','video-actions.js','live-preview.js','shot-inputs.js','prompt-assist.js','timeline.js','editor.js','resolution.js','x2.js','dwd.js','continuation.js','presets.js','duration.js','locale.js','en.js','video-comparison.js','setup-panel.js','model-library.js'])files['/'+f]=[f,'text/javascript; charset=utf-8'];
    if(!post&&Object.hasOwn(files,p)){const [f,t]=files[p];return serveFile(req,res,path.join(studio,f),t);}
    fail('見つかりません。',404);
  }catch(e){if(res.destroyed)return;if(!res.headersSent){res.statusCode=e.status||500;reply({error:e.message});}else res.destroy();}
});
server.on('error',e=>{console.error(e.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{console.log('Tela Studio  '+url+'   (Ctrl+C to stop)');
  for(const j of jobs.values())if(['running','waiting'].includes(j.state)){j.state='interrupted';jobSave(j);}
  if(process.argv.includes('--open')){const cmd=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler']:process.platform==='darwin'?['open']:['xdg-open'];const browser=spawn(cmd[0],[...cmd.slice(1),url],{windowsHide:true,stdio:'ignore'});browser.on('error',()=>console.log(url));browser.unref();}
});
let closing=false;
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,async()=>{
  if(closing)return;
  closing=true;current?.cancel();server.close();
  try{await assistant.close();}catch(e){console.error(e.message);}
  await resident.stop();process.exit(0);
});
process.on('exit',()=>{resident.worker?.child.kill();});

