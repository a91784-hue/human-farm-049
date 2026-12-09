import * as THREE from 'room-module-2';
import {HEAD_POSITIONS,HEAD_INDICES} from './assets/makehuman-head.js';

/** MakeHuman CC0 anatomical heads, authored uniforms and numbered left ear tags. No runtime network assets or extra lights. */
export const CAPTIVE_HZ=8;
// Bounded material response keeps stained white uniforms readable without clipped highlights.
export const CAPTIVE_MAX_RADIANCE=.24;
export const SUBJECT_VARIANTS=Object.freeze([
 {name:"older-man",height:1.02,width:.94,hair:"#555047",hairline:1.669,stoop:.15},
 {name:"adult-woman",height:.97,width:.9,hair:"#29271f",hairline:1.636,stoop:.12},
 {name:"yoonseo",height:1,width:.91,hair:"#211f19",hairline:1.647,stoop:.11},
 {name:"thin-middle-aged-man",height:1.025,width:.91,hair:"#3d392e",hairline:1.65,stoop:.18},
 {name:"older-woman",height:.955,width:.92,hair:"#686357",hairline:1.64,stoop:.19},
]);
export const CAPTIVE_WINDOWS=Object.freeze([
  {id:'049',position:[-7.65,0,-30.4],rotation:Math.PI/2},
  {id:'050',position:[-7.5,0,-34],rotation:Math.PI/2},
]);
const clamp=THREE.MathUtils.clamp,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const boneSpec=[
 ['hips',null,[0,.89,0]],['spine',0,[0,1.17,0]],['neck',1,[0,1.465,0]],['head',2,[0,1.565,0]],
 ['armL',1,[-.2,1.37,0]],['foreL',4,[-.265,1.09,.015]],['handL',5,[-.23,.86,.025]],
 ['armR',1,[.2,1.37,0]],['foreR',7,[.265,1.09,.015]],['handR',8,[.23,.86,.025]],
 ['thighL',0,[-.105,.87,0]],['shinL',10,[-.105,.46,.015]],['footL',11,[-.105,.075,.025]],
 ['thighR',0,[.105,.87,0]],['shinR',13,[.105,.46,.015]],['footR',14,[.105,.075,.025]],
];
const boneIndex=Object.fromEntries(boneSpec.map(([name],i)=>[name,i]));

