import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {dwdSchedule} from './dwd.js';
import {x2Schedule} from './x2.js';

const exec=promisify(execFile);
const reportedVersion=/\bsfumato tela (\d+\.\d+\.\d+)\b/;
const defaults411={'text-encoder':'qwen3vl_32b_minimax_h3_int8_convrot.safetensors','audio-vae':'minimax_h3_audio_vae_fp32.safetensors'};

// Tela v0.4.11: Options defaults, engine.cpp::resolved, options.cpp::find_default_image_vae.
// Save the selection before launch. Never consult the current model folder to rebuild old history.
export function resolveComponents(version,exe,args){
  const flags=new Map();
  for(let i=1;i+1<args.length;i+=2)flags.set(args[i],args[i+1]);
  const root=flags.get('--models');
  if(!root||!flags.has('--checkpoint')||flags.has('--preset'))return {};
  const files={};
  function record(key,group,names){
    if(version!=='0.4.11'&&!flags.has('--'+key))return;
    const explicit=flags.get('--'+key);
    const list=explicit&&explicit!=='auto'?[explicit]:names;
    for(const name of list){
      const file=path.resolve(root,group,name);
      const stat=fs.statSync(file,{throwIfNoEntry:false});
      if(!stat?.isFile()&&!(key==='text-encoder'&&stat?.isDirectory()))continue;
      files[key]={path:file,target:fs.realpathSync.native(file)};
      break;
    }
  }
  record('text-encoder','text_encoders',[defaults411['text-encoder']]);
  if(flags.has('--plato-key'))record('plato-key','plato_keys',[]);
  record('video-vae-decode','vae',['minimax_h3_video_vae_int8_convrot.safetensors']);
  const fallback=files['video-vae-decode']?.path;
  record('video-vae','vae',['minimax_h3_video_vae_fp16.safetensors',...(fallback?[fallback]:[])]);
  record('image-vae','vae',['ostris_h3_image_vae_fp16.safetensors','minimax_h3_image_vae_fp16.safetensors']);
  record('audio-vae','vae',[defaults411['audio-vae']]);
  if(flags.has('--dwd-adapter'))record('dwd-adapter','adapters',[]);
  const dirs=flags.has('--tokenizer')?[flags.get('--tokenizer')]:version!=='0.4.11'?[]:
    [...['.','..','../..','../../..'].map(up=>path.resolve(path.dirname(exe),up,'assets/qwen2-tokenizer')),path.join(root,'text_encoders/qwen2-tokenizer')];
  for(const dir of dirs){
    if(fs.statSync(path.join(dir,'vocab.json'),{throwIfNoEntry:false})?.isFile()){
      files.tokenizer={path:dir,target:fs.realpathSync.native(dir)};break;
    }
  }
  return files;
}

export async function snapshotComponents(exe,args,env=process.env){
  try{
    const {stdout}=await exec(exe,['--version'],{windowsHide:true,timeout:5000,env});
    return resolveComponents(reportedVersion.exec(stdout)?.[1],exe,args);
  }catch{return {};} // Recording is optional when using another engine build.
}

function loggedComponents(log){
  const components={};
  for(const match of log.matchAll(/^\s*model (text_encoder|plato_key|video_vae|video_vae_decode|image_vae|audio_vae|tokenizer|dwd_adapter)=(.+?) \[[^\]\r\n]+\]\s*$/gm)){
    components[match[1].replaceAll('_','-')]=match[2];
  }
  return components;
}

export function snapshotLoggedComponents(existing,log){
  const files={...existing};
  for(const [key,file] of Object.entries(loggedComponents(log))){
    if(!path.isAbsolute(file)||(files[key]?.path===file&&files[key].target))continue;
    try{files[key]={path:file,target:fs.realpathSync.native(file)};}
    catch{files[key]={path:file,target:''};}
  }
  return files;
}

