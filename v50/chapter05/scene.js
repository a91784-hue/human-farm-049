import * as THREE from 'room-module-2';

export const SURFACE_FLOOR=3.47;
export const STAIR_START=14.2,STAIR_END=21.8,STAIR_RISE=3.6;
export const SURFACE_ANCHORS=Object.freeze({entry:[12.6,1.47,-49],exitDoor:[23.8,4.57,-49],nearBird:[31.4,4.65,-47.48],flock:[37,9,-49],streetEnd:[41.8,5.07,-49]});
export function surfaceFloorHeightAt(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return -.13;
  if(x<=STAIR_START)return -.13;
  if(x<STAIR_END)return -.13+(x-STAIR_START)/(STAIR_END-STAIR_START)*STAIR_RISE;
  return SURFACE_FLOOR;
}

/** A bounded escape stair and residential lane, not a replacement city map. */
export function createChapter05(scene,{materials={},models=new Map(),sharedLight=null,createPigeonActor=null,flockGeometry=null}={}){
  const group=new THREE.Group();group.name='chapter05_cheongan_surface';scene.add(group);
  const stairsRoot=new THREE.Group(),streetRoot=new THREE.Group(),farRoot=new THREE.Group();
  stairsRoot.name='surface_escape_stair';streetRoot.name='surface_residential_lane';farRoot.name='surface_distant_roofline';group.add(stairsRoot,streetRoot);streetRoot.add(farRoot);
  const anchors=Object.fromEntries(Object.entries(SURFACE_ANCHORS).map(([k,p])=>[k,new THREE.Vector3(...p)]));
  const cctvPose={position:[26.5,9.8,-50.85],target:[33,4.5,-49]};
  const floorZones=[{id:'surface-bottom-landing',minX:12.2,maxX:14.2,minZ:-50,maxZ:-48,y:-.13},
    {id:'surface-stair-ramp',minX:14.2,maxX:21.8,minZ:-50,maxZ:-48,y:-.13},
    {id:'surface-top-landing',minX:21.8,maxX:24.08,minZ:-50,maxZ:-48,y:SURFACE_FLOOR},
    {id:'surface-alley',minX:23.9,maxX:43,minZ:-51.2,maxZ:-47,y:SURFACE_FLOOR}];
  const colliders=[],geometries=new Set(),ownedMaterials=new Set(),ownedTextures=new Set(),batches=new Map();
  const diagnostics={graphicalApproval:false,newLights:0,sharedLights:sharedLight?1:0,shadowPasses:0,authoredTriangles:0,staticDrawCalls:0,instancedDrawCalls:0,pigeonCount:0,pigeonMatrixUploads:0,activeSkeletons:0,hiddenUpdatesSkipped:0,actualAssets:[],humanModels:0,stairsRiseMeters:STAIR_RISE,stairsRisers:24,alleyLengthMeters:19,visibleStreet:false,detailVisible:true,footageStatus:'external ending footage missing; no human proxy',materialSources:'Existing licensed scanned wall PBR and original adult pigeon asset; dimensional 3D architectural assemblies'};
  const material=(name,options)=>{const m=new THREE.MeshStandardMaterial({name,...options});ownedMaterials.add(m);return m;};
  const cloneMat=(source,name,options={})=>{const m=source?.clone()||new THREE.MeshStandardMaterial();m.name=name;for(const[k,v]of Object.entries(options))m[k]?.isColor?m[k].set(v):m[k]=v;ownedMaterials.add(m);return m;};
  const concrete=cloneMat(materials.wallMaterial,'surface_scanned_board_concrete',{color:'#8d9187',roughness:.94,envMapIntensity:.32});concrete.normalScale?.set(.18,.18);
  const stairConcrete=cloneMat(concrete,'surface_stair_dark_concrete',{color:'#667069',envMapIntensity:.22});
  const asphalt=cloneMat(concrete,'surface_granular_asphalt',{color:'#606b69',roughness:.97,envMapIntensity:.55});asphalt.normalScale?.set(.32,.32);
  const plaster=cloneMat(concrete,'surface_aged_ivory_render',{color:'#b8b5a4',envMapIntensity:.62});
  const bluePaint=cloneMat(concrete,'surface_faded_blue_render',{color:'#768788',envMapIntensity:.52});
  const brick=cloneMat(concrete,'surface_ochre_brick',{color:'#8f7765',envMapIntensity:.55,roughness:.96});
  const mortar=cloneMat(concrete,'surface_mortar_return',{color:'#a39b87',envMapIntensity:.42});
  const steel=cloneMat(materials.metalMaterial,'surface_galvanized_metal',{color:'#7a8380',metalness:.63,roughness:.58,envMapIntensity:.6});
  const enamel=material('surface_painted_sheet_metal',{color:'#667973',roughness:.68,metalness:.22,envMapIntensity:.6});
  const dark=material('surface_deep_recess',{color:'#111c1e',roughness:.94,envMapIntensity:.3});
  const rubber=material('surface_rubber_and_cable',{color:'#212a28',roughness:.86,envMapIntensity:.38});
  const rust=material('surface_oxidized_clamps',{color:'#655341',roughness:.9,metalness:.22,envMapIntensity:.4});
  const lamp=material('surface_service_diffuser',{color:'#a8afa0',emissive:'#a4af95',emissiveIntensity:.55,roughness:.6});
  const skyGlass=material('surface_window_sky_reflection',{color:'#67828b',metalness:.35,roughness:.27,envMapIntensity:1.1});
  const paleGlass=cloneMat(skyGlass,'surface_window_dusty_glass',{color:'#9a9b87',roughness:.44,envMapIntensity:.65});
  const atlas=makeAtlas();ownedMaterials.add(atlas.material);ownedTextures.add(atlas.texture);
  let destination=stairsRoot;
  const transform=(p=[0,0,0],r=[0,0,0])=>new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(1,1,1));
  function add(geometry,mat,p=[0,0,0],r=[0,0,0],keepUV=false){
    geometry.applyMatrix4(transform(p,r));const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
    if(!keepUV){const pos=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(pos.count*2);for(let i=0;i<pos.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));uv[i*2]=ax>ay&&ax>az?pos.getZ(i):pos.getX(i);uv[i*2+1]=ay>ax&&ay>az?pos.getZ(i):pos.getY(i);}g.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
    let byMaterial=batches.get(destination);if(!byMaterial){byMaterial=new Map();batches.set(destination,byMaterial);}if(!byMaterial.has(mat))byMaterial.set(mat,[]);byMaterial.get(mat).push(g);
  }
  const box=(size,p,mat,r=[0,0,0])=>add(new THREE.BoxGeometry(...size),mat,p,r);
  const cyl=(radius,length,p,mat,r=[0,0,0],sides=10)=>add(new THREE.CylinderGeometry(radius,radius,length,sides,1),mat,p,r);
  function bar(a,b,radius,mat,sides=8){const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av),g=new THREE.CylinderGeometry(radius,radius,delta.length(),sides,1);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));g.translate(...av.add(bv).multiplyScalar(.5).toArray());add(g,mat);}
  function panel(w,h,d,p,mat,r=[0,0,0]){const q=.015,x=-w/2,y=-h/2,s=new THREE.Shape();s.moveTo(x+q,y);s.lineTo(x+w-q,y);s.quadraticCurveTo(x+w,y,x+w,y+q);s.lineTo(x+w,y+h-q);s.quadraticCurveTo(x+w,y+h,x+w-q,y+h);s.lineTo(x+q,y+h);s.quadraticCurveTo(x,y+h,x,y+h-q);s.lineTo(x,y+q);s.quadraticCurveTo(x,y,x+q,y);const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:1,curveSegments:2,steps:1});g.translate(0,0,-d/2);add(g,mat,p,r);}
  function text(tile,w,h,p,r=[0,0,0]){const g=new THREE.PlaneGeometry(w,h),uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,tile*.125+.002+uv.getX(i)*.121,.005+uv.getY(i)*.99);add(g,atlas.material,p,r,true);}
  const solid=(id,minX,maxX,minZ,maxZ)=>{const c={id,minX,maxX,minZ,maxZ,disabled:false};colliders.push(c);return c;};
  function flush(){for(const[parent,map]of batches)for(const[mat,parts]of map){const count=parts.reduce((s,g)=>s+g.attributes.position.count,0),geometry=new THREE.BufferGeometry();for(const[name,stride]of[['position',3],['normal',3],['uv',2]]){const array=new Float32Array(count*stride);let offset=0;for(const g of parts){array.set(g.attributes[name].array,offset);offset+=g.attributes[name].array.length;}geometry.setAttribute(name,new THREE.BufferAttribute(array,stride));}parts.forEach(g=>g.dispose());geometry.computeBoundingSphere();geometry.computeBoundingBox();geometries.add(geometry);const mesh=new THREE.Mesh(geometry,mat);mesh.name=mat.name+'_merged';mesh.castShadow=mesh.receiveShadow=false;mesh.updateMatrix();mesh.matrixAutoUpdate=false;parent.add(mesh);diagnostics.staticDrawCalls++;diagnostics.authoredTriangles+=count/3;}batches.clear();}

  // A concrete flight with real risers, landings, nosings, wall returns and a
  // smooth invisible locomotion ramp. The ramp avoids 24 camera-height jumps.
  box([2,.22,2],[13.2,-.24,-49],stairConcrete);
  const run=(STAIR_END-STAIR_START)/24;
  for(let i=0;i<24;i++){const x=STAIR_START+i*run+run/2,top=-.13+(i+1)*.15;box([run+.006,top+.46,2],[x,(top-.46)/2,-49],stairConcrete);box([.034,.015,1.94],[x-run/2+.025,top+.009,-49],steel);}
  box([2.28,.22,2],[22.94,3.36,-49],concrete);
  for(const z of[-50.12,-47.88]){
    for(const[a,b]of[[12.2,14.2],[14.2,17.8],[17.8,21.8],[21.8,24.12]]){const mid=(a+b)/2,floor=surfaceFloorHeightAt(mid,-49);box([b-a+.04,5.6,.24],[mid,floor+1.1,z],stairConcrete);}
    for(const[a,b]of[[12.3,14.2],[14.2,21.8],[21.8,23.62]]){const y1=surfaceFloorHeightAt(a,-49)+.92,y2=surfaceFloorHeightAt(b,-49)+.92;bar([a,y1,z+(z<-49?.22:-.22)],[b,y2,z+(z<-49?.22:-.22)],.023,steel);}
    for(let x=13;x<23.5;x+=1.25){const y=surfaceFloorHeightAt(x,-49)+.92;bar([x,y,z],[x,y,z+(z<-49?.22:-.22)],.015,steel);}
    solid('stair-side-'+z,12.15,24.12,z-.12,z+.12);
  }
  const slope=Math.atan2(STAIR_RISE,STAIR_END-STAIR_START);
  box([11.8,.17,2.5],[18.05,4.6,-49],stairConcrete,[0,0,slope]);
  for(const x of[13.1,17.7,22.4]){const y=surfaceFloorHeightAt(x,-49)+2.24;panel(.65,.12,.095,[x,y,-47.735],steel,[0,Math.PI,0]);box([.57,.074,.025],[x,y,-47.795],lamp);}
  bar([12.25,2.1,-49.7],[22.8,6.1,-49.7],.046,steel);bar([12.25,2.2,-49.63],[22.8,6.2,-49.63],.023,rubber);
  for(const x of[15.3,18.3,21.2]){const y=surfaceFloorHeightAt(x,-49)+1.58;text(0,.3,.2,[x,y,-47.735],[0,Math.PI,0]);}
  text(1,.68,.23,[23.66,5.98,-49],[0,-Math.PI/2,0]);

  // Mechanical push bar, weather seals, three hinges and a closer distinguish
  // the final exterior door from the facilities' remotely operated barriers.
  const doorRoot=new THREE.Group();doorRoot.name='surface_final_manual_door';doorRoot.position.set(23.8,3.47,-49.8);group.add(doorRoot);
  const doorLeaf=new THREE.Group();doorLeaf.name='surface_exit_leaf';doorRoot.add(doorLeaf);destination=doorLeaf;
  panel(1.6,2.2,.065,[0,1.1,.8],enamel,[0,Math.PI/2,0]);
  panel(.36,.28,.018,[-.043,1.65,.8],dark,[0,-Math.PI/2,0]);panel(.29,.22,.012,[-.054,1.65,.8],skyGlass,[0,-Math.PI/2,0]);
  box([.09,.045,1.16],[-.092,1.02,.8],steel);for(const z of[.27,1.33])box([.11,.11,.08],[-.062,1.02,z],steel);
  for(const y of[.25,1.1,1.94])cyl(.028,.13,[.02,y,.03],steel);
  panel(.2,.1,.1,[-.06,2.07,.24],steel,[0,Math.PI/2,0]);bar([-.1,2.07,.24],[-.2,2.07,.49],.012,steel);text(2,.34,.16,[-.048,1.4,.81],[0,-Math.PI/2,0]);
  destination=stairsRoot;
  for(const z of[-49.88,-48.12])box([.25,2.4,.14],[23.8,4.57,z],steel);box([.25,.15,1.9],[23.8,5.74,-49],steel);box([.31,.04,1.72],[23.8,3.49,-49],steel);
  const doorBlocker=solid('surface-exit-door',23.72,23.88,-49.8,-48.2),leafBlocker=solid('surface-exit-moving-leaf',23.72,23.88,-49.8,-48.2);
  let doorAmount=0,doorWanted=0;
  function placeDoor(){doorRoot.rotation.y=doorAmount*Math.PI*.56;doorRoot.updateMatrix();doorRoot.updateMatrixWorld(true);doorBlocker.disabled=doorAmount>.88;const angle=doorAmount*Math.PI*.56,ex=23.8+Math.sin(angle)*1.6,ez=-49.8+Math.cos(angle)*1.6;Object.assign(leafBlocker,{minX:Math.min(23.8,ex)-.045,maxX:Math.max(23.8,ex)+.045,minZ:Math.min(-49.8,ez)-.045,maxZ:Math.max(-49.8,ez)+.045});leafBlocker.disabled=doorAmount>.88;}
  const exitDoor={group:doorRoot,leaf:doorLeaf,blocker:doorBlocker,get amount(){return doorAmount;},get open(){return doorWanted===1;},setOpen(value=true){doorWanted=value?1:0;},reset(){doorWanted=doorAmount=0;placeDoor();},update(dt){const before=doorAmount;doorAmount=THREE.MathUtils.damp(doorAmount,doorWanted,3.3,Math.max(0,Math.min(.1,dt)));if(Math.abs(doorAmount-doorWanted)<.001)doorAmount=doorWanted;if(before!==doorAmount)placeDoor();return before!==doorAmount;}};
  placeDoor();

  destination=streetRoot;
  // A short lane, deliberately asymmetric: close residential entries, a
  // shallow cross street beyond, setback facades and a discontinuous skyline.
  box([21,.3,4.6],[33.5,3.31,-49.1],asphalt);
  for(const z of[-51.33,-46.87]){box([20.8,.16,.23],[33.5,3.5,z],concrete);box([20.8,.025,.07],[33.5,3.56,z+(z<-49?.17:-.17)],dark);}
  for(let x=24.8;x<42;x+=2.2){box([.23,.012,.58],[x,3.477,-51.02],steel);for(let k=0;k<6;k++)box([.018,.015,.52],[x-.086+k*.034,3.489,-51.02],dark);}
  panel(.66,.66,.024,[35.7,3.488,-49.6],steel,[-Math.PI/2,0,.1]);for(let i=0;i<7;i++)box([.49,.006,.014],[35.7,3.507,-49.83+i*.078],dark,[0,.1,0]);
  // Fine road repair joints and a darker wall-side damp strip use actual floor
  // geometry. No flat human/background cards occur anywhere in this scene.
  for(const[a,b,z]of[[25,29,-49.9],[29,33,-48.4],[34,38,-50.2],[39,42,-48.5]])bar([a,3.48,z],[b,3.48,z+.13],.006,dark,5);
  const facadeDefs=[{x:27,z:-51.75,w:6,h:8.1,m:plaster,face:1},{x:34.7,z:-51.65,w:8.8,h:10.5,m:brick,face:1},{x:42,z:-52.15,w:5,h:6.3,m:plaster,face:1},{x:27.2,z:-46.55,w:6.4,h:5.2,m:bluePaint,face:-1},{x:35,z:-46.45,w:9,h:8.6,m:plaster,face:-1},{x:42.3,z:-46.2,w:5.6,h:10.1,m:bluePaint,face:-1}];
  function windowFrame(x,y,z,width,height,side,index){
    const r=side===1?0:Math.PI,front=z+side*.19;panel(width+.16,height+.15,.16,[x,y,z],dark,[0,r,0]);panel(width,height,.024,[x,y,front],index%3===0?paleGlass:skyGlass,[0,r,0]);
    for(const xx of[x-width/2,x+width/2])box([.047,height+.08,.1],[xx,y,front+side*.035],steel);
    for(const yy of[y-height/2,y+height/2])box([width+.09,.05,.1],[x,yy,front+side*.035],steel);
    box([.035,height,.04],[x+.12,y,front+side*.05],steel);box([width+.25,.075,.28],[x,y-height/2-.065,front+side*.04],concrete);
    if(index%4===1){for(let k=0;k<6;k++)box([width-.08,.07,.018],[x,y-height*.33+k*height*.13,front+side*.012],dark);}
    if(index%5===2){for(let k=0;k<5;k++)box([.025,height+.05,.07],[x-width*.4+k*width*.2,y,front+side*.12],steel);box([width+.15,.026,.07],[x,y,front+side*.12],steel);}
  }
  let wi=0;
  for(const f of facadeDefs){
    box([f.w,f.h,.55],[f.x,3.47+f.h/2,f.z],f.m);box([f.w+.15,.18,.78],[f.x,3.5+f.h,f.z],concrete);
    for(let y=6.65;y<3.47+f.h-.7;y+=2.75){box([f.w+.04,.13,.65],[f.x,y-.9,f.z],concrete);for(let x=f.x-f.w/2+1.15;x<f.x+f.w/2-.5;x+=2.35)windowFrame(x,y,f.z+f.face*.32,1.16,1.34,f.face,wi++);}
    const dx=f.x-f.w*.27,front=f.z+f.face*.38;
    panel(.96,2.05,.1,[dx,4.495,front],enamel,[0,f.face===1?0:Math.PI,0]);for(const x of[dx-.52,dx+.52])box([.08,2.23,.16],[x,4.54,front],concrete);box([1.12,.1,.17],[dx,5.63,front],concrete);
    box([.045,.2,.08],[dx+.33,4.44,front+f.face*.09],steel);text(3+(wi%3),.27,.14,[dx-.7,5.11,front+f.face*.1],[0,f.face===1?0:Math.PI,0]);
    const pipeX=f.x+f.w*.39;cyl(.052,f.h-.3,[pipeX,3.47+(f.h-.3)/2,front+f.face*.12],steel);for(let y=4.1;y<3.47+f.h;y+=1.8)cyl(.068,.055,[pipeX,y,front+f.face*.12],rust);
    const mx=f.x+f.w*.21;panel(.42,.59,.16,[mx,4.68,front+.06*f.face],steel,[0,f.face===1?0:Math.PI,0]);panel(.22,.14,.02,[mx,4.79,front+f.face*.155],dark,[0,f.face===1?0:Math.PI,0]);bar([mx,4.38,front],[mx,3.56,front],.017,rubber);
    // Tiny conduit brackets and row-specific brick courses break the large
    // surfaces without creating another material draw for every repeated part.
    if(f.m===brick){for(let y=3.64;y<3.47+f.h;y+=.25)box([f.w,.012,.014],[f.x,y,front-.08],mortar);for(let row=0;row<20;row++)for(let x=f.x-f.w/2+.3+(row%2)*.23;x<f.x+f.w/2;x+=.48)box([.012,.19,.014],[x,3.76+row*.25,front-.07],mortar);}
    const acY=6.1,acX=f.x+f.w*.19;panel(1.02,.58,.4,[acX,acY,front+f.face*.24],enamel,[0,f.face===1?0:Math.PI,0]);for(let k=0;k<9;k++)box([.79,.021,.025],[acX,acY-.21+k*.053,front+f.face*.46],steel);for(const x of[acX-.35,acX+.35])box([.04,.16,.48],[x,acY-.37,front+f.face*.1],steel);
  }
  // The doorway at x23.8 is inset into an actual return wall, rather than a
  // floating door onto a detached city plane.
  for(const z of[-51.02,-47.04])box([.5,3.1,1.45],[23.7,5.02,z],plaster);
  box([.5,.66,5.25],[23.7,6.9,-49.04],plaster);box([1.15,.12,2.0],[24.05,5.86,-49],steel);
  for(const z of[-51.42,-46.78])solid('surface-building-boundary-'+z,23.9,43.5,z-.13,z+.13);
  // A low coping supports the close adult at natural eye-near height; its
  // street-side body is solid and cannot be walked through.
  box([3.2,1.18,.34],[31.4,4.06,-47.48],concrete);box([3.32,.075,.43],[31.4,4.6325,-47.48],steel);
  solid('surface-low-wall',29.74,33.06,-47.72,-47.22);
  panel(.35,.48,.09,[30.4,4.55,-51.12],enamel);box([.38,.07,.13],[30.4,4.81,-51.1],steel);
  solid('surface-letterbox',30.18,30.62,-51.22,-50.98);
  // Foreground overhead service wires have actual catenary-like 3D sag.
  function wire(a,b,sag=.3){const points=[];for(let i=0;i<=20;i++){const t=i/20;points.push(new THREE.Vector3(THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t)-Math.sin(t*Math.PI)*sag,THREE.MathUtils.lerp(a[2],b[2],t)));}const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.009,5,false);add(g,rubber);}
  for(const z of[-48,-49.1,-50.2])wire([24.1,10.2,z],[44.5,10,z+.3],.4);
  for(const x of[28.1,38.8])wire([x,9.5,-52],[x+.7,8.8,-46],.22);
  cyl(.11,10.3,[39.8,8.56,-51.55],concrete,undefined,12);bar([39.8,12.35,-51.55],[39.8,12.35,-49.7],.04,steel);for(const z of[-51.2,-50.8,-50.4])cyl(.06,.14,[39.8,12.45,z],paleGlass,undefined,8);
  text(6,.63,.27,[24.0,5.34,-47.68],[0,-Math.PI/2,0]);

  // The final elevated view is on the street side of this wall-mounted
  // camera; placing it behind the facade would occlude the entire ending.
  panel(.16,.21,.045,[26.25,10.0,-51.18],steel);bar([26.25,10.0,-51.16],[26.25,10.0,-50.96],.018,steel);
  panel(.18,.14,.31,[26.25,10.0,-50.92],enamel,[.67,1.29,0]);
  bar([26.34,9.93,-50.89],[26.41,9.87,-50.87],.038,dark,12);

  // A cross-street seen through the end bend supplies depth and morning sky,
  // with a physically blocked turn instead of an abrupt invisible world edge.
  destination=farRoot;
  box([4.9,.3,18],[45.5,3.31,-51],asphalt);for(const z of[-58,-53.4,-46.6]){const h=z===-58?11.2:7.5;box([4.5,h,4.2],[49.1,3.47+h/2,z],z===-53.4?brick:bluePaint);for(let y=5.5;y<3.47+h-1;y+=2.7)for(const x of[47.9,50])windowFrame(x,y,z+2.22,1.1,1.3,1,wi++);}
  box([.36,1.02,3.86],[43.3,3.98,-49.1],plaster);box([.46,.09,4.04],[43.3,4.54,-49.1],steel);solid('surface-end-low-wall',43.1,43.55,-51.2,-47);
  // Three distant roofline masses are full-volume geometry with parapets; no
  // flat scenic image is exposed by sideways camera motion.
  for(const[x,z,w,h]of[[33.5,-60,9.5,15.2],[42.7,-61,8,11.7],[51.9,-58,7,14.5]]){box([w,h,4.2],[x,3.47+h/2,z],concrete);box([w+.24,.27,4.4],[x,3.47+h,z],steel);for(let level=1;level<5;level++)for(let k=0;k<3;k++)panel(1.1,1.35,.055,[x-w*.32+k*w*.3,3.47+level*2.7,z+2.14],dark);}
  flush();

  // Familiar licensed household props are retained only at one near doorway.
  const detailsRoot=new THREE.Group();detailsRoot.name='surface_original_household_assets';streetRoot.add(detailsRoot);
  function cloneAsset(id,at,rotation=0){const source=models.get(id)?.group||models.get(id);if(!source?.isObject3D)return;const clone=source.clone(true);clone.position.set(0,0,0);clone.rotation.set(0,rotation,0);clone.visible=true;clone.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(clone);clone.position.set(at[0]-(b.min.x+b.max.x)/2,at[1]-b.min.y,at[2]-(b.min.z+b.max.z)/2);clone.traverse(o=>{o.castShadow=o.receiveShadow=false;if(o.isMesh){const mats=(Array.isArray(o.material)?o.material:[o.material]).map(m=>{const c=m.clone();c.envMapIntensity=.72;ownedMaterials.add(c);return c;});o.material=Array.isArray(o.material)?mats:mats[0];}o.matrixAutoUpdate=true;o.matrixWorldAutoUpdate=true;});detailsRoot.add(clone);clone.updateMatrixWorld(true);clone.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});diagnostics.actualAssets.push(id);}
  cloneAsset('shoe-pair',[25.22,3.49,-51.1],.15);

  // Exactly one source adult rig is animated close by. Distant real adults
  // share the existing baked normalized source LOD and one draw call.
  const birdRoot=new THREE.Group();birdRoot.name='surface_actual_adult_pigeons';streetRoot.add(birdRoot);
  const pigeonActor=createPigeonActor?.({name:'surface_near_adult_observer',position:anchors.nearBird.toArray(),yaw:-1.12,height:.31,environmentIntensity:.65})||null;
  if(pigeonActor){birdRoot.add(pigeonActor.group);diagnostics.activeSkeletons=1;diagnostics.pigeonCount=1;}
  let flock=null;const birdBases=[];
  const sourceGeometry=flockGeometry?.geometry||flockGeometry,sourceMaterial=flockGeometry?.material;
  if(sourceGeometry?.isBufferGeometry&&sourceMaterial){const list=Array.isArray(sourceMaterial)?sourceMaterial:[sourceMaterial],copies=list.map(m=>{const c=m.clone();c.envMapIntensity=.58;c.emissiveIntensity=0;ownedMaterials.add(c);return c;});
    flock=new THREE.InstancedMesh(sourceGeometry,Array.isArray(sourceMaterial)?copies:copies[0],36);flock.name='surface_36_source_lod_adults';birdRoot.add(flock);flock.castShadow=flock.receiveShadow=false;diagnostics.instancedDrawCalls++;diagnostics.pigeonCount+=36;
    for(let i=0;i<36;i++){const row=Math.floor(i/12),t=.27+(i%12)*.055,x=24.1+20.4*t,z=[-48,-49.1,-50.2][row]+.3*t,y=10.2-.2*t-Math.sin(t*Math.PI)*.4;birdBases.push({x,y,z,yaw:Math.sin(i*1.71)*Math.PI});}
  }
  const dummy=new THREE.Object3D();let attentionTime=-1,attentionTick=0,attentionComplete=false,watchActive=false;
  function uploadBirds(progress=0,playerPosition=null){if(!flock)return;const target=playerPosition||new THREE.Vector3(32,5.07,-49);birdBases.forEach((b,i)=>{const p=THREE.MathUtils.smoothstep(progress-i*.044,0,.65),face=Math.atan2(target.x-b.x,target.z-b.z),angle=b.yaw+Math.atan2(Math.sin(face-b.yaw),Math.cos(face-b.yaw))*p;dummy.position.set(b.x,b.y,b.z);dummy.rotation.set(0,angle,0);dummy.scale.setScalar(.94+(i%4)*.035);dummy.updateMatrix();flock.setMatrixAt(i,dummy.matrix);});flock.instanceMatrix.needsUpdate=true;flock.computeBoundingSphere();flock.computeBoundingBox();diagnostics.pigeonMatrixUploads++;}
  uploadBirds();diagnostics.pigeonMatrixUploads=0;
  const skyGeometry=new THREE.SphereGeometry(85,24,12,0,Math.PI*2,0,Math.PI/2),skyMat=new THREE.MeshBasicMaterial({name:'surface_morning_sky',color:'#b4c4c6',side:THREE.BackSide,depthWrite:false,toneMapped:false});geometries.add(skyGeometry);ownedMaterials.add(skyMat);const sky=new THREE.Mesh(skyGeometry,skyMat);sky.position.set(32,2.8,-49);sky.frustumCulled=false;sky.renderOrder=-10;streetRoot.add(sky);
  let active=false,time=0,lastStreetVisible=false,morningMix=0;
  function lighting(position=null){if(!sharedLight)return;const x=position?.x??12.6,mix=THREE.MathUtils.smoothstep(x,21.2,25.1);morningMix=mix;
    sharedLight.visible=true;sharedLight.position.set(THREE.MathUtils.lerp(21.5,32.5,mix),THREE.MathUtils.lerp(6.5,13.5,mix),-48.6);sharedLight.rotation.set(-Math.PI/2,0,-.1*mix);sharedLight.width=THREE.MathUtils.lerp(3.6,16,mix);sharedLight.height=THREE.MathUtils.lerp(5.8,7.5,mix);sharedLight.color.set(mix>.5?'#e0e1cb':'#a9b5b0');sharedLight.intensity=THREE.MathUtils.lerp(1.9,5.8,mix);sharedLight.updateMatrix();sharedLight.updateMatrixWorld(true);
  }
  function updateVisibility(position){const x=position?.x??12.6;streetRoot.visible=exitDoor.amount>.006||x>23.88;stairsRoot.visible=x<26.3;doorRoot.visible=x<26.8;diagnostics.visibleStreet=streetRoot.visible;detailsRoot.visible=x<29;diagnostics.detailVisible=detailsRoot.visible;
    if(lastStreetVisible!==streetRoot.visible){lastStreetVisible=streetRoot.visible;diagnostics.visibilityTransitions=(diagnostics.visibilityTransitions||0)+1;}
  }
  function reset(){time=0;attentionTime=-1;attentionTick=0;attentionComplete=watchActive=false;exitDoor.reset();pigeonActor?.reset();uploadBirds();diagnostics.pigeonMatrixUploads=0;group.visible=active;updateVisibility();}
  group.updateMatrixWorld(true);for(const root of[stairsRoot,farRoot,detailsRoot])root.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});
  group.visible=false;updateVisibility();
  return{group,stairsRoot,streetRoot,farRoot,anchors,cctvPose,floorZones,colliders,exitDoor,nearBird:pigeonActor,flock,diagnostics,floorHeightAt:surfaceFloorHeightAt,updateVisibility,
    setActive(value){active=!!value;group.visible=active;if(active)lighting();else pigeonActor?.stop();},
    setMorning(value=true){if(active)lighting(new THREE.Vector3(value?26:12.6,0,0));},
    setWatchActive(value=true){watchActive=!!value;},
    startAttention(){if(attentionTime<0){attentionTime=0;attentionTick=0;attentionComplete=false;watchActive=true;}},
    update(dt,{camera=null,playerPosition=camera?.position,stage=null}={}){void stage;if(!active){diagnostics.hiddenUpdatesSkipped++;return;}const step=Number.isFinite(dt)?Math.max(0,Math.min(.1,dt)):0;time+=step;exitDoor.update(step);updateVisibility(playerPosition);lighting(playerPosition);
      if(pigeonActor&&streetRoot.visible){pigeonActor.group.visible=true;pigeonActor.update(step,watchActive?camera:null);}
      if(attentionTime>=0&&!attentionComplete&&streetRoot.visible){attentionTime+=step;attentionTick+=step;if(attentionTick>=.25){attentionTick=0;uploadBirds(attentionTime,playerPosition);}if(attentionTime>=2.4){uploadBirds(3,playerPosition);attentionComplete=true;}}
      diagnostics.attentionComplete=attentionComplete;diagnostics.nearObserver=pigeonActor?.diagnostics||null;diagnostics.morningMix=morningMix;
    },reset,
    dispose(){group.removeFromParent();pigeonActor?.dispose();geometries.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());ownedTextures.forEach(t=>t.dispose());}
  };
}

