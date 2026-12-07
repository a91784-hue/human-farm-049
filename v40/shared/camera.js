import { MathUtils } from 'room-module-2';

export const CAMERA_DEFAULTS=Object.freeze({fov:56,comparisonFov:62,eyeHeight:1.6,sensitivity:.0017,maxPitch:1.35});

/** Small breathing response. Apply to the base pose once per frame; it never accumulates drift. */
export function createHorrorCameraMotion(camera,{fov=CAMERA_DEFAULTS.fov,reducedMotion=false,breathing=true}={}){
  let time=0,movement=0,targetFov=Number.isFinite(fov)?MathUtils.clamp(fov,54,70):CAMERA_DEFAULTS.fov,baseFov=targetFov,lastAppliedFov=targetFov,pulse=null;
  camera.fov=targetFov;camera.updateProjectionMatrix();
  return {
    get time(){return time;},
    setFov(value){if(Number.isFinite(value))targetFov=MathUtils.clamp(value,54,70);},
    setReducedMotion(value){reducedMotion=!!value;if(reducedMotion)pulse=null;},
    setBreathing(value){breathing=!!value;if(!breathing)pulse=null;},
    focusPulse(options={}){
      if(reducedMotion||!breathing)return false;
      const value=typeof options==='number'?{degrees:options}:options||{};
      pulse={elapsed:0,degrees:MathUtils.clamp(Number.isFinite(value.degrees)?value.degrees:1.2,0,1.2),duration:MathUtils.clamp(Number.isFinite(value.duration)?value.duration:1.4,.4,1.4)};
      return true;
    },
    reset(){time=0;movement=0;pulse=null;baseFov=lastAppliedFov=targetFov;camera.fov=targetFov;camera.updateProjectionMatrix();},
    update(dt,{yaw,pitch,eyeY,moving=false,enabled=true}={}){
      const step=MathUtils.clamp(Number(dt)||0,0,.1);time+=step;movement=MathUtils.damp(movement,moving?1:0,6,step);
      const amount=enabled&&!reducedMotion&&breathing?1:0;
      const breath=Math.sin(time*1.53),irregular=Math.sin(time*.71+1.3);
      const sway=amount*(breath*.0011+irregular*.00035)*(1-.25*movement);
      if(Number.isFinite(eyeY))camera.position.y=MathUtils.damp(camera.position.y,eyeY,12,step)+amount*breath*.00022;
      camera.rotation.set((pitch||0)+sway,(yaw||0)+amount*Math.sin(time*.83)*.0004,amount*Math.sin(time*.61)*.0002,'YXZ');
      // Developer comparison controls may set camera.fov directly after setFov().
      if(Math.abs(camera.fov-lastAppliedFov)>.00001){baseFov=camera.fov;pulse=null;}
      baseFov=MathUtils.damp(baseFov,targetFov,8,step);
      let focus=0;
      if(pulse&&amount){pulse.elapsed+=step;const t=Math.min(1,pulse.elapsed/pulse.duration);focus=pulse.degrees*Math.sin(Math.PI*t)**2;if(t>=1)pulse=null;}else if(!amount)pulse=null;
      const nextFov=baseFov-focus;
      if(Math.abs(camera.fov-nextFov)>.00001){camera.fov=nextFov;camera.updateProjectionMatrix();}lastAppliedFov=camera.fov;
    },
    describe(){return {fov:targetFov,reducedMotion,breathing,focusPulseActive:!!pulse,maximumFocusDegrees:1.2,focusDurationSeconds:1.4,maximumPitchBreathDegrees:.083,rollDegrees:.011,note:'Restrained single focus pulse; no walk bob, lens distortion or VHS jitter.'};}
  };
}
