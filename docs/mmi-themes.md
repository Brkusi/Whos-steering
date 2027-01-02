# Audi 3G MMI themes

VIN-locked theme downloads, sold at `/products/audi-mmi-3g-themes`.

## From order to download

1. The customer signs in, picks the car (for Gold also color and trim; Platinum is made from photos), and enters the VIN twice at checkout.
2. After payment the order shows under Admin, Theme downloads, with the full VIN and the name of the theme zip to pack.
3. Make the zip with the order tool on the company PC. The master key never comes near this site.
4. Upload the zip. The server checks that it is a finished package for this order number and holds no key.
5. Release it. The customer gets an email and downloads it from the account through a link that works for 10 minutes.

## File storage

Without R2 settings, files are kept in the private Supabase bucket `theme-downloads`, which the server creates. The free Supabase plan allows 50 MB per file and 1 GB in total.

With `R2_BUCKET_URL`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` set in Render, every new file goes to a private Cloudflare R2 bucket instead (10 GB free). Its path in the database starts with `r2/`. Files that are already in Supabase stay there and keep working, so nothing has to be moved. Don't remove the R2 settings afterwards: the files in R2 could no longer be opened.

- `R2_BUCKET_URL` is the "S3 API" address in the bucket's settings, with the bucket name at its end.
- The key needs "Object Read & Write" for this bucket only. Keep public access (the r2.dev address and custom domains) off.
- The bucket needs this CORS policy, or browsers can't send or read files:

```json
[
  {
    "AllowedOrigins": ["https://whossteering.com", "https://www.whossteering.com"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["content-type", "cache-control"],
    "MaxAgeSeconds": 3600
  }
]
```

Admin, Theme downloads shows whether the key and the CORS policy work.

## Order helper

A Windows program on the company PC does steps 3 to 5 for Gold orders. It is kept outside this repository. It reaches `/api/theme-helper` (`backend/routes/theme-helper.js`) with a connection code from Admin, Theme downloads.

- The code opens these calls only: list open Gold orders, start one, upload its zip, release it, do the same for updates of released Gold orders, list released orders, and get a released file or the restore card file to put on an SD card. It never opens the admin pages.
- The server keeps a hash of the code. A new code replaces the old one, and "Disconnect" ends it.
- The list holds the last 4 characters of each VIN. The full VIN is sent once an order is started, when the customer can no longer change it.
- "Make a test order" in the same box adds one free order with a made-up VIN to the admin's own account. "Remove the test order" deletes it and its files.
- Platinum orders, card updates, VIN problems and open VIN corrections stay in admin.

## Packages

| | Price | |
|---|---|---|
| Gold | $79.99 | 18 themes with our standard car pictures |
| Platinum | $119.99 | The same, made from six photos of the customer's own car |
| Platinum upgrade | $59.99 | For a finished Gold order |
| Card update | $19.99 | For a finished Platinum order, after changes to the car |
| Prebuilt SD card | +$34.99 | Optional, free shipping within the contiguous U.S. |
| Restore card | +$24.99 | Optional, free shipping within the contiguous U.S., for any package |

Prices, names and the photo list are in `frontend/src/lib/mmiThemeOptions.json`. The server uses the same file. Of the general promo codes, only `complaints` (10%) applies. The single-use MMI codes do (table `mmi_promo_codes`, only their hashes are stored): each is good for one paid order, on the MMI packages, upgrades and cards in the cart. The same customer can try again with it if a payment was never made.

- Platinum buyers send the photos in their account after paying. For an upgrade or an update they send them before paying.
- Admin shows the photos as links that work for 10 minutes. "Ask the customer" emails them when a photo has to be replaced.
- An upgrade or an update is its own order with its own number. The car and VIN come from the order it belongs to.
- "Make platinum member" on a Gold order lets that customer buy card updates without the upgrade.
- Orders with a card to ship stay open after the release. Set them to shipped under Orders.
- The photos are kept in the same private bucket under `photos/`.

## Updates for customers who already have their themes

1. Put the new car files and `versions.csv` on the company PC.
2. In Admin, Theme downloads, write a name and what is new. The box shows the email and can send a test to the admin. Saving it sends nothing to customers.
3. Gold orders without the newest version show up in the order helper under Updates. For each one: lock and upload, then release. Platinum: "Replace the zip" on the order in Admin, then release it.

Steps 2 and 3 can be one press: with an `update.json` beside the helper (name, changes, checksum of `versions.csv`), "Update all customers" writes the text down, then locks, uploads and releases every Gold order on the list.

Only the release sends that customer the email (`backend/lib/theme-versions.js`) and puts the new file in place of the old one. Until then the old download keeps working. New orders are marked with the newest version when they are released.

The file is the complete newest package. The helper adds `update/m<number>.txt`, a list of what changed since the file the customer had, which the installer uses to copy only that. If the list does not fit what is in the car, the installer compares every file instead.

## Restore card file

One zip for every customer, not locked to a VIN. Upload it once under Admin, Theme downloads, Sales settings. The server checks that it is the restore card and not a theme package. Customers see "Download restore card" beside each order whose theme was released, also after a refund. The theme and the restore card each need an SD card of their own.

"Put on SD card" in the account (`frontend/src/lib/sdCard.js`) writes the files straight to a card and reads each one back. It needs Chrome or Edge on a computer. It never touches a card with other files on it, and asks before it erases one of our own cards. A web page cannot format a card.

## Compatibility check

`frontend/public/mmi-themes/WhosSteering-Compatibility-Check.zip` is a free SD card check, offered on the theme page under "Check your car". It is the same for everybody, holds no theme files, and only reads the MMI type, software version, start-up file and disk space. It writes its report to the card, never to the car. Its results follow the same version rules as `mmiRules.js`: when those change, the check needs a new build too. The steps and result names on the page (`components/CompatibilityCheck.jsx`) match its screens and README.

## Before sales can open

The supported cars are in `frontend/src/lib/mmiFit.js`. The order form has an optional box for the MMI software version, shown on the order in Admin and never checked. The customer confirms unmodified factory software, and the page and the saved Admin text show which versions we support.

The refund rule and the MMI software text come from `frontend/src/lib/mmiRules.js`. Admin starts with them filled in, and the refund page shows the same rule. A change in Admin does not change the refund page.

Admin, Theme downloads lists what is missing: refund rule, MMI software, the restore card file, storage, email and payment webhooks. Sales stay closed until all of it is there, and they can be closed again at any time.

## Rules

- This repository is public. No theme files, order zips, keys or VINs belong in it. The free compatibility check is the one zip that may be here.
- The VIN is kept only with the order. It is not in the cart, web addresses, logs, file names, emails or payment data. Customers see its last 4 characters.
- Say "locked to your VIN". Do not promise that the files cannot be copied.
- The start-up animations in `public/mmi-themes/boot/<car>/<color>/<optics>.webp` are looping pictures, not videos, so phones play them without a tap. They have the timing and pictures of the approved boot screens.
- Everything that moves plays by itself. One small pause button (`MotionButton.jsx`, `lib/motion.js`) stops and starts all of it, as WCAG 2.2.2 asks. The choice is kept for the next visit. It also starts on a device with Reduce Motion on (BRIAN, 2026-12-26). New moving parts must follow this switch.

## Switches

`frontend/src/lib/mmiThemeSettings.js`:

- `originalScreensReady`: shows the before and after view in the themes section. The original screens in `public/mmi-themes/before/` are cleaned-up photos of our own car. Its Drive Select has two modes, Efficiency and Race, that stock U.S. cars do not have.
- `CONFIRMED_IN_CAR`: features that stay hidden until they are checked in the car.

Cars, years, colors and trims: `frontend/src/lib/mmiThemeOptions.json`, used by the page and by the server.

## Tests

`npm test` in `frontend`. In `backend`, `TEST_DATABASE_URL=... node --test test/*.test.js` also runs the full order flow; that database is wiped, so use an empty throwaway one.

## Install videos

`frontend/public/mmi-themes/install/` holds the silent install videos (720 x 1280) and their still pictures: Windows, Mac, iPhone, Android and one for prebuilt cards, which shows only the steps in the car. `frontend/src/lib/installVideos.json` lists them for the pages and for the emails, so a video is added or taken away there. They are on the theme page, the install page and every paid order in the account. The "paid" and "ready" emails link to each of them on the install page (`?car=…&video=…#video`), with the prebuilt card's video first for customers who bought one. The same steps are written in `components/SdCardSteps.jsx`: change both together.
