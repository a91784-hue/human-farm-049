import * as THREE from 'room-module-2';

// A meter-scale, occupied control booth. The desk, display casing, keyboard,
// chair and paper binder retain the licensed studio asset geometry/materials.
// Architectural/electrical assemblies are bevelled, UV mapped and batched.
export function createChapter03(scene, {materials = {}, models = new Map(), sharedLight = null} = {}) {
  const group = new THREE.Group(); group.name = 'chapter03_observation_records'; scene.add(group);
  const structure = new THREE.Group(); structure.name = 'control_room_static'; group.add(structure);
  const furnishings = new THREE.Group(); furnishings.name = 'licensed_control_room_furniture'; group.add(furnishings);
  const passage = new THREE.Group(); passage.name = 'next_sector_approach'; group.add(passage);
  const screens = [], colliders = [], ownGeometries = new Set(), ownMaterials = new Set();
  const floorZones = [
    {id:'chapter03-control',minX:-2.3,maxX:2.3,minZ:-20.2,maxZ:-15.2,y:-.13},
    {id:'chapter03-passage',minX:-.72,maxX:.72,minZ:-25.6,maxZ:-20.14,y:-.13},
  ];
  const anchors = {
    entry:new THREE.Vector3(0,1.47,-15.85),
    monitor:new THREE.Vector3(-1.42,1.12,-18.94),
    archive:new THREE.Vector3(1.35,.84,-18.88),
    unlock:new THREE.Vector3(.83,1.13,-20.09),
    exit:new THREE.Vector3(0,1.15,-20.2),
    end:new THREE.Vector3(0,1.47,-25.1),
  };
  const diagnostics = {dimensionsMeters:{control:[4.6,2.55,5],passage:[1.44,2.3,5.4]},
    staticDrawCalls:0,triangles:0,furnitureDrawCalls:0,furnitureTriangles:0,actualFurniture:[],sharedLights:sharedLight?1:0,newLights:0,
    liveRenderTargets:1,screenCount:0,graphicalApproval:false,
    materialSources:'Existing scanned wall PBR maps; licensed office desk/keyboard/display, chair, notebook and mug GLBs'};
  const mat=(name,options)=>{const m=new THREE.MeshStandardMaterial({name,...options});ownMaterials.add(m);return m;};
  const cloneMat=(source,name,options)=>{
    const m=source?.clone() || new THREE.MeshStandardMaterial(); m.name=name;
    for(const [key,value] of Object.entries(options)) m[key]?.isColor?m[key].set(value):m[key]=value;
    ownMaterials.add(m); return m;
  };
  const concrete=cloneMat(materials.wallMaterial,'control_scanned_concrete',{color:'#747e76',roughness:.93});
  const floor=cloneMat(concrete,'control_worn_epoxy',{color:'#48504a',roughness:.78}); floor.normalScale?.set(.07,.07);
  const lower=cloneMat(concrete,'control_aged_wall_paint',{color:'#3b4b47',roughness:.88});
  const steel=cloneMat(materials.metalMaterial,'control_brushed_steel',{color:'#67716c',metalness:.68,roughness:.56});
  const paint=mat('old_equipment_powder_coat',{color:'#626e62',metalness:.25,roughness:.69,normalMap:concrete.normalMap,normalScale:new THREE.Vector2(.04,.04),roughnessMap:concrete.roughnessMap});
  const dark=mat('equipment_recess_and_cable',{color:'#111a17',roughness:.82});
  const cream=mat('aged_ivory_keys',{color:'#b4b8a2',roughness:.74,metalness:.05});
  const oxidized=mat('pipe_joint_oxidation',{color:'#4f493d',roughness:.91,metalness:.15});
  const glass=mat('blank_monitor_glass',{color:'#07130f',roughness:.19,metalness:.14});
  const lamp=mat('control_diffuser',{color:'#89998b',emissive:'#a3b8a1',emissiveIntensity:.28,roughness:.6});
  const red=mat('recording_leds',{color:'#71342e',emissive:'#b62a18',emissiveIntensity:.7,roughness:.6});
  const accessLamp=mat('access_status_led',{color:'#7a4b2b',emissive:'#bc7133',emissiveIntensity:.5,roughness:.55});
  const batches=new Map(), passageBatches=new Map(), doorBatches=new Map(); let target=batches;
  const identity=new THREE.Matrix4();
  const transform=(position=[0,0,0],rotation=[0,0,0])=>new THREE.Matrix4().compose(new THREE.Vector3(...position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),new THREE.Vector3(1,1,1));
  function add(geometry,material,position=[0,0,0],rotation=[0,0,0],parent=identity,preserveUV=false) {
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(parent,transform(position,rotation)));
    const g=geometry.index?geometry.toNonIndexed():geometry; if(g!==geometry)geometry.dispose();
    if(!preserveUV){
      const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2);
      for(let i=0;i<p.count;i++){
        const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
        uv[i*2]=nx>ny&&nx>nz?p.getZ(i):p.getX(i);uv[i*2+1]=ny>nx&&ny>nz?p.getZ(i):p.getY(i);
      }
      g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    }
    if(!target.has(material))target.set(material,[]);target.get(material).push(g);
  }
  const box=(size,position,material,rotation=[0,0,0],parent=identity)=>add(new THREE.BoxGeometry(...size),material,position,rotation,parent);
  function panel(w,h,d,r,material,position,rotation=[0,0,0],parent=identity) {
    const x=-w/2,y=-h/2,s=new THREE.Shape(); r=Math.min(r,w/4,h/4);
    s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);
    s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
    s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
    const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.003,bevelThickness:.003,curveSegments:3});
    g.translate(0,0,-d/2);add(g,material,position,rotation,parent);
  }
  const cylinder=(radius,length,position,material,rotation=[0,0,0],parent=identity,sides=10)=>add(new THREE.CylinderGeometry(radius,radius,length,sides,1),material,position,rotation,parent);
  const bolt=(x,y,z,parent=identity)=>cylinder(.006,.006,[x,y,z],steel,[Math.PI/2,0,0],parent,6);
  function wire(points,radius=.006,material=dark){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(curve,Math.max(6,points.length*4),radius,5,false),material);
  }
  const solid=(id,minX,maxX,minZ,maxZ)=>{const collider={id,minX,maxX,minZ,maxZ};colliders.push(collider);return collider;};
  function flush(map,parent){
    for(const [material,parts] of map){
      const counts=parts.map(g=>g.attributes.position.count),total=counts.reduce((a,b)=>a+b,0),geometry=new THREE.BufferGeometry();
      for(const [name,itemSize] of [['position',3],['normal',3],['uv',2]]){
        const data=new Float32Array(total*itemSize);let cursor=0;
        for(const part of parts){data.set(part.attributes[name].array,cursor);cursor+=part.attributes[name].array.length;}
        geometry.setAttribute(name,new THREE.BufferAttribute(data,itemSize));
      }
      geometry.computeBoundingSphere();geometry.computeBoundingBox();parts.forEach(g=>g.dispose());ownGeometries.add(geometry);
      const mesh=new THREE.Mesh(geometry,material);mesh.name=material.name+'_batch';mesh.castShadow=false;mesh.receiveShadow=false;
      mesh.updateMatrix();mesh.matrixAutoUpdate=false;parent.add(mesh);diagnostics.staticDrawCalls++;diagnostics.triangles+=total/3;
    }
  }

  // Split rear/front walls retain real walk-through openings.
  box([4.78,.16,5.18],[0,-.21,-17.7],floor);
  box([4.78,.16,5.18],[0,2.5,-17.7],concrete);
  for(const side of [-1,1]){
    box([.18,2.72,5.18],[side*2.39,1.14,-17.7],concrete);
    box([.018,1.12,5],[side*2.292,.43,-17.7],lower);
    box([.045,.08,5],[side*2.27,-.05,-17.7],dark);
    box([1.16,2.72,.16],[side*1.72,1.14,-15.2],concrete);
    box([1.68,2.72,.16],[side*1.48,1.14,-20.2],concrete);
    solid('control-side-'+side,side<0?-2.5:2.3,side<0?-2.3:2.5,-20.3,-15.2);
    solid('control-front-'+side,side<0?-2.4:1.1,side<0?-1.1:2.4,-15.28,-15.12);
    solid('control-rear-'+side,side<0?-2.4:.64,side<0?-.64:2.4,-20.29,-20.11);
  }
  box([1.28,.46,.16],[0,2.27,-20.2],concrete);
  // The corridor is culled after this door closes. Keep its room-facing jambs
  // here so hiding the corridor cannot reveal a 2.2 m hole behind the player.
  // Their face is offset 7 cm into this room to avoid coplanar duplicates.
  for(const side of [-1,1]){
    box([.48,2.72,.07],[side*.86,1.14,-15.315],concrete);
    box([.46,1.1,.012],[side*.86,.42,-15.356],lower);
    box([.055,2.2,.07],[side*.636,.98,-15.37],steel);
  }
  box([1.24,.36,.07],[0,2.38,-15.315],concrete);
  box([1.33,.065,.07],[0,2.11,-15.37],steel);
  for(const x of [-.66,.66])box([.07,2.2,.15],[x,.96,-20.12],steel);
  box([1.39,.07,.15],[0,2.08,-20.12],steel);
  box([1.4,.035,.22],[0,-.113,-20.18],steel);
  // Cable ladder, threaded conduits and fixtures occupy the low ceiling.
  for(const x of [-1.85,-1.45])box([.035,.06,4.64],[x,2.25,-17.65],steel);
  for(let z=-15.55;z>-20;z-=.32)box([.42,.022,.025],[-1.65,2.23,z],steel);
  for(let i=0;i<6;i++)cylinder(.008,4.55,[-1.82+i*.065,2.29,-17.65],i%2?dark:oxidized,[Math.PI/2,0,0],identity,6);
  for(const x of [.55,1.2]){
    cylinder(.042,4.78,[x,2.3,-17.7],steel,[Math.PI/2,0,0]);
    for(const z of [-15.6,-17.3,-19.1]){cylinder(.054,.055,[x,2.3,z],oxidized,[Math.PI/2,0,0]);box([.12,.17,.025],[x,2.38,z],steel);}
  }
  for(const z of [-16.35,-18.1]){
    panel(.24,1.0,.075,.025,paint,[.25,2.37,z],[Math.PI/2,0,0]);
    box([.14,.015,.82],[.25,2.321,z],lamp);
    for(const dz of [-.43,.43])box([.25,.03,.035],[.25,2.3,z+dz],steel);
  }
  // Wall recorder: rails, rack ears, inset cartridges, ventilation, switches.
  const rack=transform([1.98,.78,-16.95],[0,-Math.PI/2,0]);
  panel(.72,1.55,.34,.035,dark,[0,0,0],[0,0,0],rack);
  for(const x of [-.335,.335])box([.028,1.48,.025],[x,0,.19],steel,[0,0,0],rack);
  for(let row=0;row<5;row++){
    const y=.57-row*.285;panel(.61,.24,.05,.012,paint,[0,y,.19],[0,0,0],rack);
    panel(.29,.08,.006,.006,dark,[-.09,y+.025,.22],[0,0,0],rack);
    for(let i=0;i<7;i++)box([.018,.055,.006],[-.205+i*.031,y-.058,.223],dark,[0,0,0],rack);
    for(const x of [-.28,.28]){bolt(x,y-.08,.222,rack);bolt(x,y+.08,.222,rack);}
    cylinder(.023,.025,[.23,y,.235],steel,[Math.PI/2,0,0],rack,12);
    box([.018,.018,.009],[.145,y,.225],row===1?red:accessLamp,[0,0,0],rack);
  }
  solid('recorder-rack',1.75,2.28,-17.34,-16.56);
  // Cable loops leave devices, fall behind desks, then rise into the tray.
  wire([[-1.55,.65,-19.16],[-1.8,.2,-19.24],[-2.18,.15,-19.18],[-2.23,1.3,-19.1],[-2.1,2.18,-19.1],[-1.64,2.26,-19.1]],.007);
  wire([[1.4,.64,-19.17],[1.9,.22,-19.17],[2.24,.18,-18.7],[2.24,1.7,-17.3],[2.15,2.2,-16.9]],.009);
  wire([[2.24,.35,-17.1],[2.1,.12,-17.35],[1.78,.02,-17.45],[1.85,.02,-17.82],[2.2,.1,-17.9]],.008);
  for(const z of [-16.4,-18.5,-19.8]){panel(.14,.19,.045,.008,cream,[-2.25,.38,z],[0,Math.PI/2,0]);cylinder(.018,.008,[-2.221,.38,z],dark,[0,0,Math.PI/2]);}

  function cloneAsset(id,position,rotation=[0,0,0]) {
    const source=models.get(id)?.group || models.get(id);if(!source?.isObject3D)return null;
    const object=source.clone(true);object.name='control_real_'+id;object.position.set(...position);object.rotation.set(...rotation);object.visible=true;
    object.traverse(child=>{child.castShadow=false;child.receiveShadow=false;if(child.isMesh&&child.material){
      const original=Array.isArray(child.material)?child.material:[child.material];
      const copied=original.map(m=>{const n=m.clone();n.name=m.name;ownMaterials.add(n);return n;});
      child.material=Array.isArray(child.material)?copied:copied[0];
      // Source screen is replaced by actual CCTV texture on a separate surface.
      if(original.every(m=>m.name==='Screen1'))child.visible=false;
      if(child.visible){diagnostics.furnitureDrawCalls+=Array.isArray(child.material)?child.geometry.groups.length||child.material.length:1;
        diagnostics.furnitureTriangles+=(child.geometry.index?.count||child.geometry.attributes.position.count)/3;}
    }child.updateMatrix();child.matrixAutoUpdate=false;});
    object.updateMatrix();object.updateMatrixWorld(true);furnishings.add(object);diagnostics.actualFurniture.push(id);return object;
  }
  cloneAsset('desk',[-1.42,-.13,-18.93]);cloneAsset('desk',[1.42,-.13,-18.93]);
  cloneAsset('chair',[-1.5,-.13,-17.83],[0,Math.PI+.14,0]);
  cloneAsset('chair',[1.76,-.13,-18.0],[0,Math.PI-.4,0]);
  cloneAsset('notebook',[1.12,.623,-18.61],[0,.18,0]);
  cloneAsset('notebook',[1.15,.65,-18.62],[0,-.09,0]);
  cloneAsset('mug',[-1.93,.622,-18.69],[0,.7,0]);
  for(const side of [-1,1])solid('control-desk-'+side,side<0?-2.15:.69,side<0?-.69:2.15,-19.35,-18.5);
  solid('control-chair-left',-1.85,-1.16,-18.18,-17.48);
  solid('control-chair-right',1.38,2.13,-18.36,-17.6);

  const labelAtlas=createControlAtlas();ownMaterials.add(labelAtlas.material);
  function label(tile,width,height,position,rotation=[0,0,0]){
    const geometry=new THREE.PlaneGeometry(width,height),uv=geometry.attributes.uv;
    const col=tile%4,row=Math.floor(tile/4),pad=2/1024;
    for(let i=0;i<uv.count;i++)uv.setXY(i,col/4+pad+uv.getX(i)*(.25-2*pad),1-(row+1)/4+pad+uv.getY(i)*(.25-2*pad));
    add(geometry,labelAtlas.material,position,rotation,identity,true);
  }
  // Adhesive equipment IDs sit on the desk's front edge, clear of the real
  // display's lower bezel; no floating placard covers the camera image.
  label(0,.3,.035,[-1.42,.594,-18.510]);label(1,.3,.035,[1.42,.594,-18.510]);
  label(2,.31,.43,[1.14,.682,-18.6],[-Math.PI/2,0,.18]);
  label(3,.23,.3,[1.72,.624,-18.68],[-Math.PI/2,0,-.13]);
  label(4,.56,.3,[1.55,1.66,-20.105]);
  label(5,.52,.16,[0,2.22,-20.105]);
  label(6,.64,.26,[-1.4,1.9,-20.105]);
  label(7,.2,.13,[1.79,1.5,-16.95],[0,-Math.PI/2,0]);
  // Small overhead bank: genuine display housings, each with a static camera
  // still. Only the selected desk surface ever receives a live render target.
  function makeScreen(id,w,h,position,rotation=[0,0,0],primary=false){
    const screenMaterial=new THREE.MeshBasicMaterial({name:'cctv_'+id,color:'#84998b',toneMapped:false});ownMaterials.add(screenMaterial);
    const geometry=new THREE.PlaneGeometry(w,h);ownGeometries.add(geometry);
    const mesh=new THREE.Mesh(geometry,screenMaterial);mesh.name='cctv_screen_'+id;mesh.position.set(...position);mesh.rotation.set(...rotation);mesh.updateMatrix();mesh.matrixAutoUpdate=false;group.add(mesh);
    screens.push({id,mesh,primary,feed:id==='archive'?'archive049':id});return mesh;
  }
  makeScreen('049',.651,.455,[-1.4198,.9686,-18.964],[0,0,0],true);
  makeScreen('archive',.651,.455,[1.4202,.9686,-18.964]);
  for(const [i,id] of ['048','047','049'].entries()){
    const z=-16.95-i*.87,parent=transform([-2.19,1.67,z],[0,Math.PI/2,0]);
    panel(.72,.51,.16,.028,paint,[0,0,0],[0,0,0],parent);
    panel(.64,.4,.012,.014,dark,[0,.018,.087],[0,0,0],parent);
    box([.04,.012,.008],[.27,-.213,.087],red,[0,0,0],parent);
    for(const x of [-.32,.32])for(const y of [-.21,.21])bolt(x,y,.088,parent);
    // The bevelled dark backing's front is local z=.096 (world x=-2.094).
    // Keep the image 7 mm in front of it instead of inside the backing.
    makeScreen(id,.608,.35,[-2.087,1.688,z],[0,Math.PI/2,0]);
    label(8+i,.22,.035,[-2.087,1.454,z],[0,Math.PI/2,0]);
  }
  // Tactile access panel: inset protected switch, status lens and legend.
  panel(.25,.4,.065,.016,paint,[.83,1.13,-20.083]);
  panel(.19,.18,.009,.009,dark,[.83,1.1,-20.044]);
  panel(.105,.074,.022,.009,cream,[.83,1.11,-20.027]);
  box([.05,.015,.01],[.83,1.267,-20.043],accessLamp);
  label(11,.2,.07,[.83,1.2,-20.039]);
  for(const x of [.73,.93])for(const y of [.96,1.3])bolt(x,y,-20.042);

  // Sliding next-sector blast door: panel, seams, rolling guide and latch.
  const doorRoot=new THREE.Group();doorRoot.name='next_sector_sliding_door';doorRoot.position.set(0,0,-20.2);group.add(doorRoot);target=doorBatches;
  panel(1.25,2.14,.095,.025,paint,[0,.94,0]);
  panel(1.12,1.85,.008,.016,steel,[0,.94,.057]);
  for(const y of [.25,.75,1.25])box([1.12,.012,.01],[0,y,.065],dark);
  panel(.1,.34,.035,.014,dark,[.46,.96,.08]);
  panel(.045,.24,.055,.01,steel,[.46,.96,.105]);
  for(const x of [-.52,.52])for(const y of [.04,1.84])bolt(x,y,.068);
  flush(doorBatches,doorRoot);target=batches;
  box([2.82,.1,.16],[.55,2.17,-20.13],dark);
  const doorBlock=solid('chapter03-locked-exit',-.65,.65,-20.32,-20.08);
  let doorTarget=0,doorAmount=0,active=false,time=0;
  const exitDoor={
    get amount(){return doorAmount;},get isOpen(){return doorAmount>.86;},
    setOpen(value=true){doorTarget=value?1:0;},
    update(dt){
      doorAmount=THREE.MathUtils.damp(doorAmount,doorTarget,2.1,Math.min(dt,.1));if(Math.abs(doorAmount-doorTarget)<.002)doorAmount=doorTarget;
      doorRoot.position.x=doorAmount*1.29;doorRoot.updateMatrix();
      // Moving steel leaf stays solid until it has cleared a human-width gap.
      doorBlock.minX=-.65+doorAmount*1.29;doorBlock.maxX=.65+doorAmount*1.29;
      accessLamp.color.set(doorTarget?'#568e68':'#7a4b2b');accessLamp.emissive.set(doorTarget?'#60b777':'#bc7133');
    },
    reset(){doorTarget=0;doorAmount=0;this.update(0);},
  };

  target=passageBatches;
  box([1.64,.16,5.5],[0,-.21,-22.94],floor);box([1.64,.14,5.5],[0,2.24,-22.94],concrete);
  for(const side of [-1,1]){
    box([.15,2.43,5.5],[side*.795,1.005,-22.94],lower);
    solid('next-passage-side-'+side,side<0?-.88:.72,side<0?-.72:.88,-25.68,-20.2);
    for(const z of [-20.6,-22.2,-23.8,-25.4]){
      box([.09,2.28,.075],[side*.68,1.01,z],steel);box([1.45,.075,.075],[0,2.1,z],steel);
    }
    cylinder(.035,5.2,[side*.54,1.96,-22.9],steel,[Math.PI/2,0,0]);
    for(const z of [-21.1,-22.9,-24.7])cylinder(.048,.05,[side*.54,1.96,z],oxidized,[Math.PI/2,0,0]);
  }
  for(const z of [-21.4,-24.05]){box([.2,.06,.5],[0,2.13,z],dark);box([.11,.016,.4],[0,2.095,z],lamp);}
  // A barred maintenance landing frames the scale beyond; no CH4 playspace.
  box([1.5,.05,.14],[0,-.08,-25.58],steel);
  for(let x=-.64;x<.7;x+=.16)cylinder(.012,2.13,[x,.99,-25.64],steel);
  for(const y of [.38,1.42,2.06])box([1.45,.035,.03],[0,y,-25.64],steel);
  solid('chapter03-end-grille',-.8,.8,-25.7,-25.58);
  box([16,.18,15],[0,-2.65,-33.2],dark);box([16,.18,15],[0,7.9,-33.2],dark);
  const distantLight=mat('distant_residence_lights',{color:'#677a6b',emissive:'#617a68',emissiveIntensity:.28,roughness:1});
  for(const side of [-1,1])for(let level=0;level<3;level++){
    const y=-1.9+level*2.7;box([2.6,.15,14],[side*6,y,-33.2],concrete);
    for(let bay=0;bay<6;bay++){
      const z=-27.4-bay*2.2;panel(1.05,1.95,.04,.015,paint,[side*5.55,y+1.06,z],[0,-side*Math.PI/2,0]);
      box([.028,.12,.72],[side*5.5,y+2.12,z],distantLight);
    }
    for(let z=-26.2;z>-40;z-=1.4)cylinder(.024,1.06,[side*4.75,y+.57,z],steel);
    cylinder(.025,13.8,[side*4.75,y+1.1,-33.1],steel,[Math.PI/2,0,0]);
  }
  flush(passageBatches,passage);target=batches;flush(batches,structure);
  diagnostics.screenCount=screens.length;
  group.visible=false;passage.visible=false;group.updateMatrixWorld(true);
  function setLighting(){
    if(!sharedLight)return;
    sharedLight.visible=true;sharedLight.position.set(-.55,2.26,-18.15);sharedLight.rotation.set(-Math.PI/2,0,0);
    sharedLight.width=2.5;sharedLight.height=3.1;sharedLight.color.set('#a9c3b2');sharedLight.intensity=1.65;
    sharedLight.updateMatrix();sharedLight.updateMatrixWorld(true);
  }
  return {
    group,structure,furnishings,passage,screens,screenMeshes:screens.map(s=>s.mesh),anchors,colliders,floorZones,exitDoor,diagnostics,
    setActive(value){active=!!value;group.visible=active;if(active)setLighting();},
    setFeed(id){screens[0].feed=id==='own'?'049':id;},
    setRecordStatus({unlocked=false}={}){exitDoor.setOpen(unlocked);},
    update(dt,{playerPosition=null}={}){
      if(!active)return;time+=Math.min(dt,.1);exitDoor.update(dt);passage.visible=doorAmount>.015;
      if(sharedLight){setLighting();sharedLight.intensity=1.65+(Math.sin(time*1.71)*Math.sin(time*4.1))*.022;
        if(playerPosition?.z < -20.7){sharedLight.position.set(0,2.07,-22.5);sharedLight.width=.65;sharedLight.height=4.6;sharedLight.intensity=.85;sharedLight.updateMatrix();sharedLight.updateMatrixWorld(true);}}
    },
    reset(){time=0;exitDoor.reset();passage.visible=false;},
    dispose(){scene.remove(group);ownGeometries.forEach(g=>g.dispose());ownMaterials.forEach(m=>m.dispose());labelAtlas.texture.dispose();},
  };
}

