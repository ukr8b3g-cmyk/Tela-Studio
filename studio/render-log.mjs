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
  const perf=[...text.matchAll(/^\[tela:perf\][ \t]+([^\r\n]+)/gm)].at(-1)?.[1]??'';
  const blocks=/\bstreamed_blocks=(\d+)\/(\d+)\b/.exec(perf);
  const cacheRows=[...text.matchAll(/^cache[ \t]+prompt=(hit|miss)\b[^\r\n]*/gm)];
  const cache=cacheRows.at(-1),encodeParts={};
  for(const [row] of cacheRows){
    for(const [,kind,state] of row.matchAll(/\b(prompt|sheet|guide|sound|keyframes)=(hit|miss)\b/g)){
      const counts=encodeParts[kind]??={hits:0,total:0};
      counts.total++;
      if(state==='hit')counts.hits++;
    }
  }
  const disk=/^codecs[ \t]+preload_codecs degraded to disk(?: \(reason=(\w+))?/m.exec(text);
  const parks=/\bheap_parks=(\d+)\b/.exec(perf);
  const stages=/\benc=([\d.]+)s dit=([\d.]+)s vae=([\d.]+)s\b/.exec(perf);
  const peak=/\bpeak_vram=([\d.]+)GiB\b/.exec(perf);
  const seconds = /\btotal=([\d.]+)s/.exec(perf)?.[1]??capture(/\btotal=([\d.]+)s/);
  const codec = /\bcodec_opsd\b[^\r\n]*?gaze_ms=([\d.]+) sheet=(\d+)\/(\d+) guide=(\d+)\/(\d+) text=(\d+) total_rows=(\d+)/.exec(text);
  const steppe=/\bsteppe\s+steps=(\d+) input=(\d+)x(\d+) output=(\d+)x(\d+) ms=([\d.]+)/.exec(text);
  const qkv=[...text.matchAll(/^\[tela:perf\][ \t]+[^\r\n]*?\bqkv_chunk=(ON|OFF)\b([^\r\n]*)/gm)].at(-1);
  const qkvSize=qkv?.[2].match(/\bvram_plan=[^\r\n]*\bqkv_chunk=(\d+)\b/)?.[1];
  const qkvChunk=qkv?.[1]==='OFF'?0:qkv?Number(qkvSize)||'on':undefined;
  return {
    qkvChunk,
    ...(blocks&&+blocks[2]>0&&+blocks[1]<=+blocks[2]?{blocks:{total:+blocks[2],streamed:+blocks[1],resident:+blocks[2]-+blocks[1]}}:{}),
    ...(cache?{promptCache:cache[1],encodeParts}:{}),
    ...(/^text_encoder\s+prompt_cache=hit\b/m.test(text)?{promptDiskHit:true}:{}),
    ...(disk?{codecDiskFallback:disk[1]||'disk'}:{}),
    ...(parks?{heapParks:+parks[1]}:{}),
    stageSeconds:stages?{encode:+stages[1],dit:+stages[2],vae:+stages[3]}:undefined,
    enginePeakGiB:peak?+peak[1]:undefined,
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

// A GPU capability or the configured row threshold is not proof of a Spark step.
// Layouts can change during a single spectral or multi-window render.
export function nativeAttentionResult(shot,log,gpu){
  const profile=String(gpu??'').match(/\b[\w]+\.[\w]+\.(mma_fp4|mma_fp8|mma_int8|flash_f16|f16)\.(mma_fp4|mma_fp8|mma_int8|flash_f16|f16)\b/);
  const precision=path=>({mma_fp4:'FP4',mma_fp8:'FP8',mma_int8:'INT8',flash_f16:'FP16',f16:'FP16'})[path]??null;
  const sparkRequested=shot.spark!==false;
  const fallback=/\bspark_(?:fallback|skipped)(?:=dense\b|\(x\d+:\s*dense\b)/.test(log);
  const executed=new Map();
  let conflicting=false,observedSpark=false;
  for(const [,index,total,method] of log.matchAll(/\battention[ \t]+execution_step=(\d+)\/(\d+) method=(dense|spark)\b/g)){
    if(+total!==shot.steps||+index<1||+index>shot.steps)continue;
    if(executed.has(+index)&&executed.get(+index)!==method)conflicting=true;
    executed.set(+index,method);
    observedSpark||=method==='spark';
  }
  const multiWindow=/\bcontext_window\b[^\r\n]*\bwindows=(?:[2-9]|\d{2,})\b/.test(log);
  const knownSteps=executed.size===shot.steps&&!conflicting&&!multiWindow;
  const sparkSteps=[...executed.values()].filter(method=>method==='spark').length;
  let actual='unknown',evidence='not-reported';
  if(observedSpark||knownSteps){
    actual=observedSpark?'spark':'dense';evidence='runtime';
  }else if(!sparkRequested){
    actual='dense';evidence='spark-off';
  }else if(fallback)evidence='fallback';
  return {sparkRequested,precision:shot.attentionPrecision??'auto',actual,fallback,
    dense:precision(profile?.[1]),sparse:precision(profile?.[2]),evidence,profile:profile?.[0]??null,
    ...(knownSteps?{denseSteps:shot.steps-sparkSteps,sparkSteps}:{})};
}

export function spectralResult(args,log){
  const index=args?.indexOf('--spectral')??-1;
  if(index<0)return;
  const requested=args[index+1],stages=[],refScales=[],changes=[];
  // Tela logs latent height x width. Studio displays pixel width x height before crop.
  function add(h,w){
    const width=Number(w)*16,height=Number(h)*16;
    const last=stages.at(-1);
    if(last?.width!==width||last.height!==height)stages.push({width,height});
  }
  for(const line of log.split(/\r?\n/)){
    const stage=/\bspectral\]?\s+stage (\d+)x(\d+) ref_scale=([\d.]+)/.exec(line);
    const step=/\bspectral\]?\s+step=(\d+) (\d+)x(\d+)->(\d+)x(\d+)/.exec(line);
    if(stage){add(stage[1],stage[2]);refScales.push(+stage[3]);}
    if(step){changes.push(+step[1]);add(step[2],step[3]);add(step[4],step[5]);}
  }
  const bypassed=/\bspectral\]?\s+bypassing coarse tracing\b/.test(log);
  const actual=stages.length?'active':bypassed?'bypassed':requested==='off'?'off':'unknown';
  const cacheDisabled=/spectral_trace disables ref_cache and reuse/.test(log);
  return {requested,actual,stages,changes,refScales,cacheDisabled};
}

