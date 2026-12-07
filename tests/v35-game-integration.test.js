import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {createChapterState} from '../v35/chapter01/state.js';
import {createCorridorState} from '../v35/chapter02/state.js';
import {createControlRoomState} from '../v35/chapter03/state.js';
import {readProgress,writeProgress} from '../v35/shared/progress.js';
import {readSettings,writeSettings,SETTINGS_KEY} from '../v35/shared/settings.js';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {buildArchitecture}=await import('../v35/chapter02/architecture.js');
const {createChapter02}=await import('../v35/chapter02/scene.js');
const {createChapter03}=await import('../v35/chapter03/scene.js');
const {createCCTV}=await import('../v35/chapter03/cctv.js');
const {createHorrorCameraMotion}=await import('../v35/shared/camera.js');
const runtimeUrl=new URL('../v35/chapter01/game.js',import.meta.url);
const source=readFileSync(runtimeUrl,'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('import.meta.url',JSON.stringify(runtimeUrl.href)).replace(/\bboot\(\);\s*$/,'');
const markup=readFileSync(new URL('../v35/chapter01/ui.html',import.meta.url),'utf8');
const furniture=JSON.parse(readFileSync(new URL('../v35/chapter01/models.json',import.meta.url),'utf8'));

async function fixture(checkpoint='control-enter',chapter=3){
  const values=new Map(),elements=new Map(),handlers=new Map(),calls=[];
  const storage={getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);}};
  if(checkpoint)writeProgress(storage,chapter,checkpoint);
  for(const match of markup.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)){
    const tag=match[0];elements.set(match[1],{id:match[1],type:tag.match(/\btype="([^"]+)"/)?.[1]||'',hidden:false,disabled:false,checked:tag.includes(' checked'),style:{},textContent:'',value:'',focus(){},querySelector(){return null;},querySelectorAll(){return [];}});
  }
  elements.get('dev-drag').checked=true;
  const document={hidden:false,pointerLockElement:null,getElementById:id=>elements.get(id)||null,addEventListener(name,fn){const list=handlers.get(name)||[];list.push(fn);handlers.set(name,list);},exitPointerLock(){this.pointerLockElement=null;}};
  elements.get('canvas').requestPointerLock=async()=>{document.pointerLockElement=elements.get('canvas');};
  const audio={status:{observerVoice:'test'},paused:false,setPaused(value){this.paused=value;}};
  for(const name of ['reset','setVolume','setZone','setAmbientMode','play','setListener','cancelHelp','cancelSpeech','update','beginCurtainReveal','startCityLoop','startHelpLoop','setSceneTension','silenceWithImpact'])audio[name]=(...args)=>calls.push({name,args});
  audio.unlock=async()=>true;audio.speakObserver=async()=>({});
  const context=vm.createContext({THREE,URL,URLSearchParams,performance,console,location:{search:'?dev=1'},innerWidth:1920,innerHeight:1080,devicePixelRatio:2,
    window:{localStorage:storage,addEventListener(){}},document,requestAnimationFrame(){return 1;},
    createChapterState,createCorridorState,createControlRoomState,readProgress,writeProgress,readSettings,writeSettings,createChapterAudio:()=>audio,
    buildArchitecture,createChapter02,createChapter03,createCCTV,createHorrorCameraMotion,furniture});
  vm.runInContext(source,context,{filename:'v35/chapter01/game.js'});
  vm.runInContext(`
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera();
    let testTarget=null;const testViewport=new THREE.Vector4(0,0,1920,1080),testScissor=testViewport.clone();let testScissorEnabled=false;
    renderer={autoClear:false,shadowMap:{enabled:true,needsUpdate:false,autoUpdate:false},info:{reset(){},render:{calls:0,triangles:0}},
      getRenderTarget:()=>testTarget,setRenderTarget:t=>{testTarget=t;},getViewport:v=>v.copy(testViewport),setViewport:v=>testViewport.copy(v),
      getScissor:v=>v.copy(testScissor),setScissor:v=>testScissor.copy(v),getScissorTest:()=>testScissorEnabled,setScissorTest:v=>{testScissorEnabled=v;},clear(){},render(){}};
    world=buildArchitecture(scene);colliders.push(...world.colliders,...furniture.flatMap(item=>(item.colliders||[item.collider]).filter(Boolean)));
    facility={group:new THREE.Group(),lights:[],ready:true,reset(){},setLightingActive(){},update(){},revealInstant(){},startReveal(){},diagnostics:{}};
    curtain={right:new THREE.Group(),open:false,amount:0,toggle(){this.open=!this.open;},update(){this.amount=this.open?1:0;return false;}};
    phone=new THREE.Group();facilityLightPose=[];
    cameraMotion=createHorrorCameraMotion(camera);
    corridor=createChapter02(scene,{ownControlRoom:false});controlRoom=createChapter03(scene);
    world.floorZones.push(...corridor.floorZones,...controlRoom.floorZones);colliders.push(...corridor.colliders,...controlRoom.colliders);
    pipeline={ao:{enabled:false},film:null,resolution:null,render(){},setFilm(value){this.film=value;},setAO(value){this.ao.enabled=value;},resize(width,height,ratio){return this.resolution={width,height,ratio};}};
    profiler={active:false,beforeFrame(){},afterFrame(){},stopCapture(){},summary(){return {};}};
    cctv=createCCTV({renderer,scene,screens:controlRoom.screens});controls();
    globalThis.testRuntime={startGame,toTitle,pause,capturePointer,closeDevice,setScreen,showDevice,frame,setCamera,updatePrompt,interact,restoreControl,processCorridorEvents,processControlEvents,canStand,savePrefs,story,controlStory,corridorStory,controlRoom,corridor,cctv,
      get snapshot(){return {activeChapter,running,currentScreen,entranceSealed,chapter3Stage:controlStory.stage,chapter3Time:controlStory.elapsed,stageTime:controlStory.stageTime,chapter3Paused:controlStory.paused,checkpoint:controlStory.checkpoint,feed:controlStory.feed,events:[...controlEventLog],target:interactable,position:camera.position.toArray(),quality:prefs.quality,shadows:renderer.shadowMap.enabled,film:pipeline.film,resolution:pipeline.resolution,fov:cameraMotion.describe().fov,breathing:cameraMotion.describe().breathing,cameraTime:cameraMotion.time,cameraFov:camera.fov,focusActive:cameraMotion.describe().focusPulseActive};},
      position(x,z){camera.position.set(x,1.47,z);},prepareCCTV:()=>cctv.prepare()
    };
  `,context);
  const runtime=context.testRuntime;await runtime.prepareCCTV();await runtime.startGame(!!checkpoint);
  let time=1000;runtime.frame(time);
  function advance(seconds){for(let i=0;i<Math.round(seconds*10);i++){time+=100;runtime.frame(time);}}
  function advanceAtHz(seconds,hz){for(let i=0;i<Math.round(seconds*hz);i++){time+=1000/hz;runtime.frame(time);}}
  function key(code){for(const fn of handlers.get('keydown')||[])fn({code,repeat:false,preventDefault(){}});}
  function aim(id){const positions={monitor:[-.95,1.47,-17.6],archive:[.95,1.47,-17.7],unlock:[0,1.47,-19.3]};runtime.setCamera(positions[id],runtime.controlRoom.anchors[id].toArray());advance(.1);runtime.updatePrompt();assert.equal(runtime.snapshot.target,id);}
  return {runtime,storage,values,elements,audio,calls,advance,advanceAtHz,key,aim};
}

