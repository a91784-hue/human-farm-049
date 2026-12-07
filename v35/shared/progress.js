import {CHECKPOINTS as CHAPTER_ONE_CHECKPOINTS} from '../chapter01/state.js?v=20261207.36';
import {CORRIDOR_CHECKPOINTS} from '../chapter02/state.js?v=20261207.36';
import {CONTROL_CHECKPOINTS} from '../chapter03/state.js?v=20261207.36';
import {readProgress as readPreviousProgress} from '../../shared/progress.js';

export const PROGRESS_KEY='human-farm:v3:progress:v3';
function canonicalPoint(chapter,checkpoint){
  if(typeof checkpoint!=='string')return null;
  if(chapter===1&&CHAPTER_ONE_CHECKPOINTS.includes(checkpoint))return checkpoint==='complete'?{chapter:2,checkpoint:'corridor-enter'}:{chapter,checkpoint};
  if(chapter===2&&CORRIDOR_CHECKPOINTS.includes(checkpoint))return checkpoint==='chapter02-complete'?{chapter:3,checkpoint:'control-enter'}:{chapter,checkpoint};
  if(chapter===3&&CONTROL_CHECKPOINTS.includes(checkpoint))return {chapter,checkpoint};
  return null;
}
const snapshot=(point,savedAt)=>({version:3,...point,savedAt:typeof savedAt==='string'?savedAt:null});
/** Read only. A malformed newer save never rolls back to an older campaign. */
export function readProgress(storage){
  let raw;try{raw=storage.getItem(PROGRESS_KEY);}catch{return null;}
  if(raw!==null&&raw!==undefined){
    try{
      const value=JSON.parse(raw);if(value?.version!==3)return null;
      const point=canonicalPoint(value.chapter,value.checkpoint);
      return point?snapshot(point,value.savedAt):null;
    }catch{return null;}
  }
  // Import the preserved, published V2 reader: V35 Chapter 01 has a new key.
  const previous=readPreviousProgress(storage);if(!previous)return null;
  const point=canonicalPoint(previous.chapter,previous.checkpoint);
  // The old open-door save predates the new bird/blackout sequence. Resume at
  // its nearby observation beat; a V3 control-open save remains fully open.
  if(point?.chapter===2&&point.checkpoint==='control-open')point.checkpoint='cctv-seen';
  return point?snapshot(point,previous.savedAt):null;
}
/** Only the V3 key is written, preserving the original playable version. */
export function writeProgress(storage,chapter,checkpoint){
  const point=canonicalPoint(chapter,checkpoint);if(!point)return false;
  try{storage.setItem(PROGRESS_KEY,JSON.stringify(snapshot(point,new Date().toISOString())));return true;}catch{return false;}
}
