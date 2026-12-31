import {test} from 'node:test';
import assert from 'node:assert/strict';
import {referenceMode,endpointImage,referenceOnly,soundMode,anchorArgs} from '../studio/shot-inputs.js';
import {handOffTela} from '../studio/prompt-assist.mjs';
import {formatDraft,draftChecks,templateMode,promptContext} from '../studio/prompt-assist.js';
import {captureGenerationSettings,applyGenerationSettings} from '../studio/presets.js';
import {servePlan} from '../studio/resident.mjs';
import {videoAspectSource} from '../studio/resolution.js';

const source={mode:'fl',audio:'generate',frames:124,first:'opening',last:'end',refs:[],prompt:'A gentle breeze.'};
const notes='女性が英語で "Make a wish before the last leaf falls." と一度だけ話す。ほのかな川の音。音楽なし。';

test('adding a reference or a voice preserves both endpoints and keeps the first image out of refs',()=>{
  const shot=structuredClone(source);
  shot.mode=referenceMode(shot,['voice','style']);
  assert.equal(shot.mode,'ref');
  assert.deepEqual(shot.refs,['voice','style']);
  assert.equal(endpointImage(shot,'first'),'opening');
  assert.equal(endpointImage(shot,'last'),'end');
  assert.equal(templateMode(shot),'ref2va');
  const assets=new Map(['opening','end','style'].map(k=>[k,{kind:'image'}]));
  assert.equal(videoAspectSource(shot,assets),'opening');
  assert.equal(videoAspectSource({...shot,ratioAsset:'style'},assets),'style');
  shot.mode=referenceMode(shot,[]);
  assert.equal(templateMode(shot),'fl2va');assert.equal(shot.last,'end');
});

test('old reference shots do not silently activate endpoints, including when removing the final reference',()=>{
  const shot={...source,mode:'ref',refs:['style']};
  assert.equal(endpointImage(shot,'first'),'');assert.equal(endpointImage(shot,'last'),'');
  shot.mode=referenceMode(shot,[]);assert.equal(shot.first,'');assert.equal(shot.last,'');
  const saved={...source,mode:'ref',firstForRef:true};
  assert.equal(templateMode(saved),'i2va');assert.equal(templateMode({...saved,lastForRef:true}),'fl2va');
});

test('the text-only mode follows the reference ID and the HTTP request keeps its suffix',()=>{
  const shot={...source,mode:'ref',promptOnly:{style:true}};
  assert(referenceOnly(shot,'style'));assert(!referenceOnly(shot,'face'));
  assert(!referenceOnly({...shot,mode:'fl'},'style'));
  const r=servePlan(['render','--ref','A.png:0.33mp:prompt','--ref','B.png','--ref','a.wav','--audio','generate'],shot);
  assert.deepEqual(r.body.refs,['A.png:0.33mp:prompt','B.png','a.wav']);assert.equal(r.body.audio,'generate');
});

test('audio span uses milliseconds in the native request, and is not applied to generated or still shots',()=>{
  const shot={...source,audio:'external',audioRange:{startMs:1250,endMs:4760}};
  const audio=soundMode(shot);assert.equal(audio,'forced:1250ms-4760ms');
  const path='D:\\Media\\source.wav';
  const r=servePlan(['render','--audio',audio,'--audio',path,'--first-frame','start.png','--last-frame','end.png'],shot);
  assert.equal(r.body.audio,audio);assert.deepEqual(r.body.refs,[path]);assert.equal(r.body.last_frame,'end.png');
  assert.equal(soundMode({...shot,audio:'generate'}),'generate');
  assert.equal(soundMode({...shot,mode:'still'}),'none');
  assert.equal(soundMode({...shot,audioRange:null}),'forced');
  assert.throws(()=>soundMode({...shot,audioRange:{startMs:760,endMs:760}}),/終了時刻/);
  assert.match(promptContext('',shot,''),/1.25 to 4.76/);
});

test('keyframe release is a per-request option limited to an actual active pin',()=>{
  const shot={...source,keyframeUntil:.92};
  const r=servePlan(['render',...anchorArgs(shot,false)],shot);
  assert.equal(r.body.keyframe_until,.92);assert.deepEqual(r.options,[]);
  assert.deepEqual(anchorArgs({...shot,keyframeUntil:0},true),[]);
  assert.deepEqual(anchorArgs({...shot,mode:'ref'},true),[]);
  assert.throws(()=>anchorArgs({...shot,keyframeUntil:1.01},false),/0〜1/);
  assert.throws(()=>anchorArgs({...shot,performance:{spectral:'speed'}},false),/Spectral/);
  assert.throws(()=>anchorArgs(shot,true),/複数区間/);
  const profile=captureGenerationSettings(shot);const copy=structuredClone(source);
  applyGenerationSettings(copy,profile);assert.equal(copy.keyframeUntil,.92);assert(!('first' in profile));
});

