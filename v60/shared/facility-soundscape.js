/**
 * Sparse, positional life behind the facility walls. No music, wall-clock
 * timers, random frame-dependent decisions, or extra rendering objects.
 * The host supplies the shared audio engine and applies returned visual cues.
 */
const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number(value)||0));
const point=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)?value.slice():null;
const HUMAN_IDS=Array.from({length:12},(_,i)=>`HumanPlea${String(i+1).padStart(2,'0')}`);
const DURATIONS=[1.228,1.111,1.669,1.443,1.650,1.646,2.028,2.783,2.2,1.479,1.248,1.955];
const ids=(...numbers)=>numbers.map(n=>HUMAN_IDS[n-1]);
const room=(id,position,pool,lowpass=1300,gain=.32)=>({id,position,pool,lowpass,gain});
const SOURCES={
  1:[room('room-right-wall',[1.85,1.1,1.65],ids(1,3,7,11,12),680,.25),room('room-left-wall',[-1.85,1.45,3.8],ids(1,3,4,8,12),540,.22),room('room-locked-door',[0,1.05,-.6],ids(3,4,7,8,12),820,.23)],
  2:[room('room048',[-1.5,1.1,-4.15],ids(1,4,7,8,12),1300,.4),room('room047',[1.5,1.15,-7.55],ids(2,3,5,6,11),1050,.34),room('room046',[-1.55,1.1,-11.5],ids(5,6,8,9,10),850,.31)],
  3:[room('monitor049',[-1.42,1.12,-18.94],ids(3,5,7,8,11),780,.29),room('monitor047',[-1.42,1.12,-18.94],ids(1,2,4,6,9),780,.29),room('monitor048',[-1.42,1.12,-18.94],ids(4,7,8,10,12),780,.29),room('monitorarchive049',[-1.42,1.12,-18.94],ids(3,5,6,9,10),650,.25)],
  4:[room('farm049',[-6.2,1.3,-30.5],ids(3,5,6,11,12),1900,.39),room('farm050',[-6.2,1.3,-34],ids(1,4,7,8,12),1700,.4),room('farm-floor2',[-10.5,5.5,-37],ids(1,2,3,7,11),1250,.48),room('farm-floor3',[10,9.2,-43],ids(5,6,8,9,10),950,.48),room('farm-far',[15.5,4.7,-54],ids(1,2,4,7,12),740,.38)],
  5:[room('stairs-below',[9.8,1.2,-49],ids(1,3,4,8,12),650,.3),room('stairs-vent',[13.1,1.8,-46.9],ids(3,5,7,9,11),480,.23)],
};
const EFFECTS={
  1:['pipe-rattle','door-knock','water-drip','glass-scratch'],
  2:['door-knock','pipe-rattle','glass-scratch','electric-crackle'],
  3:['electric-crackle','pipe-rattle','key','water-drip'],
  4:['feed-mechanism','pipe-rattle','door-knock','human-breath'],
  5:['pipe-rattle','human-breath','water-drip','door-knock'],
};
const SILENT_PHASES=new Set(['reveal','curtain-opening','curtain-reveal','observer','blackout','ending','complete']);
const INTERRUPTS=new Set(['curtain','silence','conditioning','signal','blackout','ending']);

export const FACILITY_SOUNDSCAPE_LIMITS=Object.freeze({humanVoices:2,effectLayers:2,minInterval:9,maxInterval:22,recentClips:3,maxScheduled:8});
export const FACILITY_HUMAN_IDS=Object.freeze(HUMAN_IDS.slice());

