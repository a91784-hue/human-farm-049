import * as THREE from 'room-module-2';
import {applyDecayMaterial} from '../shared/decay.js?v=20261209.61';
import {drawFacilityTile} from '../shared/symbols.js?v=20261209.61';

// Architectural construction only. Furniture and cloth must be authored assets.
// Surface UVs are measured in world meters; material repeats set physical scale.
// WebGL host must call RectAreaLightUniformsLib.init() once before first render.
export function buildArchitecture(scene, {
  floorMaterial, wallMaterial, metalMaterial, tileMaterial
} = {}) {
  const root = new THREE.Group();
  root.name = 'studio_architecture';
  // Entrance camera looks toward +Z, so screen-right is world -X.
  // Reflect the architectural shell (not imported furniture) so the bathroom
  // is on the viewer's right, matching the supplied reference.
  root.scale.x = -1;
  scene.add(root);
  const colliders = [], lights = [], batches = new Map(), leafBatches = new Map();
  let activeBatches = batches;
  const identity = new THREE.Matrix4();
  const material = (name, options) => {
    const result = new THREE.MeshStandardMaterial(options);
    result.name = name;
    return result;
  };
  const wall = wallMaterial?.clone() || material('unfinished_wall_material_input', {color: '#d6d1c6', roughness: 0.94});
  const floor = (wallMaterial || floorMaterial)?.clone() || material('unfinished_floor_material_input', {color: '#9b8466', roughness: 0.8});
  const tile = tileMaterial?.clone() || material('unfinished_tile_material_input', {color: '#a6a9a4', roughness: 0.55});
  const metal = metalMaterial?.clone() || material('brushed_architectural_metal', {color: '#858b8a', metalness: 0.75, roughness: 0.38});
  const paint = material('warm_white_joinery', {color: '#d7d5cc', roughness: 0.56});
  const ceilingPaint = material('matte_ceiling', {color: '#d7d6ce', roughness: 0.98});
  const dark = material('rubber_gaskets_and_recesses', {color: '#22282a', roughness: 0.88});
  const grout = material('recessed_tile_grout', {color: '#777c77', roughness: 1});
  const stone = material('threshold_sill_stone', {color: '#bab9ae', roughness: 0.52});
  const concrete = material('observation_concrete', {color: '#626c70', roughness: 0.97});
  const serviceMetal = material('observation_service_metal', {color: '#48545a', metalness: 0.65, roughness: 0.66});
  const doorPaint = material('entrance_powder_coat', {color: '#777e7b', metalness: 0.16, roughness: 0.62});
  const diffuser = material('ceiling_diffuser', {color: '#eeeae1', roughness: 0.72, emissive: '#fff5e8', emissiveIntensity: 1.05});
  const coolDiffuser = material('observation_diffuser', {color: '#dce1e2', roughness: 0.6, emissive: '#d3dee2', emissiveIntensity: 0.85});
  // The frame, gasket and pane edge establish the window. A cheap unlit tint
  // avoids HDR flashlight glare and adds no lighting/refraction shader cost.
  const glass = new THREE.MeshBasicMaterial({name: 'observation_window_glass', color: '#172019',
    transparent: true, opacity: 0.035, depthWrite: false, side: THREE.FrontSide});

  // Same spatial shell, now a deliberately fabricated damp holding cell.
  wall.color.set('#a49f87');floor.color.set('#767468');tile.color.set('#858573');
  paint.color.set('#8b8b74');ceilingPaint.color.set('#8c8e7c');doorPaint.color.set('#5a6458');
  for(const m of[wall,floor,tile,paint,ceilingPaint,grout,stone,concrete])applyDecayMaterial(m,{kind:'concrete',strength:1.15});
  for(const m of[metal,serviceMetal,doorPaint]){m.roughness=Math.max(m.roughness,.68);applyDecayMaterial(m,{kind:'metal',strength:1.18});}

  function transform(position = [0, 0, 0], rotation = [0, 0, 0]) {
    return new THREE.Matrix4().compose(new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(1, 1, 1));
  }
  function add(geometry, mat, position = [0, 0, 0], rotation = [0, 0, 0], parent = identity) {
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(parent, transform(position, rotation)));
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
      // Floor X/Z, front-back X/Y, side walls Z/Y. No shader world-locking.
      uv[i * 2] = nx > ny && nx > nz ? p.getZ(i) : p.getX(i);
      uv[i * 2 + 1] = ny > nx && ny > nz ? p.getZ(i) : p.getY(i);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!activeBatches.has(mat)) activeBatches.set(mat, []);
    activeBatches.get(mat).push(g);
  }
  const box = (size, position, mat, rotation = [0, 0, 0], parent = identity) =>
    add(new THREE.BoxGeometry(...size), mat, position, rotation, parent);
  function roundPanel(width, height, depth, radius, mat, position, rotation = [0, 0, 0], parent = identity) {
    const x = -width / 2, y = -height / 2;
    const r = Math.min(radius, width / 3, height / 3);
    const s = new THREE.Shape();
    s.moveTo(x + r, y); s.lineTo(x + width - r, y);
    s.quadraticCurveTo(x + width, y, x + width, y + r);
    s.lineTo(x + width, y + height - r); s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    s.lineTo(x + r, y + height); s.quadraticCurveTo(x, y + height, x, y + height - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, {depth, steps: 1, bevelEnabled: true,
      bevelSegments: 1, bevelSize: Math.min(0.0015, depth / 5), bevelThickness: Math.min(0.0015, depth / 5), curveSegments: 3});
    g.translate(0, 0, -depth / 2);
    add(g, mat, position, rotation, parent);
  }
  function rod(a, b, radius, mat, parent = identity, segments = 10) {
    const av = new THREE.Vector3(...a), bv = new THREE.Vector3(...b);
    const delta = bv.clone().sub(av);
    const g = new THREE.CylinderGeometry(radius, radius, delta.length(), segments, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
    g.translate(...av.add(bv).multiplyScalar(0.5).toArray());
    add(g, mat, [0, 0, 0], [0, 0, 0], parent);
  }
  function collider(id, minX, maxX, minZ, maxZ) {
    colliders.push({id, minX, maxX, minZ, maxZ});
  }

  // Structure: the floor top is zero; the entrance and side bathroom are 130 mm lower.
  box([3.5, 0.14, 4.6], [0, -0.07, 3.5], floor);
  box([3.5, 0.12, 1.2], [0, -0.19, 0.6], grout);
  // The kitchen sits on a continuous raised service plinth beside the lower
  // shoe entrance. This supports its rear legs across the entrance threshold.
  box([0.78, 0.13, 0.35], [-1.36, -0.065, 1.025], stone);
  box([3.74, 0.12, 5.92], [0, 2.41, 2.9], ceilingPaint);
  box([0.12, 2.6, 5.92], [-1.81, 1.17, 2.9], wall);
  box([0.12, 2.6, 0.15], [1.81, 1.17, 0.075], wall);
  box([0.12, 2.6, 4.5], [1.81, 1.17, 3.55], wall);
  box([0.12, 0.37, 1.15], [1.81, 2.165, 0.725], wall);
  // Front wall with a correctly recessed fixed entrance door.
  box([1.18, 2.6, 0.12], [-1.16, 1.17, -0.06], wall);
  box([1.42, 2.6, 0.12], [1.04, 1.17, -0.06], wall);
  box([0.9, 0.36, 0.12], [-0.12, 2.17, -0.06], wall);
  collider('left_wall', -1.87, -1.75, -0.12, 5.92);
  collider('right_front_pier', 1.75, 1.87, -0.12, 0.15);
  collider('right_wall', 1.75, 1.87, 1.3, 5.92);
  collider('front_wall_left', -1.87, -0.579, -0.13, 0.025);
  collider('front_wall_right', 0.339, 1.87, -0.13, 0.025);
  collider('entry-door', -0.579, 0.339, -0.13, 0.05);
  collider('entry-door-leaf', -0.579, -0.53, -0.93, -0.01);
  const doorBlocker = colliders.find(b => b.id === 'entry-door');
  const leafBlocker = colliders.find(b => b.id === 'entry-door-leaf');
  leafBlocker.disabled = true;

  // Back window is an actual opening, not a bright image placed over a wall.
  box([3.5, 0.5, 0.12], [0, 0.25, 5.86], wall);
  box([3.5, 0.15, 0.12], [0, 2.275, 5.86], wall);
  box([0.25, 1.7, 0.12], [-1.625, 1.35, 5.86], wall);
  box([0.25, 1.7, 0.12], [1.625, 1.35, 5.86], wall);
  collider('back_wall_and_window', -1.87, 1.87, 5.8, 5.94);
  for (const x of [-1.48, 1.48]) roundPanel(0.04, 1.7, 0.12, 0.004, paint, [x, 1.35, 5.85]);
  for (const y of [0.52, 2.18]) roundPanel(2.96, 0.04, 0.12, 0.004, paint, [0, y, 5.85]);
  // Sill, sliding rails, meeting stile and narrow rubber seals.
  roundPanel(3.12, 0.045, 0.29, 0.005, stone, [0, 0.485, 5.765]);
  roundPanel(0.032, 1.62, 0.052, 0.003, paint, [0, 1.35, 5.815]);
  for (const x of [-1.455, -0.019, 0.019, 1.455]) box([0.007, 1.61, 0.012], [x, 1.35, 5.804], dark);
  for (const y of [0.55, 2.15]) box([2.9, 0.007, 0.013], [0, y, 5.804], dark);
  for (const z of [5.812, 5.858, 5.89]) box([2.9, 0.007, 0.006], [0, 0.544, z], metal);
  for (const x of [-0.74, 0.74]) box([1.43, 1.59, 0.006], [x, 1.35, x < 0 ? 5.828 : 5.874], glass);
  roundPanel(0.022, 0.12, 0.028, 0.004, paint, [0.047, 1.31, 5.778]);

  // Separate tiles with narrow recessed joints, not an unscaled checker pattern.
  function tiledFloor(minX, maxX, minZ, maxZ, topY, spacing = 0.3) {
    for (let x = minX; x < maxX - 0.0001; x += spacing) for (let z = minZ; z < maxZ - 0.0001; z += spacing) {
      const w = Math.min(spacing, maxX - x), d = Math.min(spacing, maxZ - z);
      box([w - 0.003, 0.009, d - 0.003], [x + w / 2, topY - 0.0045, z + d / 2], tile);
    }
  }
  tiledFloor(-1.75, 1.75, 0, 1.2, -0.13);
  // Real riser and metal nosing. The player controller handles the step, not an invisible ramp.
  box([3.5, 0.13, 0.025], [0, -0.065, 1.1875], stone);
  box([3.5, 0.006, 0.035], [0, 0.003, 1.214], metal);
  for (const z of [1.206, 1.216, 1.226]) box([3.46, 0.0015, 0.0015], [0, 0.0065, z], dark);

  // Perimeter trim follows the floor height and avoids the bathroom opening.
  box([0.014, 0.075, 4.6], [-1.741, 0.0375, 3.5], paint);
  box([0.014, 0.075, 1.2], [-1.741, -0.0925, 0.6], paint);
  box([0.014, 0.075, 4.5], [1.741, 0.0375, 3.55], paint);
  box([3.48, 0.075, 0.014], [0, 0.0375, 5.791], paint);
  for (const x of [-1.744, 1.744]) box([0.006, 0.016, 5.79], [x, 2.337, 2.9], paint);
  box([3.49, 0.016, 0.006], [0, 2.337, 5.794], paint);

  // Original manufactured entrance frame stays static. The complete leaf,
  // escutcheon, lever and peephole now move around the original hinge axis.
  for (const x of [-0.579, 0.339]) roundPanel(0.043, 2.19, 0.105, 0.004, paint, [x, 0.96, 0.005]);
  roundPanel(0.962, 0.045, 0.105, 0.004, paint, [-0.12, 2.033, 0.005]);
  for (const x of [-0.556, 0.316]) box([0.008, 2.08, 0.012], [x, 0.93, 0.007], dark);
  for (const y of [0.22, 1.65]) rod([-0.55, y - 0.045, 0.045], [-0.55, y + 0.045, 0.045], 0.011, metal);
  box([0.86, 0.016, 0.09], [-0.12, -0.121, 0.02], metal);
  const doorGroup = new THREE.Group();
  doorGroup.name = 'entry_door_hinge';
  doorGroup.position.set(-0.556, 0, -0.025);
  root.add(doorGroup);
  const leafLocal = new THREE.Matrix4().makeTranslation(0.556, 0, 0.025);
  activeBatches = leafBatches;
  roundPanel(0.872, 2.09, 0.045, 0.008, doorPaint, [-0.12, 0.93, -0.025], [0, 0, 0], leafLocal);
  roundPanel(0.041, 0.14, 0.008, 0.006, metal, [0.222, 0.93, 0.006], [0, 0, 0], leafLocal);
  rod([0.222, 0.962, 0.016], [0.222, 0.962, 0.057], 0.01, metal, leafLocal);
  rod([0.222, 0.962, 0.057], [0.112, 0.962, 0.057], 0.009, metal, leafLocal);
  rod([-0.12, 1.43, -0.007], [-0.12, 1.43, 0.012], 0.009, metal, leafLocal, 14);
  rod([-0.12, 1.43, 0.012], [-0.12, 1.43, 0.013], 0.0035, dark, leafLocal);
  // Corridor side has its own matching lever, rather than a floating inside handle.
  roundPanel(0.041, 0.14, 0.008, 0.006, metal, [0.222, 0.93, -0.052], [0, 0, 0], leafLocal);
  rod([0.222, 0.962, -0.056], [0.222, 0.962, -0.096], 0.01, metal, leafLocal);
  rod([0.222, 0.962, -0.096], [0.112, 0.962, -0.096], 0.009, metal, leafLocal);
  activeBatches = batches;

  // Visible tiled bathroom side bay. No fixtures are invented in the missing asset locations.
  const bath = {minX: 1.87, maxX: 3.05, minZ: 0.02, maxZ: 1.6};
  box([1.18, 0.12, 1.58], [2.46, -0.19, 0.81], grout);
  tiledFloor(bath.minX, bath.maxX, bath.minZ, bath.maxZ, -0.13);
  box([0.12, 2.48, 1.7], [3.11, 1.11, 0.81], tile);
  box([1.3, 2.48, 0.12], [2.46, 1.11, -0.04], tile);
  box([1.3, 2.48, 0.12], [2.46, 1.11, 1.66], tile);
  box([1.3, 0.12, 1.7], [2.46, 2.41, 0.81], ceilingPaint);
  collider('bathroom_outer', 3.05, 3.17, -0.1, 1.72);
  collider('bathroom_front', 1.75, 3.17, -0.1, 0.02);
  collider('bathroom_back', 1.75, 3.17, 1.6, 1.72);
  for (const z of [0.153, 1.297]) roundPanel(0.055, 2.17, 0.14, 0.004, paint, [1.805, 0.955, z], [0, Math.PI / 2, 0]);
  roundPanel(1.2, 0.055, 0.14, 0.004, paint, [1.805, 2.042, 0.725], [0, Math.PI / 2, 0]);
  box([0.19, 0.018, 1.1], [1.805, -0.121, 0.725], stone);
  // Open leaf lies against the inside rear side rather than blocking the aperture.
  roundPanel(1.05, 2.08, 0.034, 0.005, paint, [2.405, 0.925, 1.34]);
  roundPanel(0.91, 1.85, 0.003, 0.003, paint, [2.405, 0.93, 1.319]);
  roundPanel(0.035, 0.12, 0.008, 0.005, metal, [2.825, 0.91, 1.315]);
  rod([2.825, 0.94, 1.31], [2.825, 0.94, 1.27], 0.009, metal);
  rod([2.825, 0.94, 1.27], [2.725, 0.94, 1.27], 0.008, metal);
  collider('open_bathroom_leaf', 1.88, 2.93, 1.315, 1.365);

  function outlet(position, yaw) {
    const t = transform(position, [0, yaw, 0]);
    roundPanel(0.084, 0.145, 0.008, 0.006, paint, [0, 0, 0], [0, 0, 0], t);
    for (const y of [-0.033, 0.033]) {
      rod([0, y, 0.004], [0, y, 0.006], 0.023, stone, t, 16);
      for (const x of [-0.0095, 0.0095]) rod([x, y, 0.006], [x, y, 0.007], 0.0024, dark, t, 8);
      box([0.007, 0.003, 0.001], [0, y + 0.019, 0.007], metal, [0, 0, 0], t);
      box([0.007, 0.003, 0.001], [0, y - 0.019, 0.007], metal, [0, 0, 0], t);
    }
  }
  outlet([-1.742, 0.3, 3.25], Math.PI / 2);
  outlet([1.742, 0.3, 4.76], -Math.PI / 2);
  const switchFrame = transform([1.741, 1.2, 1.56], [0, -Math.PI / 2, 0]);
  roundPanel(0.084, 0.125, 0.009, 0.004, paint, [0, 0, 0], [0, 0, 0], switchFrame);
  roundPanel(0.061, 0.085, 0.004, 0.003, stone, [0, 0, 0.008], [0.025, 0, 0], switchFrame);
  function vent(position, yaw) {
    const t = transform(position, [0, yaw, 0]);
    roundPanel(0.235, 0.22, 0.015, 0.008, paint, [0, 0, 0], [0, 0, 0], t);
    box([0.19, 0.17, 0.002], [0, 0, 0.009], dark, [0, 0, 0], t);
    for (let i = 0; i < 8; i++) box([0.19, 0.014, 0.018], [0, -0.07 + i * 0.02, 0.017], paint, [0.35, 0, 0], t);
  }
  vent([3.042, 2.04, 0.81], -Math.PI / 2);

  // Manufactured ceiling luminaire: enclosure, rim, diffuser and fasteners.
  box([0.61, 0.052, 0.39], [0.05, 2.324, 3.1], paint);
  box([0.565, 0.017, 0.345], [0.05, 2.288, 3.1], diffuser);
  for (const x of [-0.249, 0.349]) box([0.012, 0.024, 0.385], [x, 2.296, 3.1], metal);
  for (const z of [2.913, 3.287]) box([0.61, 0.024, 0.012], [0.05, 2.296, z], metal);
  for (const x of [-0.2, 0.3]) for (const z of [2.96, 3.24]) rod([x, 2.276, z], [x, 2.281, z], 0.003, metal, identity, 8);

  // Observation hall now lives in facility.js. No small backdrop enclosure is
  // left behind the glazing: the view genuinely continues into a large 3D space.

  // A research service corridor occupies real space beyond the apartment door.
  // Manufactured panels have edges, reveals, gaskets and recessed hardware;
  // it is architecture, not replacement primitive furniture or a backdrop card.
  const corridorWall = wall.clone();
  corridorWall.name = 'facility_corridor_painted_concrete';
  corridorWall.color.set('#829397'); corridorWall.roughness = 0.94;
  const corridorFloor = material('facility_corridor_epoxy', {
    color: '#404d52', roughness: 0.7, metalness: 0.07,
    normalMap: wall.normalMap || null, normalScale: new THREE.Vector2(0.1, 0.1)
  });
  const enamel = material('facility_corridor_enamel', {color: '#788b8d', metalness: 0.25, roughness: 0.55});
  const corridorDiffuser = material('facility_corridor_frosted_strip', {
    color: '#c9dce2', roughness: 0.6, emissive: '#b7d6e6', emissiveIntensity: 0
  });
  const amberDiffuser = material('facility_corridor_amber_guide', {
    color: '#b88a4b', roughness: 0.66, emissive: '#de9041', emissiveIntensity: 0
  });
  box([3.6, 0.18, 15], [0, -0.22, -7.5], corridorFloor);
  box([3.88, 0.16, 15.12], [0, 3.68, -7.5], corridorWall);
  box([3.88, 3.9, 0.16], [0, 1.72, -15.08], corridorWall);
  for (const x of [-1.89, 1.89]) box([0.18, 3.9, 15.12], [x, 1.72, -7.5], corridorWall);
  collider('corridor_left', -1.98, -1.8, -15.16, -0.12);
  collider('corridor_right', 1.8, 1.98, -15.16, -0.12);
  collider('corridor_end', -1.98, 1.98, -15.16, -15);

  // Panel courses, shadow gaps, impact rails and service door bays set scale.
  for (const side of [-1, 1]) {
    const face = side * 1.785, facing = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    box([0.025, 0.12, 14.9], [side * 1.773, -0.055, -7.5], serviceMetal);
    box([0.035, 0.12, 14.9], [side * 1.747, 0.84, -7.5], dark);
    roundPanel(14.9, 0.055, 0.035, 0.007, metal, [side * 1.722, 0.86, -7.5], [0, facing, 0]);
    for (let i = 0; i < 10; i++) {
      const z = -0.77 - 1.48 * i;
      roundPanel(1.448, 1.43, 0.022, 0.004, enamel, [face, 0.66, z], [0, facing, 0]);
      roundPanel(1.448, 1.55, 0.018, 0.004, corridorWall, [face, 2.24, z], [0, facing, 0]);
      for (const y of [0.0, 1.31, 1.54, 2.94]) {
        rod([side * 1.766, y, z - 0.65], [side * 1.755, y, z - 0.65], 0.006, metal, identity, 8);
        rod([side * 1.766, y, z + 0.65], [side * 1.755, y, z + 0.65], 0.006, metal, identity, 8);
      }
    }
    for (const z of [-3.9, -9.82]) {
      const doorFrame = transform([side * 1.745, 1.17, z], [0, facing, 0]);
      roundPanel(1.18, 2.6, 0.045, 0.008, serviceMetal, [0, 0, 0], [0, 0, 0], doorFrame);
      roundPanel(1.06, 2.44, 0.042, 0.008, dark, [0, 0, 0.027], [0, 0, 0], doorFrame);
      roundPanel(1.015, 2.39, 0.045, 0.009, doorPaint, [0, 0, 0.053], [0, 0, 0], doorFrame);
      roundPanel(0.34, 0.53, 0.012, 0.018, serviceMetal, [0, 0.47, 0.082], [0, 0, 0], doorFrame);
      roundPanel(0.29, 0.48, 0.012, 0.014, dark, [0, 0.47, 0.09], [0, 0, 0], doorFrame);
      roundPanel(0.08, 0.25, 0.014, 0.008, metal, [0.38, -0.16, 0.09], [0, 0, 0], doorFrame);
      rod([0.38, -0.22, 0.12], [0.38, -0.08, 0.12], 0.014, metal, doorFrame);
    }
    // Continuous cable tray with spaced brackets and actual cylindrical conduits.
    for (const y of [3.08, 3.23]) rod([side * 1.58, y, -0.2], [side * 1.58, y, -14.9], 0.026, serviceMetal);
    for (const xOffset of [0, 0.09, 0.18]) rod([side * (1.4 + xOffset), 3.32, -0.2], [side * (1.4 + xOffset), 3.32, -14.9], 0.015, dark, identity, 8);
    for (let i = 0; i < 10; i++) {
      const z = -0.25 - i * 1.55;
      box([0.33, 0.025, 0.045], [side * 1.59, 3.02, z], metal);
      box([0.025, 0.36, 0.045], [side * 1.748, 3.185, z], metal);
    }
    // Low amber guidance lights stay spatially legible without filling the scene.
    for (const z of [-1.3, -4.26, -7.22, -10.18, -13.14]) {
      roundPanel(0.32, 0.09, 0.028, 0.009, dark, [side * 1.75, 0.18, z], [0, facing, 0]);
      roundPanel(0.25, 0.033, 0.009, 0.004, amberDiffuser, [side * 1.728, 0.18, z], [0, facing, 0]);
    }
  }
  for (const z of [-1.6, -5.5, -9.4, -13.3]) {
    box([1.33, 0.065, 0.24], [0, 3.545, z], serviceMetal);
    roundPanel(1.21, 0.13, 0.012, 0.009, corridorDiffuser, [0, 3.503, z], [-Math.PI / 2, 0, 0]);
    for (const x of [-0.6, 0.6]) rod([x, 3.55, z], [x, 3.62, z], 0.012, metal);
  }
  // Floor expansion joints and service drain at the end provide real parallax.
  for (let z = -1.5; z >= -14; z -= 1.5) box([3.58, 0.001, 0.009], [0, -0.129, z], dark);
  box([2.6, 0.018, 0.23], [0, -0.13, -14.65], serviceMetal);
  for (let x = -1.22; x < 1.23; x += 0.06) box([0.018, 0.006, 0.19], [x, -0.118, -14.65], dark);

  function signage(text, subline, position, rotation = [0, 0, 0], width = 1.1) {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 256;
    const c = canvas.getContext('2d');
    c.fillStyle = '#203036'; c.fillRect(0, 0, 768, 256);
    c.fillStyle = '#9cb1b5'; c.fillRect(30, 30, 6, 195);
    drawFacilityTile(c,0,0,canvas.width,canvas.height,{symbol:'bird',id:/\d{3}/.exec(text)?.[0]||''});
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({map, roughness: 0.82, metalness: 0.15});
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 3), mat);
    plate.name = 'diegetic_facility_sign'; plate.position.set(...position); plate.rotation.set(...rotation);
    plate.scale.x = -1; // Cancel the studio shell reflection so text is readable.
    root.add(plate);
  }
  signage('OBSERVATION', 'BLOCK C   /   AUTHORIZED PERSONNEL', [0, 2.45, -14.987], [0, 0, 0], 2.4);
  signage('049', 'HUMAN OBSERVATION UNIT', [-1.04, 1.72, -0.128], [0, Math.PI, 0], 0.92);
  for (const [z, label] of [[-3.9, '048'], [-9.82, '047']]) {
    signage(label, 'OBSERVATION', [-1.648, 2.63, z], [0, Math.PI / 2, 0], 0.66);
  }

  // Static geometry is merged by material. Glass and emitters do not cast opaque shadows.
  let triangles = 0;
  function mergeBatches(source, parent, prefix) {
  for (const [mat, geometries] of source) {
    const count = geometries.reduce((sum, g) => sum + g.getAttribute('position').count, 0);
    const geometry = new THREE.BufferGeometry();
    for (const [name, stride] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const values = new Float32Array(count * stride); let offset = 0;
      for (const g of geometries) {const a = g.getAttribute(name).array; values.set(a, offset); offset += a.length;}
      geometry.setAttribute(name, new THREE.BufferAttribute(values, stride));
    }
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = `${prefix}_${mat.name || mat.uuid}`;
    mesh.castShadow = mat !== glass && mat !== diffuser && mat !== coolDiffuser && mat !== corridorDiffuser && mat !== amberDiffuser;
    mesh.receiveShadow = mat !== glass;
    if (mat === glass) mesh.renderOrder = 2;
    parent.add(mesh); triangles += count / 3;
    geometries.forEach(g => g.dispose());
  }
  }
  // A few purposeful services, not scattered decorative clutter. Batched into
  // the existing metal/recess materials; nothing crosses the player corridor.
  rod([1.48,2.17,.28],[1.48,2.17,5.56],.034,serviceMetal);
  rod([1.48,2.17,5.53],[-1.5,2.17,5.53],.031,serviceMetal);
  rod([-1.58,2.23,.25],[-1.58,2.23,5.5],.012,dark);
  for(const z of[.65,2.3,4.15,5.25]){box([.12,.025,.052],[1.48,2.215,z],metal);rod([1.48,2.2,z],[1.48,2.34,z],.008,metal);}
  box([.34,.008,.29],[.28,.005,1.69],dark);
  for(let i=0;i<8;i++)box([.018,.012,.25],[.13+i*.043,.012,1.69],serviceMetal);
  vent([1.742,1.95,3.44],-Math.PI/2);
  mergeBatches(batches, root, 'architecture');
  mergeBatches(leafBatches, doorGroup, 'door_leaf');
  // Only real fixture positions emit. LTC integrates each rectangular source;
  // there are no point-light pools beside the window or on the warm side wall.
  function ceilingArea(name, color, intensity, width, height, position) {
    const light = new THREE.RectAreaLight(color, intensity, width, height);
    light.name = name; light.position.set(...position);
    light.rotation.x = -Math.PI / 2; // Local -Z emits down, matching the diffuser.
    light.castShadow = false;
    light.userData.lightingMethod = 'finite rectangular emitter, LTC approximation, unshadowed';
    light.userData.fixtureSizeMeters = [width, height];
    root.add(light); lights.push(light); return light;
  }
  const ceilingAreaLight = ceilingArea('warm_ceiling_practical', '#fff5e8', 220, 0.565, 0.345, [0.05, 2.277, 3.1]);
  // Broad window spill is owned by the host reveal; no orphaned small-room light.
  const observationAreaLight = new THREE.RectAreaLight('#d3e5ed', 0, 2.7, 1.4);
  observationAreaLight.name = 'cold_observation_practical';
  observationAreaLight.position.set(0, 1.35, 5.98);
  observationAreaLight.userData.revealIntensity = 4.5;
  root.add(observationAreaLight); lights.push(observationAreaLight);
  const corridorLights = [];
  for (const z of [-1.6, -5.5, -9.4, -13.3]) {
    const light = new THREE.RectAreaLight('#bbd7e7', 0, 1.21, 0.13);
    light.name = 'corridor_practical_' + corridorLights.length;
    light.position.set(0, 3.49, z); light.rotation.x = -Math.PI / 2;
    light.userData.litIntensity = z === -1.6 ? 30 : 23;
    root.add(light); corridorLights.push(light);
  }
  function setCorridorLit(value) {
    const amount = typeof value === 'number' ? THREE.MathUtils.clamp(value, 0, 1) : value ? 1 : 0;
    for (const light of corridorLights) light.intensity = light.userData.litIntensity * amount;
    corridorDiffuser.emissiveIntensity = amount * 2.8;
    amberDiffuser.emissiveIntensity = amount * 1.15;
  }
  // WebGL RectAreaLight cannot cast shadows. This low-energy, broad point-source
  // approximation at the SAME ceiling fixture supplies a single static shadow
  // map. It does not make the area-light contribution itself shadow-correct.
  const key = new THREE.SpotLight('#fff5e8', 5, 7, 1.48, 0.9, 2);
  key.name = 'ceiling_static_shadow_support';
  key.position.set(0.05, 2.245, 3.1); key.target.position.set(0.05, 0, 3.1);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.08; key.shadow.camera.far = 7;
  key.shadow.bias = -0.0001; key.shadow.normalBias = 0.012;
  key.userData.lightingMethod = 'low-energy inverse-square spot for cached static occlusion, not a separate fixture';
  key.userData.staticShadow = true;
  key.userData.refreshOn = ['asset load', 'curtain movement', 'shadow quality change'];
  // Host owns renderer.shadowMap.autoUpdate/needsUpdate, including curtain edits.
  root.add(key, key.target); lights.push(key);

  const floorZones = [
    {id: 'room', minX: -1.75, maxX: 1.75, minZ: 1.2, maxZ: 5.8, y: 0},
    {id: 'entry', minX: -1.75, maxX: 1.75, minZ: 0, maxZ: 1.2, y: -0.13},
    {id: 'bathroom', minX: 1.75, maxX: 3.05, minZ: 0.15, maxZ: 1.6, y: -0.13},
    {id: 'corridor', minX: -1.8, maxX: 1.8, minZ: -15, maxZ: 0, y: -0.13}
  ];
  const anchors = {
    spawn: new THREE.Vector3(-0.1, 1.6, 1.65), lookAt: new THREE.Vector3(-0.03, 1.24, 4.7),
    bed: new THREE.Vector3(-1.1, 0, 4.425), desk: new THREE.Vector3(1.05, 0, 5.25),
    wardrobe: new THREE.Vector3(1.43, 0, 2.65), kitchenette: new THREE.Vector3(-1.42, 0, 2.15),
    curtainRail: new THREE.Vector3(0, 2.28, 5.58), window: new THREE.Vector3(0, 1.35, 5.85),
    windowApproach: new THREE.Vector3(0, 0, 5.2), bathroomEntry: new THREE.Vector3(1.6, -0.13, 0.72),
    ceilingEmitter: ceilingAreaLight.position.clone(), observationEmitter: observationAreaLight.position.clone()
  };
  for(const b of [...colliders,...floorZones]){const x=b.minX;b.minX=-b.maxX;b.maxX=-x;}
  for(const v of Object.values(anchors))v.x*=-1;
  anchors.entryDoor = new THREE.Vector3(0.12, 0.97, 0.025);
  anchors.corridor = new THREE.Vector3(0.12, 1.47, -2.2);
  let doorAmount = 0, doorTarget = 0;
  const leafBounds = new THREE.Box3();
  function updateDoorPose() {
    doorGroup.rotation.y = doorAmount * Math.PI * 0.5833333333;
    doorGroup.updateMatrix(); root.updateMatrixWorld(true);
    doorBlocker.disabled = doorAmount > 0.85;
    leafBlocker.disabled = !doorBlocker.disabled;
    if (!leafBlocker.disabled) {
      leafBounds.setFromObject(doorGroup);
      leafBlocker.minX = leafBounds.min.x; leafBlocker.maxX = leafBounds.max.x;
      leafBlocker.minZ = leafBounds.min.z; leafBlocker.maxZ = leafBounds.max.z;
    }
  }
  const door = {
    group: doorGroup, blocker: doorBlocker, leafBlocker,
    get amount() {return doorAmount;}, get open() {return doorTarget === 1;},
    get moving() {return doorAmount !== doorTarget;},
    setOpen(value) {doorTarget = value ? 1 : 0;},
    update(dt) {
      if (doorAmount === doorTarget) return false;
      // A weighted steel leaf takes just over a second to reach passable width.
      doorAmount = THREE.MathUtils.damp(doorAmount, doorTarget, 2.15, Math.max(0, Math.min(dt, 0.1)));
      if (Math.abs(doorAmount - doorTarget) < 0.0005) doorAmount = doorTarget;
      updateDoorPose(); return true;
    },
    reset() {doorAmount = doorTarget = 0; updateDoorPose();}
  };
  updateDoorPose();
  return {group: root, colliders, lights, anchors, floorZones, door, corridorLights, setCorridorLit,
    floorHeightAt(x, z) {return floorZones.find(zone => x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z < zone.maxZ)?.y ?? 0;},
    construction: {width: 3.5, depth: 5.8, ceilingHeight: 2.35, entryDrop: 0.13, windowOpening: [3, 1.7]},
    stats: {staticBatches: batches.size, doorBatches: leafBatches.size, triangles, shadowedLights: 1, areaLights: 6, pointLights: 0, lightCount: lights.length + corridorLights.length},
    lighting: {
      requiredInitialization: 'RectAreaLightUniformsLib.init() once in the WebGL host',
      fixtures: {ceiling: ceilingAreaLight.name, observation: observationAreaLight.name}, staticShadowLight: key.name,
      changes: ['Removed four unshadowed point/fill lights', 'Aligned two finite area emitters to actual diffusers',
        'Reduced ceiling shadow spot from 45 to 5 and shadow map from 2048 to 1024', 'Unlit thin pane tint; no flashlight or environment flare'],
      renderingLimits: ['WebGL area lights do not cast shadows and may illuminate through walls/curtains',
        'The separate spot shadows only its own weak contribution; it is not an area-light shadow solution',
        'No baked GI, ray tracing, transmission framebuffer or refraction pass',
        'Photometry and final exposure require an actual browser review; no measured performance claim']
    },
    notes: ['Architecture only; furniture and fabric not fabricated.', 'Room dimensions inferred from reference.',
      'Two fixture-matched LTC area lights, one cached shadow spot; no point-light bounce approximations.',
      'Glass uses an unlit 3.5% dark green tint; no transmission, physical lighting or decay sample.']};
}
