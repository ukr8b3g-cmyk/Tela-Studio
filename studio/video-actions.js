import {maxVideoFrames} from './duration.js';

// A continuation is a new H3 segment. Its locked prefix is already in the saved movie.
export function planVideoAction(request,source){
  const {kind,source:id}=request;
  if(!['extend','dub'].includes(kind)||typeof id!=='string'||!id)
    throw Error('履歴の動画を選択してください。');
  const {frames,width,height,sar=1,hasAudio}=source;
  if(![frames,width,height].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isFinite(sar)||sar<=0)
    throw Error('元の動画の寸法とフレーム数を確認してください。');
  const action={kind,source:id,sourceFrames:frames,hasAudio:!!hasAudio,sar};
  if(kind==='dub'){
    // Joined movies can end between two H3 frame counts. Pad only the encoder input.
    action.renderFrames=5+17*Math.max(0,Math.ceil((frames-5)/17));
    action.outputFrames=frames;
  }else{
    if(frames<5)throw Error('動画延長には5フレーム以上の動画が必要です。');
    const seconds=request.seconds;
    if(!Number.isFinite(seconds)||seconds<=0)throw Error('延長秒数は正の数値を入力してください。');
    const bridgeAudio=!!hasAudio&&frames>=39&&request.bridgeAudio!==false;
    // Tela requires 39+51k frames for a locked A/V span, 5+17k for video only.
    const overlap=bridgeAudio?39:frames>=22?22:5;
    const added=17*Math.max(1,Math.round(seconds*24/17));
    Object.assign(action,{seconds,bridgeAudio,overlap,added,renderFrames:overlap+added,outputFrames:frames+added});
  }
  if(action.renderFrames>maxVideoFrames||!Number.isSafeInteger(action.outputFrames))
    throw Error('フレーム数がTelaの上限を超えています。');
  return action;
}

// Build a new job, never mutate the source shot. Only carry model/sampling controls.
// Anchors, masks, previous sound files, codec-only LoRAs and upscalers belong to the old render.
export function historyVideoShot(raw,source){
  const videoAction=planVideoAction(raw.videoAction,source);
  const shot={};
  for(const key of ['id','projectId','name','customTitle','copyCount','model','engineConfig','steps','cfg','schedule','sampler',
    'seed','prompt','negative','videoShift','audioShift','budget','spark','attentionPrecision',
    'crf','speechClarity','livePreview']){
    if(raw[key]!==undefined)shot[key]=raw[key];
  }
  const loras=[{file:raw.lora,strength:raw.strength,method:raw.method},...(raw.extraLoras||[])]
    .filter(l=>l.file&&l.method!=='ref');
  const [first,...extraLoras]=loras;
  if(raw.schedule==='custom')shot.customSigmas=raw.customSigmas;
  return {...shot,mode:raw.mode==='ref'?'ref':'fl',lora:first?.file||'',method:first?.method||'branch',
    strength:first?.strength??1,extraLoras,refs:[],first:'',last:'',audio:'generate',refTokens:'full',
    width:source.width,height:source.height,frames:videoAction.outputFrames,followRatio:false,
    performance:{...raw.performance,spectral:'off'},videoAction};
}

export function historyVideoArgs(action,file){
  if(action.kind==='dub')return ['--dub',file];
  return ['--extend',file+':'+action.overlap+':tail'+(action.bridgeAudio?'':':no-audio')];
}