test('V35 real controller transitions from Chapter 02 into playable Chapter 03 without ending the run',async()=>{
  const f=await fixture('control-open',2);f.runtime.position(0,-15.9);f.advance(.2);
  assert.equal(f.runtime.snapshot.activeChapter,3);assert.equal(f.runtime.snapshot.running,true);assert.equal(f.runtime.snapshot.currentScreen,null);
  assert.equal(readProgress(f.storage).chapter,3);assert.equal(readProgress(f.storage).checkpoint,'control-enter');
  f.advance(20);assert.equal(f.runtime.snapshot.currentScreen,null);assert.equal(f.runtime.snapshot.chapter3Stage,'enter');
});

test('Device overlays advance viewing clocks while movement is blocked; real pause freezes archive time',async()=>{
  const f=await fixture('control-enter');f.aim('monitor');f.key('KeyE');
  assert.equal(f.runtime.snapshot.currentScreen,'device-screen');assert.equal(f.runtime.snapshot.chapter3Paused,false);assert.equal(f.audio.paused,false);
  const position=f.runtime.snapshot.position;f.key('KeyW');f.advance(1);
  assert.equal(f.runtime.snapshot.position[0],position[0]);assert.equal(f.runtime.snapshot.position[2],position[2]);assert.equal(readProgress(f.storage).checkpoint,'monitor-viewed');
  f.elements.get('device-next').onclick();f.advance(.8);f.elements.get('device-next').onclick();f.advance(.8);
  assert.equal(f.runtime.snapshot.feed,'048');assert.equal(readProgress(f.storage).checkpoint,'feeds-seen');
  f.key('Escape');f.aim('archive');f.key('KeyE');assert.equal(f.runtime.snapshot.currentScreen,'archive-screen');
  f.advance(2);f.runtime.pause();const time=f.runtime.snapshot.stageTime;f.advance(20);
  assert.equal(f.runtime.snapshot.stageTime,time);assert.equal(f.audio.paused,true);
  f.runtime.setScreen('archive-screen');f.advance(5);assert.equal(readProgress(f.storage).checkpoint,'archive-viewed');
});

