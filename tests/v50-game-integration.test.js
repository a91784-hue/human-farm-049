import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {createChapterState,WAKE_DURATION} from '../v50/chapter01/state.js';
import {createCorridorState} from '../v50/chapter02/state.js';
import {createControlRoomState} from '../v50/chapter03/state.js';
import {createFarmState,FARM_ANCHORS} from '../v50/chapter04/state.js';
import {createFinalChapterState,FINAL_RESTORE_POSES,FINAL_ANCHORS} from '../v50/chapter05/state.js';
import {createContainmentThreat} from '../v50/chapter04/threat.js';
import {createNarrativeDirector} from '../v50/shared/director.js';
import {readProgress,writeProgress} from '../v50/shared/progress.js';
import {readSettings,writeSettings} from '../v50/shared/settings.js';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createHorrorCameraMotion}=await import('../v50/shared/camera.js');
const runtimeUrl=new URL('../v50/chapter01/game.js',import.meta.url);
const source=readFileSync(runtimeUrl,'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('import.meta.url',JSON.stringify(runtimeUrl.href)).replace(/^boot\(\);\r?$/m,'');
const markup=readFileSync(new URL('../v50/chapter01/ui.html',import.meta.url),'utf8');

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
  for(const name of ['reset','setVolume','setZone','setAmbientMode','play','setListener','cancelHelp','cancelSpeech','update','beginCurtainReveal','startCityLoop','startHelpLoop','setSceneTension','silenceWithImpact','setMachineryLevel','silenceBlackout','beginPrologue','stopPrologue','beginStairs','beginStreet','beginExternalObservation','stopEnding'])audio[name]=(...args)=>calls.push({name,args});
  audio.speakLine=async(id,{text,onCaption})=>{calls.push({name:'speakLine',args:[id,text]});onCaption(text);};
  for(const name of ['speakObserver','speakFeeding','speakDeviation'])audio[name]=async()=>({});
  audio.speakExterior=async(onCaption,options)=>{calls.push({name:'speakExterior',args:[options]});onCaption('049번. 외부 환경 적응 실험 개시.');};
  const prologue={active:false,paused:false,sessions:[],setVolume(){},pause(){this.paused=true;},play(options){
    this.active=true;let resolve;const promise=new Promise(done=>resolve=done);
    const session={options,settled:false,finish:reason=>{if(session.settled)return;session.settled=true;this.active=false;resolve({reason});}};
    this.sessions.push(session);return promise;
  },cancel(){if(this.active)this.sessions.at(-1).finish('cancelled');},finish(reason='ended'){this.sessions.at(-1).finish(reason);}};
  const ending={active:false,paused:false,mode:'idle',source:'',sessions:[],setVolume(){},
    get renderScene(){return this.active&&this.mode==='fallback';},
    play(options){this.active=true;this.paused=false;this.mode='fallback';let resolve;const promise=new Promise(done=>resolve=done);
      const session={options,settled:false,finish:reason=>{if(session.settled)return;session.settled=true;this.active=false;resolve({reason,mode:this.mode});}};
      this.sessions.push(session);options.onModeChange?.(this.mode);return promise;},
    changeMode(mode){this.mode=mode;this.sessions.at(-1)?.options.onModeChange?.(mode);},
    cue(cue){this.sessions.at(-1)?.options.onCue?.(cue);},
    pause(){if(!this.active)return;this.paused=true;this.sessions.at(-1)?.options.onPauseChange?.(true);},
    resume(){if(!this.active)return;this.paused=false;this.sessions.at(-1)?.options.onPauseChange?.(false);},
    cancel(){if(this.active)this.sessions.at(-1).finish('cancelled');},finish(reason='ended'){this.sessions.at(-1).finish(reason);}};
  const counters={starts:0,renders:0,profile:[]};
  function door(){return {group:new THREE.Group(),amount:0,open:false,reset(){this.amount=0;this.open=false;},setOpen(value){this.open=value;},update(){this.amount=Number(this.open);return false;}};}
  const world={group:new THREE.Group(),lights:[],lighting:{fixtures:{}},floorZones:[{minX:-10,maxX:45,minZ:-60,maxZ:7}],floorHeightAt:(x,z)=>z<0?-.13:0,door:door()};
  const corridor={group:new THREE.Group(),controlDoor:door(),anchors:{door048:new THREE.Vector3(-1.06,1.2,-4.15),controlDoor:new THREE.Vector3(0,1,-15.2),cctv:new THREE.Vector3(-.86,2.24,-9.15)},bird:{setStage(){},arrived:false},diagnostics:{},reset(){this.controlDoor.reset();},setActive(){},setCCTVTracking(){},blackout(){},update(){this.controlDoor.update();},setNarrativeBeat(){},try048(){}};
  const controlRoom={group:new THREE.Group(),passage:new THREE.Group(),exitDoor:door(),anchors:{monitor:new THREE.Vector3(-1.42,1.12,-18.94),archive:new THREE.Vector3(1.35,.84,-18.88),unlock:new THREE.Vector3(.83,1.13,-20.09),exit:new THREE.Vector3(0,1,-22)},diagnostics:{},reset(){this.exitDoor.reset();},setActive(){},setRecordStatus({unlocked}){this.exitDoor.setOpen(unlocked);},setNarrativeBeat(){},setFeed(){},update(){}};
  const farm={group:new THREE.Group(),anchors:Object.fromEntries(Object.entries(FARM_ANCHORS).map(([name,p])=>[name,new THREE.Vector3(...p)])),revealDoor:door(),blockDoor:door(),exitDoor:door(),diagnostics:{},emergency:false,
    reset(){this.revealDoor.reset();this.blockDoor.reset();this.exitDoor.reset();this.emergency=false;},setActive(){},startFeeding(){},startConditioning(){},startAlarm(){},setEmergency(value){this.emergency=value;},openEscape(){this.exitDoor.setOpen(true);},setNarrativeBeat(){},updateVisibility(){},update(){this.revealDoor.update();this.blockDoor.update();this.exitDoor.update();}};
  const finalScene={group:new THREE.Group(),exitDoor:door(),anchors:Object.fromEntries(Object.entries(FINAL_ANCHORS).map(([name,p])=>[name,new THREE.Vector3(...p)])),
    cctvPose:{position:[40,11,-44],target:[32,4,-49]},diagnostics:{},floorZones:[],colliders:[],
    floorHeightAt:x=>x<14?-.13:x>23?3.47:-.13+(x-14)/9*3.6,
    reset(){this.exitDoor.reset();},setActive(){},startAttention(){},setWatchActive(){},update(){this.exitDoor.update();}};
  const flashlight={enabled:false,diagnostics:{},reset(){this.enabled=false;},setActive(){},setEnabled(value){this.enabled=value;},toggle(){this.enabled=!this.enabled;},update(){}};
  const context=vm.createContext({THREE,URL,URLSearchParams,performance,console:{...console,error:(...args)=>calls.push({name:'fatal',args})},location:{search:'?dev=1'},innerWidth:1920,innerHeight:1080,devicePixelRatio:1,
    window:{localStorage:storage,addEventListener(name,fn){const list=windowHandlers.get(name)||[];list.push(fn);windowHandlers.set(name,list);}},document,requestAnimationFrame(){return 1;},
    createChapterState,WAKE_DURATION,createFinalChapterState,FINAL_RESTORE_POSES,createCorridorState,createControlRoomState,createFarmState,createContainmentThreat,createNarrativeDirector,readProgress,writeProgress,readSettings,writeSettings,createChapterAudio:()=>audio,createHorrorCameraMotion,
    adapters:{world,corridor,controlRoom,farm,flashlight,prologue,ending,finalScene,counters}});
  vm.runInContext(source,context,{filename:'v50/chapter01/game.js'});
  vm.runInContext(`
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(56);
    renderer={shadowMap:{enabled:true,needsUpdate:false},info:{reset(){},render:{calls:0,triangles:0}}};
    ({world,corridor,controlRoom,farm,flashlight,prologue,ending,finalScene}=adapters);
    facility={group:new THREE.Group(),lights:[],ready:true,reset(){},setLightingActive(){},update(){},revealInstant(){},startReveal(){},diagnostics:{}};
    curtain={right:new THREE.Group(),open:false,amount:0,toggle(){this.open=!this.open;},update(){this.amount=this.open?1:0;return false;}};
    phone=new THREE.Group();facilityLightPose=[];cameraMotion=createHorrorCameraMotion(camera);
    pipeline={ao:{enabled:false},render(){if(adapters.counters.failNextRender){adapters.counters.failNextRender=false;throw Error('Test graphics context lost');}adapters.counters.renders++;},setFilm(){},setAO(){},resize(){return {};}};
    profiler={active:false,beforeFrame(ms,zone){adapters.counters.profile.push({ms,zone});},afterFrame(){},stopCapture(){},summary(){return {};}};
    cctv={diagnostics:{},videoFeeds:{diagnostics:{emptyFeeds:6},pauseAll(){},setVisible(){}},getStillURL:feed=>'/still-'+feed+'.webp',resume(){},release(){},setFeed(){},update(){}};
    const originalStart=story.start;story.start=()=>{adapters.counters.starts++;originalStart();};
    threatVisual={reset(){},update(){}};
    controls();
    globalThis.testRuntime={startGame,toTitle,pause,setScreen,setCamera,updatePrompt,interact,frame,retryContainment,restoreFinal,beginFinalChapter,startFinalEnding,processFarmEvents,processFinalEvents,story,corridorStory,farmStory,finalStory,threat,
      deferFinalLoad(){let resolve,reject;adapters.loadGate=new Promise((done,fail)=>{resolve=done;reject=fail;});ensureFinalChapter=()=>adapters.loadGate;return Object.assign(()=>resolve(finalScene),{reject});},
      syncFinalPose(){finalStory.update(.001,{position:camera.position.toArray(),exitDoorOpen:finalScene.exitDoor.amount>.85});},
      syncFarmPose(){farmStory.update(.001,{position:camera.position.toArray(),flashlightOn:flashlight.enabled});},
      get snapshot(){return {running,currentScreen,activeChapter,reviewSession,target:interactable,position:camera.position.toArray(),phase:story.phase,elapsed:story.elapsed,stageTime:story.stageTime,
        corridorStage:corridorStory.stage,controlDoorOpen:corridor.controlDoor.open,finalStage:finalStory.stage,finalElapsed:finalStory.elapsed,finalDoorOpen:finalScene.exitDoor.open,finalPaused:finalStory.paused,finalEvents:finalEventLog,
        farmStage:farmStory.stage,farmElapsed:farmStory.elapsed,escapeOpen:farmStory.escapeOpen,blackout:farmStory.blackout,flashlight:flashlight.enabled,emergency:farm.emergency,gateOpen:farm.exitDoor.open,barrierOpen:farm.blockDoor.open,
        threat:threat.diagnostics,keys:[...keys],directionPending:director.pending};}
    };
  `,context);
  const runtime=context.testRuntime;let time=1000;runtime.frame(time);
  function advance(seconds){for(let i=0;i<Math.round(seconds*10);i++){time+=100;runtime.frame(time);}}
  function frameAfter(ms){time+=ms;runtime.frame(time);}
  function key(code){for(const fn of handlers.get('keydown')||[])fn({code,repeat:false,preventDefault(){}});}
  function windowEvent(name,event){for(const fn of windowHandlers.get(name)||[])fn(event);}
  return {runtime,storage,values,writes,elements,audio,calls,prologue,ending,counters,advance,frameAfter,key,windowEvent};
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};

