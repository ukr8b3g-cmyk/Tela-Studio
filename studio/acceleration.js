import {usesSteppe} from './resolution.js';

export const accelerationDefaults=Object.freeze({
  sparkWarmup:0.2,sparkTopk:0.2,sparkMinRows:12288,sparkReblockReuse:true,
  spectral:'off',spectralDelta:0.01,spectralMinScale:0.65,spectralSchedule:'auto',spectralStages:''
});

// Match Tela's zero-based scale@step or latentHeightxWidth@step syntax.
// Let Tela round scales to the actual latent grid and verify mixed sizes.
function fixedStages(value,shot){
  const error='倍率@ステップを0番から指定してください。例：0.65@0,1@2';
  if(typeof value!=='string'||!value.trim())throw Error(error);
  const stages=value.replace(/[×X]/g,'x').split(',').map(part=>{
    const m=/^\s*(\+?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\d+\s*x\s*\d+)\s*@\s*(\d+)\s*$/.exec(part);
    if(!m)throw Error(error);
    const size=m[1].replace(/\s/g,''),step=Number(m[2]);
    if(step>=shot.steps)throw Error('解像度の切替位置は0からステップ数未満で指定してください。');
    if(size.includes('x')){
      const [h,w]=size.split('x').map(Number);
      if(!h||!w||h%2||w%2||h>shot.height/16||w>shot.width/16)
        throw Error('潜在解像度は内部生成サイズの1/16以下の正の偶数で、高さ×幅の順に指定してください。');
      return {size,step,h,w};
    }
    const scale=Number(size);
    if(!(scale>0&&scale<=1))throw Error('解像度の倍率は0より大きく1以下で指定してください。');
    return {size,step,h:scale,w:scale};
  }).sort((a,b)=>a.step-b.step);
  if(stages[0].step!==0)throw Error(error);
  for(let i=1;i<stages.length;i++){
    const a=stages[i-1],b=stages[i];
    if(a.step===b.step)throw Error('解像度の切替位置が重複しています。');
    if(a.size.includes('x')===b.size.includes('x')&&(b.h<a.h||b.w<a.w))
      throw Error('解像度はステップが進むにつれて同じか大きくなるように指定してください。');
  }
  return stages.map(s=>s.size+'@'+s.step).join(',');
}

const supportedSamplers=new Set(['lcm','euler','piflow','res_multistep','dpmpp_2m']);
export function accelerationArgs(shot,sampler,windowed=false){
  const p={...accelerationDefaults,...shot.performance};
  const steppe=usesSteppe(shot);
  const args=['--spark',shot.spark===false?'off':'on'];
  if(shot.spark!==false){
    if(!Number.isFinite(p.sparkWarmup)||p.sparkWarmup<0||p.sparkWarmup>1)throw Error('Warmupは0〜1で指定してください。');
    if(!Number.isFinite(p.sparkTopk)||p.sparkTopk<=0||p.sparkTopk>=1)throw Error('Top-Kは0より大きく1未満で指定してください。');
    if(!Number.isSafeInteger(p.sparkMinRows)||p.sparkMinRows<0)throw Error('最小トークン数は0以上の整数で指定してください。');
    if(!steppe&&typeof p.sparkReblockReuse!=='boolean')throw Error('高速化設定を確認してください。');
    args.push('--spark-warmup',String(p.sparkWarmup),'--spark-topk',String(p.sparkTopk),'--spark-min-rows',String(p.sparkMinRows));
    // The separate Steppe engine is v0.5.18 and has no reblock or spectral switch.
    if(!steppe)args.push('--spark-reblock-reuse',p.sparkReblockReuse?'on':'off');
  }
  if(p.spectral==='off')return steppe?args:[...args,'--spectral','off'];
  if(!['on','speed'].includes(p.spectral))throw Error('Spectral Tracingのモードを確認してください。');
  if(steppe)throw Error('Steppe用Tela v0.5.18ではSpectral Tracingを使えません。どちらかをオフにしてください。');
  if(windowed)throw Error('複数区間の生成ではSpectral Tracingをオフにするか、区間の継ぎ目補正を外してください。');
  if(shot.edit)throw Error('部分再生成とFaceFixではSpectral Tracingをオフにしてください。');
  if(!supportedSamplers.has(sampler))throw Error('Spectral TracingにはLCM、Euler、pi-Flow、RES Multistep、DPM++ 2Mのいずれかを選んでください。');
  let spec=p.spectral;
  if(p.spectralSchedule==='custom')spec+=':'+fixedStages(p.spectralStages,shot);
  else{
    if(p.spectralSchedule!=='auto')throw Error('解像度スケジュールを確認してください。');
    if(!Number.isFinite(p.spectralDelta)||p.spectralDelta<=0||p.spectralDelta>0.25)
      throw Error('Deltaは0より大きく0.25以下で指定してください。');
    if(!Number.isFinite(p.spectralMinScale)||p.spectralMinScale<0||p.spectralMinScale>1)
      throw Error('最小倍率は0〜1で指定してください。0は自動です。');
    spec+=':'+p.spectralDelta+':'+p.spectralMinScale;
  }
  return [...args,'--spectral',spec];
}
