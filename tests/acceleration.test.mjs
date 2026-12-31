import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {accelerationArgs} from '../studio/acceleration.js';
import {generationPresets} from '../studio/presets.js';
import {inspectRenderLog,nativeAttentionResult,spectralResult} from '../studio/render-log.mjs';
import {servePlan} from '../studio/resident.mjs';
import {monitorVram} from '../studio/vram-monitor.mjs';

const shot={mode:'fl',width:704,height:896,frames:124,steps:4,prompt:'Test',spark:true};
const options=(performance,overrides={})=>accelerationArgs({...shot,...overrides,performance},'euler');
const value=(args,name)=>args.includes(name)?args[args.indexOf(name)+1]:undefined;

test('presets keep their sampling and opt into Spark without enabling spectral tracing',()=>{
  for(const [key,steps,sampler] of [['standard',6,'lcm'],['anyflow2',4,'euler'],['anyflowT2va',4,'euler'],['lightx2v',8,'euler']]){
    const preset=generationPresets[key].settings;
    assert.deepEqual([preset.steps,preset.sampler,preset.spark,preset.performance.spectral],[steps,sampler,true,'off']);
  }
  const t=generationPresets.anyflowT2va.settings;
  assert.equal(t.performance.qkvChunk,'off');
  assert.equal(t.speechClarity,false);
  assert.equal(t.audioPreset,'standard');
});

test('old shots take native defaults, and the engine evaluates the actual layout',()=>{
  const args=options(undefined,{spark:undefined,width:32,height:32,frames:5,steps:1});
  assert.deepEqual(args,['--spark','on','--spark-warmup','0.2','--spark-topk','0.2',
    '--spark-min-rows','12288','--spark-reblock-reuse','on','--spectral','off']);
  assert.deepEqual(options({sparkTopk:0},{spark:false}),['--spark','off','--spectral','off']);
  const custom=options({sparkWarmup:0,sparkTopk:.1,sparkMinRows:0,sparkReblockReuse:false});
  for(const [key,expected] of [['warmup','0'],['topk','0.1'],['min-rows','0'],['reblock-reuse','off']])
    assert.equal(value(custom,'--spark-'+key),expected);
});

test('CLI and resident startup agree, including custom mode and explicit zero values',()=>{
  for(const [config,expected] of [
    [{spectral:'off'},'off'],[{spectral:'on'},'on:0.01:0.65'],
    [{spectral:'speed',spectralDelta:.25,spectralMinScale:0},'speed:0.25:0'],
    [{spectral:'speed',spectralSchedule:'custom',spectralStages:' 0.65@0, 1@2 '},'speed:0.65@0,1@2'],
    [{spectral:'on',spectralSchedule:'custom',spectralStages:'36×28@0,56x44@2'},'on:36x28@0,56x44@2']
  ]){
    const args=options(config),plan=servePlan(['render',...args,'--steps','4','--seed','42'],shot);
    assert.equal(value(args,'--spectral'),expected);
    assert.deepEqual(plan.options,args);
    assert.deepEqual(plan.body,{prompt:'Test',steps:4,seed:42});
  }
});

test('reject only active invalid settings and leave other shots untouched',()=>{
  for(const bad of [{sparkTopk:1},{sparkTopk:0},{sparkWarmup:-.1},{sparkMinRows:1.2},{sparkReblockReuse:'off'},
    {spectral:'on',spectralDelta:0},{spectral:'speed',spectralMinScale:1.1}])assert.throws(()=>options(bad));
  for(const spectralStages of ['','0.65@1','0.6@0,1@4','0.9@0,0.6@1','0.5@0,1@0','9x12@0','58x44@0'])
    assert.throws(()=>options({spectral:'on',spectralSchedule:'custom',spectralStages}));
  const active={...shot,performance:{spectral:'on'}};
  for(const sampler of ['lcm','euler','piflow','res_multistep','dpmpp_2m'])
    assert.doesNotThrow(()=>accelerationArgs(active,sampler));
  assert.throws(()=>accelerationArgs(active,'euler',true),/Spectral/);
  assert.throws(()=>accelerationArgs(active,'euler_a'),/Spectral/);
  assert.throws(()=>options({spectral:'speed'},{edit:{}}),/FaceFix/);
  assert.doesNotThrow(()=>accelerationArgs(shot,'euler_a',true));
  assert.equal(value(options({spectral:'on'},{spark:false}),'--spark'),'off');
  assert.equal(value(options({spectral:'on'},{chunked:true}),'--spectral'),'on:0.01:0.65');
});

