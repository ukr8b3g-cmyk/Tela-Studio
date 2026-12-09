const phases = [
  ['モデル読込', /.*/],
  ['プロンプト・素材の準備', /(?:weights\s+\S|text_encoder prefix=|text_weights host=)/],
  ['映像を生成中', /(?:dit_stream resident=|plan spark_fallback=)/],
  ['デコード中', /(?:decode video_vae:|image_vae loaded|video_vae loaded ViT3DDecoder)/],
  ['出力仕上げ', /(?:stages prompt_ms=|clip i=\d+\/\d+)/]
];

export function inspectRenderLog(text){
  const capture = pattern => pattern.exec(text)?.[1]?.trim() || null;
  const phase = phases.findLastIndex(([,pattern])=>pattern.test(text));
  const seconds = capture(/total=([\d.]+)s/);
  const codec = /\bcodec_opsd\b[^\r\n]*?gaze_ms=([\d.]+) sheet=(\d+)\/(\d+) guide=(\d+)\/(\d+) text=(\d+) total_rows=(\d+)/.exec(text);
  const steppe=/\bsteppe\s+steps=(\d+) input=(\d+)x(\d+) output=(\d+)x(\d+) ms=([\d.]+)/.exec(text);
  const qkv=[...text.matchAll(/^\[tela:perf\][ \t]+qkv_chunk=(ON|OFF)\b([^\r\n]*)/gm)].at(-1);
  const qkvSize=qkv?.[2].match(/\bvram_plan=[^\r\n]*\bqkv_chunk=(\d+)\b/)?.[1];
  const qkvChunk=qkv?.[1]==='OFF'?0:qkv?Number(qkvSize)||'on':undefined;
  return {
    qkvChunk,
    model:capture(/\bweights[ \t]+(.+?) *\|/) || capture(/loaded_checkpoint (.+)/),
    lora:capture(/\bLoRAs[ \t]+([^\r\n]+)/),
    vae:capture(/decode video_vae:\s*(\S+)/) || capture(/image_vae loaded [^\r\n]*?file=(\S+)/) || capture(/\bvae\s+(\S+\.safetensors)/),
    version:capture(/\bsfumato\s*-\s*tela v(\d+\.\d+\.\d+)\b/),
    gpu:capture(/\bgpu[ \t]+([^\r\n]+)/),
    renderMs:seconds?Math.round(Number(seconds)*1000):null,
    codecOpsd:codec?{gazeMs:+codec[1],imageKept:+codec[2],imageTotal:+codec[3],guideKept:+codec[4],guideTotal:+codec[5],promptRows:+codec[6],totalRows:+codec[7]}:undefined,
    steppe:steppe?{steps:+steppe[1],input:[+steppe[2],+steppe[3]],decoded:[+steppe[4],+steppe[5]],elapsedMs:+steppe[6]}:undefined,
    phase:phase+1, label:phases[phase][0], phases:phases.length
  };
}

// Tela v0.4.33 uses 32 px per video token and requires 12,288 total rows for Spark.
// Auto uses the output grid, so adding conditioning cannot make a small canvas qualify.
const sparkMinRows=12288;
export function nativeAttentionPlan(shot){
  const latentFrames=shot.mode==='still'?1:2+(shot.frames-5)/17*5;
  const spatialRows=(shot.width/32)*(shot.height/32);
  const targetRows=spatialRows*latentFrames;
  const sparkRequested=shot.spark!==false;
  const reason=!sparkRequested?'spark-off':shot.steps<=1?'steps':targetRows<sparkMinRows?'size':'spark';
  return {sparkRequested,sparkEnabled:reason==='spark',reason,targetRows,spatialRows};
}

