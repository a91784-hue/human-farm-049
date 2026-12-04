import * as THREE from 'room-module-2';

// Uses milaink's authored, licensed curtain mesh. No procedural replacement.
// The opening is a reversible transform approximation, not a cloth simulation.
export function createCurtainController(loadedGroup,scene,finishes){
  const left=loadedGroup,right=loadedGroup.clone(true);
  right.name='curtain-right';scene.add(right);
  const sourceBounds=new THREE.Box3().setFromObject(left);
  const sourceSize=sourceBounds.getSize(new THREE.Vector3());
  const height=1.70,scale=height/sourceSize.y;
  const halfWidth=sourceSize.x*scale,railHalf=halfWidth;
  for(const panel of [left,right]){
    // Close the gap between the two halves while keeping real fold geometry.
    panel.position.set(0,.55,5.60);panel.scale.setScalar(scale);
    panel.traverse(o=>{if(!o.isMesh)return;
      const materials=Array.isArray(o.material)?o.material:[o.material];
      const adapted=materials.map(m=>{const copy=m.clone();copy.color.set('#aaa398');copy.roughness=1;copy.metalness=0;copy.envMapIntensity=.18;copy.side=THREE.DoubleSide;if(finishes){copy.normalMap=finishes.clothNormal;copy.normalScale.set(.28,.28);copy.roughnessMap=finishes.clothRough;}return copy;});
      o.material=Array.isArray(o.material)?adapted:adapted[0];
    });
  }
  let amount=0,target=0;
  const place=()=>{
    const gather=1-.68*amount,center=railHalf-halfWidth*gather/2;
    left.position.x=-center;right.position.x=center;
    left.scale.x=scale*gather;right.scale.x=-scale*gather;
  };
  place();
  return{left,right,get amount(){return amount;},get open(){return target===1;},get moving(){return amount!==target;},
    toggle(){target=1-target;const button=globalThis.document?.getElementById('curtain');if(button)button.textContent=target?'커튼 닫기':'커튼 열기';},
    update(dt){if(amount===target)return false;amount=THREE.MathUtils.damp(amount,target,3.5,Math.max(0,dt));if(Math.abs(amount-target)<.0001)amount=target;place();return true;}
  };
}
