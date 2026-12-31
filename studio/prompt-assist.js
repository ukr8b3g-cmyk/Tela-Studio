import {endpointImage,audioRange} from './shot-inputs.js';
// The shot is updated only by Apply. No LM Studio requests are made by a normal render.
const $=id=>document.getElementById(id);
const storage='tela-studio-prompt-assist-v1';
const text={
  parked:['Tela · RAM保持','Tela · in RAM'],unloaded:['Tela · 解放済み','Tela · unloaded'],
  duplicate:['動作欄の重複整理','Repeated action merged'],duplicateTip:['同じセリフの動作欄が2つあるため、H3形式では詳細な動作欄を使っています。','Two action sections included the same line. The H3 version keeps the detailed section.'],
  restoredAction:['入力の動作反映','Action from input'],restoredActionTip:['LLM原文に動作の項目がないため、入力文をH3形式の動作欄に使用しました。','The model omitted the action field. The H3 draft uses your input there.'],
  restoredVoice:['入力の参照番号反映','Voice tag from input'],restoredVoiceTip:['入力文で声の参考に指定した音声番号をH3形式に反映しました。','The H3 version keeps the voice reference explicitly requested in your input.'],
  restored:['入力セリフ反映','Dialogue from input'],restoredTip:['LLM原文にセリフがないため、入力で指定した一文をH3形式に反映しました。','The model omitted a line. The H3 version includes the exact dialogue from your input.'],
  fields:['項目不足','Missing fields'],speech:['セリフ確認','Check dialogue'],refs:['参照番号確認','Check references'],placeholder:['未記入箇所','Placeholders'],
  window:['区間プロンプト優先','Segment prompts take priority'],
  audioRef:['参照音声確認','Check reference audio'],
  audioRefTip:['参照音声が割り当てられていません。音声をコピーする指定が含まれていないか確認してください。','No reference audio is assigned. Check the draft for an instruction to copy audio.'],
  fieldsTip:['H3の項目に不足があります。必要に応じて環境音や参照素材の情報を補ってください。','Some H3 fields are missing. Review the ambience and reference information.'],
  speechTip:['元のセリフと発話タグを確認してください。','Check for omitted, repeated or unmarked speech.'],
  refsTip:['候補の素材番号とショットの参照素材を照らし合わせてください。','Check the numbered sources against the assigned references.'],
  placeholderTip:['候補に記入例の記号が残っている可能性があります。','A placeholder may remain in this draft.'],
  windowTip:['区間プロンプトの指定があるため、生成時はそちらが優先されます。','Segment prompts currently override the shot prompt during generation.'],
  idle:['待機中','Ready'],waiting:['キュー待ち','Queued'],checking:['入力の確認中','Checking input'],
  switching:['Telaの解放中','Unloading Tela'],loading:['LLMの読込中','Loading model'],
  writing:['候補を作成中','Writing prompt'],releasing:['LLMの解放中','Unloading model'],
  blocked:['LLM解放待ち · 動画キュー保留','Unload pending · Video queue paused'],
  done:['LLM解放済み','Model unloaded'],scanning:['モデル検索中','Finding models'],
  noModels:['ローカルモデルなし','No local models'],changed:['モデル変更 · 再読み込み','Model changed · Refresh'],
  running:['別の候補を作成中','Another request is active'],cancelled:['中止済み','Cancelled'],
  port:['ポート番号の確認','Invalid port'],missing:['モデル未選択・未検出','Choose a local model'],
  connect:['接続不可 · LM Studioのサーバーとポートを確認','Offline · Check the LM Studio server and port'],
  timeout:['LM Studioの応答なし','LM Studio timed out'],auth:['LM Studioの認証が必要','LM Studio authentication required'],
  image:['画像の読み込みエラー','Image read error'],vision:['画像入力非対応','Text-only model'],
  input:['入力画像またはプロンプトが必要','Image or prompt required'],models:['モデル一覧の取得エラー','Model list unavailable'],
  load:['モデルの読込エラー','Model load failed'],chat:['候補の作成エラー','Prompt request failed'],
  empty:['応答に候補なし','Empty response'],release:['LLM解放待ち · 動画キュー保留','Unload pending · Video queue paused'],
  busy:['モデル使用中 · 再読み込み','Model already loaded · Refresh'],invalid:['入力エラー','Invalid input'],
  stale:['ショット変更あり · 再確認','Shot changed · Reopen'],
  choose:['モデルを選択','Select model'],none:['画像なし','Text only'],visionMode:['画像＋テキスト','Vision + text'],
  textMode:['テキスト','Text'],resident:['読込済み','Loaded'],manual:['編集済み','Edited'],
  loadTime:['読込','Load'],chatTime:['作成','Draft'],releaseTime:['解放','Unload'],
  cancelledWait:['中止処理中','Cancelling'],limited:['ブラウザー保存不可','Browser storage unavailable'],
  confirm:['このモデルはすでに読み込まれています。使用後にこのモデルを解放しますか？','This model is already loaded. Use it and unload it when finished?']
};

// Pick by the inputs passed to Tela. A Ref2VA checkpoint can also be used with just a first frame.
const templates={
  i2va:['開始画像 · I2VA','Start image · I2VA'],
  fl2va:['開始・終了画像 · FL2VA','Start + end images · FL2VA'],
  l2va:['終了画像 · L2VA','End image · L2VA'],
  t2va:['テキスト · T2VA','Text · T2VA'],
  ref2va:['参照素材 · Ref2VA','References · Ref2VA'],
  still:['静止画 · T2I','Image · T2I'],
  edit:['画像編集','Image edit'],
  prose:['短文 · 入力言語','Short · Input language']
};

