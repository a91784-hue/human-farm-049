import {CanvasTexture,LinearFilter,NoColorSpace,Vector3,Quaternion,Color} from 'room-module-2';

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const smooth=(a,b,value)=>{const t=clamp((value-a)/(b-a),0,1);return t*t*(3-2*t);};

export const FLASHLIGHT_PROFILE=Object.freeze({intensity:9,distance:9.5,angle:.54,penumbra:.94,nearDistance:1.15,maxIntensity:16});

// Candlepower is reduced for a nearby surface rather than clipping the material's
// outgoing radiance. Below the reference distance this offsets inverse-square
// growth. The host supplies one measured focus distance; this module raycasts none.
export function flashlightIntensityAtDistance(distance,intensity=FLASHLIGHT_PROFILE.intensity){
  const power=Number.isFinite(intensity)?clamp(intensity,.5,FLASHLIGHT_PROFILE.maxIntensity):FLASHLIGHT_PROFILE.intensity;
  if(!Number.isFinite(distance)||distance<0)return power;
  const ratio=Math.max(.01,distance)/FLASHLIGHT_PROFILE.nearDistance;
  return power*Math.min(1,ratio*ratio);
}

// Intersect only the near beam segment. Missing vertical bounds mean a full-height
// collision slab; supplying minY/maxY (or Box3 min/max) avoids dimming over props.
function focusBox(ox,oy,oz,dx,dy,dz,box,limit){
  const minX=box.minX??box.min?.x,maxX=box.maxX??box.max?.x,minZ=box.minZ??box.min?.z,maxZ=box.maxZ??box.max?.z;
  const minY=box.minY??box.min?.y??-Infinity,maxY=box.maxY??box.max?.y??Infinity;
  if(!Number.isFinite(minX)||!Number.isFinite(maxX)||!Number.isFinite(minZ)||!Number.isFinite(maxZ)||Number.isNaN(minY)||Number.isNaN(maxY)||minX>maxX||minY>maxY||minZ>maxZ)return Infinity;
  let near=0,far=limit;
  for(let axis=0;axis<3;axis++){
    const origin=axis===0?ox:axis===1?oy:oz,direction=axis===0?dx:axis===1?dy:dz;
    const low=axis===0?minX:axis===1?minY:minZ,high=axis===0?maxX:axis===1?maxY:maxZ;
    if(Math.abs(direction)<1e-9){if(origin<low||origin>high)return Infinity;continue;}
    let entry=(low-origin)/direction,exit=(high-origin)/direction;
    if(entry>exit){const swap=entry;entry=exit;exit=swap;}
    near=Math.max(near,entry);far=Math.min(far,exit);if(near>far)return Infinity;
  }
  return near;
}

/**
 * Allocation-free focus hint from existing world-space collision data.
 * Accepts Vector3 or three-number arrays. Actors are reusable world-space
 * {center|position, radius, visible?, disabled?} sphere records. No traversal,
 * matrix update, mesh raycast, or inferred distance to objects beside the beam.
 * Only hits within nearDistance are useful; clear/far/invalid input returns Infinity.
 */
export function estimateFocusDistance(position,direction,colliders,actors){
  const ox=position?.x??position?.[0],oy=position?.y??position?.[1],oz=position?.z??position?.[2];
  let dx=direction?.x??direction?.[0],dy=direction?.y??direction?.[1],dz=direction?.z??direction?.[2];
  if(!Number.isFinite(ox)||!Number.isFinite(oy)||!Number.isFinite(oz)||!Number.isFinite(dx)||!Number.isFinite(dy)||!Number.isFinite(dz))return Infinity;
  const length=Math.hypot(dx,dy,dz);if(length<1e-9)return Infinity;dx/=length;dy/=length;dz/=length;
  let nearest=Infinity;
  if(colliders)for(let i=0;i<colliders.length;i++){
    const box=colliders[i];if(!box||box.disabled||box.visible===false)continue;
    const distance=focusBox(ox,oy,oz,dx,dy,dz,box,Math.min(nearest,FLASHLIGHT_PROFILE.nearDistance));
    if(distance<nearest){nearest=distance;if(nearest<=.3)return .3;}
  }
  if(actors)for(let i=0;i<actors.length;i++){
    const actor=actors[i];if(!actor||actor.disabled||actor.visible===false||!Number.isFinite(actor.radius)||actor.radius<=0)continue;
    const center=actor.center??actor.position,cx=center?.x??center?.[0],cy=center?.y??center?.[1],cz=center?.z??center?.[2];
    if(!Number.isFinite(cx)||!Number.isFinite(cy)||!Number.isFinite(cz))continue;
    const x=cx-ox,y=cy-oy,z=cz-oz,along=x*dx+y*dy+z*dz,disc=actor.radius*actor.radius-(x*x+y*y+z*z-along*along);
    if(disc<0)continue;const root=Math.sqrt(disc);if(along+root<0)continue;
    const distance=Math.max(0,along-root);
    if(distance<nearest&&distance<=FLASHLIGHT_PROFILE.nearDistance){nearest=distance;if(nearest<=.3)return .3;}
  }
  return nearest;
}

