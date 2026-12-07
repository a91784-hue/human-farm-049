import { SampleWindow } from '../src/room-module-6.js';

// Measurements are actual browser samples. No timer extension => GPU time stays null.
// Sequential per-pass queries never nest, stall the GPU, or read back a framebuffer.
function gpuTimeline(gl) {
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),pending=[],passes=new Map(),frames=new Map(),totals=new SampleWindow();
  let active=null,generation=0,disjoint=0;
  function reset(){generation++;for(const p of pending)gl.deleteQuery(p.query);pending.length=0;passes.clear();frames.clear();totals.clear();}
  function poll(){
    if(!ext||!pending.length)return;
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){disjoint++;reset();return;}
    while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
      const p=pending.shift(),value=gl.getQueryParameter(p.query,gl.QUERY_RESULT)/1e6;gl.deleteQuery(p.query);
      if(p.generation!==generation)continue;
      let w=passes.get(p.name);if(!w){w=new SampleWindow();passes.set(p.name,w);}w.add(value);
      const f=frames.get(p.frame);if(f){f.gpu+=value;f.pending--;if(f.closed&&!f.pending){if(!f.skipped)totals.add(f.gpu);frames.delete(p.frame);}}
    }
  }
  return {get supported(){return !!ext;},get pending(){return pending.length;},get disjoint(){return disjoint;},reset,poll,
    begin(name,frame){
      if(!ext||active||pending.length>=48){const f=frames.get(frame);if(f)f.skipped=true;return false;}
      const query=gl.createQuery();if(!query)return false;
      if(!frames.has(frame))frames.set(frame,{gpu:0,pending:0,closed:false,skipped:false});
      frames.get(frame).pending++;gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active={query,name,frame,generation};return true;
    },
    end(){if(!active)return;gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);active=null;},
    closeFrame(frame){const f=frames.get(frame);if(f)f.closed=true;},
    snapshot(){return {gpuMs:totals.summary(),passGpuMs:Object.fromEntries([...passes].map(([k,w])=>[k,w.summary()])),gpuSamplesPending:pending.length};},
    dispose(){this.end();reset();}
  };
}

export function rendererIdentity(renderer){
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
  const vendor=debug?gl.getParameter(debug.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.VENDOR);
  const name=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  return {vendor,renderer:name,version:gl.getParameter(gl.VERSION),unmasked:!!debug,isRTX4060:/RTX\s*4060/i.test(name),softwareRenderer:/SwiftShader|llvmpipe|Software|WARP/i.test(name),note:'Browser-reported renderer. A masked or virtual renderer does not verify the user target GPU.'};
}

export function inspectScene(scene){
  const geometrySet=new Set(),textureSet=new Set(),materials=new Set(),models={},lights=[];
  let geometryBytes=0,textureBytes=0,uniqueTriangles=0;
  scene.traverse(o=>{
    if(o.isLight){let effectiveVisible=true;for(let p=o;p;p=p.parent)effectiveVisible=effectiveVisible&&p.visible;lights.push({name:o.name,type:o.type,visible:o.visible,effectiveVisible,intensity:o.intensity,shadow:o.castShadow,mapSize:o.shadow?.mapSize?.toArray()});return;}
    if(!o.isMesh)return;
    const g=o.geometry,triangles=(g.index?.count??g.attributes.position?.count??0)/3;
    let root=o;while(root.parent&&root.parent!==scene)root=root.parent;
    const row=models[root.name||'unnamed']??={meshes:0,skinnedMeshes:0,instancedMeshes:0,instances:0,sourceTriangles:0,submittedTriangleUpperBound:0,materialSlots:0};
    row.meshes++;row.skinnedMeshes+=o.isSkinnedMesh?1:0;row.instancedMeshes+=o.isInstancedMesh?1:0;row.instances+=o.isInstancedMesh?o.count:1;row.sourceTriangles+=triangles;row.submittedTriangleUpperBound+=triangles*(o.isInstancedMesh?o.count:1);
    const mats=(Array.isArray(o.material)?o.material:[o.material]).filter(Boolean);row.materialSlots+=mats.length;
    if(!geometrySet.has(g)){geometrySet.add(g);uniqueTriangles+=triangles;const arrays=new Set();for(const a of Object.values(g.attributes)){const buffer=a.isInterleavedBufferAttribute?a.data.array:a.array;if(buffer&&!arrays.has(buffer)){arrays.add(buffer);geometryBytes+=buffer.byteLength;}}if(g.index)geometryBytes+=g.index.array.byteLength;}
    for(const m of mats){materials.add(m);for(const t of Object.values(m)){if(!t?.isTexture)continue;const id=t.source?.uuid||t.uuid;if(textureSet.has(id))continue;textureSet.add(id);const im=t.image||t.source?.data||{};textureBytes+=(im.width||0)*(im.height||0)*4*(t.generateMipmaps===false?1:4/3);}}
  });
  return {models,lights,uniqueTriangles,geometries:geometrySet.size,materials:materials.size,textureImages:textureSet.size,geometryMiB:+(geometryBytes/1048576).toFixed(2),textureNominalMiB:+(textureBytes/1048576).toFixed(2),note:'Source geometry storage and maximum instanced submission. Frustum/visibility reduce actual draws. Texture memory is an RGBA8+mipmap estimate, not measured VRAM.'};
}

