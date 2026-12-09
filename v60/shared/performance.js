import { SampleWindow } from '../../src/room-module-6.js';

const SAMPLE_CAPACITY=16384;
const MEASUREMENT_SCOPES=Object.freeze({
  frameInterval:'Full requestAnimationFrame interval; includes pacing and stalls from auxiliary CCTV work when that work is active.',
  cpuSubmission:'Wall-clock JS update and render submission between beforeFrame and afterFrame, including cctv.update and its render submission; not total browser CPU time.',
  gpuElapsed:'Main rendering pipeline query windows only: scene and enabled postprocessing passes. Auxiliary CCTV render-target captures occur before these queries and are excluded.',
  gpuIncludesAuxiliaryCCTV:false,
  gpuExcludes:['Auxiliary CCTV render-target captures','Browser composition and presentation','Work submitted outside the main pipeline query windows'],
  drawCounters:'renderer.info totals between the host frame reset and afterFrame; V3.5 resets before updates, so active auxiliary CCTV draws and triangles are included.',
  sceneCosts:'The same CPU/GPU/counter scopes apply to current and historical per-scene statistics. GPU totals and draw counters therefore cover different work when CCTV captures occur.'
});
// 1% low is the reciprocal of the mean of the slowest ceil(n/100) frames, not 1000/p99.
export function summarizeFrameTimes(values){
  const a=Array.from(values).filter(v=>Number.isFinite(v)&&v>0).sort((x,y)=>x-y);
  if(!a.length)return null;
  const percentile=p=>a[Math.floor((a.length-1)*p)],tail=a.slice(-Math.max(1,Math.ceil(a.length*.01)));
  const slowestOnePercentMeanMs=tail.reduce((s,v)=>s+v,0)/tail.length;
  return {samples:a.length,mean:a.reduce((s,v)=>s+v,0)/a.length,p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:a.at(-1),
    onePercentLowFps:1000/slowestOnePercentMeanMs,slowestOnePercentMeanMs,slowestOnePercentSamples:tail.length,
    stallsOver50Ms:a.filter(v=>v>50).length,stallsOver100Ms:a.filter(v=>v>100).length};
}
class FrameWindow extends SampleWindow {
  constructor(){super(SAMPLE_CAPACITY);}
  summary(){const value=summarizeFrameTimes(this.values.subarray(0,this.count));return value?{...value,totalSamples:this.totalCount,discardedSamples:Math.max(0,this.totalCount-this.count)}:null;}
}
const samples=()=>new SampleWindow(SAMPLE_CAPACITY);
const costs=()=>({frames:new FrameWindow(),cpu:samples(),gpu:samples(),draws:samples(),triangles:samples(),passCpu:new Map(),passGpu:new Map()});
function recordPass(map,name,ms){let window=map.get(name);if(!window){window=samples();map.set(name,window);}window.add(ms);}
function summarizeCosts(value){const frameMs=value.frames.summary();return {fps:frameMs?1000/frameMs.mean:null,frameMs,
  cpuSubmissionMs:value.cpu.summary(),gpuMs:value.gpu.summary(),drawCalls:value.draws.summary(),submittedTriangles:value.triangles.summary(),
  passCpuMs:Object.fromEntries([...value.passCpu].map(([name,w])=>[name,w.summary()])),passGpuMs:Object.fromEntries([...value.passGpu].map(([name,w])=>[name,w.summary()]))};}

