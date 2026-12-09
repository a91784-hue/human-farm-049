/**
 * Shared chapter positional audio. Pigeon, wings, city and room tone are licensed
 * field recordings; remaining effects are authored procedural sound design.
 * Supply licensed recordings through { clips: { step: '...', observer1: '...',
 * help: '...' } }. See assets/audio/CREDITS.md for recording provenance.
 */
export const AUDIO_STATUS = Object.freeze({
  effects: 'licensed field recordings with authored positional wet-basement and mechanical effects',
  observerVoice: 'built-in Korean system synthesis; fixed locally rendered audio clips',
  observerLines: ['049번. 깨어났다.'],
  feedingLine: '먹이를 지급합니다.',
  deviationLine: '049번이 사라졌습니다. 출입문을 닫습니다.',
  exteriorLine: '049번. 밖으로 나왔다. 계속 지켜봐.',
});

export const DEFAULT_AUDIO_CLIPS = Object.freeze({
  pigeon: new URL('../../chapter01/assets/audio/pigeon-coo.ogg', import.meta.url).href,
  flutter: new URL('../../chapter01/assets/audio/pigeon-flap.ogg', import.meta.url).href,
  city: new URL('../../chapter01/assets/audio/city-loop.ogg', import.meta.url).href,
  roomTone: new URL('../../chapter01/assets/audio/room-tone.ogg', import.meta.url).href,
  "IntroQuestion": new URL('../media/voices/IntroQuestion.wav', import.meta.url).href,
  "IntroCuriosity": new URL('../media/voices/IntroCuriosity.wav', import.meta.url).href,
  "IntroFollow": new URL('../media/voices/IntroFollow.wav', import.meta.url).href,
  "YoonseoWake": new URL('../media/voices/YoonseoWake.wav', import.meta.url).href,
  "YoonseoDoor": new URL('../media/voices/YoonseoDoor.wav', import.meta.url).href,
  "YoonseoPhone": new URL('../media/voices/YoonseoPhone.wav', import.meta.url).href,
  "YoonseoEscape": new URL('../media/voices/YoonseoEscape.wav', import.meta.url).href,
  "YoonseoCorridor": new URL('../media/voices/YoonseoCorridor.wav', import.meta.url).href,
  "YoonseoVoiceStopped": new URL('../media/voices/YoonseoVoiceStopped.wav', import.meta.url).href,
  "YoonseoWatched": new URL('../media/voices/YoonseoWatched.wav', import.meta.url).href,
  "YoonseoKeepMoving": new URL('../media/voices/YoonseoKeepMoving.wav', import.meta.url).href,
  "YoonseoRecognize": new URL('../media/voices/YoonseoRecognize.wav', import.meta.url).href,
  "YoonseoRecords": new URL('../media/voices/YoonseoRecords.wav', import.meta.url).href,
  "YoonseoOpened": new URL('../media/voices/YoonseoOpened.wav', import.meta.url).href,
  "YoonseoMyRoom": new URL('../media/voices/YoonseoMyRoom.wav', import.meta.url).href,
  "YoonseoFarmHumans": new URL('../media/voices/YoonseoFarmHumans.wav', import.meta.url).href,
  "YoonseoFarmTruth": new URL('../media/voices/YoonseoFarmTruth.wav', import.meta.url).href,
  "YoonseoThreat": new URL('../media/voices/YoonseoThreat.wav', import.meta.url).href,
  "YoonseoEscapeNow": new URL('../media/voices/YoonseoEscapeNow.wav', import.meta.url).href,
  "YoonseoOutside": new URL('../media/voices/YoonseoOutside.wav', import.meta.url).href,
  "observer1": new URL('../media/voices/observer1.wav', import.meta.url).href,
  "feeding": new URL('../media/voices/feeding.wav', import.meta.url).href,
  "deviation": new URL('../media/voices/deviation.wav', import.meta.url).href,
  "observerExterior": new URL('../media/voices/observerExterior.wav', import.meta.url).href,
  "IntroRegister": new URL('../media/voices/IntroRegister.wav', import.meta.url).href,
  "help": new URL('../media/voices/help.wav', import.meta.url).href,

  "YoonseoClothes": new URL('../media/voices/YoonseoClothes.wav', import.meta.url).href,
  "YoonseoEarTag": new URL('../media/voices/YoonseoEarTag.wav', import.meta.url).href,
  "YoonseoNumber": new URL('../media/voices/YoonseoNumber.wav', import.meta.url).href,
  "YoonseoMustEscape": new URL('../media/voices/YoonseoMustEscape.wav', import.meta.url).href,
  "Subject048Outside": new URL('../media/voices/Subject048Outside.wav', import.meta.url).href,
  "Subject048Hush": new URL('../media/voices/Subject048Hush.wav', import.meta.url).href,
  "Subject048Warning": new URL('../media/voices/Subject048Warning.wav', import.meta.url).href,
  "HumanPlea01": new URL('../media/voices/HumanPlea01.wav', import.meta.url).href,
  "HumanPlea02": new URL('../media/voices/HumanPlea02.wav', import.meta.url).href,
  "HumanPlea03": new URL('../media/voices/HumanPlea03.wav', import.meta.url).href,
  "HumanPlea04": new URL('../media/voices/HumanPlea04.wav', import.meta.url).href,
  "HumanPlea05": new URL('../media/voices/HumanPlea05.wav', import.meta.url).href,
  "HumanPlea06": new URL('../media/voices/HumanPlea06.wav', import.meta.url).href,
  "HumanPlea07": new URL('../media/voices/HumanPlea07.wav', import.meta.url).href,
  "HumanPlea08": new URL('../media/voices/HumanPlea08.wav', import.meta.url).href,
  "HumanPlea09": new URL('../media/voices/HumanPlea09.wav', import.meta.url).href,
  "HumanPlea10": new URL('../media/voices/HumanPlea10.wav', import.meta.url).href,
  "HumanPlea11": new URL('../media/voices/HumanPlea11.wav', import.meta.url).href,
  "HumanPlea12": new URL('../media/voices/HumanPlea12.wav', import.meta.url).href,

});

const clamp = (n, low, high) => Math.max(low, Math.min(high, Number(n) || 0));
const VOICE_KEYS = ['observer1', 'help', 'feeding', 'deviation', 'observerExterior', 'IntroRegister'];
export const NARRATION_KEYS = Object.freeze(["IntroQuestion", "IntroCuriosity", "IntroFollow", "YoonseoWake", "YoonseoDoor", "YoonseoPhone", "YoonseoEscape", "YoonseoCorridor", "YoonseoVoiceStopped", "YoonseoWatched", "YoonseoKeepMoving", "YoonseoRecognize", "YoonseoRecords", "YoonseoOpened", "YoonseoMyRoom", "YoonseoFarmHumans", "YoonseoFarmTruth", "YoonseoThreat", "YoonseoEscapeNow", "YoonseoOutside", "YoonseoClothes", "YoonseoEarTag", "YoonseoNumber", "YoonseoMustEscape", "Subject048Outside", "Subject048Hush", "Subject048Warning"]);
export const HUMAN_VOICE_KEYS = Object.freeze(["HumanPlea01", "HumanPlea02", "HumanPlea03", "HumanPlea04", "HumanPlea05", "HumanPlea06", "HumanPlea07", "HumanPlea08", "HumanPlea09", "HumanPlea10", "HumanPlea11", "HumanPlea12", "Subject048Outside", "Subject048Hush", "Subject048Warning"]);
const NARRATIVE_COOLDOWNS = Object.freeze({'locked-outside':1.1,'room-wall-motion':8,'room-watch':8,'corridor-follow':8,'surveillance-warning':.7,'surveillance-caught':3});
const ROOM_PROFILES = Object.freeze({
  room: [.48, 3.7, .09], facility: [3.1, 2.8, .21], corridor: [1.5, 3.3, .17], control: [.64, 3.9, .07],
  farm: [3.7, 3.2, .22], service: [1.75, 3.7, .14], stairs: [2.6, 3.2, .18], street: [.32,4.6,.025], external: [.18,4.8,.012],
});
const CUE_GROUPS = Object.freeze({
  'approaching-wings': 'moving-wings', 'moving-wings': 'moving-wings', 'tense-breath': 'breathing',
  'farm-reveal': 'industrial', 'feed-mechanism': 'industrial', 'feed-signal': 'signal', 'condition-signal': 'signal',
  emergency: 'alarm', 'security-lock': 'barrier', gate: 'barrier', 'distant-cough': 'distant-human',
  'locked-outside':'door-fact', 'room-wall-motion':'narrative-presence','room-watch':'narrative-presence',
  'corridor-follow':'narrative-presence','surveillance-warning':'surveillance','surveillance-caught':'surveillance',
  'prologue-city':'prologue-bed','prologue-notice':'prologue-presence','prologue-follow':'prologue-presence',
  'prologue-abduction':'prologue-impact','prologue-register':'prologue-register',
  'stair-alarm':'alarm','exterior-door':'barrier','street-distant':'outdoor-bed',
  'street-near-pigeon':'outdoor-near','street-flock':'outdoor-flock',
  'water-drip':'wet-detail','pipe-rattle':'wet-detail','electric-crackle':'wet-detail',
  'glass-scratch':'near-glass','prologue-title':'prologue-impact',
});

