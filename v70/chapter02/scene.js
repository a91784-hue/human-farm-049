import * as THREE from 'room-module-2';
import {applyDecayMaterial,applyDecayToRoot} from '../shared/decay.js?v=20261209.70';
import {drawFacilityTile} from '../shared/symbols.js?v=20261209.70';

// Meter-scale manufactured architecture. Furnishings in the control room are
// clones of the actual licensed GLBs already loaded by the studio host.
export function createChapter02(scene, {materials = {}, models = new Map(), sharedLight = null, ownControlRoom = true, createPigeonActor = null} = {}) {
  const group = new THREE.Group(); group.name = 'chapter02_service_corridor'; scene.add(group);
  const structure = new THREE.Group(); structure.name = 'corridor_static'; group.add(structure);
  const controlRoom = new THREE.Group(); controlRoom.name = 'control_room'; group.add(controlRoom);
  const lightRoot = new THREE.Group(); lightRoot.name = 'chapter02_fixed_light_allocation'; scene.add(lightRoot);
  const colliders = [], floorZones = [
    {id:'chapter02-corridor',minX:-1.1,maxX:1.1,minZ:-15.27,maxZ:0,y:-.13},
    ...(ownControlRoom ? [{id:'chapter02-control',minX:-2.3,maxX:2.3,minZ:-20.2,maxZ:-15.2,y:-.13}] : []),
    {id:'chapter02-service-alcove',minX:1.05,maxX:2.05,minZ:-10.65,maxZ:-9.35,y:-.13},
  ];
  const anchors = {
    entry:new THREE.Vector3(.12,1.47,-1),
    door048:new THREE.Vector3(-1.06,1,-4.15),
    door047:new THREE.Vector3(1.06,1,-7.55),
    cctv:new THREE.Vector3(-.86,2.24,-9.15),
    controlDoor:new THREE.Vector3(0,1,-15.2),
    controlEntry:new THREE.Vector3(0,1.47,-15.7),
    end:new THREE.Vector3(0,1.47,-17.5),
    pigeon:new THREE.Vector3(0,.12,-8.8),
    pigeonFloor:new THREE.Vector3(0,-.13,-8.8),
    pigeonRetreat:new THREE.Vector3(1.75,-.13,-10.35),
  };
  const diagnostics = {dimensionsMeters:{corridor:[2.2,2.55,15.2],controlRoom:[4.6,2.55,5]},
    staticDrawCalls:0,triangles:0,lights:1,shadowedLights:0,actualFurniture:[],
    materialSources:'Existing Poly Haven scanned wall maps reused for painted concrete and rough epoxy; licensed studio furniture GLBs',
    graphicalApproval:false};
  const mat = (name, values) => new THREE.MeshStandardMaterial({name,...values});
  const concrete = materials.wallMaterial?.clone() || mat('fallback_concrete',{color:'#747c7a',roughness:.94});
  concrete.name='painted_cast_concrete'; concrete.color.set('#898c78'); concrete.roughness=.94;
  const lowerPaint=concrete.clone(); lowerPaint.name='aged_lower_wall_paint';lowerPaint.color.set('#49574b');
  const floor=concrete.clone();floor.name='rough_concrete_epoxy';floor.color.set('#626b65');floor.roughness=.78;floor.normalScale?.set(.08,.08);
  const steel=materials.metalMaterial?.clone() || mat('steel',{color:'#7c8580',metalness:.75,roughness:.47});
  steel.name='corridor_brushed_steel';steel.color.set('#68746f');steel.roughness=.47;
  const dark=mat('dark_rubber_and_recesses',{color:'#101918',roughness:.88});
  const doorPaint=mat('worn_powder_coat',{color:'#58655e',roughness:.63,metalness:.28,
    normalMap:concrete.normalMap,normalScale:new THREE.Vector2(.055,.055),roughnessMap:concrete.roughnessMap});
  const rust=mat('pipe_joint_oxidation',{color:'#51473a',roughness:.9,metalness:.15});
  const enamel=mat('service_cream_enamel',{color:'#b4b7a7',roughness:.66,metalness:.1});
  const blackGlass=mat('dark_observation_glazing',{color:'#081111',metalness:.25,roughness:.2,envMapIntensity:.18});
  const amber=mat('amber_emergency_strip',{color:'#7b6846',emissive:'#ad7b3c',emissiveIntensity:.25,roughness:.7});
  const diffuserMats=[0,1,2].map(i=>mat('fluorescent_diffuser_'+i,{color:'#c3d0c7',emissive:'#c1d3ce',emissiveIntensity:0,roughness:.5}));
  const blueScreen=mat('camera_lens_coating',{color:'#12312e',roughness:.13,metalness:.4,envMapIntensity:.4});
  const led=mat('record_indicator',{color:'#882824',emissive:'#c5392a',emissiveIntensity:.5,roughness:.55});
  // Give the existing practicals ownership of the wall light. The floor retains
  // a little more reflected light so darkness never disguises collision edges.
  for(const m of[concrete,lowerPaint,doorPaint,enamel,rust,dark])m.envMapIntensity=.24;
  floor.envMapIntensity=.32;steel.envMapIntensity=.30;
  for(const m of[concrete,lowerPaint,floor])applyDecayMaterial(m,{strength:1.1});
  for(const m of[steel,doorPaint,rust,enamel])applyDecayMaterial(m,{kind:'metal',strength:1.15});
  let active=false,time=0,flickerAt=-100,knockAt=-100,tryAt=-100,trackCCTV=false,blackoutIndex=-1,briefDarkUntil=-100;
  const darkBoundaries=[-2.8,-5.7,-8.2,-11.7];
  const darkness={edge:{value:3},level:{value:1}};
  // A shared light is physically moved/shortened as each rear bank loses power.
  // This world-space attenuation additionally suppresses the global environment
  // contribution in those unlit regions. It is a cheap local illumination
  // approximation, not a claim of real-time occlusion or GI.
  function applyDarkZones(material){
    if(material.userData.corridorDarkZones)return material;
    material.userData.corridorDarkZones=true;
    const previous=material.onBeforeCompile,previousKey=material.customProgramCacheKey.bind(material);
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);shader.uniforms.hfDarkEdge=darkness.edge;shader.uniforms.hfLightLevel=darkness.level;
      shader.vertexShader='varying vec3 hfWorldPosition;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nhfWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader='varying vec3 hfWorldPosition; uniform float hfDarkEdge; uniform float hfLightLevel;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`float rearDark = smoothstep(hfDarkEdge - 0.5, hfDarkEdge + 0.15, hfWorldPosition.z);
        float alcoveDark = smoothstep(1.02, 1.7, hfWorldPosition.x) * step(-10.8, hfWorldPosition.z) * step(hfWorldPosition.z, -9.2);
        float fixtureDistance = min(min(abs(hfWorldPosition.z + 1.8), abs(hfWorldPosition.z + 4.85)), min(abs(hfWorldPosition.z + 10.8), abs(hfWorldPosition.z + 13.7)));
        float practicalPool = 1.0 - smoothstep(0.45, 2.25, fixtureDistance);
        float passageReadability = mix(0.82, 0.52, smoothstep(0.2, 1.3, hfWorldPosition.y));
        float pools = mix(passageReadability, 1.0, practicalPool);
        outgoingLight *= pools * mix(1.0, 0.10, max(rearDark, alcoveDark)) * hfLightLevel;
        #include <opaque_fragment>`);
    };
    const priorKey=previousKey();material.customProgramCacheKey=()=> priorKey+'|v45-corridor-practical-pools-1';material.needsUpdate=true;return material;
  }
  const batches=new Map(), dynamicBatches=new Map(), cameraBatches=new Map(),handleBatches=new Map();
  let targetBatches=batches;
  const unit=new THREE.Matrix4();
  const transform=(position=[0,0,0],rotation=[0,0,0])=>new THREE.Matrix4().compose(new THREE.Vector3(...position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),new THREE.Vector3(1,1,1));
  function add(geometry,material,position=[0,0,0],rotation=[0,0,0],parent=unit) {
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(parent,transform(position,rotation)));
    const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
    const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2);
    for(let i=0;i<p.count;i++){
      const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
      uv[i*2]=nx>ny&&nx>nz?p.getZ(i):p.getX(i);uv[i*2+1]=ny>nx&&ny>nz?p.getZ(i):p.getY(i);
    }
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if(!targetBatches.has(material))targetBatches.set(material,[]);targetBatches.get(material).push(g);
  }
  const box=(size,position,material,rotation=[0,0,0],parent=unit)=>add(new THREE.BoxGeometry(...size),material,position,rotation,parent);
  function panel(width,height,depth,radius,material,position,rotation=[0,0,0],parent=unit) {
    const x=-width/2,y=-height/2,r=Math.min(radius,width/4,height/4),s=new THREE.Shape();
    s.moveTo(x+r,y);s.lineTo(x+width-r,y);s.quadraticCurveTo(x+width,y,x+width,y+r);
    s.lineTo(x+width,y+height-r);s.quadraticCurveTo(x+width,y+height,x+width-r,y+height);
    s.lineTo(x+r,y+height);s.quadraticCurveTo(x,y+height,x,y+height-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
    const g=new THREE.ExtrudeGeometry(s,{depth,steps:1,bevelEnabled:true,bevelSegments:1,bevelSize:Math.min(.003,depth/5),bevelThickness:Math.min(.003,depth/5),curveSegments:3});g.translate(0,0,-depth/2);add(g,material,position,rotation,parent);
  }
  function rod(a,b,r,material,parent=unit,segments=8) {
    const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),d=bv.clone().sub(av),g=new THREE.CylinderGeometry(r,r,d.length(),segments,1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));g.translate(...av.add(bv).multiplyScalar(.5).toArray());add(g,material,[0,0,0],[0,0,0],parent);
  }
  function obstacle(id,minX,maxX,minZ,maxZ,disabled=false){const b={id,minX,maxX,minZ,maxZ,disabled};colliders.push(b);return b;}
  function emitBatches(map,parent,prefix) {
    for(const [material,parts] of map){
      const count=parts.reduce((sum,g)=>sum+g.attributes.position.count,0),geometry=new THREE.BufferGeometry();
      for(const [name,stride] of [['position',3],['normal',3],['uv',2]]){const out=new Float32Array(count*stride);let offset=0;for(const part of parts){out.set(part.attributes[name].array,offset);offset+=part.attributes[name].array.length;}geometry.setAttribute(name,new THREE.BufferAttribute(out,stride));}
      geometry.computeBoundingBox();geometry.computeBoundingSphere();const mesh=new THREE.Mesh(geometry,material);mesh.name=prefix+'_'+material.name;mesh.castShadow=false;mesh.receiveShadow=false;mesh.updateMatrix();mesh.matrixAutoUpdate=false;parent.add(mesh);diagnostics.triangles+=count/3;diagnostics.staticDrawCalls++;parts.forEach(g=>g.dispose());
    }
  }

  // A low, continuous shell. Shadow joints and service panels establish a human
  // scale; the corridor remains only 2.2 m wide, not a large empty hall.
  box([2.2,.16,15.2],[0,-.21,-7.6],floor);
  box([2.44,.16,15.2],[0,2.63,-7.6],concrete);
  for(const side of [-1,1]){
    // 048 has a real through-wall observation slit, not a face drawn over a wall.
    const wallSpans=side<0?[[-15.2,-4.42],[-3.88,0]]:[[-15.2,-10.65],[-9.35,0]];
    for(const [from,to]of wallSpans){const depth=to-from,z=(from+to)/2;
      box([.14,2.84,depth],[side*1.17,1.2,z],concrete);
      box([.018,1.14,depth],[side*1.092,.44,z],lowerPaint);
      box([.032,.095,depth],[side*1.067,-.075,z],steel);
      box([.024,.045,depth],[side*1.075,1.015,z],dark);
    }
    if(side<0){
      box([.14,1.53,.54],[-1.17,.545,-4.15],concrete);
      box([.14,1.09,.54],[-1.17,2.075,-4.15],concrete);
      box([.018,1.14,.54],[-1.092,.44,-4.15],lowerPaint);
      box([.032,.095,.54],[-1.067,-.075,-4.15],steel);
      box([.024,.045,.54],[-1.075,1.015,-4.15],dark);
    }
    for(let z=-.7;z>-15;z-=1.15){
      if(side<0&&Math.abs(z+4.15)<.2)continue;
      if(side>0&&z>-10.65&&z<-9.35)continue;
      box([.007,2.5,.006],[side*1.087,1.19,z],dark);
      for(const y of [.18,.92,1.33,2.2])rod([side*1.083,y,z+.11],[side*1.078,y,z+.11],.006,steel,unit,6);
    }
    // The impact rail is split at doors so that no rail floats across a leaf.
    const doorCenters=side<0?[-4.15,-10.65]:[-7.55,-10,-12.85];
    let previous=-.15;for(const center of [...doorCenters,-15.7]){
      const finish=Math.max(-15.1,center+.64),length=previous-finish;
      if(length>.02){box([.04,.105,length],[side*1.042,.76,(previous+finish)/2],dark);panel(length,.046,.022,.006,steel,[side*1.018,.765,(previous+finish)/2],[0,side<0?Math.PI/2:-Math.PI/2,0]);}
      previous=center-.64;
    }
    // Two large pipes and fine conduits at head-adjacent height; diameter,
    // clamps and offset elbows remain real geometry at a low triangle cost.
    for(const [x,y,r] of [[.94,2.27,.047],[.77,2.38,.032],[.57,2.41,.016]]){
      rod([side*x,y,-.18],[side*x,y,-15.05],r,steel);
      for(let z=-.45;z>-15;z-=1.65){
        rod([side*x,y,z-.032],[side*x,y,z+.032],r*1.22,rust);
        box([.23,.017,.032],[side*.96,y-r-.028,z],dark);
        box([.018,.12,.032],[side*1.065,y-r+.02,z],steel);
      }
    }
    for(let z=-2.2;z>-15;z-=3.3){if(side>0&&z>-10.65&&z<-9.35)continue;panel(.18,.064,.015,.005,amber,[side*1.07,.16,z],[0,side<0?Math.PI/2:-Math.PI/2,0]);}
  }
  // A shallow real interior remains behind 048 after the person withdraws.
  box([.10,2.5,1.1],[-2.05,1.10,-4.15],dark);
  for(const z of[-4.70,-3.60])box([.86,2.5,.08],[-1.62,1.10,z],dark);
  box([.86,.08,1.1],[-1.62,-.17,-4.15],dark);
  box([.86,.08,1.1],[-1.62,2.35,-4.15],dark);
  obstacle('chapter02-left-wall',-1.24,-1.1,-15.29,-.12);obstacle('chapter02-right-wall-rear',1.1,1.24,-15.29,-10.65);obstacle('chapter02-right-wall-front',1.1,1.24,-9.35,-.12);
  // A real maintenance recess, with a solid return wall and enough depth for
  // the adult bird to walk out of sight. It is not a screen-space vanishing act.
  box([1.02,.16,1.3],[1.57,-.21,-10],floor);
  box([1.02,.15,1.44],[1.57,2.04,-10],concrete);
  box([.14,2.28,1.44],[2.12,.94,-10],concrete);
  for(const z of [-9.28,-10.72])box([1.02,2.28,.14],[1.57,.94,z],concrete);
  box([.14,.55,1.3],[1.17,2.28,-10],concrete);
  for(const z of [-9.34,-10.66])box([.055,2.18,.045],[1.07,.96,z],steel);
  box([.055,.045,1.36],[1.07,2.02,-10],steel);
  obstacle('service-alcove-back',2.05,2.19,-10.79,-9.21);
  obstacle('service-alcove-front-return',1.1,2.19,-9.35,-9.21);
  obstacle('service-alcove-rear-return',1.1,2.19,-10.79,-10.65);
  // A solid reveal behind the original apartment frame avoids seeing beyond
  // the front wall around the now narrower service corridor.
  box([.65,2.7,.14],[-1.425,1.2,-.18],concrete);box([.65,2.7,.14],[1.425,1.2,-.18],concrete);
  obstacle('chapter02-entry-left',-1.75,-1.1,-.25,-.11);obstacle('chapter02-entry-right',1.1,1.75,-.25,-.11);
  for(let z=-1;z>-15;z-=1.5)box([2.16,.001,.006],[0,-.129,z],dark);
  // Recessed cable crossovers, steel patch plates and drainage remove the
  // empty-tunnel appearance without adding movable clutter to the route.
  for(const z of [-2.1,-6.4,-11.6]){
    box([2.12,.008,.18],[0,-.131,z],steel);
    for(let x=-.96;x<1;x+=.08)box([.025,.002,.12],[x,-.125,z],dark);
  }
  for(const [z,index] of [[-1.8,0],[-4.85,1],[-7.8,2],[-10.8,0],[-13.7,1]]){
    box([.94,.068,.19],[0,2.47,z],dark);
    panel(.88,.155,.018,.008,enamel,[0,2.43,z],[-Math.PI/2,0,0]);
    for(const x of [-.29,.29]){
      rod([x-.18,2.408,z],[x+.18,2.408,z],.014,diffuserMats[index],unit,10);
      for(const end of [-1,1])rod([x+end*.17,2.408,z],[x+end*.19,2.408,z],.019,steel);
    }
  }
  // Service junction boxes, a fuse cabinet and real louver openings.
  for(const [side,z] of [[1,-2.2],[-1,-6.5],[1,-11.4]]){
    const f=transform([side*1.05,1.5,z],[0,side<0?Math.PI/2:-Math.PI/2,0]);
    panel(.34,.47,.058,.012,steel,[0,0,0],[0,0,0],f);panel(.30,.43,.009,.008,doorPaint,[0,0,.034],[0,0,0],f);
    for(const yy of [-.13,-.09,-.05,-.01])box([.18,.013,.01],[0,yy,.042],dark,[0,0,0],f);
    rod([-.12,.18,.041],[-.12,.18,.046],.006,steel,f,6);
    rod([0,.25,0],[0,.67,0],.014,steel,f);
  }

  // Numbered steel doors stay locked. 048 alone has a real narrow aperture
  // through the frame, leaf and wall, closed by an independent sliding shutter.
  const door048Group=new THREE.Group();door048Group.name='occupied_unit_048_leaf';group.add(door048Group);
  const handle048=new THREE.Group();handle048.name='locked_048_handle';door048Group.add(handle048);
  const door048Batches=new Map();
  const slitGlass=mat('048_worn_observation_glass',{color:'#808674',transparent:true,opacity:.13,depthWrite:false,roughness:.83,metalness:0,envMapIntensity:.05});
  const slit048=new THREE.Mesh(new THREE.BoxGeometry(.012,.224,.544),doorPaint);
  slit048.name='048_slit_physical_shutter';slit048.position.set(-.979,1.42,-4.15);slit048.castShadow=slit048.receiveShadow=false;door048Group.add(slit048);
  let subjectSlitTarget=0,subjectSlitAmount=0;
  function slottedPanel(width,height,depth,radius,material,position,parent){
    const gapWidth=.54,gapHeight=.22,center=.48;
    const bottom=-height/2,top=height/2,low=center-gapHeight/2,high=center+gapHeight/2;
    panel(width,low-bottom,depth,radius,material,[position[0],position[1]+(bottom+low)/2,position[2]],[0,0,0],parent);
    panel(width,top-high,depth,radius,material,[position[0],position[1]+(top+high)/2,position[2]],[0,0,0],parent);
    const sideWidth=(width-gapWidth)/2;
    for(const side of[-1,1])panel(sideWidth,gapHeight,depth,radius,material,[position[0]+side*(gapWidth+sideWidth)/2,position[1]+center,position[2]],[0,0,0],parent);
  }

  function sideDoor(side,z,label,occupied=false){
    const facing=side<0?Math.PI/2:-Math.PI/2,f=transform([side*1.055,.94,z],[0,facing,0]);
    if(occupied){slottedPanel(1.12,2.23,.048,.009,steel,[0,0,0],f);slottedPanel(1.01,2.12,.052,.008,dark,[0,0,.026],f);}
    else{panel(1.12,2.23,.048,.009,steel,[0,0,0],[0,0,0],f);panel(1.01,2.12,.052,.008,dark,[0,0,.026],[0,0,0],f);}
    const old=targetBatches;if(occupied)targetBatches=door048Batches;
    if(occupied){
      slottedPanel(.965,2.08,.046,.008,doorPaint,[0,0,.059],f);
      for(const yy of [.351,.609])box([.622,.038,.022],[0,yy,.092],steel,[0,0,0],f);
      for(const xx of [-.2905,.2905])box([.041,.22,.022],[xx,.48,.092],steel,[0,0,0],f);
      panel(.54,.22,.006,.002,slitGlass,[0,.48,.106],[0,0,0],f);
    }else{
      panel(.965,2.08,.046,.008,doorPaint,[0,0,.059],[0,0,0],f);
      panel(.40,.155,.022,.012,steel,[0,.48,.092],[0,0,0],f);
      panel(.353,.109,.012,.008,blackGlass,[0,.48,.106],[0,0,0],f);
    }
    // 048 uses thick observation glass; edge bars must not mask both pupils
    // from the ordinary diagonal corridor approach. Other slots retain bars.
    for(const xx of occupied?[]:[-.11,0,.11])box([.008,occupied?.22:.108,.012],[xx,.48,.118],steel,[0,0,0],f);
    panel(.075,.19,.013,.009,steel,[.34,-.06,.09],[0,0,0],f);
    if(occupied){
      handle048.position.copy(new THREE.Vector3(.34,-.07,.105).applyMatrix4(f));handle048.rotation.y=facing;
      targetBatches=handleBatches;rod([0,0,0],[0,0,.04],.011,steel);rod([0,0,.04],[-.12,0,.04],.012,steel);targetBatches=door048Batches;
    }else{rod([.34,-.07,.105],[.34,-.07,.145],.011,steel,f);rod([.34,-.07,.145],[.22,-.07,.145],.012,steel,f);}
    for(const yy of [-.76,.72])rod([-.46,yy-.04,.091],[-.46,yy+.04,.091],.013,steel,f);
    box([.72,.05,.016],[0,-.91,.09],steel,[0,0,0],f);
    targetBatches=old;
    obstacle('closed-unit-'+label,side<0?-1.12:.93,side<0?-.93:1.12,z-.56,z+.56);
    sign(label,'OBSERVATION UNIT',[side*1.021,2.19,z],[0,facing,0],.46);
  }

  // One shared 1K atlas carries all diegetic lettering; signs stay crisp but
  // add one draw call, not one separate texture/material for every room number.
  const signParts=[],labels=['049','048','047','046','045','CONTROL','관제실','STAFF ONLY'];
  let signMaterial=null;
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=1024;c.height=1024;const ctx=c.getContext('2d');
    ctx.fillStyle='#172522';ctx.fillRect(0,0,1024,1024);
    labels.forEach((label,i)=>drawFacilityTile(ctx,(i%2)*512,Math.floor(i/2)*256,512,256,{symbol:i<5?'human':i===5?'eye':'stop',id:i<5?label:''}));
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
    signMaterial=mat('numbered_room_signs',{map:texture,roughness:.82,metalness:.12});
  }
  function sign(label,subline,position,rotation,width=.6){
    if(!signMaterial)return;const i=Math.max(0,labels.indexOf(label)),g=new THREE.PlaneGeometry(width,width/2),uv=g.attributes.uv;
    for(let v=0;v<uv.count;v++)uv.setXY(v,(i%2)*.5+uv.getX(v)*.5,1-Math.floor(i/2)*.25-.25+uv.getY(v)*.25);
    g.applyMatrix4(transform(position,rotation));signParts.push(g);
  }
  sideDoor(-1,-4.15,'048',true);sideDoor(1,-7.55,'047');sideDoor(-1,-10.65,'046');sideDoor(1,-12.85,'045');
  sign('049','OBSERVATION UNIT',[.75,1.63,-.13],[0,Math.PI,0],.42);
  sign('CONTROL','RESTRICTED ACCESS',[0,2.32,-15.09],[0,0,0],.92);

  // Control-room wall has a genuine opening. It expands only at the end of
  // the narrow corridor; the complete room is bounded and collidable.
  box([.55,2.84,.16],[-.895,1.2,-15.2],concrete);box([.55,2.84,.16],[.895,1.2,-15.2],concrete);
  box([1.24,.36,.16],[0,2.38,-15.2],concrete);
  obstacle('control-front-left',-2.44,-.62,-15.28,-15.12);obstacle('control-front-right',.62,2.44,-15.28,-15.12);
  if(ownControlRoom){
  box([4.6,.16,5],[0,-.21,-17.7],floor);box([4.88,.16,5.16],[0,2.63,-17.7],concrete);
  for(const x of [-2.37,2.37])box([.14,2.84,5.16],[x,1.2,-17.7],concrete);
  box([4.88,2.84,.14],[0,1.2,-20.27],concrete);
  box([1.2,2.84,.14],[-1.7,1.2,-15.2],concrete);box([1.2,2.84,.14],[1.7,1.2,-15.2],concrete);
  obstacle('control-left',-2.44,-2.3,-20.34,-15.12);obstacle('control-right',2.3,2.44,-20.34,-15.12);obstacle('control-back',-2.44,2.44,-20.34,-20.2);
  for(const x of [-2.28,2.28]){box([.025,.09,4.98],[x,-.07,-17.7],steel);rod([x,2.36,-15.3],[x,2.36,-20.1],.034,steel);}
  box([4.55,.09,.026],[0,-.07,-20.18],steel);
  // Wall observation glass and a roll-down inner shutter: no flat painted
  // backdrop masquerades as another explorable room.
  panel(1.35,.82,.04,.018,steel,[-2.265,1.37,-17.55],[0,Math.PI/2,0]);
  panel(1.26,.73,.012,.012,blackGlass,[-2.236,1.37,-17.55],[0,Math.PI/2,0]);
  for(let y=1.08;y<1.72;y+=.075)box([.017,.018,1.24],[-2.221,y,-17.55],dark);
  panel(.74,.62,.11,.015,doorPaint,[2.21,1.3,-17.5],[0,-Math.PI/2,0]);
  for(let y=1.1;y<1.47;y+=.055)box([.02,.018,.50],[2.14,y,-17.5],dark);
  box([1.18,.065,.22],[0,2.47,-17.7],steel);panel(1.08,.15,.018,.007,diffuserMats[2],[0,2.43,-17.7],[-Math.PI/2,0,0]);
  }

  const controlPivot=new THREE.Group();controlPivot.name='control_room_door_hinge';controlPivot.position.set(-.605,0,-15.2);group.add(controlPivot);
  const f=transform([.605,.96,0]);targetBatches=dynamicBatches;
  panel(1.18,2.16,.066,.01,doorPaint,[0,0,0],[0,0,0],f);
  panel(.38,.20,.019,.015,steel,[0,.46,.045],[0,0,0],f);panel(.33,.15,.012,.009,blackGlass,[0,.46,.059],[0,0,0],f);
  for(const z of [-.053,.053]){panel(.08,.2,.012,.007,steel,[.43,-.02,z],[0,0,0],f);rod([.43,-.05,z],[.43,-.05,z+Math.sign(z)*.045],.013,steel,f);rod([.43,-.05,z+Math.sign(z)*.045],[.30,-.05,z+Math.sign(z)*.045],.012,steel,f);}
  targetBatches=batches;
  for(const x of [-.64,.64])panel(.05,2.27,.14,.005,steel,[x,.97,-15.2]);panel(1.33,.055,.14,.005,steel,[0,2.08,-15.2]);
  const controlBlocker=obstacle('control-door',-.62,.62,-15.28,-15.12),leafBlocker=obstacle('control-door-leaf',-.65,-.53,-16.45,-15.16,true);
  let doorAmount=0,doorTarget=0;const doorBox=new THREE.Box3();
  function placeDoor(){controlPivot.rotation.y=doorAmount*Math.PI*.535;controlPivot.updateMatrix();controlPivot.updateMatrixWorld(true);controlBlocker.disabled=doorAmount>.82;leafBlocker.disabled=!controlBlocker.disabled;if(!leafBlocker.disabled){doorBox.setFromObject(controlPivot);Object.assign(leafBlocker,{minX:doorBox.min.x,maxX:doorBox.max.x,minZ:doorBox.min.z,maxZ:doorBox.max.z});}}
  const controlDoor={group:controlPivot,blocker:controlBlocker,leafBlocker,get open(){return doorTarget===1;},get amount(){return doorAmount;},get moving(){return doorAmount!==doorTarget;},setOpen(v){doorTarget=v?1:0;},update(dt){if(doorAmount===doorTarget)return false;doorAmount=THREE.MathUtils.damp(doorAmount,doorTarget,1.7,Math.max(0,Math.min(dt,.1)));if(Math.abs(doorAmount-doorTarget)<.0005)doorAmount=doorTarget;placeDoor();return true;},reset(){doorAmount=doorTarget=0;placeDoor();}};

  // A small, articulated industrial camera with physical lens, hood, bracket,
  // screws and looped cable. Only this complete head moves, not its wall mount.
  const cameraRig=new THREE.Group();cameraRig.name='tracking_cctv_head';cameraRig.position.copy(anchors.cctv);group.add(cameraRig);
  box([.12,.16,.035],[-1.064,2.30,-9.15],steel);rod([-1.05,2.30,-9.15],[-.86,2.30,-9.15],.026,steel);
  rod([-.86,2.30,-9.15],[-.86,2.24,-9.15],.021,dark);
  targetBatches=cameraBatches;
  panel(.155,.093,.24,.018,enamel,[0,0,0]);panel(.174,.027,.28,.014,steel,[0,.059,.02]);
  rod([0,0,.11],[0,0,.157],.036,dark,unit,16);rod([0,0,.157],[0,0,.167],.029,steel,unit,16);rod([0,0,.168],[0,0,.17],.023,blueScreen,unit,16);
  for(const [x,y] of [[-.06,-.025],[.06,-.025],[-.06,.026],[.06,.026]])rod([x,y,.118],[x,y,.123],.004,dark,unit,6);
  rod([.052,.023,.123],[.052,.023,.126],.0035,led,unit,8);
  targetBatches=batches;
  add(new THREE.TorusGeometry(.065,.005,5,12,Math.PI*1.5),dark,[-.93,2.18,-9.20],[Math.PI/2,0,0]);

  for(const map of [batches,dynamicBatches,cameraBatches,door048Batches,handleBatches])for(const material of map.keys())applyDarkZones(material);
  if(signMaterial)applyDarkZones(signMaterial);
  emitBatches(batches,structure,'chapter02_static');emitBatches(dynamicBatches,controlPivot,'control_door');emitBatches(cameraBatches,cameraRig,'cctv');emitBatches(door048Batches,door048Group,'unit048_door');emitBatches(handleBatches,handle048,'unit048_handle');
  if(signParts.length){const positions=[],normals=[],uvs=[];for(const p of signParts){const g=p.toNonIndexed();positions.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);uvs.push(...g.attributes.uv.array);g.dispose();p.dispose();}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.computeBoundingSphere();const mesh=new THREE.Mesh(geometry,signMaterial);mesh.name='chapter02_all_signs';structure.add(mesh);diagnostics.staticDrawCalls++;}
  function cloneAsset(id,name,position,rotation=0){
    const source=models.get(id)?.group;if(!source)return null;const clone=source.clone(true);clone.name=name;clone.position.fromArray(position);clone.rotation.set(0,rotation,0);clone.traverse(o=>{if(o.isLight)o.intensity=0;if(o.isMesh){o.castShadow=false;o.receiveShadow=false;if(o.material?.name==='Screen1'){o.material=o.material.clone();o.material.color.set('#081412');o.material.emissive.set('#48695b');o.material.emissiveIntensity=.16;}}});controlRoom.add(clone);clone.updateMatrix();clone.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(clone);obstacle(name,b.min.x,b.max.x,b.min.z,b.max.z);diagnostics.actualFurniture.push(id);return clone;
  }
  if(ownControlRoom){
  cloneAsset('desk','control-console-left',[-.94,-.13,-19.3]);cloneAsset('desk','control-console-right',[.94,-.13,-19.3]);
  cloneAsset('chair','control-chair',[-.94,-.13,-18.12],Math.PI);
  // These original small assets sit on the desk and do not create navigation blockers.
  for(const [id,position,rotation]of [['notebook',[.74,.622,-18.98],.1],['mug',[1.33,.622,-19.19],0]]){const source=models.get(id)?.group;if(source){const c=source.clone(true);c.position.fromArray(position);c.rotation.set(0,rotation,0);c.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});controlRoom.add(c);diagnostics.actualFurniture.push(id);}}
  }

  const pigeonActor=createPigeonActor?.({name:'corridor_adult_observer',position:anchors.pigeonFloor.toArray(),yaw:0,height:.31,environmentIntensity:.18})||null;
  const pigeonBlocker=obstacle('corridor-adult-pigeon',-.15,.15,-8.95,-8.65,true);
  const retreatPath=[new THREE.Vector3(.5,-.13,-9.65),anchors.pigeonRetreat.clone()];
  let birdStage='hidden',retreatLeg=0;
  if(pigeonActor){
    group.add(pigeonActor.group);pigeonActor.group.visible=false;
    const materialCopies=new Map();pigeonActor.group.traverse(o=>{if(!o.isMesh)return;
      const cloneMaterial=m=>{if(!materialCopies.has(m)){const copy=m.clone();copy.onBeforeCompile=m.onBeforeCompile;copy.customProgramCacheKey=m.customProgramCacheKey;applyDarkZones(copy);materialCopies.set(m,copy);}return materialCopies.get(m);};
      o.material=Array.isArray(o.material)?o.material.map(cloneMaterial):cloneMaterial(o.material);
    });
  }
  const bird={
    actor:pigeonActor,get available(){return!!pigeonActor;},get stage(){return birdStage;},get arrived(){return birdStage==='retreated';},
    setStage(stage){
      if(!pigeonActor)return false;
      if(stage==='hidden'){birdStage='hidden';pigeonActor.stop();pigeonActor.group.visible=false;pigeonBlocker.disabled=true;return true;}
      if(stage==='appear'||stage==='visible')stage='observe';
      if(stage==='observe'||stage==='stare'){if(birdStage==='hidden'||birdStage==='retreated')pigeonActor.reset();birdStage=stage;pigeonActor.stop();pigeonActor.group.visible=true;pigeonBlocker.disabled=false;return true;}
      if(stage==='retreat'&&birdStage!=='retreat'&&birdStage!=='retreated'){birdStage='retreat';retreatLeg=0;pigeonActor.group.visible=true;pigeonActor.walkTo(retreatPath[0].toArray(),{speed:.27});return true;}
      return false;
    },
  };
  function updateBird(dt,camera){
    if(!pigeonActor||birdStage==='hidden'||birdStage==='retreated')return;
    pigeonActor.update(dt,camera);
    const position=pigeonActor.group.position,r=.15;Object.assign(pigeonBlocker,{minX:position.x-r,maxX:position.x+r,minZ:position.z-r,maxZ:position.z+r,disabled:false});
    const reachedWaypoint=retreatLeg===0?position.distanceTo(retreatPath[0])<.045:pigeonActor.arrived===true||pigeonActor.moving===false&&position.distanceTo(retreatPath[retreatLeg])<.01;
    if(birdStage==='retreat'&&reachedWaypoint){
      if(++retreatLeg<retreatPath.length)pigeonActor.walkTo(retreatPath[retreatLeg].toArray(),{speed:.27});
      else{birdStage='retreated';pigeonActor.stop();pigeonBlocker.disabled=true;}
    }
  }
  diagnostics.pigeonAsset=pigeonActor?'Actual source rig via facility.createActor; no proxy':'Actor factory not supplied; no substitute';
  diagnostics.externalControlRoom=!ownControlRoom;
  diagnostics.subject048Aperture={width:.54,height:.22,center:[-1.055,1.42,-4.15],physicalShutter:true,lockedDoor:true};

  // One low-energy analytic source approximates the bank of practical strips.
  // Individual fixtures are emissive geometry, avoiding per-fragment light
  // loops for every lamp. It is an approximation, not baked or real-time GI.
  const corridorLight=sharedLight||new THREE.RectAreaLight('#c0d0c5',0,1,17.5);
  corridorLight.width=1;corridorLight.height=17.5;corridorLight.position.set(0,2.40,-10);corridorLight.rotation.set(-Math.PI/2,0,0);corridorLight.castShadow=false;corridorLight.name='chapter02_shared_practical_approximation';corridorLight.userData.baseLevel=1.8;
  if(!sharedLight)lightRoot.add(corridorLight);
  const lights=[corridorLight];
  diagnostics.lighting='One unshadowed elongated area approximation plus emissive fixture geometry; no per-fixture lights';
  function positionLight(){const front=blackoutIndex<0?-1.25:darkBoundaries[blackoutIndex]-.4,back=ownControlRoom?-18.75:-15.3;corridorLight.width=1;corridorLight.height=Math.max(.8,front-back);corridorLight.position.set(0,2.40,(front+back)/2);corridorLight.rotation.set(-Math.PI/2,0,0);corridorLight.color.set('#c0d0c5');corridorLight.updateMatrix();}
  function lighting(multiplier=1){const level=time<briefDarkUntil?.012:1;darkness.level.value=level;corridorLight.intensity=active?1.8*(.82+.18*multiplier)*level:0;diffuserMats[0].emissiveIntensity=active?2.2*level:0;diffuserMats[1].emissiveIntensity=active?1.4*multiplier*level:0;diffuserMats[2].emissiveIntensity=active?.4*level:0;}
  function blackout(index=blackoutIndex+1){blackoutIndex=Math.max(blackoutIndex,THREE.MathUtils.clamp(Math.floor(index),0,darkBoundaries.length-1));darkness.edge.value=darkBoundaries[blackoutIndex];diagnostics.darkZones=blackoutIndex+1;diagnostics.darkBoundaryZ=darkness.edge.value;if(active)positionLight();flickerAt=time;return blackoutIndex;}
  function setActive(value){active=typeof value==='number'?value>.01:!!value;group.visible=active;if(active)positionLight();lighting();}
  function reset(){subjectSlitTarget=subjectSlitAmount=0;slit048.position.y=1.42;time=0;flickerAt=knockAt=tryAt=briefDarkUntil=-100;blackoutIndex=-1;darkness.edge.value=3;darkness.level.value=1;diagnostics.darkZones=0;trackCCTV=false;controlDoor.reset();controlRoom.visible=false;cameraRig.rotation.set(.23,0,0);door048Group.position.set(0,0,0);handle048.rotation.z=0;birdStage='hidden';retreatLeg=0;if(pigeonActor){pigeonActor.reset();pigeonActor.group.visible=false;}pigeonBlocker.disabled=true;setActive(false);}
  function update(dt,camera){
    if(!active)return false;const step=Math.max(0,Math.min(dt,.1));time+=step;const moving=controlDoor.update(step);controlRoom.visible=controlDoor.amount>.04||camera?.position.z<-15.2;
    subjectSlitAmount=THREE.MathUtils.damp(subjectSlitAmount,subjectSlitTarget,9,step);slit048.position.y=1.42+.28*subjectSlitAmount;
    const flicker=time-flickerAt;let pulse=1;if(flicker>=0&&flicker<1.3){pulse=((flicker>.03&&flicker<.10)||(flicker>.24&&flicker<.29)||(flicker>.43&&flicker<.62)||(flicker>.91&&flicker<1.02))?.025:1;}
    lighting(pulse);
    const knock=time-knockAt;if(knock>=0&&knock<1.4){const thump=Math.exp(-knock*5)*Math.sin(knock*62)+.55*Math.exp(-Math.max(0,knock-.52)*8)*Math.sin(Math.max(0,knock-.52)*65);door048Group.position.x=.003*thump;}else door048Group.position.x=0;
    const attempt=time-tryAt;handle048.rotation.z=attempt>=0&&attempt<1.15?-.52*Math.sin(Math.min(1,attempt/.7)*Math.PI)*Math.exp(-Math.max(0,attempt-.5)*3):0;
    if(attempt>=0&&attempt<1.15)door048Group.position.x+=.006*Math.exp(-attempt*4)*Math.sin(attempt*45);
    updateBird(step,camera);
    if(trackCCTV&&camera){const d=camera.position.clone().sub(cameraRig.position);const targetYaw=THREE.MathUtils.clamp(Math.atan2(d.x,d.z),-2.55,2.55),targetPitch=THREE.MathUtils.clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z)),.05,.7);cameraRig.rotation.y=THREE.MathUtils.damp(cameraRig.rotation.y,targetYaw,.95,step);cameraRig.rotation.x=THREE.MathUtils.damp(cameraRig.rotation.x,targetPitch,.9,step);}
    return Math.abs(subjectSlitAmount-subjectSlitTarget)>.002||moving||trackCCTV||(flicker<1.3)||(knock<1.4)||(attempt<1.15)||birdStage==='retreat'||birdStage==='observe'||birdStage==='stare';
  }
  group.updateMatrixWorld(true);structure.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});controlRoom.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});reset();
  return {group,structure,controlRoom,lightRoot,lights,colliders,floorZones,anchors,controlDoor,cameraRig,cameraRigs:[cameraRig],diagnostics,bird,handle048,slit048,
    setActive,reset,update,blackout,setSubjectSlit(value){subjectSlitTarget=value?1:0;},get subjectLightsOut(){return active&&darkness.level.value<.1;},setNarrativeBeat(name){if(name==='presence-behind'||name==='facility-noticed'||name==='intrusion')flickerAt=time;},try048(){tryAt=time;return true;},briefBlackout(seconds=.28){briefDarkUntil=time+THREE.MathUtils.clamp(seconds,.05,1.2);},setCCTVTracking(value){trackCCTV=!!value;},triggerFlicker(){flickerAt=time;},triggerDoorKnock(){knockAt=time;},
    floorHeightAt(){return-.13;},get active(){return active;},
  };
}
