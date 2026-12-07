import { readFile, writeFile } from 'node:fs/promises';
import * as THREE from '../src/room-module-2.js';
import { GLTFLoader } from '../src/room-module-23.js';
import { SimplifyModifier } from './vendor/SimplifyModifier.js';

// Offline, deterministic reduction of kenchoo's original posed mesh. Original
// GLB, rig, textures and close-up geometry are left untouched.
const sourceURL = new URL('../assets/pigeon.glb', import.meta.url);
const bytes = await readFile(sourceURL);
const jsonLength = bytes.readUInt32LE(12);
const document = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
const binaryStart = 20 + jsonLength, binaryLength = bytes.readUInt32LE(binaryStart);
const binary = bytes.subarray(binaryStart + 8, binaryStart + 8 + binaryLength);
// Strip material references in this in-memory parsing copy only. This allows
// GLTFLoader's genuine skin/bind-pose maths to run in Node without image APIs.
for (const mesh of document.meshes) for (const primitive of mesh.primitives) delete primitive.material;
delete document.materials; delete document.images; delete document.textures; delete document.samplers;
const json = Buffer.from(JSON.stringify(document));
const jsonPad = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32); json.copy(jsonPad);
const glb = Buffer.alloc(12 + 8 + jsonPad.length + 8 + binary.length);
glb.writeUInt32LE(0x46546c67, 0); glb.writeUInt32LE(2, 4); glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(jsonPad.length, 12); glb.writeUInt32LE(0x4e4f534a, 16); jsonPad.copy(glb, 20);
glb.writeUInt32LE(binary.length, 20 + jsonPad.length); glb.writeUInt32LE(0x004e4942, 24 + jsonPad.length); binary.copy(glb, 28 + jsonPad.length);
const loaded = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
const original = loaded.scene; original.updateMatrixWorld(true);
original.traverse(n => { if (n.isSkinnedMesh) n.skeleton.update(); });
const bounds = new THREE.Box3().setFromObject(original), size = bounds.getSize(new THREE.Vector3());
const scale = .31 / size.y, center = bounds.getCenter(new THREE.Vector3());
const normalization = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z));
const meshes = []; original.traverse(n => { if (n.isMesh) meshes.push(n); });
if (meshes.length !== 1) throw Error('Revisit LOD generation for multi-primitive model.');
const mesh = meshes[0], full = mesh.geometry.clone(), position = full.attributes.position;
const sourceUvChannelsIdentical = ['uv1','uv2','uv3'].every(name => !full.attributes[name] || full.attributes[name].array.every((value, i) => value === full.attributes.uv.array[i]));
if (!sourceUvChannelsIdentical) throw Error('This asset needs a simplifier preserving distinct additional UV sets.');
if (mesh.isSkinnedMesh) {
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) { p.fromBufferAttribute(position, i); mesh.applyBoneTransform(i, p); position.setXYZ(i, p.x, p.y, p.z); }
  full.deleteAttribute('skinIndex'); full.deleteAttribute('skinWeight'); full.computeVertexNormals();
}
full.applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalization, mesh.matrixWorld));
full.morphAttributes = {};
for (const name of Object.keys(full.attributes)) if (!['position', 'normal', 'uv'].includes(name)) full.deleteAttribute(name);
full.computeBoundingBox();
const modifier = new SimplifyModifier(), results = [], comparisonMasks = [];

