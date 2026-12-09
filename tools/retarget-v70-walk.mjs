import fs from 'node:fs';
import crypto from 'node:crypto';
import {Matrix4,Quaternion,Vector3} from '../src/room-module-3.js';

const readGLB=path=>{const bytes=fs.readFileSync(path),length=bytes.readUInt32LE(12);return {path,bytes,json:JSON.parse(bytes.subarray(20,20+length).toString()),bin:bytes.subarray(28+length)};};
const isSit=process.argv.includes('--sit-down');
const outputName=isSit?'sit-down':'walk';
const [motionPath,bindPath,targetPath,outputPath,reportPath=outputPath?.replace(/\.glb$/,'-report.json')]=process.argv.slice(2).filter(arg=>arg!=='--sit-down');
if(!outputPath)throw new Error('Usage: node tools/retarget-v70-walk.mjs MOTION.glb BIND.glb TARGET_ENGINE.glb OUTPUT.glb [REPORT.json] [--sit-down]');
const motion=readGLB(motionPath),bind=readGLB(bindPath),target=readGLB(targetPath);
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function accessor(file,index){
  const a=file.json.accessors[index],view=file.json.bufferViews[a.bufferView],count=components[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType];
  const out=[];const start=(view.byteOffset||0)+(a.byteOffset||0),stride=view.byteStride||count*size;
  for(let i=0;i<a.count;i++)for(let j=0;j<count;j++){
    const offset=start+i*stride+j*size;
    let v=a.componentType===5126?file.bin.readFloatLE(offset):a.componentType===5125?file.bin.readUInt32LE(offset):a.componentType===5123?file.bin.readUInt16LE(offset):file.bin.readUInt8(offset);
    if(a.normalized&&a.componentType!==5126)v/=a.componentType===5121?255:65535;out.push(v);
  }return out;
}
const q=node=>new Quaternion().fromArray(node.rotation||[0,0,0,1]).normalize();
const p=node=>new Vector3().fromArray(node.translation||[0,0,0]);
const s=node=>new Vector3().fromArray(node.scale||[1,1,1]);
function hierarchy(file){const parents=file.json.nodes.map(()=>-1);file.json.nodes.forEach((node,i)=>(node.children||[]).forEach(c=>parents[c]=i));return parents;}
function worlds(file,overrides=new Map()){
  const parents=hierarchy(file),result=[];
  const world=i=>{
    if(result[i])return result[i];const n=file.json.nodes[i],v=overrides.get(i)||{},local=new Matrix4();
    if(n.matrix&&!Object.keys(v).length)local.fromArray(n.matrix);
    else local.compose(v.translation?new Vector3().fromArray(v.translation):p(n),v.rotation?new Quaternion().fromArray(v.rotation).normalize():q(n),v.scale?new Vector3().fromArray(v.scale):s(n));
    result[i]=parents[i]<0?local:world(parents[i]).clone().multiply(local);return result[i];
  };file.json.nodes.forEach((_,i)=>world(i));return result;
}
const normalize=name=>name.replaceAll('_',' ');
const indexByName=file=>new Map(file.json.nodes.map((node,i)=>[normalize(node.name||''),i]));
const sourceNames=indexByName(motion),bindNames=indexByName(bind),targetNames=indexByName(target);
const sourceBind=worlds(bind),targetBind=worlds(target),targetParents=hierarchy(target),joints=target.json.skins[0].joints;
const worldQuaternion=matrix=>{const pp=new Vector3(),qq=new Quaternion(),ss=new Vector3();matrix.decompose(pp,qq,ss);return qq.normalize();};
const matrixPosition=matrix=>new Vector3().setFromMatrixPosition(matrix);
const corrections=new Map();let maxBindPositionError=0;
for(const index of joints){
  const name=normalize(target.json.nodes[index].name),bi=bindNames.get(name),si=sourceNames.get(name);
  if(bi===undefined||si===undefined)throw Error(`Missing genuine source bone ${name}`);
  corrections.set(index,worldQuaternion(sourceBind[bi]).invert().multiply(worldQuaternion(targetBind[index])));
  maxBindPositionError=Math.max(maxBindPositionError,matrixPosition(sourceBind[bi]).distanceTo(matrixPosition(targetBind[index])));
}
if(maxBindPositionError>.005)throw Error(`Bind positions disagree ${maxBindPositionError}m; cannot use this basis conversion`);

