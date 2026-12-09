import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createFlashlight,flashlightCookieIntensity,flashlightIntensityAtDistance,estimateFocusDistance,FLASHLIGHT_PROFILE}=await import('../v70/shared/flashlight.js');

function fixture({originalMap=null}={}){
  const scene=new THREE.Scene(),parent=new THREE.Group(),camera=new THREE.PerspectiveCamera(56,1,.1,100),light=new THREE.SpotLight('#a8c6e2',24,10,.8,.7,2);
  parent.position.set(1,2,3);parent.rotation.y=.3;scene.add(parent,camera);parent.add(light,light.target);light.name='facility_window_spill';light.position.set(0,3,8);light.target.position.set(0,.8,3.3);light.map=originalMap;
  camera.position.set(.2,1.6,-21);scene.updateMatrixWorld(true);
  const canvas={width:0,height:0,image:null,getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>canvas.image=image};}};
  const flashlight=createFlashlight({scene,camera,light,canvasFactory:()=>canvas});
  const lightCount=()=>{let count=0;scene.traverse(o=>{if(o.isLight)count++;});return count;};
  return {scene,parent,camera,light,flashlight,canvas,lightCount};
}
test('V70 flashlight borrows one existing light and keeps cookie/light count stable when toggled',()=>{
  const f=fixture();try{const map=f.light.map;assert.equal(f.lightCount(),1);assert.equal(f.canvas.image.data[0],255);
    f.flashlight.setActive(true);assert.equal(f.light.intensity,0);f.flashlight.toggle();f.flashlight.update(.016);
    assert.equal(f.lightCount(),1);assert.equal(f.light.castShadow,false);assert.equal(f.light.map,map);assert.equal(f.light.intensity,FLASHLIGHT_PROFILE.intensity);
    f.flashlight.toggle();assert.equal(f.light.intensity,0);assert.equal(f.light.visible,true);assert.equal(f.light.map,map);
    assert.equal(f.flashlight.diagnostics.additionalLights,0);assert.equal(f.flashlight.diagnostics.cookieMapCountStable,true);
  }finally{f.flashlight.dispose();}
});
test('V70 leaving the chapter restores light and target pose, photometry and hierarchy',()=>{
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
test('V70 aim follows world camera coordinates smoothly without adding a shake cycle',()=>{
  const f=fixture();try{f.flashlight.setActive(true);f.flashlight.setEnabled(true);const origin=f.light.getWorldPosition(new THREE.Vector3()),eye=f.camera.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(origin.distanceTo(eye)-Math.sqrt(.22**2+.16**2+.10**2))<1e-9);
    const before=f.light.target.getWorldPosition(new THREE.Vector3()).sub(origin).normalize();f.camera.rotation.y=1.3;f.flashlight.update(.016);
    const next=f.light.target.getWorldPosition(new THREE.Vector3()).sub(f.light.getWorldPosition(new THREE.Vector3())).normalize();assert.ok(before.angleTo(next)<.6);
    for(let i=0;i<200;i++)f.flashlight.update(.05);const settled=f.light.position.clone();for(let i=0;i<10;i++)f.flashlight.update(.05);assert.ok(settled.distanceTo(f.light.position)<1e-9);
  }finally{f.flashlight.dispose();}
});
test('V70 cookie has a soft asymmetric falloff and restores an existing source map',()=>{
  assert.ok(flashlightCookieIntensity(.5,.5)>.55&&flashlightCookieIntensity(.5,.5)<.63);assert.ok(flashlightCookieIntensity(.95,.5)<.15);assert.equal(flashlightCookieIntensity(0,0),0);
  assert.ok(Math.abs(flashlightCookieIntensity(.2,.5)-flashlightCookieIntensity(.8,.5))>.005);
  assert.ok(Math.abs(flashlightCookieIntensity(.900,.5)-flashlightCookieIntensity(.901,.5))<.01);
  const original=new THREE.Texture(),f=fixture({originalMap:original});try{assert.equal(f.light.map,original);f.flashlight.setActive(true);assert.notEqual(f.light.map,original);f.flashlight.setActive(false);assert.equal(f.light.map,original);}finally{f.flashlight.dispose();}assert.equal(f.light.map,original);
});


test('V70 near-surface candlepower offsets inverse-square growth without changing PBR radiance',()=>{
  const reference=flashlightIntensityAtDistance(1.15)/(1.15**2);
  for(const distance of [.15,.25,.4,.7,1,1.15])assert.ok(Math.abs(flashlightIntensityAtDistance(distance)/(distance**2)-reference)<1e-10);
  assert.equal(flashlightIntensityAtDistance(3),9);
  assert.equal(flashlightIntensityAtDistance(Infinity),9);
  assert.equal(flashlightIntensityAtDistance(NaN),9);
  assert.equal(flashlightIntensityAtDistance(-1),9);
  assert.ok(flashlightIntensityAtDistance(.25)<.5);
  assert.equal(flashlightIntensityAtDistance(3,130),16,'Invalid legacy power cannot restore a 130-candela beam');
  for(let y=0;y<=100;y++)for(let x=0;x<=100;x++)assert.ok(flashlightCookieIntensity(x/100,y/100)<=.63);
});

test('V70 close distance dims before rendering and far recovery is gradual without raycasts',()=>{
  const f=fixture();try{
    f.flashlight.setActive(true);f.flashlight.setEnabled(true);assert.equal(f.light.intensity,9);
    f.flashlight.setFocusDistance(.3);const close=f.light.intensity;
    assert.ok(close<.7);f.flashlight.update(.016);assert.equal(f.light.intensity,close);
    f.flashlight.setFocusDistance(Infinity);assert.equal(f.light.intensity,close,'A far miss cannot pop brightness in the same frame');
    f.flashlight.update(.016);assert.ok(f.light.intensity>close&&f.light.intensity<close+1);
    for(let n=0;n<80;n++)f.flashlight.update(.05);assert.ok(Math.abs(f.light.intensity-9)<.001);
    assert.equal(f.flashlight.diagnostics.raycastsPerFrame,0);assert.equal(f.flashlight.diagnostics.materialShaderModified,false);
    f.flashlight.setFocusDistance(.3);f.flashlight.setEnabled(false);assert.equal(f.light.intensity,0);f.flashlight.setEnabled(true);assert.ok(f.light.intensity<.7);
    f.flashlight.reset();f.flashlight.setActive(true);f.flashlight.setEnabled(true);assert.equal(f.light.intensity,9);
  }finally{f.flashlight.dispose();}
});

test('V70 beam keeps source normals, material shader and scene exposure independent',()=>{
  const f=fixture(),material=new THREE.MeshStandardMaterial({color:'#b6afa2',roughness:.9,metalness:0});
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(.5,.8,.4),material);f.scene.add(mesh);const originalHook=material.onBeforeCompile,originalColor=material.color.clone();f.scene.environmentIntensity=.065;
  try{
    f.flashlight.setActive(true);f.flashlight.setEnabled(true);f.flashlight.setFocusDistance(.4);f.flashlight.update(.05);
    assert.equal(material.onBeforeCompile,originalHook);assert.equal(material.color.getHex(),originalColor.getHex());assert.equal(material.roughness,.9);
    assert.equal(f.scene.environmentIntensity,.065);assert.equal(f.light.castShadow,false);assert.equal(f.lightCount(),1);
    assert.equal(f.flashlight.diagnostics.exposureModified,false);assert.equal(f.flashlight.diagnostics.additionalLights,0);
  }finally{f.flashlight.dispose();mesh.geometry.dispose();material.dispose();}
});


