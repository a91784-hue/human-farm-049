import * as THREE from 'room-module-2';

const clock = () => globalThis.performance?.now?.() ?? Date.now();
const clamp = THREE.MathUtils.clamp;

/** Only URLs usable by a browser media element; never script/data/file URLs. */
export function resolveVideoURL(value, baseURL = globalThis.document?.baseURI || import.meta.url) {
  if (typeof value !== 'string') throw new TypeError('Video URL must be a string.');
  const text = value.trim();
  if (!text) return '';
  if (/[\u0000-\u001f\u007f]/.test(text)) throw new TypeError('Control characters are not allowed in video URLs.');
  const url = new URL(text, baseURL);
  if (!['http:', 'https:', 'blob:'].includes(url.protocol)) throw new TypeError('Video URLs must use HTTP, HTTPS, blob, or a relative HTTP(S) path.');
  return url.href;
}

export async function loadVideoManifest(url, {timeoutMs = 4000} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {signal: controller.signal, cache: 'no-cache'});
    if (!response.ok) throw new Error('Media manifest HTTP ' + response.status);
    const manifest = await response.json();
    if (!manifest || !Array.isArray(manifest.feeds)) throw new Error('Media manifest needs a feeds array.');
    return {...manifest, baseURL: new URL(String(url), globalThis.document?.baseURI || import.meta.url).href};
  } finally { clearTimeout(timer); }
}

/**
 * A bounded pool of actual HTMLVideoElement + VideoTexture feeds. Creation and
 * loading are lazy: unviewed channels have no element, decoder or texture.
 * Moving the returned element into a device UI uses that SAME decoder.
 * Empty entries intentionally remain empty; the host chooses its real still.
 */
