import * as THREE from 'room-module-2';

const clamp = THREE.MathUtils.clamp;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
const BLINK = [0, .259259, .740741, 1, .5, 0];

// One deformation of the licensed adult mesh is shared by close actors. Far
// instanced LODs keep the unchanged source topology and do not run this shader.
const uncannyGeometryCache = new WeakMap();
const EYES = [new THREE.Vector3(-.03324,.57377,.17922),new THREE.Vector3(.03818,.57590,.17573)];
function organicMasks(x,y,z) {
  const side=x<0?0:1,c=EYES[side];
  const q=((x-c.x)/.021)**2+((y-c.y)/.031)**2+((z-c.z)/.035)**2;
  const eye=1-smooth((q-.08)/1.28);
  const face=smooth((y-.505)/.045)*(1-smooth((z-.25)/.055))*smooth((z-.085)/.045);
  return [eye,face];
}
function reshapeFace(x,y,z,out) {
  const [eye,face]=organicMasks(x,y,z),c=EYES[x<0?0:1],side=x<0?-1:1;
  // Socket expansion is bounded and asymmetrical like the source. The beak,
  // wings and silhouette remain an adult pigeon, never a replacement creature.
  const dx=x-c.x,dz=z-c.z,turn=eye*.44,cs=Math.cos(turn),sn=Math.sin(turn);
  // Turn the original lateral eye patches slightly forward; the existing
  // pupils become readable from the player's frontal window viewpoint.
  out.set(x+side*(eye*.0105+face*.0018)+(cs-1)*dx-side*sn*dz,
    y+(y-c.y)*eye*.22+face*.0017,
    z+side*sn*dx+(cs-1)*dz+dz*eye*.20+eye*.012-face*.0031);
  return out;
}
export function createUncannyPigeonGeometry(source) {
  if(source.userData?.uncannyPigeon)return source;
  if(uncannyGeometryCache.has(source))return uncannyGeometryCache.get(source);
  const geometry=source.clone(),p=geometry.attributes.position,base=source.attributes.position;
  geometry.userData={...source.userData};
  const mask=new Float32Array(p.count*2),point=new THREE.Vector3(),end=new THREE.Vector3();
  let faceVertices=0,eyeVertices=0,maxDisplacement=0;
  for(let i=0;i<p.count;i++){
    const x=base.getX(i),y=base.getY(i),z=base.getZ(i),m=organicMasks(x,y,z);
    reshapeFace(x,y,z,point);p.setXYZ(i,point.x,point.y,point.z);mask[i*2]=m[0];mask[i*2+1]=m[1];
    if(m[0]>.01)eyeVertices++;if(m[1]>.01)faceVertices++;
    maxDisplacement=Math.max(maxDisplacement,point.distanceTo(end.set(x,y,z)));
  }
  geometry.setAttribute('pigeonOrganic',new THREE.BufferAttribute(mask,2));
  // Re-evaluate the authored blink endpoints through the same deformation so
  // enlarged original eyelids still close over the original eyes.
  for(let k=0;k<(geometry.morphAttributes.position?.length||0);k++){
    const original=source.morphAttributes.position[k],morph=geometry.morphAttributes.position[k];
    for(let i=0;i<p.count;i++){
      const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
      const dx=original.getX(i),dy=original.getY(i),dz=original.getZ(i);
      reshapeFace(geometry.morphTargetsRelative?x+dx:dx,geometry.morphTargetsRelative?y+dy:dy,geometry.morphTargetsRelative?z+dz:dz,end);
      if(geometry.morphTargetsRelative)end.sub(point.fromBufferAttribute(p,i));
      morph.setXYZ(i,end.x,end.y,end.z);
    }
  }
  geometry.computeVertexNormals();
  // Recompute blink normals once, not every animation frame.
  if(geometry.morphAttributes.position?.length){
    geometry.morphAttributes.normal=[];
    for(const morph of geometry.morphAttributes.position){
      const temp=new THREE.BufferGeometry();temp.setIndex(geometry.index);
      const positions=p.clone();for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(morph,i);if(geometry.morphTargetsRelative)point.add(end.fromBufferAttribute(p,i));positions.setXYZ(i,point.x,point.y,point.z);
      }
      temp.setAttribute('position',positions);temp.computeVertexNormals();
      const normals=temp.attributes.normal.clone();
      if(geometry.morphTargetsRelative)for(let i=0;i<normals.count;i++){
        point.fromBufferAttribute(normals,i).sub(end.fromBufferAttribute(geometry.attributes.normal,i));normals.setXYZ(i,point.x,point.y,point.z);
      }
      geometry.morphAttributes.normal.push(normals);temp.dispose();
    }
  }
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  geometry.userData.uncannyPigeon={sourceVertices:p.count,sourceTriangles:(geometry.index?.count||p.count)/3,eyeVertices,faceVertices,maxSourceDisplacement:maxDisplacement,extraTriangles:0,authoredBlinkPreserved:true};
  uncannyGeometryCache.set(source,geometry);return geometry;
}
/** Call on an independently cloned rig/material set. No new draw calls/maps. */
export function applyUncannyPigeonAppearance(rig) {
  const materials=new Set(),stats=[];
  rig.traverse(node=>{
    if(!node.isMesh||!node.geometry?.attributes.position)return;
    node.geometry=createUncannyPigeonGeometry(node.geometry);stats.push(node.geometry.userData.uncannyPigeon);
    for(const material of Array.isArray(node.material)?node.material:[node.material]){
      if(materials.has(material)||material.userData.uncannyPigeon)continue;materials.add(material);
      const previous=material.onBeforeCompile,previousKey=material.customProgramCacheKey?.bind(material);
      const key=previousKey?.()||'';material.userData.uncannyPigeon=true;material.emissiveIntensity=0;
      material.onBeforeCompile=(shader,renderer)=>{
        previous?.call(material,shader,renderer);
        shader.vertexShader='attribute vec2 pigeonOrganic;\nvarying vec4 vPigeonOrganic;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPigeonOrganic=vec4(pigeonOrganic,uv);');
        shader.fragmentShader='varying vec4 vPigeonOrganic;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          float pigeonEye=clamp(vPigeonOrganic.x,0.0,1.0);
          float pigeonFace=clamp(vPigeonOrganic.y,0.0,1.0);
          float pigeonLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          vec3 pigeonDamp=pigeonLuma*vec3(.68,.75,.68);
          diffuseColor.rgb=mix(diffuseColor.rgb,pigeonDamp,.22+pigeonFace*.26);
          diffuseColor.rgb*=mix(.83,1.03,pigeonEye);
          // The authored mesh has a distinct iris UV island. Preserve its dark
          // pupil and photographic texture, with a thin cloudy olive ocular
          // rim. It remains an avian eye, not a white human sclera or glow.
          vec2 pigeonIrisUV=(vPigeonOrganic.zw-vec2(.6108,.7086))/vec2(.0115,.0144);
          float pigeonIrisRadius=length(pigeonIrisUV);
          float pigeonOrb=pigeonEye*(1.0-smoothstep(.94,1.12,pigeonIrisRadius));
          float pigeonPupil=1.0-smoothstep(.22,.35,pigeonIrisRadius);
          float pigeonRim=smoothstep(.64,.84,pigeonIrisRadius);
          vec3 pigeonIris=mix(vec3(.26,.195,.075),vec3(.48,.465,.29),pigeonRim);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.13,.09)+pigeonLuma*.55,pigeonFace*(1.0-pigeonEye)*.34);
          diffuseColor.rgb=mix(diffuseColor.rgb,pigeonIris,pigeonOrb*(1.0-pigeonPupil)*.76);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.003,.004,.003),pigeonPupil*pigeonOrb*.98);
        `);
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(clamp(roughnessFactor,.57,.88),.34,pigeonFace*.78);
          roughnessFactor=mix(roughnessFactor,.035,pigeonEye);
        `);
      };
      material.customProgramCacheKey=()=>key+'|hf60-organic-adult-v2';material.needsUpdate=true;
    }
  });
  return {style:'original adult mesh; altered sockets and damp wax/feather response',meshes:stats.length,materials:materials.size,geometry:stats,extraDrawCalls:0,extraTextures:0,extraLights:0};
}

