import * as THREE from 'room-module-2';
import {CONTAINMENT_ZONE,isContainmentVisible} from './threat.js';

// A localized infrared-style scan footprint and a camera indicator. This adds
// zero lights/shadow passes; the floor mask omits the real shield's shadow.
export function createContainmentVisual({scene,parent=scene,cameraRig=null}={}){
  if(!parent)throw new Error('Containment visual requires a scene or parent.');
  const root=new THREE.Group();root.name='containment_visible_scan';parent.add(root);
  const positions=[],colors=[],indices=[],b=CONTAINMENT_ZONE,nx=24,nz=72;
  const dx=(b.maxX-b.minX)/nx,dz=(b.maxZ-b.minZ)/nz;
  for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
    const x=b.minX+(ix+.5)*dx,z=b.minZ+(iz+.5)*dz;
    // Test the same standing eye ray as gameplay. The obstruction's real
    // depth-tested surface plus this mask keep light out of its safe shadow.
    if(!isContainmentVisible([x,1.47,z]))continue;
    const edge=Math.min((x-b.minX)/.22,(b.maxX-x)/.22,(z-b.minZ)/.4,(b.maxZ-z)/.4,1);
    const strength=.35+.65*Math.max(0,edge),i=positions.length/3;
    for(const [xx,zz]of [[x-dx/2,z-dz/2],[x+dx/2,z-dz/2],[x+dx/2,z+dz/2],[x-dx/2,z+dz/2]]){
      positions.push(xx,-.103,zz);colors.push(strength,.12*strength,.075*strength);
    }
    indices.push(i,i+2,i+1,i,i+3,i+2);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeBoundingSphere();
  const material=new THREE.MeshBasicMaterial({name:'containment_floor_signal',vertexColors:true,transparent:true,opacity:.1,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});
  const floor=new THREE.Mesh(geometry,material);floor.name='visible_detection_footprint';floor.castShadow=floor.receiveShadow=false;floor.renderOrder=2;root.add(floor);
  const ledGeometry=new THREE.SphereGeometry(.025,8,4),ledMaterial=new THREE.MeshBasicMaterial({name:'containment_camera_status',color:'#b96d2c',toneMapped:false});
  const led=new THREE.Mesh(ledGeometry,ledMaterial);led.name='containment_camera_status';led.position.set(.077,.047,.259);led.visible=false;
  if(cameraRig)cameraRig.add(led);
  const baseQuaternion=cameraRig?.quaternion.clone(),turn=new THREE.Quaternion(),axis=new THREE.Vector3(0,1,0);
  const diagnostics={extraLights:0,shadowPasses:0,drawCalls:cameraRig?2:1,footprintTriangles:indices.length/3,
    footprintCells:indices.length/6,updates:0,hidden:true,shieldShadowMasked:true};
  let disposed=false;
  const smooth=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
  function reset(){root.visible=false;led.visible=false;if(cameraRig&&baseQuaternion){cameraRig.quaternion.copy(baseQuaternion);cameraRig.updateMatrix();}diagnostics.hidden=true;}
  reset();
  return {root,floor,indicator:led,diagnostics,
    update(state){
      if(disposed)return;
      const active=!!state?.active&&!state.failed;
      if(!active){if(!diagnostics.hidden)reset();return;}
      diagnostics.hidden=false;diagnostics.updates++;root.visible=!!state.beamActive;led.visible=!!cameraRig;
      const time=state.elapsed||0,t=state.phaseTime||0;
      material.opacity=.075+(state.exposure||0)*.08+Math.sin(time*3.4)*.008;
      ledMaterial.color.set(state.beamActive?'#da4e2c':state.sensorPhase==='arming'?'#b98b39':'#3f6850');
      if(cameraRig&&baseQuaternion){
        let angle=0;
        if(state.sensorPhase==='arming')angle=1.25*(1-smooth((t-(state.graceSeconds-.65))/.65));
        else if(state.sensorPhase==='turned-away')angle=1.25*smooth(t/.6)*(1-smooth((t-2.35)/.65));
        turn.setFromAxisAngle(axis,angle);cameraRig.quaternion.copy(baseQuaternion).multiply(turn);cameraRig.updateMatrix();
      }
    },reset,
    dispose(){if(disposed)return;reset();disposed=true;root.removeFromParent();led.removeFromParent();geometry.dispose();material.dispose();ledGeometry.dispose();ledMaterial.dispose();}
  };
}
