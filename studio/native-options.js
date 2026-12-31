// Settings understood by official Tela. Keep media IDs out of reusable presets.
export const memoryFields=['encodeCache','preloadCodecs','residency','refinerResidency','spillDir'];
export const viggleRecipes={
  viggleSwap:{
    label:'Viggle Remake · 人物置換',
    help:'専用のSwapモデルで、元動画の動きに参照画像の人物を合わせます。元動画と参照画像を「参照素材」に追加してください。',
    checkpoint:'viggle_remake_swap_pruned_int8_convrot.safetensors',
    alternate:'viggle-remake-swap-int4.safetensors',
    knots:'1,0.990476,0.965243,0.923077,0.8,0.631579,0'
  },
  viggleEdit:{
    label:'Viggle Remake · 動画編集',
    help:'専用のEditモデルと参照画像で元動画を編集します。中間キーフレームも使えます。',
    checkpoint:'viggle_remake_edit_pruned_int8_convrot.safetensors',
    alternate:'viggle-remake-edit-int4.safetensors',
    knots:'1,0.983607,0.96,0.923077,0.857143,0.705882,0'
  }
};

export function applyViggleRecipe(shot,preset){
  // These are the v0.6.3 preset and Edit recipe. Never replace the shot's
  // duration, resolution, media or prompt with the example's values.
  Object.assign(shot,{
    model:preset.model,manualWeights:true,remake:true,
    sampler:'euler',steps:6,cfg:1,schedule:'custom',customSigmas:preset.knots,
    videoShift:12,audioShift:3,keyframeUntil:.9,spark:true,
    performance:{...shot.performance,spectral:'off'},
    lora:'',method:'branch',strength:1,extraLoras:[],
    refTokens:'full',mask:'',codecLora:'',audio:'forced',sound:'',audioPreset:'standard',speechClarity:false
  });
  delete shot.audioRange;
  delete shot.promptOnly;
  delete shot.presetSettings;
}

export function leaveRemake(shot){
  if(!shot.remake)return;
  delete shot.remake;
  if(shot.audio==='forced'){shot.audio='generate';delete shot.audioRange;}
  if(shot.keyframeUntil===.9)delete shot.keyframeUntil;
}

export function guideFrames(seconds){
  const available=Math.floor(seconds*24+1e-5);
  if(!Number.isSafeInteger(available)||available<5)throw Error('元動画の長さを確認してください。');
  return 5+17*Math.floor((available-5)/17);
}

export function validateRemake(shot,refs){
  if(!shot.remake)return;
  if(shot.mode==='still'||shot.edit?.facefix||shot.videoAction)throw Error('Viggleには元動画と参照画像を使う動画ショットを選んでください。');
  if(shot.mode!=='ref'||refs.filter(a=>a.kind==='video').length!==1)
    throw Error('Viggleの元動画を「参照素材」に1本だけ追加してください。');
  if(!refs.some(a=>a.kind==='image')&&!shot.refmods?.some(r=>r.file)&&!shot.keyframes?.length)
    throw Error('Viggleには参照画像または画像を含むRefModが必要です。');
  if(refs.some(a=>a.kind!=='audio'&&shot.promptOnly?.[a.id]))
    throw Error('Viggleでは参照画像・動画の「プロンプトのみ」をオフにしてください。');
}

export function validateControl(shot,windowed=false){
  const c=shot.controlNet;
  if(!c?.enabled)return;
  if(!c.file)throw Error('ControlNetモデルを選択してください。');
  if(!c.media)throw Error('ControlNetの制御画像または制御動画を選択してください。');
  if(!Number.isFinite(c.strength)||c.strength<0)throw Error('ControlNetの強度は0以上で指定してください。');
  if(![c.start,c.end].every(Number.isFinite)||c.start<0||c.start>c.end||c.end>1)
    throw Error('ControlNetは0以上1以下で、開始を終了以下にしてください。');
  const perf=shot.performance||{};
  if(windowed)throw Error('ControlNetは単一区間に対応します。複数区間の継ぎ目補正をオフにしてください。');
  if([perf.refCache,perf.stepCache].some(v=>v&&String(v).trim()!=='off'))
    throw Error('ControlNetを使うときは参照KVとStep Cacheをオフにしてください。');
  if(shot.mode==='ref'&&['codec','pcrg'].includes(shot.refTokens)||
      shot.lora&&shot.method==='ref'||shot.extraLoras?.some(l=>l.file&&l.method==='ref'))
    throw Error('ControlNetには参照トークン「すべて」を選び、参照専用LoRAを外してください。');
  if(shot.edit||shot.videoAction?.kind==='dub')throw Error('部分再生成・FaceFix・音声再生成ではControlNetをオフにしてください。');
}

// Only link to the immediately preceding video in this batch. Never look
// for a prior take by shot name or use an ID from a client as a dependency.
export function validateChain(shots,links){
  if(!Array.isArray(shots)||shots.length<2||shots.some(s=>!['fl','ref'].includes(s?.mode)||s.videoAction))
    throw Error('連続生成には動画ショットを2つ以上選んでください。');
  if(!Array.isArray(links)||links.length!==shots.length||links[0]!==false||links.some(v=>typeof v!=='boolean'))
    throw Error('引き継ぐショットを確認してください。');
  if(shots.some((s,i)=>links[i]&&s.keyframes?.some(pin=>pin.frame===0)))
    throw Error('先頭にキーフレームがあります。開始画像を維持するか、先頭のキーフレームを移動してください。');
}

export function linkedShot(shot,id){
  return {...shot,first:id,...(shot.mode==='ref'?{firstForRef:true}:{})};
}
