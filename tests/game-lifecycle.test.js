import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {register} from 'node:module';
import {createChapterState,readSettings,SETTINGS_KEY} from '../chapter01/state.js';
import {createCorridorState} from '../chapter02/state.js';
import {readProgress,writeProgress,PROGRESS_KEY} from '../shared/progress.js';

register('../tools/node-import-map.mjs', import.meta.url);
const THREE = await import('room-module-2');
const runtimeUrl = new URL('../chapter01/game.js', import.meta.url);
// Run the actual controller, with its browser startup disabled. State and save
// code stay real; renderer, audio and UI are test doubles, not GPU/visual tests.
const source = readFileSync(runtimeUrl, 'utf8')
  .replace(/^import .*;\r?\n/gm, '')
  .replaceAll('import.meta.url', JSON.stringify(runtimeUrl.href))
  .replace(/\bboot\(\);\s*$/, '');

function fixture({deferPointer = false} = {}) {
  const values = new Map(), writes = [], elements = new Map(), calls = [];
  const storage = {getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push({key,value});}};
  const audio = {paused:true,status:{observerVoice:'test'},setPaused(v){this.paused=v;}};
  for (const name of ['reset','setVolume','setZone','setAmbientMode','play','setListener','cancelHelp','cancelSpeech','update','beginCurtainReveal','startCityLoop']) audio[name]=(...args)=>calls.push({name,args});
  audio.unlock=async()=>true;audio.speakHelp=()=>Promise.resolve({});audio.speakObserver=()=>Promise.resolve({});
  let resolvePointer,rejectPointer;
  const document = {hidden:false,pointerLockElement:null,addEventListener(){},exitPointerLock(){this.pointerLockElement=null;}};
  const element = id => {
    if (!elements.has(id)) elements.set(id,{id,hidden:false,style:{},textContent:'',checked:id==='dev-drag'&&!deferPointer,disabled:false,focus(){},querySelector(){return null;},querySelectorAll(){return [];}});
    return elements.get(id);
  };
  document.getElementById=element;
  element('canvas').requestPointerLock=()=>deferPointer?new Promise((resolve,reject)=>{resolvePointer=()=>{document.pointerLockElement=element('canvas');resolve();};rejectPointer=()=>reject(new Error('Pointer request denied'));}):Promise.resolve().then(()=>{document.pointerLockElement=element('canvas');});
  const context=vm.createContext({THREE,URL,URLSearchParams,location:{search:'?dev=1'},window:{localStorage:storage,addEventListener(){}},document,requestAnimationFrame(){return 1;},console,performance,createChapterState,createCorridorState,readProgress,writeProgress,readSettings,SETTINGS_KEY,createChapterAudio:()=>audio});
  vm.runInContext(source,context,{filename:'chapter01/game.js'});
  vm.runInContext(`
    const testDoor=()=>({open:false,amount:0,setOpen(v){this.open=!!v;},update(){this.amount=this.open?1:0;return false;},reset(){this.open=false;this.amount=0;}});
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera();
    renderer={shadowMap:{needsUpdate:false},info:{reset(){},render:{calls:0,triangles:0}}};
    world={door:testDoor(),group:new THREE.Group(),lights:[],lighting:{fixtures:{}},floorZones:[{minX:-2,maxX:2,minZ:-20,maxZ:6}],floorHeightAt:()=>-.13};
    facility={group:new THREE.Group(),lightingActive:false,revealed:false,reset(){this.revealed=false;},setLightingActive(v){this.lightingActive=v;},update(){},revealInstant(){this.revealed=true;},startReveal(){},ready:true,diagnostics:{}};
    curtain={right:new THREE.Group(),open:false,amount:0,toggle(){this.open=!this.open;},update(){this.amount=this.open?1:0;return false;}};
    phone=new THREE.Group();cameraMotion={reset(){},update(){}};facilityLightPose=[];models.set('test-furniture',{group:new THREE.Group()});
    corridor={group:new THREE.Group(),active:false,controlDoor:testDoor(),tracking:false,anchors:{door048:new THREE.Vector3(-1.06,1,-4.15),cctv:new THREE.Vector3(-.86,2.24,-9.15),controlDoor:new THREE.Vector3(0,1,-15.2)},reset(){this.controlDoor.reset();this.tracking=false;},setActive(v){this.active=v;},setCCTVTracking(v){this.tracking=v;},triggerDoorKnock(){},triggerFlicker(){},update(){this.controlDoor.update();},diagnostics:{}};
    pipeline={render(){}};profiler={active:false,beforeFrame(){},afterFrame(){},summary(){return {};}};
    globalThis.testRuntime={startGame,toTitle,pause,capturePointer,frame,story,corridorStory,setCamera,restoreCorridor,processCorridorEvents,updateZones,
      get snapshot(){return {activeChapter,running,currentScreen,reviewSession,phase:story.phase,chapter2Stage:corridorStory.stage,gameTime,chapter2Time:corridorStory.elapsed,events:[...corridorEventLog],position:camera.position.toArray(),door:world.door.amount,controlDoor:corridor.controlDoor.amount,tracking:corridor.tracking,curtain:curtain.amount,chapter1Paused:story.paused,chapter2Paused:corridorStory.paused};},
      get zones(){return {lightZone,roomLit:facility.lightingActive,corridorLit:corridor.active,room:world.group.visible,furniture:models.get('test-furniture').group.visible,curtain:curtain.right.visible,phone:phone.visible,facility:facility.group.visible,facilityRevealed:facility.revealed};},
      crossThreshold(){story.restore('revealed');world.door.setOpen(true);camera.position.set(0,1.47,-1.1);},
      position(z){camera.position.set(0,1.47,z);},review(){reviewSession=true;}
    };
  `,context);
  const runtime=context.testRuntime;
  let time=1000;
  function advance(seconds){for(let i=0;i<Math.ceil(seconds*10);i++){time+=100;runtime.frame(time);}}
  return {runtime,storage,values,writes,audio,calls,elements,advance,resolvePointer:()=>resolvePointer?.(),rejectPointer:()=>rejectPointer?.()};
}

