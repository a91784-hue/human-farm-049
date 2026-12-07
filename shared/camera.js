import { MathUtils } from 'room-module-2';

export const CAMERA_DEFAULTS=Object.freeze({fov:58,comparisonFov:62,eyeHeight:1.6,sensitivity:.0017,maxPitch:1.35});

/** Small breathing response. Apply to the base pose once per frame; it never accumulates drift. */
export function createHorrorCameraMotion(camera,{fov=CAMERA_DEFAULTS.fov,reducedMotion=false}={}){
  let time=0,movement=0,targetFov=fov;
  camera.fov=fov;camera.updateProjectionMatrix();
  return {
    get time(){return time;},
    setFov(value){if(Number.isFinite(value))targetFov=MathUtils.clamp(value,54,70);},
    setReducedMotion(value){reducedMotion=!!value;},
    reset(){time=0;movement=0;},
    update(dt,{yaw,pitch,eyeY,moving=false,enabled=true}={}){
      const step=MathUtils.clamp(Number(dt)||0,0,.1);time+=step;movement=MathUtils.damp(movement,moving?1:0,6,step);
      const amount=enabled&&!reducedMotion?1:0;
      const breath=Math.sin(time*1.53),irregular=Math.sin(time*.71+1.3);
      const sway=amount*(breath*.0011+irregular*.00035)*(1-.25*movement);
      if(Number.isFinite(eyeY))camera.position.y=MathUtils.damp(camera.position.y,eyeY,12,step)+amount*breath*.00022;
      camera.rotation.set((pitch||0)+sway,(yaw||0)+amount*Math.sin(time*.83)*.0004,amount*Math.sin(time*.61)*.0002,'YXZ');
      if(Math.abs(camera.fov-targetFov)>.001){camera.fov=MathUtils.damp(camera.fov,targetFov,8,step);camera.updateProjectionMatrix();}
    },
    describe(){return {fov:targetFov,reducedMotion,maximumPitchBreathDegrees:.083,rollDegrees:.011,note:'No walk bob, zoom pulse, lens distortion or VHS jitter.'};}
  };
}
