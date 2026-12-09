// A short, readable containment sweep. This is line-of-sight exposure, never a
// timer for being in darkness. It does not move the player or own checkpoints.
export const CONTAINMENT_SOURCE=Object.freeze([.68,2.5,-47.6]);
export const CONTAINMENT_SHIELD=Object.freeze({minX:.12,maxX:.76,minY:-.13,maxY:1.95,minZ:-44.12,maxZ:-43.97});
export const CONTAINMENT_ZONE=Object.freeze({minX:-.78,maxX:.78,minZ:-46.9,maxZ:-41.8});
export const CONTAINMENT_LEVER=Object.freeze([.67,1.06,-44.8]);
export const CONTAINMENT_TIMINGS=Object.freeze({grace:3,scan:8,turnAway:3,lock:5.5,warning:1.2,clearRate:.65});
const valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

/** Segment/slab test includes the real shield's vertical extent. */
export function segmentIntersectsShield(from,to,box=CONTAINMENT_SHIELD){
  if(!valid(from)||!valid(to))return false;
  let enter=0,leave=1;
  for(const [axis,min,max]of [[0,box.minX,box.maxX],[1,box.minY,box.maxY],[2,box.minZ,box.maxZ]]){
    const delta=to[axis]-from[axis];
    if(Math.abs(delta)<1e-9){if(from[axis]<min||from[axis]>max)return false;continue;}
    let a=(min-from[axis])/delta,b=(max-from[axis])/delta;if(a>b)[a,b]=[b,a];
    enter=Math.max(enter,a);leave=Math.min(leave,b);if(leave<enter)return false;
  }
  return leave>=0&&enter<=1;
}

export function isContainmentVisible(position){
  if(!valid(position))return false;
  const [x,y,z]=position,b=CONTAINMENT_ZONE;
  if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ||y<.35||y>2.1)return false;
  return !segmentIntersectsShield(CONTAINMENT_SOURCE,position);
}

export function createContainmentThreat({graceSeconds=CONTAINMENT_TIMINGS.grace}={}){
  const initialGrace=Number.isFinite(graceSeconds)?clamp(graceSeconds,0,6):CONTAINMENT_TIMINGS.grace;
  let time=0,grace=initialGrace,armed=false,disabled=false,failed=false;
  let exposure=0,sightTime=0,lastVisible=false,lastBeam=false,warned=false,lastWarning=-Infinity;
  let sensorPhase='inactive',phaseTime=0,beamActive=false,safe=true;
  function reset({graceSeconds=initialGrace}={}){
    grace=Number.isFinite(graceSeconds)?clamp(graceSeconds,0,6):initialGrace;
    time=exposure=sightTime=phaseTime=0;armed=disabled=failed=lastVisible=lastBeam=warned=beamActive=false;
    sensorPhase='inactive';safe=true;lastWarning=-Infinity;
  }
  function framePhase(){
    if(time<grace){sensorPhase='arming';phaseTime=time;beamActive=false;return;}
    const cycle=(time-grace)%(CONTAINMENT_TIMINGS.scan+CONTAINMENT_TIMINGS.turnAway);
    beamActive=cycle<CONTAINMENT_TIMINGS.scan;
    sensorPhase=beamActive?'scanning':'turned-away';phaseTime=beamActive?cycle:cycle-CONTAINMENT_TIMINGS.scan;
  }
  function diagnostics(){return {active:armed&&!disabled,elapsed:time,exposure,warning:beamActive&&lastVisible&&sightTime>=CONTAINMENT_TIMINGS.warning,
    failed,sensorPhase,beamActive,safe,phaseTime,continuousExposureSeconds:sightTime,graceSeconds:grace,
    source:[...CONTAINMENT_SOURCE],shield:{...CONTAINMENT_SHIELD},zone:{...CONTAINMENT_ZONE},
    failAfterContinuousSeconds:CONTAINMENT_TIMINGS.lock,offIntervalSeconds:CONTAINMENT_TIMINGS.turnAway,
    retryCheckpoint:'farm-blackout',retryPosition:[0,1.47,-43],extraLights:0};}
  return {
    get exposure(){return exposure;},get warning(){return beamActive&&lastVisible&&sightTime>=CONTAINMENT_TIMINGS.warning;},
    get failed(){return failed;},get sensorPhase(){return sensorPhase;},get beamActive(){return beamActive;},
    get safe(){return safe;},get phaseTime(){return phaseTime;},get diagnostics(){return diagnostics();},
    canReachLever(position){return valid(position)&&!segmentIntersectsShield(position,CONTAINMENT_LEVER);},
    reset,
    update(dt,{position,active=false,leverUsed=false,paused=false}={}){
      const events=[];
      // The manual disconnect wins even in the frame in which a lock would
      // complete. Lever use is explicit player agency, not a timing race.
      if(leverUsed){
        if(!disabled)events.push('sensor-disabled');disabled=true;armed=false;beamActive=false;safe=true;
        sensorPhase='disabled';exposure=sightTime=0;lastVisible=lastBeam=false;return events;
      }
      if(paused||disabled||failed||!Number.isFinite(dt)||dt<=0)return events;
      if(!active){if(armed)reset();return events;}
      if(!valid(position))return events;
      if(!armed){armed=true;events.push('threat-armed');}
      // Match the game clock's bounded delta. An OS stall cannot complete a
      // lock before the player gets another rendered opportunity to react.
      const step=Math.min(dt,.1);time+=step;framePhase();
      if(beamActive!==lastBeam){events.push(beamActive?'scan-on':'scan-off');lastBeam=beamActive;}
      const visible=beamActive&&isContainmentVisible(position);safe=!visible;
      if(visible){
        if(!lastVisible){sightTime=exposure=0;warned=false;events.push('exposure-start');}
        sightTime+=step;exposure=clamp(sightTime/CONTAINMENT_TIMINGS.lock,0,1);
        if(!warned&&sightTime+1e-8>=CONTAINMENT_TIMINGS.warning){
          warned=true;if(time-lastWarning>=4){lastWarning=time;events.push('exposure-warning');}
        }
        if(sightTime+1e-8>=CONTAINMENT_TIMINGS.lock){failed=true;exposure=1;sensorPhase='caught';events.push('containment-failed');}
      }else{
        if(lastVisible)events.push('exposure-cleared');
        sightTime=0;warned=false;exposure=Math.max(0,exposure-step*CONTAINMENT_TIMINGS.clearRate);
      }
      lastVisible=visible;return events;
    },
  };
}
