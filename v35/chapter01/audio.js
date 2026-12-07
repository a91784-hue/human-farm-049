/**
 * Shared chapter positional audio. Pigeon, wings, city and room tone are licensed
 * field recordings; remaining effects are temporary procedural sound design.
 * Supply licensed recordings through { clips: { step: '...', observer1: '...',
 * help: '...' } }. See assets/audio/CREDITS.md for recording provenance.
 */
export const AUDIO_STATUS = Object.freeze({
  effects: 'recorded pigeon, wings, city and room tone; procedural temporary interaction effects',
  observerVoice: 'temporary Microsoft Heami system synthesis; fixed local audio clips',
  observerLines: ['049번. 기상 확인.'],
});

export const DEFAULT_AUDIO_CLIPS = Object.freeze({
  pigeon: new URL('../../chapter01/assets/audio/pigeon-coo.ogg', import.meta.url).href,
  flutter: new URL('../../chapter01/assets/audio/pigeon-flap.ogg', import.meta.url).href,
  city: new URL('../../chapter01/assets/audio/city-loop.ogg', import.meta.url).href,
  roomTone: new URL('../../chapter01/assets/audio/room-tone.ogg', import.meta.url).href,
  observer1: new URL('./assets/audio/observer-v35-049.wav', import.meta.url).href,
  help: new URL('../../chapter01/assets/audio/help-048.wav', import.meta.url).href,
});

const clamp = (n, low, high) => Math.max(low, Math.min(high, Number(n) || 0));

