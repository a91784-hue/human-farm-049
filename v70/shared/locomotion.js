// Kinematic vertical capsule, implemented as a swept XZ circle plus a vertical
// interval. Existing 2D blockers remain full-height; minY/maxY are optional.
// No renderer, physics dependency, per-mesh raycasts or camera effects.
export const LOCOMOTION_DEFAULTS=Object.freeze({radius:.22,height:1.65,walkSpeed:1.25,sprintSpeed:2.3,
  acceleration:5.2,deceleration:7.8,gravity:9.81,maxFallSpeed:8,stepHeight:.22,groundSnap:.24,
  skin:.001,maxFrameTime:.25,maxSubstep:1/60,maxTravelStep:.04});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite;
const readPosition=p=>Array.isArray(p)?{x:p[0],y:p[1],z:p[2]}:{x:p?.x,y:p?.y,z:p?.z};
const enabled=c=>c&&!c.disabled&&c.enabled!==false&&!c.trigger;
const isCircle=c=>finite(c.radius)&&finite(c.x)&&finite(c.z);
const bounds=c=>isCircle(c)?{minX:c.x-c.radius,maxX:c.x+c.radius,minZ:c.z-c.radius,maxZ:c.z+c.radius}:c;
const verticalOverlap=(c,y,height,skin)=>y+height>(finite(c.minY)?c.minY:-Infinity)+skin&&y<(finite(c.maxY)?c.maxY:Infinity)-skin;
function overlap(c,x,z,r){
  if(isCircle(c))return (x-c.x)**2+(z-c.z)**2<(r+c.radius)**2-1e-12;
  const qx=clamp(x,c.minX,c.maxX),qz=clamp(z,c.minZ,c.maxZ);return(x-qx)**2+(z-qz)**2<r*r-1e-12;
}
function rayCircle(x,z,dx,dz,cx,cz,r){
  const ox=x-cx,oz=z-cz,a=dx*dx+dz*dz,b=2*(ox*dx+oz*dz),c=ox*ox+oz*oz-r*r;
  if(a<1e-16)return null;const d=b*b-4*a*c;if(d<0)return null;
  const t=(-b-Math.sqrt(d))/(2*a);if(t< -1e-8||t>1)return null;
  const hit=clamp(t,0,1),nx=(x+dx*hit-cx)/r,nz=(z+dz*hit-cz)/r;
  return dx*nx+dz*nz< -1e-10?{t:hit,nx,nz}:null;
}
function sweep(c,x,z,dx,dz,r){
  if(isCircle(c))return rayCircle(x,z,dx,dz,c.x,c.z,r+c.radius);
  if(Math.max(x,x+dx)<c.minX-r||Math.min(x,x+dx)>c.maxX+r||Math.max(z,z+dz)<c.minZ-r||Math.min(z,z+dz)>c.maxZ+r)return null;
  let best=null;
  const add=hit=>{if(hit&&hit.t>=-1e-8&&hit.t<=1&&(!best||hit.t<best.t))best=hit;};
  if(dx>1e-12){const t=(c.minX-r-x)/dx,at=z+dz*t;if(at>=c.minZ&&at<=c.maxZ)add({t,nx:-1,nz:0});}
  else if(dx< -1e-12){const t=(c.maxX+r-x)/dx,at=z+dz*t;if(at>=c.minZ&&at<=c.maxZ)add({t,nx:1,nz:0});}
  if(dz>1e-12){const t=(c.minZ-r-z)/dz,at=x+dx*t;if(at>=c.minX&&at<=c.maxX)add({t,nx:0,nz:-1});}
  else if(dz< -1e-12){const t=(c.maxZ+r-z)/dz,at=x+dx*t;if(at>=c.minX&&at<=c.maxX)add({t,nx:0,nz:1});}
  for(const [cx,sx]of[[c.minX,-1],[c.maxX,1]])for(const[cz,sz]of[[c.minZ,-1],[c.maxZ,1]]){
    const hit=rayCircle(x,z,dx,dz,cx,cz,r);
    if(hit&&(x+dx*hit.t-cx)*sx>=-1e-8&&(z+dz*hit.t-cz)*sz>=-1e-8)add(hit);
  }
  return best;
}

