import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createUncannyPigeonGeometry,applyUncannyPigeonAppearance,createPigeonActorFactory,createPigeonGaze}=await import('../v60/shared/pigeon.js');

async function sourceAsset(){
  const b=await readFile(new URL('../assets/pigeon.glb',import.meta.url));
  const jsonLength=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+jsonLength).toString()),binary=b.subarray(28+jsonLength);
  const dimensions={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},types={5126:Float32Array,5123:Uint16Array,5125:Uint32Array};
  function accessor(index){const a=j.accessors[index],v=j.bufferViews[a.bufferView],T=types[a.componentType],size=dimensions[a.type],offset=(v.byteOffset||0)+(a.byteOffset||0);return new THREE.BufferAttribute(new T(binary.buffer.slice(binary.byteOffset+offset,binary.byteOffset+offset+a.count*size*T.BYTES_PER_ELEMENT)),size);}
  const skin=j.skins[0],names={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',TEXCOORD_2:'uv2',TEXCOORD_3:'uv3',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight'};
  const objects=j.nodes.map((node,i)=>{
   let object;
   if(node.mesh!==undefined){const primitive=j.meshes[node.mesh].primitives[0],geometry=new THREE.BufferGeometry();for(const [name,index]of Object.entries(primitive.attributes))geometry.setAttribute(names[name],accessor(index));geometry.setIndex(accessor(primitive.indices));
    geometry.morphTargetsRelative=true;geometry.morphAttributes.position=primitive.targets.map(t=>accessor(t.POSITION));geometry.morphAttributes.normal=primitive.targets.map(t=>accessor(t.NORMAL));object=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.82}));
   }else object=skin.joints.includes(i)?new THREE.Bone():new THREE.Group();
   object.name=node.name||'';if(node.translation)object.position.fromArray(node.translation);if(node.rotation)object.quaternion.fromArray(node.rotation);if(node.scale)object.scale.fromArray(node.scale);if(node.matrix)object.applyMatrix4(new THREE.Matrix4().fromArray(node.matrix));return object;
  });
  j.nodes.forEach((node,i)=>(node.children||[]).forEach(child=>objects[i].add(objects[child])));
  const scene=new THREE.Group();for(const index of j.scenes[j.scene||0].nodes)scene.add(objects[index]);scene.updateMatrixWorld(true);
  const inverse=accessor(skin.inverseBindMatrices).array;const skeleton=new THREE.Skeleton(skin.joints.map(i=>objects[i]),skin.joints.map((_,i)=>new THREE.Matrix4().fromArray(inverse,i*16)));
  for(const node of objects)if(node.isSkinnedMesh)node.bind(skeleton,new THREE.Matrix4());scene.updateMatrixWorld(true);skeleton.update();return{scene,animations:[]};
}
const source=await sourceAsset();let sourceMesh;source.scene.traverse(n=>{if(n.isSkinnedMesh)sourceMesh=n;});

test('V60 close adult changes actual eye sockets while retaining source topology, feet, feather UVs and blink',()=>{
 const original=sourceMesh.geometry,positions=original.attributes.position.array.slice(),blink=original.morphAttributes.position[0].array.slice();
 const changed=createUncannyPigeonGeometry(original);
 assert.notEqual(changed,original);assert.equal(changed.index.count,20784);assert.equal(changed.attributes.position.count,4145);
 assert.deepEqual(changed.attributes.uv.array,original.attributes.uv.array);assert.deepEqual(changed.attributes.skinIndex.array,original.attributes.skinIndex.array);
 assert.deepEqual(original.attributes.position.array,positions);assert.deepEqual(original.morphAttributes.position[0].array,blink);
 assert.equal(changed.morphAttributes.position[0].count,4145);assert.equal(changed.morphTargetsRelative,true);assert.equal(changed.morphAttributes.normal[0].count,4145);
 let left=0,right=0,feet=0,forward=0;for(let i=0;i<original.attributes.position.count;i++){
  const x=original.attributes.position.getX(i),y=original.attributes.position.getY(i),z=original.attributes.position.getZ(i),nx=changed.attributes.position.getX(i);
  if(changed.attributes.pigeonOrganic.getX(i)>.5){forward+=changed.attributes.position.getZ(i)-z;if(x<0){assert.ok(nx<x);left++;}else{assert.ok(nx>x);right++;}}
  if(y<.4){assert.equal(nx,x);assert.equal(changed.attributes.position.getY(i),y);assert.equal(changed.attributes.position.getZ(i),z);feet++;}
 }
 assert.ok(left>40&&right>40);assert.ok(feet>1500);assert.ok(forward/(left+right)>.007,'original eye sockets move forward enough for a frontal stare');
 assert.ok(changed.userData.uncannyPigeon.maxSourceDisplacement<.026,'bounded organic deformation, not a giant replacement head');
 assert.equal(changed.userData.uncannyPigeon.extraTriangles,0);assert.equal(original.userData.uncannyPigeon,undefined,'source LOD metadata stays untouched');assert.equal(createUncannyPigeonGeometry(original),changed,'shared once per original geometry');
 for(const value of changed.morphAttributes.position[0].array)assert.ok(Number.isFinite(value));
});

