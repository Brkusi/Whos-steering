import {drawR8} from '../lib/audiR8Renderer';
import {applyReferenceFinishes} from '../lib/referenceFinishes';
import {addUrusPaddlesToCanvas} from '../lib/urusPaddleOverlay';
import {fitPreviewCanvas} from '../lib/previewFraming';
import PreviewZoom from './PreviewZoom';
import {useEffect,useRef} from 'react';
import {createLedArtwork,drawLedDisplay} from '../lib/ledDisplay';
// Trace the exposed stock paddle tips in the two front photographs.
const stockPaddleTips = {
  r8: [
    [[88,151],[105,128],[127,126],[130,139],[115,158],[105,188],[74,199],[65,190]],
    [[76,252],[93,252],[106,270],[111,290],[107,301],[93,297],[76,280]],
  ],
  lci: [
    [[112,221],[124,192],[136,176],[145,176],[148,190],[141,218]],
    [[103,296],[127,300],[139,313],[134,328],[120,328],[110,317]],
  ],
};

function clearStockPaddles(ctx, photo) {
  const {width,height}=ctx.canvas;
  const referenceHeight=photo==='r8'?415:460;
  for(const sign of [-1,1]){
    for(const tip of stockPaddleTips[photo]){
      ctx.beginPath();
      tip.forEach(([x,y],i)=>{
        const px=width*(.5+sign*(x/460-.5));
        const py=height*y/referenceHeight;
        if(i===0)ctx.moveTo(px,py);
        else ctx.lineTo(px,py);
      });
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.clearRect(0,0,width,height);
      ctx.restore();
    }
  }
}

export default function ReferenceWheelPreview({src,alt,led,config}) {
  const ref=useRef(null);
  const gripColor=config?.topBottomCustomColor || (config?.topBottomMat?.includes('Carbon') ? config?.topBottomCarbonCol : config?.topBottomCol);
  const coverColor=config?.airbagCompat && (config.airbagCustomColor || config.airbagCol);
  useEffect(()=>{
    let active=true;const image=new Image();
    image.onload=async()=>{if(!active)return;const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
      const photo=src.includes('audi-r8-front')?'r8':'lci';
      if(photo==='r8'){
        clearStockPaddles(ctx,photo);
        await drawR8(ctx,config);
      }else applyReferenceFinishes(ctx,photo,gripColor,coverColor);
      if(led){
        const texture=createLedArtwork();
        drawLedDisplay(ctx,texture,{x:.27*image.width,y:.092*image.height,width:.46*image.width,height:.04*image.height,rise:.035*image.height});
      }
      if(photo!=='r8' && ['Urus Style','Magnetic'].includes(config?.paddleShifters)){
        clearStockPaddles(ctx,photo);
        if(config.paddleShifters==='Magnetic'){
          const pair=new Image();pair.src=config.paddleLength==='Long'?'/magnetic-long.svg':'/magnetic-short.svg';
          await pair.decode().catch(()=>{});ctx.globalCompositeOperation='destination-over';
          if(pair.naturalWidth)ctx.drawImage(pair,0,0,canvas.width,canvas.height);
        }else await addUrusPaddlesToCanvas(canvas,config,{y:.52,spread:.25}).catch(()=>{});
      }
      if(active&&ref.current)fitPreviewCanvas(canvas,ref.current);
    };image.src=src;return()=>{active=false;};
  },[src,led,gripColor,coverColor,config]);
  return <PreviewZoom className="reference-wheel-preview"><canvas ref={ref} role="img" aria-label={alt} style={{width:'100%',height:'100%',objectFit:'contain'}}/></PreviewZoom>;
}
