export const ENDING_DURATION=14.5;
export const ENDING_TITLE_DURATION=4.5;
export const ENDING_BEATS=Object.freeze([
  {at:0,id:'near'},
  {at:2.8,id:'external',cue:'ending-external'},
  {at:3.2,id:'observer',cue:'ending-observer'},
  {at:8.7,id:'silence',cue:'ending-silence'},
  {at:9.2,id:'blackout',cue:'ending-blackout'},
  {at:10,id:'motto'},
  {at:11.8,id:'title'},
]);
export function endingShotAt(seconds){
  const time=Math.max(0,Number.isFinite(seconds)?seconds:0);
  if(time<2.8){const t=Math.min(1,time/2.8);return {id:'near',zone:'street',position:[30.44+t*.10,4.97,-48.18+t*.05],target:[31.4,4.93,-47.48],fov:51,render:true,time};}
  if(time<9.2)return {id:'external',zone:'street',position:[26.5,9.8,-50.85],target:[33,4.5,-49],fov:56,render:true,time};
  return {id:'blackout',zone:'black',position:null,target:null,fov:56,render:false,time};
}
export const DEFAULT_ENDING=Object.freeze({version:1,url:'',audio:true,volume:.65,loadTimeoutMs:6000,stallTimeoutMs:8000,maxVideoSeconds:45});
export function resolveEndingURL(value,baseURL){
  if(typeof value!=='string')throw new TypeError('Ending URL must be text.');
  const text=value.trim();if(!text)return '';
  if(/[\u0000-\u001f\u007f]/.test(text))throw new TypeError('Control characters are not allowed in an ending URL.');
  const url=new URL(text,baseURL);if(!['http:','https:','blob:'].includes(url.protocol))throw new TypeError('Ending video must use HTTP, HTTPS or blob.');return url.href;
}
const finite=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):fallback;
function normalize(value={}){return {...DEFAULT_ENDING,...value,volume:finite(value.volume,0,1,.65),loadTimeoutMs:finite(value.loadTimeoutMs,100,15000,6000),stallTimeoutMs:finite(value.stallTimeoutMs,100,15000,8000),maxVideoSeconds:finite(value.maxVideoSeconds,1,60,45)};}

/** The fallback uses the host's one existing renderer and CCTV camera. It adds
 * no render target, video texture, human model, or hidden decoder. */