test('Closing and reopening an unfinished archive preserves its viewing progress and allows completion',async()=>{
  const f=await fixture('feeds-seen');f.aim('archive');f.key('KeyE');f.advance(2);
  const watched=f.runtime.snapshot.stageTime;f.key('Escape');f.advance(2);
  assert.equal(f.runtime.snapshot.currentScreen,null);assert.equal(f.runtime.snapshot.stageTime,watched);
  f.aim('archive');f.key('KeyE');assert.equal(f.runtime.snapshot.currentScreen,'archive-screen');
  assert.equal(f.runtime.snapshot.stageTime,watched,'Reopening must resume instead of restarting');
  f.advance(5);assert.equal(readProgress(f.storage).checkpoint,'archive-viewed');assert.equal(f.runtime.controlStory.canUnlock,true);
});

test('Continue restores Chapter 03 evidence and physical passage state at every checkpoint',async()=>{
  for(const cp of ['control-enter','monitor-viewed','feeds-seen','archive-viewed','passage-open']){
    const f=await fixture(cp);assert.equal(f.runtime.snapshot.activeChapter,3);assert.equal(f.runtime.snapshot.currentScreen,null);
    assert.equal(f.runtime.snapshot.entranceSealed,true);assert.equal(f.runtime.corridor.controlDoor.amount,0);
    assert.equal(f.runtime.controlRoom.exitDoor.amount>.85,cp==='passage-open');
    assert.equal(f.runtime.controlStory.canExit,cp==='passage-open');assert.equal(readProgress(f.storage).checkpoint,cp);
    if(cp==='archive-viewed')assert.equal(f.runtime.controlStory.canUnlock,true);
  }
});

test('Exit release does not disable live CCTV in the next campaign',async()=>{
  const f=await fixture('archive-viewed');f.aim('unlock');f.key('KeyE');assert.equal(f.runtime.cctv.diagnostics.renderTargets,0);
  f.runtime.toTitle();writeProgress(f.storage,3,'control-enter');await f.runtime.startGame(true);f.advance(.1);
  f.aim('monitor');f.key('KeyE');const captures=f.runtime.cctv.diagnostics.liveCaptures;f.advance(1);
  assert.ok(f.runtime.cctv.diagnostics.liveCaptures>captures,'A resumed campaign reactivates the one CCTV target');
});

test('Actual settings element IDs and handlers persist low/medium/high budgets and cinema controls',async()=>{
  const f=await fixture();
  for(const [quality,ratio] of [['low',.5],['medium',2/3],['high',1]]){
    const input=f.elements.get('quality');input.value=quality;input.oninput();
    assert.equal(f.runtime.snapshot.quality,quality);assert.ok(Math.abs(f.runtime.snapshot.resolution.ratio-ratio)<1e-8);
    assert.equal(f.runtime.snapshot.shadows,quality!=='low');assert.equal(JSON.parse(f.values.get(SETTINGS_KEY)).quality,quality);
  }
  f.elements.get('film').checked=false;f.elements.get('film').oninput();assert.equal(f.runtime.snapshot.film.enabled,false);
  f.elements.get('breathing').checked=false;f.elements.get('breathing').oninput();assert.equal(f.runtime.snapshot.breathing,false);
  f.elements.get('fov').value='54';f.elements.get('fov').oninput();assert.equal(f.runtime.snapshot.fov,54);
});

