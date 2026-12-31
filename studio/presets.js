import {dwdSchedule,dwdSteps} from './dwd.js';
import {x2Schedule,x2Steps} from './x2.js';
import {longSchedule} from './continuation.js';
import {leaveRemake} from './native-options.js';

export const pausedPreset=shot=>[longSchedule,x2Schedule].includes(shot.schedule);

export const flPikaSchedule='flPika6';
export const refPikaSchedule='refPika6';
export const singularityW4A8='Minimax-h3_Singularity_ref2va_v1.3_Pruned_w4a8.safetensors';

export const defaultVramBudget='12gb';
export function explicitVramBudget(value,fallback=defaultVramBudget){
  const budget=typeof value==='string'||typeof value==='number'?String(value).trim().toLowerCase():'';
  if(!budget||budget==='undefined')return fallback;
  if(['auto','0','off','none'].includes(budget))return defaultVramBudget;
  return /^(?:\d+\.?\d*|\.\d+)$/.test(budget)?budget+'gb':budget;
}

// Applying an accelerator to an explicitly chosen model in the same family
// must not silently swap that checkpoint for the first stock file.
export function keepRecipeCheckpoint(shot,base,available){
  if(!shot.manualWeights||!shot.model||!['ref','fl'].includes(base))return false;
  if(!/^(?:[a-z]:|[\\/])/i.test(shot.model)&&!available.includes(shot.model))return false;
  const name=shot.model.split(/[\\/]/).pop();
  const family=/(?:^|[_-])(ref|fl)2va(?:[_\-.]|$)/i.exec(name)?.[1].toLowerCase();
  // Only recognize the same INT8 ConvRot format as the stock files.
  return family===base&&/(?:^|[_-])int8[_-]convrot(?:[_.-]|$)/i.test(name);
}

// Match known H3 accelerators only when applying a built-in recipe. User
// presets and subsequent edits can still combine any adapters intentionally.
export function isSpeedLora(row){
  if(!row?.file||row.method==='ref')return false;
  const name=row.file.split(/[\\/]/).pop().replace(/\.safetensors$/i,'');
  return /^(?:pika_h3_flex_|anyflow2_h3_|pi_h3_|minimax_h3_(?:fl?2v|ref2v)a?_turbo)/i.test(name)||
    /^(?:minimax[_-]h3[_-])?lightx2v[_-](?:.*[_-])?(?:turbo|\d+step)(?:[_-]|$)/i.test(name);
}

export function generationLoraNames(rows){
  return rows.filter(isSpeedLora).map(row=>{
    const file=row.file.split(/[\\/]/).pop();
    if(/^anyflow2_h3_/i.test(file))return /_t2va_/i.test(file)?'AnyFlow T2VA':/_ref2va_/i.test(file)?'AnyFlow Ref2VA':'AnyFlow';
    if(/^pika_h3_flex_/i.test(file))return 'Pika';
    if(/^pi_h3_/i.test(file))return 'pi-H3';
    return /[_-]silver[_-]/i.test(file)?'LightX2V Silver':'LightX2V';
  });
}

