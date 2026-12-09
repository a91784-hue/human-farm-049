import * as THREE from 'room-module-2';
import {applyDecayMaterial} from './decay.js?v=20261209.70';

// Source meshes are the actual licensed bed/desk assets already loaded by the
// campaign. Their original buffers and image maps remain shared and unmodified.
export const CELL_FURNISHING_LAYOUT=Object.freeze({
  bedPosition:Object.freeze([1.08,0,4.45]),tablePosition:Object.freeze([-1.31,0,4.66]),
  tableYaw:Math.PI/2,tableTop:.75,mattressTop:.565,
  hideModelIds:Object.freeze(['bed','desk','chair','wardrobe','fridge','kitchen','bottle','notebook','notebook-stacked','mug']),
  replaceColliderIds:Object.freeze(['single-bed','desk','chair','wardrobe','fridge','kitchen'])
});

export function createCellFurnishings({bedSource,deskSource,metalMaterial}={}){
  if(!bedSource||!deskSource)throw new Error('Cell furnishings require the original bed and desk GLTF scenes.');
  const group=new THREE.Group();group.name='049_aged_cell_furnishings';
  const bed=new THREE.Group();bed.name='049_iron_bed';bed.position.fromArray(CELL_FURNISHING_LAYOUT.bedPosition);group.add(bed);
  const table=new THREE.Group();table.name='049_salvaged_table';table.position.fromArray(CELL_FURNISHING_LAYOUT.tablePosition);table.rotation.y=CELL_FURNISHING_LAYOUT.tableYaw;group.add(table);
  const ownedMaterials=new Set(),ownedGeometry=new Set(),materialCache=new Map();
  const diagnostics={sourceBedMeshes:[],sourceTableMeshes:[],authoredTriangles:0,frameTriangles:0,drawCalls:0,newTextures:0,sourceGeometryModified:false,sourceImagesModified:false};
  function cloth(source){
    if(materialCache.has(source))return materialCache.get(source);
    const m=source.clone();m.name='cell_stained_original_bedding';m.color.set('#a1a08a');m.roughness=.97;m.metalness=0;m.envMapIntensity=.055;
    applyDecayMaterial(m,{kind:'cloth',strength:1.18,scale:.72});ownedMaterials.add(m);materialCache.set(source,m);return m;
  }
  const tableMaterial=new THREE.MeshStandardMaterial({name:'cell_table_worn_enamel',color:'#625e48',metalness:.26,roughness:.91,envMapIntensity:.06});
  applyDecayMaterial(tableMaterial,{kind:'metal',strength:1.2,scale:.8});ownedMaterials.add(tableMaterial);
  function copySelected(source,parent,predicate,materialFactory,list){
    source.updateMatrixWorld(true);const inverse=new THREE.Matrix4().copy(source.matrixWorld).invert();let count=0;
    source.traverse(node=>{
      if(!node.isMesh)return;
      const materials=Array.isArray(node.material)?node.material:[node.material];
      if(materials.length!==1||!predicate(node,materials[0]))return;
      const mesh=new THREE.Mesh(node.geometry,materialFactory(materials[0]));mesh.name='cell_source_'+node.name;
      mesh.matrix.copy(inverse).multiply(node.matrixWorld);
      // Raise only the authored folded blanket slightly. No improvised body
      // geometry is added; a sleeper must be framed/occluded by this bedding.
      if(/Comforter_Low/i.test(node.name))mesh.matrix.premultiply(new THREE.Matrix4().makeTranslation(0,.055,0));
      mesh.matrixAutoUpdate=false;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
      diagnostics.authoredTriangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;
      list.push(node.name);count++;
    });return count;
  }
  const beddingCount=copySelected(bedSource,bed,node=>/Pillows_Low|Sheet_Low|Comforter_Low/i.test(node.name),cloth,diagnostics.sourceBedMeshes);
  const tableCount=copySelected(deskSource,table,(node,m)=>/^Table1$/i.test(m.name),()=>tableMaterial,diagnostics.sourceTableMeshes);
  if(beddingCount<2||tableCount===0){for(const m of ownedMaterials)m.dispose();throw new Error('Unmerged source bedding / Table1 geometry was not available; do not replace it with generated box furniture.');}

  // A small welded support, built to the original mattress dimensions. The
  // high-detail authored fabric remains the dominant visible bed surface.
  const iron=metalMaterial?.clone()||new THREE.MeshStandardMaterial();iron.name='cell_bed_oxidised_iron';iron.color.set('#594734');iron.roughness=.89;iron.metalness=.46;iron.envMapIntensity=.06;
  applyDecayMaterial(iron,{kind:'metal',strength:1.28,scale:.76});ownedMaterials.add(iron);
  const parts=[];
  function rod(a,b,r=.018,segments=8){const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av),g=new THREE.CylinderGeometry(r,r,delta.length(),segments,1);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));g.translate(...av.add(bv).multiplyScalar(.5).toArray());parts.push(g);}
  function bentEnd(z,height){
    const path=new THREE.CurvePath(),point=(x,y)=>new THREE.Vector3(x,y,z);
    path.add(new THREE.LineCurve3(point(-.568,.015),point(-.568,height-.075)));
    path.add(new THREE.QuadraticBezierCurve3(point(-.568,height-.075),point(-.568,height),point(-.493,height)));
    path.add(new THREE.LineCurve3(point(-.493,height),point(.493,height)));
    path.add(new THREE.QuadraticBezierCurve3(point(.493,height),point(.568,height),point(.568,height-.075)));
    path.add(new THREE.LineCurve3(point(.568,height-.075),point(.568,.015)));
    parts.push(new THREE.TubeGeometry(path,32,.022,8,false));
    for(const x of[-.36,-.12,.12,.36])rod([x,.29,z],[x,height-.015,z],.009,6);
    rod([-.568,.285,z],[.568,.285,z],.019);
    for(const x of[-.568,.568])rod([x,0,z],[x,.025,z],.036,8);
  }
  bentEnd(1.023,.96);bentEnd(-1.023,.58);
  for(const x of[-.552,.552])rod([x,.282,-1.023],[x,.282,1.023],.023);
  for(const z of[-.82,-.4,0,.4,.82])rod([-.548,.284,z],[.548,.284,z],.012,6);
  // Small fastener heads establish welded/assembled construction at the joints.
  for(const x of[-.568,.568])for(const z of[-1.023,1.023])rod([x-.028,.285,z],[x+.028,.285,z],.026,6);
  const arrays={position:[],normal:[],uv:[]};let vertexCount=0;
  for(const original of parts){const g=original.index?original.toNonIndexed():original;vertexCount+=g.attributes.position.count;for(const key of Object.keys(arrays))arrays[key].push(g.attributes[key].array);if(g!==original)g.dispose();original.dispose();}
  const frameGeometry=new THREE.BufferGeometry();
  for(const[key,stride]of[['position',3],['normal',3],['uv',2]]){const values=new Float32Array(vertexCount*stride);let offset=0;for(const array of arrays[key]){values.set(array,offset);offset+=array.length;}frameGeometry.setAttribute(key,new THREE.BufferAttribute(values,stride));}
  frameGeometry.computeBoundingBox();frameGeometry.computeBoundingSphere();ownedGeometry.add(frameGeometry);
  const frame=new THREE.Mesh(frameGeometry,iron);frame.name='049_welded_iron_support';frame.castShadow=true;frame.receiveShadow=true;bed.add(frame);diagnostics.frameTriangles=vertexCount/3;
  group.updateMatrixWorld(true);
  const boundsFor=(object,id)=>{const box=new THREE.Box3().setFromObject(object);return {id,minX:box.min.x-.015,maxX:box.max.x+.015,minZ:box.min.z-.015,maxZ:box.max.z+.015};};
  const colliders=[boundsFor(bed,'cell-iron-bed'),boundsFor(table,'cell-table')];
  group.traverse(o=>{if(o.isMesh)diagnostics.drawCalls++;});
  const sleepingSurface=Object.freeze({mattressTop:.565,pillowCenter:Object.freeze([1.08,.73,5.20]),blanketTop:.751,headPosition:Object.freeze([1.08,.76,5.14]),bodyVisibility:'occlude below authored blanket; never show a floating full-body pose'});
  let disposed=false;
  return {group,bed,table,colliders,hideModelIds:[...CELL_FURNISHING_LAYOUT.hideModelIds],replaceColliderIds:[...CELL_FURNISHING_LAYOUT.replaceColliderIds],sleepingSurface,diagnostics,
    dispose(){if(disposed)return;disposed=true;group.removeFromParent();for(const geometry of ownedGeometry)geometry.dispose();for(const material of ownedMaterials)material.dispose();}
  };
}


