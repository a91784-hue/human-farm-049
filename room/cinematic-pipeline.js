import * as THREE from 'room-module-2';
import {EffectComposer} from 'room-module-8';
import {RenderPass} from 'room-module-13';
import {GTAOPass} from 'room-module-14';
import {OutputPass} from 'room-module-18';
import {ShaderPass} from 'room-module-10';
import {FXAAShader} from 'room-module-20';

export function renderDimensions(width,height,dpr=1,mode='1080'){
  const limit=mode==='1440'?2560*1440:mode==='native'?Infinity:1920*1080;
  const ratio=Math.min(Math.max(.25,dpr),1.5,Math.sqrt(limit/(Math.max(1,width)*Math.max(1,height))));
  return{ratio,width:Math.max(1,Math.floor(width*ratio)),height:Math.max(1,Math.floor(height*ratio))};
}

// Reduced-resolution AO, full-resolution color and depth-guided upsampling.
export class RoomAOPass extends GTAOPass {
  constructor(scene,camera){super(scene,camera,1,1);this.resolutionScale=.5;this.excluded=[];this.normalMaterial.side=THREE.DoubleSide;this._roomClearColor=new THREE.Color();
    this.gtaoRenderTarget.depthBuffer=false;this.pdRenderTarget.depthBuffer=false;
    this.blendIntensity=.30;this.updateGtaoMaterial({radius:.17,thickness:.28,distanceExponent:1,distanceFallOff:1,samples:16});
    this.updatePdMaterial({samples:16,radius:5});
    Object.assign(this.blendMaterial.uniforms,{tLowDepth:{value:this.depthTexture},tFullDepth:{value:null},lowSize:{value:new THREE.Vector2(1,1)},cameraNear:{value:camera.near},cameraFar:{value:camera.far}});
    this.blendMaterial.fragmentShader=`
      uniform float intensity; uniform sampler2D tDiffuse,tLowDepth,tFullDepth;
      uniform vec2 lowSize; uniform float cameraNear,cameraFar; varying vec2 vUv;
      float viewZ(float d){return cameraNear*cameraFar/((cameraFar-cameraNear)*d-cameraFar);}
      void main(){
        float z=viewZ(texture2D(tFullDepth,vUv).x);vec2 p=vUv*lowSize-.5;vec2 b=floor(p);vec2 f=fract(p);
        float sum=0.;float total=0.;
        for(int y=0;y<2;y++){for(int x=0;x<2;x++){
          vec2 offset=vec2(float(x),float(y));vec2 uv=(b+offset+.5)/lowSize;
          float dz=abs(viewZ(texture2D(tLowDepth,uv).x)-z);
          vec2 bilinear=mix(vec2(1.)-f,f,offset);
          float w=bilinear.x*bilinear.y*exp(-dz/max(.015,abs(z)*.012));
          sum+=texture2D(tDiffuse,uv).r*w;total+=w;
        }}
        float ao=total>.00001?sum/total:1.;gl_FragColor=vec4(vec3(mix(1.,ao,intensity)),1.);
      }`;
  }
  setSize(w,h){const scale=this.resolutionScale??.5;super.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));this.blendMaterial?.uniforms.lowSize?.value.set(this.width,this.height);}
  render(renderer,write,read,dt,mask){
    const previousOverride=this.scene.overrideMaterial,previousAutoClear=renderer.autoClear;
    const previousAlpha=renderer.getClearAlpha(),previousTarget=renderer.getRenderTarget();renderer.getClearColor(this._roomClearColor);
    this.blendMaterial.uniforms.tFullDepth.value=read.depthTexture;
    this.blendMaterial.uniforms.cameraNear.value=this.camera.near;this.blendMaterial.uniforms.cameraFar.value=this.camera.far;
    // Glass must not become an opaque wall in the normal/depth override pass.
    const original=this._renderOverride;
    this._renderOverride=(...args)=>{const hidden=this.excluded.filter(o=>o.visible);hidden.forEach(o=>o.visible=false);try{return original.apply(this,args);}finally{hidden.forEach(o=>o.visible=true);}};
    // Beauty already refreshed the shadow map. The normal/depth pass never
    // needs a second shadow update, including the live-shadow benchmark mode.
    const shadowAuto=renderer.shadowMap.autoUpdate,shadowDirty=renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
    try{super.render(renderer,write,read,dt,mask);}finally{
      this._renderOverride=original;this._restoreVisibility();this.scene.overrideMaterial=previousOverride;
      renderer.shadowMap.autoUpdate=shadowAuto;renderer.shadowMap.needsUpdate=shadowDirty;
      renderer.autoClear=previousAutoClear;renderer.setClearColor(this._roomClearColor);renderer.setClearAlpha(previousAlpha);renderer.setRenderTarget(previousTarget);
    }
  }
}


