import * as THREE from 'room-module-2';
import {applyDecayMaterial} from '../shared/decay.js?v=20261209.70';
import {drawFacilityTile} from '../shared/symbols.js?v=20261209.70';

// Architectural construction only. Furniture and cloth must be authored assets.
// Surface UVs are measured in world meters; material repeats set physical scale.
// WebGL host must call RectAreaLightUniformsLib.init() once before first render.
export function buildArchitecture(scene, {
  floorMaterial, wallMaterial, metalMaterial, tileMaterial
} = {}) {
  const root = new THREE.Group();
  root.name = '049_concrete_holding_cell';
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
  wall.color.set('#898b73');floor.color.set('#62614f');tile.color.set('#777b62');
  paint.color.set('#4a5540');paint.metalness=.28;paint.roughness=.93;ceilingPaint.color.set('#747a60');doorPaint.color.set('#454e39');metal.color.set('#65533c');serviceMetal.color.set('#4f4936');
  for(const m of[wall,floor,tile,paint,ceilingPaint,grout,stone,concrete])applyDecayMaterial(m,{kind:'concrete',strength:1.3,scale:.72});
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
  // Old plumbing service plinth remains after removal of the domestic kitchen.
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
  // Heavy fixed observation frame, deep sill and rubber seals. No domestic slider.
  roundPanel(3.12, 0.045, 0.29, 0.005, stone, [0, 0.485, 5.765]);
  roundPanel(0.032, 1.62, 0.052, 0.003, paint, [0, 1.35, 5.815]);
  for (const x of [-1.455, -0.019, 0.019, 1.455]) box([0.007, 1.61, 0.012], [x, 1.35, 5.804], dark);
  for (const y of [0.55, 2.15]) box([2.9, 0.007, 0.013], [0, y, 5.804], dark);
  box([2.9,.022,.07],[0,.544,5.812],serviceMetal);
  for(const x of[-1.45,0,1.45])for(const y of[.61,2.08])rod([x,y,5.77],[x,y,5.8],.011,metal,identity,6);
  for (const x of [-0.74, 0.74]) box([1.43, 1.59, 0.006], [x, 1.35, x < 0 ? 5.828 : 5.874], glass);
  box([.075,.21,.012],[0,1.31,5.783],serviceMetal);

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

  // An old service coating stops at an unevenly patched waist line. It is
  // wall cladding only, with no change to the collision or floor boundaries.
  box([.008,.87,4.58],[-1.744,.435,3.5],paint);
  box([.008,.86,4.48],[1.744,.43,3.55],paint);
  box([3.48,.38,.008],[0,.19,5.793],paint);
  // Bare wall-to-floor joints replace the clean domestic skirting/cornice.
  rod([-1.724,.05,1.24],[-1.724,.05,5.66],.018,serviceMetal);
  for(const z of[1.42,2.9,4.38,5.55])rod([-1.746,.05,z],[-1.7,.05,z],.027,metal,identity,8);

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

  // A single caged fluorescent replaces the modern square ceiling panel.
  box([.19,.045,1.16],[.05,2.324,3.1],serviceMetal);
  rod([.05,2.277,2.59],[.05,2.277,3.61],.023,diffuser,identity,10);
  for(const z of[2.55,3.65])box([.12,.073,.085],[.05,2.3,z],paint);
  for(const x of[-.028,.128])rod([x,2.25,2.54],[x,2.25,3.66],.004,metal,identity,6);
  for(const z of[2.55,2.9,3.3,3.65])rod([-.028,2.25,z],[.128,2.25,z],.004,metal,identity,6);

  // Observation hall now lives in facility.js. No small backdrop enclosure is
  // left behind the glazing: the view genuinely continues into a large 3D space.

  // Corridor is built separately by chapter02/scene.js. The studio remains unchanged.
  const corridorDiffuser = null, amberDiffuser = null;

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
  // Condensate riser and two slack service wires: purposeful ageing, not clutter.
  rod([-1.67,.08,1.53],[-1.67,2.12,1.53],.029,serviceMetal);
  rod([-1.67,2.12,1.53],[-1.67,2.12,5.5],.029,serviceMetal);
  for(const y of[.24,1.08,1.92])rod([-1.74,y,1.53],[-1.625,y,1.53],.039,metal,identity,8);
  for(const offset of[0,.035])add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-1.65+offset,2.22,2.5),new THREE.Vector3(-.8+offset,2.16,2.66),new THREE.Vector3(.02+offset,2.29,2.56)]),12,.006,5,false),dark);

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
  const ceilingAreaLight = ceilingArea('warm_ceiling_practical', '#d4ddad', 220, 0.10, 1.02, [0.05, 2.277, 3.1]);
  // Broad window spill is owned by the host reveal; no orphaned small-room light.
  const observationAreaLight = new THREE.RectAreaLight('#d3e5ed', 0, 2.7, 1.4);
  observationAreaLight.name = 'cold_observation_practical';
  observationAreaLight.position.set(0, 1.35, 5.98);
  observationAreaLight.userData.revealIntensity = 4.5;
  root.add(observationAreaLight); lights.push(observationAreaLight);
  const corridorLights = [];
  function setCorridorLit() { /* Replaced by the chapter host after corridor creation. */ }
  // WebGL RectAreaLight cannot cast shadows. This low-energy, broad point-source
  // approximation at the SAME ceiling fixture supplies a single static shadow
  // map. It does not make the area-light contribution itself shadow-correct.
  const key = new THREE.SpotLight('#d4ddad', 5, 7, 1.48, 0.9, 2);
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
    {id: 'bathroom', minX: 1.75, maxX: 3.05, minZ: 0.15, maxZ: 1.6, y: -0.13}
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
    stats: {staticBatches: batches.size, doorBatches: leafBatches.size, triangles, shadowedLights: 1, areaLights: 2, pointLights: 0, lightCount: lights.length + corridorLights.length},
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
    notes: ['Concrete holding cell; authored furniture is selected by cell-furnishings.js.', 'Room dimensions inferred from reference.',
      'Two fixture-matched LTC area lights, one cached shadow spot; no point-light bounce approximations.',
      'Glass uses an unlit 3.5% dark green tint; no transmission, physical lighting or decay sample.']};
}
