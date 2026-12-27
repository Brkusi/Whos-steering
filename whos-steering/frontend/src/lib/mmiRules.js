// The rules for the Audi MMI software only, not for steering wheels or other products.
// Admin, Theme downloads starts with these texts. What is saved there is shown before payment.
// Each part starts with its heading. At most 1,500 characters, the limit of the server.
export const MMI_REFUND_RULE = `Your MMI is not supported
MIB2, MHI2, 3G Basic and 3G High are not supported. If you find out before you install, email us within 14 days of your order. You get all of your money back.

The install does not finish
If your MMI is supported and the install still stops, send us the file install-log.txt from your SD card. If we cannot solve it together, you get all of your money back.

The VIN on your order is wrong
Within 14 days of your order, send us a photo of the VIN on your windshield or door sticker. We make your files again for the right VIN, at no charge. After 14 days, you need to buy a new license.

The software is installed
Once it is installed in a supported car, the order is automatically ineligible for a refund. The license cannot be moved to another car.

How to ask
Write to service@whossteering.com from the email address you ordered with, and include your order number. When we refund an order, its download closes.`;

// Names only what does not work. BRIAN does not want a claim about every HN+R unit on the site.
export const MMI_SOFTWARE_RULE = `2012–2015 A6, S6, RS6, A7, S7 and RS7 (C7), or 2011–2018 A8 and S8 (D4).
The factory MMI 3G+ with a software version that starts with HN+R_US_AU_ or HN+R_EU_AU_. Modified software, MIB2, MHI2, 3G Basic and 3G High are not supported.
Older versions like P0358, P0487 and P0532 are proven to work. If yours is another version older than P0566 or K0566, ask us before you buy. Older software can have trouble with the install, so we may need to run a test first.
Not sure? Before you buy, email a photo of your Version information screen to service@whossteering.com and we check it for you.`;

// How long a Gold order takes. The email in backend/lib/theme-orders.js says the same.
export const GOLD_WAIT = 'It can take up to 12 hours after your payment, but it is typically quick.';
