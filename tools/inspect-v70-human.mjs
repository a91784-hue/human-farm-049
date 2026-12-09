import {register} from 'node:module';register('./node-import-map.mjs',import.meta.url);
import fs from 'node:fs/promises';import {fileURLToPath} from 'node:url';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:2048,height:2048,close(){}});globalThis.ProgressEvent=class{constructor(type,p={}){this.type=type;Object.assign(this,p);}};
const THREE=await import('room-module-2'),{GLTFLoader}=await import('room-module-23'),{prepareCaptiveAssets,createSubject,createCaptiveResidents,createSleepingCaptive}=await import('../v70/shared/captive.js');
class LocalLoader extends GLTFLoader{async loadAsync(url){const b=await fs.readFile(fileURLToPath(url));return this.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}}
console.log(await prepareCaptiveAssets({loader:new LocalLoader()}));
for(const variant of[3,2]){const a=createSubject(THREE,{id:variant===3?'048':'049',variant});console.log('SUBJECT',a.diagnostics);for(const pose of['standing','walk','seated']){a.setPose(pose);a.setTime(.5);console.log(pose,a.getFootBounds().min.toArray(),a.getFootBounds().max.toArray(),a.head.getWorldPosition(new THREE.Vector3()).toArray());}a.dispose();}
const f=createCaptiveResidents(new THREE.Scene());f.setActive(true);f.startFeeding();for(let i=0;i<50;i++)f.update(.1,{playerPosition:[-5,1.47,-34]});console.log('farm',f.diagnostics);f.dispose();const s=createSleepingCaptive(new THREE.Scene());console.log('sleep',s.head.getWorldPosition(new THREE.Vector3()).toArray());s.dispose();
