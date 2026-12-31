import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

export function readGpuRow(row){
  const m=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*$/.exec(row);
  if(m&&+m[3]>0)return {index:+m[1],usedMiB:+m[2],totalMiB:+m[3]};
}

export const gpuQuery=['--query-gpu=index,memory.used,memory.total','--format=csv,noheader,nounits'];

// One optional sampler for the running job. These values include all GPU users.
export function monitorVram(launch=spawn){
  const intervalMs=250,peaks=new Map(),latest=new Map();
  // The status strip may reuse a complete, fresh set of samples. Never
  // substitute a peak, a partial GPU list or an old sample for a live reading.
  stop.current=devices=>{
    if(!devices?.length||latest.size!==devices.length)return;
    const now=performance.now(),rows=devices.map(device=>latest.get(device.index));
    if(rows.every(row=>row&&now-row.at<intervalMs*4))return rows.map(row=>row.sample);
  };
  let child,lines;
  function stop(){
    latest.clear();lines?.close();
    if(child?.pid&&child.exitCode===null&&!child.killed)child.kill();
    process.off('exit',stop);
    if(peaks.size)return {intervalMs,devices:[...peaks.values()]};
  }
  try{
    child=launch('nvidia-smi',[...gpuQuery,'--loop-ms='+intervalMs],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    process.once('exit',stop);
    child.on('error',stop);
    lines=createInterface({input:child.stdout,crlfDelay:Infinity});
    lines.on('error',stop);
    lines.on('line',line=>{
      const sample=readGpuRow(line);
      if(sample)latest.set(sample.index,{sample,at:performance.now()});
      if(sample&&sample.usedMiB>(peaks.get(sample.index)?.usedMiB??-1))peaks.set(sample.index,sample);
    });
  }catch{stop();}
  return stop;
}
