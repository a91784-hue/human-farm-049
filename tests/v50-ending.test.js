import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnding,ENDING_DURATION,ENDING_TITLE_DURATION,ENDING_BEATS,resolveEndingURL} from '../v50/shared/ending.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
class Element extends EventTarget{
  constructor(tag){super();this.tagName=tag.toUpperCase();this.className='';this.dataset={};this.children=[];this.attributes=new Map();this.hidden=false;this.parentElement=null;this.textContent='';}
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)||null;}removeAttribute(name){this.attributes.delete(name);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null;}
  focus(){this.focused=true;}click(){this.dispatchEvent(new Event('click'));}
}
class Video extends Element{
  constructor(){super('video');this.paused=true;this.currentTime=0;this.duration=10;this.playCalls=0;this.pauseCalls=0;this.volume=1;this.nextPlayError=null;}
  set src(value){this.setAttribute('src',value);}get src(){return this.getAttribute('src')||'';}
  load(){if(!this.src){this.paused=true;this.currentTime=0;}}
  play(){this.playCalls++;if(this.nextPlayError){const e=this.nextPlayError;this.nextPlayError=null;return Promise.reject(e);}this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;this.pauseCalls++;}
}
class Document extends EventTarget{
  constructor(){super();this.body=new Element('body');this.baseURI='https://game.example/playtest.html';this.hidden=false;this.defaultView=new EventTarget();this.videos=[];}
  createElement(tag){const result=tag==='video'?new Video():new Element(tag);if(tag==='video')this.videos.push(result);return result;}
  visibility(value){this.hidden=value;this.dispatchEvent(new Event('visibilitychange'));}
}
function fixture(options={}){
  const doc=new Document(),queue=new Map();let clock=0,serial=0;
  const ending=createEnding({document:doc,manifest:{url:'',...options.manifest},manifestURL:'https://game.example/v50/media/ending.json',now:()=>clock,
    requestFrame:fn=>{queue.set(++serial,fn);return serial;},cancelFrame:id=>queue.delete(id),...options});
  const frame=(ms=100)=>{clock+=ms;for(const [id,fn]of [...queue]){queue.delete(id);fn(clock);}};
  const advance=seconds=>{for(let i=0;i<Math.ceil(seconds*10);i++)frame();};
  const byClass=(cls,parent=ending.element)=>{if(parent.className===cls)return parent;for(const child of parent.children){const found=byClass(cls,child);if(found)return found;}return null;};
  return{doc,queue,ending,frame,advance,byClass};
}

test('fallback ending uses one host CCTV view, timed PA/silence, blackout/title and exactly one completion',async()=>{
  const f=fixture(),cues=[],done=[];const result=f.ending.play({onCue:name=>cues.push(name),onFinish:r=>done.push(r)});await flush();f.frame();
  assert.equal(ENDING_DURATION,12);assert.equal(f.ending.renderScene,true);assert.equal(f.doc.videos[0].src,'');assert.equal(f.doc.videos[0].playCalls,0);assert.equal(f.ending.diagnostics.renderTargets,0);
  f.advance(1.6);assert.deepEqual(cues,['ending-external','ending-observer']);f.advance(5);assert.equal(cues.at(-1),'ending-silence');
  f.advance(1.4);assert.equal(f.ending.renderScene,false);assert.equal(f.byClass('ending-blackout').hidden,false);f.advance(1.4);assert.equal(f.byClass('ending-title-card').hidden,false);
  assert.equal(f.byClass('ending-title').textContent,'인간 사육장');assert.equal(f.byClass('ending-motto').textContent,'절대 찾지 마십시오.');
  f.advance(3);assert.equal((await result).reason,'ended');assert.equal(done.length,1);assert.equal(f.queue.size,0);assert.equal(f.ending.element.hidden,true);
  assert.deepEqual(cues,ENDING_BEATS.filter(x=>x.cue).map(x=>x.cue));f.ending.cancel();assert.equal(done.length,1);f.ending.dispose();
});

test('manual pause, document hiding and title pause preserve timing without replaying cues',async()=>{
  const f=fixture(),cues=[],pauses=[];const result=f.ending.play({onCue:name=>cues.push(name),onPauseChange:value=>pauses.push(value)});await flush();f.frame();f.advance(3);
  const elapsed=f.ending.elapsed,count=cues.length;f.ending.pause();f.advance(20);assert.equal(f.ending.elapsed,elapsed);assert.equal(cues.length,count);
  f.doc.visibility(true);f.ending.resume();f.advance(4);assert.equal(f.ending.elapsed,elapsed);f.doc.visibility(false);f.frame();f.advance(6.4);
  assert.equal(f.ending.element.dataset.stage,'title');f.ending.pause();const atTitle=f.ending.elapsed;f.advance(20);assert.equal(f.ending.elapsed,atTitle);
  f.ending.resume();f.frame();f.advance(3);assert.equal((await result).reason,'ended');assert.deepEqual(pauses,[true,false,true,false]);f.ending.dispose();
});