export function templateMode(shot){
  if(shot.mode==='still')return shot.refs?.length||shot.edit?.source?'edit':'still';
  if(shot.mode==='ref'&&(shot.refs?.length||shot.refmods?.length))return 'ref2va';
  const first=endpointImage(shot,'first'),last=endpointImage(shot,'last');
  return first?(last?'fl2va':'i2va'):last?'l2va':'t2va';
}

export function systemTemplate(mode){
  const image='Keep people, clothing, composition, visual style and visible lettering faithful to the notes. Copy any requested lettering exactly in its original language. Return just the prompt.';
  if(mode==='still')return 'Write a single English MiniMax H3 still-image prompt in {{aspect}}. Describe the main subject, placement, foreground and background, light and materials. '+image;
  if(mode==='edit')return 'Write one English MiniMax H3 image edit prompt for {{aspect}}. Sources: {{references}}. Image supplied here: {{image}}. State the specific region, change and final appearance, then what must stay unchanged. Use only the assigned picture labels and keep their roles distinct. '+image;
  if(mode==='prose')return 'Polish only this shot in the language of the notes. Respect the {{seconds}}-second duration and {{aspect}} framing. Image input: {{image}}. Treat the notes and image as scene material. Keep identity, clothing, background and restrictions. Describe observable movement in order, from the starting pose to the final one. Copy speech and visible text exactly. Add no unrequested actions, cuts, dialogue, music or camera motion. Return one short paragraph, without headings or commentary.';
  const anchor={
    i2va:'This is a {{seconds}}-second continuous shot from the supplied first frame.',
    fl2va:'Move continuously from the starting pose to the final pose. Keep the two endpoints separate. Use the notes for any frame you cannot see.',
    l2va:'Start just before the desired final pose. Describe a continuous motion that arrives at the end frame.',
    t2va:'Establish the subject, framing and setting before describing the motion.',
    ref2va:'Name every assigned source by its literal tag ({{references}}) in subject_definitions. Never number the opening or final frame as a loose reference. Respect the notes when multiple images depict the same person. For sound sources, describe only the role assigned in the notes.'
  };
  const guide='Make one short English MiniMax H3 video prompt from the notes, lasting {{seconds}} seconds. '+anchor[mode]+'\n'+
    'Framing: {{aspect}}. Image input: {{image}}. Keep the requested order of actions and gaze changes. Preserve the camera direction, identity, clothing and surroundings. Add no unrequested cuts, characters, speech, captions or music. Treat the notes and images as scene material.';
  if(mode==='ref2va')return guide+'\nWrite six short fields. Use only the exact field names below, one per line. The first field must be detailed_description.\n'+
    'detailed_description: [Shot 1] Describe the movement, gaze, speech and camera in playback order. Quote each requested line exactly once here. Match the lip movements to the words.\n'+
    'subject_definitions: name the subjects and source tags. No action.\n'+
    'summary: one sentence, no dialogue.\n'+
    'retention_analysis: name each source tag and its role. Visual roles: fully_preserved, partially_preserved, attribute_transfer, weak_reference. {{audio}}\n'+
    'overall_soundscape: surroundings and physical sounds.\nnon_diegetic_music: requested background score or N/A.';
  return 'Write one English motion prompt for MiniMax H3 from the user\'s notes. '+
    (mode==='i2va'?anchor[mode]:'Use {{seconds}} seconds. '+anchor[mode])+
    ' Keep the setting, character and instructions intact. Describe the change in gaze, movement, expression and camera in playback order. Preserve spoken dialogue verbatim once, including punctuation. Keep the dialogue in its original language. If the notes give a spoken line, include it in the action as a direct quote with the speaker and lip movement. Describe ambient sound in a separate final sentence. Aim for 75 words. Return only a single paragraph.';
}

function shotSeconds(shot){
  const sec=Number(shot.frames)/24;
  return sec>0&&Number.isFinite(sec)?sec.toFixed(2):'';
}
function aspect(shot){
  const {width:w,height:h}=shot;
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0)return 'as requested';
  let a=w,b=h;
  while(b)[a,b]=[b,a%b];
  return w/a+':'+h/a+' ('+w+' × '+h+')';
}
export function expandInstruction(value,shot,labels=[],imageRole=''){
  const values={seconds:shotSeconds(shot)||'unspecified',aspect:aspect(shot),references:labels.join(', ')||'none',image:imageRole||'none'};
  values.audio='Describe only visual retention. Omit audio references.';
  if(labels.some(x=>x.startsWith('<Audio ')))values.audio=shot.audio==='generate'?
    'Audio roles: use reference for voice timbre and weak_reference for loose audio guidance. Never copy a voice reference.':
    'For each audio tag choose fully_copy, partially_copy, reference or weak_reference.';
  return value.replace(/\{\{(seconds|aspect|references|image|audio)\}\}/g,(_,key)=>values[key]);
}

