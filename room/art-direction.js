import * as THREE from 'room-module-2';

// Existing scanned/PBR images remain the source. Only the desk derivatives are
// reduced to 256px; cloth micro-normal/roughness are separate 128px data maps.
export function createRoomFinishes(maps, anisotropy=4) {
  function reduced(source, size=256) {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const context=canvas.getContext('2d');
    if(!context)throw new Error('표면 재질을 준비하지 못했습니다.');
    context.drawImage(source.image,0,0,size,size);
    const t=new THREE.CanvasTexture(canvas);t.colorSpace=source.colorSpace;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(4,4);
    t.anisotropy=anisotropy;t.name='desk_derived_'+source.uuid;return t;
  }
  const n=128,normal=new Uint8Array(n*n*4),rough=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4,phaseX=x*Math.PI/4,phaseY=y*Math.PI/4;
    const dx=.15*Math.cos(phaseX)*(.7+.3*Math.sin(phaseY));
    const dy=.15*Math.cos(phaseY)*(.7+.3*Math.sin(phaseX));
    const length=Math.hypot(dx,dy,1);
    normal[i]=Math.round((-.5*dx/length+.5)*255);normal[i+1]=Math.round((-.5*dy/length+.5)*255);
    normal[i+2]=Math.round((.5/length+.5)*255);normal[i+3]=255;
    const value=Math.round(230+8*Math.sin(phaseX)*Math.sin(phaseY));
    rough[i]=rough[i+1]=rough[i+2]=value;rough[i+3]=255;
  }
  const data=(bytes,name)=>{const t=new THREE.DataTexture(bytes,n,n,THREE.RGBAFormat);t.name=name;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.generateMipmaps=true;t.repeat.set(18,18);t.anisotropy=anisotropy;t.needsUpdate=true;return t;};
  return {wood:reduced(maps.wood_floor_diffuse),woodNormal:reduced(maps.wood_floor_nor_gl),
    woodRough:reduced(maps.wood_floor_rough),clothNormal:data(normal,'fine_woven_normal'),clothRough:data(rough,'fine_woven_roughness')};
}
export function minimumRoughness(material, minimum) {
  const prior=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){prior.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, '+minimum.toFixed(3)+');');};
  material.customProgramCacheKey=()=> 'room-roughness-'+minimum;material.needsUpdate=true;
  return material;
}
function neutralMap(material,saturation=.08) {
  // Preserve source image luminance, markings and normal/ARM maps while allowing
  // the requested muted palette; do not paint over or replace authored detail.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      '#ifdef USE_MAP\nvec4 sampledDiffuseColor = texture2D(map, vMapUv);\n'+
      'sampledDiffuseColor.rgb = mix(vec3(dot(sampledDiffuseColor.rgb, vec3(0.2126,0.7152,0.0722))), sampledDiffuseColor.rgb, '+saturation.toFixed(3)+');\n'+
      'diffuseColor *= sampledDiffuseColor;\n#endif');
  };
  material.customProgramCacheKey=()=> 'room-neutral-map-'+saturation;material.needsUpdate=true;
}
export function styleRoomModel(id,source,finishes) {
  const adapted=new Map();
  source.traverse(object=>{
    if(!object.isMesh)return;
    const wasArray=Array.isArray(object.material),original=wasArray?object.material:[object.material];
    const styled=original.map(material=>{
      const role=id==='bed'?(/Comforter|Cover/.test(object.name)?'olive':/Pillow/.test(object.name)?'pillow':'sheet'):'shared';
      const key=material.uuid+':'+role;if(adapted.has(key))return adapted.get(key);
      const m=material.clone();adapted.set(key,m);
      if(id==='desk'&&m.name==='Table1'){
        m.color.set('#806950');m.map=finishes.wood;m.normalMap=finishes.woodNormal;
        m.normalScale.set(.13,.13);m.roughnessMap=finishes.woodRough;m.roughness=.95;m.metalness=0;
        m.envMapIntensity=.25;minimumRoughness(m,.68);
      }
      if(id==='lamp'&&m.name==='desk_lamp_arm_01'){
        m.color.set('#55595a');m.roughness=.88;m.metalness=.28;m.envMapIntensity=.25;m.emissive?.set(0);neutralMap(m,.03);
      }
      if(id==='lamp'&&m.name==='desk_lamp_arm_01_light'){
        m.color.set('#eee3cc');m.emissive?.set('#ffddb0');m.emissiveIntensity=.8;
      }
      if(id==='bed'&&m.name==='Nordli_Fabrics'){
        m.color.set(role==='olive'?'#81866d':role==='pillow'?'#b3b0a6':'#989a94');
        m.roughness=1;m.envMapIntensity=.18;neutralMap(m,.06);
      }
      if(id==='bed'&&m.name==='Nordli_Frame'){m.color.set('#807567');m.envMapIntensity=.2;neutralMap(m,.18);}
      if(id==='chair'){
        m.color.set(m.metalness>.4?'#505456':'#363a3b');m.roughness=Math.max(m.roughness,.72);m.envMapIntensity=.25;
      }
      if(id==='fridge'&&/FridgeBody|FridgeDoors/.test(m.name)){
        m.color.set('#a6aaa5');m.roughness=.84;m.envMapIntensity=.2;neutralMap(m,.04);
      }
      if(id==='discarded-clothes'){m.color.set('#95968a');m.roughness=1;m.envMapIntensity=.14;neutralMap(m,.12);}
      if(id.startsWith('slipper')){m.color.set('#777a72');m.roughness=.96;m.metalness=0;m.envMapIntensity=.18;}
      return m;
    });
    object.material=wasArray?styled:styled[0];
  });
}
