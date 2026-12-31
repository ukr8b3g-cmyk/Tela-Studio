import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {scan,weight} from '../studio/files.mjs';
import {resolveComponents} from '../studio/component-history.mjs';
import {inspectRenderLog} from '../studio/render-log.mjs';
import {relocateModelLibrary} from '../studio/model-library.js';
import {nativeArgs,encoderArgs} from '../studio/native-plan.mjs';
import {guideFrames,viggleRecipes,applyViggleRecipe,validateRemake,validateChain,linkedShot,validateControl} from '../studio/native-options.js';
import {captureGenerationSettings,applyGenerationSettings,samplingArgs} from '../studio/presets.js';
import {servePlan} from '../studio/resident.mjs';

function library(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'tela-native-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
}
function file(root,name,contents='fixture'){
  const dst=path.join(root,name);
  fs.mkdirSync(path.dirname(dst),{recursive:true});
  fs.writeFileSync(dst,contents);
  return dst;
}
function header(root,name,data){
  const size=Buffer.alloc(8),json=Buffer.from(JSON.stringify(data));
  size.writeBigUInt64LE(BigInt(json.length));
  return file(root,name,Buffer.concat([size,json]));
}
const guide={kind:'video',id:'v'},picture={kind:'image',id:'i'};
const control={enabled:true,file:'H3/control one.safetensors',media:'i',strength:1.5,start:0,end:.75};
const shot=()=>({mode:'ref',prompt:'test',first:'first',refs:['v','i'],frames:124,width:320,height:256,
  model:'ref.safetensors',lora:'speed.safetensors',extraLoras:[{file:'custom.safetensors'}],
  sampler:'lcm',steps:6,cfg:1,schedule:'pika6',performance:{qkvChunk:'off'}});

test('Qwen shards appear as one encoder. The projection and resolved paths survive the serve plan',t=>{
  const root=library(t),folder='text_encoders/Qwen small/';
  file(root,folder+'model.safetensors.index.json','{}');
  file(root,folder+'config.json','{"text_config":{"hidden_size":2048}}');
  file(root,folder+'model-00001-of-00002.safetensors','1');
  file(root,folder+'model-00002-of-00002.safetensors','345');
  const key=header(root,'plato_keys/set/2b.safetensors',{mu_x:{shape:[2048]},mu_y:{shape:[5120]}});
  const sizes={};
  assert.deepEqual(scan(root,'text_encoders',sizes),['Qwen small']);
  assert.equal(sizes['Qwen small'],4);
  assert.deepEqual(scan(root,'plato_keys'),[path.join('set','2b.safetensors')]);
  const enc=weight(root,'text_encoders','Qwen small');
  assert.throws(()=>weight(root,'text_encoders',root),/エンコーダー/);
  assert.throws(()=>encoderArgs(enc),/Plato Key/);
  assert.deepEqual(encoderArgs(enc,key),[]);
  const flags=['--models',root,'--checkpoint','ref.safetensors','--text-encoder',enc,'--plato-key',key];
  const args=['render',...flags];
  assert.deepEqual(servePlan(args,shot()).options,flags);
  const snapshot=resolveComponents('0.6.3','tela',args);
  assert.equal(snapshot['plato-key'].path,key);
  assert.equal(snapshot['text-encoder'].path,enc);
  for(const [x,y] of [[1024,5120],[2048,2560]]){
    const mismatch=header(root,'plato_keys/wrong.safetensors',{donor_mean:{shape:[1,x]},target_mean:{shape:[y]}});
    assert.throws(()=>encoderArgs(enc,mismatch),/Plato Key/);
  }
});

test('Encoder metadata keeps the 32B NVFP4 option and delegates unknown formats to Tela',t=>{
  const root=library(t),name='text_encoders/te.safetensors';
  const q='model.layers.0.self_attn.q_proj.weight';
  const te=header(root,name,{[q]:{dtype:'U8'},[q+'_scale']:{dtype:'F8_E4M3'},[q+'_scale_2']:{dtype:'F32'},
    'model.embed_tokens.weight':{shape:[32,5120]}});
  assert.deepEqual(encoderArgs(te),['--quant','text=nvfp4a8']);
  assert.deepEqual(encoderArgs(file(root,name,'unknown')),[]);
});

test('Reuse and residency inherit Tela unless set. A spill folder must exist',t=>{
  const root=library(t);
  assert.deepEqual(nativeArgs(shot(),root,[]),[]);
  const performance={encodeCache:'off',preloadCodecs:'on',residency:'park',refinerResidency:'host',spillDir:root};
  const flags=nativeArgs({...shot(),performance},root,[]);
  assert.deepEqual(flags,['--encode-cache','off','--preload-codecs','on','--residency','park','--refiner-residency','host','--spill-dir',root]);
  assert.deepEqual(servePlan(['render',...flags],shot()).options,flags);
  assert.throws(()=>nativeArgs({performance:{spillDir:path.join(root,'missing')}},root,[]),/フォルダー/);
  assert.throws(()=>nativeArgs({performance:{residency:'unsupported'}},root,[]),/メモリ/);
});

test('History counts only logged cache observations and keeps disk hits distinct',()=>{
  const log=inspectRenderLog('cache prompt=miss sheet=hit guide=miss sound=hit\r\ntext_encoder prompt_cache=hit\ncache prompt=hit sheet=hit keyframes=miss\n');
  assert.deepEqual(log.encodeParts,{prompt:{hits:1,total:2},sheet:{hits:2,total:2},
    guide:{hits:0,total:1},sound:{hits:1,total:1},keyframes:{hits:0,total:1}});
  assert.equal(log.promptCache,'hit');
  assert.equal(log.promptDiskHit,true);
  assert.equal(inspectRenderLog('no reports').encodeParts,undefined);
});