// One atlas for all world-space lettering, record sheets, switch legends and
// camera labels. These are diegetic documents, never backdrop photographs.
function createControlAtlas(){
  let texture;
  if(typeof document==='undefined'){
    texture=new THREE.DataTexture(new Uint8Array([140,155,141,255]),1,1);texture.needsUpdate=true;
  }else{
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;const ctx=canvas.getContext('2d');
    const tiles=[
      ['OBSERVATION / A','049  LIVE','CAMERA SELECT'],['ARCHIVE / B','049  RECORD','2026.12.06'],
      ['관찰 기록 049','2026.12.06  23:17','입실 : 21:06','수면 : 23:12','외부 접촉 : 없음','기상 예정 : 06:49','RECORD CONTINUES'],
      ['047 / 048','생활 관찰 일지','2026.12.05','048  반응 소실','047  수면 지속','보관 : B-12'],
      ['관찰 기록실','OBSERVATION','AUTHORIZED ACCESS'],['거주 구역 B','RESIDENTIAL / B'],
      ['입실  21:06:32','기상  06:49:00','049 / CONTINUOUS'],['RECORDER 03','24 HOUR RECORDING'],
      ['048','FEED / 02'],['047','FEED / 03'],['049','FEED / 01'],['구역 개방','RELEASE'],
      ['CAMERA ARCHIVE','2026.12.06','23:17:08'],['SIGNAL','LOCAL NETWORK'],['B-12','저장 기록'],['049','관찰 중'],
    ];
    tiles.forEach((lines,i)=>{
      const x=(i%4)*256,y=Math.floor(i/4)*256,paper=i===2||i===3;
      ctx.fillStyle=paper?'#b2b4a1':'#172a23';ctx.fillRect(x,y,256,256);ctx.strokeStyle=paper?'#686b5a':'#53685b';ctx.lineWidth=2;ctx.strokeRect(x+10,y+10,236,236);
      ctx.fillStyle=paper?'#242d25':'#9ba899';ctx.textBaseline='middle';ctx.textAlign='left';
      lines.forEach((line,n)=>{ctx.font=(n===0?'bold ':'')+(paper?(n===0?22:16):(n===0?23:18))+'px "Malgun Gothic", sans-serif';ctx.fillText(line,x+19,y+38+n*(paper?29:49),221);});
      if(paper){ctx.strokeStyle='#828574';ctx.lineWidth=1;for(let line=0;line<8;line++){ctx.beginPath();ctx.moveTo(x+18,y+57+line*24);ctx.lineTo(x+236,y+57+line*24);ctx.stroke();}}
    });
    texture=new THREE.CanvasTexture(canvas);
  }
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2;
  const material=new THREE.MeshBasicMaterial({name:'control_record_label_atlas',map:texture,color:'#7e8b7c',toneMapped:false});
  return {texture,material};
}