test('V60 damp face/eye material composes the reveal shader without extra passes or texture allocation',()=>{
 const rig=new THREE.Group(),material=new THREE.MeshStandardMaterial(),sentinel=new THREE.Texture();material.map=sentinel;
 material.onBeforeCompile=shader=>{shader.fragmentShader='// pre-existing visibility gate\n'+shader.fragmentShader;};material.customProgramCacheKey=()=> 'reveal-observer';
 rig.add(new THREE.Mesh(sourceMesh.geometry,material));const result=applyUncannyPigeonAppearance(rig);
 assert.equal(rig.children.length,1);assert.equal(material.map,sentinel);assert.equal(result.extraDrawCalls,0);assert.equal(result.extraTextures,0);assert.equal(result.extraLights,0);
 const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.startsWith('varying vec4 vPigeonOrganic;\n// pre-existing visibility gate'));
 assert.ok(shader.fragmentShader.includes('roughnessFactor=mix(roughnessFactor,.035,pigeonEye)'));
 assert.ok(shader.vertexShader.includes('vPigeonOrganic=vec4(pigeonOrganic,uv)'));assert.ok(shader.fragmentShader.includes('pigeonPupil*pigeonOrb*.98'),'dark pupil remains inside the avian iris rim');
 assert.ok(material.customProgramCacheKey().includes('reveal-observer|hf60-organic-adult'));
});

test('V60 stare holds an eye line then catches up without continuous whole-body turret turning',()=>{
 const gaze=createPigeonGaze();for(let i=0;i<15;i++)gaze.update(1/60,.7,.2);
 assert.equal(gaze.state.yaw,0);assert.equal(gaze.state.saccades,0);
 for(let i=0;i<30;i++)gaze.update(1/60,.7,.2);
 assert.ok(gaze.state.yaw>.64);assert.ok(gaze.state.yaw<.71);assert.equal(gaze.state.saccades,1);
 const before={...gaze.state};gaze.update(NaN,-.7,-.2);assert.deepEqual(gaze.state,before);
 gaze.reset();assert.deepEqual(gaze.state,{yaw:0,pitch:0,saccades:0});
});

test('V60 actor factory gives independent organic rigs and shared immutable geometry without changing far source',()=>{
 const before=sourceMesh.geometry.attributes.position.array.slice(),factory=createPigeonActorFactory(source);
 const first=factory({name:'first'});const second=factory({name:'second',position:[1,0,0]});
 let one,two;first.group.traverse(n=>{if(n.isSkinnedMesh)one=n;});second.group.traverse(n=>{if(n.isSkinnedMesh)two=n;});
 assert.notEqual(one.skeleton,two.skeleton);assert.notEqual(one.material,two.material);assert.equal(one.geometry,two.geometry);assert.notEqual(one.geometry,sourceMesh.geometry);
 assert.deepEqual(sourceMesh.geometry.attributes.position.array,before);assert.equal(first.diagnostics.organicAppearance.extraDrawCalls,0);
 const camera=new THREE.PerspectiveCamera();camera.position.set(.6,.6,.8);const originalYaw=first.group.rotation.y;
 for(let i=0;i<180;i++)first.update(1/60,camera);
 assert.equal(first.group.rotation.y,originalYaw);assert.ok(first.diagnostics.saccades>1);
 first.reset();assert.equal(first.diagnostics.phase,'idle');first.dispose();second.update(1/60,camera);second.dispose();
});


test('V60 facility asset URLs retain GitHub Pages repository subpath',async()=>{
 const file=await readFile(new URL('../v60/chapter01/facility.js',import.meta.url),'utf8');
 const glb=file.match(/new URL\('([^']*assets\/pigeon\.glb)'/);
 const lod=file.match(/new URL\('([^']*assets\/pigeon-lod-)'/);
 assert.ok(glb);assert.ok(lod);
 const deployed='https://example.test/human-farm-049/v60/chapter01/facility.js';
 assert.equal(new URL(glb[1],deployed).href,'https://example.test/human-farm-049/assets/pigeon.glb');
 for(const level of ['medium','far','distant-v32'])assert.equal(new URL(lod[1]+level+'.json',deployed).href,'https://example.test/human-farm-049/assets/pigeon-lod-'+level+'.json');
});