test('a dropped single-speaker quote returns in the editable H3 alternative only, without inventing a speaker',()=>{
  const raw='She lifts her gaze and smiles. The only sound is the faint murmur of the river.';
  const corrected=formatDraft(raw,'fl2va',source,notes);
  assert.match(corrected,/\(S1\).*<d>\[English\] Make a wish before the last leaf falls\.<\/d>/);
  assert.deepEqual(draftChecks(corrected,'fl2va',notes),[]);
  assert.match(corrected,/overall_soundscape: The faint murmur/);
  assert.equal(formatDraft(raw,'prose',source,notes),raw);
  assert.equal(formatDraft(corrected,'fl2va',source,notes),corrected);
  for(const a of ['She watches him. He smiles.','She remains silent.','A lantern lights up.','She says "Good night."','She smiles. [Shot 2] She waves.']){
    assert(!formatDraft(a,'fl2va',source,notes).includes('Make a wish'));
  }
  assert(!formatDraft(raw,'fl2va',{...source,audio:'external'},notes).includes('Make a wish'));
  assert(!formatDraft(raw,'fl2va',source,'The sign reads "Open".').includes('<d>'));
});

test('RAM handoff parks a released worker only if both budgets suffice, otherwise stops safely',async()=>{
  const mib=1024**2;
  const options={keep:true,bytes:6200*mib};
  for(const [opts,freeMB,freeVram,fail,expected] of [
    [options,16384,13000,false,'parked'],[options,4500,12000,false,'unloaded'],
    [options,17000,5900,false,'unloaded'],[options,16384,13000,true,'unloaded'],
    [{keep:false},16384,12000,false,'unloaded'],[{keep:true},16384,12000,false,'unloaded']]){
    let stop=0,release=0;
    const resident={worker:{health:{}},release:async()=>{release++;if(fail)throw Error('no /free')},
      stop:async()=>{stop++},status:()=>({state:'released',lastRelease:{freeAfterMiB:freeVram}})};
    assert.equal(await handOffTela(resident,opts,()=>freeMB*mib),expected);
    assert.equal(stop,expected==='parked'?0:1);assert.equal(release,opts.keep&&opts.bytes?1:0);
  }
  assert.equal(await handOffTela({worker:null},options,()=>0),'idle');
});

test('Ref2VA single-speaker action keeps a missing quote without fabricating an image or voice role',()=>{
  const shot={...source,mode:'ref',refs:['a','b']};
  const raw='subject_definitions: <Picture 1> and <Picture 2> show the same woman.\nsummary: She looks up.\nretention_analysis: <Picture 1> fully_preserved.\ndetailed_description: [Shot 1] She makes a wish before the last leaf falls.\noverall_soundscape: Faint river.\nnon_diegetic_music: N/A';
  const h3=formatDraft(raw,'ref2va',shot,notes);
  assert.deepEqual(draftChecks(h3,'ref2va',notes,['<Picture 1>','<Picture 2>']),[]);
  assert.equal(formatDraft(h3,'ref2va',shot,notes),h3);
  assert(h3.includes('<d>[English] Make a wish before the last leaf falls.</d>'));
  for(const extra of ['She is silent.','He stands nearby.','Another speaker walks up.','<Subject 2> appears.','They pause.','She whispers "Not yet."','[Shot 2] She walks.']){
    assert(!formatDraft(raw.replace('She looks up.',extra),'ref2va',shot,notes).includes('<d>'),extra);
  }
  assert(!formatDraft(raw,'ref2va',{...shot,audio:'external'},notes).includes('<d>'));
});

test('only an explicitly requested voice role is kept in the Ref2VA formatting alternative',()=>{
  const raw='subject_definitions: Woman.\nsummary: She smiles.\nretention_analysis: She keeps her outfit.\ndetailed_description: [Shot 1] She looks at us.\noverall_soundscape: Water.\nnon_diegetic_music: N/A';
  const shot={...source,mode:'ref',refs:['a']},tags=['<Audio 1>'];
  const n='Use <Audio 1> as a voice reference. She smiles.';
  const h=formatDraft(raw,'ref2va',shot,n,tags);
  assert(h.includes('<Audio 1>: reference (voice).'));
  assert.equal(formatDraft(h,'ref2va',shot,n,tags),h);
  assert.equal(formatDraft(raw,'ref2va',shot,'<Audio 1> を声の参考に。',tags),h);
  for(const [entry,assigned] of [[n,[]],[n,['<Audio 2>']],[n,[...tags,'<Audio 2>']],['Do not '+n,tags],['Use <Audio 1> as ambience.',tags]]){
    assert(!formatDraft(raw,'ref2va',shot,entry,assigned).includes('reference (voice)'));
  }
  assert(!formatDraft(raw,'ref2va',{...shot,audio:'external'},n,tags).includes('<Audio 1>'));
});

