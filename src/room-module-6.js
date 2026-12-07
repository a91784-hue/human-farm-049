// GPU timing is asynchronous. Never call finish(), readPixels(), or spin on a query.
// CPU values measure this application's JS/render submission, not GPU execution.
export class SampleWindow {
  constructor(capacity=4096){this.values=new Float64Array(capacity);this.count=0;this.cursor=0;this.totalCount=0;}
  add(value){if(!Number.isFinite(value)||value<0)return;this.values[this.cursor]=value;this.cursor=(this.cursor+1)%this.values.length;this.count=Math.min(this.count+1,this.values.length);this.totalCount++;}
  clear(){this.count=0;this.cursor=0;this.totalCount=0;}
  summary(){if(!this.count)return null;const a=Array.from(this.values.subarray(0,this.count)).sort((a,b)=>a-b);return{samples:a.length,mean:a.reduce((s,v)=>s+v,0)/a.length,p50:a[Math.floor((a.length-1)*.5)],p95:a[Math.floor((a.length-1)*.95)],max:a.at(-1)};}
}

export class GpuTimer {
  constructor(gl){this.gl=gl;this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');this.pending=[];this.active=null;this.generation=0;this.samples=new SampleWindow();this.disjointEvents=0;}
  begin(){if(!this.ext||this.active||this.pending.length>=6)return false;const q=this.gl.createQuery();if(!q)return false;this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT,q);this.active={q,generation:this.generation};return true;}
  end(){if(!this.active)return;this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);this.pending.push(this.active);this.active=null;}
  poll(){if(!this.ext||(!this.pending.length&&!this.active))return;const gl=this.gl;if(gl.getParameter(this.ext.GPU_DISJOINT_EXT)){for(const p of this.pending)gl.deleteQuery(p.q);this.pending=[];this.samples.clear();this.generation++;this.disjointEvents++;return;}
    while(this.pending.length&&gl.getQueryParameter(this.pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
      const p=this.pending.shift(),ns=gl.getQueryParameter(p.q,gl.QUERY_RESULT);gl.deleteQuery(p.q);if(p.generation===this.generation)this.samples.add(ns/1e6);
    }
  }
  reset(){this.generation++;this.samples.clear();for(const p of this.pending)this.gl.deleteQuery(p.q);this.pending=[];}
  dispose(){this.end();for(const p of this.pending)this.gl.deleteQuery(p.q);this.pending=[];}
}

const mib=bytes=>Math.round(bytes/1048576*10)/10;
export function collectSceneInventory(scene){
  const textures=new Map(),geometries=new Set(),materials=new Set(),models={};
  let geometryBytes=0,meshCount=0,triangles=0;
  scene.traverse(o=>{
    if(!o.isMesh)return;meshCount++;
    const g=o.geometry,n=(g.index?.count??g.attributes.position?.count??0)/3;triangles+=n;
    let root=o;while(root.parent&&root.parent!==scene)root=root.parent;
    const row=models[root.name||'unnamed']??={meshes:0,triangles:0,materialIds:new Set()};row.meshes++;row.triangles+=n;
    if(!geometries.has(g)){geometries.add(g);const arrays=new Set();for(const a of Object.values(g.attributes)){const b=a.isInterleavedBufferAttribute?a.data.array:a.array;if(b&&!arrays.has(b)){arrays.add(b);geometryBytes+=b.byteLength;}}if(g.index)geometryBytes+=g.index.array.byteLength;}
    for(const mat of (Array.isArray(o.material)?o.material:[o.material])){if(!mat)continue;materials.add(mat);row.materialIds.add(mat.uuid);for(const value of Object.values(mat)){
      if(!value?.isTexture)continue;const key=value.source?.uuid||value.uuid;if(textures.has(key))continue;
      const image=value.image||value.source?.data||{},w=image.width||0,h=image.height||0;
      textures.set(key,{name:value.name||'',width:w,height:h,nominalRGBA8Bytes:w*h*4,withMipmapsBytes:w*h*4*(value.generateMipmaps===false?1:4/3)});
    }}
  });
  return{meshCount,triangles,geometryCount:geometries.size,materialCount:materials.size,geometryMiB:mib(geometryBytes),
    textureImages:[...textures.values()],textureNominalMiB:mib([...textures.values()].reduce((s,t)=>s+t.withMipmapsBytes,0)),
    models:Object.fromEntries(Object.entries(models).map(([k,v])=>[k,{meshes:v.meshes,triangles:v.triangles,materials:v.materialIds.size}])),
    note:'Geometry and texture storage estimates, not driver VRAM. Shared image sources deduplicated; render targets and environment excluded.'};
}

export function createPerformanceMonitor(renderer){
  const gpu=new GpuTimer(renderer.getContext()),frameMs=new SampleWindow(),cpuMs=new SampleWindow();
  const passTimes=new Map();let enabled=false,frameStart=0,counters={},lastSnapshot=null,frameEnabled=false,frameGeneration=0,generation=0;
  return{gpu,frameMs,cpuMs,passTimes,
    get enabled(){return enabled;},set enabled(v){enabled=!!v;},
    reset(){generation++;frameMs.clear();cpuMs.clear();gpu.reset();passTimes.clear();},
    begin(interval){gpu.poll();frameStart=performance.now();frameEnabled=enabled;frameGeneration=generation;if(frameEnabled){if(interval>0&&interval<10000)frameMs.add(interval);gpu.begin();}},
    end(){gpu.end();if(frameEnabled&&frameGeneration===generation)cpuMs.add(performance.now()-frameStart);frameEnabled=false;counters={...renderer.info.render};},
    recordPass(name,ms){if(!enabled||!frameEnabled||frameGeneration!==generation)return;let samples=passTimes.get(name);if(!samples){samples=new SampleWindow();passTimes.set(name,samples);}samples.add(ms);},
    snapshot(){const f=frameMs.summary();lastSnapshot={fps:f?1000/f.mean:null,frameMs:f,cpuSubmissionMs:cpuMs.summary(),gpuMs:gpu.samples.summary(),gpuSupported:!!gpu.ext,gpuDisjointEvents:gpu.disjointEvents,
      sampleWindowCapacity:frameMs.values.length,samplingMode:'Rolling window; reset at each benchmark sample phase',discardedFrameSamples:Math.max(0,frameMs.totalCount-frameMs.count),
      gpuPendingQueries:gpu.pending.length,gpuActiveQuery:!!gpu.active,
      drawCalls:counters.calls??0,submittedTriangles:counters.triangles??0,textureObjects:renderer.info.memory.textures,geometryObjects:renderer.info.memory.geometries,
      passCpuMs:Object.fromEntries([...passTimes].map(([name,w])=>[name,w.summary()])),
      gpuNote:gpu.ext?'Asynchronous elapsed GPU draw time; excludes browser composition/presentation. Pending queries at snapshot are not included.':'GPU timer extension unavailable; no estimated GPU ms substituted.',
      cpuNote:'Wall-clock application update + render submission; not full browser CPU usage.'};return lastSnapshot;},
    dispose(){gpu.dispose();}
  };
}
