export const PROLOGUE_DURATION=30;
export const PROLOGUE_BEATS=Object.freeze([
  {at:0,id:'city',eyebrow:'',line:'',cue:'prologue-city'},
  {at:.7,id:'question',eyebrow:'',line:'비둘기 새끼를 본 적이 있나요?',cue:'prologue-question'},
  {at:5.1,id:'curiosity',eyebrow:'',line:'저는 그게 궁금했을 뿐입니다.',cue:'prologue-curiosity'},
  {at:9.4,id:'notice',eyebrow:'',line:''},
  {at:11.3,id:'watched',eyebrow:'',line:'그날부터 이상한 일이 생겼습니다.',cue:'prologue-follow'},
  {at:16,id:'approach',eyebrow:'',line:''},
  {at:17,id:'abduction',eyebrow:'',line:'',cue:'prologue-abduction'},
  {at:18,id:'blackout',eyebrow:'',line:'',cue:'prologue-silence'},
  {at:20,id:'register',eyebrow:'',line:'049번. 확인.',cue:'prologue-register'},
  {at:24,id:'record',eyebrow:'',line:''},
  {at:26.5,id:'title',eyebrow:'',line:'인간 사육장',cue:'prologue-title'},
  {at:29,id:'fade',eyebrow:'',line:'',cue:'prologue-silence'},
]);
// These are real host-scene cameras. No video decoder or second renderer is
// created for the built-in cut. The host owns visibility and light restoration.
export const PROLOGUE_SHOTS=Object.freeze([
  {id:'city',zone:'street',at:0,end:6,from:[25,5.10,-49.30],to:[26.65,5.06,-49.04],lookFrom:[34.2,6.3,-48.65],lookTo:[32.4,5.55,-48.30],fov:58},
  {id:'bird',zone:'street',at:6,end:11,from:[30.45,4.97,-48.20],to:[30.68,4.96,-48.04],lookFrom:[31.4,4.92,-47.48],lookTo:[31.4,4.93,-47.48],fov:52},
  {id:'watched',zone:'street',at:11,end:17,from:[29.85,5.08,-49.0],to:[28.45,5.05,-49.18],lookFrom:[31.4,4.97,-47.48],lookTo:[32.1,7.15,-48.50],fov:56},
  {id:'blackout',zone:'black',at:17,end:20,fov:56},
  {id:'room',zone:'room',at:20,end:26.5,from:[1.30,2.18,1.20],to:[1.25,2.16,1.24],lookFrom:[.80,.72,4.30],lookTo:[.82,.76,4.31],fov:66},
  {id:'title',zone:'black',at:26.5,end:30,fov:56},
]);
const blend=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
export function prologueShotAt(seconds){
  const time=Math.min(PROLOGUE_DURATION,Math.max(0,Number.isFinite(seconds)?seconds:0));
  const shot=PROLOGUE_SHOTS.findLast(item=>time>=item.at)||PROLOGUE_SHOTS[0];
  const progress=Math.max(0,Math.min(1,(time-shot.at)/(shot.end-shot.at))),ease=progress*progress*(3-2*progress);
  const position=shot.from?blend(shot.from,shot.to,ease):null,target=shot.lookFrom?blend(shot.lookFrom,shot.lookTo,ease):null;
  if(position&&shot.id==='watched'){position[1]+=Math.sin(time*4.1)*.008;position[2]+=Math.sin(time*2.2)*.012;}
  return {id:shot.id,zone:shot.zone,position,target,fov:shot.fov,progress,time,render:shot.zone!=='black'};
}
export const DEFAULT_PROLOGUE=Object.freeze({version:1,url:'',audio:true,volume:.65,loadTimeoutMs:6000,stallTimeoutMs:8000});
export function prologueBeatAt(seconds){
  const time=Math.max(0,Number.isFinite(seconds)?seconds:0);
  return PROLOGUE_BEATS.findLast(beat=>time>=beat.at)||PROLOGUE_BEATS[0];
}
export function resolvePrologueURL(value,baseURL){
  if(typeof value!=='string')throw new TypeError('Prologue URL must be text.');
  const text=value.trim();if(!text)return '';
  if(/[\u0000-\u001f\u007f]/.test(text))throw new TypeError('Control characters are not allowed in a prologue URL.');
  const url=new URL(text,baseURL);
  if(!['http:','https:','blob:'].includes(url.protocol))throw new TypeError('Prologue video must use HTTP, HTTPS or blob.');
  return url.href;
}

