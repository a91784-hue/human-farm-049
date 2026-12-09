import{register}from'node:module';
import test from'node:test';
import assert from'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const{createFarmState,FARM_CHECKPOINTS}=await import('../v70/chapter04/state.js');
const{createChapter04}=await import('../v70/chapter04/scene.js');
const{createContainmentThreat}=await import('../v70/chapter04/threat.js');
const{createFinalChapterState}=await import('../v70/chapter05/state.js');
const oldState=await import('../v60/chapter04/state.js');
const progress=await import('../v70/shared/progress.js');
const oldProgress=await import('../v60/shared/progress.js');
const falseLooks={lookingAt049:false,lookingAtFeeding:false,lookingAtGlass:false,lookingAtConditioning:false,lookingAtCctv:false,cctvDetected:false};
function advance(state,seconds,position,extra={}){const events=[];for(let i=0;i<Math.ceil(seconds*60);i++)events.push(...state.update(1/60,{position,revealDoorOpen:true,exitGateOpen:false,...falseLooks,...extra}));return events;}

test('main path starts feeding without inspecting a gallery, aiming or pressing E',()=>{
 const state=createFarmState();advance(state,.1,[0,1.47,-25.25]);assert.equal(state.stage,'threshold');
 assert.deepEqual(state.interact('reveal-door'),['reveal-door-open']);advance(state,.1,[0,1.47,-27]);assert.equal(state.revealed,true);
 advance(state,8,[0,1.47,-28]);assert.equal(state.feedingStarted,false,'reveal still leaves agency to approach the facility');
 const events=advance(state,.5,[0,1.47,-30.3]);assert.ok(events.includes('feeding-start'));assert.equal(state.diagnostics.feedingTrigger,'route');
 assert.equal(state.availableActions.includes('emergency-lever'),false);
});

test('already-far player progresses through late feeding, detection and blackout on the east exit branch',()=>{
 const state=createFarmState();state.restore('farm-revealed');
 const events=advance(state,12,[10.8,1.47,-49]);
 for(const name of['feeding-start','feeding-complete','conditioning-cue','security-detected','rear-barrier-close','farm-blackout','emergency-power'])assert.equal(events.filter(e=>e===name).length,1,name);
 assert.equal(state.blackout,true);assert.equal(state.canUseLever,true);assert.equal(state.escapeOpen,false);assert.equal(state.complete,false);
 assert.deepEqual(state.interact('emergency-lever'),[],'lever never operates remotely from the exit gate');
 assert.equal(advance(state,15,[10.8,1.47,-49]).length,0,'late-stage cues are idempotent and waiting never auto-opens escape');
});

test('rear barrier only closes while player is safely beyond it even if route credit was earned before returning',()=>{
 const state=createFarmState();state.restore('farm-revealed');advance(state,.5,[0,1.47,-38]);
 advance(state,10,[0,1.47,-35]);assert.equal(state.stage,'detected');assert.equal(state.barrierClosed,false);
 advance(state,.1,[0,1.47,-42.3]);assert.equal(state.barrierClosed,true);
});

function canStand(farm,x,z){
 const passage=x>=-.72&&x<=.72&&z>=-25.6&&z<=-20.14;
 if(!passage&&!farm.floorZones.some(f=>x>=f.minX&&x<=f.maxX&&z>=f.minZ&&z<=f.maxZ))return false;
 return !farm.colliders.some(c=>{if(c.disabled)return false;const cx=Math.max(c.minX,Math.min(x,c.maxX)),cz=Math.max(c.minZ,Math.min(z,c.maxZ));return(x-cx)**2+(z-cz)**2<.22**2;});
}
function physicalCampaign(){
 const farm=createChapter04(new THREE.Scene()),state=createFarmState(),threat=createContainmentThreat(),events=[];farm.setActive(true);let position=[0,1.47,-25.25];
 function process(batch){for(const event of batch){events.push(event);if(event==='reveal-door-open')farm.revealDoor.setOpen(true);if(event==='feeding-start')farm.startFeeding();if(event==='conditioning-cue')farm.startConditioning();if(event==='security-detected')farm.startAlarm();if(event==='rear-barrier-close')farm.blockDoor.setOpen(false);if(event==='farm-blackout'){farm.setEmergency(true);threat.reset();}if(event==='escape-gate-open')farm.openEscape();}}
 function step(){process(state.update(1/60,{position,revealDoorOpen:farm.revealDoor.amount>.85,exitGateOpen:farm.exitDoor.amount>.85,flashlightOn:true,...falseLooks}));farm.update(1/60,{playerPosition:new THREE.Vector3(...position),phase:state.stage});threat.update(1/60,{position,active:state.hazardEnabled,leverUsed:state.escapeOpen});assert.equal(threat.failed,false,'ordinary route reaches lever without automatic failure');}
 function hold(seconds){for(let i=0;i<Math.ceil(seconds*60);i++)step();}
 function move(points,speed=1.25){for(const end of points){const start=[position[0],position[2]],steps=Math.max(1,Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/speed*60));for(let i=1;i<=steps;i++){position=[start[0]+(end[0]-start[0])*i/steps,1.47,start[1]+(end[1]-start[1])*i/steps];assert.ok(canStand(farm,position[0],position[2]),'physical route blocked at '+position.join(','));step();}}}
 return{farm,state,threat,events,process,hold,move,get position(){return position;}};
}

