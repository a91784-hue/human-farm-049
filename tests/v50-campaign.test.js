import test from 'node:test';
import assert from 'node:assert/strict';
import {createChapterState,WAKE_DURATION} from '../v50/chapter01/state.js';
import {createCorridorState,CORRIDOR_TIMINGS} from '../v50/chapter02/state.js';
import {createControlRoomState} from '../v50/chapter03/state.js';
import {createFarmState} from '../v50/chapter04/state.js';
import {createContainmentThreat} from '../v50/chapter04/threat.js';
import {createFinalChapterState,FINAL_RESTORE_POSES} from '../v50/chapter05/state.js';
import {register} from 'node:module';
import {readFile,access} from 'node:fs/promises';
import {readProgress,writeProgress,PROGRESS_KEY} from '../v50/shared/progress.js';

const step=1/60;
function tick(state,seconds,input,events=[]){
  for(let i=0;i<Math.ceil(seconds/step);i++)events.push(...state.update(step,typeof input==='function'?input(i*step):input));
  return events;
}
function walk(state,from,to,extra={},events=[]){
  const duration=Math.hypot(to[0]-from[0],to[2]-from[2])/1.25,frames=Math.max(1,Math.ceil(duration/step));
  for(let i=1;i<=frames;i++){
    const t=i/frames,position=from.map((v,j)=>v+(to[j]-v)*t);
    const input=typeof extra==='function'?extra():extra;
    events.push(...state.update(duration/frames,{...input,position}));
  }
  return events;
}
function storageFixture(){const values=new Map(),writes=[];return{values,writes,getItem:key=>values.get(key)??null,setItem(key,value){values.set(key,value);writes.push(key);}};}
function corridorInput(position){return{position,lookingAt048:false,lookingAtCctv:false,lookingAtAdult:false,adultRetreated:false};}
function immediateWalkAfter048(){
  const state=createCorridorState(),events=[];
  state.update(step,corridorInput([0,1.47,-3.1]));
  events.push(...state.interact('door048'));
  assert.ok(events.includes('door048-attempt'));
  // Holding W immediately after E is the route that previously left the player
  // beyond the CCTV while earlier voice beats were still queued.
  walk(state,[0,1.47,-3.1],[0,1.47,-13.4],()=>({lookingAtCctv:false,lookingAtAdult:false,adultRetreated:false}),events);
  let retreatElapsed=0;
  tick(state,14,()=>{
    if(state.stage==='adult-retreating')retreatElapsed+=step;
    return{...corridorInput([0,1.47,-13.4]),adultRetreated:retreatElapsed>1.8};
  },events);
  return{state,events};
}

test('CH02 holding W immediately after the 048 handle never requires returning to aim at the camera or bird',()=>{
  const {state,events}=immediateWalkAfter048();
  assert.equal(state.stage,'control-ready');assert.equal(state.canOpenControl,true);assert.equal(state.complete,false);
  const expected=['door048-attempt','door048-help','door048-help-stop','door048-coo','cctv-track','cctv-settled','adult-appeared','adult-observed','adult-retreat','rear-door-slam','corridor-blackout','control-ready'];
  let at=-1;for(const event of expected){const next=events.indexOf(event);assert.ok(next>at,event+' must retain authored order');at=next;assert.equal(events.filter(e=>e===event).length,1);}
  assert.deepEqual(state.interact('control-door'),['control-unlock']);
  assert.equal(state.update(step,{position:[0,1.47,-16],controlDoorOpen:false}).includes('chapter02-complete'),false);
  assert.ok(state.update(step,{position:[0,1.47,-16],controlDoorOpen:true}).includes('chapter02-complete'));
});

test('CH02 still requires two physical handle actions, and pause cannot create proximity credits',()=>{
  const state=createCorridorState();state.update(step,corridorInput([0,1.47,-3.1]));
  tick(state,8,{position:[0,1.47,-4],lookingAt048:true});
  assert.equal(state.stage,'door048-help');assert.equal(state.canOpenControl,false,'aiming alone cannot replace the handle');
  assert.ok(state.interact('door048').includes('door048-attempt'));
  state.setPaused(true);walk(state,[0,1.47,-4],[0,1.47,-13.4]);state.setPaused(false);
  tick(state,12,{position:[0,1.47,-13.4]});
  assert.equal(state.canOpenControl,false,'paused traversal must not invent a camera encounter');
  assert.equal(state.interact('control-door').length,0);
  walk(state,[0,1.47,-13.4],[0,1.47,-8.3]);
  tick(state,12,{position:[0,1.47,-8.3],adultRetreated:true});
  assert.equal(state.canOpenControl,true);assert.equal(state.complete,false);
});

