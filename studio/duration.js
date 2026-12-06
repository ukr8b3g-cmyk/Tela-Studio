export const maxVideoFrames=5+17*Math.floor((2147483647-5)/17);
export const minVideoFrames=5;
export const minSeconds=minVideoFrames/24;
export const maxSeconds=maxVideoFrames/24;

export function durationFrames(seconds){
  if(!Number.isFinite(seconds)||seconds<=0||seconds>maxSeconds)return null;
  return Math.min(maxVideoFrames,Math.max(minVideoFrames,5+17*Math.round((seconds*24-5)/17)));
}
