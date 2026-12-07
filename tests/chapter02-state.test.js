import test from 'node:test';
import assert from 'node:assert/strict';
import {createCorridorState, CORRIDOR_CHECKPOINTS, CORRIDOR_TIMINGS} from '../chapter02/state.js';

const at = (z, extra = {}, x = 0) => ({position: [x, 1.47, z], ...extra});
function advance(state, seconds, input) {
  const events = [];
  for (let i = 0; i < Math.ceil(seconds / .05); i++) events.push(...state.update(.05, input));
  return events;
}
const expected = ['corridor-entered','door048-discovered','door048-knock','door048-help','door048-help-stop','door048-coo','door047-discovered','cctv-track','cctv-settled','control-unlock','control-entered','chapter02-complete'];

test('Chapter 02 only begins after crossing the real corridor threshold', () => {
  const state = createCorridorState();
  assert.deepEqual(advance(state, 10, at(.2)), []);
  assert.equal(state.stage, 'approach'); assert.equal(state.elapsed, 0); assert.equal(state.checkpoint, null);
  assert.deepEqual(state.update(.05, at(-.76)), ['corridor-entered']);
  assert.equal(state.checkpoint, 'corridor-enter');
  assert.deepEqual(advance(state, 4, at(-1.1)), []);
  assert.equal(state.stage, 'discovery', 'No door cue until spatial approach or nearby look');
});

test('Exploration triggers ordered voice interruption, surveillance and control-room handoff', () => {
  const state = createCorridorState(), events = [];
  events.push(...advance(state, 3, at(-1.1)));
  events.push(...advance(state, 2, at(-2.8)));
  assert.equal(state.stage, 'door048-help');
  events.push(...advance(state, 5, at(-2.8)));
  assert.equal(state.stage, 'door048-help', 'Help stops on approach, not an arbitrary timer');
  events.push(...state.update(.05, at(-4.15)));
  assert.equal(state.checkpoint, 'door048-silent');
  events.push(...advance(state, 2, at(-4.15)));
  assert.equal(state.stage, 'after048');
  events.push(...advance(state, 1, at(-7.1)));
  assert.ok(events.includes('door047-discovered'));
  events.push(...advance(state, 6, at(-9.1)));
  assert.equal(state.checkpoint, 'cctv-seen'); assert.equal(state.canOpenControl, false);
  events.push(...advance(state, 1.2, at(-12.2)));
  assert.equal(state.canOpenControl, true); assert.equal(state.checkpoint, 'control-open');
  events.push(...advance(state, 3, at(-15.1, {controlDoorOpen: true})));
  assert.equal(state.stage, 'control-opening', 'Open door alone does not count as entry');
  events.push(...advance(state, 9, at(-17.5, {controlDoorOpen: true})));
  assert.deepEqual(events, expected); assert.equal(state.complete, true);
});

test('Fast arrivals queue all essential beats and cannot silently skip help or CCTV', () => {
  const state = createCorridorState(), timeline = [];
  for (let i = 0; i < 700; i++) {
    for (const event of state.update(.05, at(-17.5, {controlDoorOpen: true}))) timeline.push([event, state.elapsed]);
  }
  assert.deepEqual(timeline.map(([name]) => name), expected);
  const time = name => timeline.find(([event]) => event === name)[1];
  assert.ok(time('door048-help-stop') - time('door048-help') >= CORRIDOR_TIMINGS.minimumHelp - .001);
  assert.ok(time('door048-coo') - time('door048-help-stop') >= CORRIDOR_TIMINGS.silenceBeforeCoo - .001);
  assert.ok(time('control-unlock') > time('cctv-settled'));
  assert.ok(time('chapter02-complete') - time('control-entered') >= CORRIDOR_TIMINGS.controlRoom - .001);
});

test('A closed control door cannot complete the chapter even if a pose crosses its plane', () => {
  const state = createCorridorState(); state.restore('control-open');
  assert.deepEqual(advance(state, 20, at(-17.5, {controlDoorOpen: false})), []);
  assert.equal(state.stage, 'control-opening'); assert.equal(state.complete, false);
  assert.deepEqual(state.update(.05, at(-17.5, {controlDoorOpen: true})), ['control-entered']);
});

