// Source-only preview preparation. Requires Node.js 18+.
// Keeps the deployed index.html intact; produces room-preview.html for GPU QA.
import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const file=path=>resolve(root,path);
const clothes={
  path:'assets/pile-of-clothes-lyricizt.glb',
  url:'https://raw.githubusercontent.com/tejesh-zephaniah/project-signal/5399e52f1e7a7d8d98b4333b1aec255917941660/models/items/pile_of_clothes.glb',
  sha:'fb0fd8dfa3d8d3a1d0a391ebf34ce7e28510a282'
};
const blobSHA=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
let bytes;
try{bytes=await readFile(file(clothes.path));}catch(error){if(error.code!=='ENOENT')throw error;}
if(!bytes){
  const response=await fetch(clothes.url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Clothes asset download failed: HTTP '+response.status);
  bytes=Buffer.from(await response.arrayBuffer());
}
if(blobSHA(bytes)!==clothes.sha)throw Error('Clothes asset does not match the pinned, verified source. Preview was not generated.');
if(bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid clothes GLB');
await writeFile(file(clothes.path),bytes);
let html=await readFile(file('index.html'),'utf8');
const importsMatch=html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
const modelsMatch=html.match(/window\.__ROOM_MODELS__=([\s\S]*?);window\.__ROOM_RESOURCES__/);
const resourceMatch=html.match(/window\.__ROOM_RESOURCES__=([\s\S]*?);?\s*<\/script>/);
if(!importsMatch||!modelsMatch||!resourceMatch)throw Error('The baseline room bundle has an unexpected structure.');
const map=JSON.parse(importsMatch[1]),models=JSON.parse(modelsMatch[1]),resources=JSON.parse(resourceMatch[1]);
const modulePaths={
  'room-module-1':'./room/main.js',
  'room-module-4':'./room/architecture.js',
  'room-module-5':'./room/curtains.js',
  'room-module-7':'./room/cinematic-pipeline.js'
};
for(const [id,path]of Object.entries(modulePaths)){
  await access(file(path));map.imports[id]=path+'?v=03.2-preview';
}
for(const path of ['room/art-direction.js','room/lived-in-details.js','assets/office-chair-shaheer.glb','assets/slippers-isa.glb'])await access(file(path));
const byID=id=>{const item=models.find(m=>m.id===id);if(!item)throw Error('Missing original model: '+id);return item;};
const chair=byID('chair');
chair.file='furniture/office-chair-shaheer.glb';chair.title='검은색 사무용 의자';
chair.position=[-.85,0,4.55];chair.rotation=[0,-Math.PI/2,0];chair.scale=.95;
chair.collider={id:'chair',minX:-1.167301,maxX:-.532699,minZ:4.300681,maxZ:4.799319};
chair.credit={
  author:'Shaheer Patel',
  url:'https://sketchfab.com/3d-models/computer-table-setup-433ba7db64084594817dea0b2901c203',
  license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
  sources:[{label:'Pinned source mirror',url:'https://github.com/ayatyeah/ddc_landing/blob/6d77b3c12b1438314d3e0e4079918e19ca753cbd/ddc-admin/public/computer_table_setup.glb'}],
  changes:'Extracted the original six chair meshes, preserving 18 position/normal/index accessors byte-for-byte. Pruned unrelated data; added one outer uniform normalization transform (1m high, floor origin, front +Z). Runtime uniform scale .95 and graphite material recoloring. 1596 triangles. Visual approval pending.'
};
const lamp=byID('lamp');lamp.title='짙은 회색 책상 스탠드';
Object.assign(lamp.light,{intensity:6.8,distance:4.5,angle:1.05,target:[-1.12,.745,4.97]});
byID('desk').title='어두운 목재 책상 · 모니터 · 키보드';
byID('fridge').title='회색 냉장고';
const modifications={
  desk:'Runtime dark-wood finish uses 256px derivatives of existing CC0 Poly Haven wood diffuse/normal/roughness maps; original authored desk geometry is unchanged.',
  lamp:'Runtime body map desaturation and graphite tint; original normals/ARM maps preserved; bulb stays warm.',
  bed:'Runtime per-mesh olive comforter and gray sheet/pillow tint, retaining original cloth folds and PBR maps.',
  curtain:'Runtime warm-gray recolor plus separate original 128px woven normal and roughness maps.',
  fridge:'Runtime neutral-gray recolor/desaturation while retaining source markings and normal/ARM detail.'
};
for(const [id,note]of Object.entries(modifications)){const item=byID(id);item.credit.changes+=' '+note;}
models.push({
  id:'discarded-clothes',file:'furniture/pile-of-clothes-lyricizt.glb',title:'벗어놓은 옷',
  normalize:{height:.075},position:[-.78,.005,3.64],rotation:[0,0,0],
  credit:{author:'lyricizt',url:'https://sketchfab.com/3d-models/pile-of-clothes-7b427315315a42b0a73939fe453314a5',
    license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
    sources:[{label:'Pinned source mirror',url:'https://github.com/tejesh-zephaniah/project-signal/blob/5399e52f1e7a7d8d98b4333b1aec255917941660/models/items/pile_of_clothes.glb'}],
    changes:'Exact original GLB bytes; runtime uniform height normalization .075m, centering/grounding and muted fabric tint. 7034 source triangles. Visual approval pending.'}
},{
  id:'slippers',file:'furniture/slippers-isa.glb',title:'침대 옆 실내 슬리퍼 · 한 켤레',
  normalize:{height:.075},position:[.12,.008,4.18],rotation:[0,.08,0],
  credit:{author:'Isa Lousberg',url:'https://poly.pizza/m/XV1WqNYen3',license:'CC0 1.0',
    licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',
    sources:[{label:'Source mirror',url:'https://github.com/mobcat40/ComfyUI-PromptChain/blob/main/js/assets/props/shoe_slippers.glb'}],
    changes:'Exact original GLB bytes, one authored pair (not duplicated), 360 triangles; runtime uniform normalization and gray material. Visual approval pending.'}
});
Object.assign(resources,{
  'office-chair-shaheer.glb':'./assets/office-chair-shaheer.glb',
  'pile-of-clothes-lyricizt.glb':'./assets/pile-of-clothes-lyricizt.glb',
  'slippers-isa.glb':'./assets/slippers-isa.glb'
});
for(const item of models)await access(file(resources[item.file.split('/').pop()]));
html=html.replace(importsMatch[0],'<script type="importmap">'+JSON.stringify(map)+'</script>');
html=html.replace(modelsMatch[0],'window.__ROOM_MODELS__='+JSON.stringify(models)+';window.__ROOM_RESOURCES__');
html=html.replace(resourceMatch[0],'window.__ROOM_RESOURCES__='+JSON.stringify(resources)+';</script>');
html=html.replace('ROOM STUDY / 03.1','ROOM STUDY / 03.2');
html=html.replace('실내 / 관찰실 대비','스탠드 중심 · 천장등 꺼짐');
html=html.replace('<button id="enter" class="primary">방 둘러보기 <span>↗</span></button>','<button id="enter" class="primary">방 둘러보기</button>');
html=html.replace('<label>시야각 <input','<label>화면 효과 <input id="screen-effects" type="checkbox" checked></label><label>미세한 카메라 움직임 <input id="camera-motion" type="checkbox" checked></label>\n<label>시야각 <input');
html=html.replace('source:\'V3 room graphics optimization\'','source:\'V3 room atmosphere source preview\'');
html=html.replace('싱글 침구와 가구를 배치한 그래픽 기술 데모입니다.','조명과 생활 소품을 다듬은 원룸 검수용 버전입니다.');
const ledgerMatch=html.match(/<script id="room-license-ledger" type="application\/json">([\s\S]*?)<\/script>/);
if(ledgerMatch){
  const ledger=JSON.parse(ledgerMatch[1]);
  ledger.assets.atmosphereAdditions=models.filter(m=>['chair','discarded-clothes','slippers'].includes(m.id)).map(m=>({id:m.id,...m.credit}));
  ledger.assets.runtimeAtmosphereChanges=modifications;
  html=html.replace(ledgerMatch[0],'<script id="room-license-ledger" type="application/json">'+JSON.stringify(ledger)+'</script>');
}
if(!html.includes('id="screen-effects"')||!html.includes('id="camera-motion"'))throw Error('Could not add review controls.');
await writeFile(file('room-preview.html'),html);
console.log('Prepared room-preview.html. index.html remains the deployed baseline.');
console.log('Serve this repository over HTTP and open /room-preview.html for visual and FPS validation.');
console.log('No screenshot, shader, visual-quality or FPS claim is established by this preparation step.');
