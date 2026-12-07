import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('../tools/node-import-map.mjs',import.meta.url);
const {createHorrorCameraMotion}=await import('../v35/shared/camera.js');
function fixture(){const camera={fov:56,position:{y:1.6},rotation:{set(...v){this.value=v;}},updateProjectionMatrix(){}};return {camera,motion:createHorrorCameraMotion(camera)};}
test('focus pulse is smooth, bounded to1.2degrees and returns to base after1.4s',()=>{
  const {camera,motion}=fixture();assert.equal(motion.focusPulse({degrees:20,duration:1.4}),true);let minimum=56;
  for(let i=0;i<28;i++){motion.update(.05,{yaw:0,pitch:0,eyeY:1.6});minimum=Math.min(minimum,camera.fov);}
  assert.ok(minimum>=54.8-1e-9);assert.ok(minimum<55);assert.ok(Math.abs(camera.fov-56)<1e-9);assert.equal(motion.describe().focusPulseActive,false);
});
test('breathing and reduced-motion settings suppress sway and focus pulse',()=>{
  const {camera,motion}=fixture();motion.setBreathing(false);assert.equal(motion.focusPulse(),false);motion.update(.1,{yaw:1,pitch:.2,eyeY:1.6});assert.deepEqual(camera.rotation.value,[.2,1,0,'YXZ']);
  motion.setBreathing(true);motion.focusPulse();motion.update(.1,{yaw:0,pitch:0});assert.ok(camera.fov<56);motion.setReducedMotion(true);motion.update(.1,{yaw:0,pitch:0});assert.equal(camera.fov,56);assert.equal(motion.focusPulse(),false);
});
