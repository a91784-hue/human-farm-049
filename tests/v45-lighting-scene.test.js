import{register}from'node:module';
import test from'node:test';
import assert from'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const{createChapter04}=await import('../v45/chapter04/scene.js');
const{createChapter04:createPreviousFarm}=await import('../v40/chapter04/scene.js');
const{createChapter02}=await import('../v45/chapter02/scene.js');
const{createChapter03}=await import('../v45/chapter03/scene.js');
const advance=(farm,seconds,camera=null)=>{for(let t=0;t<seconds;t+=1/60)farm.update(1/60,{camera,playerPosition:camera?.position||new THREE.Vector3(0,1.47,-27)});};
function candidates(root){let draws=0,triangles=0;root.traverseVisible(o=>{if(!o.isMesh)return;draws+=Array.isArray(o.material)?o.material.length:1;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);});return{draws,triangles};}
function sourceModels(){const models=new Map();for(const id of['bed','desk','chair','wardrobe','notebook','mug','fridge','kitchen']){const group=new THREE.Group();group.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1,20,20,20),new THREE.MeshStandardMaterial({envMapIntensity:1})));models.set(id,{group});}return models;}
function cameraAt(x,z,targetZ=z){const camera=new THREE.PerspectiveCamera(56,1920/1080,.05,200);camera.position.set(x,1.47,z);camera.lookAt(-6.16,1.405,targetZ);camera.updateMatrixWorld();return camera;}
function canStand(farm,x,z){return !farm.colliders.some(c=>{if(c.disabled)return false;const cx=Math.max(c.minX,Math.min(x,c.maxX)),cz=Math.max(c.minZ,Math.min(z,c.maxZ));return(x-cx)**2+(z-cz)**2<.22**2;});}

test('closed preview submits only the actual reveal door/frame/sign; opening exposes full hall',()=>{
 const farm=createChapter04(new THREE.Scene());farm.group.visible=true;
 const closed=candidates(farm.group);assert.equal(farm.hallRoot.visible,false);assert.ok(closed.triangles>50&&closed.triangles<1500);assert.ok(closed.draws<10);assert.equal(farm.revealDoor.group.visible,true);
 farm.setActive(true);farm.revealDoor.setOpen();advance(farm,3);const open=candidates(farm.group);
 assert.equal(farm.hallRoot.visible,true);assert.ok(open.triangles>closed.triangles*20);assert.ok(open.draws>closed.draws);
 farm.reset();assert.equal(farm.hallRoot.visible,false);assert.deepEqual(candidates(farm.group),closed);farm.dispose();
});

test('small window portals retain unchanged full-quality source geometry and omit the unseen adjacent room',()=>{
 const models=sourceModels(),farm=createChapter04(new THREE.Scene(),{models}),previous=createPreviousFarm(new THREE.Scene(),{models});
 assert.equal(farm.diagnostics.furnitureTriangles,previous.diagnostics.furnitureTriangles);assert.equal(farm.diagnostics.furnitureDrawCalls,previous.diagnostics.furnitureDrawCalls);
 farm.setActive(true);farm.revealDoor.setOpen();advance(farm,3);const camera=cameraAt(-4.8,-30.4);farm.updateVisibility(camera);
 assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:true,unit050:false});
 const room049=farm.nearRooms.children[0];for(const clone of room049.children){const original=models.get(clone.name.replace('farm_real_','')).group.children[0];assert.equal(clone.children[0].geometry,original.geometry);assert.equal(clone.children[0].geometry.attributes.position.count,original.geometry.attributes.position.count);assert.equal(original.material.envMapIntensity,1);}
 const full=candidates(room049),visible=candidates(farm.nearRooms);assert.deepEqual(visible,full);
 camera.position.set(-4.8,1.47,-34);camera.lookAt(-6.16,1.405,-34);farm.updateVisibility(camera);assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:false,unit050:true});
 camera.position.set(-4.8,1.47,-30.4);camera.lookAt(3,1.47,-30.4);farm.updateVisibility(camera);assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:false,unit050:false});
 farm.dispose();previous.dispose();for(const {group}of models.values()){group.children[0].geometry.dispose();group.children[0].material.dispose();}
});

