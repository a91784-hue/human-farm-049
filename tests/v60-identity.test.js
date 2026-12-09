import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createIdentityInspection,identityPoseAt,IDENTITY_DURATION,IDENTITY_LINES,IDENTITY_ANCHOR}=await import('../v60/shared/identity.js');

function fixture(){
  const scene=new THREE.Scene(),poses=[],lines=[],finishes=[];
  const inspection=createIdentityInspection(scene,{onPose:pose=>poses.push(pose),onLine:line=>lines.push(line),onFinish:result=>finishes.push(result)});
  return {scene,inspection,poses,lines,finishes};
}

test('049 identity shot shows uniform then anatomical-left ear without adding render passes or a progression lock',async()=>{
  const f=fixture(),i=f.inspection;
  assert.deepEqual(i.anchor.toArray(),IDENTITY_ANCHOR);assert.equal(i.actor.group.visible,false);
  assert.equal(i.diagnostics.renderTargets,0);assert.equal(i.diagnostics.newLights,0);assert.equal(i.diagnostics.collisionBodies,0);
  const lights=[];i.group.traverse(object=>{if(object.isLight)lights.push(object);});assert.equal(lights.length,0);
  const models=JSON.parse(await readFile(new URL('../v60/chapter01/models.json',import.meta.url),'utf8'));
  const actor=i.actor.group.position;
  assert.ok(models.every(model=>!model.collider||actor.x<model.collider.minX-.18||actor.x>model.collider.maxX+.18||actor.z<model.collider.minZ-.18||actor.z>model.collider.maxZ+.18),'own subject stands on existing clear floor');
  const uniform=identityPoseAt(1),tag=identityPoseAt(6),recognition=identityPoseAt(10);
  assert.equal(uniform.id,'uniform');assert.equal(tag.id,'left-ear-tag');assert.equal(recognition.id,'recognition');
  assert.ok(tag.position[2]<actor.z,'camera moves to world -Z, the left of a subject facing +X');
  assert.ok(tag.fov<uniform.fov);assert.ok(tag.target[1]>uniform.target[1]);
  for(let t=0;t<=IDENTITY_DURATION;t+=.1){const pose=identityPoseAt(t);assert.ok([...pose.position,...pose.target,pose.fov].every(Number.isFinite));assert.ok(pose.position[1]>.9,'mirror viewpoint stays above the kitchenette counter');}
  i.dispose();assert.equal(f.scene.children.length,0);
});

test('identity inspection emits four understandable lines once, pauses cleanly and completes within 11.4 seconds',()=>{
  const f=fixture(),i=f.inspection;assert.equal(i.begin(),true);assert.equal(i.begin(),false);
  for(let n=0;n<25;n++)i.update(.1);
  assert.equal(f.lines.length,1);const elapsed=i.elapsed,poses=f.poses.length;
  i.setPaused(true);for(let n=0;n<100;n++)i.update(.1);
  assert.equal(i.elapsed,elapsed);assert.equal(f.poses.length,poses);assert.equal(f.lines.length,1);
  i.setPaused(false);for(let n=0;n<100;n++)i.update(.1);
  assert.deepEqual(f.lines.map(line=>line.id),IDENTITY_LINES.map(line=>line.id));
  assert.deepEqual(f.lines.map(line=>line.text),['이 옷은 뭐야?','내 귀에… 뭐가 달려 있어.','049번?','여기서 나가야 해.']);
  assert.equal(i.active,false);assert.equal(i.actor.group.visible,false);assert.equal(i.seen,true);
  assert.equal(f.finishes.length,1);assert.equal(f.finishes[0].reason,'completed');assert.ok(Math.abs(i.elapsed-IDENTITY_DURATION)<1e-6);
  const finalPoseCount=f.poses.length;for(let n=0;n<100;n++)i.update(.1);assert.equal(f.poses.length,finalPoseCount);i.dispose();
});

test('E-close, chapter changes and disposal cancel later identity cues; optional inspection remains repeatable',()=>{
  const f=fixture(),i=f.inspection;i.begin();i.update(.1);assert.equal(i.end('closed'),true);
  for(let n=0;n<200;n++)i.update(.1);assert.equal(f.lines.length,0);assert.equal(f.finishes.length,1);
  assert.equal(i.begin(),true);i.setActive(false);assert.equal(i.active,false);assert.equal(i.group.visible,false);
  assert.equal(f.finishes[1].reason,'chapter-change');assert.equal(i.begin(),false);
  i.setActive(true);assert.equal(i.begin(),true);i.reset();assert.equal(i.seen,false);assert.equal(i.elapsed,0);
  assert.equal(i.begin(),true);i.dispose();assert.equal(f.finishes.at(-1).reason,'disposed');
  assert.equal(i.begin(),false);assert.equal(f.scene.children.length,0);
});
