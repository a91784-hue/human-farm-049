import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneProfiler,summarizeFrameTimes} from '../v35/shared/performance.js';

function fixture({gpu=false}={}){
  let clock=0,query=null;const old=Object.getOwnPropertyDescriptor(globalThis,'performance');Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});
  const ext={TIME_ELAPSED_EXT:10,GPU_DISJOINT_EXT:11};
  const gl={VENDOR:1,RENDERER:2,VERSION:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,disjoint:false,
    getExtension:name=>name==='EXT_disjoint_timer_query_webgl2'&&gpu?ext:null,
    getParameter:key=>key===1?'test':key===2?'Intel UHD A788 D3D11':key===11?gl.disjoint:'WebGL2',
    createQuery:()=>({}),deleteQuery(){},beginQuery(type,q){assert.equal(query,null,'GPU queries cannot nest');query=q;},
    endQuery(){query.readyAt=clock+5;query=null;},getQueryParameter:(q,key)=>key===4?clock>=q.readyAt:2e6};
  const renderer={getContext:()=>gl,shadowMap:{enabled:true,needsUpdate:false},domElement:{width:1920,height:1080},info:{render:{calls:0,triangles:0},memory:{textures:5,geometries:6}}};
  const draw=()=>{clock+=.2;renderer.info.render.calls++;renderer.info.render.triangles+=100;};
  const passes=Array.from({length:4},()=>({enabled:true,render:draw}));
  const pipeline={passes,ao:passes[1],fxaa:passes[3],postEnabled:true,describe:()=>({width:1920,height:1080}),render(){if(!this.postEnabled)draw();else passes.filter(p=>p.enabled).forEach(p=>p.render());}};
  const frozen=[],finished=[];const profiler=createSceneProfiler({renderer,pipeline,scene:{traverse(){}},camera:{position:{toArray:()=>[0,1.6,5.1]},fov:56},onFreeze:v=>frozen.push(v),onFinish:r=>finished.push(r)});
  function frame(ms=20,label,{auxiliaryMs=0}={}){clock+=ms;renderer.info.render.calls=0;renderer.info.render.triangles=0;profiler.beforeFrame(ms,label);if(auxiliaryMs){clock+=auxiliaryMs;renderer.info.render.calls++;renderer.info.render.triangles+=100;}pipeline.render(ms/1000);profiler.afterFrame();}
  return {p:profiler,frame,pipeline,renderer,gl,frozen,finished,clean(){profiler.dispose();Object.defineProperty(globalThis,'performance',old);}};
}

