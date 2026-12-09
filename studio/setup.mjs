import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import {digest,receiveAsset} from './setup-download.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

const run = promisify(execFile);
const setupDir = fileURLToPath(new URL('../setup/', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(setupDir,'runtime-manifest.json'),'utf8'));
const modelAssets=JSON.parse(fs.readFileSync(path.join(setupDir,'model-manifest.json'),'utf8'));
const downloadAllowed=(id,localIds)=>Object.hasOwn(modelAssets,id)&&(modelAssets[id].optionalDownload===true||localIds.includes(id));
export function availableModels(root,localIds=[]){
  return Object.entries(modelAssets).filter(([id])=>downloadAllowed(id,localIds)).map(([id,p])=>{
    const directory=path.join(root,id), part=directory+'.tela.part';
    const full=localDownloadStat(root,directory), incomplete=localDownloadStat(root,part);
    const sidecar=localDownloadStat(root,part+'.json');
    const blockedPartial=!incomplete&&fs.existsSync(part)||!sidecar&&fs.existsSync(part+'.json');
    return {id,label:p.label,bytes:p.bytes,license:p.license,directory,present:isFile(directory),
      removable:full?.size===BigInt(p.bytes),partialBytes:!blockedPartial&&(incomplete||sidecar)?Number(incomplete?.size??0n):null};
  });
}
function localDownloadStat(root,file){
  const stat=fs.lstatSync(file,{throwIfNoEntry:false,bigint:true});
  if(!stat?.isFile()||stat.nlink!==1n)return null;
  const relative=path.relative(fs.realpathSync(root),fs.realpathSync(file));
  return relative&&!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep)?stat:null;
}
const sameFileState=(before,after)=>before&&after&&before.ino===after.ino&&before.dev===after.dev&&
  before.size===after.size&&before.mtimeNs===after.mtimeNs;
export function runtimeDir(root, id) {
  return path.join(root,'runtime',id,manifest.packages[id].version);
}
const isFile = file => fs.statSync(file,{throwIfNoEntry:false})?.isFile() === true;
async function renameRuntime(from,to) {
  for(let i=0;;i++){
    try {await fsp.rename(from,to);return;}
    catch(e){if(i>=8||!['EPERM','EBUSY','EACCES'].includes(e.code))throw e;await delay(150*(i+1));}
  }
}
async function checkArchive(file,p) {
  if(!isFile(file)||(await fsp.stat(file)).size!==p.bytes)return false;
  return await digest(file)===p.sha256;
}
function ready(root,id) {
  const dir=runtimeDir(root,id);
  return manifest.packages[id].required.every(name=>isFile(path.join(dir,name)));
}
export function runtimeStatus(root) {
  return Object.entries(manifest.packages).map(([id,p])=>({
    id,version:p.version,ready:ready(root,id),bytes:p.bytes,archive:p.archive,license:p.license,directory:runtimeDir(root,id)
  }));
}

async function installLock(dest){
  const key=createHash('sha256').update(path.resolve(dest).toLowerCase()).digest('hex').slice(0,32);
  const pipe=process.platform==='win32'?'\\\\.\\pipe\\tela-setup-'+key:path.join(os.tmpdir(),'tela-setup-'+key+'.sock');
  const server=net.createServer(socket=>socket.end());
  await new Promise((resolve,reject)=>{
    server.once('error',e=>reject(e.code==='EADDRINUSE'?Error('Setup in progress: '+dest):e));
    server.listen(pipe,resolve);
  });
  return ()=>new Promise(resolve=>server.close(resolve));
}
async function fileHashes(dir, names) {
  const hashes={};
  for(const rel of names)hashes[rel]=await digest(path.join(dir,rel));
  return hashes;
}
async function verified(root,id) {
  if(!ready(root,id))return false;
  const dir=runtimeDir(root,id),p=manifest.packages[id];
  const stored=await fsp.readFile(path.join(dir,'.studio-integrity.json'),'utf8').then(JSON.parse).catch(()=>null);
  if(!stored || stored.archive!==p.sha256)return false;
  for(const rel of p.required)if(await digest(path.join(dir,rel))!==stored.files?.[rel])return false;
  return true;
}

