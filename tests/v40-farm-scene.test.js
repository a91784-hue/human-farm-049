import{register}from'node:module';
import test from'node:test';
import assert from'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const{createChapter04}=await import('../v40/chapter04/scene.js');

function canStand(farm,x,z){
  if(!farm.floorZones.some(f=>x>=f.minX&&x<=f.maxX&&z>=f.minZ&&z<=f.maxZ))return false;
  return !farm.colliders.some(c=>{if(c.disabled)return false;const cx=Math.max(c.minX,Math.min(x,c.maxX)),cz=Math.max(c.minZ,Math.min(z,c.maxZ));return(x-cx)**2+(z-cz)**2<.22**2;});
}
function walk(farm,points){for(let p=1;p<points.length;p++){const[a,b]=[points[p-1],points[p]],steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.035);for(let i=0;i<=steps;i++){const x=a[0]+(b[0]-a[0])*i/steps,z=a[1]+(b[1]-a[1])*i/steps;assert.ok(canStand(farm,x,z),`blocked movement at ${x.toFixed(3)},${z.toFixed(3)}`);}}}
function advance(farm,seconds){for(let t=0;t<seconds;t+=1/60)farm.update(1/60,{playerPosition:new THREE.Vector3(0,1.47,-43)});}

test('farm has72 unique physical units, bounded geometry and no substitute humans',()=>{
  const scene=new THREE.Scene(),farm=createChapter04(scene);
  assert.equal(farm.units.length,72);assert.equal(new Set(farm.units.map(u=>u.id)).size,72);
  assert.equal(farm.units[0].id,'049');assert.equal(farm.units[1].id,'050');
  assert.equal(farm.units.filter(u=>u.position[1]===0).length,24);
  assert.equal(farm.units.filter(u=>u.position[1]===3.3).length,24);
  assert.equal(farm.units.filter(u=>u.position[1]===6.6).length,24);
  assert.ok(farm.diagnostics.authoredTriangles<150000);assert.ok(farm.diagnostics.staticDrawCalls+farm.diagnostics.instancedDrawCalls<55);
  assert.equal(farm.diagnostics.newLights,0);assert.equal(farm.diagnostics.humanProxies,0);assert.equal(farm.diagnostics.pigeonCount,0);
  assert.equal(farm.mediaScreens.length,2);for(const s of farm.mediaScreens){assert.equal(s.mesh.visible,false);assert.equal(s.mesh.material.map,null);const n=new THREE.Vector3(0,0,1).applyQuaternion(s.mesh.getWorldQuaternion(new THREE.Quaternion()));assert.ok(n.dot(s.normal)>.999);}
  farm.dispose();assert.equal(scene.children.length,0);
});

test('physical .22m-radius route reaches both windows and escape only through opened gates',()=>{
  const farm=createChapter04(new THREE.Scene());farm.setActive(true);
  assert.equal(canStand(farm,0,-25.65),false);farm.revealDoor.setOpen(true);advance(farm,4);
  assert.equal(farm.revealDoor.blocker.disabled,true);assert.equal(farm.blockDoor.blocker.disabled,true);
  assert.equal(canStand(farm,-5.1,-28.96),false);assert.equal(canStand(farm,-5.1,-35.35),false);
  walk(farm,[[0,-25.9],[0,-30.4],[-5.45,-30.4],[-5.45,-34],[0,-34],[0,-42.5],[0,-44.8],[0,-49],[11.1,-49]]);
  assert.equal(canStand(farm,11.65,-49),false);
  farm.blockDoor.setOpen(false);advance(farm,4);assert.equal(canStand(farm,0,-40.8),false);
  farm.openEscape();advance(farm,4);assert.equal(farm.exitDoor.blocker.disabled,true);
  walk(farm,[[0,-42.5],[0,-49],[12.4,-49]]);
  farm.reset();assert.equal(farm.revealDoor.amount,0);assert.equal(farm.exitDoor.amount,0);assert.equal(farm.blockDoor.amount,1);farm.dispose();
});

test('alarm extinguishes three spatial banks sequentially without adding lights',()=>{
  const scene=new THREE.Scene(),light=new THREE.RectAreaLight(),farm=createChapter04(scene,{sharedLight:light});scene.add(light);farm.setActive(true);farm.startAlarm();
  advance(farm,.4);assert.equal(farm.diagnostics.lightingBanks[0],0);assert.ok(farm.diagnostics.lightingBanks[1]>.4);assert.ok(farm.diagnostics.lightingBanks[2]>.3);
  advance(farm,.6);assert.equal(farm.diagnostics.lightingBanks[1],0);assert.ok(farm.diagnostics.lightingBanks[2]>.3);
  advance(farm,.8);assert.deepEqual(farm.diagnostics.lightingBanks,[0,0,0]);
  farm.setEmergency(true);assert.ok(light.intensity<.2);assert.equal(scene.children.filter(o=>o.isLight).length,1);
  farm.reset();assert.deepEqual(farm.diagnostics.lightingBanks,[.6,.46,.32]);assert.ok(light.intensity>2);
  farm.dispose();
});

test('distant actual-asset flock has one draw and stops matrix uploads after the attention cue',()=>{
  const source=new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,.1,0,0,0,.3,0],3)),new THREE.MeshStandardMaterial(),1);
  const farm=createChapter04(new THREE.Scene(),{flockGeometry:source});assert.equal(farm.diagnostics.pigeonCount,40);assert.equal(farm.flockRoot.children.length,1);
  farm.setActive(true);advance(farm,2);assert.equal(farm.diagnostics.pigeonMatrixUploads,0);
  farm.startConditioning();advance(farm,3);const uploads=farm.diagnostics.pigeonMatrixUploads;assert.ok(uploads>0&&uploads<=9);
  advance(farm,20);assert.equal(farm.diagnostics.pigeonMatrixUploads,uploads);
  farm.setActive(false);farm.startConditioning();advance(farm,2);assert.equal(farm.diagnostics.pigeonMatrixUploads,uploads);
  farm.dispose();source.geometry.dispose();source.material.dispose();
});

test('real interiors retain full geometry nearby and cull only beyond glass-distance hysteresis',()=>{
  const farm=createChapter04(new THREE.Scene());farm.setActive(true);
  const updateAt=(x,z)=>{for(let i=0;i<15;i++)farm.update(1/60,{playerPosition:new THREE.Vector3(x,1.47,z)});};
  updateAt(-5.45,-30.4);assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:true,unit050:true});
  updateAt(10,-49);assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:false,unit050:false});
  updateAt(-6.16+11.5,-30.4);assert.equal(farm.diagnostics.nearInteriorVisibility.unit049,false);
  updateAt(-6.16+10.9,-30.4);assert.equal(farm.diagnostics.nearInteriorVisibility.unit049,true);
  updateAt(-6.16+11.5,-30.4);assert.equal(farm.diagnostics.nearInteriorVisibility.unit049,true);
  farm.setActive(false);const checks=farm.diagnostics.nearInteriorCullingChecks;updateAt(10,-49);assert.equal(farm.diagnostics.nearInteriorCullingChecks,checks);
  farm.reset();assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:true,unit050:true});farm.dispose();
});
