import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import DigitalCluster,{DigitalClusterCard} from './DigitalCluster';
import {apiFetch} from '../lib/api';
import {CartProvider,useCart} from '../context';
import {seoForRoute} from '../lib/seoCatalog';
import {CLUSTER_PATH,CLUSTER_VIEWS} from '../lib/digitalCluster';
jest.mock('../lib/api',()=>({apiFetch:jest.fn()}));
let root,host;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.appendChild(host);root=createRoot(host);apiFetch.mockReset();sessionStorage.clear();});
afterEach(()=>{act(()=>root.unmount());host.remove();});
function mount(element,entry=CLUSTER_PATH){act(()=>root.render(<MemoryRouter initialEntries={[entry]} future={{v7_startTransition:true,v7_relativeSplatPath:true}}><CartProvider>{element}<CartSnapshot/></CartProvider></MemoryRouter>));}
function CartSnapshot(){
 const {items,total,cartOpen}=useCart();
 return <output id="cart-snapshot">{JSON.stringify({items,total,cartOpen})}</output>;
}
test('hotspots zoom to the selected part, explain options and reset with Escape',()=>{
 mount(<DigitalCluster/>);const buttons=host.querySelectorAll('.cluster-hotspot');expect(Array.from(buttons).every(button=>button.textContent==='')).toBe(true);expect(host.querySelector('.cluster-view-label').textContent).toContain('EXPLORE THE SYSTEM');
 act(()=>buttons[0].click());expect(host.querySelector('.cluster-image-layer').style.transform).toContain('scale(2.05)');expect(host.querySelector('#cluster-detail').textContent).toContain('Sport');expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
 act(()=>buttons[1].click());expect(host.querySelector('#cluster-detail').textContent).toContain('Apple CarPlay');expect(host.querySelector('.cluster-popover')).not.toBeNull();
 act(()=>host.querySelector('.cluster-view').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));expect(host.querySelector('.cluster-image-layer').style.transform).toContain('scale(1)');
});
test('launch offer adds a cluster at the sale price and opens the cart',()=>{
 mount(<DigitalCluster/>);
 expect(host.querySelector('.cluster-header').textContent).toContain('OVER 20% OFF');
 expect(host.querySelector('.cluster-header del').textContent).toBe('$849.99');
 act(()=>host.querySelector('.cluster-header .btn').click());
 const cart=JSON.parse(host.querySelector('#cart-snapshot').textContent);
 expect(cart.cartOpen).toBe(true);
 expect(cart.total).toBe(649.99);
 expect(cart.items[0].config.productType).toBe('audi-a6-a7-c7-digital-cluster');
});
test('store card and metadata show the available offer',()=>{
 mount(<DigitalClusterCard/>);
 expect(host.querySelector('.cluster-card').textContent).toContain('SHOP THE LAUNCH DEAL');
 expect(host.querySelector('.cluster-card strong').textContent).toBe('$649.99');
 const product=seoForRoute(CLUSTER_PATH).schema['@graph'].find(item=>item['@type']==='Product');
 expect(product.offers).toEqual(expect.objectContaining({price:'649.99',availability:'https://schema.org/InStock'}));
});

