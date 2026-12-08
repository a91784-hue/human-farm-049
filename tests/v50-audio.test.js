import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createChapterAudio, AUDIO_STATUS, DEFAULT_AUDIO_CLIPS } from '../v50/chapter01/audio.js';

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


test('V50 staged audio, outdoor relief and final observation', async t => {
  const original={AudioContext:globalThis.AudioContext,fetch:globalThis.fetch,speechSynthesis:globalThis.speechSynthesis};
  globalThis.AudioContext=Context;
  globalThis.speechSynthesis={speak(){throw Error('Runtime TTS is not used for actor lines or PA');}};
  const fetched=[];let delayURL=null,releaseFetch=null;
  globalThis.fetch=async url=>{
    fetched.push(String(url));
    if(String(url)===delayURL)await new Promise(resolve=>releaseFetch=resolve);
    try{const b=await readFile(String(url)===delayURL?new URL(DEFAULT_AUDIO_CLIPS.help):new URL(url));return{ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};}
    catch{return{ok:false,status:404};}
  };
  t.after(()=>Object.assign(globalThis,original));
  async function waitFor(predicate){for(let i=0;i<100&&!predicate();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(predicate(),'audio resource did not settle');}
  async function fixture({beforeUnlock}={}){
    const audio=createChapterAudio();beforeUnlock?.(audio);await audio.unlock();const ctx=Context.instances.at(-1);
    await waitFor(()=>audio.status.loadedClips.filter(name=>['pigeon','flutter','city','roomTone'].includes(name)).length===4);
    const advance=seconds=>{for(let n=0;n<seconds-.001;n+=.05){if(ctx.state==='running')ctx.currentTime+=.05;for(const source of ctx.sources)if(!source.ended&&(source.cancelled||source.endAt<=ctx.currentTime)){source.ended=true;source.onended?.();}audio.update(.05);}};
    return{audio,ctx,advance};
  }
  await t.test('boot decodes only shared recordings; relevant zones prepare exact PA files',async()=>{
    const{audio}=await fixture();assert.equal(audio.status.loadedClips.length,4);assert.deepEqual(audio.status.failedClips,[]);
    audio.setZone('corridor');await waitFor(()=>audio.status.helpAvailable);assert.equal(audio.status.loadedClips.length,5);
    audio.beginCurtainReveal();await waitFor(()=>audio.status.observerAvailable);
    audio.setZone('farm');await waitFor(()=>audio.status.feedingAvailable&&audio.status.deviationAvailable);
    assert.equal(audio.status.exteriorAvailable,false);audio.dispose();
  });
  await t.test('stairs recede into outdoor ambience without indoor hum or unbounded layers',async()=>{
    const{audio,ctx,advance}=await fixture();audio.beginStairs([12,1,-49]);assert.equal(audio.getDiagnostics().zone,'stairs');
    const alarms=ctx.sources.filter(source=>source.endAt>ctx.currentTime);assert.ok(alarms.length>0);
    audio.beginStreet([38,3.5,-47]);advance(.1);assert.equal(audio.getDiagnostics().streetActive,true);assert.equal(audio.getDiagnostics().zone,'street');
    assert.ok(alarms.every(source=>source.cancelled));
    const sourceCount=ctx.sources.length;advance(8);assert.equal(ctx.sources.length,sourceCount);assert.equal(audio.getDiagnostics().activeSources,0);
    advance(3);assert.ok(ctx.sources.length>sourceCount);assert.ok(audio.getDiagnostics().activeSources<5);
    const count=ctx.sources.length;audio.setPaused(true);advance(40);assert.equal(ctx.sources.length,count);audio.setPaused(false);
    audio.dispose();
  });
  await t.test('restoring outside before AudioContext unlock still starts a finite city phrase',async()=>{
    const{audio,advance}=await fixture({beforeUnlock:a=>a.beginStreet([38,3.5,-47])});advance(.1);
    assert.equal(audio.getDiagnostics().streetActive,true);assert.ok(audio.getDiagnostics().activeSources>0);
    audio.dispose();
  });
  await t.test('outside silence cancels wings and traffic, survives incidental zone/mode calls, and reset releases it',async()=>{
    const{audio,ctx,advance}=await fixture();audio.beginStreet();advance(.1);audio.play('street-flock',[34,8,-48]);
    assert.ok(audio.getDiagnostics().activeSources>0);const oldConvolver=ctx.convolvers.find(c=>c.connections.size>0&&!c.disconnected);
    audio.beginExternalObservation();assert.equal(audio.getDiagnostics().activeSources,0);assert.equal(audio.getDiagnostics().mode,'silent');
    audio.setZone('street');audio.setAmbientMode('normal');audio.startCityLoop();advance(30);
    assert.equal(audio.getDiagnostics().zone,'external');assert.equal(audio.getDiagnostics().mode,'silent');assert.equal(audio.getDiagnostics().activeSources,0);
    assert.equal(audio.play('street-near-pigeon'),null);assert.ok(oldConvolver.disconnected);
    audio.reset();assert.equal(audio.getDiagnostics().exteriorSilence,false);audio.beginStreet();advance(.1);assert.ok(audio.getDiagnostics().activeSources>0);audio.dispose();
  });
  await t.test('final PA uses the exact temporary local Heami line, honors pause and leaves silence at blackout',async()=>{
    const{audio,ctx,advance}=await fixture();audio.beginStreet();await waitFor(()=>audio.status.exteriorAvailable);audio.beginExternalObservation();
    assert.equal(AUDIO_STATUS.exteriorLine,'049번. 외부 환경 적응 실험 개시.');
    const captions=[],announcement=audio.speakExterior(text=>captions.push(text));advance(.2);
    assert.deepEqual(captions,['049번. 외부 환경 적응 실험 개시.']);assert.ok(ctx.sources.some(s=>s.buffer?.byteLength===134670));
    audio.setPaused(true);advance(20);assert.equal(captions.length,1);audio.setPaused(false);advance(5);
    const result=await announcement;assert.equal(result.recorded,true);assert.equal(result.synthetic,true);assert.equal(result.cancelled,false);
    assert.match(result.source,/temporary/);audio.play('ending-blackout');assert.equal(audio.getDiagnostics().activeSources,0);audio.dispose();
  });
  await t.test('optional actor voices load on first use; missing Outside stays caption only',async()=>{
    const{audio,ctx,advance}=await fixture();const captions=[],before=ctx.sources.length;
    const missing=audio.speakLine('YoonseoOutside',{text:'…나온 건가?',duration:2,onCaption:s=>captions.push(s)});advance(.1);
    assert.deepEqual(captions,['…나온 건가?']);assert.equal(ctx.sources.length,before);advance(2);assert.equal((await missing).recorded,false);
    const requestCount=fetched.length;await audio.configureVoices({YoonseoOutside:DEFAULT_AUDIO_CLIPS.help});assert.equal(fetched.length,requestCount);
    const loaded=audio.speakLine('YoonseoOutside',{text:'…나온 건가?'});await waitFor(()=>audio.status.narrationAvailable.includes('YoonseoOutside'));
    assert.ok(ctx.sources.some(s=>s.buffer?.byteLength===175886&&!s.cancelled));advance(8);assert.equal((await loaded).recorded,true);audio.dispose();
  });
  await t.test('late voice downloads cannot leak after reset or restart a caption already underway',async()=>{
    const{audio,ctx,advance}=await fixture();delayURL='https://example.invalid/late-actor.wav';releaseFetch=null;
    await audio.configureVoices({YoonseoOutside:delayURL});const pending=audio.speakLine('YoonseoOutside',{text:'…나온 건가?'});
    await waitFor(()=>typeof releaseFetch==='function');advance(1.1);const before=ctx.sources.length;releaseFetch();await waitFor(()=>audio.status.narrationAvailable.includes('YoonseoOutside'));
    assert.equal(ctx.sources.length,before);advance(3);assert.equal((await pending).recorded,false);
    delayURL='https://example.invalid/cancelled-actor.wav';releaseFetch=null;await audio.configureVoices({YoonseoOutside:delayURL});const cancelled=audio.speakLine('YoonseoOutside',{text:'…나온 건가?'});
    await waitFor(()=>typeof releaseFetch==='function');audio.reset();const after=ctx.sources.length;releaseFetch();await waitFor(()=>audio.status.narrationAvailable.includes('YoonseoOutside'));
    assert.equal((await cancelled).cancelled,true);assert.equal(ctx.sources.length,after);delayURL=null;audio.dispose();
  });
  await t.test('ending world cut does not leave a caption or PA after cancellation',async()=>{
    const{audio,advance}=await fixture();audio.beginStreet();await waitFor(()=>audio.status.exteriorAvailable);audio.beginExternalObservation();
    const captions=[],pending=audio.speakExterior(s=>captions.push(s));advance(.2);audio.stopEnding();assert.equal((await pending).cancelled,true);
    assert.equal(captions.at(-1),'');assert.equal(audio.getDiagnostics().activeSources,0);assert.equal(audio.getDiagnostics().exteriorSilence,false);audio.dispose();
  });
});
