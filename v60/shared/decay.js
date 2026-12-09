import * as THREE from 'room-module-2';

// One small shared, authored surface field. Existing albedo/normal/PBR maps stay
// intact; no decal meshes, extra render passes, lights or per-frame work.
// Broad soft dark seepage dominates; pale abrasion is deliberately restrained.
let field;
const applied=new WeakSet();
function hash(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);}
function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,a=u*u*(3-2*u),b=v*v*(3-2*v);return (hash(ix,iy)*(1-a)+hash(ix+1,iy)*a)*(1-b)+(hash(ix,iy+1)*(1-a)+hash(ix+1,iy+1)*a)*b;}
function surfaceField(){
  if(field)return field;const n=256,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,i=(y*n+x)*4;
    const patches=noise(u*4,v*4)*.76+noise(u*12,v*12)*.19+noise(u*41,v*41)*.05;
    const seep=noise(u*16,v*1.3)*.65+noise(u*37,v*3.5)*.2+patches*.15;
    const pits=noise(u*112,v*112);
    data[i]=Math.round(patches*255);data[i+1]=Math.round(seep*255);data[i+2]=Math.round(pits*255);data[i+3]=255;
  }
  field=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);field.name='shared_damp_oxidation_field_256';field.wrapS=field.wrapT=THREE.RepeatWrapping;field.magFilter=THREE.LinearFilter;field.minFilter=THREE.LinearMipmapLinearFilter;field.generateMipmaps=true;field.needsUpdate=true;return field;
}
export function applyDecayMaterial(material,{strength=1,kind='concrete',scale=1}={}){
  if(!material?.isMeshStandardMaterial||applied.has(material))return material;
  if(material.emissiveIntensity>0&&material.emissive?.getHex()>0)return material;
  applied.add(material);
  const rust=kind==='metal'?1:kind==='cloth'?-.7:kind==='generic'?-.25:0;
  const prior=material.onBeforeCompile,priorKey=material.customProgramCacheKey.bind(material)();
  material.userData.hfDecay={kind,strength,scale,textureBytes:256*256*4,animated:false};
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer);
    shader.uniforms.hfDecayMap={value:surfaceField()};shader.uniforms.hfDecayAmount={value:strength};shader.uniforms.hfDecayRust={value:rust};shader.uniforms.hfDecayScale={value:scale};
    shader.vertexShader='varying vec3 hfDecayPosition; varying vec3 hfDecayNormal;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 hfDecayWorld = vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        hfDecayWorld = instanceMatrix * hfDecayWorld;
      #endif
      hfDecayPosition = (modelMatrix * hfDecayWorld).xyz;
      hfDecayNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader='uniform sampler2D hfDecayMap; uniform float hfDecayAmount; uniform float hfDecayRust; uniform float hfDecayScale; varying vec3 hfDecayPosition; varying vec3 hfDecayNormal;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 hfN = abs(normalize(hfDecayNormal));
      vec2 hfUV = hfN.y > 0.65 ? hfDecayPosition.xz : hfN.x > hfN.z ? hfDecayPosition.zy : hfDecayPosition.xy;
      vec3 hfD = texture2D(hfDecayMap,hfUV * 0.31 * hfDecayScale).rgb;
      float hfMould = smoothstep(0.28,0.86,hfD.r) * hfDecayAmount;
      float hfRunoff = smoothstep(0.34,0.88,hfD.g) * (1.0-hfN.y*0.55) * hfDecayAmount;
      float hfWear = smoothstep(0.68,0.85,hfD.b) * hfDecayAmount;
      vec3 hfStain = hfDecayRust > 0.5 ? vec3(0.19,0.075,0.031) : hfDecayRust < -0.5 ? vec3(0.19,0.165,0.115) : vec3(0.105,0.128,0.083);
      diffuseColor.rgb *= 1.0 - min(0.62,hfMould*0.38+hfRunoff*0.25);
      diffuseColor.rgb = mix(diffuseColor.rgb,min(diffuseColor.rgb,hfStain),hfRunoff*0.24+hfMould*0.12);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.33,0.315,0.245),hfWear*(hfDecayRust > 0.5 ? 0.06 : 0.03));`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor,0.96,hfMould*0.56);
      roughnessFactor = mix(roughnessFactor,max(0.36,roughnessFactor*0.64),hfRunoff*0.25);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor *= 1.0-hfMould*0.74;`);
  };
  material.customProgramCacheKey=()=>priorKey+'|hf60-decay-2';material.needsUpdate=true;return material;
}
export function applyDecayToRoot(root,{strength=.8,clone=true,skipBirds=true}={}){
  const replacements=new Map();let changed=0;
  root?.traverse(object=>{
    if(!object.isMesh||object.isSkinnedMesh)return;
    let cursor=object,bird=false;while(cursor){if(/pigeon|bird|flock|observer_adult/i.test(cursor.name||''))bird=true;cursor=cursor.parent;}
    if(skipBirds&&bird)return;
    const adapt=source=>{
      if(!source?.isMeshStandardMaterial||source.transparent||applied.has(source))return source;
      if(replacements.has(source))return replacements.get(source);
      const name=(source.name+' '+object.name).toLowerCase();if(/screen|display|lens|glass|diffuser|emissive|led/.test(name))return source;
      const result=clone?source.clone():source;
      const kind=/metal|steel|iron|desk|frame|pipe|door/.test(name)?'metal':/cloth|fabric|sheet|bed|mattress|curtain|cushion/.test(name)?'cloth':'generic';
      result.roughness=Math.max(result.roughness,.72);result.envMapIntensity=Math.min(result.envMapIntensity??1,.34);
      result.color?.multiply(new THREE.Color(kind==='metal'?'#93917d':kind==='cloth'?'#9a9981':'#a7a492'));
      applyDecayMaterial(result,{strength,kind});replacements.set(source,result);changed++;return result;
    };
    object.material=Array.isArray(object.material)?object.material.map(adapt):adapt(object.material);
  });return {materials:changed,sharedTextureBytes:256*256*4,extraDrawCalls:0};
}
