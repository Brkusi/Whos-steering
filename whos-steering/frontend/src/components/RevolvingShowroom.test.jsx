import { forgetMotion } from '../lib/motion';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import RevolvingShowroom,{SHOWROOM_WHEELS,clearBackdrop,wheelName} from './RevolvingShowroom';
import {WHEEL_STYLES} from '../lib/wheelStyles';
global.IS_REACT_ACT_ENVIRONMENT=true;

test('the single collection includes every configurable style and interleaves all six brands',()=>{
 expect(new Set(SHOWROOM_WHEELS.map(w=>w.brand+w.style))).toEqual(new Set(WHEEL_STYLES.map(w=>w.brand+w.style)));
 expect(new Set(SHOWROOM_WHEELS.slice(0,6).map(w=>w.brand)).size).toBe(6);
});
test('backdrop keying preserves transparent alpha and small dark product details',()=>{
 const pixels=new Uint8ClampedArray(100*100*4);
 for(let i=0;i<10000;i++)pixels.set([0,0,0,255],i*4);
 for(let y=20;y<80;y++)for(let x=20;x<80;x++)pixels.set([80,80,80,255],(y*100+x)*4);
 pixels.set([0,0,0,255],(50*100+50)*4);
 clearBackdrop(pixels,100,100);
 expect(pixels[3]).toBe(0);
 expect(pixels[(50*100+50)*4+3]).toBe(255);
 expect(pixels[(40*100+40)*4+3]).toBe(255);
});
test('every style opens its exact build route, Back and Escape return it, and chat links to Contact',()=>{
 const original=global.Image;global.Image=class {};
 const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);
 act(()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><RevolvingShowroom/></MemoryRouter>));
 expect(host.querySelectorAll('.orbit-belt').length).toBe(1);
 act(()=>host.querySelector('.orbit-belt-window').dispatchEvent(new MouseEvent('mouseover',{bubbles:true})));
 const animation={currentTime:10000,effect:{getTiming:()=>({duration:100000})}};
 host.querySelector('.orbit-belt').getAnimations=()=>[animation];
 act(()=>host.querySelector('[aria-label="Next wheel in collection"]').click());
 expect(animation.currentTime).toBeCloseTo(10000+100000/SHOWROOM_WHEELS.length);
 act(()=>host.querySelector('[aria-label="Previous wheel in collection"]').click());
 expect(animation.currentTime).toBeCloseTo(10000);
 expect(host.querySelector('[aria-label="Browse wheel collection"]').type).toBe('range');
 Object.defineProperty(host.querySelector('.orbit-belt'),'scrollWidth',{value:8400});
 const viewport=host.querySelector('.orbit-belt-window');
 const pointer=(type,x)=>{const event=new Event(type,{bubbles:true});Object.assign(event,{button:0,clientX:x,clientY:100,pointerId:1});viewport.dispatchEvent(event);};
 act(()=>{pointer('pointerdown',200);pointer('pointermove',100);pointer('pointerup',100);host.querySelector('.orbit-wheel').click();});
 expect(animation.currentTime).toBeCloseTo(10000+100000*100/4200);
 expect(host.querySelector('.orbit-selection')).toBeNull();
 expect(host.querySelector('.orbit-heading-build').getAttribute('href')).toBe('/build');
 expect(host.querySelector('.orbit-heading-premade').getAttribute('href')).toBe('/catalog');
 expect([...host.querySelectorAll('.orbit-group:first-child .orbit-wheel-fitment')].map(el=>el.textContent)).toEqual(Array(3).fill('All Audi’s 2011+'));
 const picker=host.querySelector('.orbit-picker-trigger');
 SHOWROOM_WHEELS.forEach((wheel,index)=>{
  act(()=>picker.click());
  act(()=>host.querySelectorAll('.orbit-picker-option')[index].click());
  expect(host.querySelector('.orbit-selection h2').textContent).toContain(wheelName(wheel));
  expect(host.querySelector('.orbit-build').getAttribute('href')).toBe(`/configure?${new URLSearchParams({brand:wheel.brand,style:wheel.style})}`);
  expect(host.querySelector('[aria-label="Browse wheel collection"]').disabled).toBe(true);
  act(()=> index%2 ? host.querySelector('.orbit-back').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})) : host.querySelector('.orbit-back').click());
  expect(host.querySelector('.orbit-selection')).toBeNull();
 });
 act(()=>picker.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})));
 expect(document.activeElement).toBe(host.querySelector('.orbit-picker-option'));
 act(()=>host.querySelector('.orbit-picker-option').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})));
 expect(document.activeElement).toBe(host.querySelectorAll('.orbit-picker-option')[1]);
 act(()=>host.querySelector('.orbit-picker-option').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
 expect(host.querySelector('.orbit-picker-menu')).toBeNull();
 expect(document.activeElement).toBe(picker);
 expect(host.querySelector('.orbit-chat').getAttribute('href')).toBe('/contact');
 act(()=>root.unmount());host.remove();global.Image=original;
});