test('new campaign progresses through five real controllers and ends only after manual escape and final media completion',()=>{
  const storage=storageFixture();const checkpoints=[];
  const save=(chapter,checkpoint)=>{assert.equal(writeProgress(storage,chapter,checkpoint),true);checkpoints.push(readProgress(storage));};
  const room=createChapterState();room.start();
  for(let t=0;t<WAKE_DURATION+.1;t+=step)room.advance(step);
  assert.equal(room.phase,'explore');assert.equal(room.canOpenDoor,false);
  assert.equal(room.inspectPhone(),true);for(let t=0;t<.5;t+=step)room.advance(step,{nearCurtain:true});
  assert.equal(room.openCurtain(),true);for(let t=0;t<18.1;t+=step)room.advance(step);
  assert.equal(room.canOpenDoor,true);assert.equal(room.enterCorridor(),true);save(2,'corridor-enter');

  const {state:corridor}=immediateWalkAfter048();
  assert.deepEqual(corridor.interact('control-door'),['control-unlock']);
  assert.ok(corridor.update(step,{position:[0,1.47,-16.1],controlDoorOpen:true}).includes('chapter02-complete'));save(3,'control-enter');

  const control=createControlRoomState();control.update(step,{position:[0,1.47,-16.6]});
  control.update(step,{position:[0,1.47,-19.3]});assert.deepEqual(control.interact('unlock'),['unlock-unavailable']);
  control.update(step,{position:[.95,1.47,-17.7]});assert.ok(control.interact('archive').includes('archive-start'));
  tick(control,2,{position:[.95,1.47,-17.7],viewingArchive:true});
  control.setPaused(true);tick(control,20,{position:[.95,1.47,-17.7],viewingArchive:true});assert.equal(control.archiveViewed,false);control.setPaused(false);
  tick(control,2.1,{position:[.95,1.47,-17.7],viewingArchive:true});assert.equal(control.canUnlock,true);
  control.update(step,{position:[0,1.47,-19.3]});assert.deepEqual(control.interact('unlock'),['passage-unlock']);
  const controlExit=control.update(step,{position:[0,1.47,-25.3],exitDoorOpen:true});assert.ok(controlExit.includes('farm-enter'));save(4,'farm-threshold');

  const farm=createFarmState();farm.update(step,{position:[0,1.47,-25.3]});assert.deepEqual(farm.interact('reveal-door'),['reveal-door-open']);
  farm.update(step,{position:[0,1.47,-27],revealDoorOpen:true});
  walk(farm,[0,1.47,-27],[0,1.47,-30.4]);walk(farm,[0,1.47,-30.4],[-4.9,1.47,-30.4]);
  assert.ok(farm.interact('feeding-apparatus').includes('feeding-start'));
  tick(farm,8.1,{position:[-4.9,1.47,-30.4]});assert.equal(farm.feedingComplete,true);
  walk(farm,[-4.9,1.47,-30.4],[-4.9,1.47,-34]);walk(farm,[-4.9,1.47,-34],[0,1.47,-34]);walk(farm,[0,1.47,-34],[0,1.47,-42.3]);
  tick(farm,1.3,{position:[0,1.47,-42.3]});assert.equal(farm.blackout,true);save(4,'farm-blackout');
  const threat=createContainmentThreat();tick(threat,9,{position:[-.4,1.47,-43],active:true});assert.equal(threat.failed,true);
  farm.restore(readProgress(storage).checkpoint);threat.reset();
  tick(threat,4,{position:[0,1.47,-43],active:true});assert.equal(threat.safe,true);assert.equal(threat.failed,false);
  farm.update(step,{position:[-.4,1.47,-44.5]});assert.equal(threat.canReachLever([-.4,1.47,-44.5]),true);
  assert.deepEqual(farm.interact('emergency-lever'),['escape-gate-open']);
  threat.update(step,{position:[-.4,1.47,-44.5],active:true,leverUsed:true});assert.equal(threat.diagnostics.sensorPhase,'disabled');
  const farmExit=farm.update(step,{position:[12.35,1.47,-49],exitGateOpen:true});assert.ok(farmExit.includes('chapter04-complete'));save(4,'chapter04-complete');
  assert.equal(checkpoints.at(-1).chapter,5);assert.equal(checkpoints.at(-1).checkpoint,'final-stairs');

  const final=createFinalChapterState();final.update(step,{position:[12.35,1.47,-49]});
  walk(final,[12.35,1.47,-49],[22.3,5.07,-49]);assert.deepEqual(final.interact('surface-door'),['surface-door-open']);
  final.update(step,{position:[24.3,5.07,-49],exitDoorOpen:false});assert.equal(final.streetEntered,false);
  assert.ok(final.update(step,{position:[24.3,5.07,-49],exitDoorOpen:true}).includes('street-entered'));save(5,'street-enter');
  walk(final,[24.3,5.07,-49],[30.2,5.07,-49],{exitDoorOpen:true});
  const endingEvents=tick(final,9,{position:[30.2,5.07,-49],exitDoorOpen:true});assert.ok(endingEvents.includes('pigeons-attention'));assert.ok(endingEvents.includes('city-silence'));assert.ok(endingEvents.includes('ending-request'));
  assert.equal(final.complete,false,'CCTV/media completion is a real final gate');
  assert.deepEqual(final.finishEnding(),['chapter05-complete']);save(5,'chapter05-complete');
  assert.equal(readProgress(storage).chapter,5);assert.equal(readProgress(storage).checkpoint,'chapter05-complete');
  assert.ok(storage.writes.every(key=>key===PROGRESS_KEY),'the full campaign only writes its isolated save');
});