export function createSceneProfiler({renderer,scene,camera,pipeline,onFreeze=()=>{},onFinish=()=>{}}){
  const gpu=gpuTimeline(renderer.getContext()),frameMs=new SampleWindow(),cpuMs=new SampleWindow(),draws=new SampleWindow(),triangles=new SampleWindow(),passCpu=new Map();
  const identity=rendererIdentity(renderer),unpatch=[],allResults=[];
  let enabled=false,active=false,measuring=false,frameId=0,frameStarted=0,frameMeasuring=false,session=null,stageIndex=-1,stageStart=0,phase='idle';
  let lastCounters={},disposed=false,lastReport=null;
  const passNames=['scene','ambientOcclusion','toneMapping','edgeAntialias','film'];
  function record(name,ms){let w=passCpu.get(name);if(!w){w=new SampleWindow();passCpu.set(name,w);}w.add(ms);}
  function wrapPass(pass,name){const original=pass.render;pass.render=function(...args){if(!frameMeasuring)return original.apply(this,args);const t=performance.now(),query=gpu.begin(name,frameId);try{return original.apply(this,args);}finally{if(query)gpu.end();record(name,performance.now()-t);}};unpatch.push(()=>pass.render=original);}
  (pipeline.passes||[]).forEach((p,i)=>wrapPass(p,p.name||passNames[i]||'pass-'+i));
  const originalRender=pipeline.render;
  pipeline.render=function(...args){
    if(pipeline.postEnabled!==false||!frameMeasuring)return originalRender.apply(this,args);
    const t=performance.now(),query=gpu.begin('sceneDirect',frameId);try{return originalRender.apply(this,args);}finally{if(query)gpu.end();record('sceneDirect',performance.now()-t);}
  };unpatch.push(()=>pipeline.render=originalRender);
  function resetSamples(){frameMs.clear();cpuMs.clear();draws.clear();triangles.clear();passCpu.clear();gpu.reset();}
  function settings(){return {ao:pipeline.ao?.enabled??false,shadows:renderer.shadowMap.enabled,post:pipeline.postEnabled!==false,film:pipeline.getFilm?.()?.enabled??null,fxaa:pipeline.fxaa?.enabled??null};}
  function apply(s){if(pipeline.ao)pipeline.ao.enabled=s.ao;renderer.shadowMap.enabled=s.shadows;renderer.shadowMap.needsUpdate=true;pipeline.postEnabled=s.post;if(s.film!==null&&pipeline.setFilm)pipeline.setFilm({enabled:s.film});if(s.fxaa!==null&&pipeline.fxaa)pipeline.fxaa.enabled=s.fxaa;}
  function snapshot(){
    gpu.poll();const frames=frameMs.summary(),gpuData=gpu.snapshot(),size=pipeline.describe?.()||{};
    const actualSize={width:renderer.domElement.width,height:renderer.domElement.height};
    return {label:session?.label||'live',stage:session?.stages[stageIndex]?.name||phase,active,phase,measuredAt:new Date().toISOString(),renderer:identity,
      progress:active?{stage:stageIndex+1,total:session.stages.length,elapsedSeconds:Math.max(0,(performance.now()-stageStart)/1000),phaseSeconds:(phase==='warmup'?session.warmup:session.seconds)/1000}:null,
      viewport:{cssWidth:globalThis.innerWidth??null,cssHeight:globalThis.innerHeight??null,devicePixelRatio:globalThis.devicePixelRatio??null,...actualSize},rendering:size,
      camera:{position:camera.position.toArray(),fov:camera.fov},settings:settings(),fps:frames?1000/frames.mean:null,frameMs:frames,cpuSubmissionMs:cpuMs.summary(),...gpuData,
      gpuSupported:gpu.supported,gpuDisjointEvents:gpu.disjoint,drawCalls:draws.summary(),submittedTriangles:triangles.summary(),lastDrawCalls:lastCounters.calls??0,lastTriangles:lastCounters.triangles??0,
      passCpuMs:Object.fromEntries([...passCpu].map(([k,w])=>[k,w.summary()])),memory:{geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures},
      target:{gpu:'RTX 4060',resolution:'1920×1080',fps:60,frameBudgetMs:16.667,hardwareMatched:identity.isRTX4060,resolutionMatched:actualSize.width===1920&&actualSize.height===1080,
        sufficientSamples:(frames?.samples||0)>=180,passed:identity.isRTX4060&&actualSize.width===1920&&actualSize.height===1080&&(frames?.samples||0)>=180&&(frames?.p95??Infinity)<=16.667},
      notes:['FPS uses real requestAnimationFrame intervals, not dt clamping.','CPU is JS update/render submission, not total browser CPU.','GPU is asynchronous elapsed draw time summed over completed pass queries; browser composition/presentation excluded.','GPU pass samples use elapsed queries and never force a GPU fence.','No result on a different renderer certifies RTX 4060 60FPS.']};
  }
  function finish(cancelled=false){
    if(!active)return;apply(session.saved);active=measuring=false;phase=cancelled?'cancelled':'complete';enabled=session.wasEnabled;
    lastReport={schemaVersion:1,label:session.label,cancelled,renderer:identity,createdAt:new Date().toISOString(),results:[...session.results],scene:inspectScene(scene),method:'Fixed camera and scene state. Each stage warms up, resets samples, then measures real rAF and async GPU pass time. Per-stage configuration is restored after capture.'};
    allResults.push(lastReport);onFreeze(false);onFinish(lastReport);
  }
  function nextStage(now){
    stageIndex++;
    if(stageIndex>=session.stages.length){finish(false);return;}
    apply({...session.saved,...session.stages[stageIndex].override});resetSamples();stageStart=now;measuring=false;phase='warmup';
  }
  function start(stages,{label='scene',warmup=2,seconds=6}={}){
    if(disposed||active)return false;
    session={label,warmup:Math.max(.5,warmup)*1000,seconds:Math.max(2,seconds)*1000,stages,results:[],saved:settings(),wasEnabled:enabled};
    active=enabled=true;stageIndex=-1;onFreeze(true);nextStage(performance.now());return true;
  }
  const hidden=()=>{if(globalThis.document?.hidden&&active)finish(true);};globalThis.document?.addEventListener('visibilitychange',hidden);
  return {
    get enabled(){return enabled;},set enabled(v){enabled=!!v;},get active(){return active;},get phase(){return phase;},get report(){return lastReport;},get reports(){return [...allResults];},
    startCapture(options){return start([{name:'baseline',override:{}}],options);},
    startComparison(options={}){const baseline=settings();const stages=[{name:'baseline',override:{}},{name:baseline.ao?'AO off':'AO enabled',override:{ao:!baseline.ao}},{name:'shadows off',override:{shadows:false}},{name:'post off',override:{post:false}}];if(options.includeFilm&&pipeline.setFilm)stages.push({name:'film off',override:{film:false}});return start(stages,options);},
    cancel(){finish(true);},reset:resetSamples,
    beforeFrame(intervalMs){
      gpu.poll();frameId++;frameStarted=performance.now();
      if(active&&phase==='warmup'&&frameStarted-stageStart>=session.warmup){resetSamples();measuring=true;phase='measure';stageStart=frameStarted;}
      frameMeasuring=enabled&&(!active||measuring);
      // Keep real foreground stalls, including >1s shader compilation. Hidden tabs cancel the run separately.
      if(frameMeasuring&&Number.isFinite(intervalMs)&&intervalMs>0)frameMs.add(intervalMs);
    },
    afterFrame(){
      gpu.closeFrame(frameId);lastCounters={...renderer.info.render};
      if(frameMeasuring){cpuMs.add(performance.now()-frameStarted);draws.add(lastCounters.calls||0);triangles.add(lastCounters.triangles||0);}
      frameMeasuring=false;
      if(active&&measuring&&performance.now()-stageStart>=session.seconds){session.results.push(snapshot());nextStage(performance.now());}
    },
    snapshot,
    summary(){const s=snapshot();return {stage:s.stage,phase:s.phase,fps:s.fps,frameP95:s.frameMs?.p95??null,gpuMs:s.gpuMs?.mean??null,gpuSupported:s.gpuSupported,cpuMs:s.cpuSubmissionMs?.mean??null,calls:s.lastDrawCalls,triangles:s.lastTriangles,resolution:[s.viewport.width,s.viewport.height],gpu:identity.renderer,targetPassed:s.target.passed};},
    download(){const report=lastReport||snapshot(),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='human-farm-performance-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);},
    dispose(){finish(true);disposed=true;gpu.dispose();unpatch.forEach(fn=>fn());globalThis.document?.removeEventListener('visibilitychange',hidden);}
  };
}
