import test from 'node:test';
import assert from 'node:assert/strict';
import {createPrologue,PROLOGUE_DURATION,PROLOGUE_BEATS,prologueShotAt} from '../v60/shared/prologue.js';
import {createEnding,ENDING_DURATION,ENDING_TITLE_DURATION,ENDING_BEATS,endingShotAt} from '../v60/shared/ending.js';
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

function fixture(kind='prologue',options={}){
 const doc=new Document(),queue=new Map();let clock=0,serial=0;
 const player=(kind==='ending'?createEnding:createPrologue)({document:doc,manifest:{url:'',...options.manifest},manifestURL:'https://game.example/v60/media/'+kind+'.json',now:()=>clock,
  requestFrame:fn=>{queue.set(++serial,fn);return serial;},cancelFrame:id=>queue.delete(id),...options});
 const frame=(ms=100)=>{clock+=ms;for(const [id,fn]of [...queue]){queue.delete(id);fn(clock);}};
 const advance=seconds=>{for(let i=0;i<Math.ceil(seconds*10);i++)frame();};
 return {doc,queue,player,frame,advance};
}

test('V60 opening directs actual street, adult close-up, abduction, basement and title in thirty seconds',()=>{
 assert.equal(PROLOGUE_DURATION,30);
 assert.equal(prologueShotAt(0).zone,'street');assert.equal(prologueShotAt(7).id,'bird');assert.equal(prologueShotAt(13).id,'watched');
 assert.equal(prologueShotAt(18).render,false);assert.equal(prologueShotAt(22).zone,'room');assert.equal(prologueShotAt(27).render,false);
 for(let t=0;t<30;t+=.1){const s=prologueShotAt(t);if(s.render){assert.equal(s.position.length,3);assert.ok([...s.position,...s.target,s.fov].every(Number.isFinite));}}
 assert.notDeepEqual(prologueShotAt(1).position,prologueShotAt(4).position);
 assert.deepEqual(PROLOGUE_BEATS.filter(b=>b.line&&!['title'].includes(b.id)).map(b=>b.line),['비둘기 새끼를 본 적이 있나요?','저는 그게 궁금했을 뿐입니다.','그날부터 이상한 일이 생겼습니다.','049번. 확인.']);
});

test('V60 built-in opening emits bounded shots and speech cues once, pauses and finishes without a video file',async()=>{
 const f=fixture(),shots=[],cues=[],finished=[];const done=f.player.play({onShot:s=>shots.push(s),onCue:c=>cues.push(c),onFinish:r=>finished.push(r)});await flush();f.frame();
 assert.equal(f.player.renderScene,true);assert.equal(f.player.diagnostics.temporary,false);assert.equal(f.doc.videos[0].playCalls,0);
 f.advance(12);const time=f.player.elapsed,count=shots.length;f.player.pause();f.advance(10);assert.equal(f.player.elapsed,time);assert.equal(shots.length,count);
 f.player.resume();f.frame();f.advance(6.1);assert.equal(f.player.renderScene,false);f.advance(3);assert.equal(f.player.shot.zone,'room');assert.equal(f.player.renderScene,true);
 f.advance(10);assert.equal((await done).reason,'ended');assert.equal(finished.length,1);assert.equal(f.queue.size,0);
 assert.deepEqual(cues,PROLOGUE_BEATS.filter(b=>b.cue).map(b=>b.cue));f.player.dispose();
});

test('V60 opening skip and cancelled asynchronous preparation cannot emit later camera cuts or overwrite source',async()=>{
 let finishFetch;const f=fixture('prologue',{manifest:null,fetch:()=>new Promise(resolve=>{finishFetch=resolve;})}),shots=[];
 const old=f.player.play({onShot:s=>shots.push(s)});f.player.skip();assert.equal((await old).reason,'skipped');
 f.player.setSource('replacement.mp4');finishFetch({ok:true,json:async()=>({url:'stale.mp4'})});await flush();
 assert.ok(f.player.source.endsWith('replacement.mp4'));assert.equal(shots.length,0);assert.equal(f.player.active,false);f.player.dispose();
});

test('V60 explicit MP4 opening suppresses built-in scene and duplicate speech, then releases decoder on skip',async()=>{
 const f=fixture('prologue',{manifest:{url:'prologue.mp4'}}),shots=[],cues=[];const done=f.player.play({onShot:s=>shots.push(s),onCue:c=>cues.push(c)});await flush();
 assert.equal(f.player.mode,'video');assert.equal(f.player.renderScene,false);f.advance(3);assert.deepEqual(shots,[]);assert.deepEqual(cues,[]);
 f.player.skip();assert.equal((await done).reason,'skipped');assert.equal(f.doc.videos[0].src,'');assert.equal(f.doc.videos[0].paused,true);f.player.dispose();
});

test('V60 ending keeps the close stare, leaves full PA duration, then blackouts before motto and title',async()=>{
 const f=fixture('ending'),cues=[],shots=[];const done=f.player.play({onCue:c=>cues.push(c),onShot:s=>shots.push(s)});await flush();f.frame();
 assert.equal(endingShotAt(0).id,'near');assert.equal(f.player.renderScene,true);assert.equal(cues.length,0);
 f.advance(3.3);assert.equal(shots.at(-1).id,'external');assert.deepEqual(cues,['ending-external','ending-observer']);
 const observer=ENDING_BEATS.find(b=>b.id==='observer'),silence=ENDING_BEATS.find(b=>b.id==='silence');assert.ok(silence.at-observer.at>=5.2,'full 5.057s PA must not be cut');
 f.advance(6);assert.equal(f.player.renderScene,false);assert.equal(f.player.element.dataset.stage,'blackout');f.advance(.8);assert.equal(f.player.element.dataset.stage,'motto');
 f.player.pause();const time=f.player.elapsed;f.advance(4);assert.equal(f.player.elapsed,time);f.player.resume();f.frame();f.advance(1.8);assert.equal(f.player.element.dataset.stage,'title');
 f.advance(4);assert.equal((await done).reason,'ended');assert.equal(f.queue.size,0);assert.equal(f.player.diagnostics.temporary,false);f.player.dispose();
});

test('V60 ending video override still appends motto and title, and cancelled shots never resume',async()=>{
 const f=fixture('ending',{manifest:{url:'ending.mp4'}}),shots=[];const done=f.player.play({onShot:s=>shots.push(s)});await flush();
 assert.equal(f.player.renderScene,false);f.doc.videos[0].dispatchEvent(new Event('ended'));assert.equal(f.player.element.dataset.stage,'motto');
 f.frame();f.advance(2);assert.equal(f.player.element.dataset.stage,'title');f.advance(ENDING_TITLE_DURATION);assert.equal((await done).reason,'ended');assert.equal(shots.length,0);
 f.player.setSource('');const old=f.player.play({onShot:s=>shots.push(s)});await flush();f.frame();f.player.cancel();const count=shots.length;f.advance(30);assert.equal(shots.length,count);assert.equal((await old).reason,'cancelled');f.player.dispose();
});
