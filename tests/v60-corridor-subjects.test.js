import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createCorridorSubjects,createCorridorSubjectState,SUBJECT048_APERTURE}=await import('../v60/chapter02/subjects.js');
const {createChapter02}=await import('../v60/chapter02/scene.js');
const tick=(state,seconds,input)=>{const events=[];for(let i=0;i<Math.ceil(seconds*8);i++)events.push(...state.update(.125,{active:true,...input}));return events;};

test('CH2 human encounters do not advance when inactive; 047 turns only after passing',()=>{
 const state=createCorridorSubjectState();
 tick(state,10,{active:false,position:[0,1.47,-9],direction:[0,0,-1]});assert.equal(state.diagnostics.ticks,0);
 tick(state,1,{position:[0,1.47,-6.8],direction:[1,0,0]});assert.equal(state.visual.wall047.yaw,Math.PI/2);
 const events=tick(state,.125,{position:[0,1.47,-8.2],direction:[0,0,-1]});assert.ok(events.includes('subject-047-turned'));assert.equal(state.visual.wall047.yaw,Math.PI/2);
 tick(state,2.5,{position:[0,1.47,-8.2],direction:[0,0,1]});assert.ok(Math.abs(state.visual.wall047.yaw-Math.PI/2)>1);
 assert.equal('canOpenControl' in state,false);
});

test('048 opens on a bounded real handle attempt, speaks once, withdraws and closes',()=>{
 const state=createCorridorSubjectState(),input={position:[-.55,1.47,-4.15],direction:[-1,0,0]};
 state.interact('door048');const first=tick(state,.125,input);assert.ok(first.includes('subject-048-appeared'));assert.equal(state.visual.door048.open,true);
 const events=tick(state,10,input);assert.deepEqual(events.filter(e=>e.startsWith('subject-048-help')),['subject-048-help-1','subject-048-help-2','subject-048-help-3']);
 assert.ok(events.includes('subject-048-withdrawn'));assert.equal(state.visual.door048.open,false);assert.equal(state.visual.door048.visible,false);
 state.interact('door048');assert.equal(tick(state,3,input).some(e=>e.startsWith('subject-048')),false);
 state.reset();state.interact('door048');tick(state,1,{position:[0,1.47,-13],direction:[0,0,-1]});assert.equal(state.visual.door048.open,false,'a far interaction cannot reveal through a wall');
});

test('far adult needs sustained sight followed by a real light interruption',()=>{
 const state=createCorridorSubjectState(),p=[0,1.47,-8],target=new THREE.Vector3(-.72,1.43,-13.45).sub(new THREE.Vector3(...p)).normalize().toArray();
 tick(state,1,{position:p,direction:[0,0,1],lightsOut:true});assert.equal(state.visual.distant.visible,true,'darkness without seeing it does not consume encounter');
 const seen=tick(state,.5,{position:p,direction:target,lightsOut:false});assert.ok(seen.includes('subject-distant-observed'));assert.equal(state.visual.distant.visible,true,'no pop in lit view');
 const gone=tick(state,.125,{position:p,direction:target,lightsOut:true});assert.ok(gone.includes('subject-distant-vanished'));assert.equal(state.visual.distant.visible,false);
});

test('corridor subject animation is bounded to 8Hz and hides all other-chapter actors',()=>{
 const scene=new THREE.Scene(),calls=[];
 const factory=(_,{id,position,rotation})=>{const group=new THREE.Group();group.position.fromArray(position);group.rotation.y=rotation;return{group,diagnostics:{id},setTime(t){calls.push([id,t]);},dispose(){group.removeFromParent();}};};
 const subjects=createCorridorSubjects(scene,{createSubjectFactory:factory});calls.length=0;
 for(let i=0;i<60;i++)subjects.update(1/60,{active:true,position:[0,1.47,-1],direction:[0,0,-1]});
 assert.equal(subjects.diagnostics.ticks,8);assert.equal(calls.length,8,'only visible 047 animates at entrance');
 subjects.update(1,{active:false,position:[0,1.47,-1],direction:[0,0,-1]});assert.equal(subjects.group.visible,false);assert.equal(calls.length,8);
 subjects.dispose();subjects.dispose();assert.equal(scene.children.length,0);
});