/**
 * A bounded full-screen opening, independent from gameplay clocks/rendering.
 * The built-in cut directs existing 3D street, pigeon and basement shots.
 * Text is brief speech captioning, never the substitute for a scene.
 */
export function createPrologue({document:doc=globalThis.document,manifest=null,
  manifestURL=new URL('../media/prologue.json',import.meta.url).href,
  fetch:fetcher=globalThis.fetch,now=()=>globalThis.performance?.now?.()??Date.now(),
  requestFrame=callback=>requestAnimationFrame(callback),cancelFrame=id=>cancelAnimationFrame(id),
  onError=null}={}){
  if(!doc?.createElement||!doc.body)throw new Error('Prologue requires a document body.');
  const element=(tag,className,text)=>{const item=doc.createElement(tag);item.className=className;if(text)item.textContent=text;return item;};
  const root=element('section','prologue-screen');root.id='prologue-screen';root.hidden=true;
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','프롤로그');root.tabIndex=-1;
  const memory=element('div','prologue-memory');
  const still=element('img','prologue-cctv');still.alt='049번 거주 공간의 실제 게임 내 CCTV 화면';still.hidden=true;
  const cctvStamp=element('span','prologue-cctv-stamp');cctvStamp.hidden=true;
  const card=element('div','prologue-card');const eyebrow=element('p','prologue-eyebrow');const line=element('p','prologue-line');
  const motive=element('p','prologue-motive','HUMAN FARM');motive.hidden=true;
  line.setAttribute('aria-live','polite');card.append(eyebrow,line,motive);memory.append(still,cctvStamp,card);
  const video=element('video','prologue-video');video.hidden=true;video.playsInline=true;video.setAttribute('playsinline','');video.preload='none';video.controls=false;video.loop=false;
  const notice=element('p','prologue-notice');notice.setAttribute('role','status');notice.hidden=true;
  const controls=element('div','prologue-controls');
  const toggle=element('button','prologue-toggle','일시정지');toggle.id='prologue-toggle';toggle.type='button';
  const skipButton=element('button','prologue-skip','건너뛰기');skipButton.id='prologue-skip';skipButton.type='button';
  controls.append(toggle,skipButton);root.append(memory,video,notice,controls);doc.body.append(root);

  let config={...DEFAULT_PROLOGUE,...(manifest||{})},prepared=!!manifest,preparing=null,disposed=false,volumeOverride=null,configRevision=0;
  let active=false,manualPaused=false,visibilityPaused=!!doc.hidden,mode='fallback',elapsed=0,lastTick=null,frameId=null;
  let generation=0,resolvePlay=null,callbacks={},lastBeat='',waitingMs=0,lastMediaTime=0,loadController=null;
  let mediaStarted=false,playPending=false,blocked=false,videoListeners=[];
  const diagnostics={mode:'idle',active:false,elapsed:0,stage:'idle',temporary:false,presentation:'built-in-3d',renderScene:false,shot:null,videoConfigured:false,
    videoStarts:0,videoErrors:0,fallbacks:0,completions:0,skips:0,cancellations:0,manifestError:null};
  const paused=()=>manualPaused||visibilityPaused;
  const call=(key,...args)=>{try{callbacks[key]?.(...args);}catch(error){onError?.(error);}};
  const safeCue=name=>{if(name)call('onCue',name);};

  function updatePauseUI(){
    root.dataset.paused=String(paused());toggle.textContent=blocked?'영상 재생':paused()?'계속':'일시정지';
    toggle.setAttribute('aria-label',blocked?'영상 재생':paused()?'프롤로그 계속':'프롤로그 일시정지');
    if(blocked){notice.textContent='재생을 누르거나 프롤로그를 건너뛸 수 있습니다.';notice.hidden=false;}
    else if(paused()){notice.textContent=visibilityPaused?'프롤로그 일시정지':'일시정지 · ESC로 계속';notice.hidden=false;}
    else notice.hidden=true;
  }
  function updateDiagnostics(){
    diagnostics.active=active;diagnostics.mode=active?mode:'idle';diagnostics.elapsed=+elapsed.toFixed(3);
    const shot=prologueShotAt(elapsed);diagnostics.renderScene=active&&mode==='fallback'&&shot.render;diagnostics.shot=shot.id;root.dataset.shot=shot.id;
    root.dataset.mode=mode;root.dataset.elapsed=elapsed.toFixed(2);root.dataset.status=blocked?'blocked':paused()?'paused':active?'playing':'idle';
  }
  function resetMedia(){
    for(const [event,handler]of videoListeners)video.removeEventListener(event,handler);videoListeners=[];
    video.autoplay=false;video.pause();video.removeAttribute('src');video.preload='none';
    try{video.load();}catch{}
    playPending=mediaStarted=blocked=false;video.hidden=true;
  }
  function cleanupPlayback(){
    if(frameId!==null)cancelFrame(frameId);frameId=null;
    resetMedia();root.hidden=true;lastTick=null;active=false;updateDiagnostics();
  }
  function settle(reason){
    if(!active&&!resolvePlay)return false;
    const oldCallbacks=callbacks,resolve=resolvePlay;resolvePlay=null;callbacks={};generation++;
    if(reason==='cancelled')diagnostics.cancellations++;else{diagnostics.completions++;if(reason==='skipped')diagnostics.skips++;}
    cleanupPlayback();const result={reason,elapsed:+elapsed.toFixed(3),mode};
    if(reason!=='cancelled'){try{oldCallbacks.onFinish?.(result);}catch(error){onError?.(error);}}
    resolve?.(result);return true;
  }
  function showBeat(beat,emit=true){
    if(lastBeat===beat.id)return;lastBeat=beat.id;root.dataset.stage=beat.id;diagnostics.stage=beat.id;
    eyebrow.textContent=beat.eyebrow;eyebrow.hidden=!beat.eyebrow;line.textContent=beat.line;line.hidden=!beat.line;
    const registration=beat.id==='register'||beat.id==='record';still.hidden=true;cctvStamp.hidden=!registration;
    cctvStamp.textContent='● 049    23:17:08';motive.hidden=beat.id!=='title';
    if(emit)safeCue(beat.cue);
  }
  function beginFallback(from=0,error=null){
    if(!active)return;
    if(error){diagnostics.videoErrors++;diagnostics.fallbacks++;onError?.(error);}
    resetMedia();mode='fallback';elapsed=Math.min(PROLOGUE_DURATION-.01,Math.max(0,Number.isFinite(from)?from:0));
    memory.hidden=false;lastBeat='';lastTick=null;waitingMs=0;
    diagnostics.temporary=false;call('onModeChange','fallback');showBeat(prologueBeatAt(elapsed));call('onShot',prologueShotAt(elapsed));updatePauseUI();updateDiagnostics();
  }
  function playVideo(token){
    if(!active||mode!=='video'||paused()||playPending)return;
    blocked=false;playPending=true;video.autoplay=false;updatePauseUI();
    try{
      Promise.resolve(video.play()).then(()=>{
        if(token!==generation||!active||mode!=='video')return;
        playPending=false;if(paused())video.pause();else{mediaStarted=true;diagnostics.videoStarts++;}
        updatePauseUI();
      }).catch(error=>{
        if(token!==generation||!active||mode!=='video')return;playPending=false;
        if(error?.name==='NotAllowedError'){blocked=true;updatePauseUI();updateDiagnostics();}
        else beginFallback(video.currentTime||0,error);
      });
    }catch(error){playPending=false;beginFallback(0,error);}
  }
  function beginVideo(url){
    mode='video';memory.hidden=true;video.hidden=false;diagnostics.temporary=false;elapsed=0;waitingMs=0;lastMediaTime=0;
    video.crossOrigin='anonymous';video.setAttribute('crossorigin','anonymous');video.muted=config.audio===false;video.defaultMuted=video.muted;video.volume=Math.min(1,Math.max(0,Number(config.volume)||0));
    video.preload='auto';const token=generation;
    const listen=(name,callback)=>{const handler=()=>{if(active&&generation===token&&mode==='video')callback();};video.addEventListener(name,handler);videoListeners.push([name,handler]);};
    listen('ended',()=>settle('ended'));
    listen('error',()=>beginFallback(video.currentTime||0,new Error('Prologue video could not be decoded or fetched.')));
    listen('loadeddata',()=>{waitingMs=0;if(!paused())playVideo(token);});
    video.src=url;try{video.load();}catch(error){beginFallback(0,error);return;}
    playVideo(token);call('onModeChange','video');updateDiagnostics();
  }
  function tick(timestamp){
    frameId=null;if(!active||disposed)return;
    const stamp=Number.isFinite(timestamp)?timestamp:now();let delta=lastTick===null?0:Math.max(0,Math.min((stamp-lastTick)/1000,.25));lastTick=stamp;
    if(!paused()&&!blocked){
      if(mode==='fallback'){
        const previous=elapsed;elapsed=Math.min(PROLOGUE_DURATION,elapsed+delta);
        // Every finite cue is emitted once, including when a slow frame crosses a cut.
        for(const beat of PROLOGUE_BEATS)if(beat.at>previous&&beat.at<=elapsed)showBeat(beat);
        if(elapsed>=PROLOGUE_DURATION){settle('ended');return;}
        call('onShot',prologueShotAt(elapsed));
      }else if(mode==='video'){
        elapsed=Math.max(0,Number(video.currentTime)||0);
        if(elapsed>lastMediaTime+.001){lastMediaTime=elapsed;waitingMs=0;}
        else waitingMs+=delta*1000;
        const deadline=mediaStarted?config.stallTimeoutMs:config.loadTimeoutMs;
        if(waitingMs>=deadline){beginFallback(elapsed,new Error('Prologue video timed out; built-in 3D cut resumed.'));}
      }
    }
    updateDiagnostics();frameId=requestFrame(tick);
  }
  function changePause(manual){
    if(!active)return false;const was=paused();manualPaused=manual;lastTick=null;
    if(paused())video.pause();else if(mode==='video')playVideo(generation);
    if(was!==paused())call('onPauseChange',paused());updatePauseUI();updateDiagnostics();return true;
  }
  function visibility(){
    const was=paused();visibilityPaused=!!doc.hidden;lastTick=null;
    if(!active)return;
    if(paused())video.pause();else if(mode==='video')playVideo(generation);
    if(was!==paused())call('onPauseChange',paused());updatePauseUI();updateDiagnostics();
  }
  const keydown=event=>{
    if(!active)return;
    if(event.key==='Tab'){
      event.preventDefault();event.stopImmediatePropagation?.();
      (doc.activeElement===toggle?skipButton:toggle).focus?.({preventScroll:true});return;
    }
    if(event.key!=='Escape'||event.repeat)return;event.preventDefault();event.stopImmediatePropagation?.();changePause(!manualPaused);
  };
  const pagehide=()=>{if(active)settle('cancelled');};
  doc.addEventListener('visibilitychange',visibility);doc.addEventListener('keydown',keydown,true);doc.defaultView?.addEventListener('pagehide',pagehide);
  skipButton.addEventListener('click',()=>settle('skipped'));
  toggle.addEventListener('click',()=>{if(blocked){blocked=false;manualPaused=false;lastTick=null;playVideo(generation);call('onPauseChange',paused());}else changePause(!manualPaused);});

  async function prepare(){
    if(prepared||disposed)return config;if(preparing)return preparing;
    preparing=(async()=>{
      if(!fetcher||!manifestURL){prepared=true;return config;}
      const revision=configRevision;loadController=new AbortController();const timeout=setTimeout(()=>loadController?.abort(),2000);
      try{const response=await fetcher(manifestURL,{signal:loadController.signal,cache:'no-cache'});if(!response.ok)throw new Error('Prologue manifest HTTP '+response.status);
        const data=await response.json();if(!data||typeof data.url!=='string')throw new Error('Prologue manifest requires a URL string.');
        if(revision===configRevision){config={...DEFAULT_PROLOGUE,...data};config.url=resolvePrologueURL(config.url,manifestURL);if(volumeOverride!==null)config.volume=volumeOverride;}
      }catch(error){diagnostics.manifestError=String(error?.message||error);if(revision===configRevision){config={...DEFAULT_PROLOGUE};if(volumeOverride!==null)config.volume=volumeOverride;}}
      finally{clearTimeout(timeout);loadController=null;prepared=true;}
      return config;
    })();return preparing;
  }
  return {
    element:root,diagnostics,prepare,
    get active(){return active;},get paused(){return paused();},get mode(){return mode;},get elapsed(){return elapsed;},
    get renderScene(){return active&&mode==='fallback'&&prologueShotAt(elapsed).render;},get shot(){return prologueShotAt(elapsed);},
    play(options={}){
      if(disposed)return Promise.resolve({reason:'cancelled',elapsed:0,mode:'fallback'});
      if(active)settle('cancelled');generation++;const token=generation;active=true;manualPaused=false;visibilityPaused=!!doc.hidden;elapsed=0;lastBeat='';lastTick=null;mode='preparing';callbacks=options;
      root.hidden=false;memory.hidden=true;notice.textContent='';notice.hidden=true;still.removeAttribute('src');if(options.stillURL)still.setAttribute('src',options.stillURL);
      updatePauseUI();updateDiagnostics();skipButton.focus?.({preventScroll:true});if(paused())call('onPauseChange',true);
      const promise=new Promise(resolve=>{resolvePlay=resolve;});
      prepare().then(()=>{
        if(disposed||!active||generation!==token)return;
        let url='';try{url=resolvePrologueURL(config.url,manifestURL||doc.baseURI);}catch(error){diagnostics.manifestError=error.message;}
        diagnostics.videoConfigured=!!url;
        if(url)beginVideo(url);else beginFallback();
        if(active&&frameId===null)frameId=requestFrame(tick);
      });return promise;
    },
    skip:()=>settle('skipped'),pause:()=>changePause(true),resume:()=>changePause(false),cancel:()=>settle('cancelled'),
    get source(){return config.url||'';},
    setSource(url,{audio=true}={}){
      if(disposed)throw new Error('Prologue has been disposed.');
      if(active)throw new Error('프롤로그가 끝난 뒤 영상 주소를 변경해 주세요.');
      const resolved=resolvePrologueURL(url,manifestURL||doc.baseURI);
      configRevision++;config={...config,url:resolved,audio:!!audio};prepared=true;diagnostics.videoConfigured=!!resolved;return resolved;
    },
    setVolume(value){const volume=Number(value);if(Number.isFinite(volume)){volumeOverride=config.volume=Math.min(1,Math.max(0,volume));video.volume=config.volume;}},
    dispose(){if(disposed)return;if(active)settle('cancelled');disposed=true;loadController?.abort();doc.removeEventListener('visibilitychange',visibility);doc.removeEventListener('keydown',keydown,true);doc.defaultView?.removeEventListener('pagehide',pagehide);resetMedia();root.remove();}
  };
}
