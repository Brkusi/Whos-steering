const router = require('express').Router();
const pool   = require('../db/pool');
const { safeHttpUrl } = require('../lib/security');

const isThemeItem = item => ['mmi-theme', 'mmi-theme-upgrade', 'mmi-theme-update'].includes(item.config?.productType);
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

const PROMO_CODES = Object.freeze({
  safe: {
    code: 'safe',
    percentOff: 10,
    label: '10% OFF',
  },
  complaints: {
    code: 'complaints',
    percentOff: 10,
    label: '10% OFF',
    scope: 'all', // also the MMI packages, which other general codes leave out
  },
});

// Server-side prices for ready-to-ship presets. This prevents someone from
// changing a ready-to-ship product price in the browser before checkout.
const READY_TO_SHIP_PRESET_PRICES = Object.freeze({
  'infiniti-purple-rain': { base: 39999 },
  'infiniti-gold-rush': { base: 39999 },
  'infiniti-purple-craze': { base: 54999 },
  'bmw-ready-classic-carbon': { base: 39999 },
  'bmw-red-desire': { base: 39999 },
  'bmw-e-carbone': {
    base: 47999,
    optionKey: 'paddleShifterSpaceInserts',
    optionPrice: 49999,
  },
});

const normalizePromoCode = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

function getPromo(value) {
  const code = normalizePromoCode(value);
  return Object.hasOwn(PROMO_CODES, code) ? PROMO_CODES[code] : null;
}


const isMmiPromo = code => /^mmi(?:20|50)-[0-9a-f]{16}$/.test(code);
const hashPromo = code => require('node:crypto').createHash('sha256').update(code).digest('hex');

function customerIdOf(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  try {
    return require('jsonwebtoken').verify(authHeader.slice(7), process.env.JWT_SECRET).id;
  } catch { return null; }
}