const clip=motion.json.animations[0];
const tracks=clip.channels.map(channel=>{const sampler=clip.samplers[channel.sampler];return {node:channel.target.node,path:channel.target.path,times:accessor(motion,sampler.input),values:accessor(motion,sampler.output),interpolation:sampler.interpolation||'LINEAR'};});
const duration=Math.max(...tracks.map(track=>track.times.at(-1)));
const times=[...new Set(tracks.flatMap(track=>track.times))].sort((a,b)=>a-b);
function evaluate(time){
  const overrides=new Map();
  for(const track of tracks){
    if(track.interpolation!=='LINEAR')throw Error('Unexpected source interpolation');
    let a=0;while(a+1<track.times.length&&track.times[a+1]<=time+1e-7)a++;
    const b=Math.min(a+1,track.times.length-1),mix=b===a?0:(time-track.times[a])/(track.times[b]-track.times[a]);
    const stride=track.path==='rotation'?4:3;let value;
    if(stride===4)value=new Quaternion().fromArray(track.values,a*4).slerp(new Quaternion().fromArray(track.values,b*4),mix).normalize().toArray();
    else value=Array.from({length:stride},(_,i)=>track.values[a*stride+i]*(1-mix)+track.values[b*stride+i]*mix);
    if(!overrides.has(track.node))overrides.set(track.node,{});overrides.get(track.node)[track.path]=value;
  }return worlds(motion,overrides);
}
const sourceRoot=sourceNames.get('Bip01'),pelvis=targetNames.get('Bip01 Pelvis');
const firstRoot=matrixPosition(evaluate(0)[sourceRoot]),lastRoot=matrixPosition(evaluate(duration)[sourceRoot]);
const travel=lastRoot.clone().sub(firstRoot);travel.y=0;
const frameData=[],groundCorrections=[];

