import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {createChapterState,WAKE_DURATION} from '../v45/chapter01/state.js';
import {createCorridorState} from '../v45/chapter02/state.js';
import {createControlRoomState} from '../v45/chapter03/state.js';
import {createFarmState,FARM_ANCHORS} from '../v45/chapter04/state.js';
import {createContainmentThreat} from '../v45/chapter04/threat.js';
import {createNarrativeDirector} from '../v45/shared/director.js';
import {readProgress,writeProgress} from '../v45/shared/progress.js';
import {readSettings,writeSettings} from '../v45/shared/settings.js';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createHorrorCameraMotion}=await import('../v45/shared/camera.js');
const runtimeUrl=new URL('../v45/chapter01/game.js',import.meta.url);
const source=readFileSync(runtimeUrl,'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('import.meta.url',JSON.stringify(runtimeUrl.href)).replace(/^boot\(\);\r?$/m,'');
const markup=readFileSync(new URL('../v45/chapter01/ui.html',import.meta.url),'utf8');

// Execute the actual host and real chapter/director/threat controllers. Only
// WebGL, DOM, media and scene presentation are adapters; no production logic is
// copied into the fixture. Geometry/cover layout have their own scene tests.
function fixture(checkpoint=null,chapter=1){
  const values=new Map(),elements=new Map(),handlers=new Map(),windowHandlers=new Map(),calls=[],writes=[];
  const storage={getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push({key,value});}};
  if(checkpoint)writeProgress(storage,chapter,checkpoint);writes.length=0;
  for(const match of markup.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)){
    const tag=match[0];elements.set(match[1],{id:match[1],type:tag.match(/\btype="([^"]+)"/)?.[1]||'',hidden:false,disabled:false,checked:tag.includes(' checked'),dataset:{},style:{},textContent:'',value:'',focus(){},querySelector(){return null;},querySelectorAll(){return [];}});
  }
  elements.get('dev-drag').checked=true;
  const document={hidden:false,pointerLockElement:null,getElementById:id=>elements.get(id)||null,addEventListener(name,fn){const list=handlers.get(name)||[];list.push(fn);handlers.set(name,list);},exitPointerLock(){this.pointerLockElement=null;}};
  elements.get('canvas').requestPointerLock=async()=>{document.pointerLockElement=elements.get('canvas');};
  const audio={status:{observerVoice:'test'},paused:false,setPaused(value){this.paused=value;},unlock:async()=>true};
  for(const name of ['reset','setVolume','setZone','setAmbientMode','play','setListener','cancelHelp','cancelSpeech','update','beginCurtainReveal','startCityLoop','startHelpLoop','setSceneTension','silenceWithImpact','setMachineryLevel','silenceBlackout','beginPrologue','stopPrologue'])audio[name]=(...args)=>calls.push({name,args});
  audio.speakLine=async(id,{text,onCaption})=>{calls.push({name:'speakLine',args:[id,text]});onCaption(text);};
  for(const name of ['speakObserver','speakFeeding','speakDeviation'])audio[name]=async()=>({});
  const prologue={active:false,paused:false,sessions:[],setVolume(){},pause(){this.paused=true;},play(options){
    this.active=true;let resolve;const promise=new Promise(done=>resolve=done);
    const session={options,settled:false,finish:reason=>{if(session.settled)return;session.settled=true;this.active=false;resolve({reason});}};
    this.sessions.push(session);return promise;
  },cancel(){if(this.active)this.sessions.at(-1).finish('cancelled');},finish(reason='ended'){this.sessions.at(-1).finish(reason);}};
  const counters={starts:0,renders:0};
  function door(){return {group:new THREE.Group(),amount:0,open:false,reset(){this.amount=0;this.open=false;},setOpen(value){this.open=value;},update(){this.amount=Number(this.open);return false;}};}
  const world={group:new THREE.Group(),lights:[],lighting:{fixtures:{}},floorZones:[{minX:-10,maxX:20,minZ:-60,maxZ:7}],floorHeightAt:(x,z)=>z<0?-.13:0,door:door()};
  const corridor={group:new THREE.Group(),controlDoor:door(),anchors:{door048:new THREE.Vector3(-1.06,1.2,-4.15),controlDoor:new THREE.Vector3(0,1,-15.2),cctv:new THREE.Vector3(-.86,2.24,-9.15)},bird:{setStage(){},arrived:false},diagnostics:{},reset(){this.controlDoor.reset();},setActive(){},setCCTVTracking(){},blackout(){},update(){},setNarrativeBeat(){},try048(){}};
  const controlRoom={group:new THREE.Group(),passage:new THREE.Group(),exitDoor:door(),anchors:{monitor:new THREE.Vector3(-1.42,1.12,-18.94),archive:new THREE.Vector3(1.35,.84,-18.88),unlock:new THREE.Vector3(.83,1.13,-20.09),exit:new THREE.Vector3(0,1,-22)},diagnostics:{},reset(){this.exitDoor.reset();},setActive(){},setRecordStatus({unlocked}){this.exitDoor.setOpen(unlocked);},setNarrativeBeat(){},setFeed(){},update(){}};
  const farm={group:new THREE.Group(),anchors:Object.fromEntries(Object.entries(FARM_ANCHORS).map(([name,p])=>[name,new THREE.Vector3(...p)])),revealDoor:door(),blockDoor:door(),exitDoor:door(),diagnostics:{},emergency:false,
    reset(){this.revealDoor.reset();this.blockDoor.reset();this.exitDoor.reset();this.emergency=false;},setActive(){},startFeeding(){},startConditioning(){},startAlarm(){},setEmergency(value){this.emergency=value;},openEscape(){this.exitDoor.setOpen(true);},setNarrativeBeat(){},updateVisibility(){},update(){this.revealDoor.update();this.blockDoor.update();this.exitDoor.update();}};
  const flashlight={enabled:false,diagnostics:{},reset(){this.enabled=false;},setActive(){},setEnabled(value){this.enabled=value;},toggle(){this.enabled=!this.enabled;},update(){}};
  const context=vm.createContext({THREE,URL,URLSearchParams,performance,console,location:{search:'?dev=1'},innerWidth:1920,innerHeight:1080,devicePixelRatio:1,
    window:{localStorage:storage,addEventListener(name,fn){const list=windowHandlers.get(name)||[];list.push(fn);windowHandlers.set(name,list);}},document,requestAnimationFrame(){return 1;},
    createChapterState,WAKE_DURATION,createCorridorState,createControlRoomState,createFarmState,createContainmentThreat,createNarrativeDirector,readProgress,writeProgress,readSettings,writeSettings,createChapterAudio:()=>audio,createHorrorCameraMotion,
    adapters:{world,corridor,controlRoom,farm,flashlight,prologue,counters}});
  vm.runInContext(source,context,{filename:'v45/chapter01/game.js'});
  vm.runInContext(`
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(56);
    renderer={shadowMap:{enabled:true,needsUpdate:false},info:{reset(){},render:{calls:0,triangles:0}}};
    ({world,corridor,controlRoom,farm,flashlight,prologue}=adapters);
    facility={group:new THREE.Group(),lights:[],ready:true,reset(){},setLightingActive(){},update(){},revealInstant(){},startReveal(){},diagnostics:{}};
    curtain={right:new THREE.Group(),open:false,amount:0,toggle(){this.open=!this.open;},update(){this.amount=this.open?1:0;return false;}};
    phone=new THREE.Group();facilityLightPose=[];cameraMotion=createHorrorCameraMotion(camera);
    pipeline={ao:{enabled:false},render(){adapters.counters.renders++;},setFilm(){},setAO(){},resize(){return {};}};
    profiler={active:false,beforeFrame(){},afterFrame(){},stopCapture(){},summary(){return {};}};
    cctv={diagnostics:{},videoFeeds:{diagnostics:{},pauseAll(){}},getStillURL:feed=>'/still-'+feed+'.webp',resume(){},release(){},setFeed(){},update(){}};
    const originalStart=story.start;story.start=()=>{adapters.counters.starts++;originalStart();};
    controls();
    globalThis.testRuntime={startGame,toTitle,pause,setScreen,setCamera,updatePrompt,interact,frame,retryContainment,story,farmStory,threat,
      syncFarmPose(){farmStory.update(.001,{position:camera.position.toArray(),flashlightOn:flashlight.enabled});},
      get snapshot(){return {running,currentScreen,activeChapter,reviewSession,target:interactable,position:camera.position.toArray(),phase:story.phase,elapsed:story.elapsed,stageTime:story.stageTime,
        farmStage:farmStory.stage,farmElapsed:farmStory.elapsed,escapeOpen:farmStory.escapeOpen,blackout:farmStory.blackout,flashlight:flashlight.enabled,emergency:farm.emergency,gateOpen:farm.exitDoor.open,barrierOpen:farm.blockDoor.open,
        threat:threat.diagnostics,keys:[...keys],directionPending:director.pending};}
    };
  `,context);
  const runtime=context.testRuntime;let time=1000;runtime.frame(time);
  function advance(seconds){for(let i=0;i<Math.round(seconds*10);i++){time+=100;runtime.frame(time);}}
  function key(code){for(const fn of handlers.get('keydown')||[])fn({code,repeat:false,preventDefault(){}});}
  function windowEvent(name,event){for(const fn of windowHandlers.get(name)||[])fn(event);}
  return {runtime,storage,values,writes,elements,audio,calls,prologue,counters,advance,key,windowEvent};
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};

