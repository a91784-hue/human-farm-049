export const SETTINGS_KEY='human-farm:v60:settings:v1';
export const PREVIOUS_SETTINGS_KEY='human-farm:v50:settings:v1';
export const INTERMEDIATE_SETTINGS_KEY='human-farm:v40:settings:v1';
export const LEGACY_SETTINGS_KEY='human-farm:v35:settings:v1';
export const ORIGINAL_SETTINGS_KEY='human-farm:v3:settings:v1';
export const DEFAULT_SETTINGS=Object.freeze({volume:.65,sensitivity:1,brightness:1,quality:'high',subtitles:true,fov:55,film:true,vignette:.82,grain:.6,lens:.03,breathing:true,detectionAssist:true});

const number=(value,min,max,fallback)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
const boolean=(value,fallback)=>typeof value==='boolean'?value:fallback;
export function normalizeSettings(value={}){
  const s=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  return {
    volume:number(s.volume,0,1,.65),sensitivity:number(s.sensitivity,.5,2,1),brightness:number(s.brightness,.65,1.35,1),
    quality:['high','medium','low'].includes(s.quality)?s.quality:'high',subtitles:boolean(s.subtitles,true),
    fov:number(s.fov,54,58,55),film:boolean(s.film,true),vignette:number(s.vignette,0,1,.82),grain:number(s.grain,0,1,.6),lens:number(s.lens,0,.08,.03),breathing:boolean(s.breathing,true),detectionAssist:boolean(s.detectionAssist,true)
  };
}
function parse(storage,key){
  try{const value=JSON.parse(storage?.getItem(key));return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}
}
// Migration is read-only. Flashlight on/off belongs to gameplay state, never saved preferences.
export function readSettings(storage){return normalizeSettings(parse(storage,SETTINGS_KEY)??parse(storage,PREVIOUS_SETTINGS_KEY)??parse(storage,INTERMEDIATE_SETTINGS_KEY)??parse(storage,LEGACY_SETTINGS_KEY)??parse(storage,ORIGINAL_SETTINGS_KEY));}
export function writeSettings(storage,settings){
  try{storage.setItem(SETTINGS_KEY,JSON.stringify(normalizeSettings(settings)));return true;}catch{return false;}
}
