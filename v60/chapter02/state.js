/** Spatial story with deliberate observation and simple, physical interactions. */
export const CORRIDOR_CHECKPOINTS = Object.freeze([
  'corridor-enter','door048-silent','cctv-seen','adult-seen','corridor-blackout','control-open','chapter02-complete',
]);
export const CORRIDOR_TIMINGS = Object.freeze({
  discovery:2.2,knockBeforeHelp:1.5,minimumHelp:1.2,doorLook:1,
  silenceBeforeCoo:1.5,cooBeforeCCTV:1.8,cameraTurn:2.8,cameraLook:.8,
  adultLook:.65,adultApproach:.35,adultHold:1.5,slamBeforeBlackout:.35,blackout:1.65,
});
const anchors={door048:[-1.06,-4.15],cctv:[-.86,-9.15],adult:[0,-8.8],control:[0,-15.2]};
const reached=(value,limit)=>value+1e-8>=limit;
const poseValid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);

export function createCorridorState(){
  let stage,elapsed,stageTime,paused,complete,checkpoint,canOpenControl,lastPosition;
  let seen048,near048,seen047,nearCCTV,doorAttempt,doorLook,cameraLook,adultLook,approachLook;
  const fired=new Set();
  const distance=anchor=>lastPosition?Math.hypot(lastPosition[0]-anchor[0],lastPosition[2]-anchor[1]):Infinity;
  function transition(next){stage=next;stageTime=0;}
  function emit(name,events){if(!fired.has(name)){fired.add(name);events.push(name);}}
  function reset(){
    stage='approach';elapsed=stageTime=0;paused=complete=canOpenControl=false;checkpoint=null;lastPosition=null;
    seen048=near048=seen047=nearCCTV=doorAttempt=false;doorLook=cameraLook=adultLook=approachLook=0;fired.clear();
  }
  function restore(value){
    reset();checkpoint=CORRIDOR_CHECKPOINTS.includes(value)?value:'corridor-enter';
    const index=CORRIDOR_CHECKPOINTS.indexOf(checkpoint);
    fired.add('corridor-entered');transition('discovery');
    if(index>=1){
      seen048=near048=doorAttempt=true;
      for(const name of ['door048-discovered','door048-knock','door048-help','door048-help-stop'])fired.add(name);
      transition('door048-silent');
    }
    if(index>=2){
      seen047=nearCCTV=true;
      for(const name of ['door048-coo','door047-discovered','cctv-track','cctv-settled'])fired.add(name);
      // The nearby bird still draws attention after resuming this checkpoint.
      transition('cctv-seen');
    }
    if(index>=3){fired.add('adult-appeared');fired.add('adult-observed');transition('adult-watching');}
    if(index>=4){
      for(const name of ['adult-retreat','rear-door-slam','corridor-blackout','blackout-step-2','blackout-step-3','corridor-power-return','control-ready'])fired.add(name);
      canOpenControl=true;transition('control-ready');
    }
    if(index>=5){fired.add('control-unlock');transition('control-opening');}
    if(index>=6){complete=true;fired.add('control-entered');fired.add('chapter02-complete');transition('complete');}
    return checkpoint;
  }
  reset();
  return {
    get stage(){return stage;},get elapsed(){return elapsed;},get stageTime(){return stageTime;},
    get checkpoint(){return checkpoint;},get canOpenControl(){return canOpenControl;},get complete(){return complete;},get paused(){return paused;},
    start:reset,restore,setPaused(value){paused=!!value;},
    interact(target){
      const events=[];if(paused||complete||!lastPosition)return events;
      if(target==='door048'&&distance(anchors.door048)<=1.8&&['discovery','door048-knocking','door048-help'].includes(stage)){
        doorAttempt=true;seen048=true;emit('door048-attempt',events);
      }
      // The control-room handle is a physical exit, not a checklist reward.
      // A player who passed 048 or restored beside the exit can still choose it.
      // The host cancels pending help/visual cues on the shortcut event; ordinary
      // investigation retains the full sequence and reaches control-ready first.
      const nearControl=distance(anchors.control)<=2&&lastPosition[1]>=.4&&lastPosition[1]<=2.3;
      if(target==='control-door'&&stage!=='approach'&&stage!=='control-opening'&&nearControl){
        if(stage!=='control-ready')emit('control-route-shortcut',events);
        canOpenControl=true;checkpoint='control-open';transition('control-opening');emit('control-unlock',events);
      }
      return events;
    },
    update(dt,input={}){
      const events=[];if(paused||complete||!Number.isFinite(dt)||dt<=0)return events;
      if(!poseValid(input?.position)){lastPosition=null;return events;}
      const [x,,z]=input.position;
      const inCorridor=Math.abs(x)<=1.35&&z<=-.75&&z>=-15.7;
      const inAlcove=x>=1.1&&x<=2.25&&z>=-10.8&&z<=-9.2;
      const inControl=Math.abs(x)<=2.25&&z<-15.65&&z>=-20.5;
      if(!inCorridor&&!inAlcove&&!inControl){lastPosition=null;return events;}
      lastPosition=[...input.position];dt=Math.min(dt,.1);elapsed+=dt;stageTime+=dt;
      seen048 ||= z<=-2.65||(input.lookingAt048===true&&distance(anchors.door048)<5);
      near048=distance(anchors.door048)<=1.35;
      seen047 ||= z<=-6.65||input.lookingAt047===true;
      // Capture real bounded encounters even while the help/coo sequence is
      // still playing. A fast normal walk must not require retracing steps.
      const inCameraRange=distance(anchors.cctv)<4;nearCCTV ||= inCameraRange;
      if(inCameraRange)cameraLook=Math.min(CORRIDOR_TIMINGS.cameraLook,cameraLook+dt);
      const adultDistance=distance(anchors.adult);
      if(adultDistance<3.6&&(input.lookingAtAdult===true||Math.abs(x)<=.85))adultLook=Math.min(CORRIDOR_TIMINGS.adultLook,adultLook+dt);
      const passedAdult=z<anchors.adult[1]-.35&&adultDistance<5.2;
      if(adultDistance<=2.15||passedAdult)approachLook=Math.min(CORRIDOR_TIMINGS.adultApproach,approachLook+dt);
      switch(stage){
        case 'approach':checkpoint='corridor-enter';transition('discovery');emit('corridor-entered',events);break;
        case 'discovery':
          if(seen048&&reached(stageTime,CORRIDOR_TIMINGS.discovery)){
            transition('door048-knocking');emit('door048-discovered',events);emit('door048-knock',events);
          }break;
        case 'door048-knocking':
          if(reached(stageTime,CORRIDOR_TIMINGS.knockBeforeHelp)){transition('door048-help');emit('door048-help',events);}break;
        case 'door048-help':
          if(!reached(doorLook,CORRIDOR_TIMINGS.doorLook))doorLook=near048&&input.lookingAt048===true?doorLook+dt:0;
          // A physical handle attempt is the clear player action; merely aiming
          // at the door does not replace it.
          if(doorAttempt&&reached(stageTime,CORRIDOR_TIMINGS.minimumHelp)){
            checkpoint='door048-silent';transition('door048-silent');emit('door048-help-stop',events);
          }break;
        case 'door048-silent':
          if(reached(stageTime,CORRIDOR_TIMINGS.silenceBeforeCoo)){transition('after048');emit('door048-coo',events);}break;
        case 'after048':
          if(seen047)emit('door047-discovered',events);
          if(seen047&&nearCCTV&&reached(stageTime,CORRIDOR_TIMINGS.cooBeforeCCTV)){transition('cctv-tracking');emit('cctv-track',events);}break;
        case 'cctv-tracking':
          // Nearby presence was credited while crossing its real coverage.
          if(reached(cameraLook,CORRIDOR_TIMINGS.cameraLook)&&reached(stageTime,CORRIDOR_TIMINGS.cameraTurn)){
            checkpoint='cctv-seen';transition('cctv-seen');emit('cctv-settled',events);
          }break;
        case 'cctv-seen':
          emit('adult-appeared',events);
          // A close passage remains credited while earlier cues finish.
          if(reached(adultLook,CORRIDOR_TIMINGS.adultLook)){
            checkpoint='adult-seen';transition('adult-watching');emit('adult-observed',events);
          }break;
        case 'adult-watching':
          if(reached(approachLook,CORRIDOR_TIMINGS.adultApproach)&&reached(stageTime,CORRIDOR_TIMINGS.adultHold)){transition('adult-retreating');emit('adult-retreat',events);}break;
        case 'adult-retreating':
          if(input.adultRetreated===true){transition('rear-slam');emit('rear-door-slam',events);}break;
        case 'rear-slam':
          if(reached(stageTime,CORRIDOR_TIMINGS.slamBeforeBlackout)){transition('blackout');emit('corridor-blackout',events);}break;
        case 'blackout':
          if(reached(stageTime,.45))emit('blackout-step-2',events);
          if(reached(stageTime,.95))emit('blackout-step-3',events);
          if(reached(stageTime,CORRIDOR_TIMINGS.blackout)){
            checkpoint='corridor-blackout';canOpenControl=true;transition('control-ready');emit('corridor-power-return',events);emit('control-ready',events);
          }break;
        case 'control-ready':break; // The unlocked handle still needs a real E press.
        case 'control-opening':
          if(input.controlDoorOpen===true&&inControl){
            complete=true;checkpoint='chapter02-complete';transition('complete');emit('control-entered',events);emit('chapter02-complete',events);
          }break;
      }
      return events;
    },
  };
}
