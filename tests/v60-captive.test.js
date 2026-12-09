import{register}from'node:module';
import test from'node:test';
import assert from'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const{createCaptiveResidents,createSleepingCaptive,createSubject,CAPTIVE_HZ,CAPTIVE_MAX_RADIANCE}=await import('../v60/shared/captive.js');
function tick(captives,seconds,input={}){for(let i=0;i<Math.ceil(seconds*60);i++)captives.update(1/60,input);}
function posedBounds(actor){actor.group.updateMatrixWorld(true);const box=new THREE.Box3(),p=new THREE.Vector3();for(let i=0;i<actor.mesh.geometry.attributes.position.count;i++){p.fromBufferAttribute(actor.mesh.geometry.attributes.position,i);actor.mesh.applyBoneTransform(i,p);p.applyMatrix4(actor.mesh.matrixWorld);box.expandByPoint(p);}return box;}

test('V60 authored adults use shared coherent clothed meshes and no new lights or collision bodies',()=>{
 const scene=new THREE.Scene(),residents=createCaptiveResidents(scene);assert.equal(residents.actors.length,2);assert.equal(residents.far.count,6);
 const geometry=residents.actors[0].mesh.geometry;assert.notEqual(residents.actors[1].mesh.geometry,geometry,'Different adults retain different anatomy and tags');assert.equal(residents.far.count,6);
 assert.ok(geometry.boundingBox.max.y>1.68&&geometry.boundingBox.max.y<1.74);assert.ok(geometry.boundingBox.max.x-geometry.boundingBox.min.x<.7);assert.ok(geometry.index.count/3<13000);
 assert.equal(geometry.attributes.skinIndex.count,geometry.attributes.position.count);assert.ok(geometry.attributes.color);
 let lights=0,shadow=0;scene.traverse(o=>{if(o.isLight)lights++;if(o.castShadow)shadow++;});assert.equal(lights,0);assert.equal(shadow,0);assert.equal(residents.diagnostics.collisionBodies,0);assert.equal(residents.group.visible,false);residents.dispose();
});

test('V60 feeding moves an adult toward the inside hatch and bends its clothed body without crossing the glass',()=>{
 const residents=createCaptiveResidents(new THREE.Scene());residents.setActive(true);const a=residents.actors[0],start=posedBounds(a);residents.startFeeding();tick(residents,6,{playerPosition:new THREE.Vector3(-5,1.47,-30.4)});
 const feeding=posedBounds(a);assert.ok(a.group.position.x> -7);assert.ok(feeding.max.x< -6.1,'Adult must stay behind the observation glass');assert.ok(feeding.max.y<start.max.y-.25,'Body must visibly crouch toward tray');assert.ok(feeding.min.y>-.16,'Kneeling body should not fall through cell floor');assert.ok(feeding.min.y<.2,'Feet retain floor contact');
 assert.equal(residents.phase,'feeding');assert.ok(Math.abs(a.bones[4].rotation.x)>.3);assert.ok(Math.abs(a.bones[10].rotation.x)>1);residents.dispose();
});

test('V60 signal stops reaching and turns heads while keeping existing actors and geometry',()=>{
 const residents=createCaptiveResidents(new THREE.Scene());residents.setActive(true);residents.startFeeding();tick(residents,5);const geometry=residents.actors[0].mesh.geometry;residents.startConditioning();tick(residents,2);
 assert.equal(residents.phase,'still');assert.equal(residents.actors[0].mesh.geometry,geometry);assert.ok(Math.abs(residents.actors[0].bones[4].rotation.x)<.01);assert.ok(residents.actors[0].bones[2].rotation.x<0);residents.dispose();
});

test('V60 human poses update at bounded rate, stop while hidden and yield to valid external footage',()=>{
 const residents=createCaptiveResidents(new THREE.Scene());tick(residents,2);assert.equal(residents.diagnostics.poseUpdates,0);residents.setActive(true);
 tick(residents,1,{playerPosition:new THREE.Vector3(-5,1.47,-31)});assert.ok(residents.diagnostics.poseUpdates<=2*CAPTIVE_HZ);assert.ok(residents.diagnostics.poseUpdates>=12);
 const before=residents.diagnostics.poseUpdates;tick(residents,1,{playerPosition:new THREE.Vector3(20,1.47,-49)});assert.equal(residents.diagnostics.poseUpdates,before);assert.equal(residents.diagnostics.visibleNear,0);
 tick(residents,.3,{playerPosition:new THREE.Vector3(-5,1.47,-31),externalFeeds:['feeding'],blackout:true});assert.equal(residents.actors[0].group.visible,false);assert.equal(residents.actors[1].group.visible,true);assert.equal(residents.far.visible,false);
 residents.setActive(false);tick(residents,2);assert.equal(residents.group.visible,false);residents.dispose();residents.dispose();assert.equal(residents.group.parent,null);
});