test('048 is an actual ray-visible aperture with a closing shutter; locked collider stays unchanged',()=>{
 const scene=new THREE.Scene(),corridor=createChapter02(scene,{ownControlRoom:false});corridor.setActive(true);
 const blocker=corridor.colliders.find(c=>c.id==='closed-unit-048');assert.ok(blocker);assert.equal(blocker.disabled,false);
 const ray=new THREE.Raycaster(new THREE.Vector3(-.5,SUBJECT048_APERTURE.centerY,SUBJECT048_APERTURE.centerZ),new THREE.Vector3(-1,0,0),0,1.15);
 const opaqueHits=()=>{scene.updateMatrixWorld(true);return ray.intersectObject(corridor.group,true).filter(h=>!(h.object.material?.transparent&&h.object.material.opacity<.3));};
 assert.ok(opaqueHits().some(h=>h.object.name==='048_slit_physical_shutter'),'closed shutter physically occludes room');
 corridor.setSubjectSlit(true);for(let i=0;i<60;i++)corridor.update(1/60,new THREE.PerspectiveCamera());
 assert.equal(opaqueHits().length,0,'no solid steel plate, door leaf or wall behind the open observation slit');
 assert.equal(blocker.disabled,false);assert.ok(corridor.slit048.position.y>1.69);
 ray.ray.origin.y=1.18;assert.ok(opaqueHits().length>0,'wall remains solid below the aperture');
 corridor.briefBlackout(.3);corridor.update(.05);assert.equal(corridor.subjectLightsOut,true);
 corridor.reset();assert.equal(corridor.slit048.position.y,1.42);assert.equal(blocker.disabled,false);
});


test('048 uses the actual adult male rig and face remains visible through the open physical slit',()=>{
 const scene=new THREE.Scene(),corridor=createChapter02(scene,{ownControlRoom:false}),subjects=createCorridorSubjects(scene);
 corridor.setActive(true);subjects.interact('door048');subjects.update(.125,{active:true,position:[-.5,1.47,-4.15],direction:[-1,0,0]});corridor.setSubjectSlit(subjects.visualOverrides.door048.open);
 for(let i=0;i<60;i++)corridor.update(1/60);scene.updateMatrixWorld(true);
 const person=subjects.group.getObjectByName('subject_048');assert.ok(person);assert.equal(subjects.diagnostics.actorSources[1].variant,'thin-middle-aged-man');
 let mesh;person.traverse(n=>{if(n.isSkinnedMesh)mesh=n;});assert.ok(mesh);mesh.skeleton.update();
 const ray=new THREE.Raycaster(new THREE.Vector3(-.5,1.475,-4.15),new THREE.Vector3(-1,0,0),0,1.25);
 const hits=ray.intersectObject(scene,true).filter(h=>h.object.visible&&!(h.object.material?.transparent&&h.object.material.opacity<.3));
 assert.ok(hits.some(h=>h.object===mesh),'the actual skinned adult face can be seen through the aperture');
 assert.equal(hits[0]?.object,mesh,'no opaque wall or door covers the face');
 const tagCenter=new THREE.Vector3();let tagCount=0;const colors=mesh.geometry.attributes.color;
 for(let i=0;i<colors.count;i++)if(colors.getX(i)>.5&&colors.getY(i)>.35&&colors.getZ(i)<.05){const point=new THREE.Vector3();mesh.getVertexPosition(i,point);point.applyMatrix4(mesh.matrixWorld);tagCenter.add(point);tagCount++;}
 assert.ok(tagCount>=8);tagCenter.divideScalar(tagCount);assert.ok(tagCenter.y>SUBJECT048_APERTURE.minY&&tagCenter.y<SUBJECT048_APERTURE.maxY);assert.ok(tagCenter.z>SUBJECT048_APERTURE.minZ&&tagCenter.z<SUBJECT048_APERTURE.maxZ);
 ray.ray.origin.set(-.5,tagCenter.y,tagCenter.z);const tagHits=ray.intersectObject(scene,true).filter(h=>h.object.visible&&!(h.object.material?.transparent&&h.object.material.opacity<.3));assert.equal(tagHits[0]?.object,mesh,'yellow anatomical-left tag also has a clear sight line');
 assert.equal(mesh.castShadow,false);subjects.dispose();
});