function makeAtlas(){let texture;
  if(typeof document==='undefined'){texture=new THREE.DataTexture(new Uint8Array([160,172,163,255]),1,1);texture.needsUpdate=true;}
  else{const c=document.createElement('canvas');c.width=2048;c.height=256;const ctx=c.getContext('2d');const labels=[['지상','EXIT ↑'],['비상 출입문','PUSH TO OPEN'],['밀어서 여시오','PUSH'],['청안로 17길','21-3'],['청안로 17길','23-1'],['청안로 17길','25'],['청안시','CHEONGAN'],['외부 관찰','049']];labels.forEach((lines,i)=>{const x=i*256;ctx.fillStyle=i===0?'#25493e':i===6?'#355467':'#293735';ctx.fillRect(x,0,256,256);ctx.strokeStyle='#9ba99e';ctx.strokeRect(x+8,8,240,240);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#d3d7c9';ctx.font='bold 28px "Malgun Gothic",sans-serif';ctx.fillText(lines[0],x+128,92,232);ctx.font='20px monospace';ctx.fillText(lines[1],x+128,163,232);});texture=new THREE.CanvasTexture(c);}
  texture.colorSpace=THREE.SRGBColorSpace;return{texture,material:new THREE.MeshBasicMaterial({name:'surface_address_and_exit_atlas',map:texture,color:'#c5cfc6',toneMapped:false})};
}
