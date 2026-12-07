import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createVideoFeeds,resolveVideoURL}=await import('../v40/shared/video.js');
const {createCCTV}=await import('../v40/chapter03/cctv.js');
const flush=()=>new Promise(resolve=>setImmediate(resolve));

class FakeVideo extends EventTarget {
  constructor(){super();this.paused=true;this.ended=false;this.currentTime=0;this.duration=12;this.videoWidth=1280;this.videoHeight=720;this.readyState=0;this.HAVE_CURRENT_DATA=2;this.playCalls=0;this.pauseCalls=0;this.removed=false;}
  setAttribute(name,value){this[name+'Attribute']=value;}
  set src(value){this._src=value;this.corsAtSourceAssignment=this.crossOrigin;}
  get src(){return this._src;}
  removeAttribute(name){if(name==='src')this._src='';}
  load(){if(!this._src){this.readyState=0;this.paused=true;}}
  play(){this.playCalls++;if(this.rejectPlay)return Promise.reject(Object.assign(new Error('Autoplay blocked'),{name:'NotAllowedError'}));this.paused=false;this.readyState=2;this.dispatchEvent(new Event('loadeddata'));this.dispatchEvent(new Event('playing'));return Promise.resolve();}
  pause(){this.paused=true;this.pauseCalls++;}
  remove(){this.removed=true;}
  getVideoPlaybackQuality(){return {totalVideoFrames:Math.floor(this.currentTime*15)};}
}
function fixture({maxActive=1,empty=false,makeVideo=null}={}){
  const videos=[];const manifest={baseURL:'https://game.example/v40/media/manifest.json',feeds:[
    {id:'049',url:empty?'':'./049.mp4',loop:true},{id:'047',url:empty?'':'https://media.example/047.mp4',loop:false},
    {id:'048',url:''},{id:'feeding',url:''}]};
  const pool=createVideoFeeds({manifest,maxActive,createElement:()=>{const video=makeVideo?.()||new FakeVideo();videos.push(video);return video;}});
  return {pool,videos};
}

test('external video URLs reject script/data/file protocols and resolve manifest-relative or blob media',()=>{
  assert.equal(resolveVideoURL('./047.mp4','https://game.example/v40/media/manifest.json'),'https://game.example/v40/media/047.mp4');
  assert.equal(resolveVideoURL('blob:https://game.example/123'),'blob:https://game.example/123');
  assert.equal(resolveVideoURL('  '),'');
  for(const url of ['javascript:alert(1)','data:video/mp4;base64,AA==','file:///C:/video.mp4','https://host/x\n.mp4'])assert.throws(()=>resolveVideoURL(url),/URL|characters/);
});

test('empty review feeds allocate zero decoders and one active-feed budget pauses before switching',async()=>{
  const empty=fixture({empty:true});empty.pool.setVisible(['049','047','feeding']);empty.pool.update();assert.equal(empty.videos.length,0);assert.equal(empty.pool.diagnostics.activeDecoders,0);empty.pool.dispose();
  const f=fixture();try{
    assert.equal(f.videos.length,0);f.pool.setVisible(['049','047']);await flush();
    assert.equal(f.videos.length,1);assert.equal(f.pool.diagnostics.activeDecoders,1);assert.equal(f.pool.getVideoElement('047'),null);
    const first=f.videos[0];assert.equal(first.corsAtSourceAssignment,'anonymous');assert.equal(first.muted,true);assert.equal(first.playsInline,true);
    assert.equal(f.pool.getTexture('049').isVideoTexture,true);assert.equal(f.pool.getTexture('049').generateMipmaps,false);
    f.pool.setVisible(['047','049']);await flush();assert.equal(first.paused,true);assert.equal(f.videos.length,2);assert.equal(f.pool.diagnostics.activeDecoders,1);assert.equal(f.videos[1].loop,false);
    f.pool.setVisible([]);assert.ok(f.videos.every(video=>video.paused));assert.equal(f.pool.diagnostics.activeDecoders,0);
  }finally{f.pool.dispose();}assert.ok(f.videos.every(video=>video.removed));
});

test('explicit pause persists across updates and channel revisit until explicit play',async()=>{
  const f=fixture();try{
    f.pool.setVisible(['049']);await flush();const video=f.pool.getVideoElement('049');f.pool.pause('049');
    for(let i=0;i<300;i++){f.pool.setVisible(['049']);f.pool.update();}
    f.pool.setVisible(['047']);f.pool.setVisible(['049']);await flush();
    assert.equal(video.paused,true);assert.equal(f.pool.getStatus('049').requestedPlaying,false);assert.equal(video.playCalls,1);
    assert.ok(f.pool.getTexture('049'));f.pool.play('049');await flush();assert.equal(video.paused,false);assert.equal(video.playCalls,2);
    f.pool.toggle('049');assert.equal(video.paused,true);f.pool.toggle('049');await flush();assert.equal(video.paused,false);
  }finally{f.pool.dispose();}
});