export const CAPTIVE_SEAT_PLACEMENTS=Object.freeze([
  Object.freeze({id:'050',position:Object.freeze([-7.1002,0,-34.0002]),yaw:Math.PI/2,seatHeight:.44}),
  Object.freeze({id:'051',position:Object.freeze([-6.9502,0,-37.6002]),yaw:Math.PI/2,seatHeight:.46})
]);

/** Actual licensed chair meshes support the seated actor clips; no new prop geometry.
 * Accepts raw GLTF scene or the preserved models.get('chair').group. Placements
 * are local to the farm parent (the campaign farm parent is at world origin).
 */
export function createCaptiveSeatSupports(parent,{chairSource,placements=CAPTIVE_SEAT_PLACEMENTS}={}){
  if(!chairSource)throw new Error('Captive seats require the existing authored chair GLTF.');
  const group=new THREE.Group();group.name='captive_authored_seat_supports';
  const ownedMaterials=new Set(),materialCache=new Map(),originals=[],probe=new THREE.Group();
  chairSource.updateMatrixWorld(true);const inverse=new THREE.Matrix4().copy(chairSource.matrixWorld).invert();
  chairSource.traverse(node=>{if(!node.isMesh)return;const relative=new THREE.Matrix4().copy(inverse).multiply(node.matrixWorld);const mesh=new THREE.Mesh(node.geometry,node.material);mesh.matrix.copy(relative);mesh.matrixAutoUpdate=false;probe.add(mesh);originals.push({node,relative});});
  if(!originals.length)throw new Error('The authored chair contains no mesh geometry.');
  probe.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(probe),height=bounds.max.y-bounds.min.y;
  const ray=new THREE.Raycaster(new THREE.Vector3(0,bounds.max.y+1,0),new THREE.Vector3(0,-1,0));
  const hits=ray.intersectObject(probe,true).filter(hit=>hit.point.y>bounds.min.y+height*.25&&hit.point.y<bounds.min.y+height*.7);
  const rawSeatY=hits[0]?.point.y;
  if(!Number.isFinite(rawSeatY)||rawSeatY<=bounds.min.y)throw new Error('Unable to locate an authored chair seat under the actor; inspect the source instead of guessing.');
  const seatMatrices=placements.map(placement=>{
    const scale=(placement.seatHeight??.45)/(rawSeatY-bounds.min.y),position=new THREE.Vector3(...placement.position);
    const matrix=new THREE.Matrix4().compose(position,new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),placement.yaw??Math.PI/2),new THREE.Vector3(scale,scale,scale));
    matrix.multiply(new THREE.Matrix4().makeTranslation(0,-bounds.min.y,0));return {matrix,scale,placement};
  });
  const adapt=source=>{if(materialCache.has(source))return materialCache.get(source);const m=source.clone();m.name='captive_seat_'+source.name;m.color.multiply(new THREE.Color('#a2a38c'));m.roughness=Math.max(m.roughness,.88);m.envMapIntensity=.06;applyDecayMaterial(m,{kind:/pillow|cloth|cushion/i.test(source.name)?'cloth':'generic',strength:.85,scale:.8});materialCache.set(source,m);ownedMaterials.add(m);return m;};
  let triangles=0;
  for(const {node,relative}of originals){
    const materials=Array.isArray(node.material)?node.material.map(adapt):adapt(node.material);
    const mesh=new THREE.InstancedMesh(node.geometry,materials,placements.length);mesh.name='actual_captive_chair_'+node.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    seatMatrices.forEach(({matrix},index)=>mesh.setMatrixAt(index,new THREE.Matrix4().copy(matrix).multiply(relative)));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
    triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*placements.length;
  }
  parent?.add(group);group.updateMatrixWorld(true);
  const diagnostics={chairs:placements.length,drawCalls:originals.length,triangles,newGeometry:0,newTextures:0,rawSeatY,rawFloorY:bounds.min.y,seats:seatMatrices.map(({scale,placement})=>({id:placement.id,position:[...placement.position],yaw:placement.yaw??Math.PI/2,scale,seatY:placement.position[1]+(rawSeatY-bounds.min.y)*scale,floorY:placement.position[1]}))};
  let disposed=false;
  return {group,diagnostics,dispose(){if(disposed)return;disposed=true;group.removeFromParent();group.traverse(node=>{if(node.isInstancedMesh)node.dispose();});for(const material of ownedMaterials)material.dispose();}};
}
