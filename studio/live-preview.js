// The normal viewer stays intact underneath. Ignore late image loads from a different
// job, manual media selection, or a playback that started during the request.
export function createLivePreview(viewer,toggle,caption){
  const key='tela-studio-live-preview';
  let job,held='',image,badge,pending,last=0;
  try{toggle.checked=localStorage.getItem(key)!=='off';}catch{}
  function clear(){
    if(pending){pending.onload=pending.onerror=null;pending.removeAttribute('src');pending=null;}
    image?.remove();badge?.remove();
    image=badge=null;last=0;
  }
  function hold(){
    if(job)held=job.id;
    clear();
  }
  function update(current){
    if(current?.id!==job?.id){clear();held='';}
    job=current;
    const frame=job?.preview;
    if(!toggle.checked||!frame||held===job.id){clear();return;}
    const media=viewer.querySelector('video,audio');
    if(media&&!media.paused){hold();return;}
    if(frame.seq<=last||pending)return;
    const next=new Image();
    pending=next;
    next.className='liveFrame';
    next.alt=caption(job,frame);
    next.onload=()=>{
      if(pending!==next)return;
      pending=null;
      if(!toggle.checked||!job||held===job.id||media&&!media.paused)return;
      if(!badge){
        badge=document.createElement('span');
        badge.className='liveStep';
        viewer.append(badge);
      }
      image?.remove();
      image=next;last=frame.seq;
      badge.textContent=next.alt;
      viewer.append(next);
    };
    next.onerror=()=>{if(pending===next)pending=null;};
    next.src='/jobs/'+job.id+'/preview?seq='+frame.seq;
  }
  toggle.onchange=()=>{
    try{localStorage.setItem(key,toggle.checked?'on':'off');}catch{}
    held='';update(job);
  };
  viewer.addEventListener('play',hold,true);
  return {update,hold};
}