// Tela's GPU profile names list weights, linear, dense attention, and sparse attention in that order.
export function nativeAttentionResult(shot,log,gpu,plan,version){
  const profile=String(gpu??'').match(/\b[\w]+\.[\w]+\.(mma_fp4|mma_fp8|mma_int8|flash_f16|f16)\.(mma_fp4|mma_fp8|mma_int8|flash_f16|f16)\b/);
  const precision=path=>({mma_fp4:'FP4',mma_fp8:'FP8',mma_int8:'INT8',flash_f16:'FP16',f16:'FP16'})[path]??null;
  const window=/\bcontext_window\s+mode=\w+ total_t=\d+ \(\d+f\) W=(\d+) \(\d+f\).*?\bwindows=(\d+)/.exec(log);
  const rows=window?plan.spatialRows*Number(window[1]):plan.targetRows;
  const fallback=/spark_fallback=dense\b/.test(log);
  const execution=[...log.matchAll(/^\s*attention[ \t]+execution_step=(\d+)\/(\d+) method=(dense|spark)\b/gm)];
  const executed=new Map(execution.filter(m=>Number(m[2])===shot.steps&&Number(m[1])>=1&&Number(m[1])<=shot.steps)
    .map(m=>[Number(m[1]),m[3]]));
  const knownSteps=(!window||Number(window[2])===1)&&executed.size===shot.steps;
  const sparkSteps=knownSteps?[...executed.values()].filter(method=>method==='spark').length:null;
  const observedSpark=execution.some(m=>m[3]==='spark');
  const fallbackReason=sparkSteps===0&&plan.sparkRequested?(plan.sparkEnabled?'fallback':plan.reason):undefined;
  // A successful v0.4.33 run above the threshold uses Spark after its initial Dense steps
  // unless the runtime logs a sparse-row fallback. Windowed fallback may cover only some windows.
  let actual='unknown',evidence='not-reported';
  if(observedSpark||knownSteps){
    actual=observedSpark?'spark':'dense';evidence='runtime';
  }else if(!plan.sparkEnabled){
    actual='dense';evidence=plan.reason;
  }else if(fallback){
    actual=window&&Number(window[2])>1?'unknown':'dense';evidence='fallback';
  }else if(shot.steps>1&&/^v?0\.4\.33$/.test(version??'')&&rows>=sparkMinRows&&rows<=131072){
    actual='spark';evidence='layout';
  }
  return {sparkRequested:plan.sparkRequested,sparkEnabled:plan.sparkEnabled,precision:shot.attentionPrecision??'auto',
    actual,dense:precision(profile?.[1]),sparse:precision(profile?.[2]),evidence,profile:profile?.[0]??null,
    ...(knownSteps?{denseSteps:shot.steps-sparkSteps,sparkSteps,fallbackReason}:{})};
}

// The released CLI emits its live callback counters in terminal HUD rows.
// Keep only stage changes and diagnostics, not repeated ANSI preview frames.
export function captureHud(stream,write,update){
  let tail='',previous='';
  stream.setEncoding('utf8');
  function consume(raw){
    const plain=raw.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'');
    const line=plain.replace(/[▀▄░▒▓█·]+/gu,' ').trim();
    if(!line)return;
    const step=/\b(step|done)\s+(\d+)\/(\d+)\b/.exec(line);
    if(step){
      const label=step[1]==='done'?'出力仕上げ':'映像を生成中',current=Number(step[2]),total=Number(step[3]);
      const key=step[0];if(key!==previous){previous=key;write('studio_progress '+key);update({label,current,total});}return;
    }
    const loading=/\bloading\s+.*?\b(\d+)\/(\d+)\s+blocks/i.exec(line);
    if(loading){const file=plain.split('·').at(-1).trim();if(loading[1]===loading[2]&&/\.safetensors$/i.test(file))write('loaded_checkpoint '+file);return;}
    if(/\bgpu[ \t]+.*\(sm_|spark_fallback=dense|\bcontext_window\b|\bsfumato\s*-\s*tela v|\battention[ \t]+(?:Spark fidelity|dense|execution_step=)/.test(line)){write(line);return;}
    if(/^model (?:text_encoder|video_vae|video_vae_decode|image_vae|audio_vae|tokenizer|dwd_adapter)=/.test(line)){write(line);return;}
    if(/\bdecode (?:image_vae|video_vae|dwd_head):|\bcache prompt=(?:hit|miss)\b|\btext_encoder prefix=/.test(line)){write(line);return;}
    if(/^steppe\s+steps=/.test(line)){write(line);return;}
    if(/^(compute|vram|loading|calibrat|sfumato|rendering|encode\s|decode\s|✓)/i.test(line))return;
    if(/(?:\[tela|error|fail|tela:|saved |loaded|LoRAs|weights\s|render\s+render|stages )/i.test(line))write(line);
  }
  stream.on('data',chunk=>{const lines=(tail+chunk).split(/[\r\n]+/);tail=lines.pop();for(const line of lines)consume(line);});
  stream.on('end',()=>{if(tail)consume(tail);});
}
