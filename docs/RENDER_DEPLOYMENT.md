# Render Free staging and cutover

The Render origin is prepared in `deploy/render/start.cjs`. Cloudflare Pages and the public Workers API URL remain in place. During cutover, the same Worker forwards requests to Render over HTTPS. The Render ingress authenticates that hop using a shared secret and sends sanitized requests to Express on loopback. The public Render host exposes only `GET /healthz` without the relay credential. Express retains its HTTPS guard, device and staff authentication, Atlas persistence and embedded Random Forest.

## Stage the separate service

1. Create a service named `aquaalert-api` using the **Free** web-service instance type in a Free workspace without a payment method. Use the public repository `https://github.com/amankr421/AquaAlert.git` and branch `codex/aquaalert-2`. Leave the root directory empty so the build can access the model assets. Disable automatic deploys until staging passes.
2. Set the Node build command to `npm ci --omit=dev --prefix backend`, start command to `node deploy/render/start.cjs` and health check path to `/healthz`. Set `NODE_VERSION` to `24.13.1` and `CLIENT_ORIGIN` to `https://aquaalert.pages.dev`.
3. Set `MONGO_URI`, `JWT_SECRET` and a generated 64-character hexadecimal `RENDER_RELAY_TOKEN` in Render's environment. Reuse the existing hosted JWT signing secret for session continuity. Keep the database user scoped to `aquaalert`; add only the selected service's published Render outbound CIDRs to the dedicated AquaAlert Atlas project. Keep the old allowlist entry available for rollback until cutover verification. Render's scoped API keys distinguish service configuration writes from environment-variable writes. [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses) · [Render API key permissions](https://render.com/docs/api-keys#permissions)
4. Check the Render service's plan and HTTPS health. Verify that direct calls to `/api/` require the relay credential. Verify admin access, the embedded model and Wokwi-origin ingestion against a labelled rehearsal tank. Use an independent test connection and the Render deployment logs to prove the Windows origin is out of the request path.

## Cut over and verify

Set `RENDER_ORIGIN` to the exact Render HTTPS origin in the existing Worker and set `RENDER_RELAY_TOKEN` as a Worker secret with the same value. Keep deployments limited to `aquaalert-api`. Verify the existing public API and Pages tank URL, role-scoped login, readings in Atlas, automatic alerts, maintenance workflow and the QR route before declaring success. Record a cold request after at least 15 minutes with no traffic, followed by a warm request. Measure both time to readiness and peak memory/CPU if the workspace exposes those metrics.

If needed, roll back the Worker to the verified Tunnel-backed version. Restoring the Worker route does not require a Pages upload or a database rollback. Keep the Wokwi serial relay available.

## Free-tier limits

One idle web service sleeps after 15 minutes and can take about a minute to wake. Free instance hours are shared by the workspace. The filesystem is ephemeral and outbound database traffic is subject to Render's limits. Rotate the API key used for setup after provisioning. [Render Free limits](https://render.com/docs/free)

## Verified so far

Local tests cover the Render ingress credential, spoofed forwarded headers and the Worker's HTTPS Render forwarding. The separate Singapore service `aquaalert-api` exists on the Free plan. The dedicated Atlas project has a database-scoped Render user and only the service's two published Render outbound ranges in addition to the existing rollback origin. The initial Render deployment failed. Its hosted runtime secrets are pending because the API key was denied service and environment-variable writes. The existing public route still uses the Windows Tunnel.