// Technical light cookie: broad, low peak reflector, with a weak uneven spill.
// It modulates only the existing light; skin and cloth keep their own PBR response.
export function flashlightCookieIntensity(u,v){
  const x=(u-.512)*2,y=(v-.482)*2,rx=x*.96+y*.07,ry=y*1.08-x*.025,r2=rx*rx+ry*ry;
  const core=.36*Math.exp(-r2*2.4),spill=.24*Math.exp(-r2*.9);
  const uneven=1+.035*x-.025*y+.018*Math.sin(x*3.2+y*1.7);
  return clamp((core+spill)*uneven*(1-smooth(.65,1.08,Math.sqrt(r2))),0,.63);
}
function makeCookie(canvasFactory){
  const canvas=canvasFactory();canvas.width=canvas.height=128;
  const context=canvas.getContext('2d');if(!context)throw Error('Flashlight cookie requires a 2D canvas.');
  const texture=new CanvasTexture(canvas);texture.name='v70_flashlight_low_peak_reflector';texture.colorSpace=NoColorSpace;
  texture.minFilter=texture.magFilter=LinearFilter;texture.generateMipmaps=false;
  function paint(beam){
    const image=context.createImageData(128,128);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4,c=beam?Math.round(flashlightCookieIntensity((x+.5)/128,(y+.5)/128)*255):255;image.data[i]=image.data[i+1]=image.data[i+2]=c;image.data[i+3]=255;}
    context.putImageData(image,0,0);texture.needsUpdate=true;
  }
  paint(false);return {texture,paint};
}
function saveObject(object){return {parent:object.parent,position:object.position.clone(),quaternion:object.quaternion.clone(),scale:object.scale.clone(),matrixAutoUpdate:object.matrixAutoUpdate,matrixWorldAutoUpdate:object.matrixWorldAutoUpdate};}
function restoreObject(object,state){
  if(object.parent!==state.parent){object.removeFromParent();state.parent?.add(object);}
  object.position.copy(state.position);object.quaternion.copy(state.quaternion);object.scale.copy(state.scale);
  object.matrixAutoUpdate=state.matrixAutoUpdate;object.matrixWorldAutoUpdate=true;object.updateMatrix();object.updateMatrixWorld(true);object.matrixWorldAutoUpdate=state.matrixWorldAutoUpdate;
}

