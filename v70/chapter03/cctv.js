import * as THREE from 'room-module-2';
import { createVideoFeeds, loadVideoManifest } from '../shared/video.js';

export const CCTV_FEEDS = Object.freeze([
  {id:'049',title:'049',stamp:'2026.12.07 06:49:18',status:'●',position:[1.3,2.18,1.2],target:[-.3,.82,4.3]},
  {id:'047',title:'047',stamp:'2026.12.07 06:49:18',status:'●',position:[1.18,2.08,5.16],target:[-.8,.82,2.48]},
  {id:'048',title:'048',stamp:'2026.12.07 06:49:18',status:'●',position:[-1.25,2.13,5.15],target:[.65,.83,1.7]},
  {id:'archive049',fov:49,title:'049',stamp:'2026.12.06 23:17:08',status:'●',position:[1.3,2.18,1.2],target:[.8,.72,4.3]},
]);

// One selected native surveillance shot at at most 6 Hz. Secondary monitors
// retain their startup atlas; no extra per-screen scene, render target or
// gameplay pixel readback. External video remains an optional override.
export function createCCTV({renderer,scene,screens=[],screenMeshes=[],beforeCapture=null,onCapture=null,
  mediaManifest=null,maxActiveVideos=1,onVideoChange=null}={}){
  if(!renderer || !scene)throw new Error('CCTV requires the existing renderer and scene');
  const displays=screens.length?screens:screenMeshes.map((mesh,i)=>({mesh,id:CCTV_FEEDS[i%4].id,feed:CCTV_FEEDS[i%4].id,primary:i===0}));
  const camera=new THREE.PerspectiveCamera(68,512/288,.05,18);camera.name='single_cctv_capture_camera';
  const target=new THREE.WebGLRenderTarget(512,288,{depthBuffer:true,stencilBuffer:false,generateMipmaps:false,
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:THREE.UnsignedByteType});
  target.texture.name='single_512x288_cctv';target.texture.colorSpace=THREE.SRGBColorSpace;
  let canvas=null,context=null,stillTexture;
  if(typeof document!=='undefined'){
    canvas=document.createElement('canvas');canvas.width=1024;canvas.height=576;context=canvas.getContext('2d');
    context.fillStyle='#07130f';context.fillRect(0,0,canvas.width,canvas.height);stillTexture=new THREE.CanvasTexture(canvas);
  }else{stillTexture=new THREE.DataTexture(new Uint8Array([7,19,15,255]),1,1);stillTexture.needsUpdate=true;}
  stillTexture.name='cctv_four_feed_still_atlas';stillTexture.colorSpace=THREE.SRGBColorSpace;
  stillTexture.generateMipmaps=false;stillTexture.minFilter=THREE.LinearFilter;stillTexture.magFilter=THREE.LinearFilter;
  const originals=new Map(displays.map(display=>[display.mesh,{uv:display.mesh.geometry.attributes.uv.array.slice(),map:display.mesh.material.map,color:display.mesh.material.color.clone(),
    material:display.mesh.material,cctvUV:display.mesh.geometry.attributes.cctvUv||null}]));
  const manifestURL=new URL('../media/manifest.json',import.meta.url);
  const videoFeeds=createVideoFeeds({manifest:mediaManifest||{feeds:[...CCTV_FEEDS.map(feed=>({id:feed.id,url:'',loop:true})),{id:'feeding',url:''},{id:'conditioning',url:''}]},
    maxActive:maxActiveVideos,onChange:onVideoChange});
  const monitorTime={value:0},overlays=new Map(),screenEffects=new Map();
  let osdSecond=-1,mediaPrepared=!!mediaManifest,mediaError=null,wasVideoOwner=false;
  function makeOverlay(id){
    let overlayCanvas=null,overlayContext=null,texture;
    if(typeof document!=='undefined'){
      overlayCanvas=document.createElement('canvas');overlayCanvas.width=512;overlayCanvas.height=288;
      overlayContext=overlayCanvas.getContext('2d');texture=new THREE.CanvasTexture(overlayCanvas);
    }else{texture=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1);texture.needsUpdate=true;}
    texture.name='cctv_local_osd_'+id;texture.generateMipmaps=false;texture.minFilter=texture.magFilter=THREE.LinearFilter;
    const overlay={canvas:overlayCanvas,context:overlayContext,texture};overlays.set(id,overlay);return overlay;
  }
  for(const feed of CCTV_FEEDS)makeOverlay(feed.id);
  for(const display of displays){
    const material=display.mesh.material.clone();display.mesh.material=material;
    display.mesh.geometry.setAttribute('cctvUv',new THREE.Float32BufferAttribute(originals.get(display.mesh).uv.slice(),2));
    const osd={value:overlays.get(display.primary?'049':display.feed||display.id)?.texture||overlays.get('049').texture};
    const mapRect={value:new THREE.Vector4(0,0,1,1)},frameRect={value:new THREE.Vector4(0,0,1,1)};
    const screenAspect=(display.mesh.geometry.parameters?.width||16)/(display.mesh.geometry.parameters?.height||9);
    screenEffects.set(display,{material,osd,mapRect,frameRect,screenAspect});
    material.onBeforeCompile=shader=>{
      shader.uniforms.uCCTVTime=monitorTime;shader.uniforms.uCCTVOverlay=osd;
      shader.uniforms.uCCTVMapRect=mapRect;shader.uniforms.uCCTVFrameRect=frameRect;
      shader.vertexShader='attribute vec2 cctvUv;\nvarying vec2 vCCTVLocalUV;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvCCTVLocalUV=cctvUv;');
      shader.fragmentShader='uniform float uCCTVTime;\nuniform sampler2D uCCTVOverlay;\nuniform vec4 uCCTVMapRect;\nuniform vec4 uCCTVFrameRect;\nvarying vec2 vCCTVLocalUV;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 cctvFrameUV=(vCCTVLocalUV-uCCTVFrameRect.xy)/uCCTVFrameRect.zw;
        float cctvInFrame=step(0.0,cctvFrameUV.x)*step(cctvFrameUV.x,1.0)*step(0.0,cctvFrameUV.y)*step(cctvFrameUV.y,1.0);
        ${THREE.ShaderChunk.map_fragment.replaceAll('vMapUv','(uCCTVMapRect.xy+clamp(cctvFrameUV,0.0,1.0)*uCCTVMapRect.zw)')}
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float cctvNoise=fract(sin(dot(floor(vCCTVLocalUV*vec2(512.0,288.0)),vec2(12.9898,78.233))+floor(uCCTVTime*12.0))*43758.5453)-0.5;
        float cctvScan=sin(vCCTVLocalUV.y*288.0*3.14159265)*0.014;
        outgoingLight=max(vec3(0.0),outgoingLight*cctvInFrame*(0.985+cctvScan)+cctvNoise*0.012);
        vec4 cctvOSD=texture2D(uCCTVOverlay,vCCTVLocalUV);
        outgoingLight=mix(outgoingLight,cctvOSD.rgb,cctvOSD.a);
        #include <opaque_fragment>
      `);
    };
    material.customProgramCacheKey=()=> 'hf-v40-local-cctv-grain-osd';
  }
  const snapshots=new Map(),scratchViewport=new THREE.Vector4(),scratchScissor=new THREE.Vector4();
  let selected='049',prepared=false,preparing=false,disposed=false,released=false,wasViewing=false,budget=1/6,refreshPending=true;
  const nativePlayback=new Map(CCTV_FEEDS.map(feed=>[feed.id,{time:0,playing:true}]));
  const nativeState=id=>nativePlayback.get(canonical(id));
  const hasExternal=id=>!!videoFeeds.getStatus(id)?.sourceConfigured;
  const nativeStatus=id=>({id:canonical(id),native:true,sourceConfigured:false,hasFrame:prepared,currentTime:nativeState(id).time,playing:nativeState(id).playing,requestedPlaying:nativeState(id).playing,state:'built-in-3d'});
  const diagnostics={width:512,height:288,renderTargets:1,maxLiveHz:6,liveCaptures:0,bootCaptures:0,
    readbacks:0,recursiveScreensHidden:displays.length,active:false,viewing:false,lastCaptureMs:0,totalCaptureMs:0,
    refreshMode:'selected-native-shot-only-6hz',invalidations:0,unchangedFramesSkipped:0,
    colorBytes:512*288*4,stillAtlasBytes:1024*576*4,source:'Selected real 3D surveillance shot; static secondary monitors; optional MP4 override',
    video:videoFeeds.diagnostics,mediaManifest:manifestURL.href,mediaError:null,screenEffects:'Local monitor shader only: restrained grain, scanlines, 1Hz timestamp canvas.'};
  const canonical=id=>id==='own'?'049':id==='archive'?'archive049':CCTV_FEEDS.some(feed=>feed.id===id)?id:'049';
  const metadata=id=>CCTV_FEEDS.find(feed=>feed.id===canonical(id));
  const originalUV=display=>originals.get(display.mesh).uv;
  function setOSD(display,id){screenEffects.get(display).osd.value=overlays.get(canonical(id)).texture;}
  function fitFrame(effect,sourceAspect=512/288){
    const width=sourceAspect<effect.screenAspect?sourceAspect/effect.screenAspect:1;
    const height=sourceAspect>effect.screenAspect?effect.screenAspect/sourceAspect:1;
    effect.frameRect.value.set((1-width)/2,(1-height)/2,width,height);
  }
  function applyStatic(display,id){
    const effect=screenEffects.get(display),mapping='static:'+canonical(id);
    if(effect.mapping===mapping&&display.mesh.material.map===stillTexture){setOSD(display,id);return;}
    const index=CCTV_FEEDS.findIndex(feed=>feed.id===canonical(id)),column=index%2,row=Math.floor(index/2),uv=display.mesh.geometry.attributes.uv,original=originalUV(display);
    for(let i=0;i<uv.count;i++)uv.setXY(i,column*.5+.001+original[i*2]*.498,1-(row+1)*.5+.001+original[i*2+1]*.498);
    uv.needsUpdate=true;
    if(display.mesh.material.map!==stillTexture){display.mesh.material.map=stillTexture;display.mesh.material.needsUpdate=true;}
    display.mesh.material.color.set('#a8b6ab');setOSD(display,id);effect.mapping=mapping;
    effect.mapRect.value.set(column*.5+.001,1-(row+1)*.5+.001,.498,.498);fitFrame(effect);
  }
  function applyLive(display,texture=target.texture,id=selected){
    const effect=screenEffects.get(display);
    if(effect.mapping==='live'&&display.mesh.material.map===texture){setOSD(display,id);return;}
    const uv=display.mesh.geometry.attributes.uv;uv.array.set(originalUV(display));uv.needsUpdate=true;
    if(display.mesh.material.map!==texture){display.mesh.material.map=texture;display.mesh.material.needsUpdate=true;}
    display.mesh.material.color.set('#a8b6ab');setOSD(display,id);effect.mapping='live';
    effect.mapRect.value.set(0,0,1,1);fitFrame(effect,texture.isVideoTexture?(texture.image.videoWidth||16)/(texture.image.videoHeight||9):512/288);
  }
  function showStills(){for(const display of displays)applyStatic(display,display.primary?selected:display.feed||display.id);}
  function timestamp(feed,seconds=0){
    const configured=videoFeeds.getStatus(feed.id)?.startTimestamp;
    const stamp=typeof configured==='string'&&/^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}:\d{2}$/.test(configured)?configured:feed.stamp;
    const parts=stamp.match(/\d+/g).map(Number),date=new Date(Date.UTC(parts[0],parts[1]-1,parts[2],parts[3],parts[4],parts[5])+Math.floor(seconds)*1000);
    const pad=value=>String(value).padStart(2,'0');
    return date.getUTCFullYear()+'.'+pad(date.getUTCMonth()+1)+'.'+pad(date.getUTCDate())+' '+pad(date.getUTCHours())+':'+pad(date.getUTCMinutes())+':'+pad(date.getUTCSeconds());
  }
  function updateOSD(force=false){
    const second=Math.floor(monitorTime.value);if(!force&&second===osdSecond)return;osdSecond=second;
    for(const feed of CCTV_FEEDS){
      const overlay=overlays.get(feed.id),ctx=overlay.context;if(!ctx)continue;
      const media=videoFeeds.getStatus(feed.id),live=!!media?.hasFrame;
      const native=diagnostics.viewing&&selected===feed.id&&!hasExternal(feed.id);
      const stamp=timestamp(feed,live?media.currentTime:native?nativeState(feed.id).time:0),mode=live?(media.playing?'●':'Ⅱ'):native?(nativeState(feed.id).playing?'●':'Ⅱ'):'—';
      const signature=stamp+'|'+mode+'|'+(live&&media.playing?second%2:0);
      if(!force&&overlay.signature===signature)continue;overlay.signature=signature;
      ctx.clearRect(0,0,512,288);ctx.fillStyle='rgba(1,8,5,.62)';ctx.fillRect(0,0,512,27);ctx.fillRect(0,265,512,23);
      ctx.fillStyle='#a3b8a6';ctx.font='13px monospace';ctx.textBaseline='middle';ctx.textAlign='left';
      ctx.fillText(feed.id==='archive049'?'049':feed.id,12,14);
      ctx.textAlign='right';ctx.fillText(stamp,500,14);
      ctx.textAlign='left';ctx.fillText(mode,12,277);
      ctx.textAlign='right';ctx.fillText('▰ ▱ ▰',500,277);
      if((live&&media.playing||native&&nativeState(feed.id).playing)&&second%2===0){ctx.fillStyle='#b55642';ctx.fillRect(45,273,6,6);}
      overlay.texture.needsUpdate=true;
    }
  }
  const frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),screenPosition=new THREE.Vector3(),screenNormal=new THREE.Vector3(),toEye=new THREE.Vector3();
  const screenRotation=new THREE.Quaternion();
  function visibleFeeds(camera){
    if(!camera)return [];
    camera.updateMatrixWorld();projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
    const candidates=[];
    for(const display of displays){
      let object=display.mesh,visible=true;while(object){if(!object.visible){visible=false;break;}object=object.parent;}
      if(!visible||!frustum.intersectsObject(display.mesh))continue;
      display.mesh.getWorldPosition(screenPosition);toEye.copy(camera.position).sub(screenPosition);
      const distance=toEye.length();if(distance>3.5||distance<.01)continue;
      display.mesh.getWorldQuaternion(screenRotation);screenNormal.set(0,0,1).applyQuaternion(screenRotation);
      if(screenNormal.dot(toEye.normalize())<.45)continue;
      candidates.push({id:canonical(display.primary?selected:display.feed||display.id),distance});
    }
    return candidates.sort((a,b)=>a.distance-b.distance).map(item=>item.id);
  }
  showStills();
  updateOSD(true);
  function capture(feed,{boot=false}={}){
    if(disposed||released)return false;
    const started=typeof performance!=='undefined'?performance.now():Date.now();
    const oldTarget=renderer.getRenderTarget(),oldAutoClear=renderer.autoClear;
    const viewport=renderer.getViewport(scratchViewport).clone(),scissor=renderer.getScissor(scratchScissor).clone(),scissorTest=renderer.getScissorTest();
    const shadowAuto=renderer.shadowMap?.autoUpdate,shadowNeeds=renderer.shadowMap?.needsUpdate;
    const visibility=displays.map(display=>display.mesh.visible);let restore=null;
    try{
      // The host owns apartment/facility visibility and light allocation. The
      // callback is a transaction and must return its restoration function.
      restore=beforeCapture?.(feed) || null;
      displays.forEach(display=>{display.mesh.visible=false;});
      camera.position.set(...feed.position);
      const aim=new THREE.Vector3(...feed.target),shotTime=Number(feed.playbackTime)||0;
      if(feed.cinematic){camera.position.x+=Math.sin(shotTime*.31)*.014;camera.position.y+=Math.sin(shotTime*.73)*.006;aim.y+=Math.sin(shotTime*.53)*.008;camera.fov=(feed.fov||68)+Math.sin(shotTime*.29)*.16;}else camera.fov=feed.fov||68;
      camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
      if(renderer.shadowMap){renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;}
      renderer.setRenderTarget(target);renderer.setViewport(0,0,512,288);renderer.setScissorTest(false);renderer.autoClear=true;
      renderer.clear(true,true,false);renderer.render(scene,camera);
      if(boot)diagnostics.bootCaptures++;else diagnostics.liveCaptures++;
      if(boot&&context){
        const bytes=new Uint8Array(512*288*4);renderer.readRenderTargetPixels(target,0,0,512,288,bytes);diagnostics.readbacks++;
        const image=context.createImageData(512,288),stride=512*4;
        for(let y=0;y<288;y++)image.data.set(bytes.subarray((287-y)*stride,(288-y)*stride),y*stride);
        const index=CCTV_FEEDS.findIndex(item=>item.id===feed.id);context.putImageData(image,(index%2)*512,Math.floor(index/2)*288);
        // Static archival OSD is drawn into the atlas at startup only.
        context.fillStyle='rgba(2,10,6,.7)';context.fillRect((index%2)*512,Math.floor(index/2)*288,512,28);
        context.fillStyle='#91a99a';context.font='14px monospace';context.textAlign='left';context.textBaseline='middle';
        context.fillText(feed.id==='archive049'?'049':feed.id,(index%2)*512+12,Math.floor(index/2)*288+14);
        context.textAlign='right';context.fillText(feed.stamp,(index%2)*512+500,Math.floor(index/2)*288+14);
        const thumbnail=document.createElement('canvas');thumbnail.width=512;thumbnail.height=288;
        thumbnail.getContext('2d').drawImage(canvas,(index%2)*512,Math.floor(index/2)*288,512,288,0,0,512,288);
        snapshots.set(feed.id,thumbnail.toDataURL('image/jpeg',.87));
        stillTexture.needsUpdate=true;
      }
      onCapture?.({feed:feed.id,boot,texture:target.texture,stillURL:snapshots.get(feed.id)||null});
      return true;
    }finally{
      renderer.setRenderTarget(oldTarget);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.autoClear=oldAutoClear;
      if(renderer.shadowMap){renderer.shadowMap.autoUpdate=shadowAuto;renderer.shadowMap.needsUpdate=shadowNeeds;}
      displays.forEach((display,index)=>{display.mesh.visible=visibility[index];});
      if(typeof restore==='function')restore();
      diagnostics.lastCaptureMs=(typeof performance!=='undefined'?performance.now():Date.now())-started;
      diagnostics.totalCaptureMs+=diagnostics.lastCaptureMs;
    }
  }
  return {
    camera,target,stillTexture,diagnostics,feeds:CCTV_FEEDS,videoFeeds,
    get prepared(){return prepared;},get selected(){return selected;},
    async prepare(){
      if(prepared||preparing||disposed||released)return prepared;preparing=true;
      try{
        if(!mediaPrepared){
          try{videoFeeds.setManifest(await loadVideoManifest(manifestURL));}
          catch(error){mediaError=String(error?.message||error);diagnostics.mediaError=mediaError;}
          mediaPrepared=true;
        }
        for(const feed of CCTV_FEEDS){capture(feed,{boot:true});
          // Spread boot captures across frames. There are no four-camera bursts
          // during gameplay and no readback in update().
          if(typeof requestAnimationFrame==='function')await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        prepared=true;showStills();updateOSD(true);return true;
      }finally{preparing=false;}
    },
    setFeed(id){selected=canonical(id);refreshPending=true;showStills();videoFeeds.setVisible(wasViewing?[selected]:[]);updateOSD(true);return metadata(selected);},
    setVideoSource(id,url,options={}){const result=videoFeeds.setSource(id==='own'?'049':id==='archive'?'archive049':id,url,options);updateOSD(true);return result;},
    playVideo(id=selected){if(hasExternal(id))return videoFeeds.play(id);nativeState(id).playing=true;refreshPending=true;updateOSD(true);return Promise.resolve(true);},
    pauseVideo(id=selected){if(hasExternal(id))return videoFeeds.pause(id);nativeState(id).playing=false;updateOSD(true);return true;},
    toggleVideo(id=selected){if(hasExternal(id))return videoFeeds.toggle(id);nativeState(id).playing=!nativeState(id).playing;updateOSD(true);return nativeState(id).playing;},
    getVideoElement(id=selected){return videoFeeds.getVideoElement(id);},
    getVideoStatus(id=selected){return hasExternal(id)?videoFeeds.getStatus(id):nativeStatus(id);},
    getNativeStatus(id=selected){return nativeStatus(id);},
    getDisplayStamp(id=selected){const feed=metadata(id),media=videoFeeds.getStatus(feed.id);return timestamp(feed,media?.hasFrame?media.currentTime:nativeState(id).time);},
    invalidate(){if(disposed)return false;refreshPending=true;diagnostics.invalidations++;return true;},
    getFeed(id=selected){return metadata(id);},
    getStillURL(id=selected){return snapshots.get(canonical(id))||null;},
    update(dt,{active=false,viewing=false,sourceDirty=false,visibleFeedIds=null,camera:playerCamera=null}={}){
      budget=Math.min(1/6,budget+Math.max(0,Math.min(dt,.1)));
      if(sourceDirty){refreshPending=true;diagnostics.invalidations++;}
      const enabled=!!active&&prepared&&!preparing&&!released&&!disposed;
      const visible=enabled?(visibleFeedIds|| (viewing?[selected]:visibleFeeds(playerCamera))):[];
      if(enabled){videoFeeds.setVisible(visible);wasVideoOwner=true;}
      else if(wasVideoOwner){videoFeeds.pauseAll();wasVideoOwner=false;}
      // The same bounded pool belongs to CH04's observation windows after
      // leaving this room. An inactive CCTV must not pause that owner each frame.
      videoFeeds.update();
      diagnostics.active=!!active;diagnostics.viewing=!!active&&!!viewing;
      if(!enabled){if(wasViewing)showStills();wasViewing=false;return false;}
      monitorTime.value+=Math.max(0,Math.min(dt,.1));updateOSD();
      if(viewing&&!wasViewing)refreshPending=true;wasViewing=!!viewing;
      const live=!!viewing&&!hasExternal(selected);
      const native=nativeState(selected);if(live&&native.playing)native.time+=Math.max(0,Math.min(dt,.1));
      let result=false;
      if(live&&(refreshPending||native.playing)&&budget+1e-8>=1/6){
        result=capture({...metadata(selected),playbackTime:native.time,cinematic:true});if(result){budget=0;refreshPending=false;}
      }else if(live&&!native.playing)diagnostics.unchangedFramesSkipped++;
      for(const display of displays){
        const id=canonical(display.primary?selected:display.feed||display.id),videoTexture=visible.includes(id)?videoFeeds.getTexture(id):null;
        if(videoTexture)applyLive(display,videoTexture,id);
        else if(id===selected&&live&&!refreshPending)applyLive(display,target.texture,id);
        else if(display.mesh.material.map!==stillTexture)applyStatic(display,id);
      }
      return result;
    },
    release(){if(released)return;videoFeeds.pauseAll();wasVideoOwner=false;showStills();target.dispose();released=true;diagnostics.renderTargets=0;diagnostics.viewing=false;wasViewing=false;},
    resume(){
      if(disposed)return false;
      // Three.js recreates the disposed target's GPU attachments lazily when
      // setRenderTarget() next uses this same descriptor; no second target.
      released=false;wasViewing=false;budget=1/6;refreshPending=true;diagnostics.renderTargets=1;return true;
    },
    dispose(){
      if(disposed)return;this.release();disposed=true;videoFeeds.dispose();stillTexture.dispose();snapshots.clear();
      overlays.forEach(overlay=>overlay.texture.dispose());screenEffects.forEach(effect=>effect.material.dispose());
      for(const display of displays){
        const original=originals.get(display.mesh);display.mesh.geometry.attributes.uv.array.set(original.uv);display.mesh.geometry.attributes.uv.needsUpdate=true;
        if(original.cctvUV)display.mesh.geometry.setAttribute('cctvUv',original.cctvUV);else display.mesh.geometry.deleteAttribute('cctvUv');
        display.mesh.material=original.material;display.mesh.material.map=original.map;display.mesh.material.color.copy(original.color);display.mesh.material.needsUpdate=true;
      }
    },
  };
}