test('V60 reset restores all adult poses and removes feeding progression without allocating resources',()=>{
 const residents=createCaptiveResidents(new THREE.Scene());residents.setActive(true);residents.startFeeding();residents.startConditioning();tick(residents,4);residents.reset();
 assert.equal(residents.phase,'waiting');assert.equal(residents.group.visible,false);assert.equal(residents.actors[0].group.position.x,-7.65);assert.equal(residents.actors[0].bones[0].position.y,.89);residents.dispose();
});

test('V60 archive subject is a breathing 3D blanket and hidden adult, with deterministic capture time',()=>{
 const scene=new THREE.Scene(),sleeper=createSleepingCaptive(scene);assert.equal(sleeper.visible,false);assert.equal(sleeper.group.children.length,2);assert.equal(sleeper.subject.id,'049');assert.equal(sleeper.subject.mesh.geometry.userData.leftEarTag.id,'049');assert.equal(sleeper.blanket.geometry.type,'BufferGeometry');assert.ok(sleeper.diagnostics.triangles<14000);
 const initial=sleeper.blanket.geometry.attributes.position.array.slice();sleeper.setTime(1);const moved=sleeper.blanket.geometry.attributes.position.array.slice();assert.ok(moved.some((n,i)=>Math.abs(n-initial[i])>.001));sleeper.setTime(1);assert.deepEqual(sleeper.blanket.geometry.attributes.position.array,moved);sleeper.setTime(0);assert.deepEqual(sleeper.blanket.geometry.attributes.position.array,initial);
 sleeper.setVisible(true);assert.equal(sleeper.visible,true);sleeper.dispose();assert.equal(sleeper.group.parent,null);
});


test('V60 resident checkpoints restore completed feeding or blackout without replaying the approach',()=>{
 const residents=createCaptiveResidents(new THREE.Scene());const geometry=residents.actors[0].mesh.geometry;
 assert.equal(residents.restore({feedingComplete:true,blackout:false}),'still');
 assert.equal(residents.active,false,'Host owns visibility when restoring chapters');
 assert.ok(Math.abs(residents.actors[0].group.position.x-(-6.73))<1e-8);
 assert.ok(residents.actors[0].bones[0].position.y<.5,'Already fed resident is seated immediately');
 assert.ok(Math.abs(residents.actors[0].bones[4].rotation.x)<.01,'Completed feeding has already emitted the stop cue');
 assert.ok(residents.actors[0].bones[2].rotation.x<0);
 residents.setActive(true);residents.startFeeding();tick(residents,.5,{playerPosition:new THREE.Vector3(-5,1.47,-30.4)});
 assert.ok(Math.abs(residents.actors[0].group.position.x-(-6.73))<1e-8,'Repeated feed event cannot replay the approach');
 assert.equal(residents.restore({feedingComplete:false,blackout:true}),'still','Blackout implies the earlier feeding completed');
 assert.equal(residents.far.visible,false);assert.ok(Math.abs(residents.actors[0].bones[4].rotation.x)<.01);assert.ok(residents.actors[0].bones[2].rotation.x<0);
 assert.equal(residents.actors[0].mesh.geometry,geometry);
 residents.restore({feedingComplete:false,blackout:false});assert.equal(residents.phase,'waiting');assert.equal(residents.actors[0].group.position.x,-7.65);assert.equal(residents.actors[0].bones[0].position.y,.89);residents.dispose();
});