export function componentHistory(job,log){
  const result={};
  const selected={...job.shot.engineConfig?.components};
  if([dwdSchedule,x2Schedule].includes(job.shot.schedule)){
    const weights=job.shot.presetSettings?.weights??{};
    const fields=[['textEncoder','text-encoder'],['encodeVae','video-vae'],['audioVae','audio-vae']];
    fields.push(job.shot.schedule===dwdSchedule?['adapter','dwd-adapter']:['decodeVae','video-vae-decode']);
    for(const [field,key] of fields){
      if(weights[field])selected[key]=weights[field];
    }
  }
  const snapshot={...job.resident?.componentFiles,...job.componentFiles},logged=loggedComponents(log);
  const args=job.args||[],flags=new Map();
  for(let i=1;i+1<args.length;i+=2)flags.set(args[i],args[i+1]);
  // These two v0.4.11 defaults are independent of directory contents. The video
  // encoder fallback and symlink target cannot be reconstructed this way.
  const knownDefaults=flags.has('--checkpoint')&&!flags.has('--preset')&&path.isAbsolute(flags.get('--models')||'')&&/sfumato - tela v0\.4\.11\s/.test(log);
  // A decoder load alone can be a prefetch. "decode" identifies the output path actually taken.
  const decoded=/\bdecode (image_vae|video_vae):\s*(.+?\.safetensors)(?:\s+\(|\s*$)/im.exec(log);
  const decoder=decoded&&(decoded[1]==='image_vae'?'image-vae':'video-vae-decode');
  const dwd=/\bdecode dwd_head:/.test(log);
  const complete=job.state==='done';
  const times=Object.fromEntries([...log.matchAll(/\b(prompt|sheet|keyframe|guide|sound)_ms=([\d.]+)/g)].map(m=>[m[1],Number(m[2])]));
  for(const key of ['text-encoder','plato-key','video-vae','video-vae-decode','image-vae','audio-vae','tokenizer','dwd-adapter']){
    const entry=snapshot[key],observed=logged[key],observedEntry=observed&&entry?.path!==observed?{path:observed}:entry;
    let file=observedEntry?.path||selected[key]||'',target=observedEntry?.target||'',status=observedEntry?'resolved':selected[key]?'specified':'unknown';
    const flag=flags.get('--'+key);
    if(key==='plato-key'&&!file&&!flag)continue;
    if(!file&&flag&&flag!=='auto'){file=flag;status='specified';}
    if(!file&&knownDefaults&&defaults411[key]){
      file=path.join(flags.get('--models'),key==='text-encoder'?'text_encoders':'vae',defaults411[key]);status='fromArgs';
    }
    if(key===decoder){
      const logged=decoded[2].trim();
      if(!file||path.basename(file)!==path.basename(logged)){file=logged;target='';}
      status='decoded';
    }else if(dwd&&key==='dwd-adapter'){
      status='decoded';
    }else if(complete&&((decoder||dwd)&&['image-vae','video-vae-decode'].includes(key)||
        key==='audio-vae'&&(job.shot.audio==='none'||job.shot.mode==='still')||key==='dwd-adapter'&&!dwd&&!file)){
      status='unused';
    }else if(key==='text-encoder'&&/\bcache prompt=hit\b/.test(log)){
      status='cached';
    }else if(complete&&key==='video-vae'&&!job.shot.refs?.length&&
        !(job.shot.mode==='fl'&&(job.shot.first||job.shot.last))){
      status='unused';
    }else if(complete&&(observedEntry||status==='fromArgs')&&((key==='text-encoder'&&times.prompt>0&&/\btext_encoder prefix=/.test(log))||
        (key==='audio-vae'&&times.sound>0&&/\bsound=miss\b/.test(log))||
        (key==='video-vae'&&['sheet','keyframe','guide'].some(k=>times[k]>0&&log.includes((k==='keyframe'?'keyframes':k)+'=miss'))))){
      status='encoded';
    }
    result[key]={file,target,status,selection:job.shot.engineConfig?(selected[key]?'manual':'auto'):flags.has('--checkpoint')?(flag&&flag!=='auto'?'manual':'auto'):'unknown'};
  }
  return result;
}