test('Crossing the entrance saves Chapter 02 and prevents the old seven-second ending',async()=>{
  const f=fixture();await f.runtime.startGame();f.runtime.crossThreshold();f.advance(.2);
  assert.equal(f.runtime.snapshot.activeChapter,2);
  assert.equal(readProgress(f.storage).checkpoint,'corridor-enter');
  f.advance(9);
  assert.equal(f.runtime.snapshot.running,true);
  assert.equal(f.runtime.snapshot.phase,'corridor');
  assert.equal(f.runtime.snapshot.currentScreen,null);
});

test('Pause freezes both story clocks and spatial events, resume continues once',async()=>{
  const f=fixture();writeProgress(f.storage,2,'corridor-enter');await f.runtime.startGame(true);
  f.advance(1);f.runtime.pause();const before=f.runtime.snapshot;
  f.runtime.position(-13);f.advance(30);
  assert.equal(f.runtime.snapshot.gameTime,before.gameTime);
  assert.equal(f.runtime.snapshot.chapter2Time,before.chapter2Time);
  assert.equal(f.runtime.snapshot.events.length,before.events.length);
  assert.equal(f.runtime.snapshot.chapter1Paused,true);assert.equal(f.runtime.snapshot.chapter2Paused,true);assert.equal(f.audio.paused,true);
  await f.runtime.capturePointer();f.advance(18);
  assert.equal(f.runtime.snapshot.chapter2Stage,'control-opening');
  assert.equal(f.runtime.snapshot.events.filter(e=>e.event==='door048-help').length,1);
  assert.equal(readProgress(f.storage).checkpoint,'control-open');
});

test('Continue restores Chapter 02 poses, doors and CCTV without replaying finished beats',async()=>{
  for(const [checkpoint,z,tracking,open] of [['corridor-enter',-1.1,false,false],['door048-silent',-4.3,false,false],['cctv-seen',-10.1,true,false],['control-open',-13.3,true,true]]){
    const f=fixture();writeProgress(f.storage,2,checkpoint);const writes=f.writes.length;
    await f.runtime.startGame(true);const s=f.runtime.snapshot;
    assert.equal(s.activeChapter,2);assert.equal(s.position[2],z);assert.equal(s.tracking,tracking);assert.equal(s.controlDoor>0,open);assert.equal(s.door,1);assert.equal(s.currentScreen,null);
    assert.equal(f.runtime.zones.facilityRevealed,true,'Chapter 02 continuation retains the completed observation-facility reveal');
    assert.equal(f.runtime.zones.roomLit,false,'Restored facility does not take over the corridor lighting');
    assert.equal(f.runtime.zones.corridorLit,true);
    assert.equal(f.writes.length,writes,'Loading alone must not overwrite a valid checkpoint');
    assert.equal(s.events.length,0);assert.equal(f.calls.some(c=>c.name==='play'&&c.args[0]==='door-knock'),false);
  }
});

