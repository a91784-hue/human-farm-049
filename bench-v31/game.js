import {createSceneProfiler} from '../shared/performance.js';
import * as THREE from 'room-module-2';
import { GLTFLoader } from 'room-module-23';
import { RoomEnvironment } from 'room-module-24';
import { RectAreaLightUniformsLib } from 'room-module-25';
import { createRoomPipeline } from '../src/room-module-7.js';
import { createCurtainController } from '../src/room-module-5.js';
import { mergeStaticModel } from '../src/room-module-21.js';
import { buildArchitecture } from './architecture.js';
import { createFacility } from './facility.js';
import { createChapterAudio } from './audio.js';
import { createChapterState,readSave,writeSave,readSettings,SETTINGS_KEY } from './state.js';

const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const dev=params.get('dev')==='1',review=params.get('review')==='facility';
let storage;try{storage=window.localStorage;}catch{storage={getItem:()=>null,setItem:()=>{throw Error('Storage unavailable');}};}
const prefs=readSettings(storage),story=createChapterState(),audio=createChapterAudio({volume:prefs.volume});
const diagnostic={build:'v3-chapter01-review-03',errors:[],warnings:[],assets:[],qualityStatus:'awaiting user review',observerVoice:'recording required',stage:'loading'};
const keys=new Set(),models=new Map(),colliders=[],forward=new THREE.Vector3();
const screens=['title-screen','pause-screen','settings-screen','credits-screen','confirm-screen','phone-screen','end-screen','pointer-screen'];
let scene,camera,renderer,pipeline,world,facility,curtain,phone,phoneScreen,phoneGlow;
let profiler,benchmarkFrozen=false;
let currentScreen='loading',returnScreen='title-screen',running=false,ready=false,stopped=false,reviewSession=false;
let yaw=Math.PI,pitch=-.12,last=0,gameTime=0,stepDistance=0,captionUntil=0,hintUntil=0,interactable=null;
let drag=false,ignoreLockLoss=false,runToken=0,lastPerf=0,frames=[],lastFrameMs=0,dirty=true;
const phonePosition=new THREE.Vector3(-1.04,.818,4.13),windowPosition=new THREE.Vector3(0,1.4,5.6),doorPosition=new THREE.Vector3(.13,1,0);

function caption(text,duration=3,force=false){$('caption').textContent=(prefs.subtitles||force)?text:'';captionUntil=gameTime+duration;}
function hideHUD(){for(const id of ['reticle','interaction-prompt','control-hint'])$(id).hidden=true;}
function setScreen(id){
  for(const name of screens)$(name).hidden=name!==id;currentScreen=id;
  if(id){hideHUD();keys.clear();story.setPaused(true);audio.setPaused(true);releasePointer();
    requestAnimationFrame(()=>$(id)?.querySelector('button:not(:disabled),input,select')?.focus());
  }else{story.setPaused(false);audio.setPaused(false);$('canvas').focus();}
}
function releasePointer(){if(document.pointerLockElement){ignoreLockLoss=true;document.exitPointerLock();}}
function pause(){if(!running||currentScreen==='end-screen')return;setScreen('pause-screen');}
async function capturePointer(){
  if(dev&&$('dev-drag').checked){setScreen(null);return true;}
  try{await $('canvas').requestPointerLock();if(document.pointerLockElement!==$('canvas'))throw Error('Pointer lock was not granted');setScreen(null);return true;}
  catch(error){diagnostic.warnings.push('Pointer lock: '+error.message);$('pointer-message').textContent='마우스 시점 제어를 허용한 뒤 계속하기를 눌러 주세요. PC Chrome 또는 Edge에서 플레이할 수 있습니다.';setScreen('pointer-screen');return false;}
}
function setCamera(position,target){camera.position.fromArray(position);const d=new THREE.Vector3(...target).sub(camera.position).normalize();pitch=Math.asin(d.y);yaw=Math.atan2(-d.x,-d.z);camera.rotation.set(pitch,yaw,0,'YXZ');dirty=true;}
function canStand(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||!world.floorZones.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ))return false;
  const radius=.22;return !colliders.some(b=>{if(b.disabled)return false;const cx=Math.max(b.minX,Math.min(x,b.maxX)),cz=Math.max(b.minZ,Math.min(z,b.maxZ));return(x-cx)**2+(z-cz)**2<radius**2;});
}
function checkpoint(name){if(reviewSession)return;if(!writeSave(storage,name))diagnostic.warnings.push('Save unavailable');$('continue-game').disabled=!readSave(storage);}
function resetCurtain(){if(curtain.open)curtain.toggle();for(let i=0;i<100;i++)curtain.update(.1);}
function openCurtainInstant(){if(!curtain.open)curtain.toggle();for(let i=0;i<100;i++)curtain.update(.1);}

