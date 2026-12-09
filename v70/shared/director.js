/**
 * Sparse, action-earned direction. This module never moves the player, unlocks
 * a door, advances a puzzle, or overrides the host's real scene and character visibility.
 * The host owns captions, built-in synthesized or replacement recorded voices, sound and practical lights.
 */
export const DIRECTOR_TIMING=Object.freeze({speechGap:7,soundGap:6,minimumGap:1.2,maxQueue:4});
const validChapter=value=>Number.isInteger(value)&&value>=1&&value<=4;
const point=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)?value.slice():null;
const aliases=Object.freeze({
  'phone-inspected':'phone','locked-door':'lockeddoor','door-locked':'lockeddoor','curtain-open':'curtain',
  'corridor-entered':'entered','door048-attempt':'048attempt','door048-help-stop':'help-stops',
  'cctv-settled':'CCTVseen','rear-door-slam':'rear-slam','archive-finished':'archive',
  'passage-unlock':'unlock','feeding-start':'feeding','security-detected':'detection',
  'farm-blackout':'blackout','escape-gate-open':'lever','chapter04-complete':'complete',
});

export function createNarrativeDirector(){
  let chapter=1,time=0,queue=[],lastSpeech=-Infinity,lastSound=-Infinity,lastAny=-Infinity,reservedUntil=0;
  let roomPrimed=false,doorViewed=false,awayTime=0,returnTime=0,checked048=false,behindTime=0,feeding=false,farmAttention=0;
  const seen=new Set(),diagnostics={queued:0,emitted:0,expired:0,replaced:0,chapter:1,lastCue:null};
  function mark(id){seen.add(chapter+':'+id);}
  function known(id){return seen.has(chapter+':'+id);}
  function reserve(seconds,{clearSpeech=false,clearAll=false}={}){
    reservedUntil=Math.max(reservedUntil,time+seconds);
    if(clearAll)queue=[];else if(clearSpeech)queue=queue.filter(item=>!item.cue.text);
  }
  function enqueue(id,values={},options={}){
    if(known(id))return false;mark(id);
    const cue={id,chapter,...values};if(cue.position)cue.position=point(cue.position);
    const priority=options.priority??(cue.text?2:1),delay=options.delay??.12,lifetime=options.lifetime??10;
    // A more recent investigation replaces stale unsaid exposition. Captions
    // already on screen remain under host control and are never interrupted.
    if(cue.text){const before=queue.length;queue=queue.filter(item=>!item.cue.text||item.priority>priority);diagnostics.replaced+=before-queue.length;}
    queue.push({cue,priority,at:time+delay,expires:time+delay+lifetime,order:diagnostics.queued++});
    queue.sort((a,b)=>b.priority-a.priority||a.order-b.order);
    if(queue.length>DIRECTOR_TIMING.maxQueue){queue.length=DIRECTOR_TIMING.maxQueue;diagnostics.replaced++;}
    return true;
  }
  function switchChapter(next){
    if(!validChapter(next)||next===chapter)return;
    chapter=next;queue=[];reservedUntil=time;lastAny=time;
    roomPrimed=doorViewed=checked048=feeding=false;awayTime=returnTime=behindTime=farmAttention=0;
    diagnostics.chapter=chapter;
  }
  function reset({chapter:next=1,checkpoint=null}={}){
    chapter=validChapter(next)?next:1;time=0;queue=[];seen.clear();
    lastSpeech=lastSound=lastAny=-Infinity;reservedUntil=0;
    roomPrimed=doorViewed=checked048=feeding=false;awayTime=returnTime=behindTime=farmAttention=0;
    Object.assign(diagnostics,{queued:0,emitted:0,expired:0,replaced:0,chapter,lastCue:null});
    if(chapter===1&&checkpoint){
      if(checkpoint==='awake')enqueue('wake-memory',{text:'여기가 어디야? 누가 나를 여기 가둔 거야?',voiceId:'YoonseoWake',duration:4.2},{delay:.7});
      else{mark('wake-memory');mark('phone-no-signal');roomPrimed=true;}
      if(['revealed','door','complete'].includes(checkpoint)){mark('outside-lock');mark('room-wall-step');mark('room-return-watch');mark('observed-escape');roomPrimed=false;}
    }
    if(chapter===2&&checkpoint&&checkpoint!=='corridor-enter'){
      checked048=true;mark('wrong-building');mark('voice-cut-off');
      if(['cctv-seen','adult-seen','corridor-blackout','control-open','chapter02-complete'].includes(checkpoint))mark('follow-turn');
    }
    if(chapter===3&&['archive-viewed','passage-open','chapter03-complete'].includes(checkpoint))mark('before-waking');
    if(chapter===4&&['feeding-complete','farm-blackout','escape-open','chapter04-complete'].includes(checkpoint))feeding=true;
  }
  function event(raw,details={}){
    switchChapter(details.chapter);
    const name=aliases[raw]||raw;
    if(chapter===1){
      const identity={
        'identity-clothes':['identity-clothes','이 옷은 뭐야?','YoonseoClothes',1.8],
        'identity-ear-tag':['identity-ear-tag','내 귀에… 뭐가 달려 있어.','YoonseoEarTag',3.2],
        'identity-number':['identity-number','049번?','YoonseoNumber',1.8],
        'identity-escape':['identity-escape','여기서 나가야 해.','YoonseoMustEscape',2.1],
      }[name];
      if(identity)enqueue(identity[0],{text:identity[1],voiceId:identity[2],duration:identity[3]},{priority:5,delay:.05,lifetime:10});
      if(name==='awake')enqueue('wake-memory',{text:'여기가 어디야? 누가 나를 여기 가둔 거야?',voiceId:'YoonseoWake',duration:4.2},{priority:1});
      if(name==='phone'){
        roomPrimed=true;
        enqueue('phone-no-signal',{text:'신호가 없어. 나가야 해.',voiceId:'YoonseoPhone',duration:3.3},{priority:3});
      }
      if(name==='lockeddoor'){
        roomPrimed=true;doorViewed=true;
        enqueue('outside-lock',{text:'잠겨 있잖아.',voiceId:'YoonseoDoor',duration:2.1},{priority:4});
        enqueue('outside-lock-sound',{sound:'locked-outside',position:[0,1.15,-.35],duration:1.2},{priority:5,delay:.1,lifetime:2});
      }
      if(name==='curtain'){roomPrimed=false;reserve(18.2,{clearAll:true});}
      if(name==='observed'){
        reservedUntil=time;
        enqueue('observed-escape',{text:'나를 보고 있어.',voiceId:'YoonseoEscape',duration:2.1},{priority:4,delay:1});
      }
    }
    if(chapter===2){
      if(name==='entered')enqueue('wrong-building',{text:'여긴 어디야?',voiceId:'YoonseoCorridor',duration:2},{priority:1,delay:.7});
      if(name==='048attempt'){checked048=true;reserve(2,{clearSpeech:true});}
      if(name==='door048-help')reserve(3.5,{clearSpeech:true});
      if(name==='help-stops'){
        checked048=true;reserve(2.2,{clearSpeech:true});
        enqueue('voice-cut-off',{text:'방금 사람 목소리였는데.',voiceId:'YoonseoVoiceStopped',duration:2.9},{priority:2,delay:2.4,lifetime:7});
      }
      if(name==='CCTVseen')enqueue('camera-follows',{text:'여기서도 날 보고 있어.',voiceId:'YoonseoWatched',duration:2.5},{priority:2,delay:.6});
      if(name==='rear-slam'){reserve(2.5,{clearAll:true});enqueue('keep-moving',{text:'빨리 나가야 해.',voiceId:'YoonseoKeepMoving',duration:2.1},{priority:3,delay:2.8});}
    }
    if(chapter===3){
      if(name==='monitor-observed')enqueue('recognize-room',{text:'내가 있던 방이야.',voiceId:'YoonseoRecognize',duration:2.3},{priority:1});
      // Only the completed core record earns this inference. Opening the
      // archive panel alone never pretends the player has watched its contents.
      if(name==='archive')enqueue('before-waking',{text:'자는 동안에도 보고 있었어.',voiceId:'YoonseoRecords',duration:3},{priority:3,delay:.6});
      if(name==='unlock'){queue=queue.filter(item=>item.cue.id!=='recognize-room');enqueue('opened-passage',{text:'열렸어.',voiceId:'YoonseoOpened',duration:1.8},{priority:2,delay:.5,lifetime:5});}
    }
    if(chapter===4){
      if(name==='cell049-observed')enqueue('my-number',{text:'내가 있던 방이잖아.',voiceId:'YoonseoMyRoom',duration:2.5},{priority:3});
      if(name==='feeding'){feeding=true;queue=queue.filter(item=>!item.cue.id.startsWith('feeding-attention'));reserve(4,{clearSpeech:true});}
      if(name==='feeding-midpoint')enqueue('people-waiting',{text:'저 사람들, 뭐 하는 거야?',voiceId:'YoonseoFarmHumans',duration:3},{priority:3,delay:.2,lifetime:6});
      if(name==='conditioning-observed')enqueue('people-kept',{text:'사람을 가둬 놓고 키우는 거야?',voiceId:'YoonseoFarmTruth',duration:3.2},{priority:4,delay:.25,lifetime:9});
      if(name==='detection'){reserve(5.2,{clearAll:true});}
      if(name==='blackout')enqueue('blackout-move',{text:'저 빛을 피해야 해. 뒤로 숨어.',voiceId:'YoonseoThreat',duration:3.1},{priority:4,delay:1.2});
      if(name==='lever')enqueue('escape-now',{text:'열렸어. 지금이야.',voiceId:'YoonseoEscapeNow',duration:2.4},{priority:5,delay:.45,lifetime:4});
      if(name==='complete'){queue=[];reserve(60,{clearAll:true});}
    }
    return [];
  }
  function update(dt,input={}){
    const cues=[];
    if(input.paused||!Number.isFinite(dt)||dt<=0)return cues;
    switchChapter(input.chapter);dt=Math.min(dt,.1);time+=dt;
    const position=point(input.position);
    if(chapter===1&&roomPrimed&&!input.revealActive){
      if(input.lookingAtDoor===true){
        doorViewed=true;
        if(awayTime>=.8){returnTime+=dt;if(returnTime>=.25)enqueue('room-return-watch',{sound:'room-watch',position:[0,1.9,-.15],visual:'room-watch',duration:.45},{priority:1,lifetime:6});}
      }else{
        if(doorViewed)awayTime+=dt;returnTime=0;
        if(input.lookingAtPhone===false&&awayTime>=1.5)enqueue('room-wall-step',{sound:'room-wall-motion',position:[1.5,.9,2.1],duration:1.2},{priority:1,lifetime:6});
      }
    }
    if(chapter===2){
      behindTime=input.lookingBehind===true?behindTime+dt:0;
      if((checked048||known('camera-follows'))&&behindTime>=.35&&position){
        enqueue('follow-turn',{sound:'corridor-follow',position:[position[0]+.35,1.05,Math.min(-.5,position[2]+3)],duration:2.8},{priority:2,lifetime:6});
      }
    }
    if(chapter===4&&!feeding&&position&&Math.abs(position[0])<1.2&&position[2]<-35){
      farmAttention+=dt;
      if(farmAttention>=.65)enqueue('feeding-attention-1',{sound:'feed-signal',position:[-4.9,1.05,-31.55],visual:'feeding-attention',duration:1.1},{priority:1,lifetime:6});
      if(farmAttention>=16)enqueue('feeding-attention-2',{sound:'feed-mechanism',position:[-4.9,1.05,-31.55],visual:'feeding-attention',duration:1.5},{priority:1,lifetime:6});
    }
    const count=queue.length;queue=queue.filter(item=>item.expires>=time);diagnostics.expired+=count-queue.length;
    if(input.revealActive||time<reservedUntil||time-lastAny<DIRECTOR_TIMING.minimumGap)return cues;
    const index=queue.findIndex(item=>item.at<=time&&(!item.cue.text||(!input.captionBusy&&time-lastSpeech>=DIRECTOR_TIMING.speechGap))&&(!item.cue.sound||time-lastSound>=DIRECTOR_TIMING.soundGap));
    if(index<0)return cues;
    const item=queue.splice(index,1)[0],cue={...item.cue};
    if(cue.text)lastSpeech=time;if(cue.sound)lastSound=time;lastAny=time;
    diagnostics.emitted++;diagnostics.lastCue=cue.id;cues.push(cue);return cues;
  }
  reset();
  return {reset,event,update,diagnostics,get chapter(){return chapter;},get elapsed(){return time;},get pending(){return queue.map(item=>({...item.cue}));}};
}
