// Shared worn stencils: one avian eye mark, human/food/gate signs and numbers.
// All factories draw into existing atlases, so the visual language adds no draw calls.
export function drawFacilitySymbol(ctx,cx,cy,size,kind='eye',color='#b7b49b'){
  ctx.save();ctx.translate(cx,cy);ctx.scale(size,size);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=.062;ctx.lineCap='square';ctx.lineJoin='miter';
  if(kind==='eye'||kind==='bird'){
    ctx.beginPath();ctx.moveTo(-.43,0);ctx.lineTo(-.16,-.2);ctx.lineTo(.17,-.2);ctx.lineTo(.43,0);ctx.lineTo(.17,.2);ctx.lineTo(-.16,.2);ctx.closePath();ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,.084,0,Math.PI*2);ctx.fill();
    if(kind==='bird'){ctx.beginPath();ctx.moveTo(-.31,-.12);ctx.lineTo(-.46,-.35);ctx.lineTo(-.08,-.21);ctx.moveTo(.28,.14);ctx.lineTo(.48,.29);ctx.lineTo(.13,.22);ctx.stroke();}
  }else if(kind==='human'){
    ctx.beginPath();ctx.arc(0,-.28,.085,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(0,-.15);ctx.lineTo(0,.13);ctx.moveTo(-.2,-.03);ctx.lineTo(.2,-.03);ctx.moveTo(0,.1);ctx.lineTo(-.14,.36);ctx.moveTo(0,.1);ctx.lineTo(.14,.36);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-.35,-.43);ctx.lineTo(-.35,.43);ctx.moveTo(.35,-.43);ctx.lineTo(.35,.43);ctx.stroke();
  }else if(kind==='feed'){
    ctx.beginPath();ctx.moveTo(-.38,.03);ctx.lineTo(-.24,.3);ctx.lineTo(.24,.3);ctx.lineTo(.38,.03);ctx.closePath();ctx.stroke();ctx.beginPath();ctx.moveTo(0,-.35);ctx.lineTo(0,-.06);ctx.moveTo(-.1,-.17);ctx.lineTo(0,-.06);ctx.lineTo(.1,-.17);ctx.stroke();
  }else if(kind==='exit'||kind==='up'){
    ctx.beginPath();ctx.moveTo(-.32,.36);ctx.lineTo(-.32,-.36);ctx.lineTo(.12,-.36);ctx.lineTo(.12,.36);ctx.moveTo(-.08,0);ctx.lineTo(.45,0);ctx.lineTo(.28,-.17);ctx.moveTo(.45,0);ctx.lineTo(.28,.17);ctx.stroke();
    if(kind==='up'){ctx.beginPath();ctx.moveTo(-.24,.22);ctx.lineTo(-.12,.22);ctx.lineTo(-.12,.1);ctx.lineTo(0,.1);ctx.stroke();}
  }else if(kind==='lever'){
    ctx.beginPath();ctx.moveTo(-.34,.27);ctx.lineTo(.34,.27);ctx.moveTo(0,.27);ctx.lineTo(.19,-.22);ctx.stroke();ctx.beginPath();ctx.arc(.2,-.26,.075,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(-.05,-.05,.27,3.5,5.1);ctx.stroke();
  }else if(kind==='stop'){
    ctx.strokeRect(-.34,-.34,.68,.68);ctx.beginPath();ctx.moveTo(-.3,.3);ctx.lineTo(.3,-.3);ctx.stroke();
  }else if(kind==='record'){
    ctx.strokeRect(-.35,-.27,.7,.54);ctx.beginPath();ctx.arc(-.13,0,.11,0,Math.PI*2);ctx.arc(.16,0,.11,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}
export function drawFacilityTile(ctx,x,y,w,h,{symbol='eye',id='',paper=false,arrow=false}={}){
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.fillStyle=paper?'#9d9a7e':'#252d28';ctx.fillRect(x,y,w,h);
  // Abrasion is deliberately irregular and thin; never obscures identifying digits.
  let seed=Math.floor(x*13+y*17+w*23+h*29+symbol.length*71)|0;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;};
  for(let i=0;i<65;i++){ctx.fillStyle=i%3===0?'rgba(35,26,15,.23)':'rgba(172,157,119,.08)';ctx.fillRect(x+random()*w,y+random()*h,random()*w*.16+1,random()*3+1);}
  const ink=paper?'#393c2c':'#b5b49b';const iconSize=Math.min(h*.63,w*(id ? .34 : .65));
  drawFacilitySymbol(ctx,x+(id?w*.23:w*.5),y+h*.47,iconSize,symbol,ink);
  if(id){ctx.fillStyle=ink;ctx.font=`600 ${Math.min(h*.47,w*.25)}px monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(id),x+w*.67,y+h*.44,w*.56);}
  ctx.fillStyle=paper?'#464633':'#777963';for(let i=0;i<26;i++){const bw=i%5===0?3:i%3===0?2:1;ctx.fillRect(x+w*.13+i*w*.028,y+h*.83,bw,h*.08*(i%4===0?.75:1));}
  ctx.fillStyle='#6a4e31';ctx.fillRect(x+w*.03,y+h*.05,w*.014,h*.16);ctx.fillRect(x+w*.95,y+h*.78,w*.018,h*.12);
  if(arrow){ctx.strokeStyle=ink;ctx.lineWidth=Math.max(2,w*.012);ctx.beginPath();ctx.moveTo(x+w*.75,y+h*.66);ctx.lineTo(x+w*.9,y+h*.66);ctx.lineTo(x+w*.86,y+h*.61);ctx.stroke();}
  ctx.restore();
}
