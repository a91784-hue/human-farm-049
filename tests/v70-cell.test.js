import {register} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createCellFurnishings,CELL_FURNISHING_LAYOUT,createCaptiveSeatSupports}=await import('../v70/shared/cell-furnishings.js');
const {buildArchitecture:oldArchitecture}=await import('../v60/chapter02/architecture.js');
const {buildArchitecture:newArchitecture}=await import('../v70/chapter02/architecture.js');

// Read the actual authored GLB mesh buffers without loading browser image APIs.
// Materials use Texture sentinels so shared-map preservation is testable.
async function rawScene(filename){
 const bytes=await readFile(new URL('../assets/'+filename,import.meta.url));const jsonLength=bytes.readUInt32LE(12),data=JSON.parse(bytes.subarray(20,20+jsonLength).toString());
 const binStart=20+jsonLength+8,root=new THREE.Group();
 const component={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array},width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
 const materials=data.materials.map(m=>{const result=new THREE.MeshStandardMaterial({name:m.name});if(m.pbrMetallicRoughness?.baseColorTexture)result.map=new THREE.Texture();return result;});
 const attribute=index=>{const a=data.accessors[index],view=data.bufferViews[a.bufferView],ArrayType=component[a.componentType],n=a.count*width[a.type];assert.equal(view.byteStride,undefined);const start=binStart+(view.byteOffset||0)+(a.byteOffset||0),copy=bytes.subarray(start,start+n*ArrayType.BYTES_PER_ELEMENT);const buffer=copy.buffer.slice(copy.byteOffset,copy.byteOffset+copy.byteLength);return new THREE.BufferAttribute(new ArrayType(buffer),width[a.type]);};
 for(const node of data.nodes){if(node.mesh===undefined)continue;const parent=new THREE.Group();parent.name=node.name||'';if(node.translation)parent.position.fromArray(node.translation);if(node.rotation)parent.quaternion.fromArray(node.rotation);if(node.scale)parent.scale.fromArray(node.scale);root.add(parent);
  for(const primitive of data.meshes[node.mesh].primitives){const geometry=new THREE.BufferGeometry();for(const[gl,name]of[['POSITION','position'],['NORMAL','normal'],['TEXCOORD_0','uv']])if(primitive.attributes[gl]!==undefined)geometry.setAttribute(name,attribute(primitive.attributes[gl]));if(primitive.indices!==undefined)geometry.setIndex(attribute(primitive.indices));const mesh=new THREE.Mesh(geometry,materials[primitive.material]);mesh.name=node.name||'';parent.add(mesh);}
 }
 return root;
}
const fixtures=async()=>({bedSource:await rawScene('single-bed.glb'),deskSource:await rawScene('office-desk.glb')});

test('V70 cell selects authored bedding/table only and keeps original source assets intact',async()=>{
 const sources=await fixtures(),originalGeometry=new Set(),originalMaterials=new Set();for(const root of Object.values(sources))root.traverse(o=>{if(o.isMesh){originalGeometry.add(o.geometry);originalMaterials.add(o.material);}});
 const cell=createCellFurnishings(sources);assert.equal(cell.diagnostics.sourceBedMeshes.length,3);assert.equal(cell.diagnostics.sourceTableMeshes.length,1);assert.equal(cell.diagnostics.drawCalls,5);assert.equal(cell.diagnostics.authoredTriangles,20045);
 assert.ok(cell.diagnostics.sourceBedMeshes.every(name=>!/Frame|Cover_Low/.test(name)));assert.equal(cell.diagnostics.newTextures,0);
 cell.group.traverse(o=>{if(o.isMesh&&o.name.startsWith('cell_source_')){assert.ok(originalGeometry.has(o.geometry));assert.ok(!originalMaterials.has(o.material));}});
 for(const root of Object.values(sources))root.traverse(o=>{assert.equal(o.visible,true);if(o.isMesh)assert.equal(o.material.userData.hfDecay,undefined);});
 const beddingSource=[...originalMaterials].find(m=>m.name==='Nordli_Fabrics'),bedding=cell.bed.children.find(o=>o.name.startsWith('cell_source_'));assert.equal(bedding.material.map,beddingSource.map);
 assert.deepEqual(cell.bed.position.toArray(),[1.08,0,4.45]);assert.deepEqual(cell.table.position.toArray(),[-1.31,0,4.66]);
 assert.ok(cell.hideModelIds.includes('kitchen')&&cell.hideModelIds.includes('wardrobe')&&cell.hideModelIds.includes('desk'));
 let sourceDisposed=0;for(const geometry of originalGeometry)geometry.addEventListener('dispose',()=>sourceDisposed++);cell.dispose();cell.dispose();assert.equal(sourceDisposed,0);
});