for(const reason of ['ended','skipped'])test(`V45 ${reason} prologue hands off to one eight-second wake and then free movement`,async()=>{
  const f=fixture(),starting=f.runtime.startGame();await flush();
  assert.equal(f.prologue.active,true);assert.equal(f.runtime.snapshot.running,false);
  assert.equal(f.prologue.sessions[0].options.stillURL,'/still-archive049.webp','Registration uses the previous record, not a still stamped with the current waking time');
  const renderCount=f.counters.renders;f.key('KeyW');f.advance(5);
  assert.equal(f.counters.renders,renderCount,'A full scene is not rendered behind the intro');
  assert.equal(f.runtime.story.elapsed,0);assert.equal(f.counters.starts,0);assert.equal(f.writes.length,0);
  assert.equal(f.runtime.snapshot.keys.length,0,'Intro keystrokes cannot carry movement into waking');
  f.prologue.finish(reason);f.prologue.finish(reason);await starting;
  assert.equal(f.counters.starts,1);assert.equal(f.runtime.snapshot.running,true);assert.equal(f.runtime.snapshot.phase,'waking');
  f.advance(7.9);assert.equal(f.runtime.snapshot.phase,'waking');assert.equal(f.runtime.story.canMove,false);
  f.advance(.1);assert.equal(f.runtime.snapshot.phase,'explore');assert.equal(f.runtime.story.canMove,true);
  assert.equal(f.elements.get('blackout').style.opacity,'0');assert.equal(f.elements.get('chapter-card').hidden,true);
  const origin=f.runtime.snapshot.position;f.key('KeyW');f.advance(.2);
  assert.ok(Math.hypot(f.runtime.snapshot.position[0]-origin[0],f.runtime.snapshot.position[2]-origin[2])>.1,'WASD moves immediately after waking');
  assert.equal(f.calls.filter(call=>call.name==='speakLine'&&call.args[0]==='YoonseoWake').length,1);
  assert.equal(f.counters.starts,1);
});

