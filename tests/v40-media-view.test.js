import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('../tools/node-import-map.mjs',import.meta.url);
const {createMediaView}=await import('../v40/shared/media-view.js');

test('terminal controls retain their DOM attachment across rendered frames so pointer clicks survive',()=>{
  class Element {
    constructor(){this.dataset={};this.children=[];this.parentElement=null;this.inserts=0;this.listeners={};}
    append(node){node.parentElement=this;this.children.push(node);}
    prepend(node){this.append(node);}
    insertBefore(node){node.parentElement=this;this.inserts++;}
    querySelector(){return this.copy;}
    addEventListener(name,callback){this.listeners[name]=callback;}
    remove(){this.parentElement=null;}
  }
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  const actions=new Element();actions.append(get('video-play'));actions.append(get('video-pause'));
  const doc={getElementById:get,createElement:()=>new Element()};
  let playing=true,visibleUpdates=0;
  const video=new Element(),info=()=>({hasFrame:true,sourceConfigured:true,currentTime:2,playing,requestedPlaying:playing,state:playing?'playing':'paused'});
  const feeds={getStatus:info,getVideoElement:()=>video,play(){playing=true;},pause(){playing=false;},setVisible(){visibleUpdates++;},update(){},pauseAll(){}};
  const cctv={videoFeeds:feeds,selected:'049',getVideoElement:()=>video,getDisplayStamp:()=> '2026.12.07 06:49:20'};
  const view=createMediaView({cctv,farm:null,camera:null,document:doc});
  for(let i=0;i<100;i++)view.update({activeChapter:3,running:true,currentScreen:'device-screen'});
  assert.equal(get('device-screen').inserts,3,'video/status/actions attach once, not every frame');
  assert.equal(visibleUpdates,0,'CH03 keeps ownership of its decoder pool');
  get('video-pause').listeners.click();
  for(let i=0;i<30;i++)view.update({activeChapter:3,running:true,currentScreen:'device-screen'});
  assert.equal(playing,false);assert.equal(get('video-play').disabled,false);
  assert.equal(get('device-screen').inserts,3);
  view.update({activeChapter:3,running:true,currentScreen:'archive-screen'});
  assert.equal(get('archive-screen').inserts,3);assert.equal(view.archiveAdvancing(),false);
  get('video-play').listeners.click();assert.equal(view.archiveAdvancing(),true);
  view.dispose();
});