test('V50 surface exit requires facing and manually opening the door, then physically crossing it',async()=>{
  const f=fixture('final-stairs',5);await f.runtime.startGame(true);
  f.runtime.setCamera([22.75,5.07,-49],[20,5,-49]);f.runtime.syncFinalPose();f.runtime.updatePrompt();
  assert.equal(f.runtime.snapshot.target,null);
  f.runtime.setCamera([22.75,5.07,-49],[23.8,8,-49]);f.runtime.updatePrompt();assert.equal(f.runtime.snapshot.target,null);
  f.runtime.setCamera([22.75,5.07,-49],FINAL_ANCHORS.exitDoor);f.runtime.updatePrompt();
  assert.equal(f.runtime.snapshot.target,'surface-door');f.advance(2);
  assert.equal(f.runtime.snapshot.finalDoorOpen,false,'Waiting at the final door cannot open it');
  f.key('KeyE');assert.equal(f.runtime.snapshot.finalDoorOpen,true);assert.equal(f.runtime.snapshot.finalStage,'opening');
  f.advance(.2);assert.equal(f.runtime.snapshot.finalStage,'opening');
  f.runtime.setCamera([24.3,5.07,-49],[32,5,-49]);f.advance(.1);
  assert.equal(f.runtime.snapshot.finalStage,'street');assert.equal(readProgress(f.storage).checkpoint,'street-enter');
  assert.equal(f.runtime.snapshot.currentScreen,null);assert.equal(f.ending.sessions.length,0);
});

