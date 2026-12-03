const ITEMS = [
  '❄ Merry Christmas from Who’s Steering',
  '⚡ Handcrafted to your exact specification',
  '📍 Engineered in Florida · Assembled in New York City',
  '🌍 FREE SHIPPING ON ALL PRODUCTS WORLDWIDE',
  '🛡 Every build backed by a 6-Month Warranty',
  '⏱ Custom Build Time: 3–5 Weeks from Order Confirmation',
  '🔧 Custom wheels for BMW, Audi, Mercedes, Toyota, Porsche & Dodge SRT — fitment confirmed from your wheel photo',
  '✈️ Free worldwide shipping — every product, every order',
  '🏁 Race-inspired materials. Street-legal quality.',
];

export default function AnnouncementBar() {

  // CSS animation via a <style> tag — no extra dependencies
  return (
    <>
      <style>{`
        @media(prefers-reduced-motion:reduce) {
          .shipping-promo { position:absolute;left:0;top:0;bottom:0;z-index:3;display:flex;align-items:center;padding:0 18px;background:#101813;color:#4ade80;font-family:Rajdhani,sans-serif;font-size:13px;font-weight:700;letter-spacing:.7px;box-shadow:12px 0 20px #10181355; }
        .shipping-promo-short {display:none}
        .shipping-promo + .ticker-track {padding-left:300px}
        @media(max-width:600px){.shipping-promo{padding:0 12px;font-size:12px}.shipping-promo-long{display:none}.shipping-promo-short{display:inline}.shipping-promo + .ticker-track{padding-left:145px}}
        .ticker-track { animation: none!important; }
        }
        @keyframes ticker {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .shipping-promo { position:absolute;left:0;top:0;bottom:0;z-index:3;display:flex;align-items:center;padding:0 18px;background:#101813;color:#4ade80;font-family:Rajdhani,sans-serif;font-size:13px;font-weight:700;letter-spacing:.7px;box-shadow:12px 0 20px #10181355; }
        .shipping-promo-short {display:none}
        .shipping-promo + .ticker-track {padding-left:300px}
        @media(max-width:600px){.shipping-promo{padding:0 12px;font-size:12px}.shipping-promo-long{display:none}.shipping-promo-short{display:inline}.shipping-promo + .ticker-track{padding-left:145px}}
        .ticker-track {
          display: flex;
          width: max-content;
          animation: ticker 38s linear infinite;
        }
      `}</style>

      <div style={{
        position: 'sticky', top: 0, left: 0, right: 0,
        height: 32, background: '#123325', zIndex: 1100,
        overflow: 'hidden', display: 'flex', alignItems: 'center',
        borderBottom: '1px solid #9c5148',
      }}>
        {/* Fade edges */}
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 60, background: 'linear-gradient(to right, #123325, transparent)', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 60, background: 'linear-gradient(to left, #123325, transparent)', zIndex: 2, pointerEvents: 'none' }} />

        <div className="shipping-promo" aria-label="Free shipping on all products worldwide"><span className="shipping-promo-long">FREE SHIPPING ON ALL PRODUCTS</span><span className="shipping-promo-short" aria-hidden="true">FREE SHIPPING</span></div>
        <div className="ticker-track">
          {/* Duplicate for seamless loop */}
          {[...ITEMS, ...ITEMS].map((item, i) => (
            <span key={i} style={{
              fontFamily: 'Arial, sans-serif',
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: .6,
              color: '#f4ebd7',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              padding: '0 40px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              {item}
              <span style={{ opacity: .35, fontSize: 6 }}>◆</span>
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
