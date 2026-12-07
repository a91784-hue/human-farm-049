import test from 'node:test';
import assert from 'node:assert/strict';
import {createPrologue,PROLOGUE_DURATION,PROLOGUE_BEATS,prologueBeatAt,resolvePrologueURL} from '../v45/shared/prologue.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));

class Element extends EventTarget{
  constructor(tag){super();this.tagName=tag.toUpperCase();this.className='';this.dataset={};this.children=[];this.attributes=new Map();this.hidden=false;this.parentElement=null;this.textContent='';}
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  getAttribute(name){return this.attributes.get(name)||null;}
  removeAttribute(name){this.attributes.delete(name);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(child=>child!==this);this.parentElement=null;}
  focus(){this.focused=true;}
  click(){this.dispatchEvent(new Event('click'));}
}
class Video extends Element{
  constructor(){super('video');this.paused=true;this.currentTime=0;this.duration=36;this.playCalls=0;this.pauseCalls=0;this.autoplay=false;this.volume=1;this.nextPlayError=null;}
  set src(value){this.setAttribute('src',value);}
  get src(){return this.getAttribute('src')||'';}
  load(){if(!this.src){this.paused=true;this.currentTime=0;}}
  play(){this.playCalls++;if(this.nextPlayError){const error=this.nextPlayError;this.nextPlayError=null;return Promise.reject(error);}this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;this.pauseCalls++;}
}
class Document extends EventTarget{
  constructor(){super();this.body=new Element('body');this.baseURI='https://game.example/directing.html';this.hidden=false;this.defaultView=new EventTarget();this.videos=[];}
  createElement(tag){const result=tag==='video'?new Video():new Element(tag);if(tag==='video')this.videos.push(result);return result;}
  visibility(hidden){this.hidden=hidden;this.dispatchEvent(new Event('visibilitychange'));}
}
function fixture(options={}){
  const doc=new Document(),queue=new Map();let time=0,serial=0;
  const controller=createPrologue({document:doc,manifest:{url:'',...options.manifest},manifestURL:'https://game.example/v45/media/prologue.json',
    now:()=>time,requestFrame:callback=>{queue.set(++serial,callback);return serial;},cancelFrame:id=>queue.delete(id),...options});
  const frame=(ms=100)=>{time+=ms;for(const [id,callback]of[...queue]){queue.delete(id);callback(time);}};
  const advance=(seconds,step=.1)=>{for(let i=0;i<Math.ceil(seconds/step);i++)frame(step*1000);};
  const byClass=(name,parent=controller.element)=>{if(parent.className===name)return parent;for(const child of parent.children){const found=byClass(name,child);if(found)return found;}return null;};
  return {doc,controller,frame,advance,queue,byClass};
}

test('temporary prologue hooks immediately, establishes captivity before30s, and ends exactlyonce at36s',async()=>{
  assert.equal(PROLOGUE_DURATION,36);assert.match(PROLOGUE_BEATS[0].line,/비둘기 새끼/);
  assert.equal(prologueBeatAt(23).id,'register');assert.match(prologueBeatAt(23).line,/049/);assert.match(prologueBeatAt(23).line,/출입 통제/);
  const f=fixture(),cues=[],finished=[];const result=f.controller.play({stillURL:'data:image/jpeg;base64,fixture',onCue:cue=>cues.push(cue),onFinish:value=>finished.push(value)});
  await flush();f.frame();f.advance(23.1);
  assert.equal(f.controller.element.dataset.stage,'register');assert.equal(f.byClass('prologue-cctv').hidden,false);
  f.advance(13);assert.equal((await result).reason,'ended');assert.equal(finished.length,1);assert.equal(finished[0].elapsed,36);
  assert.deepEqual(cues,PROLOGUE_BEATS.filter(beat=>beat.cue).map(beat=>beat.cue));
  assert.equal(f.queue.size,0);assert.equal(f.controller.element.hidden,true);assert.equal(f.controller.skip(),false);assert.equal(finished.length,1);f.controller.dispose();
});

