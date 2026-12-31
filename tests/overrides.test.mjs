import test from 'node:test';
import assert from 'node:assert/strict';
import {applyGenerationSettings,captureGenerationSettings,explicitVramBudget,
  flPikaSchedule,refPikaSchedule,isSpeedLora,samplerOptions,samplersWithHistory,
  samplingArgs,setSamplingSteps,shiftFor} from '../studio/presets.js';
import {longWindowArgs} from '../studio/continuation.js';
import {servePlan} from '../studio/resident.mjs';

test('Switching a built-in recipe recognizes H3 accelerators in folders, including LightX2V Silver',()=>{
  const silver='minimax_h3_LightX2V_Silver_ref2v_8step_50-50_fro0995_turbo_lora.safetensors';
  const rows=[{file:'H3/'+silver,method:'fold'},{file:'folder\\'+silver.toUpperCase(),method:'branch'},
    {file:'style.safetensors'},{file:'codecopsd_minimax_h3_ref2va.safetensors',method:'ref'}];
  assert.deepEqual(rows.filter(isSpeedLora),rows.slice(0,2));
  for(const name of ['anyflow2_h3_ref2va_33b_4step_bf16','anyflow2_h3_t2va_33b_4step_bf16',
    'pika_h3_flex_ref2va_v1_bf16','pika_h3_flex_fl2va_comfy_bf16','minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16']){
    assert.ok(isSpeedLora({file:'H3/'+name+'.safetensors'}),name);
  }
  assert.ok(!isSpeedLora({file:silver,method:'ref'}));
  assert.ok(!isSpeedLora({file:'illustration_lightx2v_style.safetensors'}));
  // Saving/loading a user recipe must not run the built-in accelerator replacement.
  const shot={mode:'fl',steps:4,model:'m',lora:'a',extraLoras:rows,engineConfig:{modelRoot:'models'}};
  const next={mode:'fl'};
  applyGenerationSettings(next,captureGenerationSettings(shot,{weights:true}));
  assert.deepEqual(next.extraLoras,rows);
});

test('Manual steps replace an incompatible fixed ladder and preserve all other sampling and model choices',()=>{
  for(const [schedule,steps] of [[flPikaSchedule,6],[refPikaSchedule,6],['pika6',6],['turbo8',8],['custom',3]]){
    const shot={mode:'fl',model:'m',lora:'adapt',sampler:'lcm',schedule,steps,cfg:1.25,
      customSigmas:'1, 0.7, 0.3, 0',audioShift:2.25,prompt:'test'};
    const shift=shiftFor(shot);
    setSamplingSteps(shot,steps);
    const args=samplingArgs(shot);
    assert.equal(args[0],'--knots');
    assert.equal(args[1].split(',').length,steps+1);
    const fixed=servePlan(['render',...args],shot);
    assert.equal('steps' in fixed.body,false);
    assert.deepEqual(fixed.options,args);
    const restored=captureGenerationSettings({...shot,steps:11});
    assert.equal(restored.schedule,'engine');
    setSamplingSteps(shot,11);
    assert.equal(shot.schedule,'engine');assert.equal(shot.steps,11);
    assert.equal(shot.model,'m');assert.equal(shot.lora,'adapt');
    assert.equal(shot.sampler,'lcm');assert.equal(shot.cfg,1.25);assert.deepEqual(shiftFor(shot),shift);
    assert.equal(shot.customSigmas,'1, 0.7, 0.3, 0');
    assert.deepEqual(samplingArgs(shot),['--steps','11']);
    const manual=servePlan(['render',...samplingArgs(shot)],shot);
    assert.equal(manual.body.steps,11);assert(!manual.options.includes('--knots'));
  }
});

test('Default Pika and LightX2V knots match the released ladders and respond to explicit shifts',()=>{
  for(const [schedule,videoShift,expected] of [
    [flPikaSchedule,12,[1,.972973,.923077,.8,.571429,.333333,0]],
    ['turbo8',6,[1,.976744,.947368,.909091,.857143,.782609,.666667,.461538,0]]]){
    const base={schedule,videoShift,mode:'fl',steps:expected.length-1};
    assert.deepEqual(samplingArgs(base)[1].split(',').map(Number),expected);
    assert.notEqual(samplingArgs({...base,videoShift:9.5})[1],samplingArgs(base)[1]);
  }
  const b={schedule:'beta57',steps:8,videoShift:12};
  setSamplingSteps(b,12);assert.equal(b.schedule,'beta57');assert.equal(samplingArgs(b)[1].split(',').length,13);
});

test('A user-supplied ladder stays intact and invalid data does not replace a valid count',()=>{
  const shot={schedule:'custom',customSigmas:'1,0.92,0.81,0.71,0'};
  setSamplingSteps(shot);assert.equal(shot.steps,4);
  assert.deepEqual(samplingArgs(shot),['--knots',shot.customSigmas]);
  shot.customSigmas='1,0.8,0.8,0';
  assert.throws(()=>setSamplingSteps(shot),/sigma/);assert.equal(shot.steps,4);
});

test('Custom window settings apply only to a real split, and survive a preset round trip',()=>{
  const windows={frames:141,overlap:22,blend:'warmup:4:5',rope:'global'};
  const restored=captureGenerationSettings({mode:'fl',steps:6,chunked:true,windows});
  assert.deepEqual(longWindowArgs(362,6,restored.windows),
    ['--window-frames','141','--window-overlap','22','--window-rope','global','--window-blend','warmup:4:5']);
  assert.deepEqual(longWindowArgs(124,6,{...windows,overlap:141}),[]);
  assert.throws(()=>longWindowArgs(362,6,{...windows,overlap:141}));
  assert.throws(()=>longWindowArgs(362,6,{...windows,rope:'unknown'}));
  assert.ok(longWindowArgs(362,6).includes('local'));
  assert.ok(samplerOptions.some(([id])=>id==='res_2s'));
  assert.equal(samplersWithHistory.has('res_2s'),false);assert.equal(samplersWithHistory.has('dpmpp_2m'),true);
});

test('VRAM budget accepts bare GB values and keeps explicit units, with 12 GB as the default',()=>{
  for(const [raw,value] of [[undefined,'12gb'],['auto','12gb'],['11.5','11.5gb'],[16,'16gb'],['7230MB','7230mb']]){
    assert.equal(explicitVramBudget(raw),value);
  }
});
