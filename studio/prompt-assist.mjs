// LM Studio runs on this computer. Never accept a host, image path, or tool from a project.
import {setTimeout as wait} from 'node:timers/promises';

function issue(code,status=400){
  return Object.assign(new Error('lm-'+code),{status});
}
function endpoint(port=1234){
  if(!/^[0-9]{1,5}$/.test(String(port))||!(Number(port)>0&&Number(port)<=65535))throw issue('port');
  return 'http://127.0.0.1:'+Number(port)+'/api/v1/';
}

function client(port,request){
  const base=endpoint(port);
  async function call(path,body,{signal,timeout=10000}={}){
    const clock=AbortSignal.timeout(timeout);
    try{
      const res=await request(base+path,{method:body?'POST':'GET',redirect:'error',
        signal:signal?AbortSignal.any([signal,clock]):clock,
        ...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
      if(res.status===401||res.status===403)throw issue('auth',403);
      if(!res.ok){await res.body?.cancel();throw issue(path.split('/').at(-1),502);}
      return await res.json();
    }catch(e){
      if(signal?.aborted)throw issue('cancelled',409);
      if(e.status)throw e;
      throw issue(clock.aborted?'timeout':'connect',503);
    }
  }
  async function models(signal){
    const {models}=await call('models',undefined,{signal,timeout:6000});
    if(!Array.isArray(models))throw issue('models',502);
    return models.filter(m=>m.type==='llm'&&m.key).map(m=>({
      key:m.key,name:m.display_name||m.key,vision:m.capabilities?.vision===true,
      bytes:m.size_bytes,context:m.max_context_length,
      thinkOff:m.capabilities?.reasoning?.allowed_options?.includes('off')===true,
      loaded:(m.loaded_instances||[]).map(i=>i.id).filter(Boolean)
    }));
  }
  return {models,call};
}

// Estimate headroom only for the optional RAM cache. A miss always uses a full unload.
export async function handOffTela(resident,{keep,bytes},freeBytes){
  const w=resident.worker;
  if(!w)return 'idle';
  if(w.freeing)await w.freeing.catch(()=>{});
  const mib=1024**2;
  if(keep===true&&Number.isFinite(bytes)&&bytes>0&&w===resident.worker&&w.health&&!w.stopping){
    try{
      await resident.release('prompt');
      const state=resident.status();
      // Leave room for model staging + the desktop, and for the vision projector/KV cache.
      if(w===resident.worker&&state.state==='released'&&freeBytes()>bytes+4096*mib&&
         state.lastRelease?.freeAfterMiB>bytes/mib+2048)return 'parked';
    }catch{/* Old engines and low-memory machines use a clean start. */}
  }
  await resident.stop();
  return 'unloaded';
}

export function createPromptAssistant({releaseTela,frame,request=fetch,delay=wait}){
  let ticket,lease,releasing;
  const status=()=>({stage:releasing?'releasing':lease&&!ticket?'blocked':ticket?.stage||'idle',
    model:ticket?.input.model??lease?.key,port:ticket?.input.port??lease?.port});
  const list=(port,signal)=>client(port,request).models(signal);

  // Never release all models. A pre-existing instance needs the user's explicit approval.
  // A failed unload keeps the video queue parked until the same instance is gone.
  async function discard(){
    const {api,key,id}=lease;
    const present=async()=>{
      const m=(await api.models()).find(m=>m.key===key);
      return !!m?.loaded.includes(id);
    };
    for(let attempt=0;attempt<3;attempt++){
      if(attempt)await delay(400*attempt);
      try{
        if(!await present()){lease=null;return;}
        await api.call('models/unload',{instance_id:id},{timeout:30000});
      }catch{/* A lost reply may still mean the instance was released. */}
      try{
        for(let n=0;n<5;n++){
          if(!await present()){lease=null;return;}
          await delay(200);
        }
      }catch{/* Retry with a fresh request, independent of a cancelled chat. */}
    }
    throw issue('release',503);
  }
  function release(){
    if(!lease)return Promise.resolve();
    if(!releasing)releasing=discard().finally(()=>{releasing=null;});
    return releasing;
  }
  async function execute(task){
    const {input,controller}=task,{signal}=controller;
    const {port,model,system,prompt,reuse}=input;
    const images=input.imageIds||[input.imageId].filter(Boolean);
    const api=client(port,request);
    task.stage='checking';
    const selected=(await api.models(signal)).find(m=>m.key===model);
    if(!selected)throw issue('missing');
    if(images.length&&!selected.vision)throw issue('vision');
    if(selected.loaded.length&&!selected.loaded.includes(reuse))throw issue('busy',409);
    if(reuse&&!selected.loaded.includes(reuse))throw issue('changed',409);
    const inputItems=[];
    // Bound total vision work for long reference lists without changing any source files.
    const edge=Math.min(input.edge??512,Math.max(1,Math.floor(Math.sqrt(2_000_000/Math.max(images.length,1)))));
    for(const imageId of images){
      signal.throwIfAborted();
      const jpeg=await frame(imageId,signal,edge);
      inputItems.push({type:'image',data_url:'data:image/jpeg;base64,'+jpeg.toString('base64')});
    }
    if(prompt.trim())inputItems.push({type:'text',content:prompt.trim()});
    signal.throwIfAborted();
    task.stage='switching';
    const handoff=await releaseTela({keep:input.keepTela===true,bytes:selected.bytes});
    signal.throwIfAborted();
    const started=performance.now();
    let output,loaded,replied;
    try{
      task.stage='loading';
      let id=reuse;
      if(!id){
        // Do not abandon load on cancellation. Wait for the ID and then unload it.
        // Use a short context for normal drafts, with room for a longer user brief.
        const visionBudget=images.length>1?images.length*(64+Math.ceil(edge/28)**2):0;
        const needed=1024*Math.ceil((Buffer.byteLength(system)+Buffer.byteLength(prompt)+2048+visionBudget)/1024);
        const cfg={model,context_length:Math.min(Math.max(4096,needed),selected.context||4096),flash_attention:true};
        const result=await api.call('models/load',cfg,{timeout:180000});
        id=result.instance_id;
        if(!id)throw issue('load',502);
      }
      lease={api,key:model,id,port};
      loaded=performance.now();
      signal.throwIfAborted();
      task.stage='writing';
      const result=await api.call('chat',{
        model:id,input:inputItems,system_prompt:system,store:false,stream:false,integrations:[],
        max_output_tokens:512,temperature:0.35,...(selected.thinkOff?{reasoning:'off'}:{})
      },{signal,timeout:180000});
      replied=performance.now();
      if(result.model_instance_id&&result.model_instance_id!==id)throw issue('changed',409);
      const draft=result.output?.filter(part=>part.type==='message').map(part=>part.content).join('\n').trim();
      if(!draft)throw issue('empty',502);
      output={draft,model,instance:id,vision:images.length>0,imageCount:images.length,stats:result.stats};
    }finally{
      task.stage='releasing';
      await release();
    }
    signal.throwIfAborted();
    return {...output,released:true,handoff,loadMs:Math.round(loaded-started),chatMs:Math.round(replied-loaded),
      unloadMs:Math.round(performance.now()-replied),totalMs:Math.round(performance.now()-started)};
  }

  function submit(input,waitingIds){
    if(ticket)throw issue('running',409);
    if(lease||releasing)throw issue('release',503);
    if(!input||typeof input.model!=='string'||!input.model||typeof input.system!=='string'||
        typeof input.prompt!=='string'||(input.imageId&&typeof input.imageId!=='string')||
        (input.reuse&&typeof input.reuse!=='string'))throw issue('invalid');
    endpoint(input.port);
    if(input.edge!==undefined&&![512,768,1024].includes(input.edge))throw issue('invalid');
    if(input.imageIds!==undefined&&(!Array.isArray(input.imageIds)||input.imageId||
        !input.imageIds.every(id=>typeof id==='string'&&id.trim())||
        new Set(input.imageIds).size!==input.imageIds.length))throw issue('invalid');
    if(!input.imageId&&!input.imageIds?.length&&!input.prompt.trim())throw issue('input');
    const controller=new AbortController();
    let resolve,reject;
    const result=new Promise((ok,bad)=>{resolve=ok;reject=bad;});
    const task={input,controller,resolve,reject,result,before:new Set(waitingIds),stage:'waiting'};
    ticket=task;
    return {result,cancel:()=>{
      if(task!==ticket)return;
      controller.abort();
      if(task.stage==='waiting'){ticket=null;reject(issue('cancelled',409));}
    }};
  }
  async function process(){
    const task=ticket;
    if(!task||task.stage!=='waiting')return;
    try{task.resolve(await execute(task));}
    catch(e){task.reject(lease?issue('release',503):task.controller.signal.aborted?issue('cancelled',409):e);}
    finally{ticket=null;}
  }
  async function close(){
    const task=ticket;
    if(task){
      task.controller.abort();
      if(task.stage==='waiting'){ticket=null;task.reject(issue('cancelled',409));}
      await task.result.catch(()=>{});
    }
    if(lease)await release();
  }
  return {list,status,submit,process,close,blocks:()=>!!lease&&!ticket,
    beforeJob:id=>ticket?.stage==='waiting'&&!ticket.before.has(id),
    retry:async()=>{if(ticket)throw issue('running',409);await release();}};
}
