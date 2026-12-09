import * as THREE from 'room-module-2';
import { mergeGeometries } from 'room-module-22';
import { GLTFLoader } from 'room-module-23';
import { createPigeonActorFactory, applyUncannyPigeonAppearance, createPigeonGaze } from '../shared/pigeon.js?v=20261209.70';
import { REVEAL_TIMELINE } from './state.js?v=20261209.70';
import { drawFacilityTile } from '../shared/symbols.js?v=20261209.70';
import { applyDecayMaterial } from '../shared/decay.js?v=20261209.70';

// This scene is real geometry throughout: no facing cards or background movie.
// Only the licensed source pigeon is used. A missing file leaves the review
// scene empty and ready=false; it never silently substitutes a primitive bird.
const CLAMP = THREE.MathUtils.clamp;
const ease = t => { t = CLAMP(t, 0, 1); return t * t * (3 - 2 * t); };
const WINDOW = new THREE.Vector3(0, 1.25, 5.8);

function cloneRig(source) {
  const clone = source.clone(true), originals = [], copies = [];
  source.traverse(n => originals.push(n)); clone.traverse(n => copies.push(n));
  const mapping = new Map(originals.map((n, i) => [n, copies[i]]));
  source.traverse(n => {
    if (!n.isSkinnedMesh) return;
    const target = mapping.get(n); target.skeleton = n.skeleton.clone();
    target.skeleton.bones = n.skeleton.bones.map(b => mapping.get(b));
    target.bindMatrix.copy(n.bindMatrix); target.bindMatrixInverse.copy(n.bindMatrixInverse);
  });
  return clone;
}

function textMaterial(text, width = 512, height = 128) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d');drawFacilityTile(c,0,0,width,height,{symbol:'eye',id:'049',paper:false});
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: .94, emissiveIntensity:0 });
}

