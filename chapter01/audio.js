/**
 * Chapter 01 positional audio. Pigeon, wings, city and room tone are licensed
 * field recordings; remaining effects are temporary procedural sound design.
 * Supply licensed recordings through { clips: { step: '...', observer1: '...',
 * observer2: '...' } }. See assets/audio/CREDITS.md for recording provenance.
 */
export const AUDIO_STATUS = Object.freeze({
  effects: 'recorded pigeon, wings, city and room tone; procedural temporary interaction effects',
  observerVoice: 'recording required',
  observerLines: ['실험체 049번. 기상 확인.', '관찰을 시작합니다.'],
});

export const DEFAULT_AUDIO_CLIPS = Object.freeze({
  pigeon: new URL('./assets/audio/pigeon-coo.ogg', import.meta.url).href,
  flutter: new URL('./assets/audio/pigeon-flap.ogg', import.meta.url).href,
  city: new URL('./assets/audio/city-loop.ogg', import.meta.url).href,
  roomTone: new URL('./assets/audio/room-tone.ogg', import.meta.url).href,
});

const clamp = (n, low, high) => Math.max(low, Math.min(high, Number(n) || 0));

export function createChapterAudio({ clips = {}, volume = 0.65 } = {}) {
  let ctx, master, ambience, effects, voice, reverbSend, reverbReturn, convolver;
  let paused = false, disposed = false, zone = 'room', mode = 'normal';
  let level = clamp(volume, 0, 1), elapsed = 0, nextLoop = Infinity, nextCoo = 5;
  let noiseBuffer, ambientNodes = [], speech = null, sequence = 0, recordedRoom = null;
  let cityPosition = [0, 1.4, 7];
  const buffers = new Map(), loads = new Map(), active = new Set();
  const listenerPosition = [0, 1.6, 3], listenerForward = [0, 0, -1];
  const sourceURLs = { ...DEFAULT_AUDIO_CLIPS, ...clips };
  const status = {
    supported: typeof globalThis.AudioContext === 'function' || typeof globalThis.webkitAudioContext === 'function',
    unlocked: false, recordedObserver: false, recordedEffects: [], failedClips: [], ...AUDIO_STATUS,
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
    const settings = zone === 'corridor' ? [2.1, 2.8, 0.24] : zone === 'facility' ? [3.6, 2.5, 0.3] : [0.48, 3.7, 0.09];
    convolver.buffer = impulse(settings[0], settings[1]);
    ramp(reverbSend.gain, settings[2]);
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
    ramp(ambience.gain, mode === 'silent' ? 0 : 0.8, 0.18);
    ramp(effects.gain, mode === 'silent' ? 0 : 1, 0.08);
    ramp(reverbReturn.gain, mode === 'silent' ? 0 : 1, 0.08);
    if (ambientNodes.length) {
      ramp(ambientNodes[0].gain.gain, mode === 'facility' ? 0.009 : recordedRoom ? 0.012 : 0.055, 1.5);
      ramp(ambientNodes[1].gain.gain, 0, 0.25);
      ramp(ambientNodes[2].gain.gain, mode === 'facility' ? 0.065 : 0, 1.5);
      ramp(ambientNodes[3].gain.gain, mode === 'facility' ? 0.003 : 0.009, 1.5);
    }
    if (recordedRoom) ramp(recordedRoom.gain.gain, mode === 'facility' ? 0.035 : 0.16, 1.2);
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
          status.recordedEffects.push(name);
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
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = name === 'city' ? 1300 : 18000;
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
    if (!ctx || paused || disposed || (mode === 'silent' && !options.voice)) return null;
    if (buffers.has(name)) return recorded(name, position, options);
    const handles = [], offset = Math.max(0, options.at || 0), strength = clamp(options.gain ?? 1, 0, 2);
    const n = config => handles.push(noise({ ...config, at: offset + (config.at || 0), gain: (config.gain || 0.05) * strength, position }));
    const t = config => handles.push(tone({ ...config, at: offset + (config.at || 0), gain: (config.gain || 0.025) * strength, position }));
    switch (name) {
      case 'breath':
        n({ duration: 1.3, gain: 0.09, frequency: 1200, type: 'bandpass', q: 0.45, attack: 0.4 });
        n({ at: 1.45, duration: 1.45, gain: 0.065, frequency: 760, type: 'bandpass', attack: 0.35 }); break;
      case 'step': {
        const hard = zone === 'corridor';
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
    speech.resolve({ recorded: speech.recorded, cancelled: true });
    speech = null;
  }

  async function speakObserver(onCaption = () => {}) {
    cancelSpeech();
    const token = sequence;
    // Clips preload on unlock. A delayed network response must never stall play.
    const recordings = ['observer1', 'observer2'].map(name => buffers.get(name));
    if (disposed || token !== sequence) return { recorded: false, cancelled: true };
    const recordedVoice = recordings.every(Boolean);
    status.recordedObserver = recordedVoice;
    status.observerVoice = recordedVoice ? 'supplied recordings' : 'recording required; caption timing only';
    if (!ctx) return { recorded: false, unavailable: true };
    const start = ctx.currentTime + 0.22;
    const firstDuration = recordings[0]?.duration || 3.2;
    const secondStart = start + firstDuration + 1.25;
    const end = secondStart + (recordings[1]?.duration || 2.5) + 0.5;
    return new Promise(resolve => {
      speech = { resolve, recorded: recordedVoice, handles: [], caption: onCaption, events: [
        { time: start, text: AUDIO_STATUS.observerLines[0] },
        { time: start + firstDuration, text: '' },
        { time: secondStart, text: AUDIO_STATUS.observerLines[1] },
        { time: end, text: '', done: true },
      ] };
      if (recordedVoice) {
        reverbReturn.gain.setValueAtTime(1, start);
        speech.handles.push(recorded('observer1', [0, 3.8, 10], { voice: true, gain: 0.9, at: start - ctx.currentTime }));
        speech.handles.push(recorded('observer2', [0, 3.8, 10], { voice: true, gain: 0.9, at: secondStart - ctx.currentTime }));
      }
    });
  }

  function update(dt) {
    if (!ctx || paused || disposed || ctx.state !== 'running') return;
    elapsed += clamp(dt, 0, 0.1);
    if (mode === 'normal' && ctx.currentTime + 0.1 >= nextLoop) {
      const at = Math.max(0, nextLoop - ctx.currentTime);
      // One eight-second excerpt, identical offset/gain/filter, every eleven
      // audio seconds. Pausing AudioContext freezes the phrase and its schedule.
      play('city', cityPosition, { at, offset: 0, duration: 8, gain: 0.2 });
      nextLoop += 11;
    }
    if (mode === 'facility' && elapsed >= nextCoo) {
      nextCoo = elapsed + 4.5 + Math.random() * 3;
      play('pigeon', [(Math.random() - 0.5) * 12, 2 + Math.random() * 3, 9 + Math.random() * 10], { gain: 0.6 });
    }
    while (speech?.events.length && ctx.currentTime >= speech.events[0].time) {
      const event = speech.events.shift();
      speech.caption(event.text);
      if (event.done) {
        const finished = speech; speech = null;
        finished.resolve({ recorded: finished.recorded, cancelled: false });
      }
    }
  }

  function reset() {
    cancelSpeech();
    for (const handle of [...active]) handle.stop();
    elapsed = 0; nextLoop = Infinity; nextCoo = 5;
    zone = 'room'; mode = 'normal'; updateRoom(); syncMode();
  }

  function dispose() {
    reset(); disposed = true;
    for (const item of [...ambientNodes, ...(recordedRoom ? [recordedRoom] : [])]) {
      try { item.source.stop(); } catch {}
      for (const node of item.nodes) try { node.disconnect(); } catch {}
    }
    ambientNodes = []; recordedRoom = null; buffers.clear(); loads.clear();
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  }

  return {
    status, unlock, play, update, setListener, speakObserver, cancelSpeech, reset, dispose,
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
    setZone(value) { if (!['room', 'facility', 'corridor'].includes(value) || value === zone) return; zone = value; updateRoom(); },
    setAmbientMode(value) {
      if (!['normal', 'silent', 'facility'].includes(value)) return;
      mode = value;
      if (value !== 'normal') {
        nextLoop = Infinity;
        for (const handle of [...active]) if (handle.clipName === 'city') handle.stop();
      }
      if (value === 'silent') for (const handle of [...active]) if (!speech?.handles.includes(handle)) handle.stop();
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
