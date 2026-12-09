import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('../tools/node-import-map.mjs',import.meta.url);
const {createMediaView}=await import('../v60/shared/media-view.js');

function fixture({native=true}={}){
  class Element {
    constructor(){this.dataset={};this.children=[];this.parentElement=null;this.inserts=0;this.listeners={};this.hidden=false;this.src='';}
    append(node){node.parentElement=this;this.children.push(node);}
    prepend(node){this.append(node);}
    insertBefore(node){node.parentElement=this;this.children.push(node);this.inserts++;}
    querySelector(){return this.copy;}
    addEventListener(name,callback){this.listeners[name]=callback;}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(node=>node!==this);this.parentElement=null;}
  }
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  const actions=new Element();actions.append(get('video-play'));actions.append(get('video-pause'));
  const doc={getElementById:get,createElement:()=>new Element()};
  let playing=true,visibleUpdates=0,playCalls=0,pauseCalls=0;
  const video=new Element(),externalInfo=()=>({hasFrame:!native,sourceConfigured:!native,currentTime:2,playing,requestedPlaying:playing,state:native?'empty':playing?'playing':'paused'});
  const info=()=>native?{...externalInfo(),native:true,state:'built-in-3d',hasFrame:true}:externalInfo();
  const feeds={getStatus:externalInfo,getVideoElement:()=>native?null:video,play(){throw new Error('native controls must go through CCTV owner');},pause(){throw new Error('native controls must go through CCTV owner');},setVisible(){visibleUpdates++;},update(){},pauseAll(){}};
  const cctv={videoFeeds:feeds,selected:'049',getVideoElement:()=>native?null:video,getVideoStatus:info,
    playVideo(){playCalls++;playing=true;},pauseVideo(){pauseCalls++;playing=false;},getDisplayStamp:()=> '2026.12.07 06:49:20'};
  const view=createMediaView({cctv,farm:null,camera:null,document:doc});
  const update=screen=>view.update({activeChapter:3,running:true,currentScreen:screen||'device-screen'});
  return {view,get,video,update,setNative(value){native=value;},get visibleUpdates(){return visibleUpdates;},get playCalls(){return playCalls;},get pauseCalls(){return pauseCalls;}};
}

test('V60 native CCTV overlay reveals the actual monitor and pause stops archive inspection progress',()=>{
  const f=fixture();f.get('device-image').src='old-still.jpg';f.get('archive-image').src='old-archive.jpg';
  for(let i=0;i<100;i++)f.update();
  assert.equal(f.get('device-screen').inserts,3,'controls remain attached so pointer clicks survive frames');
  assert.equal(f.visibleUpdates,0,'CH03 retains decoder ownership');
  assert.equal(f.get('device-screen').dataset.presentation,'native-monitor');
  assert.equal(f.get('device-image').hidden,true,'no stale screenshot obscures the physical 3D feed');
  assert.equal(f.get('device-screen').children.find(node=>node.className==='external-video-shell').hidden,true);
  assert.equal(f.get('video-pause').hidden,false);assert.equal(f.get('video-play').hidden,false);
  f.get('video-pause').listeners.click();f.update();assert.equal(f.pauseCalls,1);
  assert.equal(f.get('video-play').disabled,false);assert.equal(f.view.archiveAdvancing(),false);
  f.update('archive-screen');assert.equal(f.get('archive-image').hidden,true);assert.equal(f.get('archive-screen').inserts,3);
  f.get('video-play').listeners.click();f.update('archive-screen');assert.equal(f.playCalls,1);assert.equal(f.view.archiveAdvancing(),true);
  assert.doesNotMatch(f.get('media-preview-status').textContent,/미연결|정지 화면|임시/);
  f.view.dispose();f.get('video-play').listeners.click();assert.equal(f.playCalls,1,'disposed UI cannot restart playback');
});

test('V60 optional video shares its element, then cleanly hands presentation back to the 3D monitor',()=>{
  const f=fixture({native:false});f.get('device-image').src='old-still.jpg';f.update();
  const shell=f.get('device-screen').children.find(node=>node.className==='external-video-shell');
  assert.equal(shell.hidden,false);assert.equal(f.video.parentElement,shell);assert.equal(f.get('device-image').hidden,true);
  f.get('video-pause').listeners.click();f.update();assert.equal(f.pauseCalls,1);assert.equal(f.get('video-play').disabled,false);
  assert.equal(f.view.archiveAdvancing(),false);
  f.setNative(true);f.update();assert.equal(f.video.parentElement,null);assert.equal(shell.hidden,true);assert.equal(f.get('device-image').hidden,true);
  assert.equal(f.get('device-screen').dataset.presentation,'native-monitor');f.view.dispose();
});
