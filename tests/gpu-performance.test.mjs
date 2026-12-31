import test from 'node:test';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {monitorVram} from '../studio/vram-monitor.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createInputCache} from '../studio/input-cache.mjs';
import {keepRecipeCheckpoint,captureGenerationSettings,applyGenerationSettings,generationLoraNames} from '../studio/presets.js';
import {inspectRenderLog} from '../studio/render-log.mjs';
import {accelerationArgs} from '../studio/acceleration.js';
import {servePlan} from '../studio/resident.mjs';

test('the applied LoRA summary distinguishes AnyFlow and Silver, including nested files',()=>{
  const silver={file:'H3\\minimax_h3_LightX2V_Silver_ref2v_8step_50-50_fro0995_turbo_lora.safetensors'};
  const any={file:'h3/anyflow2_h3_ref2va_33b_4step_bf16.safetensors',method:'fold'};
  const style={file:'style.safetensors'},ref={file:'codecopsd_minimax_h3_ref2va.safetensors',method:'ref'};
  assert.deepEqual(generationLoraNames([silver,any,style,ref]),['LightX2V Silver','AnyFlow Ref2VA']);
  assert.deepEqual(generationLoraNames([any,style]),['AnyFlow Ref2VA']);
  assert.deepEqual(generationLoraNames([{file:'anyflow2_h3_t2va_33b_4step_bf16.safetensors'}]),['AnyFlow T2VA']);
  assert.deepEqual(generationLoraNames([{file:'pika_h3_flex_ref2va_v1_bf16.safetensors'}]),['Pika']);
  assert.deepEqual(generationLoraNames([style,ref]),[]);
});

function setup(t,options){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tela-prepare-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const a=path.join(dir,'a.webp'),b=path.join(dir,'b.webp');
  fs.writeFileSync(a,'source A');fs.writeFileSync(b,'source B');
  const cache=createInputCache(options);
  let n=0;
  const prepare=async(file,filter,signal)=>{
    const out=path.join(dir,String(++n)+'.png');
    const reused=await cache.prepare(file,filter,out,signal,async()=>fs.copyFileSync(file,out));
    assert.deepEqual(fs.readFileSync(out),fs.readFileSync(file));
    fs.unlinkSync(out);
    return reused;
  };
  return {a,b,cache,prepare};
}

test('reuses dimensions and padded bytes only for the same source and transform',async t=>{
  const {a,cache,prepare}=setup(t);
  let calls=0;
  const probe=async()=>[++calls,200];
  assert.deepEqual(await cache.dimensions(a,undefined,probe),[1,200]);
  assert.deepEqual(await cache.dimensions(a,undefined,probe),[1,200]);
  assert.equal(await prepare(a,'672x896'),false);
  assert.equal(await prepare(a,'672x896'),true);
  assert.equal(await prepare(a,'832x1120'),false);
  assert.equal(await prepare(a,'832x1120'),true);
  fs.writeFileSync(a,'a larger replacement image');
  assert.equal(await prepare(a,'832x1120'),false);
  assert.deepEqual(await cache.dimensions(a,undefined,probe),[2,200]);
  cache.forget(a);
  assert.equal(await prepare(a,'832x1120'),false);
  fs.unlinkSync(a);
  await assert.rejects(prepare(a,'832x1120'),{code:'ENOENT'});
});

test('memory and entry limits never prevent preparing an uncached image',async t=>{
  for(const opts of [{maxBytes:10},{maxFiles:1}]){
    const {a,b,prepare}=setup(t,opts);
    assert.equal(await prepare(a,'filter'),false);
    assert.equal(await prepare(a,'filter'),true);
    assert.equal(await prepare(b,'filter'),false);
    assert.equal(await prepare(a,'filter'),false);
    fs.writeFileSync(b,'beyond the small test limit');
    assert.equal(await prepare(b,'filter'),false);
    assert.equal(await prepare(b,'filter'),opts.maxFiles===1);
  }
});

test('cancel, conversion errors, and a source changing during conversion do not poison later jobs',async t=>{
  const {a,cache,prepare}=setup(t);
  await prepare(a,'before');
  const signal=AbortSignal.abort();
  await assert.rejects(prepare(a,'before',signal),{name:'AbortError'});
  await assert.rejects(cache.dimensions(a,signal,()=>{}),{name:'AbortError'});
  await assert.rejects(cache.prepare(a,'bad',a+'.tmp',undefined,async()=>{throw Error('decode failed');}),/decode failed/);
  await cache.prepare(a,'changed',a+'.tmp',undefined,async()=>{
    fs.copyFileSync(a,a+'.tmp');fs.writeFileSync(a,'new data after the conversion');
  });
  assert.equal(await prepare(a,'changed'),false);
  assert.equal(await prepare(a,'changed'),true);
});