test('Pause freezes timers and spatial latches, including a player moving past a cue while paused', () => {
  const state = createCorridorState(); advance(state, 3, at(-1));
  const before = [state.stage, state.elapsed, state.stageTime, state.checkpoint];
  state.setPaused(true);
  assert.deepEqual(advance(state, 30, at(-17.5, {controlDoorOpen: true})), []);
  assert.deepEqual([state.stage, state.elapsed, state.stageTime, state.checkpoint], before);
  state.setPaused(false);
  assert.deepEqual(advance(state, 1, at(-1)), [], 'Paused poses never latch far-end triggers');
});

test('Approaching 048 during the first spoken moment still leaves the minimum audible fragment', () => {
  const state = createCorridorState();
  const initial = advance(state, 4.5, at(-4.15));
  assert.ok(initial.includes('door048-help')); assert.equal(initial.includes('door048-help-stop'), false);
  assert.deepEqual(advance(state, .8, at(-4.15)), []);
  assert.deepEqual(advance(state, .8, at(-4.15)), ['door048-help-stop']);
});

test('Optional look cues are distance-bounded and never required for a walk-through', () => {
  const state = createCorridorState(); advance(state, 3, at(-1));
  assert.deepEqual(state.update(.05, at(-1, {lookingAt048:true})), ['door048-discovered','door048-knock']);
  const second = createCorridorState(); second.restore('door048-silent');
  advance(second, 2.1, at(-1));
  assert.deepEqual(advance(second, 5, at(-1, {lookingAt047:true,lookingAtCctv:true})), []);
  assert.equal(second.stage, 'after048', 'Looking through far walls cannot trigger CCTV');
});

test('Checkpoint restore never replays completed speech and reconstructs door readiness', () => {
  const state = createCorridorState(); state.restore('door048-silent');
  const events = advance(state, 20, at(-12.5));
  for (const old of ['corridor-entered','door048-discovered','door048-knock','door048-help','door048-help-stop']) assert.equal(events.includes(old), false, old);
  assert.ok(events.includes('door048-coo')); assert.equal(state.checkpoint, 'control-open');
  state.restore('cctv-seen');
  assert.deepEqual(advance(state, 2, at(-12.5)), ['control-unlock']);
  state.restore('control-open');
  assert.equal(state.canOpenControl, true);
  assert.deepEqual(advance(state, 5, at(-12.5)), []);
});

test('Unknown restore values recover to the first safe corridor checkpoint', () => {
  const state = createCorridorState();
  for (const value of [null, undefined, {}, [], 3, 'complete', '__proto__']) {
    assert.equal(state.restore(value), 'corridor-enter');
    assert.equal(state.stage, 'discovery'); assert.equal(state.canOpenControl, false);
    assert.equal(state.complete, false); assert.equal(state.paused, false);
  }
  for (const cp of CORRIDOR_CHECKPOINTS) assert.equal(state.restore(cp), cp);
});

test('Invalid deltas and positions neither emit events nor contaminate story timing', () => {
  const state = createCorridorState();
  for (const dt of [0,-1,NaN,Infinity,'1',null]) assert.deepEqual(state.update(dt, at(-17.5)), []);
  for (const input of [{},null,{position:[0,1]},{position:[NaN,1,-4]},{position:[0,Infinity,-4]},at(-4,{},4),at(-40)]) assert.deepEqual(state.update(.05,input), []);
  assert.equal(state.elapsed, 0); assert.equal(state.stage, 'approach');
  assert.deepEqual(state.update(10000, at(-1)), ['corridor-entered']);
  assert.equal(state.elapsed, .1, 'Long stalled frame is clamped');
});

test('Completion is terminal and new game clears all pause, cue and checkpoint memory', () => {
  const state = createCorridorState(); state.restore('chapter02-complete');
  assert.deepEqual(advance(state, 20, at(-17.5,{controlDoorOpen:true})), []);
  assert.equal(state.complete,true); assert.equal(state.checkpoint,'chapter02-complete');
  state.setPaused(true); state.start();
  assert.equal(state.complete,false); assert.equal(state.paused,false); assert.equal(state.checkpoint,null);
  assert.deepEqual(state.update(.05,at(-1)),['corridor-entered']);
});