export function createFacilitySoundscape({audio,seed=49}={}){
  let originalSeed=seed>>>0,randomState=originalSeed||49,time=0,chapter=1,zone='room',phase='',nextAt=Infinity,quietUntil=0;
  let paused=false,blocked=false,enabled=true,disposed=false,selectedMonitor=null,sequence=0,preparedAfterUnlock=false;
  let listener=[0,1.6,3],pending=[],humans=[],effects=[],recent=[],recentSources=[],lastInput={},out=[];
  const counters={autonomous:0,humanPlayed:0,effectsPlayed:0,cancelled:0,dropped:0};
  function random(){randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;}
  function interval(){return 9+13*random();}
  function emit(type,values={}){out.push({type,chapter,time,...values});}
  function collect(){const events=out;out=[];return events;}
  function remember(id){recent.push(id);if(recent.length>3)recent.shift();}
  function stopList(list){for(const item of list)item.handle?.stop?.();list.length=0;}
  function stopHumans(global=false){stopList(humans);if(global)audio?.stopHuman?.();}
  function stopAll(reason,{global=false,emitEvent=true}={}){
    counters.cancelled+=humans.length+effects.length+pending.length;
    stopHumans(global);stopList(effects);pending=[];
    if(emitEvent)emit('human-stop',{reason});
  }
  function suppress(reason,duration=0,{global=false}={}){
    stopAll(reason,{global});quietUntil=Math.max(quietUntil,time+duration);nextAt=quietUntil+interval();
  }
  function prepare(){
    const list=[...new Set((SOURCES[chapter]||[]).flatMap(source=>source.pool))];
    try{Promise.resolve(audio?.prepareHumanVoices?.(list)).catch(()=>{});}catch{}
  }
  function outside(){return chapter===5&&(['street','external'].includes(zone)||listener[0]>=24||['outside','street','city','approach','watched','final','ending','complete'].includes(phase));}
  function stairGain(){return chapter===5?clamp(1-(listener[0]-12.6)/12.4,.04,1):1;}
  function sourceList(){
    if(chapter===3){
      if(!selectedMonitor||lastInput.monitorActive===false)return [];
      return SOURCES[3].filter(source=>source.id===`monitor${selectedMonitor}`);
    }
    return SOURCES[chapter]||[];
  }
  function nearestSource(list=sourceList()){
    if(!list.length)return null;
    const weights=list.map(source=>{
      const d=Math.hypot(...source.position.map((n,i)=>n-listener[i]));
      return (1/(1+(d/4)**2))*(recentSources.includes(source.id)?.65:1);
    });
    let target=random()*weights.reduce((a,b)=>a+b,0);
    for(let i=0;i<list.length;i++){target-=weights[i];if(target<=0)return list[i];}
    return list.at(-1);
  }
  function chooseClip(pool){
    let candidates=pool.filter(id=>!recent.includes(id));
    if(audio?.hasHumanClip)candidates=candidates.filter(id=>audio.hasHumanClip(id));
    if(!candidates.length){prepare();return null;}
    return candidates[Math.floor(random()*candidates.length)];
  }
  function admit(list,limit,priority){
    if(list.length<limit)return true;
    const weakest=list.reduce((a,b)=>a.priority<=b.priority?a:b);
    if(weakest.priority>=priority){counters.dropped++;return false;}
    weakest.handle?.stop?.();list.splice(list.indexOf(weakest),1);return true;
  }
  function human(source,{priority=1,gain=1,clip=null,cutAfter=null}={}){
    if(!source||blocked||paused||!enabled||outside()||time<quietUntil||disposed)return null;
    const id=clip&&!recent.includes(clip)?clip:chooseClip(source.pool);
    if(!id||!admit(humans,2,priority))return null;
    const index=HUMAN_IDS.indexOf(id),duration=(DURATIONS[index]||3.2)+.12;
    const position=source.position.slice(),volume=source.gain*gain*stairGain();
    const handle=audio?.playHuman?.(id,position,{gain:volume,lowpass:source.lowpass,rate:1,maxDuration:duration});
    if(!handle)return null;
    const item={token:++sequence,handle,clip:id,sourceId:source.id,priority,until:time+duration};
    humans.push(item);remember(id);recentSources.push(source.id);if(recentSources.length>2)recentSources.shift();counters.humanPlayed++;
    emit('human-presence',{clip:id,sourceId:source.id,position,duration,intensity:clamp(volume,0,1)});
    if(cutAfter!==null)schedule(cutAfter,'cut-human',{token:item.token,source});
    return item;
  }
  function effect(id,source,{priority=1,gain=.35,duration=2.8}={}){
    if(!id||blocked||paused||!enabled||outside()||time<quietUntil||disposed||recent.includes(id))return null;
    if(!admit(effects,2,priority))return null;
    const position=(source?.position||listener).slice();
    const handle=audio?.play?.(id,position,{gain:gain*stairGain(),group:`facility-scene-${sequence++}`});
    if(!handle)return null;
    effects.push({handle,id,priority,until:time+duration});remember(id);counters.effectsPlayed++;
    if(['pipe-rattle','electric-crackle','feed-mechanism'].includes(id))emit('facility-light',{sourceId:source?.id||'fixture',position,duration:.22,intensity:.08});
    return handle;
  }
  function schedule(delay,action,values={}){
    if(pending.length>=8){counters.dropped++;return;}
    pending.push({at:time+Math.max(0,delay),action,values,order:++sequence});pending.sort((a,b)=>a.at-b.at||a.order-b.order);
  }
  function cutHuman(token,source){
    const item=humans.find(value=>value.token===token);
    if(item){item.handle?.stop?.();humans.splice(humans.indexOf(item),1);emit('human-stop',{reason:'interrupted',sourceId:source.id});}
    effect(chapter===3?'electric-crackle':'pigeon',source,{priority:3,gain:.22,duration:2.2});
    emit('facility-light',{sourceId:source.id,position:source.position.slice(),duration:.17,intensity:.13});
  }
  function drain(){
    while(pending.length&&pending[0].at<=time){
      const task=pending.shift();
      if(task.action==='human')human(task.values.source,task.values.options);
      else if(task.action==='effect')effect(task.values.id,task.values.source,task.values.options);
      else if(task.action==='cut-human')cutHuman(task.values.token,task.values.source);
    }
  }
  function autonomous(){
    counters.autonomous++;
    const source=nearestSource();
    const odds=chapter===4?.8:chapter===2?.68:chapter===3?.72:chapter===5?.45:.56;
    if(source&&random()<odds){
      const item=human(source);
      if(item&&chapter===2&&random()<.28)schedule(.82,'cut-human',{token:item.token,source});
      if(item&&chapter===3&&random()<.35)schedule(.72,'cut-human',{token:item.token,source});
    }else{
      const pool=(EFFECTS[chapter]||[]).filter(id=>!recent.includes(id));
      if(pool.length)effect(pool[Math.floor(random()*pool.length)],source||{id:'control-rack',position:[1.35,1.2,-19.1]});
    }
  }
  function expire(){
    for(const list of[humans,effects])for(let i=list.length-1;i>=0;i--)if(list[i].until<=time){list[i].handle?.stop?.();list.splice(i,1);}
  }
  function setChapter(value){
    if(!Number.isInteger(value)||value<1||value>5||value===chapter)return;
    stopAll('chapter-change');chapter=value;selectedMonitor=null;quietUntil=time;nextAt=time+interval();prepare();
  }
  function cue(name,details={}){
    if(disposed)return [];
    if(INTERRUPTS.has(name)){
      suppress(name,name==='ending'?Infinity:name==='conditioning'||name==='signal'?5:2,{global:true});
      return collect();
    }
    if(name==='feeding')emit('feeding-response',{duration:3.6});
    if(blocked||paused||!enabled||outside()||time<quietUntil)return collect();
    const source=point(details.position)?{...nearestSource(),id:details.sourceId||'interaction',position:point(details.position),pool:ids(1,3,4,7,12),lowpass:1200,gain:.35}:nearestSource();
    if(name==='identity')effect('pipe-rattle',SOURCES[1][0],{gain:.24,duration:1.7});
    if(name==='door048'||name==='door048-attempt'){
      const door=SOURCES[2][0];effect('door-knock',door,{priority:3,gain:.44,duration:1.2});
      human(door,{priority:3,cutAfter:.85});nextAt=time+interval();
    }
    if(name==='door048-interrupt'){
      stopHumans();emit('human-stop',{reason:'door048-interrupt',sourceId:'room048'});
      effect('pigeon',SOURCES[2][0],{priority:3,gain:.28,duration:2.2});nextAt=time+interval();
    }
    if(name==='machine-human'){
      effect('pipe-rattle',source,{priority:2,gain:.33,duration:1.4});
      schedule(.45,'human',{source,options:{priority:2,cutAfter:.95}});nextAt=time+interval();
    }
    if(name==='feeding'){
      const left=SOURCES[4][0],upper=SOURCES[4][2];
      human(left,{priority:3,gain:.7});schedule(.55,'human',{source:upper,options:{priority:3,gain:.75}});
      nextAt=time+interval();
    }
    if(name==='cctv-select'){
      stopHumans();human(source,{priority:2,gain:.85,cutAfter:1.15});nextAt=time+interval();
    }
    return collect();
  }
  function update(dt,input={}){
    if(disposed||!enabled)return [];
    if(!preparedAfterUnlock&&audio?.status?.unlocked){prepare();preparedAfterUnlock=true;}
    setChapter(input.chapter);
    if(typeof input.zone==='string')zone=input.zone;
    if(typeof input.phase==='string')phase=input.phase;
    listener=point(input.position)||listener;lastInput=input;
    paused=Boolean(input.paused);
    const shouldBlock=Boolean(input.cinematic||input.announcement||input.silent||input.ending||SILENT_PHASES.has(phase)||outside());
    if(shouldBlock&&!blocked)suppress(outside()?'outside':input.announcement?'announcement':'authored-silence',0,{global:!!(input.silent||input.ending)});
    if(!shouldBlock&&blocked)nextAt=Math.max(quietUntil,time)+interval();
    blocked=shouldBlock;
    if(paused)return collect();
    // No catch-up burst after a background tab or a long rendering hitch.
    time+=clamp(dt,0,.25);expire();
    if(chapter===3&&input.selectedMonitor!==undefined&&input.selectedMonitor!==selectedMonitor){
      stopHumans();selectedMonitor=String(input.selectedMonitor||'');pending=[];
      nextAt=Math.max(time+3.5,nextAt);
    }
    if(blocked||time<quietUntil)return collect();
    drain();
    if(time>=nextAt){autonomous();nextAt=time+interval();}
    return collect();
  }
  function reset({chapter:nextChapter=1,zone:nextZone='room',seed:nextSeed=originalSeed}={}){
    stopAll('reset',{global:true,emitEvent:false});originalSeed=nextSeed>>>0;randomState=originalSeed||49;
    time=0;chapter=Number.isInteger(nextChapter)&&nextChapter>=1&&nextChapter<=5?nextChapter:1;zone=nextZone;phase='';quietUntil=0;
    paused=blocked=false;preparedAfterUnlock=false;selectedMonitor=null;listener=[0,1.6,3];recent=[];recentSources=[];lastInput={};out=[];sequence=0;
    for(const key of Object.keys(counters))counters[key]=0;
    nextAt=interval();prepare();
  }
  function setEnabled(value){enabled=!!value;audio?.setFacilitySoundscapeEnabled?.(enabled);if(!enabled)stopAll('disabled',{global:true});else nextAt=time+interval();}
  function dispose(){if(disposed)return;stopAll('dispose',{global:true,emitEvent:false});audio?.setFacilitySoundscapeEnabled?.(false);disposed=true;out=[];}
  audio?.setFacilitySoundscapeEnabled?.(true);reset();
  return {update,cue,reset,dispose,setEnabled,getDiagnostics:()=>({chapter,zone,time,nextAt,quietUntil,paused,blocked,enabled,disposed,humans:humans.length,effects:effects.length,scheduled:pending.length,recentClips:recent.slice(),selectedMonitor,...counters})};
}
