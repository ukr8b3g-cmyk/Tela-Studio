import {dwdSchedule,dwdSteps} from './dwd.js';
import {x2Schedule,x2Steps} from './x2.js';
import {longSchedule} from './continuation.js';

export const flPikaSchedule='flPika6';
export const refPikaSchedule='refPika6';

export const presets={
  [flPikaSchedule]:{label:'FL2VA · Pika 6ステップ',mode:'fl',steps:6,sampler:'lcm',videoShift:12,audioShift:3,
    model:'minimax-h3-fl2va-nvfp4.safetensors',int4Model:'minimax-h3-fl2va-int4.safetensors',lora:'pika_h3_flex_fl2va_comfy_bf16.safetensors'},
  [refPikaSchedule]:{label:'Ref2VA · Pika 6ステップ',mode:'ref',steps:6,sampler:'euler',videoShift:12,audioShift:3,
    model:'minimax-h3-ref2va-nvfp4.safetensors',int4Model:'minimax-h3-ref2va-int4.safetensors',lora:'pika_h3_flex_ref2va_v1_bf16.safetensors'},
  [x2Schedule]:{label:'piFlow X2-Stream',steps:x2Steps,sampler:'euler',videoShift:12,audioShift:3,minRawT:0,maxRawT:.93,lastStepScale:.6},
  [longSchedule]:{label:'pi-H3 1.5 · 長尺',steps:4,sampler:'euler',videoShift:12,audioShift:3,longBackend:'tela'},
  [dwdSchedule]:{label:'pi-H3 DWD 1.5',steps:dwdSteps,sampler:'piflow',videoShift:12,audioShift:3}
};

export function presetValues(shot){
  const defaults=shot.schedule==='beta57'?{label:'保存済みのスケジュール',sampler:'euler',videoShift:12,audioShift:3}:presets[shot.schedule];
  return {...defaults,...shot.presetSettings};
}

export function applyPreset(shot,id){
  const {steps,mode,model,lora}=presets[id];
  Object.assign(shot,{schedule:id,steps,presetSettings:{},cfg:1});
  if(mode)Object.assign(shot,{mode,model,lora,strength:1,method:'branch',extraLoras:[],spark:true});
  else {
    if(!['generate','none'].includes(shot.audio))shot.audio='generate';
    if(id===x2Schedule)shot.x2Attention='spark';
    if(id===dwdSchedule||id===longSchedule)shot.spark=false;
  }
}

// Pika's six noise levels before applying the video shift.
export function flPikaKnots(videoShift){
  return [1,.75,.5,.25,.1,.04,0].map(t=>Number((videoShift*t/(1+(videoShift-1)*t)).toFixed(6))).join(',');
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