function adultGeometry({variant=0,detail=true,id="049"}={}){
 const variation=SUBJECT_VARIANTS[((variant%SUBJECT_VARIANTS.length)+SUBJECT_VARIANTS.length)%SUBJECT_VARIANTS.length];
 const position=[],color=[],skinIndex=[],skinWeight=[],indices=[];
 const cloth=new THREE.Color('#b9b08e'),skin=new THREE.Color('#9d927b'),hair=new THREE.Color(variation.hair),shoe=new THREE.Color('#595440');
 function loft(rings,segments,baseColor,{fold=.0,faceShadow=false}={}){
  const start=position.length/3;
  for(let j=0;j<rings.length;j++){
   const ring=rings[j],c=new THREE.Vector3(...ring.p),previous=new THREE.Vector3(...rings[Math.max(0,j-1)].p),next=new THREE.Vector3(...rings[Math.min(rings.length-1,j+1)].p);
   const tangent=ring.axis?new THREE.Vector3(...ring.axis):next.sub(previous).normalize();if(tangent.lengthSq()<.1)tangent.set(0,1,0);
   let side=new THREE.Vector3(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
   if(side.lengthSq()<.1)side.set(0,0,1).addScaledVector(tangent,-tangent.z).normalize();
   const depth=new THREE.Vector3().crossVectors(side,tangent).normalize();
   const weights=ring.skin||[[0,1]];
   for(let i=0;i<segments;i++){
    const theta=i/segments*Math.PI*2,wrinkle=1+fold*(Math.sin(theta*5+j*1.8)+.45*Math.cos(theta*9-j*.7));
    const p=c.clone().addScaledVector(side,Math.cos(theta)*ring.w*wrinkle).addScaledVector(depth,Math.sin(theta)*ring.d*wrinkle);
    position.push(p.x,p.y,p.z);
    const shade=.80+.16*Math.sin(i*1.73+j*.77)+.04*Math.cos(j*.91);
    const shadow=faceShadow&&Math.sin(theta)>.15?.73:1;
    const tint=(ring.color||baseColor).clone().multiplyScalar(shade*shadow);color.push(tint.r,tint.g,tint.b);
    skinIndex.push(weights[0][0],weights[1]?.[0]||0,0,0);skinWeight.push(weights[0][1],weights[1]?.[1]||0,0,0);
   }
  }
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<segments;i++){
   const a=start+j*segments+i,b=start+j*segments+(i+1)%segments,c=a+segments,d=b+segments;
   indices.push(a,c,b,b,c,d);
  }
 }
 const ring=(p,w,d,b,second=null,blend=0)=>({p,w,d,skin:second===null?[[b,1]]:[[b,1-blend],[second,blend]]});
 // Deliberately non-cylindrical torso: iliac taper, waist, ribs, shoulders, collar.
 loft([
  ring([0,.81,0],.142,.105,0),ring([0,.9,0],.165,.115,0),ring([0,1.0,-.006],.137,.10,0,1,.35),
  ring([0,1.12,-.009],.15,.11,0,1,.8),ring([0,1.24,-.008],.18,.121,1),ring([0,1.34,-.005],.212,.108,1),
  ring([0,1.385,0],.18,.095,1),ring([0,1.415,.003],.145,.082,1),ring([0,1.445,.005],.082,.063,1,2,.35),
 ],18,cloth,{fold:.027});
 loft([ring([0,1.43,.005],.058,.052,2),ring([0,1.49,.01],.048,.043,2),ring([0,1.515,.015],.048,.047,2,3,.6)],14,skin);
 // A real MakeHuman CC0 anatomical head replaces the former faceless loft.
 if(detail){
  const offset=position.length/3;
  for(let i=0;i<HEAD_POSITIONS.length;i+=3){
   let x=HEAD_POSITIONS[i],y=HEAD_POSITIONS[i+1],z=HEAD_POSITIONS[i+2];
   const isWoman=variant%5===1||variant%5===2||variant%5===4;
   x*=isWoman?.93:1.015;
   const sideHair=Math.abs(x)>.062&&y>1.615&&z<.025;
   const scalp=y>variation.hairline||sideHair;
   if(scalp){const rough=.0025+.002*Math.sin(x*380+y*151+variant);x+=Math.sign(x)*rough;y+=rough;z+=Math.sign(z)*rough;}
   position.push(x,y,z);skinIndex.push(3,0,0,0);skinWeight.push(1,0,0,0);
   const c=(scalp?hair:skin).clone();
   const eye=Math.exp(-((Math.abs(x)-.032)**2/.00025+(y-1.578)**2/.00013))*Math.max(0,Math.min(1,(z-.035)/.04));
   const hollow=Math.exp(-((Math.abs(x)-.047)**2/.0003+(y-1.542)**2/.0002));
   c.lerp(new THREE.Color('#463a38'),eye*.73+hollow*.18);
   const lips=Math.exp(-(x*x/.00038+(y-1.513)**2/.00002))*Math.max(0,(z-.065)/.035);
   c.lerp(new THREE.Color('#695347'),Math.min(.45,lips*.4));
   c.multiplyScalar(.9+.07*Math.sin(x*94+y*81+z*36));color.push(c.r,c.g,c.b);
  }
  for(const n of HEAD_INDICES)indices.push(offset+n);
  // Recessed eyes sit inside the anatomical eyelids, never on a flat face card.
  for(const sign of[-1,1]){
   const cx=sign*.0323*(isFinite(variant)&&(variant%5===1||variant%5===2||variant%5===4)?.93:1.015),cy=1.583,z0=.076;
   const start=position.length/3,nu=20,nv=12;
   for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const v=j/nv*Math.PI,u=i/nu*Math.PI*2,dx=Math.sin(v)*Math.cos(u)*.014,dy=Math.cos(v)*.014,dz=Math.sin(v)*Math.sin(u)*.014;
    position.push(cx+dx,cy+dy,z0+dz);skinIndex.push(3,0,0,0);skinWeight.push(1,0,0,0);
    const iris=dz>.0105&&Math.hypot(dx,dy)<.008, pupil=iris&&Math.hypot(dx,dy)<.0042;
    const c=new THREE.Color(pupil?'#0e100c':iris?'#393b29':'#928d76');color.push(c.r,c.g,c.b);
   }
   for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=start+j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;indices.push(a,c,b,b,c,d);}
  }
  // Uneven locks lie along the scalp and neck; no separate billboard hair.
  for(let i=0;i<16;i++){
   const a=i/16*Math.PI*2,x=Math.cos(a)*.063,z=Math.sin(a)*.061-.005;
   const long=variant%5===1||variant%5===4,front=z>.025;
   loft([ring([x*.55,1.692,z*.55],.012,.009,3),ring([x,1.665+(i%3)*.003,z],.012,.011,3),ring([x*1.07,front?1.627:long?1.535:1.624,z*1.08],.007,.006,3),ring([x*1.1,front?1.617:long?1.50:1.61,z*1.12],.001,.002,3)],6,hair,{fold:.06});
  }
 }else{
  loft([ring([0,1.49,.01],.045,.045,3),ring([0,1.55,0],.065,.066,3),ring([0,1.62,-.006],.074,.078,3),{...ring([0,1.68,-.01],.048,.052,3),color:hair},{...ring([0,1.706,-.01],.004,.006,3),color:hair}],12,skin);
 }
 for(const sign of[-1,1]){
  const upper=sign<0?4:7,fore=upper+1,hand=upper+2,thigh=sign<0?10:13,shin=thigh+1,foot=thigh+2;
  loft([
   {...ring([sign*.115,1.365,0],.045,.052,1,upper,.05),axis:[0,-1,0]},
   {...ring([sign*.18,1.34,.002],.057,.065,1,upper,.45),axis:[0,-1,0]},
   {...ring([sign*.222,1.29,.005],.061,.064,upper),axis:[0,-1,0]},
   ring([sign*.245,1.225,.01],.053,.055,upper),ring([sign*.263,1.115,.015],.044,.045,upper,fore,.45),
   ring([sign*.263,1.075,.017],.047,.048,fore),ring([sign*.245,.975,.021],.041,.043,fore),
   ring([sign*.23,.885,.026],.031,.033,fore),ring([sign*.23,.868,.027],.034,.035,fore,hand,.7),
  ],12,cloth,{fold:.035});
  loft([ring([sign*.23,.87,.027],.025,.025,hand),ring([sign*.228,.833,.035],.036,.023,hand),ring([sign*.225,.783,.043],.03,.02,hand),ring([sign*.224,.762,.045],.01,.012,hand)],12,skin);
  // Narrow distinct fingertips are visible only in the reaching silhouette.
  for(let f=0;f<4;f++){
   const x=sign*.225+(f-1.5)*.013;
   loft([ring([x,.792,.045],.007,.008,hand),ring([x,.76-(f===0?.005:.012),.058],.006,.007,hand),ring([x,.747-(f===0?.005:.012),.068],.003,.004,hand)],6,skin);
  }
  loft([
   ring([sign*.093,.89,-.006],.085,.09,0,thigh,.7),ring([sign*.105,.79,0],.082,.085,thigh),
   ring([sign*.105,.64,.01],.062,.067,thigh),ring([sign*.105,.49,.014],.047,.052,thigh,shin,.3),
   ring([sign*.105,.447,.017],.05,.05,shin),ring([sign*.105,.34,.021],.057,.052,shin),
   ring([sign*.105,.2,.025],.038,.04,shin),ring([sign*.105,.10,.03],.035,.036,shin,foot,.4),
   ring([sign*.105,.079,.031],.04,.039,foot),
  ],14,cloth,{fold:.035});
  loft([ring([sign*.105,.025,-.015],.043,.026,foot),ring([sign*.105,.05,.018],.045,.063,foot),ring([sign*.105,.052,.075],.046,.075,foot),ring([sign*.105,.04,.13],.035,.032,foot),ring([sign*.105,.035,.145],.008,.005,foot)],12,shoe);
 }
 // Left ear identification is real skinned geometry, including the dark digits.
 const ear=[.091,1.565,.039],yellow=new THREE.Color('#c8ac32'),ink=new THREE.Color('#1b2116');
 function tagQuad(x0,y0,x1,y1,z,c){const n=position.length/3;for(const p of[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]){position.push(...p);color.push(c.r,c.g,c.b);skinIndex.push(3,0,0,0);skinWeight.push(1,0,0,0);}indices.push(n,n+1,n+2,n,n+2,n+3,n+2,n+1,n,n+3,n+2,n);}
 tagQuad(.073,1.504,.117,1.557,.04,yellow);tagQuad(.086,1.552,.1,1.573,.04,yellow);tagQuad(.089,1.562,.097,1.569,.041,ink);
 const glyphs={'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],'2':['111','001','111','100','111'],'3':['111','001','111','001','111'],'4':['101','101','111','001','001'],'5':['111','100','111','001','111'],'6':['111','100','111','101','111'],'7':['111','001','010','010','010'],'8':['111','101','111','101','111'],'9':['111','101','111','001','111']};
 const label=String(id).replace(/[^0-9]/g,'').slice(-3).padStart(3,'0');
 for(let d=0;d<3;d++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyphs[label[d]][row][col]==='1'){const x=.078+d*.011+col*.0025,y=1.539-row*.003;tagQuad(x,y,x+.0023,y+.0027,.0412,ink);}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.name='makehuman_cc0_head_authored_stained_uniform';geometry.userData={variant,detail,subjectId:String(id),headSource:'MakeHuman Community base.obj CC0',uniform:'yellowed-white',leftEarTag:{id:label,side:'anatomical-left',localPosition:ear}};return geometry;
}
function makeActor(geometry,material,seed=0){
 const group=new THREE.Group(),mesh=new THREE.SkinnedMesh(geometry,material),bones=boneSpec.map(([name])=>{const b=new THREE.Bone();b.name='captive_'+name;return b;});
 boneSpec.forEach(([,parent,p],i)=>{bones[i].position.fromArray(p);if(parent!==null){bones[i].position.sub(new THREE.Vector3(...boneSpec[parent][2]));bones[parent].add(bones[i]);}});
 mesh.add(bones[0]);mesh.bind(new THREE.Skeleton(bones));mesh.name='occluded_adult_resident';mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;group.add(mesh);
 const rest=bones.map(b=>({position:b.position.clone(),rotation:b.quaternion.clone()}));
 function pose(time,{kneel=0,reach=0,look=0,walking=0,freeze=false}={}){
  bones.forEach((b,i)=>{b.position.copy(rest[i].position);b.quaternion.copy(rest[i].rotation);});
  const breath=freeze?0:Math.sin(time*1.45+seed)*.006;
  bones[0].position.y-=kneel*.42;
  bones[1].rotation.x=.11+reach*.28; bones[1].scale.y=1+breath;
  bones[2].rotation.x=.15-look*.23;
  bones[3].rotation.y=.07*Math.sin(time*.32+seed)*(1-look)+look*.12;
  for(const sign of[-1,1]){
   const arm=sign<0?4:7,fore=arm+1,hand=arm+2,thigh=sign<0?10:13,shin=thigh+1;
   const stride=walking*Math.sin(time*5.2+seed+(sign<0?0:Math.PI))*.22;
   bones[arm].rotation.x=-reach*.58-stride*.35;bones[arm].rotation.z=-sign*(.055+reach*.09);
   bones[fore].rotation.x=-reach*.63;bones[hand].rotation.x=-reach*.16;
   bones[thigh].rotation.x=-kneel*1.45+stride;bones[shin].rotation.x=kneel*1.45+Math.max(0,-stride)*.35;
  }
  mesh.updateMatrixWorld(true);mesh.skeleton.update();
 }
 pose(0);return{group,mesh,bones,pose};
}

