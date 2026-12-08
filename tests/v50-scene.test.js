import{register}from'node:module';
import test from'node:test';
import assert from'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const{createChapter05,surfaceFloorHeightAt,SURFACE_FLOOR,STAIR_START,STAIR_END}=await import('../v50/chapter05/scene.js');
function within(scene,x,z){return scene.floorZones.some(b=>x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ);}
function canStand(scene,x,z){if(!within(scene,x,z))return false;return !scene.colliders.some(b=>{if(b.disabled)return false;const cx=Math.max(b.minX,Math.min(x,b.maxX)),cz=Math.max(b.minZ,Math.min(z,b.maxZ));return(x-cx)**2+(z-cz)**2<.22**2;});}
function advance(scene,t,position=new THREE.Vector3(25,5.07,-49)){const camera=new THREE.PerspectiveCamera();camera.position.copy(position);for(let i=0;i<Math.ceil(t*60);i++)scene.update(1/60,{camera,playerPosition:position});}
function counts(root){let draws=0,triangles=0;root.traverseVisible(o=>{if(o.isMesh){draws+=Array.isArray(o.material)?o.material.length:1;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}});return{draws,triangles};}

test('continuous stair locomotion and actual open door form one reachable route from CH04',()=>{
 const scene=createChapter05(new THREE.Scene());scene.setActive(true);
 let previous=-.13;
 for(let x=12.35;x<23.35;x+=.025){assert.ok(canStand(scene,x,-49),`blocked stair ${x}`);const h=surfaceFloorHeightAt(x,-49);assert.ok(h>=previous-1e-10);assert.ok(h-previous<.013);previous=h;}
 assert.equal(surfaceFloorHeightAt(STAIR_START,-49),-.13);assert.equal(surfaceFloorHeightAt(STAIR_END,-49),SURFACE_FLOOR);
 assert.equal(canStand(scene,23.8,-49),false);scene.exitDoor.setOpen();advance(scene,2);
 assert.ok(scene.exitDoor.amount>.99);assert.ok(scene.exitDoor.blocker.disabled);
 for(let x=23.35;x<42.7;x+=.025)assert.ok(canStand(scene,x,-49),`blocked alley ${x}`);
 assert.equal(canStand(scene,43.32,-49),false);assert.equal(canStand(scene,31.4,-47.5),false);assert.equal(canStand(scene,31.4,-49),true);scene.dispose();
});

test('opaque closed door culls street and its birds; reaching alley hides stair and near-only details',()=>{
 const scene=createChapter05(new THREE.Scene());scene.setActive(true);scene.updateVisibility(new THREE.Vector3(22.7,5.07,-49));
 assert.equal(scene.streetRoot.visible,false);const closed=counts(scene.group);
 scene.exitDoor.setOpen();advance(scene,1.5);assert.equal(scene.streetRoot.visible,true);const open=counts(scene.group);assert.ok(open.triangles>closed.triangles*2);assert.ok(open.draws<65);
 scene.updateVisibility(new THREE.Vector3(30,5.07,-49));assert.equal(scene.stairsRoot.visible,false);assert.equal(scene.exitDoor.group.visible,false);assert.equal(scene.diagnostics.detailVisible,false);
 scene.reset();assert.equal(scene.streetRoot.visible,false);assert.equal(scene.exitDoor.amount,0);scene.dispose();
});

test('morning borrows one light and no new real-time shadows or human stand-ins are created',()=>{
 const world=new THREE.Scene(),light=new THREE.RectAreaLight();world.add(light);const source=new THREE.MeshStandardMaterial({envMapIntensity:1,color:'#ffffff'}),scene=createChapter05(world,{sharedLight:light,materials:{wallMaterial:source}});
 scene.setActive(true);advance(scene,.1,new THREE.Vector3(13,1.47,-49));const below=light.intensity;advance(scene,.1,new THREE.Vector3(26,5.07,-49));assert.ok(light.intensity>below*2);assert.equal(source.envMapIntensity,1);
 let lights=0,shadows=0;world.traverse(o=>{if(o.isLight)lights++;if(o.castShadow)shadows++;});assert.equal(lights,1);assert.equal(shadows,0);assert.equal(scene.diagnostics.humanModels,0);assert.equal(scene.diagnostics.newLights,0);assert.ok(scene.diagnostics.authoredTriangles<40000);scene.dispose();source.dispose();
});