test('manual and document pause freeze memory timeline and do not replay completed cues',async()=>{
  const f=fixture(),cues=[],pauses=[];const result=f.controller.play({onCue:cue=>cues.push(cue),onPauseChange:value=>pauses.push(value)});
  await flush();f.frame();f.advance(10);const elapsed=f.controller.elapsed,count=cues.length;
  f.controller.pause();f.advance(40);assert.equal(f.controller.elapsed,elapsed);assert.equal(cues.length,count);
  f.doc.visibility(true);f.controller.resume();f.advance(5);assert.equal(f.controller.elapsed,elapsed);
  f.doc.visibility(false);f.frame();f.advance(2);assert.ok(f.controller.elapsed>elapsed);assert.equal(cues.length,count);
  assert.deepEqual(pauses,[true,false]);f.controller.skip();assert.equal((await result).reason,'skipped');f.controller.dispose();
});

test('skip, cancel, repeated starts and late manifest resolution cannot hand control to an expired run',async()=>{
  let resolveManifest;const fetcher=()=>new Promise(resolve=>{resolveManifest=resolve;});
  const f=fixture({manifest:null,fetch:fetcher}),finished=[];
  const old=f.controller.play({onFinish:value=>finished.push(['old',value])});assert.equal(f.controller.cancel(),true);assert.equal((await old).reason,'cancelled');
  const current=f.controller.play({onFinish:value=>finished.push(['current',value])});
  resolveManifest({ok:true,json:async()=>({url:''})});await flush();f.frame();f.advance(1);f.controller.skip();f.controller.skip();
  assert.equal((await current).reason,'skipped');assert.equal(finished.length,1);assert.equal(finished[0][0],'current');
  const pending=f.controller.play({onFinish:()=>finished.push(['disposed'])});await flush();f.controller.dispose();assert.equal((await pending).reason,'cancelled');
  assert.equal(finished.length,1);assert.equal(f.queue.size,0);assert.equal(f.doc.body.children.length,0);
});

test('real video mode never emits temporary cues and safely handles end, blocked autoplay and user retry',async()=>{
  const f=fixture({manifest:{url:'./prologue.mp4',audio:true,volume:.4}}),cues=[];
  const result=f.controller.play({onCue:cue=>cues.push(cue)});await flush();const video=f.doc.videos[0];
  assert.equal(f.controller.mode,'video');assert.equal(video.src,'https://game.example/v45/media/prologue.mp4');assert.equal(video.volume,.4);assert.equal(video.crossOrigin,'anonymous');assert.equal(video.loop,false);
  video.currentTime=12;f.frame();assert.equal(f.controller.elapsed,12);f.controller.pause();assert.equal(video.paused,true);f.controller.resume();await flush();assert.equal(video.paused,false);
  video.dispatchEvent(new Event('ended'));assert.equal((await result).reason,'ended');assert.deepEqual(cues,[]);assert.equal(video.src,'');assert.equal(video.paused,true);
  video.nextPlayError=Object.assign(new Error('Blocked'),{name:'NotAllowedError'});
  const retry=f.controller.play();await flush();assert.equal(f.controller.element.dataset.status,'blocked');assert.equal(f.byClass('prologue-toggle').textContent,'영상 재생');
  f.byClass('prologue-toggle').click();await flush();assert.equal(video.paused,false);f.controller.skip();assert.equal((await retry).reason,'skipped');f.controller.dispose();
});

test('bad source and stalled media fall back without hanging; source replacement is safe between runs',async()=>{
  for(const value of ['javascript:alert(1)','file:///private/movie.mp4','data:video/mp4;base64,AAAA','https://example/x\n.mp4'])assert.throws(()=>resolvePrologueURL(value,'https://game.example/'));
  const f=fixture({manifest:{url:'./missing.mp4',stallTimeoutMs:500,loadTimeoutMs:300}});
  const first=f.controller.play();await flush();assert.throws(()=>f.controller.setSource('./new.mp4'),/프롤로그/);
  f.frame();f.advance(.6);assert.equal(f.controller.mode,'fallback');assert.equal(f.controller.diagnostics.fallbacks,1);f.controller.skip();await first;
  assert.equal(f.controller.setSource(''),'');const second=f.controller.play();await flush();assert.equal(f.controller.mode,'fallback');f.controller.cancel();await second;
  f.controller.setSource('https://media.example/clip.mp4');const third=f.controller.play();await flush();f.doc.videos[0].currentTime=8;f.doc.videos[0].dispatchEvent(new Event('error'));
  assert.equal(f.controller.mode,'fallback');assert.equal(f.controller.elapsed,8);f.controller.skip();await third;f.controller.dispose();
});