test('Explore other features visits every supplied photo, resets zoom and uses the matching hotspots',()=>{
 mount(<DigitalCluster/>);const image=()=>host.querySelector('.cluster-view-image');
 expect(CLUSTER_VIEWS).toHaveLength(40);expect(new Set(CLUSTER_VIEWS.map(view=>view.source)).size).toBe(40);
 act(()=>host.querySelector('.cluster-hotspot').click());expect(host.querySelector('.cluster-popover')).not.toBeNull();expect(host.querySelector('.cluster-next')).toBeNull();act(()=>host.querySelector('h1').click());
 for(let index=1;index<CLUSTER_VIEWS.length;index++){
  act(()=>host.querySelector('.cluster-next').click());expect(host.querySelector('.cluster-popover')).toBeNull();expect(host.querySelector('.cluster-image-layer').style.transform).toContain('scale(1)');expect(image().getAttribute('src')).toBe(CLUSTER_VIEWS[index].image);expect(host.querySelector('.cluster-view-name').textContent).toContain(CLUSTER_VIEWS[index].label);expect(host.querySelector('.cluster-hotspot').disabled).toBe(true);
  act(()=>image().dispatchEvent(new Event('load')));act(()=>host.querySelector('.cluster-hotspot').click());expect(host.querySelector('.cluster-popover').textContent).toContain(CLUSTER_VIEWS[index].features[0].title);act(()=>document.body.click());
 }
 act(()=>host.querySelector('.cluster-next').click());expect(image().getAttribute('src')).toBe(CLUSTER_VIEWS[0].image);act(()=>image().dispatchEvent(new Event('load')));
 act(()=>host.querySelector('.cluster-previous').click());expect(image().getAttribute('src')).toBe(CLUSTER_VIEWS.at(-1).image);
});
test('a failed view load leaves navigation available and offers a retry',()=>{
 mount(<DigitalCluster/>);act(()=>host.querySelector('.cluster-next').click());act(()=>host.querySelector('.cluster-view-image').dispatchEvent(new Event('error')));expect(host.querySelector('[role=alert]').textContent).toContain('couldn’t load');expect(host.querySelector('.cluster-hotspot').disabled).toBe(true);act(()=>host.querySelector('.cluster-image-status button').click());expect(host.querySelector('.cluster-view-image').getAttribute('src')).toContain('?retry=1');act(()=>host.querySelector('.cluster-view-image').dispatchEvent(new Event('load')));expect(host.querySelector('.cluster-hotspot').disabled).toBe(false);
});

test('overview navigation sits beneath the unit, disappears during insights, and outside clicks restore it',()=>{
 mount(<DigitalCluster/>);expect(host.querySelector('.cluster-next').textContent).toContain('MORE FEATURES');expect(host.querySelector('.cluster-more-features').parentElement.className).toContain('cluster-image-layer');
 act(()=>host.querySelector('.cluster-hotspot').click());expect(host.querySelector('.cluster-next')).toBeNull();
 act(()=>host.querySelector('.cluster-popover p').click());expect(host.querySelector('.cluster-popover')).not.toBeNull();
 act(()=>host.querySelector('.cluster-specs').click());expect(host.querySelector('.cluster-popover')).toBeNull();expect(host.querySelector('.cluster-image-layer').style.transform).toContain('scale(1)');expect(host.querySelector('.cluster-next')).not.toBeNull();
 const previous=host.querySelector('.cluster-view-image').getAttribute('src');act(()=>host.querySelector('.cluster-next').click());expect(host.textContent).not.toContain('Loading features');expect(host.querySelector('.cluster-previous-image').getAttribute('src')).toBe(previous);expect(host.querySelector('.cluster-view-image').style.visibility).toBe('hidden');
 act(()=>host.querySelector('.cluster-view-image').dispatchEvent(new Event('load')));expect(host.querySelector('.cluster-previous-image').classList.contains('is-fading')).toBe(true);act(()=>host.querySelector('.cluster-previous-image').dispatchEvent(new Event('animationend',{bubbles:true})));expect(host.querySelector('.cluster-previous-image')).toBeNull();expect(host.querySelector('.cluster-view-image').style.visibility).toBe('visible');
});

test('the bottom-corner arrow cycles insights and keeps the overview button hidden',()=>{
 mount(<DigitalCluster/>);const features=CLUSTER_VIEWS[0].features;expect(host.querySelector('.cluster-floating-waitlist').textContent).toContain('ADD TO CART');act(()=>host.querySelector('.cluster-hotspot').click());
 for(let step=1;step<=features.length;step++){
  const next=features[step%features.length];const button=host.querySelector('.cluster-insight-next');button.focus();act(()=>button.click());expect(host.querySelector('.cluster-popover').getAttribute('aria-label')).toBe(next.label);expect(host.querySelector('.cluster-hotspot[aria-pressed=true]').getAttribute('aria-label')).toBe('Explore '+next.label);expect(host.querySelector('.cluster-next')).toBeNull();expect(document.activeElement).toBe(host.querySelector('.cluster-insight-next'));
 }
 act(()=>host.querySelector('.cluster-insight-back').click());expect(host.querySelector('.cluster-popover').getAttribute('aria-label')).toBe(features.at(-1).label);expect(host.querySelector('.cluster-insight-next').textContent).not.toContain('INSIGHT');act(()=>document.body.click());expect(host.querySelector('.cluster-popover')).toBeNull();expect(host.querySelector('.cluster-next')).not.toBeNull();
});