test('video errors and autoplay rejection return fallback and cannot reject the game update loop',async()=>{
  const f=fixture();try{
    f.pool.setVisible(['049']);await flush();const video=f.videos[0];video.error={code:4};video.dispatchEvent(new Event('error'));
    assert.equal(f.pool.getStatus('049').state,'error');assert.equal(f.pool.getTexture('049'),null);assert.equal(video.paused,true);
    assert.doesNotThrow(()=>{for(let i=0;i<100;i++)f.pool.update();});assert.equal(video.playCalls,1);
    f.pool.setSource('049','blob:https://game.example/review');await flush();assert.equal(f.pool.getStatus('049').hasFrame,true);assert.equal(video.removed,true);
  }finally{f.pool.dispose();}
  const blocked=fixture({makeVideo:()=>{const video=new FakeVideo();video.rejectPlay=true;return video;}});
  try{blocked.pool.setVisible(['049']);await flush();assert.equal(blocked.pool.getStatus('049').state,'blocked');assert.equal(blocked.pool.getTexture('049'),null);blocked.pool.update();assert.equal(blocked.videos[0].playCalls,1);}finally{blocked.pool.dispose();}
});

test('background document visibility pauses all decoding and CORS validation failure leaves no video texture',async()=>{
  const previous=globalThis.document,documentStub=new EventTarget();documentStub.hidden=false;documentStub.baseURI='https://game.example/';
  let tainted=false;documentStub.createElement=()=>({width:0,height:0,getContext:()=>({drawImage(){},getImageData(){if(tainted)throw Object.assign(new Error('Tainted canvas'),{name:'SecurityError'});return {data:new Uint8Array(4)};}})});
  globalThis.document=documentStub;const f=fixture();
  try{
    f.pool.setVisible(['049']);await flush();assert.equal(f.pool.diagnostics.activeDecoders,1);
    documentStub.hidden=true;documentStub.dispatchEvent(new Event('visibilitychange'));assert.equal(f.pool.diagnostics.activeDecoders,0);
    documentStub.hidden=false;documentStub.dispatchEvent(new Event('visibilitychange'));await flush();assert.equal(f.pool.diagnostics.activeDecoders,1);
    tainted=true;f.pool.setVisible(['047']);await flush();assert.equal(f.pool.getStatus('047').state,'error');assert.equal(f.pool.getTexture('047'),null);assert.equal(f.pool.diagnostics.activeDecoders,0);
  }finally{f.pool.dispose();if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('decoder cap can be two but never exceeds two; invalid source replacement leaves old source intact',async()=>{
  const f=fixture({maxActive:9});try{f.pool.setVisible(['049','047']);await flush();assert.equal(f.pool.diagnostics.maxActive,2);assert.equal(f.pool.diagnostics.activeDecoders,2);
    const previous=f.pool.getVideoElement('049');assert.throws(()=>f.pool.setSource('049','javascript:alert(1)'));
    assert.equal(f.pool.getVideoElement('049'),previous);assert.equal(previous.paused,false);
  }finally{f.pool.dispose();}
});

test('CCTV empty-video fallback reuses one render target and unchanged scene capture; local effects restore cleanly',async()=>{
  const scene=new THREE.Scene(),mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial()),original=mesh.material;
  scene.add(mesh);let current=null,renders=0;
  const renderer={autoClear:true,shadowMap:{autoUpdate:true,needsUpdate:false},getRenderTarget:()=>current,setRenderTarget:value=>{current=value;},
    getViewport:v=>v.set(0,0,1920,1080),getScissor:v=>v.set(0,0,1920,1080),getScissorTest:()=>false,setViewport(){},setScissor(){},setScissorTest(){},clear(){},render(){renders++;}};
  const cctv=createCCTV({renderer,scene,screenMeshes:[mesh],mediaManifest:{feeds:[{id:'049',url:''},{id:'047',url:''},{id:'048',url:''},{id:'archive049',url:''},{id:'feeding',url:''}]}});
  try{
    await cctv.prepare();assert.equal(renders,4);for(let i=0;i<600;i++)cctv.update(1/60,{active:true,viewing:true});
    assert.equal(renders,5);assert.equal(cctv.diagnostics.video.videoElements,0);assert.equal(cctv.diagnostics.renderTargets,1);assert.equal(mesh.material.map,cctv.target.texture);
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader};mesh.material.onBeforeCompile(shader);
    assert.ok(shader.fragmentShader.includes('cctvNoise'));assert.ok(shader.uniforms.uCCTVOverlay);assert.ok(shader.vertexShader.includes('cctvUv'));
    assert.equal(shader.uniforms.uCCTVFrameRect.value.w,9/16);assert.ok(shader.fragmentShader.includes('cctvInFrame'));
    cctv.setFeed('047');for(let i=0;i<100;i++)cctv.update(1/60,{active:true,viewing:true});assert.equal(renders,5);
    cctv.update(1/60,{active:false});cctv.videoFeeds.setVisible(['feeding']);
    for(let i=0;i<100;i++)cctv.update(1/60,{active:false});
    assert.deepEqual(cctv.videoFeeds.diagnostics.visibleIds,['feeding'],'inactive CCTV must not pause the CH04 pool owner every frame');
    cctv.release();assert.equal(cctv.diagnostics.video.activeDecoders,0);assert.equal(cctv.diagnostics.renderTargets,0);
  }finally{cctv.dispose();}assert.equal(mesh.material,original);assert.equal(mesh.geometry.attributes.cctvUv,undefined);
});
