import * as THREE from 'room-module-2';
import { GLTFLoader } from 'room-module-23';
import { RoomEnvironment } from 'room-module-24';
import { RectAreaLightUniformsLib } from 'room-module-25';
import { createGamePipeline,freezeStaticObjects,disableUnusedLight } from '../shared/rendering.js?v=20261209.70';
import { createHorrorCameraMotion } from '../shared/camera.js?v=20261209.70';
import { createSceneProfiler } from '../shared/performance.js?v=20261209.70';
import { readProgress,writeProgress } from '../shared/progress.js?v=20261209.70';
import { createChapter02 } from '../chapter02/scene.js?v=20261209.70';
import { createCorridorState } from '../chapter02/state.js?v=20261209.70';
import { createCurtainController } from '../../src/room-module-5.js';
import { mergeStaticModel } from '../../src/room-module-21.js';
import { buildArchitecture } from '../chapter02/architecture.js?v=20261209.70';
import { createFacility } from './facility.js?v=20261209.70';
import { createChapterAudio } from './audio.js?v=20261209.70';
import { createChapterState,WAKE_DURATION } from './state.js?v=20261209.70';
import { readSettings,writeSettings } from '../shared/settings.js?v=20261209.70';
import { createChapter03 } from '../chapter03/scene.js?v=20261209.70';
import { createCCTV } from '../chapter03/cctv.js?v=20261209.70';
import { createControlRoomState } from '../chapter03/state.js?v=20261209.70';
import { optimizeModelTextures } from '../shared/resources.js?v=20261209.70';
import { createFarmState } from '../chapter04/state.js?v=20261209.70';
import { createChapter04 } from '../chapter04/scene.js?v=20261209.70';
import { createMediaView } from '../shared/media-view.js?v=20261209.70';
import { createPrologue } from '../shared/prologue.js?v=20261209.70';
import { createNarrativeDirector } from '../shared/director.js?v=20261209.70';
import { createContainmentThreat } from '../chapter04/threat.js?v=20261209.70';
import { createContainmentVisual } from '../chapter04/threat-visual.js?v=20261209.70';
import { createFinalChapterState,FINAL_RESTORE_POSES } from '../chapter05/state.js?v=20261209.70';
import { createEnding } from '../shared/ending.js?v=20261209.70';
import { applyDecayToRoot } from '../shared/decay.js?v=20261209.70';
import { prepareCaptiveAssets, createCaptiveResidents, createSleepingCaptive, createSubject } from '../shared/captive.js?v=20261209.70';
import { createLocomotion } from '../shared/locomotion.js?v=20261209.70';
import { createCellFurnishings,createCaptiveSeatSupports } from '../shared/cell-furnishings.js?v=20261209.70';
import { createFlashlight,estimateFocusDistance } from '../shared/flashlight.js?v=20261209.70';

import { createIdentityInspection } from '../shared/identity.js?v=20261209.70';
import { createCorridorSubjects } from '../chapter02/subjects.js?v=20261209.70';
import { createFacilitySoundscape } from '../shared/facility-soundscape.js?v=20261209.70';

const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const dev=params.get('dev')==='1',review=params.get('review')==='facility';
let storage;try{storage=window.localStorage;}catch{storage={getItem:()=>null,setItem:()=>{throw Error('Storage unavailable');}};}
const prefs=readSettings(storage),story=createChapterState(),audio=createChapterAudio({volume:prefs.volume});
const diagnostic={build:'v70-human-farm-built-in-campaign',errors:[],warnings:[],assets:[],qualityStatus:'awaiting user review',observerVoice:'temporary Microsoft Heami synthesis',stage:'loading'};
const director=createNarrativeDirector(),threat=createContainmentThreat();
let identity,identityPose,corridorSubjects,soundscape,cctvSubjects={},endingSubject,titleSubject,lastTitleFrame=0;
let residents,captiveSeats,sleepingCaptive,cinematicZone=null,deviceCameraPose=null,cinematicSky=null,cinematicSkyColor=null;
let prologue,ending,finalScene,finalPromise,sceneMaterials,endingSubjectCamera,endingRun=null,finalEventLog=[],voiceManifest={},threatVisual,roomBeatUntil=0,directorLog=[];
const keys=new Set(),models=new Map(),colliders=[],forward=new THREE.Vector3();
const screens=['title-screen','pause-screen','settings-screen','credits-screen','confirm-screen','phone-screen','end-screen','pointer-screen','device-screen','archive-screen','failure-screen'];
let scene,camera,renderer,pipeline,world,facility,curtain,phone,phoneScreen,phoneGlow,cellFurnishings,locomotion,focusColliders=[];
let corridor,profiler,cameraMotion,benchmarkFrozen=false,activeChapter=1,lightZone='room',facilityLightPose;
const corridorStory=createCorridorState(),controlStory=createControlRoomState(),farmStory=createFarmState(),finalStory=createFinalChapterState();
let controlRoom,cctv,farm,flashlight,mediaView,devicePose=null,controlEventLog=[],entranceSealed=false;
let farmEventLog=[],farmDoorSealed=false,nextSprintBreath=0;
let corridorEventLog=[],roomVisible=true;
let currentScreen='loading',returnScreen='title-screen',running=false,ready=false,stopped=false,reviewSession=false;
let yaw=Math.PI,pitch=-.12,last=0,gameTime=0,stepDistance=0,captionUntil=0,hintUntil=0,interactable=null;
let drag=false,ignoreLockLoss=false,runToken=0,lastPerf=0,frames=[],lastFrameMs=0,dirty=true;
const phonePosition=new THREE.Vector3(-1.04,.818,4.13),windowPosition=new THREE.Vector3(0,1.4,5.6),doorPosition=new THREE.Vector3(.13,1,0);

function caption(text,duration=3,force=false){$('caption').textContent=(prefs.subtitles||force)?text:'';captionUntil=gameTime+duration;}
function hideHUD(){for(const id of ['reticle','interaction-prompt','control-hint'])$(id).hidden=true;}
function setScreen(id){
  if(id){$('threat-indicator').hidden=true;$('threat-label').hidden=true;}
  for(const name of screens)$(name).hidden=name!==id;currentScreen=id;
  const device=id==='device-screen'||id==='archive-screen',paused=!!id&&!device;
  story.setPaused(paused);corridorStory.setPaused(paused);controlStory.setPaused(paused);farmStory.setPaused(paused);finalStory.setPaused(paused);audio.setPaused(paused);
  if(id){locomotion?.stop();hideHUD();keys.clear();releasePointer();requestAnimationFrame(()=>$(id)?.querySelector('button:not(:disabled),input,select')?.focus());}
  else $('canvas').focus();
}
function closeDevice(){if(deviceCameraPose){camera.position.copy(deviceCameraPose.position);yaw=deviceCameraPose.yaw;pitch=deviceCameraPose.pitch;camera.rotation.set(pitch,yaw,0,'YXZ');}deviceCameraPose=null;devicePose=null;resetFeet();capturePointer();}
function showDevice(id){if(!deviceCameraPose)deviceCameraPose={position:camera.position.clone(),yaw,pitch};devicePose=camera.position.clone();const archive=id==='archive-screen';setCamera(archive?[1.25,1.22,-17.96]:[-1.30,1.38,-17.92],archive?[1.42,.97,-18.964]:[-1.42,1.15,-18.94]);setScreen(id);dirty=true;}

