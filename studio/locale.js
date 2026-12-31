import english from './en.js';

let language='ja';
const labels={
  sampler:['ノイズを除く計算方法です。Pika H3 Flexの標準設定ではLCMを選びます。','Select the denoising method. Pika H3 Flex uses LCM in its standard setup.'],
  samplingSchedule:['各ステップで残すノイズの量を決めます。「ステップ数・Shiftから計算」は、入力した値を使ってTelaが計算します。','Determines the noise level at each step. Tela can calculate these levels from the step count and Shift you enter.'],
  language:['自動ではWindowsのロケールを使用します。日本語以外は英語で表示します。','Auto follows the Windows locale. English is used for other locales.'],
  historyOpen:['保存済みの生成結果と使用設定を確認します。','View saved results and the settings used.'],
  settingsOpen:['表示言語、保存先、実行方式を設定します。','Change the language, output folder and execution mode.'],
  newProject:['空のプロジェクトを作成します。','Create an empty project.'],
  open:['保存したプロジェクトを開きます。','Open a saved project.'],
  save:['ショットと素材の割り当てをプロジェクトに保存します。','Save the shots and media assignments to the project.'],
  saveAs:['別名または別の保存先でプロジェクトを保存します。','Save the project under a different name or location.'],
  addMedia:['ファイルを選択するか、ここにドロップします。','Choose files or drop them here.'],
  manageAssets:['素材を棚から外す、再表示する、または取り込みコピーを削除します。','Hide, restore or delete imported media.'],
  mode:['作るものと素材の使い方を選びます。','Choose what to generate and how to use the inputs.'],
  name:['履歴やタイムラインに表示するショット名です。','Name shown in the timeline and history.'],
  presetChoice:['モデルや生成設定の組み合わせを選びます。適用後も編集できます。','Choose a set of model and generation settings. You can edit them after applying the preset.'],
  durationSeconds:['目標の秒数を入力します。↑↓キーで1秒ずつ調整できます。','Enter target seconds. Use Up or Down to adjust by one second.'],
  durationMenu:['目標秒数の候補を開く','Open duration presets'],
  libraryBoundary:['ドラッグして素材棚の幅を変更','Drag to resize the media library'],
  editorBoundary:['ドラッグしてショット編集の幅を変更','Drag to resize the shot editor'],
  timelineBoundary:['ドラッグしてタイムラインの高さを変更','Drag to resize the timeline'],
  sizeDetailsButton:['幅・高さ、素材の比率、動画の保存品質を設定します。','Set output dimensions, the source aspect ratio and video quality.'],
  size:['ピクセル寸法、素材比率への追従、カスタムを切り替えます。','Choose pixel dimensions, match the source ratio or use a custom size.'],
  megapixels:['縦横比を保ったまま総画素数を指定します。1 MPは約100万画素です。','Set the total pixel count while keeping the aspect ratio. One megapixel is about one million pixels.'],
  ratioPreset:['出力の縦横比を選びます。','Choose the output aspect ratio.'],
  aspectSource:['出力と同じ縦横比に使う画像や動画を選びます。','Choose the image or video whose aspect ratio to use.'],
  applyAspect:['選んだ素材の縦横比を出力に反映します。','Match the output to the selected media’s aspect ratio.'],
  width:['保存する幅をピクセルで指定します。','Set the output width in pixels.'],
  height:['保存する高さをピクセルで指定します。','Set the output height in pixels.'],
  prompt:['被写体、動き、カメラ、音を記述します。空欄でも生成できます。','Describe the subject, movement, camera and sound. You can also leave this blank.'],
  model:['このショットの生成モデルを選びます。','Choose the generation model for this shot.'],
  lora:['このショットのモデルに追加するLoRAを選びます。','Choose the LoRA to apply to this shot’s model.'],
  strength:['LoRAの効き具合を指定します。','Set the LoRA weight.'],
  primaryMethod:['LoRAの適用方式を選びます。','Choose how to apply the LoRA.'],
  seed:['同じ条件を再現するための整数です。空欄または−1で生成ごとにランダムになります。','Use an integer for reproducibility. Leave it blank or use −1 to randomize each generation.'],
  budget:['このショットのVRAM予算です。12、12gb、7230mbなどを指定できます。単位を省くとGBになります。','Set the budget for this shot, e.g. 12, 12gb or 7230mb. Numbers without units use GB.'],
  prefBudget:['新規ショットのVRAM予算です。12、12gb、7230mbなどを指定できます。単位を省くとGBになります。','Set the default budget for new shots, e.g. 12, 12gb or 7230mb. Numbers without units use GB.'],
  audio:['声の参考には参照素材の枠に音声を置き、生成音声を選びます。元の音声をそのまま使うには「素材の音声を使う」を選びます。','For a voice reference, place audio in References and choose generated audio. To keep the original sound, choose Use source audio.'],
  nativeAttention:['自動ではTelaがGPUに合わせて精度を選びます。','Auto lets Tela select the precision for your GPU.'],
  backend:['モデルを生成ごとに起動するか、メモリに保持するかを選びます。','Choose whether to start Tela per shot or keep models loaded.'],
  idleMinutes:['生成のない時間が続くとVRAMを解放します。0は無効です。','Release VRAM after this many idle minutes. Set 0 to disable.'],
  all:['プロジェクトの全ショットをキューに追加します。','Queue generation for all shots.'],
  render:['選択したショットを生成キューに追加します。','Queue the selected shot for generation.'],
  duplicate:['選択したショットを複製します。','Duplicate the selected shot.'],
  remove:['選択したショットをタイムラインから削除します。','Remove the selected shot from the timeline.'],
};
const selector='button,summary,input:not([type="hidden"]),select,textarea,a[href],[role="slider"],[role="button"],[role="separator"]';
const attributes=['title','placeholder','aria-label'];
let originals;
// Labels written by older Studio validation runs.
const benchmarkNames=[
  ['Spark自動 · 小サイズ','Spark Auto · Small Size'],
  ['Spark自動 · 適用サイズ','Spark Auto · Eligible Size'],
  ['標準 · 常駐後','Standard · Warm'],
  ['FP4 · 常駐後','FP4 · Warm'],
  ['Dense · 常駐後','Dense · Warm'],
  ['Spark · 常駐後','Spark · Warm'],
  ['Dense FP4 · 常駐後','Dense FP4 · Warm'],
  ['Spark FP4 · 常駐後','Spark FP4 · Warm'],
  ['FL2VA · 常駐後','FL2VA · Warm'],
  ['Ref2VA · 常駐後','Ref2VA · Warm'],
  ['FL2VA · Pika 6ステップ','FL2VA · Pika 6 Steps'],
  ['Ref2VA W4A8 · 441×593 自動補正','Ref2VA W4A8 · 441×593 Automatic Alignment'],
  ['H3-Image · 夜明けの洋菓子店','H3-Image · Pastry Shop at Dawn'],
  ['piFlow X2-Stream · 縦型ダンス · 初回','piFlow X2-Stream · Portrait Dance · First Run'],
  ['piFlow X2-Stream · 縦型ダンス · 2本目','piFlow X2-Stream · Portrait Dance · Second Run'],
  ['常設X2 5秒 · 縦型ダンス · 初回','X2 5 s · Portrait Dance · First Run'],
  ['常設X2 5秒 · 縦型ダンス · 2本目','X2 5 s · Portrait Dance · Second Run'],
  ['常設X2 · 2Dアニメ風 · Dense · 960×1536','X2 · 2D Anime · Dense · 960×1536'],
  ['常設X2 · 2Dアニメ風 · Spark · 960×1536','X2 · 2D Anime · Spark · 960×1536'],
  ['常設X2 · 実写風 · Dense · 960×1536','X2 · Live Action Style · Dense · 960×1536'],
  ['常設X2 · 実写風 · Spark · 960×1536','X2 · Live Action Style · Spark · 960×1536'],
];
const messagePatterns=[
  [/^ファイルが見つかりません。 (.+)$/s,(_,file)=>'File not found. '+file],
  [/^保存先は (.+) です。$/s,(_,path)=>'Output folder: '+path],
  [/^常駐方式で未対応の引数 (.+)$/s,(_,arg)=>'Unsupported argument in resident mode: '+arg],
  [/^tela serve が終了しました \((.+)\)$/s,(_,code)=>'tela serve exited ('+code+')'],
  [/^(.+)の値を確認してください。$/s,(_,label)=>'Check the value for '+text(label)+'.'],
  [/^生成幅と高さは(\d+)の倍数で指定してください。$/,(_,grid)=>'Generation width and height must be multiples of '+grid+'.'],
  [/^「(.+)」を現在の設定で生成してから連結してください。$/s,(_,name)=>'Generate “'+name+'” with the current settings before joining.'],
  [/^「(.+)」に連結できる生成済み動画がありません。$/s,(_,name)=>'“'+name+'” has no generated video to join.'],
];