test('each final checkpoint resumes the intended playable or ending phase and never silently credits an unfinished ending',()=>{
  const storage=storageFixture();
  for(const checkpoint of Object.keys(FINAL_RESTORE_POSES)){
    writeProgress(storage,5,checkpoint);const state=createFinalChapterState();state.restore(readProgress(storage).checkpoint);
    const pose=FINAL_RESTORE_POSES[checkpoint].position;
    if(checkpoint==='final-stairs')assert.deepEqual(state.interact('surface-door'),[]);
    else if(checkpoint==='ending-start'){
      const events=state.update(step,{position:pose});assert.deepEqual(events,['ending-request']);assert.equal(state.complete,false);
      assert.deepEqual(state.finishEnding(),['chapter05-complete']);
    }else if(checkpoint==='chapter05-complete')assert.equal(state.complete,true);
    else assert.equal(state.canMove,true);
  }
});


test('entering CH05 relinquishes the farm video pool even when the CCTV render target was released earlier',async()=>{
  register('../tools/node-import-map.mjs',import.meta.url);
  const {createMediaView}=await import('../v50/shared/media-view.js');
  class Element{
    constructor(){this.dataset={};this.children=[];this.parentElement=null;this.listeners={};}
    append(node){node.parentElement=this;this.children.push(node);}
    prepend(node){this.append(node);}
    insertBefore(node){node.parentElement=this;}
    querySelector(){return null;}
    addEventListener(name,fn){this.listeners[name]=fn;}
    remove(){this.parentElement=null;}
  }
  const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  const actions=new Element();actions.append(get('video-play'));actions.append(get('video-pause'));
  const doc={getElementById:get,createElement:()=>new Element()};
  let visible=['feeding'],poolUpdates=0;
  const feeds={getStatus:()=>({sourceConfigured:true,state:'playing'}),getVideoElement:()=>null,
    setVisible(ids){visible=[...ids];},update(){poolUpdates++;},pauseAll(){visible=[];}};
  const cctv={videoFeeds:feeds,selected:'049',getDisplayStamp:()=>''};
  const view=createMediaView({cctv,farm:null,camera:null,document:doc});
  view.update({activeChapter:5,running:true,currentScreen:null});
  assert.deepEqual(visible,[],'an offscreen human video must not continue decoding through the street');assert.ok(poolUpdates>0);
  // The terminal's own controller retains ownership when back in chapter03.
  visible=['archive049'];view.update({activeChapter:3,running:true,currentScreen:null});assert.deepEqual(visible,['archive049']);
  view.dispose();
});