export const generationPresets={
  standard:{label:'Tela標準 · Pika 6ステップ',
    help:'素材に合わせてFL2VAまたはRef2VAの標準モデルとPika LoRAを選びます。',
    base:'auto',settings:{sampler:'lcm',steps:6,cfg:1,videoShift:12,audioShift:3,spark:true,attentionPrecision:'auto',performance:{spectral:'off'}}},
  anyflow2:{label:'AnyFlow 2.0 Ref2VA · 4ステップ',
    help:'Ref2VA向け。専用LoRAと、TelaのAnyFlow 4ステップ設定を適用します。',
    settings:{sampler:'euler',schedule:'engine',steps:4,cfg:1,videoShift:12,audioShift:3,spark:true,performance:{spectral:'off'}},
    base:'ref',lora:'anyflow2_h3_ref2va_33b_4step_bf16.safetensors'},
  anyflowT2va:{label:'AnyFlow 2.0 T2VA · 4ステップ',
    help:'FL2VA／T2VA用のAnyFlow LoRAと、Euler 4ステップ、CFG 1、Shift 12/3を適用します。QKV分割と音声明瞭化はオフになります。',
    settings:{sampler:'euler',schedule:'engine',steps:4,cfg:1,videoShift:12,audioShift:3,spark:true,
      audioPreset:'standard',speechClarity:false,performance:{qkvChunk:'off',spectral:'off'}},
    base:'fl',lora:'anyflow2_h3_t2va_33b_4step_bf16.safetensors'},
  lightx2v:{label:'LightX2V · 8ステップ',
    help:'FL2VA用のTurbo LoRA、Euler 8ステップ、CFG 1、Shift 6/3とLightX2Vのsigma列を適用します。',
    settings:{sampler:'euler',schedule:'turbo8',steps:8,cfg:1,videoShift:6,audioShift:3,spark:true,performance:{spectral:'off'}},
    base:'fl',lora:'minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors',
    alternatives:['minimax_h3_fl2v_turbo_8step_v1.1_768p_comfyui_bf16.safetensors','minimax_h3_fl2v_turbo_8step_v1.0_768p_comfyui_bf16.safetensors']}
};

export const presets={
  [flPikaSchedule]:{label:'FL2VA · Pika 6ステップ',mode:'fl',steps:6,sampler:'lcm',videoShift:12,audioShift:3,
    model:'minimax-h3-fl2va-nvfp4.safetensors',int4Model:'minimax-h3-fl2va-int4.safetensors',lora:'pika_h3_flex_fl2va_comfy_bf16.safetensors'},
  [refPikaSchedule]:{label:'Ref2VA · Pika 6ステップ',mode:'ref',steps:6,sampler:'lcm',videoShift:12,audioShift:3,
    model:'minimax_h3_ref2va_pruned_int8_convrot.safetensors',lora:'pika_h3_flex_ref2va_v1_bf16.safetensors'},
  [longSchedule]:{label:'pi-H3 1.5',steps:4,sampler:'euler',videoShift:12,audioShift:3,longBackend:'none'},
  [dwdSchedule]:{label:'pi-H3 DWD 1.5',steps:dwdSteps,sampler:'piflow',videoShift:12,audioShift:3}
};

export function scheduleFor(shot){
  if(shot.schedule)return shot.schedule;
  // Projects saved before schedules were stored used these two fixed ladders.
  if(shot.mode==='fl'&&shot.steps===8&&/turbo_8step/i.test(shot.lora))return 'turbo8';
  if(shot.mode==='ref'&&shot.steps===6&&/pika_h3_flex/i.test(shot.lora))return 'pika6';
  return 'engine';
}

export function fixedScheduleSteps(schedule){
  if(schedule==='turbo8')return 8;
  if(schedule==='pika6')return 6;
  return presets[schedule]?.mode?presets[schedule].steps:undefined;
}

export function samplerFor(shot){
  const schedule=scheduleFor(shot);
  if(shot.sampler)return shot.sampler;
  if(schedule===dwdSchedule||schedule===longSchedule)return 'piflow';
  if(presets[schedule]?.mode||schedule==='beta57')return presetValues(shot).sampler;
  return 'euler';
}

const recordedPresets={
  [x2Schedule]:{label:'piFlow X2-Stream',steps:x2Steps,sampler:'euler',videoShift:12,audioShift:3,
    minRawT:0,maxRawT:.93,lastStepScale:.6},
  beta57:{label:'Beta57',sampler:'euler',videoShift:12,audioShift:3},
  turbo8:{label:'LightX2V（8ステップ）'},
  custom:{label:'カスタムsigma列'}
};

export const samplerOptions=[['lcm','LCM'],['euler','Euler'],['piflow','pi-Flow'],['euler_ancestral','Euler Ancestral'],['res_2s','RES 2S'],
  ['res_multistep','RES Multistep'],['dpmpp_2m','DPM++ 2M'],['dpmpp_2m_sde','DPM++ 2M SDE'],['er_sde','ER-SDE'],['dpmpp_3m_sde','DPM++ 3M SDE']];
