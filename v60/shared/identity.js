import * as THREE from 'room-module-2';
import {createSubject} from './captive.js?v=20261209.61';

export const IDENTITY_DURATION=11.4;
export const IDENTITY_ANCHOR=Object.freeze([1.68,1.44,2.20]);
export const IDENTITY_LINES=Object.freeze([
  {at:.45,id:'YoonseoClothes',text:'이 옷은 뭐야?'},
  {at:3.05,id:'YoonseoEarTag',text:'내 귀에… 뭐가 달려 있어.'},
  {at:6.15,id:'YoonseoNumber',text:'049번?'},
  {at:8.65,id:'YoonseoMustEscape',text:'여기서 나가야 해.'},
]);
const smooth=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((value,index)=>THREE.MathUtils.lerp(value,b[index],t));

/** A mirror-side camera cut, not a live reflection or a second render pass.
 * The adult faces +X; their anatomical left ear is on world -Z.
 * The host preserves/restores its player pose and supplies its usual flashlight.
 */
export function identityPoseAt(seconds){
  const time=THREE.MathUtils.clamp(Number(seconds)||0,0,IDENTITY_DURATION);
  let id,position,target,fov;
  if(time<3){
    const p=smooth(time/3);id='uniform';position=mix([1.53,1.43,2.03],[1.48,1.45,2.01],p);target=mix([.67,1.25,2.20],[.68,1.38,2.18],p);fov=49;
  }else if(time<8.4){
    const p=smooth((time-3)/1.6);id='left-ear-tag';position=mix([1.48,1.45,2.01],[1.10,1.58,1.88],p);target=mix([.68,1.38,2.18],[.69,1.56,2.105],p);fov=THREE.MathUtils.lerp(49,44,p);
  }else{
    const p=smooth((time-8.4)/1.5);id='recognition';position=mix([1.10,1.58,1.88],[1.48,1.47,2.015],p);target=mix([.69,1.56,2.105],[.67,1.40,2.18],p);fov=THREE.MathUtils.lerp(44,50,p);
  }
  position[1]+=Math.sin(time*1.45)*.0025;
  return {id,time,position,target,fov,render:true};
}

function mirrorSurface(){
  const size=128,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,edge=Math.min(x,y,size-1-x,size-1-y),streak=Math.sin(x*.31+y*.035)*Math.cos(x*.057+y*.19);
    const dirty=edge<8?.48:1,noise=((x*19+y*43+x*y*7)%29)/29;
    const scratch=((x*7+y*13)%177===0||x===Math.floor(21+y*.045))?.18:0;
    const value=(.32+noise*.065+streak*.045+scratch)*dirty;
    data[i]=Math.round(value*215);data[i+1]=Math.round(value*228);data[i+2]=Math.round(value*208);data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.name='scratched_inspection_mirror_surface';texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;return texture;
}

/** Optional, repeatable identity discovery. Never gates a door or chapter.
 * begin/update/end drive callbacks only while active. No renderer, render target,
 * shadow caster, collider, decoder, timer or extra real-time light is created.
 */
export function createIdentityInspection(parent,{onPose=null,onLine=null,onFinish=null}={}){
  const group=new THREE.Group();group.name='049_optional_identity_inspection';parent?.add(group);
  const prop=new THREE.Group();prop.name='scratched_mirror_on_clear_entry_side_wall';prop.position.set(1.708,1.44,2.20);prop.rotation.y=-Math.PI/2;group.add(prop);
  const surface=mirrorSurface(),rimMaterial=new THREE.MeshStandardMaterial({name:'rusted_inspection_mirror_frame',color:'#4b4c3c',metalness:.6,roughness:.86});
  const glassMaterial=new THREE.MeshStandardMaterial({name:'occluded_old_mirror',map:surface,color:'#9b9e8c',metalness:.72,roughness:.47,envMapIntensity:.2});
  const rimGeometry=new THREE.BoxGeometry(.616,.916,.042),panelGeometry=new THREE.PlaneGeometry(.566,.866),boltGeometry=new THREE.SphereGeometry(.0065,6,4);
  const rim=new THREE.Mesh(rimGeometry,rimMaterial),panel=new THREE.Mesh(panelGeometry,glassMaterial);panel.position.z=.022;prop.add(rim,panel);
  const bolts=new THREE.InstancedMesh(boltGeometry,rimMaterial,4);let index=0;
  for(const x of[-.293,.293])for(const y of[-.442,.442])bolts.setMatrixAt(index++,new THREE.Matrix4().makeTranslation(x,y,.022));
  bolts.name='four_old_mirror_fasteners';bolts.computeBoundingSphere();prop.add(bolts);
  prop.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;}});
  const actor=createSubject(THREE,{id:'049',variant:2,position:[.64,0,2.20],rotation:Math.PI/2,pose:'standing'});
  actor.group.name='player_049_seen_from_mirror';actor.group.visible=false;group.add(actor.group);
  const anchor=new THREE.Vector3(...IDENTITY_ANCHOR);
  let active=false,paused=false,elapsed=0,nextLine=0,seen=false,disposed=false;
  const diagnostics={source:'Optional mirror-side 3D view of player 049',subject:'049',anatomicalTagSide:'left',durationSeconds:IDENTITY_DURATION,active:false,seen:false,elapsed:0,renderTargets:0,newLights:0,shadowCasters:0,collisionBodies:0,propDrawCalls:3,callbacks:0};
  function emitPose(){const pose=identityPoseAt(elapsed);onPose?.(pose);diagnostics.callbacks++;return pose;}
  function end(reason='closed'){
    if(!active)return false;active=false;paused=false;actor.group.visible=false;
    if(reason==='completed'||reason==='closed')seen=true;
    diagnostics.active=false;diagnostics.seen=seen;
    onFinish?.({reason,elapsed,completed:reason==='completed',seen});return true;
  }
  return {
    group,prop,actor,anchor,diagnostics,
    get active(){return active;},get paused(){return paused;},get elapsed(){return elapsed;},get seen(){return seen;},get shot(){return identityPoseAt(elapsed);},
    begin(){
      if(disposed||active||!group.visible)return false;
      elapsed=nextLine=0;paused=false;active=true;actor.group.visible=true;actor.setPose('standing');actor.setTime(0);
      diagnostics.active=true;diagnostics.elapsed=0;emitPose();return true;
    },
    update(dt){
      if(disposed||!active||paused||!group.visible||!Number.isFinite(dt)||dt<=0)return false;
      elapsed=Math.min(IDENTITY_DURATION,elapsed+Math.min(dt,.1));diagnostics.elapsed=elapsed;actor.setTime(elapsed);
      while(nextLine<IDENTITY_LINES.length&&elapsed+1e-8>=IDENTITY_LINES[nextLine].at){const line=IDENTITY_LINES[nextLine++];onLine?.({...line});if(!active)return false;}
      emitPose();if(elapsed+1e-8>=IDENTITY_DURATION)end('completed');return true;
    },
    setPaused(value){paused=active&&!!value;},
    setActive(value){if(!value)end('chapter-change');group.visible=!!value&&!disposed;},
    end,
    reset(){end('reset');elapsed=nextLine=0;seen=false;paused=false;diagnostics.seen=false;diagnostics.elapsed=0;actor.group.visible=false;},
    dispose(){if(disposed)return;end('disposed');disposed=true;group.removeFromParent();actor.dispose();rimGeometry.dispose();panelGeometry.dispose();boltGeometry.dispose();rimMaterial.dispose();glassMaterial.dispose();surface.dispose();},
  };
}
