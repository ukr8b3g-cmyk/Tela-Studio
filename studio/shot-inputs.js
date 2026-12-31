// One definition for the editor, prompt helper, geometry and native request.
// Older reference shots may have inactive first/last IDs left over from a mode change.
export function endpointImage(shot,key){
  if(shot.mode==='fl'||shot.mode==='ref'&&shot[key+'ForRef']===true)return shot[key]||'';
  return '';
}

export function referenceMode(shot,refs){
  const mode=refs.length?'ref':'fl';
  if(mode==='ref'&&shot.mode==='fl'){
    // Adding a voice, for example, should not convert an opening frame into a loose reference.
    shot.firstForRef=!!shot.first;
    shot.lastForRef=!!shot.last;
  }
  if(mode==='fl'&&shot.mode==='ref'){
    // Do not revive inactive frame IDs from a legacy reference-only project.
    for(const key of ['first','last']){
      shot[key]=endpointImage(shot,key);
      delete shot[key+'ForRef'];
    }
  }
  shot.refs=refs;
  return mode;
}

export function referenceOnly(shot,id){
  return shot.mode!=='fl'&&shot.promptOnly?.[id]===true;
}
export function audioRange(shot){
  return ['external','forced'].includes(shot.audio)&&shot.mode!=='still'?shot.audioRange:null;
}
export function soundMode(shot){
  if(shot.mode==='still')return 'none';
  const range=audioRange(shot);
  if(!range)return shot.audio==='external'?'forced':shot.audio;
  const {startMs,endMs}=range;
  if(!Number.isSafeInteger(startMs)||!Number.isSafeInteger(endMs)||startMs<0||startMs>=endMs)
    throw Error('固定する音声の終了時刻は開始時刻より後にしてください。');
  return 'forced:'+startMs+'ms-'+endMs+'ms';
}
export function hasAnchors(shot){
  return shot.mode!=='still'&&!!(endpointImage(shot,'first')||endpointImage(shot,'last')||shot.keyframes?.length);
}
export function anchorArgs(shot,windowed){
  if(!hasAnchors(shot)||shot.keyframeUntil==null||shot.keyframeUntil===0)return [];
  const v=shot.keyframeUntil;
  if(!Number.isFinite(v)||v<0||v>1)throw Error('キーフレームの解除しきい値は0〜1で指定してください。');
  if(['on','speed'].includes(shot.performance?.spectral))throw Error('キーフレーム解除を使うにはSpectral Tracingをオフにしてください。');
  if(windowed)throw Error('複数区間ではキーフレームの解除しきい値を0にしてください。');
  return ['--keyframe-until',String(v)];
}