function releasePointer(){if(document.pointerLockElement){ignoreLockLoss=true;document.exitPointerLock();}}
function pause(){if(ending?.active){ending.pause();return;}if(!running||currentScreen==='end-screen')return;setScreen('pause-screen');}
async function capturePointer(){
  const token=runToken,requestedScreen=currentScreen;
  if(!running||ending?.active)return false;
  if(dev&&$('dev-drag').checked){setScreen(null);return true;}
  try{await $('canvas').requestPointerLock();
    if(token!==runToken||!running||currentScreen!==requestedScreen){if(token===runToken||!running)releasePointer();return false;}
    if(document.pointerLockElement!==$('canvas'))throw Error('Pointer lock was not granted');setScreen(null);return true;}
  catch(error){if(token!==runToken||!running||currentScreen!==requestedScreen)return false;diagnostic.warnings.push('Pointer lock: '+error.message);$('pointer-message').textContent='마우스 시점 제어를 허용한 뒤 계속하기를 눌러 주세요. PC Chrome 또는 Edge에서 플레이할 수 있습니다.';setScreen('pointer-screen');return false;}
}
function resetFeet(){if(locomotion)locomotion.reset([camera.position.x,playerFloorHeight(camera.position.x,camera.position.z),camera.position.z]);}
function setRoomModelsVisible(value){for(const [id,{group}] of models)group.visible=value&&!cellFurnishings?.hideModelIds.includes(id);if(cellFurnishings)cellFurnishings.group.visible=value;}
function setCamera(position,target){camera.position.fromArray(position);resetFeet();const d=new THREE.Vector3(...target).sub(camera.position).normalize();pitch=Math.asin(d.y);yaw=Math.atan2(-d.x,-d.z);camera.rotation.set(pitch,yaw,0,'YXZ');dirty=true;}
function canStand(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||!world.floorZones.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ))return false;
  const radius=.22;return !colliders.some(b=>{if(b.disabled)return false;const cx=Math.max(b.minX,Math.min(x,b.maxX)),cz=Math.max(b.minZ,Math.min(z,b.maxZ));return(x-cx)**2+(z-cz)**2<radius**2;});
}
function checkpoint(name,chapter=activeChapter){if(reviewSession)return;if(!writeProgress(storage,chapter,name))diagnostic.warnings.push('Save unavailable');$('continue-game').disabled=!readProgress(storage);}
function lightSurfaceObserver(night=false){
  const light=facility.lights.find(l=>l.isSpotLight);if(!light)return;
  light.position.set(30.45,6.1,-48.7);light.target.position.set(31.4,4.9,-47.48);
  light.color.set(night?'#b1c0ad':'#d5d0b6');light.intensity=night?3.2:8;
  light.distance=5;light.angle=.85;light.penumbra=.95;light.updateMatrix();light.target.updateMatrix();light.target.updateMatrixWorld(true);
}
function changeLightZone(zone){
  if(lightZone===zone)return;
  // Return the borrowed spotlight before any facility/zone lighting modifies it.
  flashlight?.setActive(false);lightZone=zone;
  corridor.setActive(false);controlRoom?.setActive(false);farm?.setActive(false);finalScene?.setActive(false);facility.setLightingActive(false);
  if(zone==='surface'){finalScene?.setActive(true);flashlight?.setActive(true);lightSurfaceObserver();}
  else if(zone==='farm'){farm.setActive(true);flashlight?.setActive(true);}
  else if(zone==='control')controlRoom.setActive(true);
  else if(zone==='corridor')corridor.setActive(true);
  else {
    for(const pose of facilityLightPose){const l=pose.light;l.position.copy(pose.position);l.quaternion.copy(pose.quaternion);l.color.copy(pose.color);if(l.isSpotLight&&pose.target){l.target.position.copy(pose.target);l.target.updateMatrix();l.target.updateMatrixWorld(true);l.distance=pose.distance;l.angle=pose.angle;l.penumbra=pose.penumbra;}if(l.isRectAreaLight){l.width=pose.width;l.height=pose.height;}l.updateMatrix();}
    facility.setLightingActive(true);
  }
  const desk=world.lights.find(l=>l.name==='desk_practical');if(desk)desk.intensity=zone==='room'?3.4:0;
  flashlight?.setActive(true);scene.environmentIntensity=zone==='surface'?.12:.065;
  if(scene.fog){scene.fog.color.set(zone==='surface'?'#667271':'#101714');scene.fog.density=zone==='surface'?.003:zone==='farm'?.014:.018;}
  dirty=true;
}
function resetWorld(){
  if(titleSubject)titleSubject.group.visible=false;identity?.end('reset');identityPose=null;identity?.reset();corridorSubjects?.reset();soundscape?.reset();if(endingSubject)endingSubject.group.visible=false;
  if(cinematicSky&&cinematicSkyColor)cinematicSky.color.copy(cinematicSkyColor);
  ending?.cancel();endingRun=null;endingSubjectCamera=null;audio.stopEnding?.();finalStory.start();finalScene?.reset();finalScene?.setActive(false);finalEventLog=[];
  threat.reset();threatVisual?.reset();director.reset({chapter:1});directorLog=[];roomBeatUntil=0;
  flashlight?.reset();residents?.reset();sleepingCaptive?.setVisible(false);cinematicZone=null;deviceCameraPose=null;activeChapter=1;corridorStory.start();controlStory.start();farmStory.start();corridorEventLog=[];controlEventLog=[];farmEventLog=[];nextSprintBreath=0;entranceSealed=farmDoorSealed=false;devicePose=null;cameraMotion.reset();farm?.reset();
  corridor.reset();controlRoom.reset();cctv?.resume();cctv?.setFeed('049');lightZone='corridor';changeLightZone('room');
  world.door.reset();facility.reset();facility.group.visible=false;resetCurtain();
  world.group.visible=true;setRoomModelsVisible(true);
  if(curtain.right)curtain.right.visible=true;phone.visible=true;roomVisible=true;renderer.shadowMap.needsUpdate=true;
}
function restoreCorridor(cp){
  director.reset({chapter:2,checkpoint:cp});activeChapter=2;story.finishReview();corridorStory.restore(cp);changeLightZone('corridor');
  world.door.setOpen(true);for(let i=0;i<100;i++)world.door.update(.1);
  openCurtainInstant();facility.revealInstant();facility.setLightingActive(false);corridor.setActive(true);
  facility.group.visible=false;audio.setAmbientMode('facility');audio.setZone('corridor');
  const positions={'corridor-enter':[.12,1.47,-1.1],'door048-silent':[0,1.47,-4.3],'cctv-seen':[0,1.47,-7.1],'adult-seen':[0,1.47,-7.1],'corridor-blackout':[0,1.47,-11],'control-open':[0,1.47,-13.3]};
  setCamera(positions[cp]||positions['corridor-enter'],[0,1.2,-20]);
  if(['cctv-seen','adult-seen','corridor-blackout','control-open'].includes(cp))corridor.setCCTVTracking(true);
  if(cp==='adult-seen')corridor.bird.setStage('observe');
  if(['corridor-blackout','control-open'].includes(cp)){corridor.blackout(3);world.door.setOpen(false);}
  if(cp==='control-open'){corridor.controlDoor.setOpen(true);for(let i=0;i<100;i++)corridor.controlDoor.update(.1);}
}
function restoreControl(cp='control-enter'){
  restoreCorridor('control-open');director.reset({chapter:3,checkpoint:cp});activeChapter=3;controlStory.restore(cp);entranceSealed=true;
  corridor.controlDoor.reset();changeLightZone('control');audio.setZone('control');audio.setAmbientMode('facility');
  setCamera([0,1.47,-16.6],[-1.42,1.12,-18.94]);cctv?.setFeed(controlStory.feed);
  if(controlStory.canExit){controlRoom.setRecordStatus({unlocked:true});for(let i=0;i<100;i++)controlRoom.exitDoor.update(.1);}
}
function restoreFarm(cp='farm-threshold'){
  restoreControl('passage-open');director.reset({chapter:4,checkpoint:cp});threat.reset();activeChapter=4;controlStory.restore('chapter03-complete');farmStory.restore(cp);
  const flags=farmStory.restoreFlags;
  farm.revealDoor.setOpen(flags.revealDoorOpen);farm.blockDoor.setOpen(!flags.barrierClosed);farm.exitDoor.setOpen(flags.exitGateOpen);
  for(let i=0;i<100;i++){farm.revealDoor.update(.1);farm.blockDoor.update(.1);farm.exitDoor.update(.1);}
  if(flags.feedingComplete){farm.startFeeding();farm.startConditioning();farm.setActive(true);for(let i=0;i<100;i++)farm.update(.1,{phase:'restored'});}
  if(flags.barrierClosed)farm.startAlarm();farm.setEmergency(flags.blackout);if(flags.exitGateOpen)farm.openEscape();
  const poses={'farm-threshold':[0,1.47,-25.3],'farm-revealed':[0,1.47,-27.1],'feeding-complete':[-4.85,1.47,-33.7],'farm-blackout':[0,1.47,-43],'escape-open':[0,1.47,-45.2],'chapter04-complete':[12.35,1.47,-49]};
  const pose=poses[cp]||poses['farm-threshold'];setCamera(pose,cp==='feeding-complete'?farm.anchors.conditionWindow.toArray():cp==='farm-blackout'?farm.anchors.lever.toArray():[0,1.4,pose[2]-5]);
  changeLightZone('farm');flashlight.setEnabled(true);flashlight.update(0);
  audio.setZone(flags.blackout?'service':'farm');audio.setAmbientMode('facility');audio.setSceneTension(flags.blackout?.8:.35);audio.setMachineryLevel(flags.blackout?.12:.55);cctv?.release();
  residents?.restore?.({feedingComplete:flags.feedingComplete,blackout:flags.blackout});hintUntil=gameTime+7;
}
function beginFarm(){
  void ensureFinalChapter().catch(error=>diagnostic.warnings.push('CH05 preload: '+error.message));
  director.reset({chapter:4});activeChapter=4;farmStory.start();farmDoorSealed=false;hintUntil=gameTime+7;
  audio.setZone('farm');audio.setAmbientMode('facility');audio.setMachineryLevel(.55);audio.setSceneTension(.35);cctv?.release();checkpoint('farm-threshold',4);
}
function updateZones(dt){
  if(activeChapter===5){changeLightZone('surface');
    for(const root of[cellFurnishings.group,world.group,facility.group,corridor.group,corridor.controlDoor.group,controlRoom.group,farm.group,curtain.right,phone,...[...models.values()].map(m=>m.group)])root.visible=false;
    roomVisible=false;finalScene.group.visible=true;return;
  }
  if(finalScene)finalScene.group.visible=false;
  const inCorridor=camera.position.z<-.18,inControl=activeChapter===3,inFarm=activeChapter===4;
  camera.getWorldDirection(forward);changeLightZone(inFarm?'farm':inControl?'control':inCorridor?'corridor':'room');
  corridor.group.visible=!inFarm&&(!inControl&&(world.door.amount>.01||inCorridor)||inControl&&corridor.controlDoor.amount>.01);
  corridor.controlDoor.group.visible=!inFarm&&(corridor.group.visible||inControl);
  if(inFarm&&farmStory.revealed&&!farmDoorSealed&&camera.position.z<-27.2){farmDoorSealed=true;farm.revealDoor.setOpen(false);audio.play('control-door',farm.anchors.revealDoor.toArray());}
  const thresholdView=inFarm&&camera.position.z>-29&&(farm.revealDoor.amount>.005||!farmDoorSealed);
  controlRoom.group.visible=inControl||(!inFarm&&corridor.controlDoor.amount>.02)||thresholdView;
  if(thresholdView)controlRoom.passage.visible=true;
  farm.group.visible=inFarm||(inControl&&camera.position.z<-22.5);if(inControl&&farm.group.visible)farm.updateVisibility(camera);
  if(inControl&&!entranceSealed&&camera.position.z<-16.3){entranceSealed=true;corridor.controlDoor.setOpen(false);audio.play('control-door',[0,1,-15.2]);}
  if(inControl&&entranceSealed)corridor.controlDoor.update(dt);
  const visible=!inControl&&!inFarm&&(camera.position.z>-2.2||(world.door.amount>.01&&forward.z>-.25));
  facility.group.visible=curtain.amount>.005&&visible&&(!inCorridor||forward.z>0);
  if(visible!==roomVisible){roomVisible=visible;world.group.visible=visible;setRoomModelsVisible(visible);curtain.right.visible=visible;phone.visible=visible;}
}
function resetCurtain(){if(curtain.open)curtain.toggle();for(let i=0;i<100;i++)curtain.update(.1);}
function openCurtainInstant(){if(!curtain.open)curtain.toggle();for(let i=0;i<100;i++)curtain.update(.1);}

