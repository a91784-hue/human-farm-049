import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneProfiler} from '../shared/performance.js';

function fixture(rendererName='ANGLE (masked renderer)'){
  let clock=0;const old=Object.getOwnPropertyDescriptor(globalThis,'performance');Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});
  const gl={VENDOR:1,RENDERER:2,VERSION:3,getExtension:()=>null,getParameter:key=>key===1?'test':key===2?rendererName:'WebGL2'};
  const renderer={getContext:()=>gl,shadowMap:{enabled:true,needsUpdate:false},domElement:{width:1920,height:1080},info:{render:{calls:0,triangles:0},memory:{textures:5,geometries:6}}};
  const passes=Array.from({length:4},()=>({enabled:true,render(){clock+=.2;renderer.info.render.calls++;renderer.info.render.triangles+=100;}}));
  const pipeline={passes,ao:passes[1],fxaa:passes[3],postEnabled:true,describe:()=>({width:1920,height:1080}),render(){if(!this.postEnabled)passes[0].render();else passes.filter(p=>p.enabled).forEach(p=>p.render());}};
  const frozen=[],finished=[];const p=createSceneProfiler({renderer,pipeline,scene:{traverse(){}},camera:{position:{toArray:()=>[0,1.6,5.1]},fov:62},onFreeze:v=>frozen.push(v),onFinish:r=>finished.push(r)});
  function frame(ms=20){clock+=ms;renderer.info.render.calls=0;renderer.info.render.triangles=0;p.beforeFrame(ms);pipeline.render(.02);p.afterFrame();}
  return {p,frame,pipeline,renderer,frozen,finished,clean(){p.dispose();Object.defineProperty(globalThis,'performance',old);}};
}

test('profiling uses raw frame intervals and leaves unavailable GPU timings null',()=>{
  const f=fixture();try{f.p.enabled=true;for(let i=0;i<200;i++)f.frame(40);const s=f.p.snapshot();assert.equal(s.fps,25);assert.equal(s.frameMs.p95,40);assert.equal(s.gpuSupported,false);assert.equal(s.gpuMs,null);assert.deepEqual(s.passGpuMs,{});assert.equal(s.target.passed,false);assert.equal(s.passCpuMs.scene.samples,200);}finally{f.clean();}
});
test('a virtual renderer never certifies RTX4060 even when samples exceed60FPS',()=>{
  const f=fixture('Google SwiftShader');try{f.p.enabled=true;for(let i=0;i<200;i++)f.frame(12);const s=f.p.snapshot();assert.equal(s.renderer.softwareRenderer,true);assert.equal(s.target.sufficientSamples,true);assert.equal(s.target.hardwareMatched,false);assert.equal(s.target.passed,false);}finally{f.clean();}
});
test('foreground stalls above one second remain in measured frame statistics',()=>{
  const f=fixture();try{f.p.enabled=true;f.frame(16);f.frame(1200);const s=f.p.snapshot();assert.equal(s.frameMs.samples,2);assert.equal(s.frameMs.max,1200);assert.equal(s.frameMs.mean,608);}finally{f.clean();}
});
test('comparison resets stages and restores AO, shadow and post flags',()=>{
  const f=fixture();try{assert.equal(f.p.startComparison({warmup:.5,seconds:2}),true);for(let i=0;i<700&&f.p.active;i++)f.frame(20);assert.equal(f.p.active,false);assert.equal(f.p.report.results.length,4);assert.deepEqual(f.p.report.results.map(r=>r.stage),['baseline','AO off','shadows off','post off']);assert.equal(f.pipeline.ao.enabled,true);assert.equal(f.renderer.shadowMap.enabled,true);assert.equal(f.pipeline.postEnabled,true);assert.deepEqual(f.frozen,[true,false]);assert.equal(f.finished.length,1);}finally{f.clean();}
});
test('cancellation restores render settings and cannot fabricate a complete report',()=>{
  const f=fixture();try{f.p.startComparison({warmup:.5,seconds:2});for(let i=0;i<150;i++)f.frame(20);f.p.cancel();assert.equal(f.p.report.cancelled,true);assert.ok(f.p.report.results.length<4);assert.equal(f.pipeline.ao.enabled,true);assert.equal(f.renderer.shadowMap.enabled,true);assert.deepEqual(f.frozen,[true,false]);}finally{f.clean();}
});