/**
 * Display-referred treatment: OutputPass has already applied ACES and sRGB.
 * This pass deliberately has no tone-mapping/colorspace includes, bloom,
 * exposure adaptation, blur, lens distortion, REC mark or timecode.
 * All four treatments share three texture reads and one fullscreen draw.
 */
export const RoomFilmShader = {
  name: 'RoomRestrainedFilm',
  uniforms: {
    tDiffuse: {value: null},
    texelSize: {value: new THREE.Vector2(1, 1)},
    grainFrame: {value: 0},
    grainStrength: {value: .005},
    aberrationPixels: {value: .32},
    vignetteStrength: {value: .075},
    saturation: {value: .96}
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 texelSize;
    uniform float grainFrame, grainStrength, aberrationPixels, vignetteStrength, saturation;
    varying vec2 vUv;
    float noise(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * .1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    void main() {
      vec2 center = vUv - .5;
      float radius2 = dot(center, center);
      float edge = smoothstep(.12, .5, radius2);
      // Pixel-based offset is below half a physical pixel, only at frame edges.
      vec2 direction = center / max(length(center), .00001);
      vec2 shift = direction * texelSize * aberrationPixels * edge * edge;
      vec2 low = texelSize * .5, high = vec2(1.) - low;
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 color = vec3(
        texture2D(tDiffuse, clamp(vUv + shift, low, high)).r,
        base.g,
        texture2D(tDiffuse, clamp(vUv - shift, low, high)).b
      );
      float luma = dot(color, vec3(.2126, .7152, .0722));
      color = mix(vec3(luma), color, saturation);
      // Restrained cool shadows / warm highlights, fading to zero at black/white.
      float tonalWindow = luma * (1. - luma);
      vec3 cool = vec3(-.009, .002, .012);
      vec3 warm = vec3(.016, .003, -.012);
      color += mix(cool, warm, smoothstep(.15, .75, luma)) * tonalWindow;
      color *= 1. - vignetteStrength * edge;
      // Monochrome grain avoids colored speckle and protects near-black detail.
      vec2 pixel = floor(vUv / texelSize);
      float grain = noise(pixel + vec2(grainFrame * 17., grainFrame * 3.)) +
                    noise(pixel.yx + vec2(grainFrame * 7. + 61., grainFrame * 11.)) - 1.;
      float grainMask = smoothstep(.005, .055, luma) * (1. - smoothstep(.8, 1., luma) * .65);
      color += grain * grainStrength * grainMask;
      gl_FragColor = vec4(clamp(color, 0., 1.), base.a);
    }`
};


export function createRoomPipeline(renderer,scene,camera,monitor){
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true,samples:0});
  target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  const composer=new EffectComposer(renderer,target),beauty=new RenderPass(scene,camera),ao=new RoomAOPass(scene,camera),output=new OutputPass(),cinematic=new ShaderPass(RoomFilmShader),fxaa=new ShaderPass(FXAAShader);
  // These passes consume display RGB after OutputPass, never apply ACES twice.
  cinematic.material.toneMapped=false;cinematic.material.depthTest=false;cinematic.material.depthWrite=false;
  fxaa.material.toneMapped=false;
  const passes=[beauty,ao,output,cinematic,fxaa];
  for(const [name,pass]of [['scene',beauty],['ambientOcclusion',ao],['toneMapping',output],['cinematicTreatment',cinematic],['edgeAntialias',fxaa]]){
    const render=pass.render.bind(pass);pass.render=(...args)=>{if(!monitor?.enabled)return render(...args);const t=performance.now();try{return render(...args);}finally{monitor.recordPass(name,performance.now()-t);}};composer.addPass(pass);
  }
  let last={width:0,height:0,ratio:0},postEnabled=true,filmTime=0,disposed=false;
  return{composer,ao,cinematic,fxaa,passes,
    get postEnabled(){return postEnabled;},set postEnabled(value){postEnabled=!!value;},
    resize(w,h,dpr,mode,aoMode){
      const size=renderDimensions(w,h,dpr,mode);ao.resolutionScale=aoMode==='full'?1:.5;ao.enabled=aoMode!=='off';
      renderer.setPixelRatio(size.ratio);renderer.setSize(w,h,false);
      // Renderer converts CSS pixels; composer receives integer physical pixels.
      composer.setPixelRatio(1);composer.setSize(size.width,size.height);
      fxaa.uniforms.resolution.value.set(1/size.width,1/size.height);
      cinematic.uniforms.texelSize.value.set(1/size.width,1/size.height);
      last=size;return this.describe();
    },
    render(dt){
      if(disposed)return;
      if(!postEnabled){renderer.render(scene,camera);return;}
      if(cinematic.enabled){
        // No wall-clock jump on resume; no time updates while treatment is off.
        filmTime=(filmTime+Math.min(.1,Math.max(0,Number.isFinite(dt)?dt:0)))%4096;
        cinematic.uniforms.grainFrame.value=Math.floor(filmTime*24);
      }
      const previousTarget=renderer.getRenderTarget(),previousOverride=scene.overrideMaterial,previousAutoClear=renderer.autoClear;
      // EffectComposer r180 restores its target only on normal completion.
      // Restore it on exceptions too, so the host's direct-render fallback works.
      try{composer.render(dt);}
      finally{scene.overrideMaterial=previousOverride;renderer.autoClear=previousAutoClear;renderer.setRenderTarget(previousTarget);}
    },
    refreshExclusions(){ao.excluded=[];scene.traverse(o=>{if(o.isMesh){const mats=Array.isArray(o.material)?o.material:[o.material];if(mats.every(m=>m.transparent&&m.opacity<.5))ao.excluded.push(o);}});},
    describe(){const c=last.width*last.height,a=ao.width*ao.height;return{...last,aoWidth:ao.width,aoHeight:ao.height,aoEnabled:ao.enabled,postEnabled,
      cinematicEnabled:postEnabled&&cinematic.enabled,cinematicDrawCalls:postEnabled&&cinematic.enabled?1:0,
      cinematic:{grainStrength:cinematic.uniforms.grainStrength.value,aberrationPixels:cinematic.uniforms.aberrationPixels.value,vignetteStrength:cinematic.uniforms.vignetteStrength.value,additionalRenderTargets:0},
      nominalTargetMiB:Math.round((c*24+a*28)/104857.6)/10,estimateNote:'Two HDR color+depth targets and AO normal/depth+2 color targets; film treatment reuses composer targets. Excludes driver overhead, backbuffer, textures and shadow maps.'};},
    dispose(){
      if(disposed)return;disposed=true;
      ao.dispose();ao.gtaoMaterial.dispose();ao.blendMaterial.dispose();
      output.dispose();cinematic.dispose();fxaa.dispose();beauty.dispose?.();composer.dispose();
    }
  };
}