export function createChapterAudio({ clips = {}, volume = 0.65 } = {}) {
  let ctx, master, ambience, effects, voice, reverbSend, reverbReturn, convolver, humanBus, humanWet, humanConvolver;
  let prologueEffects, prologueReverb, prologueWet, prologueImpulse, narrationBus, narration=null, prologueActive=false, prologuePreviousMode='normal';
  const cueLastAt=new Map(), humanHandles=new Set();
  let paused = false, disposed = false, zone = 'room', mode = 'normal';
  let level = clamp(volume, 0, 1), elapsed = 0, nextLoop = Infinity, nextCoo = 5;
  let noiseBuffer, ambientNodes = [], speech = null, helpSpeech = null, sequence = 0, recordedRoom = null;
  let nextDetail=4.7, detailIndex=0, facilitySoundscapeEnabled=false;
  let nextCorridorTick = 8.7, silenceEnd = Infinity, quietAt = Infinity, tension = 0, helpLoop = null;
  let machineryLevel = 1, streetActive=false, exteriorSilence=false, nextStreet=Infinity, streetPhrase=0, pendingStairAlarm=null;
  let cityPosition = [0, 1.4, 7];
  const buffers = new Map(), loads = new Map(), active = new Set(), impulseCache = new Map(), clipRevisions = new Map(), cueGroups = new Map();
  const suppliedVoices = new Set([...VOICE_KEYS,...NARRATION_KEYS,...HUMAN_VOICE_KEYS].filter(key => clips[key]));
  const listenerPosition = [0, 1.6, 3], listenerForward = [0, 0, -1];
  const sourceURLs = { ...DEFAULT_AUDIO_CLIPS, ...clips };
  const status = {
    supported: typeof globalThis.AudioContext === 'function' || typeof globalThis.webkitAudioContext === 'function',
    unlocked: false, recordedObserver: false, observerAvailable: false, helpAvailable: false, feedingAvailable: false, deviationAvailable: false, exteriorAvailable:false,
    voiceKind: suppliedVoices.size ? 'supplied audio' : 'built-in Korean system synthesis',
    recordedEffects: [], loadedClips: [], failedClips: [], prologueActive:false, narrationAvailable:[], humanAvailable:[], humanVoiceFallback:'built-in synthesized Korean voices; captions if a file cannot decode', ...AUDIO_STATUS,
  };

  function ramp(param, target, duration = 0.12) {
    if (!ctx) return;
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(target, now + duration);
  }

  function makeNoise(seconds = 3) {
    const result = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = result.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = (brown + (Math.random() * 2 - 1) * 0.02) / 1.02;
      data[i] = brown * 3.5 + (Math.random() * 2 - 1) * 0.18;
    }
    return result;
  }

  function impulse(duration, decay) {
    const result = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = result.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.34;
      }
    }
    return result;
  }

  function updateRoom() {
    if (!ctx) return;
    const settings = ROOM_PROFILES[zone];
    if (!impulseCache.has(zone)) impulseCache.set(zone, impulse(settings[0], settings[1]));
    convolver.buffer = impulseCache.get(zone);
    if(humanConvolver)humanConvolver.buffer=impulseCache.get(zone);
    ramp(reverbSend.gain, settings[2]);
    const motor = ambientNodes[2]?.nodes.find(node => 'panningModel' in node);
    if (motor) {
      const position = zone === 'corridor' ? [0,2.2,-8] : zone === 'control' ? [-1,1,-22] : ['farm','service','stairs'].includes(zone) ? [listenerPosition[0]+3,listenerPosition[1]+2.5,listenerPosition[2]-9] : [0,4,18];
      if (motor.positionX) { motor.positionX.value=position[0];motor.positionY.value=position[1];motor.positionZ.value=position[2]; }
      else motor.setPosition(...position);
    }
  }

  function spatialOutput(bus, position) {
    const send = ctx.createGain();
    if (position) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 1.3;
      p.maxDistance = 60;
      p.rolloffFactor = 0.65;
      if (p.positionX) {
        p.positionX.value = position[0]; p.positionY.value = position[1]; p.positionZ.value = position[2];
      } else p.setPosition(...position);
      send.connect(p); p.connect(bus);
      return { input: send, nodes: [send, p] };
    }
    send.connect(bus);
    return { input: send, nodes: [send] };
  }

  function track(source, nodes, endAt) {
    const panner = nodes.find(node => 'panningModel' in node);
    const record = { source, nodes, endAt,
      setPosition(position) {
        if (!panner) return;
        if (panner.positionX) for (const [i, axis] of ['positionX','positionY','positionZ'].entries()) { panner[axis].cancelScheduledValues(ctx.currentTime); panner[axis].setValueAtTime(Number(position[i]) || 0, ctx.currentTime); }
        else panner.setPosition(...position);
      },
      moveTo(position, duration = 1, delay = 0) {
        if (!panner) return;
        const start = ctx.currentTime + Math.max(0, delay), end = start + Math.max(.02, duration);
        if (panner.positionX) for (const [i, axis] of ['positionX','positionY','positionZ'].entries()) { const param=panner[axis];param.cancelScheduledValues(ctx.currentTime);param.setValueAtTime(param.value,start);param.linearRampToValueAtTime(Number(position[i]) || 0,end); }
        else panner.setPosition(...position);
      },
      stop() {
      try { source.stop(); } catch {}
      for (const node of nodes) try { node.disconnect(); } catch {}
      active.delete(record);humanHandles.delete(record);
    } };
    active.add(record);
    source.onended = () => {
      for (const node of nodes) try { node.disconnect(); } catch {}
      active.delete(record);humanHandles.delete(record);
    };
    return record;
  }

  function machineryGain() {
    const base = ['street','external'].includes(zone)?0:zone === 'farm' ? .024 + tension * .01 : zone === 'service' ? .016 + tension * .007 : zone === 'stairs' ? .005 : zone === 'control' ? .009 : zone === 'corridor' ? .014 + tension * .009 : mode === 'facility' ? .025 + tension * .014 : 0;
    return base * machineryLevel;
  }

  function envelope(gain, start, duration, amplitude, attack = 0.015) {
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(amplitude, start + Math.min(attack, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(attack + 0.005, duration));
    gain.gain.setValueAtTime(0, start + duration + 0.015);
  }

  function noise({ at = 0, duration = 0.2, gain = 0.05, frequency = 800, q = 0.6, type = 'lowpass', position, bus = effects, attack = 0.015 } = {}) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), fade = ctx.createGain();
    source.buffer = noiseBuffer; source.loop = true;
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
    const output = spatialOutput(bus, position), start = ctx.currentTime + at;
    envelope(fade, start, duration, gain, attack);
    source.connect(filter); filter.connect(fade); fade.connect(output.input);
    source.start(start); source.stop(start + duration + 0.03);
    return track(source, [source, filter, fade, ...output.nodes], start + duration + 0.03);
  }

  function tone({ at = 0, duration = 0.2, gain = 0.025, frequency = 100, endFrequency = frequency, type = 'sine', position, bus = effects, attack = 0.012 } = {}) {
    const source = ctx.createOscillator(), fade = ctx.createGain();
    source.type = type;
    const output = spatialOutput(bus, position), start = ctx.currentTime + at;
    source.frequency.setValueAtTime(frequency, start);
    source.frequency.exponentialRampToValueAtTime(Math.max(10, endFrequency), start + duration);
    envelope(fade, start, duration, gain, attack);
    source.connect(fade); fade.connect(output.input); source.start(start); source.stop(start + duration + 0.03);
    return track(source, [source, fade, ...output.nodes], start + duration + 0.03);
  }

  function bedNoise(frequency, gainValue, position) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), fade = ctx.createGain();
    source.buffer = noiseBuffer; source.loop = true; filter.type = 'lowpass'; filter.frequency.value = frequency;
    fade.gain.value = gainValue;
    const output = spatialOutput(ambience, position);
    source.connect(filter); filter.connect(fade); fade.connect(output.input); source.start();
    return { source, gain: fade, nodes: [source, filter, fade, ...output.nodes] };
  }

  function startAmbience() {
    const fan = bedNoise(390, 0.055, [-2, 2, 0.8]);
    const city = bedNoise(620, 0.014, [0, 2, 9]);
    const machinery = bedNoise(150, 0, [0, 4, 18]);
    const oscillator = ctx.createOscillator(), fade = ctx.createGain();
    oscillator.frequency.value = 49.8; fade.gain.value = 0.009;
    const output = spatialOutput(ambience, [1.5, 0.7, 1.5]);
    oscillator.connect(fade); fade.connect(output.input); oscillator.start();
    ambientNodes = [fan, city, machinery, { source: oscillator, gain: fade, nodes: [oscillator, fade, ...output.nodes] }];
  }

  function startRecordedRoom(buffer) {
    if (disposed || recordedRoom || !ctx) return;
    const source = ctx.createBufferSource(), fade = ctx.createGain();
    source.buffer = buffer; source.loop = true; fade.gain.value = 0;
    // Room tone is diffuse, not a tiny point source tied to the camera.
    source.connect(fade); fade.connect(ambience); source.start();
    recordedRoom = { source, gain: fade, nodes: [source, fade] };
    syncMode();
  }

  function syncMode() {
    if (!ctx) return;
    const mutedBed = mode === 'silent' || mode === 'cinematic';
    ramp(ambience.gain, mutedBed ? 0 : 0.8, mutedBed ? 0.015 : 0.35);
    ramp(effects.gain, mode === 'silent' ? 0 : 1, 0.08);
    ramp(reverbReturn.gain, mode === 'silent' ? 0 : 1, 0.08);
    if (ambientNodes.length) {
      const industrial = ['farm','service','stairs'].includes(zone),outdoors=['street','external'].includes(zone);
      ramp(ambientNodes[0].gain.gain, outdoors?0:industrial ? .003 : mode === 'facility' ? 0.006 : recordedRoom ? 0.012 : 0.055, 1.5);
      ramp(ambientNodes[1].gain.gain, 0, 0.25);
      ramp(ambientNodes[2].gain.gain, machineryGain(), 1.5);
      ramp(ambientNodes[3].gain.gain, outdoors?0:industrial ? .001 : mode === 'facility' ? 0.003 : 0.009, 1.5);
    }
    if (recordedRoom) ramp(recordedRoom.gain.gain, ['street','external'].includes(zone)?0:['farm','service','stairs'].includes(zone) ? .008 : zone === 'control' ? .025 : zone === 'corridor' ? 0.045 : mode === 'facility' ? 0.018 : 0.16, 1.2);
  }

  async function loadClip(name) {
    if (!sourceURLs[name] || !ctx) return null;
    if (buffers.has(name)) return buffers.get(name);
    if (loads.has(name)) return loads.get(name);
    const revision = clipRevisions.get(name) || 0;
    const task = (async () => {
      try {
        const response = await fetch(sourceURLs[name]);
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        if (!disposed && revision === (clipRevisions.get(name) || 0)) {
          buffers.set(name, buffer);
          if (!status.loadedClips.includes(name)) status.loadedClips.push(name);
          if (['pigeon','flutter','city','roomTone'].includes(name) && !status.recordedEffects.includes(name)) status.recordedEffects.push(name);
          status.observerAvailable = buffers.has('observer1');
          status.helpAvailable = buffers.has('help');
          status.feedingAvailable = buffers.has('feeding'); status.deviationAvailable = buffers.has('deviation'); status.exteriorAvailable=buffers.has('observerExterior');
          if (name === 'roomTone') startRecordedRoom(buffer);
          if (NARRATION_KEYS.includes(name)&&!status.narrationAvailable.includes(name))status.narrationAvailable.push(name);
          if(HUMAN_VOICE_KEYS.includes(name)&&!status.humanAvailable.includes(name))status.humanAvailable.push(name);
        }
        return buffer;
      } catch (error) {
        if (revision === (clipRevisions.get(name) || 0)) status.failedClips.push({ name, error: String(error?.message || error) });
        return null;
      }
    })();
    loads.set(name, task);
    return task;
  }

  async function unlock() {
    if (disposed || !status.supported) return false;
    if (!ctx) {
      const Constructor = globalThis.AudioContext || globalThis.webkitAudioContext;
      ctx = new Constructor({ latencyHint: 'interactive' });
      master = ctx.createGain(); master.gain.value = level; master.connect(ctx.destination);
      ambience = ctx.createGain(); effects = ctx.createGain(); voice = ctx.createGain();
      humanBus=ctx.createGain();humanWet=ctx.createGain();humanConvolver=ctx.createConvolver();
      humanBus.gain.value=0;humanWet.gain.value=0;humanBus.connect(master);humanBus.connect(humanConvolver);humanConvolver.connect(humanWet);humanWet.connect(master);
      reverbSend = ctx.createGain(); reverbReturn = ctx.createGain(); convolver = ctx.createConvolver();
      reverbSend.connect(convolver); convolver.connect(reverbReturn); reverbReturn.connect(master);
      // Reverb receives the gated buses, so silence cannot leak the ambient bed.
      for (const bus of [ambience, effects, voice]) { bus.connect(master); bus.connect(reverbSend); }
      prologueEffects=ctx.createGain();prologueWet=ctx.createGain();prologueReverb=ctx.createConvolver();narrationBus=ctx.createGain();
      prologueEffects.gain.value=0;prologueWet.gain.value=0;prologueEffects.connect(master);
      prologueEffects.connect(prologueReverb);prologueReverb.connect(prologueWet);prologueWet.connect(master);narrationBus.connect(master);
      prologueImpulse=impulse(.85,3.8);prologueReverb.buffer=prologueImpulse;
      noiseBuffer = makeNoise(); updateRoom(); startAmbience(); syncMode(); setListener(listenerPosition, listenerForward);
      // Only the four shared field recordings decode at boot. PA and optional
      // actor voices are prepared by zone/on demand instead of all at once.
      for (const name of ['pigeon','flutter','city','roomTone']) void loadClip(name);
      prepareVoicesForZone(zone);if(streetActive)nextStreet=ctx.currentTime;
      if(pendingStairAlarm){const position=pendingStairAlarm;pendingStairAlarm=null;play('stair-alarm',position);}
    }
    if (!paused && ctx.state !== 'running') await ctx.resume();
    status.unlocked = ctx.state === 'running';
    return status.unlocked;
  }

  function recorded(name, position, options = {}) {
    const buffer = buffers.get(name);
    if (!buffer) return null;
    const source = ctx.createBufferSource(), fade = ctx.createGain();
    source.buffer = buffer; source.playbackRate.value = clamp(options.rate ?? 1, 0.5, 2);
    const gain = clamp(options.gain ?? (name === 'city' ? 0.2 : name === 'pigeon' ? 0.42 : 0.65), 0, 1);
    const output = spatialOutput(options.bus || (options.voice ? voice : effects), position);
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = options.lowpass || (name === 'city' ? 1300 : name === 'help' ? 1150 : name.startsWith('observer') ? 4200 : 18000);
    source.connect(filter); filter.connect(fade); fade.connect(output.input);
    const start = ctx.currentTime + Math.max(0, options.at || 0);
    const offset = Math.max(0, options.offset || 0);
    const duration = Math.min(options.duration || (name === 'city' ? 8 : buffer.duration), Math.max(0.01, buffer.duration - offset));
    const end = start + duration / source.playbackRate.value;
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(gain, start + Math.min(0.1, duration / 8));
    fade.gain.setValueAtTime(gain, Math.max(start + 0.1, end - 0.2));
    fade.gain.linearRampToValueAtTime(0, end);
    source.start(start, offset, duration);
    const handle = track(source, [source, filter, fade, ...output.nodes], end);
    handle.clipName = name;
    return handle;
  }

  // Human clips use a separate gated bus and a bounded shared room impulse.
  // Preloading can never start a voice; a later explicit action must request it.
  function prepareHumanVoices(ids=[]){
    if(disposed||!ctx)return Promise.resolve([]);
    return Promise.all([...new Set(ids)].filter(id=>HUMAN_VOICE_KEYS.includes(id)).map(loadClip));
  }
  function stopHuman(){
    for(const handle of [...humanHandles])handle.stop();humanHandles.clear();
    if(!ctx||!humanBus)return;
    for(const bus of [humanBus,humanWet]){bus.gain.cancelScheduledValues(ctx.currentTime);bus.gain.setValueAtTime(0,ctx.currentTime);}
    // Removing the delay line prevents a stopped plea leaking under the PA.
    humanBus.disconnect(humanConvolver);humanConvolver.disconnect();humanConvolver=ctx.createConvolver();
    humanConvolver.buffer=impulseCache.get(zone)||null;humanBus.connect(humanConvolver);humanConvolver.connect(humanWet);
  }
  function playHuman(id,position,{gain=.35,lowpass=1350,rate=1,maxDuration=7}={}){
    if(!ctx||paused||disposed||speech||helpSpeech||narration||prologueActive||exteriorSilence||!['normal','facility'].includes(mode)||!HUMAN_VOICE_KEYS.includes(id))return null;
    if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite))return null;
    for(const handle of humanHandles)if(!active.has(handle))humanHandles.delete(handle);
    if(humanHandles.size>=2)return null;
    const buffer=buffers.get(id);if(!buffer){void loadClip(id);return null;}
    humanBus.gain.setValueAtTime(1,ctx.currentTime);humanWet.gain.setValueAtTime(ROOM_PROFILES[zone][2]*.8,ctx.currentTime);
    const handle=recorded(id,position,{bus:humanBus,gain:clamp(gain,0,.75),lowpass:clamp(lowpass,400,9000),rate:clamp(rate,.85,1.15),duration:clamp(maxDuration,.2,7)});
    if(!handle)return null;humanHandles.add(handle);handle.recorded=true;handle.synthetic=!suppliedVoices.has(id);
    Object.defineProperty(handle,'active',{get:()=>active.has(handle)});return handle;
  }

  function play(name, position, options = {}) {
    if (!ctx || paused || disposed) return null;
    const prologueCue=name.startsWith('prologue-');
    if(prologueCue&&!prologueActive)beginPrologue();
    if(name==='external-silence'||name==='ending-blackout'){beginExternalObservation();return {stop(){},procedural:false};}
    if(name==='prologue-silence'){silencePrologue();return {stop(){},procedural:true};}
    if(mode==='silent'&&!options.voice&&name!=='curtain'&&!prologueCue)return null;
    const cooldown=NARRATIVE_COOLDOWNS[name]||0;
    const cooldownKey=CUE_GROUPS[name]==='narrative-presence'?'narrative-presence':name;
    if(cooldown&&ctx.currentTime-(cueLastAt.get(cooldownKey)??-Infinity)<cooldown)return cueGroups.get(CUE_GROUPS[name])||null;
    cueLastAt.set(cooldownKey,ctx.currentTime);
    if(prologueCue){ramp(prologueEffects.gain,1,.025);ramp(prologueWet.gain,.15,.05);}
    const group = options.group || CUE_GROUPS[name];
    if (group) cueGroups.get(group)?.stop();
    if (buffers.has(name)) {
      const handle = recorded(name, position, {...options,bus:prologueCue?prologueEffects:options.bus});
      if (group && handle) {
        const stop = handle.stop.bind(handle);
        handle.stop = () => { stop(); if (cueGroups.get(group) === handle) cueGroups.delete(group); };
        cueGroups.set(group, handle);
      }
      return handle;
    }
    const handles = [], offset = Math.max(0, options.at || 0), strength = clamp(options.gain ?? 1, 0, 2);
    const cueBus=prologueCue?prologueEffects:effects;
    const n = config => handles.push(noise({ bus:cueBus, ...config, at: offset + (config.at || 0), gain: (config.gain || 0.05) * strength, position: config.position || position }));
    const t = config => handles.push(tone({ bus:cueBus, ...config, at: offset + (config.at || 0), gain: (config.gain || 0.025) * strength, position: config.position || position }));
    const clip = (key, config) => { const handle = recorded(key, config.position || position, { ...config, bus:cueBus, gain: config.gain * strength, at: offset + (config.at || 0) }); if (handle) handles.push(handle); return handle; };
    switch (name) {
      case 'human-breath':
        n({duration:1.05,gain:.025,frequency:570,type:'bandpass',q:.65,attack:.32});
        n({at:1.25,duration:1.32,gain:.032,frequency:430,type:'bandpass',q:.8,attack:.25});break;
      case 'water-drip':
        for(const at of [0,.37]){t({at,duration:.07,gain:.022,frequency:1450+Math.random()*330,endFrequency:680,attack:.002});n({at:at+.012,duration:.09,gain:.017,frequency:1700,type:'bandpass',q:1.4});}break;
      case 'pipe-rattle':
        n({duration:1.25,gain:.025,frequency:280,type:'bandpass',q:1.7,attack:.21});
        for(const at of [0,.21,.73]){t({at,duration:.42,gain:.011,frequency:171,endFrequency:149});n({at,duration:.04,gain:.025,frequency:720});}break;
      case 'electric-crackle':
        for(const at of [0,.08,.28,.61]){n({at,duration:.025,gain:.018,frequency:3400,type:'highpass'});t({at,duration:.045,gain:.006,frequency:99});}break;
      case 'glass-scratch':
        n({duration:.78,gain:.043,frequency:2850,type:'bandpass',q:6,attack:.14});
        n({at:.38,duration:.48,gain:.027,frequency:1430,type:'bandpass',q:4,attack:.08});
        t({at:.82,duration:.11,gain:.012,frequency:980,endFrequency:920});break;
      case 'prologue-title':
        t({duration:.65,gain:.071,frequency:47,endFrequency:31,attack:.015});n({duration:.17,gain:.05,frequency:180});break;
      case 'stair-alarm':
        for(const at of[0,1.6,3.4]){t({at,duration:.36,gain:.025*(1-at/5),frequency:620,endFrequency:480,attack:.04});n({at:at+.12,duration:.38,gain:.009,frequency:350,attack:.08});}break;
      case 'stair-step':
        n({duration:.12,gain:.13,frequency:980});t({duration:.14,gain:.037,frequency:109,endFrequency:49});
        n({at:.075,duration:.08,gain:.022,frequency:1800,type:'highpass'});break;
      case 'exterior-door':
        n({duration:.04,gain:.08,frequency:2100});t({at:.07,duration:.16,gain:.035,frequency:128,endFrequency:73});
        n({at:.15,duration:1.05,gain:.04,frequency:430,type:'bandpass',q:1.5,attack:.23});break;
      case 'street-distant':
        // A finite excerpt, never a seamless music-like loop. Outdoor playback
        // keeps traffic detail rather than CH01's occluded recurring phrase.
        if(!clip('city',{gain:.24,duration:7.4,offset:options.offset||0,lowpass:6500}))n({duration:5.5,gain:.029,frequency:720,attack:1.2});break;
      case 'street-near-pigeon':
        clip('pigeon',{gain:.29,duration:2.1,lowpass:6800});
        n({at:.12,duration:.025,gain:.022,frequency:2600,type:'highpass'});break;
      case 'street-flock':
        clip('flutter',{gain:.35,duration:1.6,lowpass:3200});
        clip('pigeon',{at:.34,gain:.2,duration:1.6,lowpass:2500,position:position?[position[0]+6,position[1]+1.5,position[2]-2]:undefined});break;
      case 'prologue-city':
        if(!clip('city',{gain:.24,duration:5.5,lowpass:4500}))n({duration:5.5,gain:.055,frequency:500,attack:.7});
        clip('pigeon',{at:.45,gain:.16,duration:1.7,lowpass:5000,position:[listenerPosition[0]-3,1,listenerPosition[2]-5]});break;
      case 'prologue-notice':
        clip('pigeon',{gain:.28,duration:2.1,lowpass:4300,position:[listenerPosition[0]+1.7,1.6,listenerPosition[2]-2]});
        n({at:2.1,duration:.09,gain:.035,frequency:2400,type:'highpass'});break;
      case 'prologue-follow': {
        const from=position||[listenerPosition[0]-3,listenerPosition[1]+1,listenerPosition[2]+7];
        const wing=clip('flutter',{position:from,gain:.42,duration:2.4,lowpass:1700,rate:.88});
        wing?.moveTo([listenerPosition[0]+.7,listenerPosition[1]+.4,listenerPosition[2]+1.8],2.4);
        for(const at of[2.9,4.2,5.3]){n({at,duration:.12,gain:.055,frequency:700,position:[listenerPosition[0]-1,0,listenerPosition[2]+3]});t({at,duration:.18,gain:.018,frequency:88,endFrequency:54});}
        t({duration:5.8,gain:.02,frequency:46,endFrequency:42,attack:1.1});break;
      }
      case 'prologue-abduction':
        silencePrologue();ramp(prologueEffects.gain,1,.01);ramp(prologueWet.gain,.12,.01);
        clip('flutter',{gain:.65,duration:.55,lowpass:6200,position:[listenerPosition[0]+.3,listenerPosition[1]+.2,listenerPosition[2]+.7]});
        n({at:.12,duration:.09,gain:.12,frequency:850});t({at:.14,duration:.26,gain:.085,frequency:67,endFrequency:33});break;
      case 'prologue-register':
        n({duration:.035,gain:.07,frequency:2800,type:'highpass'});
        t({at:.16,duration:.11,gain:.023,frequency:850});t({at:.38,duration:.16,gain:.018,frequency:540});
        n({at:.7,duration:1.2,gain:.022,frequency:490,type:'bandpass',attack:.3});break;
      case 'locked-outside':
        n({duration:.09,gain:.11,frequency:1330});t({at:.04,duration:.19,gain:.04,frequency:133,endFrequency:77});
        n({at:.35,duration:.075,gain:.068,frequency:420,type:'bandpass',q:1.2});
        t({at:.37,duration:.23,gain:.033,frequency:92,endFrequency:55});break;
      case 'room-wall-motion':
        n({duration:1.3,gain:.035,frequency:330,type:'bandpass',q:1.2,attack:.26});
        n({at:.73,duration:.13,gain:.055,frequency:560,type:'bandpass'});
        t({at:.79,duration:.4,gain:.023,frequency:69,endFrequency:51});break;
      case 'room-watch':
        clip('pigeon',{at:.2,gain:.18,duration:1.8,lowpass:950});
        n({at:1.65,duration:.038,gain:.026,frequency:2100,type:'highpass'});break;
      case 'corridor-follow': {
        const from=position||[listenerPosition[0]-.55,1,listenerPosition[2]+6.5];
        const to=options.to||[listenerPosition[0]+.25,1,listenerPosition[2]+2.8];
        const h=clip('flutter',{position:from,gain:.41,duration:1.9,lowpass:1500,rate:.83});h?.moveTo(to,1.9);
        n({at:.55,duration:.18,gain:.04,frequency:790,position:from});
        n({at:1.45,duration:.13,gain:.055,frequency:1000,position:to});break;
      }
      case 'surveillance-warning': {
        const severity=clamp(options.severity??.4,0,1),gap=.5-.2*severity;
        for(const at of[0,gap]){t({at,duration:.07,gain:.023+severity*.011,frequency:720+severity*190,attack:.008});n({at,duration:.022,gain:.016,frequency:2200});}
        break;
      }
      case 'surveillance-caught':
        t({duration:.3,gain:.065,frequency:76,endFrequency:41});n({duration:.15,gain:.08,frequency:620});
        t({at:.34,duration:.16,gain:.029,frequency:390,endFrequency:280});break;
      case 'breath':
        n({ duration: 1.3, gain: 0.09, frequency: 1200, type: 'bandpass', q: 0.45, attack: 0.4 });
        n({ at: 1.45, duration: 1.45, gain: 0.065, frequency: 760, type: 'bandpass', attack: 0.35 }); break;
      case 'tense-breath':
        for (const at of [0, .95]) {
          n({ at, duration: .43, gain: .065, frequency: 970, type: 'bandpass', q: .45, attack: .13 });
          n({ at: at + .48, duration: .35, gain: .045, frequency: 680, type: 'bandpass', q: .45, attack: .08 });
        } break;
      case 'step': case 'step-run': {
        const hard = zone !== 'room', metal = zone==='service' || options.surface === 'metal', running = name === 'step-run';
        n({ duration: running ? .095 : hard ? 0.13 : 0.1, gain: (hard ? .15 : .085) * (running ? 1.25 : 1), frequency: metal ? 1900 : hard ? 1400 : 650 });
        t({ duration: metal ? .21 : .12, gain: running ? .05 : .035, frequency: metal ? 182 : hard ? 118 : 72, endFrequency: metal ? 114 : 45 });
        if (metal) t({ at: .015, duration: .17, gain: .012, frequency: 371, endFrequency: 340 });
        n({ at: 0.065, duration: 0.12, gain: 0.035, frequency: 1900, type: 'highpass' }); break;
      }
      case 'phone': case 'vibration':
        for (const at of [0, 0.3, 0.85, 1.15]) {
          t({ at, duration: 0.19, gain: 0.034, frequency: 136, type: 'triangle', attack: 0.02 });
          n({ at, duration: 0.18, gain: 0.055, frequency: 1050, type: 'bandpass', q: 1.8 });
        } break;
      case 'curtain':
        for (let i = 0; i < 5; i++) n({ at: i * 0.17, duration: 0.33, gain: 0.055, frequency: 1300 + i * 170, type: 'bandpass', q: 0.8, attack: 0.06 });
        n({ duration: 1.2, gain: 0.025, frequency: 3700, type: 'highpass', attack: 0.2 }); break;
      case 'glass': case 'tap':
        n({duration:.62,gain:.035,frequency:2500,type:'bandpass',q:5,attack:.1});
        for (const at of [.72,1.13]) {
          n({ at, duration: 0.032, gain: 0.09, frequency: 2200, type: 'bandpass', q: 2 });
          t({ at, duration: 0.18, gain: 0.025, frequency: 920, endFrequency: 880 });
          t({ at, duration: 0.1, gain: 0.009, frequency: 1580 });
        } break;
      case 'facility': case 'reveal':
        t({ duration: 2.8, gain: 0.07, frequency: 47, endFrequency: 58, attack: 0.6 });
        n({ duration: 3.2, gain: 0.13, frequency: 280, attack: 0.7 });
        for (const at of [0.25, 0.85, 1.45, 2.05]) {
          n({ at, duration: 0.12, gain: 0.1, frequency: 1200 });
          t({ at, duration: 0.21, gain: 0.027, frequency: 105, endFrequency: 70 });
        } break;
      case 'relay':
        n({ duration: 0.045, gain: 0.11, frequency: 1700 });
        t({ duration: 0.12, gain: 0.025, frequency: 130, endFrequency: 90 }); break;
      case 'bank-relays': {
        const origin = position || [0, 3, 8];
        // Contactors recede row by row. This is machinery, without a musical bed.
        for (const [i, at] of [0, 1.4, 2.8, 4.2, 5.6].entries()) {
          const bank = [origin[0] + (i % 2 ? 5 : -5), origin[1] + i * 1.1, origin[2] + i * 4.8];
          n({ at, duration: .065, gain: .22 + i * .025, frequency: 1650 - i * 140, position: bank });
          t({ at: at + .025, duration: .3, gain: .065, frequency: 109 - i * 7, endFrequency: 64, position: bank });
          n({ at: at + .08, duration: 1.15, gain: .10, frequency: 220, attack: .25, position: bank });
        }
        break;
      }
      case 'near-pigeon':
        n({ duration: .026, gain: .032, frequency: 2450, type: 'highpass' });
        n({ at: .19, duration: .035, gain: .026, frequency: 1750, type: 'bandpass' });
        clip('pigeon', { at: .34, gain: .19, duration: 1.85, lowpass: 5200 }); break;
      case 'far-wings':
        clip('flutter', { gain: .72, lowpass: 1900, position: position || [-7, 5, 23] });
        clip('flutter', { at: .31, gain: .38, lowpass: 1300, rate: .94, position: position ? [position[0] + 8, position[1] + 1, position[2] + 6] : [8, 6, 29] }); break;
      case 'approaching-wings': case 'moving-wings': {
        const from = position || [listenerPosition[0]-2, listenerPosition[1]+1, listenerPosition[2]+9];
        const to = options.to || [listenerPosition[0]+1, listenerPosition[1]+.4, listenerPosition[2]+2.8];
        const duration = clamp(options.duration ?? 4.5, 1.5, 8);
        const midway = from.map((value, index) => value + (to[index]-value)*.48);
        const first = clip('flutter', { position: from, gain: .55, lowpass: 2200, rate: .92, duration: duration*.6 });
        first?.moveTo(midway, duration*.55, offset);
        const second = clip('flutter', { at: duration*.45, position: midway, gain: .72, lowpass: 3400, rate: 1.04, duration: duration*.55 });
        second?.moveTo(to, duration*.55, offset+duration*.45);
        break;
      }
      case 'low-impact':
        t({ duration: .14, gain: .13, frequency: 53, endFrequency: 31, attack: .012 });
        n({ duration: .075, gain: .04, frequency: 170, attack: .008 }); break;
      case 'pigeon': case 'coo':
        for (const [at, frequency, duration] of [[0, 330, 0.23], [0.25, 270, 0.42], [0.72, 292, 0.31]]) {
          t({ at, duration, gain: 0.034, frequency, endFrequency: frequency * 0.86, attack: 0.07 });
          t({ at, duration, gain: 0.008, frequency: frequency * 2, endFrequency: frequency * 1.72, attack: 0.09 });
          n({ at, duration, gain: 0.015, frequency: 500, type: 'bandpass', q: 2, attack: 0.09 });
        } break;
      case 'flutter': case 'wings':
        for (let i = 0; i < 7; i++) {
          n({ at: i * 0.105, duration: 0.11, gain: 0.11 - i * 0.009, frequency: 1200 + i * 100, type: 'bandpass', q: 0.6 });
          t({ at: i * 0.105, duration: 0.075, gain: 0.02, frequency: 80 });
        } break;
      case 'door-knock':
        for (const at of [0, .34, .71]) {
          n({ at, duration: .072, gain: .13, frequency: 680, type: 'bandpass', q: .85 });
          t({ at, duration: .19, gain: .062, frequency: 132, endFrequency: 73 });
          t({ at: at + .018, duration: .08, gain: .012, frequency: 327, endFrequency: 300 });
        } break;
      case 'servo':
        n({ duration: .62, gain: .035, frequency: 640, type: 'bandpass', q: 2.5, attack: .12 });
        t({ duration: .56, gain: .012, frequency: 157, endFrequency: 191, type: 'triangle', attack: .11 }); break;
      case 'light-flicker':
        for (const at of [0, .12, .43]) {
          n({ at, duration: .028, gain: .025, frequency: 3200, type: 'highpass' });
          t({ at, duration: .045, gain: .008, frequency: 98 });
        } break;
      case 'blackout':
        n({ duration: .032, gain: .065, frequency: 2800, type: 'highpass' });
        t({ duration: .14, gain: .025, frequency: 97, endFrequency: 43 }); break;
      case 'farm-reveal':
        n({ duration: 1.85, gain: .075, frequency: 260, attack: .5 });
        t({ at: .14, duration: 1.3, gain: .025, frequency: 61, endFrequency: 49, attack: .24 });
        n({ at: .7, duration: .09, gain: .09, frequency: 950 }); break;
      case 'feed-signal':
        t({ duration: .34, gain: .046, frequency: 560, attack: .025 });
        t({ at: .055, duration: .48, gain: .013, frequency: 1120, attack: .025 }); break;
      case 'feed-mechanism':
        n({ duration: .075, gain: .11, frequency: 1230 });
        n({ at: .19, duration: 1.65, gain: .10, frequency: 420, type: 'bandpass', q: 1.1, attack: .26 });
        t({ at: .24, duration: 1.55, gain: .028, frequency: 112, endFrequency: 82, type: 'triangle', attack: .24 });
        for (const at of [.8, 1.23, 1.66]) n({ at, duration: .12, gain: .055, frequency: 1800, type: 'bandpass', q: 1.8 });
        n({ at: 1.91, duration: .09, gain: .12, frequency: 780 }); break;
      case 'condition-signal':
        for (const at of [0, .62]) {
          t({ at, duration: .68, gain: .045, frequency: 740, attack: .006 });
          t({ at, duration: .42, gain: .014, frequency: 1110, attack: .006 });
        } break;
      case 'security-lock':
        n({ duration: .09, gain: .13, frequency: 1450 });
        n({ at: .19, duration: .15, gain: .14, frequency: 550 });
        t({ at: .2, duration: .34, gain: .07, frequency: 121, endFrequency: 55 }); break;
      case 'emergency':
        // A finite warning phrase; repeated calls replace it rather than stack.
        for (const at of [0, 1.15, 2.3]) {
          t({ at, duration: .48, gain: .055, frequency: 680, endFrequency: 540, attack: .035 });
          t({ at: at+.51, duration: .32, gain: .038, frequency: 440, attack: .025 });
        } break;
      case 'lever':
        n({ duration: .12, gain: .065, frequency: 1550, type: 'bandpass', q: 1.6 });
        n({ at: .13, duration: .46, gain: .07, frequency: 490, type: 'bandpass', q: 1.4, attack: .05 });
        t({ at: .54, duration: .16, gain: .045, frequency: 185, endFrequency: 92 }); break;
      case 'gate':
        n({ duration: .13, gain: .21, frequency: 840 });
        t({ duration: .39, gain: .115, frequency: 87, endFrequency: 35 });
        n({ at: .12, duration: .42, gain: .065, frequency: 1750, type: 'bandpass', q: 2.1 }); break;
      case 'flashlight':
        n({ duration: .022, gain: .04, frequency: 2300, type: 'highpass' });
        t({ at: .015, duration: .038, gain: .012, frequency: 480, endFrequency: 310 }); break;
      case 'distant-cough':
        // A deliberately indistinct procedural placeholder, not a human recording.
        for (const at of [0, .24]) n({ at, duration: .14, gain: .085, frequency: 620, type: 'bandpass', q: 1.15, attack: .012 });
        n({ at: .48, duration: .38, gain: .018, frequency: 460, type: 'bandpass', q: .8, attack: .05 }); break;
      case 'back-slam':
        n({ duration: .12, gain: .22, frequency: 850, type: 'bandpass', q: .65 });
        t({ duration: .27, gain: .12, frequency: 96, endFrequency: 41 });
        n({ at: .09, duration: .29, gain: .04, frequency: 2200, type: 'bandpass', q: 2.2 }); break;
      case 'claw-walk':
        for (const [i, at] of [0, .16, .52, .69, 1.14, 1.31].entries()) {
          const origin = position || [1.35, .03, listenerPosition[2] - 3];
          const claw = [origin[0] + (i % 2 ? .045 : -.045), origin[1], origin[2] - i * .09];
          n({ at, duration: .023, gain: .041, frequency: 2600, type: 'highpass', position: claw });
          t({ at, duration: .045, gain: .013, frequency: 680 + i * 31, endFrequency: 440, position: claw });
        }
        break;
      case 'monitor':
        n({ duration: .28, gain: .022, frequency: 2200, type: 'highpass', attack: .025 });
        t({ duration: .32, gain: .007, frequency: 1050, endFrequency: 940, attack: .06 }); break;
      case 'key':
        n({ duration: .024, gain: .04, frequency: 2200, type: 'bandpass', q: 1.6 });
        n({ at: .055, duration: .03, gain: .022, frequency: 980 }); break;
      case 'switch':
        n({ duration: .03, gain: .07, frequency: 2000 });
        t({ at: .015, duration: .075, gain: .02, frequency: 310, endFrequency: 185 }); break;
      case 'archive':
        n({ duration: .18, gain: .014, frequency: 2700, type: 'bandpass', q: .6 });
        clip('observer1', { at: .22, gain: .52, lowpass: 2400 }); break;
      case 'control-door':
        n({ duration: .095, gain: .14, frequency: 1050 });
        t({ duration: .23, gain: .05, frequency: 78, endFrequency: 51 });
        n({ at: .18, duration: 1.5, gain: .048, frequency: 480, type: 'bandpass', q: 1.5, attack: .3 }); break;
      case 'door':
        n({ duration: 0.08, gain: 0.12, frequency: 1900 });
        n({ at: 0.14, duration: 1.1, gain: 0.065, frequency: 380, type: 'bandpass', q: 1.5, attack: 0.2 });
        t({ at: 0.18, duration: 0.7, gain: 0.022, frequency: 120, endFrequency: 86 }); break;
      case 'locked':
        n({ duration: 0.1, gain: 0.11, frequency: 1500 });
        t({ duration: 0.2, gain: 0.032, frequency: 125, endFrequency: 74 }); break;
      case 'city':
        n({ duration: 4.2, gain: 0.07, frequency: 320, attack: 1.0 }); break;
      default: return null;
    }
    for (const handle of handles) handle.clipName = name;
    const result = {
      stop() { for (const handle of handles) handle.stop(); if (group && cueGroups.get(group) === result) cueGroups.delete(group); },
      setPosition(value) { for (const handle of handles) handle.setPosition?.(value); },
      moveTo(value, duration = 1) { for (const handle of handles) handle.moveTo?.(value, duration); },
      procedural: !['approaching-wings','moving-wings','far-wings'].includes(name),
    };
    if (group) cueGroups.set(group, result);
    return result;
  }

  function setListener(position, forward = listenerForward) {
    for (let i = 0; i < 3; i++) {
      listenerPosition[i] = Number(position[i]) || 0;
      listenerForward[i] = Number(forward[i]) || 0;
    }
    if (!ctx) return;
    const l = ctx.listener;
    if (l.positionX) {
      for (const [property, value] of [['positionX', listenerPosition[0]], ['positionY', listenerPosition[1]], ['positionZ', listenerPosition[2]], ['forwardX', listenerForward[0]], ['forwardY', listenerForward[1]], ['forwardZ', listenerForward[2]], ['upX', 0], ['upY', 1], ['upZ', 0]]) l[property].value = value;
    } else { l.setPosition(...listenerPosition); l.setOrientation(...listenerForward, 0, 1, 0); }
  }

  function silencePrologue() {
    for (const handle of [...active]) if (handle.clipName?.startsWith('prologue-')) handle.stop();
    for (const [key, handle] of cueGroups) if (key.startsWith('prologue-')) handle.stop();
    if (!ctx) return;
    for (const bus of [prologueEffects, prologueWet]) {
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(0, ctx.currentTime);
    }
    // Replace the convolver as well as muting it. A resumed/next prologue cannot
    // reveal a late reflection left in the previous impulse's internal delay.
    prologueReverb.disconnect(); prologueEffects.disconnect(prologueReverb);
    prologueReverb = ctx.createConvolver(); prologueReverb.buffer = prologueImpulse;
    prologueEffects.connect(prologueReverb); prologueReverb.connect(prologueWet);
  }

  function prepareVoicesForZone(value){
    const names=value==='room'?['YoonseoWake','YoonseoDoor','YoonseoPhone','YoonseoEscape','YoonseoClothes','YoonseoEarTag','YoonseoNumber','YoonseoMustEscape']:value==='corridor'?['help','YoonseoCorridor','YoonseoVoiceStopped','YoonseoWatched','YoonseoKeepMoving','Subject048Outside','Subject048Hush','Subject048Warning']:value==='control'?['YoonseoRecognize','YoonseoRecords','YoonseoOpened']:value==='farm'?['feeding','deviation','YoonseoMyRoom','YoonseoFarmHumans','YoonseoFarmTruth','YoonseoThreat','YoonseoEscapeNow']:value==='street'?['observerExterior','YoonseoOutside']:value==='external'?['observerExterior']:[];
    if(ctx)for(const name of names)if(sourceURLs[name])void loadClip(name);
  }
  function stopOutdoorSources(){
    nextStreet=nextLoop=Infinity;streetActive=false;
    for(const handle of [...active])if(handle.clipName==='city'||handle.clipName?.startsWith('street-'))handle.stop();
    for(const key of ['outdoor-bed','outdoor-near','outdoor-flock'])cueGroups.get(key)?.stop();
  }
  function beginStairs(position){
    stopOutdoorSources();exteriorSilence=false;cancelHelp();cancelSpeech();cancelNarration();
    zone='stairs';mode='facility';machineryLevel=.14;tension=.15;silenceEnd=quietAt=Infinity;updateRoom();syncMode();
    const origin=position||[listenerPosition[0]-7,listenerPosition[1]-1,listenerPosition[2]];
    if(ctx)play('stair-alarm',origin);else pendingStairAlarm=origin;
  }
  function beginStreet(position){
    stopOutdoorSources();exteriorSilence=false;pendingStairAlarm=null;cancelHelp();cancelSpeech();cancelNarration();
    for(const handle of [...active])if(['emergency','stair-alarm','tense-breath'].includes(handle.clipName))handle.stop();
    zone='street';mode='normal';machineryLevel=tension=0;silenceEnd=quietAt=Infinity;
    streetActive=true;streetPhrase=0;cityPosition=position?[...position]:[listenerPosition[0]+12,listenerPosition[1]-1,listenerPosition[2]+4];
    updateRoom();syncMode();prepareVoicesForZone('street');nextStreet=ctx?ctx.currentTime:Infinity;
  }
  function beginExternalObservation(){
    stopHuman();stopOutdoorSources();cancelHelp();cancelSpeech();cancelNarration();exteriorSilence=true;
    zone='external';mode='silent';machineryLevel=tension=0;silenceEnd=quietAt=Infinity;
    for(const handle of [...active])handle.stop();
    updateRoom();syncMode();
    // Clear the previous room's delay line. The later PA can enable its own
    // short outdoor reflection without revealing the stopped street tail.
    if(ctx){convolver.disconnect();reverbSend.disconnect(convolver);convolver=ctx.createConvolver();convolver.buffer=impulseCache.get('external');reverbSend.connect(convolver);convolver.connect(reverbReturn);}
    prepareVoicesForZone('external');
  }
  function stopEnding(){
    stopOutdoorSources();cancelSpeech();cancelNarration();exteriorSilence=false;
    mode='silent';silenceEnd=quietAt=Infinity;syncMode();
  }
  function beginPrologue() {
    if (!ctx || disposed || prologueActive) return false;
    stopHuman();cancelSpeech(); cancelHelp(); cancelNarration();
    prologuePreviousMode = mode;
    nextLoop = Infinity; quietAt = Infinity; silenceEnd = Infinity;
    for (const handle of [...active]) if (handle.clipName === 'city') handle.stop();
    for(const id of ['IntroQuestion','IntroCuriosity','IntroFollow','IntroRegister'])void loadClip(id);
    prologueActive = status.prologueActive = true;
    mode = 'cinematic'; syncMode();
    return true;
  }

  function stopPrologue() {
    const wasActive = prologueActive;
    silencePrologue();
    prologueActive = status.prologueActive = false;
    if(wasActive){cancelNarration();if(speech?.key==='IntroRegister')cancelSpeech();}
    if (wasActive && mode === 'cinematic') { mode = prologuePreviousMode; syncMode(); }
  }

  function cancelNarration() {
    if (!narration) return;
    const previous = narration; narration = null;
    for (const handle of previous.handles) handle.stop();
    previous.caption(''); previous.resolve({ recorded: previous.recorded, synthetic: previous.synthetic, cancelled: true });
  }

  function speakLine(id, { text = '', position, onCaption = () => {}, duration = 3, gain = .74, lowpass = 14000 } = {}) {
    stopHuman();cancelNarration();
    if (disposed || !ctx) return Promise.resolve({ recorded: false, synthetic: false, unavailable: true });
    // Every authored line has a shipped synthesized clip. External actor audio
    // remains replaceable; failed or very late decoding retains caption timing.
    if (speech || helpSpeech) return Promise.resolve({ recorded: false, synthetic: false, deferred: true });
    const recording = NARRATION_KEYS.includes(id) ? buffers.get(id) : null, start = ctx.currentTime + .025;
    const length = recording?.duration || clamp(duration, 1, 7);
    return new Promise(resolve => {
      const handle = recording ? recorded(id, position, { bus: narrationBus, gain, at: .025, lowpass: clamp(lowpass,400,18000) }) : null;
      narration = { id, resolve, recorded: Boolean(recording), synthetic:!suppliedVoices.has(id), handles: handle ? [handle] : [], caption: onCaption, events: [
        { time: start, text }, { time: start + length, text: '', done: true },
      ] };
      const current=narration;
      if(!recording&&NARRATION_KEYS.includes(id)&&sourceURLs[id])void loadClip(id).then(buffer=>{
        // A slow download never restarts a line or leaks into another scene.
        if(!buffer||narration!==current||disposed||ctx.currentTime>start+.75)return;
        const at=Math.max(.025,start-ctx.currentTime),voiceHandle=recorded(id,position,{bus:narrationBus,gain,at,lowpass:clamp(lowpass,400,18000)});
        if(!voiceHandle)return;current.handles.push(voiceHandle);current.recorded=true;
        current.events=current.events.filter(event=>!event.done);current.events.push({time:ctx.currentTime+at+buffer.duration,text:'',done:true});
      });
    });
  }

  function cancelSpeech() {
    sequence++;
    if (!speech) return;
    for (const handle of speech.handles) handle.stop();
    speech.caption('');
    speech.resolve({ recorded: speech.recorded, synthetic:speech.synthetic, source:speech.source, cancelled: true });
    speech = null;
  }

  async function speakAnnouncement(key, text, onCaption = () => {}, { position, gain = .78 } = {}) {
    stopHuman();cancelSpeech(); cancelHelp(); cancelNarration();
    const recording = buffers.get(key), recordedVoice = Boolean(recording);
    const synthetic = !suppliedVoices.has(key);
    const source = recordedVoice ? (synthetic ? 'built-in Microsoft Heami Korean synthesis' : 'supplied voice audio') : 'voice clip unavailable; caption timing only';
    if (key === 'observer1') { status.recordedObserver = recordedVoice; status.observerVoice = source; }
    if (disposed || !ctx) return { recorded: false, unavailable: true, source };
    const start = ctx.currentTime + .06, duration = recording?.duration || 2.8, end = start + duration + .25;
    const speaker = position || [listenerPosition[0], listenerPosition[1]+3, listenerPosition[2]-7];
    return new Promise(resolve => {
      speech = { key, resolve, recorded: recordedVoice, synthetic, source, handles: [], caption: onCaption, events: [
        { time: start, text }, { time: start + duration, text: '' }, { time: end, text: '', done: true },
      ] };
      if(!recordedVoice&&sourceURLs[key]){const current=speech;void loadClip(key).then(buffer=>{
        if(!buffer||speech!==current||disposed||ctx.currentTime>start+.75)return;
        const at=Math.max(.025,start-ctx.currentTime),voiceHandle=recorded(key,speaker,{voice:true,gain,lowpass:3900,at});
        if(!voiceHandle)return;current.handles.push(voiceHandle);current.recorded=true;current.source=synthetic?'built-in Microsoft Heami Korean synthesis':'supplied voice audio';
        if(key==='observer1'){status.recordedObserver=true;status.observerVoice=current.source;}
        reverbReturn.gain.setValueAtTime(1,ctx.currentTime+at);current.events=current.events.filter(event=>event.text);
        current.events.push({time:ctx.currentTime+at+buffer.duration,text:''},{time:ctx.currentTime+at+buffer.duration+.25,text:'',done:true});
      });}
      if (recordedVoice) {
        reverbReturn.gain.setValueAtTime(1, start);
        speech.handles.push(recorded(key, speaker, { voice: true, gain, lowpass: 3900, at: start-ctx.currentTime }));
      }
    });
  }

  function speakIntroRegister(onCaption=()=>{},options={}){return speakAnnouncement('IntroRegister','049번. 확인.',onCaption,{position:[...listenerPosition],gain:.75,...options});}

  function speakObserver(onCaption = () => {}, options = {}) {
    return speakAnnouncement('observer1', AUDIO_STATUS.observerLines[0], onCaption, { position: [0,2.2,6.2], ...options });
  }
  function speakFeeding(onCaption = () => {}, options = {}) {
    return speakAnnouncement('feeding', AUDIO_STATUS.feedingLine, onCaption, options);
  }
  function speakDeviation(onCaption = () => {}, options = {}) {
    return speakAnnouncement('deviation', AUDIO_STATUS.deviationLine, onCaption, options);
  }

  function speakExterior(onCaption=()=>{},options={}){
    return speakAnnouncement('observerExterior',AUDIO_STATUS.exteriorLine,onCaption,options);
  }

  function cancelHelp({ preserveLoop = false } = {}) {
    if (!preserveLoop) helpLoop = null;
    for (const handle of [...active]) if (handle.clipName === 'door-knock' || handle.clipName === 'help') handle.stop();
    if (!helpSpeech) return;
    for (const handle of helpSpeech.handles) handle.stop();
    helpSpeech.caption('');
    helpSpeech.resolve({recorded:helpSpeech.recorded, synthetic:!suppliedVoices.has('help'), cancelled:true});
    helpSpeech = null;
  }

  function speakHelp(position = [1.1,1.1,-4], onCaption = () => {}, { preserveLoop = false } = {}) {
    stopHuman();cancelHelp({ preserveLoop }); cancelNarration();
    if (!ctx || disposed) return Promise.resolve({recorded:false,unavailable:true});
    const available = buffers.has('help'), start = ctx.currentTime + .15;
    const duration = buffers.get('help')?.duration || 3.7;
    return new Promise(resolve => {
      const handle = available ? recorded('help', position, {voice:true,gain:.68,at:.15,lowpass:1150}) : null;
      helpSpeech = {resolve,recorded:available,handles:handle?[handle]:[],caption:onCaption,events:[
        {time:start,text:'저기요. 밖에 누구 있어요? 문 좀 열어 주세요.'},
        {time:start+duration+.08,text:'',done:true},
      ]};
    });
  }

  function startHelpLoop(position = [1.1, 1.1, -4], onCaption = () => {}) {
    cancelHelp();
    if (!ctx || disposed) return false;
    helpLoop = { position: [...position], caption: onCaption, phase: 'knock', nextAt: ctx.currentTime };
    return true;
  }

  function beginCurtainReveal({ silentSeconds = null } = {}) {
    stopHuman();cancelHelp(); cancelSpeech(); cancelNarration(); nextLoop = Infinity;
    if(ctx)void loadClip('observer1');
    for (const handle of [...active]) if (handle.clipName !== 'curtain') handle.stop();
    // Sound beds stop, but authored positional cues remain audible. V35 owns
    // its reveal timing in the chapter state machine, without an automatic swell.
    mode = 'cinematic'; quietAt = Infinity; syncMode();
    silenceEnd = ctx && Number.isFinite(silentSeconds) ? ctx.currentTime + clamp(silentSeconds, .35, 3) : Infinity;
  }

  function scheduleSilence(cue, duration, position) {
    if (!ctx || disposed || paused) return;
    stopHuman();cancelHelp(); cancelSpeech(); cancelNarration(); nextLoop = Infinity; silenceEnd = Infinity;
    mode = 'cinematic'; syncMode();
    play(cue, position);
    quietAt = ctx.currentTime + duration;
    // Schedule the actual gates on the audio clock. Rendering hitches cannot
    // stretch the sting or leave a reverberation tail through the silence.
    for (const bus of [effects, reverbReturn]) {
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(1, ctx.currentTime);
      bus.gain.setValueAtTime(1, quietAt - .012);
      bus.gain.linearRampToValueAtTime(0, quietAt);
    }
  }

  function silenceWithImpact(position = [0,3,8]) { scheduleSilence('low-impact', .17, position); }
  function silenceBlackout(position) { scheduleSilence('blackout', .16, position); }

  function update(dt) {
    if (!ctx || paused || disposed || ctx.state !== 'running') return;
    elapsed += clamp(dt, 0, 0.1);
    if (ctx.currentTime >= quietAt) {
      quietAt = Infinity; mode = 'silent';
      for (const handle of [...active]) if (!speech?.handles.includes(handle)) handle.stop();
      syncMode();
    }
    if (ctx.currentTime >= silenceEnd) {
      silenceEnd = Infinity; mode = 'facility'; syncMode();
      play('facility', [0,3,8], {gain:.42});
    }
    if(streetActive&&!exteriorSilence&&zone==='street'&&mode==='normal'&&ctx.currentTime>=nextStreet){
      play('street-distant',cityPosition,{offset:streetPhrase%2?.8:0});
      nextStreet=ctx.currentTime+(streetPhrase%2?12.7:10.4);streetPhrase++;
    }
    if (mode === 'normal' && !streetActive && ctx.currentTime + 0.1 >= nextLoop) {
      const at = Math.max(0, nextLoop - ctx.currentTime);
      // One eight-second excerpt, identical offset/gain/filter, every eleven
      // audio seconds. Pausing AudioContext freezes the phrase and its schedule.
      play('city', cityPosition, { at, offset: 0, duration: 8, gain: 0.2 });
      nextLoop += 11;
    }
    if (!facilitySoundscapeEnabled && mode === 'facility' && zone === 'facility' && elapsed >= nextCoo) {
      nextCoo = elapsed + 4.5 + Math.random() * 3;
      play('pigeon', [(Math.random() - 0.5) * 12, 2 + Math.random() * 3, 9 + Math.random() * 10], { gain: 0.6 });
    }
    // A single finite spatial detail at irregular intervals; authored silence and
    // the prologue/ending own their entire mix and cannot leak these cues.
    if(!facilitySoundscapeEnabled&&!prologueActive&&!exteriorSilence&&['normal','facility'].includes(mode)&&!['street','external'].includes(zone)&&elapsed>=nextDetail){
      nextDetail=elapsed+7.5+Math.random()*11;
      const names=zone==='farm'?['pipe-rattle','water-drip','distant-cough']:zone==='control'?['electric-crackle','pipe-rattle','water-drip']:['water-drip','pipe-rattle','water-drip','electric-crackle'];
      const name=names[detailIndex++%names.length],side=detailIndex%2?1:-1;
      play(name,[listenerPosition[0]+side*1.4, name==='water-drip'?listenerPosition[1]+1.2:listenerPosition[1]-.6,listenerPosition[2]+(detailIndex%3===0?3:-2.3)],{gain:zone==='room'?.65:.8});
    }
    if (!facilitySoundscapeEnabled && zone === 'corridor' && mode !== 'silent' && !prologueActive && elapsed >= nextCorridorTick) {
      nextCorridorTick = elapsed + 8.3 + Math.random() * 9.2;
      play('light-flicker', [listenerPosition[0]+1,2.15,listenerPosition[2]-3], {gain:.45});
    }
    if (helpLoop && !helpSpeech && ctx.currentTime >= helpLoop.nextAt && mode !== 'silent') {
      if (helpLoop.phase === 'knock') {
        play('door-knock', helpLoop.position, { gain: .7 });
        helpLoop.phase = 'voice'; helpLoop.nextAt = ctx.currentTime + .88;
      } else {
        void speakHelp(helpLoop.position, helpLoop.caption, { preserveLoop: true });
        helpLoop.phase = 'knock';
        helpLoop.nextAt = ctx.currentTime + (buffers.get('help')?.duration || 3.7) + 8.5 + Math.random() * 2;
      }
    }
    while (speech?.events.length && ctx.currentTime >= speech.events[0].time) {
      const event = speech.events.shift();
      speech.caption(event.text);
      if (event.done) {
        const finished = speech; speech = null;
        finished.resolve({ recorded: finished.recorded, synthetic:finished.synthetic, source:finished.source, cancelled: false });
      }
    }
    while (helpSpeech?.events.length && ctx.currentTime >= helpSpeech.events[0].time) {
      const event = helpSpeech.events.shift(); helpSpeech.caption(event.text);
      if(event.done){const finished=helpSpeech;helpSpeech=null;finished.resolve({recorded:finished.recorded,synthetic:!suppliedVoices.has('help'),cancelled:false});}
    }
    while (narration?.events.length && ctx.currentTime >= narration.events[0].time) {
      const event = narration.events.shift(); narration.caption(event.text);
      if (event.done) { const finished = narration; narration = null; finished.resolve({ recorded: finished.recorded, synthetic: finished.synthetic, cancelled: false }); }
    }
  }

  function reset() {
    stopHuman();stopPrologue(); stopOutdoorSources(); exteriorSilence=false; pendingStairAlarm=null; cancelSpeech(); cancelHelp(); cancelNarration();
    for (const handle of [...active]) handle.stop();
    nextDetail=4.7;detailIndex=0;elapsed = 0; nextLoop = Infinity; nextCoo = 5; nextCorridorTick = 8.7; silenceEnd = Infinity; quietAt = Infinity; tension = 0; machineryLevel = 1; cueGroups.clear(); cueLastAt.clear();
    zone = 'room'; mode = 'normal'; updateRoom(); syncMode();
  }

  function dispose() {
    if (disposed) return;
    reset(); disposed = true;
    for (const item of [...ambientNodes, ...(recordedRoom ? [recordedRoom] : [])]) {
      try { item.source.stop(); } catch {}
      for (const node of item.nodes) try { node.disconnect(); } catch {}
    }
    ambientNodes = []; recordedRoom = null; buffers.clear(); loads.clear(); impulseCache.clear();
    for (const bus of [prologueEffects, prologueReverb, prologueWet, narrationBus, humanBus, humanWet, humanConvolver]) try { bus?.disconnect(); } catch {}
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  }

  async function configureClips(entries, baseURL = globalThis.document?.baseURI || import.meta.url) {
    if (disposed) return status;
    const changed = [];
    for (const [name, value] of Object.entries(entries || {})) {
      const path = typeof value === 'string' ? value : value?.url;
      if (!path) continue;
      const url = new URL(path, baseURL).href;
      if (sourceURLs[name] === url) continue;
      sourceURLs[name] = url; changed.push(name);
      clipRevisions.set(name, (clipRevisions.get(name) || 0)+1);
      buffers.delete(name); loads.delete(name);
      status.loadedClips = status.loadedClips.filter(key => key !== name);
      status.narrationAvailable = status.narrationAvailable.filter(key => key !== name);
      status.humanAvailable=status.humanAvailable.filter(key=>key!==name);
      status.failedClips = status.failedClips.filter(item => item.name !== name);
      if (VOICE_KEYS.includes(name)||NARRATION_KEYS.includes(name)||HUMAN_VOICE_KEYS.includes(name)) suppliedVoices.add(name);
    }
    if(changed.some(name=>HUMAN_VOICE_KEYS.includes(name)))stopHuman();
    if (changed.some(name => VOICE_KEYS.includes(name))) { cancelSpeech(); cancelHelp(); }
    if (changed.some(name => NARRATION_KEYS.includes(name))) cancelNarration();
    status.voiceKind = suppliedVoices.size ? 'includes supplied voice audio; remaining defaults are built-in Korean synthesis' : 'built-in Korean system synthesis';
    status.observerAvailable=buffers.has('observer1');status.helpAvailable=buffers.has('help');status.feedingAvailable=buffers.has('feeding');status.deviationAvailable=buffers.has('deviation');status.exteriorAvailable=buffers.has('observerExterior');
    // Optional replacement voices stay unloaded until their zone or first use.
    if (ctx) await Promise.all(changed.filter(name=>!VOICE_KEYS.includes(name)&&!NARRATION_KEYS.includes(name)&&!HUMAN_VOICE_KEYS.includes(name)).map(loadClip));
    return status;
  }

  function configureVoices(entries, baseURL) {
    return configureClips(Object.fromEntries(Object.entries(entries || {}).filter(([key]) => VOICE_KEYS.includes(key) || NARRATION_KEYS.includes(key) || HUMAN_VOICE_KEYS.includes(key))), baseURL);
  }

  function configureNarration(entries, baseURL) {
    return configureClips(Object.fromEntries(Object.entries(entries || {}).filter(([key]) => NARRATION_KEYS.includes(key))), baseURL);
  }

  return {
    status, unlock, play, playHuman, stopHuman, prepareHumanVoices, update, setListener, speakIntroRegister, speakObserver, speakFeeding, speakDeviation, speakExterior, beginStairs, beginStreet, beginExternalObservation, stopEnding, configureVoices, cancelSpeech, speakHelp, startHelpLoop, cancelHelp, beginCurtainReveal, silenceWithImpact, silenceBlackout, beginPrologue, stopPrologue, speakLine, cancelNarration, configureNarration, reset, dispose,
    hasHumanClip:id=>HUMAN_VOICE_KEYS.includes(id)&&buffers.has(id),
    setFacilitySoundscapeEnabled(value){facilitySoundscapeEnabled=Boolean(value);},
    getDiagnostics() { return { facilitySoundscapeEnabled, activeSources: active.size, humanSources:humanHandles.size, humanVoiceActive:humanHandles.size>0, announcementActive:!!speech||!!helpSpeech, prologueSources: [...active].filter(handle => handle.clipName?.startsWith('prologue-')).length, cueGroups: cueGroups.size, prologueActive, narrationActive: narration?.id || null, paused, zone, mode, streetActive, exteriorSilence, loadedBuffers:buffers.size, pendingLoads:loads.size }; },
    stopCue(name) { const group = CUE_GROUPS[name] || name; cueGroups.get(group)?.stop(); for (const handle of [...active]) if (handle.clipName === name) handle.stop(); },
    startCityLoop(position = [0, 1.4, 7]) {
      if (!ctx || disposed || exteriorSilence || streetActive || Number.isFinite(nextLoop)) return;
      cityPosition = [...position]; nextLoop = ctx.currentTime;
      update(0);
    },
    setVolume(value) { level = clamp(value, 0, 1); if (master) ramp(master.gain, level, 0.08); },
    setPaused(value) {
      paused = Boolean(value);
      if (!ctx || ctx.state === 'closed') return;
      void (paused ? ctx.suspend() : ctx.resume()).catch(() => {});
    },
    setSceneTension(value) {
      const next = clamp(value, 0, 1);
      if (Math.abs(next - tension) < .01) return;
      tension = next;
      // Never reschedule the global gates while the authored silence is pending.
      if (ambientNodes[2]) ramp(ambientNodes[2].gain.gain, machineryGain(), .8);
    },
    setMachineryLevel(value) { machineryLevel = clamp(value, 0, 1); if (ambientNodes[2]) ramp(ambientNodes[2].gain.gain, machineryGain(), .7); },
    setZone(value) { if (!Object.hasOwn(ROOM_PROFILES, value) || value === zone || (exteriorSilence&&value!=='external')) return; stopHuman();if(value!=='street')stopOutdoorSources();zone = value; updateRoom(); syncMode();prepareVoicesForZone(value); },
    setAmbientMode(value) {
      if (!['normal', 'silent', 'facility', 'cinematic'].includes(value) || (exteriorSilence&&value!=='silent')) return;
      mode = value;
      silenceEnd = Infinity; quietAt = Infinity;
      if (value !== 'normal') {
        nextLoop = Infinity;
        for (const handle of [...active]) if (handle.clipName === 'city') handle.stop();
      }
      if (value === 'silent') {
        stopHuman();cancelHelp(); cancelNarration();
        for (const handle of [...active]) if (!speech?.handles.includes(handle)) handle.stop();
      }
      syncMode();
    },
    async loadManifest(url) {
      const response = await fetch(url);
      if (!response.ok) throw Error(`Audio manifest: HTTP ${response.status}`);
      const manifest = await response.json();
      return configureClips(manifest.clips, new URL(url, globalThis.document?.baseURI || import.meta.url));
    },
  };
}