test('Ref2VA can return an incomplete source list with the wrong audio role. Preserve data and show the fallback explicitly',()=>{
  const raw='subject_definitions: <Subject 1> is a woman. <Audio 1> is the speaker.\nsummary: A wish.\nretention_analysis: <Subject 1>: fully_preserved. <Audio 1>: fully_copy. Overall soundscape: faint river ambience. non_diegetic_music: N/A.';
  const n='Use <Audio 1> as a voice reference. She says in English, "Make a wish before the last leaf falls." Then she smiles.';
  const shot={...source,mode:'ref',refs:['firstVoice']},labels=['<Audio 1>'],edits=new Set();
  const h=formatDraft(raw,'ref2va',shot,n,labels,edits);
  assert.deepEqual([...edits],['restoredAction','restoredVoice']);
  assert.equal(formatDraft(raw.replace('fully_copy','fully_preserved'),'ref2va',shot,n,labels),h);
  assert(!h.includes('fully_copy'));assert.match(h,/overall_soundscape: faint river ambience\./);
  assert.match(h,/detailed_description: \[Shot 1\] .*<d>\[English\] Make a wish before the last leaf falls\.<\/d>/);
  assert.deepEqual(draftChecks(h,'ref2va',n,labels),[]);
  assert.equal(formatDraft(h,'ref2va',shot,n,labels),h);
  assert.equal(formatDraft(raw,'ref2va',shot,'',labels),raw);
  const incomplete='subject_definitions: Woman.\nsummary: A wish.\nretention_analysis: The woman is fully_preserved.';
  assert.equal(formatDraft(incomplete,'ref2va',shot,'On a bridge, she looks up. '+n,labels).split('Make a wish').length,2);
  assert.equal(formatDraft(raw,'prose',shot,n,labels),raw);
});

test('Ref2VA prefers the canonical action only for unambiguous duplicate dialogue',()=>{
  const shot={...source,mode:'ref',refs:['im']};
  const phrase='She says the line "Make a wish before the last leaf falls." once.';
  const raw='action: '+phrase+'\ndetailed_description: She turns. '+phrase+'\nsubject_definitions: <Picture 1> woman.\nsummary: She turns. '+phrase+'\nretention_analysis: <Picture 1> fully_preserved.\n<overall_soundscape>: River.\n<non_diegetic_music>: N/A.';
  const edits=new Set();
  const r=formatDraft(raw,'ref2va',shot,notes,['<Picture 1>'],edits);
  assert(edits.has('duplicate'));
  assert.deepEqual(draftChecks(r,'ref2va',notes,['<Picture 1>']),[]);
  assert.match(r,/summary: She turns. She speaks once\./);
  assert.doesNotMatch(r,/once. once|^action:/mi);
  const comma=raw.replace('summary: She turns. '+phrase,'summary: She turns. '+phrase.replace('falls.','falls,'));
  assert.equal(formatDraft(comma,'ref2va',shot,notes,['<Picture 1>']),r);
  const short=raw.replace(phrase,'She turns.');
  assert.equal(formatDraft(short,'ref2va',shot,notes,['<Picture 1>']),r);
  const ambiguous=raw.replace(phrase,'She says "Something else."');
  assert.equal(formatDraft(ambiguous,'ref2va',shot,notes,['<Picture 1>']),ambiguous);
});

test('audio role metadata does not block an explicit line when a captioner repeats the motion twice',()=>{
  const raw='action: The woman raises her gaze.\ndetailed_description: She looks up at the viewer and smiles.\nsubject_definitions: <Audio 1> is the voice reference for the spoken line.\nsummary: She smiles.\nretention_analysis: Use <Audio 1> for voice timbre.\noverall_soundscape: River.\nnon_diegetic_music: N/A.';
  const s={...source,mode:'ref',refs:['v']};
  const prompt=formatDraft(raw,'ref2va',s,notes,['<Audio 1>']);
  assert.deepEqual(draftChecks(prompt,'ref2va',notes,['<Audio 1>']),[]);
  assert.equal(prompt.split('Make a wish').length,2);
  assert.equal(formatDraft(prompt,'ref2va',s,notes,['<Audio 1>']),prompt);
  const other=raw.replace('The woman raises her gaze.','She says "Different words."');
  assert.equal(formatDraft(other,'ref2va',s,notes,['<Audio 1>']),other);
});

test('an assigned voice source wins over a false no-source caption only in the edited source fields',()=>{
  const raw='subject_definitions: A woman. No source tags are assigned.\nsummary: She smiles.\nretention_analysis: Visual: fully_preserved. Audio: No audio source assigned.\ndetailed_description: [Shot 1] She looks up.';
  const shot={...source,mode:'ref',refs:['voice']};
  const note='Use <Audio 1> as a voice reference.';
  const generated=formatDraft(raw,'ref2va',shot,note,['<Audio 1>']);
  assert.match(generated,/Visual: fully_preserved\. <Audio 1>: reference \(voice\)\./);
  assert(!generated.includes('No source tags')&&!generated.includes('No audio source'));
  assert(formatDraft(raw,'ref2va',shot,note,[]).includes('No audio source'));
  assert(formatDraft(raw,'ref2va',shot,'', ['<Audio 1>']).includes('No audio source'));
});