export const samplersWithHistory=new Set(['res_multistep','dpmpp_2m','dpmpp_2m_sde','er_sde','dpmpp_3m_sde']);

export function sigmaKnots(input){
  const entries=String(input??'').trim().split(/[,\s]+/);
  const values=entries.map(Number);
  if(entries.length<2||values.some((value,i)=>!entries[i]||!Number.isFinite(value)||value<0||value>1||(i>0&&Math.fround(values[i-1])<=Math.fround(value))))
    throw Error('sigma列には0〜1の値を降順で2個以上入力してください。');
  return values;
}

export function renderPrompt(shot){
  if(!shot.chunked||!shot.windowPrompt?.trim())return shot.prompt;
  const beats=shot.windowPrompt.trim().split(/\r?\n/).map(text=>text.trim()).filter(Boolean);
  return shot.frames<=(shot.windows?.frames??141)?beats[0]:beats.join(' || ');
}
export {endpointImage} from './shot-inputs.js';

export function presetValues(shot){
  const defaults=presets[shot.schedule]??recordedPresets[shot.schedule];
  return {...defaults,...shot.presetSettings};
}

export function shiftFor(shot){
  const schedule=scheduleFor(shot);
  const preset=presets[schedule]||schedule==='beta57'?presetValues(shot):{};
  return {
    videoShift:shot.videoShift??preset.videoShift??(shot.mode==='fl'?6:12),
    audioShift:shot.audioShift??preset.audioShift??3
  };
}

// Fixed sigma lists describe exactly one step count. A manual count is authoritative.
export function setSamplingSteps(shot,steps){
  const schedule=scheduleFor(shot);
  const count=schedule==='custom'?sigmaKnots(shot.customSigmas).length-1:fixedScheduleSteps(schedule);
  if(count!=null&&steps!=null&&count!==steps){
    Object.assign(shot,{sampler:samplerFor(shot),...shiftFor(shot),schedule:'engine'});
    delete shot.presetSettings;
  }else shot.schedule=schedule;
  shot.steps=steps??count;
}

export function samplingArgs(shot){
  const schedule=scheduleFor(shot),{videoShift}=shiftFor(shot);
  if(schedule==='custom')return ['--knots',sigmaKnots(shot.customSigmas).join(',')];
  if(schedule==='beta57')return ['--knots',beta57Knots(shot.steps,videoShift)];
  if(schedule==='turbo8')return ['--knots',shiftedKnots([1,7/8,6/8,5/8,4/8,3/8,2/8,1/8,0],videoShift)];
  if([flPikaSchedule,refPikaSchedule,'pika6'].includes(schedule))return ['--knots',flPikaKnots(videoShift)];
  return ['--steps',String(shot.steps)];
}

// A recipe contains controls, never a shot, prompt, media IDs or an output path.
export function captureGenerationSettings(shot,{weights=false,seed=false}={}){
  const schedule=scheduleFor(shot);
  const saved={
    sampler:samplerFor(shot),schedule,steps:shot.steps,cfg:shot.cfg??1,...shiftFor(shot),
    customSigmas:schedule==='custom'?(shot.customSigmas??''):'',
    attentionPrecision:shot.attentionPrecision||'auto',budget:explicitVramBudget(shot.budget),
    spark:shot.spark!==false,performance:shot.performance??{},
    audioPreset:shot.audioPreset||'standard',speechClarity:shot.speechClarity===true,
    chunked:shot.chunked===true,windows:shot.windows??{}
  };
  if(shot.mode==='ref'||(!shot.mode&&shot.refTokens!==undefined))saved.refTokens=shot.refTokens||'full';
  if(shot.keyframeUntil!=null)saved.keyframeUntil=shot.keyframeUntil;
  if(shot.remake){
    saved.remake=true;
    if(shot.audio==='forced'||shot.audio==='generate')saved.audio=shot.audio;
  }
  if(shot.controlNet){
    const {enabled,file,strength,start,end}=shot.controlNet;
    saved.controlNet={enabled,strength,start,end,...(weights?{file}:{})};
  }
  if(seed)saved.seed=shot.seed??-1;
  if(weights){
    const components={...shot.engineConfig?.components};
    if(schedule===dwdSchedule){
      const legacy=shot.presetSettings?.weights;
      for(const [key,field] of Object.entries(presetComponentFields))if(legacy?.[field])components[key]=legacy[field];
      if(legacy?.adapter)components['dwd-adapter']=legacy.adapter;
    }
    Object.assign(saved,{
      model:schedule===dwdSchedule?shot.presetSettings?.weights?.model||shot.model:shot.model,
      lora:shot.lora||'',strength:shot.strength??1,method:shot.method||'branch',
      extraLoras:(shot.extraLoras||[]).filter(row=>row.file),
      engineConfig:{modelRoot:shot.engineConfig?.modelRoot,components}
    });
    if(saved.refTokens!==undefined)saved.codecLora=shot.codecLora||'';
  }
  setSamplingSteps(saved,saved.steps);
  return structuredClone(saved);
}