test('V50 CH04 escape hands off to playable CH05 rather than displaying credits',async()=>{
  const f=fixture('escape-open',4);await f.runtime.startGame(true);
  f.runtime.setCamera([12.5,1.47,-49],[18,2,-49]);f.advance(.2);await flush();
  assert.equal(f.runtime.snapshot.activeChapter,5);assert.equal(f.runtime.snapshot.finalStage,'stairs');
  assert.equal(f.runtime.snapshot.running,true);assert.equal(f.runtime.snapshot.currentScreen,null);
  assert.equal(readProgress(f.storage).checkpoint,'final-stairs');assert.equal(f.ending.sessions.length,0);
  assert.ok(f.calls.some(call=>call.name==='beginStairs'));
});

test('V50 ending-start Continue uses CCTV and only completed ending media can display credits',async()=>{
  const f=fixture('ending-start',5);await f.runtime.startGame(true);f.advance(.1);await flush();
  assert.equal(f.prologue.sessions.length,0);assert.equal(f.ending.sessions.length,1);
  assert.equal(f.runtime.snapshot.finalStage,'ending');assert.equal(f.runtime.snapshot.currentScreen,null);
  assert.deepEqual(Array.from(f.runtime.snapshot.position),[40,11,-44]);
  const before=f.counters.renders;f.advance(3);
  assert.ok(f.counters.renders>before);assert.equal(f.runtime.snapshot.currentScreen,null);
  f.ending.cue('ending-observer');assert.equal(f.calls.filter(call=>call.name==='speakExterior').length,1);
  f.ending.finish();f.ending.finish();await flush();
  assert.equal(f.runtime.snapshot.currentScreen,'end-screen');assert.equal(f.runtime.snapshot.running,false);
  assert.equal(f.runtime.snapshot.finalStage,'complete');assert.equal(readProgress(f.storage).checkpoint,'chapter05-complete');
  assert.equal(f.writes.filter(write=>write.value.includes('chapter05-complete')).length,1);
});

