import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createCCTV,CCTV_FEEDS}=await import('../v60/chapter03/cctv.js');

function fixture({fail=false}={}){
  const scene=new THREE.Scene(),oldTarget={name:'main'},viewport=new THREE.Vector4(0,0,1920,1080),scissor=viewport.clone();
  const screens=CCTV_FEEDS.map((feed,index)=>{
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.9),new THREE.MeshBasicMaterial({color:0xabcdef}));
    scene.add(mesh);return {mesh,id:feed.id,feed:feed.id,primary:index===0};
  });
  const originalMaterials=screens.map(screen=>screen.mesh.material);
  let currentTarget=oldTarget,scissorTest=true,restores=0;
  const shots=[],rendered=[];
  const renderer={autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},
    getRenderTarget:()=>currentTarget,setRenderTarget:value=>{currentTarget=value;},
    getViewport:value=>value.copy(viewport),setViewport:(...args)=>viewport.copy(args[0]?.isVector4?args[0]:new THREE.Vector4(...args)),
    getScissor:value=>value.copy(scissor),setScissor:value=>scissor.copy(value),
    getScissorTest:()=>scissorTest,setScissorTest:value=>{scissorTest=value;},clear(){},
    render(_scene,camera){
      assert.ok(screens.every(screen=>!screen.mesh.visible),'capture excludes recursive monitor surfaces');
      assert.equal(this.shadowMap.autoUpdate,false);
      assert.equal(scene.userData.sleepingVisible,shots.at(-1)?.id==='archive049');
      if(fail)throw new Error('capture failed');
      rendered.push({position:camera.position.toArray(),fov:camera.fov,target:currentTarget});
    },
  };
  const cctv=createCCTV({renderer,scene,screens,mediaManifest:{feeds:CCTV_FEEDS.map(feed=>({id:feed.id,url:''}))},
    beforeCapture(feed){shots.push({...feed});const previous=scene.userData.sleepingVisible;scene.userData.sleepingVisible=feed.id==='archive049';return()=>{scene.userData.sleepingVisible=previous;restores++;};},
  });
  function assertRestored(){
    assert.equal(currentTarget,oldTarget);assert.deepEqual(viewport.toArray(),[0,0,1920,1080]);
    assert.deepEqual(scissor.toArray(),[0,0,1920,1080]);assert.equal(scissorTest,true);assert.equal(renderer.autoClear,false);
    assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true});
    assert.ok(screens.every(screen=>screen.mesh.visible));assert.equal(scene.userData.sleepingVisible,undefined);
  }
  return {scene,cctv,screens,shots,rendered,assertRestored,get restores(){return restores;},dispose(){cctv.dispose();screens.forEach((screen,index)=>{assert.equal(screen.mesh.material,originalMaterials[index]);screen.mesh.geometry.dispose();screen.mesh.material.dispose();});}};
}

test('V60 selected archive is a moving native camera feed capped at six captures per second with one target',async()=>{
  const f=fixture();await f.cctv.prepare();assert.equal(f.rendered.length,4);f.assertRestored();
  assert.equal(f.cctv.diagnostics.renderTargets,1);assert.equal(f.cctv.diagnostics.maxLiveHz,6);
  f.cctv.setFeed('archive049');
  for(let frame=0;frame<120;frame++)f.cctv.update(1/60,{active:true,viewing:true});
  const shots=f.shots.filter(shot=>shot.cinematic);
  assert.ok(shots.length>=11&&shots.length<=13,`two seconds use ${shots.length} bounded captures`);
  assert.ok(shots.every(shot=>shot.id==='archive049'));
  assert.ok(shots.at(-1).playbackTime>1.8);assert.ok(shots[0].playbackTime<.1);
  assert.notDeepEqual(f.rendered[4].position,f.rendered.at(-1).position,'lens breathing is a real camera change');
  assert.ok(f.rendered.every(render=>render.target===f.cctv.target),'all feeds reuse one render target');
  assert.equal(f.cctv.diagnostics.readbacks,0,'no runtime CPU texture readbacks');
  assert.equal(f.screens[0].mesh.material.map,f.cctv.target.texture);
  assert.equal(f.screens[3].mesh.material.map,f.cctv.target.texture,'selected physical archive monitor receives the live target');
  assert.equal(f.screens[1].mesh.material.map,f.cctv.stillTexture,'unselected monitors retain atlas frames');
  assert.equal(f.cctv.getVideoStatus().native,true);assert.equal(f.cctv.getVideoStatus().state,'built-in-3d');
  assert.match(f.cctv.getDisplayStamp(),/23:17:0[9]/);f.assertRestored();assert.equal(f.restores,f.rendered.length);f.dispose();
});

test('V60 native archive pause and offscreen visibility freeze its clock and capture work; resume stays bounded',async()=>{
  const f=fixture();await f.cctv.prepare();f.cctv.setFeed('archive049');
  for(let i=0;i<60;i++)f.cctv.update(1/60,{active:true,viewing:true});
  f.cctv.pauseVideo();const frozen=f.cctv.getVideoStatus().currentTime,captures=f.rendered.length;
  for(let i=0;i<180;i++)f.cctv.update(1/60,{active:true,viewing:true});
  assert.equal(f.cctv.getVideoStatus().currentTime,frozen);assert.equal(f.rendered.length,captures);
  assert.equal(f.cctv.getVideoStatus().playing,false);
  await f.cctv.playVideo();f.cctv.update(1/60,{active:true,viewing:true});assert.equal(f.rendered.length,captures+1);
  assert.ok(f.cctv.getVideoStatus().currentTime>frozen);
  const resumedTime=f.cctv.getVideoStatus().currentTime,resumedCaptures=f.rendered.length;
  for(let i=0;i<180;i++)f.cctv.update(1/60,{active:true,viewing:false});
  assert.equal(f.cctv.getVideoStatus().currentTime,resumedTime);assert.equal(f.rendered.length,resumedCaptures);
  assert.equal(f.screens[3].mesh.material.map,f.cctv.stillTexture);
  for(let i=0;i<180;i++)f.cctv.update(1/60,{active:false,viewing:true});
  assert.equal(f.cctv.getVideoStatus().currentTime,resumedTime);assert.equal(f.rendered.length,resumedCaptures);
  f.cctv.release();assert.equal(f.cctv.diagnostics.renderTargets,0);
  f.cctv.update(.1,{active:true,viewing:true});assert.equal(f.rendered.length,resumedCaptures);
  f.cctv.resume();f.cctv.update(1/60,{active:true,viewing:true});assert.equal(f.rendered.length,resumedCaptures+1);
  assert.equal(f.cctv.diagnostics.renderTargets,1);f.assertRestored();f.dispose();
});

test('V60 failed native capture restores the main renderer, source actor visibility and monitor materials',async()=>{
  const f=fixture({fail:true});await assert.rejects(f.cctv.prepare(),/capture failed/);
  f.assertRestored();assert.equal(f.restores,1);f.dispose();
});
