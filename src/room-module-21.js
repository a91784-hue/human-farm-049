import * as THREE from 'room-module-2';
import {mergeGeometries} from 'room-module-22';

// Preserve authored vertices, UVs and material maps. Merge only compatible opaque
// rigid pieces sharing one material; do not merge skins, morphs or alpha glass.
export function mergeStaticModel(root){
  root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),buckets=new Map();let before=0,after=0;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;before++;
    const g=mesh.geometry,m=mesh.material;
    let visible=true;for(let p=mesh;p;p=p.parent){if(!p.visible)visible=false;if(p===root)break;}
    const count=g.index?.count??g.attributes.position?.count??0;
    const relative=new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
    // These objects require semantics that a single baked Mesh cannot retain.
    if(!visible||mesh.children.length||mesh.isSkinnedMesh||mesh.isInstancedMesh||Array.isArray(m)||m.transparent||Object.keys(g.morphAttributes).length||g.groups.length||g.drawRange.start!==0||g.drawRange.count<count||relative.determinant()<0)return;
    const attributes=Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,a.array?.constructor.name||'interleaved']).sort();
    const key=JSON.stringify([m.uuid,!!g.index,attributes,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder,mesh.layers.mask]);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(mesh);
  });
  for(const meshes of buckets.values()){
    if(meshes.length<2)continue;
    const geometries=meshes.map(m=>m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,m.matrixWorld)));
    const geometry=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());if(!geometry)continue;
    const merged=new THREE.Mesh(geometry,meshes[0].material);merged.name='batched_'+meshes[0].material.name;
    merged.castShadow=meshes[0].castShadow;merged.receiveShadow=meshes[0].receiveShadow;merged.renderOrder=meshes[0].renderOrder;merged.layers.mask=meshes[0].layers.mask;root.add(merged);
    for(const m of meshes)m.removeFromParent();
  }
  root.traverse(o=>{if(o.isMesh)after++;});return{before,after,reduced:before-after};
}

export function freezeStaticTransforms(root,exceptions=new Set()){
  root.updateMatrixWorld(true);root.traverse(o=>{if(exceptions.has(o)||o.isCamera)return;o.updateMatrix();o.matrixAutoUpdate=false;});
}