/** Sample, hold, then catch up quickly: a staring animal rather than a turret. */
export function createPigeonGaze(seed=0) {
  const state={yaw:0,pitch:0,saccades:0};let clock=0,next=.35+seed*.04,goalYaw=0,goalPitch=0;
  return {state,reset(){clock=0;next=.35+seed*.04;goalYaw=goalPitch=state.yaw=state.pitch=state.saccades=0;},update(dt,yaw,pitch){
    if(!(dt>0)||!Number.isFinite(dt))return state;clock+=Math.min(dt,.1);
    if(clock>=next){goalYaw=clamp(yaw,-1.02,1.02);goalPitch=clamp(pitch,-.27,.34);state.saccades++;next=clock+.46+(Math.sin(state.saccades*2.17+seed)+1)*.27;}
    const rate=Math.abs(goalYaw-state.yaw)>.055?18:6;
    state.yaw=THREE.MathUtils.damp(state.yaw,goalYaw,rate,dt);
    state.pitch=THREE.MathUtils.damp(state.pitch,goalPitch,rate,dt);
    return state;
  }};
}

function cloneRig(source) {
  const rig = source.clone(true), oldNodes = [], newNodes = [];
  source.traverse(node => oldNodes.push(node)); rig.traverse(node => newNodes.push(node));
  const nodes = new Map(oldNodes.map((node, index) => [node, newNodes[index]]));
  source.traverse(node => {
    if (!node.isSkinnedMesh) return;
    const copy = nodes.get(node); copy.skeleton = node.skeleton.clone();
    copy.skeleton.bones = node.skeleton.bones.map(bone => nodes.get(bone));
    copy.bindMatrix.copy(node.bindMatrix); copy.bindMatrixInverse.copy(node.bindMatrixInverse);
  });
  return rig;
}

