import test from 'node:test';
import assert from 'node:assert/strict';
import {createPromptAssistant} from '../studio/prompt-assist.mjs';

const sample={model:'vl',imageId:'image',system:'Preserve dialogue',prompt:'「こんにちは」'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});
function fixture(options={}){
  const events=[],loaded=new Set(options.pre||[]),payloads=[];
  const request=async(url,{method,redirect,body,signal})=>{
    const {origin,pathname}=new URL(url);
    assert.equal(origin,'http://127.0.0.1:1234');assert.equal(redirect,'error');
    const op=pathname.slice('/api/v1/'.length),data=body&&JSON.parse(body);
    events.push(op);payloads.push([op,data]);
    if(op==='models')return json({models:[{type:'embedding',key:'not-chat'},
      {type:'llm',key:'vl',display_name:'Vision',capabilities:{vision:!options.textOnly,reasoning:{allowed_options:['on','off']}},
        loaded_instances:[...loaded].map(id=>({id}))}]});
    assert.equal(method,'POST');
    if(op==='models/load'){
      if(options.start)await options.start(signal);
      loaded.add('vl-2');return json({instance_id:'vl-2'});
    }
    if(op==='models/unload'){
      if(options.releaseFailure)return json({},503);
      assert(loaded.delete(data.instance_id));return json({instance_id:data.instance_id});
    }
    assert.equal(op,'chat');
    if(options.chat)return options.chat(signal);
    return json({model_instance_id:data.model,output:[{type:'reasoning',content:'skip'},
      {type:'message',content:'A quiet turn. '},{type:'message',content:'「こんにちは」'}]});
  };
  const service=createPromptAssistant({request,delay:async()=>{},
    frame:options.frame||asyncFrame,
    releaseTela:async()=>{events.push('unload-tela');}});
  async function asyncFrame(id){assert.equal(id,'image');events.push('image');return Buffer.from('local');}
  return {service,events,loaded,payloads};
}
async function draft(service,params=sample){
  const t=service.submit(params);
  const done=service.process();
  try{return await t.result;}finally{await done;}
}
test('ordered multi-image drafts control total pixels, release once, and reject mixed input',async()=>{
  const frames=[];
  const {service,payloads,events,loaded}=fixture({frame:async(id,signal,edge)=>{
    assert(!signal.aborted);frames.push([id,edge]);return Buffer.from(id);
  }});
  const imageIds=['opening','final','detail'];
  const out=await draft(service,{...sample,imageId:'',imageIds,edge:1024});
  assert.equal(out.imageCount,3);assert(out.released);assert.equal(loaded.size,0);
  assert.deepEqual(frames.map(x=>x[0]),imageIds);assert(frames.reduce((n,x)=>n+x[1]**2,0)<=2_000_000);
  const content=payloads.find(([op])=>op==='chat')[1].input;
  assert.deepEqual(content.slice(0,-1).map(x=>Buffer.from(x.data_url.split(',')[1],'base64').toString()),imageIds);
  assert.equal(content.at(-1).content,sample.prompt);
  assert.equal(events.filter(x=>x==='models/unload').length,1);
  for(const list of [false,[null],['a','a'],['bad',{}]]){
    assert.throws(()=>service.submit({...sample,imageId:'',imageIds:list}),/lm-invalid/);
  }
  assert.throws(()=>service.submit({...sample,imageIds}),/lm-invalid/);
  assert.throws(()=>service.submit({...sample,imageId:'',imageIds:[],prompt:''}),/lm-input/);
});

test('LM Studio is opt-in, image stays local, only final text is returned after a verified unload',async()=>{
  const {service,events,loaded,payloads}=fixture();
  assert.deepEqual(events,[]);
  assert.deepEqual((await service.list(1234)).map(m=>m.key),['vl']);
  assert.equal(events.length,1);
  const res=await draft(service);
  assert.equal(res.released,true);assert.equal(res.draft,'A quiet turn. \n「こんにちは」');
  assert.equal(res.instance,'vl-2');assert.equal(loaded.size,0);
  assert.deepEqual(events.slice(1,6),['models','image','unload-tela','models/load','chat']);
  assert.equal(events.at(-1),'models');
  const body=payloads.find(([op])=>op==='chat')[1];
  assert.equal(body.model,'vl-2');assert.equal(body.system_prompt,sample.system);
  assert.equal(body.input[0].data_url,'data:image/jpeg;base64,bG9jYWw=');
  assert.equal(body.input[1].content,sample.prompt);assert.equal(body.store,false);
  assert.deepEqual(body.integrations,[]);assert.equal(body.reasoning,'off');
  assert.equal(service.status().stage,'idle');
});

