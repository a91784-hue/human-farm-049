import * as THREE from 'room-module-2';

export const CCTV_FEEDS = Object.freeze([
  {id:'049',title:'049 / 현재 관찰',stamp:'2026.12.07 06:49:18',status:'LOCAL · REC',position:[1.3,2.18,1.2],target:[-.3,.82,4.3]},
  {id:'047',title:'047 / 거주 공간',stamp:'2026.12.07 06:49:18',status:'LOCAL · REC',position:[1.18,2.08,5.16],target:[-.8,.82,2.48]},
  {id:'048',title:'048 / 거주 공간',stamp:'2026.12.07 06:49:18',status:'LOCAL · REC',position:[-1.25,2.13,5.15],target:[.65,.83,1.7]},
  {id:'archive049',title:'049 / 보관 기록',stamp:'2026.12.06 23:17:08',status:'ARCHIVE · 취침 관찰',position:[1.3,2.18,1.2],target:[.8,.72,4.3]},
]);

// Four authored camera positions in the real apartment set, captured once to
// one still atlas. The uniform units intentionally share the facility's room
// layout. A SINGLE 512x288 target refreshes 049 on opening/selection or explicit
// source invalidation, capped at 2 Hz. The vacant room stays unchanged during
// CH3, so its previous GPU image is reused without rerendering the apartment.
// No hidden per-monitor scenes, extra shadow maps, video decoders, or readbacks
// occur in the interactive frame loop.
export function createCCTV({renderer,scene,screens=[],screenMeshes=[],beforeCapture=null,onCapture=null}={}){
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
  const originals=new Map(displays.map(display=>[display.mesh,{uv:display.mesh.geometry.attributes.uv.array.slice(),map:display.mesh.material.map,color:display.mesh.material.color.clone()}]));
  const snapshots=new Map(),scratchViewport=new THREE.Vector4(),scratchScissor=new THREE.Vector4();
  let selected='049',prepared=false,preparing=false,disposed=false,released=false,wasViewing=false,budget=.5,refreshPending=true;
  const diagnostics={width:512,height:288,renderTargets:1,maxLiveHz:2,liveCaptures:0,bootCaptures:0,
    readbacks:0,recursiveScreensHidden:displays.length,active:false,viewing:false,lastCaptureMs:0,totalCaptureMs:0,
    refreshMode:'on-open-or-source-change',invalidations:0,unchangedFramesSkipped:0,
    colorBytes:512*288*4,stillAtlasBytes:1024*576*4,source:'Actual game room geometry; authored camera positions; fictional surveillance timestamps'};
  const canonical=id=>id==='own'?'049':id==='archive'?'archive049':CCTV_FEEDS.some(feed=>feed.id===id)?id:'049';
  const metadata=id=>CCTV_FEEDS.find(feed=>feed.id===canonical(id));
  const originalUV=display=>originals.get(display.mesh).uv;
  function applyStatic(display,id){
    const index=CCTV_FEEDS.findIndex(feed=>feed.id===canonical(id)),column=index%2,row=Math.floor(index/2),uv=display.mesh.geometry.attributes.uv,original=originalUV(display);
    for(let i=0;i<uv.count;i++)uv.setXY(i,column*.5+.001+original[i*2]*.498,1-(row+1)*.5+.001+original[i*2+1]*.498);
    uv.needsUpdate=true;display.mesh.material.map=stillTexture;display.mesh.material.color.set('#a8b6ab');display.mesh.material.needsUpdate=true;
  }
  function applyLive(display){
    const uv=display.mesh.geometry.attributes.uv;uv.array.set(originalUV(display));uv.needsUpdate=true;
    if(display.mesh.material.map!==target.texture){display.mesh.material.map=target.texture;display.mesh.material.needsUpdate=true;}
    display.mesh.material.color.set('#a8b6ab');
  }
  function showStills(){for(const display of displays)applyStatic(display,display.primary?selected:display.feed||display.id);}
  showStills();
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
      camera.position.set(...feed.position);camera.lookAt(new THREE.Vector3(...feed.target));camera.updateMatrixWorld(true);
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
        context.fillText(feed.id==='archive049'?'049 ARCHIVE':'UNIT '+feed.id,(index%2)*512+12,Math.floor(index/2)*288+14);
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
    camera,target,stillTexture,diagnostics,feeds:CCTV_FEEDS,
    get prepared(){return prepared;},get selected(){return selected;},
    async prepare(){
      if(prepared||preparing||disposed||released)return prepared;preparing=true;
      try{
        for(const feed of CCTV_FEEDS){capture(feed,{boot:true});
          // Spread boot captures across frames. There are no four-camera bursts
          // during gameplay and no readback in update().
          if(typeof requestAnimationFrame==='function')await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        prepared=true;showStills();return true;
      }finally{preparing=false;}
    },
    setFeed(id){selected=canonical(id);refreshPending=true;showStills();return metadata(selected);},
    invalidate(){if(disposed)return false;refreshPending=true;diagnostics.invalidations++;return true;},
    getFeed(id=selected){return metadata(id);},
    getStillURL(id=selected){return snapshots.get(canonical(id))||null;},
    update(dt,{active=false,viewing=false,sourceDirty=false}={}){
      budget=Math.min(.5,budget+Math.max(0,Math.min(dt,.1)));
      if(sourceDirty){refreshPending=true;diagnostics.invalidations++;}
      const live=!!active&&!!viewing&&selected==='049'&&prepared&&!preparing&&!released&&!disposed;
      diagnostics.active=!!active;diagnostics.viewing=live;
      if(!live){if(wasViewing)showStills();wasViewing=false;return false;}
      if(!wasViewing)refreshPending=true;wasViewing=true;
      if(!refreshPending){diagnostics.unchangedFramesSkipped++;return false;}
      if(budget<.5)return false;
      const result=capture(metadata(selected));if(result){
        budget=0;refreshPending=false;
        for(const display of displays)if(display.primary)applyLive(display);
      }
      return result;
    },
    release(){if(released)return;showStills();target.dispose();released=true;diagnostics.renderTargets=0;diagnostics.viewing=false;},
    resume(){
      if(disposed)return false;
      // Three.js recreates the disposed target's GPU attachments lazily when
      // setRenderTarget() next uses this same descriptor; no second target.
      released=false;wasViewing=false;budget=.5;refreshPending=true;diagnostics.renderTargets=1;return true;
    },
    dispose(){
      if(disposed)return;this.release();disposed=true;stillTexture.dispose();snapshots.clear();
      for(const display of displays){const original=originals.get(display.mesh);display.mesh.geometry.attributes.uv.array.set(original.uv);display.mesh.geometry.attributes.uv.needsUpdate=true;display.mesh.material.map=original.map;display.mesh.material.color.copy(original.color);display.mesh.material.needsUpdate=true;}
    },
  };
}
