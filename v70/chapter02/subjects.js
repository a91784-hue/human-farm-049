import * as THREE from 'room-module-2';
import {createSubject} from '../shared/captive.js?v=20261209.70';

const STEP=1/8;
const clamp=THREE.MathUtils.clamp;
const ease=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
const wrapped=value=>Math.atan2(Math.sin(value),Math.cos(value));
export const CORRIDOR_SUBJECT_PLACEMENTS=Object.freeze({
  wall047:Object.freeze([.72,-.13,-7.10]),
  slit048:Object.freeze([-1.30,-.13,-4.15]),
  distant:Object.freeze([-.72,-.13,-13.45]),
});
export const SUBJECT048_APERTURE=Object.freeze({x:-1.055,centerY:1.42,centerZ:-4.15,width:.54,height:.22,minZ:-4.42,maxZ:-3.88,minY:1.31,maxY:1.53});
const valid=position=>Array.isArray(position)&&position.length===3&&position.every(Number.isFinite);
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[2]-q[2]);
function looking(position,direction,target,cos=.94){
  if(!valid(direction))return false;
  const x=target[0]-position[0],y=target[1]-position[1],z=target[2]-position[2],length=Math.hypot(x,y,z),dl=Math.hypot(...direction);
  return length>.01&&dl>.1&&(x*direction[0]+y*direction[1]+z*direction[2])/(length*dl)>cos;
}

// Check the actual doorway tunnel, rather than using only distance to its sign.
// A near oblique player can see the shutter while the opaque leaf still hides
// the face. Pending E waits for a readable angle and never gates the route.
export function has048Sightline(position){
  if(!valid(position)||position[0]<=-.92)return false;
  const target=[CORRIDOR_SUBJECT_PLACEMENTS.slit048[0]+.10,1.455,-4.15],aperture=SUBJECT048_APERTURE;
  for(const x of[-.931,-1.10,-1.24]){
    const t=(x-position[0])/(target[0]-position[0]);if(t<=0||t>=1)continue;
    const y=position[1]+(target[1]-position[1])*t,z=position[2]+(target[2]-position[2])*t;
    if(y<aperture.minY+.012||y>aperture.maxY-.012||z<aperture.minZ+.015||z>aperture.maxZ-.015)return false;
  }
  return true;
}

/** Optional encounters. No progression keys or exit prerequisites. */
export function createCorridorSubjectState(){
  const fired=new Set();let clock=0,accumulator=0,requested048=false,wallTurn=-1,wallYaw=Math.PI/2;
  let doorPhase='hidden',doorStart=0,withdrawStart=0,farPhase='hidden',lookTime=0,ticks=0;
  const visual={wall047:{visible:true,yaw:Math.PI/2},door048:{open:false,visible:false,withdraw:0,aperture:SUBJECT048_APERTURE},distant:{visible:false}};
  function emit(name,events){if(!fired.has(name)){fired.add(name);events.push(name);}}
  function reset(){clock=accumulator=doorStart=withdrawStart=lookTime=ticks=0;requested048=false;wallTurn=-1;wallYaw=Math.PI/2;doorPhase=farPhase='hidden';fired.clear();visual.wall047.yaw=Math.PI/2;visual.wall047.visible=true;Object.assign(visual.door048,{open:false,visible:false,withdraw:0});visual.distant.visible=false;}
  return{
    visual,reset,interact(target){if(target==='door048')requested048=true;},
    get diagnostics(){return{clock,ticks,animationHz:8,wallTurned:wallTurn>=0,doorPhase,farPhase,events:[...fired]};},
    update(dt,input={}){
      const events=[];if(!input.active||!Number.isFinite(dt)||dt<=0||!valid(input.position))return events;
      accumulator+=Math.min(dt,.25);if(accumulator+1e-8<STEP)return events;
      const step=STEP;accumulator=Math.min(accumulator-STEP,STEP);clock+=step;ticks++;
      const p=input.position,direction=input.direction,doorDistance=distance(p,CORRIDOR_SUBJECT_PLACEMENTS.slit048);
      if(looking(p,direction,[.72,1.40,-7.10],.92)&&distance(p,CORRIDOR_SUBJECT_PLACEMENTS.wall047)<4.8)emit('subject-047-discovered',events);
      if(wallTurn<0&&p[2]<-7.85){wallTurn=clock;const angle=Math.atan2(p[0]-.72,p[2]+7.10);wallYaw=Math.PI/2+wrapped(angle-Math.PI/2);emit('subject-047-turned',events);}
      if(wallTurn>=0)visual.wall047.yaw=THREE.MathUtils.lerp(Math.PI/2,wallYaw,ease((clock-wallTurn)/2.4));
      const watchedDoor=looking(p,direction,[-1.05,1.42,-4.15],.90);
      if(doorPhase==='hidden'&&watchedDoor&&has048Sightline(p)&&(((requested048||input.door048Checked)&&doorDistance<2.2)||doorDistance<1.85)){
        doorPhase='speaking';doorStart=clock;visual.door048.open=visual.door048.visible=true;emit('subject-048-appeared',events);
      }
      if(doorPhase!=='hidden'||doorDistance>2.8)requested048=false;
      if(doorPhase==='speaking'){
        const age=clock-doorStart;
        if(doorDistance>4.8){doorPhase='withdrawing';withdrawStart=clock;emit('subject-048-interrupted',events);}
        else{
          for(const [at,name]of[[.35,'subject-048-help-1'],[2.7,'subject-048-help-2'],[5.8,'subject-048-help-3']])if(age>=at)emit(name,events);
          if(age>=8.8){doorPhase='withdrawing';withdrawStart=clock;}
        }
      }
      if(doorPhase==='withdrawing'){
        visual.door048.withdraw=ease((clock-withdrawStart)/.75);
        if(clock-withdrawStart>=.8){doorPhase='gone';visual.door048.open=visual.door048.visible=false;emit('subject-048-withdrawn',events);}
      }
      if(farPhase==='hidden'&&p[2]<-5.8&&p[2]>-12.5){farPhase='waiting';visual.distant.visible=true;emit('subject-distant-appeared',events);}
      if(farPhase==='waiting'){
        const seen=looking(p,direction,[-.72,1.43,-13.45],.975)&&distance(p,CORRIDOR_SUBJECT_PLACEMENTS.distant)<8.5;
        lookTime=seen?lookTime+step:0;
        if(lookTime>=.375){farPhase='awaiting-dark';emit('subject-distant-observed',events);}
      }
      // An actual host-controlled light interruption is required. A look alone
      // never pops the adult out of a fully illuminated corridor.
      if(farPhase==='awaiting-dark'&&input.lightsOut===true){farPhase='gone';visual.distant.visible=false;emit('subject-distant-vanished',events);}
      return events;
    }
  };
}

