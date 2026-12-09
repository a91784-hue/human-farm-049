import { Vector2 } from 'room-module-2';
import { createRoomPipeline } from '../../src/room-module-7.js';

export const FILM_DEFAULTS=Object.freeze({enabled:true,saturation:.74,contrast:1.055,vignette:.18,grain:.007,lens:.03});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export const QUALITY_PRESETS=Object.freeze({
  high:Object.freeze({width:1920,height:1080,maxPixels:1920*1080,maxDpr:1,cachedShadows:true,aoDefault:false}),
  medium:Object.freeze({width:1280,height:720,maxPixels:1280*720,maxDpr:1,cachedShadows:true,aoDefault:false}),
  low:Object.freeze({width:960,height:540,maxPixels:960*540,maxDpr:1,cachedShadows:false,aoDefault:false})
});
// Explicit player-selected pixel budgets; this helper never silently changes quality.
export function getRenderQualityPolicy(quality='high',width=1920,height=1080,dpr=1){
  const name=Object.hasOwn(QUALITY_PRESETS,quality)?quality:'high',preset=QUALITY_PRESETS[name];
  const finiteDimension=value=>Number.isFinite(Number(value))?Math.max(1,Number(value)):1;
  const w=finiteDimension(width),h=finiteDimension(height),pixelRatio=Math.min(preset.maxDpr,Math.max(.1,Number(dpr)||1),Math.sqrt(preset.maxPixels/(w*h)));
  return {...preset,quality:name,pixelRatio,renderWidth:Math.max(1,Math.floor(w*pixelRatio)),renderHeight:Math.max(1,Math.floor(h*pixelRatio)),adaptive:false};
}

/** Shared Chapter 01/02 pipeline. Film response is fused into OutputPass: no new target or draw. */
export function createGamePipeline(renderer,scene,camera,{ao=false,film={}}={}){
  const base=createRoomPipeline(renderer,scene,camera,null),output=base.passes[2];
  const config={...FILM_DEFAULTS,...film};let aoWanted=!!ao,time=0;
  const uniforms={filmEnabled:{value:config.enabled?1:0},filmSaturation:{value:config.saturation},filmContrast:{value:config.contrast},filmVignette:{value:config.vignette},filmGrain:{value:config.grain},filmLens:{value:config.lens},filmTime:{value:0},filmResolution:{value:new Vector2(1,1)}};
  Object.assign(output.uniforms,uniforms);
  const declarations=`
uniform float filmEnabled,filmSaturation,filmContrast,filmVignette,filmGrain,filmLens,filmTime;
uniform vec2 filmResolution;
// Mild radial barrel lens, fixed in time; no camera motion or extra sample.
// A constant guard scale keeps source UVs inside the rendered scene.
vec2 filmLensUV(vec2 uv){
  float amount=clamp(filmLens,0.,.08);
  if(amount<=0.)return uv;
  float aspect=max(filmResolution.x,1.)/max(filmResolution.y,1.);
  vec2 p=(uv-.5)*2.;
  p.x*=aspect;
  float radius2=dot(p,p)/(aspect*aspect+1.);
  p*=(1.+amount*radius2)/(1.+amount);
  p.x/=aspect;
  vec2 halfTexel=.5/max(filmResolution,vec2(1.));
  return clamp(p*.5+.5,halfTexel,1.-halfTexel);
}
float grainHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
`;
  const treatment=`
if(filmEnabled>.5){
  vec3 c=gl_FragColor.rgb;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,filmSaturation);
  c=(c-.5)*filmContrast+.5;
  c+=vec3(-.003,0.,.003)*(1.-smoothstep(.12,.8,l));
  vec2 edge=(vUv-.5)*vec2(1.,.86);
  c*=1.-filmVignette*smoothstep(.11,.46,dot(edge,edge));
  float g=grainHash(floor(vUv*filmResolution)+mod(floor(filmTime*18.),127.))-.5;
  c+=g*filmGrain*(.35+.65*sqrt(max(l,0.)));
  gl_FragColor.rgb=clamp(c,0.,1.);
}
`;
  output.material.fragmentShader=output.material.fragmentShader.replace('void main()',declarations+'\nvoid main()').replace(/texture2D\(\s*tDiffuse\s*,\s*vUv\s*\)/,'texture2D( tDiffuse, filmLensUV(vUv) )').replace(/}\s*$/,treatment+'\n}');
  output.material.needsUpdate=true;output.name='toneMappingAndFilm';
  base.passes[0].name='scene';base.passes[1].name='ambientOcclusion';base.passes[3].name='edgeAntialias';
  base.ao.blendIntensity=.23;base.ao.updateGtaoMaterial({radius:.15,thickness:.25,samples:8});base.ao.updatePdMaterial({samples:8,radius:3});base.ao.enabled=aoWanted;
  const oldResize=base.resize.bind(base),oldRender=base.render.bind(base),oldDescribe=base.describe.bind(base),oldRefresh=base.refreshExclusions.bind(base);
  base.resize=function(w,h,dpr,mode){const description=oldResize(w,h,Math.min(1,dpr),'1080',aoWanted?'half':'off');uniforms.filmResolution.value.set(description.width,description.height);return base.describe();};
  base.render=function(dt){time+=Math.min(.1,Math.max(0,dt||0));uniforms.filmTime.value=time;oldRender(dt);};
  base.refreshExclusions=function(){oldRefresh();scene.traverse(o=>{if(o.isMesh&&o.userData.excludeRoomAO&&!base.ao.excluded.includes(o))base.ao.excluded.push(o);});};
  base.describe=function(){return {...oldDescribe(),film:{...config},filmExtraPasses:0,lensExtraPasses:0,lensExtraTextureSamples:0,aoRequested:aoWanted,defaultQualityPolicy:'No supersampling; AO is an explicit optional diagnostic effect.'};};
  base.setAO=function(value){aoWanted=!!value;base.ao.enabled=aoWanted;};
  base.setFilm=function(value={}){
    if(typeof value.enabled==='boolean')config.enabled=value.enabled;
    for(const [key,min,max] of [['saturation',.65,1],['contrast',1,1.08],['vignette',0,.22],['grain',0,.012],['lens',0,.08]])if(Number.isFinite(value[key]))config[key]=clamp(value[key],min,max);
    uniforms.filmEnabled.value=config.enabled?1:0;uniforms.filmSaturation.value=config.saturation;uniforms.filmContrast.value=config.contrast;uniforms.filmVignette.value=config.vignette;uniforms.filmGrain.value=config.grain;uniforms.filmLens.value=config.lens;
  };
  base.getFilm=()=>({...config});
  base.setFilm(config);base.refreshExclusions();return base;
}

/** Freeze imported furniture/static structure only; never pass moving rigs/curtains/doors. */
export function freezeStaticObjects(root){
  root.updateMatrixWorld(true);
  root.traverse(o=>{if(o.isBone||o.isSkinnedMesh)return;o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false;});
}

/** Permanently unused fixture: zero intensity alone still leaves a PBR shader loop. */
export function disableUnusedLight(light){
  if(!light?.isLight)return;light.intensity=0;light.castShadow=false;light.visible=false;
  if(light.shadow?.map){light.shadow.map.dispose();light.shadow.map=null;}
}