// Skin the actual target shoes to locate the ground. No invented leg poses or
// hinge motion: only captured rotations, axis conversion and root translation.
const soleVertices=[];
const skin=target.json.skins[0],ibms=accessor(target,skin.inverseBindMatrices);
const inverseBinds=skin.joints.map((_,i)=>new Matrix4().fromArray(ibms,i*16));
const footJoint=new Set(skin.joints.map((node,i)=>/Foot|Toe/.test(target.json.nodes[node].name)?i:-1).filter(i=>i>=0));
for(const node of target.json.nodes){if(node.skin!==0||node.mesh===undefined)continue;
  for(const prim of target.json.meshes[node.mesh].primitives){
    const pos=accessor(target,prim.attributes.POSITION),ji=accessor(target,prim.attributes.JOINTS_0),we=accessor(target,prim.attributes.WEIGHTS_0);
    for(let i=0;i<pos.length/3;i++){
      const js=ji.slice(i*4,i*4+4),ws=we.slice(i*4,i*4+4);
      if(js.reduce((sum,j,k)=>sum+(footJoint.has(j)?ws[k]:0),0)<.75)continue;
      soleVertices.push({position:new Vector3().fromArray(pos,i*3),joints:js,weights:ws});
    }
  }
}
if(!soleVertices.length)throw Error('No actual shoe vertices found');
function soleMinimum(globalMatrices){
  const bones=skin.joints.map((index,i)=>globalMatrices[index].clone().multiply(inverseBinds[i]));let minimum=Infinity;
  for(const vertex of soleVertices){const result=new Vector3();for(let k=0;k<4;k++)if(vertex.weights[k])result.addScaledVector(vertex.position.clone().applyMatrix4(bones[vertex.joints[k]]),vertex.weights[k]);minimum=Math.min(minimum,result.y);}
  return minimum;
}
let finalFloorError=0,maxSoleAdjustment=0;
for(const time of times){
  const sourceWorld=evaluate(time),desiredWorldQ=new Map(),overrides=new Map();
  for(const index of joints){const sourceIndex=sourceNames.get(normalize(target.json.nodes[index].name));desiredWorldQ.set(index,worldQuaternion(sourceWorld[sourceIndex]).multiply(corrections.get(index)).normalize());}
  for(const index of joints){const parent=targetParents[index],parentQ=desiredWorldQ.get(parent)||worldQuaternion(targetBind[parent]);overrides.set(index,{rotation:parentQ.clone().invert().multiply(desiredWorldQ.get(index)).normalize().toArray()});}
  const sourcePelvis=sourceNames.get('Bip01 Pelvis');
  const hipWorld=matrixPosition(sourceWorld[sourcePelvis]).sub(new Vector3(firstRoot.x,0,firstRoot.z)).addScaledVector(travel,isSit?0:-time/duration);
  const parentInverse=targetBind[targetParents[pelvis]].clone().invert();
  overrides.get(pelvis).translation=hipWorld.clone().applyMatrix4(parentInverse).toArray();
  const floor=soleMinimum(worlds(target,overrides));maxSoleAdjustment=Math.max(maxSoleAdjustment,Math.abs(floor));
  if(Math.abs(floor)>.12)throw Error(`Sole correction ${floor}m is too large: inspect retarget basis`);
  hipWorld.y-=floor;overrides.get(pelvis).translation=hipWorld.applyMatrix4(parentInverse).toArray();
  finalFloorError=Math.max(finalFloorError,Math.abs(soleMinimum(worlds(target,overrides))));
  groundCorrections.push(-floor);frameData.push(overrides);
}