export function createChapterAudio({ clips = {}, volume = 0.65 } = {}) {
  let ctx, master, ambience, effects, voice, reverbSend, reverbReturn, convolver;
  let paused = false, disposed = false, zone = 'room', mode = 'normal';
  let level = clamp(volume, 0, 1), elapsed = 0, nextLoop = Infinity, nextCoo = 5;
  let noiseBuffer, ambientNodes = [], speech = null, helpSpeech = null, sequence = 0, recordedRoom = null;
  let nextCorridorTick = 8.7, silenceEnd = Infinity, quietAt = Infinity, tension = 0, helpLoop = null;
  let cityPosition = [0, 1.4, 7];
  const buffers = new Map(), loads = new Map(), active = new Set(), impulseCache = new Map();
  const listenerPosition = [0, 1.6, 3], listenerForward = [0, 0, -1];
  const sourceURLs = { ...DEFAULT_AUDIO_CLIPS, ...clips };
  const status = {
    supported: typeof globalThis.AudioContext === 'function' || typeof globalThis.webkitAudioContext === 'function',
    unlocked: false, recordedObserver: false, observerAvailable: false, helpAvailable: false,
    voiceKind: clips.observer1 || clips.help ? 'supplied audio' : 'temporary system synthesis',
    recordedEffects: [], loadedClips: [], failedClips: [], ...AUDIO_STATUS,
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
    const settings = zone === 'corridor' ? [1.5, 3.3, 0.17] : zone === 'facility' ? [3.1, 2.8, 0.21] : zone === 'control' ? [.64, 3.9, .07] : [0.48, 3.7, 0.09];
    if (!impulseCache.has(zone)) impulseCache.set(zone, impulse(settings[0], settings[1]));
    convolver.buffer = impulseCache.get(zone);
    ramp(reverbSend.gain, settings[2]);
    const motor = ambientNodes[2]?.nodes.find(node => 'panningModel' in node);
    if (motor) {
      const position = zone === 'corridor' ? [0,2.2,-8] : zone === 'control' ? [-1,1,-22] : [0,4,18];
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
    const record = { source, nodes, endAt, stop() {
      try { source.stop(); } catch {}
      for (const node of nodes) try { node.disconnect(); } catch {}
      active.delete(record);
    } };
    active.add(record);
    source.onended = () => {
      for (const node of nodes) try { node.disconnect(); } catch {}
      active.delete(record);
    };
    return record;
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
      ramp(ambientNodes[0].gain.gain, mode === 'facility' ? 0.006 : recordedRoom ? 0.012 : 0.055, 1.5);
      ramp(ambientNodes[1].gain.gain, 0, 0.25);
      ramp(ambientNodes[2].gain.gain, zone === 'control' ? .009 : zone === 'corridor' ? .014 + tension * .009 : mode === 'facility' ? .025 + tension * .014 : 0, 1.5);
      ramp(ambientNodes[3].gain.gain, mode === 'facility' ? 0.003 : 0.009, 1.5);
    }
    if (recordedRoom) ramp(recordedRoom.gain.gain, zone === 'control' ? .025 : zone === 'corridor' ? 0.045 : mode === 'facility' ? 0.018 : 0.16, 1.2);
  }

  async function loadClip(name) {
    if (!sourceURLs[name] || !ctx) return null;
    if (buffers.has(name)) return buffers.get(name);
    if (loads.has(name)) return loads.get(name);
    const task = (async () => {
      try {
        const response = await fetch(sourceURLs[name]);
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        if (!disposed) {
          buffers.set(name, buffer);
          status.loadedClips.push(name);
          if (['pigeon','flutter','city','roomTone'].includes(name)) status.recordedEffects.push(name);
          status.observerAvailable = buffers.has('observer1');
          status.helpAvailable = buffers.has('help');
          if (name === 'roomTone') startRecordedRoom(buffer);
        }
        return buffer;
      } catch (error) {
        status.failedClips.push({ name, error: String(error?.message || error) });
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
      reverbSend = ctx.createGain(); reverbReturn = ctx.createGain(); convolver = ctx.createConvolver();
      reverbSend.connect(convolver); convolver.connect(reverbReturn); reverbReturn.connect(master);
      // Reverb receives the gated buses, so silence cannot leak the ambient bed.
      for (const bus of [ambience, effects, voice]) { bus.connect(master); bus.connect(reverbSend); }
      noiseBuffer = makeNoise(); updateRoom(); startAmbience(); syncMode(); setListener(listenerPosition, listenerForward);
      for (const name of Object.keys(sourceURLs)) void loadClip(name);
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
    const output = spatialOutput(options.voice ? voice : effects, position);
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

  function play(name, position, options = {}) {
    if (!ctx || paused || disposed || (mode === 'silent' && !options.voice && name !== 'curtain')) return null;
    if (buffers.has(name)) return recorded(name, position, options);
    const handles = [], offset = Math.max(0, options.at || 0), strength = clamp(options.gain ?? 1, 0, 2);
    const n = config => handles.push(noise({ ...config, at: offset + (config.at || 0), gain: (config.gain || 0.05) * strength, position: config.position || position }));
    const t = config => handles.push(tone({ ...config, at: offset + (config.at || 0), gain: (config.gain || 0.025) * strength, position: config.position || position }));
    const clip = (key, config) => { const handle = recorded(key, config.position || position, { ...config, gain: config.gain * strength, at: offset + (config.at || 0) }); if (handle) handles.push(handle); return handle; };
    switch (name) {
      case 'breath':
        n({ duration: 1.3, gain: 0.09, frequency: 1200, type: 'bandpass', q: 0.45, attack: 0.4 });
        n({ at: 1.45, duration: 1.45, gain: 0.065, frequency: 760, type: 'bandpass', attack: 0.35 }); break;
      case 'step': {
        const hard = zone === 'corridor' || zone === 'control';
        n({ duration: hard ? 0.13 : 0.1, gain: hard ? 0.15 : 0.085, frequency: hard ? 1400 : 650 });
        t({ duration: 0.12, gain: 0.035, frequency: hard ? 118 : 72, endFrequency: 45 });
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
        for (const at of [0, 0.48, 0.97]) {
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
    return { stop() { for (const handle of handles) handle.stop(); }, procedural: true };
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

  function cancelSpeech() {
    sequence++;
    if (!speech) return;
    for (const handle of speech.handles) handle.stop();
    speech.caption('');
    speech.resolve({ recorded: speech.recorded, synthetic:speech.synthetic, source:status.observerVoice, cancelled: true });
    speech = null;
  }

  async function speakObserver(onCaption = () => {}, { position = [0, 2.2, 6.2] } = {}) {
    cancelSpeech();
    const token = sequence;
    // Clips preload on unlock. A delayed network response must never stall play.
    const recording = buffers.get('observer1');
    if (disposed || token !== sequence) return { recorded: false, cancelled: true };
    const recordedVoice = Boolean(recording);
    status.recordedObserver = recordedVoice;
    status.observerVoice = recordedVoice ? (clips.observer1 ? 'supplied voice audio' : 'temporary Microsoft Heami system synthesis') : 'voice clip unavailable; caption timing only';
    if (!ctx) return { recorded: false, unavailable: true };
    const start = ctx.currentTime + 0.06;
    const firstDuration = recording?.duration || 2.6;
    const end = start + firstDuration + 0.25;
    return new Promise(resolve => {
      speech = { resolve, recorded: recordedVoice, synthetic: !clips.observer1, handles: [], caption: onCaption, events: [
        { time: start, text: AUDIO_STATUS.observerLines[0] },
        { time: start + firstDuration, text: '' },
        { time: end, text: '', done: true },
      ] };
      if (recordedVoice) {
        reverbReturn.gain.setValueAtTime(1, start);
        speech.handles.push(recorded('observer1', position, { voice: true, gain: 0.78, at: start - ctx.currentTime }));
      }
    });
  }

  function cancelHelp({ preserveLoop = false } = {}) {
    if (!preserveLoop) helpLoop = null;
    for (const handle of [...active]) if (handle.clipName === 'door-knock' || handle.clipName === 'help') handle.stop();
    if (!helpSpeech) return;
    for (const handle of helpSpeech.handles) handle.stop();
    helpSpeech.caption('');
    helpSpeech.resolve({recorded:helpSpeech.recorded, synthetic:!clips.help, cancelled:true});
    helpSpeech = null;
  }

  function speakHelp(position = [1.1,1.1,-4], onCaption = () => {}, { preserveLoop = false } = {}) {
    cancelHelp({ preserveLoop });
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
    cancelHelp(); cancelSpeech(); nextLoop = Infinity;
    for (const handle of [...active]) if (handle.clipName !== 'curtain') handle.stop();
    // Sound beds stop, but authored positional cues remain audible. V35 owns
    // its reveal timing in the chapter state machine, without an automatic swell.
    mode = 'cinematic'; quietAt = Infinity; syncMode();
    silenceEnd = ctx && Number.isFinite(silentSeconds) ? ctx.currentTime + clamp(silentSeconds, .35, 3) : Infinity;
  }

  function silenceWithImpact(position = [0, 3, 8]) {
    if (!ctx || disposed || paused) return;
    cancelHelp(); cancelSpeech(); nextLoop = Infinity; silenceEnd = Infinity;
    mode = 'cinematic'; syncMode();
    play('low-impact', position);
    quietAt = ctx.currentTime + .17;
    // Schedule the actual gates on the audio clock. Rendering hitches cannot
    // stretch the sting or leave a reverberation tail through the silence.
    for (const bus of [effects, reverbReturn]) {
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(1, ctx.currentTime);
      bus.gain.setValueAtTime(1, quietAt - .012);
      bus.gain.linearRampToValueAtTime(0, quietAt);
    }
  }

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
    if (mode === 'normal' && ctx.currentTime + 0.1 >= nextLoop) {
      const at = Math.max(0, nextLoop - ctx.currentTime);
      // One eight-second excerpt, identical offset/gain/filter, every eleven
      // audio seconds. Pausing AudioContext freezes the phrase and its schedule.
      play('city', cityPosition, { at, offset: 0, duration: 8, gain: 0.2 });
      nextLoop += 11;
    }
    if (mode === 'facility' && zone === 'facility' && elapsed >= nextCoo) {
      nextCoo = elapsed + 4.5 + Math.random() * 3;
      play('pigeon', [(Math.random() - 0.5) * 12, 2 + Math.random() * 3, 9 + Math.random() * 10], { gain: 0.6 });
    }
    if (zone === 'corridor' && mode !== 'silent' && elapsed >= nextCorridorTick) {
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
        finished.resolve({ recorded: finished.recorded, synthetic:finished.synthetic, source:status.observerVoice, cancelled: false });
      }
    }
    while (helpSpeech?.events.length && ctx.currentTime >= helpSpeech.events[0].time) {
      const event = helpSpeech.events.shift(); helpSpeech.caption(event.text);
      if(event.done){const finished=helpSpeech;helpSpeech=null;finished.resolve({recorded:finished.recorded,synthetic:!clips.help,cancelled:false});}
    }
  }

  function reset() {
    cancelSpeech(); cancelHelp();
    for (const handle of [...active]) handle.stop();
    elapsed = 0; nextLoop = Infinity; nextCoo = 5; nextCorridorTick = 8.7; silenceEnd = Infinity; quietAt = Infinity; tension = 0;
    zone = 'room'; mode = 'normal'; updateRoom(); syncMode();
  }

  function dispose() {
    reset(); disposed = true;
    for (const item of [...ambientNodes, ...(recordedRoom ? [recordedRoom] : [])]) {
      try { item.source.stop(); } catch {}
      for (const node of item.nodes) try { node.disconnect(); } catch {}
    }
    ambientNodes = []; recordedRoom = null; buffers.clear(); loads.clear(); impulseCache.clear();
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  }

  return {
    status, unlock, play, update, setListener, speakObserver, cancelSpeech, speakHelp, startHelpLoop, cancelHelp, beginCurtainReveal, silenceWithImpact, reset, dispose,
    startCityLoop(position = [0, 1.4, 7]) {
      if (!ctx || disposed || Number.isFinite(nextLoop)) return;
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
      if (ambientNodes[2]) ramp(ambientNodes[2].gain.gain, zone === 'control' ? .009 : zone === 'corridor' ? .014 + tension * .009 : mode === 'facility' ? .025 + tension * .014 : 0, .8);
    },
    setZone(value) { if (!['room', 'facility', 'corridor', 'control'].includes(value) || value === zone) return; zone = value; updateRoom(); syncMode(); },
    setAmbientMode(value) {
      if (!['normal', 'silent', 'facility', 'cinematic'].includes(value)) return;
      mode = value;
      silenceEnd = Infinity; quietAt = Infinity;
      if (value !== 'normal') {
        nextLoop = Infinity;
        for (const handle of [...active]) if (handle.clipName === 'city') handle.stop();
      }
      if (value === 'silent') {
        cancelHelp();
        for (const handle of [...active]) if (!speech?.handles.includes(handle)) handle.stop();
      }
      syncMode();
    },
    async loadManifest(url) {
      const response = await fetch(url);
      if (!response.ok) throw Error(`Audio manifest: HTTP ${response.status}`);
      const manifest = await response.json();
      for (const [name, value] of Object.entries(manifest.clips || {})) {
        const path = typeof value === 'string' ? value : value.url;
        if (path) sourceURLs[name] = new URL(path, new URL(url, document.baseURI)).href;
      }
      if (ctx) await Promise.all(Object.keys(sourceURLs).map(loadClip));
      return status;
    },
  };
}
