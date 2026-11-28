import { CLASSIC_CARBON_COLORS, FORGED_CARBON_COLORS } from './data';
import { audiB9Configuration } from './audiB9Configuration';
import { resolvePreviewColor } from './previewColor';
import { drawUrusPair, loadUrusTexture, makeUrusTexture, urusFinish } from './urusPaddles';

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

// Front-view coordinates registered to the R8 photograph at 460 × 415.
const top = 'M0 0H460V126L359 123H350L337 116H116L99 123L47 126H0Z';
const bottom = 'M0 415V356L96 327L112 340Q119 380 175 370L190 365H268L286 370Q340 384 348 342L365 326L460 356V415Z';
const side = 'M0 126L47 126L99 123Q93 142 77 155Q58 176 69 191L81 199Q64 207 58 232Q59 249 78 254Q66 272 80 306L96 327L62 363H0Z';
const spoke = 'M65 233Q69 213 83 201L166 187L161 193L87 205Q72 215 70 233Q69 240 83 242L148 248L151 255L79 247Q61 244 65 233Z';
const face = 'M229 164C273 162 305 199 305 239C305 282 273 314 230 315C187 315 154 284 154 241C153 198 185 164 229 164Z M192 225H266V252H192Z';
function pair(ctx, draw) {
  draw();
  ctx.save(); ctx.translate(460,0); ctx.scale(-1,1); draw(); ctx.restore();
}
function mapFor(part) {
  const palette = part.material === 'Forged Carbon' ? FORGED_CARBON_COLORS : CLASSIC_CARBON_COLORS;
  if (['Classic Carbon','Forged Carbon'].includes(part.material)) return (palette.find(p=>p.h.toLowerCase()===part.color.toLowerCase()) || palette[0]).img;
  return {'Honeycomb Carbon':'/HoneyComb.jpeg','Matte Carbon':'/matte-carbon-gseries.png',Alcantara:folder+'alcantara.webp','Perforated Leather':folder+'perforated.webp'}[part.material] || folder+'leather.webp';
}
function pattern(ctx,img,size) {
  if (!img) return '#38393b';
  const p=ctx.createPattern(img,'repeat');
  p.setTransform(new DOMMatrix().scale(size/img.width,size/img.height));
  return p;
}
function surface(ctx, outline, part, texture) {
  const path=new Path2D(outline);
  ctx.save(); ctx.clip(path,'evenodd');
  ctx.globalCompositeOperation='source-atop';
  const carbon=part.material.includes('Carbon');
  ctx.globalAlpha=carbon ? .86 : .83;
  ctx.fillStyle=carbon ? pattern(ctx,texture,56) : part.color;
  ctx.fillRect(0,0,460,415);
  if (!carbon) {
    ctx.globalCompositeOperation='soft-light'; ctx.globalAlpha=.85;
    ctx.fillStyle=pattern(ctx,texture,part.material==='Perforated Leather'?100:64);
    ctx.fillRect(0,0,460,415);
  }
  ctx.restore();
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
async function r8Parts(cfg) {
  const files={trim:cfg.completeTrim==='Chrome'?'trim-chrome':'trim-carbon'};
  files.badge={R8:'badge-r8',S:'badge-s',RS:'badge-rs'}[cfg.audiBadge] || 'badge-rs';
  if(cfg.startStopButtons) Object.assign(files,{drive:'drive',start:'start',race:'race',exhaust:'exhaust'});
  if(cfg.paddleShifters==='Sport Style') Object.assign(files,{tip:'sport-top',tail:'sport-bottom'});
  return Object.fromEntries(await Promise.all(Object.entries(files).map(async ([key,file])=>[key,await image(folder+file+'.webp')])));
}
function sportBlade(art,finish,texture) {
  const blade=document.createElement('canvas');blade.width=art.width;blade.height=art.height;
  const ctx=blade.getContext('2d');ctx.drawImage(art,0,0);
  ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.68;
  ctx.fillStyle=finish.carbon?pattern(ctx,texture,48):finish.color;ctx.fillRect(0,0,blade.width,blade.height);
  return blade;
}
export async function drawR8(ctx,cfg) {
  const a=audiB9Configuration(cfg,resolvePreviewColor);
  const [topMap,sideMap,coverMap,parts,bladeMap,magnetic]=await Promise.all([
    image(mapFor(a.top)),image(mapFor(a.side)),cfg.airbagCompat && image(mapFor(a.airbag)),r8Parts(cfg),
    ['Sport Style','Urus Style'].includes(cfg.paddleShifters) && loadUrusTexture(cfg.urusPaddleColor).catch(()=>null),
    a.magnetic && image(cfg.paddleLength==='Long'?'/magnetic-long.svg':'/magnetic-short.svg'),
  ]);
  const {width,height}=ctx.canvas;
  ctx.save();ctx.scale(width/460,height/415);
  const silhouette=document.createElement('canvas');silhouette.width=width;silhouette.height=height;
  silhouette.getContext('2d').drawImage(ctx.canvas,0,0);
  // Replace the photographed marker with the adjoining unmarked rim before applying the chosen stripe.
  ctx.drawImage(ctx.canvas,214*width/460,0,10*width/460,57*height/415,225,0,10,57);
  surface(ctx,top+' '+bottom,a.top,topMap);
  pair(ctx,()=>surface(ctx,side,a.side,sideMap));
  ctx.globalCompositeOperation='source-atop';
  a.stripes.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(224+12*i/a.stripes.length,8,12/a.stripes.length,48);});
  if(parts.trim)ctx.drawImage(parts.trim,178,296,103,98);
  if(a.trimColorSelected)pair(ctx,()=>{ctx.fillStyle=a.trim;ctx.fill(new Path2D(spoke));});
  if(cfg.airbagCompat) {
    surface(ctx,face,a.airbag,coverMap);
    ctx.strokeStyle=a.airbagStitch;ctx.lineWidth=.8;ctx.setLineDash([2,1.5]);ctx.beginPath();ctx.ellipse(230,239,65,65,0,0,2*Math.PI);ctx.stroke();ctx.setLineDash([]);
    if(a.logoColorSelected){ctx.strokeStyle=a.logo;ctx.lineWidth=1.5;for(let i=0;i<4;i++){ctx.beginPath();ctx.ellipse(205+i*15.5,238,10,10,0,0,2*Math.PI);ctx.stroke();}}
  }
  if(a.stitchColorSelected)pair(ctx,()=>{ctx.strokeStyle=a.stitch;ctx.lineWidth=1;ctx.setLineDash([2,2]);ctx.stroke(new Path2D('M98 125Q92 141 76 154Q58 177 72 193 M77 257Q67 281 83 306L97 327'));ctx.setLineDash([]);});
  ctx.fillStyle='#202124';ctx.beginPath();ctx.roundRect(207,372,44,14,3);ctx.fill();
  if(parts.badge)ctx.drawImage(parts.badge,212,374,34,10);
  ctx.restore();
  ctx.save();ctx.globalCompositeOperation='destination-in';ctx.drawImage(silhouette,0,0);ctx.restore();
  ctx.save();ctx.scale(width/460,height/415);
  if(parts.drive && parts.start){
    ctx.drawImage(parts.drive,119,251,44,50);ctx.drawImage(parts.start,297,251,44,50);
    if(cfg.buttonConfiguration==='R8 configuration' && parts.race && parts.exhaust) {
      ctx.drawImage(parts.race,141,291,22,22);ctx.drawImage(parts.exhaust,297,291,22,22);
    }
  }
  ctx.restore();
  const backing=document.createElement('canvas');backing.width=width;backing.height=height;
  const back=backing.getContext('2d');
  const texture=['Sport Style','Urus Style'].includes(cfg.paddleShifters) ? makeUrusTexture(cfg.urusPaddleColor,bladeMap) : null;
  if(a.urus)drawUrusPair(back,backing,cfg.urusPaddleColor,texture,{y:.52,spread:.25});
  else if(magnetic)back.drawImage(magnetic,0,0,width,height);
  else {
    back.scale(width/460,height/415);
    if(parts.tip && parts.tail){
      const finish=urusFinish(cfg.urusPaddleColor),tip=sportBlade(parts.tip,finish,texture),tail=sportBlade(parts.tail,finish,texture);
      pair(back,()=>{back.drawImage(tip,78,113,50,98);back.drawImage(tail,78,245,29,54);});
    }else stockPair(back,cfg.paddleFinish);
  }
  ctx.save();ctx.globalCompositeOperation='destination-over';ctx.drawImage(backing,0,0);ctx.restore();
}
