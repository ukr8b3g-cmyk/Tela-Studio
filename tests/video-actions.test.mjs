import {test} from 'node:test';
import {PassThrough} from 'node:stream';
import {inflateSync} from 'node:zlib';
import {captureHud} from '../studio/render-log.mjs';
import {cliPreviewFilter} from '../studio/cli-preview.mjs';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {mkdtemp,readFile,rm,rmdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {historyVideoArgs,historyVideoShot,planVideoAction} from '../studio/video-actions.js';
import {servePlan,renderVideoApi} from '../studio/resident.mjs';

const source={frames:124,width:660,height:888,hasAudio:true};
const request={kind:'extend',source:'job42',seconds:5};
test('Extend adds only new frames and uses the correct AV boundary',()=>{
  const a=planVideoAction(request,source);
  assert.deepEqual([a.overlap,a.renderFrames,a.added,a.outputFrames],[39,158,119,243]);
  const file='D:\\動画 folder\\clip.mp4';
  assert.deepEqual(historyVideoArgs(a,file),['--extend',file+':39:tail']);
  const body=servePlan(['render',...historyVideoArgs(a,file),'--frames','158','--audio','generate'],{prompt:'continue',livePreview:true});
  assert.deepEqual(body,{options:[],body:{prompt:'continue',extend:file+':39:tail',frames:158,audio:'generate',preview:'on'}});
});
test('Short or silent history and optional video-only carry do not require a soundtrack',()=>{
  for(const [frames,hasAudio,overlap] of [[5,true,5],[21,false,5],[22,true,22],[38,true,22],[124,false,22]]){
    const a=planVideoAction(request,{...source,frames,hasAudio});
    assert.equal(a.bridgeAudio,false);
    assert.equal(a.overlap,overlap);
    assert.equal(a.outputFrames,frames+119);
    assert.deepEqual(historyVideoArgs(a,'x.mp4'),['--extend','x.mp4:'+overlap+':tail:no-audio']);
  }
  const videoOnly=planVideoAction({...request,bridgeAudio:false,seconds:.1},source);
  assert.equal(videoOnly.overlap,22);
  assert.equal(videoOnly.added,17);
  assert.equal(planVideoAction({...request,seconds:31.5},source).added,748);
});
test('Dub keeps original length, sends a single local path per job and never requests a video preview',()=>{
  const a=planVideoAction({kind:'dub',source:'j'},{...source,frames:248});
  assert.equal(a.renderFrames,260);
  assert.equal(a.outputFrames,248);
  assert.deepEqual(historyVideoArgs(a,'original.mp4'),['--dub','original.mp4']);
  const plan=servePlan(['render','--dub','original.mp4','--audio','generate','--frames','260'],{prompt:'dialogue',livePreview:true});
  assert.deepEqual(plan,{options:[],body:{prompt:'dialogue',dub:'original.mp4',audio:'generate',frames:260}});
});
test('History actions isolate old conditioning and retain compatible sampling settings and uint64 seeds',()=>{
  const old={mode:'ref',model:'h3',seed:'18446744073709551615',steps:6,prompt:'next',extraLoras:[
    {file:'pika',strength:.75,method:'branch'},{file:'style',strength:.4,method:'fold'}],
    lora:'codec',method:'ref',codecLora:'codec',refTokens:'codec',first:'i',last:'f',keyframes:[{}],refs:['g'],
    performance:{spectral:'speed',qkvChunk:'off'},windows:{frames:90},chunked:true,windowPrompt:'old',
    requestedSeconds:5,upscale:'steppe',audio:'external',sound:'track',edit:{source:'other'},videoAction:{...request,renderFrames:9999}};
  const copy=structuredClone(old);
  const next=historyVideoShot(old,source);
  assert.deepEqual(old,copy);
  assert.equal(next.seed,old.seed);
  assert.equal(next.lora,'pika');
  assert.equal(next.strength,.75);
  assert.equal(next.extraLoras[0].file,'style');
  assert.deepEqual(next.performance,{spectral:'off',qkvChunk:'off'});
  assert.equal(next.audio,'generate');
  assert.equal(next.refTokens,'full');
  assert.deepEqual(next.refs,[]);
  assert.equal(next.videoAction.renderFrames,158);
  assert.equal(next.frames,243);
  for(const key of ['upscale','edit','sound','windows','chunked','codecLora','windowPrompt','requestedSeconds','keyframes'])assert.equal(next[key],undefined);
  assert.deepEqual(historyVideoShot(next,source),next);
});
test('The server recomputes video metadata and rejects invalid requests',()=>{
  for(const input of [{kind:'other'},{source:''},{seconds:0},{seconds:-1},{seconds:NaN},{seconds:Infinity}]){
    assert.throws(()=>planVideoAction({...request,...input},source));
  }
  assert.throws(()=>planVideoAction(request,{...source,frames:4}));
  assert.throws(()=>planVideoAction(request,{...source,width:0}));
});
test('Regular resident video previews are opt-in per request and exclude Steppe and still jobs',()=>{
  for(const [frames,shot,preview] of [[124,{livePreview:true},'on'],[1,{livePreview:true},undefined],
    [124,{livePreview:false},undefined],[124,{},undefined],[124,{livePreview:true,upscale:'steppe'},undefined]]){
    const plan=servePlan(['render','--frames',String(frames)],{prompt:'action',...shot});
    assert.equal(plan.body.preview,preview);
    assert.deepEqual(plan.options,[]);
  }
});

test('Authenticated resident preview: missing frame, retry, duplicate sequence and normal completion',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'tela-video-test-'));
  const out=path.join(dir,'render.mp4');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+xhYsAAAAASUVORK5CYII=','base64');
  const frames=[],errors=[];
  let reads=0,checks=0,removed=false;
  const server=http.createServer((req,res)=>{
    if(req.headers['x-api-key']!=='cpu-test')errors.push('missing authentication');
    if(req.method==='POST')return res.end(JSON.stringify({id:'vid_cpu',status:'in_progress',preview_available:true,preview_seq:1}));
    if(req.method==='DELETE'){removed=true;return res.end('{}');}
    if(req.url.endsWith('/preview')){
      if(++reads===1){res.writeHead(404);return res.end();}
      res.writeHead(200,{'content-type':'image/png','X-Tela-Preview-Seq':'2','X-Tela-Preview-Step':'2','X-Tela-Preview-Steps':'6'});
      return res.end(png);
    }
    if(req.url.endsWith('/content'))return res.end('mock-content');
    res.end(JSON.stringify({status:++checks>=3?'completed':'in_progress',preview_available:true,preview_seq:checks}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{server.closeAllConnections();server.close();await rm(out,{force:true});await rmdir(dir);});
  await renderVideoApi(server.address().port,{out,preview:'on'},AbortSignal.timeout(7000),()=>{},'cpu-test',p=>frames.push(p));
  assert.deepEqual(errors,[]);
  assert.equal(reads,2);
  assert.equal(removed,true);
  assert.deepEqual(frames,[{bytes:png,seq:2,step:2,steps:6}]);
  assert.equal(await readFile(out,'utf8'),'mock-content');
});

test('Per-shot HUD strips split Kitty packets, emits RGB as a PNG, and retains step logs',async()=>{
  const log=[],events=[],frames=[];
  const stream=new PassThrough();
  captureHud(stream,line=>log.push(line),event=>events.push(event),cliPreviewFilter(frame=>frames.push(frame)));
  const data=Buffer.alloc(3*64*24,0x8e);
  data[0]=253;
  const encoded=data.toString('base64');
  const first='\x1b_Ga=T,f=24,i=4242,p=1,s=64,v=24,c=30,r=10,C=1,q=2,m=1;'+encoded.slice(0,4096)+'\x1b\\';
  const last='\x1b_Gm=0;'+encoded.slice(4096)+'\x1b\\';
  const packet=first+last;
  const raw='step 1/4\n'+packet+packet+'\rstep 3/4\n\x1b_Ga=d,d=I,i=4242,q=2;\x1b\\';
  const ended=once(stream,'end');
  for(let i=0;i<raw.length;i+=37)stream.write(raw.slice(i,i+37));
  stream.end();
  await ended;
  assert.deepEqual(log,['studio_progress step 1/4','studio_progress step 3/4']);
  assert.equal(events.at(-1).current,3);
  assert.equal(frames.length,1);
  const png=frames[0].bytes;
  assert.equal(png.readUInt32BE(16),64);
  assert.equal(png.readUInt32BE(20),24);
  assert.equal(png.subarray(37,41).toString(),'IDAT');
  const rows=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  assert.equal(rows.length,(64*3+1)*24);
  assert.equal(rows[1],253);
  assert.equal(rows.at(-1),0x8e);
});

test('An incomplete or malformed terminal image cannot consume the next valid picture',()=>{
  const frames=[];
  const clean=cliPreviewFilter(frame=>frames.push(frame));
  assert.equal(clean('A\x1b_Ga=T,f=24,s=8192,v=3,m=0;1234\x1b\\B'),'AB');
  assert.equal(clean('X\x1b_Ga=T,f=24,s=1,v=1,m=0;AA\x1b\\Y'),'XY');
  assert.equal(clean('C\x1b_'),'C');
  assert.equal(clean('Ga=T,f=24,s=1,v=1,m=0;AAAA\x1b'),'');
  assert.equal(clean('\\D'),'D');
  assert.equal(frames.length,1);
});