// The released CLI emits its live callback counters in terminal HUD rows.
// Keep only stage changes and diagnostics, not repeated ANSI preview frames.
export function captureHud(stream,write,update,filter){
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
    if(/\bgpu[ \t]+.*\(sm_|spark_(?:fallback|skipped)|\bspectral\b|\bcontext_window\b|\bsfumato\s*-\s*tela v|\battention[ \t]+(?:Spark fidelity|dense|execution_step=)/.test(line)){write(line);return;}
    if(/^model (?:text_encoder|plato_key|video_vae|video_vae_decode|image_vae|audio_vae|tokenizer|dwd_adapter)=/.test(line)){write(line);return;}
    if(/\bdecode (?:image_vae|video_vae|dwd_head):|\bcache\s+prompt=(?:hit|miss)\b|\btext_encoder\s+(?:prefix=|prompt_cache=hit)/.test(line)){write(line);return;}
    if(/^(?:steppe\s+steps=|codecs\s+preload_codecs degraded to disk)/.test(line)){write(line);return;}
    if(/^(compute|vram|loading|calibrat|sfumato|rendering|encode\s|decode\s|✓)/i.test(line))return;
    if(/(?:\[tela|error|fail|tela:|saved |loaded|LoRAs|weights\s|render\s+render|stages )/i.test(line))write(line);
  }
  stream.on('data',chunk=>{const lines=(tail+(filter?filter(chunk):chunk)).split(/[\r\n]+/);tail=lines.pop();for(const line of lines)consume(line);});
  stream.on('end',()=>{if(tail)consume(tail);});
}
