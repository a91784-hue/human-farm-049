import * as THREE from 'room-module-2';
import {buildArchitecture} from 'room-module-4';
import {createCurtainController} from 'room-module-5';
import {createPerformanceMonitor,collectSceneInventory} from 'room-module-6';
import {createRoomPipeline} from 'room-module-7';
import {mergeStaticModel,freezeStaticTransforms} from 'room-module-21';
import {GLTFLoader} from 'room-module-23';
import {RoomEnvironment} from 'room-module-24';
import {RectAreaLightUniformsLib} from 'room-module-25';

import {createRoomFinishes,minimumRoughness,styleRoomModel} from './art-direction.js';
import {addLivedInDetails} from './lived-in-details.js';

const $=id=>document.getElementById(id),status=window.__ROOM_STATE__;
const resource=name=>window.__ROOM_RESOURCES__?.[name.split('/').pop()]||new URL('./assets/'+(name.endsWith('.glb')?'models/':'pbr/')+name,document.baseURI).href;
const keys=new Set(),models=new Map(),colliders=[];
let scene,camera,renderer,pipeline,world,neutralLight,monitor,roomFinishes,curtainController=null;
let eyeY=1.6,walkAmount=0;
let walking=false,dragging=false,hadPointerLock=false,stopped=false,dirty=true,cleanUI=false,perfVisible=false,dragFallback=false;
let yaw=Math.PI,pitch=-.07,lastTime=0,lastRendered=0,lastStats=0,hintUntil=0,exposure=1,benchmark=null;
let sceneInventory=null,settings={resolution:'1080',ao:'half',shadows:'cached',post:true,fxaa:true,ibl:true,cinematic:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches};
const updateLoad=text=>{$('load-detail').textContent=text;};
function invalidate(shadow=false){dirty=true;if(shadow&&renderer?.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;}
function fail(error){stopped=true;status.stage='failed';status.errors.push(String(error?.message||error));$('loading').hidden=true;$('fatal').hidden=false;$('fatal-message').textContent=String(error?.message||error);}
function addError(stage,error){status.errors.push({stage,message:String(error?.message||error)});console.error(stage,error);}
function credit(item){if(!item.credit)return;const d=document.createElement('div');d.className='credit-item';const t=document.createElement('span');t.textContent=item.title+' · '+item.credit.author+' · '+item.credit.license;d.append(t,document.createElement('br'));const links=[['원본',item.credit.url],...(item.credit.sources||[]).map(s=>[s.label,s.url]),['라이선스',item.credit.licenseUrl]];for(const[label,url]of links){if(!url||!/^https:\/\//.test(url))continue;const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=label+' ';d.append(a);}if(item.credit.changes){const p=document.createElement('span');p.textContent=' / '+item.credit.changes;d.append(p);}$('credits-content').append(d);}

async function makeMaterials(){
  const loader=new THREE.TextureLoader(),maps={};let loaded=0;
  await Promise.all(['wood_floor','beige_wall_001'].flatMap(base=>['diffuse','nor_gl','rough','ao'].map(async slot=>{
    const texture=await loader.loadAsync(resource(base+'_'+slot+'_1k.jpg'));
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());texture.channel=0;
    texture.colorSpace=slot==='diffuse'?THREE.SRGBColorSpace:THREE.NoColorSpace;
    texture.repeat.setScalar(1/(base==='wood_floor'?1.7:3));maps[base+'_'+slot]=texture;
    $('load-progress').max=8;$('load-progress').value=++loaded;updateLoad('실제 표면 재질 '+loaded+' / 8');
  })));
  const material=(base,options)=>new THREE.MeshStandardMaterial({map:maps[base+'_diffuse'],normalMap:maps[base+'_nor_gl'],normalScale:new THREE.Vector2(.3,.3),roughnessMap:maps[base+'_rough'],aoMap:maps[base+'_ao'],aoMapIntensity:.4,metalness:0,...options});
  roomFinishes=createRoomFinishes(maps,Math.min(4,renderer.capabilities.getMaxAnisotropy()));
  return{floorMaterial:minimumRoughness(material('wood_floor',{roughness:1,color:0xb6afa1,envMapIntensity:.18,normalScale:new THREE.Vector2(.22,.22)}),.82),wallMaterial:material('beige_wall_001',{roughness:1,color:0xe0dbd1,envMapIntensity:.28,normalScale:new THREE.Vector2(.24,.24)}),metalMaterial:new THREE.MeshStandardMaterial({color:0x777b75,metalness:.82,roughness:.38}),tileMaterial:new THREE.MeshStandardMaterial({color:0x777970,roughness:.54})};
}
const required=[['architecture','원룸 구조·창호·현관'],['pbr','목재·벽 PBR'],['bed','싱글 침대·침구'],['curtain','주름 커튼'],['kitchen','주방'],['fridge','냉장고'],['wardrobe','옷장'],['desk','책상·모니터'],['chair','의자'],['lamp','책상 조명'],['props','생활 소품'],['discarded-clothes','벗어놓은 옷'],['slippers','실내 슬리퍼']];
function assetList(){const ready=new Set(['architecture','pbr',...models.keys()]);$('asset-list').replaceChildren();for(const[id,label]of required){const r=document.createElement('div');r.className='asset-row'+(ready.has(id)?' ready':'');const a=document.createElement('span'),b=document.createElement('span');a.textContent=label;b.textContent=ready.has(id)?'배치됨':'추가 확보 필요';r.append(a,b);$('asset-list').append(r);}status.assets=required.map(([id,label])=>({id,label,loaded:ready.has(id)}));}
async function loadModels(){
  let manifest=window.__ROOM_MODELS__;
  if(!manifest){const response=await fetch(new URL('./assets/models/manifest.json',document.baseURI));if(!response.ok)throw Error('모델 목록을 읽지 못했습니다.');manifest=await response.json();}
  const loader=new GLTFLoader(),cache=new Map();
  for(const item of manifest){updateLoad(item.title+' 불러오는 중');try{
    let gltf=cache.get(item.file);if(!gltf){gltf=await loader.loadAsync(resource(item.file));cache.set(item.file,gltf);}
    const source=gltf.scene.clone(true),group=new THREE.Group();group.name=item.id;group.add(source);
    if(item.normalize){source.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(source),size=b.getSize(new THREE.Vector3()),factor=item.normalize.height/size.y;source.scale.setScalar(factor);source.position.set(-(b.min.x+b.max.x)*.5*factor,-b.min.y*factor,-(b.min.z+b.max.z)*.5*factor);}
    group.position.fromArray(item.position||[0,0,0]);group.rotation.set(...(item.rotation||[0,0,0]));group.scale.setScalar(item.scale||1);
    source.traverse(o=>{if(o.isLight)o.intensity=0;if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;for(const m of (Array.isArray(o.material)?o.material:[o.material])){for(const t of Object.values(m))if(t?.isTexture)t.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()||1);}});
    styleRoomModel(item.id,source,roomFinishes);
    const batches=item.id==='curtain'?null:mergeStaticModel(source);
    scene.add(group);models.set(item.id,{group,gltf:{...gltf,scene:source},item});credit(item);
    for(const b of (item.colliders||[item.collider]).filter(Boolean))colliders.push(b);
    if(item.light){const l=item.light;const light=new THREE.SpotLight(l.color||'#ffd8a1',l.intensity||12,l.distance||4.5,l.angle||.95,1,2);light.name='desk_practical';light.position.fromArray(l.position);light.target.position.fromArray(l.target);light.castShadow=!!l.shadow;
      if(light.castShadow){light.shadow.mapSize.set(1024,1024);light.shadow.camera.near=.06;light.shadow.camera.far=l.distance||4.5;light.shadow.normalBias=.003;light.shadow.bias=-.00008;}
      scene.add(light,light.target);world.lights.push(light);}
    status.modelLoads??=[];status.modelLoads.push({id:item.id,file:item.file,state:'loaded',animations:gltf.animations.length,batches});
  }catch(error){addError('model:'+item.id,error);}}
  assetList();
}

function setCamera(position,target){camera.position.fromArray(position);eyeY=position[1];walkAmount=0;const d=new THREE.Vector3(...target).sub(camera.position).normalize();pitch=Math.asin(d.y);yaw=Math.atan2(-d.x,-d.z);camera.rotation.set(pitch,yaw,0,'YXZ');invalidate();}
const views={entry:{p:[0,1.60,1.65],t:[0,1.24,4.70]},bed:{p:[-.12,1.60,3.10],t:[1.0,.62,4.35]},window:{p:[0,1.60,5.12],t:[0,1.50,7.40]}};
function setHidden(id,value){const e=$(id);if(e&&e.hidden!==value)e.hidden=value;}
function refreshHUD(){setHidden('perf-panel',!perfVisible||(walking&&cleanUI));setHidden('walk-hint',!walking||cleanUI||performance.now()>hintUntil);setHidden('drag-note',!walking||cleanUI||!dragFallback);}
function menu(show){walking=!show;keys.clear();$('menu').hidden=!show;if(show){document.exitPointerLock?.();dragging=false;}else{hintUntil=performance.now()+5000;}refreshHUD();invalidate();}
async function requestLookLock(){
  try{
    if(typeof $('canvas').requestPointerLock!=='function')throw Error('Pointer lock unsupported');
    await $('canvas').requestPointerLock();dragFallback=false;
  }catch{
    dragFallback=true;
    if(!status.warnings.includes('Pointer lock unavailable; drag camera fallback active'))status.warnings.push('Pointer lock unavailable; drag camera fallback active');
  }refreshHUD();
}
function enter(){menu(false);requestLookLock();}
function look(dx,dy){yaw-=dx*.0017;pitch=THREE.MathUtils.clamp(pitch-dy*.0017,-1.25,1.25);camera.rotation.set(pitch,yaw,0,'YXZ');invalidate();}
function canStand(x,z){if(!Number.isFinite(x)||!Number.isFinite(z)||!world.floorZones.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ))return false;const radius=.23;for(const b of colliders){const cx=Math.max(b.minX,Math.min(x,b.maxX)),cz=Math.max(b.minZ,Math.min(z,b.maxZ));if((x-cx)**2+(z-cz)**2<radius**2)return false;}return true;}
function movement(dt){
  if(!walking||benchmark)return;
  const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),right=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),n=Math.hypot(forward,right);
  if(n){const speed=(keys.has('ShiftLeft')?2.2:1.45)*dt/n,dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*right)*speed,dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*right)*speed;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.045));for(let i=0;i<steps;i++){const x=camera.position.x+dx/steps,z=camera.position.z+dz/steps;if(canStand(x,camera.position.z))camera.position.x=x;if(canStand(camera.position.x,z))camera.position.z=z;}invalidate();}
  const floor=world.floorHeightAt(camera.position.x,camera.position.z),y=1.6+floor;
  eyeY=THREE.MathUtils.lerp(eyeY,y,Math.min(1,dt*12));camera.position.y=eyeY;
}
function cameraFeel(dt,time){
  if(benchmark)return;
  const enabled=walking&&settings.motion;
  const moving=enabled&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].some(key=>keys.has(key));
  walkAmount=THREE.MathUtils.damp(walkAmount,moving?1:0,7,dt);
  const t=time/1000;
  camera.position.y=eyeY+(enabled?Math.sin(t*1.3)*.0009+Math.sin(t*8.1)*.003*walkAmount:0);
  camera.rotation.set(pitch+(enabled?Math.sin(t*1.1)*.00045:0),yaw,enabled?Math.sin(t*4.05)*.00065*walkAmount:0,'YXZ');
}
function applyLighting(){
  const neutral=$('lighting').value==='neutral';
  for(const light of world.lights){light.userData.baseIntensity??=light.intensity;let multiplier=1;
    if(light.name===world.lighting.fixtures.observation)multiplier=.055+.945*(curtainController?.amount||0);
    light.intensity=light.userData.baseIntensity*(neutral?.05:multiplier);
  }
  neutralLight.intensity=neutral?1.2:0;scene.environmentIntensity=settings.ibl?(neutral?.30:.085):0;
  renderer.toneMappingExposure=exposure;status.lighting=neutral?'neutral inspection':'ceiling off / warm desk key / low-energy bounce';status.bakedGI=false;invalidate(true);
}
function resize(){if(!renderer||!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(pipeline)status.rendering=pipeline.resize(innerWidth,innerHeight,devicePixelRatio,settings.resolution,settings.ao);
  else{const limit=settings.resolution==='1440'?2560*1440:settings.resolution==='native'?Infinity:1920*1080;const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(limit/Math.max(1,innerWidth*innerHeight)));renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false);status.rendering={width:Math.floor(innerWidth*ratio),height:Math.floor(innerHeight*ratio),ratio,postEnabled:false};}invalidate();}