test('V60 direct flashlight response is capped on the real standard shader and shoulders have no raised outer spikes',()=>{
 const residents=createCaptiveResidents(new THREE.Scene()),mesh=residents.actors[0].mesh,material=mesh.material;
 const shader={fragmentShader:THREE.ShaderLib.standard.fragmentShader,vertexShader:THREE.ShaderLib.standard.vertexShader};
 material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes(`outgoingLight = min(outgoingLight, vec3(${CAPTIVE_MAX_RADIANCE.toFixed(4)}))`),'The active Three.js fragment shader receives the light-response bound');
 assert.equal(material.toneMapped,true,'Uniforms remain in the shared scene color pipeline');
 assert.ok(material.envMapIntensity<=.15);assert.ok(CAPTIVE_MAX_RADIANCE<=.24&&CAPTIVE_MAX_RADIANCE>.1,'White clothing is readable without clipping');
 const positions=mesh.geometry.attributes.position,colors=mesh.geometry.attributes.color;
 for(let i=0;i<positions.count;i++){
  if(Math.abs(positions.getX(i))>.18)assert.ok(positions.getY(i)<1.405,'The outer shoulder remains lower than the collar');
  assert.ok(Math.max(colors.getX(i),colors.getY(i),colors.getZ(i))<.7,'Clothing, skin and yellow tag retain headroom');
 }
 residents.dispose();
});

test('V60 rear-wall contrast is a single bounded instance batch that disappears in blackout',()=>{
 const scene=new THREE.Scene(),residents=createCaptiveResidents(scene),patch=residents.backdrop;
 assert.equal(patch.count,2);assert.equal(patch.isInstancedMesh,true);assert.equal(patch.material.isMeshBasicMaterial,true);
 assert.equal(patch.material.depthWrite,false);assert.equal(residents.diagnostics.backdropDrawCalls,1);assert.ok(residents.diagnostics.backdropTriangles<1000);
 const m=new THREE.Matrix4();patch.getMatrixAt(0,m);assert.ok(m.elements[12]<-11.4,'Contrast remains on the actual cell rear wall behind the human geometry');
 residents.setActive(true);tick(residents,.25,{playerPosition:new THREE.Vector3(-5,1.47,-30.4)});assert.equal(patch.visible,true);
 tick(residents,.25,{playerPosition:new THREE.Vector3(-5,1.47,-30.4),blackout:true});assert.equal(patch.visible,false);
 let lights=0;scene.traverse(o=>{if(o.isLight)lights++;});assert.equal(lights,0);
 let freed=0;patch.geometry.addEventListener('dispose',()=>freed++);patch.material.addEventListener('dispose',()=>freed++);residents.dispose();assert.equal(freed,2);
});


test('V60 subject factory supplies actual anatomical faces and individual anatomical-left cattle tags',()=>{
 const adults=['047','048','049','050','051'].map((id,i)=>createSubject(THREE,{id,variant:i}));
 for(const actor of adults){
  const g=actor.mesh.geometry;assert.equal(g.userData.headSource,'MakeHuman Community base.obj CC0');assert.equal(g.userData.uniform,'yellowed-white');
  assert.equal(g.userData.leftEarTag.id,actor.id);assert.equal(g.userData.leftEarTag.side,'anatomical-left');assert.ok(g.userData.leftEarTag.localPosition[0]>.08);
  assert.ok(g.index.count/3>10000&&g.index.count/3<13000);
  const p=g.attributes.position,c=g.attributes.color;let nose=0,white=0,darkEye=0;
  for(let i=0;i<p.count;i++){if(p.getY(i)>1.5&&p.getY(i)<1.64&&p.getZ(i)>.10)nose++;if(p.getY(i)<1.445&&c.getX(i)>.3)white++;if(p.getY(i)>1.56&&p.getY(i)<1.59&&p.getZ(i)>.06&&c.getX(i)<.1)darkEye++;}
  assert.ok(nose>20,'Nose and lips are anatomical surface, not an oval mask');assert.ok(white>300);assert.ok(darkEye>10);
  actor.setPose('feeding');actor.setTime(1);assert.ok(actor.bones[0].position.y<.5);actor.setPose('standing');actor.setTime(0);assert.equal(actor.bones[0].position.y,.89);actor.dispose();
 }
});


test('V60 feeding bowls are actual shared 3D props that rise into the residents hands',()=>{
 const residents=createCaptiveResidents(new THREE.Scene()),m=new THREE.Matrix4();residents.bowls.getMatrixAt(0,m);const rest=m.elements[13];
 residents.setActive(true);residents.startFeeding();tick(residents,5,{playerPosition:new THREE.Vector3(-5,1.47,-30.4)});residents.bowls.getMatrixAt(0,m);
 assert.equal(residents.bowls.isInstancedMesh,true);assert.equal(residents.bowls.count,2);assert.ok(m.elements[13]>rest+.2);assert.ok(m.elements[12]<-6.1);residents.dispose();
});
