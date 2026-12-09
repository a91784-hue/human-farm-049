/** Main-route progression; optional observation adds story without gating escape. */
export const FARM_CHECKPOINTS=Object.freeze([
  'farm-threshold','farm-revealed','feeding-complete','farm-blackout','escape-open','chapter04-complete',
]);
export const FARM_TIMINGS=Object.freeze({identify:.55,inspect:.9,feeding:8,routeStart:.35,barrierClose:1.15,emergencyPower:.35});
export const FARM_ANCHORS=Object.freeze({
  revealDoor:[0,1,-25.65],cell049:[-5.6,1.25,-30.4],feedingPanel:[-4.9,1.02,-31.55],
  conditionWindow:[-5.6,1.25,-34],securityCamera:[.8,2.5,-39.2],lever:[.67,1.06,-44.8],exit:[11.7,1.1,-49],
});
const validPose=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const reached=(value,target)=>value+1e-8>=target;

export function createFarmState(){
  let stage,elapsed,stageTime,paused,complete,checkpoint,lastPosition;
  let revealRequested,revealed,feedingStarted,feedingComplete,barrierClosed,blackout,escapeOpen,identified049;
  let identifyTime,inspectTime,routeFeedTime,feedingZoneReached,securityZoneReached,feedingTrigger;
  const fired=new Set();
  function transition(next){stage=next;stageTime=0;}
  function emit(name,events){if(!fired.has(name)){fired.add(name);events.push(name);}}
  function distance(name){const a=FARM_ANCHORS[name];return lastPosition?Math.hypot(lastPosition[0]-a[0],lastPosition[2]-a[2]):Infinity;}
  function reset(){
    stage='approach';elapsed=stageTime=identifyTime=inspectTime=routeFeedTime=0;feedingZoneReached=securityZoneReached=false;feedingTrigger=null;paused=complete=false;checkpoint=null;lastPosition=null;
    revealRequested=revealed=feedingStarted=feedingComplete=barrierClosed=blackout=escapeOpen=identified049=false;fired.clear();
  }
  function startFeeding(events,manual,source=manual?'panel':'observation'){
    feedingStarted=true;feedingTrigger=source;transition('feeding');emit(manual?'feeding-panel-inspected':source==='route'?'feeding-route-entered':'feeding-observed',events);emit('feeding-start',events);
  }
  function restore(value){
    reset();checkpoint=FARM_CHECKPOINTS.includes(value)?value:'farm-threshold';
    const index=FARM_CHECKPOINTS.indexOf(checkpoint);transition('threshold');fired.add('farm-threshold');
    if(index>=1){revealRequested=revealed=true;transition('explore');fired.add('reveal-door-open');fired.add('farm-revealed');}
    if(index>=2){
      feedingStarted=feedingComplete=feedingZoneReached=true;feedingTrigger='checkpoint';transition('security-watch');
      for(const e of ['feeding-start','feeding-midpoint','feeding-complete','conditioning-cue'])fired.add(e);
    }
    if(index>=3){
      barrierClosed=blackout=securityZoneReached=true;transition('blackout');
      for(const e of ['security-detected','rear-barrier-close','farm-blackout'])fired.add(e);
    }
    if(index>=4){escapeOpen=true;transition('escape');fired.add('emergency-power');fired.add('escape-gate-open');}
    if(index>=5){complete=true;transition('complete');fired.add('stair-entered');fired.add('chapter04-complete');}
    return checkpoint;
  }
  reset();
  return {
    get stage(){return stage;},get elapsed(){return elapsed;},get stageTime(){return stageTime;},get paused(){return paused;},get complete(){return complete;},get checkpoint(){return checkpoint;},
    get revealRequested(){return revealRequested;},get revealed(){return revealed;},get feedingStarted(){return feedingStarted;},get feedingComplete(){return feedingComplete;},
    get barrierClosed(){return barrierClosed;},get blackout(){return blackout;},get escapeOpen(){return escapeOpen;},get identified049(){return identified049;},
    get diagnostics(){return {stage,checkpoint,revealed,feedingStarted,feedingComplete,feedingTrigger,feedingZoneReached,securityZoneReached,barrierClosed,blackout,escapeOpen,complete};},
    get canUseLever(){return !paused&&!complete&&blackout&&!escapeOpen;},
    // Containment line of sight is owned by the separate threat controller.
    get hazardEnabled(){return blackout&&!escapeOpen&&!complete;},
    get restoreFlags(){return {revealDoorOpen:revealRequested,feedingComplete,barrierClosed,blackout,exitGateOpen:escapeOpen};},
    get availableActions(){
      if(paused||complete)return [];
      if(stage==='threshold')return ['reveal-door'];
      if(stage==='explore')return ['feeding-apparatus','cell049'];
      if(blackout&&!escapeOpen)return ['emergency-lever'];
      return [];
    },
    start:reset,restore,setPaused(value){paused=!!value;},
    interact(target){
      const events=[];if(paused||complete||!lastPosition)return events;
      if(target==='reveal-door'&&stage==='threshold'&&distance('revealDoor')<=1.8){
        revealRequested=true;transition('opening');emit('reveal-door-open',events);
      }
      if(target==='cell049'&&revealed&&distance('cell049')<=2.2){identified049=true;emit('cell049-observed',events);}
      if(target==='feeding-apparatus'&&stage==='explore'&&distance('feedingPanel')<=1.8)startFeeding(events,true);
      if(target==='emergency-lever'&&blackout&&!escapeOpen&&distance('lever')<=1.8){
        escapeOpen=true;checkpoint='escape-open';transition('escape');emit('escape-gate-open',events);
      }
      return events;
    },
    update(dt,input={}){
      const events=[];if(paused||complete||!Number.isFinite(dt)||dt<=0||!validPose(input?.position))return events;
      const [x,,z]=input.position;
      const threshold=Math.abs(x)<=1.2&&z>=-26.6&&z<=-23.9;
      const catwalk=Math.abs(x)<=1.2&&z>=-49.8&&z<=-25.8;
      const spur=x>=-6.15&&x<=1.1&&((z>=-31.2&&z<=-29.6)||(z>=-34.8&&z<=-33.2));
      const gallery=x>=-6.15&&x<=-3.9&&z>=-35.9&&z<=-28.4;
      const escape=x>=-1.1&&x<=14&&z>=-50.2&&z<=-47.8;
      if(!threshold&&!catwalk&&!spur&&!gallery&&!escape){lastPosition=null;return events;}
      lastPosition=[...input.position];dt=Math.min(dt,.1);elapsed+=dt;stageTime+=dt;
      // The gallery is optional. Credit the actual central route and keep that
      // credit across timed cues so a player already on the east exit branch
      // never has to walk back to a vanished trigger volume.
      if(revealed){
        feedingZoneReached ||= (catwalk&&z<=-30)||gallery||(spur&&x<=-2)||escape;
        securityZoneReached ||= (catwalk&&z<-37.7)||escape||(input.cctvDetected===true&&distance('securityCamera')<=5);
      }

      if(revealed&&!identified049){
        identifyTime=input.lookingAt049===true&&distance('cell049')<=2.4?identifyTime+dt:0;
        if(reached(identifyTime,FARM_TIMINGS.identify)){identified049=true;emit('cell049-observed',events);}
      }
      if(feedingComplete&&input.lookingAtConditioning===true&&distance('conditionWindow')<=2.4)emit('conditioning-observed',events);
      if(blackout&&input.flashlightOn===true)emit('flashlight-used',events);
      switch(stage){
        case 'approach':checkpoint='farm-threshold';transition('threshold');emit('farm-threshold',events);break;
        case 'threshold':break;
        case 'opening':
          if(input.revealDoorOpen===true&&z<-26.4){revealed=true;checkpoint='farm-revealed';transition('explore');emit('farm-revealed',events);}break;
        case 'explore':{
          const atGlass=distance('cell049')<=2.2||distance('feedingPanel')<=2;
          const observingApparatus=atGlass&&(input.lookingAtFeeding===true||input.lookingAtGlass===true);
          const observingResident=distance('conditionWindow')<=2.4&&input.lookingAtConditioning===true;
          inspectTime=observingApparatus||observingResident?inspectTime+dt:0;
          routeFeedTime=feedingZoneReached?routeFeedTime+dt:0;
          if(reached(inspectTime,FARM_TIMINGS.inspect))startFeeding(events,false);
          else if(reached(routeFeedTime,FARM_TIMINGS.routeStart))startFeeding(events,false,'route');
          break;
        }
        case 'feeding':
          if(reached(stageTime,4))emit('feeding-midpoint',events);
          if(reached(stageTime,FARM_TIMINGS.feeding)){
            feedingComplete=true;checkpoint='feeding-complete';transition('security-watch');emit('feeding-complete',events);emit('conditioning-cue',events);
          }break;
        case 'security-watch':
          // The actual route enters the CCTV cone; no precise aiming test is
          // required. Containment starts later, beyond the rear barrier.
          if(securityZoneReached){
            transition('detected');emit('security-detected',events);
          }break;
        case 'detected':
          // This barrier is behind the player, never across their body.
          if(z<-42&&(catwalk||escape)){barrierClosed=true;transition('barrier-closing');emit('rear-barrier-close',events);}break;
        case 'barrier-closing':
          if(reached(stageTime,FARM_TIMINGS.barrierClose)){
            blackout=true;checkpoint='farm-blackout';transition('blackout');emit('farm-blackout',events);
          }break;
        case 'blackout':
          if(reached(stageTime,FARM_TIMINGS.emergencyPower))emit('emergency-power',events);
          break;
        case 'escape':
          if(input.exitGateOpen===true&&x>10.7&&z>=-50&&z<=-48)emit('stair-entered',events);
          if(input.exitGateOpen===true&&x>12.2&&z>=-50&&z<=-48){
            complete=true;checkpoint='chapter04-complete';transition('complete');emit('chapter04-complete',events);
          }break;
      }
      return events;
    },
  };
}