// A single-use code belongs to the order whose payment it started. If that payment was never made,
// the same customer can use the code again: the old payment is closed first, so only one can go through.
async function releaseMmiPromo(client, stripe, orderId, customerId) {
  const { rows: [order] } = await client.query('SELECT status, customer_id FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
  if (!customerId || order.status !== 'pending' || order.customer_id !== customerId) return false;
  const { rows: payments } = await client.query('SELECT * FROM payments WHERE order_id = $1', [orderId]);
  for (const payment of payments) {
    if (['succeeded', 'processing'].includes(payment.status)) return false;
    if (payment.stripe_payment_intent) {
      const { status } = await stripe.paymentIntents.retrieve(payment.stripe_payment_intent);
      if (['succeeded', 'processing'].includes(status)) return false;
      if (status !== 'canceled') await stripe.paymentIntents.cancel(payment.stripe_payment_intent);
    }
    // lib/paypal.js never captures a payment with this status.
    await client.query("UPDATE payments SET status = 'canceled', updated_at = NOW() WHERE id = $1", [payment.id]);
  }
  return true;
}

function validateRequiredColors(cfg) {
  if (cfg.productType === 'airbag-cover') return [];
  if (cfg.paddleShifters === 'Urus Style' && cfg.brand !== 'AUDI') return ['Urus Style paddles are Audi-only'];
  // Presets and legacy product-only cart items do not use the full configurator.
  const isConfiguratorBuild = !cfg.isPreset && (
    cfg.vehicleYear !== undefined ||
    cfg.vehicleModel !== undefined ||
    cfg.topBottomMat !== undefined ||
    cfg.wheelStyleType !== undefined
  );

  if (!isConfiguratorBuild) return [];

  const missing = [];
  const topIsCarbon = hasText(cfg.topBottomMat) && cfg.topBottomMat.toLowerCase().includes('carbon');
  const sideIsCarbon = hasText(cfg.sideMat) && cfg.sideMat.toLowerCase().includes('carbon');

  if (cfg.topBottomMat !== 'Matte Carbon' && !(topIsCarbon
    ? (cfg.topBottomCarbonCol || hasText(cfg.topBottomCustomColor))
    : (cfg.topBottomCol || hasText(cfg.topBottomCustomColor)))) {
    missing.push('Top & Bottom Color');
  }

  if (!(sideIsCarbon
    ? (cfg.sideCarbonCol || hasText(cfg.sideCustomColor))
    : (cfg.sideCol || hasText(cfg.sideCustomColor)))) {
    missing.push('Side Grip Color');
  }

  if (cfg.brand !== 'DODGE_SRT' && !(cfg.brand === 'BMW' && cfg.wheelStyleType === 'BMW 2010–2019') && !(cfg.stitchColor || hasText(cfg.stitchCustomColor))) {
    missing.push('Stitch Color');
  }

  if (cfg.brand === 'AUDI' && !['RS 2020+','B8.5'].includes(cfg.wheelStyleType)) {
    if (cfg.wheelStyleType !== 'R8' && !(cfg.plasticTrimCol || hasText(cfg.plasticTrimCustomColor))) {
      missing.push('Plastic Trim Color');
    }

    if (cfg.wheelStyleType === 'R8' && cfg.completeTrim) {
      if (!['Classic Carbon Fiber','Chrome'].includes(cfg.completeTrim)) missing.push('Complete trim');
    } else if (!(cfg.innerTrimCol || hasText(cfg.innerTrimCustomColor))) {
      missing.push('Inner Trim Color');
    }
  }

  if (cfg.airbagCompat === true) {
    if (!cfg.airbagMat) missing.push('Airbag Material');
    if (!(cfg.airbagCol || hasText(cfg.airbagCustomColor))) missing.push('Airbag Color');
    if (!(cfg.brand === 'PORSCHE' && cfg.wheelStyleType === '911 Performance (992)') && !(cfg.brand === 'BMW' && cfg.wheelStyleType === 'BMW 2010–2019') &&
        !(cfg.airbagStitchColor || hasText(cfg.airbagStitchCustomColor))) missing.push('Airbag Stitch Color');

    if (cfg.brand === 'AUDI' && !(cfg.audiLogoCol || hasText(cfg.audiLogoCustomColor))) {
      missing.push('Audi Logo Color');
    }
    if (cfg.brand === 'DODGE_SRT') {
      if (!(cfg.dodgeAirbagTrimCol || hasText(cfg.dodgeAirbagTrimCustomColor))) missing.push('Airbag Trim Color');
      if (!(cfg.dodgeLogoCol || hasText(cfg.dodgeLogoCustomColor))) missing.push('SRT Logo Color');
    }
  }

  if (cfg.paddleShifters === 'Sport Style' && !(cfg.brand === 'AUDI' && cfg.wheelStyleType === 'R8')) missing.push('Sport Style requires an R8 wheel');
  if (cfg.startStopButtons && cfg.buttonConfiguration && !['Standard configuration','R8 configuration'].includes(cfg.buttonConfiguration)) missing.push('Button configuration');
  if (['Urus Style','Sport Style'].includes(cfg.paddleShifters) && !['Red','Blue','Yellow','Black','Silver','Green','Carbon Fiber','Red Carbon Fiber','Forged Carbon Fiber','Red Forged Carbon Fiber','Blue Forged Carbon Fiber'].includes(cfg.urusPaddleColor)) missing.push('Urus Style Color');
  if (cfg.paddleShifters === 'Magnetic' && cfg.paddleLength && !['Short','Long'].includes(cfg.paddleLength)) missing.push('Paddle Length');
  return missing;
}



// POST /api/checkout/validate-promo
// Promo rules live on the server so the browser cannot invent a discount.
router.post('/validate-promo', async (req, res) => {
  const code = normalizePromoCode(req.body?.code);

  if (!code) {
    return res.json({ valid: false, error: 'Enter a promo code.' });
  }

  if (isMmiPromo(code)) {
    try {
      await require('../lib/theme-orders').initialize();
      const { rows: [available] } = await pool.query(
        `SELECT m.percent_off FROM mmi_promo_codes m LEFT JOIN orders o ON o.id = m.order_id
         WHERE m.code_hash = $1 AND (m.order_id IS NULL OR (o.status = 'pending' AND o.customer_id = $2))`,
        [hashPromo(code), customerIdOf(req)]
      );
      if (!available) return res.json({ valid: false, error: 'That MMI promo code is unavailable.' });
      return res.json({ valid: true, code, percentOff: available.percent_off, scope: 'mmi' });
    } catch {
      return res.status(503).json({ error: 'Could not validate the MMI promo code. Please try again.' });
    }
  }

  const promo = getPromo(code);

  if (!promo) {
    return res.json({ valid: false, error: 'Promo code not recognized.' });
  }

  res.json({
    valid: true,
    code: promo.code,
    percentOff: promo.percentOff,
    label: promo.label,
    scope: promo.scope,
  });
});

// GET /api/checkout/verify-payment
// Used by the return/confirmation page. Stripe is the source of truth:
// the UI must never show ORDER PLACED until the PaymentIntent is succeeded.
router.get('/verify-payment', async (req, res) => {
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const { orderId, paymentIntent } = req.query;

  if (!orderId || !paymentIntent) {
    return res.status(400).json({
      error: 'Missing orderId or paymentIntent.',
    });
  }

  try {
    const pi = await stripe.paymentIntents.retrieve(paymentIntent);

    if (pi.metadata?.orderId !== orderId) {
      return res.status(403).json({
        error: 'Payment does not match this order.',
      });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(
        `UPDATE payments
         SET status = $1,
             stripe_charge_id = COALESCE($2, stripe_charge_id),
             updated_at = NOW()
         WHERE order_id = $3
           AND stripe_payment_intent = $4`,
        [pi.status, pi.latest_charge || null, orderId, pi.id]
      );

      // Only a Stripe "succeeded" PaymentIntent can promote the order to paid.
      if (pi.status === 'succeeded' && await require('../lib/payment-match').paymentMatchesOrder(client, pi)) {
        const { rows: changed } = await client.query(
          `UPDATE orders
           SET status = 'paid', updated_at = NOW()
           WHERE id = $1
             AND status IN ('pending', 'payment_processing')
           RETURNING id`,
          [orderId]
        );

        if (changed.length) {
          await client.query(
            `INSERT INTO order_status_history
              (order_id, from_status, to_status, note)
             VALUES ($1, 'pending', 'paid', 'Payment verified with Stripe')`,
            [orderId]
          );
        }
      }

      const { rows: orderRows } = await client.query(
        `SELECT id, status, total
         FROM orders
         WHERE id = $1`,
        [orderId]
      );

      await client.query('COMMIT');

      if (!orderRows.length) {
        return res.status(404).json({ error: 'Order not found.' });
      }

      res.json({
        orderId,
        paymentStatus: pi.status,
        orderStatus: orderRows[0].status,
        total: orderRows[0].total,
        paid: pi.status === 'succeeded',
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Payment verification error:', err);
    res.status(500).json({
      error: 'Unable to verify payment status.',
    });
  }
});

// POST /api/checkout/create-intent
router.post('/create-intent', async (req, res) => {
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const { cartItems, customer, shippingAddress, promoCode, provider = 'stripe' } = req.body;
  if(!['stripe','paypal'].includes(provider)) return res.status(400).json({error:'Invalid payment provider.'});
  if(provider==='paypal' && !require('../lib/paypal').enabled()) return res.status(503).json({error:'PayPal is not available.'});
  if(!Array.isArray(cartItems)||!cartItems.length||cartItems.length>30||cartItems.some(i=>!Number.isInteger(i.quantity??1)||(i.quantity??1)<1||(i.quantity??1)>(i.config?.productType==='ambient-lighting'?100:10)))return res.status(400).json({error:'Your cart is invalid. Please review it.'});
  if(cartItems.some(i=>i.config?.productType==='ambient-lighting')&&!require('../lib/ambient-lighting').validLightingQuantities(cartItems))return res.status(400).json({error:'Maximum 100 ambient lighting kits per order.'});
  if(!/^\S+@\S+\.\S+$/.test(customer?.email||''))return res.status(400).json({error:'Enter a valid email address.'});

  if (!customer?.email) {
    return res.status(400).json({ error: 'Missing customer email' });
  }

  for (const item of cartItems || []) {
    const cfg = item.config || {};
    if(cfg.productType==='ambient-lighting'){try{require('../lib/ambient-lighting').lightingPriceCents(cfg);}catch(error){return res.status(400).json({error:error.message});}}
    if (cfg.productType === 'airbag-cover' || cfg.airbagProductId) {
      try { require('../lib/infiniti-airbag').airbagPriceCents(cfg); }
      catch (error) { return res.status(400).json({error:error.message}); }
    }
    if (cfg.brand === 'AUDI' && cfg.audiBadge === 'R8' && (cfg.isPreset || cfg.wheelStyleType !== 'R8')) {
      return res.status(400).json({error: 'Please choose RS or S for the lower badge.'});
    }
    if (cfg.innerTrimMatchCarbon) {
      return res.status(400).json({error: 'Please choose an inner trim color.'});
    }
    const missingColors = validateRequiredColors(cfg);
    if (missingColors.length) {
      return res.status(400).json({
        error: `Please choose all required color options: ${missingColors.join(', ')}`,
        missingOptions: missingColors,
      });
    }
  }

  let themeCheckout = null;
  if (cartItems.some(isThemeItem)) {
    try {
      themeCheckout = await require('../lib/theme-orders').prepareCheckout(req.headers.authorization, cartItems);
      require('../lib/theme-orders').checkCardAddress(themeCheckout.lines, shippingAddress);
      customer.email = themeCheckout.email;
    } catch (error) {
      if (!error.status) console.error('Theme checkout failed:', error.message);
      return res.status(error.status || 500).json({ error: error.status ? error.message : 'Checkout failed. Please try again.' });
    }
  }
  const downloadsOnly = cartItems.every(item => themeCheckout?.lines.has(item) && !require('../lib/theme-orders').shipsCard(themeCheckout.lines.get(item)));

  const normalizedPromoCode = normalizePromoCode(promoCode);
  let promo = getPromo(normalizedPromoCode);
  const mmiPromo = isMmiPromo(normalizedPromoCode);
  if (mmiPromo && !themeCheckout) {
    return res.status(400).json({ error: 'This promo code requires an Audi MMI item.' });
  }

  if (normalizedPromoCode && !promo && !mmiPromo) {
    return res.status(400).json({ error: 'Promo code is invalid.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Resolve customer ID from JWT if logged in
    const customerId = customerIdOf(req);

    if (mmiPromo) {
      const { rows: [available] } = await client.query(
        'SELECT percent_off, order_id FROM mmi_promo_codes WHERE code_hash = $1 FOR UPDATE',
        [hashPromo(normalizedPromoCode)]
      );
      if (!available || (available.order_id && !await releaseMmiPromo(client, stripe, available.order_id, customerId))) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'That MMI promo code is unavailable.' });
      }
      promo = { code: normalizedPromoCode, percentOff: available.percent_off };
    }

    let totalCents = 0;
    const savedConfigs = [];

    for (const item of cartItems) {
      const cfg = item.config || {};
      const themeLine = themeCheckout?.lines.get(item);
      if (themeLine) {
        totalCents += themeLine.priceCents;
        savedConfigs.push({
          configId: null,
          amountCents: themeLine.priceCents,
          quantity: 1,
          name: themeLine.name,
          detail: require('../lib/theme-orders').themeDetail(themeLine),
          themeLine,
        });
        continue;
      }
      if (cfg.photoUrl || cfg.photo_url) {
        const verifiedPhotoUrl = safeHttpUrl(cfg.photoUrl || cfg.photo_url);
        if (!verifiedPhotoUrl) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Wheel photo URL is invalid.' });
        }
        cfg.photoUrl = verifiedPhotoUrl;
      }
      if (cfg.productType === 'audi-a6-a7-c7-digital-cluster') {
        const clusterOffer = require('../../frontend/src/lib/digitalClusterOffer.json');
        const quantity = item.quantity || 1;
        totalCents += clusterOffer.priceCents * quantity;
        savedConfigs.push({
          configId: null,
          amountCents: clusterOffer.priceCents,
          quantity,
          name: clusterOffer.name,
          detail: clusterOffer.fitment,
        });
        continue;
      }

      let amountCents;

      if(cfg.productType==='ambient-lighting'){
        amountCents=require('../lib/ambient-lighting').lightingPriceCents(cfg);
      } else if (cfg.productType === 'airbag-cover') {
        amountCents = require('../lib/infiniti-airbag').airbagPriceCents(cfg);
      } else if (cfg.isPreset) {
        amountCents = require('../lib/preset-pricing').presetPrice(cfg);
      } else if (cfg.productId) {
        const { rows } = await client.query('SELECT base_price,brand FROM products WHERE id=$1 AND is_active=TRUE',[cfg.productId]);
        if (!rows.length) throw new Error('Product unavailable.');
        cfg.brand=rows[0].brand;
        amountCents=Math.round(Number(rows[0].base_price)*100);
      } else if (cfg.brand) {
        // Recalculate server-side for custom builds
        amountCents = await calcServerPrice(cfg);
      } else {
        throw new Error('Unrecognized cart item.');
      }

      totalCents += amountCents * (item.quantity || 1);

      if(cfg.productType==='ambient-lighting'){
        const kit=require('../../frontend/src/lib/ambientLightingVariants.json').find(v=>v.id===cfg.lightingVariant);
        savedConfigs.push({configId:null,amountCents,quantity:item.quantity||1,name:'Symphony Ambient Lighting Kit',detail:`${kit.label} · Symphony · 12V · Bluetooth app control`});
        continue;
      }

      const { rows: cfgRows } = await client.query(
        `INSERT INTO wheel_configurations
          (brand, vehicle_year, vehicle_model, wheel_style, paddle_shifters,
           top_bottom_mat, top_bottom_col, side_mat, side_col,
           stripe_mode, stripe_color, tri_key,
           airbag_compat, heated, lane_assist,
           audi_badge, outer_trim_col, inner_trim_col, photo_url, calculated_price, config_json)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         RETURNING id`,
        [
          cfg.brand || 'BMW',
          cfg.vehicleYear   || cfg.vehicle_year   || '',
          cfg.vehicleModel  || cfg.vehicle_model  || '',
          cfg.wheelStyle    || cfg.wheel_style    || 'Standard',
          cfg.paddleShifters|| cfg.paddle_shifters|| 'Standard',
          cfg.topBottomMat  || cfg.top_bottom_mat || 'Alcantara',
          cfg.topBottomCol  || cfg.top_bottom_col || null,
          cfg.sideMat       || cfg.side_mat       || 'Alcantara',
          cfg.sideCol       || cfg.side_col       || null,
          cfg.stripeConceptId || cfg.stripe_mode  || 'none',
          cfg.stripeColor   || cfg.stripe_color   || null,
          cfg.triKey        || cfg.tri_key        || null,
          cfg.airbagCompat !== false,
          cfg.heated !== false,
          cfg.laneAssist !== false,
          cfg.audiBadge || cfg.audi_badge || null,
          cfg.plasticTrimCol || cfg.outerTrimCol || cfg.outer_trim_col || null,
          cfg.innerTrimCol || cfg.inner_trim_col || null,
          cfg.photoUrl || cfg.photo_url || null,
          (amountCents / 100).toFixed(2),
          cfg,
        ]
      );

      savedConfigs.push({
        configId: cfgRows[0].id,
        amountCents,
        quantity: item.quantity || 1,
        name: cfg.presetName || item.name,
        detail: item.detail,
      });
    }

    const subtotalCents = totalCents;
    const themeCents = savedConfigs.reduce((sum, line) => sum + (line.themeLine ? line.amountCents : 0), 0);
    const discountedCents = mmiPromo ? themeCents : promo?.scope === 'all' ? subtotalCents : subtotalCents - themeCents;
    const discountCents = promo
      ? Math.round(discountedCents * (promo.percentOff / 100))
      : 0;

    totalCents = Math.max(0, subtotalCents - discountCents);

    const subtotalDollars = (subtotalCents / 100).toFixed(2);
    const discountDollars = (discountCents / 100).toFixed(2);
    const totalDollars = (totalCents / 100).toFixed(2);

    const { rows: orderRows } = await client.query(
      `INSERT INTO orders
        (customer_id, guest_email, status, subtotal, total,
         shipping_name, shipping_address1, shipping_address2,
         shipping_city, shipping_state, shipping_zip, shipping_country)
       VALUES ($1,$2,'pending',$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [
        customerId,
        customer.email,
        subtotalDollars,
        totalDollars,
        shippingAddress?.name     || customer.name || '',
        shippingAddress?.address1 || '',
        shippingAddress?.address2 || '',
        shippingAddress?.city     || '',
        shippingAddress?.state    || '',
        shippingAddress?.zip      || '',
        shippingAddress?.country  || 'US',
      ]
    );
    const orderId = orderRows[0].id;
    if (mmiPromo) {
      await client.query('UPDATE mmi_promo_codes SET order_id = $1 WHERE code_hash = $2',
        [orderId, hashPromo(normalizedPromoCode)]);
    }
    if (/^[a-f0-9]{64}$/.test(req.body.salesSource || '')) {
      await client.query(`INSERT INTO sales_attributions(order_id,lead_id)
        SELECT $1,id FROM sales_leads WHERE id=$2 AND lower(email)=lower($3) AND expires_at>now() AND kind IN ('build','checkout')
        ON CONFLICT DO NOTHING`, [orderId,req.body.salesSource,customer.email.trim()]);
    }

    for (const sc of savedConfigs) {
      const { rows: [savedItem] } = await client.query(
        `INSERT INTO order_items
          (order_id, wheel_config_id, item_name, item_detail, unit_price, quantity, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          orderId, sc.configId, sc.name, sc.detail,
          (sc.amountCents / 100).toFixed(2),
          sc.quantity,
          ((sc.amountCents * sc.quantity) / 100).toFixed(2),
        ]
      );
      if (sc.themeLine) sc.themeLine.orderItemId = savedItem.id;
    }
    if (themeCheckout) await require('../lib/theme-orders').saveLines(client, orderId, [...themeCheckout.lines.values()]);

    if(provider==='paypal'){
      const paypalOrder=await require('../lib/paypal').createOrder(orderId,totalDollars,downloadsOnly?null:shippingAddress);
      await client.query("INSERT INTO payments(order_id,provider,paypal_order_id,amount,status) VALUES($1,'paypal',$2,$3,'requires_payment_method')",[orderId,paypalOrder.id,totalDollars]);
      await client.query("INSERT INTO order_status_history(order_id,to_status,note) VALUES($1,'pending','Order created for PayPal checkout')",[orderId]);
      await client.query('COMMIT');
      if(req.body.recoveryConsent===true)require('../lib/sales').captureCheckout(customer.email,reminderItems(cartItems)).catch(e=>console.error('Checkout recovery capture failed:',e.message));
      const checkoutToken=require('jsonwebtoken').sign({scope:'paypal-checkout',orderId},process.env.JWT_SECRET,{expiresIn:'24h'});
      return res.json({orderId,approvalUrl:paypalOrder.approvalUrl,checkoutToken,amount:totalDollars});
    }
    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalCents,
      currency: 'usd',
      receipt_email: customer.email,
      metadata: {
        orderId,
        customerEmail: customer.email,
        promoCode: mmiPromo ? 'mmi-single-use' : promo?.code || '',
        promoPercent: promo ? String(promo.percentOff) : '0',
        discountAmount: discountDollars,
      },
      automatic_payment_methods: { enabled: true },
    });

    await client.query(
      `INSERT INTO payments (order_id, stripe_payment_intent, amount, status)
       VALUES ($1,$2,$3,$4)`,
      [orderId, paymentIntent.id, totalDollars, paymentIntent.status]
    );

    await client.query(
      `INSERT INTO order_status_history (order_id, to_status, note)
       VALUES ($1,'pending',$2)`,
      [
        orderId,
        promo
          ? `Order created at checkout — promo ${mmiPromo ? 'MMI single-use' : promo.code} (${promo.percentOff}% off, -$${discountDollars})`
          : 'Order created at checkout',
      ]
    );

    await client.query('COMMIT');
    if(req.body.recoveryConsent===true)require('../lib/sales').captureCheckout(customer.email,reminderItems(cartItems)).catch(e=>console.error('Checkout recovery capture failed:',e.message));
    res.json({
      clientSecret: paymentIntent.client_secret,
      orderId,
      subtotal: subtotalDollars,
      discount: discountDollars,
      amount: totalDollars,
      promoCode: promo?.code || null,
      promoPercent: promo?.percentOff || 0,
    });

  } catch (err) {
    await client.query('ROLLBACK');
    // The full database error can include the row, and so the VIN.
    console.error('Checkout error:', err.message);
    res.status(500).json({ error: 'Checkout failed. Please try again.' });
  } finally {
    client.release();
  }
});