export class RuntimeSetup {
  constructor(root,localModelIds=[]) { this.root=root; this.localModelIds=localModelIds; this.plans=new Map(); this.operations=new Map(); }
  plan(ids,offline='',modelIds=[],modelRoot='',repair=false) {
    if(!Array.isArray(ids)||(!ids.length&&!modelIds.length)||ids.some(id=>typeof id!=='string'||!Object.hasOwn(manifest.packages,id))) throw Error('Invalid runtime selection');
    if(offline&&(!path.isAbsolute(offline)||!fs.statSync(offline,{throwIfNoEntry:false})?.isDirectory())) throw Error('Invalid offline folder');
    if(!Array.isArray(modelIds)||modelIds.some(id=>typeof id!=='string'||!downloadAllowed(id,this.localModelIds))||(modelIds.length&&!path.isAbsolute(modelRoot)))throw Error('Invalid model selection');
    const required=new Set();
    for(const id of ids) {
      const dep=manifest.packages[id].requires;
      if(dep)required.add(dep);
      required.add(id);
    }
    const assets=runtimeStatus(this.root).filter(p=>required.has(p.id)&&(!p.ready||repair));
    for(const id of new Set(modelIds)){
      const p=modelAssets[id],file=path.join(modelRoot,id);
      const existing=fs.lstatSync(file,{throwIfNoEntry:false});
      if(existing&&!isFile(file))throw Error('Invalid existing model path: '+file);
      assets.push({id,model:true,existing:!!existing,directory:file,bytes:existing?0:p.bytes,license:p.license});
    }
    const plan={id:randomUUID(),offline,repair,assets,bytes:assets.reduce((sum,p)=>sum+p.bytes,0)};
    if(this.plans.size>=32)this.plans.delete(this.plans.keys().next().value);
    this.plans.set(plan.id,plan);
    return plan;
  }
  apply(planId) {
    const plan=this.plans.get(planId);
    if(!plan)throw Error('Setup plan expired');
    if(this.active) {
      if(this.active.planId===planId)return this.active;
      throw Error('Another setup is running');
    }
    const earlier=[...this.operations.values()].find(op=>op.planId===planId&&op.state==='ready');
    if(earlier)return earlier;
    const op={id:randomUUID(),planId,state:'starting',asset:null,received:0,total:0,error:null};
    this.active=op;
    this.controller=new AbortController();
    if(this.operations.size>=32)this.operations.delete(this.operations.keys().next().value);
    this.operations.set(op.id,op);
    const controller=this.controller;
    this.install(plan,op,controller.signal).catch(e=>{
      op.state=controller.signal.aborted?'cancelled':'failed'; op.error=e.message;
    }).finally(()=>{this.active=null;this.controller=null;});
    return op;
  }
  cancel(id) { if(this.active?.id===id)this.controller.abort(); }
  async removeModelDownload(id,root,kind,canRemoveFull){
    if(typeof id!=='string'||!downloadAllowed(id,this.localModelIds)||!path.isAbsolute(root)||!['complete','partial'].includes(kind))
      throw Error('Invalid model download selection');
    if(this.active)throw Error('Wait for the current setup operation to finish.');
    const file=path.join(root,id),part=file+'.tela.part';
    const unlock=await installLock(file);
    try{
      if(kind==='complete'){
        const before=localDownloadStat(root,file),asset=modelAssets[id];
        if(!before||before.size!==BigInt(asset.bytes)||await digest(file)!==asset.sha256)
          throw Error('The file does not match the original download.');
        if(!sameFileState(before,localDownloadStat(root,file)))throw Error('The download changed. Check the folder again.');
        canRemoveFull();
        fs.unlinkSync(file);
        return {removedBytes:Number(before.size)};
      }
      const files=[part,part+'.json'];
      const existing=files.filter(p=>fs.lstatSync(p,{throwIfNoEntry:false}));
      const stats=existing.map(p=>localDownloadStat(root,p));
      if(!existing.length||stats.some(stat=>!stat))throw Error('The partial download is missing or linked to another file.');
      let removedBytes=0;
      for(const [index,file] of existing.entries()){
        fs.unlinkSync(file);removedBytes+=Number(stats[index].size);
      }
      return {removedBytes};
    }finally{await unlock();}
  }
  async install(plan,op,signal) {
    const runtime=path.join(this.root,'runtime');
    await fsp.mkdir(runtime,{recursive:true});
    const unlock=await installLock(runtime);
    let stage;
    try {
      stage=await fsp.mkdtemp(path.join(runtime,'.setup-'));
      for(const asset of plan.assets) {
        const {id}=asset;
        if(asset.model){
          const p=modelAssets[id],dest=asset.directory;
          await fsp.mkdir(path.dirname(dest),{recursive:true});
          const unlockModel=await installLock(dest);
          try {
            if(fs.lstatSync(dest,{throwIfNoEntry:false})){
              Object.assign(op,{asset:id,state:'verifying',received:0,total:p.bytes});
              if(await checkArchive(dest,p))continue;
              throw Error('Existing model differs from selected weight: '+dest);
            }
            Object.assign(op,{asset:id,state:'downloading',received:0,total:p.bytes});
            const part=dest+'.tela.part';
            const disk=await fsp.statfs(path.dirname(dest));
            if(disk.bavail*disk.bsize+Number(fs.statSync(part,{throwIfNoEntry:false})?.size||0)<p.bytes)throw Error('Insufficient disk space: '+dest);
            if(plan.offline) {
              const source=path.join(plan.offline,id);
              if(!await checkArchive(source,p))throw Error('Invalid offline model: '+source);
              await fsp.copyFile(source,part,fs.constants.COPYFILE_EXCL);
            }else await receiveAsset(p,part,op,signal);
            signal.throwIfAborted();
            // File.Move without overwrite also protects a model created during the download.
            await run('powershell.exe',['-NoProfile','-NonInteractive','-Command','[IO.File]::Move($env:TELA_PART,$env:TELA_DEST)'],{env:{...process.env,TELA_PART:part,TELA_DEST:dest},windowsHide:true});
          }finally{await unlockModel();}
          continue;
        }
        signal.throwIfAborted();
        if(plan.repair?await verified(this.root,id):ready(this.root,id))continue;
        const p=manifest.packages[id];
        Object.assign(op,{asset:id,state:'downloading',received:0,total:p.bytes});
        const downloads=path.join(runtime,'downloads');
        await fsp.mkdir(downloads,{recursive:true});
        const disk=await fsp.statfs(runtime);
        const cached=path.join(downloads,p.cacheName||p.archive);
        if(disk.bavail*disk.bsize<(p.unpackedBytes||0)+(plan.offline||fs.existsSync(cached)?0:p.bytes))throw Error('Insufficient disk space: '+runtime);
        const bundled=path.join(setupDir,'bundles',p.archive);
        const archive=p.bundled&&isFile(bundled)?bundled:plan.offline?path.join(plan.offline,p.archive):cached;
        if(!await checkArchive(archive,p)){
          if(plan.offline||p.bundled)throw Error('Missing or invalid archive: '+p.archive);
          const part=cached+'.part';
          await receiveAsset(p,part,op,signal);
          await fsp.rename(part,cached);
        }else op.received=p.bytes;
        op.state='extracting';
        const unpack=path.join(stage,id);
        await run('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(setupDir,'expand.ps1'),'-Archive',archive,'-Destination',unpack],{windowsHide:true,signal});
        const candidate=path.join(unpack,p.prefix||'');
        let env=process.env;
        if(p.requires) {
          const source=runtimeDir(this.root,p.requires);
          if(p.reuseDependencyBins){
            env={...env,PATH:[path.join(source,'bin'),env.PATH].join(path.delimiter)};
            for(const name of ['assets','presets'])await fsp.cp(path.join(source,name),path.join(candidate,name),{recursive:true});
          }else{
            for(const dll of ['cudart64_12.dll','cublasLt64_12.dll'])await fsp.copyFile(path.join(source,'bin',dll),path.join(candidate,'bin',dll));
            await fsp.cp(path.join(source,'assets'),path.join(candidate,'assets'),{recursive:true});
          }
        }
        op.state='checking';
        if(!p.required.every(name=>isFile(path.join(candidate,name))))throw Error('Missing files in '+p.archive);
        for(const rel of p.required.filter(name=>name.endsWith('.exe'))) {
          await run(path.join(candidate,rel),[id==='ffmpeg'?'-version':'--version'],{windowsHide:true,signal,timeout:15000,env});
        }
        signal.throwIfAborted();
        const dest=runtimeDir(this.root,id);
        await fsp.mkdir(path.dirname(dest),{recursive:true});
        await fsp.writeFile(path.join(candidate,'.studio-integrity.json'),JSON.stringify({archive:p.sha256,files:await fileHashes(candidate,p.required)}));
        {
          let displaced=false;
          const backup=dest+'.previous-'+op.id;
          if(fs.existsSync(dest)){await renameRuntime(dest,backup);displaced=true;}
          try{await renameRuntime(candidate,dest);}
          catch(e){if(displaced)await renameRuntime(backup,dest);throw e;}
          const stateFile=path.join(runtime,'active.json');
          const state=fs.existsSync(stateFile)?JSON.parse(await fsp.readFile(stateFile,'utf8')):{schemaVersion:1,assets:{}};
          const old=state.assets[id];
          state.assets[id]={version:p.version,path:path.relative(runtime,dest),previous:displaced?path.relative(runtime,backup):old?.path||null};
          const tmp=stateFile+'.'+op.id;
          await fsp.writeFile(tmp,JSON.stringify(state,null,2));
          await renameRuntime(tmp,stateFile);
        }
      }
      op.state='ready';
    } finally { try{if(stage)await fsp.rm(stage,{recursive:true,force:true});}finally{await unlock();} }
  }
}
