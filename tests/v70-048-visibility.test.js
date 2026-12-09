import{register}from'node:module';
import test from'node:test';
import assert from'node:assert/strict';
import fs from'node:fs/promises';
import{fileURLToPath}from'node:url';
register('../tools/node-import-map.mjs',import.meta.url);
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:2048,height:2048,close(){}});globalThis.ProgressEvent=class{constructor(type,p={}){this.type=type;Object.assign(this,p);}};
const THREE=await import('room-module-2'),{GLTFLoader}=await import('room-module-23');
const{prepareCaptiveAssets,createSubject}=await import('../v70/shared/captive.js?v=20261209.70');
const{createCorridorSubjects,createCorridorSubjectState,has048Sightline}=await import('../v70/chapter02/subjects.js');
const{createChapter02}=await import('../v70/chapter02/scene.js');
class LocalLoader extends GLTFLoader{async loadAsync(url){const b=await fs.readFile(fileURLToPath(url));return this.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}}
const direction=(from,to)=>new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize().toArray();

test('048 keeps an E request pending at an occluded angle and starts only once its slit is readable',()=>{
 const state=createCorridorSubjectState(),occluded=[-.55,1.47,-3.1],good=[0,1.47,-3.1];
 assert.equal(has048Sightline(occluded),false);assert.equal(has048Sightline(good),true);
 state.interact('door048');for(let i=0;i<20;i++)assert.deepEqual(state.update(.125,{active:true,position:occluded,direction:direction(occluded,[-1.06,1.42,-4.15])}),[]);
 assert.equal(state.visual.door048.visible,false);
 const first=state.update(.125,{active:true,position:good,direction:direction(good,[-1.06,1.2,-4.15])});assert.ok(first.includes('subject-048-appeared'));assert.equal(first.some(e=>e.startsWith('subject-048-help')),false);
 const speech=[];for(let i=0;i<4;i++)speech.push(...state.update(.125,{active:true,position:good,direction:direction(good,[-1.06,1.2,-4.15])}));assert.ok(speech.includes('subject-048-help-1'));
});

test('actual Rocketbox 048 eyes and left yellow ear tag are ray-visible from the reported oblique review camera',async()=>{
 await prepareCaptiveAssets({loader:new LocalLoader()});
 const scene=new THREE.Scene(),corridor=createChapter02(scene,{ownControlRoom:false}),subjects=createCorridorSubjects(scene,{createSubjectFactory:createSubject});
 const position=[0,1.47,-3.1],input={active:true,position,direction:direction(position,[-1.06,1.2,-4.15])};corridor.setActive(true);subjects.interact('door048');subjects.update(.125,input);corridor.setSubjectSlit(subjects.visualOverrides.door048.open);
 const person=subjects.group.getObjectByName('rocketbox_subject_048');assert.ok(person);assert.equal(person.position.y,-.13,'feet remain at the real floor, never lowered to disguise scale');
 const targets=[];person.traverse(node=>{if(/(?:L|R)Eye$/.test(node.name))targets.push(node);});assert.equal(targets.length,2);assert.ok(targets.every(Boolean));targets.push(person.getObjectByName('anatomical_left_ear_tag_048'));
 const origin=new THREE.Vector3(...position),point=new THREE.Vector3(),ray=new THREE.Raycaster();let elapsed=.125;
 const belongs=object=>{for(let node=object;node;node=node.parent)if(node===person)return true;return false;};
 for(const sample of[1,3,6.5]){
  while(elapsed<sample){subjects.update(.125,input);corridor.setSubjectSlit(subjects.visualOverrides.door048.open);corridor.update(.1);elapsed+=.125;}
  scene.updateMatrixWorld(true);person.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});
  for(const target of targets){
   target.getWorldPosition(point);if(target.isMesh){point.copy(target.geometry.boundingBox?.getCenter(new THREE.Vector3())||new THREE.Vector3(0,-.025,0));target.localToWorld(point);}
   ray.set(origin,point.clone().sub(origin).normalize());ray.far=origin.distanceTo(point)+.02;
   const hits=ray.intersectObject(scene,true).filter(hit=>{if(hit.object.material?.transparent&&hit.object.material.opacity<.3)return false;for(let p=hit.object;p;p=p.parent)if(!p.visible)return false;return true;});
   assert.ok(hits.length>0,`${target.name} has real geometry in view at ${sample}s`);assert.ok(belongs(hits[0].object),`${target.name} blocked by ${hits[0]?.object.name} at ${sample}s`);
  }
 }
 assert.equal(corridor.colliders.find(c=>c.id==='closed-unit-048').disabled,false);assert.equal(subjects.getColliders().length,2);subjects.dispose();
});
