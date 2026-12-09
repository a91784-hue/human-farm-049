import {CHECKPOINTS as CHAPTER_ONE_CHECKPOINTS} from '../chapter01/state.js';
import {CORRIDOR_CHECKPOINTS} from '../chapter02/state.js';
import {CONTROL_CHECKPOINTS} from '../chapter03/state.js';
import {FARM_CHECKPOINTS} from '../chapter04/state.js';
import {FINAL_CHECKPOINTS} from '../chapter05/state.js';
import {readProgress as readPreviousProgress} from '../../v50/shared/progress.js';

export const PROGRESS_KEY='human-farm:v60:progress:v1';
function canonicalPoint(chapter,checkpoint){
  if(typeof checkpoint!=='string')return null;
  if(chapter===1&&CHAPTER_ONE_CHECKPOINTS.includes(checkpoint))return checkpoint==='complete'?{chapter:2,checkpoint:'corridor-enter'}:{chapter,checkpoint};
  if(chapter===2&&CORRIDOR_CHECKPOINTS.includes(checkpoint))return checkpoint==='chapter02-complete'?{chapter:3,checkpoint:'control-enter'}:{chapter,checkpoint};
  if(chapter===3&&CONTROL_CHECKPOINTS.includes(checkpoint))return checkpoint==='chapter03-complete'?{chapter:4,checkpoint:'farm-threshold'}:{chapter,checkpoint};
  if(chapter===4&&FARM_CHECKPOINTS.includes(checkpoint))return checkpoint==='chapter04-complete'?{chapter:5,checkpoint:'final-stairs'}:{chapter,checkpoint};
  if(chapter===5&&FINAL_CHECKPOINTS.includes(checkpoint))return {chapter,checkpoint};
  return null;
}
const snapshot=(point,savedAt)=>({version:1,...point,savedAt:typeof savedAt==='string'?savedAt:null});
/** Isolated full-campaign playtest; V45/V40/V35/V3 saves are read without writes. */
export function readProgress(storage){
  let raw;try{raw=storage.getItem(PROGRESS_KEY);}catch{return null;}
  if(raw!==null&&raw!==undefined){
    try{
      const value=JSON.parse(raw);if(value?.version!==1)return null;
      const point=canonicalPoint(value.chapter,value.checkpoint);return point?snapshot(point,value.savedAt):null;
    }catch{return null;}
  }
  const previous=readPreviousProgress(storage);if(!previous)return null;
  const point=canonicalPoint(previous.chapter,previous.checkpoint);return point?snapshot(point,previous.savedAt):null;
}
export function writeProgress(storage,chapter,checkpoint){
  const point=canonicalPoint(chapter,checkpoint);if(!point)return false;
  try{storage.setItem(PROGRESS_KEY,JSON.stringify(snapshot(point,new Date().toISOString())));return true;}catch{return false;}
}