/** Reuses the already loaded licensed GLB; creates no loader or extra request.
 * The source Animation is an idle/right-foot lift, NOT a walking cycle. Its
 * left ankle moves <1mm at adult scale. Walking below articulates its genuine
 * hip/knee/ankle chains with world-space planted feet and analytic two-bone IK.
 */
export function createPigeonActorFactory(gltf) {
  const source = gltf.scene; source.updateMatrixWorld(true);
  const sourceBounds = new THREE.Box3().setFromObject(source);
  const sourceSize = sourceBounds.getSize(new THREE.Vector3());
  const sourceCenter = sourceBounds.getCenter(new THREE.Vector3());
  if (!(sourceSize.y > 0)) throw new Error('The original pigeon has no usable bounds.');

  return function createActor(options = {}) {
    const height = clamp(options.height ?? .31, .25, .38), scale = height / sourceSize.y;
    const group = new THREE.Group(); group.name = options.name || 'adult_pigeon_actor';
    group.position.fromArray(options.position || [0, 0, 0]); group.rotation.y = options.yaw || 0;
    const initialPosition = group.position.clone(), initialYaw = group.rotation.y;
    const rig = cloneRig(source); rig.name = group.name + '_original_rig';
    rig.scale.setScalar(scale); rig.position.set(-sourceCenter.x * scale, -sourceBounds.min.y * scale, -sourceCenter.z * scale);
    group.add(rig);
    const ownMaterials = new Map(), blinkMeshes = [], skeletons = new Set();
    rig.traverse(node => {
      if (!node.isMesh) return;
      const copyMaterial = material => {
        if (!ownMaterials.has(material)) {
          const copy = material.clone(); copy.emissiveIntensity = 0;
          delete copy.userData.facilityRevealRole;
          copy.envMapIntensity = options.environmentIntensity ?? .18;
          // A hall-only darkness shader must never leak into corridor actors.
          copy.onBeforeCompile = THREE.Material.prototype.onBeforeCompile;
          copy.customProgramCacheKey = THREE.Material.prototype.customProgramCacheKey;
          ownMaterials.set(material, copy);
        }
        return ownMaterials.get(material);
      };
      node.material = Array.isArray(node.material) ? node.material.map(copyMaterial) : copyMaterial(node.material);
      node.castShadow = false; node.receiveShadow = true; node.frustumCulled = false;
      if (node.isSkinnedMesh) skeletons.add(node.skeleton);
      if (node.morphTargetInfluences?.length) blinkMeshes.push(node);
    });
    const organicAppearance=applyUncannyPigeonAppearance(rig),gaze=createPigeonGaze(.7);
    const bone = name => rig.getObjectByName(name);
    const root = bone('Chicken_ROOTSHJnt_54');
    const neck = bone('Chicken_Neck_01_02SHJnt_49'), head = bone('Chicken_Neck_01_03SHJnt_48');
    const chest = bone('Chicken_Chest_01_02SHJnt_52');
    const rootPosition = root?.position.clone(), neckRotation = neck?.quaternion.clone();
    const headRotation = head?.quaternion.clone(), chestScale = chest?.scale.clone();
    group.updateMatrixWorld(true);

    const position = new THREE.Vector3(), second = new THREE.Vector3();
    const hipPosition = new THREE.Vector3(), kneePosition = new THREE.Vector3(), anklePosition = new THREE.Vector3();
    const direction = new THREE.Vector3(), pole = new THREE.Vector3(), desiredKnee = new THREE.Vector3(), desiredAnkle = new THREE.Vector3();
    const parentRotation = new THREE.Quaternion(), worldRotation = new THREE.Quaternion(), rotation = new THREE.Quaternion();
    const yawAxis = new THREE.Vector3(), pitchAxis = new THREE.Vector3();
    const rootParentInverse = new THREE.Matrix3(), rootLocalDrop = new THREE.Vector3();
    const groupRotation = group.getWorldQuaternion(new THREE.Quaternion());
    const legs = [
      ['left', 'Chicken_l_Leg_HipSHJnt_19', 'Chicken_l_Leg_KneeSHJnt_18', 'Chicken_l_Leg_AnkleSHJnt_17', 0],
      ['right', 'Chicken_r_Leg_HipSHJnt_39', 'Chicken_r_Leg_KneeSHJnt_38', 'Chicken_r_Leg_AnkleSHJnt_37', .5]
    ].map(([side, hipName, kneeName, ankleName, offset]) => {
      const hip = bone(hipName), knee = bone(kneeName), ankle = bone(ankleName);
      if (!hip || !knee || !ankle) throw new Error('Original pigeon leg rig is missing: ' + side);
      hip.getWorldPosition(hipPosition); knee.getWorldPosition(kneePosition); ankle.getWorldPosition(anklePosition);
      const restPosition = group.worldToLocal(anklePosition.clone());
      const footRotation = ankle.getWorldQuaternion(new THREE.Quaternion());
      return { side, hip, knee, ankle, offset, hipRotation: hip.quaternion.clone(), kneeRotation: knee.quaternion.clone(),
        ankleRotation: ankle.quaternion.clone(), upper: hipPosition.distanceTo(kneePosition), lower: kneePosition.distanceTo(anklePosition),
        restPosition, restRotation: groupRotation.clone().invert().multiply(footRotation),
        position: anklePosition.clone(), rotation: footRotation, start: anklePosition.clone(), end: anklePosition.clone(),
        startRotation: footRotation.clone(), endRotation: footRotation.clone(), swing: false, swingElapsed: 0, swingDuration: .15, swingCycle: -1 };
    });
    let phase = 'idle', goal = null, pendingGoal = null, pendingSpeed = .2, speed = .2, velocity = 0, arrived = false;
    let time = 0, gaitClock = .32, idleYaw = 0, idlePitch = 0, nextBlink = 4.7, blinkStart = -10, blinkCount = 0;
    let gaitActive = false, rootDrop = 0, settleIndex = 0, settleTime = 0, settleOrder = legs;
    const diagnostics = {
      source: 'assets/pigeon.glb / kenchoo / original adult topology and rig; V60 selective facial deformation', heightMeters: height, organicAppearance,
      sourceAnimation: 'Stationary idle and single right-foot lift; not used as a walk cycle.',
      gait: 'Analytic two-bone IK on original hip/knee/ankle chains; planted feet remain fixed in world space during stance.',
      authoredWalkingClip: false, originalBlinkMorph: blinkMeshes.length > 0, phase, steps: 0,
      maxReachExcessMeters: 0, maxStanceFootErrorMeters: 0, feetGroundHeight: group.position.y,
      legLengthsMeters: legs.map(leg => ({ side: leg.side, upper: leg.upper, lower: leg.lower })),
      bounds: 'Conservative original geometry bounds with 4cm head/gait margin; no per-frame vertex scan.'
    };
    const localBounds = new THREE.Box3(
      sourceBounds.min.clone().sub(new THREE.Vector3(sourceCenter.x, sourceBounds.min.y, sourceCenter.z)).multiplyScalar(scale),
      sourceBounds.max.clone().sub(new THREE.Vector3(sourceCenter.x, sourceBounds.min.y, sourceCenter.z)).multiplyScalar(scale)
    );
    localBounds.min.x -= .04; localBounds.max.x += .04; localBounds.min.z -= .02; localBounds.max.z += .02;
    localBounds.max.y += .012;

    function worldRest(leg, out, yaw = group.rotation.y, lead = 0, forward = 0) {
      const x = leg.restPosition.x, z = leg.restPosition.z + lead;
      return out.set(group.position.x + Math.cos(yaw) * x + Math.sin(yaw) * (z + forward),
        group.position.y + leg.restPosition.y,
        group.position.z - Math.sin(yaw) * x + Math.cos(yaw) * (z + forward));
    }
    function setWorldRotation(node, desired) {
      node.parent.getWorldQuaternion(parentRotation).invert();
      node.quaternion.copy(parentRotation).multiply(desired); node.updateWorldMatrix(false, true);
    }
    function solveLeg(leg) {
      leg.hip.getWorldPosition(hipPosition); leg.knee.getWorldPosition(kneePosition); leg.ankle.getWorldPosition(anklePosition);
      direction.copy(leg.position).sub(hipPosition);
      const requested = direction.length(), distance = clamp(requested, Math.abs(leg.upper - leg.lower) + .0001, leg.upper + leg.lower - .0001);
      if (requested - distance > diagnostics.maxReachExcessMeters) {
        diagnostics.maxReachExcessMeters = requested - distance;
        diagnostics.worstReach = { side: leg.side, phase, hip: hipPosition.toArray(), target: leg.position.toArray(), swing: leg.swing };
      }
      direction.normalize(); desiredAnkle.copy(hipPosition).addScaledVector(direction, distance);
      // Preserve the authored knee's backward bend instead of flipping the joint.
      pole.copy(kneePosition).sub(hipPosition); pole.addScaledVector(direction, -pole.dot(direction));
      if (pole.lengthSq() < 1e-10) pole.set(-Math.sin(group.rotation.y), 0, -Math.cos(group.rotation.y));
      pole.normalize();
      const along = (leg.upper * leg.upper - leg.lower * leg.lower + distance * distance) / (2 * distance);
      desiredKnee.copy(hipPosition).addScaledVector(direction, along).addScaledVector(pole, Math.sqrt(Math.max(0, leg.upper * leg.upper - along * along)));
      position.copy(kneePosition).sub(hipPosition).normalize(); second.copy(desiredKnee).sub(hipPosition).normalize();
      leg.hip.getWorldQuaternion(worldRotation); rotation.setFromUnitVectors(position, second).multiply(worldRotation);
      setWorldRotation(leg.hip, rotation);
      leg.knee.getWorldPosition(kneePosition); leg.ankle.getWorldPosition(anklePosition);
      position.copy(anklePosition).sub(kneePosition).normalize(); second.copy(desiredAnkle).sub(kneePosition).normalize();
      leg.knee.getWorldQuaternion(worldRotation); rotation.setFromUnitVectors(position, second).multiply(worldRotation);
      setWorldRotation(leg.knee, rotation); setWorldRotation(leg.ankle, leg.rotation);
      if (!leg.swing) {
        leg.ankle.getWorldPosition(position);
        diagnostics.maxStanceFootErrorMeters = Math.max(diagnostics.maxStanceFootErrorMeters, position.distanceTo(leg.position));
      }
    }
    function beginSwing(leg, duration, period, angularVelocity = 0) {
      leg.swing = true; leg.swingElapsed = 0; leg.swingDuration = Math.max(.065, duration);
      leg.start.copy(leg.position); leg.startRotation.copy(leg.rotation);
      const forward = phase === 'walking' ? velocity * leg.swingDuration : 0;
      const lead = phase === 'walking' ? velocity * period * .3 : 0;
      const yaw = group.rotation.y + angularVelocity * (leg.swingDuration + period * .3);
      worldRest(leg, leg.end, yaw, lead, forward);
      leg.endRotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).multiply(leg.restRotation);
    }
    function advanceSwing(leg, dt) {
      leg.swingElapsed += dt; const u = clamp(leg.swingElapsed / leg.swingDuration, 0, 1);
      leg.position.lerpVectors(leg.start, leg.end, smooth(u));
      leg.position.y += Math.sin(Math.PI * u) * .014 * (height / .31);
      leg.rotation.slerpQuaternions(leg.startRotation, leg.endRotation, smooth(u));
      if (u >= 1) { leg.swing = false; leg.position.copy(leg.end); leg.rotation.copy(leg.endRotation); diagnostics.steps++; }
    }
    function startSettling() {
      goal = null; velocity = 0; phase = 'settling'; settleIndex = 0; settleTime = 0;
      // Put the airborne foot down first, so stopping never lifts both feet.
      settleOrder = [...legs].sort((a, b) => (b.position.y - b.restPosition.y) - (a.position.y - a.restPosition.y));
      for (const leg of legs) leg.swing = false;
    }
    function applyBoneOffset(node, base, yaw, pitch) {
      if (!node || !base) return;
      node.parent.getWorldQuaternion(parentRotation).invert();
      yawAxis.set(0, 1, 0).applyQuaternion(parentRotation).normalize();
      pitchAxis.set(Math.cos(group.rotation.y + idleYaw), 0, -Math.sin(group.rotation.y + idleYaw)).applyQuaternion(parentRotation).normalize();
      node.quaternion.copy(base).premultiply(rotation.setFromAxisAngle(yawAxis, yaw));
      node.quaternion.premultiply(rotation.setFromAxisAngle(pitchAxis, -pitch)); node.updateWorldMatrix(false, false);
    }
    function reset() {
      group.position.copy(initialPosition); group.rotation.y = initialYaw; group.visible = true;
      phase = 'idle'; goal = pendingGoal = null; arrived = false; velocity = time = idleYaw = idlePitch = rootDrop = 0;
      gaitClock = .32; gaitActive = false; nextBlink = 4.7; blinkStart = -10; blinkCount = 0;gaze.reset();
      if (root) root.position.copy(rootPosition);
      if (neck) neck.quaternion.copy(neckRotation); if (head) head.quaternion.copy(headRotation); if (chest) chest.scale.copy(chestScale);
      for (const leg of legs) { leg.hip.quaternion.copy(leg.hipRotation); leg.knee.quaternion.copy(leg.kneeRotation); leg.ankle.quaternion.copy(leg.ankleRotation); leg.swing = false; leg.swingCycle = -1; }
      for (const mesh of blinkMeshes) mesh.morphTargetInfluences[0] = 0;
      group.updateMatrixWorld(true);
      for (const leg of legs) { leg.ankle.getWorldPosition(leg.position); leg.ankle.getWorldQuaternion(leg.rotation); }
      diagnostics.phase = phase; diagnostics.steps = diagnostics.maxReachExcessMeters = diagnostics.maxStanceFootErrorMeters = 0;
    }
    return {
      group, diagnostics, collisionRadius: .23 * height / .31,
      get moving() { return phase !== 'idle'; }, get arrived() { return arrived && phase === 'idle'; },
      walkTo(destination, settings = {}) {
        const continuing = phase === 'walking' || phase === 'turning';
        const next = destination?.isVector3 ? destination.clone() : new THREE.Vector3().fromArray(destination);
        if (![next.x, next.y, next.z].every(Number.isFinite)) throw new Error('Pigeon walk destination must be finite.');
        const nextHeading = Math.atan2(next.x - group.position.x, next.z - group.position.z);
        if (continuing && Math.abs(wrap(nextHeading - group.rotation.y)) > .18) {
          // Finish the current step before changing direction. An old swing
          // landing must not become a stretched support foot in the next turn.
          pendingGoal = next; pendingSpeed = clamp(settings.speed ?? .2, .08, .32);
          arrived = false; startSettling(); return;
        }
        pendingGoal = null;
        goal = next; speed = clamp(settings.speed ?? .2, .08, .32); arrived = false;
        const heading = Math.atan2(goal.x - group.position.x, goal.z - group.position.z);
        phase = Math.abs(wrap(heading - group.rotation.y)) > .12 ? 'turning' : 'walking';
        gaitActive = true;
        if (!continuing) {
          velocity = 0; gaitClock = .32;
          for (const leg of legs) { leg.swing = false; leg.swingCycle = -1; }
        }
        diagnostics.phase = phase;
      },
      stop() { pendingGoal = null; arrived = false; if (phase !== 'idle' && phase !== 'settling') startSettling(); },
      reset,
      update(dt, camera) {
        if (!group.visible || !(dt > 0) || !Number.isFinite(dt)) return;
        dt = Math.min(dt, .06); time += dt;
        let angularVelocity = 0;
        if ((phase === 'turning' || phase === 'walking') && goal) {
          const dx = goal.x - group.position.x, dz = goal.z - group.position.z, distance = Math.hypot(dx, dz);
          if (distance < .004) { group.position.copy(goal); arrived = true; startSettling(); }
          else {
            const heading = Math.atan2(dx, dz), turn = clamp(wrap(heading - group.rotation.y), -1.35 * dt, 1.35 * dt);
            group.rotation.y += turn; angularVelocity = turn / dt;
            if (phase === 'turning' && Math.abs(wrap(heading - group.rotation.y)) < .06) phase = 'walking';
            if (phase === 'walking') {
              velocity = THREE.MathUtils.damp(velocity, Math.min(speed, Math.max(.04, distance * 2)), 7, dt);
              const travel = Math.min(distance, velocity * dt);
              group.position.x += dx / distance * travel; group.position.z += dz / distance * travel;
              group.position.y = THREE.MathUtils.damp(group.position.y, goal.y, 8, dt);
            }
          }
        }
        if (phase === 'turning' || phase === 'walking') {
          const period = phase === 'walking' ? .082 / Math.max(.14, speed) : .5;
          gaitClock += dt / period;
          for (const leg of legs) {
            const cycleNumber = Math.floor(gaitClock + leg.offset), cycle = (gaitClock + leg.offset) % 1;
            if (cycle >= .6 && !leg.swing && leg.swingCycle !== cycleNumber) {
              beginSwing(leg, (1 - cycle) * period, period, angularVelocity); leg.swingCycle = cycleNumber;
            }
            if (leg.swing) advanceSwing(leg, dt);
          }
        } else if (phase === 'settling') {
          const leg = settleOrder[settleIndex];
          if (leg) {
            if (settleTime === 0) {
              beginSwing(leg, .2, .4); worldRest(leg, leg.end);
              leg.endRotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, group.rotation.y).multiply(leg.restRotation);
            }
            settleTime += dt; advanceSwing(leg, dt);
            if (!leg.swing) { settleIndex++; settleTime = 0; }
          } else if (pendingGoal) {
            goal = pendingGoal; pendingGoal = null; speed = pendingSpeed; velocity = 0; gaitClock = .32; phase = 'turning';
            for (const nextLeg of legs) { nextLeg.swing = false; nextLeg.swingCycle = -1; }
          } else phase = 'idle';
        }
        rootDrop = THREE.MathUtils.damp(rootDrop, phase === 'idle' ? 0 : .008 * height / .31, 10, dt);
        if (root) {
          root.parent.updateWorldMatrix(true, false);
          rootParentInverse.setFromMatrix4(root.parent.matrixWorld).invert();
          rootLocalDrop.set(0, -rootDrop, 0).applyMatrix3(rootParentInverse);
          root.position.copy(rootPosition).add(rootLocalDrop);
        }
        if (neck) neck.quaternion.copy(neckRotation); if (head) head.quaternion.copy(headRotation);
        if (chest) { chest.scale.copy(chestScale); const breath = Math.sin(time * 1.63) * .005; chest.scale.x *= 1 + breath; chest.scale.z *= 1 + breath; }
        for (const leg of legs) { leg.hip.quaternion.copy(leg.hipRotation); leg.knee.quaternion.copy(leg.kneeRotation); leg.ankle.quaternion.copy(leg.ankleRotation); }
        group.updateMatrixWorld(true);
        if (gaitActive) for (const leg of legs) solveLeg(leg);
        if (head) head.getWorldPosition(position); else group.getWorldPosition(position).addScaledVector(THREE.Object3D.DEFAULT_UP, height * .9);
        if (phase === 'idle' && camera) camera.getWorldPosition(second);
        else second.set(position.x + Math.sin(group.rotation.y), position.y + .025, position.z + Math.cos(group.rotation.y));
        second.sub(position);
        const wantedYaw = clamp(wrap(Math.atan2(second.x, second.z) - group.rotation.y), -1.02, 1.02);
        const wantedPitch = clamp(Math.atan2(second.y, Math.hypot(second.x, second.z)), -.24, .3) + Math.sin(time * .43) * .009;
        const stare=gaze.update(dt,wantedYaw,wantedPitch);
        idleYaw=stare.yaw+Math.sin(time*.71)*.005;idlePitch=stare.pitch+Math.sin(time*.43)*.004;diagnostics.saccades=stare.saccades;
        const bob = phase === 'walking' ? Math.sin(gaitClock * Math.PI * 4) * .018 : 0;
        applyBoneOffset(neck, neckRotation, idleYaw * .7, idlePitch * .65 + bob);
        applyBoneOffset(head, headRotation, idleYaw * .3, idlePitch * .35 - bob * .6);
        if (time >= nextBlink) { blinkStart = time; blinkCount++; nextBlink = time + 5.4 + (Math.sin(blinkCount * 2.37) + 1) * 1.3; }
        const blinkFrame = (time - blinkStart) * 24, frame = Math.floor(blinkFrame);
        const blink = blinkFrame >= 0 && blinkFrame < 5 ? THREE.MathUtils.lerp(BLINK[frame], BLINK[frame + 1], blinkFrame - frame) : 0;
        for (const mesh of blinkMeshes) mesh.morphTargetInfluences[0] = blink;
        rig.updateMatrixWorld(true); diagnostics.phase = phase; diagnostics.feetGroundHeight = group.position.y;
        diagnostics.blinkAmount = blink; diagnostics.yawRadians = idleYaw; diagnostics.pitchRadians = idlePitch;
      },
      getBounds(target = new THREE.Box3()) { group.updateWorldMatrix(true, false); return target.copy(localBounds).applyMatrix4(group.matrixWorld); },
      dispose() { group.removeFromParent(); ownMaterials.forEach(material => material.dispose()); skeletons.forEach(skeleton => skeleton.dispose()); }
    };
  };
}
