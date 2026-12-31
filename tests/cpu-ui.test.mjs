import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createJobHistory} from '../studio/job-history.mjs';
import {editHistory} from '../studio/editor.js';

function history(jobs,available=()=>true){
  return createJobHistory({
    jobs,resultPath:j=>j.file||path.join('results',j.id),
    resultAvailable:available,
    summary:(j,outputAvailable)=>({id:j.id,state:j.state,percent:j.percent,outputAvailable})
  });
}

test('old clients get arrays, newer clients poll just the running job',()=>{
  const a={id:'a',state:'done',created:5},b={id:'b',state:'waiting',created:5};
  const jobs=new Map([[a.id,a],[b.id,b]]);
  const feed=history(jobs);
  const initial=feed.read('');
  assert.deepEqual(feed.read(null),initial.jobs);
  assert.deepEqual(initial.jobs.map(j=>j.id),['b','a']);
  assert.deepEqual(feed.read(initial.version).updates,[]);
  b.state='running';feed.invalidate(b);
  const started=feed.read(initial.version);
  assert.notEqual(started.version,initial.version);
  b.percent=42;feed.invalidate(b);
  const progress=feed.read(started.version);
  assert.equal(progress.version,started.version);
  assert.deepEqual(progress.updates,[{id:'b',state:'running',percent:42,outputAvailable:undefined}]);
  b.state='done';feed.invalidate(b);
  const finished=feed.read(progress.version);
  assert.equal(finished.jobs[0].outputAvailable,true);
  assert.deepEqual(feed.read(finished.version).updates,[]);
  const restarted=history(jobs).read(finished.version);
  assert.notEqual(restarted.version,finished.version);
  assert.deepEqual(restarted.jobs,finished.jobs);
});

test('queue insertion, cancellation and failure invalidate previous revisions',()=>{
  const jobs=new Map(),feed=history(jobs);
  let page=feed.read('');
  for(const state of ['cancelled','failed','interrupted']){
    const job={id:state,state:'waiting',created:jobs.size};
    feed.invalidate(job);jobs.set(job.id,job);
    page=feed.read(page.version);
    assert.equal(page.jobs[0].state,'waiting');
    job.state=state;feed.invalidate(job);
    page=feed.read(page.version);
    assert.equal(page.jobs[0].state,state);
    assert.equal(page.jobs[0].outputAvailable,undefined);
  }
  assert.equal(page.jobs.length,3);
});

test('batch checks see removals and restorations across tabs and use file checks for special entries',t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-job-list-'));
  const file=path.join(folder,'shot.mp4');
  t.after(()=>{if(fs.existsSync(file))fs.unlinkSync(file);fs.rmdirSync(folder);});
  fs.writeFileSync(file,'fixture');
  const jobs=new Map();
  for(let i=0;i<20;i++)jobs.set(i,{id:String(i),state:'done',created:i,file});
  const fallback={id:'legacy',state:'done',created:50,file:path.join(folder,'link.mp4')};
  jobs.set(fallback.id,fallback);
  let checks=0;
  const feed=history(jobs,j=>{checks++;return j===fallback||fs.existsSync(j.file)});
  const first=feed.read('');
  assert.equal(checks,1);
  assert.ok(first.jobs.every(j=>j.outputAvailable));
  fs.unlinkSync(file);
  assert.equal(feed.read(null).filter(j=>j.outputAvailable).length,1);
  const missing=feed.read(first.version);
  assert.equal(missing.jobs.filter(j=>j.outputAvailable).length,1);
  assert.deepEqual(feed.read(missing.version).updates,[]);
  fs.writeFileSync(file,'restored');
  assert.ok(feed.read(missing.version).jobs.every(j=>j.outputAvailable));
  assert.ok(feed.read(missing.version).jobs.every(j=>j.outputAvailable));
});

function editor(t){
  const previous=globalThis.document,buttons={undo:{},redo:{}};
  globalThis.document={getElementById:id=>buttons[id]};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  const project={projectId:'p',active:'a',shots:[{id:'a',prompt:''},{id:'b',prompt:''}],hiddenMedia:[]};
  const edits=editHistory();
  edits.reset(project);
  return {buttons,edits,project};
}

test('grouped typing returns the exact autosave snapshot and keeps focus boundaries',t=>{
  const {edits,project,buttons}=editor(t);
  assert.equal(buttons.undo.disabled,true);
  for(const input of ['a','ab','abc']){
    project.shots[0].prompt=input;
    assert.equal(edits.note(project,'a:prompt'),JSON.stringify(project));
  }
  edits.boundary();project.shots[0].prompt='abcd';edits.note(project,'a:prompt');
  assert.equal(edits.travel(false).shots[0].prompt,'abc');
  assert.equal(edits.travel(false).shots[0].prompt,'');
  assert.equal(buttons.undo.disabled,true);
  assert.equal(edits.travel(true).shots[0].prompt,'abc');
  assert.equal(edits.travel(true).shots[0].prompt,'abcd');
  assert.equal(buttons.redo.disabled,true);
});

test('selection is not an edit, hidden media is, and switching projects clears history',t=>{
  const {edits,project,buttons}=editor(t);
  project.active='b';edits.note(project);assert.equal(edits.travel(false),null);
  project.shots[1].prompt='a';edits.note(project,'b:prompt');
  project.shots[1].prompt='b';edits.note(project,'b:prompt');
  edits.boundary();project.hiddenMedia.push('item');edits.note(project);
  const previous=edits.travel(false);
  assert.deepEqual(previous.hiddenMedia,[]);
  previous.active='a';edits.note(previous);
  assert.equal(buttons.redo.disabled,false);
  previous.shots[0].prompt='new';edits.note(previous,'a:prompt');
  assert.equal(edits.travel(true),null);
  previous.projectId='other';
  assert.equal(edits.note(previous),JSON.stringify(previous));
  assert.equal(edits.travel(false),null);
});

test('undo depth stays at 100 independent edits',t=>{
  const {edits,project}=editor(t);
  for(let i=1;i<=103;i++){project.shots[0].prompt=String(i);edits.note(project);}
  for(let i=102;i>=3;i--)assert.equal(edits.travel(false).shots[0].prompt,String(i));
  assert.equal(edits.travel(false),null);
});
