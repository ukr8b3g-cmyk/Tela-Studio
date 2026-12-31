import {snapshotComponents} from './component-history.mjs';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {inspectRenderLog} from './render-log.mjs';
import {renderPrompt} from './presets.js';

// makeArgs has already resolved weights, media and the random seed.
export function servePlan(args, shot){
  const prompt=renderPrompt(shot),options=[],body={prompt:prompt?.trim()?prompt:' '},refs=[];
  for(let i=1;i<args.length;i+=2){
    const key=args[i],value=args[i+1];
    switch(key){
      case '--prompt': break;
      case '--prompt-neg': body.prompt_neg=shot.negative; break;
      case '-o': body.out=value; break;
      case '--size': [body.width,body.height]=value.split('x').map(Number); break;
      case '--seed': {const seed=Number(value);body.seed=Number.isSafeInteger(seed)?seed:value;break;}
      case '--cfg': case '--crf': case '--frames': case '--steps':
        body[key.slice(2)]=Number(value); break;
      case '--ref': refs.push(value); break;
      case '--extend': case '--dub':
      case '--first-frame': case '--last-frame': case '--ref-mask': case '--canvas': case '--mask':
        body[key.slice(2).replaceAll('-','_')]=value; break;
      case '--keyframe-until': body.keyframe_until=Number(value); break;
      case '--pins': case '--denoise': case '--facefix':
        body[key.slice(2)]=value; break;
      case '--audio':
        if(['none','forced','generate'].includes(value)||/^forced:\d+ms-\d+ms$/.test(value))body.audio=value;
        else refs.push(value);
        break;
      case '--models': case '--checkpoint': case '--lora': case '--text-encoder':
      case '--video-vae': case '--video-vae-decode': case '--image-vae': case '--audio-vae': case '--dwd-adapter': case '--tokenizer':
      case '--vram-budget': case '--sampler': case '--spark': case '--quant':
      case '--spark-warmup': case '--spark-topk': case '--spark-min-rows':
      case '--spark-reblock-reuse': case '--spectral':
      case '--ref-tokens': case '--knots': case '--shift':
      case '--window-frames': case '--window-overlap': case '--window-rope': case '--window-blend':
      case '--refmod': case '--ref-cache': case '--step-cache': case '--step-cache-thresh':
      case '--qkv-chunk': case '--cuda-graph': case '--gpu-limit': case '--ram-budget':
      // Absolute weight paths are launch options. Keep the control input
      // with its model so validation always sees the complete pair.
      case '--controlnet': case '--control': case '--plato-key': case '--remake':
      case '--encode-cache': case '--preload-codecs': case '--residency':
      case '--refiner-residency': case '--spill-dir':
      case '--continuation':
        options.push(key,value); break;
      default: throw Error('常駐方式で未対応の引数 '+key);
    }
  }
  // A request-level step count makes Tela rebuild the schedule from the shift.
  if(options.includes('--knots'))delete body.steps;
  if(refs.length)body.refs=refs;
  if(shot.livePreview===true&&body.frames>1&&!body.dub&&shot.upscale!=='steppe')body.preview='on';
  return {options,body};
}

async function privatePort(){
  const server=net.createServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}

function request(port,route,body,method=body===undefined?'GET':'POST',key){
  return new Promise((resolve,reject)=>{
    const payload=typeof body?.seed==='string'?{...body,seed:JSON.rawJSON(body.seed)}:body;
    const data=payload===undefined?null:Buffer.from(JSON.stringify(payload));
    const req=http.request({host:'127.0.0.1',port,path:route,method,agent:false,
      headers:{...(data?{'content-type':'application/json','content-length':data.length}:{}),...(key?{'X-API-Key':key}:{})}},res=>{
      let raw='';res.setEncoding('utf8');res.on('data',chunk=>raw+=chunk);res.on('error',reject);
      res.on('end',()=>{try{const result=raw?JSON.parse(raw):{};if(res.statusCode<200||res.statusCode>=300||result.ok===false)throw Error(result.error?.message||result.error||'Tela HTTP '+res.statusCode);resolve(result);}catch(e){reject(e);}});
    });
    req.on('error',reject);req.end(data);
  });
}

