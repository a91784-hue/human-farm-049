/** Final chapter progression. Rendering, media and voices remain host-owned. */
export const FINAL_CHECKPOINTS=Object.freeze([
  'final-stairs','street-enter','street-observed','ending-start','chapter05-complete',
]);
export const FINAL_TIMINGS=Object.freeze({relief:.45,settle:2.5,gaze:.75,approach:1.2,farRoute:2.5,silence:2.2,ending:4.8});
export const FINAL_ANCHORS=Object.freeze({
  entry:[12.35,1.47,-49],exitDoor:[23.8,4.57,-49],nearBird:[31.4,4.65,-47.48],
  flock:[37,9,-49],streetEnd:[41.8,5.07,-49],
});
export const FINAL_RESTORE_POSES=Object.freeze({
  'final-stairs':Object.freeze({position:[12.6,1.47,-49],target:[18,3,-49]}),
  'street-enter':Object.freeze({position:[25,5.07,-49],target:[33,5.1,-49]}),
  'street-observed':Object.freeze({position:[30.2,5.07,-49],target:[31.4,4.89,-47.48]}),
  'ending-start':Object.freeze({position:[32,5.07,-49],target:[37,9,-49]}),
  'chapter05-complete':Object.freeze({position:[32,5.07,-49],target:[37,9,-49]}),
});
const validPose=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const reached=(value,target)=>value+1e-8>=target;
const horizontalDistance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const inRoute=([x,y,z])=>x>=12.2&&x<=43.5&&y>=1.1&&y<=5.6&&z>=-51.25&&z<=-46.95;

export function createFinalChapterState(){
  let stage,elapsed,stageTime,paused,complete,checkpoint,lastPosition;
  let doorRequested,streetEntered,attentionStarted,citySilent,endingRequested,endingFinished;
  let noticeTime,approachTime,farRouteTime;
  const fired=new Set();
  const transition=next=>{stage=next;stageTime=0;};
  const emit=(name,events)=>{if(!fired.has(name)){fired.add(name);events.push(name);}};
  function reset(){
    stage='stairs';elapsed=stageTime=noticeTime=approachTime=farRouteTime=0;
    paused=complete=doorRequested=streetEntered=attentionStarted=citySilent=endingRequested=endingFinished=false;
    checkpoint='final-stairs';lastPosition=null;fired.clear();
  }
  function finish(){const events=[];complete=true;checkpoint='chapter05-complete';transition('complete');emit('chapter05-complete',events);return events;}
  function requestEnding(events){endingRequested=true;checkpoint='ending-start';transition('ending');emit('ending-request',events);}
  function restore(value){
    reset();checkpoint=FINAL_CHECKPOINTS.includes(value)?value:'final-stairs';
    const index=FINAL_CHECKPOINTS.indexOf(checkpoint);fired.add('final-stairs');
    if(index>=1){doorRequested=streetEntered=true;transition('street');for(const event of ['surface-door-open','street-entered','relief'])fired.add(event);}
    if(index>=2){attentionStarted=true;transition('attention');fired.add('pigeons-noticed');fired.add('pigeons-attention');}
    if(index>=3){citySilent=true;transition('ending-ready');fired.add('city-silence');}
    if(index>=4){complete=endingRequested=endingFinished=true;transition('complete');fired.add('ending-request');fired.add('chapter05-complete');}
    return checkpoint;
  }
  reset();
  return {
    get stage(){return stage;},get elapsed(){return elapsed;},get stageTime(){return stageTime;},
    get paused(){return paused;},get complete(){return complete;},get checkpoint(){return checkpoint;},
    get doorRequested(){return doorRequested;},get streetEntered(){return streetEntered;},
    get attentionStarted(){return attentionStarted;},get citySilent(){return citySilent;},get endingRequested(){return endingRequested;},
    get canMove(){return !paused&&!complete&&!['ending','ending-ready'].includes(stage);},
    get availableActions(){return !paused&&!complete&&stage==='stairs'?['surface-door']:[];},
    get restoreFlags(){return {exitDoorOpen:doorRequested,streetEntered,attentionStarted,citySilent,endingActive:['ending','ending-ready'].includes(stage),complete};},
    get diagnostics(){return {stage,elapsed,stageTime,checkpoint,doorRequested,streetEntered,attentionStarted,citySilent,endingRequested,complete,noticeTime,approachTime,farRouteTime};},
    start:reset,restore,setPaused(value){paused=!!value;},
    interact(target){
      const events=[];if(paused||complete||!lastPosition)return events;
      if(target==='surface-door'&&stage==='stairs'&&lastPosition[0]<=23.95&&lastPosition[1]>=4.5&&horizontalDistance(lastPosition,FINAL_ANCHORS.exitDoor)<=1.8){
        doorRequested=true;transition('opening');emit('surface-door-open',events);
      }
      return events;
    },
    finishEnding(){
      if(!endingRequested||stage!=='ending'||complete)return [];
      endingFinished=true;return paused?[]:finish();
    },
    update(dt,input={}){
      const events=[];if(paused||complete||!Number.isFinite(dt)||dt<=0)return events;
      // A media end event may arrive during pause. Commit only after resuming,
      // even though the final camera is no longer at a valid player position.
      if(stage==='ending'&&endingFinished)return finish();
      if(stage==='ending-ready'){requestEnding(events);return events;}
      if(!validPose(input.position)||!inRoute(input.position)){lastPosition=null;return events;}
      const step=Math.min(dt,.1),position=input.position,[x,y,z]=position;
      lastPosition=[...position];elapsed+=step;stageTime+=step;
      emit('final-stairs',events);
      if(stage==='opening'&&input.exitDoorOpen===true&&x>24.15&&y>=4.5&&z>=-51.2&&z<=-47){
        streetEntered=true;checkpoint='street-enter';transition('street');emit('street-entered',events);
      }
      if(stage==='street'){
        if(reached(stageTime,FINAL_TIMINGS.relief))emit('relief',events);
        const eligible=reached(stageTime,FINAL_TIMINGS.settle)&&x>=28&&y>=4.5;
        const distance=horizontalDistance(position,FINAL_ANCHORS.nearBird);
        const looking=eligible&&((input.lookingAtNearPigeon===true&&distance<=6)||input.lookingAtFlock===true);
        noticeTime=looking?noticeTime+step:Math.max(0,noticeTime-step*.5);
        approachTime=eligible&&distance<=2.2?approachTime+step:0;
        farRouteTime=eligible&&x>=36?farRouteTime+step:0;
        // Nearby observation earns this beat. A broad end-of-alley route
        // fallback prevents a single precise mouse angle from blocking credits.
        if(reached(noticeTime,FINAL_TIMINGS.gaze)||reached(approachTime,FINAL_TIMINGS.approach)||reached(farRouteTime,FINAL_TIMINGS.farRoute)){
          attentionStarted=true;checkpoint='street-observed';transition('attention');
          emit('pigeons-noticed',events);emit('pigeons-attention',events);
        }
      }else if(stage==='attention'){
        if(reached(stageTime,FINAL_TIMINGS.silence)){citySilent=true;emit('city-silence',events);}
        if(reached(stageTime,FINAL_TIMINGS.ending))requestEnding(events);
      }
      return events;
    },
  };
}
