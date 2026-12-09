import test from 'node:test';
import assert from 'node:assert/strict';
import {createFacilitySoundscape,FACILITY_HUMAN_IDS,FACILITY_SOUNDSCAPE_LIMITS} from '../v60/shared/facility-soundscape.js';

function rig(seed=49){
  const calls=[],events=[],handles=[],prepared=[],switches=[];
  const handle=(kind,id,position,options)=>{
    const h={kind,id,position,options,stopped:false,stop(){this.stopped=true;}};
    handles.push(h);calls.push(h);return h;
  };
  const audio={
    playHuman:(id,p,options)=>handle('human',id,p,options),play:(id,p,options)=>handle('effect',id,p,options),
    stopHuman(){for(const h of handles)if(h.kind==='human')h.stop();},
    hasHumanClip:id=>FACILITY_HUMAN_IDS.includes(id),prepareHumanVoices:ids=>{prepared.push(ids);return Promise.resolve();},
    setFacilitySoundscapeEnabled:enabled=>switches.push(enabled),
  };
  const soundscape=createFacilitySoundscape({audio,seed});
  const step=(seconds,input={})=>{for(let i=0;i<Math.round(seconds*10);i++)events.push(...soundscape.update(.1,input));};
  return {audio,soundscape,calls,events,handles,prepared,switches,step};
}

test('soundscape is deterministic, sparse, and does not repeat any of its last three clips',()=>{
  const a=rig(101),b=rig(101),input={chapter:2,zone:'corridor',position:[0,1.6,-6],phase:'explore'};
  a.step(420,input);b.step(420,input);
  assert.deepEqual(a.calls.map(({kind,id,position})=>({kind,id,position})),b.calls.map(({kind,id,position})=>({kind,id,position})));
  for(let i=0;i<a.calls.length;i++)assert.ok(!a.calls.slice(Math.max(0,i-3),i).some(value=>value.id===a.calls[i].id));
  assert.ok(a.soundscape.getDiagnostics().autonomous>=18&&a.soundscape.getDiagnostics().autonomous<=45);
  assert.ok(a.calls.filter(call=>call.kind==='human').length>5);
  const before=a.soundscape.getDiagnostics().autonomous;a.soundscape.update(900,input);
  assert.ok(a.soundscape.getDiagnostics().autonomous<=before+1,'a large hitch cannot catch up a queue of old sounds');
  a.soundscape.dispose();b.soundscape.dispose();
});

test('human/FX layers and scheduled events stay bounded under repeated action input',()=>{
  const r=rig();r.step(.1,{chapter:4,zone:'farm',position:[0,1.6,-32],phase:'explore'});
  for(let i=0;i<100;i++){r.soundscape.cue('feeding');r.soundscape.cue('machine-human');}
  for(let i=0;i<100;i++){
    r.step(.1,{chapter:4,zone:'farm',position:[0,1.6,-32],phase:'explore'});
    const d=r.soundscape.getDiagnostics();assert.ok(d.humans<=2);assert.ok(d.effects<=2);assert.ok(d.scheduled<=8);
  }
  assert.ok(r.soundscape.getDiagnostics().dropped>0);r.soundscape.dispose();
  assert.ok(r.handles.every(handle=>handle.stopped));assert.equal(r.switches.at(-1),false);
});

test('closer rooms are selected more often without flattening all voices into the listener',()=>{
  const r=rig(513);r.step(1200,{chapter:2,zone:'corridor',position:[-1,1.5,-4.1],phase:'explore'});
  const voices=r.calls.filter(call=>call.kind==='human');
  const near=voices.filter(call=>call.position[2]===-4.15).length,far=voices.filter(call=>call.position[2]===-11.5).length;
  assert.ok(near>far,`near ${near}, far ${far}`);assert.ok(far>0);
  assert.ok(voices.every(call=>call.position[0]===-1.5||call.position[0]===1.5||call.position[0]===-1.55));
  assert.ok(voices.every(call=>call.options.lowpass<2000));r.soundscape.dispose();
});

test('curtain, conditioning, blackout and ending cancel voices and delayed reactions',()=>{
  for(const name of ['curtain','silence','conditioning','blackout','ending']){
    const r=rig();r.step(.1,{chapter:2,zone:'corridor',position:[0,1.5,-4],phase:'explore'});
    r.soundscape.cue('door048');assert.ok(r.soundscape.getDiagnostics().scheduled>0);
    const events=r.soundscape.cue(name);assert.ok(events.some(event=>event.type==='human-stop'&&event.reason===name));
    const after=r.calls.length;assert.equal(r.soundscape.getDiagnostics().scheduled,0);assert.ok(r.handles.every(handle=>handle.stopped));
    r.step(4,{chapter:2,phase:'explore'});assert.equal(r.calls.length,after,'queued pigeon/voice must not escape an authored silence');
    if(name==='ending'){r.step(120,{chapter:2,phase:'explore'});assert.equal(r.calls.length,after);}
    r.soundscape.dispose();
  }
});

