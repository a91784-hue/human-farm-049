import {CanvasTexture,LinearFilter,NoColorSpace,Vector3,Quaternion,Color} from 'room-module-2';

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const smooth=(a,b,value)=>{const t=clamp((value-a)/(b-a),0,1);return t*t*(3-2*t);};

// Technical light cookie, not a photographic image: a soft, slightly uneven reflector profile.
export function flashlightCookieIntensity(u,v){
  const x=(u-.515)*2,y=(v-.475)*2,rx=x*.98+y*.075,ry=y*1.1-x*.035,r2=rx*rx+ry*ry;
  const core=.76*Math.exp(-r2*4.2),spill=.24*Math.exp(-r2*1.15);
  const uneven=1+.055*x-.035*y+.025*Math.sin(x*3.2+y*1.7);
  return clamp((core+spill)*uneven*(1-smooth(.68,1.22,Math.sqrt(r2))),0,1);
}
function makeCookie(canvasFactory){
  const canvas=canvasFactory();canvas.width=canvas.height=128;
  const context=canvas.getContext('2d');if(!context)throw Error('Flashlight cookie requires a 2D canvas.');
  const texture=new CanvasTexture(canvas);texture.name='v40_flashlight_soft_reflector';texture.colorSpace=NoColorSpace;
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
export function createFlashlight({scene,camera,light,canvasFactory=()=>document.createElement('canvas'),intensity=54,distance=9.5}={}){
  if(!scene||!camera||!light?.isSpotLight)throw Error('Flashlight requires the existing facility SpotLight, scene and camera.');
  const originalMap=light.map,originalTarget=light.target,cookie=makeCookie(canvasFactory);
  const neutralMap=originalMap||cookie.texture;
  // Keep NUM_SPOT_LIGHT_MAPS constant through F toggles and chapter changes.
  // The bundled r180 renderer updates cookie matrices without castShadow=true.
  light.map=neutralMap;
  const eye=new Vector3(),right=new Vector3(),up=new Vector3(),forward=new Vector3(),wantedPosition=new Vector3(),wantedDirection=new Vector3(),position=new Vector3(),direction=new Vector3(),targetPosition=new Vector3(),local=new Vector3(),rotation=new Quaternion();
  const beamColor=new Color('#f3ead4');
  let active=false,enabled=false,disposed=false,snap=true,borrowed=null,updates=0,toggles=0;
  const outputIntensity=Number.isFinite(intensity)?clamp(intensity,20,130):75,outputDistance=Number.isFinite(distance)?clamp(distance,8,14):10.5;
  function capture(){return {light:saveObject(light),target:saveObject(originalTarget),color:light.color.clone(),intensity:light.intensity,distance:light.distance,decay:light.decay,angle:light.angle,penumbra:light.penumbra,castShadow:light.castShadow,visible:light.visible};}
  function configure(){light.color.copy(beamColor);light.distance=outputDistance;light.decay=2;light.angle=.48;light.penumbra=.86;light.castShadow=false;light.map=cookie.texture;light.visible=true;light.matrixAutoUpdate=light.matrixWorldAutoUpdate=true;originalTarget.matrixAutoUpdate=originalTarget.matrixWorldAutoUpdate=true;light.intensity=enabled?outputIntensity:0;}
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
  function setEnabled(value){if(disposed)return false;enabled=!!value;if(active)light.intensity=enabled?outputIntensity:0;return enabled;}
  function update(dt){
    if(disposed||!active)return false;
    camera.updateWorldMatrix(true,false);camera.getWorldPosition(eye);camera.getWorldQuaternion(rotation);
    right.set(1,0,0).applyQuaternion(rotation);up.set(0,1,0).applyQuaternion(rotation);forward.set(0,0,-1).applyQuaternion(rotation);
    wantedPosition.copy(eye).addScaledVector(right,.18).addScaledVector(up,-.15).addScaledVector(forward,.07);
    wantedDirection.copy(forward).addScaledVector(up,-.025).addScaledVector(right,.005).normalize();
    const step=clamp(Number(dt)||0,0,.1);
    if(snap){position.copy(wantedPosition);direction.copy(wantedDirection);snap=false;}
    else{position.lerp(wantedPosition,1-Math.exp(-24*step));direction.lerp(wantedDirection,1-Math.exp(-18*step)).normalize();}
    local.copy(position);if(light.parent)light.parent.worldToLocal(local);light.position.copy(local);light.updateMatrix();light.updateMatrixWorld(true);
    targetPosition.copy(position).addScaledVector(direction,8);local.copy(targetPosition);if(originalTarget.parent)originalTarget.parent.worldToLocal(local);
    originalTarget.position.copy(local);originalTarget.updateMatrix();originalTarget.updateMatrixWorld(true);
    // Intensity zero keeps the existing shader light pool stable when F is off.
    light.intensity=enabled?outputIntensity:0;updates++;return true;
  }
  return {
    get active(){return active;},get enabled(){return enabled;},setActive,setEnabled,
    toggle(){toggles++;return setEnabled(!enabled);},update,
    reset(){setActive(false);enabled=false;snap=true;},
    dispose(){if(disposed)return;setActive(false);light.map=originalMap;cookie.texture.dispose();enabled=false;disposed=true;},
    get diagnostics(){return {active,enabled,disposed,reusesExistingLight:true,additionalLights:0,lightName:light.name,shadowCasting:active?light.castShadow:null,cookieSize:[128,128],cookieMode:active?'soft asymmetric reflector':originalMap?'original':'neutral white',cookieMapCountStable:true,intensity:active?light.intensity:0,maxIntensity:outputIntensity,distance:outputDistance,updates,toggles,note:'No battery timer or realtime shadow pass. One constant spotlight cookie sample; performance and visual quality require actual browser measurement. Unshadowed light can spill through thin walls; zone visibility must occlude unrelated rooms.'};}
  };
}
