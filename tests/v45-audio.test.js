import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createChapterAudio, AUDIO_STATUS, DEFAULT_AUDIO_CLIPS } from '../v45/chapter01/audio.js';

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

test('V45 audio routing and authored-clock lifecycle', async t => {
  const original = { AudioContext: globalThis.AudioContext, fetch: globalThis.fetch, speechSynthesis: globalThis.speechSynthesis };
  globalThis.AudioContext = Context;
  globalThis.speechSynthesis = { speak() { throw Error('Human narration must not call browser TTS'); } };
  globalThis.fetch = async url => {
    try { const b = await readFile(new URL(url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; }
    catch { return { ok: false, status: 404 }; }
  };
  t.after(() => Object.assign(globalThis, original));
  async function fixture() {
    const audio = createChapterAudio(); await audio.unlock(); const ctx = Context.instances.at(-1);
    for (let i = 0; i < 100 && audio.status.loadedClips.length < 8; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(audio.status.loadedClips.length, 8); assert.deepEqual(audio.status.failedClips, []);
    const advance = seconds => {
      for (let elapsed = 0; elapsed < seconds - .001; elapsed += .05) {
        if (ctx.state === 'running') ctx.currentTime += .05;
        for (const source of ctx.sources) if (!source.ended && (source.cancelled || source.endAt <= ctx.currentTime)) { source.ended = true; source.onended?.(); }
        audio.update(.05);
      }
    };
    return { audio, ctx, advance };
  }

  await t.test('actual default files and existing PA wording remain valid', async () => {
    const { audio, ctx, advance } = await fixture();
    assert.deepEqual(AUDIO_STATUS.observerLines, ['049번. 기상 확인.']);
    assert.equal(AUDIO_STATUS.feedingLine, '정기 급여를 시작합니다.');
    const captions = [], voice = audio.speakFeeding(text => captions.push(text));
    advance(4); assert.equal((await voice).synthetic, true);
    assert.ok(captions.includes('정기 급여를 시작합니다.'));
    assert.ok(ctx.sources.some(source => source.buffer?.byteLength === 93198));
    audio.dispose();
  });

  await t.test('prologue skip cancels queued sources and its reverb without cancelling gameplay cues', async () => {
    const { audio, ctx, advance } = await fixture();
    audio.startCityLoop(); const oldCity = ctx.sources.at(-1);
    assert.equal(audio.beginPrologue(), true); assert.equal(oldCity.cancelled, true);
    const prologueStart = ctx.sources.length;
    for (const name of ['prologue-city', 'prologue-notice', 'prologue-follow']) assert.ok(audio.play(name), name);
    const prologueSources = ctx.sources.slice(prologueStart);
    const oldConvolver = ctx.convolvers.at(-1);
    const before = ctx.sources.length; audio.play('step'); const unrelated = ctx.sources.slice(before);
    audio.setPaused(true); const now = ctx.currentTime; advance(6); assert.equal(ctx.currentTime, now);
    assert.equal(audio.play('prologue-register'), null);
    audio.stopPrologue(); assert.equal(audio.status.prologueActive, false);
    assert.equal(audio.getDiagnostics().prologueSources, 0);
    assert.ok(prologueSources.every(source => source.cancelled));
    assert.ok(unrelated.every(source => !source.cancelled));
    assert.equal(oldConvolver.disconnected, true); assert.equal(oldConvolver.connections.size, 0);
    audio.setPaused(false); advance(9); assert.equal(audio.getDiagnostics().prologueSources, 0);
    audio.beginPrologue(); assert.ok(audio.play('prologue-register'));
    const currentSources = audio.getDiagnostics().prologueSources; assert.ok(currentSources > 0);
    const beforeAbduction = ctx.sources.length;
    audio.play('prologue-abduction');
    assert.ok(ctx.sources.slice(beforeAbduction).every(source => Number.isFinite(source.endAt) && source.endAt < ctx.currentTime + 1));
    audio.play('prologue-silence'); assert.equal(audio.getDiagnostics().prologueSources, 0);
    const zeroGates = ctx.gains.filter(g => g.gain.events.some(e => e[0] === 'set' && e[1] === 0 && e[2] === ctx.currentTime));
    assert.ok(zeroGates.length >= 2); audio.dispose();
  });

  await t.test('presence cues share a sparse cooldown and have bounded source lifetimes', async () => {
    const { audio, ctx, advance } = await fixture();
    audio.play('room-wall-motion', [-2, 1.5, 0]); const sources = ctx.sources.length;
    for (let i = 0; i < 100; i++) { audio.play('room-watch', [1, 1.5, 3]); audio.play('corridor-follow'); }
    assert.equal(ctx.sources.length, sources);
    advance(8.1); const index = ctx.sources.length, panners = ctx.panners.length;
    audio.play('corridor-follow', [0, 1, 9], { to: [1, 1.7, 2] });
    assert.ok(ctx.panners.slice(panners).some(p => p.positionZ.events.some(e => e[0] === 'linear' && e[1] === 2)));
    assert.ok(ctx.sources.slice(index).every(source => Number.isFinite(source.endAt) && source.endAt < ctx.currentTime + 4));
    advance(4); assert.equal(audio.getDiagnostics().activeSources, 0);
    for (const name of ['locked-outside', 'surveillance-warning', 'surveillance-caught']) assert.ok(audio.play(name, [0, 2, -5]));
    audio.reset(); assert.equal(audio.getDiagnostics().activeSources, 0);
    assert.ok(audio.play('room-watch')); audio.dispose();
  });

  await t.test('missing human clips use captions only, and pause freezes their expiry', async () => {
    const { audio, ctx, advance } = await fixture(), captions = [];
    const count = ctx.sources.length;
    const line = audio.speakLine('YoonseoWake', { text: '여긴 어디지?', duration: 2, onCaption: text => captions.push(text) });
    advance(.1); assert.deepEqual(captions, ['여긴 어디지?']); assert.equal(ctx.sources.length, count);
    audio.setPaused(true); advance(10); assert.deepEqual(captions, ['여긴 어디지?']);
    audio.setPaused(false); advance(2); assert.deepEqual(captions, ['여긴 어디지?', '']);
    assert.deepEqual(await line, { recorded: false, synthetic: false, cancelled: false });
    const sceneOnly = audio.speakLine('scene-without-voice-id', { text: '밖에서 잠겼어.', onCaption: text => captions.push(text) });
    advance(.1); assert.equal(captions.at(-1), '밖에서 잠겼어.');
    audio.reset(); assert.equal((await sceneOnly).cancelled, true); assert.equal(captions.at(-1), ''); audio.dispose();
  });

  await t.test('supplied actor recording is accepted by configureVoices and yields to PA/reset', async () => {
    const { audio, ctx, advance } = await fixture();
    await audio.configureVoices({ YoonseoDoor: DEFAULT_AUDIO_CLIPS.help });
    assert.ok(audio.status.narrationAvailable.includes('YoonseoDoor'));
    const line = audio.speakLine('YoonseoDoor', { text: '밖에서 잠겼어.' }); const actor = ctx.sources.at(-1);
    assert.equal(actor.buffer.byteLength, 175886); advance(.3);
    const announcement = audio.speakObserver(); assert.equal((await line).cancelled, true); assert.equal(actor.cancelled, true);
    const deferred = await audio.speakLine('YoonseoWake', { text: '여긴 어디지?' }); assert.equal(deferred.deferred, true);
    audio.reset(); assert.equal((await announcement).cancelled, true);
    const next = audio.speakLine('YoonseoDoor', { text: '밖에서 잠겼어.' }); advance(8);
    assert.deepEqual(await next, { recorded: true, synthetic: false, cancelled: false });
    audio.dispose(); audio.dispose(); assert.equal(ctx.state, 'closed');
  });
});