export function createCorridorSubjects(scene,{createSubjectFactory=createSubject}={}){
  const group=new THREE.Group();group.name='chapter02_captive_encounters';scene?.add(group);
  const state=createCorridorSubjectState();
  const wall=createSubjectFactory(THREE,{id:'047',variant:0,position:[...CORRIDOR_SUBJECT_PLACEMENTS.wall047],rotation:Math.PI/2,pose:'standing'});
  const slit=createSubjectFactory(THREE,{id:'048',variant:3,position:[...CORRIDOR_SUBJECT_PLACEMENTS.slit048],rotation:Math.PI/2,pose:'standing'});
  const far=createSubjectFactory(THREE,{id:'046',variant:3,position:[...CORRIDOR_SUBJECT_PLACEMENTS.distant],rotation:0,pose:'standing'});
  for(const subject of[wall,slit,far]){group.add(subject.group);subject.group.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;}});}
  const view=new THREE.Vector3();let lastTick=0,disposed=false;
  // Solid adult bodies only. 048 is behind a locked physical wall/door and
  // therefore must not add a second, invisible corridor blocker.
  const solidSubjects=[wall,far],bodyPositions=[new THREE.Vector3(),new THREE.Vector3()];
  const bodyColliders=solidSubjects.map((subject,index)=>({
    id:'corridor-subject-'+(index===0?'047':'046'),x:0,z:0,radius:.22,minY:-.13,maxY:1.57,stepable:false,disabled:true,
  }));
  function getColliders(){
    for(let i=0;i<solidSubjects.length;i++){
      const subject=solidSubjects[i],body=bodyColliders[i],point=bodyPositions[i];
      subject.group.getWorldPosition(point);body.x=point.x;body.z=point.z;body.minY=point.y;
      body.maxY=point.y+Math.max(1.65,subject.diagnostics?.headHeight||1.70);
      let visible=!disposed;for(let parent=subject.group;visible&&parent;parent=parent.parent)visible=parent.visible!==false;
      body.disabled=!visible;
    }
    return bodyColliders;
  }

  const diagnostics={animationHz:8,actors:3,additionalLights:0,shadowedActors:0,blocksProgress:false,solidAdultBodies:2,actorCollisionRadius:.22,slitUsesRealAperture:true,actorSources:[wall.diagnostics,slit.diagnostics,far.diagnostics]};
  function sync(){const v=state.visual;wall.group.visible=v.wall047.visible;wall.group.rotation.y=v.wall047.yaw;slit.group.visible=v.door048.visible;slit.group.position.x=CORRIDOR_SUBJECT_PLACEMENTS.slit048[0]-.35*v.door048.withdraw;far.group.visible=v.distant.visible;}
  function reset(){state.reset();lastTick=0;for(const subject of[wall,slit,far])subject.setTime(0);group.visible=false;sync();getColliders();}
  reset();
  return{root:group,group,state,diagnostics,visualOverrides:state.visual,reset,getColliders,get colliders(){return getColliders();},
    interact(target){state.interact(target);},
    update(dt,input={}){
      if(typeof dt==='object'){input=dt;dt=input.dt;}
      if(disposed)return[];group.visible=!!input.active;
      const camera=input.camera,position=input.position||(camera?.position?.toArray());
      let direction=input.direction;if(!direction&&camera?.getWorldDirection){camera.getWorldDirection(view);direction=view.toArray();}
      const events=state.update(dt,{...input,position,direction});const d=state.diagnostics;
      if(d.ticks!==lastTick){lastTick=d.ticks;sync();for(const subject of[wall,slit,far])if(subject.group.visible)subject.setTime(d.clock);}
      Object.assign(diagnostics,{ticks:d.ticks,doorPhase:d.doorPhase,farPhase:d.farPhase});getColliders();return events;
    },
    dispose(){if(disposed)return;disposed=true;for(const body of bodyColliders)body.disabled=true;for(const subject of[wall,slit,far])subject.dispose();group.removeFromParent();},
  };
}
