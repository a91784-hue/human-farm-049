import {register} from 'node:module';register('./node-import-map.mjs',import.meta.url);
import fs from 'node:fs/promises';import {fileURLToPath} from 'node:url';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:2048,height:2048,close(){}});globalThis.ProgressEvent=class{};
const THREE=await import('room-module-2'),{GLTFLoader}=await import('room-module-23'),{prepareCaptiveAssets,createSubject}=await import('../v70/shared/captive.js');
class L extends GLTFLoader{async loadAsync(url){let b=await fs.readFile(fileURLToPath(url));return this.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}}
await prepareCaptiveAssets({loader:new L()});const a=createSubject(THREE,{id:'048',variant:3,position:[-1.4,-.13,-4.15],rotation:Math.PI/2});a.setTime(.5);
for(const b of a.bones.filter(b=>/Head|Eye|Nose|Clavicle|Pelvis/.test(b.name)))console.log(b.name,b.getWorldPosition(new THREE.Vector3()).toArray());
for(const m of a.meshes){let box=new THREE.Box3();const p=new THREE.Vector3();for(let i=0;i<m.geometry.attributes.position.count;i++){m.getVertexPosition(i,p);p.applyMatrix4(m.matrixWorld);box.expandByPoint(p);}console.log('mesh',m.name,m.material.name,box.min.toArray(),box.max.toArray());}
for(const variant of[3,4]){const s=createSubject(THREE,{variant,position:variant===3?[-7.1,0,-34]:[-6.95,0,-37.6],rotation:Math.PI/2,pose:'seated'});s.setTime(.5);console.log('seated',variant,s.bones.find(b=>/Pelvis$/.test(b.name)).getWorldPosition(new THREE.Vector3()).toArray());}