test('V70 cell furniture is grounded and leaves the playable centre aisle open',async()=>{
 const cell=createCellFurnishings(await fixtures());cell.group.updateMatrixWorld(true);
 const bedBounds=new THREE.Box3().setFromObject(cell.bed),tableBounds=new THREE.Box3().setFromObject(cell.table);
 assert.ok(Math.abs(bedBounds.min.y)<1e-5);assert.ok(Math.abs(tableBounds.min.y)<1e-5);assert.ok(Math.abs(tableBounds.max.y-.75)<1e-6);
 for(const collider of cell.colliders){assert.ok(collider.minX>-1.75&&collider.maxX<1.75);assert.ok(collider.minZ>3&&collider.maxZ<5.8);assert.ok(!(collider.minX<.18&&collider.maxX>-.18));}
 assert.equal(cell.sleepingSurface.mattressTop,.565);assert.deepEqual(CELL_FURNISHING_LAYOUT.replaceColliderIds,['single-bed','desk','chair','wardrobe','fridge','kitchen']);
 cell.dispose();
});

test('V70 concrete cell keeps every existing wall, door, floor and window collision boundary',()=>{
 const before=oldArchitecture(new THREE.Scene()),after=newArchitecture(new THREE.Scene());
 assert.deepEqual(after.colliders,before.colliders);assert.deepEqual(after.floorZones,before.floorZones);assert.deepEqual(after.construction,before.construction);
 assert.equal(after.group.name,'049_concrete_holding_cell');assert.equal(after.lights.length,before.lights.length);
 assert.equal(after.lights.find(l=>l.name==='warm_ceiling_practical').width,.1);
 assert.equal(after.lights.find(l=>l.name==='warm_ceiling_practical').height,1.02);
});


test('V70 captive seats use real chair meshes with grounded feet and measured hip-height support',async()=>{
 const raw=await rawScene('modern_arm_chair_01.glb'),source=new THREE.Group();source.position.set(-.85,0,4.55);source.rotation.y=-Math.PI/2;source.scale.setScalar(.84);source.visible=false;source.add(raw);
 const parent=new THREE.Group(),supports=createCaptiveSeatSupports(parent,{chairSource:source});
 assert.equal(supports.diagnostics.chairs,2);assert.equal(supports.diagnostics.drawCalls,2);assert.equal(supports.diagnostics.newGeometry,0);assert.equal(supports.diagnostics.newTextures,0);
 assert.ok(Math.abs(supports.diagnostics.rawSeatY-.53676)<.0001);assert.ok(Math.abs(supports.diagnostics.seats[0].seatY-.44)<1e-6);assert.ok(Math.abs(supports.diagnostics.seats[1].seatY-.46)<1e-6);
 const sourceGeometry=new Set();raw.traverse(node=>{if(node.isMesh)sourceGeometry.add(node.geometry);});
 const instanceBounds=[new THREE.Box3(),new THREE.Box3()];
 supports.group.traverse(node=>{if(!node.isInstancedMesh)return;assert.ok(sourceGeometry.has(node.geometry));node.geometry.computeBoundingBox();for(let i=0;i<2;i++){const matrix=new THREE.Matrix4();node.getMatrixAt(i,matrix);instanceBounds[i].union(node.geometry.boundingBox.clone().applyMatrix4(matrix));}});
 assert.ok(instanceBounds.every(box=>Math.abs(box.min.y)<1e-6),'all chair feet contact the farm floor');
 assert.equal(source.visible,false);assert.deepEqual(source.position.toArray(),[-.85,0,4.55]);
 let disposed=0;for(const geometry of sourceGeometry)geometry.addEventListener('dispose',()=>disposed++);supports.dispose();assert.equal(disposed,0);
});