test('ControlNet keeps the Windows drive prefix, nested paths and the paired image/video input in both routes',t=>{
  const root=library(t),net=file(root,'model_patches/'+control.file);
  assert.deepEqual(scan(root,'model_patches'),[path.normalize(control.file)]);
  for(const asset of [picture,guide]){
    const s={...shot(),controlNet:{...control,media:asset.id}};
    const flags=nativeArgs(s,root,[],id=>id===asset.id?asset:null,a=>a.id);
    assert.deepEqual(flags,['--controlnet',net+':1.5:0:0.75','--control',asset.id]);
    assert.deepEqual(servePlan(['render',...flags],s).options,flags);
  }
  assert.throws(()=>nativeArgs({controlNet:control},root,[],()=>({kind:'audio'})),/制御画像/);
  assert.deepEqual(nativeArgs({controlNet:{enabled:false}},root,[]),[]);
});

test('ControlNet validates active conflicts and preserves unrelated settings',()=>{
  const s={...shot(),controlNet:control};
  validateControl(s);
  assert.throws(()=>validateControl(s,true),/単一区間/);
  for(const config of [{file:''},{media:''},{strength:-1},{start:.8},{end:1.1}])
    assert.throws(()=>validateControl({...s,controlNet:{...control,...config}}),/ControlNet/);
  for(const patch of [{refTokens:'codec'},{refTokens:'pcrg'},{method:'ref'},{performance:{stepCache:'tea'}},{performance:{refCache:'on'}}])
    assert.throws(()=>validateControl({...s,...patch}),/ControlNet/);
  validateControl({...s,performance:{refCache:'off',stepCache:'off'},controlNet:{...control,strength:0}});
});

test('ControlNet and Plato Key paths relocate. A user preset never steals the target shot’s control input',()=>{
  const src={...shot(),engineConfig:{modelRoot:'D:/old',components:{'plato-key':'D:/old/plato_keys/k.safetensors'}},
    controlNet:{...control,file:'D:/old/model_patches/model.safetensors'}};
  const plain=captureGenerationSettings(src);
  assert.equal(plain.controlNet.file,undefined);
  assert.equal(plain.controlNet.media,undefined);
  const saved=relocateModelLibrary(captureGenerationSettings(src,{weights:true}),['d:/old'],'E:/new');
  const dst={...shot(),controlNet:{media:'local-image'}};
  applyGenerationSettings(dst,saved);
  assert.equal(dst.controlNet.media,'local-image');
  assert.equal(dst.controlNet.file,'E:/new/model_patches/model.safetensors');
  assert.equal(dst.engineConfig.components['plato-key'],'E:/new/plato_keys/k.safetensors');
  assert.equal(src.controlNet.media,'i');
  assert.equal(src.engineConfig.modelRoot,'D:/old');
});

test('Viggle Swap and Edit select different Euler schedules and preserve the input shot',()=>{
  const knots=new Set();
  for(const recipe of Object.values(viggleRecipes)){
    const s=shot();
    applyViggleRecipe(s,{...recipe,model:recipe.checkpoint});
    assert.equal(s.model,recipe.checkpoint);
    assert.equal(s.audio,'forced');
    assert.equal(s.keyframeUntil,.9);
    assert.equal(s.sampler,'euler');
    assert.equal(s.steps,6);
    assert.equal(s.lora,'');
    assert.deepEqual(s.extraLoras,[]);
    assert.deepEqual([s.frames,s.width,s.height,s.first,s.prompt,s.refs],[124,320,256,'first','test',['v','i']]);
    assert.deepEqual(samplingArgs(s),['--knots',recipe.knots]);
    knots.add(recipe.knots);
    assert.deepEqual(nativeArgs(s,'',[guide,picture]),['--remake','on']);
    const saved=captureGenerationSettings(s,{weights:true}),dst=shot();
    applyGenerationSettings(dst,saved);
    assert.equal(dst.remake,true);
    assert.equal(dst.audio,'forced');
    applyGenerationSettings(dst,captureGenerationSettings(shot(),{weights:true}));
    assert.equal(dst.remake,undefined);
    assert.equal(dst.audio,'generate');
    assert.equal(dst.keyframeUntil,undefined);
  }
  assert.equal(knots.size,2);
});

test('Viggle checks source media and chooses a supported duration within the guide',()=>{
  const s={mode:'ref',remake:true};
  for(const refs of [[],[guide],[picture],[guide,guide,picture]])assert.throws(()=>validateRemake(s,refs),/Viggle/);
  validateRemake({...s,refmods:[{file:'reference.safetensors'}]},[guide]);
  validateRemake(s,[guide,picture,picture]);
  assert.throws(()=>validateRemake({...s,promptOnly:{v:true}},[guide,picture]),/Viggle/);
  assert.equal(guideFrames(124/24),124);
  assert.equal(guideFrames(5),107);
  assert.throws(()=>guideFrames(.1),/元動画/);
});

test('A chain links only to the previous video and never edits the timeline inputs',()=>{
  const a={...shot(),mode:'fl'},b={...shot(),last:'end'};
  validateChain([a,b],[false,true]);
  assert.deepEqual(linkedShot(b,'frame'),{...b,first:'frame',firstForRef:true});
  assert.equal(linkedShot(a,'frame').firstForRef,undefined);
  assert.equal(b.first,'first');
  for(const links of [[false],[true,false],[false,'true']])assert.throws(()=>validateChain([a,b],links));
  assert.throws(()=>validateChain([a,{mode:'still'}],[false,true]));
  assert.throws(()=>validateChain([a,{...b,keyframes:[{frame:0}]}],[false,true]));
  validateChain([a,{...b,keyframes:[{frame:0}]}],[false,false]);
});
