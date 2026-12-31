const normalize=file=>file.replaceAll('\\','/').replace(/\/+$/,'');
export function relocateModelPath(file,retired=[],destination){
  if(typeof file!=='string'||!file||!destination||!retired.length)return file;
  const value=normalize(file), windows=/^[a-z]:\//i.test(value);
  const compare=windows?value.toLowerCase():value;
  for(const previous of retired){
    if(typeof previous!=='string'||!previous)continue;
    const old=normalize(previous);
    const root=windows?old.toLowerCase():old;
    if(compare===root)return destination;
    if(compare.startsWith(root+'/')){
      const separator=destination.includes('\\')?'\\':'/';
      return destination.replace(/[\\/]+$/,'')+separator+value.slice(old.length+1).replaceAll('/',separator);
    }
  }
  return file;
}

export function relocateModelLibrary(shot,retired,destination){
  if(!retired?.length)return shot;
  const move=file=>relocateModelPath(file,retired,destination);
  const files=record=>Object.fromEntries(Object.entries(record).map(([key,file])=>[key,move(file)]));
  const next={...shot};
  if(next.model)next.model=move(next.model);
  if(next.lora)next.lora=move(next.lora);
  if(next.codecLora)next.codecLora=move(next.codecLora);
  if(next.controlNet?.file)next.controlNet={...next.controlNet,file:move(next.controlNet.file)};
  if(Array.isArray(next.extraLoras))next.extraLoras=next.extraLoras.map(lora=>({...lora,file:move(lora.file)}));
  if(next.engineConfig)next.engineConfig=files(next.engineConfig);
  if(next.engineConfig?.components)next.engineConfig.components=files(next.engineConfig.components);
  if(next.presetSettings?.weights)next.presetSettings={...next.presetSettings,weights:files(next.presetSettings.weights)};
  if(next.modeChoices)next.modeChoices=Object.fromEntries(Object.entries(next.modeChoices).map(([mode,choice])=>[mode,relocateModelLibrary(choice,retired,destination)]));
  return next;
}
