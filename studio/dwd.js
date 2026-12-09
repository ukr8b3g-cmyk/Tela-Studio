export const dwdSchedule='piflowDwd15';
export const dwdSteps=4;
export const dwdModel='PRISM_DMAD_PDMD_int8.safetensors';
export const dwdNativeModel='minimax_h3_fl2va_pruned_int8_convrot.safetensors';
export const dwdAdapter='pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors';

export const dwdCheckpoint=shot=>shot.presetSettings?.weights?.model||shot.model||dwdNativeModel;
export const dwdAdapterFor=shot=>shot.presetSettings?.weights?.adapter||shot.engineConfig?.components?.['dwd-adapter']||dwdAdapter;

export function dwdGraph(graph){
  const node=(class_type,inputs)=>({class_type,inputs});
  graph['1'].inputs.unet_name=dwdModel;
  graph['2'].inputs.adapter_name=dwdAdapter;
  graph['6'].inputs.first_frame=['21',0];
  graph['8'].inputs={model:['20',0],steps:dwdSteps,min_raw_t:0,max_raw_t:1,final_step_size_scale:0.5};
  graph['9'].inputs.model=['20',0];
  graph['12']=node('DWD Decode',{samples:['11',0]});
  graph['14']=node('CreateVideo',{images:['12',0],audio:['13',0],fps:24});
  graph['15']=node('SaveVideo',{video:['14',0],filename_prefix:'',format:'mp4','format.codec':'h264'});
  graph['18']=node('ModelAttentionBackend',{model:['2',0],attention:'comfy kitchen attention'});
  graph['19'].inputs.model=['18',0];
  graph['20']=node('BlockSparseAttention',{model:['19',0],selection:'sol-attn','selection.tau':1.3,
    start_percent:0.1,end_percent:1,dense_blocks:'',min_tokens:0,extra_tokens:256,
    sink_conditioning:'exact_kv_and_rows',verbose:true});
  delete graph['23'];
  delete graph['30'];
  delete graph['41'];
  return graph;
}

export function dwdRunSettings(graph){
  const scheduler=graph['8'].inputs, sparse=graph['20']?.inputs, shift=graph['19'].inputs;
  return {version:'1.5',steps:scheduler.steps,sampler:graph['7'].inputs.sampler_name,schedule:graph['8'].class_type,
    minRawT:scheduler.min_raw_t,maxRawT:scheduler.max_raw_t,lastStepScale:scheduler.final_step_size_scale,
    shiftVideo:shift.shift_video,shiftAudio:shift.shift_audio,decoder:graph['12'].class_type,
    denseAttention:graph['18'].inputs.attention,sparseAttention:sparse?.selection??'off',tau:sparse?.['selection.tau'],
    startPercent:sparse?.start_percent,endPercent:sparse?.end_percent};
}
