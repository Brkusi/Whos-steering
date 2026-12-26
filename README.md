# Who’s Steering storefront

The React storefront is in `whos-steering/frontend`. The Express API and PostgreSQL schema are in `whos-steering/backend`. Netlify builds the frontend. The API is hosted separately.

## Local checks

Use Node 22 for CI parity. Run `npm ci` in each app. Run `npm test -- --watchAll=false --runInBand` in the frontend and `node --test test/*.test.js` in the backend. Run `npm run build` and `node scripts/validate-search-output.cjs` in the frontend to validate the generated sitemap, robots directives, canonicals, Open Graph metadata, and JSON-LD. These checks verify machine-readable markup. Search ranking and answer-engine inclusion depend on external systems.

GitHub Actions builds a downloadable storefront artifact and runs browser checks on desktop Chromium and mobile WebKit. The Chromium run includes a throttled network check. CI uses no production secrets and performs no deployment. The scheduled uptime job checks the public HTTPS homepage, records timing, and surfaces failures in GitHub Actions. Configure an independent monitor and an on-call destination for incident paging.

## Deploy and roll back

Use a separate, access-controlled staging site and API with independent Stripe test credentials and an isolated database. Review the CI artifact and exercise sign-in, order access, and checkout in staging before changing production. Keep automatic publishing and API auto-deploy off while the release is on hold. For a single Git push without a deployment, include `[skip netlify] [skip render]` in the commit message. This applies to that push.

Record the currently published frontend deploy ID and API deploy ID before releasing. If a release fails, stop automatic publishing and republish the last known-good Netlify deploy. Roll back the API to a compatible known-good release, then smoke-test navigation, login and order access. A code rollback does not undo a schema migration. Use backwards-compatible changes and restore into a separate database before deciding on any production recovery.

## Database and credentials

The restore drill uses a disposable PostgreSQL container, writes a synthetic customer, takes a custom-format dump, restores to a second database and verifies the result. It does not access production. Configure encrypted provider backups and periodically restore a real backup into an access-controlled isolated database. Verify row counts and order/customer relationships before signing off.

Keep private keys, payment keys, mail credentials, database URLs and production dumps in provider-managed secret storage. If a key is exposed, replace it at the provider, update the affected environments, verify the replacement works, and revoke the exposed value. Run dependency audits in both apps. Address the legacy React build-tool advisories with a tested upgrade rather than forcing breaking resolutions.

## Abuse and incidents

Netlify supplies network-level DDoS mitigation for the frontend. Configure edge rules for persistent application-layer abuse. For the separate API, enforce rate limits near the origin as well. Express rate counters are per process. For multiple replicas, use a shared store or edge enforcement. Begin with auth, upload, messaging and payment routes. Observe normal traffic and 429 rates before tightening thresholds.

API logs include a generated request ID, method, status and duration without request bodies or authentication headers. Set `HTTP_REQUEST_LOGS=true` to include successes. Use recently elevated 429/5xx rates, response time, and resource saturation as alert signals. Configure spend alerts with the hosting providers based on actual plan and normal usage. DNS and mail authentication records must match the actual sending provider before changing enforcement.