export function locale(){return language;}
export function text(value){
  if(language==='ja'||typeof value!=='string')return value;
  const trimmed=value.trim();
  if(!Object.hasOwn(english,trimmed))return value;
  return value.replace(trimmed,()=>english[trimmed]);
}

export function message(value){
  const translated=text(value);
  if(language==='ja'||translated!==value||typeof value!=='string')return translated;
  for(const [pattern,format] of messagePatterns)if(pattern.test(value))return value.replace(pattern,format);
  return value;
}

export function runName(item){
  const action=item.videoAction?.kind||item.videoAction;
  const base=runTitle(item);
  return action==='dub'||action==='extend'?text(action==='dub'?'音声再生成':'動画延長')+' · '+base:base;
}
function runTitle({name='',mode,customTitle,copyCount=0}){
  const suffix=name.match(/(?: (?:コピー|Copy))+$/)?.[0]||'';
  const copies=suffix?suffix.trim().split(' '):[];
  const recorded=Number.isSafeInteger(copyCount)&&copyCount>0?Math.min(copies.length,copyCount):0;
  const count=recorded||(!customTitle?copies.length:0);
  let title=count?name.slice(0,-(copies.slice(-count).join(' ').length+1)):name;
  if(!customTitle){
    const shot=title.match(/^(?:ショット|Shot) (\d+)$/);
    const joined=mode==='sequence'&&title.match(/^(?:タイムライン · (\d+) ショット|Timeline · (\d+) Shots?)$/);
    const benchmark=benchmarkNames.find(pair=>pair.includes(title));
    if(shot)title=text('ショット ')+shot[1];
    else if(joined)title=text('タイムライン · ')+shotCount(Number(joined[1]||joined[2]));
    else if(benchmark)title=benchmark[language==='ja'?0:1];
    else if(!recorded)return name;
  }
  return title+text(' コピー').repeat(count);
}