test('real ending MP4 emits no substitute cues, unloads its only decoder, and then presents the authored title',async()=>{
  const f=fixture({manifest:{url:'ending.mp4',audio:true,volume:.35}}),cues=[],modes=[];const result=f.ending.play({onCue:id=>cues.push(id),onModeChange:mode=>modes.push(mode)});await flush();
  const video=f.doc.videos[0];assert.equal(video.src,'https://game.example/v50/media/ending.mp4');assert.equal(video.volume,.35);assert.equal(video.crossOrigin,'anonymous');assert.equal(video.loop,false);
  assert.equal(f.ending.renderScene,false);assert.equal(f.ending.diagnostics.activeDecoders,1);video.currentTime=10;f.frame();video.dispatchEvent(new Event('ended'));
  assert.equal(f.ending.mode,'title');assert.equal(video.src,'');assert.equal(video.paused,true);assert.equal(f.ending.diagnostics.activeDecoders,0);
  f.frame();f.advance(ENDING_TITLE_DURATION);assert.equal((await result).reason,'ended');assert.deepEqual(cues,[]);assert.deepEqual(modes,['video','title']);f.ending.dispose();
});

test('blocked autoplay exposes explicit play and fallback choices rather than trapping the ending',async()=>{
  const f=fixture({manifest:{url:'ending.mp4'}}),video=f.doc.videos[0];video.nextPlayError=Object.assign(new Error('Blocked'),{name:'NotAllowedError'});
  const first=f.ending.play();await flush();assert.equal(f.ending.paused,true);assert.equal(f.ending.element.dataset.status,'blocked');assert.equal(f.byClass('ending-fallback-button').hidden,false);
  f.advance(30);assert.equal(f.ending.active,true);f.byClass('ending-toggle').click();await flush();assert.equal(video.paused,false);assert.equal(f.ending.paused,false);f.ending.cancel();assert.equal((await first).reason,'cancelled');
  video.nextPlayError=Object.assign(new Error('Blocked'),{name:'NotAllowedError'});const second=f.ending.play();await flush();f.byClass('ending-fallback-button').click();
  assert.equal(f.ending.mode,'fallback');assert.equal(f.ending.paused,false);assert.equal(video.src,'');f.frame();f.advance(12);assert.equal((await second).reason,'ended');f.ending.dispose();
});

test('decode failure and stalls fall back once; oversized video is bounded and unsafe sources are rejected',async()=>{
  for(const source of ['javascript:alert(1)','file:///private/film.mp4','data:video/mp4;base64,AAAA','https://example.com/x\n.mp4'])assert.throws(()=>resolveEndingURL(source,'https://game.example/'));
  const f=fixture({manifest:{url:'missing.mp4',loadTimeoutMs:200,stallTimeoutMs:300}}),cues=[];const first=f.ending.play({onCue:x=>cues.push(x)});await flush();f.frame();f.advance(.4);
  assert.equal(f.ending.mode,'fallback');assert.equal(f.ending.diagnostics.fallbacks,1);assert.deepEqual(cues,['ending-external']);f.ending.cancel();await first;
  assert.throws(()=>f.ending.setSource('file:///x'));f.ending.setSource('ending.mp4');const second=f.ending.play();await flush();assert.throws(()=>f.ending.setSource(''),/엔딩/);
  f.doc.videos[0].currentTime=46;f.frame();assert.equal(f.ending.mode,'title');f.frame();f.advance(2.7);assert.equal((await second).reason,'ended');f.ending.dispose();
});

test('cancel, repeated play, pagehide and late manifest completion cannot finish an obsolete session',async()=>{
  let resolveManifest;const f=fixture({manifest:null,fetch:()=>new Promise(resolve=>{resolveManifest=resolve;})}),done=[];
  const old=f.ending.play({onFinish:()=>done.push('old')});f.ending.cancel();assert.equal((await old).reason,'cancelled');
  const current=f.ending.play({onFinish:()=>done.push('current')});resolveManifest({ok:true,json:async()=>({url:''})});await flush();f.frame();f.advance(12);assert.equal((await current).reason,'ended');assert.deepEqual(done,['current']);
  const hidden=f.ending.play({onFinish:()=>done.push('hidden')});await flush();f.doc.defaultView.dispatchEvent(new Event('pagehide'));assert.equal((await hidden).reason,'cancelled');
  const disposed=f.ending.play({onFinish:()=>done.push('disposed')});f.ending.dispose();assert.equal((await disposed).reason,'cancelled');assert.deepEqual(done,['current']);assert.equal(f.queue.size,0);assert.equal(f.doc.body.children.length,0);
});

test('an explicit inactive source override wins over a late manifest fetch',async()=>{
  let resolveManifest;const f=fixture({manifest:null,fetch:()=>new Promise(resolve=>{resolveManifest=resolve;})});
  const preparing=f.ending.prepare();f.ending.setSource('review.mp4',{audio:false});f.ending.setVolume(.2);
  resolveManifest({ok:true,json:async()=>({url:'old.mp4',audio:true,volume:.9})});await preparing;
  const result=f.ending.play();await flush();assert.equal(f.doc.videos[0].src,'https://game.example/v50/media/review.mp4');assert.equal(f.doc.videos[0].muted,true);assert.equal(f.doc.videos[0].volume,.2);
  f.ending.cancel();await result;f.ending.dispose();
});