test('Steppe v0.5.18 does not receive v0.6.3-only options',()=>{
  const steppe={upscale:'steppe'};
  const args=options({},steppe);
  assert(!args.includes('--spark-reblock-reuse')&&!args.includes('--spectral'));
  assert.equal(value(args,'--spark-topk'),'0.2');
  assert.throws(()=>options({spectral:'on'},steppe),/Steppe/);
  assert.equal(spectralResult(args,''),undefined);
});

test('attention is based on evidence, not the Spark banner or a change of resolution',()=>{
  const result=log=>nativeAttentionResult(shot,log,'foo.bar.mma_fp8.mma_int8');
  assert.equal(result('attention Spark fidelity 0.2').actual,'unknown');
  assert.equal(result('plan spark_skipped=dense').evidence,'fallback');
  assert.equal(result('[tela:perf:warn] spark_fallback(x2: dense)').actual,'unknown');
  assert.equal(nativeAttentionResult({...shot,spark:false},'').actual,'dense');
  const log=['dense','spark','spark','spark'].map((m,i)=>'attention execution_step='+(i+1)+'/4 method='+m).join('\n');
  const a=result(log);
  assert.deepEqual([a.actual,a.denseSteps,a.sparkSteps,a.sparse],['spark',1,3,'INT8']);
  assert.equal(result(log+'\ncontext_window mode=average windows=2').sparkSteps,undefined);
  assert.equal(result(log+'\nattention execution_step=1/4 method=spark').sparkSteps,undefined);
});

test('history uses logged latent H x W, bypasses and unconfirmed runs stay distinct',()=>{
  const args=options({spectral:'speed'});
  const observed=spectralResult(args,[
    'spectral   stage 36x28 ref_scale=0.65 cond_rows=600->300',
    'spectral   step=2 36x28->56x44 r=0.65',
    '[tela:perf:warn] dynamic_layout_cache_disable(x1: spectral_trace disables ref_cache and reuse)'
  ].join('\n'));
  assert.deepEqual(observed.stages,[{width:448,height:576},{width:704,height:896}]);
  assert.deepEqual(observed.changes,[2]);
  assert.deepEqual(observed.refScales,[.65]);
  assert.equal(observed.cacheDisabled,true);
  assert.equal(observed.actual,'active');
  assert.equal(spectralResult(args,'spectral bypassing coarse tracing (steps=1, forced_full_step=0)').actual,'bypassed');
  assert.equal(spectralResult(args,'').actual,'unknown');
  assert.equal(spectralResult(options({}),'').actual,'off');
  const perf=inspectRenderLog('[tela:perf] fusion=ON qkv_chunk=OFF enc=0.11s dit=3.24s vae=0.23s total=4.23s peak_vram=10.45GiB');
  assert.deepEqual(perf.stageSeconds,{encode:.11,dit:3.24,vae:.23});
  assert.deepEqual([perf.qkvChunk,perf.renderMs,perf.enginePeakGiB],[0,4230,10.45]);
});

test('peak sampler separates devices, skips missing samples and terminates with its job',()=>{
  const child=Object.assign(new EventEmitter(),{pid:123,stdout:new PassThrough(),exitCode:null,kill(){this.killed=true;}});
  const stop=monitorVram(()=>child);
  child.stdout.write('invalid\n0, 4567, 16384\n1, 7000, 8192\n0, 10000, 16384\n0, 6000, 16384\n');
  assert.deepEqual(stop(),{intervalMs:250,devices:[
    {index:0,usedMiB:10000,totalMiB:16384},{index:1,usedMiB:7000,totalMiB:8192}
  ]});
  assert(child.killed);
  assert.equal(monitorVram(()=>{throw Error('nvidia-smi unavailable')})(),undefined);
});
