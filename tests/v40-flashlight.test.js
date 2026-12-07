import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createFlashlight,flashlightCookieIntensity}=await import('../v40/shared/flashlight.js');

function fixture({originalMap=null}={}){
  const scene=new THREE.Scene(),parent=new THREE.Group(),camera=new THREE.PerspectiveCamera(56,1,.1,100),light=new THREE.SpotLight('#a8c6e2',24,10,.8,.7,2);
  parent.position.set(1,2,3);parent.rotation.y=.3;scene.add(parent,camera);parent.add(light,light.target);light.name='facility_window_spill';light.position.set(0,3,8);light.target.position.set(0,.8,3.3);light.map=originalMap;
  camera.position.set(.2,1.6,-21);scene.updateMatrixWorld(true);
  const canvas={width:0,height:0,image:null,getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>canvas.image=image};}};
  const flashlight=createFlashlight({scene,camera,light,canvasFactory:()=>canvas});
  const lightCount=()=>{let count=0;scene.traverse(o=>{if(o.isLight)count++;});return count;};
  return {scene,parent,camera,light,flashlight,canvas,lightCount};
}
test('flashlight borrows one existing light and keeps cookie/light count stable when toggled',()=>{
  const f=fixture();try{const map=f.light.map;assert.equal(f.lightCount(),1);assert.equal(f.canvas.image.data[0],255);
    f.flashlight.setActive(true);assert.equal(f.light.intensity,0);f.flashlight.toggle();f.flashlight.update(.016);
    assert.equal(f.lightCount(),1);assert.equal(f.light.castShadow,false);assert.equal(f.light.map,map);assert.equal(f.light.intensity,75);
    f.flashlight.toggle();assert.equal(f.light.intensity,0);assert.equal(f.light.visible,true);assert.equal(f.light.map,map);
    assert.equal(f.flashlight.diagnostics.additionalLights,0);assert.equal(f.flashlight.diagnostics.cookieMapCountStable,true);
  }finally{f.flashlight.dispose();}
});
test('leaving the chapter restores light and target pose, photometry and hierarchy',()=>{
  const f=fixture();const p=f.light.position.clone(),target=f.light.target.position.clone(),color=f.light.color.clone();
  f.light.matrixAutoUpdate=false;f.light.matrixWorldAutoUpdate=false;
  try{f.flashlight.setEnabled(true);f.flashlight.setActive(true);f.camera.position.x+=3;f.camera.rotation.y=.8;for(let i=0;i<20;i++)f.flashlight.update(.05);
    assert.notDeepEqual(f.light.position.toArray(),p.toArray());f.flashlight.setActive(false);
    assert.deepEqual(f.light.position.toArray(),p.toArray());assert.deepEqual(f.light.target.position.toArray(),target.toArray());assert.equal(f.light.parent,f.parent);assert.equal(f.light.target.parent,f.parent);
    assert.equal(f.light.intensity,24);assert.equal(f.light.distance,10);assert.equal(f.light.angle,.8);assert.equal(f.light.penumbra,.7);assert.equal(f.light.color.getHex(),color.getHex());
    assert.equal(f.light.matrixAutoUpdate,false);assert.equal(f.light.matrixWorldAutoUpdate,false);assert.equal(f.canvas.image.data[0],255);
    f.flashlight.reset();assert.equal(f.flashlight.enabled,false);assert.equal(f.flashlight.active,false);
  }finally{f.flashlight.dispose();}assert.equal(f.light.map,null);
});
test('aim follows world camera coordinates smoothly without adding a shake cycle',()=>{
  const f=fixture();try{f.flashlight.setActive(true);f.flashlight.setEnabled(true);const origin=f.light.getWorldPosition(new THREE.Vector3()),eye=f.camera.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(origin.distanceTo(eye)-Math.sqrt(.18**2+.15**2+.07**2))<1e-9);
    const before=f.light.target.getWorldPosition(new THREE.Vector3()).sub(origin).normalize();f.camera.rotation.y=1.3;f.flashlight.update(.016);
    const next=f.light.target.getWorldPosition(new THREE.Vector3()).sub(f.light.getWorldPosition(new THREE.Vector3())).normalize();assert.ok(before.angleTo(next)<.6);
    for(let i=0;i<200;i++)f.flashlight.update(.05);const settled=f.light.position.clone();for(let i=0;i<10;i++)f.flashlight.update(.05);assert.ok(settled.distanceTo(f.light.position)<1e-9);
  }finally{f.flashlight.dispose();}
});
test('cookie has a soft asymmetric falloff and restores an existing source map',()=>{
  assert.ok(flashlightCookieIntensity(.5,.5)>.95);assert.ok(flashlightCookieIntensity(.95,.5)<.15);assert.equal(flashlightCookieIntensity(0,0),0);
  assert.ok(Math.abs(flashlightCookieIntensity(.2,.5)-flashlightCookieIntensity(.8,.5))>.005);
  assert.ok(Math.abs(flashlightCookieIntensity(.900,.5)-flashlightCookieIntensity(.901,.5))<.01);
  const original=new THREE.Texture(),f=fixture({originalMap:original});try{assert.equal(f.light.map,original);f.flashlight.setActive(true);assert.notEqual(f.light.map,original);f.flashlight.setActive(false);assert.equal(f.light.map,original);}finally{f.flashlight.dispose();}assert.equal(f.light.map,original);
});