test('Invalid endpoint, missing model or unsupported image never evicts Tela',async()=>{
  const {service,events}=fixture({textOnly:true});
  for(const port of ['1234/../../admin',-1,0,65536,' ','http://host','1234@elsewhere',1.5])
    assert.throws(()=>service.submit({...sample,port}),/lm-port/);
  assert.throws(()=>service.submit({...sample,prompt:'',imageId:''}),/lm-input/);
  assert.equal(events.length,0);
  await assert.rejects(draft(service),/lm-vision/);
  await assert.rejects(draft(service,{...sample,model:'gone'}),/lm-missing/);
  assert(!events.includes('unload-tela'));
  assert.equal((await draft(service,{...sample,imageId:''})).vision,false);
});
test('A borrowed instance can be selected explicitly and unrelated models are left alone',async()=>{
  const {service,events,loaded}=fixture({pre:['other','chosen']});
  await assert.rejects(draft(service),/lm-busy/);
  await assert.rejects(draft(service,{...sample,reuse:'missing'}),/lm-busy|lm-changed/);
  assert(!events.includes('unload-tela'));
  await draft(service,{...sample,reuse:'chosen'});
  assert.deepEqual([...loaded],['other']);assert(!events.includes('models/load'));
});
test('Assistant respects earlier queue entries. Dropping a queued request avoids a model switch',async()=>{
  const {service,events}=fixture();
  const t=service.submit(sample,['earlier']);
  assert.equal(service.beforeJob('earlier'),false);assert.equal(service.beforeJob('later'),true);
  assert.throws(()=>service.submit(sample),/lm-running/);
  t.cancel();await assert.rejects(t.result,/lm-cancelled/);
  await service.process();assert.deepEqual(events,[]);
});
test('Abort during load waits for the instance ID and then releases without inference',async()=>{
  let signalLoad,finish;
  const loaded=new Promise(ok=>signalLoad=ok),complete=new Promise(ok=>finish=ok);
  const f=fixture({start:async signal=>{signalLoad();await complete;signal.throwIfAborted();}});
  const t=f.service.submit(sample),processing=f.service.process();
  await loaded;t.cancel();finish();
  await assert.rejects(t.result,/lm-cancelled/);await processing;
  assert.equal(f.loaded.size,0);assert(!f.events.includes('chat'));assert(f.events.includes('models/unload'));
});
test('Empty message, model failure and cancellation during inference trigger cleanup',async()=>{
  for(const chat of [()=>json({output:[]}),()=>json({},500),()=>{throw Error('offline')}]){
    const f=fixture({chat});
    await assert.rejects(draft(f.service),/lm-(chat|connect|empty)/);assert.equal(f.loaded.size,0);
  }
  let signalStart;
  const ready=new Promise(ok=>signalStart=ok);
  const f=fixture({chat:signal=>new Promise((ok,bad)=>{signalStart();signal.addEventListener('abort',()=>bad(signal.reason),{once:true});})});
  const t=f.service.submit(sample),processing=f.service.process();
  await ready;const stopped=f.service.close();
  await assert.rejects(t.result,/lm-cancelled/);await stopped;await processing;
  assert.equal(f.loaded.size,0);
});
test('A missed unload blocks only until recovery and cannot trigger another load',async()=>{
  const options={releaseFailure:true};
  const {service,loaded}=fixture(options);
  await assert.rejects(draft(service),/lm-release/);
  assert(service.blocks());assert.equal(service.status().stage,'blocked');assert.equal(loaded.size,1);
  assert.throws(()=>service.submit(sample),/lm-release/);
  options.releaseFailure=false;await service.retry();
  assert(!service.blocks());assert.equal(loaded.size,0);
  await draft(service);assert.equal(loaded.size,0);
});
