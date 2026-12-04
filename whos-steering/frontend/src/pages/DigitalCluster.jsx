import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {apiFetch} from '../lib/api';
import {CLUSTER_PATH,CLUSTER_IMAGE,CLUSTER_NAME,CLUSTER_OFFER,CLUSTER_VIEWS,CLUSTER_VIEW_GROUPS} from '../lib/digitalCluster';
import {useCart} from '../context';
import './DigitalCluster.css';

function ClusterArrow({direction='right'}){
 return <svg className="cluster-svg-arrow" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" style={{transform:direction==='left'?'rotate(180deg)':direction==='diagonal'?'rotate(-45deg)':undefined}}><path d="M4 12h16M14 6l6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

function ClusterPrice(){
 return <div className="cluster-price">
  <strong>${(CLUSTER_OFFER.priceCents/100).toFixed(2)}</strong>
  <del aria-label={'Original price $'+(CLUSTER_OFFER.compareCents/100).toFixed(2)}>${(CLUSTER_OFFER.compareCents/100).toFixed(2)}</del>
 </div>;
}

export function DigitalClusterCard(){
 return <article className="cluster-card catalog-accessory-card">
  <Link to={CLUSTER_PATH} className="cluster-card-art catalog-accessory-media" aria-label={`Explore ${CLUSTER_NAME}`}><span className="cluster-card-brand catalog-accessory-label">AUDI</span><img src={CLUSTER_IMAGE} alt={CLUSTER_NAME} loading="lazy"/><span className="cluster-card-status">OVER 20% OFF</span></Link>
  <div className="cluster-card-body catalog-accessory-body"><h2><Link to={CLUSTER_PATH}>DIGITAL INSTRUMENT CLUSTER</Link></h2><p className="cluster-fitment catalog-accessory-meta">Audi A6 / A7 · 2012–2018 · C7</p><p>Your digital cockpit, reimagined. Explore the 12.3-inch display, wireless connectivity and factory integration.</p><div className="cluster-card-tags catalog-accessory-tags"><span>12.3″ IPS HD</span><span>4 UI THEMES</span><span>WIRELESS CARPLAY</span></div><div className="catalog-accessory-price"><ClusterPrice/></div><Link className="btn" to={CLUSTER_PATH}>VIEW DETAILS</Link></div>
 </article>;
}

export default function DigitalCluster(){
 const [active,setActive]=useState(null);
 const [viewIndex,setViewIndex]=useState(0);
 const [imageState,setImageState]=useState('ready');
 const [imageRetry,setImageRetry]=useState(0);
 const [previousImage,setPreviousImage]=useState(null);
 const view=CLUSTER_VIEWS[viewIndex];
 const features=view.features;
 useEffect(()=>{
  for(const offset of [-1,1]){
   const next=CLUSTER_VIEWS[(viewIndex+offset+CLUSTER_VIEWS.length)%CLUSTER_VIEWS.length];
   const image=new Image();
   image.src=next.image;
  }
 },[viewIndex]);
 useEffect(()=>{if(!active)return;const dismiss=event=>{if(!(event.target instanceof Element)||event.target.closest('.cluster-hotspot, .cluster-feature-nav, .cluster-popover'))return;setActive(null);};document.addEventListener('click',dismiss);return ()=>document.removeEventListener('click',dismiss);},[active]);
 function selectView(index){
  if(index===viewIndex)return;
  if(imageState==='ready')setPreviousImage(view.image);
  setActive(null);
  setImageState('loading');
  setImageRetry(0);
  setViewIndex(index);
 }
 function changeView(direction){
  selectView((viewIndex+direction+CLUSTER_VIEWS.length)%CLUSTER_VIEWS.length);
 }

 const {addItem,setCartOpen}=useCart();
 const [status,setStatus]=useState('idle');
 const [error,setError]=useState('');
 const detail=features.find(item=>item.id===active);
 const [token,setToken]=useState(null);
 const [removed,setRemoved]=useState(false);
 useEffect(()=>{
  setToken(window.location.hash.match(/^#unsubscribe-([a-f0-9]{64})$/)?.[1] || null);
 },[]);
 function addCluster(){
  addItem({
   name:CLUSTER_NAME,
   detail:CLUSTER_OFFER.fitment,
   price:CLUSTER_OFFER.priceCents/100,
   config:{productType:CLUSTER_OFFER.productType},
  });
  setCartOpen(true);
 }
 async function unsubscribe(){setStatus('sending');setError('');try{await apiFetch('/api/waitlist/unsubscribe',{method:'POST',body:JSON.stringify({id:token})});setRemoved(true);}catch(err){setError(err.message);}finally{setStatus('idle');}}
 return <main className="cluster-page">
  <div className="cluster-breadcrumb"><Link to="/catalog">STORE</Link><span>/</span><span>AUDI DIGITAL COCKPIT</span></div>
  <header className="cluster-header"><div><p className="cluster-eyebrow">AUDI A6 / A7 · 2012–2018 · C7 / 4G8</p><h1>YOUR COCKPIT.<br/><span>REIMAGINED.</span></h1><p className="cluster-intro">{CLUSTER_NAME}. A familiar fit. An entirely new perspective.</p></div><div className="cluster-header-cta">
   <span className="cluster-coming">LAUNCH DEAL · OVER 20% OFF</span>
   <ClusterPrice/>
   <p className="cluster-savings">SAVE $200 ON YOUR COCKPIT UPGRADE</p>
   <button type="button" className="btn" onClick={addCluster}>ADD TO CART</button></div></header>
  {token&&<section className="cluster-unsubscribe"><h2>Product waitlist</h2><p role="status">{removed?'You’ve been removed from this product’s waitlist.':'Unsubscribe from Digital Instrument Cluster availability updates.'}</p>{!removed&&<button className="btn-outline" onClick={unsubscribe} disabled={status==='sending'}>UNSUBSCRIBE</button>}{error&&<p role="alert">{error}</p>}</section>}
  <div className="cluster-view-picker">
   <label htmlFor="cluster-view-select">Browse cluster views</label>
   <select id="cluster-view-select" className="fi" value={viewIndex} onChange={event=>selectView(Number(event.target.value))}>
    {CLUSTER_VIEW_GROUPS.map(group=><optgroup key={group.label} label={group.label}>
     {group.views.map(item=><option key={item.id} value={CLUSTER_VIEWS.indexOf(item)}>{item.label}</option>)}
    </optgroup>)}
   </select>
  </div>
  <section className="cluster-explorer" aria-label="Interactive instrument cluster">
   <div className="cluster-view" onKeyDown={event=>{if(event.key==='Escape')setActive(null);}}>
    <div className="cluster-view-label"><span>EXPLORE THE SYSTEM</span><span className="cluster-view-name" role="status">{view.label} · {viewIndex+1} / {CLUSTER_VIEWS.length}</span></div>
    <div className={`cluster-viewport${detail?' is-focused':''}`} aria-busy={imageState==='loading'}>
     <div className="cluster-image-layer" style={{transform:detail?`translate(${(50-detail.x)*detail.scale}%, ${(50-detail.y)*detail.scale}%) scale(${detail.scale})`:'translate(0%, 0%) scale(1)'}}>
      {imageState!=='error'&&previousImage&&<img
       key={view.id}
       className={`cluster-previous-image${imageState==='ready'?' is-fading':''}`}
       src={previousImage}
       alt=""
       aria-hidden="true"
       draggable="false"
       onAnimationEnd={()=>setPreviousImage(null)}
      />}
      <img key={`${view.id}-${imageRetry}`} className="cluster-view-image" style={{visibility:imageState==='loading'?'hidden':'visible'}} src={view.image+(imageRetry?`?retry=${imageRetry}`:'')} alt={view.alt} draggable="false" fetchpriority="high" onLoad={()=>setImageState('ready')} onError={()=>setImageState('error')}/>
      {features.map(item=><button key={item.id} type="button" disabled={imageState!=='ready'} className={`cluster-hotspot${active===item.id?' selected':''}`} style={{left:`${item.x}%`,top:`${item.y}%`}} aria-label={`Explore ${item.label}`} aria-pressed={active===item.id} aria-controls="cluster-detail" onClick={()=>setActive(active===item.id?null:item.id)}><span aria-hidden="true"/></button>)}
    {!detail&&<div className="cluster-more-features" role="group" aria-label="Explore other cluster views"><button className="cluster-previous" onClick={()=>changeView(-1)} aria-label="Previous features"><ClusterArrow direction="left"/></button><button className="cluster-next" onClick={()=>changeView(1)}>MORE FEATURES <ClusterArrow/></button></div>}
     </div>
     {imageState==='error'&&<div className="cluster-image-status" role="alert"><p>This view couldn’t load.</p><button className="btn-outline" onClick={()=>{setImageState('loading');setImageRetry(value=>value+1);}}>TRY AGAIN</button></div>}
     <div className="cluster-popover-host" aria-live="polite" aria-atomic="true">{detail&&<section className="cluster-popover" id="cluster-detail" aria-label={detail.label}>
      <button type="button" className="cluster-popover-close" aria-label="Close feature details" onClick={()=>setActive(null)}>×</button>
      <p className="cluster-eyebrow">{detail.label}</p><h2>{detail.title}</h2><p>{detail.description}</p>{detail.options.length>0&&<ul className="cluster-options">{detail.options.map(option=><li key={option}>{option}</li>)}</ul>}{detail.detail&&<p className="cluster-detail-note">{detail.detail}</p>}
      {features.length>1&&<div className="cluster-insight-footer"><button type="button" className="cluster-insight-back" aria-label="Back" onClick={()=>setActive(features[(features.indexOf(detail)-1+features.length)%features.length].id)}><ClusterArrow direction="left"/> BACK</button><button type="button" className="cluster-insight-next" aria-label="Next" onClick={()=>setActive(features[(features.indexOf(detail)+1)%features.length].id)}>NEXT <ClusterArrow/></button></div>}
     </section>}</div>
    </div>
    <div className="cluster-view-footer"><p>{detail?'Click outside this insight to return to the full view.':'Tap a glowing point to take a closer look.'}</p>{detail&&<button className="cluster-reset" onClick={()=>setActive(null)}>↺ RESET VIEW</button>}</div>
   </div>


   <div className="cluster-feature-nav" role="group" aria-label="System features">{features.map(item=><button key={item.id} disabled={imageState!=='ready'} aria-pressed={active===item.id} aria-controls="cluster-detail" onClick={()=>setActive(active===item.id?null:item.id)}><span className="cluster-feature-dot" aria-hidden="true"/><span><strong>{item.label}</strong><small>{item.short}</small></span><span className="cluster-feature-arrow"><ClusterArrow direction="diagonal"/></span></button>)}</div>
  </section>
  <p className="cluster-demo-note">Display photos are shown in a common cluster frame. Odometer readings are illustrative.</p>
  <section className="cluster-specs" aria-label="Product highlights"><div><span>01 / CLARITY</span><h2>SEE THE DIFFERENCE.</h2><p>1920 × 720 resolution, 2K visual support and an automotive Linux operating system.</p></div><div><span>02 / CONNECTION</span><h2>STAY CONNECTED.</h2><p>Wireless Apple CarPlay, Android Auto, AirPlay and HiCar. HDMI input, factory HUD and reversing camera support.</p></div><div><span>03 / INTEGRATION</span><h2>KEEP WHAT MATTERS.</h2><p>Retain your original mainboard, vehicle data, steering wheel controls, factory menus and safety alerts.</p></div></section>
  <section className="cluster-purchase-details" aria-labelledby="cluster-purchase-title">
   <h2 id="cluster-purchase-title">MAKE IT YOUR AUDI.</h2>
   <p>Match the car graphic on the display to your Audi’s exterior color. Your original vehicle functions stay intact, including steering wheel controls, factory menus and safety alerts.</p>
   <p>If you have an aftermarket CarPlay head unit, you may be able to mirror its screen to the digital cluster via HDMI. Compatibility depends on your head unit’s HDMI output.</p>
   <h3>INSTALLATION &amp; SETUP SUPPORT</h3>
   <p>After purchase, we’ll email you the installation video directly. U.S. customers will also receive setup instructions by email. Our customer support team can help you directly with installation and setup.</p>
   <h3>FUTURE UPDATES</h3>
   <p>More updates are planned. We’ll contact you when they’re ready and send detailed, step-by-step installation instructions. Follow those instructions exactly when applying an update.</p>
  </section>
  {!token&&<aside className="cluster-floating-waitlist" aria-label="Digital cluster purchase">
   <div><span>AUDI · 2012–2018</span><strong>DIGITAL INSTRUMENT CLUSTER</strong></div>
   <button type="button" className="btn" onClick={addCluster}>ADD TO CART · ${(CLUSTER_OFFER.priceCents/100).toFixed(2)}</button>
  </aside>}
 </main>;
}
