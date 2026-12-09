import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocomotion} from '../v70/shared/locomotion.js';
register('../tools/node-import-map.mjs',import.meta.url);
const THREE=await import('room-module-2');
const {createCorridorSubjects}=await import('../v70/chapter02/subjects.js');
const factory=(_,{id,position,rotation})=>{const group=new THREE.Group();group.name='subject_'+id;group.position.fromArray(position);group.rotation.y=rotation;return{group,diagnostics:{id,headHeight:1.7},setTime(){},dispose(){group.removeFromParent();}};};
const make=()=>createCorridorSubjects(new THREE.Scene(),{createSubjectFactory:factory});
const update=(subjects,input={})=>subjects.update(.125,{active:true,position:[0,1.47,-8],direction:[0,0,1],...input});

test('V70 corridor exposes two stable live adult circles, never a duplicate 048 wall blocker',()=>{
 const subjects=make(),list=subjects.getColliders(),first=list[0],second=list[1];assert.equal(list.length,2);assert.ok(list.every(c=>c.disabled));
 update(subjects,{position:[0,1.47,-1]});assert.equal(first.disabled,false);assert.equal(second.disabled,true);assert.equal(first.radius,.22);assert.equal(first.stepable,false);
 update(subjects);assert.equal(second.disabled,false);assert.equal(subjects.colliders,list);assert.equal(subjects.getColliders(),list);assert.equal(list[0],first);assert.equal(list[1],second);assert.equal(list.some(c=>c.id.includes('048')),false);
 subjects.group.position.set(2,.3,1);subjects.group.getObjectByName('subject_047').position.x=.5;subjects.getColliders();assert.equal(first.x,2.5);assert.equal(first.z,-6.10);assert.ok(Math.abs(first.minY-.17)<1e-8);assert.ok(Math.abs(first.maxY-1.87)<1e-8);
 subjects.dispose();assert.ok(subjects.getColliders().every(c=>c.disabled));
});

test('V70 invisible, departed or other-chapter adults immediately stop colliding',()=>{
 const subjects=make(),list=subjects.getColliders();update(subjects);assert.ok(list.every(c=>!c.disabled));
 subjects.group.visible=false;assert.ok(subjects.getColliders().every(c=>c.disabled));
 update(subjects,{active:false});assert.ok(list.every(c=>c.disabled));
 const target=new THREE.Vector3(-.72,1.43,-13.45).sub(new THREE.Vector3(0,1.47,-8)).normalize().toArray();
 for(let i=0;i<4;i++)update(subjects,{direction:target});assert.equal(list[1].disabled,false);
 const events=update(subjects,{direction:target,lightsOut:true});assert.ok(events.includes('subject-distant-vanished'));assert.equal(list[1].disabled,true);assert.equal(list[0].disabled,false);
 subjects.reset();assert.ok(subjects.getColliders().every(c=>c.disabled));subjects.dispose();
});

test('V70 actual locomotion stops at visible 047 but central corridor remains traversable',()=>{
 const subjects=make();update(subjects);const c=createLocomotion({floorZones:[{minX:-1.1,maxX:1.1,minZ:-15.2,maxZ:0,y:-.13}],getActorColliders:subjects.getColliders});
 c.reset([.72,-.13,-6]);for(let i=0;i<180;i++)c.update(1/60,{forward:1});assert.ok(c.position.z>=-6.661);assert.ok(Math.hypot(c.position.x-.72,c.position.z+7.1)>=.439);assert.equal(c.diagnostics.lastBlocker,'corridor-subject-047');
 c.reset([0,-.13,-6]);for(let i=0;i<420;i++)c.update(1/60,{forward:1});assert.ok(c.position.z<-14.2,'body blockers do not gate the control-room approach');assert.equal(c.diagnostics.trapped,false);
 update(subjects,{active:false});c.reset([.72,-.13,-6]);for(let i=0;i<120;i++)c.update(1/60,{forward:1});assert.ok(c.position.z<-7.8,'hidden actors leave no invisible wall');subjects.dispose();
});
