import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {applyDecayMaterial,applyDecayToRoot}=await import('../v60/shared/decay.js');
const {drawFacilityTile}=await import('../v60/shared/symbols.js');

test('V60 dirt preserves source PBR maps and composes with existing shader hooks using one shared field',()=>{
 const sourceMap=new THREE.Texture(),normal=new THREE.Texture(),m=new THREE.MeshStandardMaterial({map:sourceMap,normalMap:normal});
 let called=0;m.onBeforeCompile=shader=>{called++;shader.uniforms.existing={value:2};};
 applyDecayMaterial(m,{kind:'metal'});
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>'};
 m.onBeforeCompile(shader);assert.equal(called,1);assert.equal(m.map,sourceMap);assert.equal(m.normalMap,normal);
 assert.ok(shader.vertexShader.includes('instanceMatrix * hfDecayWorld'));
 assert.ok(shader.fragmentShader.includes('hfMould'));assert.ok(shader.uniforms.existing);
 const n=new THREE.MeshStandardMaterial();applyDecayMaterial(n);const other={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <map_fragment>'};n.onBeforeCompile(other);
 assert.equal(shader.uniforms.hfDecayMap.value,other.uniforms.hfDecayMap.value);
 assert.equal(shader.uniforms.hfDecayMap.value.image.data.length,256*256*4);
});

test('V60 furnishing adaptation clones shared materials once and leaves birds/screens untouched',()=>{
 const group=new THREE.Group(),m=new THREE.MeshStandardMaterial({name:'fabric_sheet'}),g=new THREE.BoxGeometry();
 const a=new THREE.Mesh(g,m),b=new THREE.Mesh(g,m);group.add(a,b);
 const bird=new THREE.Group();bird.name='adult_pigeon';const body=new THREE.Mesh(g,m);bird.add(body);group.add(bird);
 const screenMat=new THREE.MeshStandardMaterial({name:'monitor_screen'}),screen=new THREE.Mesh(g,screenMat);group.add(screen);
 const stats=applyDecayToRoot(group);assert.equal(stats.materials,1);assert.notEqual(a.material,m);assert.equal(a.material,b.material);assert.equal(body.material,m);assert.equal(screen.material,screenMat);assert.equal(m.userData.hfDecay,undefined);
});

test('V60 manufactured symbols print identifiers only, with no decorative facility prose',()=>{
 const printed=[];const ctx=new Proxy({fillText(t){printed.push(t);}}, {get(o,k){return k in o?o[k]:()=>{};},set(o,k,v){o[k]=v;return true;}});
 drawFacilityTile(ctx,0,0,256,256,{symbol:'human',id:'049'});drawFacilityTile(ctx,256,0,256,256,{symbol:'eye'});
 assert.deepEqual(printed,['049']);
});

for(const [name,file,fn,args] of [
 ['room','chapter02/architecture.js','buildArchitecture',{}],
 ['corridor','chapter02/scene.js','createChapter02',{ownControlRoom:false}],
 ['control','chapter03/scene.js','createChapter03',{}],
 ['farm','chapter04/scene.js','createChapter04',{}],
 ['street','chapter05/scene.js','createChapter05',{}],
])test('V60 '+name+' art retains the prior playable floor and collision geometry',async()=>{
 const before=await import('../v50/'+file),after=await import('../v60/'+file);
 const a=before[fn](new THREE.Scene(),args),b=after[fn](new THREE.Scene(),args);
 const shape=o=>({floor:o.floorZones,colliders:o.colliders.map(c=>({id:c.id,minX:c.minX,maxX:c.maxX,minZ:c.minZ,maxZ:c.maxZ,disabled:c.disabled}))});
 assert.deepEqual(shape(b),shape(a));
 const root=b.group;let changed=0;root.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.userData?.hfDecay)changed++;});
 assert.ok(changed>0,name+' must show material changes');
});
