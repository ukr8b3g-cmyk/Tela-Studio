export function continuumResult(log) {
  const chunks=[];
  let current;
  for(const line of log.split(/\r?\n/)){
    let m=/^continuum chunk=(\d+)\/(\d+) seed=(\d+) raw=(\d+) trim=(\d+) kept=(\d+)/.exec(line);
    if(m){
      current={index:+m[1],count:+m[2],seed:m[3],raw:+m[4],trim:+m[5],kept:+m[6],framesEnd:null,pcmEnd:null};
      chunks.push(current);continue;
    }
    if(!current)continue;
    m=/^stages .*?sample_ms=([\d.]+) decode_ms=([\d.]+)/.exec(line);
    if(m){current.samplingMs=+m[1];current.decodeMs=+m[2];continue;}
    m=/^continuum assembled=(\d+) frames_end=(\d+) pcm_end=(\d+) video_corrected=(\d+) audio_fade=(\d+) audio_lag=(-?\d+) gain=([\d.]+)/.exec(line);
    if(m&&+m[1]===current.index)Object.assign(current,{framesEnd:+m[2],pcmEnd:+m[3],videoCorrected:+m[4],audioFade:+m[5],audioLag:+m[6],audioGain:+m[7]});
  }
  return {chunks,joins:chunks.slice(0,-1).map(c=>c.framesEnd).filter(n=>n!==null)};
}

export function continuumProgress(log){
  const chunk=[...log.matchAll(/^continuum chunk=(\d+)\/(\d+) .+$/gm)].at(-1);
  if(!chunk)return null;
  const lines=log.slice(chunk.index);
  const step=[...lines.matchAll(/^attention execution_step=(\d+)\/(\d+)/gm)].at(-1);
  const assembled=/^continuum assembled=/m.test(lines);
  return {chunk:+chunk[1],chunks:+chunk[2],current:step?+step[1]:0,total:step?+step[2]:null,assembled};
}
