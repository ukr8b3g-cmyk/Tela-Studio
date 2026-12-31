import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {speechFilter,usesSpeechClarity} from './generated-audio.mjs';

const exec=promisify(execFile);
const time=frames=>(frames/24).toFixed(9);
function ratio(value){
  const [num,den]=String(value??'').split(/[/:]/).map(Number);
  return num/den;
}

// Old jobs and joined timelines do not necessarily record their final MP4 geometry.
export async function historyVideoInfo(ffprobe,file,signal){
  const probe=async args=>{
    const {stdout}=await exec(ffprobe,['-v','error',...args,'-of','json',file],{windowsHide:true,signal});
    return JSON.parse(stdout).streams;
  };
  const streams=await probe(['-show_entries','stream=index,codec_type,width,height,nb_frames,avg_frame_rate,r_frame_rate,sample_aspect_ratio:stream_disposition=attached_pic']);
  const video=streams.find(t=>t.codec_type==='video'&&!t.disposition?.attached_pic);
  if(!video)throw Error('履歴の動画を選択してください。');
  const fps=ratio(video.avg_frame_rate)||ratio(video.r_frame_rate);
  if(!(Math.abs(fps-24)<.01))throw Error('元の動画のフレームレートがTelaの24 fpsと一致しません。');
  let frames=Number(video.nb_frames);
  if(!Number.isSafeInteger(frames)||frames<=0)
    frames=Number((await probe(['-select_streams',String(video.index),'-count_frames','-show_entries','stream=nb_read_frames']))[0]?.nb_read_frames);
  if(!Number.isSafeInteger(frames)||frames<1)throw Error('元の動画の寸法とフレーム数を確認してください。');
  return {width:video.width,height:video.height,frames,sar:ratio(video.sample_aspect_ratio)||1,
    hasAudio:streams.some(t=>t.codec_type==='audio')};
}

function run(ffmpeg,args,signal){
  return exec(ffmpeg,['-nostdin','-v','error','-n',...args],{windowsHide:true,signal});
}

// Only make a conditioning copy when the Studio crop or the H3 time grid requires it.
// :tail lets Tela read an already aligned video directly.
export async function prepareHistoryVideo(ffmpeg,source,target,frame,action,signal){
  const {width,height,renderWidth,renderHeight,left,top}=frame;
  const pad=width!==renderWidth||height!==renderHeight;
  const extend=action.kind==='extend';
  const extra=extend?0:action.renderFrames-action.sourceFrames;
  if(!pad&&!extra)return source;
  const start=extend?action.sourceFrames-action.overlap:0;
  const filters=['trim=start_frame='+start+':end_frame='+action.sourceFrames,'setpts=PTS-STARTPTS'];
  if(pad)filters.push('pad='+renderWidth+':'+renderHeight+':'+left+':'+top,
    'fillborders=left='+left+':right='+(renderWidth-width-left)+':top='+top+':bottom='+(renderHeight-height-top)+':mode=smear');
  if(extra)filters.push('tpad=stop_mode=clone:stop='+extra);
  filters.push('setsar=1');
  const audio=action.bridgeAudio?['-map','0:a:0','-af','atrim=start='+time(start)+',asetpts=PTS-STARTPTS,apad,atrim=duration='+time(action.overlap),
    '-ar','32000','-ac','2','-c:a','aac','-b:a','192k']:['-an'];
  await run(ffmpeg,['-i',source,'-map','0:v:0','-vf',filters.join(','),'-c:v','libx264','-crf','0','-pix_fmt','yuv420p',...audio,target],signal);
  return target;
}

export async function finishHistoryVideo(ffmpeg,source,render,output,frame,shot,signal){
  const a=shot.videoAction,clarity=usesSpeechClarity(shot);
  const inputs=['-i',source,'-i',render];
  if(a.kind==='dub'){
    // The engine may have received a padded encoder input. Always remux the original video stream.
    const filters=clarity?[speechFilter]:[];
    if(a.renderFrames!==a.outputFrames)filters.push('atrim=duration='+time(a.outputFrames));
    const audio=filters.length?['-af',filters.join(','),'-c:a','aac','-b:a','192k']:['-c:a','copy'];
    await run(ffmpeg,[...inputs,'-map','0:v:0','-map','1:a:0','-c:v','copy',...audio,'-movflags','+faststart',output],signal);
    return;
  }
  // Trim the anchor from both tracks. 48 kHz gives exactly 2,000 samples per Studio frame.
  const v='setpts=PTS-STARTPTS,setsar='+a.sar+':max=65535,format=yuv420p';
  const format='aresample=48000,aformat=channel_layouts=stereo';
  const head=a.hasAudio?'[0:a:0]'+format+',apad':'anullsrc=r=48000:cl=stereo';
  const fx=clarity?speechFilter+',':'';
  const {width,height,left,top}=frame;
  const filters=[
    '[0:v:0]trim=end_frame='+a.sourceFrames+','+v+'[v0]',
    head+',atrim=end_sample='+a.sourceFrames*2000+',asetpts=PTS-STARTPTS[a0]',
    '[1:v:0]trim=start_frame='+a.overlap+':end_frame='+a.renderFrames+',crop='+width+':'+height+':'+left+':'+top+':exact=1,'+v+'[v1]',
    '[1:a:0]'+format+',atrim=start_sample='+a.overlap*2000+',asetpts=PTS-STARTPTS,'+fx+'apad,atrim=end_sample='+a.added*2000+'[a1]',
    '[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
  ];
  await run(ffmpeg,[...inputs,'-filter_complex',filters.join(';'),'-map','[v]','-map','[a]','-r','24',
    '-c:v','libx264','-crf',String(shot.crf??16),'-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',output],signal);
}