test('pause freezes state; PA suppresses ambient cues without globally cutting a scripted human voice',()=>{
  const r=rig();r.step(.1,{chapter:2,zone:'corridor',position:[0,1.6,-4],phase:'explore'});r.soundscape.cue('door048');
  const now=r.soundscape.getDiagnostics().time,count=r.calls.length;r.step(30,{chapter:2,paused:true});
  assert.equal(r.soundscape.getDiagnostics().time,now);assert.equal(r.calls.length,count);
  const external=r.audio.playHuman('Subject048Hush',[-1.5,1,-4.15],{});
  r.step(30,{chapter:2,paused:false,announcement:true,phase:'explore'});
  assert.equal(external.stopped,false,'only host PA owns the global speech interrupt');
  assert.equal(r.soundscape.getDiagnostics().humans,0);assert.equal(r.soundscape.getDiagnostics().scheduled,0);
  const blockedCount=r.calls.length;r.step(5,{chapter:2,announcement:false,phase:'explore'});assert.equal(r.calls.length,blockedCount,'no burst immediately after PA');
  r.soundscape.dispose();
});

test('selected CCTV has a single filtered source; switching channels stops the old source',()=>{
  const r=rig();r.step(.1,{chapter:3,zone:'control',position:[-1,1.6,-18],phase:'feeds',selectedMonitor:'047'});
  r.soundscape.cue('cctv-select');const old=r.calls.findLast(call=>call.kind==='human');assert.ok(old);assert.equal(old.options.lowpass,780);
  assert.deepEqual(old.position,[-1.42,1.12,-18.94]);
  r.step(.1,{chapter:3,zone:'control',selectedMonitor:'048',phase:'feeds'});assert.equal(old.stopped,true);
  assert.equal(r.soundscape.getDiagnostics().scheduled,0);
  r.step(80,{chapter:3,zone:'control',selectedMonitor:'048',monitorActive:false,phase:'feeds'});
  assert.equal(r.calls.filter(call=>call.kind==='human').length,1);r.soundscape.dispose();
});

test('CH04 uses different floors; CH05 fades below the stairs and has no facility voices outside',()=>{
  const r=rig();r.step(.1,{chapter:4,zone:'farm',position:[0,1.6,-31],phase:'explore'});
  const response=r.soundscape.cue('feeding');assert.ok(response.some(event=>event.type==='feeding-response'));
  r.step(.7,{chapter:4,zone:'farm',position:[0,1.6,-31],phase:'explore'});
  assert.deepEqual(r.calls.filter(call=>call.kind==='human').map(call=>call.position[1]),[1.3,5.5]);
  const low=rig(66),high=rig(66);
  low.step(60,{chapter:5,zone:'stairs',position:[13,1.6,-49],phase:'stairs'});
  high.step(60,{chapter:5,zone:'stairs',position:[22.5,4.8,-49],phase:'stairs'});
  const near=low.calls.filter(call=>call.kind==='human'),far=high.calls.filter(call=>call.kind==='human');assert.ok(near.length&&far.length);
  assert.ok(Math.max(...far.map(call=>call.options.gain))<Math.min(...near.map(call=>call.options.gain)));
  const before=low.calls.length;low.step(120,{chapter:5,zone:'street',position:[27,5,-49],phase:'street'});assert.equal(low.calls.length,before);
  assert.equal(low.soundscape.getDiagnostics().humans,0);assert.equal(low.soundscape.getDiagnostics().effects,0);
  for(const value of[r,low,high])value.soundscape.dispose();
});

test('reset restores seed/checkpoint state and missing recordings never fabricate human sounds',()=>{
  const r=rig(73);r.audio.hasHumanClip=()=>false;
  r.step(120,{chapter:1,zone:'room',position:[0,1.6,2],phase:'awake'});assert.equal(r.calls.filter(call=>call.kind==='human').length,0);
  r.soundscape.reset({chapter:4,zone:'farm',seed:91});const first=r.soundscape.getDiagnostics().nextAt;
  r.step(12,{chapter:4,zone:'farm'});r.soundscape.reset({chapter:4,zone:'farm',seed:91});assert.equal(r.soundscape.getDiagnostics().nextAt,first);
  assert.equal(FACILITY_SOUNDSCAPE_LIMITS.maxInterval,22);assert.ok(r.prepared.length>0);r.soundscape.dispose();
});
