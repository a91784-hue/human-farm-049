import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';

register('../tools/node-import-map.mjs', import.meta.url);
const THREE = await import('room-module-2');
const {buildArchitecture} = await import('../chapter02/architecture.js');
const {createChapter02} = await import('../chapter02/scene.js');
const manifest = JSON.parse(readFileSync(new URL('../chapter01/models.json', import.meta.url), 'utf8'));
const gameSource = readFileSync(new URL('../chapter01/game.js', import.meta.url), 'utf8');

// Exercise the game's real collision predicate against its actual architectural
// and imported-furniture bounds, instead of a second copy of the predicate.
const predicateStart = gameSource.indexOf('function canStand(x,z)');
const predicateEnd = gameSource.indexOf('function checkpoint(', predicateStart);
assert.ok(predicateStart >= 0 && predicateEnd > predicateStart, 'Runtime collision predicate found');
const bindPredicate = new Function('world', 'colliders', gameSource.slice(predicateStart, predicateEnd) + ';return canStand;');

function fixture() {
  const scene = new THREE.Scene();
  const world = buildArchitecture(scene);
  const corridor = createChapter02(scene);
  world.floorZones.push(...corridor.floorZones);
  const colliders = [...world.colliders, ...corridor.colliders, ...manifest.flatMap(item => (item.colliders || [item.collider]).filter(Boolean))];
  return {scene, world, corridor, colliders, canStand: bindPredicate(world, colliders)};
}

// A 40 mm orthogonal flood fill matches the largest displacement substep of the
// controller. Every returned cell is valid for the real 220 mm player radius.
function route(canStand, start, goal, tolerance = 0.07) {
  const spacing = 0.04, queue = [[0, 0]], seen = new Set(['0,0']);
  let cursor = 0;
  assert.ok(canStand(...start), `Start is walkable: ${start}`);
  while (cursor < queue.length) {
    const [ix, iz] = queue[cursor++];
    const x = start[0] + ix * spacing, z = start[1] + iz * spacing;
    if (Math.hypot(x - goal[0], z - goal[1]) < tolerance) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx, nz = iz + dz, key = nx + ',' + nz;
      if (seen.has(key)) continue;
      seen.add(key);
      if (canStand(start[0] + nx * spacing, start[1] + nz * spacing)) queue.push([nx, nz]);
    }
  }
  return false;
}

test('Wake position reaches the phone interaction area and observation window', () => {
  const {canStand} = fixture();
  const wake = [-0.02, 3.7], phoneApproach = [-0.12, 3.75], windowApproach = [0, 5.12];
  assert.ok(route(canStand, wake, phoneApproach), 'Furniture leaves a route to the phone');
  const eye = new THREE.Vector3(phoneApproach[0], 1.6, phoneApproach[1]);
  const phone = new THREE.Vector3(-1.04, 0.818, 4.13);
  assert.ok(eye.distanceTo(phone) < 1.65, 'Phone is within actual interaction reach');
  assert.ok(route(canStand, phoneApproach, windowApproach), 'Player fits between chair and bed');
  assert.ok(canStand(...windowApproach));
  assert.ok(new THREE.Vector3(0, 1.6, 5.12).distanceTo(new THREE.Vector3(0, 1.4, 5.6)) < 1.6);
});

test('Closed entrance blocks corridor without blocking the approach from the window', () => {
  const {world, canStand} = fixture();
  assert.ok(route(canStand, [0, 5.12], [0.12, 0.6]));
  assert.equal(world.door.blocker.disabled, false);
  assert.equal(canStand(0.12, -0.12), false);
  assert.equal(route(canStand, [-0.02, 3.7], [0, -2]), false, 'No wall or bathroom bypass to corridor');
});

test('Opening the mirrored entrance creates a contiguous playable route to the corridor', () => {
  const {world, canStand} = fixture();
  world.door.setOpen(true);
  for (let i = 0; i < 90; i++) world.door.update(1 / 60);
  assert.ok(world.door.amount > 0.85);
  assert.equal(world.door.blocker.disabled, true);
  assert.equal(world.door.leafBlocker.disabled, false);
  assert.ok(world.door.leafBlocker.minX > 0.5, 'Door hinge and outward leaf are on world-right after reflection');
  assert.ok(world.door.leafBlocker.minZ < -0.8, 'Leaf swings into the corridor');
  assert.ok(route(canStand, [0.12, 0.6], [0, -2]));
  for (let z = 0.6; z >= -2; z -= 0.02) {
    assert.ok(canStand(0.12, z), `No threshold collision or missing floor at z=${z.toFixed(2)}`);
    if (z < 1.2) assert.equal(world.floorHeightAt(0.12, z), -0.13);
  }
  assert.equal(canStand(0.62, -0.45), false, 'Open physical door remains solid');
});

test('Reset and early opening retain a closed doorway; outside walls remain impassable', () => {
  const {world, canStand} = fixture();
  world.door.setOpen(true);
  for (let i = 0; i < 30; i++) world.door.update(1 / 60);
  assert.ok(world.door.amount < 0.85);
  assert.equal(canStand(0.12, -0.12), false);
  for (let i = 0; i < 120; i++) world.door.update(1 / 60);
  world.door.reset();
  assert.equal(world.door.amount, 0);
  assert.equal(world.door.blocker.disabled, false);
  assert.equal(world.door.leafBlocker.disabled, true);
  assert.equal(canStand(0.12, -0.12), false);
  for (const point of [[-1.8, 3], [1.8, 3], [0, 5.8], [1.8, -4], [-1.8, -4], [0, -20.5]]) {
    assert.equal(canStand(...point), false, `Solid outer boundary ${point}`);
  }
  assert.equal(canStand(NaN, 2), false);
  assert.equal(canStand(0, Infinity), false);
});

test('Control room stays closed until its door opens and then has a continuous playable route', () => {
  const {corridor, world, canStand} = fixture();
  const entrance = [0, -2], controlRoom = [0, -17.5];
  assert.equal(corridor.controlDoor.blocker.disabled, false);
  assert.equal(canStand(0, -15.2), false);
  assert.equal(route(canStand, entrance, controlRoom), false, 'Control door and front wall prevent bypass');
  corridor.controlDoor.setOpen(true);
  for (let i = 0; i < 300; i++) corridor.controlDoor.update(1 / 60);
  assert.equal(corridor.controlDoor.blocker.disabled, true);
  assert.equal(corridor.controlDoor.leafBlocker.disabled, false);
  assert.ok(route(canStand, entrance, controlRoom), 'Real 220 mm player radius fits the open route');
  for (let z = -2; z >= -17.5; z -= 0.04) {
    assert.ok(canStand(0, z), `No missing floor or collision at z=${z.toFixed(2)}`);
    assert.equal(world.floorHeightAt(0, z), -0.13);
  }
  assert.equal(canStand(-0.65, -15.8), false, 'Open steel leaf remains collidable');
  for (const point of [[-2.3, -17.5], [2.3, -17.5], [0, -20.2]]) {
    assert.equal(canStand(...point), false, `Control room remains bounded at ${point}`);
  }
  corridor.controlDoor.reset();
  assert.equal(canStand(0, -15.2), false, 'Reset restores closed doorway collision');
});
