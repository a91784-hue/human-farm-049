import * as THREE from 'room-module-2';

// Native CCTV stays on the physical 3D monitor beneath this slim overlay.
// Optional MP4 files share the existing decoder pool; no second player is made.
export function createMediaView({cctv, farm, camera, document: doc = document}) {
  const feeds=cctv.videoFeeds, point=new THREE.Vector3(), normal=new THREE.Vector3();
  const eye=new THREE.Vector3(), rotation=new THREE.Quaternion(), projection=new THREE.Matrix4(), frustum=new THREE.Frustum();
  const $=id=>doc.getElementById(id), actions=$('video-play').parentElement;
  const status=$('media-preview-status'), blobURLs=new Map(), originals=new Map();
  let overlayId=null, mounted=null, lastStatus='', lastSecond=-1, disposed=false;
  const stamp=doc.createElement('span');stamp.className='video-timestamp';
  const shell=doc.createElement('div');shell.className='external-video-shell';shell.hidden=true;shell.append(stamp);
  const diagnostics={farmVisibleFeed:null,configured:0,nativeHumans:true,externalHumanFootageOptional:true,externalHumanFootageConfigured:false};

  function visibleFarmFeed() {
    camera.updateMatrixWorld();projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
    const candidates=[];
    for(const screen of farm?.mediaScreens||[]) {
      const mesh=screen.mesh;if(!mesh)continue;
      let parent=mesh.parent, visible=true;while(parent){if(!parent.visible){visible=false;break;}parent=parent.parent;}
      if(!visible)continue;
      mesh.getWorldPosition(point);eye.copy(camera.position).sub(point);const distance=eye.length();
      if(distance>(screen.activeDistance||2.2)||distance<.01)continue;
      mesh.getWorldQuaternion(rotation);normal.set(0,0,1).applyQuaternion(rotation);
      if(normal.dot(eye.normalize())<Math.cos((screen.maxAngleDegrees||24)*Math.PI/180)||!frustum.intersectsObject(mesh))continue;
      candidates.push({id:screen.id,distance});
    }
    candidates.sort((a,b)=>a.distance-b.distance);return candidates[0]?.id||null;
  }
  function updateWorld(ids) {
    for(const screen of farm?.mediaScreens||[]) {
      const mesh=screen.mesh;if(!mesh)continue;
      if(!originals.has(mesh))originals.set(mesh,{map:mesh.material.map,color:mesh.material.color?.clone()});
      const texture=ids.includes(screen.id)?feeds.getTexture(screen.id):null;
      mesh.visible=!!texture;
      if(texture&&mesh.material.map!==texture){mesh.material.map=texture;mesh.material.color?.set('#a3aca4');mesh.material.needsUpdate=true;}
    }
  }
  function updateOverlay(screen) {
    const panel=screen==='device'?$('device-screen'):screen==='archive'?$('archive-screen'):null;
    overlayId=panel?(screen==='archive'?'archive049':cctv.selected):null;
    const info=overlayId?cctv.getVideoStatus(overlayId):null;
    const native=!!info?.native,video=overlayId&&!native?cctv.getVideoElement(overlayId):null;
    if(panel&&shell.parentElement!==panel){
      panel.insertBefore(shell,panel.querySelector('.terminal-copy'));
      panel.insertBefore(status,panel.querySelector('.terminal-copy'));
      panel.insertBefore(actions,panel.querySelector('.terminal-copy'));
    }
    if(video!==mounted){if(mounted?.parentElement===shell)mounted.remove();mounted=video;if(video){video.className='terminal-video';video.controls=false;video.tabIndex=-1;shell.prepend(video);}}
    const hasFrame=!!panel&&!!info?.hasFrame;
    shell.hidden=native||!hasFrame;
    if(panel){
      panel.dataset.presentation=native?'native-monitor':'external-video';
      const still=$(screen==='device'?'device-image':'archive-image');if(still)still.hidden=native||hasFrame||!still.src;
    }
    const playable=!!panel&&(native||!!info?.sourceConfigured);
    $('video-play').hidden=!playable;
    $('video-pause').hidden=!playable;
    $('video-play').disabled=!!info?.playing;$('video-pause').disabled=!info?.requestedPlaying;
    const copy=native?(info.playing?'재생':'일시정지'):!info?.sourceConfigured?'':info.state==='error'?'영상을 열 수 없습니다':info.state==='blocked'?'재생 버튼을 눌러 주세요':!info.hasFrame?'불러오는 중':info.playing?'재생':'일시정지';
    if(copy!==lastStatus){status.textContent=copy;lastStatus=copy;}
    const second=Math.floor(info?.currentTime||0);if(panel&&(second!==lastSecond||stamp.dataset.feed!==overlayId||stamp.dataset.playing!==String(!!info?.playing))){stamp.textContent=(info?.playing?'●  ':'Ⅱ  ')+cctv.getDisplayStamp(overlayId);stamp.dataset.feed=overlayId;stamp.dataset.playing=String(!!info?.playing);lastSecond=second;}
  }
  $('video-play').addEventListener('click',()=>{if(overlayId&&!disposed)cctv.playVideo(overlayId);});
  $('video-pause').addEventListener('click',()=>{if(overlayId&&!disposed)cctv.pauseVideo(overlayId);});
  $('dev-video-apply')?.addEventListener('click',()=>{
    const id=$('dev-video-channel').value,url=$('dev-video-url').value.trim();
    try{cctv.setVideoSource(id,url);$('dev-video-status').textContent=id+(url?' · 외부 영상 미리보기 적용':' · 게임 내 영상으로 복원');}
    catch(error){$('dev-video-status').textContent=String(error.message||error);}
  });
  $('dev-video-file')?.addEventListener('change',event=>{
    const file=event.target.files?.[0],id=$('dev-video-channel').value;if(!file)return;
    if(!['video/mp4','video/webm'].includes(file.type)&&!/[.](mp4|webm)$/i.test(file.name)){$('dev-video-status').textContent='MP4 또는 WebM 파일을 선택해 주세요.';return;}
    const url=URL.createObjectURL(file);try{cctv.setVideoSource(id,url);if(blobURLs.has(id))URL.revokeObjectURL(blobURLs.get(id));blobURLs.set(id,url);$('dev-video-status').textContent=id+' · '+file.name+' · 이 브라우저에서만 미리보기';}catch(error){URL.revokeObjectURL(url);$('dev-video-status').textContent=String(error.message||error);}
  });
  return {
    diagnostics,
    archiveAdvancing(){const value=cctv.getVideoStatus('archive049');return value?.native?!!value.hasFrame&&!!value.playing:!value?.sourceConfigured||['empty','error','blocked'].includes(value.state)||(value.hasFrame&&value.playing);},
    update({activeChapter,running,currentScreen}) {
      if(disposed)return;
      currentScreen=currentScreen?.replace(/-screen$/,'')||null;
      const active=running&&(!currentScreen||currentScreen==='device'||currentScreen==='archive');
      const id=active&&activeChapter===4?visibleFarmFeed():null;
      if(activeChapter!==3||!active){feeds.setVisible(id?[id]:[]);feeds.update();}
      updateWorld(id?[id]:[]);updateOverlay(currentScreen);
      diagnostics.farmVisibleFeed=id;
      diagnostics.configured=['049','047','048','archive049','feeding','conditioning'].filter(id=>feeds.getStatus(id)?.sourceConfigured).length;
      diagnostics.externalHumanFootageConfigured=!!feeds.getStatus('feeding')?.sourceConfigured&&!!feeds.getStatus('conditioning')?.sourceConfigured;
    },
    dispose(){if(disposed)return;disposed=true;feeds.pauseAll();mounted?.remove();shell.remove();blobURLs.forEach(url=>URL.revokeObjectURL(url));blobURLs.clear();}
  };
}