test('portal range preserves hysteresis and only skips rooms outside the usable window range',()=>{
 const farm=createChapter04(new THREE.Scene());farm.setActive(true);farm.revealDoor.setOpen();advance(farm,3);
 farm.updateVisibility(new THREE.Vector3(-4.8,1.47,-30.4));assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:true,unit050:true});
 farm.updateVisibility(new THREE.Vector3(10,1.47,-49));assert.deepEqual(farm.diagnostics.nearInteriorVisibility,{unit049:false,unit050:false});
 farm.updateVisibility(new THREE.Vector3(5.34,1.47,-30.4));assert.equal(farm.diagnostics.nearInteriorVisibility.unit049,false);
 farm.updateVisibility(new THREE.Vector3(4.74,1.47,-30.4));assert.equal(farm.diagnostics.nearInteriorVisibility.unit049,true);
 farm.updateVisibility(new THREE.Vector3(5.34,1.47,-30.4));assert.equal(farm.diagnostics.nearInteriorVisibility.unit049,true);farm.dispose();
});

test('borrowed light remains single, normal/emergency photometry is reversible, no continuous flicker',()=>{
 const scene=new THREE.Scene(),light=new THREE.RectAreaLight();scene.add(light);const farm=createChapter04(scene,{sharedLight:light});farm.setActive(true);
 const concrete=farm.structure.children.find(o=>o.material.name==='farm_scanned_concrete').material,base=concrete.envMapIntensity;assert.ok(base>.1&&base<.3);
 farm.setEmergency(true);assert.ok(concrete.envMapIntensity<base*.2);farm.setEmergency(false);assert.equal(concrete.envMapIntensity,base);
 const before=light.intensity;advance(farm,8);assert.equal(light.intensity,before);farm.setNarrativeBeat('intrusion');advance(farm,.12);assert.ok(light.intensity<before);advance(farm,2);assert.equal(light.intensity,before);
 let lights=0;scene.traverse(o=>{if(o.isLight)lights++;});assert.equal(lights,1);assert.equal(farm.diagnostics.newLights,0);farm.dispose();
 const control=createChapter03(scene,{sharedLight:light});control.setActive(true);const baseControl=light.intensity;
 for(let i=0;i<500;i++)control.update(1/60);assert.equal(light.intensity,baseControl);control.setNarrativeBeat('record-found');control.update(.1);assert.ok(light.intensity<baseControl);for(let i=0;i<120;i++)control.update(1/60);assert.equal(light.intensity,baseControl);control.dispose();
 const corridor=createChapter02(scene,{sharedLight:light,ownControlRoom:false});corridor.setActive(true);const baseCorridor=light.intensity;for(let i=0;i<500;i++)corridor.update(1/60);assert.equal(light.intensity,baseCorridor);corridor.setNarrativeBeat('presence-behind');corridor.update(.06);assert.ok(light.intensity<baseCorridor);
});

test('escape scanner has a physical shielding panel, clear left lane, and no added light',()=>{
 const farm=createChapter04(new THREE.Scene());assert.deepEqual(farm.containmentCamera.position.toArray(),[.68,2.5,-47.6]);assert.deepEqual(farm.containmentShield,{minX:.12,maxX:.76,minY:-.13,maxY:1.95,minZ:-44.12,maxZ:-43.97});
 assert.equal(canStand(farm,.44,-44.04),false);for(let x=0;x>-.41;x-=.035)assert.equal(canStand(farm,x,-43),true);for(let z=-43;z>-44.7;z-=.035)assert.equal(canStand(farm,-.4,z),true,`left lane blocked at ${z}`);
 const clone=farm.containmentCamera.children[0],original=farm.cameraRig.children[0];assert.equal(clone.geometry,original.geometry);assert.equal(clone.material,original.material);assert.equal(farm.containmentCamera.matrixAutoUpdate,true);assert.equal(farm.containmentCamera.matrixWorldAutoUpdate,true);
 const ray=new THREE.Ray(new THREE.Vector3(.68,2.5,-47.6),new THREE.Vector3(0,1.47,-43).sub(new THREE.Vector3(.68,2.5,-47.6)).normalize());assert.ok(ray.intersectsBox(new THREE.Box3(new THREE.Vector3(.12,-.13,-44.12),new THREE.Vector3(.76,1.95,-43.97))));
 const previous=createPreviousFarm(new THREE.Scene());assert.ok(farm.diagnostics.authoredTriangles-previous.diagnostics.authoredTriangles<600);assert.equal(farm.diagnostics.humanProxies,0);assert.equal(farm.diagnostics.newLights,0);farm.dispose();previous.dispose();
});
