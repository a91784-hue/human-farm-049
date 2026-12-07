import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createChapter03}=await import('../v35/chapter03/scene.js');
const {createCCTV}=await import('../v35/chapter03/cctv.js');

test('control booth retains a collision-safe central route and opens the next passage physically',()=>{
  const scene=new THREE.Scene(),room=createChapter03(scene);
  assert.equal(room.floorZones.length,2);assert.equal(room.screens.length,5);
  for(const collider of room.colliders){
    assert.ok(collider.minX<collider.maxX,collider.id);assert.ok(collider.minZ<collider.maxZ,collider.id);
  }
  const blocks=(x,z)=>room.colliders.filter(c=>x>c.minX-.19&&x<c.maxX+.19&&z>c.minZ-.19&&z<c.maxZ+.19);
  for(let z=-15.7;z>-19.7;z-=.1)assert.equal(blocks(0,z).length,0,`central walk route at ${z}`);
  assert.ok(blocks(0,-20.2).some(c=>c.id==='chapter03-locked-exit'));
  room.setActive(true);room.exitDoor.setOpen();
  for(let i=0;i<180;i++)room.update(1/60,{playerPosition:new THREE.Vector3(0,1.47,-19.7)});
  assert.ok(room.exitDoor.amount>.99);assert.equal(blocks(0,-20.2).length,0);assert.equal(room.passage.visible,true);
  for(let z=-20.3;z>-25.1;z-=.1)assert.equal(blocks(0,z).length,0,`narrow passage at ${z}`);
  assert.ok(room.diagnostics.staticDrawCalls<45);assert.ok(room.diagnostics.triangles<100000);
  room.reset();assert.equal(room.exitDoor.amount,0);room.dispose();assert.equal(scene.children.length,0);
});

test('CCTV caches 20 seconds of unchanged 049, caps dirty refreshes, and restores renderer/source state',async()=>{
  const scene=new THREE.Scene(),room=createChapter03(scene),oldTarget={name:'main'},viewport=new THREE.Vector4(0,0,1920,1080),scissor=viewport.clone();
  let renderTarget=oldTarget,scissorTest=true,renderCount=0,restores=0;
  const renderer={autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},
    getRenderTarget:()=>renderTarget,setRenderTarget:t=>{renderTarget=t;},
    getViewport:v=>v.copy(viewport),setViewport:(...args)=>viewport.copy(args[0]?.isVector4?args[0]:new THREE.Vector4(...args)),
    getScissor:v=>v.copy(scissor),setScissor:v=>scissor.copy(v),getScissorTest:()=>scissorTest,setScissorTest:v=>{scissorTest=v;},
    clear(){},render(){renderCount++;assert.ok(room.screenMeshes.every(screen=>!screen.visible));assert.equal(this.shadowMap.autoUpdate,false);},
  };
  const cctv=createCCTV({renderer,scene,screens:room.screens,beforeCapture:()=>{scene.userData.capture=true;return()=>{scene.userData.capture=false;restores++;};}});
  await cctv.prepare();assert.equal(renderCount,4);assert.equal(cctv.diagnostics.bootCaptures,4);assert.equal(cctv.diagnostics.renderTargets,1);
  assert.equal(renderTarget,oldTarget);assert.deepEqual(viewport.toArray(),[0,0,1920,1080]);assert.equal(renderer.autoClear,false);
  assert.equal(renderer.shadowMap.needsUpdate,true);assert.equal(scissorTest,true);assert.equal(scene.userData.capture,false);assert.ok(room.screenMeshes.every(screen=>screen.visible));
  for(let i=0;i<100;i++)cctv.update(.01,{active:true,viewing:false});assert.equal(renderCount,4);
  for(let i=0;i<2000;i++)cctv.update(.01,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,1);
  assert.equal(room.screens[0].mesh.material.map,cctv.target.texture);
  assert.equal(cctv.diagnostics.unchangedFramesSkipped,1999);
  cctv.invalidate();cctv.update(.01,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,2);
  for(let i=0;i<40;i++)cctv.update(.01,{active:true,viewing:true,sourceDirty:true});assert.equal(cctv.diagnostics.liveCaptures,2);
  for(let i=0;i<10;i++)cctv.update(.01,{active:true,viewing:true,sourceDirty:true});assert.equal(cctv.diagnostics.liveCaptures,3);
  for(let i=0;i<200;i++)cctv.update(.01,{active:true,viewing:true,sourceDirty:true});assert.equal(cctv.diagnostics.liveCaptures,7);
  for(let i=0;i<100;i++)cctv.update(.01,{active:false,viewing:true,sourceDirty:true});assert.equal(cctv.diagnostics.liveCaptures,7);
  assert.equal(cctv.diagnostics.viewing,false);assert.equal(restores,renderCount);
  cctv.update(.01,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,8);
  cctv.setFeed('archive049');for(let i=0;i<100;i++)cctv.update(.01,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,8);
  cctv.setFeed('047');cctv.update(.016,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,8);
  cctv.setFeed('049');cctv.update(.016,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,9);
  for(let i=0;i<100;i++)cctv.update(.01,{active:true,viewing:false});
  assert.equal(room.screens[0].mesh.material.map,cctv.stillTexture);
  cctv.update(.01,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,10);
  cctv.release();assert.equal(cctv.diagnostics.renderTargets,0);cctv.update(1,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,10);
  assert.equal(cctv.resume(),true);cctv.update(.016,{active:true,viewing:true});assert.equal(cctv.diagnostics.liveCaptures,11);assert.equal(cctv.diagnostics.renderTargets,1);
  cctv.dispose();room.dispose();
});

test('each monitor image is in front of its backing and labels at center and edge sightlines',()=>{
  const scene=new THREE.Scene(),room=createChapter03(scene);room.setActive(true);scene.updateMatrixWorld(true);
  const raycaster=new THREE.Raycaster();
  for(const {mesh} of room.screens){
    const normal=new THREE.Vector3(0,0,1).applyQuaternion(mesh.quaternion);
    const {width,height}=mesh.geometry.parameters;
    for(const u of [-.4,0,.4])for(const v of [-.4,0,.4]){
      const point=new THREE.Vector3(u*width,v*height,0).applyMatrix4(mesh.matrixWorld);
      raycaster.set(point.clone().addScaledVector(normal,1.1),normal.clone().negate());
      const hits=raycaster.intersectObjects(room.group.children,true);
      assert.ok(hits.length,mesh.name);assert.equal(hits[0].object,mesh,`${mesh.name} is occluded at ${u},${v} by ${hits[0]?.object.name}`);
    }
  }
  room.dispose();
});

test('render failure restores the capture transaction',()=>{
  const scene=new THREE.Scene(),screen=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial()),oldTarget={};
  let current=oldTarget,restored=false;const renderer={autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},
    getRenderTarget:()=>current,setRenderTarget:t=>{current=t;},getViewport:v=>v.set(0,0,1,1),getScissor:v=>v.set(0,0,1,1),getScissorTest:()=>true,
    setViewport(){},setScissor(){},setScissorTest(){},clear(){},render(){throw new Error('capture failed');}};
  const cctv=createCCTV({renderer,scene,screenMeshes:[screen],beforeCapture:()=>()=>{restored=true;}});
  return assert.rejects(cctv.prepare(),/capture failed/).then(()=>{assert.equal(current,oldTarget);assert.equal(screen.visible,true);assert.equal(restored,true);assert.equal(renderer.shadowMap.autoUpdate,true);cctv.dispose();});
});
