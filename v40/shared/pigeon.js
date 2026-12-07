import * as THREE from 'room-module-2';

const clamp = THREE.MathUtils.clamp;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
const BLINK = [0, .259259, .740741, 1, .5, 0];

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
    let time = 0, gaitClock = .32, idleYaw = 0, idlePitch = 0, nextBlink = 2.4, blinkStart = -10, blinkCount = 0;
    let gaitActive = false, rootDrop = 0, settleIndex = 0, settleTime = 0, settleOrder = legs;
    const diagnostics = {
      source: 'assets/pigeon.glb / kenchoo / original adult geometry and rig', heightMeters: height,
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
      gaitClock = .32; gaitActive = false; nextBlink = 2.4; blinkStart = -10; blinkCount = 0;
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
        const wantedYaw = clamp(wrap(Math.atan2(second.x, second.z) - group.rotation.y), -.82, .82) + Math.sin(time * .71) * .013;
        const wantedPitch = clamp(Math.atan2(second.y, Math.hypot(second.x, second.z)), -.24, .3) + Math.sin(time * .43) * .009;
        idleYaw = THREE.MathUtils.damp(idleYaw, wantedYaw, 4.6, dt); idlePitch = THREE.MathUtils.damp(idlePitch, wantedPitch, 4.6, dt);
        const bob = phase === 'walking' ? Math.sin(gaitClock * Math.PI * 4) * .018 : 0;
        applyBoneOffset(neck, neckRotation, idleYaw * .7, idlePitch * .65 + bob);
        applyBoneOffset(head, headRotation, idleYaw * .3, idlePitch * .35 - bob * .6);
        if (time >= nextBlink) { blinkStart = time; blinkCount++; nextBlink = time + 3.9 + (Math.sin(blinkCount * 2.37) + 1) * .9; }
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
