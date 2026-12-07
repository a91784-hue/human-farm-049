/**
 * Chapter 02 story timing, independent of rendering, sound and storage.
 * Spatial cues latch once reached so looking away, fast movement or a save
 * restore cannot strand the player. The control door still requires a real
 * open-door signal before entry can complete the chapter.
 */
export const CORRIDOR_CHECKPOINTS = Object.freeze([
  'corridor-enter',
  'door048-silent',
  'cctv-seen',
  'control-open',
  'chapter02-complete',
]);

export const CORRIDOR_TIMINGS = Object.freeze({
  discovery: 2.8,
  knockBeforeHelp: 1.6,
  minimumHelp: 1.4,
  silenceBeforeCoo: 1.8,
  cooBeforeCCTV: 2.4,
  cameraTurn: 4.6,
  cameraHold: 1,
  controlRoom: 8,
});

const ANCHORS = Object.freeze({door048: [-1.06, -4.15], door047: [1.06, -7.55], cctv: [-.86, -9.15]});
const EPSILON = 1e-8;
const reachedTime = (elapsed, required) => elapsed + EPSILON >= required;

export function createCorridorState() {
  let stage = 'approach', elapsed = 0, stageTime = 0, paused = false, complete = false;
  let checkpoint = null, entered = false, canOpenControl = false;
  let seen048 = false, near048 = false, seen047 = false, nearCCTV = false, nearControl = false;
  const fired = new Set();

  function transition(next) { stage = next; stageTime = 0; }
  function emit(name, events) {
    if (!fired.has(name)) { fired.add(name); events.push(name); }
  }
  function reset() {
    stage = 'approach'; elapsed = stageTime = 0; paused = complete = entered = canOpenControl = false;
    checkpoint = null; seen048 = near048 = seen047 = nearCCTV = nearControl = false; fired.clear();
  }
  function restore(value) {
    reset();
    checkpoint = CORRIDOR_CHECKPOINTS.includes(value) ? value : CORRIDOR_CHECKPOINTS[0];
    const index = CORRIDOR_CHECKPOINTS.indexOf(checkpoint);
    entered = true; fired.add('corridor-entered');
    transition('discovery');
    if (index >= 1) {
      seen048 = near048 = true;
      for (const name of ['door048-discovered', 'door048-knock', 'door048-help', 'door048-help-stop']) fired.add(name);
      transition('door048-silent');
    }
    if (index >= 2) {
      seen047 = nearCCTV = true;
      for (const name of ['door048-coo', 'door047-discovered', 'cctv-track', 'cctv-settled']) fired.add(name);
      transition('cctv-seen');
    }
    if (index >= 3) {
      nearControl = canOpenControl = true; fired.add('control-unlock'); transition('control-opening');
    }
    if (index >= 4) {
      complete = true; fired.add('control-entered'); fired.add('chapter02-complete'); transition('complete');
    }
    return checkpoint;
  }

  return {
    get stage() { return stage; },
    get elapsed() { return elapsed; },
    get stageTime() { return stageTime; },
    get checkpoint() { return checkpoint; },
    get canOpenControl() { return canOpenControl; },
    get complete() { return complete; },
    get paused() { return paused; },
    start: reset,
    restore,
    setPaused(value) { paused = Boolean(value); },
    update(dt, input = {}) {
      const events = [];
      if (paused || complete || !Number.isFinite(dt) || dt <= 0) return events;
      const p = input?.position;
      if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return events;
      const [x, , z] = p;
      // Ignore samples outside the authored corridor/control-room envelope.
      // They must not trigger story beats through a wall or from invalid poses.
      const inCorridor = Math.abs(x) <= 1.35 && z <= -.75 && z >= -15.7;
      const inControl = Math.abs(x) <= 2.25 && z < -15.65 && z >= -20.5;
      if (!inCorridor && !inControl) return events;

      dt = Math.min(dt, .1);
      elapsed += dt; stageTime += dt;
      const distance = anchor => Math.hypot(x - anchor[0], z - anchor[1]);
      seen048 ||= z <= -2.65 || (input.lookingAt048 === true && distance(ANCHORS.door048) < 5);
      near048 ||= distance(ANCHORS.door048) <= 1.35 || z <= -5.4;
      seen047 ||= z <= -6.65 || (input.lookingAt047 === true && distance(ANCHORS.door047) < 3.5);
      nearCCTV ||= z <= -8.1 || (input.lookingAtCctv === true && distance(ANCHORS.cctv) < 4);
      nearControl ||= z <= -12;

      // One narrative transition per tick keeps ordered sound cues distinct,
      // even when a fast player has already reached the far end of the corridor.
      switch (stage) {
        case 'approach':
          entered = true; checkpoint = 'corridor-enter'; transition('discovery');
          emit('corridor-entered', events);
          break;
        case 'discovery':
          if (entered && seen048 && reachedTime(stageTime, CORRIDOR_TIMINGS.discovery)) {
            transition('door048-knocking'); emit('door048-discovered', events); emit('door048-knock', events);
          }
          break;
        case 'door048-knocking':
          if (reachedTime(stageTime, CORRIDOR_TIMINGS.knockBeforeHelp)) {
            transition('door048-help'); emit('door048-help', events);
          }
          break;
        case 'door048-help':
          if (near048 && reachedTime(stageTime, CORRIDOR_TIMINGS.minimumHelp)) {
            checkpoint = 'door048-silent'; transition('door048-silent'); emit('door048-help-stop', events);
          }
          break;
        case 'door048-silent':
          if (reachedTime(stageTime, CORRIDOR_TIMINGS.silenceBeforeCoo)) {
            transition('after048'); emit('door048-coo', events);
          }
          break;
        case 'after048':
          if (seen047) emit('door047-discovered', events);
          if (seen047 && nearCCTV && reachedTime(stageTime, CORRIDOR_TIMINGS.cooBeforeCCTV)) {
            transition('cctv-tracking'); emit('cctv-track', events);
          }
          break;
        case 'cctv-tracking':
          if (reachedTime(stageTime, CORRIDOR_TIMINGS.cameraTurn)) {
            checkpoint = 'cctv-seen'; transition('cctv-seen'); emit('cctv-settled', events);
          }
          break;
        case 'cctv-seen':
          if (nearControl && reachedTime(stageTime, CORRIDOR_TIMINGS.cameraHold)) {
            canOpenControl = true; checkpoint = 'control-open'; transition('control-opening'); emit('control-unlock', events);
          }
          break;
        case 'control-opening':
          if (input.controlDoorOpen === true && inControl) {
            transition('control-room'); emit('control-entered', events);
          }
          break;
        case 'control-room':
          if (reachedTime(stageTime, CORRIDOR_TIMINGS.controlRoom)) {
            complete = true; checkpoint = 'chapter02-complete'; transition('complete'); emit('chapter02-complete', events);
          }
          break;
      }
      return events;
    },
  };
}