test('V70 focus estimator follows the beam into a wall corner and ignores nearby side walls',()=>{
  const eye=new THREE.Vector3(0,1.6,0),forward=new THREE.Vector3(0,0,-1);
  const front={minX:-2,maxX:2,minY:0,maxY:3,minZ:-1,maxZ:-.8};
  const side={minX:.2,maxX:.3,minY:0,maxY:3,minZ:-3,maxZ:2};
  assert.ok(Math.abs(estimateFocusDistance(eye,forward,[front,side])-.8)<1e-12);
  assert.equal(estimateFocusDistance(eye,forward,[side]),Infinity,'Near side wall is not a forward hit');
  const corner={minX:.5,maxX:1,minY:0,maxY:3,minZ:-1,maxZ:-.5};
  assert.ok(Math.abs(estimateFocusDistance(eye,[1,0,-1],[corner])-Math.SQRT1_2)<1e-12);
  assert.equal(estimateFocusDistance(eye,[0,0,-2],[front]),.8,'Input direction need not be normalized');
});

test('V70 focus estimator clears far space, excludes open doors and honors vertical bounds',()=>{
  const eye=[0,1.6,0],forward=[0,0,-1],door={minX:-1,maxX:1,minY:0,maxY:2,minZ:-.5,maxZ:-.4,disabled:false};
  assert.equal(estimateFocusDistance(eye,forward,[door]),.4);door.disabled=true;
  assert.equal(estimateFocusDistance(eye,forward,[door]),Infinity,'Open door no longer reduces flashlight power');
  const far={minX:-2,maxX:2,minZ:-3,maxZ:-2},low={minX:-1,maxX:1,minY:0,maxY:.8,minZ:-.8,maxZ:-.6};
  assert.equal(estimateFocusDistance(eye,forward,[far,low]),Infinity);
  assert.ok(estimateFocusDistance(eye,[0,-1,-1],[low])<1.15,'Downward beam can hit the low prop');
  const box=new THREE.Box3(new THREE.Vector3(-1,1,-1),new THREE.Vector3(1,2,-.7));
  assert.equal(estimateFocusDistance(eye,forward,[box]),.7);
});

test('V70 focus estimator uses actor spheres only on beam and returns finite safe near values',()=>{
  const eye=Object.freeze([0,1.6,0]),forward=Object.freeze([0,0,-1]);
  const actor=Object.freeze({center:Object.freeze([0,1.6,-1.1]),radius:.3});
  assert.ok(Math.abs(estimateFocusDistance(eye,forward,null,[actor])-.8)<1e-12);
  assert.equal(estimateFocusDistance(eye,forward,null,[{center:[.6,1.6,-.5],radius:.2}]),Infinity);
  assert.equal(estimateFocusDistance(eye,forward,null,[{center:[0,2.5,-.5],radius:.3}]),Infinity);
  assert.equal(estimateFocusDistance(eye,forward,null,[{...actor,visible:false}]),Infinity);
  assert.equal(estimateFocusDistance(eye,forward,null,[{...actor,disabled:true}]),Infinity);
  assert.equal(estimateFocusDistance(eye,forward,null,[{position:[0,1.6,-.25],radius:.2}]),.3);
  assert.equal(estimateFocusDistance(eye,[NaN,0,-1],null,[actor]),Infinity);
  assert.equal(estimateFocusDistance(eye,[0,0,0],null,[actor]),Infinity);
  assert.equal(estimateFocusDistance(eye,forward,[{minX:NaN}],null),Infinity);
});
