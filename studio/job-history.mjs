import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

// Group only published results that live together. A legacy per-job directory
// or a link still gets the same file check as playback.
function indexOutputs(ordered,resultPath){
  const folders=new Map();
  for(const job of ordered){
    if(job.state!=='done')continue;
    const file=resultPath(job),folder=path.dirname(file);
    if(!folders.has(folder))folders.set(folder,[]);
    folders.get(folder).push({job,name:path.basename(file)});
  }
  return folders;
}

function listFiles(folder,entries){
  if(entries.length<16)return;
  try{
    return new Set(fs.readdirSync(folder,{withFileTypes:true}).filter(f=>f.isFile()).map(f=>f.name));
  }catch{
    // A user may have permission to read individual files but not list the folder.
  }
}

export function createJobHistory({jobs,resultPath,resultAvailable,summary}){
  let version,ordered,running,folders;
  const available=new Map();

  function invalidate(job){
    // The running job is already returned on each poll, including its updated metadata.
    if(job?.state==='running'&&running?.includes(job))return;
    ordered=null;
  }

  function read(since){
    let changed=!ordered;
    if(!ordered){
      ordered=[...jobs.values()].reverse().sort((a,b)=>b.created-a.created);
      running=ordered.filter(j=>j.state==='running');
      folders=indexOutputs(ordered,resultPath);
      available.clear();
    }
    // Also detect files removed or restored in Explorer between polls, for every client.
    for(const [folder,entries] of folders){
      const files=listFiles(folder,entries);
      for(const {job,name} of entries){
        const present=files?.has(name)||resultAvailable(job);
        if(available.get(job)!==present){available.set(job,present);changed=true;}
      }
    }
    if(changed)version=randomUUID();
    if(since===version)return {version,updates:running.map(j=>summary(j))};
    const rows=[],playback=[];
    for(const j of ordered){
      if(!j.removedFromHistory){
        rows.push(summary(j,available.get(j)));
      }else if(since!=null&&j.state==='done'&&available.get(j)){
        // A saved project can still refer to the exported file after history removal.
        const {name,mode,customTitle,copyCount,frames}=j.shot;
        playback.push({id:j.id,name,mode,customTitle,copyCount,frames,created:j.created});
      }
    }
    // Keep the original GET /api/jobs array contract for older clients.
    if(since==null)return rows;
    // The worker consumes the Map in insertion order, even when timestamps tie.
    const queue=[];
    for(const j of jobs.values())if(j.state==='running'||j.state==='waiting')queue.push(j.id);
    return {version,jobs:rows,queue,...(playback.length?{playback}:{})};
  }
  return {read,invalidate};
}