async function startGame(resume=false){
  const token=++runToken;running=false;reviewSession=false;audio.reset();
  audio.setVolume(prefs.volume);audio.setZone('room');audio.setAmbientMode('normal');world.door.reset();world.setCorridorLit(false);facility.reset();facility.group.visible=false;resetCurtain();
  gameTime=0;stepDistance=0;captionUntil=0;keys.clear();$('caption').textContent='';$('chapter-card').hidden=true;
  $('blackout').style.opacity=resume?'0':'1';
  running=true;diagnostic.stage='playing';
  const saved=resume?readSave(storage):null;
  if(saved){
    story.restore(saved.checkpoint);
    if(saved.checkpoint==='complete'){showEnd();return;}
    if(['revealed','door'].includes(saved.checkpoint)){openCurtainInstant();facility.group.visible=true;facility.revealInstant();audio.setAmbientMode('facility');audio.setZone('facility');setCamera([0,1.6,4.95],[0,3,15]);if(saved.checkpoint==='door'){world.door.setOpen(true);world.setCorridorLit(true);}}
    else setCamera([-.02,1.6,3.7],[-1.04,.818,4.13]);
    hintUntil=6;
  }else{story.start();checkpoint('awake');setCamera([1.04,.79,4.85],[.4,2.3,4.35]);}
  audio.setPaused(false);const soundReady=audio.unlock();const pointerReady=capturePointer();
  await Promise.all([soundReady,pointerReady]);if(token!==runToken)return;applyLighting();
  if(!resume&&!currentScreen)audio.play('breath',[1.04,1,4.8]);
}
function toTitle(){
  ++runToken;running=false;reviewSession=false;story.setPaused(true);audio.reset();audio.setPaused(true);world.door.reset();world.setCorridorLit(false);facility.reset();facility.group.visible=false;resetCurtain();
  $('blackout').style.opacity='0';$('chapter-card').hidden=true;$('caption').textContent='';
  setCamera([-.03,1.55,1.85],[.65,.9,4.65]);setScreen('title-screen');$('continue-game').disabled=!readSave(storage);applyLighting();diagnostic.stage='title';
}
function showEnd(){checkpoint('complete');running=false;audio.setAmbientMode('silent');$('blackout').style.opacity='1';$('caption').textContent='';setScreen('end-screen');diagnostic.stage='complete';}

