import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {applyDecayMaterial}=await import('../v70/shared/decay.js');
function compiled(){const map=new THREE.Texture(),normalMap=new THREE.Texture(),material=new THREE.MeshStandardMaterial({map,normalMap});applyDecayMaterial(material,{strength:1.3});const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>'};material.onBeforeCompile(shader);return {material,map,normalMap,shader};}

test('V70 surface ageing preserves authored PBR detail and cannot add pale camouflage chips',()=>{
 const {material,map,normalMap,shader}=compiled();assert.equal(material.map,map);assert.equal(material.normalMap,normalMap);
 assert.equal((shader.fragmentShader.match(/texture2D\(/g)||[]).length,1);
 assert.ok(shader.fragmentShader.includes('min(diffuseColor.rgb,hfStain)'));
 assert.ok(!shader.fragmentShader.includes('vec3(0.33,0.315,0.245)'));
 assert.ok(shader.fragmentShader.includes('min(0.24,'));assert.ok(!shader.fragmentShader.includes('smoothstep(0.28,0.86,hfD.r)'));
 assert.equal(material.customProgramCacheKey().endsWith('hf70-decay-fine-runoff-3'),true);
});

test('V70 runoff field has fine detail and thin vertical trails without a hard repeat boundary',()=>{
 const {shader}=compiled(),texture=shader.uniforms.hfDecayMap.value,{data,width:n,height}=texture.image;
 assert.equal(n,256);assert.equal(height,256);assert.equal(data.length,256*256*4);assert.equal(texture.wrapS,THREE.RepeatWrapping);
 const metrics=channel=>{let dx=0,dy=0,edge=0;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=data[(y*n+x)*4+channel];dx+=Math.abs(a-data[(y*n+(x+1)%n)*4+channel]);dy+=Math.abs(a-data[(((y+1)%n)*n+x)*4+channel]);if(x===n-1)edge+=Math.abs(a-data[y*n*4+channel]);}return {dx:dx/(n*n*255),dy:dy/(n*n*255),edge:edge/(n*255)};};
 const dirt=metrics(0),trail=metrics(1);assert.ok(dirt.dx>.025&&dirt.dy>.025,'dirt retains small-scale detail rather than large smooth islands');
 assert.ok(trail.dx/trail.dy>8,'water trails vary horizontally much faster than vertically');assert.ok(trail.edge<trail.dx*1.6,'tile seam is no stronger than ordinary texture detail');
 const next=compiled();assert.equal(next.shader.uniforms.hfDecayMap.value,texture);
});
