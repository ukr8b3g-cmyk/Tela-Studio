import {endpointImage} from './shot-inputs.js';
import {x2Schedule,x2Grid} from './x2.js';

export const steppeModelId='latent_upscale_models/steppe_h3_video_259M_4step.safetensors';
export const usesSteppe=s=>s.mode!=='still'&&s.upscale==='steppe';
export function steppeMultiplier(value=2){
  const scale=typeof value==='string'?Number(value):value;
  if(!Number.isFinite(scale)||scale<=0)throw Error('Steppeの倍率は正の数値を入力してください。');
  return scale;
}

// Same 32-pixel grid and ties-to-even rounding as H3 Continuum EZ.
export function dimensions(w,h,mp,grid=32){
  if(!Number.isFinite(mp)||mp<=0)throw Error('画素数は正の値を入力してください。');
  const align=n=>{const x=n/grid,f=Math.floor(x);return Math.max(grid,grid*(Math.abs(x-f-.5)<1e-10?(f%2?f+1:f):Math.round(x)));};
  const width=align(Math.sqrt(mp*1e6*w/h)),height=align(Math.sqrt(mp*1e6*h/w));
  if(!Number.isFinite(width+height)||Math.max(width,height)>16384)throw Error('出力寸法を確認してください。');
  return [width,height];
}


export function sourceVideoFrame(sourceWidth,sourceHeight,megapixels,grid=32){
  if(![sourceWidth,sourceHeight].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('素材の寸法が不明です。');
  const area=megapixels??Math.min(16,sourceWidth*sourceHeight/1e6);
  if(!Number.isFinite(area)||area<=0)throw Error('画素数は正の値を入力してください。');
  const scale=Math.min(Math.sqrt(area*1e6/(sourceWidth*sourceHeight)),megapixels==null?16384/Math.max(sourceWidth,sourceHeight):Infinity);
  // YUV 4:2:0 needs even dimensions. Round down on an exact odd-pixel tie.
  const even=n=>Math.max(2,2*Math.ceil(n/2-.5));
  const width=even(sourceWidth*scale),height=even(sourceHeight*scale);
  return videoCanvas(width,height,grid);
}

export function outputCanvas(width,height,grid=32,video=true){
  if(![width,height].every(n=>Number.isSafeInteger(n)&&n>0&&n<=16384))throw Error('幅と高さは1～16384の整数で指定してください。');
  // MP4's 4:2:0 chroma planes need even output dimensions.
  if(video){width=Math.max(2,width-width%2);height=Math.max(2,height-height%2);}
  const renderWidth=Math.ceil(width/grid)*grid,renderHeight=Math.ceil(height/grid)*grid;
  if(Math.max(renderWidth,renderHeight)>16384)throw Error('出力寸法を確認してください。');
  // Keep the padding origin aligned to both chroma planes when removing it.
  const left=2*Math.floor((renderWidth-width)/4),top=2*Math.floor((renderHeight-height)/4);
  return {width,height,renderWidth,renderHeight,left,top};
}

export function videoCanvas(width,height,grid=32){
  return outputCanvas(width,height,grid);
}

export function videoGrid(s){
  return s.schedule===x2Schedule?x2Grid:32;
}

export function videoAspectSource(s,assets){
  const candidates=[endpointImage(s,'first'),endpointImage(s,'last'),...(s.mode==='fl'?[]:s.refs??[])].filter(id=>{
    const kind=assets.get(id)?.kind;
    return kind==='image'||kind==='video';
  });
  const selected=assets.get(s.ratioAsset);
  if((selected?.kind==='image'||selected?.kind==='video')&&(s.shelfRatio||candidates.includes(s.ratioAsset)))return s.ratioAsset;
  return candidates.find(id=>assets.get(id).kind==='image')??candidates[0];
}

export function videoGeometry(s,frame){
  const output=frame??videoCanvas(s.width,s.height,videoGrid(s));
  const frames=Math.floor((s.frames-5)/17)*5+2;
  if(usesSteppe(s)){
    const scale=steppeMultiplier(s.steppeScale);
    const inner=n=>Math.max(1,Math.round(n/scale));
    const input=outputCanvas(inner(output.width),inner(output.height),32,false);
    input.left=Math.floor((input.renderWidth-input.width)/2);
    input.top=Math.floor((input.renderHeight-input.height)/2);
    const {renderWidth:width,renderHeight:height}=input;
    const renderWidth=width*2,renderHeight=height*2;
    const finish={width:output.width,height:output.height,renderWidth,renderHeight,
      crop:{width:input.width*2,height:input.height*2,left:input.left*2,top:input.top*2}};
    return {renderWidth,renderHeight,width,height,scale,latent:[width/16,height/16,frames],input,finish};
  }
  const {renderWidth,renderHeight}=output;
  const scale=s.schedule===x2Schedule?2:1;
  const width=renderWidth/scale,height=renderHeight/scale;
  return {renderWidth,renderHeight,width,height,scale,latent:[width/16,height/16,frames]};
}