test('manual INT8 ConvRot checkpoints survive a matching accelerator switch only',()=>{
  const model='custom/alternate_ref2va_pruned_int8_convrot.safetensors';
  const shot={manualWeights:true,model};
  assert.equal(keepRecipeCheckpoint(shot,'ref',[model]),true);
  assert.equal(keepRecipeCheckpoint(shot,'fl',[model]),false);
  assert.equal(keepRecipeCheckpoint(shot,'ref',[]),false);
  assert.equal(keepRecipeCheckpoint({...shot,manualWeights:false},'ref',[model]),false);
  assert.equal(keepRecipeCheckpoint({...shot,model:'D:\\models\\minimax_h3_fl2va_pruned_int8_convrot.safetensors'},'fl',[]),true);
  assert.equal(keepRecipeCheckpoint({...shot,model:'D:\\models\\custom_ref2va_w4a8.safetensors'},'ref',[]),false);
});

test('optimized preset restores model, one LoRA, Spark and stages, leaving scene and seed unchanged',()=>{
  const performance={spectral:'on',spectralSchedule:'custom',spectralStages:'0.65@0,1@2',sparkTopk:0.15,sparkMinRows:0};
  const settings=captureGenerationSettings({steps:4,schedule:'engine',sampler:'euler',videoShift:12,audioShift:3,cfg:1,model:'example.safetensors',lora:'anyflow2_h3_ref2va_33b_4step_bf16.safetensors',strength:1,method:'fold',spark:true,performance,engineConfig:{modelRoot:'models',components:{}}},{weights:true});
  const shot={mode:'fl',model:'old',first:'photo',seed:17,prompt:'voice',extraLoras:[{file:'old_lora'}],width:672,height:896};
  applyGenerationSettings(shot,settings);
  assert.deepEqual([shot.model,shot.lora,shot.strength,shot.method,shot.extraLoras],['example.safetensors',settings.lora,1,'fold',[]]);
  assert.deepEqual([shot.first,shot.seed,shot.prompt,shot.width,shot.height],['photo',17,'voice',672,896]);
  const {options}=servePlan(['render',...accelerationArgs(shot,shot.sampler)],shot);
  assert.equal(options[options.indexOf('--spectral')+1],'on:0.65@0,1@2');
  assert.equal(options[options.indexOf('--spark-min-rows')+1],'0');
});

test('native perf facts retain streamed block count and cache misses without guessing on old logs',()=>{
  const info=inspectRenderLog('cache prompt=miss sheet=hit\n[tela:perf] streamed_blocks=29/50 load=1.2s enc=0.03s dit=35.5s vae=7.1s total=44.1s');
  assert.deepEqual(info.blocks,{total:50,resident:21,streamed:29});
  assert.equal(info.promptCache,'miss');
  assert.equal(inspectRenderLog('cache prompt=miss\ncache prompt=hit').promptCache,'hit');
  assert.equal(inspectRenderLog('cache prompt=unknown').promptCache,undefined);
  assert.equal(inspectRenderLog('[tela:perf] streamed_blocks=55/50').blocks,undefined);
});

test('live readings do not use peaks, partial or stale multi-GPU data',t=>{
  const c=Object.assign(new EventEmitter(),{stdout:new PassThrough()});
  const stop=monitorVram(()=>c);
  t.after(()=>{stop();c.stdout.destroy();});
  const devices=[{index:1},{index:0}];
  c.stdout.write('0, 15200, 16311\n');
  assert.equal(stop.current(devices),undefined);
  c.stdout.write('1, 7000, 8192\n0, 13001, 16311\n');
  assert.deepEqual(stop.current(devices).map(x=>x.usedMiB),[7000,13001]);
  assert.equal(stop.current([{index:0},{index:2}]),undefined);
  t.mock.method(performance,'now',()=>Number.MAX_SAFE_INTEGER);
  assert.equal(stop.current(devices),undefined);
  assert.deepEqual(stop().devices.map(x=>x.usedMiB),[15200,7000]);
  assert.equal(stop.current(devices),undefined);
});

test('memory pressure is reported only with evidence in the current log',()=>{
  const log='codecs preload_codecs degraded to disk (reason=host_ram_insufficient need_gib=14.61)\n[tela:perf] heap_parks=2 streamed_blocks=25/50';
  const result=inspectRenderLog(log);
  assert.equal(result.codecDiskFallback,'host_ram_insufficient');
  assert.equal(result.heapParks,2);
  assert.equal(inspectRenderLog('[tela:perf] heap_parks=0').heapParks,0);
  assert.equal(inspectRenderLog('codecs OK').codecDiskFallback,undefined);
});