// CH05 reuses loaded material/model sources. Construct once, compile its
// shaders during the prologue/calm CH04 route, and keep it invisible until entry.
async function ensureFinalChapter(){
  if(finalPromise)return finalPromise;if(finalScene)return finalScene;
  finalPromise=(async()=>{const started=performance.now();const {createChapter05}=await import('../chapter05/scene.js?v=20261209.70');
    finalScene=createChapter05(scene,{materials:sceneMaterials,models,sharedLight:facility.lights.find(l=>l.isRectAreaLight),createPigeonActor:facility.createActor,flockGeometry:facility.group.getObjectByName('adult_pigeons_rank_7')});
    applyDecayToRoot(finalScene.group,{clone:false,strength:.85});world.floorZones.push(...finalScene.floorZones);colliders.push(...finalScene.colliders);focusColliders.push(...finalScene.colliders);
    await renderer.compileAsync(finalScene.group,camera,scene);diagnostic.chapter05PreparationMs=performance.now()-started;return finalScene;
  })();try{return await finalPromise;}catch(error){finalPromise=null;throw error;}
}
function playerFloorHeight(x,z){return activeChapter===5&&finalScene?finalScene.floorHeightAt(x,z):world.floorHeightAt(x,z);}
function surfaceDoorAt(){
  if(!finalScene)return false;const point=finalScene.anchors.exitDoor;
  if(Math.hypot(camera.position.x-point.x,camera.position.z-point.z)>1.8)return false;
  camera.getWorldDirection(forward);if(Math.abs(forward.x)<.08)return false;
  const t=(point.x-camera.position.x)/forward.x;if(t<=0)return false;
  const y=camera.position.y+forward.y*t,z=camera.position.z+forward.z*t;
  return Math.abs(z-point.z)<.87&&y>=3.47&&y<=5.77;
}
async function beginFinalChapter(){
  const token=runToken,needsLoad=!finalScene;
  if(needsLoad){running=false;$('load-detail').textContent='지상 통로를 준비하고 있습니다.';$('loading').hidden=false;setScreen('loading');}
  try{await ensureFinalChapter();}catch(error){if(token!==runToken)return;throw error;}if(token!==runToken)return;
  activeChapter=5;finalStory.start();director.reset({chapter:4});finalScene.reset();threat.reset();threatVisual.reset();
  cctv.release();cctv.videoFeeds.setVisible([]);cctv.videoFeeds.pauseAll();audio.beginStairs(camera.position.toArray());
  changeLightZone('surface');updateZones(0);checkpoint('final-stairs',5);hintUntil=gameTime+6;dirty=true;
  if(needsLoad){$('loading').hidden=true;running=true;await capturePointer();}
}
async function restoreFinal(cp='final-stairs',token=runToken){
  try{await ensureFinalChapter();}catch(error){if(token!==runToken)return false;throw error;}if(token!==runToken)return false;restoreFarm('chapter04-complete');activeChapter=5;finalStory.restore(cp);finalScene.reset();
  const flags=finalStory.restoreFlags;finalScene.exitDoor.setOpen(flags.exitDoorOpen);for(let i=0;i<100;i++)finalScene.exitDoor.update(.1);
  if(flags.attentionStarted){finalScene.startAttention();finalScene.setWatchActive(true);}
  const pose=FINAL_RESTORE_POSES[cp]||FINAL_RESTORE_POSES['final-stairs'];setCamera(pose.position,pose.target);
  changeLightZone('surface');updateZones(0);finalScene.update(0,{camera,playerPosition:camera.position,stage:finalStory.stage});
  cctv.release();cctv.videoFeeds.setVisible([]);cctv.videoFeeds.pauseAll();
  if(flags.streetEntered){flashlight.setEnabled(false);audio.beginStreet(camera.position.toArray());}else audio.beginStairs(camera.position.toArray());
  if(flags.citySilent)audio.beginExternalObservation();hintUntil=gameTime+6;
}
function processFinalEvents(events){for(const event of events){
  finalEventLog.push({event,time:+finalStory.elapsed.toFixed(2)});
  if(event==='surface-door-open'){finalScene.exitDoor.setOpen(true);audio.play('exterior-door',finalScene.anchors.exitDoor.toArray());}
  if(event==='street-entered'){checkpoint('street-enter',5);audio.beginStreet(camera.position.toArray());flashlight.setEnabled(false);}
  if(event==='relief'){const token=runToken;audio.speakLine('YoonseoOutside',{text:'…나온 건가?',duration:2.7,onCaption:text=>{if(token===runToken)caption(text,2.7);}}).catch(error=>diagnostic.warnings.push(error.message));}
  if(event==='pigeons-noticed')audio.play('street-near-pigeon',finalScene.anchors.nearBird.toArray());
  if(event==='pigeons-attention'){checkpoint('street-observed',5);finalScene.startAttention();finalScene.setWatchActive(true);audio.play('street-flock',finalScene.anchors.flock.toArray());}
  if(event==='city-silence'){soundscape?.cue('ending');audio.beginExternalObservation();}
  if(event==='ending-request')void startFinalEnding().catch(fatal);
  if(event==='chapter05-complete')showEnd();
}}
async function startFinalEnding(){
  if(endingRun||ending.active)return;const token=runToken;endingRun=token;checkpoint('ending-start',5);
  keys.clear();releasePointer();hideHUD();$('caption').textContent='';endingSubjectCamera=camera.clone();soundscape?.cue('ending');
  if(endingSubject){endingSubject.group.position.copy(camera.position);endingSubject.group.position.y=playerFloorHeight(camera.position.x,camera.position.z);endingSubject.group.rotation.y=yaw+Math.PI;endingSubject.group.visible=true;endingSubject.setPose('standing');}
  setCamera(finalScene.cctvPose.position,finalScene.cctvPose.target);flashlight.setEnabled(false);audio.beginExternalObservation();ending.setVolume(prefs.volume);
  let videoMode=false;
  const outcome=await ending.play({onShot:shot=>{if(token===runToken&&shot.position){setCamera(shot.position,shot.target);camera.fov=shot.fov||prefs.fov;camera.updateProjectionMatrix();}},
    onModeChange:mode=>{videoMode=mode==='video';if(mode==='fallback')audio.beginExternalObservation();if(videoMode||mode==='title')audio.stopEnding();audio.setPaused(videoMode||ending.paused);},
    onPauseChange:value=>{finalStory.setPaused(value);audio.setPaused(value||videoMode);},
    onCue:cue=>{if(token!==runToken)return;
      if(cue==='ending-observer')audio.speakExterior(text=>{if(token===runToken)caption(text,10,true);},{position:camera.position.toArray()});
      if(cue==='ending-silence'||cue==='ending-blackout'){audio.beginExternalObservation();$('caption').textContent='';}
    }});
  if(token!==runToken||outcome.reason==='cancelled'){if(endingRun===token)endingRun=null;return;}
  endingRun=null;audio.stopEnding();finalStory.setPaused(false);processFinalEvents(finalStory.finishEnding());
}
function updateEndingFrame(dt,raw=dt){
  if(ending.paused)return;gameTime+=dt;audio.update(dt);if(gameTime>captionUntil)$('caption').textContent='';
  if(!ending.renderScene)return;
  renderer.info.reset();profiler?.beforeFrame(raw*1000,'external-cctv');
  finalScene.update(dt,{camera:endingSubjectCamera,playerPosition:endingSubjectCamera.position,stage:'ending'});
  try{pipeline.render(dt);profiler?.afterFrame();}catch(error){fatal(error);}
}
function applyBookCover(source){
  const image=$('book-cover'),placeholder=$('book-cover-placeholder');
  image.onload=()=>{image.hidden=false;placeholder.hidden=true;};image.onerror=()=>{image.hidden=true;placeholder.hidden=false;};
  image.hidden=true;placeholder.hidden=false;
  if(!source){image.removeAttribute('src');return;}
  const url=new URL(source,new URL('../media/book.json',import.meta.url));if(!['http:','https:','blob:'].includes(url.protocol))throw Error('HTTP(S) 이미지 주소를 사용해 주세요.');image.src=url.href;
}
async function loadBookCover(){try{const response=await fetch(new URL('../media/book.json',import.meta.url));if(!response.ok)throw Error('Book manifest unavailable');const manifest=await response.json();$('book-cover').alt=manifest.cover?.alt||'원작 도서 표지';applyBookCover(manifest.cover?.src||'');}catch(error){diagnostic.warnings.push(error.message);}}
function updateAssetStatus(){
  const configured=(6-(cctv?.videoFeeds.diagnostics.emptyFeeds??6))+(prologue?.source?1:0)+(ending?.source?1:0);
  const voices=Object.entries(voiceManifest).filter(([key,value])=>key.startsWith('Yoonseo')&&typeof value==='string'&&value.trim()).length;
  const text=`내장 3D 연출 · 합성 음성 · 외부 영상 ${configured}/8 · 윤서 음성 ${voices}`;
  for(const id of['asset-status','end-asset-status'])if($(id)){$(id).hidden=!dev;if($(id).textContent!==text)$(id).textContent=text;}
}
async function reviewFinal(cp='final-stairs',pose=null){
  const token=++runToken;reviewSession=true;running=false;prologue?.cancel();ending?.cancel();audio.reset();resetWorld();
  await restoreFinal(cp);if(token!==runToken)return;running=true;$('dev-drag').checked=true;$('blackout').style.opacity='0';$('chapter-card').hidden=true;$('caption').textContent='';captionUntil=0;
  if(pose)setCamera(pose.position,pose.target);setScreen(null);await audio.unlock();updatePrompt();dirty=true;
}
// The opening uses the campaign's real street and room, with the same renderer.
function applyPrologueShot(shot){
  if(shot.position){setCamera(shot.position,shot.target);camera.fov=shot.fov;camera.updateProjectionMatrix();}
  if(cinematicZone===shot.zone)return;
  cinematicZone=shot.zone;if(shot.zone==='black')return;
  if(endingSubject)endingSubject.group.visible=false;const street=shot.zone==='street';changeLightZone(street?'surface':'room');flashlight.setActive(false);
  for(const root of[cellFurnishings.group,world.group,facility.group,corridor.group,corridor.controlDoor.group,controlRoom.group,farm.group,curtain.right,phone,...[...models.values()].map(m=>m.group)])root.visible=false;
  if(street){finalScene.setActive(true);finalScene.setWatchActive(true);finalScene.group.visible=true;
    if(!cinematicSky){finalScene.group.traverse(o=>{if(o.material?.name==='surface_morning_sky')cinematicSky=o.material;});cinematicSkyColor=cinematicSky?.color.clone();}
    cinematicSky?.color.set('#293b3f');sleepingCaptive.setVisible(false);
  }else{finalScene?.setActive(false);if(cinematicSky&&cinematicSkyColor)cinematicSky.color.copy(cinematicSkyColor);
    world.group.visible=true;setRoomModelsVisible(true);curtain.right.visible=true;phone.visible=true;sleepingCaptive.setVisible(true);
  }
  scene.environmentIntensity=street?.20:.65;scene.fog.color.set('#101714');scene.fog.density=street?.022:.018;
  dirty=true;
}
function prologueCue(id){
  const lines={'prologue-question':'IntroQuestion','prologue-curiosity':'IntroCuriosity','prologue-follow':'IntroFollow'};
  if(lines[id])void audio.speakLine(lines[id]).catch(error=>diagnostic.warnings.push(error.message));
  else if(id==='prologue-register')void audio.speakIntroRegister().catch(error=>diagnostic.warnings.push(error.message));
  else audio.play(id);
  if(id==='prologue-follow'||id==='prologue-register')audio.play(id);
}
function updatePrologueFrame(dt,raw=dt){
  if(prologue.paused)return;audio.update(dt);if(!prologue.renderScene)return;
  renderer.info.reset();profiler?.beforeFrame(raw*1000,'prologue');
  if(cinematicZone==='street'){
    finalScene.update(dt,{camera,playerPosition:camera.position,stage:'prologue'});
    const light=facility.lights.find(l=>l.isRectAreaLight);light.intensity=2.35;light.color.set('#758d89');lightSurfaceObserver(true);
  }else if(cinematicZone==='room')sleepingCaptive.setTime(prologue.shot.time);
  camera.getWorldDirection(forward);audio.setListener(camera.position.toArray(),forward.toArray());
  try{pipeline.render(dt);profiler?.afterFrame();}catch(error){fatal(error);}
}
async function startGame(resume=false){
  const token=++runToken;running=false;reviewSession=false;prologue?.cancel();ending?.cancel();audio.reset();
  audio.setVolume(prefs.volume);audio.setZone('room');audio.setAmbientMode('normal');resetWorld();
  gameTime=0;stepDistance=0;captionUntil=0;keys.clear();if(!resume)void ensureFinalChapter().catch(error=>diagnostic.warnings.push(error.message));$('caption').textContent='';$('chapter-card').hidden=true;
  if(!resume&&prologue){
    setScreen('loading');hideHUD();$('load-detail').textContent='기억을 불러오는 중';$('loading').hidden=false;await audio.unlock();await ensureFinalChapter();if(token!==runToken)return;$('loading').hidden=true;setScreen(null);$('blackout').style.opacity='0';
    audio.beginPrologue();prologue.setVolume(prefs.volume);let videoMode=false;
    const outcome=await prologue.play({onShot:shot=>{if(token===runToken)applyPrologueShot(shot);},
      onCue:id=>{if(token===runToken)prologueCue(id);},
      onModeChange:mode=>{videoMode=mode==='video';audio.setPaused(videoMode||prologue.paused);},
      onPauseChange:value=>audio.setPaused(value||videoMode)});
    if(token!==runToken||outcome.reason==='cancelled')return;
    audio.stopPrologue();resetWorld();camera.fov=prefs.fov;camera.updateProjectionMatrix();audio.setPaused(false);audio.setZone('room');audio.setAmbientMode('normal');
  }
  $('blackout').style.opacity=resume?'0':'1';
  running=true;diagnostic.stage='playing';
  const saved=resume?readProgress(storage):null;
  if(saved){
    if(saved.chapter===5){await restoreFinal(saved.checkpoint);if(token!==runToken)return;if(finalStory.complete){showEnd();return;}}
    else if(saved.chapter===4){restoreFarm(saved.checkpoint);void ensureFinalChapter().catch(error=>diagnostic.warnings.push(error.message));}
    else if(saved.chapter===3){restoreControl(saved.checkpoint);}
    else if(saved.chapter===2){restoreCorridor(saved.checkpoint);}
    else{story.restore(saved.checkpoint);director.reset({chapter:1,checkpoint:saved.checkpoint});
    if(['revealed','door'].includes(saved.checkpoint)){openCurtainInstant();facility.group.visible=true;facility.revealInstant();audio.setAmbientMode('facility');audio.setZone('facility');setCamera([0,1.6,4.95],[0,3,15]);if(saved.checkpoint==='door'){world.door.setOpen(true);corridor.group.visible=true;}}
    else setCamera([-.02,1.6,3.7],[-1.04,.818,4.13]);}
    hintUntil=6;flashlight.setEnabled(saved.chapter<5);
  }else{story.start();checkpoint('awake');setCamera([1.04,.79,4.85],[.4,2.3,4.35]);}
  audio.setPaused(false);const soundReady=audio.unlock();const pointerReady=capturePointer();
  await Promise.all([soundReady,pointerReady]);if(token!==runToken)return;applyLighting();
  if(!resume&&!currentScreen)audio.play('breath',[1.04,1,4.8]);
}
function toTitle(){
  $('loading').hidden=true;
  ++runToken;prologue?.cancel();ending?.cancel();audio.stopPrologue?.();audio.stopEnding?.();running=false;reviewSession=false;story.setPaused(true);audio.reset();audio.setPaused(true);resetWorld();
  $('blackout').style.opacity='0';$('chapter-card').hidden=true;$('caption').textContent='';
  setCamera([-.03,1.55,1.85],[.65,.9,4.65]);setScreen('title-screen');$('continue-game').disabled=!readProgress(storage);applyLighting();diagnostic.stage='title';if(titleSubject){titleSubject.group.visible=true;setCamera([-.03,1.55,1.85],[.12,1.4,3.65]);scene.environmentIntensity=.2;}
}
function showEnd(){if(endingSubject)endingSubject.group.visible=false;checkpoint('chapter05-complete',5);updateAssetStatus();profiler?.stopCapture();running=false;audio.setAmbientMode('silent');$('blackout').style.opacity='1';$('caption').textContent='';setScreen('end-screen');diagnostic.stage='complete';}

