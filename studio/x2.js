export const x2Schedule='piflowX2';
export const x2Weights={
  model:'minimax_h3_fl2va_pruned_int8_convrot.safetensors',
  adapter:'pi_h3_2step_adapter.safetensors',adapterStrength:1,
  textEncoder:'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors',
  encodeVae:'minimax_h3_video_vae_int8_convrot.safetensors',
  audioVae:'minimax_h3_audio_vae_fp32.safetensors',
  decodeVae:'h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors'
};
export const x2Steps=2;
export const x2Grid=64;
export const x2WorkingSize=shot=>[shot.width/2,shot.height/2];
export function x2Knots(steps,{videoShift,minRawT,maxRawT,lastStepScale}){
  const last=minRawT+(maxRawT-minRawT)*lastStepScale/(steps-1+lastStepScale);
  const sigmas=Array.from({length:steps},(_,index)=>{
    const raw=steps===1?maxRawT:maxRawT+(last-maxRawT)*index/(steps-1);
    return videoShift*raw/(1+(videoShift-1)*raw);
  });
  return [...sigmas,0].join(',');
}
const legacy=new Set(['piflowX4','piflowX4Four','piflowX4Four15']);

const needsMigration=choice=>legacy.has(choice?.schedule)||(choice?.schedule===x2Schedule&&choice.steps!==x2Steps&&!choice.presetSettings);

export function migrateX2Shot(shot){
  if(!needsMigration(shot)&&!Object.values(shot.modeChoices||{}).some(needsMigration))return shot;
  const next={...shot};
  if(legacy.has(next.schedule)){
    Object.assign(next,{schedule:x2Schedule,steps:x2Steps,width:shot.width*2,height:shot.height*2});
    if(Number.isFinite(shot.megapixels))next.megapixels=shot.megapixels*4;
  }
  if(next.schedule===x2Schedule&&!next.presetSettings)next.steps=x2Steps;
  if(shot.modeChoices)next.modeChoices=Object.fromEntries(Object.entries(shot.modeChoices).map(([mode,choice])=>
    [mode,needsMigration(choice)?{...choice,schedule:x2Schedule,steps:x2Steps}:choice]));
  return next;
}

export const x2AttentionFor=shot=>shot.x2Attention??'spark';
export const x2AttentionLabels={spark:'Spark Attention',dense:'Dense',mixed:'Spark Attention＋Dense',unknown:'記録なし'};

export function x2AttentionResult(requested,log){
  if(requested==='dense')return {requested,actual:'dense'};
  const spark=/sparse:spark_comfy_native|Spark-H3\] active on SM/.test(log);
  const dense=/BlockSparseAttention: dense \(/.test(log);
  const fallback=/unexpected_fallbacks=\[[^\]\s]/.test(log);
  const actual=spark&&(dense||fallback)?'mixed':spark?'spark':dense?'dense':'unknown';
  return {requested,actual};
}