/**
 * Position is always FEET, never the animated camera eye. Call reset(feet) after
 * checkpoints, teleports or cinematic restoration. update() may receive the last
 * returned feet position, or omit position and use its internal position.
 *
 * The collider/floor-zone arrays are live: later pushes, mutated door bounds and
 * disabled flags are read on each update. Circle actor blockers are supported as
 * {x,z,radius,minY,maxY}. Optional actor colliders must describe solid bodies,
 * not visual meshes or birds. height defaults to1.65m, eye stays a host concern.
 *
 * Return object and position/velocity are reused; copy them before retaining a
 * history sample. Inactive updates stop momentum and do not advance gravity.
 */
export function createLocomotion(options={}){
  const cfg={...LOCOMOTION_DEFAULTS,...options};
  if(!(cfg.radius>0&&cfg.height>cfg.radius*2&&cfg.maxSubstep>0&&cfg.maxTravelStep>0))throw Error('Invalid capsule dimensions or step budget');
  let colliders=options.colliders||[],zones=options.floorZones||null,ready=false,grounded=false;
  const p={x:0,y:0,z:0},v={x:0,y:0,z:0},lastSafe={x:0,y:0,z:0},history=new WeakMap();
  let currentBodies=colliders,blocked=false,blockingCollider=null,trapped=false;
  const diagnostics={radius:cfg.radius,height:cfg.height,physicsEngine:false,substeps:0,sweepTests:0,contacts:0,stepUps:0,doorRecoveries:0,
    droppedTime:0,blocked:false,trapped:false,lastBlocker:null,grounded:false,speed:0};
  const result={position:p,velocity:v,grounded:false,moving:false,speed:0,distance:0,verticalDistance:0,blocked:false,blockingCollider:null,trapped:false,diagnostics};
  function floorContains(x,z){
    const list=typeof zones==='function'?zones():zones;if(!list)return true;
    const contains=(px,pz)=>list.some(a=>!a.disabled&&px>=a.minX-1e-7&&px<=a.maxX+1e-7&&pz>=a.minZ-1e-7&&pz<=a.maxZ+1e-7);
    // Union sampling permits joined narrow landings/catwalks without treating
    // their shared seam as a wall, while keeping the body away from open edges.
    return contains(x,z)&&contains(x-cfg.radius,z)&&contains(x+cfg.radius,z)&&contains(x,z-cfg.radius)&&contains(x,z+cfg.radius);
  }
  function floorAt(x,z){
    if(!floorContains(x,z))return null;
    let y;
    if(typeof options.getFloorHeight==='function')y=options.getFloorHeight(x,z);
    else{const list=typeof zones==='function'?zones():zones;y=list?list.filter(a=>!a.disabled&&x>=a.minX&&x<=a.maxX&&z>=a.minZ&&z<=a.maxZ).reduce((h,a)=>Math.max(h,finite(a.y)?a.y:0),-Infinity):0;}
    return finite(y)?y:null;
  }
  function canStep(c){return grounded&&c.stepable!==false&&finite(c.maxY)&&c.maxY>p.y+cfg.skin&&c.maxY-p.y<=cfg.stepHeight+1e-6;}
  function supportAt(x,z){
    let y=floorAt(x,z);if(y===null)return null;
    for(const c of currentBodies)if(enabled(c)&&finite(c.maxY)&&(canStep(c)||c.maxY<=p.y+cfg.skin)&&overlap(c,x,z,cfg.radius-cfg.skin))y=Math.max(y,c.maxY);
    return y;
  }
  function fitAt(x,y,z,ignore=null){
    if(!floorContains(x,z)||options.canOccupy&&!options.canOccupy(x,z,y))return false;
    return !currentBodies.some(c=>c!==ignore&&enabled(c)&&verticalOverlap(c,y,cfg.height,cfg.skin)&&overlap(c,x,z,cfg.radius-cfg.skin));
  }
  function remember(){
    for(const c of currentBodies)if(c&&typeof c==='object'&&!overlap(c,p.x,p.z,cfg.radius+cfg.skin)){
      const memory=history.get(c)||{};memory.x=p.x;memory.z=p.z;history.set(c,memory);
    }
    if(fitAt(p.x,p.y,p.z)){lastSafe.x=p.x;lastSafe.y=p.y;lastSafe.z=p.z;}
  }
  function projectVelocity(nx,nz){const into=v.x*nx+v.z*nz;if(into<0){v.x-=into*nx;v.z-=into*nz;}}
  function recoverOverlap(){
    // A closing door may become solid around the capsule. Prefer the remembered
    // side from before overlap; never resolve by pushing through its opposite side.
    for(let pass=0;pass<4;pass++){
      const c=currentBodies.find(b=>enabled(b)&&!canStep(b)&&verticalOverlap(b,p.y,cfg.height,cfg.skin)&&overlap(b,p.x,p.z,cfg.radius));
      if(!c)return true;
      blocked=true;blockingCollider=c.id||null;const b=bounds(c),r=cfg.radius+cfg.skin,memory=history.get(c),choices=[];
      const add=(x,z,nx,nz,preferred=false)=>choices.push({x,z,nx,nz,preferred,distance:Math.hypot(x-p.x,z-p.z)});
      if(isCircle(c)){
        let nx=p.x-c.x,nz=p.z-c.z,len=Math.hypot(nx,nz);
        if(len<1e-6){nx=(memory?.x??lastSafe.x)-c.x;nz=(memory?.z??lastSafe.z)-c.z;len=Math.hypot(nx,nz);}
        if(len<1e-6){nx=1;nz=0;len=1;}nx/=len;nz/=len;add(c.x+nx*(r+c.radius),c.z+nz*(r+c.radius),nx,nz,true);
      }else{
        const qx=clamp(p.x,b.minX,b.maxX),qz=clamp(p.z,b.minZ,b.maxZ),dx=p.x-qx,dz=p.z-qz,length=Math.hypot(dx,dz);
        if(length>1e-8)add(qx+dx/length*r,qz+dz/length*r,dx/length,dz/length);
        add(b.minX-r,p.z,-1,0,!!memory&&memory.x<=b.minX-cfg.radius);
        add(b.maxX+r,p.z,1,0,!!memory&&memory.x>=b.maxX+cfg.radius);
        add(p.x,b.minZ-r,0,-1,!!memory&&memory.z<=b.minZ-cfg.radius);
        add(p.x,b.maxZ+r,0,1,!!memory&&memory.z>=b.maxZ+cfg.radius);
      }
      choices.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||a.distance-b.distance);
      const candidate=choices.find(q=>{const floor=floorAt(q.x,q.z);return floor!==null&&floor-p.y<=cfg.stepHeight&&fitAt(q.x,p.y,q.z);});
      if(!candidate){
        if(fitAt(lastSafe.x,lastSafe.y,lastSafe.z)){p.x=lastSafe.x;p.y=lastSafe.y;p.z=lastSafe.z;}
        v.x=v.y=v.z=0;trapped=true;return false;
      }
      p.x=candidate.x;p.z=candidate.z;projectVelocity(candidate.nx,candidate.nz);diagnostics.doorRecoveries++;
    }
    trapped=!fitAt(p.x,p.y,p.z);if(trapped)v.x=v.y=v.z=0;return !trapped;
  }
  function validFloorMove(x,z){
    const floor=supportAt(x,z);if(floor===null||floor-p.y>cfg.stepHeight+1e-6)return null;
    const y=grounded?Math.max(p.y,floor):p.y;
    return fitAt(x,y,z)?{x,z,floor}:null;
  }
  function moveHorizontal(dx,dz){
    let x=p.x,z=p.z,leftX=dx,leftZ=dz;
    for(let contact=0;contact<4&&Math.hypot(leftX,leftZ)>1e-7;contact++){
      let best=null;
      for(const c of currentBodies){
        if(!enabled(c)||canStep(c)||!verticalOverlap(c,p.y,cfg.height,cfg.skin))continue;
        diagnostics.sweepTests++;const hit=sweep(c,x,z,leftX,leftZ,cfg.radius+cfg.skin);
        if(hit&&(!best||hit.t<best.t))best={...hit,c};
      }
      if(!best){x+=leftX;z+=leftZ;break;}
      const t=clamp(best.t,0,1);x+=leftX*t;z+=leftZ*t;leftX*=1-t;leftZ*=1-t;
      const into=leftX*best.nx+leftZ*best.nz;if(into<0){leftX-=into*best.nx;leftZ-=into*best.nz;}
      projectVelocity(best.nx,best.nz);blocked=true;blockingCollider=best.c.id||null;diagnostics.contacts++;
    }
    let candidate=validFloorMove(x,z);
    if(!candidate){
      blocked=true;
      const alongX=validFloorMove(x,p.z),alongZ=validFloorMove(p.x,z);
      if(alongX&&alongZ)candidate=Math.abs(x-p.x)>Math.abs(z-p.z)?alongX:alongZ;else candidate=alongX||alongZ;
      if(!candidate){v.x=v.z=0;return 0;}
      if(candidate.x===p.x)v.x=0;if(candidate.z===p.z)v.z=0;
    }
    const distance=Math.hypot(candidate.x-p.x,candidate.z-p.z);p.x=candidate.x;p.z=candidate.z;
    if(grounded&&candidate.floor>p.y+1e-7){p.y=candidate.floor;diagnostics.stepUps++;}
    return distance;
  }
  function verticalStep(dt){
    const floor=supportAt(p.x,p.z);
    if(floor!==null&&grounded&&p.y-floor<=cfg.groundSnap&&floor-p.y<=cfg.stepHeight){p.y=floor;v.y=0;return;}
    grounded=false;v.y=Math.max(-cfg.maxFallSpeed,v.y-cfg.gravity*dt);const next=p.y+v.y*dt;
    if(floor!==null&&next<=floor&&p.y>=floor-cfg.stepHeight){p.y=floor;v.y=0;grounded=true;}else p.y=next;
  }
  function syncResult(distance=0,verticalDistance=0){
    const speed=Math.hypot(v.x,v.z);Object.assign(result,{grounded,moving:distance>1e-5,speed,distance,verticalDistance,blocked,blockingCollider,trapped});
    Object.assign(diagnostics,{grounded,speed,blocked,trapped,lastBlocker:blockingCollider});return result;
  }
  function reset(position){
    const q=readPosition(position);if(![q.x,q.y,q.z].every(finite))throw Error('Locomotion reset requires a finite feet position');
    Object.assign(p,q);v.x=v.y=v.z=0;ready=true;blocked=trapped=false;blockingCollider=null;
    const floor=floorAt(p.x,p.z);grounded=floor!==null&&Math.abs(p.y-floor)<=cfg.groundSnap;if(grounded)p.y=floor;
    Object.assign(lastSafe,p);remember();return syncResult();
  }
  return {position:p,velocity:v,diagnostics,config:cfg,reset,
    stop(){v.x=v.y=v.z=0;return syncResult();},
    setColliders(value){colliders=value||[];currentBodies=colliders;},setFloorZones(value){zones=value;},
    get grounded(){return grounded;},
    update(dt,{forward=0,right=0,yaw=0,sprint=false,position=null,active=true,actorColliders=null}={}){
      const extra=actorColliders||options.getActorColliders?.()||[];
      currentBodies=extra.length?[...colliders,...extra]:colliders;
      if(position){const q=readPosition(position);if(![q.x,q.y,q.z].every(finite))throw Error('Locomotion input requires a finite feet position');
        if(!ready||Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)>.001)reset(q);
      }
      if(!ready)throw Error('Call reset(feet) or supply position before moving');
      blocked=trapped=false;blockingCollider=null;
      if(!active||!finite(dt)||dt<=0){v.x=v.y=v.z=0;return syncResult();}
      const elapsed=Math.min(dt,cfg.maxFrameTime);diagnostics.droppedTime+=Math.max(0,dt-elapsed);
      if(!recoverOverlap())return syncResult();
      const f=clamp(finite(forward)?forward:0,-1,1),r=clamp(finite(right)?right:0,-1,1),angle=finite(yaw)?yaw:0,length=Math.max(1,Math.hypot(f,r));
      const speed=sprint?cfg.sprintSpeed:cfg.walkSpeed,desiredX=(-Math.sin(angle)*f+Math.cos(angle)*r)*speed/length,desiredZ=(-Math.cos(angle)*f-Math.sin(angle)*r)*speed/length;
      const steps=Math.max(1,Math.ceil(elapsed/cfg.maxSubstep),Math.ceil(speed*elapsed/cfg.maxTravelStep)),h=elapsed/steps;
      let distance=0;const originalY=p.y;
      for(let i=0;i<steps;i++){
        diagnostics.substeps++;const changeX=desiredX-v.x,changeZ=desiredZ-v.z,change=Math.hypot(changeX,changeZ);
        const braking=Math.hypot(desiredX,desiredZ)<.001||v.x*desiredX+v.z*desiredZ<0;
        const amount=(braking?cfg.deceleration:cfg.acceleration)*(grounded?1:.3)*h;
        if(change>0){const blend=Math.min(1,amount/change);v.x+=changeX*blend;v.z+=changeZ*blend;}
        distance+=moveHorizontal(v.x*h,v.z*h);verticalStep(h);remember();
      }
      return syncResult(distance,p.y-originalY);
    },
  };
}
