import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
globalThis.self=globalThis;
// Geometry/skinning tests decode actual meshopt bytes. ImageBitmap is a CPU
// sentinel only: this suite makes no claim about texture appearance or FPS.
globalThis.createImageBitmap=async()=>({width:2048,height:2048,close(){}});
globalThis.ProgressEvent=class{constructor(type,fields={}){this.type=type;Object.assign(this,fields);}};
const THREE=await import('room-module-2');
const {GLTFLoader}=await import('room-module-23');
const humans=await import('../v70/shared/captive.js');
class LocalLoader extends GLTFLoader{
  calls=[];
  async loadAsync(url){this.calls.push(url);const bytes=await readFile(fileURLToPath(url));return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');}
}
const loader=new LocalLoader();
assert.throws(()=>humans.createSubject(THREE),/prepareCaptiveAssets/);
const [ready,alsoReady]=await Promise.all([humans.prepareCaptiveAssets({loader}),humans.prepareCaptiveAssets({loader})]);

test('real complete assets load once, never a generated body fallback',()=>{
  assert.equal(ready,alsoReady);assert.equal(ready.fallback,false);
  assert.equal(loader.calls.length,Object.keys(humans.CAPTIVE_ASSET_URLS).length);
  for(const [variant,triangles]of[[3,7581],[2,8328]]){
    const a=humans.createSubject(THREE,{variant});
    assert.equal(a.diagnostics.fullBodyAsset,true);assert.equal(a.diagnostics.proceduralBody,false);
    assert.equal(a.bones.length,80);assert.equal(a.meshes.length,3);assert.equal(a.diagnostics.triangles,triangles);
    for(const mesh of a.meshes){assert.ok(mesh.geometry.attributes.skinIndex);assert.ok(mesh.geometry.attributes.skinWeight);assert.ok(mesh.material.map);if(!/opacity/i.test(mesh.material.name))assert.ok(mesh.material.normalMap);assert.equal(mesh.castShadow,false);assert.equal(mesh.receiveShadow,false);}
    assert.equal(a.meshes[0].material.metalness,0);assert.ok(a.meshes[0].material.roughness>.85);a.dispose();
  }
});
test('clones share expensive assets but have independent skeletons and clocks',()=>{
  const a=humans.createSubject(THREE,{variant:3}),b=humans.createSubject(THREE,{variant:3});
  assert.equal(a.mesh.geometry,b.mesh.geometry);assert.equal(a.mesh.material,b.mesh.material);
  assert.notEqual(a.mesh.skeleton,b.mesh.skeleton);assert.notEqual(a.head,b.head);
  const initial=b.head.quaternion.clone();a.setPose('walk');a.setTime(.4);assert.ok(initial.equals(b.head.quaternion));
  let disposedGeometry=false;b.mesh.geometry.addEventListener('dispose',()=>disposedGeometry=true);a.dispose();assert.equal(disposedGeometry,false);b.setTime(.8);assert.ok(b.head.quaternion.toArray().every(Number.isFinite));b.dispose();
});
test('recorded idle, walk and seated clips drive authored joints with grounded feet',()=>{
  for(const variant of[3,2]){const a=humans.createSubject(THREE,{variant});
    for(const pose of['standing','walk','seated']){a.setPose(pose);a.setTime(.1);const first=a.bones.map(b=>b.quaternion.clone());a.setTime(.8);assert.ok(a.bones.some((b,i)=>b.quaternion.angleTo(first[i])>.0001),pose+' must move from recorded clip');const bounds=a.getFootBounds();assert.ok(Math.abs(bounds.min.y)<.035,pose+' footfloor '+bounds.min.y);assert.ok(bounds.max.y<1.8);}
    for(const clip of Object.values(a.clips)){assert.ok(clip.tracks.length>=80);assert.ok(clip.tracks.every(t=>t.name.endsWith('.quaternion')||/Pelvis\.position$/.test(t.name)));}
    a.dispose();
  }
});
test('ear tags stay on anatomical left and contact shadows share one cache',()=>{
  const a=humans.createSubject(THREE,{id:'048',variant:3}),b=humans.createSubject(THREE,{id:'050',variant:3});
  assert.equal(a.tag.parent,a.head);assert.ok(a.diagnostics.leftEarTagCenter[0]>.05);assert.equal(a.tag.name,'anatomical_left_ear_tag_048');
  const relative=a.tag.position.clone();a.setPose('walk');a.setTime(.5);assert.ok(relative.equals(a.tag.position));
  assert.equal(a.contactShadow.geometry,b.contactShadow.geometry);assert.equal(a.contactShadow.material,b.contactShadow.material);assert.equal(a.diagnostics.newLights,0);assert.equal(a.diagnostics.drawCalls,5);a.dispose();b.dispose();
});
test('captured stand-to-sit keeps pelvis continuous into seated loop and approaches chair from side',()=>{
  for(const variant of[3,2]){const a=humans.createSubject(THREE,{variant,rotation:Math.PI/2});
    const offset=a.sitOffset.clone().applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
    a.group.position.set(offset.x,0,offset.z);a.setPose('sit-down');a.setTime(a.clips['sit-down'].duration);
    const before=a.pelvis.getWorldPosition(new THREE.Vector3());
    a.group.position.set(0,-offset.y,0);a.setPose('seated');a.setTime(0);
    assert.ok(before.distanceTo(a.pelvis.getWorldPosition(new THREE.Vector3()))<1e-5,'No hidden body jump when root resets');a.dispose();
  }
  const farm=humans.createCaptiveResidents(new THREE.Scene());farm.setActive(true);farm.startFeeding();const poses=new Set();
  for(let i=0;i<65;i++){farm.update(.1,{playerPosition:[-5,1.5,-34]});for(let j=0;j<farm.actors.length;j++){const a=farm.actors[j];poses.add(a.poseName);if(a.poseName==='walk')assert.ok(a.group.position.x>farm.diagnostics.seatAnchors[j][0]+.40,'Walk stays in front of chair; never through its back');}}
  assert.ok(poses.has('walk'));assert.ok(poses.has('sit-down'));assert.ok(poses.has('seated'));farm.dispose();
});
test('hidden residents do not animate; checkpoint restoration sets seated adults',()=>{
  const farm=humans.createCaptiveResidents(new THREE.Scene());farm.update(.1,{playerPosition:[-5,1.5,-34]});assert.equal(farm.diagnostics.poseUpdates,0);
  farm.setActive(true);farm.startFeeding();for(let i=0;i<30;i++)farm.update(.1,{playerPosition:[-5,1.5,-34]});assert.ok(farm.diagnostics.poseUpdates>0);
  farm.restore({feedingComplete:true});assert.equal(farm.phase,'still');assert.equal(farm.active,false);assert.ok(farm.actors.every(a=>a.poseName==='seated'));
  assert.equal(farm.far,null);assert.equal(farm.diagnostics.farInstances,0);farm.setActive(true);farm.update(.1,{playerPosition:[0,1.5,0]});assert.equal(farm.diagnostics.visibleNear,0);farm.dispose();
});
test('sleeping full rig aligns to actual bed head marker with feet toward bed foot',()=>{
  const s=humans.createSleepingCaptive(new THREE.Scene());s.group.updateMatrixWorld(true);
  const head=s.head.getWorldPosition(new THREE.Vector3());assert.ok(head.distanceTo(new THREE.Vector3(1.08,.70,5.20))<1e-6);
  const feet=s.subject.bones.filter(b=>/_Foot$/.test(b.name)).map(b=>b.getWorldPosition(new THREE.Vector3()));assert.equal(feet.length,2);assert.ok(feet.every(p=>p.z<head.z-1));
  assert.equal(s.subject.contactShadow.visible,false);assert.ok(s.subject.meshes.filter(m=>/body/i.test(m.material.name)).every(m=>m.visible===false));assert.ok(s.subject.meshes.filter(m=>/head|opacity/i.test(m.material.name)).every(m=>m.visible));assert.equal(s.visible,false);s.setVisible(true);s.setTime(2);assert.equal(s.visible,true);s.dispose();
});
test('full authored source and normal lighting remain explicit, no custom radiance clamp',async()=>{
  const source=await readFile(new URL('../v70/shared/captive.js',import.meta.url),'utf8');
  assert.doesNotMatch(source,/outgoingLight\s*=|makeHumanHead|SphereGeometry|CylinderGeometry/);
  const license=await readFile(new URL('../v70/assets/humans/LICENSE-MICROSOFT.txt',import.meta.url),'utf8');assert.match(license,/Copyright \(c\) 2020 Microsoft/);assert.match(license,/Permission is hereby granted/);
});
