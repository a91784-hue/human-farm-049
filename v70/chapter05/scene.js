import * as THREE from 'room-module-2';
import {applyDecayMaterial,applyDecayToRoot} from '../shared/decay.js?v=20261209.70';
import {drawFacilityTile} from '../shared/symbols.js?v=20261209.70';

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
  const diagnostics={graphicalApproval:false,newLights:0,sharedLights:sharedLight?1:0,shadowPasses:0,authoredTriangles:0,staticDrawCalls:0,instancedDrawCalls:0,pigeonCount:0,pigeonMatrixUploads:0,activeSkeletons:0,hiddenUpdatesSkipped:0,actualAssets:[],humanModels:0,stairsRiseMeters:STAIR_RISE,stairsRisers:24,alleyLengthMeters:19,visibleStreet:false,detailVisible:true,footageStatus:'in-engine exterior and observer staging; optional video override',materialSources:'Existing licensed scanned wall PBR and original adult pigeon asset; dimensional 3D architectural assemblies'};
  const material=(name,options)=>{const m=new THREE.MeshStandardMaterial({name,...options});ownedMaterials.add(m);return m;};
  const cloneMat=(source,name,options={})=>{const m=source?.clone()||new THREE.MeshStandardMaterial();m.name=name;for(const[k,v]of Object.entries(options))m[k]?.isColor?m[k].set(v):m[k]=v;ownedMaterials.add(m);return m;};
  const concrete=cloneMat(materials.wallMaterial,'surface_scanned_board_concrete',{color:'#8d9187',roughness:.94,envMapIntensity:.32});concrete.normalScale?.set(.18,.18);
  const stairConcrete=cloneMat(concrete,'surface_stair_dark_concrete',{color:'#667069',envMapIntensity:.22});
  const asphalt=cloneMat(concrete,'surface_granular_asphalt',{color:'#56605c',roughness:.97,envMapIntensity:.4});asphalt.normalScale?.set(.85,.85);asphalt.aoMapIntensity=.8;
  const plaster=cloneMat(concrete,'surface_aged_ivory_render',{color:'#adb1a9',envMapIntensity:.43,aoMapIntensity:.7,normalScale:new THREE.Vector2(.42,.42)});
  const bluePaint=cloneMat(concrete,'surface_faded_blue_render',{color:'#73817f',envMapIntensity:.4,aoMapIntensity:.7,normalScale:new THREE.Vector2(.38,.38)});
  const brick=cloneMat(concrete,'surface_ochre_brick',{color:'#7c756c',envMapIntensity:.4,roughness:.96,aoMapIntensity:.7,normalScale:new THREE.Vector2(.45,.45)});
  const mortar=cloneMat(concrete,'surface_mortar_return',{color:'#a39b87',envMapIntensity:.42});
  const steel=cloneMat(materials.metalMaterial,'surface_galvanized_metal',{color:'#7a8380',metalness:.63,roughness:.58,envMapIntensity:.6});
  const enamel=material('surface_painted_sheet_metal',{color:'#667973',roughness:.68,metalness:.22,envMapIntensity:.6});
  const dark=material('surface_deep_recess',{color:'#111c1e',roughness:.94,envMapIntensity:.3});
  const rubber=material('surface_rubber_and_cable',{color:'#212a28',roughness:.86,envMapIntensity:.38});
  const rust=material('surface_oxidized_clamps',{color:'#655341',roughness:.9,metalness:.22,envMapIntensity:.4});
  const lamp=material('surface_service_diffuser',{color:'#a8afa0',emissive:'#a4af95',emissiveIntensity:.55,roughness:.6});
  const skyGlass=material('surface_window_sky_reflection',{color:'#34494d',metalness:.25,roughness:.36,envMapIntensity:.72});
  const paleGlass=cloneMat(skyGlass,'surface_window_dusty_glass',{color:'#737970',roughness:.52,envMapIntensity:.48});
  for(const m of[concrete,asphalt,plaster,bluePaint,brick,mortar])applyDecayMaterial(m,{strength:.55});
  applyDecayMaterial(stairConcrete,{strength:1.15});
  for(const m of[steel,enamel,rust])applyDecayMaterial(m,{kind:'metal',strength:.8});
  const atlas=makeAtlas();ownedMaterials.add(atlas.material);ownedTextures.add(atlas.texture);
  let destination=stairsRoot;
  const transform=(p=[0,0,0],r=[0,0,0])=>new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(1,1,1));
  function add(geometry,mat,p=[0,0,0],r=[0,0,0],keepUV=false){
    geometry.applyMatrix4(transform(p,r));const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
    if(!keepUV){const pos=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(pos.count*2);for(let i=0;i<pos.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));uv[i*2]=ax>ay&&ax>az?pos.getZ(i):pos.getX(i);uv[i*2+1]=ay>ax&&ay>az?pos.getZ(i):pos.getY(i);}const density=mat===asphalt?3.3:mat===plaster||mat===bluePaint||mat===brick?1.35:1;for(let j=0;j<uv.length;j++)uv[j]*=density;g.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
    let byMaterial=batches.get(destination);if(!byMaterial){byMaterial=new Map();batches.set(destination,byMaterial);}if(!byMaterial.has(mat))byMaterial.set(mat,[]);byMaterial.get(mat).push(g);
  }
  const box=(size,p,mat,r=[0,0,0])=>add(new THREE.BoxGeometry(...size),mat,p,r);
  const cyl=(radius,length,p,mat,r=[0,0,0],sides=10)=>add(new THREE.CylinderGeometry(radius,radius,length,sides,1),mat,p,r);
  function bar(a,b,radius,mat,sides=8){const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av),g=new THREE.CylinderGeometry(radius,radius,delta.length(),sides,1);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));g.translate(...av.add(bv).multiplyScalar(.5).toArray());add(g,mat);}
  function panel(w,h,d,p,mat,r=[0,0,0]){const q=.015,x=-w/2,y=-h/2,s=new THREE.Shape();s.moveTo(x+q,y);s.lineTo(x+w-q,y);s.quadraticCurveTo(x+w,y,x+w,y+q);s.lineTo(x+w,y+h-q);s.quadraticCurveTo(x+w,y+h,x+w-q,y+h);s.lineTo(x+q,y+h);s.quadraticCurveTo(x,y+h,x,y+h-q);s.lineTo(x,y+q);s.quadraticCurveTo(x,y,x+q,y);const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:1,curveSegments:2,steps:1});g.translate(0,0,-d/2);add(g,mat,p,r);}
  function text(tile,w,h,p,r=[0,0,0]){const g=new THREE.PlaneGeometry(w,h),uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,tile*.125+.002+uv.getX(i)*.121,.005+uv.getY(i)*.99);add(g,atlas.material,p,r,true);}
  const solid=(id,minX,maxX,minZ,maxZ)=>{const c={id,minX,maxX,minZ,maxZ,disabled:false};colliders.push(c);return c;};
  function flush(){for(const[parent,map]of batches)for(const[mat,parts]of map){const count=parts.reduce((s,g)=>s+g.attributes.position.count,0),geometry=new THREE.BufferGeometry();for(const[name,stride]of[['position',3],['normal',3],['uv',2]]){const array=new Float32Array(count*stride);let offset=0;for(const g of parts){array.set(g.attributes[name].array,offset);offset+=g.attributes[name].array.length;}geometry.setAttribute(name,new THREE.BufferAttribute(array,stride));}// Static contact/sky occlusion is baked once. It adds no shadow map,
      // render pass, texture, light, or per-frame work; indoor stair vertices
      // remain white so the approved stair lighting is unchanged.
      if(mat.isMeshStandardMaterial){const pos=geometry.attributes.position,n=geometry.attributes.normal,color=new Float32Array(count*3),outside=parent===streetRoot||parent===farRoot;
        for(let i=0;i<count;i++){let value=1;const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
          if(outside&&mat!==lamp){const height=THREE.MathUtils.smoothstep(y,3.5,8.5),along=THREE.MathUtils.smoothstep(x,25,43);
            value=.69+.19*height+.045*along;if(n.getZ(i)>.3)value*=.94;else if(n.getZ(i)<-.3)value*=.83;
            if(y<3.64&&n.getY(i)>.4){const edge=Math.min(Math.abs(z+51.24),Math.abs(z+46.96));value=.49+.26*THREE.MathUtils.smoothstep(edge,0,1.2)+.07*along;value*=.96+.04*Math.sin(x*.91+z*2.1);}
            else if(n.getY(i)<-.3)value*=.62;else if(n.getY(i)>.4)value=Math.min(1,value+.12);
          }color[i*3]=value*(outside?.96:1);color[i*3+1]=value*(outside?.985:1);color[i*3+2]=value;}
        mat.vertexColors=true;geometry.setAttribute('color',new THREE.BufferAttribute(color,3));}
      parts.forEach(g=>g.dispose());geometry.computeBoundingSphere();geometry.computeBoundingBox();geometries.add(geometry);const mesh=new THREE.Mesh(geometry,mat);mesh.name=mat.name+'_merged';mesh.castShadow=mesh.receiveShadow=false;mesh.updateMatrix();mesh.matrixAutoUpdate=false;parent.add(mesh);diagnostics.staticDrawCalls++;diagnostics.authoredTriangles+=count/3;}batches.clear();}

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
  add(new THREE.BoxGeometry(21,.3,4.6,32,1,8),asphalt,[33.5,3.31,-49.1]);
  for(const z of[-51.33,-46.87]){box([20.8,.16,.23],[33.5,3.5,z],concrete);box([20.8,.025,.07],[33.5,3.56,z+(z<-49?.17:-.17)],dark);}
  for(let x=24.8;x<42;x+=2.2){box([.23,.012,.58],[x,3.477,-51.02],steel);for(let k=0;k<6;k++)box([.018,.015,.52],[x-.086+k*.034,3.489,-51.02],dark);}
  panel(.66,.66,.024,[35.7,3.488,-49.6],steel,[-Math.PI/2,0,.1]);for(let i=0;i<7;i++)box([.49,.006,.014],[35.7,3.507,-49.83+i*.078],dark,[0,.1,0]);
  // Fine road repair joints and a darker wall-side damp strip use actual floor
  // geometry. No flat human/background cards occur anywhere in this scene.
  for(const[a,b,z]of[[25,29,-49.9],[29,33,-48.4],[34,38,-50.2],[39,42,-48.5]])bar([a,3.48,z],[b,3.48,z+.13],.006,dark,5);
  const facadeDefs=[
    {x:27,z:-51.75,w:6,h:8.1,m:plaster,face:1,columns:[-1.72,.58],windowW:1.13,windowH:1.42,first:6.45,pitch:2.7,ac:[1.85,5.98]},
    {x:34.7,z:-51.65,w:8.8,h:10.5,m:brick,face:1,columns:[-2.8,-.62,2.25],windowW:1.04,windowH:1.37,first:6.2,pitch:2.9,ac:[1.12,8.8]},
    {x:42,z:-52.15,w:5,h:6.3,m:plaster,face:1,columns:[-1.3,.9],windowW:.92,windowH:1.5,first:6.6,pitch:2.8},
    {x:27.2,z:-46.55,w:6.4,h:5.2,m:bluePaint,face:-1,columns:[-1.9,.35],windowW:1.46,windowH:1.2,first:6.35,pitch:2.8},
    {x:35,z:-46.45,w:9,h:8.6,m:plaster,face:-1,columns:[-3.12,-.38,2.75],windowW:1.23,windowH:1.4,first:6.65,pitch:2.65,ac:[1.54,5.7]},
    {x:42.3,z:-46.2,w:5.6,h:10.1,m:bluePaint,face:-1,columns:[-1.48,1.07],windowW:1.1,windowH:1.34,first:6.3,pitch:2.8}
  ];
  function windowFrame(x,y,z,width,height,side,index){
    const r=side===1?0:Math.PI,glassZ=z-side*.125,frameZ=z+side*.025;
    panel(width+.035,height+.035,.032,[x,y,z-side*.18],dark,[0,r,0]);
    panel(width-.075,height-.07,.018,[x,y,glassZ],index%4===0?paleGlass:skyGlass,[0,r,0]);
    // The glazing sits behind the facade plane. Deep dark jambs and the
    // projecting sill remain visible when looking along or across the lane.
    for(const xx of[x-width/2+.018,x+width/2-.018]){box([.045,height,.19],[xx,y,z-side*.06],dark);box([.036,height+.035,.045],[xx,y,frameZ],steel);}
    for(const yy of[y-height/2+.018,y+height/2-.018]){box([width,.042,.2],[x,yy,z-side*.06],dark);box([width+.035,.035,.045],[x,yy,frameZ],steel);}
    box([.026,height-.07,.035],[x+width*(index%3===0?-.18:.08),y,glassZ+side*.035],steel);
    box([width+.24,.075,.35],[x,y-height/2-.055,z+side*.055],concrete);
    if(index%5===1){for(let k=0;k<5;k++)box([width-.09,.065,.012],[x,y-height*.32+k*height*.13,glassZ+side*.018],dark);}
    if(index%7===2){for(let k=0;k<4;k++)box([.021,height+.035,.045],[x-width*.36+k*width*.24,y,frameZ+side*.065],steel);box([width+.08,.025,.045],[x,y,frameZ+side*.065],steel);}
  }
  let wi=0;
  for(const[fIndex,f]of facadeDefs.entries()){
    const left=f.x-f.w/2,right=f.x+f.w/2,top=3.47+f.h,faceZ=f.z+f.face*.275;
    const rows=[];for(let y=f.first;y<top-f.windowH*.5-.55;y+=f.pitch)rows.push(y);
    const holes=[];let lower=3.47;
    for(const[yIndex,y]of rows.entries()){
      const bottom=y-f.windowH/2,upper=y+f.windowH/2;
      if(bottom>lower)box([f.w,bottom-lower,.55],[f.x,(bottom+lower)/2,f.z],f.m);
      const xs=f.columns.filter((_,i)=>!(fIndex===1&&yIndex===2&&i===1)).map(x=>f.x+x+(yIndex===1&&fIndex===4?.12:0));let cursor=left;
      for(const x of xs){const edge=x-f.windowW/2;if(edge>cursor)box([edge-cursor,f.windowH,.55],[(edge+cursor)/2,y,f.z],f.m);windowFrame(x,y,faceZ,f.windowW,f.windowH,f.face,wi++);holes.push({x,y,w:f.windowW,h:f.windowH});cursor=x+f.windowW/2;}
      if(cursor<right)box([right-cursor,f.windowH,.55],[(right+cursor)/2,y,f.z],f.m);lower=upper;
    }
    if(lower<top)box([f.w,top-lower,.55],[f.x,(top+lower)/2,f.z],f.m);
    box([f.w+.15,.18,.78],[f.x,3.5+f.h,f.z],concrete);
    box([f.w,.29,.59],[f.x,3.615,f.z],concrete);
    const dx=f.x-f.w*(fIndex%2?.31:.27),front=f.z+f.face*.38;
    panel(1.09,2.18,.05,[dx,4.52,front-f.face*.025],dark,[0,f.face===1?0:Math.PI,0]);
    panel(.92,2.02,.075,[dx,4.495,front],enamel,[0,f.face===1?0:Math.PI,0]);for(const x of[dx-.52,dx+.52])box([.08,2.23,.16],[x,4.54,front],concrete);box([1.12,.1,.17],[dx,5.63,front],concrete);
    box([.045,.2,.08],[dx+.33,4.44,front+f.face*.09],steel);text(3+(fIndex%3),.27,.14,[dx-.7,5.11,front+f.face*.1],[0,f.face===1?0:Math.PI,0]);
    const pipeX=f.x+f.w*(fIndex%2?.43:.39);cyl(.052,f.h-.3,[pipeX,3.47+(f.h-.3)/2,front+f.face*.12],steel);for(let y=4.1;y<top;y+=1.8)cyl(.068,.055,[pipeX,y,front+f.face*.12],rust);
    if(fIndex!==2&&fIndex!==5){const mx=f.x+f.w*.21;panel(.42,.59,.16,[mx,4.68,front+.06*f.face],steel,[0,f.face===1?0:Math.PI,0]);panel(.22,.14,.02,[mx,4.79,front+f.face*.155],dark,[0,f.face===1?0:Math.PI,0]);bar([mx,4.38,front],[mx,3.56,front],.017,rubber);}
    // Mapped render is retained on the brick house. Narrow mortar courses
    // respect window openings instead of running across the glazing.
    if(f.m===brick){for(let y=3.64;y<top;y+=.25){let cursor=left;for(const h of holes.filter(h=>Math.abs(y-h.y)<h.h/2).sort((a,b)=>a.x-b.x)){const end=h.x-h.w/2;if(end>cursor)box([end-cursor,.008,.01],[(end+cursor)/2,y,faceZ+.008],mortar);cursor=h.x+h.w/2;}if(cursor<right)box([right-cursor,.008,.01],[(right+cursor)/2,y,faceZ+.008],mortar);}
      for(let row=0;row<20;row++)for(let x=left+.3+(row%2)*.23;x<right;x+=.48){const y=3.76+row*.25;if(!holes.some(h=>Math.abs(x-h.x)<h.w/2+.03&&Math.abs(y-h.y)<h.h/2+.1))box([.008,.18,.01],[x,y,faceZ+.01],mortar);}}
    if(f.ac){const acX=f.x+f.ac[0],acY=f.ac[1],acW=fIndex===4?.8:1.02;
      panel(acW+.12,.69,.035,[acX,acY,front+f.face*.02],dark,[0,f.face===1?0:Math.PI,0]);panel(acW,.58,.4,[acX,acY,front+f.face*.24],enamel,[0,f.face===1?0:Math.PI,0]);
      for(let k=0;k<9;k++)box([acW-.19,.021,.025],[acX,acY-.21+k*.053,front+f.face*.46],steel);for(const x of[acX-.29,acX+.29])box([.04,.16,.48],[x,acY-.37,front+f.face*.1],steel);
      bar([acX+acW/2,acY-.1,front+f.face*.19],[acX+acW/2+.18,acY-.1,front+f.face*.19],.026,rubber);bar([acX+acW/2+.18,acY-.1,front+f.face*.19],[acX+acW/2+.18,acY-.85,front+f.face*.13],.026,rubber);}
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
  box([4.9,.3,18],[45.5,3.31,-51],asphalt);for(const z of[-58,-53.4,-46.6]){const h=z===-58?11.2:7.5;box([4.5,h,4.2],[49.1,3.47+h/2,z],z===-53.4?brick:bluePaint);for(let y=5.5;y<3.47+h-1;y+=2.7)for(const x of[47.9,50])windowFrame(x,y,z+2.36,1.1,1.3,1,wi++);}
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
    // Irregular small groups share real wire/perimeter support. Gaps and
    // isolated roof birds avoid the appearance of manufactured rows.
    const wireGroups=[[.29,.318,.406,.49,.517,.544,.71,.742],[.353,.38,.42,.604,.637,.812],[.268,.309,.34,.564,.591,.756,.795,.826]];
    wireGroups.forEach((positions,row)=>positions.forEach(t=>birdBases.push({x:24.1+20.4*t,y:10.2-.2*t-Math.sin(t*Math.PI)*.4,z:[-48,-49.1,-50.2][row]+.3*t,yaw:Math.sin(birdBases.length*1.71)*Math.PI})));
    const roofGroups=[[0,[-1.9,-1.59,.22]],[1,[-2.6,.83,1.16]],[3,[-.25,.12]],[4,[-2.76,-2.4,.91]],[5,[-1.05,-.73,.53]]];
    roofGroups.forEach(([index,offsets])=>{const f=facadeDefs[index];offsets.forEach(offset=>birdBases.push({x:f.x+offset,y:3.59+f.h,z:f.z+f.face*.28,yaw:Math.sin(birdBases.length*1.71)*Math.PI}));});
  }
  const dummy=new THREE.Object3D();let attentionTime=-1,attentionTick=0,attentionComplete=false,watchActive=false;
  function uploadBirds(progress=0,playerPosition=null){if(!flock)return;const target=playerPosition||new THREE.Vector3(32,5.07,-49);birdBases.forEach((b,i)=>{const p=THREE.MathUtils.smoothstep(progress-i*.044,0,.65),face=Math.atan2(target.x-b.x,target.z-b.z),angle=b.yaw+Math.atan2(Math.sin(face-b.yaw),Math.cos(face-b.yaw))*p;dummy.position.set(b.x,b.y,b.z);dummy.rotation.set(0,angle,0);dummy.scale.setScalar(.94+(i%4)*.035);dummy.updateMatrix();flock.setMatrixAt(i,dummy.matrix);});flock.instanceMatrix.needsUpdate=true;flock.computeBoundingSphere();flock.computeBoundingBox();diagnostics.pigeonMatrixUploads++;}
  uploadBirds();diagnostics.pigeonMatrixUploads=0;
  const skyGeometry=new THREE.SphereGeometry(85,24,12,0,Math.PI*2,0,Math.PI/2),skyMat=new THREE.MeshBasicMaterial({name:'surface_morning_sky',color:'#b4c4c6',side:THREE.BackSide,depthWrite:false,toneMapped:false});geometries.add(skyGeometry);ownedMaterials.add(skyMat);const sky=new THREE.Mesh(skyGeometry,skyMat);sky.position.set(32,2.8,-49);sky.frustumCulled=false;sky.renderOrder=-10;streetRoot.add(sky);
  let active=false,time=0,lastStreetVisible=false,morningMix=0;
  function lighting(position=null){if(!sharedLight)return;const x=position?.x??12.6,mix=THREE.MathUtils.smoothstep(x,21.2,25.1);morningMix=mix;
    sharedLight.visible=true;sharedLight.position.set(THREE.MathUtils.lerp(21.5,35.5,mix),THREE.MathUtils.lerp(6.5,14.5,mix),THREE.MathUtils.lerp(-48.6,-45.8,mix));sharedLight.rotation.set(-Math.PI/2-.18*mix,0,-.14*mix);sharedLight.width=THREE.MathUtils.lerp(3.6,12,mix);sharedLight.height=THREE.MathUtils.lerp(5.8,6.5,mix);sharedLight.color.set(mix>.5?'#d7dedc':'#a9b5b0');sharedLight.intensity=THREE.MathUtils.lerp(1.9,4.5,mix);sharedLight.updateMatrix();sharedLight.updateMatrixWorld(true);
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
  else{const c=document.createElement('canvas');c.width=2048;c.height=256;const ctx=c.getContext('2d');const tiles=[['up',''],['exit',''],['exit',''],['human','21'],['human','23'],['human','25'],['bird',''],['eye','049']];tiles.forEach(([symbol,id],i)=>drawFacilityTile(ctx,i*256,0,256,256,{symbol,id}));texture=new THREE.CanvasTexture(c);}
  texture.colorSpace=THREE.SRGBColorSpace;return{texture,material:new THREE.MeshBasicMaterial({name:'surface_address_and_exit_atlas',map:texture,color:'#c5cfc6',toneMapped:false})};
}
