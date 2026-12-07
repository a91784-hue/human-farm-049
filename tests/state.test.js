import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKPOINTS,
  DEFAULT_SETTINGS,
  SAVE_KEY,
  SETTINGS_KEY,
  createChapterState,
  readSave,
  readSettings,
  writeSave,
} from '../chapter01/state.js';

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)};
}

// Small ticks reflect the runtime frame step and avoid depending on exact
// floating-point threshold boundaries.
function advanceFor(state, seconds) {
  const events = [];
  for (let i = 0; i < Math.ceil(seconds / .05); i++) events.push(...state.advance(.05));
  return events;
}

function counts(events) {
  return Object.fromEntries([...new Set(events)].map(event => [event, events.filter(value => value === event).length]));
}

test('missing, malformed and incompatible saves never enable Continue', () => {
  const values = [
    undefined, '', '{invalid', 'null', '0', '[]', '"awake"',
    JSON.stringify({version: 2, chapter: 1, checkpoint: 'awake'}),
    JSON.stringify({version: 1, chapter: 2, checkpoint: 'awake'}),
    JSON.stringify({version: 1, chapter: 1, checkpoint: 'unknown'}),
    JSON.stringify({version: 1, chapter: 1, checkpoint: {phase: 'awake'}}),
  ];
  for (const raw of values) assert.equal(readSave(memoryStorage({[SAVE_KEY]: raw})), null, String(raw));
  assert.equal(readSave({getItem() {throw Error('Blocked storage');}}), null);
});

test('every valid checkpoint round-trips without carrying arbitrary state fields', () => {
  const storage = memoryStorage();
  for (const checkpoint of CHECKPOINTS) {
    assert.equal(writeSave(storage, checkpoint), true);
    const result = readSave(storage);
    assert.equal(result.checkpoint, checkpoint);
    assert.equal(result.version, 1);
    assert.equal(result.chapter, 1);
    assert.ok(Number.isFinite(Date.parse(result.savedAt)));
    assert.deepEqual(Object.keys(result).sort(), ['chapter', 'checkpoint', 'savedAt', 'version']);
  }
});

test('invalid writes and unavailable storage do not silently claim success', () => {
  assert.throws(() => writeSave(memoryStorage(), 'bogus'), /Unknown checkpoint/);
  assert.equal(writeSave({setItem() {throw Error('Quota exceeded');}}, 'phone'), false);
});

test('settings recover from corruption and clamp unsafe numbers', () => {
  assert.deepEqual(readSettings(memoryStorage()), DEFAULT_SETTINGS);
  assert.deepEqual(readSettings(memoryStorage({[SETTINGS_KEY]: '{broken'})), DEFAULT_SETTINGS);
  assert.deepEqual(readSettings({getItem() {throw Error('Blocked');}}), DEFAULT_SETTINGS);
  const storage = memoryStorage({[SETTINGS_KEY]: JSON.stringify({volume: -3, sensitivity: 100, brightness: 0, quality: 'ultra', subtitles: false})});
  assert.deepEqual(readSettings(storage), {volume: 0, sensitivity: 2, brightness: .65, quality: 'high', subtitles: false});
  const wrongTypes = memoryStorage({[SETTINGS_KEY]: JSON.stringify({volume: '1', sensitivity: null, brightness: [], quality: 'medium'})});
  assert.deepEqual(readSettings(wrongTypes), {...DEFAULT_SETTINGS, quality: 'medium'});
});

test('waking cannot be bypassed by phone, curtain or corridor actions', () => {
  const state = createChapterState();
  state.start();
  assert.equal(state.phase, 'waking');
  assert.equal(state.inspectPhone(), false);
  assert.equal(state.openCurtain(), false);
  assert.equal(state.enterCorridor(), false);
  assert.deepEqual(advanceFor(state, 11), []);
  const events = advanceFor(state, 1.2);
  assert.deepEqual(events, ['awake']);
  assert.equal(state.phase, 'explore');
});

test('phone inspection unlocks the timed window sequence only once', () => {
  const state = createChapterState();
  state.restore('awake');
  const before = advanceFor(state, 60);
  assert.deepEqual(before, ['phone-vibrate']);
  assert.equal(state.windowReady, false);
  assert.equal(state.openCurtain(), false);
  assert.equal(state.inspectPhone(), true);
  assert.equal(state.inspectPhone(), false);
  const first = advanceFor(state, 18.5);
  assert.deepEqual(first, ['repeat-one', 'repeat-two']);
  assert.equal(state.windowReady, false);
  const rest = advanceFor(state, 4);
  assert.deepEqual(rest, ['glass', 'window-ready']);
  assert.equal(state.windowReady, true);
  assert.deepEqual(advanceFor(state, 60), []);
});

