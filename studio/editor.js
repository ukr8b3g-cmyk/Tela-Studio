import {text as tr} from './locale.js';
export function orderedQueue(jobs,order){
  const active=jobs.filter(j=>j.state==='running'||j.state==='waiting');
  if(order){
    const byId=new Map(active.map(j=>[j.id,j]));
    return order.map(id=>byId.get(id)).filter(Boolean);
  }
  // Old servers return newest first and don't provide a queue index.
  return active.reverse().sort((a,b)=>Number(b.state==='running')-Number(a.state==='running'));
}
export function editHistory(){
  let current=null,projectId,content,key='',back=[],next=[];
  const state=p=>JSON.stringify([p.shots,p.hiddenMedia]);
  function show(){document.getElementById('undo').disabled=!back.length;document.getElementById('redo').disabled=!next.length;}
  return {
    reset(p){
      current=JSON.stringify(p);projectId=p.projectId;content=state(p);
      key='';back=[];next=[];show();
      return current;
    },
    boundary(){key='';},
    note(p,group=''){
      if(current===null||projectId!==p.projectId)return this.reset(p);
      const value=JSON.stringify(p);
      if(value===current)return current;
      // Only the first keystroke of an edit group creates an undo entry.
      if(group&&key===group){
        content=null;
      }else{
        const previous=content??state(JSON.parse(current));
        content=state(p);
        if(previous!==content){
          back.push(current);
          if(back.length>100)back.shift();
          next=[];key=group;show();
        }
      }
      current=value;
      return current;
    },
    travel(forward){
      const source=forward?next:back,dest=forward?back:next;
      if(!source.length)return null;
      dest.push(current);current=source.pop();content=null;key='';show();
      return JSON.parse(current);
    }
  };
}
export function projectFiles({get,load,fresh,notice,guard}){
  const fingerprint=p=>JSON.stringify({...p,active:undefined});
  let handle=null,fileName='Tela-project.json',saved=localStorage.getItem('tela-studio-project-v1')?null:fingerprint(get());
  const opts={types:[{description:'Tela Studio project',accept:{'application/json':['.json']}}]};
  function reset(p,name,h){handle=h;fileName=name;saved=fingerprint(p);}
  function approve(){return saved===fingerprint(get())||confirm(tr('プロジェクトを切り替えます。ファイルに保存していない編集を閉じますか？'));}
  async function save(as){
    const data=JSON.stringify(get(),null,2);
    if(window.showSaveFilePicker){
      const h=(!as&&handle)||await window.showSaveFilePicker({...opts,suggestedName:fileName});
      const stream=await h.createWritable();await stream.write(data);await stream.close();reset(JSON.parse(data),h.name,h);
    }else{
      const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.href=url;a.download=fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);saved=fingerprint(JSON.parse(data));
    }
    notice(tr('保存しました。 ')+fileName);
  }
  const run=fn=>guard(async()=>{try{await fn();}catch(e){if(e.name!=='AbortError')throw e;}});
  const by=id=>document.getElementById(id);
  by('newProject').onclick=()=>{if(approve()){const p=fresh();load(p);reset(p,'Tela-project.json',null);notice(tr('新しいプロジェクトを作成しました。'));}};
  by('open').onclick=run(async()=>{if(!approve())return;if(!window.showOpenFilePicker){by('projectFile').click();return;}
    const [h]=await window.showOpenFilePicker(opts);const file=await h.getFile();load(JSON.parse(await file.text()));reset(get(),file.name,h);notice(tr('開きました。 ')+file.name);});
  by('projectFile').onchange=run(async()=>{const f=by('projectFile').files[0];by('projectFile').value='';if(f){load(JSON.parse(await f.text()));reset(get(),f.name,null);notice(tr('プロジェクトを開きました。'));}});
  by('save').onclick=run(()=>save(false));by('saveAs').onclick=run(()=>save(true));
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&!document.querySelector('dialog[open]')){e.preventDefault();by(e.shiftKey?'saveAs':'save').click();}});
}