// Saved carts and reminder emails must never contain a VIN.
function reminderItems(cartItems) {
  return cartItems.map(({ vin, vinRepeat, vinConfirmed, ...item }) => ({ ...item, price: Number(item.price) || 0 }));
}

// Server-side price calculation for custom builds
async function calcServerPrice(cfg) {
  const { rows } = await pool.query(
    'SELECT rule_key, amount FROM pricing_rules WHERE is_active = TRUE'
  );
  const rules = {};
  rows.forEach(r => { rules[r.rule_key] = parseFloat(r.amount); });

  let price;
  const isCarbonTop = cfg.topBottomMat && cfg.topBottomMat.toLowerCase().includes('carbon');
  const isBmwFSeries = cfg.brand === 'BMW' && cfg.wheelStyleType === 'F-Series';
  const usesBmw2D = cfg.brand === 'BMW' && ['F-Series', 'G-Series Pre LCI', 'BMW 2010–2019'].includes(cfg.wheelStyleType);
  const hasSourcePaddles = usesBmw2D || (cfg.brand === 'AUDI' && cfg.wheelStyleType === 'B8.5') || (cfg.brand === 'TOYOTA' && cfg.wheelStyleType === 'Supra GR') ||
    (cfg.brand === 'MERCEDES' && ['AMG Performance','Mercedes 2010–2015'].includes(cfg.wheelStyleType)) ||
    cfg.brand === 'PORSCHE';

  if (cfg.brand === 'AUDI') {
    if (cfg.wheelStyleType === 'R8') price = (rules.base_audi_r8 || 799.99) + (isCarbonTop ? 40 : 0);
    else if (cfg.wheelStyleType === 'RS 2020+') price = (rules.base_audi_b95 ?? 799.99) + (isCarbonTop ? 40 : 0);
    else price = (rules.base_audi_b9 || 699.99) + (isCarbonTop ? 40 : 0);
  } else if (cfg.brand === 'MERCEDES') {
    price = (cfg.wheelStyleType === 'Mercedes 2010–2015'
      ? (rules.base_mercedes_2010 ?? 699.99)
      : (rules.base_mercedes_modern ?? 799.99)) + (isCarbonTop ? 40 : 0);
  } else if (cfg.brand === 'TOYOTA') {
    price = (rules.base_toyota_gr ?? 699.99) + (isCarbonTop ? 40 : 0);
  } else if (cfg.brand === 'PORSCHE' || cfg.brand === 'DODGE_SRT') {
    price = (cfg.brand === 'PORSCHE' ? (rules.base_porsche_911 ?? 899.99) : (rules.base_dodge_srt ?? 699.99)) + (isCarbonTop ? 40 : 0);
  } else {
    if (cfg.wheelStyleType === 'F-Series') {
      price = rules.base_bmw_f || 449.99;
      if (isCarbonTop) price += 40;
    } else {
      price = rules.base_bmw_g || 549.99;
      if (isCarbonTop) price += 40;
    }
  }

  // Airbag cover is free on BMW F-Series, otherwise it's a paid add-on
  if (cfg.airbagCompat !== false && !isBmwFSeries) price += (rules.airbag_compat  || 25);
  if (cfg.airbagUpgrade === true)    price += (rules.airbag_upgrade  || 75);

  // Magnetic paddle shifters: +$25 for all brands/styles
  if (['Magnetic','Urus Style','Sport Style'].includes(cfg.paddleShifters) || (hasSourcePaddles && ['Glossy Carbon', 'Matte Carbon', 'Forged Carbon', 'Racing Style 1', 'Racing Style 2'].includes(cfg.paddleShifters))) price += (rules.paddle_magnetic || 25);

  if (usesBmw2D && ['Glossy Carbon','Matte Carbon','Forged Carbon'].includes(cfg.bmwLowerTrim)) price += (rules.bmw_lower_trim ?? 50);

  if (['BMW','MERCEDES','TOYOTA','PORSCHE','DODGE_SRT'].includes(cfg.brand)) {
    if (cfg.heated !== false)            price += (rules.heated_bmw      || 75);
    if (cfg.laneAssist !== false)        price += (rules.lane_assist_bmw || 30);
    if (cfg.ledDisplay === true)         price += (rules.rpm_gauge_bmw   || 100);
  }
  if (cfg.brand === 'AUDI') {
    if (cfg.startStopButtons === true) price += 40;
    if (cfg.ledDisplay === true)       price += 50;
  }

  return Math.round(price * 100);
}

module.exports = router;