// The API only retains its latest frame. Keep polling progress even on a slow or missing preview.
function previewReader(port,route,signal,key,onPreview){
  const lifetime=new AbortController();
  const stopped=AbortSignal.any([lifetime.signal,signal]);
  let received=0,busy=false;
  async function poll(status){
    const seq=Number(status.preview_seq);
    if(busy||stopped.aborted||status.status!=='in_progress'||!status.preview_available||
       !Number.isSafeInteger(seq)||seq<=received)return;
    busy=true;
    try{
      const response=await fetch('http://127.0.0.1:'+port+route+'/preview',{
        signal:AbortSignal.any([stopped,AbortSignal.timeout(3000)]),redirect:'error',
        headers:key?{'X-API-Key':key}:{}
      });
      if(!response.ok){await response.body?.cancel();return;}
      const bytes=Buffer.from(await response.arrayBuffer());
      if(stopped.aborted||bytes.length<24||bytes.readUInt32BE(0)!==0x89504e47||bytes.readUInt32BE(4)!==0x0d0a1a0a)return;
      const actual=Number(response.headers.get('X-Tela-Preview-Seq'))||seq;
      if(!Number.isSafeInteger(actual)||actual<seq)return;
      received=actual;
      onPreview({bytes,seq:actual,step:Number(response.headers.get('X-Tela-Preview-Step')),
        steps:Number(response.headers.get('X-Tela-Preview-Steps'))});
    }catch{
      // A missing or expired preview must never invalidate a render.
    }finally{busy=false;}
  }
  return {poll,close:()=>lifetime.abort()};
}

export async function renderVideoApi(port,body,signal,onProgress,key,onPreview){
  const {out,...payload}=body;
  const started=await request(port,'/v1/videos',payload,'POST',key);
  if(typeof started.id!=='string'||!/^vid_[a-zA-Z0-9_-]+$/.test(started.id))throw Error('Tela returned an invalid video job ID.');
  const route='/v1/videos/'+started.id;
  const previews=onPreview&&[true,'on'].includes(body.preview)?previewReader(port,route,signal,key,onPreview):null;
  try{
    for(let status=started;;status=await request(port,route,undefined,'GET',key)){
      signal.throwIfAborted();
      onProgress({status:status.status,percent:status.progress,elapsed:status.elapsed_s});
      if(status.status==='failed')throw Error(status.error?.message||status.error||'Tela video job failed.');
      if(status.status==='completed'){
        const response=await fetch('http://127.0.0.1:'+port+route+'/content',{signal,headers:key?{'X-API-Key':key}:{}});
        if(!response.ok||!response.body)throw Error('Tela HTTP '+response.status);
        await pipeline(response.body,fs.createWriteStream(out,{flags:'wx'}),{signal});
        return {out,wall_ms:Number.isFinite(status.elapsed_s)?Math.round(status.elapsed_s*1000):undefined,id:started.id};
      }
      if(!['queued','in_progress'].includes(status.status))throw Error('Tela returned an unknown video job status.');
      void previews?.poll(status);
      await delay(350,undefined,{signal});
    }
  }finally{
    previews?.close();
    if(!signal.aborted)await request(port,route,undefined,'DELETE',key).catch(()=>{});
  }
}

async function renderImageApi(port,body,signal,key){
  const {out,...payload}=body,started=performance.now();
  const reply=await request(port,'/v1/images/generations',{...payload,output_format:'png'},'POST',key);
  signal.throwIfAborted();
  const image=reply.data?.[0]?.b64_json;
  if(typeof image!=='string'||!image.length)throw Error('Tela did not return an image.');
  fs.writeFileSync(out,Buffer.from(image,'base64'),{flag:'wx'});
  return {out,wall_ms:Math.round(performance.now()-started)};
}

