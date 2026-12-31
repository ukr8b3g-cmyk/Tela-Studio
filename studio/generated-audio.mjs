export const speechFilter=[
  'highpass=f=75',
  'equalizer=f=360:t=q:w=0.85:g=-2.5',
  'equalizer=f=2600:t=q:w=0.85:g=3.5',
  'highshelf=f=4500:g=2.5',
  'alimiter=limit=0.89:level=0:latency=1'
].join(',');

export function usesSpeechClarity(shot){
  return (shot.mode==='fl'||shot.mode==='ref')&&shot.audio==='generate'&&shot.speechClarity===true;
}

export function generatedAudioArgs(shot){
  return usesSpeechClarity(shot)
    ? ['-af',speechFilter,'-c:a','aac','-b:a','192k']
    : ['-c:a','copy'];
}