export function createVideoFeeds({manifest = {feeds: []}, maxActive = 1, baseURL,
  onChange = null, createElement = null, loadingTimeoutMs = 10000} = {}) {
  const entries = new Map();
  const limit = clamp(Math.floor(maxActive) || 1, 1, 2);
  let visibleIds = [], disposed = false, hidden = !!globalThis.document?.hidden;
  let documentVisibilityHandler = null;
  const diagnostics = {
    maxActive: limit, activeDecoders: 0, videoElements: 0, videoTextures: 0,
    successfulStarts: 0, pauses: 0, sourceChanges: 0, failures: 0,
    emptyFeeds: 0, visibleIds: [],
    loadingPolicy: 'Lazy viewed channels only; muted playback; pause every offscreen/background feed.',
    texturePolicy: 'One VideoTexture per loaded feed; linear sampling, no mipmaps, no scene render/readback per frame.'
  };

  const emit = entry => onChange?.(status(entry));
  function status(entry) {
    if (!entry) return null;
    return {id: entry.id, label: entry.config.label || entry.id, state: entry.state,
      sourceConfigured: !!entry.url, url: entry.url, visible: visibleIds.includes(entry.id),
      requestedPlaying: entry.requestedPlaying, playing: !!entry.video && !entry.video.paused && !entry.video.ended,
      hasFrame: entry.hasFrame, error: entry.error, currentTime: entry.video?.currentTime || 0,
      duration: Number.isFinite(entry.video?.duration) ? entry.video.duration : null,
      width: entry.video?.videoWidth || 0, height: entry.video?.videoHeight || 0,
      loop: entry.config.loop !== false, startTimestamp: entry.config.startTimestamp || null,
      decodedFrames: entry.video?.getVideoPlaybackQuality?.().totalVideoFrames ?? null,
      oversized: (entry.video?.videoWidth || 0) > 1920 || (entry.video?.videoHeight || 0) > 1080};
  }
  function inventory() {
    diagnostics.activeDecoders = [...entries.values()].filter(e => e.video && !e.video.paused && !e.video.ended).length;
    diagnostics.videoElements = [...entries.values()].filter(e => e.video).length;
    diagnostics.videoTextures = [...entries.values()].filter(e => e.texture).length;
    diagnostics.emptyFeeds = [...entries.values()].filter(e => !e.url).length;
    diagnostics.visibleIds = visibleIds.slice();
  }
  function pauseElement(entry, reason = 'offscreen') {
    if (!entry.video) return;
    if (!entry.video.paused) { entry.video.pause(); diagnostics.pauses++; }
    entry.video.autoplay = false; entry.video.preload = 'none'; entry.startPending = false;
    entry.loadingSince = entry.waitingSince = 0;
    if (!['error', 'blocked', 'empty', 'ended'].includes(entry.state)) entry.state = entry.hasFrame ? 'paused' : reason;
  }
  function destroyMedia(entry) {
    if (!entry.video) return;
    pauseElement(entry);
    for (const [event, handler] of entry.listeners) entry.video.removeEventListener(event, handler);
    entry.texture?.dispose(); entry.texture = null;
    entry.video.removeAttribute('src');
    try { entry.video.load(); } catch {}
    entry.video.remove?.(); entry.video = null; entry.listeners = []; entry.hasFrame = false;
  }
  function fail(entry, error, blocked = false) {
    entry.error = String(error?.message || error || 'Media playback failed.').slice(0, 300);
    entry.state = blocked ? 'blocked' : 'error'; entry.hasFrame = false;
    pauseElement(entry); diagnostics.failures++; emit(entry); inventory();
  }
  function eligible(entry) {
    return !!entry?.url && entry.requestedPlaying && !['error', 'blocked', 'ended'].includes(entry.state);
  }
  function winners() {
    return disposed || hidden ? [] : visibleIds.map(id => entries.get(id)).filter(eligible).slice(0, limit);
  }
  function ensureMedia(entry) {
    if (entry.video || !entry.url || disposed) return entry.video;
    const video = createElement ? createElement('video') : globalThis.document?.createElement('video');
    if (!video) { fail(entry, 'HTML video is unavailable in this environment.'); return null; }
    entry.video = video; entry.listeners = []; entry.hasFrame = false;
    // CORS mode is set BEFORE src. Missing ACAO causes a media error and keeps
    // the still fallback; an unsafe video is never submitted to WebGL.
    video.crossOrigin = 'anonymous'; video.setAttribute?.('crossorigin', 'anonymous');
    video.muted = true; video.defaultMuted = true; video.volume = 0;
    video.playsInline = true; video.setAttribute?.('playsinline', ''); video.setAttribute?.('muted', '');
    video.loop = entry.config.loop !== false; video.autoplay = false; video.preload = 'none';
    video.disablePictureInPicture = true; video.setAttribute?.('aria-label', entry.config.label || entry.id);
    const generation = entry.generation;
    const listen = (name, callback) => {
      const handler = () => { if (!disposed && entry.generation === generation && entry.video === video) callback(); };
      video.addEventListener(name, handler); entry.listeners.push([name, handler]);
    };
    listen('loadeddata', () => {
      try {
        // One tiny canvas origin check on the first decoded frame. This is not
        // a screen capture or per-frame readback; it prevents a tainted texture
        // from interrupting the main WebGL render loop.
        if (globalThis.document?.createElement) {
          const check = document.createElement('canvas'); check.width = check.height = 1;
          const ctx = check.getContext('2d', {willReadFrequently: true});
          if (ctx?.drawImage && ctx?.getImageData) { ctx.drawImage(video, 0, 0, 1, 1); ctx.getImageData(0, 0, 1, 1); }
        }
        if (!entry.texture) {
          entry.texture = new THREE.VideoTexture(video); entry.texture.name = 'external_video_' + entry.id;
          entry.texture.colorSpace = THREE.SRGBColorSpace; entry.texture.generateMipmaps = false;
          entry.texture.minFilter = THREE.LinearFilter; entry.texture.magFilter = THREE.LinearFilter;
        }
        entry.hasFrame = true; entry.loadingSince = entry.waitingSince = 0;
        entry.state = video.paused ? 'paused' : 'playing'; emit(entry); inventory();
      } catch (error) { fail(entry, 'Video origin/CORS validation failed: ' + error.message); }
    });
    listen('playing', () => {
      // A pending play promise may settle after the player looked away.
      if (!winners().includes(entry)) { pauseElement(entry); inventory(); return; }
      entry.state = entry.hasFrame ? 'playing' : 'loading'; entry.waitingSince = 0; entry.startPending = false;
      diagnostics.successfulStarts++; emit(entry); inventory();
    });
    listen('waiting', () => { entry.waitingSince ||= clock(); entry.state = 'buffering'; });
    listen('canplay', () => { entry.waitingSince = 0; });
    listen('ended', () => { entry.state = 'ended'; entry.requestedPlaying = false; entry.startPending = false; emit(entry); inventory(); });
    listen('error', () => fail(entry, 'MP4 source, network or CORS error' + (video.error?.code ? ' (' + video.error.code + ')' : '') + '.'));
    video.src = entry.url;
    entry.state = 'idle'; inventory(); return video;
  }
  function begin(entry) {
    const video = ensureMedia(entry);
    if (!video || entry.startPending || !video.paused || ['error', 'blocked'].includes(entry.state)) return;
    video.autoplay = true; video.preload = 'auto'; entry.loadingSince ||= entry.hasFrame ? 0 : clock(); entry.startPending = true;
    entry.state = entry.hasFrame ? 'paused' : 'loading';
    const generation = entry.generation;
    try {
      const result = video.play();
      Promise.resolve(result).then(() => {
        if (disposed || entry.generation !== generation || entry.video !== video) return;
        entry.startPending = false;
        if (!winners().includes(entry)) pauseElement(entry);
        inventory();
      }).catch(error => {
        if (disposed || entry.generation !== generation || entry.video !== video) return;
        entry.startPending = false;
        if (error?.name === 'AbortError' && !winners().includes(entry)) return;
        fail(entry, error, error?.name === 'NotAllowedError');
      });
    } catch (error) { fail(entry, error, error?.name === 'NotAllowedError'); }
  }
  function rebalance() {
    const active = winners();
    // Pause first, then start; a feed switch never exceeds the decoder budget.
    for (const entry of entries.values()) if (!active.includes(entry)) pauseElement(entry);
    for (const entry of active) begin(entry);
    inventory();
  }
  function setSource(id, value, sourceOptions = {}) {
    if (disposed) return false;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new TypeError('Invalid video channel ID.');
    let entry = entries.get(id);
    if (!entry) {
      entry = {id, config: {id, loop: true}, url: '', video: null, texture: null, listeners: [],
        requestedPlaying: true, hasFrame: false, state: 'empty', error: null, generation: 0,
        startPending: false, loadingSince: 0, waitingSince: 0};
      entries.set(id, entry);
    }
    const resolved = resolveVideoURL(value, sourceOptions.baseURL || entry.config.baseURL || baseURL || manifest.baseURL || globalThis.document?.baseURI || import.meta.url);
    entry.generation++; destroyMedia(entry);
    entry.url = resolved; entry.error = null; entry.state = resolved ? 'idle' : 'empty';
    entry.requestedPlaying = sourceOptions.autoplay ?? entry.config.autoplay !== false;
    if (typeof sourceOptions.loop === 'boolean') entry.config.loop = sourceOptions.loop;
    diagnostics.sourceChanges++; emit(entry); rebalance(); return true;
  }
  function setManifest(next) {
    if (!next || !Array.isArray(next.feeds)) throw new TypeError('Video manifest needs a feeds array.');
    manifest = next;
    for (const config of next.feeds) {
      if (!config || typeof config.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(config.id)) continue;
      if (!entries.has(config.id)) entries.set(config.id, {id: config.id, config: {}, url: '', video: null, texture: null,
        listeners: [], requestedPlaying: true, hasFrame: false, state: 'empty', error: null,
        generation: 0, startPending: false, loadingSince: 0, waitingSince: 0});
      const entry = entries.get(config.id); entry.config = {...config, baseURL: next.baseURL || baseURL};
      try { setSource(config.id, config.url || '', {baseURL: entry.config.baseURL, autoplay: config.autoplay !== false}); }
      catch (error) { entry.url = ''; fail(entry, error); }
    }
    inventory(); return true;
  }

  const api = {
    diagnostics, setManifest, setSource,
    setVisible(ids = []) {
      const next = [...new Set(ids.filter(id => entries.has(id)))];
      const changed = next.length !== visibleIds.length || next.some((id, index) => id !== visibleIds[index]);
      visibleIds = next; if (changed) rebalance(); return visibleIds.slice();
    },
    play(id) {
      const entry = entries.get(id); if (!entry?.url || disposed) return false;
      entry.requestedPlaying = true;
      if (['error', 'blocked'].includes(entry.state)) { entry.generation++; destroyMedia(entry); entry.error = null; entry.state = 'idle'; }
      if (entry.state === 'ended') { if (entry.video) entry.video.currentTime = 0; entry.state = 'paused'; }
      rebalance(); return true;
    },
    pause(id) { const entry = entries.get(id); if (!entry) return false; entry.requestedPlaying = false; pauseElement(entry, 'paused'); emit(entry); rebalance(); return true; },
    toggle(id) { const entry = entries.get(id); return entry?.requestedPlaying ? api.pause(id) : api.play(id); },
    pauseAll() { visibleIds = []; rebalance(); },
    getTexture(id) { const entry = entries.get(id); return entry?.hasFrame && entry.state !== 'error' ? entry.texture : null; },
    getVideoElement(id) { return entries.get(id)?.video || null; },
    getStatus(id) { return status(entries.get(id)); },
    list() { return [...entries.values()].map(status); },
    update() {
      if (disposed) return;
      const now = clock();
      for (const entry of winners()) {
        const since = entry.waitingSince || (!entry.hasFrame ? entry.loadingSince : 0);
        if (since && now - since > loadingTimeoutMs) fail(entry, 'Video loading timed out; showing the local still.');
      }
      inventory();
    },
    dispose() {
      if (disposed) return; disposed = true; visibleIds = [];
      if (documentVisibilityHandler) globalThis.document?.removeEventListener('visibilitychange', documentVisibilityHandler);
      for (const entry of entries.values()) { entry.generation++; destroyMedia(entry); }
      entries.clear(); inventory();
    }
  };
  if (globalThis.document?.addEventListener) {
    documentVisibilityHandler = () => { hidden = !!document.hidden; rebalance(); };
    document.addEventListener('visibilitychange', documentVisibilityHandler);
  }
  setManifest(manifest);
  return api;
}