test('V50 cancelling ending to title fences late media completion and voice cues',async()=>{
  const f=fixture('ending-start',5);await f.runtime.startGame(true);f.advance(.1);await flush();
  const session=f.ending.sessions[0];f.runtime.toTitle();const saved=[...f.values.entries()],writes=f.writes.length;
  session.options.onCue('ending-observer');session.finish('ended');await flush();
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(f.runtime.snapshot.running,false);
  assert.equal(f.calls.filter(call=>call.name==='speakExterior').length,0);
  assert.deepEqual([...f.values.entries()],saved);assert.equal(f.writes.length,writes);
  assert.equal(readProgress(f.storage).checkpoint,'ending-start');
  await f.runtime.startGame(true);f.advance(.1);await flush();assert.equal(f.ending.sessions.length,2);
  f.ending.finish();await flush();assert.equal(f.runtime.snapshot.currentScreen,'end-screen');
});

test('V50 ending pause freezes presentation, MP4 suppresses scene rendering and synthetic PA',async()=>{
  const f=fixture('ending-start',5);await f.runtime.startGame(true);f.advance(.1);await flush();
  f.runtime.pause();const renders=f.counters.renders,elapsed=f.runtime.snapshot.finalElapsed;f.advance(1);
  assert.equal(f.ending.paused,true);assert.equal(f.audio.paused,true);assert.equal(f.counters.renders,renders);
  assert.equal(f.runtime.snapshot.finalElapsed,elapsed);
  f.ending.resume();assert.equal(f.audio.paused,false);f.advance(.1);assert.ok(f.counters.renders>renders);
  f.ending.changeMode('video');const videoRenders=f.counters.renders;f.advance(2);
  assert.equal(f.audio.paused,true);assert.equal(f.counters.renders,videoRenders);
  f.runtime.pause();f.ending.resume();assert.equal(f.audio.paused,true,'Synthetic world stays suspended after resuming a full-audio MP4');
  assert.equal(f.calls.filter(call=>call.name==='speakExterior').length,0);
  f.ending.changeMode('fallback');assert.equal(f.audio.paused,false);f.advance(.1);assert.ok(f.counters.renders>videoRenders);
});

test('V50 BFCache return after media cancellation recovers title and an ending checkpoint',async()=>{
  const f=fixture('ending-start',5);await f.runtime.startGame(true);f.advance(.1);await flush();
  f.ending.cancel();f.windowEvent('pagehide',{persisted:true});await flush();f.windowEvent('pageshow',{persisted:true});
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(f.runtime.snapshot.running,false);
  assert.equal(readProgress(f.storage).checkpoint,'ending-start');
  await f.runtime.startGame(true);f.advance(.2);await flush();assert.equal(f.ending.active,true);
});

