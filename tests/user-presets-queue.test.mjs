import test from 'node:test';
import assert from 'node:assert/strict';
import {captureGenerationSettings,applyGenerationSettings,shiftFor,flPikaSchedule,generationPresets} from '../studio/presets.js';
import {orderedQueue} from '../studio/editor.js';
import {createJobHistory} from '../studio/job-history.mjs';

function shot(){
  return {
    id:'a',mode:'fl',first:'media',frames:124,width:768,height:1024,prompt:'stay private',windowPrompt:'text',
    seed:'18446744073709551615',steps:6,cfg:1.25,schedule:flPikaSchedule,sampler:'lcm',
    videoShift:9.5,audioShift:2.25,spark:false,budget:'11gb',attentionPrecision:'int8',
    performance:{qkvChunk:'off',spectral:'speed'},chunked:true,windows:{frames:124},
    audio:'generate',audioPreset:'speech',speechClarity:true,model:'fl.safetensors',
    lora:'Pika/first.safetensors',method:'fold',strength:0.8,extraLoras:[{file:'second.safetensors',method:'branch',strength:0.7}],
    engineConfig:{modelRoot:'models',components:{'text-encoder':'t','video-vae':'v'},standardEngine:'test'}
  };
}
test('A generation preset stores effective shifts and editable controls, without media, paths, or seed by default',()=>{
  const a=shot(),saved=captureGenerationSettings(a);
  for(const key of ['id','mode','model','lora','extraLoras','engineConfig','frames','first','width','height','prompt','windowPrompt','seed','audio'])
    assert.equal(Object.hasOwn(saved,key),false,key);
  const b={id:'b',mode:'fl',prompt:'own',seed:0,model:'own model',audio:'external',first:'other',frames:73};
  applyGenerationSettings(b,saved);
  assert.equal(b.model,'own model');assert.equal(b.seed,0);assert.equal(b.audio,'external');assert.equal(b.first,'other');
  assert.equal(b.prompt,'own');assert.equal(b.frames,73);
  assert.deepEqual(shiftFor(b),{videoShift:9.5,audioShift:2.25});
  assert.deepEqual(captureGenerationSettings(b),saved);
  b.performance.spectral='off';b.windows.frames=73;
  assert.equal(saved.performance.spectral,'speed');assert.equal(saved.windows.frames,124);
  delete a.videoShift;delete a.audioShift;
  assert.deepEqual(shiftFor(captureGenerationSettings(a)),{videoShift:12,audioShift:3});
});
test('Model components, LoRA values, 64-bit seed and custom sigma list survive a JSON round trip',()=>{
  const a={...shot(),schedule:'custom',customSigmas:'1, 0.6, 0',steps:2};
  const settings=captureGenerationSettings(a,{weights:true,seed:true});
  const saved=JSON.parse(JSON.stringify(settings));
  assert.equal('standardEngine' in saved.engineConfig,false);
  const b={mode:'fl',presetSettings:{old:true}};
  applyGenerationSettings(b,saved);
  assert.equal(b.manualWeights,true);assert.equal('presetSettings' in b,false);
  for(const key of ['model','lora','method','strength','extraLoras','seed','customSigmas','steps'])assert.deepEqual(b[key],a[key]);
  b.extraLoras[0].strength=0;b.engineConfig.components['text-encoder']='other';
  assert.equal(saved.extraLoras[0].strength,0.7);assert.equal(saved.engineConfig.components['text-encoder'],'t');
});
test('Reference token options stay with reference shots, without copying any reference assets',()=>{
  const a={...shot(),mode:'ref',refTokens:'codec',codecLora:'codec.safetensors',refs:['private']};
  const saved=captureGenerationSettings(a,{weights:true});
  const b={mode:'ref',refs:['another']},c={mode:'fl'};
  applyGenerationSettings(b,saved);applyGenerationSettings(c,saved);
  assert.equal(b.refTokens,'codec');assert.equal(b.codecLora,a.codecLora);
  assert.deepEqual(b.refs,['another']);assert.equal('refTokens' in c,false);assert.equal('codecLora' in c,false);
});
test('Settings are captured from current values even with a built-in recipe selected',()=>{
  const a={...shot(),...generationPresets.anyflowT2va.settings,videoShift:8.25};
  const saved=captureGenerationSettings(a);
  assert.equal(saved.speechClarity,false);assert.equal(saved.performance.qkvChunk,'off');
  assert.equal(saved.videoShift,8.25);assert.equal(saved.sampler,'euler');
  assert.equal(generationPresets.anyflowT2va.settings.videoShift,12);
});
test('History removal drops the row and preserves only the playback reference for saved projects',()=>{
  const j={id:'old',created:1,state:'done',shot:{mode:'fl',name:'shot',frames:124,prompt:'not in playback'}};
  const jobs=new Map([[j.id,j]]),listen=()=>createJobHistory({jobs,resultPath:()=>'/clip',resultAvailable:()=>true,summary:j=>({id:j.id})});
  const feed=listen(),before=feed.read('');
  assert.equal(before.jobs.length,1);
  j.removedFromHistory=true;feed.invalidate(j);
  const after=feed.read(before.version);
  assert.notEqual(before.version,after.version);
  assert.deepEqual(after.jobs,[]);assert.deepEqual(feed.read(null),[]);
  assert.equal(after.playback[0].id,j.id);assert.equal('prompt' in after.playback[0],false);
  assert.deepEqual(listen().read('').jobs,[]);
  assert.equal(feed.read(after.version).playback,undefined);
});
test('Live queue follows worker order even for equal or backwards timestamps, dropping cancelled jobs',()=>{
  const running={id:'r',state:'running',created:1},a={id:'a',state:'waiting',created:3},b={id:'b',state:'waiting',created:2};
  const jobs=new Map([running,{id:'c',state:'cancelled',created:2},a,b].map(j=>[j.id,j]));
  const feed=createJobHistory({jobs,summary:j=>({...j})});
  const first=feed.read('');
  assert.deepEqual(first.queue,['r','a','b']);
  assert.deepEqual(orderedQueue(first.jobs,first.queue).map(j=>j.id),first.queue);
  assert.equal(feed.read(first.version).updates.length,1);
  running.state='cancelled';feed.invalidate(running);a.state='running';feed.invalidate(a);
  const second=feed.read(first.version);
  assert.deepEqual(second.queue,['a','b']);
  assert.ok(Array.isArray(feed.read(null)));
  assert.deepEqual(orderedQueue([b,a,running]).map(j=>j.id),['a','b']);
  a.state='cancelled';b.state='cancelled';feed.invalidate(b);
  assert.deepEqual(feed.read(second.version).queue,[]);
});