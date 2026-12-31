import fs from 'node:fs';

// Only size metadata and already converted inputs live here. Each job owns
// its own scratch file. Neither the original nor a previous job is modified.
function stamp(file){
  const s=fs.statSync(file,{bigint:true,throwIfNoEntry:false});
  return s?.isFile()?[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':'):null;
}

export function createInputCache({maxBytes=16*1024*1024,maxFiles=16}={}){
  const entries=new Map();
  let bytes=0;
  function forget(file){
    const entry=entries.get(file);
    if(!entry)return;
    bytes-=entry.png?.length??0;
    entries.delete(file);
  }
  function current(file){
    const version=stamp(file);
    const prior=entries.get(file);
    if(prior?.version===version){
      entries.delete(file);entries.set(file,prior);
      return prior;
    }
    forget(file);
    if(!version||maxFiles<=0)return null;
    const entry={version};
    entries.set(file,entry);
    while(entries.size>maxFiles)forget(entries.keys().next().value);
    return entry;
  }
  function valid(file,entry){
    return entry&&entries.get(file)===entry&&entry.version===stamp(file);
  }
  async function dimensions(file,signal,probe){
    signal?.throwIfAborted();
    const entry=current(file);
    if(entry?.size)return entry.size;
    const size=await probe();
    signal?.throwIfAborted();
    if(valid(file,entry))entry.size=size;
    return size;
  }
  async function prepare(file,transform,output,signal,convert){
    signal?.throwIfAborted();
    const entry=current(file);
    if(entry?.png&&entry.transform===transform){
      await fs.promises.writeFile(output,entry.png,{flag:'wx',signal});
      return true;
    }
    await convert();
    signal?.throwIfAborted();
    if(!entry||fs.statSync(output).size>maxBytes)return false;
    const png=await fs.promises.readFile(output,{signal});
    if(!valid(file,entry)||png.length>maxBytes)return false;
    bytes+=png.length-(entry.png?.length??0);
    entry.png=png;entry.transform=transform;
    // A concurrent probe may have touched another entry during the conversion.
    entries.delete(file);entries.set(file,entry);
    while(bytes>maxBytes)forget(entries.keys().next().value);
    return false;
  }
  return {dimensions,prepare,forget};
}