test('V45 title cancellation and a superseding new game invalidate stale intro completions',async()=>{
  const f=fixture('archive-viewed',3),saved=[...f.values.entries()];
  const first=f.runtime.startGame();await flush();const old=f.prologue.sessions[0];
  f.runtime.toTitle();old.finish('ended');await first;
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(f.runtime.snapshot.running,false);
  assert.equal(f.counters.starts,0);assert.deepEqual([...f.values.entries()],saved);assert.equal(f.writes.length,0);
  const second=f.runtime.startGame();await flush();const stale=f.prologue.sessions[1];
  const third=f.runtime.startGame();await flush();stale.finish('skipped');await second;
  assert.equal(f.counters.starts,0);assert.equal(f.runtime.snapshot.running,false);assert.equal(f.prologue.active,true);
  f.prologue.finish('ended');await third;
  assert.equal(f.counters.starts,1);assert.equal(readProgress(f.storage).chapter,1);
});

test('V45 Continue bypasses prologue and restores the saved playable state',async()=>{
  const f=fixture('phone',1);await f.runtime.startGame(true);
  assert.equal(f.prologue.sessions.length,0);assert.equal(f.counters.starts,0);
  assert.equal(f.runtime.snapshot.phase,'explore');assert.equal(f.runtime.story.phoneSeen,true);
  assert.equal(f.runtime.snapshot.currentScreen,null);assert.equal(f.writes.length,0);
});

