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
function pair(ctx,draw){draw();ctx.save();ctx.translate(460,0);ctx.scale(-1,1);draw();ctx.restore();}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
const materialFiles={
  'Smooth Leather':'leather.webp','Perforated Leather':'perforated.webp',Alcantara:'alcantara.webp',
  'Classic Carbon':'weave.webp','Forged Carbon':'flakes.webp','Matte Carbon':'weave.webp',
};
async function finish(part) {
  const url=part.material==='Honeycomb Carbon'?'/HoneyComb.jpeg':folder+(materialFiles[part.material]||'leather.webp');
  return {color:rgb(part.color),material:part.material,map:await pixels(url)};
}
function sample(map,u,v){
  const x=((Math.floor(u)%map.width)+map.width)%map.width,y=((Math.floor(v)%map.height)+map.height)%map.height;
  return (y*map.width+x)*4;
}
function paint(data,i,part,x,y,shade,source,hub) {
  const carbon=part.material.includes('Carbon'),m=part.map;
  const angle=Math.atan2(y-473,x-500),radius=Math.hypot(x-500,y-473);
  const u=hub?x:angle*350,v=hub?y:radius;
  const scale=part.material==='Forged Carbon'?1.45:part.material==='Honeycomb Carbon'?3:5;
  const t=sample(m,u*scale,v*scale),grain=m.data[t];
  for(let c=0;c<3;c++){
    if(carbon){
      const matte=part.material==='Matte Carbon';
      const light=shade/70;
      const reflection=matte?0:Math.max(0,shade-58)*1.65;
      const weave=part.material==='Classic Carbon'?Math.max(-23,Math.min(58,source-shade))*.8:0;
      data[i+c]=(8+grain*(matte?.22:.41)+part.color[c]*grain/250)*light+reflection+weave;
    }else{
      const relief=(grain-100)*(part.material==='Perforated Leather'?.60:.16);
      const detail=hub?Math.max(-32,Math.min(24,(source-shade)*.72)):0;
      data[i+c]=part.color[c]*(.24+Math.min(1.0,shade/105))+shade*.30+relief+detail;
    }
  }
}
function stockPair(ctx,finish) {
  const blade=new Path2D('M115 157Q121 152 125 161L119 222Q110 233 87 230Q79 226 84 207Q96 170 115 157Z');
  pair(ctx,()=>{
    ctx.fillStyle='#242528';ctx.fill(blade);ctx.lineWidth=2.2;
    ctx.strokeStyle=finish==='Stealth'?'#393b3d':'#bfc1c4';ctx.stroke(blade);
    ctx.save();ctx.translate(106,194);ctx.scale(.79,.77);ctx.translate(-106,-194);
    ctx.fillStyle='#191b1d';ctx.fill(blade);ctx.restore();
    ctx.strokeStyle='#111214';ctx.lineWidth=.85;
    for(let offset=0;offset<3;offset++){
      ctx.beginPath();ctx.moveTo(107+offset*3,181);ctx.quadraticCurveTo(101+offset*3,195,99+offset*3,212);ctx.stroke();
    }
    ctx.fillStyle='#ddd';ctx.font='bold 8px Arial';ctx.fillText(ctx.getTransform().a>0?'−':'+',110,174);
  });
}

export async function drawR8(ctx,cfg) {
  const a=audiB9Configuration(cfg,resolvePreviewColor);
  const sport=cfg.paddleShifters==='Sport Style', coloredPaddle=sport||a.urus;
  const [regions,top,side,cover,led,badge,blade,magnetic,chrome]=await Promise.all([
    pixels(folder+'surfaces.png'),finish(a.top),finish(a.side),cfg.airbagCompat&&finish(a.airbag),
    a.led&&pixels(folder+'display.webp'),a.badge!=='R8'&&pixels(folder+(a.badge==='S'?'badge-s.webp':'rs-photo.webp')),
    coloredPaddle&&loadUrusTexture(cfg.urusPaddleColor).catch(()=>null),
    a.magnetic&&image(cfg.paddleLength==='Long'?'/magnetic-long.svg':'/magnetic-short.svg'),
    cfg.completeTrim==='Chrome'&&pixels(folder+'chrome.webp'),
  ]);
  const texture=coloredPaddle&&makeUrusTexture(cfg.urusPaddleColor,blade);
  const paddleMap=sport&&texture.getContext('2d').getImageData(0,0,texture.width,texture.height);
  const frame=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height),d=frame.data,m=regions.data;
  const seam=rgb(a.stitch),coverSeam=rgb(a.airbagStitch),logo=rgb(a.logo),stripes=a.stripes.map(rgb);
  for(let i=0;i<d.length;i+=4){
    if(!d[i+3])continue;
    const id=m[i],shade=m[i+1],thread=m[i+2]/255,source=d[i],x=i/4%frame.width,y=Math.floor(i/4/frame.width);
    if(id===1 || id===2 || (id===4 && cover))paint(d,i,id===1?top:id===2?side:cover,x,y,shade,source,id===4);
    if(id===3 && chrome)for(let c=0;c<3;c++)d[i+c]=chrome.data[i+c];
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
      const u=(x-500)/198,center=155+57*u*u;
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
  else {bc.scale(2,2);stockPair(bc,cfg.paddleFinish);}
  ctx.save();ctx.globalCompositeOperation='destination-over';ctx.drawImage(back,110,101,780,718);ctx.restore();
}