export function shotCount(count){
  return count+(language==='en'&&count!==1?' Shots':text(' ショット'));
}

export function itemCount(count){
  return count+(language==='en'&&count===1?' item':text(' 件'));
}

function helpFor(root){
  const nodes=[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
  for(const node of nodes){
    const explicit=labels[node.id];
    if(explicit){node.title=explicit[language==='ja'?0:1];if(node.id==='durationMenu'||node.matches('[role="separator"]'))node.setAttribute('aria-label',node.title);continue;}
    if(node.title&&!node.dataset.autoTitle)continue;
    const label=node.labels?.[0]||node.closest('label');
    if(label?.title)continue;
    const caption=node.getAttribute('aria-label')||label&&[...label.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('').trim()||(!node.matches('input,select,textarea')&&node.textContent.trim())||node.placeholder;
    if(caption){node.title=caption;node.dataset.autoTitle='1';}
  }
}

export function applyLocale(choice,systemLocale){
  language=choice==='ja'||choice==='en'?choice:/^ja(?:[-_]|$)/i.test(systemLocale??navigator.language)?'ja':'en';
  document.documentElement.lang=language;
  if(!originals){
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const texts=[];
    while(walker.nextNode())texts.push([walker.currentNode,walker.currentNode.data]);
    const attrs=[...document.body.querySelectorAll('[title],[placeholder],[aria-label]')].flatMap(node=>
      attributes.filter(attr=>node.hasAttribute(attr)).map(attr=>[node,attr,node.getAttribute(attr)]));
    originals={texts,attrs};
    new MutationObserver(changes=>{
      for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===Node.ELEMENT_NODE)helpFor(node);
    }).observe(document.body,{subtree:true,childList:true});
  }
  for(const [node,value] of originals.texts)if(node.isConnected)node.data=text(value);
  for(const [node,attr,value] of originals.attrs)if(node.isConnected)node.setAttribute(attr,text(value));
  helpFor(document.body);
}
