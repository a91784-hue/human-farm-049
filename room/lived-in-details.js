import * as THREE from 'room-module-2';
import {mergeGeometries} from 'room-module-22';

// Small manufactured belongings, authored in metres. Existing GLB furniture,
// cloth and circulation remain untouched. No additional lights or render passes.
export const detailMetadata = {
  author: 'Human Farm project',
  source: 'Original metric geometry authored for this room',
  runtimeTextures: 'One 64 x 64 fabric-height texture, generated once',
  visualVerification: false
};

export function addLivedInDetails(scene) {
  const group = new THREE.Group();
  group.name = 'everyday_belongings';
  const batches = new Map();
  const materials = {};
  function material(name, color, roughness = .78, metalness = 0) {
    const m = new THREE.MeshStandardMaterial({name, color, roughness, metalness});
    materials[name] = m;
    return m;
  }
  const charcoal = material('soft_charcoal_plastic', '#242825', .81);
  const cableRubber = material('matte_cable_rubber', '#181b19', .94);
  const ceramic = material('warm_ivory_plastic', '#c5c4ba', .8);
  const graphite = material('phone_anodized_graphite', '#343936', .4, .65);
  const glass = material('phone_dark_glass', '#101816', .25, .12);
  const paper = material('offwhite_paper_and_label', '#d2cfc4', .96);
  const metal = material('brushed_small_metal', '#818984', .5, .78);
  const rug = material('olive_grey_low_pile_rug', '#62645a', 1);
  const translucentPlastic = material('milky_utility_bottle', '#aeb5aa', .72);
  const binMaterial = material('warm_grey_bin', '#74756a', .92);
  const pet = material('clear_ribbed_pet', '#d6e3dd', .2);
  pet.transparent=true;pet.opacity=.38;pet.depthWrite=false;
  const water = material('bottled_water', '#cadfd9', .12);
  water.transparent=true;water.opacity=.13;water.depthWrite=false;

  function place(geometry, mat, position = [0,0,0], rotation = [0,0,0]) {
    geometry.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(1,1,1)));
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    // All batches use the same attribute layout, including lathe/tube meshes.
    for (const name of Object.keys(g.attributes)) {
      if (!['position','normal','uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(g);
  }
  function rounded(width, height, depth, radius, mat, position, rotation = [0,0,0]) {
    const x=-width/2, y=-height/2, r=Math.min(radius,width*.45,height*.45);
    const shape=new THREE.Shape();
    shape.moveTo(x+r,y);shape.lineTo(x+width-r,y);
    shape.quadraticCurveTo(x+width,y,x+width,y+r);
    shape.lineTo(x+width,y+height-r);
    shape.quadraticCurveTo(x+width,y+height,x+width-r,y+height);
    shape.lineTo(x+r,y+height);shape.quadraticCurveTo(x,y+height,x,y+height-r);
    shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);
    const bevel=Math.min(.001,depth*.08);
    const g=new THREE.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:4,
      bevelEnabled:true,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel});
    g.translate(0,0,-depth/2);
    place(g,mat,position,rotation);
  }
  const horizontal = [-Math.PI/2,0,0];
  function cylinder(radiusTop,radiusBottom,height,mat,position,segments=16) {
    place(new THREE.CylinderGeometry(radiusTop,radiusBottom,height,segments,1),mat,position);
  }
  function cable(points,radius=.0021,segments=32) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'centripetal');
    place(new THREE.TubeGeometry(curve,segments,radius,5,false),cableRubber);
  }
  function lathe(profile,mat,position,segments=24) {
    place(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),segments),mat,position);
  }

  // Phone lies at the front/right of the desk workspace. Its dark screen adds
  // no fake screen illumination; cable exits the lower USB-C port.
  const phone=[-1.075,.755,4.84];
  rounded(.073,.155,.008,.009,graphite,phone,horizontal);
  rounded(.067,.142,.0007,.007,glass,[-1.075,.7598,4.839],horizontal);
  rounded(.011,.0018,.001,.0005,cableRubber,[-1.075,.7555,4.918]);
  rounded(.012,.005,.010,.002,cableRubber,[-1.075,.7555,4.922]);
  rounded(.015,.0012,.0003,.0004,charcoal,[-1.075,.7603,4.778],horizontal);
  // USB cable stays above the desk until passing the physical edge, then
  // hangs in the 25 mm wall gap. The last point touches the charger's port.
  cable([
    [-1.075,.7555,4.927],[-1.078,.764,4.95],[-1.16,.765,4.988],
    [-1.38,.764,5.005],[-1.65,.763,5.008],[-1.728,.753,5.008],
    [-1.736,.69,5.008],[-1.736,.37,5.005],[-1.72,.12,4.95],
    [-1.61,.075,4.89],[-1.54,.095,4.81]
  ],.0015,52);


  // A closed paperback occupies the front-left corner of the desk, separated
  // from the authored notebooks on the right. Covers, spine and page edges
  // have physical thickness; no title or decorative text is invented.
  rounded(.142,.212,.0013,.002,charcoal,[-1.55,.7513,4.22],horizontal);
  rounded(.136,.206,.016,.001,paper,[-1.549,.7605,4.22],horizontal);
  rounded(.142,.212,.0013,.002,charcoal,[-1.55,.7697,4.22],horizontal);
  rounded(.210,.019,.002,.001,charcoal,[-1.620,.7605,4.22],[0,Math.PI/2,0]);
  for(let i=0;i<5;i++){
    place(new THREE.BoxGeometry(.00025,.00018,.196),ceramic,
      [-1.4807,.7545+i*.0027,4.22]);
  }

  // Three-outlet power strip: recessed cups and pin sockets, switch, a plugged
  // charger, and one grounded mains cable to the existing wall outlet.
  rounded(.068,.255,.035,.012,ceramic,[-1.54,.022,4.75],horizontal);
  for (const z of [4.69,4.75,4.81]) {
    cylinder(.022,.022,.0014,charcoal,[-1.54,.0405,z],20);
    cylinder(.0198,.0198,.0015,ceramic,[-1.54,.0415,z],20);
    for (const x of [-1.55,-1.53]) cylinder(.0023,.0023,.0017,cableRubber,[x,.0427,z],8);
    rounded(.006,.003,.001,.0005,metal,[-1.54,.043,z+.017],horizontal);
    rounded(.006,.003,.001,.0005,metal,[-1.54,.043,z-.017],horizontal);
  }
  rounded(.025,.019,.003,.003,charcoal,[-1.54,.041,4.644],horizontal);
  // The switch is non-emissive; the room gains no arbitrary light sources.
  rounded(.018,.012,.001,.002,graphite,[-1.54,.0432,4.644],horizontal);
  rounded(.046,.040,.050,.005,charcoal,[-1.54,.067,4.81],horizontal);
  rounded(.012,.005,.001,.001,cableRubber,[-1.54,.093,4.81],horizontal);
  // Real wall plug is seated on the exposed face of the existing socket.
  rounded(.036,.038,.033,.006,ceramic,[-1.721,.30,4.76],[0,Math.PI/2,0]);
  cable([
    [-1.54,.021,4.623],[-1.60,.016,4.59],[-1.69,.012,4.60],
    [-1.711,.022,4.70],[-1.709,.08,4.755],[-1.704,.21,4.76],
    [-1.701,.30,4.76]
  ],.003,35);

  // A low rug sits along the bedside rather than under furniture. It is only
  // 8 mm high, is walkable, and does not change the collision route.
  const pixels=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const i=(y*64+x)*4;
    const hash=((x*73856093)^(y*19349663))>>>0;
    const value=130+((x+y)%2?18:-18)+(hash%17)-8;
    pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=255;
  }
  const fabric=new THREE.DataTexture(pixels,64,64,THREE.RGBAFormat);
  fabric.name='low_pile_micro_height';fabric.colorSpace=THREE.NoColorSpace;
  fabric.wrapS=fabric.wrapT=THREE.RepeatWrapping;fabric.repeat.set(28,42);
  fabric.magFilter=THREE.LinearFilter;fabric.minFilter=THREE.LinearMipmapLinearFilter;
  fabric.generateMipmaps=true;fabric.needsUpdate=true;
  rug.bumpMap=fabric;rug.bumpScale=.0006;
  rounded(.64,.95,.004,.027,charcoal,[-.10,.0027,3.60],horizontal);
  rounded(.628,.938,.0035,.023,rug,[-.10,.0065,3.60],horizontal);

  // Waste bin occupies the gap between wardrobe and desk, outside the aisle.
  // The lathed cross-section includes a thick rolled rim and visible interior.
  const binPosition=[-1.48,0,3.66];
  lathe([
    [0,.004],[.090,.004],[.102,.015],[.123,.271],
    [.124,.282],[.122,.291],[.117,.294],[.112,.290],
    [.111,.281],[.093,.025],[0,.025]
  ],binMaterial,binPosition,32);
  // A small crumpled paper ball sits below the rim without clipping the base.
  place(new THREE.IcosahedronGeometry(.037,1),paper,[-1.46,.064,3.67],[.4,.8,.1]);
  place(new THREE.IcosahedronGeometry(.025,1),paper,[-1.51,.052,3.63],[.1,.3,.7]);

  // Kitchen handwash bottle and a compact folded-paper pack use counter
  // space away from the sink/workflow and from the existing drink bottle.
  const handwash=[1.53,.858,2.81];
  lathe([[0,0],[.024,0],[.029,.008],[.029,.098],
    [.025,.112],[.012,.118],[.012,.132],[0,.132]],translucentPlastic,handwash,24);
  cylinder(.016,.016,.014,charcoal,[1.53,.992,2.81],16);
  cylinder(.006,.006,.016,ceramic,[1.53,1.007,2.81],12);
  rounded(.054,.013,.013,.004,ceramic,[1.513,1.02,2.81]);
  rounded(.030,.042,.0008,.003,paper,[1.5006,.917,2.81],[0,-Math.PI/2,0]);
  // Small paper pack, including the open dispenser slot. No visible branding.
  rounded(.125,.09,.036,.008,ceramic,[1.36,.877,2.88],horizontal);
  rounded(.069,.009,.001,.003,charcoal,[1.36,.896,2.88],horizontal);
  rounded(.044,.032,.0012,.003,paper,[1.36,.901,2.875],[-1.25,0,.15]);


  // A separate 500 ml PET water bottle supplements the existing opaque
  // tumbler. Molded ribs and shoulders are geometry, with an inner water
  // surface; alpha shading avoids a transmission framebuffer.
  const waterBottle=[1.15,.858,2.73];
  lathe([
    [0,.004],[.018,.004],[.025,.001],[.029,.004],[.031,.013],
    [.032,.025],[.0308,.032],[.032,.038],[.0312,.047],
    [.032,.054],[.032,.114],[.0308,.122],[.032,.128],
    [.0308,.136],[.032,.142],[.0315,.151],[.028,.163],
    [.022,.174],[.012,.183],[.0105,.190],[.0105,.198],
    [.009,.199],[.009,.192]
  ],pet,waterBottle,24);
  lathe([[0,.009],[.027,.009],[.0295,.139],[.0288,.146],[0,.146]],
    water,waterBottle,24);
  // Plain unbranded paper sleeve, screw cap and tamper-evident neck ring.
  place(new THREE.CylinderGeometry(.0323,.0323,.043,24,1,true),
    paper,[1.15,.944,2.73]);
  cylinder(.0117,.0117,.004,ceramic,[1.15,1.052,2.73],24);
  cylinder(.0125,.0125,.012,ceramic,[1.15,1.060,2.73],24);
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10;
    place(new THREE.BoxGeometry(.0014,.009,.0013),ceramic,
      [1.15+Math.sin(a)*.0126,1.060,2.73+Math.cos(a)*.0126],[0,a,0]);
  }

  let triangles=0;
  for(const [mat,geometries]of batches){
    const merged=mergeGeometries(geometries,false);
    if(!merged)throw new Error('Small-prop static merge failed: '+mat.name);
    merged.computeBoundingBox();merged.computeBoundingSphere();
    const mesh=new THREE.Mesh(merged,mat);
    mesh.name='belongings_'+mat.name;mesh.castShadow=!mat.transparent;mesh.receiveShadow=!mat.transparent;
    if(mat===water)mesh.renderOrder=1;if(mat===pet)mesh.renderOrder=2;
    group.add(mesh);triangles+=merged.getAttribute('position').count/3;
    geometries.forEach(g=>g.dispose());
  }
  scene.add(group);
  const colliders=[{id:'desk-side-waste-bin',minX:-1.606,maxX:-1.354,minZ:3.534,maxZ:3.786}];
  return{group,colliders,summary:{
    source:detailMetadata.source,staticBatches:batches.size,triangles,
    textureCount:1,texturePixels:4096,extraLights:0,
    items:['smartphone','connected USB cable','three-outlet power strip',
      'wall plug and mains cable','low-pile bedside rug','open waste bin',
      'handwash pump','paper dispenser','ribbed PET water bottle','closed paperback'],
    constraints:'Aisle remains clear; rug is walkable; bin has its own collider.',
    visualVerified:false
  }};
}
