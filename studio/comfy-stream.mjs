import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {x2WorkingSize,x2AttentionFor} from './x2.js';
import {presetValues} from './presets.js';
import {longSchedule} from './continuation.js';
import {dwdSchedule,dwdCheckpoint,dwdAdapter,dwdGraph,dwdRunSettings} from './dwd.js';

const template=JSON.parse(fs.readFileSync(new URL('./piflow-x2-api.json',import.meta.url),'utf8'));
export const comfyWeights={
  model:template['1'].inputs.unet_name,
  adapter:template['2'].inputs.adapter_name,
  adapterStrength:template['2'].inputs.adapter_strength,
  textEncoder:template['3'].inputs.clip_name,
  encodeVae:template['4'].inputs.vae_name,
  audioVae:template['5'].inputs.vae_name,
  decodeVae:template['41'].inputs.vae_name
};

async function freePort(){
  const socket=net.createServer();
  await new Promise((resolve,reject)=>{socket.once('error',reject);socket.listen(0,'127.0.0.1',resolve);});
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  return port;
}

export class ComfyStream {
  constructor({root,python,site,cache}){
    Object.assign(this,{root,python,site,cache,worker:null});
  }
  get configured(){return !!this.root&&!!this.python;}
  status(){
    const w=this.worker;
    if(!w)return null;
    const state=w.stopping?'stopping':w.generated?'loaded':'starting';
    return {state,engine:'comfy',pid:w.child.pid,model:w.generated?w.weights.model:null,
      loras:w.generated?[{file:w.weights.adapter,strength:w.weights.adapterStrength,method:'動的'}]:[]};
  }
  async stop(){
    const worker=this.worker;
    if(!worker)return;
    if(!worker.stopping){worker.stopping=true;worker.child.kill();}
    await worker.closed;
  }
  async start(signal,log,modelPaths){
    const modelKey=JSON.stringify(modelPaths??null);
    if(this.worker&&this.worker.modelKey!==modelKey)await this.stop();
    if(this.worker?.stopping)await this.worker.closed;
    signal.throwIfAborted();
    if(this.worker){this.worker.log=log;return this.worker;}
    const port=await freePort();
    signal.throwIfAborted();
    const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'tela-x2-'));
    const folders=Object.fromEntries(['input','output','temp','user'].map(name=>[name,path.join(scratch,name)]));
    try{for(const folder of Object.values(folders))fs.mkdirSync(folder);}catch(error){fs.rmSync(scratch,{recursive:true,force:true});throw error;}
    const config=path.join(scratch,'model-paths.yaml');
    if(modelPaths){
      fs.mkdirSync(path.join(scratch,'models'));
      // JSON is a subset of YAML. Each profile entry exposes just its model group.
      fs.writeFileSync(config,JSON.stringify(Object.fromEntries(Object.entries(modelPaths).map(([group,folders])=>[group,{[group]:folders.join('\n')}]))));
    }
    const child=spawn(this.python,['-u','main.py','--listen','127.0.0.1','--port',String(port),'--disable-auto-launch','--disable-pinned-memory',
      ...(modelPaths?['--models-directory',path.join(scratch,'models'),'--extra-model-paths-config',config]:[]),
      ...Object.entries(folders).flatMap(([name,folder])=>['--'+name+'-directory',folder])],
      {cwd:this.root,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,
        ...(this.site?{PYTHONPATH:this.site}:{}),TRITON_CACHE_DIR:this.cache,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'}});
    const worker={child,modelKey,url:'http://127.0.0.1:'+port,log,error:null,folders};
    this.worker=worker;
    worker.closed=new Promise(resolve=>child.once('close',()=>{
      if(this.worker===worker)this.worker=null;
      this.removeScratch(scratch,worker.log);
      resolve();
    }));
    child.once('error',error=>{worker.error=error;});
    for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>worker.log?.(chunk.toString()));
    for(let i=0;i<160;i++){
      signal.throwIfAborted();
      if(worker.error)throw worker.error;
      if(this.worker!==worker)throw Error('ComfyUIの起動に失敗しました。生成ログを確認してください。');
      try{
        const status=await fetch(worker.url+'/system_stats',{signal:AbortSignal.any([signal,AbortSignal.timeout(2000)])});
        if(status.ok)return worker;
      }catch{signal.throwIfAborted();}
      await delay(500,null,{signal});
    }
    throw Error('ComfyUIの起動がタイムアウトしました。');
  }
  removeScratch(directory,log){
    try{fs.rmSync(directory,{recursive:true,force:true});}
    catch(error){log?.('ComfyUI temporary file cleanup: '+error.message+'\n');}
  }
  async render({id,shot,seed,first,last,file,signal,log,onState,modelPaths,customWeights}){
    if(!/^[a-f0-9-]{36}$/.test(id))throw Error('生成IDが無効です。');
    const dwd=shot.schedule===dwdSchedule,long=shot.schedule===longSchedule;
    const weights={...comfyWeights,...(dwd?{model:dwdCheckpoint(shot),adapter:dwdAdapter,decodeVae:null}:{}),...customWeights,
      ...(shot.audio==='none'&&!long?{audioVae:null}:{})};
    const p=presetValues(shot);
    let worker;
    const abort=()=>{void this.stop();};
    signal.addEventListener('abort',abort,{once:true});
    try{
      const reused=!!this.worker?.generated&&!this.worker.stopping&&this.worker.modelKey===JSON.stringify(modelPaths??null);
      const started=performance.now();
      onState(reused?'ComfyUIの常駐プロセスを再利用':'ComfyUIを起動中');
      worker=await this.start(signal,log,modelPaths);
      const startupMs=reused?0:Math.round(performance.now()-started);
      const get=async(route,init)=>{
        const response=await fetch(worker.url+route,{...init,signal});
        if(!response.ok)throw Error('ComfyUI '+response.status+': '+(await response.text()).slice(0,4000));
        return response;
      };
      const upload=async(source,role)=>{
        const data=new FormData();
        data.set('image',await fs.openAsBlob(source.file,{type:source.mime}),id+'-'+role+path.extname(source.file));
        data.set('subfolder',id);
        const result=await (await get('/upload/image',{method:'POST',body:data})).json();
        return [result.subfolder,result.name].filter(Boolean).join('/');
      };
      if(long){
        const registered=await (await get('/object_info/H3ContinuumSamplerV39')).json();
        if(!registered.H3ContinuumSamplerV39)throw Error('ComfyUIにH3 Continuum V3.9を導入してください。');
      }
      const firstImage=first?await upload(first,'first'):null,lastImage=last?await upload(last,'last'):null;
      const graph=long?continuumGraph({shot,seed,first:firstImage,last:lastImage,id,weights,preset:p}):structuredClone(template);
      if(!long){
        if(dwd)dwdGraph(graph,weights.model);
        else if(x2AttentionFor(shot)==='dense'){
          graph['30'].inputs.model=graph['20'].inputs.model;
          delete graph['20'];
        }
        Object.assign(graph['1'].inputs,{unet_name:weights.model});
        Object.assign(graph['2'].inputs,{adapter_name:weights.adapter,adapter_strength:weights.adapterStrength});
        graph['3'].inputs.clip_name=weights.textEncoder;
        graph['4'].inputs.vae_name=weights.encodeVae;
        if(weights.audioVae)graph['5'].inputs.vae_name=weights.audioVae;
        if(!dwd)graph['41'].inputs.vae_name=weights.decodeVae;
        graph['7'].inputs.sampler_name=p.sampler;
        Object.assign(graph['8'].inputs,{steps:shot.steps,min_raw_t:p.minRawT,max_raw_t:p.maxRawT,final_step_size_scale:p.lastStepScale});
        Object.assign(graph['19'].inputs,{shift_video:p.videoShift,shift_audio:p.audioShift});
        if(dwd){
          graph['18'].inputs.attention=p.denseAttention;
          if(p.sparseAttention==='off'){
            graph['8'].inputs.model=graph['9'].inputs.model=['19',0];
            delete graph['20'];
          }else Object.assign(graph['20'].inputs,{'selection.tau':p.tau,start_percent:p.startPercent/100,end_percent:p.endPercent/100});
        }else if(graph['20'])graph['20'].inputs.steps=shot.steps;
        const [width,height]=dwd?[shot.width,shot.height]:x2WorkingSize(shot);
        graph['21'].inputs.image=firstImage;
        if(last){
          graph['22']={class_type:'LoadImage',inputs:{image:lastImage}};
          graph['24']={class_type:'ImageScale',inputs:{upscale_method:'lanczos',crop:'center',image:['22',0]}};
          graph['6'].inputs.last_frame=['24',0];
        }
        Object.assign(graph['6'].inputs,{prompt:shot.prompt,width,height,length:shot.frames});
        if(!dwd)Object.assign(graph['23'].inputs,{width,height});
        if(last)Object.assign(graph['24'].inputs,{width,height});
        graph['10'].inputs.noise_seed=seed;
        graph['15'].inputs.filename_prefix=id+'/result';
        if(shot.audio==='none'){
          if(dwd){delete graph['14'].inputs.audio;delete graph['13'];}
          else delete graph['15'].inputs.audio;
        }
      }
      onState('ComfyUIで生成中');
      const submit=await (await get('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:graph})})).json();
      const outputErrors=Object.values(submit.node_errors??{}).filter(node=>node.dependent_outputs?.includes('15'));
      if(outputErrors.length)throw Error(outputErrors.flatMap(node=>node.errors?.map(error=>error.details||error.message)??[]).join('\n')||'ComfyUIの出力動画が見つかりません。');
      for(let i=0;i<900;i++){
        const history=await (await get('/history/'+encodeURIComponent(submit.prompt_id))).json();
        const entry=history[submit.prompt_id];
        if(!entry){await delay(1000,null,{signal});continue;}
        if(entry.status?.status_str!=='success'){
          const error=entry.status?.messages?.find(([type])=>type==='execution_error')?.[1];
          throw Error(error?.exception_message||'ComfyUIの生成が完了しませんでした。');
        }
        const video=Object.values(entry.outputs?.['15']??{}).flat().find(x=>x?.type==='output'&&x.filename?.endsWith('.mp4'));
        if(!video)throw Error('ComfyUIの出力動画が見つかりません。');
        const output=await get('/view?'+new URLSearchParams({type:'output',subfolder:video.subfolder,filename:video.filename}));
        await pipeline(Readable.fromWeb(output.body),fs.createWriteStream(file),{signal});
        worker.weights=weights;
        worker.generated=true;
        return {workflow:long?'Continuum V3.9':dwd?'ComfyUI pi-H3 DWD 1.5':'ComfyUI H3 piFlow X2-Stream（変換不要版）',promptId:submit.prompt_id,
          pid:worker.child.pid,reused,startupMs,weights,profile:dwd?dwdRunSettings(graph):{version:long?'1.5':'1.0',steps:shot.steps,sampler:p.sampler,schedule:graph['8'].class_type,
            minRawT:p.minRawT,maxRawT:p.maxRawT,lastStepScale:p.lastStepScale,shiftVideo:p.videoShift,shiftAudio:p.audioShift},
          continuationReport:long?['36','37'].flatMap(node=>entry.outputs?.[node]?.text??[]).join('\n'):undefined,graph};
      }
      throw Error('ComfyUIの生成がタイムアウトしました。');
    }catch(error){
      await this.stop();
      throw error;
    }finally{
      if(worker){
        this.removeScratch(path.join(worker.folders.input,id),log);
        this.removeScratch(path.join(worker.folders.output,id),log);
        worker.log=null;
      }
      signal.removeEventListener('abort',abort);
    }
  }
}

function continuumPlan(frames){
  const seconds=frames/24;
  // V3.9 accepts up to 16 chunks of 4–30 seconds each.
  if(seconds>16*30)return null;
  const chunks=Math.min(16,Math.max(1,Math.round(seconds/5)));
  return {chunks,chunkSeconds:Math.max(4,seconds/chunks)};
}

function continuumGraph({shot,seed,first,last,id,weights,preset}){
  const node=(class_type,inputs)=>({class_type,inputs});
  const {chunks,chunkSeconds}=continuumPlan(shot.frames);
  const graph={
    '1':node('UNETLoader',{unet_name:weights.model,weight_dtype:'default'}),
    '2':node('Load LakonLab Adapter',{model:['1',0],adapter_name:weights.adapter,adapter_strength:weights.adapterStrength}),
    '3':node('CLIPLoader',{clip_name:weights.textEncoder,type:'minimax',device:'default'}),
    '4':node('VAELoader',{vae_name:weights.encodeVae}),
    '5':node('VAELoader',{vae_name:weights.audioVae}),
    '7':node('KSamplerSelect',{sampler_name:'euler'}),
    '8':node('pi-Flow Scheduler',{model:['19',0],steps:shot.steps,min_raw_t:0,max_raw_t:1,final_step_size_scale:.5}),
    '15':node('SaveVideo',{video:['33',0],filename_prefix:id+'/result',format:'mp4',codec:'h264'}),
    '18':node('ModelAttentionBackend',{model:['2',0],attention:'comfy kitchen attention'}),
    '19':node('MiniMaxH3SigmaShift',{model:['18',0],shift_video:preset.videoShift,shift_audio:preset.audioShift}),
    '22':node('PrimitiveStringMultiline',{value:shot.prompt}),
    '30':node('H3ContinuumSamplerV39',{
      model:['19',0],clip:['3',0],video_vae:['4',0],audio_vae:['5',0],sampler:['7',0],sigmas:['8',0],
      sequence_prompt:['22',0],prompt_mode:'Fixed',chunks,chunk_seconds:chunkSeconds,aspect:'Auto from First Image',
      preset:'Draft — 0.30 MP',custom_mp:.3,continuity:'Balanced — 22 frames',base_seed:seed,audio_continuity:true,
      diagnostics:'Detailed Report',reroll_from_chunk:'Auto',reroll_nonce:0,strict_compatibility:false,debug:true,
      show_preview:false,run_storage:'Off',run_name:id,reference_size:'Match Output',project_id:id,
      video_reference_size:'Efficient - 0.4 MP',continuation_backend:'Standard',generation_mode:'Full Run',
      review_action:'Continue / Next',take_group:0,take_revision_id:'',take_action:'Automatic',
      size_source:'Manual',width:shot.width,height:shot.height}),
    '31':node('H3DecodeCacheHelper',{video_samples:['30',0],video_vae:['41',0],audio_samples:['30',1],audio_vae:['5',0],
      cache_mode:'Off',ram_budget_mb:256,disk_budget_gb:8,reset_token:0}),
    '32':node('H3ContinuumAssembleSeamV35',{images:['31',0],audio:['31',1],assembly_plan:['30',2],
      exact_total_duration:true,audio_seam:'Auto',video_seam:'Auto',buffer_backend:'Disk-backed',diagnostics:'Detailed Report'}),
    '33':node('CreateVideo',{images:['32',0],...(shot.audio==='none'?{}:{audio:['32',1]}),fps:24}),
    '36':node('PreviewAny',{source:['30',3]}),
    '37':node('PreviewAny',{source:['32',2]}),
    '41':node('VAELoader',{vae_name:weights.decodeVae})
  };
  for(const [key,name,index] of [['first_frame',first,'21'],['last_frame',last,'24']]){
    if(!name)continue;
    graph[index]=node('LoadImage',{image:name});
    graph['30'].inputs[key]=[index,0];
  }
  return graph;
}
