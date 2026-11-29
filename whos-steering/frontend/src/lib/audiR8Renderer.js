import { audiB9Configuration } from './audiB9Configuration';
import { resolvePreviewColor } from './previewColor';
import { drawUrusPair, loadUrusTexture, makeUrusTexture } from './urusPaddles';

const folder = '/models/audi-r8/';
const images = new Map();
function image(url) {
  if (!images.has(url)) {
    const img = new Image();
    img.src = url;
    images.set(url, img.decode().then(() => img).catch(() => { images.delete(url); return null; }));
  }
  return images.get(url);
}

// Material IDs and illumination are registered to the 1000px front photograph.
// Texture samples are mapped in rim coordinates, with a separate planar hub.
const maps = new Map();
async function pixels(url) {
  if (!maps.has(url)) maps.set(url,image(url).then(img=>{
    if(!img)throw new Error('Missing R8 material map '+url);
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
    return ctx.getImageData(0,0,img.width,img.height);
  }).catch(error=>{maps.delete(url);throw error;}));
  return maps.get(url);
}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
const materialFiles = {
  'Smooth Leather': 'leather.webp',
  'Perforated Leather': 'perforated.webp',
  'Forged Carbon': 'flakes.webp',
};

function linearChannel(channel) {
  const value = channel / 255;
  return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
}

async function finish(part, selected, shapeFolder) {
  const color = rgb(part.color);
  // Each registered map comes from the corresponding front-facing B9 mesh
  // under its configurator's studio lighting. Shading is already in the bake.
  if (part.material === 'Classic Carbon' || part.material === 'Matte Carbon') {
    const channels = color.map(linearChannel);
    const brightest = Math.max(...channels);
    const neutral = brightest < .005 || brightest - Math.min(...channels) < .035;
    return {
      material: part.material,
      weights: channels.map(value => neutral ? 1 : Math.sqrt(value / brightest)),
      registered: (await pixels(shapeFolder + 'b9-carbon.webp')).data,
    };
  }
  if (part.material === 'Alcantara') {
    const file = selected ? 'b9-alcantara.webp' : 'b9-alcantara-default.webp';
    // RGB holds the B9's response to #111, #666 and white respectively.
    const offsets = color.map(value => selected && value > 102 ? 1 : 0);
    const weights = color.map((value, c) => {
      if (!selected) return 0;
      return offsets[c] ? (value - 102) / 153 : (value - 17) / 85;
    });
    return { material: part.material, offsets, weights, registered: (await pixels(shapeFolder + file)).data };
  }
  const url = part.material === 'Honeycomb Carbon' ? '/HoneyComb.jpeg' : folder + (materialFiles[part.material] || 'leather.webp');
  return { color, material: part.material, map: await pixels(url) };
}