test('V45 BFCache return after the media module cancelled its intro recovers a visible title',async()=>{
  const f=fixture('archive-viewed',3),save=[...f.values.entries()];
  const starting=f.runtime.startGame();await flush();
  // The prologue module owns media cancellation on pagehide. The host must
  // recover the returned cancelled promise when this document is restored.
  f.prologue.cancel();f.windowEvent('pagehide',{persisted:true});await starting;
  assert.equal(f.runtime.snapshot.running,false);assert.equal(f.runtime.snapshot.currentScreen,null);
  f.windowEvent('pageshow',{persisted:true});
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(f.elements.get('blackout').style.opacity,'0');
  assert.equal(f.elements.get('title-screen').hidden,false);assert.equal(f.counters.starts,0);
  assert.deepEqual([...f.values.entries()],save);assert.equal(f.writes.length,0);
});

test('V45 a solid shield blocks both the lever prompt and a stale interaction target',async()=>{
  const f=fixture('farm-blackout',4);await f.runtime.startGame(true);
  const lever=FARM_ANCHORS.lever;
  f.runtime.setCamera([.3,1.47,-43.5],lever);f.runtime.syncFarmPose();f.runtime.updatePrompt();
  assert.equal(f.runtime.threat.canReachLever([.3,1.47,-43.5]),false);
  assert.equal(f.runtime.snapshot.target,null);assert.equal(f.elements.get('interaction-prompt').hidden,true);
  f.runtime.setCamera([-.4,1.47,-44.4],lever);f.runtime.syncFarmPose();f.runtime.updatePrompt();
  assert.equal(f.runtime.snapshot.target,'emergency-lever');
  f.runtime.setCamera([.3,1.47,-43.5],lever);f.runtime.syncFarmPose();f.runtime.interact();
  assert.equal(f.runtime.snapshot.escapeOpen,false,'Interaction rechecks line of sight instead of trusting the old prompt');
  assert.equal(readProgress(f.storage).checkpoint,'farm-blackout');
  f.runtime.setCamera([-.4,1.47,-44.4],lever);f.runtime.syncFarmPose();f.runtime.updatePrompt();f.runtime.interact();
  assert.equal(f.runtime.snapshot.escapeOpen,true);assert.equal(f.runtime.snapshot.gateOpen,true);
  assert.equal(readProgress(f.storage).checkpoint,'escape-open');f.advance(.1);
  assert.equal(f.runtime.snapshot.threat.sensorPhase,'disabled','Manual release removes the threat in the same update');
});