test('real 0.22m player route works from reveal through blackout, manual lever and Chapter 05 with every look flag false',()=>{
 const run=physicalCampaign();run.hold(.1);run.process(run.state.interact('reveal-door'));run.hold(1.6);
 run.move([[0,-27],[0,-30.5],[0,-38],[0,-42.5],[-.35,-43.5],[-.35,-44.55]]);
 assert.equal(run.state.blackout,true);assert.equal(run.state.escapeOpen,false);assert.ok(run.threat.canReachLever(run.position),'lever sight line is clear around the real shield');
 run.process(run.state.interact('emergency-lever'));assert.equal(run.state.escapeOpen,true);
 run.move([[-.35,-45],[0,-46],[0,-49],[12.4,-49]]);
 assert.equal(run.state.complete,true);assert.equal(run.farm.exitDoor.blocker.disabled,true);assert.equal(run.events.filter(e=>e==='chapter04-complete').length,1);
 const final=createFinalChapterState();assert.ok(final.update(1/60,{position:run.position}).includes('final-stairs'));assert.equal(final.stage,'stairs');
 run.farm.dispose();
});

test('all V60 farm checkpoints restore in V70 without inventing a locked progression key',()=>{
 assert.deepEqual(FARM_CHECKPOINTS,oldState.FARM_CHECKPOINTS);
 for(const cp of FARM_CHECKPOINTS){const state=createFarmState();assert.equal(state.restore(cp),cp);if(cp==='farm-blackout')assert.equal(state.canUseLever,true);if(cp==='escape-open')assert.equal(state.escapeOpen,true);}
 const state=createFarmState();state.restore('farm-revealed');state.setPaused(true);advance(state,20,[0,1.47,-40]);assert.equal(state.feedingStarted,false);state.setPaused(false);advance(state,.5,[0,1.47,-40]);assert.equal(state.feedingStarted,true);
});

test('V70 save is isolated, reads V60 without writing it, and migrates farm completion to Chapter 05',()=>{
 assert.equal(progress.PROGRESS_KEY,'human-farm:v70:progress:v1');assert.notEqual(progress.PROGRESS_KEY,oldProgress.PROGRESS_KEY);
 const map=new Map(),writes=[],storage={getItem:key=>map.get(key)??null,setItem(key,value){writes.push(key);map.set(key,value);}};
 for(const cp of FARM_CHECKPOINTS){map.clear();writes.length=0;const legacy=JSON.stringify({version:1,chapter:4,checkpoint:cp,savedAt:'2026-12-09T00:00:00Z'});map.set(oldProgress.PROGRESS_KEY,legacy);const saved=progress.readProgress(storage);assert.equal(saved.chapter,cp==='chapter04-complete'?5:4);assert.equal(saved.checkpoint,cp==='chapter04-complete'?'final-stairs':cp);assert.equal(writes.length,0);assert.equal(map.get(oldProgress.PROGRESS_KEY),legacy);assert.equal(progress.writeProgress(storage,5,'final-stairs'),true);assert.deepEqual(writes,[progress.PROGRESS_KEY]);assert.equal(map.get(oldProgress.PROGRESS_KEY),legacy);}
});