async function makeMaterials(){
  const loader=new THREE.TextureLoader(),maps={};let count=0;
  await Promise.all(['wood_floor','beige_wall_001'].flatMap(base=>['diffuse','nor_gl','rough','ao'].map(async slot=>{
    const texture=await loader.loadAsync(new URL('../../assets/'+base+'_'+slot+'_1k.jpg',import.meta.url).href);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.setScalar(1/(base==='wood_floor'?1.7:3));texture.channel=0;
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());texture.colorSpace=slot==='diffuse'?THREE.SRGBColorSpace:THREE.NoColorSpace;maps[base+'_'+slot]=texture;
    $('load-progress').max=24;$('load-progress').value=++count;
  })));
  const material=(base,options)=>new THREE.MeshStandardMaterial({map:maps[base+'_diffuse'],normalMap:maps[base+'_nor_gl'],normalScale:new THREE.Vector2(.3,.3),roughnessMap:maps[base+'_rough'],aoMap:maps[base+'_ao'],aoMapIntensity:.4,metalness:0,...options});
  return{floorMaterial:material('wood_floor',{roughness:.66,color:0xd4cfbd}),wallMaterial:material('beige_wall_001',{roughness:1,color:0xe6e1d6,normalScale:new THREE.Vector2(.16,.16)}),metalMaterial:new THREE.MeshStandardMaterial({color:0x777b75,metalness:.82,roughness:.38}),tileMaterial:new THREE.MeshStandardMaterial({color:0x777970,roughness:.54})};
}
async function loadModels(){
  const response=await fetch(new URL('./models.json',import.meta.url));if(!response.ok)throw Error('원룸 모델 목록을 읽지 못했습니다.');
  const manifest=await response.json(),loader=new GLTFLoader(),cache=new Map();
  for(const item of manifest){
    $('load-detail').textContent='원룸을 준비하고 있습니다.';
    let gltf=cache.get(item.file);if(!gltf){gltf=await loader.loadAsync(new URL('../../assets/'+item.file.split('/').pop(),import.meta.url).href);diagnostic.textureBudget??=[];const background=['wardrobe','fridge','props','shoe-pair','bottle','kitchen'].includes(item.id);diagnostic.textureBudget.push({asset:item.id,...optimizeModelTextures(gltf.scene,{maxSize:background?1024:2048})});cache.set(item.file,gltf);}
    const source=gltf.scene.clone(true),group=new THREE.Group();group.name=item.id;group.add(source);
    if(item.normalize){source.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(source),factor=item.normalize.height/b.getSize(new THREE.Vector3()).y;source.scale.setScalar(factor);source.position.set(-(b.min.x+b.max.x)*.5*factor,-b.min.y*factor,-(b.min.z+b.max.z)*.5*factor);}
    group.position.fromArray(item.position||[0,0,0]);group.rotation.set(...(item.rotation||[0,0,0]));group.scale.setScalar(item.scale||1);
    source.traverse(o=>{if(o.isLight)disableUnusedLight(o);if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;for(const m of(Array.isArray(o.material)?o.material:[o.material]))for(const t of Object.values(m))if(t?.isTexture)t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());});
    applyDecayToRoot(group,{clone:true,strength:['bed','curtain','desk','wardrobe'].includes(item.id)?1.05:.8});if(item.id!=='curtain')mergeStaticModel(source);scene.add(group);models.set(item.id,{group,item});colliders.push(...(item.colliders||[item.collider]).filter(Boolean));
    if(item.light){const l=item.light,light=new THREE.SpotLight(l.color,l.intensity,l.distance,l.angle,1,2);light.name='desk_practical';light.position.fromArray(l.position);light.target.position.fromArray(l.target);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.camera.near=.06;light.shadow.camera.far=l.distance;light.shadow.normalBias=.003;light.shadow.bias=-.00008;scene.add(light,light.target);world.lights.push(light);}
    diagnostic.assets.push(item.id);$('load-progress').value=8+diagnostic.assets.length;
    const credit=document.createElement('p');credit.textContent=item.title+' — '+item.credit?.author+' · '+item.credit?.license;$('credits-content').append(credit);
    if(item.credit?.url){const a=document.createElement('a');a.href=item.credit.url;a.textContent='에셋 원본';a.target='_blank';a.rel='noopener';$('credits-content').append(a);}
  }
  cellFurnishings=createCellFurnishings({bedSource:cache.get('single-bed.glb').scene,deskSource:cache.get('furniture/office-desk.glb').scene,metalMaterial:sceneMaterials.metalMaterial});
  scene.add(cellFurnishings.group);for(let i=colliders.length-1;i>=0;i--)if(cellFurnishings.replaceColliderIds.includes(colliders[i].id))colliders.splice(i,1);colliders.push(...cellFurnishings.colliders);diagnostic.cell=cellFurnishings.diagnostics;
  const extra=document.createElement('p');extra.textContent='Pigeon — kenchoo / 원 모델 ₦₥₵ ฿₵ · CC BY 4.0. 바닥·벽 — Poly Haven · CC0. Three.js · MIT.';$('credits-content').append(extra);
  const humanCredit=document.createElement('p');humanCredit.textContent='완성 전신 인물·모션 — Microsoft Rocketbox · MIT (Copyright 2020 Microsoft). 게임용 재질 조정·왼쪽 귀 번호표 추가. 글꼴 — Nanum Myeongjo 기반 HF Serif/HF Title · SIL OFL 1.1.';$('credits-content').append(humanCredit);
  for(const [href,text] of [['./v70/assets/humans/LICENSE-MICROSOFT.txt','인물 모델 출처'],['./v70/assets/fonts/OFL.txt','글꼴 라이선스']]){const a=document.createElement('a');a.href=href;a.textContent=text;a.target='_blank';a.rel='noopener';$('credits-content').append(a);}
  const license=document.createElement('a');license.href='./assets/pigeon-license.txt';license.target='_blank';license.textContent='비둘기 모델 출처 및 변경 내역';$('credits-content').append(license);
  const licenses=document.createElement('a');licenses.href='./LICENSES.md';licenses.target='_blank';licenses.textContent=' 전체 에셋 라이선스';$('credits-content').append(licenses);
  const soundCredits=document.createElement('a');soundCredits.href='./chapter01/assets/audio/CREDITS.md';soundCredits.target='_blank';soundCredits.textContent=' 환경음·비둘기 녹음 출처';$('credits-content').append(soundCredits);
}
function buildPhone(){
  phone=new THREE.Group();phone.position.copy(phonePosition);phone.rotation.y=.16;
  const shape=new THREE.Shape(),w=.073,h=.148,r=.009;shape.moveTo(-w/2+r,-h/2);shape.lineTo(w/2-r,-h/2);shape.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);shape.lineTo(w/2,h/2-r);shape.quadraticCurveTo(w/2,h/2,w/2-r,h/2);shape.lineTo(-w/2+r,h/2);shape.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);shape.lineTo(-w/2,-h/2+r);shape.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
  const body=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.007,bevelEnabled:true,bevelThickness:.001,bevelSize:.001,bevelSegments:2,steps:1}),new THREE.MeshStandardMaterial({color:0x151817,metalness:.65,roughness:.3}));body.rotation.x=-Math.PI/2;body.castShadow=true;phone.add(body);
  const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#102225';ctx.fillRect(0,0,256,512);ctx.fillStyle='#c8d4cf';ctx.font='44px sans-serif';ctx.textAlign='center';ctx.fillText('06:49',128,170);ctx.font='18px sans-serif';ctx.fillText('서비스 없음',128,220);ctx.fillStyle='#93a29c';ctx.fillRect(25,325,206,2);ctx.font='16px sans-serif';ctx.fillText('네트워크 연결 안 됨',128,363);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;phoneScreen=new THREE.MeshBasicMaterial({map:tex,color:0x778880});const screen=new THREE.Mesh(new THREE.PlaneGeometry(.066,.135),phoneScreen);screen.rotation.x=-Math.PI/2;screen.position.y=.0082;phone.add(screen);
  scene.add(phone);
}
function applyLighting(){
  if(!renderer)return;
  const opened=curtain?.amount||0;
  for(const light of world.lights){light.userData.baseIntensity??=light.intensity;
    if(light.name===world.lighting.fixtures.ceiling||light.name===world.lighting.staticShadowLight)light.intensity=0;
    else if(light.name===world.lighting.fixtures.observation)light.intensity=0;
    else if(light.name==='desk_practical'&&lightZone!=='room')light.intensity=0;
    else light.intensity=light.userData.baseIntensity;
  }
  scene.environmentIntensity=lightZone==='surface'?.12:.065;const practical=world.lights.find(l=>l.name==='desk_practical');if(practical)practical.intensity=lightZone==='room'?3.4:0;renderer.toneMappingExposure=prefs.brightness;
  if(world.windowSpill)world.windowSpill.intensity=opened*5;
  flashlight?.update(0);
  dirty=true;
}
function resize(){
  if(!pipeline)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  // Never supersample the desktop canvas. Medium additionally caps color at 720p.
  const budget=({low:960*540,medium:1280*720,high:1920*1080})[prefs.quality]||1920*1080;
  const ratio=Math.min(devicePixelRatio,1,Math.sqrt(budget/(Math.max(1,innerWidth)*Math.max(1,innerHeight))));
  diagnostic.rendering=pipeline.resize(innerWidth,innerHeight,ratio,'1080');dirty=true;
}
function savePrefs(){
  writeSettings(storage,prefs);audio.setVolume(prefs.volume);prologue?.setVolume(prefs.volume);ending?.setVolume(prefs.volume);applyLighting();
  cameraMotion.setFov(prefs.fov);cameraMotion.setBreathing(prefs.breathing);
  pipeline.setFilm({enabled:prefs.film,vignette:prefs.vignette*.22,grain:prefs.grain*.012,lens:prefs.lens});
  renderer.shadowMap.enabled=prefs.quality!=='low';renderer.shadowMap.needsUpdate=true;resize();
}

function targetAt(point,range,cos=.78){const delta=point.clone().sub(camera.position),d=delta.length();camera.getWorldDirection(forward);return d<range&&forward.dot(delta.normalize())>cos;}
// Hit the actual door face rather than a single point at eye height. A player
// looking down at its handle at close range must retain the interaction.
function doorAt(point,range,halfWidth=.72,bottom=-.13,top=2.17){
  if(Math.hypot(camera.position.x-point.x,camera.position.z-point.z)>range)return false;
  camera.getWorldDirection(forward);if(Math.abs(forward.z)<.08)return false;
  const t=(point.z-camera.position.z)/forward.z;if(t<=0)return false;
  const hitX=camera.position.x+forward.x*t,hitY=camera.position.y+forward.y*t;
  return Math.abs(hitX-point.x)<=halfWidth&&hitY>=bottom&&hitY<=top;
}
function updatePrompt(){
  const playingFarm=running&&activeChapter>=1&&!currentScreen&&!ending?.active;
  if($('flashlight-indicator')){$('flashlight-indicator').hidden=!playingFarm;$('flashlight-indicator').dataset.on=String(!!flashlight?.enabled);}
  if($('control-hint-flashlight'))$('control-hint-flashlight').hidden=!playingFarm;
  if($('control-hint-run'))$('control-hint-run').hidden=!playingFarm;
  interactable=null;if(currentScreen||!running||ending?.active||(activeChapter===1&&(['waking','corridor','complete'].includes(story.phase)||(story.phase==='reveal'&&!story.canMove)))){hideHUD();return;}
  $('reticle').hidden=false;$('control-hint').hidden=gameTime>hintUntil;
  let label='';
  if(activeChapter===5){
    if(finalStory.availableActions.includes('surface-door')&&surfaceDoorAt()){interactable='surface-door';label='지상 출입문 열기';}
  }else if(activeChapter===4){
    const actions=farmStory.availableActions;
    for(const [id,anchor,name,range] of [['reveal-door','revealDoor','관찰문 열기',1.9],['feeding-apparatus','feedingPanel','급여 장치 확인',1.9],['emergency-lever','lever','비상 레버 당기기',1.9],['cell049','cell049','049 표찰 확인',2.3]]){
      const aim=farm.anchors[anchor];
      if(actions.includes(id)&&(id!=='emergency-lever'||threat.canReachLever(camera.position.toArray()))&&(id==='reveal-door'?doorAt(aim,range):targetAt(aim,range,.7))){interactable=id;label=name;break;}
    }
  }else if(activeChapter===3){
    for(const [id,name] of [['monitor','모니터 확인'],['archive','이전 기록 확인'],['unlock','출입 장치 조작']])if(targetAt(controlRoom.anchors[id],id==='unlock'?1.85:2,.55)){interactable=id;label=name;break;}
  }else if(activeChapter===2){
    if(targetAt(corridor.anchors.door048,1.8,.45)){interactable='door048';label='손잡이 당기기';}
    else if(!corridor.controlDoor.open&&doorAt(corridor.anchors.controlDoor,2)){interactable='control-door';label='관제실 문 열기';}
  }else{
    if(identity&&targetAt(identity.anchor,1.6,.62)){interactable='identity';}
    else if(story.phase==='explore'&&targetAt(phonePosition,1.65,.72))interactable='phone';
    else if(story.phase==='explore'&&story.windowReady&&targetAt(windowPosition,1.6,.75))interactable='curtain';
    else if(doorAt(doorPosition,1.55,.5,0,2.1))interactable=story.canOpenDoor?'door':'locked';
    label=({identity:'거울 확인',phone:'휴대폰 확인',curtain:'커튼 열기',door:world.door.open?'문 닫기':'문 열기',locked:'문 열기'})[interactable]||'';
  }
  $('interaction-prompt').hidden=!interactable;$('interaction-label').textContent=label;
}
function interact(){
  if(identity?.active){identity.end('closed');return;}
  if(currentScreen==='phone-screen'){closePhone();return;}
  if(['device-screen','archive-screen'].includes(currentScreen)){closeDevice();return;}
  if(currentScreen||!interactable||ending?.active)return;
  if(activeChapter===5){processFinalEvents(finalStory.interact(interactable));return;}
  if(activeChapter===4){if(interactable==='emergency-lever'&&!threat.canReachLever(camera.position.toArray()))return;processFarmEvents(farmStory.interact(interactable));return;}
  if(activeChapter===3){processControlEvents(controlStory.interact(interactable));return;}
  if(activeChapter===2){
    if(interactable==='door048')corridorSubjects?.interact?.('door048');
    const events=corridorStory.interact(interactable);processCorridorEvents(events);
    if(!events.length&&interactable==='door048'){corridor.try048();audio.play('locked',corridor.anchors.door048.toArray());}
    if(!events.length&&interactable==='control-door')audio.play('locked',corridor.anchors.controlDoor.toArray());return;
  }
  if(interactable==='identity'){beginIdentity();return;}
  if(interactable==='phone'){if(story.inspectPhone()){checkpoint('phone');narrative('phone');}$('call-failed').hidden=true;setScreen('phone-screen');}
  if(interactable==='curtain'&&facility.ready&&story.openCurtain()){
    narrative('curtain');curtain.toggle();facility.group.visible=true;facility.startReveal();audio.setZone('facility');audio.beginCurtainReveal();soundscape?.cue('curtain');audio.play('curtain',windowPosition.toArray());renderer.shadowMap.needsUpdate=true;
  }
  if(interactable==='locked'){audio.play('locked',doorPosition.toArray());narrative('lockeddoor');}
  if(interactable==='door'){
    if(world.door.open&&camera.position.z<.65)return;
    world.door.setOpen(!world.door.open);corridor.group.visible=true;audio.play('door',doorPosition.toArray());checkpoint('door');
  }
}

