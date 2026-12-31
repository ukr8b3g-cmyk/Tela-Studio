import {locale} from './locale.js';

export function openSetupPanel(dialog,api,{modelRoot,onWeightsInstalled,onEngineChanged,selectEngine,initialReview}={}){
  const previous=dialog.querySelector('[data-runtime-setup]');
  const runtime=dialog.querySelector('#runtimeContent');
  const downloads=dialog.querySelector('#downloadContent');
  const feedback=dialog.querySelector('#setupFeedback');
  const keep=dialog.open&&!initialReview;
  const folderDraft=keep?downloads.querySelector('[data-destination]')?.value:null;
  const offlineDraft=keep?runtime.querySelector('[data-offline]')?.value:null;
  const chosen=keep?new Set([...downloads.querySelectorAll('input:checked')].map(input=>input.value)):new Set();
  let targetRoot=keep&&previous?.dataset.modelRoot||modelRoot;
  const panel=document.createElement('div');
  panel.dataset.runtimeSetup='';
  const t=(ja,en)=>locale()==='ja'?ja:en;
  function add(tag,text,parent){
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  }
  runtime.replaceChildren(panel);
  downloads.replaceChildren();feedback.replaceChildren();
  const box=add('div','',panel);
  const weights=add('div','',downloads);
  weights.dataset.weightDownloads='';
  const status=add('small','',feedback);
  status.setAttribute('role','status');
  let restoreDrafts=keep;
  function button(parent,text,fn){
    const b=add('button',text,parent);b.type='button';
    b.onclick=async()=>{try{await fn();}catch(e){status.textContent=e.message;}};
    return b;
  }
  async function draw(){
    const state=await api('/api/setup/status'+(targetRoot?'?modelRoot='+encodeURIComponent(targetRoot):''));
    if(!panel.isConnected)return;
    panel.dataset.modelRoot=state.modelRoot;
    box.replaceChildren();weights.replaceChildren();
    feedback.replaceChildren(status);
    const assets=new Map(state.assets.map(a=>[a.id,a]));
    const name=id=>{
      if(id==='ffmpeg')return 'FFmpeg + FFprobe';
      const asset=assets.get(id);
      if(!asset)return id;
      const cuda=state.engineOptions.find(o=>o.packageId===id)?.cuda;
      return 'Tela v'+asset.version+' · '+(cuda||'Steppe · '+id.split('-').at(-1));
    };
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
    const engineRow=add('div','',box);engineRow.className='setupChoice';
    const label=add('label','CUDA',engineRow);
    const engine=add('select','',label);
    const selectedOption=id=>state.engineOptions.find(option=>option.id===id);
    const ready=id=>selectedOption(id)?.ready;
    const engineName=option=>option.automatic?'Tela v'+option.version+' · '+t('自動','Auto')+' → '+option.cuda:name(option.packageId||option.id);
    for(const option of state.engineOptions){
      const {id,ready:installed}=option;
      engine.add(new Option(engineName(option)+(id===state.defaultEngine?t('（初期値）',' (default)'):'')+(installed?'':t('・未導入',' · not installed')),id));
    }
    engine.value=selectEngine||state.engine;
    selectEngine=null;
    label.title=engine.title=t('自動はNVIDIAドライバーが対応するCUDAを判定します。選択は次に追加するショットに適用します。CodecOPSDは通常版、Steppeは同じCUDAの専用版を使います。','Auto selects the build based on NVIDIA driver support. The selection applies to newly queued shots. CodecOPSD uses the standard engine. Steppe uses its own build for the same CUDA version.')+(state.driverCuda?' · CUDA '+state.driverCuda:'');
    const pick=async id=>{const selection=await api('/api/setup/engine',{id});onEngineChanged?.(selection);status.textContent=t('使用中：','In use: ')+engineName(selectedOption(id));};
    const selectButton=button(engineRow,'',async()=>{
      if(!ready(engine.value))await review([selectedOption(engine.value).packageId||engine.value],[],engine.value);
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
    const offline=add('input','',folder);offline.dataset.offline='';
    if(restoreDrafts&&offlineDraft)offline.value=offlineDraft;
    const cudaPackages=new Set(state.engineOptions.filter(option=>option.cuda).map(option=>option.packageId));
    for(const id of ['ffmpeg',...cudaPackages,state.featureEngine.id]){
      const a=assets.get(id);
      if(!a)continue;
      button(more,name(id)+' · '+(a.ready?t('検査・修復','Verify and repair'):t('導入','Install')),()=>review([id],[],null,a.ready));
    }
    const destination=add('div','',weights);destination.className='setupChoice';
    const library=add('input','',add('label',t('モデルフォルダー（保存先）','Model folder (destination)'),destination));
    library.type='text';library.dataset.destination='';
    library.value=restoreDrafts&&folderDraft!=null?folderDraft:state.modelRoot;
    button(destination,t('このフォルダーを確認','Check This Folder'),async()=>{targetRoot=library.value.trim()||modelRoot;await draw();});
    const selected=[];
    const size=bytes=>(bytes/1e9).toLocaleString(locale()==='ja'?'ja-JP':'en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' GB';
    for(const item of state.models.filter(entry=>entry.id.startsWith('loras/'))){
      const row=add('div','',weights);row.className='downloadChoice';
      const label=add('label','',row);label.className='check';
      const input=add('input','',label);input.type='checkbox';input.value=item.id;
      input.checked=restoreDrafts&&chosen.has(item.id);
      label.append(document.createTextNode(item.label+' · '+size(item.bytes)));
      label.title=item.id;
      if(item.present)add('small',t('既存ファイルあり','File already present'),row);
      const link=add('a',t('利用条件','License'),row);link.href=item.license;link.target='_blank';link.rel='noopener';
      selected.push({item,input});
    }
    restoreDrafts=false;
    const actions=add('div','',weights);actions.className='downloadActions';
    const total=add('output','',actions);
    const reviewWeights=button(actions,t('取得内容を確認','Review downloads'),async()=>review([],selected.filter(x=>x.input.checked).map(x=>x.item.id)));
    const confirmBox=add('div','',box);
    confirmBox.className='setupReview';
    const downloads=state.models.filter(item=>item.removable||item.partialBytes!==null);
    if(downloads.length){
      const management=add('details','',weights);
      management.className='downloadManagement';
      add('summary',t('取得ファイルの管理','Manage Downloads'),management);
      for(const item of downloads){
        const row=add('div',item.label,management);
        function offer(kind,text,bytes){
          const control=button(row,text+' · '+size(bytes),async()=>{
            const file=item.directory+(kind==='partial'?'.tela.part':'');
            const message=kind==='partial'
              ?t('途中まで取得したファイルと再開情報を削除しますか？','Delete the partial file and its resume information?')
              :t('保存済みのモデルファイルを削除しますか？','Delete the saved model file?');
            if(!confirm(message+'\n'+file))return;
            control.disabled=true;
            status.textContent=t('削除対象を確認中…','Checking the file…');
            try{
              const result=await api('/api/setup/remove-download',{id:item.id,modelRoot:state.modelRoot,kind});
              await onWeightsInstalled?.(state.modelRoot);
              status.textContent=t('削除しました','Deleted')+' · '+size(result.removedBytes);
              await draw();
            }catch(error){
              const translated={
                'Wait for the current setup operation to finish.':t('取得が完了または中止してから削除してください。','Wait for the current setup operation to finish.'),
                'The file does not match the original download.':t('配布元のファイルと一致しないため削除できません。','The file does not match the original download.'),
                'The download changed. Check the folder again.':t('ファイルが変更されました。フォルダーを再確認してください。','The download changed. Check the folder again.'),
                'The partial download is missing or linked to another file.':t('途中ファイルが見つからないか、リンクされています。','The partial download is missing or linked to another file.'),
                '生成キューが空になってから保存済みファイルを削除してください。':t('生成キューが空になってから保存済みファイルを削除してください。','Wait until the generation queue is empty before deleting the saved file.')
              };
              throw Error(translated[error.message]||error.message);
            }finally{control.disabled=false;}
          });
          control.title=item.directory+(kind==='partial'?'.tela.part':'');
        }
        if(item.removable)offer('complete',t('保存済みを削除…','Delete Saved File…'),item.bytes);
        if(item.partialBytes!==null)offer('partial',t('途中ファイルを削除…','Delete Partial Download…'),item.partialBytes);
      }
    }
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
      const destination=modelIds.some(id=>id.startsWith('loras/'))?weights:box;
      destination.append(confirmBox);
      if(modelIds.length){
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
      const download=modelIds.length;
      const label=!plan.bytes&&activate?t('この版に切替','Use this version'):download?t('ダウンロード','Download'):t('インストールを実行','Install');
      button(confirmBox,label,async()=>{
        const op=await api('/api/setup/apply',{planId:plan.id});
        if(modelIds.length)targetRoot=folder||state.modelRoot;
        await watch(op,activate,modelIds.length?targetRoot:null,ids.includes('dwd'));
      });
      button(confirmBox,t('戻る','Back'),()=>confirmBox.replaceChildren());
      confirmBox.scrollIntoView({block:'nearest'});
    }
    async function watch(op,activate,installedRoot=null,dedicated=false){
      for(const root of [box,weights])for(const el of root.querySelectorAll('button,select,input'))el.disabled=true;
      const cancel=button(feedback,t('中止','Cancel'),()=>api('/api/setup/operations/'+op.id+'/cancel',{}));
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
    }
  }
  draw().catch(e=>{status.textContent=e.message;});
}