test('V45 close downward looks can operate real door panels, while looking away or above the frame cannot',async()=>{
  const farm=fixture('farm-threshold',4);await farm.runtime.startGame(true);
  const farmPosition=[0,1.47,-25.3];
  farm.runtime.setCamera(farmPosition,[0,1,-24]);farm.runtime.syncFarmPose();farm.runtime.updatePrompt();
  assert.equal(farm.runtime.snapshot.target,null,'Facing away from the near door must not offer an action');
  farm.runtime.setCamera(farmPosition,[0,3,-25.65]);farm.runtime.updatePrompt();
  assert.equal(farm.runtime.snapshot.target,null,'A ray above the physical frame must not count');
  farm.runtime.setCamera(farmPosition,FARM_ANCHORS.revealDoor);farm.runtime.updatePrompt();
  assert.equal(farm.runtime.snapshot.target,'reveal-door','A downward look at the nearby panel remains usable');
  farm.key('KeyE');assert.equal(farm.runtime.snapshot.farmStage,'opening');

  const room=fixture('awake',1);await room.runtime.startGame(true);
  room.runtime.setCamera([.13,1.6,.35],[.13,1,1.5]);room.runtime.updatePrompt();
  assert.equal(room.runtime.snapshot.target,null);
  room.runtime.setCamera([.13,1.6,.35],[.13,1,0]);room.runtime.updatePrompt();
  assert.equal(room.runtime.snapshot.target,'locked','The same close-door fix applies to the first escape attempt');
  room.key('KeyE');assert.equal(room.runtime.story.canOpenDoor,false);
  assert.ok(room.calls.some(call=>call.name==='play'&&call.args[0]==='locked'));
});

test('V45 containment failure pauses play and retry restores cover, grace and closed barriers without rewriting the save',async()=>{
  const f=fixture('farm-blackout',4);await f.runtime.startGame(true);
  f.runtime.setCamera([-.5,1.47,-43.5],[.68,2.1,-47.6]);f.advance(8.6);
  assert.equal(f.runtime.snapshot.currentScreen,'failure-screen');assert.equal(f.runtime.snapshot.threat.failed,true);
  assert.equal(f.elements.get('threat-indicator').hidden,true);assert.equal(f.audio.paused,true);
  const frozen=f.runtime.snapshot.farmElapsed,threatTime=f.runtime.snapshot.threat.elapsed,save=[...f.values.entries()],writeCount=f.writes.length;
  f.advance(5);assert.equal(f.runtime.snapshot.farmElapsed,frozen);assert.equal(f.runtime.snapshot.threat.elapsed,threatTime);
  await f.runtime.retryContainment();
  const state=f.runtime.snapshot;
  assert.equal(state.currentScreen,null);assert.equal(state.running,true);assert.equal(state.activeChapter,4);
  assert.deepEqual(Array.from(state.position),[0,1.47,-43]);assert.equal(state.blackout,true);
  assert.equal(state.flashlight,true);assert.equal(state.emergency,true);assert.equal(state.escapeOpen,false);
  assert.equal(state.gateOpen,false);assert.equal(state.barrierOpen,false);assert.equal(state.threat.failed,false);
  assert.equal(state.threat.exposure,0);assert.equal(state.threat.graceSeconds,3);
  assert.equal(f.runtime.threat.canReachLever(state.position),false,'Retry starts on the protected side of the physical shield');
  assert.deepEqual([...f.values.entries()],save);assert.equal(f.writes.length,writeCount);
  f.advance(2.9);assert.equal(f.runtime.snapshot.threat.sensorPhase,'arming');assert.equal(f.runtime.snapshot.threat.exposure,0);
});

test('V45 retry from developer threat review retains review isolation even after opening the gate',async()=>{
  const f=fixture('archive-viewed',3),save=[...f.values.entries()];
  f.elements.get('dev-threat').onclick();f.runtime.setCamera([-.5,1.47,-43.5],[.68,2.1,-47.6]);f.advance(8.6);
  assert.equal(f.runtime.snapshot.currentScreen,'failure-screen');assert.equal(f.runtime.snapshot.reviewSession,true);
  await f.elements.get('retry-checkpoint').onclick();
  assert.equal(f.runtime.snapshot.reviewSession,true);
  f.runtime.setCamera([-.4,1.47,-44.4],FARM_ANCHORS.lever);f.runtime.syncFarmPose();f.runtime.updatePrompt();f.key('KeyE');
  assert.equal(f.runtime.snapshot.escapeOpen,true);assert.deepEqual([...f.values.entries()],save);
  assert.equal(f.writes.length,0,'Testing and retrying must not replace the campaign checkpoint');
});