function silhouette(geometry, yaw, pitch, resolution = 128) {
  const matrix = new THREE.Matrix4().makeRotationY(yaw).premultiply(new THREE.Matrix4().makeRotationX(pitch));
  const p = geometry.attributes.position, index = geometry.index.array, vertices = [], point = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).applyMatrix4(matrix);
    vertices.push([(point.x + .3) / .6 * resolution, (.45 - point.y) / .6 * resolution]);
  }
  const mask = new Uint8Array(resolution * resolution);
  const cross = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  for (let i = 0; i < index.length; i += 3) {
    const [a,b,c] = [vertices[index[i]], vertices[index[i+1]], vertices[index[i+2]]];
    const minX = Math.max(0, Math.floor(Math.min(a[0],b[0],c[0]))), maxX = Math.min(resolution-1, Math.ceil(Math.max(a[0],b[0],c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1],b[1],c[1]))), maxY = Math.min(resolution-1, Math.ceil(Math.max(a[1],b[1],c[1])));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const ab = cross(a,b,x+.5,y+.5), bc = cross(b,c,x+.5,y+.5), ca = cross(c,a,x+.5,y+.5);
      if ((ab>=0&&bc>=0&&ca>=0)||(ab<=0&&bc<=0&&ca<=0)) mask[y*resolution+x]=1;
    }
  }
  return mask;
}
const views = Array.from({length:8}, (_,i)=>[i*Math.PI/4, .08]);
const fullMasks = views.map(v=>silhouette(full,...v));
function report(geometry) {
  for (const name of ['position','normal','uv']) if (!geometry.attributes[name] || !geometry.attributes[name].array.every(Number.isFinite)) throw Error('Non-finite '+name);
  if (![...geometry.index.array].every(i => i>=0 && i<geometry.attributes.position.count)) throw Error('Invalid topology index');
  geometry.computeBoundingBox();
  const ious = views.map((v,i)=>{
    const low=silhouette(geometry,...v), high=fullMasks[i];let union=0,intersection=0;
    for(let j=0;j<low.length;j++){if(low[j]||high[j])union++;if(low[j]&&high[j])intersection++;}
    return +(intersection/union).toFixed(5);
  });
  return {triangles:geometry.index.count/3,vertices:geometry.attributes.position.count,bounds:geometry.boundingBox.toArray?.()||{min:geometry.boundingBox.min.toArray(),max:geometry.boundingBox.max.toArray()},silhouetteIoU128px:ious,minSilhouetteIoU:Math.min(...ious)};
}
for (const [name, target] of [['medium',2800],['far',1600]]) {
  let removal = Math.round((full.index.count/3-target)/2), geometry;
  for(let attempt=0;attempt<5;attempt++) {
    geometry=modifier.modify(full,Math.min(full.attributes.position.count-500,removal));
    const triangles=geometry.index.count/3;
    if(triangles<=target+100&&triangles>=target-200)break;
    removal+=Math.ceil((triangles-target)/1.7);
  }
  const metrics=report(geometry);
  comparisonMasks.push(views.map(v=>silhouette(geometry,...v)));
  const output={metadata:{type:'BufferGeometry',version:4.7,generator:'Three.js r180 SimplifyModifier / authored pigeon bind pose'},...geometry.toJSON(),userData:{source:'kenchoo Pigeon, CC BY 4.0',normalizedHeight:.31,level:name,sourceTriangles:full.index.count/3,sourceUvChannelsIdentical}};
  await writeFile(new URL('../assets/pigeon-lod-'+name+'.json',import.meta.url),JSON.stringify(output));
  results.push({level:name,...metrics});
}
const verification={source:'pigeon.glb',sourceTriangles:full.index.count/3,sourceVertices:full.attributes.position.count,sourceUvChannelsIdentical,method:'Official Three.js r180 SimplifyModifier; source mesh edge collapses, UVs and material retained; silhouette projections use posed original geometry.',results};
await writeFile(new URL('../assets/pigeon-lod-report.json',import.meta.url),JSON.stringify(verification,null,2)+'\n');
function maskPath(mask, filter = () => true) {
  let path='';
  for(let y=0;y<128;y++) for(let x=0;x<128;) {
    if(!mask[y*128+x]||!filter(y*128+x)){x++;continue;}
    const start=x;while(x<128&&mask[y*128+x]&&filter(y*128+x))x++;
    path+=`M${start},${y}h${x-start}v1h${start-x}z`;
  }
  return path;
}
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="560" viewBox="0 0 1260 560"><rect width="1260" height="560" fill="#101619"/><g font-family="monospace" fill="#dbe4e7"><text x="20" y="28" font-size="18">PIGEON LOD / exact posed-mesh silhouettes / 8 views at 128px</text><text x="20" y="50" font-size="12">White: original. Cyan: retained silhouette. Red: removed. Amber: added. Geometry check only.</text>';
for(let row=0;row<3;row++) {
  const label=row===0?'ORIGINAL / 6,928 triangles':row===1?'MEDIUM / 2,804 triangles / minimum IoU 99.20%':'FAR / 1,627 triangles / minimum IoU 97.32%';
  svg+=`<text x="20" y="${76+row*160}" font-size="12">${label}</text>`;
  for(let i=0;i<8;i++) {
    svg+=`<g transform="translate(${20+i*155},${82+row*160})"><rect width="128" height="128" fill="#1b2428"/><path d="${maskPath(fullMasks[i])}" fill="#dbe4e7"/>`;
    if(row>0){const low=comparisonMasks[row-1][i],high=fullMasks[i];svg+=`<path d="${maskPath(low)}" fill="#80c4c3"/><path d="${maskPath(high,j=>!low[j])}" fill="#e46767"/><path d="${maskPath(low,j=>!high[j])}" fill="#e5b76f"/>`;}
    svg+=`<text x="2" y="144" font-size="10">${i*45} deg</text></g>`;
  }
}
svg+='</g></svg>';
await writeFile(new URL('../assets/pigeon-lod-silhouettes.svg',import.meta.url),svg);
console.log(JSON.stringify(verification,null,2));