test('Chapter 02 completes after physical control-room entry and new game fully resets it',async()=>{
  const f=fixture();writeProgress(f.storage,2,'control-open');await f.runtime.startGame(true);
  f.advance(20);assert.equal(f.runtime.snapshot.running,true,'Standing before the control room cannot finish');
  f.runtime.position(-17.2);f.advance(8.3);
  assert.equal(f.runtime.snapshot.currentScreen,'end-screen');assert.equal(readProgress(f.storage).checkpoint,'chapter02-complete');
  f.runtime.toTitle();await f.runtime.startGame();const s=f.runtime.snapshot;
  assert.equal(s.activeChapter,1);assert.equal(s.phase,'waking');assert.equal(s.chapter2Stage,'approach');assert.equal(s.events.length,0);assert.equal(s.tracking,false);assert.equal(s.controlDoor,0);assert.equal(s.door,0);assert.equal(s.curtain,0);assert.equal(s.currentScreen,null);
  assert.equal(readProgress(f.storage).chapter,1);assert.equal(readProgress(f.storage).checkpoint,'awake');
});

test('Title and developer review do not overwrite campaign progress',async()=>{
  const f=fixture();writeProgress(f.storage,2,'cctv-seen');await f.runtime.startGame(true);
  const original=f.values.get(PROGRESS_KEY);f.runtime.toTitle();
  assert.equal(f.values.get(PROGRESS_KEY),original);
  f.runtime.review();f.runtime.processCorridorEvents(['door048-help-stop','cctv-settled','control-unlock','chapter02-complete']);
  assert.equal(f.values.get(PROGRESS_KEY),original);
});

test('An expired pointer-lock request cannot resume a run after returning to title',async()=>{
  const f=fixture({deferPointer:true});const pending=f.runtime.startGame();
  f.runtime.toTitle();f.resolvePointer();await pending;
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');
  assert.equal(f.runtime.snapshot.running,false);
  assert.equal(f.runtime.snapshot.chapter1Paused,true);
  assert.equal(f.runtime.snapshot.chapter2Paused,true);
});

test('A rejected expired pointer request cannot replace the title with a retry screen',async()=>{
  const f=fixture({deferPointer:true});const pending=f.runtime.startGame();
  f.runtime.toTitle();f.rejectPointer();await pending;
  assert.equal(f.runtime.snapshot.currentScreen,'title-screen');
  assert.equal(f.runtime.snapshot.running,false);
  assert.equal(f.audio.paused,true);
});

test('A pause selected while pointer permission is pending remains paused',async()=>{
  const f=fixture({deferPointer:true});const pending=f.runtime.startGame();
  f.runtime.pause();f.resolvePointer();await pending;
  assert.equal(f.runtime.snapshot.currentScreen,'pause-screen');
  assert.equal(f.runtime.snapshot.running,true);
  assert.equal(f.runtime.snapshot.chapter1Paused,true);
  assert.equal(f.runtime.snapshot.chapter2Paused,true);
  assert.equal(f.audio.paused,true);
});

test('Looking back from the corridor restores the room, furnishings and window depth',async()=>{
  const f=fixture();writeProgress(f.storage,2,'corridor-enter');await f.runtime.startGame(true);
  const lookAt=z=>{f.runtime.setCamera([0,1.47,-4],[0,1.47,z]);f.runtime.updateZones();};
  lookAt(-10);
  for(const part of ['room','furniture','curtain','phone','facility']) assert.equal(f.runtime.zones[part],false,`${part} can be culled behind the viewer`);
  lookAt(5.6);
  for(const part of ['room','furniture','curtain','phone','facility']) assert.equal(f.runtime.zones[part],true,`${part} must remain visible through the open entrance`);
  lookAt(-10);
  for(const part of ['room','furniture','curtain','phone','facility']) assert.equal(f.runtime.zones[part],false,`${part} is culled again after turning away`);
});

test('Lighting changes after crossing the entrance threshold and restores on returning inside',async()=>{
  const f=fixture();writeProgress(f.storage,1,'revealed');await f.runtime.startGame(true);
  const moveTo=z=>{f.runtime.setCamera([0,1.47,z],[0,1.47,-5]);f.runtime.updateZones();};
  for(const z of [.4,.1,0,-.1]){
    moveTo(z);assert.equal(f.runtime.zones.lightZone,'room',`Still inside the entrance at z=${z}`);
    assert.equal(f.runtime.zones.roomLit,true);assert.equal(f.runtime.zones.corridorLit,false);
  }
  moveTo(-.25);assert.equal(f.runtime.zones.lightZone,'corridor');assert.equal(f.runtime.zones.roomLit,false);assert.equal(f.runtime.zones.corridorLit,true);
  moveTo(.1);assert.equal(f.runtime.zones.lightZone,'room');assert.equal(f.runtime.zones.roomLit,true);assert.equal(f.runtime.zones.corridorLit,false);
});
