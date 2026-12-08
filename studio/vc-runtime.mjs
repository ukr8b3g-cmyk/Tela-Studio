import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const supported=process.platform==='win32'&&process.arch==='x64';
const system=path.join(process.env.SystemRoot||'C:/Windows','System32');
const required=['vcruntime140.dll','vcruntime140_1.dll','msvcp140.dll','msvcp140_atomic_wait.dll'];
let installing=false;

export function vcRuntimeStatus(){
  if(!supported)return {state:'unsupported'};
  const missing=required.filter(file=>!fs.statSync(path.join(system,file),{throwIfNoEntry:false})?.isFile());
  return {state:missing.length?'missing':'ready',missing,installing};
}

export async function installVcRuntime(){
  const before=vcRuntimeStatus();
  if(before.state!=='missing'||installing)return before;
  installing=true;
  let exitCode=0;
  try{
    const script=fileURLToPath(new URL('../setup/install-vc-runtime.ps1',import.meta.url));
    const powershell=path.join(system,'WindowsPowerShell','v1.0','powershell.exe');
    await promisify(execFile)(powershell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],{windowsHide:true});
  }catch(e){
    exitCode=e.code;
    if(![1602,1641,3010].includes(exitCode)&&vcRuntimeStatus().state!=='ready')throw Error(e.stderr?.trim()||'Visual C++ installation failed');
  }finally{
    installing=false;
  }
  return {...vcRuntimeStatus(),cancelled:exitCode===1602,restart:[1641,3010].includes(exitCode)};
}