test('Actual controller collision predicate reaches each device and the final passage only after opening',async()=>{
  const f=await fixture('archive-viewed'),canStand=f.runtime.canStand;
  function route(start,end){
    const seen=new Set(['0,0']),queue=[[0,0]],step=.08;let cursor=0;
    assert.ok(canStand(...start),`Walkable start ${start}`);
    while(cursor<queue.length){const [ix,iz]=queue[cursor++],x=start[0]+ix*step,z=start[1]+iz*step;
      if(Math.hypot(x-end[0],z-end[1])<.10)return true;
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=ix+dx,nz=iz+dz,key=nx+','+nz;if(seen.has(key))continue;seen.add(key);if(canStand(start[0]+nx*step,start[1]+nz*step))queue.push([nx,nz]);}
    }return false;
  }
  for(const goal of [[-.95,-17.6],[.95,-17.7],[0,-19.3]])assert.ok(route([0,-16.6],goal),`Reachable device ${goal}`);
  assert.equal(route([0,-16.6],[0,-24.9]),false,'Closed exit has no wall bypass');
  f.aim('unlock');f.key('KeyE');f.advance(3);assert.ok(route([0,-16.6],[0,-24.9]),'Open passage joins the same collision world');
  assert.equal(canStand(.9,-23),false,'Narrow passage wall stays solid');
  f.runtime.position(0,-25);f.advance(.1);assert.equal(f.runtime.snapshot.currentScreen,'end-screen');
  assert.equal(readProgress(f.storage).checkpoint,'chapter03-complete');
});

test('The entrance closes at the same speed across frame rates and the unlock review pose is walkable',async()=>{
  const amounts=[];
  for(const hz of [30,60]){
    const f=await fixture('control-open',2);f.runtime.position(0,-16.6);f.advanceAtHz(1,hz);
    amounts.push(f.runtime.corridor.controlDoor.amount);assert.equal(f.runtime.snapshot.entranceSealed,true);
    f.elements.get('dev-unlock').onclick();const [x,,z]=f.runtime.snapshot.position;
    assert.ok(f.runtime.canStand(x,z),'Review teleport must not enter the desk collision volume');
    f.runtime.updatePrompt();assert.equal(f.runtime.snapshot.target,'unlock');
  }
  assert.ok(Math.abs(amounts[0]-amounts[1])<1e-7,'Door animation consumes elapsed time, not a constant amount per frame');
});

test('Reveal focus animates during the blocked-movement sequence instead of waiting for control to return',async()=>{
  const f=await fixture('window',1);f.runtime.setCamera([0,1.6,5.1],[0,1.4,5.6]);f.advance(.1);f.runtime.updatePrompt();
  assert.equal(f.runtime.snapshot.target,'curtain');f.key('KeyE');assert.equal(f.runtime.story.phase,'reveal');
  const time=f.runtime.snapshot.cameraTime,position=f.runtime.snapshot.position;f.key('KeyW');f.advance(13.1);
  assert.equal(f.runtime.story.phase,'reveal');assert.equal(f.runtime.snapshot.focusActive,true);
  assert.ok(f.runtime.snapshot.cameraFov<f.runtime.snapshot.fov,'The silence focus pulse already affects the reveal');
  assert.ok(Math.abs(f.runtime.snapshot.cameraTime-time-13.1)<1e-7,'Camera advances exactly once per active frame');
  assert.equal(f.runtime.snapshot.position[0],position[0]);assert.equal(f.runtime.snapshot.position[2],position[2]);
  f.advance(1.5);assert.equal(f.runtime.story.phase,'reveal');assert.equal(f.runtime.snapshot.focusActive,false,'Pulse ends before reveal movement unlock');
});

test('Archive focus animates inside the open device and camera updates do not double during ordinary play',async()=>{
  const f=await fixture('feeds-seen');let time=f.runtime.snapshot.cameraTime;f.advance(1);
  assert.ok(Math.abs(f.runtime.snapshot.cameraTime-time-1)<1e-7);
  f.aim('archive');f.key('KeyE');time=f.runtime.snapshot.cameraTime;f.advance(7);
  assert.equal(f.runtime.snapshot.currentScreen,'archive-screen');assert.equal(f.runtime.snapshot.focusActive,true);
  assert.ok(Math.abs(f.runtime.snapshot.cameraTime-time-7)<1e-7);
  f.advance(.7);assert.ok(f.runtime.snapshot.cameraFov<f.runtime.snapshot.fov);
  f.advance(.8);assert.equal(f.runtime.snapshot.focusActive,false);
  f.runtime.pause();time=f.runtime.snapshot.cameraTime;f.advance(3);assert.equal(f.runtime.snapshot.cameraTime,time);
});