async function makeMaterials(){
  const loader=new THREE.TextureLoader(),maps={};let count=0;
  await Promise.all(['wood_floor','beige_wall_001'].flatMap(base=>['diffuse','nor_gl','rough','ao'].map(async slot=>{
    const texture=await loader.loadAsync(new URL('../assets/'+base+'_'+slot+'_1k.jpg',import.meta.url).href);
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
    let gltf=cache.get(item.file);if(!gltf){gltf=await loader.loadAsync(new URL('../assets/'+item.file.split('/').pop(),import.meta.url).href);cache.set(item.file,gltf);}
    const source=gltf.scene.clone(true),group=new THREE.Group();group.name=item.id;group.add(source);
    if(item.normalize){source.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(source),factor=item.normalize.height/b.getSize(new THREE.Vector3()).y;source.scale.setScalar(factor);source.position.set(-(b.min.x+b.max.x)*.5*factor,-b.min.y*factor,-(b.min.z+b.max.z)*.5*factor);}
    group.position.fromArray(item.position||[0,0,0]);group.rotation.set(...(item.rotation||[0,0,0]));group.scale.setScalar(item.scale||1);
    source.traverse(o=>{if(o.isLight)o.intensity=0;if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;for(const m of(Array.isArray(o.material)?o.material:[o.material]))for(const t of Object.values(m))if(t?.isTexture)t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());});
    if(item.id!=='curtain')mergeStaticModel(source);scene.add(group);models.set(item.id,{group,item});colliders.push(...(item.colliders||[item.collider]).filter(Boolean));
    if(item.light){const l=item.light,light=new THREE.SpotLight(l.color,l.intensity,l.distance,l.angle,1,2);light.name='desk_practical';light.position.fromArray(l.position);light.target.position.fromArray(l.target);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.camera.near=.06;light.shadow.camera.far=l.distance;light.shadow.normalBias=.003;light.shadow.bias=-.00008;scene.add(light,light.target);world.lights.push(light);}
    diagnostic.assets.push(item.id);$('load-progress').value=8+diagnostic.assets.length;
    const credit=document.createElement('p');credit.textContent=item.title+' — '+item.credit?.author+' · '+item.credit?.license;$('credits-content').append(credit);
    if(item.credit?.url){const a=document.createElement('a');a.href=item.credit.url;a.textContent='에셋 원본';a.target='_blank';a.rel='noopener';$('credits-content').append(a);}
  }
  const extra=document.createElement('p');extra.textContent='Pigeon — kenchoo / 원 모델 ₦₥₵ ฿₵ · CC BY 4.0. 바닥·벽 — Poly Haven · CC0. Three.js · MIT.';$('credits-content').append(extra);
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
  phoneGlow=new THREE.PointLight(0xb8d4ce,.025,.5,2);phoneGlow.position.y=.06;phone.add(phoneGlow);scene.add(phone);
}
function applyLighting(){
  if(!renderer)return;
  const opened=curtain?.amount||0;
  for(const light of world.lights){light.userData.baseIntensity??=light.intensity;
    if(light.name===world.lighting.fixtures.ceiling||light.name===world.lighting.staticShadowLight)light.intensity=0;
    else if(light.name===world.lighting.fixtures.observation)light.intensity=0;
    else light.intensity=light.userData.baseIntensity;
  }
  scene.environmentIntensity=.17;renderer.toneMappingExposure=prefs.brightness;
  if(world.windowSpill)world.windowSpill.intensity=opened*5;
  renderer.shadowMap.needsUpdate=true;dirty=true;
}
function resize(){
  if(!pipeline)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  // Never supersample the desktop canvas. Medium additionally caps color at 720p.
  const budget=prefs.quality==='medium'?1280*720:1920*1080;
  const ratio=Math.min(devicePixelRatio,1,Math.sqrt(budget/(Math.max(1,innerWidth)*Math.max(1,innerHeight))));
  diagnostic.rendering=pipeline.resize(innerWidth,innerHeight,ratio,'1080',prefs.quality==='medium'?'off':'half');dirty=true;
}
function savePrefs(){try{storage.setItem(SETTINGS_KEY,JSON.stringify(prefs));}catch{}audio.setVolume(prefs.volume);applyLighting();resize();}
function targetAt(point,range,cos=.78){const delta=point.clone().sub(camera.position),d=delta.length();camera.getWorldDirection(forward);return d<range&&forward.dot(delta.normalize())>cos;}
function updatePrompt(){
  interactable=null;if(currentScreen||!running||['waking','reveal','corridor','complete'].includes(story.phase)){hideHUD();return;}
  $('reticle').hidden=false;$('control-hint').hidden=gameTime>hintUntil;
  if(story.phase==='explore'&&targetAt(phonePosition,1.65,.72))interactable='phone';
  else if(story.phase==='explore'&&story.windowReady&&targetAt(windowPosition,1.6,.75))interactable='curtain';
  else if(targetAt(new THREE.Vector3(doorPosition.x,THREE.MathUtils.clamp(camera.position.y,.25,1.9),doorPosition.z),1.55,.65))interactable=story.phase==='revealed'?'door':'locked';
  $('interaction-prompt').hidden=!interactable;
  $('interaction-label').textContent=({phone:'휴대폰 확인',curtain:'커튼 열기',door:world.door.open?'문 닫기':'문 열기',locked:'문 열기'})[interactable]||'';
}
function interact(){
  if(currentScreen==='phone-screen'){closePhone();return;}if(currentScreen||!interactable)return;
  if(interactable==='phone'){if(story.inspectPhone())checkpoint('phone');$('call-failed').hidden=true;setScreen('phone-screen');}
  if(interactable==='curtain'){
    if(!facility.ready){caption('관찰시설 모델을 불러오지 못했습니다. 페이지를 다시 열어 주세요.',5,true);return;}
    if(story.openCurtain()){curtain.toggle();facility.group.visible=true;facility.startReveal();audio.play('curtain',windowPosition.toArray());audio.play('facility',[0,7,15]);audio.setZone('facility');audio.setAmbientMode('facility');renderer.shadowMap.needsUpdate=true;}
  }
  if(interactable==='locked'){audio.play('locked',doorPosition.toArray());caption(story.phoneSeen?'잠겨 있다.':'문이 열리지 않는다.',2.2);}
  if(interactable==='door'){
    if(world.door.open&&camera.position.z<.65){caption('문에서 조금 물러서야 한다.',2);return;}
    world.door.setOpen(!world.door.open);world.setCorridorLit(true);audio.play('door',doorPosition.toArray());checkpoint('door');
  }
}
function closePhone(){capturePointer();}
function updateMovement(dt){
  if(currentScreen||!running||!['explore','revealed','corridor'].includes(story.phase))return;
  const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),r=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),length=Math.hypot(f,r);
  let moved=0;
  if(length){const speed=1.25*dt/length,dx=(-Math.sin(yaw)*f+Math.cos(yaw)*r)*speed,dz=(-Math.cos(yaw)*f-Math.sin(yaw)*r)*speed;const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.04));
    for(let i=0;i<steps;i++){const ox=camera.position.x,oz=camera.position.z;if(canStand(ox+dx/steps,oz))camera.position.x+=dx/steps;if(canStand(camera.position.x,oz+dz/steps))camera.position.z+=dz/steps;moved+=Math.hypot(camera.position.x-ox,camera.position.z-oz);}}
  stepDistance+=moved;if(stepDistance>.65){stepDistance%=.65;audio.play('step',[camera.position.x,world.floorHeightAt(camera.position.x,camera.position.z),camera.position.z]);}
  const eye=1.6+world.floorHeightAt(camera.position.x,camera.position.z);camera.position.y=THREE.MathUtils.damp(camera.position.y,eye,12,dt);
  camera.rotation.set(pitch+Math.sin(gameTime*1.8)*.0012,yaw,0,'YXZ');
  if(camera.position.z<-.75&&story.enterCorridor()){audio.setZone('corridor');audio.play('relay',[0,2.8,-7]);checkpoint('door');}
}
function waking(){
  const t=story.stageTime,ease=x=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
  let alpha=t<2?1:t<3.5?1-ease((t-2)/1.5):t<4.2?ease((t-3.5)/.7):1-ease((t-4.2)/2);
  $('blackout').style.opacity=String(alpha);$('chapter-card').hidden=!(t>1&&t<3.3);
  const rise=ease((t-5)/5),stand=ease((t-8)/4);
  const p=[THREE.MathUtils.lerp(1.04,-.02,stand),THREE.MathUtils.lerp(.79,1.6,rise),THREE.MathUtils.lerp(4.85,3.7,stand)];
  setCamera(p,[THREE.MathUtils.lerp(.4,-1.04,rise),THREE.MathUtils.lerp(2.3,.818,rise),THREE.MathUtils.lerp(4.35,4.13,rise)]);
}
function processEvents(events){for(const event of events){
  if(event==='awake'){$('blackout').style.opacity='0';$('chapter-card').hidden=true;setCamera([-.02,1.6,3.7],[-1.04,.818,4.13]);hintUntil=gameTime+7;checkpoint('awake');}
  if(event==='phone-vibrate')audio.play('phone',phonePosition.toArray());
  if(event==='repeat-one')audio.startCityLoop([0,1.4,7]);
  if(event==='glass'){audio.play('glass',[.6,1.5,5.85]);audio.play('flutter',[.4,1.8,6.5]);}
  if(event==='window-ready')checkpoint('window');
  if(event==='silence')audio.setAmbientMode('silent');
  if(event==='observer'){const token=runToken;audio.speakObserver(text=>{if(token===runToken)caption(text,4,!audio.status?.recordedObserver);}).then(result=>{if(token===runToken)diagnostic.observerVoice=result.recorded?'recorded':'recording required — caption timing only';});}
  if(event==='observed'){audio.setAmbientMode('facility');audio.play('relay',doorPosition.toArray());checkpoint('revealed');}
  if(event==='complete')showEnd();
}}
function frame(time){
  if(stopped)return;requestAnimationFrame(frame);const raw=last?(time-last)/1000:0;last=time;if(document.hidden)return;
  const dt=Math.min(.1,raw),active=running&&!currentScreen;
  profiler?.beforeFrame(raw*1000);
  if(profiler?.active)facility.update(dt,camera);
  if(active&&!benchmarkFrozen){gameTime+=dt;processEvents(story.advance(dt));if(story.phase==='waking')waking();else updateMovement(dt);
    if(curtain.update(dt))applyLighting();if(world.door.update(dt))renderer.shadowMap.needsUpdate=true;
    facility.update(dt,camera);audio.update(dt);camera.getWorldDirection(forward);audio.setListener(camera.position.toArray(),forward.toArray());
    phone.position.y=phonePosition.y+(story.phase==='explore'&&!story.phoneSeen?Math.sin(gameTime*50)*.0004:0);
    if(gameTime>captionUntil)$('caption').textContent='';
    if(story.phase==='corridor')$('blackout').style.opacity=String(THREE.MathUtils.clamp((story.stageTime-5.8)/1.2,0,1));
  }
  updatePrompt();if(!active&&!dirty&&!profiler?.active)return;renderer.info.reset();
  try{pipeline.render(dt);profiler?.afterFrame();dirty=false;}catch(error){fatal(error);return;}
  lastFrameMs=raw*1000;if(active){frames.push(lastFrameMs);if(frames.length>300)frames.shift();}
  if(dev&&time-lastPerf>500){lastPerf=time;$('dev-readout').textContent=JSON.stringify({phase:story.phase,time:Math.round(story.elapsed),position:camera.position.toArray().map(n=>+n.toFixed(2)),frameMs:frames.length?+(frames.reduce((a,b)=>a+b)/frames.length).toFixed(1):null,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,facility:facility.diagnostics,observer:diagnostic.observerVoice,profiling:profiler?.summary()},null,2);}
}
function fatal(error){stopped=true;audio.setPaused(true);audio.cancelSpeech();diagnostic.errors.push(String(error?.stack||error));diagnostic.stage='failed';$('loading').hidden=true;$('fatal').hidden=false;$('fatal-message').textContent=error.message||String(error);$('fatal-retry').onclick=()=>location.reload();releasePointer();console.error(error);}
function reviewFacility(){
  ++runToken;reviewSession=true;audio.reset();running=true;story.restore('window');resetCurtain();facility.reset();facility.group.visible=true;setCamera([0,1.6,5.12],[0,3.5,16]);$('blackout').style.opacity='0';$('chapter-card').hidden=true;$('dev-drag').checked=true;setScreen(null);story.openCurtain();curtain.toggle();facility.startReveal();audio.setAmbientMode('silent');
}
function controls(){
  $('new-game').onclick=()=>readSave(storage)?setScreen('confirm-screen'):startGame();$('confirm-new').onclick=()=>startGame();$('cancel-new').onclick=()=>setScreen('title-screen');
  $('continue-game').onclick=()=>startGame(true);$('resume-game').onclick=()=>capturePointer();$('retry-pointer').onclick=()=>capturePointer();
  for(const id of ['title-return','end-title-return'])$(id).onclick=toTitle;$('replay-game').onclick=()=>startGame();$('fatal-retry').onclick=()=>location.reload();
  for(const id of ['settings-open','pause-settings'])$(id).onclick=()=>{returnScreen=currentScreen;setScreen('settings-screen');};$('settings-close').onclick=()=>setScreen(returnScreen);
  $('credits-open').onclick=()=>setScreen('credits-screen');$('credits-close').onclick=()=>setScreen('title-screen');
  $('phone-close').onclick=closePhone;$('phone-call').onclick=()=>{$('call-failed').hidden=false;};
  for(const id of ['volume','sensitivity','brightness','quality','subtitles']){const e=$(id);if(id==='subtitles')e.checked=prefs[id];else e.value=prefs[id];e.oninput=()=>{prefs[id]=id==='subtitles'?e.checked:id==='quality'?e.value:Number(e.value);savePrefs();};}
  document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===$('canvas'))return;if(ignoreLockLoss){ignoreLockLoss=false;return;}if(running&&!currentScreen)pause();});
  document.addEventListener('mousemove',e=>{if(benchmarkFrozen||!running||currentScreen||story.phase==='waking'||(document.pointerLockElement!==$('canvas')&&!(dev&&drag&&$('dev-drag').checked)))return;yaw-=e.movementX*.0017*prefs.sensitivity;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0017*prefs.sensitivity,-1.35,1.35);camera.rotation.set(pitch,yaw,0,'YXZ');});
  $('canvas').onpointerdown=()=>{if(dev&&$('dev-drag').checked)drag=true;};window.addEventListener('pointerup',()=>drag=false);
  document.addEventListener('keydown',e=>{
    if(e.code==='Escape'){e.preventDefault();if(currentScreen==='phone-screen'){setScreen('pause-screen');return;}if(['settings-screen','credits-screen','confirm-screen'].includes(currentScreen)){setScreen(currentScreen==='settings-screen'?returnScreen:'title-screen');return;}if(!currentScreen)pause();return;}
    if(e.code==='Tab'&&currentScreen){const focusable=[...$(currentScreen).querySelectorAll('button:not(:disabled),input,select,[tabindex="0"]')];if(focusable.length){const i=focusable.indexOf(document.activeElement);e.preventDefault();focusable[(i+(e.shiftKey?-1:1)+focusable.length)%focusable.length].focus();}return;}
    if(e.code==='KeyE'&&!e.repeat){if(currentScreen==='phone-screen'||!currentScreen){e.preventDefault();interact();}return;}
    if(currentScreen)return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys.add(e.code);
    if(dev&&e.code==='F3'){e.preventDefault();$('dev-panel').hidden=!$('dev-panel').hidden;}
  });
  document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();if(running&&!currentScreen)pause();});document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden&&running)pause();});window.addEventListener('resize',resize);
  if(dev){$('dev-panel').hidden=false;$('dev-banner').hidden=false;$('dev-window').onclick=()=>{setCamera([0,1.6,5.12],[0,3.5,16]);};$('dev-start-reveal').onclick=reviewFacility;$('dev-corridor').onclick=()=>{reviewSession=true;story.finishReview();world.door.setOpen(true);world.setCorridorLit(true);setCamera([.12,1.47,.7],[0,1.5,-8]);running=true;$('blackout').style.opacity='0';setScreen(null);};}
}
async function boot(){try{
  renderer=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:false,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.info.autoReset=false;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x06090b);camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.055,100);RectAreaLightUniformsLib.init();
  const materials=await makeMaterials();world=buildArchitecture(scene,materials);colliders.push(...world.colliders);world.group.traverse(o=>{for(const m of (Array.isArray(o.material)?o.material:[o.material]).filter(Boolean))if(m.name==='ceiling_diffuser')m.emissiveIntensity=0;});
  const pmrem=new THREE.PMREMGenerator(renderer),envScene=new RoomEnvironment(),env=pmrem.fromScene(envScene,.04);scene.environment=env.texture;envScene.dispose();pmrem.dispose();
  await loadModels();curtain=createCurtainController(models.get('curtain').group,scene);buildPhone();
  $('load-detail').textContent='관찰시설을 준비하고 있습니다.';
  facility=await createFacility(scene,{materials,pigeonUrl:new URL('../assets/pigeon.glb',import.meta.url).href,renderer});diagnostic.facility=facility.diagnostics;
  if(!facility.ready)throw Error('비둘기 모델을 읽지 못했습니다. 핵심 장면을 대신할 임시 모델은 사용하지 않습니다.');
  pipeline=createRoomPipeline(renderer,scene,camera,null);pipeline.refreshExclusions();facility.group.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('adult_pigeons_rank_'))pipeline.ao.excluded.push(o);});resize();controls();applyLighting();
  let restoreIsolatedLights=null,lightIsolation=null;
  profiler=createSceneProfiler({renderer,scene,camera,pipeline,onFreeze:value=>{benchmarkFrozen=value;keys.clear();for(const id of ['perf-capture','perf-compare','perf-lights'])$(id).disabled=value;},onFinish:report=>{
    const isolated=report.label==='v31-lights-isolated';
    if(isolated)report.lightIsolation=lightIsolation;
    restoreIsolatedLights?.();restoreIsolatedLights=null;lightIsolation=null;
    const result=$(isolated?'perf-lights-result':'perf-result');result.textContent=JSON.stringify(report,null,2);result.hidden=false;
  }});
  const prepare=()=>{reviewSession=true;running=true;story.finishReview();openCurtainInstant();facility.group.visible=true;facility.revealInstant();world.door.reset();world.setCorridorLit(false);setCamera([0,1.6,5.12],[0,3.5,16]);$('blackout').style.opacity='0';$('dev-drag').checked=true;setScreen(null);applyLighting();};
  $('perf-compare').onclick=()=>{prepare();profiler.startComparison({label:'v31-before-facility-1080p',warmup:3,seconds:8});};
  $('perf-capture').onclick=()=>{prepare();profiler.startCapture({label:'v31-before-facility-1080p',warmup:3,seconds:12});};
  $('perf-lights').onclick=()=>{
    if(profiler.active)return;
    prepare();prefs.quality='high';$('quality').value='high';resize();camera.fov=62;camera.updateProjectionMatrix();
    const saved=[],kept=[],removed=[];
    scene.traverse(light=>{if(!light.isLight)return;
      saved.push({light,visible:light.visible,castShadow:light.castShadow});
      const keep=light.name==='facility_ceiling_bank_0'||light.name==='facility_window_spill'||light.name==='desk_practical';
      (keep?kept:removed).push({name:light.name,type:light.type,originalVisible:light.visible,originalShadow:light.castShadow});
      light.visible=keep;light.castShadow=keep&&light.name==='desk_practical';
    });
    renderer.shadowMap.needsUpdate=true;
    lightIsolation={kept,removed,changed:'Visible light pool reduced to one RectAreaLight and two SpotLights; only the desk light retains cached shadows. Geometry, materials, AO, postprocessing and camera remain baseline.',warmupSeconds:3,measurementSeconds:12};
    restoreIsolatedLights=()=>{for(const state of saved){state.light.visible=state.visible;state.light.castShadow=state.castShadow;}renderer.shadowMap.needsUpdate=true;dirty=true;};
    if(!profiler.startCapture({label:'v31-lights-isolated',warmup:3,seconds:12})){restoreIsolatedLights();restoreIsolatedLights=null;lightIsolation=null;}
  };
  $('perf-download').onclick=()=>profiler.download();
  $('load-detail').textContent='시작을 준비하고 있습니다.';await renderer.compileAsync(scene,camera);pipeline.render(1/60);
  ready=true;diagnostic.stage='ready';$('loading').hidden=true;toTitle();
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fatal(Error('그래픽 연결이 중단되었습니다. 새로고침 후 이어하기를 선택해 주세요.'));});
  if(dev){window.__CHAPTER01__={diagnostic,story,scene,camera,renderer,world,facility,models,canStand,setCamera,startGame,reviewFacility,interact,updatePrompt,get target(){return interactable;},get screen(){return currentScreen;},get frames(){return frames;},audio,checkpoint,teleport:(p,t)=>setCamera(p,t)};}
  if(review&&dev)reviewFacility();last=performance.now();requestAnimationFrame(frame);
}catch(error){fatal(error);}}
window.addEventListener('error',e=>diagnostic.errors.push(e.message));window.addEventListener('unhandledrejection',e=>diagnostic.errors.push(String(e.reason)));
boot();
