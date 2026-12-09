import * as THREE from 'room-module-2';
import {GLTFLoader} from 'room-module-23';
import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js';

/** Complete Rocketbox authored bodies, skinning, garments and recorded motion. */
export const CAPTIVE_HZ=12;
export const CAPTIVE_WINDOWS=Object.freeze([{id:'050',position:[-7.65,0,-34],rotation:Math.PI/2},{id:'051',position:[-7.5,0,-37.6],rotation:Math.PI/2}]);
const MOTIONS=['idle','walk','sit','sit-down'];
export const CAPTIVE_ASSET_URLS=Object.freeze(Object.fromEntries(['adult-male','adult-female',...MOTIONS].map(id=>[id,new URL('../assets/humans/'+id+'.glb',import.meta.url).href])));
let assets=null,preparing=null,contactResources=null;
function createContactShadow(){
 if(!contactResources){const size=32,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,r=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2));data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*Math.pow(Math.max(0,1-r),1.8));}const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.needsUpdate=true;contactResources={geometry:new THREE.PlaneGeometry(.74,.54),material:new THREE.MeshBasicMaterial({map:texture,color:0x15140f,opacity:.38,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})};}
 const mesh=new THREE.Mesh(contactResources.geometry,contactResources.material);mesh.name='cached_floor_contact';mesh.rotation.x=-Math.PI/2;mesh.position.y=.004;mesh.renderOrder=1;return mesh;
}
export async function prepareCaptiveAssets({loader=new GLTFLoader(),onProgress=()=>{}}={}){
 if(assets)return assets.diagnostics;if(preparing)return preparing;
 preparing=(async()=>{
  loader.setMeshoptDecoder?.(MeshoptDecoder);let done=0;
  const loaded=Object.fromEntries(await Promise.all(Object.entries(CAPTIVE_ASSET_URLS).map(async([id,url])=>{const value=await loader.loadAsync(url);onProgress({asset:id,loaded:++done,total:Object.keys(CAPTIVE_ASSET_URLS).length});return[id,value];})));
  for(const name of['adult-male','adult-female']){
   let skins=0;loaded[name].scene.traverse(object=>{if(!object.isMesh)return;object.castShadow=object.receiveShadow=false;if(object.isSkinnedMesh){skins++;object.frustumCulled=false;}
    for(const material of Array.isArray(object.material)?object.material:[object.material]){const face=/head|opacity/i.test(material.name);material.metalness=0;material.roughness=face?.68:.93;material.envMapIntensity=face?.32:.24;material.color.multiply(new THREE.Color(face?'#ddd6c3':'#beb59b'));if(material.transparent){material.alphaTest=.28;material.depthWrite=true;}}
   });if(!skins)throw new Error('Full skinned human asset missing: '+name);loaded[name].scene.updateMatrixWorld(true);loaded[name].bounds=new THREE.Box3().setFromObject(loaded[name].scene,true);
  }
  for(const name of MOTIONS)if(!loaded[name].animations?.length)throw new Error('Recorded human motion missing: '+name);
  assets={loaded,diagnostics:{source:'Microsoft Rocketbox complete rigged adults',license:'MIT Copyright 2020 Microsoft',sourceBody:'authored GLB, no generated replacement body',ready:true,models:2,recordedClips:[...MOTIONS],fallback:false}};return assets.diagnostics;
 })();try{return await preparing;}catch(error){preparing=null;throw error;}
}
function cloneRig(source){const clone=source.clone(true),originals=[],copies=[],map=new Map();source.traverse(o=>originals.push(o));clone.traverse(o=>copies.push(o));originals.forEach((o,i)=>map.set(o,copies[i]));originals.forEach(original=>{if(original.isSkinnedMesh){const copy=map.get(original);copy.skeleton=original.skeleton.clone();copy.skeleton.bones=original.skeleton.bones.map(b=>map.get(b));copy.bindMatrix.copy(original.bindMatrix);copy.bindMatrixInverse.copy(original.bindMatrixInverse);}});return clone;}
function tagGeometry(id){
 const positions=[],colors=[],indices=[],yellow=new THREE.Color('#bda124'),ink=new THREE.Color('#202317');
 function quad(x0,y0,x1,y1,z,c){const n=positions.length/3;for(const p of[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]){positions.push(...p);colors.push(c.r,c.g,c.b);}indices.push(n,n+1,n+2,n,n+2,n+3);}
 quad(-.022,-.055,.022,-.006,0,yellow);quad(-.007,-.01,.007,.009,0,yellow);quad(-.003,-.004,.003,.003,.0003,ink);
 const glyphs={'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],'2':['111','001','111','100','111'],'3':['111','001','111','001','111'],'4':['101','101','111','001','001'],'5':['111','100','111','001','111'],'6':['111','100','111','101','111'],'7':['111','001','010','010','010'],'8':['111','101','111','101','111'],'9':['111','101','111','001','111']},label=String(id).replace(/[^0-9]/g,'').slice(-3).padStart(3,'0');
 for(let i=0;i<3;i++)for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(glyphs[label[i]][r][c]==='1'){const x=-.017+i*.011+c*.0025,y=-.024-r*.003;quad(x,y,x+.0023,y+.0027,.0005,ink);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function makeClip(source,rig,name){const nodes=new Set();rig.traverse(o=>nodes.add(o.name));const tracks=source.tracks.filter(track=>{const p=track.name.lastIndexOf('.'),node=track.name.slice(0,p),property=track.name.slice(p+1);return nodes.has(node)&&(property==='quaternion'||(property==='position'&&/Pelvis$/.test(node)));}).map(t=>t.clone());if(!tracks.length)throw new Error('Rocketbox animation skeleton does not match: '+name);return new THREE.AnimationClip(name,source.duration,tracks);}
export function createSubject(three=THREE,{id='049',variant=2,position=[0,0,0],rotation=0,pose='standing'}={}){
 if(!assets)throw new Error('Call await prepareCaptiveAssets() before creating a subject. No placeholder human will be generated.');
 const female=variant===1||variant===2||variant===4,type=female?'adult-female':'adult-male',source=assets.loaded[type],group=new THREE.Group();group.name='rocketbox_subject_'+id;group.position.fromArray(position);group.rotation.y=rotation;
 const rig=cloneRig(source.scene),height=female?1.65:1.70,scale=height/source.bounds.getSize(new THREE.Vector3()).y;rig.scale.setScalar(scale);rig.position.y=-source.bounds.min.y*scale;group.add(rig);const contactShadow=createContactShadow();group.add(contactShadow);
 const mixer=new THREE.AnimationMixer(rig),clips={},actions={},bones=[],meshes=[];rig.traverse(o=>{if(o.isBone)bones.push(o);if(o.isSkinnedMesh)meshes.push(o);});for(const name of MOTIONS){clips[name]=makeClip(assets.loaded[name].animations[0],rig,name);actions[name]=mixer.clipAction(clips[name]);}actions['sit-down'].setLoop(THREE.LoopOnce,1);actions['sit-down'].clampWhenFinished=true;
 let currentPose='standing',currentAction=null,clock=0,budget=0,disposed=false;const mapPose=name=>name==='walk'?'walk':name==='sit-down'?'sit-down':['seated','feeding','sleeping'].includes(name)?'sit':'idle';
 function setPose(name){if(!['standing','idle','walk','seated','feeding','sleeping','sit-down'].includes(name))return;const next=actions[mapPose(name)];currentPose=name;if(next!==currentAction){currentAction?.stop();currentAction=next;currentAction.reset().play();clock=0;mixer.update(0);}}
 function setTime(t){if(disposed||!Number.isFinite(t))return;clock=t;currentAction.time=currentPose==='sit-down'?THREE.MathUtils.clamp(t,0,currentAction.getClip().duration):THREE.MathUtils.euclideanModulo(t,currentAction.getClip().duration);mixer.update(0);group.updateMatrixWorld(true);}
 function update(dt){if(disposed||!group.visible||!Number.isFinite(dt)||dt<=0)return;budget+=Math.min(.1,dt);clock+=Math.min(.1,dt);if(budget>=1/CAPTIVE_HZ){budget%=1/CAPTIVE_HZ;setTime(clock);}}
 const pelvis=bones.find(b=>/Pelvis$/.test(b.name));setPose('sit-down');setTime(clips['sit-down'].duration);const sitEnd=group.worldToLocal(pelvis.getWorldPosition(new THREE.Vector3()));setPose('seated');setTime(0);const sitLoop=group.worldToLocal(pelvis.getWorldPosition(new THREE.Vector3()));const sitOffset=sitLoop.sub(sitEnd);setPose(pose);setTime(0);
 const head=bones.find(b=>/Head$/.test(b.name)),left=bones.find(b=>/L_Clavicle$/.test(b.name));if(!head||!left)throw new Error('Complete avatar has no anatomical head / left clavicle rig.');
 const headPoint=head.getWorldPosition(new THREE.Vector3()),leftDirection=left.getWorldPosition(new THREE.Vector3()).sub(headPoint);leftDirection.y=0;leftDirection.normalize();const up=new THREE.Vector3(0,1,0),forward=new THREE.Vector3().crossVectors(leftDirection,up).normalize();
 const tagMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:0,side:THREE.DoubleSide}),tag=new THREE.Mesh(tagGeometry(id),tagMaterial);tag.name='anatomical_left_ear_tag_'+id;tag.position.copy(headPoint).addScaledVector(leftDirection,.083).addScaledVector(up,.068).addScaledVector(forward,.017);tag.quaternion.copy(group.getWorldQuaternion(new THREE.Quaternion()));head.attach(tag);
 const tagLocal=group.worldToLocal(tag.getWorldPosition(new THREE.Vector3()));
 const diagnostics={id:String(id),source:'Microsoft Rocketbox '+type,license:'MIT',fullBodyAsset:true,proceduralBody:false,recordedClips:[...MOTIONS],variant:type,headHeight:height,eyeHeight:tagLocal.y+.025,leftEarTagCenter:tagLocal.toArray(),leftEarTagLocal:tag.position.toArray(),tagSide:'anatomical-left',triangles:meshes.reduce((n,m)=>n+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0),drawCalls:meshes.length+2,newLights:0,contactShadow:'one cached alpha plane, no shadow map',uniform:'source white clinical clothes, worn tint',feedingAnimation:'recorded approach, stand-to-sit and seated breathing; no fabricated hand-to-mouth clip'};
 return{group,rig,mesh:meshes[0],meshes,bones,head,tag,contactShadow,pelvis,sitOffset,id:String(id),base:group.position.clone(),mixer,clips,diagnostics,setPose,setTime,update,get poseName(){return currentPose;},getFootBounds(){return new THREE.Box3().setFromObject(rig,true);},dispose(){if(disposed)return;disposed=true;mixer.stopAllAction();mixer.uncacheRoot(rig);group.removeFromParent();meshes.forEach(m=>m.skeleton.dispose());tag.geometry.dispose();tagMaterial.dispose();}};
}
export function createCaptiveResidents(parent,{windowPositions=CAPTIVE_WINDOWS}={}){
 const group=new THREE.Group();group.name='rocketbox_full_body_residents';parent?.add(group);
 const actors=windowPositions.map((entry,i)=>{const a=createSubject(THREE,{id:entry.id,variant:i?4:3,position:entry.position,rotation:entry.rotation??Math.PI/2});group.add(a.group);return a;});
 const staging=actors.map((a,i)=>{const yaw=windowPositions[i].rotation??Math.PI/2,seat=new THREE.Vector3(...windowPositions[i].position).add(new THREE.Vector3(.55,0,0)),offset=a.sitOffset.clone().applyAxisAngle(new THREE.Vector3(0,1,0),yaw),front=seat.clone().add(new THREE.Vector3(offset.x,0,offset.z)),seated=seat.clone().add(new THREE.Vector3(0,-offset.y,0)),home=front.clone().add(new THREE.Vector3(0,0,-.65));a.base.copy(home);return{yaw,seat,front,seated,home};});
 let active=false,time=0,feedAt=null,conditionAt=null,budget=0,disposed=false;
 const diagnostics={source:'Two complete Rocketbox adults with recorded motion',adultCount:actors.length,nearRigs:actors.length,farInstances:0,farMergedAdults:0,farHiddenUntilAssetReview:true,trianglesPerAdult:actors[0]?.diagnostics.triangles||0,maxUpdateHz:CAPTIVE_HZ,poseUpdates:0,hiddenUpdatesSkipped:0,newLights:0,shadowCasters:0,collisionBodies:0,phase:'waiting',visibleNear:0,externalVideoReplacementOptional:true,recordedSitTransition:true,seatAnchors:staging.map(s=>s.seat.toArray())};
 function setActive(value){active=!!value;group.visible=active;}
 function reset(){time=budget=0;feedAt=conditionAt=null;diagnostics.phase='waiting';actors.forEach((a,i)=>{a.group.position.copy(staging[i].home);a.group.rotation.y=0;a.setPose('standing');a.setTime(0);a.contactShadow.position.y=.004;});setActive(false);}
 function restore({feedingComplete=false,blackout=false}={}){reset();if(feedingComplete||blackout){feedAt=-8;conditionAt=-2;diagnostics.phase='still';actors.forEach((a,i)=>{a.group.position.copy(staging[i].seated);a.group.rotation.y=staging[i].yaw;a.setPose('seated');a.setTime(0);a.contactShadow.position.y=.004-a.group.position.y;});}return diagnostics.phase;}
 function startFeeding(){if(feedAt===null){feedAt=time;diagnostics.phase='feeding';actors.forEach(a=>a.setPose('walk'));}}
 function startConditioning(){if(conditionAt===null){conditionAt=time;diagnostics.phase='still';}}
 function update(dt,{camera=null,playerPosition=camera?.position,externalFeeds=[]}={}){
  if(disposed||!Number.isFinite(dt)||dt<=0)return;if(!active){diagnostics.hiddenUpdatesSkipped++;return;}const step=Math.min(dt,.1);time+=step;budget+=step;if(budget<1/CAPTIVE_HZ)return;budget%=1/CAPTIVE_HZ;
  const p=playerPosition?.isVector3?playerPosition:Array.isArray(playerPosition)?new THREE.Vector3(...playerPosition):null,elapsed=feedAt===null?-1:time-feedAt;let visible=0;
  actors.forEach((a,i)=>{a.group.visible=!externalFeeds.includes(i?'conditioning':'feeding')&&(!p||p.distanceTo(a.base)<13);if(!a.group.visible)return;visible++;const stage=staging[i],sitAt=1.75,sitEnd=sitAt+a.clips['sit-down'].duration;let pose='standing',clipTime=time+i*.7;
   if(elapsed>=0&&elapsed<1.4){a.group.position.copy(stage.home).lerp(stage.front,elapsed/1.4);a.group.rotation.y=0;pose='walk';clipTime=elapsed*.35;}
   else if(elapsed>=1.4&&elapsed<sitAt){a.group.position.copy(stage.front);const t=(elapsed-1.4)/.35;a.group.rotation.y=stage.yaw*t*t*(3-2*t);clipTime=0;}
   else if(elapsed>=sitAt&&elapsed<sitEnd){a.group.position.copy(stage.front);a.group.rotation.y=stage.yaw;pose='sit-down';clipTime=elapsed-sitAt;}
   else if(elapsed>=sitEnd){a.group.position.copy(stage.seated);a.group.rotation.y=stage.yaw;pose='seated';clipTime=elapsed-sitEnd;}
   if(a.poseName!==pose)a.setPose(pose);a.setTime(clipTime);a.contactShadow.position.y=.004-a.group.position.y;diagnostics.poseUpdates++;
  });diagnostics.visibleNear=visible;
 }
 reset();return{group,actors,far:null,backdrop:null,diagnostics,setActive,reset,restore,startFeeding,startConditioning,update,get phase(){return diagnostics.phase;},get active(){return active;},dispose(){if(disposed)return;disposed=true;actors.forEach(a=>a.dispose());group.removeFromParent();}};
}
export const createFarmResidents=createCaptiveResidents;
export function createSleepingCaptive(parent,{position=[1.08,.70,5.20]}={}){
 const group=new THREE.Group();group.name='sleeping_049_complete_asset';parent?.add(group);const subject=createSubject(THREE,{id:'049',variant:2,pose:'standing'});subject.contactShadow.visible=false;subject.meshes.filter(m=>/body/i.test(m.material.name)).forEach(m=>m.visible=false);group.add(subject.group);subject.setTime(.8);subject.group.rotation.set(Math.PI/2,Math.PI,.04);group.updateMatrixWorld(true);const head=subject.head.getWorldPosition(new THREE.Vector3());subject.group.position.add(new THREE.Vector3(...position).sub(head));group.visible=false;let disposed=false;
 return{group,subject,head:subject.head,blanket:null,diagnostics:{source:'Complete Rocketbox 049 under existing bedding',newLights:0,triangles:subject.diagnostics.triangles,bodyOccludedByExistingBedding:true,visibleParts:'source head, hair and left ear tag; body hidden below bedding',requiresBedOcclusionReview:true},setTime(t){if(!Number.isFinite(t)||disposed)return;subject.setTime(.8+Math.sin(t*.8)*.04);},setVisible(value){group.visible=!!value;},get visible(){return group.visible;},dispose(){if(disposed)return;disposed=true;subject.dispose();group.removeFromParent();}};
}