export class Resident {
  constructor(exe,cwd,cache){Object.assign(this,{exe,cwd,cache,worker:null});}
  status(){
    const w=this.worker;
    if(!w)return {state:'stopped'};
    const state=w.stopping?'stopping':w.freeing?'releasing':!w.health?'starting':w.reloading?'reloading':w.released?'released':'loaded';
    const options=state==='loaded'?w.args:[];
    const loras=[];
    for(let i=3;i<options.length;i+=2){
      if(options[i]!=='--lora'||options[i+1]==='none')continue;
      const [,file,strength,method]=/^(.*):([^:]+):([^:]+)$/.exec(options[i+1]);
      loras.push({file,strength:Number(strength),method});
    }
    const adapter=options.indexOf('--dwd-adapter');
    if(adapter>=0)loras.push({file:options[adapter+1],strength:1,method:'DWD'});
    return {state,pid:w.child.pid,model:options.length?options[options.indexOf('--checkpoint')+1]:null,loras,lastRelease:w.lastRelease};
  }
  async release(reason){
    const w=this.worker;
    if(!w||w.stopping||!w.health||w.released)return;
    if(!w.freeing){
      w.freeing=(async()=>{
        const before=await request(w.port,'/health',undefined,'GET',w.apiKey);
        const after=await request(w.port,'/free',{},'POST',w.apiKey);
        w.released=true;
        w.lastRelease={reason,at:Date.now(),freeBeforeMiB:before.vram_free_mb,freeAfterMiB:after.vram_free_mb};
      })().finally(()=>{w.freeing=null;});
    }
    await w.freeing;
  }
  stop(){
    const w=this.worker;
    if(!w)return Promise.resolve();
    if(!w.stopping){w.stopping=true;w.child.kill();}
    return w.closed;
  }
  async render(plan,modelRoot,signal,log,onState,exe=this.exe,env=process.env,useV1=false,onProgress=()=>{},onPreview){
    const key=JSON.stringify([exe,plan.options,plan.referenceLoraTarget,env.TELA_STEPPE_WEIGHTS,useV1]);
    if(this.worker?.freeing)await this.worker.freeing.catch(()=>{});
    if(this.worker?.stopping||this.worker?.key!==key)await this.stop();
    signal.throwIfAborted();
    let w=this.worker;
    const reused=!!w,begin=performance.now();
    if(!w){
      const port=await privatePort();signal.throwIfAborted();
      const args=['serve','--listen','127.0.0.1:'+port,...plan.options,...(useV1?['--allow-local-paths']:[])];
      const componentFiles=await snapshotComponents(exe,args,env);signal.throwIfAborted();
      const workDir=useV1?fs.mkdtempSync(path.join(path.resolve(this.cache),'tela-serve-')):null;
      if(workDir)args.push('--work-dir',workDir);
      const apiKey=useV1?randomBytes(32).toString('hex'):undefined;
      const child=spawn(exe,args,{cwd:this.cwd,windowsHide:true,stdio:['ignore','pipe','pipe'],
        env:{...env,TELA_MODELS:modelRoot,TELA_CACHE:this.cache,...(apiKey?{TELA_API_KEY:apiKey}:{})}});
      w={child,port,key,apiKey,args,componentFiles,log,loadLines:[]};this.worker=w;
      let listening,failed;
      w.ready=new Promise((res,rej)=>{listening=res;failed=rej;});
      w.closed=new Promise(resolve=>{child.once('close',(code,signalName)=>{
        failed(Error(w.lastError||'tela serve が終了しました ('+(signalName||code)+')'));
        if(this.worker===w)this.worker=null;
        if(workDir&&path.dirname(workDir)===path.resolve(this.cache)){
          try{fs.rmSync(workDir,{recursive:true,force:true});}catch(error){w.log?.(error.message);}
        }
        resolve();
      });});
      child.once('error',failed);
      for(const stream of [child.stdout,child.stderr]){
        const lines=createInterface({input:stream,crlfDelay:Infinity});
        lines.on('line',line=>{
          w.log?.(line);
          if(!w.health&&/\b(?:weights|LoRAs|gpu)[ \t]+/i.test(line))w.loadLines.push(line);
          if(/error|fail|tela:/i.test(line))w.lastError=line;
          // The listener opens before the model is ready. Both builds log readiness after loading.
          if(useV1?/\bserve:?\s+ready model=/.test(line):
            line.includes('tela serve: listening on 127.0.0.1:'+port))listening();
        });
      }
    }
    w.log=log;
    const abort=()=>{w.child.kill();};
    signal.addEventListener('abort',abort,{once:true});
    try{
      onState(reused?'生成中':'常駐エンジンを起動中');
      await w.ready;
      if(!reused){w.health=await request(w.port,'/health',undefined,'GET',w.apiKey);if(!w.health.ready)throw Error('常駐エンジンの初期化に失敗しました。');}
      signal.throwIfAborted();
      const startupMs=reused?0:Math.round(performance.now()-begin);
      const reloaded=!!w.released;
      w.reloading=reloaded;
      onState(reloaded?'解放したモデルを再読み込みして生成中':'常駐エンジンで生成中');
      const result=useV1
        ?await (plan.body.frames===1?renderImageApi(w.port,plan.body,signal,w.apiKey):renderVideoApi(w.port,plan.body,signal,onProgress,w.apiKey,onPreview))
        :await request(w.port,'/render',plan.body,'POST',w.apiKey);
      if(result.out!==plan.body.out)throw Error('Tela の出力先が一致しません。');
      const loaded=inspectRenderLog(w.loadLines.join('\n'));
      w.reloading=false;w.released=false;
      return {componentFiles:w.componentFiles,pid:w.child.pid,reused,reloaded,startupMs,args:w.args,result,model:loaded.model,lora:loaded.lora,gpu:loaded.gpu||w.health.gpu,version:w.health.version};
    }catch(e){
      await this.stop();
      throw e;
    }finally{w.log=null;signal.removeEventListener('abort',abort);}
  }
}