function beginIdentity(){
  if(!identity||identity.active)return;
  identityPose={position:camera.position.clone(),yaw,pitch,fov:camera.fov,environment:scene.environmentIntensity,flashlight:flashlight.enabled};
  keys.clear();audio.cancelSpeech();soundscape?.cue('identity');flashlight.setEnabled(true);scene.environmentIntensity=.28;identity.begin();hideHUD();dirty=true;
}
function finishIdentity(){
  if(!identityPose)return;const saved=identityPose;identityPose=null;camera.position.copy(saved.position);yaw=saved.yaw;pitch=saved.pitch;
  camera.rotation.set(pitch,yaw,0,'YXZ');camera.fov=saved.fov;camera.updateProjectionMatrix();scene.environmentIntensity=saved.environment;resetFeet();flashlight.setEnabled(saved.flashlight);audio.cancelSpeech();$('caption').textContent='';captionUntil=0;keys.clear();dirty=true;
}
function updateIdentityFrame(dt,raw){
  if(currentScreen)return;gameTime+=dt;identity.update(dt);updateFlashlight(dt);audio.update(dt);camera.getWorldDirection(forward);audio.setListener(camera.position.toArray(),forward.toArray());
  if(gameTime>captionUntil)$('caption').textContent='';$('interaction-prompt').hidden=false;$('interaction-label').textContent='물러나기';$('reticle').hidden=true;
  renderer.info.reset();profiler?.beforeFrame(raw*1000,'identity');try{pipeline.render(dt);profiler?.afterFrame();}catch(error){fatal(error);}
}
function closePhone(){capturePointer();}
function updateFlashlight(dt){camera.getWorldDirection(forward);flashlight.setFocusDistance(estimateFocusDistance(camera.position,forward,focusColliders));flashlight.update(dt);}
function updateMovement(dt){
  if(currentScreen||!running||ending?.active||(activeChapter===1&&!story.canMove)){locomotion?.stop();return;}
  const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),r=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const sprinting=keys.has('ShiftLeft')||keys.has('ShiftRight');
  const move=locomotion.update(dt,{forward:f,right:r,yaw,sprint:sprinting,active:true});
  camera.position.x=move.position.x;camera.position.z=move.position.z;
  stepDistance+=move.distance;if(stepDistance>.65){stepDistance%=.65;audio.play(activeChapter===5&&camera.position.x<24?'stair-step':sprinting?'step-run':'step',[camera.position.x,move.position.y,camera.position.z],activeChapter===4?{surface:'metal'}:{});}
  if(sprinting&&move.moving&&gameTime>=nextSprintBreath){nextSprintBreath=gameTime+3.8;audio.play('tense-breath',camera.position.toArray());}
  cameraMotion.update(dt,{yaw,pitch,eyeY:move.position.y+1.6,moving:move.moving});
  if(activeChapter===1&&camera.position.z<-.75&&story.enterCorridor()){
    activeChapter=2;corridorStory.start();audio.setZone('corridor');audio.setAmbientMode('facility');
  }
}
function waking(){
  const t=story.stageTime*12/WAKE_DURATION,ease=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
  let alpha=t<2?1:t<3.5?1-ease((t-2)/1.5):t<4.2?ease((t-3.5)/.7):1-ease((t-4.2)/2);
  $('blackout').style.opacity=String(alpha);$('chapter-card').hidden=!(t>1&&t<3.3);
  const rise=ease((t-5)/5),stand=ease((t-8)/4);
  const p=[THREE.MathUtils.lerp(1.04,-.02,stand),THREE.MathUtils.lerp(.79,1.6,rise),THREE.MathUtils.lerp(4.85,3.7,stand)];
  setCamera(p,[THREE.MathUtils.lerp(.4,-1.04,rise),THREE.MathUtils.lerp(2.3,.818,rise),THREE.MathUtils.lerp(4.35,4.13,rise)]);
}
function processEvents(events){for(const event of events){
  if(['awake','observed'].includes(event))narrative(event);
  if(event==='awake'){flashlight.setEnabled(true);$('blackout').style.opacity='0';$('chapter-card').hidden=true;setCamera([-.02,1.6,3.7],[-1.04,.818,4.13]);hintUntil=gameTime+7;checkpoint('awake');}
  if(event==='phone-vibrate')audio.play('phone',phonePosition.toArray());
  if(event==='repeat-one')audio.startCityLoop([0,1.4,7]);
  if(event==='glass'){audio.play('glass',[.6,1.5,5.85]);audio.play('flutter',[.4,1.8,6.5]);}
  if(event==='window-ready')checkpoint('window');
  if(event==='reveal-glass')audio.play('glass',[.4,1.5,5.85]);
  if(event==='observer-emerge')audio.play('near-pigeon',[.18,1.35,6]);
  if(event==='facility-banks')audio.play('bank-relays',[0,3,8]);
  if(event==='flock-attention')audio.play('far-wings',[0,5,20]);
  if(event==='silence'){soundscape?.cue('silence');audio.silenceWithImpact();cameraMotion.focusPulse();}
  if(event==='observer'){const token=runToken;audio.speakObserver(text=>{if(token===runToken)caption(text,4,!audio.status?.recordedObserver);}).then(result=>{if(token===runToken)diagnostic.observerVoice=result.source||audio.status.observerVoice;});}
  if(event==='observed'){audio.setAmbientMode('facility');audio.play('relay',doorPosition.toArray());checkpoint('revealed');}
  // Chapter boundaries are physical thresholds; only Chapter 04 owns the ending.
}}
function updateSubjects(dt){
  identity?.setActive(activeChapter===1);
  if(!corridorSubjects)return;
  const events=corridorSubjects.update(dt,{camera,position:camera.position.toArray(),flashlight:flashlight.enabled,active:activeChapter===2,lightsOut:corridor.subjectLightsOut});
  corridor.setSubjectSlit?.(corridorSubjects.visualOverrides.door048.open);
  const lines={'subject-048-help-1':['Subject048Outside','밖에 누구 있어요?'],'subject-048-help-2':['Subject048Hush','쉿… 쟤들이 보고 있어요.'],'subject-048-help-3':['Subject048Warning','지금 나가면 안 돼요.']};
  for(const event of events){
    corridorEventLog.push({event,time:+corridorStory.elapsed.toFixed(2)});
    if(lines[event]){const [id,text]=lines[event];audio.cancelHelp();audio.speakLine(id,{text,position:corridor.anchors.door048.toArray(),lowpass:1500,gain:.65,onCaption:line=>caption(line,2.8)}).catch(error=>diagnostic.warnings.push(error.message));}
    if(event==='subject-048-interrupted')audio.cancelSpeech();
    if(event==='subject-048-withdrawn'){audio.cancelSpeech();audio.cancelHelp();audio.play('door-knock',corridor.anchors.door048.toArray());}
    if(event==='subject-distant-observed')corridor.briefBlackout(.3);
    if(event==='subject-distant-vanished')audio.play('tense-breath',[.9,1,-12.2]);
    if(event==='subject-047-turned')audio.play('claw-walk',[.72,0,-7.1]);
  }
}
function updateFacilitySounds(dt){
  if(!soundscape)return;
  const phase=activeChapter===5?finalStory.stage:activeChapter===4?farmStory.stage:activeChapter===3?controlStory.stage:activeChapter===2?corridorStory.stage:story.phase;
  const events=soundscape.update(dt,{chapter:activeChapter,zone:lightZone,position:camera.position.toArray(),phase,paused:!!currentScreen&&!['device-screen','archive-screen'].includes(currentScreen),cinematic:!!identity?.active,announcement:gameTime<captionUntil&&!!$('caption').textContent,silent:activeChapter===1&&story.phase==='reveal'||activeChapter===5&&finalStory.diagnostics.citySilent,selectedMonitor:activeChapter===3&&currentScreen==='device-screen'?controlStory.feed:null});
  for(const event of events||[]){
    if(event.type==='facility-light'&&activeChapter===2)corridor.triggerFlicker();
    if(event.type==='facility-light'&&activeChapter===4)farm.setNarrativeBeat('facility-noticed');
  }
}
function processCorridorEvents(events){for(const event of events){
  const narrativeEvents={'corridor-entered':'entered','door048-attempt':'048attempt','door048-help-stop':'help-stops','cctv-settled':'CCTVseen','rear-door-slam':'rear-slam'};narrative(narrativeEvents[event]||event);
  corridorEventLog.push({event,time:+corridorStory.elapsed.toFixed(2)});const a=corridor.anchors;
  if(event==='corridor-entered'){checkpoint('corridor-enter',2);audio.play('relay',[0,2.3,-5]);}
  if(event==='door048-knock'){corridor.triggerDoorKnock();audio.play('door-knock',a.door048.toArray());}
  if(event==='door048-help'&&!corridorSubjects){const token=runToken;audio.startHelpLoop(a.door048.toArray(),text=>{if(token===runToken)caption(text,4);});}
  if(event==='door048-attempt'){corridor.try048();audio.play('locked',a.door048.toArray());}
  if(event==='door048-help-stop'){corridor.setNarrativeBeat('facility-noticed');audio.cancelHelp();$('caption').textContent='';captionUntil=0;checkpoint('door048-silent',2);}
  if(event==='door048-coo')audio.play('coo',a.door048.toArray());
  if(event==='door047-discovered'){corridor.triggerFlicker();corridor.blackout(0);audio.play('light-flicker',[0,2.4,-2]);}
  if(event==='cctv-track'){corridor.setCCTVTracking(true);audio.play('servo',a.cctv.toArray());}
  if(event==='cctv-settled')checkpoint('cctv-seen',2);
  if(event==='adult-appeared'){corridor.bird.setStage('observe');audio.play('near-pigeon',[0,.2,-8.8]);}
  if(event==='adult-observed'){corridor.bird.setStage('stare');checkpoint('adult-seen',2);}
  if(event==='adult-retreat'){corridor.bird.setStage('retreat');audio.play('claw-walk',[.5,0,-9.7]);}
  if(event==='rear-door-slam'){world.door.setOpen(false);audio.play('back-slam',[0,1,-1]);cameraMotion.focusPulse({degrees:.65});}
  if(event==='corridor-blackout'){corridor.blackout(1);corridor.briefBlackout();audio.play('blackout',[0,2,-4]);}
  if(event==='blackout-step-2'){corridor.blackout(2);audio.play('blackout',[0,2,-6]);}
  if(event==='blackout-step-3'){corridor.blackout(3);audio.play('blackout',[0,2,-8]);}
  if(event==='control-ready'){checkpoint('corridor-blackout',2);audio.play('relay',a.controlDoor.toArray());}
  if(event==='control-route-shortcut'){
    audio.cancelHelp();$('caption').textContent='';captionUntil=0;corridor.setCCTVTracking(true);
    if(['observe','stare'].includes(corridor.bird.stage))corridor.bird.setStage('retreat');
  }
  if(event==='control-unlock'){corridor.controlDoor.setOpen(true);audio.play('control-door',a.controlDoor.toArray());checkpoint('control-open',2);}
  if(event==='control-entered'){audio.cancelHelp();audio.setZone('control');audio.setSceneTension(.25);}
  if(event==='chapter02-complete'){activeChapter=3;controlStory.start();checkpoint('control-enter',3);}
}}
function processControlEvents(events){for(const event of events){
  if(event==='monitor-observed')narrative(event);
  controlEventLog.push({event,time:+controlStory.elapsed.toFixed(2)});
  if(event==='control-entered'){checkpoint('control-enter',3);audio.play('monitor',controlRoom.anchors.monitor.toArray());}
  if(event==='monitor-049'||event.startsWith('camera-')){
    const feed=controlStory.feed;cctv.resume();cctv.setFeed(feed);controlRoom.setFeed(feed);audio.play('key',controlRoom.anchors.monitor.toArray());
    if(cctv.getStillURL(feed)){$('device-image').src=cctv.getStillURL(feed);$('device-image').hidden=true;}
    $('device-title').textContent=feed;$('device-feed').textContent=feed+' · '+(feed==='049'?'지금':'기록');
    $('device-copy').textContent=feed==='049'?'내가 있던 방이다.':feed==='047'?'047':'048';
    showDevice('device-screen');
  }
  if(event==='monitor-observed')checkpoint('monitor-viewed',3);
  if(event==='feeds-observed'){checkpoint('feeds-seen',3);$('device-copy').textContent='047 · 048 · 049';}

  if(event==='unlock-unavailable'){audio.play('locked',controlRoom.anchors.unlock.toArray());caption('옆의 녹화 기록부터 보자.',2.5);}
  if(event==='archive-resume')showDevice('archive-screen');
  if(event==='archive-start'){
    cctv.setFeed('archive049');audio.play('archive',controlRoom.anchors.archive.toArray());
    if(cctv.getStillURL('archive049')){$('archive-image').src=cctv.getStillURL('archive049');$('archive-image').hidden=true;}
    $('archive-copy').textContent='049 · 12.06 23:17:08';showDevice('archive-screen');
  }
  if(event==='archive-finished'){controlRoom.setNarrativeBeat('record-found');narrative('archive');
    checkpoint('archive-viewed',3);$('archive-copy').textContent='내가 깨어나기 전이다.';audio.play('relay',controlRoom.anchors.unlock.toArray());cameraMotion.focusPulse({degrees:.7});
  }
  if(event==='passage-unlock'){controlRoom.setNarrativeBeat('door-open');narrative('unlock');controlRoom.setRecordStatus({unlocked:true});audio.play('switch',controlRoom.anchors.unlock.toArray());audio.play('control-door',controlRoom.anchors.exit.toArray());checkpoint('passage-open',3);cctv.release?.();}
  if(event==='passage-entered'){audio.setSceneTension(.7);audio.play('far-wings',[0,2,-31]);}
  if(event==='farm-enter')beginFarm();
}}

