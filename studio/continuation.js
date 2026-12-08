export const longSchedule='piflowLong';
export const longModel='PRISM_DMAD_PDMD_int8.safetensors';
export const longTextEncoder='qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors';
export const longVideoVae='minimax_h3_video_vae_int8_convrot.safetensors';
export const longAudioVae='minimax_h3_audio_vae_fp32.safetensors';

export const longBackendFor=shot=>{
  const saved=shot.presetSettings?.longBackend;
  return saved==='tela'||saved==='continuum'?'tela':'none';
};
export const dwdBackendFor=(shot,available)=>available&&shot.presetSettings?.longBackend!=='none'?'tela':'none';
export const longLabel=backend=>({none:'なし',tela:'Tela B',continuum:'Continuum V3.9'})[backend];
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
