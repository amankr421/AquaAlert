# Render Free deployment and rollback

The Render origin in `deploy/render/start.cjs` authenticates the Cloudflare Worker hop using a shared secret and forwards sanitized requests to Express on loopback. The public Render host also exposes `GET /healthz` and the three exact browser Wokwi POST routes for pairing start, claim and authenticated telemetry. Administrator approval and disconnect use the existing Worker hop. Express retains its HTTPS guard, device and staff authentication, Atlas persistence and embedded Random Forest. See [browser pairing](WOKWI_SETUP.md#browser-pairing-mode).

## Stage the separate service

1. Create a service named `aquaalert-api` using the **Free** web-service instance type in a Free workspace without a payment method. Use the public repository `https://github.com/amankr421/AquaAlert.git` and branch `codex/aquaalert-2`. Leave the root directory empty so the build can access the model assets. Disable automatic deploys until staging passes.
2. Set the Node build command to `npm ci --omit=dev --prefix backend`, start command to `node deploy/render/start.cjs` and health check path to `/healthz`. Set `NODE_VERSION` to `24.13.1` and `CLIENT_ORIGIN` to `https://aquaalert.pages.dev`.
3. Set `MONGO_URI`, `JWT_SECRET` and a generated 64-character hexadecimal `RENDER_RELAY_TOKEN` in Render's environment. Reuse the existing hosted JWT signing secret for session continuity. Keep the database user scoped to `aquaalert`; add only the selected service's published Render outbound CIDRs to the dedicated AquaAlert Atlas project. Keep the old allowlist entry available for rollback until cutover verification. Render's scoped API keys distinguish service configuration writes from environment-variable writes. [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses) · [Render API key permissions](https://render.com/docs/api-keys#permissions)
4. Check the Render service's plan and HTTPS health. Verify that direct calls to `/api/` require the relay credential. Verify admin access, the embedded model and Wokwi-origin ingestion against a labelled rehearsal tank. Use an independent test connection and the Render deployment logs to prove the Windows origin is out of the request path.

## Cut over and verify

Set `RENDER_ORIGIN` to the exact Render HTTPS origin in the existing Worker and set `RENDER_RELAY_TOKEN` as a Worker secret with the same value. Keep deployments limited to `aquaalert-api`. Verify the existing public API and Pages tank URL, role-scoped login, readings in Atlas, automatic alerts, maintenance workflow and the QR route before declaring success. Record a cold request after at least 15 minutes with no traffic, followed by a warm request. Measure both time to readiness and peak memory/CPU if the workspace exposes those metrics.

The manual rollback target is Worker version `0033ee95-70d0-48ab-9e07-872e23350f32`. Confirm the [Windows origin and Tunnel connector](CLOUDFLARE_DEPLOYMENT.md) are online, then select that version in the `aquaalert-api` Worker's Deployments tab. The same Pages site, MongoDB Atlas cluster and Wokwi serial relay work with either origin.

## Free-tier limits

The Free service sleeps after 15 idle minutes and can take about a minute to wake. The deployed frontend has a 12-second API timeout. If the first action times out after an idle period, wait for [API health](https://aquaalert-api.aman06052004.workers.dev/healthz) to return `{"status":"ok"}`, then retry. Wake the API before starting the Wokwi demonstration. The workspace shares 750 Free instance hours each month. The filesystem is ephemeral and Render can suspend a Free service that exceeds traffic limits. Atlas keeps the application data. [Render Free limits](https://render.com/docs/free)

## Verification

The separate Singapore service [aquaalert-api](https://aquaalert-api.onrender.com/healthz) is live on the Free plan. The dedicated Atlas project has a database-scoped Render user and the service's two published outbound ranges alongside the existing rollback origin. The initial start failed before secrets were configured. The next deployment ran Express and the embedded Random Forest without the laptop in the request path.

Direct Render tests passed for Atlas health, unsigned origin rejection, Admin/Operator/Worker authentication, scoped access, device credentials, the model card and public tank status. A private Wokwi relay sent six real simulator readings to Render and received six HTTP 201 responses. A direct Atlas query verified all six. At pH 4.20 the forest predicted Moderate and the threshold override applied Poor. The automatic alert completed the worker workflow after pH 7.41 readings restored normal conditions. Attempting early resolution returned 409. The public feed retained Wokwi provenance.

During this rehearsal Render reported about 55 MiB peak sampled memory against the 512 MiB limit and 0.020 peak sampled CPU. These are measurements of the demonstration workload. The service remained healthy during both ML inference and staff actions.

After 16 minutes without application requests, the first direct Render health check returned HTTP 200 with healthy JSON in 18.7 seconds. The next request returned 200 in 219 ms. The active [public API](https://aquaalert-api.aman06052004.workers.dev/healthz) was then switched to Render. Post-cutover checks passed for all three staff roles, unsigned device rejection and signed device configuration, embedded model metadata, resolved worker task, CORS and [AQ-707](https://aquaalert.pages.dev/public/tank/AQ-707) with Wokwi provenance.
