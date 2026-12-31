import test from 'node:test';
import assert from 'node:assert/strict';
import {templateMode,systemTemplate,expandInstruction,formatDraft,promptContext,draftChecks} from '../studio/prompt-assist.js';

const i2va={mode:'fl',first:'a',last:'',model:'ref2va.safetensors',frames:124,width:660,height:888,refs:[]};
const notes='英語で "Make a wish before the last leaf falls." と一度だけ話す。音楽も字幕もなし。';
const raw='She looks up. She says, "Make a wish before the last leaf falls," once. Ambient sound: water. No music or subtitles.';

test('H3 template follows active image roles, independent of checkpoint and hidden mode values',()=>{
  for(const [change,key] of [
    [{},'i2va'],[{first:''},'t2va'],[{last:'b'},'fl2va'],[{first:'',last:'b'},'l2va'],
    [{mode:'ref',refs:['a']},'ref2va'],[{mode:'ref',last:'ignored'},'t2va'],
    [{mode:'ref',firstForRef:true},'i2va'],[{mode:'still'},'still'],[{mode:'still',refs:['b']},'edit']
  ]){
    const shot={...i2va,...change};
    assert.equal(templateMode(shot),key);
    const value=expandInstruction(systemTemplate(key),shot,['<Picture 1>'],'opening frame');
    assert.doesNotMatch(value,/undefined|Continuum|NaN|\{\{/);
    assert(!value.includes(shot.model));
  }
  assert.match(systemTemplate('prose'),/language of the notes/);
});

test('templates keep user text, resolve just the documented variables, and omit file paths',()=>{
  assert.equal(expandInstruction('Dictate {{seconds}} {{aspect}} {{image}} {{references}} {{custom}}',i2va,['<Picture 1>','<Video 1>'],'opening frame'),
    'Dictate 5.17 55:74 (660 × 888) opening frame <Picture 1>, <Video 1> {{custom}}');
  assert.equal(expandInstruction('{{seconds}} / {{seconds}}',{frames:120}),'5.00 / 5.00');
  assert.match(promptContext(notes,i2va,'opening frame'),/Spoken line \(English\): "Make a wish/);
  assert.doesNotMatch(promptContext('看板に「駅前」と書いてある。',i2va,''),/Spoken/);
  assert.doesNotMatch(promptContext(notes,{...i2va,mode:'still'},''),/Spoken/);
});

test('H3 speech keeps original punctuation and does not duplicate the line or the alignment',()=>{
  const v=formatDraft(raw,'i2va',i2va,notes);
  assert.match(v,/^For the target video, at 0\.00/);
  assert.match(v,/\(S1\) says, <d>\[English\] Make a wish before the last leaf falls\.<\/d>/);
  assert.match(v,/\n\noverall_soundscape: water\.\n\nnon_diegetic_music: N\/A$/);
  assert.deepEqual(draftChecks(v,'i2va',notes),[]);
  assert.equal(formatDraft(v,'i2va',i2va,notes),v);
  assert.equal(formatDraft(raw,'prose',i2va,notes),raw);
  assert.equal(formatDraft(raw,'edit',i2va,notes),raw);
});

test('Japanese lines retain kana, punctuation and speech tags. Visible text remains quoted.',()=>{
  const n='「また明日！」と話す。',a='Action: She says "また明日！" and waves.\nSound: Wind.\nMusic: N/A';
  assert.match(formatDraft(a,'t2va',i2va,n),/<d>\[Japanese\] また明日！<\/d>/);
  const sign=formatDraft('Action: The sign reads "OPEN".\nSound: Rain.\nMusic: N/A','t2va',i2va,'The sign reads "OPEN".');
  assert.match(sign,/^integrated_multimodal_description: \[Shot 1\]/);assert.doesNotMatch(sign,/<d>|Picture/);
  assert.match(sign,/"OPEN"/);
  assert(!formatDraft('She speaks but leaves out the line.','t2va',i2va,n).includes('また明日'));
  assert(draftChecks('She speaks.','t2va',n).includes('speech'));
  assert(draftChecks('また明日！ また明日！','prose',n).includes('speech'));
});

test('last-frame alignment uses actual duration and actual final shot, not requested time',()=>{
  const a='Action: [Shot 1] Tilt up. [Shot 2] She smiles.\nSound: Water.\nMusic: Harp.';
  assert.match(formatDraft(a,'fl2va',i2va,''),/Picture 2 \(from Shot 2\) aligns with the 5\.17-second mark/);
  const last=formatDraft(a,'l2va',{frames:240},'');
  assert.match(last,/<Picture 1> \(from \[Shot 2\]\) aligns with the 10\.00-second mark/);
  assert.match(last,/non_diegetic_music: Harp\.$/);
});

test('a single explicit speech cue can recover verbatim user dialogue, never a different line',()=>{
  const v=formatDraft('She smiles, and she speaks once. Ambient sound: a quiet river. non_diegetic_music: N/A','i2va',i2va,notes);
  assert.match(v,/she \(S1\) says: <d>\[English\] Make a wish before the last leaf falls\.<\/d>/);
  assert.equal(v.match(/non_diegetic_music:/g).length,1);
  for(const sentence of ['She speaks once. He speaks once.', 'She whispers "Other words."','He never speaks.','She nods silently.']){
    assert(!formatDraft(sentence,'i2va',i2va,notes).includes('Make a wish'));
  }
  assert(!expandInstruction(systemTemplate('ref2va'),i2va,['<Picture 1>']).includes('fully_copy'));
  assert(expandInstruction(systemTemplate('ref2va'),i2va,['<Audio 1>']).includes('fully_copy'));
  assert(draftChecks('Audio: fully copy','ref2va','').includes('audioRef'));
});

test('Ref2VA puts the exact single line in the shot even when the model quotes it in the summary',()=>{
  const a='subject_definitions: <Picture 1> the speaker.\nsummary: She smiles and says "Make a wish before the last leaf falls." The sky is clear.\nretention_analysis: <Picture 1> fully_preserved.\ndetailed_description: Animation. [Shot 1] She looks up.\noverall_soundscape: Water.\nnon_diegetic_music: N/A';
  const v=formatDraft(a,'ref2va',i2va,notes);
  assert.match(v,/summary: She smiles and speaks once\. The sky is clear\./);
  assert.match(v,/detailed_description: .*<d>\[English\] Make a wish before the last leaf falls\.<\/d>/);
  assert.deepEqual(draftChecks(v,'ref2va',notes,['<Picture 1>']),[]);
  const complex=formatDraft(a.replace('She looks up.','[Shot 2] She looks up.'),'ref2va',i2va,notes);
  assert(!complex.includes('<d>'));
});

test('Ref2VA preserves reference labels and reviews incomplete fields without inventing sources',()=>{
  const a='subject_definitions: <Picture 1> shows <Subject 1>.\nsummary: A walk.\nretention_analysis: <Subject 1> fully_preserved.\ndetailed_description: Animation. [Shot 1] <Subject 1> walks.\noverall_soundscape: Footsteps.\nnon_diegetic_music: N/A';
  const v=formatDraft(a,'ref2va',i2va,'');
  assert.match(v,/^subject_definitions: /);
  assert.deepEqual(draftChecks(v,'ref2va','',['<Picture 1>']),[]);
  assert.deepEqual(draftChecks(v,'ref2va','',['<Video 1>']),['refs']);
  const missing=formatDraft('She walks.','ref2va',i2va,'Music in the distance.');
  assert.doesNotMatch(missing,/non_diegetic_music: N\/A|<Picture/);
  assert(draftChecks(missing,'ref2va','').includes('fields'));
  assert(draftChecks('She walks ...','prose','').includes('placeholder'));
});