test('V50 cancelled pending CH05 Continue cannot mutate a later title after scene preparation',async()=>{
  const f=fixture('street-observed',5),resolve=f.runtime.deferFinalLoad();
  const starting=f.runtime.startGame(true);await flush();f.runtime.toTitle();
  const before=f.runtime.snapshot,saved=[...f.values.entries()],writes=f.writes.length;
  resolve();await starting;
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(f.runtime.snapshot.activeChapter,1);
  assert.deepEqual(Array.from(f.runtime.snapshot.position),Array.from(before.position));
  assert.deepEqual([...f.values.entries()],saved);assert.equal(f.writes.length,writes);
});

test('V50 ending profiler receives true frame intervals rather than simulation clamping',async()=>{
  const f=fixture('ending-start',5);await f.runtime.startGame(true);f.advance(.1);await flush();f.frameAfter(430);
  const sample=f.counters.profile.at(-1);assert.equal(sample.zone,'external-cctv');assert.equal(sample.ms,430);
});

test('V50 a renderer failure cancels ending media without granting completion',async()=>{
  const f=fixture('ending-start',5);await f.runtime.startGame(true);f.advance(.1);await flush();
  const session=f.ending.sessions[0];f.counters.failNextRender=true;f.advance(.1);await flush();
  assert.equal(f.ending.active,false,'Fatal rendering failure must also cancel the independent media loop');
  session.finish('ended');await flush();
  assert.notEqual(f.runtime.snapshot.currentScreen,'end-screen');assert.equal(readProgress(f.storage).checkpoint,'ending-start');
  assert.equal(f.writes.filter(write=>write.value.includes('chapter05-complete')).length,0);
  assert.match(f.elements.get('fatal-message').textContent,/graphics context lost/);
});

test('V50 stale CH04 handoff preparation failure cannot stop a newer title',async()=>{
  const f=fixture('escape-open',4);await f.runtime.startGame(true);const pending=f.runtime.deferFinalLoad();
  f.runtime.processFarmEvents(['chapter04-complete']);await flush();f.runtime.toTitle();
  pending.reject(Error('Obsolete scene preparation failed'));await flush();
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(f.calls.filter(call=>call.name==='fatal').length,0);
});

test('V50 stale Continue preparation failure is discarded after return to title',async()=>{
  const f=fixture('street-enter',5),pending=f.runtime.deferFinalLoad();const starting=f.runtime.startGame(true);
  await flush();f.runtime.toTitle();pending.reject(Error('Obsolete scene preparation failed'));await assert.doesNotReject(starting);
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');assert.equal(readProgress(f.storage).checkpoint,'street-enter');
});


test('V52 visible control-door prompt opens on E even when 048 was skipped and still requires physical crossing',async()=>{
  const f=fixture('corridor-enter',2);await f.runtime.startGame(true);
  f.runtime.setCamera([0,1.47,-14.13],[0,1.35,-15.2]);f.advance(.1);
  assert.equal(f.runtime.snapshot.target,'control-door');
  assert.equal(f.runtime.snapshot.controlDoorOpen,false);
  f.key('KeyE');
  assert.equal(f.runtime.snapshot.controlDoorOpen,true);
  assert.equal(f.runtime.snapshot.corridorStage,'control-opening');
  assert.equal(f.runtime.snapshot.activeChapter,2);
  assert.equal(readProgress(f.storage).checkpoint,'control-open');
  assert.ok(f.calls.some(c=>c.name==='cancelHelp'));
  f.advance(.1);assert.equal(f.runtime.snapshot.target,null,'Open door must not offer a misleading locked interaction');
  f.runtime.setCamera([0,1.47,-16.1],[0,1.3,-18]);f.advance(.1);
  assert.equal(f.runtime.snapshot.activeChapter,3);
  assert.equal(readProgress(f.storage).checkpoint,'control-enter');
});

test('V52 control door face accepts a nearby low handle aim while rejecting ceiling and backward views',async()=>{
  const f=fixture('adult-seen',2);await f.runtime.startGame(true);
  f.runtime.setCamera([.35,1.47,-14.75],[.42,.7,-15.2]);f.advance(.1);
  assert.equal(f.runtime.snapshot.target,'control-door');
  f.runtime.setCamera([.35,1.47,-14.75],[.42,3,-15.2]);f.runtime.updatePrompt();assert.equal(f.runtime.snapshot.target,null);
  f.runtime.setCamera([.35,1.47,-14.75],[0,1.47,-12]);f.runtime.updatePrompt();assert.equal(f.runtime.snapshot.target,null);
  f.runtime.setCamera([.35,1.47,-14.75],[.42,.7,-15.2]);f.runtime.updatePrompt();f.key('KeyE');
  assert.equal(f.runtime.snapshot.controlDoorOpen,true,'Restored bird-watching state must not relock the physical door');
});
