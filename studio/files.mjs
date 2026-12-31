import path from 'node:path';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

const exec=promisify(execFile);
export const roles={'text-encoder':'text_encoders','plato-key':'plato_keys','video-vae':'vae','video-vae-decode':'vae','image-vae':'vae','audio-vae':'vae','dwd-adapter':'adapters'};
const supported=name=>/\.safetensors$/i.test(name);
// A Hugging Face Qwen directory is one encoder. Never offer individual shards
// of an indexed model as separate selectable encoders.
const shardIndex='model.safetensors.index.json';
function encoderDirectory(dir){
  return [shardIndex,'model.safetensors'].some(name=>fs.statSync(path.join(dir,name),{throwIfNoEntry:false})?.isFile());
}
export function encoderBytes(dir){
  return fs.readdirSync(dir).filter(supported).reduce((sum,name)=>sum+(fs.statSync(path.join(dir,name),{throwIfNoEntry:false})?.size||0),0);
}
export function scan(root,group,sizes){
  const base=path.join(root,group),files=[];
  function visit(dir){
    for(const e of fs.readdirSync(dir,{withFileTypes:true})){
      const file=path.join(dir,e.name);
      if(group==='text_encoders'&&(e.isDirectory()||e.isSymbolicLink()&&fs.statSync(file,{throwIfNoEntry:false})?.isDirectory())&&
          fs.statSync(path.join(file,shardIndex),{throwIfNoEntry:false})?.isFile()){
        const name=path.relative(base,file);
        files.push(name);
        if(sizes)sizes[name]=encoderBytes(file);
      }else if(e.isDirectory())visit(file);
      else if(supported(e.name)){
        const stat=fs.statSync(file,{throwIfNoEntry:false});
        if(!stat?.isFile())continue;
        const name=path.relative(base,file);
        files.push(name);
        if(sizes)sizes[name]=stat.size;
      }
    }
  }
  if(fs.statSync(base,{throwIfNoEntry:false})?.isDirectory())visit(base);
  if(files.length>1)files.sort(new Intl.Collator(undefined,{numeric:true}).compare);
  return files;
}
export function weight(root,group,name){
  if(typeof name!=='string'||!name)throw Error('互換性のあるsafetensorsファイルを選んでください。');
  const file=path.resolve(root,group,name);
  if(group==='text_encoders'&&fs.statSync(file,{throwIfNoEntry:false})?.isDirectory()){
    if(!encoderDirectory(file))throw Error('モデル本体または分割インデックスを含むエンコーダーフォルダーを選んでください。');
    return file;
  }
  if(!supported(name))throw Error('互換性のあるsafetensorsファイルを選んでください。');
  if(!fs.statSync(file,{throwIfNoEntry:false})?.isFile())throw Error('ファイルが見つかりません。 '+file);
  return file;
}
export function directory(value){
  if(typeof value!=='string'||!path.isAbsolute(value)||!fs.statSync(value,{throwIfNoEntry:false})?.isDirectory())throw Error('存在するフォルダーの絶対パスを選んでください。');
  return path.normalize(value);
}
export async function pick(kind,start){
  if(!['folder','model'].includes(kind))throw Error('選択の種類が不明です。');
  if(process.platform!=='win32')throw Error('この環境では絶対パスを入力してください。');
  const script=fileURLToPath(new URL('./pick.ps1',import.meta.url));
  const {stdout}=await exec('powershell.exe',['-NoProfile','-STA','-File',script,kind],{windowsHide:true,env:{...process.env,TELA_PICK_START:typeof start==='string'?start:''}});
  return stdout.trim();
}
export async function reveal(dir){
  const command={win32:'explorer.exe',linux:'xdg-open',darwin:'open'}[process.platform];
  if(!command)throw Error('保存先は '+dir+' です。');
  try{await exec(command,[dir],{windowsHide:true});}catch(e){if(process.platform!=='win32'||e.code!==1)throw e;}
}
export function outputFile(j){return j.shot.mode==='still'?'result.png':'result.mp4';}
export function outputStamp(time){
  const d=new Date(time), pad=n=>String(n).padStart(2,'0');
  return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds());
}

export async function publishOutput(j,source){
  const folder=j.outputDir;
  fs.mkdirSync(folder,{recursive:true});
  const stamp=outputStamp(j.created),ext=path.extname(source);
  for(let number=1;;number++){
    const suffix=number===1?'':'-'+String(number).padStart(2,'0');
    const name=stamp+suffix+ext, destination=path.join(folder,name);
    try{fs.closeSync(fs.openSync(destination,'wx'));}
    catch(error){if(error.code==='EEXIST')continue;throw error;}
    let temporary;
    try{
      try{fs.renameSync(source,destination);}
      catch(error){
        if(error.code!=='EXDEV')throw error;
        temporary=path.join(folder,'.'+name+'-'+randomUUID()+'.part');
        await fs.promises.copyFile(source,temporary,fs.constants.COPYFILE_EXCL);
        fs.renameSync(temporary,destination);temporary=undefined;
        try{fs.unlinkSync(source);}catch{/* The published output is already available. */}
      }
      return name;
    }catch(error){
      if(temporary)fs.rmSync(temporary,{force:true});
      fs.rmSync(destination,{force:true});
      throw error;
    }
  }
}