// Measurements are actual browser samples. No timer extension => GPU time stays null.
// Sequential per-pass queries never nest, stall the GPU, or read back a framebuffer.
function gpuTimeline(gl,{onPass=()=>{},onFrame=()=>{},onDisjoint=()=>{}}={}) {
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),pending=[],passes=new Map(),frames=new Map(),totals=samples();
  let active=null,generation=0,disjoint=0;
  function reset(){generation++;for(const p of pending)gl.deleteQuery(p.query);pending.length=0;passes.clear();frames.clear();totals.clear();}
  function poll(){
    if(!ext||!pending.length)return;
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){disjoint++;reset();onDisjoint();return;}
    while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
      const p=pending.shift(),value=gl.getQueryParameter(p.query,gl.QUERY_RESULT)/1e6;gl.deleteQuery(p.query);
      if(p.generation!==generation)continue;
      let w=passes.get(p.name);if(!w){w=samples();passes.set(p.name,w);}w.add(value);onPass(p.name,value,p.context);
      const f=frames.get(p.frame);if(f){f.gpu+=value;f.pending--;if(f.closed&&!f.pending){if(!f.skipped){totals.add(f.gpu);onFrame(f.gpu,f.context);}frames.delete(p.frame);}}
    }
  }
  return {get supported(){return !!ext;},get pending(){return pending.length;},get disjoint(){return disjoint;},reset,poll,
    begin(name,frame,context){
      if(!ext||active||pending.length>=48){const f=frames.get(frame);if(f)f.skipped=true;return false;}
      const query=gl.createQuery();if(!query)return false;
      if(!frames.has(frame))frames.set(frame,{gpu:0,pending:0,closed:false,skipped:false,context});
      frames.get(frame).pending++;gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active={query,name,frame,generation,context};return true;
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
  const frameMs=new FrameWindow(),cpuMs=samples(),draws=samples(),triangles=samples(),passCpu=new Map(),history=new Map();
  let sceneName='unlabeled',currentCosts=costs(),frameCosts=null;
  const gpu=gpuTimeline(renderer.getContext(),{
    onPass:(name,ms,context)=>{for(const bucket of context||[])recordPass(bucket.passGpu,name,ms);},
    onFrame:(ms,context)=>{for(const bucket of context||[])bucket.gpu.add(ms);},
    onDisjoint:()=>{for(const bucket of new Set([...history.values(),currentCosts])){bucket.gpu.clear();bucket.passGpu.clear();}}
  });
  const identity=rendererIdentity(renderer),unpatch=[],allResults=[];
  let enabled=false,active=false,measuring=false,frameId=0,frameStarted=0,frameMeasuring=false,session=null,stageIndex=-1,stageStart=0,phase='idle';
  let lastCounters={},disposed=false,lastReport=null;
  const passNames=['scene','ambientOcclusion','toneMapping','edgeAntialias','film'];
  function record(name,ms){recordPass(passCpu,name,ms);for(const bucket of frameCosts||[])recordPass(bucket.passCpu,name,ms);}
  function wrapPass(pass,name){const original=pass.render;pass.render=function(...args){if(!frameMeasuring)return original.apply(this,args);const t=performance.now(),query=gpu.begin(name,frameId,frameCosts);try{return original.apply(this,args);}finally{if(query)gpu.end();record(name,performance.now()-t);}};unpatch.push(()=>pass.render=original);}
  (pipeline.passes||[]).forEach((p,i)=>wrapPass(p,p.name||passNames[i]||'pass-'+i));
  const originalRender=pipeline.render;
  pipeline.render=function(...args){
    if(pipeline.postEnabled!==false||!frameMeasuring)return originalRender.apply(this,args);
    const t=performance.now(),query=gpu.begin('sceneDirect',frameId,frameCosts);try{return originalRender.apply(this,args);}finally{if(query)gpu.end();record('sceneDirect',performance.now()-t);}
  };unpatch.push(()=>pipeline.render=originalRender);
  function setScene(value){const next=typeof value==='string'&&value.trim()?value.trim().slice(0,100):'unlabeled';if(next!==sceneName){sceneName=next;currentCosts=costs();}return sceneName;}
  function resetSamples(){frameMs.clear();cpuMs.clear();draws.clear();triangles.clear();passCpu.clear();gpu.reset();history.clear();currentCosts=costs();frameCosts=null;lastCounters={};}
  function settings(){return {ao:pipeline.ao?.enabled??false,shadows:renderer.shadowMap.enabled,post:pipeline.postEnabled!==false,film:pipeline.getFilm?.()?.enabled??null,fxaa:pipeline.fxaa?.enabled??null};}
  function apply(s){if(pipeline.ao)pipeline.ao.enabled=s.ao;renderer.shadowMap.enabled=s.shadows;renderer.shadowMap.needsUpdate=true;pipeline.postEnabled=s.post;if(s.film!==null&&pipeline.setFilm)pipeline.setFilm({enabled:s.film});if(s.fxaa!==null&&pipeline.fxaa)pipeline.fxaa.enabled=s.fxaa;}
  function sceneCosts(){return {current:{name:sceneName,...summarizeCosts(currentCosts)},history:Object.fromEntries([...history].map(([name,bucket])=>[name,summarizeCosts(bucket)])),scope:'Current measurement stage, or live samples since reset; history combines repeated visits and includes the current visit.'};}
  function snapshot(){
    gpu.poll();const frames=frameMs.summary(),gpuData=gpu.snapshot(),size=pipeline.describe?.()||{};
    const actualSize={width:renderer.domElement.width,height:renderer.domElement.height};
    return {label:session?.label||'live',stage:session?.stages[stageIndex]?.name||phase,active,phase,measuredAt:new Date().toISOString(),renderer:identity,
      captureMode:session?.freeze===false?'active-route':'fixed-scene',sceneName,sceneCosts:sceneCosts(),measurementScopes:MEASUREMENT_SCOPES,
      progress:active?{stage:stageIndex+1,total:session.stages.length,elapsedSeconds:Math.max(0,(performance.now()-stageStart)/1000),phaseSeconds:(phase==='warmup'?session.warmup:session.seconds)/1000}:null,
      viewport:{cssWidth:globalThis.innerWidth??null,cssHeight:globalThis.innerHeight??null,devicePixelRatio:globalThis.devicePixelRatio??null,...actualSize},rendering:size,
      camera:{position:camera.position.toArray(),fov:camera.fov},settings:settings(),fps:frames?1000/frames.mean:null,frameMs:frames,
      onePercentLowFps:frames?.onePercentLowFps??null,stallsOver50Ms:frames?.stallsOver50Ms??0,stallsOver100Ms:frames?.stallsOver100Ms??0,
      cpuSubmissionMs:cpuMs.summary(),...gpuData,
      gpuSupported:gpu.supported,gpuDisjointEvents:gpu.disjoint,drawCalls:draws.summary(),submittedTriangles:triangles.summary(),lastDrawCalls:lastCounters.calls??0,lastTriangles:lastCounters.triangles??0,
      passCpuMs:Object.fromEntries([...passCpu].map(([k,w])=>[k,w.summary()])),memory:{geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures},sampleWindowCapacity:SAMPLE_CAPACITY,
      target:{gpu:'RTX 4060',resolution:'1920x1080',fps:60,frameBudgetMs:16.667,hardwareMatched:identity.isRTX4060,resolutionMatched:actualSize.width===1920&&actualSize.height===1080,
        sufficientSamples:(frames?.samples||0)>=180,passed:identity.isRTX4060&&actualSize.width===1920&&actualSize.height===1080&&(frames?.samples||0)>=180&&(frames?.p95??Infinity)<=16.667},
      notes:['FPS uses real requestAnimationFrame intervals, not dt clamping.','1% low FPS is 1000 divided by the mean of the slowest ceil(sampleCount/100) frame intervals; p99 uses the sorted floor((n-1)*.99) sample.','Stall counts use strict >50ms and >100ms thresholds. Samples above 1 second remain included.','CPU includes JS updates and CCTV submission between frame hooks; it is not total browser CPU.','GPU is main-pipeline elapsed time only: auxiliary CCTV render-target work and browser composition/presentation are excluded. It is not whole-frame GPU time.','Draw/triangle counters include active CCTV captures because the host resets renderer.info before updates.','GPU results are attributed to the scene at submission, even if they arrive after a scene change.','Each metric retains at most 16384 samples; frameMs.discardedSamples identifies truncated frame history.','No result on a different renderer certifies RTX 4060 60FPS.']};
  }
  function finish(cancelled=false){
    if(!active)return;apply(session.saved);active=measuring=false;phase=cancelled?'cancelled':'complete';enabled=session.wasEnabled;
    lastReport={schemaVersion:2,label:session.label,cancelled,captureMode:session.freeze?'fixed-scene':'active-route',renderer:identity,createdAt:new Date().toISOString(),results:[...session.results],scene:inspectScene(scene),measurementScopes:MEASUREMENT_SCOPES,
      method:(session.freeze?'Fixed player camera and story state.':'Active player route; camera and story continue. Scene labels separate the observed costs.')+' Each stage warms up, resets samples, then measures real rAF and asynchronous GPU pass time. Render configuration is restored after capture.'};
    allResults.push(lastReport);if(session.freeze)onFreeze(false);onFinish(lastReport);
  }
  function nextStage(now){
    stageIndex++;
    if(stageIndex>=session.stages.length){finish(false);return;}
    apply({...session.saved,...session.stages[stageIndex].override});resetSamples();stageStart=now;measuring=false;phase='warmup';
  }
  function start(stages,{label='scene',warmup=2,seconds=6,freeze=true}={}){
    if(disposed||active)return false;
    session={label,warmup:Math.max(.5,Number.isFinite(warmup)?warmup:2)*1000,seconds:Math.max(2,Number.isFinite(seconds)?seconds:6)*1000,freeze:freeze!==false,stages,results:[],saved:settings(),wasEnabled:enabled};
    active=enabled=true;stageIndex=-1;if(session.freeze)onFreeze(true);nextStage(performance.now());return true;
  }
  const hidden=()=>{if(globalThis.document?.hidden&&active)finish(true);};globalThis.document?.addEventListener('visibilitychange',hidden);
  return {
    get enabled(){return enabled;},set enabled(v){enabled=!!v;},get active(){return active;},get phase(){return phase;},get report(){return lastReport;},get reports(){return [...allResults];},get sceneName(){return sceneName;},
    setScene,
    startCapture(options){return start([{name:'baseline',override:{}}],options);},
    startComparison(options={}){const baseline=settings();const stages=[{name:'baseline',override:{}},{name:baseline.ao?'AO off':'AO enabled',override:{ao:!baseline.ao}},{name:'shadows off',override:{shadows:false}},{name:'post off',override:{post:false}}];if(options.includeFilm&&pipeline.setFilm)stages.push({name:'film off',override:{film:false}});return start(stages,options);},
    stopCapture(){if(!active)return false;if(measuring&&frameMs.count)session.results.push({...snapshot(),endedEarly:true});finish(false);return true;},
    cancel(){finish(true);},reset:resetSamples,
    beforeFrame(intervalMs,label){
      if(label!==undefined)setScene(label);gpu.poll();frameId++;frameStarted=performance.now();
      if(active&&phase==='warmup'&&frameStarted-stageStart>=session.warmup){resetSamples();measuring=true;phase='measure';stageStart=frameStarted;}
      frameMeasuring=enabled&&(!active||measuring);frameCosts=null;
      if(frameMeasuring){let accumulated=history.get(sceneName);if(!accumulated){accumulated=costs();history.set(sceneName,accumulated);}frameCosts=[accumulated,currentCosts];
        if(Number.isFinite(intervalMs)&&intervalMs>0){frameMs.add(intervalMs);for(const bucket of frameCosts)bucket.frames.add(intervalMs);}
      }
    },
    afterFrame(){
      gpu.closeFrame(frameId);lastCounters={...renderer.info.render};
      if(frameMeasuring){const cpu=performance.now()-frameStarted;cpuMs.add(cpu);draws.add(lastCounters.calls||0);triangles.add(lastCounters.triangles||0);for(const bucket of frameCosts){bucket.cpu.add(cpu);bucket.draws.add(lastCounters.calls||0);bucket.triangles.add(lastCounters.triangles||0);}}
      frameMeasuring=false;frameCosts=null;
      if(active&&measuring&&performance.now()-stageStart>=session.seconds){session.results.push(snapshot());nextStage(performance.now());}
    },
    snapshot,
    summary(){const s=snapshot();return {stage:s.stage,phase:s.phase,scene:s.sceneName,fps:s.fps,frameP95:s.frameMs?.p95??null,frameP99:s.frameMs?.p99??null,onePercentLowFps:s.onePercentLowFps,stallsOver50Ms:s.stallsOver50Ms,stallsOver100Ms:s.stallsOver100Ms,gpuMs:s.gpuMs?.mean??null,gpuScope:'Main pipeline only; auxiliary CCTV GPU work excluded',gpuSupported:s.gpuSupported,cpuMs:s.cpuSubmissionMs?.mean??null,calls:s.lastDrawCalls,triangles:s.lastTriangles,resolution:[s.viewport.width,s.viewport.height],gpu:identity.renderer,targetPassed:s.target.passed,sceneCosts:s.sceneCosts};},
    download(){const report=lastReport||snapshot(),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='human-farm-v35-performance-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);},
    dispose(){finish(true);disposed=true;gpu.dispose();unpatch.forEach(fn=>fn());globalThis.document?.removeEventListener('visibilitychange',hidden);}
  };
}