export async function createFacility(scene, options = {}) {
  const group = new THREE.Group(); group.name = 'observation_facility_ch01'; scene.add(group);
  // Keep the analytic light count stable when the curtains/geometry are hidden.
  // Switching visibility on a light's ancestor changes every PBR shader variant.
  const lightGroup = new THREE.Group(); lightGroup.name = 'facility_fixed_light_pool'; scene.add(lightGroup);
  const staticRoot = new THREE.Group(); staticRoot.name = 'facility_structure'; group.add(staticRoot);
  const lights = [], fixtures = [], batches = new Map(), nearBirds = [], flocks = [];
  const revealMaterials = new Set(), revealClock = { value: 0 };
  let actorFactory = null;
  let running = false, elapsed = 0, reveal = 0, idle = 0, lightingActive = true;
  const diagnostics = {
    status: 'structure-review', visualApproval: false, dimensionsMeters: [44, 18, 44],
    realParallax: true, architectureDrawCalls: 0, pigeonCount: 0,
    sourceTriangles: 0, birdDrawCalls: 0, bakedFarPose: true,
    nearRigHeadTurn: false, activeSkeletons: 0, distantMatrixUploads: 0,
    hiddenUpdatesSkipped: 0, flockSettled: false,
    note: 'Geometry budgets are not measured FPS. Runtime technical validation is not visual acceptance.'
  };

  // The room's environment remains untouched. Every facility material has its
  // own darkness gate, so ambient/IBL cannot expose the hall before its lights.
  // World-depth bands match the five physical banks without adding light loops
  // or transparency/fullscreen passes. Near feathers have a separate gate.
  function gateMaterial(material, role = 'hall') {
    if (!material || revealMaterials.has(material)) return material;
    const previousCompile = material.onBeforeCompile, previousKey = material.customProgramCacheKey?.() || '';
    material.envMapIntensity = 0;
    material.userData.facilityRevealRole = role;
    material.onBeforeCompile = (shader, renderer) => {
      previousCompile?.call(material, shader, renderer);
      shader.uniforms.uFacilityRevealTime = revealClock;
      shader.vertexShader = 'varying float vFacilityDepth;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 facilityPoint = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
          facilityPoint = batchingMatrix * facilityPoint;
        #endif
        #ifdef USE_INSTANCING
          facilityPoint = instanceMatrix * facilityPoint;
        #endif
        vFacilityDepth = (modelMatrix * facilityPoint).z;
      `);
      shader.fragmentShader = 'uniform float uFacilityRevealTime;\nvarying float vFacilityDepth;\n' + shader.fragmentShader;
      const visibility = role === 'observer'
        ? `float facilityVisibility = mix(0.001, 1.0, smoothstep(${REVEAL_TIMELINE.observerEmerges.toFixed(3)}, ${(REVEAL_TIMELINE.observerEmerges + 1.2).toFixed(3)}, uFacilityRevealTime));`
        : `float facilityBank = clamp(floor((vFacilityDepth - 11.0) / 7.1), 0.0, 4.0);
           float facilityBankStart = ${REVEAL_TIMELINE.banksStart.toFixed(3)} + facilityBank * ${REVEAL_TIMELINE.bankSpacing.toFixed(3)};
           float facilityBankStrength = facilityBank > 0.5 && facilityBank < 1.5 ? 0.18 : (facilityBank > 3.5 ? 0.34 : 1.0);
           float facilityVisibility = mix(0.001, facilityBankStrength, smoothstep(facilityBankStart, facilityBankStart + 0.8, uFacilityRevealTime));`;
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', visibility + '\noutgoingLight *= facilityVisibility;\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => previousKey + '|hf-v60-facility-reveal-' + role;
    revealMaterials.add(material); return material;
  }

  const concrete = options.materials?.wallMaterial?.clone() || new THREE.MeshStandardMaterial({ roughness: .93 });
  concrete.name = 'facility_concrete'; concrete.color.set('#5c6150'); concrete.roughness = .96;
  concrete.normalScale?.set(.15, .15); concrete.aoMapIntensity = .22;
  const stone = concrete.clone(); stone.name = 'worn_perch_edges'; stone.color.set('#767364');
  const floorMat = concrete.clone(); floorMat.name = 'service_floor'; floorMat.color.set('#343d42'); floorMat.roughness = .8;
  const metal = new THREE.MeshStandardMaterial({ name: 'powder_coated_steel', color: '#39392e', roughness: .81, metalness: .32 });
  const edge = new THREE.MeshStandardMaterial({ name: 'worn_steel_edges', color: '#716958', roughness: .72, metalness: .48 });
  const black = new THREE.MeshStandardMaterial({ name: 'recesses', color: '#080c0e', roughness: .96 });
  const lightMats = Array.from({ length: 5 }, (_, i) => new THREE.MeshStandardMaterial({
    name: 'facility_light_bank_' + i, color: '#d0e4e8', emissive: '#c5e0e9', emissiveIntensity: 0, roughness: .5
  }));
  for(const material of[concrete,stone,floorMat])applyDecayMaterial(material,{kind:'concrete',strength:1.15});
  for(const material of[metal,edge])applyDecayMaterial(material,{kind:'metal',strength:1.2});
  const scratch = new THREE.Object3D();

  function add(g, mat, p = [0, 0, 0], r = [0, 0, 0]) {
    scratch.position.fromArray(p); scratch.rotation.set(...r); scratch.scale.set(1, 1, 1); scratch.updateMatrix();
    g.applyMatrix4(scratch.matrix);
    let geometry = g.index ? g.toNonIndexed() : g;
    if (geometry !== g) g.dispose();
    // All structural surfaces use metre-based UVs, including extruded profiles.
    const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
    const uv = new Float32Array(positions.count * 2);
    for (let i = 0; i < positions.count; i++) {
      const nx = Math.abs(normals.getX(i)), ny = Math.abs(normals.getY(i)), nz = Math.abs(normals.getZ(i));
      uv[i * 2] = nx > ny && nx > nz ? positions.getZ(i) : positions.getX(i);
      uv[i * 2 + 1] = ny > nx && ny > nz ? positions.getZ(i) : positions.getY(i);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.clearGroups();
    if (!batches.has(mat)) batches.set(mat, []); batches.get(mat).push(geometry);
  }
  const box = (s, p, m, r) => add(new THREE.BoxGeometry(...s), m, p, r);
  function bevelBox(s, p, mat, r = [0, 0, 0], bevel = .012) {
    const [w, h, d] = s, shape = new THREE.Shape();
    shape.moveTo(-w / 2 + bevel, -h / 2); shape.lineTo(w / 2 - bevel, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + bevel);
    shape.lineTo(w / 2, h / 2 - bevel); shape.quadraticCurveTo(w / 2, h / 2, w / 2 - bevel, h / 2);
    shape.lineTo(-w / 2 + bevel, h / 2); shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - bevel);
    shape.lineTo(-w / 2, -h / 2 + bevel); shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + bevel, -h / 2);
    const g = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * bevel, steps: 1, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 2 });
    g.translate(0, 0, -d / 2 + bevel); add(g, mat, p, r);
  }
  function rod(a, b, radius, mat, sides = 8) {
    const av = new THREE.Vector3(...a), bv = new THREE.Vector3(...b), delta = bv.clone().sub(av);
    const g = new THREE.CylinderGeometry(radius, radius, delta.length(), sides, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
    g.translate(...av.add(bv).multiplyScalar(.5).toArray()); add(g, mat);
  }
  function arcProfile(inner, outer, top, depth, material, halfAngle = .66, segments = 56) {
    const shape = new THREE.Shape();
    for (let i = 0; i <= segments; i++) {
      const a = -halfAngle + i / segments * halfAngle * 2;
      const p = [Math.sin(a) * outer, Math.cos(a) * outer];
      if (i === 0) shape.moveTo(...p); else shape.lineTo(...p);
    }
    for (let i = segments; i >= 0; i--) {
      const a = -halfAngle + i / segments * halfAngle * 2; shape.lineTo(Math.sin(a) * inner, Math.cos(a) * inner);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, bevelEnabled: true, bevelSegments: 1, bevelSize: .012, bevelThickness: .012, curveSegments: 1 });
    add(g, material, [0, top, 6.8], [Math.PI / 2, 0, 0]);
  }
  function arcRail(radius, y, mat, tube = .028, halfAngle = .66) {
    const points = [];
    for (let i = 0; i <= 64; i++) {
      const a = -halfAngle + i / 64 * halfAngle * 2;
      points.push(new THREE.Vector3(Math.sin(a) * radius, y, 6.8 + Math.cos(a) * radius));
    }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, tube, 6, false), mat);
  }

  // A sunken technical basin emphasizes the elevated exhibit window and tiers.
  box([44, .25, 44], [0, -1.575, 27.8], floorMat);
  box([44, .3, 44], [0, 18.15, 27.8], concrete);
  box([44, 19.6, .38], [0, 8.25, 49.8], concrete);
  for (const x of [-22.2, 22.2]) box([.4, 19.6, 44], [x, 8.25, 27.8], concrete);
  // Back of the exhibit facade is cut around the existing real window.
  for (const x of [-12, 12]) box([20.6, 18, .35], [x, 8.3, 6.15], concrete);
  box([3.4, 15.45, .35], [0, 10.275, 6.15], concrete);
  box([3.4, 1.8, .35], [0, -.42, 6.15], concrete);
  for (const x of [-1.69, 1.69]) bevelBox([.075, 1.83, .28], [x, 1.32, 5.99], edge, undefined, .007);

  // Curved concrete seating/perch terraces. Shadow gaps and coping are separate
  // physical layers, not stripes painted onto a large box.
  const rows = [];
  for (let row = 0; row < 14; row++) {
    const radius = 5.2 + row * 2.12, y = -.48 + row * .78, bank = Math.min(4, Math.floor(row / 3));
    rows.push({ radius, y, bank });
    arcProfile(radius, radius + 1.74, y, y + 1.42, concrete);
    arcProfile(radius - .035, radius + .32, y + .05, .08, stone);
    arcProfile(radius + .02, radius + .08, y - .12, .028, black);
    arcProfile(radius + .055, radius + .08, y - .14, .016, lightMats[bank]);
    // Guard rails punctuate scale, while low ledges remain natural bird perches.
    if (row % 3 === 2) {
      arcRail(radius + 1.59, y + .9, metal); arcRail(radius + 1.59, y + .49, metal, .015);
      for (let j = 0; j <= 20; j++) {
        const a = -.66 + j / 20 * 1.32, x = Math.sin(a) * (radius + 1.59), z = 6.8 + Math.cos(a) * (radius + 1.59);
        rod([x, y, z], [x, y + .9, z], .019, metal);
        bevelBox([.1, .013, .1], [x, y + .012, z], edge, undefined, .004);
      }
    }
  }

  // Near service rail: actual 30cm adult pigeons read clearly at 2–4m distance.
  bevelBox([4.8, .08, .44], [0, .63, 8.25], metal);
  bevelBox([4.78, .02, .43], [0, .685, 8.25], stone, undefined, .005);
  for (const x of [-2.05, 2.05]) rod([x, -1.4, 8.25], [x, .63, 8.25], .045, metal);
  rod([-2.35, .18, 8.25], [2.35, .18, 8.25], .023, metal);
  for (const x of [-1.9, 1.9]) {
    bevelBox([.27, .31, .11], [x, .42, 8.09], metal);
    for (let i = 0; i < 5; i++) box([.22, .012, .018], [x, .33 + i * .04, 8.025], black);
  }
  // A small maintenance perch stands immediately outside the glass. The adult
  // stays its real 31 cm size; raising the perch puts its eye near human height.
  bevelBox([.6, .035, .4], [.19, 1.2225, 6.13], metal, undefined, .005);
  bevelBox([.588, .008, .388], [.19, 1.243, 6.13], stone, undefined, .003);
  for (const x of [.01, .37]) rod([x, -1.4, 6.25], [x, 1.21, 6.25], .019, metal);
  rod([.01, .47, 6.25], [.37, 1.18, 6.25], .012, metal);

  // Steel roof trusses and service galleries remain visibly three-dimensional
  // when the player moves sideways along the window.
  for (let z = 11; z < 49; z += 7.2) {
    for (const y of [15.8, 17.2]) bevelBox([43.6, .18, .2], [0, y, z], metal);
    for (let x = -21.6; x < 21.6; x += 3.6) {
      rod([x, 15.85, z], [x + 1.8, 17.15, z], .045, metal);
      rod([x + 1.8, 17.15, z], [x + 3.6, 15.85, z], .045, metal);
    }
    for (const x of [-21.8, 21.8]) {
      bevelBox([.42, 17.4, .55], [x, 7.25, z], metal);
      bevelBox([.7, .08, .85], [x, -1.38, z], edge);
    }
  }
  for (const x of [-20.6, 20.6]) {
    bevelBox([1.25, .18, 38], [x, 12.15, 28], metal);
    for (const y of [12.65, 13.15]) rod([x - Math.sign(x) * .57, y, 9], [x - Math.sign(x) * .57, y, 47], .027, edge);
    for (let z = 9; z < 48; z += 1.9) rod([x - Math.sign(x) * .57, 12.2, z], [x - Math.sign(x) * .57, 13.15, z], .022, metal);
    for (let j = 0; j < 3; j++) rod([x, 16.7 + .2 * j, 8], [x, 16.7 + .2 * j, 49], .055 - j * .01, metal, 10);
  }
  // Panel joints, gutter drains and inset equipment doors give the large volume
  // consistent construction scale without additional texture downloads.
  for (let x = -20; x <= 20; x += 4) {
    box([.023, 18.7, .02], [x, 8.25, 49.59], black);
    bevelBox([1.15, 2.25, .08], [x, 11.92, 49.54], metal);
    bevelBox([.025, .36, .04], [x + .42, 11.85, 49.48], edge, undefined, .004);
  }
  for (let z = 10; z < 50; z += 4) {
    for (const x of [-21.98, 21.98]) box([.02, 19, .022], [x, 8.25, z], black);
    for (const x of [-3.6, 3.6]) for (let i = 0; i < 9; i++) box([.25, .008, .025], [x, -1.444, z + i * .045], black);
  }

  // Five sequential emissive banks share one broad analytic ceiling source.
  // A dark bank and the more distant terraces intentionally remain subdued.
  for (let bank = 0; bank < 5; bank++) {
    const z = 11 + bank * 7.1;
    for (const x of [-13, -6.5, 0, 6.5, 13]) {
      bevelBox([1.7, .12, .32], [x, 15.65, z], metal);
      box([1.57, .022, .23], [x, 15.577, z], lightMats[bank]);
      rod([x, 15.71, z], [x, 16.45, z], .012, metal);
    }
  }
  const ceiling = new THREE.RectAreaLight('#b7d1df', 0, 19, 15);
  ceiling.position.set(0, 14.7, 21); ceiling.rotation.x = -Math.PI / 2;
  ceiling.name = 'facility_ceiling_pool'; ceiling.userData.facility = true;
  lightGroup.add(ceiling); lights.push(ceiling); fixtures.push({ light: ceiling, delay: REVEAL_TIMELINE.banksStart, duration: 6, level: 5.8 });
  // Reuse the existing light as a recessed front-side window lamp. The old
  // position was behind the observer, leaving its eyes black even at reveal.
  const spill = new THREE.SpotLight('#b9c8aa', 0, 4.5, .76, .86, 2);
  spill.position.set(-.6, 2.1, 5.5); spill.target.position.set(.19, 1.49, 5.95);
  spill.name = 'facility_window_spill'; spill.castShadow = false;
  lightGroup.add(spill, spill.target); lights.push(spill);
  fixtures.push({ light: spill, delay: REVEAL_TIMELINE.observerEmerges, duration: 1.2, level: 4.2 });

  for (const [mat, list] of batches) {
    const geometry = mergeGeometries(list, false); list.forEach(g => g.dispose());
    if (!geometry) continue;
    geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    const mesh = new THREE.Mesh(geometry, mat); mesh.name = mat.name;
    mesh.castShadow = false; mesh.receiveShadow = true; staticRoot.add(mesh);
  }
  diagnostics.architectureDrawCalls = staticRoot.children.length;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, .8), textMaterial('049'));
  sign.position.set(0, 13.1, 49.55); sign.rotation.y = Math.PI; staticRoot.add(sign);
  staticRoot.traverse(n => {
    n.updateMatrix(); n.matrixAutoUpdate = false;
    if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => gateMaterial(m));
  });
  staticRoot.updateMatrixWorld(true);
  diagnostics.architectureDrawCalls = staticRoot.children.length;

  // Each row is separately culled; a single giant instanced bounding box would
  // submit the entire flock when only a narrow window is visible.
  let pigeonStatus = { state: 'loading', error: null, source: 'assets/pigeon.glb' };
  try {
    const url = options.pigeonUrl || new URL('../../assets/pigeon.glb', import.meta.url).href;
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const original = gltf.scene; original.updateMatrixWorld(true);
    // The source viewer supplied a photographic albedo as an emissive map.
    // Retain its authored PBR textures but disable self-illumination so real
    // pigeons become visible when the facility lights turn on, not beforehand.
    const adaptedMaterials = new Map();
    original.traverse(n => {
      if (!n.isMesh) return;
      const adapt = material => {
        if (!adaptedMaterials.has(material)) { const copy = material.clone(); copy.emissiveIntensity = 0; adaptedMaterials.set(material, copy); }
        return adaptedMaterials.get(material);
      };
      n.material = Array.isArray(n.material) ? n.material.map(adapt) : adapt(n.material);
    });
    original.traverse(n => { if (n.isSkinnedMesh) n.skeleton.update(); });
    actorFactory = createPigeonActorFactory(gltf);
    const bounds = new THREE.Box3().setFromObject(original), size = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(size.y) || size.y <= 0) throw new Error('Pigeon model has no measurable geometry.');
    const scale = .31 / size.y, center = bounds.getCenter(new THREE.Vector3());
    const normalize = new THREE.Matrix4().makeScale(scale, scale, scale);
    normalize.multiply(new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z));
    const authoredFacingYaw = options.pigeonFacingYaw ?? 0;
    const primitives = [];
    original.traverse(node => {
      if (!node.isMesh || !node.geometry?.attributes.position) return;
      const geometry = node.geometry.clone(), p = geometry.attributes.position;
      if (node.isSkinnedMesh) {
        const point = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { point.fromBufferAttribute(p, i); node.applyBoneTransform(i, point); p.setXYZ(i, point.x, point.y, point.z); }
        geometry.deleteAttribute('skinIndex'); geometry.deleteAttribute('skinWeight'); geometry.computeVertexNormals();
      }
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalize, node.matrixWorld));
      // Original PBR maps and authored mesh topology remain unchanged.
      geometry.morphAttributes = {};
      const distantMaterial = material => {
        const copy = material.clone(); copy.name = material.name + '_distant_feathers';
        // Sub-pixel roughness detail cannot be resolved in the stands. Keep
        // the original feather albedo, but remove the extra texture samples.
        copy.roughnessMap = null; copy.metalnessMap = null; copy.normalMap = null;
        copy.roughness = .94; copy.metalness = 0; copy.emissiveMap = null;
        return copy;
      };
      primitives.push({ geometry, material: node.material,
        distantMaterial: Array.isArray(node.material) ? node.material.map(distantMaterial) : distantMaterial(node.material) });
      diagnostics.sourceTriangles += (geometry.index?.count || geometry.attributes.position.count) / 3;
    });
    if (!primitives.length) throw new Error('Pigeon asset has no usable meshes.');
    for (const primitive of primitives) {
      for (const value of [primitive.material, primitive.distantMaterial]) {
        (Array.isArray(value) ? value : [value]).forEach(material => gateMaterial(material));
      }
    }
    let lodGeometries = null;
    if (primitives.length === 1) {
      try {
        const reduced = await Promise.all(['medium', 'far', 'distant-v32'].map(async level => {
          const response = await fetch(new URL('../../assets/pigeon-lod-' + level + '.json', import.meta.url));
          if (!response.ok) throw Error('LOD '+level+' HTTP '+response.status);
          const data = await response.json();
          if (!data.userData?.sourceUvChannelsIdentical) throw Error('LOD UV correspondence is not verified.');
          const geometry = new THREE.BufferGeometryLoader().parse(data);
          // Source UV0/1/2/3 were verified byte-identical offline. Reuse the
          // reduced UV attribute for its original roughness/other map channels.
          for (const name of ['uv1','uv2','uv3']) geometry.setAttribute(name, geometry.attributes.uv);
          geometry.computeBoundingSphere(); geometry.computeBoundingBox(); return geometry;
        }));
        // Full authored topology is reserved for the single close observer.
        lodGeometries = reduced;
        diagnostics.lodTriangles = lodGeometries.map(g => (g.index?.count || g.attributes.position.count) / 3);
        diagnostics.lodStatus = 'Source-derived edge collapses; original albedo; 8m / 16m row distance thresholds, 0.5m hysteresis.';
      } catch(error) { diagnostics.lodStatus = 'full source fallback: '+String(error.message || error); }
    }
    const dummy = new THREE.Object3D();
    for (let row = 0; row < rows.length; row++) {
      const { radius, y } = rows[row], count = 10 + row * 2, birds = [];
      for (let i = 0; i < count; i++) {
        const a = -.625 + (i + .5) / count * 1.25;
        const r = radius + .18 + Math.sin(i * 9.19 + row) * .05;
        const x = Math.sin(a) * r, z = 6.8 + Math.cos(a) * r;
        const face = Math.atan2(WINDOW.x - x, WINDOW.z - z) + authoredFacingYaw;
        const base = face + Math.sin(i * 1.83 + row * 2.7) * 1.8;
        birds.push({ x, y: y + .1, z, base, face: base + Math.atan2(Math.sin(face - base), Math.cos(face - base)), phase: i * 2.1 + row * 3.4, scale: .91 + ((i * 13 + row * 7) % 11) / 65 });
      }
      const meshes = primitives.map(primitive => {
        const mesh = new THREE.InstancedMesh(primitive.geometry, primitive.distantMaterial, count);
        mesh.name = 'adult_pigeons_rank_' + row; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.excludeRoomAO = true;
        for (let i = 0; i < count; i++) {
          const b = birds[i]; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, b.base, 0); dummy.scale.setScalar(b.scale); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.computeBoundingSphere(); mesh.computeBoundingBox(); mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
        group.add(mesh); return mesh;
      });
      const initialLod = lodGeometries ? row < 1 ? 0 : row < 5 ? 1 : 2 : 0;
      if(lodGeometries) meshes[0].geometry = lodGeometries[initialLod];
      flocks.push({ birds, meshes, row, lodGeometries, lod: initialLod, center: new THREE.Vector3(0, y, 6.8 + radius) }); diagnostics.pigeonCount += count; diagnostics.birdDrawCalls += meshes.length;
    }
    // Six birds on the original service rail are instanced, not six extra
    // skeletons. All close-up animation belongs to the observer at the glass.
    const railBirds = [];
    for (let i = 0; i < 6; i++) {
      const x = -1.9 + i * .76, z = 8.25 + Math.sin(i * 5) * .07;
      const face = Math.atan2(-x, 5.8 - z) + authoredFacingYaw;
      const base = face + Math.sin(i * 1.7) * .9;
      railBirds.push({ x, y: .699, z, base, face, phase: i * 2.73, scale: 1 });
    }
    const railMeshes = primitives.map((primitive, index) => {
      const geometry = index === 0 && lodGeometries ? lodGeometries[0] : primitive.geometry;
      const mesh = new THREE.InstancedMesh(geometry, primitive.material, railBirds.length);
      mesh.name = 'adult_pigeons_service_rail'; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.excludeRoomAO = true;
      for (let i = 0; i < railBirds.length; i++) {
        const b = railBirds[i]; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, b.base, 0);
        dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.computeBoundingSphere(); mesh.computeBoundingBox(); mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
      group.add(mesh); return mesh;
    });
    flocks.push({ birds: railBirds, meshes: railMeshes, row: -1, lodGeometries: null, lod: 0 });
    diagnostics.pigeonCount += railBirds.length; diagnostics.birdDrawCalls += railMeshes.length;

    const pivot = new THREE.Group(); pivot.name = 'observer_pigeon_at_glass';
    const rig = cloneRig(original); rig.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    rig.scale.setScalar(scale); pivot.add(rig); pivot.position.set(.19, 1.247, 6.035);
    pivot.rotation.y = Math.PI + authoredFacingYaw + .1;
    const neck = rig.getObjectByName('Chicken_Neck_01_02SHJnt_49');
    const head = rig.getObjectByName('Chicken_Neck_01_03SHJnt_48');
    const chest = rig.getObjectByName('Chicken_Chest_01_02SHJnt_52') || rig.getObjectByName('Chicken_Chest_01_01SHJnt_53');
    const blinkMeshes = [];
    rig.traverse(n => {
      if (!n.isMesh) return;
      n.castShadow = false; n.receiveShadow = true; n.frustumCulled = false;
      // The close observer emerges before the hall; its material must not
      // share the still-dark stands' reveal gate.
      const observerMaterial = m => gateMaterial(m.clone(), 'observer');
      n.material = Array.isArray(n.material) ? n.material.map(observerMaterial) : observerMaterial(n.material);
      if (n.morphTargetInfluences?.length) blinkMeshes.push(n);
    });
    const organicAppearance=applyUncannyPigeonAppearance(rig);
    group.add(pivot); pivot.updateMatrixWorld(true);
    nearBirds.push({ pivot, rig, base: pivot.rotation.y, neck, head, chest, blinkMeshes,
      neckRotation: neck?.quaternion.clone(), headRotation: head?.quaternion.clone(), chestScale: chest?.scale.clone(),
      gaze:createPigeonGaze(.2),yaw: 0, pitch: 0, nextBlink: 5.1, blinkStart: -10, blinks: 0 });
    diagnostics.pigeonCount++; diagnostics.birdDrawCalls += primitives.length;
    diagnostics.activeSkeletons = 1;
    diagnostics.nearRigHeadTurn = nearBirds.some(b => b.neck);
    diagnostics.pigeonSizeMeters = size.multiplyScalar(scale).toArray();
    diagnostics.animationsAvailable = gltf.animations.map(a => a.name);
    diagnostics.nearAnimation = 'Original adult rig and blink; sampled fixed stare with short catch-up head turns, asymmetric deformed eye sockets, damp wax/feather shading. Feet remain planted.';
    diagnostics.observer = {
      organicAppearance, position: pivot.position.toArray(), heightMeters: .31, headBone: head?.name || null,
      neckBone: neck?.name || null, chestBone: chest?.name || null,
      blink: { source: 'Original GLB weights animation', target: 0, affectedEyeVertices: 379, vertexDeltaThreshold: .00001, durationSeconds: .208333, available: blinkMeshes.length > 0 },
      yawRadians: 0, pitchRadians: 0, blinkAmount: 0, cameraDistanceMeters: null
    };
    diagnostics.farAnimation = '15 instanced batches at 4 Hz only during 10–12s staggered attention, frozen before/after; no distant skeletons.';
    diagnostics.materialAdaptation = 'Original emissive contribution disabled. Hero/rail retain original PBR maps; distant stands retain feather albedo with constant roughness.';
    diagnostics.pigeonTriangleBudget = diagnostics.sourceTriangles + flocks.reduce((sum, f) => sum + f.birds.length * (f.meshes[0].geometry.index?.count || f.meshes[0].geometry.attributes.position.count) / 3, 0);
    pigeonStatus = { state: 'loaded', error: null, source: url, needsVisualApproval: true };
    diagnostics.status = 'awaiting-visual-review';
  } catch (error) {
    pigeonStatus = { state: 'missing', error: String(error.message || error), source: options.pigeonUrl || 'assets/pigeon.glb' };
    diagnostics.status = 'blocked-missing-pigeon';
  }

  let birdAccumulator = 0, lodAccumulator = .5, flockSettled = false;
  const worldRotation = new THREE.Quaternion(), boneOffset = new THREE.Quaternion();
  const yawAxis = new THREE.Vector3(), pitchAxis = new THREE.Vector3(), eye = new THREE.Vector3(), target = new THREE.Vector3();
  // This pulse is sampled from the source GLB's actual eyelid-weight channel.
  // Its endpoints are transformed with the same socket deformation; no replacement eyeballs.
  const blinkCurve = [0, .259259, .740741, 1, .5, 0];
  function applyBoneOffset(bone, base, yaw, pitch, heading) {
    if (!bone || !base) return;
    bone.parent.getWorldQuaternion(worldRotation).invert();
    yawAxis.set(0, 1, 0).applyQuaternion(worldRotation).normalize();
    pitchAxis.set(Math.cos(heading), 0, -Math.sin(heading)).applyQuaternion(worldRotation).normalize();
    bone.quaternion.copy(base).premultiply(boneOffset.setFromAxisAngle(yawAxis, yaw));
    bone.quaternion.premultiply(boneOffset.setFromAxisAngle(pitchAxis, -pitch));
    bone.updateWorldMatrix(false, false);
  }
  function animateBirds(dt, camera, forceFlock = false) {
    idle += dt; birdAccumulator += dt;
    for (const bird of nearBirds) {
      if (bird.neck) bird.neck.quaternion.copy(bird.neckRotation);
      if (bird.head) bird.head.quaternion.copy(bird.headRotation);
      if (bird.chest) {
        const breath = Math.sin(idle * 1.63) * .005;
        bird.chest.scale.copy(bird.chestScale); bird.chest.scale.x *= 1 + breath; bird.chest.scale.z *= 1 + breath;
      }
      bird.pivot.updateMatrixWorld(true);
      if (bird.head) bird.head.getWorldPosition(eye); else eye.copy(bird.pivot.position).addScaledVector(THREE.Object3D.DEFAULT_UP, .28);
      if (camera) camera.getWorldPosition(target); else target.set(0, 1.6, 5.1);
      target.sub(eye);
      const heading = Math.atan2(target.x, target.z);
      const relativeYaw = Math.atan2(Math.sin(heading - bird.base), Math.cos(heading - bird.base));
      // Small delayed eye-line adjustments, not a whole-body turret rotation.
      const microYaw = Math.sin(idle * .67) * .013 + Math.sin(idle * 1.71 + .4) * Math.sin(idle * .29) * .009;
      const microPitch = Math.sin(idle * .43) * .007 + Math.sin(idle * 1.27) * .004;
      const goalYaw = CLAMP(relativeYaw, -1.02, 1.02);
      const goalPitch = CLAMP(Math.atan2(target.y, Math.hypot(target.x, target.z)), -.24, .3) + microPitch;
      const stare=bird.gaze.update(dt,goalYaw,goalPitch);
      bird.yaw=stare.yaw+microYaw*.35;bird.pitch=stare.pitch+microPitch*.4;
      applyBoneOffset(bird.neck, bird.neckRotation, bird.yaw * .7, bird.pitch * .65, bird.base + bird.yaw);
      applyBoneOffset(bird.head, bird.headRotation, bird.yaw * .3, bird.pitch * .35, bird.base + bird.yaw);
      if (idle >= bird.nextBlink) {
        bird.blinkStart = idle; bird.blinks++;
        bird.nextBlink = idle + 5.8 + (Math.sin(bird.blinks * 2.37) + 1) * 1.2;
      }
      const blinkFrame = (idle - bird.blinkStart) * 24;
      let blink = 0;
      if (blinkFrame >= 0 && blinkFrame < 5) {
        const frame = Math.floor(blinkFrame);
        blink = THREE.MathUtils.lerp(blinkCurve[frame], blinkCurve[frame + 1], blinkFrame - frame);
      }
      for (const mesh of bird.blinkMeshes) mesh.morphTargetInfluences[0] = blink;
      bird.rig.updateMatrixWorld(true);
      if (diagnostics.observer) {
        diagnostics.observer.yawRadians = +bird.yaw.toFixed(3); diagnostics.observer.pitchRadians = +bird.pitch.toFixed(3);
        diagnostics.observer.saccades=bird.gaze.state.saccades;diagnostics.observer.blinkAmount = +blink.toFixed(3); diagnostics.observer.blinks = bird.blinks;
        diagnostics.observer.cameraDistanceMeters = +target.length().toFixed(3);
      }
    }
    // Four updates/sec while the distant flock turns. Once all heads/body
    // silhouettes face the exhibit, instance matrices stop uploading entirely.
    if (elapsed < REVEAL_TIMELINE.flockStart && !forceFlock) return;
    if (flockSettled && !forceFlock) return;
    if (birdAccumulator < .25 && !forceFlock) return; birdAccumulator = 0;
    const dummy = scratch;
    for (const flock of flocks) {
      for (let i = 0; i < flock.birds.length; i++) {
        const b = flock.birds[i];
        const individualDelay = ((i * 7 + Math.max(0, flock.row) * 3) % 11) * .022;
        const turning = ease((elapsed - REVEAL_TIMELINE.flockStart - Math.max(0, flock.row) * .065 - individualDelay) / .72);
        dummy.position.set(b.x, b.y + Math.sin(idle * .7 + b.phase) * .002 * (1 - turning), b.z);
        dummy.rotation.set(0, THREE.MathUtils.lerp(b.base, b.face, turning) + Math.sin(idle * .46 + b.phase) * .025 * (1 - turning), 0);
        dummy.scale.setScalar(b.scale); dummy.updateMatrix();
        for (const mesh of flock.meshes) mesh.setMatrixAt(i, dummy.matrix);
      }
      for (const mesh of flock.meshes) { mesh.instanceMatrix.needsUpdate = true; diagnostics.distantMatrixUploads++; }
    }
    flockSettled = elapsed >= REVEAL_TIMELINE.flockSettled; diagnostics.flockSettled = flockSettled;
  }
  function applyReveal() {
    revealClock.value = elapsed;
    const bankLevels = [2.6, .022, 1.1, .42, .06];
    for (let i = 0; i < lightMats.length; i++) lightMats[i].emissiveIntensity = bankLevels[i] * ease((elapsed - REVEAL_TIMELINE.banksStart - i * REVEAL_TIMELINE.bankSpacing) / (i === 0 ? .32 : .7));
    for (const fixture of fixtures) fixture.light.intensity = lightingActive ? fixture.level * ease((elapsed - fixture.delay) / fixture.duration) : 0;
    for (const material of revealMaterials) {
      const start = material.userData.facilityRevealRole === 'observer' ? REVEAL_TIMELINE.observerEmerges : REVEAL_TIMELINE.banksStart;
      material.envMapIntensity = (material.userData.facilityRevealRole === 'observer' ? .18 : .085) * ease((elapsed - start) / 1.8);
    }
    reveal = ease((elapsed - REVEAL_TIMELINE.banksStart) / 6.4);
    diagnostics.revealStage = elapsed < REVEAL_TIMELINE.glass ? 'unlit-hall' : elapsed < REVEAL_TIMELINE.observerEmerges ? 'glass-tap' : elapsed < REVEAL_TIMELINE.banksStart ? 'close-observer' : elapsed < REVEAL_TIMELINE.flockStart ? 'banks-opening' : elapsed < REVEAL_TIMELINE.silence ? 'staggered-attention' : elapsed < REVEAL_TIMELINE.observer ? 'silence' : elapsed < REVEAL_TIMELINE.complete ? 'observer-voice' : 'revealed';
    diagnostics.revealSeconds = +elapsed.toFixed(3);
  }
  function reset() {
    running = false; elapsed = idle = birdAccumulator = reveal = 0; lodAccumulator = .5; flockSettled = false;
    lightingActive = true; diagnostics.flockSettled = false; diagnostics.hiddenUpdatesSkipped = 0;
    for (const bird of nearBirds) {
      bird.yaw = bird.pitch = bird.blinks = 0; bird.nextBlink = 5.1; bird.blinkStart = -10;bird.gaze.reset();
    }
    for (const mat of lightMats) mat.emissiveIntensity = 0;
    for (const light of lights) light.intensity = 0;
    applyReveal();
    animateBirds(0, null, true); diagnostics.distantMatrixUploads = 0;
  }
  reset();
  return {
    group, lightGroup, ready: pigeonStatus.state === 'loaded', pigeonStatus, diagnostics, lights,
    createActor(options) { if (!actorFactory) throw new Error('Original pigeon asset is not loaded.'); return actorFactory(options); },
    get revealAmount() { return reveal; }, get revealTime() { return elapsed; },
    startReveal() { running = true; elapsed = 0; flockSettled = false; lightingActive = true; applyReveal(); },
    setLightingActive(value) { lightingActive = Boolean(value); applyReveal(); },
    update(dt, camera) {
      if (!group.visible) { diagnostics.hiddenUpdatesSkipped++; return false; }
      const step = CLAMP(dt, 0, .1);
      if (running) {
        elapsed += step; applyReveal(); animateBirds(step, camera); lodAccumulator += step;
        if(camera && lodAccumulator >= .5) {
          lodAccumulator = 0;
          for(const flock of flocks) {
            if(!flock.lodGeometries) continue;
            const distance = camera.position.distanceTo(flock.center);
            // Hysteresis stops tiny position changes flickering between levels.
            let desired = distance < 8 ? 0 : distance < 16 ? 1 : 2;
            if(desired > flock.lod && distance < (flock.lod === 0 ? 8.5 : 16.5)) desired = flock.lod;
            if(desired < flock.lod && distance > (flock.lod === 1 ? 7.5 : 15.5)) desired = flock.lod;
            if(desired !== flock.lod) { flock.lod = desired; flock.meshes[0].geometry = flock.lodGeometries[desired]; }
          }
          diagnostics.pigeonTriangleBudget = diagnostics.sourceTriangles + flocks.reduce((sum, f) => sum + f.birds.length * (f.meshes[0].geometry.index?.count || f.meshes[0].geometry.attributes.position.count) / 3, 0);
        }
      }
      return running;
    },
    reset,
    revealInstant() { running = true; elapsed = REVEAL_TIMELINE.complete; lightingActive = true; applyReveal(); animateBirds(0, null, true); },
    dispose() {
      group.removeFromParent(); lightGroup.removeFromParent();
      const geoms = new Set(), mats = new Set();
      group.traverse(n => { if (n.geometry) geoms.add(n.geometry); if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => mats.add(m)); });
      geoms.forEach(g => g.dispose()); mats.forEach(m => m.dispose());
    }
  };
}
