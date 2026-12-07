import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {optimizeModelTextures,releaseUnusedResources} from '../v35/shared/resources.js';

register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');

function canvasFixture(t){
  const previous=globalThis.OffscreenCanvas,created=[],draws=[];
  globalThis.OffscreenCanvas=class{
    constructor(width,height){this.width=width;this.height=height;created.push(this);}
    getContext(){return {drawImage(...args){if(args[0].broken)throw Error('Undecodable image');draws.push(args);}};}
  };
  t.after(()=>{if(previous===undefined)delete globalThis.OffscreenCanvas;else globalThis.OffscreenCanvas=previous;});
  return {created,draws};
}
const rootFor=material=>new THREE.Mesh(new THREE.BoxGeometry(),material);

test('Model image budget shares one canvas across texture clones and retains sampler/color/UV settings',t=>{
  const canvas=canvasFixture(t),image={width:4096,height:2048};
  const texture=new THREE.Texture(image);texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=false;
  texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.MirroredRepeatWrapping;texture.repeat.set(3,5);texture.offset.set(.2,.3);
  const clone=texture.clone(),material=new THREE.MeshStandardMaterial({map:texture,normalMap:clone});
  const root=rootFor(material),before={colorSpace:texture.colorSpace,flipY:texture.flipY,wrapS:texture.wrapS,wrapT:texture.wrapT,minFilter:texture.minFilter};
  const report=optimizeModelTextures(root);
  assert.equal(canvas.created.length,1);assert.equal(canvas.draws.length,1);assert.equal(report.resizedImages,1);assert.equal(report.cacheHits,1);assert.equal(report.resizedTextures,2);
  assert.equal(texture.image,clone.image);assert.equal(texture.image.width,2048);assert.equal(texture.image.height,1024);
  assert.equal(canvas.draws[0][0],image);assert.equal(image.width,4096,'Original decoded source is not edited');
  for(const [key,value] of Object.entries(before))assert.equal(texture[key],value);
  assert.deepEqual(texture.repeat.toArray(),[3,5]);assert.deepEqual(texture.offset.toArray(),[.2,.3]);
  assert.ok(report.afterEstimatedMiB<report.beforeEstimatedMiB*.26);assert.ok(texture.version>0);
  const second=optimizeModelTextures(root);assert.equal(second.resizedTextures,0);assert.equal(canvas.created.length,1,'Repeated optimization is a no-op');
});

test('Independent source wrappers reuse resized images across model calls and respect an explicit 1k budget',t=>{
  const canvas=canvasFixture(t),image={width:8192,height:4096};
  const first=new THREE.Texture(image),second=new THREE.Texture(image);
  const a=optimizeModelTextures(rootFor(new THREE.MeshBasicMaterial({map:first})),{maxSize:1024});
  const b=optimizeModelTextures(rootFor(new THREE.MeshBasicMaterial({map:second})),{maxSize:1024});
  assert.equal(a.resizedImages,1);assert.equal(b.cacheHits,1);assert.equal(canvas.created.length,1);assert.equal(first.image,second.image);
  assert.equal(first.image.width,1024);assert.equal(first.image.height,512);
});

test('Live render targets, videos, raw data and failed images remain intact',t=>{
  const canvas=canvasFixture(t),video=new THREE.Texture({width:4096,height:4096}),target=new THREE.Texture({width:4096,height:4096});
  video.isVideoTexture=true;target.isRenderTargetTexture=true;
  const data=new THREE.DataTexture(new Uint8Array(4),4096,4096),brokenImage={width:4096,height:4096,broken:true},broken=new THREE.Texture(brokenImage);
  const shader=new THREE.ShaderMaterial({uniforms:{video:{value:video},targets:{value:[target,data,broken]}}});
  const report=optimizeModelTextures(rootFor(shader));
  assert.equal(report.textures,4);assert.equal(report.resizedTextures,0);assert.equal(report.skipped,4);assert.equal(report.errors.length,1);
  assert.equal(broken.image,brokenImage);assert.equal(video.image.width,4096);assert.equal(target.image.width,4096);assert.equal(canvas.draws.length,0);
});

test('Cleanup protects shared resources even on hidden live objects and disposes only retired resources',()=>{
  const sharedTexture=new THREE.Texture({width:16,height:16}),retiredTexture=new THREE.Texture({width:16,height:16}),unseenTexture=new THREE.Texture({width:16,height:16});
  const sharedGeometry=new THREE.BoxGeometry(),retiredGeometry=new THREE.BoxGeometry();
  const sharedMaterial=new THREE.MeshBasicMaterial({map:sharedTexture});
  const retiredMaterial=new THREE.ShaderMaterial({uniforms:{keep:{value:sharedTexture},discard:{value:[retiredTexture]}}});
  const retired=new THREE.Group();retired.add(new THREE.Mesh(sharedGeometry,sharedMaterial),new THREE.Mesh(retiredGeometry,retiredMaterial));
  const kept=new THREE.Mesh(sharedGeometry,sharedMaterial);kept.visible=false;
  const disposed=[];for(const [name,resource] of Object.entries({sharedTexture,retiredTexture,unseenTexture,sharedGeometry,retiredGeometry,sharedMaterial,retiredMaterial}))resource.addEventListener('dispose',()=>disposed.push(name));
  const report=releaseUnusedResources(retired,{keepRoots:[kept]});
  assert.deepEqual(disposed.sort(),['retiredGeometry','retiredMaterial','retiredTexture']);
  assert.equal(report.disposedGeometries,1);assert.equal(report.disposedMaterials,1);assert.equal(report.disposedTextures,1);
  assert.equal(report.protectedGeometries,1);assert.equal(report.protectedMaterials,1);assert.equal(report.protectedTextures,1);
  assert.equal(retired.children.length,2,'Resource cleanup does not detach scene objects');
  assert.equal(kept.visible,false,'Hidden objects remain valid protection roots');
});

test('Cleanup leaves render-target textures to their owner and handles explicit empty scopes safely',()=>{
  const target=new THREE.Texture();target.isRenderTargetTexture=true;let disposed=false;target.addEventListener('dispose',()=>disposed=true);
  const report=releaseUnusedResources([target]);assert.equal(report.protectedTextures,1);assert.equal(disposed,false);
  const empty=releaseUnusedResources(null);assert.equal(empty.disposedTextures,0);assert.equal(empty.disposedMaterials,0);assert.equal(empty.disposedGeometries,0);
});
