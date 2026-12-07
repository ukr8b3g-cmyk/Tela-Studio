export const longSchedule='piflowLong';
export const longModel='PRISM_DMAD_PDMD_int8.safetensors';
export const longTextEncoder='qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors';
export const longVideoVae='minimax_h3_video_vae_int8_convrot.safetensors';
export const longAudioVae='minimax_h3_audio_vae_fp32.safetensors';

export const longBackendFor=shot=>{
  const saved=shot.presetSettings?.longBackend;
  return saved==='none'||saved==='continuum'?saved:'tela';
};
export const dwdBackendFor=(shot,available)=>available&&shot.presetSettings?.longBackend!=='none'?'tela':'none';
export const longLabel=backend=>({none:'なし',tela:'Tela B（標準）',continuum:'Continuum V3.9'})[backend];
export const dwdRuntimeHint='DWD 1.5でTela Bを使うには対応版のTelaが必要です。現在は1回で生成します。';
export const dwdContinuumHint='DWD 1.5の長尺生成にはTela Bを選べます。';

export function longWindows(frames,steps){
  const window=141, overlap=22, stride=window-overlap;
  if(frames<=window)return {renderFrames:frames,args:[]};
  const blend=steps>1?'warmup:'+Math.min(3,steps-1)+':5':'pin:5';
  return {
    renderFrames:window+Math.ceil((frames-window)/stride)*stride,
    args:['--window-frames',String(window),'--window-overlap',String(overlap),'--window-rope','local','--window-blend',blend]
  };
}

export function continuumPlan(frames){
  const seconds=frames/24;
  // V3.9 accepts up to 16 chunks of 4–30 seconds each.
  if(seconds>16*30)return null;
  const chunks=Math.min(16,Math.max(1,Math.round(seconds/5)));
  return {chunks,chunkSeconds:Math.max(4,seconds/chunks)};
}

export function continuumGraph({shot,seed,first,last,id,weights,preset}){
  const node=(class_type,inputs)=>({class_type,inputs});
  const {chunks,chunkSeconds}=continuumPlan(shot.frames);
  const graph={
    '1':node('UNETLoader',{unet_name:weights.model,weight_dtype:'default'}),
    '2':node('Load LakonLab Adapter',{model:['1',0],adapter_name:weights.adapter,adapter_strength:weights.adapterStrength}),
    '3':node('CLIPLoader',{clip_name:weights.textEncoder,type:'minimax',device:'default'}),
    '4':node('VAELoader',{vae_name:weights.encodeVae}),
    '5':node('VAELoader',{vae_name:weights.audioVae}),
    '7':node('KSamplerSelect',{sampler_name:'euler'}),
    '8':node('pi-Flow Scheduler',{model:['19',0],steps:shot.steps,min_raw_t:0,max_raw_t:1,final_step_size_scale:.5}),
    '15':node('SaveVideo',{video:['33',0],filename_prefix:id+'/result',format:'mp4',codec:'h264'}),
    '18':node('ModelAttentionBackend',{model:['2',0],attention:'comfy kitchen attention'}),
    '19':node('MiniMaxH3SigmaShift',{model:['18',0],shift_video:preset.videoShift,shift_audio:preset.audioShift}),
    '22':node('PrimitiveStringMultiline',{value:shot.prompt}),
    '30':node('H3ContinuumSamplerV39',{
      model:['19',0],clip:['3',0],video_vae:['4',0],audio_vae:['5',0],sampler:['7',0],sigmas:['8',0],
      sequence_prompt:['22',0],prompt_mode:'Fixed',chunks,chunk_seconds:chunkSeconds,aspect:'Auto from First Image',
      preset:'Draft — 0.30 MP',custom_mp:.3,continuity:'Balanced — 22 frames',base_seed:seed,audio_continuity:true,
      diagnostics:'Detailed Report',reroll_from_chunk:'Auto',reroll_nonce:0,strict_compatibility:false,debug:true,
      show_preview:false,run_storage:'Off',run_name:id,reference_size:'Match Output',project_id:id,
      video_reference_size:'Efficient - 0.4 MP',continuation_backend:'Standard',generation_mode:'Full Run',
      review_action:'Continue / Next',take_group:0,take_revision_id:'',take_action:'Automatic',
      size_source:'Manual',width:shot.width,height:shot.height}),
    '31':node('H3DecodeCacheHelper',{video_samples:['30',0],video_vae:['41',0],audio_samples:['30',1],audio_vae:['5',0],
      cache_mode:'Off',ram_budget_mb:256,disk_budget_gb:8,reset_token:0}),
    '32':node('H3ContinuumAssembleSeamV35',{images:['31',0],audio:['31',1],assembly_plan:['30',2],
      exact_total_duration:true,audio_seam:'Auto',video_seam:'Auto',buffer_backend:'Disk-backed',diagnostics:'Detailed Report'}),
    '33':node('CreateVideo',{images:['32',0],...(shot.audio==='none'?{}:{audio:['32',1]}),fps:24}),
    '36':node('PreviewAny',{source:['30',3]}),
    '37':node('PreviewAny',{source:['32',2]}),
    '41':node('VAELoader',{vae_name:weights.decodeVae})
  };
  for(const [key,name,index] of [['first_frame',first,'21'],['last_frame',last,'24']]){
    if(!name)continue;
    graph[index]=node('LoadImage',{image:name});
    graph['30'].inputs[key]=[index,0];
  }
  return graph;
}
