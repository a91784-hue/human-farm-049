import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createLocomotion,LOCOMOTION_DEFAULTS} from '../v70/shared/locomotion.js';

const flat=[{minX:-20,maxX:20,minZ:-20,maxZ:20,y:0}];
function controller(options={}){const c=createLocomotion({floorZones:flat,...options});c.reset([0,0,0]);return c;}
function run(c,seconds,input={},hz=60){let distance=0,r;for(let i=0;i<Math.round(seconds*hz);i++){r=c.update(1/hz,input);distance+=r.distance;}return {...r,distance};}
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} differs from ${b}`);
register('../tools/node-import-map.mjs',import.meta.url);

test('V70 capsule accelerates and brakes with bounded weight; diagonal and sprint speeds remain bounded',()=>{
  const c=controller();let r=c.update(1/60,{forward:1});assert.ok(r.speed>0&&r.speed<.1);
  const speed=r.speed;r=c.update(1/60,{forward:1});assert.ok(r.speed-speed<=LOCOMOTION_DEFAULTS.acceleration/60+1e-8);
  run(c,1,{forward:1});close(c.diagnostics.speed,1.25);const before=c.position.z;
  r=c.update(1/60,{});assert.ok(r.speed>0&&r.speed<1.25,'release decelerates without an abrupt stop');
  run(c,.3,{});close(c.diagnostics.speed,0);assert.ok(c.position.z<before);
  run(c,1,{forward:1,right:1,sprint:true});close(c.diagnostics.speed,2.3);
  assert.ok(c.position.z<0&&c.position.x>0);assert.equal(c.grounded,true);
});

test('V70 swept capsule cannot tunnel through a thin closed door on a long frame and slides along its face',()=>{
  const door={id:'thin-door',minX:-2,maxX:2,minZ:-1.01,maxZ:-1,disabled:false};
  const c=controller({colliders:[door]});run(c,1,{forward:1,sprint:true});
  assert.ok(c.position.z>=-.779-1e-6);const r=c.update(1,{forward:1,right:1,sprint:true});
  assert.ok(c.position.z>=-.779-1e-6);assert.ok(c.position.x>0,'tangential motion remains possible');assert.equal(r.blocked,true);
  assert.ok(c.diagnostics.droppedTime>=.75);assert.ok(c.diagnostics.contacts>0);
  door.disabled=true;run(c,1,{forward:1});assert.ok(c.position.z<-1.4,'same live blocker opens without rebuilding physics');
});

test('V70 rounded capsule clears convex corners but cannot cut through them or accelerate along walls',()=>{
  const c=controller({colliders:[{id:'corner',minX:.5,maxX:1.5,minZ:-1.5,maxZ:-.5}]});
  for(let i=0;i<240;i++){
    c.update(1/120,{forward:1,right:1,sprint:true});
    const dx=c.position.x-Math.max(.5,Math.min(1.5,c.position.x)),dz=c.position.z-Math.max(-1.5,Math.min(-.5,c.position.z));
    assert.ok(dx*dx+dz*dz>=.22*.22-1e-7);assert.ok(c.diagnostics.speed<=2.3+1e-6);
  }
  run(c,1.2,{forward:1,sprint:true});
  assert.ok(c.position.x>1.5||c.position.z< -1.5);
});

test('V70 moving door recovery returns to its remembered side and never pushes the body through the gate',()=>{
  const gate={id:'closing-gate',minX:-2,maxX:2,minZ:-.03,maxZ:.03,disabled:true};
  const c=createLocomotion({floorZones:flat,colliders:[gate]});c.reset([0,0,.6]);
  while(c.position.z>.1)c.update(1/120,{forward:1});
  assert.ok(c.position.z<.25);gate.disabled=false;
  const r=c.update(1/60,{forward:1});assert.ok(r.position.z>=.25);assert.ok(r.position.z<.3);
  assert.equal(r.blockingCollider,'closing-gate');assert.ok(c.diagnostics.doorRecoveries>0);assert.equal(r.trapped,false);
  run(c,.5,{forward:1});assert.ok(c.position.z>=.25,'continued input cannot cross the closed gate');
});

test('V70 floor height changes allow a 13cm threshold and 15cm stairs, but reject a high ledge and low headroom',()=>{
  const floor=(x,z)=>z>-.6?-.13:z> -1.2?0:z> -1.8?.15:z> -2.4?.30:.8;
  const c=createLocomotion({floorZones:flat,getFloorHeight:floor});c.reset([0,-.13,0]);
  run(c,4,{forward:1});assert.ok(c.position.z> -2.42&&c.position.z<= -2.35);close(c.position.y,.30);assert.equal(c.grounded,true);
  const beam={id:'low-beam',minX:-1,maxX:1,minZ:-1.1,maxZ:-.6,minY:1.60,maxY:1.9};
  const short=controller({colliders:[beam]});run(short,2,{forward:1});assert.ok(short.position.z>=-.38,'1.65m body cannot walk through 1.60m clearance');
});

test('V70 gravity settles a fall, low explicit steps support feet, and overhead objects do not block the floor',()=>{
  const crate={id:'low-step',minX:-.5,maxX:.5,minZ:-1.3,maxZ:-.8,minY:0,maxY:.15};
  const ceiling={id:'ceiling',minX:-5,maxX:5,minZ:-5,maxZ:5,minY:2.2,maxY:2.4};
  const c=controller({colliders:[crate,ceiling]});run(c,.95,{forward:1});
  assert.ok(c.position.z<-.65);close(c.position.y,.15);assert.equal(c.grounded,true);
  ceiling.disabled=true;c.reset([0,2,-1]);assert.equal(c.grounded,false);let previous=2;
  for(let i=0;i<100;i++){c.update(1/120,{});assert.ok(c.position.y<=previous+1e-6);previous=c.position.y;}
  close(c.position.y,.15);assert.equal(c.grounded,true);close(c.velocity.y,0);
});

test('V70 joined narrow walkways remain traversable while the capsule cannot overhang an open boundary',()=>{
  const floorZones=[{minX:-.5,maxX:.5,minZ:-2,maxZ:1,y:0},{minX:-.5,maxX:2,minZ:-2.6,maxZ:-1.6,y:0}];
  const c=createLocomotion({floorZones});c.reset([0,0,0]);run(c,1.7,{forward:1});
  assert.ok(c.position.z<-1.7);run(c,1.2,{right:1});assert.ok(c.position.x>.8);
  run(c,3,{right:1});assert.ok(c.position.x<=1.78+1e-6);assert.equal(c.grounded,true);
});

test('V70 optional adult capsule blockers stop overlap; inactive and teleport updates clear stored momentum',()=>{
  const adult={id:'adult047',x:0,z:-1,radius:.24,minY:0,maxY:1.7};
  const c=controller({getActorColliders:()=>[adult]});run(c,2,{forward:1});assert.ok(c.position.z>=-.54-1e-6);
  const before={...c.position};c.update(.1,{active:false});assert.deepEqual(c.position,before);close(c.velocity.z,0);
  adult.x=2;run(c,.5,{forward:1});assert.ok(c.position.z<before.z);
  c.update(0,{position:[4,0,4]});assert.deepEqual(c.position,{x:4,y:0,z:4});close(c.velocity.z,0);
});

test('V70 movement and smooth staircase travel are stable across 30/60/120Hz',()=>{
  const climb=x=>x<=1?0:x>=5?1.6:(x-1)*.4;
  const result=[];
  for(const hz of[30,60,120]){
    const c=controller({getFloorHeight:climb});run(c,4,{right:1},hz);result.push({...c.position});
    assert.equal(c.grounded,true);close(c.position.y,climb(c.position.x));assert.equal(c.diagnostics.trapped,false);
  }
  assert.ok(Math.abs(result[0].x-result[2].x)<.02);assert.ok(Math.abs(result[0].y-result[2].y)<.01);
});

test('V70 capsule traverses the actual retained room route and its physical entrance door',async()=>{
  const runtimeURL=new URL('../v70/chapter01/game.js',import.meta.url),runtime=await readFile(runtimeURL,'utf8');
  const architectureImport=runtime.match(/import\s+\{\s*buildArchitecture\s*\}\s+from\s+['"]([^'"]+)/)?.[1];
  assert.ok(architectureImport,'test the architecture module actually imported by the host');
  const THREE=await import('room-module-2'),{buildArchitecture}=await import(new URL(architectureImport,runtimeURL).href);
  const scene=new THREE.Scene(),world=buildArchitecture(scene);
  const {createChapter02}=await import('../v70/chapter02/scene.js');
  const corridor=createChapter02(scene,{ownControlRoom:false});world.floorZones.push(...corridor.floorZones);
  const models=JSON.parse(await readFile(new URL('../v70/chapter01/models.json',import.meta.url),'utf8'));
  const obstacles=[...world.colliders,...corridor.colliders,...models.flatMap(model=>model.colliders||[model.collider]).filter(Boolean)];
  const c=createLocomotion({colliders:obstacles,floorZones:world.floorZones,getFloorHeight:world.floorHeightAt});c.reset([0,0,3.6]);
  run(c,2.7,{forward:1});assert.ok(c.position.z>=.27&&c.position.z<.45,'closed entrance physically stops the capsule');
  world.door.setOpen(true);for(let i=0;i<60;i++)world.door.update(1/60);
  run(c,1.1,{forward:1});assert.ok(c.position.z<-.5,'the same narrow entrance is traversable when open');close(c.position.y,-.13);
  scene.traverse(object=>{object.geometry?.dispose();for(const material of(Array.isArray(object.material)?object.material:[object.material]))material?.dispose();});
});

test('V70 capsule climbs the actual CH05 stair height field and waits at its closed final door',async()=>{
  const THREE=await import('room-module-2'),{createChapter05}=await import('../v70/chapter05/scene.js');
  const scene=new THREE.Scene(),level=createChapter05(scene);
  const c=createLocomotion({colliders:level.colliders,floorZones:level.floorZones,getFloorHeight:level.floorHeightAt});c.reset([12.6,-.13,-49]);
  run(c,11,{right:1});assert.ok(c.position.x>23.4&&c.position.x<23.61,'closed top door stops a 44cm capsule');
  close(c.position.y,3.47);assert.equal(c.grounded,true);assert.equal(c.diagnostics.trapped,false);
  level.setActive(true);level.exitDoor.setOpen(true);for(let i=0;i<120;i++)level.update(1/60,{camera:new THREE.PerspectiveCamera(),playerPosition:new THREE.Vector3(23.5,5.07,-49),stage:'opening'});
  run(c,1,{right:1});assert.ok(c.position.x>24.3);close(c.position.y,3.47);level.dispose();
});