test('curtain reveal gates the door until the observer sequence finishes', () => {
  const state = createChapterState();
  state.restore('window');
  assert.equal(state.enterCorridor(), false);
  assert.equal(state.openCurtain(), true);
  assert.equal(state.openCurtain(), false);
  assert.equal(state.inspectPhone(), false);
  assert.equal(state.enterCorridor(), false);
  assert.deepEqual(advanceFor(state, 7.5), []);
  assert.deepEqual(advanceFor(state, 1), ['silence']);
  assert.deepEqual(advanceFor(state, 2), ['observer']);
  assert.equal(state.enterCorridor(), false);
  assert.deepEqual(advanceFor(state, 10), ['observed']);
  assert.equal(state.phase, 'revealed');
  assert.equal(state.enterCorridor(), true);
  assert.equal(state.enterCorridor(), false);
});

test('pause freezes both chapter time and reveal events', () => {
  const state = createChapterState();
  state.restore('window');
  state.openCurtain();
  advanceFor(state, 7.5);
  const before = {elapsed: state.elapsed, stage: state.stageTime, phase: state.phase};
  state.setPaused(true);
  assert.deepEqual(advanceFor(state, 60), []);
  assert.deepEqual({elapsed: state.elapsed, stage: state.stageTime, phase: state.phase}, before);
  state.setPaused(false);
  assert.deepEqual(advanceFor(state, 1), ['silence']);
  assert.deepEqual(advanceFor(state, 2), ['observer']);
});

test('invalid frame deltas cannot corrupt or fast-forward chapter time', () => {
  const state = createChapterState();
  state.start();
  for (const delta of [NaN, Infinity, -Infinity, -1, 0, undefined, '1']) assert.deepEqual(state.advance(delta), []);
  assert.equal(state.elapsed, 0);
  state.advance(1000);
  assert.equal(state.elapsed, .1);
  assert.equal(state.phase, 'waking');
});

test('whole sequence emits each event once and completion is terminal', () => {
  const state = createChapterState(), events = [];
  state.start();
  events.push(...advanceFor(state, 15.5));
  state.inspectPhone();
  events.push(...advanceFor(state, 21.5));
  assert.equal(state.openCurtain(), true);
  events.push(...advanceFor(state, 20.5));
  assert.equal(state.enterCorridor(), true);
  events.push(...advanceFor(state, 7.5));
  assert.equal(state.complete, true);
  assert.equal(state.phase, 'complete');
  const expected = ['awake','phone-vibrate','repeat-one','repeat-two','glass','window-ready','silence','observer','observed','complete'];
  assert.deepEqual(events, expected);
  assert.ok(Object.values(counts(events)).every(count => count === 1));
  const stoppedAt = state.elapsed;
  assert.deepEqual(advanceFor(state, 30), []);
  assert.equal(state.elapsed, stoppedAt);
  assert.equal(state.inspectPhone(), false);
  assert.equal(state.openCurtain(), false);
  assert.equal(state.enterCorridor(), false);
});

test('restoring a window checkpoint does not replay completed street cues', () => {
  const state = createChapterState();
  state.restore('window');
  assert.equal(state.phase, 'explore');
  assert.equal(state.phoneSeen, true);
  assert.equal(state.windowReady, true);
  assert.deepEqual(advanceFor(state, 30), []);
  assert.equal(state.openCurtain(), true);
});

test('phone checkpoint restores interaction progress and resumes remaining cues', () => {
  const state = createChapterState();
  state.restore('phone');
  assert.equal(state.phase, 'explore');
  assert.equal(state.phoneSeen, true);
  assert.equal(state.windowReady, false);
  assert.equal(state.inspectPhone(), false);
  assert.equal(state.openCurtain(), false);
  assert.deepEqual(advanceFor(state, 22), ['repeat-one','repeat-two','glass','window-ready']);
});

test('late checkpoints restore reachable phases without replaying observation', () => {
  for (const checkpoint of ['revealed','door']) {
    const state = createChapterState();
    state.restore(checkpoint);
    assert.equal(state.phase, 'revealed');
    assert.equal(state.windowReady, true);
    assert.deepEqual(advanceFor(state, 40), []);
    assert.equal(state.openCurtain(), false);
    assert.equal(state.enterCorridor(), true);
  }
  const complete = createChapterState();
  complete.restore('complete');
  assert.equal(complete.complete, true);
  assert.equal(complete.phase, 'complete');
  assert.deepEqual(advanceFor(complete, 60), []);
});

test('new game resets completion, pause and fired-event memory', () => {
  const state = createChapterState();
  state.restore('complete');
  state.setPaused(true);
  state.start();
  assert.equal(state.paused, false);
  assert.equal(state.complete, false);
  assert.equal(state.phoneSeen, false);
  assert.equal(state.windowReady, false);
  assert.equal(state.elapsed, 0);
  assert.equal(state.stageTime, 0);
  assert.deepEqual(advanceFor(state, 15.5), ['awake','phone-vibrate']);
});

test('unknown restore checkpoint safely resumes from awake state', () => {
  const state = createChapterState();
  state.restore('unexpected');
  assert.equal(state.phase, 'explore');
  assert.equal(state.phoneSeen, false);
  assert.equal(state.windowReady, false);
  assert.equal(state.complete, false);
  assert.deepEqual(advanceFor(state, 3.5), ['phone-vibrate']);
});