export function createEnding({document:doc=globalThis.document,manifest=null,
  manifestURL=new URL('../media/ending.json',import.meta.url).href,fetch:fetcher=globalThis.fetch,
  now=()=>globalThis.performance?.now?.()??Date.now(),requestFrame=callback=>requestAnimationFrame(callback),cancelFrame=id=>cancelAnimationFrame(id),onError=null}={}){
  if(!doc?.createElement||!doc.body)throw new Error('Ending requires a document body.');
  const make=(tag,cls,text)=>{const node=doc.createElement(tag);node.className=cls;if(text)node.textContent=text;return node;};
  const root=make('section','ending-screen');root.id='ending-screen';root.hidden=true;root.tabIndex=-1;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','마지막 관찰 기록');
  const fallback=make('div','ending-fallback-view');
  const stamp=make('div','ending-stamp');stamp.textContent='REC  2026.12.07  06:57:08';
  const channel=make('div','ending-channel','049');
  const corners=make('div','ending-frame');corners.setAttribute('aria-hidden','true');fallback.append(stamp,channel,corners);
  const video=make('video','ending-video');video.hidden=true;video.playsInline=true;video.setAttribute('playsinline','');video.preload='none';video.controls=false;video.loop=false;
  const blackout=make('div','ending-blackout');blackout.hidden=true;
  const title=make('div','ending-title-card');title.hidden=true;title.append(make('h2','ending-title','인간 사육장'),make('p','ending-motto','절대 찾지 마십시오.'));
  const controls=make('div','ending-controls');const toggle=make('button','ending-toggle','일시정지');toggle.id='ending-toggle';toggle.type='button';
  const useFallback=make('button','ending-fallback-button','게임 연출로 계속');useFallback.id='ending-fallback';useFallback.type='button';useFallback.hidden=true;controls.append(toggle,useFallback);
  const notice=make('p','ending-notice');notice.setAttribute('role','status');notice.hidden=true;
  root.append(fallback,video,blackout,title,notice,controls);doc.body.append(root);
  let config=normalize(manifest||{}),prepared=!!manifest,preparing=null,disposed=false,controller=null,volumeOverride=null,configRevision=0;
  let active=false,manualPaused=false,hiddenPaused=!!doc.hidden,blocked=false,mode='fallback',elapsed=0,titleTime=0,lastTick=null,frameId=null;
  let token=0,resolvePlay=null,callbacks={},beatIndex=-1,mediaStarted=false,playPending=false,waitingMs=0,lastMediaTime=0,listeners=[];
  const diagnostics={active:false,mode:'idle',stage:'idle',temporary:false,presentation:'built-in-3d',configured:false,elapsed:0,videoStarts:0,videoErrors:0,fallbacks:0,completions:0,cancellations:0,manifestError:null,videoElements:1,activeDecoders:0,renderTargets:0};
  const paused=()=>manualPaused||hiddenPaused||blocked;
  const report=error=>{try{onError?.(error);}catch{}};
  const call=(name,...args)=>{try{callbacks[name]?.(...args);}catch(error){report(error);}};
  function status(){diagnostics.active=active;diagnostics.mode=active?mode:'idle';diagnostics.elapsed=+elapsed.toFixed(3);diagnostics.activeDecoders=active&&mode==='video'&&mediaStarted&&!paused()?1:0;
    root.dataset.mode=mode;root.dataset.elapsed=elapsed.toFixed(2);root.dataset.status=active?(blocked?'blocked':paused()?'paused':'playing'):'idle';root.dataset.paused=String(paused());}
  function pauseUI(){
    toggle.textContent=blocked?'영상 재생':paused()?'계속':'일시정지';toggle.setAttribute('aria-label',blocked?'엔딩 영상 재생':paused()?'엔딩 계속':'엔딩 일시정지');useFallback.hidden=!blocked;
    notice.hidden=!paused();notice.textContent=blocked?'영상을 재생하거나 게임 연출로 계속할 수 있습니다.':hiddenPaused?'엔딩 일시정지':'일시정지 · ESC로 계속';status();
  }
  function resetMedia(){
    for(const [name,handler]of listeners)video.removeEventListener(name,handler);listeners=[];
    video.pause();video.removeAttribute('src');video.preload='none';video.autoplay=false;try{video.load();}catch{}
    video.hidden=true;mediaStarted=playPending=blocked=false;diagnostics.activeDecoders=0;
  }
  function settle(reason){
    if(!active&&!resolvePlay)return false;
    const complete=callbacks.onFinish,resolve=resolvePlay,result={reason,mode,elapsed:+elapsed.toFixed(3)};resolvePlay=null;callbacks={};token++;
    if(frameId!==null)cancelFrame(frameId);frameId=null;resetMedia();root.hidden=true;active=false;lastTick=null;status();
    if(reason==='cancelled')diagnostics.cancellations++;else{diagnostics.completions++;try{complete?.(result);}catch(error){report(error);}}
    resolve?.(result);return true;
  }
  function setStage(id){root.dataset.stage=id;diagnostics.stage=id;const covered=id==='blackout'||id==='motto'||id==='title';fallback.hidden=covered||mode==='video'||mode==='title';blackout.hidden=!covered;title.hidden=id!=='title'&&id!=='motto';}
  function fallbackBeat(index){if(index<=beatIndex)return;beatIndex=index;const beat=ENDING_BEATS[index];setStage(beat.id);if(beat.cue)call('onCue',beat.cue);}
  function beginFallback(error=null){
    if(!active)return;if(error){diagnostics.videoErrors++;diagnostics.fallbacks++;report(error);}
    const wasPaused=paused();resetMedia();mode='fallback';elapsed=0;titleTime=0;beatIndex=-1;waitingMs=0;lastTick=null;
    diagnostics.temporary=false;call('onModeChange','fallback');fallbackBeat(0);call('onShot',endingShotAt(elapsed));if(wasPaused!==paused())call('onPauseChange',paused());pauseUI();
  }
  function beginTitle(){
    if(!active)return;resetMedia();mode='title';titleTime=0;lastTick=null;setStage('motto');call('onModeChange','title');pauseUI();
  }
  function playVideo(run){
    if(!active||mode!=='video'||manualPaused||hiddenPaused||playPending)return;
    const wasPaused=paused();blocked=false;playPending=true;pauseUI();if(wasPaused!==paused())call('onPauseChange',paused());
    try{Promise.resolve(video.play()).then(()=>{
      if(run!==token||!active||mode!=='video')return;playPending=false;
      if(manualPaused||hiddenPaused)video.pause();else{mediaStarted=true;diagnostics.videoStarts++;}pauseUI();
    }).catch(error=>{
      if(run!==token||!active||mode!=='video')return;playPending=false;
      if(error?.name==='NotAllowedError'){blocked=true;call('onPauseChange',true);pauseUI();}else beginFallback(error);
    });}catch(error){playPending=false;beginFallback(error);}
  }
  function beginVideo(url){
    mode='video';elapsed=titleTime=waitingMs=lastMediaTime=0;lastTick=null;diagnostics.temporary=false;
    fallback.hidden=blackout.hidden=title.hidden=true;video.hidden=false;root.dataset.stage='video';diagnostics.stage='video';
    video.crossOrigin='anonymous';video.setAttribute('crossorigin','anonymous');video.muted=config.audio===false;video.defaultMuted=video.muted;video.volume=config.volume;video.preload='auto';
    const run=token;const listen=(name,fn)=>{const handler=()=>{if(active&&run===token&&mode==='video')fn();};video.addEventListener(name,handler);listeners.push([name,handler]);};
    listen('ended',beginTitle);listen('error',()=>beginFallback(new Error('Ending video could not be fetched or decoded.')));listen('loadeddata',()=>{waitingMs=0;playVideo(run);});
    video.src=url;call('onModeChange','video');try{video.load();}catch(error){beginFallback(error);return;}playVideo(run);pauseUI();
  }
  function tick(timestamp){
    frameId=null;if(!active||disposed)return;
    const current=Number.isFinite(timestamp)?timestamp:now(),dt=lastTick===null?0:Math.max(0,Math.min(.25,(current-lastTick)/1000));lastTick=current;
    if(!paused()){
      if(mode==='fallback'){
        elapsed=Math.min(ENDING_DURATION,elapsed+dt);
        for(let i=beatIndex+1;i<ENDING_BEATS.length&&ENDING_BEATS[i].at<=elapsed+1e-8;i++)fallbackBeat(i);
        if(elapsed+1e-8>=ENDING_DURATION){settle('ended');return;}
        call('onShot',endingShotAt(elapsed));
        if(elapsed<9.2){const seconds=8+Math.floor(elapsed),nextStamp='REC  2026.12.07  06:57:'+String(seconds).padStart(2,'0');if(stamp.textContent!==nextStamp)stamp.textContent=nextStamp;}
      }else if(mode==='video'){
        elapsed=Math.max(0,Number(video.currentTime)||0);if(elapsed>lastMediaTime+.001){lastMediaTime=elapsed;waitingMs=0;}else waitingMs+=dt*1000;
        if(elapsed>=config.maxVideoSeconds)beginTitle();
        else if(waitingMs>=(mediaStarted?config.stallTimeoutMs:config.loadTimeoutMs))beginFallback(new Error('Ending video stalled; built-in ending started.'));
      }else if(mode==='title'){titleTime+=dt;if(titleTime>=1.8&&diagnostics.stage!=='title')setStage('title');if(titleTime+1e-8>=ENDING_TITLE_DURATION){settle('ended');return;}}
    }
    status();frameId=requestFrame(tick);
  }
  function changePause(value){
    if(!active)return false;const before=paused();manualPaused=!!value;lastTick=null;
    if(paused())video.pause();else if(mode==='video')playVideo(token);if(before!==paused())call('onPauseChange',paused());pauseUI();return true;
  }
  function visibility(){const before=paused();hiddenPaused=!!doc.hidden;lastTick=null;if(!active)return;if(paused())video.pause();else if(mode==='video')playVideo(token);if(before!==paused())call('onPauseChange',paused());pauseUI();}
  const keydown=event=>{if(!active)return;if(event.key==='Tab'){event.preventDefault();event.stopImmediatePropagation?.();(blocked&&doc.activeElement===toggle?useFallback:toggle).focus?.({preventScroll:true});return;}if(event.key==='Escape'&&!event.repeat){event.preventDefault();event.stopImmediatePropagation?.();changePause(!manualPaused);}};
  const pagehide=()=>{if(active)settle('cancelled');};
  doc.addEventListener('visibilitychange',visibility);doc.addEventListener('keydown',keydown,true);doc.defaultView?.addEventListener('pagehide',pagehide);
  toggle.addEventListener('click',()=>{if(blocked){manualPaused=false;lastTick=null;playVideo(token);}else changePause(!manualPaused);});
  useFallback.addEventListener('click',()=>{manualPaused=false;beginFallback();});
  async function prepare(){
    if(prepared||disposed)return config;if(preparing)return preparing;
    preparing=(async()=>{if(!fetcher||!manifestURL){prepared=true;return config;}
      const revision=configRevision;controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),2000);
      try{const response=await fetcher(manifestURL,{signal:controller.signal,cache:'no-cache'});if(!response.ok)throw new Error('Ending manifest HTTP '+response.status);
        const data=await response.json();if(!data||typeof data.url!=='string')throw new Error('Ending manifest requires a URL string.');if(revision===configRevision){config=normalize(data);config.url=resolveEndingURL(config.url,manifestURL);if(volumeOverride!==null)config.volume=volumeOverride;}
      }catch(error){diagnostics.manifestError=String(error?.message||error);if(revision===configRevision){config=normalize();if(volumeOverride!==null)config.volume=volumeOverride;}}
      finally{clearTimeout(timer);controller=null;prepared=true;}return config;
    })();return preparing;
  }
  return {element:root,diagnostics,prepare,
    get active(){return active;},get paused(){return paused();},get mode(){return mode;},get elapsed(){return elapsed;},get renderScene(){return active&&mode==='fallback'&&elapsed+1e-8<9.2;},get shot(){return endingShotAt(elapsed);},get source(){return config.url||'';},
    play(options={}){
      if(disposed)return Promise.resolve({reason:'cancelled',elapsed:0,mode:'fallback'});if(active)settle('cancelled');token++;const run=token;
      active=true;manualPaused=blocked=false;hiddenPaused=!!doc.hidden;mode='preparing';elapsed=titleTime=0;beatIndex=-1;lastTick=null;callbacks=options;root.hidden=false;
      fallback.hidden=title.hidden=video.hidden=true;blackout.hidden=false;root.dataset.stage='preparing';toggle.focus?.({preventScroll:true});pauseUI();if(paused())call('onPauseChange',true);
      const promise=new Promise(resolve=>{resolvePlay=resolve;});prepare().then(()=>{if(disposed||!active||token!==run)return;
        let url='';try{url=resolveEndingURL(config.url,manifestURL||doc.baseURI);}catch(error){diagnostics.manifestError=error.message;}
        diagnostics.configured=!!url;if(url)beginVideo(url);else beginFallback();if(active&&frameId===null)frameId=requestFrame(tick);
      });return promise;
    },pause:()=>changePause(true),resume:()=>{if(blocked){manualPaused=false;playVideo(token);return true;}return changePause(false);},cancel:()=>settle('cancelled'),
    setSource(url,{audio=true}={}){if(disposed)throw new Error('Ending has been disposed.');if(active)throw new Error('엔딩이 끝난 뒤 영상 주소를 변경해 주세요.');const resolved=resolveEndingURL(url,manifestURL||doc.baseURI);configRevision++;config={...config,url:resolved,audio:!!audio};prepared=true;diagnostics.configured=!!resolved;return resolved;},
    setVolume(value){if(Number.isFinite(Number(value))){volumeOverride=config.volume=finite(value,0,1,.65);video.volume=config.volume;}},
    dispose(){if(disposed)return;if(active)settle('cancelled');disposed=true;controller?.abort();doc.removeEventListener('visibilitychange',visibility);doc.removeEventListener('keydown',keydown,true);doc.defaultView?.removeEventListener('pagehide',pagehide);resetMedia();root.remove();}
  };
}
