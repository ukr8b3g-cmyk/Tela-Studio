import fs from 'node:fs';
import fsp from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import https from 'node:https';
import {setTimeout as delay} from 'node:timers/promises';

export async function digest(file) {
  const hash=createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function downloadResponse(url,signal,headers={}){
  for(let attempt=0;attempt<3;attempt++){
    try{return await fetch(url,{signal,headers});}
    catch(error){
      if(signal.aborted)throw error;
      if(error.cause?.code==='UND_ERR_CONNECT_TIMEOUT')break;
      if(!['ENOTFOUND','EAI_AGAIN'].includes(error.cause?.code))throw error;
      if(attempt<2)await delay(1000*(attempt+1),undefined,{signal});
    }
  }
  // Retry through IPv4 if the default fetch connection times out or cannot resolve the host.
  let target=new URL(url);
  for(let redirects=0;redirects<=8;redirects++){
    const response=await new Promise((resolve,reject)=>{
      const request=https.get(target,{signal,headers,family:4},resolve);
      request.once('error',reject);
      request.setTimeout(30000,()=>request.destroy(Error('Download connection timed out')));
    });
    if([301,302,303,307,308].includes(response.statusCode)&&response.headers.location){
      response.resume();
      target=new URL(response.headers.location,target);
      continue;
    }
    return {status:response.statusCode,headers:new Headers(response.headers),body:Readable.toWeb(response)};
  }
  throw Error('Too many download redirects');
}

// Only a strong validator for the same URL and expected length can resume a partial file.
export async function receiveAsset(p, part, op, signal) {
  const sidecar=part+'.json';
  const state=await fsp.readFile(sidecar,'utf8').then(s=>JSON.parse(s)).catch(()=>null);
  const size=await fsp.lstat(part).then(s=>s.isFile()?s.size:0).catch(()=>0);
  let offset=state?.url===p.url && state.bytes===p.bytes && /^"[^"]*"$/.test(state.etag) && size<p.bytes ? size : 0;
  let res=await downloadResponse(p.url,signal,offset?{Range:'bytes='+offset+'-','If-Range':state.etag}:{});
  if(offset && (res.status===416 || res.status===206 && (res.headers.get('etag')!==state.etag ||
    res.headers.get('content-range')!=='bytes '+offset+'-'+(p.bytes-1)+'/'+p.bytes))) {
    await res.body?.cancel(); res=await downloadResponse(p.url,signal); offset=0;
  }
  if(res.status===200)offset=0;
  else if(!offset || res.status!==206){await res.body?.cancel();throw Error('Download HTTP '+res.status);}
  if(!offset)await fsp.rm(part,{force:true});
  await fsp.writeFile(sidecar,JSON.stringify({url:p.url,bytes:p.bytes,etag:res.headers.get('etag')}));
  op.received=offset;
  const meter=new Transform({transform(chunk,_,cb){
    op.received+=chunk.length;
    cb(op.received>p.bytes?Error('Download exceeds expected size'):null,chunk);
  }});
  await pipeline(Readable.fromWeb(res.body),meter,fs.createWriteStream(part,{flags:offset?'a':'wx'}),{signal});
  op.state='verifying';
  if(op.received!==p.bytes || await digest(part)!==p.sha256){
    await fsp.rm(part,{force:true});await fsp.rm(sidecar,{force:true});
    throw Error('Download size or SHA-256 mismatch: '+p.url);
  }
  await fsp.rm(sidecar,{force:true});
}
