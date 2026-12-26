# Audi 3G MMI themes

VIN-locked theme downloads, sold at `/products/audi-mmi-3g-themes`.

## From order to download

1. The customer signs in, picks car, color and trim, and enters the VIN twice at checkout.
2. After payment the order shows under Admin, Theme downloads, with the full VIN and the name of the theme zip to pack.
3. Make the zip with the order tool on the company PC. The master key never comes near this site.
4. Upload the zip. The server checks that it is a finished package for this order number and holds no key.
5. Release it. The customer gets an email and downloads it from the account through a link that works for 10 minutes.

Files are kept in the private Supabase bucket `theme-downloads`, which the server creates. The free Supabase plan allows 50 MB per file and 1 GB in total.

## Packages

| | Price | |
|---|---|---|
| Gold | $69.99 | 18 themes with our standard car pictures |
| Platinum | $109.99 | The same, made from six photos of the customer's own car |
| Platinum upgrade | $59.99 | For a finished Gold order |
| Card update | $19.99 | For a finished Platinum order, after changes to the car |
| Prebuilt SD card | +$34.99 | Shipped within the contiguous U.S. |
| Restore card | +$24.99 | Shipped within the contiguous U.S., for any package |

Prices, names and the photo list are in `frontend/src/lib/mmiThemeOptions.json`. The server uses the same file. Promo codes do not apply.

- Platinum buyers send the photos in their account after paying. For an upgrade or an update they send them before paying.
- Admin shows the photos as links that work for 10 minutes. "Ask the customer" emails them when a photo has to be replaced.
- An upgrade or an update is its own order with its own number. The car and VIN come from the order it belongs to.
- "Make platinum member" on a Gold order lets that customer buy card updates without the upgrade.
- Orders with a card to ship stay open after the release. Set them to shipped under Orders.
- The photos are kept in the same private bucket under `photos/`.

## Before sales can open

Admin, Theme downloads lists what is missing: refund rule, MMI software, the way back to the original look, storage, email and payment webhooks. Sales stay closed until all of it is there, and they can be closed again at any time.

## Rules

- This repository is public. No theme files, order zips, keys or VINs belong in it.
- The VIN is kept only with the order. It is not in the cart, web addresses, logs, file names, emails or payment data. Customers see its last 4 characters.
- Say "locked to your VIN". Do not promise that the files cannot be copied.

## Switches

`frontend/src/lib/mmiThemeSettings.js`:

- `originalScreensReady`: add `public/mmi-themes/before/home-before.png` and `drive-select-before.png` (800x480, from our own car), then set it to `true`. The before and after slider then goes live. Until then it shows only on localhost and Netlify preview links.
- `CONFIRMED_IN_CAR`: features that stay hidden until they are checked in the car.

Cars, years, colors and trims: `frontend/src/lib/mmiThemeOptions.json`, used by the page and by the server.

## Tests

`npm test` in `frontend`. In `backend`, `TEST_DATABASE_URL=... node --test test/*.test.js` also runs the full order flow; that database is wiped, so use an empty throwaway one.
