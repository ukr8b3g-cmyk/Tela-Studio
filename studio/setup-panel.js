import {locale} from './locale.js';

export function openSetupPanel(dialog,api,{modelRoot,onWeightsInstalled,onEngineChanged,selectEngine,initialReview}={}){
  const previous=dialog.querySelector('[data-runtime-setup]');
  const wasOpen=selectEngine||initialReview?true:previous?.open??true;
  let downloadOpen=previous?.querySelector('[data-weight-downloads]')?.open??false;
  let targetRoot=initialReview?modelRoot:(dialog.open?previous?.dataset.modelRoot:null)||modelRoot;
  previous?.remove();
  const panel=document.createElement('details');
  panel.dataset.runtimeSetup='';
  const t=(ja,en)=>locale()==='ja'?ja:en;
  function add(tag,text,parent){
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  }
  add('summary',t('実行環境のセットアップ','Runtime setup'),panel);
  const box=add('div','',panel);
  const status=add('small','',panel);
  status.setAttribute('role','status');
  dialog.querySelector('#savePrefs').before(panel);
  function button(parent,text,fn){
    const b=add('button',text,parent);b.type='button';
    b.onclick=async()=>{try{await fn();}catch(e){status.textContent=e.message;}};
    return b;
  }
  async function draw(){
    const state=await api('/api/setup/status'+(targetRoot?'?modelRoot='+encodeURIComponent(targetRoot):''));
    if(!panel.isConnected)return;
    panel.dataset.modelRoot=state.modelRoot;
    box.replaceChildren();
    const assets=new Map(state.assets.map(a=>[a.id,a]));
    const name=id=>({custom:t('手動指定','Custom')+' · Tela '+state.customVersion,tela:'Tela v0.4.38',tela058:'Tela v0.5.8','tela058-codec':'Tela v0.5.8 · CodecOPSD',ffmpeg:'FFmpeg + FFprobe',dwd:t('旧DWD用 Tela B','Tela B for legacy DWD')})[id]||id;
    if(state.vcRuntime.state!=='unsupported'){
      const runtime=state.vcRuntime;
      const label='Microsoft Visual C++ (x64)';
      add('p',label+' · '+(runtime.state==='ready'?t('検出済み','Detected'):t('未検出','Missing')),box);
      if(runtime.state==='missing'){
        const actions=add('div','',box);
        const launch=button(actions,t('公式インストーラーを起動','Run official installer'),async()=>{
          launch.disabled=true;
          status.textContent=t('Microsoftのインストーラーを取得しています。','Downloading the Microsoft installer…');
          try{
            const result=await api('/api/setup/vc-runtime',{});
            status.textContent=result.installing?t('インストーラーを実行中です。','The installer is running.'):
              result.restart?t('Windowsの再起動後に再確認してください。','Restart Windows, then check again.'):
              result.cancelled?t('インストールを中止しました。','Installation cancelled.'):
              result.state==='ready'?t('Visual C++を確認しました。','Visual C++ detected.'):
              t('Visual C++が見つかりません。導入後に再確認してください。','Visual C++ is missing. Check again after installation.');
          }finally{if(panel.isConnected)await draw();}
        });
        launch.disabled=runtime.installing;
        const manual=add('a',t('自分で導入（Microsoft）','Install manually (Microsoft)'),actions);
        manual.href='https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist';
        manual.target='_blank';manual.rel='noopener';
        button(actions,t('再確認','Check again'),draw);
      }
    }
    const label=add('label',t('通常生成のエンジン','Standard generation engine'),box);
    const engine=add('select','',label);
    const ready=id=>state.engineOptions.find(option=>option.id===id)?.ready;
    for(const {id} of state.engineOptions){
      const installed=ready(id);
      engine.add(new Option(name(id)+(id===state.defaultEngine?t('（初期値）',' (default)'):'')+(installed?'':t('・未導入',' · not installed')),id));
    }
    engine.value=selectEngine||state.engine;
    selectEngine=null;
    label.title=engine.title=t('次にキューに追加するショットに適用します。旧DWDの長尺生成は専用エンジンを使います。','Applies to the next shots added to the queue. Legacy windowed DWD uses a dedicated engine.');
    const pick=async id=>{const selection=await api('/api/setup/engine',{id});onEngineChanged?.(selection);status.textContent=t('使用中：','In use: ')+name(id);};
    const selectButton=button(box,'',async()=>{
      if(!ready(engine.value))await review([engine.value],[],engine.value);
      else {await pick(engine.value);await draw();}
    });
    function updateEngine(){
      const installed=ready(engine.value);
      selectButton.textContent=installed?(engine.value===state.engine?t('使用中','In use'):t('この版に切替','Use this version')):t('導入内容を確認','Review installation');
      selectButton.disabled=installed&&engine.value===state.engine;
    }
    engine.onchange=()=>{reviewVersion++;confirmBox.replaceChildren();updateEngine();};updateEngine();
    const missing=Object.values(state.tools).some(ok=>!ok);
    const toolDetails=add('details','',box);
    add('summary',['ffmpeg','ffprobe'].map(k=>k+' · '+(state.tools[k]?t('利用可','Available'):t('未検出','Missing'))).join('　'),toolDetails);
    const sources={
      path:t('既存の環境から使用','Reused from your environment'),
      studio:t('Studioで導入','Installed by Studio'),
      portable:t('アプリフォルダー内','In the app folder')
    };
    for(const [key,label] of [['node','Node.js'],['ffmpeg','FFmpeg'],['ffprobe','FFprobe']]){
      const info=state.toolInfo[key];
      add('div',info?[label,info.version,sources[info.source]].filter(Boolean).join(' · '):label+' · '+t('未検出','Missing'),toolDetails);
      if(info)add('small',info.file,toolDetails).style.overflowWrap='anywhere';
    }
    if(missing)button(box,t('動画ツールをセットアップ','Set up video tools'),()=>review(['ffmpeg'],[],null,true));
    const more=add('details','',box);
    add('summary',t('追加機能・修復・オフライン導入','Optional features, repair and offline setup'),more);
    const folder=add('label',t('オフラインのZIPフォルダー（任意）','Offline ZIP folder (optional)'),more);
    const offline=add('input','',folder);
    for(const id of ['ffmpeg','tela','tela058']){
      const a=assets.get(id);
      if(!a)continue;
      button(more,name(id)+' · '+(a.ready?t('検査・修復','Verify and repair'):t('導入','Install')),()=>review([id],[],null,a.ready));
    }
    const weights=add('details','',box);
    weights.dataset.weightDownloads='';
    weights.open=downloadOpen;
    weights.ontoggle=()=>{downloadOpen=weights.open;};
    add('summary',t('LoRAを取得','Download LoRAs'),weights);
    const library=add('input','',add('label',t('モデルフォルダー（保存先）','Model folder (destination)'),weights));library.type='text';library.value=state.modelRoot;
    const selected=[];
    const size=bytes=>(bytes/1e9).toLocaleString(locale()==='ja'?'ja-JP':'en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' GB';
    for(const item of state.models){
      const row=add('div','',weights);
      const label=add('label','',row);label.className='check';
      const input=add('input','',label);input.type='checkbox';
      label.append(document.createTextNode(item.label+' · '+size(item.bytes)));
      label.title=item.id;
      if(item.present)add('small',t('既存ファイルあり','File already present'),row);
      const link=add('a',t('利用条件','License'),row);link.href=item.license;link.target='_blank';link.rel='noopener';
      selected.push({item,input});
    }
    const total=add('output','',weights);
    const reviewWeights=button(weights,t('取得内容を確認','Review downloads'),async()=>review([],selected.filter(x=>x.input.checked).map(x=>x.item.id)));
    const confirmBox=add('div','',box);
    let reviewVersion=0;
    function updateTotal(){
      reviewVersion++;
      const files=selected.filter(x=>x.input.checked);
      const sameFolder=library.value.trim()===state.modelRoot;
      const bytes=files.reduce((sum,{item})=>sum+((sameFolder&&item.present)?0:item.bytes),0);
      total.textContent=t(' ダウンロード合計 ',' Total download ')+size(bytes);
      reviewWeights.disabled=!files.length;
      confirmBox.replaceChildren();
    }
    for(const {input} of selected)input.onchange=updateTotal;
    library.oninput=updateTotal;
    updateTotal();
    async function review(ids,modelIds,activate=null,repair=false){
      confirmBox.replaceChildren();
      const version=++reviewVersion;
      const folder=library.value.trim();
      const plan=await api('/api/setup/plan',{assets:ids,modelIds,offline:offline.value.trim(),modelRoot:folder,repair});
      if(!panel.isConnected||version!==reviewVersion)return;
      if(modelIds.length||ids.includes('tela058-codec')){
        add('p',t('選んだファイルをダウンロードしますか？','Download the selected files?')+' '+size(plan.bytes),confirmBox);
        const files=add('ul','',confirmBox);
        for(const item of plan.assets){
          const file=item.model?item.id.split('/').at(-1):name(item.id);
          const sizeLabel=item.existing?t('既存ファイルを確認','Check existing file'):size(item.bytes);
          const row=add('li',file+' · '+sizeLabel,files);
          add('div',item.directory,row).style.overflowWrap='anywhere';
          if(item.license){
            const link=add('a',t('利用条件','License'),row);
            link.href=item.license;link.target='_blank';link.rel='noopener';
          }
        }
      }else add('p',plan.assets.map(a=>name(a.id)+' → '+a.directory).join(' / ')+' · '+Math.round(plan.bytes/1048576)+' MiB',confirmBox);
      const download=modelIds.length||ids.includes('tela058-codec');
      const label=!plan.bytes&&activate?t('この版に切替','Use this version'):download?t('ダウンロード','Download'):t('インストールを実行','Install');
      button(confirmBox,label,async()=>{
        const op=await api('/api/setup/apply',{planId:plan.id});
        if(modelIds.length)targetRoot=folder||state.modelRoot;
        await watch(op,activate,modelIds.length?targetRoot:null,ids.includes('dwd'));
      });
      button(confirmBox,t('戻る','Back'),()=>confirmBox.replaceChildren());
    }
    async function watch(op,activate,installedRoot=null,dedicated=false){
      for(const el of box.querySelectorAll('button,select,input'))el.disabled=true;
      const cancel=button(confirmBox,t('中止','Cancel'),()=>api('/api/setup/operations/'+op.id+'/cancel',{}));
      try{
        while(panel.isConnected&&!['ready','failed','cancelled'].includes(op.state)){
          status.textContent=name(op.asset||'')+' '+(op.total?Math.round(100*op.received/op.total)+'%':'');
          await new Promise(r=>setTimeout(r,500));op=await api('/api/setup/operations/'+op.id);
        }
        if(!panel.isConnected)return;
        if(op.state==='ready'){
          status.textContent=dedicated?t('導入完了。専用エンジンを使うにはStudioを再起動してください。','Installed. Restart Studio to use the dedicated engine.'):t('導入完了','Installation complete');
          if(installedRoot&&onWeightsInstalled)await onWeightsInstalled(installedRoot);
          if(activate)await pick(activate);
        }else status.textContent=op.error||t('中止しました','Cancelled');
      }finally{cancel.remove();if(panel.isConnected)await draw();}
    }
    if(state.operation)await watch(state.operation,null);
    else if(initialReview){
      const {ids,modelIds,activate}=initialReview;
      initialReview=null;
      await review(ids,modelIds,activate);
      confirmBox.scrollIntoView({block:'nearest'});
    }
  }
  panel.open=wasOpen;
  draw().catch(e=>{status.textContent=e.message;});
}