function processFarmEvents(events){for(const event of events){
  const narrativeEvents={'feeding-start':'feeding','security-detected':'detection','farm-blackout':'blackout','escape-gate-open':'lever','chapter04-complete':'complete'};narrative(narrativeEvents[event]||event);
  farmEventLog.push({event,time:+farmStory.elapsed.toFixed(2)});const a=farm.anchors;
  if(event==='farm-threshold')checkpoint('farm-threshold',4);
  if(event==='reveal-door-open'){farm.revealDoor.setOpen(true);audio.play('control-door',a.revealDoor.toArray());}
  if(event==='farm-revealed'){checkpoint('farm-revealed',4);audio.play('farm-reveal',[0,4,-32]);audio.setSceneTension(.45);}
  if(event==='cell049-observed')audio.play('key',a.cell049.toArray());
  if(event==='feeding-start'){
    soundscape?.cue('feeding');
    farm.startFeeding();residents.startFeeding();audio.play('feed-signal',a.feedingPanel.toArray());audio.play('feed-mechanism',a.feedingPanel.toArray());audio.setMachineryLevel(.9);
    const token=runToken;audio.speakFeeding(text=>{if(token===runToken)caption(text,3.5);},{position:[-4.9,2.7,-31.55]});
  }
  if(event==='feeding-midpoint')audio.play('feed-mechanism',a.feedingPanel.toArray());
  if(event==='feeding-complete'){checkpoint('feeding-complete',4);audio.setMachineryLevel(.5);}
  if(event==='conditioning-cue'){soundscape?.cue('conditioning');farm.startConditioning();residents.startConditioning();audio.play('condition-signal',a.conditionWindow.toArray());audio.play('far-wings',[-9,5,-35]);}
  if(event==='security-detected'){
    farm.startAlarm();audio.play('servo',a.securityCamera.toArray());audio.setSceneTension(.8);
    const token=runToken;audio.speakDeviation(text=>{if(token===runToken)caption(text,3.5);},{position:a.securityCamera.toArray()});
  }
  if(event==='rear-barrier-close'){farm.blockDoor.setOpen(false);audio.play('security-lock',[0,1.5,-40.8]);cameraMotion.focusPulse({degrees:.65});}
  if(event==='farm-blackout'){soundscape?.cue('blackout');threat.reset();farm.setEmergency(true);audio.silenceBlackout([0,2,-43]);audio.setMachineryLevel(.1);audio.setZone('service');checkpoint('farm-blackout',4);hintUntil=gameTime+8;}
  if(event==='emergency-power')audio.play('emergency',a.lever.toArray());
  if(event==='escape-gate-open'){void ensureFinalChapter().catch(error=>diagnostic.warnings.push(error.message));farm.openEscape();audio.play('lever',a.lever.toArray());audio.play('gate',a.exit.toArray());checkpoint('escape-open',4);}
  if(event==='stair-entered'){audio.setZone('stairs');audio.setSceneTension(.25);audio.setMachineryLevel(.04);}
  if(event==='chapter04-complete')void beginFinalChapter().catch(fatal);
}}


// The director emits sparse, earned cues; it cannot progress a chapter.
function applyDirection(cues){for(const cue of cues){
  directorLog.push({id:cue.id,chapter:cue.chapter,time:+gameTime.toFixed(2)});if(directorLog.length>40)directorLog.shift();
  if(cue.sound)audio.play(cue.sound,cue.position);
  if(cue.visual==='room-watch')roomBeatUntil=gameTime+.24;
  else if(cue.visual&&activeChapter===2)corridor.setNarrativeBeat('presence-behind');
  else if(cue.visual&&activeChapter===3)controlRoom.setNarrativeBeat('record-found');
  else if(cue.visual&&activeChapter===4)farm.setNarrativeBeat('facility-noticed');
  if(cue.text){const token=runToken;audio.speakLine(cue.voiceId||cue.id,{text:cue.text,duration:cue.duration,position:cue.position,onCaption:text=>{if(token===runToken&&activeChapter===cue.chapter)caption(text,cue.duration||3);}}).catch(error=>diagnostic.warnings.push('Narration: '+error.message));}
}}
function narrative(name){applyDirection(director.event(name,{chapter:activeChapter,position:camera.position.toArray()}));}
function updateDirection(dt){
  if(activeChapter===5)return;
  camera.getWorldDirection(forward);
  applyDirection(director.update(dt,{chapter:activeChapter,position:camera.position.toArray(),
    lookingAtDoor:activeChapter===1&&targetAt(new THREE.Vector3(.13,1.4,0),7,.72),
    lookingAtPhone:activeChapter===1&&targetAt(phonePosition,2,.7),lookingBehind:forward.z>.45,
    captionBusy:gameTime<captionUntil&&!!$('caption').textContent,revealActive:activeChapter===1&&story.phase==='reveal'}));
  const desk=world.lights.find(l=>l.name==='desk_practical');
  if(roomBeatUntil&&desk){desk.intensity=lightZone==='room'?3.4*(gameTime<roomBeatUntil?.48:1):0;if(gameTime>=roomBeatUntil)roomBeatUntil=0;}
}
function updateThreat(dt){
  const active=activeChapter===4&&farmStory.blackout&&!farmStory.escapeOpen&&!farmStory.complete;
  const events=threat.update(dt,{position:camera.position.toArray(),active,leverUsed:activeChapter===4&&farmStory.escapeOpen,paused:!!currentScreen});
  for(const event of events){
    if(event==='scan-on')audio.play('servo',[.68,2.5,-47.6]);
    if(event==='exposure-start'||event==='exposure-warning')audio.play('surveillance-warning',[.68,2.5,-47.6]);
    if(event==='containment-failed'){
      farmEventLog.push({event,time:+farmStory.elapsed.toFixed(2)});diagnostic.stage='contained';
      $('caption').textContent='';setScreen('failure-screen');dirty=true;
    }
  }
  const visible=prefs.detectionAssist&&active&&!currentScreen&&!threat.safe&&threat.exposure>0;
  $('threat-indicator').hidden=!visible;$('threat-label').hidden=!visible;
  $('threat-indicator').value=threat.exposure;$('threat-label').textContent='들키고 있다';
}
async function retryContainment(){
  const token=++runToken;audio.reset();resetWorld();restoreFarm('farm-blackout');
  running=true;diagnostic.stage='playing';$('caption').textContent='';captionUntil=0;
  $('blackout').style.opacity='0';$('chapter-card').hidden=true;threat.reset({graceSeconds:3});
  setScreen(null);await Promise.all([audio.unlock(),capturePointer()]);if(token!==runToken)return;dirty=true;
}
async function reviewPrologue(){
  const token=++runToken;running=false;reviewSession=true;audio.reset();resetWorld();setScreen(null);hideHUD();
  $('caption').textContent='';$('chapter-card').hidden=true;$('blackout').style.opacity='0';await audio.unlock();await ensureFinalChapter();if(token!==runToken)return;
  audio.beginPrologue();prologue.setVolume(prefs.volume);let videoMode=false;
  const outcome=await prologue.play({onShot:shot=>{if(token===runToken)applyPrologueShot(shot);},onCue:id=>{if(token===runToken)prologueCue(id);},
    onModeChange:mode=>{videoMode=mode==='video';audio.setPaused(videoMode||prologue.paused);},onPauseChange:value=>audio.setPaused(value||videoMode)});
  if(token===runToken&&outcome.reason!=='cancelled')toTitle();
}

