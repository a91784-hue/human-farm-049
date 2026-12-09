import * as THREE from 'room-module-2';
import {applyDecayMaterial,applyDecayToRoot} from '../shared/decay.js?v=20261209.70';
import {drawFacilityTile} from '../shared/symbols.js?v=20261209.70';

const UNIT_NUMBERS=['049','050',...Array.from({length:72},(_,i)=>String(i+1).padStart(3,'0')).filter(id=>id!=='049'&&id!=='050')];

// Rusted holding cells and machinery retain the existing physical escape route.
// Occupant staging is supplied by the host; optional footage mounts remain usable.
export function createChapter04(scene,{materials={},models=new Map(),sharedLight=null,createPigeonActor=null,flockGeometry=null}={}){
  const group=new THREE.Group();group.name='chapter04_human_residence_hall';scene.add(group);
  const structure=new THREE.Group();structure.name='farm_static_structure';group.add(structure);
  const nearRooms=new THREE.Group();nearRooms.name='farm_original_asset_interiors';group.add(nearRooms);
  const mediaScreens=[],colliders=[],ownedGeometries=new Set(),ownedMaterials=new Set();
  const anchors={revealDoor:new THREE.Vector3(0,1,-25.65),cell049:new THREE.Vector3(-5.6,1.25,-30.4),
    feedingPanel:new THREE.Vector3(-4.9,1.02,-31.55),conditionWindow:new THREE.Vector3(-5.6,1.25,-34),
    securityCamera:new THREE.Vector3(.8,2.5,-39.2),containmentCamera:new THREE.Vector3(.68,2.5,-47.6),lever:new THREE.Vector3(.67,1.06,-44.8),exit:new THREE.Vector3(11.7,1.1,-49)};
  const floorZones=[
    {id:'farm-central-catwalk',minX:-.8,maxX:.8,minZ:-49.75,maxZ:-25.55,y:-.13},
    {id:'farm-049-spur',minX:-5.75,maxX:.8,minZ:-31.2,maxZ:-29.6,y:-.13},
    {id:'farm-050-spur',minX:-5.75,maxX:.8,minZ:-34.8,maxZ:-33.2,y:-.13},
    {id:'farm-observation-gallery',minX:-5.75,maxX:-4.2,minZ:-35.7,maxZ:-28.6,y:-.13},
    {id:'farm-east-catwalk',minX:-.8,maxX:12.55,minZ:-49.75,maxZ:-48.25,y:-.13},
    {id:'farm-stair-landing',minX:12.1,maxX:14.5,minZ:-50,maxZ:-48,y:-.13},
  ];
  const diagnostics={unitCount:72,levels:3,authoredTriangles:0,staticDrawCalls:0,instancedDrawCalls:0,
    furnitureTriangles:0,furnitureDrawCalls:0,actualFurniture:[],pigeonCount:0,pigeonTriangles:0,
    pigeonMatrixUploads:0,newLights:0,sharedLights:sharedLight?1:0,humanProxies:0,videoMounts:2,
    humanMediaStatus:'host-managed occupant staging; optional footage mounts',graphicalApproval:false,
    layoutMeters:{width:31.6,length:39.7,height:12.4},hiddenUpdatesSkipped:0};
  const material=(name,options)=>{const m=new THREE.MeshStandardMaterial({name,...options});ownedMaterials.add(m);return m;};
  const cloneMaterial=(source,name,options)=>{const m=source?.clone()||new THREE.MeshStandardMaterial();m.name=name;for(const[k,v]of Object.entries(options))m[k]?.isColor?m[k].set(v):m[k]=v;ownedMaterials.add(m);return m;};
  const concrete=cloneMaterial(materials.wallMaterial,'farm_scanned_concrete',{color:'#7b8279',roughness:.95});
  const floor=cloneMaterial(concrete,'farm_worn_epoxy',{color:'#59645a',roughness:.8});floor.normalScale?.set(.11,.11);
  const cellPaint=cloneMaterial(concrete,'farm_cell_aged_paint',{color:'#a0a391',roughness:.9});
  const lowerPaint=cloneMaterial(concrete,'farm_lower_green_paint',{color:'#3b5147',roughness:.9});
  const steel=cloneMaterial(materials.metalMaterial,'farm_galvanized_steel',{color:'#7d8981',metalness:.7,roughness:.53});
  const enamel=material('farm_instrument_enamel',{color:'#7b8b79',roughness:.65,metalness:.28,normalMap:concrete.normalMap,normalScale:new THREE.Vector2(.05,.05)});
  const dark=material('farm_recesses_and_cables',{color:'#111c17',roughness:.91});
  const rust=material('farm_pipe_oxidation',{color:'#514b3c',roughness:.87,metalness:.17});
  const rubber=material('farm_rubber_gaskets',{color:'#101813',roughness:.76});
  const fixture=material('farm_diffuser',{color:'#a6b5a3',emissive:'#a1b69f',emissiveIntensity:.6,roughness:.66});
  const fixtureBanks=[fixture,cloneMaterial(fixture,'farm_mid_diffuser',{}),cloneMaterial(fixture,'farm_far_diffuser',{})];
  const darkFixture=cloneMaterial(fixture,'farm_unlit_diffuser',{color:'#34483a',emissiveIntensity:0});
  const bankAt=z=>z>-37?0:z>-48?1:2;
  const amber=material('farm_machine_status',{color:'#8b6d35',emissive:'#c6983c',emissiveIntensity:.32,roughness:.65});
  const emergency=material('farm_emergency_marker',{color:'#6d4534',emissive:'#b83d20',emissiveIntensity:.25,roughness:.7});
  // Repeated panes use an unlit tint; their frames provide thickness and wear.
  const glass=new THREE.MeshBasicMaterial({name:'farm_real_glass',color:'#172019',transparent:true,opacity:.035,depthWrite:false,side:THREE.FrontSide});ownedMaterials.add(glass);
  for(const m of[concrete,floor,cellPaint,lowerPaint])applyDecayMaterial(m,{strength:1.22});
  for(const m of[steel,enamel,rust])applyDecayMaterial(m,{kind:'metal',strength:1.2});
  const atlas=makeAtlas();ownedMaterials.add(atlas.material);
  const batches=new Map(),unitBatches=new Map();let target=batches;
  const identity=new THREE.Matrix4(),transform=(p=[0,0,0],r=[0,0,0])=>new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(1,1,1));
  function add(geometry,mat,p=[0,0,0],r=[0,0,0],parent=identity,keepUV=false){
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(parent,transform(p,r)));
    const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
    if(!keepUV){const pos=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(pos.count*2);for(let i=0;i<pos.count;i++){
      const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));
      uv[i*2]=ax>ay&&ax>az?pos.getZ(i):pos.getX(i);uv[i*2+1]=ay>ax&&ay>az?pos.getZ(i):pos.getY(i);
    }g.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
    if(!target.has(mat))target.set(mat,[]);target.get(mat).push(g);
  }
  const box=(size,p,mat,r=[0,0,0],parent=identity)=>add(new THREE.BoxGeometry(...size),mat,p,r,parent);
  const cylinder=(radius,length,p,mat,r=[0,0,0],parent=identity,sides=8)=>add(new THREE.CylinderGeometry(radius,radius,length,sides,1),mat,p,r,parent);
  function panel(w,h,d,mat,p,r=[0,0,0],parent=identity){
    const q=.018,x=-w/2,y=-h/2,s=new THREE.Shape();s.moveTo(x+q,y);s.lineTo(x+w-q,y);s.quadraticCurveTo(x+w,y,x+w,y+q);
    s.lineTo(x+w,y+h-q);s.quadraticCurveTo(x+w,y+h,x+w-q,y+h);s.lineTo(x+q,y+h);s.quadraticCurveTo(x,y+h,x,y+h-q);s.lineTo(x,y+q);s.quadraticCurveTo(x,y,x+q,y);
    const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.003,bevelThickness:.003,bevelSegments:1,curveSegments:2,steps:1});g.translate(0,0,-d/2);add(g,mat,p,r,parent);
  }
  function label(tile,w,h,p,r=[0,0,0],parent=identity){
    const g=new THREE.PlaneGeometry(w,h),uv=g.attributes.uv,col=tile%10,row=Math.floor(tile/10),pad=.001;
    for(let i=0;i<uv.count;i++)uv.setXY(i,col*.1+pad+uv.getX(i)*(.1-2*pad),1-(row+1)*.125+pad+uv.getY(i)*(.125-2*pad));
    add(g,atlas.material,p,r,parent,true);
  }
  function merged(parts){
    const count=parts.reduce((sum,g)=>sum+g.attributes.position.count,0),geometry=new THREE.BufferGeometry();
    for(const[name,stride]of[['position',3],['normal',3],['uv',2]]){const data=new Float32Array(count*stride);let offset=0;for(const g of parts){data.set(g.attributes[name].array,offset);offset+=g.attributes[name].array.length;}geometry.setAttribute(name,new THREE.BufferAttribute(data,stride));}
    parts.forEach(g=>g.dispose());geometry.computeBoundingBox();geometry.computeBoundingSphere();ownedGeometries.add(geometry);return geometry;
  }
  function flush(map,parent,instances=null,instanceColors=null){for(const[mat,parts]of map){const geometry=merged(parts);let mesh;
    if(instances){mesh=new THREE.InstancedMesh(geometry,mat,instances.length);instances.forEach((m,i)=>{mesh.setMatrixAt(i,m);if(instanceColors)mesh.setColorAt(i,instanceColors[i]);});mesh.computeBoundingSphere();mesh.computeBoundingBox();diagnostics.instancedDrawCalls++;}
    else{mesh=new THREE.Mesh(geometry,mat);diagnostics.staticDrawCalls++;}
    mesh.name=mat.name+(instances?'_instanced':'_batch');mesh.castShadow=false;mesh.receiveShadow=false;mesh.updateMatrix();mesh.matrixAutoUpdate=false;parent.add(mesh);
    diagnostics.authoredTriangles+=geometry.attributes.position.count/3*(instances?.length||1);
  }}
  const solid=(id,minX,maxX,minZ,maxZ,disabled=false)=>{const c={id,minX,maxX,minZ,maxZ,disabled};colliders.push(c);return c;};

  // Seventy-two complete concrete room volumes, with structural slabs,
  // internal walls, window recesses, service conduits and inset rear doors.
  target=unitBatches;
  box([3.6,.18,5.74],[0,-.09,-2.8],floor);box([3.6,.18,5.74],[0,3.08,-2.8],concrete);
  box([.15,3.08,5.74],[-1.725,1.45,-2.8],cellPaint);box([.15,3.08,5.74],[1.725,1.45,-2.8],cellPaint);
  box([3.6,3.08,.16],[0,1.45,-5.6],cellPaint);
  for(const x of[-1.2875,1.2875])box([1.025,3.08,.22],[x,1.45,0],concrete);
  box([1.55,.65,.22],[0,.235,0],lowerPaint);box([1.55,.92,.22],[0,2.63,0],concrete);
  for(const x of[-.805,.805])box([.065,1.69,.25],[x,1.405,.055],steel);
  for(const y of[.58,2.23])box([1.68,.065,.25],[0,y,.055],steel);
  box([1.54,.028,.1],[0,.64,.166],rubber);box([1.54,.028,.1],[0,2.17,.166],rubber);
  add(new THREE.PlaneGeometry(1.53,1.51),glass,[0,1.405,.11],[0,0,0],identity,true);
  panel(.94,2.1,.045,enamel,[.86,1.0,-5.49]);box([.05,.27,.035],[1.17,1.0,-5.455],steel);
  box([.19,.065,1.2],[0,2.91,-2.9],dark);box([.13,.015,1.1],[0,2.866,-2.9],fixture);
  cylinder(.055,3.45,[0,2.67,.28],steel,[0,0,Math.PI/2]);
  for(const x of[-1.2,1.2])cylinder(.07,.07,[x,2.67,.28],rust,[0,0,Math.PI/2]);
  box([.2,.09,3.8],[-1.52,2.73,-2],steel);
  const units=[],unitInfo=[];
  function unit(position,rotation){const m=transform(position,[0,rotation,0]),index=units.length;units.push(m);unitInfo.push({index,id:UNIT_NUMBERS[index],position,rotation,matrix:m});}
  for(let level=0;level<3;level++)for(const side of[-1,1])for(let bay=0;bay<8;bay++){
    if(level===0&&side===1&&bay===5){unit([9,0,-26],Math.PI);continue;}
    unit([side*6,level*3.3,-30.4-bay*3.6],-side*Math.PI/2);
  }
  for(let level=0;level<3;level++)for(let bay=0;bay<8;bay++)unit([-12.6+bay*3.6,level*3.3,-59],0);
  const unitFixtureGeometry=merged(unitBatches.get(fixture));unitBatches.delete(fixture);
  const isDarkUnit=index=>index>1&&index%5===3;
  flush(unitBatches,structure,units,unitInfo.map(u=>new THREE.Color().setScalar(isDarkUnit(u.index)?.22:1)));
  for(let bank=0;bank<4;bank++){
    const entries=unitInfo.filter(u=>bank===3?isDarkUnit(u.index):!isDarkUnit(u.index)&&bankAt(u.position[2])===bank);
    if(!entries.length)continue;const mesh=new THREE.InstancedMesh(unitFixtureGeometry,bank===3?darkFixture:fixtureBanks[bank],entries.length);
    entries.forEach((u,i)=>mesh.setMatrixAt(i,u.matrix));mesh.name='farm_fixture_bank_'+bank;mesh.computeBoundingBox();mesh.computeBoundingSphere();mesh.updateMatrix();mesh.matrixAutoUpdate=false;structure.add(mesh);
    diagnostics.instancedDrawCalls++;diagnostics.authoredTriangles+=unitFixtureGeometry.attributes.position.count/3*entries.length;
  }
  diagnostics.darkUnits=unitInfo.filter(u=>isDarkUnit(u.index)).length;
  diagnostics.lightingBanks=[.6,.46,.32];target=batches;
  unitInfo.forEach((u,i)=>label(i,.52,.22,[0,2.48,.137],[0,0,0],u.matrix));

  // The hall is a deep service atrium, not a large flat room: lower plant pit,
  // 3.3 m structural levels, outriggers, I-columns, roof trusses and HVAC banks.
  box([31.8,.25,45],[0,-4.7,-43],dark);box([31.8,.22,39.8],[0,12.28,-45.1],concrete);
  for(const x of[-15.8,15.8])box([.24,17.1,39.8],[x,3.75,-45.1],concrete);
  box([31.8,17.1,.24],[0,3.75,-65],concrete);
  // Entrance housing leaves the CH3 tunnel's 1.44 m opening unobstructed.
  for(const x of[-1.45,1.45])box([1.45,3.15,.25],[x,1.31,-25.65],concrete);
  box([4.4,.45,.25],[0,2.7,-25.65],concrete);
  box([31.6,9.25,.24],[0,7.66,-26],concrete);
  box([13.6,3.08,.24],[-9,1.45,-26],concrete);
  box([5,3.08,.24],[4.7,1.45,-26],concrete);box([5,3.08,.24],[13.3,1.45,-26],concrete);
  for(const side of[-1,1])for(const z of[-28.6,-35.8,-43,-50.2,-57.4]){
    const x=side*5.1;box([.2,13.5,.52],[x,4.5,z],steel);
    for(const dx of[-.16,.16])box([.035,13.5,.58],[x+dx,4.5,z],steel);
    for(const y of[-.2,3.15,6.45,9.75])box([1.25,.26,.2],[side*5.47,y,z],steel);
    solid('farm-column-'+side+'-'+z,x-.178,x+.178,z-.29,z+.29);
  }
  for(const z of[-28,-34,-40,-46,-52,-58]){
    box([30.8,.17,.17],[0,10.8,z],steel);box([30.8,.17,.17],[0,11.85,z],steel);
    for(let x=-15;x<15;x+=2.4){box([.09,1.1,.09],[x,11.33,z],steel);box([2.6,.075,.075],[x+1.2,11.33,z],steel,[0,0,Math.atan2(1.05,2.4)]);}
    for(const x of[-3.5,3.5]){box([1.1,.1,2],[x,10.6,z],dark);box([.86,.025,1.7],[x,10.53,z],fixtureBanks[bankAt(z)]);}
  }
  for(const x of[-2.9,2.9]){
    box([1.05,.72,32],[x,9.78,-43.6],steel);
    for(let z=-28;z>-60;z-=2){box([1.12,.045,.055],[x,10.16,z],dark);box([1.12,.045,.055],[x,9.4,z],dark);}
    for(const z of[-31,-42,-53]){box([1.42,.96,1.8],[x,9.77,z],enamel);for(let i=0;i<10;i++)box([1.25,.026,.042],[x,9.43+i*.065,z+.92],dark);}
  }
  for(const side of[-1,1]){
    for(const y of[3.12,6.42,9.72]){
      box([1.05,.12,30.2],[side*5.4,y,-43],floor);
      for(const railY of[y+.52,y+1.08])cylinder(.025,30,[side*4.9,railY,-43],steel,[Math.PI/2,0,0]);
      for(let z=-28.4;z>-58;z-=1.8)cylinder(.022,1.08,[side*4.9,y+.54,z],steel);
      box([.035,.12,30],[side*4.9,y+.12,-43],steel);
    }
    cylinder(.17,35,[side*13.4,10.5,-43],steel,[Math.PI/2,0,0],identity,12);
    for(let z=-27;z>-61;z-=3)cylinder(.195,.09,[side*13.4,10.5,z],rust,[Math.PI/2,0,0],identity,12);
  }

  // Walkable steel decks have separate guardrails and physical edge blockers.
  // Floor-zone unions provide the intersection openings without invisible gates.
  for(const zone of floorZones)box([zone.maxX-zone.minX,.13,zone.maxZ-zone.minZ],[(zone.minX+zone.maxX)/2,-.195,(zone.minZ+zone.maxZ)/2],floor);
  function rail(x1,z1,x2,z2,id){
    const length=Math.hypot(x2-x1,z2-z1),cx=(x1+x2)/2,cz=(z1+z2)/2,angle=Math.atan2(x2-x1,z2-z1),parent=transform([cx,0,cz],[0,angle,0]);
    for(const y of[.43,.94])cylinder(.022,length,[0,y,0],steel,[Math.PI/2,0,0],parent);
    box([.035,.12,length],[0,-.04,0],steel,[0,0,0],parent);
    const count=Math.ceil(length/1.4);for(let i=0;i<=count;i++)cylinder(.023,1.09,[0,.415,-length/2+i*length/count],steel,[0,0,0],parent);
    solid(id,Math.min(x1,x2)-.04,Math.max(x1,x2)+.04,Math.min(z1,z2)-.04,Math.max(z1,z2)+.04);
  }
  rail(.79,-26,.79,-48.25,'farm-central-east-rail');
  for(const[a,b]of[[-26,-29.6],[-31.2,-33.2],[-34.8,-49.7]])rail(-.79,a,-.79,b,'farm-central-west-rail-'+a);
  for(const z of[-29.61,-31.19,-33.21,-34.79])rail(-.8,z,-4.2,z,'farm-spur-rail-'+z);
  rail(-4.21,-28.65,-5.7,-28.65,'gallery-north');rail(-4.21,-35.65,-5.7,-35.65,'gallery-south');
  rail(-4.21,-28.65,-4.21,-29.6,'gallery-inner-north');rail(-4.21,-31.2,-4.21,-33.2,'gallery-inner-mid');rail(-4.21,-34.8,-4.21,-35.65,'gallery-inner-south');
  solid('cell-glass-facade',-6.16,-5.86,-35.8,-28.5);
  rail(.8,-48.28,11.5,-48.28,'east-route-north');rail(-.75,-49.72,11.5,-49.72,'east-route-south');
  for(const z of[-50,-48])rail(11.65,z,14.5,z,'stair-landing-'+z);
  for(let z=-27;z>-49;z-=1.15){
    box([1.46,.014,.035],[0,-.122,z],steel);
    const detour=z<-42.25&&z>-45.3;
    box([.1,.013,.035],[detour?-.49:.62,-.115,z],detour?emergency:amber);
  }
  // Small phosphorescent strips belong to the real deck/guardrail. They trace
  // the left side of the containment shield when the normal fixtures go out.
  // They merge into one small batch using the existing emergency material;
  // one additional static draw, no new light or render pass.
  for(const z of[-42.65,-43.25,-43.85,-44.45]){
    box([.038,.005,.30],[-.43,-.108,z],emergency);
    for(const side of[-1,1])box([.095,.005,.023],[-.43+side*.03,-.105,z-.14],emergency,[0,-side*.65,0]);
  }
  for(const z of[-42.9,-43.7,-44.5])box([.004,.033,.4],[-.766,.43,z],emergency);
  // Lattice supports reveal the drop below the walkway; they are structural,
  // not walkable geometry or decorative people-sized stand-ins.
  for(let z=-28;z>-50;z-=3.5){box([1.65,.15,.16],[0,-.36,z],steel);for(const x of[-.68,.68])box([.15,4.25,.15],[x,-2.46,z],steel);}
  for(let x=1;x<13;x+=2.4)box([.15,4.25,.15],[x,-2.46,-49],steel);

  // Licensed, unchanged room assets preserve the identity of the original 049.
  function cloneAsset(id,parent,position=null,rotation=null){
    const source=models.get(id)?.group||models.get(id);if(!source?.isObject3D)return null;
    const clone=source.clone(true);clone.name='farm_real_'+id;clone.visible=true;if(position)clone.position.set(...position);if(rotation)clone.rotation.set(...rotation);
    clone.traverse(o=>{o.matrixAutoUpdate=true;o.matrixWorldAutoUpdate=true;o.castShadow=false;o.receiveShadow=false;
      if(o.isMesh){const list=Array.isArray(o.material)?o.material:[o.material];const copies=list.map(m=>{const copy=m.clone();copy.envMapIntensity=.4;copy.userData.farmBaseEnv=.4;ownedMaterials.add(copy);return copy;});o.material=Array.isArray(o.material)?copies:copies[0];diagnostics.furnitureTriangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;diagnostics.furnitureDrawCalls+=copies.length;}
      o.updateMatrix();o.matrixAutoUpdate=false;
    });parent.add(clone);clone.updateMatrixWorld(true);diagnostics.actualFurniture.push(id);return clone;
  }
  const room049=new THREE.Group();room049.name='recognized_unit_049';room049.position.set(-11.6,0,-30.4);room049.rotation.y=Math.PI/2;nearRooms.add(room049);
  // The near cells retain living traces, but their only seats are the actual
  // actor-aligned supports owned by createCaptiveSeatSupports. No duplicate decor.
  for(const id of['bed','desk','notebook','mug','kitchen'])cloneAsset(id,room049);
  const room050=new THREE.Group();room050.name='conditioning_unit_050';room050.position.set(-11.6,0,-34);room050.rotation.y=Math.PI/2;nearRooms.add(room050);
  cloneAsset('bed',room050,[-.85,0,3.7],[0,0,0]);
  diagnostics.removedNearDecor=['049:chair','049:wardrobe','049:fridge','050:chair','050:wardrobe'];
  diagnostics.nearInteriorVisibility={unit049:false,unit050:false};diagnostics.nearInteriorCullDistances={show:11,hide:12};diagnostics.nearInteriorCullingChecks=0;
  const interiorWindows=[{room:room049,key:'unit049',x:-6.16,z:-30.4},{room:room050,key:'unit050',x:-6.16,z:-34}];
  // Test the physical aperture, not the furniture's often room-sized bounding
  // sphere. The expanded portal avoids edge popping while preserving every
  // original model when any part of its observation window is in view.
  for(const entry of interiorWindows){entry.inRange=true;entry.portal=new THREE.Box3(new THREE.Vector3(entry.x-.12,.5,entry.z-.74),new THREE.Vector3(entry.x+.12,2.31,entry.z+.74));}
  const portalFrustum=new THREE.Frustum(),viewProjection=new THREE.Matrix4();
  diagnostics.portalCulling=true;diagnostics.hallVisible=false;
  let interiorCullClock=.2;
  // Visible deep return surfaces make these apertures physical 3D windows.
  for(const [id,z]of[['feeding',-30.4],['conditioning',-34]]){
    const mount=new THREE.Group();mount.name='approved_video_mount_'+id;mount.position.set(-6.16,1.405,z);mount.rotation.y=Math.PI/2;group.add(mount);
    const geometry=new THREE.PlaneGeometry(1.16,1.51),mat=new THREE.MeshBasicMaterial({name:'empty_video_'+id,color:0xffffff,toneMapped:false});ownedGeometries.add(geometry);ownedMaterials.add(mat);
    const mesh=new THREE.Mesh(geometry,mat);mesh.visible=false;mesh.name='verified_footage_only_'+id;mount.add(mesh);
    mediaScreens.push({id,subject:id==='feeding'?'049':'050',mount,mesh,center:mount.position.clone(),normal:new THREE.Vector3(1,0,0),width:1.16,height:1.51,
      viewAnchor:new THREE.Vector3(-5.05,1.47,z),activeDistance:2.2,maxAngleDegrees:24,mediaStatus:'missing-approved-empty'});
  }

  // Observation station: metal 급여구, moving shutter/tray and a guarded
  // service switch. All motion belongs to machinery while footage is absent.
  const station=transform([-4.9,1.02,-31.55],[0,0,0]);
  panel(.45,.57,.14,enamel,[0,0,0],[0,0,0],station);panel(.34,.25,.014,dark,[0,.075,.081],[0,0,0],station);
  for(const x of[-.14,0,.14])cylinder(.025,.028,[x,-.16,.1],x===0?amber:steel,[Math.PI/2,0,0],station,12);
  label(72,.34,.09,[0,.22,.091],[0,0,0],station);label(73,.28,.07,[0,.065,.092],[0,0,0],station);
  box([.07,.6,.07],[-4.9,.42,-31.55],steel);solid('farm-feeding-pedestal',-5.14,-4.66,-31.68,-31.42);
  const feederRoot=new THREE.Group();feederRoot.name='unit049_feeding_hatch';feederRoot.position.set(-5.83,.4,-30.4);feederRoot.rotation.y=Math.PI/2;group.add(feederRoot);
  const movingHatch=new THREE.Group(),movingTray=new THREE.Group();feederRoot.add(movingHatch,movingTray);
  const hatchBatch=new Map();target=hatchBatch;panel(.58,.33,.038,steel,[0,0,0]);flush(hatchBatch,movingHatch);
  const trayBatch=new Map();target=trayBatch;box([.56,.025,.4],[0,-.17,.18],steel);for(const side of[-1,1])box([.023,.055,.4],[side*.267,-.15,.18],steel);box([.54,.055,.025],[0,-.15,.37],steel);flush(trayBatch,movingTray);target=batches;
  const hatchFrame=transform([-5.85,.4,-30.4],[0,Math.PI/2,0]);for(const x of[-.32,.32])box([.045,.41,.12],[x,0,0],dark,[0,0,0],hatchFrame);for(const y of[-.19,.19])box([.68,.045,.12],[0,y,0],dark,[0,0,0],hatchFrame);
  box([.58,.33,.012],[0,0,-.006],dark,[0,0,0],hatchFrame);
  label(74,.32,.1,[-5.775,.11,-30.4],[0,Math.PI/2,0]);
  const conditioningBar=material('conditioning_light_bar',{color:'#a0ae91',emissive:'#a9bc8e',emissiveIntensity:.04,roughness:.6});
  box([.035,.09,1.36],[-5.83,2.1,-34],conditioningBar);

  // Common door contract: physical leaf stays solid until it clears the route.
  function makeDoor({name,position,rotation=0,width=1.46,height=2.35,mode='slide',initialOpen=false,grille=false}){
    const root=new THREE.Group();root.name=name+'_root';root.position.set(...position);root.rotation.y=rotation;group.add(root);
    const leaf=new THREE.Group();leaf.name=name+'_leaf';root.add(leaf);const map=new Map();target=map;
    if(grille){for(const x of[-width/2,width/2])box([.065,height,.08],[x,height/2-.13,0],steel);for(const y of[-.1,height-.16])box([width,.065,.08],[0,y,0],steel);for(let x=-width/2+.16;x<width/2;x+=.16)cylinder(.018,height-.1,[x,height/2-.13,0],steel);}
    else{panel(width,height,.075,enamel,[0,height/2-.13,0]);for(let y=.2;y<height;y+=.29)box([width-.1,.012,.012],[0,y,.048],steel);panel(.1,.29,.038,dark,[width*.33,1,.065]);}
    flush(map,leaf);target=batches;
    // Lift guides continue up to the parked leaf; re-use the same profiles and
    // triangle budget instead of leaving a floating panel above a short frame.
    const guideHeight=mode==='lift'?height*2+.36:height+.2;
    const entryFrame=name==='farm-reveal-door',frameMap=entryFrame?new Map():batches;target=frameMap;
    const parent=entryFrame?identity:transform(position,[0,rotation,0]);
    for(const x of[-width/2-.06,width/2+.06])box([.12,guideHeight,.23],[x,guideHeight/2-.13,0],steel,[0,0,0],parent);
    box([width+.24,.17,.23],[0,guideHeight-.12,0],dark,[0,0,0],parent);
    if(entryFrame)flush(frameMap,root);target=batches;
    const normal=new THREE.Vector3(0,0,1).applyAxisAngle(THREE.Object3D.DEFAULT_UP,rotation),horizontal=new THREE.Vector3(1,0,0).applyAxisAngle(THREE.Object3D.DEFAULT_UP,rotation);
    const halfX=Math.abs(horizontal.x)*width/2+Math.abs(normal.x)*.08,halfZ=Math.abs(horizontal.z)*width/2+Math.abs(normal.z)*.08;
    const blocker=solid(name,position[0]-halfX,position[0]+halfX,position[2]-halfZ,position[2]+halfZ,initialOpen);
    const leafBlocker=solid(name+'-moving-leaf',position[0]-halfX,position[0]+halfX,position[2]-halfZ,position[2]+halfZ,initialOpen&&mode==='lift');
    let amount=initialOpen?1:0,wanted=amount;
    function place(){const offset=mode==='slide'?amount*(width+.16):0;leaf.position.set(offset,mode==='lift'?amount*(height+.16):0,0);leaf.updateMatrix();leaf.updateMatrixWorld(true);blocker.disabled=amount>.87;
      leafBlocker.disabled=mode==='lift'&&amount>.87;const x=position[0]+horizontal.x*offset,z=position[2]+horizontal.z*offset;Object.assign(leafBlocker,{minX:x-halfX,maxX:x+halfX,minZ:z-halfZ,maxZ:z+halfZ});}
    place();return{group:root,blocker,leafBlocker,get amount(){return amount;},get open(){return wanted===1;},get moving(){return amount!==wanted;},setOpen(v=true){wanted=v?1:0;},
      update(dt){if(amount===wanted)return;amount=THREE.MathUtils.damp(amount,wanted,1.9,Math.max(0,Math.min(dt,.1)));if(Math.abs(amount-wanted)<.001)amount=wanted;place();},reset(){amount=wanted=initialOpen?1:0;place();}};
  }
  const revealDoor=makeDoor({name:'farm-reveal-door',position:[0,0,-25.65]});
  const blockDoor=makeDoor({name:'farm-rear-barrier',position:[0,0,-40.8],width:1.55,height:2.45,mode:'lift',initialOpen:true});
  const exitDoor=makeDoor({name:'farm-escape-gate',position:[11.65,0,-49],rotation:-Math.PI/2,width:1.45,height:2.35,grille:true});
  // Camera head, IR lenses, mounting arm and a localized service console.
  const cameraRig=new THREE.Group();cameraRig.name='farm_tracking_camera';cameraRig.position.copy(anchors.securityCamera);group.add(cameraRig);
  const cameraBatch=new Map();target=cameraBatch;panel(.23,.17,.42,enamel,[0,0,0]);cylinder(.058,.025,[0,0,.23],dark,[Math.PI/2,0,0],identity,12);cylinder(.032,.026,[0,0,.247],glass,[Math.PI/2,0,0],identity,12);box([.024,.024,.015],[.077,.047,.225],emergency);flush(cameraBatch,cameraRig);target=batches;
  box([.065,.48,.065],[.8,2.75,-39.2],steel);box([.4,.09,.25],[.66,3.02,-39.2],steel);
  // The escape scanner has an actual camera after the rear barrier; it cannot
  // observe through that solid door. Geometry and materials are shared.
  const containmentCamera=cameraRig.clone(true);containmentCamera.name='farm_containment_camera';containmentCamera.position.copy(anchors.containmentCamera);group.add(containmentCamera);
  containmentCamera.traverse(o=>{if(o.isMesh){diagnostics.authoredTriangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;diagnostics.staticDrawCalls+=Array.isArray(o.material)?o.material.length:1;}});
  box([.065,.48,.065],[.68,2.75,-47.6],steel);box([.4,.09,.25],[.55,3.02,-47.6],steel);
  const containmentShield={minX:.12,maxX:.76,minY:-.13,maxY:1.95,minZ:-44.12,maxZ:-43.97};
  panel(.64,2.08,.15,enamel,[.44,.91,-44.045]);
  for(const x of[.18,.70])for(const y of[.03,1.82])cylinder(.018,.018,[x,y,-43.957],steel,[Math.PI/2,0,0],identity,6);
  solid('farm-containment-shield',.12,.76,-44.12,-43.97);
  diagnostics.containmentShield=containmentShield;
  // A short left chevron on the shield is visible before the obstacle; the
  // lever itself is deliberately revealed only after rounding this corner.
  for(const side of[-1,1])box([.265,.022,.007],[.355,1.20+side*.065,-43.954],emergency,[0,0,side*.515]);
  for(const y of[.83,1.29])box([.012,.022,.34],[.604,y,-44.8],emergency);
  for(const z of[-44.96,-44.64])box([.012,.46,.022],[.604,1.06,z],emergency);
  diagnostics.escapeGuidance={source:'existing emergency emissive strips and real lever grip',leftDetourX:-.43,leverPosition:anchors.lever.toArray(),newLights:0,newColliders:0,extraStaticDraws:1,extraTriangles:252,screenOverlay:false};
  const leverRoot=new THREE.Group();leverRoot.name='manual_emergency_disconnect';leverRoot.position.copy(anchors.lever);leverRoot.rotation.y=-Math.PI/2;group.add(leverRoot);
  const leverBatch=new Map();target=leverBatch;panel(.31,.44,.1,enamel,[0,0,0]);panel(.2,.28,.012,dark,[0,0,.059]);cylinder(.032,.07,[0,0,.09],steel,[Math.PI/2,0,0],identity,12);flush(leverBatch,leverRoot);target=batches;
  const handle=new THREE.Group();handle.name='manual_disconnect_handle';handle.position.z=.11;leverRoot.add(handle);
  const handleBatch=new Map();target=handleBatch;cylinder(.018,.19,[0,.075,0],steel);cylinder(.034,.1,[0,.17,0],emergency,[0,0,Math.PI/2],identity,10);flush(handleBatch,handle);target=batches;
  label(75,.21,.075,[.61,1.24,-44.8],[0,-Math.PI/2,0]);label(76,.48,.13,[11.528,2.425,-49],[0,-Math.PI/2,0]);
  const entryLabels=new Map();target=entryLabels;label(77,1.2,.34,[0,2.32,.16]);flush(entryLabels,revealDoor.group);target=batches;
  // CH05 owns the continuous playable staircase beyond this landing.
  flush(batches,structure);

  // Forty distant adults use the existing, source-derived normalized pigeon
  // mesh. No replacement birds, skeletons, per-frame uploads or new textures.
  const flockRoot=new THREE.Group();flockRoot.name='farm_upper_adult_observers';group.add(flockRoot);
  let flock=null,flockBases=[],flockTurning=false,flockTime=0,flockTick=0;
  if(flockGeometry){
    const geometry=flockGeometry.geometry||flockGeometry,sourceMaterial=flockGeometry.material;
    if(geometry?.isBufferGeometry&&sourceMaterial){
      const list=Array.isArray(sourceMaterial)?sourceMaterial:[sourceMaterial],mats=list.map(m=>{const copy=m.clone();copy.emissiveIntensity=0;copy.envMapIntensity=.2;copy.userData.farmBaseEnv=.2;ownedMaterials.add(copy);return copy;});
      flock=new THREE.InstancedMesh(geometry,Array.isArray(sourceMaterial)?mats:mats[0],40);flock.name='farm_40_instanced_adult_pigeons';flock.castShadow=false;flock.receiveShadow=false;flockRoot.add(flock);
      const dummy=new THREE.Object3D();for(let i=0;i<40;i++){const side=i<20?-1:1,k=i%20,level=Math.floor(k/10),z=-28.7-(k%10)*3.05,x=side*4.9,y=4.2+level*3.3;
        const yaw=-side*Math.PI/2+Math.sin(i*2.17)*.6;flockBases.push({x,y,z,yaw});dummy.position.set(x,y,z);dummy.rotation.y=yaw;dummy.scale.setScalar(.98+(i%4)*.025);dummy.updateMatrix();flock.setMatrixAt(i,dummy.matrix);}
      flock.computeBoundingSphere();flock.computeBoundingBox();diagnostics.pigeonCount=40;diagnostics.pigeonTriangles=(geometry.index?.count||geometry.attributes.position.count)/3*40;diagnostics.instancedDrawCalls++;
    }
  }
  diagnostics.pigeonAssetStatus=flock?'shared actual adult LOD geometry':'not supplied; no substitute generated';
  function resetFlock(){if(!flock)return;const dummy=new THREE.Object3D();flockBases.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.rotation.y=b.yaw;dummy.scale.setScalar(.98+(i%4)*.025);dummy.updateMatrix();flock.setMatrixAt(i,dummy.matrix);});flock.instanceMatrix.needsUpdate=true;diagnostics.pigeonMatrixUploads=0;}
  // Kept in the signature for hosts that need a future close adult observer;
  // this hall intentionally allocates zero additional animated skeletons.
  void createPigeonActor;
  // Closed opaque entrance separates the preview passage from the huge hall.
  // Its own frame/leaf/sign stay rendered and interactable before CH4 is active.
  const hallRoot=new THREE.Group();hallRoot.name='farm_hall_behind_reveal_door';
  for(const child of[...group.children])if(child!==revealDoor.group)hallRoot.add(child);group.add(hallRoot);hallRoot.visible=false;
  const baseEnv=new Map();for(const mat of ownedMaterials)if(mat.isMeshStandardMaterial&&mat!==glass){
    const level=mat.userData.farmBaseEnv??(mat===floor?.27:mat===steel?.30:mat===cellPaint?.20:mat===concrete?.16:mat===lowerPaint?.15:.22);
    baseEnv.set(mat,level);mat.envMapIntensity=level;
  }
  let active=false,time=0,feedingTime=-1,conditioningTime=-1,alarm=false,alarmTime=0,emergencyMode=false,escape=false,practicalDipAt=-100;
  function updateVisibility(view=null){
    const camera=view?.isCamera?view:null,position=camera?.position||(view?.isVector3?view:null);
    hallRoot.visible=revealDoor.amount>.002||!!(position&&position.z<-25.72);diagnostics.hallVisible=hallRoot.visible;
    if(camera){camera.updateMatrixWorld();viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);portalFrustum.setFromProjectionMatrix(viewProjection);}
    if(!position){for(const entry of interiorWindows)diagnostics.nearInteriorVisibility[entry.key]=entry.room.visible&&hallRoot.visible;return;}
    diagnostics.nearInteriorCullingChecks++;
    for(const entry of interiorWindows){
      const d2=(position.x-entry.x)**2+(position.z-entry.z)**2;
      if(entry.inRange&&d2>144)entry.inRange=false;else if(!entry.inRange&&d2<121)entry.inRange=true;
      const portalVisible=!camera||(position.x>entry.x-.2&&portalFrustum.intersectsBox(entry.portal));
      entry.room.visible=entry.inRange&&portalVisible;diagnostics.nearInteriorVisibility[entry.key]=entry.room.visible&&hallRoot.visible;
    }
  }
  function setNarrativeBeat(name){if(name==='facility-noticed'||name==='intrusion'||name==='conditioning')practicalDipAt=time;}
  function lightingBanks(){
    fixtureBanks.forEach((mat,index)=>{const fade=alarm?1-THREE.MathUtils.smoothstep(alarmTime,index*.65,index*.65+.28):1;
      mat.emissiveIntensity=emergencyMode?Math.min(.025,fade*.025):[.6,.46,.32][index]*fade;
      diagnostics.lightingBanks[index]=mat.emissiveIntensity;
    });
  }
  function lighting(){
    if(!sharedLight)return;sharedLight.visible=true;sharedLight.position.set(-1.25,7.4,-36.5);sharedLight.rotation.set(-Math.PI/2,0,0);sharedLight.width=6.5;sharedLight.height=19;
    sharedLight.color.set(emergencyMode?'#8f5140':'#b8c5b4');const beat=time-practicalDipAt,dip=(beat>.08&&beat<.16)||(beat>.37&&beat<.43)?.58:1;sharedLight.intensity=(emergencyMode?.11:alarm?THREE.MathUtils.lerp(2.15,.38,THREE.MathUtils.smoothstep(alarmTime,0,1.8)):2.15)*dip;sharedLight.updateMatrix();sharedLight.updateMatrixWorld(true);
  }
  function setEmergency(value=true){emergencyMode=!!value;lightingBanks();emergency.emissiveIntensity=emergencyMode?1.8:.25;atlas.material.color.set(emergencyMode?'#40564a':'#9aa995');
    for(const [mat,level]of baseEnv)mat.envMapIntensity=emergencyMode?level*.12:level;if(active)lighting();}
  function reset(){time=alarmTime=0;feedingTime=conditioningTime=-1;alarm=escape=false;flockTurning=false;flockTime=flockTick=0;revealDoor.reset();blockDoor.reset();exitDoor.reset();movingHatch.position.y=0;movingTray.position.z=0;handle.rotation.z=0;cameraRig.rotation.set(0,0,0);conditioningBar.emissiveIntensity=.04;setEmergency(false);resetFlock();mediaScreens.forEach(s=>s.mesh.visible=false);
    practicalDipAt=-100;containmentCamera.rotation.set(0,0,0);interiorCullClock=.2;for(const entry of interiorWindows){entry.inRange=true;entry.room.visible=true;diagnostics.nearInteriorVisibility[entry.key]=false;}updateVisibility();}
  group.updateMatrixWorld(true);
  for(const staticRoot of[structure,nearRooms,flockRoot])staticRoot.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false;});
  group.visible=false;
  return{group,hallRoot,structure,nearRooms,flockRoot,containmentCamera,containmentShield,updateVisibility,setNarrativeBeat,units:unitInfo,anchors,floorZones,colliders,mediaScreens,revealDoor,blockDoor,exitDoor,cameraRig,diagnostics,
    setActive(v){active=!!v;group.visible=active;if(active)lighting();},
    startFeeding(){if(feedingTime<0)feedingTime=0;},startConditioning(){conditioningTime=0;flockTurning=true;flockTime=flockTick=0;},
    startAlarm(){if(!alarm)alarmTime=0;alarm=true;},setEmergency,openEscape(){escape=true;exitDoor.setOpen(true);handle.rotation.z=-1.15;amber.emissiveIntensity=1.2;},
    update(dt,{camera=null,playerPosition=camera?.position,phase=null,flashlightOn=false}={}){
      void phase;void flashlightOn;if(!active){diagnostics.hiddenUpdatesSkipped++;return;}const step=Math.max(0,Math.min(dt,.1));time+=step;
      if(alarm)alarmTime+=step;lightingBanks();revealDoor.update(step);blockDoor.update(step);exitDoor.update(step);lighting();
      // Two six-plane aperture tests are cheap compared with submitting a full
      // hidden GLB room. Camera orientation changes are reflected immediately.
      interiorCullClock+=step;if(camera||interiorCullClock>=.2){interiorCullClock=0;updateVisibility(camera||playerPosition);}
      if(feedingTime>=0){feedingTime+=step;const open=THREE.MathUtils.smoothstep(feedingTime,.6,2)*(1-THREE.MathUtils.smoothstep(feedingTime,6.5,8));movingHatch.position.y=open*.3;movingTray.position.z=open*.28;amber.emissiveIntensity=.3+open*.6;}
      if(conditioningTime>=0){conditioningTime+=step;const t=conditioningTime;conditioningBar.emissiveIntensity=t<5?(Math.sin(t*Math.PI*1.4)>.4?1.45:.08):.06;}
      if(alarm&&playerPosition){const dx=playerPosition.x-cameraRig.position.x,dz=playerPosition.z-cameraRig.position.z;cameraRig.rotation.y=THREE.MathUtils.damp(cameraRig.rotation.y,Math.atan2(dx,dz),1.3,step);emergency.emissiveIntensity=emergencyMode?1.4+.35*Math.sin(time*3):.7;}
      if(flockTurning&&flock){flockTime+=step;flockTick+=step;if(flockTick>=.25){flockTick=0;const dummy=new THREE.Object3D();for(let i=0;i<flockBases.length;i++){const b=flockBases[i],t=THREE.MathUtils.smoothstep(flockTime-i*.012,0,1.5),face=Math.atan2(-b.x,-34-b.z);dummy.position.set(b.x,b.y,b.z);dummy.rotation.y=b.yaw+Math.atan2(Math.sin(face-b.yaw),Math.cos(face-b.yaw))*t;dummy.scale.setScalar(.98+(i%4)*.025);dummy.updateMatrix();flock.setMatrixAt(i,dummy.matrix);}flock.instanceMatrix.needsUpdate=true;diagnostics.pigeonMatrixUploads++;}if(flockTime>2)flockTurning=false;}
      if(escape)handle.rotation.z=THREE.MathUtils.damp(handle.rotation.z,-1.15,4,step);
    },reset,
    dispose(){scene.remove(group);ownedGeometries.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());atlas.texture.dispose();},
  };
}

function makeAtlas(){
  let texture;
  if(typeof document==='undefined'){texture=new THREE.DataTexture(new Uint8Array([136,152,135,255]),1,1);texture.needsUpdate=true;}
  else{
    const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1024;const ctx=canvas.getContext('2d');
    for(let i=0;i<80;i++){
      const symbolic=['feed','feed','feed','lever','up','bird','eye','stop'];
      drawFacilityTile(ctx,i%10*160,Math.floor(i/10)*128,160,128,{symbol:i<72?'human':symbolic[i-72],id:i<72?UNIT_NUMBERS[i]:i===73||i===74?'049':''});
    }
    texture=new THREE.CanvasTexture(canvas);
  }
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2;
  const material=new THREE.MeshBasicMaterial({name:'farm_number_and_machine_label_atlas',map:texture,color:'#9aa995',toneMapped:false});return{texture,material};
}
