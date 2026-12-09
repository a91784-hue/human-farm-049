/** Control-room progression. Walking alone cannot reveal or finish the record. */
export const CONTROL_CHECKPOINTS=Object.freeze([
  'control-enter','monitor-viewed','feeds-seen','archive-viewed','passage-open','chapter03-complete',
]);
export const CONTROL_TIMINGS=Object.freeze({feedView:.8,archivePlayback:4});
export const CONTROL_ANCHORS=Object.freeze({monitor:[-1.42,1.12,-18.94],archive:[1.35,.84,-18.88],unlock:[.83,1.13,-20.09]});
export const ARCHIVE_RECORD=Object.freeze({feed:'archive049',timestamp:'12.06 23:17:08',awakeningTimestamp:'12.07 06:49:00'});
const FEEDS=['049','047','048'];
const poseValid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const reached=(value,limit)=>value+1e-8>=limit;

export function createControlRoomState(){
  let stage,elapsed,stageTime,paused,complete,checkpoint,feed,feedTime,archiveViewed,archiveSuspended,canExit,lastPosition;
  const viewed=new Set(),fired=new Set();
  function emit(name,events){if(!fired.has(name)){fired.add(name);events.push(name);}}
  function transition(next){stage=next;stageTime=0;}
  function save(next){if(CONTROL_CHECKPOINTS.indexOf(next)>CONTROL_CHECKPOINTS.indexOf(checkpoint))checkpoint=next;}
  function near(name){const a=CONTROL_ANCHORS[name];return lastPosition&&Math.hypot(lastPosition[0]-a[0],lastPosition[2]-a[2])<=(name==='unlock'?1.8:2);}
  function reset(){
    stage='approach';elapsed=stageTime=feedTime=0;paused=complete=archiveViewed=archiveSuspended=canExit=false;
    checkpoint=null;feed='049';lastPosition=null;viewed.clear();fired.clear();
  }
  function restore(value){
    reset();checkpoint=CONTROL_CHECKPOINTS.includes(value)?value:'control-enter';
    const index=CONTROL_CHECKPOINTS.indexOf(checkpoint);transition('enter');fired.add('control-entered');
    if(index>=1){viewed.add('049');feedTime=CONTROL_TIMINGS.feedView;transition('feeds');fired.add('monitor-observed');}
    if(index>=2){for(const id of FEEDS)viewed.add(id);feed='048';fired.add('feeds-observed');}
    if(index>=3){archiveViewed=true;feed='archive049';transition('archive-viewed');fired.add('archive-start');fired.add('archive-finished');}
    if(index>=4){canExit=true;transition('passage-open');fired.add('passage-unlock');}
    if(index>=5){complete=true;transition('complete');fired.add('passage-entered');fired.add('chapter03-complete');}
    return checkpoint;
  }
  reset();
  return {
    get stage(){return stage;},get elapsed(){return elapsed;},get stageTime(){return stageTime;},get checkpoint(){return checkpoint;},
    get paused(){return paused;},get complete(){return complete;},get feed(){return feed;},
    get archivePlaying(){return stage==='archive-playing';},get archiveViewed(){return archiveViewed;},
    get canUnlock(){return archiveViewed&&!canExit;},get canExit(){return canExit;},
    get availableActions(){
      if(paused||complete)return [];
      if(stage==='archive-playing'&&!archiveSuspended)return [];
      const actions=['monitor','archive'];
      if(stage==='feeds'&&reached(feedTime,CONTROL_TIMINGS.feedView))actions.push('camera-next');
      if(archiveViewed&&!canExit)actions.push('unlock');
      return actions;
    },
    start:reset,restore,setPaused(value){paused=!!value;},
    interact(target){
      const events=[];if(paused||complete||!lastPosition||stage==='approach')return events;
      if(stage==='archive-playing'){
        if(!archiveSuspended)return events;
        if(target==='archive'&&near('archive')){archiveSuspended=false;return ['archive-resume'];}
        // Closing a recording pauses its evidence clock, not the other devices.
        // A locked exit must still answer; the live monitor can be used normally.
      }
      if(target==='monitor'&&near('monitor')){
        feed='049';feedTime=0;archiveSuspended=false;transition('feeds');events.push('monitor-049');
      }
      if(target==='camera-next'&&stage==='feeds'&&near('monitor')&&reached(feedTime,CONTROL_TIMINGS.feedView)){
        feed=FEEDS[(FEEDS.indexOf(feed)+1)%FEEDS.length];feedTime=0;events.push('camera-'+feed);
      }
      if(target==='archive'&&near('archive')){
        feed='archive049';archiveSuspended=false;transition('archive-playing');events.push('archive-start');
      }
      if(target==='unlock'&&near('unlock')&&!canExit){
        if(!archiveViewed)return ['unlock-unavailable'];
        canExit=true;save('passage-open');transition('passage-open');emit('passage-unlock',events);
      }
      return events;
    },
    update(dt,input={}){
      const events=[];if(paused||complete||!Number.isFinite(dt)||dt<=0||!poseValid(input?.position))return events;
      const [x,,z]=input.position;
      const inRoom=Math.abs(x)<=2.45&&z<=-15.2&&z>=-20.45;
      const inPassage=Math.abs(x)<=.85&&z<-20.2&&z>=-25.6;
      if(!inRoom&&!inPassage){lastPosition=null;return events;}
      lastPosition=[...input.position];dt=Math.min(dt,.1);elapsed+=dt;stageTime+=dt;
      if(stage==='approach'){
        checkpoint='control-enter';transition('enter');emit('control-entered',events);return events;
      }
      if(stage==='feeds'&&input.viewingMonitor!==false){
        feedTime+=dt;
        if(reached(feedTime,CONTROL_TIMINGS.feedView)){
          viewed.add(feed);
          if(viewed.has('049')){save('monitor-viewed');emit('monitor-observed',events);}
          if(FEEDS.every(id=>viewed.has(id))){save('feeds-seen');emit('feeds-observed',events);}
        }
      }
      if(stage==='archive-playing'){
        // A closed device view cannot silently consume the recorded evidence.
        if(input.viewingArchive===false){archiveSuspended=true;stageTime-=dt;return events;}
        archiveSuspended=false;
        if(reached(stageTime,CONTROL_TIMINGS.archivePlayback)){
          archiveViewed=true;save('archive-viewed');transition('archive-viewed');events.push('archive-finished');
        }
      }
      if(canExit&&input.exitDoorOpen===true&&inPassage){
        emit('passage-entered',events);
        if(z<-25.2){complete=true;save('chapter03-complete');transition('complete');emit('chapter03-complete',events);emit('farm-enter',events);}
      }
      return events;
    },
  };
}