test('p99 and 1% low use distinct, documented tail statistics',()=>{
  const s=summarizeFrameTimes([...Array(980).fill(16),...Array(10).fill(40),...Array(5).fill(60),...Array(5).fill(120)]);
  assert.equal(s.p99,40);assert.equal(s.slowestOnePercentSamples,10);assert.equal(s.slowestOnePercentMeanMs,90);
  assert.equal(s.onePercentLowFps,1000/90);assert.equal(s.stallsOver50Ms,10);assert.equal(s.stallsOver100Ms,5);
});
test('stall thresholds are strict and invalid frame intervals are excluded',()=>{
  const s=summarizeFrameTimes([0,-5,NaN,Infinity,50,100,101,1200]);
  assert.equal(s.samples,4);assert.equal(s.stallsOver50Ms,3);assert.equal(s.stallsOver100Ms,2);assert.equal(s.max,1200);
  assert.equal(summarizeFrameTimes([NaN,0]),null);
});
test('current scene resets on revisit while historical scene costs aggregate visits',()=>{
  const f=fixture();try{f.p.enabled=true;f.frame(10,'room');f.frame(20,'corridor');f.frame(40,'room');const s=f.p.snapshot();
    assert.equal(s.sceneCosts.current.name,'room');assert.equal(s.sceneCosts.current.frameMs.samples,1);assert.equal(s.sceneCosts.current.frameMs.mean,40);
    assert.equal(s.sceneCosts.history.room.frameMs.samples,2);assert.equal(s.sceneCosts.history.room.frameMs.mean,25);assert.equal(s.sceneCosts.history.corridor.frameMs.mean,20);
    assert.equal(s.sceneCosts.history.room.drawCalls.mean,4);assert.equal(s.sceneCosts.history.room.gpuMs,null);
  }finally{f.clean();}
});
test('delayed GPU results stay attributed to the scene that submitted them',()=>{
  const f=fixture({gpu:true});try{f.p.enabled=true;f.frame(20,'room');f.frame(20,'corridor');const s=f.p.snapshot();
    assert.equal(s.sceneCosts.history.room.gpuMs.mean,8);assert.equal(s.sceneCosts.history.corridor.gpuMs,null);
    assert.equal(s.sceneCosts.current.gpuMs,null);assert.equal(s.sceneCosts.history.room.passGpuMs.scene.mean,2);
    f.frame(20,'room');const returned=f.p.snapshot();assert.equal(returned.sceneCosts.history.corridor.gpuMs.mean,8);assert.equal(returned.sceneCosts.current.gpuMs,null);
  }finally{f.clean();}
});
test('disjoint GPU queries do not fabricate elapsed samples',()=>{
  const f=fixture({gpu:true});try{f.p.enabled=true;f.frame(20,'room');f.gl.disjoint=true;f.frame(20,'room');const s=f.p.snapshot();assert.equal(s.gpuMs,null);assert.equal(s.sceneCosts.history.room.gpuMs,null);assert.ok(s.gpuDisjointEvents>0);}finally{f.clean();}
});
test('auxiliary CCTV submission is counted by CPU and draw totals but excluded from GPU queries',()=>{
  const f=fixture({gpu:true});try{f.p.enabled=true;f.frame(20,'control',{auxiliaryMs:5});f.frame(20,'control',{auxiliaryMs:5});const s=f.p.snapshot();
    assert.ok(Math.abs(s.cpuSubmissionMs.mean-5.8)<1e-8);assert.equal(s.drawCalls.mean,5);assert.equal(s.submittedTriangles.mean,500);
    assert.equal(s.gpuMs.mean,8);assert.equal(s.sceneCosts.history.control.gpuMs.mean,8);assert.equal(s.measurementScopes.gpuIncludesAuxiliaryCCTV,false);
    assert.match(s.measurementScopes.cpuSubmission,/including cctv.update/);assert.match(f.p.summary().gpuScope,/CCTV GPU work excluded/);
  }finally{f.clean();}
});
test('active route capture never invokes freeze callbacks and can finish at route end',()=>{
  const f=fixture();try{assert.equal(f.p.startCapture({freeze:false,warmup:.5,seconds:120}),true);
    for(let i=0;i<60;i++)f.frame(20,i<40?'room':'corridor');assert.equal(f.p.stopCapture(),true);
    assert.deepEqual(f.frozen,[]);assert.equal(f.p.report.captureMode,'active-route');assert.equal(f.p.report.cancelled,false);assert.equal(f.p.report.results[0].endedEarly,true);
    assert.ok(f.p.report.results[0].sceneCosts.history.room.frameMs.samples>0);assert.ok(f.p.report.results[0].sceneCosts.history.corridor.frameMs.samples>0);
  }finally{f.clean();}
});
test('default comparison retains freeze/restore contract and Intel never certifies RTX4060',()=>{
  const f=fixture();try{f.p.startComparison({warmup:.5,seconds:2});for(let i=0;i<900&&f.p.active;i++)f.frame(12,'facility');
    assert.equal(f.p.report.results.length,4);assert.deepEqual(f.frozen,[true,false]);assert.equal(f.pipeline.ao.enabled,true);assert.equal(f.renderer.shadowMap.enabled,true);assert.equal(f.pipeline.postEnabled,true);
    assert.equal(f.p.report.results[0].target.hardwareMatched,false);assert.equal(f.p.report.results[0].target.passed,false);
  }finally{f.clean();}
});
