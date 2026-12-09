import {minVideoFrames,maxVideoFrames} from './duration.js';
import {text as tr,runName} from './locale.js';
export function createTimeline({getShots,takeFor,seekTo,audioName,wireAudio}){
  const by=id=>document.getElementById(id),scroll=by('timeScroll'),canvas=by('trackCanvas'),ruler=by('ruler'),head=by('head');
  const stills=document.createElement('div');stills.className='stillTrack';scroll.after(stills);
  let spans=[],seconds=0,scale=1,time=0,zoom=1,raf=0,playing=false,anchor=0,last=0;
  const stamp=t=>{const cs=Math.round(t*100);return Math.floor(cs/6000)+':'+(Math.floor(cs/100)%60).toString().padStart(2,'0')+'.'+(cs%100).toString().padStart(2,'0');};
  function set(t,inspect=true){
    time=Math.max(0,Math.min(seconds,t));head.style.left=(time*scale)+'px';head.setAttribute('aria-valuemax',seconds.toFixed(3));head.setAttribute('aria-valuenow',time.toFixed(3));by('timecode').textContent=stamp(time)+' / '+stamp(seconds);
    const span=spans.find(s=>s.end>time)||spans.at(-1);
    if(inspect&&span)seekTo(span.shot,Math.min(time-span.start,span.end-span.start-1/48),playing);
  }
  function pause(){playing=false;cancelAnimationFrame(raf);by('playLine').textContent='▶';const v=by('viewer').querySelector('video');if(v)v.pause();}
  function tick(now){if(!playing)return;set(anchor+(now-last)/1000);
    if(time>=seconds){pause();return;}
    if(time*scale>scroll.scrollLeft+scroll.clientWidth)scroll.scrollLeft=time*scale;
    raf=requestAnimationFrame(tick);
  }
  by('playLine').onclick=()=>{if(playing)return pause();if(!seconds)return;if(time>=seconds)set(0,false);playing=true;by('playLine').textContent='Ⅱ';anchor=time;last=performance.now();raf=requestAnimationFrame(tick);};
  function paint(){
    spans=[];seconds=0;stills.replaceChildren();
    const track=by('timeline'),audio=by('audioLane');audio.replaceChildren();
    for(const shot of getShots()){
      const take=takeFor(shot);
      if(shot.mode!=='still'){const start=seconds;seconds+=(take?.frames||shot.frames)/24;spans.push({start,end:seconds,shot,take});}
    }
    scale=Math.max(1,scroll.clientWidth-54)/Math.max(seconds,1/24)*zoom;
    canvas.style.width=Math.max(scroll.clientWidth,Math.ceil(seconds*scale)+54)+'px';by('appendDrop').style.left=(seconds*scale+3)+'px';
    by('zoomOut').disabled=by('fit').disabled=zoom<=1;by('zoomIn').disabled=zoom>=Number(by('zoom').max);
    ruler.replaceChildren();
    const step=[1/24,0.25,.5,1,2,5,10,30,60,120,300,600,1800,3600].find(n=>n*scale>=60)||Math.ceil(60/scale/3600)*3600;
    for(let t=0;t<seconds;t+=step){const mark=document.createElement('span');mark.style.left=(t*scale)+'px';mark.textContent=Number(t.toFixed(2))+'s';ruler.append(mark);}
    for(const b of [...track.children]){
      const shot=getShots().find(s=>s.id===b.dataset.id);if(!shot)continue;
      if(shot.mode==='still'){stills.append(b);continue;}
      const segment=spans.find(s=>s.shot===shot);
      const px=Math.max(1,(segment.end-segment.start)*scale);b.style.width=px+'px';
      for(const pin of shot.keyframes||[]){
        const mark=document.createElement('span');mark.className='keyframeMarker';
        mark.style.left=Math.min(px,Math.max(0,pin.frame/24*scale))+'px';
        mark.title=tr('中間キーフレーム')+' · '+stamp(pin.frame/24);b.append(mark);
      }
      const sound=document.createElement('div');sound.className='audioClip';sound.style.width=px+'px';sound.textContent=audioName(shot)||tr('♫ 音声をドロップ');sound.title=runName(shot)+' · '+sound.textContent;audio.append(sound);wireAudio(sound,shot);
      if(segment.take){const strip=document.createElement('span');strip.className='clipFrames';const count=Math.max(1,Math.min(24,Math.ceil(px/95)));
        for(let i=0;i<count;i++){const tile=document.createElement('span'),film=document.createElement('img');film.className='film';film.alt='';film.draggable=false;film.src='/jobs/'+segment.take.id+'/filmstrip';
          film.style.left=(-100*Math.min(5,Math.floor((i+.5)*6/count)))+'%';tile.append(film);strip.append(tile);}b.prepend(strip);}
    }
    audio.hidden=!spans.length;stills.hidden=!stills.children.length;set(time,false);by('playLine').disabled=!seconds;
  }
  let redraw;
  function refresh(){redraw?.();}
  function scrub(e){const rect=canvas.getBoundingClientRect();set((e.clientX-rect.left)/scale);}
  for(const node of [head,ruler]){
    node.onpointerdown=e=>{pause();node.setPointerCapture(e.pointerId);scrub(e);};
    node.onpointermove=e=>{if(node.hasPointerCapture(e.pointerId))scrub(e);};
    node.onpointerup=e=>{if(node.hasPointerCapture(e.pointerId))node.releasePointerCapture(e.pointerId);};
  }
  head.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pause();set(time+(e.key==='ArrowLeft'?-1:1)/24);}};
  by('zoom').oninput=()=>{const x=time*scale-scroll.scrollLeft;zoom=Number(by('zoom').value);refresh();scroll.scrollLeft=time*scale-x;};
  for(const [id,factor] of [['zoomOut',.5],['fit',0],['zoomIn',2]])by(id).onclick=()=>{by('zoom').value=Math.max(1,Math.min(Number(by('zoom').max),zoom*factor));by('zoom').oninput();};
  function addHandles(card,shot,previous,commit){
    for(const edge of previous?['left','right']:['right']){
      const handle=document.createElement('span'),left=edge==='left';handle.className='handle '+edge;handle.tabIndex=0;handle.role='slider';
      handle.title=left?tr('境界を移動（前後の合計尺を保持）'):tr('ショットの長さを変更');handle.setAttribute('aria-label',runName(shot)+' · '+handle.title);
      handle.setAttribute('aria-valuemin',String(minVideoFrames));handle.setAttribute('aria-valuemax',String(maxVideoFrames));handle.setAttribute('aria-valuenow',String(left?previous.frames:shot.frames));
      const arrange=(units,a,b)=>{
        const minA=Math.min(minVideoFrames,a),minB=Math.min(minVideoFrames,b);
        const min=left?Math.max(minA-a,b-maxVideoFrames):minA-a,max=left?Math.min(maxVideoFrames-a,b-minB):maxVideoFrames-a;
        const delta=17*Math.max(Math.ceil(min/17),Math.min(units,Math.floor(max/17)));
        if(left){previous.frames=a+delta;shot.frames=b-delta;}else shot.frames=a+delta;
      };
      const commitDuration=(a,b)=>{
        const activeBefore=left?b:a;
        if(shot.frames!==activeBefore)delete shot.requestedSeconds;
        if(left&&previous.frames!==a)delete previous.requestedSeconds;
        commit();
      };
      handle.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.stopPropagation();e.preventDefault();pause();const a=left?previous.frames:shot.frames,b=shot.frames;arrange(e.key==='ArrowLeft'?-1:1,a,b);commitDuration(a,b);
        [...by('timeline').children].find(n=>n.dataset.id===shot.id)?.querySelector('.handle.'+edge)?.focus({preventScroll:true});};
      handle.onclick=e=>e.stopPropagation();
      handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();pause();card.draggable=false;handle.setPointerCapture(e.pointerId);
        const x=e.clientX,a=left?previous.frames:shot.frames,b=shot.frames,initialScale=scale;
        const segment=spans.find(item=>item.shot===shot),start=left?segment.start:segment.end;
        const anchors=[time,...spans.flatMap(span=>[span.start,span.end])];
        const line=document.createElement('output');line.className='resizeLine';canvas.append(line);
        function show(s){const box=[...by('timeline').children].find(n=>n.dataset.id===s.id);if(box){const width=s.frames/24*initialScale+'px';box.style.width=width;box.querySelector('small').textContent=(s.frames/24).toFixed(2)+tr(' 秒');const index=spans.findIndex(span=>span.shot===s);by('audioLane').children[index].style.width=width;}}
        handle.onpointermove=ev=>{const t=start+(ev.clientX-x)/initialScale;
          const near=ev.altKey?null:anchors.reduce((best,n)=>Math.abs(n-t)*initialScale<=8&&(best===null||Math.abs(n-t)<Math.abs(best-t))?n:best,null);
          arrange(Math.round(((near??t)-start)*24/17),a,b);show(shot);if(left)show(previous);
          const at=start+((left?previous.frames:shot.frames)-a)/24;line.style.left=Math.min(canvas.clientWidth-40,Math.max(0,at*initialScale))+'px';line.textContent=stamp(at);
        };
        const finish=()=>{line.remove();handle.onpointermove=null;card.draggable=true;commitDuration(a,b);};handle.onpointerup=finish;handle.onpointercancel=()=>{arrange(0,a,b);finish();};
      };card.append(handle);
    }
  }
  new ResizeObserver(()=>refresh()).observe(scroll);
  return {paint,pause,addHandles,frameAtHead(id){const span=spans.find(s=>s.shot.id===id);return span?Math.round((Math.max(span.start,Math.min(span.end-1/24,time))-span.start)*24):0;},seekAt(clientX){pause();set((clientX-canvas.getBoundingClientRect().left)/scale);},syncVideo(id,local){const span=spans.find(s=>s.shot.id===id);if(!playing&&span)set(span.start+Math.min(local,span.end-span.start),false);},bind(fn){redraw=fn;},home(){pause();set(0,false);scroll.scrollLeft=0;},startOf(id){pause();const s=spans.find(s=>s.shot.id===id);if(s)set(s.start,false);},pixelsPerSecond:()=>scale};
}