test('every wheel gains depth toward the center and loses it symmetrically',()=>{
 const {spotlightDepth}=require('./RevolvingShowroom');
 const scales=[0,200,400,600].map(x=>spotlightDepth(x,600,1200).scale);
 expect(scales).toEqual([...scales].sort((a,b)=>a-b));
 expect(scales[0]).toBeCloseTo(.78);expect(scales[3]).toBeCloseTo(1.14);
 expect(spotlightDepth(300,600,1200)).toEqual(spotlightDepth(900,600,1200));
 expect(spotlightDepth(-200,600,1200).scale).toBe(.78);

});


test('R8 studio backdrop is transparent while dark carbon and the white center stripe stay intact',()=>{
 const {clearR8Backdrop,R8_CROP}=require('./RevolvingShowroom');
 const pixels=new Uint8ClampedArray(10*10*4).fill(255);
 pixels.set([4,5,6,255],(5*10+5)*4);
 clearR8Backdrop(pixels,10,10,{x:2,y:1,w:1,h:2});
 expect(pixels[3]).toBe(0);
 expect(pixels[(5*10+5)*4+3]).toBe(255);
 expect([...pixels.slice((1*10+2)*4,(1*10+2)*4+4)]).toEqual([255,255,255,255]);
 expect(R8_CROP.x).toBeLessThan(53);
 expect(R8_CROP.x+R8_CROP.w).toBeGreaterThan(962);
 expect(R8_CROP.y).toBeLessThan(42);
 expect(R8_CROP.y+R8_CROP.h).toBeGreaterThan(896);
 expect(WHEEL_STYLES.find(w=>w.style==='R8').showroomImage).toBe('/showroom/audi-r8-front.png');
});


test('the collection moves by itself, can be paused, and starts paused when the device asks for less motion', () => {
 const matchMedia = window.matchMedia, original = global.Image; global.Image=class {};
 const show=()=>{forgetMotion();const host=document.createElement('div');const root=createRoot(host);act(()=>root.render(<MemoryRouter><RevolvingShowroom/></MemoryRouter>));return {host,root};};
 localStorage.clear();
 let page=show();
 expect(document.documentElement.dataset.motion).toBe('on');
 act(()=>page.host.querySelector('[aria-label="Pause moving pictures"]').click());
 expect(document.documentElement.dataset.motion).toBe('off');
 act(()=>page.root.unmount());page=show();
 expect(document.documentElement.dataset.motion).toBe('off');
 act(()=>page.root.unmount());localStorage.clear();window.matchMedia=jest.fn(()=>({matches:true}));page=show();
 expect(document.documentElement.dataset.motion).toBe('off');
 act(()=>page.host.querySelector('[aria-label="Play moving pictures"]').click());
 expect(document.documentElement.dataset.motion).toBe('on');
 act(()=>page.root.unmount());window.matchMedia=matchMedia;global.Image=original;localStorage.clear();forgetMotion();
});

test('transparent R8 showroom image draws its full dimensions without legacy cropping or backdrop keying',async()=>{
 const {WheelArt}=require('./RevolvingShowroom');
 const originalImage=global.Image;
 global.Image=class {constructor(){this.width=1320;this.height=1192;}set src(value){this.url=value;Promise.resolve().then(()=>this.onload());}};
 const context={drawImage:jest.fn(),getImageData:jest.fn(()=>({data:new Uint8ClampedArray(640*640*4)})),putImageData:jest.fn()};
 const spy=jest.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(context);
 const host=document.createElement('div'),root=createRoot(host);
 try{
  await act(async()=>{root.render(<WheelArt wheel={{...WHEEL_STYLES.find(w=>w.style==='R8'),showroomImage:'/showroom/audi-r8-front.png?full-image-test'}}/>);});
  const draw=context.drawImage.mock.calls.find(call=>call.length===9);
  expect(draw.slice(1,5)).toEqual([0,0,1320,1192]);
  expect(draw[5]).toBe(16);expect(draw[6]).toBeGreaterThan(16);
  expect(draw[7]).toBe(608);expect(draw[8]).toBeLessThan(608);
  expect(context.putImageData).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());spy.mockRestore();global.Image=originalImage;}
});
