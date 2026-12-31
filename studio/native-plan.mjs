import fs from 'node:fs';
import path from 'node:path';
import {directory,weight} from './files.mjs';
import {usesSteppe} from './resolution.js';
import {validateControl,validateRemake} from './native-options.js';

const memoryOptions=[
  ['encodeCache','--encode-cache',['on','off']],
  ['preloadCodecs','--preload-codecs',['on','off']],
  ['residency','--residency',['keep','park']],
  ['refinerResidency','--refiner-residency',['auto','host']]
];

export function nativeArgs(shot,library,refs,lookup,mediaPath,windowed){
  const settings=shot.performance||{},args=[];
  const steppe=usesSteppe(shot);
  if(steppe&&(settings.refinerResidency==='host'||shot.controlNet?.enabled||shot.engineConfig?.components?.['plato-key']))
    throw Error('Plato Key・ControlNet・RefinerのRAM配置には通常のTelaを選び、Steppeをオフにしてください。');
  for(const [key,flag,values] of memoryOptions){
    const value=settings[key];
    if(!value||key==='refinerResidency'&&value==='auto')continue;
    if(!values.includes(value))throw Error('メモリ・再利用の設定を確認してください。');
    args.push(flag,value);
  }
  if(settings.spillDir)args.push('--spill-dir',directory(settings.spillDir));
  validateRemake(shot,refs);
  if(shot.remake)args.push('--remake','on');
  validateControl(shot,windowed);
  const c=shot.controlNet;
  if(c?.enabled){
    const media=lookup(c.media);
    if(!['image','video'].includes(media.kind))throw Error('ControlNetの制御画像または制御動画を選択してください。');
    const file=weight(library,'model_patches',c.file);
    args.push('--controlnet',[file,c.strength,c.start,c.end].join(':'),'--control',mediaPath(media));
  }
  return args;
}

function safetensorsHeader(file){
  const fd=fs.openSync(file,'r');
  try{
    const size=Buffer.alloc(8);
    if(fs.readSync(fd,size,0,8,0)!==8)return null;
    const length=Number(size.readBigUInt64LE());
    if(length<2||length>16*1024*1024)return null;
    const bytes=Buffer.alloc(length);
    if(fs.readSync(fd,bytes,0,length,8)!==length)return null;
    try{return JSON.parse(bytes.toString('utf8'));}catch{return null;}
  }finally{fs.closeSync(fd);}
}

function encoderHeader(file){
  if(fs.statSync(file).isFile())return safetensorsHeader(file);
  const single=path.join(file,'model.safetensors');
  if(fs.existsSync(single))return safetensorsHeader(single);
  // Read metadata only. Never load a shard or allocate model weights in Studio.
  try{
    const config=JSON.parse(fs.readFileSync(path.join(file,'config.json'),'utf8'));
    return {hidden:config.text_config?.hidden_size??config.hidden_size};
  }catch{return null;}
}

export function encoderArgs(file,plato){
  const header=encoderHeader(file),q='model.layers.0.self_attn.q_proj';
  const hidden=header?.['model.embed_tokens.weight']?.shape?.[1]??
    header?.['model.language_model.embed_tokens.weight']?.shape?.[1]??header?.hidden;
  // Reject only a definite width mismatch. Non-standard headers are Tela's responsibility.
  if(plato){
    const key=safetensorsHeader(plato);
    const src=(key?.mu_x??key?.donor_mean)?.shape?.at(-1);
    const dst=(key?.mu_y??key?.target_mean)?.shape?.at(-1);
    if(src&&hidden&&src!==hidden||dst&&dst!==5120)
      throw Error('Plato Keyの入力次元とテキストエンコーダー、出力次元とH3の組み合わせを確認してください。');
  }else if(hidden&&hidden!==5120&&(header?.hidden||header?.['model.language_model.embed_tokens.weight']||header?.[q+'.weight'])){
    throw Error('この小型テキストエンコーダーに対応するPlato Keyを選択してください。');
  }
  // Comfy AWQ stores two FP4 values per byte, with an FP8 block scale and an FP32 global scale.
  const nvfp4=header?.[q+'.weight']?.dtype==='U8'&&header?.[q+'.weight_scale']?.dtype==='F8_E4M3'&&
    header?.[q+'.weight_scale_2']?.dtype==='F32'&&Array.isArray(header?.['model.embed_tokens.weight']?.shape);
  return nvfp4?['--quant','text=nvfp4a8']:[];
}