function paintB9Finish(data, i, part) {
  const map = part.registered;
  if (part.material === 'Matte Carbon') {
    data[i] = data[i + 1] = data[i + 2] = map[i + 1];
  } else if (part.material === 'Classic Carbon') {
    // The blue B9 bake isolates the neutral reflection in its red channel.
    const reflection = map[i + 2];
    for (let c = 0; c < 3; c++) data[i + c] = reflection + (map[i] - reflection) * part.weights[c];
  } else {
    for (let c = 0; c < 3; c++) {
      const index = i + part.offsets[c];
      data[i + c] = map[index] + (map[index + 1] - map[index]) * part.weights[c];
    }
  }
}
function sample(map,u,v){
  const x=((Math.floor(u)%map.width)+map.width)%map.width,y=((Math.floor(v)%map.height)+map.height)%map.height;
  return (y*map.width+x)*4;
}
function paint(data,i,part,x,y,shade,source,hub,sportsRim) {
  if (part.registered) {
    paintB9Finish(data, i, part);
    return;
  }
  const carbon=part.material.includes('Carbon'),m=part.map;
  const angle=Math.atan2(y-473,x-500),radius=Math.hypot(x-500,y-473);
  const u=hub?x:angle*350,v=hub?y:radius;
  const scale=part.material==='Forged Carbon' ? 1.45 : part.material==='Honeycomb Carbon' ? 3 : sportsRim && carbon ? 1.65 : 5;
  const t=sample(m,u*scale,v*scale),grain=m.data[t];
  for(let c=0;c<3;c++){
    if(sportsRim && carbon){
      const forged=part.material==='Forged Carbon';
      const fiber=forged ? grain*.64 : Math.max(5,grain-14)*1.38;
      const reflection=Math.max(0,source-shade);
      data[i+c]=(9+fiber+part.color[c]*fiber/100)*shade/70+reflection;
    }else if(carbon){
      const reflection=Math.max(0,shade-58)*1.65;
      data[i+c]=(8+grain*.41+part.color[c]*grain/250)*shade/70+reflection;
    }else{
      const relief=(grain-100)*(part.material==='Perforated Leather'?.60:.16);
      const detail=hub?Math.max(-32,Math.min(24,(source-shade)*.72)):0;
      data[i+c]=part.color[c]*(.24+Math.min(1.0,shade/105))+shade*.30+relief+detail;
    }
  }
}
export async function drawR8(ctx,cfg) {
  const a=audiB9Configuration(cfg,resolvePreviewColor);
  const sportsShape=cfg.wheelStyle==='Sport';
  const shapeFolder = folder + (sportsShape ? 'sports-' : '');
  const sport=cfg.paddleShifters==='Sport Style', coloredPaddle=sport||a.urus;
  const [regions,top,side,cover,led,badge,blade,magnetic,trim,stock]=await Promise.all([
    pixels(shapeFolder+'surfaces.png'), finish(a.top, a.topColorSelected, shapeFolder),
    finish(a.side, a.sideColorSelected, shapeFolder), cfg.airbagCompat && finish(a.airbag, a.coverColorSelected, shapeFolder),
    a.led&&pixels(folder+'display.webp'),a.badge!=='R8' && pixels(folder+(a.badge==='S'?'badge-s.webp':'badge-rs.webp')),
    coloredPaddle&&loadUrusTexture(cfg.urusPaddleColor).catch(()=>null),
    a.magnetic&&image(cfg.paddleLength==='Long'?'/magnetic-long.svg':'/magnetic-short.svg'),
    pixels(cfg.completeTrim==='Chrome' ? folder+'chrome.webp' : shapeFolder+'b9-carbon.webp'),
    !sport&&!a.urus&&!a.magnetic&&image(folder+(cfg.paddleFinish==='Stealth'?'stock-black.webp':'stock.webp')),
  ]);
  const texture=coloredPaddle&&makeUrusTexture(cfg.urusPaddleColor,blade);
  const paddleMap=sport&&texture.getContext('2d').getImageData(0,0,texture.width,texture.height);
  const frame=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height),d=frame.data,m=regions.data;
  const seam=rgb(a.stitch),coverSeam=rgb(a.airbagStitch),logo=rgb(a.logo),stripes=a.stripes.map(rgb);
  const ledCenters = new Float32Array(frame.width);
  if (led) {
    for (let x=302; x<699; x++) {
      let first=-1, last=-1;
      for (let y=90; y<260; y++) {
        const i=(y*frame.width+x)*4;
        if (m[i]===1 && d[i+3]>200) {
          if (first<0) first=y;
          last=y;
        } else if (first>=0) break;
      }
      ledCenters[x]=(first+last)/2;
    }
  }
  for(let i=0;i<d.length;i+=4){
    if(!d[i+3])continue;
    const id=m[i],shade=m[i+1],thread=m[i+2]/255,source=d[i],x=i/4%frame.width,y=Math.floor(i/4/frame.width);
    if(id===1 || id===2 || (id===4 && cover))paint(d,i,id===1?top:id===2?side:cover,x,y,shade,source,id===4,sportsShape && id!==4);
    if (id===3) {
      for (let c=0; c<3; c++) d[i+c] = trim.data[cfg.completeTrim==='Chrome' ? i+c : i];
    }
    if(id===9 && a.logoColorSelected)for(let c=0;c<3;c++)d[i+c]=logo[c]*(.12+source/123)+source*.45;
    if(thread && ((id===4&&cover)||(id===2&&a.stitchColorSelected))){
      const color=id===4?coverSeam:seam;
      for(let c=0;c<3;c++)d[i+c]=d[i+c]*(1-thread)+thread*(color[c]*(.46+source/170)+source*.21);
    }
    if((id===5||id===6)&&(!cfg.startStopButtons||(id===6&&cfg.buttonConfiguration!=='R8 configuration')))d[i+3]=0;
    if(id===7){
      if(!sport)d[i+3]=0;
      else {const t=sample(paddleMap,x*2,y*2);for(let c=0;c<3;c++)d[i+c]=paddleMap.data[t+c]*(.37+source/160)+source*.36;}
    }
    if(id===8 && badge){
      const v=Math.max(0,Math.min(.999,(y-745)/23));
      const u=Math.max(0,Math.min(.999,(x-473+7*v)/61));
      const t=sample(badge,u*badge.width,v*badge.height);
      for(let c=0;c<3;c++)d[i+c]=badge.data[t+3]?badge.data[t+c]:32;
    }
    if(id===1 && y<250){
      const u=(x-500)/198,center=ledCenters[x];
      if(led && Math.abs(u)<1 && Math.abs(y-center)<15){
        const t=sample(led,(u+1)*.5*led.width,(y-center+15)/30*led.height);
        for(let c=0;c<3;c++)d[i+c]=led.data[t+c];
      }else if(!led && stripes.length && x>=490 && x<510){
        const color=stripes[Math.floor((x-490)*stripes.length/20)];
        for(let c=0;c<3;c++)d[i+c]=color[c]*(.46+shade/130)+shade*.27;
      }
    }
  }
  ctx.putImageData(frame,0,0);
  if(sport)return;
  const back=document.createElement('canvas');back.width=920;back.height=830;
  const bc=back.getContext('2d');
  if(a.urus)drawUrusPair(bc,back,cfg.urusPaddleColor,texture,{y:.52,spread:.25});
  else if(magnetic)bc.drawImage(magnetic,0,0,920,830);
  else if(stock){
    ctx.save();ctx.globalCompositeOperation='destination-over';ctx.drawImage(stock,203,373,590,87);ctx.restore();return;
  }
  ctx.save();ctx.globalCompositeOperation='destination-over';ctx.drawImage(back,110,101,780,718);ctx.restore();
}