// Preserve the target's complete hierarchy but omit its render assets.
const out={asset:{version:'2.0',generator:`Rocketbox captured-motion basis conversion; see ${outputName}-retarget-report.json`,copyright:'Copyright (c) 2020 Microsoft. MIT License.'},scene:target.json.scene||0,scenes:structuredClone(target.json.scenes),nodes:structuredClone(target.json.nodes),animations:[{name:outputName,channels:[],samplers:[]}],accessors:[],bufferViews:[],buffers:[]};
for(const node of out.nodes)for(const key of ['mesh','skin','weights','camera'])delete node[key];
const bytes=[];let byteLength=0;
function append(values,type){
  const buffer=Buffer.alloc(values.length*4);values.forEach((value,i)=>buffer.writeFloatLE(value,i*4));
  const view=out.bufferViews.length;out.bufferViews.push({buffer:0,byteOffset:byteLength,byteLength:buffer.length});bytes.push(buffer);byteLength+=buffer.length;
  const index=out.accessors.length,a={bufferView:view,componentType:5126,count:values.length/components[type],type};if(type==='SCALAR'){a.min=[Math.min(...values)];a.max=[Math.max(...values)];}out.accessors.push(a);return index;
}
const timeAccessor=append(times,'SCALAR');
function channel(index,path,type){
  const values=frameData.flatMap(frame=>frame.get(index)[path]);
  if(path==='rotation')for(let i=4;i<values.length;i+=4){let dot=0;for(let k=0;k<4;k++)dot+=values[i+k]*values[i-4+k];if(dot<0)for(let k=0;k<4;k++)values[i+k]*=-1;}
  const output=append(values,type),sampler=out.animations[0].samplers.length;
  out.animations[0].samplers.push({input:timeAccessor,output,interpolation:'LINEAR'});out.animations[0].channels.push({sampler,target:{node:index,path}});
}
for(const index of joints)channel(index,'rotation','VEC4');channel(pelvis,'translation','VEC3');
out.buffers=[{byteLength}];let json=Buffer.from(JSON.stringify(out));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);const bin=Buffer.concat(bytes),header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);binHeader.writeUInt32LE(bin.length,0);binHeader.writeUInt32LE(0x004e4942,4);
const result=Buffer.concat([header,json,binHeader,bin]);fs.writeFileSync(outputPath,result);
let minimumInterpolatedSole=Infinity,maximumInterpolatedSole=-Infinity,maxLoopAngle=0,maxLoopPelvisDistance=0;
for(let i=0;i<times.length-1;i++)for(let sub=0;sub<4;sub++){
  const alpha=sub/4,overrides=new Map();
  for(const index of joints){const aa=frameData[i].get(index),bb=frameData[i+1].get(index),value={rotation:new Quaternion().fromArray(aa.rotation).slerp(new Quaternion().fromArray(bb.rotation),alpha).normalize().toArray()};if(index===pelvis)value.translation=new Vector3().fromArray(aa.translation).lerp(new Vector3().fromArray(bb.translation),alpha).toArray();overrides.set(index,value);}
  const sole=soleMinimum(worlds(target,overrides));minimumInterpolatedSole=Math.min(minimumInterpolatedSole,sole);maximumInterpolatedSole=Math.max(maximumInterpolatedSole,sole);
}
for(const index of joints){const aa=frameData[0].get(index),bb=frameData.at(-1).get(index);maxLoopAngle=Math.max(maxLoopAngle,new Quaternion().fromArray(aa.rotation).angleTo(new Quaternion().fromArray(bb.rotation)));}
maxLoopPelvisDistance=new Vector3().fromArray(frameData[0].get(pelvis).translation).distanceTo(new Vector3().fromArray(frameData.at(-1).get(pelvis).translation))*.01;
const report={source:'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral.max.fbx',bindSource:'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Medical_Male_01/Export/Medical_Male_01.fbx',targetSource:'https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb',license:'MIT; Copyright (c) 2020 Microsoft',method:'Source motion worlds * exact source-bind-to-HF-target bone basis. Target local rotations for 80 bones and pelvis translation only. Remove linear horizontal root travel; actual target shoe skinning determines vertical ground correction.',genuineCapturedMotion:true,frames:times.length,duration,channels:81,maxBindPositionErrorMeters:maxBindPositionError,sourceTravelMeters:travel.toArray(),sourceSpeedMetersPerSecond:travel.length()/duration,soleVertices:soleVertices.length,maxSoleAdjustmentMeters:maxSoleAdjustment,groundCorrectionsMeters:groundCorrections,maximumFinalSoleErrorMeters:finalFloorError,sizeBytes:result.length,sha256:crypto.createHash('sha256').update(result).digest('hex'),sourceSHA256:crypto.createHash('sha256').update(motion.bytes).digest('hex')};
Object.assign(report,{validationSamples:128,minimumInterpolatedSoleMeters:minimumInterpolatedSole,maximumInterpolatedSoleMeters:maximumInterpolatedSole,maxLoopAngleRadians:maxLoopAngle,maxLoopPelvisDistanceMeters:maxLoopPelvisDistance});
Object.assign(report,{validationSamples:(times.length-1)*4,clipName:outputName,firstPelvisTranslationCM:frameData[0].get(pelvis).translation,lastPelvisTranslationCM:frameData.at(-1).get(pelvis).translation});
if(isSit){report.source='https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xyz/m_sit_down_chair_01.max.fbx';report.method='Captured stand-to-sit motion, exact source-bind-to-HF-target basis conversion. Preserve original pelvis drop and horizontal movement. Center initial XZ only; actual target shoe skinning supplies vertical ground correction. Nonhip translations untouched.';report.loop=false;}
fs.writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