function applySettings(){
  if(pipeline){pipeline.postEnabled=settings.post;pipeline.fxaa.enabled=settings.fxaa;pipeline.cinematic.enabled=settings.cinematic;}
  renderer.shadowMap.enabled=settings.shadows!=='off';renderer.shadowMap.autoUpdate=settings.shadows==='live';renderer.shadowMap.needsUpdate=true;
  resize();applyLighting();monitor?.reset();status.settings={...settings};
}
function quality(){const q=$('quality').value;if(q==='ultra')settings={...settings,resolution:'native',ao:'full'};else if(q==='medium')settings={...settings,resolution:'1080',ao:'off'};else settings={...settings,resolution:'1080',ao:'half'};syncSettingsUI();applySettings();}
function syncSettingsUI(){for(const [id,key]of [['resolution','resolution'],['ao-mode','ao'],['shadow-mode','shadows']])$(id).value=settings[key];$('fxaa').checked=settings.fxaa;$('ibl').checked=settings.ibl;$('screen-effects').checked=settings.cinematic;$('camera-motion').checked=settings.motion;}
function togglePerf(){perfVisible=!perfVisible;if(perfVisible)cleanUI=false;if(monitor&&!benchmark){monitor.enabled=perfVisible;monitor.reset();}refreshHUD();invalidate();}
function saveReport(){const data={...status,generatedAt:new Date().toISOString(),camera:{position:camera.position.toArray(),fov:camera.fov},viewport:{css:[innerWidth,innerHeight],devicePixelRatio},sceneInventory,performance:monitor?.snapshot(),settings:{...settings},rendering:pipeline?.describe()??status.rendering,note:'Runtime timings are local samples, not a universal hardware benchmark. GPU ms remains null when unsupported.'};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='human-farm-v3-performance.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}

const scenarios=[['최적화 기본',{}],['AO 전체 해상도',{ao:'full'}],['그림자 매 프레임',{shadows:'live'}],['AO 끔',{ao:'off'}],['후처리 끔',{post:false}],['환경 반사 끔',{ibl:false}]];
function startBenchmark(){if(benchmark)return;if(!pipeline){$('bench-result').textContent='후처리 대체 모드에서는 비교 측정을 사용할 수 없습니다. F3 실측은 가능합니다.';return;}benchmark={index:-1,stageStart:0,measuring:false,saved:{settings:{...settings},position:camera.position.toArray(),yaw,pitch,lighting:$('lighting').value},results:[]};perfVisible=true;cleanUI=false;monitor.enabled=true;$('lighting').value='cinematic';menu(false);nextBenchmark(performance.now());}
function nextBenchmark(now){
  const b=benchmark;if(!b)return;
  if(b.index>=0)b.results.push({name:scenarios[b.index][0],settings:{...settings},rendering:pipeline?.describe(),...monitor.snapshot()});
  b.index++;if(b.index>=scenarios.length){stopBenchmark(false);return;}
  settings={resolution:'1080',ao:'half',shadows:'cached',post:true,fxaa:true,ibl:true,cinematic:true,motion:false,...scenarios[b.index][1]};applySettings();setCamera(views.entry.p,views.entry.t);b.baseYaw=yaw;b.stageStart=now;b.measuring=false;monitor.enabled=false;
}
function stopBenchmark(cancelled=true){if(!benchmark)return;const b=benchmark;status.benchmark={cancelled,stages:b.results,method:'Same fixed entrance camera with repeated yaw sweep. Each stage: 2s warmup + 6s sample. Native CSS aspect, 1080 pixel budget. No 60FPS claim without actual samples.'};settings=b.saved.settings;$('lighting').value=b.saved.lighting;camera.position.fromArray(b.saved.position);eyeY=b.saved.position[1];walkAmount=0;yaw=b.saved.yaw;pitch=b.saved.pitch;camera.rotation.set(pitch,yaw,0,'YXZ');benchmark=null;syncSettingsUI();applySettings();monitor.enabled=perfVisible;menu(true);$('bench-result').textContent=cancelled?'측정을 중단했습니다.':'측정 완료 · 실행 기록 저장으로 결과를 받으세요.';}
function updateBenchmark(now){const b=benchmark;if(!b)return;const elapsed=now-b.stageStart;if(elapsed>=8000){nextBenchmark(now);return;}yaw=b.baseYaw+Math.sin(elapsed/1000*Math.PI/3)*.42;pitch=-.08;camera.rotation.set(pitch,yaw,0,'YXZ');if(elapsed>=2000&&!b.measuring){monitor.reset();monitor.enabled=true;b.measuring=true;}status.benchmarkStage={name:scenarios[b.index][0],index:b.index+1,total:scenarios.length,seconds:Math.round(elapsed/100)/10,warmup:!b.measuring};}

function installControls(){
  $('enter').onclick=enter;$('perf-toggle').onclick=togglePerf;$('save-report').onclick=saveReport;$('benchmark').onclick=startBenchmark;
  document.addEventListener('pointerlockchange',()=>{const locked=document.pointerLockElement===$('canvas');if(!locked&&hadPointerLock&&walking&&!benchmark)menu(true);hadPointerLock=locked;if(locked)dragFallback=false;refreshHUD();});
  document.addEventListener('pointerlockerror',()=>{dragFallback=true;refreshHUD();});
  $('canvas').onpointerdown=e=>{if(walking&&!benchmark&&document.pointerLockElement!==$('canvas')){if(dragFallback){dragging=true;$('canvas').setPointerCapture?.(e.pointerId);}else requestLookLock();}};$('canvas').onpointerup=()=>dragging=false;$('canvas').onpointercancel=()=>dragging=false;$('canvas').onlostpointercapture=()=>dragging=false;
  document.addEventListener('mousemove',e=>{if(walking&&!benchmark&&(document.pointerLockElement===$('canvas')||dragging))look(e.movementX,e.movementY);});
  document.addEventListener('keydown',e=>{if(e.code==='F3'){e.preventDefault();if(!e.repeat)togglePerf();return;}if(e.code==='Escape'){if(benchmark)stopBenchmark(true);else menu(true);return;}if(!walking||benchmark)return;if(e.code==='KeyH'){if(!e.repeat){cleanUI=!cleanUI;refreshHUD();}return;}if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='KeyE'&&!e.repeat){curtainController?.toggle();invalidate();}});
  document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();if(benchmark)stopBenchmark(true);else if(walking)menu(true);});
  document.addEventListener('visibilitychange',()=>{lastRendered=0;if(document.hidden){keys.clear();if(benchmark)stopBenchmark(true);}invalidate();});
  $('lighting').onchange=applyLighting;$('exposure').oninput=e=>{exposure=Number(e.target.value);$('exposure-value').textContent=exposure.toFixed(2);applyLighting();};$('quality').onchange=quality;
  for(const[id,key]of [['resolution','resolution'],['ao-mode','ao'],['shadow-mode','shadows']])$(id).onchange=e=>{settings[key]=e.target.value;applySettings();};
  for(const[id,key]of [['fxaa','fxaa'],['ibl','ibl'],['screen-effects','cinematic'],['camera-motion','motion']])$(id).onchange=e=>{settings[key]=e.target.checked;applySettings();};
  $('fov').oninput=e=>{camera.fov=Number(e.target.value);camera.updateProjectionMatrix();$('fov-value').textContent=camera.fov+'°';invalidate();};
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{const v=views[b.dataset.view];setCamera(v.p,v.t);});window.addEventListener('resize',resize);
}
function updateStats(){if(!monitor)return;const s=monitor.snapshot();status.livePerformance=s;const n=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—',stage=benchmark?`${status.benchmarkStage?.name||''} ${status.benchmarkStage?.seconds||0}s / 8s`:'';
  $('perf-readout').textContent=`${stage?stage+'\n':''}FPS ${n(s.fps)}  ·  프레임 p95 ${n(s.frameMs?.p95)} ms\nCPU 제출 ${n(s.cpuSubmissionMs?.mean,2)} ms  ·  GPU ${s.gpuSupported?n(s.gpuMs?.mean,2)+' ms':'측정 미지원'}\nDraw calls ${s.drawCalls}  ·  제출 삼각형 ${s.submittedTriangles.toLocaleString()}\n화면 ${status.rendering?.width}×${status.rendering?.height}  ·  DPR ${n(status.rendering?.ratio,2)}\nAO ${status.rendering?.aoWidth}×${status.rendering?.aoHeight}  ·  그림자 ${settings.shadows}\n텍스처 추정 ${sceneInventory?.textureNominalMiB??0} MiB  ·  렌더타깃 추정 ${status.rendering?.nominalTargetMiB??0} MiB\nGPU 계측은 지원 브라우저에서만 제공 · F3 닫기 / H 전체 숨김`;
}
function frame(time){
  if(stopped)return;requestAnimationFrame(frame);const rawDt=Math.max(0,(time-lastTime)/1000),dt=Math.min(.05,rawDt);lastTime=time;if(document.hidden){lastRendered=0;return;}
  refreshHUD();if(!dirty&&!walking&&!benchmark&&!perfVisible&&!curtainController?.moving){lastRendered=0;return;}
  const interval=lastRendered?time-lastRendered:0;lastRendered=time;monitor?.begin(interval);
  movement(dt);cameraFeel(dt,time);const changed=curtainController?.update(dt);if(changed){applyLighting();invalidate(true);}updateBenchmark(time);
  renderer.info?.reset();
  try{pipeline?pipeline.render(dt):renderer.render(scene,camera);status.stage='rendering';dirty=false;}catch(error){addError('render',error);if(pipeline){pipeline.dispose();pipeline=null;if(window.__ROOM_API__)window.__ROOM_API__.pipeline=null;if(benchmark)stopBenchmark(true);$('benchmark').disabled=true;resize();status.warnings.push('Postprocessing failed; direct rendering fallback.');dirty=true;}else fail(error);}
  finally{monitor?.end();}
  if(time-lastStats>500){lastStats=time;updateStats();}
}
async function boot(){try{
  renderer=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:false,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.info.autoReset=false;
  renderer.debug.onShaderError=()=>status.errors.push({stage:'shader',message:'GPU shader compilation failed'});status.threeRevision=THREE.REVISION;status.build='v3-room-atmosphere-02-source-prepared';
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('WebGL 그래픽 연결이 중단됐습니다. 페이지를 다시 열어 주세요.'));});
  scene=new THREE.Scene();scene.background=new THREE.Color(0x10150f);camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.06,40);
  RectAreaLightUniformsLib.init();const materials=await makeMaterials();world=buildArchitecture(scene,materials);colliders.push(...world.colliders);
  const pmrem=new THREE.PMREMGenerator(renderer),environmentScene=new RoomEnvironment();const env=pmrem.fromScene(environmentScene,.05);scene.environment=env.texture;environmentScene.dispose();pmrem.dispose();status.environment={generatedOnce:true,source:'RoomEnvironment',dynamicCubemap:false};
  neutralLight=new THREE.HemisphereLight(0xf1f1eb,0x686c65,0);scene.add(neutralLight);monitor=createPerformanceMonitor(renderer);pipeline=createRoomPipeline(renderer,scene,camera,monitor);
  await loadModels();
  const details=addLivedInDetails(scene);colliders.push(...details.colliders);status.details=details.summary;
  // Low-energy indirect terms approximate wall bounce; this is not baked GI.
  const bounce=new THREE.RectAreaLight('#ffdbb4',2.5,.85,.65);bounce.name='desk_wall_bounce';
  bounce.position.set(-1.71,1.07,5.04);bounce.lookAt(.2,.95,4.65);
  bounce.userData.lightingMethod='low-energy wall bounce approximation';scene.add(bounce);world.lights.push(bounce);
  const fill=new THREE.HemisphereLight('#d4cfc6','#3d403e',.12);fill.name='room_indirect_fill';
  scene.add(fill);world.lights.push(fill);
  status.lightingNotes={ceilingDefault:'off',shadowedLights:1,shadowResolution:1024,bounce:'unbaked low-energy approximation',lightmapBake:false};
  if(models.has('curtain')){curtainController=createCurtainController(models.get('curtain').group,scene,roomFinishes);$('curtain').hidden=false;$('curtain').onclick=()=>{curtainController.toggle();invalidate();};}
  setCamera(views.entry.p,views.entry.t);syncSettingsUI();applySettings();installControls();pipeline.refreshExclusions();freezeStaticTransforms(scene,new Set([curtainController?.left,curtainController?.right]));
  sceneInventory=collectSceneInventory(scene);status.architecture=world.stats;status.visualVerified=false;status.userVerifiedPreviousBuild=true;status.validationPending=['actual play screenshots','material exposure review','pointer lock playthrough','48-second benchmark'];
  updateLoad('조명·재질 셰이더 준비 중');await renderer.compileAsync(scene,camera);renderer.shadowMap.needsUpdate=true;
  // Compile AO/output/FXAA before accepting walking input. These frames are not a benchmark.
  try{for(let i=0;i<2;i++){pipeline.render(1/60);await new Promise(resolve=>requestAnimationFrame(resolve));}}
  catch(error){addError('postprocessing warmup',error);pipeline.dispose();pipeline=null;$('benchmark').disabled=true;status.warnings.push('Postprocessing warmup failed; direct rendering fallback.');resize();renderer.render(scene,camera);}
  window.__ROOM_API__={scene,camera,renderer,world,models,colliders,setCamera,canStand,monitor,pipeline,assetList,startBenchmark,stopBenchmark,getSettings:()=>({...settings}),setSettings:value=>{settings={...settings,...value};syncSettingsUI();applySettings();}};
  $('loading').hidden=true;menu(true);status.stage='ready';lastTime=performance.now();requestAnimationFrame(frame);
}catch(error){fail(error);}}
boot();