function makeSubjectMaterial(){
 const material=new THREE.MeshStandardMaterial({name:'stained_white_uniform_pale_exhausted_skin',vertexColors:true,roughness:.94,metalness:0,envMapIntensity:.12,toneMapped:true});
 material.userData.maxRadiance=CAPTIVE_MAX_RADIANCE;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vCaptiveLocal;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCaptiveLocal = position;');
  shader.fragmentShader='varying vec3 vCaptiveLocal;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   if(vCaptiveLocal.y < 1.445){
    float dirt=sin(vCaptiveLocal.x*37.0+vCaptiveLocal.y*13.0)*sin(vCaptiveLocal.z*41.0-vCaptiveLocal.y*19.0);
    float damp=smoothstep(0.10,0.8,dirt);
    float crease=pow(abs(sin(vCaptiveLocal.y*176.0+sin(vCaptiveLocal.x*61.0)*2.0)),20.0);
    diffuseColor.rgb *= mix(vec3(0.92),vec3(0.45,0.43,0.30),damp*0.7);
    diffuseColor.rgb *= 1.0-crease*0.10;
   }`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight = min(outgoingLight, vec3(${CAPTIVE_MAX_RADIANCE.toFixed(4)}));\n#include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>`captive-stained-white-${CAPTIVE_MAX_RADIANCE}`;
 return material;
}

/** Synchronous shared adult factory. Feet at y=0, forward +Z, anatomical left +X. */
export function createSubject(three=THREE,{id='049',variant=2,position=[0,0,0],rotation=0,pose='standing',detail=true}={}){
 const v=((variant%SUBJECT_VARIANTS.length)+SUBJECT_VARIANTS.length)%SUBJECT_VARIANTS.length,variation=SUBJECT_VARIANTS[v];
 const geometry=adultGeometry({id,variant:v,detail}),material=makeSubjectMaterial(),actor=makeActor(geometry,material,v*1.93);
 actor.group.name='subject_'+id;actor.group.position.fromArray(position);actor.group.rotation.y=rotation;actor.group.scale.set(variation.width,variation.height,1);
 actor.id=String(id);actor.base=actor.group.position.clone();let clock=0,budget=0,disposed=false,currentPose=pose;
 function apply(t){const seated=currentPose==='seated',feeding=currentPose==='feeding';actor.pose(t,{kneel:seated||feeding?1:0,reach:feeding?.78:0,look:seated?.5:0});actor.bones[1].rotation.x+=variation.stoop-.11;if(currentPose==='sleeping'){actor.bones[2].rotation.z=.21;actor.bones[4].rotation.x=-.25;actor.bones[7].rotation.x=-.15;}actor.mesh.updateMatrixWorld(true);actor.mesh.skeleton.update();}
 function setTime(seconds){if(disposed||!Number.isFinite(seconds))return;clock=seconds;apply(clock);}
 function setPose(value){if(['standing','seated','feeding','sleeping'].includes(value)){currentPose=value;apply(clock);}}
 function update(dt){if(disposed||!actor.group.visible||!Number.isFinite(dt)||dt<=0)return;clock+=Math.min(.1,dt);budget+=Math.min(.1,dt);if(budget>=1/CAPTIVE_HZ){budget%=1/CAPTIVE_HZ;apply(clock);}}
 apply(0);
 return {...actor,setPose,setTime,update,get poseName(){return currentPose;},diagnostics:{id:String(id),variant:variation.name,source:'MakeHuman CC0 anatomical head with authored stained adult uniform',headHeight:1.706*variation.height,eyeHeight:1.583*variation.height,leftEarTagCenter:[.091*variation.width,1.565*variation.height,.039],leftEarTagLocal:[.091,1.565,.039],triangles:geometry.index.count/3,newLights:0,uniform:'yellowed-white'},dispose(){if(disposed)return;disposed=true;actor.group.removeFromParent();actor.mesh.skeleton.dispose();geometry.dispose();material.dispose();}};
}

function makeWallBacklight(entries){
 const geometry=new THREE.PlaneGeometry(2.6,2.7,12,16),uv=geometry.attributes.uv,colors=[];
 for(let i=0;i<uv.count;i++){
  const x=(uv.getX(i)-.5)*2,y=(uv.getY(i)-.54)*2;
  const dirt=.72+.13*Math.sin(x*29+y*12)+.10*Math.cos(y*41-x*7);
  const fade=Math.pow(Math.max(0,1-x*x-y*y),1.6);
  colors.push(dirt,dirt*.98,dirt*.9,fade*.6);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
 const material=new THREE.MeshBasicMaterial({name:'dim_rear_wall_bounce_not_a_light',color:'#47543e',vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
 const mesh=new THREE.InstancedMesh(geometry,material,entries.length);mesh.name='two_dim_rear_wall_patches';mesh.castShadow=mesh.receiveShadow=false;
 entries.forEach((entry,i)=>{
  // The existing cell is 5.6m deep; these are flush to its rear wall, not image people.
  const p=entry.backdropPosition||[entry.position[0]<0?-11.49:11.49,entry.position[1]+1.3,entry.position[2]];
  const q=new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP,entry.rotation??Math.PI/2);
  mesh.setMatrixAt(i,new THREE.Matrix4().compose(new THREE.Vector3(...p),q,new THREE.Vector3(1,1,1)));
 });
 mesh.computeBoundingBox();mesh.computeBoundingSphere();mesh.updateMatrix();mesh.matrixAutoUpdate=false;
 return mesh;
}

function makeFeedBowls(count){
 const profile=[[0,.006],[.12,.006],[.16,.04],[.165,.067],[.155,.071],[.145,.05],[.11,.023],[0,.023]].map(p=>new THREE.Vector2(...p));
 const geometry=new THREE.LatheGeometry(profile,20),colors=[];
 for(let i=0;i<geometry.attributes.position.count;i++){const ring=i%profile.length,c=new THREE.Color(ring>=6?'#655c36':'#595c50');colors.push(c.r,c.g,c.b);}
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const material=new THREE.MeshStandardMaterial({name:'worn_tin_bowl_and_food',vertexColors:true,roughness:.76,metalness:.34,envMapIntensity:.15});
 const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name='adult_feeding_bowls';mesh.castShadow=mesh.receiveShadow=false;mesh.frustumCulled=false;
 return mesh;
}

export function createCaptiveResidents(parent,{windowPositions=CAPTIVE_WINDOWS,farResidents=true}={}){
 const root=new THREE.Group();root.name='human_captives_inside_real_cells';parent?.add(root);
 const material=makeSubjectMaterial();
 const actors=windowPositions.map((entry,i)=>{const actor=createSubject(THREE,{id:entry.id,variant:i===0?3:4,position:entry.position,rotation:entry.rotation??Math.PI/2});root.add(actor.group);return actor;});
 const backdrop=makeWallBacklight(windowPositions);root.add(backdrop);
 const bowls=makeFeedBowls(actors.length);root.add(bowls);
 const handA=new THREE.Vector3(),handB=new THREE.Vector3(),bowlMatrix=new THREE.Matrix4();
 function positionBowls(holding=false){actors.forEach((a,i)=>{if(holding){a.bones[6].getWorldPosition(handA);a.bones[9].getWorldPosition(handB);handA.add(handB).multiplyScalar(.5);root.worldToLocal(handA);handA.y-=.055;}else{handA.copy(a.base);handA.x+=i===0?.92:.56;handA.y+=.015;}bowlMatrix.makeTranslation(handA.x,handA.y,handA.z);bowls.setMatrixAt(i,bowlMatrix);});bowls.instanceMatrix.needsUpdate=true;}
 let far=null;
 if(farResidents){
  const placements=[[-7.2,3.3,-37.6],[-7.4,6.6,-44.8],[-7.1,3.3,-48.4],[7.4,3.3,-41.2],[7.1,6.6,-52],[0,3.3,-60.2]];
  const vertices=[],colors=[],indices=[];const ids=['047','048','052','053','054','055'];
  placements.forEach((p,i)=>{const actor=createSubject(THREE,{id:ids[i],variant:({'047':0,'048':3,'052':1,'053':0,'054':3,'055':4})[ids[i]],detail:false,position:p,rotation:p[0]<0?Math.PI/2:p[0]>0?-Math.PI/2:0});actor.group.updateMatrixWorld(true);const g=actor.mesh.geometry,offset=vertices.length/3,v=new THREE.Vector3();for(let n=0;n<g.attributes.position.count;n++){v.fromBufferAttribute(g.attributes.position,n);actor.mesh.applyBoneTransform(n,v);v.applyMatrix4(actor.mesh.matrixWorld);vertices.push(v.x,v.y,v.z);colors.push(g.attributes.color.getX(n),g.attributes.color.getY(n),g.attributes.color.getZ(n));}for(const n of g.index.array)indices.push(offset+n);actor.dispose();});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();far=new THREE.Mesh(g,material);far.count=placements.length;far.name='distant_numbered_adults_merged_static';far.castShadow=far.receiveShadow=false;far.updateMatrix();far.matrixAutoUpdate=false;root.add(far);

 }
 let active=false,time=0,budget=0,feedAt=null,conditionAt=null,disposed=false,blackout=false;
 const diagnostics={source:'MakeHuman CC0 anatomical heads; varied adults in stained white uniforms with individual left ear tags',adultCount:actors.length+(far?.count||0),nearRigs:actors.length,farInstances:0,farMergedAdults:far?.count||0,trianglesPerAdult:actors[0]?.mesh.geometry.index.count/3||0,maxUpdateHz:CAPTIVE_HZ,poseUpdates:0,hiddenUpdatesSkipped:0,newLights:0,shadowCasters:0,collisionBodies:0,phase:'waiting',visibleNear:0,backdropDrawCalls:1,backdropTriangles:backdrop.geometry.index.count/3*windowPositions.length,maxRadiance:CAPTIVE_MAX_RADIANCE,externalVideoReplacementOptional:true};
 function setActive(value){active=!!value;root.visible=active;}
 function reset(){time=budget=0;feedAt=conditionAt=null;blackout=false;diagnostics.phase='waiting';actors.forEach(a=>{a.group.position.copy(a.base);a.pose(0);});positionBowls(false);setActive(false);}
 function restore({feedingComplete=false,blackout:isBlackout=false}={}){
  reset();blackout=!!isBlackout;const fed=!!feedingComplete||blackout;
  // The feeding-complete story checkpoint has already emitted the stop/look cue.
  feedAt=fed?-8:null;conditionAt=fed?-2:null;diagnostics.phase=fed?'still':'waiting';
  actors.forEach((a,i)=>{a.group.position.copy(a.base);if(fed)a.group.position.x+=i===0?.92:.56;a.pose(0,{kneel:fed?1:0,reach:0,look:fed?1:0});});
   positionBowls(fed);if(far)far.visible=!blackout;backdrop.visible=!blackout;return diagnostics.phase;
 }
 function startFeeding(){if(feedAt===null){feedAt=time;diagnostics.phase='feeding';}}
 function startConditioning(){if(conditionAt===null){conditionAt=time;diagnostics.phase='still';}}
 function update(dt,{camera=null,playerPosition=camera?.position,blackout:isBlackout=false,externalFeeds=[]}={}){
  if(disposed||!Number.isFinite(dt)||dt<=0)return;
  blackout=!!isBlackout;if(!active||!root.visible){diagnostics.hiddenUpdatesSkipped++;return;}
  dt=Math.min(dt,.1);time+=dt;budget+=dt;if(budget<1/CAPTIVE_HZ)return;budget%=1/CAPTIVE_HZ;
  const p=playerPosition?.isVector3?playerPosition:Array.isArray(playerPosition)?new THREE.Vector3(...playerPosition):null;
  const feedElapsed=feedAt===null?-1:time-feedAt,conditionElapsed=conditionAt===null?-1:time-conditionAt;
  const feeding=feedElapsed<0?0:smooth(feedElapsed/3),seated=conditionElapsed>=0?smooth(conditionElapsed/2):feedElapsed<0?0:smooth((feedElapsed-2)/2);
  let visible=0;
  actors.forEach((a,i)=>{
   const external=externalFeeds.includes(i===0?'feeding':'conditioning');
   a.group.visible=!external&&(!p||p.distanceTo(a.base)<13);
   if(!a.group.visible)return;
   visible++;
   // Approach occurs behind the real window, never in the player's walkway.
   const movement=feeding*(i===0?.92:.56);a.group.position.copy(a.base);a.group.position.x+=movement;
   const reach=conditionElapsed>=0?Math.max(0,1-smooth(conditionElapsed/.55))*.78:feedElapsed<0?0:smooth((feedElapsed-2.6)/1.1)*(.81+.06*Math.sin(time*1.3+i));
   a.pose(time,{kneel:seated,reach,look:conditionElapsed>=0?smooth(conditionElapsed/.45):0,walking:feedElapsed>=0&&feedElapsed<2.8?.9:0,freeze:conditionElapsed>=0&&conditionElapsed<.65});diagnostics.poseUpdates++;
  });diagnostics.visibleNear=visible;
   positionBowls(feedElapsed>2.6);bowls.visible=visible>0;if(far)far.visible=!blackout&&(!p||p.z<-27);backdrop.visible=!blackout&&visible>0;
 }
  reset();return{group:root,actors,far,backdrop,bowls,diagnostics,setActive,startFeeding,startConditioning,update,reset,restore,
  get phase(){return diagnostics.phase;},get active(){return active;},
   dispose(){if(disposed)return;disposed=true;root.removeFromParent();actors.forEach(a=>a.dispose());far?.geometry.dispose();material.dispose();backdrop.geometry.dispose();backdrop.material.dispose();bowls.geometry.dispose();bowls.material.dispose();},
 };
}

/** Bed-local 3D blanket and partially obscured adult skull, used only by archive camera. */
export function createSleepingCaptive(parent,{position=[1.08,.72,4.45],rotation=[0,Math.PI,0]}={}){
 const group=new THREE.Group();group.name='archive_sleeping_adult_under_blanket';group.position.fromArray(position);group.rotation.set(...rotation);parent?.add(group);
 const width=.69,length=1.56,nx=16,nz=30,vertices=[],uv=[],indices=[];
 for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){
  const px=(x/nx-.5)*width,pz=(z/nz-.5)*length,edge=Math.max(0,1-(Math.abs(px)/(width*.52))**2);
  const shoulders=.19*Math.exp(-(((pz+.42)/.24)**2)),hips=.13*Math.exp(-(((pz+.05)/.24)**2)),legs=.075*Math.exp(-(((pz-.43)/.4)**2));
  const fold=.008*Math.sin(px*49+pz*8)+.005*Math.sin(pz*43+px*7);
  vertices.push(px,.025+edge*(shoulders+hips+legs)+fold,pz);uv.push(x/nx,z/nz);
 }
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const a=z*(nx+1)+x,b=a+1,c=a+nx+1,d=c+1;indices.push(a,c,b,b,c,d);}
 const blanketGeometry=new THREE.BufferGeometry();blanketGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));blanketGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));blanketGeometry.setIndex(indices);blanketGeometry.computeVertexNormals();blanketGeometry.computeBoundingSphere();
 const blanketMaterial=new THREE.MeshStandardMaterial({name:'archive_worn_blanket',color:'#706c58',roughness:1,metalness:0,side:THREE.DoubleSide,envMapIntensity:.2});
 const blanket=new THREE.Mesh(blanketGeometry,blanketMaterial);blanket.name='single_continuous_creased_blanket';blanket.castShadow=blanket.receiveShadow=false;group.add(blanket);
 const subject=createSubject(THREE,{id:'049',variant:2,pose:'sleeping'});subject.group.position.set(0,.045,.85);subject.group.rotation.x=-Math.PI/2;group.add(subject.group);const head=subject.mesh;
 const base=blanketGeometry.attributes.position.array.slice();let lastTime=-Infinity,disposed=false;
 function setTime(seconds){if(disposed||!Number.isFinite(seconds)||seconds===lastTime)return;lastTime=seconds;subject.setTime(seconds);const data=blanketGeometry.attributes.position;
  for(let i=0;i<data.count;i++){const z=base[i*3+2],x=base[i*3],breath=Math.sin(seconds*1.32)*.004*Math.exp(-(((z+.34)/.25)**2))*Math.max(0,1-(x/.35)**2);data.setY(i,base[i*3+1]+breath);}data.needsUpdate=true;
 }
 group.visible=false;return{group,blanket,head,subject,diagnostics:{source:'Subject049 MakeHuman CC0 head, stained white uniform and left yellow ear tag under a 3D blanket',newLights:0,triangles:indices.length/3+subject.diagnostics.triangles},setTime,setVisible(value){group.visible=!!value;},get visible(){return group.visible;},dispose(){if(disposed)return;disposed=true;group.removeFromParent();blanketGeometry.dispose();blanketMaterial.dispose();subject.dispose();}};
}

export const createFarmResidents=createCaptiveResidents;
