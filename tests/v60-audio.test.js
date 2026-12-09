import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createChapterAudio, AUDIO_STATUS, DEFAULT_AUDIO_CLIPS } from '../v60/chapter01/audio.js';

class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['linear', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(['exponential', value, time]); }
}
class AudioNode {
  constructor() { this.connections = new Set(); }
  connect(node) { this.connections.add(node); return node; }
  disconnect(node) { if (node) this.connections.delete(node); else { this.connections.clear(); this.disconnected = true; } }
}
class Source extends AudioNode {
  constructor(ctx) { super(); this.playbackRate = new Param(1); this.frequency = new Param(1); ctx.sources.push(this); }
  start(...args) {
    this.started = args;
    if (args[2] || (this.buffer && !this.loop)) this.endAt = (args[0] || 0) + (args[2] || this.buffer.duration) / this.playbackRate.value;
  }
  stop(at) { if (at === undefined) this.cancelled = true; else this.endAt = at; }
}
class Context {
  static instances = [];
  constructor() {
    this.currentTime = 0; this.state = 'running'; this.sampleRate = 16000; this.destination = new AudioNode();
    this.sources = []; this.panners = []; this.convolvers = []; this.gains = []; this.listener = {};
    for (const p of ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']) this.listener[p] = new Param();
    Context.instances.push(this);
  }
  createGain() { const n = new AudioNode(); n.gain = new Param(1); this.gains.push(n); return n; }
  createPanner() { const n = new AudioNode(); for (const p of ['positionX', 'positionY', 'positionZ']) n[p] = new Param(); this.panners.push(n); return n; }
  createBiquadFilter() { const n = new AudioNode(); n.frequency = new Param(); n.Q = new Param(); return n; }
  createConvolver() { const n = new AudioNode(); this.convolvers.push(n); return n; }
  createBufferSource() { return new Source(this); }
  createOscillator() { return new Source(this); }
  createBuffer(channels, length, rate) { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { duration: length / rate, getChannelData: i => data[i] }; }
  async decodeAudioData(bytes) {
    const b = Buffer.from(bytes); let duration = 3;
    if (b.toString('ascii', 0, 4) === 'RIFF') {
      let p = 12, rate = 16000, align = 2;
      while (p + 8 <= b.length) {
        const name = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
        if (name === 'fmt ') { rate = b.readUInt32LE(p + 12); align = b.readUInt16LE(p + 20); }
        if (name === 'data') duration = size / rate / align;
        p += 8 + size + size % 2;
      }
    }
    return { duration, byteLength: b.length };
  }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
}



test('V60 built-in Korean dialogue and restrained wet-basement audio',async t=>{
  const original={AudioContext:globalThis.AudioContext,fetch:globalThis.fetch,speechSynthesis:globalThis.speechSynthesis};
  globalThis.AudioContext=Context;globalThis.speechSynthesis={speak(){throw Error('Runtime browser voice is not needed');}};
  const fetched=[];let delayURL=null,releaseFetch=null;
  globalThis.fetch=async url=>{
    fetched.push(String(url));if(String(url)===delayURL)await new Promise(resolve=>releaseFetch=resolve);
    try{const b=await readFile(String(url)===delayURL?new URL(DEFAULT_AUDIO_CLIPS.YoonseoDoor):new URL(url));return{ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};}
    catch{return{ok:false,status:404};}
  };
  t.after(()=>Object.assign(globalThis,original));
  async function waitFor(predicate){for(let i=0;i<100&&!predicate();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(predicate(),'audio resource did not settle');}
  async function fixture(){
    const audio=createChapterAudio();await audio.unlock();const ctx=Context.instances.at(-1);
    await waitFor(()=>audio.status.loadedClips.length>=12);
    const advance=seconds=>{for(let n=0;n<seconds-.001;n+=.05){if(ctx.state==='running')ctx.currentTime+=.05;for(const source of ctx.sources)if(!source.ended&&(source.cancelled||source.endAt<=ctx.currentTime)){source.ended=true;source.onended?.();}audio.update(.05);}};
    return{audio,ctx,advance};
  }
  await t.test('all 45 shipped lines have real compact mono PCM clips and exact plain-language PA text',async()=>{
    const lines=JSON.parse(await readFile(new URL('../v60/media/voice-lines.json',import.meta.url),'utf8'));
    assert.equal(lines.lines.length,45);let bytes=0;
    for(const line of lines.lines){
      const b=await readFile(new URL(DEFAULT_AUDIO_CLIPS[line.id]));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');
      assert.equal(line.channels,1);assert.equal(line.sampleRate,16000);assert.ok(line.durationSeconds>.5&&line.durationSeconds<7);assert.ok(line.peakPCM16>3000&&line.peakPCM16<32767);bytes+=b.length;
    }
    assert.ok(bytes<3_000_000);assert.equal(lines.actorRecording,false);
    assert.equal(AUDIO_STATUS.observerLines[0],'049번. 깨어났다.');assert.equal(AUDIO_STATUS.feedingLine,'먹이를 지급합니다.');
    assert.equal(AUDIO_STATUS.exteriorLine,'049번. 밖으로 나왔다. 계속 지켜봐.');
    assert.ok(!/프로토콜|조건화|외부 환경 적응/.test(Object.values(AUDIO_STATUS).join(' ')));
  });
  await t.test('zone preload is bounded; built-in prologue narration plays and is cancelled on skip',async()=>{
    const{audio,ctx,advance}=await fixture();assert.equal(audio.status.loadedClips.length,12);assert.deepEqual(audio.status.failedClips,[]);
    assert.equal(audio.status.exteriorAvailable,false);audio.beginPrologue();await waitFor(()=>audio.status.loadedClips.includes('IntroRegister'));
    const captions=[],voice=audio.speakLine('IntroQuestion',{text:'비둘기 새끼를 본 적이 있나요?',onCaption:s=>captions.push(s)});advance(.1);
    assert.equal(audio.getDiagnostics().narrationActive,'IntroQuestion');assert.ok(ctx.sources.some(s=>s.buffer&&!s.cancelled));assert.deepEqual(captions,['비둘기 새끼를 본 적이 있나요?']);
    audio.stopPrologue();assert.equal((await voice).cancelled,true);assert.equal(audio.getDiagnostics().narrationActive,null);audio.dispose();
  });
  await t.test('intro registration is a local PA; completed actor narration is honestly marked synthetic',async()=>{
    const{audio,ctx,advance}=await fixture();audio.beginPrologue();await waitFor(()=>audio.status.loadedClips.includes('IntroRegister'));
    const captions=[],registration=audio.speakIntroRegister(s=>captions.push(s));advance(.1);assert.deepEqual(captions,['049번. 확인.']);advance(4);
    const result=await registration;assert.equal(result.recorded,true);assert.equal(result.synthetic,true);
    audio.stopPrologue();const wake=audio.speakLine('YoonseoWake',{text:'여기가 어디야? 누가 나를 여기 가둔 거야?'});advance(5);assert.equal((await wake).synthetic,true);audio.dispose();
  });
  await t.test('wet details are finite, spatial, paused and suppressed during authored silence',async()=>{
    const{audio,ctx,advance}=await fixture();const before=ctx.panners.length;
    audio.play('glass-scratch',[0,1.2,6.1]);audio.play('water-drip',[-1,2.2,1]);audio.play('pipe-rattle',[1,1,-3]);assert.ok(ctx.panners.length>before);
    advance(4);assert.equal(audio.getDiagnostics().activeSources,0);
    for(let i=0;i<20;i++){advance(9);assert.ok(audio.getDiagnostics().activeSources<20);}
    const count=ctx.sources.length;audio.setPaused(true);advance(60);assert.equal(ctx.sources.length,count);audio.setPaused(false);
    audio.setAmbientMode('silent');const silent=ctx.sources.length;advance(80);assert.equal(ctx.sources.length,silent);assert.equal(audio.getDiagnostics().activeSources,0);audio.dispose();
  });
  await t.test('ending does not truncate the new two-part PA and silence clears all late tails',async()=>{
    const{audio,ctx,advance}=await fixture();audio.beginStreet();await waitFor(()=>audio.status.exteriorAvailable);audio.beginExternalObservation();
    const captions=[],ending=audio.speakExterior(s=>captions.push(s));advance(.2);assert.deepEqual(captions,[AUDIO_STATUS.exteriorLine]);audio.setPaused(true);advance(15);assert.equal(captions.length,1);
    audio.setPaused(false);advance(5);const result=await ending;assert.equal(result.recorded,true);assert.equal(result.synthetic,true);assert.equal(result.cancelled,false);
    audio.play('ending-blackout');assert.equal(audio.getDiagnostics().activeSources,0);const count=ctx.sources.length;advance(40);assert.equal(ctx.sources.length,count);audio.dispose();
  });
  await t.test('cancelled slow narration cannot restart after reset or leak into another chapter',async()=>{
    const{audio,ctx,advance}=await fixture();delayURL='https://example.invalid/actor.wav';releaseFetch=null;
    await audio.configureVoices({YoonseoOutside:delayURL});const pending=audio.speakLine('YoonseoOutside',{text:'나온 건가?'});await waitFor(()=>releaseFetch);audio.reset();assert.equal((await pending).cancelled,true);
    const count=ctx.sources.length;releaseFetch();await waitFor(()=>audio.status.narrationAvailable.includes('YoonseoOutside'));advance(1);assert.equal(ctx.sources.length,count);audio.dispose();delayURL=null;
  });
  await t.test('human recordings remain spatial and bounded, and PA stops their separate bus and tails',async()=>{
    const{audio,ctx,advance}=await fixture();audio.setZone('farm');audio.setFacilitySoundscapeEnabled(true);
    await audio.prepareHumanVoices(['HumanPlea01','HumanPlea02','HumanPlea03']);
    assert.equal(audio.hasHumanClip('HumanPlea01'),true);assert.equal(audio.hasHumanClip('unknown'),false);
    const one=audio.playHuman('HumanPlea01',[-8,1,-31],{gain:.3,lowpass:850});
    const two=audio.playHuman('HumanPlea02',[6,3,-35],{rate:.92});
    assert.ok(one&&two);assert.equal(one.synthetic,true);assert.equal(audio.getDiagnostics().humanSources,2);
    assert.equal(audio.playHuman('HumanPlea03',[0,1,-4]),null,'Maximum two active human voices');
    assert.equal(ctx.panners.at(-1).positionX.value,6);
    audio.setPaused(true);advance(9);assert.equal(one.active,true);audio.setPaused(false);
    await waitFor(()=>audio.status.feedingAvailable);const priorConvolvers=ctx.convolvers.length;
    const pa=audio.speakFeeding();assert.equal(one.active,false);assert.equal(two.active,false);assert.equal(audio.getDiagnostics().humanSources,0);
    assert.ok(ctx.convolvers.length>priorConvolvers,'PA clears the human reverb delay line');
    assert.equal(audio.playHuman('HumanPlea03',[0,1,-4]),null);advance(4);await pa;
    const next=audio.playHuman('HumanPlea03',[0,1,-4]);assert.ok(next);audio.silenceBlackout();assert.equal(next.active,false);advance(.3);
    assert.equal(audio.playHuman('HumanPlea01',[0,1,-4]),null);audio.dispose();
  });
  await t.test('soundscape ownership disables old automatic detail loops and stopped preloads cannot emit late voices',async()=>{
    const{audio,ctx,advance}=await fixture();audio.setZone('corridor');audio.setFacilitySoundscapeEnabled(true);
    const sources=ctx.sources.length;advance(90);assert.equal(ctx.sources.length,sources,'No duplicate old detail or corridor scheduler');
    delayURL='https://example.invalid/human.wav';releaseFetch=null;await audio.configureVoices({HumanPlea04:delayURL});
    const loading=audio.prepareHumanVoices(['HumanPlea04']);await waitFor(()=>releaseFetch);audio.stopHuman();audio.reset();
    releaseFetch();await loading;assert.equal(audio.getDiagnostics().humanSources,0);assert.equal(ctx.sources.length,sources);
    audio.dispose();delayURL=null;
  });

});