test('one close source rig and a single distant LOD batch stop updating outside visible chapter',()=>{
 let actorUpdates=0,tracked=0,disposed=0;const geom=new THREE.BoxGeometry(.1,.3,.3),mat=new THREE.MeshStandardMaterial();const sourceMesh=new THREE.Mesh(geom,mat);
 const actor={group:new THREE.Group(),reset(){},stop(){},update(dt,camera){actorUpdates++;if(camera)tracked++;},dispose(){disposed++;},diagnostics:{source:'original rig'}};
 const scene=createChapter05(new THREE.Scene(),{flockGeometry:sourceMesh,createPigeonActor:()=>actor});
 assert.equal(scene.flock.geometry,geom);assert.notEqual(scene.flock.material,mat);assert.equal(scene.diagnostics.pigeonCount,37);assert.equal(scene.diagnostics.activeSkeletons,1);
 advance(scene,1);assert.equal(actorUpdates,0);scene.setActive(true);advance(scene,1,new THREE.Vector3(13,1.47,-49));assert.equal(actorUpdates,0);
 scene.exitDoor.setOpen();advance(scene,1);assert.ok(actorUpdates>0);assert.equal(tracked,0);scene.startAttention();advance(scene,4,new THREE.Vector3(32,5.07,-49));assert.ok(tracked>0);const uploads=scene.diagnostics.pigeonMatrixUploads;assert.ok(uploads>=8&&uploads<=12);advance(scene,6);assert.equal(scene.diagnostics.pigeonMatrixUploads,uploads);
 const u=actorUpdates;scene.setActive(false);advance(scene,2);assert.equal(actorUpdates,u);scene.dispose();assert.equal(disposed,1);assert.ok(geom.attributes.position);geom.dispose();mat.dispose();
});

test('ending CCTV has a real external elevated pose and original household GLB geometry is retained',()=>{
 const world=new THREE.Scene(),geom=new THREE.BoxGeometry(.3,.12,.6),mat=new THREE.MeshStandardMaterial(),shoe=new THREE.Group();shoe.add(new THREE.Mesh(geom,mat));const models=new Map([['shoe-pair',{group:shoe}]]);
 const scene=createChapter05(world,{models});assert.deepEqual(scene.cctvPose,{position:[26.5,9.8,-50.85],target:[33,4.5,-49]});assert.deepEqual(scene.anchors.exitDoor.toArray(),[23.8,4.57,-49]);
 const root=scene.group.getObjectByName('surface_original_household_assets');assert.equal(root.children[0].children[0].geometry,geom);assert.notEqual(root.children[0].children[0].material,mat);assert.deepEqual(scene.diagnostics.actualAssets,['shoe-pair']);scene.dispose();geom.dispose();mat.dispose();
});

test('external CCTV sightline is in front of the facade and camera housing, not behind a wall',()=>{
 const scene=createChapter05(new THREE.Scene());scene.setActive(true);scene.exitDoor.setOpen();advance(scene,2,new THREE.Vector3(32,5.07,-49));scene.group.updateMatrixWorld(true);
 const from=new THREE.Vector3(...scene.cctvPose.position),to=new THREE.Vector3(...scene.cctvPose.target),length=from.distanceTo(to);
 const ray=new THREE.Raycaster(from,to.clone().sub(from).normalize(),.02,length-.05);const hits=ray.intersectObject(scene.group,true);
 assert.deepEqual(hits.map(h=>({distance:h.distance,name:h.object.name})),[]);scene.dispose();
});


test('street retains source PBR maps and bakes contact variation without mutating source materials',()=>{
 const maps=Object.fromEntries(['map','normalMap','roughnessMap','aoMap'].map(k=>[k,new THREE.Texture()]));
 const source=new THREE.MeshStandardMaterial({...maps,color:'#ffffff'}),scene=createChapter05(new THREE.Scene(),{materials:{wallMaterial:source}});
 const floor=scene.streetRoot.getObjectByName('surface_granular_asphalt_merged');
 for(const[k,t]of Object.entries(maps))assert.equal(floor.material[k],t);
 assert.equal(source.vertexColors,false);assert.equal(source.normalScale.x,1);
 const color=floor.geometry.attributes.color.array;assert.ok(Math.max(...color)-Math.min(...color)>.15);
 assert.equal(floor.material.vertexColors,true);assert.ok(floor.material.normalScale.x>.5);
 scene.dispose();for(const t of Object.values(maps))t.dispose();source.dispose();
});

test('near windows are spatial recesses with visible glass behind the surrounding wall',()=>{
 const scene=createChapter05(new THREE.Scene());scene.group.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(new THREE.Vector3(25.28,6.45,-50),new THREE.Vector3(0,0,-1),.01,3);
 const glass=ray.intersectObject(scene.streetRoot,true)[0];assert.ok(glass.object.material.name.includes('window_'));
 ray.ray.origin.x=26.1;const wall=ray.intersectObject(scene.streetRoot,true)[0];
 assert.equal(wall.object.material.name,'surface_aged_ivory_render');assert.ok(glass.distance-wall.distance>.1);
 scene.dispose();
});