function frame(time){
  if(stopped)return;requestAnimationFrame(frame);const raw=last?(time-last)/1000:0;last=time;if(document.hidden)return;
  const dt=Math.min(.1,raw);if(prologue?.active){updatePrologueFrame(dt,raw);return;}
  if(ending?.active){updateEndingFrame(dt,raw);return;}
  if(identity?.active){updateIdentityFrame(dt,raw);return;}
  const active=running&&(!currentScreen||currentScreen==='device-screen'||currentScreen==='archive-screen');
  renderer.info.reset();profiler?.beforeFrame(raw*1000,activeChapter===5?(finalStory.streetEntered?'street':'stairs'):activeChapter===4?'farm':activeChapter===3?'control':activeChapter===2?'corridor':facility?.group.visible?'observation':'room');
  if(active&&!benchmarkFrozen){
    gameTime+=dt;
    if(activeChapter===1)processEvents(story.advance(dt,{nearCurtain:camera.position.distanceTo(windowPosition)<1.65}));
    if(activeChapter===1&&story.phase==='waking')waking();else updateMovement(dt);
    if(activeChapter===1&&story.phase==='reveal'&&!story.canMove)cameraMotion.update(dt,{yaw,pitch,eyeY:camera.position.y,moving:false});
    if(activeChapter===2)processCorridorEvents(corridorStory.update(dt,{position:camera.position.toArray(),controlDoorOpen:corridor.controlDoor.amount>.85,lookingAt048:targetAt(corridor.anchors.door048,5,.65),lookingAtCctv:targetAt(corridor.anchors.cctv,4.2,.79),lookingAtAdult:targetAt(new THREE.Vector3(0,.22,-8.8),4,.85),adultRetreated:corridor.bird.arrived}));
    if(activeChapter===3){processControlEvents(controlStory.update(dt,{position:camera.position.toArray(),viewingMonitor:currentScreen==='device-screen',viewingArchive:currentScreen==='archive-screen'&&(!mediaView||mediaView.archiveAdvancing()),exitDoorOpen:controlRoom.exitDoor.amount>.85}));$('device-next').disabled=!controlStory.availableActions.includes('camera-next');}
    if(activeChapter===4)processFarmEvents(farmStory.update(dt,{position:camera.position.toArray(),revealDoorOpen:farm.revealDoor.amount>.85,exitGateOpen:farm.exitDoor.amount>.85,lookingAt049:targetAt(farm.anchors.cell049,2.6,.65),lookingAtFeeding:targetAt(farm.anchors.feedingPanel,2.2,.65),lookingAtGlass:targetAt(farm.anchors.cell049,2.6,.75),lookingAtConditioning:targetAt(farm.anchors.conditionWindow,2.6,.65),lookingAtCctv:targetAt(farm.anchors.securityCamera,5,.7),flashlightOn:flashlight.enabled}));
    if(activeChapter===5)processFinalEvents(finalStory.update(dt,{position:camera.position.toArray(),exitDoorOpen:finalScene.exitDoor.amount>.85,lookingAtNearPigeon:targetAt(finalScene.anchors.nearBird,6,.7),lookingAtFlock:targetAt(finalScene.anchors.flock,18,.72)}));
    if(curtain.update(dt)){renderer.shadowMap.needsUpdate=true;dirty=true;}
    if(world.door.update(dt))renderer.shadowMap.needsUpdate=true;
    updateDirection(dt);updateThreat(dt);updateZones(dt);updateSubjects(dt);updateFacilitySounds(dt);facility.update(dt,camera);if(activeChapter<3)corridor.update(dt,camera);else if(activeChapter===3)controlRoom.update(dt,{playerPosition:camera.position});else if(activeChapter===4)farm.update(dt,{camera,playerPosition:camera.position,phase:farmStory.stage,flashlightOn:flashlight.enabled});else finalScene.update(dt,{camera,playerPosition:camera.position,stage:finalStory.stage});updateFlashlight(dt);if(activeChapter<4)cctv.update(dt,{active:activeChapter===3,viewing:currentScreen==='device-screen'||currentScreen==='archive-screen',camera});audio.update(dt);
    residents.setActive(activeChapter===4&&farmStory.revealed);residents.update(dt,{camera,blackout:farmStory.blackout,externalFeeds:['feeding','conditioning'].filter(id=>cctv.videoFeeds.getTexture(id))});
    camera.getWorldDirection(forward);audio.setListener(camera.position.toArray(),forward.toArray());
    phone.position.y=phonePosition.y+(activeChapter===1&&story.phase==='explore'&&!story.phoneSeen?Math.sin(gameTime*50)*.0004:0);
    if(gameTime>captionUntil)$('caption').textContent='';
    
  }else if(profiler?.active){facility.update(dt,camera);if(activeChapter<3)corridor.update(dt,camera);else if(activeChapter===3)controlRoom.update(dt,{playerPosition:camera.position});else if(activeChapter===4)farm.update(dt,{camera,playerPosition:camera.position,phase:farmStory.stage,flashlightOn:flashlight.enabled});else finalScene.update(dt,{camera,playerPosition:camera.position,stage:finalStory.stage});updateFlashlight(dt);}
  if(titleSubject&&currentScreen==='title-screen'&&time-lastTitleFrame>100){lastTitleFrame=time;titleSubject.setTime(time/1000);dirty=true;}
  updatePrompt();if(!active&&!dirty&&!profiler?.active)return;
  mediaView?.update({activeChapter,running,currentScreen});threatVisual?.update(threat.diagnostics);
  try{pipeline.render(dt);dirty=false;profiler?.afterFrame();}catch(error){fatal(error);return;}
  lastFrameMs=raw*1000;if(active){frames.push(lastFrameMs);if(frames.length>300)frames.shift();}
  if(dev&&time-lastPerf>500){lastPerf=time;updateAssetStatus();$('dev-readout').textContent=JSON.stringify({chapter:activeChapter,phase:activeChapter===5?finalStory.stage:activeChapter===4?farmStory.stage:activeChapter===3?controlStory.stage:activeChapter===2?corridorStory.stage:story.phase,time:Math.round(activeChapter===5?finalStory.elapsed:activeChapter===4?farmStory.elapsed:activeChapter===3?controlStory.elapsed:activeChapter===2?corridorStory.elapsed:story.elapsed),position:camera.position.toArray().map(n=>+n.toFixed(2)),locomotion:locomotion?.diagnostics,cell:cellFurnishings?.diagnostics,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,facility:facility.diagnostics,corridor:corridor.diagnostics,events:corridorEventLog,controlEvents:controlEventLog,farmEvents:farmEventLog,farm:farm.diagnostics,final:finalScene?.diagnostics,finalState:finalStory.diagnostics,finalEvents:finalEventLog,ending:ending?{active:ending.active,mode:ending.mode,elapsed:ending.elapsed}:null,identity:identity?.diagnostics,subjects:corridorSubjects?.diagnostics,soundscape:soundscape?.getDiagnostics?.(),narrative:directorLog.slice(-12),threat:threat.diagnostics,flashlight:flashlight.diagnostics,control:controlRoom.diagnostics,cctv:cctv.diagnostics,media:mediaView?.diagnostics,video:cctv.videoFeeds.diagnostics,observer:audio.status.observerVoice,textureBudget:diagnostic.textureBudgetSummary,profiling:profiler.summary()},null,2);}
}
function fatal(error){identity?.end('error');soundscape?.reset();++runToken;stopped=true;running=false;ending?.cancel();prologue?.cancel();audio.setPaused(true);audio.cancelSpeech();diagnostic.errors.push(String(error?.stack||error));diagnostic.stage='failed';$('loading').hidden=true;$('fatal').hidden=false;$('fatal-message').textContent=error.message||String(error);$('fatal-retry').onclick=()=>location.reload();releasePointer();console.error(error);}
function reviewFacility(){
  ++runToken;reviewSession=true;audio.reset();resetWorld();running=true;story.restore('window');resetCurtain();facility.reset();facility.group.visible=true;setCamera([-.20,1.58,5.12],[.19,1.49,6.035]);$('blackout').style.opacity='0';$('chapter-card').hidden=true;$('dev-drag').checked=true;setScreen(null);story.openCurtain();curtain.toggle();facility.startReveal();flashlight.setEnabled(true);audio.unlock();audio.setZone('facility');audio.beginCurtainReveal();soundscape?.cue('curtain');audio.play('curtain',windowPosition.toArray());
}
function controls(){
  $('new-game').onclick=()=>readProgress(storage)?setScreen('confirm-screen'):startGame().catch(fatal);$('confirm-new').onclick=()=>startGame().catch(fatal);$('cancel-new').onclick=()=>setScreen('title-screen');
  $('retry-checkpoint').onclick=retryContainment;$('failure-to-title').onclick=toTitle;
  $('continue-game').onclick=()=>startGame(true).catch(fatal);$('resume-game').onclick=()=>capturePointer();$('retry-pointer').onclick=()=>capturePointer();
  for(const id of ['title-return','end-title-return'])$(id).onclick=toTitle;$('replay-game').onclick=()=>startGame().catch(fatal);$('fatal-retry').onclick=()=>location.reload();
  for(const id of ['settings-open','pause-settings'])$(id).onclick=()=>{returnScreen=currentScreen;setScreen('settings-screen');};$('settings-close').onclick=()=>setScreen(returnScreen);
  $('credits-open').onclick=()=>setScreen('credits-screen');$('credits-close').onclick=()=>setScreen('title-screen');
  $('phone-close').onclick=closePhone;$('phone-call').onclick=()=>{$('call-failed').hidden=false;};
  for(const id of ['volume','sensitivity','brightness','quality','subtitles','fov','film','vignette','grain','lens','breathing','detectionAssist']){const e=$(id),check=e.type==='checkbox';if(check)e.checked=prefs[id];else e.value=prefs[id];e.oninput=()=>{prefs[id]=check?e.checked:id==='quality'?e.value:Number(e.value);savePrefs();};}
  $('device-next').onclick=()=>processControlEvents(controlStory.interact('camera-next'));
  $('device-close').onclick=closeDevice;$('archive-close').onclick=closeDevice;
  document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===$('canvas'))return;if(ignoreLockLoss){ignoreLockLoss=false;return;}if(running&&!currentScreen)pause();});
  document.addEventListener('mousemove',e=>{if(!running||currentScreen||benchmarkFrozen||ending?.active||identity?.active||(activeChapter===1&&story.phase==='waking')||(document.pointerLockElement!==$('canvas')&&!(dev&&drag&&$('dev-drag').checked)))return;yaw-=e.movementX*.0017*prefs.sensitivity;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0017*prefs.sensitivity,-1.35,1.35);camera.rotation.set(pitch,yaw,0,'YXZ');});
  $('canvas').onpointerdown=()=>{if(dev&&$('dev-drag').checked)drag=true;};window.addEventListener('pointerup',()=>drag=false);
  document.addEventListener('keydown',e=>{
    if(prologue?.active||ending?.active)return;
    if(identity?.active){if(e.code==='KeyE'||e.code==='Escape'){e.preventDefault();identity.end('closed');}return;}
    if(e.target?.matches?.('input,select,textarea')&&e.code!=='Escape')return;
    if(e.code==='Escape'){e.preventDefault();if(['device-screen','archive-screen'].includes(currentScreen)){closeDevice();return;}if(currentScreen==='phone-screen'){setScreen('pause-screen');return;}if(['settings-screen','credits-screen','confirm-screen'].includes(currentScreen)){setScreen(currentScreen==='settings-screen'?returnScreen:'title-screen');return;}if(!currentScreen)pause();return;}
    if(e.code==='Tab'&&currentScreen){const focusable=[...$(currentScreen).querySelectorAll('button:not(:disabled),a[href],input,select,[tabindex="0"]')];if(focusable.length){const i=focusable.indexOf(document.activeElement);e.preventDefault();focusable[(i+(e.shiftKey?-1:1)+focusable.length)%focusable.length].focus();}return;}
    if(e.code==='KeyF'&&!e.repeat&&!currentScreen&&running&&activeChapter>=1){e.preventDefault();flashlight.toggle();audio.play('flashlight',camera.position.toArray());dirty=true;return;}
    if(e.code==='KeyE'&&!e.repeat){if(['phone-screen','device-screen','archive-screen'].includes(currentScreen)||!currentScreen){e.preventDefault();interact();}return;}
    if(currentScreen)return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys.add(e.code);
    if(dev&&e.code==='F3'){e.preventDefault();$('dev-panel').hidden=!$('dev-panel').hidden;}
  });
  document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();if(running&&!currentScreen)pause();});document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden&&running)pause();});window.addEventListener('resize',resize);
  if(dev){
    $('dev-panel').hidden=false;$('dev-banner').hidden=false;
    $('dev-prologue').onclick=()=>reviewPrologue().catch(fatal);
    $('dev-chapter05').onclick=()=>reviewFinal().catch(fatal);
    $('dev-stairs').onclick=()=>reviewFinal().catch(fatal);
    $('dev-surface-door').onclick=()=>reviewFinal('final-stairs',{position:[22.75,5.07,-49],target:[23.8,4.57,-49]}).catch(fatal);
    $('dev-street').onclick=()=>reviewFinal('street-enter').catch(fatal);
    $('dev-pigeons').onclick=()=>reviewFinal('street-enter',{position:[30.2,5.07,-49],target:[31.4,4.89,-47.48]}).catch(fatal);
    $('dev-ending').onclick=()=>reviewFinal('ending-start').catch(fatal);
    $('dev-ending-apply').onclick=()=>{try{ending.setSource($('dev-ending-url').value,{audio:true});$('dev-ending-status').textContent=ending.source?'검수용 엔딩 영상 적용됨':'내장 3D CCTV 연출 적용됨';updateAssetStatus();}catch(error){$('dev-ending-status').textContent=error.message;}};
    $('dev-book-cover-apply').onclick=()=>{try{applyBookCover($('dev-book-cover-url').value);$('dev-book-cover-status').textContent='이 브라우저에만 적용됩니다.';}catch(error){$('dev-book-cover-status').textContent=error.message;}};

    $('dev-prologue-apply').onclick=()=>{try{prologue.setSource($('dev-prologue-url').value,{audio:true});$('dev-prologue-status').textContent=prologue.source?'검수용 영상 적용됨':'내장 3D 프롤로그 적용됨';}catch(error){$('dev-prologue-status').textContent=error.message;}};
    if($('dev-identity'))$('dev-identity').onclick=()=>{++runToken;reviewSession=true;audio.reset();resetWorld();running=true;story.restore('phone');$('dev-drag').checked=true;$('blackout').style.opacity='0';$('chapter-card').hidden=true;setScreen(null);setCamera([.64,1.6,2.2],identity.anchor.toArray());flashlight.setEnabled(true);audio.unlock();updatePrompt();};
    $('dev-window').onclick=()=>setCamera([-.20,1.58,5.12],[.19,1.49,6.035]);
    $('dev-start-reveal').onclick=reviewFacility;
    const corridorReview=()=>{++runToken;reviewSession=true;audio.reset();resetWorld();restoreCorridor('corridor-enter');running=true;$('dev-drag').checked=true;$('blackout').style.opacity='0';$('chapter-card').hidden=true;setScreen(null);audio.unlock();};
    $('dev-corridor').onclick=corridorReview;
    if($('dev-chapter02'))$('dev-chapter02').onclick=corridorReview;
    for(const [id,p,t] of [['dev-048',[0,1.47,-3.1],[-1.06,1.2,-4.15]],['dev-cctv',[0,1.47,-8.3],[-.86,2.24,-9.15]],['dev-control',[0,1.47,-13.4],[0,1.4,-17.5]]])if($(id))$(id).onclick=()=>setCamera(p,t);
    $('dev-room').onclick=()=>{reviewSession=true;audio.reset();resetWorld();story.restore('awake');flashlight.setEnabled(true);running=true;$('dev-drag').checked=true;setCamera([-.03,1.55,1.85],[.65,.9,4.65]);$('blackout').style.opacity='0';setScreen(null);};
    $('dev-fov').onchange=e=>{cameraMotion.setFov(Number(e.target.value));camera.fov=Number(e.target.value);camera.updateProjectionMatrix();dirty=true;};
    $('dev-ao').checked=pipeline.ao.enabled;$('dev-ao').onchange=e=>{pipeline.setAO(e.target.checked);resize();};
    $('perf-capture').onclick=()=>{reviewSession=true;$('perf-result').hidden=true;profiler.startCapture({label:'v70-chapter'+activeChapter+'-'+(activeChapter===5?(camera.position.x<24.15?'stairs':'street'):activeChapter===4?'farm':activeChapter===3?'control':activeChapter===2?'corridor':facility.group.visible?'facility':'room'),warmup:3,seconds:12});};
    $('perf-compare').onclick=()=>{reviewSession=true;$('perf-result').hidden=true;profiler.startComparison({label:'v70-chapter'+activeChapter+'-comparison',warmup:3,seconds:8,includeFilm:true});};
    $('perf-download').onclick=()=>profiler.download();
    $('perf-route').onclick=()=>{reviewSession=true;$('perf-result').hidden=true;profiler.startCapture({label:'v70-active-route',warmup:1,seconds:20,freeze:false});};
    $('dev-chapter03').onclick=()=>{++runToken;reviewSession=true;audio.reset();resetWorld();restoreControl();running=true;$('dev-drag').checked=true;$('blackout').style.opacity='0';$('chapter-card').hidden=true;setScreen(null);audio.unlock();};
    for(const [id,p,t] of [['dev-monitor',[-.95,1.47,-17.6],[-1.42,1.12,-18.94]],['dev-archive',[.95,1.47,-17.7],[1.35,.84,-18.88]],['dev-unlock',[0,1.47,-19.3],[.83,1.13,-20.09]],['dev-exit',[0,1.47,-20.6],[0,1.4,-25.4]]])$(id).onclick=()=>setCamera(p,t);
    const farmReview=(cp='farm-threshold')=>{++runToken;reviewSession=true;audio.reset();resetWorld();restoreFarm(cp);running=true;$('dev-drag').checked=true;$('blackout').style.opacity='0';$('chapter-card').hidden=true;setScreen(null);audio.unlock();};
    if($('dev-chapter04'))$('dev-chapter04').onclick=()=>farmReview();
    $('dev-threat').onclick=()=>{farmReview('farm-blackout');setCamera([0,1.47,-43],[.68,2.1,-47.6]);updatePrompt();};
    $('dev-human-motion').onclick=()=>{farmReview('farm-revealed');processFarmEvents(farmStory.update(.01,{position:[-4.9,1.47,-30.4]}));processFarmEvents(farmStory.interact('feeding-apparatus'));setCamera([-4.8,1.47,-34],farm.anchors.conditionWindow.toArray());updatePrompt();};
    const farmJumps=[['dev-farm-door','farm-threshold',[0,1.47,-25.3],farm.anchors.revealDoor],['dev-cell049','farm-revealed',[-4.8,1.47,-30.4],farm.anchors.cell049],['dev-feed','farm-revealed',[-4.9,1.47,-30.4],farm.anchors.feedingPanel],['dev-human','farm-revealed',[-4.8,1.47,-34],farm.anchors.conditionWindow],['dev-security','feeding-complete',[0,1.47,-38],farm.anchors.securityCamera],['dev-lever','farm-blackout',[-.4,1.47,-44.55],farm.anchors.lever],['dev-farm-exit','escape-open',[10.4,1.47,-49],farm.anchors.exit]];
    for(const [id,cp,position,target]of farmJumps)if($(id))$(id).onclick=()=>{farmReview(cp);setCamera(position,target.toArray());updatePrompt();};
  }
}
async function boot(){try{
  renderer=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:false,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.info.autoReset=false;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x06090b);scene.fog=new THREE.FogExp2(0x101714,.018);camera=new THREE.PerspectiveCamera(prefs.fov,innerWidth/innerHeight,.055,100);RectAreaLightUniformsLib.init();cameraMotion=createHorrorCameraMotion(camera);
  const materials=await makeMaterials();sceneMaterials=materials;world=buildArchitecture(scene,materials);colliders.push(...world.colliders);world.lights.forEach(disableUnusedLight);world.group.traverse(o=>{for(const m of (Array.isArray(o.material)?o.material:[o.material]).filter(Boolean))if(m.name==='ceiling_diffuser')m.emissiveIntensity=0;});
  const pmrem=new THREE.PMREMGenerator(renderer),envScene=new RoomEnvironment(),env=pmrem.fromScene(envScene,.04);scene.environment=env.texture;envScene.dispose();pmrem.dispose();
  diagnostic.textureBudgetSummary={note:'Estimated RGBA8+mip texture storage, not measured VRAM'};
  await loadModels();for(const key of ['beforeEstimatedMiB','afterEstimatedMiB','savedEstimatedMiB','resizedTextures'])diagnostic.textureBudgetSummary[key]=diagnostic.textureBudget.reduce((sum,item)=>sum+(item[key]||0),0);curtain=createCurtainController(models.get('curtain').group,scene);buildPhone();
  $('load-detail').textContent='관찰시설을 준비하고 있습니다.';
  facility=await createFacility(scene,{materials,pigeonUrl:new URL('../../assets/pigeon.glb',import.meta.url).href,renderer});diagnostic.facility=facility.diagnostics;
  if(!facility.ready)throw Error('비둘기 모델을 읽지 못했습니다. 핵심 장면을 대신할 임시 모델은 사용하지 않습니다.');
  facilityLightPose=facility.lights.map(light=>({light,position:light.position.clone(),quaternion:light.quaternion.clone(),color:light.color.clone(),width:light.width,height:light.height,target:light.isSpotLight?light.target.position.clone():null,distance:light.distance,angle:light.angle,penumbra:light.penumbra}));
  corridor=createChapter02(scene,{materials,models,sharedLight:facility.lights.find(l=>l.isRectAreaLight),createPigeonActor:facility.createActor,ownControlRoom:false});
  scene.attach(corridor.controlDoor.group);
  controlRoom=createChapter03(scene,{materials,models,sharedLight:facility.lights.find(l=>l.isRectAreaLight)});
  applyDecayToRoot(controlRoom.group,{clone:false,strength:.85});
  farm=createChapter04(scene,{materials,models,sharedLight:facility.lights.find(l=>l.isRectAreaLight),createPigeonActor:facility.createActor,flockGeometry:facility.group.getObjectByName('adult_pigeons_rank_7')});
  applyDecayToRoot(farm.group,{clone:false,strength:.85});
  $('load-detail').textContent='인물과 움직임을 준비하고 있습니다.';diagnostic.humanAssets=await prepareCaptiveAssets({loader:new GLTFLoader(),onProgress:({loaded,total})=>{$('load-detail').textContent='인물과 움직임을 준비하고 있습니다. '+loaded+'/'+total;}});
  corridorSubjects=createCorridorSubjects(scene);soundscape=createFacilitySoundscape({audio});
   identity=createIdentityInspection(scene,{onPose:shot=>{setCamera(shot.position,shot.target);camera.fov=shot.fov;camera.updateProjectionMatrix();},onLine:line=>{const token=runToken;audio.speakLine(line.id,{text:line.text,onCaption:text=>{if(token===runToken&&identity.active)caption(text,2.6);}}).catch(error=>diagnostic.warnings.push(error.message));},onFinish:finishIdentity});
   cctvSubjects={'047':createSubject(THREE,{id:'047',variant:0,position:[-.85,0,2.5],rotation:-Math.PI/2,pose:'standing'}),'048':createSubject(THREE,{id:'048',variant:3,position:[.55,0,1.8],rotation:0,pose:'standing'})};
   for(const actor of Object.values(cctvSubjects)){scene.add(actor.group);actor.group.visible=false;}
   endingSubject=createSubject(THREE,{id:'049',variant:2});scene.add(endingSubject.group);endingSubject.group.visible=false;
   titleSubject=createSubject(THREE,{id:'048',variant:3,position:[.48,0,3.65],rotation:Math.PI-.1});scene.add(titleSubject.group);titleSubject.group.visible=false;
   residents=createCaptiveResidents(farm.group,{windowPositions:[{id:'050',position:[-7.65,0,-34],rotation:Math.PI/2},{id:'051',position:[-7.5,0,-37.6],rotation:Math.PI/2}]});sleepingCaptive=createSleepingCaptive(scene);
  captiveSeats=createCaptiveSeatSupports(farm.group,{chairSource:models.get('chair').group});farm.diagnostics.seatSupports=captiveSeats.diagnostics;
  farm.diagnostics.humanMediaStatus='built-in-3d-adult-silhouettes';farm.diagnostics.humans=residents.diagnostics;
  for(const screen of farm.mediaScreens||[])screen.mesh.position.z-=3.6;
  threatVisual=createContainmentVisual({scene,parent:farm.group,threat,cameraRig:farm.containmentCamera});
  flashlight=createFlashlight({scene,camera,light:world.lights.find(l=>l.name===world.lighting.staticShadowLight)});
  world.floorZones.push(...farm.floorZones);colliders.push(...farm.colliders);diagnostic.farm=farm.diagnostics;
  world.floorZones.push(...controlRoom.floorZones);colliders.push(...controlRoom.colliders);
  world.floorZones.push(...corridor.floorZones);colliders.push(...corridor.colliders);
  focusColliders.push(...world.colliders,...corridor.colliders,...controlRoom.colliders,...farm.colliders);
  locomotion=createLocomotion({colliders,floorZones:world.floorZones,getFloorHeight:playerFloorHeight,getActorColliders:()=>activeChapter===2?corridorSubjects?.getColliders():null});resetFeet();
  lightZone='corridor';changeLightZone('room');
  for(const [id,{group}] of models)if(id!=='curtain')freezeStaticObjects(group);
  pipeline=createGamePipeline(renderer,scene,camera,{ao:false});pipeline.refreshExclusions();facility.group.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('adult_pigeons_rank_'))pipeline.ao.excluded.push(o);});resize();controls();savePrefs();
  profiler=createSceneProfiler({renderer,scene,camera,pipeline,onFreeze:value=>{benchmarkFrozen=value;keys.clear();},onFinish:report=>{if(dev){$('perf-result').textContent=JSON.stringify(report,null,2);$('perf-result').hidden=false;}}});
  cctv=createCCTV({renderer,scene,screens:controlRoom.screens,beforeCapture:feed=>{
    const roots=[cellFurnishings.group,world.group,...[...models.values()].map(m=>m.group),curtain.right,phone,facility.group,corridor.group,controlRoom.group,farm.group],vis=roots.map(o=>o.visible),exposure=renderer.toneMappingExposure,environmentLevel=scene.environmentIntensity;
    roots.forEach((o,i)=>o.visible=i<roots.length-4);setRoomModelsVisible(true);facility.group.visible=false;corridor.group.visible=false;controlRoom.group.visible=false;farm.group.visible=false;
    // Other units reuse the facility's modular room, with distinct furnishings.
    if(feed.id==='047')for(const id of ['chair','notebook','notebook-stacked','mug','bottle','shoe-pair'])models.get(id).group.visible=false;
    if(feed.id==='048')for(const id of ['desk','lamp','props','notebook','notebook-stacked','mug','bottle'])models.get(id).group.visible=false;
    const subjectVisibility=Object.values(cctvSubjects).map(a=>a.group.visible);for(const [id,actor]of Object.entries(cctvSubjects)){actor.group.visible=id===feed.id;if(actor.group.visible)actor.setTime(feed.playbackTime||0);}
    const hiddenSubjects=[corridorSubjects?.group,titleSubject?.group,endingSubject?.group,identity?.group].filter(Boolean),hiddenVisibility=hiddenSubjects.map(g=>g.visible);hiddenSubjects.forEach(g=>g.visible=false);
    const wasSleeping=sleepingCaptive.visible;sleepingCaptive.setVisible(feed.id==='archive049');if(feed.id==='archive049')sleepingCaptive.setTime(feed.playbackTime||0);
    const lights=[...world.lights,...facility.lights],levels=lights.map(l=>l.intensity);lights.forEach(l=>l.intensity=l.name==='desk_practical'?3.4:0);renderer.toneMappingExposure=prefs.brightness;scene.environmentIntensity=.25;
    return()=>{hiddenSubjects.forEach((g,i)=>g.visible=hiddenVisibility[i]);Object.values(cctvSubjects).forEach((a,i)=>a.group.visible=subjectVisibility[i]);scene.environmentIntensity=environmentLevel;sleepingCaptive.setVisible(wasSleeping);roots.forEach((o,i)=>o.visible=vis[i]);lights.forEach((l,i)=>l.intensity=levels[i]);renderer.toneMappingExposure=exposure;};
  }});prologue=createPrologue();ending=createEnding();await Promise.all([cctv.prepare(),prologue.prepare(),ending.prepare(),loadBookCover(),audio.loadManifest(new URL('../media/effects.json',import.meta.url).href).catch(error=>diagnostic.warnings.push(error.message)),fetch(new URL('../media/voices.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Voice manifest unavailable');return r.json();}).then(manifest=>{voiceManifest=manifest.voices||{};return audio.configureVoices(voiceManifest,new URL('../media/',import.meta.url).href);}).catch(error=>diagnostic.warnings.push(error.message))]);mediaView=createMediaView({cctv,farm,camera});updateAssetStatus();
  renderer.shadowMap.needsUpdate=true;
  $('load-detail').textContent='시작을 준비하고 있습니다.';await renderer.compileAsync(scene,camera);pipeline.render(1/60);
  // Warm every spatial shader/geometry path once before controls are handed over.
  const warmRoots=[world.group,facility.group,corridor.group,controlRoom.group,farm.group],warmVisible=warmRoots.map(o=>o.visible);
  const warmTarget=new THREE.WebGLRenderTarget(128,72),warmOldTarget=renderer.getRenderTarget();
  warmRoots.forEach(o=>o.visible=true);
  for(const [position,target] of [[[0,1.6,5.12],[0,3.5,16]],[[0,1.47,-7],[0,1,-13]],[[0,1.47,-17],[-1,1,-19]],[[0,1.47,-28],[-6,3,-34]]]){
    setCamera(position,target);farm.updateVisibility(camera);await renderer.compileAsync(scene,camera);renderer.setRenderTarget(warmTarget);renderer.render(scene,camera);
  }
  renderer.setRenderTarget(warmOldTarget);warmTarget.dispose();warmRoots.forEach((o,i)=>o.visible=warmVisible[i]);
  ready=true;diagnostic.stage='ready';$('loading').hidden=true;toTitle();
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fatal(Error('그래픽 연결이 중단되었습니다. 새로고침 후 이어하기를 선택해 주세요.'));});
  if(dev){window.__CHAPTER01__={finalStory,ending,ensureFinalChapter,restoreFinal,reviewFinal,get finalScene(){return finalScene;},diagnostic,prologue,identity,corridorSubjects,soundscape,residents,sleepingCaptive,story,corridorStory,controlStory,farmStory,corridor,controlRoom,farm,flashlight,cctv,profiler,scene,camera,renderer,world,facility,models,canStand,setCamera,startGame,reviewFacility,interact,updatePrompt,get target(){return interactable;},get screen(){return currentScreen;},get frames(){return frames;},audio,checkpoint,teleport:(p,t)=>setCamera(p,t)};}
  if(review&&dev)reviewFacility();last=performance.now();requestAnimationFrame(frame);
}catch(error){fatal(error);}}
window.addEventListener('error',e=>diagnostic.errors.push(e.message));window.addEventListener('unhandledrejection',e=>diagnostic.errors.push(String(e.reason)));
boot();

window.addEventListener('pagehide',event=>{prologue?.pause();ending?.pause();cctv?.videoFeeds.pauseAll();audio.setPaused(true);if(!event.persisted){prologue?.dispose();ending?.dispose();cellFurnishings?.dispose();finalScene?.dispose();mediaView?.dispose();cctv?.dispose();captiveSeats?.dispose();residents?.dispose();sleepingCaptive?.dispose();identity?.dispose();corridorSubjects?.dispose();soundscape?.dispose();for(const a of Object.values(cctvSubjects))a.dispose();endingSubject?.dispose();titleSubject?.dispose();audio.reset();}});

window.addEventListener('pageshow',event=>{if(event.persisted){last=0;if(activeChapter===5&&!finalStory.complete&&['ending','ending-ready'].includes(finalStory.stage)&&!ending?.active){toTitle();return;}if(!running&&!currentScreen&&!prologue?.active&&!ending?.active){toTitle();return;}audio.setPaused(!!currentScreen||!!prologue?.paused||!!ending?.paused);dirty=true;}});