export function applyGenerationSettings(shot,settings){
  const weights=Object.hasOwn(settings,'model'),seed=Object.hasOwn(settings,'seed');
  const values=captureGenerationSettings(settings,{weights,seed});
  if(shot.mode!=='ref'){delete values.refTokens;delete values.codecLora;}
  if(weights)shot.manualWeights=true;
  if(values.controlNet)values.controlNet={...shot.controlNet,...values.controlNet};
  else if(shot.controlNet)shot.controlNet.enabled=false;
  if(!values.remake)leaveRemake(shot);
  if(values.remake&&values.audio){
    shot.sound='';
    delete shot.audioRange;
  }
  delete shot.presetSettings;
  Object.assign(shot,values);
}

export const presetComponentFields={
  'text-encoder':'textEncoder','video-vae':'encodeVae','video-vae-decode':'decodeVae','audio-vae':'audioVae'
};

export function usesComponent(shot,key){
  if(key==='dwd-adapter')return shot.schedule===dwdSchedule;
  if(key==='text-encoder'||key==='plato-key')return true;
  if(key==='image-vae')return shot.mode==='still';
  if(shot.mode==='still')return false;
  if(key==='audio-vae')return shot.audio!=='none';
  if(key==='video-vae-decode')return shot.schedule!==dwdSchedule;
  return key==='video-vae';
}

function shiftedKnots(values,videoShift){
  return values.map(t=>Number((videoShift*t/(1+(videoShift-1)*t)).toFixed(6))).join(',');
}

// Pika's six noise levels before applying the video shift.
export function flPikaKnots(videoShift){
  return shiftedKnots([1,.75,.5,.25,.1,.04,0],videoShift);
}

const beta57Default='1,0.989805375,0.968609865,0.932714617,0.871938980,0.763505402,0.563134978,0.235294118,0';
let beta57Cdf;
export function beta57Knots(steps,videoShift){
  if(steps===8&&videoShift===12)return beta57Default;
  if(!beta57Cdf){
    // With t = sin²(theta), the Beta(.5,.7) density is proportional to cos(theta)^.4.
    const bins=8192;
    beta57Cdf=new Float64Array(bins+1);
    for(let i=0;i<bins;i++)beta57Cdf[i+1]=beta57Cdf[i]+Math.cos((i+.5)*Math.PI/(2*bins))**.4;
  }
  const bins=beta57Cdf.length-1;
  const sigmas=Array.from({length:steps},(_,i)=>{
    const q=(1-i/steps)*beta57Cdf[bins];
    let lo=0,hi=bins;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(beta57Cdf[mid]<q)lo=mid;else hi=mid;
    }
    const theta=(lo+(q-beta57Cdf[lo])/(beta57Cdf[hi]-beta57Cdf[lo]))*Math.PI/(2*bins);
    const t=(Math.round(Math.sin(theta)**2*999)+1)/1000;
    return Number((videoShift*t/(1+(videoShift-1)*t)).toFixed(9));
  });
  return [...sigmas,0].join(',');
}