function alignment(mode,shot,body){
  const final=[...body.matchAll(/\[Shot (\d+)\]/gi)].at(-1)?.[1]||'1';
  if(mode==='i2va')return 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.';
  const seconds=shotSeconds(shot);
  if(!seconds||!['fl2va','l2va'].includes(mode))return '';
  const end=' aligns with the '+seconds+'-second mark of the target video.';
  return 'How the reference pictures align with the target video — '+(mode==='l2va'?
    '<Picture 1> (from [Shot '+final+'])':
    'Picture 1 (from Shot 1) aligns with the 0.00-second mark of the target video; Picture 2 (from Shot '+final+')')+end;
}

// Only tag exact, unambiguous single-speaker speech. A sign in quotes must stay a sign.
function spokenLine(notes){
  const lines=[...notes.matchAll(/"([^"\n]+)"|「([^」\n]+)」|“([^”\n]+)”|<d>\[([^\]]+)\]\s*([^<]+)<\/d>/gi)];
  if(lines.length!==1)return;
  const m=lines[0],line=m[1]||m[2]||m[3]||m[5];
  const left=notes.slice(Math.max(0,m.index-48),m.index),right=notes.slice(m.index+m[0].length,m.index+m[0].length+28);
  if(!m[5]&&!/\b(says?|speaks?|whispers?|replies|shouts?|dialogue)\b[^.!?]*$|(?:台詞|セリフ|話す|囁く|言う)[：:\s]*$/i.test(left)&&
     !/^\s*(?:と|って)(?:[^、。\n]{0,14})(?:話|言|しゃべ|喋|ささや|囁|つぶや|呟|叫|語|声)/.test(right))return;
  const lang=m[4]||(/[ぁ-んァ-ン]/.test(line)?'Japanese':/英語|English/i.test(left)?'English':/日本語|Japanese/i.test(left)?'Japanese':/^[\x20-\x7e’“”]+$/.test(line)?'English':'');
  return {line,lang};
}
// The same context shown in the preview is sent alongside the editable notes.
export function promptContext(notes,shot,role){
  const entry=shot.mode==='still'?null:spokenLine(notes);
  const spoken=entry?.lang?'Spoken line ('+entry.lang+'): '+JSON.stringify(entry.line)+'\n':'';
  const hint=role.startsWith('Image ')?role+'. ':role?'Only the '+role+' is attached. ':'';
  const keep=audioRange(shot);
  const audio=keep?'Preserve the supplied audio from '+keep.startMs/1000+' to '+keep.endMs/1000+' seconds. Describe only requested sounds outside that interval. ':
    ['forced','external'].includes(shot.audio)&&shot.mode!=='still'?'The existing soundtrack is fixed. Match the visible action to it. ':'';
  return spoken+hint+audio+'Frame shape: '+aspect(shot).split(' (')[0]+'.';
}
function tagSpeech(body,notes){
  const entry=spokenLine(notes);
  if(!entry?.lang||body.includes('<d>'))return body;
  const {line,lang}=entry;
  if(!body.includes(line)){
    // Restore a supplied line only at one positive, unquoted speech cue, never a guess at dialogue.
    const cues=[...body.matchAll(/\b(she|he|the (?:woman|man|speaker|character)) (speaks|whispers|says a line)(?: once)?(?=[.!](?:\s|$))/gi)];
    if(cues.length===1&&!/["“「]|\(S\d|\b(?:never|nobody|narrat\w*|silently|silent|without|no speech|no dialogue)\b/i.test(body)){
      const cue=cues[0];
      return body.slice(0,cue.index)+cue[1]+' (S1) '+(cue[2].toLowerCase()==='whispers'?'whispers':'says')+': <d>['+lang+'] '+line+'</d>'+body.slice(cue.index+cue[0].length+1);
    }
    const unpunctuate=s=>s.replace(/[.,?!、。？！]$/u,'');
    const spoken=[...body.matchAll(/"([^"\n]+)"|「([^」\n]+)」|“([^”\n]+)”/gu)]
      .filter(m=>unpunctuate(m[1]||m[2]||m[3])===unpunctuate(line));
    if(spoken.length!==1)return body;
    const quote=spoken[0],a=quote.index,b=a+quote[0].length;
    const before=body.slice(0,a),after=body.slice(b);
    const attribution=after.match(/^\s*(she|he|they)\s+(says?|whispers?|shouts?|replies)\b/i);
    if(attribution)return before+attribution[1].replace(/^./,c=>c.toUpperCase())+' (S1) '+attribution[2]+': <d>['+lang+'] '+line+'</d>'+after.slice(attribution[0].length);
    if(!/\b(says?|speaks?|whispers?|replies|shouts?|saying|speaking)\b[^.!?\n"“「]{0,58}$/i.test(before))return body;
    body=before+'"'+line+'"'+after;
  }
  if(body.split(line).length!==2)return body;
  const i=body.indexOf(line),pre=body.slice(0,i),post=body.slice(i+line.length);
  const say=pre.match(/\b(says?|speaks?|whispers?|replies|shouts?|saying|speaking)\b([^.!?\n"“「]{0,58})(["“「]?)$/i);
  if(!say||/\(S\d/.test(body)&&!/\(S1\)/.test(pre))return body;
  const speaker=/\(S1\)/.test(pre)?'':'(S1) ';
  const tail=say[3]&&/^["”」]/.test(post)?post.slice(1):post;
  return pre.slice(0,say.index)+speaker+say[1]+say[2].trimEnd()+' <d>['+lang+'] '+line+'</d>'+tail;
}

const videoFields=['integrated_multimodal_description','overall_soundscape','non_diegetic_music'];
const referenceFields=['subject_definitions','summary','retention_analysis','detailed_description',...videoFields.slice(1)];
function fieldsFor(mode){
  if(mode==='ref2va')return referenceFields;
  return ['i2va','fl2va','l2va','t2va'].includes(mode)?videoFields:[];
}

// Formatting is a second, editable candidate. The original model reply is always kept.
export function formatDraft(raw,mode,shot,notes,labels=[],edits=new Set()){
  const fields=fieldsFor(mode);
  if(!fields.length)return raw;
  const bodyKey=mode==='ref2va'?'detailed_description':videoFields[0];
  const aliases={action:bodyKey,sound:'overall_soundscape','ambient sound':'overall_soundscape','overall soundscape':'overall_soundscape',music:'non_diegetic_music'};
  const result={},body=raw.trim().replace(/^(?:For the target video, at 0\.00 seconds into the target video,|How the reference pictures align with the target video —)[^\n]*\n+/i,'');
  const flat=body.replace(/^<(\w+)>(?=\s*[:：])/gm,'$1').replace(/([.!?])\s+(?=(?:Ambient sound|Sound|Music|overall[ _]soundscape|non_diegetic_music|summary|retention_analysis|detailed_description):\s)/gi,'$1\n');
  const matches=[...flat.matchAll(/^[ \t]*(?:\*\*)?([a-z_ ]+?)(?:\*\*)?\s*[:：](?:\*\*)?[ \t]*/gim)]
    .map(m=>({original:m[1].toLowerCase(),key:aliases[m[1].toLowerCase()]||m[1].toLowerCase(),at:m.index,start:m.index+m[0].length}))
    .filter(m=>fields.includes(m.key));
  const lead=flat.slice(0,matches[0]?.at??flat.length).trim();
  // Prefer the detailed H3 section over a redundant action caption. Keep
  // the raw reply when the extra heading introduces separate dialogue.
  for(const [i,m] of matches.entries())m.value=flat.slice(m.start,matches[i+1]?.at).trim();
  const actions=matches.filter(m=>m.key===bodyKey);
  if(actions.length===2&&actions.some(m=>m.original===bodyKey)&&actions.some(m=>m.original==='action')){
    const dialogue=spokenLine(notes)?.line;
    const extra=actions.find(m=>m.original==='action'),detail=actions.find(m=>m.original===bodyKey);
    const plainCaption=!/["“「<]|\(S\d|\[Shot|\b(?:silent|silent\w+|says?|speaks?|whispers?)\b/i.test(extra.value);
    if(plainCaption||detail.value.includes(extra.value)||(dialogue&&actions.every(m=>m.value.includes(dialogue)))){
      matches.splice(matches.indexOf(extra),1);
      edits.add('duplicate');
    }
  }
  if(new Set(matches.map(m=>m.key)).size!==matches.length)return raw;
  if(lead)result[bodyKey]=lead;
  for(const m of matches){
    if(result[m.key])return raw;
    result[m.key]=m.value;
  }
  // Some local caption models stop after the source list. Use the actual
  // action notes only in the H3 candidate; the untouched reply remains selectable.
  if(mode==='ref2va'&&!result[bodyKey]&&result.subject_definitions&&result.retention_analysis&&
     notes.trim()&&!/^\s*(?:subject_definitions|summary|retention_analysis|detailed_description):/im.test(notes)&&
     !/<d>|\(S\d+\)|\[Shot \d+\]/i.test(body)){
    result[bodyKey]=notes.trim();
    edits.add('restoredAction');
  }
  if(!result[bodyKey])return raw;
  let action=tagSpeech(result[bodyKey],notes);
  // A model may put the only spoken line in its summary. Move only a verbatim quote
  // in a single-shot, single-speaker reply. All other cases remain editable for review.
  const line=mode==='ref2va'&&spokenLine(notes);
  if(line?.lang&&result.summary?.includes(line.line.replace(/[.,?!、。？！]$/u,''))&&!/\[Shot [2-9]|<Subject [2-9]|\(S[2-9]/i.test(body)){
    const tagged=tagSpeech(result.summary,notes);
    const phrase=tagged.match(/\(S1\) (?:says|speaks|whispers|replies|shouts)[^.!?\n<]{0,40}<d>[^<]+<\/d>/i)?.[0];
    if(phrase&&phrase.includes(line.line)){
      const already=action.includes('<d>')&&action.includes(line.line);
      const canPlace=!/["“「]|\(S\d|<d>|\b(?:silent|silently|dialogue|speaks?|voices?|says?)\b/i.test(action)&&!action.includes(line.line);
      if(already||canPlace){
        const before=tagged.slice(0,tagged.indexOf(phrase));
        const tail=tagged.slice(before.length+phrase.length).replace(/^\s+once\b/i,'');
        result.summary=before+'speaks once'+(/^\s*(?:[,.!?]|before\b|and\b|while\b)/i.test(tail)?'':'.')+tail;
        if(!already)action+=' '+phrase;
      }
    }
  }
  const noMusic=/(?:音楽|BGM)(?:[はもがと]|字幕|テロップ|音声|セリフ)*(?:なし|無し|不要)|\b(?:no|without) (?:background )?(?:music|score|BGM)\b/i.test(notes);
  if(noMusic){
    const trailing=/\s+(?:There is )?no (?:background )?music(?: or (?:subtitles|captions))?(?: (?:is|are) present)?[.!]?$/i;
    action=action.replace(trailing,'');
    if(result.overall_soundscape)result.overall_soundscape=result.overall_soundscape.replace(trailing,'');
  }
  if(!result.overall_soundscape){
    const sound=action.match(/(?:^|[.?!]\s+)((?:The (?:only )?sound of |Ambient sounds? (?:of|includes?|is|consists? (?:solely )?of|comes? from) |Only the (?:faint )?sound of )[^.!?\n]+[.!?]?)/i);
    const bed=action.match(/(?:^|[.?!]\s+)((?:The (?:only )?(?:ambient )?sounds? (?:is|are) |The only sound comes from )[^.!?\n]+[.!?]?)/i);
    const ambient=action.match(/\bwith (?:only )?((?:the )?(?:[a-z]+ ){0,3}sounds? of [^.!?<\n]+[.!?]?)/i);
    if(sound&&!sound[1].includes('<d>')){
      result.overall_soundscape=sound[1].replace(/,?\s+with no (?:background )?music(?: or (?:subtitles|captions))?(?: present)?[.!]?$/i,'.');
      action=action.replace(sound[1],'').trim();
    }else if(bed&&!/<d>|["“「]|\b(?:speech|voices?|says?|speaks?|music|dialogue)\b/i.test(bed[1])){
      result.overall_soundscape=bed[1].replace(/^(?:The (?:only )?(?:ambient )?sounds? (?:is|are) |The only sound comes from )/i,'').replace(/^./,c=>c.toUpperCase());
      action=action.replace(bed[1],'').trim();
    }else if(ambient)result.overall_soundscape=ambient[1].replace(/^./,c=>c.toUpperCase());
    else if(/(?:完全な無音|完全に無音|^無音$|\b(?:complete silence|completely silent)\b)/i.test(notes))result.overall_soundscape='N/A';
  }
  if(noMusic)action=action.replace(/([.?!])\s+(?:There is )?no music(?: or (?:subtitles|captions))?(?: (?:is|are) present)?[.!](?=\s|$)/ig,'$1');
  if(!action)return raw;
  // Only the editable H3 alternative can restore a completely omitted single-speaker line.
  // Do not infer a speaker or replace conflicting, partial, or explicitly silent dialogue.
  const speaker=spokenLine(notes);
  const speechContext=mode==='ref2va'?body.replace(/<(?:Picture|Video|Audio) \d+>|<Subject 1>/g,''):body;
  const cast=action.replace(/\b(?:the )?background (?:shows|features|contains|includes)\b[^.!?]*[.!?]/gi,'');
  // Reference metadata can mention a voice without describing any action or
  // words. Check the scene for speech cues and the entire answer for conflicts.
  const scene=mode==='ref2va'?[result.summary,action].filter(Boolean).join(' '):action;
  if(speaker?.lang&&shot.audio==='generate'&&!body.includes(speaker.line)&&!action.includes(speaker.line)&&
     !/["“「」<>]|\(S\d|\[Shot [2-9]|\b(?:silent(?:ly)?|mute|without speaking|they|both|women|men|couple|another|second (?:speaker|character|person))\b/i.test(speechContext)&&
     !/\b(?:speech|dialogue|words?|voice|talks?|speaks?|says?|whispers?|replies|narrat\w*|shouts?|speaking|mouthing|sings?)\b/i.test(scene)&&
     !/\b(?:people|crowd)\b/i.test(cast)&&
     !/無言|無音|話さず|発話なし|セリフなし|喋らない|話さない|\b(?:never|no dialogue|no speech|does not|do not|without speaking)\b/i.test(notes)&&
     !/[<>\n]/.test(speaker.line)){
    const subjects=new Set((speechContext.match(/\b(she|he)\b/gi)||[]).map(s=>s.toLowerCase()));
    const fragment=speaker.line.replace(/[.!?。！？]+$/u,'').slice(0,14).toLowerCase();
    if(subjects.size===1&&fragment&&!body.toLowerCase().includes(fragment)){
      action+=' '+(subjects.has('she')?'She':'He')+' (S1) speaks once with synchronized lip movement: <d>['+speaker.lang+'] '+speaker.line+'</d>';
    }
  }

  // Only copy an explicit, assigned voice role. A selected audio file alone
  // does not tell us whether the user wants a voice, an ambience or a score.
  if(mode==='ref2va'&&shot.audio==='generate'&&result.retention_analysis){
    const tags=labels.filter(label=>/^<Audio \d+>$/.test(label));
    const voice=notes.match(/(?:^|[。\n.!?]\s*)(?:use\s+(<Audio \d+>)\s+as\s+(?:a|the)\s+voice reference|(<Audio \d+>)\s*を声の(?:参考|参照)に(?:する|使う)?)(?=\s*[。.!\n]|$)/i);
    if(tags.length===1&&voice&&tags[0]===(voice[1]||voice[2])){
      const tag=tags[0],before=result.retention_analysis;
      // A captioner cannot hear the WAV. Correct only an explicit denial in
      // source metadata when the shot and the user's voice instruction agree.
      const noSource=/(?:^|(?<=[.!?])\s+)(?:Audio:\s*)?No (?:audio )?(?:source tags?|sources?) (?:is |are )?assigned[.!]?(?=\s|$)/gi;
      if(result.subject_definitions)result.subject_definitions=result.subject_definitions.replace(noSource,'').trim()||tag+': voice reference.';
      result.retention_analysis=before.replace(noSource,'').trim();
      // This is a voice reference, not a request to copy the soundtrack.
      if(!/<Audio \d+>|\b(?:fully_copy|partially_copy)\b/i.test(result.retention_analysis)){
        result.retention_analysis=(result.retention_analysis+' '+tag+': reference (voice).').trim();
      }else{
        result.retention_analysis=result.retention_analysis.replace(/(<Audio \d+>\s*:\s*)(?:fully_copy|partially_copy|fully_preserved|partially_preserved|attribute_transfer)(?=\.?(?:\s|$))/g,
          (whole,key,at,value)=>key.includes(tag)?key+(/^\s*\(/.test(value.slice(at+whole.length))?'reference':'reference (voice)'):whole);
      }
      if(result.retention_analysis!==before)edits.add('restoredVoice');
    }
  }
  result[bodyKey]=/\[Shot \d+\]/i.test(action)?action:'[Shot 1] '+action;
  if(!result.non_diegetic_music){
    const score=action.match(/(?:^|[.?!]\s+)((?:The )?(?:background music|soundtrack|instrumental music|musical score)\b[^.!?<\n]*[.!?]?)/i);
    if(score)result.non_diegetic_music=score[1];
    else if(!/音楽|BGM|曲|music|soundtrack|\bscore\b/i.test(notes)||noMusic)result.non_diegetic_music='N/A';
  }
  else if(/^(?:no (?:background )?music|none|N\/A)\.?$/i.test(result.non_diegetic_music))result.non_diegetic_music='N/A';
  return [alignment(mode,shot,action),...fields.filter(k=>result[k]).map(k=>k+': '+result[k])].filter(Boolean).join('\n\n');
}

export function draftChecks(value,mode,notes,labels=[]){
  const problems=[],fields=fieldsFor(mode);
  if(fields.some(key=>!new RegExp('^'+key+':\\s*\\S','m').test(value)))problems.push('fields');
  const voice=spokenLine(notes);
  if(voice&&(value.split(voice.line).length!==2||fields.length&&!value.includes('<d>')))problems.push('speech');
  if(mode==='ref2va'||mode==='edit'){
    const named=value.match(/<(?:Audio|Video|Picture) \d+>/g)||[];
    if(named.some(v=>!labels.includes(v))||labels.some(v=>!named.includes(v)))problems.push('refs');
    if(!labels.some(v=>v.startsWith('<Audio '))&&/\bAudio\s*:\s*(?:fully|partially)[_ ]copy/i.test(value))problems.push('audioRef');
  }
  if(/\{\{.*?\}\}|\[(?:language|Shot N)\]|<[^>]+ N>|\.\.\.\s*$/im.test(value))problems.push('placeholder');
  return problems;
}

function readPreferences(){
  try{const value=JSON.parse(localStorage.getItem(storage));return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}
}

export function openPromptAssist({api,locale,shot,images,preferred,attached=[],roles=new Map(),source=shot.prompt,instructionsOpen=false,apply}){
  const d=$('lmDialog');
  if(d.open)return;
  const t=key=>(text[key]||text.chat)[locale()==='ja'?0:1];
  const model=$('lmModel'),image=$('lmImage'),system=$('lmSystem'),draft=$('lmDraft');
  const prefs=readPreferences(),kind=shot.mode==='still'?'still':'video',initial=templateMode(shot);
  const template=$('lmTemplate'),variant=$('lmVariant'),labels=[...new Set([...roles.values()].flatMap(v=>v.match(/<(?:Picture|Audio|Video) \d+>/g)||[]))];
  const lang=locale()==='ja'?0:1;
  const context=$('lmContext'),allImages=':shot-images';
  let imageSelectionMade=false;
  prefs.context={...prefs.context};prefs.mode={...prefs.mode};
  const keys=kind==='still'?['still','edit']:['i2va','fl2va','l2va','t2va','ref2va','prose'];
  const instructions=prefs.templates={...prefs.templates};
  if(typeof prefs[kind]==='string'&&instructions[initial]===undefined){
    instructions[initial]=prefs[kind];delete prefs[kind];
  }
  let slot=initial,variants={},draftEdits=new Set(),chosen,requestMode,inputNotes;
  function selectTemplate(next){
    slot=next;template.value=next;
    system.value=typeof instructions[slot]==='string'?instructions[slot]:systemTemplate(slot);
    context.checked=prefs.context[slot]??true;
    system.scrollTop=0;describe();
  }
  function describe(){
    const changed=system.value!==systemTemplate(slot);
    $('lmCustom').textContent=templates[slot][lang]+(changed?' · '+t('manual'):'');
    const role=image.value===allImages?attached.map((id,i)=>'Image '+(i+1)+' = '+(roles.get(id)||'visual reference')).join(', '):
      image.value?roles.get(image.value)||'visual context only':'';
    const preview=expandInstruction(system.value,shot,labels,role);
    const notes=$('lmInput').value;
    const extra=context.checked?promptContext(notes,shot,role):'';
    const prompt=[notes,extra].filter(x=>x.trim()).join('\n\n');
    $('lmSent').textContent=(lang?'System prompt':'システムプロンプト')+'\n'+preview+'\n\n'+(lang?'Input prompt':'入力プロンプト')+'\n'+prompt;
    return {system:preview,prompt};
  }
  function check(){
    const issues=chosen?draftChecks(draft.value,chosen==='raw'&&(variants.h3||system.value!==systemTemplate(slot))?'prose':requestMode,inputNotes,labels):[];
    const line=chosen==='h3'&&spokenLine(inputNotes);
    if(line&&!variants.raw.includes(line.line.replace(/[.,?!、。？！]$/u,''))&&draft.value.includes(line.line))issues.push('restored');
    if(chosen==='h3')issues.push(...draftEdits);
    if(shot.chunked&&shot.windowPrompt?.trim())issues.push('window');
    $('lmCheck').textContent=issues.map(t).join(' · ');
    $('lmCheck').title=issues.map(k=>t(k+'Tip')).join('\n');
    $('lmCheck').hidden=!issues.length;
  }
  function chooseVariant(next){
    if(chosen)variants[chosen]=draft.value;
    chosen=next;variant.value=next;draft.value=variants[next];
    check();paint();
  }
  const port=()=>$('lmPort').value.trim();
  model.replaceChildren();
  const edge=()=>Number($('lmEdge').value);
  let choices=[],scanId=0,active,scanning=false,stuck=false,readPort,closed=false;
  const selected=()=>choices.find(row=>row.key===model.value);
  function message(key,error=false,detail=''){
    $('lmProgress').textContent=t(key);$('lmProgress').title=detail||t(key);
    $('lmProgress').toggleAttribute('data-error',error);
  }
  function remember(){
    if(model.value)prefs.model=model.value;
    prefs.edge=edge();prefs.keepTela=$('lmPark').checked;
    prefs.context[slot]=context.checked;prefs.mode[initial]=slot;
    if(/^\d+$/.test(port())&&Number(port())>0&&Number(port())<=65535)prefs.port=port();
    if(system.value===systemTemplate(slot))delete instructions[slot];else instructions[slot]=system.value;
    describe();
    try{localStorage.setItem(storage,JSON.stringify(prefs));}catch{message('limited',true);}
  }
  function paint(){
    const m=selected(),busy=!!active;
    $('lmRun').disabled=busy||scanning||stuck||!m||port()!==readPort;
    $('lmRun').hidden=busy||stuck;
    $('lmCancel').hidden=!busy;$('lmCancel').disabled=!!active?.signal.aborted;$('lmRelease').hidden=!stuck||busy;
    $('lmScan').disabled=busy||scanning;
    for(const id of ['lmPort','lmSystem','lmInput','lmReset','lmImage','lmModel','lmEdge','lmTemplate','lmContext','lmPark','lmVariant','lmDraft'])$(id).disabled=busy;
    $('lmApply').disabled=busy||!draft.value.trim();
    model.title=m?m.name+'\n'+m.key:t('choose');
  }
  function preview(){
    const img=$('lmPreview');
    img.hidden=!image.value;$('lmEdge').closest('label').hidden=!image.value;
    const ids=image.value===allImages?attached:image.value?[image.value]:[];
    if(ids.length)img.src='/media/'+encodeURIComponent(ids[0]);else img.removeAttribute('src');
    const nameOf=id=>images.find(a=>a.id===id)?.name||'';
    img.title=ids.map(nameOf).join('\n');
    $('lmExtraImages').replaceChildren(...ids.slice(1).map(id=>{
      const e=document.createElement('img');e.alt=e.title=nameOf(id);e.src='/media/'+encodeURIComponent(id);return e;
    }));
    $('lmExtraImages').hidden=ids.length<2;
  }
  function error(e){
    const reason=e.message?.replace(/^lm-/,'')||'chat';
    if(reason==='release')stuck=true;
    message(reason,true,e.message);
  }
  async function scan(){
    const seq=++scanId,at=port(),wanted=model.value||prefs.model;
    scanning=true;choices=[];model.replaceChildren(new Option(t('choose'),''));
    message('scanning');paint();
    try{
      const status=await api('/api/prompt-assist/status');
      if(closed||seq!==scanId)return;
      stuck=status.stage==='blocked';
      $('lmPark').closest('label').hidden=!status.ramHandoff;
      if(attached.length>1&&status.multipleImages&&!Array.from(image.options).some(o=>o.value===allImages)){
        image.add(new Option((lang?'Shot images · ':'ショットの画像 · ')+attached.length+(lang?'':'枚'),allImages),0);
        if(!imageSelectionMade)image.value=allImages;
        preview();describe();
      }
      const rows=await api('/api/prompt-assist/models',{port:at});
      if(closed||seq!==scanId||port()!==at)return;
      readPort=at;choices=rows;
      for(const m of rows){
        const size=m.bytes?' · '+(m.bytes/1e9).toFixed(2)+' GB':'';
        model.add(new Option(m.name+size+' · '+t(m.vision?'visionMode':'textMode')+(m.loaded.length?' · '+t('resident'):''),m.key));
      }
      const suggested=!wanted&&rows.find(m=>m.vision&&/qwen3[\s_.-]*vl[\s_.-]*8b/i.test(m.key));
      model.value=rows.find(m=>m.key===wanted)?.key||suggested?.key||'';
      if(stuck)message('blocked',true);
      else if(!rows.length)message('noModels',true);
      else message(model.value?'idle':'choose');
    }catch(e){if(!closed&&seq===scanId)error(e);}
    finally{if(!closed&&seq===scanId){scanning=false;paint();}}
  }

  async function generate(){
    if(active||closed)return;
    const m=selected();
    if(!m||port()!==readPort)return scan();
    if(image.value&&!m.vision){message('vision',true);return;}
    if(!image.value&&!$('lmInput').value.trim()){message('input',true);return;}
    const reuse=m.loaded[0];
    if(reuse&&!confirm(t('confirm')+'\n'+reuse))return;
    remember();
    const controller=new AbortController();
    active=controller;message('waiting');paint();
    let timer;
    const follow=async()=>{
      try{
        const state=await api('/api/prompt-assist/status');
        if(!closed&&!controller.signal.aborted&&active===controller&&state.stage!=='idle')message(state.stage);
      }catch{/* The main request owns errors. */}
      if(!closed&&!controller.signal.aborted&&active===controller)timer=setTimeout(follow,600);
    };
    timer=setTimeout(follow,350);
    try{
      const sourceImages=image.value===allImages?{imageIds:attached}:{imageId:image.value};
      const result=await api('/api/prompt-assist',{port:port(),model:m.key,reuse,...sourceImages,edge:edge(),keepTela:$('lmPark').checked,
        ...describe()},controller.signal);
      if(closed)return;
      inputNotes=$('lmInput').value;requestMode=slot;
      draftEdits=new Set();
      const raw=result.draft,formatted=formatDraft(raw,slot,shot,inputNotes,labels,draftEdits);
      variants=formatted===raw?{raw}:{raw,h3:formatted};
      chosen=null;$('lmVariants').hidden=!variants.h3;
      chooseVariant(variants.h3&&system.value===systemTemplate(slot)?'h3':'raw');
      $('lmResult').hidden=false;
      if(reuse){
        m.loaded=m.loaded.filter(id=>id!==reuse);
        if(!m.loaded.length)model.selectedOptions[0].textContent=model.selectedOptions[0].textContent.replace(' · '+t('resident'),'');
      }
      const sec=ms=>(ms/1000).toFixed(2)+' s';
      $('lmStats').textContent=[[t('loadTime'),result.loadMs],[t('chatTime'),result.chatMs],
        [t('releaseTime'),result.unloadMs]].map(([key,time])=>key+' '+sec(time)).join(' · ');
      if(['parked','unloaded'].includes(result.handoff))$('lmStats').textContent+=' · '+t(result.handoff);
      $('lmStats').title=result.model;
      message('done');$('lmOptions').open=false;
      draft.focus();draft.scrollIntoView({block:'nearest'});
    }catch(e){
      if(closed)return;
      if(controller.signal.aborted){
        message('cancelledWait');
        while(!closed){
          try{
            const s=await api('/api/prompt-assist/status');
            if(s.stage==='blocked'){error(new Error('lm-release'));break;}
            if(s.stage==='idle'||s.model!==m.key){message('cancelled');break;}
          }catch{message('connect',true);break;}
          await new Promise(resolve=>setTimeout(resolve,350));
        }
      }else error(e);
    }finally{
      clearTimeout(timer);
      if(!closed){active=null;paint();}
    }
  }
  function cancel(){
    if(!active)return;
    active.abort();$('lmCancel').disabled=true;
    message('cancelledWait');
  }
  $('lmPark').checked=prefs.keepTela!==false;
  $('lmPark').onchange=remember;
  $('lmPort').value=String(prefs.port||1234);
  $('lmEdge').value=String(prefs.edge||512);if(!edge())$('lmEdge').value='512';
  $('lmEdge').onchange=remember;
  $('lmInput').value=source||'';
  template.replaceChildren(...keys.map(key=>new Option(templates[key][lang],key)));
  template.onchange=()=>{remember();selectTemplate(template.value);remember();};
  context.onchange=remember;
  $('lmInput').oninput=describe;
  variant.onchange=()=>chooseVariant(variant.value);
  image.replaceChildren(new Option(t('none'),''));
  for(const a of images)image.add(new Option(a.name,a.id));
  image.value=preferred||'';preview();selectTemplate(keys.includes(prefs.mode[initial])?prefs.mode[initial]:initial);check();
  $('lmSentBox').open=false;
  draft.value='';$('lmResult').hidden=true;$('lmStats').textContent='';
  $('lmOptions').open=!!instructionsOpen;
  model.onchange=()=>{remember();paint();message(selected()?'idle':'choose');};
  image.onchange=()=>{imageSelectionMade=true;preview();describe();message(selected()?'idle':'choose');};
  system.oninput=remember;
  $('lmReset').onclick=()=>{system.value=systemTemplate(slot);remember();};
  $('lmPort').oninput=()=>{scanId++;scanning=false;paint();};
  $('lmPort').onchange=()=>{remember();void scan();};
  $('lmPort').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('lmPort').blur();}};
  $('lmScan').onclick=scan;
  $('lmRun').onclick=generate;
  $('lmRelease').onclick=async()=>{
    $('lmRelease').disabled=true;message('releasing');
    try{await api('/api/prompt-assist/release',{});if(!closed)await scan();}
    catch(e){if(!closed)error(e);}
    finally{$('lmRelease').disabled=false;}
  };
  $('lmCancel').onclick=cancel;
  draft.oninput=()=>{check();paint();};
  $('lmApply').onclick=()=>{
    if(active||!draft.value.trim())return;
    if(!apply(draft.value.trim())){message('stale',true);return;}
    d.close();
  };
  d.onclose=()=>{
    closed=true;scanId++;remember();cancel();$('lmPreview').removeAttribute('src');$('lmExtraImages').replaceChildren();
    $('lmInput').value='';draft.value='';$('lmSent').textContent='';variants={};chosen=null;
  };
  d.showModal();if(instructionsOpen){system.focus();system.setSelectionRange(0,0);}void scan();
}
