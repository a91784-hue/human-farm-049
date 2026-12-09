export const WAKE_DURATION=8;
export const SAVE_KEY = 'human-farm:v4:chapter01:save:v1';
export const SETTINGS_KEY = 'human-farm:v4:settings:v1';
export const CHECKPOINTS = ['awake', 'phone', 'window', 'revealed', 'door', 'complete'];
export const DEFAULT_SETTINGS = {volume: .65, sensitivity: 1, brightness: 1, quality: 'high', subtitles: true};
// Seconds after the player's curtain interaction. Main owns sound/camera;
// facility uses the same timing so visual discovery and audio stay in sync.
export const REVEAL_TIMELINE = Object.freeze({
  movement: 1.2, glass: 1.8, observerEmerges: 2.6, banksStart: 5, bankSpacing: 1.4,
  flockStart: 10, flockSettled: 12.2, silence: 12.5, observer: 14, complete: 18
});

export function readSettings(storage) {
  let s = {}; try { s = JSON.parse(storage.getItem(SETTINGS_KEY)) || {}; } catch {}
  const clamp = (v, a, b, fallback) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : fallback;
  return {volume:clamp(s.volume,0,1,.65), sensitivity:clamp(s.sensitivity,.5,2,1), brightness:clamp(s.brightness,.65,1.35,1), quality:s.quality==='medium'?'medium':'high', subtitles:s.subtitles!==false};
}
export function readSave(storage) {
  try {
    const data=JSON.parse(storage.getItem(SAVE_KEY));
    if(data?.version!==1 || data.chapter!==1 || !CHECKPOINTS.includes(data.checkpoint)) return null;
    return {version:1, chapter:1, checkpoint:data.checkpoint, savedAt:typeof data.savedAt==='string'?data.savedAt:null};
  } catch { return null; }
}
export function writeSave(storage, checkpoint) {
  if(!CHECKPOINTS.includes(checkpoint)) throw new Error('Unknown checkpoint: '+checkpoint);
  try { storage.setItem(SAVE_KEY,JSON.stringify({version:1,chapter:1,checkpoint,savedAt:new Date().toISOString()}));return true; } catch { return false; }
}
export function createChapterState(checkpoint='awake') {
  let phase='waking',elapsed=0,phoneElapsed=0,stageTime=0,paused=false,phoneSeen=false,windowReady=false,complete=false;
  const fired=new Set();
  function transition(next){phase=next;stageTime=0;}
  function once(name, condition, events){if(condition&&!fired.has(name)){fired.add(name);events.push(name);}}
  function restore(cp){
    if(!CHECKPOINTS.includes(cp))cp='awake';
    fired.clear(); elapsed=stageTime=phoneElapsed=0;paused=false;complete=cp==='complete';
    phoneSeen=CHECKPOINTS.indexOf(cp)>=1;windowReady=CHECKPOINTS.indexOf(cp)>=2;
    phase=cp==='complete'?'complete':CHECKPOINTS.indexOf(cp)>=3?'revealed':'explore';
    if(phoneSeen){fired.add('phone-vibrate');phoneElapsed=cp==='phone'?0:22;}
    if(windowReady){fired.add('window-ready');fired.add('glass');fired.add('repeat-one');fired.add('repeat-two');}
  }
  return {
    get phase(){return phase;},get elapsed(){return elapsed;},get stageTime(){return stageTime;},get paused(){return paused;},get phoneSeen(){return phoneSeen;},get windowReady(){return windowReady;},get complete(){return complete;},
    get canMove(){return !paused&&(['explore','revealed','corridor'].includes(phase)||(phase==='reveal'&&stageTime+1e-8>=REVEAL_TIMELINE.movement));},
    get canOpenDoor(){return !paused&&['revealed','corridor'].includes(phase);},
    setPaused(value){paused=!!value;}, restore,
    start(){fired.clear();elapsed=phoneElapsed=stageTime=0;phoneSeen=windowReady=complete=paused=false;transition('waking');},
    advance(dt,input={}){
      const events=[]; if(paused||complete||!Number.isFinite(dt)||dt<=0)return events;
      dt=Math.min(dt,.1);elapsed+=dt;stageTime+=dt;
      if(phase==='waking'&&stageTime+1e-8>=WAKE_DURATION){transition('explore');events.push('awake');}
      if(phase==='explore'){
        once('phone-vibrate',stageTime>=3,events);
        if(phoneSeen){
          phoneElapsed+=dt;once('repeat-one',phoneElapsed+1e-8>=.1,events);
          const cueAt=input?.nearCurtain===true?.4:2;
          if(phoneElapsed+1e-8>=cueAt&&!windowReady){once('glass',true,events);windowReady=true;events.push('window-ready');}
        }
      }
      if(phase==='reveal'){
        once('reveal-glass',stageTime>=REVEAL_TIMELINE.glass,events);
        once('observer-emerge',stageTime>=REVEAL_TIMELINE.observerEmerges,events);
        once('facility-banks',stageTime>=REVEAL_TIMELINE.banksStart,events);
        for(let bank=1;bank<5;bank++)once('facility-bank-'+bank,stageTime>=REVEAL_TIMELINE.banksStart+bank*REVEAL_TIMELINE.bankSpacing,events);
        once('flock-attention',stageTime>=REVEAL_TIMELINE.flockStart,events);
        once('silence',stageTime>=REVEAL_TIMELINE.silence,events);
        once('observer',stageTime>=REVEAL_TIMELINE.observer,events);
        if(stageTime>=REVEAL_TIMELINE.complete){transition('revealed');events.push('observed');}
      }
      if(phase==='corridor'&&stageTime>=7){complete=true;transition('complete');events.push('complete');}
      return events;
    },
    inspectPhone(){if(phase!=='explore')return false;const first=!phoneSeen;phoneSeen=true;return first;},
    openCurtain(){if(phase!=='explore'||!windowReady)return false;transition('reveal');return true;},
    enterCorridor(){if(phase!=='revealed')return false;transition('corridor');return true;},
    finishReview(){phoneSeen=windowReady=true;transition('revealed');},
  };
}