test('CH04 and CH05 combined collision fields leave a continuous real seam and only the final closed door blocks the route',async()=>{
  register('../tools/node-import-map.mjs',import.meta.url);
  const THREE=await import('room-module-2');
  const {createChapter04}=await import('../v50/chapter04/scene.js');
  const {createChapter05}=await import('../v50/chapter05/scene.js');
  const scene=new THREE.Scene(),farm=createChapter04(scene),surface=createChapter05(scene);
  const zones=[...farm.floorZones,...surface.floorZones],colliders=[...farm.colliders,...surface.colliders];
  const canStand=(x,z)=>zones.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ)&&!colliders.some(b=>{
    if(b.disabled)return false;const cx=Math.max(b.minX,Math.min(x,b.maxX)),cz=Math.max(b.minZ,Math.min(z,b.maxZ));return(x-cx)**2+(z-cz)**2<.22**2;
  });
  farm.setActive(true);farm.openEscape();for(let i=0;i<180;i++)farm.update(step);
  for(let x=12.35;x<23.3;x+=.025)assert.ok(canStand(x,-49),'combined colliders block stairs at '+x);
  assert.equal(surface.floorHeightAt(12.35,-49),-.13);assert.equal(canStand(23.8,-49),false);
  surface.setActive(true);surface.exitDoor.setOpen(true);for(let i=0;i<180;i++)surface.update(step,{playerPosition:new THREE.Vector3(25,5.07,-49)});
  for(let x=23.3;x<42.7;x+=.025)assert.ok(canStand(x,-49),'combined colliders block street at '+x);
  surface.dispose();farm.dispose();
});


test('separate deployed entry resolves its complete local module graph and offers the exact three book destinations',async()=>{
  const entry=new URL('../playtest.html',import.meta.url),html=await readFile(entry,'utf8');
  const entryModule=html.match(/<script\s+type="module"\s+src="([^"]+)"/);
  assert.ok(entryModule,'playtest requires its real module entry');
  assert.equal(new URL(entryModule[1],entry).pathname.split('/').slice(-3).join('/'),'v50/chapter01/game.js');
  const imports=JSON.parse(html.match(/<script\s+type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const pending=[new URL(entryModule[1],entry)],seen=new Set();
  while(pending.length){
    const url=pending.pop();url.search='';url.hash='';if(seen.has(url.href))continue;seen.add(url.href);
    await access(url);const source=(await readFile(url,'utf8')).replace(/\/\*[\s\S]*?\*\//g,'');
    for(const match of source.matchAll(/\b(?:import\s*(?:\(\s*|[\w*{},$\s]+?\bfrom\s*)?|export\s+[\w*{},$\s]+?\bfrom\s*)['"]([^'"]+)['"]/g)){
      const specifier=match[1];if(/^https?:/.test(specifier))continue;
      const next=specifier.startsWith('.')?new URL(specifier,url):imports[specifier]?new URL(imports[specifier],entry):null;
      assert.ok(next,`Unmapped browser module ${specifier} in ${url.pathname}`);pending.push(next);
    }
  }
  assert.ok([...seen].some(url=>url.includes('/chapter05/scene.js')),'lazy surface scene must resolve from the built entry');
  assert.ok([...seen].some(url=>url.includes('/shared/ending.js')),'ending controller must resolve from the built entry');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length,'duplicate DOM IDs can bind a control to the wrong screen');
  for(const [id,expected] of[
    ['book-kyobo','https://product.kyobobook.co.kr/detail/S000222085358'],
    ['book-aladin','https://aladin.kr/p/7hCFk'],
    ['book-yes24','https://www.yes24.com/product/goods/202614619']
  ]){
    const tag=html.match(new RegExp(`<a\\s+id="${id}"[^>]+>`))?.[0];
    assert.ok(tag,`${id} is reachable from the ending`);
    assert.equal(tag.match(/href="([^"]+)"/)[1],expected);
    assert.match(tag,/rel="[^"]*noopener/);assert.match(tag,/target="_blank"/);
  }
});