/** Borrow a pre-existing, scene-visible SpotLight before renderer.compileAsync; never create another light. */
export function createFlashlight({scene,camera,light,canvasFactory=()=>document.createElement('canvas'),intensity=FLASHLIGHT_PROFILE.intensity,distance=FLASHLIGHT_PROFILE.distance}={}){
  if(!scene||!camera||!light?.isSpotLight)throw Error('Flashlight requires the existing facility SpotLight, scene and camera.');
  const originalMap=light.map,originalTarget=light.target,cookie=makeCookie(canvasFactory);
  const neutralMap=originalMap||cookie.texture;
  // Keep NUM_SPOT_LIGHT_MAPS constant through F toggles and chapter changes.
  // The bundled r180 renderer updates cookie matrices without castShadow=true.
  light.map=neutralMap;
  const eye=new Vector3(),right=new Vector3(),up=new Vector3(),forward=new Vector3(),wantedPosition=new Vector3(),wantedDirection=new Vector3(),position=new Vector3(),direction=new Vector3(),targetPosition=new Vector3(),local=new Vector3(),rotation=new Quaternion();
  const beamColor=new Color('#ece9de');
  let active=false,enabled=false,disposed=false,snap=true,borrowed=null,updates=0,toggles=0,focusDistance=Infinity,adaptedIntensity=0;
  const outputIntensity=Number.isFinite(intensity)?clamp(intensity,.5,FLASHLIGHT_PROFILE.maxIntensity):FLASHLIGHT_PROFILE.intensity,outputDistance=Number.isFinite(distance)?clamp(distance,6,11.5):FLASHLIGHT_PROFILE.distance;
  const targetIntensity=()=>flashlightIntensityAtDistance(focusDistance,outputIntensity);
  function capture(){return {light:saveObject(light),target:saveObject(originalTarget),color:light.color.clone(),intensity:light.intensity,distance:light.distance,decay:light.decay,angle:light.angle,penumbra:light.penumbra,castShadow:light.castShadow,visible:light.visible};}
  function configure(){light.color.copy(beamColor);light.distance=outputDistance;light.decay=2;light.angle=FLASHLIGHT_PROFILE.angle;light.penumbra=FLASHLIGHT_PROFILE.penumbra;light.castShadow=false;light.map=cookie.texture;light.visible=true;light.matrixAutoUpdate=light.matrixWorldAutoUpdate=true;originalTarget.matrixAutoUpdate=originalTarget.matrixWorldAutoUpdate=true;adaptedIntensity=targetIntensity();light.intensity=enabled?adaptedIntensity:0;}
  function restore(){
    if(!borrowed)return;
    restoreObject(light,borrowed.light);light.target=originalTarget;restoreObject(originalTarget,borrowed.target);
    light.color.copy(borrowed.color);for(const key of ['intensity','distance','decay','angle','penumbra','castShadow','visible'])light[key]=borrowed[key];
    if(!originalMap)cookie.paint(false);light.map=neutralMap;borrowed=null;
  }
  function setActive(value){
    if(disposed)return false;const next=!!value;if(next===active)return active;
    if(next){borrowed=capture();scene.attach(light);if(!originalTarget.parent)scene.add(originalTarget);else scene.attach(originalTarget);cookie.paint(true);configure();snap=true;active=true;update(0);}
    else{active=false;restore();}return active;
  }
  function setEnabled(value){if(disposed)return false;enabled=!!value;if(active){adaptedIntensity=targetIntensity();light.intensity=enabled?adaptedIntensity:0;}return enabled;}
  function setFocusDistance(value){
    if(disposed)return null;
    focusDistance=Number.isFinite(value)&&value>=0?value:Infinity;
    // Dim before the next rendered frame. Recovery is slower and cannot pump
    // from a changing interaction target or an intermittent far miss.
    adaptedIntensity=Math.min(adaptedIntensity,targetIntensity());
    if(active)light.intensity=enabled?adaptedIntensity:0;
    return Number.isFinite(focusDistance)?focusDistance:null;
  }
  function update(dt){
    if(disposed||!active)return false;
    camera.updateWorldMatrix(true,false);camera.getWorldPosition(eye);camera.getWorldQuaternion(rotation);
    right.set(1,0,0).applyQuaternion(rotation);up.set(0,1,0).applyQuaternion(rotation);forward.set(0,0,-1).applyQuaternion(rotation);
    wantedPosition.copy(eye).addScaledVector(right,.22).addScaledVector(up,-.16).addScaledVector(forward,-.10);
    wantedDirection.copy(forward).addScaledVector(up,-.025).addScaledVector(right,.005).normalize();
    const step=clamp(Number(dt)||0,0,.1);
    if(snap){position.copy(wantedPosition);direction.copy(wantedDirection);snap=false;}
    else{position.lerp(wantedPosition,1-Math.exp(-24*step));direction.lerp(wantedDirection,1-Math.exp(-18*step)).normalize();}
    local.copy(position);if(light.parent)light.parent.worldToLocal(local);light.position.copy(local);light.updateMatrix();light.updateMatrixWorld(true);
    targetPosition.copy(position).addScaledVector(direction,8);local.copy(targetPosition);if(originalTarget.parent)originalTarget.parent.worldToLocal(local);
    originalTarget.position.copy(local);originalTarget.updateMatrix();originalTarget.updateMatrixWorld(true);
    // Intensity zero keeps the existing shader light pool stable when F is off.
    const target=targetIntensity();
    if(target<adaptedIntensity)adaptedIntensity=target;
    else adaptedIntensity+=(target-adaptedIntensity)*(1-Math.exp(-5*step));
    light.intensity=enabled?adaptedIntensity:0;updates++;return true;
  }
  return {
    get active(){return active;},get enabled(){return enabled;},setActive,setEnabled,setFocusDistance,
    toggle(){toggles++;return setEnabled(!enabled);},update,
    reset(){setActive(false);enabled=false;snap=true;focusDistance=Infinity;adaptedIntensity=outputIntensity;},
    dispose(){if(disposed)return;setActive(false);light.map=originalMap;cookie.texture.dispose();enabled=false;disposed=true;},
    get diagnostics(){return {active,enabled,disposed,reusesExistingLight:true,additionalLights:0,lightName:light.name,shadowCasting:active?light.castShadow:null,cookieSize:[128,128],cookieMode:active?'broad low-peak asymmetric reflector':originalMap?'original':'neutral white',cookieMapCountStable:true,intensity:active?light.intensity:0,maxIntensity:outputIntensity,focusDistance:Number.isFinite(focusDistance)?focusDistance:null,nearSurfaceGain:adaptedIntensity/outputIntensity,cookiePeak:.63,exposureModified:false,materialShaderModified:false,raycastsPerFrame:0,distance:outputDistance,updates,toggles,note:'Restricted spotlight flux, optional focus-distance dimming and one constant cookie sample. No exposure/material radiance clamp, extra light or realtime shadow pass. Performance and visual quality require actual browser measurement. Unshadowed light can spill through thin walls; zone visibility must occlude unrelated rooms.'};}
  };
}
